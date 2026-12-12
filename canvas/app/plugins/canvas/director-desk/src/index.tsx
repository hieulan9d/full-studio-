import { definePlugin, useEffect, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasAgentOp, CanvasNodeContentProps, CanvasNodeContext } from "@infinite-canvas/plugin-sdk";
import type { Attachment, DeskAction, Scene } from "./lib/desk-messages";
import studioDocument from "director-studio:document";

type StoredAttachment = { key: string; dataUrl: string; mimeType: string };
type StoredScenePayload = { scene: Scene; files: StoredAttachment[] };

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error ?? new Error("BLOB_READ_FAILED"));
        reader.readAsDataURL(blob);
    });
}

async function dataUrlToBlob(dataUrl: string, fallbackType = "application/octet-stream"): Promise<Blob> {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return blob.type ? blob : new Blob([blob], { type: fallbackType });
}

function readHostIndexedDbImage(storageKey: string): Promise<Blob | null> {
    if (!storageKey || typeof indexedDB === "undefined") {
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        let settled = false;
        let db: IDBDatabase | null = null;
        const finish = (value: Blob | null) => {
            if (db) {
                try {
                    db.close();
                } catch {
                    // ignore close errors
                }
                db = null;
            }
            if (!settled) {
                settled = true;
                resolve(value);
            }
        };

        try {
            const openReq = indexedDB.open("infinite-canvas");
            openReq.onerror = () => finish(null);
            openReq.onblocked = () => finish(null);
            openReq.onsuccess = () => {
                db = openReq.result;
                try {
                    if (!db.objectStoreNames.contains("image_files")) {
                        finish(null);
                        return;
                    }
                    const tx = db.transaction("image_files", "readonly");
                    const store = tx.objectStore("image_files");
                    const getReq = store.get(storageKey);
                    getReq.onsuccess = () => {
                        const result = getReq.result as unknown;
                        if (result instanceof Blob) {
                            finish(result);
                        } else if (result && typeof result === "object" && "blob" in result && (result as { blob?: unknown }).blob instanceof Blob) {
                            finish((result as { blob: Blob }).blob);
                        } else {
                            finish(null);
                        }
                    };
                    getReq.onerror = () => finish(null);
                    tx.onabort = () => finish(null);
                    tx.onerror = () => finish(null);
                } catch {
                    finish(null);
                }
            };
        } catch {
            finish(null);
        }
    });
}

function findUpstreamImageNode(ctx: CanvasNodeContext) {
    return ctx.getUpstream().find((item) => {
        if (item.type !== "image" && item.type !== "panorama:viewer" && item.type !== "svg:vector") {
            return false;
        }
        const meta = item.metadata as Record<string, unknown> | undefined;
        return Boolean(
            meta?.content ||
            meta?.storageKey ||
            (Array.isArray(meta?.images) && meta.images.length > 0),
        );
    });
}

async function ensureStandardImageBlob(blob: Blob): Promise<Blob> {
    if (!blob || blob.size === 0) {
        throw new Error("EMPTY_IMAGE_BLOB");
    }
    const cleanType = (blob.type || "").split(";")[0].trim().toLowerCase();
    if (cleanType === "image/jpeg" || cleanType === "image/png" || cleanType === "image/webp") {
        return blob.type === cleanType ? blob : new Blob([blob], { type: cleanType });
    }

    return await new Promise<Blob>((resolve, reject) => {
        const objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
            try {
                const width = img.naturalWidth || img.width;
                const height = img.naturalHeight || img.height;
                if (!width || !height) {
                    throw new Error("INVALID_IMAGE_DIMENSIONS");
                }
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext("2d");
                if (!context) {
                    throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
                }
                context.drawImage(img, 0, 0, width, height);
                canvas.toBlob((pngBlob) => {
                    URL.revokeObjectURL(objectUrl);
                    if (pngBlob && pngBlob.size > 0) {
                        resolve(pngBlob);
                        return;
                    }
                    try {
                        const dataUrl = canvas.toDataURL("image/png");
                        void dataUrlToBlob(dataUrl, "image/png").then(resolve, reject);
                    } catch (err) {
                        reject(err);
                    }
                }, "image/png");
            } catch (err) {
                URL.revokeObjectURL(objectUrl);
                reject(err);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("IMAGE_DECODE_FAILED"));
        };
        img.src = objectUrl;
    });
}

function getImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || 640, height: img.naturalHeight || 360 });
        img.onerror = () => resolve({ width: 640, height: 360 });
        img.src = dataUrl;
    });
}

type ExtractedFrame = { title: string; dataUrl: string; width: number; height: number };

function extractStartEndFrames(videoBlob: Blob): Promise<ExtractedFrame[]> {
    return new Promise((resolve) => {
        if (typeof document === "undefined" || !videoBlob || videoBlob.size === 0) {
            resolve([]);
            return;
        }

        const url = URL.createObjectURL(videoBlob);
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        video.crossOrigin = "anonymous";

        let settled = false;
        const frames: ExtractedFrame[] = [];

        const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeoutId);
            video.onloadedmetadata = null;
            video.onseeked = null;
            video.onerror = null;
            try {
                video.pause();
                video.removeAttribute("src");
                video.load();
            } catch {
                // ignore cleanup errors
            }
            URL.revokeObjectURL(url);
            resolve(frames);
        };

        const timeoutId = window.setTimeout(finish, 5000);

        const seekTo = (time: number): Promise<void> =>
            new Promise((res, rej) => {
                if (settled) return rej(new Error("SETTLED"));
                const onSeeked = () => {
                    video.removeEventListener("seeked", onSeeked);
                    video.removeEventListener("error", onErr);
                    res();
                };
                const onErr = () => {
                    video.removeEventListener("seeked", onSeeked);
                    video.removeEventListener("error", onErr);
                    rej(new Error("SEEK_FAILED"));
                };
                video.addEventListener("seeked", onSeeked, { once: true });
                video.addEventListener("error", onErr, { once: true });
                try {
                    video.currentTime = Math.max(0, time);
                } catch (err) {
                    video.removeEventListener("seeked", onSeeked);
                    video.removeEventListener("error", onErr);
                    rej(err);
                }
            });

        const captureFrame = (title: string) => {
            const width = video.videoWidth || 1280;
            const height = video.videoHeight || 720;
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext("2d");
            if (!context) return;
            context.drawImage(video, 0, 0, width, height);
            frames.push({
                title,
                dataUrl: canvas.toDataURL("image/png"),
                width,
                height,
            });
        };

        video.onerror = () => finish();
        video.onloadedmetadata = async () => {
            try {
                let duration = video.duration;
                if (!Number.isFinite(duration) || duration <= 0) {
                    try {
                        await seekTo(1e7);
                        duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0.1;
                    } catch {
                        duration = 0.1;
                    }
                }

                const startTime = Math.min(0.05, Math.max(0, duration - 0.01));
                await seekTo(startTime);
                captureFrame("Khung đầu (3D)");

                const endTime = Math.max(0.05, duration - 0.08);
                if (Math.abs(endTime - startTime) > 0.01) {
                    await seekTo(endTime);
                }
                captureFrame("Khung cuối (3D)");
            } catch {
                // Giữ lại các khung hình đã trích xuất được (nếu có)
            } finally {
                finish();
            }
        };

        video.src = url;
        video.load();
    });
}

function isDarkTheme(ctx: CanvasNodeContext): boolean {
    if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
        return true;
    }
    const bg = ctx.theme?.canvas?.background || "";
    const match = bg.match(/^#([0-9a-f]{6})$/i);
    if (!match) return true;
    const n = parseInt(match[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function createDeskActionHandler(
    ctxRef: { current: CanvasNodeContext },
    sceneKey: string,
    sceneId: string,
    onClose: () => void,
) {
    let lastWrite: Promise<void> = Promise.resolve();
    const storedFiles = new Map<string, StoredAttachment>();

    return async function handleAction(message: DeskAction): Promise<unknown> {
        const currentCtx = ctxRef.current;
        switch (message.action) {
            case "load": {
                const saved = await currentCtx.storage.get<StoredScenePayload>(sceneKey);
                if (!saved?.scene) {
                    return { scene: null, files: [] as Attachment[], sceneId };
                }
                const files: Attachment[] = [];
                for (const item of saved.files ?? []) {
                    storedFiles.set(item.key, item);
                    try {
                        const blob = await dataUrlToBlob(item.dataUrl, item.mimeType);
                        const file = new Blob([await blob.arrayBuffer()], {
                            type: blob.type || item.mimeType || "application/octet-stream",
                        });
                        files.push({ key: item.key, file });
                    } catch {
                        // Bỏ qua tệp đính kèm lỗi
                    }
                }
                return { scene: saved.scene, files, sceneId };
            }

            case "save": {
                const runSave = async () => {
                    for (const item of message.added ?? []) {
                        const dataUrl = await blobToDataUrl(item.file);
                        storedFiles.set(item.key, {
                            key: item.key,
                            dataUrl,
                            mimeType: item.file.type || "application/octet-stream",
                        });
                    }
                    const keptKeys = new Set(message.scene.keys ?? []);
                    const files: StoredAttachment[] = [];
                    for (const [key, item] of storedFiles.entries()) {
                        if (keptKeys.has(key)) files.push(item);
                        else storedFiles.delete(key);
                    }
                    await currentCtx.storage.set(sceneKey, { scene: message.scene, files } satisfies StoredScenePayload);
                };
                lastWrite = lastWrite.catch(() => {}).then(runSave);
                await lastWrite;
                return;
            }

            case "background": {
                const imageNode = findUpstreamImageNode(currentCtx);
                if (!imageNode) {
                    throw new Error("IMAGE_REQUIRED");
                }
                const metadata = (imageNode.metadata ?? {}) as Record<string, unknown>;
                const rawContent = typeof metadata.content === "string" ? metadata.content.trim() : "";
                const images = Array.isArray(metadata.images) ? metadata.images : [];
                const primaryIndex =
                    typeof metadata.activeImageIndex === "number" && images[metadata.activeImageIndex]
                        ? metadata.activeImageIndex
                        : typeof metadata.selectedImageIndex === "number" && images[metadata.selectedImageIndex]
                            ? metadata.selectedImageIndex
                            : 0;
                const primaryImage = images[primaryIndex] ?? images[0];
                const primaryStorageKey =
                    primaryImage && typeof primaryImage === "object" && typeof (primaryImage as { storageKey?: unknown }).storageKey === "string"
                        ? (primaryImage as { storageKey: string }).storageKey.trim()
                        : "";
                const primaryUrl =
                    typeof primaryImage === "string"
                        ? primaryImage.trim()
                        : primaryImage && typeof primaryImage === "object"
                            ? typeof (primaryImage as { url?: unknown }).url === "string"
                                ? (primaryImage as { url: string }).url.trim()
                                : typeof (primaryImage as { content?: unknown }).content === "string"
                                    ? (primaryImage as { content: string }).content.trim()
                                    : ""
                            : "";
                const storageKey =
                    (typeof metadata.storageKey === "string" && metadata.storageKey.trim()) ||
                    primaryStorageKey ||
                    "";
                const contentUrl = rawContent || primaryUrl;

                let rawBlob: Blob | null = null;
                if (imageNode.type === "svg:vector" && rawContent.includes("<svg")) {
                    rawBlob = new Blob([rawContent], { type: "image/svg+xml" });
                }
                if (!rawBlob && storageKey) {
                    rawBlob = await readHostIndexedDbImage(storageKey);
                }
                if (!rawBlob && contentUrl) {
                    const res = await fetch(contentUrl);
                    const contentType = (res.headers.get("content-type") || "").toLowerCase();
                    if (!res.ok || contentType.includes("text/html")) {
                        throw new Error("BACKGROUND_IMAGE_FETCH_FAILED");
                    }
                    rawBlob = await res.blob();
                }
                if (!rawBlob) {
                    throw new Error("IMAGE_REQUIRED");
                }
                const normalizedBlob = await ensureStandardImageBlob(rawBlob);
                const bytes = await normalizedBlob.arrayBuffer();
                const mimeType = normalizedBlob.type || "image/png";
                return {
                    name: imageNode.title || "background",
                    bytes,
                    mimeType,
                    file: new Blob([bytes], { type: mimeType }),
                };
            }

            case "captures": {
                const items = message.items ?? [];
                if (!items.length) return;
                const ops: CanvasAgentOp[] = [];
                const baseX = currentCtx.node.position.x + currentCtx.node.width + 80;
                let currentY = currentCtx.node.position.y;
                for (let i = 0; i < items.length; i++) {
                    const item = items[i];
                    const dataUrl = await blobToDataUrl(item.file);
                    const dims = await getImageSize(dataUrl);
                    const nodeW = 360;
                    const nodeH = Math.max(180, Math.round((nodeW * dims.height) / Math.max(1, dims.width)));
                    const id = `img-desk-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
                    ops.push({
                        type: "add_node",
                        id,
                        nodeType: "image",
                        title: item.name?.replace(/\.[^.]+$/, "") || `Góc máy ${i + 1}`,
                        position: { x: baseX, y: currentY },
                        width: nodeW,
                        height: nodeH,
                        metadata: {
                            content: dataUrl,
                            naturalWidth: dims.width,
                            naturalHeight: dims.height,
                            status: "success",
                        },
                    });
                    ops.push({
                        type: "connect_nodes",
                        fromNodeId: currentCtx.node.id,
                        toNodeId: id,
                    });
                    currentY += nodeH + 40;
                }
                currentCtx.applyOps(ops);
                return;
            }

            case "recording": {
                const dataUrl = await blobToDataUrl(message.file);
                const id = `vid-desk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                const baseX = currentCtx.node.position.x + currentCtx.node.width + 80;
                const baseY = currentCtx.node.position.y;
                const ops: CanvasAgentOp[] = [
                    {
                        type: "add_node",
                        id,
                        nodeType: "video",
                        title: message.name?.replace(/\.[^.]+$/, "") || "Video Bàn đạo diễn 3D",
                        position: { x: baseX, y: baseY },
                        width: 420,
                        height: 240,
                        metadata: {
                            content: dataUrl,
                            mimeType: message.file.type || "video/webm",
                            bytes: message.file.size,
                            status: "success",
                        },
                    },
                    {
                        type: "connect_nodes",
                        fromNodeId: currentCtx.node.id,
                        toNodeId: id,
                    },
                ];

                if (message.skipExtractFrames !== true) {
                    try {
                        const extracted = await extractStartEndFrames(message.file);
                        const frameW = 360;
                        const frameY = baseY + 280;
                        for (let i = 0; i < extracted.length; i++) {
                            const frame = extracted[i];
                            const frameH = Math.max(180, Math.round((frameW * frame.height) / Math.max(1, frame.width)));
                            const frameId = `img-desk-frame-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
                            ops.push({
                                type: "add_node",
                                id: frameId,
                                nodeType: "image",
                                title: frame.title,
                                position: { x: baseX + i * (frameW + 24), y: frameY },
                                width: frameW,
                                height: frameH,
                                metadata: {
                                    content: frame.dataUrl,
                                    naturalWidth: frame.width,
                                    naturalHeight: frame.height,
                                    status: "success",
                                },
                            });
                            ops.push({
                                type: "connect_nodes",
                                fromNodeId: currentCtx.node.id,
                                toNodeId: frameId,
                            });
                        }
                    } catch {
                        // Bỏ qua lỗi trích xuất khung đầu/cuối, vẫn giữ node video nháp
                    }
                }

                currentCtx.applyOps(ops);
                return;
            }

            case "close": {
                onClose();
                return;
            }
        }
    };
}

function DirectorDeskCard({ ctx }: CanvasNodeContentProps) {
    const [open, setOpen] = useState(false);
    const [autoRunning, setAutoRunning] = useState(false);
    const autoRunningRef = useRef(false);
    const unmountedRef = useRef(false);
    const headlessCleanupRef = useRef<(() => void) | null>(null);
    const ctxRef = useRef(ctx);
    ctxRef.current = ctx;

    const meta = (ctx.node.metadata ?? {}) as Record<string, unknown>;
    const directorRequest = meta.directorRequest as { id?: string; [k: string]: unknown } | undefined;
    const directorHandled = typeof meta.directorHandled === "string" ? meta.directorHandled : "";

    useEffect(() => {
        unmountedRef.current = false;
        return () => {
            unmountedRef.current = true;
            headlessCleanupRef.current?.();
            headlessCleanupRef.current = null;
        };
    }, []);

    const sceneKey = `scene:${ctx.node.id}`;
    const sceneId = `canvas:${ctx.node.id}`;
    const hasUpstreamImage = Boolean(findUpstreamImageNode(ctx));
    const downstreamImages = ctx
        .getDownstream()
        .filter((n) => n.type === "image" && Boolean(n.metadata?.content))
        .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

    const createFlowVideoNode = () => {
        if (!downstreamImages.length) return;
        const flowModel =
            ctx.ai.listModels("video").find((m) => m.value.startsWith("flow::"))?.value ||
            "flow::flow-omni-1.2-flash";
        const sources = downstreamImages.slice(-2);
        const maxRight = Math.max(...sources.map((n) => n.position.x + n.width));
        const minY = Math.min(...sources.map((n) => n.position.y));
        const id = `vid-flow-3d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const ops: CanvasAgentOp[] = [
            {
                type: "add_node",
                id,
                nodeType: "video",
                title: "Video Flow (từ 3D)",
                position: { x: maxRight + 80, y: minY },
                width: 420,
                height: 260,
                metadata: {
                    generationMode: "video",
                    model: flowModel,
                    videoMode: "frames",
                    seconds: "6",
                    status: "idle",
                },
            },
            ...sources.map(
                (src): CanvasAgentOp => ({
                    type: "connect_nodes",
                    fromNodeId: src.id,
                    toNodeId: id,
                }),
            ),
            {
                type: "select_nodes",
                ids: [id],
            },
        ];
        ctx.applyOps(ops);
    };

    const createMuseVideoNode = () => {
        if (!downstreamImages.length) return;
        const museModel =
            ctx.ai.listModels("video").find((m) => m.value.startsWith("muse::"))?.value ||
            "muse::muse-video";
        const source = downstreamImages[0];
        const id = `vid-muse-3d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        ctx.applyOps([
            {
                type: "add_node",
                id,
                nodeType: "video",
                title: "Video Muse (từ 3D)",
                position: { x: source.position.x + source.width + 80, y: source.position.y },
                width: 420,
                height: 260,
                metadata: {
                    generationMode: "video",
                    model: museModel,
                    seconds: "6",
                    status: "idle",
                },
            },
            {
                type: "connect_nodes",
                fromNodeId: source.id,
                toNodeId: id,
            },
            {
                type: "select_nodes",
                ids: [id],
            },
        ]);
    };

    useEffect(() => {
        if (!open) return;

        let disposed = false;

        const overlay = document.createElement("div");
        overlay.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0a0a0a;";

        const iframe = document.createElement("iframe");
        iframe.title = "Bàn đạo diễn 3D";
        iframe.setAttribute("sandbox", "allow-scripts allow-downloads");
        iframe.style.cssText = "width:100%;height:100%;border:0;display:block;";
        overlay.appendChild(iframe);
        document.body.appendChild(overlay);

        const channel = new MessageChannel();
        const port = channel.port1;
        const handleAction = createDeskActionHandler(ctxRef, sceneKey, sceneId, () => setOpen(false));

        const sendTheme = () => {
            if (disposed) return;
            port.postMessage({
                theme: isDarkTheme(ctxRef.current) ? "dark" : "light",
                colors: null,
            });
        };

        port.onmessage = async ({ data }) => {
            if (disposed || !data) return;
            if (data.ready || data.requestId) return;
            try {
                const value = await handleAction(data as DeskAction);
                if (!disposed) port.postMessage({ id: data.id, ok: true, value });
            } catch (error) {
                if (!disposed) {
                    console.error("[director-desk] action failed:", data.action, error);
                    port.postMessage({ id: data.id, ok: false });
                }
            }
        };

        iframe.onload = () => {
            if (disposed) return;
            iframe.contentWindow?.postMessage("director-desk:open", "*", [channel.port2]);
            sendTheme();
        };

        iframe.srcdoc = studioDocument;

        const observer = new MutationObserver(sendTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });

        return () => {
            disposed = true;
            observer.disconnect();
            port.onmessage = null;
            port.close();
            iframe.onload = null;
            overlay.remove();
        };
    }, [open, sceneKey, sceneId]);

    useEffect(() => {
        const reqId = directorRequest?.id;
        if (!reqId || reqId === directorHandled || open || autoRunning || autoRunningRef.current) {
            return;
        }

        const requestSnapshot = { ...directorRequest };
        autoRunningRef.current = true;
        setAutoRunning(true);
        // Ghi directorHandled và xoá kết quả cũ cùng lúc, kèm trạng thái running theo id request này
        ctxRef.current.updateMetadata({
            directorHandled: reqId,
            directorResult: { requestId: reqId, status: "running" },
        } as never);

        // Khôi phục cảnh trước lần AI dựng: gửi directorRequest { id, restorePrevious: true }
        if (requestSnapshot.restorePrevious === true) {
            const backupKey = `${sceneKey}:truoc-ai`;
            void (async () => {
                let result: Record<string, unknown>;
                try {
                    const backup = await ctxRef.current.storage.get<StoredScenePayload>(backupKey);
                    if (backup) {
                        await ctxRef.current.storage.set(sceneKey, backup);
                        result = { requestId: reqId, status: "done", ok: true, restored: true };
                    } else {
                        result = { requestId: reqId, status: "error", ok: false, error: "NO_BACKUP" };
                    }
                } catch {
                    result = { requestId: reqId, status: "error", ok: false, error: "RESTORE_FAILED" };
                }
                result.at = new Date().toISOString();
                autoRunningRef.current = false;
                if (!unmountedRef.current) setAutoRunning(false);
                ctxRef.current.updateMetadata({ directorResult: result } as never);
            })();
            return;
        }

        let disposed = false;
        let settled = false;
        const iframe = document.createElement("iframe");
        iframe.title = "Bàn đạo diễn 3D (AI)";
        iframe.setAttribute("sandbox", "allow-scripts allow-downloads");
        iframe.style.cssText =
            "position:fixed;left:-9999px;top:0;width:1280px;height:720px;opacity:0.01;pointer-events:none;z-index:-1;";
        document.body.appendChild(iframe);

        const channel = new MessageChannel();
        const port = channel.port1;
        const handleAction = createDeskActionHandler(ctxRef, sceneKey, sceneId, () => {});
        const requestId = `auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        let timeoutId = 0;

        const cleanup = () => {
            if (disposed) return;
            disposed = true;
            window.clearTimeout(timeoutId);
            port.onmessage = null;
            port.close();
            iframe.onload = null;
            iframe.remove();
            if (headlessCleanupRef.current === cleanup) {
                headlessCleanupRef.current = null;
            }
            autoRunningRef.current = false;
            if (!unmountedRef.current) {
                setAutoRunning(false);
            }
        };

        const finish = (ok: boolean, value?: Record<string, unknown>, error?: string) => {
            if (settled) return;
            settled = true;
            try {
                ctxRef.current.updateMetadata({
                    directorResult: {
                        requestId: reqId,
                        status: ok ? "done" : "error",
                        ok,
                        at: new Date().toISOString(),
                        ...(value && typeof value === "object" ? value : {}),
                        ...(error ? { error } : {}),
                    },
                } as never);
            } finally {
                cleanup();
            }
        };

        headlessCleanupRef.current = cleanup;
        timeoutId = window.setTimeout(() => {
            finish(false, undefined, "TIMEOUT");
        }, 45000);

        port.onmessage = async ({ data }) => {
            if (disposed || !data) return;
            if (data.ready && data.sceneId) {
                port.postMessage({
                    requestId,
                    sceneId: data.sceneId,
                    action: "auto-stage-capture",
                    config: requestSnapshot,
                });
                return;
            }
            if (data.requestId === requestId) {
                const value = data.value && typeof data.value === "object"
                    ? (data.value as Record<string, unknown>)
                    : undefined;
                const errText = typeof data.error === "string"
                    ? data.error
                    : data.ok
                        ? undefined
                        : "AUTO_STAGE_FAILED";
                finish(Boolean(data.ok), value, errText);
                return;
            }
            if (data.requestId) return;
            try {
                const value = await handleAction(data as DeskAction);
                if (!disposed) port.postMessage({ id: data.id, ok: true, value });
            } catch (error) {
                if (!disposed) {
                    console.error("[director-desk] headless action failed:", data.action, error);
                    port.postMessage({ id: data.id, ok: false });
                }
            }
        };

        iframe.onload = () => {
            if (disposed) return;
            iframe.contentWindow?.postMessage("director-desk:open", "*", [channel.port2]);
            port.postMessage({
                theme: isDarkTheme(ctxRef.current) ? "dark" : "light",
                colors: null,
            });
        };

        // Sao lưu cảnh đã lưu trước khi AI thay nhân vật/đạo cụ/camera (khôi phục bằng restorePrevious)
        void (async () => {
            try {
                const old = await ctxRef.current.storage.get<StoredScenePayload>(sceneKey);
                if (old) await ctxRef.current.storage.set(`${sceneKey}:truoc-ai`, old);
            } catch {
                // Không sao lưu được thì vẫn chạy tiếp
            }
            if (!disposed) iframe.srcdoc = studioDocument;
        })();
    }, [directorRequest, directorHandled, open, autoRunning, sceneKey, sceneId]);

    return (
        <div
            style={{
                height: "100%",
                width: "100%",
                borderRadius: 16,
                background: ctx.theme.node.fill,
                color: ctx.theme.node.text,
                padding: 18,
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
            }}
        >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                    style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        display: "grid",
                        placeItems: "center",
                        fontSize: 20,
                        background: "rgba(139, 92, 246, 0.16)",
                        border: "1px solid rgba(139, 92, 246, 0.35)",
                        flexShrink: 0,
                    }}
                >
                    🎬
                </div>
                <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>Bàn đạo diễn 3D</div>
                    <div style={{ fontSize: 12, color: ctx.theme.node.muted, marginTop: 2 }}>
                        Dựng nhân vật, góc máy, quỹ đạo &amp; chụp / quay trực tiếp
                    </div>
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 12, color: ctx.theme.node.muted, lineHeight: 1.45 }}>
                    {hasUpstreamImage
                        ? "Đã phát hiện ảnh nối vào — có thể dùng làm ảnh nền 360° trong studio."
                        : "Mẹo: Nối 1 node ảnh vào để làm ảnh nền 360° cho cảnh quay."}
                </div>
                <div style={{ fontSize: 11, color: ctx.theme.node.muted, lineHeight: 1.4, opacity: 0.9 }}>
                    Flow: dùng 1–2 góc máy (Khung đầu → cuối) • Muse: dùng góc máy đầu tiên.
                </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {downstreamImages.length > 0 && (
                    <div style={{ display: "flex", gap: 8 }}>
                        <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                createFlowVideoNode();
                            }}
                            style={{
                                flex: 1,
                                padding: "8px 10px",
                                borderRadius: 9,
                                border: `1px solid ${ctx.theme.node.stroke}`,
                                background: ctx.theme.node.panel,
                                color: ctx.theme.node.text,
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                                whiteSpace: "nowrap",
                            }}
                        >
                            <span>🎬</span>
                            <span>Video Flow</span>
                        </button>
                        <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                createMuseVideoNode();
                            }}
                            style={{
                                flex: 1,
                                padding: "8px 10px",
                                borderRadius: 9,
                                border: `1px solid ${ctx.theme.node.stroke}`,
                                background: ctx.theme.node.panel,
                                color: ctx.theme.node.text,
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 6,
                                whiteSpace: "nowrap",
                            }}
                        >
                            <span>🎬</span>
                            <span>Video Muse</span>
                        </button>
                    </div>
                )}

                <button
                    type="button"
                    disabled={autoRunning}
                    onMouseDown={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        setOpen(true);
                    }}
                    style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: "none",
                        background: "#8b5cf6",
                        color: "#ffffff",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: autoRunning ? "wait" : "pointer",
                        opacity: autoRunning ? 0.75 : 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                    }}
                >
                    <span>🎬</span>
                    <span>{autoRunning ? "Đang dàn cảnh & chụp 3D..." : "Mở Bàn đạo diễn 3D"}</span>
                </button>
            </div>
        </div>
    );
}

export default definePlugin({
    id: "director-desk",
    name: "Bàn đạo diễn 3D",
    version: "1.0.0",
    description: "Studio đạo diễn 3D: bố cục nhân vật, máy quay, quỹ đạo chuyển động, chụp góc máy và quay video ra canvas",
    nodes: [
        {
            type: "director-desk:studio",
            title: "Bàn đạo diễn 3D",
            icon: "🎬",
            description: "Mở studio 3D để dựng cảnh, chụp góc máy và quay video",
            defaultSize: { width: 350, height: 290 },
            defaultMetadata: {},
            minimapColor: "#8b5cf6",
            hidePanel: true,
            Content: DirectorDeskCard,
        },
    ],
});

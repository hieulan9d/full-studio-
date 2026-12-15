import { getRuntime } from "@infinite-canvas/plugin-sdk";
import type { CanvasAgentOp, CanvasNodeContext, CanvasNodeData } from "@infinite-canvas/plugin-sdk";
import type { ReactElement, ReactNode } from "react";
import {
    compassDirectionEn,
    compileCameraViewPrompt,
    compileIngredientsVideoPrompt,
    compileRelaySegmentPrompts,
    compileStoryboardPrompt,
    renderRouteOverviewDataUrl,
    renderSingleCameraConeDataUrl,
} from "./spatial";
import { blobToDataUrl, getImageDimensions, getMapAssets, loadHtmlImage, normalizeImageDataUrl } from "./image-io";
import { cameraViewKey, contentIdForDataUrl, resolveContentId, videoKey } from "./core/input-key";
import { cameraViewNode, cameraViewStatus, pickCanonicalRef, resolveRoute } from "./core/view-status";
import { createMetrics, newRequestId, runDeduped } from "./core/runner";
import type {
    AiSetCamera,
    AiSetCameraResult,
    AiSetCanonicalRef,
    AiSetMetadata,
    AiSetProvider,
    CameraViewRecord,
    RunMetrics,
    SpacePresetId,
    UpstreamImageItem,
} from "./types";

export { blobToDataUrl, getImageDimensions, getMapAssets, loadHtmlImage, normalizeImageDataUrl } from "./image-io";

const REACT_PORTAL_TYPE = Symbol.for("react.portal");

/**
 * Tạo React 19 Portal gắn trực tiếp vào document.body mà không cần import external "react-dom".
 * Giúp giao diện Studio toàn màn hình thoát hoàn toàn khỏi khung scale/translate của Canvas trong 0ms!
 */
export function createBodyPortal(children: ReactNode, key = "ai-set-studio-portal"): ReactElement | null {
    if (typeof document === "undefined" || !document.body) return null;
    return {
        $$typeof: REACT_PORTAL_TYPE,
        key,
        children,
        containerInfo: document.body,
        implementation: null,
    } as unknown as ReactElement;
}



/**
 * Đọc Blob từ IndexedDB "infinite-canvas" hỗ trợ cả hai kho "image_files" và "media_files"
 * theo storageKey giống hệt cơ chế lưu ảnh của Infinite Canvas & director-desk.
 */
export function readHostIndexedDbImage(storageKey: string): Promise<Blob | null> {
    if (!storageKey || typeof indexedDB === "undefined") {
        return Promise.resolve(null);
    }
    const storeCandidates = ["image_files", "media_files"];
    return new Promise((resolve) => {
        let settled = false;
        let db: IDBDatabase | null = null;
        const finish = (value: Blob | null) => {
            if (db) {
                try {
                    db.close();
                } catch {
                    // Bỏ qua lỗi đóng DB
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
                const availableStores = storeCandidates.filter((name) => db!.objectStoreNames.contains(name));
                if (!availableStores.length) {
                    finish(null);
                    return;
                }

                const tryStoreAt = (index: number) => {
                    if (!db || index >= availableStores.length) {
                        finish(null);
                        return;
                    }
                    try {
                        const tx = db.transaction(availableStores[index], "readonly");
                        const store = tx.objectStore(availableStores[index]);
                        const getReq = store.get(storageKey);
                        getReq.onsuccess = () => {
                            const res = getReq.result as unknown;
                            if (res instanceof Blob) {
                                finish(res);
                            } else if (
                                res &&
                                typeof res === "object" &&
                                "blob" in res &&
                                (res as { blob?: unknown }).blob instanceof Blob
                            ) {
                                finish((res as { blob: Blob }).blob);
                            } else {
                                tryStoreAt(index + 1);
                            }
                        };
                        getReq.onerror = () => tryStoreAt(index + 1);
                    } catch {
                        tryStoreAt(index + 1);
                    }
                };

                tryStoreAt(0);
            };
        } catch {
            finish(null);
        }
    });
}

export async function extractNodeImageDataUrl(node: CanvasNodeData): Promise<UpstreamImageItem | null> {
    if (node.type !== "image" && node.type !== "panorama:viewer" && node.type !== "svg:vector") {
        return null;
    }
    const metadata = (node.metadata ?? {}) as Record<string, unknown>;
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
        primaryImage &&
        typeof primaryImage === "object" &&
        typeof (primaryImage as { storageKey?: unknown }).storageKey === "string"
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

    try {
        if (contentUrl.startsWith("data:image/")) {
            const norm = await normalizeImageDataUrl(contentUrl, 1600, "image/png");
            return {
                nodeId: node.id,
                title: node.title || "Ảnh nối vào",
                dataUrl: norm.dataUrl,
                width: norm.width,
                height: norm.height,
            };
        }

        let rawBlob: Blob | null = null;
        if (node.type === "svg:vector" && rawContent.includes("<svg")) {
            rawBlob = new Blob([rawContent], { type: "image/svg+xml" });
        }
        if (!rawBlob && storageKey) {
            rawBlob = await readHostIndexedDbImage(storageKey);
        }
        if (!rawBlob && contentUrl) {
            const res = await fetch(contentUrl);
            const cType = (res.headers.get("content-type") || "").toLowerCase();
            if (res.ok && !cType.includes("text/html")) {
                rawBlob = await res.blob();
            }
        }
        if (!rawBlob || rawBlob.size === 0) return null;

        const objectUrl = URL.createObjectURL(rawBlob);
        try {
            const norm = await normalizeImageDataUrl(objectUrl, 1600, "image/png");
            return {
                nodeId: node.id,
                title: node.title || "Ảnh nối vào",
                dataUrl: norm.dataUrl,
                width: norm.width,
                height: norm.height,
            };
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    } catch {
        return null;
    }
}

export async function loadAllUpstreamImages(ctx: CanvasNodeContext): Promise<UpstreamImageItem[]> {
    const upstreams = ctx
        .getUpstream()
        .filter((n) => n.type === "image" || n.type === "panorama:viewer" || n.type === "svg:vector")
        .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);

    const results = await Promise.all(upstreams.map((n) => extractNodeImageDataUrl(n)));
    return results.filter((item): item is UpstreamImageItem => Boolean(item));
}

export type { AiSetProvider } from "./types";

/** Kênh tạo ảnh/video: tham số truyền vào > metadata.provider của node > mặc định Flow. */
export function resolveProvider(ctx: CanvasNodeContext, provider?: AiSetProvider): AiSetProvider {
    const p = provider ?? (ctx.node.metadata as { provider?: unknown } | undefined)?.provider;
    return p === "muse" ? "muse" : "flow";
}

/** Muse Image bắt buộc kích thước pixel (truyền "16:9" sẽ ra ảnh xem trước mờ 498x280). */
export function imageSizeFor(provider: AiSetProvider): string {
    return provider === "muse" ? "1536x864" : "16:9";
}

/** Giới hạn ảnh tham chiếu: Muse Image 4 ảnh; Flow Image không giới hạn chặt ở đây. */
export const MUSE_IMAGE_MAX_REFS = 4;
/** Flow Video chế độ Thành phần (reference): tối đa 10 ảnh. */
export const FLOW_VIDEO_MAX_REFS = 10;

export function pickImageModel(ctx: CanvasNodeContext, provider: AiSetProvider = "flow"): string {
    const list = ctx.ai.listModels("image");
    if (provider === "muse") {
        const muse = list.find((m) => m.value === "muse::muse-image") || list.find((m) => m.value.startsWith("muse::"));
        return muse ? muse.value : "muse::muse-image";
    }
    const exact = list.find((m) => m.value === "flow::flow-nano-banana-3");
    if (exact) return exact.value;
    const anyFlow = list.find((m) => m.value.startsWith("flow::"));
    if (anyFlow) return anyFlow.value;
    return ctx.ai.defaultModel("image") || "flow::flow-nano-banana-3";
}

export function pickVideoModel(ctx: CanvasNodeContext, provider: AiSetProvider = "flow"): string {
    const list = ctx.ai.listModels("video");
    if (provider === "muse") {
        const muse = list.find((m) => m.value === "muse::muse-video") || list.find((m) => m.value.startsWith("muse::"));
        return muse ? muse.value : "muse::muse-video";
    }
    const exact = list.find((m) => m.value === "flow::flow-omni-1.2-flash");
    if (exact) return exact.value;
    const anyFlow = list.find((m) => m.value.startsWith("flow::"));
    if (anyFlow) return anyFlow.value;
    return ctx.ai.defaultModel("video") || "flow::flow-omni-1.2-flash";
}

export function pickFlowImageModel(ctx: CanvasNodeContext): string {
    return pickImageModel(ctx, "flow");
}

export function pickFlowVideoModel(ctx: CanvasNodeContext): string {
    return pickVideoModel(ctx, "flow");
}


/**
 * Tìm các node video chặng hạ nguồn đã tạo xong (status === "success" & có metadata.diskPath) theo đúng thứ tự chặng
 */
export function resolveReadyDownstreamRelayVideos(ctx: CanvasNodeContext, meta: AiSetMetadata): CanvasNodeData[] {
    const result: CanvasNodeData[] = [];
    const seen = new Set<string>();

    const isReadyRelayVideo = (n: CanvasNodeData | null | undefined): n is CanvasNodeData => {
        if (!n || n.type !== "video") return false;
        const m = (n.metadata ?? {}) as Record<string, unknown>;
        if (m.isOneTakeStitched || n.id === meta.stitchedVideoNodeId) return false;
        return m.status === "success" && typeof m.diskPath === "string" && Boolean(m.diskPath.trim());
    };

    // 1. Ưu tiên đúng thứ tự relayVideoNodeIds đã lưu
    for (const vidId of meta.relayVideoNodeIds ?? []) {
        const node = ctx.getNode(vidId);
        if (isReadyRelayVideo(node) && !seen.has(node.id)) {
            seen.add(node.id);
            result.push(node);
        }
    }

    // 2. Quét thêm 1-hop & 2-hop hạ nguồn (studio -> video hoặc studio -> image -> video)
    const connections = ctx.getConnections();
    const firstHopIds = new Set(
        connections.filter((c) => c.fromNodeId === ctx.node.id).map((c) => c.toNodeId),
    );
    for (const cam of meta.cameras ?? []) {
        if (cam.view?.nodeId) firstHopIds.add(cam.view.nodeId);
    }

    const candidateVideoNodes: CanvasNodeData[] = [];
    for (const conn of connections) {
        if (conn.fromNodeId === ctx.node.id || firstHopIds.has(conn.fromNodeId)) {
            const target = ctx.getNode(conn.toNodeId);
            if (isReadyRelayVideo(target) && !seen.has(target.id)) {
                seen.add(target.id);
                candidateVideoNodes.push(target);
            }
        }
    }

    candidateVideoNodes.sort((a, b) => {
        const sa = typeof a.metadata?.aiSetSegmentIndex === "number" ? a.metadata.aiSetSegmentIndex : Infinity;
        const sb = typeof b.metadata?.aiSetSegmentIndex === "number" ? b.metadata.aiSetSegmentIndex : Infinity;
        if (sa !== sb) return sa - sb;
        return a.position.y - b.position.y || a.position.x - b.position.x;
    });

    return [...result, ...candidateVideoNodes];
}


// ---------------------------------------------------------------------------
// Khóa đầu vào ảnh góc máy
// ---------------------------------------------------------------------------

export type CameraKeyContext = {
    mapContentId: string;
    preset: SpacePresetId;
    provider: AiSetProvider;
    model: string;
    characterContentId?: string;
    canonicalRefs?: AiSetCanonicalRef[];
    fixedStructure?: string;
};

/** Gom các đầu vào chung cho khóa ảnh (UI dùng để tính trạng thái "cũ" mà không sinh ảnh). */
export function cameraKeyContext(
    ctx: CanvasNodeContext,
    p: {
        mapDataUrl?: string;
        mapContentId?: string;
        preset: SpacePresetId;
        provider?: AiSetProvider;
        withCharacter: boolean;
        characterDataUrl?: string;
        characterContentId?: string;
        canonicalRefs?: AiSetCanonicalRef[];
        fixedStructure?: string;
    },
): CameraKeyContext {
    const provider = resolveProvider(ctx, p.provider);
    const useChar = Boolean(p.withCharacter && (p.characterDataUrl || p.characterContentId));
    return {
        mapContentId: p.mapDataUrl ? resolveContentId(p.mapDataUrl, p.mapContentId) : p.mapContentId || "",
        preset: p.preset,
        provider,
        model: pickImageModel(ctx, provider),
        characterContentId: useChar ? p.characterContentId || contentIdForDataUrl(p.characterDataUrl!) : undefined,
        canonicalRefs: p.canonicalRefs,
        fixedStructure: p.fixedStructure,
    };
}

export function cameraInputKey(kc: CameraKeyContext, cam: AiSetCamera): string {
    return cameraViewKey({
        mapContentId: kc.mapContentId,
        preset: kc.preset,
        provider: kc.provider,
        model: kc.model,
        size: imageSizeFor(kc.provider),
        camera: cam,
        characterContentId: kc.characterContentId,
        canonical: pickCanonicalRef(cam, kc.canonicalRefs),
        fixedStructure: kc.fixedStructure,
    });
}

export type CameraPatch = Partial<Pick<AiSetCamera, "view" | "previousViewNodeIds">>;

/** Ghép patch theo uid vào danh sách camera mới nhất (không ghi đè chỉnh sửa khác của người dùng). */
/** Sửa node ảnh tại chỗ: xóa ảnh đã lưu cũ, nếu không host sẽ nạp lại storageKey cũ khi mở dự án. */
const CLEAR_STORED_IMAGE = { storageKey: undefined, images: undefined, bytes: undefined, mimeType: undefined };

export function applyCameraPatches(cameras: AiSetCamera[], patches: Map<string, CameraPatch> | Record<string, CameraPatch>): AiSetCamera[] {
    const get = (uid: string) => (patches instanceof Map ? patches.get(uid) : patches[uid]);
    return cameras.map((c) => {
        const p = get(c.uid);
        return p ? { ...c, ...p } : c;
    });
}

// ---------------------------------------------------------------------------
// Kế hoạch ảnh tham chiếu
// ---------------------------------------------------------------------------

export type RefPlanItem = {
    label: string;
    dataUrl: string;
    /** Dòng mô tả vai trò, n = số thứ tự thật của ảnh khi gửi. */
    line: (n: number) => string;
    /** Cao hơn = giữ lại khi vượt giới hạn. */
    priority: number;
};

/** Giữ thứ tự ảnh; vượt giới hạn thì loại mục ưu tiên thấp, báo tên + lý do; dòng mô tả đánh số theo ảnh thật gửi đi. */
export function planReferences(items: RefPlanItem[], max: number): { refs: string[]; lines: string[]; dropped: string[] } {
    const keep = new Set([...items].sort((a, b) => b.priority - a.priority).slice(0, Math.max(0, max)));
    const kept = items.filter((i) => keep.has(i));
    return {
        refs: kept.map((i) => i.dataUrl),
        lines: kept.map((i, n) => i.line(n + 1)),
        dropped: items.filter((i) => !keep.has(i)).map((i) => `${i.label}: vượt giới hạn ${max} ảnh tham chiếu của provider`),
    };
}

const mapRefLine = (n: number) => `Reference Image ${n} is the clean master map reference: the 3D cutaway layout of the whole set.`;
const coneRefLine = (n: number) =>
    `Reference Image ${n} is the cone-marked map reference: the same map with a red dot and red cone marking this camera's standing point and viewing direction.`;
const charRefLine = (n: number) =>
    `Reference Image ${n} is the character reference: it defines IDENTITY ONLY (face, hair, outfit, body proportions), never the room layout.`;
const canonicalRefLine = (ref: AiSetCanonicalRef) => (n: number) =>
    `Reference Image ${n} is the zone reference photo of "${ref.zone}" looking ${compassDirectionEn(ref.facingYaw)}: it defines LAYOUT ONLY — keep its architecture, door/window/arch positions, furniture placement, colours and lighting identical wherever they are visible from this camera; reframe to this camera, do not copy its framing or people.${ref.visibleObjects?.trim() ? ` Objects in it: ${ref.visibleObjects.trim()}.` : ""}`;

function maxImageRefs(provider: AiSetProvider): number {
    return provider === "muse" ? MUSE_IMAGE_MAX_REFS : Number.POSITIVE_INFINITY;
}

// ---------------------------------------------------------------------------
// Sinh ảnh góc máy song song
// ---------------------------------------------------------------------------

type ViewJobResult = { result: AiSetCameraResult; patch: CameraPatch | null };

/**
 * Sinh SONG SONG ảnh góc máy cho các camera đích.
 * - Dùng lại ảnh còn tồn tại khi khóa đầu vào khớp (trừ newVariant), gộp yêu cầu trùng đang chạy.
 * - Áp ops ngay cho từng góc (hiện sớm) và báo qua onCameraResult.
 * - Kết quả về muộn khi camera đã đổi/bị xóa → lưu thành node "bản cũ" (previousViewNodeIds), không thay ảnh hiện hành.
 * - Lỗi → giữ ảnh tốt cũ, đặt view.status = "error".
 */
export async function generateParallelCameraViews(params: {
    ctx: CanvasNodeContext;
    mapDataUrl: string;
    mapContentId?: string;
    preset: SpacePresetId;
    cameras: AiSetCamera[];
    /** uid các camera cần sinh; mặc định tất cả. */
    targetUids?: string[];
    withCharacter: boolean;
    characterDataUrl?: string;
    characterContentId?: string;
    canonicalRefs?: AiSetCanonicalRef[];
    fixedStructure?: string;
    provider?: AiSetProvider;
    newVariant?: boolean;
    requestId?: string;
    /** Đọc camera mới nhất lúc kết quả về (chống ghi đè khi người dùng kéo/xóa trong lúc chờ). */
    getLatestCameras?: () => AiSetCamera[];
    onCameraResult?: (result: AiSetCameraResult, patch: CameraPatch | null) => void;
    onProgress?: (msg: string) => void;
}): Promise<{ updatedCameras: AiSetCamera[]; cameraResults: AiSetCameraResult[]; metrics: RunMetrics }> {
    const { ctx, mapDataUrl, preset, cameras, onProgress, onCameraResult } = params;
    const timer = createMetrics();
    const requestId = params.requestId || newRequestId();
    const newVariant = Boolean(params.newVariant);
    const getLatest = () => params.getLatestCameras?.() ?? cameras;
    const kc = cameraKeyContext(ctx, params);
    const provider = kc.provider;
    const useChar = Boolean(kc.characterContentId && params.characterDataUrl);
    const targetSet = params.targetUids ? new Set(params.targetUids) : null;
    const targets = cameras.filter((c) => !targetSet || targetSet.has(c.uid));
    const patches = new Map<string, CameraPatch>();
    const results: AiSetCameraResult[] = [];
    const record = (r: ViewJobResult) => {
        if (r.patch) patches.set(r.result.uid, r.patch);
        results.push(r.result);
        onCameraResult?.(r.result, r.patch);
    };

    // 1. Tách góc dùng lại được (không cần giải mã bản đồ nếu tất cả đều dùng lại)
    const jobs: Array<{ cam: AiSetCamera; key: string }> = [];
    for (const cam of targets) {
        const key = cameraInputKey(kc, cam);
        const existing = cameraViewNode(ctx.getNode, cam);
        if (!newVariant && existing && cam.view?.inputKey === key) {
            timer.metrics.reused++;
            record({
                result: { uid: cam.uid, label: cam.id, status: "reused", nodeId: existing.id },
                patch: cam.view.status === "ok" ? null : { view: { ...cam.view, status: "ok", error: undefined } },
            });
        } else {
            jobs.push({ cam, key });
        }
    }
    if (!jobs.length) {
        timer.prepDone();
        return { updatedCameras: applyCameraPatches(getLatest(), patches), cameraResults: results, metrics: timer.finish() };
    }

    // 2. Chuẩn bị chung: bản đồ (cache theo mapContentId) + ảnh chuẩn khu vực cần dùng
    const map = await getMapAssets(mapDataUrl, kc.mapContentId);
    const canonicalImages = new Map<string, Promise<string | null>>();
    for (const { cam } of jobs) {
        const ref = pickCanonicalRef(cam, kc.canonicalRefs);
        if (ref && !canonicalImages.has(ref.uid)) {
            const node = ctx.getNode(ref.sourceNodeId);
            canonicalImages.set(ref.uid, node ? extractNodeImageDataUrl(node).then((it) => it?.dataUrl ?? null) : Promise.resolve(null));
        }
    }
    await Promise.all(canonicalImages.values());
    timer.prepDone();
    onProgress?.(`Đang sinh ${jobs.length} góc máy (dùng lại ${timer.metrics.reused}) bằng ${kc.model}...`);

    const baseX = ctx.node.position.x + ctx.node.width + 90;
    const baseY = ctx.node.position.y;
    const nodeW = 384;
    const rowGap = 256;

    const produce = async (cam: AiSetCamera, key: string): Promise<ViewJobResult> => {
        const camIdx = cameras.indexOf(cam);
        const canonical = pickCanonicalRef(cam, kc.canonicalRefs);
        const canonicalUrl = canonical ? await canonicalImages.get(canonical.uid) : null;
        const items: RefPlanItem[] = [
            { label: "Bản đồ sạch", dataUrl: map.clean.dataUrl, line: mapRefLine, priority: 4 },
            { label: "Bản đồ có nón camera", dataUrl: renderSingleCameraConeDataUrl(map.img, cam), line: coneRefLine, priority: 5 },
            ...(canonical && canonicalUrl
                ? [{ label: `Ảnh chuẩn "${canonical.zone}"`, dataUrl: canonicalUrl, line: canonicalRefLine(canonical), priority: 2 }]
                : []),
            ...(useChar ? [{ label: "Nhân vật", dataUrl: params.characterDataUrl!, line: charRefLine, priority: 3 }] : []),
        ];
        const plan = planReferences(items, maxImageRefs(provider));
        const dropped = [
            ...plan.dropped,
            ...(canonical && !canonicalUrl ? [`Ảnh chuẩn "${canonical.zone}": không đọc được node ${canonical.sourceNodeId}`] : []),
        ];
        const charKept = useChar && plan.refs.includes(params.characterDataUrl!);
        const prompt = [
            compileCameraViewPrompt(preset, cam, cameras, Math.max(0, camIdx), charKept, { aspect: map.aspect, referenceLines: plan.lines }),
            params.fixedStructure?.trim() ? `FIXED STRUCTURE (never changes between shots): ${params.fixedStructure.trim()}.` : "",
            cam.sceneState?.trim() ? `SCENE STATE for this shot: ${cam.sceneState.trim()}.` : "",
        ]
            .filter(Boolean)
            .join(" ");

        const res = await timer.timeProvider(() =>
            ctx.ai.generateImage(prompt, { model: kc.model, size: imageSizeFor(provider), count: 1, references: plan.refs }),
        );
        const outUrl = res.images?.[0];
        if (!outUrl) throw new Error(`Không nhận được ảnh trả về cho góc ${cam.id} (${cam.name})`);
        // Kênh ảnh đôi khi trả lại chính ảnh tham chiếu (bản đồ, nón camera...) thay cho ảnh mới: không nhận là góc máy
        const outId = contentIdForDataUrl(outUrl);
        const echoIdx = plan.refs.findIndex((r) => contentIdForDataUrl(r) === outId);
        if (echoIdx >= 0) {
            throw new Error(`Kênh ảnh trả lại ảnh tham chiếu ${echoIdx + 1} thay cho góc ${cam.id} (${cam.name}); bấm Thử lại.`);
        }
        const dims = await getImageDimensions(outUrl);
        timer.firstResult();

        // Dự án đã đổi trong lúc chờ: không ghi ảnh sang dự án khác
        if (!ctx.getNode(ctx.node.id)) throw new Error("Dự án đã đổi trong lúc sinh, bỏ kết quả góc này.");
        // Kiểm tra camera lúc kết quả về
        const latest = getLatest().find((c) => c.uid === cam.uid);
        const current = Boolean(latest && cameraInputKey(kc, latest) === key);
        const base = current && latest ? latest : cam;
        const existing = cameraViewNode(ctx.getNode, base);
        const inPlace = current && !newVariant && existing;
        const nodeId = inPlace ? existing.id : `img-aiset-${cam.uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const title = current ? `📸 ${base.id}: ${base.name}` : `🕘 ${base.id}: ${base.name} (bản cũ)`;
        const nodeH = Math.max(190, Math.round((nodeW * dims.height) / Math.max(1, dims.width)));
        const metadata = {
            content: outUrl,
            prompt,
            naturalWidth: dims.width,
            naturalHeight: dims.height,
            aiSetCameraUid: cam.uid,
            aiSetCameraId: base.id,
            aiSetInputKey: key,
            aiSetRequestId: requestId,
            status: "success" as const,
        };
        const ops: CanvasAgentOp[] = inPlace
            ? [{ type: "update_node", id: nodeId, patch: { title, width: nodeW, height: nodeH }, metadata: { ...metadata, ...CLEAR_STORED_IMAGE } }]
            : [
                  {
                      type: "add_node",
                      id: nodeId,
                      nodeType: "image",
                      title,
                      position: { x: baseX + (current ? 0 : nodeW + 40), y: baseY + Math.max(0, camIdx) * rowGap },
                      width: nodeW,
                      height: nodeH,
                      metadata,
                  },
                  { type: "connect_nodes", fromNodeId: ctx.node.id, toNodeId: nodeId },
              ];
        ctx.applyOps(ops);

        const view: CameraViewRecord = { nodeId, inputKey: key, requestId, status: "ok", at: new Date().toISOString() };
        const prev = base.previousViewNodeIds ?? [];
        const patch: CameraPatch | null = current
            ? { view, ...(existing && !inPlace ? { previousViewNodeIds: [...prev, existing.id] } : {}) }
            : latest
              ? { previousViewNodeIds: [...(latest.previousViewNodeIds ?? []), nodeId] }
              : null;
        return {
            result: { uid: cam.uid, label: base.id, status: current ? "ok" : "stale", nodeId, ...(dropped.length ? { droppedRefs: dropped } : {}) },
            patch,
        };
    };

    // 3. Chạy song song; mỗi góc xong là hiện ngay; lỗi một góc không làm mất góc khác
    await Promise.allSettled(
        jobs.map(async ({ cam, key }) => {
            const { promise, deduped } = runDeduped(`${ctx.node.id}|${key}${newVariant ? "#variant" : ""}`, () => produce(cam, key));
            if (deduped) timer.metrics.deduped++;
            try {
                record(await promise);
            } catch (err) {
                const error = err instanceof Error ? err.message : String(err);
                const latest = getLatest().find((c) => c.uid === cam.uid);
                const current = latest && ctx.getNode(ctx.node.id) && cameraInputKey(kc, latest) === key;
                record({
                    result: { uid: cam.uid, label: latest?.id ?? cam.id, status: "error", error },
                    patch: current
                        ? { view: { nodeId: latest.view?.nodeId, inputKey: latest.view?.inputKey, requestId, status: "error", error, at: new Date().toISOString() } }
                        : null,
                });
            }
        }),
    );

    // Không đè view của lượt sinh khác đã về sau lượt này
    const latestCams = getLatest();
    for (const c of latestCams) {
        const p = patches.get(c.uid);
        if (p?.view && c.view && c.view.requestId !== requestId && c.view.at > p.view.at) patches.delete(c.uid);
    }
    return { updatedCameras: applyCameraPatches(latestCams, patches), cameraResults: results, metrics: timer.finish() };
}

/**
 * Vẽ storyboard bằng MODEL ẢNH (tốn lượt tạo ảnh). Bản xem nhanh không dùng model: buildQuickViewSheet.
 */
export async function generateStoryboardSheet(params: {
    ctx: CanvasNodeContext;
    mapDataUrl: string;
    mapContentId?: string;
    preset: SpacePresetId;
    cameras: AiSetCamera[];
    characterDataUrl?: string;
    existingStoryboardNodeId?: string;
    provider?: AiSetProvider;
}): Promise<string> {
    const { ctx, mapDataUrl, preset, cameras, characterDataUrl, existingStoryboardNodeId } = params;
    const map = await getMapAssets(mapDataUrl, params.mapContentId);
    const provider = resolveProvider(ctx, params.provider);
    const model = pickImageModel(ctx, provider);
    const plan = planReferences(
        [
            { label: "Bản đồ sạch", dataUrl: map.clean.dataUrl, line: mapRefLine, priority: 3 },
            {
                label: "Bản đồ tuyến máy",
                dataUrl: renderRouteOverviewDataUrl(map.img, cameras, true),
                line: (n) => `Reference Image ${n} is the route-marked map: the same map with every camera pin and the camera route drawn on it.`,
                priority: 2,
            },
            ...(characterDataUrl ? [{ label: "Nhân vật", dataUrl: characterDataUrl, line: charRefLine, priority: 1 }] : []),
        ],
        maxImageRefs(provider),
    );
    const prompt = compileStoryboardPrompt(preset, cameras, Boolean(characterDataUrl && plan.refs.includes(characterDataUrl)), {
        aspect: map.aspect,
        referenceLines: plan.lines,
    });

    const res = await ctx.ai.generateImage(prompt, { model, size: imageSizeFor(provider), count: 1, references: plan.refs });
    const outUrl = res.images?.[0];
    if (!outUrl) {
        throw new Error("Không nhận được ảnh Storyboard từ model tạo ảnh.");
    }
    const dims = await getImageDimensions(outUrl);
    const nodeW = 440;
    const nodeH = Math.max(220, Math.round((nodeW * dims.height) / Math.max(1, dims.width)));
    const existing = existingStoryboardNodeId ? ctx.getNode(existingStoryboardNodeId) : null;
    const reuse = existing && existing.type === "image";
    const nodeId = reuse ? existing.id : `img-aiset-storyboard-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const title = "✏️ Storyboard AI (dùng model ảnh)";
    const metadata = { content: outUrl, prompt, naturalWidth: dims.width, naturalHeight: dims.height, isAiSetStoryboard: true, status: "success" as const };
    ctx.applyOps(
        reuse
            ? [{ type: "update_node", id: nodeId, patch: { title, width: nodeW, height: nodeH }, metadata: { ...metadata, ...CLEAR_STORED_IMAGE } }]
            : [
                  {
                      type: "add_node",
                      id: nodeId,
                      nodeType: "image",
                      title,
                      position: { x: ctx.node.position.x, y: ctx.node.position.y - nodeH - 48 },
                      width: nodeW,
                      height: nodeH,
                      metadata,
                  },
                  { type: "connect_nodes", fromNodeId: ctx.node.id, toNodeId: nodeId },
              ],
    );
    return nodeId;
}

/**
 * XEM NHANH: ghép lưới từ ảnh góc đã có bằng canvas 2D (nhãn, tên, hành động, thời lượng; ô "THIẾU ẢNH").
 * KHÔNG gọi model. Tạo/cập nhật node ảnh `isAiSetQuickView: true`.
 */
export async function buildQuickViewSheet(params: {
    ctx: CanvasNodeContext;
    cameras: AiSetCamera[];
    existingNodeId?: string;
    /** Thời lượng theo uid (giây), nếu có. */
    secondsByUid?: Record<string, string | number>;
    /** Khóa đầu vào hiện tại theo uid để đánh dấu ảnh cũ. */
    currentKeys?: Record<string, string>;
}): Promise<{ nodeId: string; missingLabels: string[] }> {
    const { ctx, cameras, secondsByUid, currentKeys } = params;
    if (!cameras.length) throw new Error("Chưa có camera nào để xem nhanh.");
    const cellW = 480;
    const imgH = 270;
    const capH = 78;
    const pad = 12;
    const cols = cameras.length <= 2 ? cameras.length : cameras.length <= 4 ? 2 : 3;
    const rows = Math.ceil(cameras.length / cols);
    const canvas = document.createElement("canvas");
    canvas.width = pad + cols * (cellW + pad);
    canvas.height = pad + rows * (imgH + capH + pad);
    const g = canvas.getContext("2d");
    if (!g) throw new Error("Trình duyệt không hỗ trợ canvas 2D.");
    g.fillStyle = "#0f172a";
    g.fillRect(0, 0, canvas.width, canvas.height);

    const images = await Promise.all(
        cameras.map(async (cam) => {
            const node = cameraViewNode(ctx.getNode, cam);
            const item = node ? await extractNodeImageDataUrl(node) : null;
            return item ? loadHtmlImage(item.dataUrl).catch(() => null) : null;
        }),
    );
    const missing: string[] = [];
    const fit = (text: string, maxW: number) => {
        let t = text;
        while (t.length > 1 && g.measureText(t).width > maxW) t = t.slice(0, -2);
        return t === text ? t : `${t}…`;
    };

    cameras.forEach((cam, i) => {
        const x = pad + (i % cols) * (cellW + pad);
        const y = pad + Math.floor(i / cols) * (imgH + capH + pad);
        const img = images[i];
        const status = cameraViewStatus(ctx.getNode, cam, currentKeys?.[cam.uid]);
        if (img) {
            const s = Math.max(cellW / (img.naturalWidth || cellW), imgH / (img.naturalHeight || imgH));
            const w = (img.naturalWidth || cellW) * s;
            const h = (img.naturalHeight || imgH) * s;
            g.save();
            g.beginPath();
            g.rect(x, y, cellW, imgH);
            g.clip();
            g.drawImage(img, x + (cellW - w) / 2, y + (imgH - h) / 2, w, h);
            g.restore();
        } else {
            missing.push(cam.id);
            g.fillStyle = "#1e293b";
            g.fillRect(x, y, cellW, imgH);
            g.strokeStyle = "#ef4444";
            g.setLineDash([10, 8]);
            g.lineWidth = 3;
            g.strokeRect(x + 2, y + 2, cellW - 4, imgH - 4);
            g.setLineDash([]);
            g.fillStyle = "#f87171";
            g.font = "bold 34px sans-serif";
            g.textAlign = "center";
            g.fillText("THIẾU ẢNH", x + cellW / 2, y + imgH / 2 + 12);
            g.textAlign = "left";
        }
        if (img && status !== "ok") {
            g.fillStyle = status === "stale" ? "#f59e0b" : "#ef4444";
            g.fillRect(x + cellW - 150, y + 8, 142, 30);
            g.fillStyle = "#111827";
            g.font = "bold 18px sans-serif";
            g.fillText(status === "stale" ? "ẢNH CŨ" : status === "error" ? "LỖI LẦN TẠO" : "ĐANG TẠO", x + cellW - 142, y + 30);
        }
        g.fillStyle = "#111827";
        g.fillRect(x, y + imgH, cellW, capH);
        const secs = secondsByUid?.[cam.uid];
        g.fillStyle = "#facc15";
        g.font = "bold 22px sans-serif";
        g.fillText(fit(`${cam.id} · ${cam.name}${secs !== undefined && secs !== "" ? ` · ${secs}s` : ""}`, cellW - 20), x + 10, y + imgH + 28);
        g.fillStyle = "#e5e7eb";
        g.font = "17px sans-serif";
        const sub = [cam.action?.trim(), cam.dialogue?.trim() ? `💬 ${cam.dialogue.trim()}` : ""].filter(Boolean).join(" — ");
        g.fillText(fit(sub || "(không ghi hành động)", cellW - 20), x + 10, y + imgH + 58);
    });

    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const nodeW = 480;
    const nodeH = Math.max(200, Math.round((nodeW * canvas.height) / canvas.width));
    const existing = params.existingNodeId ? ctx.getNode(params.existingNodeId) : null;
    const reuse = existing && existing.type === "image";
    const nodeId = reuse ? existing.id : `img-aiset-quickview-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const title = `👁 Xem nhanh ${cameras.length} cảnh${missing.length ? ` (thiếu ${missing.join(", ")})` : ""}`;
    const metadata = {
        content: dataUrl,
        naturalWidth: canvas.width,
        naturalHeight: canvas.height,
        isAiSetQuickView: true,
        status: "success" as const,
    };
    ctx.applyOps(
        reuse
            ? [{ type: "update_node", id: nodeId, patch: { title, width: nodeW, height: nodeH }, metadata: { ...metadata, ...CLEAR_STORED_IMAGE } }]
            : [
                  {
                      type: "add_node",
                      id: nodeId,
                      nodeType: "image",
                      title,
                      position: { x: ctx.node.position.x, y: ctx.node.position.y - nodeH - 48 },
                      width: nodeW,
                      height: nodeH,
                      metadata,
                  },
                  { type: "connect_nodes", fromNodeId: ctx.node.id, toNodeId: nodeId },
              ],
    );
    return { nodeId, missingLabels: missing };
}

// ---------------------------------------------------------------------------
// Video Follow / Relay
// ---------------------------------------------------------------------------

/** Đuôi prompt cho clip không lời (theo quy tắc an toàn prompt của canvas). */
export const NO_TALK_SUFFIX = "No speech, mouth closed, no talking, no text overlays, no captions, no logos, no music.";
/** Đuôi prompt cho clip CÓ thoại: vẫn cấm chữ/logo/nhạc, không cấm nói. */
export const NO_OVERLAY_SUFFIX = "No text overlays, no captions, no logos, no music.";

/** Dòng thoại (tiếng Việt, ghi rõ ai nói); rỗng nếu im lặng hoặc không có thoại. */
function dialogueClause(cameras: AiSetCamera[], silent?: boolean): string {
    if (silent) return "";
    const lines = cameras.filter((c) => c.dialogue?.trim()).map((c) => `at ${c.name || c.id}: "${c.dialogue!.trim()}"`);
    if (!lines.length) return "";
    return `DIALOGUE, spoken aloud in Vietnamese with natural lip-sync, exact words, in this order (the speaker named before ":" says the line; if no name is given, the main visible character speaks): ${lines.join("; ")}.`;
}

function audioTail(cameras: AiSetCamera[], silent?: boolean): string {
    const d = dialogueClause(cameras, silent);
    return d ? `${d} ${NO_OVERLAY_SUFFIX}` : NO_TALK_SUFFIX;
}

/** Video đã tạo cùng khóa (của chính node studio này), chưa lỗi → dùng lại thay vì tạo lần nữa. */
function findVideoByKey(ctx: CanvasNodeContext, key: string): CanvasNodeData | undefined {
    return ctx
        .getNodes()
        .find((n) => n.type === "video" && n.metadata?.aiSetVideoKey === key && n.metadata?.aiSetOwnerId === ctx.node.id && n.metadata?.status !== "error");
}

const clampSeconds = (provider: AiSetProvider, raw: string | undefined, def: number) => {
    const v = Math.round(Number(raw ?? def)) || def;
    return String(Math.max(provider === "muse" ? 1 : 3, Math.min(provider === "muse" ? 10 : 15, v)));
};

/**
 * Tạo chuỗi chặng Fi→Fi+1 theo resolveRoute: thiếu điểm nào thì báo đúng nhãn, KHÔNG nhảy qua điểm thiếu.
 * Chặng có cùng khóa đã tạo (chưa lỗi) được dùng lại.
 */
export function spawnParallelRelayVideos(params: {
    ctx: CanvasNodeContext;
    preset: SpacePresetId;
    cameras: AiSetCamera[];
    startUid?: string;
    /** Prompt chặng tính trên TOÀN BỘ cameras (chỉ số i = chặng cameras[i]→cameras[i+1]). */
    customSegmentPrompts?: string[];
    seconds?: string;
    provider?: AiSetProvider;
    aspect?: number;
    silent?: boolean;
    newVariant?: boolean;
}): string[] {
    const { ctx, preset, cameras, customSegmentPrompts } = params;
    const provider = resolveProvider(ctx, params.provider);
    const seconds = clampSeconds(provider, params.seconds, 6);
    const route = resolveRoute({ cameras, startUid: params.startUid, mode: "relay", getNode: ctx.getNode });
    if (!route.ok) throw new Error(route.message);
    const frames = route.frames;
    const offset = cameras.indexOf(route.cameras[0]);

    const videoModel = pickVideoModel(ctx, provider);
    const autoPrompts = compileRelaySegmentPrompts(preset, route.cameras, seconds, { aspect: params.aspect });
    const maxRight = Math.max(...frames.map((f) => f.node.position.x + f.node.width), ctx.node.position.x + ctx.node.width);
    const startX = maxRight + 100;
    const baseY = Math.min(...frames.map((f) => f.node.position.y));

    const ops: CanvasAgentOp[] = [];
    const videoNodeIds: string[] = [];
    for (let i = 0; i < frames.length - 1; i++) {
        const a = frames[i];
        const b = frames[i + 1];
        const nameA = a.camera.name || a.label;
        const nameB = b.camera.name || b.label;
        const baseSegPrompt =
            customSegmentPrompts?.[offset + i]?.trim() ||
            autoPrompts[i] ||
            `Continuous unbroken ${seconds}s One-Take camera tracking shot moving smoothly from Start Frame (${nameA}) to End Frame (${nameB}), locked spatial geometry and consistent lighting.`;
        // Muse không nhận khung cuối: mô tả rõ điểm đến bằng lời để bù.
        const withTarget =
            provider === "muse"
                ? `${baseSegPrompt}\nThe shot starts exactly on the reference image (${nameA}) and must end framed on ${nameB}, keeping the same architecture, doors, furniture and lighting as the reference.`
                : baseSegPrompt;
        const segPrompt = baseSegPrompt.includes("No speech") ? withTarget : `${withTarget}\n${audioTail([a.camera], params.silent)}`;
        const mode = provider === "muse" ? "first" : "frames";
        const key = videoKey({
            frameKeys: (provider === "muse" ? [a] : [a, b]).map((f) => f.camera.view?.inputKey || f.node.id),
            prompt: segPrompt,
            dialogue: params.silent ? "" : a.camera.dialogue,
            startState: a.camera.sceneState,
            endState: b.camera.sceneState,
            model: videoModel,
            seconds,
            size: "16:9",
            mode,
            silent: Boolean(params.silent),
        });
        const existing = params.newVariant ? undefined : findVideoByKey(ctx, key);
        if (existing) {
            videoNodeIds.push(existing.id);
            continue;
        }
        const vidId = `vid-aiset-relay-${i + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        videoNodeIds.push(vidId);
        ops.push({
            type: "add_node",
            id: vidId,
            nodeType: "video",
            title: `🎬 Chặng ${i + 1}: ${a.label} → ${b.label}${provider === "muse" ? " (Muse)" : ""}`,
            position: { x: startX, y: baseY + i * 290 },
            width: 420,
            height: 260,
            metadata: {
                generationMode: "video",
                model: videoModel,
                ...(provider === "muse" ? {} : { videoMode: "frames" }),
                size: "16:9",
                seconds,
                composerContent: segPrompt,
                prompt: segPrompt,
                aiSetSegmentIndex: offset + i,
                aiSetVideoKey: key,
                aiSetOwnerId: ctx.node.id,
                status: "idle",
            },
        });
        // Thứ tự connect_nodes quyết định Khung đầu = Fi, Khung cuối = Fi+1 (Muse chỉ dùng khung đầu)
        ops.push({ type: "connect_nodes", fromNodeId: a.node.id, toNodeId: vidId });
        if (provider !== "muse") ops.push({ type: "connect_nodes", fromNodeId: b.node.id, toNodeId: vidId });
        ops.push({ type: "run_generation", nodeId: vidId, mode: "video", prompt: segPrompt });
    }
    ops.push({ type: "select_nodes", ids: videoNodeIds });
    ctx.applyOps(ops);
    return videoNodeIds;
}

/**
 * Prompt cho video One-Take CHỈ KHUNG ĐẦU: máy đi theo sau lưng nhân vật qua lần lượt các điểm (từ điểm bắt đầu).
 * Có thoại (và không silent) → đưa lời thoại vào, KHÔNG nối NO_TALK_SUFFIX.
 */
export function compileFollowOneTakePrompt(cameras: AiSetCamera[], seconds: string, opts?: { silent?: boolean }): string {
    const stops = cameras.map((c, i) => {
        const name = c.name || c.id || `điểm ${i + 1}`;
        const act = c.action?.trim();
        return act ? `${name} (${act})` : name;
    });
    const route = stops.length > 1 ? stops.join(", then ") : stops[0] || "the space";
    return [
        `One continuous unbroken Steadicam shot, ${seconds} seconds, eye level, absolutely no cuts, no dissolves, no scene changes.`,
        `Starts exactly on the start frame (${cameras[0]?.name || cameras[0]?.id || "C1"}).`,
        `The camera follows the subject smoothly a few steps behind, always moving in the same direction the subject walks, through: ${route}.`,
        "The space stays physically consistent: every wall, door and piece of furniture keeps its position, shape, colour and number as the camera moves; nothing appears, disappears or rearranges; doors keep the same number of leaves.",
        "Same person and same clothes throughout. Realistic, natural pace.",
        audioTail(cameras, opts?.silent),
    ].join(" ");
}

/**
 * Tạo 1 video One-Take từ KHUNG ĐẦU của đúng camera bắt đầu (startUid: uid hoặc nhãn C#; mặc định camera đầu).
 * Thiếu ảnh điểm bắt đầu → throw "Thiếu ảnh C1 ..." (không lấy ảnh camera khác).
 */
export function spawnFollowOneTakeVideo(params: {
    ctx: CanvasNodeContext;
    cameras: AiSetCamera[];
    startUid?: string;
    seconds?: string;
    provider?: AiSetProvider;
    customPrompt?: string;
    silent?: boolean;
    newVariant?: boolean;
}): string {
    const { ctx, cameras, customPrompt } = params;
    const provider = resolveProvider(ctx, params.provider);
    const route = resolveRoute({ cameras, startUid: params.startUid, mode: "follow", getNode: ctx.getNode });
    if (!route.ok) throw new Error(route.message);
    const start = route.frames[0];
    const seconds = clampSeconds(provider, params.seconds, 12);
    const prompt = customPrompt?.trim() || compileFollowOneTakePrompt(route.cameras, seconds, { silent: params.silent });
    const model = pickVideoModel(ctx, provider);
    const key = videoKey({
        frameKeys: [start.camera.view?.inputKey || start.node.id],
        prompt,
        model,
        seconds,
        size: "16:9",
        mode: "follow",
        silent: Boolean(params.silent),
    });
    const existing = params.newVariant ? undefined : findVideoByKey(ctx, key);
    if (existing) {
        ctx.applyOps([{ type: "select_nodes", ids: [existing.id] }]);
        return existing.id;
    }
    const vidId = `vid-aiset-follow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    ctx.applyOps([
        {
            type: "add_node",
            id: vidId,
            nodeType: "video",
            title: `🎬 One-Take đi theo từ ${start.label} ${seconds}s (chỉ khung đầu)${provider === "muse" ? " (Muse)" : ""}`,
            position: {
                x: Math.max(start.node.position.x + start.node.width, ctx.node.position.x + ctx.node.width) + 100,
                y: start.node.position.y,
            },
            width: 420,
            height: 260,
            metadata: {
                generationMode: "video",
                model,
                ...(provider === "muse" ? {} : { videoMode: "frames" }),
                size: "16:9",
                seconds,
                composerContent: prompt,
                prompt,
                aiSetVideoKey: key,
                aiSetOwnerId: ctx.node.id,
                aiSetFollowStartUid: start.uid,
                status: "idle",
            },
        },
        // chỉ nối khung đầu: Flow "frames" với 1 ảnh = khung đầu, không có khung cuối để ép khớp
        { type: "connect_nodes", fromNodeId: start.node.id, toNodeId: vidId },
        { type: "run_generation", nodeId: vidId, mode: "video", prompt },
        { type: "select_nodes", ids: [vidId] },
    ]);
    return vidId;
}


/**
 * Tạo 1 Video Đa Thành Phần (Flow Ingredients 15s, videoMode: "reference", tối đa 10 ảnh). Chỉ Flow: Muse Video chỉ nhận 1 ảnh.
 */
export function spawnIngredients15sVideo(params: {
    ctx: CanvasNodeContext;
    preset: SpacePresetId;
    cameras: AiSetCamera[];
    frameNodes: CanvasNodeData[];
    characterNodeId?: string;
    customPrompt?: string;
}): string {
    const { ctx, preset, cameras, frameNodes, characterNodeId, customPrompt } = params;
    const charNode = characterNodeId ? ctx.getNode(characterNodeId) : null;
    const validCharNode = charNode && charNode.type === "image" ? charNode : null;

    const refNodes: CanvasNodeData[] = [];
    const seen = new Set<string>();
    if (validCharNode) {
        refNodes.push(validCharNode);
        seen.add(validCharNode.id);
    }
    for (const fn of frameNodes) {
        if (refNodes.length >= FLOW_VIDEO_MAX_REFS) break;
        if (!seen.has(fn.id)) {
            seen.add(fn.id);
            refNodes.push(fn);
        }
    }
    if (!refNodes.length) {
        throw new Error("Cần ít nhất 1 node ảnh góc máy trên Canvas để tạo Video Đa Thành Phần 15s.");
    }

    const flowVideoModel = pickFlowVideoModel(ctx);
    const prompt =
        customPrompt?.trim() ||
        compileIngredientsVideoPrompt(preset, cameras, Boolean(validCharNode));
    const maxRight = Math.max(...refNodes.map((n) => n.position.x + n.width), ctx.node.position.x + ctx.node.width);
    const minY = Math.min(...refNodes.map((n) => n.position.y));
    const vidId = `vid-aiset-ingredients-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const ops: CanvasAgentOp[] = [
        {
            type: "add_node",
            id: vidId,
            nodeType: "video",
            title: "🎬 Video Đa Thành Phần (Flow 15s)",
            position: { x: maxRight + 100, y: minY },
            width: 420,
            height: 260,
            metadata: {
                generationMode: "video",
                model: flowVideoModel,
                videoMode: "reference",
                size: "16:9",
                seconds: "15",
                composerContent: prompt,
                prompt,
                status: "idle",
            },
        },
        ...refNodes.map(
            (src): CanvasAgentOp => ({
                type: "connect_nodes",
                fromNodeId: src.id,
                toNodeId: vidId,
            }),
        ),
        {
            type: "run_generation",
            nodeId: vidId,
            mode: "video",
            prompt,
        },
        {
            type: "select_nodes",
            ids: [vidId],
        },
    ];

    ctx.applyOps(ops);
    return vidId;
}

/**
 * Đưa 1 góc máy đã có node ảnh sang Bàn đạo diễn 3D (director-desk:studio) chỉ bằng 1 cú bấm (~15 dòng, 0ms khi không bấm)
 */
export function sendCameraViewToDirectorDesk(ctx: CanvasNodeContext, camera: AiSetCamera): string {
    const viewNode = cameraViewNode(ctx.getNode, camera);
    if (!viewNode) {
        throw new Error(`Góc ${camera.id} chưa có node ảnh trên Canvas. Hãy bấm "📸 Sinh riêng góc này" trước!`);
    }
    const deskId = `desk-from-${camera.id.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    ctx.applyOps([
        {
            type: "add_node",
            id: deskId,
            nodeType: "director-desk:studio",
            title: `🎬 Bàn 3D — ${camera.id}: ${camera.name}`,
            position: { x: viewNode.position.x + viewNode.width + 80, y: viewNode.position.y },
            width: 350,
            height: 290,
        },
        { type: "connect_nodes", fromNodeId: viewNode.id, toNodeId: deskId },
        { type: "select_nodes", ids: [deskId] },
    ]);
    return deskId;
}

type StitchResponse = {
    ok?: boolean;
    error?: string;
    diskPath?: string;
    bytes?: number;
    durationMs?: number;
    segmentCount?: number;
    elapsedMs?: number;
    data?: unknown;
};

function toUint8Array(raw: unknown): Uint8Array | null {
    if (!raw) return null;
    if (raw instanceof Uint8Array) return raw;
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
    if (ArrayBuffer.isView(raw)) return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    if (
        typeof raw === "object" &&
        (raw as { type?: unknown }).type === "Buffer" &&
        Array.isArray((raw as { data?: unknown }).data)
    ) {
        return new Uint8Array((raw as { data: number[] }).data);
    }
    return null;
}

/**
 * Ghép One-Take Liền Mạch (.mp4) từ các node video chặng đã hoàn tất (metadata.diskPath)
 * Ưu tiên gọi Electron IPC window.desktop.stitchVideos, fallback sang HTTP POST /api/stitch-videos + /agent/local-video
 */
export async function stitchRelayVideosToOneTakeNode(
    ctx: CanvasNodeContext,
    readyVideoNodes: CanvasNodeData[],
): Promise<{ nodeId: string; diskPath: string }> {
    if (readyVideoNodes.length < 2) {
        throw new Error("Cần ít nhất 2 video chặng đã tạo xong (có file trên đĩa) để ghép One-Take (.mp4).");
    }

    const inputPaths = readyVideoNodes
        .map((n) => (typeof n.metadata?.diskPath === "string" ? n.metadata.diskPath.trim() : ""))
        .filter(Boolean);

    if (inputPaths.length < 2) {
        throw new Error("Các video chặng chưa có đường dẫn diskPath hợp lệ trên ổ đĩa.");
    }

    const stitchedNodeId = `vid-onetake-final-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
        inputPaths,
        nodeId: stitchedNodeId,
        nodeTitle: "Video One-Take Hoàn Chỉnh",
    };

    const agentBaseUrl = (
        (typeof localStorage !== "undefined" && localStorage.getItem("canvas-agent-url")) ||
        "http://127.0.0.1:17371"
    ).replace(/\/+$/, "");
    const agentToken =
        (typeof localStorage !== "undefined" && localStorage.getItem("canvas-agent-token")) || "";

    const desktopApi = (typeof window !== "undefined"
        ? (window as unknown as { desktop?: { stitchVideos?: (p: unknown) => Promise<StitchResponse> } }).desktop
        : undefined);

    let res: StitchResponse | null = null;
    if (typeof desktopApi?.stitchVideos === "function") {
        res = await desktopApi.stitchVideos(payload);
    } else {
        const httpRes = await fetch(`${agentBaseUrl}/api/stitch-videos`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-canvas-agent-token": agentToken,
            },
            body: JSON.stringify(payload),
        });
        const json = (await httpRes.json().catch(() => ({}))) as StitchResponse;
        if (!httpRes.ok || json.ok === false) {
            throw new Error(json.error || `Ghép video thất bại (HTTP ${httpRes.status})`);
        }
        res = json;
    }

    if (!res || res.ok === false || !res.diskPath) {
        throw new Error(res?.error || "Bộ ghép FFmpeg không trả về đường dẫn file .mp4 hợp lệ.");
    }

    let videoBlob: Blob | null = null;
    const inlineBytes = toUint8Array(res.data);
    if (inlineBytes && inlineBytes.byteLength > 0) {
        videoBlob = new Blob([inlineBytes as unknown as BlobPart], { type: "video/mp4" });
    } else {
        const fileRes = await fetch(`${agentBaseUrl}/agent/local-video`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-canvas-agent-token": agentToken,
            },
            body: JSON.stringify({ path: res.diskPath }),
        });
        if (!fileRes.ok) {
            throw new Error(`Đã ghép xong tại ${res.diskPath} nhưng không tải được luồng video lên Canvas (HTTP ${fileRes.status}).`);
        }
        const fetchedBlob = await fileRes.blob();
        videoBlob = fetchedBlob.type ? fetchedBlob : new Blob([fetchedBlob], { type: "video/mp4" });
    }

    let contentUrl = "";
    let storageKey: string | undefined;
    let durationMs = res.durationMs;
    let bytes = res.bytes || videoBlob.size;

    const runtimeWithUpload = getRuntime() as unknown as {
        uploadMedia?: (
            input: string | Blob,
            prefix?: string,
        ) => Promise<{ url: string; storageKey: string; bytes: number; mimeType: string; durationMs?: number }>;
    };

    if (typeof runtimeWithUpload.uploadMedia === "function") {
        try {
            const uploaded = await runtimeWithUpload.uploadMedia(videoBlob, "video");
            contentUrl = uploaded.url;
            storageKey = uploaded.storageKey;
            bytes = uploaded.bytes || bytes;
            durationMs = durationMs ?? uploaded.durationMs;
        } catch {
            // Fallback xuống dataUrl hoặc blob URL nếu IndexedDB đầy
        }
    }

    if (!contentUrl) {
        if (videoBlob.size <= 32 * 1024 * 1024) {
            contentUrl = await blobToDataUrl(videoBlob);
        } else {
            contentUrl = URL.createObjectURL(videoBlob);
        }
    }

    const maxRight = Math.max(...readyVideoNodes.map((n) => n.position.x + n.width));
    const avgY = Math.round(
        readyVideoNodes.reduce((acc, n) => acc + n.position.y, 0) / readyVideoNodes.length,
    );

    const ops: CanvasAgentOp[] = [
        {
            type: "add_node",
            id: stitchedNodeId,
            nodeType: "video",
            title: "🎬 Video One-Take Hoàn Chỉnh",
            position: { x: maxRight + 100, y: avgY },
            width: 460,
            height: 280,
            metadata: {
                content: contentUrl,
                ...(storageKey ? { storageKey } : {}),
                diskPath: res.diskPath,
                mimeType: "video/mp4",
                bytes,
                ...(durationMs ? { durationMs } : {}),
                isOneTakeStitched: true,
                status: "success" as const,
            },
        },
        ...readyVideoNodes.map(
            (v): CanvasAgentOp => ({
                type: "connect_nodes",
                fromNodeId: v.id,
                toNodeId: stitchedNodeId,
            }),
        ),
        {
            type: "select_nodes",
            ids: [stitchedNodeId],
        },
    ];

    ctx.applyOps(ops);
    return { nodeId: stitchedNodeId, diskPath: res.diskPath };
}

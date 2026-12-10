import { DEFAULT_LOCAL_PROXY_URL, normalizeLocalProxyUrl, useConfigStore } from "@/stores/use-config-store";

export type AutoSaveMediaType = "image" | "video" | "audio";

export type AutoSaveNodeMediaInput = {
    projectId: string;
    projectTitle?: string;
    nodeId: string;
    nodeTitle?: string;
    type: AutoSaveMediaType;
    sourceUrl?: string;
    mimeType?: string;
    durationMs?: number;
    prompt?: string;
    model?: string;
};

export type AutoSaveNodeMediaResult = {
    ok: boolean;
    path: string;
    file?: string;
    dir: string;
    manifestPath?: string;
};

type DesktopProjectSavePayload = {
    projectId: string;
    projectTitle?: string;
    nodeId: string;
    nodeTitle?: string;
    type: AutoSaveMediaType;
    mime: string;
    prompt?: string;
    durationMs?: number;
    model?: string;
    data: ArrayBuffer;
};

type DesktopBridge = {
    saveProjectMedia?: (payload: DesktopProjectSavePayload) => Promise<AutoSaveNodeMediaResult | null>;
};

function defaultMimeForType(type: AutoSaveMediaType) {
    if (type === "video") return "video/mp4";
    if (type === "audio") return "audio/mpeg";
    return "image/png";
}

function extForMime(mime: string, type: AutoSaveMediaType) {
    const lower = mime.toLowerCase();
    if (lower.includes("webp")) return ".webp";
    if (lower.includes("jpeg") || lower.includes("jpg")) return ".jpg";
    if (lower.includes("png")) return ".png";
    if (lower.includes("webm")) return type === "audio" ? ".webm" : ".webm";
    if (lower.includes("mp4")) return ".mp4";
    if (lower.includes("wav")) return ".wav";
    if (lower.includes("ogg")) return ".ogg";
    if (lower.includes("mpeg") || lower.includes("mp3")) return ".mp3";
    if (lower.includes("m4a") || lower.includes("aac")) return ".m4a";
    if (type === "video") return ".mp4";
    if (type === "audio") return ".mp3";
    return ".png";
}

function safeSlug(value: string, fallback: string) {
    const cleaned = value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);
    return cleaned || fallback;
}

/**
 * Tự động lưu media (ảnh/video/âm thanh) vừa tạo vào thư mục dự án trên đĩa.
 * Ưu tiên Electron IPC (`window.desktop.saveProjectMedia`), dự phòng HTTP `POST http://127.0.0.1:23210/__export?project=...`.
 * Mọi lỗi đều được bắt an toàn để không bao giờ làm gián đoạn giao diện Canvas.
 */
export async function autoSaveNodeMedia(input: AutoSaveNodeMediaInput): Promise<AutoSaveNodeMediaResult | null> {
    if (!input.sourceUrl) return null;
    try {
        const response = await fetch(input.sourceUrl);
        if (!response.ok) return null;
        const blob = await response.blob();
        const mime = input.mimeType || blob.type || defaultMimeForType(input.type);
        const desktop = (window as unknown as { desktop?: DesktopBridge }).desktop;

        if (desktop?.saveProjectMedia) {
            const buffer = await blob.arrayBuffer();
            const saved = await desktop.saveProjectMedia({
                projectId: input.projectId,
                projectTitle: input.projectTitle,
                nodeId: input.nodeId,
                nodeTitle: input.nodeTitle,
                type: input.type,
                mime,
                prompt: input.prompt,
                durationMs: input.durationMs,
                model: input.model,
                data: buffer,
            });
            if (saved?.path) return saved;
        }

        const proxyBase = normalizeLocalProxyUrl(useConfigStore.getState().config.proxyUrl) || DEFAULT_LOCAL_PROXY_URL;
        const projectSlug = safeSlug(input.projectTitle || input.projectId || "canvas-project", "canvas-project");
        const shortId = safeSlug(input.nodeId, "node").slice(-8);
        const fileName = `${safeSlug(input.nodeTitle || input.type, input.type)}_${shortId}${extForMime(mime, input.type)}`;
        const query = new URLSearchParams({
            project: projectSlug,
            name: fileName,
            nodeId: input.nodeId,
            type: input.type,
            title: input.nodeTitle || input.type,
        });
        const exportRes = await fetch(`${proxyBase}/__export?${query.toString()}`, {
            method: "POST",
            headers: { "Content-Type": mime },
            body: blob,
        });
        if (!exportRes.ok) return null;
        const data = (await exportRes.json().catch(() => null)) as AutoSaveNodeMediaResult | null;
        return data?.path ? data : null;
    } catch (error) {
        console.warn("[auto-disk-save] Không lưu được media dự án:", error);
        return null;
    }
}

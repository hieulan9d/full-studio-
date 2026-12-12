import { contentIdForDataUrl, resolveContentId } from "./core/input-key";

export function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error ?? new Error("BLOB_READ_FAILED"));
        reader.readAsDataURL(blob);
    });
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("KHONG_DOC_DUOC_ANH"));
        img.src = src;
    });
}

function drawNormalized(img: HTMLImageElement, src: string, maxEdge: number, mime: "image/jpeg" | "image/png") {
    const natW = img.naturalWidth || img.width || 1280;
    const natH = img.naturalHeight || img.height || 720;
    const scale = Math.min(1, maxEdge / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return { dataUrl: src, width: natW, height: natH };
    if (mime === "image/jpeg") {
        g.fillStyle = "#111827";
        g.fillRect(0, 0, w, h);
    }
    g.drawImage(img, 0, 0, w, h);
    const out = mime === "image/jpeg" ? canvas.toDataURL("image/jpeg", 0.92) : canvas.toDataURL("image/png");
    return { dataUrl: out, width: w, height: h };
}

export async function normalizeImageDataUrl(
    src: string,
    maxEdge = 1600,
    mime: "image/jpeg" | "image/png" = "image/jpeg",
): Promise<{ dataUrl: string; width: number; height: number }> {
    return drawNormalized(await loadHtmlImage(src), src, maxEdge, mime);
}

export function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth || 1280, height: img.naturalHeight || 720 });
        img.onerror = () => resolve({ width: 1280, height: 720 });
        img.src = dataUrl;
    });
}

export type MapAssets = {
    contentId: string;
    img: HTMLImageElement;
    /** Bản đồ sạch đã chuẩn hóa (JPEG, cạnh dài 1440) để gửi model. */
    clean: { dataUrl: string; width: number; height: number };
    /** W/H của bản đồ gốc. */
    aspect: number;
};

const mapCache: Array<{ id: string; promise: Promise<MapAssets> }> = [];

/** Giải mã + chuẩn hóa bản đồ 1 lần cho mỗi phiên bản (theo mapContentId), giữ 2 mục gần nhất. */
export function getMapAssets(mapDataUrl: string, mapContentId?: string): Promise<MapAssets> {
    const id = resolveContentId(mapDataUrl, mapContentId);
    const hit = mapCache.find((e) => e.id === id);
    if (hit) return hit.promise;
    const promise = loadHtmlImage(mapDataUrl).then((img) => ({
        contentId: id,
        img,
        clean: drawNormalized(img, mapDataUrl, 1440, "image/jpeg"),
        aspect: (img.naturalWidth || img.width || 16) / Math.max(1, img.naturalHeight || img.height || 9),
    }));
    promise.catch(() => {
        const i = mapCache.findIndex((e) => e.promise === promise);
        if (i >= 0) mapCache.splice(i, 1);
    });
    mapCache.unshift({ id, promise });
    mapCache.length = Math.min(mapCache.length, 2);
    return promise;
}

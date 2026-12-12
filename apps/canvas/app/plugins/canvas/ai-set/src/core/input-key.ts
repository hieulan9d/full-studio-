import type { AiSetCamera, AiSetCanonicalRef } from "../types";

/** Đổi khi mẫu prompt góc máy thay đổi để kết quả cũ thành "cũ". */
export const VIEW_PROMPT_VERSION = "v2";

/** FNV-1a 32-bit, hex 8 ký tự. */
export function fnv1a(str: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
}

export function stableKey(parts: unknown): string {
    return fnv1a(JSON.stringify(parts));
}

/**
 * ID nội dung cho dataURL/URL: độ dài + mẫu đầu/giữa/cuối (không băm toàn chuỗi base64).
 * Gọi 1 lần khi nhập/thay ảnh, không gọi khi kéo.
 */
export function contentIdForDataUrl(dataUrl: string): string {
    const n = dataUrl.length;
    const S = 4096;
    const mid = Math.max(0, Math.floor(n / 2) - S / 2);
    const sample = n <= S * 3 ? dataUrl : dataUrl.slice(0, S) + dataUrl.slice(mid, mid + S) + dataUrl.slice(n - S);
    return `c${n.toString(36)}-${fnv1a(sample)}`;
}

/** mapContentId đã lưu chỉ tin khi khớp độ dài bản đồ hiện tại (bản đồ có thể bị thay ngoài giao diện). */
export function resolveContentId(dataUrl: string, storedId?: string): string {
    return storedId && storedId.startsWith(`c${dataUrl.length.toString(36)}-`) ? storedId : contentIdForDataUrl(dataUrl);
}

const r4 = (v: number) => Math.round(v * 10000) / 10000;

type CanonicalPart = Pick<AiSetCanonicalRef, "uid" | "version" | "contentId">;

/** Nền trống: bản đồ, ảnh chuẩn liên quan, vị trí/hướng camera, cấu trúc cố định, model, thông số ảnh. */
export function backgroundKey(p: {
    mapContentId: string;
    preset: string;
    provider: string;
    model: string;
    size: string;
    camera: Pick<AiSetCamera, "x" | "y" | "yaw" | "fov" | "pitch">;
    canonical?: CanonicalPart;
    fixedStructure?: string;
}): string {
    const c = p.camera;
    return `bg-${stableKey([
        VIEW_PROMPT_VERSION,
        p.mapContentId,
        p.preset,
        p.provider,
        p.model,
        p.size,
        [r4(c.x), r4(c.y), Math.round(c.yaw * 10) / 10, c.fov, c.pitch],
        p.canonical ? [p.canonical.uid, p.canonical.version, p.canonical.contentId] : null,
        p.fixedStructure?.trim() || "",
    ])}`;
}

/** Ảnh có diễn: nền + nhân vật + tư thế/hành động + đạo cụ/trạng thái cảnh. Lời thoại KHÔNG nằm trong khóa. */
export function actedViewKey(p: { backgroundKey: string; characterContentId?: string; action?: string; sceneState?: string }): string {
    return `act-${stableKey([p.backgroundKey, p.characterContentId || "", p.action?.trim() || "", p.sceneState?.trim() || ""])}`;
}

/** Video: ảnh thực dùng, prompt (đã gồm lời thoại/chuyển động), trạng thái đầu/cuối, cấu hình video. */
export function videoKey(p: {
    frameKeys: string[];
    prompt: string;
    dialogue?: string;
    startState?: string;
    endState?: string;
    model: string;
    seconds: string;
    size: string;
    mode: string;
    silent: boolean;
}): string {
    return `vid-${stableKey([p.frameKeys, p.prompt, p.dialogue || "", p.startState || "", p.endState || "", p.model, p.seconds, p.size, p.mode, p.silent])}`;
}

/** Khóa ảnh 1 góc máy: nền nếu cảnh trống, ảnh diễn nếu có nhân vật/hành động/trạng thái cảnh. */
export function cameraViewKey(p: {
    mapContentId: string;
    preset: string;
    provider: string;
    model: string;
    size: string;
    camera: Pick<AiSetCamera, "x" | "y" | "yaw" | "fov" | "pitch" | "action" | "sceneState">;
    characterContentId?: string;
    canonical?: CanonicalPart;
    fixedStructure?: string;
}): string {
    const bg = backgroundKey(p);
    const { action, sceneState } = p.camera;
    if (!p.characterContentId && !action?.trim() && !sceneState?.trim()) return bg;
    return actedViewKey({ backgroundKey: bg, characterContentId: p.characterContentId, action, sceneState });
}

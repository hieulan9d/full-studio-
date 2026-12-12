import type { AiSetCamera } from "../types";

/** Định danh ổn định cho camera, cấp 1 lần. */
export function newCameraUid(): string {
    return `cam-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`;
}

/** Đánh lại nhãn C1..Cn theo thứ tự hiện tại; uid và ảnh đi theo camera. */
export function relabelCameras(cams: AiSetCamera[]): AiSetCamera[] {
    return cams.map((c, i) => (c.id === `C${i + 1}` ? c : { ...c, id: `C${i + 1}` }));
}

/** Nhân bản: uid mới, không mang theo ảnh của camera gốc. */
export function cloneCamera(cam: AiSetCamera): AiSetCamera {
    const { view: _view, previousViewNodeIds: _prev, ...rest } = cam;
    return { ...rest, uid: newCameraUid() };
}

/** Tìm camera theo uid hoặc nhãn C#. */
export function findCamera(cams: AiSetCamera[], ref?: string): AiSetCamera | undefined {
    if (!ref) return undefined;
    return cams.find((c) => c.uid === ref) ?? cams.find((c) => c.id.toLowerCase() === ref.trim().toLowerCase());
}

import type { CanvasNodeData } from "@infinite-canvas/plugin-sdk";
import type { AiSetCamera, AiSetCanonicalRef, CameraViewStatus } from "../types";
import { findCamera } from "./identity";

export type GetNode = (id: string) => CanvasNodeData | null;

/** Node ảnh còn truy cập được (có content hoặc storageKey). */
export function hasImageContent(node: CanvasNodeData | null | undefined): node is CanvasNodeData {
    return Boolean(node && node.type === "image" && (node.metadata?.content || node.metadata?.storageKey));
}

/** Node ảnh hiện hành của camera (chỉ theo view.nodeId, không bao giờ đoán theo vị trí). */
export function cameraViewNode(getNode: GetNode, cam: AiSetCamera): CanvasNodeData | null {
    const node = cam.view?.nodeId ? getNode(cam.view.nodeId) : null;
    return hasImageContent(node) ? node : null;
}

export function cameraViewStatus(getNode: GetNode, cam: AiSetCamera, currentKey?: string): CameraViewStatus {
    if (cam.view?.status === "pending") return "pending";
    if (cam.view?.status === "error") return "error";
    if (!cameraViewNode(getNode, cam)) return "missing";
    if (currentKey && cam.view?.inputKey !== currentKey) return "stale";
    return "ok";
}

const STATUS_VI: Record<CameraViewStatus, string> = {
    ok: "đạt",
    stale: "ảnh cũ (đầu vào đã đổi)",
    missing: "thiếu ảnh",
    error: "lỗi",
    pending: "đang tạo",
};

export type RouteFrame = { uid: string; label: string; camera: AiSetCamera; node: CanvasNodeData };

export type RouteResult = {
    ok: boolean;
    /** Camera trên tuyến (từ điểm bắt đầu tới cuối). */
    cameras: AiSetCamera[];
    /** follow: chỉ khung đầu; relay: đủ mọi điểm theo thứ tự. */
    frames: RouteFrame[];
    missingLabels: string[];
    warnings: string[];
    message: string;
};

/**
 * Tuyến Follow/Relay theo đúng camera, KHÔNG lấp bằng node theo vị trí trên Canvas.
 * Thiếu C1 thì báo thiếu C1 (không lấy C2); relay thiếu C2 thì không nối C1→C3.
 */
export function resolveRoute(p: {
    cameras: AiSetCamera[];
    startUid?: string;
    mode: "follow" | "relay";
    getNode: GetNode;
    currentKeys?: Record<string, string>;
}): RouteResult {
    const { cameras, mode, getNode } = p;
    const start = p.startUid ? findCamera(cameras, p.startUid) : cameras[0];
    if (!start) {
        const message = p.startUid ? `Không tìm thấy điểm bắt đầu ${p.startUid}.` : "Chưa có camera nào.";
        return { ok: false, cameras: [], frames: [], missingLabels: [], warnings: [], message };
    }
    const route = cameras.slice(cameras.indexOf(start));
    const needed = mode === "follow" ? [start] : route;
    if (mode === "relay" && route.length < 2) {
        return { ok: false, cameras: route, frames: [], missingLabels: [], warnings: [], message: `Relay cần ít nhất 2 điểm từ ${start.id}.` };
    }
    const frames: RouteFrame[] = [];
    const missing: string[] = [];
    const reasons: string[] = [];
    const warnings: string[] = [];
    for (const cam of needed) {
        const node = cameraViewNode(getNode, cam);
        const status = cameraViewStatus(getNode, cam, p.currentKeys?.[cam.uid]);
        if (!node) {
            missing.push(cam.id);
            reasons.push(`${cam.id} ${status === "error" ? `lỗi${cam.view?.error ? `: ${cam.view.error}` : ""}` : STATUS_VI[status]}`);
            continue;
        }
        if (status !== "ok") warnings.push(`${cam.id}: ${STATUS_VI[status]}`);
        frames.push({ uid: cam.uid, label: cam.id, camera: cam, node });
    }
    if (missing.length) {
        return {
            ok: false,
            cameras: route,
            frames,
            missingLabels: missing,
            warnings,
            message: `Thiếu ảnh ${missing.join(", ")} (${reasons.join("; ")}). Hãy tạo lại góc đó hoặc chọn điểm bắt đầu/tuyến khác.`,
        };
    }
    return { ok: true, cameras: route, frames, missingLabels: [], warnings, message: warnings.length ? `Lưu ý: ${warnings.join("; ")}` : "" };
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").toLowerCase().trim();
const yawDelta = (a: number, b: number) => Math.abs((((b - a) % 360) + 540) % 360 - 180);

/** Góc lệch tối đa để dùng ảnh chuẩn; lớn hơn là góc ngược, cần ảnh chuẩn riêng (không lật ảnh cũ). */
export const CANONICAL_MAX_YAW_DELTA = 90;

/**
 * Ảnh chuẩn cho 1 camera: chọn tay (canonicalRefUid) trước; nếu không, ảnh cùng khu vực (tên khu vực nằm trong
 * tên/trạng thái camera) có hướng gần nhất, ưu tiên ảnh đã chốt. Không có ảnh cùng khu vực thì không dùng.
 */
export function pickCanonicalRef(cam: AiSetCamera, refs: AiSetCanonicalRef[] | undefined): AiSetCanonicalRef | undefined {
    if (!refs?.length) return undefined;
    if (cam.canonicalRefUid) {
        const manual = refs.find((r) => r.uid === cam.canonicalRefUid);
        if (manual) return manual;
    }
    const where = norm(`${cam.name} ${cam.sceneState || ""}`);
    const candidates = refs
        .filter((r) => r.zone.trim() && where.includes(norm(r.zone)))
        .map((r) => ({ r, d: yawDelta(cam.yaw, r.facingYaw) }))
        .filter((x) => x.d <= CANONICAL_MAX_YAW_DELTA)
        .sort((a, b) => Number(b.r.locked) - Number(a.r.locked) || a.d - b.d);
    return candidates[0]?.r;
}

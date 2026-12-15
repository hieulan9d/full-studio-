import { mapDistance, mapVectorToYaw, safeAspect, vectorToYaw as pixelVectorToYaw } from "./core/geometry";
import { newCameraUid } from "./core/identity";
import type { AiSetCamera, AiSetRequestCameraInput, CameraPitchId, SpacePresetId } from "./types";

export type SpacePresetConfig = {
    id: SpacePresetId;
    icon: string;
    title: string;
    subtitle: string;
    samplePrompt: string;
    systemPrompt: string;
    ceilingRestoreRule: string;
};

export const SPACE_PRESETS: Record<SpacePresetId, SpacePresetConfig> = {
    interior: {
        id: "interior",
        icon: "🏠",
        title: "Nội thất nhiều phòng",
        subtitle: "Căn hộ, văn phòng, hầm ngầm, hành lang thông phòng",
        samplePrompt:
            "Căn hộ hiện đại rộng rãi gồm phòng khách hướng Nam có sofa xám và cửa sổ lớn, thông qua hành lang giữa sang phòng bếp mở bên Đông và phòng làm việc bên Bắc, sàn gỗ sồi ấm",
        systemPrompt:
            "STRICT ORTHOGRAPHIC TOP-DOWN 3D cutaway floorplan, camera looking straight down 90°, NOT isometric, NOT tilted, NOT rotated: every wall perfectly horizontal or vertical and parallel to the image edges, open ceiling, clear doorways & connecting corridors, North=Top, East=Right, even 5500K lighting, zero people, crisp architectural rendering, complete furniture & wall thickness, no text labels, no watermarks.",
        ceilingRestoreRule:
            "Restore a complete, realistic full-height interior ceiling with recessed architectural lighting fixtures, full floor-to-ceiling walls, door frames, and authentic interior room acoustics/ambiance (completely remove any cutaway open-top floorplan look).",
    },
    military: {
        id: "military",
        icon: "⚓",
        title: "Quân sự / Tàu chiến / Căn cứ",
        subtitle: "Boong & khoang tàu sân bay, đài chỉ huy CIC, doanh trại, quân cảng",
        samplePrompt:
            "Tàu sân bay hiện đại nhìn từ trên cao: đường băng chéo boong tàu, đảo chỉ huy bên phải (Đông), thang nâng máy bay, khoang chứa tiêm kích mở mặt cắt thông với trung tâm chỉ huy chiến thuật CIC",
        systemPrompt:
            "Straight-down orthographic 3D tactical cutaway / aerial military compound master layout (camera 90° overhead, NOT isometric, NOT tilted, main axes parallel to the image edges), clear zones, walkways, hatches & command stations, North=Top, East=Right, crisp daylight & tactical lighting, zero people, no HUD text, no labels, no watermarks.",
        ceilingRestoreRule:
            "Restore authentic full-scale military structure perspective: full overhead steel bulkheads/pipes/tactical lighting inside CIC or hangar bays, or vast realistic marine sky & horizon above flight decks and compound walkways (completely remove any miniature/cutaway model look).",
    },
    exterior: {
        id: "exterior",
        icon: "🏙️",
        title: "Ngoài trời / Khu phố / Khu phức hợp",
        subtitle: "Phố xá, bến cảng, sân bay, nhà máy, quảng trường",
        samplePrompt:
            "Ngã tư khu phố điện ảnh Á Đông lúc chiều tà: quán cà phê góc phố phía Tây Nam, con hẻm đèn lồng dẫn lên phía Bắc, trạm tàu điện trên cao phía Đông và quảng trường lát đá ở trung tâm",
        systemPrompt:
            "Straight-down orthographic bird's-eye 3D site master layout (camera 90° overhead, NOT isometric, NOT tilted, main streets parallel to the image edges), clear streets, entrances & spatial landmarks, North=Top, East=Right, natural cinematic lighting, rich architectural detail, zero people, no text overlays, no watermarks.",
        ceilingRestoreRule:
            "Restore full ground-level / street-level real-world scale with complete building facades rising upward, natural realistic sky, clouds, atmospheric depth, and authentic horizon line (completely remove bird's-eye masterplan framing).",
    },
};

export const FOV_OPTIONS: Array<{ value: number; label: string; lensMm: string; enDesc: string }> = [
    { value: 75, label: "Rộng 24mm (75°)", lensMm: "24mm", enDesc: "24mm wide-angle cinema lens (75° horizontal FOV, expansive spatial depth)" },
    { value: 55, label: "Vừa 35mm (55°)", lensMm: "35mm", enDesc: "35mm standard cinema prime lens (55° horizontal FOV, natural human perspective)" },
    { value: 40, label: "Cận 50mm (40°)", lensMm: "50mm", enDesc: "50mm medium-close cinema prime lens (40° horizontal FOV, focused subject framing)" },
];

export const PITCH_OPTIONS: Array<{ value: CameraPitchId; label: string; enDesc: string }> = [
    { value: "eye", label: "Ngang tầm mắt", enDesc: "eye-level camera (~1.65m height above floor, horizontal optical axis 0° pitch)" },
    { value: "high", label: "Từ trên xuống (俯拍)", enDesc: "elevated high-angle camera (~2.6m height tilting downward -22° pitch, 俯拍)" },
    { value: "low", label: "Từ dưới lên (仰拍)", enDesc: "dramatic low-angle camera (~0.65m height tilting upward +18° pitch, 仰拍)" },
];

export const CAMERA_COLORS = [
    "#ef4444",
    "#f97316",
    "#eab308",
    "#10b981",
    "#06b6d4",
    "#3b82f6",
    "#8b5cf6",
    "#ec4899",
];

export function clamp01(v: number): number {
    if (!Number.isFinite(v)) return 0.5;
    return Math.max(0.03, Math.min(0.97, v));
}

export function normalizeYaw(yaw: number): number {
    if (!Number.isFinite(yaw)) return 0;
    return Math.round(((yaw % 360) + 360) % 360);
}

export function normalizePitch(pitch?: string): CameraPitchId {
    const p = (pitch || "").toLowerCase().trim();
    if (p === "high" || p === "down" || p === "top" || p.includes("trên") || p.includes("俯")) return "high";
    if (p === "low" || p === "up" || p.includes("dưới") || p.includes("仰")) return "low";
    return "eye";
}

export function normalizeFov(fov?: number): number {
    if (!Number.isFinite(fov)) return 55;
    const n = Number(fov);
    return Math.max(25, Math.min(100, Math.round(n)));
}

/** Chuyển yaw (0°=Bắc/-Y, 90°=Đông/+X, 180°=Nam/+Y, 270°=Tây/-X) sang radian Canvas 2D */
export function yawToCanvasRad(yaw: number): number {
    return ((yaw - 90) * Math.PI) / 180;
}

/** Tính yaw (0..360) từ vector (dx, dy) trên màn hình Canvas */
export function vectorToYaw(dx: number, dy: number): number {
    return pixelVectorToYaw(dx, dy);
}

export { mapVectorToYaw };

/** Tùy chọn chung cho các hàm compile: aspect = W/H của bản đồ (mặc định 16:9). */
export type SpatialOpts = { aspect?: number };

export function compassDirectionVi(yaw: number): string {
    const y = normalizeYaw(yaw);
    if (y >= 337.5 || y < 22.5) return "Bắc (↑)";
    if (y < 67.5) return "Đông-Bắc (↗)";
    if (y < 112.5) return "Đông (→)";
    if (y < 157.5) return "Đông-Nam (↘)";
    if (y < 202.5) return "Nam (↓)";
    if (y < 247.5) return "Tây-Nam (↙)";
    if (y < 292.5) return "Tây (←)";
    return "Tây-Bắc (↖)";
}

export function compassDirectionEn(yaw: number): string {
    const y = normalizeYaw(yaw);
    if (y >= 337.5 || y < 22.5) return "North (top of map)";
    if (y < 67.5) return "Northeast (top-right of map)";
    if (y < 112.5) return "East (right of map)";
    if (y < 157.5) return "Southeast (bottom-right of map)";
    if (y < 202.5) return "South (bottom of map)";
    if (y < 247.5) return "Southwest (bottom-left of map)";
    if (y < 292.5) return "West (left of map)";
    return "Northwest (top-left of map)";
}

export function mapZoneVi(x: number, y: number): string {
    const vPart = y < 0.36 ? "phía Bắc" : y > 0.64 ? "phía Nam" : "trung tâm dọc";
    const hPart = x < 0.36 ? "bên Tây" : x > 0.64 ? "bên Đông" : "giữa ngang";
    if (vPart === "trung tâm dọc" && hPart === "giữa ngang") return "khu trung tâm bản đồ";
    if (vPart === "trung tâm dọc") return `khu ${hPart}`;
    if (hPart === "giữa ngang") return `khu ${vPart}`;
    return `góc ${vPart} - ${hPart}`;
}

export function mapZoneEn(x: number, y: number): string {
    const vPart = y < 0.36 ? "Northern (upper)" : y > 0.64 ? "Southern (lower)" : "Central-vertical";
    const hPart = x < 0.36 ? "Western (left)" : x > 0.64 ? "Eastern (right)" : "Central-horizontal";
    return `${vPart} / ${hPart} sector (x=${Math.round(x * 100)}%, y=${Math.round(y * 100)}%)`;
}

export function shortestYawDelta(fromYaw: number, toYaw: number): number {
    const diff = ((toYaw - fromYaw + 540) % 360) - 180;
    return Math.round(diff);
}

export function createDefaultCameras(preset: SpacePresetId): AiSetCamera[] {
    return defaultCameraSeeds(preset).map((c) => ({ ...c, uid: newCameraUid() }));
}

function defaultCameraSeeds(preset: SpacePresetId): Omit<AiSetCamera, "uid">[] {
    if (preset === "military") {
        return [
            { id: "C1", name: "Đường băng boong tàu", x: 0.28, y: 0.72, yaw: 40, fov: 75, pitch: "eye", action: "" },
            { id: "C2", name: "Cửa thang nâng khoang máy bay", x: 0.52, y: 0.50, yaw: 85, fov: 55, pitch: "eye", action: "" },
            { id: "C3", name: "Đài chỉ huy chiến thuật CIC", x: 0.74, y: 0.34, yaw: 15, fov: 40, pitch: "high", action: "" },
        ];
    }
    if (preset === "exterior") {
        return [
            { id: "C1", name: "Góc phố chính", x: 0.24, y: 0.75, yaw: 45, fov: 75, pitch: "eye", action: "" },
            { id: "C2", name: "Quảng trường trung tâm", x: 0.50, y: 0.52, yaw: 20, fov: 55, pitch: "eye", action: "" },
            { id: "C3", name: "Lối vào hẻm phía Bắc", x: 0.56, y: 0.28, yaw: 0, fov: 40, pitch: "low", action: "" },
        ];
    }
    return [
        { id: "C1", name: "Phòng khách", x: 0.26, y: 0.72, yaw: 45, fov: 75, pitch: "eye", action: "" },
        { id: "C2", name: "Hành lang thông phòng", x: 0.50, y: 0.50, yaw: 85, fov: 55, pitch: "eye", action: "" },
        { id: "C3", name: "Phòng bếp", x: 0.75, y: 0.44, yaw: 110, fov: 40, pitch: "eye", action: "" },
    ];
}

export function sanitizeRequestCameras(inputs: AiSetRequestCameraInput[], fallbackPreset: SpacePresetId): AiSetCamera[] {
    if (!Array.isArray(inputs) || !inputs.length) {
        return createDefaultCameras(fallbackPreset);
    }
    return inputs.map((item, idx) => ({
        uid: newCameraUid(),
        id: `C${idx + 1}`,
        name: (item.name || "").trim() || `Điểm máy C${idx + 1}`,
        x: clamp01(Number(item.x)),
        y: clamp01(Number(item.y)),
        yaw: normalizeYaw(Number(item.yaw)),
        fov: normalizeFov(item.fov),
        pitch: normalizePitch(item.pitch),
        action: (item.action || "").trim(),
        dialogue: item.dialogue?.trim() || undefined,
        sceneState: item.sceneState?.trim() || undefined,
    }));
}

export function build3dMapGenerationPrompt(preset: SpacePresetId, userDescription: string): string {
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    const desc = userDescription.trim() || cfg.samplePrompt;
    return `${cfg.systemPrompt} Architectural spatial layout specification: ${desc}. Ultra-coherent connected spaces, distinct visual landmarks in every zone/room so camera orientation is unmistakable from any angle, photorealistic materials, 16:9 widescreen composition.`;
}

export function build2dTo3dUpgradePrompt(preset: SpacePresetId, userDescription?: string): string {
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    const extra = userDescription?.trim() ? ` Additional style & material notes: ${userDescription.trim()}.` : "";
    return `Transform the provided 2D floorplan / blueprint / sketch reference image into a photorealistic 3D spatial master map (${cfg.systemPrompt}). Strictly preserve 100% of the exact wall layout, room proportions, doorways, corridors, entrances, and North=Top / East=Right orientation from the reference image, while extruding realistic 3D walls, authentic textures, lighting, and detailed furnishings/structures. Remove all 2D dimension lines, text annotations, and blueprint labels; zero people.${extra}`;
}

/**
 * Vẽ bản đồ đánh dấu nón đỏ riêng của 1 camera trên <canvas> 2D (< 5ms).
 * KHÔNG vẽ chữ lên bản đồ nón đơn để model sinh ảnh không in nhầm chữ lên tường!
 */
export function renderSingleCameraConeDataUrl(mapImg: HTMLImageElement, camera: AiSetCamera): string {
    const srcW = mapImg.naturalWidth || mapImg.width || 1280;
    const srcH = mapImg.naturalHeight || mapImg.height || 720;
    const maxEdge = 1440;
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const w = Math.max(320, Math.round(srcW * scale));
    const h = Math.max(180, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return mapImg.src;

    g.drawImage(mapImg, 0, 0, w, h);

    const cx = clamp01(camera.x) * w;
    const cy = clamp01(camera.y) * h;
    const baseLen = Math.min(w, h) * 0.34;
    // Nón hẹp nhìn xa hơn một chút, nón rộng tỏa đều
    const coneRadius = baseLen * (camera.fov <= 45 ? 1.12 : camera.fov >= 70 ? 0.94 : 1.02);
    const centerRad = yawToCanvasRad(camera.yaw);
    const halfFovRad = ((Math.max(25, Math.min(100, camera.fov)) / 2) * Math.PI) / 180;
    const startRad = centerRad - halfFovRad;
    const endRad = centerRad + halfFovRad;

    g.save();
    // Vùng quạt FOV bán trong suốt màu đỏ cam
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, coneRadius, startRad, endRad);
    g.closePath();
    g.fillStyle = "rgba(239, 68, 68, 0.31)";
    g.fill();

    // 2 cạnh biên và cung ngoài sắc nét
    g.lineWidth = Math.max(2.5, Math.round(Math.min(w, h) * 0.0045));
    g.strokeStyle = "rgba(239, 68, 68, 0.96)";
    g.stroke();

    // Tia trục quang học chính giữa kèm đầu mũi tên
    const tipX = cx + Math.cos(centerRad) * (coneRadius * 0.92);
    const tipY = cy + Math.sin(centerRad) * (coneRadius * 0.92);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(tipX, tipY);
    g.strokeStyle = "#ffffff";
    g.lineWidth = Math.max(3.5, Math.round(Math.min(w, h) * 0.006));
    g.stroke();

    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(tipX, tipY);
    g.strokeStyle = "#ef4444";
    g.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.0036));
    g.stroke();

    const headLen = Math.max(10, Math.min(w, h) * 0.022);
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(tipX - headLen * Math.cos(centerRad - Math.PI / 6), tipY - headLen * Math.sin(centerRad - Math.PI / 6));
    g.lineTo(tipX - headLen * Math.cos(centerRad + Math.PI / 6), tipY - headLen * Math.sin(centerRad + Math.PI / 6));
    g.closePath();
    g.fillStyle = "#ef4444";
    g.fill();

    // Chấm tròn Camera màu đỏ viền trắng nổi bật
    const pinRadius = Math.max(7, Math.round(Math.min(w, h) * 0.014));
    g.beginPath();
    g.arc(cx, cy, pinRadius, 0, Math.PI * 2);
    g.fillStyle = "#ef4444";
    g.fill();
    g.lineWidth = Math.max(2.5, pinRadius * 0.36);
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.restore();

    return canvas.toDataURL("image/jpeg", 0.93);
}

/**
 * Vẽ bản đồ tổng quan toàn bộ C1..CN + lộ trình mũi tên C1 -> C2 -> ... để làm ảnh tham chiếu Storyboard
 */
export function renderRouteOverviewDataUrl(mapImg: HTMLImageElement, cameras: AiSetCamera[], showRoute = true): string {
    const srcW = mapImg.naturalWidth || mapImg.width || 1280;
    const srcH = mapImg.naturalHeight || mapImg.height || 720;
    const maxEdge = 1440;
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const w = Math.max(320, Math.round(srcW * scale));
    const h = Math.max(180, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return mapImg.src;

    g.drawImage(mapImg, 0, 0, w, h);

    // Vẽ nón nhìn của từng máy C1..CN
    cameras.forEach((cam, idx) => {
        const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
        const cx = clamp01(cam.x) * w;
        const cy = clamp01(cam.y) * h;
        const coneRadius = Math.min(w, h) * 0.23;
        const centerRad = yawToCanvasRad(cam.yaw);
        const halfFovRad = ((Math.max(25, Math.min(100, cam.fov)) / 2) * Math.PI) / 180;

        g.save();
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, coneRadius, centerRad - halfFovRad, centerRad + halfFovRad);
        g.closePath();
        g.fillStyle = `${color}44`;
        g.fill();
        g.strokeStyle = color;
        g.lineWidth = 2;
        g.stroke();
        g.restore();
    });

    // Vẽ đường nối lộ trình One-Take đứt nét C1 -> C2 -> C3...
    if (showRoute && cameras.length >= 2) {
        g.save();
        for (let i = 0; i < cameras.length - 1; i++) {
            const a = cameras[i];
            const b = cameras[i + 1];
            const x1 = clamp01(a.x) * w;
            const y1 = clamp01(a.y) * h;
            const x2 = clamp01(b.x) * w;
            const y2 = clamp01(b.y) * h;
            const ang = Math.atan2(y2 - y1, x2 - x1);
            const dist = Math.hypot(x2 - x1, y2 - y1);
            const pad = Math.min(18, dist * 0.22);
            const sx = x1 + Math.cos(ang) * pad;
            const sy = y1 + Math.sin(ang) * pad;
            const ex = x2 - Math.cos(ang) * pad;
            const ey = y2 - Math.sin(ang) * pad;

            g.beginPath();
            g.setLineDash([10, 7]);
            g.moveTo(sx, sy);
            g.lineTo(ex, ey);
            g.strokeStyle = "#10b981";
            g.lineWidth = Math.max(3, Math.round(Math.min(w, h) * 0.005));
            g.stroke();
            g.setLineDash([]);

            const head = Math.max(10, Math.min(w, h) * 0.02);
            g.beginPath();
            g.moveTo(ex, ey);
            g.lineTo(ex - head * Math.cos(ang - Math.PI / 6), ey - head * Math.sin(ang - Math.PI / 6));
            g.lineTo(ex - head * Math.cos(ang + Math.PI / 6), ey - head * Math.sin(ang + Math.PI / 6));
            g.closePath();
            g.fillStyle = "#10b981";
            g.fill();
        }
        g.restore();
    }

    // Vẽ chốt nhãn C1..CN
    cameras.forEach((cam, idx) => {
        const color = CAMERA_COLORS[idx % CAMERA_COLORS.length];
        const cx = clamp01(cam.x) * w;
        const cy = clamp01(cam.y) * h;
        const r = Math.max(12, Math.round(Math.min(w, h) * 0.022));

        g.save();
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = "#ffffff";
        g.stroke();

        g.fillStyle = "#ffffff";
        g.font = `bold ${Math.max(11, Math.round(r * 0.95))}px system-ui, sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(cam.id, cx, cy + 0.5);
        g.restore();
    });

    return canvas.toDataURL("image/jpeg", 0.92);
}

export function compileSpatialAxisLockRules(preset: SpacePresetId, cameras: AiSetCamera[], opts?: SpatialOpts): string {
    const aspect = safeAspect(opts?.aspect);
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    if (!cameras.length) {
        return `[LUẬT KHÓA TRỤC KHÔNG GIAN — ${cfg.title.toUpperCase()}]\nChưa đặt máy quay nào trên bản đồ. Click chuột lên bản đồ ở cột giữa để đặt C1, C2...`;
    }
    const lines: string[] = [
        `[LUẬT KHÓA TRỤC KHÔNG GIAN 180° — ${cfg.title.toUpperCase()}]`,
        `• Hệ trục chuẩn bản đồ: Bắc = Trên (0°), Đông = Phải (90°), Nam = Dưới (180°), Tây = Trái (270°).`,
    ];
    cameras.forEach((cam, idx) => {
        const fovItem = FOV_OPTIONS.find((f) => f.value === cam.fov) || FOV_OPTIONS[1];
        const pitchItem = PITCH_OPTIONS.find((p) => p.value === cam.pitch) || PITCH_OPTIONS[0];
        const actionNote = cam.action?.trim() ? ` | Diễn xuất: ${cam.action.trim()}` : "";
        lines.push(
            `• ${cam.id} [${cam.name}]: đặt tại ${mapZoneVi(cam.x, cam.y)} (x=${Math.round(cam.x * 100)}%, y=${Math.round(cam.y * 100)}%), hướng ống kính ${cam.yaw}° nhìn về ${compassDirectionVi(cam.yaw)}, tiêu cự ${fovItem.lensMm} (${cam.fov}°), độ cao ${pitchItem.label}${actionNote}.`,
        );
    });
    if (cameras.length >= 2) {
        lines.push(`• Quan hệ chuyển tiếp lộ trình One-Take:`);
        for (let i = 0; i < cameras.length - 1; i++) {
            const a = cameras[i];
            const b = cameras[i + 1];
            const moveYaw = mapVectorToYaw(a, b, aspect);
            const distPct = Math.round(mapDistance(a, b, aspect) * 100);
            const turn = shortestYawDelta(a.yaw, b.yaw);
            const turnVi =
                Math.abs(turn) <= 6
                    ? "giữ nguyên trục nhìn thẳng"
                    : turn > 0
                        ? `lia máy xoay phải +${turn}°`
                        : `lia máy xoay trái ${turn}°`;
            lines.push(
                `  - Chặng ${i + 1} (${a.id} → ${b.id}): trượt máy ~${distPct}% chiều cao bản đồ theo hướng ${compassDirectionVi(moveYaw)} từ "${a.name}" sang "${b.name}", đồng thời ${turnVi}.`,
            );
        }
    }
    return lines.join("\n");
}

export function compileCameraViewPrompt(
    preset: SpacePresetId,
    camera: AiSetCamera,
    allCameras: AiSetCamera[],
    camIndex: number,
    hasCharacterRef: boolean,
    opts?: SpatialOpts & { referenceLines?: string[] },
): string {
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    const aspect = safeAspect(opts?.aspect);
    const fovOpt =
        FOV_OPTIONS.find((f) => Math.abs(f.value - camera.fov) <= 8) ||
        {
            lensMm: camera.fov >= 68 ? "24mm" : camera.fov <= 45 ? "50mm" : "35mm",
            enDesc: `${camera.fov >= 68 ? "24mm wide-angle" : camera.fov <= 45 ? "50mm medium-close" : "35mm standard"} cinema lens (${camera.fov}° horizontal FOV)`,
        };
    const pitchOpt = PITCH_OPTIONS.find((p) => p.value === camera.pitch) || PITCH_OPTIONS[0];

    const neighborNotes: string[] = [];
    allCameras.forEach((other, idx) => {
        if (idx === camIndex) return;
        const bearing = mapVectorToYaw(camera, other, aspect);
        const relAngle = shortestYawDelta(camera.yaw, bearing);
        if (Math.abs(relAngle) <= 65) {
            const side =
                Math.abs(relAngle) <= 12
                    ? "directly ahead along the sightline"
                    : relAngle > 0
                        ? `toward the right side of the frame (+${relAngle}°)`
                        : `toward the left side of the frame (${relAngle}°)`;
            neighborNotes.push(`the zone "${other.name}" is located ${side} on the map`);
        }
    });

    const spatialContext = neighborNotes.length
        ? ` Map-direction hint only (not proof of visibility; show a neighbouring zone only if an open doorway or opening on the clean map actually connects it, never through solid walls): ${neighborNotes.join("; ")}.`
        : "";

    const refLines = opts?.referenceLines?.filter((l) => l && l.trim());
    const hasRefLines = !!refLines?.length;
    const mapRef = hasRefLines ? "the clean master map reference" : "Reference Image 1";
    const coneRef = hasRefLines ? "the cone-marked map reference" : "Reference Image 2";
    const charRef = hasRefLines ? "the character reference" : "Reference Image 3";
    const refMapping = hasRefLines
        ? `REFERENCE IMAGE MAPPING (follow exactly, images are attached in this order): ${refLines!.map((l) => l.trim()).join(" ")} North=Top, East=Right, South=Bottom, West=Left on the map. The red camera dot and cone mark this camera's standing point at ${mapZoneEn(camera.x, camera.y)} and viewing direction ${camera.yaw}° toward ${compassDirectionEn(camera.yaw)}.`
        : `REFERENCE IMAGE MAPPING: Reference Image 1 is the clean master 3D layout (North=Top, East=Right, South=Bottom, West=Left). Reference Image 2 is the exact same map marked with a RED CAMERA DOT and RED FOV CONE showing this camera's precise standing point at ${mapZoneEn(camera.x, camera.y)} and exact viewing frustum pointing ${camera.yaw}° toward ${compassDirectionEn(camera.yaw)}.`;

    const characterClause = hasCharacterRef
        ? camera.action?.trim()
            ? `SUBJECT & STAGING (${charRef}): Place the exact character from ${charRef} naturally inside "${camera.name}" within this camera frustum, maintaining 100% identical face, hairstyle, outfit, and body proportions. Action/pose at this keyframe: ${camera.action.trim()}. Realistic ground contact shadows and matching room lighting on the character.`
            : `SUBJECT & STAGING (${charRef}): Place the exact character from ${charRef} naturally at the primary focal position inside "${camera.name}", maintaining 100% identical face, hairstyle, and outfit, with natural cinematic posture and realistic floor contact lighting.`
        : camera.action?.trim()
            ? `SUBJECT & STAGING: ${camera.action.trim()}.`
            : `SUBJECT & STAGING: Completely empty set keyframe — zero people, no characters, pure architectural/environment cinematography.`;

    return [
        `Photorealistic live-action cinema keyframe shot from exact camera pin ${camera.id} ("${camera.name}") inside the 3D spatial master set.`,
        refMapping,
        `CAMERA & LENS LOCK: Shot on ${fovOpt.enDesc}, ${pitchOpt.enDesc}. ${cfg.ceilingRestoreRule}`,
        `100% SPATIAL GEOMETRY LOCK: Reproduce the exact wall placement, doorways, corridors, furniture, props, colors, floor materials, and lighting fixtures located inside the red FOV cone of ${coneRef} (cross-checked against ${mapRef}). Left-to-right spatial order must strictly match the camera looking ${compassDirectionEn(camera.yaw)}.${spatialContext}`,
        characterClause,
        `CLEAN OUTPUT RULE: Completely remove all red marker dots, red cone overlays, lines, UI graphics, text, or floorplan cutaway edges. Output a pristine 16:9 theatrical movie still.`,
    ].join(" ");
}

export function compileStoryboardPrompt(
    preset: SpacePresetId,
    cameras: AiSetCamera[],
    hasCharacterRef: boolean,
    opts?: SpatialOpts & { referenceLines?: string[] },
): string {
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    const refLines = opts?.referenceLines?.filter((l) => l && l.trim());
    const panelCount = Math.max(1, cameras.length);
    const cols = panelCount <= 2 ? 2 : panelCount <= 4 ? 2 : 3;
    const rows = Math.ceil(panelCount / cols);

    const panelDescriptions = cameras
        .map((cam, i) => {
            const code = `S${String(i + 1).padStart(2, "0")}`;
            const fovItem = FOV_OPTIONS.find((f) => Math.abs(f.value - cam.fov) <= 8) || FOV_OPTIONS[1];
            const pitchItem = PITCH_OPTIONS.find((p) => p.value === cam.pitch) || PITCH_OPTIONS[0];
            const moveNote =
                i < cameras.length - 1
                    ? ` (camera arrow indicating next move toward ${cameras[i + 1].name})`
                    : ` (final hold frame)`;
            const act = cam.action?.trim() ? `, action: ${cam.action.trim()}` : "";
            return `Panel ${code} [${cam.id} - ${cam.name}]: ${fovItem.lensMm} lens, ${pitchItem.enDesc}, facing ${compassDirectionEn(cam.yaw)}${act}${moveNote}`;
        })
        .join("; ");

    const charRefNote = hasCharacterRef
        ? " Maintain consistent character silhouette and costume design matching the character reference across the panels."
        : "";

    return [
        `Professional cinematic director's storyboard sheet in expressive black-and-white graphite pencil & charcoal architectural sketch style, 16:9 widescreen layout divided cleanly into ${panelCount} sequential rectangular frames (${cols} columns x ${rows} rows) labeled S01 through S${String(panelCount).padStart(2, "0")}.`,
        refLines?.length
            ? `SPATIAL SOURCE (${cfg.title}; images attached in this order): ${refLines.map((l) => l.trim()).join(" ")} Camera route ${cameras[0]?.id ?? "C1"}→${cameras[panelCount - 1]?.id ?? `C${panelCount}`}.${charRefNote}`
            : `SPATIAL SOURCE: Based strictly on the 3D environment in Reference Image 1 (${cfg.title}) and the camera route ${cameras[0]?.id ?? "C1"}→${cameras[panelCount - 1]?.id ?? `C${panelCount}`} marked on Reference Image 2.${charRefNote}`,
        `PANEL BREAKDOWN IN STRICT ORDER: ${panelDescriptions}.`,
        `Include crisp dynamic block arrows inside/between panels indicating camera tracking & panning directions, subtle focal-length notes (${cameras.map((_, i) => `S${String(i + 1).padStart(2, "0")}`).join(", ")}), dramatic chiaroscuro shading, clean white gutters between frames, authentic film pre-visualization storyboard art.`,
    ].join(" ");
}

export function compileRelaySegmentPrompts(
    preset: SpacePresetId,
    cameras: AiSetCamera[],
    seconds = "6",
    opts?: SpatialOpts,
): string[] {
    const aspect = safeAspect(opts?.aspect);
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    if (cameras.length < 2) return [];

    const prompts: string[] = [];
    for (let i = 0; i < cameras.length - 1; i++) {
        const a = cameras[i];
        const b = cameras[i + 1];
        const moveYaw = mapVectorToYaw(a, b, aspect);
        const dist = mapDistance(a, b, aspect);
        const turn = shortestYawDelta(a.yaw, b.yaw);

        const speedDesc =
            dist < 0.08
                ? "subtle controlled dolly/pivot movement in place"
                : dist < 0.28
                    ? "smooth steady continuous Steadicam tracking glide"
                    : "fluid dynamic continuous One-Take Steadicam tracking movement";

        const panDesc =
            Math.abs(turn) <= 6
                ? `maintaining steady optical heading toward ${compassDirectionEn(b.yaw)}`
                : turn > 0
                    ? `smoothly panning RIGHT (+${turn}° clockwise) from ${compassDirectionEn(a.yaw)} (${a.yaw}°) to ${compassDirectionEn(b.yaw)} (${b.yaw}°)`
                    : `smoothly panning LEFT (${turn}° counter-clockwise) from ${compassDirectionEn(a.yaw)} (${a.yaw}°) to ${compassDirectionEn(b.yaw)} (${b.yaw}°)`;

        const pitchTransition =
            a.pitch === b.pitch
                ? `keeping ${PITCH_OPTIONS.find((p) => p.value === a.pitch)?.enDesc || "eye-level framing"}`
                : ` smoothly transitioning camera height from ${a.pitch} angle to ${b.pitch} angle`;

        const actionBridge =
            a.action?.trim() || b.action?.trim()
                ? ` Subject continuity: ${a.action?.trim() ? `starts with "${a.action.trim()}"` : "maintains identity from Start Frame"}${b.action?.trim() ? ` and fluidly transitions into "${b.action.trim()}" at the End Frame` : ""}.`
                : " Maintain 100% consistent scene lighting, physical geometry, and object permanence throughout the move.";

        prompts.push(
            `Continuous unbroken ${seconds}s One-Take Steadicam shot (${cfg.title}) transitioning seamlessly from Start Frame [${a.id}: ${a.name}] to End Frame [${b.id}: ${b.name}]. Camera executes a ${speedDesc} traveling toward ${compassDirectionEn(moveYaw)} while ${panDesc}, ${pitchTransition}. Pass naturally through connecting doorways/corridors/zones with zero hard cuts, zero morphing walls, and locked 180-degree spatial axis.${actionBridge}`,
        );
    }
    return prompts;
}

export function compileIngredientsVideoPrompt(
    preset: SpacePresetId,
    cameras: AiSetCamera[],
    hasCharacter: boolean,
    _opts?: SpatialOpts,
): string {
    const cfg = SPACE_PRESETS[preset] || SPACE_PRESETS.interior;
    const journey = cameras.map((c, idx) => `${c.id} (${c.name}${c.action?.trim() ? `: ${c.action.trim()}` : ""})`).join(" → ");
    return `15-second cinematic continuous spatial sequence inside ${cfg.title}, strictly locking the exact architecture, wall layout, lighting, and furniture from the reference environment keyframes${hasCharacter ? " and 100% consistent character appearance from the character reference" : ""}. Camera follows the coherent spatial route: ${journey}, preserving North-East-South-West architectural continuity and photorealistic 24fps film motion.`;
}

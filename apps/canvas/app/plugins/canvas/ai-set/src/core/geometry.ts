/** Hình học bản đồ: yaw 0°=Bắc(-Y), 90°=Đông(+X), 180°=Nam(+Y), 270°=Tây(-X). Thuần TS, không DOM. */

export const DEFAULT_MAP_ASPECT = 16 / 9;

/** Yaw (0..360, làm tròn) từ vector theo CÙNG đơn vị trên cả hai trục (pixel). */
export function vectorToYaw(dx: number, dy: number): number {
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (!Number.isFinite(deg)) return 0;
    return Math.round(((deg % 360) + 360) % 360);
}

/** Aspect hợp lệ (W/H) hoặc mặc định 16:9. */
export function safeAspect(aspect?: number): number {
    return Number.isFinite(aspect) && (aspect as number) > 0 ? (aspect as number) : DEFAULT_MAP_ASPECT;
}

/** Yaw từ a→b khi a, b là tọa độ chuẩn hóa 0..1; aspect = W/H của bản đồ (x chuẩn hóa dài hơn y trên bản đồ ngang). */
export function mapVectorToYaw(a: { x: number; y: number }, b: { x: number; y: number }, aspect: number): number {
    return vectorToYaw((b.x - a.x) * safeAspect(aspect), b.y - a.y);
}

/** Khoảng cách a→b theo đơn vị "chiều cao bản đồ" (đúng tỉ lệ pixel, 1 = bằng chiều cao). */
export function mapDistance(a: { x: number; y: number }, b: { x: number; y: number }, aspect: number): number {
    return Math.hypot((b.x - a.x) * safeAspect(aspect), b.y - a.y);
}

/** Góc lệch nhỏ nhất (-180..180) từ hướng máy `yaw` tới hướng của `to` nhìn từ `from`. */
export function mapBearingDelta(
    from: { x: number; y: number; yaw: number },
    to: { x: number; y: number },
    aspect: number,
): number {
    const bearing = mapVectorToYaw(from, to, aspect);
    return ((bearing - from.yaw + 540) % 360) - 180;
}

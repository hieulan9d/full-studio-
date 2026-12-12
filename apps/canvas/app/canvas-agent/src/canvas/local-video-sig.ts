import crypto from "node:crypto";

/**
 * Chữ ký cho URL /agent/local-video: chỉ mở được đúng một file, nên lưu vào node trên canvas
 * không làm lộ token đăng nhập của canvas-agent.
 */
export function signLocalVideoPath(token: string, filePath: string): string {
    return crypto.createHmac("sha256", `local-video:${token}`).update(filePath).digest("hex");
}

/** Kiểm chữ ký (so sánh thời gian hằng). */
export function verifyLocalVideoSig(token: string, filePath: string, sig: unknown): boolean {
    if (typeof sig !== "string" || !/^[0-9a-f]{64}$/i.test(sig)) return false;
    const expected = Buffer.from(signLocalVideoPath(token, filePath), "hex");
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

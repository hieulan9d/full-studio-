import assert from "node:assert";
import { mapBearingDelta, mapDistance, mapVectorToYaw, vectorToYaw } from "../src/core/geometry";
import { compileRelaySegmentPrompts, compileSpatialAxisLockRules, compileCameraViewPrompt, createDefaultCameras } from "../src/spatial";

const O = { x: 0, y: 0 };
const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const ok = (n: string) => console.log("PASS " + n);

near(mapVectorToYaw(O, { x: 1, y: 1 }, 16 / 9), 119.36, 0.5); ok("16:9 chéo (0,0)->(1,1) ~119°");
near(mapVectorToYaw(O, { x: 1, y: 1 }, 9 / 16), 150.64, 0.5); ok("9:16 chéo ~151°");
near(mapVectorToYaw(O, { x: 1, y: 1 }, 1), 135, 0); ok("1:1 chéo = 135°");
near(mapVectorToYaw(O, { x: 1, y: -1 }, 1), 45, 0); ok("1:1 Đông-Bắc = 45°");

near(mapVectorToYaw(O, { x: 0, y: -0.5 }, 16 / 9), 0, 0); ok("dọc thuần lên = Bắc 0°");
near(mapVectorToYaw(O, { x: 0, y: 0.5 }, 16 / 9), 180, 0); ok("dọc thuần xuống = Nam 180°");
near(mapVectorToYaw(O, { x: 0.5, y: 0 }, 9 / 16), 90, 0); ok("ngang thuần phải = Đông 90°");
near(mapVectorToYaw(O, { x: -0.5, y: 0 }, 9 / 16), 270, 0); ok("ngang thuần trái = Tây 270°");

for (const asp of [16 / 9, 9 / 16, 1, 4 / 3]) {
    const a = { x: 0.2, y: 0.7 }, b = { x: 0.6, y: 0.3 };
    const fwd = mapVectorToYaw(a, b, asp), back = mapVectorToYaw(b, a, asp);
    near(Math.abs(((fwd - back + 540) % 360) - 180), 180, 1);
}
ok("ngược hướng lệch 180° (mọi tỉ lệ)");

// Kéo pixel vs chuẩn hóa phải cho cùng kết quả
for (const [W, H] of [[1920, 1080], [1080, 1920], [1000, 1000]]) {
    const a = { x: 0.25, y: 0.6 }, b = { x: 0.8, y: 0.2 };
    const viaNorm = mapVectorToYaw(a, b, W / H);
    const viaPixel = vectorToYaw((b.x - a.x) * W, (b.y - a.y) * H);
    near(viaNorm, viaPixel, 1);
    near(mapDistance(a, b, W / H) * H, Math.hypot((b.x - a.x) * W, (b.y - a.y) * H), 1e-6);
}
ok("pixel và chuẩn hóa+aspect cho cùng yaw/khoảng cách");

near(mapBearingDelta({ x: 0, y: 0, yaw: 90 }, { x: 1, y: 0 }, 2), 0, 0); ok("bearingDelta nhìn thẳng = 0");

// Prompt: nhãn theo camera.id, aspect đổi hướng chặng
const cams = createDefaultCameras("interior").map((c, i) => ({ ...c, id: `K${i + 1}` }));
const axis = compileSpatialAxisLockRules("interior", cams, { aspect: 16 / 9 });
assert.ok(axis.includes("K1") && !axis.includes("• C1"), "nhãn K1");
ok("axis rules dùng camera.id");
const relay = compileRelaySegmentPrompts("interior", cams, "6", { aspect: 16 / 9 });
assert.ok(relay[0].includes("[K1:") && relay[0].includes("[K2:"));
ok("relay dùng camera.id");
const p = compileCameraViewPrompt("interior", cams[0], cams, 0, true, { aspect: 16 / 9, referenceLines: ["Ảnh 1 = bản đồ.", "Ảnh 2 = nón."] });
assert.ok(p.includes("Ảnh 1 = bản đồ.") && !p.includes("Reference Image 1 is the clean"));
assert.ok(p.includes("K1") && p.includes("not proof of visibility"));
ok("view prompt: referenceLines chèn nguyên văn, không khẳng định xuyên tường");
const p2 = compileCameraViewPrompt("interior", cams[0], cams, 0, false);
assert.ok(p2.includes("Reference Image 1 is the clean"));
ok("view prompt: không referenceLines giữ mô tả cũ");

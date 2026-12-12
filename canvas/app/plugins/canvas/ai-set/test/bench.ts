// Đo tốc độ / số lời gọi của generateParallelCameraViews với provider GIẢ (không mạng).
// Chạy:  node test/run.mjs bench --src <src> [--api legacy|new]
//   legacy = API cũ ({updatedCameras, createdNodeIds, failed}, targetIndices)  → ghi do-truoc.{md,json}
//   new    = API mới ({updatedCameras, cameraResults, metrics}, getLatestCameras/onCameraResult/newVariant) → do-sau.{md,json}
// Đợt 2 chỉ cần sửa hàm `adapterNew` (nếu chữ ký thực khác) — kịch bản & đo giữ nguyên.
import { writeFileSync } from "node:fs";
import { createMockCtx, type MockCtx } from "./mock-ctx";
import { fakeDataUrl } from "./stubs/dom";
import * as media from "@src/media";
import { newCameraUid } from "@src/core/identity";

const PROVIDER_DELAY_MS = 300; // CỐ ĐỊNH cho mọi lời gọi giả (trừ ca F ghi rõ)
const API = (process.env.AISET_API as string) || "legacy";
const TEAM_DIR = "E:/antigravyti/full studio/docs/team-phim-truong-p0p1";
const OUT = `${TEAM_DIR}/${API === "legacy" ? "do-truoc" : "do-sau"}`;
const MAP = fakeDataUrl(1920, 1080, "MAP"); // bản đồ giả 16:9
const ASPECT = 16 / 9;

type Cam = any;
const tag = (n: number, v: number) => `ACT-C${n}-v${v}`; // chỉ xuất hiện trong prompt của chính góc đó
const makeCams = (): Cam[] => ([
    { id: "C1", name: "Cửa chính", x: 0.15, y: 0.8, yaw: 45, fov: 75, pitch: "eye", action: tag(1, 1) },
    { id: "C2", name: "Phòng khách", x: 0.4, y: 0.6, yaw: 90, fov: 55, pitch: "eye", action: tag(2, 1) },
    { id: "C3", name: "Bếp", x: 0.65, y: 0.4, yaw: 20, fov: 40, pitch: "high", action: tag(3, 1) },
    { id: "C4", name: "Ban công", x: 0.85, y: 0.2, yaw: 0, fov: 55, pitch: "low", action: tag(4, 1) },
].map((c) => ({ ...c, uid: newCameraUid() })));
const camOfPrompt = (p: string) => [1, 2, 3, 4].find((n) => p.includes(`ACT-C${n}-`)) ?? 0;

// ---------------------------------------------------------------- ADAPTER
type RunIn = { m: MockCtx; cameras: Cam[]; indices: number[]; newVariant?: boolean };
type RunOut = { cameras: Cam[]; reused: number; errors: string[]; raw: any };

/** API cũ: UI "sinh tất cả" truyền targetIndices = mọi camera (studio-modal.tsx ~dòng 487), luôn gọi model cho tất cả. */
async function adapterLegacy({ m, cameras, indices }: RunIn): Promise<RunOut> {
    const r = await (media as any).generateParallelCameraViews({
        ctx: m.ctx, mapDataUrl: MAP, preset: "interior", cameras, targetIndices: indices, withCharacter: false,
    });
    return { cameras: r.updatedCameras, reused: 0, errors: (r.failed ?? []).map((f: any) => `${f.camId}:${f.error}`), raw: r };
}
/** API mới theo hợp đồng ke-hoach.md. ĐỢT 2: chỉnh hàm này cho khớp chữ ký thật nếu khác. */
async function adapterNew({ m, cameras, indices, newVariant }: RunIn): Promise<RunOut> {
    const r = await (media as any).generateParallelCameraViews({
        ctx: m.ctx, mapDataUrl: MAP, preset: "interior", cameras, withCharacter: false,
        targetUids: indices.map((i) => cameras[i].uid),
        newVariant: Boolean(newVariant),
        getLatestCameras: () => m.ctx.node.metadata.cameras ?? cameras,
        // như UI: ghép patch từng góc vào metadata mới nhất ngay khi góc đó xong
        onCameraResult: (res: any, patch: any) => {
            if (patch) m.ctx.updateMetadata({ cameras: (media as any).applyCameraPatches(m.ctx.node.metadata.cameras ?? cameras, { [res.uid]: patch }) });
        },
    });
    const res: any[] = r.cameraResults ?? [];
    return {
        cameras: r.updatedCameras, raw: r,
        reused: res.filter((x) => x.status === "reused").length,
        errors: res.filter((x) => x.status === "error").map((x) => `${x.label}:${x.error}`),
    };
}
const adapter = API === "new" ? adapterNew : adapterLegacy;

// ---------------------------------------------------------------- ĐO
type Row = Record<string, unknown>;
const rows: Row[] = [];

/** Một lần bấm "sinh tất cả" như UI: gọi API rồi ghi cameras về metadata (studio-modal ~dòng 500). */
async function uiGenerateAll(m: MockCtx, cams: Cam[], extra: Partial<RunIn> = {}) {
    const t0 = m.now();
    const c0 = m.calls.length;
    const o0 = m.opLog.length;
    const out = await adapter({ m, cameras: cams, indices: cams.map((_, i) => i), ...extra });
    const total = m.now() - t0;
    m.ctx.updateMetadata({ cameras: out.cameras });
    const first = m.firstImageAt(o0);
    return {
        out, total, calls: m.calls.length - c0,
        firstImageMs: first == null ? null : first - t0,
    };
}

async function runSequence() {
    const m = createMockCtx({ delayMs: PROVIDER_DELAY_MS });
    let cams = makeCams();
    m.ctx.updateMetadata({ cameras: cams });

    const a = await uiGenerateAll(m, cams); // (a) lần đầu
    cams = a.out.cameras;
    rows.push({ luot: "a", mo_ta: "Lần đầu, sinh tất cả 4 góc", firstImageMs: a.firstImageMs, totalMs: a.total, generateCalls: a.calls, reused: a.out.reused, lyTuong_calls: 4 });

    const b = await uiGenerateAll(m, cams); // (b) lặp không đổi
    cams = b.out.cameras;
    rows.push({ luot: "b", mo_ta: "Bấm sinh tất cả lần nữa, không đổi gì", firstImageMs: b.firstImageMs, totalMs: b.total, generateCalls: b.calls, reused: b.out.reused, lyTuong_calls: 0 });

    // (c) sửa 1 góc (C2: đổi hướng + action) rồi "sinh tất cả" — UI cũ không có cách khác ngoài truyền cả 4 chỉ số
    cams = cams.map((c: Cam, i: number) => (i === 1 ? { ...c, yaw: 130, action: tag(2, 2) } : c));
    m.ctx.updateMetadata({ cameras: cams });
    const c = await uiGenerateAll(m, cams);
    cams = c.out.cameras;
    rows.push({ luot: "c", mo_ta: "Chỉ sửa C2 (yaw+action) rồi sinh tất cả", firstImageMs: c.firstImageMs, totalMs: c.total, generateCalls: c.calls, reused: c.out.reused, lyTuong_calls: 1 });
    const byCam = [1, 2, 3, 4].map((n) => m.calls.slice(-c.calls).filter((x) => camOfPrompt(x.prompt) === n).length);
    rows[rows.length - 1].lan_goi_moi_goc = byCam.join("/");
    rows[rows.length - 1].nodes_anh_tren_canvas = m.imageNodes().length;
}

async function runDoubleClick() {
    // Bấm 2 lần liên tiếp khi đang sinh. Mức API: không có chặn. (UI cũ chặn bằng state busyTask nhưng React
    // state có thể chưa cập nhật giữa 2 sự kiện cùng tick; aiSetRequest/nút nhanh cũng không đi qua busyTask.)
    const m = createMockCtx({ delayMs: PROVIDER_DELAY_MS });
    const cams = makeCams();
    m.ctx.updateMetadata({ cameras: cams });
    const idx = cams.map((_, i) => i);
    const t0 = m.now();
    const [r1, r2] = await Promise.all([
        adapter({ m, cameras: cams, indices: idx }),
        adapter({ m, cameras: cams, indices: idx }),
    ]);
    rows.push({
        luot: "d", mo_ta: "Bấm sinh tất cả 2 lần liên tiếp khi đang sinh (cùng đầu vào)",
        totalMs: m.now() - t0, generateCalls: m.calls.length, reused: r1.reused + r2.reused, lyTuong_calls: 4,
        maxInFlight: m.stats().maxInFlight, nodes_anh_tren_canvas: m.imageNodes().length,
        ghi_chu: API === "new" ? "bấm đúp được gộp theo khóa: nodes ảnh = 4, 4 lời gọi" : "node trùng = số node ảnh > 4 (mỗi lần bấm thêm node mới vì camera chưa có generatedNodeId)",
    });
}

async function runDragDuringGen() {
    // Kéo camera C1 khi ảnh cũ đang sinh: UI ghi metadata (kéo) rồi khi API trả về ghi `updatedCameras` (tính từ mảng cũ).
    const m = createMockCtx({ delayMs: PROVIDER_DELAY_MS });
    const cams = makeCams();
    m.ctx.updateMetadata({ cameras: cams });
    const p = adapter({ m, cameras: cams, indices: cams.map((_, i) => i) });
    await new Promise((r) => setTimeout(r, 100));
    const dragged = m.ctx.node.metadata.cameras.map((c: Cam, i: number) => (i === 0 ? { ...c, yaw: 200 } : c));
    m.ctx.updateMetadata({ cameras: dragged });
    const out = await p;
    m.ctx.updateMetadata({ cameras: out.cameras }); // UI cũ: ghi đè bằng kết quả
    const yawNow = m.ctx.node.metadata.cameras[0].yaw;
    const c1Node = m.ctx.getNode(m.ctx.node.metadata.cameras[0].view?.nodeId ?? m.ctx.node.metadata.cameras[0].generatedNodeId);
    rows.push({
        luot: "e", mo_ta: "Kéo C1 (yaw 45→200) khi ảnh cũ đang sinh",
        yaw_sau_khi_ket_thuc: yawNow, mat_chinh_sua_keo: yawNow !== 200,
        anh_C1_gan_voi_camera_hien_hanh_khong_danh_dau_cu: Boolean(c1Node),
        bản_cũ_C1: m.ctx.node.metadata.cameras[0].previousViewNodeIds?.length ?? 0,
        ghi_chu: API === "new" ? "mat_chinh_sua_keo=false: yaw kéo giữ nguyên; ảnh muộn của C1 vào previousViewNodeIds, không gắn làm view hiện hành" : "mat_chinh_sua_keo=true: kết quả muộn ghi đè vị trí mới. Ảnh C1 sinh từ yaw=45 nhưng gắn vào camera yaw hiện hành (legacy không có inputKey/stale).",
    });
}

async function runSlowAndError() {
    // Một góc chậm (C2: 900ms), một góc lỗi (C3). Góc thành công có hiện sớm không?
    const m = createMockCtx({
        delayMs: (p) => (camOfPrompt(p) === 2 ? 900 : PROVIDER_DELAY_MS),
        failWhen: (p) => (camOfPrompt(p) === 3 ? "LOI_GIA_LAP_C3" : false),
    });
    const cams = makeCams();
    m.ctx.updateMetadata({ cameras: cams });
    const t0 = m.now();
    const o0 = m.opLog.length;
    let threw = "";
    let out: RunOut | null = null;
    try { out = await adapter({ m, cameras: cams, indices: cams.map((_, i) => i) }); } catch (e: any) { threw = e.message; }
    const first = m.firstImageAt(o0);
    rows.push({
        luot: "f", mo_ta: "C2 chậm 900ms, C3 lỗi, C1+C4 300ms ok",
        firstImageMs: first == null ? null : first - t0, totalMs: m.now() - t0, generateCalls: m.calls.length,
        so_anh_thanh_cong: m.imageNodes().length, loi: out?.errors.join(";") || threw,
        ghi_chu: API === "new" ? "firstImageMs ≈ 300 (ảnh nhanh hiện sớm), totalMs ≈ 900 (chờ góc chậm); ảnh ok còn khi kết thúc" : "firstImageMs ≈ totalMs (≈900) nghĩa là ảnh nhanh chưa hiện sớm; lý tưởng ≈300ms",
    });
}

async function runNewOnly() {
    // (g) đổi thoại: khóa ảnh không đổi → 0 lời gọi. (h) xem nhanh: 0 lời gọi AI.
    const m = createMockCtx({ delayMs: PROVIDER_DELAY_MS });
    let cams = makeCams();
    m.ctx.updateMetadata({ cameras: cams });
    const a = await uiGenerateAll(m, cams);
    cams = a.out.cameras.map((c: Cam) => ({ ...c, dialogue: "Xin chào" }));
    m.ctx.updateMetadata({ cameras: cams });
    const g = await uiGenerateAll(m, cams);
    rows.push({ luot: "g", mo_ta: "Chỉ đổi lời thoại rồi sinh tất cả", firstImageMs: g.firstImageMs, totalMs: g.total, generateCalls: g.calls, reused: g.out.reused, lyTuong_calls: 0 });
    const c0 = m.calls.length;
    const t0 = m.now();
    await (media as any).buildQuickViewSheet({ ctx: m.ctx, cameras: m.ctx.node.metadata.cameras });
    rows.push({ luot: "h", mo_ta: "Xem nhanh (buildQuickViewSheet)", totalMs: m.now() - t0, generateCalls: m.calls.length - c0, lyTuong_calls: 0 });
}

// ---------------------------------------------------------------- CHẠY + XUẤT
await runSequence();
await runDoubleClick();
await runDragDuringGen();
await runSlowAndError();
if (API === "new") await runNewOnly();

const meta = {
    api: API, srcDir: process.env.AISET_SRC, providerDelayMs: PROVIDER_DELAY_MS, mapAspect: "16:9", cameras: 4,
    luu_y: "Provider GIẢ, trễ cố định 300ms (ca f: C2=900ms). Không có mạng/model thật; chất lượng ảnh KHÔNG được đo. Thời gian là đồng hồ thật của Node (±~10ms), chưa gồm thời gian vẽ canvas thật của trình duyệt (stub no-op) nên 'prep' bị đánh giá thấp.",
    at: new Date().toISOString(),
};
writeFileSync(`${OUT}.json`, JSON.stringify({ meta, rows }, null, 2), "utf8");

const keys = ["luot", "mo_ta", "firstImageMs", "totalMs", "generateCalls", "reused", "lyTuong_calls", "lan_goi_moi_goc", "nodes_anh_tren_canvas", "maxInFlight", "mat_chinh_sua_keo", "yaw_sau_khi_ket_thuc", "so_anh_thanh_cong", "loi"];
const cell = (v: unknown) => (v === undefined || v === null ? "—" : String(v));
const md = [
    `# Đo ${API === "legacy" ? "TRƯỚC (backup-src, API cũ)" : "SAU (src, API mới)"} — ai-set generateParallelCameraViews`,
    "",
    `- Nguồn: \`${meta.srcDir}\``,
    `- Provider giả trễ cố định ${PROVIDER_DELAY_MS} ms; bản đồ giả ${meta.mapAspect}; ${meta.cameras} camera; ${meta.at}`,
    `- ${meta.luu_y}`,
    `- Không công bố % tăng tốc; chất lượng hình ảnh mới chưa được xác nhận.`,
    "",
    `| ${keys.join(" | ")} |`,
    `|${keys.map(() => "---").join("|")}|`,
    ...rows.map((r) => `| ${keys.map((k) => cell(r[k])).join(" | ")} |`),
    "",
    "Ghi chú từng ca:",
    ...rows.filter((r) => r.ghi_chu).map((r) => `- (${r.luot}) ${r.ghi_chu}`),
    "",
    "Cách đọc: firstImageMs = từ lúc bấm tới applyOps đầu tiên mang ảnh; generateCalls = số lần ctx.ai.generateImage; reused = số góc dùng lại không gọi model; lyTuong_calls = số lời gọi tối thiểu cần thiết.",
].join("\n");
writeFileSync(`${OUT}.md`, md + "\n", "utf8");
console.log(md);

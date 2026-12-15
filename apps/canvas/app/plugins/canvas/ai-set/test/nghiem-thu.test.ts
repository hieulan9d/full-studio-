// Nghiệm thu mục 6 đề bài — phần kiểm được bằng logic Node (provider GIẢ, không UI). KHÔNG import studio-modal/index.
import { test, assert, assertEq } from "./harness";
import { createMockCtx, type MockCtx } from "./mock-ctx";
import { fakeDataUrl } from "./stubs/dom";
import * as media from "@src/media";
import { applyCameraPatches, buildQuickViewSheet, cameraInputKey, cameraKeyContext, compileFollowOneTakePrompt, generateParallelCameraViews, NO_TALK_SUFFIX, planReferences, spawnFollowOneTakeVideo, spawnParallelRelayVideos } from "@src/media";
import { getMapAssets } from "@src/image-io";
import { cameraViewStatus, resolveRoute } from "@src/core/view-status";
import { newCameraUid } from "@src/core/identity";
import type { AiSetCamera } from "@src/types";

const MAP = fakeDataUrl(1920, 1080, "MAP");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const camOf = (p: string) => [1, 2, 3, 4].find((n) => p.includes(`ACT-C${n}-`)) ?? 0;

function makeCams(n = 4): AiSetCamera[] {
    const all: AiSetCamera[] = [
        { uid: newCameraUid(), id: "C1", name: "Cửa chính", x: 0.15, y: 0.8, yaw: 45, fov: 75, pitch: "eye", action: "ACT-C1-v1" },
        { uid: newCameraUid(), id: "C2", name: "Phòng khách", x: 0.4, y: 0.6, yaw: 90, fov: 55, pitch: "eye", action: "ACT-C2-v1" },
        { uid: newCameraUid(), id: "C3", name: "Bếp", x: 0.65, y: 0.4, yaw: 20, fov: 40, pitch: "high", action: "ACT-C3-v1" },
        { uid: newCameraUid(), id: "C4", name: "Ban công", x: 0.85, y: 0.2, yaw: 0, fov: 55, pitch: "low", action: "ACT-C4-v1" },
    ];
    return all.slice(0, n);
}
const cams = (m: MockCtx): AiSetCamera[] => m.ctx.node.metadata.cameras;
const setCams = (m: MockCtx, c: AiSetCamera[]) => m.ctx.updateMetadata({ cameras: c });

/** Mô phỏng UI: getLatestCameras = metadata hiện tại; onCameraResult ghép patch vào metadata (như studio-modal phải làm). */
async function gen(m: MockCtx, extra: Record<string, unknown> = {}, onResult?: (r: any) => void) {
    const r = await generateParallelCameraViews({
        ctx: m.ctx, mapDataUrl: MAP, preset: "interior", cameras: cams(m), withCharacter: false,
        getLatestCameras: () => cams(m),
        onCameraResult: (res, patch) => {
            if (patch) setCams(m, applyCameraPatches(cams(m), { [res.uid]: patch }));
            onResult?.(res);
        },
        ...extra,
    } as any);
    return r;
}
const mk = (opts: any = {}, n = 4) => {
    const m = createMockCtx({ delayMs: 40, ...opts });
    setCams(m, makeCams(n));
    return m;
};
const imgNode = (m: MockCtx, id: string, x = 0, y = 0) =>
    m.ctx.applyOps([{ type: "add_node", id, nodeType: "image", title: id, position: { x, y }, width: 200, height: 120, metadata: { content: fakeDataUrl(800, 450, id) } }]);
const attach = (m: MockCtx, idx: number, nodeId: string) => {
    const c = cams(m).map((x, i) => (i === idx ? { ...x, view: { nodeId, status: "ok" as const, at: "t" } } : x));
    setCams(m, c);
};
const videoOps = (m: MockCtx) => m.opLog.filter((o) => o.op.type === "add_node" && o.op.nodeType === "video");

// 1. Chỉ có C1 → Follow dùng được
test("C1 có ảnh (chỉ C1) → Follow dùng được, nối đúng node C1", () => {
    const m = mk({}, 4);
    imgNode(m, "img-c1");
    attach(m, 0, "img-c1");
    assert(resolveRoute({ cameras: cams(m), mode: "follow", getNode: m.ctx.getNode }).ok, "route follow ok");
    const vid = spawnFollowOneTakeVideo({ ctx: m.ctx, cameras: cams(m) });
    assert(m.connections.some((c) => c.fromNodeId === "img-c1" && c.toNodeId === vid), "nối C1→video");
    assertEq(m.connections.filter((c) => c.toNodeId === vid).length, 1, "chỉ nối khung đầu");
});

// 2. C1 lỗi + C2 ok → Follow throw nêu C1, không dùng C2
test("C1 lỗi, C2 ok → Follow throw nêu C1, không nối C2", () => {
    const m = mk();
    imgNode(m, "img-c2");
    attach(m, 1, "img-c2");
    setCams(m, cams(m).map((c, i) => (i === 0 ? { ...c, view: { status: "error" as const, error: "timeout", at: "t" } } : c)));
    let msg = "";
    try { spawnFollowOneTakeVideo({ ctx: m.ctx, cameras: cams(m) }); } catch (e: any) { msg = e.message; }
    assert(msg.includes("C1"), "nêu C1: " + msg);
    assert(!msg.includes("C2"), "không nhắc C2");
    assertEq(m.connections.length, 0, "không nối gì");
    assertEq(videoOps(m).length, 0, "không tạo video");
});

// 3. Thử lại riêng C1 → 1 lời gọi
test("thử lại riêng C1 → gọi 1 lần", async () => {
    let failC1 = true;
    const m = mk({ failWhen: (p: string) => (failC1 && camOf(p) === 1 ? "LOI_C1" : false) });
    await gen(m);
    failC1 = false;
    const before = m.calls.length;
    const uid = cams(m)[0].uid;
    const r = await gen(m, { targetUids: [uid] });
    assertEq(m.calls.length - before, 1, "đúng 1 lời gọi");
    assertEq(r.cameraResults.length, 1);
    assertEq(r.cameraResults[0].status, "ok");
    assertEq(cams(m)[0].view?.status, "ok");
    assert(Boolean(cams(m)[1].view?.nodeId), "C2 vẫn còn ảnh");
});

// 4. C1 + C3 có ảnh, thiếu C2
test("thiếu C2 → relay/route báo thiếu C2, không nối C1→C3", () => {
    const m = mk({}, 3);
    imgNode(m, "img-c1"); imgNode(m, "img-c3");
    attach(m, 0, "img-c1"); attach(m, 2, "img-c3");
    const r = resolveRoute({ cameras: cams(m), mode: "relay", getNode: m.ctx.getNode });
    assert(!r.ok);
    assertEq(r.missingLabels.join(","), "C2");
    assert(r.message.includes("C2"));
    let msg = "";
    try { spawnParallelRelayVideos({ ctx: m.ctx, preset: "interior", cameras: cams(m) }); } catch (e: any) { msg = e.message; }
    assert(msg.includes("C2"), "throw nêu C2: " + msg);
    assertEq(m.connections.length, 0, "không nối C1→C3");
    assertEq(videoOps(m).length, 0);
});

// 5. Di chuyển node trên canvas không đổi thứ tự
test("đổi position node trên canvas không đổi thứ tự tuyến relay", () => {
    const m = mk({}, 3);
    imgNode(m, "a", 0, 0); imgNode(m, "b", 500, 0); imgNode(m, "c", 1000, 0);
    attach(m, 0, "a"); attach(m, 1, "b"); attach(m, 2, "c");
    const order = () => resolveRoute({ cameras: cams(m), mode: "relay", getNode: m.ctx.getNode }).frames.map((f) => f.node.id).join(",");
    assertEq(order(), "a,b,c");
    m.ctx.getNode("a").position = { x: 2000, y: 900 };
    m.ctx.getNode("c").position = { x: -300, y: -50 };
    assertEq(order(), "a,b,c", "thứ tự theo camera, không theo vị trí");
    const ids = spawnParallelRelayVideos({ ctx: m.ctx, preset: "interior", cameras: cams(m) });
    assertEq(ids.length, 2);
    const conn = (v: string) => m.connections.filter((c) => c.toNodeId === v).map((c) => c.fromNodeId).join(",");
    assertEq(conn(ids[0]), "a,b");
    assertEq(conn(ids[1]), "b,c");
});

// 6. Kéo camera khi đang sinh → kết quả muộn không thay view hiện hành
test("kéo C1 khi đang sinh → ảnh muộn thành bản cũ (previousViewNodeIds), view/yaw hiện hành giữ nguyên", async () => {
    const m = mk({ delayMs: 200 });
    const p = gen(m);
    await sleep(60);
    setCams(m, cams(m).map((c, i) => (i === 0 ? { ...c, yaw: 200 } : c)));
    const r = await p;
    const c1 = cams(m)[0];
    assertEq(c1.yaw, 200, "yaw kéo không bị ghi đè");
    assert(!c1.view?.nodeId, "view hiện hành không bị gắn ảnh muộn");
    assertEq(c1.previousViewNodeIds?.length, 1, "lưu bản cũ");
    assertEq(r.cameraResults.find((x) => x.label === "C1")!.status, "stale");
    const cs = cameraViewStatus(m.ctx.getNode, c1);
    assertEq(cs, "missing");
    for (let i = 1; i < 4; i++) assert(Boolean(cams(m)[i].view?.nodeId), "góc khác bình thường");
});

// 7. Bấm 2 lần cùng đầu vào → 1 lời gọi/góc
test("bấm 2 lần cùng đầu vào khi đang sinh → 4 lời gọi (không 8), không node trùng", async () => {
    const m = mk({ delayMs: 120 });
    const snap = cams(m);
    const mkRun = () => generateParallelCameraViews({ ctx: m.ctx, mapDataUrl: MAP, preset: "interior", cameras: snap, withCharacter: false, getLatestCameras: () => snap } as any);
    const [a, b] = await Promise.all([mkRun(), mkRun()]);
    assertEq(m.calls.length, 4);
    assertEq(m.imageNodes().length, 4);
    assertEq(a.metrics.deduped + b.metrics.deduped, 4, "4 góc dùng chung");
});

// 8. Sinh lại không đổi → 0; mất node → báo thiếu & sinh lại đúng góc
test("sinh lại không đổi đầu vào → 0 lời gọi (reused 4)", async () => {
    const m = mk();
    await gen(m);
    const before = m.calls.length;
    const r = await gen(m);
    assertEq(m.calls.length - before, 0);
    assertEq(r.metrics.reused, 4);
    assertEq(r.cameraResults.filter((x) => x.status === "reused").length, 4);
});
test("ảnh mất node → báo thiếu và chỉ sinh lại đúng góc đó", async () => {
    const m = mk();
    await gen(m);
    const victim = cams(m)[1];
    m.nodes.delete(victim.view!.nodeId!);
    assertEq(cameraViewStatus(m.ctx.getNode, cams(m)[1]), "missing");
    const route = resolveRoute({ cameras: cams(m), mode: "relay", getNode: m.ctx.getNode });
    assertEq(route.missingLabels.join(","), "C2");
    const nodeContentLost = cams(m)[2].view!.nodeId!;
    m.nodes.get(nodeContentLost).metadata = {}; // mất content
    assertEq(cameraViewStatus(m.ctx.getNode, cams(m)[2]), "missing", "mất content cũng là thiếu");
    const before = m.calls.length;
    const r = await gen(m);
    assertEq(m.calls.length - before, 2, "chỉ 2 góc thiếu");
    assertEq(r.cameraResults.filter((x) => x.status === "reused").length, 2);
    assertEq(cameraViewStatus(m.ctx.getNode, cams(m)[1]), "ok");
});

// 9. Đổi thoại → không sinh nền
test("đổi thoại → khóa ảnh không đổi, 0 lời gọi", async () => {
    const m = mk();
    await gen(m);
    const kc = cameraKeyContext(m.ctx, { mapDataUrl: MAP, preset: "interior", withCharacter: false });
    const k0 = cameraInputKey(kc, cams(m)[0]);
    setCams(m, cams(m).map((c) => ({ ...c, dialogue: "Chào mọi người" })));
    assertEq(cameraInputKey(kc, cams(m)[0]), k0, "khóa không đổi");
    const before = m.calls.length;
    await gen(m);
    assertEq(m.calls.length - before, 0);
});

// 10. Đổi 1 camera → chỉ góc đó gọi lại
test("đổi 1 camera (C3) → chỉ góc C3 gọi lại", async () => {
    const m = mk();
    await gen(m);
    setCams(m, cams(m).map((c, i) => (i === 2 ? { ...c, yaw: 150, action: "ACT-C3-v2" } : c)));
    const before = m.calls.length;
    const r = await gen(m);
    const newCalls = m.calls.slice(before);
    assertEq(newCalls.length, 1);
    assertEq(camOf(newCalls[0].prompt), 3);
    assertEq(r.metrics.reused, 3);
});

// 11. 1 góc chậm + 1 góc lỗi → góc ok hiện sớm; lỗi giữ ảnh tốt cũ
test("C2 chậm + C3 lỗi → góc ok hiện sớm (trước tổng), ảnh vẫn còn khi kết thúc", async () => {
    const m = mk({ delayMs: (p: string) => (camOf(p) === 2 ? 600 : 100), failWhen: (p: string) => (camOf(p) === 3 ? "LOI_C3" : false) });
    const t0 = m.now();
    const times: Record<string, number> = {};
    const r = await gen(m, {}, (res) => { times[res.label] = m.now() - t0; });
    const total = m.now() - t0;
    assert(times.C1 < 300 && times.C1 < total - 300, `C1 hiện sớm: ${times.C1} vs tổng ${total}`);
    assert(m.firstImageAt()! - t0 < 300, "applyOps ảnh đầu sớm");
    assertEq(m.imageNodes().length, 3);
    assertEq(r.cameraResults.find((x) => x.label === "C3")!.status, "error");
    assertEq(cams(m)[0].view?.status, "ok");
    assertEq(cams(m)[2].view?.status, "error");
    assert(!cams(m)[2].view?.nodeId);
});
test("góc lỗi giữ ảnh tốt cũ (newVariant lỗi → view.nodeId cũ còn, status error)", async () => {
    let fail = false;
    const m = mk({ failWhen: () => (fail ? "LOI_MOI" : false) });
    await gen(m);
    const old = cams(m)[0].view!.nodeId!;
    fail = true;
    await gen(m, { newVariant: true, targetUids: [cams(m)[0].uid] });
    const c = cams(m)[0];
    assertEq(c.view?.status, "error");
    assertEq(c.view?.nodeId, old, "giữ node cũ");
    assert(Boolean(m.ctx.getNode(old)?.metadata?.content), "node ảnh cũ còn");
});

// 12. Xem nhanh → 0 lời gọi AI
test("buildQuickViewSheet → 0 lời gọi AI, báo thiếu ảnh", async () => {
    const m = mk();
    imgNode(m, "q1"); attach(m, 0, "q1");
    const r = await buildQuickViewSheet({ ctx: m.ctx, cameras: cams(m) });
    assertEq(m.calls.length, 0);
    assertEq(r.missingLabels.join(","), "C2,C3,C4");
    assertEq(Boolean(m.ctx.getNode(r.nodeId)?.metadata?.isAiSetQuickView), true);
});

// 13. Prompt follow: thoại / im lặng
test("prompt follow: có thoại không NO_TALK; im lặng có NO_TALK", () => {
    const c = makeCams(2).map((x, i) => (i === 0 ? { ...x, dialogue: "Mời cô vào" } : x));
    const talk = compileFollowOneTakePrompt(c, "8");
    assert(talk.includes("Mời cô vào") && !talk.includes(NO_TALK_SUFFIX), "thoại");
    const silent = compileFollowOneTakePrompt(c, "8", { silent: true });
    assert(silent.includes(NO_TALK_SUFFIX) && !silent.includes("Mời cô vào"), "im lặng");
    const none = compileFollowOneTakePrompt(makeCams(2), "8");
    assert(none.includes(NO_TALK_SUFFIX), "không thoại → NO_TALK");
});

// 14. Muse >4 ảnh
test("planReferences: >4 ảnh → báo ảnh bị loại, dòng mô tả khớp số ảnh gửi", () => {
    const mkItem = (label: string, priority: number) => ({ label, dataUrl: `u-${label}`, priority, line: (n: number) => `Reference Image ${n} = ${label}` });
    const p = planReferences([mkItem("map", 4), mkItem("cone", 5), mkItem("canon", 2), mkItem("char", 3), mkItem("extra", 1)], 4);
    assertEq(p.refs.length, 4);
    assertEq(p.lines.length, 4);
    assertEq(p.dropped.length, 1);
    assert(p.dropped[0].includes("extra"));
    p.lines.forEach((l, i) => assert(l.startsWith(`Reference Image ${i + 1} `), "đánh số thật: " + l));
    assert(!p.lines.join(" ").includes("extra"));
});
test("Muse end-to-end: ≤4 ảnh gửi đi, prompt chỉ nhắc đúng số ảnh", async () => {
    const m = mk({}, 2);
    setCams(m, cams(m).map((c) => ({ ...c, name: "Bếp" })));
    imgNode(m, "canon");
    const canon = { uid: "ref1", zone: "Bếp", facingYaw: 45, visibleObjects: "tranh", sourceNodeId: "canon", sourceKind: "image" as const, contentId: "cc", version: 1, locked: true };
    const r = await gen(m, { provider: "muse", withCharacter: true, characterDataUrl: fakeDataUrl(500, 500, "CH"), canonicalRefs: [canon] });
    assert(r.cameraResults.every((x) => x.status === "ok"), JSON.stringify(r.cameraResults));
    for (const call of m.calls) {
        assert(call.refs <= 4, "refs=" + call.refs);
        const nums = [...call.prompt.matchAll(/Reference Image (\d+)/g)].map((x) => Number(x[1]));
        assertEq(Math.max(...nums), call.refs, "số ảnh nhắc = số ảnh gửi");
        assert(call.model?.startsWith("muse::"), "model muse");
    }
});

// 14b. Kênh ảnh trả lại chính ảnh tham chiếu (lỗi Flow 14/12: trả về ảnh "bản đồ có nón camera")
test("kênh ảnh trả lại ảnh tham chiếu → góc đó lỗi, không nhận làm ảnh góc máy", async () => {
    const m = mk({}, 2);
    const real = m.ctx.ai.generateImage;
    let k = 0;
    m.ctx.ai.generateImage = async (prompt: string, options: any = {}) => {
        const out = await real(prompt, options);
        return ++k === 1 ? { images: [options.references[1]] } : out; // lần đầu: trả lại ảnh nón camera
    };
    const r = await gen(m);
    const bad = r.cameraResults.filter((x: any) => x.status === "error");
    assertEq(bad.length, 1, JSON.stringify(r.cameraResults));
    assert(String(bad[0].error).includes("ảnh tham chiếu"), String(bad[0].error));
    assertEq(r.cameraResults.filter((x: any) => x.status === "ok").length, 1);
});

// 15. Provider/dự án khác không lẫn
test("đổi provider → khóa khác, phải sinh lại; không dùng ảnh Flow cho Muse", async () => {
    const m = mk({}, 2);
    await gen(m);
    const before = m.calls.length;
    const r = await gen(m, { provider: "muse" });
    assertEq(m.calls.length - before, 2, "provider khác → sinh lại");
    assertEq(r.metrics.reused, 0);
});
test("2 dự án/ctx khác nhau chạy cùng lúc cùng đầu vào → không gộp nhầm, ảnh vào đúng ctx", async () => {
    const a = mk({ delayMs: 80 }, 2);
    const b = createMockCtx({ delayMs: 80 });
    (b.ctx.node as any).id = "node-aiset-B";
    b.nodes.set("node-aiset-B", b.ctx.node);
    setCams(b, cams(a).map((c) => ({ ...c })));
    const [ra, rb] = await Promise.all([gen(a), gen(b)]);
    assertEq(a.calls.length, 2);
    assertEq(b.calls.length, 2, "ctx khác không dùng chung Promise");
    assertEq(ra.metrics.deduped + rb.metrics.deduped, 0);
    assertEq(a.imageNodes().length, 2);
    assertEq(b.imageNodes().length, 2);
    const aIds = new Set(a.imageNodes().map((n) => n.id));
    assert(b.imageNodes().every((n) => !aIds.has(n.id)));
});
test("cache bản đồ theo contentId: bản đồ khác tỉ lệ → tài nguyên khác", async () => {
    const wide = await getMapAssets(fakeDataUrl(1920, 1080, "W1"));
    const tall = await getMapAssets(fakeDataUrl(1080, 1920, "T1"));
    const wide2 = await getMapAssets(fakeDataUrl(1920, 1080, "W1"));
    assert(Math.abs(wide.aspect - 16 / 9) < 0.01 && Math.abs(tall.aspect - 9 / 16) < 0.01);
    assert(wide.contentId !== tall.contentId);
    assert(wide2 !== undefined);
    // thay bản đồ cùng ctx → khóa ảnh khác
    const m = mk({}, 1);
    const k1 = cameraInputKey(cameraKeyContext(m.ctx, { mapDataUrl: fakeDataUrl(1920, 1080, "M1"), preset: "interior", withCharacter: false }), cams(m)[0]);
    const k2 = cameraInputKey(cameraKeyContext(m.ctx, { mapDataUrl: fakeDataUrl(1920, 1080, "M2xx-long-different"), preset: "interior", withCharacter: false }), cams(m)[0]);
    assert(k1 !== k2, "đổi bản đồ → đổi khóa");
});

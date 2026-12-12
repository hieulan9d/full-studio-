// Khung kiểm tra: mock ctx đúng ngữ nghĩa host + API media còn tồn tại.
import { test, assert, assertEq } from "./harness";
import { createMockCtx } from "./mock-ctx";
import * as media from "@src/media";

test("mock ctx: add_node/update_node/connect_nodes/getDownstream", () => {
    const m = createMockCtx();
    m.ctx.applyOps([
        { type: "add_node", id: "n1", nodeType: "image", title: "a", position: { x: 1, y: 2 }, metadata: { content: "x" } },
        { type: "connect_nodes", fromNodeId: m.ctx.node.id, toNodeId: "n1" },
        { type: "update_node", id: "n1", patch: { title: "b" }, metadata: { status: "success" } },
    ]);
    const n = m.ctx.getNode("n1");
    assertEq(n.title, "b");
    assertEq(n.metadata.content, "x");
    assertEq(n.metadata.status, "success");
    assertEq(m.ctx.getDownstream().length, 1);
    assertEq(m.firstImageAt(), m.opLog[0].atMs);
});

test("mock provider: đếm lời gọi, độ trễ, lỗi theo prompt", async () => {
    const m = createMockCtx({ delayMs: 20, failWhen: (p) => p.includes("BOOM") });
    const ok = await m.ctx.ai.generateImage("hi", { references: ["a", "b"] });
    assertEq(ok.images.length, 1);
    let err = "";
    try { await m.ctx.ai.generateImage("BOOM"); } catch (e: any) { err = e.message; }
    assert(err.length > 0, "phải ném lỗi");
    assertEq(m.calls.length, 2);
    assertEq(m.calls[0].refs, 2);
    assert((m.calls[0].endMs ?? 0) - m.calls[0].startMs >= 15, "độ trễ");
});

test("media: có generateParallelCameraViews", () => {
    assertEq(typeof (media as any).generateParallelCameraViews, "function");
});

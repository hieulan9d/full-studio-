// ctx giả cho CanvasNodeContext. Mô phỏng ngữ nghĩa applyAgentOps của host (add_node / update_node / connect_nodes /
// run_generation) và provider ảnh giả có độ trễ + lỗi cấu hình được. KHÔNG gọi mạng/provider thật.
import { fakeDataUrl } from "./stubs/dom";

export type GenCall = {
    n: number;
    prompt: string;
    refs: number;
    model?: string;
    startMs: number;
    endMs?: number;
    ok?: boolean;
};

export type MockOptions = {
    /** Độ trễ provider giả (ms) — mặc định 300, cố định. Có thể trả số khác theo prompt/số thứ tự. */
    delayMs?: number | ((prompt: string, n: number) => number);
    /** Trả chuỗi (thông báo lỗi) hoặc true để ném lỗi cho lời gọi này. */
    failWhen?: (prompt: string, n: number) => boolean | string;
    /** Kích thước ảnh giả sinh ra */
    outSize?: { w: number; h: number };
    nodePosition?: { x: number; y: number };
    initialMetadata?: Record<string, unknown>;
};

export type OpRecord = { atMs: number; op: any; hasImage: boolean };

export function createMockCtx(opts: MockOptions = {}) {
    const t0 = Date.now();
    const now = () => Date.now() - t0;
    const nodes = new Map<string, any>();
    const connections: { id: string; fromNodeId: string; toNodeId: string }[] = [];
    const calls: GenCall[] = [];
    const opLog: OpRecord[] = [];
    const events: Record<string, Function[]> = {};
    let genCounter = 0;
    let genInFlight = 0;
    let maxInFlight = 0;

    const self: any = {
        id: "node-aiset",
        type: "ai-set:studio",
        title: "Phim trường AI",
        position: opts.nodePosition ?? { x: 0, y: 0 },
        width: 360,
        height: 310,
        metadata: { ...(opts.initialMetadata ?? {}) },
    };
    nodes.set(self.id, self);

    const ctx: any = {
        node: self,
        theme: "dark",
        scale: 1,
        isSelected: false,
        updateMetadata: (patch: Record<string, unknown>) => {
            self.metadata = { ...self.metadata, ...patch };
            nodes.set(self.id, self);
        },
        updateNode: (patch: Record<string, unknown>) => Object.assign(self, patch),
        getNode: (id: string) => nodes.get(id) ?? null,
        getNodes: () => [...nodes.values()],
        getConnections: () => connections,
        getUpstream: () => connections.filter((c) => c.toNodeId === self.id).map((c) => nodes.get(c.fromNodeId)).filter(Boolean),
        getDownstream: () => connections.filter((c) => c.fromNodeId === self.id).map((c) => nodes.get(c.toNodeId)).filter(Boolean),
        applyOps: (ops: any[]) => {
            for (const op of ops) {
                const hasImage = Boolean(op?.metadata?.content);
                opLog.push({ atMs: now(), op, hasImage });
                if (op.type === "add_node") {
                    nodes.set(op.id, {
                        id: op.id,
                        type: op.nodeType,
                        title: op.title ?? "",
                        position: op.position ?? { x: 0, y: 0 },
                        width: op.width ?? 200,
                        height: op.height ?? 200,
                        metadata: { ...(op.metadata ?? {}) },
                    });
                } else if (op.type === "update_node") {
                    const n = nodes.get(op.id);
                    if (n) {
                        Object.assign(n, op.patch ?? {});
                        n.metadata = { ...n.metadata, ...(op.metadata ?? {}) };
                    }
                } else if (op.type === "connect_nodes") {
                    connections.push({ id: `conn-${connections.length}`, fromNodeId: op.fromNodeId, toNodeId: op.toNodeId });
                } else if (op.type === "delete_nodes") {
                    for (const id of op.ids ?? []) nodes.delete(id);
                } else if (op.type === "run_generation") {
                    // host thật sẽ gọi model — mock chỉ ghi lại (xem opLog)
                }
            }
        },
        emit: (e: string, p?: unknown) => (events[e] ?? []).forEach((h) => h(p)),
        on: (e: string, h: Function) => {
            (events[e] ??= []).push(h);
            return () => (events[e] = (events[e] ?? []).filter((x) => x !== h));
        },
        openPanel: () => {},
        closePanel: () => {},
        storage: { get: async () => undefined, set: async () => {}, remove: async () => {} },
        ai: {
            generateImage: async (prompt: string, options: any = {}) => {
                const n = ++genCounter;
                const call: GenCall = { n, prompt, refs: (options.references ?? []).length, model: options.model, startMs: now() };
                calls.push(call);
                genInFlight++;
                maxInFlight = Math.max(maxInFlight, genInFlight);
                const d = typeof opts.delayMs === "function" ? opts.delayMs(prompt, n) : (opts.delayMs ?? 300);
                await new Promise((r) => setTimeout(r, d));
                genInFlight--;
                call.endMs = now();
                const f = opts.failWhen?.(prompt, n);
                if (f) {
                    call.ok = false;
                    throw new Error(typeof f === "string" ? f : "PROVIDER_ERROR_GIA_LAP");
                }
                call.ok = true;
                const s = opts.outSize ?? { w: 1024, h: 576 };
                return { images: [fakeDataUrl(s.w, s.h, `GEN${n}`)] };
            },
            generateVideo: async () => {
                throw new Error("STUB: generateVideo không mô phỏng trong đợt 1");
            },
            generateText: async () => ({ text: "" }),
            listModels: () => [{ value: "mock-model", label: "mock-model" }],
            defaultModel: () => "mock-model",
        },
    };

    return {
        ctx,
        nodes,
        connections,
        calls,
        opLog,
        now,
        stats: () => ({ calls: calls.length, maxInFlight }),
        /** Thời điểm (ms từ lúc tạo mock) của op mang ảnh đầu tiên có chỉ số >= sinceOpIdx (mặc định 0); null nếu chưa có. */
        firstImageAt: (sinceOpIdx = 0) => opLog.slice(sinceOpIdx).find((o) => o.hasImage)?.atMs ?? null,
        imageNodes: () => [...nodes.values()].filter((n) => n.type === "image"),
    };
}
export type MockCtx = ReturnType<typeof createMockCtx>;

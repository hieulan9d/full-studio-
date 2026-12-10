import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Select, Tag, Tooltip } from "antd";
import { Bot, Layers, Plus, Send, Settings, Sparkles, Square, Wrench } from "lucide-react";
import { nanoid } from "nanoid";

import { canvasThemes } from "@/lib/canvas-theme";
import type { CanvasAgentOp, CanvasAgentSnapshot } from "@/lib/canvas/canvas-agent-ops";
import { useAgentStore } from "@/stores/use-agent-store";
import { recordApiCall } from "@/stores/use-api-stats-store";
import { buildApiUrl, decodeChannelModel, encodeChannelModel, modelOptionName, resolveModelChannel, useConfigStore, type AiConfig, type ModelChannel } from "@/stores/use-config-store";
import { useThemeStore } from "@/stores/use-theme-store";
import { CanvasNodeType } from "@/types/canvas";

type ToolCallSummary = {
    name: string;
    ok: boolean;
    summary: string;
};

type ChannelChatMessage = {
    id: string;
    role: "user" | "assistant" | "error";
    content: string;
    at: number;
    tools?: ToolCallSummary[];
};

type OpenAIMessage =
    | { role: "system" | "user"; content: string }
    | { role: "assistant"; content: string | null; tool_calls?: OpenAIToolCall[] }
    | { role: "tool"; tool_call_id: string; content: string };

type OpenAIToolCall = {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
};

type OpenAIChatResponse = {
    choices?: Array<{
        message?: {
            role?: string;
            content?: string | null;
            tool_calls?: OpenAIToolCall[];
        };
    }>;
    error?: { message?: string };
};

const MAX_TOOL_ROUNDS = 6;
const CHAT_STORAGE_PREFIX = "infinite-canvas:channel-chat:";
const MAX_PERSISTED_MESSAGES = 60;

const SYSTEM_PROMPT = `Bạn là Trợ lý Kênh AI tích hợp trực tiếp trong Infinite Canvas.
Hãy trả lời người dùng bằng tiếng Việt ngắn gọn, rõ ràng và chủ động sử dụng các công cụ (tools) để đọc và thao tác trực tiếp trên Canvas khi cần.
Quy tắc quan trọng:
- Trước khi chỉnh sửa hoặc kết nối node có sẵn, gọi get_canvas_state hoặc get_nodes để lấy đúng ID và vị trí.
- Khi tạo nhiều node, xếp gọn theo lưới (cách nhau ~420px ngang, ~340px dọc) để tránh chồng lên nhau.
- Với plugin Canvas, dùng create_diagram_node cho 6 loại: "svg:vector" (sơ đồ SVG), "html:render" (thẻ HTML/infographic), "markdown:doc" (tài liệu/phân cảnh Markdown), "sticky-note:note" (ghi chú dán màu, hỗ trợ pluginColor), "director-desk:studio" (bàn đạo diễn 3D), "panorama:viewer" (xem ảnh toàn cảnh 360°). Ngoài ra hệ thống còn có plugin "export:folder" để xuất file theo nhóm chọn.
- Khi tạo ảnh/video/âm thanh, dùng generate_image, generate_video, generate_audio; có thể truyền referenceNodeIds để nối ảnh tham chiếu (với 3D, chỉ truyền ID ảnh góc máy, không truyền video .webm).
- Sau khi hoàn thành thao tác công cụ, tóm tắt ngắn gọn kết quả cho người dùng.`;

const TOOL_DEFINITIONS = [
    {
        type: "function",
        function: {
            name: "get_canvas_state",
            description: "Đọc tóm tắt trạng thái dự án Canvas hiện tại: projectId, tiêu đề, danh sách node rút gọn, kết nối và các node đang được chọn.",
            parameters: { type: "object", properties: {}, additionalProperties: false },
        },
    },
    {
        type: "function",
        function: {
            name: "get_nodes",
            description: "Đọc chi tiết nội dung và metadata của các node theo danh sách ID (nếu bỏ trống sẽ trả về các node đang chọn).",
            parameters: {
                type: "object",
                properties: {
                    ids: { type: "array", items: { type: "string" }, description: "Danh sách node ID cần đọc." },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "create_text_nodes",
            description: "Tạo một hoặc nhiều node văn bản (text) trên Canvas.",
            parameters: {
                type: "object",
                required: ["nodes"],
                properties: {
                    nodes: {
                        type: "array",
                        items: {
                            type: "object",
                            required: ["content"],
                            properties: {
                                id: { type: "string" },
                                title: { type: "string" },
                                content: { type: "string" },
                                x: { type: "number" },
                                y: { type: "number" },
                                width: { type: "number" },
                                height: { type: "number" },
                            },
                        },
                    },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "create_diagram_node",
            description: "Tạo node plugin trên Canvas: svg:vector (SVG), html:render (HTML/CSS/JS), markdown:doc (Markdown), sticky-note:note (ghi chú dán màu), director-desk:studio (bàn đạo diễn 3D), hoặc panorama:viewer (xem ảnh toàn cảnh 360°).",
            parameters: {
                type: "object",
                required: ["nodeType"],
                properties: {
                    id: { type: "string" },
                    nodeType: {
                        type: "string",
                        enum: ["svg:vector", "html:render", "markdown:doc", "sticky-note:note", "director-desk:studio", "panorama:viewer"],
                    },
                    title: { type: "string" },
                    content: { type: "string", description: "Mã SVG, mã HTML, nội dung Markdown hoặc chữ trên ghi chú (tùy chọn với director-desk:studio và panorama:viewer)." },
                    pluginColor: { type: "string", description: "Mã màu nền tùy chọn cho sticky-note:note (ví dụ: #fde68a, #fca5a5, #fdba74, #a7f3d0, #bfdbfe, #ddd6fe)." },
                    x: { type: "number" },
                    y: { type: "number" },
                    width: { type: "number" },
                    height: { type: "number" },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "generate_image",
            description: "Tạo node Ảnh mới và kích hoạt sinh ảnh ngay trên Canvas.",
            parameters: {
                type: "object",
                required: ["prompt"],
                properties: {
                    prompt: { type: "string" },
                    title: { type: "string" },
                    model: { type: "string" },
                    size: { type: "string", description: "Ví dụ 16:9, 9:16, 1:1 hoặc kích thước pixel cho Muse." },
                    quality: { type: "string" },
                    referenceNodeIds: { type: "array", items: { type: "string" } },
                    x: { type: "number" },
                    y: { type: "number" },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "generate_video",
            description: "Tạo node Video mới và kích hoạt sinh video ngay trên Canvas.",
            parameters: {
                type: "object",
                required: ["prompt"],
                properties: {
                    prompt: { type: "string" },
                    title: { type: "string" },
                    model: { type: "string" },
                    seconds: { type: "string" },
                    size: { type: "string" },
                    referenceNodeIds: { type: "array", items: { type: "string" } },
                    x: { type: "number" },
                    y: { type: "number" },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "generate_audio",
            description: "Tạo node Âm thanh (TTS) mới và kích hoạt sinh giọng đọc ngay trên Canvas.",
            parameters: {
                type: "object",
                required: ["prompt"],
                properties: {
                    prompt: { type: "string", description: "Lời thoại cần đọc." },
                    title: { type: "string" },
                    model: { type: "string" },
                    voice: { type: "string" },
                    format: { type: "string" },
                    x: { type: "number" },
                    y: { type: "number" },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "update_nodes",
            description: "Cập nhật tiêu đề, vị trí, kích thước hoặc metadata (như content, prompt) cho các node đã có.",
            parameters: {
                type: "object",
                required: ["updates"],
                properties: {
                    updates: {
                        type: "array",
                        items: {
                            type: "object",
                            required: ["id"],
                            properties: {
                                id: { type: "string" },
                                title: { type: "string" },
                                x: { type: "number" },
                                y: { type: "number" },
                                width: { type: "number" },
                                height: { type: "number" },
                                content: { type: "string" },
                                prompt: { type: "string" },
                                metadata: { type: "object" },
                            },
                        },
                    },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "delete_nodes",
            description: "Xóa một hoặc nhiều node khỏi Canvas theo danh sách ID.",
            parameters: {
                type: "object",
                required: ["ids"],
                properties: {
                    ids: { type: "array", items: { type: "string" } },
                },
            },
        },
    },
    {
        type: "function",
        function: {
            name: "connect_nodes",
            description: "Nối các cặp node trên Canvas (từ fromNodeId đến toNodeId).",
            parameters: {
                type: "object",
                required: ["connections"],
                properties: {
                    connections: {
                        type: "array",
                        items: {
                            type: "object",
                            required: ["fromNodeId", "toNodeId"],
                            properties: {
                                fromNodeId: { type: "string" },
                                toNodeId: { type: "string" },
                            },
                        },
                    },
                },
            },
        },
    },
] as const;

type ResolvedChatModel = {
    optionValue: string;
    label: string;
    channel: ModelChannel;
    modelName: string;
};

const MEDIA_DRIVER_CHANNEL_IDS = new Set(["flow", "gemini-web", "muse", "voicestudio", "9router"]);
const MEDIA_DRIVER_PORTS = [":9333", ":9334", ":18610", ":3900"];

function isMediaDriverChannel(ch: ModelChannel): boolean {
    if (MEDIA_DRIVER_CHANNEL_IDS.has(ch.id)) return true;
    const base = ch.baseUrl.trim().toLowerCase();
    return MEDIA_DRIVER_PORTS.some((port) => base.includes(port));
}

function resolveAvailableChatModels(config: AiConfig): ResolvedChatModel[] {
    const openAiReady = config.channels.filter((ch) => ch.apiFormat === "openai" && ch.baseUrl.trim() && ch.apiKey.trim());
    const list: ResolvedChatModel[] = [];

    for (const ch of openAiReady) {
        const textModels = ch.models.filter((m) => m.capability === "text");
        for (const m of textModels) {
            list.push({
                optionValue: encodeChannelModel(ch.id, m.name),
                label: `${m.name} (${ch.name})`,
                channel: ch,
                modelName: m.name,
            });
        }
    }
    if (!list.length) {
        for (const ch of openAiReady) {
            if (isMediaDriverChannel(ch) || ch.models.length > 0) continue;
            const fallbackModel = "gpt-4o-mini";
            list.push({
                optionValue: encodeChannelModel(ch.id, fallbackModel),
                label: `${fallbackModel} (${ch.name})`,
                channel: ch,
                modelName: fallbackModel,
            });
        }
    }
    return list;
}

function pickDefaultChatModel(config: AiConfig, options: ResolvedChatModel[]): ResolvedChatModel | null {
    if (!options.length) return null;
    if (config.textModel) {
        const exact = options.find((opt) => opt.optionValue === config.textModel);
        if (exact) return exact;
        const decoded = decodeChannelModel(config.textModel);
        const byChannel = resolveModelChannel(config, config.textModel);
        if (byChannel.apiFormat === "openai" && byChannel.baseUrl.trim() && byChannel.apiKey.trim()) {
            const name = decoded?.model || modelOptionName(config.textModel);
            return { optionValue: encodeChannelModel(byChannel.id, name), label: `${name} (${byChannel.name})`, channel: byChannel, modelName: name };
        }
    }
    return options[0];
}

function stripLargeFields(value: unknown, depth = 0): unknown {
    if (depth > 4) return value;
    if (typeof value === "string") {
        if (value.startsWith("data:")) return `[data-url omitted]`;
        return value.length > 2000 ? `${value.slice(0, 2000)}…` : value;
    }
    if (Array.isArray(value)) return value.slice(0, 24).map((item) => stripLargeFields(item, depth + 1));
    if (value && typeof value === "object") {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            if (typeof v === "string" && v.startsWith("data:")) continue;
            out[k] = stripLargeFields(v, depth + 1);
        }
        return out;
    }
    return value;
}

function nextAutoPosition(snapshot: CanvasAgentSnapshot, index = 0) {
    if (!snapshot.nodes.length) return { x: index * 420, y: 0 };
    const maxX = Math.max(...snapshot.nodes.map((n) => n.position.x + n.width));
    const minY = Math.min(...snapshot.nodes.map((n) => n.position.y));
    return { x: Math.round(maxX + 96 + (index % 3) * 420), y: Math.round(minY + Math.floor(index / 3) * 340) };
}

function executeCanvasTool(name: string, rawArgs: string): { ok: boolean; data: unknown; summary: string } {
    const ctx = useAgentStore.getState().canvasContext;
    if (!ctx) return { ok: false, data: { error: "Hãy mở một dự án Canvas trước." }, summary: "Chưa mở Canvas" };

    let args: Record<string, unknown> = {};
    try {
        args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {};
    } catch {
        return { ok: false, data: { error: "Tham số JSON không hợp lệ." }, summary: "Lỗi JSON" };
    }

    const snap = ctx.snapshot;
    if (name === "get_canvas_state") {
        const nodes = snap.nodes.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            position: n.position,
            width: n.width,
            height: n.height,
            status: n.metadata?.status || "idle",
            preview: typeof n.metadata?.content === "string" && !n.metadata.content.startsWith("data:") ? n.metadata.content.slice(0, 160) : n.metadata?.prompt?.slice(0, 160) || "",
        }));
        return {
            ok: true,
            data: { projectId: snap.projectId, title: snap.title, nodeCount: snap.nodes.length, selectedNodeIds: snap.selectedNodeIds, nodes, connections: snap.connections },
            summary: `Đọc ${snap.nodes.length} node`,
        };
    }

    if (name === "get_nodes") {
        const requestedIds = Array.isArray(args.ids) && args.ids.length ? args.ids.map(String) : snap.selectedNodeIds;
        const idSet = new Set(requestedIds);
        const found = snap.nodes.filter((n) => idSet.has(n.id)).map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            position: n.position,
            width: n.width,
            height: n.height,
            metadata: stripLargeFields(n.metadata),
        }));
        return { ok: true, data: { nodes: found }, summary: `Đọc ${found.length} node` };
    }

    if (name === "create_text_nodes") {
        const items = Array.isArray(args.nodes) ? (args.nodes as Array<Record<string, unknown>>) : [];
        if (!items.length) return { ok: false, data: { error: "Thiếu danh sách nodes." }, summary: "Thiếu nodes" };
        const createdIds: string[] = [];
        const ops: CanvasAgentOp[] = items.map((item, idx) => {
            const id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `text-${nanoid(8)}`;
            createdIds.push(id);
            const fallbackPos = nextAutoPosition(snap, idx);
            return {
                type: "add_node",
                id,
                nodeType: CanvasNodeType.Text,
                title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : "Văn bản",
                position: { x: typeof item.x === "number" ? item.x : fallbackPos.x, y: typeof item.y === "number" ? item.y : fallbackPos.y },
                ...(typeof item.width === "number" ? { width: item.width } : {}),
                ...(typeof item.height === "number" ? { height: item.height } : {}),
                metadata: { content: String(item.content ?? ""), status: "idle", fontSize: 14 },
            };
        });
        ctx.applyOps(ops);
        return { ok: true, data: { createdNodeIds: createdIds }, summary: `Tạo ${createdIds.length} node chữ` };
    }

    if (name === "create_diagram_node") {
        const pluginDefaults: Record<string, { title: string; width: number; height: number }> = {
            "svg:vector": { title: "SVG Vector", width: 520, height: 360 },
            "html:render": { title: "HTML Render", width: 560, height: 400 },
            "markdown:doc": { title: "Tài liệu Markdown", width: 480, height: 420 },
            "sticky-note:note": { title: "Ghi chú dán", width: 240, height: 200 },
            "director-desk:studio": { title: "Bàn Đạo Diễn 3D", width: 350, height: 290 },
            "panorama:viewer": { title: "Ảnh toàn cảnh 360°", width: 480, height: 300 },
        };
        const nodeType = String(args.nodeType || "markdown:doc");
        const defaults = pluginDefaults[nodeType];
        if (!defaults) {
            return { ok: false, data: { error: `nodeType không hợp lệ: ${nodeType}` }, summary: "Sai loại node" };
        }
        const id = typeof args.id === "string" && args.id.trim() ? args.id.trim() : `${nodeType.split(":")[0]}-${nanoid(8)}`;
        const fallbackPos = nextAutoPosition(snap, 0);
        const metadata: Record<string, unknown> = { status: "idle" };
        if (typeof args.content === "string") {
            metadata.content = args.content;
        } else if (nodeType !== "director-desk:studio" && nodeType !== "panorama:viewer") {
            metadata.content = "";
        }
        if (nodeType === "sticky-note:note" && typeof args.pluginColor === "string" && args.pluginColor.trim()) {
            metadata.pluginColor = args.pluginColor.trim();
        }
        ctx.applyOps([
            {
                type: "add_node",
                id,
                nodeType,
                title: typeof args.title === "string" && args.title.trim() ? args.title.trim() : defaults.title,
                position: { x: typeof args.x === "number" ? args.x : fallbackPos.x, y: typeof args.y === "number" ? args.y : fallbackPos.y },
                width: typeof args.width === "number" ? args.width : defaults.width,
                height: typeof args.height === "number" ? args.height : defaults.height,
                metadata,
            },
        ]);
        return { ok: true, data: { createdNodeId: id, nodeType }, summary: `Tạo ${nodeType}` };
    }

    if (name === "generate_image" || name === "generate_video" || name === "generate_audio") {
        const prompt = String(args.prompt ?? "").trim();
        if (!prompt) return { ok: false, data: { error: "Thiếu prompt." }, summary: "Thiếu prompt" };
        const mode = name === "generate_image" ? "image" : name === "generate_video" ? "video" : "audio";
        const nodeType = mode === "image" ? CanvasNodeType.Image : mode === "video" ? CanvasNodeType.Video : CanvasNodeType.Audio;
        const id = `${mode}-${nanoid(8)}`;
        const fallbackPos = nextAutoPosition(snap, 0);
        const metadata: Record<string, unknown> = { prompt, status: "idle" };
        if (typeof args.model === "string" && args.model.trim()) metadata.model = args.model.trim();
        if (typeof args.size === "string" && args.size.trim()) metadata.size = args.size.trim();
        if (typeof args.quality === "string" && args.quality.trim()) metadata.quality = args.quality.trim();
        if (typeof args.seconds === "string" && args.seconds.trim()) metadata.seconds = args.seconds.trim();
        if (typeof args.voice === "string" && args.voice.trim()) metadata.audioVoice = args.voice.trim();
        if (typeof args.format === "string" && args.format.trim()) metadata.audioFormat = args.format.trim();

        const ops: CanvasAgentOp[] = [
            {
                type: "add_node",
                id,
                nodeType,
                title: typeof args.title === "string" && args.title.trim() ? args.title.trim() : prompt.slice(0, 32),
                position: { x: typeof args.x === "number" ? args.x : fallbackPos.x, y: typeof args.y === "number" ? args.y : fallbackPos.y },
                metadata,
            },
        ];
        const refs = Array.isArray(args.referenceNodeIds) ? args.referenceNodeIds.map(String) : [];
        for (const refId of refs) {
            if (snap.nodes.some((n) => n.id === refId)) {
                ops.push({ type: "connect_nodes", fromNodeId: refId, toNodeId: id });
            }
        }
        ops.push({ type: "run_generation", nodeId: id, mode, prompt });
        ctx.applyOps(ops);
        return { ok: true, data: { nodeId: id, mode, submitted: true }, summary: `Gửi tạo ${mode}` };
    }

    if (name === "update_nodes") {
        const updates = Array.isArray(args.updates) ? (args.updates as Array<Record<string, unknown>>) : [];
        const ops: CanvasAgentOp[] = [];
        for (const item of updates) {
            const id = typeof item.id === "string" ? item.id.trim() : "";
            if (!id) continue;
            const patch: Record<string, unknown> = {};
            if (typeof item.title === "string") patch.title = item.title;
            if (typeof item.x === "number" || typeof item.y === "number") {
                const existing = snap.nodes.find((n) => n.id === id);
                patch.position = {
                    x: typeof item.x === "number" ? item.x : existing?.position.x ?? 0,
                    y: typeof item.y === "number" ? item.y : existing?.position.y ?? 0,
                };
            }
            if (typeof item.width === "number") patch.width = item.width;
            if (typeof item.height === "number") patch.height = item.height;
            const metadata: Record<string, unknown> = { ...(typeof item.metadata === "object" && item.metadata ? (item.metadata as Record<string, unknown>) : {}) };
            if (typeof item.content === "string") metadata.content = item.content;
            if (typeof item.prompt === "string") metadata.prompt = item.prompt;
            ops.push({ type: "update_node", id, patch, ...(Object.keys(metadata).length ? { metadata } : {}) });
        }
        if (!ops.length) return { ok: false, data: { error: "Không có cập nhật hợp lệ." }, summary: "Không có cập nhật" };
        ctx.applyOps(ops);
        return { ok: true, data: { updatedCount: ops.length }, summary: `Cập nhật ${ops.length} node` };
    }

    if (name === "delete_nodes") {
        const ids = Array.isArray(args.ids) ? args.ids.map(String).filter(Boolean) : [];
        if (!ids.length) return { ok: false, data: { error: "Thiếu danh sách ids." }, summary: "Thiếu ids" };
        ctx.applyOps([{ type: "delete_node", ids }]);
        return { ok: true, data: { deletedNodeIds: ids }, summary: `Xóa ${ids.length} node` };
    }

    if (name === "connect_nodes") {
        const connections = Array.isArray(args.connections) ? (args.connections as Array<Record<string, unknown>>) : [];
        const ops: CanvasAgentOp[] = connections
            .filter((c) => typeof c.fromNodeId === "string" && typeof c.toNodeId === "string")
            .map((c) => ({ type: "connect_nodes", fromNodeId: String(c.fromNodeId), toNodeId: String(c.toNodeId) }));
        if (!ops.length) return { ok: false, data: { error: "Thiếu danh sách kết nối hợp lệ." }, summary: "Thiếu kết nối" };
        ctx.applyOps(ops);
        return { ok: true, data: { connectedCount: ops.length }, summary: `Nối ${ops.length} liên kết` };
    }

    return { ok: false, data: { error: `Công cụ không tồn tại: ${name}` }, summary: "Công cụ lạ" };
}

function loadProjectMessages(projectId: string): ChannelChatMessage[] {
    if (!projectId) return [];
    try {
        const raw = localStorage.getItem(`${CHAT_STORAGE_PREFIX}${projectId}`);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as ChannelChatMessage[]) : [];
    } catch {
        return [];
    }
}

function saveProjectMessages(projectId: string, messages: ChannelChatMessage[]) {
    if (!projectId) return;
    try {
        localStorage.setItem(`${CHAT_STORAGE_PREFIX}${projectId}`, JSON.stringify(messages.slice(-MAX_PERSISTED_MESSAGES)));
    } catch {
        // Ignore storage quota issues.
    }
}

export function CanvasChannelAgentPanel({ onSwitchToCodex }: { onSwitchToCodex?: () => void }) {
    const colorTheme = useThemeStore((state) => state.theme);
    const theme = canvasThemes[colorTheme];
    const config = useConfigStore((state) => state.config);
    const openConfigDialog = useConfigStore((state) => state.openConfigDialog);

    const modelOptions = useMemo(() => resolveAvailableChatModels(config), [config]);
    const defaultModel = useMemo(() => pickDefaultChatModel(config, modelOptions), [config, modelOptions]);
    const [selectedModelKey, setSelectedModelKey] = useState<string>("");

    const activeModel = useMemo(() => {
        if (selectedModelKey) {
            const matched = modelOptions.find((m) => m.optionValue === selectedModelKey);
            if (matched) return matched;
        }
        return defaultModel;
    }, [selectedModelKey, modelOptions, defaultModel]);

    const [projectId, setProjectId] = useState<string>(() => useAgentStore.getState().canvasContext?.snapshot.projectId || "");
    const [selectedChips, setSelectedChips] = useState<Array<{ id: string; title: string; type: string }>>([]);
    const [messages, setMessages] = useState<ChannelChatMessage[]>(() => loadProjectMessages(useAgentStore.getState().canvasContext?.snapshot.projectId || ""));
    const [input, setInput] = useState("");
    const [running, setRunning] = useState(false);
    const [roundLabel, setRoundLabel] = useState("");

    const abortRef = useRef<AbortController | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    // Sync projectId and selected nodes cleanly without subscribing to drag-frame canvasContext updates.
    useEffect(() => {
        const sync = () => {
            const snap = useAgentStore.getState().canvasContext?.snapshot;
            const nextPid = snap?.projectId || "";
            setProjectId((prev) => (prev === nextPid ? prev : nextPid));
            if (snap) {
                const selectedSet = new Set(snap.selectedNodeIds);
                const chips = snap.nodes
                    .filter((n) => selectedSet.has(n.id))
                    .slice(0, 8)
                    .map((n) => ({ id: n.id, title: n.title || n.type, type: n.type }));
                setSelectedChips((prev) => {
                    if (prev.length === chips.length && prev.every((item, i) => item.id === chips[i].id && item.title === chips[i].title)) return prev;
                    return chips;
                });
            } else {
                setSelectedChips((prev) => (prev.length ? [] : prev));
            }
        };
        sync();
        const timer = window.setInterval(sync, 500);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        setMessages(loadProjectMessages(projectId));
    }, [projectId]);

    useEffect(() => {
        saveProjectMessages(projectId, messages);
    }, [projectId, messages]);

    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages, running]);

    const handleNewChat = useCallback(() => {
        abortRef.current?.abort();
        setRunning(false);
        setRoundLabel("");
        setMessages([]);
        if (projectId) {
            try {
                localStorage.removeItem(`${CHAT_STORAGE_PREFIX}${projectId}`);
            } catch {
                // ignore
            }
        }
    }, [projectId]);

    const handleStop = useCallback(() => {
        abortRef.current?.abort();
    }, []);

    const handleSend = useCallback(async () => {
        const promptText = input.trim();
        if (!promptText || running) return;
        if (!activeModel) {
            openConfigDialog(false, "channels");
            return;
        }

        const userMsg: ChannelChatMessage = { id: nanoid(8), role: "user", content: promptText, at: Date.now() };
        const nextHistory = [...messages, userMsg];
        setMessages(nextHistory);
        setInput("");
        setRunning(true);
        setRoundLabel("Đang suy nghĩ…");

        const controller = new AbortController();
        abortRef.current = controller;

        const snap = useAgentStore.getState().canvasContext?.snapshot;
        const contextHint = snap
            ? `\n[Ngữ cảnh Canvas] Dự án: "${snap.title}" (ID: ${snap.projectId}), tổng ${snap.nodes.length} node.${selectedChips.length ? ` Đang chọn: ${selectedChips.map((c) => `${c.title} (${c.type}, id=${c.id})`).join(", ")}.` : ""}`
            : "";

        const conversation: OpenAIMessage[] = [
            { role: "system", content: SYSTEM_PROMPT },
            ...nextHistory
                .filter((m) => m.role === "user" || m.role === "assistant")
                .slice(-16)
                .map((m, idx, arr) => ({
                    role: m.role as "user" | "assistant",
                    content: idx === arr.length - 1 && m.role === "user" ? `${m.content}${contextHint}` : m.content,
                })),
        ];

        const executedTools: ToolCallSummary[] = [];
        const endpoint = buildApiUrl(activeModel.channel.baseUrl, "/chat/completions");

        try {
            let finalAnswer = "";
            for (let round = 1; round <= MAX_TOOL_ROUNDS; round += 1) {
                if (controller.signal.aborted) break;
                setRoundLabel(round === 1 ? "Đang gọi AI…" : `Vòng công cụ ${round}/${MAX_TOOL_ROUNDS}…`);
                const startedAt = Date.now();
                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${activeModel.channel.apiKey}`,
                    },
                    body: JSON.stringify({
                        model: activeModel.modelName,
                        messages: conversation,
                        tools: TOOL_DEFINITIONS,
                        tool_choice: "auto",
                    }),
                    signal: controller.signal,
                });

                const payload = (await response.json().catch(() => null)) as OpenAIChatResponse | null;
                if (!response.ok || payload?.error?.message) {
                    const errMsg = payload?.error?.message || `HTTP ${response.status}`;
                    recordApiCall({ kind: "text", channel: activeModel.channel.name, model: activeModel.modelName, durationMs: Date.now() - startedAt, ok: false, error: errMsg });
                    throw new Error(errMsg);
                }
                recordApiCall({ kind: "text", channel: activeModel.channel.name, model: activeModel.modelName, durationMs: Date.now() - startedAt, ok: true });

                const assistantMessage = payload?.choices?.[0]?.message;
                const toolCalls = assistantMessage?.tool_calls || [];
                const textContent = (assistantMessage?.content || "").trim();

                if (!toolCalls.length) {
                    finalAnswer = textContent || (executedTools.length ? "Đã hoàn tất các thao tác trên Canvas." : "Không nhận được phản hồi từ mô hình.");
                    break;
                }

                conversation.push({
                    role: "assistant",
                    content: assistantMessage?.content ?? null,
                    tool_calls: toolCalls,
                });

                for (const call of toolCalls) {
                    const outcome = executeCanvasTool(call.function.name, call.function.arguments);
                    executedTools.push({ name: call.function.name, ok: outcome.ok, summary: outcome.summary });
                    conversation.push({
                        role: "tool",
                        tool_call_id: call.id,
                        content: JSON.stringify(outcome.data),
                    });
                }

                if (round === MAX_TOOL_ROUNDS) {
                    finalAnswer = textContent || "Đã hoàn tất tối đa 6 vòng thao tác công cụ trên Canvas.";
                }
            }

            if (!controller.signal.aborted && (finalAnswer || executedTools.length)) {
                setMessages((prev) => [
                    ...prev,
                    {
                        id: nanoid(8),
                        role: "assistant",
                        content: finalAnswer,
                        at: Date.now(),
                        ...(executedTools.length ? { tools: executedTools } : {}),
                    },
                ]);
            }
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) {
                const message = error instanceof Error ? error.message : String(error);
                setMessages((prev) => [...prev, { id: nanoid(8), role: "error", content: `Lỗi gọi kênh AI: ${message}`, at: Date.now(), ...(executedTools.length ? { tools: executedTools } : {}) }]);
            }
        } finally {
            abortRef.current = null;
            setRunning(false);
            setRoundLabel("");
        }
    }, [activeModel, input, messages, openConfigDialog, running, selectedChips]);

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-2 border-b px-3 py-2" style={{ borderColor: theme.node.stroke }}>
                <div className="min-w-0 flex-1">
                    {modelOptions.length ? (
                        <Select
                            size="small"
                            className="w-full"
                            value={activeModel?.optionValue}
                            onChange={setSelectedModelKey}
                            options={modelOptions.map((item) => ({ value: item.optionValue, label: item.label }))}
                            popupMatchSelectWidth={false}
                        />
                    ) : (
                        <button
                            type="button"
                            onClick={() => openConfigDialog(false, "channels")}
                            className="flex items-center gap-1.5 text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                        >
                            <Settings className="size-3.5" />
                            <span>Chưa cấu hình kênh OpenAI-compatible</span>
                        </button>
                    )}
                </div>
                <Tooltip title="Trò chuyện mới">
                    <Button size="small" icon={<Plus className="size-3.5" />} onClick={handleNewChat} disabled={!messages.length && !running}>
                        Trò chuyện mới
                    </Button>
                </Tooltip>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
                {!messages.length ? (
                    modelOptions.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center px-3">
                            <div
                                className="w-full max-w-[320px] rounded-2xl border p-4 text-center"
                                style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}
                            >
                                <div className="mx-auto mb-2.5 grid size-10 place-items-center rounded-2xl border" style={{ borderColor: theme.node.stroke, background: theme.node.panel }}>
                                    <Sparkles className="size-5 opacity-80" />
                                </div>
                                <div className="text-sm font-semibold">Chưa có Kênh Văn bản AI</div>
                                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: theme.node.muted }}>
                                    Tab này dùng API văn bản chuẩn OpenAI (OpenAI, DeepSeek, OpenRouter…). Các kênh sinh ảnh/video/giọng đọc không hỗ trợ chat văn bản. Bạn có thể chuyển sang Codex / Claude MCP để dùng ngay.
                                </p>
                                <div className="mt-3 flex flex-col gap-2">
                                    <Button type="primary" block onClick={() => onSwitchToCodex?.()}>
                                        Dùng ngay Codex / Claude MCP
                                    </Button>
                                    <Button block icon={<Settings className="size-3.5" />} onClick={() => openConfigDialog(false, "channels")}>
                                        Cấu hình Kênh Văn bản (OpenAI / DeepSeek / OpenRouter)
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                            <div className="grid size-10 place-items-center rounded-2xl border" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                                <Sparkles className="size-5 opacity-80" />
                            </div>
                            <div className="text-sm font-semibold">Trợ lý Kênh AI</div>
                            <p className="max-w-[280px] text-xs leading-relaxed" style={{ color: theme.node.muted }}>
                                Chat trực tiếp bằng kênh văn bản đã cấu hình để đọc node, tạo kịch bản, vẽ sơ đồ SVG/HTML/Markdown, hoặc sinh ảnh, video và giọng đọc trên Canvas.
                            </p>
                        </div>
                    )
                ) : (
                    messages.map((msg) => (
                        <div key={msg.id} className={msg.role === "user" ? "flex justify-end" : "flex justify-start"}>
                            <div
                                className="max-w-[92%] rounded-2xl border px-3 py-2 text-xs leading-relaxed"
                                style={{
                                    borderColor: msg.role === "error" ? "#f43f5e" : theme.node.stroke,
                                    background: msg.role === "user" ? theme.toolbar.activeBg : theme.toolbar.panel,
                                    color: msg.role === "error" ? "#e11d48" : theme.node.text,
                                }}
                            >
                                {msg.tools && msg.tools.length > 0 && (
                                    <div className="mb-1.5 flex flex-wrap gap-1">
                                        {msg.tools.map((tool, i) => (
                                            <Tag key={`${msg.id}-t-${i}`} color={tool.ok ? "blue" : "red"} className="!mr-0 !text-[10px]">
                                                <span className="inline-flex items-center gap-1">
                                                    <Wrench className="size-2.5" />
                                                    {tool.name}: {tool.summary}
                                                </span>
                                            </Tag>
                                        ))}
                                    </div>
                                )}
                                <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                            </div>
                        </div>
                    ))
                )}
                {running && (
                    <div className="flex items-center gap-2 text-xs" style={{ color: theme.node.muted }}>
                        <Bot className="size-3.5 animate-pulse" />
                        <span>{roundLabel || "Đang xử lý…"}</span>
                    </div>
                )}
            </div>

            {/* Selected Canvas nodes context chips */}
            {selectedChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-t px-3 py-1.5" style={{ borderColor: theme.node.stroke }}>
                    <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: theme.node.muted }}>
                        <Layers className="size-3" />
                        Đang chọn:
                    </span>
                    {selectedChips.map((chip) => (
                        <Tag key={chip.id} className="!mr-0 max-w-[140px] truncate !text-[11px]" title={`${chip.title} (${chip.id})`}>
                            {chip.title}
                        </Tag>
                    ))}
                </div>
            )}

            {/* Composer */}
            <div className="border-t p-3" style={{ borderColor: theme.node.stroke }}>
                <div className="flex items-end gap-2 rounded-xl border p-2" style={{ borderColor: theme.node.stroke, background: theme.toolbar.panel }}>
                    <textarea
                        rows={2}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handleSend();
                            }
                        }}
                        placeholder="Nhập yêu cầu cho Canvas… (Enter để gửi, Shift+Enter xuống dòng)"
                        className="max-h-36 min-h-[42px] flex-1 resize-none bg-transparent text-xs outline-none"
                        style={{ color: theme.node.text }}
                        disabled={running}
                    />
                    {running ? (
                        <Button size="small" danger icon={<Square className="size-3.5" />} onClick={handleStop}>
                            Dừng
                        </Button>
                    ) : (
                        <Button size="small" type="primary" icon={<Send className="size-3.5" />} onClick={() => void handleSend()} disabled={!input.trim()}>
                            Gửi
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { toolInputSchemas, toolNames, type ToolName } from "./schemas.js";
import type { CanvasNode, CanvasSnapshot } from "./types.js";

export type StitchVideosPayload = {
    inputPaths: string[];
    trimBoundarySec?: number;
    width?: number;
    height?: number;
    fps?: number;
    projectId?: string;
    projectTitle?: string;
    nodeId?: string;
    nodeTitle?: string;
    outputPath?: string;
};

export type StitchVideosResult = {
    ok: true;
    diskPath: string;
    projectExportDir: string;
    bytes: number;
    durationMs: number;
    width?: number;
    height?: number;
    fps?: number;
    segmentCount: number;
    elapsedMs: number;
};

type VideoStitchModule = {
    stitchOneTakeVideos: (payload: StitchVideosPayload) => Promise<StitchVideosResult>;
};

let cachedVideoStitchModule: VideoStitchModule | null = null;

function loadVideoStitchModule(): VideoStitchModule {
    if (cachedVideoStitchModule) return cachedVideoStitchModule;
    const here = path.dirname(fileURLToPath(import.meta.url));
    const candidates = [
        path.resolve(here, "../../../../desktop/video-stitch.js"),
        path.resolve(here, "../../../desktop/video-stitch.js"),
        path.resolve(here, "../../../app.asar/desktop/video-stitch.js"),
        path.resolve(process.cwd(), "apps/canvas/desktop/video-stitch.js"),
        path.resolve(process.cwd(), "../../desktop/video-stitch.js"),
    ];
    const hit = candidates.find((candidate) => fs.existsSync(candidate));
    if (!hit) {
        throw new Error(`Không tìm thấy module desktop/video-stitch.js (đã tìm tại ${candidates[0]})`);
    }
    const req = createRequire(import.meta.url);
    cachedVideoStitchModule = req(hit) as VideoStitchModule;
    return cachedVideoStitchModule;
}

/** Gọi bộ ghép Video One-Take FFmpeg từ desktop/video-stitch.js. */
export async function stitchOneTakeVideos(payload: StitchVideosPayload): Promise<StitchVideosResult> {
    return await loadVideoStitchModule().stitchOneTakeVideos(payload);
}

/** 判断传入名称是否为已注册的画布工具。 */
export function isToolName(name: unknown): name is ToolName {
    return typeof name === "string" && toolNames.includes(name as ToolName);
}

/** 按工具名称校验并解析调用参数。 */
export function parseToolInput(name: ToolName, input: unknown) {
    return toolInputSchemas[name].parse(input ?? {});
}

export type CanvasStateFilters = {
    projectId?: string;
    ids?: string[];
    types?: string[];
    status?: string;
    keyword?: string;
    selectedOnly?: boolean;
    includeConnections?: boolean;
    offset?: number;
    limit?: number;
};

const COMPACT_TEXT_LIMIT = 240;
const FULL_READ_DATA_URL_LIMIT = 512;

function sanitizeDataUrls(value: unknown, placeholder: string, minLength = 0): unknown {
    if (typeof value === "string") {
        if (value.startsWith("data:") && value.length > minLength) return placeholder;
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeDataUrls(item, placeholder, minLength));
    }
    if (value && typeof value === "object") {
        const result: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
            result[key] = sanitizeDataUrls(item, placeholder, minLength);
        }
        return result;
    }
    return value;
}

function truncateText(value: unknown, maxLength: number) {
    if (typeof value !== "string" || value.length <= maxLength) return value;
    return `${value.slice(0, maxLength)}...`;
}

/** 压缩画布快照，支持过滤与分页，避免向 Agent 返回过长的节点内容。 */
export function compactCanvasState(state: CanvasSnapshot | null, filters: CanvasStateFilters = {}) {
    if (!state) throw new Error("Hiện chưa có trang Canvas nào kết nối");
    const allNodes = state.nodes || [];
    const selectedNodeIds = state.selectedNodeIds || [];
    const selectedSet = new Set(selectedNodeIds);
    const idSet = filters.ids?.length ? new Set(filters.ids) : null;
    const typeSet = filters.types?.length ? new Set(filters.types) : null;
    const statusFilter = typeof filters.status === "string" && filters.status.length > 0 ? filters.status : "";
    const keyword = typeof filters.keyword === "string" ? filters.keyword.trim().toLowerCase() : "";

    const matched = allNodes.filter((node) => {
        if (idSet && !idSet.has(node.id)) return false;
        if (typeSet && !typeSet.has(node.type)) return false;
        if (filters.selectedOnly && !selectedSet.has(node.id)) return false;
        if (statusFilter && String(node.metadata?.status ?? "") !== statusFilter) return false;
        if (keyword) {
            const title = typeof node.title === "string" ? node.title.toLowerCase() : "";
            const content = typeof node.metadata?.content === "string" ? node.metadata.content.toLowerCase() : "";
            const prompt = typeof node.metadata?.prompt === "string" ? node.metadata.prompt.toLowerCase() : "";
            if (!title.includes(keyword) && !content.includes(keyword) && !prompt.includes(keyword)) return false;
        }
        return true;
    });

    const offset = Math.max(0, Math.floor(filters.offset ?? 0));
    const limit = Math.min(200, Math.max(1, Math.floor(filters.limit ?? 100)));
    const includeConnections = filters.includeConnections !== false;

    return {
        projectId: state.projectId,
        title: state.title,
        totalNodes: allNodes.length,
        matchedNodes: matched.length,
        offset,
        limit,
        nodes: matched.slice(offset, offset + limit).map(compactNode),
        ...(includeConnections ? { connections: state.connections || [] } : {}),
        selectedNodeIds,
        viewport: state.viewport,
    };
}

/** 压缩单个画布节点的元数据内容。 */
export function compactNode(node: CanvasNode) {
    const metadata = sanitizeDataUrls({ ...(node.metadata || {}) }, "[inline-media]", 0) as Record<string, unknown>;
    if (typeof metadata.content === "string") metadata.content = truncateText(metadata.content, COMPACT_TEXT_LIMIT);
    if (typeof metadata.prompt === "string") metadata.prompt = truncateText(metadata.prompt, COMPACT_TEXT_LIMIT);
    if (typeof metadata.composerContent === "string") metadata.composerContent = truncateText(metadata.composerContent, COMPACT_TEXT_LIMIT);
    return { id: node.id, type: node.type, title: node.title, position: node.position, width: node.width, height: node.height, metadata };
}

/** 返回节点完整内容供针对性深读，保留未截断文本并省略超大 data URL。 */
export function fullNodeForRead(node: CanvasNode) {
    const metadata = sanitizeDataUrls({ ...(node.metadata || {}) }, "[inline-data-url]", FULL_READ_DATA_URL_LIMIT) as Record<string, unknown>;
    return { id: node.id, type: node.type, title: node.title, position: node.position, width: node.width, height: node.height, metadata };
}

/** 计算新节点在当前画布右侧的默认横坐标。 */
export function nextCanvasX(state: CanvasSnapshot | null) {
    const nodes = state?.nodes || [];
    return nodes.length ? Math.max(...nodes.map((node) => node.position.x + node.width)) + 80 : 0;
}

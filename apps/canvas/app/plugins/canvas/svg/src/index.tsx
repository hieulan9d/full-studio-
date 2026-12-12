// Sơ đồ Vector SVG: chỉnh sửa, hiển thị SVG nền trong suốt và xuất ảnh PNG 2x HD.
import { definePlugin, useEffect, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps, CanvasNodeContext } from "@infinite-canvas/plugin-sdk";

function resolveSvgSource(ctx: CanvasNodeContext): string {
    const stored = ctx.node.metadata?.content as string | undefined;
    if (stored && stored.trim()) return stored.trim();
    const upstream = ctx
        .getUpstream()
        .map((node) => node.metadata?.content)
        .find((text): text is string => typeof text === "string" && text.trim().startsWith("<svg"));
    return upstream?.trim() || "";
}

function normalizeSvgForExport(svgText: string, fallbackWidth: number, fallbackHeight: number): { markup: string; width: number; height: number } {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    if (!svgEl) {
        return { markup: svgText, width: fallbackWidth, height: fallbackHeight };
    }
    if (!svgEl.getAttribute("xmlns")) {
        svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    let width = parseFloat(svgEl.getAttribute("width") || "");
    let height = parseFloat(svgEl.getAttribute("height") || "");
    const viewBox = svgEl.getAttribute("viewBox");
    if ((!Number.isFinite(width) || !Number.isFinite(height)) && viewBox) {
        const parts = viewBox.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
            if (!Number.isFinite(width)) width = parts[2];
            if (!Number.isFinite(height)) height = parts[3];
        }
    }
    if (!Number.isFinite(width) || width <= 0) width = fallbackWidth;
    if (!Number.isFinite(height) || height <= 0) height = fallbackHeight;
    width = Math.round(width);
    height = Math.round(height);
    svgEl.setAttribute("width", String(width));
    svgEl.setAttribute("height", String(height));
    return {
        markup: new XMLSerializer().serializeToString(svgEl),
        width,
        height,
    };
}

async function renderSvgToPngDataUrl(svgText: string, fallbackWidth: number, fallbackHeight: number, scale = 2): Promise<{ dataUrl: string; width: number; height: number }> {
    const { markup, width, height } = normalizeSvgForExport(svgText, fallbackWidth, fallbackHeight);
    const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error("SVG_LOAD_FAILED"));
            el.src = url;
        });
        const canvas = document.createElement("canvas");
        canvas.width = width * scale;
        canvas.height = height * scale;
        const g = canvas.getContext("2d");
        if (!g) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
        g.scale(scale, scale);
        g.drawImage(img, 0, 0, width, height);
        return { dataUrl: canvas.toDataURL("image/png"), width, height };
    } finally {
        URL.revokeObjectURL(url);
    }
}

async function exportSvgNodeToPng(ctx: CanvasNodeContext) {
    const svg = resolveSvgSource(ctx);
    if (!svg) return;
    const fallbackWidth = Math.max(200, Math.round(ctx.node.width || 320));
    const fallbackHeight = Math.max(200, Math.round(ctx.node.height || 320));
    try {
        const { dataUrl, width, height } = await renderSvgToPngDataUrl(svg, fallbackWidth, fallbackHeight, 2);
        const nodeWidth = Math.max(200, Math.min(640, width));
        const nodeHeight = Math.max(160, Math.round((nodeWidth * height) / Math.max(1, width)));
        const newId = `img-svg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        ctx.applyOps([
            {
                type: "add_node",
                id: newId,
                nodeType: "image",
                title: `${ctx.node.title || "SVG"} (PNG 2x)`,
                position: {
                    x: ctx.node.position.x + ctx.node.width + 60,
                    y: ctx.node.position.y,
                },
                width: nodeWidth,
                height: nodeHeight,
                metadata: {
                    content: dataUrl,
                    naturalWidth: width * 2,
                    naturalHeight: height * 2,
                    status: "success",
                },
            },
            {
                type: "connect_nodes",
                fromNodeId: ctx.node.id,
                toNodeId: newId,
            },
        ]);
    } catch (error) {
        console.error("[svg] export PNG failed:", error);
    }
}

function SvgContent({ ctx }: CanvasNodeContentProps) {
    const [editing, setEditing] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    const stored = ctx.node.metadata?.content as string | undefined;
    const upstream = ctx
        .getUpstream()
        .map((node) => node.metadata?.content)
        .find((text): text is string => typeof text === "string" && text.trim().startsWith("<svg"));
    const value = stored ?? "";
    const svg = value.trim() || upstream || "";

    useEffect(() => {
        if (stored === undefined && upstream) ctx.updateMetadata({ content: upstream });
    }, [ctx, stored, upstream]);

    useEffect(() => {
        if (!editing) return;
        const onDocDown = (e: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setEditing(false);
        };
        document.addEventListener("pointerdown", onDocDown, true);
        return () => document.removeEventListener("pointerdown", onDocDown, true);
    }, [editing]);

    const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

    const toggle = { position: "absolute", right: 8, top: 8, zIndex: 20, width: 32, height: 32, display: "grid", placeItems: "center", borderRadius: 8, border: `1px solid ${ctx.theme.node.stroke}`, background: `${ctx.theme.toolbar.panel}dd`, color: ctx.theme.node.text, cursor: "pointer" } as const;

    return (
        <div
            ref={rootRef}
            data-canvas-no-zoom
            style={{ position: "relative", height: "100%", width: "100%", display: "flex", flexDirection: "column", cursor: editing ? "text" : "move" }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                setEditing(true);
            }}
        >
            <button type="button" style={toggle} onMouseDown={stop} onClick={() => setEditing((v) => !v)} title={editing ? "Xem trước SVG" : "Chỉnh sửa mã SVG"}>
                {editing ? "👁" : "✎"}
            </button>
            {editing ? (
                <textarea
                    autoFocus
                    value={value}
                    placeholder="Dán mã nguồn SVG, ví dụ <svg …>…</svg>"
                    onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.stopPropagation();
                            setEditing(false);
                        }
                    }}
                    onMouseDown={stop}
                    onPointerDown={stop}
                    onWheel={stop}
                    style={{ height: "100%", width: "100%", resize: "none", background: ctx.theme.node.fill, borderRadius: 16, padding: 16, boxSizing: "border-box", fontFamily: "monospace", fontSize: 12, outline: "none", border: `1px solid ${ctx.theme.node.stroke}`, color: ctx.theme.node.text }}
                />
            ) : svg ? (
                <div style={{ height: "100%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, boxSizing: "border-box", pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
                <div style={{ height: "100%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, boxSizing: "border-box", color: ctx.theme.node.placeholder, fontSize: 13, textAlign: "center", pointerEvents: "none" }}>Nhấp đúp để sửa hoặc dán mã nguồn SVG</div>
            )}
        </div>
    );
}

export default definePlugin({
    id: "svg",
    name: "Sơ đồ Vector SVG",
    version: "1.2.0",
    description: "Hiển thị sơ đồ Vector SVG nền trong suốt và xuất ảnh PNG 2x HD",
    nodes: [
        {
            type: "svg:vector",
            title: "Sơ đồ Vector SVG",
            icon: "🔷",
            description: "Hiển thị sơ đồ Vector SVG và xuất PNG 2x HD",
            defaultSize: { width: 320, height: 320 },
            defaultMetadata: {},
            minimapColor: "#14b8a6",
            transparentBackground: true,
            resource: (node) => (node.metadata?.content ? { kind: "text", text: String(node.metadata.content) } : null),
            Content: SvgContent,
            toolbar: (ctx) => [
                {
                    id: "svg-export-png",
                    title: "Xuất sơ đồ SVG sang ảnh PNG 2x HD kết nối kế bên",
                    label: "📸 Xuất PNG",
                    icon: "📸",
                    onClick: () => {
                        void exportSvgNodeToPng(ctx);
                    },
                },
            ],
        },
    ],
});

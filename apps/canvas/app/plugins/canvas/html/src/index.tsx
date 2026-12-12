// Node HTML / Infographic: render HTML trong sandbox iframe, {{input}} tự động thay bằng nội dung text từ node đầu vào.
import { definePlugin, useMemo, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps, CanvasNodeContext } from "@infinite-canvas/plugin-sdk";

const EDITOR_FONT = 12;
const EDITOR_LINE = 20;

function resolveHtmlContent(ctx: CanvasNodeContext): string {
    const value = String(ctx.node.metadata?.content || "");
    const upstreamText = ctx
        .getUpstream()
        .map((node) => node.metadata?.content)
        .filter(Boolean)
        .join("\n");
    return value.replace(/\{\{\s*input\s*\}\}/g, upstreamText);
}

function htmlToXhtml(rawHtml: string, stripExternalImages: boolean): string {
    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    if (stripExternalImages) {
        doc.querySelectorAll("img").forEach((img) => {
            const src = img.getAttribute("src") || "";
            if (/^https?:\/\//i.test(src)) {
                img.removeAttribute("src");
            }
        });
    }
    const styleTags = Array.from(doc.head.querySelectorAll("style"))
        .map((el) => el.outerHTML)
        .join("");
    const container = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
    container.setAttribute(
        "style",
        "width:100%;height:100%;margin:0;padding:0;background:#ffffff;overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;",
    );
    container.innerHTML = styleTags + doc.body.innerHTML;
    return new XMLSerializer().serializeToString(container);
}

async function renderHtmlToPngDataUrl(rawHtml: string, width: number, height: number, scale = 2): Promise<string> {
    const w = Math.max(100, Math.round(width));
    const h = Math.max(100, Math.round(height));

    const attempt = (stripExternal: boolean) =>
        new Promise<string>((resolve, reject) => {
            const xhtml = htmlToXhtml(rawHtml, stripExternal);
            const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject width="100%" height="100%">${xhtml}</foreignObject></svg>`;
            const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
            const img = new Image();
            img.onload = () => {
                try {
                    const canvas = document.createElement("canvas");
                    canvas.width = w * scale;
                    canvas.height = h * scale;
                    const g = canvas.getContext("2d");
                    if (!g) {
                        reject(new Error("CANVAS_CONTEXT_UNAVAILABLE"));
                        return;
                    }
                    g.fillStyle = "#ffffff";
                    g.fillRect(0, 0, canvas.width, canvas.height);
                    g.scale(scale, scale);
                    g.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL("image/png"));
                } catch (err) {
                    reject(err);
                }
            };
            img.onerror = () => reject(new Error("SVG_FOREIGNOBJECT_LOAD_FAILED"));
            img.src = svgDataUrl;
        });

    try {
        return await attempt(false);
    } catch {
        try {
            return await attempt(true);
        } catch {
            // Fallback an toàn nếu canvas bị tainted bởi tài nguyên CORS hoặc HTML không hợp lệ
            const canvas = document.createElement("canvas");
            canvas.width = w * scale;
            canvas.height = h * scale;
            const g = canvas.getContext("2d");
            if (g) {
                g.fillStyle = "#ffffff";
                g.fillRect(0, 0, canvas.width, canvas.height);
                g.fillStyle = "#111827";
                g.font = `${16 * scale}px system-ui, sans-serif`;
                g.fillText("HTML Snapshot (CORS fallback)", 24 * scale, 48 * scale);
                g.fillStyle = "#6b7280";
                g.font = `${12 * scale}px monospace`;
                const preview = rawHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
                g.fillText(preview || "Nội dung HTML", 24 * scale, 84 * scale);
            }
            return canvas.toDataURL("image/png");
        }
    }
}

async function exportHtmlNodeToPng(ctx: CanvasNodeContext) {
    const html = resolveHtmlContent(ctx).trim();
    if (!html) return;
    const width = Math.max(200, Math.round(ctx.node.width || 420));
    const height = Math.max(160, Math.round(ctx.node.height || 320));
    const dataUrl = await renderHtmlToPngDataUrl(html, width, height, 2);
    const newId = `img-html-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    ctx.applyOps([
        {
            type: "add_node",
            id: newId,
            nodeType: "image",
            title: `${ctx.node.title || "HTML"} (PNG)`,
            position: {
                x: ctx.node.position.x + ctx.node.width + 60,
                y: ctx.node.position.y,
            },
            width,
            height,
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
}

function HtmlEditor({ ctx, value }: { ctx: CanvasNodeContentProps["ctx"]; value: string }) {
    const gutterRef = useRef<HTMLDivElement>(null);
    const lineCount = useMemo(() => Math.max(1, value.split("\n").length), [value]);
    const [scrollTop, setScrollTop] = useState(0);

    const codeStyle = { fontFamily: "monospace", fontSize: EDITOR_FONT, lineHeight: `${EDITOR_LINE}px`, boxSizing: "border-box" } as const;

    return (
        <div data-canvas-no-zoom style={{ height: "100%", width: "100%", display: "flex", overflow: "hidden", borderRadius: 16, background: ctx.theme.node.fill }} onMouseDown={(e) => e.stopPropagation()}>
            <div
                ref={gutterRef}
                aria-hidden
                style={{
                    ...codeStyle,
                    flex: "0 0 auto",
                    padding: "16px 8px 16px 12px",
                    textAlign: "right",
                    color: ctx.theme.node.placeholder,
                    background: `${ctx.theme.toolbar.panel}66`,
                    borderRight: `1px solid ${ctx.theme.node.stroke}`,
                    overflow: "hidden",
                    userSelect: "none",
                    whiteSpace: "pre",
                }}
            >
                <div style={{ transform: `translateY(${-scrollTop}px)` }}>
                    {Array.from({ length: lineCount }, (_, i) => (
                        <div key={i}>{i + 1}</div>
                    ))}
                </div>
            </div>
            <textarea
                autoFocus
                value={value}
                placeholder="<div>Xin chào, {{input}}</div>"
                spellCheck={false}
                wrap="off"
                onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
                onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
                onMouseDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                style={{ ...codeStyle, flex: "1 1 auto", minWidth: 0, height: "100%", resize: "none", background: "transparent", padding: "16px 16px 16px 12px", outline: "none", border: "none", color: ctx.theme.node.text, whiteSpace: "pre", overflow: "auto" }}
            />
        </div>
    );
}

function HtmlContent({ ctx }: CanvasNodeContentProps) {
    const value = String(ctx.node.metadata?.content || "");
    const editing = Boolean(ctx.node.metadata?.editing);
    const upstreamText = useMemo(
        () =>
            ctx
                .getUpstream()
                .map((node) => node.metadata?.content)
                .filter(Boolean)
                .join("\n"),
        [ctx],
    );
    const html = value.replace(/\{\{\s*input\s*\}\}/g, upstreamText);

    if (editing) {
        return <HtmlEditor ctx={ctx} value={value} />;
    }

    if (!value) {
        return (
            <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: ctx.theme.node.placeholder, padding: 16, textAlign: "center", boxSizing: "border-box" }}>
                <span style={{ fontSize: 26 }}>{"</>"}</span>
                <span style={{ fontSize: 13 }}>Chọn thẻ, bấm nút ✎ trên thanh công cụ để sửa mã HTML</span>
            </div>
        );
    }

    return (
        <div data-canvas-no-zoom style={{ position: "relative", height: "100%", width: "100%" }}>
            <iframe
                title="html-preview"
                sandbox="allow-scripts allow-forms"
                srcDoc={html}
                style={{ height: "100%", width: "100%", border: 0, borderRadius: 16, background: "#fff", display: "block" }}
            />
        </div>
    );
}

export default definePlugin({
    id: "html",
    name: "Thẻ HTML / Infographic",
    version: "1.3.0",
    description: "Render HTML / Infographic trong khung sandbox, hỗ trợ {{input}} và xuất ảnh PNG",
    nodes: [
        {
            type: "html:render",
            title: "Thẻ HTML / Infographic",
            icon: "🌐",
            description: "Render HTML / Infographic trực tiếp trên canvas",
            defaultSize: { width: 420, height: 320 },
            defaultMetadata: { content: "" },
            minimapColor: "#ec4899",
            hidePanel: true,
            interactionToggle: true,
            forceInteractive: (node) => Boolean(node.metadata?.editing),
            resource: (node) => (node.metadata?.content ? { kind: "text", text: String(node.metadata.content) } : null),
            Content: HtmlContent,
            toolbar: (ctx) => {
                const editing = Boolean(ctx.node.metadata?.editing);
                return [
                    {
                        id: "html-toggle-edit",
                        title: editing ? "Xem kết quả hiển thị" : "Chỉnh sửa mã nguồn HTML",
                        label: editing ? "Xem trước" : "Chỉnh sửa",
                        icon: editing ? "👁" : "✎",
                        active: editing,
                        onClick: () => ctx.updateMetadata({ editing: !editing }),
                    },
                    {
                        id: "html-export-png",
                        title: "Xuất thẻ HTML thành ảnh PNG kết nối kế bên",
                        label: "📸 Xuất PNG",
                        icon: "📸",
                        onClick: () => {
                            void exportHtmlNodeToPng(ctx);
                        },
                    },
                ];
            },
        },
    ],
});

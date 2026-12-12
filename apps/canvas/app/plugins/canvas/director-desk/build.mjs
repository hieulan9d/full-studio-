import { build } from "esbuild";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPlugin } from "../sdk/build.mjs";

const root = fileURLToPath(new URL("./", import.meta.url));

const studio = {
    name: "director-studio",
    setup(builder) {
        builder.onResolve({ filter: /^director-studio:document$/ }, () => ({
            path: "document",
            namespace: "director-studio",
        }));
        builder.onLoad({ filter: /.*/, namespace: "director-studio" }, async () => {
            const result = await build({
                absWorkingDir: root,
                entryPoints: ["src/studio/main.tsx"],
                bundle: true,
                write: false,
                metafile: true,
                minify: true,
                format: "iife",
                jsx: "automatic",
                outfile: "studio.js",
                define: { "process.env.NODE_ENV": '"production"' },
            });
            const js = result.outputFiles.find((file) => file.path.endsWith(".js"))?.text ?? "";
            const css = result.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
            const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; worker-src blob:"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><body><div id="root">Đang mở Bàn đạo diễn 3D…</div><script>${js.replace(/<(\/script|script|!--)/gi, "\\x3C$1")}</script></body></html>`;
            return {
                contents: html,
                loader: "text",
                watchFiles: Object.keys(result.metafile.inputs).map((p) => resolve(root, p)),
            };
        });
    },
};

await buildPlugin(import.meta.url, { plugins: [studio] });

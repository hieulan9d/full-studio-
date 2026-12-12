import { build, context } from "esbuild";
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const name = "ai-set";
const distDir = join(root, "dist");
const publicDir = join(root, "..", "..", "..", "web", "public", "plugins");
const watch = process.argv.includes("--watch");
const entry = join(root, "src", "index.tsx");

// Chỉ copy file bundle ai-set.js sang web/public/plugins/ai-set.js,
// KHÔNG tự ý ghi đè web/public/plugins/index.json (file ngoài phạm vi được worker khác quản lý).
const syncBundleOnly = {
    name: "sync-bundle-only",
    setup(builder) {
        builder.onEnd(async (result) => {
            if (result.errors.length) return;
            await mkdir(publicDir, { recursive: true });
            await cp(join(distDir, `${name}.js`), join(publicDir, `${name}.js`));
            console.log(`[${name}] synced → web/public/plugins/${name}.js`);
        });
    },
};

const options = {
    entryPoints: [entry],
    outfile: join(distDir, `${name}.js`),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2020",
    jsx: "automatic",
    jsxImportSource: "@infinite-canvas/plugin-sdk",
    loader: { ".js": "jsx", ".jsx": "jsx", ".ts": "ts", ".tsx": "tsx", ".css": "text" },
    external: ["react", "react-dom"],
    minify: !watch,
    plugins: [syncBundleOnly],
};

if (watch) {
    const ctx = await context(options);
    await ctx.watch();
    console.log(`[${name}] watching src/ ...`);
} else {
    await build(options);
    console.log(`[${name}] built → dist/${name}.js`);
}

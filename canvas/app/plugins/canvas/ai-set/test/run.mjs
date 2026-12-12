// Chạy test/bench Node cho plugin ai-set.
//   node test/run.mjs                      → chạy mọi test/*.test.ts trên ../src
//   node test/run.mjs --src <thư mục src>  → chọn mã nguồn (vd backup-src của team)
//   node test/run.mjs bench [--src ..] [--api legacy|new]  → chạy test/bench.ts
//   node test/run.mjs <tên> ...            → chỉ chạy file test có tên chứa <tên>
// Mã được bundle bằng esbuild (platform node, esm); "@src/x" trỏ vào thư mục --src; stub DOM nạp TRƯỚC mọi thứ.
import { build } from "esbuild";
import { readdirSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const testDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(testDir, "..");
const args = process.argv.slice(2);
const opt = (name, def) => {
    const i = args.indexOf(name);
    if (i < 0) return def;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
};
const srcDir = resolve(opt("--src", join(root, "src")));
const api = opt("--api", "legacy");
const isBench = args[0] === "bench";
const filter = !isBench && args[0] ? args[0] : "";
const outDir = join(root, "test", ".out");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const srcAlias = {
    name: "src-alias",
    setup(b) {
        b.onResolve({ filter: /^@src(\/|$)/ }, async (a) => {
            const sub = a.path.replace(/^@src\/?/, "") || "index";
            return b.resolve("./" + sub, { resolveDir: srcDir, kind: a.kind });
        });
    },
};

async function bundleAndRun(file, label) {
    const out = join(outDir, label.replace(/[^\w.-]/g, "_") + ".mjs");
    const stub = join(testDir, "stubs", "dom.ts").replace(/\\/g, "/");
    const entry = isBench || !file.endsWith(".test.ts")
        ? `import "${stub}"; import "${file.replace(/\\/g, "/")}";`
        : `import "${stub}"; import "${file.replace(/\\/g, "/")}"; import { run } from "${join(testDir, "harness.ts").replace(/\\/g, "/")}"; const r = await run(${JSON.stringify(label)}); process.exitCode = r.fail ? 1 : 0;`;
    await build({
        stdin: { contents: entry, resolveDir: testDir, loader: "ts" },
        outfile: out,
        bundle: true,
        format: "esm",
        platform: "node",
        target: "node18",
        jsx: "automatic",
        jsxImportSource: "@infinite-canvas/plugin-sdk",
        loader: { ".ts": "ts", ".tsx": "tsx" },
        nodePaths: [join(root, "node_modules")],
        plugins: [srcAlias],
        define: { "process.env.AISET_SRC": JSON.stringify(srcDir), "process.env.AISET_API": JSON.stringify(api) },
        logLevel: "error",
        banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    });
    const r = spawnSync(process.execPath, [out], { stdio: "inherit", env: { ...process.env, AISET_SRC: srcDir, AISET_API: api } });
    return r.status ?? 1;
}

console.log(`[run] src = ${srcDir}`);
let failed = 0;
if (isBench) {
    failed += await bundleAndRun(join(testDir, "bench.ts"), "bench");
} else {
    const files = readdirSync(testDir).filter((f) => f.endsWith(".test.ts") && f.includes(filter));
    if (!files.length) { console.log("[run] không có file test nào."); process.exit(1); }
    for (const f of files) {
        console.log(`\n== ${f}`);
        try { failed += (await bundleAndRun(join(testDir, f), f)) ? 1 : 0; }
        catch (e) { failed++; console.log(`  FAIL  (bundle) ${e.message}`); }
    }
    console.log(`\n[run] ${files.length} file, ${failed} file lỗi`);
}
process.exit(failed ? 1 : 0);

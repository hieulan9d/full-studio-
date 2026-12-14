// Electron shell: serves the built canvas and drives Google Flow through its own window (flow-driver.js).
const { app, BrowserWindow, Menu, shell, dialog, ipcMain, clipboard } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const WEB_PORT = 3100;
const root = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "..");
const webDir = app.isPackaged ? path.join(root, "web") : path.join(root, "app", "web", "dist");
const flow = require("./flow-driver");
const gemini = require("./gemini-driver");
const output = require("./output-dir");
const videoStitch = require("./video-stitch");
ipcMain.handle("desktop:save-output", (_e, data, name, mime) => output.saveOutput(data, name, mime));
ipcMain.handle("desktop:save-project-media", (_e, payload) => output.saveProjectMedia(payload));
ipcMain.handle("desktop:stitch-videos", async (_e, payload) => {
  const res = await videoStitch.stitchOneTakeVideos(payload);
  return { ...res, data: fs.readFileSync(res.diskPath) };
});
for (const name of ["generateVideo", "accounts", "check", "add", "open", "use", "rename", "remove", "setMaxParallel", "usage"]) ipcMain.handle(`gemini:${name}`, (_e, ...args) => gemini[name](...args));

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".mp4": "video/mp4", ".wasm": "application/wasm", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8" };

let server;
let activeWebPort = WEB_PORT;
let muse2api;
let voiceStudio; // only set when this shell started it
let proxy;
let win;

// Data folder: the canvas/media/settings live in Chromium's profile (userData). The chosen folder is
// remembered in a small config file that stays in the default location so it can be read before startup.
const configFile = path.join(app.getPath("appData"), "infinite-canvas-flow-config.json");
function readConfig() { try { return JSON.parse(fs.readFileSync(configFile, "utf8")); } catch { return {}; } }
function writeConfig(cfg) { fs.mkdirSync(path.dirname(configFile), { recursive: true }); fs.writeFileSync(configFile, JSON.stringify(cfg, null, 2)); }

(function applyDataDir() {
  const cfg = readConfig();
  if (!cfg.dataDir) return;
  try {
    fs.mkdirSync(cfg.dataDir, { recursive: true });
    // one-time copy of the previous profile into an empty target folder (runs before Chromium opens any file)
    if (cfg.migrateFrom && fs.existsSync(cfg.migrateFrom) && fs.readdirSync(cfg.dataDir).length === 0) {
      fs.cpSync(cfg.migrateFrom, cfg.dataDir, { recursive: true });
    }
    delete cfg.migrateFrom;
    writeConfig(cfg);
    app.setPath("userData", cfg.dataDir);
  } catch (e) {
    console.error("Cannot use data folder", cfg.dataDir, e);
  }
})();

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.exit(0);
} else {
  app.on("second-instance", () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      app.focus({ steal: true });
      win.show();
      win.focus();
    }
  });
}

async function chooseDataDir() {
  // returns false when the user cancels; on success the app relaunches
  const current = app.getPath("userData");
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { title: "Chọn thư mục lưu trữ", defaultPath: current, properties: ["openDirectory", "createDirectory"] });
  if (canceled || !filePaths[0]) return false;
  const target = path.resolve(filePaths[0]);
  if (target === path.resolve(current)) return false;
  const empty = fs.existsSync(target) && fs.readdirSync(target).length === 0;
  let migrate = false;
  if (empty) {
    const r = await dialog.showMessageBox(win, { type: "question", buttons: ["Chép dữ liệu hiện tại sang", "Bắt đầu trống"], defaultId: 0, message: "Thư mục mới đang trống.", detail: "Chép canvas, ảnh, video và cài đặt hiện tại sang thư mục mới?" });
    migrate = r.response === 0;
  }
  const r = await dialog.showMessageBox(win, { type: "info", buttons: ["Khởi động lại ngay", "Hủy"], defaultId: 0, message: "Cần khởi động lại để dùng thư mục mới.", detail: target });
  if (r.response !== 0) return false;
  writeConfig({ ...readConfig(), dataDir: target, ...(migrate ? { migrateFrom: current } : {}) });
  app.relaunch();
  app.exit(0);
  return true;
}

ipcMain.handle("desktop:get-data-dir", () => app.getPath("userData"));
ipcMain.handle("desktop:choose-data-dir", () => chooseDataDir());
ipcMain.handle("desktop:open-data-dir", () => shell.openPath(app.getPath("userData")));

function openMuse2apiDashboard() {
  const w = new BrowserWindow({ width: 1200, height: 800, title: "muse2api", autoHideMenuBar: true });
  w.loadURL("http://127.0.0.1:18610/dashboard").catch(() => {});
}

function copyMuse2apiKey() {
  try {
    clipboard.writeText(fs.readFileSync(path.join(muse2apiDir, "data", "api_key"), "utf8").trim());
    dialog.showMessageBox({ message: "Đã sao chép API key muse2api vào clipboard." });
  } catch (e) {
    dialog.showErrorBox("Không đọc được API key", `${e.message}

muse2api cần chạy ít nhất một lần.`);
  }
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Tệp", submenu: [
      { label: "Chọn thư mục lưu trữ…", click: chooseDataDir },
      { label: "Mở thư mục lưu trữ", click: () => shell.openPath(app.getPath("userData")) },
      { type: "separator" },
      { label: "Thoát", role: "quit" },
    ] },
    { label: "muse2api", submenu: [
      { label: "Mở Dashboard (thêm tài khoản)", click: openMuse2apiDashboard },
      { label: "Sao chép API key", click: copyMuse2apiKey },
    ] },
    { label: "Agent", submenu: [
      { label: "Kết nối lại AI Agent (Codex / Claude)", click: () => connectCanvasAgent(true) },
    ] },
    { label: "Xem", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { role: "togglefullscreen" }] },
  ]));
}

function startWebServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      let file = path.normalize(path.join(webDir, urlPath));
      if (!file.startsWith(webDir)) { res.writeHead(403).end(); return; }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(webDir, "index.html"); // SPA fallback
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    const tryListen = (port) => {
      const onError = (err) => {
        server.removeListener("listening", onListening);
        if (err && err.code === "EADDRINUSE" && port < WEB_PORT + 10) {
          tryListen(port + 1);
          return;
        }
        reject(err);
      };
      const onListening = () => {
        server.removeListener("error", onError);
        activeWebPort = port;
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, "127.0.0.1");
    };
    tryListen(WEB_PORT);
  });
}

// Muse dùng API ngoài: apps/canvas/muse-remote.local.json {baseUrl, apiKey} (không commit). Có tệp này thì không bật muse2api cục bộ.
function museRemote() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(root, "muse-remote.local.json"), "utf8"));
    const baseUrl = String(c.baseUrl || "").trim().replace(/\/+$/, "");
    const apiKey = String(c.apiKey || "").trim();
    return baseUrl && apiKey ? { baseUrl, apiKey } : null;
  } catch { return null; }
}

// muse2api gateway (port 18610): optional, only started when the muse2api folder is present.
const muse2apiDir = path.join(root, "muse2api");
function startMuse2api() {
  if (museRemote()) { console.log("[muse] dùng API ngoài, không bật muse2api cục bộ"); return; }
  if (!fs.existsSync(path.join(muse2apiDir, "pyproject.toml"))) return;
  const python = process.env.PYTHON || "python";
  muse2api = spawn(python, ["-m", "muse2api"], { cwd: muse2apiDir, env: { ...process.env }, windowsHide: true });
  muse2api.on("error", (e) => console.error("muse2api:", e.message));
  muse2api.stdout.on("data", (d) => process.stdout.write(`[muse2api] ${d}`));
  muse2api.stderr.on("data", (d) => process.stdout.write(`[muse2api] ${d}`));
}

// VoiceStudio (backend on :3900): launches the installed app unless it is already running.
const voiceStudioExe = process.env.VOICESTUDIO_EXE || "E:/antigravyti/voice studio/phần mềm/VoiceStudio/VoiceStudio.exe";
function startVoiceStudio() {
  if (!fs.existsSync(voiceStudioExe)) return;
  const probe = http.get("http://127.0.0.1:3900/system/info", { timeout: 1500 }, (res) => { res.resume(); }); // already running: leave it alone
  probe.on("error", () => {
    voiceStudio = spawn(voiceStudioExe, [], { cwd: path.dirname(voiceStudioExe), windowsHide: false });
    voiceStudio.on("error", (e) => console.error("VoiceStudio:", e.message));
  });
  probe.on("timeout", () => probe.destroy());
}

// Local forwarding proxy (port 23210): lets the canvas call services that do not send CORS headers (e.g. VoiceStudio).
const proxyDir = app.isPackaged ? path.join(root, "canvas-proxy") : path.join(root, "app", "canvas-proxy");
function startProxy() {
  const entry = path.join(proxyDir, "index.js");
  if (!fs.existsSync(entry)) return;
  proxy = spawn(process.execPath, [entry], { cwd: proxyDir, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true });
  proxy.on("error", (e) => console.error("canvas-proxy:", e.message));
}

// Canvas Agent (port 17371): lets Claude Code drive the canvas through the infinite-canvas MCP.
// Started here unless already running; its URL + token are written into the page's localStorage so the panel connects itself.
const AGENT_URL = "http://127.0.0.1:17371";
const agentConfigFile = path.join(require("node:os").homedir(), ".infinite-canvas", "canvas-agent.json");
let canvasAgent;
let cachedNodeBinary;
function resolveNodeBinary() {
  if (cachedNodeBinary !== undefined) return cachedNodeBinary;
  try {
    const res = spawnSync(process.platform === "win32" ? "where.exe" : "which", ["node"], { encoding: "utf8", windowsHide: true });
    const lines = String(res.stdout || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    cachedNodeBinary = lines.find((candidate) => fs.existsSync(candidate)) || null;
  } catch {
    cachedNodeBinary = null;
  }
  return cachedNodeBinary;
}
function agentReady() {
  return new Promise((resolve) => {
    const req = http.get(`${AGENT_URL}/config`, { timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}
async function startCanvasAgent() {
  if (await agentReady()) return true;
  if (!canvasAgent || canvasAgent.exitCode !== null) {
    const localEntry = path.join(app.isPackaged ? process.resourcesPath : path.join(root, "app"), "canvas-agent", "dist", "index.js");
    if (fs.existsSync(localEntry)) {
      const agentCwd = path.resolve(localEntry, "..", "..");
      const nodeBin = resolveNodeBinary();
      if (nodeBin) {
        canvasAgent = spawn(nodeBin, [localEntry], {
          cwd: agentCwd,
          windowsHide: true,
        });
      } else {
        canvasAgent = spawn(process.execPath, [localEntry], {
          cwd: agentCwd,
          env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
          windowsHide: true,
        });
      }
    } else {
      canvasAgent = spawn("npx", ["-y", "@basketikun/canvas-agent@latest"], { shell: true, windowsHide: true });
    }
    canvasAgent.on("error", (e) => console.error("canvas-agent:", e.message));
    canvasAgent.stdout.on("data", (d) => process.stdout.write(`[canvas-agent] ${d}`));
    canvasAgent.stderr.on("data", (d) => process.stdout.write(`[canvas-agent] ${d}`));
  }
  for (let i = 0; i < 90; i++) {
    if (await agentReady()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}
async function getCanvasAgentCredentials() {
  const ok = await startCanvasAgent();
  let token = "";
  try { token = JSON.parse(fs.readFileSync(agentConfigFile, "utf8")).token || ""; } catch {}
  return { ok: Boolean(ok && token), url: AGENT_URL, token };
}
ipcMain.handle("desktop:get-agent-config", () => getCanvasAgentCredentials());
async function connectCanvasAgent(notify) {
  const { ok, url, token } = await getCanvasAgentCredentials();
  if (!ok || !token || !win) {
    if (notify) dialog.showErrorBox("Không kết nối được Canvas Agent", "Cần Node.js/npx và mạng để tải @basketikun/canvas-agent lần đầu.");
    return;
  }
  await win.webContents.executeJavaScript(`(() => {
    const url = ${JSON.stringify(url)};
    const token = ${JSON.stringify(token)};
    localStorage.setItem("canvas-agent-url", url);
    localStorage.setItem("canvas-agent-token", token);
    window.dispatchEvent(new CustomEvent("canvas-agent-credentials", { detail: { url, token } }));
  })()`);
  if (notify) dialog.showMessageBox(win, { message: "Đã kết nối Canvas Agent (127.0.0.1:17371). Có thể dùng ngay tab Codex / MCP hoặc Claude Code." });
}

async function stopAll() {
  if (canvasAgent && !canvasAgent.killed) {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(canvasAgent.pid), "/T", "/F"]);
    else canvasAgent.kill();
  }
  if (proxy && !proxy.killed) proxy.kill();
  if (muse2api && !muse2api.killed) {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(muse2api.pid), "/T", "/F"]);
    else muse2api.kill();
  }
  if (voiceStudio && !voiceStudio.killed) {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(voiceStudio.pid), "/T", "/F"]);
    else voiceStudio.kill();
  }
  if (server) server.close();
  await Promise.allSettled([flow.closeAllBrowsers(), gemini.closeAllBrowsers()]);
}

// Model ảnh GPT mà 9router đang có (rỗng nếu 9router chưa chạy)
async function listRouterImageModels() {
  try {
    const res = await fetch("http://localhost:20128/v1/models/image", { signal: AbortSignal.timeout(3000) });
    return (await res.json()).data.map((m) => m.id).filter((id) => id.startsWith("cx/gpt-") && id.includes("image"));
  } catch { return []; }
}

// Giữ script Flow trong cài đặt nhà cung cấp (channel "flow") luôn khớp với thư mục flow-canvas/,
// để sửa script trong repo là app dùng ngay, không phải dán/nhập lại cấu hình.
async function syncFlowScripts() {
  let scripts;
  try {
    const dir = path.join(root, "flow-canvas");
    scripts = { image: fs.readFileSync(path.join(dir, "flow-image-script.js"), "utf8"), video: fs.readFileSync(path.join(dir, "flow-video-script.js"), "utf8"), gemini: fs.readFileSync(path.join(dir, "gemini-video-script.js"), "utf8"), router: fs.readFileSync(path.join(dir, "9router-image-script.js"), "utf8"), muse: fs.readFileSync(path.join(dir, "muse-video-script.js"), "utf8") };
  } catch { return; }
  const routerModels = await listRouterImageModels();
  const changed = await win.webContents.executeJavaScript(`(() => {
    const key = "infinite-canvas:ai_config_store";
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const data = JSON.parse(raw);
    const channels = data && data.state && data.state.config && data.state.config.channels;
    if (!Array.isArray(channels)) return false;
    const scripts = ${JSON.stringify(scripts)};
    let changed = false;
    let gem = channels.find((c) => c.id === "gemini-web");
    if (!gem) {
      gem = { id: "gemini-web", name: "Gemini web (tự động)", baseUrl: "http://127.0.0.1:9334", apiKey: "gemini-web", apiFormat: "openai", models: [] };
      channels.push(gem);
      changed = true;
    }
    if (!gem.models.length) { gem.models = [{ name: "gemini-web-video", capability: "video" }]; changed = true; }
    for (const m of gem.models) if (m.script !== scripts.gemini) { m.script = scripts.gemini; changed = true; }
    const all = data.state.config.models;
    if (Array.isArray(all) && !all.includes("gemini-web::gemini-web-video")) { all.push("gemini-web::gemini-web-video"); changed = true; }
    // 9router (ảnh GPT): chỉ thêm khi 9router đang chạy; giữ nguyên Base URL / API Key người dùng đã sửa
    const routerModels = ${JSON.stringify(routerModels)};
    let router = channels.find((c) => c.id === "9router");
    if (!router && routerModels.length) {
      router = { id: "9router", name: "GPT ảnh (9router)", baseUrl: "http://localhost:20128", apiKey: "9router", apiFormat: "openai", models: [] };
      channels.push(router);
      changed = true;
    }
    if (router) {
      for (const name of routerModels) {
        if (!router.models.some((m) => m.name === name)) { router.models.push({ name, capability: "image" }); changed = true; }
        const value = "9router::" + name;
        if (Array.isArray(all) && !all.includes(value)) { all.push(value); changed = true; }
      }
      for (const m of router.models) if (m.capability === "image" && m.script !== scripts.router) { m.script = scripts.router; changed = true; }
    }
    // video Muse gửi JSON (API ngoài không nhận multipart), tối đa 10 giây
    {
      const mu = channels.find((c) => c.id === "muse");
      if (mu) for (const m of mu.models || []) if (m.capability === "video" && m.script !== scripts.muse) { m.script = scripts.muse; changed = true; }
    }
    // Muse qua API ngoài (muse-remote.local.json): chỉnh kênh "muse" cho khớp
    const museRemote = ${JSON.stringify(museRemote())};
    if (museRemote) {
      const mu = channels.find((c) => c.id === "muse");
      if (mu) {
        if (mu.baseUrl !== museRemote.baseUrl) { mu.baseUrl = museRemote.baseUrl; changed = true; }
        if (mu.apiKey !== museRemote.apiKey) { mu.apiKey = museRemote.apiKey; changed = true; }
        if (mu.name !== "Muse (API ngoài)") { mu.name = "Muse (API ngoài)"; changed = true; }
      }
      if (data.state.config.proxyEnabled !== true) { data.state.config.proxyEnabled = true; changed = true; } // API ngoài không gửi CORS cho canvas: đi qua proxy cục bộ
    }
    for (const ch of channels) {
      if (ch.id !== "flow") continue;
      if (ch.name !== "Google Flow (tự động)") { ch.name = "Google Flow (tự động)"; changed = true; }
      // video chỉ còn Omni 1.2 Flash và Omni 1.1 Flash: bỏ các model Veo, thêm 1.1 nếu chưa có
      // tên dễ đọc: flow-omni-flash -> flow-omni-1.2-flash, flow-omni-flash-11 -> flow-omni-1.1-flash
      const ren = { "flow-omni-flash": "flow-omni-1.2-flash", "flow-omni-flash-11": "flow-omni-1.1-flash" };
      const models = ch.models || [];
      const kept = models.filter((m) => !String(m.name).startsWith("flow-veo"));
      for (const m of kept) if (ren[m.name]) { m.name = ren[m.name]; changed = true; }
      const base = kept.find((m) => m.name === "flow-omni-1.2-flash");
      if (base && !kept.some((m) => m.name === "flow-omni-1.1-flash")) kept.splice(kept.indexOf(base) + 1, 0, { ...base, name: "flow-omni-1.1-flash" });
      // Nano Banana 3: thêm vào cài đặt đã lưu nếu chưa có
      const img = kept.find((m) => m.capability === "image");
      if (img && !kept.some((m) => m.name === "flow-nano-banana-3")) kept.splice(kept.map((m) => m.capability).lastIndexOf("image") + 1, 0, { ...img, name: "flow-nano-banana-3" });
      if (img && Array.isArray(all) && !all.includes("flow::flow-nano-banana-3")) { all.push("flow::flow-nano-banana-3"); changed = true; }
      if (kept.length !== models.length || kept.some((m, i) => m !== models[i])) { ch.models = kept; changed = true; }
      // model mặc định đang trỏ tên cũ thì đổi theo
      for (const k of Object.keys(data.state.config)) {
        const v = data.state.config[k];
        if (typeof v === "string" && v.startsWith("flow::") && ren[v.slice(6)]) { data.state.config[k] = "flow::" + ren[v.slice(6)]; changed = true; }
      }
      for (const m of ch.models || []) {
        const s = scripts[m.capability];
        if (s && m.script !== s) { m.script = s; changed = true; }
      }
    }
    if (changed) localStorage.setItem(key, JSON.stringify(data));
    return changed;
  })()`).catch(() => false);
  if (changed) win.webContents.reload(); // store đọc lại cài đặt khi tải trang
}

async function main() {
  await startWebServer();
  flow.setup(app, { parallel: true, videoFallback: (job) => gemini.generateVideo(job) });
  gemini.setup(app.getPath("userData"), { parallel: true });
  startMuse2api();
  startVoiceStudio();
  startProxy();
  startCanvasAgent().catch((e) => console.error("canvas-agent:", e));
  buildMenu();
  win = new BrowserWindow({ width: 1440, height: 900, title: "Infinite Canvas Flow", autoHideMenuBar: true, backgroundColor: "#0a0a0a", webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  await win.loadURL(`http://127.0.0.1:${activeWebPort}`);
  await Promise.race([syncFlowScripts(), new Promise((r) => setTimeout(r, 8000))]).catch((e) => console.error("sync flow scripts:", e));
  console.log("[flow] đồng bộ script xong");
  connectCanvasAgent(false).catch((e) => console.error("canvas-agent connect:", e));
  // agent có thể chết (vd. tiến trình cũ còn sót lúc mở lại app) -> tự bật lại, không tải lại trang
  setInterval(() => agentReady().then((ok) => { if (!ok) startCanvasAgent().catch(() => {}); }), 30000);
}

if (gotSingleInstanceLock) {
  app.whenReady().then(main).catch((e) => { dialog.showErrorBox("Lỗi khởi động", String(e)); app.quit(); });
  app.on("window-all-closed", () => app.quit());
  let quitting = false;
  app.on("before-quit", (e) => {
    if (quitting) return;
    quitting = true;
    e.preventDefault();
    Promise.race([stopAll(), new Promise((r) => setTimeout(r, 6000))]).finally(() => app.exit(0));
  });
}

// Điều khiển Google Flow bằng Brave/Chrome/Edge THẬT (profile riêng, đăng nhập một lần) qua cổng debug.
// Google chặn đăng nhập trong cửa sổ Electron nên không dùng được BrowserWindow.
// Không dùng FlowKit/Python/extension: main process nạp flow-page-driver.js vào trang Flow,
// điền prompt/ảnh/cài đặt, bấm tạo, đợi video rồi tải về cho canvas.
const { ipcMain, dialog } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { cleanTabs } = require("./clean-tabs");
const { createFlowPool } = require("./flow-pool");
const { lockAccount } = require("./account-lock");
const { parseReset, resetPassed } = require("./flow-reset");

const DEBUG_PORT = 9333; // tài khoản đầu; tài khoản thêm sau có cổng riêng (9340 trở đi) để mở nhiều cửa sổ cùng lúc
let pin = process.env.FLOW_ACCOUNT || ""; // chỉ dùng đúng một tài khoản (chạy song song)
const pinned = () => pin;
const debugPort = () => acct()?.port || DEBUG_PORT;
const HOME = "https://flow.google.com/";
const BROWSERS = [
  process.env.FLOW_BROWSER,
  path.join(process.env.LOCALAPPDATA || "", "BraveSoftware/Brave-Browser/Application/brave.exe"),
  "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
  "C:/Program Files (x86)/BraveSoftware/Brave-Browser/Application/brave.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  path.join(process.env.LOCALAPPDATA || "", "Google/Chrome/Application/chrome.exe"),
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);

let userData = "";
let configPath = "";
// Nhiều tài khoản Google: mỗi tài khoản có profile trình duyệt riêng (đăng nhập riêng) và project Flow riêng.
// store = { accounts: [{ id, name, profile, projectId }], active: id }
let store = { accounts: [], active: "" };
let onChange = () => {};
const acct = () => store.accounts.find((a) => a.id === store.active) || store.accounts[0];
// config.projectId luôn là project của tài khoản đang dùng
const config = {
  get projectId() { return acct()?.projectId || ""; },
  set projectId(v) { if (acct()) acct().projectId = v; },
};
let child = null;
let childPid = null;
let browser = null; // puppeteer Browser
let queue = Promise.resolve();
let pageDriverSrc = "";
let pool = null; // chỉ app bật: chia việc cho nhiều tài khoản chạy song song
const workers = new Map(); // id tài khoản -> bản driver riêng (trình duyệt, trạng thái riêng)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const loadConfig = () => {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(configPath, "utf8")); } catch { if (store.accounts.length) return; } // đang bị ghi dở: giữ bản trong bộ nhớ
  if (Array.isArray(raw.accounts) && raw.accounts.length) store = { accounts: raw.accounts, active: raw.active, minCredits: raw.minCredits, maxParallel: raw.maxParallel };
  else store = { accounts: [{ id: "a1", name: "Tài khoản 1", profile: "flow-browser-profile", projectId: raw.projectId || "" }], active: "a1", minCredits: raw.minCredits }; // bản cũ: một tài khoản
  if (!acct() || acct().id !== store.active) store.active = store.accounts[0].id;
  let next = Math.max(9339, ...store.accounts.map((a) => a.port || 0));
  let added = false;
  store.accounts.forEach((a, i) => { if (!a.port) { a.port = i === 0 ? DEBUG_PORT : ++next; added = true; } });
  if (pinned()) {
    const a = store.accounts.find((x) => [x.id, x.name, x.email].includes(pinned()));
    if (!a) throw new Error("Không có tài khoản Flow: " + pinned());
    store.active = a.id;
  } else if (added && raw.accounts) saveConfig();
};
const saveConfig = () => {
  try {
    let out = store;
    if (pinned()) { // nhiều tiến trình cùng ghi: chỉ cập nhật tài khoản của mình, giữ nguyên phần còn lại
      const disk = JSON.parse(fs.readFileSync(configPath, "utf8"));
      out = { ...disk, accounts: disk.accounts.map((a) => (a.id === store.active ? { ...a, ...acct() } : a)) };
    }
    fs.writeFileSync(configPath, JSON.stringify(out, null, 2));
  } catch {}
};

// nhiều tài khoản chạy cùng lúc cùng ghi một tệp: luôn đọc lại, sửa, rồi ghi
const mutate = (fn) => { loadConfig(); fn(); saveConfig(); };

async function debugAlive() {
  try { const r = await fetch(`http://127.0.0.1:${debugPort()}/json/version`, { signal: AbortSignal.timeout(1500) }); return r.ok ? await r.json() : null; } catch { return null; }
}

// Trình duyệt do app mở là cửa sổ thật (profile riêng đã đăng nhập). Chế độ headless bị Flow từ chối nên không dùng mặc định.
let mode = null; // "headless" | "visible" | null (trình duyệt không do app mở)
let browserAccount = null; // tài khoản của trình duyệt do app mở

async function stopOwnBrowser() {
  detachOtherAccount();
  // flow-cli.js: cửa sổ Flow có thể do lần chạy trước mở (chưa kết nối). Phải kết nối rồi đóng, kẻo đổi tài khoản mà vẫn dùng profile cũ.
  const info = !(browser && browser.connected) && (await debugAlive());
  if (info) {
    try {
      const mod = await import("puppeteer-core");
      const puppeteer = mod.default && mod.default.connect ? mod.default : mod;
      browser = await puppeteer.connect({ browserWSEndpoint: info.webSocketDebuggerUrl, defaultViewport: null });
    } catch {}
  }
  try { await browser?.close(); } catch {}
  browser = null;
  if (child) { try { child.kill(); } catch {} child = null; }
  for (let i = 0; i < 20 && (await debugAlive()); i++) await sleep(300);
  mode = null;
}

async function launchBrowser(visible) {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Không tìm thấy Brave/Chrome/Edge. Cài một trình duyệt Chromium hoặc đặt biến FLOW_BROWSER trỏ tới chrome.exe.");
  const profile = path.join(userData, acct().profile);
  browserAccount = acct().id;
  fs.mkdirSync(profile, { recursive: true });
  const start = config.projectId ? `${HOME}project/${config.projectId}` : HOME;
  child = spawn(exe, [
    `--remote-debugging-port=${debugPort()}`, "--remote-debugging-address=127.0.0.1", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--window-size=1280,860",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-features=CalculateNativeWinOcclusion",
    ...(visible ? [] : ["--headless=new", "--disable-gpu", "--mute-audio"]),
    start,
  ], { detached: visible, stdio: "ignore" }); // cửa sổ thật phải còn lại khi lệnh/app kết thúc
  childPid = child.pid || null;
  if (visible) child.unref();
  const me = child;
  me.on("exit", () => {
    if (child === me) { child = null; childPid = null; browser = null; mode = null; }
    else if (childPid === me.pid) { childPid = null; }
  });
  mode = visible ? "visible" : "headless";
  let info = null;
  for (let i = 0; i < 40 && !(info = await debugAlive()); i++) await sleep(500);
  if (!info) throw new Error("Không mở được trình duyệt Flow (cổng debug " + debugPort() + ").");
  await cleanTabs(debugPort(), start);
  return info;
}

// đang nối với cửa sổ của tài khoản khác: chỉ ngắt, để cửa sổ đó mở
function detachOtherAccount() {
  if (!browserAccount || browserAccount === acct().id) return;
  try { browser?.disconnect(); } catch {}
  browser = null; child = null; mode = null; browserAccount = null;
}

async function ensureBrowser({ visible = true } = {}) {
  detachOtherAccount();
  // Flow từ chối trình duyệt ẩn (coi là hoạt động bất thường) → luôn dùng cửa sổ thật; bạn có thể thu nhỏ nó.
  if (visible && mode === "headless") await stopOwnBrowser(); // đổi sang cửa sổ thật để đăng nhập
  if (browser && browser.connected) return browser;
  let info = await debugAlive();
  if (!info) info = await launchBrowser(visible);
  const mod = await import("puppeteer-core"); // ES Module: không dùng được require()
  const puppeteer = mod.default && mod.default.connect ? mod.default : mod;
  browser = await puppeteer.connect({ browserWSEndpoint: info.webSocketDebuggerUrl, defaultViewport: null });
  browserAccount = acct().id;
  browser.on("disconnected", () => { browser = null; });
  // nhớ project ngay khi bạn mở một project trong cửa sổ Flow (không cần đợi lần tạo tiếp theo)
  browser.on("targetchanged", (t) => {
    const id = projectOf(t.url());
    if (id && id !== config.projectId) mutate(() => { config.projectId = id; });
  });
  return browser;
}

const uaFixed = new WeakSet();
async function fixHeadlessUA(page) {
  if (mode !== "headless" || uaFixed.has(page)) return;
  uaFixed.add(page);
  try { await page.setUserAgent((await page.browser().userAgent()).replace("HeadlessChrome", "Chrome")); } catch {}
}

const projectOf = (url) => (String(url).match(/flow\.google\.com\/project\/([0-9a-f-]{36})/) || [])[1];

async function flowPage(create, opts) {
  const b = await ensureBrowser(opts);
  const pages = await b.pages();
  let page = pages.find((p) => projectOf(p.url()) && (!config.projectId || projectOf(p.url()) === config.projectId))
    || pages.find((p) => /flow\.google\.com/.test(p.url()));
  if (!page && create) { page = await b.newPage(); await fixHeadlessUA(page); await page.goto(config.projectId ? `${HOME}project/${config.projectId}` : HOME).catch(() => {}); }
  if (page) await fixHeadlessUA(page);
  const id = page && projectOf(page.url());
  if (id && id !== config.projectId) mutate(() => { config.projectId = id; });
  return page || null;
}

// mở cửa sổ thật (để đăng nhập Google / chọn project)
async function show() {
  const page = await flowPage(true, { visible: true });
  await page.bringToFront();
  return true;
}

async function ensureProjectPage() {
  let page = await flowPage(false);
  if (!config.projectId && !(page && projectOf(page.url()))) {
    await show().catch(() => {});
    throw new Error("Chưa chọn project Flow: trong cửa sổ Chrome vừa mở, đăng nhập Google rồi mở một project, sau đó tạo lại.");
  }
  if (!page) page = await flowPage(true);
  const target = `${HOME}project/${config.projectId}`;
  if (!page.url().startsWith(target) || /\/edit\//.test(page.url())) await page.goto(target, { waitUntil: "domcontentloaded" }).catch(() => {});
  for (let i = 0; i < 60; i++) {
    if (/accounts\.google\.com/.test(page.url())) { await show().catch(() => {}); throw new Error("Cần đăng nhập Google trong cửa sổ trình duyệt vừa hiện ra, rồi tạo lại."); }
    if (await page.evaluate(`!!document.querySelector('.ProseMirror')`).catch(() => false)) return page;
    await sleep(500);
  }
  await show().catch(() => {});
  throw new Error("Trang Flow không có ô nhập prompt (kiểm tra project/đăng nhập trong cửa sổ trình duyệt vừa hiện ra).");
}

async function inject(page) {
  pageDriverSrc = fs.readFileSync(path.join(__dirname, "flow-page-driver.js"), "utf8"); // đọc lại mỗi lần: sửa driver không cần mở lại app
  await page.evaluate(pageDriverSrc);
}

// Ảnh tải về có phải chính một ảnh tham chiếu đã gửi lên không (Flow có thể hiện ảnh tham chiếu trong lưới).
// Trong Electron so điểm ảnh thu nhỏ 32x18 (chịu được nén lại); ngoài Electron (CLI) chỉ so trùng byte.
function matchesReference(buf, images) {
  if (!buf || !images?.length) return "";
  let nativeImage = null;
  try { nativeImage = require("electron").nativeImage || null; } catch { /* CLI */ }
  const thumb = (b) => {
    const im = nativeImage.createFromBuffer(b);
    if (im.isEmpty()) return null;
    const { width, height } = im.getSize();
    return { ar: width / height, px: im.resize({ width: 32, height: 18, quality: "good" }).toBitmap() };
  };
  let mine = null;
  for (const im of images) {
    if (!im?.base64) continue;
    const ref = Buffer.from(im.base64, "base64");
    if (ref.equals(buf)) return im.name || "?";
    if (!nativeImage) continue;
    try {
      mine = mine || thumb(buf);
      const other = thumb(ref);
      if (!mine || !other || Math.abs(mine.ar - other.ar) > 0.02 || mine.px.length !== other.px.length) continue;
      let sum = 0;
      for (let i = 0; i < mine.px.length; i++) if (i % 4 !== 3) sum += Math.abs(mine.px[i] - other.px[i]);
      if (sum / (mine.px.length * 0.75) < 6) return im.name || "?";
    } catch { /* ảnh lạ: bỏ qua phép so */ }
  }
  return "";
}

// link video là flow.google.com/asb/... cần cookie phiên; fetch trong trang bị chặn nên tải từ Node kèm cookie của trình duyệt
async function downloadVideo(page, url) {
  const cookies = await page.cookies(url);
  const headers = { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; "), Referer: HOME, "User-Agent": await page.browser().userAgent() };
  // ảnh trên lưới có đuôi "=s512-rw" (bản thu nhỏ cạnh dài 512); "=s0" trả đúng bản gốc
  const original = url.replace(/=s\d+(-[a-z]+)*$/i, "=s0");
  let res = await fetch(original, { headers });
  if (!res.ok && original !== url) {
    console.log(`[flow] không tải được ảnh gốc (HTTP ${res.status}), lấy bản thu nhỏ`);
    res = await fetch(url, { headers });
  }
  if (!res.ok) throw new Error("Tải ảnh thất bại: HTTP " + res.status);
  return { data: Buffer.from(await res.arrayBuffer()), mime: res.headers.get("content-type") || "video/mp4" };
}

// Ảnh thu nhỏ của ô video chỉ là JPEG, không phải video. Lấy mp4 thật bằng nút "Tải xuống" của Flow (chọn 720p/kích thước gốc),
// như người dùng bấm tay: mở video → Tải xuống → chọn chất lượng → đợi tệp về thư mục tạm.
async function downloadVideoViaUi(page, key, baseline = []) {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "flow-dl-"));
  const cdp = await browser.target().createCDPSession();
  await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  try {
    const opened = await page.evaluate(`(() => {
      const norm = (u) => String(u || '').split('?')[0].replace(/=[\\w,-]*$/, '');
      const media = (x) => x.querySelector('img.thumbnail') || x.querySelector('video');
      const k = (x) => { const m = media(x); return norm(m && (m.currentSrc || m.src)); };
      const tiles = [...document.querySelectorAll('flow-video-tile')].filter((x) => k(x) && !/\\b\\d{1,3}%/.test(x.innerText));
      const base = ${JSON.stringify(baseline.map((u) => String(u).split("?")[0].replace(/=[\w,-]*$/, "")))};
      // địa chỉ ảnh thu nhỏ có thể đổi sau khi phát hiện: nếu không khớp thì lấy ô mới nhất chưa có từ trước
      const t = tiles.find((x) => k(x) === ${JSON.stringify(key)}) || tiles.find((x) => !base.includes(k(x))) || tiles[0];
      const i = t && media(t); if (!i) return false; i.click(); return true; })()`);
    if (!opened) throw new Error("Không tìm thấy ô video vừa tạo trên trang Flow.");
    for (let i = 0; i < 40 && !/\/edit\//.test(page.url()); i++) await sleep(500);
    const dlBtn = `button[aria-label="Tải nội dung nghe nhìn xuống"]`;
    for (let i = 0; i < 40 && !(await page.evaluate(`!!document.querySelector('${dlBtn}')`)); i++) await sleep(500);
    await page.evaluate(`document.querySelector('${dlBtn}').click()`);
    await sleep(1200);
    const picked = await page.evaluate(`(() => {
      // chọn đúng bản GỐC (đúng độ phân giải đã tạo): so khớp chữ sau khi chuẩn hóa Unicode; bỏ ảnh GIF và bản "đã tăng độ phân giải"
      const n = (x) => String(x.innerText).normalize('NFC');
      const items = [...document.querySelectorAll('flow-menu-item')].filter((x) => x.getBoundingClientRect().width);
      const it = items.find((x) => /gốc|original/i.test(n(x))) || items.find((x) => !/GIF|tăng|upscal/i.test(n(x)));
      const b = it && (it.querySelector('button') || it); if (!b) return false; b.click(); return true; })()`);
    if (!picked) throw new Error("Không thấy lựa chọn chất lượng khi tải video từ Flow.");
    for (let i = 0; i < 240; i++) {
      await sleep(500);
      const f = fs.readdirSync(dir).filter((n) => !n.endsWith(".crdownload"));
      if (f.length && !fs.readdirSync(dir).some((n) => n.endsWith(".crdownload"))) {
        await sleep(300);
        return { data: fs.readFileSync(path.join(dir, f[0])), mime: "video/mp4" };
      }
    }
    throw new Error("Hết thời gian chờ tải video từ Flow.");
  } finally {
    try { await cdp.detach(); } catch {}
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    await page.goto(`${HOME}project/${config.projectId}`, { waitUntil: "domcontentloaded" }).catch(() => {}); // về trang project cho lần tạo sau
  }
}

const NEEDS_USER = /captcha|google\.com\/sorry|unusual activity|hoạt động bất thường|Cần đăng nhập|accounts\.google|xác minh|không đủ điểm|hết điểm|Chưa chọn project|Không tìm thấy Brave|vi phạm|policy|chính sách|từ chối|Tất cả tài khoản Flow/i;
const FALLBACK_TO_GEMINI = /unusual activity|hoạt động bất thường|không đủ điểm|hết điểm|mức dừng|Tất cả tài khoản Flow|Không còn tài khoản Flow/i;
const NO_FALLBACK = /captcha|google\.com\/sorry|Cần đăng nhập|accounts\.google|xác minh|vi phạm|policy|chính sách|từ chối/i;
let videoFallback = null;

async function createNewProject() {
  const oldId = config.projectId || "";
  const page = await flowPage(true, { visible: true });
  await page.goto(HOME, { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.bringToFront().catch(() => {});
  if (/accounts\.google\.com|google\.com\/sorry/i.test(page.url())) {
    throw new Error("Cần đăng nhập Google / xác minh trong cửa sổ trình duyệt Flow.");
  }
  let clicked = false;
  for (let i = 0; i < 30 && !clicked; i++) {
    if (/accounts\.google\.com|google\.com\/sorry/i.test(page.url())) {
      throw new Error("Cần đăng nhập Google / xác minh trong cửa sổ trình duyệt Flow.");
    }
    clicked = await page.evaluate(() => {
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const btns = [...document.querySelectorAll("button, a")].filter(visible);
      const primary = btns.find((b) => /Dự án mới|New project|Tạo dự án/i.test((b.innerText || "") + " " + (b.getAttribute("aria-label") || "")));
      const fallback = btns.find((b) => /\badd\b/i.test((b.innerText || "") + " " + (b.getAttribute("aria-label") || "")));
      const target = primary || fallback;
      if (!target) return false;
      target.click();
      return true;
    }).catch(() => false);
    if (!clicked) await sleep(500);
  }
  if (!clicked) {
    console.warn("[flow] không thấy nút tạo project mới, giữ project hiện tại");
    return false;
  }
  let newId = "";
  for (let i = 0; i < 40 && !newId; i++) {
    await sleep(500);
    if (/accounts\.google\.com|google\.com\/sorry/i.test(page.url())) {
      throw new Error("Cần đăng nhập Google / xác minh trong cửa sổ trình duyệt Flow.");
    }
    const id = projectOf(page.url());
    if (id && id !== oldId) newId = id;
  }
  if (!newId) {
    console.warn("[flow] không nhận được UUID project mới, giữ project hiện tại");
    return false;
  }
  mutate(() => { config.projectId = newId; });
  console.log(`[flow] đã tạo project mới: ${newId}`);
  for (let i = 0; i < 40; i++) {
    if (/accounts\.google\.com|google\.com\/sorry/i.test(page.url())) {
      throw new Error("Cần đăng nhập Google / xác minh trong cửa sổ trình duyệt Flow.");
    }
    if (await page.evaluate(`!!document.querySelector('.ProseMirror')`).catch(() => false)) return true;
    await sleep(500);
  }
  return true;
}

async function generateOnce(job, onProgress) {
  const tag = `[flow] ${job.kind}`;
  console.log(`${tag}: bắt đầu`);
  const page = await pickAccountWithCredits(job); // kiểm tra điểm, thiếu thì tự đổi tài khoản
  console.log(`${tag}: đã vào trang project (${mode || "trình duyệt có sẵn"})`);
  await page.bringToFront().catch(() => {}); // cửa sổ bị thu nhỏ/che thì trang Flow ở trạng thái "ẩn" và bỏ qua cú bấm tạo
  await closeAccountMenu(page); // chắc chắn không còn menu nào phủ lên trang
  await inject(page);
  const sub = await page.evaluate(`window.__flowUi.submit(${JSON.stringify({ ...job, trustedClick: true })}).catch((e) => ({ error: String(e.message || e), log: window.__flowUi.log.slice(-15) }))`);
  if (sub.error) { console.log(`${tag}: lỗi khi điền form: ${sub.error}`); throw new Error(sub.error + (sub.log?.length ? "\n" + sub.log.join("\n") : "")); }
  if (sub.clickAt) {
    await page.bringToFront().catch(() => {});
    // vị trí nút tạo lấy lại ngay trước khi bấm (bảng cài đặt/bố cục có thể đã đổi); lệch thì thử lại vài lần
    const clickGenerate = async () => {
      let pt = sub.clickAt;
      for (let k = 0; k < 4; k++) {
        const p = await page.evaluate(`window.__flowUi.generatePoint()`).catch(() => null);
        if (p && !p.error) { pt = { x: p.x, y: p.y }; if (p.ok) break; }
        await sleep(500);
      }
      await page.mouse.click(pt.x, pt.y); // chuột thật: Flow mới nhận
    };
    await clickGenerate();
    sub.t0 = Date.now();
    // Flow nhận lệnh khi ô nhập được xóa hoặc xuất hiện ô đang chạy (NN%). Chờ tới 12 giây, bấm lại một lần nếu sau 6 giây vẫn chưa có gì.
    const probe = `(() => {
      const e = document.querySelector('.ProseMirror');
      const filled = !!(e && e.innerText.trim());
      const running = [...document.querySelectorAll('flow-video-tile, cdk-virtual-scroll-viewport')].some((t) => /\\b\\d{1,3}%/.test(t.innerText || ''));
      const dialog = (document.querySelector('.cdk-overlay-container')?.innerText || '').trim().slice(0, 200);
      return { filled, running, dialog };
    })()`;
    let accepted = false, last = null, reclicked = false;
    for (let i = 0; i < 24 && !accepted; i++) {
      await sleep(500);
      last = await page.evaluate(probe).catch(() => null);
      if (last && (!last.filled || last.running)) accepted = true;
      else if (i === 11 && !reclicked && last?.filled) { reclicked = true; await clickGenerate(); }
    }
    if (!accepted) throw new Error("Flow không nhận lệnh tạo (ô nhập vẫn còn nội dung sau khi bấm). Kiểm tra credit/giới hạn của Flow." + (last?.dialog ? " Flow hiện: " + last.dialog.replace(/\s+/g, " ") : ""));
  }
  console.log(`${tag}: đã bấm tạo, đang đợi Flow`);
  const timeoutMs = (job.timeoutMin || 10) * 60 * 1000;
  const t0 = Date.now();
  for (;;) {
    await sleep(5000);
    if (Date.now() - t0 > timeoutMs) throw new Error("Hết thời gian chờ video từ Flow.");
    await inject(page).catch(() => {}); // trang có thể đã tải lại
    const st = await page.evaluate(`window.__flowUi.poll(${JSON.stringify({ baseline: sub.baseline, ignore: sub.ignore || [], expect: sub.expect, t0: sub.t0, kind: sub.kind })})`).catch(() => null);
    if (!st) continue;
    onProgress?.(st);
    if (st.state === "failed") throw new Error("Flow báo lỗi: " + (st.error || "không rõ"));
    if (st.state === "done") {
      if (job.kind === "image") await sleep(2500); // để ảnh tải đủ độ phân giải trước khi lấy
      console.log(`${tag}: xong, tải ${Math.min(st.videos.length, job.count || 1)} tệp`);
      const out = [];
      let echoed = false;
      try {
        for (const v of st.videos.slice(0, job.count || 1)) {
          if (job.kind !== "image") { out.push(await downloadVideoViaUi(page, v.id, sub.baseline)); continue; }
          const img = await downloadVideo(page, v.url);
          const ref = matchesReference(img.data, job.images);
          if (ref) {
            // ảnh "kết quả" thật ra là ảnh tham chiếu vừa tải lên: bỏ qua và đợi tiếp ảnh do lệnh này tạo
            console.log(`[flow] ảnh nhặt được trùng ảnh tham chiếu "${ref}" -> bỏ qua, đợi ảnh thật`);
            sub.ignore = [...(sub.ignore || []), v.url];
            echoed = true;
            break;
          }
          out.push(img);
        }
      } catch (e) { e.stage = "download"; throw e; } // Flow đã tạo xong: chỉ được tải lại, không tạo lại
      if (echoed) {
        if ((sub.ignore || []).length > 4) throw new Error("Flow chỉ trả lại ảnh tham chiếu, không thấy ảnh mới được tạo.");
        continue;
      }
      if (job.kind === "video") {
        const left = await refreshCredits(page).catch(() => null); // cập nhật điểm còn lại (hiện trên menu)
        if (minCredits("video") > 0 && left != null && left <= minCredits("video")) {
          console.log(`[flow] ${acct()?.name || ""} đã chạm mức điểm dừng video (${left} ≤ ${minCredits("video")}) -> đóng trình duyệt Flow`);
          await stopOwnBrowser().catch(() => {});
        }
      } else {
        refreshCredits(page).catch(() => {}); // cập nhật điểm còn lại (hiện trên menu)
      }
      return out; // [{data, mime}]
    }
  }
}

async function generate(job, onProgress) {
  const maxRetries = Math.max(0, job.retries ?? 2);
  for (let attempt = 1; ; attempt++) {
    try {
      return await generateOnce(job, onProgress);
    } catch (e) {
      const msg = String(e?.message || e);
      if (e?.stage === "download") {
        await stopOwnBrowser().catch(() => {});
        if (job.kind === "video") {
          try {
            return [await fetchVideo(0)];
          } catch (fe) {
            throw new Error(`Video đã tạo trên Flow nhưng không tải được (${fe.message || fe}). Dùng --fetch 1 để lấy lại, đừng tạo lại.`);
          }
        }
        throw e;
      }
      if (/unusual activity|hoạt động bất thường/i.test(msg)) await stopOwnBrowser().catch(() => {});
      if (NEEDS_USER.test(msg)) throw e;
      if (attempt > maxRetries) throw e;
      console.log(`[flow] ${job.kind} lỗi lần ${attempt}/${maxRetries + 1}: ${msg.split("\n")[0]} -> đóng trình duyệt, tạo project mới, thử lại sau ${3 * attempt}s`);
      await stopOwnBrowser().catch(() => {});
      await sleep(3000 * attempt);
      await createNewProject().catch((ce) => {
        if (NEEDS_USER.test(String(ce?.message || ce))) throw ce;
        console.warn("[flow] tạo project mới thất bại:", ce?.message || ce);
      });
    }
  }
}

// bản driver dùng cho đúng một tài khoản, chạy song song với các bản khác
function init(dir, accountId) {
  userData = dir;
  configPath = path.join(userData, "flow-driver.json");
  pin = accountId;
  loadConfig();
}

function workerFor(id) {
  if (!workers.has(id)) {
    const file = require.resolve("./flow-driver");
    const cached = require.cache[file];
    delete require.cache[file]; // nạp một bản mới: biến trạng thái tách biệt
    const worker = require(file);
    require.cache[file] = cached;
    worker.init(userData, id);
    workers.set(id, worker);
  }
  return workers.get(id);
}

async function runOnAccount(id, job) {
  const release = lockAccount(userData, "flow-" + id); // trùng khoá với flow-cli/ai-batch
  try {
    return await workerFor(id).generateAs(job);
  } finally {
    release();
    onChange();
  }
}
const generateAs = (job) => { loadConfig(); return generate(job); };

// tài khoản đã có project (và đủ điểm đã lưu nếu lọc theo kind), tài khoản đang chọn đứng đầu
function readyAccounts(kind) {
  loadConfig();
  return store.accounts
    .filter((a) => a.projectId && (!kind || hasEnoughCachedCredits(a, kind)))
    .sort((a, b) => (b.id === store.active) - (a.id === store.active))
    .map((a) => a.id);
}
const hasAnyProject = () => { loadConfig(); return store.accounts.some((a) => a.projectId); };
const maxParallel = () => store.maxParallel || 2;

function setup(app, { parallel = false, videoFallback: onVideoFallback = null } = {}) {
  userData = app.getPath("userData");
  configPath = path.join(userData, "flow-driver.json");
  videoFallback = onVideoFallback;
  loadConfig();
  if (parallel && !pinned()) pool = createFlowPool({ accounts: (job) => readyAccounts(job?.kind), limit: maxParallel, run: runOnAccount });

  ipcMain.handle("flow:status", async () => {
    loadConfig();
    const alive = !!(await debugAlive());
    const page = alive ? await flowPage(false).catch(() => null) : null;
    return { account: acct().name, accounts: store.accounts.map((a) => ({ id: a.id, name: a.name, email: a.email || "", credits: a.credits ?? null, creditsAt: a.creditsAt || null, resetAt: a.resetAt || null, resetText: a.resetText || "", active: a.id === store.active, hasProject: !!a.projectId })), projectId: config.projectId || "", browserOpen: alive, onFlow: !!page, loggedIn: page ? !/accounts\.google\.com/.test(page.url()) : null };
  });
  ipcMain.handle("flow:accounts", () => status());
  ipcMain.handle("flow:switch-account", (_e, id) => switchAccount(id).then(status));
  ipcMain.handle("flow:add-account", () => addAccount().then(status));
  ipcMain.handle("flow:remove-account", (_e, id) => removeAccount(id).then(status));
  ipcMain.handle("flow:rename-account", (_e, id, name) => { renameAccount(id, name); return status(); });
  ipcMain.handle("flow:open-account", (_e, id) => openAccount(id).then(status));
  ipcMain.handle("flow:refresh-credits", () => refreshAllCredits().then(status));
  ipcMain.handle("flow:set-min-credits", (_e, n) => { setMinCredits(n); return status(); });
  ipcMain.handle("flow:set-max-parallel", (_e, n) => { setMaxParallel(n); return status(); });
  ipcMain.handle("flow:show", () => show().catch((e) => { dialog.showErrorBox("Flow", String(e.message || e)); return false; }));
  // job: {prompt, model, mode, aspect, resolution, seconds, count, images:[{base64,mime,name}]}
  const serial = (job) => { const p = queue.then(() => generate(job)); queue = p.catch(() => {}); return p; };
  async function tryGeminiVideoFallback(job, reason) {
    if (typeof videoFallback !== "function") return null;
    console.log(`[flow] video gặp "${String(reason).split("\n")[0]}" -> chuyển dự phòng sang Gemini web`);
    try {
      const fb = await videoFallback({
        prompt: job.prompt,
        aspect: job.aspect === "portrait" ? "9:16" : "16:9",
        images: job.images || [],
        timeoutMin: job.timeoutMin,
      });
      if (fb && fb.ok && fb.data) {
        return { ok: true, fallback: "gemini-web", items: [{ data: fb.data, mime: fb.mime }], data: fb.data, mime: fb.mime };
      }
      return { ok: false, error: `${reason}\n[Chuyển dự phòng Gemini web thất bại]: ${fb?.error || "Không rõ lỗi"}` };
    } catch (fe) {
      return { ok: false, error: `${reason}\n[Chuyển dự phòng Gemini web thất bại]: ${String(fe?.message || fe)}` };
    }
  }
  const enqueue = (kind) => async (_e, job) => {
    if (pool && hasAnyProject() && readyAccounts(kind).length === 0) {
      const msg = `Tất cả tài khoản Flow đều không đủ điểm tạo video (mức dừng ≤ ${minCredits(kind)} điểm). Tạo ảnh vẫn dùng bình thường.`;
      if (kind === "video") {
        const fb = await tryGeminiVideoFallback(job, msg);
        if (fb) return fb;
      }
      return { ok: false, error: msg };
    }
    // chưa tài khoản nào có project: đi đường cũ để mở cửa sổ và báo người dùng chọn project
    const p = pool && readyAccounts(kind).length ? pool.submit({ ...job, kind }) : serial({ ...job, kind });
    try {
      const items = await p;
      return { ok: true, items, data: items[0].data, mime: items[0].mime };
    } catch (e) {
      const msg = String(e?.message || e);
      if (kind === "video" && !e?.stage && !NO_FALLBACK.test(msg) && FALLBACK_TO_GEMINI.test(msg)) {
        const fb = await tryGeminiVideoFallback(job, msg);
        if (fb) return fb;
      }
      return { ok: false, error: msg, stage: e?.stage };
    }
  };
  ipcMain.handle("flow:generate-video", enqueue("video"));
  // job: {prompt, model, ratio, quality, count, images:[{base64,mime,name}]} -> items:[{data,mime}]
  ipcMain.handle("flow:generate-image", enqueue("image"));
}

// ───────── Điểm (tín dụng) của tài khoản ─────────
// Điểm nằm trong menu tài khoản Google ở góc phải Flow ("1.038 tín dụng Google Flow").
// Menu tài khoản mà để mở sẽ phủ lên trang và nuốt cú bấm nút tạo: phải đóng hẳn (nút "close"; Escape không đủ)
async function closeAccountMenu(page) {
  const isOpen = () => page.evaluate(() => /Đăng xuất khỏi mọi tài khoản|Sign out of all accounts|Quản lý gói thuê bao|Manage subscription/.test(document.body.innerText)).catch(() => false);
  for (let i = 0; i < 5 && (await isOpen()); i++) {
    await page.evaluate(() => {
      const c = [...document.querySelectorAll("button")].find((x) => x.innerText.trim() === "close" || /^(Đóng|Close)$/i.test(x.getAttribute("aria-label") || ""));
      if (c) c.click();
    }).catch(() => {});
    await sleep(500);
    if (await isOpen()) await page.keyboard.press("Escape").catch(() => {});
  }
}

async function readCreditsOnPage(page) {
  const label = await page.evaluate(() => {
    const b = [...document.querySelectorAll("a,button")].find((x) => /^(Tài khoản Google|Google Account)/i.test(x.getAttribute("aria-label") || ""));
    if (!b) return null;
    b.click();
    return b.getAttribute("aria-label");
  }).catch(() => null);
  if (!label) return null;
  let m = null, body = "";
  for (let i = 0; i < 12 && !m; i++) {
    await sleep(400);
    const t = (body = await page.evaluate(() => document.body.innerText).catch(() => ""));
    m = t.match(/(\d[\d.,]*)\s*(?:tín dụng|credits?)/i);
  }
  await closeAccountMenu(page);
  if (!m) return null;
  return { credits: parseInt(m[1].replace(/[.,]/g, ""), 10), reset: parseReset(body), email: (label.match(/\(([^)\s]+@[^)\s]+)\)/) || [])[1] || "" };
}

// đọc điểm của tài khoản đang dùng và lưu lại (hiện trên menu); không có nút tài khoản ở trang hiện tại thì ghé trang chủ Flow rồi quay lại
async function refreshCredits(page) {
  try {
    let r = await readCreditsOnPage(page);
    if (!r) {
      const back = page.url();
      await page.goto(HOME, { waitUntil: "domcontentloaded" }).catch(() => {});
      await sleep(4000);
      r = await readCreditsOnPage(page);
      if (back && back !== page.url()) await page.goto(back, { waitUntil: "domcontentloaded" }).catch(() => {});
    }
    if (!r) return null;
    loadConfig();
    const a = acct();
    a.credits = r.credits; a.creditsAt = Date.now();
    a.resetAt = r.reset?.at ?? null; a.resetText = r.reset?.text || "";
    if (r.email) { a.email = r.email; if (/^Tài khoản \d+$/.test(a.name)) a.name = r.email; } // đặt tên theo email để dễ nhận ra
    saveConfig(); onChange();
    console.log(`[flow] điểm ${a.name}: ${r.credits}`);
    return r.credits;
  } catch (e) { console.log("[flow] không đọc được điểm: " + (e.message || e)); return null; }
}

// Tạo ảnh không cần ngưỡng điểm (0); video dừng khi điểm <= minCredits.video (mặc định 50, cần > minCredits.video)
const minCredits = (kind) => (kind === "image" ? 0 : (store.minCredits?.video ?? 50));

function hasEnoughCachedCredits(a, kind) {
  const need = minCredits(kind);
  return need <= 0 || a.credits == null || a.credits > need || resetPassed(a);
}

// chọn tài khoản còn đủ điểm: thử tài khoản đang dùng trước, thiếu điểm thì lần lượt đổi sang tài khoản khác đã có project
async function pickAccountWithCredits(job) {
  const need = minCredits(job.kind);
  const original = store.active;
  const order = pinned() ? [original] : [original, ...store.accounts.map((a) => a.id).filter((id) => id !== original)];
  const notes = [];
  for (const id of order) {
    const a = store.accounts.find((x) => x.id === id);
    if (!a) continue;
    if (id !== store.active && !a.projectId) { notes.push(`${a.name}: chưa chọn project`); continue; }
    if (!hasEnoughCachedCredits(a, job.kind)) { notes.push(`${a.name}: còn ${a.credits} điểm (≤ ${need})`); continue; }
    if (id !== store.active) {
      mutate(() => { store.active = id; });
      await stopOwnBrowser();
      onChange();
      console.log(`[flow] đổi sang ${a.name}`);
    }
    if (need <= 0) return await ensureProjectPage();
    const page = await ensureProjectPage();
    const credits = await refreshCredits(page);
    if (credits == null || credits > need) return await ensureProjectPage(); // đọc không được thì cứ chạy, nếu hết điểm Flow sẽ tự báo. Đọc điểm có thể đã chuyển trang: đợi ô nhập sẵn sàng
    notes.push(`${a.name}: còn ${credits} điểm (≤ ${need})`);
    await stopOwnBrowser();
  }
  if (!pinned() && store.active !== original) { mutate(() => { store.active = original; }); onChange(); }
  throw new Error(`Tất cả tài khoản Flow đều không đủ điểm: cần > ${need} (mức dừng ≤ ${need}). ${notes.join("; ")}`);
}

// ───────── Nhiều tài khoản ─────────
// Chạy trong hàng đợi tạo để không đổi tài khoản giữa lúc đang tạo.
// id: tài khoản cần rảnh; "" = mọi tài khoản; null = không đụng cửa sổ nào đang chạy
const inQueue = (fn, id = null) => {
  const run = () => { loadConfig(); return fn(); };
  const p = queue.then(() => (pool && id !== null ? pool.exclusive(id, run) : run()));
  queue = p.catch(() => {});
  return p;
};
const fail = (e) => dialog.showErrorBox("Flow", String(e.message || e));

function switchAccount(id) {
  return inQueue(async () => {
    if (!store.accounts.some((a) => a.id === id) || id === store.active) return;
    mutate(() => { store.active = id; });
    await stopOwnBrowser(); // lần tạo sau sẽ mở trình duyệt với profile của tài khoản này
    onChange();
    pool?.unblock(id);
  }, id);
}

// đọc điểm của mọi tài khoản (lần lượt đổi qua từng tài khoản), xong quay về tài khoản đang dùng.
// Chưa có project vẫn đọc được điểm ở trang chủ Flow; thiếu gì thì báo ra, không im lặng bỏ qua.
function refreshAllCredits() {
  return inQueue(async () => {
    const original = store.active;
    const problems = [];
    for (const a of [...store.accounts]) {
      if (a.id !== store.active) { mutate(() => { store.active = a.id; }); await stopOwnBrowser(); }
      try {
        const page = a.projectId ? await ensureProjectPage() : await flowPage(true);
        await page.bringToFront().catch(() => {});
        let credits = null;
        for (let i = 0; i < 4 && credits == null; i++) { await sleep(2500); credits = await refreshCredits(page); }
        if (credits == null) problems.push(`${a.name}: không đọc được điểm. Đăng nhập Google trong cửa sổ Flow vừa mở rồi bấm lại.`);
        else if (!config.projectId) problems.push(`${a.name}: đã đọc được ${credits} điểm nhưng chưa có project. Mở hoặc tạo một project trong cửa sổ Flow.`);
      } catch (e) { problems.push(`${a.name}: ${e.message || e}`); }
    }
    if (store.active !== original) { mutate(() => { store.active = original; }); await stopOwnBrowser(); }
    onChange();
    pool?.unblock();
    if (problems.length) throw new Error(problems.join(" | "));
  }, "");
}

function addAccount() {
  return inQueue(async () => {
    const n = store.accounts.length + 1;
    const id = "a" + Date.now().toString(36);
    mutate(() => {
      store.accounts.push({ id, name: "Tài khoản " + n, profile: "flow-browser-profile-" + id, projectId: "" });
      store.active = id;
    });
    loadConfig(); // cấp cổng debug riêng cho tài khoản mới
    await stopOwnBrowser();
    onChange();
    await show(); // mở cửa sổ thật để đăng nhập Google rồi mở/tạo project
  });
}

function removeAccount(id) {
  return inQueue(async () => {
    if (store.accounts.length <= 1 || !store.accounts.some((a) => a.id === id)) return;
    const wasActive = id === store.active;
    mutate(() => {
      store.accounts = store.accounts.filter((x) => x.id !== id);
      if (wasActive) store.active = store.accounts[0].id;
    });
    if (wasActive) await stopOwnBrowser();
    workers.get(id)?.destroy();
    workers.delete(id);
    onChange();
  }, "");
}

function renameAccount(id, name) {
  loadConfig();
  const a = store.accounts.find((x) => x.id === id);
  if (a && String(name || "").trim()) { a.name = String(name).trim(); saveConfig(); onChange(); }
}

// mở cửa sổ Flow của một tài khoản (đổi sang tài khoản đó trước) để đăng nhập / chọn project
function openAccount(id) {
  return inQueue(async () => {
    if (!store.accounts.some((a) => a.id === id)) return;
    if (id !== store.active) { mutate(() => { store.active = id; }); await stopOwnBrowser(); onChange(); }
    await show();
    pool?.unblock(id);
  }, id);
}

function status() {
  loadConfig();
  return {
    maxParallel: maxParallel(),
    minCredits: { image: minCredits("image"), video: minCredits("video") },
    accounts: store.accounts.map((a) => ({ id: a.id, name: a.name, email: a.email || "", credits: a.credits ?? null, creditsAt: a.creditsAt || null, resetAt: a.resetAt || null, resetText: a.resetText || "", active: a.id === store.active, hasProject: !!a.projectId, ...(pool ? pool.state(a.id) : {}) })),
  };
}

function setMaxParallel(n) {
  mutate(() => { store.maxParallel = Math.min(10, Math.max(1, Math.floor(Number(n) || 1))); });
  pool?.kick();
}

function setMinCredits(n) {
  loadConfig();
  const v = Math.max(0, Math.floor(Number(n) || 0));
  store.minCredits = { image: 0, video: v };
  saveConfig();
}


async function closeAllBrowsers() {
  await Promise.allSettled([...workers.values()].map((w) => w.closeAllBrowsers()));
  await stopOwnBrowser().catch(() => {});
  if (!pinned()) {
    loadConfig();
    let puppeteer = null;
    for (const a of store.accounts) {
      if (!a.port) continue;
      try {
        const r = await fetch(`http://127.0.0.1:${a.port}/json/version`, { signal: AbortSignal.timeout(800) });
        if (!r.ok) continue;
        const info = await r.json();
        if (!info?.webSocketDebuggerUrl) continue;
        if (!puppeteer) {
          const mod = await import("puppeteer-core");
          puppeteer = mod.default && mod.default.connect ? mod.default : mod;
        }
        const b = await puppeteer.connect({ browserWSEndpoint: info.webSocketDebuggerUrl, defaultViewport: null });
        await b.close().catch(() => {});
      } catch {}
    }
  }
  if (childPid && process.platform === "win32") {
    try { spawn("taskkill", ["/pid", String(childPid), "/T", "/F"]); } catch {}
    childPid = null;
  }
}

function destroy() {
  workers.forEach((w) => w.destroy());
  // trình duyệt ẩn do app mở phải tắt theo app, kẻo chạy ngầm không ai thấy
  if (mode === "headless" && child) { try { child.kill(); } catch {} }
  try { browser?.disconnect(); } catch {}
  // không đóng Chrome của Flow: người dùng có thể đang dùng; phiên đăng nhập nằm trong profile riêng
}

// Tải lại video đã có trên Flow (index 0 = mới nhất), không tạo mới nên không tốn điểm. Dùng cho flow-cli.js.
async function fetchVideo(index = 0) {
  const page = await ensureProjectPage();
  await inject(page);
  const urls = await page.evaluate(`window.__flowUi.mediaIdsOnPage('video')`);
  if (!urls[index]) throw new Error(`Không thấy video thứ ${index + 1} trên trang (đang thấy ${urls.length}).`);
  const key = urls[index].split("?")[0].replace(/=[\w,-]*$/, "");
  return downloadVideoViaUi(page, key, urls.filter((_, i) => i !== index));
}

module.exports = { setup, init, generateAs, destroy, closeAllBrowsers, fetchVideo, closeBrowser: stopOwnBrowser };

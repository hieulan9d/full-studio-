// Một thư mục DUY NHẤT cho mọi ảnh/video tạo ra (canvas: Muse, Flow, Gemini; dòng lệnh: flow-cli, gemini-driver).
// Đổi chỗ lưu: biến môi trường OUTPUT_DIR, hoặc "outputDir" trong %APPDATA%\\infinite-canvas-flow-config.json.
const fs = require("node:fs");
const path = require("node:path");

function outputDir() {
  let configured = "";
  try { configured = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA || "", "infinite-canvas-flow-config.json"), "utf8")).outputDir || ""; } catch {}
  return process.env.OUTPUT_DIR || configured || "E:\\XUAT-VIDEO\\AI";
}

const EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/webm": "webm",
  "audio/flac": "flac",
};

function safeSlug(input, fallback = "item") {
  const cleaned = String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 80);
  if (!cleaned) return fallback;
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned) ? `_${cleaned}` : cleaned;
}

function extFor(mime, type) {
  const cleanMime = String(mime || "").split(";")[0].trim().toLowerCase();
  if (cleanMime && EXT[cleanMime]) return `.${EXT[cleanMime]}`;
  if (cleanMime.startsWith("image/") || type === "image") return ".png";
  if (cleanMime.startsWith("audio/") || type === "audio") return ".mp3";
  if (cleanMime.startsWith("video/") || type === "video") return ".mp4";
  return ".bin";
}

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return Buffer.from(data);
}

// không bao giờ ghi đè: trùng tên thì thêm -2, -3…
function saveOutput(data, name, mime) {
  const dir = outputDir();
  fs.mkdirSync(dir, { recursive: true });
  const base = String(name || "tep").replace(/[<>:"/\\|?*\x00-\x1f]+/g, "-").slice(0, 120);
  const ext = EXT[String(mime).split(";")[0].trim()] || (String(mime).startsWith("image/") ? "png" : "mp4");
  let file = path.join(dir, `${base}.${ext}`);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base}-${i}.${ext}`);
  fs.writeFileSync(file, Buffer.from(data), { flag: "wx" });
  return file;
}

function writeJsonAtomic(filePath, value) {
  const json = JSON.stringify(value, null, 2);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, json, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    try { fs.unlinkSync(tmpPath); } catch {}
    fs.writeFileSync(filePath, json, "utf8");
  }
}

function saveProjectMedia(payload) {
  const { projectId, projectTitle, nodeId, nodeTitle, type, mime, prompt, durationMs, model, data } = payload || {};
  const dir = path.join(outputDir(), "projects", safeSlug(projectTitle || projectId || "canvas-project", "canvas-project"));
  fs.mkdirSync(dir, { recursive: true });

  const cleanId = String(nodeId || "").replace(/[^a-zA-Z0-9]/g, "");
  const shortId = (cleanId.slice(-8) || Date.now().toString(36)).toLowerCase();
  const file = `${safeSlug(nodeTitle || type || "media", "media")}_${shortId}${extFor(mime, type)}`;
  const fullPath = path.join(dir, file);
  const buf = toBuffer(data);
  fs.writeFileSync(fullPath, buf);

  const manifestPath = path.join(dir, "manifest.json");
  const now = new Date().toISOString();
  let manifest = {
    projectId: projectId || "",
    projectTitle: projectTitle || "",
    dir,
    updatedAt: now,
    items: [],
  };
  try {
    const existing = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (existing && typeof existing === "object") {
      manifest = {
        ...existing,
        projectId: projectId || existing.projectId || "",
        projectTitle: projectTitle || existing.projectTitle || "",
        dir,
        updatedAt: now,
        items: Array.isArray(existing.items) ? existing.items : [],
      };
    }
  } catch {}

  const item = {
    nodeId: nodeId || "",
    nodeTitle: nodeTitle || "",
    type: type || "",
    mime: mime || "",
    file,
    path: fullPath,
    bytes: buf.length,
    ...(prompt !== undefined ? { prompt } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(model !== undefined ? { model } : {}),
    updatedAt: now,
  };

  const idx = manifest.items.findIndex((it) => (nodeId ? it && it.nodeId === nodeId : it && it.file === file));
  if (idx >= 0) manifest.items[idx] = { ...manifest.items[idx], ...item };
  else manifest.items.push(item);

  writeJsonAtomic(manifestPath, manifest);
  return { ok: true, path: fullPath, file, dir, manifestPath };
}

module.exports = { outputDir, saveOutput, saveProjectMedia };

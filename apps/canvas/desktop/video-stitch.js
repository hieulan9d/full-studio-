// Bộ ghép Video One-Take liền mạch bằng FFmpeg (< 1.5s).
// Dùng chung cho Electron Desktop IPC (main.js), Canvas Agent HTTP/MCP, và CLI:
//   node apps/canvas/desktop/video-stitch.js --out <output.mp4> <clip1.mp4> <clip2.mp4> ...
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { saveProjectMedia } = require("./output-dir");

let cachedBins = null;

function isExecutableFile(candidate) {
  if (!candidate) return false;
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function findInPathEnv(exeName) {
  const pathEnv = process.env.PATH || process.env.Path || "";
  if (!pathEnv) return null;
  for (const rawDir of pathEnv.split(path.delimiter)) {
    const dir = rawDir.trim().replace(/^"+|"+$/g, "");
    if (!dir) continue;
    const candidate = path.join(dir, exeName);
    if (isExecutableFile(candidate)) return candidate;
  }
  return null;
}

function findViaWhere(binaryName) {
  const cmd = process.platform === "win32" ? "where.exe" : "which";
  try {
    const res = spawnSync(cmd, [binaryName], { encoding: "utf8", windowsHide: true, timeout: 4000 });
    if (res.status === 0 && res.stdout) {
      const lines = String(res.stdout)
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const hit = lines.find((candidate) => isExecutableFile(candidate));
      if (hit) return hit;
    }
  } catch {}
  return null;
}

function findInWingetPackages(exeName) {
  if (process.platform !== "win32") return null;
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const packagesRoot = path.join(localAppData, "Microsoft", "WinGet", "Packages");
  try {
    if (!fs.existsSync(packagesRoot)) return null;
    const pkgDirs = fs
      .readdirSync(packagesRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && (/^Gyan\.FFmpeg/i.test(d.name) || /ffmpeg/i.test(d.name)))
      .sort((a, b) => {
        const aGyan = /^Gyan\.FFmpeg/i.test(a.name) ? 0 : 1;
        const bGyan = /^Gyan\.FFmpeg/i.test(b.name) ? 0 : 1;
        return aGyan - bGyan || b.name.localeCompare(a.name);
      });

    for (const pkg of pkgDirs) {
      const pkgPath = path.join(packagesRoot, pkg.name);
      const directBin = path.join(pkgPath, "bin", exeName);
      if (isExecutableFile(directBin)) return directBin;

      let subDirs = [];
      try {
        subDirs = fs
          .readdirSync(pkgPath, { withFileTypes: true })
          .filter((d) => d.isDirectory() && /^ffmpeg-/i.test(d.name))
          .sort((a, b) => b.name.localeCompare(a.name));
      } catch {}

      for (const sub of subDirs) {
        const binCandidate = path.join(pkgPath, sub.name, "bin", exeName);
        if (isExecutableFile(binCandidate)) return binCandidate;
      }
    }
  } catch {}

  const wingetLink = path.join(localAppData, "Microsoft", "WinGet", "Links", exeName);
  if (isExecutableFile(wingetLink)) return wingetLink;
  return null;
}

function resolveFfmpegBinaries() {
  if (cachedBins && isExecutableFile(cachedBins.ffmpeg)) return cachedBins;

  const isWin = process.platform === "win32";
  const ffmpegExe = isWin ? "ffmpeg.exe" : "ffmpeg";
  const ffprobeExe = isWin ? "ffprobe.exe" : "ffprobe";

  let ffmpeg =
    (process.env.FFMPEG_PATH && isExecutableFile(process.env.FFMPEG_PATH) ? process.env.FFMPEG_PATH : null) ||
    findInPathEnv(ffmpegExe) ||
    findInWingetPackages(ffmpegExe) ||
    findViaWhere("ffmpeg");

  if (!ffmpeg && isWin && isExecutableFile("C:\\ffmpeg\\bin\\ffmpeg.exe")) {
    ffmpeg = "C:\\ffmpeg\\bin\\ffmpeg.exe";
  }

  if (!ffmpeg) {
    throw new Error(
      "Không tìm thấy ffmpeg.exe trên máy (đã kiểm tra PATH và %LOCALAPPDATA%\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg*).",
    );
  }

  const siblingProbe = path.join(path.dirname(ffmpeg), ffprobeExe);
  const ffprobe =
    (process.env.FFPROBE_PATH && isExecutableFile(process.env.FFPROBE_PATH) ? process.env.FFPROBE_PATH : null) ||
    (isExecutableFile(siblingProbe) ? siblingProbe : null) ||
    findViaWhere("ffprobe") ||
    findInWingetPackages(ffprobeExe) ||
    null;

  cachedBins = { ffmpeg, ffprobe };
  return cachedBins;
}

function makeEven(value, fallback) {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num < 16) return fallback;
  return num % 2 === 0 ? num : num + 1;
}

function runProcess(command, args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const stdoutChunks = [];
    const stderrChunks = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill("SIGKILL");
      } catch {}
      reject(new Error(`Quá thời gian chờ (${timeoutMs}ms) khi chạy ${path.basename(command)}`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: code ?? -1,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}

function parseFfmpegStderrInfo(stderr) {
  let width = 0;
  let height = 0;
  let hasAudio = false;
  let durationSec = 0;

  const durMatch = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i.exec(stderr);
  if (durMatch) {
    durationSec = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
  }
  const videoMatch = /Stream\s+#\d+:\d+[^\r\n]*Video:[^\r\n]*?,\s*(\d{2,5})x(\d{2,5})/i.exec(stderr);
  if (videoMatch) {
    width = Number(videoMatch[1]);
    height = Number(videoMatch[2]);
  }
  if (/Stream\s+#\d+:\d+[^\r\n]*Audio:/i.test(stderr)) {
    hasAudio = true;
  }

  return {
    width: width || 1280,
    height: height || 720,
    hasAudio,
    durationSec: durationSec > 0 ? durationSec : 5,
  };
}

async function probeClip(filePath, bins) {
  if (bins.ffprobe) {
    const res = await runProcess(
      bins.ffprobe,
      ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", filePath],
      15000,
    );
    if (res.code === 0 && res.stdout) {
      try {
        const parsed = JSON.parse(res.stdout);
        const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
        const videoStream = streams.find((s) => s && s.codec_type === "video");
        const audioStream = streams.find((s) => s && s.codec_type === "audio");
        const videoDur = Number(videoStream && videoStream.duration);
        const formatDur = Number(parsed.format && parsed.format.duration);
        const durationSec =
          Number.isFinite(videoDur) && videoDur > 0
            ? videoDur
            : Number.isFinite(formatDur) && formatDur > 0
              ? formatDur
              : 5;
        return {
          width: Number(videoStream && videoStream.width) || 1280,
          height: Number(videoStream && videoStream.height) || 720,
          hasAudio: Boolean(audioStream),
          durationSec,
        };
      } catch {}
    }
  }

  const fallback = await runProcess(bins.ffmpeg, ["-hide_banner", "-i", filePath], 15000);
  return parseFfmpegStderrInfo(`${fallback.stdout}\n${fallback.stderr}`);
}

function formatSec(sec) {
  return Number(sec).toFixed(6).replace(/\.?0+$/, "") || "0";
}

async function stitchOneTakeVideos(payload = {}) {
  const startedAt = Date.now();
  const rawPaths = Array.isArray(payload.inputPaths) ? payload.inputPaths : [];
  const inputPaths = rawPaths.map((p) => String(p || "").trim()).filter(Boolean);

  if (inputPaths.length < 2) {
    throw new Error(`Cần ít nhất 2 tệp video để ghép One-Take (nhận được ${inputPaths.length}).`);
  }

  const resolvedInputs = inputPaths.map((p) => path.resolve(p));
  for (const file of resolvedInputs) {
    let st;
    try {
      st = fs.statSync(file);
    } catch {
      throw new Error(`Không tìm thấy tệp video đầu vào: ${file}`);
    }
    if (!st.isFile() || st.size === 0) {
      throw new Error(`Tệp video đầu vào không hợp lệ hoặc rỗng: ${file}`);
    }
  }

  const bins = resolveFfmpegBinaries();
  const probes = await Promise.all(resolvedInputs.map((file) => probeClip(file, bins)));

  const targetW = makeEven(payload.width || probes[0].width || 1280, 1280);
  const targetH = makeEven(payload.height || probes[0].height || 720, 720);
  const rawFps = Number(payload.fps);
  const targetFps = Number.isFinite(rawFps) && rawFps >= 1 && rawFps <= 120 ? Math.round(rawFps) : 24;

  const hasCustomTrim = payload.trimBoundarySec !== undefined && payload.trimBoundarySec !== null && payload.trimBoundarySec !== "";
  const parsedTrim = hasCustomTrim ? Number(payload.trimBoundarySec) : 0.042;
  const requestedTrimSec = Number.isFinite(parsedTrim) && parsedTrim >= 0 ? parsedTrim : 0.042;

  const videoFilters = [];
  const audioFilters = [];
  const concatInputs = [];
  let totalDurationSec = 0;

  const scalePadChain = `scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${targetFps},format=yuv420p`;

  for (let i = 0; i < resolvedInputs.length; i++) {
    const clip = probes[i];
    const dur = clip.durationSec > 0 ? clip.durationSec : 5;
    const trimSec = i === 0 ? 0 : Math.min(requestedTrimSec, Math.max(0, dur - 0.2));
    const effectiveDur = Math.max(0.05, dur - trimSec);
    totalDurationSec += effectiveDur;

    if (i === 0) {
      videoFilters.push(`[0:v]${scalePadChain}[v0]`);
    } else if (trimSec > 0) {
      videoFilters.push(`[${i}:v]trim=start=${formatSec(trimSec)},setpts=PTS-STARTPTS,${scalePadChain}[v${i}]`);
    } else {
      videoFilters.push(`[${i}:v]setpts=PTS-STARTPTS,${scalePadChain}[v${i}]`);
    }

    if (clip.hasAudio) {
      if (i === 0) {
        audioFilters.push(
          `[0:a]aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${formatSec(effectiveDur)},asetpts=PTS-STARTPTS[a0]`,
        );
      } else if (trimSec > 0) {
        audioFilters.push(
          `[${i}:a]atrim=start=${formatSec(trimSec)},asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${formatSec(effectiveDur)},asetpts=PTS-STARTPTS[a${i}]`,
        );
      } else {
        audioFilters.push(
          `[${i}:a]asetpts=PTS-STARTPTS,aformat=sample_rates=44100:channel_layouts=stereo,apad,atrim=0:${formatSec(effectiveDur)},asetpts=PTS-STARTPTS[a${i}]`,
        );
      }
    } else {
      audioFilters.push(`anullsrc=channel_layout=stereo:sample_rate=44100:d=${formatSec(effectiveDur)}[a${i}]`);
    }

    concatInputs.push(`[v${i}][a${i}]`);
  }

  const N = resolvedInputs.length;
  const filterComplex = [
    ...videoFilters,
    ...audioFilters,
    `${concatInputs.join("")}concat=n=${N}:v=1:a=1[outv][outa]`,
  ].join(";");

  const explicitOutputPath = typeof payload.outputPath === "string" && payload.outputPath.trim() ? path.resolve(payload.outputPath.trim()) : "";
  const tempOutPath = path.join(
    explicitOutputPath ? path.dirname(explicitOutputPath) : os.tmpdir(),
    `onetake_stitch_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.mp4`,
  );

  if (explicitOutputPath) {
    if (path.extname(explicitOutputPath).toLowerCase() !== ".mp4") {
      throw new Error("outputPath chỉ được dùng đuôi .mp4.");
    }
    const outKey = explicitOutputPath.toLowerCase();
    if (resolvedInputs.some((f) => path.resolve(f).toLowerCase() === outKey)) {
      throw new Error("outputPath không được trùng với file video đầu vào.");
    }
    fs.mkdirSync(path.dirname(explicitOutputPath), { recursive: true });
  }

  const inputArgs = [];
  for (const file of resolvedInputs) {
    inputArgs.push("-i", file);
  }

  const ffmpegArgs = [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    ...inputArgs,
    "-filter_complex",
    filterComplex,
    "-map",
    "[outv]",
    "-map",
    "[outa]",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    tempOutPath,
  ];

  try {
    const encodeRes = await runProcess(bins.ffmpeg, ffmpegArgs, 180000);
    if (encodeRes.code !== 0 || !fs.existsSync(tempOutPath)) {
      throw new Error(`FFmpeg ghép video thất bại (exit ${encodeRes.code}): ${(encodeRes.stderr || "").trim().slice(0, 600)}`);
    }

    const finalDurationMs = Math.round(totalDurationSec * 1000);

    let diskPath;
    let projectExportDir;
    let bytes;

    if (explicitOutputPath) {
      // Chỉ thay file cũ sau khi file tạm đã encode xong; rename đè trực tiếp, lỗi thì giữ nguyên file cũ.
      fs.renameSync(tempOutPath, explicitOutputPath);
      diskPath = explicitOutputPath;
      projectExportDir = path.dirname(explicitOutputPath);
      bytes = fs.statSync(explicitOutputPath).size;
    } else {
      const buf = fs.readFileSync(tempOutPath);
      bytes = buf.length;
      const saved = saveProjectMedia({
        type: "video",
        mime: "video/mp4",
        projectId: payload.projectId || "",
        projectTitle: payload.projectTitle || "",
        nodeId: payload.nodeId || `onetake-${Date.now()}`,
        nodeTitle: payload.nodeTitle || "Video-One-Take",
        durationMs: finalDurationMs,
        model: "ffmpeg-onetake-stitch",
        data: buf,
      });
      diskPath = saved.path;
      projectExportDir = saved.dir;
    }

    return {
      ok: true,
      diskPath,
      projectExportDir,
      bytes,
      durationMs: finalDurationMs,
      width: targetW,
      height: targetH,
      fps: targetFps,
      segmentCount: resolvedInputs.length,
      elapsedMs: Date.now() - startedAt,
    };
  } finally {
    try {
      if (fs.existsSync(tempOutPath)) fs.unlinkSync(tempOutPath);
    } catch {}
  }
}

function parseCliArgs(argv) {
  const payload = { inputPaths: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === "--out" || arg === "-o") && argv[i + 1]) {
      payload.outputPath = argv[++i];
    } else if (arg === "--trim" && argv[i + 1]) {
      payload.trimBoundarySec = Number(argv[++i]);
    } else if (arg === "--width" && argv[i + 1]) {
      payload.width = Number(argv[++i]);
    } else if (arg === "--height" && argv[i + 1]) {
      payload.height = Number(argv[++i]);
    } else if (arg === "--fps" && argv[i + 1]) {
      payload.fps = Number(argv[++i]);
    } else if (arg === "--project-id" && argv[i + 1]) {
      payload.projectId = argv[++i];
    } else if (arg === "--project-title" && argv[i + 1]) {
      payload.projectTitle = argv[++i];
    } else if (arg === "--node-id" && argv[i + 1]) {
      payload.nodeId = argv[++i];
    } else if (arg === "--node-title" && argv[i + 1]) {
      payload.nodeTitle = argv[++i];
    } else if (!arg.startsWith("-")) {
      payload.inputPaths.push(arg);
    }
  }
  return payload;
}

if (require.main === module) {
  const cliPayload = parseCliArgs(process.argv.slice(2));
  stitchOneTakeVideos(cliPayload)
    .then((res) => {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    })
    .catch((err) => {
      process.stderr.write(`${JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) })}\n`);
      process.exit(1);
    });
}

module.exports = {
  resolveFfmpegBinaries,
  probeClip,
  stitchOneTakeVideos,
};

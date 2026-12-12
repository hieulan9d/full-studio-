"""Dựng video 01 từ giọng (giong/), ảnh (anh/), sơ đồ (so_do.py). Render song song nhiều đoạn rồi ghép.
python dung.py            -> video-01.mp4
python dung.py --xem      -> kiem-khung.jpg (một khung mỗi cảnh, không render)"""
import json, os, subprocess, sys, wave
sys.stdout.reconfigure(encoding="utf-8")
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import so_do  # noqa: E402
from phan_canh import SHOTS  # noqa: E402
from klip import KLIP  # noqa: E402

W, H, FPS, GAP, SECTION_GAP, FADE, TAIL = 1920, 1080, 30, 0.3, 0.8, 0.4, 6.0
BOLD = "C:/Windows/Fonts/YuGothB.ttc"
YELLOW, WHITE, RED = (255, 206, 46, 255), (255, 255, 255, 255), (240, 90, 78, 255)

meta = json.loads((HERE / "giong" / "meta.json").read_text(encoding="utf-8"))


def timeline():
    t = 0.0
    for n, m in enumerate(meta):
        m["start"] = t
        last = n == len(meta) - 1
        gap = TAIL if last else SECTION_GAP if meta[n + 1]["section"] != m["section"] else GAP
        m["pad"] = gap
        t += m["dur"] + gap
    shots = []
    for k, (first, visual, title) in enumerate(SHOTS):
        end = meta[SHOTS[k + 1][0]]["start"] if k + 1 < len(SHOTS) else t
        shots.append({"start": meta[first]["start"], "end": end, "visual": visual, "title": title})
    for k, (key, path, off, kind) in KLIP.items():
        assert shots[k]["visual"] == "ai:" + key, (k, shots[k]["visual"], key)
        if (HERE / path).exists():
            shots[k].update(clip=str(HERE / path), off=off, kind=kind)
    return shots, t


shots, TOTAL = timeline()
_caps = {}


def _star_mask():
    """Mặt nạ ngôi sao Google (góc dưới phải khung 1280x720) lấy từ một clip nền tối."""
    cap = cv2.VideoCapture(str(HERE / "video-ai" / "reactor_glow.mp4"))
    cap.set(cv2.CAP_PROP_POS_FRAMES, 40)
    ok, fr = cap.read()
    if not ok:
        return None
    x0, y0, x1, y1 = 1126, 566, 1194, 634
    g = cv2.cvtColor(fr[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32)
    m = ((g - cv2.GaussianBlur(g, (0, 0), 12)) > 18).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n < 2:
        return None
    full = np.zeros(fr.shape[:2], np.uint8)
    full[y0:y1, x0:x1] = (lab == max(range(1, n), key=lambda i: st[i, cv2.CC_STAT_AREA])).astype(np.uint8)
    return cv2.dilate(full, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) * 255


STAR = _star_mask()


def clip_frame(path, t):
    """Khung hình tại giây t của clip (đọc tuần tự, tua khi cần)."""
    c = _caps.get(path)
    if c is None:
        cap = cv2.VideoCapture(path)
        c = _caps[path] = {"cap": cap, "fps": cap.get(cv2.CAP_PROP_FPS) or 30, "n": int(cap.get(cv2.CAP_PROP_FRAME_COUNT)), "next": 0, "last": None}
    idx = max(0, min(int(t * c["fps"]), c["n"] - 1))
    if idx != c["next"]:
        if idx == c["next"] - 1 and c["last"] is not None:
            return c["last"]
        if 0 < idx - c["next"] < 6:
            for _ in range(idx - c["next"]):
                c["cap"].read()
        else:
            c["cap"].set(cv2.CAP_PROP_POS_FRAMES, idx)
    ok, fr = c["cap"].read()
    if not ok:
        return c["last"]
    c["next"] = idx + 1
    h, w = fr.shape[:2]
    if STAR is not None and "video-ai" in path and (h, w) == STAR.shape:
        fr = cv2.inpaint(fr, STAR, 5, cv2.INPAINT_TELEA)
    scale = max(W / w, H / h)
    fr = cv2.resize(fr, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_CUBIC)
    y0, x0 = (fr.shape[0] - H) // 2, (fr.shape[1] - W) // 2
    fr = fr[y0:y0 + H, x0:x0 + W]
    if scale > 1.3:
        fr = cv2.addWeighted(fr, 1.5, cv2.GaussianBlur(fr, (0, 0), 2.0), -0.5, 0)
    c["last"] = Image.fromarray(cv2.cvtColor(fr, cv2.COLOR_BGR2RGB))
    return c["last"]


def clip_background(k, local):
    s = shots[k]
    length = s["end"] - s["start"] + FADE
    dur = _clip_dur(s["clip"])
    speed = 1.0 if s["off"] else min(1.0, max(0.6, dur / length))
    return clip_frame(s["clip"], s["off"] + min(local * speed, dur - 0.05 if not s["off"] else 1e9))


@lru_cache(maxsize=64)
def _clip_dur(path):
    cap = cv2.VideoCapture(path)
    return cap.get(cv2.CAP_PROP_FRAME_COUNT) / (cap.get(cv2.CAP_PROP_FPS) or 30)


@lru_cache(maxsize=64)
def font(size):
    return ImageFont.truetype(BOLD, size)


def wrap(s):
    """Tối đa 30 ký tự mỗi dòng, ưu tiên ngắt sau dấu phẩy."""
    if len(s) <= 30:
        return [s]
    cuts = [i + 1 for i, c in enumerate(s) if c == "、" and i + 1 <= 32 and len(s) - i - 1 <= 32]
    cut = min(cuts, key=lambda i: abs(i - len(s) / 2)) if cuts else (len(s) + 1) // 2
    if not cuts:  # 行頭禁則: 行頭に句読点・閉じ括弧・小書き仮名・長音を置かない / 助詞のあとで切る
        while cut > 1 and s[cut] in "。、」』）ぁぃぅぇぉっゃゅょァィゥェォッャュョー・":
            cut -= 1
        for j in range(cut, max(cut - 6, 1), -1):
            if s[j - 1] in "はがをにへでともの" and s[j] not in "。、":
                cut = j
                break
    return [s[:cut]] + wrap(s[cut:])


def text_layer(items):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for s, size, color, y in items:
        size = min(size, int(1760 / max(1, len(s))) + 6)
        d.text((W / 2, y), s, font=font(size), fill=color, anchor="mm", stroke_width=max(4, size // 18), stroke_fill=(5, 10, 22, 235))
    return layer


@lru_cache(maxsize=8)
def subtitle(i):
    lines = wrap(meta[i]["text"])
    return text_layer([(s, 52, WHITE, H - 70 - (len(lines) - 1 - n) * 72) for n, s in enumerate(lines)])


@lru_cache(maxsize=8)
def title_layer(k):
    big, small = shots[k]["title"]
    items = [(big, 160, RED if big.startswith("×") else YELLOW, 240)]
    if small:
        items.append((small, 48, WHITE, 370))
    return text_layer(items)


@lru_cache(maxsize=6)
def picture(key):
    path = next((HERE / "anh-sach").glob(f"{key}.*"))
    return Image.open(path).convert("RGB")


def make_shade():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for y in range(H - 320, H):
        d.line([(0, y), (W, y)], fill=(2, 6, 14, int(200 * (y - (H - 320)) / 320)))
    return im


shade = make_shade()


def background(k, local):
    s = shots[k]
    if "clip" in s:
        return clip_background(k, local)
    kind, key = s["visual"].split(":")
    length = s["end"] - s["start"]
    if kind == "do":
        return so_do.draw(key, local, length)
    img, p = picture(key), local / (length + FADE)
    iw, ih = img.size
    zoom = 1.02 + 0.11 * (p if k % 2 == 0 else 1 - p)
    cw, ch = iw / zoom, ih / zoom
    pan = (p - 0.5) * (iw - cw) * 0.7 * (1 if k % 4 < 2 else -1)
    x, y = (iw - cw) / 2 + pan, (ih - ch) / 2
    return img.resize((W, H), Image.BICUBIC, box=(x, y, x + cw, y + ch))


def frame(now):
    k = max(i for i, s in enumerate(shots) if s["start"] <= now + 1e-6)
    s = shots[k]
    local = now - s["start"]
    base = background(k, local)
    if k and local < FADE:
        prev = background(k - 1, shots[k - 1]["end"] - shots[k - 1]["start"] + local)
        base = Image.blend(prev, base, local / FADE)
    base = base.convert("RGBA")
    if s["visual"].startswith("ai:"):
        base.alpha_composite(shade)
        d = ImageDraw.Draw(base)
        label = "映像：米海軍（DVIDS）" if s.get("kind") == "real" else "イメージ"
        d.text((W - 40, 40), label, font=font(30), fill=(255, 255, 255, 200), anchor="ra", stroke_width=2, stroke_fill=(0, 0, 0, 200))
    if s["title"] and local >= 0.25:
        a = min(1.0, (local - 0.25) / 0.35)
        layer = title_layer(k)
        moved = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        moved.paste(layer, (0, int((1 - a) ** 2 * 40)))
        if a < 1:
            moved.putalpha(moved.getchannel("A").point(lambda v: int(v * a)))
        base.alpha_composite(moved)
    i = max((n for n, m in enumerate(meta) if m["start"] <= now + 1e-6), default=0)
    if now - meta[i]["start"] < meta[i]["dur"] + 0.25:
        base.alpha_composite(subtitle(i))
    fade = min(1.0, now / 0.5, (TOTAL - now) / 1.0)
    if fade < 1:
        base = Image.blend(Image.new("RGBA", (W, H), (0, 0, 0, 255)), base, max(0.0, fade))
    return base.convert("RGB")


def render_part(job):
    n, a, b = job
    out = HERE / "tam" / f"part{n:02d}.mp4"
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
                           "-pix_fmt", "yuv420p", str(out)], stdin=subprocess.PIPE)
    for f in range(a, b):
        ff.stdin.write(frame(f / FPS).tobytes())
    ff.stdin.close()
    if ff.wait():
        raise RuntimeError(f"ffmpeg lỗi ở đoạn {n}")
    return out


def build_audio():
    path = HERE / "tam" / "giong.wav"
    with wave.open(str(HERE / "giong" / meta[0]["file"])) as w:
        params = w.getparams()
    with wave.open(str(path), "wb") as out:
        out.setparams(params)
        written = 0
        for m in meta:
            silence = int(m["start"] * params.framerate) - written
            out.writeframes(bytes(max(0, silence) * params.nchannels * params.sampwidth))
            written += max(0, silence)
            with wave.open(str(HERE / "giong" / m["file"])) as w:
                out.writeframes(w.readframes(w.getnframes()))
                written += w.getnframes()
        tail = int(TOTAL * params.framerate) - written
        out.writeframes(bytes(max(0, tail) * params.nchannels * params.sampwidth))
    return path


def check_sheet():
    cols, tw, th = 6, 320, 180
    sheet = Image.new("RGB", (cols * tw, -(-len(shots) // cols) * th))
    for k, s in enumerate(shots):
        sheet.paste(frame(s["start"] + (s["end"] - s["start"]) * 0.85).resize((tw, th)), ((k % cols) * tw, (k // cols) * th))
    sheet.save(HERE / "kiem-khung.jpg", quality=90)
    print("cảnh:", len(shots), "thời lượng:", round(TOTAL / 60, 2), "phút")


if __name__ == "__main__":
    (HERE / "tam").mkdir(exist_ok=True)
    if "--xem" in sys.argv:
        check_sheet()
        sys.exit()
    frames = int(TOTAL * FPS)
    workers = max(2, min(8, (os.cpu_count() or 4) - 2))
    step = FPS * 30
    jobs = [(n, a, min(a + step, frames)) for n, a in enumerate(range(0, frames, step))]
    audio = build_audio()
    with Pool(workers) as pool:
        parts = pool.map(render_part, jobs)
    listing = HERE / "tam" / "parts.txt"
    listing.write_text("".join(f"file '{p.name}'\n" for p in parts), encoding="utf-8")
    target = HERE / "video-01.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-i", str(audio),
                    "-c:v", "copy", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", str(target)], check=True)
    print(target, round(TOTAL / 60, 2), "phút")

"""Khung hình cho chuỗi nối đoạn.

python -X utf8 khung.py last  <video> <out.png> [--at <giây>]   # khung cuối (hoặc khung tại giây), đã xóa sao
python -X utf8 khung.py destar <in.png> <out.png>                # xóa sao Gemini vị trí cố định
python -X utf8 khung.py serve <png> [--name ten.png]             # chép vào dist/tmp-frames, in URL cho canvas
python -X utf8 khung.py strip <video> <out.jpg> --from 0.5 --to 2.5 [--fps 10]   # dải khung có nhãn giây
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import uuid

import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
TMP_FRAMES = os.path.join(ROOT, "apps", "canvas", "app", "web", "dist", "tmp-frames")


def destar(src, dst):
    im = cv2.imread(src)
    h, w = im.shape[:2]
    k = w / 1280.0  # sao ở (W-121, H-121), r 33 với 1280x720; tỉ lệ theo chiều rộng
    mask = np.zeros((h, w), np.uint8)
    cv2.circle(mask, (int(w - 121 * k), int(h - 121 * k)), int(33 * k), 255, -1)
    cv2.imwrite(dst, cv2.inpaint(im, mask, 15, cv2.INPAINT_TELEA))


def last(video, out, at=None):
    tmp = os.path.join(tempfile.gettempdir(), f"khung_{uuid.uuid4().hex}.png")
    if at is None:
        n = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v",
                            "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", video],
                           capture_output=True, text=True, check=True).stdout.strip()
        vf = f"select=eq(n\\,{int(n) - 1})"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", video, "-vf", vf, "-frames:v", "1", tmp], check=True)
    else:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(at), "-i", video, "-frames:v", "1", tmp], check=True)
    destar(tmp, out)
    os.remove(tmp)
    print(out)


def serve(png, name=None):
    os.makedirs(TMP_FRAMES, exist_ok=True)
    name = name or f"{os.path.splitext(os.path.basename(png))[0]}_{uuid.uuid4().hex[:6]}.png"
    shutil.copy(png, os.path.join(TMP_FRAMES, name))
    print(f"http://127.0.0.1:3100/tmp-frames/{name}")
    print("canvas_apply_ops add_node: nodeType image, metadata.content = URL tren, status success, naturalWidth/Height")


def strip(video, out, t0, t1, rate):
    n = int((t1 - t0) * rate)
    cols = min(n, 8)
    rows = int(np.ceil(n / cols))
    vf = (f"fps={rate},scale=320:-1,drawtext=text='%{{pts\\:flt}}':x=5:y=5:fontsize=20:fontcolor=yellow,"
          f"tile={cols}x{rows}")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(t0), "-t", str(t1 - t0), "-i", video,
                    "-vf", vf, "-frames:v", "1", out], check=True)
    print(out, f"(nhan giay tinh tu {t0})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["last", "destar", "serve", "strip"])
    ap.add_argument("src")
    ap.add_argument("dst", nargs="?")
    ap.add_argument("--at", type=float)
    ap.add_argument("--name")
    ap.add_argument("--from", dest="t0", type=float, default=0)
    ap.add_argument("--to", dest="t1", type=float, default=2)
    ap.add_argument("--fps", type=float, default=10)
    a = ap.parse_args()
    if a.cmd == "last":
        last(a.src, a.dst, a.at)
    elif a.cmd == "destar":
        destar(a.src, a.dst)
    elif a.cmd == "serve":
        serve(a.src, a.name)
    else:
        strip(a.src, a.dst, a.t0, a.t1, a.fps)


if __name__ == "__main__":
    sys.exit(main())

"""Hàm dùng chung: đọc khung xám nhỏ, đo độ chênh, thời lượng."""
import json
import subprocess

import numpy as np

W, H = 160, 90
CUT = 15.0  # chênh > 15 coi là cú cắt; đi bộ nhanh thường <= 11


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", path],
        capture_output=True, text=True, check=True).stdout
    return float(json.loads(out)["format"]["duration"])


def fps(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=r_frame_rate",
         "-of", "csv=p=0", path], capture_output=True, text=True, check=True).stdout.strip()
    a, b = out.split("/")
    return float(a) / float(b)


def gray_frames(path, ss=None, t=None):
    cmd = ["ffmpeg", "-v", "error"]
    if ss is not None:
        cmd += ["-ss", str(ss)]
    if t is not None:
        cmd += ["-t", str(t)]
    cmd += ["-i", path, "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)


def frame_diffs(frames):
    return np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))


def cuts(diffs, rate, thr=CUT):
    """Gộp các khung vượt ngưỡng liền nhau: [(giây_đầu, giây_cuối, chênh_max)]. 1 khung = cắt, nhiều khung = hòa tan/nhảy."""
    out = []
    for i, d in enumerate(diffs):
        if d <= thr:
            continue
        t = round((i + 1) / rate, 2)
        if out and t - out[-1][1] <= 1.5 / rate:
            out[-1] = (out[-1][0], t, max(out[-1][2], round(float(d), 1)))
        else:
            out.append((t, t, round(float(d), 1)))
    return out


def join_ok(diffs, i):
    """Điểm nối liền nếu chênh <= 3 hoặc không vượt 1,5 lần khung chuyển động mạnh nhất quanh đó
    (bỏ khung trùng chênh 0). Cú nhảy thật thường ~20, bước đi ~5-9."""
    v = float(diffs[i])
    near = np.concatenate([diffs[max(0, i - 8):i], diffs[i + 1:i + 9]])
    near = near[near > 0.05]
    base = float(near.max()) if len(near) else 0.0
    return v, base, v <= max(3.0, 1.5 * base) and v < CUT

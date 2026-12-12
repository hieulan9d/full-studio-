"""Ghép các đoạn one-take theo ghep.json, xóa sao Gemini, kiểm điểm nối.

python -X utf8 ghep.py ghep.json [--dry]

ghep.json: {"out": "...mp4", "fps": 24, "size": "1280x720", "delogo": true,
            "segments": [{"name": "D1", "file": "...", "start": 0, "end": 11.2}, ...]}
"start" mặc định 0 (đoạn nối khung nên bỏ 1 khung đầu: 1/fps), "end" mặc định hết clip.
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import cuts, duration, frame_diffs, gray_frames, join_ok  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cfg")
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    cfg = json.load(open(a.cfg, encoding="utf-8"))
    rate = cfg.get("fps", 24)
    w, h = (int(x) for x in cfg.get("size", "1280x720").split("x"))
    segs = cfg["segments"]

    parts, joins, t = [], [], 0.0
    for i, s in enumerate(segs):
        st = float(s.get("start", 0))
        en = float(s.get("end", duration(s["file"])))
        parts.append(
            f"[{i}:v]trim=start={st}:end={en},setpts=PTS-STARTPTS,fps={rate},scale={w}:{h},setsar=1[v{i}];"
            f"[{i}:a]atrim=start={st}:end={en},asetpts=PTS-STARTPTS,aresample=48000[a{i}];")
        t += en - st
        joins.append((s.get("name", str(i)), round(t, 3)))
    chain = "".join(f"[v{i}][a{i}]" for i in range(len(segs)))
    fc = "".join(parts) + f"{chain}concat=n={len(segs)}:v=1:a=1[cv][ca]"
    vout = "[cv]"
    if cfg.get("delogo", True):
        k = w / 1280.0
        fc += f";[cv]delogo=x={int(w - 158 * k)}:y={int(h - 158 * k)}:w={int(76 * k)}:h={int(76 * k)}[ov]"
        vout = "[ov]"
    cmd = ["ffmpeg", "-v", "error", "-y"]
    for s in segs:
        cmd += ["-i", s["file"]]
    cmd += ["-filter_complex", fc, "-map", vout, "-map", "[ca]", "-c:v", "libx264", "-crf", "17",
            "-preset", "slow", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", cfg["out"]]
    if a.dry:
        print(" ".join(cmd))
        return
    os.makedirs(os.path.dirname(cfg["out"]), exist_ok=True)
    subprocess.run(cmd, check=True)

    total = duration(cfg["out"])
    d = frame_diffs(gray_frames(cfg["out"]))
    print(f"xuat {cfg['out']} ({total:.2f} s)")
    print("DIEM NOI:")
    for name, tj in joins[:-1]:
        i = int(round(tj * rate)) - 1
        v, base, ok = join_ok(d, i)
        print(f"  sau {name} @ {tj:.2f} s: {v:.1f} (manh nhat quanh do {base:.1f}) {'OK' if ok else 'LECH'}")
    big = cuts(d, rate)
    print("CU CAT CON LAI (giay dau, giay cuoi, chenh): %s" % (big if big else "khong co"))
    print("cu cat nao con lai phai la cat theo dong tac, va bao nguoi dung")


if __name__ == "__main__":
    main()

"""QC một clip Flow.

python -X utf8 qc_clip.py <video.mp4> <thư-mục-ra> [--ref-prev <video-trước.mp4>] [--model large-v3] [--no-whisper]

Ra: sheet.jpg (1 fps, lưới 4 cột), first.png, last.png, a.wav; in thời lượng, cú cắt (chênh > 15),
độ chênh khung cuối clip trước -> khung đầu clip này, lời thoại có mốc từng từ.
"""
import argparse
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import CUT, cuts, duration, fps, frame_diffs, gray_frames  # noqa: E402


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("out")
    ap.add_argument("--ref-prev")
    ap.add_argument("--model", default="large-v3")
    ap.add_argument("--lang", default="vi")
    ap.add_argument("--no-whisper", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    dur, rate = duration(a.video), fps(a.video)
    print(f"thoi luong {dur:.2f} s, {rate:.2f} fps")
    rows = int(np.ceil(dur / 4))
    ff("-i", a.video, "-vf", f"fps=1,scale=480:-1,tile=4x{rows}", "-frames:v", "1", f"{a.out}/sheet.jpg")
    ff("-i", a.video, "-frames:v", "1", f"{a.out}/first.png")
    ff("-sseof", "-0.1", "-i", a.video, "-frames:v", "1", f"{a.out}/last.png")
    ff("-i", a.video, "-vn", "-ac", "1", "-ar", "16000", f"{a.out}/a.wav")

    fr = gray_frames(a.video)
    d = frame_diffs(fr)
    c = cuts(d, rate)
    print(f"chenh khung max {d.max():.1f} tai {(d.argmax() + 1) / rate:.2f} s")
    print("CU CAT (>%g; giay dau, giay cuoi, chenh): %s" % (CUT, c if c else "khong co"))

    if a.ref_prev:
        prev = gray_frames(a.ref_prev, ss=max(0, duration(a.ref_prev) - 0.2))
        j = float(np.abs(prev[-1] - fr[0]).mean())
        print(f"noi voi clip truoc: chenh {j:.1f} ({'LIEN' if j <= 3 else 'LECH, kiem tra khung dau'})")

    if not a.no_whisper:
        from faster_whisper import WhisperModel
        m = WhisperModel(a.model, device="cpu", compute_type="int8")
        segs, _ = m.transcribe(f"{a.out}/a.wav", language=a.lang, word_timestamps=True, vad_filter=True)
        print("THOAI:")
        for s in segs:
            print(f"  {s.start:5.1f}-{s.end:5.1f} {s.text.strip()}")
            print("        " + " ".join(f"{w.word.strip()}@{w.start:.1f}" for w in s.words))
        print("  (whisper hay bia 'subscribe...' tren doan chi co tieng khoc: bo qua)")
    print(f"xem: {a.out}/sheet.jpg — doi chieu bang do vat tung mon, soi ria khung")


if __name__ == "__main__":
    main()

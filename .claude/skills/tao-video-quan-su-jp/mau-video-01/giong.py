"""Tách kịch bản thành câu và tạo giọng từng câu qua VoiceStudio. Chạy lại chỉ tạo câu còn thiếu/đã đổi."""
import hashlib, json, re, sys, uuid, wave, urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).parent
ROOT = HERE.parent
REF = ROOT / "thu-giong" / "nam-tram.wav"
REF_TEXT = "原子力潜水艦の中には、原子炉の燃料を一度も交換せず、三十年以上使えるように設計されたものがあります。それなのに、なぜ潜水艦は港へ帰ってくるのでしょうか。"

# chỉ đổi cách viết gửi cho máy đọc; phụ đề giữ nguyên
READ = [
    ("一七七六年", "せんななひゃくななじゅうろくねん"), ("一九五五年", "せんきゅうひゃくごじゅうごねん"),
    ("一九五八年", "せんきゅうひゃくごじゅうはちねん"), ("一九六〇年", "せんきゅうひゃくろくじゅうねん"),
    ("二〇二五年", "にせんにじゅうごねん"), ("二〇一〇年代", "にせんじゅうねんだい"),
    ("二百四日間", "にひゃくよっかかん"), ("七十日から九十日", "ななじゅうにちからきゅうじゅうにち"),
    ("九十日", "きゅうじゅうにち"), ("六十日", "ろくじゅうにち"), ("三十年", "さんじゅうねん"),
    ("三十分", "さんじゅっぷん"), ("三万五千食", "さんまんごせんしょく"), ("百三十人", "ひゃくさんじゅうにん"),
    ("一日三食", "いちにちさんしょく"), ("十八時間", "じゅうはちじかん"), ("二十四時間", "にじゅうよじかん"),
]


def sentences():
    text = (ROOT / "kich-ban" / "01-tau-ngam-ja.txt").read_text(encoding="utf-8")
    section, out = 0, []
    for line in text.splitlines():
        m = re.fullmatch(r"【(\d+)】", line.strip())
        if m:
            section = int(m.group(1))
            continue
        for s in re.findall(r"[^。]+。?", line.strip()):
            out.append((section, s))
    return out


# câu máy đọc chưa rõ thì đổi seed
SEED = {28: "7", 110: "7"}


def generate(text, seed="42"):
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
             for k, v in {"text": text, "language": "ja", "ref_text": REF_TEXT, "seed": seed, "engine": "omnivoice"}.items()]
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="ref_audio"; filename="ref.wav"\r\n'
                 f"Content-Type: audio/wav\r\n\r\n".encode() + REF.read_bytes() + b"\r\n--" + b.encode() + b"--\r\n")
    req = urllib.request.Request("http://127.0.0.1:3900/generate", b"".join(parts),
                                 {"Content-Type": f"multipart/form-data; boundary={b}"})
    return urllib.request.urlopen(req, timeout=600).read()


if __name__ == "__main__":
    out = HERE / "giong"
    out.mkdir(exist_ok=True)
    meta = []
    for i, (section, s) in enumerate(sentences()):
        say = s
        for a, b in READ:
            say = say.replace(a, b)
        seed = SEED.get(i, "42")
        key = say if seed == "42" else say + seed
        p = out / f"{i:03d}-{hashlib.md5(key.encode()).hexdigest()[:6]}.wav"
        if not p.exists():
            p.write_bytes(generate(say, seed))
        with wave.open(str(p)) as w:
            dur = w.getnframes() / w.getframerate()
        meta.append({"i": i, "section": section, "text": s, "file": p.name, "dur": round(dur, 2)})
        print(i, section, round(dur, 1), s, flush=True)
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print("câu:", len(meta), "tổng giây:", round(sum(m["dur"] for m in meta)))

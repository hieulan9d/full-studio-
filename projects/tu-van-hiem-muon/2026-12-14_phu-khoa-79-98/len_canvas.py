# -*- coding: utf-8 -*-
"""Dua prompt len canvas dang mo thanh NODE VIDEO (moi video mot cot, clip xep doc). KHONG chay tao.
  python -X utf8 -B len_canvas.py      node da co thi bo qua. Viet luon KICH-BAN-DUYET.md."""
import base64, io, os, sys, time

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(HERE + "/../../..")
sys.path[:0] = [ROOT + "/apps/edit/canvas-tools", ROOT + "/skills/tu-van-hiem-muon/tools"]
from cv import call
import hiem_muon as hm
import do_hoa as dh

REF = "hm79-nguoidan"
X0, Y0, DX, DY = 700, 0, 520, 820

hm.load(HERE)
md = ["# Kịch bản video 79–98 (chờ duyệt)", ""]
for vid, v in hm.VIDEOS.items():
    md += [f"## {vid}. {v['ten']}", "", "Thẻ hook: " + " / ".join(v["hook"]), ""]
    md += [f"{i}. {c[0]}" for i, c in enumerate(v["clips"], 1)]
    md += ["", "Chữ trên màn hình: " + " | ".join(dh.texts(hm.DO_HOA[vid])), ""]
open(HERE + "/KICH-BAN-DUYET.md", "w", encoding="utf-8").write("\n".join(md))

have = {n["id"] for n in call("canvas_get_state", {})["result"]["nodes"]}
if REF not in have:
    im = Image.open(HERE + "/ref/nguoi-dan.jpg").convert("RGB")
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=92)
    url = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    res = call("canvas_apply_ops", {"ops": [{"type": "add_node", "nodeType": "image", "id": REF, "title": "nguoi-dan",
               "position": {"x": 0, "y": 0}, "width": 360, "height": round(360 * im.height / im.width),
               "metadata": {"content": url, "status": "success", "mimeType": "image/jpeg",
                            "naturalWidth": im.width, "naturalHeight": im.height}}]})
    print("anh nguoi dan", res.get("ok"), res.get("error", ""))
    assert res.get("ok")
for col, (vid, v) in enumerate(hm.VIDEOS.items()):
    ops = []
    for i, (line, a, b) in enumerate(v["clips"], 1):
        nid = f"pk79-{vid}-c{i}"
        if nid in have:
            continue
        sec = hm.seconds(line)
        text = (hm.PROMPT % (a, b, line)).replace("the reference image", f"@[node:{REF}]", 1)
        assert f"@[node:{REF}]" in text
        ops.append({"type": "add_node", "nodeType": "video", "id": nid, "title": f"PK{vid}-c{i} {sec}s",
                    "position": {"x": X0 + col * DX, "y": Y0 + (i - 1) * DY},
                    "metadata": {"generationMode": "video", "composerContent": text, "prompt": text, "status": "idle",
                                 "model": "flow::flow-omni-1.2-flash", "size": "9:16", "seconds": str(sec),
                                 "vquality": "720", "videoMode": "reference", "count": 1}})
        ops.append({"type": "connect_nodes", "fromNodeId": REF, "toNodeId": nid})
    if ops:
        res = call("canvas_apply_ops", {"ops": ops})
        print(vid, len(ops) // 2, "node", res.get("ok"), res.get("error", ""), flush=True)
        if not res.get("ok"):
            break
        time.sleep(1)

s = call("canvas_get_state", {})["result"]
ref = [n for n in s["nodes"] if n["id"] == REF]
print("canvas:", s.get("title"), "| node video:", sum(n["id"].startswith("pk79-") for n in s["nodes"]),
      "| anh ref:", ref and (ref[0].get("width"), ref[0].get("height"), str(ref[0].get("metadata", {}).get("content"))[:30]))

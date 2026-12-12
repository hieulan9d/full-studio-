"""Tạo ảnh AI cho video 01 trên canvas (Nano Banana 3), theo đợt 8 ảnh, xuất ra video-01/anh/<mã>.jpg.
Chạy lại thì chỉ tạo ảnh còn thiếu."""
import json, shutil, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, r"E:\antigravyti\full studio\apps\edit\canvas-tools")
from cv import call as _call  # noqa: E402
from phan_canh import PROMPTS, SHOTS, STYLE  # noqa: E402

MODEL = "flow::flow-nano-banana-3"
PROJECT = "/canvas/lP6NKB-EbWw2s84s-ovqe"
OUT = HERE / "anh"
OUT.mkdir(exist_ok=True)
MANIFEST = Path(r"E:\antigravyti\full studio\apps\canvas\exports\manifest.json")


def call(name, inp):
    for attempt in range(10):
        try:
            return _call(name, inp)
        except (ConnectionError, OSError):
            if name != "canvas_get_state" or attempt == 9:
                raise
            time.sleep(5)


def nodes():
    for _ in range(10):
        r = call("canvas_get_state", {})["result"]
        if r.get("hasCanvas"):
            return r["nodes"]
        call("site_navigate", {"path": PROJECT})
        time.sleep(8)
    sys.exit("canvas không mở")


def images():
    return {n["id"]: n for n in nodes() if n["type"] == "image"}


def key_of_images():
    """{mã cảnh: nodeId ảnh} suy ra từ dây nối: node chữ V01_<mã> -> config -> ảnh."""
    r = call("canvas_get_state", {})["result"]
    by_id = {n["id"]: n for n in r["nodes"]}
    out = {}
    for c in r["connections"]:
        src, dst = by_id.get(c["fromNodeId"]), by_id.get(c["toNodeId"])
        if src and dst and src["type"] == "config" and dst["type"] == "image" and str(src.get("title", "")).startswith("V01_"):
            out[src["title"][4:]] = dst["id"]
    return out


def export_new():
    """Xuất toàn canvas rồi chép các ảnh đã xong mà chưa có trong anh/."""
    done = {k: v for k, v in key_of_images().items() if not have(k) and images().get(v, {}).get("metadata", {}).get("status") == "success"}
    if not done:
        return 0
    node = next(n for n in nodes() if n["type"] == "export:folder")
    exp, ok = node["id"], False
    for attempt in range(8):
        # plugin chỉ xử lý yêu cầu khi node Xuất file nằm trong khung nhìn (canvas hay tự thu nhỏ khung)
        call("canvas_set_viewport", {"viewport": {"x": 300 - node["position"]["x"], "y": 200 - node["position"]["y"], "k": 1}})
        call("canvas_select_nodes", {"ids": [exp]})
        time.sleep(2)
        t0 = time.time()
        call("canvas_apply_ops", {"ops": [{"type": "update_node", "id": exp,
                                           "metadata": {"exportAll": True, "exportRequest": f"v01-{attempt}-{t0}"}}]})
        for _ in range(5):
            time.sleep(2)
            if MANIFEST.exists() and MANIFEST.stat().st_mtime > t0:
                ok = True
                break
        if ok:
            break
    if not ok:
        print("xuất file thất bại, thử lại vòng sau", flush=True)
        return 0
    time.sleep(3)
    items = {i["nodeId"]: i for i in json.loads(MANIFEST.read_text(encoding="utf-8"))["items"]}
    n = 0
    for key, nid in done.items():
        if nid in items and Path(items[nid]["path"]).exists():
            src = Path(items[nid]["path"])
            shutil.copy2(src, OUT / f"{key}{src.suffix}")
            n += 1
    return n


def have(key):
    return any(OUT.glob(f"{key}.*"))


keys = list(dict.fromkeys(k[3:] for _, k, _ in SHOTS if k.startswith("ai:")))
assert not [k for k in keys if k not in PROMPTS]
WINDOW, last_export = 10, time.time()
sent_at = {}
print("cần", sum(not have(k) for k in keys), "/", len(keys), flush=True)
while True:
    export_new()
    todo = [k for k in keys if not have(k)]
    if not todo:
        break
    mapping, cur = key_of_images(), images()
    status = {k: cur.get(mapping[k], {}).get("metadata", {}).get("status") for k in keys if k in mapping}
    loading = [k for k in todo if status.get(k) == "loading"]
    errors = [k for k in todo if status.get(k) == "error"]
    for k in errors:  # xoá ảnh lỗi để tạo lại
        node_ids = [n["id"] for n in nodes() if n.get("title") == f"V01_{k}"] + [mapping[k]]
        call("canvas_delete_nodes", {"ids": node_ids})
        print("tạo lại", k, flush=True)
    fresh = [k for k in todo if k not in mapping or status.get(k) == "error"]
    room = WINDOW - len(loading)
    for k in fresh[:max(0, room)]:
        i = len(sent_at)
        call("canvas_generate_image", {"prompt": PROMPTS[k] + STYLE, "title": f"V01_{k}", "model": MODEL,
                                       "size": "16:9", "count": 1, "x": 3200 + 1500 * (i // 6 % 4), "y": 340 * (i % 6)})
        sent_at[k] = time.time()
        time.sleep(2)
    print(f"có {sum(map(have, keys))}/{len(keys)}  đang tạo {len(loading)}  chờ gửi {max(0, len(fresh) - max(0, room))}", flush=True)
    if not loading and not fresh[:max(0, room)] and not errors:
        break  # không còn gì đang chạy mà vẫn thiếu: để người xem
    time.sleep(45)
print("thiếu:", [k for k in keys if not have(k)])

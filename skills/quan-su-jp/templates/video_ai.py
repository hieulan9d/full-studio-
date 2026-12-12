"""Tạo video AI (Flow omni flash, 16:9, 6 giây) từ ảnh anh-sach/<key>.jpg qua canvas, xuất về video-ai/<key>.mp4.
Chạy: python -I -u video_ai.py   (có thể chạy lại: bỏ qua clip đã có)"""
import base64, io, json, shutil, sys, time, uuid
from pathlib import Path

sys.path.insert(0, r"E:\antigravyti\full studio\apps\edit\canvas-tools")
sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding="utf-8")
from cv import call  # noqa: E402
from PIL import Image  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "video-ai"
MANIFEST = Path(r"E:\antigravyti\full studio\apps\canvas\exports\manifest.json")
MODEL, WINDOW, SECONDS = "flow::flow-omni-flash", 3, "6"
TAIL = " Photorealistic, cinematic, natural subtle motion, no text, no subtitles, no logos."

CLIPS = {
    "surface": "The submarine slowly rises and surfaces, water streaming off the black hull, waves rolling past, camera low near the water.",
    "fire_drill": "Crew in firefighting gear advance down the narrow steel corridor, thin smoke drifts, flashlight beams sweep.",
    "galley_smoke": "Steam rises from the pots in the tiny submarine galley, the cook stirs, light flickers softly.",
    "mess_laugh": "The sailors at the mess table laugh and talk, one lifts a cup, subtle handheld camera drift.",
    "bunk_room": "A sailor in a narrow bunk turns over and sighs, dim reading light, slow camera push-in.",
    "clock_red": "The red-lit wall clock ticks, the second hand moves, dust floats in the red light, slow push-in.",
    "sonar_screen": "Green sonar waveforms pulse and scroll across the screen, faint reflections flicker.",
    "reactor_glow": "The blue reactor glow pulses slowly, light shimmers across steel pipes, slow camera push-in.",
    "periscope": "The sailor rotates the periscope handles and peers through the eyepiece, slight camera drift.",
    "tired_watch": "The tired sailor on watch rubs his eyes and blinks slowly, instrument lights flicker, slow push-in.",
    "jp_sea": "Gentle waves roll toward the shore at sunset, Mount Fuji in the distance, clouds drift slowly.",
    "silent_run": "The submarine glides silently through dark water, small particles drift past, slow tracking shot.",
    "sunset_sub": "The submarine sail cuts through the waves at sunset, spray and wake, golden light glints.",
    "food_loading2": "The crane lowers supply pallets toward the submarine as crew guide them, dusk lights flicker.",
    "ice_under": "The submarine glides under the ice sheet, light shafts through cracks, slow camera drift.",
}


def state():
    r = call("canvas_get_state", {})["result"]
    return r, {n["id"]: n for n in r["nodes"]}


def add_job(key):
    im = Image.open(HERE / "anh-sach" / f"{key}.jpg").convert("RGB")
    im.thumbnail((1280, 720))
    b = io.BytesIO()
    im.save(b, "JPEG", quality=88)
    data = "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
    img, vid = f"image-{uuid.uuid4()}", f"video-{uuid.uuid4()}"
    comp = f"@[node:{img}] {CLIPS[key]}{TAIL}"
    meta = {"generationMode": "video", "composerContent": comp, "prompt": comp, "status": "idle", "model": MODEL,
            "size": "16:9", "seconds": SECONDS, "vquality": "720", "videoMode": "frames"}
    y = 3000 + abs(hash(key)) % 4000
    ops = [{"type": "add_node", "nodeType": "image", "id": img, "title": key, "position": {"x": 9000, "y": y},
            "metadata": {"content": data, "status": "success"}},
           {"type": "add_node", "nodeType": "video", "id": vid, "title": f"V_{key}", "position": {"x": 9400, "y": y}, "metadata": meta},
           {"type": "connect_nodes", "fromNodeId": img, "toNodeId": vid},
           {"type": "run_generation", "nodeId": vid, "mode": "video", "prompt": comp}]
    call("canvas_apply_ops", {"ops": ops})
    return vid, comp


def export_videos(ids):
    r, N = state()
    e = next(n for n in r["nodes"] if n["type"] == "export:folder")
    for attempt in range(4):
        call("canvas_set_viewport", {"viewport": {"x": 300 - e["position"]["x"], "y": 200 - e["position"]["y"], "k": 1}})
        call("canvas_select_nodes", {"ids": [e["id"]]})
        time.sleep(2)
        t0 = time.time()
        call("canvas_apply_ops", {"ops": [{"type": "update_node", "id": e["id"], "metadata": {"exportAll": True, "exportRequest": f"vai{attempt}-{t0}"}}]})
        for _ in range(60):
            time.sleep(3)
            if MANIFEST.stat().st_mtime > t0:
                break
        time.sleep(3)
        items = {i["nodeId"]: i for i in json.load(open(MANIFEST, encoding="utf-8"))["items"]}
        if all(i in items for i in ids.values()):
            break
    n = 0
    for key, vid in ids.items():
        if vid in items:
            shutil.copy2(items[vid]["path"], OUT / f"{key}.mp4")
            n += 1
    return n


def main():
    OUT.mkdir(exist_ok=True)
    r, N = state()
    done, stale = {}, []
    for n in r["nodes"]:
        t = n.get("title", "")
        if n["type"] == "video" and t.startswith("V_"):
            if n["metadata"].get("status") == "success":
                done[t[2:]] = n["id"]
            else:
                stale.append(n["id"])
    for c in r["connections"]:  # ảnh nguồn của node treo cũng xoá
        if c["toNodeId"] in stale:
            stale.append(c["fromNodeId"])
    if stale:
        call("canvas_delete_nodes", {"ids": stale})
    todo = [k for k in CLIPS if not (OUT / f"{k}.mp4").exists() and k not in done]
    print("đã xong trên canvas:", sorted(done), "| cần tạo:", len(todo), flush=True)
    running, failed, retry = {}, [], {}
    queue = list(todo)
    while queue or running:
        while queue and len(running) < WINDOW:
            k = queue.pop(0)
            vid, comp = add_job(k)
            running[k] = (vid, time.time())
            print("gửi", k, flush=True)
            time.sleep(4)
        time.sleep(10)
        r, N = state()
        for k, (vid, t0) in list(running.items()):
            n = N.get(vid)
            st = n["metadata"].get("status") if n else "mất"
            if st == "success":
                done[k] = vid
                del running[k]
                print("xong", k, int(time.time() - t0), "s", flush=True)
            elif st in ("error", "mất") or time.time() - t0 > 900:
                del running[k]
                retry[k] = retry.get(k, 0) + 1
                err = str(n["metadata"].get("errorDetails", ""))[:160] if n else ""
                print("lỗi", k, retry[k], err, flush=True)
                if retry[k] < 2:
                    queue.append(k)
                else:
                    failed.append(k)
    print("tạo xong:", len(done), "lỗi:", failed, flush=True)
    if done:
        print("đã chép", export_videos(done), "clip vào", OUT, flush=True)


if __name__ == "__main__":
    main()

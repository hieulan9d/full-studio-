# Hướng Dẫn AI — Playbook Dùng Infinite Canvas & Full Studio

Tài liệu này giúp AI (Claude, Codex, Antigravity, v.v.) thao tác trực tiếp với **Infinite Canvas** qua MCP, tạo ảnh/video/giọng đọc, xuất file an toàn và tối ưu credit mà không cần đọc toàn bộ mã nguồn thư mục dự án.

---

## 1. Tổng quan dịch vụ & cổng cục bộ

| Thành phần | Địa chỉ / Đường dẫn | Ghi chú |
|---|---|---|
| Web Canvas | `http://127.0.0.1:3100` | Giao diện Canvas & tài liệu tĩnh `/huong-dan-ai.md` |
| MCP `infinite-canvas` | `http://127.0.0.1:17371` | Điều khiển Canvas (đọc/tạo/sửa/xóa node, tạo ảnh & video) |
| Proxy cục bộ & Export | `http://127.0.0.1:23210` | Chuyển tiếp API + endpoint `/__export` & `/__export/file/<name>` |
| VoiceStudio TTS | `http://127.0.0.1:3900` | Tạo giọng đọc tiếng Việt / đa ngôn ngữ (`engine=omnivoice`) |
| 9router (tùy chọn) | `http://127.0.0.1:20128` | Chỉ dùng khi bật kênh `9router::cx/gpt-image-*` |
| Output CLI mặc định | `E:\XUAT-VIDEO\AI` | Thư mục lưu kết quả khi chạy các script CLI batch |

Kiểm tra nhanh trạng thái Canvas trước khi làm việc:
- Gọi `canvas_get_summary` để xem dự án hiện tại và danh sách node rút gọn.
- Gọi `canvas_get_nodes` để đọc chi tiết nội dung thẻ hướng dẫn hoặc kiểm tra trạng thái (`loading` / `success` / `error`).

---

## 2. Tạo ảnh qua MCP (`canvas_generate_image`)

### 2.1. Google Flow (Khuyên dùng)
- **Model**:
  - `flow::flow-nano-banana-3` *(khuyên dùng — chất lượng & tốc độ tốt nhất)*
  - `flow::flow-nano-banana-2-1`
  - `flow::flow-nano-banana-2-lite`
  - `flow::flow-nano-banana-pro`
- **Tham số `size`**: truyền chuỗi tỉ lệ `"16:9"`, `"9:16"`, hoặc `"1:1"`.
- **Đặc điểm ảnh**:
  - Độ phân giải trả về ~`2720x1530` (với 16:9).
  - Có thể xuất hiện dấu sao watermark nhỏ ở góc dưới bên phải vùng `(W-340, H-340) - (W-160, H-160)`.
- **Xử lý lỗi & bố cục**:
  - Nếu node treo ở trạng thái `loading` quá `180–240` giây hoặc chuyển sang `error` → gọi `canvas_delete_nodes` xóa node hỏng rồi gửi lại.
  - Sắp xếp các ảnh tạo hàng loạt theo **lưới dọc 6 hàng** để dễ rà soát và xuất nhóm.

Ví dụ payload MCP (`canvas_generate_image` — Flow):
```json
{
  "prompt": "Cinematic wide shot of a sunlit misty mountain valley at dawn, soft golden rim light, ultra detailed, 35mm film grain",
  "model": "flow::flow-nano-banana-3",
  "size": "16:9",
  "x": 0,
  "y": 0
}
```

### 2.2. Muse (`muse::muse-image`)
- **QUAN TRỌNG — Bắt buộc truyền kích thước pixel cụ thể**:
  - Dọc `9:16` → `"1152x2016"`
  - Ngang `16:9` → `"1536x864"`
  - Vuông `1:1` → `"1024x1024"`
- **CẤM** truyền chuỗi tỉ lệ (`"16:9"`, `"9:16"`, `"1:1"`) cho Muse vì sẽ trả về ảnh rất nhỏ và mờ (`498x280`).
- Ảnh từ Muse **không có dấu sao watermark**.

Ví dụ payload MCP (`canvas_generate_image` — Muse):
```json
{
  "prompt": "Studio product photography of a ceramic tea cup on dark slate, soft diffused key light, sharp focus",
  "model": "muse::muse-image",
  "size": "1536x864",
  "x": 520,
  "y": 0
}
```

### 2.3. GPT Image (`9router::cx/gpt-image-*`)
- Chỉ gọi khi dịch vụ 9router trên cổng `:20128` đang chạy và đã cấu hình kênh trong Cài đặt.

---

## 3. Tạo video qua MCP (`canvas_generate_video`)

### 3.1. Google Flow
- **Model**:
  - `flow::flow-omni-1.2-flash`: thời lượng `3–15s`
  - `flow::flow-omni-1.1-flash`: thời lượng `3–10s`
- **Cơ chế điểm & tự động chuyển dự phòng**:
  - Tài khoản có số điểm `≤ Điểm tối thiểu` sẽ được bỏ qua khi tạo video (nhưng vẫn dùng bình thường để tạo ảnh).
  - Khi Flow báo `"hoạt động bất thường"` hoặc hết điểm trên toàn bộ tài khoản Flow → hệ thống tự động chuyển dự phòng sang **Gemini web**.
  - Gặp lỗi UI tạm thời → driver tự đóng/mở lại Brave + tạo project mới và thử lại tối đa 2 lần.
  - Gặp **CAPTCHA**, yêu cầu **đăng nhập**, hoặc **vi phạm chính sách** → dừng ngay để người dùng xử lý.

Ví dụ payload MCP (`canvas_generate_video` — Flow, có ảnh tham chiếu):
```json
{
  "prompt": "Slow dolly-in camera movement, gentle wind moving the grass and mist, warm morning sunlight, no speech, mouth closed, no talking, no text overlays, no captions, no logos",
  "model": "flow::flow-omni-1.2-flash",
  "seconds": "6",
  "size": "16:9",
  "referenceNodeIds": ["<image-node-id>"]
}
```

### 3.2. Gemini Web (`gemini-web::gemini-web-video`)
- Dùng trực tiếp hoặc làm kênh dự phòng khi Flow hết điểm / bị giới hạn.
- Khi tài khoản chạm `LIMIT`, hệ thống tự đánh dấu nghỉ trong ngày cho tài khoản đó.

### 3.3. Muse (`muse::muse-video`)
- Thời lượng hỗ trợ: `1–10s`.
- **Giới hạn song song**: tối đa `WINDOW = 5` luồng chạy đồng thời; mỗi lần gửi cách nhau `2–5s`.
- **LƯU Ý TỌA ĐỘ**: **KHÔNG** truyền `x`/`y` trực tiếp vào `canvas_generate_video` với Muse. Hãy gửi lệnh tạo video trước, chờ ~3 giây để node được tạo trên Canvas rồi dùng `canvas_move_nodes` để sắp xếp vị trí.
- Video Muse **không có dấu sao watermark**.

Ví dụ payload MCP (`canvas_generate_video` — Muse + `canvas_move_nodes`):
```json
// Bước 1: canvas_generate_video (không truyền x, y)
{
  "prompt": "Smooth slow-motion shot of ocean waves rolling onto black sand beach at sunset, cinematic lighting, no speech, mouth closed, no talking, no text overlays, no captions, no logos",
  "model": "muse::muse-video",
  "seconds": "5",
  "referenceNodeIds": ["<image-node-id>"]
}

// Bước 2: chờ ~3s, sau đó gọi canvas_move_nodes
{
  "moves": [{ "id": "<video-node-id>", "x": 1040, "y": 0 }]
}
```

---

## 4. Giọng đọc VoiceStudio TTS

VoiceStudio chạy tại `http://127.0.0.1:3900`. Có 2 cách tạo giọng đọc:
1. Gọi trực tiếp `POST http://127.0.0.1:3900/generate` (`multipart/form-data`) với các trường: `text`, `language`, `engine=omnivoice`, `ref_audio`, `ref_text`, `seed`.
2. Tạo node **Audio** ngay trên Canvas (đi qua proxy `:23210`).

Sau khi sinh audio, nên dùng `faster-whisper` để kiểm tra lại xem giọng đọc có bị nuốt chữ, sai dấu hoặc lặp câu hay không.

### Ví dụ `curl`
```bash
curl -X POST "http://127.0.0.1:3900/generate" \
  -F "text=Xin chào, đây là bản thu thử nghiệm cho cảnh mở đầu." \
  -F "language=vi" \
  -F "engine=omnivoice" \
  -F "ref_audio=@E:/voices/sample.wav" \
  -F "ref_text=Nội dung mẫu trùng khớp với file giọng tham chiếu." \
  -F "seed=42" \
  --output "E:/XUAT-VIDEO/AI/scene_01.wav"
```

### Ví dụ Python (`requests`)
```python
import requests

url = "http://127.0.0.1:3900/generate"
data = {
    "text": "Xin chào, đây là bản thu thử nghiệm cho cảnh mở đầu.",
    "language": "vi",
    "engine": "omnivoice",
    "ref_text": "Nội dung mẫu trùng khớp với file giọng tham chiếu.",
    "seed": "42",
}
with open(r"E:\voices\sample.wav", "rb") as ref_file:
    files = {"ref_audio": ("sample.wav", ref_file, "audio/wav")}
    resp = requests.post(url, data=data, files=files, timeout=300)
    resp.raise_for_status()
    with open(r"E:\XUAT-VIDEO\AI\scene_01.wav", "wb") as out:
        out.write(resp.content)
```

---

## 5. Xuất file từ Canvas (`export:folder`)

Khi cần lưu ảnh/video từ Canvas ra ổ cứng cục bộ qua plugin xuất thư mục (`export:folder`):

1. **Căn khung & chọn node**:
   - Gọi `canvas_set_viewport` để hiển thị vùng chứa các node cần xuất.
   - Gọi `canvas_select_nodes` với danh sách `ids` của các node cần xuất.
   - Chờ ~`2 giây`.
2. **Kích hoạt xuất**:
   - Đảm bảo có node loại `export:folder` trên Canvas (nếu chưa có thì tạo mới).
   - Dùng `canvas_update_node` đổi `metadata.exportRequest` (ví dụ tăng timestamp / chuỗi mới) để kích hoạt xuất các node đang chọn lên proxy cục bộ.
3. **Tải file từ proxy `:23210`**:
   - Lấy danh sách file đã xuất:
     ```bash
     curl http://127.0.0.1:23210/__export
     ```
   - Tải từng file về thư mục dự án:
     ```bash
     curl -o "E:/XUAT-VIDEO/AI/output_01.mp4" "http://127.0.0.1:23210/__export/file/<name>"
     ```
4. **Dọn gọn Canvas**:
   - Sau khi xác nhận file đã lưu đầy đủ và mở được trên ổ đĩa, gọi `canvas_delete_nodes` xóa các node media đã lưu để giảm dung lượng IndexedDB và giữ Canvas mượt.

---

## 6. CLI batch tùy chọn (`<canvas>/desktop/`)

Khi cần chạy lô lớn ngoài giao diện Canvas, có thể dùng các CLI có sẵn trong thư mục `<canvas>/desktop/` (kết quả mặc định lưu vào `E:\XUAT-VIDEO\AI`):

```powershell
# Kiểm tra tài khoản & tạo ảnh/video bằng Google Flow CLI
node "<canvas>\desktop\flow-cli.js" --help

# Chạy driver Gemini Web cho video
node "<canvas>\desktop\gemini-driver.js" --help

# Chạy batch nhiều prompt cùng lúc
node "<canvas>\desktop\ai-batch.js" --help
```

*(Thay `<canvas>` bằng đường dẫn thư mục `canvas` của bộ cài hiện tại.)*

---

## 7. Quy tắc an toàn prompt & tiết kiệm credit

1. **Duyệt trước khi chạy hàng loạt**: luôn trình bày kịch bản, danh sách cảnh, số lượng ảnh/video và thời lượng dự kiến để người dùng xác nhận trước khi gọi tạo hàng loạt.
2. **Clip không lời thoại**: luôn thêm cụm sau vào cuối prompt video để tránh AI tự chèn giọng nói rác hoặc phụ đề hỏng:
   ```text
   no speech, mouth closed, no talking, no text overlays, no captions, no logos
   ```
3. **An toàn kiểm duyệt trên Google Flow**: tránh dùng các từ khóa nhạy cảm liên quan đến trẻ em, bạo lực, máu me hoặc thương tích để không bị từ chối và lãng phí lượt thử.
4. **Xử lý job treo**: không gửi lặp vô hạn khi lỗi; với ảnh Flow treo `loading` > 180–240s thì xóa node và gửi lại tối đa 1–2 lần, nếu vẫn lỗi hãy báo rõ cho người dùng.

---

## 8. Hướng dẫn chi tiết các Plugin Canvas cho AI (kèm Payload JSON mẫu)

Cả **7 plugin cục bộ** đều được tự động bật sẵn trên Canvas. AI có thể tạo trực tiếp bằng `canvas_apply_ops` (`type: "add_node"`) hoặc qua công cụ `create_diagram_node` trong Trợ lý Kênh AI:

| `nodeType` | Kích thước mặc định | `metadata` chính | Công dụng & lưu ý quan trọng |
|---|---|---|---|
| `markdown:doc` | `480x420` | `{ "content": "# ..." }` | Tài liệu Markdown, bảng phân cảnh, checklist; xuất `resource` văn bản để nối thẳng sang node sinh ảnh/video. |
| `svg:vector` | `520x360` | `{ "content": "<svg ...>...</svg>" }` | Sơ đồ luồng, wireframe, biểu đồ vector sắc nét; có nút **📸 Xuất PNG** 2× tạo node Ảnh nối sẵn. |
| `html:render` | `560x400` | `{ "content": "<!doctype html>..." }` | Thẻ HTML/CSS/JS, infographic, dashboard tương tác; có nút **Tương tác ⇄ Di chuyển** & **📸 Xuất PNG** 2×. |
| `director-desk:studio` | `350x290` | `{}` | Bàn Đạo Diễn 3D: nối ảnh thường hoặc `panorama:viewer` vào làm nền 360°; chụp góc máy hoặc quay 3D tự tách `Khung đầu (3D)` + `Khung cuối (3D)`, có 2 nút 1-click **`🎬 Video Flow`** (`frames`) và **`🎬 Video Muse`**. **Lưu ý cho AI:** truyền ID **ảnh góc máy** vào `referenceNodeIds` của Flow/Muse, **KHÔNG** truyền video `.webm`. |
| `panorama:viewer` | `480x300` | `{}` | Trình xem ảnh toàn cảnh 360°: nhận ảnh equirectangular tỉ lệ 2:1 từ node Ảnh nối vào, có thể nối tiếp sang `director-desk:studio`. |
| `sticky-note:note` | `240x200` | `{ "content": "...", "pluginColor": "#fde68a" }` | Ghi chú dán màu để đánh dấu trạng thái/phân nhóm. 6 mã màu gợi ý: `#fde68a` (vàng), `#fca5a5` (đỏ nhạt), `#fdba74` (cam), `#a7f3d0` (xanh lá), `#bfdbfe` (xanh dương), `#ddd6fe` (tím). |
| `export:folder` | `320x240` | `{ "exportRequest": "...", "exportAll": false }` | Xuất file chủ động theo nhóm node đang chọn qua proxy `:23210/__export` (khác với Tự lưu tự động ghi `metadata.diskPath` ngay khi tạo media xong). |

### a) Tạo bảng phân cảnh `markdown:doc` + nhãn `sticky-note:note` (`canvas_apply_ops`)
```json
{
  "ops": [
    {
      "type": "add_node",
      "id": "sb-ep01",
      "nodeType": "markdown:doc",
      "title": "Bảng phân cảnh Tập 01",
      "position": { "x": 0, "y": 0 },
      "width": 480,
      "height": 420,
      "metadata": {
        "content": "## Phân cảnh Tập 01\n\n| Cảnh | Góc máy | Thời lượng | Ghi chú |\n|---|---|---|---|\n| C01 | Toàn cảnh bình minh | 6s | Nền 360° |\n| C02 | Cận cảnh nhân vật | 5s | Không lời thoại |"
      }
    },
    {
      "type": "add_node",
      "id": "note-c01",
      "nodeType": "sticky-note:note",
      "title": "Nhãn C01",
      "position": { "x": 520, "y": 0 },
      "width": 240,
      "height": 200,
      "metadata": {
        "content": "ƯU TIÊN: Chốt nền 360° trước khi quay góc máy 3D.",
        "pluginColor": "#fde68a"
      }
    }
  ]
}
```

### b) Vẽ sơ đồ `svg:vector` và thẻ `html:render` (`canvas_apply_ops`)
```json
{
  "ops": [
    {
      "type": "add_node",
      "id": "flow-svg",
      "nodeType": "svg:vector",
      "title": "Sơ đồ quy trình sản xuất",
      "position": { "x": 0, "y": 480 },
      "width": 520,
      "height": 360,
      "metadata": {
        "content": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 520 200'><rect x='16' y='64' width='130' height='64' rx='12' fill='#bfdbfe'/><text x='81' y='101' text-anchor='middle' font-size='15' font-family='sans-serif'>1. Kịch bản</text><rect x='195' y='64' width='130' height='64' rx='12' fill='#a7f3d0'/><text x='260' y='101' text-anchor='middle' font-size='15' font-family='sans-serif'>2. Ảnh / 3D</text><rect x='374' y='64' width='130' height='64' rx='12' fill='#fde68a'/><text x='439' y='101' text-anchor='middle' font-size='15' font-family='sans-serif'>3. Video</text><path d='M146 96 H195 M325 96 H374' stroke='#334155' stroke-width='2.5'/></svg>"
      }
    },
    {
      "type": "add_node",
      "id": "card-html",
      "nodeType": "html:render",
      "title": "Thẻ tổng quan tiến độ",
      "position": { "x": 560, "y": 480 },
      "width": 560,
      "height": 400,
      "metadata": {
        "content": "<!doctype html><html><body style='margin:0;padding:20px;font-family:sans-serif;background:#0f172a;color:#f8fafc'><h2 style='margin:0 0 12px'>Tiến độ Tập 01</h2><div style='display:grid;grid-template-columns:1fr 1fr;gap:12px'><div style='background:#1e293b;padding:14px;border-radius:12px'><b>Ảnh khóa</b><div>12 / 12</div></div><div style='background:#1e293b;padding:14px;border-radius:12px'><b>Video AI</b><div>6 / 12</div></div></div></body></html>"
      }
    }
  ]
}
```

### c) Chuỗi dựng cảnh 3D: `Ảnh 360° -> panorama:viewer -> director-desk:studio -> Ảnh góc máy -> Video Flow (frames) / Video Muse`
1. Tạo ảnh toàn cảnh 360° (equirectangular 2:1) bằng `canvas_generate_image` (ví dụ `id` trả về là `<pano-img-id>`).
2. Tạo node `panorama:viewer` + `director-desk:studio` và nối dây bằng `canvas_apply_ops`:
```json
{
  "ops": [
    {
      "type": "add_node",
      "id": "pano-view-1",
      "nodeType": "panorama:viewer",
      "title": "Xem 360° Bối cảnh",
      "position": { "x": 520, "y": 0 },
      "width": 480,
      "height": 300,
      "metadata": {}
    },
    {
      "type": "add_node",
      "id": "desk-3d-1",
      "nodeType": "director-desk:studio",
      "title": "Bàn Đạo Diễn 3D",
      "position": { "x": 1060, "y": 0 },
      "width": 350,
      "height": 290,
      "metadata": {}
    },
    { "type": "connect_nodes", "fromNodeId": "<pano-img-id>", "toNodeId": "pano-view-1" },
    { "type": "connect_nodes", "fromNodeId": "pano-view-1", "toNodeId": "desk-3d-1" }
  ]
}
```
3. Trong `director-desk:studio`, người dùng xoay máy quay để chụp **Ảnh góc máy** hoặc quay 3D (tự tách 2 node ảnh `Khung đầu (3D)` và `Khung cuối (3D)`), rồi có thể bấm trực tiếp **`🎬 Video Flow`** (`frames`) / **`🎬 Video Muse`**, hoặc AI gọi `canvas_generate_video` với ID ảnh góc máy:
```json
{
  "prompt": "Smooth cinematic dolly shot moving forward through the sunlit courtyard, natural wind motion, no speech, mouth closed, no talking, no text overlays, no captions, no logos",
  "model": "flow::flow-omni-1.2-flash",
  "seconds": "6",
  "size": "16:9",
  "referenceNodeIds": ["<start-frame-image-id>", "<end-frame-image-id>"]
}
```
*(Bắt buộc truyền ID **node Ảnh góc máy / Khung đầu–Khung cuối**, tuyệt đối KHÔNG truyền node video `.webm` quay từ 3D vào `referenceNodeIds` của Flow/Muse.)*

---

## 9. Các tính năng Workbench mới

1. **Tự động lưu media dự án ra đĩa**: khi tạo xong Ảnh, Video hoặc Âm thanh trên Canvas, hệ thống tự động lưu file vào `<outputDir>/projects/<slug>/` kèm `manifest.json` (qua Electron IPC hoặc dự phòng `POST http://127.0.0.1:23210/__export?project=...`) và ghi `diskPath` + `projectExportDir` lên `node.metadata`.
2. **MCP `canvas-agent` cục bộ gọn nhẹ & an toàn**:
   - Hỗ trợ `canvas_get_state` với bộ lọc (`projectId`, `ids`, `types`, `status`, `keyword`, `selectedOnly`, `offset`, `limit`) và `canvas_get_nodes` để đọc chi tiết node không kèm `data:` khổng lồ.
   - Các lệnh ghi (`canvas_apply_ops` / `canvas_create_attachment_nodes`) kiểm tra `projectId` / `targetProjectId` chống ghi nhầm dự án và trả biên nhận delta gọn nhẹ.
3. **Đủ 7 plugin cục bộ tự động bật**: `export:folder`, `svg:vector`, `html:render` (có nút Xuất PNG 2×), `markdown:doc`, `director-desk:studio` (Bàn Đạo Diễn 3D), `panorama:viewer` (Ảnh 360°) và `sticky-note:note` (Ghi chú dán màu).
4. **Thống kê API & Sức khỏe tài khoản**: bấm nút **Thống kê** trên thanh công cụ trên cùng để xem tổng lượt gọi, tỉ lệ thành công, độ trễ theo kênh, trạng thái điểm/hạn mức trực tiếp của tài khoản Google Flow & Gemini Web và nhật ký gọi API.
5. **Trợ lý Kênh AI ngay cạnh phải**: mở bảng **Agent** và dùng tab **Trợ lý Kênh AI** (mặc định) để chat trực tiếp bằng kênh văn bản OpenAI-compatible đã cấu hình, có tool-calling thao tác trực tiếp trên Canvas; tab **Codex CLI** vẫn giữ nguyên kết nối MCP `:17371` chạy nền.

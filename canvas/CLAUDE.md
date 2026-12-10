# Infinity Studio (`canvas/`) — Hướng dẫn cho AI

File này **tự đủ 100%** cho mọi AI chỉ được trỏ vào thư mục `canvas/` (không cần đọc repo cha). Đọc kỹ trước khi tạo ảnh, video, giọng đọc hoặc xuất file. Trả lời người dùng bằng **tiếng Việt**, ngắn gọn, rõ ràng.

---

## 1. Dịch vụ, cổng & thư mục xuất

Trước khi gọi bất kỳ dịch vụ nào, kiểm tra dịch vụ đang chạy (ví dụ `canvas_get_summary` / `canvas_get_state` hoặc `curl http://127.0.0.1:3900/v1/models`). Nếu `ConnectionRefused`, nhờ người dùng mở `FullStudio.exe` hoặc `canvas/app.bat`, đợi ~15 giây rồi thử lại.

| Dịch vụ | Địa chỉ / Cổng | Vai trò |
|---|---|---|
| **Canvas Web UI** | `http://127.0.0.1:3100` | Giao diện canvas; bản hướng dẫn AI dạng HTTP tại `http://127.0.0.1:3100/huong-dan-ai.md` |
| **Canvas Agent (MCP)** | `http://127.0.0.1:17371` | Server MCP `infinite-canvas` để AI tạo/sửa/xóa/di chuyển node trên canvas |
| **Proxy cục bộ** | `http://127.0.0.1:23210` | Tránh CORS cho VoiceStudio / Muse API ngoài; phục vụ file xuất tại `/__export` |
| **VoiceStudio TTS** | `http://127.0.0.1:3900` | Ứng dụng cài ngoài (`VoiceStudio.exe`) tạo giọng đọc (`omnivoice`) |
| **muse2api** *(tùy chọn)* | `http://127.0.0.1:18610` | Cầu nối Muse cục bộ (đóng là bình thường nếu đang dùng `muse-remote.local.json`) |
| **9router** *(tùy chọn)* | `http://127.0.0.1:20128` | Kênh `9router::cx/gpt-image-*` khi được bật |

- **Thư mục xuất CLI mặc định:** `E:\XUAT-VIDEO\AI` (có thể đổi bằng biến môi trường `OUTPUT_DIR` hoặc `outputDir` trong `%APPDATA%\infinite-canvas-flow-config.json`).
- **Bảo mật:** Token MCP nằm tại `%USERPROFILE%\.infinite-canvas\canvas-agent.json`; key Muse ngoài nằm tại `muse-remote.local.json`. **Tuyệt đối không đọc ra, in ra log hay commit token, API key, cookie, `*.local.json`.**

---

## 2. Tạo ảnh qua MCP (`canvas_generate_image`)

### 2.1 Google Flow Image (`flow::*`)
- **Model IDs:**
  - `flow::flow-nano-banana-3` *(khuyên dùng)*
  - `flow::flow-nano-banana-2-1`
  - `flow::flow-nano-banana-2-lite`
  - `flow::flow-nano-banana-pro` *(Google thông báo ngừng 22/12/2026)*
- **Tham số `size`:** truyền chuỗi tỉ lệ `"16:9"`, `"9:16"`, hoặc `"1:1"`.
- **Đầu ra & watermark:** độ phân giải thường ~`2720x1530` (đôi khi `1344x756`). Có thể có dấu sao Gemini ở góc dưới phải trong vùng **`(W-340, H-340)` đến `(W-160, H-160)`** — có thể xóa tùy chọn (inpaint) khi hậu kỳ.
- **Điểm tín dụng:** `minCredits.image = 0` — tạo ảnh Flow vẫn chạy bình thường ngay cả khi tài khoản có `credits <= minCredits.video` (mặc định 50).
- **Xử lý job treo / lỗi:** theo dõi `loading_since` của từng node; nếu node kẹt ở `loading` quá **180–240 giây** hoặc chuyển sang `error`, xóa trọn chuỗi node (text + config + image) bằng `canvas_delete_nodes` (khóa `ids`) rồi gửi lại.
- **Bố cục trên canvas:** xếp gọn dạng **lưới dọc 6 hàng**:
  - `x = base + 1500 * (i // 6 % 4)`
  - `y = 340 * (i % 6)`

### 2.2 Muse Image (`muse::muse-image`)
- **QUAN TRỌNG — BẮT BUỘC truyền kích thước pixel chính xác trong `size`.** Không bao giờ truyền chuỗi tỉ lệ (`"16:9"`, `"9:16"`...) vì API sẽ rơi về ảnh xem trước mờ `498x280`:

| Tỉ lệ khung hình | Giá trị `size` bắt buộc |
|---|---|
| `9:16` | `"1152x2016"` |
| `16:9` | `"1536x864"` |
| `1:1` | `"1024x1024"` |

- **Watermark:** **Không có** dấu sao Gemini — dùng trực tiếp, không cần bước xóa sao.
- **Kết nối:** chạy qua kênh `muse::*` (tự dùng endpoint ngoài trong `muse-remote.local.json` nếu có; không cần cổng `18610` mở khi dùng API ngoài).

### 2.3 GPT Image (`9router::*`)
- **Model IDs:** `9router::cx/gpt-image-*` (chỉ dùng khi dịch vụ `9router` tại `http://127.0.0.1:20128` đang chạy).

---

## 3. Tạo video qua MCP (`canvas_generate_video`)

### 3.1 Google Flow Video (`flow::*`)
- **Model IDs & thời lượng:**
  - `flow::flow-omni-1.2-flash`: **3–15 giây** *(khuyên dùng)*
  - `flow::flow-omni-1.1-flash`: **3–10 giây**
- **Tham chiếu:** tối đa 7 ảnh tham chiếu (≤ 2 ảnh mặc định chế độ Khung hình đầu/cuối; nhiều hơn là Thành phần). Không dùng video/âm thanh làm tham chiếu.
- **Quản lý điểm tín dụng (`minCredits.video`, mặc định `50`):**
  - Tài khoản có `credits <= minCredits.video` sẽ tự bị bỏ qua cho **video** (không mở Brave), nhưng vẫn được dùng để tạo **ảnh**.
  - Sau khi tạo xong 1 video mà số điểm còn lại `<= minCredits.video`, driver tự đóng cửa sổ Brave của tài khoản đó.
- **Tự động chuyển dự phòng sang Gemini web:**
  - Khi Flow video báo `"hoạt động bất thường"` / `"unusual activity"` (driver đóng cửa sổ Flow trước) **hoặc** tất cả tài khoản Flow đều cạn / `<= minCredits.video`, hệ thống tự động chuyển việc sang `gemini-web` (giữ nguyên ảnh tham chiếu).
- **Thử lại có giới hạn (bounded retry):**
  - Với lỗi UI / mạng / render tạm thời (không phải chống bot), driver tự đóng Brave → đợi `3000 * attempt` ms → mở lại → tạo **project Flow mới** → thử lại tối đa **2 lần** (tổng tối đa 3 lượt).
  - Lỗi ở bước tải video chỉ tải lại 1 lần (`fetchVideo`), không tạo lại để tránh mất thêm điểm.
- **Dừng ngay lập tức (KHÔNG tự thử lại, KHÔNG chuyển dự phòng sang Gemini web):**
  - CAPTCHA / xác minh (`captcha`, `google.com/sorry`, `xác minh`)
  - Yêu cầu đăng nhập (`Cần đăng nhập`, `accounts.google`)
  - Từ chối theo chính sách nội dung (`vi phạm`, `policy`, `chính sách`, `từ chối`)
- **Tự dọn Brave khi thoát app:** đóng cửa sổ Electron tự gọi `stopAll()`, đóng sạch mọi cửa sổ Brave của Flow và Gemini.

### 3.2 Gemini Web Video (`gemini-web::gemini-web-video`)
- **Model ID:** `gemini-web::gemini-web-video`
- **Thông số:** chỉ chọn được tỉ lệ `"16:9"` hoặc `"9:16"` (không chọn được số giây; đầu ra thường 10s, 720p, có âm thanh và dấu sao góc dưới phải).
- **Nghỉ theo ngày:** chỉ đánh dấu tài khoản nghỉ hết ngày (`limitedDay`) khi gặp lỗi hạn mức ngày (`LIMIT`). Nếu Gemini làm mờ nút "Tạo video" do gần chạm khung hạn mức, driver chuyển tài khoản khác mà không khóa cả ngày.
- **Thử lại có giới hạn:** tối đa **2 lần** với lỗi tạm thời (đóng/mở Brave, đợi `3000 * attempt` ms). Không tự thử lại khi gặp CAPTCHA, đăng nhập, xác minh, chính sách.

### 3.3 Muse Video (`muse::muse-video`)
- **Tham số `canvas_generate_video`:**
  - `model`: `"muse::muse-video"`
  - `referenceNodeIds`: `[img_node_id]` (chỉ dùng ảnh tham chiếu đầu tiên làm khung hình đầu)
  - `size`: `"16:9"` hoặc `"9:16"`
  - `seconds`: `"1"` đến `"10"` (mặc định `"6"`)
- **Song song & giãn cách:** chạy tối đa **`WINDOW = 5`** luồng đồng thời, giãn cách **2–5 giây** giữa các lần gửi liên tiếp.
- **BẪY BỐ CỤC (quan trọng):** **KHÔNG** truyền `x`/`y` trực tiếp vào `canvas_generate_video` (dễ khiến node config kẹt ở `idle` và không tạo node video). Gửi lệnh trước, đợi ~3 giây, rồi dùng `canvas_move_nodes` di chuyển trọn chuỗi `[ref_img] -> [text] -> [config] -> [video]` vào **lưới dọc 6 hàng**.
- **Watermark:** **Không có** dấu sao góc dưới phải — không cần inpaint/xóa sao.

---

## 4. Giọng đọc với VoiceStudio (`:3900`)

### 4.1 Gọi trực tiếp qua HTTP (`POST /generate`)
VoiceStudio chạy tại `http://127.0.0.1:3900` (API trực tiếp hoặc OpenAI-compatible `/v1/audio/speech`). Ví dụ gọi `POST /generate` dạng `multipart/form-data`:

```bash
curl -X POST http://127.0.0.1:3900/generate \
  -F "text=Xin chào, đây là bản thu thử giọng đọc." \
  -F "language=vi" \
  -F "engine=omnivoice" \
  -F "ref_audio=@mau-giong.wav" \
  -F "ref_text=Nội dung mẫu giọng tham chiếu" \
  -F "seed=42" \
  -o voice.wav
```

### 4.2 Tạo qua node Audio trên Canvas
- Bắt buộc bật **Proxy cục bộ** (`http://127.0.0.1:23210`) vì VoiceStudio không gửi header CORS cho trình duyệt.
- Chọn model `omnivoice` (hoặc `omnivoice-subprocess`); bỏ qua các model `whisper*` / `*transcribe`.
- Nhập lời **thẳng vào ô soạn của node Audio** — **không nối node Text vào node Audio** (sẽ bị đọc thừa tiêu đề node).
- **Không tự đổi giọng đọc** khi chưa hỏi người dùng; chỉ nhân bản giọng khi chủ giọng đồng ý.

### 4.3 Kiểm tra chất lượng bằng `faster-whisper`
- AI không nghe được âm thanh trực tiếp: sau khi tạo giọng, chạy `faster-whisper` để kiểm tra lại chữ đã đọc, phát hiện sót/lệch từ và lấy mốc thời gian từng từ.
- VoiceStudio đôi khi chèn âm thừa / khoảng lặng 0.1–0.2 giây ở đầu đoạn — cần cắt gọn trước khi dựng.

---

## 5. Xuất file thật từ Canvas (`export:folder`)

Node trên canvas chỉ giữ URL `blob:` trong bộ nhớ ứng dụng. Để lấy file thật ra đĩa:

1. Gọi `canvas_get_state` để tìm node có `"type": "export:folder"` (lấy `id`).
2. **Đưa node vào khung nhìn (bắt buộc):** gọi `canvas_set_viewport` vào vị trí node + `canvas_select_nodes` chọn node đó, rồi **đợi ~2 giây** để plugin React gắn xong.
3. Gọi `canvas_apply_ops` với `update_node` để đặt `metadata.exportAll = true` (nếu muốn xuất toàn bộ canvas) và `metadata.exportRequest` bằng **một giá trị duy nhất mới mỗi lần** (ví dụ timestamp).
4. Đợi vài giây cho `manifest.json` cập nhật (`mtime` / `exportedAt` tăng).
5. Đọc file từ đường dẫn `path` trong `manifest.json` hoặc tải qua proxy cục bộ:
   - Liệt kê: `GET http://127.0.0.1:23210/__export`
   - Tải file: `GET http://127.0.0.1:23210/__export/file/<tên-file-mã-hóa-URL>`
6. **Lưu ý:** luôn nhận diện file theo `nodeId` hoặc `order` trong `manifest.json` (tên file có thể bị cắt ~32 ký tự hoặc trùng). Sau khi đã lưu xong ra ngoài, xóa bớt node cũ bằng `canvas_delete_nodes` để giữ canvas gọn nhẹ.

---

## 6. Chạy CLI trực tiếp (tùy chọn, không qua canvas)

Các lệnh chạy từ thư mục `canvas/` (mọi đầu ra lưu vào `E:\XUAT-VIDEO\AI`; đặt `--name <slug>_...` để phân biệt):

```powershell
# 1. Google Flow CLI (Brave CDP, mỗi profile là 1 tài khoản)
node desktop/flow-cli.js --status
node desktop/flow-cli.js --prompt-file canh.txt --image nhan-vat.png --aspect 9:16 --seconds 6 --name du-an_c01
node desktop/flow-cli.js --make-image --prompt "Mô tả ảnh" --aspect 16:9 --name du-an_img01
node desktop/flow-cli.js --fetch 1 --name du-an_c01

# 2. Gemini Web CLI (Brave CDP)
node desktop/gemini-driver.js --check
node desktop/gemini-driver.js --make-video --prompt-file canh.txt --image nhan-vat.png --aspect 9:16 --name du-an_c01
node desktop/gemini-driver.js --fetch https://gemini.google.com/app/<id> --name du-an_c01

# 3. Chạy hàng loạt song song nhiều tài khoản
node desktop/ai-batch.js jobs.json --source flow --parallel 3
node desktop/ai-batch.js jobs.json --source gemini --parallel 3
```

- Với `ai-batch.js --source flow`, nếu mọi tài khoản Flow đều `<= minCredits.video`, batch tự chuyển sang các tài khoản Gemini web khả dụng.
- Định dạng `jobs.json`: `[{"name":"slug_c01","promptFile":"c01.txt","images":["a.png"],"aspect":"9:16","seconds":6}]`.
- Không đóng, thu nhỏ hoặc tải lại cửa sổ Brave khi lệnh đang tạo.

---

## 7. Quy tắc an toàn prompt & xác nhận credit

- **Hỏi duyệt trước khi tốn credit:** luôn chốt kịch bản, danh sách cảnh và số lượng ảnh/video với người dùng trước khi chạy hàng loạt (Flow, Muse, Gemini web).
- **Clip không lời:** thêm vào prompt: `no speech, mouth closed, no talking, no text overlays, no captions, no logos`.
- **Tránh từ nhạy cảm trên Flow:** tránh nhắc trẻ em/em bé (`children`, `baby`, `kid`), máu me, bạo lực hoặc mô tả nhạy cảm về tuổi/giới tính. Nếu bị chặn chính sách, sửa prompt cho hợp lệ — không lách chính sách.
- **Clip dùng ảnh tham chiếu:** khung đầu (0s) đôi khi bị trắng; nên kiểm tra và cắt ~0.3s đầu khi dựng.
- **Không né chống bot:** gặp CAPTCHA, đăng nhập, xác minh hoặc `"hoạt động bất thường"` — dừng lại báo người dùng xử lý. Tuyệt đối không cố vượt CAPTCHA hay giả lập né kiểm tra bot.
- **Tài liệu trên Canvas:** mọi dự án mới đều có sẵn thẻ **"📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS"** và nút **Hướng dẫn AI** trên thanh trên cùng (hoặc đọc tại `http://127.0.0.1:3100/huong-dan-ai.md`).

---

## 8. Hướng dẫn chi tiết 7 Plugin Canvas (`canvas_apply_ops` → `add_node`)

Cả **7 plugin cục bộ** đều tự động bật sẵn trên Canvas (đồng bộ với `http://127.0.0.1:3100/huong-dan-ai.md`). AI tạo trực tiếp bằng `canvas_apply_ops` (`type: "add_node"`) hoặc `create_diagram_node` trong Trợ lý Kênh AI:

| `nodeType` | Kích thước mặc định | `metadata` chính | Công dụng & lưu ý |
|---|---|---|---|
| `markdown:doc` | `480x420` | `{ "content": "# ..." }` | Tài liệu Markdown / Bảng phân cảnh; xuất `resource` văn bản để nối sang node sinh ảnh/video. |
| `svg:vector` | `520x360` | `{ "content": "<svg ...>...</svg>" }` | Sơ đồ Vector SVG; có nút **📸 Xuất PNG** 2× tạo node Ảnh nối sẵn. |
| `html:render` | `560x400` | `{ "content": "<!doctype html>..." }` | Thẻ HTML / Infographic tương tác; có nút **Tương tác ⇄ Di chuyển** & **📸 Xuất PNG** 2×. |
| `director-desk:studio` | `350x290` | `{}` | Bàn Đạo Diễn 3D: nối ảnh hoặc `panorama:viewer` vào làm nền 360°; chụp góc máy / quay 3D tự tách `Khung đầu (3D)` + `Khung cuối (3D)`, có 2 nút 1-click **`🎬 Video Flow`** (`frames`) và **`🎬 Video Muse`**. **Lưu ý:** chỉ truyền ID **ảnh góc máy** vào `referenceNodeIds` của Flow/Muse, **KHÔNG** truyền video `.webm`. |
| `panorama:viewer` | `480x300` | `{}` | Ảnh toàn cảnh 360°: nhận ảnh equirectangular 2:1 từ node Ảnh nối vào, có thể nối tiếp sang `director-desk:studio`. |
| `sticky-note:note` | `240x200` | `{ "content": "...", "pluginColor": "#fde68a" }` | Ghi chú dán màu. 6 mã màu gợi ý: `#fde68a` (vàng), `#fca5a5` (đỏ nhạt), `#fdba74` (cam), `#a7f3d0` (xanh lá), `#bfdbfe` (xanh dương), `#ddd6fe` (tím). |
| `export:folder` | `320x240` | `{ "exportRequest": "...", "exportAll": false }` | Xuất file chủ động theo nhóm node đang chọn qua `:23210/__export` (phân biệt với Tự lưu tự động `metadata.diskPath`). |

- **Chuỗi dựng cảnh 3D chuẩn:** `Ảnh 360° (equirectangular 2:1)` → `panorama:viewer` → `director-desk:studio` → chụp `Ảnh góc máy` / `Khung đầu (3D)` + `Khung cuối (3D)` → gọi `canvas_generate_video` (`flow::*` chế độ `frames` hoặc `muse::muse-video`) với `referenceNodeIds` là ID các node ảnh vừa chụp (không truyền `.webm`).

---

## 9. Tính năng mới của Workbench & MCP

- **Tự lưu media dự án ra đĩa:** mọi node Ảnh/Video/Âm thanh hoàn tất (`status === "success"`) tự lưu về `<outputDir>/projects/<slug>/` + `manifest.json` và cập nhật `metadata.diskPath`, `metadata.projectExportDir`.
- **MCP cục bộ tối ưu token & khóa `projectId`:** `canvas_get_state` hỗ trợ lọc/phân trang (`types`, `status`, `keyword`, `selectedOnly`, `offset`, `limit`), `canvas_get_nodes` đọc chi tiết theo ID, và thao tác ghi trả biên nhận delta rút gọn (đã lược `data:` URL) kèm kiểm tra `projectId`.
- **Đủ 7 plugin cục bộ tự bật:** `export:folder`, `svg:vector`, `html:render`, `markdown:doc`, `director-desk:studio`, `panorama:viewer`, `sticky-note:note`.
- **Thống kê API & Sức khỏe tài khoản:** nút **Thống kê** trên thanh trên cùng hiển thị số lượt gọi, tỉ lệ thành công, thời gian trung bình theo kênh và tình trạng tài khoản Google Flow / Gemini Web.
- **Trợ lý Kênh AI (panel phải):** tab **Trợ lý Kênh AI** dùng trực tiếp model văn bản đã cấu hình với tool-calling trên Canvas, chạy song song mà không làm ngắt kết nối MCP `:17371` ở tab **Codex CLI**.

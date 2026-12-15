# Infinity Studio (`apps/canvas/`) — Hướng dẫn cho AI

File này **tự đủ 100%** cho mọi AI chỉ được trỏ vào thư mục `apps/canvas/` (không cần đọc repo cha). Đọc kỹ trước khi tạo ảnh, video, giọng đọc hoặc xuất file. Trả lời người dùng bằng **tiếng Việt**, ngắn gọn, rõ ràng.

---

## 1. Dịch vụ, cổng & thư mục xuất

Trước khi gọi bất kỳ dịch vụ nào, kiểm tra dịch vụ đang chạy (ví dụ `canvas_get_summary` / `canvas_get_state` hoặc `curl http://127.0.0.1:3900/v1/models`). Nếu `ConnectionRefused`, nhờ người dùng mở `FullStudio.exe` hoặc `apps/canvas/app.bat`, đợi ~15 giây rồi thử lại.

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
- **Tham chiếu:** tối đa 10 ảnh tham chiếu (≤ 2 ảnh mặc định chế độ Khung hình đầu/cuối; nhiều hơn là Thành phần). Không dùng video/âm thanh làm tham chiếu.
- **Quản lý điểm tín dụng (`minCredits.video`, mặc định `50`):**
  - Kiểm tra điểm lưu cả giờ đặt lại (`resetAt`); qua giờ đó thì điểm đã lưu không còn dùng để bỏ qua tài khoản.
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
- **Hết lượt ngày → đổi tài khoản:** Gemini làm mờ mục "Tạo video" hoặc trả lời báo hạn mức (`LIMIT`) thì việc chuyển sang tài khoản kế tiếp; tài khoản đó nghỉ tới giờ đặt lại đọc ở trang hạn mức (`restUntil`), không đọc được thì nghỉ hết ngày (`limitedDay`). Quét hạn mức (không tốn lượt): nút **Quét hạn mức** hoặc `node desktop/gemini-driver.js --usage`. Hết sạch thì lỗi liệt kê lý do của từng tài khoản. Người dùng bấm **Dùng** hoặc **Mở** ở Cài đặt → Tài khoản Gemini để bỏ đánh dấu và thử lại.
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

Các lệnh chạy từ thư mục `apps/canvas/` (mọi đầu ra lưu vào `E:\XUAT-VIDEO\AI`; đặt `--name <slug>_...` để phân biệt):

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
# 4. Đóng dấu Nón Camera Phim trường AI (< 40ms) & Ghép Video One-Take (~1s)
python scripts/ai-set-cone.py --map map-3d.png --out-dir ./cones --preset interior --cameras-json cameras.json
node desktop/video-stitch.js --out onetake_final.mp4 seg1.mp4 seg2.mp4 seg3.mp4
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

## 8. Hướng dẫn chi tiết 8 Plugin Canvas (`canvas_apply_ops` → `add_node`)

Cả **8 plugin cục bộ** đều tự động bật sẵn trên Canvas (đồng bộ với `http://127.0.0.1:3100/huong-dan-ai.md`). AI tạo trực tiếp bằng `canvas_apply_ops` (`type: "add_node"`) hoặc `create_diagram_node` trong Trợ lý Kênh AI:

| `nodeType` | Kích thước mặc định | `metadata` chính | Công dụng & lưu ý |
|---|---|---|---|
| `ai-set:studio` | `360x310` | `{ "aiSetRequest": { ... } }` | **🏠 Phim trường AI**: khóa cứng trục không gian từ Bản đồ 3D Cutaway (`interior` \| `military` \| `exterior`), đóng dấu nón camera 2D `0ms`, bắn **song song** tất cả góc máy `C1..CN`, tạo Storyboard phác thảo, chuỗi Video One-Take Flow `frames` song song và ghép `.mp4` liền mạch. Camera có `uid` ổn định, mỗi góc có trạng thái ok/cũ/thiếu/lỗi, góc đã đúng khóa thì dùng lại (không gọi model), có nút **👁️ Xem nhanh** (không tốn model) và ảnh chuẩn khu vực (xem 8.4). |
| `director-desk:studio` | `350x290` | `{ "directorRequest": { ... } }` | **Bàn Đạo Diễn 3D**: nối ảnh hoặc `panorama:viewer` vào làm nền 360°; uốn khớp xương pose 3D, đạo cụ khối 3D, chụp góc máy / quay 3D tự tách `Khung đầu (3D)` + `Khung cuối (3D)`, có 2 nút **`🎬 Video Flow`** (`frames`) và **`🎬 Video Muse`**. **Lưu ý:** chỉ truyền ID **ảnh góc máy** vào `referenceNodeIds`, **KHÔNG** truyền video `.webm`. |
| `markdown:doc` | `480x420` | `{ "content": "# ..." }` | Tài liệu Markdown / Bảng phân cảnh; xuất `resource` văn bản để nối sang node sinh ảnh/video. |
| `svg:vector` | `520x360` | `{ "content": "<svg ...>...</svg>" }` | Sơ đồ Vector SVG; có nút **📸 Xuất PNG** 2× tạo node Ảnh nối sẵn. |
| `html:render` | `560x400` | `{ "content": "<!doctype html>..." }` | Thẻ HTML / Infographic tương tác; có nút **Tương tác ⇄ Di chuyển** & **📸 Xuất PNG** 2×. |
| `panorama:viewer` | `480x300` | `{}` | Ảnh toàn cảnh 360°: nhận ảnh equirectangular 2:1 từ node Ảnh nối vào, có thể nối tiếp sang `director-desk:studio`. |
| `sticky-note:note` | `240x200` | `{ "content": "...", "pluginColor": "#fde68a" }` | Ghi chú dán màu. 6 mã màu gợi ý: `#fde68a` (vàng), `#fca5a5` (đỏ nhạt), `#fdba74` (cam), `#a7f3d0` (xanh lá), `#bfdbfe` (xanh dương), `#ddd6fe` (tím). |
| `export:folder` | `320x240` | `{ "exportRequest": "...", "exportAll": false }` | Xuất file chủ động theo nhóm node đang chọn qua `:23210/__export` (phân biệt với Tự lưu tự động `metadata.diskPath`). |

### 8.1 Khi nào dùng `ai-set:studio` (`🏠 Phim trường AI`) vs `director-desk:studio` (`Bàn Đạo Diễn 3D`)?
- **Dùng `ai-set:studio` (`🏠 Phim trường AI`)**: khi cảnh quay **đi xuyên qua nhiều phòng / hành lang / boong tàu / khu phố** hoặc **đổi nhiều góc máy liên tiếp** cần **khóa cứng không gian – kiến trúc – phương hướng 100%** và chạy **song song siêu tốc** (`0ms` Canvas 2D, không cần WebGL/Three.js). Quy ước la bàn `yaw`: `0°` = Bắc (`-Y`, nhìn lên), `90°` = Đông (`+X`, nhìn phải), `180°` = Nam (`+Y`, nhìn xuống), `270°` = Tây (`-X`, nhìn trái).
- **Dùng `director-desk:studio` (`Bàn Đạo Diễn 3D`)**: khi cần **uốn khớp xương pose 3D chi tiết** cho nhân vật, đặt khối đạo cụ 3D hoặc xoay camera trong 1 không gian 360° (`panorama:viewer`) đơn lẻ. *(Từ `ai-set:studio` cũng có nút **🕺 Đưa góc này sang Bàn 3D** để tinh chỉnh sâu 1 góc máy khi cần.)*

- **Kênh Flow hay Muse (`aiSetRequest.provider` / `metadata.provider`, mặc định `"flow"`):** `"muse"` thì ảnh góc máy và Storyboard tạo bằng `muse::muse-image` (tự dùng `size: "1536x864"`, tối đa 4 ảnh tham chiếu, không dấu sao), các chặng video tạo bằng `muse::muse-video` **chỉ với khung đầu** Fi (≤ 10 s; prompt tự mô tả điểm đến Fi+1). Muse không khoá được khung cuối nên giữ bối cảnh kém hơn Flow; Video Đa Thành Phần (tối đa 10 ảnh) chỉ chạy Flow.

### 8.2 Quy trình One-Take Tốc Độ Cao Song Song với `ai-set:studio` (4 Đợt ~2.5 phút)
1. **Đợt 1 — Tạo Bản đồ & Nhân vật (Song song)**: gọi đồng thời `canvas_generate_image` (`flow::flow-nano-banana-3`, `"16:9"`) để tạo **Bản đồ 3D Cutaway** (mặt bằng nhìn **thẳng từ trên xuống 90°, không nghiêng kiểu isometric**, tường song song mép ảnh (ảnh nghiêng 45° làm sai toạ độ và yaw; bài học thử 14/12), không trần, rõ cửa thông phòng/hành lang, Bắc ở trên, 0 người) **và** ảnh **Nhân vật tham chiếu**.
2. **Đợt 2 — Đóng dấu Nón Camera (~15–40ms) & Bắn song song Khung chốt `F1..FN`**:
   - **Cách A (trên Canvas)**: nối Bản đồ + Nhân vật vào node `ai-set:studio` và cập nhật `metadata.aiSetRequest` (`{ id, preset: "interior"|"military"|"exterior", useUpstreamMap: true, useUpstreamCharacter: true, withCharacter: true, cameras: [{ uid?, id?, name, x, y, yaw, fov, pitch, action, dialogue?, sceneState? }, ...], generateViews: true }`) → plugin tự vẽ nón đỏ 2D và bắn song song tạo các góc `F1..FN` còn thiếu/cũ/lỗi (ghi `viewNodeIds`, `cameraResults`, `metrics` vào `metadata.aiSetResult`; chi tiết ở 8.4).
   - **Cách B (CLI siêu tốc cho AI Agent)**: chạy `python apps/canvas/scripts/ai-set-cone.py --map <map.png> --out-dir <dir> --preset interior --cameras-json <json>` để xuất `cone_C1..CN.png` (không vẽ chữ lên ảnh nón) + `route_overview.png` + `viewPrompt` chuẩn trong 1 lệnh; đưa `cone_C1..CN.png` lên Canvas qua `canvas_create_attachment_nodes` rồi bắn **song song tất cả `canvas_generate_image`** cho `F1..FN` với `referenceNodeIds: [cleanMapId, coneId, charId]`.
3. **Đợt 3 — Video. KHUYÊN DÙNG: `createFollowVideo: true` (+ `followSeconds`, mặc định `"12"`)** trên `ai-set:studio`, hoặc nút **🎥 One-Take đi theo**: 1 video chỉ từ khung đầu C1, máy đi theo sau lưng qua mọi điểm, không nhảy bố cục (xem 8.3). **Cách cũ** — bắn song song các chặng Video Flow `frames` (`F1→F2`, `F2→F3`...), dễ lệch cảnh: gọi song song `canvas_generate_video` (`model: "flow::flow-omni-1.2-flash"`, `seconds: "6"`, `size: "16:9"`, `referenceNodeIds: [Fi, Fi+1]`) với `relayVideoPrompts` khóa trục không gian (hoặc đặt `createRelayVideos: true` trên `ai-set:studio`).
4. **Đợt 4 — Ghép One-Take liền mạch (~1 giây)**: gọi MCP tool **`canvas_stitch_videos`** (`{ videoNodeIds: [seg1Id, seg2Id, ...] }`), hoặc `POST http://127.0.0.1:17371/api/stitch-videos`, hoặc CLI `node apps/canvas/desktop/video-stitch.js --out <out.mp4> <seg1.mp4> <seg2.mp4> ...` để tự cắt frame trùng ở điểm nối và xuất **1 file `.mp4` One-Take dài liền mạch**!

### 8.3 Bài học chạy thật One-Take nhiều phòng (bếp → khách → ngủ, 2026-12-11, người dùng đã duyệt)
1. **Khung chốt F1..FN vẽ riêng sẽ KHÔNG khớp nhau** ở chỗ nhìn xuyên cửa/lối thông (phòng khách thấy qua cửa ở F1 khác phòng khách trong F2). Ép Flow `frames` F1→F2 thì giữa chặng sẽ **nhảy bố cục hoặc hòa tan** (thấy 2 bóng người). Với lộ trình đi liền: **chỉ đưa khung đầu F1**, 1 video 10–15 s, máy **đi theo sau lưng** nhân vật, cùng một hướng; prompt ghi "no cuts, no dissolves, furniture keeps its position".
2. **Không ép góc quay ngược bằng khung chốt vẽ trước.** Muốn có góc khác (vd. trong phòng ngủ nhìn ra), vẽ góc đó **sau** khi có video, lấy khung từ chính video làm tham chiếu, rồi cắt sang (cú cắt theo động tác).
3. **Góc quay ngược phải suy bố cục từ video**: cửa nằm tường nào, đối diện cửa là gì (ở đây là lối sang bếp, tivi lệch phải, tay sofa sát mép), cánh cửa mở bên nào, mấy cánh, màu gỗ. Ghi **từng điểm** trong prompt + đưa khung video của bức tường đối diện làm ảnh tham chiếu; sai một điểm là người xem nhận ra ngay.
4. **Flow tự đổi chi tiết giữa video** (cửa 1 cánh thành 2 cánh khi máy qua khung cửa): soi từng khung, cắt video trước chỗ đổi.
5. **Sửa ảnh rẻ, sửa video đắt:** tạo ảnh Flow không tốn credit → sửa ảnh góc máy tới khi đúng hết (dùng lệnh "Edit <ảnh>… change ONLY …") rồi mới tạo video.
6. **Tên ảnh tham chiếu phải riêng mỗi lần** (đã sửa trong `flow-*-script.js`; khi dùng `flow-cli.js` tự đặt tên tệp có mã ngẫu nhiên): Flow chọn ảnh trong thư viện project theo tên, trùng tên là gắn nhầm ảnh cũ.
7. **QC bằng số trước khi giao:** độ chênh từng cặp khung (`mean |f[i]-f[i-1]|` ở 160×90 xám) để bắt cú cắt; so khung cuối chặng trước với khung đầu chặng sau; xem lưới khung 1–5 fps quanh mọi điểm nối. Đọc ảnh lưới phải trừ toạ độ từng ô, đừng kết luận "giật" vội.
8. Flow `frames` có thể trả 10 s dù xin 5 s; video ghép từ `canvas_generate_video` có khi không được tự lưu vào `projects/` (lấy bản gốc trong `E:\XUAT-VIDEO\AI\*_video.mp4`).

### 8.4 Nhất quán & tốc độ (P0/P1) cho `ai-set:studio`
Đã cài vào mã, chưa kiểm chứng với model thật (chỉ kiểm kiểu, build, test sẵn có). Không hứa giữ pixel: ảnh chuẩn chỉ làm giảm trôi chi tiết, không bảo đảm tuyệt đối.
1. **`uid` ổn định, nhãn chỉ để hiển thị.** Mỗi camera có `uid` (cấp 1 lần, không đổi khi kéo/sắp xếp), nhãn `C1..Cn` đánh lại theo thứ tự. Gửi lại `aiSetRequest` thì **giữ `uid` (hoặc `id` nhãn trùng camera cũ)** để không mất ảnh cũ; ghép theo vị trí/tên không còn.
2. **Trạng thái từng góc:** `ok` (đạt) / `stale` (ảnh cũ: đổi x/y/yaw/đầu vào làm khóa đổi) / `missing` (chưa có ảnh) / `error` (lỗi, có nút Thử lại). `aiSetResult.cameraResults[]` trả `{uid,label,status:"ok"|"reused"|"error"|"missing"|"stale",nodeId?,error?,droppedRefs?}`; thành công một phần vẫn `status:"done"`, `ok:true` kèm `failedCameraIds` (nhãn) và `errors`.
3. **Dùng lại theo khóa đầu vào:** góc đúng khóa mà ảnh còn thì `reused`, **không gọi model**; chỉ sinh góc thiếu/cũ/lỗi. Muốn ảnh khác thì `newVariant: true` (hoặc nút **🎲 Tạo biến thể mới**). Kéo camera giữa lúc đang sinh: kết quả về thành "bản cũ" (`previousViewNodeIds`), không thay ảnh hiện hành.
4. **Follow chọn điểm đầu:** `followStartCameraId` (nhãn hoặc `uid`), mặc định camera đầu. Thiếu ảnh điểm đầu thì báo lỗi "Thiếu ảnh C#", không lấy camera khác; Relay không nhảy qua điểm thiếu. Follow chỉ cần ảnh điểm đầu (kể cả chỉ có 1 ảnh).
5. **Thoại vs im lặng:** `cameras[].dialogue` (nên ghi "Tên: lời") không làm ảnh thành "cũ". `followSilent` chưa đặt thì: có thoại -> không im lặng, không thoại -> im lặng; `true` ép video không lời.
6. **Ảnh chuẩn khu vực + cấu trúc cố định tách khỏi trạng thái cảnh.** `canonicalRefNodeIds` (id node ảnh có sẵn, zone = tiêu đề node, hướng 0°; **nên gửi `{ nodeId, zone, facingYaw }`** để ghi hướng thật của ảnh, vì ảnh chuẩn chỉ dùng cho camera lệch hướng ≤ 90°) hoặc nút **[Ảnh chuẩn]** trong modal; ảnh chuẩn tự dùng khi **tên camera chứa zone** (hoặc chọn tay). `fixedStructure` = thứ không đổi (vị trí cửa, vòm, cửa sổ, tay nắm trái/phải, số cánh, màu gỗ); `cameras[].sceneState` = thứ đổi theo cảnh (cửa mở/đóng, đạo cụ, ai đang ở đâu). Đổi ảnh chuẩn (`version+1`) thì các góc dùng nó thành "cũ". Hai ảnh chuẩn đã chốt cùng khu vực lệch hướng <= 30° thì modal cảnh báo.
7. **Xem nhanh không tốn model:** `quickView: true` (hoặc nút 👁️) ghép lưới ảnh góc hiện có, trả `aiSetResult.quickViewNodeId`. `generateStoryboard` vẫn là storyboard AI (tốn model ảnh).
8. **Số đo:** `aiSetResult.metrics` = `{prepMs, providerWaitMs, firstResultMs?, totalMs, requests, reused, deduped, retries}`. Hình học dùng tỉ lệ bản đồ thật (`mapContentId`), yaw tính đúng cho 16:9, 9:16, 1:1.
9. **Bài học ca "vợ chồng cãi nhau" (bếp -> khách -> ngủ):**
   - **Tranh trên tường sofa** có ở clip s5b nhưng không có ở s6/s7: do **không có ảnh chuẩn chung** cho phòng khách nên s5b (máy đi vào vùng chưa thấy ở khung đầu) tự thêm tranh. Cách chữa: đưa ảnh chuẩn phòng khách hướng Đông vào, và chốt trong `fixedStructure` "tường Đông không tranh" (hoặc có tranh thì cả 3 đoạn dùng chung). Chưa chắc ép được video không tự thêm vật.
   - **Cửa vắng ở cảnh nhìn Bắc không phải lỗi:** cửa phòng ngủ nằm ngoài khung; đừng đưa vào nghiệm thu như lỗi. Chỉ so cùng vùng, cùng hướng.
   - **Tay nắm cửa trái/phải phải chốt** (ca này: bản lề phía Nam, nhìn về Đông thì tay nắm bên TRÁI) kèm màu và số ô cửa vào `fixedStructure`; nếu không, các khung sinh độc lập sẽ vẽ cửa khác nhau.
   - Đạo cụ bàn bếp (túi, bình, điện thoại) đổi kiểu/mất giữa các khung: ghi vào `sceneState` từng cảnh, kiểu cố định vào `fixedStructure`.
   - Hướng ghi trong prompt (vd "looking EAST") phải khớp yaw camera trên bản đồ; yaw lấy từ camera, không viết tay.
10. **Bài học thử node 14/12 (kịch bản "Chìa khoá", `projects/noi-bo/2026-12-14_thu-phim-truong/KE-HOACH-THU.md`):**
   - Kênh Flow từng trả lại **chính ảnh tham chiếu** (bản đồ có nón camera) thay cho ảnh góc máy khi gửi 4 ảnh. Đã sửa (thử lại đạt 15/12): `flow-driver.js` tải ảnh về, so với ảnh tham chiếu, trùng thì bỏ qua và đợi ảnh thật; plugin báo lỗi góc đó (nút Thử lại) nếu ảnh trả về trùng ảnh tham chiếu. Đừng lọc ở `flow-page-driver.js` theo "ảnh hiện trước ô NN%": đã thử, nó nuốt luôn ảnh kết quả khi không kịp thấy ô NN% và treo.
   - **Đọc trạng thái có thể cũ:** sau khi mở app, `canvas_get_state`/`canvas_get_nodes` có lúc trả bản cũ (hoặc trống) và không thấy metadata plugin tự ghi (đang chạy/xong). Kết quả trả về của `canvas_apply_ops` là bản thật: muốn xem `aiSetResult` thì ghi một khoá vô hại (vd `metadata.probe`) rồi đọc phần trả về.
   - `aiSetRequest.cameras` là **toàn bộ danh sách**: gửi 1 camera thì các camera khác bị xoá khỏi node. Luôn gửi đủ camera. `uid` gửi lên được giữ, và ảnh góc máy của `uid` đó trên canvas được tìm lại để dùng lại.
   - Node ảnh của plugin (bản đồ, góc máy, xem nhanh) không tự lưu ra đĩa: dùng `export:folder`. Gửi request khi node ngoài khung nhìn thì không chạy: `set_viewport` + chọn node trước.

- **Chuỗi dựng cảnh 3D đơn lẻ chuẩn:** `Ảnh 360° (equirectangular 2:1)` → `panorama:viewer` → `director-desk:studio` → chụp `Ảnh góc máy` / `Khung đầu (3D)` + `Khung cuối (3D)` → gọi `canvas_generate_video` (`flow::*` chế độ `frames` hoặc `muse::muse-video`) với `referenceNodeIds` là ID các node ảnh vừa chụp (không truyền `.webm`).

---

## 9. Tính năng mới của Workbench & MCP

- **Tự lưu media dự án ra đĩa:** mọi node Ảnh/Video/Âm thanh hoàn tất (`status === "success"`) tự lưu về `<outputDir>/projects/<slug>/` + `manifest.json` và cập nhật `metadata.diskPath`, `metadata.projectExportDir`.
- **MCP cục bộ tối ưu token, khóa `projectId` & ghép One-Take:** `canvas_get_state` hỗ trợ lọc/phân trang (`types`, `status`, `keyword`, `selectedOnly`, `offset`, `limit`), `canvas_get_nodes` đọc chi tiết theo ID, `canvas_stitch_videos` ghép chuỗi video thành 1 file `.mp4` liền mạch trong ~1 giây, và thao tác ghi trả biên nhận delta rút gọn kèm kiểm tra `projectId`.
- **Đủ 8 plugin cục bộ tự bật:** `export:folder`, `svg:vector`, `html:render`, `markdown:doc`, `ai-set:studio`, `director-desk:studio`, `panorama:viewer`, `sticky-note:note`.
- **Thống kê API & Sức khỏe tài khoản:** nút **Thống kê** trên thanh trên cùng hiển thị số lượt gọi, tỉ lệ thành công, thời gian trung bình theo kênh và tình trạng tài khoản Google Flow / Gemini Web.
- **Trợ lý Kênh AI (panel phải):** tab **Trợ lý Kênh AI** dùng trực tiếp model văn bản đã cấu hình với tool-calling trên Canvas, chạy song song mà không làm ngắt kết nối MCP `:17371` ở tab **Codex CLI**.

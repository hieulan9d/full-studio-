# Infinity Studio — Hướng dẫn sử dụng

Canvas vô hạn để tạo **ảnh, video, âm thanh** bằng **Google Flow**, **Gemini web** (tự động qua Brave CDP), **Muse** và **VoiceStudio**, tích hợp sẵn **Hướng dẫn AI** và kết nối **MCP** với Claude Code / AI agent.

---

## 1. Cài đặt lần đầu

Cần có: **Node.js 18+**, **Brave** (khuyên dùng; hỗ trợ Chrome/Edge), **ffmpeg**, và **Python 3.10+** (chỉ cần nếu chạy `muse2api` cục bộ).

```powershell
npm --prefix app/web install --legacy-peer-deps
npm --prefix app/web run build
npm --prefix desktop install
```

*(Lưu ý: FlowKit cũ ở cổng `:8100` và extension Chrome đã ngừng sử dụng; thư mục `flowkit/` nếu còn chỉ là di sản.)*

---

## 2. Chạy phần mềm

| Cách | Lệnh / File | Ghi chú |
|---|---|---|
| **Ứng dụng desktop (khuyên dùng)** | `FullStudio.exe` *(ở thư mục gốc)* hoặc `apps/canvas/app.bat` | Mở cửa sổ Electron, tự chạy web `:3100`, Proxy cục bộ `:23210`, Canvas Agent MCP `:17371` |
| **Web dev (khi phát triển giao diện)** | `apps/canvas/start.bat` | Chạy Vite dev server, chậm hơn bản build |

- Khi đóng ứng dụng Electron, phần mềm **tự động đóng sạch mọi cửa sổ Brave** do Flow và Gemini web mở ra (`stopAll()`).

---

## 3. Thiết lập tài khoản Google Flow & Gemini web (Brave CDP)

Google chặn đăng nhập trong cửa sổ Electron, nên phần mềm điều khiển trình duyệt **Brave thật** qua giao thức CDP (mỗi tài khoản là một profile Brave độc lập).

### 3.1 Tài khoản Google Flow
1. Mở **Cài đặt** (biểu tượng bánh răng) → **Tài khoản Flow**.
2. Bấm **Thêm tài khoản**, đặt tên rồi bấm **Mở trình duyệt**.
3. Đăng nhập Google trên cửa sổ Brave vừa mở và vào một project tại `https://flow.google.com` (app tự nhớ Project ID).
4. Bấm **Làm mới điểm** để đọc số tín dụng Flow. Có thể đặt **Điểm tối thiểu cho video** (`minCredits.video`, mặc định `50`):
   - Khi tài khoản `<= 50` điểm, tạo **video** tự bỏ qua tài khoản đó (không mở Brave) và chuyển sang tài khoản khác; tạo **ảnh** (`minCredits.image = 0`) vẫn chạy bình thường.

**Các model Google Flow hiện dùng** (tự đồng bộ khi mở app):

| Model | Loại | Ghi chú |
|---|---|---|
| `flow-nano-banana-3` | Ảnh | **Khuyên dùng** (Nano Banana 3) |
| `flow-nano-banana-2-1` | Ảnh | Nano Banana 2.1 |
| `flow-nano-banana-2-lite` | Ảnh | Nano Banana 2 Lite |
| `flow-nano-banana-pro` | Ảnh | Nano Banana Pro (Google báo ngừng 22/12/2026) |
| `flow-omni-1.2-flash` | Video | **Omni 1.2 Flash**: 3–15 giây, 360p/720p, hỗ trợ ảnh khung đầu/cuối hoặc nhiều ảnh tham chiếu |
| `flow-omni-1.1-flash` | Video | **Omni 1.1 Flash**: 3–10 giây, 360p/720p |

**Cập nhật điểm** đọc cả số điểm và giờ Flow đặt lại điểm (hiện dưới số điểm). Qua giờ đó, số điểm cũ không còn được dùng để bỏ qua tài khoản; bấm **Cập nhật điểm** để đọc số mới.

### 3.2 Tài khoản Gemini web & cơ chế tự chuyển dự phòng
1. Mở **Cài đặt** → **Tài khoản Gemini**.
2. Bấm **Thêm tài khoản**, đăng nhập Google tại `https://gemini.google.com` trên cửa sổ Brave riêng, rồi bấm **Kiểm tra**.
3. Model trên canvas: **Gemini web (tự động)** → `gemini-web-video` (tỉ lệ `16:9` hoặc `9:16`, ~10 giây, 720p).
4. **Tự chuyển dự phòng Flow → Gemini web:** khi tạo video Flow gặp `"hoạt động bất thường"` (cửa sổ Flow tự đóng) hoặc toàn bộ tài khoản Flow đều hết/dưới ngưỡng điểm, hệ thống tự động chuyển việc sang tài khoản Gemini web khả dụng.
5. **Hết lượt ngày:** khi Gemini khoá mục "Tạo video" hoặc báo hết hạn mức, phần mềm tự chuyển sang tài khoản kế tiếp và cho tài khoản đó nghỉ tới giờ đặt lại đọc được ở trang hạn mức (nhãn **Nghỉ tới …**); không đọc được giờ thì nghỉ hết ngày (nhãn **Hết lượt hôm nay**). Muốn thử lại sớm thì bấm **Dùng** hoặc **Mở** ở tài khoản đó. Nếu lỗi báo không còn tài khoản nào dùng được thì thêm tài khoản hoặc đợi sang ngày. Sau khi cập nhật phần mềm, tắt app rồi mở lại.
6. **Quét hạn mức:** nút **Quét hạn mức** ở Cài đặt → Tài khoản Gemini mở trang `gemini.google.com/usage` của từng tài khoản (không tốn lượt) và hiện % đã dùng của khung hiện tại, của tuần và giờ đặt lại. Tài khoản đầy 100% tự nghỉ tới giờ đặt lại. Dòng lệnh: `node desktop/gemini-driver.js --usage`.
7. **Thử lại an toàn:** lỗi UI/mạng tạm thời tự đóng/mở Brave và thử lại tối đa 2 lần (Flow tự tạo project mới). Gặp CAPTCHA, yêu cầu đăng nhập hoặc từ chối chính sách thì dừng ngay để người dùng xử lý.

### Giới hạn cần nhớ
- **Tham chiếu Flow chỉ là ảnh** (tối đa 7 ảnh). Video và âm thanh không dùng làm tham chiếu cho Flow.
- Không đóng, thu nhỏ hoặc che khuất hoàn toàn cửa sổ Brave trong lúc đang tạo.

---

## 4. Muse (API ngoài hoặc `muse2api` cục bộ)

### 4.1 Muse dùng API ngoài (khuyên dùng)
1. Tạo file `apps/canvas/muse-remote.local.json` theo mẫu `apps/canvas/muse-remote.example.json` (tệp `*.local.json` được gitignore, không bị commit), điền `baseUrl` (kết thúc bằng `/v1`) và `apiKey`.
2. Mở lại app: kênh **Muse (API ngoài)** tự nhận cấu hình, tự dùng Proxy cục bộ `:23210` (tránh CORS) và không cần chạy `muse2api` cục bộ (cổng `18610` đóng là bình thường).
3. Xóa tệp `muse-remote.local.json` nếu muốn quay về `muse2api` cục bộ (`127.0.0.1:18610`).

### 4.2 Lưu ý model Muse
- **Ảnh (`muse::muse-image`):** không có dấu sao watermark. Khi gọi qua MCP phải truyền kích thước pixel chính xác (`9:16` → `1152x2016`, `16:9` → `1536x864`, `1:1` → `1024x1024`).
- **Video (`muse::muse-video`):** 1–10 giây, không có dấu sao watermark, chỉ dùng ảnh tham chiếu đầu tiên làm khung hình đầu (`flow-canvas/muse-video-script.js` tự gắn khi mở app).

---

## 5. Âm thanh với VoiceStudio (`:3900`)

1. Mở ứng dụng cài ngoài **VoiceStudio** (`VoiceStudio.exe`, backend `http://127.0.0.1:3900`). VoiceStudio không vendor trong repo; tải bản cài từ upstream [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) (AGPL-3.0).
2. Trong Canvas: **Cài đặt > Nhà cung cấp > Thêm**: giao thức **OpenAI**, endpoint `http://127.0.0.1:3900/v1`, API key bất kỳ (ví dụ `voicestudio`).
3. **Chọn model > Tải danh sách model**, chọn `omnivoice` (hoặc `omnivoice-subprocess`), đổi loại thành **Âm thanh**, lưu. Bỏ qua `whisper*` / `*transcribe` / `faster-whisper`.
4. **Bật Proxy cục bộ** (`http://127.0.0.1:23210`) vì VoiceStudio không bật CORS (`app.bat` / `FullStudio.exe` tự bật sẵn).
5. Trong node Âm thanh, nhập lời thẳng vào ô soạn (không nối node Văn bản vào node Âm thanh), mở **Cài đặt âm thanh** → **Tải danh sách giọng** để chọn giọng.

---

## 6. Kết nối AI & MCP (`:17371`) + Hướng dẫn AI tích hợp

### 6.1 Thẻ & nút "Hướng dẫn AI" ngay trên Canvas
- Mọi dự án canvas mới tự động có sẵn thẻ văn bản **"📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS"** chứa đầy đủ quy tắc model, kích thước, proxy và xuất file.
- Trên thanh công cụ góc trên phải (cạnh nút **Agent**) có nút **Hướng dẫn AI**:
  - **Đặt / Cập nhật thẻ lên Canvas**: chèn mới hoặc cập nhật thẻ hướng dẫn vào canvas hiện tại.
  - **Sao chép lệnh giao cho AI**: chép nhanh prompt chỉ đường để dán cho Claude Code / AI agent.
  - Xem nhanh tài liệu đầy đủ qua HTTP tại **`http://127.0.0.1:3100/huong-dan-ai.md`** (hoặc đọc `apps/canvas/CLAUDE.md`).

### 6.2 Nối với Claude Code qua Canvas Agent MCP (`:17371`)
1. `FullStudio.exe` / `app.bat` tự chạy Canvas Agent tại `http://127.0.0.1:17371` (hoặc chạy tay `apps/canvas/agent.bat` / `npx -y @basketikun/canvas-agent@latest`).
2. Thêm MCP `infinite-canvas` vào Claude Code:
   ```powershell
   # PowerShell (dùng --% để không bị nuốt dấu --)
   claude mcp add infinite-canvas --% -- npx -y @basketikun/canvas-agent@latest mcp
   ```
   *(Trong cmd: `claude mcp add infinite-canvas -- npx -y @basketikun/canvas-agent@latest mcp`)*
3. Trên Canvas bấm **Agent** → kiểm tra Local URL & token → bấm **Connect**.
4. Mở phiên Claude Code mới và dán lệnh từ nút **Hướng dẫn AI** để AI tự điều khiển canvas.

---

## 7. Lưu trữ dữ liệu & Xuất file

- **Dữ liệu app:** mặc định tại `%APPDATA%\infinite-canvas-flow` (đổi trong **Cài đặt > Lưu trữ cục bộ > Đổi thư mục**).
- **Xuất file từ Canvas:** thêm node **Xuất file** (`export:folder`), tick **Xuất toàn bộ canvas** (hoặc nối các node cần xuất) rồi bấm **Xuất ra thư mục**; file và `manifest.json` cũng truy cập được qua `http://127.0.0.1:23210/__export`.
- **Tự động lưu media dự án ra đĩa:** ảnh, video và âm thanh vừa tạo trên Canvas tự động được lưu vào `<outputDir>/projects/<tên-dự-án>/` kèm `manifest.json` (không cần bấm xuất tay).
- **Plugin dựng sẵn tự bật:** `export:folder`, `svg:vector` (Sơ đồ Vector SVG), `html:render` (Thẻ HTML / Infographic — hỗ trợ xuất PNG), `markdown:doc` (Bảng Markdown / Phân cảnh) và **Bàn Đạo Diễn 3D** (`director-desk:studio`).
- **Thống kê API & Trợ lý Kênh AI:** bấm nút **Thống kê** trên thanh trên cùng để theo dõi hiệu suất API và điểm Flow/Gemini Web; mở **Agent** (tab **Trợ lý Kênh AI**) để chat trực tiếp với model văn bản thao tác lên Canvas mà vẫn giữ kết nối MCP `:17371` ở tab **Codex CLI**.
- **Xuất file CLI (`flow-cli.js`, `gemini-driver.js`, `ai-batch.js`):** mặc định lưu vào `E:\XUAT-VIDEO\AI` (đổi qua biến `OUTPUT_DIR` hoặc `%APPDATA%\infinite-canvas-flow-config.json`).

---

## 8. Xử lý lỗi thường gặp

| Hiện tượng | Nguyên nhân / cách xử lý |
|---|---|
| Flow không mở được hoặc báo lỗi đăng nhập | Vào **Cài đặt > Tài khoản Flow**, mở trình duyệt Brave của tài khoản đó, đăng nhập Google và vào 1 project trên `flow.google.com` |
| Flow báo "hoạt động bất thường" hoặc hết điểm video | App tự chuyển dự phòng sang tài khoản **Gemini web** (nếu đã cấu hình ở **Cài đặt > Tài khoản Gemini**); tránh gửi dồn dập |
| Flow/Gemini dừng và báo CAPTCHA hoặc xác minh | Bấm mở cửa sổ Brave của tài khoản đó để tự xác minh thủ công; phần mềm không tự vượt CAPTCHA |
| Ảnh Muse bị mờ (`498x280`) | Truyền sai `size` dạng tỉ lệ; phải truyền pixel chính xác (`1152x2016`, `1536x864`, `1024x1024`) |
| Tải model/giọng VoiceStudio báo "Yêu cầu thất bại" | Chưa bật Proxy cục bộ (`127.0.0.1:23210`) hoặc chưa mở `VoiceStudio.exe` (`:3900`) |
| Tải danh sách giọng báo 401 | Node Âm thanh đang chọn model OpenAI thay vì model `omnivoice` của nhà cung cấp VoiceStudio |
| MCP `infinite-canvas` báo `ConnectionRefused` / `fetch failed` | Mở lại `FullStudio.exe` / `app.bat`, đợi ~15 giây rồi bấm **Agent > Connect** trên Canvas |
| Đổi code giao diện nhưng app chưa nhận | Chạy `npm --prefix app/web run build` rồi mở lại app |

---

## 9. Phát triển

- Build giao diện web: `npm --prefix app/web run build` (bắt buộc sau khi sửa `app/web/src` hoặc `app/web/public`).
- Kiểm tra kiểu TypeScript: `npx tsc --noEmit` trong `app/web`.
- Sửa main process (`desktop/main.js`, `desktop/flow-driver.js`, `desktop/gemini-driver.js`, `desktop/preload.js`) → đóng hẳn app và mở lại. Sửa `desktop/flow-page-driver.js` có hiệu lực ngay lần tạo tiếp theo.
- Không commit `*.local.json`, API key, token, cookie, `*.db`. Giữ nguyên giấy phép của từng thành phần (xem `README.md`).

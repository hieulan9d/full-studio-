# Infinity Studio (`apps/canvas/`)

Phần mềm tạo **ảnh, video, âm thanh** trên canvas vô hạn, tích hợp điều khiển AI qua **MCP** (`infinite-canvas`) và thẻ **Hướng dẫn AI** dựng sẵn.

## Cấu trúc thư mục

| Thư mục / Thành phần | Vai trò | Nguồn gốc / Giấy phép |
|---|---|---|
| `app/` | Giao diện canvas vô hạn (React + Vite), đã Việt hóa, tích hợp nút & thẻ **Hướng dẫn AI** (`/huong-dan-ai.md`), chọn giọng VoiceStudio, proxy cục bộ (`:23210`) và Canvas Agent MCP (`:17371`) | [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) (MIT) |
| `desktop/` | Vỏ Electron: chạy canvas (`:3100`), proxy (`:23210`), MCP (`:17371`), driver Brave CDP cho **Google Flow** & **Gemini web** (tự chuyển dự phòng, tự dọn Brave khi thoát) và các script CLI (`flow-cli.js`, `gemini-driver.js`, `ai-batch.js`) | nội bộ |
| `flow-canvas/` | Script model Flow (`flow-nano-banana-3`, `flow-omni-1.2-flash`, `1.1-flash`), Gemini web (`gemini-web-video`), Muse (`muse-video`), 9router và cấu hình mặc định | nội bộ |
| `muse2api/` & `muse2api-extension/` | Cầu nối Muse cục bộ (`:18610`, tùy chọn nếu không dùng `muse-remote.local.json`) | cục bộ |
| *(cài ngoài)* `VoiceStudio.exe` | Tạo giọng nói TTS (`http://127.0.0.1:3900`, model `omnivoice`, không vendor trong repo) | [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) (AGPL-3.0) |
| `CLAUDE.md` | Hướng dẫn tự đủ 100% cho AI agent làm việc trực tiếp với `apps/canvas/` | nội bộ |
| `HUONG-DAN.md` | Hướng dẫn cài đặt, cấu hình tài khoản và xử lý lỗi cho người dùng | nội bộ |

*(Ghi chú: FlowKit cũ ở cổng `:8100` và extension Chrome đã ngừng sử dụng; thư mục `flowkit/` nếu còn chỉ là di sản.)*

## Chạy nhanh (Windows)

Yêu cầu: **Node.js 18+**, **Brave** (hoặc Chrome/Edge), **ffmpeg**.

1. Cài phụ thuộc và build giao diện (lần đầu):
   ```powershell
   npm --prefix app/web install --legacy-peer-deps
   npm --prefix app/web run build
   npm --prefix desktop install
   ```
2. Mở ứng dụng bằng **`FullStudio.exe`** (ở thư mục gốc) hoặc **`apps/canvas/app.bat`**.
3. Thiết lập tài khoản trong Canvas:
   - **Cài đặt → Tài khoản Flow**: thêm tài khoản, đăng nhập Google trên Brave và mở một project `flow.google.com` (hỗ trợ `flow-nano-banana-3`, `flow-omni-1.2-flash`, `flow-omni-1.1-flash`).
   - **Cài đặt → Tài khoản Gemini**: thêm tài khoản Gemini web để tạo video hoặc làm dự phòng tự động khi Flow báo bất thường / hết điểm.
   - **Muse (tùy chọn)**: tạo `apps/canvas/muse-remote.local.json` từ `muse-remote.example.json` (API ngoài) hoặc chạy `muse2api` cục bộ (`:18610`).
   - **VoiceStudio (tùy chọn)**: chạy `VoiceStudio.exe` (`http://127.0.0.1:3900`), thêm nhà cung cấp `http://127.0.0.1:3900/v1` (model `omnivoice`), bật Proxy cục bộ (`http://127.0.0.1:23210`).
4. Kết nối AI / MCP (`http://127.0.0.1:17371`): bấm **Agent → Connect**, hoặc bấm nút **Hướng dẫn AI** trên thanh trên cùng để chèn thẻ hướng dẫn vào Canvas, sao chép lệnh giao việc cho AI, hoặc mở `http://127.0.0.1:3100/huong-dan-ai.md`.

Chi tiết đầy đủ xem tại [HUONG-DAN.md](HUONG-DAN.md) và [CLAUDE.md](CLAUDE.md).

## Không theo dõi trong git
`node_modules`, bản build (`dist/`), file cài `.exe`, cơ sở dữ liệu (`*.db`), `*.local.json` (API key / cấu hình máy cá nhân).

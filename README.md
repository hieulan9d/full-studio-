# Xưởng dựng video toàn diện (Full Studio)

Hệ thống làm video bằng AI và lệnh chạy cục bộ, điều phối bằng subagent và các kit phong cách.

## Cấu trúc dự án

| Thư mục | Vai trò | Cổng / Ghi chú |
|---|---|---|
| `canvas/` | **Infinity Studio**: canvas tạo ảnh/video AI (Muse qua API, Google Flow & Gemini trực tiếp trên Brave) | `17371` (agent), `3100` (web), `18610` (muse2api) |
| *(cài ngoài)* **VoiceStudio** | **Voice Studio**: tạo giọng đọc, nhân bản giọng, nhận dạng chữ (whisper) — chạy ứng dụng cài ngoài `VoiceStudio.exe`, không vendor trong `voice-studio/` | `http://127.0.0.1:3900` (upstream `debpalash/VoiceStudio`, AGPL-3.0) |
| `edit/` | **Pipeline dựng ffmpeg (`vf`)**: file dự án JSON, render ffmpeg, app web xem trước, xuất CapCut, làm series | `5180` |
| `tool-edit/` | **Tool Edit**: phần mềm dựng video kiểu CapCut chạy GPU, có MCP `tool-edit` cho AI | Build ra `tool-edit/release/ToolEdit/ToolEdit.exe` |
| `skills/` | **Các skill sản xuất video**, mỗi skill một gói cùng khuôn (`skill.json`, `PHONG-CACH.md`, `memory/`, `AGENTS.md`…); danh mục `skills/INDEX.md` | Dựng bằng AE, ffmpeg hoặc Tool Edit |
| `.claude/` | **Subagent & Skills**: `agents/` (`content`, `tao-asset`, `edit`) và `skills/` (lối vào mỏng trỏ về `skills/<tên>/`, cộng các skill chung như hyperframes, remotion) | Nạp tự động khi mở Claude Code tại thư mục gốc |
| `projects/` | **Dự án video**: `projects/<khách>/<ngày>_<slug>/` (job.json, kịch bản, file dựng; nguyên liệu và thành phẩm không lưu git) | Xem `projects/README.md` |
| `templates/` | **Mẫu bàn giao**: `job.json` và `kich-ban-duyet.md` cho luồng điều phối video | — |
| `docs/` | **Tài liệu hệ thống**: hướng dẫn AI, cài đặt, kiến trúc tổng hợp, quy trình giao tiếp với project quản lý page | Xem danh sách bên dưới |
| `launcher/` | **Trình khởi chạy Windows**: mã C# (`FullStudio.cs`) và `build.bat` để build `FullStudio.exe` mở canvas + Voice Studio | `FullStudio.exe` không theo dõi trong git |

## Luồng làm một video
1. Viết kịch bản và danh sách cảnh (subagent `content`, dừng chờ người dùng duyệt).
2. Tạo giọng đọc ở Voice Studio / canvas (`omnivoice`) và sinh ảnh/video AI bằng Flow/Gemini (trực tiếp trên Brave) hoặc Muse (canvas API) qua subagent `tao-asset`.
3. Dựng bằng kit phong cách phù hợp (After Effects, `tool-edit/`, hoặc `edit/` với `python -X utf8 -m vf check|render|capcut`) qua subagent `edit`, rồi tự kiểm QC.

## Tài liệu chính
- **Cho AI đọc đầu tiên:** [`docs/HUONG-DAN-AI.md`](docs/HUONG-DAN-AI.md) (và [`CLAUDE.md`](CLAUDE.md)).
- **Cài đặt từ máy sạch:** [`docs/CAI-DAT.md`](docs/CAI-DAT.md).
- **Chi tiết kỹ thuật hệ thống:** [`docs/HE-THONG-TONG-HOP.md`](docs/HE-THONG-TONG-HOP.md).
- **Bàn giao từ dự án quản lý page:** [`docs/giao-tiep-project-page.md`](docs/giao-tiep-project-page.md).

## Nguồn gốc và giấy phép
| Thư mục | Nguồn |
|---|---|
| `canvas/` | Giao diện từ [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) (MIT), Việt hóa và thêm vỏ Electron, script Flow/Gemini (`desktop/`, `flow-canvas/`) |
| *(ứng dụng ngoài)* VoiceStudio | **[debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) (AGPL-3.0)** — cài đặt và chạy độc lập qua `VoiceStudio.exe` (`http://127.0.0.1:3900`), không vendor trong `voice-studio/`; mô hình giọng có giấy phép riêng, chỉ nhân bản giọng khi có sự đồng ý |
| `edit/`, `tool-edit/`, `skills/` | Bộ lệnh `vf`, Tool Edit, các skill và tài liệu: của chủ repo |

- Không lưu khóa, token hay cookie trong repo; token canvas agent tự tạo ở `%USERPROFILE%\.infinite-canvas\canvas-agent.json`.

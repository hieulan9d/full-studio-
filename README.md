# Xưởng dựng video toàn diện (Full Studio)

Hệ thống làm video bằng AI và lệnh chạy cục bộ, điều phối bằng subagent và các kit phong cách.

## Cấu trúc dự án

| Thư mục | Vai trò | Cổng / Ghi chú |
|---|---|---|
| `apps/canvas/` | **Infinity Studio**: canvas tạo ảnh/video AI (Muse qua API, Google Flow & Gemini trực tiếp trên Brave) | `17371` (agent), `3100` (web), `18610` (muse2api) |
| *(cài ngoài)* **VoiceStudio** | **Voice Studio**: tạo giọng đọc, nhân bản giọng, nhận dạng chữ (whisper) — chạy ứng dụng cài ngoài `VoiceStudio.exe`, không vendor trong `voice-studio/` | `http://127.0.0.1:3900` (upstream `debpalash/VoiceStudio`, AGPL-3.0) |
| `apps/edit/` | **Pipeline dựng ffmpeg (`vf`)**: file dự án JSON, render ffmpeg, app web xem trước, xuất CapCut, làm series | `5180` |
| `apps/tool-edit/` | **Tool Edit**: phần mềm dựng video kiểu CapCut chạy GPU, có MCP `tool-edit` cho AI | Build ra `tool-edit/release/ToolEdit/ToolEdit.exe` |
| `skills/` | **Các skill sản xuất video**, mỗi skill một gói cùng khuôn (`skill.json`, `PHONG-CACH.md`, `memory/`, `AGENTS.md`…); danh mục `skills/INDEX.md` | Dựng bằng AE, ffmpeg hoặc Tool Edit |
| `.claude/` | **Subagent & Skills**: `agents/` (`content`, `tao-asset`, `edit`) và `skills/` (lối vào mỏng trỏ về `skills/<tên>/`, cộng các skill chung như hyperframes, remotion) | Nạp tự động khi mở Claude Code tại thư mục gốc |
| `projects/` | **Dự án video**: `projects/<khách>/<ngày>_<slug>/` (job.json, kịch bản, file dựng; nguyên liệu và thành phẩm không lưu git) | Xem `projects/README.md` |
| `templates/` | **Khuôn mẫu**: `job.json`, `kich-ban-duyet.md`, khuôn dự án `project/`, khuôn skill mới `skill/` | Xem `templates/README.md` |
| `assets/` | **Tài nguyên dùng chung giữa các skill**: `sfx/`, `ae-lib/`, `standards/`, `music/` (nhạc không lưu git) | Xem `assets/README.md` |
| `tools/` | **Công cụ của repo**: `dong-goi-skill.py` (đóng gói một skill mang sang máy khác) | `python -X utf8 tools/dong-goi-skill.py --list` |
| `archive/` | **Lưu trữ**: app dựng cũ (`edit-apps/`), log cũ | Xem `archive/README.md` |
| `docs/` | **Tài liệu hệ thống**: `ai/` (hướng dẫn AI, giao tiếp project page), `getting-started/` (cài đặt), `apps/` (kiến trúc tổng hợp), `reports/` (kế hoạch, báo cáo), `team-*/` (sổ các đợt team) | Xem danh sách bên dưới |
| `apps/launcher/` | **Trình khởi chạy Windows**: mã C# (`FullStudio.cs`) và `build.bat` để build `FullStudio.exe` mở canvas + Voice Studio | `FullStudio.exe` không theo dõi trong git |

## Luồng làm một video
1. Viết kịch bản và danh sách cảnh (subagent `content`, dừng chờ người dùng duyệt).
2. Tạo giọng đọc ở Voice Studio / canvas (`omnivoice`) và sinh ảnh/video AI bằng Flow/Gemini (trực tiếp trên Brave) hoặc Muse (canvas API) qua subagent `tao-asset`.
3. Dựng bằng skill phù hợp (After Effects, `apps/tool-edit/`, hoặc `apps/edit/` với `python -X utf8 -m vf check|render|capcut`) qua subagent `edit`, rồi tự kiểm QC.

## Tài liệu chính
- **Mục lục tài liệu:** [`docs/README.md`](docs/README.md).
- **Cho AI đọc đầu tiên:** [`docs/ai/HUONG-DAN-AI.md`](docs/ai/HUONG-DAN-AI.md) (và [`CLAUDE.md`](CLAUDE.md)).
- **Cài đặt từ máy sạch:** [`docs/getting-started/CAI-DAT.md`](docs/getting-started/CAI-DAT.md).
- **Chi tiết kỹ thuật hệ thống:** [`docs/apps/HE-THONG-TONG-HOP.md`](docs/apps/HE-THONG-TONG-HOP.md).
- **Bàn giao từ dự án quản lý page:** [`docs/ai/giao-tiep-project-page.md`](docs/ai/giao-tiep-project-page.md).

## Nguồn gốc và giấy phép
| Thư mục | Nguồn |
|---|---|
| `apps/canvas/` | Giao diện từ [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) (MIT), Việt hóa và thêm vỏ Electron, script Flow/Gemini (`desktop/`, `flow-canvas/`) |
| *(ứng dụng ngoài)* VoiceStudio | **[debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) (AGPL-3.0)** — cài đặt và chạy độc lập qua `VoiceStudio.exe` (`http://127.0.0.1:3900`), không vendor trong `voice-studio/`; mô hình giọng có giấy phép riêng, chỉ nhân bản giọng khi có sự đồng ý |
| `apps/edit/`, `apps/tool-edit/`, `skills/` | Bộ lệnh `vf`, Tool Edit, các skill và tài liệu: của chủ repo |

- Không lưu khóa, token hay cookie trong repo; token canvas agent tự tạo ở `%USERPROFILE%\.infinite-canvas\canvas-agent.json`.

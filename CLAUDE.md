# Full studio

Trả lời bằng tiếng Việt. **Việc đầu tiên, với mọi yêu cầu: đọc `docs/ai/HUONG-DAN-AI.md`** (mục tiêu, luồng subagent, chọn skill, dịch vụ và cổng, việc phải hỏi người dùng). Mục lục tài liệu: `docs/README.md`.

## Bản đồ repo
| Thư mục | Là gì |
|---|---|
| `skills/` | Skill sản xuất từng loại video, mỗi skill một gói (danh mục `skills/INDEX.md`) |
| `projects/` | Dự án video: `projects/<khách>/<ngày>_<slug>/` (xem `projects/README.md`) |
| `assets/` | Tài nguyên dùng chung: `sfx/` (27 SFX), `ae-lib/saas-lib.jsx`, `standards/motion-physics-sfx.md` |
| `templates/` | Khuôn: `job.json`, `kich-ban-duyet.md`, `project/`, `skill/` |
| `apps/canvas/`, `apps/edit/`, `apps/tool-edit/`, `apps/launcher/` | Phần mềm: Infinity Studio, pipeline `vf`, Tool Edit, trình khởi chạy |
| `docs/`, `tools/`, `archive/` | Tài liệu, công cụ repo (`dong-goi-skill.py`), lưu trữ |

## Làm một video (subagent)
Theo **mục 2 của `docs/ai/HUONG-DAN-AI.md`**: `content` (kịch bản, **dừng chờ người dùng duyệt**) → `tao-asset` (giọng + clip AI, chỉ sau khi duyệt) → `edit` (dựng theo skill, tự kiểm QC). Định nghĩa: `.claude/agents/`.

**Memory (đọc trước, ghi sau):** mỗi skill có `memory/` (`README.md`, `y-nguoi-dung.md`, `loi-da-gap.md`, `cach-lam-tot.md`, `nhat-ky-video.md`). Đọc trước khi làm video thuộc skill đó; làm xong ghi lại một dòng nhật ký, bẫy mới, lời khen/chê. Skill mới cũng phải có `memory/` (khuôn `templates/skill/`).

**Nguồn tạo ảnh/video AI (người dùng chốt 2026-11-26/27):** Flow và Gemini web: AI tạo **trực tiếp trên Brave** bằng `node apps/canvas/desktop/flow-cli.js` / `gemini-driver.js` (`HUONG-DAN-AI.md` mục 6.1b, 6.1d), mỗi profile một tài khoản, không qua canvas. Muse (ảnh, video): qua **canvas** gọi API.

## Chọn skill theo loại video
Trước khi làm: đọc `PHONG-CACH.md` → `memory/` → `AGENTS.md` của skill (`AGENTS.md` ghi file `knowledge/` nào bắt buộc). Lối vào tự kích hoạt ở `.claude/skills/` chỉ trỏ về `skills/`.

| Người dùng muốn | Skill |
|---|---|
| Quảng cáo phần mềm SaaS, giao diện kính, nền tối, After Effects (16:9 + 9:16) | `skills/saas-animation/` (`knowledge/07` bắt buộc; mẫu `examples/orbiq/build.jsx`; nhạc Mixkit ngoài repo: `HUONG-DAN-AI.md` mục 9) |
| Talking head dọc 1080×1920, phụ đề từng từ, chữ sau lưng người, B-roll, After Effects; biến thể Dược sĩ v3 | `skills/talking-head-ae/` (thêm `CON-THIEU.md`, `knowledge/07` bắt buộc; hook: `knowledge/11`, `12`). Khác SaaS, đừng nhầm |
| Talking head × motion graphics, khung tròn PiP, chữ lớn sau đầu, không karaoke | `skills/kobe-motion/` |
| Reel tư vấn hiếm muộn / phụ khoa (người dẫn + nền đồ hoạ y khoa động, thẻ hook trắng chữ đỏ) | `skills/tu-van-hiem-muon/` |
| Hằng Thu Pharma (HTPM) / An Vượng: hỏi đáp 12–15 s, giới thiệu sản phẩm 38–54 s | `skills/hang-thu-pharma/` |
| Dinh dưỡng "chị Hậu" (giải đáp bữa ăn / nhãn, không nhạc, không phụ đề; khác HTPM) | `skills/dinh-duong-chi-hau/` |
| Bán hàng phòng khám Việt Hàn (KIH) / Thiện Trang (khung xanh, chữ pill vàng, hotline) | `skills/viet-han-ban-hang/` (chưa dựng thử) |
| TVC quảng cáo sản phẩm (FMCG, mỹ phẩm, dược, thời trang) | `skills/tvc-san-pham/` |
| UGC AI một cú máy: người mẫu AI nói + khoe sản phẩm, không chữ | `skills/ugc-thoi-trang/` (bẫy Flow ở mục 6b `AGENTS.md`) |
| Quân sự tiếng Nhật cho YouTube (giọng AI, tư liệu DVIDS, phụ đề Nhật) | `skills/quan-su-jp/` (đọc `knowledge/van-phong-ja.md` trước; dự án ở `E:\antigravyti\làm youtube\quân sự(JP)\`) |
| Viết prompt Flow cho phim ngắn, drama gia đình, cổ trang | `skills/phim-ai-flow-prompt/` |
| Cảnh phim AI liền một cú máy qua nhiều phòng (one-take), giữ đúng bố cục, đồ vật, mặt nhân vật | `skills/phim-truong-one-take/` (`knowledge/bai-hoc.md` bắt buộc; công cụ `tools/qc_clip.py`, `ghep.py`) |
| Video giải thích nhiều cảnh + giọng đọc, nhiều tập (series Đạo lý, USP) | `apps/edit/` (lệnh `vf`, xem `apps/edit/CLAUDE.md`) |

**Tạo thể loại MỚI từ video mẫu** (việc riêng, chỉ khi người dùng muốn thêm thể loại / hỏi "video này làm thế nào"): đọc `skills/phan-tich-video-mau/AGENTS.md` (mức giống 1–4, `refkit.py analyze`, 4 lượt xem, `knowledge/ref-notes.md`), rồi tạo `skills/<tên>/` từ `templates/skill/` và thêm dòng vào `skills/INDEX.md` và bảng trên. Làm video thường thì không chạy bước này.

## Hai hệ thống dựng: `apps/edit/` và `apps/tool-edit/`
- **`apps/edit/`** (ffmpeg, `python -X utf8 -m vf`): file dự án JSON, app xem trước `localhost:5180`, xuất CapCut, series nhiều tập. Xem `apps/edit/CLAUDE.md`.
- **`apps/tool-edit/`** (dựng GPU kiểu CapCut, MCP `tool-edit`; bản chạy `tool-edit/release/ToolEdit/ToolEdit.exe`, **build từ mã nguồn nếu chưa có**).
  - Dựng/sửa video bằng Tool Edit: **đọc `apps/tool-edit/HUONG-DAN-SU-DUNG-AI.md` trước**.
  - Sửa/xây chức năng: đọc `apps/tool-edit/HUONG-DAN-AI.md`, rồi `KE-HOACH.md`, `CHUC-NANG.md`, `NHAT-KY.md`. **Xong chức năng nào phải cập nhật CẢ BA**: `CHUC-NANG.md`, `NHAT-KY.md`, `apps/tool-edit/HUONG-DAN-SU-DUNG-AI.md` (tool/luật/hạn chế + dòng "Cập nhật gần nhất").

## Chế độ team
CHE-DO-TEAM: BAT
Việc lớn chia được thành ≥2 phần độc lập → tự dùng skill `team` (không chờ người
dùng gõ /team). Việc nhỏ, câu hỏi → làm bình thường.

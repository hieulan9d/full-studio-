# Full studio

**Việc đầu tiên, với mọi yêu cầu: đọc `docs/HUONG-DAN-AI.md`** (mục tiêu dự án, luồng subagent, chọn kit, dịch vụ và cổng, việc phải hỏi người dùng). Sau đó mới đọc kit theo loại video bên dưới. Tham khảo thêm: `docs/HE-THONG-TONG-HOP.md` (chi tiết kỹ thuật), `docs/CAI-DAT.md` (cài đặt, bảng lỗi), `docs/giao-tiep-project-page.md` (bàn giao từ dự án quản lý page).

## Memory của từng phong cách (đọc trước, ghi sau)
Mỗi skill trong `skills/` có folder `memory/` (cạnh `PHONG-CACH.md`/`AGENTS.md`): `README.md`, `y-nguoi-dung.md`, `loi-da-gap.md`, `cach-lam-tot.md`, `nhat-ky-video.md`.
**Đọc `memory/README.md` rồi các file trong đó TRƯỚC khi làm video thuộc phong cách đó; ghi lại bài học SAU khi làm xong** (một dòng nhật ký, bẫy mới, lời khen/chê của người dùng). Phong cách mới tạo từ video mẫu cũng phải có `memory/` (sao từ một phong cách có sẵn).

## Tài nguyên dùng chung giữa các phong cách (`skills/_shared/`)
- `skills/_shared/audio/sfx/`: kho 27 SFX tự tổng hợp dùng chung cho các skill (`saas-animation`, `talking-head-ae`, `hang-thu-pharma`, `tu-van-hiem-muon`, `viet-han-ban-hang`…).
- `skills/_shared/standards/motion-physics-sfx.md`: chuẩn Vật lý chuyển động Lớp phủ & Nghệ thuật đi Micro-SFX (dùng chung cho các skill dựng video).
- `skills/_shared/ae-lib/saas-lib.jsx`: thư viện ExtendScript AE dùng chung (`saas-animation/lib/saas-lib.jsx` và `talking-head-ae/lib/saas-lib.jsx` là shim chuyển tiếp tới bản này).

## Nguồn tạo ảnh/video AI (người dùng chốt 2026-11-26)
- **Flow:** AI agent tạo **trực tiếp trên Brave**, mỗi profile là 1 tài khoản, bằng `node canvas/desktop/flow-cli.js` (`docs/HUONG-DAN-AI.md` mục 6.1b).
- **Gemini web (video, người dùng chốt 2026-11-27):** như Flow, AI agent tạo **trực tiếp trên Brave** bằng `node canvas/desktop/gemini-driver.js` (mục 6.1d), không qua canvas.
- **Muse (ảnh và video):** dùng **canvas** gọi API. AI agent không dùng canvas để tạo Flow hay Gemini.

## Làm một video (luồng điều phối bằng subagent)
Khi người dùng đưa chủ đề / brief và muốn ra video: theo **mục 2 của `docs/HUONG-DAN-AI.md`**. Gọi lần lượt subagent
`content` (viết kịch bản, **dừng chờ người dùng duyệt**), `tao-asset` (giọng + clip AI, chỉ sau khi duyệt), `edit` (dựng bằng kit
của thể loại, tự kiểm QC). Định nghĩa subagent: `.claude/agents/`; mẫu `job.json` và bản kịch bản duyệt: `mau/`.

## Chọn skill theo loại video (`skills/`, danh mục đủ: `skills/INDEX.md`)
Mỗi skill là một gói trong `skills/<tên>/`. **Trước khi làm video thuộc skill nào: đọc `PHONG-CACH.md` → `memory/` → `AGENTS.md` của skill đó**
(`AGENTS.md` ghi file `knowledge/` nào bắt buộc). Lối vào tự kích hoạt ở `.claude/skills/` chỉ trỏ về đây.

| Người dùng muốn | Skill |
|---|---|
| Quảng cáo phần mềm SaaS, giao diện kính, nền tối, After Effects (16:9 + 9:16) | `skills/saas-animation/` (`knowledge/07` bắt buộc: bẫy đã gặp; mẫu `examples/orbiq/build.jsx`; nhạc Mixkit ngoài repo: `docs/HUONG-DAN-AI.md` mục 9) |
| Talking head dọc 1080×1920 (TikTok/Reels/Shorts), phụ đề từng từ, chữ sau lưng người, B-roll, After Effects; biến thể Dược sĩ v3 | `skills/talking-head-ae/` (thêm `CON-THIEU.md`, `knowledge/07` bắt buộc; hook: `knowledge/11`, `12`). Khác kit SaaS, đừng nhầm |
| Talking head × motion graphics, khung tròn PiP, chữ lớn sau đầu, không karaoke | `skills/kobe-motion/` |
| Reel tư vấn hiếm muộn / phụ khoa (người dẫn + nền đồ hoạ y khoa động, thẻ hook trắng chữ đỏ) | `skills/tu-van-hiem-muon/` (đã dựng nhiều loạt) |
| Hằng Thu Pharma (HTPM) / An Vượng: hỏi đáp 12–15 s, giới thiệu sản phẩm 38–54 s | `skills/hang-thu-pharma/` |
| Dinh dưỡng "chị Hậu" (giải đáp bữa ăn / nhãn, không nhạc, không phụ đề; khác HTPM) | `skills/dinh-duong-chi-hau/` |
| Bán hàng phòng khám Việt Hàn (KIH) / Thiện Trang (khung xanh, chữ pill vàng, hotline) | `skills/viet-han-ban-hang/` (chưa dựng thử) |
| TVC quảng cáo sản phẩm (FMCG, mỹ phẩm, dược, thời trang) | `skills/tvc-san-pham/` |
| UGC AI một cú máy: người mẫu AI nói + khoe sản phẩm, không chữ | `skills/ugc-thoi-trang/` (bẫy Flow ở mục 6b `AGENTS.md`) |
| Quân sự tiếng Nhật cho YouTube (giọng AI, tư liệu DVIDS, phụ đề Nhật) | `skills/quan-su-jp/` (đọc `knowledge/van-phong-ja.md` trước khi viết kịch bản; dự án ở `E:\antigravyti\làm youtube\quân sự(JP)\`) |
| Viết prompt Flow cho phim ngắn, drama gia đình, cổ trang | `skills/phim-ai-flow-prompt/` |
| Video giải thích nhiều cảnh + giọng đọc, nhiều tập (series Đạo lý, USP) | `edit/` (lệnh `vf`, xem `edit/CLAUDE.md`) |

## Tạo thể loại video MỚI từ video mẫu (việc riêng)
Chỉ khi người dùng muốn **thêm thể loại mới / học phong cách từ một video mẫu** (hoặc hỏi "video này làm thế nào"), **đọc
`skills/phan-tich-video-mau/AGENTS.md`**: chọn mức giống (1–4), chạy `refkit.py analyze`, xem 4 lượt, đo chi tiết,
viết `knowledge/ref-notes.md`, rồi biến thành một skill mới trong `skills/<tên>/` (sao khuôn từ skill có sẵn, thêm dòng vào `skills/INDEX.md`).
Việc này **không** chạy trong mỗi lần làm video thường: khi đã có skill thì chỉ đọc skill.

## Phân biệt hai hệ thống dựng: `edit/` và `tool-edit/`
- **`edit/` (pipeline ffmpeg / `vf`)**: dựng bằng lệnh `python -X utf8 -m vf`, file dự án JSON, app web xem trước (`localhost:5180`), xuất CapCut, làm series nhiều tập. Xem `edit/CLAUDE.md`.
- **`tool-edit/` (phần mềm dựng GPU mới)**: phần mềm dựng kiểu CapCut chạy bằng GPU, có MCP `tool-edit` cho AI. Bản chạy dự kiến ở `tool-edit/release/ToolEdit/ToolEdit.exe` (**cần build từ mã nguồn nếu máy chưa có**).
  - **Dùng Tool Edit để EDIT video** (người dùng bảo dựng/sửa video bằng Tool Edit): **đọc `tool-edit/HUONG-DAN-SU-DUNG-AI.md` trước** (chuẩn bị, AI tự áp dụng không cần duyệt, quy trình, danh sách tool, luật dựng, hạn chế).
  - **Sửa/xây thêm chức năng cho phần mềm**: đọc `tool-edit/HUONG-DAN-AI.md`, rồi `KE-HOACH.md`, `CHUC-NANG.md`, `NHAT-KY.md`.
  - **Làm xong chức năng nào phải cập nhật CẢ BA**: `CHUC-NANG.md`, `NHAT-KY.md` và `tool-edit/HUONG-DAN-SU-DUNG-AI.md` (mục tool/luật/hạn chế + dòng "Cập nhật gần nhất"). Đừng nhầm với việc dựng video bằng After Effects.

Trả lời bằng tiếng Việt.

## Chế độ team
CHE-DO-TEAM: BAT
Việc lớn chia được thành ≥2 phần độc lập → tự dùng skill `team` (không chờ người
dùng gõ /team). Việc nhỏ, câu hỏi → làm bình thường.

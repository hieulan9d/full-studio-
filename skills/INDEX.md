# Danh mục skill sản xuất video (`skills/`)

Mỗi thư mục là một gói độc lập theo cùng khuôn: `skill.json` (thông tin máy đọc), `PHONG-CACH.md` (đọc đầu tiên), `memory/` (đọc trước, ghi sau mỗi video), `AGENTS.md` (quy trình), `knowledge/`, `tools/`, `templates/`, `CHANGELOG.md`.
Lối vào để Claude Code tự kích hoạt nằm ở `.claude/skills/<tên-lối-vào>/SKILL.md` (chỉ trỏ về đây). Tài nguyên dùng chung: `../assets/` (sfx, ae-lib, standards).
Thêm skill mới: chạy quy trình `phan-tich-video-mau/`, rồi sao khuôn từ một kit có sẵn; nhớ thêm một dòng vào bảng dưới.

| Skill | Video gì | Nhãn | Trạng thái | Dựng bằng | Lối vào `.claude/skills/` |
|---|---|---|---|---|---|
| [`saas-animation`](saas-animation/) | Quảng cáo phần mềm, giao diện kính, nền tối, 16:9 + 9:16 | quang-cao, motion-graphics | đã chạy thật | After Effects | (không, đọc theo CLAUDE.md gốc) |
| [`talking-head-ae`](talking-head-ae/) | Talking head dọc 1080×1920: phụ đề từng từ, chữ sau lưng người, B-roll; biến thể v3 Dược sĩ (BOJOMI, LT PLUS) | talking-head, san-pham, y-te | đã chạy thật | After Effects | `talking-head-v3` |
| [`kobe-motion`](kobe-motion/) | Talking head × motion graphics, khung tròn PiP, chữ lớn sau đầu, không phụ đề karaoke | talking-head, motion-graphics, quang-cao | chưa dựng | HyperFrames / ffmpeg | `kobe-motion-talking-head` |
| [`tu-van-hiem-muon`](tu-van-hiem-muon/) | Reel tư vấn hiếm muộn / phụ khoa: một người dẫn AI + nền đồ hoạ y khoa động | talking-head, y-te | đã chạy thật | ffmpeg (Python) + Flow | `video-tu-van-hiem-muon` |
| [`hang-thu-pharma`](hang-thu-pharma/) | Hằng Thu Pharma / An Vượng: hỏi đáp 12–15 s, giới thiệu sản phẩm 38–54 s | talking-head, y-te, san-pham | dựng thử | ffmpeg (`tools/dung.py`) | `video-hang-thu-pharma` |
| [`dinh-duong-chi-hau`](dinh-duong-chi-hau/) | Dinh dưỡng "chị Hậu": giải đáp bữa ăn / nhãn, không nhạc, không phụ đề | talking-head, y-te | chưa làm tập mới | ffmpeg | (không) |
| [`viet-han-ban-hang`](viet-han-ban-hang/) | Bán hàng phòng khám Việt Hàn / Thiện Trang: khung xanh thương hiệu, chữ pill vàng | quang-cao, ban-hang, y-te | chưa dựng | CapCut / ffmpeg / HyperFrames | `viet-han-video-ban-hang` |
| [`tvc-san-pham`](tvc-san-pham/) | TVC quảng cáo sản phẩm (FMCG, mỹ phẩm, dược) | quang-cao, san-pham, motion-graphics | chưa dựng | HyperFrames | `tvc-qc-san-pham` |
| [`ugc-thoi-trang`](ugc-thoi-trang/) | UGC AI một cú máy: người mẫu AI nói + khoe sản phẩm, không chữ | quang-cao, thoi-trang, ugc | dựng thử (1 lần) | Flow Omni + Voice Studio | (không) |
| [`quan-su-jp`](quan-su-jp/) | YouTube quân sự tiếng Nhật 10–20 phút, giọng AI, tư liệu DVIDS | tai-lieu, motion-graphics | đã làm video 01 | ffmpeg + Muse + Voice Studio | `tao-video-quan-su-jp` |
| [`phim-ai-flow-prompt`](phim-ai-flow-prompt/) | Quy chuẩn viết prompt Flow cho phim ngắn, drama, cổ trang | phim | đã dùng | Flow | `phim-ai-flow-prompt` |
| [`phim-truong-one-take`](phim-truong-one-take/) | Cảnh phim AI một cú máy liền qua nhiều phòng: ảnh chuẩn khu vực, nối khung, QC cú cắt/thoại, ghép xóa sao | phim, one-take | dựng thử (1 cảnh) | Flow (canvas) + ffmpeg | `phim-truong-one-take` |
| [`phan-tich-video-mau`](phan-tich-video-mau/) | Công cụ: phân tích video mẫu để tạo skill mới (`tools/refkit.py`) | tao-skill | đã chạy thật | — | (không, đọc theo CLAUDE.md gốc) |

Trạng thái chính xác và công cụ cần: xem `skill.json` của từng skill. Đầu ra video: `projects/<khách>/<ngày>_<slug>/` (xem `projects/README.md`).

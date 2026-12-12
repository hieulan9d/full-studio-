# Kết quả worker phim-tai-lieu (GĐ2)

## File đã chuyển / tạo / đổi
| Từ | Sang | Cách |
|---|---|---|
| `.claude/skills/tao-video-quan-su-jp/references/` (5 file) | `skills/quan-su-jp/knowledge/` | git mv |
| `.claude/skills/tao-video-quan-su-jp/mau-video-01/` (9 script) | `skills/quan-su-jp/templates/` | git mv (là script mẫu để chép, nên `templates/`) |
| thân `tao-video-quan-su-jp/SKILL.md` | `skills/quan-su-jp/AGENTS.md` | copy, sửa `references/`→`knowledge/`, `mau-video-01/`→`templates/`; thêm mục "Đầu ra" ghi `E:\antigravyti\làm youtube\quân sự(JP)\` |
| thân `phim-ai-flow-prompt/SKILL.md` (14 mục luật) | `skills/phim-ai-flow-prompt/AGENTS.md` | copy nguyên |
| `skills/phan-tich-video-mau/PHAN-TICH-VIDEO-MAU.md` | `skills/phan-tich-video-mau/AGENTS.md` | git mv |
| mới | `PHONG-CACH.md`, `CHANGELOG.md`, `skill.json`, `memory/` (5 file khung rỗng) cho cả 3 kit | tạo |
| 2 SKILL.md lối vào | mỏng, frontmatter giữ nguyên | viết lại thân |
| `phan-tich-video-mau/tools/README.md` | trỏ `../AGENTS.md` | sửa 1 dòng |

`phan-tich-video-mau`: `skill.json` nhãn `tao-skill`, `loi_vao: null`. `tools/refkit.py` không có đường dẫn cứng tới `phong-cach` hay tên file cũ; `py_compile` qua. Script `templates/` của quan-su-jp không có đường dẫn tới kit (grep sạch); không sửa. Không động vào dự án ngoài repo.
Không có luật lệch nhau cần gộp. 3 `skill.json` parse được. `.claude/skills/` của 2 skill chỉ còn `SKILL.md`.

## Việc cho lead
- `CLAUDE.md:26`: `skills/phan-tich-video-mau/PHAN-TICH-VIDEO-MAU.md` → `skills/phan-tich-video-mau/AGENTS.md`.
- `CLAUDE.md:83`: `references/van-phong-ja.md` → `skills/quan-su-jp/knowledge/van-phong-ja.md`; có thể thêm "kit `skills/quan-su-jp/`".
- `README.md:13`: tên kit cũ; thêm `quan-su-jp`, `phim-ai-flow-prompt`.
- `docs/HUONG-DAN-AI.md:29, 136`: `references/van-phong-ja.md` → `skills/quan-su-jp/knowledge/van-phong-ja.md`; dòng 119 (cây thư mục), 141, 142 (`PHAN-TICH-VIDEO-MAU.md` → `AGENTS.md`), 329.
- `docs/giao-tiep-project-page.md:57`: `PHAN-TICH-VIDEO-MAU.md` → `AGENTS.md`.
- Ngoài phạm vi, cùng loại: `skills/talking-head-ae/knowledge/11-vi-du-hook-mo-dau-viet.md:3-4` và `skills/ugc-thoi-trang/ref-notes.md:4` còn `PHAN-TICH-VIDEO-MAU/...` (đường dẫn lịch sử tới mẫu ngoài git; cho worker kit đó quyết).

## Chưa kiểm
- Nhạc nền quân sự vẫn chưa dựng thử (như cũ). Không chạy thử `refkit.py` (chỉ compile).

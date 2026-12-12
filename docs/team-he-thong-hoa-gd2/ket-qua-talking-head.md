# Kết quả worker talking-head (GĐ2)

## File đã chuyển / gộp / xóa
| Từ | Đến | Cách |
|---|---|---|
| `.claude/skills/talking-head-v3/scripts/*.py` (4 file) | `skills/talking-head-ae/tools/v3/` | git mv |
| thân `.claude/skills/talking-head-v3/SKILL.md` (quy trình 7 bước) | `skills/talking-head-ae/knowledge/bien-the-v3-duoc-si.md` | chép nguyên, thêm đầu trang giải thích; `scripts/` đọc là `tools/v3/` |
| `.claude/skills/talking-head-v3/SKILL.md` | giữ, frontmatter nguyên, thân 5 dòng trỏ biến thể | sửa |
| `skills/talking-head-ae/CLAUDE.md` (chỉ `@AGENTS.md`) | xóa | git rm |
| `skills/talking-head-ae/README.md` | gộp vào `AGENTS.md` (mục môi trường, cấu trúc thêm, bắt đầu video, trạng thái kiểm chứng, biến thể v3) | git rm |
| `skills/talking-head-ae/CON-THIEU.md` | GIỮ ở gốc kit: `CLAUDE.md` gốc repo (dòng 45) trỏ thẳng tới đó, người dùng cập nhật dần |  |
| `skills/talking-head-ae/PHONG-CACH.md` | thêm dòng biến thể v3 vào bảng (đổi tiêu đề "Bảng biến thể") | sửa |
| mới: `skills/talking-head-ae/skill.json`, `CHANGELOG.md` | | (`memory/` đã đủ 5 file) |
| thân `.claude/skills/kobe-motion-talking-head/SKILL.md` | `skills/kobe-motion/AGENTS.md` (thêm phần "Đọc trước") | frontmatter giữ, SKILL.md thành lối vào mỏng |
| `skills/kobe-motion/KIEN-THUC-TRUYEN-TAI-TU-2-VIDEO.md`, `tham-chieu/` | `skills/kobe-motion/knowledge/` | git mv |
| mới: `skills/kobe-motion/memory/` (5 file khung), `skill.json`, `CHANGELOG.md` | | |

Không đổi chỗ `lib/`, `examples/`, `ae-bridge/`, `templates/` (đường dẫn shim và `tool-edit/scripts` được giữ).

## Quyết định
- Không có luật lệch nhau giữa skill và kit cần gộp: skill v3 và kobe chỉ được chép nguyên vào kit (kit chưa có nội dung trùng). Bản v3 vẫn nhắc đường dẫn cũ `E:\LUU-VIDEO\...`, `Z:\...` (quy ước máy, để nguyên, có ghi chú đầu trang rằng trong Full Studio đầu ra là `projects/...`).
- `skill.json` talking-head-ae: `loi_vao` = skill `talking-head-v3` (kit có một lối vào duy nhất).
- Script v3 không chứa đường dẫn trỏ vào `.claude/skills/talking-head-v3/scripts`; `py_compile` cả 4 file qua. Không sửa đầu ra cứng trong script (chưa thêm `PROJECTS_ROOT`).

## Việc cho lead
- `CLAUDE.md` gốc dòng 36–41 (mục Talking head): có thể thêm dòng nhắc biến thể v3 (`skills/talking-head-ae/knowledge/bien-the-v3-duoc-si.md`); mục kobe chưa có trong CLAUDE.md gốc. Không đường dẫn nào bị vỡ.
- `docs/KE-HOACH-HE-THONG-HOA.md:111` (kobe) có thể đánh dấu xong.

## Chưa kiểm
- Chưa chạy thử script v3 (chỉ py_compile); chưa kiểm AE bridge.

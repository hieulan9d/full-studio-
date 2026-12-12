# Team GĐ2 hệ thống hóa: chuẩn hóa các kit trong `skills/`

Repo: `E:\antigravyti\full studio`. Kế hoạch tổng: `docs/KE-HOACH-HE-THONG-HOA.md` (mục 2.1 và GĐ2).
Lead đã làm xong: `phong-cach/` → `skills/` và đổi tên kit (`talking-head` → `talking-head-ae`, `kobe-ai-motion-talking-head` → `kobe-motion`,
`ugc-ai-thoi-trang` → `ugc-thoi-trang`, `viet-han` → `viet-han-ban-hang`, `PHAN-TICH-VIDEO-MAU` → `phan-tich-video-mau`), đã thay mọi đường dẫn `phong-cach/...` trong repo.
`skills/_shared/` giữ nguyên chỗ (GĐ3 mới chuyển).

## Mục tiêu
Mỗi thể loại video có **một nguồn kiến thức duy nhất** ở `skills/<tên>/` theo cùng một khuôn. `.claude/skills/<tên>/SKILL.md` chỉ còn là **lối vào mỏng**.

## Khuôn một kit `skills/<tên>/`
```
skill.json        (bắt buộc) xem mẫu dưới
PHONG-CACH.md     (bắt buộc) tóm tắt phong cách, đọc đầu tiên
AGENTS.md         (bắt buộc) quy trình làm video từng bước, luật dựng, việc phải hỏi người dùng
CHANGELOG.md      (bắt buộc) lịch sử; thêm dòng "2026-12-12: chuẩn hóa theo khuôn skills/ (GĐ2)"
memory/           (bắt buộc) README.md, y-nguoi-dung.md, loi-da-gap.md, cach-lam-tot.md, nhat-ky-video.md
knowledge/        kiến thức chi tiết, số đo, phân tích mẫu (gộp ref-notes.md, phan-tich/, file md lẻ vào đây)
tools/            script riêng (scripts/ cũ đổi thành tools/ nếu không vỡ đường dẫn; vỡ thì giữ và ghi lý do)
templates/        mẫu riêng (kịch bản mẫu, build.jsx mẫu…); thư mục `mau/` cũ của kit → `templates/`
```
- `CLAUDE.md`, `README.md` của kit: gộp nội dung vào `AGENTS.md` (quy trình) hoặc `PHONG-CACH.md` (tổng quan) rồi xóa bằng `git rm`. Không để mất thông tin.
- `memory/` mới: sao khuôn từ `skills/tu-van-hiem-muon/memory/README.md` (chỉ khung, file rỗng có tiêu đề + một dòng hướng dẫn). Không bịa nội dung.
- Không sửa nội dung lịch sử trong `memory/nhat-ky-video.md`, `memory/*.md` (đường dẫn cũ trong nhật ký là lịch sử, để nguyên).

### `skill.json` mẫu
```json
{
  "name": "tu-van-hiem-muon",
  "ten": "Tư vấn hiếm muộn",
  "phien_ban": "1.0.0",
  "mo_ta": "Một câu: video gì, cho ai.",
  "nhan": ["talking-head", "y-te"],
  "trang_thai": "da-chay-that | dung-thu | chua-dung",
  "cong_cu": ["ffmpeg", "flow", "after-effects", "tool-edit", "voice-studio", "muse", "gemini", "capcut", "hyperframes"],
  "assets_chung": ["sfx", "ae-lib", "standards"],
  "loi_vao": ".claude/skills/<tên-skill>/SKILL.md",
  "dau_ra": "Full Studio: projects/<khách>/<ngày>_<slug>/ ; chạy độc lập: output/<slug>/ cạnh skill",
  "cap_nhat": "2026-12-12"
}
```
`nhan` chọn trong: `talking-head`, `y-te`, `quang-cao`, `ban-hang`, `motion-graphics`, `san-pham`, `thoi-trang`, `tai-lieu`, `phim`, `ugc`, `tao-skill`. `assets_chung`: `sfx` = `skills/_shared/audio/sfx`, `ae-lib` = `skills/_shared/ae-lib`, `standards` = `skills/_shared/standards` (ghi đúng thứ kit dùng thật). `loi_vao` để `null` nếu kit không có skill lối vào.

### Lối vào mỏng `.claude/skills/<tên-skill>/SKILL.md`
Giữ **nguyên** frontmatter `name` và `description` (để không đổi cách kích hoạt). Thân chỉ còn khoảng 5–10 dòng:
```
# <Tên>
Toàn bộ kiến thức nằm ở `skills/<tên>/` (thư mục gốc Full Studio). Đọc theo thứ tự:
1. `skills/<tên>/PHONG-CACH.md`  2. `skills/<tên>/memory/` (README rồi các file)  3. `skills/<tên>/AGENTS.md`
Script: `skills/<tên>/tools/`. Thư mục dự án: `projects/<khách>/<ngày>_<slug>/` (xem `projects/README.md`).
```
Mọi luật, quy trình, references/, scripts/, templates/ đang nằm trong `.claude/skills/<tên-skill>/` → **chuyển** vào `skills/<tên>/` (`git mv`; luật trùng thì gộp, lệch nhau thì theo bản ở skill vì người dùng chốt sau, ghi lại vào CHANGELOG). Sau đó trong `.claude/skills/<tên-skill>/` chỉ còn `SKILL.md`.

### Đầu ra video
Chỗ nào tài liệu kit ghi đầu ra `output/<slug>/`: đổi thành "`projects/<khách>/<ngày>_<slug>/` (trong Full Studio; chạy độc lập ngoài Full Studio thì `output/<slug>/` cạnh skill)". Script có đường dẫn đầu ra cứng: thêm đọc biến môi trường `PROJECTS_ROOT` nếu sửa nhỏ được, không thì ghi vào báo cáo.

## Phân công (file được sửa không trùng nhau)

| Worker | Phòng | Kit trong `skills/` | `.claude/skills/` được sửa |
|---|---|---|---|
| `talking-head` | Phòng Talking head | `talking-head-ae`, `kobe-motion` | `talking-head-v3` (**gộp** vào `talking-head-ae` làm biến thể: người dùng đã chốt), `kobe-motion-talking-head` |
| `y-te` | Phòng Y tế | `tu-van-hiem-muon`, `hang-thu-pharma`, `dinh-duong-chi-hau` | `video-tu-van-hiem-muon` (có `scripts/` Python: sửa `ROOT`/`KIT`/`ICON_DIR` cho đúng chỗ mới, `python -X utf8 -m py_compile` + chạy thử `--help` hoặc import), `video-hang-thu-pharma` |
| `quang-cao` | Phòng Quảng cáo | `saas-animation`, `ugc-thoi-trang`, `viet-han-ban-hang`, kit mới `tvc-san-pham` | `viet-han-video-ban-hang`, `tvc-qc-san-pham` (thân → `skills/tvc-san-pham/`) |
| `phim-tai-lieu` | Phòng Phim & Tài liệu | kit mới `quan-su-jp`, kit mới `phim-ai-flow-prompt`, `phan-tich-video-mau` | `tao-video-quan-su-jp` (thân, `references/`, `mau-video-01/` → `skills/quan-su-jp/`), `phim-ai-flow-prompt` |

Riêng `talking-head`: skill `talking-head-v3` thành biến thể trong `skills/talking-head-ae/` (ví dụ `knowledge/bien-the-v3-duoc-si.md` + `tools/v3/`), giữ lối vào `.claude/skills/talking-head-v3/SKILL.md` mỏng trỏ tới biến thể đó (không xóa lối vào, để người dùng gọi tên cũ vẫn chạy). Thêm vào `PHONG-CACH.md` của kit một bảng các biến thể.
Riêng `quang-cao`: `saas-animation/projects/orbiq/` là ví dụ mẫu của kit → đổi thành `examples/orbiq/` chỉ khi không vỡ đường dẫn trong `build.jsx`; `KIT` cứng `D:/dự án antigravity/...` trong `build.jsx` để nguyên, ghi vào báo cáo. `tools/sync-studio.sh` (đồng bộ từ repo kit gốc) để nguyên.

## Cấm
- Không sửa file ngoài phần được giao. **Không sửa**: `CLAUDE.md` gốc, `README.md` gốc, `docs/`, `.claude/agents/`, `mau/`, `tool-edit/`, `edit/`, `skills/_shared/`, `skills/HUONG-DAN-KET-HOP.md`, kit của worker khác. Cần đổi các file đó (vì đổi tên file trong kit) → ghi vào mục "Việc cho lead" trong báo cáo.
- Không commit, không push, không tự gọi subagent. Không xóa thông tin: chỉ `git mv`, gộp, rồi `git rm` file đã gộp hết.
- Dùng `git mv` để giữ lịch sử.

## Tiêu chí đạt (mỗi kit)
1. Có đủ `skill.json` (parse được JSON), `PHONG-CACH.md`, `AGENTS.md`, `CHANGELOG.md`, `memory/` 5 file.
2. Không còn `CLAUDE.md`, `README.md`, `ref-notes.md`, `phan-tich/`, `mau/` lẻ ở gốc kit (đã gộp/đổi chỗ).
3. Lối vào `.claude/skills/...` chỉ còn `SKILL.md` mỏng, frontmatter giữ nguyên.
4. `git grep` các đường dẫn file đã đổi tên trong kit của mình không còn trỏ chỗ cũ (trong phạm vi được sửa).
5. Script Python sửa đường dẫn: `py_compile` qua.

## Báo cáo
`docs/team-he-thong-hoa-gd2/ket-qua-<tên>.md`: bảng file đã chuyển/gộp/xóa; quyết định gộp luật lệch nhau; "Việc cho lead" (đường dẫn ở file ngoài phạm vi cần sửa, kèm file:dòng); điều chưa kiểm được.

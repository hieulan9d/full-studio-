# projects/: dự án video

Mỗi video là một thư mục `projects/<khách-hoặc-kênh>/<YYYY-MM-DD>_<slug>/`. Ngày là ngày bắt đầu làm, slug viết thường, gạch ngang, không dấu.

```
<khách>/
├── brand/                 (tùy chọn) thông tin thương hiệu, logo dùng chung cho khách
├── _kich-ban/             (tùy chọn) kịch bản soạn sẵn chưa sản xuất
└── 2026-12-12_<slug>/
    ├── job.json           trạng thái video (mẫu: templates/job.json)
    ├── log.md             nhật ký
    ├── script/            brief, kịch bản, kich-ban-duyet.md, storyboard
    ├── source/            nguyên liệu: images/, videos/, voice/, music/   (không lưu git)
    ├── apps/edit/              file dựng: .aep, draft CapCut, project Tool Edit…
    ├── qc/                report.md (kết quả checklist QC)
    └── final/             thành phẩm                                       (không lưu git)
```
Thư mục con nào cần mới tạo. Git chỉ giữ file nhỏ; xem `.gitignore`.

## Dự án dựng bằng `vf` (apps/edit/)
Dự án `vf` để `project.json` ngay ở thư mục video (vì `src` trong đó là đường dẫn tương đối tới `media/`, `voice/`). Chạy lệnh từ `apps/edit/`:
```
python -X utf8 -m vf check ../projects/<khách>/<ngày>_<slug>/project.json
```
App `vf` (`python apps/edit/app/server.py`, cổng 5180) tự liệt kê mọi `project.json` trong thư mục này. Đặt chỗ khác bằng biến môi trường `VF_PROJECTS`.

## Hiện có
| Khách / kênh | Nội dung |
|---|---|
| `dao-ly/` | Series Đạo lý: tập 1–10 (`<ngày>_tapNN`), kịch bản soạn sẵn tập 9–27 ở `_kich-ban/` (tạo tập mới: `python -X utf8 apps/edit/canvas-tools/new_ep.py N`) |
| `hang-thu-pharma/` | Video USP Dạ Dày Hằng Thu |
| `feel-chicken/` | Anh Khang 3 chương trình |
| `winhair/` | Trải nghiệm WinHair; `1117-v2` (script sửa draft CapCut) |

Nguyên liệu (`media/`, `voice/*.wav`) của các dự án cũ không có trong git, nằm ở máy làm ban đầu.

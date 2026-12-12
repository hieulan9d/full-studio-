# assets/: tài nguyên dùng chung giữa các skill

| Thư mục | Nội dung | Skill dùng (khai trong `skill.json` → `assets_chung`) |
|---|---|---|
| `sfx/` | 27 SFX tự tổng hợp (pop, tick, whoosh, riser…), tạo lại bằng `skills/saas-animation/tools/sfx_gen.py` | `sfx` |
| `ae-lib/saas-lib.jsx` | Thư viện ExtendScript After Effects; `skills/<kit>/lib/saas-lib.jsx` là shim nạp file này | `ae-lib` |
| `standards/motion-physics-sfx.md` | Chuẩn vật lý chuyển động lớp phủ và Micro-SFX | `standards` |
| `music/` | Chỗ đặt nhạc nền dùng chung (không lưu git, xem `music/README.md`) | — |

Skill trỏ tới đây bằng đường dẫn tương đối `../../assets/...` (tính từ `skills/<tên>/`). Mang một skill sang máy khác: `python -X utf8 tools/dong-goi-skill.py <tên>` chép skill kèm đúng phần `assets/` nó khai, giữ nguyên bố cục `skills/<tên>/` + `assets/` nên đường dẫn tương đối vẫn chạy.
Tài nguyên chỉ một skill dùng thì để trong skill đó (ví dụ `skills/tu-van-hiem-muon/assets/`), không đưa vào đây.

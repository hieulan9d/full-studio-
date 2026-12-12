# Kết quả worker `quang-cao` (GĐ2)

Trạng thái: **xong 4 kit**. Chưa commit. Cả 4 `skill.json` parse được; mỗi kit có `PHONG-CACH.md`, `AGENTS.md`, `CHANGELOG.md`, `memory/` 5 file. Không có script Python nào bị sửa đường dẫn (không cần `py_compile`).

## 1. `skills/saas-animation/`
| Việc | Chi tiết |
|---|---|
| `CLAUDE.md` -> `AGENTS.md` (git mv) | Thêm đầu mục "đọc PHONG-CACH + memory", đầu ra theo quy ước `projects/<khách>/<ngày>_<slug>/` (độc lập: `output/<slug>/`), `projects/<slug>/` đổi thành `<thư-mục-dự-án>`, bước 11 tự học ghi thêm vào `memory/` |
| `README.md` | Gộp vào `PHONG-CACH.md` (mục "Tổng quan kit": nguồn gốc, cần có trên máy, cấu trúc mới, giới hạn), rồi `git rm` |
| `brief-template.md` | -> `templates/brief-template.md` |
| `projects/orbiq/`, `projects/_example-neuraflow/` | -> `examples/orbiq/`, `examples/_example-neuraflow/` (build.jsx không vỡ: mọi đường dẫn trong đó theo biến `KIT`, chỉ sửa dòng comment cách chạy) |
| `mau-tham-chieu/` | -> `examples/mau-tham-chieu/` (video mp4 + contact sheet; không file nào trỏ tới) |
| `lib/`, `audio/`, `tools/`, `knowledge/` | Giữ nguyên. `audio/` rỗng trong repo (nhạc Mixkit không có). Sửa chỉ các tham chiếu chữ trong `knowledge/05`, `knowledge/10`, `templates/brief-template.md` |
| Thêm | `skill.json` (loi_vao null: không có skill lối vào), `memory/` (5 file; nhật ký ghi Orbiq v1-v3 đã có thật), mục CHANGELOG 1.3.1 |

## 2. `skills/ugc-thoi-trang/`
- `ref-notes.md` -> `knowledge/ref-notes.md`.
- Mục 6 và 6b của `PHONG-CACH.md` (quy trình subagent + bài học chạy thử) chuyển sang `AGENTS.md` (thêm mục "việc phải hỏi": token canvas, duyệt lời). `PHONG-CACH.md` để con trỏ. `talking-head` -> `talking-head-ae` trong AGENTS.
- Thêm `skill.json` (dung-thu), `CHANGELOG.md`, `memory/` (nhật ký ghi lần chạy 2026-11-15 từ mục 6b).

## 3. `skills/viet-han-ban-hang/`
- `.claude/skills/viet-han-video-ban-hang/SKILL.md`: `git mv` thân -> `AGENTS.md` (bỏ frontmatter, thêm đầu mục). Lối vào còn frontmatter nguyên vẹn + 4 dòng trỏ.
- `ANIMATION-CHU-VA-SFX.md`, `HOC-TU-CAPCUT.md`, `PHAN-TICH-CAPCUT-V9.md`, `SLIDE-CAROUSEL-8-3.md`, `phan-tich/` -> `knowledge/`.
- `capcut-animations.json`, `capcut-mask-rect.json` -> `templates/`. Không script nào trỏ tới (git grep chỉ thấy 3 file md trong kit; đã sửa sang `templates/` và `../templates/`).
- **Luật lệch nhau** giữa `PHONG-CACH.md` (9 video) và luật skill (17 video): theo skill: độ to **-11,0 LUFS** (PHONG-CACH cũ ghi -12), thời lượng **32-80 s** (cũ 45-90 s). Ghi ở đầu `AGENTS.md`, mục độ to trong `PHONG-CACH.md`, và `CHANGELOG.md`. Các luật khác không mâu thuẫn trực tiếp (PHONG-CACH vẫn giữ làm số đo/khung thương hiệu).
- `talking-head` -> `talking-head-ae` trong các câu tham chiếu. Thêm `skill.json` (chua-dung, loi_vao có), `CHANGELOG.md`, `memory/`.

## 4. `skills/tvc-san-pham/` (mới)
- `.claude/skills/tvc-qc-san-pham/SKILL.md` thân -> `AGENTS.md` (git mv; sửa link `references/` -> `knowledge/`, link tới skill hyperframes thành đường dẫn tương đối mới). `references/comfort-bling-benchmark.md` -> `knowledge/`; `templates/` chuyển nguyên.
- Viết mới `PHONG-CACH.md` (tóm tắt ngắn từ mô tả + đề mục của AGENTS, không bịa số liệu), `skill.json`, `CHANGELOG.md`, `memory/`.
- Lối vào `.claude/skills/tvc-qc-san-pham/SKILL.md`: frontmatter giữ nguyên, thân mỏng. Thư mục `references/` rỗng đã xóa. Lưu ý: SKILL.md này trước đó đã có thay đổi chưa commit của lead (`M`); nội dung gốc đó đã được chuyển nguyên vào AGENTS.md.

## Việc cho lead (file ngoài phạm vi)
- `CLAUDE.md` gốc dòng 34: `skills/saas-animation/CLAUDE.md` (quy trình 11 bước) -> `skills/saas-animation/AGENTS.md`; dòng 38 `projects/orbiq/build.jsx` -> `examples/orbiq/build.jsx`.
- `docs/HUONG-DAN-AI.md` dòng 131: `CLAUDE.md` (quy trình 11 bước) -> `AGENTS.md`.
- `skills/HUONG-DAN-KET-HOP.md` dòng 56 (`saas-animation/brief-template.md` -> `saas-animation/templates/brief-template.md`) và dòng 59 (`saas-animation/CLAUDE.md` -> `AGENTS.md`).
- `skills/phan-tich-video-mau/AGENTS.md` dòng 258 (worker `phim-tai-lieu`): `saas-animation/projects/orbiq/` -> `saas-animation/examples/orbiq/`.
- Các mục lead dùng để cập nhật CLAUDE.md gốc: thêm kit `tvc-san-pham` (hiện chưa có đoạn nào trong CLAUDE.md gốc) và đổi đường dẫn viet-han nếu cần; `ugc-thoi-trang/ref-notes.md` nay ở `knowledge/ref-notes.md` (không thấy chỗ ngoài kit nhắc tới).
- `tool-edit/HUONG-DAN-SU-DUNG-AI.md`, `tool-edit/KIEM-KE-HIEU-UNG.md` trỏ `skills/saas-animation/audio`: giữ nguyên chỗ nên không vỡ.

## Điều chưa kiểm được / ghi chú
- `examples/orbiq/build.jsx` biến `KIT` vẫn cứng `D:/dự án antigravity/full studio/skills/saas-animation` (để nguyên theo yêu cầu): trên máy này phải sửa trước khi chạy.
- `tools/sync-studio.sh` (để nguyên) dùng glob `projects/*/build.jsx` để sửa `KIT`: sau khi `orbiq` chuyển sang `examples/`, bước sed đó không còn áp dụng; và cờ nguồn kit gốc ở `D:\dự án antigravity\agent tạo video\saas-ae-kit` vẫn có `CLAUDE.md`/`README.md`, đồng bộ sẽ chép lại 2 file này vào đây. Cần quyết định đổi sync hay bỏ.
- Chưa chạy lại bất kỳ video nào; `memory/` mới chỉ là khung, không bịa nội dung.

# Kết quả verifier (GĐ2)

Phạm vi: thay đổi chưa commit (`git status`, `git diff -M HEAD`, file chưa theo dõi trong `skills/`, `.claude/skills/`). Chỉ đọc, không sửa file nào ngoài báo cáo này.
Cách kiểm: so thân `SKILL.md` cũ (`git show HEAD:`) với file mới trong kit bằng `diff`; đọc tay 3 file bị xóa so với file gộp; script Python kiểm 12 kit (file bắt buộc, `skill.json`, `loi_vao`, file cấm ở gốc); so khối frontmatter đầy đủ (kể cả `description` nhiều dòng); quét tham chiếu trong tài liệu; `git grep` tên cũ; `py_compile`, `node --check`, in đường dẫn tính từ `__file__`/`resolve`.

## Lỗi phải sửa (7)

1. **`CLAUDE.md:38`**: ghi "bẫy Flow ở mục 6b `PHONG-CACH.md`", nhưng mục 6b đã chuyển sang `skills/ugc-thoi-trang/AGENTS.md` (`PHONG-CACH.md` chỉ còn một dòng trỏ). Sửa thành `(bẫy Flow ở mục 6b \`AGENTS.md\`)`.
2. **`.claude/agents/content.md:35`**: cũng trỏ `skills/ugc-thoi-trang/PHONG-CACH.md` mục 6b. Đổi thành `skills/ugc-thoi-trang/AGENTS.md` mục 6b. Cùng loại nhưng nhẹ hơn: `skills/tu-van-hiem-muon/knowledge/NGUOI-DAN.md:11` (`ugc-thoi-trang/PHONG-CACH.md` mục 6b → `ugc-thoi-trang/AGENTS.md`).
3. **`skills/HUONG-DAN-KET-HOP.md:47`**: "đọc `skills/saas-animation/` (PHONG-CACH.md, **CLAUDE.md**, knowledge 01/02/03/07/10)". `CLAUDE.md` của kit không còn. Đổi thành `AGENTS.md`.
4. **`docs/giao-tiep-project-page.md`** (giao thức với dự án quản lý page, tên kit phải thống nhất):
   - dòng 80: `Loại video (kit): talking-head | ugc-ai-thoi-trang | viet-han | saas | giai-thich-vf`. Bảng ở dòng 52 đã đổi thành `ugc-thoi-trang`, nên hai chỗ lệch nhau. Chọn một bộ tên (đề xuất: giữ tên *loại* `talking-head`, `ugc-thoi-trang`, `viet-han`, `saas`, `giai-thich-vf` và sửa dòng 80 cho khớp bảng), báo dự án page nếu đổi.
   - dòng 134: "(Các kit `ugc-ai-thoi-trang`, `viet-han`, v.v.)" → `ugc-thoi-trang` → `skills/ugc-thoi-trang`, `viet-han` → `skills/viet-han-ban-hang`.
   - dòng 176: "`skills/<kit>/AGENTS.md` hoặc `CLAUDE.md`": bỏ "hoặc `CLAUDE.md`" (kit không còn CLAUDE.md).
5. **`docs/HUONG-DAN-AI.md:147`** (mục 4.2 memory): danh sách kit có `memory/` dùng tên cũ (`talking-head`, `ugc-ai-thoi-trang`, `viet-han`) và thiếu 5 kit (`kobe-motion`, `tvc-san-pham`, `quan-su-jp`, `phim-ai-flow-prompt`, `phan-tich-video-mau`). Sửa thành "mọi skill trong `skills/` (xem `skills/INDEX.md`)". Cùng file, dòng 36 và 139 còn ghi `talking-head`: đổi thành `talking-head-ae`.
6. **`skill.json` khai `assets_chung` sai thực tế** (kế hoạch: "ghi đúng thứ kit dùng thật"):
   - `skills/dinh-duong-chi-hau/skill.json`: khai `["sfx"]`, nhưng `PHONG-CACH.md:17` ghi "không nhạc, không SFX" và `tools/dung.py` không đọc kho SFX. Sửa thành `[]`.
   - `skills/viet-han-ban-hang/skill.json`: khai `[]`, nhưng `knowledge/ANIMATION-CHU-VA-SFX.md:31` bắt dùng `skills/_shared/audio/sfx/` (và `PHONG-CACH.md:108` có `mix_sfx.py` trộn SFX từ kho này). Sửa thành `["sfx"]`.
   - `skills/tvc-san-pham/skill.json`: khai `[]`, nhưng `AGENTS.md:147` bắt theo `skills/_shared/standards/motion-physics-sfx.md`. Sửa thành `["standards"]`.
7. **`skills/_shared/standards/motion-physics-sfx.md:3`**: còn tên kit cũ `kobe-ai-motion-talking-head`. Đổi thành `kobe-motion`. Lead đã sửa file này (R098) nhưng sót chỗ này.

## Nên sửa

- **Mẫu `kich_ban.py` của loạt hiếm muộn không còn chỗ nào trỏ tới được.** `skills/tu-van-hiem-muon/AGENTS.md:20` ghi "Mẫu đầy đủ cũ: loạt `hiem-muon-lo`" mà không có đường dẫn. Bản cũ trỏ `output/hiem-muon-lo/kich_ban.py`, nhưng máy này không còn file `kich_ban.py` nào (`output/` đã bỏ, `projects/` không có loạt hiếm muộn). Nên chép một `kich_ban.py` mẫu (có `DO_HOA` của video 08) vào `skills/tu-van-hiem-muon/templates/`, hoặc ghi rõ "mẫu ngoài git, hỏi người dùng". Đây là thông tin có ích duy nhất bị rơi mà tôi tìm thấy (con trỏ đã hỏng từ trước GĐ2).
- `docs/giao-tiep-project-page.md`, `docs/HUONG-DAN-AI.md` mục 4 chỉ có hàng SaaS, talking head, HTPM, quân sự. Các skill khác chỉ có trong bảng mục 2. Có thể thêm một dòng "các skill khác: `skills/INDEX.md`".
- Tên kit cũ `talking-head` trong câu chữ: `skills/HUONG-DAN-KET-HOP.md:21, 43, 88, 111, 112`, `tool-edit/HUONG-DAN-AI.md:103`. Hai dòng 111–112 cũng đã lỗi thời (đã làm Bojomi tiếng Việt). `docs/HUONG-DAN-AI.md` mục 10 ("Talking head mới kiểm chứng với tiếng Anh") cũng lỗi thời.
- `PHAN-TICH-VIDEO-MAU/...` còn ở `skills/talking-head-ae/knowledge/11-vi-du-hook-mo-dau-viet.md:3-4` và `skills/ugc-thoi-trang/knowledge/ref-notes.md:4`. Đó là mẫu ngoài git, nhưng nên đổi thành `phan-tich-video-mau/...` cho thống nhất.
- `skills/saas-animation/AGENTS.md:56`: đường dẫn `D:\dự án antigravity\full studio\...` có ký tự điều khiển form-feed (`^L`) thay cho `\f` (lỗi có từ HEAD). Gõ lại thành `D:\dự án antigravity\full studio\skills\saas-animation`.
- `skills/saas-animation/tools/sync-studio.sh`: vẫn sed `projects/*/build.jsx` (nay là `examples/`) và chép nguyên kit gốc. Nếu chạy từ kit gốc (`D:\...\saas-ae-kit`, máy này không có) sẽ chép lại `CLAUDE.md`, `README.md`, `brief-template.md`, `projects/` vào `skills/saas-animation/`. Nên thêm loại trừ, hoặc ghi chú trong `AGENTS.md` bước 11. Worker đã báo.
- Script mẫu v3 (`skills/talking-head-ae/tools/v3/*.py`) cứng `d:\AI\full studio\output\...`, `E:\LUU-VIDEO`, `E:\XUAT-VIDEO`, `d:\antigraviti\...`. Chưa có `PROJECTS_ROOT`. Đây là template phải sửa trước khi chạy; worker đã báo. Tương tự, `skills/tu-van-hiem-muon/tools/flow-tai.js:3`, `flowgen.js:5` cứng `E:/antigravyti/full studio/canvas/desktop` (đúng máy này, nhưng có thể tính từ `__dirname`).
- Tham chiếu tới file không có trong repo (có từ trước GĐ2, nhắc để biết): `safe_zone_9x16.py` (`tvc-san-pham/AGENTS.md:47`, `viet-han-ban-hang/AGENTS.md:51`, `talking-head-ae/knowledge/bien-the-v3-duoc-si.md:80`), `cutout_product_png.py` (bien-the-v3:61), `brand_kits/`, `fonts_tvc_vi/gradient-text-presets.css` (`kobe-motion/AGENTS.md:38`), `examples/bojomi/` (`talking-head-ae/PHONG-CACH.md:11,51,70`, `AGENTS.md:27`), `build_base2.py`, `overlay2.py`… ở `output/viet-han-kham-mien-phi/` (`viet-han-ban-hang/PHONG-CACH.md:108-109`), `tvc-san-pham/AGENTS.md:136-143` (cây `compositions/act*.html`, chỉ là cấu trúc đề xuất).
- `CLAUDE.md` gốc đã bỏ câu "Tài nguyên Foodtage (assets, media) không có trong repo công khai". Ý này vẫn còn một phần ở `docs/HUONG-DAN-AI.md` mục 9, nhưng nên giữ một dòng ở `talking-head-ae/AGENTS.md`.
- `skills/tu-van-hiem-muon/memory/y-nguoi-dung.md` bị thay đường dẫn `phong-cach/` → `skills/` (thay hàng loạt), trái với quy ước "không sửa memory". Vô hại, có thể để nguyên.
- `tool-edit/scripts/e2e-audio.mjs:251`: `resolve('..','..','skills',...)` tính từ cwd `tool-edit` ra `E:\antigravyti\skills\...` (sai một cấp, có từ HEAD). Lệnh có `existsSync` nên chỉ bỏ qua, không lỗi.

## Đạt

- **12/12 kit** (`dinh-duong-chi-hau`, `hang-thu-pharma`, `kobe-motion`, `phan-tich-video-mau`, `phim-ai-flow-prompt`, `quan-su-jp`, `saas-animation`, `talking-head-ae`, `tu-van-hiem-muon`, `tvc-san-pham`, `ugc-thoi-trang`, `viet-han-ban-hang`):
  - Có đủ `skill.json` (parse được, đủ 11 khóa, `name` đúng tên thư mục), `PHONG-CACH.md`, `AGENTS.md`, `CHANGELOG.md` (có dòng 2026-12-12) và `memory/` 5 file.
  - Không còn `CLAUDE.md`, `README.md`, `ref-notes.md`, `phan-tich/`, `mau/` ở gốc kit. `talking-head-ae/CON-THIEU.md` giữ có lý do.
  - `loi_vao` đều trỏ file có thật hoặc là `null`. `assets_chung` đúng ở 9 kit; 3 kit sai, ghi ở mục lỗi 6.
- **8 lối vào** `.claude/skills/{talking-head-v3, kobe-motion-talking-head, video-tu-van-hiem-muon, video-hang-thu-pharma, viet-han-video-ban-hang, tvc-qc-san-pham, tao-video-quan-su-jp, phim-ai-flow-prompt}`: chỉ còn `SKILL.md`. **Khối frontmatter giống hệt HEAD** (so cả khối, kể cả `description` nhiều dòng). Thân 9–17 dòng, trỏ đúng file có thật.
- **Không mất thông tin luật / số đo / quy trình** (so bằng `diff` từng dòng):
  - Thân cũ của `viet-han-video-ban-hang`, `tvc-qc-san-pham`, `talking-head-v3` (→ `knowledge/bien-the-v3-duoc-si.md`), `kobe-motion-talking-head`, `tao-video-quan-su-jp`, `phim-ai-flow-prompt`: các dòng khác bản cũ chỉ là đổi đường dẫn (`references/`→`knowledge/`, `scripts/`→`tools/v3/`, `mau-video-01/`→`templates/`) hoặc tiêu đề.
  - `video-tu-van-hiem-muon` (người dùng đã chốt, ai làm gì, 8 bước, số đo dựng y=1345/1400, −14,4 LUFS…) nằm đủ trong `tu-van-hiem-muon/AGENTS.md`.
  - "Ba điều không được bỏ" của `video-hang-thu-pharma` nằm ở `hang-thu-pharma/AGENTS.md:60-63`.
- **3 file bị xóa** đã gộp đủ:
  - `saas-animation/README.md` → `PHONG-CACH.md` (nguồn gốc, cách dùng, cần có trên máy, cấu trúc, giới hạn).
  - `talking-head/CLAUDE.md` (chỉ `@AGENTS.md`).
  - `talking-head/README.md` → `talking-head-ae/AGENTS.md` (môi trường, cấu trúc, bắt đầu video, trạng thái kiểm chứng).
- **Mục 6/6b** của `ugc-thoi-trang` đã chuyển nguyên vào `AGENTS.md`. Luật lệch của viet-han (−11 LUFS, 32–80 s) đã ghi ở cả `PHONG-CACH.md` lẫn `AGENTS.md`.
- **Code:**
  - `py_compile` qua 10 file: 3 file tu-van, 4 file v3, 2 file `dung.py`, `refkit.py`.
  - `node --check` qua 38 file `tool-edit/scripts/*.mjs` và 2 file `.js` của tu-van.
  - `hiem_muon.py` (import thật): `KIT`, `ROOT`, `SFXDIR` (`skills/_shared/audio/sfx`), `assets/sfx/ting.wav`, `assets/icon` và `tools/flow-tai.js` đều tồn tại.
  - `hang-thu-pharma/tools/dung.py` có `SFX_DIR` → `skills/_shared/audio/sfx` (tồn tại).
  - `tool-edit`: `KIT` trong `build-foodtage.mjs` → `skills/talking-head-ae/examples/foodtage` (tồn tại). `main.ts:1308` `defaults` → `skills/saas-animation/audio` (tồn tại khi chạy dev). File media không có trong git, đúng như dự kiến.
- **Tên cũ trong code:** `git grep` "phong-cach" toàn repo (trừ memory/CHANGELOG/docs team) không còn đường dẫn nào. Các tên đường dẫn cũ (`projects/orbiq`, `video-tu-van-hiem-muon/scripts`, `mau-video-01`, `saas-animation/CLAUDE`…) cũng sạch.
- **`skills/INDEX.md`:** 12 dòng, khớp `skill.json` (nhãn, trạng thái, lối vào hoặc "không"). **`CLAUDE.md` gốc:** bảng chọn skill có đủ 11 skill dựng video + `edit/`, `phan-tich-video-mau` có mục riêng, mọi đường dẫn thư mục đều có thật. `mau/job.json` hợp lệ, trỏ `skills/INDEX.md`.

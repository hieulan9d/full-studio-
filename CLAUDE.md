# Full studio

**Việc đầu tiên, với mọi yêu cầu: đọc `docs/HUONG-DAN-AI.md`** (mục tiêu dự án, luồng subagent, chọn kit, dịch vụ và cổng, việc phải hỏi người dùng). Sau đó mới đọc kit theo loại video bên dưới. Tham khảo thêm: `docs/HE-THONG-TONG-HOP.md` (chi tiết kỹ thuật), `docs/CAI-DAT.md` (cài đặt, bảng lỗi), `docs/giao-tiep-project-page.md` (bàn giao từ dự án quản lý page).

## Memory của từng phong cách (đọc trước, ghi sau)
Mỗi phong cách có folder `memory/` (cạnh `PHONG-CACH.md`/`AGENTS.md`): `README.md`, `y-nguoi-dung.md`, `loi-da-gap.md`, `cach-lam-tot.md`, `nhat-ky-video.md`.
**Đọc `memory/README.md` rồi các file trong đó TRƯỚC khi làm video thuộc phong cách đó; ghi lại bài học SAU khi làm xong** (một dòng nhật ký, bẫy mới, lời khen/chê của người dùng). Phong cách mới tạo từ video mẫu cũng phải có `memory/` (sao từ một phong cách có sẵn).

## Tài nguyên dùng chung giữa các phong cách (`phong-cach/_shared/`)
- `phong-cach/_shared/audio/sfx/`: kho 27 SFX tự tổng hợp dùng chung cho các kit (`saas-animation`, `talking-head`, `hang-thu-pharma`, `tu-van-hiem-muon`, `viet-han`…).
- `phong-cach/_shared/standards/motion-physics-sfx.md`: chuẩn Vật lý chuyển động Lớp phủ & Nghệ thuật đi Micro-SFX (dùng chung cho các skill dựng video).
- `phong-cach/_shared/ae-lib/saas-lib.jsx`: thư viện ExtendScript AE dùng chung (`saas-animation/lib/saas-lib.jsx` và `talking-head/lib/saas-lib.jsx` là shim chuyển tiếp tới bản này).

## Nguồn tạo ảnh/video AI (người dùng chốt 2026-11-26)
- **Flow:** AI agent tạo **trực tiếp trên Brave**, mỗi profile là 1 tài khoản, bằng `node canvas/desktop/flow-cli.js` (`docs/HUONG-DAN-AI.md` mục 6.1b).
- **Gemini web (video, người dùng chốt 2026-11-27):** như Flow, AI agent tạo **trực tiếp trên Brave** bằng `node canvas/desktop/gemini-driver.js` (mục 6.1d), không qua canvas.
- **Muse (ảnh và video):** dùng **canvas** gọi API. AI agent không dùng canvas để tạo Flow hay Gemini.

## Làm một video (luồng điều phối bằng subagent)
Khi người dùng đưa chủ đề / brief và muốn ra video: theo **mục 2 của `docs/HUONG-DAN-AI.md`**. Gọi lần lượt subagent
`content` (viết kịch bản, **dừng chờ người dùng duyệt**), `tao-asset` (giọng + clip AI, chỉ sau khi duyệt), `edit` (dựng bằng kit
của thể loại, tự kiểm QC). Định nghĩa subagent: `.claude/agents/`; mẫu `job.json` và bản kịch bản duyệt: `mau/`.

## Tạo thể loại video MỚI từ video mẫu (việc riêng)
Chỉ khi người dùng muốn **thêm thể loại mới / học phong cách từ một video mẫu** (hoặc hỏi "video này làm thế nào"), **đọc
`phong-cach/PHAN-TICH-VIDEO-MAU/PHAN-TICH-VIDEO-MAU.md`**: chọn mức giống (1–4), chạy `refkit.py analyze`, xem 4 lượt, đo chi tiết,
viết `ref-notes.md`, rồi biến thành một kit mới trong `phong-cach/<tên>/`. Việc này **không** chạy trong mỗi lần làm video thường:
khi đã có kit thì chỉ đọc kit.

## Video dạng SaaS (sass)
Khi người dùng yêu cầu tạo hoặc edit video dạng SaaS (quảng cáo phần mềm, giao diện kính, nền tối, After Effects),
**phải đọc folder `phong-cach/saas-animation/` trước khi làm**:
1. `phong-cach/saas-animation/PHONG-CACH.md` (tóm tắt phong cách, kit 1.3.0)
2. `phong-cach/saas-animation/CLAUDE.md` (quy trình 11 bước: brief → 16:9 + 9:16 có nhạc/SFX → QC → tự học)
3. `phong-cach/saas-animation/knowledge/01, 02, 03, 07, 10` (07 bắt buộc: các bẫy đã gặp)
4. Khi cần: `knowledge/11` (9:16), `knowledge/12` + `audio/music/INDEX.md` (âm thanh, chọn nhạc)

Dùng `lib/`, `tools/`, `audio/` và mẫu `projects/orbiq/build.jsx` trong folder đó. Nhạc Mixkit không có trong repo công khai: xem `docs/HUONG-DAN-AI.md` mục 9.

## Video talking head dọc (người nói + đồ hoạ)
Khi người dùng yêu cầu tạo hoặc edit video talking head dọc 1080×1920 (TikTok/Reels/Shorts, clip người nói, phụ đề từng từ,
chữ sau lưng người, B-roll, After Effects), **phải đọc folder `phong-cach/talking-head/` trước khi làm**:
0. `phong-cach/talking-head/PHONG-CACH.md` (tóm tắt phong cách, 3 biến thể) rồi `memory/` (ý người dùng, lỗi đã gặp)
1. `phong-cach/talking-head/AGENTS.md` (hướng dẫn chính, quy trình tóm tắt, luật dựng)
2. `phong-cach/talking-head/CON-THIEU.md` (những gì chưa kiểm chứng: tiếng Việt, ngành y, v.v.)
3. `phong-cach/talking-head/knowledge/01, 02, 07` (07 bắt buộc: các bẫy đã gặp)
4. Khi cần: `knowledge/03` (thư viện hiệu ứng), `04` (chuẩn bị clip), `05` (âm thanh), `10` (font Việt, nội dung y tế)

Dùng `lib/` (`saas-lib.jsx` + `th-lib.jsx`), `tools/` và mẫu `examples/foodtage/build.jsx` trong folder đó. Đây là kit khác với SaaS:
đừng nhầm hai phong cách. Tài nguyên Foodtage (`assets`, `media`) không có trong repo công khai.
Làm hook: đọc thêm `knowledge/11` (ví dụ tiếng Việt) và `knowledge/12` (luật hook); `plan.md` phải có mục Hook.

## Video UGC AI một cú máy (thời trang/sản phẩm, thể loại thử)
Khi người dùng muốn video người mẫu AI nói + khoe sản phẩm, một cú máy, camera cố định, không chữ (clip Omni + giọng AI):
đọc `phong-cach/ugc-ai-thoi-trang/PHONG-CACH.md` rồi `ref-notes.md`. Kit rút từ **một** video mẫu, đã chạy thật 1 lần (bài học ở mục 6b của `PHONG-CACH.md`).

## Phân biệt hai hệ thống dựng: `edit/` và `tool-edit/`
- **`edit/` (pipeline ffmpeg / `vf`)**: dựng bằng lệnh `python -X utf8 -m vf`, file dự án JSON, app web xem trước (`localhost:5180`), xuất CapCut, làm series nhiều tập. Xem `edit/CLAUDE.md`.
- **`tool-edit/` (phần mềm dựng GPU mới)**: phần mềm dựng kiểu CapCut chạy bằng GPU, có MCP `tool-edit` cho AI. Bản chạy dự kiến ở `tool-edit/release/ToolEdit/ToolEdit.exe` (**cần build từ mã nguồn nếu máy chưa có**).
  - **Dùng Tool Edit để EDIT video** (người dùng bảo dựng/sửa video bằng Tool Edit): **đọc `tool-edit/HUONG-DAN-SU-DUNG-AI.md` trước** (chuẩn bị, AI tự áp dụng không cần duyệt, quy trình, danh sách tool, luật dựng, hạn chế).
  - **Sửa/xây thêm chức năng cho phần mềm**: đọc `tool-edit/HUONG-DAN-AI.md`, rồi `KE-HOACH.md`, `CHUC-NANG.md`, `NHAT-KY.md`.
  - **Làm xong chức năng nào phải cập nhật CẢ BA**: `CHUC-NANG.md`, `NHAT-KY.md` và `tool-edit/HUONG-DAN-SU-DUNG-AI.md` (mục tool/luật/hạn chế + dòng "Cập nhật gần nhất"). Đừng nhầm với việc dựng video bằng After Effects.

## Video bán hàng phòng khám Việt Hàn (KIH) / Thiện Trang
Khi người dùng muốn video bán hàng/ưu đãi gói khám cho Việt Hàn hoặc Thiện Trang (người dẫn thật + B-roll quay thật + chữ pill vàng,
khung xanh có tab logo và thanh hotline): đọc `phong-cach/viet-han/PHONG-CACH.md` (rút từ 9 video thật; số đo ở `phan-tich/`). Chưa dựng thử.

## Video tư vấn hiếm muộn (một người dẫn + nền đồ hoạ y khoa động)
Khi người dùng muốn reel dọc một người tư vấn nói suốt video, nền sau lưng đổi theo từng ý, thẻ hook trắng chữ đỏ, phụ đề
từ đang đọc màu xanh: **dùng skill `video-tu-van-hiem-muon`** (`.claude/skills/video-tu-van-hiem-muon/`), rồi đọc `phong-cach/tu-van-hiem-muon/` (`memory/`, `PHONG-CACH.md`, `ref-notes.md`). Rút từ 20 video mẫu, đã dựng 16 video (2026-11-26).

## Video Hằng Thu Pharma (HTPM) / An Vượng
Khi người dùng muốn dựng video giống loạt thành phẩm HTPM (hỏi đáp ngắn 12–15 s, hoặc giới thiệu sản phẩm 38–54 s):
đọc `phong-cach/hang-thu-pharma/` (`memory/`, `PHONG-CACH.md`, `AGENTS.md`). Rút từ 28 video ngày 26.11; công cụ `tools/dung.py` mới dựng thử.

## Video dinh dưỡng "chị Hậu" (AVPM Chi Hau)
Khi người dùng muốn reel dọc một người dẫn xưng "Hậu" giải đáp một câu hỏi về bữa ăn hoặc nhãn thực phẩm (đạm, canxi, collagen,
nghệ…), không bán hàng, không nhạc, không phụ đề: đọc `phong-cach/dinh-duong-chi-hau/` (`memory/`, `PHONG-CACH.md`, `AGENTS.md`,
`mau/kich-ban.md`). Rút từ **một** video mẫu và kịch bản 3–7 (2026-11-27), chưa làm tập mới. Khác kit Hằng Thu Pharma.

## Video quân sự tiếng Nhật (kênh YouTube JP, mô phỏng CD Media - Quân Sự)
Khi người dùng muốn video quân sự/tàu ngầm/vũ khí tiếng Nhật cho YouTube (giọng AI Voice Studio, ảnh + clip AI + tư liệu thật DVIDS + sơ đồ động, phụ đề tiếng Nhật, nhạc nền):
**dùng skill `tao-video-quan-su-jp`** (`.claude/skills/tao-video-quan-su-jp/`), đọc `references/van-phong-ja.md` trước khi viết kịch bản. Dự án nằm ở `E:\antigravyti\làm youtube\quân sự(JP)\`; đã làm video 01 (2026-12-09), nhạc nền mới chốt nguồn/phong cách, chưa dựng thử.

Trả lời bằng tiếng Việt.

## Chế độ team
CHE-DO-TEAM: BAT
Việc lớn chia được thành ≥2 phần độc lập → tự dùng skill `team` (không chờ người
dùng gõ /team). Việc nhỏ, câu hỏi → làm bình thường.

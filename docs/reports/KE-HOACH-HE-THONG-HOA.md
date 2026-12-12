# Kế hoạch hệ thống hóa thư mục Full Studio

Chốt ngày 2026-12-12. Trạng thái: **GĐ0–GĐ5 xong (2026-12-12)** (cập nhật cột "Trạng thái" ở mục 4 sau mỗi giai đoạn).

## 1. Quyết định đã chốt

| Câu hỏi | Chốt | Ghi chú |
|---|---|---|
| A. Đặt tên | Tiếng Anh, chữ thường, gạch ngang, **không số thứ tự** | `skills/`, không `03_VIDEO_SKILLS/`. Tài liệu và kiến thức vẫn viết tiếng Việt. |
| B. Phân loại skill | Ngang hàng trong `skills/` + danh mục `skills/INDEX.md` có nhãn | Một skill có thể mang nhiều nhãn (talking-head, y-te, quang-cao…). |
| C. Dự án video | `projects/<khách-hoặc-kênh>/<YYYY-MM-DD>_<slug>/` | Bỏ tầng tháng; 5 thư mục con, tạo khi cần. |
| D. Phạm vi | Giai đoạn 0–4 bắt buộc; giai đoạn 5 (chuyển phần mềm vào `apps/`) tùy chọn, làm sau | Không đổi tên `canvas`, `edit`, `tool-edit`. |

Không tạo: `02_AI_SYSTEM/` (agent phải ở `.claude/agents/`, quy tắc chuyển vào `docs/ai/`), `04_TOOLS/` (chỉ tạo `tools/` khi có công cụ đứng riêng được).

## 2. Cấu trúc đích

```
full studio/
├── apps/          (giai đoạn 5, tùy chọn) canvas, edit, tool-edit, launcher
├── canvas/  edit/  tool-edit/  launcher/     ← giữ nguyên tới giai đoạn 5
├── skills/        mỗi thể loại một gói + INDEX.md
├── assets/        tài nguyên dùng chung (sfx, ae-lib, font, nhạc)
├── projects/      dự án video
├── templates/     khung project, skill, job.json, kịch bản duyệt
├── docs/          getting-started/, ai/, apps/, troubleshooting/, reports/
├── archive/       bản cũ (phần nặng gitignore)
├── .claude/       agents/ + skills/ (lối vào mỏng)
├── AGENTS.md      trỏ tới CLAUDE.md (cho Codex/Antigravity)
├── CLAUDE.md      bảng định tuyến ngắn
└── README.md
```

### 2.1 Khuôn một skill (`skills/<tên>/`)
```
skill.json        tên, phiên bản, nhãn, phụ thuộc assets/ dùng chung, công cụ cần (AE, ffmpeg, Tool Edit, Flow…)
PHONG-CACH.md     tóm tắt phong cách (đọc đầu tiên)
AGENTS.md         quy trình làm video
CHANGELOG.md      lịch sử phiên bản
memory/           README, y-nguoi-dung, loi-da-gap, cach-lam-tot, nhat-ky-video
knowledge/        kiến thức chi tiết, số đo, phân tích mẫu (gộp ref-notes, phan-tich/)
tools/            script riêng của skill
templates/        mẫu riêng (kịch bản, build.jsx…)
```
- Đổi tên thống nhất: `CLAUDE.md` của kit → gộp vào `AGENTS.md`; `ref-notes.md`, `phan-tich/` → `knowledge/`.
- Skill đọc biến `PROJECTS_ROOT`: có thì ghi vào `projects/` của Studio, không có thì ghi `output/` cạnh skill (chạy độc lập).
- `.claude/skills/<tên>/SKILL.md`: chỉ giữ phần mô tả để kích hoạt + "Đọc `skills/<tên>/PHONG-CACH.md` rồi `AGENTS.md`, `memory/`". Không chứa luật.
- Skill chung cài sẵn (`hyperframes*`, `remotion-*`, `ps`, `figma`, `media-use`, `slideshow`, `style-sampling`, `reverse-any-video`, `photoshop-pro-studio`, `capcut-pro-editor`) **để nguyên** trong `.claude/skills/`.

### 2.2 Khuôn một dự án (`projects/<khách>/<ngày>_<slug>/`)
```
job.json     trạng thái (vòng đời giữ nguyên như mau/job.json)
log.md       nhật ký
script/      brief, kịch bản, kich-ban-duyet.md, storyboard
source/      images/, videos/, voice/, music/ (gitignore)
edit/        file dựng (project.json của vf, .aep, draft CapCut…)
qc/          report.md
final/       thành phẩm (gitignore)
```
`projects/<khách>/` có thêm `brand/` (thông tin thương hiệu, logo) khi cần.
Git: theo dõi file nhỏ (job.json, script, project.json, build_*.py); bỏ qua `source/`, `final/`, `*.mp4`, `*.wav`, `*.png` lớn.

## 3. Nguyên tắc chung
- **Giai đoạn 0 trước tiên**: không di chuyển gì khi còn thay đổi chưa commit.
- Mỗi giai đoạn = **một commit riêng** (hoặc vài commit trong một nhánh), kiểm thử xong mới sang giai đoạn sau.
- Di chuyển bằng `git mv` để giữ lịch sử.
- Sau mỗi giai đoạn chạy **lệnh rà đường dẫn cũ** (mục 5) phải ra 0 kết quả, trừ `archive/` và `docs/reports/`.
- Không xóa gì: thứ cũ chuyển vào `archive/`.
- Không ghi cứng ổ đĩa cá nhân trong code mới; dùng đường dẫn tương đối hoặc biến môi trường.

## 4. Các giai đoạn

| # | Việc | Trạng thái |
|---|---|---|
| 0 | Commit thay đổi đang dở | xong (854a3f1, 312cb17) |
| 1 | `projects/` + đưa dữ liệu sản xuất về | xong |
| 2 | `phong-cach/` → `skills/` + lối vào mỏng | xong (8ac615b) |
| 3 | `assets/`, `templates/`, `archive/` | xong (ddd6e38) |
| 4 | Gọn `docs/` và tài liệu gốc | xong (723f41a) |
| 5 | (Tùy chọn) phần mềm vào `apps/` | xong |

### Giai đoạn 0: Dọn trạng thái git
- 32 mục đang thay đổi (chủ yếu `canvas/`, các plugin `ai-set`, `director-desk`, `video-stitch.js`): người dùng xem và commit (hoặc bỏ) trước.
- `docs/team-*` (21 MB, có `backup-src`): không commit `backup-src`; xử lý ở giai đoạn 4.
- **Đạt khi**: `git status` sạch (trừ thư mục team chưa xử lý).

### Giai đoạn 1: Dự án video về `projects/`

**Đã làm (2026-12-12):** dự án `vf` giữ `project.json` ngay ở thư mục video (không vào `edit/`) vì `src` tương đối; app `vf` tìm `projects/` ở thư mục gốc (biến `VF_PROJECTS`, máy cũ còn `edit/projects` vẫn chạy), liệt kê lồng 3 cấp, xuất vào `final/`, khung chat thêm `--add-dir projects`; `edit/canvas-tools/paths.py` có `ep_dir(n)`; `1117-v2` thuộc `winhair`; log `output/` chuyển vào `archive/logs/`. Chưa kiểm được `vf render` vì media các dự án cũ không có trên máy này. Đường dẫn `output/<slug>/` trong tài liệu các kit (saas-animation, talking-head, tu-van-hiem-muon) để lại cho GĐ2 (biến `PROJECTS_ROOT`).
Phạm vi: khoảng 37 file nhắc `output/`, 15 file nhắc `canvas/exports`, `edit/app/server.py`.
1. Tạo `projects/` + `projects/README.md` (khuôn mục 2.2) + `.gitignore` cho phần nặng.
2. **vf**: thêm biến `VF_PROJECTS` (mặc định `../projects/_vf` nếu tồn tại, nếu không thì `edit/projects` như cũ) trong `edit/app/server.py` và chỗ `vf` đọc `projects/`. Sửa `edit/CLAUDE.md`, `vf/README.md`.
3. Chuyển `edit/projects/*` → `projects/dao-ly/<ngày>_tapN/`, `projects/hang-thu-pharma/…`, `projects/feel-chicken/…` (ngày lấy từ git log lần commit đầu của thư mục). Sửa đường dẫn trong 10 file `build_project.py` và `edit/canvas-tools/ep.py`, `new_ep.py`.
4. `edit/kich-ban/tap09–27.md` → `projects/dao-ly/_kich-ban/` (chưa sản xuất nên chưa có thư mục ngày).
5. Ba subagent (`.claude/agents/content.md`, `tao-asset.md`, `edit.md`): `output/<slug>/` → `projects/<khách>/<ngày>_<slug>/`; `media/` → `source/`; `report.md` → `qc/report.md`; `kich-ban-duyet.md` → `script/`.
6. `output/` gốc chỉ còn 3 file log: chuyển vào `archive/logs/` rồi bỏ thư mục.
7. `canvas/exports/` để nguyên làm thư mục xuất của canvas (gitignore sẵn), chỉ sửa tài liệu nói rõ "chép sang `projects/…/source/`". Thư mục xuất Flow/Gemini `E:\XUAT-VIDEO\AI` giữ nguyên (đặt bằng `OUTPUT_DIR`).
- **Kiểm thử**: mở app vf (`localhost:5180`) thấy danh sách dự án; `python -X utf8 -m vf check projects/dao-ly/…/project.json` chạy được; đọc lại 3 subagent thấy đường dẫn mới nhất quán.
- **Đạt khi**: rà `output/<slug>`, `edit/projects`, `media/` (ngữ cảnh subagent) = 0.

### Giai đoạn 2: `phong-cach/` → `skills/` (chia team được)

**Đã làm (2026-12-12):** 12 skill cùng khuôn, danh mục `skills/INDEX.md`; `talking-head-v3` gộp vào `talking-head-ae` (người dùng chốt), `tao-video-quan-su-jp`, `tvc-qc-san-pham`, `phim-ai-flow-prompt` chuyển thân vào `skills/`; 8 lối vào `.claude/skills/` chỉ còn `SKILL.md` mỏng; `CLAUDE.md` gốc thay các mục thể loại bằng bảng chọn skill. Báo cáo team + verifier: `docs/team-he-thong-hoa-gd2/`. Để lại: script mẫu `talking-head-ae/tools/v3/` còn đường dẫn cứng máy cũ; vài file được tài liệu nhắc nhưng chưa từng có trong repo (`safe_zone_9x16.py`…); chưa thử kích hoạt lối vào trong một phiên Claude mới.
Phạm vi: 40 file / 102 chỗ nhắc `phong-cach/`, 9 skill trong `.claude/skills` trỏ sang kit.
1. `git mv phong-cach skills` (một commit chỉ đổi tên, chưa sửa nội dung). `skills/_shared` để tạm, giai đoạn 3 xử lý.
2. Thay toàn bộ `phong-cach/` → `skills/` trong: `CLAUDE.md`, `README.md`, `docs/`, `.claude/agents`, `.claude/skills`, `tool-edit/` (4 file tài liệu + 3 script), `mau/job.json`, bên trong các kit. Kiểm script có đường dẫn tương đối kiểu `../../phong-cach`.
3. Chuẩn hóa từng kit theo khuôn 2.1 (đây là phần chia team, mỗi worker 2–3 kit, không đụng file chung):

| Kit hiện tại | Tên mới | Việc riêng |
|---|---|---|
| `saas-animation` | giữ | thiếu `memory/`; gộp `CLAUDE.md` vào `AGENTS.md` |
| `talking-head` | `talking-head-ae` | gộp `CLAUDE.md` + `AGENTS.md`; đối chiếu với skill `talking-head-v3` (gộp hay giữ hai skill riêng: hỏi người dùng) |
| `kobe-ai-motion-talking-head` | `kobe-motion` | thiếu `memory/`, `AGENTS.md`; luật đang ở skill `kobe-motion-talking-head` → chuyển về |
| `ugc-ai-thoi-trang` | `ugc-thoi-trang` | thiếu `memory/`, `AGENTS.md` |
| `viet-han` | `viet-han-ban-hang` | thiếu `memory/`, `AGENTS.md`; 5 file md lẻ + 2 json → `knowledge/`; luật từ skill `viet-han-video-ban-hang` → chuyển về |
| `tu-van-hiem-muon` | giữ | luật từ skill `video-tu-van-hiem-muon` → chuyển về; `ref-notes.md` → `knowledge/` |
| `hang-thu-pharma` | giữ | luật từ skill `video-hang-thu-pharma` → chuyển về |
| `dinh-duong-chi-hau` | giữ | `ref-notes.md` → `knowledge/` |
| `PHAN-TICH-VIDEO-MAU` | `phan-tich-video-mau` | là skill công cụ, nhãn `tao-skill` |
| *(skill)* `tao-video-quan-su-jp` | `quan-su-jp` | chuyển phần thân vào `skills/quan-su-jp/`; dự án ở `E:\antigravyti\làm youtube\quân sự(JP)\` giữ nguyên, ghi đường dẫn qua `PROJECTS_ROOT` hoặc README |
| *(skill)* `tvc-qc-san-pham` | `tvc-san-pham` | chuyển phần thân vào `skills/` |
| *(skill)* `phim-ai-flow-prompt` | giữ | chuyển phần thân vào `skills/`, nhãn `phim` |

4. Viết `skills/INDEX.md`: bảng tên, mô tả một dòng, nhãn, trạng thái (đã chạy thật / dựng thử / chưa dựng), công cụ dựng.
5. Viết lại `.claude/skills/<tên>/SKILL.md` của các skill trên thành lối vào mỏng (giữ nguyên `name` và `description` để không đổi cách kích hoạt).
- **Kiểm thử**: mở phiên Claude mới, gõ một yêu cầu kiểu "làm video hiếm muộn" → skill kích hoạt và đọc đúng `skills/tu-van-hiem-muon/`; chạy `tools/` của 1–2 kit ffmpeg (`hang-thu-pharma/tools/dung.py --help`, `dinh-duong-chi-hau/tools/`).
- **Đạt khi**: rà `phong-cach` = 0; mỗi kit có đủ `skill.json`, `PHONG-CACH.md`, `AGENTS.md`, `memory/`.

### Giai đoạn 3: `assets/`, `templates/`, `archive/`

**Đã làm (2026-12-12):** `skills/_shared/` → `assets/sfx`, `assets/ae-lib`, `assets/standards` (standards để ở `assets/` thay vì `docs/ai/` để đóng gói skill gọn: mọi thứ skill khai trong `assets_chung` đều nằm dưới `assets/`); sửa 2 shim AE (lùi 4 cấp tới gốc), `dung.py`, `hiem_muon.py`, `orbiq/build.jsx`; thêm `assets/README.md`, `assets/music/README.md` (nhạc không lưu git). `mau/` → `templates/` + `templates/project/`, `templates/skill/` (kèm `SKILL-loi-vao.md`). `edit/archive/` → `archive/edit-apps/`. `tools/dong-goi-skill.py` (thử với `hang-thu-pharma`: gói chạy được, `dung.py` thấy đủ 27 SFX). Chưa chạy thật AE để thử shim (đã kiểm đường dẫn tính ra đúng file).
Phạm vi: 21 file / 29 chỗ nhắc `_shared/`, 17 file / 22 chỗ nhắc `mau/`.
1. `skills/_shared/audio/sfx` → `assets/sfx/`; `ae-lib/saas-lib.jsx` → `assets/ae-lib/`; `standards/motion-physics-sfx.md` → `docs/ai/standards/`. Sửa 2 shim `lib/saas-lib.jsx` (đường dẫn tương đối mới).
2. Ghi phụ thuộc vào `skill.json` từng kit (`"assets": ["sfx", "ae-lib"]`).
3. Viết `tools/dong-goi-skill.py <tên>`: chép skill + assets nó khai báo ra thư mục độc lập (cho mang sang máy khác).
4. `mau/` → `templates/` (`job.json`, `kich-ban-duyet.md`) + thêm `templates/project/` (khuôn 2.2), `templates/skill/` (khuôn 2.1, sao từ kit có memory đầy đủ).
5. `edit/archive/` → `archive/edit-apps/` (hyperframes-app, remotion-app).
6. Nhạc Mixkit: vẫn ngoài repo, ghi chỗ đặt vào `assets/music/README.md`.
- **Kiểm thử**: một build AE mẫu tìm thấy `saas-lib.jsx` (chạy `ae_run_script` với `#include` hoặc ít nhất kiểm đường dẫn tồn tại); `dong-goi-skill.py hang-thu-pharma` ra thư mục chạy được `tools/dung.py`.
- **Đạt khi**: rà `_shared/`, `mau/` = 0.

### Giai đoạn 4: Tài liệu

**Đã làm (2026-12-12):** `docs/` chia thành `ai/` (HUONG-DAN-AI, giao-tiep-project-page), `getting-started/` (CAI-DAT), `apps/` (HE-THONG-TONG-HOP), `reports/` (kế hoạch này, báo cáo phim trường); thêm `docs/README.md` làm mục lục; sửa mọi chỗ trỏ tới (subagent, CLAUDE.md, README, edit/, skill). **Không** chuyển `docs/team-*` vào `docs/reports/team/`: Team UI (`serve.mjs` của skill `team`) chỉ đọc `docs/team-*`, chuyển đi thì mất lịch sử trên UI. `CLAUDE.md` gốc rút từ 9,8 KB còn 5,6 KB (thêm bản đồ repo, giữ đủ luật). Thêm `AGENTS.md` gốc trỏ về `CLAUDE.md`.
1. `docs/` chia: `getting-started/` (CAI-DAT), `ai/` (HUONG-DAN-AI, standards, quy tắc tạo skill), `apps/` (HE-THONG-TONG-HOP, tài liệu canvas gốc nếu tách), `troubleshooting/`, `reports/`.
2. `docs/team-*` → `docs/reports/team/` (gitignore `backup-src`, `*.json` đo đạc lớn). Sửa skill `team` không cần: nó nhận thư mục team bất kỳ; chỉ đổi quy ước trong `CLAUDE.md` là tạo ở `docs/reports/team/<việc>/`.
3. `CLAUDE.md` gốc rút còn: đọc `docs/ai/HUONG-DAN-AI.md` → bảng định tuyến (thể loại → `skills/<tên>`) → quy tắc memory → nguồn tạo AI → chế độ team. Danh sách chi tiết chỉ ở `skills/INDEX.md`.
4. `README.md` cập nhật bảng cấu trúc; thêm `AGENTS.md` gốc một dòng trỏ `CLAUDE.md`.
5. Cập nhật memory của Claude (`video-flow-truc-tiep-canvas-chi-muse` v.v.) nếu có đường dẫn cũ.
- **Đạt khi**: rà toàn repo các đường dẫn cũ = 0; `CLAUDE.md` dưới khoảng 4 KB.

### Giai đoạn 5 (tùy chọn): Phần mềm vào `apps/`

**Đã làm (2026-12-12, người dùng bảo làm ngay, không chờ vài tuần):** chuyển `canvas`, `edit`, `tool-edit`, `launcher` vào `apps/` bằng `mv` (kèm node_modules, không cài lại); tạo lại 8 junction `plugin-sdk` của plugin canvas (trỏ tuyệt đối). Sửa: `server.py`, `canvas-tools/paths.py` (gốc Full Studio = lên 2 cấp), script `tool-edit/scripts/*` và `main.ts` (thêm một cấp `..`), 28 script tập Đạo lý (`'apps','edit'`), `.mcp.json`, `apps/canvas/muse2api/.env`, `FullStudio.cs` + `build.bat` (build lại `FullStudio.exe`), đường dẫn tuyệt đối trong skill và trong `E:\antigravyti\làm youtube\quân sự(JP)\video-*`, tài liệu, memory. Đã thử: FullStudio.exe mở canvas, cổng 3100/17371 trả 200; app vf thấy 12 dự án; flow-cli chạy; script tập nạp được `vf`. Chưa thử: build Tool Edit (máy chưa có node_modules của tool-edit); `~/.claude.json`: đã sửa MCP `infinite-canvas` (local) và `after-effects` sang đường dẫn mới (người dùng cho phép); `E:\antigravyti\edit video toàn diện\` (bản cũ ngoài repo) chưa sửa.
Chỉ làm khi 0–4 ổn định ít nhất vài tuần.
- `git mv canvas apps/canvas` (tương tự `edit`, `tool-edit`, `launcher`), **không đổi tên**.
- Sửa: `launcher/FullStudio.cs` (đường dẫn `canvas\desktop`, `canvas\app\web\dist`) rồi build lại `FullStudio.exe`; các `.bat`/`.ps1` của canvas; `.mcp.json`; `canvas/desktop/main.js` nếu dùng đường dẫn tuyệt đối; tài liệu nhắc `canvas/desktop/flow-cli.js`, `gemini-driver.js` (CLAUDE.md, subagent `tao-asset`, memory).
- Cài lại `node_modules` (khoảng 2,2 GB) nếu Electron hỏng đường dẫn; kiểm giới hạn 260 ký tự.
- **Kiểm thử**: `FullStudio.exe` mở được canvas; cổng 3100/17371/18610 lên; `node apps/canvas/desktop/flow-cli.js --help`; Tool Edit build được.

## 5. Lệnh rà đường dẫn cũ
```
git grep -n -E "phong-cach/|edit/projects|output/<slug>|_shared/|(^|[^a-z])mau/" -- . ":!archive" ":!docs/reports"
```

## 6. Việc phải hỏi người dùng khi tới giai đoạn
- GĐ1: tên khách/kênh cho `1117-v2`, `dah-day-hang-thu`, `feel-chicken-khang`.
- GĐ2: `talking-head-ae` và `talking-head-v3` gộp hay giữ riêng; skill `phim-ai-flow-prompt`, `tvc-qc-san-pham` có chuyển vào `skills/` không.
- GĐ5: có làm hay không.
- Các thư mục ngoài repo ở `E:\antigravyti` (`edit video toàn diện`, `he-thong-video`, `infinite-canvas`, `muse api`, `voice studio`…): ngoài phạm vi kế hoạch này; rà riêng nếu người dùng muốn.

## 7. Chia team gợi ý
- GĐ1, GĐ3, GĐ4: lead tự làm (đụng file chung, phụ thuộc nhau).
- GĐ2 bước 3: 3–4 worker, mỗi worker một nhóm kit (chỉ sửa trong `skills/<kit>/` và `.claude/skills/<skill tương ứng>/`); lead làm bước 1, 2, 4 và verifier rà bước cuối.

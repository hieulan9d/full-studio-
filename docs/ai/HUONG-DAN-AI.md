# HƯỚNG DẪN CHO AI: ĐỌC FILE NÀY TRƯỚC TIÊN

Bạn là AI làm việc trong dự án **Full Studio**. Đọc hết file này trước khi làm bất cứ việc gì, rồi mới mở các file con nó chỉ tới.
Trả lời người dùng bằng **tiếng Việt**, ngắn gọn, nói rõ đã làm gì và còn gì chưa kiểm.

Quy ước độ tin cậy trong file này:
- **[có]** = đã thấy trong mã/tài liệu của repo.
- **[chạy thật]** = tài liệu gốc ghi đã chạy trên máy chủ repo.
- **[thiết kế]** = mục tiêu người dùng đã chốt, **chưa được triển khai**. Đừng coi là đã có.
- **[chưa kiểm]** = ý tưởng hoặc suy luận, cần thử trước khi tin.

---

## 1. Dự án này là gì

Full Studio là hệ thống **nhiều agent để edit video**. Người dùng đưa **chủ đề, brief, ý tưởng**. Hệ thống đọc **file kiến thức của đúng loại video**, viết kịch bản, tạo nguyên liệu (video AI, giọng AI) khi cần, rồi edit thành video hoàn chỉnh.

Hiện có các loại video sau (mỗi loại một kit kiến thức hoặc skill riêng):

| Loại | Là gì | Kit / Skill |
|---|---|---|
| **SaaS** | Quảng cáo phần mềm, giao diện kính, nền tối, motion graphics, 16:9 và 9:16 | `skills/saas-animation/` |
| **Talking head dọc** | Người nói trước camera, 1080×1920 (TikTok/Reels/Shorts), phụ đề từng từ, chữ sau lưng người, B-roll | `skills/talking-head-ae/` |
| **UGC AI một cú máy** | Thời trang/sản phẩm, người mẫu AI nói, camera cố định, không chữ — **thể loại thử, đã chạy thật 1 lần (2026-11-15)**; bẫy Flow chặn chữ tuổi/giới tính ở mục 6b của kit | `skills/ugc-thoi-trang/` |
| **Bán hàng phòng khám Việt Hàn / Thiện Trang** | Người dẫn thật + B-roll thật + chữ pill, khung xanh thương hiệu — rút từ 9 video của khách 2026-11-19, **chưa dựng thử** | `skills/viet-han-ban-hang/` |
| **Tư vấn hiếm muộn** | Một người dẫn nói suốt video + nền đồ hoạ y khoa đổi theo ý — rút từ 20 video mẫu, đã dựng 16 video (2026-11-26) | `skills/tu-van-hiem-muon/` (lối vào `.claude/skills/video-tu-van-hiem-muon/`) |
| **Hằng Thu Pharma (HTPM) / An Vượng** | Hỏi đáp ngắn 12–15 s hoặc giới thiệu sản phẩm 38–54 s — rút từ 28 video 2026-11-26, công cụ `tools/dung.py` mới dựng thử | `skills/hang-thu-pharma/` |
| **Dinh dưỡng "chị Hậu"** | Một người dẫn giải đáp câu hỏi về bữa ăn/nhãn, thẻ hook xanh rêu, không nhạc, dựng bằng ffmpeg — rút từ 1 video mẫu + kịch bản 3–7, 2026-11-27, **chưa làm tập mới** | `skills/dinh-duong-chi-hau/` |
| **Quân sự tiếng Nhật (YouTube JP)** | Giọng AI Voice Studio, ảnh/clip AI + tư liệu thật DVIDS + sơ đồ động, phụ đề tiếng Nhật, nhạc nền (mô phỏng CD Media - Quân Sự) | `skills/quan-su-jp/` (`knowledge/van-phong-ja.md`) |
| **Talking head × motion graphics (Kobe)** | Khung tròn PiP, chữ lớn sau đầu, không karaoke | `skills/kobe-motion/` |
| **TVC sản phẩm** | Quảng cáo sản phẩm FMCG/mỹ phẩm/dược trên HyperFrames | `skills/tvc-san-pham/` |
| **Prompt Flow phim ngắn / drama / cổ trang** | Quy chuẩn viết prompt và continuity | `skills/phim-ai-flow-prompt/` |

Danh mục đầy đủ (nhãn, trạng thái, công cụ): **`skills/INDEX.md`**. Mỗi skill cùng khuôn: `skill.json`, `PHONG-CACH.md`, `memory/`, `AGENTS.md`, `knowledge/`, `tools/`, `templates/`. Đọc `PHONG-CACH.md` → `memory/` → `AGENTS.md`.

Hai kit After Effects (`saas-animation` và `talking-head-ae`) **khác nhau, đừng nhầm**. Chúng dùng chung thư viện `assets/ae-lib/saas-lib.jsx` (qua shim tại `lib/saas-lib.jsx`) nhưng luật, hiệu ứng và quy trình khác nhau.

Ngoài các kit trên còn có:
- `apps/edit/` (lệnh `vf`, ffmpeg): **video giải thích nhiều cảnh + giọng đọc, nhiều tập** (series "Đạo lý", video USP sản phẩm), không cần After Effects.
- `apps/tool-edit/`: **phần mềm dựng video kiểu CapCut chạy GPU**, có MCP `tool-edit` cho AI (xem `apps/tool-edit/HUONG-DAN-SU-DUNG-AI.md`; bản chạy `tool-edit/release/ToolEdit/ToolEdit.exe` cần build nếu chưa có).

---

## 2. Luồng làm việc mục tiêu [thiết kế]

```
Người dùng đưa brief
   │
   ▼
Phiên chính (quản lý): đọc brief, chọn loại video, chọn kit, gọi subagent lần lượt
   │
   ▼
Subagent CONTENT → kịch bản + danh sách cảnh ──► NGƯỜI DÙNG DUYỆT (cổng 1)
                                                      │ duyệt rồi mới đi tiếp
                                                      ▼
Subagent TẠO ASSET → giọng AI; ảnh/video Flow và video Gemini (AI tự thao tác trên Brave); ảnh/video Muse (canvas, API); làm sạch logo nếu cần
   │
   ▼
Subagent EDIT → dựng bằng After Effects (MCP) hoặc bản nháp CapCut / `vf`
   │
   ▼
Tự kiểm bằng checklist QC của kit → giao cho người dùng xem (cổng 2)
```

Quyết định của người dùng (đã chốt):
- Dùng **subagent**, không tạo agent riêng chạy tách rời.
- **Không có agent chấm điểm.** Agent Edit tự chạy checklist QC của kit (`knowledge/08-qc.md` ở mỗi kit) rồi ghi vào báo cáo cái gì đạt, cái gì **không kiểm được**.
- **Subagent Content đưa kịch bản cho người dùng duyệt. Chỉ khi người dùng duyệt mới tạo video.** Không tự tốn credit Flow/Muse trước khi được duyệt.
- Phát hiện lỗi sau khi giao: sửa **đúng cảnh lỗi**, không dựng lại cả video.

Bản kịch bản gửi duyệt phải có: hook, lời đọc, danh sách cảnh (mốc thời gian, nội dung, **nguồn asset của từng cảnh**: quay thật / Flow / Gemini / Muse / đồ hoạ), và **số clip AI sẽ tạo**. Talking head thêm: **2–3 phương án hook** (chữ + hình minh hoạ, `skills/talking-head-ae/knowledge/12-hook.md`) và **số ảnh AI cho hook**; người dùng chọn một phương án khi duyệt, phiên chính ghi `kich_ban.hook_da_chon` trong `job.json` cùng lúc chuyển `da-duyet-kich-ban`.

**Đã có (viết ngày 2026-11-15, chưa chạy thử trên video thật):**
- Ba subagent: `.claude/agents/content.md`, `tao-asset.md`, `edit.md` (mỗi cái tự kiểm trạng thái trong `job.json` trước khi chạy).
- Mẫu `templates/job.json` (file trạng thái mỗi video: brief, cảnh, asset, lỗi, nhật ký) và `templates/kich-ban-duyet.md` (bản người dùng duyệt).
- Luồng điều phối ở `CLAUDE.md` thư mục gốc.

Vòng đời `job.json.trang_thai`: `moi` → `cho-duyet-kich-ban` → `da-duyet-kich-ban` → `da-tao-asset` → `dang-dung` → `cho-nguoi-dung-xem` → `xong`; có lỗi thì `sua-loi` rồi quay lại dựng. **Phiên chính (quản lý) chỉ chuyển sang `da-duyet-kich-ban` sau khi người dùng nói rõ là duyệt.** Subagent chỉ chạy được khi đúng trạng thái.

Lưu ý: Claude Code chỉ nạp subagent trong `.claude/agents/` của thư mục đang mở. Mở Claude Code **tại thư mục gốc repo** để dùng chúng. Thư mục video `projects/<khách>/<ngày>_<slug>/` do agent `content` tạo khi bắt đầu video (khuôn: `projects/README.md`).

---

## 3. Bản đồ thư mục

Thư mục gốc của repo này (git: `github.com/hieulan9d/full-studio-`, **public**, đừng đẩy gì lên khi chưa hỏi):

```
full-studio/
  CLAUDE.md                luật điều phối chung và danh mục kit
  README.md                tổng quan các module
  FullStudio.exe           launcher mở canvas (Electron), không theo dõi trong git; mã ở apps/launcher/
  docs/
    HUONG-DAN-AI.md        file này (đọc đầu tiên)
    CAI-DAT.md             cài từ máy sạch, cấu hình, smoke test, bảng lỗi (mục 4.6 là Muse)
    HE-THONG-TONG-HOP.md   cách hoạt động chi tiết: canvas, giọng, vf, bẫy đã gặp
    giao-tiep-project-page.md  quy trình bàn giao từ dự án quản lý page
  .claude/
    agents/                3 subagent: content.md, tao-asset.md, edit.md
    skills/                lối vào mỏng để tự kích hoạt (SKILL.md trỏ về skills/<tên>/) + skill chung (hyperframes, remotion, ps…)
  assets/                  tài nguyên dùng chung giữa các skill: sfx/ (27 SFX), ae-lib/saas-lib.jsx, standards/motion-physics-sfx.md, music/ (README)
  templates/               khuôn: job.json, kich-ban-duyet.md, project/, skill/
  archive/                 bản cũ, log cũ
  projects/                dự án video: <khách>/<ngày>_<slug>/ (xem projects/README.md)
  apps/canvas/                  Infinity Studio: tạo ảnh/video AI + voice
    app/ desktop/ flow-canvas/   giao diện, vỏ Electron, script Flow/Gemini
    muse2api/                    cầu nối Muse (cổng 18610)
    muse2api-extension/
  apps/edit/                    hệ thống dựng bằng ffmpeg: `vf`, app web, series, kiến thức
    CLAUDE.md                luật dựng + bảng lệnh `vf`
    kien-thuc/               kinh nghiệm đã học (Đạo lý, Muse, CapCut)
    canvas-tools/            script điều khiển canvas bằng HTTP
  apps/tool-edit/               phần mềm dựng video GPU kiểu CapCut + MCP `tool-edit`
    HUONG-DAN-SU-DUNG-AI.md  hướng dẫn AI dựng video bằng Tool Edit
    HUONG-DAN-AI.md          hướng dẫn phát triển/sửa phần mềm Tool Edit
  skills/                  các skill sản xuất video, mỗi skill một gói (danh mục: INDEX.md)
    HUONG-DAN-KET-HOP.md     cách ghép full-studio với các kit
    saas-animation/  talking-head-ae/  kobe-motion/  tu-van-hiem-muon/  hang-thu-pharma/  dinh-duong-chi-hau/
    viet-han-ban-hang/  tvc-san-pham/  ugc-thoi-trang/  quan-su-jp/  phim-ai-flow-prompt/  phan-tich-video-mau/
  apps/launcher/                mã nguồn build ra FullStudio.exe
```

**Lưu ý đường dẫn.** VoiceStudio là ứng dụng cài ngoài chạy tại cổng `:3900` (không nằm trong repo này). Một số tài liệu và script cũ còn ghi đường dẫn cứng theo máy gốc (`E:\antigravyti\infinite-canvas`, v.v.). Khi một đường dẫn trong tài liệu không tồn tại trên máy hiện tại, **đừng đoán**: kiểm tra thực tế hoặc hỏi người dùng. `docs/getting-started/CAI-DAT.md` mục 6 nói cách đổi cấu hình theo máy. Tài nguyên dung lượng lớn hoặc có bản quyền riêng (như nhạc `audio/music` của SaaS hay `assets` của Foodtage) không nằm trong repo git công khai.

---

## 4. Chọn kit theo loại video

| Người dùng yêu cầu | Làm gì |
|---|---|
| Video **SaaS** (quảng cáo phần mềm, kính, nền tối, After Effects) | Đọc `skills/saas-animation/` theo thứ tự: `PHONG-CACH.md` → `AGENTS.md` (quy trình 11 bước) → `knowledge/01, 02, 03, 07, 10` (**07 bắt buộc**: bẫy đã gặp). Khi cần: `knowledge/11` (9:16), `knowledge/12` + `audio/music/INDEX.md` (âm thanh). Dùng `lib/`, `tools/`, mẫu `examples/orbiq/build.jsx` |
| **Talking head dọc** (người nói, phụ đề từng từ, B-roll) | Đọc `skills/talking-head-ae/`: `AGENTS.md` → `CON-THIEU.md` → `knowledge/01, 02, 07` (**07 bắt buộc**). Khi cần: `03` (hiệu ứng), `04` (chuẩn bị clip), `05` (âm thanh), `10` (font Việt, nội dung y tế). Dùng `lib/` (`saas-lib.jsx` + `th-lib.jsx`), `tools/`, mẫu `examples/foodtage/build.jsx` |
| Video **giải thích nhiều cảnh + giọng đọc, nhiều tập** | `apps/edit/CLAUDE.md`, `apps/edit/kien-thuc/`, lệnh `vf` |
| Giải thích + vài cảnh đồ hoạ đắt tiền | `vf` cho bản chính, kit SaaS cho đoạn đồ hoạ (ghép: `skills/HUONG-DAN-KET-HOP.md` mục 3.2, **chưa kiểm**) |
| Video **Hằng Thu Pharma (HTPM) / An Vượng** | Đọc `skills/hang-thu-pharma/` (`memory/`, `PHONG-CACH.md`, `AGENTS.md`) |
| Video **quân sự tiếng Nhật (YouTube JP)** | Đọc `skills/quan-su-jp/` (`knowledge/van-phong-ja.md` trước khi viết kịch bản) |
| Các loại khác (hiếm muộn, chị Hậu, Việt Hàn, TVC, UGC, Kobe, prompt phim) | Tra `skills/INDEX.md`, đọc `PHONG-CACH.md` → `memory/` → `AGENTS.md` của skill |
| Dựng bằng **Tool Edit** (GPU, kiểu CapCut) | Đọc `apps/tool-edit/HUONG-DAN-SU-DUNG-AI.md` trước khi gọi MCP `tool-edit` |

### 4.1 Tạo thể loại video mới từ video mẫu (việc riêng, không nằm trong luồng làm video)
Phân tích video mẫu là **một việc riêng để tạo ra một thể loại video mới**: kết quả là một kit kiến thức mới (như `saas-animation`, `talking-head-ae`) để hệ thống về sau edit theo thể loại đó. Nó **không** chạy trong mỗi lần làm video thường. Khi đã có kit, các lần làm video sau chỉ đọc kit, không phân tích lại.
Kích hoạt khi người dùng nói họ muốn **thêm thể loại mới / học phong cách từ video mẫu / "video này làm thế nào"**. Khi đó đọc `skills/phan-tich-video-mau/AGENTS.md`. Đầu ra gồm `knowledge/ref-notes.md` (phiếu phân tích), rồi biến nó thành skill trong `skills/<tên>/` theo khuôn chung (sao từ skill có sẵn), thêm một dòng vào `skills/INDEX.md` và bảng chọn skill trong `CLAUDE.md` gốc. Chỉ tạo kit khi người dùng yêu cầu; đừng tự dựng thể loại mới.
Thư mục phân tích: `skills/phan-tich-video-mau/` (hướng dẫn `AGENTS.md` + công cụ `tools/refkit.py`).
Quy trình ngắn: chọn **mức giống 1–4** (mặc định 3, hỏi người dùng nếu chưa rõ) → `python -I tools/refkit.py analyze ref.mp4 out/ref` (đo tự động, xác định xương sống thời gian: nhạc, lời hay hình) → xem 4 lượt (tổng quan, 5 khung/giây, từng khung quanh chỗ cắt, ảnh gốc) → đo chi tiết (`pick`, `track`) → viết `projects/<slug>/ref-notes.md` theo mẫu mục 11 của file → dựng → `refkit.py compare` so lặp với mẫu theo thứ tự sửa và ngưỡng dừng ở mục 7.
Nguyên tắc: mọi kết luận về màu, cỡ, nhịp, ease phải đến từ **số đo**, không đến từ ấn tượng. Bạn chỉ "xem" video qua ảnh khung có mốc giờ, số đo và lời nói theo từng từ.
Bản quyền: học **kỹ thuật** của mẫu, **không** dùng lại logo, nhân vật, footage, nhạc, giọng, chữ của mẫu; mức 4 chỉ khi người dùng có quyền với mẫu. Công cụ `refkit.py` cần whisper cho lời nói; **chưa kiểm** trên máy này, chạy `refkit.py` không tham số để xem hướng dẫn, và dùng `--no-words` nếu thiếu whisper.

### 4.2 Memory của từng phong cách
Mỗi kit có `memory/` (`README.md`, `y-nguoi-dung.md`, `loi-da-gap.md`, `cach-lam-tot.md`, `nhat-ky-video.md`): kinh nghiệm sống thêm dần theo từng video, khác với `knowledge/` (luật đã chốt). **Đọc trước khi làm, ghi sau khi làm** (quy ước nhãn [chạy thật]/[người dùng nói]/[chưa kiểm] ở `memory/README.md`). `y-nguoi-dung.md` thắng mặc định của kit. Mọi skill trong `skills/` đều có (danh sách: `skills/INDEX.md`). Khi tạo thể loại mới (mục 4.1), tạo luôn `memory/` bằng cách chép từ kit có sẵn và đổi tên phong cách.

Quy tắc ngắn: cần motion/UI/3D/glow → kit After Effects. Cần dựng kiểu CapCut chạy GPU → `apps/tool-edit/`. Cần nhiều tập, nhanh, rẻ → `vf` (`apps/edit/`). Nguyên liệu AI (giọng, ảnh, video) lấy từ Flow/Gemini trên Brave, canvas (Muse) và Voice Studio.

Khi người dùng thêm kit mới, thêm một dòng vào bảng này và vào `CLAUDE.md` gốc.

---

## 5. Các thành phần và cổng dịch vụ

| Thành phần | Cổng | Làm gì | Mở bằng |
|---|---|---|---|
| **Infinity Studio** (canvas), agent HTTP | `127.0.0.1:17371` | Tạo ảnh/video/âm thanh AI; agent nhận lệnh từ script | `FullStudio.exe` hoặc `apps/canvas/app.bat` |
| Canvas web | `3100` | Giao diện canvas | cùng trên |
| Proxy cục bộ | `127.0.0.1:23210` | Cho canvas gọi Voice Studio (tránh CORS), phục vụ file xuất | `app.bat` tự bật |
| **Voice Studio** | `localhost:3900` | Giọng đọc, nhân bản giọng, whisper nhận dạng chữ (API kiểu OpenAI `/v1/audio/speech`, model `omnivoice`) | cài riêng; launcher mở nếu `VOICESTUDIO_EXE` đúng |
| **muse2api** | `127.0.0.1:18610` | Cầu nối Muse (ảnh `muse-image`, video `muse-video`) | `app.bat` tự bật nếu có `pyproject.toml`, hoặc `python -m muse2api` |
| App web `vf` | `localhost:5180` | Timeline, xem trước, khung chat | `apps/edit/chay-app.bat` |
| After Effects + MCP `after-effects` | (qua MCP) | Dựng cho hai kit phong cách | cần panel Claude Bridge "đã kết nối" |
| **Tool Edit** + MCP `tool-edit` | (qua MCP) | Phần mềm dựng kiểu CapCut chạy GPU | `tool-edit/release/ToolEdit/ToolEdit.exe` (cần build nếu chưa có) |

Trước khi gọi bất cứ dịch vụ nào, **kiểm tra nó đang chạy** (ví dụ `canvas_get_state`, `curl http://127.0.0.1:3900/v1/models`). `ConnectionRefused` nghĩa là chưa mở app: nhờ người dùng mở, đợi ~15 giây, thử lại.

`FullStudio.exe` là launcher (build bằng `apps/launcher/build.bat`): nó mở Electron của canvas và đặt biến `VOICESTUDIO_EXE`. Nó báo lỗi nếu thiếu Electron (`npm --prefix apps/canvas/desktop install`) hoặc chưa build web (`npm --prefix apps/canvas/app/web run build`).

---

## 6. Tạo nguyên liệu AI

### 6.1 Video và ảnh
| Nguồn | Model | Ghi chú |
|---|---|---|
| **Google Flow** (**trực tiếp trên Brave**, mục 6.1b; không qua canvas) | ảnh `Nano Banana Pro` (hoặc `… 2 Lite`, `… 2.1`); video `Omni 1.2 Flash` (tối đa 15 s), `Omni 1.1 Flash` (tối đa 10 s) | 3–15 giây, 360p/720p. Mỗi profile Brave là 1 tài khoản. Có điểm tín dụng. Hay đòi captcha |
| **Gemini web** (**trực tiếp trên Brave**, mục 6.1d; không qua canvas) | công cụ "Tạo video" | Chỉ chọn 16:9 hoặc 9:16; video thử dài 10 giây, 720p. Giới hạn lượt mỗi ngày |
| **Muse** (qua muse2api) | `muse-image`, `muse-video` | Video 1–10 giây, tỉ lệ đặt bằng `aspect_ratio`. **Tạo từng video một, tuần tự.** Bẫy: có tài khoản bị chặn video "không khả dụng ở khu vực này" (đổi tài khoản là được); chạy ngầm liên tục từ lúc mở canvas |
| **ChatGPT image** | | **[thiết kế]** chưa có, sẽ thêm sau |

**Một thư mục xuất duy nhất** (người dùng chốt 2026-11-27): mọi ảnh/video tạo ra (canvas: Muse, Flow, Gemini; `flow-cli.js`, `gemini-driver.js`) lưu vào `E:\XUAT-VIDEO\AI` (đổi bằng biến `OUTPUT_DIR` hoặc `outputDir` trong `%APPDATA%\infinite-canvas-flow-config.json`; mã: `apps/canvas/desktop/output-dir.js`). `--out` bị bỏ qua. Đặt `--name <slug>_...` để biết tệp thuộc video nào; bước dựng chép tệp cần dùng từ đó vào dự án. Phần lưu từ canvas chưa thử trên app thật.

### 6.1b Quy trình Flow: AI agent tạo ngay trên web [chạy thật một phần, 2026-11-26]
Mỗi **profile Brave là một tài khoản Flow** (đăng nhập riêng, project riêng; danh sách ở `D:\infiniti canvas\flow-driver.json`). Agent chạy từ thư mục gốc dự án:

```
node apps/canvas/desktop/flow-cli.js --status
node apps/canvas/desktop/flow-cli.js --prompt-file canh.txt --image nhan-vat.png --aspect 9:16 --seconds 6 --name <slug>_c01
node apps/canvas/desktop/flow-cli.js --make-image --prompt "..." --aspect 9:16 --name <slug>_hook_01
node apps/canvas/desktop/flow-cli.js --fetch 1 --name <slug>_c01
```

- Lệnh tự mở Brave đúng profile, tải ảnh tham chiếu, điền prompt, bấm tạo, chờ và tải file về. Tài khoản đang dùng thiếu điểm (mặc định dưới 50) thì tự đổi profile. Chọn tay: `--account "ten|email|id"`.
- Thêm tài khoản: `--add-account "ten"`, **người dùng tự đăng nhập Google** và mở một project, rồi chạy `--status`.
- Tạo tuần tự từng clip. Không chạy hai lệnh cùng lúc, không dùng Flow trong canvas song song (người dùng tự bấm trong canvas thì canvas tự chạy nhiều tài khoản cùng lúc, xem `apps/canvas/FLOW-KIEN-THUC.md`; mới chạy thật với 2 ảnh). Không đóng, thu nhỏ hay tải lại cửa sổ Brave khi đang tạo.
- Nhắc đúng **tên tệp ảnh (cả đuôi)** trong prompt để chèn `@`. Cảnh không lời thì ghi rõ trong prompt.
- **Flow báo lỗi thì không dừng** (người dùng chốt 2026-11-26): `flow-cli.js` tự đóng Brave, mở lại và tạo lại, tối đa 2 lần tạo lại (đổi bằng `--retries N`). Đừng tắt hay chạy lại tay khi lệnh đang tự thử. Hết lượt mà vẫn lỗi: ghi vào `job.json`, làm tiếp cảnh khác, cuối cùng báo người dùng cảnh còn thiếu.
- Chỉ dừng khi: đăng nhập, captcha, "hoạt động bất thường" (không né), hết điểm, chưa chọn project, không có trình duyệt. Bị chính sách chặn: sửa prompt (ghi lại thay đổi) rồi chạy lại, không gửi nguyên prompt cũ.
- Tạo xong nhưng lỗi lúc tải video: lệnh chỉ tải lại, không tạo lại. Hết giờ chờ thì lệnh **có** tạo lại, nên có thể tốn điểm hai lần cho một cảnh; trước khi tự chạy lại tay, thử `--fetch` trước.
- Đã chạy thật: tải video (`--fetch`), đọc trạng thái, tạo video trọn vòng (2026-11-26), đóng/mở lại Brave. **Chưa chạy thật:** tự tạo lại khi Flow báo lỗi thật (mới thử bằng lỗi giả), tạo ảnh, thêm và đổi tài khoản. Clip Flow có dấu ngôi sao của Google ở góc dưới phải.

### 6.1d Gemini web: tạo video bằng lượt trong ngày [chạy thật một phần, 2026-11-27]
Mỗi tài khoản là một profile Brave riêng (`gemini-browser-profile-*` trong `D:\infiniti canvas`, danh sách ở `gemini-driver.json`, mỗi tài khoản một cổng debug từ 9400, tách khỏi Flow). **Người dùng tự thêm và đăng nhập**: canvas → Cài đặt → "Tài khoản Gemini" → Thêm tài khoản → đăng nhập Google → Kiểm tra. Mỗi tài khoản một cửa sổ, mở được nhiều tài khoản cùng lúc.

```
node apps/canvas/desktop/gemini-driver.js --check
node apps/canvas/desktop/gemini-driver.js --make-video --prompt-file canh.txt --image nhan-vat.png --aspect 9:16 --name <slug>_c01
node apps/canvas/desktop/gemini-driver.js --fetch https://gemini.google.com/app/<id> --name <slug>_c01
```

- **Chỉ tạo sau khi người dùng duyệt kịch bản**: mỗi lần gửi tốn một lượt. Chỉ chọn được 16:9 hoặc 9:16, không chọn được số giây và độ phân giải. Video thử ra 720×1280, 10 giây, có tiếng, có dấu ngôi sao ở góc dưới phải.
- Lỗi thì **không tự tạo lại**. Hết giờ chờ hoặc lỗi tải: dùng `--fetch` với địa chỉ cuộc trò chuyện đã in ra. Gemini báo hết hạn mức thì đổi tài khoản khác.
- Gặp captcha, xác minh, điều khoản mới: dừng, để người dùng xử lý. Tự động hoá trang web có rủi ro điều khoản.
- Sắp hết hạn mức, Gemini **làm mờ mục "Tạo video"** (thấy 2026-11-28 khi khung hiện tại đã dùng 78%): driver coi là hết lượt, chưa gửi gì, chuyển tài khoản khác và cho tài khoản đó nghỉ tới giờ đặt lại ở `/usage` (không đọc được thì hết ngày); bấm **Dùng**/**Mở** trên canvas để thử lại. Xem hạn mức mọi tài khoản: `gemini-driver.js --usage` (đọc thật một tài khoản 2026-12-14).
- **AI agent không tạo Gemini qua canvas** (như Flow, người dùng chốt 2026-11-27). Model dưới đây chỉ để người dùng tự bấm tay.
- Canvas: model **Gemini web (tự động)** → `gemini-web-video` (script `apps/canvas/flow-canvas/gemini-video-script.js`).
- **Canvas tạo song song** (2026-11-28, mới thử bằng gửi giả): người dùng bấm nhiều node Gemini thì app chia cho nhiều tài khoản, mỗi tài khoản một cửa sổ Brave và một video; chỉnh số chạy cùng lúc ở Cài đặt → Tài khoản Gemini (mặc định 3). Tài khoản hết lượt thì chuyển việc; captcha hoặc đòi đăng nhập thì dừng tài khoản đó, không gửi lại.
- **Đã chạy thật:** `--make-video` trọn một lệnh (prompt không ảnh, 9:16), tải video bằng `--fetch`. **Chưa thử:** ảnh tham chiếu, 16:9, nhận báo hết hạn mức, đổi tài khoản, tạo từ canvas. Tài khoản thử là gói Pro; hạn mức tài khoản miễn phí (người dùng cho biết 3–4/ngày) chưa kiểm chứng.

### 6.1e Tạo nhiều video một lượt, nhiều cửa sổ Brave [2026-11-27, mới thử bằng tạo giả]
Người dùng đăng nhập tài khoản trong canvas; agent dùng lại profile. Mỗi tài khoản một cửa sổ, một cổng, một việc tại một thời điểm.

```
node apps/canvas/desktop/ai-batch.js jobs.json --source gemini --parallel 3
```

Đã chạy thật (2026-11-27): một video Flow và một video Gemini tạo cùng lúc bằng hai lệnh đơn; tắt rồi mở lại hai cửa sổ, mỗi bên còn 1 tab (`clean-tabs.js`). **Chưa chạy thật:** `ai-batch.js`, hai tài khoản cùng một nguồn song song.

Hạn mức Gemini (đo 2026-11-27, một tài khoản Pro): tính theo mức sử dụng, đặt lại theo khung vài giờ và theo tuần, xem ở `https://gemini.google.com/usage`; không có số video/ngày cố định. Sau 1 video thành công (và 2 yêu cầu lỗi) khung hiện tại báo 19%. Chưa đo tới lúc hết hạn mức.

`jobs.json`: `[{"name":"<slug>_c01","promptFile":"c01.txt","images":["a.png"],"aspect":"9:16","seconds":6}]` (`seconds` chỉ cho Flow). Chạy một lệnh đơn với tài khoản chỉ định: đặt biến `FLOW_ACCOUNT` hoặc `GEMINI_ACCOUNT`.

Kết quả mỗi việc và cách agent xử lý:
- `xong`: dùng tệp trong thư mục xuất.
- `het-luot`: tài khoản dừng, việc tự chuyển sang tài khoản khác.
- `bi-chan` (captcha, "hoạt động bất thường", đăng nhập, chưa có project): tài khoản dừng, việc **không** gửi lại. **Không né, không tự tạo project mới để thử lại**: báo người dùng.
- `sua-prompt` (bị chặn vì prompt/ảnh): agent sửa prompt hoặc đổi ảnh cho đúng chính sách, ghi lại thay đổi, chạy lại riêng việc đó, tối đa 2 lần. Không lách chính sách.
- `loi`, `chua-chay`: xem `detail`. Với Gemini, thử `--fetch` trước khi tạo lại.

### 6.1c Muse: qua canvas (API)
Ảnh và video Muse tạo trên canvas, gọi API muse2api. **Canvas chỉ dùng để tạo ảnh/video cho Muse** (không dùng canvas cho Flow).

Gọi canvas bằng `apps/edit/canvas-tools/cv.py` (`call(tên_tool, input)` tới `127.0.0.1:17371`). Token ở `%USERPROFILE%\.infinite-canvas\canvas-agent.json`, **không bao giờ đọc ra, in ra hay commit**. Tool chính: `canvas_get_state`, `canvas_apply_ops`, `canvas_generate_image|video|audio`, `canvas_create_node`, `canvas_run_generation`, `canvas_delete_nodes` (khoá `ids`). Danh sách đầy đủ: `apps/canvas/app/canvas-agent/src/canvas/schemas.ts`. Kiểm tra nhanh Muse: `apps/edit/canvas-tools/muse.py models|test "prompt"` (cần `MUSE2API_KEY` trong terminal).

Quy tắc tạo clip (đã rút ra khi làm thật, chi tiết ở `docs/apps/HE-THONG-TONG-HOP.md` mục 4.4):
- Clip không lời: thêm "no speech, mouth closed, no talking, no text overlays, no captions, no children".
- Không đưa **trẻ em/bé** vào prompt (Flow chặn). Hình giải phẫu: không máu, không ghê.
- Khoá sản phẩm bằng ảnh tham chiếu thật; chữ nhỏ trên bao bì vẫn dễ lệch, phải kiểm từng clip.
- Clip dùng ảnh tham chiếu thường có **khung 0 giây là ảnh trắng**: cắt ~0,3 s đầu.
- Sinh theo **đợt nhỏ** (3 rồi 5–6 clip). Mỗi clip ~1–2 phút. Không chạy hai tiến trình tạo cùng lúc.
- Đừng thu nhỏ hoặc che cửa sổ Flow khi đang tạo.

### 6.2 Lấy file ra đĩa
Node canvas chỉ giữ link `blob:`. Muốn có file thật: node **"Xuất file"** (`export:folder`, người dùng thêm tay một lần), rồi `canvas_apply_ops` đặt `metadata.exportAll=true` và `metadata.exportRequest` bằng **giá trị mới mỗi lần**. Kết quả ở `exports/` kèm `manifest.json`. Nhận diện file bằng `nodeId`/`order`, **không** bằng tên file. Chi tiết: `apps/canvas/TICH-HOP-EDIT.md`.

### 6.3 Giọng đọc
- Tạo bằng **node âm thanh** trên canvas (model `omnivoice`), nhập lời **thẳng vào ô soạn**. **Không nối node văn bản vào node tạo giọng**: giọng sẽ đọc thừa "Văn bản 1".
- Mã giọng khác nhau theo từng máy (`d00dc307`, `70afd348` là của máy gốc). Dùng giọng người dùng chỉ định; **không đổi giọng khi chưa hỏi**.
- Sau khi có giọng: cắt lặng đầu/cuối, whisper nghe lại để lấy mốc từng chữ, chuẩn âm lượng. VoiceStudio hay chèn âm thừa 0,1–0,2 s ở đầu đoạn.
- Viết lời cho TTS: câu ngắn, số bằng chữ, thuật ngữ khó viết theo cách đọc. Xem `apps/edit/kien-thuc/dao-ly/feedback-viet-loi-thoai-cho-voice.md`.
- **Nhân bản giọng chỉ khi chủ giọng đồng ý.**
- Bạn **không nghe được âm thanh**: chỉ kiểm được nội dung và mốc từ bằng whisper, không kiểm được cảm xúc hay độ khớp.

### 6.4 Làm sạch logo AI (CleanPlate) [chưa kiểm]
Công cụ mã nguồn mở `github.com/dieplai/cleanplate` (MIT, Rust CLI cần ffmpeg) xoá dấu hiển thị mà Veo/Gemini/Nano Banana chèn vào video/ảnh. **Chưa cài, chưa thử trong dự án này**, và chưa biết clip từ Flow (Omni) hay Muse có logo hay không. Chỉ đưa vào quy trình sau khi chạy thử một clip thật và thấy logo. Nó không xoá SynthID/C2PA; nhắc người dùng gắn nhãn nội dung AI theo yêu cầu của nền tảng đăng. Tải công cụ về là việc phải hỏi người dùng trước.

---

## 7. Dựng (edit)

### 7.1 Hai kit After Effects
Điều khiển After Effects qua MCP `after-effects` (`ae_run_script`, `ae_render`, `ae_preview_frame`…). Chi tiết quy trình nằm trong kit. Những bẫy làm hỏng nhiều việc nhất:
- **Không gửi lệnh vào AE khi đang render** (hộp thoại chặn AE). Có hộp thoại trong AE thì mọi lệnh MCP treo: nhờ người dùng bấm OK.
- Mỗi `ae_run_script` giữ dưới ~60 giây; chia nhỏ cảnh lớn.
- `saveFrameToPng` ghi bất đồng bộ: chờ file xuất hiện rồi mới đọc.
- Chữ tiếng Việt phải dùng font có dấu (kiểm bằng `talking-head-ae/tools/fonts_vi.py`).
- Danh sách đầy đủ: `saas-animation/knowledge/07-mcp-va-bay-loi.md`, `talking-head-ae/knowledge/07-bay-loi.md`.

### 7.2 Hệ thống `vf` (ffmpeg, không cần AE)
Chạy từ `apps/edit/`: `python -X utf8 -m vf <lệnh>` (luôn có `-X utf8`). Sửa `projects/<tên>/project.json` rồi `vf check` **sau mỗi lần sửa**, `vf render`. Bảng lệnh và luật dựng đầy đủ ở `apps/edit/CLAUDE.md`. Bẫy: clip nguồn đã dọc và canvas 1080×1920 thì **không** dùng `--vertical`.

### 7.3 CapCut
`vf capcut <project> <tên> --audio none` tạo bản nháp từ một **bản nháp mẫu thật** (`TEMPLATE` trong `apps/edit/vf/capcut.py`, mặc định là bản riêng của chủ repo, **không có trong repo**; xem `docs/getting-started/CAI-DAT.md` mục 6). Không ghi đè bản nháp có sẵn, không sửa khi CapCut đang mở (chỉ sửa bản sao). Zoom chưa mang sang CapCut, track giọng còn thử nghiệm.

### 7.4 B-roll cho talking head [chưa kiểm]
Kit đã có chỗ nhận B-roll: thư mục `assets/broll/`, hàm `T.brollCard`, giai đoạn `broll`, mục "B-roll / thay nền" trong `plan.md`. Việc dùng clip AI từ canvas làm B-roll được `skills/HUONG-DAN-KET-HOP.md` mục 3.3 nêu là điểm ghép giá trị, nhưng **chưa chạy thử trọn vẹn**. Quy tắc: người nói **giới thiệu** ý thì cho thấy mặt; người nói **mô tả hoặc kể ví dụ** thì cho xem hình.

---

## 8. Những việc phải hỏi người dùng trước

- Tạo clip AI số lượng lớn (tốn credit Flow/Muse hoặc lượt Gemini) khi **kịch bản chưa được duyệt**.
- Tải tư liệu từ internet (nhắc kiểm tra bản quyền; ưu tiên Pexels/Pixabay/CC), tải hay cài công cụ ngoài (như CleanPlate).
- Ghi đè bản nháp CapCut, xoá nhiều cảnh cùng lúc, **đổi giọng đọc**.
- **Đẩy lên GitHub** (repo public) hoặc bất kỳ nơi nào bên ngoài.
- Thêm SFX hoặc sửa bản nháp CapCut: người dùng từng chê SFX do AI tự đặt, **đừng tự thêm khi chưa được dạy**. Với kit SaaS, dùng kho SFX và nhạc đã duyệt trong kit.
- Mọi bước cần xử lý captcha, đăng nhập, cookie tài khoản: để người dùng làm. **Không né kiểm tra bot, không đọc hay in token/API key/cookie.**

---

## 9. Nội dung nhạy cảm và bản quyền

- **Y tế, phụ khoa, thực phẩm bảo vệ sức khoẻ**: dùng "hỗ trợ/giúp/góp phần"; bỏ "trị/điều trị/khỏi/nhanh/100%"; không ảnh trước/sau; có dòng "Thực phẩm bảo vệ sức khỏe, không phải thuốc, không có tác dụng thay thế thuốc chữa bệnh". B-roll dùng sơ đồ hoặc minh hoạ, **không hình cơ thể thật**. Liệt kê mọi câu khẳng định sức khoẻ trong báo cáo để người có chuyên môn duyệt. Chưa có danh sách từ cấm chuẩn (xem `talking-head-ae/knowledge/10` và `CON-THIEU.md`).
- Chủ đề nhạy cảm (series Đạo lý tập 7, 8, 16): cần người có chuyên môn xem trước khi đăng. Không dùng số liệu Việt Nam chưa kiểm chứng.
- **Nhạc**: 8 bài Mixkit trong `saas-animation/audio/music/` dùng cho mạng xã hội/quảng cáo online/YouTube, **không dùng cho TV**, không đăng lại công khai.
- **Tài nguyên ví dụ Foodtage** (SFX, meme, clip, font) thuộc tài liệu khoá học: chỉ để học, không dùng cho video thương mại.
- Ảnh/video AI: theo điều khoản của Google Flow / Muse, tài khoản của chính người dùng. Muse2api là cầu nối không chính thức, có rủi ro điều khoản hoặc khoá tài khoản.
- **Giấy phép**: VoiceStudio (ứng dụng cài ngoài trên cổng `:3900`) là AGPL-3.0 của tác giả khác, giữ nguyên LICENSE. Các mô hình giọng có giấy phép riêng.

---

## 10. Giới hạn đã biết

- Không nghe được âm thanh; không đọc được nội dung ảnh/video trong canvas qua API (muốn xem phải xuất file rồi `vf look` hoặc `ae_preview_frame`).
- Chưa có quy trình được duyệt cho nhạc nền talking head và cho SFX tiếng Việt.
- Việc nối giọng Voice Studio vào kit After Effects, và chèn đoạn đồ hoạ SaaS vào video `vf`, **chưa chạy thử trọn vẹn**.
- Talking head mới kiểm chứng với tiếng Anh. Chưa có video tiếng Việt, bộ font Việt, phong cách y tế chuẩn.
- Có chỗ **tài liệu mâu thuẫn**: `apps/edit/kien-thuc/muse-canvas.md` nói thư mục `muse2api` không có `src` và chạy từ `E:\antigravyti\infinite-canvas\muse2api\src`; `apps/canvas/muse2api/INFINITY-STUDIO.md` và `docs/getting-started/CAI-DAT.md` mục 4.6 (cập nhật 2026-11-15, mới hơn) nói `src/` đã nằm trong repo. Tin hai file mới hơn, nhưng kiểm tra thực tế trước khi dựa vào.

---

## 11. Thứ tự đọc khi bắt đầu một việc

1. File này.
2. Xác định **loại video** (mục 4) rồi đọc đúng kit theo bảng ở đó. Chỉ khi người dùng muốn **tạo thể loại mới từ video mẫu** thì đọc `skills/phan-tich-video-mau/` (mục 4.1); làm video thường thì không cần.
3. Cần nguyên liệu AI: mục 6 ở trên, rồi `docs/apps/HE-THONG-TONG-HOP.md` mục 4–5, `apps/canvas/TICH-HOP-EDIT.md`, `apps/edit/kien-thuc/muse-canvas.md`.
4. Cần cài hoặc sửa lỗi môi trường: `docs/getting-started/CAI-DAT.md` (mục 9 là bảng lỗi).
5. Cần ghép các hệ thống với nhau: `skills/HUONG-DAN-KET-HOP.md`.
6. Dòng `vf`/series: `apps/edit/CLAUDE.md`, `apps/edit/kien-thuc/`. Dựng GPU bằng Tool Edit: `apps/tool-edit/HUONG-DAN-SU-DUNG-AI.md`.

## 12. Cách giữ file này đúng

Khi làm xong việc thật hoặc phát hiện bẫy mới: ghi vào **`memory/` của đúng phong cách** (nhật ký, bẫy, ý người dùng), và nếu đã chắc chắn thì vào file kiến thức của kit (`CHANGELOG.md` của SaaS, `CON-THIEU.md` của talking head, `apps/edit/kien-thuc/`), và **cập nhật nhãn [thiết kế]/[chưa kiểm] ở đây khi chúng đã thành thật**. Không ghi điều chưa kiểm chứng như thể đã chạy được. Không ghi token, key, cookie, mật khẩu vào bất kỳ file nào.

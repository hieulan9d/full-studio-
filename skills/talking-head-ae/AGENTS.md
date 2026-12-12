# Talking Head Kit — AI edit video talking head dọc trong After Effects

Thư mục này đủ để một AI nhận **clip người nói (A-roll) + nội dung** và tự edit ra **video talking head dọc
1080×1920** kiểu TikTok/Reels/Shorts. Gồm: chữ hook, phụ đề hiện từng từ, từ khoá to đặt **sau lưng người nói**,
số neon, icon tile, B-roll, thay nền, light leak, SFX. Dựng bằng cách điều khiển **After Effects qua MCP**
(`mcp__after-effects__*`). Phần chuẩn bị clip chạy bằng Python/ffmpeg ngoài AE.

Trả lời người dùng bằng **tiếng Việt**. Ảnh kiểm tra là để AI tự xem, không gửi vào chat trừ khi được hỏi.

## Đọc trước (theo thứ tự)

0a. **`PHONG-CACH.md`**: tóm tắt phong cách (bảng biến thể A/B/C/v3, dấu hiệu, con số chuẩn, thứ cần tránh). Rồi **`memory/README.md`** và 4 file trong đó (ý người dùng, lỗi đã gặp, cách làm tốt, nhật ký): đọc trước khi làm, ghi sau khi làm.

0b. **`CON-THIEU.md`**: những gì kit chưa có hoặc chưa kiểm tra, kèm cách xử lý tạm. Máy chưa cài gì thì đọc `knowledge/00-cai-dat.md` (cầu nối MCP với AE, extension Claude Bridge, Python, font).
1. `knowledge/01-the-loai.md`: talking head là gì, luật khi nào hiện mặt người và khi nào hiện đồ hoạ, nhịp, ba nguồn đã học.
2. `knowledge/02-quy-trinh.md`: **quy trình từng bước, lệnh cụ thể**. Đây là xương sống.
3. `knowledge/07-bay-loi.md`: **bắt buộc**. Các lỗi đã gặp khi điều khiển AE bằng script. Mỗi lỗi từng tốn hàng chục phút.
4. `examples/foodtage/`: ví dụ hoàn chỉnh gồm clip gốc, video mẫu, script dựng và kết quả render. Hãy chép từ đây.
5. Đọc khi cần:
   - `03-thu-vien-hieu-ung.md`: danh mục khối hiệu ứng, kèm thông số và hàm `T.*`.
   - `04-chuan-bi-clip.md`: phiên âm, cắt lặng, tách người.
   - `05-am-thanh.md`: SFX và chuẩn hoá âm lượng.
   - `06-phan-tich-video-mau.md`: cách bóc một video tham chiếu.
   - `08-qc.md`: kiểm tra chất lượng.
   - `09-vi-du-foodtage.md`: phân tích từng giây của ví dụ.
   - `10-tieng-viet-va-nganh-nhay-cam.md`: font tiếng Việt, nội dung y tế và phụ khoa.
   - `13-vi-du-bojomi.md`: **ví dụ tiếng Việt đã dựng và render** (giới thiệu sản phẩm, màu thương hiệu, B-roll 9:16, bảng thành phần). Mã mẫu: `examples/bojomi/`.
   - `14-luat-nhip-va-sfx.md`: **luật nhịp + SFX** (mật độ tối thiểu, tìm điểm nhấn, bảng điểm nhấn → SFX → hiệu ứng). Đọc trước khi lập plan.
   - `12-hook.md`: **luật làm hook** (chữ kèm hình trong 3–5 s đầu, công thức lời, cách đo). Plan phải có mục Hook.
   - `11-vi-du-hook-mo-dau-viet.md`: **ví dụ tiếng Việt thứ hai** (chuyên gia, tối-xanh, không phụ đề từng từ, chia đôi màn hình, nháy trắng, B-roll thẻ dọc). Bảng cảnh + luật + chỗ chưa đo.

## Cấu trúc

```
AGENTS.md               hướng dẫn cho AI (file này; `CLAUDE.md` cũ chỉ trỏ sang đây nên đã bỏ)
PHONG-CACH.md           tóm tắt phong cách (đọc đầu tiên)
memory/                 kinh nghiệm sống: ý người dùng, lỗi, cách làm tốt, nhật ký (đọc trước, ghi sau)
CON-THIEU.md            những gì còn thiếu hoặc chưa kiểm tra (người dùng cập nhật dần)
ae-bridge/              cầu nối MCP với After Effects: server Node + extension CEP "Claude Bridge" (cài: knowledge/00)
knowledge/              kiến thức 00–10
lib/saas-lib.jsx        thư viện nền H.* (text, shape, keyframe/ease, effect, comp)
lib/th-lib.jsx          thư viện talking head T.* (nền + matte + zoom, từ khoá, số, phụ đề, tile, B-roll, nền vòng, leak, SFX)
tools/v3/               script biến thể v3 Dược sĩ (render Python/Pillow/ffmpeg, trộn âm, xuất CapCut)
tools/                  prep.sh, transcribe.py, cut_silence.py, matte.py, caption_groups.py,
                        sfx_match.py, fonts_vi.py, sheet.sh, compare.sh, models/ (mô hình tách người)
templates/              brief.md, plan.md, report.md
examples/bojomi/        ví dụ tiếng Việt: build.src.jsx, plan.md, report.md, gen_broll_muse.py
examples/foodtage/      ví dụ đầy đủ (assets, media, ref/video-mau.mp4, build.jsx, result/foodtage_v1.mp4)
```

## Đầu vào của một video mới

`projects/<slug>/` (tạo cạnh kit hoặc trong kit):
- `brief.md` theo `templates/brief.md`: nền tảng, thời lượng, phong cách, thương hiệu, nội dung, điều cấm.
- `assets/`: `raw.mp4` (clip người nói, bắt buộc), `ref.mp4` (video mẫu phong cách, nên có), `broll/`, `icons/`,
  `logos/`, `sfx/`, `fonts/`, `leaks/`. Thiếu SFX/leak thì dùng bộ trong `examples/foodtage/assets/`.

Đầu ra ở `projects/<khách>/<ngày>_<slug>/` (trong Full Studio; chạy độc lập ngoài Full Studio thì `output/<slug>/` cạnh kit): `aroll/` (clip đã chuẩn bị), `<slug>.aep`, `check/` (ảnh kiểm tra), `<slug>_vN.mp4`, `report.md`.

## Quy trình tóm tắt (chi tiết: knowledge/02)

1. **Môi trường**: `ae_status` phải có `bridge`. Kiểm tra font có dấu Việt: `python tools/fonts_vi.py <thư mục font>`.
2. **Chuẩn bị clip**: `bash tools/prep.sh assets/raw.mp4 output/<slug>/aroll --lang vi`, cho ra transcript từng từ, clip đã cắt lặng và matte người.
3. **Phân tích mẫu** (nếu có `ref.mp4`): `tools/sheet.sh`, transcript, `tools/sfx_match.py`. Viết `ref-notes.md` (bảng từng giây).
4. **Kế hoạch** `plan.md` theo `templates/plan.md`: mỗi câu là một dòng, ghi khối hiệu ứng, mốc vào/ra, chữ hiện. **Có mục Hook (knowledge/12): 2–3 phương án, mỗi từ khoá kèm hình minh hoạ và nguồn hình.** **Gửi người dùng duyệt một lần.**
5. **Dựng**: chép `examples/foodtage/build.jsx` vào `projects/<slug>/build.jsx`, thay khối `DATA`, chạy từng giai đoạn
   (mỗi giai đoạn một `ae_run_script`). Sau mỗi giai đoạn: `H.saveFrames` rồi `tools/compare.sh`, xem và sửa ngay.
6. **Render** `ae_render`. **Không gửi lệnh nào vào AE trong lúc render.** Sau đó chuẩn hoá −14 LUFS bằng 2 lượt `loudnorm` (knowledge/05).
7. **QC + report**: contact sheet, so với mẫu, `report.md`. Báo người dùng.

## Luật dựng (chi tiết: knowledge/03, 07)

- Mọi keyframe đặt theo **mốc từ trong transcript** (giây), không đặt theo cảm giác.
- Chuyển động bằng keyframe. Expression chỉ dùng cho `loopOut()` (icon, vệt sáng chạy vòng).
- Chữ hoặc vật "sau lưng người": đặt giữa `BG_Plate` và `MATTE_Person` (`T.behind`). Matte do `tools/matte.py` tạo, vì Roto Brush không gọi được bằng script.
- **Không dùng effect Glow** cho chữ màu (làm trắng xoá màu). Dùng `T.glow` (2 Drop Shadow cùng màu).
- Không bọc giai đoạn trong `beginUndoGroup`. Hàm chạy giai đoạn trả **số hoặc chuỗi**, không trả mảng.
- Font phải có dấu tiếng Việt nếu chữ là tiếng Việt.
- Mỗi lần sửa đều xuất khung so với mẫu. Không dựng xong hết rồi mới xem.

## Dừng và hỏi người dùng chỉ khi

- `ae_status` không trả lời, hoặc AE có hộp thoại: nhờ họ bấm OK và cho biết nội dung.
- Thiếu `raw.mp4`, hoặc brief thiếu thông tin bắt buộc (nền tảng, thời lượng, ngành hàng): hỏi một lần, gộp mọi câu.
- Duyệt `plan.md` (một lần, trước khi dựng).
- Nội dung có rủi ro pháp lý hoặc kiểm duyệt (y tế, sản phẩm, so sánh đối thủ): nêu rủi ro, đề xuất cách nói an toàn.

## Biến thể v3 Dược sĩ (gộp từ skill `talking-head-v3`, 2026-12-12)
Video tư vấn sản phẩm kiểu Dược sĩ/Chuyên gia (BOJOMI v3, LT PLUS v3) dựng **không qua After Effects** (Python + Pillow + NumPy + ffmpeg + RVM). Quy trình 7 bước: `knowledge/bien-the-v3-duoc-si.md`; script: `tools/v3/`. Dùng chung `tools/transcribe.py`, `tools/matte.py` của kit.

## Yêu cầu môi trường (từ README cũ)
| Thứ | Bắt buộc | Ghi chú |
|---|---|---|
| After Effects 2024+ | có (biến thể A/B/C) | đã dùng 2026 (26.0) |
| MCP điều khiển AE (`ae_run_script`, `ae_render`, …) | có | **đã kèm trong `ae-bridge/`**: server Node + extension "Claude Bridge". Cài theo `knowledge/00-cai-dat.md` |
| Node.js ≥ 18 | có | để chạy `ae-bridge` |
| Shell + Python 3.10+ + ffmpeg | có | `pip install -r tools/requirements.txt` |
| GPU NVIDIA | nên có | phiên âm và tách người nhanh hơn 4–10 lần |
| Đọc ảnh | có | để so khung với mẫu |

AI không điều khiển được AE vẫn dùng được: chuẩn bị clip (`tools/`), phân tích mẫu, lập plan (knowledge/02 bước 1–4), tham khảo công thức để dựng bằng công cụ khác; biến thể v3 không cần AE.

Cấu trúc thêm (README cũ): `knowledge/nguon/` ghi chép gốc khi học 3 video hướng dẫn; `lib/` có `saas-lib.jsx` là shim trỏ `../../../assets/ae-lib/` (không di chuyển `lib/`); dung lượng khoảng 220 MB, phần lớn là `examples/foodtage/` (clip gốc 4K, kết quả, video mẫu, SFX). `apps/tool-edit/scripts/*` trỏ `examples/foodtage/`: không đổi chỗ.

## Bắt đầu một video mới (README cũ)
1. Tạo thư mục dự án (`projects/<khách>/<ngày>_<slug>/`) có `assets/`, bỏ `raw.mp4` vào (thêm `ref.mp4` nếu có video mẫu phong cách).
2. Viết `brief.md` theo `templates/brief.md`.
3. Nói với AI: "Đọc AGENTS.md rồi làm video `<slug>`". AI gửi plan để duyệt một lần, sau đó tự dựng và render.

## Trạng thái kiểm chứng (README cũ)
| Phần | Trạng thái |
|---|---|
| `ae-bridge/` (bản chép, cài mới bằng `npm ci`) | `npm run check`: 13 tool ok, MCP bắt tay ok |
| tools/ (prep, transcribe, cut_silence, matte, caption_groups, compare, sheet, sfx_match) | đã chạy thật |
| Ví dụ Foodtage dựng bằng `build-v1-verified.jsx` → `result/foodtage_v1.mp4` | đã render thật |
| `lib/th-lib.jsx` + `examples/foodtage/build.jsx` (bản tách thư viện) | đã chạy lại trong AE: 8 giai đoạn không lỗi, 144 layer, khung giống hệt v1 (`check/L_cmp.jpg`) |
| Công thức Callaway, minimal premium (knowledge/03 B, C) | chỉ có trên giấy |
| Video tiếng Việt (font Việt, phong cách y tế) | đã làm Bojomi (xem `CON-THIEU.md` A2) |

`CON-THIEU.md` giữ ở gốc kit (danh sách chưa kiểm chứng, người dùng cập nhật dần, và `CLAUDE.md` gốc repo trỏ thẳng tới đây).

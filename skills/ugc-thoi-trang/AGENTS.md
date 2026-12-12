# AGENTS: UGC AI một cú máy (thời trang / sản phẩm)

Đọc `PHONG-CACH.md` (công thức lời, prompt clip, âm thanh, QC) và `memory/` trước. Đặc điểm phân tích mẫu: `knowledge/ref-notes.md`.
Đầu ra: `projects/<khách>/<ngày>_<slug>/` (trong Full Studio; chạy độc lập ngoài Full Studio thì `output/<slug>/` cạnh skill).

## Quy trình cho subagent
`content` (lời + bảng hành động theo giây + số clip: **1–2 clip Omni**, chờ duyệt) → `tao-asset` (giọng, clip, xuất file) →
`edit` (ghép, cắt lặng, chuẩn âm; `vf` hoặc ffmpeg). Nếu cần phụ đề: dùng kit `talking-head-ae` (khác thể loại, mẫu gốc **không** có phụ đề).

## 6b. Bài học từ lần chạy thử đầu (2026-11-15) — người dùng xác nhận "ổn"
Chạy thật: ảnh mẫu → 1 clip `flow::flow-omni-1.2-flash` (9:16, 15 s, 720×1280) → giọng Voice Studio → ghép ffmpeg → `output/ugc-thu/ugc_thu_v1.mp4` (1080×1920, 30 fps, 13 s).
1. **Flow chặn prompt có chữ về tuổi/giới tính** ("young", "woman", "adult … in her twenties", "no children"): báo "trẻ vị thành niên", 2 lần liền (credit được hoàn). Prompt chỉ gọi **"the fashion model from the reference image"**, không nêu tuổi/giới/trẻ em → qua. Đừng thêm "no children".
2. **Kết nối canvas**: agent (cổng 17371) chạy nhưng gọi tool lỗi 500 "không có canvas kết nối" tới khi người dùng **tự dán Connection token** vào panel Agent và bấm Connect (tự khám phá token không chạy được). AI không được nhập token. Kiểm bằng `canvas_get_state` trước khi sinh.
3. **Lấy file ra đĩa**: node "Xuất file" phải **nối từ node video** (`canvas_connect_nodes`), rồi `canvas_apply_ops` đặt `exportRequest` giá trị mới. File ra ở `fullstudio/canvas/exports/` (không phải `E:\...` như tài liệu cũ).
4. **Omni vẫn trả kênh âm thanh** dù `generateAudio:"false"` (mean −26,9 dB). Bỏ bằng `-an`/không map, chỉ dùng giọng mình.
5. **Omni không theo sát từng mốc giây trong prompt**, nhưng hành động đại ý đúng (vẫy tay, kéo vạt, tay vào túi/chống hông, vẫy kết). Miệng cử động tự do, không khớp lời: nên dùng cho lời voice-over, đừng hứa khớp môi.
6. Giọng: Voice Studio máy này chỉ có `demo0001` (Demo Voice) + alias OpenAI; **không có "Adam"**. `POST /v1/audio/speech` (model `tts-1`, voice `demo0001`, wav) chạy được: 50 từ → ~11,8 s. Whisper của Voice Studio trả mốc từng từ **sai** (từ cuối ở 4,2 s trên file 11,4 s) → chỉ dùng để kiểm lời, không dùng căn giờ.
7. **Công thức ghép đã chạy**: video giữ 0–13 s, scale lanczos 1080×1920, 30 fps; giọng trễ 0,3 s, `loudnorm` I=−14, đệm im lặng tới 13 s (đuôi ~1,3 s cho cử chỉ vẫy cuối).
8. Thời gian: tạo clip ~2 phút; mỗi lần bị chặn tốn ~1 phút.


## Việc phải hỏi người dùng
- Kết nối canvas cần người dùng tự dán Connection token (AI không được nhập), xem 6b mục 2.
- Duyệt lời và bảng hành động trước khi tạo clip (bước `content` dừng chờ).

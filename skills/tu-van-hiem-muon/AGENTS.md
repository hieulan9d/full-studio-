# Cách làm video: Tư vấn hiếm muộn

Gộp từ skill `video-tu-van-hiem-muon` (GĐ2, 2026-12-12). **Nơi nào `PHONG-CACH.md` và file này khác nhau, theo file này** vì nó phản ánh cách người dùng đã chốt sau khi làm thật 16 video (2026-11-26). Đọc `memory/` trước khi làm.

## Người dùng đã chốt
- Người dẫn AI từ ảnh người dùng đưa (`<thư mục dự án>/ref/nguoi-dan.jpg`): áo blazer xanh đậm, bàn trắng. Hồ sơ: `knowledge/NGUOI-DAN.md`.
- Flow tạo **liền một lần** người dẫn + nền động + hình minh hoạ. Không tạo ảnh nền riêng, không tách nền.
- Flow **không vẽ chữ**. Thẻ hook và phụ đề chèn lúc dựng.
- Có SFX nhẹ, ít, tiếng phổ thông (chỉ pop và ting, không whoosh; chốt 2026-12-02); nhanh **1,1×**; cắt hết khoảng nghỉ.
- Kiểu đồ hoạ duyệt 2026-11-27 (theo mẫu HTPM ngắn): thẻ hook vàng + 2 ô hình, chữ chốt lớn, thẻ ảnh hai bên đầu, dải ngày, thẻ mời bình luận, phụ đề tô vàng.
- Hiệu ứng chữ duyệt 2026-11-27 (`tools/hieu_ung.py`): bật phóng, thẻ trượt từ hai bên, vệt sáng quét, hạt lấp lánh, sóng chấm sau chữ chốt, phụ đề phóng nhoè, từ chưa đọc tô xám.
- **Giữ nguyên nền AI của clip**: không thay nền, không tách người ghép nền, không làm tối hay làm mờ nền.
- Chưa có: tên cho chữ ký, nhạc nền. Đừng tự đặt.

## Ai làm gì
**Người dùng bấm tạo trên Flow. AI lo kịch bản, prompt, tải về, dựng, kiểm.**
Lý do: gửi lệnh tạo bằng script đã bị Flow báo "hoạt động bất thường" nhiều lần (sau chừng 20 clip liên tục, có lần chỉ sau 4 clip), tài khoản có nguy cơ bị khoá. Không chạy tạo tự động, không thử lại, không giả thao tác người, kể cả khi được giục. Tài liệu chung của dự án còn ghi AI tạo trực tiếp trên Brave; với loạt video này hãy nói rõ rủi ro trên và dùng cách tạo tay.

## Quy trình
Mỗi loạt là một thư mục dự án `projects/<khách>/<ngày>_<slug>/` (trong Full Studio, xem `projects/README.md`; chạy độc lập ngoài Full Studio thì `output/<slug>/` cạnh skill) có `kich_ban.py`. Truyền thư mục đó làm `<du_an>`. Mẫu đầy đủ cũ: loạt `hiem-muon-lo` (video 08 là mẫu `DO_HOA`).
`S=skills/tu-van-hiem-muon/tools/hiem_muon.py` (từ gốc Full Studio)

1. Viết kịch bản theo `knowledge/kich-ban-va-prompt.md` (đọc trước khi viết), kèm `DO_HOA` cho từng video trong `kich_ban.py` (cách khai báo ở đầu `tools/do_hoa.py`).
2. `python -X utf8 -B $S <du_an> kiem`, sửa cảnh báo.
3. Đưa bản kịch bản kèm **số clip**, **mọi chữ trên thẻ** (lệnh `kiem` in ra) và các câu khẳng định sức khoẻ cho người dùng duyệt. Chưa duyệt thì chưa đưa prompt: mỗi clip tốn điểm của họ.
4. `... <du_an> prompt` rồi đưa `tao-tay/prompts.html` (có nút chép).
5. Người dùng tạo xong video đầu tiên (5 clip) thì dựng và cho xem trước khi họ tạo tiếp.
6. `... <du_an> nhap <N>`: tải N video mới nhất từ tab Flow đang mở trên Brave (cổng 9333), tự xếp theo lời, dựng video đủ clip. Người dùng có làm việc khác trong cùng project thì tăng N. Hoặc họ tự đặt tệp `<id>/clip1.mp4…` rồi `... <du_an> dung`.
7. Kiểm theo `knowledge/kiem-va-bao-cao.md`.
8. Ghi một dòng vào `memory/nhat-ky-video.md`, bẫy mới vào `memory/loi-da-gap.md`.

**Không bao giờ gõ lại prompt theo trí nhớ.** Đã từng đưa nhầm lời cho người dùng và họ mất điểm tạo. Prompt chỉ lấy từ tệp sinh ở bước 4.

## Script làm sẵn khi dựng (`tools/`)
Nghe lại bằng whisper `large-v3-turbo` (CPU, khoảng 1–2 phút/video), chữ lấy từ kịch bản; giữ đúng đoạn có lời kịch bản (bỏ lời Flow chế thêm); xen phóng 1.0/1.08; thẻ hook vàng 2,2–4 s tâm y=1345; phụ đề y=1400, từ đang đọc vàng `#ffde00`; thẻ và dải ngày ở y=56, hiện theo cụm từ và giữ đến hết clip; SFX từ kho dùng chung `skills/_shared/audio/sfx` (riêng `ting` ở `assets/sfx`); 1080×1920, 24 fps; video 32–39 s. Độ to chỉnh về −14,4 LUFS. Video không khai `DO_HOA` chỉ có hook và phụ đề.
Cần: ffmpeg, node, Pillow, numpy, faster-whisper đã tải model, font Segoe UI Black Italic.
Tệp: `hiem_muon.py` (lệnh chính), `do_hoa.py` (đồ hoạ, icon ở `assets/icon`), `hieu_ung.py` (hiệu ứng chữ), `flow-tai.js` (tải clip từ tab Flow), `flowgen.js`.

# Phim trường AI one-take: quy trình

## Đọc trước
1. `PHONG-CACH.md`  2. `memory/` (README rồi các file)  3. `knowledge/bai-hoc.md` (bắt buộc), `knowledge/prompt-mau.md` (khi viết prompt)
4. Cách gọi canvas/Flow: `apps/canvas/CLAUDE.md` mục 2, 3, 8.3, 8.4.

## Ngân sách (hỏi trước, luôn luôn)
- Ảnh Flow (`flow::flow-nano-banana-3`) không tốn credit: sửa ảnh tới khi đúng hết rồi mới làm video.
- Video Flow (`flow::flow-omni-1.2-flash`, 15 s, 720p) tốn credit: chốt **số lần tạo video** với người dùng trước (thường = số đoạn + 1–2 dự phòng). Hết số đã duyệt thì dừng, hỏi thêm. Không tự tạo đoạn chưa được duyệt.

## Quy trình

### Bước 1. Kịch bản và chia đoạn (dừng chờ duyệt)
- Viết kịch bản + thoại tiếng Việt, rồi chia đoạn theo luật **một clip một việc**:
  - Đoạn **thoại**: máy đứng yên (locked-off), ≤ 3 câu ngắn trong 15 s.
  - Đoạn **di chuyển**: máy theo sau lưng, không thoại (khóc, thở được).
  - Đoạn **vào phòng / đóng cửa**: không bắt Flow diễn "người vào rồi đóng cửa" ở giây đầu một clip mới; để nó nằm cuối đoạn di chuyển, đoạn sau bắt đầu khi cửa **đã đóng**.
- Ghi bảng đoạn: số đoạn, khung đầu lấy từ đâu, khung cuối lấy từ đâu, thoại, thời lượng.
- Báo người dùng số ảnh (miễn phí) và số lần tạo video. **Dừng chờ duyệt.**

### Bước 2. Bản đồ nhà + bảng đồ vật
- Tạo bản đồ cutaway 3D không trần (Bắc ở trên, không người). Sửa tới khi mọi cửa dẫn tới đúng chỗ (cửa phải mở vào phòng có thật).
- Điền `templates/bang-do-vat.md`: từng phòng, từng bức tường, từng đồ vật **kể cả đồ trên bàn** và chữ "KHÔNG có" (không tranh, không máy lạnh). Đây là đoạn chép nguyên vào **mọi** prompt (hoặc `fixedStructure` của node `ai-set:studio`).

### Bước 3. Ảnh chuẩn khu vực (miễn phí, làm kỹ)
- Liệt kê **mọi hướng máy sẽ nhìn**, kể cả góc **nhìn xuyên vòm/cửa** và góc **vừa bước qua vòm**.
- Mỗi hướng một ảnh chuẩn, tạo từ bản đồ + bảng đồ vật. Ảnh sau tạo bằng *Edit* ảnh trước khi hai góc thấy chung đồ vật.
- **Ghép xuyên vòm:** khung có vòm/cửa nhìn sang phòng khác thì sửa phần trong vòm bằng ảnh chuẩn phòng đó ("Edit: the view through the arch must show exactly <ảnh chuẩn>").
- Cho người dùng duyệt bộ ảnh chuẩn (xem nhanh bằng lưới). Đặt tiêu đề node theo zone (`Chuẩn | phong-khach | nhin-Bac`).

### Bước 4. Nhân vật
- Ảnh tờ nhân vật (mặt trước, nghiêng, toàn thân, đúng trang phục). Nhân vật xuất hiện giữa clip mà không có trong khung đầu thì **phải** có trong khung cuối (Flow vẽ người khác nếu không).

### Bước 5. Khung đầu/cuối và tạo video, từng đoạn nối tiếp
- Đoạn 1: khung đầu = ảnh chuẩn + nhân vật (Edit).
- Đoạn k>1: khung đầu = **khung cuối thật của video đoạn k-1** (`tools/khung.py last`), đã xóa sao. Không dùng ảnh vẽ lại.
- Khung cuối (khi máy đi sang vùng mới hoặc có người mới vào): Edit từ ảnh chuẩn vùng đó, đặt người đúng tư thế kết thúc.
- Đưa khung lên canvas: `tools/khung.py serve <png>` → chép vào `apps/canvas/app/web/dist/tmp-frames/`, rồi `canvas_apply_ops` add_node image `metadata.content = http://127.0.0.1:3100/tmp-frames/<file>`.
- Gọi `canvas_generate_video`: `flow::flow-omni-1.2-flash`, `videoMode: "frames"`, `seconds: "15"`, `count: 1`, `referenceNodeIds: [đầu]` hoặc `[đầu, cuối]`. Prompt theo `knowledge/prompt-mau.md`.
- Làm **tuần tự**: đoạn sau cần khung cuối thật của đoạn trước. QC xong đoạn này mới tạo đoạn sau.

### Bước 6. QC từng đoạn (ngay khi có video)
`python -X utf8 tools/qc_clip.py <video.mp4> <thư-mục-ra> [--ref-prev <video-trước.mp4>]`
- Cú cắt: độ chênh khung > ~15 là cắt (đi bộ nhanh ≤ ~11). Có cắt → xác định giây, dùng đoạn trước chỗ cắt hoặc làm lại.
- Thoại: whisper `large-v3` có mốc từng từ, so với kịch bản từng chữ. (Whisper bịa "subscribe…" trên đoạn chỉ có tiếng khóc: bỏ qua.)
- Nhìn `sheet.jpg` (1 fps) và đối chiếu **bảng đồ vật từng món**, không chỉ cửa/tivi/sofa. Soi rìa khung (tranh hay mọc ở mép tường mới lộ).
- Ghi kết quả vào bảng đoạn: dùng từ giây nào tới giây nào.

### Bước 7. Ghép và xóa sao
- Viết `ghep.json` (mẫu `templates/ghep.json`): danh sách đoạn + điểm cắt.
- `python -X utf8 tools/ghep.py ghep.json` → ghép, xóa sao Gemini (delogo), đo độ chênh tại mọi điểm nối và in cú cắt lớn nhất.
- Mỗi điểm nối phải ≤ ~3. Cú cắt còn lại nào thì phải là cắt theo động tác và **báo người dùng**.

### Bước 8. Giao và ghi nhớ
- Gửi file, bảng diễn biến theo giây, những gì đã kiểm, **lỗi còn lại nói thẳng**, số lần tạo video đã dùng.
- Ghi `memory/nhat-ky-video.md` một dòng; bẫy mới vào `memory/loi-da-gap.md`; lời chê/khen vào `memory/y-nguoi-dung.md`.

## Đầu ra
`E:\XUAT-VIDEO\AI\projects\<slug>\<slug>_vN.mp4` (tăng N mỗi bản sửa, không ghi đè). Dự án khách: `projects/<khách>/<ngày>_<slug>/`.

## Phải hỏi người dùng
- Kịch bản, bảng đoạn, số lần tạo video (trước khi tốn credit), mỗi lần vượt số đã duyệt.
- Bộ ảnh chuẩn khu vực và nhân vật trước khi làm video.
- Xóa `dist/tmp-frames/` (node canvas trỏ vào đó sẽ mất ảnh).

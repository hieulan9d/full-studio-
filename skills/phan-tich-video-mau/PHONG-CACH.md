# Phân tích video mẫu (skill công cụ tạo kit mới)

Không phải thể loại video: đây là quy trình **xem, đo, ghi lại** một video mẫu để dựng lại giống (hoặc biến thành kit mới trong `skills/<tên>/`).
- Chỉ dùng khi người dùng muốn thêm thể loại mới / học phong cách từ video mẫu / hỏi "video này làm thế nào". Làm video thường thì không cần.
- 4 mức giống (1 phong cách, 2 cấu trúc + nhịp, 3 bám từng cảnh [mặc định], 4 gần từng khung).
- Luồng: thu thập → `tools/refkit.py analyze` → xem 4 lượt → đo chi tiết → viết `ref-notes.md` → dựng + so sánh lặp.
- Mọi kết luận về màu, cỡ, nhịp, ease phải đến từ số đo. Quy trình chi tiết, 12 lớp quan sát, bẫy, bản quyền, mẫu phiếu: `AGENTS.md`.
- Công cụ: `tools/refkit.py` (cần ffmpeg, numpy, opencv-python; tuỳ chọn faster-whisper). Cách dùng: `tools/README.md`.

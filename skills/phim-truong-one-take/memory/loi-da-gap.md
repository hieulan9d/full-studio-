# Lỗi đã gặp

Chi tiết và cách tránh: `knowledge/bai-hoc.md`. Tóm tắt:
- 2026-12-12: một phòng bị vẽ 3 phiên bản (qua vòm / ảnh chuẩn / Flow tự bịa) → bàn trà thấy trước, vào trong lại thấy tivi, khay ly lúc có lúc không, kệ mọc thêm.
- 2026-12-12: "vào phòng rồi đóng cửa" ở đầu clip → người đứng ngoài đóng cửa rồi biến mất (2/2 lần).
- 2026-12-12: thoại + di chuyển trong một clip → Flow tự chèn 2 cú cắt.
- 2026-12-12: máy lùi/lia ra tường mới → tranh, máy lạnh mọc thêm.
- 2026-12-12: tạo đoạn chưa được duyệt (người dùng chỉ nói "làm Đ1") — không được lặp lại.
- 2026-12-14 (thử node Phim trường): prompt bản đồ mặc định "~80°" ra ảnh nghiêng 45° kiểu isometric → toạ độ, yaw sai. Đã đổi prompt mặc định sang nhìn thẳng 90°; vẫn soi bản đồ trước khi đặt camera.
- 2026-12-14: Flow trả lại chính ảnh "bản đồ có nón camera" làm ảnh góc máy (gửi 4 ảnh tham chiếu). Đã sửa driver + plugin; vẫn mở xem từng ảnh góc máy trước khi làm video.
- 2026-12-14: gửi `aiSetRequest` chỉ 1 camera → các camera khác bị xoá khỏi node. Luôn gửi đủ danh sách camera.
- 15/12: lọc ảnh Flow ở lớp trang theo 'ảnh hiện trước ô NN%' nuốt luôn ảnh kết quả (canvas chờ mãi). Lọc ảnh tham chiếu ở flow-driver.js (so byte/ảnh thu nhỏ). canvas_get_state có thể trả bản cũ: đọc aiSetResult qua phần trả về của canvas_apply_ops.

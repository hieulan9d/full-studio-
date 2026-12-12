# Đo SAU (src, API mới) — ai-set generateParallelCameraViews

- Nguồn: `E:\antigravyti\full studio\canvas\app\plugins\canvas\ai-set\src`
- Provider giả trễ cố định 300 ms; bản đồ giả 16:9; 4 camera; 2026-12-12T03:32:05.769Z
- Provider GIẢ, trễ cố định 300ms (ca f: C2=900ms). Không có mạng/model thật; chất lượng ảnh KHÔNG được đo. Thời gian là đồng hồ thật của Node (±~10ms), chưa gồm thời gian vẽ canvas thật của trình duyệt (stub no-op) nên 'prep' bị đánh giá thấp.
- Không công bố % tăng tốc; chất lượng hình ảnh mới chưa được xác nhận.

| luot | mo_ta | firstImageMs | totalMs | generateCalls | reused | lyTuong_calls | lan_goi_moi_goc | nodes_anh_tren_canvas | maxInFlight | mat_chinh_sua_keo | yaw_sau_khi_ket_thuc | so_anh_thanh_cong | loi |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| a | Lần đầu, sinh tất cả 4 góc | 330 | 332 | 4 | 0 | 4 | — | — | — | — | — | — | — |
| b | Bấm sinh tất cả lần nữa, không đổi gì | — | 1 | 0 | 4 | 0 | — | — | — | — | — | — | — |
| c | Chỉ sửa C2 (yaw+action) rồi sinh tất cả | 324 | 324 | 1 | 3 | 1 | 0/1/0/0 | 4 | — | — | — | — | — |
| d | Bấm sinh tất cả 2 lần liên tiếp khi đang sinh (cùng đầu vào) | — | 328 | 4 | 0 | 4 | — | 4 | 4 | — | — | — | — |
| e | Kéo C1 (yaw 45→200) khi ảnh cũ đang sinh | — | — | — | — | — | — | — | — | false | 200 | — | — |
| f | C2 chậm 900ms, C3 lỗi, C1+C4 300ms ok | 326 | 919 | 4 | — | — | — | — | — | — | — | 3 | C3:LOI_GIA_LAP_C3 |
| g | Chỉ đổi lời thoại rồi sinh tất cả | — | 0 | 0 | 4 | 0 | — | — | — | — | — | — | — |
| h | Xem nhanh (buildQuickViewSheet) | — | 31 | 0 | — | 0 | — | — | — | — | — | — | — |

Ghi chú từng ca:
- (d) bấm đúp được gộp theo khóa: nodes ảnh = 4, 4 lời gọi
- (e) mat_chinh_sua_keo=false: yaw kéo giữ nguyên; ảnh muộn của C1 vào previousViewNodeIds, không gắn làm view hiện hành
- (f) firstImageMs ≈ 300 (ảnh nhanh hiện sớm), totalMs ≈ 900 (chờ góc chậm); ảnh ok còn khi kết thúc

Cách đọc: firstImageMs = từ lúc bấm tới applyOps đầu tiên mang ảnh; generateCalls = số lần ctx.ai.generateImage; reused = số góc dùng lại không gọi model; lyTuong_calls = số lời gọi tối thiểu cần thiết.

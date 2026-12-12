# Đo TRƯỚC (backup-src, API cũ) — ai-set generateParallelCameraViews

- Nguồn: `E:\antigravyti\full studio\docs\team-phim-truong-p0p1\backup-src`
- Provider giả trễ cố định 300 ms; bản đồ giả 16:9; 4 camera; 2026-12-12T03:22:00.851Z
- Provider GIẢ, trễ cố định 300ms (ca f: C2=900ms). Không có mạng/model thật; chất lượng ảnh KHÔNG được đo. Thời gian là đồng hồ thật của Node (±~10ms), chưa gồm thời gian vẽ canvas thật của trình duyệt (stub no-op) nên 'prep' bị đánh giá thấp.
- Không công bố % tăng tốc; chất lượng hình ảnh mới chưa được xác nhận.

| luot | mo_ta | firstImageMs | totalMs | generateCalls | reused | lyTuong_calls | lan_goi_moi_goc | nodes_anh_tren_canvas | maxInFlight | mat_chinh_sua_keo | yaw_sau_khi_ket_thuc | so_anh_thanh_cong | loi |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| a | Lần đầu, sinh tất cả 4 góc | 348 | 348 | 4 | 0 | 4 | — | — | — | — | — | — | — |
| b | Bấm sinh tất cả lần nữa, không đổi gì | 359 | 359 | 4 | 0 | 0 | — | — | — | — | — | — | — |
| c | Chỉ sửa C2 (yaw+action) rồi sinh tất cả | 357 | 357 | 4 | 0 | 1 | 1/1/1/1 | 4 | — | — | — | — | — |
| d | Bấm sinh tất cả 2 lần liên tiếp khi đang sinh (cùng đầu vào) | — | 356 | 8 | 0 | 4 | — | 8 | 8 | — | — | — | — |
| e | Kéo C1 (yaw 45→200) khi ảnh cũ đang sinh | — | — | — | — | — | — | — | — | true | 45 | — | — |
| f | C2 chậm 900ms, C3 lỗi, C1+C4 300ms ok | 952 | 952 | 4 | — | — | — | — | — | — | — | 3 | C3:LOI_GIA_LAP_C3 |

Ghi chú từng ca:
- (d) node trùng = số node ảnh > 4 (mỗi lần bấm thêm node mới vì camera chưa có generatedNodeId)
- (e) mat_chinh_sua_keo=true: kết quả muộn ghi đè vị trí mới. Ảnh C1 sinh từ yaw=45 nhưng gắn vào camera yaw hiện hành (legacy không có inputKey/stale).
- (f) firstImageMs ≈ totalMs (≈900) nghĩa là ảnh nhanh chưa hiện sớm; lý tưởng ≈300ms

Cách đọc: firstImageMs = từ lúc bấm tới applyOps đầu tiên mang ảnh; generateCalls = số lần ctx.ai.generateImage; reused = số góc dùng lại không gọi model; lyTuong_calls = số lời gọi tối thiểu cần thiết.

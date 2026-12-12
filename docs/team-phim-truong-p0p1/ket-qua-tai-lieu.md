# Kết quả tai-lieu (Phòng Tài liệu, đợt 3)

Chỉ sửa tài liệu, không đụng mã plugin, không commit. Giữ CRLF của file gốc. Ghi rõ "chưa kiểm chứng với model thật", "không hứa giữ pixel".

- `canvas/CLAUDE.md`: bảng plugin dòng ai-set (thêm uid, trạng thái góc, dùng lại, Xem nhanh, ảnh chuẩn); mục 8.2 bước 2 Cách A (cameras có uid/id/dialogue/sceneState, kết quả cameraResults/metrics); thêm mục **8.4 "Nhất quán & tốc độ (P0/P1)"** (uid, trạng thái ok/cũ/thiếu/lỗi, dùng lại theo khóa + newVariant, Follow chọn điểm đầu, thoại vs im lặng, ảnh chuẩn + fixedStructure vs sceneState, Xem nhanh, metrics, bài học ca vợ chồng cãi nhau: tranh do s5b tự thêm vì thiếu ảnh chuẩn chung, cửa ngoài khung không phải lỗi, tay nắm cửa trái/phải phải chốt). 8.1 và 8.3 giữ nguyên.
- `canvas/app/web/public/huong-dan-ai.md`: dòng bảng ai-set trỏ tới mục mới; thêm mục "Schema Phim trường AI" (aiSetRequest/aiSetResult mới) trước mục d).
- `canvas/app/web/src/constant/ai-canvas-guide.ts`: schema trong dòng ai-set cập nhật + 1 bullet schema mới (đã escape backtick). `npx esbuild` OK; `tsc` không lỗi ở file này.
- `canvas/app/canvas-agent/agent-instructions.md`: thêm 1 dòng con dưới ai-set:studio.

Đã đối chiếu với types.ts (AiSetRequest, AiSetResult, AiSetCameraResult, RunMetrics). Lưu ý: types.ts nay đã có `quickViewNodeId` (lead đã thêm).

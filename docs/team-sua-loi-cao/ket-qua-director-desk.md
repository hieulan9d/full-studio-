# Kết quả director-desk (Phần C)

Chỉ sửa `canvas/app/plugins/canvas/director-desk/src/index.tsx`.

## C1 — sao lưu cảnh trước khi AI dựng (không sửa session.ts)
- Trong effect `directorRequest`: trước khi gán `iframe.srcdoc`, đọc `scene:<nodeId>` và ghi bản sao vào khoá `scene:<nodeId>:truoc-ai` (bất đồng bộ, `srcdoc` chỉ gán sau khi sao lưu xong, tránh race với `load`).
- Khôi phục: gửi `directorRequest { id: <mới>, restorePrevious: true }` -> chép `...:truoc-ai` về `scene:<nodeId>`; kết quả ở `directorResult` (`ok`, `restored`, hoặc lỗi `NO_BACKUP`/`RESTORE_FAILED`). Chỉ giữ 1 bản sao gần nhất (lần AI dựng sau ghi đè bản sao).
- Lý do chọn: store không có history dùng được trong iframe headless (bị huỷ), nên sao lưu ở phía node là ít xâm lấn nhất.

## C2 — directorResult có requestId/status
- Khi bắt đầu: ghi `directorHandled` cùng `directorResult: { requestId, status: "running" }` (xoá kết quả cũ).
- `finish`: thêm `requestId` và `status` (`done`/`error`) cùng `ok`.

## Không sửa
Các lỗi TRUNG BÌNH/NHỎ khác ngoài phạm vi kế hoạch (timeout cứng, unmount, ...).

## Test
`npx tsc --noEmit` trong director-desk: 0 lỗi.

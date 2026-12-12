# Kết quả Phần A — backend

## Đã sửa
1. `canvas/desktop/package.json` `build.files`: thêm `"video-stitch.js"`.
2. `canvas/desktop/video-stitch.js` (khối kiểm `explicitOutputPath` và khối ghi file đích):
   - `outputPath` chỉ nhận đuôi `.mp4`; từ chối nếu trùng (sau `path.resolve`, so không phân biệt hoa thường) với file đầu vào. Kiểm trước khi encode.
   - Bỏ `unlink` file đích; chỉ `renameSync` đè sau khi file tạm đã encode xong. Rename lỗi thì ném lỗi, file cũ còn nguyên; khối `finally` sẵn có xoá file tạm (cả khi encode lỗi/timeout).

## Không sửa (A3, token trong metadata, session.ts:572)
Web không dựng URL video từ `metadata.diskPath` (chỉ `project.tsx:341` ghi diskPath; `local-agent-panel.tsx` chỉ dùng `/agent/local-image` cho ảnh). Node video hiển thị bằng `metadata.content`, nên bỏ token khỏi URL sẽ làm video không phát. Không có cách an toàn mà không sửa web. Phương án đề xuất (cần sửa web, ngoài phạm vi): web nhận node video có `diskPath` mà không có `content`, tự dựng URL `/agent/local-video?path=...&token=<token lấy từ localStorage canvas-agent-token>` (hoặc fetch POST có header rồi tạo blob URL), rồi bỏ `token` khỏi `content` ở session.ts. Hoặc ai-set tải blob rồi `uploadMedia` như `stitchRelayVideosToOneTakeNode`. `http.ts` không đổi.

## Kiểm tra
- `node --check` video-stitch.js và main.js: OK; package.json parse JSON OK.
- `npx tsc --noEmit -p tsconfig.json` (canvas-agent): exit 0.
- `npm.cmd test`: 130 test, 128 pass, 0 fail, 2 skip (quyền file trên Windows).

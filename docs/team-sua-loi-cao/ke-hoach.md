# Kế hoạch: sửa các lỗi CAO từ đợt rà soát

Nguồn lỗi: `E:\antigravyti\full studio\docs\team-ra-soat-canvas\ket-qua-*.md` (đọc phần của mình).
Thư mục team: `E:\antigravyti\full studio\docs\team-sua-loi-cao\`
Lưu ý: dự án có nhiều thay đổi CHƯA COMMIT; làm thẳng trong thư mục dự án (không worktree), chỉ sửa đúng file được giao,
không commit, không push, không chạy build ghi `dist/`, không tự gọi subagent. Sửa tối thiểu, giữ phong cách code sẵn có,
chú thích/thông báo bằng tiếng Việt như code xung quanh.

Lead đã tự sửa: `canvas/CLAUDE.md` (khôi phục dòng `ai-batch.js --source gemini`).

## Phần A — `backend` (Phòng Backend, Sonnet)
File được sửa: `canvas/desktop/package.json`, `canvas/desktop/video-stitch.js`, `canvas/desktop/main.js`,
`canvas/app/canvas-agent/src/canvas/session.ts`, `canvas/app/canvas-agent/src/server/http.ts` (chỉ nếu cần cho A3).
1. `package.json` `build.files`: thêm `video-stitch.js`.
2. `video-stitch.js` (~dòng 317–378): `outputPath` chỉ nhận đuôi `.mp4`; từ chối nếu trùng (so sau `path.resolve`, không phân biệt hoa thường trên Windows) với bất kỳ file đầu vào nào; không `unlink` file đích trước khi encode xong — chỉ thay thế sau khi file tạm đã encode thành công (rename đè; nếu rename lỗi thì giữ nguyên file cũ và xoá file tạm). Dọn file tạm khi lỗi.
3. Token trong metadata (`session.ts` ~dòng 572): URL video lưu vào node đang chứa `token=`. Tìm cách web hiện tải video file cục bộ khác (ví dụ `metadata.diskPath`, cách node video khác được hiển thị, `/agent/local-video` được gọi từ đâu) và đổi sang cách không ghi token vào node. Nếu không có cách an toàn mà không sửa web, ghi rõ phương án vào báo cáo và KHÔNG sửa web.
Lệnh test: trong `canvas/app/canvas-agent`: `npx tsc --noEmit -p tsconfig.json`, `npm.cmd test`; `node --check canvas/desktop/video-stitch.js`, `node --check canvas/desktop/main.js`.

## Phần B — `ai-set` (Phòng Giao diện, Sonnet)
File được sửa: `canvas/app/plugins/canvas/ai-set/src/*`, `canvas/app/web/src/pages/canvas/hooks/use-plugin-host.tsx`.
1. Gốc lỗi chạy lặp: `use-plugin-host.tsx` `updateMetadata` dùng `setNodes(prev => ...)` (hàng đợi), còn `applyAgentOps` (`use-agent-bridge.ts`) đọc `nodesRef.current` rồi `setNodes(next.nodes)` giá trị tuyệt đối → patch metadata vừa ghi bị mất. Sửa ở host: `updateMetadata` (và `updateNode`) cập nhật `nodesRef.current` ngay lập tức rồi mới `setNodes`, để `applyOps` liền sau thấy patch. Kiểm tra `nodesRef` được đồng bộ ở đâu để không phá luồng khác.
2. `media.ts` ~dòng 388: đổi `Promise.all` sinh góc máy thành `Promise.allSettled` (giữ ảnh đã thành công, báo số lỗi).
3. `types.ts`/`index.tsx`: `aiSetResult` thêm `requestId` (= `aiSetRequest.id`) và trạng thái (`running`/`done`/`error`); ghi `aiSetResult: { requestId, status: "running" }` khi bắt đầu request mới để không đọc nhầm kết quả cũ.
4. `studio-modal.tsx` ~dòng 1357–1466: SVG nón bị méo vì viewBox 1000x1000 + `preserveAspectRatio="none"`. Sửa để nón/chấm hiển thị đúng góc yaw theo tỉ lệ thật của ảnh bản đồ (ví dụ viewBox theo kích thước ảnh thật, hoặc bù tỉ lệ khi tính toạ độ), không đổi cách tính ảnh nón gửi model.
Lệnh test: `npx tsc --noEmit` trong `canvas/app/plugins/canvas/ai-set` và trong `canvas/app/web` (web có sẵn 1 lỗi cũ ở `model-script-editor.tsx:58`, bỏ qua).

## Phần C — `director-desk` (Phòng Giao diện, Sonnet)
File được sửa: `canvas/app/plugins/canvas/director-desk/src/**`.
1. `studio/editor/io/session.ts` `runAutoStageCapture`: trước khi thay nhân vật/đạo cụ/camera, lưu bản sao dự án cũ để khôi phục được (dùng cơ chế undo/history sẵn có nếu store có; nếu không, lưu snapshot vào chỗ lưu phiên hiện có dưới khoá dự phòng và có cách khôi phục, ví dụ nút/hàm "khôi phục cảnh trước khi AI chụp"). Đọc store để chọn cách ít xâm lấn nhất.
2. `directorResult` thêm `requestId` và trạng thái `running` khi bắt đầu request (giống Phần B.3) trong `src/index.tsx`.
Lệnh test: `npx tsc --noEmit` trong `canvas/app/plugins/canvas/director-desk`.

## Chung
Báo cáo: `<thư mục team>\ket-qua-<tên>.md` gồm từng mục đã sửa (file:dòng, cách sửa), mục không sửa và lý do, kết quả lệnh test.
Phụ thuộc: không; ba phần chạy cùng một đợt (file không trùng).

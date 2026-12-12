# Kết quả Phần B — ai-set

## Đã sửa
- B1 `web/src/pages/canvas/hooks/use-plugin-host.tsx` (`updateNode`, `updateMetadata`): gán `nodesRef.current` ngay (map theo patch) rồi mới `setNodes(prev=>...)`, nên `applyOps` liền sau (đọc `nodesRef.current`) thấy patch `aiSetHandled`. `nodesRef` là `useRef` ở `project.tsx:277`, `useLayoutEffect` (dòng 604) vẫn đồng bộ lại từ state sau render nên không phá luồng khác.
- B2 `ai-set/src/media.ts` `generateParallelCameraViews`: `Promise.all` -> `Promise.allSettled`; ghi node cho các ảnh thành công; trả thêm `failed: {camId,error}[]`; chỉ throw khi TẤT CẢ góc lỗi. `index.tsx` đưa `failedCameraIds`/`errors` vào `aiSetResult`; `studio-modal.tsx` (nút Sinh TẤT CẢ) báo "x/N góc, y lỗi".
- B3 `types.ts`: `AiSetResult` thêm `requestId`, `status` (`running|done|error`), `failedCameraIds`, `errors`. `index.tsx`: lúc bắt đầu request ghi `aiSetResult:{requestId,status:"running",ok:false,...}` cùng `aiSetHandled`; kết quả thành công `status:"done"`, lỗi `status:"error"`, đều kèm `requestId`.
- B4 `studio-modal.tsx`: SVG nón dùng `viewBox="0 0 ${1000*mapAspect} 1000"` (mapAspect = tỉ lệ ảnh thật), toạ độ x nhân `mapAspect` (nón, tuyến One-Take), chấm xoay đổi `%` ngang chia `mapAspect`. Không đổi ảnh nón gửi model.

## Không sửa
- TB/NHỎ khác trong báo cáo rà soát (ngoài phạm vi Phần B).

## Kiểm tra
- `npx tsc --noEmit` trong ai-set: sạch. Trong web: chỉ còn lỗi cũ `model-script-editor.tsx:58`.

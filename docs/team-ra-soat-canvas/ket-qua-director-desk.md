# Kết quả rà soát Phần 2 — director-desk

Phạm vi: diff `canvas/app/plugins/canvas/director-desk/` (index.tsx, io/session.ts, panoramaImport.ts, localModelImport.ts, ViewportToolbar.tsx, desk-messages.ts) + `utils/uuid.ts`.
`npx tsc --noEmit` trong director-desk: **sạch, 0 lỗi**.
Không phát hiện lỗi NGHIÊM TRỌNG. Không có vòng lặp vô hạn ở `directorRequest` (xem mục "Đã kiểm, không lỗi").

## CAO

### 1. Chế độ AI (headless) ghi đè phiên đã lưu của người dùng: xoá toàn bộ nhân vật, đạo cụ thường, camera cũ rồi lưu
- `src/studio/editor/io/session.ts` `runAutoStageCapture` (khoảng dòng 395-480 trong file mới: nhánh `config.characters`, `config.props`, `config.cameras`) và `await retrySave()` cuối hàm.
- Phiên headless nạp cảnh đã lưu của node (`load`), rồi `replaceProject` thay: mọi object `kind==="character"`; mọi prop không có `assetRefId` (kể cả khi `props: []`); mọi camera (`cameras: []` rồi dựng lại). Cuối hàm `retrySave()` lưu thẳng vào `ctx.storage` (`scene:<nodeId>`).
- Kịch bản: người dùng đã dàn cảnh tay trong Bàn đạo diễn, sau đó AI gửi `directorRequest` có `characters`/`cameras` -> cảnh tay bị thay vĩnh viễn, không có undo (iframe headless bị huỷ, undoStack mất).
- Gợi ý sửa: không `retrySave` khi chạy tự động, hoặc lưu vào khoá riêng (`scene:<id>:auto`), hoặc chỉ ghi đè khi request có cờ `replaceScene:true`; hoặc sao lưu bản cũ trước khi ghi.
- Độ chắc: chắc (đã đọc code; ý đồ thiết kế có thể là "AI dựng lại cảnh", nhưng tài liệu không cảnh báo).

## TRUNG BÌNH

### 2. `directorResult` không có id request, không xoá kết quả cũ -> AI đọc nhầm kết quả của lần trước
- `src/index.tsx` effect `directorRequest` (khối `finish`, dòng ~643-658 file mới) chỉ ghi `{ok, at, ...value, error}`; khi bắt đầu chỉ ghi `directorHandled`, không xoá `directorResult`.
- Kịch bản: AI gửi request lần 2 trên cùng node, poll `metadata.directorResult` -> thấy kết quả lần 1 (`ok:true`) ngay, tưởng đã xong trong khi lần 2 chưa chạy.
- Sửa: ghi `directorResult: { requestId: reqId, ... }` và xoá/đặt `directorResult: null` cùng lúc ghi `directorHandled`.
- Độ chắc: chắc.

### 3. Mất request im lặng khi node bị unmount giữa chừng (hoặc reload trang)
- `src/index.tsx`: `directorHandled` được ghi TRƯỚC khi chạy (dòng ~608); cleanup của unmount (`headlessCleanupRef.current?.()`, dòng ~392-396) gọi `cleanup` mà không gọi `finish(false,..)`, nên không ghi `directorResult`.
- Kịch bản: đóng/chuyển project, node bị gỡ (hoặc canvas ảo hoá node ngoài khung nhìn, nếu host có) trong 45 s chạy -> request coi như đã xử lý, không có kết quả, không chạy lại. AI chờ mãi.
- Sửa: unmount thì ghi `directorResult {ok:false,error:"UNMOUNTED"}` hoặc xoá `directorHandled` để chạy lại.
- Độ chắc: chắc về logic; mức xảy ra phụ thuộc host (có thể).

### 4. Các ảnh chụp tự động chồng lên nhau cùng một vị trí
- `src/index.tsx` `case "captures"` (`currentY = currentCtx.node.position.y` mỗi lần gọi) + `session.ts` `runAutoStageCapture` gọi `addCapturedShots` MỖI camera một lần (1 item/lần).
- Kết quả: N camera -> N node ảnh cùng `(baseX, y0)`, chồng lên nhau; node video quay (`recording`, cùng `baseX,baseY`) cũng đè lên ảnh đầu.
- Sửa: gom ảnh các camera rồi gửi một lần `captures` (nhiều item), hoặc tính Y theo số node downstream hiện có.
- Độ chắc: chắc.

### 5. Mỗi request lại thêm một panorama mới vào dự án (phình bộ nhớ lưu trữ)
- `session.ts` `runAutoStageCapture`: `useUpstreamBackground !== false` (mặc định bật) -> `importBackground()` -> `addImportedAsset` luôn append `assets` và không gỡ panorama cũ. `save()` đưa mọi blob vào `ctx.storage` dạng dataURL base64 (`index.tsx` `save` case).
- Kịch bản: AI chạy 10 request liên tiếp trên một node -> 10 panorama (vài MB mỗi cái, base64 +33%) trong một khoá storage; chậm dần, có thể vượt hạn mức.
- Sửa: bỏ asset panorama cũ do auto tạo trước khi thêm, hoặc bỏ qua nếu `panoramaAssetId` đã trỏ ảnh từ cùng node nguồn.
- Độ chắc: chắc.

### 6. Iframe headless đặt `left:-9999px` có thể bị trình duyệt tắt render -> `requestAnimationFrame` không chạy -> TIMEOUT 45 s
- `src/index.tsx` dòng ~615-616 (`position:fixed;left:-9999px;...`) + `sandbox="allow-scripts allow-downloads"` (srcdoc không có `allow-same-origin` nên là cross-origin/opaque origin).
- Chrome điều tiết render của iframe cross-origin nằm hoàn toàn ngoài viewport; `waitAnimationFrames`, `requestViewportCapture`, `startRecording` (vẽ bằng rAF) dựa vào rAF.
- Gợi ý: đặt iframe trong viewport (ví dụ `left:0;top:0;opacity:0.01;z-index:-1`), kiểm thử thật bằng một request.
- Độ chắc: có thể (cần chạy thật để xác nhận; tôi không chạy được app).

### 7. Timeout cứng 45 s không tính thời lượng quay/số camera
- `src/index.tsx` `setTimeout(...,45000)`; `session.ts` ngủ `~160 ms + 4 frame` mỗi camera, `dur*1000+400` ms khi `recordMotion`, retry tới 20x150 ms mỗi camera.
- Kịch bản: `motionPath.duration` >= ~35 s hoặc nhiều camera -> TIMEOUT, iframe bị huỷ giữa lúc quay; node ảnh đã tạo một phần, `directorResult ok:false`, video mất. Có `motionPath.duration` không bị chặn trên (`normalizeMotionPath` chỉ có min 0.5).
- Sửa: timeout động = base + số camera*X + dur; giới hạn `duration` tối đa.
- Độ chắc: chắc về logic.

### 8. `characterPoses` của camera bị bỏ qua nếu camera không có `time`
- `session.ts` vòng `for cameras`: `if (hasTime) { if (hasCharacterPoses ...) } else { ...reset }` — nhánh `else` (không `time`) không áp `characterPoses`.
- Kịch bản: AI chỉ định pose theo camera mà không đặt `time` -> mọi camera dùng pose nhân vật chung, không báo lỗi.
- Sửa: áp `characterPoses` độc lập với `time` (lấy `sceneAtTime(base, null)`), hoặc ghi cảnh báo vào `directorResult`.
- Độ chắc: chắc (có thể là chủ ý, nhưng im lặng).

### 9. `controls` của nhân vật từ AI không được kiểm tra kiểu/khoá
- `session.ts`: `controls: { ...(preset?.controls ?? {}), ...extraControls }` với `extraControls = item.controls` (JSON tuỳ ý, chỉ kiểm `typeof object`).
- Giá trị chuỗi/NaN/null/mảng hay khoá lạ đi thẳng vào `characterRig.controls` -> UI `CharacterPanel` (`controls[key] ?? 0`) và rig có thể ra NaN, xương méo hoặc lỗi render; còn bị `save` lưu xuống.
- Sửa: chỉ giữ khoá có trong danh sách control hợp lệ, `Number.isFinite`, kẹp theo min/max của control.
- Độ chắc: có thể (không đọc hết bộ rig để xác định mức hỏng cụ thể).

### 10. `document.querySelector("canvas")` khi quay có thể chọn sai canvas
- `session.ts` nhánh `recordMotion` (`const canvas = document.querySelector("canvas")`).
- Nếu có canvas khác đứng trước trong DOM (thumbnail/overlay), video quay sai nguồn. `recorded = true` được đặt ngay cả khi `startRecording` return im lặng do `state !== "idle"`.
- Sửa: dùng canvas WebGL của viewport (ref hoặc selector riêng); kiểm tra trạng thái trước khi báo `recorded`.
- Độ chắc: có thể.

## NHỎ

### 11. `directorRequest` không có `id` bị bỏ qua im lặng
- `src/index.tsx` dòng ~600 `if (!reqId ...) return` — AI quên `id` thì không có phản hồi gì. Nên ghi `directorResult {ok:false,error:"MISSING_ID"}` hoặc tự sinh id.

### 12. Tài liệu lệch hành vi: quay tự động không tách "Khung đầu/cuối"
- `session.ts` gọi `sendRecording(file, true)` (`skipExtractFrames`) nhưng `huong-dan-ai.md:241`, `agent-instructions.md:18` mô tả "quay 3D tự tách Khung đầu (3D) + Khung cuối (3D)". Chỉ đúng với quay tay.

### 13. `background` trả cả `bytes` lẫn `file` qua MessageChannel
- `src/index.tsx` case `background` trả `{bytes, file: new Blob([bytes])}` -> ảnh nền (panorama lớn) bị structured-clone hai lần (gấp đôi RAM tạm). `importBackground` chỉ cần một trong hai.

### 14. Thông báo lỗi nhập panorama đã lỗi thời
- `panoramaImport.ts` `readPanoramaFile`: nay chấp nhận mọi `image/*` (avif/gif/bmp) nhưng thông báo vẫn "chỉ hỗ trợ JPG / PNG / WEBP"; `ViewportToolbar` `accept="...image/*"` làm các khai báo cụ thể đứng trước thừa. Ảnh SVG qua `image/*` đi `createImageBitmap` có thể lỗi rồi fallback `<img>` có thể ra kích thước 0 / tainted canvas.

### 15. `readHostIndexedDbImage` mở DB không version
- `src/index.tsx`: `indexedDB.open("infinite-canvas")` — nếu DB chưa tồn tại thì tạo DB rỗng version 1 (hiếm vì host luôn mở trước). Không đóng khi `blocked`. Phụ thuộc cứng vào tên DB/store của host (`image_files`, đã khớp `services/image-storage.ts:17`).

## Đã kiểm, không lỗi
- `directorRequest`: đã chặn chạy lặp bằng `directorHandled` (ghi trước khi chạy), `autoRunning` + `autoRunningRef`. `updateMetadata` merge nông (`use-plugin-host.tsx:108`), nên ghi `directorHandled`/`directorResult` không xoá `directorRequest`, không gây vòng lặp vô hạn. Effect re-run do `autoRunning` bị chặn bởi guard.
- Dọn dẹp iframe/port/timeout ở `cleanup` đúng (idempotent bằng `disposed`); `finish` có guard `settled`.
- `createObjectURL` trong `ensureStandardImageBlob` được `revokeObjectURL` mọi nhánh; fallback `readImageSource` revoke `probeUrl`.
- `keepFile` decode dataURL ổn; `generateUuid` đúng định dạng v4, fallback Math.random chỉ khi không có crypto.
- Nhánh `load` thay `blob.arrayBuffer()` để copy Blob: không hồi quy.
- Tương thích dữ liệu cũ của `io/session.ts`: phần lưu/khôi phục (`restoreProject`, `save`) không đổi; diff chỉ thêm đường tự động. JSON hỏng/`saved.scene.project` thiếu trường vẫn không được validate (có từ bản cũ, không phải hồi quy).

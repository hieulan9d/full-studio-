# Kết quả rà soát Phần 1 — `ai-set` (worker ai-set)

Phạm vi: `canvas/app/plugins/canvas/ai-set/src/*` (index.tsx, studio-modal.tsx, spatial.ts, media.ts, types.ts), `build.mjs`, `package.json`, `canvas/scripts/ai-set-cone.py`.
Đối chiếu: `director-desk/src/index.tsx`, `sdk/src/types.ts`, host `web/src/pages/canvas/hooks/use-plugin-host.tsx`, `use-agent-bridge.ts`, `lib/canvas/canvas-agent-ops.ts`, `project.tsx:602`.

## Kết quả lệnh
- `npx tsc --noEmit` (trong `ai-set/`): không in lỗi nào (sạch).
- `python -X utf8 canvas/scripts/ai-set-cone.py --help`: chạy được, in đủ tham số (`--map --out-dir --preset --cameras-json --max-width`).
- Không chạy build, không sửa file.

## Hình học (đã kiểm, ĐÚNG)
- `yawToCanvasRad = (yaw-90)°`, `vectorToYaw = atan2(dy,dx)+90`, `shortestYawDelta`, và Python `yaw_to_vec=(sin,-cos)` / `vec_to_yaw=atan2(dx,-dy)` đều khớp quy ước 0°=Bắc, 90°=Đông. Cung SVG `sweep=1` quay theo chiều kim đồng hồ khớp. "Quay phải" khi `turn>0` đúng.
- Lỗi hình học thật duy nhất nằm ở lớp hiển thị (xem mục CAO-2 và TRUNG BÌNH-6).

---

## CAO

### CAO-1. Ghi đè metadata và lặp vô hạn khi request chạy hoàn toàn đồng bộ (tạo video lặp, tốn credit)
- `index.tsx:74` (`updateMetadata({ aiSetHandled })`) rồi đến `index.tsx:257-265` (`spawnParallelRelayVideos` -> `ctx.applyOps`), cuối là `index.tsx:267`.
- Cơ chế: `use-agent-bridge.ts:44-62` — `applyOps` lấy `before = nodesRef.current` rồi `setNodes(next.nodes)` (thay cả mảng). `nodesRef` chỉ được đồng bộ ở `useLayoutEffect` sau render (`project.tsx:602-604`). `updateMetadata` (`use-plugin-host.tsx:108`) là `setNodes(prev=>...)` chưa render. Nếu giữa hai lệnh không có `await` nào thì `aiSetHandled` bị `applyOps` xoá.
- Kịch bản: Agent đặt `metadata.aiSetRequest = { id:"r2", createRelayVideos:true }` trên node đã có bản đồ (`mapDataUrl`) và `cameras[].generatedNodeId`, không có `mapPrompt`, không `cameras`/`generateViews`/`generateStoryboard`. Khi đó không có `await` nào trước `applyOps` (nhánh upstream không chạy vì đã có map). `aiSetHandled` quay về giá trị cũ, `finally` đặt `autoRunningRef=false`, render lại thấy `aiSetRequest.id !== aiSetHandled` -> effect chạy lại -> tạo thêm N-1 node video và `run_generation` mỗi vòng, lặp mãi, đốt credit Flow.
- Gợi ý sửa: bắt đầu `runAutomation` bằng `await Promise.resolve()` (hoặc `setTimeout 0`) sau khi `updateMetadata({aiSetHandled})`; và/hoặc ghi lại `aiSetHandled: reqId` trong lần `updateMetadata` cuối (`index.tsx:267`) và trong nhánh `catch`.
- Độ chắc chắn: cơ chế chắc (đã đọc cả hai phía); kịch bản kích hoạt hẹp nhưng rất tự nhiên với agent.

### CAO-2. Lớp phủ nón trong Studio và trên thẻ bị méo theo tỉ lệ ảnh, không khớp yaw thật
- `studio-modal.tsx:1357-1366` (SVG `viewBox="0 0 1000 1000"`, `preserveAspectRatio="none"`), `1416-1431` (cung/tia vẽ bằng `cos/sin * radius` trong hệ 1000x1000), `1463-1466` (chấm xoay đặt theo `%` của chiều rộng và chiều cao riêng).
- Bản đồ thường 16:9 nên trục X bị kéo 1,78 lần so với trục Y: góc nhìn hiển thị bị lệch so với yaw lưu (ví dụ yaw 45° hiện ở khoảng 29° so với trục Đông; nửa góc FOV cũng méo thành elip). Trong khi kéo xoay, `vectorToYaw(clientX-camPx, clientY-camPy)` (dòng 200) tính theo pixel thật nên đúng, nhưng chấm đầu nón nhảy sang vị trí méo, không bám chuột (chỉ đúng ở 4 hướng chính). Ảnh nón gửi cho model (`renderSingleCameraConeDataUrl` trong `spatial.ts:207`, và `ai-set-cone.py`) lại vẽ theo pixel thật, nên người dùng canh nón theo UI thì ảnh tham chiếu thực tế khác với hình họ thấy (lệch đến khoảng 15° ở đường chéo).
- Gợi ý sửa: dùng `viewBox="0 0 ${1000*mapAspect} 1000"` (hoặc tính theo pixel của `mapBoxRef`) và quy đổi `tipLeftPct/tipTopPct` từ toạ độ trong cùng hệ đó: `left=(cx+cos*r)/Wv*100`, `top=(cy+sin*r)/Hv*100`.
- Độ chắc chắn: chắc.

### CAO-3. `Promise.all` sinh góc máy: một ảnh lỗi làm mất toàn bộ ảnh đã sinh xong
- `media.ts:388-411` (`Promise.all(validIndices.map(async ...))`), áp dụng cho nút "Sinh TẤT CẢ" (`studio-modal.tsx:486`) và `index.tsx:218`.
- Kịch bản: 4 góc máy, 3 góc sinh xong, 1 góc bị chính sách/timeout. `Promise.all` reject, không ghi node nào (phần `applyOps` ở `media.ts:477` không chạy), `cameras[].generatedNodeId` không cập nhật, 3 ảnh đã tốn credit biến mất. Trong luồng agent, `aiSetResult.viewNodeIds=[]` và `ok:false` nên agent sẽ gửi lại cả 4 ảnh (tốn thêm credit).
- Gợi ý sửa: dùng `Promise.allSettled`; ghi node cho các ảnh thành công; trả `failed: {camId, error}[]`, đưa vào `aiSetResult` (thêm trường `failedCameraIds`/`errors`), `ok` = true một phần.
- Độ chắc chắn: chắc.

### CAO-4. `aiSetResult` không có `id` của request và không bị xoá khi bắt đầu request mới
- `types.ts:53-62` (không có `requestId`), `index.tsx:74` (không xoá `aiSetResult` cũ), `index.tsx:287-295`, `300-310`.
- Kịch bản: agent gửi request r1, xong, `aiSetResult.ok=true`. Gửi r2 và polling `metadata.aiSetResult`: thấy ngay kết quả của r1 (ok:true) trong khi r2 mới bắt đầu, nên agent kết luận xong sớm hoặc đọc nhầm `viewNodeIds` cũ. Hướng dẫn (`CLAUDE.md:202`, `ai-canvas-guide.ts:65`) bảo agent đọc `aiSetResult` nhưng không có cách đối chiếu.
- Gợi ý sửa: thêm `requestId: reqId` vào `AiSetResult`; ở bước đầu `updateMetadata({ aiSetHandled: reqId, aiSetResult: undefined })` hoặc ghi `{ running:true, requestId }`; cập nhật tài liệu.
- Độ chắc chắn: chắc.

## TRUNG BÌNH

### TB-1. Request thứ hai đến khi request đầu đang chạy bị bỏ lặng lẽ
- `index.tsx:64-68` (`autoRunningRef.current` -> `return`), deps `[aiSetRequest, aiSetHandled]` (dòng 319).
- Kịch bản: r1 đang sinh ảnh (nhiều phút), agent ghi r2. Effect chạy, thấy `autoRunningRef` đang true thì thoát. Khi r1 xong, `aiSetRequest` vẫn là đối tượng r2 và `aiSetHandled` là r1, không dep nào đổi (hoặc đổi nhưng ref đã false thì effect chạy lại — kết quả không ổn định). Request r2 có thể không bao giờ được chạy, không báo lỗi.
- Gợi ý: giữ hàng đợi, hoặc sau `finally` gọi lại kiểm tra (state đếm `tick`), hoặc ghi `aiSetResult{ok:false,error:"đang bận"}` cho r2.
- Chắc chắn: có thể (phụ thuộc thời điểm render).

### TB-2. Dùng nhầm ảnh nhân vật làm bản đồ (suy đoán upstream)
- `index.tsx:116-130`.
- Kịch bản: request `{ useUpstreamCharacter:true, mapPrompt:"..." }`, chỉ nối 1 ảnh "Nhân vật". `guessedChar` = ảnh đó; `guessedMap = upstreams.find(không phải char) || upstreams[0]` -> `upstreams[0]` chính là ảnh nhân vật. Vì `useUpstreamMap !== false` nên `activeMapUrl` bị gán bằng ảnh nhân vật, và dòng 142 (`!activeMapUrl`) khiến `mapPrompt` không bao giờ sinh bản đồ.
- Cũng: `loadAllUpstreamImages` (`media.ts:246-254`) lọc bỏ lặng lẽ ảnh đọc lỗi (`extractNodeImageDataUrl` nuốt mọi exception, `media.ts:241`), nên chỉ số `upstreams[1]` lệch; ảnh bản đồ lỗi -> ảnh nhân vật thành bản đồ mà không có cảnh báo.
- `isLikelyCharacterTitle` (`index.tsx:28`) khớp quá rộng (`người`, `mẹ`, `bố`, `hero`): bản đồ tên "Phòng bố mẹ" bị coi là nhân vật.
- Gợi ý: `guessedMap` phải loại `guessedChar` kể cả khi chỉ còn 1 ảnh (không có map -> không gán); trả lỗi cụ thể theo từng node ảnh đọc không được.
- Chắc chắn: chắc (đọc code).

### TB-3. Prompt chặng lệch với khung khi có góc máy chưa sinh ảnh
- `media.ts:277-306` (`resolveOrderedCameraViewNodes` bỏ qua camera không có node), `media.ts:598-608` (đánh chỉ số `cameras[i]`, `customSegmentPrompts[i]` theo vị trí trong `frameNodes`).
- Kịch bản: 4 camera, C2 chưa sinh/bị xoá node. `frameNodes=[C1,C3,C4]`; chặng 1 là C1->C3 nhưng dùng prompt "C1->C2" và đặt tên "C1 -> C2". Video chặng sai hướng nhìn, và nút thẻ vẫn hiện "3 ảnh".
- Gợi ý: trả cặp `{cameraIndex,node}` rồi sinh prompt theo cặp camera thực; hoặc chặn tạo video khi thiếu khung và báo camera nào thiếu.
- Chắc chắn: chắc.

### TB-4. Ghép One-Take nhận video thừa hoặc thiếu chặng
- `media.ts:311-359` (`resolveReadyDownstreamRelayVideos`), nút ở `index.tsx:616` và `studio-modal.tsx:2126`.
- (a) Sau khi tạo chuỗi video lần 2, các video lần 1 vẫn nối hạ nguồn của khung và `ready`, nên bị nối thêm vào danh sách (sau `relayVideoNodeIds` mới), sắp theo `aiSetSegmentIndex` thì trùng chỉ số -> file ghép có đoạn lặp, sai thứ tự.
- (b) Nút bật khi `>=2` video xong, dù chặng 2/3 chưa xong -> ghép thiếu chặng giữa, không cảnh báo.
- Gợi ý: nếu `relayVideoNodeIds` có dữ liệu thì chỉ dùng đúng danh sách đó và yêu cầu đủ số chặng `ready`; chỉ quét thêm khi `relayVideoNodeIds` rỗng.
- Chắc chắn: chắc.

### TB-5. Kéo thả camera không cập nhật `segmentPrompts` và `axisLockText`
- `studio-modal.tsx:194-203` (chỉ `updateMetadata({cameras})`), so với `updateCameras` (dòng 152-166) có cập nhật.
- Thẻ node (`index.tsx:326-329`) dùng `meta.segmentPrompts` nếu độ dài khớp: kéo máy xong, đóng Studio, bấm "Chuỗi One-Take Flow" trên thẻ -> prompt chặng vẫn mô tả vị trí/yaw cũ. Agent đọc `axisLockText` cũng nhận bản cũ.
- Gợi ý: khi `onPointerUp` kết thúc kéo, gọi `updateCameras`-tương đương một lần (không cập nhật ở mỗi `pointermove`).
- Chắc chắn: chắc.

### TB-6. Chỉnh sửa prompt chặng bị mất khi mở lại Studio
- `studio-modal.tsx:78` (`manualSegmentsDirty` là state cục bộ, mặc định false), `123-131`.
- Kịch bản: sửa/trau chuốt prompt (lưu vào `meta.segmentPrompts`), đóng Studio, mở lại: `manualSegmentsDirty=false` nên giao diện hiển thị lại bản tự biên dịch; chỉnh một camera bất kỳ thì `updateCameras` (dòng 162) ghi đè `segmentPrompts` bằng bản tự động; bấm "Tạo chuỗi video" dùng bản tự động chứ không phải bản đã sửa. Trong khi nút ở thẻ lại dùng bản đã sửa -> hai đường ra hai kết quả khác nhau.
- Gợi ý: lưu cờ `segmentPromptsManual` vào metadata.
- Chắc chắn: chắc.

### TB-7. Ghi đè `cameras` sau khi sinh ảnh nuốt chỉnh sửa của người dùng
- `studio-modal.tsx:442-452`, `486-496`: `updatedCameras` suy ra từ `cameras` lúc bấm nút. Trong lúc chờ (vài chục giây đến vài phút) Studio vẫn cho kéo/đổi tên/xoá camera (chỉ `handleMapClick` kiểm `busyTask`), rồi `ctx.updateMetadata({ cameras: updatedCameras })` ghi đè toàn bộ chỉnh sửa. Cũng xảy ra ở `index.tsx:267-296` đối với `activeCameras`.
- Gợi ý: khoá thao tác chỉnh camera khi `busyTask`, hoặc chỉ gộp `generatedNodeId` vào camera hiện hành theo `id`.
- Chắc chắn: chắc.

## NHỎ

- N-1. `types.ts:49` `createIngredientsVideo` được khai báo trong `AiSetRequest` nhưng `index.tsx` không xử lý (grep chỉ thấy trong types). Agent đặt trường này sẽ không có gì xảy ra, `aiSetResult` vẫn `ok:true`. Hoặc xoá khỏi kiểu, hoặc gọi `spawnIngredients15sVideo`.
- N-2. Thẻ node: ảnh preview dùng `objectFit:"cover"` (`index.tsx:462`) còn lớp phủ SVG `viewBox 300x160, preserveAspectRatio="none"` (`index.tsx:491-494`), vùng chứa cao co giãn (`flex:1`) nên ảnh bị cắt/vỡ tỉ lệ và chấm máy không nằm đúng chỗ trên bản đồ; cung nón r=24 thành elip. Chỉ mang tính xem trước.
- N-3. `mapNodeId`/`characterNodeId` cũ không bị xoá khi nạp ảnh từ máy hoặc tạo bản đồ mới với `emitMapNodeOnGenerate=false`: `studio-modal.tsx:379`, `391-395`, `284`, `320-324`. `characterNodeId` cũ vẫn dùng ở `studio-modal.tsx:612` (Video Đa Thành Phần) nên có thể dùng nhầm node nhân vật cũ làm tham chiếu.
- N-4. `media.ts:903-908`: video ghép > 32 MB mà `uploadMedia` thất bại thì tạo `URL.createObjectURL` không bao giờ `revoke` và không sống qua lần tải lại dự án (node mất video). Cần báo lỗi hoặc chỉ dựa vào `diskPath`.
- N-5. `studio-modal.tsx:2067`: danh sách giây chỉ `4,5,6,8,10`; nếu agent đặt `relaySeconds="7"` hoặc `"12"` thì select hiển thị giá trị khác với giá trị lưu. `spawnIngredients15sVideo` (`media.ts:696-719`) luôn đặt `seconds:"15"` nhưng `pickFlowVideoModel` có thể chọn model khác `flow-omni-1.2-flash` (chỉ 3-10s) -> sinh lỗi.
- N-6. `media.ts:413-414`, `index.tsx:169-170`, `media.ts:545-546`: vị trí node mới tính theo `ctx.node.position` lấy lúc bắt đầu; nếu người dùng dời node trong lúc chờ sinh thì node con xuất hiện ở vị trí cũ.
- N-7. Kéo camera gọi `ctx.updateMetadata` trên mỗi `pointermove` (`studio-modal.tsx:196,202`) -> `setNodes` toàn bộ canvas mỗi sự kiện, và effect đăng ký lại listener theo `[dragState, cameras, ctx]` mỗi lần. Gây giật khi canvas lớn; nên giữ vị trí tạm trong state cục bộ và ghi một lần khi thả.
- N-8. `studio-modal.tsx:208`: `setTimeout` đặt lại `dragMovedRef` không được dọn khi unmount (vô hại).
- N-9. Portal tự chế (`media.ts:20-29`, `$$typeof: Symbol.for("react.portal")`) khác `director-desk` (không dùng portal). Phụ thuộc cấu trúc nội bộ React 19; nếu host nâng React có thể vỡ. Sự kiện React của Studio (click, dblclick, keydown) vẫn nổi bọt qua cây React đến thẻ node (chỉ chặn `mouseDown/pointerDown/wheel/contextMenu`, `studio-modal.tsx:685-688`).
- N-10. `readHostIndexedDbImage` mở `indexedDB.open("infinite-canvas")` không kèm version giống `director-desk` và host (nhất quán, không phải lỗi mới).
- N-11. Lệch hằng số giữa TS và Python: FOV clamp 25..100 (TS `normalizeFov`) so với 20..120 (Python `load_cameras_spec`); bán kính nón TS `~0.34*min*(0.94..1.12)` so với Python `0.26..0.34*min`; Python vẽ toàn nón đỏ cho route, TS mỗi camera một màu. Chỉ khác hiển thị.

## Python `ai-set-cone.py`
- Hình học yaw đúng (xem trên). Tham số CLI và `--help` chạy được. Lỗi đã bắt thành JSON `{ok:false,error}` + exit code 1 (trừ lỗi argparse, in usage ra stderr, exit 2).
- PY-1 (NHỎ). `from PIL import ...` (`ai-set-cone.py:33`) nằm ngoài `try`: thiếu Pillow thì in traceback ra stderr, không có JSON báo lỗi, `--help` cũng hỏng; agent đang parse stdout JSON sẽ nhận stdout rỗng. Gợi ý: bọc `try/except ImportError` in JSON `{ok:false,error:"Thiếu Pillow: pip install pillow"}`.
- PY-2 (NHỎ). `--max-width` mặc định 680 và resize bằng `Image.Resampling.NEAREST` (`:586`): ảnh `cone_Ci.png` chỉ 680 px và răng cưa, trong khi bản Canvas TS dùng 1440 px chất lượng JPEG 0.93. Làm ảnh tham chiếu nón thô hơn, chi tiết tường mất. Gợi ý: dùng `LANCZOS`/`BILINEAR`, mặc định ≥ 1280 hoặc `0`.
- PY-3 (NHỎ). `cone_{id}.png` đặt theo `id` sau `sanitize_id`; hai camera cùng `id` (hoặc id khác nhau chỉ ở ký tự bị thay thành `_`) ghi đè lẫn nhau (`:635`), mà `futures` vẫn lưu hai lần cùng đường dẫn chạy song song trên hai thread (có thể ghi đè xung đột). Gợi ý: tự gán `C{idx}` nếu trùng.
- PY-4 (NHỎ). `float(item.get("x"))` với `NaN` (JSON `NaN` hợp lệ trong Python) lọt qua `clamp` (so sánh với NaN đều sai nên trả NaN) -> toạ độ NaN khiến Pillow lỗi/ảnh sai. Cần `math.isfinite`.
- PY-5 (NHỎ). Đối số `--cameras-json` nhận chuỗi JSON hoặc đường dẫn; nếu `@file` không tồn tại thì rơi sang `json.loads(raw_arg)` với chuỗi có `@` -> thông báo lỗi JSON khó hiểu (không nói "không tìm thấy file"). Mặt khác truyền JSON thẳng trong PowerShell dễ hỏng do dấu nháy; hướng dẫn nên khuyên dùng file.

## Không phát hiện lỗi ở
- `build.mjs`/`package.json`: chỉ copy `ai-set.js` sang `web/public/plugins/`, không ghi đè `index.json` (đúng ghi chú). Chưa chạy build theo yêu cầu.
- SDK dùng: `definePlugin` + `nodes[].Content` + `defaultMetadata` khớp mẫu `director-desk`; `ctx.applyOps` đồng bộ cập nhật `nodesRef` (nên chuỗi `applyOps` -> `resolveOrderedCameraViewNodes` ngay sau đó thấy node mới, trừ trường hợp CAO-1 về `updateMetadata` đứng trước).
- Rò rỉ: listener `keydown`/`pointer*` đều có cleanup; `URL.createObjectURL` trong `extractNodeImageDataUrl` có `revoke` trong `finally`; `readHostIndexedDbImage` đóng DB.

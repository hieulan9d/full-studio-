# Kết quả verifier (Phòng Kiểm định, đợt 3)

Chỉ đọc mã, không sửa file trong repo. `npx tsc --noEmit -p .`: 0 lỗi. `node test/run.mjs`: 3 file, 0 lỗi.
Test tạm để tái hiện (ngoài repo): `C:\Users\ADMIN\AppData\Local\Temp\claude\s\601336633497\scratchpad\vt\verif.test.ts` (chạy `node go.mjs` trong cùng thư mục). Kết quả: T1, T2, T3, T4, T6, T7 tái hiện được lỗi; T5 (Promise lỗi bị xóa khỏi Map dedup) đạt.

Ngữ nghĩa host (`use-plugin-host.tsx`, `canvas-agent-ops.ts`):
- `updateMetadata` gộp nông ở cấp 1. `cameras` bị **thay cả mảng**, ghi đồng bộ vào `nodesRef`.
- `update_node` gộp metadata (`{...node.metadata, ...op.metadata}`), nên **trường cũ không bị xóa** (ví dụ `storageKey`).
- `ctx.node` là ảnh chụp lúc render. `ctx.getNode` đọc `nodesRef` trực tiếp. `applyAgentOps` đọc và ghi `nodesRef` dùng chung cho cả trang. Route `/canvas/:id` không remount khi đổi dự án.

Tổng: **CAO 2, VỪA 4, THẤP 10.**

---

## CAO

### C1. Sinh lại tại chỗ vẫn giữ `storageKey` cũ. Sau khi tải lại, node hiện ảnh cũ nhưng khóa ghi là mới, nên ảnh cũ được "dùng lại" mãi (đã xác minh)
- Vị trí: `media.ts:560,575-576` (`inPlace` → `update_node` chỉ ghi `content` mới). Mẫu tương tự ở storyboard `media.ts:679` và Xem nhanh `media.ts:805`.
- Phía host: `hydrateCanvasImages` (`web/src/lib/canvas/canvas-generation-helpers.ts:59-61`). Khi mở dự án, mọi node ảnh có data URL đều được `uploadImage` và nhận `storageKey`. Nếu đã có `storageKey` thì `content` bị **thay bằng blob của storageKey**. Ảnh xem trước trên Canvas lấy `previewUrlFor(storageKey)` trước (`canvas-node.tsx:771`). Đầu vào sinh video của host cũng mang `storageKey` (`canvas-node-generation.ts:153`).
- Tái hiện:
  1. Mở lại dự án có ảnh C2. Node lúc này có `storageKey = image:OLD`.
  2. Sửa yaw C2 rồi sinh lại. Node cũ được cập nhật tại chỗ: `content` mới, `storageKey` vẫn là `image:OLD` (test T3). Ô xem trước vẫn hiện ảnh cũ.
  3. Tải lại trang: `content` bị trả về ảnh cũ, nhưng `view.inputKey` là khóa mới. Từ đó C2 là "đạt / reused", không bao giờ sinh lại. Follow/Relay dùng ảnh cũ mà không báo gì.
- Trước khi sửa cũng đã cập nhật tại chỗ, nhưng giờ lỗi nặng hơn vì cơ chế dùng lại tin vào `inputKey`.
- Sửa: luôn `add_node` mới (đưa node cũ vào `previousViewNodeIds`). Hoặc nếu giữ cập nhật tại chỗ thì thêm vào metadata `storageKey: undefined, images: undefined, bytes: undefined, mimeType: undefined`. Làm tương tự cho storyboard và Xem nhanh.

### C2. Luồng `aiSetRequest` ghi đè toàn bộ `cameras` bằng bản sao cục bộ, làm mất sửa đổi của người dùng trong modal và kết quả của lượt khác (đã xác minh)
- Vị trí:
  - `index.tsx:341-345`: `onCameraResult` gọi `updateMetadata({ cameras: liveCameras })`, mà `liveCameras` là danh sách chụp lúc bắt đầu.
  - `index.tsx:361`: ghi `cameras: activeCameras` sau khi sinh.
  - `index.tsx:455-470`: ghi `cameras` và `selectedCameraId` lần cuối, **sau cả `await generateStoryboardSheet`** (có gọi model, có thể mất vài chục giây).
- Tái hiện (T1): agent gửi request sinh 4 góc, C4 chậm. Trong lúc chờ, người dùng kéo C3 trong modal (x: 0,6 → 0,99). Khi góc kế tiếp về, `liveCameras` ghi lại x = 0,6. Kết thúc: C3.x = 0,6, thao tác kéo bị mất. Còn tệ hơn: ảnh C3 sinh cho vị trí cũ lại được gắn làm ảnh hiện hành.
- Mục 6 yêu cầu chạy cùng ca trên cả luồng giao diện và aiSetRequest. Ca "Kéo camera khi đang sinh" **chưa đạt trên luồng aiSetRequest**. Lỗi này chính yeu-cau-ai đã ghi ở mục "Cần lead sửa", nhưng chưa ai sửa.
- Sửa: giống modal. Trong `onCameraResult` dùng `ctx.updateMetadata({ cameras: applyCameraPatches(ctx.getNode(ctx.node.id).metadata.cameras, {[uid]: patch}) })`. Bỏ các lần ghi `cameras` sau khi sinh (361 và 470), hoặc chỉ ghi khi request có `cameras`, và ghi ngay trước khi sinh. `getLatestCameras` nên đọc `ctx.getNode(ctx.node.id)` thay vì `ctxRef.current.node` (ảnh chụp lúc render).

---

## VỪA

### V1. `updatedCameras` cuối lô áp lại patch cũ lên camera mới nhất, nên trả về `view` cũ hơn kết quả của lượt sau (đã xác minh, T2)
- Vị trí: `media.ts:627` `applyCameraPatches(getLatest(), patches)`. Bản đang chạy dùng nó ở `index.tsx:347,361` (modal không dùng).
- Tái hiện: lượt A sinh 4 góc, C4 chậm 400 ms. C1 của A xong ở khoảng 40 ms. Người dùng đổi action C1 rồi sinh riêng C1 (lượt B, ghi `inputKey` act-1a77…). Khi A kết thúc, `updatedCameras(A).C1.view.inputKey` = act-b747… (khóa cũ). Nếu ghi lại kết quả này, C1 hiện "ảnh cũ" và lần sau bị sinh lại thừa. Với `newVariant`, `view` còn trỏ về node cũ.
- Sửa: trả `getLatest()` (patch đã được áp qua `onCameraResult`), hoặc chỉ áp patch khi `latest.view?.requestId` vẫn là của lượt này hoặc chưa đổi.

### V2. Đổi dự án khi đang sinh: ảnh về muộn rơi vào dự án khác, còn dự án gốc mất kết quả (đã xác minh trên mock, cơ chế host xác minh bằng đọc mã)
- Host: `project.tsx` dùng chung component cho `/canvas/:id`. `nodesRef.current` bị thay bằng node của dự án B. `applyAgentOps` của closure cũ thêm node vào `nodesRef` hiện tại. `updateMetadata(A-node)` không tìm thấy node nên bị bỏ.
- Tái hiện (T6): đang sinh 4 góc thì đổi `nodesRef` sang dự án B. Kết quả: 4 node ảnh "📸 C#" bị thêm vào dự án B, camera của A không được cập nhật.
- Ca mục 6 "Đổi dự án" **chưa đạt**. Test `nghiem-thu` không bắt được vì mock mỗi ctx có kho node riêng.
- Sửa (phía plugin, ngắn): trong `produce`, trước `applyOps` và `onCameraResult`, kiểm tra `ctx.getNode(ctx.node.id)`. Không còn node thì bỏ qua và trả `status:"error"` ("dự án đã đổi"). Áp dụng tương tự cho storyboard, Xem nhanh và nhánh map của index.

### V3. Tin tuyệt đối vào `mapContentId`: thay bản đồ ngoài `setMap` thì gửi **bản đồ cũ** cho model, và ảnh cũ bị coi là hợp lệ (đã xác minh, T4/T7)
- Vị trí: `image-io.ts:69-72` (cache chỉ theo id, bỏ qua dataUrl). `media.ts:342-366` và `studio-modal.tsx:158-170` dùng `meta.mapContentId` nếu có.
- Tái hiện:
  1. Agent hoặc người dùng sửa `metadata.mapDataUrl` bằng `canvas_update_node` (tài liệu cho phép agent sửa metadata), `mapContentId` cũ vẫn còn.
  2. Khóa không đổi, nên mọi góc báo "đạt / dùng lại".
  3. Nếu có góc phải sinh, `getMapAssets(newUrl, oldId)` trả bản đồ cũ đã cache (cả `aspect` cũ) và gửi đi.
- Sửa (1 dòng): `contentIdForDataUrl` đã mã hóa độ dài (`c<len36>-…`). Chỉ dùng `mapContentId` khi nó bắt đầu bằng `c${mapDataUrl.length.toString(36)}-`, nếu không thì tính lại. Hoặc cache theo cặp (id, độ dài).

### V4. "Ảnh mất tệp được báo thiếu" chỉ đúng khi node bị xóa hoặc không có content (nghi ngờ)
- Vị trí: `core/view-status.ts:7-9`. `hasImageContent` chỉ cần `content || storageKey`.
- Sau khi mở dự án, `content` là URL blob (hoặc giá trị dự phòng của `resolveImageUrl` khi blob mất). Nếu blob trong IndexedDB bị dọn, ví dụ bởi `cleanupCanvasFiles`, node vẫn có `storageKey` và `content`. Kết quả: "đạt / reused", Follow nối vào ảnh hỏng.
- Chưa tái hiện trên app thật.
- Sửa: lúc kiểm tra dùng lại trong `generateParallelCameraViews`, với node có `storageKey` thì gọi `readHostIndexedDbImage` một lần mỗi lượt. Không có blob thì coi là `missing`.

---

## THẤP
1. **Request mới đến khi request trước đang chạy bị bỏ** (có từ trước): `index.tsx:101` `autoRunningRef` chặn. Deps `[aiSetRequest, aiSetHandled]` không đổi sau khi xong nên không chạy lại. Ngoài ra `aiSetResult.status:"running"` bị kẹt nếu tải lại trang giữa chừng. Sửa: thêm `cardBusy`/state đếm vào deps, hoặc chạy lại effect khi xong.
2. **`canonicalRefNodeIds` qua aiSetRequest hầu như không có tác dụng**: `index.tsx:291-303` đặt `zone` = tiêu đề node (ví dụ "📸 C1: Bếp") và `facingYaw` = 0. `pickCanonicalRef` cần tên camera chứa nguyên chuỗi zone, và lệch hướng ≤ 90° so với hướng Bắc. Agent không đặt được `canonicalRefUid`. Sửa: cho request truyền `{nodeId, zone, facingYaw}`, hoặc `cameras[].canonicalRefNodeId`.
3. Khóa ảnh không gồm mô tả ảnh chuẩn (`visibleObjects`, `zone`, `note` đều nằm trong prompt) và không gồm `camera.name` (cũng nằm trong prompt). Sửa mô tả thì ảnh không thành "cũ". Sửa: tăng `version` khi sửa mô tả, hoặc đưa các trường đó vào `CanonicalPart`.
4. UI không có "Tạo biến thể mới" cho video Follow/Relay. Video cùng khóa đang ở trạng thái `idle`/kẹt bị dùng lại mãi (`findVideoByKey`, `media.ts:846`), muốn tạo lại phải xóa node.
5. Code thừa (AGENTS.md): `ensureCameraUids`, `mapBearingDelta`, `inflightCount` không được dùng trong `src/`.
6. Thẻ node: "N/M góc ok" (`index.tsx:75-81`) đếm cả góc lỗi còn ảnh. Thẻ chỉ render lại khi node studio đổi, nên xóa node ảnh thì nút Follow không cập nhật trạng thái cho tới lần render sau.
7. `canvas/scripts/ai-set-cone.py:418`: `dist = hypot(dx, dy)` vẫn tính trên tọa độ chuẩn hóa (chưa nhân aspect). Ngưỡng 0,025 và "map delta" lệch với `mapDistance` bên TS.
8. `index.tsx:466`: cuối lô đặt `selectedCameraId` = camera đầu, ghi đè camera người dùng đang chọn trong modal.
9. Relay: thoại của camera cuối tuyến không bao giờ được đưa vào chặng nào (`media.ts:904` chỉ lấy thoại điểm đầu chặng). Nút Ingredients không chống bấm đúp (có từ trước; video, không phải ảnh).
10. Host: mỗi góc gọi `applyOps` một lần, mà `applyAgentOps` đặt lại undo snapshot mỗi lần, nên "Hoàn tác" của agent chỉ lùi góc cuối (host, có từ trước).

## Đã kiểm, không thấy lỗi
- Dedup: key `ctx.node.id|inputKey(+#variant)` có gồm provider, model, mapContentId, size. Promise lỗi được xóa khỏi Map nhờ `.finally` (T5). Bấm đúp ở modal bị chặn thêm bằng `runningRef`.
- Kết quả về muộn ở luồng modal: `getLatestCameras` = store cộng tọa độ đang kéo. Kết quả lệch khóa thành "🕘 bản cũ", không thay `view`. Lỗi thì giữ `view.nodeId` cũ.
- `onCameraResult` của modal đọc-sửa-ghi trên `storedCameras()` (đọc `nodesRef` đồng bộ), nên nhiều góc về cùng lúc không làm mất cập nhật của nhau.
- Kéo: chỉ `dragPreview`, thả chuột mới ghi metadata một lần. Không gọi AI khi kéo. Kéo đầu nón tính theo pixel màn hình, hộp bản đồ có `aspectRatio = mapAspect` và `objectFit: fill`. `autoYaw` dùng `mapVectorToYaw`.
- `contentIdForDataUrl` chỉ gọi trong `setMap`, khi thêm/thay ảnh chuẩn, trong `useMemo(keyCtx)` và trong index. Không gọi theo từng khung kéo. `currentKeys` mỗi khung kéo chỉ băm JSON nhỏ.
- Follow/Relay: `resolveRoute` không lấp node theo vị trí. Follow chỉ cần ảnh của điểm bắt đầu. Relay thiếu điểm nào thì báo đúng nhãn. `NO_TALK_SUFFIX` chỉ dùng khi im lặng hoặc không có thoại. Muse ≤ 4 ảnh tham chiếu, `referenceLines` đánh số theo ảnh thật gửi đi. Muse video/relay chỉ dùng khung đầu.
- Xem nhanh (`buildQuickViewSheet`) không gọi `ctx.ai`.
- Không mất tính năng cũ: Ingredients, Ghép One-Take (stitch), Sang Bàn 3D, chọn provider Flow/Muse, trau chuốt prompt bằng LLM vẫn còn. `handleGenerateSingleCamera` được thay bằng `runCameraViews`.
- `aiSetHandled` được ghi đồng bộ trước khi chạy. `aiSetResult.requestId` = `reqId`.

## Đối chiếu bảng mục 6
| Ca | Kết quả |
|---|---|
| Chỉ có đúng C1 → Follow ở bảng điều khiển và nút nhanh | **Đạt** về logic (modal `followRoute.ok`; thẻ: `imageCount≥1 && followRoute.ok`). Hiển thị: chỉ kiểm được trên UI |
| C1 lỗi, C2 thành công | **Đạt** (không lấy C2; ↻ thử lại riêng C1 bằng `targetUids`). Nếu C1 lỗi nhưng còn ảnh tốt cũ thì Follow dùng ảnh đó kèm cảnh báo, đúng ý "giữ ảnh tốt" |
| C1 + C3 có ảnh, thiếu C2; dời node | **Đạt** |
| Kéo camera khi ảnh cũ đang sinh | Luồng modal: **Đạt**. Luồng aiSetRequest: **Chưa đạt** (C2, V1) |
| Bấm hai lần khi đang sinh | **Đạt** (dedup + `runningRef`) |
| Mở lại dự án, sinh tất cả không đổi đầu vào; ảnh mất tệp báo thiếu | Không gọi lại: **Đạt**. Mất tệp: **Chưa đạt một phần** (V4 nghi ngờ). Sau khi sinh lại tại chỗ trên dự án đã mở lại, tải lại trang làm ảnh âm thầm quay về bản cũ (**C1**) |
| Đổi thoại / đổi một camera | **Đạt** (lưu ý THẤP 3: sửa mô tả ảnh chuẩn hoặc tên camera không đổi khóa) |
| Một góc chậm, một góc lỗi | **Đạt** |
| Xem nhanh, sắp xếp lại cảnh | **Đạt** |
| So sánh cảnh 5 → 6 → 7 | Chỉ kiểm được với model thật, trên UI và bằng mắt người. Ảnh chuẩn qua aiSetRequest gần như không tự áp (THẤP 2) |
| Đổi provider / đổi dự án | Provider: **Đạt** (khóa gồm provider/model/size). Dự án: **Chưa đạt** (V2) |

Chất lượng ảnh/video thật chưa được xác nhận (không gọi provider).

## Lead đã sửa sau kiểm định
- C1: cập nhật tại chỗ (góc, storyboard, Xem nhanh) xóa `storageKey/images/bytes/mimeType` cũ (`media.ts` `CLEAR_STORED_IMAGE`). Test tạm T3 không còn tái hiện.
- C2: `index.tsx` đọc camera mới nhất từ node (`readStoredCameras`), onCameraResult đọc-sửa-ghi trên bản mới nhất, bỏ 2 lần ghi đè `cameras` sau khi sinh và `selectedCameraId` cuối lô (cũng xử lý THẤP 8).
- V1: `updatedCameras` không áp patch của lượt này lên view mới hơn của lượt khác (T2 không còn tái hiện).
- V2: dự án đổi giữa chừng → bỏ kết quả, không applyOps/không patch (T6 không còn tái hiện).
- V3: `resolveContentId` chỉ tin `mapContentId` khi khớp độ dài bản đồ (T4, T7 không còn tái hiện).
- THẤP 5: bỏ `ensureCameraUids`, `inflightCount` (giữ `mapBearingDelta` vì có test).
- Chưa sửa: V4 (blob IndexedDB bị dọn — nghi ngờ), THẤP 1, 2, 3, 4, 6, 7, 9, 10.

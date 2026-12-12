# Kết quả loi-anh (Phòng Lõi dữ liệu)

Trạng thái: xong đợt 1. `npx tsc --noEmit -p .`: các file của loi-anh (types.ts, media.ts, image-io.ts, core/identity|input-key|view-status|runner.ts) **không lỗi**. Còn lỗi ở `spatial.ts` (thiếu `uid`, xem mục 4) và ở `studio-modal.tsx` / `index.tsx` (đổi API, đợt 2 sửa).
Đã chạy thử nhanh core bằng esbuild + Node (không gọi provider): relay thiếu C2 → báo "Thiếu ảnh C2", không nối C1→C3; Follow start C1 lỗi → "Thiếu ảnh C1 (C1 lỗi: timeout)", không lấy C2; đổi thoại không đổi khóa ảnh, đổi yaw có đổi; `contentIdForDataUrl` 5 MB mất ~2,6 ms; 2 lời gọi trùng khóa → 1 lần gọi thật.

## Đã xác minh provider từ mã (không giả định)
- Muse ảnh: `muse2api/.../routes/images.py` `MAX_REFERENCE_IMAGES = 4`, **trả lỗi** nếu >4 (không tự cắt) → plugin phải cắt và báo ảnh bị loại.
- Muse video: `routes/videos.py` + `flow-canvas/muse-video-script.js` chỉ lấy `first_frame` / ảnh đầu tiên.
- Flow video: `web/src/services/api/video.ts resolveVideoMode`: >2 ảnh tự chuyển "reference"; ≤2 là frames (đầu/cuối). Host `ctx.ai.generateImage` có references thì gọi `requestEdit`, thứ tự references giữ nguyên (`plugin-ref-0..n`).
- Flow ảnh: plugin không đặt giới hạn (Infinity).

## 1. types.ts (hợp đồng)
- `CameraViewRecord = { nodeId?, inputKey?, requestId?, status: "ok"|"error"|"pending", error?, at }`
- `CameraViewStatus = "ok"|"stale"|"missing"|"error"|"pending"` (tính ra, không lưu)
- `AiSetCamera`: thêm `uid: string` (bắt buộc), `dialogue?`, `sceneState?`, `canonicalRefUid?`, `view?: CameraViewRecord`, `previousViewNodeIds?: string[]`. **Bỏ `generatedNodeId`.** `id` chỉ là nhãn C#.
- `AiSetCanonicalRef = { uid, zone, facingYaw, visibleObjects, sourceNodeId, sourceKind: "image"|"video-frame", contentId, version, locked, note? }`
- `AiSetRequestCameraInput`: thêm `uid?`, `dialogue?`, `sceneState?`.
- `AiSetRequest`: thêm `followStartCameraId?`, `followSilent?`, `newVariant?`, `quickView?`, `canonicalRefNodeIds?`.
- `AiSetCameraResult = { uid, label, status: "ok"|"reused"|"error"|"missing"|"stale", nodeId?, error?, droppedRefs?: string[] }`
- `RunMetrics = { prepMs, providerWaitMs, firstResultMs?, totalMs, requests, reused, deduped, retries }` (providerWaitMs = hợp các khoảng có lời gọi đang chờ, không cộng dồn song song; `retries` luôn 0 vì retry nằm trong host/driver, plugin không thấy).
- `AiSetResult`: thêm `cameraResults?`, `metrics?` (giữ `failedCameraIds?`).
- `AiSetMetadata`: thêm `mapContentId?`, `canonicalRefs?`, `fixedStructure?`, `followStartUid?`, `followSilent?`. `selectedCameraId` giữ tên (giao-dien quyết định lưu uid hay nhãn; khuyên lưu uid).

## 2. core/ (thuần TS, không DOM)
`core/identity.ts`
- `newCameraUid(): string` (`cam-xxxxxx`)
- `relabelCameras(cams): AiSetCamera[]` — đánh lại C1..Cn, uid/ảnh đi theo camera
- `cloneCamera(cam): AiSetCamera` — uid mới, bỏ `view`/`previousViewNodeIds`
- `ensureCameraUids(cams)` — cấp uid cho camera đến từ aiSetRequest
- `findCamera(cams, ref?: string)` — theo uid hoặc nhãn C#

`core/input-key.ts`
- `fnv1a(str)`, `stableKey(parts)`, `VIEW_PROMPT_VERSION`
- `contentIdForDataUrl(dataUrl)` — độ dài + mẫu 4 KB đầu/giữa/cuối; gọi 1 lần khi nhập ảnh
- `backgroundKey({ mapContentId, preset, provider, model, size, camera:{x,y,yaw,fov,pitch}, canonical?, fixedStructure? })`
- `actedViewKey({ backgroundKey, characterContentId?, action?, sceneState? })` — **lời thoại không nằm trong khóa ảnh**
- `videoKey({ frameKeys, prompt, dialogue?, startState?, endState?, model, seconds, size, mode, silent })`
- `cameraViewKey({...background, camera (+action, sceneState), characterContentId?})` — nền nếu cảnh trống, ảnh diễn nếu có nhân vật/hành động/trạng thái. Khóa KHÔNG gồm camera khác hay nhãn C# → đổi 1 camera / sắp xếp lại không làm góc khác thành "cũ".

`core/view-status.ts`
- `type GetNode = (id) => CanvasNodeData | null`
- `hasImageContent(node)`, `cameraViewNode(getNode, cam)` (chỉ theo `view.nodeId`)
- `cameraViewStatus(getNode, cam, currentKey?): CameraViewStatus`
- `resolveRoute({ cameras, startUid?, mode: "follow"|"relay", getNode, currentKeys? }): { ok, cameras (tuyến từ điểm bắt đầu), frames: {uid,label,camera,node}[], missingLabels, warnings, message }` — không bao giờ lấp bằng node theo vị trí; follow chỉ cần ảnh điểm bắt đầu; relay cần đủ mọi điểm. Ảnh cũ/lỗi nhưng còn ảnh tốt trước đó → dùng được, kèm `warnings`.
- `pickCanonicalRef(cam, refs)` — `canonicalRefUid` chọn tay trước; nếu không: ảnh có `zone` nằm trong tên/sceneState camera (bỏ dấu), lệch hướng ≤ `CANONICAL_MAX_YAW_DELTA` = 90°, ưu tiên `locked`, rồi gần hướng nhất. Không cùng khu vực / góc ngược → không dùng (không lật ảnh cũ).

`core/runner.ts`
- `newRequestId()`, `runDeduped(key, fn) → { promise, deduped }` (Map key→Promise, xóa khi xong), `inflightCount()`
- `createMetrics(now?) → { metrics, prepDone(), firstResult(), timeProvider(fn), finish() }`

## 3. image-io.ts + media.ts
`image-io.ts`: `blobToDataUrl`, `loadHtmlImage`, `normalizeImageDataUrl`, `getImageDimensions` (chuyển từ media, media re-export) + `getMapAssets(mapDataUrl, mapContentId?) → Promise<{ contentId, img, clean:{dataUrl,width,height}, aspect }>` cache theo contentId, giữ 2 mục, lỗi thì bỏ khỏi cache.

`media.ts` — export mới / đổi:
- `cameraKeyContext(ctx, { mapDataUrl?, mapContentId?, preset, provider?, withCharacter, characterDataUrl?, characterContentId?, canonicalRefs?, fixedStructure? }): CameraKeyContext`
- `cameraInputKey(kc, cam): string` — UI dùng để tính `stale` (không sinh ảnh)
- `applyCameraPatches(cameras, patches: Map|Record<uid, CameraPatch>)`, `type CameraPatch = Partial<Pick<AiSetCamera,"view"|"previousViewNodeIds">>`
- `planReferences(items: RefPlanItem[], max) → { refs, lines, dropped }`
- `generateParallelCameraViews({ ctx, mapDataUrl, mapContentId?, preset, cameras, targetUids?, withCharacter, characterDataUrl?, characterContentId?, canonicalRefs?, fixedStructure?, provider?, newVariant?, requestId?, getLatestCameras?, onCameraResult?(result, patch), onProgress? }) → Promise<{ updatedCameras, cameraResults, metrics }>`
  - **`targetIndices` → `targetUids`** (mặc định tất cả). Không còn `createdNodeIds`/`failed`; **không throw khi tất cả lỗi** — đọc `cameraResults`.
  - Khóa khớp + ảnh còn → `reused` (không giải mã bản đồ nếu tất cả dùng lại). Trùng khóa đang chạy → dùng chung (dedup key gồm `ctx.node.id`; newVariant dùng hậu tố `#variant` nên vẫn chống bấm đúp).
  - Mỗi góc xong: `applyOps` ngay + `onCameraResult`. Kết quả về khi khóa camera mới nhất (`getLatestCameras`) đã khác hoặc camera bị xóa → node "🕘 … (bản cũ)" đặt lệch sang phải, thêm vào `previousViewNodeIds`, status `stale`, không đổi `view`. Lỗi → giữ `view.nodeId/inputKey` cũ, `status:"error"`. newVariant thành công → node mới, node cũ vào `previousViewNodeIds`; không newVariant → cập nhật node cũ tại chỗ.
  - Thứ tự ảnh: bản đồ sạch → nón → ảnh chuẩn khu vực (nếu có) → nhân vật; `referenceLines` đánh số theo ảnh thật gửi đi; Muse >4 thì loại theo ưu tiên (nón 5 > bản đồ 4 > nhân vật 3 > ảnh chuẩn 2) và ghi `droppedRefs` (thực tế tối đa 4 mục nên chưa bị loại). Ảnh chuẩn không đọc được cũng ghi vào `droppedRefs`. `fixedStructure`, `sceneState` được nối vào prompt.
  - Metadata node ảnh: `aiSetCameraUid`, `aiSetCameraId` (nhãn), `aiSetInputKey`, `aiSetRequestId`.
- `generateStoryboardSheet({ ..., mapContentId? })` giữ nguyên vai trò (dùng model ảnh), dùng cache bản đồ + referenceLines; tiêu đề "✏️ Storyboard AI (dùng model ảnh)".
- **Mới** `buildQuickViewSheet({ ctx, cameras, existingNodeId?, secondsByUid?, currentKeys? }) → Promise<{ nodeId, missingLabels }>` — lưới canvas 2D, nhãn `C# · tên · Ns`, hành động + thoại, ô "THIẾU ẢNH", huy hiệu "ẢNH CŨ"/"LỖI LẦN TẠO"/"ĐANG TẠO". Không gọi `ctx.ai`. Node `isAiSetQuickView: true`.
- `spawnFollowOneTakeVideo({ ctx, cameras, startUid?, seconds?, provider?, customPrompt?, silent?, newVariant? }): string` — **bỏ `frameNodes`**; dùng `resolveRoute(follow)`; thiếu ảnh điểm bắt đầu → throw "Thiếu ảnh C1 (…)". Prompt bắt đầu từ điểm đã chọn. Video cùng khóa (của node này, chưa lỗi) → trả lại id cũ, không tạo lại.
- `spawnParallelRelayVideos({ ctx, preset, cameras, startUid?, customSegmentPrompts?, seconds?, provider?, aspect?, silent?, newVariant? }): string[]` — **bỏ `frameNodes`**; `resolveRoute(relay)`, thiếu điểm nào throw đúng nhãn. `customSegmentPrompts` vẫn đánh chỉ số trên TOÀN BỘ cameras. Chặng cùng khóa đã có thì dùng lại.
- `compileFollowOneTakePrompt(cameras, seconds, opts?: { silent? })`; hằng mới `NO_OVERLAY_SUFFIX`. Có `dialogue` và không `silent` → câu DIALOGUE (tiếng Việt, "Tên: lời", không tên thì nhân vật chính nói) + `NO_OVERLAY_SUFFIX`, **không** nối `NO_TALK_SUFFIX`; im lặng → `NO_TALK_SUFFIX`. Relay: chặng i dùng thoại của điểm đầu chặng.
- Video metadata: `aiSetVideoKey`, `aiSetOwnerId`, (follow) `aiSetFollowStartUid`.
- **Xóa `resolveOrderedCameraViewNodes`** (fallback theo vị trí). `resolveReadyDownstreamRelayVideos` và `sendCameraViewToDirectorDesk` dùng `view.nodeId`.

## 4. Lỗi typecheck còn lại (đợt 2 sửa)
`spatial.ts` (không phải file loi-anh; hinh-hoc đã xong) — `createDefaultCameras` (dòng 161–176) và `sanitizeRequestCameras` (184) thiếu `uid`. Sửa: `import { newCameraUid } from "./core/identity"`; thêm `uid: newCameraUid()`; sanitize thêm `uid: item.uid || newCameraUid(), dialogue: item.dialogue?.trim() || undefined, sceneState: ...`. (Đã báo lead trên bảng tin.)

`index.tsx`:
- dòng 10: import `resolveOrderedCameraViewNodes` → dùng `resolveRoute({ cameras, getNode: ctx.getNode, mode, startUid })` từ `./core/view-status` (dòng 57 `orderedFrameNodes`: Follow hiện khi `resolveRoute(follow).ok`, kể cả chỉ có C1).
- 230: `targetIndices` → `targetUids` (bỏ hẳn để chạy tất cả); truyền `mapContentId`, `canonicalRefs`, `fixedStructure`, `newVariant`, `getLatestCameras: () => ctxRef.current.node.metadata.cameras`.
- 236–237: `createdNodeIds`/`failed` → từ `cameraResults` (viewNodeIds = nodeId của ok/reused; failedCameraIds = label của error); ghi `cameraResults`, `metrics` vào `aiSetResult`.
- 240: `c.generatedNodeId` → `c.view?.nodeId`.
- 271, 285, 358, 381: bỏ `frameNodes`; truyền `startUid: reqSnapshot.followStartCameraId ?? meta.followStartUid`, `silent: reqSnapshot.followSilent ?? meta.followSilent`, (relay) `aspect`. Bắt lỗi throw để báo "Thiếu ảnh C#".
- `sanitizeRequestCameras` kết quả cần giữ uid: khớp camera cũ theo `uid` để không mất `view`.
- `quickView: true` → gọi `buildQuickViewSheet` (không model).

`studio-modal.tsx`:
- 11: import `resolveOrderedCameraViewNodes` (dòng 135 `orderedFrameNodes`) → `resolveRoute`.
- 238, 1286: tạo camera mới thiếu `uid` → `newCameraUid()`; nhân bản dùng `cloneCamera`; sau sắp xếp/xóa dùng `relabelCameras`.
- 449, 493: `targetIndices` → `targetUids: [selectedCamera.uid]` / bỏ.
- 488, 500: `createdNodeIds`, `failed` → `cameraResults`; dùng `onCameraResult` để cập nhật metadata từng góc (merge bằng `applyCameraPatches` trên camera mới nhất).
- 588, 606: bỏ `frameNodes`, thêm `startUid`, `silent`.
- 1526, 1638, 1913, 1923: `generatedNodeId` → `cameraViewNode(ctx.getNode, cam)` / `cameraViewStatus(...)` để hiện ok/cũ/thiếu/lỗi/đang chạy.
- Trạng thái "đang chạy": modal tự đặt `view: { ...view, status: "pending", requestId }` trước khi gọi (media không tự ghi pending).

## 5. Hạn chế
- `getLatestCameras` chỉ bắt thay đổi camera; nếu đổi bản đồ/nhân vật/ảnh chuẩn trong lúc chờ, kết quả vẫn được coi là hiện hành (khóa so với `kc` lúc bắt đầu).
- Chọn ảnh chuẩn theo khu vực dựa vào tên camera chứa tên `zone` (camera chưa có trường zone riêng); không khớp tên thì phải chọn tay `canonicalRefUid`.
- Mỗi góc tối đa 1 ảnh chuẩn → với Muse luôn ≤ 4 ảnh, logic loại ảnh có nhưng chưa phát sinh thực tế.
- Video dedup chỉ dựa trên node video còn trên Canvas có `aiSetVideoKey` cùng `aiSetOwnerId`, status khác "error"; không dedup video theo Promise.
- Khóa ảnh dùng `contentIdForDataUrl` lấy mẫu: hai ảnh cùng độ dài và giống hệt ở 3 vùng mẫu sẽ trùng ID (rất hiếm). Nhân vật không truyền `characterContentId` thì media tính mẫu mỗi lần gọi (rẻ, ~ms).
- Chất lượng ảnh/video thật chưa xác nhận (không gọi provider).

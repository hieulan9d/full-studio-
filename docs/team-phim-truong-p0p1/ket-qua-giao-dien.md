# Kết quả giao-dien (Phòng Giao diện, đợt 2)

File đã sửa: chỉ `canvas/app/plugins/canvas/ai-set/src/studio-modal.tsx`.
`npx tsc --noEmit -p .`: **0 lỗi toàn plugin** (lúc chạy, index.tsx của yeu-cau-ai cũng đã sạch). `node build.mjs`: build được, đã đồng bộ `web/public/plugins/ai-set.js`. `node test/run.mjs`: 3 file, 0 lỗi. Không gọi provider.

## Thay đổi theo mục

1. **Hết lỗi tsc theo API mới.** Bỏ `resolveOrderedCameraViewNodes`, `targetIndices`, `createdNodeIds/failed`, `generatedNodeId`, `frameNodes` (Follow/Relay). Dùng `targetUids`, `cameraResults`, `onCameraResult`, `getLatestCameras`, `resolveRoute`, `cameraViewNode/cameraViewStatus`, `cameraKeyContext/cameraInputKey`, `applyCameraPatches`, `buildQuickViewSheet`, `newRequestId`. Ingredients vẫn nhận `frameNodes` nên truyền node ảnh lấy theo `view.nodeId` của từng camera (không đoán theo vị trí trên Canvas).
2. **Camera theo `uid`.** `selectedCameraId` giờ lưu uid (`findCamera` vẫn nhận nhãn C# do agent ghi). Chọn / kéo / ◀▶ sắp xếp / xóa đều theo uid. Mọi lần ghi danh sách đi qua `updateCameras` → `relabelCameras` (nhãn C1..Cn đánh lại, `view` đi theo camera). Thêm nút **⧉ Nhân bản Cx** dùng `cloneCamera` (uid mới, không có ảnh, lệch +4%). Thêm máy (click bản đồ / nút) cấp `newCameraUid()`. Các thao tác sửa đọc camera mới nhất từ store (`ctx.getNode(ctx.node.id)`, host cập nhật đồng bộ) nên không ghi đè kết quả vừa về.
3. **Trạng thái từng góc.** Thanh chip C1..Cn, nhãn trên bản đồ và ô "Bắt đầu từ" hiện ✓ đạt / ◐ ảnh cũ / ○ thiếu ảnh / ✕ lỗi (tooltip có lỗi) / ⏳ đang chạy. Khóa hiện tại tính bằng `cameraKeyContext` (memo) + `cameraInputKey`. Góc lỗi có nút **↻ Thử lại** ngay trên chip. Ở panel camera đang chọn có dòng trạng thái và 3 nút: **📸 Sinh góc này** (đạt → "dùng lại", không gọi model; lỗi → "↻ Thử lại góc này"), **🎲 Tạo biến thể mới** (`newVariant: true`), **🕺 Sang Bàn 3D** (bật khi có `view.nodeId` còn ảnh). **Sinh tất cả** chỉ gửi uid đang thiếu/cũ/lỗi (bỏ qua góc đang chạy); không còn góc nào thì báo "dùng lại, không gọi model". Nhãn nút ghi số góc sẽ sinh.
4. **Chống bấm đúp và hiện kết quả dần.** `runningRef` (uid → requestId) được cập nhật đồng bộ trước khi gọi: bấm lần 2 cho cùng góc thì bị lọc, nút khóa (ngoài dedup của core). Sinh ảnh góc máy **không còn khóa cả modal** (`busyTask`): vẫn kéo, sửa, sinh góc khác được. `onCameraResult` ghép patch vào camera mới nhất ngay khi từng góc xong (`applyCameraPatches(storedCameras(), {[uid]: patch})`) và gỡ trạng thái "đang chạy" của góc đó. `getLatestCameras` = camera mới nhất trong store **cộng toạ độ đang kéo** → kéo trong lúc sinh thì core coi kết quả là "bản cũ" (lưu vào `previousViewNodeIds`), không thay ảnh hiện hành. Sau khi thả, góc đó hiện "ảnh cũ" (hoặc "thiếu ảnh" nếu chưa có ảnh). Tổng kết cuối lô: tạo mới / dùng lại / thời gian tổng, thời gian tới ảnh đầu / góc về muộn / lỗi từng góc / ảnh tham chiếu bị loại (`droppedRefs`).
   - "Đang chạy" chỉ giữ ở UI, không ghi `view.status: "pending"` vào metadata (tránh kẹt trạng thái khi tải lại giữa chừng).
5. **Hình học.** Hướng tự đặt khi thêm camera dùng `mapVectorToYaw(prevCam, {x,y}, mapAspect)`. Kéo đầu nón theo pixel vẫn dùng `vectorToYaw`. `mapAspect` lấy từ `getMapAssets(mapDataUrl, mapContentId).aspect` (giải mã 1 lần, cache dùng chung với lúc sinh ảnh). `compileSpatialAxisLockRules` / `compileRelaySegmentPrompts` nhận `{ aspect: mapAspect }`, relay spawn nhận `aspect`. `mapContentId = contentIdForDataUrl(...)` được tính **một lần** trong `setMap` (tạo bản đồ, lấy từ ảnh nối vào, chọn [Bản đồ], tải từ máy, nâng cấp 2D→3D), không tính khi kéo. Kéo tâm/đầu nón chỉ đặt `dragPreview` (state cục bộ, hiển thị nón/nhãn/trạng thái). **Thả chuột mới ghi metadata một lần** (kèm axisLock/segment). Trước đây mỗi pointermove ghi metadata. Không gọi AI khi kéo. Luật trục / prompt chặng tính trên camera đã lưu nên không biên dịch lại trong lúc kéo.
6. **Follow / Relay.** Ô **Bắt đầu từ** (mặc định camera đầu, lưu `followStartUid`) kèm trạng thái từng điểm. `followRoute` / `relayRoute` = `resolveRoute(...)` với `currentKeys`. Nút Follow bật khi `followRoute.ok` (chỉ cần ảnh điểm bắt đầu, kể cả có đúng 1 ảnh). Nếu không, nút tắt và hiện lý do đỏ, ví dụ "Thiếu ảnh C1 (C1 lỗi: …)". Có cảnh báo (điểm đầu dùng ảnh cũ) thì hiện màu vàng. Relay tắt và báo điểm thiếu, không nối nhảy qua. Ô **Lời thoại** (`dialogue`) và **Trạng thái theo cảnh** (`sceneState`) cho từng camera. Công tắc **🔇 Im lặng** (`followSilent`): chưa đặt thì mặc định = không có thoại; có thoại thì mặc định không im lặng. Truyền `silent` cho cả Follow và Relay. Video Follow cùng khóa → báo "dùng lại".
7. **Xem nhanh** → `buildQuickViewSheet({ ctx, cameras, existingNodeId: quickViewNodeId, currentKeys })` (không model), lưu `quickViewNodeId` (cùng khóa index.tsx dùng). Nút cũ đổi tên thành **✏️ Vẽ storyboard AI (dùng model ảnh)**, truyền thêm `mapContentId`.
8. **Ảnh chuẩn khu vực** (cột trái, mục "5. Ảnh chuẩn khu vực"):
   - Thêm từ danh sách ảnh nối vào bằng nút **[Ảnh chuẩn]** cạnh [Bản đồ] / [Nhân vật]. `contentId` tính 1 lần, `version` 1, hướng mặc định = yaw camera đang chọn.
   - Mỗi ảnh có ô khu vực (zone), hướng nhìn (độ + chữ hướng), vật thể nhìn thấy, ghi chú, **🔓 Chốt / 🔒 Đã chốt**, **🔁 Thay ảnh…** (chọn ảnh nối vào khác → `version+1` → các góc phụ thuộc thành "ảnh cũ" nhờ khóa), và ✕ xóa (gỡ `canonicalRefUid` khỏi camera đang trỏ tới).
   - Hai ảnh **đã chốt** cùng khu vực (so khớp bỏ dấu) lệch hướng ≤ 30° → khung cảnh báo đỏ, hiện **hai ảnh cạnh nhau**, mỗi ảnh có nút "Giữ ảnh này" (ảnh kia bỏ chốt).
   - Ô **Cấu trúc cố định** (`fixedStructure`).
   - Panel camera có ô chọn ảnh chuẩn: "Tự chọn (đang dùng: …)" theo `pickCanonicalRef`, hoặc chọn tay `canonicalRefUid`.
   - Hợp với ca mẫu (ket-qua-ca-mau mục 2): nối 2 khung `f6c` (bếp nhìn qua vòm, ~10°) và `f7`/`s6_9.5` (phòng khách nhìn Đông, 90°) vào node, bấm [Ảnh chuẩn], đặt zone trùng tên phòng camera, rồi chốt. Phần "không tranh, tay nắm trái" ghi vào vật thể nhìn thấy / cấu trúc cố định.
9. tsc 0 lỗi, build ok (xem đầu file).

## Cách thử tay trong app
1. Mở node 🏠 Phim trường AI → Studio. Nạp bản đồ 9:16 hoặc 1:1. Click 2 điểm theo đường chéo: hướng tự đặt khớp mũi tên trên ảnh (16:9 (0,0)→(1,1) ≈ 119°).
2. Kéo tâm C2 liên tục: nón và nhãn chạy mượt, metadata chỉ đổi khi thả. Nếu C2 có ảnh thì sau khi thả hiện "◐ ảnh cũ", các góc khác vẫn "✓".
3. Chọn C2 → ◀: nhãn đổi thành C1/C2 nhưng huy hiệu ảnh đi theo camera (chip và node ảnh khớp tên phòng). ⧉ Nhân bản: camera mới "○ thiếu ảnh".
4. Sinh tất cả lần 2 khi không đổi gì: báo "dùng lại, không gọi model". Bấm đúp 📸 trên 1 góc: chỉ 1 yêu cầu (lần 2 báo "đang chạy").
5. Trong lúc 1 góc đang sinh, kéo góc đó: kết quả về thành node "🕘 … (bản cũ)", ảnh hiện hành không đổi.
6. Xóa ảnh của C1 trên Canvas: nút Follow tắt, hiện "Thiếu ảnh C1 …". Đổi "Bắt đầu từ" sang C2 (có ảnh): Follow bật. Chỉ có đúng C1 có ảnh: Follow vẫn bật.
7. Ghi lời thoại ở C1: 🔇 Im lặng tự bỏ tích (chưa đặt tay), ảnh không thành "cũ". Sửa "Trạng thái theo cảnh": góc đó thành "cũ".
8. 👁️ Xem nhanh: tạo/cập nhật node lưới, không có lời gọi model.
9. Ảnh chuẩn: [Ảnh chuẩn] trên 2 ảnh nối vào, đặt cùng zone, hướng 80° và 100°, chốt cả hai → hiện cảnh báo + 2 ảnh cạnh nhau. Thay ảnh → v2, các góc có tên phòng chứa zone thành "cũ".

## Cần lead sửa / lưu ý cho file khác
- `types.ts`: `AiSetMetadata` chưa có `quickViewNodeId` (modal và index.tsx đều phải ép kiểu `Record<string, unknown>`). Nên thêm `quickViewNodeId?: string`.
- `spawnIngredients15sVideo` vẫn nhận `frameNodes` (không theo resolveRoute). Modal truyền node theo `view.nodeId`. Nếu muốn thống nhất thì đổi chữ ký trong media.ts.
- `cameraKeyContext` gọi `pickImageModel(ctx, …)`. Modal memo theo đầu vào, không theo `ctx`, nên nếu người dùng đổi model mặc định khi modal đang mở, trạng thái "cũ" chỉ cập nhật khi một đầu vào khác đổi (media khi sinh vẫn dùng model đúng).
- Chưa có cách trích khung từ video làm ảnh chuẩn (`sourceKind: "video-frame"`). UI chỉ nhận ảnh nối vào. Muốn dùng khung video thì cần helper trích khung trong media.ts.

## Hạn chế
- "Đang chạy" chỉ ở UI của modal. Đóng modal giữa chừng thì kết quả vẫn được ghi (qua `ctx`) nhưng node không hiện "đang chạy".
- Kết quả về khi đang kéo nhưng chưa thả mà toạ độ tạm vẫn giữ nguyên khóa (chưa kéo xa) thì vẫn được coi là hiện hành. Đổi bản đồ / nhân vật / ảnh chuẩn trong lúc chờ không làm kết quả thành cũ (hạn chế của core, đã ghi ở ket-qua-loi-anh).
- Thanh trượt yaw và các ô chữ vẫn ghi metadata mỗi lần đổi như trước. Chỉ thao tác kéo trên bản đồ được gom lại khi thả.
- Chưa thử trong app thật (chỉ kiểm tra kiểu, build và test sẵn có). Chất lượng ảnh/video thật chưa xác nhận.

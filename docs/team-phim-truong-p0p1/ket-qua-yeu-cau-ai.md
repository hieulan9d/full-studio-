# Kết quả yeu-cau-ai (Phòng Lệnh AI)

File sửa: chỉ `ai-set/src/index.tsx`. `tsc --noEmit -p .`: index.tsx 0 lỗi.

## Luồng aiSetRequest (schema cuối)
`aiSetRequest` = `AiSetRequest` trong types.ts (provider, id, preset, mapPrompt, emitMapNode, useUpstreamMap/Character, upstreamMapNodeId/CharacterNodeId, withCharacter, cameras[], generateViews, generateStoryboard, createFollowVideo, followSeconds, createRelayVideos, seconds, followStartCameraId, followSilent, newVariant, quickView, canonicalRefNodeIds).
- cameras[]: `{ uid?, id?, name, x, y, yaw, fov?, pitch?, action?, dialogue?, sceneState? }`. Camera cũ được giữ (uid + view + previousViewNodeIds + canonicalRefUid) CHỈ khi `uid` hoặc `id` (nhãn, không phân biệt hoa thường) trùng camera cũ; không ghép theo vị trí/tên. Còn lại uid mới. Nhãn đánh lại C1..Cn theo thứ tự. Đổi x/y/yaw... => khóa ảnh đổi => góc đó "cũ" và được sinh lại.
- generateViews: mặc định true nếu có cameras (false nếu quickView và không nói rõ). Góc đúng khóa + ảnh còn = `reused` (không gọi model). `newVariant: true` bỏ qua cache.
- quickView: buildQuickViewSheet (không model), id node lưu `metadata.quickViewNodeId` và `aiSetResult.quickViewNodeId`.
- generateStoryboard: vẫn là storyboard AI (model ảnh).
- canonicalRefNodeIds: tạo canonicalRefs từ node ảnh (zone = tiêu đề node, facingYaw 0, locked); gộp vào metadata.canonicalRefs. Ảnh chuẩn chỉ tự dùng khi tên camera chứa zone (pickCanonicalRef).
- createFollowVideo/createRelayVideos: điểm bắt đầu = `followStartCameraId` (nhãn hoặc uid) ?? metadata.followStartUid ?? camera đầu. Không tìm thấy -> lỗi nêu rõ. Thiếu ảnh điểm đầu -> lỗi "Thiếu ảnh C#..." (từ resolveRoute), không lấy camera khác; Relay không nhảy qua điểm thiếu. `followSilent` ?? metadata.followSilent. Truyền `{aspect}` từ tỉ lệ bản đồ (getMapAssets), lưu `mapContentId`.
- Ghi metadata: cameras (ghi ngay từng góc khi xong qua onCameraResult), mapContentId, canonicalRefs, followStartUid, followSilent, selectedCameraId (nhãn, vì modal đang dùng nhãn).

## aiSetResult
`{ requestId, status: "running"|"done"|"error", ok, at, mapReady, mapNodeId?, viewNodeIds (nodeId của góc ok/reused), storyboardNodeId?, quickViewNodeId?, videoNodeIds, cameraResults[{uid,label,status:"ok"|"reused"|"error"|"missing"|"stale",nodeId?,error?,droppedRefs?}], metrics?{prepMs,providerWaitMs,firstResultMs?,totalMs,requests,reused,deduped,retries}, failedCameraIds? (nhãn), errors?, error? }`.
- Thành công một phần (có góc lỗi nhưng còn góc ok): status "done", ok true, kèm failedCameraIds/errors.
- ok=false/status "error": không góc nào ok khi có yêu cầu sinh, hoặc video Follow/Relay lỗi (vd thiếu ảnh điểm đầu); camera + cameraResults vẫn được lưu. Lỗi nặng (thiếu bản đồ...) -> status error.

## Nút nhanh trên thẻ
- Số đếm "N máy • M ảnh" tính theo view.nodeId thật.
- Dòng tóm tắt: "3/4 góc ok, C2 thiếu" (ok/cũ/thiếu/lỗi/đang tạo; "cũ" chỉ hiện nếu view.status không đạt; thẻ không tính khóa nên không phát hiện stale do đổi đầu vào, modal làm việc đó).
- Follow: hiện khi có >=1 ảnh; bật khi resolveRoute(follow).ok (chỉ cần ảnh điểm đầu); tooltip hiện thông báo thiếu. Sửa điều kiện cũ (đang ẩn khi <2 ảnh).
- Relay: hiện khi >=2 ảnh, bật khi resolveRoute(relay).ok (đủ mọi điểm từ điểm đầu).
- Mới: nút "Xem nhanh" (buildQuickViewSheet). Hàng nút cho phép xuống dòng.

## Cần lead sửa
- types.ts: thêm `quickViewNodeId?: string` vào `AiSetResult` và `AiSetMetadata` (hiện đọc/ghi bằng cast).
- Nếu modal đổi selectedCameraId sang uid thì index.tsx (đang ghi nhãn) cần đổi theo.
- Lúc chạy, patch ghi vào danh sách camera cục bộ; chỉnh sửa camera của người dùng giữa chừng ở modal có thể bị ghi đè bởi patch kế tiếp (getLatestCameras vẫn phát hiện đổi khóa và lưu thành bản cũ).

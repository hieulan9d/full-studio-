# Team Phim trường AI — P0/P1 (nhất quán không gian + tốc độ)

Đề bài gốc: `docs/CLAUDE-PHIM-TRUONG-AI-NHAT-QUAN-VA-TOC-DO.md` (mọi worker ĐỌC TRƯỚC, nhất là mục 4, 5, 6).
Plugin: `canvas/app/plugins/canvas/ai-set/` (gọi tắt `AI/`). Thư mục team: `docs/team-phim-truong-p0p1/` (gọi tắt `TEAM/`).
Bản gốc trước khi sửa: `TEAM/backup-src/` (KHÔNG sửa; dùng để đo "trước").

## Luật chung (mọi worker)
- Đọc `canvas/app/AGENTS.md`: code ngắn, không thêm lớp trừu tượng thừa, **không viết code tương thích dữ liệu cũ / migration** (dự án chưa phát hành), không sửa file ngoài phần được giao, không rollback thay đổi người dùng.
- **CẤM gọi provider thật / sinh media trả phí** (Flow, Muse, Gemini, canvas generate). Chỉ dùng mô phỏng.
- Không commit, không push, không tự gọi subagent. Không đọc/in token, `*.local.json`.
- Kiểm tra kiểu: `cd AI && npx tsc --noEmit -p .` (đợt 1 được phép còn lỗi ở `studio-modal.tsx`/`index.tsx` do đổi API — đợt 2 sửa). Build: `cd AI && node build.mjs`.
- Báo cáo đầy đủ vào `TEAM/ket-qua-<tên>.md`; trả lời cuối cho lead ≤5 dòng.

## Hợp đồng dữ liệu chung (lead chốt — mọi worker tuân theo)
`types.ts` (chủ: `loi-anh`):
- `AiSetCamera.uid: string` — định danh ổn định, cấp 1 lần (`cam-xxxxxx`), không đổi khi kéo/sắp xếp; nhân bản cấp uid mới.
- `AiSetCamera.id` — CHỈ là nhãn hiển thị `C1..Cn`, luôn đánh lại theo thứ tự (hàm `relabelCameras`).
- Bỏ `generatedNodeId`; thay bằng `view?: CameraViewRecord` = `{ nodeId?, inputKey?, requestId?, status: "ok"|"error"|"pending", error?, at }` và `previousViewNodeIds?: string[]` (bản cũ / kết quả đến muộn).
- Trạng thái tính ra (không lưu): `ok | stale | missing | error | pending` — `stale` = có ảnh nhưng inputKey hiện tại khác.
- `AiSetCamera.dialogue?: string` (lời thoại cảnh, tiếng Việt), `sceneState?: string` (trạng thái theo cảnh: cửa mở/đóng, đạo cụ, người ở phòng nào), `canonicalRefUid?: string` (chọn tay ảnh chuẩn).
- `AiSetCanonicalRef = { uid, zone, facingYaw, visibleObjects, sourceNodeId, sourceKind: "image"|"video-frame", contentId, version, locked, note? }`; `AiSetMetadata.canonicalRefs?: AiSetCanonicalRef[]`, `fixedStructure?: string` (cấu trúc cố định: vị trí cửa, vòm, cửa sổ…).
- `AiSetMetadata.mapContentId?: string` (tính 1 lần khi nhập/thay bản đồ), `followStartUid?`, `followSilent?: boolean`.
- `AiSetRequest` thêm: `followStartCameraId?` (nhãn C# hoặc uid), `newVariant?: boolean` (bỏ qua cache), `quickView?: boolean` (xem nhanh, không gọi model), `canonicalRefNodeIds?: string[]`, `cameras[].dialogue/sceneState`.
- `AiSetResult` thêm: `cameraResults: { uid, label, status: "ok"|"reused"|"error"|"missing"|"stale", nodeId?, error? }[]`, `metrics?: RunMetrics`.
- `RunMetrics = { prepMs, providerWaitMs, firstResultMs?, totalMs, requests, reused, deduped, retries }`.

Module lõi mới `AI/src/core/` (chủ: `loi-anh`), thuần TS, không đụng DOM:
- `identity.ts`: `newCameraUid()`, `relabelCameras(cams)`, `cloneCamera(cam)`.
- `input-key.ts`: băm ổn định nhanh (FNV-1a) cho chuỗi; `contentIdForDataUrl(dataUrl)` (độ dài + mẫu đầu/giữa/cuối, gọi 1 lần khi nhập ảnh, không gọi khi kéo); `backgroundKey(...)`, `actedViewKey(...)`, `videoKey(...)` theo mục 4.3 đề bài.
- `view-status.ts`: `cameraViewStatus(getNode, cam, currentKey)`; `resolveRoute({ cameras, startUid, mode: "follow"|"relay", getNode })` → `{ ok, frames, missingLabels, message }` — **không bao giờ tự lấp bằng node theo vị trí trên Canvas**, thiếu C2 thì không nối C1→C3.
- `runner.ts`: gộp yêu cầu trùng đang chạy (Map inputKey → Promise), `createMetrics()`, `newRequestId()`.

`AI/src/image-io.ts` (chủ: `loi-anh`): chuyển `blobToDataUrl, loadHtmlImage, normalizeImageDataUrl, getImageDimensions` ra đây (media.ts re-export) + cache giải mã/chuẩn hóa bản đồ theo `mapContentId`.

`spatial.ts` + `AI/src/core/geometry.ts` (chủ: `hinh-hoc`):
- `mapVectorToYaw(a, b, aspect)` = `vectorToYaw((b.x-a.x)*aspect, (b.y-a.y)*1)` với `aspect = W/H` của bản đồ; pixel thì dùng `vectorToYaw` trực tiếp. (0,0)→(1,1) trên 16:9 = 119,36°.
- Các hàm compile thêm tham số cuối tùy chọn `opts?: { aspect?: number; ... }`, GIỮ thứ tự tham số cũ:
  `compileSpatialAxisLockRules(preset, cameras, opts?)`, `compileCameraViewPrompt(preset, camera, allCameras, camIndex, hasCharacterRef, opts?: { aspect?, referenceLines?: string[] })`, `compileRelaySegmentPrompts(preset, cameras, seconds, opts?: { aspect? })`, `compileStoryboardPrompt(..., opts?)`, `compileIngredientsVideoPrompt(..., opts?)`. Nhãn dùng `camera.id`, bỏ `C${idx+1}` cứng.
  `referenceLines` = các dòng mô tả vai trò từng ảnh tham chiếu (ảnh nào quy định bố cục, ảnh nào danh tính) do media.ts truyền vào, chèn nguyên văn vào prompt.

## Phân công

### Đợt 1 (song song, file không trùng)
| Worker | Phòng | Model | File được sửa | Đầu ra / tiêu chí |
|---|---|---|---|---|
| `loi-anh` | Phòng Lõi dữ liệu | opus | `types.ts`, `media.ts`, mới `core/identity.ts`, `core/input-key.ts`, `core/view-status.ts`, `core/runner.ts`, `image-io.ts` | Hợp đồng trên; `generateParallelCameraViews` mới (xem dưới); Follow/Relay theo `resolveRoute`; `buildQuickViewSheet` không gọi model; thoại không tự nối NO_TALK |
| `hinh-hoc` | Phòng Hình học | sonnet | `spatial.ts`, mới `core/geometry.ts`, `test/geometry.test.ts`, `canvas/scripts/ai-set-cone.py` (chỉ nếu cùng lỗi tỉ lệ) | Hướng tính đúng theo tỉ lệ 16:9/9:16/1:1; prompt không khẳng định nhìn xuyên tường; nhãn theo `camera.id` |
| `kiem-thu` | Phòng Kiểm thử | sonnet | mới `test/run.mjs`, `test/stubs/*`, `test/mock-ctx.ts`, `test/bench.ts`, `test/*.test.ts` (trừ geometry) | Khung chạy test Node (esbuild bundle + stub DOM/canvas/Image + ctx giả + provider giả có độ trễ/lỗi đếm số lời gọi); **đo "trước"** trên `TEAM/backup-src` 3 lượt (lần đầu / lặp không đổi / sửa 1 góc) |
| `ca-mau` | Phòng Phân tích cảnh | sonnet | chỉ ghi trong `TEAM/ca-mau/` | Trích khung từ video/ảnh ca mẫu, xác minh lỗi tranh/sofa/cửa/đèn/túi kem theo mục 2 đề bài, phân biệt lỗi thật vs vùng khuất; đề xuất ảnh chuẩn khu vực cho ca mẫu (mục 5.1, 5.4) |

`generateParallelCameraViews` mới (loi-anh): nhận `getLatestCameras()` để kiểm tra lúc kết quả về; với mỗi camera: tính inputKey → nếu ảnh hiện có còn tồn tại và key khớp và không `newVariant` → `reused` (không gọi model); nếu đang có Promise cùng key → dùng chung; gọi model xong **áp ops ngay cho góc đó** (hiện sớm) qua `onCameraResult`; nếu camera đã đổi key/bị xóa trong lúc chờ → lưu thành node "bản cũ" vào `previousViewNodeIds`, không thay `view` hiện hành; lỗi → giữ `view.nodeId` cũ, đặt `status:"error"`. Trả `{ updatedCameras, cameraResults, metrics }`. Ảnh tham chiếu sắp theo kế hoạch rõ ràng (bản đồ sạch, nón, ảnh chuẩn khu vực gần hướng nhất, nhân vật), Muse cắt còn 4 → **báo ảnh bị loại và lý do** trong cameraResults/metrics, và `referenceLines` khớp đúng thứ tự ảnh thật gửi đi.

### Đợt 2 (sau đợt 1)
| Worker | Phòng | Model | File | Việc |
|---|---|---|---|---|
| `giao-dien` | Phòng Giao diện | opus | `studio-modal.tsx` | Dùng uid (kéo đổi thứ tự ảnh đi theo camera; nhân bản uid mới); trạng thái từng góc (ok/cũ/thiếu/lỗi/đang chạy) + nút thử lại từng góc; "Tạo biến thể mới"; chặn bấm đúp; hiện kết quả dần; Follow chọn điểm bắt đầu, báo thiếu rõ; toggle im lặng/thoại + ô thoại; nút **Xem nhanh** (không model) tách khỏi **Vẽ storyboard AI**; quản lý ảnh chuẩn khu vực (chọn ảnh có sẵn trên Canvas, chốt, sửa mô tả, so 2 ảnh mâu thuẫn); autoYaw dùng `mapVectorToYaw` với tỉ lệ bản đồ; contentId bản đồ tính 1 lần; kéo chỉ cập nhật lớp nhẹ, thả mới ghi |
| `yeu-cau-ai` | Phòng Lệnh AI | sonnet | `index.tsx` | Nút nhanh + luồng `aiSetRequest` theo API mới; Follow hiện khi chỉ có C1; `followStartCameraId`, `newVariant`, `quickView`, `canonicalRefNodeIds`; ghi `cameraResults`/`metrics` vào `aiSetResult`; dự án/provider khác không dùng nhầm |
| `kiem-thu` | Phòng Kiểm thử | sonnet | `test/*` | Test logic cho bảng ca mục 6 đề bài (phần chạy được không cần UI) + đo "sau" 3 lượt, bảng trước/sau |

### Đợt 3
| `verifier` | Phòng Kiểm định | opus | chỉ đọc → `ket-qua-verifier.md` | Rà diff `backup-src` ↔ `src`, đối chiếu từng ca mục 6, lỗi logic/race |
| `tai-lieu` | Phòng Tài liệu | sonnet | `canvas/CLAUDE.md` (mục 8.x ai-set), `canvas/app/web/public/huong-dan-ai.md`, `canvas/app/web/src/constant/ai-canvas-guide.ts`, `canvas/app/canvas-agent/agent-instructions.md` (chỉ đoạn ai-set) | Cập nhật schema aiSetRequest/aiSetResult và hướng dẫn UI mới |

Lead: build + typecheck + chạy test + thử plugin trong canvas nếu được; tổng hợp báo cáo.

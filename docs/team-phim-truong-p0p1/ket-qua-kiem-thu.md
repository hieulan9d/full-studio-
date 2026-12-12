# Kết quả kiểm thử — đợt 1 (kiem-thu)

## Cách chạy (từ `canvas/app/plugins/canvas/ai-set/`)
- `node test/run.mjs` — chạy mọi `test/*.test.ts` trên `src/` (có thể lọc: `node test/run.mjs smoke`). Exit code ≠ 0 nếu có file lỗi.
- `node test/run.mjs --src <thư mục src>` — chọn mã nguồn (vd `../../../../../docs/team-phim-truong-p0p1/backup-src`). Lưu ý `geometry.test.ts` của hinh-hoc import thẳng `../src` nên không theo `--src`.
- `node test/run.mjs bench --src <src> [--api legacy|new]` — chạy `test/bench.ts`; legacy ghi `do-truoc.{md,json}`, new ghi `do-sau.{md,json}` ở thư mục team.
- Cơ chế: esbuild bundle (node, esm), alias `@src/x` → thư mục `--src`, `test/stubs/dom.ts` nạp trước mọi thứ (Image, canvas giả, FileReader, chặn `fetch`, `indexedDB` ném lỗi rõ).
- File: `run.mjs`, `harness.ts` (test/assert/run, không phụ thuộc thư viện), `mock-ctx.ts`, `stubs/dom.ts`, `bench.ts`, `smoke.test.ts`.

## Mock
- `createMockCtx({delayMs, failWhen, outSize})`: kho node + kết nối; `applyOps` xử lý add_node/update_node/connect_nodes/delete_nodes, run_generation chỉ ghi lại; `getNode/getNodes/getDownstream/getUpstream/getConnections/updateMetadata/emit/on`; `ai.generateImage` giả (trễ cấu hình theo prompt, lỗi theo prompt, đếm lời gọi `calls[]` có startMs/endMs/số ảnh tham chiếu, `maxInFlight`); `opLog` có mốc thời gian; `firstImageAt(sinceOpIdx)`.
- Nhận diện góc trong prompt: bench đặt `action` = `ACT-Cn-vK` (chỉ nằm trong prompt của chính góc đó).

## Kết quả đo TRƯỚC (`do-truoc.md/json`, provider giả trễ cố định 300 ms, bản đồ 16:9, 4 camera)
| Lượt | Ảnh đầu (ms) | Tổng (ms) | Lời gọi ảnh | Dùng lại | Tối thiểu cần |
|---|---|---|---|---|---|
| a lần đầu | ~350 | ~350 | 4 | 0 | 4 |
| b lặp không đổi | ~360 | ~360 | 4 | 0 | 0 |
| c chỉ sửa C2 rồi "sinh tất cả" | ~357 | ~357 | 4 (mỗi góc 1) | 0 | 1 |
| d bấm đúp khi đang sinh | — | ~356 | 8, 8 node ảnh trùng | 0 | 4 |
| e kéo C1 khi đang sinh | — | — | — | — | — |
| f C2 chậm 900ms, C3 lỗi | ~950 | ~950 | 4 | — | — |
- (e) chỉnh sửa kéo bị ghi đè (yaw 200 → 45 sau khi lô kết thúc).
- (f) ảnh thành công không hiện sớm: ảnh đầu = tổng (applyOps chỉ chạy sau khi mọi góc xong). 3/4 ảnh vẫn được giữ khi 1 góc lỗi (đúng với yêu cầu "vẫn còn khi lô kết thúc").
- Không công bố % tăng tốc. Chất lượng hình ảnh chưa được xác nhận (không có model thật).

## Adapter cho đợt 2
`bench.ts` có 2 hàm tách riêng: `adapterLegacy` và `adapterNew` (dùng `newVariant`, `getLatestCameras` đọc `ctx.node.metadata.cameras`, `onCameraResult`, đọc `cameraResults[].status === "reused"/"error"`). Đợt 2 chỉ sửa `adapterNew` cho khớp chữ ký thật, rồi chạy `node test/run.mjs bench --api new` → `do-sau.*`. Ca "xem nhanh", "đổi thoại" cần thêm kịch bản riêng (API cũ không có) — thêm vào cuối `bench.ts` hoặc `*.test.ts`.

## Ca mục 6 — kiểm được bằng logic Node hay phải trên UI
| Ca | Node (mock) | Ghi chú |
|---|---|---|
| Chỉ có C1 → Follow dùng được | Có (`resolveRoute` với 1 camera); phần "hiện ở bảng điều khiển/nút nhanh" cần UI | |
| C1 lỗi, C2 ok → không Follow từ C2 | Có (resolveRoute + cameraViewStatus) | |
| C1, C3 có ảnh, thiếu C2 → không nối qua C2; dời node không đổi thứ tự | Có (đổi position node trong mock, so route) | |
| Kéo khi đang sinh, kết quả muộn không ghi đè | Có (lượt e; đợt 2 kiểm `previousViewNodeIds`); thao tác kéo thật chỉ trên UI | |
| Bấm 2 lần = 1 yêu cầu thực | Có ở mức API/runner (lượt d); chặn nút UI cần UI | |
| Mở lại dự án, không đổi → không gọi lại; mất tệp → báo thiếu | Có (giữ metadata, xóa node mock) | |
| Đổi thoại không sinh nền; đổi 1 camera không sinh góc khác | Có (đếm lời gọi, lượt c; đổi thoại cần inputKey) | |
| 1 góc chậm, 1 góc lỗi → góc ok hiện sớm | Có (lượt f, `firstImageAt`) | |
| Xem nhanh/sắp xếp lại → không gọi model | Có (`buildQuickViewSheet`, đếm `calls`); nút UI thì không | |
| So sánh cảnh 5→6→7 nhất quán tranh/sofa/đèn/cửa | Chỉ kiểm được phần prompt/ảnh chuẩn được chèn đúng (logic); độ nhất quán hình ảnh cần model thật + người xem | ca-mau |
| Đổi provider / đổi dự án không dùng nhầm | Một phần: model/size/refs Muse cắt 4 theo provider (mock đọc `options`); trạng thái dự án khác chỉ trên UI/host | |
Chỉ UI: chặn bấm đúp bằng nút, hiển thị trạng thái từng góc, kéo/thả camera, chọn điểm bắt đầu, quản lý ảnh chuẩn, aiSetRequest từ agent qua host.

## Giới hạn của mock
- Canvas/Image giả: không có pixel; `renderSingleCameraConeDataUrl`/chuẩn hóa ảnh chạy no-op nên thời gian chuẩn bị (prep) thực tế trong trình duyệt bị đánh giá thấp (~vài chục ms trong mock chỉ do ghép prompt). Giải mã ảnh thật, IndexedDB, cache ảnh chưa được đo.
- Host thật: `applyAgentOps` có thể chuẩn hóa/giới hạn thêm; mock chỉ tái hiện add/update/connect/delete. Không mô phỏng React/render, độ trễ mạng, rate-limit Flow/Muse.
- Thời gian là đồng hồ thật ±~10 ms. Chưa có provider thật nên không có số về chất lượng.

---

# Đợt 2 — nghiệm thu mục 6 (kiem-thu)

Provider GIẢ (độ trễ cố định, đếm lời gọi), không mạng/model thật; mã `src/` bản mới (không import `studio-modal.tsx`, `index.tsx`). Chạy: `node test/run.mjs` → **3 file, 0 file lỗi** (nghiem-thu 20 pass, smoke 3 pass, geometry PASS). Đo: `node test/run.mjs bench --src src --api new` → `do-sau.md|json`. Không có lỗi mã thật nào phát hiện.

## Từng ca (file `test/nghiem-thu.test.ts`)
| Ca mục 6 | Kết quả | Kiểm bằng |
|---|---|---|
| Chỉ có C1 → Follow dùng được | PASS | `resolveRoute(follow).ok`, `spawnFollowOneTakeVideo` nối đúng 1 kết nối từ node C1 |
| C1 lỗi + C2 ok → Follow không dùng C2 | PASS | throw nêu "C1", không nhắc C2, 0 kết nối, 0 video |
| Thử lại riêng C1 | PASS | `targetUids:[C1]` → đúng 1 lời gọi, C2 giữ ảnh, `view.status` ok |
| C1+C3 có ảnh, thiếu C2 | PASS | route relay `missingLabels = C2`; `spawnParallelRelayVideos` throw nêu C2; 0 kết nối C1→C3 |
| Dời node trên canvas không đổi thứ tự | PASS | đổi `position` node a/c; thứ tự tuyến và kết nối (a,b / b,c) giữ nguyên |
| Kéo camera khi đang sinh | PASS | yaw kéo (200) không bị ghi đè; ảnh muộn vào `previousViewNodeIds` (1), `view` không gắn ảnh muộn, kết quả `stale`; 3 góc khác bình thường |
| Bấm 2 lần cùng đầu vào khi đang sinh | PASS | 4 lời gọi (trước: 8), 4 node ảnh (trước: 8), `deduped` = 4 |
| Sinh lại không đổi | PASS | 0 lời gọi, `reused` = 4 |
| Ảnh mất node/content | PASS | `cameraViewStatus` = missing, route báo C2; sinh lại chỉ 2 góc thiếu (2 lời gọi, 2 reused) |
| Đổi thoại không sinh nền | PASS | `cameraInputKey` không đổi, 0 lời gọi |
| Đổi 1 camera → chỉ góc đó | PASS | 1 lời gọi, đúng góc C3, 3 reused |
| 1 góc chậm + 1 góc lỗi | PASS | `onCameraResult` C1 < 300 ms khi tổng ≈ 700 ms; ảnh ok còn khi xong (3 node), C3 `error` không node |
| Lỗi giữ ảnh tốt cũ | PASS | newVariant lỗi → `view.nodeId` cũ giữ, `status:"error"`, node cũ còn content |
| buildQuickViewSheet | PASS | 0 lời gọi AI, báo thiếu C2,C3,C4, node `isAiSetQuickView` |
| Thoại / im lặng (prompt follow) | PASS | thoại: có lời, không có `NO_TALK_SUFFIX`; im lặng hoặc không thoại: có `NO_TALK_SUFFIX` |
| Muse >4 ảnh | PASS | `planReferences` loại mục ưu tiên thấp, báo lý do, `lines` đánh số 1..4 khớp ảnh gửi; end-to-end Muse (bản đồ+nón+ảnh chuẩn+nhân vật) = 4 ảnh, số "Reference Image N" lớn nhất = số ảnh gửi. Lưu ý: hiện tối đa 4 mục nên nhánh "loại" chỉ chạy được qua `planReferences` trực tiếp |
| Đổi provider | PASS | khóa khác → sinh lại đủ, `reused` = 0 |
| Hai dự án/ctx chạy cùng lúc | PASS | không gộp Promise (deduped 0), mỗi ctx 2 lời gọi, node ảnh vào đúng ctx, id không lẫn |
| Cache bản đồ | PASS | `getMapAssets` tách theo contentId (16:9 vs 9:16), đổi bản đồ → đổi khóa ảnh |

Không test được bằng Node (chỉ UI): chặn nút bấm đúp, hiển thị trạng thái từng góc, kéo/thả camera, chọn điểm bắt đầu, quản lý ảnh chuẩn, aiSetRequest qua host, độ nhất quán hình ảnh cảnh 5→6→7 (cần model thật).

## Bảng TRƯỚC / SAU (provider giả 300 ms, 4 camera, 16:9; đồng hồ Node ±10 ms)
| Lượt | Trước: ảnh đầu / tổng (ms) | Trước: lời gọi, dùng lại | Sau: ảnh đầu / tổng (ms) | Sau: lời gọi, dùng lại | Tối thiểu |
|---|---|---|---|---|---|
| a lần đầu | 348 / 348 | 4, 0 | 345 / 348 | 4, 0 | 4 |
| b lặp không đổi | 359 / 359 | 4, 0 | — / 0 | 0, 4 | 0 |
| c sửa 1 góc (C2) | 357 / 357 | 4, 0 | 325 / 326 | 1, 3 | 1 |
| d bấm đúp khi đang sinh | — / 356 | 8 (8 node ảnh) | — / 328 | 4 (4 node ảnh) | 4 |
| e kéo C1 khi đang sinh | yaw bị ghi đè 200→45 | — | yaw giữ 200; ảnh muộn vào bản cũ | — | — |
| f C2 chậm 900 ms, C3 lỗi | 952 / 952 | 4 (ảnh đầu = tổng) | 326 / 919 | 4 (3 ảnh giữ lại, C3 error) | — |
| g đổi thoại | (không đo) | — | — / 1 | 0, 4 | 0 |
| h xem nhanh | (không có) | — | 31 ms | 0 | 0 |

Số liệu số lời gọi và thời điểm ảnh đầu là kết quả đo trên provider giả; không công bố % tăng tốc; chất lượng ảnh và thời gian thật (mạng, vẽ canvas thật, giải mã bản đồ) chưa đo.

## Lỗi mã phát hiện
Không có (không ca nào FAIL). Hạn chế đã thấy khi đọc mã (không phải lỗi, ghi để verifier lưu ý): (1) ảnh chuẩn khu vực chỉ chọn theo tên camera chứa `zone`; (2) `getLatestCameras` chỉ bắt thay đổi camera, không bắt đổi bản đồ/nhân vật giữa chừng; (3) nhánh "loại ảnh Muse" chưa chạy thực tế vì tối đa 4 mục.

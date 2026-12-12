# Kết quả hinh-hoc (Phòng Hình học)

## Đã làm
- Mới `ai-set/src/core/geometry.ts`: `vectorToYaw(dx,dy)` (pixel), `mapVectorToYaw(a,b,aspect)`, `mapDistance(a,b,aspect)` (đơn vị chiều cao bản đồ), `mapBearingDelta(from{x,y,yaw},to,aspect)`, `safeAspect`, `DEFAULT_MAP_ASPECT=16/9`. (0,0)->(1,1) 16:9 = 119°, 9:16 = 151°, 1:1 = 135°.
- `spatial.ts`: `vectorToYaw` giờ gọi geometry (giữ export cũ), re-export `mapVectorToYaw`, thêm type `SpatialOpts = { aspect?: number }`. Aspect mặc định 16:9 nếu không truyền.
- Chữ ký (tham số cũ giữ nguyên, thêm cuối): `compileSpatialAxisLockRules(preset, cameras, opts?: SpatialOpts)`; `compileCameraViewPrompt(..., hasCharacterRef, opts?: SpatialOpts & { referenceLines?: string[] })`; `compileStoryboardPrompt(preset, cameras, hasCharacterRef, opts?: SpatialOpts & { referenceLines? })`; `compileRelaySegmentPrompts(preset, cameras, seconds, opts?: SpatialOpts)`; `compileIngredientsVideoPrompt(preset, cameras, hasCharacter, _opts?)` (chưa dùng aspect, chỉ đổi nhãn).
- Nhãn dùng `camera.id` ở mọi prompt + nhãn vẽ trên `renderRouteOverviewDataUrl`; bỏ `C${idx+1}` cứng (trừ `createDefaultCameras`/`sanitizeRequestCameras` là nơi sinh id gốc, giữ nguyên).
- `referenceLines`: nếu truyền, thay đoạn "REFERENCE IMAGE MAPPING" cứng và các câu "Reference Image 1/2/3" bằng cách gọi theo vai trò (map/cone/character reference); không truyền thì giữ mô tả cũ. Storyboard cũng nhận.
- Prompt camera: láng giềng chỉ còn "map-direction hint only (not proof of visibility ... only if an open doorway/opening on the clean map connects it, never through solid walls)". "mặt bằng" -> "chiều cao bản đồ" cho khoảng cách chặng. Ngưỡng `dist` relay giờ theo đơn vị chiều cao bản đồ (nhất quán với pixel).
- Nón/mũi tên pixel (`renderSingleCameraConeDataUrl`, `renderRouteOverviewDataUrl`): đã đúng, vẽ trong không gian pixel với `yawToCanvasRad`, cùng phép đổi với yaw UI (pixel). Không cần sửa. Lưu ý nhỏ: clamp tối thiểu 320x180 có thể méo với bản đồ cực dài, bỏ qua.
- `canvas/scripts/ai-set-cone.py`: CÓ cùng lỗi ở `compile_relay_segments` (`vec_to_yaw(dx,dy)` trên tọa độ chuẩn hóa) -> đã nhân `dx*aspect`, thêm tham số `aspect` (mặc định 16/9), main truyền `orig_size[0]/orig_size[1]`. `py_compile` ok.
- `test/geometry.test.ts`: 13 ca PASS (16:9, 9:16, 1:1, ngược hướng, dọc/ngang thuần, pixel vs chuẩn hóa, camera.id, referenceLines, không xuyên tường).
- `tsc --noEmit -p .`: sạch (không lỗi ở cả spatial.ts/geometry.ts và các file khác tại thời điểm chạy).

## Việc cho đợt 2 (không sửa trong đợt này)
studio-modal.tsx:
- dòng 236: `const autoYaw = prevCam ? vectorToYaw(nx - prevCam.x, ny - prevCam.y) : 45;` -> `mapVectorToYaw(prevCam, { x: nx, y: ny }, mapAspect)` (import `mapVectorToYaw` từ `./core/geometry` hoặc `./spatial`; `mapAspect` đã có ở dòng ~1336). Dòng 202 dùng pixel (`e.clientX - camPxX`) nên ĐÚNG, giữ nguyên.
- dòng 119, 121, 163, 165, 263, 264 (+ index.tsx 260, 261, 376; media.ts 428, 544, 641, 838): truyền `{ aspect: mapAspect }` (W/H bản đồ) vào các hàm compile; media.ts 428/544 truyền thêm `referenceLines` khớp ảnh thật gửi đi.
- Nhãn `C${...}` cứng ở studio-modal 158, 237, 502, 663, 674, 1285 là việc của loi-anh/giao-dien (id = nhãn relabel).

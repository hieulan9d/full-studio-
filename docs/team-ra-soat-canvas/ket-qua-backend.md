# Kết quả Phần 3 — Backend & desktop (worker backend)

Kiểm tra: `npx tsc --noEmit -p tsconfig.json` (canvas-agent) = exit 0, không lỗi. `npm.cmd test` = 130 test, 128 pass, 0 fail, 2 skip (writeConfigFile quyền 0700/0600 trên Windows). `node --check canvas/desktop/video-stitch.js` = OK.
Không chạy build, không sửa file.

Bối cảnh bảo mật đã xác nhận: máy chủ `app.listen(port, "127.0.0.1")` (http.ts:456) nên chỉ nghe loopback. Mọi route sau dòng 125 đều qua middleware token (http.ts:125-128; token là query `?token=` hoặc header `x-canvas-agent-token`). CORS (http.ts:543-557) chỉ cho Origin nằm trong `config.origins`; Origin lạ không kèm token đúng bị 403. Request không có Origin (ví dụ thẻ `<video>` GET no-cors) được cho qua nhưng vẫn phải có token. Vì vậy một trang web bất kỳ KHÔNG gọi được `/agent/local-video` hay `/api/stitch-videos` nếu không có token. Rủi ro còn lại là phạm vi quyền của người giữ token (bên dưới).

## Lỗi / rủi ro

### 1. CAO — `video-stitch.js` không có trong danh sách `files` của electron-builder: bản đóng gói sẽ crash lúc khởi động
- `canvas/desktop/package.json:18-28` (mảng `build.files`) liệt kê main.js, preload.js, flow-driver.js, ..., output-dir.js nhưng KHÔNG có `video-stitch.js`. `canvas/desktop/main.js:14` có `require("./video-stitch")` ở mức module.
- Kịch bản: build `electron-builder` rồi mở app → `Cannot find module './video-stitch'` ngay khi nạp main.js, app không lên. Đồng thời `tools.ts:44-50` ở canvas-agent cũng không tìm thấy module (ứng viên `app.asar/desktop/video-stitch.js` sẽ không tồn tại).
- Sửa: thêm `"video-stitch.js"` vào `build.files`. Có thể bọc `require` trong try/catch để thiếu module không làm sập cả app.
- Chắc chắn (đã đọc cả hai file). Bản chạy dev không bị.

### 2. CAO — `outputPath` tùy ý: xóa và ghi đè file bất kỳ, không kiểm đuôi
- `canvas/desktop/video-stitch.js:317-325, 371-378`; nhận từ `session.ts:490-497` (HTTP), `session.ts:553-560` (MCP) và IPC `main.js:17-20`.
- Không kiểm đuôi `.mp4`, không giới hạn thư mục. Nếu file đích đã tồn tại thì `fs.unlinkSync(explicitOutputPath)` xóa nó TRƯỚC khi `renameSync`. Nếu `outputPath` trùng một trong `inputPaths` thì clip nguồn bị xóa và thay bằng bản ghép. Nếu rename lỗi sau khi đã unlink (file bị khóa, khác ổ) thì file gốc mất hẳn.
- Kịch bản: AI agent (Codex/Claude qua MCP) hoặc renderer truyền `outputPath: "E:\\du-lieu\\quan-trong.docx"` → file bị xóa và thay bằng mp4. Người dùng chỉ cần một agent bị prompt-injection là mất file.
- Sửa: ép đuôi `.mp4`, chỉ cho ghi trong `outputDir()` (hoặc thư mục của dự án), từ chối khi trùng input, và dùng `fs.renameSync` ghi đè trực tiếp (Windows) thay vì unlink trước, hoặc ghi sang tên khác khi trùng.
- Chắc chắn.

### 3. TRUNG BÌNH — IPC `desktop:stitch-videos` không kiểm payload, đọc nguyên file vào RAM của tiến trình main
- `canvas/desktop/main.js:17-20`: `videoStitch.stitchOneTakeVideos(payload)` rồi `fs.readFileSync(res.diskPath)` trả `data` Buffer qua IPC.
- Không kiểm kiểu payload (đối tượng, mảng, độ dài, đuôi, số lượng clip, `width/height` tối đa). `readFileSync` đồng bộ trong main process làm đơ UI Electron; file mp4 hàng trăm MB bị nhân bản vài lần (Buffer + bản sao structured clone sang renderer + `saveProjectMedia` ghi lại). Renderer cũng tự quyết `inputPaths` và `outputPath` (xem lỗi 2).
- Sửa: kiểm payload ở main (chỉ nhận mảng chuỗi tuyệt đối đuôi mp4/webm, tối đa N clip, giới hạn width/height), trả về `diskPath` và để renderer lấy qua `/agent/local-video` thay vì gửi `data`; hoặc dùng `fs.promises.readFile`.
- Chắc chắn (cách đọc), mức ảnh hưởng thực tế phụ thuộc kích thước file.

### 4. TRUNG BÌNH — `/agent/local-video` đọc mọi file `.mp4/.webm` trên máy theo đường dẫn tuyệt đối
- `canvas/app/canvas-agent/src/server/http.ts:172-189`. Chỉ kiểm `path.isAbsolute` và regex đuôi; không giới hạn thư mục, không `realpath` (symlink/junction trỏ ra ngoài vẫn đọc được), không chống `..` (đường dẫn tuyệt đối có `..` vẫn qua, vì `res.sendFile` chỉ chặn `..` khi có tùy chọn `root`).
- Giảm nhẹ: có token và chỉ nghe 127.0.0.1; `/agent/local-image` (http.ts:164) cũng thiết kế y hệt nên đây là cùng mô hình tin cậy. Đuôi giả như `a.txt.mp4` thì vẫn là file có tên đó, không đọc được file ngoài đuôi. Kẻ muốn đọc phải có token.
- Kịch bản còn lại: agent AI bị prompt-injection đọc video riêng tư của người dùng qua URL đã có token (ví dụ đưa URL ra ngoài). Nên giới hạn theo thư mục `outputDir()` (E:\XUAT-VIDEO\AI mặc định) và các thư mục dự án.
- Sửa: `fs.realpath` rồi kiểm nằm trong danh sách thư mục cho phép.
- Chắc chắn về cách đọc; mức nguy hiểm "có thể" (cần token).

### 5. TRUNG BÌNH — Token nằm trong URL được lưu vào metadata node
- `canvas/app/canvas-agent/src/canvas/session.ts:572-583`: `metadata.content = ".../agent/local-video?path=...&token=<token>"`. Node video được lưu cùng dự án (và có thể xuất/chia sẻ file dự án), nên token kết nối rò vào file dự án.
- Ngoài ra `loadConfig(false).url` đọc từ file cấu hình, có thể lệch với port thực tế nếu chạy bằng biến `PORT` khác (session.ts:571).
- Sửa: lưu `diskPath` và để web tự dựng URL, hoặc dùng URL không token qua một endpoint kèm header. Cần đối chiếu cách các node ảnh/video khác của dự án đang làm để thống nhất (tôi chưa đọc phần web).
- Chắc chắn về việc token được ghi vào metadata; mức ảnh hưởng tùy cách chia sẻ dự án.

### 6. TRUNG BÌNH — Hết thời gian 180 s cứng và đọc/ghi đồng bộ khối event loop của canvas-agent
- `video-stitch.js:360` (timeout `runProcess(..., 180000)`), `:380` (`fs.readFileSync(tempOutPath)`), `:36` (`spawnSync where.exe`, tối đa 4 s).
- Ghép nhiều chặng 4K bằng libx264 crf 18 có thể vượt 3 phút, lúc đó file ghép dở bị bỏ; kết quả là lỗi chung chung "Quá thời gian chờ" kèm mất công. `readFileSync` cả video trong tiến trình canvas-agent chặn mọi request/SSE khác trong thời gian đọc. Đường dẫn không có `outputPath` còn đọc cả file rồi `saveProjectMedia` ghi lại (nhân đôi I/O).
- Sửa: timeout theo tổng thời lượng (ví dụ `max(180s, tổng_giây * 3)`), dùng `fs.copyFileSync`/`rename` thay vì đọc cả file; hoặc cho `saveProjectMedia` nhận đường dẫn.
- Chắc chắn.

### 7. TRUNG BÌNH — Lệch audio/video khi độ dài thực của luồng khác độ dài dùng để cắt
- `video-stitch.js:276-302, 194-224`. Audio được `atrim=0:effectiveDur` (cưỡng bức đúng bằng độ dài video theo probe) còn video chỉ `trim=start` không có `end`. Nếu video thực tế dài/ngắn hơn probe (VFR, `duration` từ container lấy ở dòng 209-214 khi luồng video không có `duration`; hoặc khi không có ffprobe và fallback dùng `Duration:` của container, thường dài hơn video) thì `concat` ghép các đoạn có audio/video lệch nhau và lệch tích lũy sang chặng sau.
- Sửa: thêm `trim=end`/`atrim` cùng độ dài cho cả hai luồng, hoặc `-shortest` mỗi đoạn; ưu tiên lấy `nb_frames/fps` hoặc duration của luồng video.
- Có thể (cần clip thực để tái hiện), cách đọc code chắc chắn.

### 8. NHỎ — Trim frame trùng cố định 0.042 s không theo fps
- `video-stitch.js:261-265`. 0.042 s đúng 1 frame ở 24 fps; ở fps đầu ra khác (30/60) cắt ~1.26/2.5 frame. Mặc định fps luôn 24 (dòng 261) dù clip nguồn 30 fps nên người dùng mất khung nhịp. Sửa: mặc định `trim = 1/targetFps` và lấy fps từ clip đầu.
- Chắc chắn.

### 9. NHỎ — `width/height` không có trần, bỏ qua xoay (rotate metadata)
- `video-stitch.js:124-128, 258-259`: `makeEven` chỉ chặn `<16`, nên `width=100000` làm ffmpeg ngốn RAM. Kích thước mặc định lấy `probes[0]` theo `width/height` thô của luồng, không tính tag xoay của video quay bằng điện thoại, dẫn đến khung dọc/ngang đảo. Sửa: trần ví dụ 7680 và đọc `side_data`/`tags.rotate`.
- Có thể.

### 10. NHỎ — Lỗi ffprobe làm hỏng cả thao tác thay vì rơi về ffmpeg
- `video-stitch.js:195-223`: `runProcess` reject khi ffprobe không spawn được (`error` event) nên không đến nhánh fallback dòng 225; chỉ khi ffprobe chạy nhưng thoát khác 0 mới fallback. Sửa: bọc `try/catch` quanh lệnh ffprobe.
- Chắc chắn.

### 11. NHỎ — Kết quả ghép bị mất nếu bước gắn node thất bại
- `session.ts:597`: nếu `requestCanvasTool("canvas_apply_ops")` lỗi (mất kết nối Canvas, projectId đổi), hàm ném lỗi và agent không biết file đã được tạo ở `result.diskPath`; lần gọi lại ghép lại từ đầu. Sửa: bắt lỗi, vẫn trả `{...result, nodeError}`.
- Chắc chắn.

### 12. NHỎ — `stitchVideosFromHttp` bỏ qua `assertTargetProject` và không kiểm tối thiểu 2 clip ở tầng này
- `session.ts:483-506`: khác `callTool` (session.ts:451) không khóa theo `projectId`, nên ghép được `videoNodeIds` của canvas đang mở dù `projectId` truyền vào khác. Lỗi "ít nhất 2 video" chỉ đến từ video-stitch.js (có thông báo hợp lệ, nên chỉ là bất nhất). `title` được chấp nhận ở `nodeTitle` nhưng không có `createNode` (HTTP không tạo node).
- Có thể (mức độ thấp).

### 13. NHỎ — POST `/agent/local-video` đọc cả file vào RAM; GET không xử lý lỗi `sendFile`
- `http.ts:185`: `send(await readFile(filePath))` file lớn bị nạp hết vào bộ nhớ trong khi GET dùng `sendFile` hỗ trợ Range. `http.ts:178`: `res.sendFile(filePath)` không có callback; khi file bị xóa/khóa giữa `stat` và gửi, lỗi chảy vào handler lỗi chung sau khi header đã gửi.
- Sửa: dùng `sendFile` cho cả hai hoặc `createReadStream`, thêm callback. Chắc chắn.

## Những điểm đã kiểm và ổn
- Chèn lệnh: `spawn(command, argsArray)` không dùng shell (video-stitch.js:132), đường dẫn clip chỉ đi vào mảng `-i`, filtergraph chỉ chứa số học (`targetW/H/fps/formatSec`); đường dẫn có dấu cách và tiếng Việt an toàn. `nodeTitle` đi qua `safeSlug` trong `output-dir.js`. Không phát hiện chèn lệnh.
- Dọn file tạm: khối `finally` (video-stitch.js:409-413) xóa `tempOutPath` kể cả khi ffmpeg lỗi/timeout; khi kill giữa chừng, nếu Windows còn khóa file thì unlink bị nuốt lỗi và có thể để lại `onetake_stitch_*.mp4` mồ côi trong thư mục tạm hoặc thư mục đích (rất hiếm).
- Clip không có audio được chèn `anullsrc`; clip có audio dùng `apad+atrim`; khác độ phân giải dùng scale+pad, khác fps dùng `fps=`; mã thoát ffmpeg ≠ 0 trả lỗi kèm 600 ký tự stderr.
- `schemas.ts`/`toolNames`/`toolDescriptions` khớp nhau (tsc sạch). Đường dẫn nạp module `loadVideoStitchModule` đúng cho chế độ dev (`../../../../desktop`) và `dist` (`../../../desktop`); tuy nhiên bản đóng gói phụ thuộc lỗi 1.
- `plugin-loader.ts` chỉ thêm `"ai-set"` vào tập plugin mặc định: không có vấn đề.
- `preload.js`: chỉ thêm `stitchVideos` chuyển tiếp IPC, nhất quán với các hàm cùng loại.

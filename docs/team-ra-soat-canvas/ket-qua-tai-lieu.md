# Kết quả Phần 4 — Tài liệu & tsc toàn web (worker tai-lieu)

## Kiểm tra kiểu: `npx tsc --noEmit` trong `canvas/app/web`
Exit 2, đúng 1 lỗi:
`src/components/layout/model-script-editor.tsx(58,17): TS2353 'content' không có trong kiểu styles của ModalProps (antd)`.
File này KHÔNG nằm trong diff chưa commit (git status không liệt kê) nên là lỗi có sẵn từ trước, không do đợt thay đổi này. Mức: NHỎ (độ chắc: chắc). Không có lỗi kiểu nào từ các file đã sửa.

## Đã đối chiếu và KHỚP với code
- Tool MCP `canvas_stitch_videos`: có ở `canvas-agent/src/canvas/schemas.ts:39,134` (tham số `videoNodeIds`, `inputPaths`, `title`, `outputPath`...); route `POST /api/stitch-videos` ở `server/http.ts:189`; loader `video-stitch.js` ở `tools.ts:45-53`.
- CLI `video-stitch.js`: cờ thật `--out/-o`, `--trim`, `--width`, `--height`, `--fps`, `--project-id`... (`desktop/video-stitch.js:416-437`); tài liệu dùng `--out out.mp4 seg1 seg2...` đúng.
- CLI `ai-set-cone.py`: `--map`, `--out-dir`, `--preset (interior|military|exterior)`, `--cameras-json` (chuỗi JSON hoặc đường dẫn file) đúng (`scripts/ai-set-cone.py:594-609`). Còn cờ `--max-width` (mặc định 680) KHÔNG được tài liệu nhắc (xem N1).
- `aiSetRequest` các trường (`id, preset, mapPrompt, useUpstreamMap, useUpstreamCharacter, withCharacter, cameras, generateViews, generateStoryboard, createRelayVideos, seconds`) khớp `ai-set/src/types.ts:35-51`; `aiSetResult` có (`types.ts:53`). Camera `{id?, name?, x,y,yaw,fov?,pitch?,action?}` khớp `types.ts:24-33`.
- `directorRequest` các trường `aspectRatio, useUpstreamBackground, emitCaptures, recordMotion` có ở `director-desk/src/studio/editor/io/session.ts:279-282`.
- Kích thước node: ai-set `360x310` (`ai-set/src/index.tsx:700`), plugin `ai-set` có trong tập bật sẵn (`web/src/lib/canvas/plugin-loader.ts:8`) và `public/plugins/index.json`.
- Model `flow::flow-nano-banana-3`, `flow::flow-omni-1.2-flash` tồn tại (`ai-set/src/media.ts:258-271`, `use-config-store.ts:173`). `seconds` mặc định "6" khớp (`ai-set/src/index.tsx:53`).
- Cổng 17371 (`canvas-agent/src/config.ts:6`), 23210 (`canvas-proxy/index.js`), 3100 (đã có từ trước). Nút UI "Sinh TẤT CẢ", "Xem trước Storyboard", "Chuỗi One-Take Flow", "Ghép One-Take (.mp4)", "Đưa góc này sang Bàn 3D" đều có thật trong `ai-set/src`.
- Quy ước yaw (0°=Bắc/-Y, 90°=Đông/+X...) khớp `ai-set/src/spatial.ts:98` và `ai-set-cone.py:59-60`.
- `index.html`: chỉ đổi `<meta description>` và `<title>` từ tiếng Trung sang tiếng Việt/"Infinite Canvas"; HTML vẫn hợp lệ, không hỏng. `lang="vi-VN"` đã có sẵn. (NHỎ/thông tin: tiêu đề tab giờ tiếng Anh, `src/i18n/locales/zh-CN.ts` vẫn còn chữ "无限画布" nhưng chỉ là locale.)

## Điểm lệch / vấn đề

### T1 — CAO: `canvas/CLAUDE.md` XÓA mất dòng lệnh Gemini batch
`canvas/CLAUDE.md:~157-158`: diff xóa `node desktop/ai-batch.js jobs.json --source gemini --parallel 3` và thay bằng mục "# 4" (ai-set-cone / video-stitch). Dòng này không liên quan tính năng mới, nhiều khả năng mất do chỉnh sửa nhầm. Dòng 163 vẫn nhắc batch tự chuyển Flow -> Gemini nên tài liệu mất ví dụ cấu hình Gemini. Gợi ý: khôi phục dòng `--source gemini`. Độ chắc: chắc (thấy trong diff).

### T2 — TRUNG BÌNH: tên khung chốt không nhất quán `C1..CN` và `F1..FN`
`huong-dan-ai.md:240` (bảng) nói "bắn song song tất cả khung chốt `C1..CN`", trong khi mọi chỗ khác (`huong-dan-ai.md:373`, `canvas/CLAUDE.md` mục 8.2, `agent-instructions.md`, `ai-canvas-guide.ts`) dùng `F1..FN` cho khung chốt và `C1..CN` cho nón camera. `canvas/CLAUDE.md` bảng nói "góc máy `C1..CN`". Dễ làm AI nhầm ảnh nón với ảnh khung. Gợi ý: thống nhất C = camera/nón, F = khung chốt. Độ chắc: chắc.

### T3 — TRUNG BÌNH: lời hứa hiệu năng không kiểm chứng được / phóng đại
- "`< 40ms`" cho `ai-set-cone.py` (`huong-dan-ai.md:199,252,373`, `canvas/CLAUDE.md:158`, `agent-instructions.md`, `ai-canvas-guide.ts` mục 6), nhưng docstring chính file lại ghi "<15-50ms" (`ai-set-cone.py:2`) và mức này chưa đo; còn tải Python + Pillow khởi động và lưu PNG ra đĩa thường > 100ms. Chỉ tính thời gian xử lý trong script (script có `t0=time.perf_counter()`), không phải thời gian chạy lệnh.
- "`0ms`" cho Canvas 2D (`huong-dan-ai.md:240,252`, `agent-instructions.md`): không thể 0ms, chỉ là cách nói "tức thì".
- "ghép ~1 giây" (`canvas/CLAUDE.md`, `ai-canvas-guide.ts`, `huong-dan-ai.md`) còn code nói "< 1.5s" (`video-stitch.js:1`) và schema tool "< 1.5s" (`schemas.ts:186`); phụ thuộc số chặng, độ phân giải, có re-encode không; cũng phụ thuộc ffmpeg có sẵn.
- "4 Đợt ~2.5 phút", "siêu tốc", "100%" khóa không gian: không có phép đo, không nên hứa cứng. Gợi ý: đổi thành "nhanh", "thường dưới 1 giây với vài chặng (chưa đo kỹ)" hoặc ghi "ước lượng". Độ chắc: chắc là chưa kiểm chứng.

### T4 — TRUNG BÌNH: `relayVideoPrompts` chỉ có trong CLI, không có trong plugin
`canvas/CLAUDE.md` mục 8.2 đợt 3 nói gọi video với `relayVideoPrompts` "hoặc `createRelayVideos: true`", và `huong-dan-ai.md:411` bảo lấy prompt "từ ai-set-cone.py hoặc ai-set:studio". `grep relayVideoPrompts` trong `ai-set/src` không ra gì, tức plugin không xuất trường này (chỉ `ai-set-cone.py:676` xuất). Gợi ý: nói rõ "relayVideoPrompts do CLI trả về; trên Canvas dùng `createRelayVideos: true`". Độ chắc: chắc.

### T5 — NHỎ: `--max-width` không được tài liệu hóa
`ai-set-cone.py:608` có `--max-width` (mặc định 680, ảnh nón bị thu nhỏ xuống 680px bằng NEAREST). Tài liệu không nói, nên ảnh `cone_*.png` ra nhỏ hơn bản đồ gốc; nếu ghép với bản đồ độ phân giải cao có thể lệch kích thước. Gợi ý: thêm `--max-width 0` (giữ nguyên) vào ví dụ. Độ chắc: chắc.

### T6 — NHỎ: ví dụ `--cameras-json` trong PowerShell
`huong-dan-ai.md:199-203` truyền JSON inline với `\"` trong dấu `"..."`. Đúng với PowerShell 5.1 gọi exe ngoài? Dấu `\"` trong chuỗi PowerShell double-quote thực ra là ký tự `\` + chuỗi kết thúc sớm; PowerShell dùng backtick (`` `" ``) hoặc dấu nháy đơn. Ví dụ có khả năng lỗi khi chạy nguyên văn. Gợi ý: dùng nháy đơn bọc ngoài hoặc truyền đường dẫn file JSON. Độ chắc: có thể (chưa chạy thử).

### T7 — NHỎ: ba bản hướng dẫn về `ai-set:studio` metadata
- `agent-instructions.md` và `ai-canvas-guide.ts` không liệt kê `generateStoryboard`, `emitMapNode`, `upstreamMapNodeId`, `createIngredientsVideo` (có trong `types.ts:35-51`); `huong-dan-ai.md` ví dụ cũng không có `generateStoryboard`/`seconds`. Không mâu thuẫn, chỉ không đầy đủ.
- `ai-canvas-guide.ts` liệt kê `seconds?` nhưng `canvas/CLAUDE.md` thì không. Nhỏ.
- `agent-instructions.md` mô tả đợt 2 `referenceNodeIds: [cleanMapId, coneId, charId]`, còn `ai-canvas-guide.ts` viết `references: [cleanMap, coneMap, char]` — tên tham số khác nhau (`references` vs `referenceNodeIds`). `referenceNodeIds` là tên đúng của `canvas_generate_*`. Gợi ý sửa `ai-canvas-guide.ts` thành `referenceNodeIds`. Mức: TRUNG BÌNH (độ chắc: chắc, thấy trong diff `ai-canvas-guide.ts`).

### T8 — NHỎ: bản sao lỗi thời còn nhắc "7 plugin"
Đã sửa 4 bản chính; cần kiểm bản khác (docs/HUONG-DAN-AI.md, `canvas/app/web/public/plugins/index.json`...) nhưng grep `7 plugin` trong *.md/*.ts/*.tsx toàn repo không tìm thêm kết quả đáng kể. Không có lệch. (thông tin)

### T9 — NHỎ: gốc `CLAUDE.md`
Thêm mục "Chế độ team: CHE-DO-TEAM: BAT" ở cuối, sau dòng "Trả lời bằng tiếng Việt." Không liên quan Canvas; là cấu hình cho skill team, chủ ý. Lưu ý: nó bật tự động chia team cho mọi việc lớn trong repo, nên cân nhắc có muốn commit chung với thay đổi canvas hay tách commit. Độ chắc: chắc.

### T10 — NHỎ: ví dụ `connect_nodes` trong `huong-dan-ai.md:~390`
Ví dụ dùng `{ "type": "connect_nodes", "fromNodeId", "toNodeId" }` cùng op `add_node` với `"id": "ai-set-ep01"`; chưa đối chiếu schema ops `canvas_apply_ops` đầy đủ (trường `connect_nodes` ở tool riêng `canvas_connect_nodes` dùng mảng `connections`). Độ chắc: có thể — nên kiểm schema `canvas_apply_ops` nếu muốn chắc.

## Đồng bộ 4 bản
Số plugin (8), kích thước node, tên model, quy trình 4 đợt, cổng, tên tool: nhất quán. Lệch: T2 (C/F), T3 (con số hiệu năng khác nhau 15–50ms vs <40ms, ~1s vs <1.5s), T7 (references vs referenceNodeIds), T1 (mất dòng).

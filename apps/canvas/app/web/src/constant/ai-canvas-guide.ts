import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

export const AI_GUIDE_NODE_TITLE = "📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS";

export const AI_COPY_PROMPT =
    'Đọc thẻ "📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS" đang có trên Canvas (qua MCP infinite-canvas: canvas_get_summary / canvas_get_nodes, hoặc đọc http://127.0.0.1:3100/huong-dan-ai.md) để nắm đủ cách tạo ảnh, video, giọng đọc, dùng 8 plugin (Phim trường AI One-Take, Bàn 3D, 360°, sơ đồ, tài liệu, ghi chú) và xuất file cho dự án này (không cần đọc thư mục full studio).';

export const AI_CANVAS_GUIDE_CONTENT = `# HƯỚNG DẪN AI — CÁCH DÙNG INFINITE CANVAS

Bản đầy đủ (có ví dụ MCP/curl/Python/CLI): http://127.0.0.1:3100/huong-dan-ai.md

## 1. Dịch vụ & cổng cục bộ
- Web Canvas & tài liệu: \`http://127.0.0.1:3100\` (tài liệu: \`/huong-dan-ai.md\`)
- MCP \`infinite-canvas\`: \`http://127.0.0.1:17371\`
- Proxy cục bộ & xuất file: \`http://127.0.0.1:23210\` (endpoint \`/__export\`)
- VoiceStudio TTS: \`http://127.0.0.1:3900\`
- Thư mục xuất CLI mặc định: \`E:\\XUAT-VIDEO\\AI\`

## 2. Tạo ảnh qua MCP (\`canvas_generate_image\`)
- **Google Flow** (khuyên dùng):
  - Model: \`flow::flow-nano-banana-3\` (khuyên dùng), \`flow::flow-nano-banana-2-1\`, \`flow::flow-nano-banana-2-lite\`, \`flow::flow-nano-banana-pro\`.
  - \`size\`: truyền chuỗi tỉ lệ \`"16:9"\`, \`"9:16"\`, \`"1:1"\`.
  - Ảnh trả về ~\`2720x1530\`, có thể có dấu sao watermark góc dưới phải vùng \`(W-340, H-340)-(W-160, H-160)\`.
  - Nếu node treo \`loading\` > 180–240s hoặc \`error\` → gọi \`canvas_delete_nodes\` rồi gửi lại.
  - Xếp ảnh theo lưới dọc 6 hàng để dễ kiểm soát trên Canvas.
- **Muse** (\`muse::muse-image\`):
  - BẮT BUỘC truyền kích thước pixel: \`9:16\` → \`"1152x2016"\`, \`16:9\` → \`"1536x864"\`, \`1:1\` → \`"1024x1024"\`.
  - CẤM truyền chuỗi tỉ lệ (\`"16:9"\`, \`"9:16"\`) vì sẽ bị mờ \`498x280\`. Ảnh Muse không có sao watermark.
- **GPT Image**: \`9router::cx/gpt-image-*\` (chỉ dùng khi 9router cổng \`:20128\` đang bật).

## 3. Tạo video qua MCP (\`canvas_generate_video\`)
- **Google Flow**:
  - Model: \`flow::flow-omni-1.2-flash\` (3–15s), \`flow::flow-omni-1.1-flash\` (3–10s).
  - Tài khoản có số điểm \`≤ Điểm tối thiểu\` sẽ tự bỏ qua tạo video nhưng vẫn dùng tạo ảnh bình thường.
  - Khi Flow báo \`"hoạt động bất thường"\` hoặc hết điểm trên mọi tài khoản Flow → hệ thống tự chuyển dự phòng sang Gemini web.
  - Lỗi UI tạm thời: tự đóng/mở Brave + tạo project mới và thử lại tối đa 2 lần. Gặp CAPTCHA / yêu cầu đăng nhập / vi phạm chính sách → dừng ngay.
- **Gemini web** (\`gemini-web::gemini-web-video\`): hết lượt ngày (mục "Tạo video" bị khoá hoặc báo \`LIMIT\`) thì việc chuyển sang tài khoản kế tiếp, tài khoản đó nghỉ tới giờ đặt lại.
- **Muse** (\`muse::muse-video\`):
  - Thời lượng 1–10s, tối đa \`WINDOW = 5\` luồng song song, giãn cách gửi 2–5s.
  - KHÔNG truyền \`x\`/\`y\` trực tiếp vào \`canvas_generate_video\` — chờ ~3s sau khi tạo node rồi gọi \`canvas_move_nodes\`. Video Muse không có sao watermark.

## 4. Giọng đọc VoiceStudio TTS
- Gọi trực tiếp \`POST http://127.0.0.1:3900/generate\` (multipart form-data): \`text\`, \`language\`, \`engine=omnivoice\`, \`ref_audio\`, \`ref_text\`, \`seed\`.
- Hoặc tạo node Audio trực tiếp trên Canvas qua proxy \`:23210\`.
- Nên kiểm tra lại độ chính xác phát âm/nhịp đọc bằng \`faster-whisper\`.

## 5. Xuất file từ Canvas (\`export:folder\`)
1. Gọi \`canvas_set_viewport\` + \`canvas_select_nodes\` cho các node cần xuất, chờ ~2s.
2. Cập nhật \`metadata.exportRequest\` trên node \`export:folder\` (tạo mới nếu chưa có).
3. Lấy danh sách và tải file từ \`GET http://127.0.0.1:23210/__export\` và \`GET http://127.0.0.1:23210/__export/file/<name>\`.
4. Sau khi đã lưu an toàn ra đĩa, xóa node đã xuất để giữ Canvas nhẹ và gọn.

## 6. CLI batch & tăng tốc không gian tùy chọn
- Script nằm trong \`<canvas>/desktop/\`: \`flow-cli.js\`, \`gemini-driver.js\`, \`ai-batch.js\`, \`video-stitch.js\` (ghép One-Take \`.mp4\` trong ~1s).
- CLI đóng dấu nón camera & biên dịch prompt Phim trường AI (\`< 40ms\`, không cần trình duyệt): \`python apps/canvas/scripts/ai-set-cone.py --map <map.png> --out-dir <dir> --preset <interior|military|exterior> --cameras-json <json_or_file>\`.
- File xuất mặc định lưu tại \`E:\\XUAT-VIDEO\\AI\`.

## 7. Quy tắc an toàn prompt & credit
- Luôn duyệt kịch bản, số lượng ảnh/video và thời lượng với người dùng trước khi chạy hàng loạt.
- Với clip không có lời thoại, thêm vào prompt: \`no speech, mouth closed, no talking, no text overlays, no captions, no logos\`.
- Tránh các từ liên quan đến trẻ em, bạo lực hoặc máu me trên Google Flow để không bị chặn chính sách.

## 8. Hướng dẫn dùng 8 Plugin trên Canvas (\`canvas_apply_ops\` → \`add_node\`)
Cả **8 plugin cục bộ** đều tự động bật sẵn; AI tạo trực tiếp bằng \`add_node\` (hoặc \`create_diagram_node\` trong Trợ lý Kênh AI):
- **\`ai-set:studio\`** (🏠 Phim trường AI — Khóa trục không gian & One-Take song song, \`360x310\`): \`metadata: {}\` hoặc tự động hóa qua \`metadata.aiSetRequest\` (\`{ id, provider?: "flow"|"muse", preset: "interior"|"military"|"exterior", mapPrompt?, useUpstreamMap?, useUpstreamCharacter?, withCharacter?, cameras: [{ uid?, id?, name, x, y, yaw, fov?, pitch?, action?, dialogue?, sceneState? }], generateViews?, generateStoryboard?, createFollowVideo?, followSeconds?, createRelayVideos?, seconds?, followStartCameraId?, followSilent?, newVariant?, quickView?, canonicalRefNodeIds? }\` → kết quả ghi vào \`metadata.aiSetResult\`). Quy ước \`yaw\`: \`0°\`=Bắc (\`-Y\`), \`90°\`=Đông (\`+X\`), \`180°\`=Nam (\`+Y\`), \`270°\`=Tây (\`-X\`). \`provider: "muse"\` dùng Muse Image (≤4 ảnh tham chiếu) và Muse Video chỉ khung đầu (≤10s); mặc định Flow (khung đầu/cuối, Đa Thành Phần ≤10 ảnh). **Lộ trình đi liền nhiều phòng: dùng \`createFollowVideo: true\`** (1 video 8–15s chỉ từ khung đầu C1, máy đi theo sau lưng, không nhảy bố cục); \`createRelayVideos\` (chặng khung đầu/cuối) dễ lệch cảnh vì các khung chốt vẽ riêng không khớp nhau. Góc quay ngược: vẽ SAU từ khung của chính video, ghi rõ cửa tường nào, đối diện là gì, mấy cánh cửa. Có nút **⚡ Sinh TẤT CẢ Góc Máy (Song song)**, **✏️ Xem trước Storyboard**, **🎥 One-Take đi theo**, **🎬 Chuỗi chặng** và **🔗 Ghép One-Take (.mp4)**.
- **\`director-desk:studio\`** (Bàn Đạo Diễn 3D, \`350x290\`): \`metadata: {}\`. Nối ảnh thường hoặc \`panorama:viewer\` vào làm nền 360°; chụp góc máy hoặc quay 3D tự tách \`Khung đầu (3D)\` + \`Khung cuối (3D)\`, có 2 nút 1-click **\`🎬 Video Flow\`** (\`frames\`) và **\`🎬 Video Muse\`**. AI có thể đặt \`metadata.directorRequest\` (\`{ id, useUpstreamBackground, aspectRatio, props, characters, cameras, recordMotion, emitCaptures }\`) để tự động dàn cảnh & chụp góc máy 3D (kết quả ghi vào \`metadata.directorResult\`); hỗ trợ \`props\`, \`characters[].motionPath\`, chụp theo mốc \`cameras[].time\` + đổi dáng \`cameras[].characterPoses\`. *Lưu ý*: truyền ID **ảnh góc máy** vào \`referenceNodeIds\` của Flow/Muse, **KHÔNG** truyền video \`.webm\`.
- **Phim trường AI — schema mới (chưa kiểm chứng với model thật):** gửi lại \`aiSetRequest\` thì giữ \`cameras[].uid\` (hoặc nhãn \`id\` trùng) để dùng lại ảnh; góc đúng khóa đầu vào mà ảnh còn thì dùng lại, không gọi model; \`newVariant: true\` để tạo biến thể mới; \`quickView: true\` ghép lưới ảnh có sẵn, không gọi model; \`followStartCameraId\` (nhãn hoặc uid) chọn điểm đầu Follow, thiếu ảnh điểm đầu thì báo lỗi; \`followSilent\` ép video không lời; \`canonicalRefNodeIds\` = node ảnh làm ảnh chuẩn khu vực (tự dùng khi tên camera chứa tên khu vực). \`dialogue\` không làm ảnh thành "cũ", \`sceneState\` thì có. \`aiSetResult\` = \`{ requestId, status: "running"|"done"|"error", ok, mapReady, viewNodeIds, storyboardNodeId?, quickViewNodeId?, videoNodeIds, cameraResults: [{ uid, label, status: "ok"|"reused"|"error"|"missing"|"stale", nodeId?, error?, droppedRefs? }], failedCameraIds?, errors?, metrics?: { prepMs, providerWaitMs, firstResultMs?, totalMs, requests, reused, deduped, retries } }\`; thành công một phần vẫn \`status: "done"\`, \`ok: true\` kèm \`failedCameraIds\`. Ảnh chuẩn chỉ giảm trôi chi tiết, không bảo đảm giữ nguyên từng pixel.
- **Khi nào dùng \`ai-set:studio\` vs \`director-desk:studio\`**: Dùng **\`ai-set:studio\`** cho cảnh đi xuyên nhiều phòng / boong tàu / khu phố hoặc đổi nhiều góc máy cần khóa cứng kiến trúc–phương hướng 100% và bắn song song siêu tốc (\`0ms\` Canvas 2D, không WebGL). Dùng **\`director-desk:studio\`** khi cần uốn khớp xương pose 3D chi tiết hoặc xoay nền 360° trong 1 cảnh đơn lẻ (có nút chuyển 1 góc từ \`ai-set:studio\` sang \`director-desk:studio\`).
- **Quy trình One-Take Tốc Độ Cao Song Song (4 Đợt ~2.5 phút)**:
  1. **Đợt 1 (Song song)**: Tạo ảnh **Bản đồ 3D Cutaway** (không trần, rõ cửa thông phòng, Bắc ở trên, 0 người) + ảnh **Nhân vật** cùng lúc.
  2. **Đợt 2 (Song song)**: Đặt \`metadata.aiSetRequest\` trên \`ai-set:studio\` (hoặc chạy \`python apps/canvas/scripts/ai-set-cone.py\` đóng dấu nón đỏ \`cone_C1..CN.png\` trong ~15–40ms) rồi bắn **song song tất cả ảnh khung chốt \`F1..FN\`** (\`references: [cleanMap, coneMap, char]\`).
  3. **Đợt 3 (Song song)**: Bắn **song song tất cả các chặng Video Flow \`frames\`** (\`[F1, F2]\`, \`[F2, F3]\`...) cùng lúc.
  4. **Đợt 4 (1 giây)**: Gọi MCP \`canvas_stitch_videos\` (hoặc \`POST http://127.0.0.1:17371/api/stitch-videos\` / \`node apps/canvas/desktop/video-stitch.js\`) tự cắt frame trùng điểm nối và ghép thành **1 file \`.mp4\` One-Take liền mạch**!
- **\`markdown:doc\`** (Tài liệu Markdown / Bảng phân cảnh, \`480x420\`): \`metadata: { content }\`. Hỗ trợ bảng, checklist, heading và xuất \`resource\` văn bản để nối sang node sinh ảnh/video.
- **\`svg:vector\`** (Sơ đồ Vector SVG, \`520x360\`): \`metadata: { content: "<svg ...>...</svg>" }\`. Có nút **📸 Xuất PNG** 2× tạo node Ảnh nối sẵn.
- **\`html:render\`** (Thẻ HTML / Infographic tương tác, \`560x400\`): \`metadata: { content: "<!doctype html>..." }\`. Có nút **Tương tác ⇄ Di chuyển** & **📸 Xuất PNG** 2×.
- **\`panorama:viewer\`** (Ảnh toàn cảnh 360°, \`480x300\`): \`metadata: {}\`. Nhận ảnh equirectangular tỉ lệ 2:1 từ node Ảnh nối vào, có thể nối tiếp sang \`director-desk:studio\`.
- **\`sticky-note:note\`** (Ghi chú dán màu, \`240x200\`): \`metadata: { content, pluginColor }\`. 6 mã màu gợi ý: \`#fde68a\` (vàng), \`#fca5a5\` (đỏ nhạt), \`#fdba74\` (cam), \`#a7f3d0\` (xanh lá), \`#bfdbfe\` (xanh dương), \`#ddd6fe\` (tím).
- **\`export:folder\`** (Xuất file chủ động theo nhóm chọn): chọn node + cập nhật \`metadata.exportRequest\` để tải lô qua \`:23210/__export\` (phân biệt với Tự lưu tự động ghi sẵn \`metadata.diskPath\` khi sinh media xong).

## 9. Tính năng mới trên Workbench
- **Tự lưu media dự án ra đĩa**: mọi ảnh/video/âm thanh vừa tạo tự lưu vào \`<outputDir>/projects/<slug>/\` kèm \`manifest.json\` và gắn \`metadata.diskPath\` / \`metadata.projectExportDir\`.
- **MCP tiết kiệm token & ghép video One-Take**: \`canvas_get_state\` hỗ trợ lọc/phân trang (\`types\`, \`status\`, \`keyword\`, \`limit\`), \`canvas_get_nodes\` đọc chi tiết theo ID, \`canvas_stitch_videos\` ghép chuỗi video thành 1 file \`.mp4\` liền mạch trong ~1s, và ghi ops kiểm tra \`projectId\`.
- **Đủ 8 plugin cục bộ tự bật**: \`export:folder\`, \`svg:vector\`, \`html:render\`, \`markdown:doc\`, \`ai-set:studio\`, \`director-desk:studio\`, \`panorama:viewer\`, \`sticky-note:note\`.
- **Thống kê API & Sức khỏe tài khoản**: bấm nút **Thống kê** trên thanh trên cùng để xem tỉ lệ thành công, độ trễ từng kênh và trạng thái Flow / Gemini Web.
- **Trợ lý Kênh AI**: mở panel **Agent** bên phải (tab mặc định **Trợ lý Kênh AI**) để chat trực tiếp bằng kênh văn bản đã cấu hình mà vẫn giữ kết nối MCP \`:17371\` sống ở tab **Codex CLI**.`;

export function isAiGuideNode(node: CanvasNodeData): boolean {
    return Boolean((node.metadata as Record<string, unknown> | undefined)?.isAiGuide) || node.title === AI_GUIDE_NODE_TITLE;
}

export function createAiGuideNode(): CanvasNodeData {
    return {
        id: `ai-guide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: CanvasNodeType.Text,
        title: AI_GUIDE_NODE_TITLE,
        position: { x: -560, y: -180 },
        width: 480,
        height: 440,
        metadata: {
            content: AI_CANVAS_GUIDE_CONTENT,
            status: "idle",
            fontSize: 13,
            isAiGuide: true,
        } as CanvasNodeData["metadata"],
    };
}

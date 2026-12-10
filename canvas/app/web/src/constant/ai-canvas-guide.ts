import { CanvasNodeType, type CanvasNodeData } from "@/types/canvas";

export const AI_GUIDE_NODE_TITLE = "📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS";

export const AI_COPY_PROMPT =
    'Đọc thẻ "📖 HƯỚNG DẪN AI — CÁCH DÙNG CANVAS" đang có trên Canvas (qua MCP infinite-canvas: canvas_get_summary / canvas_get_nodes, hoặc đọc http://127.0.0.1:3100/huong-dan-ai.md) để nắm đủ cách tạo ảnh, video, giọng đọc, dùng các plugin mới (sơ đồ, tài liệu, 3D, 360°, ghi chú) và xuất file cho dự án này (không cần đọc thư mục full studio).';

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
- **Gemini web** (\`gemini-web::gemini-web-video\`): tự nghỉ trong ngày khi chạm \`LIMIT\`.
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

## 6. CLI batch tùy chọn
- Script nằm trong \`<canvas>/desktop/\`: \`flow-cli.js\`, \`gemini-driver.js\`, \`ai-batch.js\`.
- File xuất mặc định lưu tại \`E:\\XUAT-VIDEO\\AI\`.

## 7. Quy tắc an toàn prompt & credit
- Luôn duyệt kịch bản, số lượng ảnh/video và thời lượng với người dùng trước khi chạy hàng loạt.
- Với clip không có lời thoại, thêm vào prompt: \`no speech, mouth closed, no talking, no text overlays, no captions, no logos\`.
- Tránh các từ liên quan đến trẻ em, bạo lực hoặc máu me trên Google Flow để không bị chặn chính sách.

## 8. Hướng dẫn dùng các Plugin trên Canvas (\`canvas_apply_ops\` → \`add_node\`)
Cả **7 plugin cục bộ** đều tự động bật sẵn; AI tạo trực tiếp bằng \`add_node\` (hoặc \`create_diagram_node\` trong Trợ lý Kênh AI):
- **\`markdown:doc\`** (Tài liệu Markdown / Bảng phân cảnh, \`480x420\`): \`metadata: { content }\`. Hỗ trợ bảng, checklist, heading và xuất \`resource\` văn bản để nối sang node sinh ảnh/video.
- **\`svg:vector\`** (Sơ đồ Vector SVG, \`520x360\`): \`metadata: { content: "<svg ...>...</svg>" }\`. Có nút **📸 Xuất PNG** 2× tạo node Ảnh nối sẵn.
- **\`html:render\`** (Thẻ HTML / Infographic tương tác, \`560x400\`): \`metadata: { content: "<!doctype html>..." }\`. Có nút **Tương tác ⇄ Di chuyển** & **📸 Xuất PNG** 2×.
- **\`director-desk:studio\`** (Bàn Đạo Diễn 3D, \`350x290\`): \`metadata: {}\`. Nối ảnh thường hoặc \`panorama:viewer\` vào làm nền 360°; chụp góc máy hoặc quay 3D tự tách \`Khung đầu (3D)\` + \`Khung cuối (3D)\`, có 2 nút 1-click **\`🎬 Video Flow\`** (\`frames\`) và **\`🎬 Video Muse\`**. *Lưu ý cho AI*: truyền ID **ảnh góc máy** vào \`referenceNodeIds\` của Flow/Muse, **KHÔNG** truyền video \`.webm\`.
- **\`panorama:viewer\`** (Ảnh toàn cảnh 360°, \`480x300\`): \`metadata: {}\`. Nhận ảnh equirectangular tỉ lệ 2:1 từ node Ảnh nối vào, có thể nối tiếp sang \`director-desk:studio\`.
- **\`sticky-note:note\`** (Ghi chú dán màu, \`240x200\`): \`metadata: { content, pluginColor }\`. 6 mã màu gợi ý: \`#fde68a\` (vàng), \`#fca5a5\` (đỏ nhạt), \`#fdba74\` (cam), \`#a7f3d0\` (xanh lá), \`#bfdbfe\` (xanh dương), \`#ddd6fe\` (tím).
- **\`export:folder\`** (Xuất file chủ động theo nhóm chọn): chọn node + cập nhật \`metadata.exportRequest\` để tải lô qua \`:23210/__export\` (phân biệt với Tự lưu tự động ghi sẵn \`metadata.diskPath\` khi sinh media xong).

## 9. Tính năng mới trên Workbench
- **Tự lưu media dự án ra đĩa**: mọi ảnh/video/âm thanh vừa tạo tự lưu vào \`<outputDir>/projects/<slug>/\` kèm \`manifest.json\` và gắn \`metadata.diskPath\` / \`metadata.projectExportDir\`.
- **MCP tiết kiệm token & chống ghi nhầm dự án**: \`canvas_get_state\` hỗ trợ lọc/phân trang (\`types\`, \`status\`, \`keyword\`, \`limit\`), \`canvas_get_nodes\` đọc chi tiết theo ID, ghi ops trả biên nhận delta gọn và kiểm tra \`projectId\`.
- **Đủ 7 plugin cục bộ tự bật**: \`export:folder\`, \`svg:vector\`, \`html:render\`, \`markdown:doc\`, \`director-desk:studio\`, \`panorama:viewer\`, \`sticky-note:note\`.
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

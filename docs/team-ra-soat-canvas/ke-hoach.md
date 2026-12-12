# Kế hoạch: rà soát kỹ thay đổi chưa commit trong `canvas/`

Mục tiêu: đọc kỹ mọi thay đổi chưa commit (`git diff` + file chưa theo dõi) trong `E:\antigravyti\full studio\canvas\`,
tìm lỗi thật (logic, crash, rò rỉ, bảo mật, lệch giữa tài liệu và code), có dẫn chứng `file:dòng`.
**Chỉ đọc. Không ai sửa code, không commit, không chạy lệnh build ghi vào `dist/`.**

Thư mục team: `E:\antigravyti\full studio\docs\team-ra-soat-canvas\`

Mức độ ghi lỗi: `NGHIÊM TRỌNG` (crash, mất dữ liệu, lỗ hổng bảo mật), `CAO` (sai chức năng chính), `TRUNG BÌNH`, `NHỎ`.
Mỗi lỗi: vị trí `file:dòng`, mô tả, kịch bản xảy ra cụ thể, cách sửa gợi ý, độ chắc chắn (chắc / có thể).

## Phần 1 — `ai-set` (Phòng Giao diện, Sonnet)
- Phạm vi: `canvas/app/plugins/canvas/ai-set/` (toàn bộ, file mới), `canvas/scripts/ai-set-cone.py`.
- So sánh cách dùng SDK plugin với plugin có sẵn (`canvas/app/plugins/canvas/director-desk`, `sdk/`, `template/`).
- Kiểm: hình học nón/yaw (0°=Bắc), Promise.all và xử lý lỗi từng ảnh, rò rỉ bộ nhớ/listener/object URL, metadata `aiSetRequest/aiSetResult`.
- Lệnh được chạy: `npx tsc --noEmit` trong thư mục ai-set; `python canvas/scripts/ai-set-cone.py --help`.

## Phần 2 — `director-desk` (Phòng Giao diện, Sonnet)
- Phạm vi: `git diff -- canvas/app/plugins/canvas/director-desk/` + `src/studio/editor/utils/uuid.ts` (mới).
- Kiểm: `directorRequest`, pose xương, `io/session.ts` (lưu/khôi phục phiên), panoramaImport, hồi quy so với bản cũ.
- Lệnh được chạy: `npx tsc --noEmit` trong thư mục director-desk.

## Phần 3 — Backend & desktop (Phòng Backend, Sonnet)
- Phạm vi: `git diff` của `canvas/app/canvas-agent/src/**`, `canvas/desktop/main.js`, `canvas/desktop/preload.js`,
  `canvas/app/web/src/lib/canvas/plugin-loader.ts`; file mới `canvas/desktop/video-stitch.js`.
- Bảo mật: endpoint `/agent/local-video` (đọc file tùy ý? máy chủ nghe host nào? CORS?), `/api/stitch-videos`,
  IPC `desktop:stitch-videos` (đường dẫn, chèn lệnh vào ffmpeg, file tạm, dọn dẹp, gửi file lớn qua IPC).
- Lệnh được chạy: `npx tsc --noEmit -p tsconfig.json` và `npm.cmd test` trong `canvas/app/canvas-agent`.

## Phần 4 — Tài liệu & kiểm tra kiểu toàn web (Phòng Kiểm định, Sonnet)
- Phạm vi: diff của `CLAUDE.md` (gốc), `canvas/CLAUDE.md`, `canvas/app/canvas-agent/agent-instructions.md`,
  `canvas/app/web/public/huong-dan-ai.md`, `canvas/app/web/src/constant/ai-canvas-guide.ts`, `canvas/app/web/index.html`.
- Đối chiếu: tên tool, tham số, kích thước node, lệnh CLI, cổng, model nêu trong tài liệu có khớp code thật không;
  ba bản hướng dẫn có đồng bộ với nhau không.
- Lệnh được chạy: `npx tsc --noEmit` trong `canvas/app/web`.

Phụ thuộc: không; cả 4 phần chạy cùng một đợt. Không có verifier riêng: lead tự kiểm chứng các lỗi quan trọng.

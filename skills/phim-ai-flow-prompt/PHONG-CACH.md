# Phim AI Flow prompt (phim ngắn, drama gia đình, cổ trang)

Quy chuẩn viết prompt video cho Google Flow, copy được thẳng vào Flow. Luật đầy đủ: `AGENTS.md`.
- Photorealistic, live-action, người thật, phong cách phim truyền hình/điện ảnh; không hoạt hình/CGI giả/game.
- Một prompt = một cảnh liền mạch, 1 đến tối đa 15 giây, ghi thời lượng đầu prompt; không tự chia shot.
- Mỗi lần sản xuất tạo 2 lượt độc lập: ngang 16:9 (lưu vào thư mục con `Ngang\`) và dọc 9:16; không crop từ nhau.
- Image reference cố định theo mã CH (nhân vật), BO (bối cảnh), PR (đạo cụ); cận cảnh là chủ đạo (70-80%).
- Mục `IMAGE XUẤT HIỆN`, `CHỐT KHÔNG GIAN`, thoại nguyên văn, giữ continuity; không thêm chữ/phụ đề/logo/CTA ngoài kịch bản.
- Đây là kit **quy chuẩn viết prompt**, không có script riêng. Tạo clip trên Flow theo `docs/ai/HUONG-DAN-AI.md` mục 6.1b.

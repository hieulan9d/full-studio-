# Phong cách: TVC quảng cáo sản phẩm (HyperFrames)

Video quảng cáo sản phẩm thương mại cao cấp (FMCG, mỹ phẩm, dược mỹ phẩm, thời trang, tiêu dùng nhanh), 15/30/45 s, khung 16:9 (1920x1080) hoặc 9:16 (1080x1920), dựng bằng HyperFrames (HTML + CSS + GSAP + SVG + WebGL shader). Đúc kết từ chuẩn TVC quốc tế (Unilever / Comfort "Thơm Xinh Cứ Bling!").

## Dấu hiệu nhận diện (chi tiết ở `AGENTS.md`)
1. **Nhịp Beat-Grid 0,92 s**, 6 hồi; cú cắt trung vị 0,88-0,96 s (2 beat), vài cú giữ dài 2,2-2,96 s tại điểm bung hiệu ứng (mục 1).
2. **Cặp phối font thương mại** (mục 2) và **chữ hiệu ứng**: chữ vàng kim tuyến 3D, sao 4 cánh lấp lánh, chữ ký SVG write-on, chữ đạo cụ (mục 3).
3. **Ngôn ngữ máy quay** và **chuyển cảnh có nguyên nhân** (portal, sun-flare, prism flip, pendulum) (mục 4-5).
4. **UL/UI, motion graphics và end-card nhãn hàng** (mục 6); quy trình thực thi trên HyperFrames (mục 7).

## Tài liệu và mẫu
- `AGENTS.md`: toàn bộ luật đạo diễn và quy trình (đọc cùng skill `hyperframes` và `hyperframes-registry`, tuân 12 quy tắc render contract).
- `knowledge/comfort-bling-benchmark.md`: bảng đo 41 cú cắt thực tế theo từng frame.
- `templates/endcard-bling-lockup.html`, `templates/transitions-and-diegetic-ui.html`: mẫu code dựng sẵn.

Trạng thái: chưa có video thật dựng bằng kit này (xem `memory/nhat-ky-video.md`).

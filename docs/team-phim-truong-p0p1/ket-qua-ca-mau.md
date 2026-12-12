# Kết quả ca-mau: phân tích ca "Vợ chồng cãi nhau"

Phòng Phân tích cảnh. Chỉ đọc tài nguyên gốc `E:\XUAT-VIDEO\AI\`; mọi khung trích nằm trong `docs/team-phim-truong-p0p1/ca-mau/`. Không chạy `dung.sh`, không sinh media.

## 0. Quy ước và cách đọc thời gian

- Quy ước hướng: Bắc 0°, Đông 90°. Từ `vcc_map.png`: bếp (Tây) | phòng khách (giữa) | phòng ngủ (Đông). Vòm ở nửa NAM tường Đông của bếp. Cửa sổ phòng khách ở tường Bắc. Sofa sát tường Đông, đèn cây ở đầu BẮC sofa, cửa phòng ngủ ở đầu NAM tường Đông (bản lề phía Nam theo mục 4 của `khong-gian-va-kich-ban.md` và theo bản đồ). Nhìn về Đông: Bắc = bên TRÁI, Nam = bên PHẢI, nên đèn bên trái, cửa bên phải sofa, tay nắm cửa bên TRÁI cánh cửa.
- Bản dựng `vo-chong-cai-nhau_v3.mp4` (50,09 s) khớp SPECS trong `dung.sh`. Ánh xạ thời gian:

| Đoạn v3 | Clip nguồn (giây trong clip) |
|---|---|
| 18,8–28,6 | `vcc_s5b` 0–9,8. v3 00:22 = 3,2; 00:24 = 5,2; 00:26 = 7,2; 00:28 = 9,2 |
| 28,6–38,2 | `vcc_s6` 0–9,6. v3 00:34 = 5,4; 00:36 = 7,4; 00:38 = 9,4 |
| 38,2–42,0 | `vcc_s7` 2,2–6,0. v3 00:39 = 3,0; 00:40 = 4,0 |

  Ánh xạ này suy từ script, chưa tự dò điểm cắt trong v3; các khung v3 đã xem khớp hình của clip tương ứng (ví dụ v3 00:36 và `s6_8.png` cùng cảnh).
- Các khung trích có sẵn: `v3_22/24/26/28/34/36/38/39/40.png`; `s5b_*.png`, `s6_*.png`, `s7_*.png` (đầu/giữa/cuối; số = giây trong clip); contact sheet `sheet_v3_a.png`, `sheet_v3_b.png`, `sheet_s5b.png`, `sheet_s6.png`; ảnh `sheet_anh_f2c_f3b_f7_f6c.png`; so sánh `so_sanh_tui_ban.png` (bàn bếp f1b / f5b / f6c / f3b) và `so_sanh_tranh.png` (v3 00:24 / s6 cuối / v3 00:39).

## 1. Kết luận từng điểm kiểm tra

### (a) Tranh trên tường phía trên sofa: lỗi THẬT, chắc

- Vùng: tường Đông, phần phía trên đoạn sofa nối với cửa (giữa đèn cây và cửa phòng ngủ), nhìn về Đông.
- 00:22–00:28 (`v3_22/24/26/28.png`, cũng `s5b_4/6/8/9.5.png`): tranh trừu tượng khung gỗ treo ngay phía trên-trái cửa, phía trên đoạn sofa gần cửa. Công tắc nhỏ nằm giữa tranh và cửa. Ở `s5b_4.png` (cảnh rộng) còn thấy thêm một tranh thứ hai và một tủ trưng bày có cây/giỏ ở bên PHẢI cửa (phía Nam cửa).
- 00:34–00:38 (`v3_34/36/38.png`, `s6_6/8/9.5.png`): cùng vùng tường phía trên sofa nhìn rõ trọn, trống trơn, chỉ có công tắc và đèn cây. Người ngồi không che vùng này ở `s6_9.5.png`.
- 00:39–00:40 (`v3_39/40.png`, `s7_*.png`, `vcc_f7.png`): tường giữa đèn cây và cửa trống, không tranh.
- Mức chắc: **chắc**. Cùng vùng không gian, nhìn thấy rõ cả hai phía, không bị che.
- Nguồn gốc: không prompt nào của dự án nhắc tới tranh (chỉ `khung-chot/e1.txt` ra lệnh BỎ "framed picture" trong cảnh nhìn qua vòm). Khung đầu `vcc_f5b.png` chỉ thấy nửa Bắc phòng khách qua vòm (không thấy tường Đông). Bản đồ: tường Đông phòng khách là mặt cắt, không cho biết có tranh. Vậy tranh do video `s5b` tự thêm khi máy đi vào vùng chưa từng thấy, còn `s6` (khung đầu `f6c`) và `s7` (khung đầu `f7`) sinh riêng nên không có tranh. Cả `s5b` lẫn tủ trưng bày phía Nam cửa đều không có trong bản đồ.

### (b) Sofa, cửa phòng ngủ, đèn sàn khi sang cận Minh (~00:39)

- Quan hệ đèn (trái) – sofa – cửa (phải, sát tay vịn sofa), tay nắm ở TRÁI cánh cửa, bản lề bên phải/Nam: khớp bản đồ và mục 4. Bằng chứng: `v3_39/40.png`, `vcc_f7.png`, `s7_*.png`; cánh cửa mở ở `v3_26.png` cho thấy bản lề vàng ở bên phải. Mức: **chắc** là nhất quán trong nhóm s5b-s7.
- Cửa không xuất hiện ở 00:34–00:38: **không phải lỗi mất cửa, không đủ bằng chứng để kết luận lỗi**. Lý do: `e6b.txt` chủ động xoá cửa vì camera `f6c` nhìn về Bắc (kệ bếp ở tường xa, vòm bên phải), cửa phòng ngủ nằm ngoài khung phải. Ở `s6_8/9.5.png`, phần tường bên phải tay vịn sofa chỉ rộng khoảng 1/3 chiều dài sofa, đúng bằng khoảng cách tay vịn - cửa ở `v3_22.png` (xiên), nên cửa có thể nằm ngay ngoài mép khung. Chuyển cắt 00:38 sang 00:39 làm cửa "hiện ra" là do đổi khung hình, không chứng minh được cửa bị thêm.
- Chi tiết lệch nhỏ so với bản đồ: bản đồ có chậu cây lớn + đôi dép ở giữa đầu Nam sofa và cửa, trong video khung sofa sát cửa, không có cây/dép. Mức: **có thể** (cận cảnh nên chậu có thể nằm sau máy/ngoài khung; chưa đủ bằng chứng).
- Khoảng cách sofa - cửa: ~0 ở `v3_24/28`, ~1/3 chiều dài sofa ở `v3_22` (góc xiên). Không kết luận lệch; xem là hệ quả phối cảnh. Mức: **không đủ bằng chứng**.

### (c) Túi kem trên bàn bếp: `f1b` / `f5b` / `f6c`

Xem `so_sanh_tui_ban.png`.

| Ảnh | Túi | Điện thoại | Bình hoa |
|---|---|---|---|
| `vcc_f1b.png` (cảnh 1) | túi nhỏ có nắp gập, quai mảnh, đặt sau-trái bình | có, trước-trái bàn | bình thuỷ tinh trong |
| `vcc_f3b.png` (cảnh 3) | túi xách quai xách (kiểu tote) trên bàn | không xét | không xét |
| `vcc_f5b.png` (đầu cảnh 5) | **không có** | có, dưới tay Lan | bình gốm kem |
| `vcc_f6c.png` (đầu cảnh 6) | túi quai xách (tote), to hơn f1b | **không thấy** | bình gốm kem |

- Túi mất ở `f5b`: mặt bàn lộ gần trọn (bình ở giữa, điện thoại bên phải), không có túi. Kịch bản (`khong-gian-va-kich-ban.md`, `f6.txt` "handbag still on the table") nói túi nằm trên bàn và không có hành động nào lấy đi hay đặt lại: Lan chỉ đặt mạnh điện thoại rồi bỏ đi. Mức: **chắc** là lỗi liên tục (không có hành động giải thích).
- Túi đổi kiểu (nắp gập nhỏ ở f1b, tote ở f3b/f6c) và bình hoa đổi chất liệu (thuỷ tinh ở f1b, gốm ở f5b/f6c): **chắc** là khác nhau, cùng vùng quan sát.
- Điện thoại không thấy ở `f6c`: kịch bản cảnh 5 để điện thoại trên bàn (Lan đặt rồi đi). Mặt bàn lộ khá nhiều nhưng phía gần Minh bị chắn một phần. Mức: **có thể** là lỗi.
- Hành động giải thích: không có.

### (d) Đối chiếu bản đồ và mục 4

- Sàn xương cá, vòm cong nửa Nam tường Đông bếp, cửa sổ nhỏ tường Nam bếp, kệ bếp xanh navy tường Bắc: khớp ở `f1b/f5b/f6c/s5b/s6`.
- Cửa phòng ngủ: mục 4 chốt bản lề phía Nam (tay nắm bên TRÁI khi nhìn về Đông). `vcc_f1b.png` và `vcc_f2c.png` (nhìn qua vòm từ bếp, hướng Đông) lại vẽ tay nắm bên PHẢI cánh cửa, cửa màu nâu đỏ hai ô; `f7`, `s5b`, `s7` tay nắm bên TRÁI, cửa óc chó ba ô. Cùng mặt cửa nhìn từ phía phòng khách ở cả hai nhóm, nên là mâu thuẫn thật. Mức: **chắc**. Phía đúng theo mục 4: tay nắm trái.
- Hướng camera ghi trong prompt: `f5.txt`, `f6.txt` ghi "looking EAST", nhưng ảnh `f5b`/`f6c` cho thấy kệ bếp (tường Bắc) ở tường xa và vòm ở bên phải, tức camera nhìn về khoảng Bắc (yaw ~0–20°). `f1b` (kệ bên trái, nhìn về Đông, yaw ~90°) đúng với "EAST". Mức: **chắc** về hình ảnh, đây là sai lệch prompt-ảnh, không ảnh hưởng đến kết luận (a)-(c).
- Cây xanh/dép trong phòng khách (mục 4): không thấy trong clip. Mức: **có thể** (khuất/ngoài khung).
- Quay ngược/lật: ở các khung đã xem, cửa luôn bên phải sofa và đèn bên trái khi nhìn về Đông; không thấy lật trái/phải.

## 2. Bộ ảnh chuẩn khu vực tối thiểu (mục 5.1)

### Chuẩn 1: Bếp nhìn qua vòm

- Khung tốt nhất: `vcc_f6c.png` (hoặc khung đầu `vcc_s6.mp4` giây 0,2: cùng bố cục, hướng ~10°, vòm bên phải, nhìn rõ phòng khách qua vòm). Bổ sung góc Đông: `vcc_f1b.png` (yaw ~90°, thấy sofa + cửa cuối phòng khách). `f5b` (yaw ~10°) dùng đối chiếu.
- Hướng nhìn: `f6c`/`f5b` yaw ≈ 0–20° (Bắc hơi Đông); `f1b` yaw ≈ 90° (Đông).
- Vật thể nhìn thấy và vị trí (`f6c`): kệ bếp xanh navy tường xa (Bắc) + tủ lạnh inox bên trái, mặt đá trắng, bếp từ, vòi rửa, đèn thả đồng trên bàn tròn, 3-4 ghế gỗ, vòm cong ở tường Đông bên phải, qua vòm: cửa sổ + rèm be bên trái, đèn cây, sofa xám, bàn trà gỗ + thảm kem, đầu kệ tivi nhỏ ở mép trái vòm.
- Cố định: vị trí vòm, hướng kệ bếp, đèn thả, cửa sổ nhỏ tường Nam (thấy ở `f1b` bên phải), sàn gạch hoa (bếp) và xương cá (khách), bố trí sofa - đèn - cửa sổ - bàn trà trong phòng khách.
- Theo cảnh (không đưa vào chuẩn): người, túi, điện thoại, bình hoa (chọn một kiểu), cửa phòng ngủ mở/đóng.
- Cần người dùng chốt: (1) túi kem kiểu nào (nhỏ nắp gập `f1b` hay tote `f3b/f6c`) và bình hoa thuỷ tinh hay gốm; (2) cửa phòng ngủ có nhìn thấy từ vòm hay không: chọn cùng hướng với `f1b` thì thấy, với `f6c` thì không (đúng hình học, không phải lỗi).

### Chuẩn 2: Phòng khách nhìn về sofa và cửa

- Khung tốt nhất, hướng Đông (yaw ≈ 90°): `vcc_f7.png` (cận, thấy đèn trái, sofa, cửa phải, không tranh) và `s6` giây 9,5 (`s6_9.5.png`, cảnh rộng đèn - cửa sổ - sofa - tường phải, không tranh). Nếu chọn phương án có tranh: `vcc_s5b.mp4` giây 5–5,3 (`s5b_4.png` rộng, `v3_24.png` gần).
- Vật thể và vị trí: tường Đông, từ Bắc xuống Nam: cửa sổ + rèm be ở góc ĐB (tường Bắc), đèn cây chụp vải trắng ở đầu Bắc sofa, sofa xám ba chỗ quay mặt Tây, cửa óc chó một cánh sát tay vịn Nam sofa, tay nắm đồng bên TRÁI, bản lề bên PHẢI (Nam), mở vào phòng ngủ. Phía trước: bàn trà gỗ + thảm kem.
- Cố định: toàn bộ vị trí trên; cửa luôn ở bên phải sofa khi nhìn về Đông.
- Theo cảnh: cửa mở/đóng (mở ở `v3_26`, đóng ở `s6/s7`), người trên sofa, tranh, cây/dép, tủ trưng bày bên phải cửa.
- Mâu thuẫn giữa hai nguồn, cần người dùng chọn:
  1. Tranh trên tường: CÓ (chỉ `s5b`, 00:22–00:28) hay KHÔNG (`f7`, `s6`, `s7`, `f1b`/`f2c` không chứng minh được vì Minh che vùng đó). Mặc định khuyên KHÔNG (không có trong prompt, bản đồ, 3 nguồn khác; đổi theo hướng có thì phải sinh lại `s6`, `s7`). Nếu muốn tranh thì phải đưa vào ảnh chuẩn để cả ba đoạn dùng chung.
  2. Tay nắm cửa: trái (`f7`, `s5b`, `s7`, mục 4: chọn) hay phải (`f1b`, `f2c`).
  3. Tủ trưng bày + tranh thứ hai bên phải cửa (`s5b_4.png`): không có trong bản đồ, khuyên bỏ.
  4. Chậu cây/dép giữa sofa và cửa (có trong bản đồ, không có trong clip).

## 3. Phân loại nguyên nhân

| Lỗi | Nguyên nhân chính | Giải bởi |
|---|---|---|
| Tranh có ở 22–28 s, không có ở 34–40 s | Hai nguồn: (1) video `s5b` tự thêm tranh ở vùng chưa thấy trong khung đầu (video tự biến đổi/bịa); (2) `s6`, `s7` sinh độc lập từ `f6c`, `f7` không chia sẻ ảnh chuẩn phòng khách | P1 giải được phần (2) và giảm phần (1) nếu truyền ảnh chuẩn khu vực vào cảnh có máy đi vào vùng đó; chưa chắc ép được video không thêm tranh |
| Túi kem mất ở `f5b`, đổi kiểu giữa `f1b`/`f3b`/`f6c`, bình hoa đổi chất liệu | Các ảnh khung sinh độc lập, không dùng chung ảnh chuẩn bàn bếp/đạo cụ; không có hành động trong kịch bản | P1 (ảnh chuẩn bếp + trạng thái đạo cụ theo cảnh) |
| Tay nắm cửa trái/phải, màu và số ô cửa khác nhau giữa `f1b`/`f2c` và `f7`/`s5b` | Sinh độc lập, không chia sẻ ảnh chuẩn cho cửa | P1 (cấu trúc cố định) |
| Tủ trưng bày/tranh phụ ở `s5b_4`, cảnh rộng cuối của máy | Vùng chưa thấy ở khung đầu, video tự bịa | Phần "vùng chưa thấy": cần ảnh chuẩn cho hướng này; P1 giảm nhưng không bảo đảm tuyệt đối |
| Cửa không thấy ở 34–38 s, hiện lúc 39 s | Không phải lỗi: vùng ngoài khung + `e6b` chủ động giấu; cắt khung hình | Không cần sửa; chỉ cần đưa cửa vào ảnh chuẩn khi nhìn về Đông |
| Prompt ghi "looking EAST" nhưng ảnh nhìn Bắc (`f5`, `f6`) | Prompt không khớp ảnh thực | Hình học/prompt (`hinh-hoc`): yaw lấy từ camera trên bản đồ, không viết tay |

Tóm lại: lỗi liên tục chủ yếu là "sinh độc lập không chia sẻ ảnh chuẩn" (đạo cụ bàn bếp, cửa, tranh ở `s6`/`s7`) và "video tự thêm vật ở vùng chưa thấy" (tranh, tủ trưng bày trong `s5b`). Lỗi "mất cửa 34–38 s" không có bằng chứng và không nên đưa vào nghiệm thu như lỗi.

## 4. Gợi ý cho nghiệm thu mục 6 (so sánh cảnh 5 → 6 → 7)

- Bộ khung đối chiếu: `v3_24/28` (có tranh), `s6_9.5` + `v3_36` (không tranh), `f7` + `v3_39` (không tranh). Vùng so: tường giữa đèn cây và cửa, nhìn về Đông.
- Không so tranh giữa `f5b/f6c` (qua vòm, không thấy tường Đông) hay giữa `f1b/f2c` (Minh che). Không coi cửa vắng ở `s6` là lỗi.

## 5. Hạn chế

- Chỉ đã xem trực quan khung tĩnh; chưa dò điểm cắt chính xác trong v3 (chỉ dựa script `dung.sh`).
- Số đo khoảng cách (sofa - cửa) chỉ theo tỉ lệ ảnh; không dùng để kết luận lệch.

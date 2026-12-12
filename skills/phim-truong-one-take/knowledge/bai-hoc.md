# Bài học chạy thật (bắt buộc đọc)

## Lỗi bố cục (nguy hiểm nhất, người dùng bắt ngay)
1. **Ba phiên bản cùng một phòng.** Ca 2026-12-12: phòng khách nhìn qua vòm (vẽ trong khung đầu Đ1, bàn trà có khay ly), ảnh chuẩn vẽ riêng (chỉ dùng để đối chiếu, không đưa cho Flow), và phòng khách Flow tự bịa ở Đ2b (bàn trống, thêm kệ). Người dùng: "cảnh đầu có bàn trà về sau lại ti vi". → Mỗi khu vực một ảnh chuẩn, mọi khung là Edit của nó, ghép ảnh chuẩn vào phần nhìn xuyên vòm.
2. **Vừa qua vòm máy quay ngay sang vùng mới** → người xem mất dấu vật đã thấy, tưởng bị thay. → Đường máy cho thấy lại thứ đã thấy từ ngoài trước (bàn trà, sofa), rồi mới lia sang tivi/cửa.
3. **Máy lùi hoặc lia ra vùng tường chưa thấy → Flow thêm tranh, máy lạnh, kệ.** → Máy đứng yên khi có thể; prompt ghi "walls stay completely bare: NO paintings, NO air conditioner, no new objects"; vẫn có thể lọt, nên soi rìa khung.
4. **Khung F1..FN vẽ độc lập không khớp nhau** ở chỗ nhìn xuyên cửa; ép frames F1→F2 thì nhảy bố cục/hòa tan. → Đi liền thì chỉ khung đầu + đi theo lưng; khung cuối chỉ dùng khi được Edit từ cùng ảnh chuẩn hoặc từ chính khung video.
5. **Flow đổi chi tiết giữa clip** (cửa 1 cánh thành 2 cánh khi máy qua khung cửa). → Soi từng khung, cắt trước chỗ đổi.

## Lỗi diễn xuất / dựng
6. **Thoại + di chuyển trong cùng 15 s → Flow chèn cú cắt** (Đ2 cũ: cắt ở 1,79 s và 9,1 s). → Tách thành đoạn thoại (máy đứng yên) và đoạn đi.
7. **"Người vào phòng rồi đóng cửa" ở đầu clip mới** → cả 2 lần Flow vẽ người đứng NGOÀI đóng cửa rồi biến mất. → Để việc vào phòng nằm cuối đoạn di chuyển; đoạn sau bắt đầu từ khung cửa đã đóng, không còn người.
8. **Người chưa có trong khung đầu → Flow vẽ người khác.** → Đưa vào khung đầu (Edit cho người đang bước vào) hoặc khung cuối.
9. **Máy đẩy vào quá sâu ở cuối clip** (Đ1 đẩy qua vòm). → Cắt bớt, lấy khung sớm hơn làm khung đầu đoạn sau.
10. Flow có thể bỏ chữ trong thoại ("Em ơi… anh xin lỗi" → "Anh xin lỗi"). Câu ngắn, đặt câu ở giữa clip, kiểm whisper.

## Kỹ thuật
11. **Khung đầu đoạn sau = khung cuối thật của video trước** (đo: điểm nối chênh 0–2,6). Ảnh vẽ lại để nối thì chênh ~20 → thấy nhảy.
12. Đưa khung lên canvas: PNG vào `apps/canvas/app/web/dist/tmp-frames/`, add_node image `metadata.content` = URL `http://127.0.0.1:3100/tmp-frames/<file>`; Flow nhận làm tham chiếu. Tên file riêng mỗi lần.
13. **Dấu sao Gemini** trên video Flow 1280×720 ở tâm (W-121, H-121), bán kính ~33. Ảnh khung: inpaint vòng tròn (`tools/khung.py destar`). Video ghép: `delogo=x=W-158:y=H-158:w=76:h=76`. Inpaint tự dò lấp nhầm vào váy, dùng vị trí cố định.
14. Ảnh Flow `count` mặc định 3 rất chậm: luôn `count: 1`. Config ảnh gửi dồn có thể kẹt `idle`: `canvas_apply_ops` `run_generation`.
15. Đo cú cắt: `mean|f[i]-f[i-1]|` ở 160×90 xám; > ~15 là cắt, đi bộ nhanh ≤ ~11. Nhìn lưới 5–10 fps quanh chỗ nghi.
16. Whisper GPU lỗi thiếu `cublas64_12.dll` → chạy CPU int8; `large-v3` cho mốc từ chuẩn hơn `medium`.

# Quy tắc văn phong, chính tả và phụ đề (tiếng Nhật) — đọc trước khi viết kịch bản mới

Rút ra từ video 01 (2026-12-09). Áp dụng cho mọi video của kênh. Tự kiểm tra bằng danh sách cuối file trước khi tạo giọng.

## 1. Văn phong
- Thể **です・ます** xuyên suốt. Câu thường (「走り、…回す。」) chỉ dùng khi liệt kê có nhịp, tối đa 1–2 chỗ mỗi phần, không đặt liền nhau.
- Câu **kết bằng danh từ** (「七十日から九十日ほど。」) chỉ dùng cho điểm nhấn: không quá 1 lần mỗi phần.
- Mỗi câu dưới ~45 chữ; một câu một ý. Câu dài thì tách bằng 。 (phụ đề và giọng đều cắt theo 。).
- **Giải thích lý do phải có chủ ngữ rõ.** Sai: 「エンジンは空気がなければ動かないからです」 (không rõ cái gì). Đúng: 「潜っている間は空気を取り込めず、エンジンが動かないからです」.
- **Chọn đúng động từ/danh từ theo ý.** Sai: 「出るもの(rác)の置き場所」 → đúng 「行き場」. Hỏi: từ này có đi cùng danh từ đó trong tiếng Nhật không? (置き場所 chỉ nơi để đồ, không dùng cho thứ cần thải ra.)
- Hạn chế lặp 「つまり」「〜のです」: mỗi phần không quá 1 lần mỗi từ.
- Mở bài: nghịch lý + lời hứa giải đáp trong 30 giây đầu. Kết bài: một câu hỏi cho người xem, rồi mời bình luận/đăng ký, rồi lời chào.
- Chỗ nào chưa chắc chắn dùng 「〜と言われています」「諸説ありますが」「〜と説明しています」 (đã dùng cho cà ri thứ Sáu, nguồn Hải quân Mỹ). Không khẳng định điều chưa tra được nguồn.
- Thuật ngữ lần đầu xuất hiện phải giải thích ngay (ví dụ 「戦略原潜」→ tàu ngầm mang tên lửa hạt nhân).

## 2. Chính tả và chữ viết trong lời thoại (cũng là chữ phụ đề)
- **Số**: dùng chữ Hán trong thoại/phụ đề (七十日, 二〇二五年, 三万五千食). Trên **tiêu đề và sơ đồ** dùng chữ số Ả Rập (70〜90日, 35,100食). Hai nơi này lệch nhau là chủ ý, nhưng **giá trị phải trùng** (35,100食 = 約三万五千食).
- Năm viết 「二〇二五年」 (dùng 〇 chứ không dùng ○ hay O).
- 「か月」 (không dùng 「ヶ月」). 「ごみ/ゴミ」: chọn một kiểu cho cả video (video 01 dùng ゴミ).
- Tên riêng viết katakana đúng chuẩn: ノーチラス, トライトン, ヴァンガード, タートル. Tên hạm: 「たいげい型」 (hiragana).
- Thuật ngữ tiếng Anh gọi theo cách người Nhật quen: ホットバンキング, シュノーケル, リチウムイオン電池.
- Kiểm tra từ đồng âm hay dùng nhầm khi gõ: 艦/館, 乗組員/乗り組み, 者/物 (本文は「艦」「乗組員」「もの」).
- Đơn vị và thời gian: 「七十日から九十日」 (không viết 70〜90日 trong thoại).
- Thoại có số/năm: **tạo bảng đọc riêng** (READ trong `giong.py`: 一九五五年 → せんきゅうひゃくごじゅうごねん) để máy đọc đúng; phụ đề giữ nguyên chữ gốc.

## 3. Phụ đề (khung hình)
- Tối đa **30 chữ mỗi dòng, tối đa 2 dòng**. Ưu tiên ngắt sau 、; nếu không có thì ngắt sau trợ từ (は, が, を, に, へ, で, と, も, の).
- **Cấm đầu dòng (行頭禁則)**: không để 。、」』）, chữ nhỏ (ゃゅょっぁぃぅぇぉ) hay ー ở đầu dòng. Đã cài trong `dung.py` (hàm `wrap`).
- Phụ đề = đúng chữ trong kịch bản (kể cả chữ Hán số), không tự viết lại.
- Chữ không có trong font YuGothB (ví dụ ⚡) sẽ thành ô vuông: thay bằng chữ thường.
- Mỗi cảnh ảnh AI gắn nhãn 「イメージ」; tư liệu thật gắn 「映像：米海軍（DVIDS）」 và ghi credit trong mô tả.

## 4. Quy trình kiểm tra mỗi video
1. Viết kịch bản → rà theo mục 1 và 2 → **nhờ người Nhật đọc** nếu có thể.
2. Mọi con số/năm/tên: tra nguồn (ghi trong file nguồn của kịch bản). Không có nguồn thì viết 「〜と言われています」 hoặc bỏ.
3. Tạo giọng → máy chép lại lời (faster-whisper) để dò câu đọc sai; câu sai thì đổi seed hoặc bảng READ.
4. Xem bảng khung hình (`dung.py --xem`): chữ tràn, hình sai, logo.
5. Ảnh/clip AI: xoá ngôi sao Gemini/Flow ở góc dưới phải (ảnh: `xoa_sao.py`; clip: mặt nạ trong `dung.py`).

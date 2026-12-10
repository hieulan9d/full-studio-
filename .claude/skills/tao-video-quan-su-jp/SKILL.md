---
name: tao-video-quan-su-jp
description: Làm video YouTube quân sự tiếng Nhật (giải thích 10-20 phút, giọng AI không lộ mặt, ảnh AI + clip AI + tư liệu thật public domain + sơ đồ động, phụ đề tiếng Nhật, nhạc nền) theo công thức kênh mẫu CD Media - Quân Sự để kiếm tiền. Dùng skill này mỗi khi người dùng nhắc video quân sự JP / kênh YouTube Nhật, tàu ngầm, vũ khí, trận đánh lịch sử, "mô phỏng CD Media", viết kịch bản tiếng Nhật cho kênh này, tạo giọng Voice Studio tiếng Nhật, tìm tư liệu thật DVIDS, xoá logo ngôi sao Gemini/Flow, chọn nhạc nền cho video quân sự, hoặc "làm video 02/03... như video 01", kể cả khi không gọi tên skill.
---

# Tạo video quân sự JP

Rút từ lần làm thật video 01 (tàu ngầm, 10,7 phút, 2026-12-09) trong `E:\antigravyti\làm youtube\quân sự(JP)\`. Mỗi video một thư mục `video-NN/` ở đó. Kênh nhắm khán giả Nhật để kiếm tiền; mô phỏng **công thức** của CD Media - Quân Sự, **không dịch, không dùng lại** kịch bản, hình, giọng của họ.

Tài liệu trong skill này: `references/` (văn phong, kênh mẫu, kịch bản video 01, nguồn tư liệu thật) và `mau-video-01/` (script đã chạy được; chép sang `video-NN/` rồi sửa, đừng sửa bản mẫu).

## Người dùng đã chốt
- Làm video tiếng Nhật, giọng AI **Voice Studio** (engine omnivoice, nhân bản từ `thu-giong/nam-tram.wav`). Đã cảnh báo trọng số omnivoice ghi không dùng thương mại; người dùng nói "ko sao hết".
- Ảnh: **Nano Banana 3** trên Flow. Video AI: **Flow Omni 1.2 Flash**, 16:9, 6 giây, từ ảnh. Muse (API ngoài) tối đa 10 giây.
- Xen **tư liệu thật** public domain (DVIDS, Hải quân Mỹ) với clip AI và ảnh AI; **xoá ngôi sao Gemini/Flow** ở góc dưới phải mọi ảnh và clip AI.
- Đồ hoạ **làm bằng code** (PIL + ffmpeg) cho nhanh, không dùng After Effects.
- Nhạc nền (chốt 2026-12-09): nguồn **YouTube Audio Library**, phong cách **hùng tráng kiểu phim tài liệu**. Xem mục 10.
- Không tải nhạc, công cụ hay mô hình ngoài khi chưa hỏi.

## Quy trình
Đọc `references/van-phong-ja.md` **trước khi viết** (các lỗi đã gặp). Đọc `memory/` của dự án nếu có.

### 1. Đề tài và nội dung từ trang mẫu
- Kênh mẫu: https://www.youtube.com/@CDMediaQuanSu/videos (khoảng 1,1 triệu đăng ký; trung vị ~208 nghìn view, ~16 phút/video). Số liệu và công thức tiêu đề: `references/kenh-mau-cdmedia.md`.
- Lấy từ trang mẫu: danh sách video và view (chọn đề tài đã chứng minh), công thức tiêu đề (Top 5 mạnh nhất / Tại sao không ai dám… / Điều gì xảy ra nếu… / Vì sao (nghịch lý)), cấu trúc kịch bản, bố cục thumbnail. Đọc phụ đề/lời của vài video để học cấu trúc, tốc độ nói (~190-226 từ Việt/phút), cách đặt nghịch lý. Dùng skill `agent-reach` cho YouTube.
- **Không** sao chép lời, hình, giọng. Mọi con số/năm/tên phải **tra nguồn riêng** (ghi vào file nguồn của kịch bản).
- Đề tài hợp thị trường Nhật: đối chiếu hạm tàu/vũ khí Nhật, trận lịch sử, bí mật hải quân Nhật. Tránh kiểu hàng loạt "日本最強" (ít view). 10 đề tài thử nằm trong file kênh mẫu mục 6.

### 2. Kịch bản
- Hai file: `kich-ban/NN-<ten>-vi.md` (tiếng Việt, tiêu đề, gợi ý hình từng phần, đóng gói) và `NN-<ten>-ja.txt` (lời đọc tiếng Nhật, 【1】…【10】 đánh dấu đoạn, không đọc). Mẫu: `references/01-tau-ngam-*`.
- Cấu trúc: mở bài 30-60 giây (con số hoặc nghịch lý + hứa giải đáp) → câu hỏi trung tâm → bối cảnh lịch sử → 3-5 ý → kết (câu hỏi cho người xem, mời bình luận/đăng ký, chào).
- Văn phong, chính tả, số, phụ đề: **bắt buộc theo `references/van-phong-ja.md`**. Chỗ chưa chắc nguồn dùng 「〜と言われています」.
- **Dừng cho người dùng duyệt kịch bản** trước khi tạo giọng và hình. Nếu được, nhờ người Nhật đọc.
- Tiêu đề không khẳng định tuyệt đối khi thực tế có ngoại lệ (video 01 tránh "không bao giờ quá 90 ngày" vì có chuyến 204 ngày).

### 3. Giọng (Voice Studio, cổng 3900)
Mẫu: `mau-video-01/giong.py`. Tách kịch bản thành câu theo 。, mỗi câu một file wav trong `giong/`, tên có hash nên chạy lại chỉ tạo câu còn thiếu/đã đổi. Gọi `POST http://127.0.0.1:3900/generate` (multipart: text, language=ja, ref_text, seed, engine=omnivoice, ref_audio).
- **Bảng READ**: số, năm, đơn vị đổi sang hiragana trước khi gửi máy đọc (一九五五年 → せんきゅうひゃくごじゅうごねん); phụ đề giữ chữ gốc.
- Câu đọc sai thì đổi seed (bảng SEED theo chỉ số câu) hoặc thêm vào READ.
- **Luôn kiểm bằng faster-whisper**: chép lại lời từ wav, so với kịch bản, sửa câu sai.
- Chỉ dùng giọng đã thử trong `thu-giong/` (nam-tram, nu-diem-tinh).

### 4. Phân cảnh
Mẫu: `mau-video-01/phan_canh.py`. `SHOTS` = (câu bắt đầu, hình, chữ nhấn); cảnh kéo dài tới câu bắt đầu của cảnh sau. Hình: `ai:<mã>` ảnh AI, `do:<tên>` sơ đồ vẽ bằng code (`so_do.py`). `KLIP` (`klip.py`) thay một số cảnh bằng clip (`real` = tư liệu thật, `ai` = clip AI). Cứ 1-2 câu đổi một cảnh; video 01 có 106 cảnh, 13 sơ đồ, 15 clip AI, 8 clip thật. `PROMPTS` + `STYLE` là prompt ảnh.

### 5. Ảnh AI (Nano Banana 3)
- Prompt kết bằng `STYLE`: điện ảnh chân thực, tông xanh navy + hổ phách, 16:9, **không chữ, số, logo, cờ, phù hiệu, máu**, chừa 1/5 đáy khung tối cho phụ đề. Người trong ảnh luôn ghi "adult".
- Cách tạo hiện hành theo `CLAUDE.md` của Full Studio: AI tạo **trực tiếp trên Brave** bằng `node canvas/desktop/flow-cli.js --make-image --model "Nano Banana 3" --aspect 16:9 --prompt-file … --name <mã>` (mục 6.1b `HUONG-DAN-AI.md`), nhiều tài khoản chạy song song. `mau-video-01/anh.py` là cách cũ qua canvas (đợt 8-10 ảnh, ~4 ảnh/phút với 2 tài khoản); giữ để tham khảo.
- Ảnh gốc ở `anh/`, bản đã xoá logo ở `anh-sach/`.

### 6. Xoá logo ngôi sao Gemini/Flow
- **Ảnh** (2720×1530): `mau-video-01/xoa_sao.py`. Mặt nạ lấy từ một ảnh nền tối (template), tìm ngôi sao ở hộp (W-340, H-340)-(W-160, H-160), chấm độ sáng sao so với vòng quanh (>6 là có sao) rồi `cv2.inpaint` TELEA. Ảnh kích thước khác thì bỏ qua và báo.
- **Clip AI** (1280×720): mặt nạ nằm trong `dung.py` (`_star_mask`, hộp 1126,566-1194,634, lấy từ một khung của clip nền tối) và inpaint từng khung khi dựng. Kích thước/vị trí đổi thì chỉnh hộp.
- Luôn kiểm `dung.py --xem` (bảng khung hình) xem còn sót sao ở góc phải dưới không.

### 7. Video AI
Mẫu: `mau-video-01/video_ai.py`: từ ảnh `anh-sach/<mã>.jpg` → clip 6 giây, prompt mô tả chuyển động nhẹ + đuôi ` Photorealistic, cinematic, natural subtle motion, no text, no subtitles, no logos.` Chạy cửa sổ 3 clip một lúc, lỗi thử lại 1 lần. Chọn cảnh có chuyển động tự nhiên (hơi nước, kim đồng hồ, sóng, ánh lò phản ứng), không cảnh người nói/mặt cận.
- Model Flow nay tên `flow::flow-omni-1.2-flash` (tên cũ `flow-omni-flash` đã được canvas nhận lại, ngày 2026-12-09).
- Tạo trực tiếp trên Brave bằng `flow-cli.js` (không `--make-image`) hoặc qua canvas như mẫu; theo `CLAUDE.md` mục nguồn tạo ảnh/video.

### 8. Tư liệu thật
- Nguồn dùng được: **DVIDS (dvidshub.net)**, Hải quân/Bộ Quốc phòng Mỹ, mỗi trang clip ghi **PUBLIC DOMAIN**; kiểm từng clip và ghi ngày kiểm trong `tu-lieu-that/NGUON.txt` (mẫu: `references/nguon-tu-lieu-that-dvids.txt`).
- Chỉ dùng ảnh/video có quyền dùng rõ ràng. Không lấy từ video của kênh khác.
- Gắn nhãn trên hình 「映像：米海軍（DVIDS）」 và ghi "Video: U.S. Navy / DVIDS. Việc dùng không hàm ý Bộ Quốc phòng ủng hộ." vào mô tả. Clip AI và ảnh AI gắn 「イメージ」.
- Cảnh dùng clip thật khai báo trong `KLIP` kèm giây bắt đầu. Clip thật nặng (6 clip ≈ 700 MB), để ngoài git.

### 9. Dựng
Mẫu: `mau-video-01/dung.py` (1920×1080, 30 fps, render song song đoạn 30 giây rồi ghép).
- Ảnh tĩnh có zoom/pan nhẹ (Ken Burns), chuyển cảnh mờ 0,4 giây, bóng tối dải đáy.
- **Chữ nhấn**: dòng lớn vàng (hoặc đỏ nếu bắt đầu bằng ×) + dòng nhỏ trắng, hiện sau 0,25 giây.
- **Phụ đề**: trắng, viền xanh tối, đáy khung; **tối đa 30 chữ × 2 dòng**, ngắt sau 、 hoặc trợ từ, **cấm 行頭禁則** (hàm `wrap`); phụ đề = đúng chữ kịch bản. Font `YuGothB`; chữ không có trong font (⚡) sẽ thành ô vuông.
- Nhịp: 0,3 giây giữa câu, 0,8 giây giữa đoạn, đuôi 6 giây.
- Âm: loudnorm -15 LUFS, AAC 192k, 48 kHz. `python dung.py --xem` xuất `kiem-khung.jpg` (mỗi cảnh một khung) để kiểm chữ tràn, hình sai, logo; sau đó `python dung.py`.

### 10. Nhạc nền
**Đã chốt:** nguồn YouTube Audio Library, phong cách hùng tráng kiểu phim tài liệu. **Chưa có code mix và chưa dựng thử** (video 01 chưa có nhạc).
- Quy ước đề xuất (người dùng chưa duyệt chi tiết, chỉnh khi nghe thử):
  - Người dùng tải tay vài bài từ YouTube Studio > Audio Library vào `nhac/` (lọc hợp "Cinematic", "Dramatic", không cần ghi công nếu bài ghi vậy). AI **không tải nhạc** khi chưa hỏi. Chỉ rõ bài nào cần ghi nguồn trong mô tả.
  - Hùng tráng suốt 15 phút dễ mỏi tai: dùng bài hùng tráng ở **mở đầu và cao trào**, bài nền nhẹ hơn (cùng phong cách, ít trống) ở phần giải thích; đổi bài theo đoạn 【n】, chồng mờ 2 giây.
  - Mức nhạc ~ **-22 đến -26 dB dưới giọng**, kèm sidechain hạ nhạc khi có lời (`sidechaincompress` của ffmpeg), nâng nhẹ ở đuôi 6 giây cuối.
  - Cần thêm bước `build_music()` vào `dung.py` (mix trước loudnorm) và `nhac/INDEX.md` ghi bài, đoạn dùng, nguồn/ghi công. Làm lần đầu thì tạo và cập nhật mục này.
- Rủi ro bản quyền: không dùng nhạc từ nguồn khác khi chưa kiểm giấy phép; nhạc Mixkit/Pixabay có thể bị Content ID nhận nhầm.

### 11. Đóng gói và đăng
Mẫu: `mau-video-01/mo-ta-dang.txt`.
- Tiêu đề tiếng Nhật theo công thức nghịch lý + một tiêu đề thử A/B; thumbnail: **một vật thể chính rõ nét, một dòng chữ vàng viết hoa 5-8 từ**, nền tối.
- Mô tả: 2-3 dòng tóm tắt, **cảnh báo AI** ("映像の多くはAIで生成したイメージです", "ナレーションはAI音声です"), danh sách nguồn tham khảo có link, hashtag, tag.
- Khi tải lên: mục **"Nội dung bị thay đổi hoặc tổng hợp" chọn CÓ**; không dành cho trẻ em; ngôn ngữ video tiếng Nhật; ghi credit DVIDS và nguồn nhạc.

## Kiểm trước khi giao
1. Kịch bản qua danh sách `references/van-phong-ja.md` mục 1-2; mọi số/năm có nguồn.
2. Giọng đã chạy whisper đối chiếu; câu sai đã sửa.
3. `dung.py --xem`: không chữ tràn, không dòng bắt đầu bằng 。、」, không còn ngôi sao, nhãn イメージ / DVIDS đúng chỗ.
4. Không máu, không cờ/phù hiệu thật, không khẳng định tin chưa kiểm chứng (YouTube hạn chế quảng cáo nội dung kích động hoặc đẫm máu).
5. Mô tả có đủ cảnh báo AI, nguồn, credit; cờ "nội dung tổng hợp" khi tải lên.
6. Ghi lại vào `memory/` (hoặc memory dự án): thời lượng, lỗi mới gặp, lời người dùng khen/chê.

## Rủi ro kiếm tiền cần nhớ
YouTube không trả tiền cho nội dung sản xuất hàng loạt, lặp lại, hoặc dùng lại của người khác: mỗi video cần kịch bản tự viết, nguồn riêng và giá trị biên tập riêng (sơ đồ, số liệu có nguồn).

## Bẫy đã gặp
- Node "Xuất file" của canvas chỉ chạy khi nằm trong khung nhìn; canvas hàng trăm node thì kẹt. Giữ canvas nhỏ, xoá node đã lưu rồi mới xuất tiếp.
- Node video cũ mang tên model `flow-omni-flash` làm canvas mở bảng Cài đặt thay vì tạo (đã sửa 2026-12-09); nếu gặp lại, đổi model node sang `flow::flow-omni-1.2-flash`.
- Phụ đề ngắt bằng cách chia đôi ký tự làm dòng bắt đầu bằng dấu câu; dùng `wrap` có 行頭禁則.
- Dùng nhầm từ (置き場所 cho rác thay vì 行き場), câu lý do thiếu chủ ngữ, trộn thể thường và です・ます: xem `van-phong-ja.md`.

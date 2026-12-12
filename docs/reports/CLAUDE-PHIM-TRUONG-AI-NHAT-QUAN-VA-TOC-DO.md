# Giao Claude triển khai Phim trường AI trong Infinity Studio

## 1. Nhiệm vụ

Hãy đọc mã hiện tại, triển khai và kiểm thử thay đổi cho plugin `ai-set:studio`. Mục tiêu là giữ nguyên căn nhà khi đổi góc máy hoặc chuyển cảnh, đồng thời giảm thời gian chờ và số lần sinh lại ảnh, video. Làm trước các mục P0 và P1 bên dưới. Báo rõ phần nào đã kiểm chứng bằng dữ liệu thật, phần nào mới kiểm bằng giả lập.

**Quyết định thiết kế quan trọng nhất** — Mỗi khu vực cần một ảnh bối cảnh chuẩn có thể dùng lại. Các góc cùng nhìn thấy một phần căn nhà phải chia sẻ bằng chứng hình ảnh về phần đó. Chỉ chạy song song những tác vụ đã đủ ảnh tham chiếu. Khi có lỗi, giữ lại kết quả tốt và chạy lại đúng phần bị ảnh hưởng.

Đọc trước `docs/ai/HUONG-DAN-AI.md`, `canvas/CLAUDE.md` mục 8.3, `canvas/app/AGENTS.md` và các báo cáo trong `docs/team-ra-soat-canvas/`, `docs/team-sua-loi-cao/`. Kiểm tra Git, kể cả tệp chưa được theo dõi. Giữ nguyên thay đổi đang làm dở. Không ghi đè tài nguyên gốc. Chưa có yêu cầu chạy sinh media trả phí cho đợt này. Dùng dữ liệu có sẵn và mô phỏng provider trước.

## 2. Ca tái hiện có sẵn trên máy

Thư mục gốc `E:\XUAT-VIDEO\AI\`. Dự án `projects\vo-chong-cai-nhau\`, ngày 11/12/2026.

| Tài nguyên tương đối từ thư mục gốc | Cách dùng |
|---|---|
| `vcc_map.png` | Mặt bằng gốc dạng ảnh phối cảnh nhìn từ trên xuống |
| `projects/vo-chong-cai-nhau/khong-gian-va-kich-ban.md` | Sơ đồ, nhân vật, 8 cảnh. Mục 4 ghi các điều chỉnh sau khi có bản đồ |
| `projects/vo-chong-cai-nhau/frames/`, `khung-chot/`, `video/` trong cùng dự án | Đọc prompt gốc, prompt sửa ảnh và ảnh tham chiếu. Chú ý `frames/e6b.txt` |
| `vcc_f1b.png`, `vcc_f2c.png`, `vcc_f3b.png`, `vcc_f5b.png`, `vcc_f6c.png`, `vcc_f7.png` | So sánh các ảnh đầu vào với bản đồ và với nhau |
| `vcc_s5b.mp4`, `vcc_s6.mp4`, `vcc_s7.mp4` | Theo dõi lúc máy qua vòm và lúc chuyển từ toàn sang cận |
| `vo-chong-cai-nhau_v3.mp4`, `projects/vo-chong-cai-nhau/dung.sh` | Bản dựng khoảng 50 giây và danh sách điểm cắt. Đọc script để đối chiếu, không chạy đè bản dựng |

**Lỗi dùng để nghiệm thu** — Khoảng 00:22–00:28, khi Lan đi tới cửa phòng ngủ, có tranh trên tường phía trên sofa. Khoảng 00:34–00:38, khi Minh ngồi xuống, cùng vùng tường đó lại trống. Khoảng 00:39 chuyển sang cận Minh, kiểm tra tiếp quan hệ sofa, cửa và đèn. Ở bếp, đối chiếu túi kem trên bàn giữa các ảnh 1b, 5b và 6c. Kiểm tra xem có hành động nào giải thích thay đổi hay không.

**Tránh kết luận sai** — Quay ngược có thể đảo trái/phải. Cửa ngoài khung hoặc khuất sau tường không phải cửa bị mất. Prompt sửa ảnh 6 đã chủ động giấu cửa sau tường bếp. Chỉ so sánh vật thể khi nhìn thấy cùng vùng không gian. Chưa có nhật ký đầy đủ để khẳng định tất cả các cảnh trên được sinh trực tiếp qua plugin. Dùng chúng làm ca kiểm thử, không quy mọi lỗi cho một hàm.

## 3. Điểm cần kiểm tra trong mã

Thư mục `canvas/app/plugins/canvas/ai-set/src/`.

| Tệp / hàm | Hành vi cần xử lý |
|---|---|
| `types.ts` | Camera có ID hiển thị, tọa độ, yaw, FOV, pitch, action và generatedNodeId. Cần phân biệt định danh ổn định, phiên bản đầu vào và ảnh đã tạo |
| `studio-modal.tsx` | Đổi thứ tự đang đánh lại C1…Cn. Kéo camera có thể giữ liên kết ảnh cũ. Kiểm tra cả nút sinh một góc và sinh tất cả |
| `spatial.ts` | Kiểm tra cách tính hướng, mô tả vật thể nhìn thấy, prompt camera và từng chặng. Góc gần nhau trên bản đồ chưa chứng minh nhìn xuyên được tường |
| `media.ts → generateParallelCameraViews` | Hiện gửi bản đồ sạch, bản đồ có nón camera và nhân vật tùy chọn cho từng góc độc lập. Giữ ưu điểm của Promise.allSettled khi một góc lỗi |
| `media.ts → resolveOrderedCameraViewNodes` | Bỏ qua góc thiếu rồi bổ sung ảnh hạ nguồn theo tọa độ node có thể làm sai thứ tự, đặc biệt khi thiếu C1 |
| `media.ts → generateStoryboardSheet` | Đang gọi model vẽ lại từ bản đồ và tuyến máy. Bản xem nhanh nên dùng trực tiếp ảnh góc hiện có |
| `media.ts → spawnFollowOneTakeVideo` | Lấy frameNodes[0]. Phải kiểm tra đúng camera khởi đầu. Prompt mặc định có NO_TALK_SUFFIX, cần giữ thoại khi cảnh có thoại |
| `index.tsx` | Đồng bộ nút nhanh, modal và aiSetRequest. Kiểm tra điều kiện ngoài đang ẩn nút Follow khi chỉ có một ảnh và chưa có hai video chặng |

Đọc thêm `canvas/app/web/src/pages/canvas/hooks/use-plugin-host.tsx` để hiểu cập nhật node, thứ tự tham chiếu và dữ liệu lưu thực tế. Xác minh khả năng từng provider trước khi thiết kế cách truyền ảnh. Không giả định Flow và Muse hỗ trợ cùng chế độ.

## 4. P0 — Chọn đúng ảnh và loại bỏ công việc thừa

### 4.1. Ràng buộc ảnh với đúng camera

- Tách định danh ổn định của camera khỏi nhãn C1, C2… Khi kéo đổi thứ tự, ảnh đi cùng camera. Khi nhân bản, cấp định danh mới.
- Trả kết quả theo từng vị trí camera, gồm ảnh hợp lệ, thiếu, lỗi hoặc đã cũ. Không tự điền bằng ảnh bất kỳ dựa trên vị trí node trên Canvas.
- Follow chỉ chạy với ảnh của điểm bắt đầu đã chọn. Thiếu C1 nhưng có C2 thì báo thiếu C1. Relay thiếu C2 thì không tự nối C1 → C3. Cho phép người dùng chọn lại tuyến một cách rõ ràng.
- Với mỗi lần chạy, chụp lại phiên bản đầu vào và requestId. Nếu người dùng đổi góc trong khi chờ, kết quả cũ có thể lưu thành phiên bản trước nhưng không được thay ảnh hiện hành. Luôn giữ ảnh tốt nếu lần sinh lại thất bại.

### 4.2. Đồng nhất hình học

- Dùng chung một phép đổi tọa độ cho giao diện, nón gửi model, hướng tự đặt và mô tả hướng trong prompt. Với tọa độ chuẩn hóa trên ảnh W × H, tính hướng ảnh bằng `vectorToYaw((x2-x1)*W, (y2-y1)*H)`. Nếu đã là pixel thì không nhân lần hai.
- Kiểm tra `autoYaw` khi thêm camera và phép tính hướng tới camera lân cận. Thử bản đồ 16:9, 9:16, 1:1 và thao tác kéo trực tiếp. Ví dụ đi từ (0,0) tới (1,1) trên ảnh 16:9 phải ra khoảng 119,36° theo quy ước Bắc 0°, Đông 90°.
- Đây là hướng trên ảnh. Ảnh phối cảnh nghiêng chưa cho biết chính xác khoảng cách và góc ngoài đời. Không tự suy ra phòng phía sau tường luôn nhìn thấy được.

### 4.3. Dùng lại kết quả và đo tốc độ

- Phân biệt nền trống, ảnh có diễn viên, storyboard và video. Lưu khóa đầu vào theo từng loại. Nền phụ thuộc bản đồ, phiên bản ảnh chuẩn liên quan, camera, prompt nền, model và thông số ảnh. Ảnh diễn phụ thuộc thêm vào nền, nhân vật, tư thế và đạo cụ. Video phụ thuộc ảnh thực dùng, lời thoại, chuyển động, trạng thái đầu/cuối và cấu hình video.
- Dùng ID nội dung hoặc mã băm ổn định tính một lần khi nhập/thay ảnh. Không băm lại chuỗi base64 mỗi lần kéo chuột. Ưu tiên kho ảnh hiện có, chỉ lưu tham chiếu và thông tin phiên bản trong metadata.
- Khi bấm sinh lại cùng đầu vào, tái dùng kết quả còn truy cập được. Gộp yêu cầu trùng đang chạy. Cung cấp nút **Tạo biến thể mới** để chủ động bỏ qua bộ nhớ đệm. Đổi lời thoại không sinh lại nền. Đổi camera chỉ đánh dấu các kết quả phụ thuộc vào camera đó.
- Giải mã và chuẩn hóa bản đồ một lần cho mỗi phiên bản. Trong lúc kéo chỉ cập nhật lớp hiển thị nhẹ. Hoàn tất thao tác mới ghi thay đổi nặng. Không tự gọi AI khi kéo.
- Đo riêng thời gian chuẩn bị, chờ provider, nhận ảnh đầu tiên, hoàn tất cả lô, số yêu cầu, số lần dùng lại và số lần thử lại. Không tự tăng giới hạn đồng thời hoặc thay chính sách timeout/retry. Nếu cần thay, làm theo AGENTS.md.

## 5. P1 — Khóa bối cảnh theo khu vực và dựng cảnh nhanh

### 5.1. Tạo bộ ảnh chuẩn tối thiểu

Cho phép chọn ảnh có sẵn trên Canvas hoặc trích khung từ video đã chốt. Chỉ tạo nền mới khi chưa có ảnh phù hợp. Với ca mẫu, bắt đầu từ hai hướng quan trọng nhất.

1. **Bếp nhìn qua vòm** — giữ vị trí tủ, bàn, đèn, cửa sổ, hình dạng vòm và phần phòng khách nhìn thấy.
2. **Phòng khách nhìn về sofa và cửa** — giữ cửa một cánh bên phải sofa khi nhìn về Đông, đèn ở đầu trái, trạng thái tranh trên tường, khoảng cách cửa với sofa.

Ảnh chuẩn cần có khu vực, hướng nhìn, vật thể nhìn thấy, ảnh nguồn và phiên bản. Cho phép người dùng chốt ảnh, sửa mô tả hoặc thay ảnh. Không lấy ảnh vừa sinh chưa kiểm tra làm chuẩn chung cho mọi góc. Nếu hai ảnh chuẩn mâu thuẫn, hiển thị cạnh nhau để chọn trước khi truyền sai lệch sang cảnh khác.

Phân biệt **cấu trúc cố định** như vị trí cửa với **trạng thái theo cảnh** như cửa mở/đóng, túi xách, điện thoại, cà vạt, người đang ở phòng nào. Giữ trạng thái cuối cảnh trước làm đầu vào cho cảnh sau, cho phép thay đổi có chủ đích. Chỉnh sửa một mốc chỉ ảnh hưởng các cảnh phụ thuộc sau mốc đó.

### 5.2. Chọn đường tạo ảnh nhanh nhất

| Tình huống | Cách xử lý ưu tiên |
|---|---|
| Cùng máy, cùng bố cục | Tái dùng ảnh nền hoặc khung đã duyệt. Nếu provider hỗ trợ sửa vùng, chỉ sửa nhân vật và đạo cụ cần đổi |
| Cận từ cùng hướng | Cắt khung từ ảnh/video đủ độ phân giải. Chỉ sinh thêm khi cần chi tiết hoặc thay góc thật |
| Góc mới có vùng nhìn chung | Dùng ảnh chuẩn gần hướng nhất, bản đồ, hướng camera và nhân vật theo khả năng provider. Ghi rõ ảnh nào quy định bố cục, ảnh nào quy định danh tính |
| Góc ngược, vùng chưa từng thấy | Tạo hoặc chọn một ảnh chuẩn mới cho hướng đó. Không lật ngang ảnh cũ để giả góc ngược |
| Chuyển phòng | Kiểm tra cùng cửa từ hai phía, vị trí vật thể ở phòng đích và hướng di chuyển. Chỉ phụ thuộc vào khung video trước khi thực sự cần thông tin mới |

Đảm bảo thứ tự ảnh và mô tả trong prompt luôn khớp sau khi thêm/bớt tham chiếu. Nếu vượt khả năng model, báo rõ ảnh nào bị loại và lý do. Không âm thầm mất nhân vật hoặc ảnh chuẩn. Không hứa giữ nguyên pixel khi provider chỉ hỗ trợ sinh lại toàn ảnh.

### 5.3. Chạy song song theo quan hệ phụ thuộc

1. Nạp bản đồ, ảnh đã chốt và tra bộ nhớ đệm cục bộ.
2. Chuẩn bị song song các nền độc lập còn thiếu. Nếu nền đã chốt, đưa ngay các góc phụ thuộc vào hàng chạy.
3. Chạy song song các góc có đủ dữ liệu. Hiện từng kết quả ngay khi xong, không để góc chậm nhất giữ toàn bộ giao diện. Giữ tổng kết thành công/lỗi theo camera sau khi cả lô kết thúc.
4. Cho phép thử lại từng góc lỗi. Không chạy lại các góc đã đạt. Không ép toàn bộ cảnh chạy tuần tự, cũng không khởi chạy cảnh phụ thuộc khi ảnh chuẩn chưa sẵn sàng.
5. Tạo **Xem nhanh** bằng lưới ảnh/khung đã có, ghi số cảnh, thời lượng, hành động và cảnh báo thiếu ảnh. Không gọi model. Giữ **Vẽ storyboard AI** thành tùy chọn riêng có ghi rõ sử dụng model ảnh.

### 5.4. Áp dụng cho video mẫu của người dùng

- Cảnh 1–4 dùng chung nền bếp. Cảnh 2 và 4 cùng góc Minh có thể dùng lại bố cục. Cảnh 3 nhìn ngược cần kiểm tra đúng các vật ở phía đối diện.
- Cảnh 5 và 6 dùng chung chuẩn cho cửa vòm và phòng khách. Với Follow chỉ hỗ trợ khung đầu, ưu tiên làm đúng phần phòng khách nhìn qua vòm ngay trong ảnh đầu. Nếu đích bị khuất, kiểm tra khung khi máy qua cửa trước khi dùng nó cho cảnh sau. Không tuyên bố prompt có thể khóa tuyệt đối vùng chưa thấy.
- Cảnh 7 thử cắt cận từ cuối cảnh 6 trước. Nếu cần sinh mới, dùng chính khung đó làm tham chiếu. Cảnh 8 đối chiếu mặt trong cửa với hướng bản lề, tay nắm và tình trạng cửa ở cuối cảnh 5.
- Giữ chế độ Follow, Relay và Ingredients hiện có. Không ép hai ảnh đầu/cuối không khớp vào cùng chặng. Với cảnh thoại, không tự nối chỉ dẫn cấm nói. Với cảnh im lặng, giữ tùy chọn im lặng.

## 6. Kiểm tra và tiêu chí nghiệm thu

Chạy cùng ca thử trên luồng giao diện và aiSetRequest. Tách kết quả kiểm thử logic khỏi chất lượng ảnh sinh thật.

| Ca kiểm tra | Kết quả yêu cầu |
|---|---|
| Chỉ có đúng C1 | Follow dùng được ở bảng điều khiển và nút nhanh |
| C1 lỗi, C2 thành công | Không tạo Follow nhầm từ C2. Có thể thử lại riêng C1 |
| C1 và C3 có ảnh, thiếu C2 | Không tự nối qua C2. Di chuyển node trên Canvas không đổi thứ tự cảnh |
| Kéo camera khi ảnh cũ đang sinh | Kết quả đến muộn không ghi đè phiên bản mới |
| Bấm hai lần khi đang sinh | Một yêu cầu thực cho mỗi đầu vào giống nhau |
| Mở lại dự án rồi sinh tất cả, không đổi đầu vào | Không gọi sinh lại các ảnh hợp lệ đã lưu. Ảnh mất tệp được báo thiếu |
| Đổi thoại hoặc đổi một camera | Đổi thoại không sinh nền. Đổi một camera độc lập không sinh lại các góc khác |
| Một góc chậm, một góc lỗi | Góc thành công hiển thị sớm, vẫn còn khi lô kết thúc |
| Xem nhanh, sắp xếp lại cảnh | Không gọi model ảnh/video |
| So sánh cảnh 5 → 6 → 7 | Cùng trạng thái tranh, sofa, đèn và cửa khi cùng nhìn thấy. Không đánh lỗi vùng khuất |
| Đổi provider, đổi dự án | Không dùng nhầm tài nguyên, model hoặc trạng thái của dự án khác |

**Đo trước và sau** trên cùng máy, cùng dữ liệu và cùng độ trễ giả lập. Ghi ba lượt chạy gồm lần đầu, lần lặp không đổi, lần chỉ sửa một góc. Báo thời gian tới ảnh đầu, tổng thời gian, số lời gọi ảnh/video và số ảnh được dùng lại. Nếu chưa đo thực tế, không công bố phần trăm tăng tốc. Khi chưa chạy model thật, ghi rõ chất lượng hình ảnh mới chưa được xác nhận.

## 7. Bàn giao

- Liệt kê tệp đã sửa, thay đổi hành vi UI và lệnh AI. Cập nhật hướng dẫn sử dụng liên quan khi thay đổi giao diện hoặc schema.
- Báo kết quả từng ca kiểm tra, bảng đo trước/sau, cách tái hiện và phần còn hạn chế. Không sửa phim mẫu để che lỗi.
- Chưa cần viết lại Director Desk, dựng hệ 3D toàn căn nhà hoặc bắt buộc gọi thêm model thị giác cho mọi góc. Nếu sau P0/P1 vẫn sai hình học, đề xuất riêng thử nghiệm dựng khối tường, cửa và camera 3D cho một phòng. Đánh giá bằng cùng bộ cảnh trước khi mở rộng.

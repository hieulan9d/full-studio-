# Thử node Phim trường AI (`ai-set:studio`) — 2026-12-14

Canvas: "Infinite Canvas 11" (`Y3ndA4CQAU40FA6A0OCJ8`). Kênh: Flow. Ảnh Flow miễn phí; video chỉ chạy khi người dùng duyệt.

## Kịch bản thử: "Chìa khoá"
Căn hộ nhỏ. Anh Minh (30 tuổi, áo sơ mi xanh than, quần kaki be) đi làm về, không tìm thấy chìa khoá xe.
1. **C1 lối vào** (đứng ở hành lang cửa chính, nhìn Bắc vào phòng khách): Minh vừa bước vào, tay lục túi quần. Thoại: "Minh: Ơ, chìa khoá đâu rồi?"
2. **C2 phòng khách** (giữa phòng khách, nhìn Đông về cửa thông sang bếp): Minh cúi tìm dưới gối sofa.
3. **C3 bếp** (trong bếp, nhìn Bắc về quầy bếp): chùm chìa khoá nằm trên quầy cạnh ấm nước; Minh thở phào.

Bản đồ (Bắc ở trên): hành lang lối vào ở phía Nam, cửa chính trên tường Nam. Phòng khách ở phía Tây Bắc. Bếp ở phía Đông Bắc, nối với phòng khách bằng ô cửa mở không cánh trên tường Đông của phòng khách.

**Cấu trúc cố định (`fixedStructure`):**
- Cửa chính gỗ trắng, tay nắm bên phải khi nhìn từ trong.
- Phòng khách: sofa xanh rêu áp tường Tây, tivi trên kệ gỗ óc chó áp tường Bắc, cửa sổ lớn tường Bắc bên trái tivi, ô cửa mở sang bếp ở tường Đông, thảm tròn màu kem.
- Bếp: quầy bếp trắng áp tường Bắc, ấm nước inox trên quầy, tủ lạnh bạc ở góc Đông Bắc.
- Không có tranh trên tường.

## Bảng kiểm chức năng
| # | Thử gì | Cách làm | Mong đợi |
|---|---|---|---|
| T1 | Node tự tạo bản đồ từ `mapPrompt` | node trống + `mapPrompt` | có node bản đồ nối vào node, `mapReady` |
| T2 | Sinh song song 3 góc có nhân vật | nối ảnh nhân vật, `cameras` C1..C3, `generateViews` | 3 `ok`, `requests` 3, có `metrics` |
| T3 | Dùng lại theo khoá | gửi lại y hệt (giữ `uid`) | 3 `reused`, `requests` 0 |
| T4 | Đổi thoại không làm ảnh cũ | sửa `dialogue` C1 | 3 `reused` |
| T5 | Đổi hướng chỉ sinh lại góc đó | C2 yaw 90 → 60 | C2 `ok` mới, C1 C3 `reused`, ảnh cũ C2 vào `previousViewNodeIds` |
| T6 | Xem nhanh không tốn model | `quickView` | có `quickViewNodeId`, `requests` 0 |
| T7 | Ảnh chuẩn khu vực | `canonicalRefNodeIds` = ảnh C2, tiêu đề "phong-khach" | C2 thành cũ và sinh lại có ảnh chuẩn; ghi lại hướng ảnh chuẩn được lưu |
| T8 | QC nhất quán | đối chiếu bảng trên | phòng khách thấy từ C1 khớp C2; bếp thấy qua ô cửa ở C2 khớp C3 |
| T9 | (cần duyệt, tốn điểm) Video one-take đi theo | `createFollowVideo`, 12 s | 1 video, không cắt; gửi lại không tạo thêm |
| T10 | (cùng đợt T9) Thiếu ảnh điểm đầu | `followStartCameraId` camera chưa có ảnh | báo "Thiếu ảnh C#", không tạo video |

## Kết quả (chạy 14/12, Flow nano-banana-3, ảnh miễn phí, chưa chạy video)

| # | Kết quả | Số đo / ghi chú |
|---|---|---|
| T1 | ĐẠT có lỗi | Bản đồ ra sau ~44 s, tự nối vào node. Nhưng prompt bản đồ của plugin ("~80° overhead") cho ảnh **nghiêng 45° kiểu isometric**, toạ độ và yaw trên bản đồ đó sai. Phải tự viết `mapPrompt` "STRICT ORTHOGRAPHIC TOP-DOWN… NOT isometric" (T1b) mới ra mặt bằng thẳng |
| T2 | ĐẠT | 3 góc song song: `requests 3`, `totalMs 180 s`, ảnh đầu tiên sau 141 s, `prepMs 8` |
| T3 | ĐẠT | Gửi lại y hệt: 3 `reused`, `requests 0`, `totalMs 12 ms` |
| T4 | ĐẠT | Đổi thoại C1: C1 vẫn `reused` |
| T5 | ĐẠT | C2 yaw 80→60: chỉ C2 sinh lại (`requests 1`, `reused 2`, 165 s). Ảnh mới **ghi đè tại chỗ** cùng nodeId, không giữ bản cũ trên canvas (file gốc vẫn còn ở `E:\XUAT-VIDEO\AI`) |
| T6 | ĐẠT | `quickView`: ra lưới 3 cảnh trong ~2 s, có `quickViewNodeId`, không gọi model. Kết quả không có `metrics` |
| T7 | **LỖI NẶNG (ngắt quãng)** | Thêm ảnh chuẩn phòng khách → Flow nhận 4 ảnh tham chiếu và **trả về chính ảnh "bản đồ có nón camera"** (jpg 1440×810) thay cho ảnh góc máy; plugin nhận là C2 `ok`. Lặp lại (T7b, `newVariant`) thì ra ảnh đúng, rất khớp ảnh chuẩn. Nguyên nhân: `desktop/flow-page-driver.js` hàm `poll` (ảnh) coi **mọi ảnh mới xuất hiện so với baseline** là kết quả; ảnh tham chiếu tải lên muộn bị nhặt nhầm. Plugin cũng không kiểm ảnh trả về có trùng ảnh tham chiếu không |
| T7 phụ | Bẫy | Ảnh chuẩn thêm qua `canonicalRefNodeIds` luôn lưu `facingYaw: 0` và `zone` = nguyên tiêu đề node. Ở đây chạy được vì C2 yaw 60 (lệch ≤ 90) và tên camera chứa "Phòng khách"; camera phòng khách nhìn Nam (yaw 180) sẽ **không** nhận ảnh chuẩn. Ảnh sinh từ canvas có tiêu đề kiểu "【Text 1】 Image 1…", phải đổi tên node trước |
| T7b | Bẫy | Gửi `aiSetRequest` chỉ có 1 camera thì plugin **xoá các camera còn lại** khỏi node (C2 bị đánh lại thành C1). Gửi lại đủ 3 camera thì C1, C3 **bị sinh lại** chứ không dùng lại ảnh cũ, và plugin **bỏ `uid` mình gửi**, cấp `uid` mới (`cam-lauetp` → `cam-eg8kkl`): `uid` trong request chỉ được giữ khi camera đó còn trên node |
| T8 | ĐẠT | Đối chiếu ảnh: phòng khách thấy từ C1 khớp C2 (sofa tường Tây, tivi kệ óc chó tường Bắc, cửa sổ trái tivi, thảm tròn, bàn tròn); bếp thấy qua ô cửa ở C2 khớp C3 (cửa sổ, ấm, tủ lạnh góc Đông Bắc). Lệch nhỏ: lò nướng có ở cả C2, C3 dù không ghi trong `fixedStructure` (nhất quán với nhau); C1 cho Minh đứng hẳn trong phòng khách thay vì ở hành lang |
| T9, T10 | Chưa chạy | Tốn điểm video, chờ người dùng duyệt |

Lỗi khác ghi nhận:
- Node bản đồ, ảnh góc máy, lưới xem nhanh của plugin **không tự lưu ra đĩa** (nội dung inline); phải dùng `export:folder`.
- Gửi `aiSetRequest` khi node nằm ngoài khung nhìn thì plugin không xử lý; phải `set_viewport` + chọn node.
- Tiêu đề và prompt node sinh qua MCP bị thêm tiền tố "【Text 1】".
- Mỗi góc máy mất 2,5–4 phút trên Flow (chậm hơn ảnh thường ~45 s), do gửi 3–4 ảnh tham chiếu.

## Thử lại sau khi sửa (15/12, app mở lại 15:08)

| # | Kết quả | Số đo / ghi chú |
|---|---|---|
| T11 | ĐẠT | Gửi lại 3 camera với `uid` gốc (`cam-lauetp`, `cam-zd79kd`, `cam-l2daq3`) + ảnh chuẩn `{nodeId, zone:"Phòng khách", facingYaw:60}`. Plugin giữ đủ 3 `uid`, tìm lại ảnh cũ của C1, C3 trên canvas → `reused`; chỉ C2 sinh lại (ảnh chuẩn đổi hướng → `version 2`). `requests 1`, `reused 2`, `totalMs 287 s`. Ảnh chuẩn lưu `facingYaw: 60`. Ảnh C2 xuất ra là phòng khách thật (sofa xanh tường Tây, tivi kệ óc chó, cửa thông sang bếp thấy tủ lạnh, ấm), không phải ảnh tham chiếu |
| T11 lỗi mới | ĐÃ SỬA | Bản sửa T7 ở `flow-page-driver.js` (gộp mọi ảnh hiện ra trước khi thấy ô NN% vào baseline) **nuốt luôn ảnh kết quả** khi không kịp thấy ô NN%: Flow vẽ xong nhưng canvas chờ mãi. Đã bỏ phần đoán đó ở lớp trang; việc loại ảnh tham chiếu để `flow-driver.js` làm (tải về, so với ảnh tham chiếu, trùng thì bỏ qua và đợi tiếp). Driver nạp lại file mỗi lần kiểm tra nên lệnh đang treo tự xong sau khi sửa |
| Đọc trạng thái | Lỗi (chưa sửa) | Sau khi app chạy, `canvas_get_state` / `canvas_get_nodes` trả **bản cũ** (lúc mở dự án, có lúc trống) cho tới khi có một lệnh ghi; plugin tự cập nhật metadata (đang chạy, xong) cũng không hiện ra khi đọc. Lệnh ghi (`canvas_apply_ops`) trả về bản thật. Cách tạm: ghi một khoá vô hại (vd `metadata.probe`) rồi đọc kết quả trả về |

# Prompt mẫu (Flow, tiếng Anh, thoại tiếng Việt trong ngoặc kép)

Luôn có 4 khối theo thứ tự: **Máy quay** → **Phòng không đổi** (chép nguyên bảng đồ vật) → **Diễn biến theo giây** → **Cấm**.

## Ảnh chuẩn khu vực
```
Photorealistic interior, <phòng>, camera standing at <vị trí trên bản đồ> looking <HƯỚNG khớp yaw>, eye level 1.6 m, 24 mm, warm evening light.
Fixed layout (must match exactly): <bảng đồ vật phòng này, từng bức tường, trái/phải theo hướng nhìn>.
Empty room, no people. Walls bare where not listed: NO paintings, NO air conditioner. No text.
```

## Sửa ảnh (Edit) — sửa một thứ mỗi lần
```
Edit this image. Change ONLY <thứ cần sửa>. Keep everything else exactly the same: camera, framing, furniture, light.
```
Ghép xuyên vòm: `Edit image 1. Change ONLY the view through the arch: it must show exactly the room in image 2 seen from this position (<đồ vật thấy được>). Keep everything else.`

## Video đoạn thoại (máy đứng yên)
```
One single unbroken shot. LOCKED-OFF STATIC CAMERA: never moves, never zooms, never cuts. Framing stays exactly like the first frame.
The room never changes: <bảng đồ vật>. Walls stay bare: NO paintings, NO air conditioner, no new objects.
0-5 s: <A> says in Vietnamese with correct lip sync: "<câu 1>"
5-10 s: <B> answers: "<câu 2>"
10-15 s: <động tác ngắn, không rời khung>.
No music, no subtitles, no text.
```

## Video đoạn di chuyển (đi theo lưng, có khung cuối)
```
One single continuous follow shot from the first frame to the last frame, no cuts, no dissolves.
The camera follows <nhân vật> from behind at shoulder height through <lối đi>. When passing <vòm/cửa>, the camera FIRST shows <đồ vật đã thấy từ ngoài>, THEN slowly pans <trái/phải> to reveal <phần mới>, ending exactly as in the last frame.
Furniture keeps its position: <bảng đồ vật>. NO paintings, NO extra cabinets, no new objects.
She does not speak (quiet sobbing only). No music, no subtitles.
```

## Video bắt đầu khi cửa đã đóng
Khung đầu = khung cuối đoạn trước (cửa đóng, không người). Ghi rõ: `The bedroom door stays CLOSED the entire clip and nobody opens it. Nobody else appears.`

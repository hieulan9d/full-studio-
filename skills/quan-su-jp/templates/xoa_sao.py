"""Xoá ngôi sao Gemini ở góc dưới phải ảnh (vẽ lấp bằng inpaint). Ảnh gốc giữ ở anh/, bản đã xoá ghi vào anh-sach/.
Mặt nạ lấy từ một ảnh nền tối, rồi áp cho mọi ảnh có sao (kiểm tra bằng độ sáng so với vòng quanh)."""
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
SRC, DST = HERE / "anh", HERE / "anh-sach"
TEMPLATE = SRC / "food_loading2.png"  # sao nằm trên mặt nước tối, dễ tách
W, H = 2720, 1530
BOX = (W - 340, H - 340, W - 160, H - 160)  # x0, y0, x1, y1


def read(path):
    return cv2.imdecode(np.fromfile(str(path), np.uint8), cv2.IMREAD_COLOR)


def write(path, im):
    cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tofile(str(path))


def star_mask():
    im = read(TEMPLATE)
    x0, y0, x1, y1 = BOX
    g = cv2.cvtColor(im[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(g, (0, 0), 25)
    m = ((g - bg) > 14).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    best = max(range(1, n), key=lambda i: stats[i, cv2.CC_STAT_AREA])
    mask = (lab == best).astype(np.uint8)
    full = np.zeros((H, W), np.uint8)
    full[y0:y1, x0:x1] = mask
    return full


def has_star(im, mask):
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
    ring = cv2.dilate(mask, np.ones((31, 31), np.uint8)) - cv2.dilate(mask, np.ones((11, 11), np.uint8))
    inside = cv2.erode(mask, np.ones((9, 9), np.uint8)).astype(bool)
    return float(g[inside].mean() - g[ring.astype(bool)].mean())


def clean(im, mask):
    grow = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    return cv2.inpaint(im, grow * 255, 9, cv2.INPAINT_TELEA)


if __name__ == "__main__":
    DST.mkdir(exist_ok=True)
    mask = star_mask()
    print("diện tích sao:", int(mask.sum()), "px")
    found = 0
    for p in sorted(SRC.iterdir()):
        im = read(p)
        if im is None or im.shape[:2] != (H, W):
            print("bỏ qua (kích thước khác)", p.name)
            continue
        score = has_star(im, mask)
        if score > 6:
            im = clean(im, mask)
            found += 1
        write(DST / (p.stem + ".jpg"), im)
        print(f"{p.name:28s} độ sáng sao-vòng {score:6.1f} {'XOÁ' if score > 6 else '-'}")
    print("đã xoá sao ở", found, "ảnh")

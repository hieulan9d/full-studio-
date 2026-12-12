"""Sơ đồ động vẽ bằng PIL. draw(name, t, T) trả ảnh RGB 1920x1080; t = giây trong cảnh, T = độ dài cảnh.
Chừa trống 230 px đáy cho phụ đề."""
import math
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
BOLD = "C:/Windows/Fonts/YuGothB.ttc"
YELLOW, WHITE, RED = (255, 206, 46), (240, 246, 255), (240, 90, 78)
CYAN, GREEN, GREY, PANEL = (90, 200, 240), (110, 220, 150), (120, 140, 165), (16, 34, 60)


@lru_cache(maxsize=64)
def font(size):
    return ImageFont.truetype(BOLD, size)


@lru_cache(maxsize=1)
def _bg():
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=(int(10 - 7 * k), int(34 - 26 * k), int(66 - 46 * k)))
    for x in range(0, W, 120):
        d.line([(x, 0), (x, H)], fill=(18, 40, 70))
    return im


def ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def text(d, xy, s, size, color=WHITE, anchor="mm"):
    d.text(xy, s, font=font(size), fill=color, anchor=anchor, stroke_width=max(2, size // 24), stroke_fill=(3, 8, 18))


def box(d, x, y, w, h, title, color, sub=None, size=54):
    d.rounded_rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], 24, fill=PANEL, outline=color, width=5)
    text(d, (x, y - (24 if sub else 0)), title, size, color)
    if sub:
        text(d, (x, y + 40), sub, 32)


def arrow(d, a, b, color, t, dots=True):
    d.line([a, b], fill=color, width=8)
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    for s in (2.6, -2.6):
        d.line([b, (b[0] + 30 * math.cos(ang + s), b[1] + 30 * math.sin(ang + s))], fill=color, width=8)
    if dots:
        for k in range(3):
            p = (t * 0.6 + k / 3) % 1
            x, y = a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p
            d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=WHITE)


def sub_shape(d, x, y, s, color=(40, 60, 90), outline=CYAN):
    d.rounded_rectangle([x - 260 * s, y - 55 * s, x + 260 * s, y + 55 * s], 55 * s, fill=color, outline=outline, width=4)
    d.rounded_rectangle([x - 40 * s, y - 120 * s, x + 60 * s, y - 50 * s], 12 * s, fill=color, outline=outline, width=4)
    d.polygon([(x - 250 * s, y), (x - 320 * s, y - 60 * s), (x - 320 * s, y + 60 * s)], fill=color, outline=outline)


def sea(d, level, t):
    pts = [(x, level + 9 * math.sin(x / 90 + t * 2)) for x in range(0, W + 20, 20)]
    d.line(pts, fill=CYAN, width=5)


def diesel(d, t, T):
    text(d, (W / 2, 90), "ディーゼル潜水艦のしくみ", 64, YELLOW)
    under = t > T * 0.6
    level = 420
    sea(d, level, t)
    y = level - 10 + 260 * ease((t - T * 0.6) / 1.5)
    sub_shape(d, W / 2, y, 1.15)
    if not under:
        box(d, 480, 700, 520, 150, "水上：エンジン", YELLOW, "走りながら電池を充電", 48)
        arrow(d, (740, 660), (860, 500), YELLOW, t)
        text(d, (W / 2 + 40, 220), "空気を取り込める", 44, GREEN)
    else:
        box(d, 1440, 800, 520, 150, "潜航中：電池", CYAN, "モーターを回す", 48)
        text(d, (480, 780), "エンジンは使えない", 48, RED)


def reactor(d, t, T):
    text(d, (W / 2, 90), "原子炉は酸素がいらない", 64, YELLOW)
    names = [("原子炉", "熱をつくる", RED), ("蒸気", "水を沸かす", WHITE), ("タービン", "回転する", CYAN)]
    for i, (n, s, c) in enumerate(names):
        x = 330 + i * 480
        if t > i * 0.6:
            box(d, x, 380, 320, 190, n, c, s)
            if i < 2:
                arrow(d, (x + 175, 380), (x + 305, 380), c, t)
    if t > 2.0:
        box(d, 1010, 700, 320, 150, "推進", GREEN, "スクリュー")
        box(d, 1530, 700, 320, 150, "電気", YELLOW, "艦内すべて")
        arrow(d, (1240, 480), (1050, 610), GREEN, t)
        arrow(d, (1340, 480), (1500, 610), YELLOW, t)


def triton(d, t, T):
    text(d, (W / 2, 90), "1960年「トライトン」潜航したまま世界一周", 58, YELLOW)
    cx, cy, r = 700, 500, 290
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(14, 60, 100), outline=CYAN, width=5)
    for k in (0.35, 0.7):
        d.ellipse([cx - r * k, cy - r, cx + r * k, cy + r], outline=(40, 100, 145), width=3)
        d.line([cx - r * math.cos(math.asin(k)), cy - r * k, cx + r * math.cos(math.asin(k)), cy - r * k], fill=(40, 100, 145), width=3)
        d.line([cx - r * math.cos(math.asin(k)), cy + r * k, cx + r * math.cos(math.asin(k)), cy + r * k], fill=(40, 100, 145), width=3)
    p = ease(t / (T * 0.85))
    o = r + 45
    d.arc([cx - o, cy - o, cx + o, cy + o], -90, -90 + 360 * p, fill=YELLOW, width=12)
    a = math.radians(-90 + 360 * p)
    d.ellipse([cx + o * math.cos(a) - 22, cy + o * math.sin(a) - 22, cx + o * math.cos(a) + 22, cy + o * math.sin(a) + 22], fill=WHITE)
    text(d, (1400, 430), f"約{int(60 * p)}日", 200, YELLOW)
    text(d, (1400, 590), "一度も浮上せず（潜航状態を維持）", 40)


def water(d, t, T):
    text(d, (W / 2, 90), "① 海水から真水をつくる", 64, YELLOW)
    box(d, 360, 450, 400, 220, "海水", CYAN, "艦の外にいくらでも")
    box(d, 960, 450, 440, 260, "造水装置", WHITE, "塩分を取り除く")
    box(d, 1560, 450, 400, 220, "真水", GREEN, "飲用・料理・機械")
    arrow(d, (575, 450), (725, 450), CYAN, t)
    arrow(d, (1195, 450), (1345, 450), GREEN, t)
    arrow(d, (960, 595), (960, 760), GREY, t)
    text(d, (1110, 730), "塩分は排出", 38, GREY)


def electro(d, t, T):
    text(d, (W / 2, 90), "② 水の電気分解で酸素をつくる", 64, YELLOW)
    d.rounded_rectangle([700, 380, 1220, 760], 30, fill=(14, 55, 95), outline=CYAN, width=6)
    text(d, (960, 700), "真水（H₂O）", 48)
    for x, c in ((830, RED), (1090, CYAN)):
        d.rectangle([x - 18, 300, x + 18, 620], fill=GREY)
        for k in range(9):
            p = (t * 0.5 + k / 9) % 1
            bx, by = x + 55 * math.sin(k * 2.3), 620 - 220 * p
            d.ellipse([bx - 12, by - 12, bx + 12, by + 12], outline=c, width=4)
    text(d, (960, 270), "電気を流す", 52, YELLOW)
    if t > T * 0.25:
        box(d, 340, 480, 420, 200, "酸素 O₂", RED, "艦内へ")
        arrow(d, (690, 480), (565, 480), RED, t)
    if t > T * 0.5:
        box(d, 1580, 480, 420, 200, "水素 H₂", CYAN, "艦の外へ")
        arrow(d, (1230, 480), (1355, 480), CYAN, t)


def co2(d, t, T):
    text(d, (W / 2, 90), "③ アミンで二酸化炭素を除去", 64, YELLOW)
    box(d, 520, 450, 460, 240, "吸収", GREEN, "アミンがCO₂を吸う")
    box(d, 1400, 450, 460, 240, "再生", RED, "熱でCO₂を放す")
    arrow(d, (760, 370), (1160, 370), YELLOW, t)
    arrow(d, (1160, 540), (760, 540), CYAN, t)
    text(d, (960, 320), "CO₂を含んだアミン", 36, YELLOW)
    text(d, (960, 595), "きれいになったアミン", 36, CYAN)
    arrow(d, (130, 450), (280, 450), GREY, t)
    text(d, (190, 380), "艦内の空気", 34)
    arrow(d, (1640, 450), (1800, 450), RED, t)
    text(d, (1730, 380), "艦外へ", 34)
    text(d, (W / 2, 760), "くり返し使える", 56, GREEN)


def meals(d, t, T):
    text(d, (W / 2, 100), "90日間に必要な食事（仮の計算）", 60, YELLOW)
    for i, (n, label) in enumerate((("130人", "乗組員"), ("3食", "1日"), ("90日", "任務"))):
        x = 480 + i * 480
        if t > i * 0.7:
            box(d, x, 360, 320, 200, n, CYAN, label, 80)
        if i < 2:
            text(d, (x + 240, 360), "×", 90, GREY)
    p = ease((t - 2.2) / 2.0)
    if t > 2.2:
        text(d, (W / 2, 660), f"= {int(35100 * p):,} 食", 170, YELLOW)


def watch(d, t, T, hours, work, off, color, title, note):
    text(d, (W / 2, 90), title, 62, YELLOW)
    cx, cy, r = 640, 500, 300
    p = ease(t / min(2.0, T))
    d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + 360 * work / hours * p, fill=color, width=80)
    if p >= 0.99:
        d.arc([cx - r, cy - r, cx + r, cy + r], -90 + 360 * work / hours, 270, fill=(60, 80, 110), width=80)
    text(d, (cx, cy - 20), f"{hours}時間", 100, color)
    text(d, (cx, cy + 75), "で1周期", 40)
    text(d, (1380, 400), f"当直 {work}時間", 84, color)
    text(d, (1380, 540), f"当直外 {off}時間", 84, GREY)
    text(d, (1380, 690), note, 46, WHITE)


def watch18(d, t, T):
    watch(d, t, T, 18, 6, 12, RED, "米潜水艦の旧勤務サイクル", "体内時計（約24時間）とずれる")


def watch24(d, t, T):
    watch(d, t, T, 24, 8, 16, GREEN, "2010年代に導入が進んだサイクル", "体内時計に合わせる")


def crews(d, t, T):
    text(d, (W / 2, 90), "1隻に2組の乗組員", 64, YELLOW)
    first = (t % 5) < 2.5
    sub_shape(d, W / 2, 460, 1.2)
    for x, name, c, on in ((340, "ブルー", CYAN, first), (1580, "ゴールド", YELLOW, not first)):
        box(d, x, 460, 360, 220, name, c, "任務中" if on else "休養・訓練", 62)
        if on:
            a, b = ((540, 460), (700, 460)) if x < W / 2 else ((1380, 460), (1280, 460))
            arrow(d, a, b, c, t)
    text(d, (W / 2, 730), "船は休まず、人は休む", 56, GREEN)


def days204(d, t, T):
    text(d, (W / 2, 100), "任務の長さ（日）", 64, YELLOW)
    p = ease(t / (T * 0.55))
    for y, label, val, c, shown in ((360, "米戦略原潜の目安", 90, CYAN, "70〜90日"), (600, "ヴァンガード（2025年）", 204, RED, f"{int(204 * p)}日")):
        text(d, (140, y - 80), label, 48, WHITE, "lm")
        d.rounded_rectangle([140, y - 40, 140 + 1300 * val / 204 * p + 20, y + 40], 16, fill=c)
        text(d, (180 + 1300 * val / 204 * p + 20, y), shown, 76, c, "lm")


def snorkel(d, t, T):
    text(d, (W / 2, 90), "シュノーケル航走", 64, YELLOW)
    level = 360
    sea(d, level, t)
    sub_shape(d, 900, 600, 1.3)
    rise = ease(t / 1.5)
    d.rectangle([905, 450 - 170 * rise, 925, 455], fill=GREY)
    if rise >= 0.99:
        arrow(d, (1100, 220), (945, 280), GREEN, t)
        text(d, (1300, 200), "空気を取り込む", 48, GREEN)
        box(d, 1580, 620, 460, 180, "エンジン発電", YELLOW, "電池を充電", 48)
        text(d, (420, 250), "この間は見つかりやすい", 40, RED)


def summary(d, t, T):
    text(d, (W / 2, 100), "潜水艦の限界を決めるもの", 64, YELLOW)
    rows = [("電気", "原子炉で長期間", GREEN, "○"), ("水・空気", "艦内で製造", GREEN, "○"),
            ("食料", "港で積んだ分だけ", RED, "×"), ("人間", "体と心の限界", RED, "×")]
    for i, (name, desc, c, mark) in enumerate(rows):
        if t < i * min(2.5, T / 5):
            continue
        y = 260 + i * 150
        d.rounded_rectangle([360, y - 60, 1560, y + 60], 20, fill=PANEL, outline=c, width=4)
        text(d, (460, y), mark, 70, c)
        text(d, (580, y), name, 62, c, "lm")
        text(d, (1500, y), desc, 46, WHITE, "rm")


def draw(name, t, T):
    im = _bg().copy()
    globals()[name](ImageDraw.Draw(im), t, T)
    return im

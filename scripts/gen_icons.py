"""生成「灵感熔炉」的 PWA 图标（运行：python scripts/gen_icons.py）。"""
from __future__ import annotations

import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "icons")
WORK = 1024


def cubic(p0, p1, p2, p3, t):
    mt = 1 - t
    x = mt**3 * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t**3 * p3[0]
    y = mt**3 * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t**3 * p3[1]
    return (x, y)


def flame_points(cx, top, bottom, halfw):
    """归一化火焰轮廓：顶部收尖，底部圆润。"""

    def P(u, v):
        return (cx + (u - 0.5) * 2 * halfw, top + v * (bottom - top))

    segs = [
        ((0.5, 0.0), (0.58, 0.16), (0.86, 0.30), (0.92, 0.56)),
        ((0.92, 0.56), (0.97, 0.78), (0.76, 1.0), (0.5, 1.0)),
        ((0.5, 1.0), (0.24, 1.0), (0.03, 0.78), (0.08, 0.56)),
        ((0.08, 0.56), (0.14, 0.30), (0.42, 0.16), (0.5, 0.0)),
    ]
    pts = []
    for seg in segs:
        a, b, c, d = [P(*p) for p in seg]
        for i in range(48):
            pts.append(cubic(a, b, c, d, i / 48))
    return pts


def scaled_pt(pt, s=1.0, center=(0.5, 0.5)):
    return (center[0] + (pt[0] - center[0]) * s, center[1] + (pt[1] - center[1]) * s)


def vertical_gradient(top, bottom):
    top = np.array(top, dtype=np.float32)
    bottom = np.array(bottom, dtype=np.float32)
    t = np.linspace(0.0, 1.0, WORK, dtype=np.float32)[:, None, None]
    arr = top[None, None, :] * (1 - t) + bottom[None, None, :] * t
    arr = np.repeat(arr, WORK, axis=1)
    return Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")


def mask_from_polygon(points):
    m = Image.new("L", (WORK, WORK), 0)
    d = ImageDraw.Draw(m)
    d.polygon([(x * WORK, y * WORK) for x, y in points], fill=255)
    return m


def paste_masked(base, gradient, mask):
    base.paste(gradient, (0, 0), mask)


def make_icon(maskable: bool) -> Image.Image:
    # 背景：深紫黑纵向渐变 + 底部暖色光晕
    img = vertical_gradient((25, 21, 47), (11, 10, 20))

    yy, xx = np.mgrid[0:WORK, 0:WORK].astype(np.float32) / WORK
    dist = np.sqrt((xx - 0.5) ** 2 + (yy - 0.86) ** 2)
    glow = np.clip(1.0 - dist / 0.72, 0.0, 1.0) ** 2.2 * 0.42
    base_np = np.asarray(img.convert("RGB")).astype(np.float32)
    warm = np.array([255.0, 118.0, 52.0], dtype=np.float32)
    base_np = base_np * (1 - glow[..., None]) + warm[None, None, :] * glow[..., None]
    img = Image.fromarray(np.clip(base_np, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    s = 0.82 if maskable else 1.0

    def S(pt):
        return scaled_pt(pt, s)

    outer = [S(p) for p in flame_points(0.5, 0.17, 0.80, 0.225)]
    inner = [S(p) for p in flame_points(0.5, 0.40, 0.775, 0.125)]
    core = [S(p) for p in flame_points(0.5, 0.56, 0.755, 0.06)]

    outer_mask = mask_from_polygon(outer)

    # 外层光晕
    halo = outer_mask.filter(ImageFilter.GaussianBlur(radius=WORK * 0.035))
    halo_layer = Image.new("RGBA", (WORK, WORK), (255, 110, 50, 0))
    halo_layer.putalpha(halo.point(lambda v: int(v * 0.62)))
    img = Image.alpha_composite(img, halo_layer)

    # 外焰
    paste_masked(img, vertical_gradient((255, 118, 62), (255, 165, 66)), outer_mask)
    # 中焰
    paste_masked(img, vertical_gradient((255, 208, 96), (255, 236, 170)), mask_from_polygon(inner))
    # 焰心
    paste_masked(img, vertical_gradient((255, 252, 238), (255, 249, 226)), mask_from_polygon(core))

    # 飘起的小火星
    draw = ImageDraw.Draw(img, "RGBA")
    for (px, py, pr, alpha) in [(0.765, 0.30, 0.026, 255), (0.835, 0.205, 0.017, 235), (0.86, 0.335, 0.012, 200)]:
        cx, cy = S((px, py))
        r = pr * s * WORK
        draw.ellipse((cx * WORK - r, cy * WORK - r, cx * WORK + r, cy * WORK + r), fill=(255, 214, 128, alpha))

    img = img.resize((512, 512), Image.LANCZOS)

    if not maskable:
        # "any" 图标加圆角；maskable 交给系统裁切，保持满版
        rounded = Image.new("L", (512, 512), 0)
        ImageDraw.Draw(rounded).rounded_rectangle((0, 0, 511, 511), radius=int(512 * 0.23), fill=255)
        alpha = img.getchannel("A")
        alpha = Image.composite(alpha, Image.new("L", (512, 512), 0), rounded)
        img.putalpha(alpha)

    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    any_icon = make_icon(maskable=False)
    mask_icon = make_icon(maskable=True)

    any_icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, "icon-512.png"))
    any_icon.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "icon-192.png"))
    any_icon.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, "apple-touch-icon.png"))
    mask_icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, "icon-maskable-512.png"))
    print("icons written to", OUT)


if __name__ == "__main__":
    main()

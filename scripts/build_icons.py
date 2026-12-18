"""Draws the app icons (thread-yellow tile, four output bars, stitched baseline).
Usage: python3 scripts/build_icons.py"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'app', 'icons')
INK = (27, 29, 31)
YEL = (242, 183, 5)


def draw(size, maskable=False):
    s = 4  # supersample
    W = size * s
    im = Image.new('RGBA', (W, W), INK if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pad = int(W * (0.16 if maskable else 0.04))
    d.rounded_rectangle([pad, pad, W - pad, W - pad], radius=int((W - 2 * pad) * 0.22), fill=YEL)
    inner = W - 2 * pad
    base = pad + inner * 0.74
    heights = [0.40, 0.28, 0.50, 0.22]
    bw = inner * 0.10
    for i, h in enumerate(heights):
        x = pad + inner * (0.22 + i * 0.17)
        d.rounded_rectangle([x, base - inner * h, x + bw, base], radius=int(bw / 2), fill=INK)
    # stitched seam
    y = pad + inner * 0.84
    x = pad + inner * 0.16
    while x < pad + inner * 0.84:
        d.rectangle([x, y, x + inner * 0.05, y + inner * 0.025], fill=INK)
        x += inner * 0.085
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(OUT, exist_ok=True)
draw(512).save(os.path.join(OUT, 'icon-512.png'))
draw(192).save(os.path.join(OUT, 'icon-192.png'))
draw(32).save(os.path.join(OUT, 'favicon-32.png'))
draw(512, maskable=True).save(os.path.join(OUT, 'icon-maskable-512.png'))
print('icons written')

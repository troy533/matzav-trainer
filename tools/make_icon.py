"""Draws the app icon PNG files from the same shapes as icon.svg.

Needs Pillow:  python3 -m venv .venv && .venv/bin/pip install pillow
Run:           .venv/bin/python tools/make_icon.py

Writes:
  ios/Assets.xcassets/AppIcon.appiconset/AppIcon.png  (1024x1024)
  icon.png                                            (512x512, for the web app)
"""

import os

from PIL import Image, ImageDraw

# Design tokens:
#   background #0B0D10, accent #B8FF2C
BG = (11, 13, 16)        # #0B0D10
MINT = (184, 255, 44)    # #B8FF2C
S = 4096                 # draw big, then shrink — smooth edges
K = S / 1024


def rect(d, x, y, w, h, r):
    d.rounded_rectangle([x * K, y * K, (x + w) * K, (y + h) * K], radius=r * K, fill=MINT)


def line(d, x1, y1, x2, y2, w):
    W = w * K
    d.line([x1 * K, y1 * K, x2 * K, y2 * K], fill=MINT, width=int(W))
    for x, y in ((x1, y1), (x2, y2)):
        d.ellipse([x * K - W / 2, y * K - W / 2, x * K + W / 2, y * K + W / 2], fill=MINT)


def render(size):
    img = Image.new("RGB", (S, S), BG)
    d = ImageDraw.Draw(img)
    rect(d, 96, 196, 832, 62, 31)          # pull-up bar
    line(d, 334, 288, 482, 560, 52)        # left arm
    line(d, 690, 288, 542, 560, 52)        # right arm
    d.ellipse([440 * K, 428 * K, 584 * K, 572 * K], fill=MINT)   # head
    rect(d, 452, 558, 120, 234, 50)        # torso
    line(d, 486, 770, 452, 934, 52)        # left leg
    line(d, 538, 770, 572, 934, 52)        # right leg
    return img.resize((size, size), Image.LANCZOS)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    icon_set = os.path.join(root, "ios", "Assets.xcassets", "AppIcon.appiconset")
    os.makedirs(icon_set, exist_ok=True)
    render(1024).save(os.path.join(icon_set, "AppIcon.png"), optimize=True)
    render(512).save(os.path.join(root, "icon.png"), optimize=True)
    print("wrote AppIcon.png (1024) and icon.png (512)")


if __name__ == "__main__":
    main()

"""Builds every app icon from assets-src/icon-source.jpg (watercolour lantern artwork).

The source is a 2048px rounded-square illustration with white corners, so we crop
just inside the corner curve to get a full-bleed square. iOS (apple-touch-icon) and
maskable icons stay full-bleed because the OS applies its own mask; the plain "any"
icons and favicons get transparent rounded corners.
"""
from PIL import Image, ImageDraw

SRC = 'assets-src/icon-source.jpg'
OUT = 'public/icons/'
INSET = 0.075  # fraction of the source edge trimmed on each side (clears the white corners)

src = Image.open(SRC).convert('RGB')
n = src.size[0]
d = round(n * INSET)
square = src.crop((d, d, n - d, n - d))


def full(size):
    return square.resize((size, size), Image.LANCZOS)


def rounded(size, radius=0.2):
    big = size * 4
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=big * radius, fill=255)
    img = full(size).convert('RGBA')
    img.putalpha(mask.resize((size, size), Image.LANCZOS))
    return img


full(180).save(OUT + 'apple-touch-icon.png', optimize=True)
full(512).save(OUT + 'icon-maskable-512.png', optimize=True)
rounded(192).save(OUT + 'icon-192.png', optimize=True)
rounded(512).save(OUT + 'icon-512.png', optimize=True)
rounded(64).save(OUT + 'favicon-64.png', optimize=True)
rounded(32).save(OUT + 'favicon-32.png', optimize=True)
print('icons written to', OUT)

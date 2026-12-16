# Makes every app and web icon from the owner's drawing (tools/icon/source.png: the tesseract in black on a white
# tile), recoloured with the app's palette: its lines cyan at the top left through blue to violet at the bottom right,
# the inner cube's shaded faces a pale wash of the same, on white.
#   python3 tools/icon/recolour_icon.py .
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1] if len(sys.argv) > 1 else '.'
CYAN, VIOLET = np.array((48, 208, 255), float), np.array((160, 80, 255), float)
src = np.asarray(Image.open(os.path.join(out, 'tools/icon/source.png')).convert('L'), float)

# the mark alone: inside the white tile, cropped to the drawing with a small margin
X0, X1, Y0, Y1 = 233, 1020, 158, 1090
pad = 24
L = src[Y0 - pad:Y1 + pad, X0 - pad:X1 + pad]
h, w = L.shape
yy, xx = np.mgrid[0:h, 0:w]
t = np.clip((xx / w + yy / h) / 2, 0, 1)[..., None]   # 0 at the top left, 1 at the bottom right
grad = CYAN * (1 - t) + VIOLET * t

line = np.clip((150 - L) / 110, 0, 1)            # the black lines (with their soft edges)
shade = np.clip((246 - L) / 120, 0, 1) * (1 - line)   # the grey faces: a pale wash of the gradient
rgb = 255 * (1 - shade[..., None] * 0.55) + grad * shade[..., None] * 0.55
rgb = rgb * (1 - line[..., None]) + grad * line[..., None]
alpha = np.clip(line + shade * 0.55, 0, 1)

mark = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype('uint8'), 'RGBA')
mono = Image.fromarray(np.dstack([np.full((h, w, 3), 255), line * 255]).astype('uint8'), 'RGBA')


def placed(img, size, frac):
    """img centred on a transparent square of size, its longer side frac of it."""
    s = frac * size / max(img.size)
    m = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
    c = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    c.alpha_composite(m, ((size - m.width) // 2, (size - m.height) // 2))
    return c


def tile(size, frac, rounded):
    """The mark on white: a rounded tile with a soft edge (rounded) or the whole square (for masks)."""
    base = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    if rounded:
        k = 4
        big = Image.new('L', (size * k, size * k), 0)
        ImageDraw.Draw(big).rounded_rectangle((0, 0, size * k - 1, size * k - 1), radius=int(size * k * 0.22), fill=255)
        mask = big.resize((size, size), Image.LANCZOS)
        white = Image.new('RGBA', (size, size), (255, 255, 255, 255))
        base.paste(white, (0, 0), mask)
    else:
        base = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    base.alpha_composite(placed(mark, size, frac))
    return base


res = os.path.join(out, 'app/src/main/res')
for d, px in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    tile(px, 0.66, True).save(os.path.join(res, 'mipmap-' + d, 'ic_launcher.png'))
    fg = px * 108 // 48   # the adaptive layer is 108dp; the mark within its 66dp safe circle
    placed(mark, fg, 0.56).save(os.path.join(res, 'mipmap-' + d, 'ic_launcher_foreground.png'))
os.makedirs(os.path.join(res, 'drawable-nodpi'), exist_ok=True)
placed(mono, 432, 0.56).save(os.path.join(res, 'drawable-nodpi', 'ic_launcher_monochrome.png'))

web = os.path.join(out, 'web/icons')
tile(512, 0.66, True).save(os.path.join(web, 'icon-512.png'))
tile(192, 0.66, True).save(os.path.join(web, 'icon-192.png'))
tile(180, 0.7, False).convert('RGB').save(os.path.join(web, 'icon-180.png'))
tile(512, 0.6, False).convert('RGB').save(os.path.join(web, 'icon-512-maskable.png'))
tile(192, 0.6, False).convert('RGB').save(os.path.join(web, 'icon-192-maskable.png'))
tile(1024, 0.66, True).save('/tmp/ic/preview.png')

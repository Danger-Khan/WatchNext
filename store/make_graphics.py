# Author::ImaadUllahKhanYameen
"""Icon, feature graphic and Android launcher and splash pictures (needs Pillow).

    python store/make_graphics.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'store' / 'graphics'; OUT.mkdir(parents=True, exist_ok=True)
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
BG, GOLD, INK = (15, 17, 23), (245, 181, 10), (238, 240, 246)


def mark(size, scale=1.0, background=BG):
    """A bookmark with a play triangle, centred. background=None keeps it transparent."""
    s = 1024
    im = Image.new('RGBA', (s, s), (*background, 255) if background else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    w, h = 460 * scale, 620 * scale
    x, y = (s - w) / 2, (s - h) / 2
    d.polygon([(x, y), (x + w, y), (x + w, y + h), (s / 2, y + h - 150 * scale), (x, y + h)], fill=GOLD)
    t, cy = 150 * scale, y + h * 0.37
    d.polygon([(s / 2 - t * 0.6, cy - t * 0.8), (s / 2 + t * 0.9, cy), (s / 2 - t * 0.6, cy + t * 0.8)], fill=BG)
    return im.resize((size, size), Image.LANCZOS)


def font(size, bold=True):
    for name in (['segoeuib.ttf', 'arialbd.ttf'] if bold else ['segoeui.ttf', 'arial.ttf']):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size)


mark(512).convert('RGB').save(OUT / 'icon-512.png')

feature = Image.new('RGB', (1024, 500), BG)
feature.paste(mark(380, 1.0), (50, 60))
d = ImageDraw.Draw(feature)
d.text((430, 145), 'WatchNext', font=font(86), fill=GOLD)
d.text((434, 262), 'Coming soon. Up next. Watched.', font=font(32, False), fill=INK)
d.text((434, 316), 'Movies, TV and animation', font=font(32, False), fill=INK)
feature.save(OUT / 'feature-1024x500.png')

if RES.is_dir():
    (RES / 'values' / 'ic_launcher_background.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<!-- Author::ImaadUllahKhanYameen -->\n<resources>\n'
        '    <color name="ic_launcher_background">#0F1117</color>\n</resources>\n', encoding='utf-8', newline='\n')
    for density, size in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
        folder = RES / f'mipmap-{density}'
        mark(size).save(folder / 'ic_launcher.png')
        mark(size).save(folder / 'ic_launcher_round.png')
        mark(size * 9 // 4, 0.72, None).save(folder / 'ic_launcher_foreground.png')  # adaptive: keep inside the safe zone
    for splash in RES.glob('drawable*/splash.png'):
        width, height = Image.open(splash).size
        side = min(width, height) // 3
        canvas = Image.new('RGB', (width, height), BG)
        logo = mark(side)
        canvas.paste(logo, ((width - side) // 2, (height - side) // 2))
        canvas.save(splash)
    print('Android pictures updated')
print('Store graphics in', OUT)

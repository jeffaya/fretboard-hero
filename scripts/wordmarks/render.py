"""Rebuild the seven localized WebP sheets with Pillow (RAQM) and system Noto fonts."""
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ASSETS = ROOT / "web/assets/home"
SIZE = (900, 550)
FONTS = {
    "ar": "Noto Naskh Arabic:style=Bold",
    "bn": "Noto Serif Bengali:style=Bold",
    "zh-CN": "Noto Serif CJK SC:style=Bold",
    "ko": "Noto Sans CJK KR:style=Bold",
    "hi": "Noto Serif Devanagari:style=Bold",
    "ja": "Noto Serif CJK JP:style=Bold",
    "ru": "Noto Sans:style=Bold",
}


def lettering(text, font, locale, max_width, height):
    options = {"font": font, "language": locale, "direction": "rtl" if locale == "ar" else "ltr"}
    left, top, right, bottom = font.getbbox(text, language=locale, direction=options["direction"])
    mask = Image.new("L", (right - left, bottom - top))
    ImageDraw.Draw(mask).text((-left, -top), text, fill=255, **options)
    mask = mask.crop(mask.getbbox())
    scale = min(max_width / mask.width, height / mask.height)
    return mask.resize((round(mask.width * scale), round(mask.height * scale)), Image.Resampling.LANCZOS)


def tile(instrument, title, font, locale, brush):
    top = lettering(instrument, font, locale, 690, 157)
    bottom = lettering(title, font, locale, 765, 155)
    ink = Image.new("L", SIZE)
    y = (SIZE[1] - top.height - bottom.height - 65) // 2
    ink.paste(top, ((SIZE[0] - top.width) // 2 + 9, y))
    y += top.height + 21
    ink.paste(bottom, ((SIZE[0] - bottom.width) // 2 - 5, y))
    stroke = brush.resize((round(bottom.width * .88), 27), Image.Resampling.LANCZOS)
    ink.paste(stroke, ((SIZE[0] - stroke.width) // 2 + 20, y + bottom.height + 12))

    # Lean and rotate the complete shaped lines together, including Arabic joining marks.
    ink = ink.transform(SIZE, Image.Transform.AFFINE, (1, .10, -27.5, 0, 1, 0), Image.Resampling.BICUBIC)
    ink = ink.rotate(4, Image.Resampling.BICUBIC)
    gradient = Image.new("RGBA", (1, SIZE[1]))
    for row in range(SIZE[1]):
        t = row / (SIZE[1] - 1)
        gradient.putpixel((0, row), (round(108 + 147*t), round(20 - 15*t), round(255 - 96*t), 255))
    neon = gradient.resize(SIZE)
    result = Image.new("RGBA", SIZE)
    for radius, strength in [(14, 2.8), (6, 2.2), (2, 1.4)]:
        halo = ink.filter(ImageFilter.GaussianBlur(radius)).point(lambda a: min(255, round(a * strength)))
        layer = neon.copy()
        layer.putalpha(halo)
        result = Image.alpha_composite(result, layer)
    paper = Image.new("RGBA", SIZE, "white")
    paper.putalpha(ink)
    return Image.alpha_composite(result, paper)


def main():
    editions = json.loads(subprocess.check_output(
        ["node", "-p", "JSON.stringify(require('./web/core/product-wordmarks.js').editions)"], cwd=ROOT
    ))
    brush = Image.open(HERE / "underline.png").convert("L")
    for locale, edition in editions.items():
        path, index = subprocess.check_output(
            ["fc-match", "-f", "%{file}\n%{index}", FONTS[locale]], text=True
        ).splitlines()
        font = ImageFont.truetype(path, 256, index=int(index), layout_engine=ImageFont.Layout.RAQM)
        sheet = Image.new("RGBA", (3 * SIZE[0], SIZE[1]))
        for column, key in enumerate(("Guitar", "Bass", "Ukulele")):
            sheet.paste(tile(edition[key], edition["title"], font, locale, brush), (column * SIZE[0], 0))
        sheet.save(ASSETS / f"product-wordmarks-{locale}.webp", quality=86, method=6)


if __name__ == "__main__":
    main()

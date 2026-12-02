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
    middle, last = title
    lines = (
        lettering(instrument, font, locale, 690, 125),
        lettering(middle, font, locale, 760, 129),
        lettering(last, font, locale, 675, 141),
    )
    ink = Image.new("L", SIZE)
    gap = 11
    underline_height = 30
    height = sum(line.height for line in lines) + 2 * gap + underline_height
    y = (SIZE[1] - height) // 2
    for line, offset in zip(lines, (4, -12, 6)):
        ink.paste(line, ((SIZE[0] - line.width) // 2 + offset, y))
        y += line.height + gap
    stroke = brush.resize((round(lines[-1].width * 1.08), underline_height), Image.Resampling.LANCZOS)
    ink.paste(stroke, ((SIZE[0] - stroke.width) // 2 + 19, y - 5))

    # Tilt the entire lockup together so cursive joins, dots and vowel marks stay intact.
    ink = ink.transform(SIZE, Image.Transform.AFFINE, (1, .26, -.26 * SIZE[1] / 2, 0, 1, 0), Image.Resampling.BICUBIC)
    ink = ink.rotate(5, Image.Resampling.BICUBIC)
    # Match the original ink height and leave clear space around the neon on every side.
    lettering_block = ink.crop(ink.getbbox())
    width = min(765, round(lettering_block.width * 1.10))
    lettering_block = lettering_block.resize((width, 423), Image.Resampling.LANCZOS)
    ink = Image.new("L", SIZE)
    ink.paste(lettering_block, ((SIZE[0] - width) // 2, (SIZE[1] - lettering_block.height) // 2))
    gradient = Image.new("RGBA", (1, SIZE[1]))
    for row in range(SIZE[1]):
        t = row / (SIZE[1] - 1)
        gradient.putpixel((0, row), (round(68 + 187*t), round(14 - 9*t), round(255 - 92*t), 255))
    neon = gradient.resize(SIZE)
    result = Image.new("RGBA", SIZE)
    outline = ink.filter(ImageFilter.MaxFilter(7))
    for radius, strength in [(14, 3.2), (6, 2.6), (2, 1.6)]:
        halo = outline.filter(ImageFilter.GaussianBlur(radius)).point(lambda a: min(255, round(a * strength)))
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

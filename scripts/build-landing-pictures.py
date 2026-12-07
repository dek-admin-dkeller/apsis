"""
The home page's pictures (public/landing/): run by hand, `python scripts/build-landing-pictures.py
--from <folder>`. Needs Pillow (with WebP) and NumPy.

The home page is a journey outwards in six pictures of the tracker, each at the distance written
beside it in index.html (the `data-km` of each `.ld-stop`), and one picture of the dome's output.
Every picture is the tracker itself with its interface hidden or cropped away. This script only
cuts and sizes them; where each came from is recorded here, because the distance on the page is
read off the screen the picture was taken from. Retake a picture and that number must be read
again (and the ruler follows by itself).

| Output            | Source (screen, then crop)                                                              | On the page            |
| ----------------- | --------------------------------------------------------------------------------------- | ---------------------- |
| (none)            | public/slides/approach.webp (1300 x 1035), used as it is: a close approach of           | 5.14 km                |
| approach-phone    | STARLINK-3227 and STARLINK-3196 cropped from the close-approach screen, the range label |                        |
|                   | reading 5.14 km. The only picture of that pass, so it is not widened past 1300 px       |                        |
| station-*         | <from>/bg-sat.webp: the Space Station (#sat=25544) over the night side, 2560 x 1440,    | 417 km                 |
|                   | interface hidden; its height, 417.0 km, from the card of public/shots/object.webp        |                        |
| ground-*          | public/shots/ground.webp (1440 x 900 at 1.5x), crop (160, 110)-(2010, 1210): the         | 763 km                 |
|                   | Himalaya, the camera 763 km up as the status line of that screen says                    |                        |
| catalogue-*       | public/shots/sky.webp (#cam=9.5,7.5,17), crop (150, 100)-(2160, 1220): the camera        | 14,493 km              |
|                   | 14,493 km up as its status line says                                                     |                        |
| mars-*            | <from>/bg-mars.webp: #place=mars on 6 Dec 2026, 2560 x 1440, interface hidden; Mars      | 169 million km         |
|                   | 1.13 AU (169 million km) from the Earth, from the Mars card of public/shots/world.webp   |                        |
| system-*          | <from>/bg-system.webp: #place=system, 2560 x 1440, interface hidden, at true scale;      | 4.5 billion km         |
|                   | Neptune about 30 AU (4.5 billion km) from the Sun                                         |                        |
| dome-*            | <from>/dome-earth.png: the dome's own window (Dome -> Open the dome's window), a         | (no distance)          |
|                   | 1400 x 1400 domemaster of the Earth from the calm camera. A few green specks the graphics |                        |
|                   | card of the machine it was taken on drew are painted out (`unspeck`): they are not Apsis |                        |

The <from> files were taken in the design round of Dec 2026 (headless Edge over the DevTools
protocol at 2560 x 1440 with the interface hidden, the same way scripts/shots.mjs drives the app)
and are kept outside the repository: the files this script writes are the copies of record.
They are not taken by `npm run shots`: a picture taken again shows another moment, and the
number written beside it would no longer be true.

What it writes, for each journey picture: `<name>-1600.webp` and a full-size copy for wide and
sharp screens (the `srcset` of the `<img>`), and `<name>-phone.webp`, a 2 : 3 crop around what
the picture is of (the `<source media="(max-width: 760px)">`). Keep the total for a computer
under about 1.5 MB. The sizes it prints go in the `width` / `height` attributes in index.html.
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'landing'

# name: (source, crop box or None, where the phone crop sits across the picture (0 = left edge, 1 = right),
#        quality). The phone crop is placed like CSS object-position: its left edge at
#        across x (width - crop width), so 0.5 is the middle.
PICTURES = {
    'approach': ('public/slides/approach.webp', None, 0.64, 74),
    'station': ('<from>/bg-sat.webp', None, 0.51, 72),
    'ground': ('public/shots/ground.webp', (160, 110, 2010, 1210), 0.13, 70),
    'catalogue': ('public/shots/sky.webp', (150, 100, 2160, 1220), 0.46, 70),
    'mars': ('<from>/bg-mars.webp', None, 0.38, 72),
    'system': ('<from>/bg-system.webp', None, 0.54, 72),
}
DESKTOP = 1600  # the everyday width; the full-size copy serves 2x screens and 2560-wide ones
EARTH = (705, 1125, 205)  # the Earth's disc and its cloud of objects in dome-earth.png: x, y, radius
PHONE_HEIGHT = 1170  # 2x a 390-wide phone's picture (585 px tall at 70 % of its screen); never enlarged


def load(source: str, folder: Path) -> Image.Image:
    path = folder / source[len('<from>/'):] if source.startswith('<from>/') else ROOT / source
    return Image.open(path).convert('RGB')


def save(image: Image.Image, name: str, quality: int) -> None:
    path = OUT / f'{name}.webp'
    image.save(path, 'WEBP', quality=quality, method=6)
    print(f'{path.relative_to(ROOT).as_posix():40} {image.width:5} x {image.height:<5} {path.stat().st_size:>9,} bytes')


def unspeck(image: Image.Image) -> Image.Image:
    """Paint out the green specks a faulty graphics card scattered over the dome's sky.

    A speck is a pixel greener than it is red or blue, with a soft green glow round it from the
    bloom; nothing in the sky is that colour (the stars are white to orange, the figures and
    orbits blue-white). The Earth is left alone: its land is green and its objects are coloured.
    Each speck and its glow (seven pixels round it) are replaced by the median of their neighbourhood."""
    pixels = np.asarray(image, dtype=np.int16)
    r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    y, x = np.mgrid[0:image.height, 0:image.width]
    earth = (x - EARTH[0]) ** 2 + (y - EARTH[1]) ** 2 < EARTH[2] ** 2
    speck = (g - np.maximum(r, b) > 10) & (g > 24) & ~earth
    grown = np.asarray(Image.fromarray((speck * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15))) > 0
    smooth = np.asarray(image.filter(ImageFilter.MedianFilter(15)), dtype=np.int16)
    pixels = np.where(grown[..., None], smooth, pixels)
    print(f'dome: {int(speck.sum())} green pixels painted out')
    return Image.fromarray(pixels.astype(np.uint8))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--from', dest='folder', required=True, type=Path, help='the folder that holds bg-sat.webp, bg-mars.webp, bg-system.webp and dome-earth.png')
    folder = parser.parse_args().folder
    OUT.mkdir(parents=True, exist_ok=True)

    for name, (source, box, across, quality) in PICTURES.items():
        image = load(source, folder)
        if box:
            image = image.crop(box)
        if name != 'approach':  # the approach is used as it is, from public/slides/
            if image.width > DESKTOP:
                save(image.resize((DESKTOP, round(image.height * DESKTOP / image.width)), Image.LANCZOS), f'{name}-1600', quality)
            save(image, f'{name}-{image.width}', quality)
        width = round(image.height * 2 / 3)
        left = round(across * (image.width - width))
        phone = image.crop((left, 0, left + width, image.height))
        if phone.height > PHONE_HEIGHT:
            phone = phone.resize((round(phone.width * PHONE_HEIGHT / phone.height), PHONE_HEIGHT), Image.LANCZOS)
        save(phone, f'{name}-phone', quality)

    dome = unspeck(load('<from>/dome-earth.png', folder))
    for size in (1000, 600):
        save(dome.resize((size, size), Image.LANCZOS), f'dome-{size}', 78)


if __name__ == '__main__':
    main()

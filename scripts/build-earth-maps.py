#!/usr/bin/env python3
"""scripts/build-earth-maps.py: how the Earth's night, cloud, terrain and water maps were made.

    python3 scripts/build-earth-maps.py <an empty folder for the downloads>

Run by hand, once (and again only to change a map); the results are committed. It needs Python
with Pillow and NumPy, which are not dependencies of the project itself: nothing in
`npm run build` calls this. src/space/imagery.ts (IMAGE_CREDITS) and docs/DATA.md list the
results and where each came from.

Every source is a work of the United States government and in the public domain, so the maps
carry no conditions on how Apsis is used or shared. They replace maps that came from the
examples of the three-globe library, which states no source or licence for its images
(checked Dec 2026). All maps are 2:1 equirectangular, north up, longitude -180 at the left edge.

  earth-night.jpg     4096 x 2048. NASA's Black Marble 2016 (VIIRS night lights over a moonlit
                      Earth), read from NASA GIBS (layer VIIRS_Black_Marble).
  clouds.webp         4096 x 2048, cloud cover in the grey level (the shaders read .r). NASA's
                      Blue Marble 2002 cloud layer: the difference between NASA's "land, ocean,
                      ice" and "land, ocean, ice, clouds" pictures (8192 x 4096). A white cloud
                      of opacity a over a surface s gives s + a(255 - s), so a = (c - s)/(255 - s).
                      The NASA servers that published them (Visible Earth, eoimages.gsfc.nasa.gov)
                      no longer answer, so they are read from Wikimedia Commons, where both are
                      kept as NASA works with their Visible Earth record numbers (11612, 11622).
                      Over ice and snow (the poles, Greenland, sea ice) a white cloud cannot be
                      told from the white ground, so there the cover is the average of the
                      measured cover at the same latitude (fill_unknown): a plain haze, no shapes
                      of clouds. That is about a quarter of the map's pixels, nearly all
                      poleward of 60 degrees. CLOUD_CURVE then keeps the thick clouds
                      and thins the haze, giving the same cover the globe had before (fitted to
                      the old map's levels at the same quantiles where clouds could be measured).
                      (NASA also published this cloud layer on its own, Visible Earth record 57747,
                      "cloud_combined"; no copy of it could be reached in Dec 2026.)
  clouds_s.webp       256 x 128: the same cover, small, for the Earth seen from far off on the
                      solar system, where it is a globe a dozen pixels across (spaceView.ts).
  earth-topology.png  2048 x 1024, grey. NOAA's ETOPO1 global relief model (ice surface: the top
                      of the Greenland and Antarctic ice sheets), every tenth sample (10 arc-
                      minutes), read from NOAA CoastWatch ERDDAP (dataset etopo180). Grey =
                      height above sea level x 0.04 (255 at about 6,400 m); sea is 0. The old map
                      measured to that same scale (mean difference 2.4 grey levels), so the
                      globe's relief shading did not change.
  earth-water.png     1600 x 800, grey: 255 water, 0 land, shades between on the coasts. NASA's
                      MODIS land/water mask (MOD44W, 250 m), read from NASA GIBS (layer
                      MODIS_Water_Mask) at 8192 x 4096 and averaged down. src/data/regions.ts
                      reads it too ("over the South Pacific").

The day map (earth-blue-marble.jpg and its _m and _s copies) is not made here. It is NASA's Blue
Marble Next Generation with shaded topography and bathymetry, a winter month of 2004; checked
against NASA GIBS's BlueMarble_ShadedRelief_Bathymetry it correlates 0.97 between 30 S and 30 N
(the seasons' snow and vegetation differ further north and south).

Politeness: one request at a time with a pause, a generic User-Agent, and every download is
kept in the folder given so a second run asks for nothing again.
"""

import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'textures'
AGENT = 'apsis-build-earth-maps/1.0 (one-off map build)'

GIBS = ('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap'
        '&VERSION=1.3.0&CRS=EPSG:4326&BBOX=-90,-180,90,180&STYLES=')
SOURCES = {
    'black-marble.png': GIBS + '&LAYERS=VIIRS_Black_Marble&FORMAT=image/png&WIDTH=4096&HEIGHT=2048',
    'water-mask.png': GIBS + '&LAYERS=MODIS_Water_Mask&FORMAT=image/png&TRANSPARENT=FALSE&WIDTH=8192&HEIGHT=4096',
    'bm2002-clouds.jpg': 'https://upload.wikimedia.org/wikipedia/commons/6/6b/Land_ocean_ice_cloud_hires.jpg',
    'bm2002-no-clouds.jpg': 'https://upload.wikimedia.org/wikipedia/commons/d/d6/Nasa_land_ocean_ice_8192.jpg',
    'etopo1-10min.asc': ('https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.esriAscii'
                         '?altitude%5B(-90.0):10:(90.0)%5D%5B(-180.0):10:(180.0)%5D'),
}

# (opacity measured, opacity drawn): the old map's levels at the same quantiles, over the pixels
# where the cloud could be measured (quantiles 10, 25, 50, 60, 70, 80, 85, 90, 95, 98).
CLOUD_CURVE = [(0.0, 0.0), (0.119, 0.008), (0.439, 0.035), (0.585, 0.051), (0.707, 0.082), (0.804, 0.169),
               (0.846, 0.247), (0.884, 0.38), (0.922, 0.62), (0.949, 0.831), (1.0, 1.0)]
GREY_PER_METRE = 0.04


def fetch(cache: Path, name: str) -> Path:
    path = cache / name
    if path.exists() and path.stat().st_size > 0:
        return path
    print(f'  downloading {name}')
    request = urllib.request.Request(SOURCES[name], headers={'User-Agent': AGENT})
    with urllib.request.urlopen(request, timeout=600) as response:
        path.write_bytes(response.read())
    time.sleep(2)
    return path


def night(cache: Path) -> None:
    image = Image.open(fetch(cache, 'black-marble.png')).convert('RGB')
    assert image.size == (4096, 2048), image.size
    image.save(OUT / 'earth-night.jpg', quality=90, optimize=True)


def fill_unknown(value: np.ndarray, weight: np.ndarray) -> np.ndarray:
    """Where weight is 0 the value is unknown: give it the average of the known values at the same
    latitude (each row of the map), carried on from the nearest row that has enough of them, and
    smoothed from row to row. Known pixels (weight 1) are kept as they are; between, a blend."""
    total = weight.sum(axis=1)
    row = (value * weight).sum(axis=1) / np.maximum(total, 1e-6)
    known = np.flatnonzero(total > 0.2 * value.shape[1])
    row = np.interp(np.arange(value.shape[0]), known, row[known])  # held at the ends: the poles
    kernel = np.hanning(65)
    row = np.convolve(np.pad(row, 32, mode='edge'), kernel / kernel.sum(), mode='valid')
    return weight * value + (1 - weight) * row[:, None]


def clouds(cache: Path) -> None:
    size = (4096, 2048)
    cloudy = np.asarray(Image.open(fetch(cache, 'bm2002-clouds.jpg')).convert('RGB').resize(size, Image.BOX), dtype=np.float32)
    clear = np.asarray(Image.open(fetch(cache, 'bm2002-no-clouds.jpg')).convert('RGB').resize(size, Image.BOX), dtype=np.float32)
    # The floor of 12 keeps JPEG noise over bright ground from reading as cloud.
    opacity = np.clip(((cloudy - clear) / np.maximum(255.0 - clear, 12.0)).mean(axis=2), 0.0, 1.0)
    # How much room the ground leaves for a cloud to show: none over ice and snow (unknown there).
    room = np.clip((255.0 - clear.mean(axis=2) - 20.0) / 40.0, 0.0, 1.0)
    opacity = fill_unknown(opacity, room * room * (3 - 2 * room))
    measured, drawn = zip(*CLOUD_CURVE)
    cover = np.interp(opacity, measured, drawn)
    grey = Image.fromarray(np.round(cover * 255).astype(np.uint8)).convert('RGB')
    grey.save(OUT / 'clouds.webp', quality=88, method=6)
    grey.resize((256, 128), Image.BOX).save(OUT / 'clouds_s.webp', quality=88, method=6)


def topology(cache: Path) -> None:
    lines = fetch(cache, 'etopo1-10min.asc').read_text().split('\n')
    header = {line.split()[0]: line.split()[1] for line in lines[:6]}
    cols, rows = int(header['ncols']), int(header['nrows'])
    height = np.array(' '.join(lines[6:]).split(), dtype=np.float32).reshape(rows, cols)  # first row is the north
    grey = np.clip(height * GREY_PER_METRE, 0, 255)
    image = Image.fromarray(grey.astype(np.float32), mode='F').resize((2048, 1024), Image.BILINEAR)
    Image.fromarray(np.round(np.asarray(image)).clip(0, 255).astype(np.uint8), mode='L').save(OUT / 'earth-topology.png', optimize=True)


def water(cache: Path) -> None:
    rgba = np.asarray(Image.open(fetch(cache, 'water-mask.png')).convert('RGB'), dtype=np.uint8)
    mask = (rgba.sum(axis=2) > 0).astype(np.float32) * 255  # GIBS draws water in light cyan, land in black
    small = Image.fromarray(mask, mode='F').resize((1600, 800), Image.BOX)
    Image.fromarray(np.round(np.asarray(small)).clip(0, 255).astype(np.uint8), mode='L').save(OUT / 'earth-water.png', optimize=True)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    for step in (night, clouds, topology, water):
        print(step.__name__)
        step(cache)
    print('done: public/textures/earth-night.jpg, clouds.webp, clouds_s.webp, earth-topology.png, earth-water.png')


if __name__ == '__main__':
    main()

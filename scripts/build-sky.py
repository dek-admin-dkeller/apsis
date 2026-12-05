#!/usr/bin/env python3
"""scripts/build-sky.py: how the sky's data files were made (stars, constellations, Milky Way).

    python3 scripts/build-sky.py <a folder for the downloads> [--only stars|figures|milkyway]

Run by hand, once (and again only to change a file); the results are committed. It needs Python
with Pillow and NumPy, which are not dependencies of the project itself: nothing in
`npm run build` calls this. Each source is downloaded ONCE into the folder given (a file already
there is not asked for again) and its SHA-256 is checked against the one recorded below, so the
same bytes always give the same files. docs/DATA.md and the About sheet carry the credits.

What it reads, and the terms each publisher states (all checked at the source on 5 Dec 2026):

  HYG v4.4 (D. Nash, astronexus; 12 Jul 2026), 119,614 stars merged from ESA's Hipparcos
      catalogue, the Yale Bright Star Catalogue and the Gliese catalogue.
      https://codeberg.org/astronexus/hyg  (data/hyg/CURRENT/hyg_v44.csv.gz)
      "This work is licensed under a Creative Commons Attribution-ShareAlike 4.0 International
      License" (the repository's README and data/hyg/CURRENT/LICENSE).
  Stellarium's "Modern (IAU)" sky culture, v26.3 (28 Sep 2026): the 88 constellation figures of
      the IAU and Sky & Telescope as lines between Hipparcos numbers, the 88 names, and the IAU
      boundaries as 781 edges at their defining equinox, B1875.0.
      https://github.com/Stellarium/stellarium/tree/v26.3/skycultures/modern_iau
      "License: CC BY-SA 4.0", authors "Stellarium's team" (description.md). The boundary edges
      come from P. Barbier's transcription of Delporte's 1930 tables
      (https://pbarbier.com/constellations/boundaries.html), whose terms of use put the site's
      original content under CC BY-SA 4.0 as well.
  ESA Gaia, "The colour of the sky from Gaia's Early Data Release 3", equirectangular, 16000 x
      8000 (3 Dec 2020).
      https://sci.esa.int/web/gaia/-/the-colour-of-the-sky-from-gaia-s-early-data-release-3-equirectangular-projection
      "Copyright: ESA/Gaia/DPAC; CC BY-SA 3.0 IGO. Acknowledgement: A. Moitinho".

What it writes. Each is a work derived from one CC BY-SA source and nothing else, so each stays
a separate file under its source's licence (docs/DATA.md, "The sky", says so and gives each credit):

  public/data/stars.bin            every star of HYG to V = 7.0, brightest first (CC BY-SA 4.0)
  public/data/starnames.json       proper names and Bayer / Flamsteed letters (CC BY-SA 4.0)
  public/data/constellations.json  figures, names, boundary edges (CC BY-SA 4.0)
  public/textures/milkyway.webp    4096 x 2048 (+ _m 2048, _s 1024) (CC BY-SA 3.0 IGO)

WHY V = 7.0. The eye's limit under a dark sky is about 6.5, and 7.0 on the best nights for a
practised observer, so the file holds every star anyone can see without an instrument and a
little more for a zoomed view. Hipparcos is complete to V = 7.3 over the whole sky, so a cut at
7.0 is a true cut: no patch of sky is thinner because the catalogue ran out. It is 15,556
stars and 373 kB (about 325 kB as the server sends it). 7.5 would be 25,800 stars, the fainter
ones unseen by anyone and, drawn as points, a grey grain over the Milky Way.

STARS: what is kept, dropped and changed.
  - The Sun's row is left out.
  - A row with no Hipparcos number that is the secondary of a row that HAS one is left out: the
    Hipparcos magnitude of a close pair is the light of both (Capella 0.08, Castor 1.58,
    Porrima 2.74), so drawing the Gliese catalogue's companion as well would count it twice.
    The rows dropped are printed.
  - Every star a constellation line uses is kept whatever its magnitude (none is fainter than
    the limit today; the rule is there so a figure can never lose a star).
  - Xi Ursae Majoris, which HYG has only as two Gliese rows, is given its Hipparcos number
    (HIP_FOR_ROW) so that the Great Bear's figure can name it.
  - Nothing is moved, merged or invented. Positions are HYG's (equinox and epoch J2000.0),
    proper motions HYG's (milliarcseconds a year; the one in right ascension already times
    cos Dec, as in Hipparcos), V and B-V HYG's.

stars.bin, little-endian. Header, 16 bytes: the letters "APST"; uint16 version (1); uint16 bytes
per star (24); uint32 number of stars; int16 limiting magnitude x 100; uint16 zero. Then one
record per star, brightest first:
    int32   right ascension, milliarcseconds (0 ... 1,296,000,000)
    int32   declination, milliarcseconds
    float32 proper motion in right ascension x cos Dec, milliarcseconds a year
    float32 proper motion in declination, milliarcseconds a year
    int16   V magnitude x 100
    int16   B-V x 1000 (32767 = not measured)
    uint32  Hipparcos number (0 = none)

MILKY WAY: what is done to ESA's picture (the changes CC BY-SA asks us to state).
  1. Averaged down from 16000 x 8000 to 8000 x 4000.
  2. Point stars removed: the picture is a map of the summed light of 1.8 billion stars, and
     the brighter ones show as dots. Every star in stars.bin is drawn by Apsis as a point of
     its own, so its dot in the picture is filled with the median of the ring round it, and a
     5-pixel median then takes out the remaining specks (stars of magnitude 7 to 11, too faint
     for the eye to separate). What is left is the glow the eye sees.
  3. Turned from galactic coordinates (the centre in the middle, longitude growing leftwards)
     to the equator and equinox of J2000 with the IAU's rotation matrix (the one Hipparcos
     defined), laid out as three.js maps a sphere seen from inside: north up, right ascension
     12 h at the left edge, growing to the right.
  4. The level of the empty sky far from the Milky Way is taken off (the picture is stretched
     for print and its darkest sky is a mid grey, which on a screen is fog), and the rest is
     put through one curve. No structure is added.
  5. Resized to 4096, 2048 and 1024 wide and saved as WebP.
The script then checks its own turn: the brightest patch must lie within 8 degrees of the
galactic centre and the Large Magellanic Cloud within 1.5 degrees of its catalogued place.
"""

import csv
import gzip
import hashlib
import json
import math
import os
import struct
import sys
import time
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
DATA = os.path.join(ROOT, 'public', 'data')
TEXTURES = os.path.join(ROOT, 'public', 'textures')
AGENT = 'apsis-build-sky/1.0 (a hand-run build script; one download per file)'
CHECKED = '2026-12-05'

SOURCES = {
    'hyg': {
        'file': 'hyg_v44.csv.gz',
        'url': 'https://codeberg.org/astronexus/hyg/media/branch/main/data/hyg/CURRENT/hyg_v44.csv.gz',
        'sha256': '00b349893b9a53106dd488d8371e8d2fa586043e500bb3cdb8bff3931682197d',
    },
    'figures': {
        'file': 'modern_iau-index.json',
        'url': 'https://raw.githubusercontent.com/Stellarium/stellarium/v26.3/skycultures/modern_iau/index.json',
        'sha256': '2b7aa4fa2860566ea68aca0c0b087ba815aea38a92d1bb9b3c04b6c0758f726b',
    },
    'gaia': {
        'file': 'Gaia_EDR3_flux_cartesian_16k.png',
        'url': 'https://sci.esa.int/documents/33580/35361/Gaia_EDR3_flux_cartesian_16k.png/f116e989-fc70-0dac-e453-f1f2141420be?version=1.0&t=1606986368242&download=true',
        'sha256': '10a372d392e9493f6333b7f782e6a973742b71a8da8adc926e0129807462b7e9',
    },
}

LIMIT_MAG = 7.0
# HYG lists Xi Ursae Majoris (Alula Australis, the Great Bear's hind paw) only as the two
# components of the Gliese catalogue, with no Hipparcos number; the figures name it HIP 55203.
# Its brighter component's row is given that number (same star, same place to 4 arcseconds).
HIP_FOR_ROW = {'118742': 55203}
GREEK = {
    'Alp': 'α', 'Bet': 'β', 'Gam': 'γ', 'Del': 'δ', 'Eps': 'ε', 'Zet': 'ζ', 'Eta': 'η', 'The': 'θ', 'Iot': 'ι',
    'Kap': 'κ', 'Lam': 'λ', 'Mu': 'μ', 'Nu': 'ν', 'Xi': 'ξ', 'Omi': 'ο', 'Pi': 'π', 'Rho': 'ρ', 'Sig': 'σ',
    'Tau': 'τ', 'Ups': 'υ', 'Phi': 'φ', 'Chi': 'χ', 'Psi': 'ψ', 'Ome': 'ω',
}
SUPERSCRIPT = {'1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹'}


def fetch(cache, key):
    """The source file, downloaded once into the cache folder and checked against its checksum."""
    source = SOURCES[key]
    path = os.path.join(cache, source['file'])
    if not os.path.exists(path):
        print(f"downloading {source['url']}")
        request = urllib.request.Request(source['url'], headers={'User-Agent': AGENT})
        with urllib.request.urlopen(request, timeout=600) as response, open(path + '.part', 'wb') as out:
            while True:
                block = response.read(1 << 20)
                if not block:
                    break
                out.write(block)
        os.replace(path + '.part', path)
        time.sleep(1.5)  # never two requests in a row to anyone
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for block in iter(lambda: handle.read(1 << 20), b''):
            digest.update(block)
    if digest.hexdigest() != source['sha256']:
        sys.exit(f"{source['file']}: checksum {digest.hexdigest()} is not the recorded {source['sha256']}.\n"
                 'The publisher changed the file: read what changed before recording the new checksum.')
    return path


# ── Stars and constellations ─────────────────────────────────────────────────────────────

def read_figures(cache):
    with open(fetch(cache, 'figures'), encoding='utf-8') as handle:
        return json.load(handle)


def figure_hips(culture):
    return {hip for con in culture['constellations'] for line in con['lines'] for hip in line}


def bayer_name(row):
    """'α CMa', 'π³ Ori', '61 Cyg' from HYG's bayer / flam / con columns; '' when it has neither."""
    con = row['con']
    if row['bayer']:
        letter, _, number = row['bayer'].partition('-')
        greek = GREEK.get(letter)
        if greek:
            return f"{greek}{SUPERSCRIPT.get(number, '')} {con}"
        return f"{letter} {con}"  # a Latin letter (p Eri)
    if row['flam']:
        return f"{row['flam']} {con}"
    return ''


def build_stars(cache):
    culture = read_figures(cache)
    needed = figure_hips(culture)
    with gzip.open(fetch(cache, 'hyg'), 'rt', encoding='utf-8', newline='') as handle:
        rows = list(csv.DictReader(handle))
    by_id = {row['id']: row for row in rows}
    for row_id, hip in HIP_FOR_ROW.items():
        if by_id[row_id]['hip'] or by_id[row_id]['proper'] != 'Alula Australis':
            sys.exit(f'HYG row {row_id} is no longer the star HIP_FOR_ROW expects: check it')
        by_id[row_id]['hip'] = str(hip)
    kept, doubled = [], []
    for row in rows:
        if row['proper'] == 'Sol' or not row['mag']:
            continue
        hip = int(row['hip']) if row['hip'] else 0
        if float(row['mag']) > LIMIT_MAG and hip not in needed:
            continue
        primary = by_id.get(row['comp_primary'])
        if not hip and primary is not None and primary is not row and primary['hip']:
            doubled.append(row)
            continue
        kept.append(row)
    kept.sort(key=lambda row: (float(row['mag']), int(row['id'])))
    have = {int(row['hip']) for row in kept if row['hip']}
    missing = sorted(needed - have)
    if missing:
        sys.exit(f'constellation lines use Hipparcos numbers HYG does not have: {missing}')
    faint = [row for row in kept if float(row['mag']) > LIMIT_MAG]

    out = bytearray(struct.pack('<4sHHIhH', b'APST', 1, 24, len(kept), round(LIMIT_MAG * 100), 0))
    names = []
    for index, row in enumerate(kept):
        ra_mas = round(float(row['ra']) * 15 * 3600000) % 1296000000
        dec_mas = round(float(row['dec']) * 3600000)
        bv = round(float(row['ci']) * 1000) if row['ci'] else 32767
        out += struct.pack('<iiffhhI', ra_mas, dec_mas, float(row['pmra'] or 0), float(row['pmdec'] or 0),
                           round(float(row['mag']) * 100), bv, int(row['hip']) if row['hip'] else 0)
        proper, letters = row['proper'], bayer_name(row)
        # Flamsteed numbers alone only for stars the eye picks out easily; Bayer letters always.
        if not row['bayer'] and float(row['mag']) > 5.5:
            letters = ''
        if proper or letters:
            names.append([index, proper, letters])
    with open(os.path.join(DATA, 'stars.bin'), 'wb') as handle:
        handle.write(out)
    meta = {
        'about': 'Names of the stars in stars.bin: [index in that file, IAU proper name, Bayer or Flamsteed designation].',
        'source': 'HYG v4.4 (D. Nash, astronexus), https://codeberg.org/astronexus/hyg',
        'sourceSha256': SOURCES['hyg']['sha256'],
        'license': 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
        'changes': 'Stars to V 7.0 only; the Sun and companions already counted in a Hipparcos magnitude left out; columns reduced; packed as binary.',
        'checked': CHECKED,
        'limitMag': LIMIT_MAG,
        'sourceRows': len(rows),
        'stars': len(kept),
        'doubledLeftOut': len(doubled),
        'figureStarsBelowLimit': len(faint),
        'names': names,
    }
    with open(os.path.join(DATA, 'starnames.json'), 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(meta, handle, ensure_ascii=False, separators=(',', ':'))
    print(f'stars.bin: {len(kept)} stars to V {LIMIT_MAG}, {len(out)} bytes; {len(names)} named')
    print(f'  left out as already counted in a Hipparcos magnitude ({len(doubled)}):')
    for row in doubled:
        primary = by_id[row['comp_primary']]
        print(f"    {row['gl'] or row['id']:<12} V {row['mag']:>5}  companion of HIP {primary['hip']} {primary['proper'] or primary['bf']} (V {primary['mag']})")
    print(f'  figure stars fainter than the limit, kept: {[(r["hip"], r["mag"]) for r in faint]}')
    return kept


def sexagesimal(text):
    sign = -1 if text.startswith('-') else 1
    parts = [float(x) for x in text.lstrip('+-').split(':')]
    return sign * (parts[0] + parts[1] / 60 + parts[2] / 3600)


def build_figures(cache):
    culture = read_figures(cache)
    constellations = []
    for con in culture['constellations']:
        abbr = con['id'].split()[-1]
        name = con['common_name']
        constellations.append({'abbr': abbr, 'name': name['native'], 'english': name.get('byname') or name['english'], 'lines': con['lines']})
    # An edge runs along a meridian ('M') or a parallel ('P') of the B1875.0 grid. Kept as 0 or
    # 1, the right ascension and declination of both ends in degrees, and the two constellations
    # it parts (Serpens is two areas, its head and its tail: both are 'Ser'). A parallel runs
    # from the first end EASTWARDS to the second (checked: none is longer than 9 hours).
    abbr = {con['id'].split()[-1].upper(): con['id'].split()[-1] for con in culture['constellations']}
    abbr.update({'SER1': 'Ser', 'SER2': 'Ser'})
    edges = []
    for edge in culture['edges']:
        _, kind, ra1, dec1, ra2, dec2, one, other = edge.split()
        edges.append([1 if kind[0] == 'P' else 0, round(sexagesimal(ra1) * 15, 5), round(sexagesimal(dec1), 5),
                      round(sexagesimal(ra2) * 15, 5), round(sexagesimal(dec2), 5), abbr[one], abbr[other]])
    doc = {
        'about': 'The 88 IAU constellations: figure lines as chains of Hipparcos numbers, and the IAU boundaries (Delporte 1930) as edges along meridians (0) and parallels (1) of the B1875.0 grid, [kind, RA1, Dec1, RA2, Dec2 (degrees), the two constellations it parts].',
        'source': "Stellarium 'Modern (IAU)' sky culture, v26.3, https://github.com/Stellarium/stellarium/tree/v26.3/skycultures/modern_iau ; figures by the IAU and Sky & Telescope; boundary edges after P. Barbier, https://pbarbier.com/constellations/boundaries.html",
        'sourceSha256': SOURCES['figures']['sha256'],
        'license': 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
        'changes': 'Figure lines, names and boundary edges only; edges as decimal degrees.',
        'checked': CHECKED,
        'boundaryEquinox': 'B1875.0',
        'constellations': constellations,
        'edges': edges,
    }
    with open(os.path.join(DATA, 'constellations.json'), 'w', encoding='utf-8', newline='\n') as handle:
        json.dump(doc, handle, ensure_ascii=False, separators=(',', ':'))
    segments = sum(len(line) - 1 for con in constellations for line in con['lines'])
    print(f'constellations.json: {len(constellations)} figures, {segments} line segments, {len(edges)} boundary edges')


# ── The Milky Way ────────────────────────────────────────────────────────────────────────

# Equatorial J2000 → galactic (ESA 1997, The Hipparcos and Tycho Catalogues, vol. 1, eq. 1.5.11).
TO_GALACTIC = (
    (-0.0548755604, -0.8734370902, -0.4838350155),
    (0.4941094279, -0.4448296300, 0.7469822445),
    (-0.8676661490, -0.1980763734, 0.4559837762),
)


def build_milky_way(cache, stars):
    import numpy as np
    from PIL import Image, ImageFilter
    Image.MAX_IMAGE_PIXELS = None

    print('milky way: reading the 16k picture')
    picture = Image.open(fetch(cache, 'gaia')).convert('RGB')
    W, H = 8000, 4000
    picture = picture.resize((W, H), Image.BOX)
    source = np.asarray(picture, dtype=np.uint8).copy()
    rot = np.array(TO_GALACTIC)

    def source_xy(ra_deg, dec_deg):
        """Where a J2000 direction falls in ESA's picture (pixels at W x H)."""
        ra, dec = math.radians(ra_deg), math.radians(dec_deg)
        g = rot @ np.array([math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)])
        lon, lat = math.degrees(math.atan2(g[1], g[0])), math.degrees(math.asin(max(-1, min(1, g[2]))))
        return ((0.5 - lon / 360) % 1) * W, (0.5 - lat / 180) * H

    # 2. Each catalogue star's dot → the median of the ring round it. Brighter stars are wider.
    filled = 0
    for row in stars:
        mag = float(row['mag'])
        x, y = source_xy(float(row['ra']) * 15, float(row['dec']))
        radius = 2 if mag > 5.5 else 3 if mag > 4 else 5 if mag > 2 else 8
        stretch = 1 / max(0.2, math.cos(math.radians((0.5 - y / H) * 180)))  # the map widens towards its poles
        rx = min(60, int(math.ceil(radius * stretch)))
        y0, y1 = max(0, int(y) - radius), min(H, int(y) + radius + 1)
        xs = np.arange(int(x) - rx, int(x) + rx + 1) % W
        ring_y = [yy for yy in (int(y) - radius - 2, int(y) - radius - 1, int(y) + radius + 1, int(y) + radius + 2) if 0 <= yy < H]
        if not ring_y or y1 <= y0:
            continue
        ring = source[np.ix_(ring_y, xs)].reshape(-1, 3)
        source[np.ix_(np.arange(y0, y1), xs)] = np.median(ring, axis=0).astype(np.uint8)
        filled += 1
    print(f'  {filled} catalogue stars filled in')
    smooth = Image.fromarray(source).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    source = np.asarray(smooth, dtype=np.float32)

    # 3. Galactic → equatorial, in the layout three.js gives a sphere: u = 0 is RA 12 h.
    OW, OH = 8192, 4096
    out = np.zeros((OH, OW, 3), dtype=np.float32)
    ra = (np.arange(OW, dtype=np.float64) + 0.5) / OW * 2 * np.pi + np.pi
    cos_ra, sin_ra = np.cos(ra), np.sin(ra)
    for j in range(OH):
        dec = (0.5 - (j + 0.5) / OH) * np.pi
        eq = np.stack([np.cos(dec) * cos_ra, np.cos(dec) * sin_ra, np.full(OW, np.sin(dec))])
        g = rot @ eq
        lon, lat = np.arctan2(g[1], g[0]), np.arcsin(np.clip(g[2], -1, 1))
        x = ((0.5 - lon / (2 * np.pi)) % 1) * W - 0.5
        y = np.clip((0.5 - lat / np.pi) * H - 0.5, 0, H - 1.001)
        x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
        fx, fy = (x - x0)[:, None].astype(np.float32), (y - y0)[:, None].astype(np.float32)
        xa, xb = x0 % W, (x0 + 1) % W
        out[j] = (source[y0, xa] * (1 - fx) + source[y0, xb] * fx) * (1 - fy) + (source[y0 + 1, xa] * (1 - fx) + source[y0 + 1, xb] * fx) * fy

    # 4. Take off the empty sky's level and shape what is left. The floor is measured where the
    # Milky Way is not: the median within 15 degrees of each galactic pole.
    def patch(ra_deg, dec_deg, half_deg):
        u = ((ra_deg - 180) / 360) % 1
        cx, cy = int(u * OW), int((0.5 - dec_deg / 180) * OH)
        half_y = int(half_deg / 180 * OH)
        half_x = int(half_y / max(0.3, math.cos(math.radians(dec_deg))))
        return out[max(0, cy - half_y):cy + half_y, np.arange(cx - half_x, cx + half_x) % OW]

    floor = np.minimum(np.median(patch(192.86, 27.13, 15).reshape(-1, 3), axis=0), np.median(patch(12.86, -27.13, 15).reshape(-1, 3), axis=0))
    print(f'  empty-sky level (galactic poles): {np.round(floor, 1)}')
    lifted = np.clip(out - floor * FLOOR_SHARE, 0, None) / (255 - floor * FLOOR_SHARE)
    shaped = np.clip(lifted, 0, 1) ** GAMMA * GAIN
    result = (np.clip(shaped, 0, 1) * 255 + 0.5).astype(np.uint8)

    # The script's own check of the turn.
    grey = shaped.sum(axis=2)
    small = np.asarray(Image.fromarray((np.clip(grey / grey.max(), 0, 1) * 255).astype(np.uint8)).resize((1024, 512), Image.BOX), dtype=np.float32)

    def where(u, v):
        ra_deg, dec_deg = (u * 360 + 180) % 360, (0.5 - v) * 180
        return ra_deg, dec_deg

    def apart(a, b):
        (ra1, dec1), (ra2, dec2) = [(math.radians(p[0]), math.radians(p[1])) for p in (a, b)]
        c = math.sin(dec1) * math.sin(dec2) + math.cos(dec1) * math.cos(dec2) * math.cos(ra1 - ra2)
        return math.degrees(math.acos(max(-1, min(1, c))))

    blur = np.asarray(Image.fromarray(small.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), dtype=np.float32)
    jy, jx = np.unravel_index(np.argmax(blur), blur.shape)
    peak = where((jx + 0.5) / 1024, (jy + 0.5) / 512)
    centre_off = apart(peak, (266.405, -28.936))
    # The Large Magellanic Cloud: the brightest spot within 8 degrees of its catalogued centre.
    lmc = (80.894, -69.756)
    best, best_at = -1, None
    blur2 = np.asarray(Image.fromarray(small.astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), dtype=np.float32)
    for yy in range(512):
        for xx in range(1024):
            at = where((xx + 0.5) / 1024, (yy + 0.5) / 512)
            if abs(at[1] - lmc[1]) < 8 and apart(at, lmc) < 8 and blur2[yy, xx] > best:
                best, best_at = blur2[yy, xx], at
    lmc_off = apart(best_at, lmc)
    print(f'  brightest patch at RA {peak[0]:.1f} Dec {peak[1]:.1f}: {centre_off:.2f} deg from the galactic centre')
    print(f'  Large Magellanic Cloud found {lmc_off:.2f} deg from RA 80.89 Dec -69.76')
    if centre_off > 8 or lmc_off > 1.5:
        sys.exit('the turn from galactic to equatorial coordinates is wrong: nothing written')

    # 5. Three sizes.
    full = Image.fromarray(result)
    for suffix, width, quality in (('', 4096, 86), ('_m', 2048, 86), ('_s', 1024, 84)):
        path = os.path.join(TEXTURES, f'milkyway{suffix}.webp')
        full.resize((width, width // 2), Image.LANCZOS).save(path, 'WEBP', quality=quality, method=6)
        print(f'  {os.path.relpath(path, ROOT)}: {os.path.getsize(path)} bytes')


# How the picture's levels become the texture's (step 4). ESA's picture is stretched for print:
# 90 % of the pole's level comes off (all of it would clip the faint outer disc to black), then
# a gamma a little over 1 deepens the fall-off from the band so the sky between is dark, and a
# gain brings the star clouds of Sagittarius back to a strong but unclipped white.
FLOOR_SHARE = 0.9
GAMMA = 1.25
GAIN = 1.3


def main():
    args = sys.argv[1:]
    only = None
    if '--only' in args:
        at = args.index('--only')
        only = args[at + 1] if at + 1 < len(args) else ''
        del args[at:at + 2]
    if len(args) != 1 or only not in (None, 'stars', 'figures', 'milkyway'):
        sys.exit('usage: python3 scripts/build-sky.py <a folder for the downloads> [--only stars|figures|milkyway]')
    cache = args[0]
    os.makedirs(cache, exist_ok=True)
    stars = build_stars(cache) if only in (None, 'stars', 'milkyway') else None
    if only in (None, 'figures'):
        build_figures(cache)
    if only in (None, 'milkyway'):
        build_milky_way(cache, stars)


if __name__ == '__main__':
    main()

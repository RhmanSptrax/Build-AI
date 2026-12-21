#!/usr/bin/env python3
"""Generate HD (512x512) procedural recreations of Uni editor textures.

Names/order transcribed from user screenshots of Uni Texture > Picks
21 Dec 2026 (11 screenshots). Images are redrawn procedurally to match
the screenshot thumbnails as closely as possible; they are NOT the
original Uni texture files. tilingMode/tilingValue stay null until the
user explains them.
"""
import hashlib, json, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 512
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'textures')
DATA = os.path.join(os.path.dirname(__file__), '..', 'data')

# Order exactly as panel: My/Picks top-to-bottom, left-to-right.
NAMES = [
 'No texture','No texture Soft Light','Translucent','Water','Rough marble',
 'Purple and black squares','Yellow and blue stripes','Large polka dot pattern',
 'Large bathroom tiles','Raw wood grain','Yellow tiles','Brown garden stone bricks',
 'Bathroom tiles','Colored terrazzo','Wooden floors','Irregular tiles','Terrazzo',
 'Light-colored grid','Stone bricks','Geometric stone patterns','Splicing stone grain',
 'Sand','Glowing','Long wooden floors','Concrete','Non-slip steel plate','Copse',
 'Cracked soil','Rainbow','Linear Gradient','Radial Gradient','Stone','Earth',
 'Realistic meadows','Macadam','Magma','Foliage','Realistic desert','Swamp','Thread','Cheese','Ice',
 'Snow','Alloy','Gold','Silver','Jadeite','Ruby','Sapphire','Aluminum foil','Cement',
 'Red brick wall-window','Bark','Spacecraft','Mayan stone','Red brick wall',
 'Camouflage','Small tile floors','Stained glass','Wood grain','Wooden box','Eyeball',
 'Flax','Carbon fiber','Bear hair','Marbled','Sheet metal 1','Parquet flooring',
 'Sheet metal 2','White walls','Concrete','Tile','Scales','Stone','Rock',
 'Heavenly body','Stone House','Checkerboard','Moss','Rust','Corrugated metal',
 'Scarred metal','Damaged concrete','Riveted metal','Classic camouflage','Birch bark',
 'Bamboo board','Glass curtain wall','Honeycomb','Leather','Carpet tiles',
 'Chip circuits','Wavy stripes','Cogs','Fossil',
]

def slug(name, seen):
    base = ''.join(c if c.isalnum() else '-' for c in name.lower()).strip('-')
    while '--' in base: base = base.replace('--', '-')
    seen[base] = seen.get(base, 0) + 1
    return base if seen[base] == 1 else f'{base}-{seen[base]}'

def rng_for(s):
    return random.Random(int(hashlib.md5(s.encode()).hexdigest()[:8], 16))

def hx(c): return tuple(int(c[i:i+2], 16) for i in (1, 3, 5))
def mix(a, b, t): return tuple(int(a[i] + (b[i]-a[i])*t) for i in range(3))
def shade(c, f): return tuple(max(0, min(255, int(v*f))) for v in c)

def noise_img(rng, base, amp=18, scale=64):
    small = np.random.default_rng(rng.randrange(1 << 30)).normal(0, amp, (scale, scale))
    n = np.array(Image.fromarray(((small - small.min()) * 255 / max(1, small.ptp())).astype('uint8')).resize((S, S), Image.BICUBIC), float)
    n = (n - 127.5) * (amp * 2 / 255)
    arr = np.clip(np.array(base, float)[None, None, :] + n[:, :, None], 0, 255)
    return Image.fromarray(arr.astype('uint8'))

def speckle(img, rng, colors, n=2600, rmax=3):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, r = rng.randrange(S), rng.randrange(S), rng.uniform(0.6, rmax)
        d.ellipse([x-r, y-r, x+r, y+r], fill=rng.choice(colors))
    return img

def blobs(img, rng, colors, n=90, rmin=18, rmax=80):
    ov = Image.new('RGB', (S, S), (0, 0, 0)); d = ImageDraw.Draw(ov)
    for _ in range(n):
        x, y = rng.randrange(-40, S+40), rng.randrange(-40, S+40)
        r = rng.uniform(rmin, rmax); c = rng.choice(colors)
        pts = [(x + r*math.cos(a)*rng.uniform(.6, 1.15), y + r*math.sin(a)*rng.uniform(.6, 1.15))
               for a in [i*math.pi/5 for i in range(10)]]
        d.polygon(pts, fill=c)
    ov = ov.filter(ImageFilter.GaussianBlur(3))
    return Image.blend(img, Image.composite(ov, img, ov.convert('L').point(lambda v: 255 if v else 0)), 0.85)

def cracks(img, rng, color, n=26, steps=26):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, a = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(0, 6.28)
        for _ in range(steps):
            nx, ny = x + math.cos(a)*rng.uniform(8, 22), y + math.sin(a)*rng.uniform(8, 22)
            d.line([x, y, nx, ny], fill=color, width=rng.choice([1, 2, 2, 3]))
            x, y, a = nx, ny, a + rng.uniform(-0.9, 0.9)
    return img

def veins(img, rng, color, n=14):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y = rng.uniform(0, S), 0
        pts = []
        while y < S:
            pts.append((x, y)); x += rng.uniform(-26, 26); y += rng.uniform(18, 42)
        d.line(pts, fill=color, width=rng.choice([1, 2, 3]))
    return img

def grid(img, cell, line, width=4, offset=0):
    d = ImageDraw.Draw(img)
    for i in range(-1, S//cell + 2):
        p = i*cell + offset
        d.line([p, 0, p, S], fill=line, width=width)
        d.line([0, p, S, p], fill=line, width=width)
    return img

def bricks(base, mortar, rng, bw=128, bh=52, vary=0.16):
    img = Image.new('RGB', (S, S), mortar); d = ImageDraw.Draw(img)
    row = 0
    for y in range(-bh, S+bh, bh):
        off = (bw//2) if row % 2 else 0
        for x in range(-bw, S+bw, bw):
            c = shade(base, rng.uniform(1-vary, 1+vary))
            d.rounded_rectangle([x+off+3, y+3, x+off+bw-3, y+bh-3], 5, fill=c)
            for _ in range(26):
                px, py = rng.uniform(x+off+6, x+off+bw-6), rng.uniform(y+6, y+bh-6)
                d.point((px, py), fill=shade(c, rng.uniform(.8, 1.15)))
        row += 1
    return img

def planks(base, rng, vertical=False, pw=86, grain=0.35):
    img = noise_img(rng, base, 10, 96); d = ImageDraw.Draw(img)
    for start in range(0, S, pw):
        c = shade(base, rng.uniform(.9, 1.1))
        if vertical: d.rectangle([start, 0, start+pw, S], fill=c)
        else: d.rectangle([0, start, S, start+pw], fill=c)
        for _ in range(34):
            off = rng.uniform(4, pw-4); amp = rng.uniform(1, 5); ph = rng.uniform(0, 6)
            pts = []
            for t in range(0, S+16, 16):
                w = math.sin(t/70 + ph)*amp
                pts.append((start+off+w, t) if vertical else (t, start+off+w))
            d.line(pts, fill=shade(c, rng.uniform(1-grain, 1+grain*.6)), width=1)
        if vertical: d.line([start, 0, start, S], fill=shade(base, .62), width=3)
        else: d.line([0, start, S, start], fill=shade(base, .62), width=3)
    return img

def chips(img, rng, colors, n=420, rmax=13):
    d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(2, rmax)
        pts = [(x+r*math.cos(a)*rng.uniform(.5, 1), y+r*math.sin(a)*rng.uniform(.5, 1))
               for a in [rng.uniform(0, 6.28) for _ in range(5)]]
        d.polygon(pts, fill=rng.choice(colors))
    return img

def metal(base, rng, vertical_lines=True):
    img = noise_img(rng, base, 9, 160); d = ImageDraw.Draw(img)
    for i in range(0, S, 2):
        f = 1 + 0.10*math.sin(i/9) + rng.uniform(-.03, .03)
        c = shade(base, f)
        if vertical_lines: d.line([i, 0, i, S], fill=c)
        else: d.line([0, i, S, i], fill=c)
    return img

def gradient(stops, radial=False):
    arr = np.zeros((S, S, 3), float)
    yy, xx = np.mgrid[0:S, 0:S]
    t = np.sqrt(((xx-S/2)/(S/2))**2 + ((yy-S/2)/(S/2))**2)/1.42 if radial else yy/(S-1)
    cols = [hx(c) for c in stops]
    for i in range(len(cols)-1):
        m = (t >= i/(len(cols)-1)) & (t <= (i+1)/(len(cols)-1))
        f = (t[m]*(len(cols)-1) - i)[:, None]
        arr[m] = np.array(cols[i])*(1-f) + np.array(cols[i+1])*f
    arr[t > 1] = cols[-1]
    return Image.fromarray(np.clip(arr, 0, 255).astype('uint8'))

def facets(base, rng, colors, n=130):
    img = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(img)
    for _ in range(n):
        x, y, r = rng.uniform(-40, S+40), rng.uniform(-40, S+40), rng.uniform(26, 95)
        pts = [(x+r*math.cos(a), y+r*math.sin(a)) for a in
               sorted(rng.uniform(0, 6.28) for _ in range(rng.choice([3, 4, 5])))]
        d.polygon(pts, fill=rng.choice(colors), outline=shade(base, 1.25))
    return img

def make(name, sl):
    rng = rng_for(sl)
    H = hx
    # --- specific patterns first ---
    if name == 'No texture': return Image.new('RGB', (S, S), (255, 255, 255))
    if name == 'No texture Soft Light':
        img = gradient(['#ffffff', '#e9e9e9']); return speckle(img, rng, [(250,)*3], 300, 2)
    if name == 'Translucent': return gradient(['#f4ead8', '#e6d9c2', '#f7f0e0'])
    if name == 'Glowing': return speckle(gradient(['#ff3b30', '#e80f0f', '#c40000']), rng, [H('#ff7a5c'), H('#ffd2b0')], 500, 4)
    if name == 'Rainbow': return gradient(['#ff004c', '#ff8a00', '#ffee00', '#00c853', '#00b0ff', '#7c4dff', '#ff00a8'])
    if name == 'Linear Gradient': return gradient(['#ffffff', '#9a9a9a', '#000000'])
    if name == 'Radial Gradient': return gradient(['#ffffff', '#bdbdbd', '#555555'], radial=True)
    if name == 'Purple and black squares':
        img = Image.new('RGB', (S, S), H('#2a0a12')); d = ImageDraw.Draw(img)
        for y in range(4):
            for x in range(4):
                if (x+y) % 2 == 0: d.rectangle([x*128, y*128, x*128+128, y*128+128], fill=H('#ff4fc3'))
        return speckle(img, rng, [H('#d6339e'), H('#47101f')], 900, 3)
    if name == 'Checkerboard':
        img = Image.new('RGB', (S, S), (240, 240, 240)); d = ImageDraw.Draw(img)
        for y in range(4):
            for x in range(4):
                if (x+y) % 2: d.rectangle([x*128, y*128, x*128+128, y*128+128], fill=(25, 25, 25))
        return img
    if name == 'Yellow and blue stripes':
        img = Image.new('RGB', (S, S), H('#f2e3a1')); d = ImageDraw.Draw(img)
        for y in range(0, S, 128):
            d.rectangle([0, y+42, S, y+86], fill=H('#57b7bd'))
        return speckle(img, rng, [H('#e8d488'), H('#3f9aa3')], 700, 2)
    if name == 'Wavy stripes':
        img = Image.new('RGB', (S, S), H('#1267c9')); d = ImageDraw.Draw(img)
        for row in range(6):
            for wdt, col in [(13, H('#7fd4ff')), (5, H('#c9f2ff'))]:
                pts = [(x, 45+row*86+16*math.sin(x/52+row)) for x in range(0, S+8, 8)]
                d.line(pts, fill=col, width=wdt)
        return img
    if name == 'Large polka dot pattern':
        img = noise_img(rng, H('#b9a7d9'), 8); d = ImageDraw.Draw(img)
        for y in range(5):
            for x in range(5):
                cx, cy = x*110 + (55 if y % 2 else 0), y*110+40
                d.ellipse([cx-27, cy-27, cx+27, cy+27], fill=H('#e6dcf5'))
        return img
    if name == 'Water':
        img = gradient(['#19c8f2', '#0798dd', '#0568c8']); d = ImageDraw.Draw(img)
        for _ in range(90):
            x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(18, 70)
            d.arc([x-r, y-r*.4, x+r, y+r*.4], rng.uniform(0, 180), rng.uniform(200, 360),
                  fill=rng.choice([H('#8feaff'), H('#d8fbff'), H('#0b7fd4')]), width=rng.choice([2, 3, 4]))
        return speckle(img, rng, [H('#c9f6ff')], 500, 2)
    if name == 'Eyeball':
        img = Image.new('RGB', (S, S), H('#0b1020')); d = ImageDraw.Draw(img)
        for cy in (128, 384):
            for cx in (128, 384):
                d.ellipse([cx-118, cy-118, cx+118, cy+118], fill=H('#101a33'), outline=H('#35c8ff'), width=7)
                d.ellipse([cx-82, cy-82, cx+82, cy+82], fill=H('#0e7fd8'))
                for a in range(0, 360, 12):
                    r1, r2 = 26, rng.uniform(62, 80)
                    d.line([cx+r1*math.cos(math.radians(a)), cy+r1*math.sin(math.radians(a)),
                            cx+r2*math.cos(math.radians(a)), cy+r2*math.sin(math.radians(a))],
                           fill=rng.choice([H('#54e0ff'), H('#0870c0'), H('#bdf3ff')]), width=3)
                d.ellipse([cx-30, cy-30, cx+30, cy+30], fill=(0, 0, 0))
                d.ellipse([cx-44, cy-52, cx-16, cy-24], fill=(235, 250, 255))
        return img
    if name == 'Honeycomb':
        img = Image.new('RGB', (S, S), H('#f5a400')); d = ImageDraw.Draw(img); r = 46
        for row in range(8):
            for col in range(7):
                cx = col*r*1.74 + (r*.87 if row % 2 else 0); cy = row*r*1.5
                pts = [(cx+r*math.cos(math.radians(60*i-30)), cy+r*math.sin(math.radians(60*i-30))) for i in range(6)]
                d.polygon(pts, fill=shade(H('#ffb81f'), rng.uniform(.88, 1.1)), outline=H('#fff3d0'), width=5)
        return img
    if name == 'Chip circuits':
        img = Image.new('RGB', (S, S), H('#0a5fc0')); d = ImageDraw.Draw(img)
        d.rounded_rectangle([156, 156, 356, 356], 18, fill=H('#19c8e8'), outline=H('#bdf6ff'), width=6)
        for _ in range(70):
            x, y = rng.choice([rng.uniform(20, 492), rng.uniform(150, 362)]), rng.uniform(20, 492)
            pts = [(x, y)]
            for _ in range(3):
                if rng.random() < .5: x = max(8, min(504, x+rng.choice([-1, 1])*rng.uniform(30, 110)))
                else: y = max(8, min(504, y+rng.choice([-1, 1])*rng.uniform(30, 110)))
                pts.append((x, y))
            d.line(pts, fill=H('#8feaff'), width=4)
            d.ellipse([x-7, y-7, x+7, y+7], fill=H('#d8fbff'))
        return img
    if name == 'Cogs':
        img = noise_img(rng, H('#8d9291'), 14); d = ImageDraw.Draw(img)
        for _ in range(22):
            cx, cy, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(34, 86)
            teeth = rng.choice([8, 10, 12])
            for i in range(teeth):
                a = i/teeth*6.283
                d.line([cx+r*.72*math.cos(a), cy+r*.72*math.sin(a), cx+r*math.cos(a), cy+r*math.sin(a)],
                       fill=H('#4c5250'), width=int(r*.22))
            d.ellipse([cx-r*.74, cy-r*.74, cx+r*.74, cy+r*.74], fill=H('#6d7472'), outline=H('#3c4240'), width=4)
            d.ellipse([cx-r*.3, cy-r*.3, cx+r*.3, cy+r*.3], fill=H('#333936'))
            d.ellipse([cx-r*.14, cy-r*.14, cx+r*.14, cy+r*.14], fill=H('#aeb6b3'))
        return speckle(img, rng, [H('#5c6462'), H('#c2c9c6')], 900, 3)
    if name == 'Fossil':
        img = noise_img(rng, H('#9aa09c'), 16); d = ImageDraw.Draw(img)
        for _ in range(16):
            cx, cy = rng.uniform(0, S), rng.uniform(0, S)
            for r in range(8, rng.randrange(38, 78), 9):
                d.arc([cx-r, cy-r, cx+r, cy+r], rng.uniform(0, 120), rng.uniform(240, 420), fill=H('#5f6663'), width=4)
        return speckle(img, rng, [H('#767e7a'), H('#c8cec9')], 1400, 3)
    if name == 'Scales':
        img = Image.new('RGB', (S, S), H('#0e6d9e')); d = ImageDraw.Draw(img); r = 54
        for row in range(11):
            for col in range(7):
                cx = col*r*1.55 + (r*.77 if row % 2 else 0); cy = row*r*.92
                d.pieslice([cx-r, cy-r, cx+r, cy+r], 0, 180,
                           fill=rng.choice([H('#19a8d8'), H('#0e86c4'), H('#35c4e8'), H('#0a6d9e')]),
                           outline=H('#bdf0ff'), width=3)
        return img
    if name == 'Stained glass':
        cols = [H(c) for c in ['#ff5c8a', '#ffb84d', '#7ee081', '#4dc9ff', '#b388ff', '#ff8a5c', '#5ce8d5', '#f28bb4']]
        img = facets(H('#3a2b4d'), rng, cols, 170); d = ImageDraw.Draw(img)
        return img
    if name == 'Wooden box':
        img = planks(H('#c98d4b'), rng, pw=128, grain=.3); d = ImageDraw.Draw(img)
        d.rectangle([14, 14, S-14, S-14], outline=H('#9a652e'), width=30)
        d.line([14, 14, S-14, S-14], fill=H('#a8703a'), width=34)
        d.line([S-14, 14, 14, S-14], fill=H('#a8703a'), width=34)
        d.rectangle([14, 14, S-14, S-14], outline=H('#7d4f22'), width=6)
        return img
    if name == 'Red brick wall-window':
        img = bricks(H('#b45a38'), H('#8a7a68'), rng, 118, 48); d = ImageDraw.Draw(img)
        for cx in (128, 384):
            for cy in (150, 380):
                d.rectangle([cx-52, cy-78, cx+52, cy+78], fill=H('#e8ddc8'))
                d.rectangle([cx-42, cy-68, cx+42, cy+68], fill=H('#5a4632'))
                d.line([cx, cy-68, cx, cy+68], fill=H('#e8ddc8'), width=7)
                d.line([cx-42, cy, cx+42, cy], fill=H('#e8ddc8'), width=7)
        return img
    if name == 'Glass curtain wall':
        img = gradient(['#a8e6f5', '#6fc4e8', '#8fd8f0']); d = ImageDraw.Draw(img)
        for i in range(0, S+1, 128):
            d.line([i, 0, i, S], fill=H('#2a6d8f'), width=10)
            d.line([0, i, S, i], fill=H('#2a6d8f'), width=10)
        for _ in range(10):
            x, y = rng.uniform(0, S), rng.uniform(0, S)
            d.polygon([(x, y), (x+90, y-40), (x+150, y-40), (x+60, y)], fill=(235, 250, 255))
        return img
    if name == 'Geometric stone patterns':
        img = noise_img(rng, H('#b9bdc2'), 10); d = ImageDraw.Draw(img)
        for y in range(4):
            for x in range(4):
                cx, cy = x*128+64, y*128+64
                d.polygon([(cx, cy-58), (cx+58, cy), (cx, cy+58), (cx-58, cy)], outline=H('#7d838c'), width=4)
                d.rectangle([cx-7, cy-7, cx+7, cy+7], fill=H('#5c626b'))
        return speckle(img, rng, [H('#9aa0a8'), H('#d4d8dd')], 1000, 2)
    if name == 'Non-slip steel plate':
        img = metal(H('#8f979e'), rng); d = ImageDraw.Draw(img)
        for y in range(8):
            for x in range(8):
                cx, cy = x*64+32+(16 if y % 2 else -16), y*64+32
                d.line([cx-17, cy+10, cx+17, cy-10], fill=H('#c9d1d8'), width=9)
                d.line([cx-17, cy+13, cx+17, cy-7], fill=H('#5c646b'), width=4)
        return img
    if name == 'Carbon fiber':
        img = Image.new('RGB', (S, S), H('#17181c')); d = ImageDraw.Draw(img)
        for y in range(16):
            for x in range(16):
                horiz = (x+y) % 2 == 0
                for i in range(0, 32, 4):
                    f = .75 + .5*abs(math.sin(i/32*math.pi))
                    c = shade(H('#3a3e46'), f)
                    if horiz: d.line([x*32, y*32+i, x*32+32, y*32+i], fill=c, width=3)
                    else: d.line([x*32+i, y*32, x*32+i, y*32+32], fill=c, width=3)
        return img
    if name == 'Tile':  # orange roof tiles
        img = Image.new('RGB', (S, S), H('#a83c1e')); d = ImageDraw.Draw(img)
        for x in range(0, S, 64):
            for i in range(64):
                f = .72 + .55*math.sin(i/64*math.pi)
                d.line([x+i, 0, x+i, S], fill=shade(H('#e85c28'), f))
            d.line([x, 0, x, S], fill=H('#7d2812'), width=4)
        for y in range(0, S, 86): d.line([0, y, S, y], fill=H('#8f3016'), width=5)
        return img
    if name == 'Corrugated metal':
        img = metal(H('#a8a29a'), rng); d = ImageDraw.Draw(img)
        for x in range(0, S, 58):
            for i in range(58):
                f = .78 + .42*math.sin(i/58*math.pi)
                d.line([x+i, 0, x+i, S], fill=shade(H('#b5aea2'), f))
        return speckle(img, rng, [H('#8a6a4d'), H('#d8d2c6')], 700, 3)
    if name == 'Cheese':
        img = noise_img(rng, H('#f2d38a'), 8); d = ImageDraw.Draw(img)
        for _ in range(46):
            x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(7, 30)
            d.ellipse([x-r, y-r*.8, x+r, y+r*.8], fill=H('#e0b45c'), outline=H('#c9973f'), width=2)
        return speckle(img, rng, [H('#e8c476')], 600, 2)
    if name == 'Thread':
        img = Image.new('RGB', (S, S), H('#c22a2a')); d = ImageDraw.Draw(img)
        for x in range(0, S, 5):
            d.line([x, 0, x+26, S], fill=shade(H('#d63a3a'), rng.uniform(.82, 1.12)), width=3)
        return img
    if name == 'Flax':
        img = Image.new('RGB', (S, S), H('#b8a88f')); d = ImageDraw.Draw(img)
        for y in range(0, S, 9):
            for x in range(0, S, 9):
                c = shade(H('#c4b49a') if ((x//9)+(y//9)) % 2 else H('#a08a6d'), rng.uniform(.9, 1.08))
                d.rectangle([x, y, x+9, y+9], fill=c)
        return img
    if name == 'Leather':
        img = noise_img(rng, H('#8a5a3c'), 12, 128)
        img = blobs(img, rng, [H('#7a4c30'), H('#9a6a46'), H('#6d422a')], 160, 14, 42)
        return cracks(img, rng, H('#5f3a24'), 40, 12)
    if name == 'Bear hair':
        img = noise_img(rng, H('#8a5a30'), 12); d = ImageDraw.Draw(img)
        for _ in range(3200):
            x, y = rng.uniform(0, S), rng.uniform(0, S); ln = rng.uniform(14, 42)
            d.line([x, y, x+rng.uniform(-5, 5), y+ln],
                   fill=rng.choice([H('#6d4220'), H('#a8703c'), H('#c48d4f'), H('#54331a')]), width=2)
        return img
    if name == 'Bark':
        img = planks(H('#7a5c42'), rng, vertical=True, pw=52, grain=.5)
        return cracks(img, rng, H('#4a3626'), 34, 18)
    if name == 'Birch bark':
        img = noise_img(rng, H('#e8e2d2'), 8); d = ImageDraw.Draw(img)
        for _ in range(130):
            x, y, w = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(18, 74)
            d.line([x, y, x+w, y+rng.uniform(-3, 3)], fill=rng.choice([H('#4a4038'), H('#8a7a68'), H('#c9bda6')]), width=rng.choice([3, 4, 6]))
        return speckle(img, rng, [H('#d8cfba')], 700, 2)

    # --- family patterns ---
    wood = {
      'Raw wood grain': ('#c8a878', 512, False), 'Wooden floors': ('#d9b47e', 86, False),
      'Long wooden floors': ('#8a5a34', 74, False), 'Wood grain': ('#b57a42', 128, False),
      'Bamboo board': ('#dcb878', 64, False), 'Splicing stone grain': ('#cfd2c8', 86, False),
    }
    if name in wood:
        base, pw, vert = wood[name]
        img = planks(H(base), rng, vertical=vert, pw=pw)
        if name == 'Bamboo board':
            d = ImageDraw.Draw(img)
            for y in range(0, S, 64):
                for x in range(0, S, 128): d.line([x+((y//64) % 2)*64, y, x+((y//64) % 2)*64, y+64], fill=H('#a8843f'), width=5)
        return img
    if name == 'Parquet flooring':
        img = Image.new('RGB', (S, S), H('#a86a42')); d = ImageDraw.Draw(img)
        for by in range(4):
            for bx in range(4):
                horiz = (bx+by) % 2 == 0
                for i in range(4):
                    c = shade(H('#c47e52'), rng.uniform(.88, 1.12))
                    if horiz: d.rectangle([bx*128, by*128+i*32, bx*128+128, by*128+i*32+32], fill=c, outline=H('#7d4a2a'))
                    else: d.rectangle([bx*128+i*32, by*128, bx*128+i*32+32, by*128+128], fill=c, outline=H('#7d4a2a'))
        return img
    brick_map = {
      'Yellow tiles': ('#e87e3c', '#c9b49a', 118, 52), 'Brown garden stone bricks': ('#c9b49a', '#8a7a62', 128, 74),
      'Stone bricks': ('#c49a82', '#9a7a68', 104, 52), 'Red brick wall': ('#c45a3c', '#a89a8a', 118, 48),
      'Mayan stone': ('#b8b0a0', '#7d7466', 104, 68), 'Stone House': ('#cfc2ae', '#9a8a74', 96, 62),
    }
    if name in brick_map:
        base, mortar, bw, bh = brick_map[name]
        img = bricks(H(base), H(mortar), rng, bw, bh, vary=.2)
        if name in ('Mayan stone', 'Stone House', 'Brown garden stone bricks'):
            img = speckle(img, rng, [shade(H(base), .8), shade(H(base), 1.15)], 2200, 3)
        return img
    tile_map = {
      'Large bathroom tiles': ('#b9c4cf', '#8d99a6', 170), 'Bathroom tiles': ('#d9c49a', '#a8926d', 128),
      'Small tile floors': ('#b9b0a2', '#7d7466', 64), 'Light-colored grid': ('#c4d6e8', '#93a9c4', 86),
      'Carpet tiles': ('#c9c9c9', '#9a9a9a', 128), 'Riveted metal': ('#aeb6bc', '#7d868e', 170),
      'Sheet metal 2': ('#9aa2a8', '#6d767e', 128), 'Spacecraft': ('#c9cdd2', '#8d939c', 128),
    }
    if name in tile_map:
        base, line, cell = tile_map[name]
        img = noise_img(rng, H(base), 9, 128)
        d = ImageDraw.Draw(img)
        for y in range(0, S, cell):
            for x in range(0, S, cell):
                d.rectangle([x, y, x+cell, y+cell], fill=shade(H(base), rng.uniform(.92, 1.07)))
        img = grid(img, cell, H(line), 5)
        if name == 'Riveted metal':
            d = ImageDraw.Draw(img)
            for y in range(0, S+1, cell):
                for x in range(0, S+1, cell):
                    for dx, dy in [(14, 14), (-14, 14), (14, -14), (-14, -14)]:
                        d.ellipse([x+dx-6, y+dy-6, x+dx+6, y+dy+6], fill=H('#e2e8ee'), outline=H('#5c646b'))
        if name == 'Sheet metal 2':
            d = ImageDraw.Draw(img)
            for y in range(0, S, 11): d.line([0, y, S, y], fill=shade(H(base), .9), width=3)
        return speckle(img, rng, [shade(H(base), .88), shade(H(base), 1.1)], 900, 2)
    if name == 'Irregular tiles':
        img = noise_img(rng, H('#c2c9d2'), 10)
        img = facets(H('#aeb8c4'), rng, [H(c) for c in ['#c9d2dd', '#9fb0c2', '#dde5ee', '#8d9db2']], 90)
        return img
    if name in ('Colored terrazzo', 'Terrazzo'):
        base = '#e8e6e0' if name == 'Colored terrazzo' else '#4a3a34'
        cols = [H(c) for c in (['#2a6d8f', '#c45a3c', '#3a3a3a', '#8ab4c9', '#d9a05c'] if name == 'Colored terrazzo'
                               else ['#6d564a', '#8a7264', '#33261f', '#a88d7a'])]
        return chips(noise_img(rng, H(base), 8), rng, cols, 520, 14)
    gem_map = {'Jadeite': '#18c84d', 'Ruby': '#d81f3c', 'Sapphire': '#7ec8f2'}
    if name in gem_map:
        base = H(gem_map[name])
        cols = [shade(base, f) for f in (.55, .75, .95, 1.2, 1.45)] + [(255, 255, 255)]
        img = facets(base, rng, cols, 120)
        return speckle(img, rng, [(255, 255, 255)], 260, 2)
    metal_map = {'Gold': '#e8b81f', 'Silver': '#c9ccd2', 'Alloy': '#8d9299',
                 'Aluminum foil': '#c2c7cc', 'Scarred metal': '#9aa0a4'}
    if name in metal_map:
        base = H(metal_map[name])
        if name == 'Aluminum foil':
            return facets(base, rng, [shade(base, f) for f in (.7, .88, 1.05, 1.25)], 210)
        img = metal(base, rng)
        img = Image.blend(img, gradient(['#ffffff', '#888888', '#222222']), 0.22)
        if name == 'Scarred metal': img = cracks(img, rng, H('#5c6266'), 30, 16)
        return speckle(img, rng, [shade(base, 1.3), shade(base, .75)], 600, 2)
    if name == 'Sheet metal 1':
        img = Image.new('RGB', (S, S), H('#3c4046')); d = ImageDraw.Draw(img)
        for y in range(0, S, 14):
            for x in range(0, S, 14):
                d.ellipse([x+2, y+2, x+12, y+12], fill=H('#14161a'), outline=H('#6d747e'))
        return img
    camo = {'Camouflage': ['#a89a72', '#7d7a52', '#5c5c3c', '#c2b48a'],
            'Classic camouflage': ['#6d7a3c', '#4a5c2a', '#8a9a52', '#333f1f']}
    if name in camo:
        cols = [H(c) for c in camo[name]]
        return blobs(Image.new('RGB', (S, S), cols[0]), rng, cols[1:], 150, 26, 95)
    nature = {
      'Copse': (['#7fae2e', '#5c8a1f', '#a8c94d', '#476d18'], 2600),
      'Realistic meadows': (['#58c22e', '#3f9e1f', '#7ed84d', '#2e7d18'], 3400),
      'Foliage': (['#2e9e3c', '#1f7d2e', '#4dc45c', '#176324'], 2200),
      'Moss': (['#7fae2e', '#5c8a1f', '#a8c94d', '#476d18'], 3000),
      'Swamp': (['#6d7a4a', '#55663a', '#8a9a62', '#43522e'], 2200),
    }
    if name in nature:
        cols, n = nature[name]; cols = [H(c) for c in cols]
        img = blobs(noise_img(rng, cols[1], 14), rng, cols, 110, 20, 70)
        d = ImageDraw.Draw(img)
        for _ in range(n):
            x, y = rng.uniform(0, S), rng.uniform(0, S)
            if name == 'Foliage':
                r = rng.uniform(6, 15)
                d.ellipse([x-r, y-r*.55, x+r, y+r*.55], fill=rng.choice(cols))
            else:
                d.line([x, y, x+rng.uniform(-4, 4), y-rng.uniform(7, 18)], fill=rng.choice(cols), width=2)
        return img
    ground = {
      'Sand': ('#d9b47e', ['#c4a068', '#eed2a0', '#b08a52']),
      'Earth': ('#a87a52', ['#8a5f3c', '#c49a6d', '#6d4a2e']),
      'Realistic desert': ('#e2c49a', ['#d4ae7d', '#f2dcba', '#c49a68']),
      'Snow': ('#f4f6f8', ['#e2e8ee', '#ffffff', '#cfdae4']),
      'Rust': ('#9a4a2e', ['#7d3620', '#b85c38', '#5f2818', '#c97a4d']),
      'Cement': ('#8d8d8d', ['#767676', '#a6a6a6', '#5f5f5f']),
      'White walls': ('#ece7dd', ['#ddd5c6', '#f7f3ea', '#cfc4ae']),
    }
    if name in ground:
        base, cols = ground[name]
        img = speckle(noise_img(rng, H(base), 13, 110), rng, [H(c) for c in cols], 3200, 3)
        if name == 'Realistic desert':
            d = ImageDraw.Draw(img)
            for row in range(7):
                pts = [(x, 40+row*76+22*math.sin(x/90+row*1.7)) for x in range(0, S+8, 8)]
                d.line(pts, fill=H('#cfa878'), width=7)
        return img
    if name in ('Concrete', 'Damaged concrete'):
        base = '#9a9a9a' if sl == 'concrete' else '#8f9296'
        img = speckle(noise_img(rng, H(base), 15, 120), rng,
                      [H('#7d7d7d'), H('#b5b5b5'), H('#666666')], 3000, 3)
        if name == 'Damaged concrete' or sl == 'concrete-2':
            img = cracks(img, rng, H('#555a5e'), 22, 22)
            img = blobs(img, rng, [H('#6d7276'), H('#b0b5b9')], 40, 16, 55)
        return img
    stone_map = {
      'Rough marble': ('#a8a8a8', '#6d6d6d'), 'Marbled': ('#d9d2c8', '#a89a8d'),
      'Stone': ('#9a948c', '#6d675f'), 'Rock': ('#8d8d8d', '#5f5f5f'),
      'Heavenly body': ('#b5b5b5', '#7d7d7d'),
    }
    if name in stone_map:
        base, dark = stone_map[name]
        img = speckle(noise_img(rng, H(base), 16, 90), rng,
                      [shade(H(base), .82), shade(H(base), 1.14)], 2600, 3)
        if 'marble' in name.lower() or name == 'Marbled':
            img = veins(img, rng, H(dark), 16)
        elif name == 'Heavenly body':
            d = ImageDraw.Draw(img)
            for _ in range(38):
                x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(8, 42)
                d.ellipse([x-r, y-r, x+r, y+r], fill=shade(H(base), .86), outline=H(dark), width=3)
        else:
            img = cracks(img, rng, H(dark), 20, 20)
        return img
    if name == 'Macadam':
        img = Image.new('RGB', (S, S), H('#4a4a4a')); d = ImageDraw.Draw(img)
        for _ in range(230):
            x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(17, 40)
            c = shade(H('#8d8d8d'), rng.uniform(.75, 1.2))
            d.ellipse([x-r, y-r*.85, x+r, y+r*.85], fill=c, outline=H('#3a3a3a'), width=3)
            d.arc([x-r*.6, y-r*.5, x+r*.6, y+r*.5], 180, 320, fill=shade(c, 1.25), width=4)
        return img
    if name == 'Cracked soil':
        img = speckle(noise_img(rng, H('#b57a42'), 14), rng, [H('#9a652e'), H('#cf9a5c')], 2400, 3)
        return cracks(img, rng, H('#6d4220'), 60, 16)
    if name == 'Magma':
        img = blobs(Image.new('RGB', (S, S), H('#1a0d08')), rng,
                    [H('#e83c0f'), H('#ff7a1f'), H('#ffb84d'), H('#8f1f08')], 130, 18, 70)
        return cracks(img, rng, H('#ffd24d'), 26, 20)
    if name == 'Ice':
        img = gradient(['#bfe6f7', '#8fcbe8', '#c9eef9'])
        img = cracks(img, rng, (240, 252, 255), 30, 20)
        return speckle(img, rng, [(255, 255, 255)], 700, 2)
    # fallback
    return speckle(noise_img(rng, (180, 180, 180), 14), rng, [(150,)*3, (210,)*3], 1500, 3)

def main():
    os.makedirs(OUT, exist_ok=True); os.makedirs(DATA, exist_ok=True)
    seen, entries = {}, []
    for i, name in enumerate(NAMES):
        sl = slug(name, seen)
        img = make(name, sl).convert('RGB')
        img.save(os.path.join(OUT, sl + '.jpg'), quality=90)
        entries.append({'order': i+1, 'name': name, 'slug': sl,
                        'file': f'textures/{sl}.jpg', 'width': S, 'height': S,
                        'tilingMode': None, 'tilingValue': None})
    meta = {'source': 'Uni editor Texture panel screenshots by user, 21 Dec 2026',
            'note': 'Images procedurally redrawn to match screenshot thumbnails; not original Uni files. tilingMode/tilingValue intentionally null, awaiting user explanation.',
            'count': len(entries), 'textures': entries}
    with open(os.path.join(DATA, 'uni-textures.json'), 'w') as f:
        json.dump(meta, f, indent=1, ensure_ascii=False)
    # contact sheet for visual check
    cols, thumb = 8, 128
    rows = math.ceil(len(entries)/cols)
    sheet = Image.new('RGB', (cols*thumb, rows*(thumb+22)), (30, 34, 44))
    d = ImageDraw.Draw(sheet)
    for i, e in enumerate(entries):
        x, y = (i % cols)*thumb, (i//cols)*(thumb+22)
        sheet.paste(Image.open(os.path.join(OUT, e['slug']+'.jpg')).resize((thumb, thumb)), (x, y))
        d.text((x+4, y+thumb+4), e['name'][:24], fill=(255, 255, 255))
    sheet.save('/tmp/textures-contact-sheet.png')
    total = sum(os.path.getsize(os.path.join(OUT, e['slug']+'.jpg')) for e in entries)
    print(len(entries), 'textures,', round(total/1048576, 2), 'MB')

if __name__ == '__main__':
    main()

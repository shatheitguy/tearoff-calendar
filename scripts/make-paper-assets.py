# Draws the twin-wire binding loop and the torn-paper edge used by the tear-off pad.
#   python scripts/make-paper-assets.py
# Output (3x density): assets/binding-loop@3x.png, assets/binding-loop-dark@3x.png,
#                      assets/torn-edge@3x.png, assets/torn-shadow@3x.png
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
D = 3          # output px per pt
SS = 4         # supersampling
P = D * SS     # drawing px per pt

# ---- binding loop -------------------------------------------------------------------------
# One loop of a twin-wire binding seen from the front: two wire rings side by side that come
# over the top edge of the paper and go down into one square punched hole.
LW, LH = 12, 22          # tile in pt (the pad paper starts at y = 10)
PAPER_Y = 10
HOLE = (3.0, 15.3, 8.8, 19.0)   # x0, y0, x1, y1 of the punched hole
RINGS = [4.5, 7.2]       # ring centres x
RX, RY = 2.95, 7.4       # ring radii
CY = 9.9                # ring centre y (top at 2.4, bottom inside the hole)
WIRE = 1.05              # wire thickness


def ring_points(cx, front_only_below):
    pts = []
    for i in range(721):
        a = i / 720 * 2 * math.pi
        x = cx + RX * math.cos(a)
        y = CY + RY * math.sin(a)
        pts.append((x, y, a))
    return pts


def draw_ring(dr, cx, part, color, width, dx=0.0, dy=0.0):
    """part 'back': the arcs above the paper; 'front': the strand that runs down into the hole."""
    hole_mid = (HOLE[1] + HOLE[3]) / 2
    seg = []
    segs = []
    for x, y, a in ring_points(cx, True):
        if part == 'back':
            ok = y <= PAPER_Y + 0.4
        else:
            # the front strand: the left half of the ring below the paper edge, down to the hole
            ok = y > PAPER_Y - 0.2 and x <= cx + 0.6 and y <= hole_mid
        if ok:
            seg.append(((x + dx) * P, (y + dy) * P))
        elif seg:
            segs.append(seg)
            seg = []
    if seg:
        segs.append(seg)
    for s in segs:
        if len(s) > 1:
            dr.line(s, fill=color, width=max(1, int(width * P)), joint='curve')
            r = width * P / 2
            for (x, y) in (s[0], s[-1]):
                dr.ellipse([x - r, y - r, x + r, y + r], fill=color)


def loop(dark):
    W, H = LW * P, LH * P
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if dark:
        base, shade, hi = (158, 160, 166, 255), (78, 80, 86, 255), (232, 234, 238, 255)
    else:
        base, shade, hi = (236, 236, 232, 255), (160, 158, 152, 255), (255, 255, 255, 255)

    # shadow the wires cast on the paper
    sh = Image.new('L', (W, H), 0)
    sd = ImageDraw.Draw(sh)
    for cx in RINGS:
        draw_ring(sd, cx, 'front', 255, WIRE * 1.2, 0.9, 0.9)
    paper_mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(paper_mask).rectangle([0, PAPER_Y * P, W, H], fill=255)
    sh = sh.filter(ImageFilter.GaussianBlur(0.7 * P))
    sh = ImageChops.multiply(sh, paper_mask)
    shadow = Image.new('RGBA', (W, H), (40, 30, 15, 0))
    shadow.putalpha(sh.point(lambda v: int(v * (0.55 if dark else 0.32))))
    img = Image.alpha_composite(img, shadow)

    # the punched hole: dark inside, shaded at the top where the paper's cut edge is
    dr = ImageDraw.Draw(img)
    x0, y0, x1, y1 = [v * P for v in HOLE]
    dr.rounded_rectangle([x0, y0, x1, y1], radius=0.5 * P, fill=(4, 4, 5, 245) if dark else (72, 68, 62, 235))
    dr.rounded_rectangle([x0, y0, x1, y0 + 1.0 * P], radius=0.5 * P, fill=(0, 0, 0, 255) if dark else (38, 34, 30, 245))
    # bright lip of cut paper along the bottom of the hole
    lip = (255, 255, 255, 60) if dark else (255, 255, 255, 170)
    dr.line([(x0 + 0.3 * P, y1 + 0.25 * P), (x1 - 0.3 * P, y1 + 0.25 * P)], fill=lip, width=int(0.35 * P))

    # wires: the back arcs first, then the strands in front, each with a shaded underside and a highlight
    for part in ('back', 'front'):
        for cx in RINGS:
            draw_ring(dr, cx, part, shade, WIRE, 0.16, 0.16)
            draw_ring(dr, cx, part, base, WIRE * 0.82)
            draw_ring(dr, cx, part, hi, WIRE * 0.32, -0.2, -0.16)
    out = img.resize((LW * D, LH * D), Image.LANCZOS)
    out.save(os.path.join(OUT, 'binding-loop-dark@3x.png' if dark else 'binding-loop@3x.png'))


# ---- torn edge ------------------------------------------------------------------------------
# A tile (seamless left to right) of paper with a ragged bottom edge: perforation teeth, a
# wandering tear and loose fibres. Opaque white: tint it with the paper colour.
TW, TH = 120, 6
LINE = 3.0


def torn():
    W, H = TW * P, TH * P
    rnd = random.Random(7)
    phases = [rnd.random() * 2 * math.pi for _ in range(6)]

    def edge(x):  # x in pt -> y in pt, periodic over TW
        t = x / TW * 2 * math.pi
        y = LINE
        y += 0.55 * math.sin(3 * t + phases[0]) + 0.35 * math.sin(7 * t + phases[1]) + 0.25 * math.sin(13 * t + phases[2])
        tooth = (x / 1.7) % 1.0  # perforation: little bites every 1.7 pt
        y += 0.45 * (abs(tooth - 0.5) * 2) - 0.2
        y += 0.18 * math.sin(41 * t + phases[3]) + 0.12 * math.sin(67 * t + phases[4])
        return y

    mask = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(mask)
    poly = [(0, 0)] + [(i, edge(i / P) * P) for i in range(0, W + 1, 2)] + [(W, 0)]
    md.polygon(poly, fill=255)
    # loose fibres hanging from the tear
    for _ in range(260):
        x = rnd.random() * TW
        y = edge(x)
        L = 0.3 + rnd.random() * 1.1
        ang = math.pi / 2 + (rnd.random() - 0.5) * 1.2
        md.line([(x * P, (y - 0.1) * P), ((x + L * math.cos(ang)) * P, (y + L * math.sin(ang)) * P)],
                fill=int(110 + rnd.random() * 120), width=max(1, int(0.16 * P)))
    paper = Image.new('RGBA', (W, H), (255, 255, 255, 0))
    paper.putalpha(mask)
    paper.resize((TW * D, TH * D), Image.LANCZOS).save(os.path.join(OUT, 'torn-edge@3x.png'))

    # soft shadow the torn layer casts just under its ragged edge
    sh = mask.transform(mask.size, Image.AFFINE, (1, 0, 0, 0, 1, -0.7 * P)).filter(ImageFilter.GaussianBlur(0.55 * P))
    sh = ImageChops.subtract(sh, mask)
    shade = Image.new('RGBA', (W, H), (50, 35, 15, 0))
    shade.putalpha(sh.point(lambda v: int(v * 0.4)))
    shade.resize((TW * D, TH * D), Image.LANCZOS).save(os.path.join(OUT, 'torn-shadow@3x.png'))


loop(False)
loop(True)
torn()
print('ok')

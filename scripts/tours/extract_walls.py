#!/usr/bin/env python3
"""Read wall linework out of a vector floor plan PDF, in feet.

  python3 scripts/tours/extract_walls.py plans.pdf --page 3 --origin X,Y [--scale 18] [--png out.png]

--page    1-based sheet number
--origin  the PDF point (top-left origin) that becomes 0,0. X runs right, Y runs UP the sheet.
--scale   PDF points per foot (1/4" = 1'-0" is 18)
--pens    stroke widths that draw walls, comma separated (find them with --list-pens)

Prints merged horizontal and vertical runs ("faces"), then pairs of parallel faces that make a
wall. It's a reading aid: a person still decides what is a wall. Needs PyMuPDF (pip install pymupdf).
"""
import argparse, collections
import fitz

ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('--page', type=int, required=True)
ap.add_argument('--origin', default='0,0'); ap.add_argument('--scale', type=float, default=18)
ap.add_argument('--pens', default='1.44,1.68'); ap.add_argument('--min', type=float, default=0.6)
ap.add_argument('--color', default=None, help='r,g,b filter, 0-1'); ap.add_argument('--list-pens', action='store_true')
ap.add_argument('--box', default=None, help='x0,y0,x1,y1 in feet; only print runs inside')
a = ap.parse_args()
ox, oy = map(float, a.origin.split(','))
page = fitz.open(a.pdf)[a.page - 1]
draw = page.get_drawings()
if a.list_pens:
    c = collections.Counter()
    for g in draw:
        for it in g['items']:
            if it[0] == 'l' and g['type'] == 's':
                c[(round(g['width'], 2), tuple(round(v, 2) for v in g['color']))] += abs(it[1] - it[2]) / a.scale
    for k, n in c.most_common(): print(f'{n:9.0f} ft  width {k[0]}  color {k[1]}')
    raise SystemExit
pens = [float(p) for p in a.pens.split(',')]
col = tuple(map(float, a.color.split(','))) if a.color else None
ft = lambda p: ((p.x - ox) / a.scale, (oy - p.y) / a.scale)
H, V, D = collections.defaultdict(list), collections.defaultdict(list), []
for g in draw:
    if g['type'] != 's' or not any(abs(g['width'] - p) < 0.03 for p in pens): continue
    if col and any(abs(x - y) > 0.03 for x, y in zip(g['color'], col)): continue
    for it in g['items']:
        segs = [(it[1], it[2])] if it[0] == 'l' else []
        if it[0] == 're':
            r = it[1]; segs = [(r.tl, r.tr), (r.tr, r.br), (r.br, r.bl), (r.bl, r.tl)]
        for p, q in segs:
            (x0, y0), (x1, y1) = ft(p), ft(q)
            if abs(y0 - y1) < .02: H[round(y0 * 24) / 24].append((min(x0, x1), max(x0, x1)))
            elif abs(x0 - x1) < .02: V[round(x0 * 24) / 24].append((min(y0, y1), max(y0, y1)))
            else: D.append((x0, y0, x1, y1))
def merge(rs):
    out = []
    for s, e in sorted(rs):
        if out and s <= out[-1][1] + .03: out[-1][1] = max(out[-1][1], e)
        else: out.append([s, e])
    return [r for r in out if r[1] - r[0] >= a.min]
box = tuple(map(float, a.box.split(','))) if a.box else (-1e9, -1e9, 1e9, 1e9)
def show(name, D, horiz):
    print(name)
    for k in sorted(D):
        rs = [r for r in merge(D[k]) if (box[1] <= k <= box[3] and r[1] > box[0] and r[0] < box[2]) if horiz] if horiz else \
             [r for r in merge(D[k]) if box[0] <= k <= box[2] and r[1] > box[1] and r[0] < box[3]]
        if rs: print(f'  {k:7.2f}: ' + '  '.join(f'{s:.2f}..{e:.2f}' for s, e in rs))
show('HORIZONTAL faces  y: x..x', H, True)
show('VERTICAL faces    x: y..y', V, False)
print('DIAGONAL'); 
for d in D:
    if ((d[0]-d[2])**2 + (d[1]-d[3])**2) ** .5 >= a.min and box[0] <= d[0] <= box[2] and box[1] <= d[1] <= box[3]: print('  %.2f,%.2f -> %.2f,%.2f' % d)

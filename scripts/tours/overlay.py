#!/usr/bin/env python3
"""Lay the model's true-scale pictures (overlay.mjs) over the plan sheets. Usage: overlay.py plans.pdf dir"""
import sys
import fitz
from PIL import Image, ImageChops

pdf, out = sys.argv[1:3]
# picture: (page, PDF point of 0,0, box in feet) - the origins come from extract_walls.py
SHEETS = {'1': (3, (1164, 1528.3), (-6, -6, 66, 78)), '2': (4, (1164, 1528.3), (-6, -6, 66, 66)), 'front': (1, (1100.4, 710.9), (-6, -4, 66, 32))}
PT, PPF = 18, 20
doc = fitz.open(pdf)
for name, (page, (ox, oy), (x0, v0, x1, v1)) in SHEETS.items():
    clip = fitz.Rect(ox + x0 * PT, oy - v1 * PT, ox + x1 * PT, oy - v0 * PT)
    k = PPF / PT
    pm = doc[page - 1].get_pixmap(matrix=fitz.Matrix(k, k), clip=clip)
    plan = Image.frombytes('RGB', (pm.width, pm.height), pm.samples)
    model = Image.open(f'{out}/model-{name}.png').convert('RGB').resize(plan.size)
    if name == 'front':
        img = Image.blend(plan, ImageChops.multiply(plan, model), 0.6)
    else:
        img = ImageChops.multiply(plan, Image.blend(Image.new('RGB', plan.size, 'white'), model, 0.6))
    img.save(f'{out}/overlay-{name}.png')

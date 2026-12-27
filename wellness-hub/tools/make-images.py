#!/usr/bin/env python3
"""Turns the renders into the web images in ../img.

  python3 make-images.py RENDER_DIR     (expects RENDER_DIR/full/*.png, packs/*.png, person.png, shelf.png; needs Pillow and numpy)
"""
import glob, os, sys
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'img')
for d in ('mol', 'pack'): os.makedirs(os.path.join(OUT, d), exist_ok=True)
def save(im, path, q=84): p = os.path.join(OUT, path); im.save(p, 'WEBP', quality=q, alpha_quality=90, method=6); return os.path.getsize(p)
def fade(im, m):
    """Lets the soft shadow run out before the edge of the picture; the object itself is left alone."""
    a = np.asarray(im).astype(float); h, w = a.shape[:2]; x, y = np.minimum(np.arange(w), np.arange(w)[::-1]) / (m * w), np.minimum(np.arange(h), np.arange(h)[::-1]) / (m * w)
    f = np.clip(np.minimum(x[None], y[:, None]), 0, 1); f = f * f * (3 - 2 * f); shade = (a[..., 3] < 205) & (a[..., :3].max(-1) < 90); a[..., 3] = np.where(shade, a[..., 3] * f, a[..., 3]); return Image.fromarray(a.round().astype('uint8'), 'RGBA')
total = 0
for p in sorted(glob.glob(f'{SRC}/full/*.png')):
    k = os.path.basename(p)[:-4]; im = fade(Image.open(p).convert('RGBA'), .1); total += save(im, f'mol/{k}.webp') + save(im.resize((440, 264), Image.LANCZOS), f'mol/{k}-s.webp', 82)
CROP = {'vial': 2.5, 'bottle': 2.5, 'jar': 3.2, 'pump': 2.5}        # width kept, out of the 3.4 units rendered
for p in sorted(glob.glob(f'{SRC}/packs/*.png')):
    k = os.path.basename(p)[:-4]; im = Image.open(p).convert('RGBA'); w, h = im.size; c = round(w * CROP[k.split('-')[0]] / 3.4 / 2); im = im.crop((w // 2 - c, 0, w // 2 + c, h)); total += save(fade(im, .13), f'pack/{k}.webp')
if os.path.exists(f'{SRC}/person.png'): im = Image.open(f'{SRC}/person.png').convert('RGBA'); total += save(im.resize((600, 1320), Image.LANCZOS), 'person.webp', 86)
# shelf: the rendered oak board on the page's own panel colour, one picture per row height
board = Image.open(f'{SRC}/shelf.png').convert('RGB').crop((0, 123, 1600, 157)); wall = np.array([242, 241, 248.])
for row, ledge in ((132, 84), (176, 122)):
    y = np.arange(row * 2) - (ledge * 2 + 34); sh = np.where(y >= 0, .30 * np.exp(-np.maximum(y, 0) / 9.) + .10 * np.exp(-np.maximum(y, 0) / 34.), 0); a = wall[None, None] * (1 - sh[:, None, None] * np.array([.9, .95, .8])); im = Image.fromarray(np.repeat(a, 1600, 1).round().astype('uint8')); im.paste(board, (0, ledge * 2)); total += save(im, f'shelf-{row}.webp', 88)
print(f'{total / 1e6:.2f} MB in img/')

"""Split the transparent Yonaki pose sheet into four trimmed sprites.

Usage: python3 tools/cutout.py src/raw1.webp assets/
The sheet already carries alpha; this removes the faint haze around the
poses, makes the body fully opaque and writes pose1.png .. pose4.png
(top-left, top-right, bottom-left, bottom-right).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

rgba = np.asarray(Image.open(src).convert("RGBA")).astype(np.float32)
h, w, _ = rgba.shape
alpha = rgba[..., 3] / 255.0
# Faint haze below ~5% goes; the near-opaque body becomes solid.
alpha = np.clip((alpha - 0.05) / (0.96 - 0.05), 0, 1)
rgba[..., 3] = alpha * 255

solid = alpha > 0.3
lab, n = ndi.label(solid)
sizes = ndi.sum(solid, lab, range(1, n + 1))
groups = {}
for i, size in enumerate(sizes, start=1):
    if size < 150:
        continue
    ys, xs = np.nonzero(lab == i)
    q = (int(ys.mean() > h / 2), int(xs.mean() > w / 2))
    groups.setdefault(q, []).append(i)

for k, q in enumerate([(0, 0), (0, 1), (1, 0), (1, 1)], start=1):
    keep = np.isin(lab, groups[q])
    keep = ndi.binary_dilation(keep, iterations=4)
    ys, xs = np.nonzero(keep)
    m = 10
    y0, y1 = max(0, ys.min() - m), min(h, ys.max() + m + 1)
    x0, x1 = max(0, xs.min() - m), min(w, xs.max() + m + 1)
    piece = rgba[y0:y1, x0:x1].copy()
    piece[..., 3] *= keep[y0:y1, x0:x1]
    Image.fromarray(piece.astype(np.uint8), "RGBA").save(out / f"pose{k}.png")
    print(f"pose{k}", x1 - x0, y1 - y0)

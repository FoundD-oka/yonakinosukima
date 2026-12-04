"""Extract the portal cels from a local copy of GlitterPixely's 24 fps drawing.

Usage: python3 tools/extract_gengar_fx.py source.mp4 dist/ink
Needs ffmpeg, Pillow, NumPy, and SciPy. The game ships the resulting atlases.
"""

import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage


PAPER = np.array([252, 251, 247], dtype=np.float32)
SCALE = 0.60
BOX = Image.Resampling.LANCZOS


def keyed(rgb, keep=None, preserve_teeth=False):
    colors = rgb.astype(np.float32)
    distance = np.max(np.abs(colors - PAPER), axis=-1)
    alpha = np.clip((distance - 10) / 24, 0, 1)
    if preserve_teeth:
        red, green, blue = colors.transpose(2, 0, 1)
        ink = (red < 140) & (blue > green - 8) & (blue > red - 12)
        enclosed = ndimage.binary_fill_holes(ndimage.binary_closing(ink, iterations=2))
        alpha[enclosed] = 1
    if keep is not None:
        alpha *= keep
    # Decontaminate partially covered edges. Pale halos show up on the far lip.
    foreground = PAPER + (colors - PAPER) / np.maximum(alpha[..., None], 1 / 255)
    pixels = np.dstack((np.clip(foreground, 0, 255), np.round(alpha * 255))).astype('uint8')
    return Image.fromarray(pixels)


def cel(picture):
    return picture.resize(tuple(round(s * SCALE) for s in picture.size), BOX)


ORB_BOXES = [
    (970, 318, 1156, 480), (1078, 279, 1264, 441), (1205, 244, 1391, 406),
    (1282, 225, 1468, 387), (1459, 174, 1645, 336),
]


def orb(rgb, index):
    x, y, r, b = ORB_BOXES[index]
    patch = rgb[y:b, x:r]
    foreground = keyed(patch)
    labels, _ = ndimage.label(np.asarray(foreground)[:, :, 3] > 5)
    # The original stroke occasionally approaches from the left of the ball.
    mask = labels == labels[(b-y)//2, (r-x)//2]
    mask = ndimage.binary_fill_holes(mask)
    isolated = keyed(patch, mask)
    bounds = isolated.getbbox()
    sprite = isolated.crop(bounds)
    plate = Image.new('RGBA', (180, 146))
    plate.paste(sprite, ((180-sprite.width)//2, (146-sprite.height)//2))
    return cel(plate)


def vent(rgb, frame):
    # On these cels the exit sits on practically the same oblique diagonal.
    # Isolate warm paint and turn the opening upright about the same ink point.
    x0, y0 = 1125, 0
    a = rgb[y0:470, x0:1790].astype(np.int16)
    red, green, blue = a.transpose(2, 0, 1)
    yy, xx = np.ogrid[:a.shape[0], :a.shape[1]]
    X = xx + x0
    hot = (red > 141) & (red-green > 13) & (red-blue > 19) & (green > 53)
    hot &= (X > 1360) | (yy > 174)
    if frame == 142:
        hot &= X > 1409
    if frame == 151:
        hot &= X > 1555
    if frame >= 147:
        hot &= (X > 1440) | (yy > 177)
    soft = np.clip((red-116)/27, 0, 1) * np.clip((red-blue-7)/17, 0, 1)
    soft *= ndimage.binary_dilation(hot, iterations=2)
    # A few slivers of drawn graphite separate from the opening which emitted
    # them. The detached orange tail, in contrast, belongs to the jet.
    labels, n = ndimage.label(soft > 0)
    sizes = np.bincount(labels.ravel(), minlength=n+1)
    keep = (sizes[labels] > 45) & (labels != 0)
    flame = keyed(a.astype('uint8'), soft*keep)
    # Local +x points out of the paper slit. v follows its red/black boundary.
    # Store the unwarped drawing, rotating the attachment into player space.
    ux, uy = -0.927, 0.375
    vx, vy = 0.375, 0.927
    ox, oy = 64, 250
    cx, cy = 1667-x0, 238
    a00,a01,a02 = ux,vx,cx-ux*ox-vx*oy
    a10,a11,a12 = uy,vy,cy-uy*ox-vy*oy
    plate = flame.transform((675,500), Image.Transform.AFFINE,
                            (a00,a01,a02,a10,a11,a12), Image.Resampling.BICUBIC)
    return cel(plate)


def finale(rgb, frame):
    yy, xx = np.ogrid[:rgb.shape[0], :rgb.shape[1]]
    keep = np.ones(rgb.shape[:2], dtype=bool)
    if 204 <= frame <= 208:
        # The incoming side slit intersects the left tip. Restore a thin ink
        # lip there using the intact horizontal tip on the opposite side.
        rgb = rgb.copy()
        strip = rgb[:, 1916-345:1916-195, :][:, ::-1, :]
        rows = slice(562, 586)
        rgb[rows, 195:345] = strip[rows]
    if frame <= 203:
        keep &= ~((xx < 824) & (yy < 544))
        keep &= xx > 368
        keep &= xx < 1506
    elif frame <= 210:
        # On the extreme left, the spent diagonal source gate briefly crosses
        # this horizontal opening. Keep the narrow horizontal paper lip only.
        keep &= ~((xx < 369) & (np.abs(yy-574) > 12))
        keep &= ~((xx > 1514) & (yy < 527))
    return cel(keyed(rgb, keep, preserve_teeth=True))


def pack(name, frames, first, origin, path):
    width, height = frames[0].size
    stamps = []
    for frame in frames:
        bounds = frame.getbbox() or (0, 0, 1, 1)
        stamps.append((frame.crop(bounds), *bounds[:2]))
    max_row = {'orb': 512, 'vent': 1440, 'finale': 4064}[name]
    x, y, row_height, used_w = 2, 2, 0, 0
    placements = []
    for image, dx, dy in stamps:
        if x + image.width + 2 > max_row:
            x, y, row_height = 2, y + row_height + 4, 0
        placements.append([x, y, *image.size, dx, dy])
        x += image.width + 4
        row_height = max(row_height, image.height)
        used_w = max(used_w, x)
    atlas = Image.new('RGBA', (used_w, y+row_height+2))
    for (image, _, _), (sx, sy, *_) in zip(stamps, placements):
        atlas.paste(image, (sx, sy))
    filename = f'fx-{name}.webp'
    atlas.save(path / filename, method=4, quality=90, alpha_quality=97, exact=False)
    return dict(image=filename, width=width, height=height,
                origin=[round(v*SCALE) for v in origin], firstSourceFrame=first,
                frames=placements)


def make(root, out):
    load = lambda f: np.asarray(Image.open(root / f'{f:03}.png').convert('RGB'))
    clips = {}
    for name, numbers, render, origin in [
        ('orb', range(132,137), lambda a,n:orb(a,n-132), (90,73)),
        ('vent', range(137,152), vent, (64,250)),
        ('finale', range(201,241), finale, (960,575)),
    ]:
        frames = [render(load(n),n) for n in numbers]
        clips[name] = pack(name,frames,numbers.start,origin,out)
    (out/'fx.json').write_text(json.dumps(dict(fps=24,clips=clips),separators=(',',':'))+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('movie', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--frames', type=Path, help='reuse zero-based numbered PNG frames')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    if args.frames:
        make(args.frames, args.out)
    else:
        with tempfile.TemporaryDirectory() as location:
            root=Path(location)
            subprocess.run(['ffmpeg','-v','error','-i',str(args.movie),'-vf',
                            'select=between(n\\,132\\,240)','-fps_mode','passthrough',
                            '-start_number','132',str(root/'%03d.png')],check=True)
            make(root,args.out)

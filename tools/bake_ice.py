"""Bake original transparent prism and frost sprites for the ice relay."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

SIZE = 384
Y, X = np.mgrid[-1:1:complex(SIZE), -1:1:complex(SIZE)]
rng = np.random.default_rng(13271)
field = rng.random((149, 149))
clip = lambda a: np.clip(a, 0, 1)


def noise(x, y):
    return map_coordinates(field, [y, x], order=1, mode="grid-wrap", prefilter=False)


def fbm(x, y):
    return .51*noise(x, y) + .29*noise(2.1*x+31, 2.1*y) + .14*noise(4.5*x, 4.5*y+17) + .06*noise(10*x, 10*y)


def rgba(color, alpha):
    return Image.fromarray(np.uint8(255 * clip(np.dstack((color, alpha)))))


def palette(level, colors):
    return np.stack([np.interp(level, np.linspace(0, 1, len(colors)), col) for col in np.array(colors).T], -1)/255


def inclusion(x, y, scale):
    # Distances to competing interior fracture planes. The refraction offset
    # on the near face makes the same inclusion break at the silhouette ridge.
    uv = np.stack([x, y], axis=-1).reshape(-1, 2)
    lo, hi = uv.min(0)-.55, uv.max(0)+.55
    pts = rng.uniform(lo, hi, (int(np.prod(hi-lo)*scale**2), 2))
    dist, index = cKDTree(pts).query(uv, k=2)
    gap = ((dist[:, 1]-dist[:, 0])*scale).reshape(X.shape)
    value = rng.random(len(pts))[index[:, 0]].reshape(X.shape)
    return value, np.exp(-gap*24)


def prism(kind):
    u = (.96-Y)/1.92
    axis = [-.18+.37*u, .16-.41*u, -.28+.66*u][kind]
    x = (X-axis)*1.22
    front = np.full(X.shape, 4.)
    back = np.full(X.shape, -4.)
    face = np.zeros_like(x)
    # Intersect a viewing ray with the flat sides, pointed crown and broken
    # heel of a six-sided crystal. Front/back separation sets optical depth.
    for j in range(6):
        angle = .27+kind*.39+j*np.pi/3
        nx, nz = np.cos(angle), np.sin(angle)
        radius = .59+.04*np.cos(j+kind)
        side = radius*(.87+.13*np.sin(u*np.pi))
        crown = (1-u)*radius*(2.35+.85*np.sin(angle+.6))
        heel = u*radius*(4.3+1.0*np.cos(angle))
        bound = np.minimum(side, np.minimum(crown, heel))
        z = (bound-nx*x)/nz
        if nz>0:
            face = np.where(z < front, nx + np.where(crown<=bound, -.42, 0), face)
            front = np.minimum(front, z)
        else:
            back = np.maximum(back, z)
    mask = (front>back) & (u>0) & (u<1)
    thick = np.where(mask, clip((front-back)*.78), 0)
    z = np.where(mask, front, 0)
    warp = fbm(X*4+23*kind, Y*5+7)-.5
    xx = X+.27*z+.10*face+.14*warp
    yy = Y+.18*z-.18*face
    facets, seam = inclusion(xx*1.8+.31*yy+warp*.34, yy*.60, 4.1)
    chips, cracks = inclusion(xx*2.1+.31*yy+warp*.23, yy*1.1, 14)
    cloud = fbm(xx*8+kind*13, yy*13+35)
    grit = fbm(xx*41+16, yy*28+25)
    silver = clip((.63-cloud)*5)*clip((grit-.24)*2.3)
    bands = fbm(xx*11+yy*1.7+23, yy*2.7+5)
    level = clip(.34+.28*face+.20*(1-thick)+.30*(facets-.45)+.25*(chips-.5)*silver
                 +.75*(bands-.49)+.73*(cloud-.48))
    color = palette(level, [(40,47,139),(53,97,188),(91,184,226),(190,243,252),(245,255,255)])
    # Interior hairlines and tiny air inclusions catch light only in patches.
    vein = clip((seam*.61+cracks*.60)*(.15+silver)+silver*.34)
    edge = distance_transform_edt(mask)
    bevel = np.exp(-edge/2.)*(.43+.45*noise(xx*20, yy*13))
    dust = clip((noise(xx*130, yy*108)-.85)*6)*silver
    polish = clip(vein+bevel+dust*.80)
    color += (np.array([.91,1.,1.])-color)*polish[...,None]
    alpha = gaussian_filter(mask.astype(float), .56)*(.76+.22*thick)
    return rgba(color, alpha)


def frost():
    angle = np.arctan2(Y, X)
    radius = np.hypot(X, Y)
    turbulence = fbm(X*13+17, Y*13+29)-.5
    polar_x = np.cos(angle)*30
    polar_y = np.sin(angle)*30
    reach = .62+.22*noise(polar_x+4, polar_y)+.13*np.cos(6*angle+.52)**4+turbulence*.25
    # Radial streaks run through a granular snow bed and taper into bare paper.
    drift = fbm(polar_x*.67+radius*3+turbulence*4, polar_y*.67+radius*4)
    crust = fbm(X*33+36, Y*33+71)
    folds = fbm(X*7+5+turbulence*2, Y*7+34)
    powder = noise(X*97+20, Y*97+12)
    branches = abs(np.sin(6*angle+radius*10+drift*5))
    alpha = clip((reach-radius)*6)*clip((drift*.73+crust*.55+folds*.36+.12*branches-.59)*3.3)
    veins = np.exp(-abs(reach-radius-.07)*72)*clip(drift*1.8-.31)
    level = clip(.03+.54*crust+.20*(1-radius)+1.07*(folds-.44)+.80*(drift-.47)+veins*.32+.13*powder)
    col = palette(level, [(50,77,141),(82,127,179),(126,187,214),(207,240,247),(251,255,255)])
    return rgba(col, clip(alpha*.87+veins*.62))


if __name__ == '__main__':
    atlas = Image.new('RGBA', (SIZE*2,SIZE*2))
    for i, tile in enumerate([prism(k) for k in range(3)] + [frost()]):
        atlas.paste(tile, (i%2*SIZE,i//2*SIZE))
    out = Path(__file__).resolve().parents[1]/'dist/ink/ice-crystals.webp'
    atlas.save(out, quality=93, method=6, alpha_quality=98)

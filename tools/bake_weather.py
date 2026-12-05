"""Bake transparent ice optics and the two lighting states of one storm cloud."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1] / "dist"
SIZE = 256
y, x = np.mgrid[-1:1:complex(SIZE), -1:1:complex(SIZE)]
rng = np.random.default_rng(381)
noise_tile = rng.random((44, 44, 44), dtype=np.float32)


def noise(xp, yp, zp):
    coords = np.broadcast_arrays(zp, yp, xp)
    return map_coordinates(noise_tile, np.asarray(coords), order=1, mode="grid-wrap", prefilter=False) - .5


def rgb(r, g, b):
    return np.array([r, g, b])


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def rgba(color, alpha):
    values = np.dstack((np.clip(color, 0, 255), np.clip(alpha, 0, 1) * 255))
    return Image.fromarray(values.round().astype("uint8"))


def ice(tile):
    """Height ridges, etched inclusions, bevel normals and an environment reflected through each plate."""
    solid = Image.new("L", (SIZE, SIZE))
    draw = ImageDraw.Draw(solid)
    depth = np.zeros_like(x)
    cracks = np.zeros_like(x)

    def polygon(points):
        draw.polygon([((u + 1) * (SIZE-1) / 2, (v + 1) * (SIZE-1) / 2) for u, v in points], fill=255)

    if tile < 2:
        # The six sectors share a growth history. The branches have their own
        # tapered tips and a raised ridge, not six rotated lines with a stroke.
        for arm in range(6):
            angle = arm*np.pi/3 - np.pi/2 + (.04 if tile == 0 else .32)
            axis = np.array([np.cos(angle), np.sin(angle)])
            side = np.array([-axis[1], axis[0]])
            along, across = x*axis[0] + y*axis[1], x*side[0] + y*side[1]

            def branch(start, end, width):
                vec = end-start
                normal = np.array([-vec[1], vec[0]])/np.linalg.norm(vec)
                polygon([start-normal*width*.35, start+vec*.27-normal*width, end-vec*.14-normal*width*.65,
                         end, end-vec*.14+normal*width*.65, start+vec*.27+normal*width, start+normal*width*.35])
                u = ((x-start[0])*vec[0]+(y-start[1])*vec[1])/np.dot(vec,vec)
                lateral = (x-start[0])*normal[0]+(y-start[1])*normal[1]
                profile = np.maximum(0, 1 - np.abs(lateral)/width)
                depth[:] = np.maximum(depth, width*1.1*profile*np.clip(6*np.minimum(u,1-u),0,1))

            branch(axis*.035, axis*.975, .045 if tile == 0 else .065)
            for j, attach in enumerate([.20,.31,.42,.53,.64,.75,.84]):
                reach = [ .20,.30,.35,.32,.25,.17,.095 ][j]*(1 if tile == 0 else .80)
                for sign in (-1,1):
                    begin = axis*attach
                    vector = axis*.53+sign*side*.85
                    end = begin + reach*vector
                    branch(begin, end, .027 if tile == 0 else .044)
                    if j in (1,2,3,4):
                        for off in (.46,.70):
                            twig = begin + off*reach*vector
                            branch(twig, twig + axis*reach*(1-off)*.66, .016)
            # Stepped growth terraces in the central hexagonal plate.
            for extent in ([.26,.17] if tile == 0 else [.36,.25,.17]):
                polygon([axis*extent, axis*(extent*.50)+side*(extent*.866),
                         (0,0), axis*(extent*.50)-side*(extent*.866)])
                terrace = abs(along-extent*.866) + np.maximum(0,np.abs(across)-extent*.49)
                cracks = np.maximum(cracks, np.exp(-(terrace/.008)**2))
            depth = np.maximum(depth, np.maximum(0,.055-np.abs(across)*.75) * ((along>0)&(along<.34)))
    else:
        # Intergrown fractured shards. Each facet has continuous thickness and
        # internal bands which bend toward its ridge.
        narrow = tile == 2
        contour = ([(-.28,.71),(-.36,.12),(-.24,-.56),(.10,-.96),(.31,-.68),(.23,.28),(.08,.91)] if narrow else
                   [(-.48,.35),(-.42,-.26),(-.22,-.60),(.34,-.88),(.51,-.13),(.32,.64),(-.20,.89)])
        polygon(contour)
        spine = -.08 + .18*(-y) + (.03 if narrow else .11)*np.sin(y*2.1)
        depth = np.maximum(0,.25-.58*abs(x-spine)) + .040*np.sin(y*2.8+x*8)
        for j in range(9):
            z = -.72+j*.183
            seam = y-z-.28*x-.21*abs(x-spine)-.012*np.sin(x*26+j)
            cracks = np.maximum(cracks,np.exp(-(seam/.007)**2) * np.clip(.78-abs(x-.20*np.sin(j))*2.3,0,1))

    inside = np.array(solid)>0
    distance = distance_transform_edt(inside) - distance_transform_edt(~inside)
    bevel = np.clip(distance/5.5,0,1)
    height = gaussian_filter((depth+.040*bevel)*inside,.8)
    sy,sx = np.gradient(height,2/SIZE)
    magnitude = np.sqrt(1+sx*sx+sy*sy)
    nx,ny,nz = -sx/magnitude,-sy/magnitude,1/magnitude
    interior = noise(x*5+8,y*5+9,3.8)*.5+noise(x*11,y*11,6.2)*.24
    band = .5+.5*np.sin(12*x-6*y+6*nx+3*ny+interior*4)
    bounce = np.clip(.25+.38*nz-.21*y + .48*nx - .24*ny + .14*band,0,1)
    col = mix(rgb(22,66,101),rgb(169,229,236),bounce)
    stripe = np.exp(-((nx*.78+ny*.36-.28+interior*.35)/.12)**2)
    col = mix(col,rgb(249,255,250),np.clip(stripe*.69+cracks*.69+interior*.12,0,.96))
    edgeLight = np.clip(.62-.55*nx-.45*ny,0,1)
    col = mix(col,mix(rgb(48,118,153),rgb(245,255,255),edgeLight),(1-bevel)*.87)
    alpha = np.clip(.73+.23*(1-bounce)+.14*(1-bevel)+.12*stripe,0,1) * np.clip(distance*.47+.5,0,1)
    return rgba(col,alpha)


def cloud(fog=False):
    """Integrate a lit, turbulent density volume; flashes illuminate the same bank from below."""
    lobes = [(-.52,.04,.03,.37),(-.25,-.13,.08,.46),(.05,-.24,-.03,.49),
             (.37,-.10,.03,.39),(.60,.04,-.03,.29),(.21,.09,.15,.43),(-.16,.13,.12,.39)]
    def density(px,py,pz):
        shape = np.full(np.broadcast(px, py, pz).shape,-2.)
        for cx,cy,cz,r in lobes:
            d = r - np.sqrt((px-cx)**2 + ((py-cy)*1.13)**2 + ((pz-cz)*1.10)**2)
            shape = np.maximum(shape,d)
        n = noise(px*5+7,py*5+8,pz*5+4)*.30 + noise(px*12+3,py*12,pz*12)*.13 + noise(px*27,py*27+6,pz*27)*.055
        return np.clip((shape+n)*4,0,1)
    light = np.array([-.52,-.69,.51])
    trans = np.ones_like(x)
    day,lit = np.zeros((*x.shape,3)),np.zeros((*x.shape,3))
    for z in np.linspace(.72,-.63,42):
        d = density(x,y,z)
        extinction = 1-np.exp(-d*(.28 if fog else .38))
        shadow = sum(density(x+light[0]*s,y+light[1]*s,z+light[2]*s) for s in (.07,.17,.32))
        sun = np.exp(-shadow*1.05)
        cool,warm = (rgb(107,167,190),rgb(247,255,252)) if fog else (rgb(52,47,83),rgb(185,194,215))
        surface = mix(cool,warm,sun)
        glow = np.exp(-((x-.13)**2/.19+(y-.13)**2/.15+(z-.06)**2/.32))*(.44+.51*d)
        weight = (trans*extinction)[...,None]
        day += weight*surface
        lit += weight*mix(surface,rgb(255,224,168),glow)
        trans *= 1-extinction
    alpha = 1-trans
    return [rgba(color/np.maximum(alpha[...,None],.0001),alpha) for color in (day,lit)]


def main():
    atlas = Image.new('RGBA',(SIZE*4,SIZE*2))
    cells = [ice(i) for i in range(4)] + cloud() + [cloud(True)[0]]
    snow = Image.open(ROOT/'media/storm-snowfield.webp').convert('RGBA')
    cells.append(snow.resize((SIZE,SIZE), Image.Resampling.LANCZOS))
    for i,cell in enumerate(cells):
        atlas.paste(cell,((i%4)*SIZE,(i//4)*SIZE))
    atlas.save(ROOT/'ink/weather-atlas.webp',quality=93,method=6,alpha_quality=97)


if __name__ == '__main__':
    main()

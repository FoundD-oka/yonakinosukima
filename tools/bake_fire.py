"""Bake the two looping RGBA fire flipbooks used by the portal toy.

Run with Python, NumPy, SciPy, Pillow (WebP) and Numba. This is an offline
tool; playing the game only requires the two WebP textures.
"""
from pathlib import Path
import math
import sys
from PIL import ImageDraw
import numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "dist" / "media"
FRAMES = 40
TAU = math.tau
# A periodic gradient lattice lets hot sheets advance through frame 39 -> 0
# without resetting the fluid or cross-fading two unrelated shapes.
RNG = np.random.default_rng(817)
GRAD = RNG.normal(size=(32, 32, 32, 3))
GRAD /= np.linalg.norm(GRAD, axis=3, keepdims=True)
GRAD = np.ascontiguousarray(GRAD, dtype=np.float32)


@njit(inline="always")
def saturate(x):
    return min(1., max(0., x))


@njit(inline="always")
def ease(x):
    x = saturate(x)
    return x * x * (3. - 2. * x)


@njit
def noise(x, y, z, period):
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    dx, dy, dz = x - ix, y - iy, z - iz
    fx, fy, fz = ease(dx), ease(dy), ease(dz)
    total = 0.
    for k in range(2):
        for j in range(2):
            for i in range(2):
                g = GRAD[(ix+i) % period, (iy+j) & 31, (iz+k) & 31]
                dot = g[0]*(dx-i) + g[1]*(dy-j) + g[2]*(dz-k)
                total += (fx if i else 1-fx)*(fy if j else 1-fy)*(fz if k else 1-fz)*dot
    return total * 1.9


@njit
def displacement(s, v, z, t, seed):
    # Material coordinates in a shear flow. Domain warping bends hotter, thin
    # reaction fronts around cooler pockets without breaking frame continuity.
    spin = TAU*t + seed
    a = noise(s*5.0-4*t, v*11.4+seed, z*6.2+seed*.37, 4)
    b = noise(s*5.6-4*t, v*17.1+seed+8., z*8.2+2.+.24*math.sin(spin), 4)
    p = s + .093*b
    q = v + .054*a
    n = noise(p*11.5-8*t, q*23.3+seed+3.1, z*17.2+seed*.3, 8)
    f = noise(p*24.-16*t+n*.85, q*47.+seed+1.1+a, z*30.+seed*.47, 16)
    g = noise(p*54.-32*t+n*1.23, q*79.+seed+5.+a*1.7, z*53.+seed*.31, 32)
    return .57*a + .37*n + .24*f + .12*g, b, n, .74*f+.29*g


@njit
def warp_vortices(s, v, eddies):
    for cx, cy, radius, turn in eddies:
        dx, dy = s-cx, v-cy
        dist2 = (dx*dx+dy*dy)/(radius*radius)
        if dist2 >= 4.0:
            continue
        angle = turn*math.exp(-dist2*1.8)*ease((4-dist2)*.5)
        co, si = math.cos(angle), math.sin(angle)
        s, v = cx+co*dx-si*dy, cy+si*dx+co*dy
    return s, v


def vortex_field(t, seed, hearth):
    values = []
    for i in range(9):
        side = 1 if i % 2 else -1
        age = (t + .1111*i + .025*math.sin(i*7.3+seed)) % 1
        s = -.16 + 1.31*age
        width = .037+.078*age if hearth else .006+.094*age
        cross = side*width*(.65+.23*math.sin(i*5.4+seed))
        radius = .046+.085*age
        angle = side*(1.56+.85*math.sin(i*2.9+seed))*ease((s+.02)*3.1)*ease((1-age)*6)
        values.append([s, cross, radius, angle])
    return np.array(values)


@njit
def sample_flame(s, v, t, seed, hearth, eddies):
    if s < -.025 or s > 1.10 or abs(v) > .34:
        return 0., 0., 0., 0.
    original = s
    s,v = warp_vortices(s,v,eddies)
    x = max(0., s)
    if hearth:
        radius = (.155+.035*math.sin(math.pi*min(1.,x)))*(1.-.86*min(1.,x)**.88)
    else:
        radius = (.006+.155*x**.88)*(1.-.51*ease((x-.65)/.46))
    # Weak changing centre-line; most of the silhouette is formed by shear.
    v -= (.003+.030*x)*math.sin(9.*s-TAU*t+seed)
    if abs(v) > radius*2.85+.033*x: 
        return 0., 0., 0., 0.
    # Integrate emission and transmittance from back to front through the gas.
    # Hot reaction sheets are bright; evacuated pockets and cooler outer gases
    # retain their own radiance instead of acquiring a solid opaque paint fill.
    red = green = blue = alpha = 0.
    for k in range(7):
        depth = ((k+.5)/7*2.-1.)*1.28
        z = depth*radius
        n, b, curls, fine = displacement(s,v,z,t,seed)
        radial = math.sqrt((v/(radius+.00001))**2 + depth*depth)
        mix = 1.-radial + (.25+1.15*ease(x*2.5))*n
        # Roll the hot boundary into thin internal tongues. These share the
        # flow's coordinates instead of adding static pixel grain.
        ridge = abs(noise(s*15.-12*t+1.7*n, v*33.+1.18*b+seed, z*15.+seed, 12))
        fissure = ease((.19-ridge)*6.8)*ease((x-.12)*3.0)
        axial = 1. - ease((x-(.57 if hearth else .65)) / (.46 if hearth else .36))
        mix -= (1.-axial)*1.03
        if mix < -.13:
            continue
        front = math.exp(-((mix-.087-.045*curls)/(.082+.05*(1-x)))**2)
        folds = math.exp(-((mix-(.29+.13*b))/.17)**2)
        body = ease((mix+.026)*2.7)
        density = (front*.84+folds*.22+body*.24)*ease((mix+.13)/.16)*(1.-.68*fissure)
        fade = ease((1.015-original)*15.) * ease((original+.004)*95.)
        density *= fade
        if not hearth:
            density *= 1.-.50*ease((original-.53)/.46)
        if density < .001:
            continue
        temp = saturate(.28+.44*body+.27*front+.20*folds-.32*x+.32*curls+.17*fine+.20*b-.11*fissure+.095*(1.-ease(x*1.6)))
        # Piecewise exposure of the thermal continuum. Whites are confined to
        # the densest, hottest folds; edge gases stay copper- and red-orange.
        lum = .52 + .83*temp
        rr = (.70+.30*ease((temp+.08)*2.2))*lum
        gg = (.050+.96*temp**1.24)*lum
        bb = (.009+.65*temp**4.6)*lum
        a = 1.-math.exp(-density*(.82 if hearth else .97))
        red,green,blue = rr*a+red*(1.-a),gg*a+green*(1.-a),bb*a+blue*(1.-a)
        alpha = a+alpha*(1.-a)
    return red,green,blue,alpha


@njit(parallel=True)
def render_jet(width, height, t, eddies):
    out = np.zeros((height,width,4),np.float32)
    for row in prange(height):
        for col in range(width):
            s = ((col+.5)/width-.014)/.972
            v = (.53-(row+.5)/height)*height/width*1.23
            red,green,blue,a = sample_flame(s,v,t,3.23,False,eddies)
            # A small desaturated blue reaction zone attaches it to the nozzle.
            if 0 < s < .15:
                foot = math.exp(-((v/.0075)**2)) * ease(s/.012)* (1-ease((s-.022)/.086))*.77
                red=red*(1-foot)+.39*foot;green=green*(1-foot)+.66*foot;blue=blue*(1-foot)+.94*foot;a=a*(1-foot)+foot
            y=(row+.5)/height
            margin=ease((y-.027)/.063)*ease((.974-y)/.058)
            out[row,col,0],out[row,col,1],out[row,col,2],out[row,col,3]=red*margin,green*margin,blue*margin,a*margin
    return out


# Unevenly spaced burners with separate plume scales; the more distant
# columns move at a different phase and show through holes in the front bank.
BURNERS = np.array([
  [.06,.49,.85,1.5,.12], [.29,.59,1.02,22.5,.33], [.54,.51,.92,14.1,.56],
  [.83,.70,1.,8.6,.79], [1.03,.51,1.,4.9,.04],
  [.14,.76,1.10,15.4,.13], [.39,.88,.87,9.3,.29], [.63,.72,1.15,24.1,.67],
  [.89,.91,.90,1.7,.85], [1.07,.63,1.,6.2,.93],
], dtype=np.float64)


@njit(parallel=True)
def render_hearth(width,height,t,fields):
    out=np.zeros((height,width,4),np.float32)
    for row in prange(height):
        for col in range(width):
            x=(col+.5)/width; h=(height-row-.5)/height
            coal = (1.-ease(h/.14))*(.42+.12*math.sin(x*37+TAU*t)+.09*math.cos(x*89-TAU*t))
            red, green, blue, alpha = coal*.91,coal*.31,coal*.031,coal
            for j in range(len(BURNERS)):
                centre,length,fat,seed,offset=BURNERS[j]
                s=h/length
                if s>1.08:
                    continue
                v=(x-centre)*width/(height*length*fat)
                v += (.026+.075*s)*math.sin(s*5.+TAU*t+seed)
                R,G,B,A=sample_flame(s,v,(t+offset)%1,seed,True,fields[j])
                if j<5:
                    R*=.75;G*=.64;B*=.60
                red=R+red*(1.-A);green=G+green*(1.-A);blue=B+blue*(1.-A);alpha=A+alpha*(1.-A)
            out[row,col,0],out[row,col,1],out[row,col,2],out[row,col,3]=red,green,blue,alpha
    return out


def expose(field):
    # A small optical bloom, confined to hot material. Keep the output straight
    # alpha so ordinary source-over yields clean edges even on a white canvas.
    # Match the hot outer surface to cooler optical wisps beyond it.
    field = gaussian_filter(field,(.37,.37,0))
    rgb, a = field[:,:,:3], field[:,:,3]
    emission = np.maximum(rgb - np.array([.44,.31,.17],dtype=np.float32),0)
    bloom = gaussian_filter(emission,(2.5,2.5,0))*.22 + gaussian_filter(emission,(7,7,0))*.18
    rgb = rgb + bloom
    a = np.minimum(1.,a + bloom[:,:,0]*.93)
    rgb = np.clip(rgb / np.maximum(a[:,:,None],1e-6),0,1)
    return Image.fromarray(np.uint8(np.clip(np.dstack([rgb,a])*255+.5,0,255)))


def frame(kind,index):
    t=index/FRAMES
    if kind=="jet":
        picture = expose(render_jet(384,160,t,vortex_field(t,3.23,False)))
        alpha = np.asarray(picture.getchannel("A")).copy()
        alpha[:2] = alpha[-2:] = 0
        alpha[:,:2] = alpha[:,-2:] = 0
        picture.putalpha(Image.fromarray(alpha))
        return picture
    fields=np.array([vortex_field((t+burner[4])%1,burner[3],True) for burner in BURNERS])
    base=expose(render_hearth(240,160,t,fields))
    embers=Image.new("RGBA",base.size)
    draw=ImageDraw.Draw(embers)
    for j in range(23):
        seed=j*7.79
        age=(t*(1+j%2)+j*.1721)%1
        x=(j*.73317)%1 + math.sin(seed+TAU*age)*age*.041
        y=1.-age*(.43+.50*(.5+.5*math.sin(seed)))
        life=math.sin(math.pi*age)**.55
        radius=.33+.44*(.5+.5*math.sin(j*39.1))
        px,py=x*base.width,y*base.height
        draw.ellipse((px-radius,py-radius*1.8,px+radius,py+radius*1.8),fill=(255,179,85,round(180*life)))
    base.alpha_composite(embers)
    return base


def main():
    if "--sample" in sys.argv:
        for kind in ["jet","hearth"]:
            frames=[frame(kind,i) for i in [1,12,23]]
            w,h=frames[0].size
            board=Image.new("RGB",(w*3,h*2))
            for j,back in enumerate(["#142135","#f6f4f4"]):
                for i,f in enumerate(frames):
                    bg=Image.new("RGBA",(w,h),back);bg.alpha_composite(f);board.paste(bg,(i*w,j*h))
            board.save(f"/tmp/sukima-baked-{kind}.jpg",quality=95)
        return
    DEST.mkdir(parents=True,exist_ok=True)
    for kind in ["jet","hearth"]:
        f=frame(kind,0);w,h=f.size
        sheet=Image.new("RGBA",(w*8,h*5))
        for i in range(FRAMES):
            sheet.paste(f if i==0 else frame(kind,i),((i%8)*w,(i//8)*h))
        path=DEST/f"flame-{kind}.webp"
        sheet.save(path,format="WEBP",quality=93,method=5,exact=False)
        print(path,path.stat().st_size,flush=True)


if __name__=="__main__":
    main()

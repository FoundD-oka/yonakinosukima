"""Build playback cels from a 1918×662, 24 fps source. Usage: python extract_gengar_actor.py clip.mp4 out-dir"""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

CLIPS = {
    'peek': list(range(0, 14)),
    'leap': list(range(13, 22)),
    'settle': list(range(20, 37)),
    'rise': list(range(33, 41)),
    'hang': list(range(62, 73)),
    'coil': list(range(73, 77)),
    'tumble': list(range(76, 85)),
    'dive': list(range(85, 91)),
    'preSpin': list(range(91, 95)),
    'spin': list(range(94, 110)),
    'sideExit': [119,120,121,122],
    'grin': list(range(121, 130)),
    'cast': list(range(129, 145)),
    'turn': list(range(143, 151)),
    'back': list(range(153, 164)),
    'evade': list(range(164, 171)),
    'ribbon': list(range(170,178))+list(range(181,197))+[198,199,200],
    'dash': [199, 200, 201, 202],
    'emerge': list(range(203, 213)),
    'victory': list(range(207, 222))
}


def window(n):
    """Broad half-size search regions keep independent portals and fireballs outside."""
    if n <= 40: return 0, 0, 959, 330
    if n <= 72: return 333, 0, 614, 330
    if n<=75: return (230,0,610,331)
    if n <= 90: return 0, 15, 410, 331
    if n in (91,92): return (105,250,535,331)
    if n==93: return (320,172,738,331)
    if n <= 109: return 495, 0, 917, 331
    if n <= 144: return 213, 46, 529, 325
    if n <= 170: return 286, 66, 630, 324
    if n <= 200: return 468, 23, 793, 167
    if n <= 202: return 430, 46, 632, 231
    return 365, 56, 590, 324


# Coarse witness polygons enclose only this character. The RGB/alpha matte supplies its fine edge.
# Coordinates are in the 959×331 inspection view. Tight boundaries at portal planes are intentional.
RIBBONS = {
    119:[(133,179),(154,162),(251,122),(279,131),(286,193),(162,250)],
    120:[(140,210),(187,161),(267,87),(342,84),(350,168),(168,220),(151,237)],
    171:[(102,65),(223,66),(425,150),(405,163),(86,135)],
    172:[(95,83),(237,67),(313,83),(310,151),(124,164),(88,126)],
    173:[(89,94),(246,90),(388,122),(405,166),(360,181),(91,109)],
    174:[(95,102),(195,95),(601,172),(681,180),(686,228),(632,244),(94,108)],
    175:[(108,103),(276,114),(626,186),(675,223),(650,238),(558,221),(114,115)],
    176:[(254,137),(441,150),(813,222),(866,246),(849,312),(810,309),(695,242),(254,145)],
    177:[(478,184),(590,172),(755,220),(829,241),(783,272),(573,242),(476,205)],
    181:[(132,216),(223,193),(296,187),(302,227),(204,270),(144,279)],
    182:[(132,221),(239,189),(328,156),(360,164),(342,206),(280,239),(189,270),(147,273)],
    183:[(146,241),(208,214),(553,98),(612,111),(602,177),(528,194),(147,251)],
    184:[(283,197),(476,129),(714,77),(762,90),(769,129),(746,153),(613,180),(285,211)],
    185:[(434,171),(625,110),(802,67),(856,87),(868,117),(857,144),(809,160),(435,179)],
    186:[(659,81),(819,70),(868,104),(877,136),(855,164),(682,180),(656,151)],
    187:[(659,77),(822,66),(869,105),(878,141),(854,166),(683,182),(652,154)],
    188:[(355,160),(506,124),(866,113),(857,132),(649,157),(510,198),(358,213)],
    189:[(118,216),(399,171),(862,112),(867,128),(539,181),(237,263),(129,280)],
    190:[(116,236),(261,229),(757,132),(758,146),(409,210),(133,305)],
    191:[(124,251),(226,243),(306,241),(322,267),(296,288),(138,309)],
    192:[(159,257),(401,247),(592,261),(644,299),(647,315),(556,317),(314,292),(158,300)],
    193:[(215,272),(337,257),(631,279),(684,309),(672,320),(448,311),(213,288)],
    194:[(229,226),(425,162),(734,63),(791,50),(811,67),(810,112),(780,134),(237,234)],
    195:[(406,182),(586,137),(817,60),(838,55),(838,145),(757,145),(408,193)],
    196:[(448,155),(642,108),(838,86),(839,127),(762,136),(451,171)],
    198:[(673,49),(755,39),(846,59),(846,138),(731,147),(665,117)]
}

def cut_ribbon(image, n):
    from PIL import ImageDraw
    poly=[(px*2,py*2) for px,py in RIBBONS[n]]
    l,t,r,b=min(x for x,y in poly),min(y for x,y in poly),max(x for x,y in poly)+1,max(y for x,y in poly)+1
    region=Image.new('L',(r-l,b-t));ImageDraw.Draw(region).polygon([(x-l,y-t) for x,y in poly], fill=255)
    rgb=np.array(image.crop((l,t,r,b))).astype('i2')
    rr,gg,bb=rgb.transpose(2,0,1)
    dark=(gg<105)&(rr<142)&(bb<158)
    violet=(rr<172)&(gg<146)&(bb>gg+6)&(abs(bb-rr)<47)
    red=(rr>gg+27)&(bb>gg+7)&(gg<151)&(rr-bb>20)
    allowed=np.asarray(region)>0
    yy,xx=np.mgrid[t:b,l:r]/2
    if n==191: allowed &= (xx>218)|(yy>=253-(xx-158)*.027)
    if n==195: allowed &= (xx<791)|((yy>=76-(xx-791)*.33)&(yy<=142))
    if n==196: allowed &= (xx<786)|((yy>=104-(xx-786)*.23)&(yy<=129-(xx-786)*.08))
    if n==198: allowed &= (xx<788)|((yy>=55+(xx-788)*.27)&(yy<=135.5))
    seed=(dark|violet|red)&allowed
    labs,_=nd.label(nd.binary_closing(np.pad(seed,2),iterations=2)[2:-2,2:-2])
    sizes=np.bincount(labs.ravel());sizes[0]=0
    mask=nd.binary_fill_holes(np.pad(labs==sizes.argmax(),1))[1:-1,1:-1]
    broad=(gg<193)&(rr<225)&(bb<219)
    broad=nd.binary_closing(np.pad(broad,5),iterations=3)[5:-5,5:-5]
    bright=nd.binary_fill_holes(np.pad(broad,2))[2:-2,2:-2] & ~broad & allowed
    labs,num=nd.label(bright)
    if num:
        totals=np.bincount(labs.ravel())
        touched=np.bincount(labs.ravel(),weights=nd.binary_dilation(mask,iterations=6).ravel(),minlength=num+1)
        take=(totals>9)&(totals<28000)&(touched>5);take[0]=False
        teeth=take[labs]
        mask |= teeth | (nd.binary_dilation(teeth,iterations=4)&broad&allowed)
    mask=nd.binary_fill_holes(np.pad(mask,2))[2:-2,2:-2]
    # Along pen-thin strokes use fractional ink coverage without retaining any of the paper.
    edge=nd.binary_dilation(mask,iterations=1)&~nd.binary_erosion(mask,iterations=1)
    alpha=np.where(edge,np.clip((252.0-gg)/205,0,1),mask.astype(float))
    if n in (171,176,192,193): # warm flash is visible through the projectile/face in these original drawings.
        alpha=np.maximum(nd.binary_erosion(mask,iterations=1),alpha)
    af=np.maximum(.02,alpha[...,None]);rgb=np.uint8(np.clip((rgb-(1-af)*np.array([253,252,248]))/af,0,255))
    result=Image.fromarray(np.dstack((rgb,np.uint8(alpha*255))),'RGBA');box=result.getbbox()
    return result.crop(box),(l+box[0],t+box[1])


def extract(image, n):
    if n in RIBBONS: return cut_ribbon(image,n)
    x1,y1,x2,y2=window(n)
    l,t,r,b=x1*2,y1*2,min(image.width,2*x2),min(image.height,2*y2)
    small=np.asarray(image.crop((l,t,r,b)).resize(((r-l)//2,(b-t)//2),Image.Resampling.BILINEAR)).astype(np.int16)
    red,green,blue=small.transpose(2,0,1)
    body=(red>=78)&(green>=50)&(green<131)&(blue>green+11)&(abs(blue-red)<27)
    clusters,num=nd.label(nd.binary_closing(body,iterations=2))
    counts=np.bincount(clusters.ravel(), minlength=num+1);counts[0]=0
    iy,ix=np.nonzero(clusters==counts.argmax())
    x0=max(l,l+2*(int(ix.min())-28));y0=max(t,t+2*(int(iy.min())-22))
    x3=min(r,l+2*(int(ix.max())+26));y3=min(b,t+2*(int(iy.max())+22))
    if n<=14: y3=min(y3,604)
    if n in (143,144): y0=max(y0,372)
    if n in (145,146): y0=max(y0,278)
    if 19<=n<=38: y3=min(y3,601)
    if n in range(154,164): y3=min(y3,606)
    if n in (204,205,206,219,220,221): y3=min(y3,{204:605,205:621,206:618,219:620,220:620,221:601}[n])
    rgb=np.array(image.crop((x0,y0,x3,y3))).astype(np.int16)
    rr,gg,bb=rgb.transpose(2,0,1)
    mid=(rr>74)&(gg>48)&(gg<146)&(bb>gg+8)&(abs(bb-rr)<40)
    pigment=(rr>84)&(rr>gg*1.38)&(bb>gg*1.17)&(rr>bb+20)&(bb<181)
    if n>=206:
        # Ember reds share the eye hue, but occur outside the head silhouette.
        # Keep red pigment only when a body interior encloses it on several sides.
        filled=nd.binary_fill_holes(nd.binary_closing(mid,iterations=6))
        pigment &= nd.binary_dilation(filled,iterations=6)
    mid=nd.binary_opening(mid,iterations=2)
    pigment=nd.binary_opening(pigment,iterations=2)
    colors=mid|pigment
    dist=nd.distance_transform_edt(~colors)
    ink=(gg<133)&(rr<170)&(bb<174)&(rr>gg-3)
    mask=(colors|(ink&(dist<8.5)))
    mask=nd.binary_closing(np.pad(mask,2),iterations=2)[2:-2,2:-2]
    labels,count=nd.label(mask)
    weights=np.bincount(labels.ravel(),weights=mid.ravel(),minlength=count+1);weights[0]=0
    if not np.any(weights): raise ValueError(f'No body on frame {n}')
    mask=nd.binary_fill_holes(np.pad(labels==np.argmax(weights),2))[2:-2,2:-2]
    # Light teeth and sclera may extend well beyond the purple cheek. Their outline
    # still closes in the uncropped drawing even if it falls outside the violet matte.
    broad=(gg<191) & (rr<224) & (bb<218)
    broad=nd.binary_closing(np.pad(broad,4),iterations=3)[4:-4,4:-4]
    enclosed=nd.binary_fill_holes(np.pad(broad,2))[2:-2,2:-2] & ~broad
    holes,nh=nd.label(enclosed)
    if nh:
        sizes=np.bincount(holes.ravel())
        touch=np.bincount(holes.ravel(),weights=nd.binary_dilation(mask,iterations=7).ravel(),minlength=nh+1)
        selected=(sizes>9)&(sizes<30000)&(touch>=3);selected[0]=False
        inside=selected[holes]
        mask |= inside | (nd.binary_dilation(inside,iterations=5) & broad)
    mask=nd.binary_fill_holes(np.pad(mask,2))[2:-2,2:-2]
    # Recover anti-aliased ink right at the contour against the ivory paper.
    core=nd.binary_erosion(mask,iterations=2,border_value=0)
    band=nd.binary_dilation(mask,iterations=2)&~core
    darkness=(252.0-gg)/204.0
    alpha=np.uint8(255*np.where(core,1,np.where(band,np.clip(darkness,0,1),0)))
    if n==205:
        from PIL import ImageDraw
        silhouette=Image.new('L',(x3-x0,y3-y0))
        boundary=[(396,259),(415,248),(424,218),(439,228),(453,220),(468,232),(491,218),(511,227),(528,222),(549,216),(546,244),(558,253),(555,280),(564,288),(558,304),(535,312),(417,313),(397,301),(391,278)]
        ImageDraw.Draw(silhouette).polygon([(px*2-x0,py*2-y0) for px,py in boundary],fill=255)
        mask &= np.asarray(silhouette)>0
    if n>=203:
        # Colored flames outside the opaque character need no captured fringe.
        alpha=np.where(mask,255,0).astype('uint8')
        alpha=np.uint8(255*np.clip(nd.gaussian_filter(alpha.astype(float)/255,.55),0,1))
    alpha[alpha<16]=0
    # Decontaminate pale paper at semi-transparent edge pixels before compositing.
    af=np.maximum(alpha.astype('f4')/255,.05)[...,None]
    cleaned=np.clip((rgb.astype('f4')-(1-af)*np.array([253,252,248]))/af,0,255)
    result=Image.fromarray(np.dstack((cleaned.astype('uint8'),alpha)),'RGBA')
    box=result.getbbox()
    return result.crop(box),(x0+box[0],y0+box[1])


def build_frames(directory, destination):
    """Pack source-size frames with two pixels of transparent filtering gutter."""
    destination.mkdir(parents=True,exist_ok=True)
    frames={}
    regions=[]
    source_frames={}
    for n in sorted({n for seq in CLIPS.values() for n in seq}):
        im=Image.open(directory/f'f{n:03d}.png').convert('RGB')
        tile,source=extract(im,n)
        # The clip is typically viewed at 1/3–1/2 size. Keep 80% of source detail.
        scale=.8
        w,h=tile.size
        tile=tile.resize((max(1,round(w*scale)),max(1,round(h*scale))),Image.Resampling.LANCZOS)
        regions.append((n,tile,w,h))
        source_frames[n]=source
    regions.sort(key=lambda item:-item[1].height)
    rows=[];width=3072
    for n,tile,w,h in regions:
        for row in rows:
            if row['used']+tile.width+4<=width: break
        else:
            row={'used':2,'height':tile.height+4,'top':sum(x['height'] for x in rows)+2};rows.append(row)
        x,y=row['used'],row['top'];row['used']+=tile.width+4
        # sw/sh are storage pixels. w/h and anchor coordinates are original drawing pixels.
        frames[str(n)]={'x':x,'y':y,'w':tile.width,'h':tile.height,'cx':tile.width/2,'cy':tile.height/2,
                        'sourceX':source_frames[n][0],'sourceY':source_frames[n][1],'ox':source_frames[n][0],'oy':source_frames[n][1],'sourceW':w,'sourceH':h}
    atlas=Image.new('RGBA',(width,sum(row['height'] for row in rows)+2))
    for n,tile,w,h in regions:
        f=frames[str(n)];atlas.paste(tile,(f['x'],f['y']))
    temporary=destination/'actor-building.webp'
    atlas.save(temporary,lossless=False,quality=93,method=6,alpha_quality=100)
    temporary.replace(destination/'actor.webp')
    (destination/'actor.json').write_text(json.dumps({'image':'actor.webp','fps':24,'atlasScale':.8,'sourceSize':[1918,662],'clips':CLIPS,'frames':frames},separators=(',',':')))
    return atlas,frames


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('clip',type=Path);parser.add_argument('destination',type=Path)
    parser.add_argument('--frames',type=Path,help='reuse predecoded source PNGs')
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        directory=args.frames or Path(folder)
        if not args.frames:
            subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(args.clip),'-start_number','0','-pix_fmt','rgb24',str(directory/'f%03d.png')],check=True)
        build_frames(directory,args.destination)

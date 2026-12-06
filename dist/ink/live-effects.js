// The drawing axes come from the stroke or impact normal. All marks are ink paths in world space.
(() => {
  'use strict';
  const tau = 2*Math.PI;
  const ink = '#300b2b', paperTone = '#fcfbf7';
  const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function ease(a,b,x){ const s=clamp((x-a)/(b-a));return s*s*(3-2*s) }
  function hash(n){const x=Math.sin(n*91.721+4.17)*43758.5453;return x-Math.floor(x)}
  function numeric(v){
    if(Number.isFinite(v))return v;
    const s=String(v||'');let n=0;
    for(let i=0;i<s.length;i++)n=(n*31+s.charCodeAt(i))%19373;
    return n;
  }
  function vector(x,y,dx=1,dy=0){const l=Math.hypot(x,y);return l>1e-5?{x:x/l,y:y/l}:{x:dx,y:dy}}
  function tone(a,b,t){return 'rgb('+a.map((v,i)=>Math.round(mix(v,b[i],t))).join(',')+')'}
  function closed(ctx,points,fill){
    if(!points.length)return;
    ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  function nib(ctx,x,y,dx,dy,width,color){
    const l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+dx*.36+nx*width,y+dy*.36+ny*width,x+dx,y+dy);
    ctx.quadraticCurveTo(x+dx*.42-nx*width*.49,y+dy*.42-ny*width*.49,x,y);
    ctx.fillStyle=color;ctx.fill();
  }
  let paperPattern=null,patternOwner=null;
  function paper(ctx,w,h){
    ctx.fillStyle=paperTone;ctx.fillRect(0,0,w,h);
    if(ctx!==patternOwner){
      patternOwner=ctx;paperPattern=null;
      const surface=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(144,144):
        (typeof document!=='undefined'?document.createElement('canvas'):null);
      if(surface){
        surface.width=surface.height=144;
        const g=surface.getContext('2d'),img=g.createImageData(144,144);
        for(let y=0;y<144;y++)for(let x=0;x<144;x++){
          const i=(y*144+x)*4,grain=hash(y*144+x);
          img.data[i]=105;img.data[i+1]=83;img.data[i+2]=58;
          img.data[i+3]=Math.round(1.5+4*grain*grain+1.7*(.5+.5*Math.cos((x+y)*tau/144)));
        }
        g.putImageData(img,0,0);paperPattern=ctx.createPattern(surface,'repeat');
      }
    }
    if(paperPattern){ctx.fillStyle=paperPattern;ctx.fillRect(0,0,w,h)}
  }

  function rim(g,r,time){
    let pts=g.points||[];
    if(pts.length<2)return null;
    if(pts.length<17){
      const dense=[pts[0]],steps=Math.ceil(16/(pts.length-1));
      for(let i=1;i<pts.length;i++)for(let j=1;j<=steps;j++){
        const t=j/steps;
        dense.push({x:mix(pts[i-1].x,pts[i].x,t),y:mix(pts[i-1].y,pts[i].y,t)});
      }
      pts=dense;
    }
    const n=pts.length;
    let length=0;const along=[0];
    for(let i=1;i<n;i++){length+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);along.push(length)}
    if(length<.25)return null;
    const open=clamp(g.opening||0),heat=clamp(g.heat||0),seed=numeric(g.seed??g.id);
    const signNormal=g.normal||{x:0,y:-1};
    const mid=Math.floor((n-1)*.5);
    const ma=pts[Math.max(0,mid-1)],mb=pts[Math.min(n-1,mid+1)];
    const dominant=vector(mb.x-ma.x,mb.y-ma.y,g.tangent?.x??1,g.tangent?.y??0);
    const side=(-dominant.y*signNormal.x+dominant.x*signNormal.y)>=0?1:-1;
    const base=Math.max(.52,Math.min(length*.008,1.6,r*.028));
    const spread=open*Math.min(length*.115,r*.44);
    // The offset is continuous through bends. The lip does not flip over at a vertical tangent.
    let last=dominant;
    const contour=pts.map((p,i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];
      last=vector(b.x-a.x,b.y-a.y,last.x,last.y);
      const nx=-last.y*side,ny=last.x*side,t=along[i]/length;
      const belly=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.88);
      const grain=.035*Math.sin(t*18+seed)+.021*Math.sin(t*43+seed*.3);
      const shimmer=.07*heat*Math.sin(t*14-time*8.3+seed);
      const outer=belly*(base+spread)*(1+grain+shimmer);
      const front=outer*(.46+.23*t+.05*Math.sin(seed+.8));
      const back=outer*(.96-.23*t);
      const edge=belly*(Math.min(.19*spread+r*.021,3.6)+base*.64);
      return {x:p.x,y:p.y,nx,ny,t,front,back,innerFront:Math.max(0,front-edge),innerBack:Math.max(0,back-edge*.78),edge};
    });
    return {contour,open,heat,length,seed};
  }
  function lineAt(ring,k,sign){return ring.map(v=>({x:v.x+v.nx*v[k]*sign,y:v.y+v.ny*v[k]*sign}))}
  function aperture(ctx,g,shape,r,edition,time){
    const ring=shape.contour;
    const upper=lineAt(ring,'back',1),lower=lineAt(ring,'front',-1);
    closed(ctx,upper.concat(lower.reverse()),ink);
    if(shape.open<.085)return;
    const middle=ring[Math.floor(ring.length/2)],thick=middle.front+middle.back;
    const grad=ctx.createLinearGradient(middle.x-middle.nx*thick*.55,middle.y-middle.ny*thick*.55,
      middle.x+middle.nx*thick*.74,middle.y+middle.ny*thick*.74);
    const hot=ease(.04,.9,shape.heat);
    const palette=edition==='ice'?[[48,103,135],[113,180,199],[217,250,250],[101,153,181]]:
      edition==='thunder'?[[66,47,97],[123,105,159],[234,204,157],[97,77,130]]:
      [[194,77,108],[241,151,127],[255,216,149],[225,116,126]];
    grad.addColorStop(0,tone([70,47,75],palette[0],hot));grad.addColorStop(.30,tone([103,79,104],palette[1],hot));
    grad.addColorStop(.64,tone([117,94,121],palette[2],hot));grad.addColorStop(1,tone([79,57,84],palette[3],hot));
    closed(ctx,lineAt(ring,'innerBack',1).concat(lineAt(ring,'innerFront',-1).reverse()),grad);
    if(edition!=='fire'&&hot>.01){
      ctx.save();ctx.clip();ctx.globalAlpha*=hot;
      ctx.transform(-middle.ny,middle.nx,middle.nx,middle.ny,middle.x,middle.y);
      InkEditions.interior(ctx,edition,shape.length,thick,time,shape.seed);
      ctx.restore();
    }
    if(shape.open>.65&&shape.length>r*1.5){
      const first=Math.floor(ring.length*.13),last=Math.ceil(ring.length*.44);
      const strand=ring.slice(first,last);
      if(strand.length>2){
        const ridge=strand.map(v=>({x:v.x+v.nx*(v.innerBack+.25*v.edge),y:v.y+v.ny*(v.innerBack+.25*v.edge)}));
        const inner=strand.map((v,i)=>{const a=Math.sin(Math.PI*i/(strand.length-1));
          return {x:v.x+v.nx*(v.innerBack+.25*v.edge-a*Math.min(.9,r*.014)),y:v.y+v.ny*(v.innerBack+.25*v.edge-a*Math.min(.9,r*.014))}});
        closed(ctx,ridge.concat(inner.reverse()),hot>.5?tone(palette[1],palette[2],.55):'#ad949f');
      }
    }
  }

  // Ribbon of flame leaving the slit. Nested asymmetric washes share the same bending axis.
  function flameRibbon(ctx,length,half,phase,layer){
    const span=length*(1-layer*.17),width=half*(1-layer*.17);
    const wave=(x)=>length*(.053*Math.sin(x*8-phase*1.28)+.043*Math.sin(x*4+phase*.79))*(.25+x*.75);
    const amp=(x,side)=>width*Math.pow(Math.max(0,1-x),.91)*(1+.12*Math.sin(phase*1.2-x*15+side*1.3)+.15*Math.sin(phase*.71+x*9+side));
    const locus=(x,y)=>[x*span,wave(x)+y];
    const q=(x,y)=>locus(x,y);
    const top=(x,k=1)=>q(x,-amp(x,0)*k),bot=(x,k=1)=>q(x,amp(x,1)*k);
    ctx.beginPath();ctx.moveTo(...top(-.012,.95));
    ctx.bezierCurveTo(...top(.12,1),...top(.18,.61),...top(.29,.92));
    ctx.bezierCurveTo(...top(.42,1.23),...top(.52,.73),...top(.64,.97));
    ctx.quadraticCurveTo(...top(.72,.66),...top(.80,1.32));
    ctx.quadraticCurveTo(...top(.774,.42),...top(.74,.18));
    ctx.bezierCurveTo(...top(.84,.24),...top(.91,.58),...q(1.00,0));
    ctx.bezierCurveTo(...bot(.91,.48),...bot(.83,.28),...bot(.73,.20));
    ctx.quadraticCurveTo(...bot(.67,.74),...bot(.735,1.30));
    ctx.bezierCurveTo(...bot(.62,.94),...bot(.57,.55),...bot(.48,.95));
    ctx.bezierCurveTo(...bot(.39,1.15),...bot(.27,.56),...bot(.17,.91));
    ctx.quadraticCurveTo(...bot(.08,1.14),...bot(-.012,1));ctx.closePath();
    ctx.fillStyle=['#e97585','#f39882','#ffc491'][layer];ctx.fill();
  }
  function flameJet(ctx,g,time,r,shape){
    const hot=ease(.18,.97,shape.heat)*shape.open;if(hot<.02)return;
    const p=g.center||shape.contour[Math.floor(shape.contour.length/2)],n=g.normal||{x:0,y:-1};
    const seed=shape.seed,phase=time*7.3+seed*1.53;
    const len=Math.min(r*3.25,shape.length*1.16)*hot*(.76+.16*Math.sin(phase*.68)+.10*Math.sin(phase*1.52));
    const half=Math.min(shape.length*.27,r*.61)*Math.sqrt(hot)*(.93+.07*Math.cos(phase));
    if(len<1||half<1)return;
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(n.y,n.x));
    flameRibbon(ctx,len,half,phase,0);flameRibbon(ctx,len,half,phase,1);flameRibbon(ctx,len,half,phase,2);
    for(let i=0;i<3;i++){
      const lane=(time*(.98+i*.11)+hash(seed+8*i))%1,sg=i%2?1:-1;
      const h=Math.sin(lane*Math.PI),x=len*(.68+.53*lane),y=sg*half*(.08+.37*lane)+half*.16*Math.sin(lane*6+seed+i);
      if(h>0)nib(ctx,x,y,len*.095*h,-sg*.07*half,Math.max(.6,half*.07*h),i===2?'#f3ac92':'#ea8190');
    }
    ctx.restore();
  }
  function fork(ctx,x,y,dx,dy,sq,phase){
    const l=Math.hypot(dx,dy);if(l<1)return;const nx=-dy/l,ny=dx/l;
    const p=(t,v)=>({x:x+t*dx+nx*v*sq,y:y+t*dy+ny*v*sq});
    const knots=[p(0,0),p(.24,.63),p(.39,-.42),p(.56,.77),p(.69,-.32),p(1,0)];
    function filament(list,w,col){const lo=list.map((k,i)=>({x:k.x+nx*w*Math.sin(Math.PI*i/(list.length-1)),y:k.y+ny*w*Math.sin(Math.PI*i/(list.length-1))}));
      closed(ctx,list.concat(lo.reverse()),col)}
    filament(knots,Math.max(.85,sq*.32),'#58435e');filament(knots,Math.max(.5,sq*.15),'#f9e1c6');
    if(phase>.5)filament([knots[2],p(.48,-1.1),p(.59,-1.7)],Math.max(.6,sq*.25),'#80667f');
  }
  function gate(ctx,g,time,r,edition='fire'){
    const alpha=clamp(g.alpha??1);if(!alpha)return;
    const shape=rim(g,r,time);if(!shape)return;
    ctx.save();ctx.globalAlpha*=alpha;
    aperture(ctx,g,shape,r,edition,time);
    if(edition==='fire')flameJet(ctx,g,time,r,shape);
    else InkEditions.vent(ctx,edition,g,time,r,shape);
    const charge=clamp(g.charge||0);
    if(edition==='fire'&&charge>.55&&g.center&&shape.open>.12){
      const cycle=(time*2.24+hash(shape.seed))%1;
      if(cycle<.3){
        const which=Math.floor(time*2.24+hash(shape.seed)),ring=shape.contour;
        const k=ring[Math.min(ring.length-1,Math.floor(ring.length*(.25+.5*hash(shape.seed+which))))];
        const dir=hash(which+shape.seed*.3)>.5?1:-1;
        fork(ctx,k.x,k.y,(k.nx-dir*.39*k.ny)*r*.43,(k.ny+dir*.39*k.nx)*r*.43,r*.07,charge);
      }
    }
    ctx.restore();
  }
  // A partial line on the near edge can overprint a character mid-crossing.
  function gateLip(ctx,g,time,r){
    const shape=rim(g,r,time);if(!shape||shape.open<.03)return;
    const ring=shape.contour;
    ctx.save();ctx.globalAlpha*=clamp(g.alpha??1);
    closed(ctx,lineAt(ring,'front',-1).concat(lineAt(ring,'innerFront',-1).reverse()),ink);ctx.restore();
  }

  function orb(ctx,o,time,r,edition='fire'){
    if(edition!=='fire')return InkEditions.projectile(ctx,edition,o,r);
    const energy=clamp(o.energy??.5),seed=numeric(o.seed??1),age=o.age||0;
    const radius=r*(.118+.068*energy)*(1+.045*Math.sin(age*33+seed));
    const trail=(o.trail||[]).slice(-18);
    const end={x:o.x,y:o.y};
    if(trail.length&&Math.hypot(trail[0].x-end.x,trail[0].y-end.y)<Math.hypot(trail.at(-1).x-end.x,trail.at(-1).y-end.y))trail.reverse();
    trail.push(end);ctx.save();
    if(trail.length>2){
      const side1=[],side2=[],ribbon=[],bright=[];
      for(let i=0;i<trail.length;i++){
        const t=i/(trail.length-1),p=trail[i],a=trail[Math.max(0,i-1)],b=trail[Math.min(trail.length-1,i+1)];
        const v=vector(b.x-a.x,b.y-a.y),n={x:-v.y,y:v.x};
        const width=radius*(.065+.92*t*t)*(1+.14*Math.sin(t*9-age*15));
        side1.push({x:p.x+n.x*width*.8,y:p.y+n.y*width*.8});side2.push({x:p.x-n.x*width,y:p.y-n.y*width});
        ribbon.push({x:p.x+n.x*width*.32,y:p.y+n.y*width*.32});bright.push({x:p.x+n.x*width*.09,y:p.y+n.y*width*.09});
      }
      closed(ctx,side1.concat(side2.reverse()),'#67465f');closed(ctx,ribbon.concat(bright.reverse()),'#b5758b');
    }
    ctx.translate(o.x,o.y);ctx.rotate(Math.atan2(o.vy||0,o.vx||1));
    ctx.scale(radius*1.12,radius);
    ctx.beginPath();ctx.moveTo(1.02,-.07);ctx.bezierCurveTo(1.06,.45,.59,.87,.04,.94);
    ctx.bezierCurveTo(-.63,1.08,-1.04,.63,-1.13,.23);ctx.bezierCurveTo(-1.29,-.28,-.9,-.89,-.15,-.99);
    ctx.bezierCurveTo(.37,-1.1,1.00,-.73,1.02,-.07);ctx.closePath();ctx.fillStyle=ink;ctx.fill();
    const wash=ctx.createRadialGradient(.18,-.15,.05,.06,-.05,1.0);wash.addColorStop(0,'#ffe5a7');wash.addColorStop(.33,'#ffce93');wash.addColorStop(.69,'#f58e87');wash.addColorStop(1,'#cd586f');
    ctx.beginPath();ctx.ellipse(.04,-.06,.89,.79,-.25,0,tau);ctx.fillStyle=wash;ctx.fill();
    ctx.beginPath();ctx.ellipse(.22,-.10,.41,.31,-.35,0,tau);ctx.fillStyle='#ffe0a4';ctx.fill();ctx.restore();
  }

  // An incomplete crescent reads as an expanding puff on light paper and leaves its centre transparent.
  function puff(ctx,x,y,size,turn,alpha,color,seed){
    if(size<.25||alpha<=0)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(size,size);ctx.globalAlpha*=clamp(alpha);
    const f=hash(seed)*.22;
    ctx.beginPath();ctx.moveTo(-.88,.46);ctx.bezierCurveTo(-1.07,.08,-.96,-.55,-.45,-.82);
    ctx.bezierCurveTo(-.27,-.94,.03,-1.03,.22,-.84);ctx.bezierCurveTo(.56,-.91,.96,-.55,.88,-.18);
    ctx.bezierCurveTo(.99,-.01,.93,.16,.87,.26);ctx.bezierCurveTo(.79,-.17,.51,-.51,.20,-.43+f);
    ctx.bezierCurveTo(.08,-.35,.16,-.13,.04,-.07);ctx.bezierCurveTo(-.13,-.15,-.24,-.44,-.52,-.25);
    ctx.bezierCurveTo(-.78,-.10,-.85,.15,-.88,.46);ctx.closePath();ctx.fillStyle=color;ctx.fill();
    ctx.beginPath();ctx.moveTo(.59,.69);ctx.quadraticCurveTo(.76,.51,.67,.38);ctx.quadraticCurveTo(.52,.49,.59,.69);ctx.fill();
    ctx.restore();
  }
  function dust(ctx,t,r,power,seed){
    for(let i=0;i<6;i++){
      const d=hash(seed+i*2.1),phase=clamp((t-.07*d)/(1-.07*d));
      const x=(i%2?1:-1)*r*(.08+(.18+.66*d)*phase)*(.6+.5*power);
      const y=-r*(.05+phase*(.21+.45*hash(seed+i*3.6)));
      const size=r*(.058+.10*d)*(.65+1.6*phase)*(1-.28*phase);
      puff(ctx,x,y,size,.4+hash(seed+i)*4,Math.sin(Math.PI*phase)**.45*.65,'#d7c9b8',seed+i);
    }
  }
  function strike(ctx,t,r,power,seed,dark){
    const fade=Math.sin(Math.PI*clamp(t/.9))**.65;if(fade<.01)return;
    const count=dark?7:10;
    for(let i=0;i<count;i++){
      const rand=hash(seed+i*2.7),angle=-Math.PI*(.04+.92*(i+.42*rand)/count);
      const v=1-Math.pow(1-t,2),dist=r*(.18+v*(.62+.75*rand))*(.72+.46*power);
      const length=r*(.07+.24*hash(seed+2+i))*fade,x=Math.cos(angle),y=Math.sin(angle);
      nib(ctx,x*dist,y*dist,x*length,y*length,fade*r*(.012+.021*rand),dark&&i%3?'#4a263f':i%2?'#ec8b8b':'#ad596e');
    }
  }

  // Each lick leans and curls independently. Several offset washes make the broad anime flare,
  // with white pockets between the flames instead of a solid toothed silhouette.
  function lick(ctx,baseX,baseWidth,tipX,tipY,bend,phase,layer,notch){
    const root=baseX,top=tipX,dx=top-root,h=-tipY,w=baseWidth;
    const bow=w*(bend+.13*Math.sin(phase)),jag=.5+.5*Math.sin(phase*.43+notch*4);
    function contour(){
      ctx.moveTo(root-w,0);
      ctx.bezierCurveTo(root-w*.96,-h*.12,root+dx*.12-w*.63+bow,-h*.27,root+dx*.42-w*.58+bow,-h*(.44+.15*jag));
      ctx.quadraticCurveTo(root+dx*.39-w*.45+bow,-h*.43,root+dx*.40-w*.25+bow,-h*(.37+.07*jag));
      ctx.bezierCurveTo(root+dx*.37-w*.64+bow,-h*.63,top-w*.07,-h*.82,top,-h);
      ctx.bezierCurveTo(top+w*.19,-h*.78,root+dx*.73+w*.55+bow,-h*.67,root+dx*.53+w*.48+bow,-h*.51);
      ctx.quadraticCurveTo(root+dx*.32+w*.18+bow,-h*.35,root+dx*.57+w*(.44+.38*jag)+bow,-h*(.24+.08*jag));
      ctx.bezierCurveTo(root+dx*.32+w*.52,-h*.30,root+w*.92,-h*.17,root+w,0);
      ctx.closePath();
    }
    const colors=[['#f2878a','#e76980'],['#ffae87','#ef8e82'],['#fae1a4','#ffcc94']];
    const wash=ctx.createLinearGradient(root,0,top,-h);wash.addColorStop(0,colors[layer][0]);wash.addColorStop(1,colors[layer][1]);
    ctx.save();ctx.beginPath();contour();ctx.clip();ctx.beginPath();contour();
    if(!layer&&notch>.53){
      const cx=root+dx*.59+bow*.70,cy=-h*.57;
      ctx.moveTo(cx+w*.15,cy+h*.13);
      ctx.bezierCurveTo(cx-w*.08,cy+h*.04,cx-w*.25,cy-h*.075,cx-w*.08,cy-h*.12);
      ctx.bezierCurveTo(cx+w*.14,cy-h*.12,cx+w*.23,cy+h*.025,cx+w*.15,cy+h*.13);ctx.closePath();
    }
    ctx.fillStyle=wash;ctx.fill('evenodd');ctx.restore();
  }
  function flare(ctx,t,r,power,seed){
    const growth=ease(0,.225,t),cool=1-ease(.51,.87,t);
    const width=r*(2.65+1.3*power)*(.56+.44*growth);
    const height=r*(2.05+1.35*power)*growth*cool;
    if(t<.85){
      const spreadX=width*.96,slitY=Math.max(1,r*(.09+.055*growth));
      ctx.beginPath();ctx.moveTo(-spreadX,0);ctx.bezierCurveTo(-spreadX*.57,-slitY,spreadX*.66,-slitY*.95,spreadX,0);
      ctx.bezierCurveTo(spreadX*.46,slitY*.86,-spreadX*.61,slitY,-spreadX,0);ctx.fillStyle=ink;ctx.fill();
    }
    if(height>r*.05){
      const phase=t*16+seed*.7;
      ctx.save();ctx.beginPath();ctx.rect(-width*1.45,-height*1.55,width*2.9,height*1.55+1);ctx.clip();
      // Separate roots and tips give the fan its outward double sweep and crooked central tongues.
      const beds=[[-.54,.23,-.38,.71],[-.32,.25,-.39,1.03],[-.14,.25,-.12,.60],
        [.05,.27,.005,.77],[.29,.26,.31,.98],[.52,.22,.46,.70]];
      for(let layer=0;layer<3;layer++){
        const hs=[1,.66,.43][layer],wd=[1,.90,.79][layer];
        for(let i=0;i<beds.length;i++){
          const [x,w,tilt,ht]=beds[i],a=phase*(.85+i*.055)+i*2.43+layer*.31;
          const strength=ht*(.90+.11*Math.sin(a+1)+.065*Math.cos(a*1.7+seed));
          const lean=(tilt+.084*Math.sin(a)+.026*Math.sin(phase*2.01+i))*(.76+.24*growth);
          const base=width*x*wd,tip=base+width*lean*wd;
          lick(ctx,base,width*(w+.018*hash(i+seed)),tip,-height*strength*hs,(Math.sin(a+.5)*.47),a,layer,hash(i+seed*.713));
        }
      }
      ctx.restore();
      for(let i=0;i<11;i++){
        const section=(t*1.87+hash(i+seed))%1,side=(i%2?1:-1),rad=hash(seed+i*7);
        const x=width*side*(rad*.81+section*.22),y=-height*(.43+.58*rad)-section*r*.65;
        const a=Math.sin(section*Math.PI)*growth*cool;
        if(a>.06)nib(ctx,x,y,-side*r*.13*a,-r*(.06+.17*rad)*a,r*(.024+.043*rad)*a,i%4?'#e98490':'#50203f');
      }
    }
    if(t>.48){
      const q=clamp((t-.48)/.52);
      for(let i=0;i<9;i++){
        const side=i%2?1:-1,seed2=hash(seed+i*1.7),p=clamp((q-seed2*.20)/(.80+seed2*.20));
        const x=side*width*(.34+.34*seed2+p*.12)+Math.sin(p*3+seed+i)*r*.12;
        const y=-r*(.04+p*(.82+1.15*seed2));const sz=r*(.18+.28*seed2)*(.6+1.7*p);
        puff(ctx,x,y,sz,side*(p*1.1+seed2)+i*.32,ease(0,.18,p)*(1-ease(.55,1,p))*.77,'#ad9ba7',seed+i);
      }
    }
  }
  function mark(ctx,m,time,r,edition='fire'){
    const life=Math.max(.001,m.life??1),t=clamp(m.age/life),power=clamp(m.power??.5);
    if(t>=1)return;
    const n=vector(m.nx||0,m.ny||0,0,-1),seed=numeric(m.seed);
    ctx.save();ctx.translate(m.x,m.y);ctx.transform(-n.y,n.x,-n.x,-n.y,0,0);
    if(edition!=='fire'&&m.kind!=='puff')InkEditions.mark(ctx,edition,m.kind,t,r,power,seed,n);
    else switch(m.kind){
      case 'eruption': flare(ctx,t,r,power,seed);break;
      case 'puff': dust(ctx,t,r,power,seed);break;
      case 'spark':
        strike(ctx,t,r,power,seed,true);
        if(t<.46&&power>.5)fork(ctx,0,0,(hash(seed)-.5)*r*1.11,-r*.68,r*.084,.8);
        break;
      case 'impact':strike(ctx,t,r,power,seed,false);dust(ctx,clamp((t-.12)/.88),r*.7,power,seed+8);break;
    }
    ctx.restore();
  }
  globalThis.InkFX={paper,gate,gateLip,orb,mark,puff};
})();

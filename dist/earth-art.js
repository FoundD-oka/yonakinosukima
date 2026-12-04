// Alpha sprites are painted once. The moving sand, petals and ice have
// separate trajectories and use their own materials at each gate.
function createEarthArt(brush) {
  const {hash,glow}=brush, tau=2*Math.PI;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const fract=n=>n-Math.floor(n);
  const smooth=n=>n*n*(3-2*n);
  const dustSprites=[], petalSprites=[], iceSprites=[], worlds=[];
  function tile(cache,key,w,h,paint){
    if(!cache[key]){
      const c=document.createElement('canvas');c.width=w;c.height=h;
      paint(c.getContext('2d'),w,h,key);
      cache[key]=c;
    }
    return cache[key];
  }
  function time(v){return v.reduced?1.7:v.t;}
  function noise(x,y,seed){
    const ix=Math.floor(x),iy=Math.floor(y),fx=smooth(fract(x)),fy=smooth(fract(y));
    const p=ix+iy*137+seed,l=hash(p),r=hash(p+1),a=hash(p+137),b=hash(p+138);
    return (l+(r-l)*fx)*(1-fy)+(a+(b-a)*fx)*fy;
  }
  function cloud(k){
    return tile(dustSprites,k,128,74,(c,w,h)=>{
      const image=c.createImageData(w,h);
      if(!image?.data)return;
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const x=(i+.5)/w,y=(j+.5)/h,dx=2*x-1,dy=2*y-1,seed=k*151+747;
        const broad=noise(x*3,y*4,seed);
        const folded=noise(7*x+2.2*broad,y*6-2*broad,seed+457);
        const fine=noise(x*19+folded,y*17+folded,seed+739);
        const d=.55*broad+.28*folded+.17*fine;
        const envelope=clamp(1-dx*dx-dy*dy);
        const light=clamp(.45+(1-y)*.22+(folded-.5)*.75);
        const p=(j*w+i)*4;
        image.data[p]=156+light*95;image.data[p+1]=99+light*88;
        image.data[p+2]=47+light*87;
        image.data[p+3]=clamp((d-.24)*2)*envelope*envelope*172;
      }
      c.putImageData(image,0,0);
    });
  }
  function petal(k){
    return tile(petalSprites,k,92,108,(c,w,h)=>{
      c.translate(w/2,h/2);
      // Sakura lamina, shallow notch at the crown and narrow insertion at the base.
      const lean=(k%3-1)*3;
      c.beginPath();c.moveTo(0,46);c.bezierCurveTo(-6,37,-30,22,-31,-9);
      c.bezierCurveTo(-34,-28,-23,-44,-10+lean,-44);
      c.bezierCurveTo(-5,-43,-2,-38,1+lean,-33);
      c.bezierCurveTo(7+lean,-43,13,-47,20,-42);
      c.bezierCurveTo(38,-35,39,-9,30,8);c.bezierCurveTo(23,24,6,37,0,46);c.closePath();
      c.save();c.clip();
      const transmitted=c.createLinearGradient(-30,-18,33,14);
      transmitted.addColorStop(0,k%2?'#ffd1d6':'#fff1ec');transmitted.addColorStop(.24,'#ffe7e4');
      transmitted.addColorStop(.45,'#f6b6c2');transmitted.addColorStop(.63,k%2?'#cb859d':'#de94ad');
      transmitted.addColorStop(.85,'#f8c9d4');transmitted.addColorStop(1,'#fff0e8');
      c.fillStyle=transmitted;c.fillRect(-46,-54,w,h);
      const base=c.createRadialGradient(0,47,1,-3,42,63);
      base.addColorStop(0,'rgba(152,48,91,.85)');base.addColorStop(.45,'rgba(201,90,124,.39)');
      base.addColorStop(1,'rgba(250,179,207,0)');
      c.fillStyle=base;c.fillRect(-46,-54,w,h);
      c.lineCap='round';
      for(let j=-5;j<=5;j++){
        const dx=j*6+lean,tip=-44+Math.abs(j)*2.5;
        c.strokeStyle='rgba(166,78,111,.19)';c.lineWidth=.76;
        c.beginPath();c.moveTo(0,43);c.bezierCurveTo(dx*.28,15,dx*.96,-3,dx,tip);c.stroke();
        if(j%2===0){c.strokeStyle='rgba(255,237,236,.38)';c.lineWidth=.66;c.beginPath();c.moveTo(.7,42);c.quadraticCurveTo(dx+1,0,dx+.8,tip);c.stroke();}
      }
      c.restore();
    });
  }
  function ice(k){
    return tile(iceSprites,k,142,200,(c,w,h)=>{
      c.lineCap='round';c.lineJoin='round';
      const seed=k*71+248,rootX=72,rootY=194,len=178;
      function shard(x,y,vx,vy,thick,shade){
        const d=Math.hypot(vx,vy)||1,nx=-vy/d*thick,ny=vx/d*thick;
        c.fillStyle=shade?'#a8d9e8':'#74afbd';
        c.beginPath();c.moveTo(x-nx,y-ny);c.lineTo(x+nx,y+ny);c.lineTo(x+vx,y+vy);c.closePath();c.fill();
        c.beginPath();c.moveTo(x,y);c.lineTo(x-nx,y-ny);c.lineTo(x+vx,y+vy);c.closePath();
        c.fillStyle=shade?'#ebfff9':'#caeff1';c.fill();
      }
      shard(rootX,rootY,(k-1)*2,-len,3.0,1);
      // Side branches share a crystalline axis and themselves grow finer twigs.
      for(let j=0;j<17;j++)for(const side of [-1,1]){
        const p=.025+j*.055,dx=rootX+(k-1)*2*p,dy=rootY-p*len;
        const n=hash(seed+j*17+side*2);
        const arm=len*(.07+.27*Math.sin((p*.89+.13)*Math.PI))*(.68+.37*n)*(1-p*.52);
        const vx=side*arm*.83,vy=-arm*(.48+.13*n);
        shard(dx,dy,vx,vy,1.2+1.25*(1-p),1);
        for(let d=1;d<=5;d++){
          const t=d/6,branch=arm*(1-t)*(.26+.15*hash(seed+d*7+j));
          const x=dx+vx*t,y=dy+vy*t;
          shard(x,y,side*branch*.08,-branch,.63+.47*(1-t),d%3);
          if(d<4)shard(x,y,side*branch*.68,branch*.12,.52,0);
        }
      }
    });
  }
  function baseGradient(c,w,h,top,middle,foot){
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,top);g.addColorStop(.54,middle);g.addColorStop(1,foot);
    c.fillStyle=g;c.fillRect(0,0,w,h);
  }
  function dunes(){
    return tile(worlds,0,384,150,(c,w,h)=>{
      const image=c.createImageData(w,h);if(!image?.data)return;
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const x=i/w,y=j/h;
        const far=.29+.037*Math.sin(x*9.4+1.4)+.021*Math.cos(x*15);
        const ridge=.50-.16*Math.cos(x*4.9-.62)+.025*Math.sin(x*13.8);
        const foreground=.86-.17*Math.sin(x*3.5+.3)+.07*Math.cos(x*7.3+.5);
        let rr,gg,bb;
        if(y<far){const haze=y/.38;rr=99+101*haze;gg=115+54*haze;bb=119+13*haze;}
        else{
          const grain=(hash(i+j*521)-.5)*11;
          const sun=.5+.5*Math.sin(4.9*x+.33);
          const lee=y<ridge?.55+.13*Math.sin(x*6):y<foreground?.54+.45*sun:.81+.18*Math.sin(x*8+.6);
          const near=clamp((y-.45)/.55);
          const wave=Math.sin((y+.095*Math.sin(x*5.6+y*3)+.025*Math.sin(8*x-4*y))*80/(.35+y));
          const ripples=near*(13*wave-11*Math.max(0,wave)**8);
          const crest=9*Math.exp(-Math.abs(ridge-y)*90);
          const tex=grain*(.3+.7*near)+ripples+crest;
          rr=104+131*lee+tex;gg=61+120*lee+tex*.86;bb=39+80*lee+tex*.67;
        }
        const q=(i+j*w)*4;image.data[q]=rr;image.data[q+1]=gg;image.data[q+2]=bb;image.data[q+3]=255;
      }
      c.putImageData(image,0,0);
    });
  }
  function orchard(){
    return tile(worlds,1,320,142,(c,w,h)=>{
      baseGradient(c,w,h,'#495452','#a99a92','#896d75');
      for(let i=0;i<56;i++){
        const x=w*hash(i*31+2),y=h*hash(i*73+16),r=2+15*hash(i*91+1);
        glow(c,x,y,r,r*(.75+.25*hash(i)),i%5?'#e9b8c2':'#f6e3c8',.23+.21*hash(i+8));
      }
      // Slender blossom-bearing spurs in the distance; airborne petals pass in front.
      for(let j=0;j<2;j++){
        const sy=j?-.15:.95,ey=j?.22:.13;
        const branch=x=>h*(sy+(ey-sy)*x+.075*Math.sin(x*5+j));
        for(let i=0;i<25;i++){
          const x=i/25,y=branch(x),next=(i+1)/25;
          c.strokeStyle=j?'#5b4c50':'#533e43';c.lineCap='round';c.lineWidth=(2.5-1.8*x)*(j?.72:1);
          c.beginPath();c.moveTo(x*w,y);c.lineTo(next*w,branch(next));c.stroke();
          if(i<3||i%2)continue;
          const endX=(x+.023+.06*hash(i+3))*w,endY=y-h*(.08+.19*hash(i+2));
          c.lineWidth=.9;c.beginPath();c.moveTo(x*w,y);c.quadraticCurveTo(endX-7,endY+12,endX,endY);c.stroke();
          for(let n=0;n<6;n++){
            const px=endX+9*(hash(n*13+i)-.5),py=endY+7*(hash(n*16+i)-.5);
            c.fillStyle=['#deb5bf','#f7d7d5','#bd859e'][n%3];
            c.beginPath();c.ellipse(px,py,2.8,1.8,n,0,tau);c.fill();
          }
        }
      }
    });
  }
  function worldPlate(c,plate,w,h){
    const a=plate.width/plate.height, ratio=w/h;
    const sw=ratio<a?plate.height*ratio:plate.width,sh=ratio<a?plate.height:plate.width/ratio;
    c.drawImage(plate,(plate.width-sw)*.5,(plate.height-sh)*.46,sw,sh,0,0,w,h);
  }
  // Sand motion combines suspended fine dust with parabolic saltation near its floor.
  function sand(c,v){
    const {w,h,phase,seed}=v,t=time(v),inside=phase==='inside';
    const cast=phase==='cast',coat=phase==='coat',vent=phase==='vent';
    c.save();
    if(inside){
      worldPlate(c,dunes(),w,h);
    }
    const clouds=inside?10:cast?28:20;
    for(let i=0;i<clouds;i++){
      const f=fract(i*.6180339+t*(.17+.08*hash(i+3))),offset=hash(i*13+1)-.5;
      let x,y,sx,sy,alpha;
      if(cast){x=w*f;y=h*(.54-offset*(.10+.43*f)+.08*f*Math.sin(t*2+f*10));
        sx=w*(.09+.18*f);sy=h*(.21+.60*f);alpha=(.69+.30*f)*Math.sin(Math.PI*f)**.48;}
      else if(inside){x=(1.22*f-.11)*w;y=h*(.46+.16*offset+.15*hash(i+55));sx=w*.44;sy=h*.34;alpha=.46;}
      else if(coat){const a=f*tau;
        x=w*(.5+(.28+.105*offset)*Math.cos(a));y=h*(.59+.18*Math.sin(a)-.24*(.5+.5*Math.cos(a*2+t)));
        sx=w*.44;sy=h*.32;alpha=.72;}
      else{x=w*(.5+offset*(.12+.78*f)+f*.08*Math.sin(f*8+t));y=h*(.86-.63*f);
        sx=w*(.20+.34*f);sy=h*(.29+.24*f);alpha=.95*Math.sin(Math.PI*f);}
      c.globalAlpha=alpha;
      c.drawImage(cloud(i%4),x-sx/2,y-sy/2,sx,sy);
    }
    const count=cast?143:inside?83:88;
    for(let i=0;i<count;i++){
      const k=hash(i*17+seed+8),z=hash(i*13+32),f=fract(k+t*(.27+.21*z));
      const hop=fract(f*(3+i%4)+i*.418),arc=4*hop*(1-hop);let x,y;
      if(cast){x=w*f;y=h*(.51+(z-.44)*Math.pow(f,.7)*.67-(arc-.5)*(.033+.12*f));}
      else if(inside){x=w*f;y=h*(.53+.42*z-arc*.19+.045*Math.sin(f*8+seed));}
      else if(coat){const a=f*tau;
        x=w*(.5+(.31+.11*z)*Math.cos(a));y=h*(.71+.095*Math.sin(a)-(arc*.15)-.22*z);}
      else{x=w*(.5+(z-.5)*f*.88+.07*f*Math.sin(f*4+i));y=h*(.86-.65*f-arc*.09);}
      c.globalAlpha=(.27+.67*z)*(cast||vent?Math.sin(Math.PI*f)**.5:1);
      c.strokeStyle=z>.72?'#ffe1a1':z>.31?'#d5a76f':'#8b633c';
      c.lineWidth=.48+.78*z;c.beginPath();c.moveTo(x,y);
      c.lineTo(x+(cast||inside?1.1+2.5*z:.48),y+(hop-.5)*1.4);c.stroke();
    }
    c.restore();
  }

  // The opening looks through a misty orchard. The projected petal width turns
  // almost edge-on, with a smaller roll and lift that depend on its depth.
  function petals(c,v){
    const {w,h,phase,seed}=v,t=time(v),inside=phase==='inside',cast=phase==='cast',coat=phase==='coat';
    c.save();
    if(inside){
      worldPlate(c,orchard(),w,h);
      for(let i=0;i<10;i++){
        const a=hash(i*7+12),x=hash(i*19+3)*w,y=hash(i*49+3)*h;
        glow(c,x,y,(.04+.09*a)*w,(.09+.14*a)*h,'#ffcfcd',.28);
      }
    }
    const n=inside?30:cast?33:coat?22:25,scale=Math.min(w,h);
    for(let i=0;i<n;i++){
      const z=(i+.5)/n,k=hash(i*139+67+seed),offset=hash(i*29+32+seed);
      const f=fract(k+t*(.21+.13*offset)),twist=t*(2.1+offset)+k*19;
      let x,y,sz,turn,alpha;
      if(cast){
        const a=f*9.3+t*1.84+offset*tau;
        x=w*f;y=h*(.52+Math.sin(a)*(.045+.28*f)+.085*(z-.5));
        sz=(4.0+12.0*z)*Math.min(1.65,h/64)*(.51+.88*Math.sqrt(f));
        turn=Math.sin(a+.7)*.72+twist*.35;alpha=clamp(f*17)*clamp((1-f)*18);
      }else if(inside){
        x=w*(fract(offset+t*.13+Math.sin(f*tau)*.065));y=h*(f*1.16-.08);
        sz=Math.max(1.7,Math.min(13,scale*.17))*(.44+z*.85);
        turn=twist*.7;alpha=.38+.61*z;
      }else if(coat){
        const a=f*tau;
        x=w*(.5+(.27+.13*z)*Math.cos(a));y=h*(.49+.26*Math.sin(a)-.16*Math.cos(a*2+offset)+.12*(k-.5));
        sz=scale*(.04+.069*z);turn=a+twist*.27;alpha=.50+.5*z;
      }else{
        x=w*(.5+(offset-.5)*(.15+.74*f)+.095*Math.sin(f*8+offset*9)*f);
        y=h*(.87-.69*f+.08*f*Math.sin(twist));sz=scale*(.042+.068*z);
        turn=twist*.71;alpha=clamp(f*10)*clamp((1-f)*8);
      }
      const flip=Math.cos(twist*1.72+f*4);
      const px=sz*(.10+.90*Math.abs(flip)),py=sz*(.88+.28*Math.abs(Math.sin(twist)));
      c.save();c.translate(x,y);c.rotate(turn);c.scale(flip<0?-1:1,1);
      c.globalAlpha=alpha*(.77+.23*Math.abs(flip));
      c.drawImage(petal(i%5),-px/2,-py/2,px,py);c.restore();
    }
    c.restore();
  }
  function fern(c,k,x,y,angle,width,length,growth,opacity){
    if(growth<.01)return;
    const im=ice(k%3),visible=im.height*clamp(growth);
    c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=opacity;
    c.drawImage(im,0,im.height-visible,im.width,visible,-width/2,-length*growth,width,length*growth);
    c.restore();
  }
  // Faceted platelets between the dendrites reflect the sky and the dark rock on
  // opposite bevels. A fixed growth site distinguishes hoarfrost from falling snow.
  function platelet(c,x,y,r,rotation,shine){
    if(r<.8)return;
    c.save();c.translate(x,y);c.rotate(rotation);c.scale(1,.55);
    const face=c.createLinearGradient(-r,-r,r,r);
    face.addColorStop(0,'rgba(226,255,251,.65)');face.addColorStop(.43,'rgba(161,212,216,.20)');
    face.addColorStop(.5,'rgba(99,146,166,.22)');face.addColorStop(1,'rgba(183,231,239,.34)');
    c.fillStyle=face;c.beginPath();
    for(let i=0;i<=6;i++){
      const px=Math.cos(i*Math.PI/3)*r,py=Math.sin(i*Math.PI/3)*r;
      if(i===0)c.moveTo(px,py);else c.lineTo(px,py);
    }
    c.closePath();c.fill();
    c.lineWidth=.8;c.strokeStyle='#b9d9dd';c.stroke();
    c.strokeStyle=shine>.59?'#f8ffff':'#cbe7e9';c.lineWidth=1.1;c.beginPath();
    c.moveTo(-r,0);c.lineTo(-r*.5,-r*.866);c.lineTo(r*.5,-r*.866);c.stroke();c.restore();
  }
  function frost(c,v){
    const {w,h,phase,seed}=v,t=time(v),inside=phase==='inside',cast=phase==='cast',coat=phase==='coat';
    c.save();
    if(inside){
      baseGradient(c,w,h,'#162d36','#315868','#82aeaf');
      glow(c,.38*w,.71*h,.55*w,.58*h,'#91cfc7',.28);
      const n=Math.min(21,Math.max(9,Math.ceil(w/(h*.43+1))));
      for(let i=0;i<n;i++){
        const x=(i+.25+.45*hash(i+6))*w/n;
        const k=hash(i*13+seed),length=h*(.43+.65*k);
        const a=(k-.5)*1.1;
        const growth=.69+.31*smooth(.5+.5*Math.sin(t*.83+i*.79));
        fern(c,i,x,h*1.04,a,Math.min(length*.79,w*.67),length,growth,.56+.4*k);
      }
    }else if(cast){
      // A clear frozen spine carries progressively forked veins along the cast.
      const mid=f=>h*(.52+.05*Math.sin(f*7+seed));
      const pts=28;
      for(let layer=0;layer<2;layer++){
        c.beginPath();
        for(let j=0;j<=pts;j++){const f=j/pts,x=f*w,y=mid(f)+layer*.7;
          if(j===0)c.moveTo(x,y);else c.lineTo(x,y);}
        c.strokeStyle=layer?'#d6f3ec':'#508799';c.lineWidth=layer?.85:2.1;c.stroke();
      }
      const branches=Math.min(28,Math.max(9,Math.floor(w/(18+.06*h))));
      for(let i=0;i<branches;i++){
        const f=.04+.89*(i+.55*hash(i+4))/branches,k=hash(i*11+7+seed),sign=i%2?1:-1;
        const length=Math.min(h*.60,w*.21)*(.48+.6*k)*(.32+.84*Math.sin(f*2.45));
        const tilt=Math.PI/2+sign*(.52+.52*k);
        fern(c,i,w*f,mid(f),tilt,length*.67,length,.66+.34*smooth(.5+.5*Math.sin(t+i)),.93);
      }
    }else{
      const n=coat?14:13;
      for(let i=0;i<n;i++){
        const p=i/(n-1),k=hash(i*87+seed),angle=(p-.5)*(coat?2.95:2.03)+(k-.5)*.23;
        const x=w*(.50+(p-.5)*(coat?.63:.29)),y=h*(coat?.72+.10*Math.abs(p-.5):.87);
        const length=h*(.30+.30*k+.12*Math.sin(p*Math.PI));
        const growth=.62+.38*smooth(.5+.5*Math.sin(t*1.08+i*.91));
        fern(c,i,x,y,angle,Math.min(w*.34,length*.76),length,growth,.70+.30*k);
      }
    }
    const scales=cast?18:inside?16:11;
    for(let i=0;i<scales;i++){
      const f=hash(seed+i*109+16),k=hash(i*31+18),phaseOffset=hash(i*5+7);
      const growth=.7+.3*smooth(.5+.5*Math.sin(.95*t+phaseOffset*tau));
      let x,y,r,angle;
      if(cast){x=w*(.08+.88*f);y=h*(.53+.12*(k-.5));r=Math.min(w*.04,h*.11)*(k*.69+.36)*growth;angle=(k-.5)*.88;}
      else if(inside){x=w*f;y=h*(.72+.20*k);r=Math.min(w*.13,h*.17)*(k*.64+.51)*growth;angle=(f-.5)*1.5;}
      else{x=w*(.5+(f-.5)*(coat?.76:.57));y=h*(coat?.65+.1*k:.80+.065*k);r=Math.min(w,h)*(.025+.065*k)*growth;angle=(f-.5)*1.8;}
      platelet(c,x,y,r,angle,k);
    }
    c.restore();
  }
  return {sand,petals,frost};
}

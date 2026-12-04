// Light from beetles, auroral sheets and meteor trains has different spatial and
// temporal structure. The coat/cast/portal views use the same field for each.
function createNightArt(brush) {
  const { hash, glow } = brush;
  const tau = Math.PI * 2;
  const unit = x => Math.max(0, Math.min(1, x));
  const fract = x => x - Math.floor(x);
  function ramp(a,b,x){const q=unit((x-a)/(b-a));return q*q*(3-2*q);}
  const curtain = new Image();
  curtain.src = 'media/auroral-curtain.webp';

  function sky(ctx,w,h,top,horizon,foot) {
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,top);g.addColorStop(.7,horizon);g.addColorStop(1,foot);
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }
  function stars(ctx,v,alpha) {
    const count=Math.min(56,12+Math.ceil(v.w*v.h/390));
    ctx.save();ctx.globalAlpha*=alpha;
    for(let j=0;j<count;j++){
      const x=hash(j*19.3+v.seed)*v.w,y=hash(3+j*7.1+v.seed)*v.h;
      const z=hash(13+j*2.7),r=.27+z*z*.68;
      ctx.fillStyle=j%5===0?'#e8cfaa':'#c4e6f2';
      ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
    }
    ctx.restore();
  }

  const glows=new Map();
  function haloStamp(color){
    let image=glows.get(color);
    if(image)return image;
    image=document.createElement('canvas');image.width=image.height=64;
    const ctx=image.getContext('2d');
    const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,color+'fb');gradient.addColorStop(.08,color+'bd');
    gradient.addColorStop(.25,color+'60');gradient.addColorStop(.52,color+'1b');
    gradient.addColorStop(1,color+'00');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    glows.set(color,image);
    return image;
  }
  function beetle(ctx,x,y,r,z,signal,seed,t){
    const size=r*(.59+.82*z);
    const halo=size*(4.2+1.35*signal);
    const color=z<.30?'#98e59c':z<.72?'#bbf87a':'#ffe17d';
    ctx.save();
    if(z>.66&&size>.85){
      // The lamp is the abdomen; the dark thorax and translucent wings fly ahead of it.
      const direction=Math.sin(seed+t*.5)*.74;
      ctx.save();ctx.translate(x,y);ctx.rotate(direction);
      ctx.fillStyle='rgba(41,42,20,.9)';ctx.beginPath();
      ctx.ellipse(size*.77,-size*.22,size*1.48,size*.64,-.25,0,tau);ctx.fill();
      ctx.fillStyle='rgba(193,211,157,.47)';ctx.beginPath();
      ctx.ellipse(size*.68,-size*1.08,size*1.30,Math.max(.15,size*.28),-.86,0,tau);ctx.fill();
      ctx.restore();
    }
    if(signal>.015){
      ctx.globalCompositeOperation='screen';ctx.globalAlpha*=signal;
      ctx.drawImage(haloStamp(color),x-halo,y-halo,halo*2,halo*2);
      ctx.fillStyle=z<.35?'#d7ffc7':'#ffffc4';
      ctx.beginPath();ctx.ellipse(x,y,size*(.37+.42*signal),size*(.30+.31*signal),0,0,tau);ctx.fill();
    }
    ctx.restore();
  }
  function fireflies(ctx,v){
    const {w,h,phase,seed}=v,t=v.reduced?.5:v.t;
    const mid=Math.min(w,h);
    ctx.save();
    if(phase==='inside'){
      sky(ctx,w,h,'#07171e','#192c27','#121b13');
      const pic=typeof window!=='undefined'&&window.sukimaGlade;
      if(pic?.complete&&pic.naturalWidth){
        ctx.save();ctx.globalAlpha*=.15;
        ctx.drawImage(pic,0,0,pic.naturalWidth*.54,pic.naturalHeight*.65,0,0,w,h);ctx.restore();
      }
      // A near bank gives the lights visible parallax and a second plane to answer from.
      ctx.fillStyle='#101b17';
      for(let j=0;j<Math.min(46,10+w/6);j++){
        const x=hash(j*7.9+17)*w,len=h*(.07+.25*hash(j*4.7));
        ctx.beginPath();ctx.moveTo(x-1,h);ctx.quadraticCurveTo(x-2,h-len*.68,x+len*.18,h-len);
        ctx.quadraticCurveTo(x+1,h-len*.38,x+1,h);ctx.fill();
      }
    }
    const total=phase==='cast'?40:phase==='inside'?38:phase==='coat'?28:24;
    for(let j=0;j<total;j++){
      const k=j+17*seed+3,z=hash(k*9.3),start=hash(k*2.71+1);
      const local=t*(.58+.32*hash(j+28))+start*18;
      const q=fract(start+t*(.095+.095*z));
      const bob=Math.sin(local*1.37+k)*.55+.45*Math.cos(local*.93+k);
      let x,y,fade=1;
      if(phase==='cast'){
        x=w*q;
        const s=q**.67;
        y=h*(.5+(hash(k+4)-.5)*.66*s+(.086*Math.sin(q*tau*1.3-t*2)+.14*bob)*s);
        fade=ramp(0,.055,q)*(1-ramp(.94,1,q));
      }else if(phase==='coat'){
        const a=tau*fract(start+t*(.05+.03*z));
        x=w*(.5+(.23+.21*z)*Math.cos(a));
        y=h*(.45+(.22+.14*hash(k+11))*Math.sin(a)+.11*bob);
      }else if(phase==='vent'){
        const s=fract(q+t*.09);
        x=w*(.5+(hash(k+1)-.5)*.85*s**.66+.09*s*bob);
        y=h*(.86-.74*s+.07*bob*s);
        fade=ramp(0,.1,s)*(1-ramp(.85,1,s));
      }else{
        x=w*(.06+.88*start)+Math.sin(local+k)*Math.min(7,.07*w);
        y=h*(.12+.68*hash(k*2+.6)) + bob*Math.min(h*.14,9);
      }
      const pulse=fract(local*.51+hash(k+9));
      // One long rise, a pause and a reply. Nearby insects never share a clock.
      const single=Math.exp(-(((pulse-.29)/.16)**2));
      const reply=j%4===0?.65*Math.exp(-(((pulse-.63)/.09)**2)):0;
      const signal=fade*(v.reduced?.63:.10+.88*Math.min(1,single+reply));
      const r=Math.max(.69,Math.min(3.1,mid*(phase==='inside'?.025:.022)));
      beetle(ctx,x,y,r,z,signal,k,t);
    }
    ctx.restore();
  }

  function curtainFrame(ctx,v,x,y,width,height){
    const t=v.reduced?.48:v.t;
    const frame=Math.floor(fract(t/2.6+v.seed*.071)*36);
    if(curtain.complete&&curtain.naturalWidth){
      ctx.drawImage(curtain,frame%6*336,Math.floor(frame/6)*152,336,152,x,y,width,height);
      return;
    }
    // A streamed page can play while the emission atlas is still decoding.
    for(let i=0;i<33;i++){
      const f=(i+.5)/33,fade=Math.sin(Math.PI*f),xx=x+width*f;
      const yy=y+height*(.61+.13*Math.sin(f*8+t*.4));
      const g=ctx.createLinearGradient(xx,yy,xx,yy-height*.46);
      g.addColorStop(0,'rgba(125,255,182,'+(.62*fade)+')');g.addColorStop(1,'rgba(118,100,231,0)');
      ctx.strokeStyle=g;ctx.lineWidth=Math.max(.75,width/29);ctx.beginPath();ctx.moveTo(xx,yy);
      ctx.lineTo(xx+height*.045,yy-height*.46);ctx.stroke();
    }
  }
  function aurora(ctx,v){
    const {w,h,phase}=v;
    ctx.save();
    if(phase==='inside'){
      sky(ctx,w,h,'#100e29','#122938','#2b3e41');stars(ctx,v,.79);
      // A lower, distant folded arc shines through the gap beneath the near curtain.
      ctx.save();ctx.globalAlpha*=.44;curtainFrame(ctx,{...v,seed:v.seed+6},-w*.13,h*.36,w*1.28,h*.67);ctx.restore();
      curtainFrame(ctx,v,-w*.11,-h*.08,w*1.23,h*1.24);
    }else if(phase==='cast'){
      const t=v.reduced?.48:v.t;
      if(curtain.complete&&curtain.naturalWidth){
        // The same rippling sheet opens from a pinhole at the lips, fans out over
        // the span, then folds into the slit. Sample continuous UVs along its length.
        const f=Math.floor(fract(t/2.6+v.seed*.071)*36),sx=f%6*336,sy=Math.floor(f/6)*152;
        const strips=36;
        for(let i=0;i<strips;i++){
          const a=i/strips,b=(i+1)/strips,p=(a+b)*.5;
          const open=.12+.91*Math.pow(Math.sin(Math.PI*p),.69);
          const high=h*open*1.50,y=h*(.50+.045*Math.sin(p*tau*1.5-t)*open)-high*.54;
          ctx.drawImage(curtain,sx+336*a,sy,336*(b-a),152,w*a,y,w*(b-a)+.45,high);
        }
      }else curtainFrame(ctx,v,0,-h*.08,w,h*1.28);
    }else if(phase==='coat'){
      // The drape arches behind and down the flanks, leaving the face in silhouette.
      ctx.save();ctx.translate(w*.5,h*.33);ctx.rotate(-.19);
      curtainFrame(ctx,v,-w*.54,-h*.33,w*1.08,h*1.09);ctx.restore();
    }else{
      curtainFrame(ctx,v,-w*.05,-h*.19,w*1.10,h*1.46);
    }
    ctx.restore();
  }

  const trains=new Map();
  function trainTexture(warm,cooled){
    const key=(warm?1:0)+(cooled?2:0);
    if(trains.has(key))return trains.get(key);
    const canvas=document.createElement('canvas');canvas.width=176;canvas.height=36;
    const c=canvas.getContext('2d'),pixels=c.createImageData(176,36);
    for(let x=0;x<176;x++){
      const u=x/175,tail=ramp(0,.72,u),end=1-ramp(.957,1,u);
      const waist=.065+(1-u)*(cooled?.35:.18);
      const centre=(1-u)*(.14*Math.sin(u*13+key)+.08*Math.cos(u*24));
      for(let y=0;y<36;y++){
        const v=2*(y+.5)/36-1-centre;
        const noise=.88+.08*Math.sin(x*.57+y*.21)+.04*Math.sin(x*.27-y*1.43);
        const strand=cooled? .53*Math.exp(-(((v-waist*.95)/(waist*.57))**2))
                              +.47*Math.exp(-(((v+waist*.72)/(waist*.65))**2))
                           : Math.exp(-((v/waist)**2));
        const haze=.18*Math.exp(-((v/(.36+waist))**2));
        const bright=unit(strand*noise),alpha=unit((haze+bright)*tail*end*(cooled?.75:1));
        const i=(y*176+x)*4;
        pixels.data[i]=warm?182+71*bright:132+114*bright;
        pixels.data[i+1]=warm?117+119*bright:167+78*bright;
        pixels.data[i+2]=warm?97+108*bright:225+29*bright;
        pixels.data[i+3]=255*alpha;
      }
    }
    c.putImageData(pixels,0,0);trains.set(key,canvas);return canvas;
  }
  function meteorTrack(ctx,x,y,dx,dy,thickness,progress,seed){
    const len=Math.hypot(dx,dy);if(len<1||progress<.002)return;
    const age=progress,at=Math.min(1,age/.50),fade=1-ramp(.5,1,age);
    if(fade<.004)return;
    const nx=-dy/len,ny=dx/len,tail=Math.max(0,at-(.42+.28*hash(seed+.4))-.17*(1-fade));
    const spread=1-fade;
    function place(q){
      const wind=spread*thickness*(1.35*Math.sin(9*q+seed)+.71*Math.sin(q*18+seed*.45));
      return {x:x+q*dx+nx*wind,y:y+q*dy+ny*wind};
    }
    const b=place(at);
    ctx.save();ctx.globalCompositeOperation='screen';
    ctx.globalAlpha*=fade*ramp(0,.14,age);
    const warm=hash(seed+1)>.45,tint=warm?'#ffbd83':'#9ccdf6';
    const image=trainTexture(warm,age>.56),width=thickness*(5.5+spread*8.5);
    // Atmospheric wind moves the cooling train after the incandescent head
    // is gone. Each strip follows the curved path and together samples one texture.
    for(let i=0;i<4;i++){
      const s=i/4,e=(i+1)/4,p=place(tail+(at-tail)*s),q=place(tail+(at-tail)*e);
      const vx=q.x-p.x,vy=q.y-p.y;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(vy,vx));
      ctx.drawImage(image,image.width*s,0,image.width/4,image.height,
                    0,-width/2,Math.hypot(vx,vy)+.18,width);
      ctx.restore();
    }
    if(age<.53){
      const brightness=1-ramp(.46,.53,age),size=Math.max(.9,thickness)*(1.13+.25*hash(seed));
      glow(ctx,b.x,b.y,size*3.9,size*3.6,tint,.87*brightness);
      ctx.fillStyle='#fffcec';ctx.beginPath();ctx.arc(b.x,b.y,Math.max(.46,size*.59),0,tau);ctx.fill();
      if(at>.16&&thickness>1.5){
        const q=at-.12,frag=place(Math.max(tail,q));
        ctx.fillStyle=tint;ctx.beginPath();ctx.ellipse(frag.x+nx*size*1.28,frag.y+ny*size*1.28,size*.57,size*.29,Math.atan2(dy,dx),0,tau);ctx.fill();
      }
    }
    ctx.restore();
  }
  function meteor(ctx,v){
    const {w,h,phase,seed}=v,t=v.reduced?.42:v.t;
    ctx.save();
    if(phase==='inside'){sky(ctx,w,h,'#090f25','#172141','#353749');stars(ctx,v,.93);}
    const count=phase==='inside'?13:phase==='cast'?11:phase==='coat'?12:10;
    const thick=Math.max(.82,Math.min(3.9,Math.min(w,h)*.026));
    for(let j=0;j<count;j++){
      const z=hash(j+seed*4.8),k=seed+j*1.83,s=hash(k*9.4+2),q=hash(k*6.75+6);
      const age=fract(t*(.58+.16*z)+j*.618+seed*.017);
      let x,y,dx,dy;
      if(phase==='cast'){
        x=w*(.03+.20*s);y=h*(.50+(q-.5)*.12);
        dx=w*(.68+.23*z);dy=h*(q-.5)*.81;
      }else if(phase==='coat'){
        x=w*(.27+.66*s);y=h*(.085+.19*q);
        dx=-w*(.18+.31*z);dy=h*(.27+.23*s);
      }else if(phase==='vent'){
        x=w*(.40+.18*s);y=h*(.81+.07*s);dx=w*(q-.5)*.87;dy=-h*(.37+.42*z);
      }else{
        x=w*(.28+.83*s);y=h*(-.05+.51*q);
        dx=-w*(.22+.36*z);dy=h*(.42+.27*z);
      }
      meteorTrack(ctx,x,y,dx,dy,thick*(.50+.80*z),age,k);
    }
    ctx.restore();
  }
  return {fireflies,aurora,meteor};
}

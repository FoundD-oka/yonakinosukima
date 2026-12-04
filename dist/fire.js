// The jet, distant fire and forefire are views of two animated emission textures.
// Their light and embers stay in playfield space when the character moves on.
function createElementalFire(ctx,reduced){
  const clamp=x=>Math.max(0,Math.min(1,x));
  function ramp(x,a,b){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
  const unlocked=tier=>tier>=3;
  const contactPhase=.54;
  const emission=u=>ramp(u,.15,.31)*(1-ramp(u,.60,.84));
  function sheet(url,w,h){
    const image=new Image();image.src=url;
    return {image,w,h};
  }
  const jet=sheet('media/flame-jet.webp',384,160);
  const hearth=sheet('media/flame-hearth.webp',240,160);
  const collars=[];
  const cut=document.createElement('canvas');cut.width=jet.w;cut.height=jet.h;
  const cutCtx=cut.getContext('2d');
  let particles=[],lastExhale=-Infinity,lastVent=-Infinity;
  function clear(){particles=[];lastExhale=lastVent=-Infinity;}
  function sample(target,atlas,clock,x,y,w,h){
    if(!atlas.image.complete||!atlas.image.naturalWidth)return false;
    const frame=reduced?11:Math.floor(clock*25)%40;
    target.drawImage(atlas.image,(frame%8)*atlas.w,Math.floor(frame/8)*atlas.h,
      atlas.w,atlas.h,x,y,w,h);
    return true;
  }
  // A hearth fills the portal window from edge to edge. On a moving body its
  // source is much smaller: feather it around the emitting surface on all sides.
  function collar(clock,x,y,w,h){
    const frame=reduced?11:Math.floor(clock*25)%40;
    let image=collars[frame];
    if(!image){
      image=document.createElement('canvas');image.width=hearth.w;image.height=hearth.h;
      const c=image.getContext('2d');
      if(!sample(c,hearth,clock,0,0,image.width,image.height))return;
      const across=c.createLinearGradient(0,0,image.width,0);
      across.addColorStop(0,'transparent');across.addColorStop(.18,'#000');
      across.addColorStop(.80,'#000');across.addColorStop(1,'transparent');
      const up=c.createLinearGradient(0,0,0,image.height);
      up.addColorStop(0,'transparent');up.addColorStop(.10,'#000');
      up.addColorStop(.67,'#000');up.addColorStop(1,'transparent');
      c.globalCompositeOperation='destination-in';
      for(const g of [across,up]){c.fillStyle=g;c.fillRect(0,0,image.width,image.height);}
      collars[frame]=image;
    }
    ctx.drawImage(image,x,y,w,h);
  }
  function bloom(x,y,rx,ry,core,fringe){
    if(rx<.3||ry<.3)return;
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,core);g.addColorStop(.4,fringe);g.addColorStop(1,'rgba(255,140,57,0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function groundLight(gate,radius,strength){
    ctx.save();ctx.globalAlpha*=strength*.82;ctx.globalCompositeOperation='screen';
    ctx.translate(gate.pos.x,gate.pos.y);ctx.rotate(Math.atan2(gate.t.y,gate.t.x));
    bloom(0,0,Math.min(gate.length*.75,radius*4),radius*.85,'#fc8d3da0','#dc591b50');
    ctx.restore();
  }
  function cinder(x,y,vx,vy,radius,life){
    if(particles.length>=85)particles.shift();
    particles.push({x,y,vx,vy,radius,life,age:0});
  }
  function tick(dt,size){
    for(const p of particles){
      p.age+=dt;p.x+=dt*p.vx;p.y+=dt*p.vy;
      const drag=Math.exp(-dt*1.7);
      p.vx*=drag;p.vy=p.vy*drag-size*.63*dt;
    }
    particles=particles.filter(p=>p.age<p.life);
  }
  function drawParticles(){
    ctx.save();ctx.lineCap='round';
    for(const p of particles){
      const t=p.age/p.life,k=1-t;
      ctx.globalAlpha=Math.min(1,k*2);
      const bright=t<.31?'#fff3af':t<.71?'#ffa952':'#ce632b';
      ctx.strokeStyle=bright;ctx.lineWidth=Math.max(.42,p.radius*(.48+k*.52));ctx.shadowColor='#ff883a';ctx.shadowBlur=2.4*k;
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*.020,p.y-p.vy*.020);ctx.stroke();
    }
    ctx.restore();
  }
  function thread(a,b,bend,seed,clock,width,intensity){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<3||intensity<.035)return;
    const nx=-dy/len,ny=dx/len,life=Math.floor(clock*3.2+seed),phase=reduced?.48:(clock*3.2+seed)%1;
    const envelope=reduced?.40:ramp(phase,0,.16)*(1-ramp(phase,.45,.94));
    if(envelope<=.01)return;
    const points=[];
    for(let j=0;j<=24;j++){
      const t=j/24,arc=Math.sin(t*Math.PI),z=life*1.73+seed,jitter=Math.sin(j*1.8+z)*.048+Math.sin(j*.89+z*1.8)*.043+Math.sin(j*3.2+z)*.019;
      const offset=arc*(bend+len*jitter);
      points.push({x:a.x+dx*t+nx*offset,y:a.y+dy*t+ny*offset});
    }
    ctx.save();ctx.globalAlpha*=envelope*intensity;ctx.globalCompositeOperation='screen';
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(a.x,a.y);for(const p of points)ctx.lineTo(p.x,p.y);
    const fork=points[13],tip=points[19];ctx.moveTo(fork.x,fork.y);
    ctx.lineTo(points[15].x+nx*len*.06,points[15].y+ny*len*.06);ctx.lineTo(tip.x+nx*len*.16,tip.y+ny*len*.16);
    ctx.shadowColor='#769fff';ctx.shadowBlur=3;ctx.strokeStyle='#779efc';ctx.lineWidth=width*1.75;ctx.stroke();
    ctx.shadowBlur=0;ctx.strokeStyle='#e6faff';ctx.lineWidth=width*.68;ctx.stroke();ctx.restore();
  }
  function breath(mouth,target,size,u,time,tier){
    const head=ramp(u,.17,contactPhase),tail=ramp(u,.60,.93);
    if(!unlocked(tier)||head-tail<.008)return;
    const dx=target.x-mouth.x,dy=target.y-mouth.y,dist=Math.hypot(dx,dy);
    if(dist<1)return;
    const len=dist/0.95,h=Math.min(size*(tier===5?2.75:2.2),len*.44+size*.13);
    // Erode the tail at its source after exhalation; the last hot gases continue
    // travelling towards the slit at full scale instead of shrinking to the lips.
    cutCtx.clearRect(0,0,jet.w,jet.h);
    const clock=reduced?.44:time;
    const ready=sample(cutCtx,jet,clock,0,0,jet.w,jet.h);
    if(ready&&(head<.999||tail>.001)){
      const mask=cutCtx.createLinearGradient(0,0,jet.w,0);
      const tailFeather=Math.min(.13,(head-tail)*.48),headFeather=Math.min(.12,(head-tail)*.48);
      const black='#000',clear='rgba(0,0,0,0)';
      mask.addColorStop(0,tail?clear:black);mask.addColorStop(tail,tail?clear:black);
      mask.addColorStop(tail+tailFeather,black);
      mask.addColorStop(head-headFeather,black);mask.addColorStop(head,head>.999?black:clear);
      mask.addColorStop(1,head>.999?black:clear);
      cutCtx.globalCompositeOperation='destination-in';cutCtx.fillStyle=mask;cutCtx.fillRect(0,0,jet.w,jet.h);
      cutCtx.globalCompositeOperation='source-over';
    }
    ctx.save();ctx.translate(mouth.x,mouth.y);ctx.rotate(Math.atan2(dy,dx));
    if(dx<0)ctx.scale(1,-1);
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha*=.6*emission(u);
    bloom(dist*head*.61,0,Math.max(1,dist*head*.46),h*.38,'#ff922e44','#df6a2420');ctx.restore();
    if(ready)ctx.drawImage(cut,-.014*len,-.53*h,len,h);
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha*=emission(u);
    bloom(size*.048,0,size*.19,size*.15,'#ffefc7be','#fca45655');ctx.restore();
    ctx.restore();
    if(!reduced&&head>.88&&time-lastExhale>.030){
      lastExhale=time;
      const f=.42+Math.random()*.55;
      const side=(Math.random()-.5)*h*.40*f;
      cinder(mouth.x+dx*f-dy/dist*side,mouth.y+dy*f+dx/dist*side,dx/dist*size*(1.1+Math.random()),dy/dist*size-size*.45,
        size*(.015+Math.random()*.016),.26+Math.random()*.32);
    }
    if(tier>=4&&head>.8&&tail<.5){
      const a={x:mouth.x+dx*.26,y:mouth.y+dy*.26},b={x:mouth.x+dx*.94,y:mouth.y+dy*.94};
      thread(a,b,-h*.18,16.3,clock,size*.019,tier===5?.75:.50);
    }
  }
  function interior(a,b,gate,time,heat){
    if(!unlocked(gate.element)||heat<=0)return;
    let l=Infinity,t=Infinity,r=-Infinity,d=-Infinity;
    for(const lip of [a,b])for(const p of lip){l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.min(t,p.y);d=Math.max(d,p.y);}
    const w=Math.max(1,r-l),h=Math.max(1,d-t),phase=reduced?0:time;
    ctx.save();ctx.globalAlpha*=heat;
    const fog=ctx.createLinearGradient(0,t,0,d);
    fog.addColorStop(0,'#100e18');fog.addColorStop(.48,'#27161a');fog.addColorStop(1,'#a14825');
    ctx.fillStyle=fog;ctx.fillRect(l,t,w,h);
    // The near and far flames have separate bases, scales and velocities.
    // Gravity stays vertical inside the world even through a vertical or bent slit.
    const nearH=Math.max(h*.99,Math.min(w*.34,76)),nearW=nearH*1.52;
    function layer(height,width,baseline,offset,clock,alpha){
      ctx.save();ctx.globalAlpha*=alpha;
      const start=(l+r)/2-width*(.5+offset)-Math.ceil(w/(2*width))*width;
      for(let x=start;x<r;x+=width){
        sample(ctx,hearth,clock+Math.abs(x-start)/width*.327,x,baseline-height,width+.5,height);
      }
      ctx.restore();
    }
    layer(nearH*.67,nearW*.76,d-h*.16,.2,phase*.72+gate.birth*.21,.47);
    layer(nearH,nearW,d+nearH*.15,0,phase+gate.birth*.13,1);
    const edge=ctx.createLinearGradient(0,t,0,d);
    edge.addColorStop(0,'#130e1bc7');edge.addColorStop(.18,'#120d101a');edge.addColorStop(.79,'#21122300');edge.addColorStop(1,'#300d1077');
    ctx.fillStyle=edge;ctx.fillRect(l,t,w,h);ctx.restore();
  }
  function mantle(anchors,size,time,tier){
    const {left,right,crest}=anchors;
    const cx=(left.x+right.x)/2,cy=(left.y+right.y)/2,clock=reduced?0:time;
    if(tier===2){
      ctx.save();ctx.globalCompositeOperation='screen';
      bloom(cx,cy,size*.88,size*.78,'#f8c17126','#c2813920');ctx.restore();return;
    }
    if(!unlocked(tier))return;
    const ultimate=tier===5;
    const h=size*(ultimate?2.35:tier===4?1.65:1.12);
    const w=size*(ultimate?2.28:tier===4?1.98:1.64);
    const baseY=cy+size*.38;
    ctx.save();ctx.globalAlpha*=tier===3?.76:.95;
    collar(clock*.91+.34,cx-w/2,baseY-h,w,h);ctx.restore();
    if(tier>=4){
      for(const [i,base] of [left,right].entries()){
        const s=base.x<cx?-1:1;
        const high={x:crest.x+s*size*(ultimate?.44:.30),y:Math.min(cy,crest.y)-size*(ultimate?.55:.15)};
        thread(base,high,-s*size*(ultimate?.74:.60),6.5+i*5.31,clock,size*.019,ultimate?.93:.78);
      }
    }
  }
  function vent(gate,size,u,time){
    if(!unlocked(gate.element)||u<=0||u>=.75)return;
    const pulse=ramp(u,0,.19)*(1-ramp(u,.30,.75)),scale=size*(.48+.52*pulse);
    ctx.save();ctx.globalAlpha*=pulse*(reduced?.46:.80);
    for(const f of [.29,.69]){
      const p=gate.line[Math.round((gate.line.length-1)*f)];
      collar(time+f*2.7,p.x-scale*.42,p.y-scale*.83,scale*.84,scale*.97);
    }
    ctx.restore();
    if(!reduced&&pulse>.3&&time-lastVent>.04){
      lastVent=time;
      cinder(gate.pos.x+(Math.random()-.5)*size,gate.pos.y,size*(Math.random()-.5),-size*(.55+Math.random()),size*.028,.48+Math.random()*.38);
    }
  }
  return {unlocked,contactPhase,emission,breath,interior,mantle,vent,groundLight,tick,clear,drawParticles};
}

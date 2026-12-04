// Portal dust, the expanding pressure ripple and the short spark wake all use
// the same local light as the opening. Particle positions are in scene space.
function createComboEffects(ctx,reduced){
  const levelFor=n=>n>=10?5:n>=7?4:n>=4?3:n>=3?2:n>0?1:0;
  const powers=createPortalPowers(ctx,reduced),habitat=createHabitat(ctx,reduced);
  const hues=[['#8de5cf','#dbf9dd'],['#91e7cf','#f8f4b8'],['#c7e6b9','#ffda8c'],
    ['#ff9a50','#fff2c0'],['#a8d9ff','#ffc578'],['#fff1ae','#95ddff']];
  let active=null;
  const tint=(l,i)=>active?(i%2?active.accent:active.light):hues[l][i%2];
  function setMode(mode){active=mode;}
  let radius=1,level=0,from=0,blend=1,dust=[],ripples=[],wake=[],sinceWake=0;
  function resize(w,h,r){radius=r;habitat.resize(w,h);dust=[];wake=[];ripples=[];powers.clear();}
  function reset(){active=null;sinceWake=0;level=from=0;blend=1;dust=[];wake=[];ripples=[];powers.clear();}
  function setCount(n){
    const next=levelFor(n);
    if(next!==level){from=level;level=next;blend=0;}
    if(!n)reset();
  }
  function burst(p,angle,type){
    const score=type==='score',l=level;
    if(type==='launch'&&l<2)return;
    ripples.push({x:p.x,y:p.y,angle,age:0,life:.56+.035*l,reach:radius*(score?1.05+.22*l:.60),tone:tint(l,0)});
    const count=reduced?2:score?6+4*l:3+l;
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2,spread=radius*(.38+Math.random()*(score?2.5:1.3))*(reduced?.3:1);
      dust.push({x:p.x,y:p.y,vx:Math.cos(a)*spread,vy:Math.sin(a)*spread*.59-radius*.46,
        age:0,life:.25+Math.random()*.66,sz:radius*(.012+Math.random()*.028),
        hue:tint(l,i)});
    }
    if(dust.length>120)dust.splice(0,dust.length-120);
    if(ripples.length>8)ripples.shift();
  }
  function tick(dt,p,moving,scale){
    blend=Math.min(1,blend+dt*1.65);powers.tick(dt,radius);
    for(const q of ripples)q.age+=dt;
    ripples=ripples.filter(q=>q.age<q.life);
    const drag=Math.exp(-dt*1.4);
    for(const s of dust){s.age+=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=drag;s.vy=s.vy*drag+radius*.72*dt;}
    dust=dust.filter(s=>s.age<s.life);
    for(const s of wake)s.age+=dt;
    wake=wake.filter(s=>s.age<s.life);
    sinceWake+=dt;
    if(moving&&level>=2&&!reduced&&sinceWake>.031){
      sinceWake=0;wake.push({x:p.x+(Math.random()-.5)*radius*.43*scale,y:p.y+(Math.random()-.4)*radius*.31*scale,
        age:0,life:.24+Math.random()*.29,r:radius*(.018+Math.random()*.037),tone:tint(level,Math.random()<.4?0:1)});
    }
  }
  function drawWorld(time){habitat.draw(time,level,from,blend);}
  function drawRings(){
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const q of ripples){
      const t=q.age/q.life,reach=q.reach*(.20+.96*(1-(1-t)**2));
      ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.angle);ctx.scale(1,.33);
      const g=ctx.createRadialGradient(0,0,0,0,0,reach);
      const color=q.tone;g.addColorStop(0,color+'00');g.addColorStop(.70,color+'00');
      g.addColorStop(.84,color+'16');g.addColorStop(.90,color+'4d');g.addColorStop(1,color+'00');
      ctx.globalAlpha=(1-t)**1.6;ctx.fillStyle=g;ctx.fillRect(-reach,-reach,reach*2,reach*2);ctx.restore();
    }
    ctx.restore();
  }
  function drawTrail(){
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const s of wake){
      const t=s.age/s.life;ctx.globalAlpha=.76*(1-t)**1.4;ctx.fillStyle=s.tone;ctx.shadowColor=s.tone;ctx.shadowBlur=s.r*2;
      ctx.beginPath();ctx.arc(s.x,s.y-radius*.24*t,Math.max(.35,s.r*(1-.5*t)),0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function drawFront(){
    powers.drawParticles();ctx.save();ctx.lineCap='round';ctx.globalCompositeOperation='screen';
    for(const s of dust){
      const t=s.age/s.life;ctx.globalAlpha=(1-t)**1.22;ctx.strokeStyle=s.hue;
      ctx.lineWidth=Math.max(.4,s.sz*(1-.48*t));ctx.shadowColor=s.hue;ctx.shadowBlur=s.sz*1.3;
      ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x-s.vx*.024,s.y-s.vy*.024);ctx.stroke();
    }
    ctx.restore();
  }
  function gateColor(base,mode,heat){
    if(heat>0&&mode)return {...base,inside:'#171820',rim:mode.light,pale:mode.accent,glow:mode.light};
    return base;
  }
  return {resize,reset,setCount,setMode,burst,tick,drawWorld,powers,drawTrail,drawRings,drawFront,gateColor,levelFor};
}

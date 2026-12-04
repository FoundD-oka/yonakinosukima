function createComboEffects(ctx, reduced) {
  const palettes = [
    {sky:null, ink:'#7950c7', colors:['#9154de','#df80eb','#54bfae']},
    {sky:['#fffaff','#e3e0ff','#d6fff1'],ink:'#8052bd',colors:['#9052e9','#f65ba0','#1da997','#ffb930']},
    {sky:['#fff5fa','#dfcdff','#a8f5ec'],ink:'#7942bd',colors:['#8b43f7','#f6389a','#14b8aa','#ffac13']},
    {sky:['#221a45','#51336f','#104657'],ink:'#ecbdff',colors:['#fe64cf','#60f7e1','#b592ff','#fff4aa']},
    {sky:['#19122f','#64224e','#1a4268'],ink:'#ffdd86',colors:['#ffd460','#ff64be','#74fcff','#ff9448']},
    {sky:['#18122e','#532760','#104e60'],ink:'#fff0ad',colors:['#ffe15f','#ff60cb','#6cfff1','#b99aff','#ff994b']}
  ];
  const levelFor=n=>n>=10?5:n>=7?4:n>=4?3:n>=2?2:n>0?1:0;
  const tau=Math.PI*2;
  let w=1,h=1,r=1,level=0,count=0,fromLevel=0,transition=1,punch=1,sampleClock=0;
  let backgrounds=[],rings=[],sparks=[],trail=[],badges=[];
  let ghostSlots=[],ghostIndex=0,lastGhost=-1;
  const stars=Array.from({length:72},(_,i)=>({
    x:((i*97+23)%149)/148,y:((i*127+11)%151)/150,phase:i*2.31
  }));
  function resize(width,height,radius){
    w=width;h=height;r=radius;backgrounds=[];
    trail=[];rings=[];sparks=[];badges=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;
  }
  function reset(){
    level=fromLevel=count=0;transition=punch=1;sampleClock=0;
    trail=[];rings=[];sparks=[];badges=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;
  }
  function setCount(n){
    count=n;const tier=levelFor(n);
    if(tier!==level){fromLevel=level;level=tier;transition=0;}
    if(n>0)punch=0;
    else {trail=[];rings=[];sparks=[];badges=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;}
  }
  function backdrop(tier){
    if(!tier)return null;
    if(backgrounds[tier])return backgrounds[tier];
    const texture=document.createElement('canvas');
    const scale=Math.min(1,660/Math.max(w,h));
    texture.width=Math.max(1,Math.round(w*scale));texture.height=Math.max(1,Math.round(h*scale));
    const b=texture.getContext('2d'),bw=texture.width,bh=texture.height,p=palettes[tier];
    b.fillStyle=p.sky[0];b.fillRect(0,0,bw,bh);
    for(const [x,y,color] of [[.10,.08,p.sky[1]],[.92,.86,p.sky[2]]]){
      const glow=b.createRadialGradient(x*bw,y*bh,0,x*bw,y*bh,Math.max(bw,bh)*.72);
      glow.addColorStop(0,color);glow.addColorStop(1,color+'00');
      b.fillStyle=glow;b.fillRect(0,0,bw,bh);
    }
    // Print a quiet halftone field into the sky. Live elements remain crisp above it.
    b.fillStyle=tier<3?'rgba(102,64,140,.15)':'rgba(225,222,255,.13)';
    const step=Math.max(5,20*scale);
    for(let x=step/2;x<bw;x+=step)for(let y=step/2;y<bh;y+=step)b.fillRect(x,y,Math.max(1,scale),Math.max(1,scale));
    backgrounds[tier]=texture;return texture;
  }
  function sparkle(x,y,size){
    ctx.beginPath();ctx.moveTo(x,y-size);ctx.quadraticCurveTo(x+size*.12,y-size*.12,x+size*.82,y);
    ctx.quadraticCurveTo(x+size*.12,y+size*.12,x,y+size);ctx.quadraticCurveTo(x-size*.12,y+size*.12,x-size*.82,y);
    ctx.quadraticCurveTo(x-size*.12,y-size*.12,x,y-size);ctx.fill();
  }
  function burst(p,angle,type){
    const score=type==='score', l=level, palette=palettes[l].colors;
    if(type==='launch' && l===0)return;
    const amount=reduced?(score?5:0):(score?10+7*l:4+2*l);
    const totalRings=reduced?1:score?Math.min(4,l+1):1;
    for(let i=0;i<totalRings;i++){
      rings.push({x:p.x,y:p.y,angle,age:-i*.09,life:.48+l*.045,distance:r*(score?1.1+.44*l:.67),
        color:palette[i%palette.length],hex:score&&l>=4&&i===2});
    }
    for(let i=0;i<amount;i++){
      const a=tau*(i+Math.random()*.70)/amount;
      const speed=(.63+Math.random()*1.48)*r*(score?1.5+l*.28:1)*(reduced?.27:1);
      sparks.push({x:p.x,y:p.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-r*.28,
        age:0,life:.39+Math.random()*.50+l*.043,size:Math.max(1.4,r*(.033+Math.random()*.065)),
        rot:a,kind:i%5,color:palette[i%palette.length]});
    }
    if(score&&!reduced)badges.push({x:p.x,y:p.y,age:0,num:count});
    if(sparks.length>190)sparks.splice(0,sparks.length-190);
    if(rings.length>15)rings.splice(0,rings.length-15);
    if(badges.length>3)badges.shift();
  }
  function tick(dt,actor,airborne,scale){
    transition=Math.min(1,transition+dt*2.6);punch=Math.min(1,punch+dt*2.0);
    for(const ring of rings)ring.age+=dt;
    for(const b of badges)b.age+=dt;
    for(const s of sparks){
      s.age+=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=r*2.5*dt;
      const drag=Math.exp(-1.8*dt);s.vx*=drag;s.vy*=drag;
    }
    for(const t of trail)t.age+=dt;
    rings=rings.filter(x=>x.age<x.life);sparks=sparks.filter(x=>x.age<x.life);
    badges=badges.filter(x=>x.age<.83);trail=trail.filter(x=>x.age<.32);
    sampleClock+=dt;
    if(level>=2&&!reduced&&airborne&&sampleClock>=1/55){
      sampleClock=0;trail.push({x:actor.x,y:actor.y,age:0,scale});
    }
  }
  function drawWorld(time){
    ctx.save();
    if(transition<1&&fromLevel){
      ctx.globalAlpha=level?1:1-transition;ctx.drawImage(backdrop(fromLevel),0,0,w,h);
    }
    if(level){ctx.globalAlpha=transition;ctx.drawImage(backdrop(level),0,0,w,h);}
    const pal=palettes[level];
    if(level>=3){
      const n=level*12;
      for(let i=0;i<n;i++){
        const star=stars[i],wave=reduced?.75:.68+.32*Math.sin(time*1.55+star.phase);
        ctx.globalAlpha=.31*wave*transition;ctx.fillStyle=pal.colors[i%pal.colors.length];
        sparkle(star.x*w,star.y*h,(1.1+(i%5)*.75)*wave);
      }
      if(level===5&&!reduced){
        // Prism comets sweep past the upper and lower edges during the longest streaks.
        for(let i=0;i<9;i++){
          const lane=(time*(.16+(i%3)*.023)+i*.347)%1;
          const x=w*(-.20+1.47*lane);
          const y=h*((i%2?.75:.03)+(i%4)*.055-.10*lane);
          const dx=r*(.72+i%3*.28),dy=-dx*.28;
          const light=ctx.createLinearGradient(x-dx,y-dy,x,y);
          light.addColorStop(0,pal.colors[i%5]+'00');light.addColorStop(1,pal.colors[i%5]);
          ctx.globalAlpha=.78;ctx.strokeStyle=light;ctx.lineWidth=1.4+i%3;
          ctx.beginPath();ctx.moveTo(x-dx,y-dy);ctx.lineTo(x,y);ctx.stroke();
          ctx.fillStyle=pal.colors[i%5];sparkle(x,y,3.5+i%4);
        }
      }
      if(level>=4){
        // Long jewel-coloured arcs live at the rim, clear of the landing area.
        for(let i=0;i<3;i++){
          const drift=reduced?0:Math.sin(time*.52+i)*h*.025;
          ctx.globalAlpha=.15*transition;ctx.strokeStyle=pal.colors[i];ctx.lineWidth=2+i*2;
          ctx.beginPath();ctx.moveTo(-w*.05,h*(.21+i*.033)+drift);
          ctx.bezierCurveTo(w*.27,-h*.05,w*.71,-h*(.07+i*.04),w*1.06,h*(.28+i*.04)-drift);ctx.stroke();
          ctx.beginPath();ctx.moveTo(-w*.06,h*(.78+i*.04)-drift);
          ctx.bezierCurveTo(w*.31,h*1.15,w*.73,h*1.14,w*1.07,h*(.69+i*.04)+drift);ctx.stroke();
        }
      }
    }
    if(count){
      const bump=reduced?1:1+.08*Math.sin(Math.PI*punch)*(1-punch);
      const digits=String(count).padStart(2,'0');
      const fs=Math.min(w*(digits.length>3?.25:.39),h*.51,310)*bump;
      ctx.translate(w*.5,h*.49);ctx.transform(1,0,-.12,1,0,0);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=pal.ink;ctx.strokeStyle=pal.ink;
      ctx.font='900 '+fs+'px "Arial Black",Arial,sans-serif';
      ctx.globalAlpha=level>=3?.16:.11;ctx.fillText(digits,0,0);
      ctx.globalAlpha=.40;ctx.lineWidth=Math.max(1,fs*.009);ctx.strokeText(digits,0,0);
      ctx.font='900 '+Math.max(13,fs*.11)+'px Arial,sans-serif';ctx.globalAlpha=.68;
      ctx.fillText(level===5?'F E V E R   C O M B O':'C O M B O',0,fs*.48);
    }
    ctx.restore();
  }
  function aura(p,size,phase,time){
    if(level<3)return;
    ctx.save();ctx.translate(p.x,p.y);
    const colors=palettes[level].colors, spread=size*(level===5?1.68:1.43);
    const halo=ctx.createRadialGradient(0,0,size*.29,0,0,spread);
    halo.addColorStop(0,colors[1]+'47');halo.addColorStop(.53,colors[0]+'35');halo.addColorStop(1,colors[0]+'00');
    ctx.fillStyle=halo;ctx.fillRect(-spread,-spread,2*spread,2*spread);
    if(level>=4&&phase!=='idle'&&!reduced){
      for(let i=0;i<3;i++){
        const a=time*2.9+i*tau/3;
        ctx.fillStyle=colors[i];ctx.globalAlpha=.90;
        sparkle(Math.cos(a)*size*1.12,Math.sin(a)*size*.90,size*(.065+i*.015));
      }
    }
    ctx.restore();
  }
  function rememberPose(image,x,y,size,time){
    if(reduced||level<3||time-lastGhost<.065)return;
    lastGhost=time;
    const slot=ghostSlots[ghostIndex]||{canvas:document.createElement('canvas')};
    if(!ghostSlots[ghostIndex]){slot.canvas.width=slot.canvas.height=96;ghostSlots[ghostIndex]=slot;}
    const ghost=slot.canvas.getContext('2d');ghost.clearRect(0,0,96,96);
    ghost.drawImage(image,0,0,96,96);ghost.globalCompositeOperation='source-in';
    const colors=palettes[level].colors;ghost.fillStyle=colors[ghostIndex%colors.length];
    ghost.fillRect(0,0,96,96);ghost.globalCompositeOperation='source-over';
    Object.assign(slot,{x,y,size,born:time});ghostIndex=(ghostIndex+1)%5;
  }
  function drawTrail(time){
    ctx.save();
    for(let i=0;i<ghostSlots.length;i++){
      const g=ghostSlots[(ghostIndex+i)%ghostSlots.length],u=(time-g.born)/.31;
      if(u>=1)continue;
      ctx.globalAlpha=.34*(1-u);ctx.drawImage(g.canvas,g.x-g.size/2,g.y-g.size/2,g.size,g.size);
    }
    ctx.restore();
    if(trail.length<2)return;
    const pal=palettes[level].colors;
    ctx.save();ctx.lineCap='round';
    for(let i=1;i<trail.length;i++){
      const prev=trail[i-1],t=trail[i];
      if(prev.age-t.age>.07||Math.hypot(t.x-prev.x,t.y-prev.y)>r*2.7)continue;
      const dx=t.x-prev.x,dy=t.y-prev.y,len=Math.hypot(dx,dy)||1;
      const strength=Math.max(0,1-t.age/.32);
      const lanes=level>=4?5:level>=3?3:2;
      for(let j=0;j<lanes;j++){
        const offset=(j-(lanes-1)/2)*r*.105*t.scale*strength;
        ctx.strokeStyle=pal[j%pal.length];ctx.globalAlpha=.62*strength;
        ctx.lineWidth=Math.max(1,r*.09*strength*t.scale);
        ctx.beginPath();ctx.moveTo(prev.x-dy/len*offset,prev.y+dx/len*offset);
        ctx.lineTo(t.x-dy/len*offset,t.y+dx/len*offset);ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawRings(){
    ctx.save();
    for(const q of rings){
      if(q.age<0)continue;
      const u=q.age/q.life,rad=q.distance*(.19+.96*(1-(1-u)**2));
      ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.angle);
      ctx.lineWidth=(1-u)*3+.7;ctx.globalAlpha=(1-u)*.83;ctx.strokeStyle=q.color;
      ctx.beginPath();
      if(q.hex){
        for(let i=0;i<6;i++){const a=tau*i/6;const x=Math.cos(a)*rad,y=Math.sin(a)*rad*.62;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();
      }else ctx.ellipse(0,0,rad,rad*.48,0,0,tau);
      ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  function drawFront(){
    ctx.save();ctx.lineCap='round';
    for(const s of sparks){
      const u=s.age/s.life,z=s.size*(1-.47*u);ctx.globalAlpha=(1-u*u)*.98;
      ctx.fillStyle=ctx.strokeStyle=s.color;
      if(s.kind<2){sparkle(s.x,s.y,z*(1.18+level*.07));}
      else if(s.kind===2){ctx.beginPath();ctx.arc(s.x,s.y,z*.58,0,tau);ctx.fill();}
      else{
        ctx.lineWidth=z*.69;ctx.beginPath();ctx.moveTo(s.x,s.y);
        ctx.lineTo(s.x-s.vx*.047,s.y-s.vy*.047);ctx.stroke();
      }
    }
    for(const b of badges){
      const u=b.age/.83, tier=levelFor(b.num),pal=palettes[tier];
      if(tier===5 && u<.93){
        const reach=Math.min(w,h)*(.62+.47*u),phase=b.num*.87;
        for(let i=0;i<11;i++){
          const a=phase+i*tau/11,len=reach*(.86+.14*Math.cos(i*2.3));
          ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
          const beam=ctx.createLinearGradient(0,0,len,0);
          const color=pal.colors[i%pal.colors.length];
          beam.addColorStop(0,color+'00');beam.addColorStop(.34,color+'72');beam.addColorStop(1,color+'00');
          ctx.fillStyle=beam;ctx.globalAlpha=.73*Math.sin(Math.PI*Math.min(1,u/.93));
          ctx.beginPath();ctx.moveTo(r*.44,0);ctx.lineTo(len,-len*.084);ctx.lineTo(len,len*.037);ctx.closePath();ctx.fill();
          ctx.restore();
        }
      }
      if(tier>=3 && u<.85){
        // A fan of tapered speed lines expands behind the score pop.
        const extent=Math.min(w,h)*(.26+.034*tier),amount=8+tier*3;
        for(let i=0;i<amount;i++){
          const a=tau*i/amount+b.num*.41,len=extent*(.69+.31*Math.sin(i*15.73)**2);
          const outer=len*(.16+.95*(1-(1-u)**3)),inner=outer-len*.34*(1-u);
          const cos=Math.cos(a),sin=Math.sin(a),weight=(1-u)*r*.046;
          ctx.fillStyle=pal.colors[i%pal.colors.length];ctx.globalAlpha=.67*(1-u);
          ctx.beginPath();ctx.moveTo(b.x+cos*inner,b.y+sin*inner);
          ctx.lineTo(b.x+cos*outer-sin*weight,b.y+sin*outer+cos*weight);
          ctx.lineTo(b.x+cos*(outer+weight*3),b.y+sin*(outer+weight*3));ctx.fill();
        }
      }
      const fs=Math.max(18,Math.min(48,r*.63));
      const x=Math.max(fs*1.6,Math.min(w-fs*1.6,b.x)),y=Math.max(fs*1.3,b.y-r*(.85+.55*u));
      ctx.save();ctx.translate(x,y);ctx.rotate(-.10);ctx.globalAlpha=Math.min(1,(1-u)*4,u*15);
      ctx.font='italic 900 '+fs+'px "Arial Black",Arial,sans-serif';ctx.textAlign='center';ctx.lineJoin='round';
      ctx.lineWidth=fs*.15;ctx.strokeStyle='#3d215f';ctx.strokeText('×'+b.num,0,0);
      ctx.fillStyle=tier>=4?'#fff093':'#ffffff';ctx.fillText('×'+b.num,0,0);ctx.restore();
    }
    ctx.restore();
  }
  function gateColor(base){
    if(level<2)return base;
    const p=palettes[level].colors;
    return {...base,glow:base.ink==='#7150c2'?p[0]:p[1],rim:base.ink==='#7150c2'?p[0]:p[level>=4?2:1]};
  }
  return {resize,reset,setCount,burst,tick,drawWorld,aura,rememberPose,drawTrail,drawRings,drawFront,gateColor,levelFor};
}

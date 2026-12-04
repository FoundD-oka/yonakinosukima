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
  let w=1,h=1,r=1,level=0,count=0,fromLevel=0,transition=1,sampleClock=0;
  let backgrounds=[],rings=[],sparks=[],trail=[],flares=[];
  let ghostSlots=[],ghostIndex=0,lastGhost=-1;
  const stars=Array.from({length:72},(_,i)=>({
    x:((i*97+23)%149)/148,y:((i*127+11)%151)/150,phase:i*2.31
  }));
  function resize(width,height,radius){
    w=width;h=height;r=radius;backgrounds=[];
    trail=[];rings=[];sparks=[];flares=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;
  }
  function reset(){
    level=fromLevel=count=0;transition=1;sampleClock=0;
    trail=[];rings=[];sparks=[];flares=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;
  }
  function setCount(n){
    count=n;const tier=levelFor(n);
    if(tier!==level){fromLevel=level;level=tier;transition=0;}
    if(n===0){trail=[];rings=[];sparks=[];flares=[];ghostSlots=[];ghostIndex=0;lastGhost=-1;}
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
    if(score&&l>=3&&!reduced)flares.push({x:p.x,y:p.y,age:0,num:count});
    if(sparks.length>190)sparks.splice(0,sparks.length-190);
    if(rings.length>15)rings.splice(0,rings.length-15);
    if(flares.length>3)flares.shift();
  }
  function tick(dt,actor,airborne,scale){
    transition=Math.min(1,transition+dt*2.6);
    for(const ring of rings)ring.age+=dt;
    for(const b of flares)b.age+=dt;
    for(const s of sparks){
      s.age+=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=r*2.5*dt;
      const drag=Math.exp(-1.8*dt);s.vx*=drag;s.vy*=drag;
    }
    for(const t of trail)t.age+=dt;
    rings=rings.filter(x=>x.age<x.life);sparks=sparks.filter(x=>x.age<x.life);
    flares=flares.filter(x=>x.age<.83);trail=trail.filter(x=>x.age<.32);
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
    for(const b of flares){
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
        // A fan of tapered speed lines expands from the exit rim.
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

    }
    ctx.restore();
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
  const fire={edge:'#e74443',flame:'#ff9433',core:'#fff2a6',deep:'#591c35'};
  const plasma={edge:'#9249ed',flame:'#49e1ef',core:'#fff2a2',deep:'#251541'};
  function tongue(x,y,dx,dy,width,curve,color){
    const len=Math.hypot(dx,dy);if(len<.5)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,-width*.58);
    ctx.bezierCurveTo(len*.26,-width*1.35,len*.42,curve-width,len*.63,curve-width*.43);
    ctx.bezierCurveTo(len*.78,curve,len*.87,-width*.20,len,0);
    ctx.bezierCurveTo(len*.79,width*.24,len*.69,curve+width,len*.46,curve+width*.53);
    ctx.bezierCurveTo(len*.23,width*1.04,len*.12,width*.72,0,width*.58);
    ctx.quadraticCurveTo(-width*.60,0,0,-width*.58);ctx.fill();ctx.restore();
  }
  function bolt(a,b,bow,seed,time,width,color){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<2)return;
    const nx=-dy/len,ny=dx/len;
    ctx.beginPath();ctx.moveTo(a.x,a.y);
    for(let j=1;j<=8;j++){
      const f=j/8,envelope=Math.sin(Math.PI*f);
      const jag=(.58*Math.sin(j*9.31+seed+time*8)+.42*Math.sin(j*3.54+seed*.7-time*6));
      const offset=envelope*(bow+Math.min(len*.13,14)*jag);
      ctx.lineTo(a.x+f*dx+nx*offset,a.y+f*dy+ny*offset);
    }
    ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    ctx.strokeStyle='#effffe';ctx.lineWidth=Math.max(.6,width*.34);ctx.stroke();
  }
  function mantle(anchors,size,time){
    if(level<2)return;
    const {left,right,crest}=anchors;
    const cx=(left.x+right.x)/2,cy=(left.y+right.y)/2;
    const dx=crest.x-cx,dy=crest.y-cy,d=Math.hypot(dx,dy)||1;
    const ux=dx/d,uy=dy/d,px=-uy,py=ux;
    const clock=reduced?0:time,ultimate=level===5;
    const colors=level>=4?plasma:fire;
    ctx.save();
    for(const [i,base] of [left,right].entries()){
      const side=i?1:-1,sign=(base.x-cx)*px+(base.y-cy)*py<0?-1:1;
      const wave=Math.sin(clock*5+side),swell=1+.11*wave;
      const height=size*(ultimate?1.42:level>=3?1:.72)*swell;
      const x=ux*height+px*sign*size*.29,y=uy*height+py*sign*size*.29;
      tongue(base.x,base.y,x,y,size*.19,wave*size*.16,colors.edge);
      tongue(base.x,base.y,x*.83,y*.83,size*.13,wave*size*.12,colors.flame);
      tongue(base.x,base.y,x*.53,y*.53,size*.07,wave*size*.07,colors.core);
      if(level>=3){
        const tip={x:base.x+x,y:base.y+y};
        const spread=side*size*(.24+.09*Math.sin(clock*4+i));
        bolt(base,tip,spread,4+i*17,clock,size*.058,'#67edff');
        if(level>=4)bolt(tip,crest,spread*.64,18+i,clock,size*.035,'#c2a1ff');
      }
    }
    if(ultimate){
      // A five-point corona grows from the actual crest and rolls with the gel.
      for(let i=-2;i<=2;i++){
        const span=i*.30,reach=(.70-.095*Math.abs(i))*(1+.10*Math.sin(clock*4.3+i));
        const x=crest.x+px*span*size*.52-ux*.23*size,y=crest.y+py*span*size*.52-uy*.23*size;
        const vx=(ux*reach+px*span)*size,vy=(uy*reach+py*span)*size;
        tongue(x,y,vx,vy,size*.115,size*.08*Math.sin(i+clock*4),'#ffaf32');
        tongue(x,y,vx*.72,vy*.72,size*.060,0,'#fff5ba');
        ctx.fillStyle=i%2?'#72fff1':'#ffe48c';
        sparkle(x+vx*1.09,y+vy*1.09,size*(i===0?.11:.065));
      }
    }
    ctx.restore();
  }
  function breath(mouth,target,size,u,time,tier){
    const front=ease((u-.16)/.36),back=ease((u-.57)/.34);
    if(front-back<.012)return;
    const dx=target.x-mouth.x,dy=target.y-mouth.y,len=Math.hypot(dx,dy);if(len<2)return;
    const nx=-dy/len,ny=dx/len,clock=reduced?0:time;
    const width=Math.min(size*(.23+tier*.055),len*.32);
    const colors=tier>=4?plasma:fire;
    function at(f,layer,wavePhase){
      const swell=Math.sin(Math.PI*f);
      const flutter=(.09*Math.sin(clock*9-f*13)+.13*Math.sin(clock*6-f*9+wavePhase))*width*swell;
      const off=flutter+layer;
      return {x:mouth.x+dx*f+nx*off,y:mouth.y+dy*f+ny*off-Math.min(size*.33,len*.08)*swell};
    }
    ctx.save();
    ctx.globalAlpha=reduced?.62:1;
    // Burning pockets peel away from the jet, then drift into the aperture.
    // Keep their roots in the active section as the mouth stops emitting.
    if(!reduced){
      for(let i=0;i<6;i++){
        const phase=(clock*(.85+i*.027)+i*.382)%1;
        const f=.18+.73*phase;
        if(f<=back||f>=front)continue;
        const side=i%2?1:-1;
        const strength=Math.sin(Math.PI*phase)*clamp((front-f)*13)*clamp((f-back)*13);
        const spread=side*width*(.62+1.07*f)*strength;
        const root=at(f,side*width*(.1+.18*f),i);
        const travel=Math.min(len*(front-f),size*(.18+.43*f));
        const vx=dx/len*travel+nx*spread,vy=dy/len*travel+ny*spread-width*.30*strength;
        const bend=side*width*.68*strength;
        tongue(root.x,root.y,vx,vy,width*.39*strength,bend,colors.edge);
        tongue(root.x,root.y,vx*.82,vy*.82,width*.23*strength,bend*.68,colors.flame);
        const ember=at(f,side*width*(1.1+.96*phase),i);
        ctx.fillStyle=colors.core;
        sparkle(ember.x,ember.y-width*.32*phase,size*.045*strength);
      }
    }
    for(const [k,color] of [[1,colors.edge],[.70,colors.flame],[.32,colors.core]]){
      ctx.fillStyle=color;ctx.beginPath();
      for(const side of [-1,1]){
        for(let j=0;j<=34;j++){
          const q=side===-1?j/34:1-j/34,f=back+(front-back)*q;
          const pulse=.80+.14*Math.sin(f*26-clock*9+side)+.16*Math.sin(f*15-clock*6+k*2+side);
          const tip=clamp((1-q)*8),tail=clamp(q*13+.12*(1-back));
          const thick=(.10+.90*Math.pow(f,.68))*pulse*tail*tip;
          const p=at(f,side*width*k*thick,side*k);
          if(j===0&&side===-1)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
        }
      }
      ctx.closePath();ctx.fill();
    }
    if(!reduced&&tier>=3){
      const a=at(back,0,0),b=at(front,0,0);
      bolt(a,b,-width*.75,23,clock,size*.048,'#70f6ff');
      if(tier>=4)bolt(a,b,width*.78,61,clock,size*.046,'#ce83ff');
    }
    if(!reduced&&front>.94){
      const heat=Math.sin(Math.PI*clamp((u-.46)/.45));
      for(let i=0;i<5+tier;i++){
        const a=i*2.40+time*.9,reach=width*(.42+.90*heat);
        ctx.fillStyle=i%2?colors.flame:colors.core;
        sparkle(target.x+Math.cos(a)*reach,target.y+Math.sin(a)*reach,heat*size*(.032+(i%3)*.018));
      }
    }
    ctx.restore();
  }
  function insideFire(a,b,gate,time,heat){
    if(heat<=0)return;
    const last=a.length-1,mid=Math.floor(last/2),tier=gate.element;
    // Follow the player’s stroke even when it curls. These points are clipped
    // against the very same aperture as the rim, so no fire escapes the window.
    const floor=a[mid].y>=b[mid].y?a:b,roof=floor===a?b:a;
    const clock=reduced?0:time;
    function at(t,h){
      const ix=clamp(t)*last,i=Math.min(last-1,Math.floor(ix)),f=ix-i;
      const x=floor[i].x+(floor[i+1].x-floor[i].x)*f,y=floor[i].y+(floor[i+1].y-floor[i].y)*f;
      return {x:x+(roof[i].x+(roof[i+1].x-roof[i].x)*f-x)*h,y:y+(roof[i].y+(roof[i+1].y-roof[i].y)*f-y)*h};
    }
    const colors=tier>=4?plasma:fire;
    ctx.save();ctx.globalAlpha*=heat;
    function bank(height,color,depth){
      ctx.beginPath();let p=at(0,0);ctx.moveTo(p.x,p.y);
      const steps=Math.max(32,Math.min(104,Math.ceil(gate.length/2)));
      for(let j=0;j<=steps;j++){
        const t=j/steps,phase=t*Math.min(48,gate.length*.15)+clock*(1.8+depth*.32)+depth*.86;
        const spike=(.5+.5*Math.sin(phase+.65*Math.sin(phase*1.79-clock*2.5)))**2.1;
        const lean=.014*spike*Math.sin(t*23+clock*2)*Math.sin(Math.PI*t);
        p=at(t+lean,height*(.19+.82*spike)+.03*Math.sin(t*19-clock*4));ctx.lineTo(p.x,p.y);
      }
      for(let j=steps;j>=0;j--){p=at(j/steps,-.05);ctx.lineTo(p.x,p.y);}
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    bank(.98,colors.edge,0);bank(.76,colors.flame,1);bank(.38,colors.core,2);
    for(let i=0;i<7;i++){
      const phase=(clock*(.38+i*.017)+i*.337)%1;
      const p=at(.08+i*.137+.012*Math.sin(clock+i),.32+phase*.65);
      ctx.fillStyle=colors.core;sparkle(p.x,p.y,(1-phase)*Math.min(2.6,gate.length*.018));
    }
    if(tier>=3){
      const start=at(.16,.36),end=at(.85,.66);
      bolt(start,end,0,13,clock,1.75,'#8affff');
    }
    ctx.restore();
  }
  function vent(gate,size,u,time){
    if(reduced||gate.element<2||u<=0||u>=.70)return;
    const heat=Math.sin(Math.PI*u/.70),colors=gate.element>=4?plasma:fire;
    for(const sign of [-1,1]){
      const root=gate.line[Math.round((gate.line.length-1)*(.5+sign*.21))];
      const reach=size*heat*(gate.element>=4?.97:.65);
      const vx=reach*(gate.side.x+.30*sign*gate.t.x),vy=reach*(gate.side.y+.30*sign*gate.t.y);
      const bend=reach*.19*Math.sin(time*7+sign);
      tongue(root.x,root.y,vx,vy,reach*.15,bend,colors.edge);
      tongue(root.x,root.y,vx*.74,vy*.74,reach*.082,bend*.58,colors.core);
    }
  }
  function gateColor(base,element,heat){
    if(heat>.1){
      const colors=element>=4?plasma:fire;
      return {...base,inside:colors.deep,rim:colors.edge,pale:colors.core,glow:colors.flame};
    }
    if(level<2)return base;
    const p=palettes[level].colors;
    return {...base,glow:base.ink==='#7150c2'?p[0]:p[1],rim:base.ink==='#7150c2'?p[0]:p[level>=4?2:1]};
  }
  return {resize,reset,setCount,burst,tick,drawWorld,aura,mantle,breath,insideFire,vent,rememberPose,drawTrail,drawRings,drawFront,gateColor,levelFor};
}

(() => {
  'use strict';
  const board = document.querySelector('#board'), ctx = board.getContext('2d');
  const $ = id => document.getElementById(id);
  const center = {x:.5,y:.5};
  const styles = {
    entry:{ink:'#7150c2',rim:'#ad86f4',inside:'#35234c',glow:'#bb98ff',pale:'#e6ccff'},
    exit:{ink:'#258a79',rim:'#64c9ae',inside:'#203d3a',glow:'#7ce3c6',pale:'#c3ffeb'}
  };
  const limit = (n,a,b)=>Math.max(a,Math.min(b,n));
  const mix = (a,b,t)=>a+(b-a)*t;
  const ease = t=>t*t*(3-2*t);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paintCharacter = createCharacterPainter();
  const clips=portalTricks.moves;
  const moveIndex=[0,0,0];
  const effects=createComboEffects(ctx,reduced);
  const idleLimit=5000;
  let combo=0, idleDeadline=null, strokeProtectsCombo=false, barValue=-1;
  let strokeDistance=0,strokeBounds=null;
  const ramp=(t,a,b)=>ease(limit((t-a)/(b-a),0,1));
  let action, heading, windupOrigin, entryRoll, exitRoll;
  let entryPose,exitPose,exitSide;
  const exits=['peek','ribbon','roll','rocket'];
  const exitLength={peek:1.26,ribbon:.94,roll:1.03,rocket:.86};
  let exitStyle;
  const rest=()=>({yaw:-.13,pitch:.045,roll:0,spin:0,axisX:1,axisY:0,axisZ:0,squash:0,tuck:0,reach:0,look:0,blink:0,breath:0,bend:0,smear:0,ground:0});
  const blended=(a,b,t)=>Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k],t)]));

  let width=1,height=1,radius=40,time=0,lastTime=null;
  let state,elapsed,duration,current,start,actor,next,queue,gates,completed;
  let stroke=null,pointer=null,cursor=null,everDrawn=false,wrongUntil=0;
  let sound=false,audio=null,guideAge=0;
  let actorScale=1,startScale=1;
  const point = (x,y)=>({x,y});
  const px = p=>point(p.x*width,p.y*height);
  const unit = p=>point(p.x/width,p.y/height);
  const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const plus = (a,b,n)=>point(a.x+b.x*n,a.y+b.y*n);
  const lerp = (a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t));
  const stateName = {idle:'中央で待機中',anticipate:'入口に気づいた！',approach:'入口へ移動中',enter:'飛び込み中',inside:'出口を待っているよ',exit:'飛び出し中',return:'中央へ移動中'};

  function refresh() {
    const entry=next==='entry';
    $('state').textContent=state==='approach'?clips[action].name:stateName[state];
    $('state').parentElement.dataset.mode=state==='idle'?'idle':['inside','exit','return'].includes(state)?'exit':'active';
    $('count').textContent=String(completed).padStart(2,'0');
    $('combo').textContent=String(combo).padStart(2,'0');
    document.body.dataset.heat=String(effects.levelFor(combo));
    document.body.dataset.next=next;
    for (const el of document.querySelectorAll('.step')) el.classList.toggle('active',el.classList.contains(next));
    $('prompt').textContent=entry?(everDrawn?'次の入口を描こう':'入口を描いてみよう'):'出口を描いてみよう';
    $('detail').textContent=wrongUntil>time?'もう少し長く、すっと線を引いてね。':entry?(combo>0?'中央で5秒休む前に、次の入口を描こう。':completed?'近くや遠くに線を引いて、動きを見てみてね。':'好きな場所に、指やマウスで線を引いてね。'):'出てきてほしい場所に、もう一本線を引いてね。';
  }
  function setState(value,seconds=0) {
    state=value;elapsed=0;duration=seconds;
    idleDeadline=state==='idle'&&combo>0?performance.now()+idleLimit:null;
    refresh();
  }
  function updateComboClock(now){
    if(idleDeadline!==null && now>=idleDeadline && !strokeProtectsCombo){
      combo=0;idleDeadline=null;effects.setCount(0);refresh();
    }
    const remaining=combo===0?0:idleDeadline===null||strokeProtectsCombo?1:limit((idleDeadline-now)/idleLimit,0,1);
    const percent=Math.round(remaining*100);
    if(percent!==barValue){$('combo-time').style.transform='scaleX('+percent/100+')';barValue=percent;}
  }
  function reset() {
    if(pointer!==null && board.hasPointerCapture(pointer)) board.releasePointerCapture(pointer);
    pointer=null;stroke=null;cursor=null;everDrawn=false;wrongUntil=0;guideAge=0;
    moveIndex.fill(0);effects.reset();combo=0;strokeProtectsCombo=false;barValue=-1;
    action=null;entryPose=exitPose=null;actorScale=startScale=1;queue=[];gates=[];current=null;actor={...center};completed=0;next='entry';setState('idle');
  }
  function resize() {
    const rect=board.getBoundingClientRect();
    width=Math.max(1,rect.width);height=Math.max(1,rect.height);
    radius=limit(Math.min(width*.093,height*.137),23,67);
    const ratio=Math.min(devicePixelRatio||1,2);
    board.width=Math.round(width*ratio);board.height=Math.round(height*ratio);
    ctx.setTransform(board.width/width,0,0,board.height/height,0,0);
    effects.resize(width,height,radius);
    if(gates) for(const g of gates) measure(g);
  }

  function measure(g) {
    const pts=g.samples.map(px);let total=0;
    const lengths=[0];
    for(let i=1;i<pts.length;i++){total+=dist(pts[i],pts[i-1]);lengths.push(total);}
    let index=1;
    function at(d){
      while(index<pts.length-1 && lengths[index]<d) index++;
      return lerp(pts[index-1],pts[index],limit((d-lengths[index-1])/(lengths[index]-lengths[index-1]||1),0,1));
    }
    // Even sampling preserves the shape of fast strokes and smooths pointer noise.
    const count=limit(Math.ceil(total/4),12,220);
    g.line=Array.from({length:count+1},(_,i)=>at(total*i/count));
    const mid=Math.floor(count/2);
    const before=g.line[mid-1],after=g.line[mid+1];
    const spread=dist(before,after);
    const t=spread>.1?point((after.x-before.x)/spread,(after.y-before.y)/spread):point(1,0);
    g.mid=mid;g.pos=g.line[mid];g.t=t;g.length=total;
    g.normal=point(-t.y,t.x);
    g.scale=limit(total/(radius*2.7),.17,1);
    g.depth=radius*g.scale*1.45;
    if (g.reference) faceSide(g,g.reference);
  }
  function faceSide(g,reference) {
    g.reference=reference;
    const p=g.pos,n=g.normal,ref=px(reference);
    let sign=Math.sign((ref.x-p.x)*n.x+(ref.y-p.y)*n.y)||1;
    // Prefer a clear inward landing space at the edge.
    const room = s=>{
      const q=plus(p,n,s*(g.depth+radius*.40));
      return Math.min(q.x,width-q.x,q.y,height-q.y);
    };
    if(room(sign)<0 && room(-sign)>room(sign)) sign=-sign;
    g.side=point(n.x*sign,n.y*sign);
  }
  function poseAt(g,offset) {
    const p=plus(g.pos,g.side,offset*g.depth);
    if(offset<=0)return p;
    // Ease the visible half of the crossing inward when the slit grazes an edge.
    const margin=Math.min(radius*g.scale*1.08,width/2,height/2);
    const safe=point(limit(p.x,margin,width-margin),limit(p.y,margin,height-margin));
    return lerp(p,safe,ease(Math.min(1,offset)));
  }
  function close(g){if(g && g.closed===null) g.closed=time;}
  function selectGate(g){
    current=g;g.activated=time;start={...actor};startScale=actorScale;
    faceSide(g,g.role==='entry'?actor:center);
  }
  function beginEntry(){
    const previousPose = characterPose();
    selectGate(queue.shift());
    const p=px(start), dx=current.pos.x-p.x, dy=current.pos.y-p.y;
    const d=Math.hypot(dx,dy);
    const distance=Math.hypot(dx/width,dy/height);
    const band=distance<.16?0:distance<.34?1:2;
    const choices=portalTricks.bands[band];
    action=choices[moveIndex[band]];
    moveIndex[band]=(moveIndex[band]+1)%choices.length;
    heading=d>.5?point(dx/d,dy/d):point(-current.side.x,-current.side.y);
    entryRoll=Math.atan2(-current.side.x,-current.side.y);
    entryPose=previousPose;
    windupOrigin={...start};
    setState('anticipate',clips[action].windup*(reduced?.72:1));
  }
  function beginExit(){
    close(current);selectGate(queue.shift());
    actor=unit(poseAt(current,-1));actorScale=current.scale;
    exitSide={...current.side};exitStyle=exits[completed%exits.length];
    exitRoll=Math.atan2(-exitSide.x,-exitSide.y);
    setState('exit',reduced?.52:exitLength[exitStyle]);ping('exit');
  }
  function charge(u){return ramp(u,.15,.69);}
  const pulse=(u,a,b)=>Math.sin(Math.PI*ramp(u,a,b));
  function exitOffset(u){
    if(reduced)return mix(-1,1,ease(u));
    switch(exitStyle){
      case 'peek':   // Eyes out, hold, duck, then commit.
        return -1+1.31*ramp(u,0,.28)-.53*ramp(u,.47,.61)+1.22*ramp(u,.66,1);
      case 'ribbon': return -1+.96*ramp(u,0,.36)+1.04*ramp(u,.41,1);
      case 'roll':   return -1+1.05*ramp(u,0,.40)+.95*ramp(u,.46,1);
      case 'rocket': return -1+.66*ramp(u,0,.26)-.16*ramp(u,.28,.43)+1.5*ramp(u,.48,.92);
    }
  }
  function exitPosition(u){
    const p=poseAt(current,exitOffset(u));
    // The rolling and crawling exits slide along the drawn lip as they emerge.
    const sway=exitStyle==='ribbon'?.41*Math.sin(2*Math.PI*u):exitStyle==='roll'?.55*pulse(u,.20,.94):0;
    return plus(p,current.t,reduced?0:radius*current.scale*sway);
  }
  function takeInput(){
    if((state==='idle'||state==='return')&&queue[0]?.role==='entry') beginEntry();
    else if(state==='inside'&&queue[0]?.role==='exit') beginExit();
  }
  function commit(samples) {
    const g={samples,role:next,birth:time,activated:null,closed:null};
    measure(g);
    const xs=g.line.map(p=>p.x),ys=g.line.map(p=>p.y);
    if(g.length<19 || Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))<14){
      wrongUntil=time+1.5;refresh();return;
    }
    updateComboClock(performance.now());
    wrongUntil=0;everDrawn=true;
    gates.push(g);queue.push(g);next=next==='entry'?'exit':'entry';
    refresh();takeInput();
  }
  function update(dt){
    elapsed+=dt;
    const u=duration?limit(elapsed/duration,0,1):0;
    if(state==='anticipate'){
      const clip=clips[action], power=charge(u)*(reduced?.32:1), p=px(windupOrigin);
      const margin=Math.min(radius*actorScale,width/2,height/2);
      p.x=limit(p.x-heading.x*radius*clip.recoil*power,margin,width-margin);
      p.y=limit(p.y+radius*clip.coil*.26*power-heading.y*radius*clip.recoil*power,margin,height-margin);
      actor=unit(p);
      if(u===1){
        start={...actor};setState('approach',clip.flight);ping('approach');
        effects.burst(px(actor),Math.atan2(heading.y,heading.x),'launch');
      }
    } else if(state==='approach'){
      const from=px(start),to=poseAt(current,.80);
      const path=portalTricks.path(action,u,heading,reduced);
      const p=lerp(from,to,path.travel);
      const arc=radius*path.lift;
      // In the top margin the leap bends inward, leaving space for the flip.
      const bend=Math.min(from.y,to.y)<radius*1.55 && Math.max(from.y,to.y)<height*.35 ? 1:-1;
      const room=bend<0?p.y-radius*actorScale:height-p.y-radius*actorScale;
      p.y+=bend*Math.min(arc,Math.max(0,room));
      // Limit only the added side-step, so near-edge sequences still meet the slit.
      const margin=radius*Math.min(startScale,current.scale);
      p.x+=limit(radius*path.x,Math.min(0,margin-p.x),Math.max(0,width-margin-p.x));
      p.y+=limit(radius*path.y,Math.min(0,margin-p.y),Math.max(0,height-margin-p.y));
      // Bend the final approach along the slit normal so the dive flows through the lip.
      const join=ramp(u,.71,1),lead=.80+.64*(1-u)/.29;
      actor=unit(lerp(p,poseAt(current,lead),join));
      actorScale=mix(startScale,current.scale,ramp(u,.21,.98));
      if(u===1)setState('enter',reduced?.32:.43);
    } else if(state==='enter'){
      actorScale=current.scale;actor=unit(poseAt(current,mix(.80,-1.42,.48*u+.52*ease(u))));
      if(u===1){
        effects.burst(current.pos,Math.atan2(current.t.y,current.t.x),'entry');
        setState('inside');takeInput();
      }
    } else if(state==='exit'){
      actorScale=current.scale;actor=unit(exitPosition(u));
      if(u===1){
        exitPose=characterPose();exitPose.spin=0;completed++;combo++;
        effects.setCount(combo);effects.burst(current.pos,Math.atan2(current.t.y,current.t.x),'score');
        playComboChord();close(current);start={...actor};startScale=actorScale;current=null;
        setState('return',limit(.72+dist(px(start),px(center))/690,.75,1.55));takeInput();
      }
    } else if(state==='return'){
      const land=.72,progress=reduced?ease(u):ramp(u,0,land);
      actor=lerp(start,center,progress);actorScale=mix(startScale,1,ramp(u,0,.64));
      const margin=radius*actorScale*1.08, p=px(actor);
      if(!reduced){
        const carry=radius*startScale*.66*pulse(u,0,.52);
        p.x+=exitSide.x*carry;p.y+=exitSide.y*carry;
        const height=exitStyle==='ribbon'?.24:exitStyle==='rocket'?1.12:.65;
        p.y-=radius*(height*pulse(u,0,land)+.19*pulse(u,.77,.94));
      }
      actor=unit(point(limit(p.x,margin,width-margin),limit(p.y,margin,height-margin)));
      if(u===1){actor={...center};setState('idle');}
    }
    gates=gates.filter(g=>g.closed===null||time-g.closed<.45);
    if(wrongUntil && wrongUntil<=time){wrongUntil=0;refresh();}
  }

  function ribbon(line,open,style,opacity,phase){
    if(!line || line.length<2 || opacity<.004) return;
    ctx.save();ctx.globalAlpha=opacity;ctx.lineCap='round';ctx.lineJoin='round';
    const a=[],b=[];
    for(let i=0;i<line.length;i++){
      const p=line[i],left=line[Math.max(0,i-1)],right=line[Math.min(line.length-1,i+1)],d=dist(left,right)||1;
      const t=i/(line.length-1);
      const w=Math.pow(Math.sin(Math.PI*t),.82)*open*(1+.08*Math.sin(t*9+phase));
      const nx=(left.y-right.y)/d,ny=(right.x-left.x)/d;
      a.push(point(p.x+nx*w,p.y+ny*w));b.push(point(p.x-nx*w,p.y-ny*w));
    }
    ctx.beginPath();a.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
    for(let i=b.length-1;i>=0;i--)ctx.lineTo(b[i].x,b[i].y);ctx.closePath();
    ctx.fillStyle=style.inside;ctx.shadowColor=style.glow;ctx.shadowBlur=8+open*.55;ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=style.rim;ctx.lineWidth=2.3;ctx.stroke();
    ctx.beginPath();for(let i=0;i<a.length;i++){const p=a[i];i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}
    ctx.lineWidth=1.05;ctx.strokeStyle=style.pale;ctx.stroke();ctx.restore();
  }
  function drawGate(g){
    const active=g.activated!==null;
    const reveal=ease(limit((time-g.birth)/.15,0,1));
    const opened=active?ease(limit((time-g.activated)/.18,0,1)):0;
    const fade=g.closed===null?1:1-ease(limit((time-g.closed)/.42,0,1));
    const pulse=1+.11*Math.sin((time-g.birth)*4);
    const breadth=limit(g.length*.082,2,15);
    ribbon(g.line,(1+opened*breadth)*reveal*fade*pulse,effects.gateColor(styles[g.role]),(.65+.35*opened)*fade,time*3);
  }
  // Follow the actual drawn edge around its arc-length midpoint. Extend tangentially
  // beyond the lips so short gates and folded strokes have a stable clipping side.
  function clipGate(g){
    const {line,mid,t,pos,side}=g;
    const proj=p=>(p.x-pos.x)*t.x+(p.y-pos.y)*t.y;
    let lo=mid,hi=mid;
    while(lo>0 && proj(line[lo-1])<proj(line[lo])-.001)lo--;
    while(hi<line.length-1 && proj(line[hi+1])>proj(line[hi])+.001)hi++;
    const far=3*Math.hypot(width,height);
    const begin=plus(line[lo],t,-far),end=plus(line[hi],t,far);
    ctx.beginPath();ctx.moveTo(begin.x,begin.y);
    for(let i=lo;i<=hi;i++)ctx.lineTo(line[i].x,line[i].y);
    ctx.lineTo(end.x,end.y);ctx.lineTo(end.x+side.x*far,end.y+side.y*far);
    ctx.lineTo(begin.x+side.x*far,begin.y+side.y*far);ctx.closePath();ctx.clip();
  }
  function characterPose(){
    const pose=rest(), u=duration?limit(elapsed/duration,0,1):0;
    const breathing=reduced?0:Math.sin(time*2.1);
    const blink=reduced?0:Math.max(0,1-Math.abs((time+1.4)%3.85-.13)/.12);
    pose.breath=breathing;pose.blink=blink;
    if(state==='idle'){
      pose.ground=1;
      if(!reduced){
        const cycle=elapsed%7.2;
        const glance=pulse(cycle,1.0,2.16)-.85*pulse(cycle,2.05,3.34);
        const wiggle=pulse(cycle,4.44,5.53)*Math.sin((cycle-4.44)*7.9);
        pose.look=.86*glance;pose.yaw+=.32*glance;
        pose.bend=.21*glance+.45*wiggle;pose.roll=.105*wiggle;
        pose.squash=.13*pulse(cycle,4.22,4.71)-.075*pulse(cycle,4.73,5.12);
      }
      return pose;
    }
    if(state==='return'){
      pose.ground=ramp(u,.55,.72);
      const moving=blended(exitPose||pose,pose,ramp(u,0,.44));
      if(!reduced){
        const impact=pulse(u,.66,.79),rebound=pulse(u,.78,.89),settle=pulse(u,.87,.99);
        const side=Math.abs(exitSide.x)>.16?exitSide.x:(start.x<.5?1:-1);
        moving.squash+=.45*impact-.16*rebound+.10*settle;
        moving.bend+=side*(.38*pulse(u,.05,.58)-.64*impact+.32*rebound);
        moving.roll+=side*.19*pulse(u,.03,.67);
        moving.blink=Math.max(moving.blink,.86*impact);
      }
      return moving;
    }
    if(state==='exit'){
      const side=current.side,hand=current.t.x<0?-1:1;
      pose.blink=0;pose.breath=0;
      if(reduced){pose.look=side.x*(1-u);pose.reach=.32*u;return pose;}
      const pop=ramp(u,.55,.95);
      pose.roll=exitRoll*(1-pop);pose.yaw=.28*side.x*(1-pop);
      pose.reach=.82*pop;pose.tuck=.40*(1-pop);pose.look=side.x;
      switch(exitStyle){
        case 'peek':
          pose.look+=hand*(.92*ramp(u,.22,.32)-1.65*ramp(u,.36,.48)+.73*ramp(u,.56,.69));
          pose.bend=hand*(.35*pulse(u,.21,.55)-.49*pulse(u,.55,.86));
          pose.squash=.31*pulse(u,.45,.69)-.18*pulse(u,.69,.96);
          pose.blink=.83*pulse(u,.49,.59);break;
        case 'ribbon':
          pose.bend=hand*.95*Math.sin(2*Math.PI*u);
          pose.squash=.26*pulse(u,.09,.47);pose.smear=.70*pulse(u,.39,.90);
          pose.roll+=hand*.75*pulse(u,.25,.90);break;
        case 'roll':
          pose.axisX=.12;pose.axisY=.16;pose.axisZ=1;
          pose.spin=-hand*2*Math.PI*ramp(u,.33,.94);
          pose.squash=.40*pulse(u,.16,.54);pose.bend=hand*.55*pulse(u,.51,.87);break;
        case 'rocket': {
          const shoot=pulse(u,.43,.94);
          pose.squash=.41*pulse(u,.18,.52);pose.smear=1.02*shoot;
          pose.roll=mix(pose.roll,Math.atan2(side.x,side.y),shoot);
          pose.blink=.71*pulse(u,.26,.42);break;
        }
      }
      return pose;
    }
    const clip=clips[action], strength=reduced?.28:1;
    pose.breath=0;pose.blink=0;pose.look=heading.x;
    pose.yaw=.63*heading.x;
    if(state==='anticipate'){
      const c=charge(u);
      pose.ground=1;pose.squash=clip.coil*c*strength;
      pose.bend=heading.x*(.29*ramp(u,0,.30)-.67*c)*strength;
      pose.look=heading.x*(1+.24*pulse(u,0,.48));
      pose.roll=heading.x*.21*c*strength;
      pose.pitch=.05+.18*c*strength;pose.tuck=.66*c;pose.reach=0;
      return blended(entryPose,pose,ramp(u,0,.25));
    }
    const diveRoll=entryRoll*(reduced?.12:1);
    if(state==='approach'){
      const spring=action==='catapult'?1-ramp(u,.22,.40):1-ramp(u,0,.19), airborne=Math.sin(Math.PI*u);
      const settle=ramp(u,.57,1);
      pose.ground=spring;pose.bend=heading.x*(-.38*spring+.43*pulse(u,.10,.55))*strength;
      pose.smear=.32*ramp(u,.67,1)*strength;
      pose.squash=clip.coil*spring*strength-.22*Math.sin(Math.PI*ramp(u,0,.46))*strength;
      pose.tuck=mix(.66,.48,1-spring)+.41*airborne;
      pose.pitch=.05+.18*spring*strength+.22*airborne*strength;
      pose.reach=(1-spring)*(.73-.46*airborne);
      pose.roll=heading.x*.21*spring*strength+diveRoll*settle-heading.x*.36*airborne*strength;
      portalTricks.pose(action,pose,u,heading,reduced);
      return pose;
    }
    pose.smear=(.32+.59*pulse(u,0,.77)-.32*ramp(u,.70,1))*strength;
    pose.bend=-heading.x*.36*pulse(u,.1,.86)*strength;
    pose.roll=diveRoll;pose.tuck=.48+.34*ramp(u,0,.62);
    pose.reach=.73*(1-ramp(u,0,.7));pose.pitch=.05;
    return pose;
  }

  function drawActor(){
    if(state==='inside')return;
    const u=duration?limit(elapsed/duration,0,1):0;
    const crossing=state==='enter'||state==='exit';
    const p=px(actor),r=radius*actorScale;
    const bob=reduced?0:Math.sin(time*2.1)*2.7*(state==='idle'?1:state==='return'?ramp(u,0,.65):0);
    const shadowFade = state==='idle'||state==='anticipate'?1:state==='approach'?1-ramp(u,0,.57):state==='return'?ease(u):0;
    if(shadowFade>.005){
      const groundY=state==='return'?mix(px(start).y,height*.5,reduced?ease(u):ramp(u,0,.72)):p.y;
      ctx.save();ctx.translate(p.x,groundY+r*.77);ctx.scale(r*.81,r*.14);
      const s=ctx.createRadialGradient(0,0,0,0,0,1);
      s.addColorStop(0,'rgba(62,38,94,'+(.19*shadowFade)+')');s.addColorStop(.56,'rgba(71,46,99,'+(.10*shadowFade)+')');s.addColorStop(1,'rgba(60,37,91,0)');
      ctx.fillStyle=s;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    ctx.save();if(crossing)clipGate(current);
    effects.aura(p,r,state,time);
    const frame=paintCharacter(time,characterPose());
    const extent=r*1.917*(frame.characterView||1.66);
    ctx.drawImage(frame,p.x-extent/2,p.y-extent/2+bob,extent,extent);
    if(state==='approach')effects.rememberPose(frame,p.x,p.y+bob,extent,time);
    ctx.restore();
  }
  function drawStroke(){
    if(!stroke||stroke.length<2)return;
    const c=styles[next], pts=stroke.map(px);
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=c.ink;ctx.lineWidth=3.1;ctx.shadowColor=c.glow;ctx.shadowBlur=6;
    ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();
    const tip=pts[pts.length-1];ctx.fillStyle=c.pale;ctx.beginPath();ctx.arc(tip.x,tip.y,3.4,0,2*Math.PI);ctx.fill();ctx.restore();
  }
  function drawGuide(){
    if(everDrawn||stroke||cursor||height<180)return;
    const k=limit(Math.min(width/850,height/440),.52,1);
    const x=width*.5+radius*(width<520?1.18:1.45), y=height*.5-radius*1.27;
    const phase=reduced?.88:limit((guideAge%4.6-.4)/1.35,0,1);
    const path=t=>point(x+(t*80)*k,y+(8*Math.sin(t*4.1)-t*23)*k);
    ctx.save();ctx.lineWidth=2.4*k;ctx.lineCap='round';ctx.setLineDash([.7*k,6.8*k]);ctx.strokeStyle='#c0acd9';
    ctx.beginPath();for(let i=0;i<=30;i++){const p=path(i/30);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}ctx.stroke();
    ctx.setLineDash([]);ctx.strokeStyle='#a184cb';ctx.beginPath();
    for(let i=0;i<=30;i++){const p=path(phase*i/30);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}ctx.stroke();
    const tip=path(phase);ctx.translate(tip.x+2,tip.y-2);ctx.scale(k,k);ctx.rotate(.60);
    ctx.lineWidth=1.6;ctx.strokeStyle='#8b70ad';ctx.fillStyle='#eee5fa';
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-4,-7);ctx.lineTo(-4,-22);ctx.quadraticCurveTo(-4,-25,-1,-25);ctx.lineTo(1,-25);ctx.quadraticCurveTo(4,-25,4,-22);ctx.lineTo(4,-7);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(-4,-7);ctx.lineTo(4,-7);ctx.moveTo(-4,-20);ctx.lineTo(4,-20);ctx.stroke();ctx.restore();
  }
  function render(now){
    const dt=lastTime===null?0:Math.min((now-lastTime)/1000,.05);
    lastTime=now;time+=dt;guideAge+=dt;
    update(dt);updateComboClock(performance.now());
    effects.tick(dt,px(actor),state==='approach'||state==='return',actorScale);
    ctx.clearRect(0,0,width,height);effects.drawWorld(time);effects.drawTrail(time);effects.drawRings();
    gates.forEach(drawGate);drawGuide();drawActor();effects.drawFront();drawStroke();
    if(cursor){const p=px(cursor);ctx.save();ctx.strokeStyle=styles[next].ink;ctx.setLineDash([3,3]);ctx.strokeRect(p.x-23,p.y-10,46,20);ctx.restore();}
    requestAnimationFrame(render);
  }

  function eventPoint(e,rect){
    return point(limit((e.clientX-rect.left)/rect.width,0,1),limit((e.clientY-rect.top)/rect.height,0,1));
  }
  function collect(e){
    const rect=board.getBoundingClientRect();
    const events=(e.getCoalescedEvents?.()||[]).concat(e);
    for(const item of events){
      const p=eventPoint(item,rect);
      const d=stroke.length?dist(px(p),px(stroke[stroke.length-1])):0;
      if(stroke.length&&d<2)continue;
      stroke.push(p);strokeDistance+=d;
      const pos=px(p);
      if(!strokeBounds)strokeBounds={x0:pos.x,x1:pos.x,y0:pos.y,y1:pos.y};
      strokeBounds.x0=Math.min(strokeBounds.x0,pos.x);strokeBounds.x1=Math.max(strokeBounds.x1,pos.x);
      strokeBounds.y0=Math.min(strokeBounds.y0,pos.y);strokeBounds.y1=Math.max(strokeBounds.y1,pos.y);
      if(idleDeadline!==null && performance.now()<idleDeadline && strokeDistance>=19 &&
        Math.hypot(strokeBounds.x1-strokeBounds.x0,strokeBounds.y1-strokeBounds.y0)>=14)strokeProtectsCombo=true;
    }
  }
  board.addEventListener('pointerdown',e=>{
    if(pointer!==null||!e.isPrimary||e.button!==0)return;
    e.preventDefault();cursor=null;pointer=e.pointerId;stroke=[];strokeDistance=0;strokeBounds=null;strokeProtectsCombo=false;
    board.setPointerCapture(pointer);collect(e);
  });
  board.addEventListener('pointermove',e=>{if(e.pointerId===pointer)collect(e);});
  board.addEventListener('pointerup',e=>{
    if(e.pointerId!==pointer)return;collect(e);
    const done=stroke;stroke=null;pointer=null;
    if(board.hasPointerCapture(e.pointerId))board.releasePointerCapture(e.pointerId);
    if(done.length>1)commit(done);else{wrongUntil=time+1.5;refresh();}
    strokeProtectsCombo=false;updateComboClock(performance.now());
  });
  function cancel(e){if(pointer===e.pointerId){pointer=null;stroke=null;strokeProtectsCombo=false;updateComboClock(performance.now());}}
  board.addEventListener('pointercancel',cancel);
  board.addEventListener('lostpointercapture',cancel);
  board.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(e.key)||pointer!==null)return;
    e.preventDefault();cursor??=point(.65,.45);
    if(e.key==='Enter'||e.key===' '){
      if(!e.repeat){const a=px(cursor);commit([unit(point(a.x-22,a.y+8)),unit(point(a.x+22,a.y-8))]);}return;
    }
    const p=px(cursor);p.x+=e.key==='ArrowLeft'?-22:e.key==='ArrowRight'?22:0;
    p.y+=e.key==='ArrowUp'?-22:e.key==='ArrowDown'?22:0;
    cursor=unit(point(limit(p.x,25,width-25),limit(p.y,12,height-12)));
  });
  board.addEventListener('blur',()=>cursor=null);
  board.addEventListener('contextmenu',e=>e.preventDefault());
  $('reset-button').addEventListener('click',reset);
  function playComboChord(){
    if(!sound||!audio||audio.state!=='running')return;
    const tier=effects.levelFor(combo), notes=[0,4,7,12,16].slice(0,tier);
    const root=274*Math.pow(2,([0,2,4,7,9][(combo-1)%5])/12);
    notes.forEach((step,i)=>{
      const at=audio.currentTime+i*.065,voice=audio.createOscillator(),gain=audio.createGain();
      voice.type=i===0?'triangle':'sine';voice.frequency.value=root*2**(step/12);
      gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.047/Math.sqrt(notes.length),at+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,at+.29);voice.connect(gain);gain.connect(audio.destination);
      voice.start(at);voice.stop(at+.31);
    });
  }
  function ping(kind){
    if(!sound||!audio||audio.state!=='running')return;
    const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
    const entry=kind==='approach';osc.type='sine';osc.frequency.setValueAtTime(entry?480:330,t);
    osc.frequency.exponentialRampToValueAtTime(entry?260:660,t+.18);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.07,t+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.23);
    osc.connect(gain);gain.connect(audio.destination);osc.start(t);osc.stop(t+.25);
  }
  $('sound').addEventListener('click',async()=>{
    const button=$('sound');
    if(!sound){
      try{const Audio=window.AudioContext||window.webkitAudioContext;audio??=new Audio();await audio.resume();}
      catch(_){return;}
    }
    sound=!sound;button.setAttribute('aria-pressed',String(sound));
    button.title=sound?'音をオフにする':'音をオンにする';button.setAttribute('aria-label',button.title);
    button.querySelector('use').setAttribute('href',sound?'#sound-on':'#sound-off');
    if(sound)ping('exit');
  });
  new ResizeObserver(resize).observe(board);
  document.addEventListener('visibilitychange',()=>{lastTime=null;});
  resize();reset();requestAnimationFrame(render);
})();

(() => {
  'use strict';
  const board = document.querySelector('#board'), ctx = board.getContext('2d');
  const $ = id => document.getElementById(id);
  const center = {x:.5,y:.5};
  const styles = {
    entry:{ink:'#9d82cc',rim:'#9d8fb9',inside:'#191321',glow:'#ac8bd6',pale:'#f8e5ff'},
    exit:{ink:'#408e80',rim:'#86b3a7',inside:'#112626',glow:'#70b0a7',pale:'#d7fff3'}
  };
  const limit = (n,a,b)=>Math.max(a,Math.min(b,n));
  const mix = (a,b,t)=>a+(b-a)*t;
  const ease = t=>t*t*(3-2*t);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paintCharacter = createCharacterPainter();
  const clips=portalTricks.moves;
  const moveIndex=[0,0,0];
  const effects=createComboEffects(ctx,reduced);
  const powers=effects.powers;
  const elementAudio=createElementAudio();
  const idleLimit=5000;
  let combo=0,activeMode=null,idleDeadline=null,strokeDeadline=null,idleTimer=null,hiddenSince=null;
  const clockOrigin=performance.now()-Date.now();
  const clockNow=()=>Math.max(performance.now(),Date.now()+clockOrigin);
  let strokeDistance=0,strokeBounds=null;
  const ramp=(t,a,b)=>ease(limit((t-a)/(b-a),0,1));
  let action,heading,entryRoll,exitRoll;
  let entryPose,exitPose,exitSide;
  let trip=null,motion=portalTricks.neutral();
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
    document.body.dataset.heat=String(effects.levelFor(combo));
    document.body.dataset.next=next;
    for (const el of document.querySelectorAll('.step')) el.classList.toggle('active',el.classList.contains(next));
    $('prompt').textContent=entry?(everDrawn?'次の入口を描こう':'入口を描いてみよう'):'出口を描いてみよう';
    $('detail').textContent=wrongUntil>time?'もう少し長く、すっと線を引いてね。':entry?(combo>0?'続けて描くと、スライムの力が育つよ。':completed?'近くや遠くに線を引いて、動きを見てみてね。':'好きな場所に、指やマウスで線を引いてね。'):'出てきてほしい場所に、もう一本線を引いてね。';
  }
  function cancelClock(){
    if(idleTimer!==null)clearTimeout(idleTimer);
    idleTimer=null;idleDeadline=null;strokeDeadline=null;
  }
  function coolDown(){
    cancelClock();combo=0;activeMode=null;effects.reset();elementAudio.stop();
    for(const g of gates){g.mode=null;g.element=0;g.litAt=null;}
    refresh();
  }
  function updateComboClock(now){
    if(idleDeadline!==null&&now>=Math.max(idleDeadline,strokeDeadline||0))coolDown();
  }
  function wakeClock(){
    idleTimer=null;const now=clockNow();
    updateComboClock(now);
    if(idleDeadline!==null)idleTimer=setTimeout(wakeClock,Math.max(1,Math.ceil(Math.max(idleDeadline,strokeDeadline||0)-now)));
  }
  function setState(value,seconds=0) {
    state=value;elapsed=0;duration=seconds;cancelClock();
    if(combo>0&&(state==='idle'||state==='inside')){
      idleDeadline=clockNow()+idleLimit;
      idleTimer=setTimeout(wakeClock,idleLimit);
    }
    refresh();
  }
  function reset() {
    if(pointer!==null && board.hasPointerCapture(pointer)) board.releasePointerCapture(pointer);
    pointer=null;stroke=null;cursor=null;everDrawn=false;wrongUntil=0;guideAge=0;
    moveIndex.fill(0);effects.reset();elementAudio.stop();combo=0;activeMode=null;
    action=null;trip=null;motion=portalTricks.neutral();entryPose=exitPose=null;actorScale=startScale=1;queue=[];gates=[];current=null;actor={...center};completed=0;next='entry';setState('idle');
  }
  function resize() {
    const rect=board.getBoundingClientRect();
    width=Math.max(1,rect.width);height=Math.max(1,rect.height);
    radius=limit(Math.min(width*.093,height*.137),23,67);
    const ratio=Math.min(devicePixelRatio||1,2);
    board.width=Math.round(width*ratio);board.height=Math.round(height*ratio);
    ctx.setTransform(board.width/width,0,0,board.height/height,0,0);
    effects.resize(width,height,radius);
    if(gates)for(const g of gates)measure(g);
    if(trip&&(state==='approach'||state==='return')){
      const at=motion.index,phase=motion.phase;
      trip=makeTrip(state==='return');duration=trip.plan.duration;
      const part=trip.plan.parts[Math.min(at,trip.plan.parts.length-1)];
      elapsed=part.start+part.duration*phase;
      placeOnTrip();
    }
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
    current.element=effects.levelFor(combo);
    activeMode=current.mode=portalElements.forCount(combo);effects.setMode(activeMode);
    entryPose=previousPose;
    trip=null;motion=portalTricks.neutral();
    const breathTime=current.mode?.castTime||0;
    setState('anticipate',(clips[action].windup+breathTime)*(reduced?.72:1));
  }
  function beginExit(){
    const source=current;
    close(source);selectGate(queue.shift());
    current.element=source.element;current.mode=source.mode;current.seed=source.seed;
    current.litAt=source.litAt===null?null:time;
    actor=unit(poseAt(current,-1));actorScale=current.scale;
    exitSide={...current.side};exitStyle=exits[completed%exits.length];
    exitRoll=Math.atan2(-exitSide.x,-exitSide.y);
    setState('exit',reduced?.52:exitLength[exitStyle]);ping('exit');
  }
  // The eyes lead, mass loads onto the floor, then the body extends against it.
  function charge(u){return ramp(u,.22,.68)*(1-ramp(u,.79,1));}
  const pulse=(u,a,b)=>Math.sin(Math.PI*ramp(u,a,b));
  function makeTrip(home){
    const from=px(start),to=home?px(center):poseAt(current,.88);
    const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy)||1;
    const normal=point(-dy/length,dx/length);
    const scale=home?1:Math.min(startScale,current.scale);
    function waypoint(progress,lane){
      const p=lerp(from,to,progress);
      // Limit only the lateral offset at each foothold, before solving the jump.
      const r=radius*scale*.86;
      return point(p.x+limit(normal.x*lane*radius,Math.min(0,r-p.x),Math.max(0,width-r-p.x)),
                   p.y+limit(normal.y*lane*radius,Math.min(0,r-p.y),Math.max(0,height-r-p.y)));
    }
    function clearance(a,b,sa,sb){
      const room=p=>Math.max(0,p.y/radius-1.14*Math.max(startScale,home?1:current.scale));
      // Exact maximum height of an arc below the top edge for sloped endpoints.
      return (Math.sqrt(room(waypoint(a,sa)))+Math.sqrt(room(waypoint(b,sb))))**2/4;
    }
    const homeHeight={peek:1.12,ribbon:.68,roll:.95,rocket:1.52};
    const first=home?homeHeight[exitStyle]*(.68+.32*limit(length/(3*radius),0,1)):0;
    const clip=home?{heights:[first,first*.14],stops:[.90,1],pause:.133,settle:.24}:clips[action];
    const plan=portalTricks.plan(clip,clearance,scale,reduced);
    for(const segment of plan.parts){
      segment.a=waypoint(segment.from,segment.sideFrom);
      segment.b=waypoint(segment.to,segment.sideTo);
    }
    return {plan,home,dir:point(dx/length,dy/length)};
  }
  function placeOnTrip(){
    motion=portalTricks.sample(trip.plan,elapsed,trip.home?'return':action);
    const seg=trip.plan.parts[motion.index];
    const pathFraction=seg.to!==seg.from?(motion.travel-seg.from)/(seg.to-seg.from):0;
    const ground=lerp(seg.a,seg.b,pathFraction);
    ground.y-=motion.lift*radius;actor=unit(ground);
    actorScale=mix(startScale,trip.home?1:current.scale,motion.travel);
  }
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
    const feetDown=state==='return'&&motion.kind==='contact'&&motion.phase>=.32;
    if((state==='idle'||feetDown)&&queue[0]?.role==='entry')beginEntry();
    else if(state==='inside'&&queue[0]?.role==='exit') beginExit();
  }
  function commit(samples) {
    const g={samples,role:next,birth:time,activated:null,closed:null,element:0,mode:null,seed:(time*1.71+completed*.37)%19,litAt:null};
    measure(g);
    const xs=g.line.map(p=>p.x),ys=g.line.map(p=>p.y);
    if(g.length<19 || Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))<14){
      wrongUntil=time+1.5;refresh();return;
    }
    updateComboClock(clockNow());
    wrongUntil=0;everDrawn=true;
    gates.push(g);queue.push(g);next=next==='entry'?'exit':'entry';
    refresh();takeInput();
  }
  function update(dt){
    elapsed+=dt;
    const u=duration?limit(elapsed/duration,0,1):0;
    if(state==='anticipate'){
      // The base stays planted through the entire wind-up.
      actor={...start};
      if(current.mode&&current.litAt===null&&u>=current.mode.contact){
        current.litAt=time;
        if(sound)elementAudio.play(audio,current.mode.id);
      }
      if(u===1){
        start={...actor};trip=makeTrip(false);setState('approach',trip.plan.duration);
        placeOnTrip();ping('approach');effects.burst(px(actor),Math.atan2(heading.y,heading.x),'launch');
      }
    } else if(state==='approach'){
      placeOnTrip();
      if(u===1){
        entryPose=characterPose();entryPose.spin=0;trip=null;motion=portalTricks.neutral();
        setState('enter',reduced?.30:.37);
      }
    } else if(state==='enter'){
      actorScale=current.scale;actor=unit(poseAt(current,mix(.88,-1.42,ease(u))));
      if(u===1){
        effects.burst(current.pos,Math.atan2(current.t.y,current.t.x),'entry');
        setState('inside');takeInput();
      }
    } else if(state==='exit'){
      actorScale=current.scale;actor=unit(exitPosition(u));
      if(u===1){
        exitPose=characterPose();exitPose.spin=0;completed++;combo++;
        activeMode=current.mode||portalElements.forCount(combo);effects.setMode(activeMode);
        effects.setCount(combo);effects.burst(current.pos,Math.atan2(current.t.y,current.t.x),'score');
        playComboChord();close(current);start={...actor};startScale=actorScale;current=null;
        trip=makeTrip(true);setState('return',trip.plan.duration);placeOnTrip();
      }
    } else if(state==='return'){
      placeOnTrip();
      if(u===1){
        trip=null;motion=portalTricks.neutral();actor={...center};setState('idle');
      }
      takeInput();
    }
    gates=gates.filter(g=>g.closed===null||time-g.closed<.45);
    if(wrongUntil && wrongUntil<=time){wrongUntil=0;refresh();}
  }

  function ribbon(g,open,style,opacity,heat){
    const line=g.line,phase=time*3;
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
    function outline(){
      ctx.beginPath();a.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
      for(let i=b.length-1;i>=0;i--)ctx.lineTo(b[i].x,b[i].y);
      ctx.closePath();
    }
    outline();ctx.fillStyle=style.inside;ctx.shadowColor='rgba(12,13,10,.83)';
    ctx.shadowBlur=4+open*.28;ctx.shadowOffsetY=2;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.save();ctx.clip();
    const pic=window.sukimaGlade;
    if(open>1.7&&pic?.complete&&pic.naturalWidth){
      // Turn the lip into a window onto a distant patch of the same habitat.
      // The displacement is stable as the player turns or reverses the stroke.
      const sx=pic.naturalWidth,sy=pic.naturalHeight;
      const zoom=Math.max(width/sx,height/sy)*1.45,dw=sx*zoom,dh=sy*zoom;
      ctx.save();ctx.translate(g.pos.x,g.pos.y);
      ctx.scale(-1,1);ctx.drawImage(pic,-dw*(g.role==='entry'?.28:.71),-dh*.29,dw,dh);
      ctx.restore();ctx.fillStyle=g.role==='entry'?'rgba(22,16,41,.56)':'rgba(10,37,37,.54)';
      ctx.fill();
    }
    const normal=g.normal;
    const hollow=ctx.createLinearGradient(g.pos.x-normal.x*open,g.pos.y-normal.y*open,
      g.pos.x+normal.x*open+.001,g.pos.y+normal.y*open);
    hollow.addColorStop(0,'rgba(5,4,11,.88)');hollow.addColorStop(.37,'rgba(10,9,18,.18)');
    hollow.addColorStop(.66,'rgba(10,9,18,.05)');hollow.addColorStop(1,'rgba(9,8,16,.72)');
    ctx.fillStyle=hollow;ctx.fill();
    if(heat>0)powers.interior(a,b,g,time,heat);
    ctx.restore();outline();
    ctx.shadowColor=style.glow;ctx.shadowBlur=3+open*.22;ctx.lineWidth=1.65;ctx.strokeStyle=style.rim;ctx.stroke();ctx.shadowBlur=0;
    const lipLight=ctx.createLinearGradient(line[0].x,line[0].y,line.at(-1).x+.01,line.at(-1).y);
    lipLight.addColorStop(0,style.rim+'80');lipLight.addColorStop(.21,style.pale);lipLight.addColorStop(.48,style.rim+'44');
    lipLight.addColorStop(.72,style.pale);lipLight.addColorStop(1,style.rim+'88');
    const bright=normal.x*(-.55)+normal.y*(-.84)>0?a:b;
    ctx.beginPath();bright.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
    ctx.lineWidth=.8;ctx.strokeStyle=lipLight;ctx.stroke();ctx.restore();
  }
  function drawGate(g){
    const active=g.activated!==null;
    const reveal=ease(limit((time-g.birth)/.15,0,1));
    const opened=active?ease(limit((time-g.activated)/.18,0,1)):0;
    const fade=g.closed===null?1:1-ease(limit((time-g.closed)/.42,0,1));
    const pulse=1+.11*Math.sin((time-g.birth)*4);
    const heat=g.litAt===null?0:ramp(time-g.litAt,0,.16);
    const breadth=limit(g.length*.082,2,15)+heat*Math.min(g.length*.071,radius*.30)*(1+.08*g.element);
    const color=effects.gateColor(styles[g.role],g.mode,heat);
    if(heat>0)powers.groundLight(g,radius*g.scale,heat*fade);
    ribbon(g,(1+opened*breadth)*reveal*fade*pulse,color,(.65+.35*opened)*fade,heat);
    if(current===g&&state==='exit'&&heat>0)powers.vent(g,radius*g.scale,elapsed/duration,time);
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
  function travellingPose(pose){
    const m=motion,home=trip.home,dir=trip.dir,k=reduced?.25:1;
    const air=m.kind==='air',last=m.index===trip.plan.parts.length-1;
    const airborne=air?Math.sin(Math.PI*m.phase):0;
    const rising=air?limit(-m.speed/8,0,1):0,falling=air?limit(m.speed/9,0,1):0;
    pose.breath=0;pose.ground=air?0:1;
    pose.look=dir.x*(home?.78:1);
    pose.yaw+=.27*dir.x;
    pose.roll=-dir.x*.19*airborne*k;
    pose.squash=m.press-(.15*rising+.095*falling)*k;
    pose.reach=(.24*rising+.15*falling)*k;
    pose.tuck=.25*airborne*k;
    pose.bend=dir.x*(.24*rising-.24*falling+.88*m.press)*k;
    pose.blink=Math.max(m.press*1.85,last&&home?.45*pulse(m.phase,.24,.67):0);
    if(!home)portalTricks.pose(action,pose,m,dir,reduced);
    if(home&&queue[0]?.role==='entry'){
      const gate=queue[0],target=limit((gate.pos.x-px(actor).x)/(radius*1.5),-1,1);
      pose.look=mix(pose.look,target,ramp(time-gate.birth,0,.16));
    }
    // Ease in from the exact planted takeoff pose and ease out after contact.
    if(home&&m.index===0)return blended(exitPose,pose,ramp(elapsed,0,.095));
    if(home&&last)return blended(pose,{...rest(),ground:1},ramp(m.phase,.45,1));
    return pose;
  }
  function characterPose(){
    const pose=rest(), u=duration?limit(elapsed/duration,0,1):0;
    const breathing=reduced?0:Math.sin(time*2.1);
    const blink=reduced?0:Math.max(0,1-Math.abs((time+1.4)%3.85-.13)/.12);
    pose.breath=breathing;pose.blink=blink;
    if(state==='idle'){
      pose.ground=1;
      if(!reduced){
        // Quiet enough to read the single curious tilt; the eyes arrive first.
        const cycle=elapsed%6.4;
        const look=ramp(cycle,1.02,1.23)*(1-ramp(cycle,2.38,2.84));
        const tilt=ramp(cycle,1.16,1.80)*(1-ramp(cycle,2.32,2.93));
        const hand=Math.floor(elapsed/6.4)%2===0?1:-1;
        pose.look=.82*look*hand;pose.yaw+=.22*tilt*hand;
        pose.roll=-.12*tilt*hand;pose.bend=.27*tilt*hand;
      }
      return pose;
    }
    if(state==='approach'||state==='return')return travellingPose(pose);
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
      // The rim supports the last squeeze before the return jump.
      const brace=ramp(u,.84,.91)*(1-ramp(u,.94,1));
      pose.squash+=.18*brace;pose.bend+=.17*side.x*brace;
      pose.ground=ramp(u,.83,.96);pose.smear*=.45;
      return pose;
    }
    const clip=clips[action], strength=reduced?.28:1;
    pose.breath=0;pose.blink=0;pose.look=heading.x;
    pose.yaw=.63*heading.x;
    if(state==='anticipate'){
      const c=charge(u);
      const focus=ramp(u,0,.27),turn=ramp(u,.15,.54);
      pose.ground=1;pose.squash=(clip.coil*c-.12*ramp(u,.82,1))*strength;
      pose.look=heading.x*focus;
      pose.yaw=mix(entryPose.yaw,.48*heading.x,turn);
      pose.roll=-heading.x*.11*turn*strength;pose.bend=heading.x*(.19*turn-.35*c)*strength;
      pose.pitch=.05+.10*c*strength;pose.tuck=.30*c;
      return blended(entryPose,pose,ramp(u,0,.20));
    }
    const dive=ramp(u,0,.65);
    pose.ground=1-dive;pose.roll=entryRoll*dive*strength;
    pose.smear=.45*pulse(u,.14,.93)*strength;pose.reach=.47*dive;
    pose.bend=-heading.x*.25*pulse(u,.05,.88)*strength;
    return blended(entryPose,pose,ramp(u,0,.39));
  }

  function drawActor(){
    if(state==='inside')return;
    const u=duration?limit(elapsed/duration,0,1):0;
    const crossing=state==='enter'||state==='exit';
    const p=px(actor),r=radius*actorScale;
    const z=motion.lift*radius;
    const separation=z/Math.max(1,r);
    const shadowFade=state==='enter'?1-ramp(u,0,.58):state==='exit'?ramp(exitOffset(u),.18,1):1;
    if(shadowFade>.005){
      // The upper-left sky window casts a soft shadow away from the key.
      // A separate contact patch disappears as soon as the gel leaves the rock.
      const footY=p.y+z+r*.69,spread=1+.27*separation;
      function shade(x,y,rx,ry,opacity){
        ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
        const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
        shadow.addColorStop(0,'rgba(18,21,17,'+opacity+')');
        shadow.addColorStop(.48,'rgba(19,20,18,'+opacity*.58+')');
        shadow.addColorStop(1,'rgba(18,21,17,0)');
        ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
      shade(p.x+r*.29+z*.28,footY+r*.07+z*.11,r*1.24*spread,r*.32*spread,.48*shadowFade/(1+.54*separation));
      if(separation<.42){
        const contact=shadowFade*(1-separation/.42);
        shade(p.x,footY-r*.015,r*.74,r*.105,.79*contact);
        ctx.save();ctx.translate(p.x+r*.24,footY+r*.035);ctx.scale(r*.70,r*.14);
        ctx.globalCompositeOperation='screen';ctx.globalAlpha=contact*.32;
        const caustic=ctx.createRadialGradient(0,0,0,0,0,1);
        const tint=activeMode?.light||'#8ad9aa';
        caustic.addColorStop(0,tint+'12');caustic.addColorStop(.56,tint+'75');caustic.addColorStop(1,tint+'00');
        ctx.fillStyle=caustic;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
    }
    ctx.save();if(crossing)clipGate(current);
    const pose=characterPose(),tier=effects.levelFor(combo);
    pose.power=tier;pose.elementTint=activeMode?.rgb||null;
    pose.underlay={x:p.x/width,y:p.y/height,spanX:r/width,spanY:r/height,aspect:width/height};
    const blowing=state==='anticipate'&&current.mode;
    pose.blow=blowing?ramp(u,.06,.23)*(1-ramp(u,.68,.92)):0;
    const spill=current?.litAt!=null?Math.exp(-dist(p,current.pos)/Math.max(1,r*1.9)):0;
    pose.firelight=Math.max(blowing?powers.emission(activeMode,u):0,spill*.68);
    pose.fireSide=current?limit((current.pos.x-p.x)/Math.max(r,1),-1,1):0;
    if(blowing){
      // The same soft rig can brace for a wave, shiver in a squall or lift
      // its chin to release a gentle swarm without moving the contact point.
      const load=pulse(u,.13,.84)*(reduced?.30:1),mode=current.mode.id;
      if(mode==='blizzard'){pose.roll+=.075*Math.sin(24*u)*load;pose.squash+=.10*load;}
      if(mode==='thunder'){pose.squash+=.20*load-.17*pulse(u,.41,.55);pose.blink+=.58*pulse(u,.43,.63);}
      if(mode==='surf'||mode==='sand'){pose.squash+=.15*load;pose.bend-=heading.x*.16*load;}
      if(mode==='aurora'||mode==='fireflies'||mode==='petals'){pose.reach+=.20*load;pose.pitch-=.18*load;pose.roll+=.075*load;}
      if(mode==='frost'){pose.blink+=.27*load;pose.tuck+=.18*load;}
      if(mode==='meteor'){pose.reach+=.25*load;pose.bend-=heading.x*.20*load;}
    }
    if(pose.blow){
      pose.yaw=mix(pose.yaw,heading.x*.95,pose.blow);
      pose.pitch=mix(pose.pitch,heading.y*.50,pose.blow);
      pose.bend-=heading.x*.14*powers.emission(activeMode,u);
    }
    const frame=paintCharacter(time,pose);
    const project=v=>point(p.x+v.x*r*.9585,p.y-v.y*r*.9585);
    let mouth=p;
    if(frame.anchors){
      const {left,right,crest}=frame.anchors;
      mouth=project(frame.anchors.mouth);
      if(tier>=2)powers.mantle({left:project(left),right:project(right),crest:project(crest)},r,time,tier,activeMode);
    }
    const extent=r*1.917*(frame.characterView||1.66);
    ctx.drawImage(frame,p.x-extent/2,p.y-extent/2,extent,extent);
    if(blowing)powers.cast(mouth,current.pos,r,u,time,current);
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
    const age=guideAge%6.2;
    if(!reduced&&(age<1.25||age>3.80))return;
    const phase=reduced?.86:ramp(age,1.25,2.85);
    const path=t=>point(x+t*80*k,y+(8*Math.sin(t*4.1)-t*23)*k);
    ctx.save();ctx.globalAlpha=reduced?.45:.73*(1-ramp(age,2.98,3.80));
    ctx.globalCompositeOperation='screen';ctx.lineWidth=1.3*k;ctx.lineCap='round';
    ctx.strokeStyle='#d8c9e5';ctx.shadowColor='#bb91e6';ctx.shadowBlur=3*k;ctx.beginPath();
    for(let i=0;i<=24;i++){const p=path(phase*i/24);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}
    ctx.stroke();
    const tip=path(phase);
    const glint=ctx.createRadialGradient(tip.x,tip.y,0,tip.x,tip.y,5*k);
    glint.addColorStop(0,'#fff7e9');glint.addColorStop(.2,'#eddbf8');glint.addColorStop(1,'rgba(206,175,232,0)');
    ctx.fillStyle=glint;ctx.fillRect(tip.x-5*k,tip.y-5*k,10*k,10*k);ctx.restore();
  }
  function render(now){
    updateComboClock(clockNow());
    const dt=lastTime===null?0:limit((now-lastTime)/1000,0,.12);
    lastTime=now;time+=dt;guideAge+=dt;
    // Carry leftover time through takeoff / landing even on a slow display.
    let remaining=dt;
    while(remaining>1e-8){
      const step=duration?Math.min(remaining,Math.max(1e-8,duration-elapsed)):remaining;
      update(step);remaining-=step;
    }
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
    const now=clockNow();updateComboClock(now);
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
      if(idleDeadline!==null && strokeDistance>=19 &&
        Math.hypot(strokeBounds.x1-strokeBounds.x0,strokeBounds.y1-strokeBounds.y0)>=14)strokeDeadline=now+idleLimit;
    }
  }
  board.addEventListener('pointerdown',e=>{
    if(pointer!==null||!e.isPrimary||e.button!==0)return;
    e.preventDefault();cursor=null;pointer=e.pointerId;stroke=[];strokeDistance=0;strokeBounds=null;strokeDeadline=null;
    board.setPointerCapture(pointer);collect(e);
  });
  board.addEventListener('pointermove',e=>{if(e.pointerId===pointer)collect(e);});
  board.addEventListener('pointerup',e=>{
    if(e.pointerId!==pointer)return;collect(e);
    const done=stroke;stroke=null;pointer=null;
    if(board.hasPointerCapture(e.pointerId))board.releasePointerCapture(e.pointerId);
    if(done.length>1)commit(done);else{wrongUntil=time+1.5;refresh();}
    strokeDeadline=null;updateComboClock(clockNow());
  });
  function cancel(e){if(pointer===e.pointerId){pointer=null;stroke=null;strokeDeadline=null;updateComboClock(clockNow());}}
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
    if(sound)ping('exit');else elementAudio.stop();
  });
  new ResizeObserver(resize).observe(board);
  document.addEventListener('visibilitychange',()=>{
    lastTime=null;const now=clockNow();
    if(document.hidden){hiddenSince=now;return;}
    if(hiddenSince!==null&&now-hiddenSince>=idleLimit&&combo>0)coolDown();
    else updateComboClock(now);
    hiddenSince=null;
  });
  window.addEventListener('pageshow',()=>updateComboClock(clockNow()));
  resize();reset();requestAnimationFrame(render);
})();

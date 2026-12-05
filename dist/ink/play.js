(() => {
'use strict';
const canvas=document.getElementById('playfield'),ctx=canvas.getContext('2d');
const stage=document.getElementById('stage'),hint=document.getElementById('hint');
const help=document.getElementById('help'),panel=document.getElementById('instructions'),soundButton=document.getElementById('audio');
const resumeButton=document.getElementById('resume-audio'),testButton=document.getElementById('test-audio');
const fx=window.InkFX;
let storage;
try{storage=window.sessionStorage}catch{}
const edition=InkEditions.choose(storage),theme=InkEditions.editions[edition];
InkEditions.prepare(edition);
document.getElementById('edition').textContent=theme.name;
document.querySelector('[data-shot]').textContent=theme.shot;
stage.style.setProperty('--edition-ink',theme.ink);
const rig=window.InkRig?.create(theme)||{...window.InkPuppet,kind:'canvas2d'};
canvas.dataset.renderer=rig.kind;
let width=1,height=1,world,stroke=null,pointer=null,cursor=null,cursorAngle=0;
let lastStamp=null,carry=0,hiddenStamp=null,trail=[],notice='',noticeUntil=0,penStarted=false;
let audioError=false,blockedSince=null;
function audioFailed(){
  audioError=true;
  if(world)status();
}
let instrument=new StrokeSound.Instrument(audioFailed,soundButtonState);
function soundButtonState(){
  const on=instrument.enabled;
  testButton.disabled=!on;
  soundButton.title=on?'音を消す':'音を出す';soundButton.setAttribute('aria-pressed',String(on));
  document.getElementById('audio-label').textContent=on?'音声オン':'音声オフ';
  document.getElementById('wave').setAttribute('d',on?'M16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14':'m16 9 5 6m0-6-5 6');
}
soundButtonState();
const fixed=1/120,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function resize(){
  const box=stage.getBoundingClientRect();width=Math.max(1,box.width);height=Math.max(1,box.height);
  const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  if(world){world.resize(width,height);trail=[]}else world=new InkWorld.World(width,height,edition);
  world.mouthLocal=p=>rig.mouth(p);if(cursor){cursor.x=clamp(cursor.x,0,width);cursor.y=clamp(cursor.y,0,height)}
}
function status(){
  const canRetry=instrument.enabled&&!instrument.hidden&&!instrument.ready();
  if(!canRetry)audioError=false;
  const waiting=canRetry&&(audioError||instrument.began||instrument.previewPending);
  if(waiting)blockedSince??=world.time;
  else blockedSince=null;
  const retryDelay=instrument.buffers||audioError ? .6 : 2;
  const showRetry=blockedSince!==null&&world.time-blockedSince>=retryDelay;
  if(hint.hidden!==showRetry){hint.hidden=showRetry;resumeButton.hidden=!showRetry}
  const retryText=instrument.problem?instrument.problem+'・もう一度鳴らす':'タップして音を再開';
  if(resumeButton.textContent!==retryText)resumeButton.textContent=retryText;
  let text;
  if(notice&&world.time<noticeUntil)text=notice;
  else if(world.nextExit)text='次は出口。好きな向きに線を引いて。';
  else if(world.combo>=4)text=theme.shot+'の先に、もう一本すきまを描いてみて。';
  else text=world.passages?'また入口を描いてみて。':'好きなところに、入口の線を描いて。';
  if(hint.textContent!==text)hint.textContent=text;
}
function drawSoundRings(){
  if(!instrument.pulses.length)return;
  const now=instrument.time;
  instrument.pulses=instrument.pulses.filter(hit=>now-hit.at<.35);
  ctx.save();ctx.strokeStyle=edition==='fire'?'#ac648a':theme.ink;
  for(const hit of instrument.pulses){
    const age=now-hit.at;if(age<0)continue;
    const t=age/.35;ctx.globalAlpha=.50*(1-t)*(1-t);ctx.lineWidth=1.1;
    ctx.beginPath();ctx.arc(hit.x*width,hit.y*height,2+t*world.r*.46,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
function clipAt(g){
  const pts=g.points,i=g.contactIndex,t=g.tangent,n=g.normal,far=(width+height)*3;
  let lo=i,hi=i;
  // Use the actual local lip, even on a long S stroke that doubles back elsewhere.
  const projection=p=>(p.x-g.center.x)*t.x+(p.y-g.center.y)*t.y;
  while(lo>0&&projection(pts[lo-1])<=projection(pts[lo])+.25&&projection(pts[lo])>-3*world.r)lo--;
  while(hi<pts.length-1&&projection(pts[hi+1])>=projection(pts[hi])-.25&&projection(pts[hi])<3*world.r)hi++;
  const a={x:pts[lo].x-t.x*far,y:pts[lo].y-t.y*far},b={x:pts[hi].x+t.x*far,y:pts[hi].y+t.y*far};
  ctx.beginPath();ctx.moveTo(a.x,a.y);for(let j=lo;j<=hi;j++)ctx.lineTo(pts[j].x,pts[j].y);
  ctx.lineTo(b.x,b.y);ctx.lineTo(b.x+n.x*far,b.y+n.y*far);ctx.lineTo(a.x+n.x*far,a.y+n.y*far);ctx.closePath();ctx.clip();
}
function drawTrail(){
  const speed=Math.hypot(world.actor.vx,world.actor.vy);
  if(trail.length<3||speed<world.r*7||!['jump','out'].includes(world.state))return;
  const tip=trail[0],r=world.r*.24;let last=trail.at(-1),dx=last.x-tip.x,dy=last.y-tip.y,len=Math.hypot(dx,dy);
  if(len<world.r*.96)return;const nx=-dy/len,ny=dx/len;
  const trailInk=ctx.createLinearGradient(tip.x,tip.y,last.x,last.y);
  trailInk.addColorStop(0,'rgba(116,82,138,0)');trailInk.addColorStop(.52,'rgba(118,80,141,.27)');trailInk.addColorStop(1,'rgba(77,51,93,.55)');
  ctx.fillStyle=trailInk;ctx.beginPath();ctx.moveTo(tip.x,tip.y);
  for(let i=1;i<trail.length;i++){const a=trail[i],k=(i/(trail.length-1))**1.45;ctx.lineTo(a.x+nx*r*k,a.y+ny*r*k)}
  for(let i=trail.length-1;i>0;i--){const a=trail[i],k=i/(trail.length-1);ctx.lineTo(a.x-nx*r*k*.55,a.y-ny*r*k*.55)}
  ctx.closePath();ctx.fill();
}
function paint(){
  if(!world)return;fx.paper(ctx,width,height);
  const v=world.view(),r=world.r;
  if(v.visible){
    const dist=Math.hypot(v.x-world.home.x,v.y-world.home.y);
    const a=clamp(1-dist/(r*4),0,1);if(a>0){ctx.save();ctx.fillStyle='rgba(78,60,86,'+(.075*a)+')';ctx.beginPath();
      ctx.ellipse(v.x,world.home.y+r*.91,r*(.64+.10*a),r*.073,0,0,Math.PI*2);ctx.fill();ctx.restore()}
  }
  for(const g of world.gates)fx.gate(ctx,g,world.time,r,edition);
  for(const m of world.marks)if(m.kind==='eruption')fx.mark(ctx,m,world.time,r,edition);
  if(v.visible){
    ctx.save();if(v.clip)clipAt(v.clip);drawTrail();
    ctx.translate(v.x,v.y);ctx.rotate(v.angle);ctx.scale(r*v.sx,r*v.sy);
    rig.draw(ctx,v.pose,theme);
    if(edition!=='fire'&&v.pose.heat)InkEditions.mantle(ctx,edition,v.pose,v.pose.blow?rig.mouth(v.pose):null);
    ctx.restore();
    if(v.clip&&fx.gateLip)fx.gateLip(ctx,v.clip,world.time,r);
  }
  for(const o of world.orbs)fx.orb(ctx,o,world.time,r,edition);
  for(const m of world.marks)if(m.kind!=='eruption')fx.mark(ctx,m,world.time,r,edition);
  if(stroke?.length){
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#4c2641';ctx.lineWidth=Math.max(1.5,r*.048);ctx.beginPath();
    for(let i=0;i<stroke.length;i++){const p=stroke[i];if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)}ctx.stroke();ctx.restore();
  }
  drawSoundRings();
  if(cursor){
    const [a,b]=keyboardLine();ctx.save();ctx.strokeStyle='#967b8e';ctx.setLineDash([4,4]);ctx.lineWidth=1.3;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
  }
  status();
}
function advance(dt){
  const before=world.state;world.step(dt);
  if(before!==world.state||!['jump','out'].includes(world.state))trail=[];
  else{trail.push({x:world.actor.x,y:world.actor.y});if(trail.length>(world.lastEntryStyle==='shadowDash'&&world.state==='jump'?25:11))trail.shift()}
  const eruption=world.events.some(e=>e.kind==='eruption');
  for(const e of world.events){
    if(e.kind==='hit'&&eruption)continue;
    instrument.accent(e.kind,e.power,{x:world.actor.x/width,y:world.actor.y/height},edition);
  }
  world.events.length=0;
}
function frame(stamp){
  if(!document.hidden){
    if(lastStamp!==null){const dt=Math.max(0,(stamp-lastStamp)/1000);if(dt>.25)world.elapsedAway(dt-.25);carry+=Math.min(dt,.25)}
    while(carry>=fixed){advance(fixed);carry-=fixed}paint();lastStamp=stamp;
  }
  requestAnimationFrame(frame);
}
function position(e){const box=canvas.getBoundingClientRect();return {x:clamp(e.clientX-box.left,0,width),y:clamp(e.clientY-box.top,0,height)}}
function append(p){
  const prev=stroke.at(-1);if(prev&&Math.hypot(p.x-prev.x,p.y-prev.y)<1.4)return;
  if(stroke.length>=1800)stroke=stroke.filter((_,i)=>i%2===0);
  stroke.push(p);world.aim=p;
  const first=stroke[0];
  if(!penStarted&&Math.hypot(p.x-first.x,p.y-first.y)>=4){
    instrument.begin(first.x/width,first.y/height,width);penStarted=true;
    for(const v of stroke.slice(1))instrument.move(v.x/width,v.y/height,width);
  }else if(penStarted)instrument.move(p.x/width,p.y/height,width);
  if(stroke.length>1&&Math.hypot(p.x-stroke[0].x,p.y-stroke[0].y)>=12)world.noteDrawing();
}
function commit(points){
  const ok=world.drawLine(points);notice=ok?'':'指を少しすべらせて、線を一本描いて。';noticeUntil=world.time+1.1;
  if(!ok)world.aim=null;status();return ok;
}
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pointer!==null)return;e.preventDefault();pointer=e.pointerId;stroke=[];cursor=null;
  penStarted=false;instrument.unlock();canvas.setPointerCapture(pointer);append(position(e));
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return;for(const v of [...(e.getCoalescedEvents?.()||[]),e])append(position(v));
});
canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==pointer)return;instrument.unlock();append(position(e));instrument.end();penStarted=false;const p=stroke;stroke=null;pointer=null;
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);commit(p);
});
// Try the native touch gestures too. Only the pointer handlers create notes.
canvas.addEventListener('touchstart',e=>{
  if(e.touches.length===1&&(!instrument.ready()||instrument.musicBlocked))instrument.unlock();
},{passive:true});
canvas.addEventListener('touchend',e=>{
  if(e.touches.length===0&&(!instrument.ready()||instrument.musicBlocked))instrument.unlock();
},{passive:true});
function cancel(e){if(e.pointerId===pointer){instrument.cancel();penStarted=false;pointer=null;stroke=null;world.aim=null}}
canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
function keyboardLine(){
  const half=Math.min(width*.11,world.r*1.65),dx=Math.cos(cursorAngle)*half,dy=Math.sin(cursorAngle)*half;
  return [-1,1].map(side=>({x:clamp(cursor.x+side*dx,0,width),y:clamp(cursor.y+side*dy,0,height)}));
}
canvas.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' ','r','R'].includes(e.key)||pointer!==null)return;
  e.preventDefault();cursor??={x:width*(world.nextExit?.70:.28),y:height*.60};
  if(e.key==='Enter'||e.key===' '){if(!e.repeat){
    instrument.unlock();const points=keyboardLine();
    if(commit(points)){const [a,b]=points;instrument.begin(a.x/width,a.y/height,width);instrument.move(b.x/width,b.y/height,width);instrument.end()}
    cursor=null;
  }return}
  if(e.key.toLowerCase()==='r'){cursorAngle+=Math.PI/4;return}
  cursor.x=clamp(cursor.x+({'ArrowLeft':-1,'ArrowRight':1}[e.key]||0)*world.r*.45,2,width-2);
  cursor.y=clamp(cursor.y+({'ArrowUp':-1,'ArrowDown':1}[e.key]||0)*world.r*.45,2,height-2);world.aim=cursor;
});
help.addEventListener('click',()=>{panel.hidden=!panel.hidden;help.setAttribute('aria-expanded',String(!panel.hidden))});
soundButton.addEventListener('click',()=>{
  instrument.toggleFromButton();penStarted=false;status();
});
function recoverAudio(){
  if(!instrument.enabled||instrument.hidden)return;
  if(!(instrument instanceof FileInstrument)){
    instrument.visibility(true);
    instrument=new FileInstrument(audioFailed,soundButtonState);
  }
  panel.hidden=true;help.setAttribute('aria-expanded','false');
  audioError=false;blockedSince=null;penStarted=false;
  instrument.retryPlayback();status();
}
resumeButton.addEventListener('click',recoverAudio);
testButton.addEventListener('click',recoverAudio);
document.getElementById('restart').addEventListener('click',()=>{
  if(pointer!==null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  instrument.reset();audioError=false;penStarted=false;world.reset();trail=[];stroke=pointer=cursor=null;notice='';carry=0;lastStamp=null;paint();canvas.focus({preventScroll:true});
});
function pageVisibility(hidden){
  if(hidden===instrument.hidden)return;
  instrument.visibility(hidden);
  if(hidden){audioError=false;blockedSince=null;penStarted=false;hiddenStamp=Date.now();stroke=pointer=null;lastStamp=null;carry=0}
  else if(hiddenStamp!==null){world.elapsedAway((Date.now()-hiddenStamp)/1000);hiddenStamp=null;lastStamp=null;paint()}
}
document.addEventListener('visibilitychange',()=>pageVisibility(document.hidden));
window.addEventListener('pagehide',()=>pageVisibility(true));
window.addEventListener('pageshow',()=>pageVisibility(document.hidden));
new ResizeObserver(resize).observe(stage);resize();paint();requestAnimationFrame(frame);
})();

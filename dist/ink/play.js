(() => {
'use strict';
const canvas=document.getElementById('playfield'),ctx=canvas.getContext('2d');
const stage=document.getElementById('stage'),hint=document.getElementById('hint');
const help=document.getElementById('help'),panel=document.getElementById('instructions'),soundButton=document.getElementById('audio');
const fx=window.InkFX;
const rig=window.InkRig?.create()||{...window.InkPuppet,kind:'canvas2d'};
canvas.dataset.renderer=rig.kind;
let width=1,height=1,world,stroke=null,pointer=null,cursor=null,cursorAngle=0;
let lastStamp=null,carry=0,hiddenStamp=null,trail=[],sound=false,audio=null,noise=null,notice='',noticeUntil=0;
const fixed=1/120,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function resize(){
  const box=stage.getBoundingClientRect();width=Math.max(1,box.width);height=Math.max(1,box.height);
  const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  if(world){world.resize(width,height);trail=[]}else world=new InkWorld.World(width,height);
  world.mouthLocal=p=>rig.mouth(p);if(cursor){cursor.x=clamp(cursor.x,0,width);cursor.y=clamp(cursor.y,0,height)}
}
function status(){
  let text;
  if(notice&&world.time<noticeUntil)text=notice;
  else if(world.nextExit)text='次は出口。好きな向きに線を引いて。';
  else if(world.combo>=4)text='鬼火の先に、もう一本すきまを描いてみて。';
  else text=world.passages?'また入口を描いてみて。':'好きなところに、入口の線を描いて。';
  if(hint.textContent!==text)hint.textContent=text;
}
function beep(kind,power){
  if(!sound||!audio||audio.state!=='running')return;
  const note={draw:[530,810,.055,.055],jump:[245,575,.14,.11],swallow:[385,73,.19,.14],peek:[295,477,.11,.075],
    pop:[170,650,.13,.13],land:[135,62,.083,.085],cast:[310,75,.23,.16],hit:[590,115,.19,.15],eruption:[135,34,.46,.22]}[kind];
  if(!note)return;const [start,end,duration,gain]=note,t=audio.currentTime;
  const volume=audio.createGain(),osc=audio.createOscillator();osc.type=kind==='hit'?'triangle':'sine';
  osc.frequency.setValueAtTime(start,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
  volume.gain.setValueAtTime(.0001,t);volume.gain.exponentialRampToValueAtTime(gain*(.55+.45*power),t+.009);volume.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(volume);volume.connect(audio.destination);osc.start(t);osc.stop(t+duration+.01);osc.onended=()=>{osc.disconnect();volume.disconnect()};
  if(['cast','hit','eruption'].includes(kind)){
    const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),env=audio.createGain();src.buffer=noise;
    filter.type='lowpass';filter.frequency.setValueAtTime(kind==='eruption'?2300:3500,t);filter.frequency.exponentialRampToValueAtTime(210,t+duration);
    env.gain.setValueAtTime(.16*power,t);env.gain.exponentialRampToValueAtTime(.0001,t+duration);
    src.connect(filter).connect(env).connect(audio.destination);src.start(t);src.stop(t+duration);src.onended=()=>{src.disconnect();filter.disconnect();env.disconnect()};
  }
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
  for(const g of world.gates)fx.gate(ctx,g,world.time,r);
  for(const m of world.marks)if(m.kind==='eruption')fx.mark(ctx,m,world.time,r);
  if(v.visible){
    ctx.save();if(v.clip)clipAt(v.clip);drawTrail();
    ctx.translate(v.x,v.y);ctx.rotate(v.angle);ctx.scale(r*v.sx,r*v.sy);rig.draw(ctx,v.pose);ctx.restore();
    if(v.clip&&fx.gateLip)fx.gateLip(ctx,v.clip,world.time,r);
  }
  for(const o of world.orbs)fx.orb(ctx,o,world.time,r);
  for(const m of world.marks)if(m.kind!=='eruption')fx.mark(ctx,m,world.time,r);
  if(stroke?.length){
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#4c2641';ctx.lineWidth=Math.max(1.5,r*.048);ctx.beginPath();
    for(let i=0;i<stroke.length;i++){const p=stroke[i];if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)}ctx.stroke();ctx.restore();
  }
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
  for(const e of world.events)beep(e.kind,e.power);world.events.length=0;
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
  if(stroke.length>1&&Math.hypot(p.x-stroke[0].x,p.y-stroke[0].y)>=12)world.noteDrawing();
}
function commit(points){
  const ok=world.drawLine(points);notice=ok?'':'指を少しすべらせて、線を一本描いて。';noticeUntil=world.time+1.1;
  if(!ok)world.aim=null;status();
}
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||pointer!==null)return;e.preventDefault();pointer=e.pointerId;stroke=[];cursor=null;
  canvas.setPointerCapture(pointer);append(position(e));
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return;for(const v of [...(e.getCoalescedEvents?.()||[]),e])append(position(v));
});
canvas.addEventListener('pointerup',e=>{
  if(e.pointerId!==pointer)return;append(position(e));const p=stroke;stroke=null;pointer=null;
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);commit(p);
});
function cancel(e){if(e.pointerId===pointer){pointer=null;stroke=null;world.aim=null}}
canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
function keyboardLine(){
  const half=Math.min(width*.11,world.r*1.65),dx=Math.cos(cursorAngle)*half,dy=Math.sin(cursorAngle)*half;
  return [-1,1].map(side=>({x:clamp(cursor.x+side*dx,0,width),y:clamp(cursor.y+side*dy,0,height)}));
}
canvas.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' ','r','R'].includes(e.key)||pointer!==null)return;
  e.preventDefault();cursor??={x:width*(world.nextExit?.70:.28),y:height*.60};
  if(e.key==='Enter'||e.key===' '){if(!e.repeat){commit(keyboardLine());cursor=null}return}
  if(e.key.toLowerCase()==='r'){cursorAngle+=Math.PI/4;return}
  cursor.x=clamp(cursor.x+({'ArrowLeft':-1,'ArrowRight':1}[e.key]||0)*world.r*.45,2,width-2);
  cursor.y=clamp(cursor.y+({'ArrowUp':-1,'ArrowDown':1}[e.key]||0)*world.r*.45,2,height-2);world.aim=cursor;
});
help.addEventListener('click',()=>{panel.hidden=!panel.hidden;help.setAttribute('aria-expanded',String(!panel.hidden))});
soundButton.addEventListener('click',async()=>{
  sound=!sound;const label=sound?'音をオフにする':'音をオンにする';soundButton.setAttribute('aria-label',label);soundButton.title=label;soundButton.setAttribute('aria-pressed',String(sound));
  document.getElementById('wave').setAttribute('d',sound?'M16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14':'m16 9 5 6m0-6-5 6');
  if(!sound){if(audio)await audio.suspend();return}
  const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
  if(!audio){audio=new A();noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.6),audio.sampleRate);const s=noise.getChannelData(0);
    for(let i=0;i<s.length;i++)s[i]=Math.random()*2-1}
  await audio.resume();beep('draw',.5);
});
document.getElementById('restart').addEventListener('click',()=>{
  if(pointer!==null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
  world.reset();trail=[];stroke=pointer=cursor=null;notice='';carry=0;lastStamp=null;paint();canvas.focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenStamp=Date.now();stroke=pointer=null;lastStamp=null;carry=0}
  else if(hiddenStamp!==null){world.elapsedAway((Date.now()-hiddenStamp)/1000);hiddenStamp=null;lastStamp=null;paint()}
});
new ResizeObserver(resize).observe(stage);resize();paint();requestAnimationFrame(frame);
})();

const test=require('node:test');
const assert=require('node:assert/strict');
const {World,path,intersect}=require('../dist/ink/world.js');
require('../dist/ink/editions.js');
const dt=1/120;
const pt=(x,y)=>({x,y});
function tick(w,n=1){for(let i=0;i<n;i++)w.step(dt)}
function until(w,fn){for(let i=0;i<7200&&!fn();i++)tick(w);assert.ok(fn(),'stalled in '+w.state)}
function entry(w,x=150){assert.ok(w.drawLine([pt(x,280),pt(x+135,280)]));until(w,()=>w.state==='inside')}
function pair(w,x=150){
  const before=w.passages;entry(w,x);w.drawLine([pt(700,180),pt(700,80)]);
  until(w,()=>w.passages===before+1);until(w,()=>w.state==='idle');
}
test('reloads deal all three editions, without repeating at a shuffle boundary',()=>{
  let value='invalid JSON';
  const storage={getItem:()=>value,setItem:(_,v)=>{value=v}};
  for(const random of [()=>0,()=>.999,Math.random]){
    let last=null;
    for(let group=0;group<12;group++){
      const batch=new Set();
      for(let i=0;i<3;i++){
        const id=InkEditions.choose(storage,random);
        assert.notEqual(id,last);batch.add(id);last=id;
      }
      assert.deepEqual(batch,new Set(['fire','ice','thunder']));
    }
  }
  assert.ok(InkEditions.editions[InkEditions.choose(undefined)]);
});
for(const edition of ['ice','thunder'])test(edition+' unlocks at four passages, relays through a drawn exit and clears after idle',()=>{
  const w=new World(900,460,edition),shot=w.shot;
  for(let i=0;i<4;i++){pair(w);assert.equal(w.fireHits,0)}
  w.drawLine([pt(290,220),pt(290,340)]);until(w,()=>w.state==='inside');
  assert.equal(w.focus.pending.length,1);
  w.drawLine([pt(705,300),pt(705,200)]);tick(w);
  const o=w.orbs[0],t=.10,x=o.x+o.vx*t,y=o.y+o.vy*t+.5*o.gravity*t*t;
  w.drawLine([pt(x,y-30),pt(x,y+30)]);until(w,()=>w.relays===1);
  assert.ok(w.marks.some(m=>m.kind==='eruption'));
  until(w,()=>w.state==='inside');w.elapsedAway(5.1);
  assert.equal(w.combo,0);assert.equal(w.orbs.length,0);assert.equal(w.marks.length,0);
  w.reset();assert.equal(w.shot,shot);
});
test('a freely drawn entrance waits indefinitely for a second stroke and accepts pre-drawn exits',()=>{
  const w=new World(900,460);assert.equal(w.drawLine([pt(22,22),pt(25,23)]),false);
  entry(w);tick(w,850);assert.equal(w.state,'inside');assert.equal(w.view().visible,false);
  w.drawLine([pt(310,270),pt(490,300)]);assert.equal(w.state,'peek');assert.equal(w.view().clip.role,'exit');
  until(w,()=>w.passages===1);until(w,()=>w.state==='idle');assert.deepEqual(pt(w.actor.x,w.actor.y),w.home);
  for(let i=0;i<20;i++)w.drawLine([pt(100+(i%2)*550,180),pt(220+(i%2)*550,265)]);
  until(w,()=>w.passages===11);assert.equal(w.pairs.length,0);assert.equal(w.nextExit,null);
});
test('only waiting strokes raise the motion rate, including a single queued entrance',()=>{
  const w=new World(900,460);
  const line=x=>w.drawLine([pt(x,210),pt(x+80,240)]);
  line(110);line(650);tick(w,4);
  assert.equal(w.motionRate,1);
  assert.equal(w.drawLine([pt(50,10),pt(51,10)]),false);
  tick(w);assert.equal(w.motionRate,1);
  line(210);tick(w);
  assert.ok(w.motionRate>1&&w.motionRate<1.4);
  tick(w,10);assert.equal(w.motionRate,1.4);
  line(580);tick(w,12);assert.equal(w.motionRate,1.8);
  w.reset();assert.equal(w.motionRate,1);assert.equal(w.pairs.length,0);
});
test('a burst catches up in order while effects and the idle timeout use real seconds',()=>{
  const w=new World(900,460),exits=[];
  // Leave the final entrance unpaired, as when the player lifts their finger.
  for(let i=0;i<21;i++){
    const x=i%2?680:165,y=219+(i%3-1)*46;
    w.drawLine([pt(x,y),pt(x+96,y+32)]);
    if(i%2)exits.push(w.gates.at(-1));
  }
  w.mark('eruption',pt(400,70),pt(0,-1),1);
  const mark=w.marks[0],released=[];
  let peak=1;
  while(w.time<10&&w.state!=='inside'){
    const before=w.passages;
    tick(w);peak=Math.max(peak,w.motionRate);
    if(w.passages>before)released.push(w.focus);
    if(w.time<1)assert.ok(w.marks.includes(mark));
    if(w.time>1.13)assert.ok(!w.marks.includes(mark));
  }
  assert.equal(peak,4);assert.deepEqual(released,exits);
  assert.ok(w.time<7);assert.equal(w.state,'inside');assert.equal(w.motionRate,1);
  tick(w,595);assert.equal(w.combo,10);
  tick(w,7);assert.equal(w.combo,0);
  w.drawLine([pt(600,130),pt(680,150)]);
  until(w,()=>w.state==='idle');assert.equal(w.passages,11);
  assert.equal(w.motionRate,1);assert.deepEqual(pt(w.actor.x,w.actor.y),w.home);
});
test('flight is solved from distance using gravity; short apertures compress the emerging body',()=>{
  function launch(x){
    const w=new World(900,460);w.drawLine([pt(x-28,230),pt(x+28,230)]);until(w,()=>w.state==='jump');
    const firstVy=w.actor.vy,g=w.arc.gravity;tick(w,3);assert.ok(Math.abs(w.actor.vy-firstVy-3*dt*g)<1e-7);
    return w;
  }
  const near=launch(450),far=launch(42);assert.notEqual(near.lastEntryStyle,far.lastEntryStyle);
  assert.ok(far.arc.duration>near.arc.duration);
  for(const [w,len] of [[near,19],[far,231]]){
    until(w,()=>w.state==='inside');w.drawLine([pt(130,110),pt(130+len,110)]);tick(w,12);
  }assert.ok(near.view().sx<far.view().sx*.55);
});
test('identical geometry in reverse gives opposite exit velocity; curved strokes retain their ink path',()=>{
  const curve=[pt(110,95),pt(166,160),pt(224,75),pt(290,105)];
  const launches=[];
  for(const pts of [curve,[...curve].reverse()]){
    const w=new World(900,460);entry(w);w.drawLine(pts);assert.ok(w.focus.points.length>24);
    until(w,()=>w.passages===1);launches.push(w.lastExitVelocity);
  }
  const [a,b]=launches;assert.ok(a.x*b.x+a.y*b.y < -.97*Math.hypot(a.x,a.y)*Math.hypot(b.x,b.y));
});
test('a stroke crossing the airborne trajectory catches the body without restarting its jump',()=>{
  const w=new World(900,460);entry(w);w.drawLine([pt(600,300),pt(600,180)]);until(w,()=>w.state==='out'&&w.age>.115);
  const x=w.actor.x+w.actor.vx*.063, y=w.actor.y+w.actor.vy*.063;
  w.drawLine([pt(x,y-75),pt(x,y+75)]);assert.equal(w.state,'catch');
  until(w,()=>w.state==='dive');assert.equal(w.lastEntryStyle,'intercept');until(w,()=>w.state==='inside');
});
test('the same real shot lights a crossing stroke, misses an offset stroke and erupts only after a relay',()=>{
  for(const catchIt of [false,true]){
    const w=new World(900,460);
    for(let i=0;i<4;i++){pair(w,90+i*7);assert.equal(w.fireHits,0)}
    w.drawLine([pt(290,220),pt(290,340)]);until(w,()=>w.state==='inside');
    assert.equal(w.fireHits,1);assert.equal(w.focus.pending.length,1);assert.equal(w.relays,0);
    w.drawLine([pt(705,300),pt(705,200)]);tick(w);assert.equal(w.orbs.length,1);assert.ok(w.orbs[0].vx<0);
    const y=catchIt?215:40;w.drawLine([pt(550,y),pt(550,y+71)]);tick(w,26);
    assert.equal(w.fireHits,catchIt?2:1);assert.equal(w.relays,catchIt?1:0);
    assert.equal(w.marks.some(m=>m.kind==='eruption'),catchIt);
  }
});
test('five idle seconds drain heat and pending fire while preserving the exit; resize leaves the trip playable',()=>{
  const w=new World(900,460);for(let i=0;i<4;i++)pair(w);
  w.drawLine([pt(240,220),pt(240,350)]);until(w,()=>w.state==='inside');
  assert.ok(w.focus.pending.length);w.elapsedAway(5.01);assert.equal(w.focus.heat,0);assert.equal(w.focus.pending.length,0);
  w.resize(380,640);w.drawLine([pt(80,240),pt(220,250)]);until(w,()=>w.state==='idle');assert.equal(w.combo,1);
  tick(w,606);assert.equal(w.combo,0);assert.equal(w.orbs.length,0);
});
test('collision checks cover finite segments, including high-speed traversal between ticks',()=>{
  const p=path([pt(10,20),pt(22,70),pt(45,95)]);
  assert.ok(intersect(pt(-100,49),pt(300,49),p.points));assert.equal(intersect(pt(-100,18),pt(300,18),p.points),null);
});
test('energy starts at the point struck on the entry and emerges at the paired exit',()=>{
  const w=new World(900,460,'ice');
  w.drawLine([pt(100,200),pt(700,200)]);
  const entryGate=w.gates[0],hit=intersect(pt(181,120),pt(181,250),entryGate.points);
  w.strike(entryGate,{hops:0,energy:.5},hit);
  assert.ok(Math.abs(entryGate.chargePosition-81/600)<1e-6);
  w.drawLine([pt(700,110),pt(810,130)]);tick(w);
  const exitGate=entryGate.other;
  assert.equal(exitGate.chargePosition,exitGate.contactIndex/(exitGate.points.length-1));
});
test('a charged distant straight slit produces a fast dash while a close slit still gets the short approach',()=>{
  for(const [x,style] of [[42,'shadowDash'],[460,'tuck']]){
    const w=new World(900,460);for(let i=0;i<4;i++)pair(w);
    w.drawLine([pt(x-20,228),pt(x+20,228)]);until(w,()=>w.state==='jump');
    assert.equal(w.lastEntryStyle,style);
    if(style==='shadowDash')assert.ok(w.arc.duration<.30);
  }
});

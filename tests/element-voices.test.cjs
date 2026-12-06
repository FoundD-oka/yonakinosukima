const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../dist/ink/element-voices.js');
require('../dist/ink/stroke-sound.js');
const {compose,samples,sources,sixteenth}=globalThis.ElementVoices;

const editions=['fire','ice','thunder'],kinds=['cast','hit','eruption'];
const scores=function*(){
  for(const edition of editions)for(const kind of kinds)for(let hops=0;hops<=4;hops++)for(let count=0;count<4;count++)
    yield [edition,kind,compose(edition,kind,{power:.8,hops,count})];
};
const semitones=rate=>12*Math.log2(rate);

test('every element sound is a cut of a 効果音ラボ file that ships with the game',()=>{
  for(const name of samples){
    assert.ok(fs.existsSync(path.join(__dirname,'../dist/sound',name+'.mp3')),name);
    assert.match(sources[name],/\.mp3 [\d.]+-[\d.]+$/);
  }
  for(const [edition,kind,score] of scores()){
    for(const e of score.events)assert.ok(samples.includes(e.sample),`${edition} ${kind} plays ${e.sample}`);
  }
});

test('every layer starts on the thirty-second grid, so a quantized hit stays in time',()=>{
  const grid=sixteenth/2;
  for(const [edition,kind,score] of scores()){
    for(const e of score.events){
      const slots=e.t/grid;
      assert.ok(Math.abs(slots-Math.round(slots))<1e-9,`${edition} ${kind} layer at ${e.t}`);
    }
  }
});

test('each element has sounds of its own, and its shot sounds unlike its hit',()=>{
  const owned=Object.fromEntries(editions.map(e=>[e,new Set()]));
  for(const [edition,,score] of scores())for(const e of score.events)owned[edition].add(e.sample);
  for(const a of editions)for(const b of editions){
    if(a!==b)for(const name of owned[a])assert.ok(!owned[b].has(name),`${a} and ${b} share ${name}`);
  }
  assert.equal(editions.reduce((n,e)=>n+owned[e].size,0),samples.length);
  for(const edition of editions){
    const cast=new Set(compose(edition,'cast').events.map(e=>e.sample));
    for(const kind of ['hit','eruption'])for(const e of compose(edition,kind,{hops:1}).events)assert.ok(!cast.has(e.sample));
  }
  assert.ok(compose('ice','eruption').send>compose('fire','eruption').send);
  assert.ok(compose('thunder','eruption').duck<compose('fire','eruption').duck);
});

test('each relay in a chain plays one pentatonic step higher, and casts walk a four-note riff',()=>{
  const pentatonic=new Set([0,3,5,7,10]); // E G A B D, the pads' pitch set
  const inKey=rate=>{
    const step=semitones(rate),whole=Math.round(step);
    return Math.abs(step-whole)<1e-9&&pentatonic.has((whole%12+12)%12);
  };
  for(const edition of editions){
    const climb=[1,2,3,4].map(hops=>compose(edition,'eruption',{hops}).events[0].rate);
    for(let i=1;i<climb.length;i++)assert.ok(climb[i]>climb[i-1],`${edition} chain ${climb}`);
    [1,2,3,4].forEach((hops,i)=>{
      for(const kind of ['hit','eruption'])for(const e of compose(edition,kind,{hops}).events)assert.equal(e.rate,climb[i]);
    });
    const riff=[0,1,2,3,4].map(count=>compose(edition,'cast',{count}).events[0].rate);
    assert.equal(new Set(riff.slice(0,4)).size,4);assert.equal(riff[4],riff[0]);
    for(const rate of [...climb,...riff])assert.ok(inKey(rate),`${edition} rate ${rate}`);
  }
});

test('ice shatters one beat after it freezes, and thunder cracks once per drawn bolt',()=>{
  const ice=compose('ice','eruption',{hops:1}).events;
  assert.equal(ice.find(e=>e.sample==='sel_ice_freeze').t,0);
  assert.equal(ice.find(e=>e.sample==='sel_ice_shatter').t,4*sixteenth);
  const cracks=compose('thunder','eruption',{hops:1}).events.filter(e=>e.sample==='sel_thunder_crackle');
  assert.deepEqual(cracks.map(e=>e.t),[0,1,2].map(k=>k*sixteenth));
  assert.ok(cracks[0].gain>cracks[1].gain&&cracks[1].gain>cracks[2].gain);
  assert.equal(new Set(cracks.map(e=>e.offset)).size,3);
});

function fakeContext(){
  const made=[];
  const param=v=>({value:v,events:[],setValueAtTime(x,t){this.events.push(['set',x,t])},
    linearRampToValueAtTime(x,t){this.events.push(['lin',x,t])},setTargetAtTime(x,t){this.events.push(['target',x,t])},
    cancelScheduledValues(){}});
  const ctx={currentTime:2,sampleRate:8000,made};
  const node=extra=>{const n={context:ctx,connect:target=>target,disconnect(){},...extra};made.push(n);return n};
  Object.assign(ctx,{
    createGain:()=>node({gain:param(1)}),
    createBufferSource:()=>node({buffer:null,playbackRate:param(1),
      start(t,offset){this.started=t;this.offset=offset},stop(t){this.stopped=t}}),
    createStereoPanner:()=>node({pan:param(0)})
  });
  return ctx;
}

test('every element sound plays its cuts from the loaded bank at the quantized time and can be stopped',()=>{
  const buffers=new Map(samples.map(name=>[name,{name,duration:1.2}]));
  for(const edition of editions)for(const kind of kinds){
    const ctx=fakeContext(),voices=ElementVoices.create();
    const sound=voices.play(ctx,{main:{},send:{},buffers},edition,kind,2.12,{power:.9,hops:2,pan:.3});
    assert.ok(sound&&sound.duck<=1);
    const score=compose(edition,kind,{power:.9,hops:2});
    const sources=ctx.made.filter(n=>n.start);
    assert.deepEqual(sources.map(s=>s.buffer.name),score.events.map(e=>e.sample));
    sources.forEach((s,i)=>{
      const e=score.events[i];
      assert.ok(Math.abs(s.started-(2.12+e.t))<1e-9&&s.stopped>s.started,`${edition} ${kind}`);
      assert.equal(s.playbackRate.value,e.rate);
      assert.ok(s.stopped<=s.started+(1.2-(e.offset??0))/e.rate+.03);
    });
    voices.stop();
    assert.ok(sources.every(s=>s.stopped<=ctx.currentTime+.06||s.stopped<=s.started+1.3),`${edition} ${kind} stop`);
  }
  assert.equal(ElementVoices.create().play(fakeContext(),{main:{}},'fire','cast',0),null);
  assert.equal(ElementVoices.create().play(fakeContext(),{main:{},buffers:new Map()},'fire','cast',0),null);
  assert.equal(ElementVoices.create().play(fakeContext(),{main:{},buffers},'fire','land',0),null);
});

test('the instrument snaps element accents to the sixteenth grid and ducks the backing on eruptions',t=>{
  const calls=[],ducks=[],notes=[];
  const real=globalThis.ElementVoices;
  globalThis.ElementVoices={...real,create:()=>({play:(...a)=>{calls.push(a);return {duck:a[3]==='eruption'?.5:1}},stop(){}})};
  t.after(()=>{globalThis.ElementVoices=real});
  class Quiet extends StrokeSound.Instrument{prime(){}}
  const sound=new Quiet();sound.ready=()=>true;sound.play=id=>notes.push(id);
  const gain={cancelScheduledValues(){},setValueAtTime(v,t){ducks.push(['set',v,t])},
    linearRampToValueAtTime(v,t){ducks.push(['dip',v,t])},setTargetAtTime(v,t){ducks.push(['back',v,t])}};
  sound.ctx={currentTime:10.05};sound.origin=10;sound.track=0;sound.buffers='bank';
  sound.graph={bus:'bus',delay:'delay',musicGain:{gain}};
  sound.accent('eruption',.9,{x:.75,y:.5},'thunder',3);
  const [,route,edition,kind,at,opts]=calls[0];
  assert.deepEqual(route,{main:'bus',send:'delay',buffers:'bank'});
  assert.equal(edition,'thunder');assert.equal(kind,'eruption');assert.equal(opts.hops,3);
  assert.ok(Math.abs(at-(10+sixteenth))<1e-9);
  assert.deepEqual(ducks.map(d=>d[0]),['set','dip','back']);assert.equal(ducks[1][1],1);
  sound.accent('cast',1,{x:.5,y:.5},'ice');
  assert.equal(calls[1][2],'ice');assert.equal(ducks.length,3);
  sound.accent('land',.3,{x:.5,y:.5},'ice');
  assert.deepEqual(notes,[8]);assert.equal(calls.length,2);
});

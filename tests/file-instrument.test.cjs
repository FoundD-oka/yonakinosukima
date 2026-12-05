const test=require('node:test');
const assert=require('node:assert/strict');
require('../dist/ink/stroke-sound.js');
require('../dist/ink/file-instrument.js');

function setup(t,embedded){
  class Media{
    constructor(){this.paused=true;this.ended=false;this.calls=[];this.readyState=4;this.currentTime=0}
    set src(value){this.url=value;this.currentTime=0;this.ended=false;this.error=null}
    get src(){return this.url}
    play(){this.paused=false;this.ended=false;this.calls.push(this.src);return Promise.resolve()}
    pause(){this.paused=true}
    finish(){this.ended=true;this.paused=true;this.onended?.()}
  }
  global.Audio=Media;
  global.document={getElementById:()=>embedded?{textContent:JSON.stringify(embedded)}:null};
  t.mock.method(global,'fetch',async()=>({ok:false}));
  const sound=new FileInstrument();
  t.after(()=>{sound.reset();delete global.Audio;delete global.document});
  return sound;
}
const active=s=>s.voices.filter(v=>v.busy);
const tick=()=>Promise.resolve();

test('recovery plays one real preview and authorizes the spare native players without Web Audio',async t=>{
  const sound=setup(t);
  sound.retryPlayback();await tick();
  assert.deepEqual(active(sound).map(v=>v.name),['tw8']);assert.equal(sound.music,null);
  assert.equal(sound.ready(),true);
  assert.ok(sound.voices.concat(sound.decks).every(v=>v.authorized));
  assert.ok(sound.voices.slice(1).concat(sound.decks).every(v=>v.audio.paused));
});

test('rapid different and repeated pads keep each earlier playhead and the backing running',async t=>{
  const s=setup(t);
  s.begin(.05,.01);s.end();await tick();
  const first=active(s)[0],back=s.music;first.audio.currentTime=.25;back.audio.currentTime=.5;
  s.begin(.8,.75);s.end();s.begin(.05,.01);s.end();await tick();
  assert.deepEqual(active(s).map(v=>v.name),['tw1','tw21','tw1']);
  assert.equal(first.audio.currentTime,.25);assert.equal(first.audio.paused,false);
  assert.equal(back.audio.currentTime,.5);assert.equal(back.audio.calls.length,1);
  first.audio.finish();s.begin(.05,.01);
  assert.equal(first.busy,true);assert.equal(first.audio.currentTime,0);
  assert.deepEqual(first.audio.calls,['sound/tw1.mp3','sound/tw1.mp3']);
});

test('crossed cells on a beat survive a quick release and the next stroke',async t=>{
  const s=setup(t);
  s.begin(.01,.02);s.move(.95,.02);s.end();s.begin(.05,.27);s.end();
  await new Promise(resolve=>setTimeout(resolve,260));
  assert.deepEqual(active(s).map(v=>v.name).sort(),['tw1','tw2','tw3','tw7']);
});

test('saturation preserves loud attacks and reuses a pad only after its measured quiet tail',t=>{
  const s=setup(t,{tw1:'one',tw8:'eight'});
  for(let i=0;i<s.voices.length;i++)s.note(1);
  const count=()=>s.voices.reduce((n,v)=>n+v.audio.calls.length,0);
  s.note(8);assert.equal(count(),s.voices.length);
  s.voices[4].audio.currentTime=2.2;s.note(8);
  assert.equal(count(),s.voices.length+1);assert.equal(s.voices[4].name,'tw8');
});

test('the old loop plays until the replacement actually starts, including a denied switch and a retry',async t=>{
  const s=setup(t);s.begin(.1,.01);await tick();
  const old=s.music,next=s.decks[1],play=next.audio.play.bind(next.audio);
  next.audio.play=()=>Promise.reject(Error('blocked'));
  s.startMusic(1);await tick();assert.ok(s.musicBlocked);assert.equal(old.audio.paused,false);
  let allow;next.audio.play=()=>new Promise(r=>{allow=r});
  s.unlock();assert.equal(old.audio.paused,false);assert.equal(s.music,old);
  allow();await tick();assert.equal(s.music,next);assert.equal(old.audio.paused,true);
  next.audio.play=play;
});

test('mute and background stop all voices and invalidate pending play calls, rolls and switches',async t=>{
  const s=setup(t);
  s.retryPlayback();s.begin(.05,.01);s.move(.9,.95);s.toggleFromButton();await tick();
  assert.ok(s.voices.concat(s.decks).every(v=>!v.busy&&v.audio.paused));
  assert.equal(s.ready(),false);assert.equal(s.pulses.length,0);assert.equal(s.pending.size,0);
  s.retryPlayback();s.begin(.3,.8);assert.equal(s.began,false);
  s.toggleFromButton();s.visibility(true);s.visibility(false);await tick();assert.equal(s.confirmed,false);
  s.begin(.8,.01);await tick();assert.ok(s.ready());assert.equal(active(s)[0].name,'tw3');
});

test('a denied preview can be retried and embedded samples play without a fetch',async t=>{
  const s=setup(t,{tw8:'VEVTVA=='});const audio=s.voices[0].audio,play=audio.play.bind(audio);
  audio.play=()=>Promise.reject(Object.assign(Error(),{name:'NotAllowedError'}));
  s.retryPlayback();await tick();assert.match(s.problem,/再生を保留/);
  audio.play=play;s.retryPlayback();await tick();
  assert.equal(active(s)[0].audio.src,'data:audio/mpeg;base64,VEVTVA==');assert.ok(s.ready());
});

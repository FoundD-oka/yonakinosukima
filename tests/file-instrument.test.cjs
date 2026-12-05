const test=require('node:test');
const assert=require('node:assert/strict');
require('../dist/ink/stroke-sound.js');
require('../dist/ink/file-instrument.js');

function setup(t,embedded){
  class Media{
    constructor(){this.dataset={};this.paused=true;this.calls=[];this.readyState=4}
    play(){this.paused=false;this.calls.push(this.src);return Promise.resolve()}
    pause(){this.paused=true}
  }
  global.Audio=Media;
  global.document={getElementById:()=>embedded?{textContent:JSON.stringify(embedded)}:null};
  const sound=new FileInstrument();
  t.after(()=>{sound.reset();delete global.Audio;delete global.document});
  return sound;
}

test('recovery plays a real note immediately without a context or decoded bank; further strokes play their own files',async t=>{
  const sound=setup(t);
  sound.retryPlayback();
  assert.deepEqual(sound.lead.calls,['sound/tw8.mp3']);assert.deepEqual(sound.music.calls,[]);
  await Promise.resolve();assert.equal(sound.ready(),true);
  sound.begin(.05,.01);sound.end();sound.begin(.8,.75);sound.end();
  assert.deepEqual(sound.lead.calls,['sound/tw8.mp3','sound/tw1.mp3','sound/tw21.mp3']);
  assert.deepEqual(sound.music.calls,['sound/back_tr1.mp3']);assert.equal(sound.music.loop,true);
});

test('repeated native retries surface a browser refusal and ignore late results after muting or hiding',async t=>{
  const sound=setup(t),play=sound.lead.play.bind(sound.lead);
  sound.lead.play=()=>Promise.reject(Object.assign(Error(),{name:'NotAllowedError'}));
  sound.retryPlayback();await Promise.resolve();
  assert.equal(sound.ready(),false);assert.match(sound.problem,/再生を保留/);
  sound.lead.play=play;sound.retryPlayback();await Promise.resolve();assert.ok(sound.ready());
  sound.begin(.2,.02);sound.move(.2,.95);sound.toggleFromButton();
  await Promise.resolve();assert.ok(sound.lead.paused&&sound.music.paused);
  sound.retryPlayback();sound.begin(.2,.2);assert.equal(sound.began,false);
  sound.toggleFromButton();sound.visibility(true);sound.visibility(false);
  await Promise.resolve();assert.equal(sound.confirmed,false);assert.equal(sound.music.paused,true);
  sound.begin(.8,.01);await Promise.resolve();assert.ok(sound.ready());assert.equal(sound.lead.src,'sound/tw3.mp3');
});

test('file playback retries a failed source and uses embedded MP3s in the standalone game',async t=>{
  const sound=setup(t,{tw8:'VEVTVA=='});
  sound.retryPlayback();await Promise.resolve();
  assert.equal(sound.lead.src,'data:audio/mpeg;base64,VEVTVA==');
  sound.lead.error={code:2};sound.lead.onerror();assert.match(sound.problem,/読み込めません/);
  sound.retryPlayback();await Promise.resolve();assert.ok(sound.ready());
});

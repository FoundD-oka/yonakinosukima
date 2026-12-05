const test=require('node:test');
const assert=require('node:assert/strict');
require('../dist/ink/stroke-sound.js');
const {padAt,walkCells,when,rollInterval}=globalThis.StrokeSound;

// Hold the native playback and decode milestones independently, as Safari can.
class AudioButtonFixture extends StrokeSound.Instrument{
  prime(){}
  unlock(){this.flush()}
  play(id){this.notes.push(id)}
  startBacking(){this.loops++}
  configure(){}
  constructor(){
    super();this.notes=[];this.loops=0;
    this.ctx={state:'suspended',currentTime:1,suspend:async()=>{this.ctx.state='suspended'}};
  }
}
test('sound button retries while blocked, then plays one confirmation without accompaniment',()=>{
  const sound=new AudioButtonFixture();
  assert.equal(sound.ready(),false);
  sound.toggleFromButton();sound.toggleFromButton();
  assert.equal(sound.enabled,true);
  sound.ctx.state='running';sound.flush();
  assert.deepEqual(sound.notes,[]);
  sound.buffers=new Map();sound.flush();sound.flush();
  assert.deepEqual(sound.notes,[8]);assert.equal(sound.loops,0);
  sound.toggleFromButton();
  assert.equal(sound.enabled,false);assert.equal(sound.ready(),false);
  sound.toggleFromButton();sound.ctx.state='running';sound.flush();
  assert.deepEqual(sound.notes,[8,8]);
});
test('a stroke awaiting unlock plays its own note and starts the accompaniment only once',()=>{
  const sound=new AudioButtonFixture();
  sound.begin(.1,.02,500);sound.end();sound.toggleFromButton();
  sound.buffers=new Map();sound.ctx.state='running';sound.flush();sound.flush();
  assert.deepEqual(sound.notes,[1]);assert.equal(sound.loops,1);
});
test('hiding the page cancels a pending confirmation',()=>{
  const sound=new AudioButtonFixture();
  sound.toggleFromButton();sound.visibility(true);sound.visibility(false);
  sound.buffers=new Map();sound.ctx.state='running';sound.flush();
  assert.deepEqual(sound.notes,[]);assert.equal(sound.loops,0);
});

// Exercise the actual gesture handler with Safari's native interfaces replaced
// independently. In particular, a running context can still lack media output.
function mobileFixture(t,session){
  const calls=[];
  const player={
    paused:true,src:'',dataset:{src:'sound/ios-playback.wav'},
    play(){calls.push('media');this.paused=false;return Promise.resolve()},
    pause(){this.paused=true;this.onpause?.()}
  };
  t.after(()=>{delete global.window;delete global.document});
  global.window={navigator:{userAgent:'iPhone',audioSession:session},AudioContext:class{}};
  global.document={getElementById(id){assert.equal(id,'ios-playback');return player}};
  const sound=new AudioButtonFixture();
  sound.unlock=StrokeSound.Instrument.prototype.unlock;
  sound.buffers=new Map();
  sound.ctx.resume=async()=>{calls.push('resume');sound.ctx.state='running'};
  return {sound,player,calls};
}
test('iPhone selects playback in the gesture, and releases it on mute and background',t=>{
  const session={type:'auto'};
  const {sound,calls}=mobileFixture(t,session);
  sound.ctx.resume=async()=>{
    assert.equal(session.type,'playback');
    calls.push('resume');sound.ctx.state='running';
  };
  assert.equal(session.type,'auto');
  sound.toggleFromButton();assert.deepEqual(sound.notes,[8]);
  assert.deepEqual(calls,['resume']);
  sound.toggleFromButton();assert.equal(session.type,'auto');
  sound.unlock();assert.equal(session.type,'auto');
  sound.toggleFromButton();sound.visibility(true);assert.equal(session.type,'auto');
  sound.visibility(false);assert.equal(session.type,'auto');
  sound.unlock();assert.equal(session.type,'playback');
});
test('legacy iPhone retries a denied media start on a tap and plays the pending note once',async t=>{
  const {sound,player,calls}=mobileFixture(t,undefined);
  const play=player.play;
  player.play=()=>Promise.reject(Error('gesture required'));
  sound.toggleFromButton();await Promise.resolve();
  assert.equal(sound.ready(),false);assert.equal(player.src,player.dataset.src);
  player.play=play;sound.toggleFromButton();
  assert.deepEqual(calls,['resume','media']);assert.deepEqual(sound.notes,[]);
  player.onplaying();assert.equal(sound.ready(),true);assert.deepEqual(sound.notes,[8]);
  sound.unlock();assert.deepEqual(calls,['resume','media']);
  sound.visibility(true);player.onplaying();
  assert.equal(player.paused,true);assert.equal(sound.ready(),false);
  assert.deepEqual(sound.notes,[8]);assert.equal(sound.loops,0);
});
test('desktop Safari and an explicitly muted iPhone do not claim the media output',t=>{
  const session={type:'auto'};
  const {sound,player}=mobileFixture(t,session);
  sound.enabled=false;sound.unlock();assert.equal(sound.ctx.state,'suspended');
  window.navigator.userAgent='Macintosh';window.navigator.platform='MacIntel';window.navigator.maxTouchPoints=0;
  sound.toggleFromButton();assert.equal(session.type,'auto');assert.equal(player.src,'');
});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test('stage corners cover all 26 pads and the backing switch at the bottom right',()=>{
  const cells=[];
  for(let row=0;row<9;row++)for(let col=0;col<3;col++)cells.push(padAt((col+.5)/3,(row+.5)/9));
  assert.deepEqual(cells,Array.from({length:27},(_,i)=>i+1));
  assert.equal(padAt(1,1),27);
  assert.equal(padAt(0,1),25);
});
test('a fast curved or diagonal stroke sounds the cells it traverses in order',()=>{
  function crossed(path){
    const ids=[padAt(...path[0])];
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[dx,dy]=path[i];
      walkCells({x,y},{x:dx,y:dy},id=>ids.push(id));
    }
    return ids;
  }
  assert.deepEqual(crossed([[.02,.02],[.98,.98]]),[1,4,7,11,14,17,21,24,27]);
  assert.deepEqual(crossed([[.80,.61],[.10,.61],[.80,.61]]),[18,17,16,17,18]);
  assert.deepEqual(crossed([[.03,.04],[.09,.05],[.15,.05]]),[1]);
  assert.deepEqual(crossed([[.1,.04],[1/3,.04],[.4,.04]]),[1,2]);
});
test('125 BPM keeps the late-tap grace, downbeat switches and vertical roll subdivisions',()=>{
  near(when(1.035,1),1.035);
  near(when(1.037,1),1.24);
  near(when(1,1,1.92,false),2.92);
  near(when(.993,1,1.92,false),2.92);
  near(when(.993,1),1);
  assert.deepEqual([1,2,3].map(d=>rollInterval(d,0)),[.12,.06,.06]);
  assert.deepEqual([1,2,3].map(d=>rollInterval(d,3)),[.48,.24,.12]);
});

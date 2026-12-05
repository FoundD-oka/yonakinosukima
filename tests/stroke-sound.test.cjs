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
test('sound starts enabled, can be muted before the first stroke, and stays muted across tab switches',()=>{
  const sound=new AudioButtonFixture();
  assert.equal(sound.enabled,true);assert.equal(sound.ready(),false);
  sound.toggleFromButton();sound.visibility(true);sound.visibility(false);
  sound.retryPlayback();sound.begin(.1,.02,500);sound.end();
  assert.equal(sound.enabled,false);assert.equal(sound.previewPending,false);
  assert.equal(sound.began,false);assert.deepEqual(sound.queued,[]);
  assert.equal(new AudioButtonFixture().enabled,true);
});
test('unmute and retry while blocked play one confirmation without accompaniment',()=>{
  const sound=new AudioButtonFixture();
  sound.toggleFromButton();sound.toggleFromButton();sound.retryPlayback();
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
  sound.begin(.1,.02,500);sound.end();sound.retryPlayback();
  sound.buffers=new Map();sound.ctx.state='running';sound.flush();sound.flush();
  assert.deepEqual(sound.notes,[1]);assert.equal(sound.loops,1);
});
test('hiding the page cancels a pending confirmation',()=>{
  const sound=new AudioButtonFixture();
  sound.retryPlayback();sound.visibility(true);sound.visibility(false);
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
  function node(){return {connect(next){return next},disconnect(){},gain:param(),frequency:param(),Q:param(),
    threshold:param(),knee:param(),ratio:param(),delayTime:param()}}
  function param(){return {setValueAtTime(){},cancelScheduledValues(){}}}
  class Context{
    constructor(){this.state='suspended';this.currentTime=1;this.destination=node();this.sampleRate=48000}
    async resume(){calls.push('resume');this.state='running'}
    async close(){this.state='closed'}
    createGain(){return node()}
    createDynamicsCompressor(){return node()}
    createDelay(){return node()}
    createBiquadFilter(){return node()}
  }
  global.window={navigator:{userAgent:'iPhone',audioSession:session},AudioContext:Context};
  global.document={getElementById(id){assert.equal(id,'ios-playback');return player}};
  const sound=new AudioButtonFixture();
  sound.unlock=StrokeSound.Instrument.prototype.unlock;
  sound.buffers=new Map();
  sound.ctx=new Context();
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
  sound.retryPlayback();assert.deepEqual(sound.notes,[8]);
  assert.deepEqual(calls,['media','resume']);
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
  sound.retryPlayback();await Promise.resolve();
  assert.equal(sound.ready(),false);assert.equal(player.src,player.dataset.src);
  player.play=play;sound.retryPlayback();
  assert.deepEqual(calls,['resume','media']);assert.deepEqual(sound.notes,[]);
  player.onplaying();assert.equal(sound.ready(),true);assert.deepEqual(sound.notes,[8]);
  sound.unlock();assert.deepEqual(calls,['resume','media']);
  const latePlaying=player.onplaying;sound.visibility(true);latePlaying();
  assert.equal(player.paused,true);assert.equal(sound.ready(),false);
  assert.deepEqual(sound.notes,[8]);assert.equal(sound.loops,0);
});
test('iPhone hands the real mix to the playing media element and has a single direct fallback',async t=>{
  const {sound,player}=mobileFixture(t,{type:'auto'});
  const nodes=new Set([sound.ctx.destination]),track={stopped:false,stop(){this.stopped=true}};
  const dest={stream:{getTracks:()=>[track]}};
  sound.ctx.createMediaStreamDestination=()=>dest;
  sound.graph={output:{connect:n=>nodes.add(n),disconnect:n=>nodes.delete(n)}};
  player.srcObject=null;
  sound.unlock();
  assert.equal(player.srcObject,dest.stream);
  assert.deepEqual([...nodes],[sound.ctx.destination,dest]);
  player.onplaying();assert.deepEqual([...nodes],[dest]);
  player.pause();assert.ok(nodes.has(sound.ctx.destination));
  player.play=()=>Promise.reject(Error('denied'));
  sound.unlock();await Promise.resolve();
  assert.ok(sound.ready());assert.ok(nodes.has(sound.ctx.destination));
  const latePlaying=player.onplaying;
  sound.releaseMobileContext();latePlaying();
  assert.equal(sound.ctx,null);assert.ok(track.stopped);assert.equal(player.srcObject,null);
  assert.ok(!nodes.has(dest));
});
test('the next gesture recovers an interrupted or frozen context with the original decoded bank',t=>{
  const {sound}=mobileFixture(t,{type:'auto'});
  const bank=sound.buffers;
  sound.unlock();const first=sound.ctx;
  first.state='interrupted';
  sound.begin(.17,.50,500);sound.end();sound.unlock();
  assert.equal(first.state,'closed');assert.notEqual(sound.ctx,first);assert.equal(sound.buffers,bank);
  assert.deepEqual(sound.notes,[13]);assert.equal(sound.loops,1);
  const second=sound.ctx;sound.clockSample={ctx:second,time:second.currentTime,wall:performance.now()-900};
  assert.equal(sound.ready(),false);sound.retryPlayback();
  assert.equal(second.state,'closed');assert.equal(sound.enabled,true);
  assert.deepEqual(sound.notes,[13,8]);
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

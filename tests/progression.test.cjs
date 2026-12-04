const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function playfield(reduced){
  const source=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
  const noop=()=>{};
  const gradient={addColorStop:noop};
  const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient}, {
    get:(o,k)=>o[k]??noop
  });
  const elements=new Map(),box={left:0,top:0,width:900,height:500};
  function element(id){
    if(elements.has(id))return elements.get(id);
    const listeners={};
    const e={style:{},dataset:{},parentElement:{dataset:{}},classList:{toggle:noop,contains:()=>false},
      addEventListener:(type,fn)=>listeners[type]=fn,fire:(type,props)=>listeners[type]({preventDefault:noop,...props}),
      setPointerCapture:noop,hasPointerCapture:()=>true,releasePointerCapture:noop,
      getContext:()=>ctx,getBoundingClientRect:()=>box,querySelector:()=>({setAttribute:noop}),setAttribute:noop};
    elements.set(id,e);return e;
  }
  let clock=0,frame,pose;
  const events=[],timers=new Map();let timerId=0;
  const docEvents={};
  const doc={body:element('body'),getElementById:element,querySelector:()=>element('board'),querySelectorAll:()=>[],
    addEventListener:(k,fn)=>docEvents[k]=fn,createElement:()=>({getContext:()=>ctx})};
  const scope=vm.createContext({window:{addEventListener:noop},document:doc,
    setTimeout:(f,ms)=>{timers.set(++timerId,{at:clock+ms,f});return timerId;},clearTimeout:id=>timers.delete(id),
    Date:{now:()=>clock},Image:class{},performance:{now:()=>clock},
    devicePixelRatio:1,requestAnimationFrame:fn=>frame=fn,matchMedia:()=>({matches:reduced}),
    ResizeObserver:class{observe(){}},createCharacterPainter:()=>((t,p)=>{pose=p;return {};})});
  // The state tests exercise real input, deadlines and gate ownership. The
  // image painters are stubbed so these tests also run on Node without a GPU.
  for(const name of ['Storm','Earth','Night'])scope['create'+name+'Art']=()=>({});
  for(const file of ['tricks.js','fire.js','habitat.js','elements.js','element-audio.js','effects.js'])vm.runInContext(source(file),scope);
  const original=scope.createPortalPowers;
  scope.createPortalPowers=(...args)=>{
    const fx=original(...args);
    for(const name of ['cast','groundLight','vent','interior','mantle']){
      fx[name]=(...args)=>{
        const gate=name==='cast'?args[5]:name==='interior'?args[2]:args[0];
        events.push({name,role:gate?.role,id:(name==='mantle'?args[4]:gate?.mode)?.id||null});
      };
    }
    return fx;
  };
  vm.runInContext(source('game.js'),scope);
  function advance(ms,draw=true){
    clock+=ms;
    for(const [id,timer] of timers)if(timer.at<=clock){timers.delete(id);timer.f();}
    if(draw)frame(clock);
  }
  function tick(){advance(1000/60);}
  function until(state,watch=()=>{}){
    for(let n=0;n<1000;n++){
      if(element('state').textContent===state)return;
      tick();watch(pose);
    }
    throw Error('State did not reach '+state);
  }
  function mark(){element('board').fire('keydown',{key:'Enter'});}
  function reset(){element('reset-button').fire('click',{});tick();}
  function pointer(kind,x){element('board').fire('pointer'+kind,{pointerId:7,button:0,isPrimary:true,clientX:x,clientY:220});}
  function visible(yes){doc.hidden=!yes;docEvents.visibilitychange();}
  tick();return {until,tick,mark,reset,events,advance,pointer,visible,heat:()=>+doc.body.dataset.heat,pose:()=>pose};
}

function through(g){
  g.mark();g.until('出口を待っているよ');g.mark();g.until('中央で待機中');
}
const order=['fire','thunder','blizzard','surf','sand','petals','frost','fireflies','aurora','meteor'];
for(const reduced of [false,true]){
  test('all powers transfer from entry to exit, cycle, and cool in '+(reduced?'reduced':'full')+' motion',()=>{
    const g=playfield(reduced);
    for(const id of [null,null,null,null,...order,'fire']){
      g.events.length=0;g.mark();g.until('出口を待っているよ');
      assert.deepEqual([...new Set(g.events.filter(e=>e.name==='cast').map(e=>e.id))],id?[id]:[]);
      assert.equal(g.events.some(e=>e.name==='groundLight'&&e.role==='entry'&&e.id===id),!!id);
      g.events.length=0;g.mark();g.until('中央で待機中');
      assert.deepEqual([...new Set(g.events.filter(e=>e.name==='vent').map(e=>e.id))],id?[id]:[]);
    }
    g.advance(4999);assert.ok(g.heat()>0);g.advance(1,false);assert.equal(g.heat(),0);
    g.events.length=0;g.tick();assert.equal(g.pose().elementTint,null);assert.equal(g.pose().power,0);
    through(g);assert.ok(!g.events.some(e=>e.name==='cast'));
  });
}
test('waiting inside clears the live aperture at five seconds and preserves the pending exit',()=>{
  const g=playfield(false);for(let i=0;i<5;i++)through(g);
  g.mark();g.until('出口を待っているよ');g.advance(4999);assert.ok(g.heat()>0);
  g.advance(1);g.events.length=0;g.tick();
  assert.equal(g.heat(),0);assert.equal(g.events.some(e=>e.name==='interior'||e.name==='groundLight'),false);
  g.mark();g.until('中央で待機中');assert.equal(g.events.some(e=>e.name==='vent'),false);
  assert.equal(g.heat(),1);
});
test('a motionless held pointer and a backgrounded tab both expire',()=>{
  const g=playfield(false);for(let i=0;i<5;i++)through(g);
  g.advance(4300);g.pointer('down',30);g.pointer('move',90);g.advance(800);assert.ok(g.heat()>0);
  g.advance(4200,false);assert.equal(g.heat(),0);
  g.pointer('up',90);g.until('出口を待っているよ');g.mark();g.until('中央で待機中');
  for(let i=0;i<4;i++)through(g);
  g.mark();g.visible(false);g.advance(5200,false);g.visible(true);assert.equal(g.heat(),0);
  g.reset();assert.equal(g.heat(),0);
});

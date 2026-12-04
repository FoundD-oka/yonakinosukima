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
      getContext:()=>ctx,getBoundingClientRect:()=>box,querySelector:()=>({setAttribute:noop}),setAttribute:noop};
    elements.set(id,e);return e;
  }
  let clock=0,frame,pose;
  const events=[];
  const doc={body:element('body'),getElementById:element,querySelector:()=>element('board'),querySelectorAll:()=>[],
    addEventListener:noop,createElement:()=>({getContext:()=>ctx})};
  const scope=vm.createContext({window:{},document:doc,Image:class{},performance:{now:()=>clock},
    devicePixelRatio:1,requestAnimationFrame:fn=>frame=fn,matchMedia:()=>({matches:reduced}),
    ResizeObserver:class{observe(){}},createCharacterPainter:()=>((t,p)=>{pose=p;return {};})});
  for(const file of ['tricks.js','fire.js','habitat.js','effects.js'])vm.runInContext(source(file),scope);
  const original=scope.createElementalFire;
  scope.createElementalFire=(...args)=>{
    const fx=original(...args);
    for(const name of ['breath','groundLight','vent']){
      const draw=fx[name];
      fx[name]=(...args)=>{events.push({name,role:name==='breath'?'entry':args[0].role});return draw(...args);};
    }
    return fx;
  };
  vm.runInContext(source('game.js'),scope);
  function tick(){frame(clock+=1000/60);}
  function until(state,watch=()=>{}){
    for(let n=0;n<1000;n++){
      if(element('state').textContent===state)return;
      tick();watch(pose);
    }
    throw Error('State did not reach '+state);
  }
  function mark(){element('board').fire('keydown',{key:'Enter'});}
  function reset(){element('reset-button').fire('click',{});tick();}
  tick();return {until,tick,mark,reset,events};
}

for(const reduced of [false,true]){
  test('fire unlock, paired exit, rest and reset using '+(reduced?'reduced':'full')+' motion',()=>{
    const g=playfield(reduced);
    function trip(powered){
      g.events.length=0;g.mark();
      let blew=false;
      g.until('出口を待っているよ',p=>{blew ||= (p?.blow||0)>0;});
      assert.equal(blew,powered,'mouth pose');
      assert.equal(g.events.some(e=>e.name==='breath'),powered,'mouth plume');
      assert.equal(g.events.some(e=>e.name==='groundLight'&&e.role==='entry'),powered,'entry firelight');
      g.events.length=0;g.mark();g.until('中央で待機中');
      assert.equal(g.events.some(e=>e.name==='vent'&&e.role==='exit'),powered,'exit inherits its entry fire');
    }
    for(let i=0;i<4;i++)trip(false);
    trip(true);
    for(let i=0;i<303;i++)g.tick();
    trip(false);
    for(let i=1;i<4;i++)trip(false);
    trip(true);g.reset();trip(false);
  });
}

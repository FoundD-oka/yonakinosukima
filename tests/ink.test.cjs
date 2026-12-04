const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function boardWithArt(){
  const noop=()=>{},frames=[],nodes=new Map();
  const ctx=new Proxy({drawImage(im,x,y){
    const page=im.src?.match(/page-(\d+)/);
    if(page)frames.push(Number(page[1])*12+Math.round(x/1080)+3*Math.round(y/372));
  }},{get:(o,k)=>o[k]??noop});
  function node(id){
    if(nodes.has(id))return nodes.get(id);
    const listeners=new Map();
    const e={addEventListener:(key,fn)=>listeners.set(key,fn),fire:(key,ev={})=>listeners.get(key)?.({preventDefault:noop,...ev}),
      getBoundingClientRect:()=>({left:0,top:0,width:959,height:331}),setPointerCapture:noop,hasPointerCapture:()=>true,
      releasePointerCapture:noop,focus:noop,getContext:()=>ctx,pause:noop,setAttribute:noop};
    nodes.set(id,e);return e;
  }
  let raf,clock=0;
  class ImageStub{
    set src(value){this.url=value;queueMicrotask(()=>this.onload())}
    get src(){return this.url}
  }
  const env={document:{querySelector:node,addEventListener:noop},window:{devicePixelRatio:1},Image:ImageStub,
    ResizeObserver:class{observe(){}},requestAnimationFrame:cb=>raf=cb,performance:{now:()=>clock}};
  const src=fs.readFileSync(path.join(__dirname,'../dist/ink/play.js'),'utf8');
  vm.runInNewContext(src,env);
  const board=node('#playfield');
  return {frames,enter:()=>board.fire('keydown',{key:'Enter'}),restart:()=>node('#restart').fire('click'),
    hint:()=>node('#hint').textContent,
    tick:async()=>{
      await new Promise(setImmediate);
      clock+=1000/48;raf(clock);
    },
    draw:(a,b)=>{
      for(const [type,p] of [['pointerdown',a],['pointermove',[(a[0]+b[0])/2,(a[1]+b[1])/2]],['pointerup',b]]){
        board.fire(type,{isPrimary:true,button:0,pointerId:2,clientX:p[0],clientY:p[1]});
      }
    }
  };
}
test('guided play rejects a misplaced line then accepts the original lower-left portal',async()=>{
  const g=boardWithArt();for(let i=0;i<35;i++)await g.tick();
  g.draw([150,59],[270,53]);await g.tick();assert.match(g.hint(),/点線に沿って/);assert.equal(g.frames.at(-1),12);
  g.draw([90,298],[350,298]);for(let i=0;i<68;i++)await g.tick();assert.equal(g.frames.at(-1),35);
});
test('queued gestures carry the original 241 exposures to the smoke, then start a fresh game',async()=>{
  const g=boardWithArt();for(let i=0;i<30;i++)await g.tick();
  for(let n=0;n<8;n++)g.enter();
  for(let i=0;i<535;i++)await g.tick();
  assert.equal(g.frames.at(-1),240);
  assert.deepEqual([...new Set(g.frames)],Array.from({length:241},(_,i)=>i));
  g.enter();for(let i=0;i<60;i++)await g.tick();assert.equal(g.frames.at(-1),35);
  g.restart();await g.tick();assert.equal(g.frames.at(-1),0);
});

const test=require('node:test');
const assert=require('node:assert/strict');
require('../dist/ink/stroke-sound.js');
const {padAt,walkCells,when,rollInterval}=globalThis.StrokeSound;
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

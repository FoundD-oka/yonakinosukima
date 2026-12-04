// The playhead advances through the original 24 fps exposure sheet on each stroke.
// Poses retain their photographed frame registrations. Only the world-space targets move.
(() => {
'use strict';
const board=document.querySelector('#playfield'), ctx=board.getContext('2d');
const stage=document.querySelector('#stage'), cover=document.querySelector('#cover');
const hint=document.querySelector('#hint'), film=document.querySelector('#reference'), demo=document.querySelector('#demo');
const soundBtn=document.querySelector('#audio'), restart=document.querySelector('#restart');
const W=1918,H=662,fps=24;
const beats=[[13,35],[36,72],[73,84],[85,101],[102,128],[129,144],[145,200],[201,240]];
const hold=[8,28,69,81,98,125,141,200,240];
const instructions=['好きなところに線を引いてみて。','次の線から、顔を出すよ。','もう一本、裂け目を描いて。','線を引くと、次の裂け目へ。','次はどこから出てくる？','向こう側に、火の玉の行き先を描いて。','もうひとつ描いて、火の玉を跳ね返そう。','最後に、大きな裂け目をひとつ。','線を引くと、もう一度あそべるよ。'];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t, smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const pt=(x,y)=>({x,y}), plus=(a,b)=>pt(a.x+b.x,a.y+b.y), minus=(a,b)=>pt(a.x-b.x,a.y-b.y);
const times=(p,k)=>pt(p.x*k,p.y*k), lerp=(a,b,t)=>pt(mix(a.x,b.x,t),mix(a.y,b.y,t));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), unit=(a)=>times(a,1/(Math.hypot(a.x,a.y)||1));
const dot=(a,b)=>a.x*b.x+a.y*b.y, perp=v=>pt(-v.y,v.x);
const norm=p=>pt(p.x/width,p.y/height), screen=p=>pt(p.x*width,p.y*height);
let width=1,height=1,scale=1,actor,atlas,fx,fxImg={},paper,ready=false;
let gates=[],queue=[],beat=0,frame=0,rolling=false,playTime=0,waitTime=0,last=0;
let stroke=null,pointer=null,keyboard=null,inDemo=false,sound=false,ac=null,foley=null,voice=null,audioTask=null;
const image=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error(src));im.src=src});
async function data(src){const r=await fetch(src);if(!r.ok)throw Error(src);return r.json()}
const asset=name=>'ink/'+name;

// Guide endpoints are measured in the original, uncropped 1918 by 662 camera.
const cues=[
  [[.080,.903],[.387,.903]],[[.500,.012],[.500,.410]],
  [[.008,.454],[.208,.016]],[[.790,.015],[.990,.452]],
  [[.102,.120],[.218,.936]],[[.817,.035],[.925,.782]],
  [[.368,.100],[.686,.194]],[[.158,.862],[.843,.862]]
];
const pages=new Map(),pageSize=12,pageWidth=1080,pageHeight=372;
let dust=null,tracing=true,freeReady=false,loadFreeTask=null,blocked=false,invalidUntil=0;
const modeButton=document.querySelector('#mode');
function camera(){const k=Math.min(width/W,height/H);return {x:(width-W*k)/2,y:(height-H*k)/2,w:W*k,h:H*k}}
function acquire(index){
  if(index<0||index>20)return;
  if(!pages.has(index)){
    const row={im:null,promise:null};
    row.promise=image(asset('page-'+String(index).padStart(2,'0')+'.webp')).then(im=>{row.im=im;return im}).catch(err=>{pages.delete(index);throw err});
    pages.set(index,row);
  }
  return pages.get(index);
}
function warm(index){
  for(let n=index;n<=Math.min(20,index+2);n++)acquire(n).promise.catch(()=>{});
  for(const key of pages.keys())if(key<index-1||key>index+3)pages.delete(key);
}
function cue(i){const c=camera();return cues[i%8].map(([x,y])=>pt(c.x+x*c.w,c.y+y*c.h))}
function matches(points,i){
  const [a,b]=cue(i),v=minus(b,a),u=unit(v),len=dist(a,b),c=camera();
  const tol=clamp(c.h*.16,14,48);let low=1,high=0,near=0;
  for(const np of points){const p=screen(np),t=dot(minus(p,a),u)/len;
    const closest=plus(a,times(v,clamp(t)));
    if(dist(p,closest)<=tol){near++;low=Math.min(low,t);high=Math.max(high,t)}
  }
  return near>=Math.max(2,points.length*.36)&&high-low>=.12;
}
function guide(){
  if(rolling||inDemo)return;
  const [a,b]=cue(beat),k=clamp(waitTime*4,.25,1),c=camera();
  ctx.save();ctx.globalAlpha=k;ctx.lineWidth=clamp(c.h*.006,1.35,2.45);
  ctx.setLineDash([3,6]);ctx.lineCap='round';ctx.strokeStyle='#887486';ctx.beginPath();
  ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.setLineDash([]);const pulse=.5+.5*Math.sin(waitTime*4);ctx.globalAlpha=k*(.40+.2*pulse);
  ctx.beginPath();ctx.arc(a.x,a.y,3+pulse*1.8,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function paperFrame(){
  const index=Math.floor(frame/pageSize);warm(index);const im=pages.get(index)?.im;if(!im)return;
  const c=camera(),cell=frame%pageSize;ctx.fillStyle='#fcfbf7';ctx.fillRect(0,0,width,height);
  ctx.drawImage(im,cell%3*pageWidth,Math.floor(cell/3)*pageHeight,pageWidth,pageHeight,c.x,c.y,c.w,c.h);guide();
}
function chooseMode(){
  if(inDemo)exitDemo();
  tracing=!tracing;clearGame();modeButton.textContent=tracing?'自由に描く':'原作をなぞる';
  modeButton.setAttribute('aria-label',tracing?'自由に描くモードへ':'原作をなぞるモードへ');
  if(tracing){warm(0);paint()}else{loadFree().then(()=>{if(!tracing)paint()}).catch(loadError)}
}
function loadError(){hint.textContent='絵を読み込めませんでした。再読み込みしてください。'}
async function loadFree(){
  if(!loadFreeTask)loadFreeTask=Promise.all([data(asset('actor.json')),data(asset('fx.json')),image(asset('paper.webp'))]).then(async([a,x,p])=>{
    actor=a;fx=x;paper=p;const ids=Object.keys(x.clips);
    const imgs=await Promise.all([image(asset(a.image)),...ids.map(k=>image(asset(x.clips[k].image))),image(asset('dust.webp'))]);dust=imgs.at(-1);
    atlas=imgs[0];ids.forEach((id,i)=>fxImg[id]=imgs[i+1]);freeReady=true;if(!tracing){startNext();setHint()}
  }).catch(e=>{loadFreeTask=null;throw e});return loadFreeTask;
}

function resize(){
  const r=stage.getBoundingClientRect();width=Math.max(r.width,1);height=Math.max(r.height,1);
  const dpr=Math.min(2,window.devicePixelRatio||1);board.width=Math.round(width*dpr);board.height=Math.round(height*dpr);
  ctx.setTransform(board.width/width,0,0,board.height/height,0,0);
  scale=Math.min(width/(width/height<1.7?1100:1780),height/H);
  for(const g of gates)measure(g); if(ready)paint();
}
function gate(points){const g={points};measure(g);return g}
function measure(g){
  let a=g.points.map(screen);let len=0;const sums=[0];
  for(let i=1;i<a.length;i++){len+=dist(a[i-1],a[i]);sums.push(len)}
  const at=t=>{const l=t*len;let i=1;while(i<sums.length-1&&sums[i]<l)i++;return lerp(a[i-1],a[i],(l-sums[i-1])/(sums[i]-sums[i-1]||1))};
  g.p=Array.from({length:41},(_,i)=>at(i/40));g.c=g.p[20];g.len=len;
  g.t=unit(minus(g.p[25],g.p[15]));if(g.t.x<0)g.t=times(g.t,-1);
  g.n=perp(g.t);if(dot(g.n,minus(pt(width*.5,height*.45),g.c))<0)g.n=times(g.n,-1);
}
function seed(){return gate([pt(.675,.903),pt(.791,.902),pt(.954,.903)])}
function clearGame(){
  queue=[];gates=[seed()];beat=0;frame=0;rolling=false;playTime=waitTime=0;stroke=pointer=keyboard=null;blocked=false;invalidUntil=0;stopVoice();setHint();
}
function setHint(){
  hint.textContent=inDemo?'お手本を再生中':tracing?(beat===8?(rolling?'':'もう一度遊ぶときは、最初の線をなぞってね。'):beat===0?'点線をなぞると、ゲンガーが動くよ。':'次の点線をなぞってみて。'):instructions[beat];
}
function startNext(){
  if(!queue.length||rolling||inDemo||!ready||(!tracing&&!freeReady))return;
  if(beat===beats.length){const pending=queue.slice();clearGame();queue=pending}
  gates.push(gate(queue.shift()));beat++;playTime=0;waitTime=0;frame=beats[beat-1][0];rolling=true;setHint();
  segmentAudio(frame,beats[beat-1][1]+1);
}
function add(points){
  if(inDemo)return;
  if(tracing&&!matches(points,beat+queue.length)){
    invalidUntil=performance.now()+1300;hint.textContent='点線に沿って指をすべらせてね。';return
  }
  if(queue.length<8)queue.push(points);startNext();
}
function stopVoice(){if(voice){try{voice.stop()}catch{} voice=null}}
async function unlock(){
  if(!ac){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;ac=new Audio()}
  if(ac.state==='suspended')await ac.resume();
  if(!audioTask)audioTask=fetch(asset('foley.m4a')).then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).then(b=>{foley=b}).catch(()=>{audioTask=null});
  await audioTask;
}
function segmentAudio(a,b){stopVoice();if(!sound||!ac||!foley||ac.state!=='running'||b<=a)return;
  voice=ac.createBufferSource();voice.buffer=foley;const gain=ac.createGain();const now=ac.currentTime,len=(b-a)/fps;
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.90,now+.007);gain.gain.setValueAtTime(.90,now+Math.max(.008,len-.015));gain.gain.linearRampToValueAtTime(0,now+len);
  voice.connect(gain).connect(ac.destination);voice.onended=()=>gain.disconnect();voice.start(now,a/fps,len);
}
function rift(g,open=0,heat=0,life=1){
  if(!g||life<=.005)return;
  const c=g.c,ps=g.p;let upper=[],lower=[],insideA=[],insideB=[];
  const max=Math.max(1.15,Math.min(g.len*.15,51*scale));
  for(let i=0;i<ps.length;i++){const p=lerp(c,ps[i],life),t=i/(ps.length-1);
    let n=perp(unit(minus(ps[Math.min(i+1,40)],ps[Math.max(i-1,0)])));if(dot(n,g.n)<0)n=times(n,-1);
    const edge=Math.pow(Math.sin(Math.PI*t),.86);
    const thick=(Math.min(2.9,Math.max(.95,g.len*.0045))+max*open)*edge;
    upper.push(plus(p,times(n,thick)));lower.push(plus(p,times(n,-thick*.46)));
    const inner=Math.max(0,thick-Math.max(1.25,scale*6));
    insideA.push(plus(p,times(n,inner)));insideB.push(plus(p,times(n,-inner*.47)));
  }
  function shape(a,b,col){ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(a[0].x,a[0].y);for(const p of a.slice(1))ctx.lineTo(p.x,p.y);for(let i=b.length-1;i>=0;i--)ctx.lineTo(b[i].x,b[i].y);ctx.closePath();ctx.fill()}
  shape(upper,lower,'#2b0825');
  if(open>.11){let col='#6e586c';if(heat){const n=g.n,gr=ctx.createLinearGradient(c.x-n.x*max*.48,c.y-n.y*max*.48,c.x+n.x*max,c.y+n.y*max);gr.addColorStop(0,'#d56785');gr.addColorStop(.53,'#ffd798');gr.addColorStop(1,'#ec8190');col=gr}shape(insideA,insideB,col)}
}
function cel(f){return actor.frames[String(f)]}
function body(f,p,k=scale,angle=0,flip=false){
  const c=cel(f);if(!c)return;const w=c.sourceW*k,h=c.sourceH*k;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);if(flip)ctx.scale(-1,1);
  ctx.drawImage(atlas,c.x,c.y,c.w,c.h,-w*.5,-h*.5,w,h);ctx.restore();
}
function source(f){const c=cel(f);return c&&pt(c.sourceX+c.sourceW*.5,c.sourceY+c.sourceH*.5)}
// Choose a face-preserving rotation and, for reverse-direction travel, mirror the cel.
function orientation(d,native){const flip=d.x*native.x<0;const a=Math.atan2(d.y,d.x)-Math.atan2(native.y,flip?-native.x:native.x);
  return {flip,angle:Math.atan2(Math.sin(a),Math.cos(a))}}
function contact(f,g,origin,normal=pt(0,-1),k=scale,flip=false){
  const p=source(f);if(!p)return;const a=Math.atan2(g.n.y,g.n.x)-Math.atan2(normal.y,normal.x);
  const local=minus(p,origin);if(flip)local.x=-local.x;
  const u=pt(Math.cos(a),Math.sin(a)),v=perp(u);body(f,plus(g.c,times(plus(times(u,local.x),times(v,local.y)),k)),k,a,flip);
}
function flight(f,a,b,sa,sb,arc=1){
  const s=source(f);if(!s)return;
  const native=minus(sb,sa),d=minus(b,a),v=unit(native),u=unit(d);
  const along=dot(minus(s,sa),v)/(dist(sa,sb)||1),across=dot(minus(s,sa),perp(v));
  const o=orientation(d,native);
  const p=plus(lerp(a,b,along),times(perp(u),across*scale*(o.flip?-1:1)*arc));
  body(f,p,scale,o.angle,o.flip);
}
function tile(id,index,p,k,angle=0){
  const c=fx.clips[id],rect=c.frames[clamp(Math.floor(index),0,c.frames.length-1)];
  const [sx,sy,sw,sh,dx,dy]=rect;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
  ctx.drawImage(fxImg[id],sx,sy,sw,sh,(dx-c.origin[0])*k,(dy-c.origin[1])*k,sw*k,sh*k);ctx.restore();
}
function ball(t,a,b,k=1){if(t<0||t>1)return;tile('orb',Math.floor(t*5)%5,lerp(a,b,t),scale*k,Math.atan2(b.y-a.y,b.x-a.x))}
function vent(g,f,weight=1){if(!g||f<0||weight<=0)return;tile('vent',f,g.c,Math.min(scale*1.65,g.len/192)*weight,Math.atan2(g.n.y,g.n.x))}
const vel=(g,t)=>plus(g.c,times(g.n,t*scale));
function floating(g){
  const v=minus(pt(width*.5,height*.45),g.c),direction=unit(v);
  return pt(clamp(g.c.x+direction.x*335*scale,85*scale,width-85*scale),clamp(g.c.y+direction.y*335*scale-height*.11,104*scale,Math.max(108*scale,height-365*scale)));
}
function stable(f,g){
  if(beat===0||beat===1){const origin=beat?pt(421,600):pt(1548,604);contact(f,g,origin);return}
  if(beat===2){contact(f,g,pt(954,0),pt(0,1),Math.min(scale,g.len/370+.14*scale));return}
  if(beat===3||beat===4){const o=beat===3?pt(273,160):pt(1560,190),n=beat===3?unit(pt(.58,.81)):unit(pt(-.58,.81));contact(f,g,o,n);return}
  if(beat===5||beat===6){const base=gates[5],p=floating(base),s=source(f);if(!s)return;const dest=beat===6?gates[6].c:pt(width*.5,height*.45);
    const flip=dest.x<p.x;const d=minus(s,pt(648,251));
    body(f,plus(p,pt(d.x*(flip?-1:1)*scale,d.y*scale)),scale,0,flip);return}
  if(beat===7){body(200,vel(g,120));return}
}
function finale(g,f){
  const c=fx.clips.finale,k=Math.min(width/c.width,height/c.height)*1.03;
  // Free placement is retained while the original wide flare and smoke have room to read.
  const n=g.n,t=g.t;let angle=Math.atan2(t.y,t.x);
  if(dot(pt(Math.sin(angle),-Math.cos(angle)),n)<0)angle+=Math.PI;
  tile('finale',f-201,g.c,k,angle);
}
function rally(f,a,b,d){
  const stageL=a.c,stageR=b.c,mid=lerp(stageL,stageR,.5);
  const side=unit(minus(stageR,stageL)),sideN=perp(side);const normal=dot(sideN,minus(d.c,mid))>=0?sideN:times(sideN,-1);
  function map(p){const u=(p.x-220)/1450,v=(p.y-310)/310;
    const centerAmount=.70*Math.sin(Math.PI*clamp(u));
    const center=lerp(lerp(stageL,stageR,u),plus(lerp(stageL,stageR,u),minus(d.c,mid)),centerAmount);
    return plus(center,times(normal,v*scale*242))}
  rift(a,.86,1);rift(b,.90,1);rift(d,.66,1,smooth((f-144)/5));
  if(f>=150&&f<189){const mirror=pt(clamp(2*mid.x-d.c.x,width*.10,width*.90),clamp(2*mid.y-d.c.y,height*.10,height*.90));
    const edge=times(d.t,Math.min(d.len*.42,330*scale));const m=gate([norm(minus(mirror,edge)),norm(plus(mirror,edge))]);rift(m,.62,1,smooth((f-149)/5))}
  if(f>=145&&f<178)vent(a,(f-145)%15,.96);if(f>147)vent(b,(f-148)%15);
  if(f>150&&f<164)ball((f-151)%7/6,b.c,a.c);
  if(f>=166&&f<199)ball((f-166)%10/9,(f%20<10?a:b).c,(f%20<10?b:a).c,.88);
  const s=source(f);if(!s)return;
  const flip=stageR.x<stageL.x,angle=Math.atan2(side.y,side.x)-(flip?Math.PI:0);
  const c=cel(f),p=map(s);
  if(c.sourceW>650){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);if(flip)ctx.scale(-1,1);const w=c.sourceW*dist(stageL,stageR)/1450,h=c.sourceH*scale;ctx.drawImage(atlas,c.x,c.y,c.w,c.h,-w*.5,-h*.5,w,h);ctx.restore()}else body(f,p,scale,angle,flip);
}
function dustPuff(g,index,direction){
  if(!dust||index<0||index>14)return;
  const i=Math.floor(index),k=scale*.87,dir=direction>=0?1:-1;
  ctx.save();ctx.translate(g.c.x,g.c.y);ctx.rotate(Math.atan2(g.t.y,g.t.x));ctx.scale(dir,1);
  ctx.drawImage(dust,i%5*310,Math.floor(i/5)*172,310,172,100*k,-172*k,310*k,172*k);ctx.restore();
}
function tableau(){
  const f=frame,g=gates[beat],prev=gates[beat-1];
  if(beat===0){rift(g,0);stable(f,g);return}
  if(beat===8){finale(g,f);return}
  if(beat===7){rally(f,gates[5],gates[6],g);return}
  if(!rolling){
    rift(g,beat===5?.60:beat===6?.88:0,beat===6?1:0);
    if(beat===6){rift(gates[5],.54);vent(g,(Math.floor(waitTime*fps)%15),.75)}
    stable(f,g);return;
  }
  if(beat===1){
    rift(prev,0,0,1-smooth((f-17)/6));rift(g,0,0,smooth((f-14)/6));
    if(f>=15&&f<26)dustPuff(prev,f-13,g.c.x<prev.c.x?1:-1);
    if(f>=20)dustPuff(g,f-20,g.c.x<prev.c.x?1:-1);
    if(f<=13)contact(f,prev,pt(1548,604));else if(f<20)flight(f,prev.c,g.c,pt(1548,604),pt(421,600));else contact(f,g,pt(421,600));
  }else if(beat===2){
    rift(prev,0,0,1-smooth((f-39)/9));
    if(f<41){contact(f,prev,pt(421,600));return}
    const pulse=f<59?smooth((f-46)/4)*.18:smooth((f-59)/5);
    rift(g,.28*pulse,0,pulse);
    if(f>=62)contact(f,g,pt(954,0),pt(0,1),Math.min(scale,g.len/370+.14*scale));
  }else if(beat===3){
    rift(prev,.15,0,1-smooth((f-74)/8));rift(g,.08,0,smooth((f-72)/4));
    if(f<78){
      const tail=vel(prev,236),arrive=vel(g,123);
      flight(f,tail,arrive,pt(955,396),pt(328,323),.9);
    }else stable(f,g);
  }else if(beat===4){
    rift(prev,.12,0,1-smooth((f-85)/9));rift(g,.12,0,smooth((f-85)/7));
    if(f<95){
      const openAt=vel(prev,105),arrive=vel(g,114);
      flight(f,openAt,arrive,pt(255,295),pt(1470,305));
    }else stable(f,g);
  }else if(beat===5){
    rift(prev,.12,0,1-smooth((f-107)/6));rift(g,.64*smooth((f-114)/6),0,smooth((f-113)/5));
    if(f<110)contact(f,prev,pt(1560,190),unit(pt(-.58,.81)));
    if(f>=119&&f<=121){const p=floating(g);flight(f,g.c,p,pt(298,365),pt(603,303),.65)}
    if(f>121)stable(f,g);
  }else if(beat===6){
    const p=floating(prev),target=g.c;
    const s=source(f),flip=target.x<p.x;
    let character=p;
    if(s){const d=minus(s,pt(648,251));character=plus(p,pt(d.x*(flip?-1:1)*scale,d.y*scale))}
    const mouth=plus(character,pt((flip?-1:1)*74*scale,-15*scale));
    rift(prev,.53);const open=smooth((f-135)/5);rift(g,.90*open,1,open);
    if(s)body(f,character,scale,0,flip);
    if(f>=132&&f<=137)ball((f-131)/6,mouth,target);
    if(f>=137)vent(g,f-137);
  }
}
function inkLine(points){
  if(!points?.length)return;ctx.beginPath();ctx.strokeStyle='#45253c';ctx.lineWidth=Math.max(1.8,2.8*scale);
  ctx.lineCap='round';ctx.lineJoin='round';const p=screen(points[0]);ctx.moveTo(p.x,p.y);
  for(const v of points.slice(1)){const q=screen(v);ctx.lineTo(q.x,q.y)}ctx.stroke();
}
function paint(){
  if(!ready||inDemo)return;
  if(tracing)paperFrame();
  else if(!freeReady){ctx.fillStyle='#fcfbf7';ctx.fillRect(0,0,width,height);return}
  else {ctx.fillStyle='#fcfbf7';ctx.fillRect(0,0,width,height);ctx.drawImage(paper,0,0,width,height);tableau()}
  if(stroke)inkLine(stroke);
  if(keyboard){const k=screen(keyboard);ctx.save();ctx.strokeStyle='#715267';ctx.setLineDash([3,4]);ctx.strokeRect(k.x-17,k.y-6,34,12);ctx.restore()}
}
function step(dt){
  if(!ready||inDemo||(!tracing&&!freeReady))return;
  if(tracing&&rolling){
    const next=Math.min(beats[beat-1][1],beats[beat-1][0]+Math.floor((playTime+dt)*fps));
    const i=Math.floor(next/pageSize);warm(i);
    if(!pages.get(i)?.im){if(!blocked)stopVoice();blocked=true;return}
    if(blocked){blocked=false;segmentAudio(frame,beats[beat-1][1]+1)}
  }
  if(invalidUntil&&performance.now()>=invalidUntil){invalidUntil=0;setHint()}
  if(rolling){playTime+=dt;const [a,b]=beats[beat-1];frame=Math.min(b,a+Math.floor(playTime*fps));
    if(playTime>=(b-a+1)/fps){rolling=false;waitTime=0;frame=tracing?b:hold[beat];setHint();startNext()}
  }else{
    waitTime+=dt;
    if(beat===0)frame=Math.min(12,Math.floor(waitTime*fps));
    else if(tracing)frame=beats[beat-1][1];
    else if(beat===1)frame=25+Math.floor(waitTime*7)%8;
    else if(beat===2)frame=67+Math.floor(waitTime*5)%6;
    else if(beat===3)frame=79+Math.floor(waitTime*5)%6;
    else if(beat===4)frame=96+Math.floor(waitTime*5)%5;
    else if(beat===5)frame=123+Math.floor(waitTime*5)%6;
    else frame=hold[beat];
  }
}
function animate(now){
  const dt=last?clamp((now-last)/1000,0,.16):0;last=now;step(dt);paint();requestAnimationFrame(animate);
}
function exitDemo(reset=false){
  film.pause();inDemo=false;film.hidden=true;board.hidden=false;demo.textContent='お手本を見る';demo.setAttribute('aria-pressed','false');
  document.querySelector('#source-link').hidden=true;last=0;
  if(reset)clearGame();else{setHint();if(rolling)segmentAudio(frame,beats[beat-1][1]+1)}paint();
}
function enterDemo(){
  inDemo=true;document.querySelector('#source-link').hidden=false;stopVoice();stroke=pointer=null;film.src=film.getAttribute('src')||asset('reference.mp4');
  film.currentTime=0;film.hidden=false;board.hidden=true;cover.hidden=true;film.muted=!sound;demo.textContent='あそびに戻る';demo.setAttribute('aria-pressed','true');setHint();
  film.play().catch(()=>{if(inDemo){film.controls=true;hint.textContent='再生ボタンでお手本を見る。'}});
}
demo.addEventListener('click',()=>inDemo?exitDemo():enterDemo());
film.addEventListener('ended',()=>exitDemo());
restart.addEventListener('click',()=>{exitDemo(true);board.focus({preventScroll:true})});
soundBtn.addEventListener('click',async()=>{
  sound=!sound;film.muted=!sound;
  soundBtn.setAttribute('aria-pressed',String(sound));const label=sound?'音をオフにする':'音をオンにする';soundBtn.setAttribute('aria-label',label);soundBtn.title=label;
  document.querySelector('#wave').setAttribute('d',sound?'M16 8c2 2 2 6 0 8m3-11c4 4 4 10 0 14':'m16 9 5 6m0-6-5 6');
  if(!sound){stopVoice();return}await unlock();if(sound&&!inDemo&&rolling)segmentAudio(frame,beats[beat-1][1]+1);
});
function eventPoint(e){const r=board.getBoundingClientRect();return pt(clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height))}
function append(p){if(!stroke.length||dist(screen(p),screen(stroke[stroke.length-1]))>=1.25)stroke.push(p)}
board.addEventListener('pointerdown',e=>{if(inDemo||!e.isPrimary||e.button!==0||pointer!==null)return;e.preventDefault();keyboard=null;pointer=e.pointerId;stroke=[];board.setPointerCapture(pointer);append(eventPoint(e))});
board.addEventListener('pointermove',e=>{if(pointer!==e.pointerId)return;for(const v of [...(e.getCoalescedEvents?.()||[]),e])append(eventPoint(v))});
board.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;append(eventPoint(e));let path=stroke;pointer=null;stroke=null;
  if(board.hasPointerCapture(e.pointerId))board.releasePointerCapture(e.pointerId);
  if(path.length<2||!path.some(p=>dist(screen(p),screen(path[0]))>=10)){hint.textContent='指をすべらせて、短い線を一本。';return}
  add(path);
});
function cancel(e){if(e.pointerId===pointer){pointer=null;stroke=null}}
board.addEventListener('pointercancel',cancel);board.addEventListener('lostpointercapture',cancel);
board.addEventListener('keydown',e=>{
  if(!['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||e.repeat&&(e.key==='Enter'||e.key===' '))return;
  e.preventDefault();if(tracing&&(e.key==='Enter'||e.key===' ')){add(cue(beat+queue.length).map(norm));keyboard=null;return}
  keyboard??=pt(beat%2===0?.27:.71,.56);
  if(e.key==='Enter'||e.key===' '){const p=keyboard;add([pt(clamp(p.x-.10),clamp(p.y+.035)),pt(clamp(p.x+.10),clamp(p.y-.035))]);keyboard=null;return}
  keyboard=pt(clamp(keyboard.x+({'ArrowLeft':-.045,'ArrowRight':.045}[e.key]||0),.1,.9),clamp(keyboard.y+({'ArrowUp':-.055,'ArrowDown':.055}[e.key]||0),.12,.88));
});
document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){stopVoice();film.pause()}else if(inDemo)film.play().catch(()=>{});else if(rolling)segmentAudio(frame,beats[beat-1][1]+1)});
modeButton.addEventListener('click',chooseMode);
new ResizeObserver(resize).observe(stage);resize();clearGame();
warm(0);
acquire(0).promise.then(()=>{
  ready=true;cover.hidden=true;startNext();paint();requestAnimationFrame(animate);
}).catch(loadError);
})();

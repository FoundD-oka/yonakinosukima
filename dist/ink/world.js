// The simulation lives in stage units, with y pointing down. It never reads a render frame.
(function(root){
'use strict';
const P=(x,y)=>({x,y}), plus=(a,b)=>P(a.x+b.x,a.y+b.y), sub=(a,b)=>P(a.x-b.x,a.y-b.y);
const mul=(a,v)=>P(a.x*v,a.y*v), dot=(a,b)=>a.x*b.x+a.y*b.y;
const cross=(a,b)=>a.x*b.y-a.y*b.x, length=a=>Math.hypot(a.x,a.y);
const unit=a=>mul(a,1/(length(a)||1)), dist=(a,b)=>length(sub(a,b));
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n)), mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>P(mix(a.x,b.x,t),mix(a.y,b.y,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const tau=Math.PI*2;
function path(raw){
  if(!Array.isArray(raw))return null;
  const vertices=[];let total=0;const arc=[];
  for(const v of raw){
    if(!Number.isFinite(v.x)||!Number.isFinite(v.y))continue;
    const d=vertices.length?dist(vertices.at(-1),v):0;
    if(vertices.length&&d<.9)continue;
    total+=d;vertices.push(P(v.x,v.y));arc.push(total);
  }
  if(total<12||vertices.length<2)return null;
  // Equal arc-length samples keep long coalesced or very sparse pen events equivalent.
  const steps=clamp(Math.ceil(total/6),10,100),points=[];
  let j=1;
  for(let i=0;i<=steps;i++){
    const d=i/steps*total;
    while(j<arc.length-1&&arc[j]<d)j++;
    points.push(lerp(vertices[j-1],vertices[j],(d-arc[j-1])/(arc[j]-arc[j-1])));
  }
  return {points,length:total,...axis(points,Math.floor(steps/2))};
}
function axis(points,i){
  const tangent=unit(sub(points[Math.min(points.length-1,i+2)],points[Math.max(0,i-2)]));
  return {center:points[i],tangent,normal:P(tangent.y,-tangent.x)};
}
function intersect(from,to,points){
  const v=sub(to,from);let hit=null;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],s=sub(points[i],a),den=cross(v,s);if(Math.abs(den)<1e-7)continue;
    const ap=sub(a,from),t=cross(ap,s)/den,u=cross(ap,v)/den;
    if(t>=0&&t<=1&&u>=0&&u<=1&&(!hit||t<hit.t))hit={t,pos:lerp(from,to,t),index:i,pathPosition:(i-1+u)/(points.length-1)};
  }return hit;
}
function ballistic(a,b,duration,gravity){
  return P((b.x-a.x)/duration,(b.y-a.y)/duration-.5*gravity*duration);
}
function integrate(body,g,dt){
  body.x+=body.vx*dt;body.y+=body.vy*dt+g*dt*dt*.5;body.vy+=g*dt;
}
const shotMotion={
  fire:{speed:21,gravity:1.5,exitSpeed:13,exitGravity:1.25},
  ice:{speed:17,gravity:5.8,exitSpeed:11,exitGravity:4.4,eruptionLife:1.62},
  thunder:{speed:33,gravity:.15,exitSpeed:19,exitGravity:.12}
};
class World{
  constructor(w,h,edition='fire'){this.width=w;this.height=h;this.shot=shotMotion[edition]||shotMotion.fire;this.reset()}
  get r(){return clamp(Math.min(this.width*.077,this.height*.132),15,86)}
  get home(){return P(this.width*.5,this.height*.67)}
  reset(){
    this.time=0;this.seq=0;this.gates=[];this.pairs=[];this.orbs=[];this.marks=[];this.events=[];
    this.motionRate=1;
    this.combo=0;this.idleAge=0;this.crossed=false;this.nextExit=null;this.focus=null;this.active=null;this.aim=null;
    this.lastEntryStyle=null;this.lastExitVelocity=null;this.passages=0;this.fireHits=0;this.relays=0;
    this.actor={...this.home,vx:0,vy:0};this.facing=.1;this.spin=0;this.impact=0;this.arc=null;this.set('idle');
  }
  set(state){this.state=state;this.age=0;this.idleAge=0}
  notify(kind,power=1,detail){this.events.push({kind,power,...detail});if(this.events.length>32)this.events.shift()}
  noteDrawing(){if(this.state==='inside'||this.state==='idle')this.idleAge=0}
  clearPower(){
    this.combo=0;this.orbs=[];this.marks=[];this.events=[];this.impact=0;
    for(const g of this.gates){g.heat=0;g.charge=0;g.pending=[]}
  }
  elapsedAway(seconds){if((this.state==='idle'||this.state==='inside')&&seconds>0){this.idleAge+=seconds;if(this.idleAge>=5)this.clearPower()}}
  resize(w,h){
    if(w===this.width&&h===this.height)return;
    const sx=w/this.width,sy=h/this.height,move=p=>P(p.x*sx,p.y*sy);
    this.width=w;this.height=h;
    Object.assign(this.actor,move(this.actor),{vx:this.actor.vx*sx,vy:this.actor.vy*sy});
    for(const g of this.gates){
      const i=g.contactIndex;
      const p=path(g.points.map(move));if(!p)continue;
      const sign=dot(g.normal,P(g.tangent.y,-g.tangent.x))>=0?1:-1;
      const newIndex=Math.round(i/(g.points.length-1)*(p.points.length-1));
      Object.assign(g,p,axis(p.points,newIndex),{contactIndex:newIndex});g.normal=mul(g.normal,sign);
    }
    for(const o of this.orbs){Object.assign(o,move(o),{vx:o.vx*sx,vy:o.vy*sy});o.trail=o.trail.map(move)}
    for(const m of this.marks)Object.assign(m,move(m));
    if(this.aim)this.aim=move(this.aim);
    if(this.arc){
      this.arc.target=move(this.arc.target);this.arc.gravity*=sy;
      if(this.state==='jump'){this.arc.target=this.approach();const v=ballistic(this.actor,this.arc.target,Math.max(.035,this.arc.duration-this.age),this.arc.gravity);this.actor.vx=v.x;this.actor.vy=v.y}
    }
    if(this.state==='idle')Object.assign(this.actor,this.home);
  }
  drawLine(raw){
    const shape=path(raw);if(!shape)return false;
    const role=this.nextExit?'exit':'entry';
    const g={...shape,contactIndex:Math.floor((shape.points.length-1)/2),role,id:++this.seq,seed:this.seq*1.73,
      heat:0,charge:0,alpha:1,opening:0,pending:[],spent:null,other:null,birth:this.time};
    this.gates.push(g);
    if(this.nextExit){const pair=this.nextExit;pair.exit=g;g.other=pair.entry;pair.entry.other=g;this.nextExit=null}
    else{const pair={entry:g,exit:null};this.nextExit=pair;this.pairs.push(pair)}
    this.aim=g.center;this.noteDrawing();this.notify('draw',.3);
    this.dispatch();return true;
  }
  dispatch(){
    if(this.state==='inside'&&this.active?.exit){this.beginExit();return}
    if(this.pairs.length&&(['idle','return','land'].includes(this.state)||(this.state==='out'&&this.age>.11))){
      const pair=this.pairs.shift();
      if(!this.catchOnTrajectory(pair))this.beginEntry(pair);
    }
  }
  catchOnTrajectory(pair){
    if(this.state!=='out'&&this.state!=='return')return false;
    const gravity=this.state==='return'?this.arc.gravity:this.r*16;
    const horizon=this.state==='return'?Math.min(.24,this.arc.duration-this.age):.24;
    const predicted={...this.actor};let before=P(predicted.x,predicted.y),hit=null;
    for(let t=0;t<horizon&&!hit;t+=1/120){
      integrate(predicted,gravity,1/120);hit=intersect(before,predicted,pair.entry.points);before=P(predicted.x,predicted.y);
    }
    if(!hit)return false;
    const g=pair.entry;this.active=pair;this.focus=g;this.lastEntryStyle='intercept';
    Object.assign(g,axis(g.points,hit.index),{center:hit.pos,contactIndex:hit.index});
    if(dot(sub(this.actor,g.center),g.normal)<0)g.normal=mul(g.normal,-1);
    this.catchGravity=gravity;this.arc=null;this.set('catch');return true;
  }
  beginEntry(pair){
    this.active=pair;const g=pair.entry;this.focus=g;
    const pts=g.points;let idx=Math.floor((pts.length-1)/2),best=Infinity;
    for(let i=Math.ceil(pts.length*.26);i<pts.length*.74;i++){
      const cost=dist(this.actor,pts[i])+Math.abs(i/(pts.length-1)-.5)*g.length*.95;
      if(cost<best){idx=i;best=cost}
    }
    Object.assign(g,axis(pts,idx),{contactIndex:idx});
    if(dot(sub(this.actor,g.center),g.normal)<0)g.normal=mul(g.normal,-1);
    const d=dist(this.actor,g.center)/this.r;
    const straight=dist(pts[0],pts.at(-1))/g.length;
    this.lastEntryStyle=this.combo>=4&&d>5.4&&straight>.90?'shadowDash':d<2.7?'tuck':d>6.2?'somersault':'pounce';
    this.coil=clamp(.13+d*.024,.16,.41)+(this.combo>=4?.16:0);
    this.cast=false;this.inAir=['out','return'].includes(this.state);
    this.actor.vx*=this.inAir?.67:.17;this.actor.vy*=this.inAir?.55:.17;
    this.arc=null;this.spin=angleDelta(0,this.spin);this.set('windup');
  }
  approach(){
    const g=this.focus,a=this.actor;
    const standoff=Math.min(this.r*.92,Math.max(this.r*.38,dist(a,g.center)*.42));
    return plus(g.center,mul(g.normal,standoff));
  }
  launch(){
    const a=this.actor,r=this.r,target=this.approach(),delta=sub(target,a),d=length(delta);
    const dash=this.lastEntryStyle==='shadowDash';
    const duration=dash?clamp(.11+d/r*.012,.15,.29):clamp(.12+Math.sqrt(d/r)*.115,.16,.64),nominal=r*(dash?8:22);
    // Limit the apex by the available vertical room, keeping a real quadratic arc.
    const headroom=Math.max(0,Math.min(a.y,target.y)-r*.80);
    const gravity=Math.min(nominal,8*headroom/(duration*duration));
    const v=ballistic(a,target,duration,gravity);a.vx=v.x;a.vy=v.y;
    this.arc={target,duration,gravity,spin0:this.spin,direction:delta.x>=0?1:-1};
    this.notify('jump',clamp(d/(r*8),.22,1));this.set('jump');
  }
  dive(){
    const g=this.focus;
    this.actor.vx=-g.normal.x*this.r*8;this.actor.vy=-g.normal.y*this.r*8;
    this.spin=angleDelta(0,this.spin);this.set('dive');
  }
  beginExit(){
    const g=this.active.exit;this.focus=g;const r=this.r;
    this.squeeze=clamp(g.length/(r*1.95),.34,1);
    Object.assign(this.actor,plus(g.center,mul(g.normal,-r*1.05)),{vx:0,vy:0});
    this.spin=Math.atan2(g.normal.y,g.normal.x)+Math.PI/2;
    this.hang=g.normal.y>.48;this.reveal=.24+(1-this.squeeze)*.23;
    this.notify('peek');this.set('peek');
  }
  release(){
    const g=this.focus,r=this.r;this.combo++;this.passages++;
    const speed=r*clamp(5.1+g.length/r*.57,5.7,12.2);
    const bend=cross(g.tangent,unit(sub(g.points.at(-1),g.points[0])));
    const v=plus(mul(g.normal,speed),mul(g.tangent,r*bend*1.8));
    this.actor.vx=v.x;this.actor.vy=v.y;this.lastExitVelocity={...v};
    g.spent=this.time;this.active.entry.spent=this.time;
    this.mark('puff',g.center,g.normal,.64);this.notify('pop',clamp(speed/(r*11)));
    this.active=null;this.arc=null;this.set('out');this.aim=null;
  }
  goHome(){
    const a=this.actor,r=this.r,target=this.home,d=dist(a,target);
    if(d<r*.20){this.land();return}
    const duration=clamp(.24+Math.sqrt(d/r)*.14,.28,.79);
    const grav=Math.min(r*20,8*Math.max(0,Math.min(a.y,target.y)-r*.8)/(duration*duration));
    const v=ballistic(a,target,duration,grav);a.vx=v.x;a.vy=v.y;
    this.arc={target,duration,gravity:grav,spin0:this.spin};this.set('return');
  }
  land(){
    Object.assign(this.actor,this.home,{vx:0,vy:0});this.arc=null;this.spin=0;this.set('land');this.notify('land',.3);
  }
  mark(kind,p,n,power){
    const life=kind==='eruption'?(this.shot.eruptionLife??1.12):kind==='puff'?.52:.43;
    this.marks.push({kind,x:p.x,y:p.y,nx:n.x,ny:n.y,age:0,life,seed:++this.seq*.723,power});
    if(this.marks.length>90)this.marks.shift();
  }
  mouthPoint(){
    const v=this.view(),p=this.mouthLocal?.(v.pose)||P(this.facing*.58,.25);
    const x=p.x*this.r*v.sx,y=p.y*this.r*v.sy,c=Math.cos(v.angle),s=Math.sin(v.angle);
    return P(v.x+c*x-s*y,v.y+s*x+c*y);
  }
  exhale(){
    const p=this.mouthPoint(),toward=sub(this.focus.center,p);
    const speed=this.r*this.shot.speed;
    const t=Math.max(.07,length(toward)/speed),gravity=this.r*this.shot.gravity;
    const v=ballistic(p,this.focus.center,t,gravity);
    this.orbs.push({x:p.x,y:p.y,vx:v.x,vy:v.y,gravity,energy:clamp(.34+.13*(this.combo-4)),age:0,
      trail:[],hops:0,ignore:0,lock:0,travel:0});this.notify('cast');
  }
  emit(g,packet){
    const r=this.r,dir=g.normal,p=plus(g.center,mul(dir,r*.17));
    const v=mul(dir,r*(this.shot.exitSpeed+packet.energy*6));
    this.orbs.push({...packet,x:p.x,y:p.y,vx:v.x,vy:v.y,gravity:r*this.shot.exitGravity,age:0,trail:[],lock:.095,ignore:g.id,travel:0});
    g.heat=1;g.charge=packet.energy;g.chargePosition=g.contactIndex/(g.points.length-1);
    this.mark('impact',g.center,dir,packet.energy);
  }
  strike(g,o,hit){
    this.fireHits++;g.heat=1;g.charge=Math.max(g.charge,o.energy);
    g.chargePosition=hit.pathPosition;
    const power=clamp(o.energy+.20),at={hops:o.hops,x:hit.pos.x};this.mark('impact',hit.pos,g.normal,power);this.notify('hit',power,at);
    if(o.hops>=1){this.relays++;this.mark('eruption',hit.pos,g.normal,power);this.notify('eruption',power,at);
      if(dist(this.actor,hit.pos)<this.r*4)this.impact=1}
    if(o.hops>=4)return;
    const packet={hops:o.hops+1,energy:power};
    if(g.other){this.emit(g.other,packet)}
    else{g.pending.push(packet);if(g.pending.length>4)g.pending.shift()}
  }
  stepOrbs(dt){
    const current=this.orbs;this.orbs=[];
    for(const o of current){
      o.age+=dt;o.lock-=dt;const p=P(o.x,o.y);integrate(o,o.gravity,dt);o.travel+=dist(p,o);
      if(!o.trail.length||dist(o.trail.at(-1),o)>this.r*.14){o.trail.push(p);if(o.trail.length>13)o.trail.shift()}
      let best=null,gate=null;
      for(const g of this.gates){
        if((o.lock>0&&o.ignore===g.id)||g.alpha<.22)continue;
        const hit=intersect(p,o,g.points);if(hit&&(!best||hit.t<best.t)){best=hit;gate=g}
      }
      if(gate){this.strike(gate,o,best);continue}
      if(o.age<4.2&&o.x> -this.r&&o.y> -this.r&&o.x<this.width+this.r&&o.y<this.height+this.r)this.orbs.push(o);
    }
    for(const g of this.gates)if(g.other&&g.pending.length){for(const packet of g.pending)this.emit(g.other,packet);g.pending=[]}
  }
  stepActor(dt,realDt){
    const r=this.r,a=this.actor;this.age+=dt;
    this.dispatch();
    const g=this.focus;
    const aim=['windup','jump','catch','dive'].includes(this.state)?g.center:this.aim;
    let desired=aim?clamp((aim.x-a.x)/(r*2),-1,1):clamp(a.vx/(r*4),-.85,.85);
    if(!aim&&this.state==='idle')desired=.15*Math.sin(this.time*1.5);
    this.facing=mix(this.facing,desired,1-Math.exp(-dt*13));
    if(this.state==='idle'||this.state==='inside'){
      const was=this.idleAge;this.idleAge+=realDt;
      if(was<5&&this.idleAge>=5)this.clearPower();
    }
    switch(this.state){
      case 'windup':{
        if(this.inAir){const damping=Math.exp(-dt*9);a.x+=a.vx*dt;a.y+=a.vy*dt;a.vx*=damping;a.vy*=damping}
        if(this.combo>=4&&!this.cast&&this.age>=this.coil*.62){this.cast=true;this.exhale()}
        if(this.age>=this.coil)this.launch();break;
      }
      case 'jump':{
        const arc=this.arc;integrate(a,arc.gravity,dt);
        const u=clamp(this.age/arc.duration),roll=this.lastEntryStyle==='somersault'?tau:0;
        this.spin=arc.spin0*(1-ease(u))+arc.direction*roll*ease(u);
        if(u>=1){Object.assign(a,arc.target);this.dive()}break;
      }
      case 'catch':{
        const before=P(a.x,a.y);integrate(a,this.catchGravity,dt);
        const hit=intersect(before,a,g.points);
        if(hit){Object.assign(a,hit.pos);this.dive();this.crossed=true;this.mark('puff',hit.pos,g.normal,.80);this.notify('swallow')}
        else if(this.age>.27)this.beginEntry(this.active);
        break;
      }
      case 'dive':{
        const before=P(a.x,a.y);integrate(a,0,dt);
        if(!this.crossed&&intersect(before,a,g.points)){this.crossed=true;this.mark('puff',g.center,g.normal,.64);this.notify('swallow')}
        if(dot(sub(a,g.center),g.normal)<-r*1.6){Object.assign(a,g.center,{vx:0,vy:0});this.crossed=false;this.set('inside');this.dispatch()}break;
      }
      case 'peek':{
        const u=ease(this.age/this.reveal);
        Object.assign(a,plus(g.center,mul(g.normal,r*mix(-1.05,.63,u))));
        if(this.age>=this.reveal+(this.hang?.34:.115))this.release();break;
      }
      case 'out':{
        integrate(a,r*16,dt);const edge=r*.57;
        for(const [p,v,limit] of [['x','vx',this.width],['y','vy',this.height]]){
          if(a[p]<edge&&a[v]<0||a[p]>limit-edge&&a[v]>0){
            a[p]=clamp(a[p],edge,limit-edge);a[v]*=-.51;this.impact=.7;this.mark('puff',a,P(p==='x'?Math.sign(a[v]):0,p==='y'?Math.sign(a[v]):0),.52);
          }
        }
        this.spin+=angleDelta(this.spin,0)*(1-Math.exp(-dt*7));
        if(this.age>.23&&a.vy>r*2||this.age>.65)this.goHome();break;
      }
      case 'return':{
        integrate(a,this.arc.gravity,dt);this.spin+=angleDelta(this.spin,0)*(1-Math.exp(-dt*8));
        if(this.age>=this.arc.duration)this.land();break;
      }
      case 'land':if(this.age>.21){this.focus=null;this.aim=null;this.set('idle')}break;
    }
  }
  step(dt){
    this.time+=dt;this.impact=Math.max(0,this.impact-2.8*dt);
    // The current trip is already being served. Only count strokes waiting
    // behind it, including a lone entrance whose exit has yet to be drawn.
    const pairs=this.pairs.length;
    const waitingLines=pairs*2-(pairs>0&&this.nextExit?1:0);
    const targetRate=1+Math.min(3,waitingLines*.40);
    this.motionRate+=clamp(targetRate-this.motionRate,-4*dt,9*dt);
    const motionDt=dt*this.motionRate;
    // Keep the same gravity and swept crossings at high speed while spells,
    // fading ink and the five-second idle timeout keep their real-time clocks.
    const steps=Math.max(1,Math.ceil(motionDt*120));
    for(let i=0;i<steps;i++)this.stepActor(motionDt/steps,dt/steps);
    this.stepOrbs(dt);
    for(const gate of this.gates){
      let aperture=.045;
      if(this.active?.entry===gate){
        if(this.state==='windup')aperture=.12;
        else if(this.state==='jump')aperture=.17+.65*ease(this.age/this.arc.duration);
        else if(this.state==='dive'||this.state==='catch')aperture=.93;
        else aperture=.14+.047*Math.sin(this.time*4);
      }
      if(this.active?.exit===gate&&this.state==='peek')aperture=.88;
      if(gate.spent!==null){
        const age=this.time-gate.spent,linger=this.combo>=4?4.4:.48;
        if(age>linger)gate.alpha=clamp(1-(age-linger)/.48);
      }
      gate.heat=Math.max(0,gate.heat-dt*.21);gate.charge=Math.max(0,gate.charge-dt*.11);
      const openingDt=gate===this.focus?motionDt:dt;
      gate.opening=mix(gate.opening,Math.max(aperture,gate.heat*.92),1-Math.exp(-openingDt*15));
    }
    this.gates=this.gates.filter(g=>g.alpha>.001);
    for(const m of this.marks)m.age+=dt;
    this.marks=this.marks.filter(m=>m.age<m.life);
  }
  view(){
    const a=this.actor,r=this.r,g=this.focus,t=this.time;
    let squeeze=0,reach=0,effort=0,grin=.72,blow=0,back=0,angle=this.spin,clip=null;
    let sx=1,sy=1,x=a.x,y=a.y;
    if(this.state==='idle'){
      sy+=.029*Math.sin(t*3.2);sx=1/Math.sqrt(sy);y+=(1-sy)*r*.93;angle=.028*Math.sin(t*1.8);
    }else if(this.state==='windup'){
      const u=clamp(this.age/this.coil);squeeze=Math.sin(u*Math.PI*.83);effort=squeeze;grin=.85-.45*squeeze;
      sx=1+.15*squeeze;sy=1-.21*squeeze;y+=(1-sy)*r*.78;
      blow=this.combo>=4?Math.sin(clamp((u-.40)/.55)*Math.PI):0;
      angle+=-.10*this.facing*squeeze;
    }else if(this.state==='jump'||this.state==='return'){
      const u=clamp(this.age/(this.arc?.duration||1)),dive=this.state==='jump';
      reach=Math.sin(Math.PI*u);effort=clamp(Math.hypot(a.vx,a.vy)/(r*17));
      sx=1+.18*effort;sy=1-.11*effort;grin=.9;
      if(dive&&this.lastEntryStyle==='somersault')back=.85*Math.pow(Math.sin(Math.PI*u),2);
      if(dive&&this.lastEntryStyle==='shadowDash'){
        const heading=Math.atan2(a.vy,a.vx),roll=a.vx<0?heading-Math.PI:heading;
        angle=angleDelta(0,roll)*reach;sx+=.52*reach;sy-=.29*reach;back=.25*reach;
      }else if(!dive||this.lastEntryStyle!=='somersault')angle+=clamp(a.vx/(r*12),-1,1)*.2;
      if(dive&&dot(sub(a,g.center),g.normal)<r*1.2)clip=g;
    }else if(this.state==='catch'){clip=g;effort=1;reach=.9;grin=.9;angle+=.12*this.facing;
    }else if(this.state==='dive'){
      clip=g;reach=.9;effort=.85;const u=clamp(1-dot(sub(a,g.center),g.normal)/r);
      angle+=angleDelta(angle,Math.atan2(-g.normal.y,-g.normal.x)+Math.PI/2)*ease(clamp(u+.22));
      const narrow=clamp(g.length/(r*2.25),.32,1);
      sx=mix(1,narrow,.8);sy=1.20+.32*(1-narrow);back=.62*ease(u);
    }else if(this.state==='peek'){
      clip=g;reach=this.hang?.96:.25;grin=1;sy=this.hang?1.22:1.06;sx=this.squeeze;
      angle+=.047*Math.sin(this.age*14)*ease(this.age/this.reveal);
    }else if(this.state==='out'){
      reach=1-ease(this.age/.46);effort=reach;sy=1+.23*reach;sx=1-.12*reach;
      if(this.age<.17)clip=g;
    }else if(this.state==='land'){
      squeeze=Math.sin(Math.PI*clamp(this.age/.21));sx=1+.19*squeeze;sy=1-.20*squeeze;y+=(1-sy)*r;
    }
    const target=['windup','jump','catch','dive'].includes(this.state)?g.center:this.aim;
    let d=target?unit(sub(target,a)):P(this.facing,-.04);
    if(this.state==='peek')d=unit(sub(this.home,a));
    // The face relaxes at home and cracks a grin as soon as it notices a stroke.
    const notice=this.state==='windup'?ease(clamp(this.age/.14)):(this.state==='idle'&&this.aim?1:0);
    if(this.state==='idle')grin=.20+.09*Math.sin(t*1.76)+.66*notice;
    if(this.state==='windup')grin=clamp(.39+.63*notice-.15*squeeze);
    const blinkCycle=(t+1.21)%3.63,blink=clamp(1-Math.abs(blinkCycle-.085)/.085);
    return {visible:this.state!=='inside',x,y,angle,sx,sy,clip,pose:{lookX:d.x,lookY:d.y,turn:this.facing,
      back,blink,notice,crouch:squeeze,reach,grin,blow,effort,phase:t,vx:a.vx/r,vy:a.vy/r,tilt:clamp(a.vx/(r*9),-1,1),
      localVx:(a.vx*Math.cos(angle)+a.vy*Math.sin(angle))/(r*sx),
      localVy:(a.vy*Math.cos(angle)-a.vx*Math.sin(angle))/(r*sy),
      heat:this.combo>=4?clamp((this.combo-3)*.19):0,charge:clamp((this.combo-6)*.22)}};
  }
}
root.InkWorld={World,path,intersect};if(typeof module!=='undefined'&&module.exports)module.exports=root.InkWorld;
})(globalThis);

// Distances and heights use the character's resting radius. Each airborne
// segment has one launch impulse, constant horizontal speed and the same gravity.
const portalTricks = (() => {
  const gravity=29;
  const moves={
    inch:      {name:'もちのび歩き',windup:.40,coil:.29,groundTime:.65},
    hop:       {name:'ひょい跳び',windup:.29,coil:.24,heights:[.71]},
    puddle:    {name:'ぺたんこ泳ぎ',windup:.35,coil:.37,groundTime:.55},
    slide:     {name:'影すべり',windup:.30,coil:.26,groundTime:.42},
    bunny:     {name:'二段跳び',windup:.34,coil:.29,heights:[.56,.91],stops:[.40,1]},
    feint:     {name:'ためらい跳び',windup:.48,coil:.28,heights:[.39,1.09],stops:[.24,1],pause:.24},
    cartwheel: {name:'側転ジャンプ',windup:.40,coil:.32,heights:[1.24]},
    skip:      {name:'水切り跳び',windup:.33,coil:.29,heights:[1.07,.41,.16],stops:[.53,.84,1],pause:.075},
    twist:     {name:'ひねり跳び',windup:.36,coil:.28,heights:[1.03]},
    slalom:    {name:'ジグザグ跳び',windup:.39,coil:.30,heights:[.63,.88],stops:[.45,1],sides:[.59,0]},
    catapult:  {name:'ゴム鉄砲',windup:.53,coil:.43,heights:[1.26]},
    flip:      {name:'宙返り',windup:.48,coil:.37,heights:[1.86]},
    orbit:     {name:'くるりん急降下',windup:.51,coil:.36,heights:[.49,1.70],stops:[.24,1],sides:[-.36,0]},
    spiral:    {name:'きりもみ飛行',windup:.45,coil:.36,heights:[1.64]},
    comet:     {name:'彗星ダイブ',windup:.55,coil:.40,heights:[2.12]}
  };
  const bands=[['inch','hop','puddle','slide','bunny'],['feint','cartwheel','skip','twist','slalom'],['catapult','flip','orbit','spiral','comet']];
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ramp=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const neutral=()=>({index:0,phase:0,kind:'rest',travel:0,side:0,lift:0,speed:0,press:0,load:0});
  function plan(clip,clearance,scale,soft){
    const parts=[];
    let end=0,travel=0,side=0;
    function append(kind,duration,to,lane,launch,load){
      parts.push({kind,start:end,duration,from:travel,to,sideFrom:side,sideTo:lane,launch,load});
      end+=duration;travel=to;side=lane;
    }
    if(clip.groundTime){
      append('creep',clip.groundTime,1,0,0,0);
    }else{
      clip.heights.forEach((wanted,i)=>{
        // Lower the impulse before takeoff when near the top; never flatten or
        // reverse gravity in midair. Small hops can still travel across the floor.
        const to=clip.stops?.[i]??1,lane=(clip.sides?.[i]??0)*scale*(soft?.24:1);
        const room=clearance(travel,to,side,lane);
        if(room<.11){
          append('creep',.26,to,lane,0,0);
          append('contact',.09,to,lane,0,0);
          return;
        }
        const height=Math.min(room,wanted*scale*(soft?.22:1));
        const launch=Math.sqrt(2*gravity*height);
        append('air',2*launch/gravity,to,lane,launch,0);
        const last=i===clip.heights.length-1;
        const load=Math.min(.47,.052*launch)*(soft?.51:1);
        append('contact',last?(clip.settle??.17):(clip.pause??.115),to,lane,0,load);
      });
    }
    return {parts,duration:end};
  }
  function sample(plan,seconds,action){
    const parts=plan.parts;
    let index=parts.findIndex(p=>seconds<p.start+p.duration);
    if(index<0)index=parts.length-1;
    const p=parts[index],u=clamp((seconds-p.start)/p.duration),s=neutral();
    s.index=index;s.kind=p.kind;s.phase=u;s.load=p.load;
    let travel=u;
    if(p.kind==='air'){
      const t=u*p.duration;
      s.lift=Math.max(0,t*(p.launch-.5*gravity*t));
      s.speed=gravity*t-p.launch; // positive is falling
    }else if(p.kind==='contact'){
      // Impact first. Maximum compression follows, with time left to push off.
      s.press=p.load*ramp(u,0,.32)*(1-ramp(u,.40,1));
    }else{
      if(action==='inch')travel=.49*ramp(u,.09,.37)+.51*ramp(u,.51,.92);
      else if(action==='slide')travel=1-(1-u)**2;
      else travel=ramp(u,0,1);
    }
    s.travel=mix(p.from,p.to,travel);s.side=mix(p.sideFrom,p.sideTo,travel);
    return s;
  }
  function pose(action,p,m,dir,soft){
    const u=m.phase,sign=dir.x<0?-1:1,k=soft?.24:1,w=Math.sin(Math.PI*u);
    if(m.kind==='creep'){
      const pull=Math.sin(4*Math.PI*u)*w;
      if(action==='inch'){p.bend+=sign*.53*pull*k;p.squash+=.15*pull*k;}
      else if(action==='puddle'){p.squash+=.34*w*k;p.bend+=.45*Math.sin(2*Math.PI*u)*w*k;}
      else {p.bend-=sign*.44*w*k;p.squash+=.20*w*k;}
      return;
    }
    if(m.kind==='contact'){
      if(action==='feint'&&m.index===1){p.look-=sign*.76*w;p.bend+=sign*.22*w*k;}
      return;
    }
    const turn=ramp(u,.07,.88);
    switch(action){
      case 'cartwheel': case 'orbit':
        if(action==='orbit'&&m.index===0)break;
        p.axisX=action==='orbit'?.24:0;p.axisZ=1;p.spin=soft?0:-sign*2*Math.PI*turn;break;
      case 'flip':
        p.axisX=Math.cos(p.yaw);p.axisZ=-Math.sin(p.yaw);p.spin=soft?0:2*Math.PI*turn;break;
      case 'spiral':
        p.axisX=dir.x*.8;p.axisY=-dir.y*.8;p.axisZ=.58;p.spin=soft?0:sign*2*Math.PI*turn;break;
      case 'twist':p.yaw+=sign*1.72*w*k;break;
      case 'slalom':p.roll+=sign*(m.index===0?.42:-.42)*w*k;break;
      case 'catapult':
        p.roll+=sign*.80*w*k;p.smear+=.34*Math.sin(Math.PI*ramp(u,0,.52))*k;break;
      case 'comet':p.pitch-=.52*w*k;p.reach+=.32*w*k;break;
      case 'skip':p.bend+=sign*.26*w*k;break;
      case 'bunny':p.tuck+=.28*w*k;break;
      case 'feint':p.yaw+=sign*(m.index===0?-.32:.36)*w*k;break;
    }
  }
  return {moves,bands,plan,sample,pose,neutral};
})();

// Each distance has its own cycle so changing the drawing distance preserves variety.
const portalTricks = (() => {
  const moves = {
    hop:       {name:'ひょい跳び',   windup:.22, flight:.33, coil:.18, recoil:.09, arc:.34},
    slide:     {name:'影すべり',     windup:.24, flight:.36, coil:.24, recoil:.16, arc:.08},
    bunny:     {name:'二段跳び',     windup:.21, flight:.54, coil:.20, recoil:.08, arc:.47},
    twist:     {name:'ひねり跳び',   windup:.38, flight:.58, coil:.26, recoil:.18, arc:.91},
    cartwheel: {name:'側転ジャンプ', windup:.36, flight:.60, coil:.24, recoil:.17, arc:1.12},
    slalom:    {name:'ジグザグ跳び', windup:.34, flight:.68, coil:.22, recoil:.20, arc:.52},
    flip:      {name:'宙返り',       windup:.57, flight:.83, coil:.34, recoil:.28, arc:1.65},
    spiral:    {name:'きりもみ飛行', windup:.53, flight:.95, coil:.29, recoil:.25, arc:1.03},
    comet:     {name:'彗星ダイブ',   windup:.51, flight:1.02,coil:.33, recoil:.30, arc:2.02},
    inch:      {name:'もちのび歩き', windup:.36, flight:.86, coil:.35, recoil:.16, arc:0},
    puddle:    {name:'ぺたんこ泳ぎ', windup:.32, flight:.64, coil:.42, recoil:.14, arc:.13},
    feint:     {name:'ためらい跳び', windup:.41, flight:1.02,coil:.34, recoil:.20, arc:1.12},
    skip:      {name:'水切り跳び',   windup:.32, flight:.89, coil:.32, recoil:.18, arc:1.15},
    catapult:  {name:'ゴム鉄砲',     windup:.62, flight:.79, coil:.47, recoil:.42, arc:.34},
    orbit:     {name:'くるりん急降下',windup:.46, flight:1.12,coil:.35, recoil:.24, arc:1.65}
  };
  const bands = [['inch','hop','puddle','slide','bunny'],['feint','cartwheel','skip','twist','slalom'],['catapult','flip','orbit','spiral','comet']];
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ramp=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
  function path(action,u,dir,soft){
    const wave=Math.sin(Math.PI*u);
    let travel=1-(1-u)**1.48, lift=moves[action].arc*wave, side=0;
    switch(action){
      case 'inch':
        travel=.5*ramp(u,.09,.32)+.5*ramp(u,.55,.84);
        lift=.16*(Math.sin(2*Math.PI*u)**2);break;
      case 'puddle':
        travel=ramp(u,.14,.95);side=.43*Math.sin(2*Math.PI*u)*wave;break;
      case 'feint':
        travel=.53*ramp(u,0,.38)-.14*ramp(u,.38,.57)+.61*ramp(u,.62,1);
        lift=1.12*ramp(u,0,.34)*(1-ramp(u,.46,.60))+.53*Math.sin(Math.PI*ramp(u,.62,1));break;
      case 'skip': {
        // Three contacts, each closer and shallower than the last.
        const t=u<.46?u/.46:u<.77?(u-.46)/.31:(u-.77)/.23;
        lift=(u<.46?1.15:u<.77?.66:.29)*4*t*(1-t);travel=u;break;
      }
      case 'catapult':
        travel=-.09*ramp(u,0,.27)+1.09*ramp(u,.29,.85);
        lift=.34*Math.sin(Math.PI*ramp(u,.30,.90));break;
      case 'orbit': {
        const turn=ramp(u,.15,.73)*2*Math.PI;
        travel=.48*ramp(u,0,.23)+.52*ramp(u,.72,1);
        side=.82*Math.sin(turn);
        lift=1.4*Math.sin(Math.PI*travel)-.58*(1-Math.cos(turn));break;
      }
      case 'slide': travel=ramp(u,0,.85);side=.21*wave;break;
      case 'bunny': lift=moves.bunny.arc*Math.abs(Math.sin(2*Math.PI*u))*(.78+.36*u);break;
      case 'slalom': side=.87*Math.sin(2*Math.PI*u)*wave;break;
      case 'spiral': side=.56*Math.sin(4*Math.PI*u)*wave;break;
      case 'comet':
        // Jump up, suspend at the apex, then traverse most of the distance in a dive.
        travel=.32*ramp(u,0,.40)+.68*ramp(u,.52,1);
        lift=moves.comet.arc*ramp(u,0,.41)*(1-ramp(u,.55,1));break;
    }
    const amplitude=soft?.20:1;
    return {travel:soft?.6*u+.4*travel:travel,lift:lift*amplitude,
      x:-dir.y*side*amplitude,y:dir.x*side*amplitude};
  }
  function pose(action,p,u,dir,soft){
    const wave=Math.sin(Math.PI*u), handed=dir.x<0?-1:1;
    const strength=soft?.23:1, turn=ramp(u,.05,.92);
    switch(action){
      case 'inch': {
        const pull=Math.sin(4*Math.PI*u)*wave;
        p.bend+=handed*.71*pull*strength;p.squash-=.20*pull*strength;
        p.roll-=handed*.42*wave*strength;break;
      }
      case 'puddle':
        p.squash+=.44*wave*strength;p.bend+=.63*Math.sin(2*Math.PI*u)*strength;
        p.look-=handed*.65*Math.sin(2*Math.PI*u);break;
      case 'feint': {
        const brake=ramp(u,.24,.38)*(1-ramp(u,.52,.66));
        p.bend+=handed*(.94*brake-.65*Math.sin(Math.PI*ramp(u,.62,.91)))*strength;
        p.squash+=.31*brake*strength;p.look-=1.5*handed*brake;break;
      }
      case 'skip': {
        const contact=Math.sin(Math.PI*ramp(u,.405,.53))+Math.sin(Math.PI*ramp(u,.72,.83));
        p.squash+=.44*contact*strength;p.bend+=handed*.55*contact*strength;break;
      }
      case 'catapult': {
        const pull=ramp(u,0,.27)*(1-ramp(u,.28,.43));
        const streak=ramp(u,.26,.42)*(1-ramp(u,.67,.90));
        p.squash+=.24*pull*strength;p.bend+=handed*.58*pull*strength;
        p.smear+=.99*streak*strength;
        p.roll+=(Math.atan2(dir.x,dir.y)-p.roll)*streak*strength;break;
      }
      case 'orbit':
        p.axisX=.26;p.axisY=.18;p.axisZ=1;
        p.spin=soft?0:-handed*2*Math.PI*ramp(u,.19,.70);
        p.squash+=.25*Math.sin(Math.PI*ramp(u,.16,.70))*strength;
        p.smear+=.66*Math.sin(Math.PI*ramp(u,.72,1))*strength;break;
      case 'slide':
        p.roll-=handed*1.20*wave*strength;p.reach+=.66*wave;p.tuck-=.35*wave;
        p.squash+=.16*wave*strength;break;
      case 'bunny':
        p.tuck+=.27*Math.sin(2*Math.PI*u);p.squash+=.23*Math.sin(Math.PI*ramp(u,.42,.59))*strength;
        p.reach+=.43*Math.abs(Math.sin(2*Math.PI*u));break;
      case 'twist':
        p.yaw+=handed*2.25*Math.sin(Math.PI*ramp(u,.03,.90))*strength;break;
      case 'cartwheel':
        p.axisX=0;p.axisY=0;p.axisZ=1;p.spin=soft?0:-handed*2*Math.PI*turn;
        p.reach+=.55*wave;p.tuck-=.49*wave;break;
      case 'slalom':
        p.roll+=1.04*handed*Math.sin(2*Math.PI*u)*wave*strength;
        p.yaw-=1.34*handed*Math.sin(2*Math.PI*u)*strength;break;
      case 'flip':
        p.axisX=Math.cos(p.yaw);p.axisY=.09*dir.y;p.axisZ=-Math.sin(p.yaw);
        p.spin=soft?0:2*Math.PI*turn;break;
      case 'spiral':
        // Roll around the direction of flight; the asymmetric curl makes both revolutions visible.
        p.axisX=dir.x*.82;p.axisY=-dir.y*.82;p.axisZ=.57;
        p.spin=soft?0:handed*4*Math.PI*turn;p.reach+=.39*wave;break;
      case 'comet':
        p.pitch-=.78*wave*strength;p.roll+=handed*.77*wave*strength;
        p.reach+=.82*ramp(u,.44,.59)*(1-ramp(u,.78,1));
        p.tuck+=.35*wave*(1-ramp(u,.48,.65));break;
    }
  }
  return {moves,bands,path,pose};
})();

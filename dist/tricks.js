// Each distance band plays a three-move repertoire. Entries in other bands
// advance independently, so switching distances cannot skip a move.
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
    comet:     {name:'彗星ダイブ',   windup:.51, flight:1.02,coil:.33, recoil:.30, arc:2.02}
  };
  const bands = [['hop','slide','bunny'],['twist','cartwheel','slalom'],['flip','spiral','comet']];
  const clamp=t=>Math.max(0,Math.min(1,t));
  const ramp=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
  function path(action,u,dir,soft){
    const wave=Math.sin(Math.PI*u);
    let travel=1-(1-u)**1.48, lift=moves[action].arc*wave, side=0;
    switch(action){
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

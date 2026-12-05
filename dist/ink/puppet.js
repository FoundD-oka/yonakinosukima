// Hand-drawn fallback for Yonaki. All dimensions are relative to the character's
// resting radius; the game applies its flight, portal clipping and ground squash.
(() => {
  'use strict';
  const pi = Math.PI;
  const clamp = (n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const get = (p,name)=>Number.isFinite(p[name]) ? p[name] : 0;

  function pose(p) {
    const time=get(p,'phase'), turn=clamp(get(p,'turn'),-1,1), back=clamp(get(p,'back'));
    const yaw=(1-back)*turn*1.02+(turn<0?-pi:pi)*back;
    const crouch=clamp(get(p,'crouch')), reach=clamp(get(p,'reach')), blow=clamp(get(p,'blow'));
    const sx=1+.12*crouch+.035*blow, sy=1-.14*crouch+.009*Math.sin(3.2*time);
    return {time,yaw,side:Math.sin(yaw),front:Math.cos(yaw),sx,sy,crouch,reach,blow,
      floor:.91*(1-sy), blink:clamp(get(p,'blink')),grin:clamp(get(p,'grin')),
      effort:clamp(get(p,'effort')),hot:clamp(get(p,'heat')*.76+get(p,'charge')*.24),
      aimX:clamp(get(p,'lookX'),-1,1),aimY:clamp(get(p,'lookY'),-1,1),
      drift:clamp(get(p,'localVx')*.037,-.48,.48), lift:clamp(get(p,'localVy')*.027,-.28,.28)};
  }
  function gradient(c,x,y,x2,y2,stops){
    const g=c.createLinearGradient(x,y,x2,y2);
    for(const [t,col] of stops)g.addColorStop(t,col);
    return g;
  }
  function soft(c,x,y,rad,stops){
    const g=c.createRadialGradient(x,y,0,x,y,rad);
    for(const [t,col] of stops)g.addColorStop(t,col);
    return g;
  }
  function oval(c,x,y,rx,ry,a,paint){
    c.beginPath();c.ellipse(x,y,rx,ry,a,0,pi*2);c.fillStyle=paint;c.fill();
  }
  function fill(c,paint,edge=null,width=.016){
    c.closePath();c.fillStyle=paint;c.fill();if(edge)stroke(c,edge,width);
  }
  function stroke(c,paint,width){c.strokeStyle=paint;c.lineWidth=width;c.stroke()}
  const outline='#282238', gold='#e7b368';

  function tail(c,r){
    // Viewed from the front, the tail peeks from behind the right sleeve.
    const x=r.front*.28-r.side*.53;
    const dx=r.front*.83-r.side*.60-r.drift*.34;
    const sway=.054*Math.sin(r.time*3.2-.8)-.26*r.lift-.065*r.reach;
    c.save();c.translate(x,.52);c.scale(dx<0?-1:1,1);
    const length=.56+.42*Math.abs(dx);
    c.scale(length,1);
    c.beginPath();c.moveTo(-.05,.046);
    c.bezierCurveTo(.32,.37,.79,.38,.90,.035+sway);
    c.bezierCurveTo(.94,-.098+sway,.91,-.232+sway,.967,-.328+sway);
    c.bezierCurveTo(.82,-.261+sway,.824,-.075+sway,.766,-.019+sway);
    c.bezierCurveTo(.777,-.146+sway,.721,-.232+sway,.752,-.342+sway);
    c.bezierCurveTo(.612,-.184+sway,.70,-.058+sway,.624,.047+sway);
    c.bezierCurveTo(.46,.214,.206,.137,.032,-.085);
    fill(c,gradient(c,0,0,.91,.05,[[0,'#2b233f'],[.66,'#514061'],[1,'#8b6989']]),outline,.014);
    c.beginPath();c.moveTo(.15,.126);c.bezierCurveTo(.39,.285,.69,.236,.787,.038+sway);
    stroke(c,'rgba(188,145,178,.49)',.012);c.restore();
  }
  function feet(c,r){
    for(const side of [-1,1]){
      const x=.255*side*r.front+.052*r.side, forward=side*(r.side<0?-1:1);
      const h=r.reach*forward*.102;
      c.save();c.translate(x,.72);c.rotate(-.26*side-.44*h+.075*r.crouch*side);
      c.beginPath();c.moveTo(-.103,-.096);c.bezierCurveTo(-.155,-.028,-.143,.168-h,-.102,.179-h);
      c.bezierCurveTo(-.036,.225-h,.12,.208-h,.158,.152-h);
      c.bezierCurveTo(.175,.098-h,.109,-.012,.094,-.071);
      fill(c,gradient(c,-.11,-.07,.13,.19,[[0,'#5d516e'],[.34,'#40394d'],[.78,'#272334'],[1,'#211d2e']]),outline,.014);
      c.restore();
    }
  }
  function body(c,r){
    c.beginPath();c.moveTo(-.33,.18);
    c.bezierCurveTo(-.306,.29,-.40,.52,-.456,.658);
    c.bezierCurveTo(-.295,.74,-.245,.711,-.144,.742);
    c.quadraticCurveTo(-.043,.791,.042,.733);c.bezierCurveTo(.19,.771,.31,.717,.445,.66);
    c.bezierCurveTo(.375,.46,.342,.282,.299,.181);
    fill(c,gradient(c,-.39,.17,.4,.76,[[0,'#816a95'],[.26,'#645178'],[.65,'#493953'],[1,'#342d44']]),outline);
    c.beginPath();c.moveTo(-.19,.37);c.quadraticCurveTo(-.20,.59,-.286,.687);
    stroke(c,'rgba(194,163,185,.30)',.014);
    c.beginPath();c.moveTo(.195,.398);c.quadraticCurveTo(.197,.57,.28,.69);
    stroke(c,'rgba(30,22,42,.31)',.017);
  }
  function sleeve(c,r,side,near){
    const armSide=r.front*side+.17*r.side, sign=armSide<0?-1:1;
    const x=armSide*.408, extent=.80+.20*Math.abs(armSide);
    c.save();c.translate(x,.304-.035*r.crouch);
    c.scale(sign*extent,1);
    const raise=(near?.72:-.29)*r.reach+.12*r.grin+.30*r.blow;
    c.rotate(.23-raise+.045*Math.sin(2.95*r.time+side*1.2)+r.crouch*.23);
    // The palm extends through the opening. Three little tips read as one mitten.
    c.beginPath();c.moveTo(.334,-.090);c.quadraticCurveTo(.436,-.122,.466,-.163);
    c.bezierCurveTo(.50,-.181,.526,-.151,.491,-.098);
    c.quadraticCurveTo(.56,-.145,.571,-.107);c.quadraticCurveTo(.564,-.08,.524,-.053);
    c.quadraticCurveTo(.591,-.069,.586,-.033);c.quadraticCurveTo(.581,.01,.503,.053);
    c.quadraticCurveTo(.413,.109,.322,.088);
    fill(c,gradient(c,.39,-.14,.57,.105,[[0,'#6e5b77'],[.43,'#453850'],[1,'#292435']]),outline);
    c.beginPath();c.moveTo(-.092,-.095);c.bezierCurveTo(.054,-.174,.20,-.167,.387,-.225);
    c.bezierCurveTo(.436,-.149,.45,.009,.406,.19);
    c.bezierCurveTo(.25,.16,.071,.128,-.06,.10);c.quadraticCurveTo(-.158,.04,-.092,-.095);
    fill(c,gradient(c,0,-.16,.18,.23,[[0,'#9481a2'],[.28,'#715f87'],[.57,'#574769'],[.77,'#42364f'],[1,'#30283e']]),outline);
    c.beginPath();c.moveTo(.38,-.213);c.bezierCurveTo(.322,-.156,.339,.138,.408,.184);
    c.bezierCurveTo(.469,.072,.464,-.142,.38,-.213);
    fill(c,gradient(c,.32,-.16,.47,.12,[[0,'#4a2944'],[.45,'#743c56'],[1,'#ab6376']]),'#49334c',.012);
    // The forward edge of the palm crosses the cuff.
    c.beginPath();c.moveTo(.371,-.085);c.quadraticCurveTo(.422,-.111,.482,-.122);
    c.quadraticCurveTo(.479,-.039,.536,-.039);c.bezierCurveTo(.499,.032,.436,.058,.38,.069);
    fill(c,gradient(c,.39,-.11,.46,.05,[[0,'#685671'],[1,'#373141']]));
    c.beginPath();c.moveTo(.328,-.183);c.bezierCurveTo(.291,-.074,.33,.112,.355,.157);
    stroke(c,'#b28b92',.013);c.restore();
  }

  function hoodPath(c,r){
    const hw=.70-.048*Math.abs(r.side);
    c.beginPath();c.moveTo(-hw,-.036);
    c.bezierCurveTo(-hw-.006,-.370,-.506,-.676,-.188,-.706);
    c.bezierCurveTo(.111,-.76,.521,-.641,hw-.029,-.323);
    c.bezierCurveTo(hw+.082,-.116,hw+.018,.157,.549,.281);
    c.bezierCurveTo(.263,.48,-.16,.451,-.434,.343);
    c.bezierCurveTo(-.617,.277,-hw,.159,-hw,-.036);c.closePath();
  }
  function bonnet(c,r){
    const hw=.70-.048*Math.abs(r.side);
    const capX=.86*r.front-.33*r.side-.13*r.drift;
    const tipY=-.74+.033*Math.sin(r.time*3.4-.74)+.19*r.lift+.040*r.crouch;
    const pull=capX<0?-1:1;
    c.save();c.scale(pull,1);
    const end=Math.abs(capX),spread=.60+.38*end;
    c.beginPath();c.moveTo(-.41,-.468);c.bezierCurveTo(-.297,-.74,.088*spread,-.829,.289*spread,-.856);
    c.bezierCurveTo(.567*spread,-.892,end-.068,-1.02,end+.056,tipY-.058);
    c.quadraticCurveTo(end+.091,tipY+.016,end+.04,tipY+.045);
    c.bezierCurveTo(end-.035,tipY+.003,end-.108,-.839,.408*spread,-.628);
    c.bezierCurveTo(.364*spread,-.522,.033,-.299,-.41,-.468);
    fill(c,gradient(c,-.16,-.91,.43,-.46,[[0,'#9f8aaa'],[.27,'#806a94'],[.60,'#66517c'],[1,'#41324e']]),outline,.015);
    c.beginPath();c.moveTo(.224*spread,-.77);c.bezierCurveTo(.42*spread,-.823,.555*spread,-.854,end-.06,tipY-.092);
    stroke(c,'rgba(211,179,199,.42)',.013);
    const bx=end+.053,by=tipY+.086;
    c.beginPath();c.moveTo(bx-.012,tipY+.012);c.lineTo(bx,by-.025);stroke(c,'#6c493c',.018);
    oval(c,bx,by,.064,.062,.15,gradient(c,bx-.05,by-.04,bx+.045,by+.052,[[0,'#fff1b3'],[.43,'#edc277'],[.75,'#b4814b'],[1,'#805739']]));
    c.beginPath();c.moveTo(bx-.043,by+.012);c.quadraticCurveTo(bx,by+.035,bx+.049,by+.006);
    stroke(c,'#8d613d',.009);oval(c,bx+.012,by+.031,.009,.013,0,'#70503d');c.restore();

    hoodPath(c,r);
    const hoodStops=r.theme?[[0,r.theme.cuff],[.39,r.theme.hood],[.68,r.theme.coat],[1,'#332b42']]:
      [[0,'#a08baa'],[.16,'#837098'],[.39,'#685582'],[.63,'#51425f'],[.88,'#43344f'],[1,'#332b42']];
    fill(c,gradient(c,-.55,-.59,.54,.36,hoodStops),outline,.018);
    c.save();hoodPath(c,r);c.clip();
    const seamX=(1-Math.abs(r.front))*.45*(-r.side);
    if(r.front<.78){
      c.beginPath();c.moveTo(seamX-.04,-.706);c.bezierCurveTo(seamX-.18,-.42,seamX+.158,.19,seamX+.056,.40);
      stroke(c,'rgba(46,34,54,.55)',.019);
      c.save();c.setLineDash([.029,.033]);stroke(c,'rgba(195,157,178,.63)',.009);c.restore();
    }
    c.beginPath();c.moveTo(-hw+.036,-.15);c.bezierCurveTo(-.618,-.42,-.438,-.589,-.24,-.633);
    stroke(c,'rgba(208,179,203,.34)',.017);c.restore();
  }

  // Project the mask as a curved patch. Both the drawn mouth and the shot use
  // this basis so even the extreme, compressed profile emits on its visible lip.
  function faceBasis(r){
    const width=Math.max(.016,.97*r.front+.085);
    return {x:.52*r.side,y:-.031+.024*r.aimY+.015*r.crouch,width};
  }
  function mouthOnMask(r){return {x:.018+.026*r.aimX,y:.144+.015*r.crouch-.015*r.blow}}
  function mouth(p={}){
    const r=pose(p),f=faceBasis(r),m=mouthOnMask(r);
    return {x:(f.x+f.width*m.x)*r.sx,y:(f.y+m.y)*r.sy+r.floor};
  }

  function eye(c,r,s){
    const x=s*.233+.014*r.aimX, y=-.192+s*.015+.011*r.aimY;
    const apex=(s<0?.095:.114)+r.effort*.012;
    const h=Math.max(.055,1-.96*r.blink-.11*r.crouch);
    c.save();c.translate(x,y);c.rotate(s*(-.225-.13*r.effort)+.028);c.scale(1,h);
    c.beginPath();c.moveTo(-.159,-.025);
    c.bezierCurveTo(-.10,-apex*.95,.013,-apex*1.10,.119,-.069);
    c.quadraticCurveTo(.149,-.060,.157,-.069);
    c.bezierCurveTo(.135,.007,.069,.096,-.014,.107);
    c.bezierCurveTo(-.096,.106,-.151,.065,-.159,-.025);
    fill(c,gradient(c,-.05,-apex,.05,.113,[[0,r.theme?.glint||'#fff3a9'],[.32,r.theme?.glint||(r.hot>.5?'#ffd86c':'#ffda77')],[.76,r.theme?.iris||'#ed9b46'],[1,r.theme?.ink||'#d87936']]));
    c.save();c.clip();
    const px=.012*r.aimX+.012,py=.009*r.aimY;
    c.beginPath();c.moveTo(px,py-.079);c.bezierCurveTo(px+.045,py-.04,px+.043,py+.045,px-.002,py+.082);
    c.bezierCurveTo(px-.041,py+.037,px-.035,py-.039,px,py-.079);fill(c,'#382735');
    oval(c,px-.016,py-.044,.018,.018,0,'#fff8dc');c.restore();
    c.beginPath();c.moveTo(-.158,-.026);c.quadraticCurveTo(-.072,-apex*1.24,.119,-.069);
    stroke(c,'#332436',.019);c.restore();
  }
  function mask(c,r){
    if(r.front<=-.06)return;
    const f=faceBasis(r);
    c.save();hoodPath(c,r);c.clip();c.translate(f.x,f.y);c.scale(f.width,1);
    c.beginPath();c.moveTo(-.559,-.124);
    c.bezierCurveTo(-.55,-.294,-.379,-.459,-.203,-.441);
    c.bezierCurveTo(-.080,-.431,-.032,-.371,.025,-.374);
    c.bezierCurveTo(.147,-.393,.255,-.471,.378,-.401);
    c.bezierCurveTo(.496,-.341,.578,-.167,.557,-.012);
    c.bezierCurveTo(.545,.160,.316,.30,.037,.309);
    c.bezierCurveTo(-.229,.32,-.524,.218,-.559,.034);
    c.quadraticCurveTo(-.573,-.054,-.559,-.124);
    fill(c,gradient(c,-.42,-.40,.37,.32,[[0,'#393143'],[.30,'#211c31'],[.63,'#282033'],[.88,'#403047'],[1,'#473247']]),'#4f3c5a',.040);
    // The hand-rolled lower lip catches the soft light where the hood turns in.
    c.beginPath();c.moveTo(-.553,-.022);c.bezierCurveTo(-.495,.222,-.251,.326,.039,.32);
    c.bezierCurveTo(.287,.321,.505,.203,.553,.062);stroke(c,'rgba(185,148,172,.70)',.016);
    for(const s of [-1,1]){
      const glow=soft(c,s*.23,-.165,.218,[[0,'rgba(255,166,70,.15)'],[1,'rgba(255,166,70,0)']]);
      oval(c,s*.23,-.165,.218,.17,0,glow);eye(c,r,s);
    }
    const m=mouthOnMask(r);c.translate(m.x,m.y);
    if(r.blow>.46){
      oval(c,0,0,.084+.026*r.blow,.063+.022*r.blow,0,'#a26b79');
      oval(c,.008,-.008,.068+.021*r.blow,.042+.024*r.blow,-.09,'#1c1828');
      c.beginPath();c.moveTo(-.054,.028);c.quadraticCurveTo(-.023,.046,.018,.043);
      stroke(c,'#ce8993',.011);
    }else{
      const w=.177+.069*r.grin,deep=.062+.054*r.grin;
      c.beginPath();c.moveTo(-w,-.041);c.bezierCurveTo(-w*.35,.005,w*.37,.013,w,-.086);
      c.bezierCurveTo(w*.70,.054,-w*.18,deep+.025,-w,-.041);
      fill(c,'#fbe8b9');
      c.beginPath();c.moveTo(w*.15,.029);c.lineTo(w*.20,.112);c.lineTo(w*.45,.013);
      fill(c,'#fff1cf');
      c.beginPath();c.moveTo(w-.02,-.071);c.quadraticCurveTo(w+.036,-.121,w+.058,-.074);
      stroke(c,'#a66c85',.013);
    }
    c.restore();
  }
  function scarf(c,r){
    const sway=.067*Math.sin(r.time*3.0-.25)-.19*r.drift, side=r.front>=0?-1:1;
    c.save();c.scale(side,1);
    c.beginPath();c.moveTo(.165,.319);c.quadraticCurveTo(.373,.355,.507,.442+sway*.3);
    c.bezierCurveTo(.535,.516+sway,.612,.535+sway,.687,.53+sway);
    c.quadraticCurveTo(.618,.617+sway,.507,.596+sway);
    c.quadraticCurveTo(.489,.651+sway,.455,.657+sway);
    c.bezierCurveTo(.473,.508+sway,.288,.47,.165,.371);
    fill(c,gradient(c,.30,.35,.6,.65+sway,[[0,'#7a314d'],[.49,'#a64660'],[1,'#73364e']]),'#533248',.013);c.restore();
    c.beginPath();c.moveTo(-.397,.286);c.bezierCurveTo(-.172,.374,.183,.389,.398,.283);
    c.quadraticCurveTo(.402,.356,.32,.404);c.quadraticCurveTo(.173,.48,.043,.481);
    c.bezierCurveTo(-.13,.473,-.268,.424,-.366,.394);c.quadraticCurveTo(-.415,.359,-.397,.286);
    fill(c,gradient(c,-.3,.264,.26,.479,[[0,r.theme?.cuff||'#b55b71'],[.34,r.theme?.scarf||'#a24964'],[.73,r.theme?.ink||'#82364f'],[1,'#592a42']]),'#563047',.012);
    c.beginPath();c.moveTo(-.278,.381);c.quadraticCurveTo(-.083,.424,.10,.425);stroke(c,'#c67c86',.011);
    if(r.front>.02){
      const x=.046*r.front+.294*r.side,y=.446;
      c.beginPath();c.moveTo(x,y-.059);c.lineTo(x+.050,y);c.lineTo(x,y+.068);c.lineTo(x-.050,y);
      fill(c,gradient(c,x-.028,y-.034,x+.038,y+.06,[[0,'#fff0ad'],[.46,gold],[1,'#a77448']]),'#784d46',.011);
      c.beginPath();c.moveTo(x-.027,y);c.lineTo(x,y-.035);stroke(c,'#fff0b7',.009);
    }
  }

  const clothMotion=new WeakMap();
  function followThrough(c,r){
    let state=clothMotion.get(c);
    if(!state||r.time<state.time||r.time-state.time>.25){
      state={time:r.time,drift:r.drift,lift:r.lift,dx:0,dy:0};
      clothMotion.set(c,state);
    }
    // Substeps keep the lightly damped folds stable on low frame rates.
    let elapsed=r.time-state.time;
    while(elapsed>0){
      const dt=Math.min(1/120,elapsed);
      state.dx+=(145*(r.drift-state.drift)-16*state.dx)*dt;
      state.dy+=(145*(r.lift-state.lift)-16*state.dy)*dt;
      state.drift+=state.dx*dt;state.lift+=state.dy*dt;elapsed-=dt;
    }
    state.time=r.time;r.drift=state.drift;r.lift=state.lift;
  }
  function draw(c,p={},theme){
    const r=pose(p), near=r.side>.02?-1:1;
    r.theme=theme===globalThis.InkEditions?.editions.fire?null:theme;
    followThrough(c,r);
    c.save();c.translate(0,r.floor);c.scale(r.sx,r.sy);c.lineJoin='round';c.lineCap='round';
    tail(c,r);feet(c,r);sleeve(c,r,-near,false);body(c,r);sleeve(c,r,near,true);
    bonnet(c,r);mask(c,r);scarf(c,r);c.restore();
  }
  globalThis.InkPuppet=Object.freeze({draw,mouth});
})();

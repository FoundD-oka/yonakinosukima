// Vector rendering of the ember slime, used when a WebGL context is unavailable.
// All points, including the emission point, are in units of the resting radius.
(() => {
  'use strict';
  const tau=Math.PI*2;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const value=(pose,key)=>Number.isFinite(pose[key])?pose[key]:0;

  function poseOf(p) {
    const time=value(p,'phase'),turn=clamp(value(p,'turn'),-1,1),back=clamp(value(p,'back'));
    const crouch=clamp(value(p,'crouch')),breath=clamp(value(p,'blow'));
    const charge=clamp(value(p,'charge')),heat=clamp(value(p,'heat'));
    const yaw=turn*1.03+(turn<0?-1:1)*back*(Math.PI-Math.abs(turn)*1.03);
    const sx=1+crouch*.09+breath*.06,sy=1-crouch*.17+value(p,'reach')*.035;
    const bend=-clamp((p.localVx??value(p,'vx'))*.055,-.54,.54);
    return {time,turn,yaw,crouch,breath,charge,heat,sx,sy,
      floorShift:.92*(1-sy),bend,
      hot:clamp(heat*.69+charge*.31),
      wick:bend+.056*Math.sin(time*4.5)+.027*Math.sin(time*8.3+.6),
      lift:clamp((p.localVy??value(p,'vy'))*.035,-.28,.25),
      blink:clamp(value(p,'blink')),grin:clamp(value(p,'grin')),
      lookX:clamp(value(p,'lookX'),-1,1),lookY:clamp(value(p,'lookY'),-1,1)};
  }
  function oval(c,x,y,rx,ry,tilt,paint) {
    c.beginPath();c.ellipse(x,y,Math.max(.001,rx),Math.max(.001,ry),tilt,0,tau);
    c.fillStyle=paint;c.fill();
  }
  function linear(c,x1,y1,x2,y2,stops) {
    const g=c.createLinearGradient(x1,y1,x2,y2);
    for(const [at,color] of stops)g.addColorStop(at,color);
    return g;
  }
  function radial(c,x1,y1,inner,x2,y2,outer,stops) {
    const g=c.createRadialGradient(x1,y1,inner,x2,y2,outer);
    for(const [at,color] of stops)g.addColorStop(at,color);
    return g;
  }

  function flame(c,r) {
    const b=r.wick, h=-1.18-r.lift*.48-r.hot*.18-.022*Math.sin(r.time*6.7);
    const tx=b*(1+.22*r.hot)+.08, base=-.47;
    const glow=radial(c,b*.37,-.76,0,b*.28,-.78,.48+r.hot*.14,
      [[0,'rgba(255,197,93,.42)'],[.46,'rgba(255,157,61,.16)'],[1,'rgba(255,115,56,0)']]);
    oval(c,b*.28,-.76,.54+r.hot*.12,.54+r.hot*.12,0,glow);
    c.beginPath();c.moveTo(-.25,base+.04);
    c.bezierCurveTo(-.43,-.80,-.07+b*.17,-.88,tx,h);
    c.bezierCurveTo(tx+.025,h+.21,.24+b*.8,-.94,.18+b*.44,-.78);
    c.bezierCurveTo(.29+b*.36,-.81,.28+b*.37,-.91,.31+b*.47,-.94);
    c.bezierCurveTo(.40+b*.15,-.73,.30,-.53,.16,base+.02);
    c.closePath();c.fillStyle=linear(c,0,h,0,base+.04,
      [[0,'#e95d36'],[.25,'#ff882b'],[.58,'#ffb934'],[1,'#ffe68b']]);c.fill();
    c.beginPath();c.moveTo(-.17,base);
    c.bezierCurveTo(-.23,-.70,-.035+b*.40,-.77,tx*.72,h+.145);
    c.bezierCurveTo(tx*.69+.045,h+.24,.17+b*.29,-.77,.098+b*.23,-.71);
    c.bezierCurveTo(.17+b*.16,-.72,.19+b*.12,-.77,.22+b*.20,-.80);
    c.quadraticCurveTo(.26,-.56,.115,base);c.closePath();c.fillStyle='#ffdf69';c.fill();
    c.beginPath();c.moveTo(-.085,base);
    c.quadraticCurveTo(-.17,-.65,.025+b*.32,-.835+r.lift*.07);
    c.quadraticCurveTo(.038+b*.28,-.74,.09,-.68);c.quadraticCurveTo(.15,-.60,.09,base);
    c.closePath();c.fillStyle='#fff4ae';c.fill();
  }

  function silhouette(c,r) {
    const swell=.024*Math.sin(r.time*3.8),left=r.bend*.10,right=r.bend*.045;
    c.beginPath();c.moveTo(-.08+left,-.60);
    c.bezierCurveTo(.14+left,-.66,.37+right,-.51,.54+right,-.35);
    c.bezierCurveTo(.74,-.16,.95+swell,.11,.943,.42);
    c.bezierCurveTo(.939,.75,.72,.875,.43,.906);
    c.bezierCurveTo(.16,.936,-.21,.932,-.45,.908);
    c.bezierCurveTo(-.75,.885,-.94,.74,-.951,.47);
    c.bezierCurveTo(-.973-swell,.18,-.83,-.045,-.64,-.23);
    c.bezierCurveTo(-.48,-.39,-.32,-.51,-.08+left,-.60);c.closePath();
  }
  function gel(c,r) {
    silhouette(c,r);
    const shell=radial(c,-.28,-.22,.02,-.04,.09,1.13,
      [[0,'#ffd39a'],[.30,'#ffae69'],[.60,'#fc864d'],[.80,'#ed6443'],[.95,'#b9493a'],[1,'#983e38']]);
    c.fillStyle=shell;c.fill();
    c.save();c.clip();
    // The rounded flame seen through the gel drifts independently of the shell.
    const coreX=.055*Math.sin(r.time*2.1)-.085*Math.sin(r.yaw),coreY=.56+.026*Math.cos(r.time*2.7);
    c.save();c.translate(coreX,coreY);c.scale(1.02,.73);
    const glow=radial(c,0,0,.03,0,-.04,.88,[[0,'#ffe69c'],[.38,'rgba(255,203,75,.96)'],
      [.69,'rgba(255,185,63,.52)'],[1,'rgba(255,154,53,0)']]);
    oval(c,0,0,.91,.91,0,glow);
    c.beginPath();c.moveTo(-.37,.34);
    c.bezierCurveTo(-.54,.05,-.21,-.16,-.18,-.44);
    c.quadraticCurveTo(-.035,-.32,-.10,-.13);c.quadraticCurveTo(.12,-.25,.14,-.53);
    c.bezierCurveTo(.41,-.25,.47,.04,.29,.29);c.quadraticCurveTo(.02,.47,-.37,.34);c.closePath();
    c.fillStyle=linear(c,0,-.54,0,.38,[[0,'rgba(255,246,163,.37)'],[.60,'rgba(255,240,145,.78)'],[1,'rgba(255,232,140,.18)']]);c.fill();
    c.restore();
    // Refraction gathers at the lower edge; the pupil and mouth are inked afterwards.
    c.beginPath();c.moveTo(-.94,.51);c.bezierCurveTo(-.72,.92,.24,.94,.90,.53);
    c.bezierCurveTo(.66,1.17,-.69,1.17,-.94,.51);c.closePath();
    c.fillStyle=linear(c,0,.52,0,.94,[[0,'rgba(255,204,111,.04)'],[.68,'rgba(255,196,102,.67)'],[1,'rgba(245,116,66,.06)']]);c.fill();
    const spec=linear(c,-.57,-.34,-.43,-.09,[[0,'#fff5d0'],[.42,'#ffedc2'],[1,'rgba(255,230,183,.36)']]);
    c.beginPath();c.moveTo(-.67,-.028);
    c.bezierCurveTo(-.69,-.125,-.55,-.275,-.40,-.334);
    c.bezierCurveTo(-.29,-.377,-.255,-.345,-.281,-.287);
    c.bezierCurveTo(-.293,-.233,-.427,-.170,-.514,-.084);
    c.bezierCurveTo(-.585,-.008,-.645,.029,-.67,-.028);c.closePath();c.fillStyle=spec;c.fill();
    oval(c,-.733,.066,.036,.065,.42,'rgba(255,242,197,.76)');
    c.beginPath();c.moveTo(.558,-.262);c.bezierCurveTo(.752,-.084,.896,.121,.89,.34);
    c.strokeStyle='rgba(255,221,159,.46)';c.lineWidth=.021;c.stroke();
    const pores=[[-.70,.48,.036],[.60,.58,.047],[-.56,.60,.019],[.70,.38,.018],[.36,.70,.021]];
    for(const [x,y,z] of pores){
      const px=x+.063*Math.sin(r.yaw)*Math.abs(x),py=y+.012*Math.sin(r.time*2.8+x*9);
      oval(c,px,py,z,z*1.12,0,'rgba(242,141,63,.28)');
      oval(c,px-z*.28,py-z*.37,z*.42,z*.28,-.33,'rgba(255,245,173,.82)');
    }
    c.restore();
    silhouette(c,r);c.lineWidth=.012;c.strokeStyle='rgba(147,67,51,.80)';c.stroke();
  }

  // Features wrap around the curved front. The far eye naturally slips behind
  // the contour in profile. The same projection feeds the projectile emitter.
  function project(r,longitude,y) {
    const a=longitude+r.yaw;
    return {x:.86*Math.sin(a),y:y+.035*(1-Math.cos(a)),depth:Math.cos(a)};
  }
  function mouthPoint(r){return project(r,0,.242+.025*r.crouch-.023*r.breath+.018*r.lookY)}
  function mouth(p={}) {
    const r=poseOf(p),q=mouthPoint(r);
    return {x:q.x*r.sx,y:q.y*r.sy+r.floorShift};
  }
  function face(c,r) {
    for(const s of [-1,1]){
      const cheek=project(r,s*.733,.230);
      if(cheek.depth>.015){
        c.save();c.translate(cheek.x,cheek.y);c.scale(.157*Math.max(.20,cheek.depth),.076);
        const blush=radial(c,0,0,0,0,0,1,[[0,'rgba(203,75,64,.55)'],[.52,'rgba(227,97,69,.37)'],[1,'rgba(241,124,84,0)']]);
        oval(c,0,0,1,1,0,blush);c.restore();
      }
      const p=project(r,s*.424,.051+.018*r.lookY);
      if(p.depth<.055)continue;
      const open=1-r.blink,w=.089*Math.sqrt(p.depth),h=.109*(1+.085*r.breath);
      if(open<.18){
        c.beginPath();c.moveTo(p.x-w,p.y+.005);c.quadraticCurveTo(p.x,p.y+.043,p.x+w,p.y-.004);
        c.lineCap='round';c.lineWidth=.026;c.strokeStyle='#683b32';c.stroke();continue;
      }
      const cx=p.x+.020*r.lookX,cy=p.y+.017*r.lookY;
      const color=linear(c,cx,cy-h,cx,cy+h,[[0,'#281d28'],[.62,'#45282b'],[1,'#855136']]);
      oval(c,cx,cy,w,h*open,-.05*s,color);
      oval(c,cx-w*.26,cy-h*.35*open,w*.32,h*.235*open,-.15,'#fff6de');
      oval(c,cx+w*.35,cy+h*.45*open,w*.13,h*.10*open,0,'#edb77f');
    }
    const p=mouthPoint(r);
    if(p.depth<.015)return;
    c.save();c.translate(p.x,p.y);c.scale(Math.max(.24,p.depth),1);
    if(r.breath>.38){
      const nx=.048+r.breath*.060,ny=.040+r.breath*.061;
      oval(c,0,0,nx,ny,0,'#713d32');oval(c,0,-.009,nx*.80,ny*.74,0,'#512e2c');
      oval(c,.005,ny*.52,nx*.60,ny*.22,0,'#da8b6c');
    }else{
      const w=.056+.044*r.grin;
      c.beginPath();c.moveTo(-w,-.014);c.bezierCurveTo(-w*.67,.046,w*.59,.052,w,-.015);
      c.lineCap='round';c.lineWidth=.027;c.strokeStyle='#754231';c.stroke();
    }
    c.restore();
  }
  function draw(c,p={}) {
    const r=poseOf(p);
    c.save();c.translate(0,r.floorShift);c.scale(r.sx,r.sy);c.lineJoin='round';c.lineCap='round';
    flame(c,r);gel(c,r);face(c,r);c.restore();
  }
  globalThis.InkPuppet=Object.freeze({draw,mouth});
})();

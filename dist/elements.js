// The fifth entry is the first powered one. A paired exit keeps its own
// source element even when the player has already sketched the next pair.
const portalElements=(()=>{
  function form(id,name,light,accent,castTime,contact){
    const rgb=[1,3,5].map(i=>parseInt(light.slice(i,i+2),16)/255);
    return {id,name,light,accent,rgb,castTime,contact};
  }
  const sequence=[
    form('fire','炎','#ff9757','#ffe4ab',.56,.54),
    form('thunder','雷鳴','#aabbff','#f1f7ff',.62,.43),
    form('blizzard','吹雪','#b8e5ff','#f7fdff',.68,.55),
    form('surf','白波','#62c9cf','#e2fbec',.64,.59),
    form('sand','砂嵐','#deaa68','#ffe1a0',.62,.54),
    form('petals','花吹雪','#f0a8ba','#ffe5e4',.65,.57),
    form('frost','霜結晶','#93dceb','#e2faff',.70,.62),
    form('fireflies','蛍火','#c4eb71','#fff6ac',.67,.58),
    form('aurora','オーロラ','#70dfab','#b2a3fe',.76,.57),
    form('meteor','流星群','#f5bb83','#d0e9ff',.68,.47)
  ];
  return {forCount:n=>n>=4?sequence[(n-4)%sequence.length]:null};
})();

function createPortalPowers(ctx,reduced){
  const fire=createElementalFire(ctx,reduced);
  const clamp=x=>Math.min(1,Math.max(0,x));
  function ramp(x,a,b){const k=clamp((x-a)/(b-a));return k*k*(3-2*k);}
  function hash(n){const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);}
  function glow(c,x,y,rx,ry,color,alpha=1){
    if(rx<=0||ry<=0||alpha<=0)return;
    c.save();c.translate(x,y);c.scale(rx,ry);c.globalAlpha*=clamp(alpha);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(.28,color+'9c');g.addColorStop(.65,color+'29');g.addColorStop(1,color+'00');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  const brush={hash,glow};
  const art={...createStormArt(brush),...createEarthArt(brush),...createNightArt(brush)};
  const canvas=document.createElement('canvas'),off=canvas.getContext('2d');
  // The same scratch surface softens a free-standing effect before it meets the scene.
  // Inside a slit the drawn aperture itself supplies the mask.
  function surface(w,h){
    const ratio=Math.min(1.3,1100/w,480/h);
    const sw=Math.max(2,Math.ceil(w*ratio)),sh=Math.max(2,Math.ceil(h*ratio));
    // Round allocation up to buckets, avoiding full reallocations as the mouth moves.
    const cw=Math.ceil(sw/64)*64,ch=Math.ceil(sh/64)*64;
    if(canvas.width<cw)canvas.width=cw;
    if(canvas.height<ch)canvas.height=ch;
    off.setTransform(sw/w,0,0,sh/h,0,0);off.clearRect(0,0,w,h);
    return {sw,sh};
  }
  function paint(c,mode,phase,w,h,t,u,tier,seed){
    c.save();art[mode.id](c,{phase,w,h,t:reduced?1.27:t,u,tier,seed,reduced});c.restore();
  }
  function emission(mode,u){
    if(!mode)return 0;
    if(mode.id==='thunder')return .28*ramp(u,.12,.31)*(1-ramp(u,.67,.90))+.72*ramp(u,.36,.43)*(1-ramp(u,.46,.79));
    return ramp(u,.13,.32)*(1-ramp(u,.63,.90));
  }
  function cast(mouth,target,r,u,t,gate){
    const mode=gate.mode;
    if(!mode)return;
    if(mode.id==='fire'){fire.breath(mouth,target,r,u,t,gate.element);return;}
    const dx=target.x-mouth.x,dy=target.y-mouth.y,w=Math.hypot(dx,dy);
    const head=ramp(u,mode.id==='thunder'?.34:.14,mode.contact),tail=ramp(u,.62,.95);
    if(w<2||head-tail<.012)return;
    const h=Math.max(4,Math.min(r*(1.2+.13*gate.element),w*.49+r*.17));
    const {sw,sh}=surface(w,h);
    paint(off,mode,'cast',w,h,t,u,gate.element,gate.seed);
    const auto=off.createLinearGradient(0,0,w,0),span=head-tail;
    auto.addColorStop(0,tail?'transparent':'#000');auto.addColorStop(tail,tail?'transparent':'#000');
    auto.addColorStop(tail+Math.min(.09,span*.42),'#000');
    auto.addColorStop(head-Math.min(.09,span*.42),'#000');auto.addColorStop(head,head>.999?'#000':'transparent');
    auto.addColorStop(1,head>.999?'#000':'transparent');
    off.globalCompositeOperation='destination-in';off.fillStyle=auto;off.fillRect(0,0,w,h);off.globalCompositeOperation='source-over';
    ctx.save();ctx.translate(mouth.x,mouth.y);ctx.rotate(Math.atan2(dy,dx));if(dx<0)ctx.scale(1,-1);
    ctx.drawImage(canvas,0,0,sw,sh,0,-h*.5,w,h);ctx.restore();
  }
  function interior(a,b,g,t,amount){
    if(!g.mode)return;
    if(g.mode.id==='fire'){fire.interior(a,b,g,t,amount);return;}
    let x=Infinity,y=Infinity,r=-Infinity,d=-Infinity;
    for(const lip of [a,b])for(const p of lip){x=Math.min(x,p.x);y=Math.min(y,p.y);r=Math.max(r,p.x);d=Math.max(d,p.y);}
    const w=Math.max(1,r-x),h=Math.max(1,d-y);
    ctx.save();ctx.translate(x,y);ctx.globalAlpha*=amount;
    paint(ctx,g.mode,'inside',w,h,t,t-g.litAt,g.element,g.seed);ctx.restore();
  }
  function mantle(anchors,r,t,tier,mode){
    if(!mode||mode.id==='fire'){fire.mantle(anchors,r,t,tier);return;}
    const center=(anchors.left.x+anchors.right.x)/2,shoulder=(anchors.left.y+anchors.right.y)/2;
    const width=r*(2.42+.17*(tier-3)),height=r*(2.06+.18*(tier-3));
    ctx.save();ctx.translate(center-width*.5,shoulder-height*.64);
    paint(ctx,mode,'coat',width,height,t,1,tier,2.7);ctx.restore();
  }
  function groundLight(g,r,strength){
    if(!g.mode)return;
    if(g.mode.id==='fire'){fire.groundLight(g,r,strength);return;}
    ctx.save();ctx.translate(g.pos.x,g.pos.y);ctx.rotate(Math.atan2(g.t.y,g.t.x));
    ctx.globalCompositeOperation='screen';
    glow(ctx,0,0,Math.min(g.length*.79,r*3.8),r*.76,g.mode.light,.33*strength);ctx.restore();
  }
  function vent(g,r,u,t){
    if(!g.mode||u<=0||u>=.81)return;
    if(g.mode.id==='fire'){fire.vent(g,r,u,t);return;}
    const k=ramp(u,0,.19)*(1-ramp(u,.34,.81));
    const w=r*(2.12+.16*g.element),h=r*(1.55+.12*g.element);
    ctx.save();ctx.globalAlpha*=k;ctx.translate(g.pos.x-w*.5,g.pos.y-h*.85);
    paint(ctx,g.mode,'vent',w,h,t,u,g.element,g.seed);ctx.restore();
  }
  return {emission,cast,interior,mantle,groundLight,vent,clear:fire.clear,tick:fire.tick,drawParticles:fire.drawParticles};
}

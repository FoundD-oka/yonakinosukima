// A page owns one edition. All art below is drawn relative to a real mouth,
// projectile or portal, so it follows the same physical intersections as fire.
(() => {
  'use strict';
  const editions = {
    fire: {name:'炎のヨナキ', shot:'鬼火', ink:'#965047', hood:'#695580', coat:'#55415f', sleeve:'#60496f', scarf:'#a34252', cuff:'#bd6171', iris:'#ffa12e', glint:'#ffe885', rim:'#21080b'},
    ice: {name:'氷のヨナキ', shot:'氷のつぶて', ink:'#356c7f', hood:'#507e91', coat:'#345769', sleeve:'#517787', scarf:'#80c7cf', cuff:'#aedce2', iris:'#89dce8', glint:'#effffe', rim:'#153b49'},
    thunder: {name:'雷のヨナキ', shot:'雷の玉', ink:'#775c94', hood:'#615486', coat:'#433953', sleeve:'#685a85', scarf:'#d2a153', cuff:'#e6bd70', iris:'#ffbd52', glint:'#fff7b3', rim:'#4d365e'}
  };
  const ids=Object.keys(editions);
  function choose(storage,random=Math.random){
    let last,remaining=[];
    const key='yonaki-editions-v1';
    try{
      const saved=JSON.parse(storage.getItem(key));
      if(saved&&ids.includes(saved.last)){
        last=saved.last;
        if(Array.isArray(saved.remaining)&&saved.remaining.length<ids.length&&
           new Set(saved.remaining).size===saved.remaining.length&&saved.remaining.every(id=>ids.includes(id)&&id!==last)){
          remaining=saved.remaining;
        }
      }
    }catch{}
    if(!remaining.length)remaining=ids.slice();
    const choices=remaining.filter(id=>id!==last);
    const id=choices[Math.floor(random()*choices.length)];
    try{storage.setItem(key,JSON.stringify({last:id,remaining:remaining.filter(other=>other!==id)}))}catch{}
    return id;
  }
  const tau=Math.PI*2;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
  const hash=n=>{const k=Math.sin(n*88.41+3.1)*38733.57;return k-Math.floor(k)};
  const grains=Array.from({length:67},(_,i)=>[hash(i*5+3),hash(i*7+8),hash(i*3+23),hash(i*11+4)]);
  const grain=(seed,i)=>grains[(Math.abs(Math.floor(seed*13))+i)%grains.length];

  let art;
  function prepare(id){
    if(id!=='ice'||art)return;
    art=document.getElementById('weather-art');
    if(art)art.src=art.dataset.src;
  }
  function haze(c,x,y,w,h,center,edge){
    if(w<=0||h<=0)return;
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,center);g.addColorStop(1,edge);c.fillStyle=g;c.fillRect(-1,-1,2,2);
    c.restore();
  }
  // Tiles share the same light direction: two etched snow crystals, two broken
  // prisms, one storm bank before/during discharge, airborne snow, and a ridge.
  function tile(c,id,x,y,w,h,angle=0,opacity=1){
    if(w<=0||h<=0||opacity<=.006)return;
    c.save();c.translate(x,y);c.rotate(angle);c.globalAlpha*=clamp(opacity);
    if(art?.complete&&art.naturalWidth){
      const n=art.naturalWidth/4;
      // Leave a gutter between cells, including when Safari downsamples wisps.
      c.drawImage(art,(id%4)*n+4,Math.floor(id/4)*n+4,n-8,n-8,-w/2,-h/2,w,h);
    }else if(id<4){
      // Immediate ink silhouette if the texture is still downloading.
      c.scale(w,h);c.beginPath();
      if(id<2){for(let i=0;i<6;i++){
        c.moveTo(0,0);c.lineTo(0,-.46);c.moveTo(-.15,-.32);c.lineTo(0,-.19);c.lineTo(.15,-.32);c.rotate(tau/6)}
        c.strokeStyle='#76aabe';c.lineWidth=.036;c.stroke();
      }else{c.moveTo(0,-.46);c.lineTo(.23,-.16);c.lineTo(.12,.33);c.lineTo(-.12,.46);
        c.lineTo(-.21,-.13);c.closePath();c.fillStyle='#83b6c9';c.fill()}
    }else if(id<7){
      haze(c,0,0,w*.5,h*.37,id===6?'rgba(166,214,224,.55)':'rgba(85,76,114,.66)','rgba(164,177,201,0)');
    }
    c.restore();
  }
  function sparkle(c,x,y,r,angle=0){
    if(r<=0)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);
    c.beginPath();c.moveTo(0,-1);c.quadraticCurveTo(.075,-.12,.68,0);
    c.quadraticCurveTo(.07,.055,0,1);c.quadraticCurveTo(-.07,.095,-.68,0);
    c.quadraticCurveTo(-.065,-.13,0,-1);c.fillStyle='#fcffff';c.fill();c.restore();
  }

  // A wind front rolls off the mouth of the slit. Fine snow streams through
  // it while the heavier fragments follow their own falling trajectories.
  function drift(c,r,t,seed,p){
    for(let i=0;i<5;i++){
      const [a,b,k]=grain(seed,i+11),u=(t*.70+i/5)%1;
      const x=r*(Math.sin(u*4.6+.5)*.30+(a-.50)*(.25+.90*u)+.46*u*u);
      const y=-r*(.16+u*(1.38+.62*p));
      tile(c,6,x,y,r*(.64+u*(1.10+b)),r*(.44+u*.77),-.48+u*.29+k*.32,
        (.26+.11*p)*Math.sin(Math.PI*u));
    }
    c.save();c.lineCap='round';c.beginPath();
    for(let i=0;i<23;i++){
      const [a,b,k,v]=grain(seed,i),u=(t*(.77+.28*k)+a)%1;
      const x=r*((b-.5)*(.28+1.6*u)+.34*Math.sin(u*4.3)+.54*u*u);
      const y=-r*u*(1.35+.76*p);
      c.moveTo(x,y);c.lineTo(x+r*(u-.38)*(.06+.13*v),y-r*(.035+.08*k)*Math.sin(Math.PI*u));
    }
    c.strokeStyle='rgba(94,157,179,.60)';c.lineWidth=r*.015;c.stroke();c.restore();
  }
  function crystalBloom(c,x,y,d,angle,t,seed){
    if(t<=0||t>=1)return;
    const growth=smooth(.04,.42,t),fracture=smooth(.53,.91,t),cell=Math.floor(seed)%2;
    if(growth<=0)return;
    c.save();c.translate(x,y);c.rotate(angle-.11*growth);c.globalAlpha*=1-smooth(.67,1,t);
    // Reveal the center first and the new dendrites last. On fracture the six
    // sectors separate along actual radial planes, carrying their etched faces.
    const rad=d*.53*(.13+.87*growth);
    if(!fracture){
      c.save();c.beginPath();c.arc(0,0,rad,0,tau);c.clip();tile(c,cell,0,0,d,d);c.restore();
    }else for(let j=0;j<6;j++){
      const a=-Math.PI/2+j*tau/6,b=a-Math.PI/6;
      c.save();
      c.translate(Math.cos(a)*d*fracture*.25,(Math.sin(a)*.27*fracture+.28*fracture*fracture)*d);
      c.rotate(fracture*(hash(j+seed)-.5)*.52);
      c.beginPath();c.moveTo(0,0);c.arc(0,0,rad,b-.005,b+tau/6+.005);c.closePath();c.clip();
      tile(c,cell,0,0,d,d);c.restore();
    }
    if(t<.51)sparkle(c,d*(growth*.27-.20),-d*(growth*.30-.04),d*.14*Math.sin(Math.PI*growth),.16);
    c.restore();
  }
  function shatter(c,r,p,t,seed,count,down){
    for(let i=0;i<count;i++){
      const [a,b,k,v]=grain(seed,i+32),u=clamp((t-v*.15)/(.85-v*.10));
      if(u<=0||u>=1)continue;
      const size=r*(.12+.31*k)*(.8+.48*p);
      const fall=2.75*u*u;
      const x=r*((a-.46)*3.5*u+down.x*fall),y=r*(-(1.1+b*2.8)*u+down.y*fall);
      tile(c,2+i%2,x,y,size*.78,size,(a-.5)*2+u*(v-.5)*7,1-smooth(.52,1,u));
    }
  }
  function blizzard(c,r,p,t,seed,down){
    const lift=smooth(0,.36,t),fade=1-smooth(.60,1,t);
    c.save();c.globalAlpha*=fade;
    drift(c,r*(.51+.69*lift),t*1.27,seed,p);
    for(let i=0;i<3;i++){
      const [a,b]=grain(seed,i+8);
      tile(c,6,r*(i-1)*(.18+.74*lift),-r*(.13+.28*b)*lift,
        r*(.66+lift*(.8+a)),r*(.32+.52*lift),-.26+i*.21,.69*lift);
    }
    c.restore();
    // The near ice shelf buckles in succession. Edge-on splinters behind the
    // broad foreground plates give the burst depth on a pale background.
    c.save();c.globalAlpha*=fade;
    haze(c,0,0,r*(1.05+.95*lift),r*.17,'rgba(54,100,136,.50)','rgba(143,193,208,0)');
    for(let i=0;i<6;i++){
      const side=i%2?1:-1,lane=(i%3)/2,k=smooth(.035+.11*lane,.36+.06*lane,t);
      const [a,b]=grain(seed,i+4),h=r*(.68+.73*b+.30*p)*k;
      c.save();c.translate(side*r*(.03+lane*.65)*k,0);c.rotate(side*(.30+.83*lane+.11*a));
      tile(c,2+i%2,0,-h*.43,h*(.47+.25*a),h);c.restore();
    }
    c.restore();
    crystalBloom(c,r*.34*lift,-r*(.16+1.36*lift),r*(1.30+.51*p),.18,t,seed);
    const bud=smooth(.09,.44,t);
    tile(c,1,-r*.54*bud,-r*.54*bud,r*.68*bud,r*.55*bud,-.38+.45*t,fade*.85);
    if(t>.30)shatter(c,r,p,(t-.30)/.70,seed,17,down);
  }
  function interior(c,id,width,depth,time,seed){
    if(id==='ice'){
      c.save();c.scale(1,-1);
      tile(c,7,Math.sin(time*.32+seed)*width*.025,0,width*1.18,depth*2.3,0,.89);
      c.restore();
    }else{
      InkLightning.interior(c,width,depth,time,seed);
    }
  }
  function vent(c,id,g,time,r,shape){
    const heat=clamp((shape.heat-.12)/.83)*shape.open;
    if(heat<.025)return;
    const unit=Math.min(r,shape.length*.55),s=shape.seed;
    // heat decays linearly after each new hit and is reset on the next hit.
    const age=Math.max(0,(1-shape.heat)/.21),ring=shape.contour;
    const at=clamp(g.chargePosition??.50),anchor=ring[Math.round(at*(ring.length-1))];
    const reach=.07+.91*smooth(0,.56,age);
    c.save();c.globalAlpha*=heat;
    let started=false;
    c.beginPath();
    for(const v of ring){
      if(Math.abs(v.t-at)>reach)continue;
      const x=v.x+v.nx*v.back*.76,y=v.y+v.ny*v.back*.76;
      if(started)c.lineTo(x,y);else{c.moveTo(x,y);started=true}
    }
    c.strokeStyle=id==='ice'?'#b4ecf2':'#f3d3a3';c.lineWidth=unit*.024;c.stroke();
    for(let i=0;i<8;i++){
      const [a,b,k]=grain(s,i+24),v=ring[Math.round((.08+(i+.60*a)*.10)*(ring.length-1))];
      const growth=clamp((reach-Math.abs(v.t-at))/.18);
      if(!growth)continue;
      const x=v.x+v.nx*v.back,y=v.y+v.ny*v.back;
      if(id==='ice'){
        const size=unit*(.09+.12*b)*growth;
        tile(c,i%2,x,y,size,size*.85,k+time*.06);
      }else{
        const phase=(age*.89+a)%1;
        if(phase<.40)sparkle(c,x,y,unit*.12*growth*Math.sin(Math.PI*phase/.40),.23);
      }
    }
    c.restore();
    c.save();c.translate(anchor.x,anchor.y);c.transform(-anchor.ny,anchor.nx,-anchor.nx,-anchor.ny,0,0);
    c.globalAlpha*=smooth(.025,.43,heat);
    if(id==='thunder'){
      InkLightning.vent(c,unit,heat,age,s,g.role==='entry');
    }else if(g.role==='entry'){
      // Spent energy is drawn into the entry. The paired exit emits it.
      // Leave the space above a struck entry for the actual chained eruption.
      for(let i=0;i<3;i++){
        const [a,b,k]=grain(s,i+18),u=1-(age*(.82+.18*a)+b)%1;
        const x=(a-.50)*unit*1.3*u,y=-unit*(.33+.36*k)*u;
        tile(c,6,x,y,unit*(.20+.47*u),unit*(.12+.23*u),a-.5,.45*Math.sin(Math.PI*u));
        tile(c,2+i%2,x,y,unit*.10*u,unit*.17*u,u*2+a,Math.sin(Math.PI*u));
      }
    }else{
      drift(c,unit*(.41+.66*heat),age*.95+hash(s),s,heat);
      for(let i=0;i<3;i++){
        const [a,b,k]=grain(s,i),slide=smooth(i*.035,.22+i*.035,age);
        const h=unit*(.40+.72*b)*slide*(.33+.72*heat),angle=(i-1)*.49+.17*(a-.5);
        c.save();c.translate((i-1)*unit*.18,0);c.rotate(angle);
        tile(c,2+i%2,0,-h*.45,h*(.51+k*.23),h);c.restore();
      }
      const fl=(age*.56+hash(s))%1,size=unit*(.18+.15*heat)*Math.sin(Math.PI*fl);
      tile(c,0,unit*(fl*.36+.11),-unit*(.30+fl*1.36)*heat,size,size,fl+s,.88);
    }
    c.restore();
  }
  function projectile(c,id,o,r){
    const size=r*(.19+.07*o.energy),trail=o.trail;
    c.save();
    if(id==='ice'){
      for(let i=0;i<trail.length;i+=2){
        const q=trail[i],k=(i+1)/trail.length;
        tile(c,6,q.x,q.y+(1-k)*size*.68,size*(2.2-k*.56),size*(1.28-k*.41),o.age*.64+i*.31,.12+.32*k);
      }
      c.translate(o.x,o.y);c.rotate(Math.atan2(o.vy,o.vx)+Math.PI/2);
      tile(c,3,-size*.22,size*.30,size*1.1,size*1.55,-.41);
      tile(c,2,0,-size*.18,size*(1.36+.2*Math.sin(o.age*9)),size*2.85,.11);
      sparkle(c,size*.08,-size*.72,size*(.26+.16*Math.sin(o.age*14)),.27);
    }else{
      InkLightning.projectile(c,o,size);
    }
    c.restore();
  }
  function mantle(c,id,pose,mouth){
    const p=pose.heat,t=pose.phase,b=pose.blow;
    if(!p)return;
    c.save();c.globalAlpha*=smooth(0,.52,p);
    if(id==='thunder'){
      InkLightning.mantle(c,pose,mouth);
    }else{
      for(const side of [-1,1]){
        const x=side*(.80+.035*Math.sin(t*2+side)),y=.35+.055*Math.sin(t*2.8+side);
        tile(c,6,x,y+.07,.47,.32,t*.08,.62);
        tile(c,side<0?0:1,x,y,.20+.15*p,.19+.15*p,side*.41+t*.32);
        const u=(t*.63+(side+1)*.36)%1;
        tile(c,2,x+side*.16*u,y-.35*u,.09,.16,t+side,Math.sin(Math.PI*u));
      }
      if(b>.01&&mouth){
        const {x,y}=mouth;haze(c,x,y,.42*b,.28*b,'rgba(192,249,252,.85)','rgba(217,223,251,0)');
        tile(c,6,x,y,.64*b,.45*b,t*.4,.76);tile(c,0,x,y,.29*b,.29*b,t*1.6);
      }
    }
    c.restore();
  }
  function mark(c,id,kind,t,r,p,seed,normal){
    const down={x:normal.x,y:-normal.y};
    if(kind==='eruption'){
      if(id==='ice')blizzard(c,r,p,t,seed,down);else InkLightning.eruption(c,r,p,t,seed,down);
    }else if(id==='ice'){
      tile(c,6,0,-r*t*.30,r*(.30+1.3*t),r*(.22+.46*t),-.14,(1-t)*.80);
      shatter(c,r*.82,p,t,seed,9,down);
    }else{
      InkLightning.impact(c,r,p,t,seed);
    }
  }
  globalThis.InkEditions={editions,choose,prepare,interior,vent,projectile,mantle,mark};
})();

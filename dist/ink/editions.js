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
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=(a,b,t)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)};
  const hash=n=>{const k=Math.sin(n*88.41+3.1)*38733.57;return k-Math.floor(k)};
  const grains=Array.from({length:67},(_,i)=>[hash(i*5+3),hash(i*7+8),hash(i*3+23),hash(i*11+4)]);
  const grain=(seed,i)=>grains[(Math.abs(Math.floor(seed*13))+i)%grains.length];
  // Each element draws flat ink shapes in the same frames the fire uses.
  const kit=id=>id==='ice'?globalThis.InkIce:globalThis.InkLightning;

  function interior(c,id,width,depth,time,seed){kit(id).interior(c,width,depth,time,seed)}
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
        InkIce.flake(c,x,y,unit*(.07+.08*b)*growth,k*2+time*.4,false);
      }else{
        const phase=(age*.89+a)%1;
        if(phase<.40)InkLightning.crackle(c,x,y,unit*.12*growth*Math.sin(Math.PI*phase/.40),
          Math.floor(age*15)*7+i,Math.atan2(v.ny,v.nx)+(a-.5)*.8);
      }
    }
    c.restore();
    c.save();c.translate(anchor.x,anchor.y);c.transform(-anchor.ny,anchor.nx,-anchor.nx,-anchor.ny,0,0);
    c.globalAlpha*=smooth(.025,.43,heat);
    kit(id).vent(c,unit,heat,age,s);
    c.restore();
  }
  function projectile(c,id,o,r){
    c.save();kit(id).projectile(c,o,r*(.19+.07*o.energy));c.restore();
  }
  function mantle(c,id,pose,mouth){
    if(!pose.heat)return;
    c.save();c.globalAlpha*=smooth(0,.52,pose.heat);kit(id).mantle(c,pose,mouth);c.restore();
  }
  function mark(c,id,kind,t,r,p,seed,normal){
    const down={x:normal.x,y:-normal.y};
    if(kind==='eruption')kit(id).eruption(c,r,p,t,seed,down);
    else kit(id).impact(c,r,p,t,seed,down);
  }
  globalThis.InkEditions={editions,choose,interior,vent,projectile,mantle,mark};
})();

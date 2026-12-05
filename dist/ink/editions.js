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
  const hash=n=>{const k=Math.sin(n*88.41+3.1)*38733.57;return k-Math.floor(k)};
  const mix=(a,b,t)=>a+(b-a)*t;
  function face(c,points,color){
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    c.closePath();c.fillStyle=color;c.fill();
  }
  function haze(c,x,y,rx,ry,inner,edge){
    if(rx<.0001||ry<.0001)return;
    c.save();c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,inner);g.addColorStop(1,edge);
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }
  // Longitudinal facets stay locked to a crystal as it grows or tumbles.
  function crystal(c,x,y,height,width,angle){
    if(height<=0||width<=0)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(width,height);
    const tip=[.12,-1],heel=[-.08,.04],spine=[-.19,-.78],left=[-1,-.59],right=[.85,-.70];
    const glass=c.createLinearGradient(0,-1,0,0);
    glass.addColorStop(0,'#f4ffff');glass.addColorStop(.38,'#afdde5');glass.addColorStop(.63,'#dfedf6');glass.addColorStop(1,'#598baf');
    face(c,[heel,[-.83,-.14],left,tip,right,[.62,-.12]],'#3f6d89');
    face(c,[heel,[-.77,-.15],[-.92,-.58],spine], '#83b6cf');
    face(c,[heel,spine,tip,[.76,-.69],[.53,-.16]],glass);
    face(c,[tip,left,spine],'#defbff');
    face(c,[spine,[-.09,-.82],heel],'#f5ffff');
    face(c,[[-.66,-.39],[.57,-.52],[.56,-.48],[-.54,-.36]],'rgba(255,255,255,.59)');
    c.restore();
  }
  function flake(c,x,y,size,angle){
    if(size<=0)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
    c.beginPath();
    for(let i=0;i<6;i++){
      c.moveTo(0,0);c.lineTo(0,-1);c.moveTo(-.22,-.64);c.lineTo(0,-.45);c.lineTo(.22,-.64);
      c.rotate(tau/6);
    }
    c.lineWidth=.105;c.strokeStyle='#76aebe';c.lineCap='round';c.stroke();c.restore();
  }

  // Displace a seeded channel once. The leader grows down those exact paths;
  // the brighter return travels the same trunk, leaving the branches dim.
  function channel(seed){
    function split(x,y,X,Y,spread,depth,k,points){
      if(!depth){points.push([X,Y]);return}
      const mx=mix(x,X,.44+.12*hash(k)),my=(y+Y)*.5+(hash(k+19)-.5)*spread;
      split(x,y,mx,my,spread*.57,depth-1,k*2+1,points);
      split(mx,my,X,Y,spread*.57,depth-1,k*2+2,points);
    }
    const trunk=[[0,0]];split(0,0,1,0,.64,4,seed,trunk);
    const arms=[];
    for(let i=0;i<6;i++){
      const at=2+i*2,a=trunk[at],sign=i%2?1:-1,arm=[a];
      split(...a,a[0]+.10+.14*hash(seed+i),a[1]+sign*(.18+.30*hash(seed+2*i)),.23,3,seed+49*i,arm);
      arms.push({at,arm});
    }
    return {trunk,arms};
  }
  const channels=Array.from({length:17},(_,i)=>channel(i+5));
  function arc(c,x,y,X,Y,spread,width,seed,reveal=1,light=1){
    const dx=X-x,dy=Y-y,len=Math.hypot(dx,dy);
    if(len<.0001||width<=0||reveal<=0)return;
    const {trunk,arms}=channels[Math.abs(Math.floor(seed))%channels.length],nx=-dy/len*spread,ny=dx/len*spread;
    function path(points,progress){
      const end=clamp(progress)*(points.length-1),last=Math.floor(end);
      function at(p,start){const px=x+dx*p[0]+nx*p[1],py=y+dy*p[0]+ny*p[1];if(start)c.moveTo(px,py);else c.lineTo(px,py)}
      points.forEach((p,i)=>{if(i<=last)at(p,i===0)});
      if(last<points.length-1){const p=points[last],q=points[last+1],t=end-last;at([mix(p[0],q[0],t),mix(p[1],q[1],t)],false)}
    }
    c.save();c.lineJoin='round';c.lineCap='round';
    c.beginPath();for(const {at,arm} of arms){const p=(reveal-at/(trunk.length-1))*3;if(p>0)path(arm,p)}
    c.strokeStyle='#9274ad';c.lineWidth=width*.58;c.stroke();
    c.beginPath();path(trunk,reveal);
    for(const [w,col] of [[4.4,'rgba(141,99,196,.24)'],[1.8,'#785692'],[1.05,'#f5c568'],[.50,'#fffdeb']]){
      c.lineWidth=width*w;c.strokeStyle=col;c.stroke();if(light<.25)break;
    }
    c.restore();
  }
  function frostFan(c,r,p,t,seed){
    const growth=1-(1-clamp(t/.40))**3,fade=1-clamp((t-.62)/.38);
    c.save();c.globalAlpha*=fade;
    haze(c,0,-r*.22,r*(1.0+p)*growth,r*.52,'rgba(171,212,224,.64)','rgba(198,222,230,0)');
    for(let i=0;i<11;i++){
      const u=(i*7%11)/10,delay=.15*hash(seed+i),k=1-(1-clamp((t-delay)/.29))**3;
      const h=r*(.52+1.25*Math.sin(Math.PI*(.1+.8*u))+.64*hash(i+seed))*(.70+.55*p);
      crystal(c,r*(u-.5)*(.58+.75*p),0,h*k,r*(.072+.085*hash(seed+3*i))*k,(u-.5)*1.56+.13*(hash(seed+i)-.5));
    }
    for(let i=0;i<13;i++){
      const u=clamp((t-.09*hash(i+seed))/.91),side=2*hash(seed+i*4)-1;
      const x=side*r*(.4+2*u),y=r*(-(.7+hash(i+3)*2.9)*u+2.2*u*u);
      flake(c,x,y,r*(.028+.054*hash(i+19))*Math.sin(Math.PI*u),u*2+i);
    }
    c.restore();
  }
  function discharge(c,r,p,t,seed){
    const after=1-clamp((t-.28)/.72);
    c.save();c.globalAlpha*=after;
    haze(c,0,-.08*r,r*(1.6+p),r*.65,'rgba(188,151,209,.62)','rgba(190,161,212,0)');
    for(let i=0;i<5;i++){
      const angle=(i-2)*.42+(hash(seed+i)-.5)*.28,len=r*(1.32+1.45*p)*(.74+.45*hash(seed+i*5));
      const reveal=clamp((t-.025*(i%3))/.18);
      if(i===2){
        // The stepped leader comes down. The broad return stroke climbs back
        // up the very same channel, briefly lighting the ink at the contact.
        const x=Math.sin(angle)*len+r*.34,y=-len*1.22,key=seed*11+i;
        arc(c,x,y,0,0,r*1.5,r*.040,key,reveal);
        const climb=clamp((t-.18)/.06),surge=climb*(1-clamp((t-.34)/.36));
        if(surge>0){
          c.save();c.globalAlpha*=surge;
          c.beginPath();c.rect(-len,y*climb*1.1,2*len,-y*climb*1.1+r);c.clip();
          arc(c,x,y,0,0,r*1.5,r*(.084+.045*p),key);
          haze(c,0,0,r*.69,r*.25,'#fff0b0','rgba(244,186,103,0)');
          c.restore();
        }
      }else arc(c,(i-2)*r*.09,0,Math.sin(angle)*len,-Math.cos(angle)*len,r*.85,r*(.029+.020*p),seed*11+i,reveal,t<.09?.1:1);
    }
    c.restore();
  }
  function interior(c,id,width,depth,time,seed){
    if(id==='ice'){
      // Distant ridges visible only through the irregular opening.
      for(let layer=0;layer<2;layer++){
        const ridge=[[-width,-depth]];
        for(let i=0;i<=22;i++)ridge.push([(i/11-1)*width,(hash(seed+layer*25+i)*.47-.34+layer*.20)*depth]);
        ridge.push([width,-depth]);
        face(c,ridge,layer?'rgba(220,248,251,.73)':'rgba(69,119,140,.62)');
      }
    }else{
      const beat=time*.88+seed,u=beat%1;
      const x=width*(hash(Math.floor(beat))-.5)*.68;
      c.globalAlpha*=.34+.66*Math.sin(Math.PI*u)**2;
      arc(c,x,depth*.45,x-width*.10,-depth*.45,width*.08,Math.max(.8,depth*.046),Math.floor(beat),clamp(u*6));
    }
  }
  function vent(c,id,g,time,r,shape){
    const intensity=clamp((shape.heat-.12)/.83)*shape.open;if(intensity<.025)return;
    const extent=Math.min(r*2.6,shape.length*1.1),s=shape.seed;
    c.save();c.translate(g.center.x,g.center.y);c.transform(-g.normal.y,g.normal.x,-g.normal.x,-g.normal.y,0,0);
    c.globalAlpha*=Math.min(1,intensity*2);
    if(id==='ice'){
      const h=extent*intensity;
      for(let i=0;i<7;i++){
        const a=i/6-.5;
        crystal(c,a*r*.54,0,h*(.34+.55*hash(s+i*4)),r*(.04+.055*hash(s+i))*intensity,a*1.12);
      }
      for(let i=0;i<8;i++){
        const u=(time*.66+hash(s+i*5))%1;
        flake(c,(hash(i+s)-.5)*r*(.46+u),-h*u,r*.064*Math.sin(u*Math.PI),s+u+i);
      }
    }else{
      const beat=time*1.16+hash(s),u=beat%1;
      const power=.33+.67*Math.sin(Math.PI*u)**3;
      const len=extent*intensity*(.56+.32*hash(Math.floor(beat)+s));
      arc(c,0,0,r*.28*Math.sin(beat),-len,r*.74,r*.053*power,s+Math.floor(beat),clamp(u*7+.05));
      haze(c,0,0,r*.48,r*.19,'rgba(248,210,120,.64)','rgba(247,215,154,0)');
    }
    c.restore();
  }
  function projectile(c,id,o,r){
    const s=o.hops*7+2,size=r*(.15+.06*o.energy),trail=o.trail;
    c.save();
    if(id==='ice'){
      for(let i=0;i<trail.length;i+=3){const p=trail[i],k=(i+1)/trail.length;
        flake(c,p.x,p.y+(1-k)*r*.17,size*(.12+.21*k),o.age+i)}
      c.translate(o.x,o.y);c.rotate(Math.atan2(o.vy,o.vx)+Math.PI/2);
      haze(c,0,0,size*1.6,size*2.1,'rgba(120,206,226,.47)','rgba(144,218,238,0)');
      crystal(c,0,size*.94,size*2.65,size*.68,0);
      crystal(c,0,size*.8,size*1.30,size*.33,-.54);
    }else{
      if(trail.length){const a=trail[0];arc(c,a.x,a.y,o.x,o.y,size*2.4,size*.17,s+Math.floor(o.age*5))}
      haze(c,o.x,o.y,size*2.5,size*2.5,'rgba(228,181,100,.83)','rgba(189,156,234,0)');
      for(let i=0;i<3;i++){const a=o.age*5+i*tau/3;
        arc(c,o.x,o.y,o.x+Math.cos(a)*size*1.28,o.y+Math.sin(a)*size*1.28,size*.8,size*.14,s+i)}
      haze(c,o.x,o.y,size*.72,size*.72,'#fffef4','rgba(244,196,108,0)');
    }
    c.restore();
  }
  function mantle(c,id,pose,mouth){
    if(!pose.heat)return;
    const t=pose.phase,p=pose.heat,b=pose.blow;
    c.save();c.globalAlpha*=clamp(p*2.2);
    // A veil around the mittens leaves the eyes and mouth readable.
    for(let i=0;i<7;i++){
      const a=t*(id==='ice'?.68:1.25)+tau*i/7,x=Math.cos(a)*.95,y=.08+Math.sin(a)*.80;
      if(id==='ice')flake(c,x,y,.063+p*.045,i+t*.53);
      else if(i%2===0)arc(c,x,y,x+.16*Math.cos(a+1),y+.17*Math.sin(a+1),.15,.018,i+Math.floor(t*1.4));
    }
    if(b>.01){
      const x=mouth.x,y=mouth.y;
      haze(c,x,y,.35*b,.26*b,id==='ice'?'rgba(151,228,244,.85)':'rgba(255,221,144,.85)','rgba(240,244,255,0)');
      for(let i=0;i<4;i++){const a=t*2+i*tau/4,dx=Math.cos(a)*.30*b,dy=Math.sin(a)*.28*b;
        if(id==='ice')flake(c,x+dx,y+dy,.053*b,a);
        else arc(c,x+dx,y+dy,x,y,.10,.015*b,i+2);}
    }
    c.restore();
  }
  function mark(c,id,kind,t,r,p,seed){
    if(kind==='eruption'){
      if(id==='ice')frostFan(c,r,p,t,seed);else discharge(c,r,p,t,seed);
    }else if(id==='ice'){
      const fade=1-t;
      for(let i=0;i<8;i++){
        const speed=.41+hash(i+seed),vx=(hash(2*i+seed)-.5)*2.6;
        crystal(c,vx*r*t,r*(-speed*2.4*t+1.4*t*t),r*(.10+.18*speed)*fade,r*.046*fade,vx*(.5+t*1.2));
      }
    }else{
      c.save();c.globalAlpha*=1-t;
      for(let i=0;i<4;i++){
        const a=(i+.3)*Math.PI/4,len=r*(.28+.72*p)*(.55+.45*hash(seed+i));
        arc(c,0,0,Math.cos(a)*len,-Math.sin(a)*len,r*.24,r*.019,seed+i,clamp(t*8+.25));
      }
      c.restore();
    }
  }
  globalThis.InkEditions={editions,choose,interior,vent,projectile,mantle,mark};
})();

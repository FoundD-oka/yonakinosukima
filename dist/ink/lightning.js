// Local-space discharge drawings. Each key selects a held silhouette, so the
// leader and the return stroke use the same channel at any display frame rate.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const clamp = x => Math.min(1, Math.max(0, x));
  function ramp(a, b, x) {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  function noise(key) {
    const x = Math.sin(key * 41.7 + 7.1) * 4391.81;
    return x - Math.floor(x);
  }
  function glow(c, x, y, rx, ry, center, middle, edge) {
    if (rx <= 0 || ry <= 0) return;
    c.save(); c.translate(x, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, center); g.addColorStop(.4, middle); g.addColorStop(1, edge);
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }

  // Distance along the strike, sideways bend, nib pressure. Each long torn
  // facet narrows into the single filament that leads to the next elbow.
  const drawings = [
    [[0,0,0],[.12,-.21,.72],[.29,-.40,1],[.255,.13,.12],[.42,.04,.045],[.57,.28,.84],[.535,-.09,.15],[.71,-.33,.60],[.76,-.07,.04],[.89,.12,.43],[1,0,0]],
    [[0,0,0],[.21,.32,.93],[.34,.27,.08],[.31,-.18,.19],[.49,-.40,.83],[.56,-.16,.055],[.53,.09,.20],[.67,.36,.98],[.79,.04,.08],[.81,-.14,.38],[1,0,0]],
    [[0,0,0],[.18,-.15,.78],[.31,-.39,.84],[.27,.05,.09],[.48,.32,.11],[.64,.44,.96],[.59,-.10,.12],[.75,-.26,.77],[.85,.08,.06],[1,0,0]]
  ];
  const warm = { edge:'#bc773e', body:'#ffc353', core:'#fffce7', aura:'rgba(235,155,51,.24)' };
  const cool = { edge:'#6959a2', body:'#ae9cff', core:'#f5f5ff', aura:'rgba(118,96,209,.27)' };
  const inkCache = new Map();
  const coronaCache = new Map();

  function corona(palette) {
    if (coronaCache.has(palette)) return coronaCache.get(palette);
    const tile=document.createElement('canvas');
    tile.width=tile.height=64;
    const c=tile.getContext('2d');
    glow(c,32,32,32,32,palette.body,palette.aura,'rgba(0,0,0,0)');
    coronaCache.set(palette,tile);
    return tile;
  }

  // The nib sits mostly on one edge: bends produce hooks and empty wedges
  // even when the outline shrinks to a few pixels on a phone.
  function inkShape(strokes, width) {
    const path = new Path2D();
    for (const stroke of strokes) {
      for (let i = 0; i < stroke.length; i++) {
        const [x,y,p] = stroke[i], off = p * width;
        if (!i) path.moveTo(x, y);
        else path.lineTo(x + off * .12, y - off * .78);
      }
      for (let i = stroke.length - 1; i >= 0; i--) {
        const [x,y,p] = stroke[i];
        path.lineTo(x - p * width * .07, y + p * width * .34);
      }
      path.closePath();
    }
    return path;
  }

  function drawing(key) {
    const slot = Math.abs(Math.floor(key)) % 24;
    if (inkCache.has(slot)) return inkCache.get(slot);
    const sign = slot % 2 ? -1 : 1;
    const spine = drawings[slot % drawings.length].map(([x,y,p], i) =>
      [x, sign * (y + (i && x < 1 ? (noise(slot + i * 7) - .5) * .10 : 0)), p]);
    const [a,b,d] = [spine[1], spine[4], spine[7]];
    const fork = [
      // One fork meets the main channel again; the others die in open space.
      [a,[a[0]+.14,a[1]-.15*sign,.26],[a[0]+.10,a[1]-.23*sign,.07],b],
      [b,[b[0]+.09,b[1]+.30*sign,.30],[b[0]+.078,b[1]+.46*sign,.11],[b[0]+.24,b[1]+.69*sign,0]],
      [d,[d[0]+.08,d[1]-.32*sign,.26],[d[0]+.12,d[1]-.28*sign,.06],[d[0]+.22,d[1]-.52*sign,0]]
    ].map(branch => branch.map(([x,y,p],i) => [x,y,i === 0 || i === branch.length-1 ? 0 : p]));
    // The long silhouette is readable at a distance. Short irregularities in
    // its banks break up the ruler-straight edges at full resolution.
    const strokes = [spine,...fork].map((line,n) => {
      const points=[line[0]];
      for(let i=1;i<line.length;i++) {
        const [x,y,p]=line[i-1], [X,Y,P]=line[i];
        const jitter=noise(slot+i*13+n*23)-.5;
        for(const u of [.41,.69,.75]) {
          const notch=u===.69?jitter:0;
          points.push([x+(X-x)*u+notch*.015,y+(Y-y)*u+jitter*.028+notch*.040,
            (p+(P-p)*u)*(u===.69?1.19:.88)]);
        }
        points.push(line[i]);
      }
      return points;
    });
    const veins = new Path2D();
    for (const line of strokes) {
      line.forEach(([x,y], i) => { if (i) veins.lineTo(x,y); else veins.moveTo(x,y); });
    }
    const flecks=new Path2D();
    for(const [i,side] of [[2,-1],[5,1],[7,-1],[8,1]]) {
      const [x,y]=spine[i], off=side*sign*(.14+noise(slot+i)*.16);
      flecks.moveTo(x-.055,y+off);flecks.lineTo(x-.013,y+off*.78);
      flecks.lineTo(x+.038,y+off*.24);flecks.closePath();
    }
    const paths = { veins, flecks, bends:[spine[2],spine[5],spine[7]], bank:inkShape(strokes,.32),
      shell:inkShape(strokes,.265), core:inkShape(strokes,.163) };
    inkCache.set(slot,paths);
    return paths;
  }

  function channel(c,x,y,X,Y,span,key,palette,energy=1,head=1) {
    const dx=X-x,dy=Y-y,len=Math.hypot(dx,dy);
    if (len < .0001 || span <= 0 || energy <= .008 || head <= 0) return;
    const {veins,flecks,bends,bank,shell,core}=drawing(key);
    c.save(); c.translate(x,y); c.rotate(Math.atan2(dy,dx)); c.scale(len,span);
    if (head < 1) { c.beginPath(); c.rect(-.05,-2,head+.05,4); c.clip(); }
    c.globalAlpha *= clamp(energy); c.lineJoin='bevel';
    const light=corona(palette);
    for(const [bx,by,p] of bends) {
      const rx=.13*p,ry=.27*p;
      c.drawImage(light,bx-rx,by-ry,2*rx,2*ry);
    }
    c.lineWidth=.037; c.strokeStyle=palette.aura; c.stroke(veins);
    c.fillStyle=palette.edge; c.fill(bank);
    c.fillStyle=palette.body; c.fill(shell);
    c.lineWidth=.021; c.strokeStyle=palette.body; c.stroke(veins);
    c.lineWidth=.009; c.strokeStyle=palette.core; c.stroke(veins);
    c.fillStyle=palette.core; c.fill(core); c.fill(flecks); c.restore();
  }

  // Flares are off-axis, tapered exposures. A projected glow gives the light
  // something to hit on the game's pale paper.
  function splinter(c,x,y,dx,dy,w,color) {
    const len=Math.hypot(dx,dy);
    if (len < .0001) return;
    const nx=-dy/len*w,ny=dx/len*w;
    c.beginPath(); c.moveTo(x,y);
    c.lineTo(x+dx*.27+nx,y+dy*.27+ny); c.lineTo(x+dx,y+dy);
    c.lineTo(x+dx*.42-nx*.55,y+dy*.42-ny*.55); c.closePath();
    c.fillStyle=color; c.fill();
  }

  // In a side discharge the upper forks lift off the slit while the low
  // channel skips along its surface. All forks share knots with their parent.
  const fans=new Map();
  function fanDrawing(key) {
    const slot=Math.abs(Math.floor(key))%24;
    if(fans.has(slot))return fans.get(slot);
    const n=i=>noise(slot*19+i);
    const ankle=[.13+.07*n(0),-.11-.18*n(1),.9],heel=[.41+.10*n(2),-.08,.55];
    const elbow=[.30+.16*n(13),-.45-.36*n(3),.72],crest=[.48+.15*n(14),-.55-.46*n(4),.81];
    const lip=[.75,-.06-.16*n(5),.49];
    const floor=[[0,0,0],[.08,-.06,.84],ankle,[.27,-.12,.12],[.25,-.22,.48],
      heel,[.62,-.17,.66],[.60,-.07,.08],lip,[.88,-.07,.32],[1.03,.02-n(6)*.09,0]];
    const crown=[ankle,[.28,-.43,.52],[.26,-.30,.09],elbow,[elbow[0]-.028,elbow[1]+.13,.13],crest,
      [crest[0]-.043,crest[1]+.15,.10],[.70,-.66-.19*n(12),.76],[.75+.16*n(16),-.86-.39*n(7),0]];
    const outer=[heel,[.62,-.41,.55],[.60,-.22,.09],[.74,-.40,.49],
      [.82,-.36,.10],[.91,-.46,.44],[1.08,-.55-.20*n(8),0]];
    const far=[[elbow,[.42,-.78,.32],[.44,-.73,.10],[.50,-1.12-.26*n(9),0]],
      [crest,[.63,-.67,.17],[.71,-.73,.28],outer[3]],
      [lip,[.83,.09,.31],[.86,.04,.08],[.96,.15,.21],[1.12,.11,0]]];
    function layer(lines,width) {
      const veins=new Path2D();
      const broken=lines.map((line,j)=>{
        const points=[line[0]];
        for(let i=1;i<line.length;i++){
          const [x,y,p]=line[i-1], [X,Y,P]=line[i], grain=n(j*35+i+17)-.5;
          points.push([x+(X-x)*.57,y+(Y-y)*.57+grain*.073,(p+P)*.52]);
          points.push(line[i]);
        }
        veins.moveTo(points[0][0],points[0][1]);
        for(const [x,y] of points.slice(1))veins.lineTo(x,y);
        return points;
      });
      return {veins,edge:inkShape(broken,width*1.28),bank:inkShape(broken,width),core:inkShape(broken,width*.51)};
    }
    const drawing={front:layer([floor,crown,outer],.126),back:layer(far,.055),heel,crest,
      ends:[floor.at(-1),outer.at(-1),crown.at(-1)]};
    fans.set(slot,drawing);return drawing;
  }

  function fanLayer(c,layer,palette) {
    c.lineJoin='bevel';c.strokeStyle=palette.aura;c.lineWidth=.035;c.stroke(layer.veins);
    c.fillStyle=palette.edge;c.fill(layer.edge);
    c.fillStyle=palette.body;c.fill(layer.bank);
    c.strokeStyle=palette.edge;c.lineWidth=.006;c.stroke(layer.veins);
    c.fillStyle=palette.core;c.fill(layer.core);
  }

  function spread(c,r,p,t,key) {
    // A narrow leader is already visible. Both sides break out just after
    // contact, then a second pulse lights the elevated forks at their full span.
    for(const side of [-1,1]){
      const k=key+(side<0?3:16),delay=noise(k)*.041;
      const head=ramp(.15+delay,.31+delay,t),fade=1-ramp(.49+delay,.83+delay,t);
      if(!head||!fade)continue;
      const reach=r*(3.75+2.15*p)*(.86+.16*noise(k+1));
      const tall=side===(key%2?1:-1);
      const height=r*(1.48+1.22*p)*(tall?.94+.19*noise(k+2):.61+.17*noise(k+2));
      const fan=fanDrawing(k),reveal=head*1.14;
      c.save();c.scale(side*reach,height);c.globalAlpha*=fade;
      // Reveal fixed branches from the impact out, without stretching the
      // ink or moving endpoints while the branches cool.
      const light=corona(warm);
      const wake=ramp(.16+delay,.32+delay,t)*(1-ramp(.34,.62,t));
      c.save();c.globalAlpha*=wake;
      c.drawImage(light,-.04,-.19,1.03*head,.30);
      for(const [x,y] of [fan.heel,fan.crest]){
        const catchLight=ramp(x-.05,x+.20,reveal);
        if(catchLight>0)c.drawImage(light,x-.16*catchLight,y-.13*catchLight,.32*catchLight,.26*catchLight);
      }
      c.restore();
      // The near channel burns out first. The slanted trailing edge lets
      // the high forks hang on after the light leaves the lower channel.
      const spent=ramp(.48+delay,.86+delay,t);
      c.beginPath();c.moveTo(-.025+.85*spent,-1.65);c.lineTo(reveal,-1.65);
      c.lineTo(reveal,.4);c.lineTo(-.025+1.18*spent,.4);c.closePath();c.clip();
      c.save();c.globalAlpha*=.48+.51*ramp(.29,.39,t);
      fanLayer(c,fan.back,cool);c.restore();
      fanLayer(c,fan.front,warm);
      c.restore();
      const flare=ramp(.27+delay,.34+delay,t)*(1-ramp(.42+delay,.61+delay,t));
      if(flare>0){
        c.save();c.globalAlpha*=flare;
        for(const [x,y] of fan.ends){
          if(x>reveal)continue;
          const X=side*reach*x,Y=height*y;
          splinter(c,X,Y,side*r*.36,-r*.12,r*.027,'#e8ae5a');
          splinter(c,X-side*r*.12,Y+r*.16,side*r*.20,-r*.31,r*.025,'#fff3c0');
        }
        c.restore();
      }
    }
  }

  function contact(c,r,t,seed,down) {
    const fade=1-ramp(.54,1,t), travel=1-(1-t)**3;
    if (fade <= 0) return;
    c.save(); c.globalAlpha*=fade;
    const radius=r*(.12+1.68*travel);
    glow(c,0,0,radius*1.20,r*(.12+.31*travel),'#fff7cd','rgba(245,181,66,.39)','rgba(162,103,75,0)');
    // Several disjoint sectors advance along the ground plane, leaving the
    // central contact visible. The inner edge breaks up before the outer one.
    for (let i=0;i<7;i++) {
      const a=i*tau/7+noise(seed+i)*.31;
      const arc=.31+noise(seed+9+i)*.55;
      const rad=radius*(.76+.29*noise(seed+i*5));
      const x=k=>Math.cos(a+arc*k)*rad, y=k=>Math.sin(a+arc*k)*rad*.235;
      c.beginPath(); c.moveTo(x(0),y(0));
      for (let j=1;j<=7;j++) {
        const u=j/7, jolt=1+(noise(seed+31*i+j)-.5)*.14;
        c.lineTo(x(u)*jolt,y(u)*jolt);
      }
      c.lineTo(x(.59)*.95,y(.59)*.81); c.lineTo(x(.4)*.99,y(.4)*.95);
      c.closePath(); c.fillStyle=i%3?'#ffdf83':'#c48d55'; c.fill();
    }
    // Skipping streamers spring from different parts of the expanding edge.
    // Foreshortening is applied after drawing, so they hug the struck plane.
    c.save(); c.scale(1,.26);
    const edge=1-ramp(.46,.90,t);
    for(let i=0;i<5;i++) {
      const a=i*tau/5+noise(seed+i)*.71, b=a+(i%2?.54:-.48);
      channel(c,Math.cos(a)*radius*.29,Math.sin(a)*radius*.29,
        Math.cos(b)*radius*(1.0+.31*noise(seed+42+i)),Math.sin(b)*radius,
        r*.46,Math.floor(seed*7)+i,warm,edge,ramp(0,.14,t));
    }
    c.restore();
    for (let i=0;i<16;i++) {
      const a=noise(seed*3+i*11),b=noise(seed+i*5),z=noise(seed+3+i*7);
      const u=clamp((t-z*.12)/(1-z*.12));
      if (!u) continue;
      const vx=(a-.5)*3.8,vy=-(.55+b*2.25),pull=1.72;
      const x=r*(vx*u+down.x*pull*u*u),y=r*(vy*u+down.y*pull*u*u);
      const streak=r*(.05+.095*z)*(1-.70*u);
      splinter(c,x,y,(vx+2*down.x*pull*u)*streak,(vy+2*down.y*pull*u)*streak,
        r*(.012+.013*b)*(1-u),i%4===0?'#8075cb':i%3?'#e3a245':'#fff6ce');
    }
    c.restore();
  }

  function eruption(c,r,p,t,seed,down) {
    const key=Math.floor(seed*19),h=r*(2.78+.93*p),span=r*(1.22+.49*p);
    const x=r*(noise(key)-.5)*1.02;
    const leader=ramp(.008,.14,t),hit=.14,tail=clamp((t-hit)/(1-hit));
    if (leader && t < hit) {
      channel(c,x,-h,0,0,span*.85,key,cool,.72,leader);
      glow(c,0,0,r*(.18+.48*leader),r*.14,'#ede4ff','rgba(133,111,211,.41)','rgba(119,96,185,0)');
    }
    if (t < hit) return;
    spread(c,r,p,t,key);
    contact(c,r*(.93+.30*p),tail,seed,down);
    const first=1-ramp(.235,.37,t);
    const echo=ramp(.32,.35,t)*(1-ramp(.39,.53,t));
    if (first>.01 || echo>.01) {
      const light=Math.max(first,echo*.85);
      c.save(); c.globalAlpha*=light;
      glow(c,x*.51,-h*.49,span*.85,h*.57,'rgba(157,126,145,.55)','rgba(203,163,136,.33)','rgba(185,150,149,0)');
      glow(c,0,-r*.12,r*.93,r*.45,'#fff4bf','rgba(245,190,113,.55)','rgba(211,153,125,0)');
      c.restore();
      channel(c,x,-h,0,0,span,key,warm,first);
      channel(c,x+r*.27,-h*.89,0,0,span*.79,key+5,warm,echo);
      const flash=(1-ramp(.17,.35,t))+.45*echo;
      c.save(); c.globalAlpha*=clamp(flash);
      for (let i=0;i<9;i++) {
        const angle=i*tau/9+noise(seed+i)*.45;
        const len=r*(.44+noise(key+i)*.96);
        splinter(c,0,0,Math.cos(angle)*len,Math.sin(angle)*len*.54,r*.043,'#fff6d0');
      }
      c.restore();
    }
  }

  function interior(c,width,depth,time,seed) {
    const cycle=time*.96+noise(seed),u=cycle%1;
    glow(c,-width*.07,0,width*.49,depth*.98,'#9672b6','rgba(82,62,125,.86)','rgba(59,48,89,0)');
    if(u<.64)channel(c,-width*.40,depth*.19,width*.39,-depth*.22,depth*1.12,
      Math.floor(cycle)+seed,cool,1-ramp(.28,.64,u),ramp(0,.15,u));
  }

  function vent(c,unit,heat,age,seed,entry) {
    const cycle=age*.91+noise(seed)*.16,u=cycle%1;
    const light=1-ramp(.19,.64,u);
    if(light<=0)return;
    const key=Math.floor(cycle)+Math.floor(seed*7);
    const side=noise(key)>.5?1:-1;
    const h=unit*(entry?.57:1.23)*(.47+.59*heat);
    c.save(); c.globalAlpha*=light;
    const x=side*h*.48;
    if(entry)channel(c,x,-h,0,0,h*.95,key,cool,.8,ramp(0,.18,u));
    else channel(c,0,0,x,-h,h*.85,key,warm,.90,ramp(0,.14,u));
    glow(c,0,0,unit*.59,unit*.15,'#fff2be','rgba(202,150,115,.42)','rgba(163,130,199,0)');
    c.restore();
  }

  function projectile(c,o,size) {
    const trail=o.trail,frame=Math.floor(o.age*12),key=frame+o.hops*7;
    c.save();
    if (trail.length>1) {
      // Follow the sampled ballistic arc. A blue streamer peels away from
      // the gold filament and rejoins it at the moving head.
      const first=trail[0],mid=trail[Math.floor(trail.length*.53)];
      const angle=Math.atan2(o.vy,o.vx),sx=-Math.sin(angle)*size*.48,sy=Math.cos(angle)*size*.48;
      channel(c,first.x,first.y,mid.x+sx,mid.y+sy,size*1.25,key,cool,.70);
      channel(c,mid.x+sx,mid.y+sy,o.x,o.y,size*1.67,key+3,cool,.96);
      channel(c,first.x,first.y,mid.x,mid.y,size*.85,key+5,warm,.8);
      channel(c,mid.x,mid.y,o.x,o.y,size*1.56,key+9,warm);
    }
    c.translate(o.x,o.y);c.rotate(Math.atan2(o.vy,o.vx));c.scale(size,size);
    glow(c,0,0,2.0,1.35,'#fff6bf','rgba(166,133,236,.7)','rgba(119,95,192,0)');
    for(let i=0;i<3;i++) {
      const angle=i*tau/3+o.age*5.6;
      c.save(); c.rotate(angle);
      c.beginPath(); c.moveTo(-.76,-.71); c.bezierCurveTo(-1.69,-.08,-.94,.85,-.33,.96);
      c.quadraticCurveTo(-1.50,.13,-.76,-.71);
      c.fillStyle=i?'#8477b8':'#f4cc78';c.fill();c.restore();
    }
    splinter(c,-.85,.20,2.26,-.48,.18,'#fff4bc');
    splinter(c,-.19,.68,.58,-1.58,.13,'#ffffff');c.restore();
  }

  function mantle(c,pose,mouth) {
    const {phase,heat,blow}=pose;
    for(const side of [-1,1]) {
      const cycle=phase*1.18+(side+1)*.24,u=cycle%1;
      const energy=ramp(0,.10,u)*(1-ramp(.29,.64,u));
      if (energy<=0)continue;
      const x=side*(.78+.035*Math.sin(phase*2+side)),y=.35+.055*Math.sin(phase*2.8+side);
      const key=Math.floor(cycle)*3+(side+1);
      c.save();c.globalAlpha*=energy;
      glow(c,x,y,.30,.22,'#f1dcff','rgba(144,115,214,.46)','rgba(127,102,199,0)');
      channel(c,x,y,side*.22,.66,.41,key,cool,.98,ramp(0,.15,u));
      if (heat>.50)channel(c,x,y,side*.98,-.03,.31,key+2,warm,(heat-.5)*1.72);
      c.restore();
    }
    if(blow>.01 && mouth) {
      const {x,y}=mouth;
      glow(c,x,y,.57*blow,.42*blow,'#fff5c5','rgba(169,132,230,.76)','rgba(139,111,229,0)');
      channel(c,x-.46*blow,y-.13*blow,x,y,.30*blow,Math.floor(phase*9),cool);
      splinter(c,x-.13*blow,y+.25*blow,.28*blow,-.55*blow,.042*blow,'#fffbe9');
    }
  }

  function impact(c,r,p,t,seed) {
    const fade=1-ramp(.22,.90,t);
    if(fade<=0)return;
    c.save(); c.globalAlpha*=fade;
    const spread=r*(.37+.28*p);
    glow(c,0,0,spread*(.55+t),spread*.43,'#fff6c9','rgba(209,165,121,.4)','rgba(144,118,185,0)');
    for (let i=0;i<3;i++) {
      const a=(i+.17+noise(seed+i)*.47)*Math.PI/3;
      const len=spread*(.5+.79*noise(seed+i+8));
      channel(c,0,0,Math.cos(a)*len,-Math.sin(a)*len,spread*.41,seed+i,
        i===0?cool:warm,.95,ramp(0,.18,t));
    }
    c.restore();
  }

  globalThis.InkLightning={eruption,interior,vent,projectile,mantle,impact};
})();

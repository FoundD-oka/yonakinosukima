// Paint the freeze in the tangent/normal frame of the exact point struck.
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const clamp = x => Math.min(1, Math.max(0,x));
  const smooth = (a,b,t) => { const k=clamp((t-a)/(b-a));return k*k*(3-2*k); };
  function noise(i) { const v=Math.sin(i*27.37+.86)*13871.3;return v-Math.floor(v); }
  let atlas, bright;
  function prepare() {
    atlas=document.getElementById('ice-art');
    if(atlas && !atlas.src)atlas.src=atlas.dataset.src;
  }
  // Tint only the occupied texels. One small shared texture supplies the
  // moving highlights and the white frost that precedes a fracture.
  function frostedAtlas() {
    if(!bright){
      bright=document.createElement('canvas');bright.width=atlas.naturalWidth;bright.height=atlas.naturalHeight;
      const b=bright.getContext('2d');b.drawImage(atlas,0,0);b.globalCompositeOperation='source-atop';
      b.fillStyle='#eeffff';b.fillRect(0,0,bright.width,bright.height);
    }
    return bright;
  }
  function image(c,id,x,y,w,h,flash=0) {
    if(w<=0||h<=0)return;
    if(atlas?.complete && atlas.naturalWidth){
      const cell=atlas.naturalWidth/2, sx=(id%2)*cell+2, sy=Math.floor(id/2)*cell+2;
      c.drawImage(atlas,sx,sy,cell-4,cell-4,x,y,w,h);
      if(flash>.01){
        c.save();c.globalAlpha*=flash;c.drawImage(frostedAtlas(),sx,sy,cell-4,cell-4,x,y,w,h);c.restore();
      }
    }else{
      c.save();c.translate(x+w/2,y+h/2);c.scale(w,h);
      if(id===3){
        const g=c.createRadialGradient(0,0,0,0,0,.47);
        g.addColorStop(0,'#dafaFA');g.addColorStop(.55,'rgba(103,168,212,.5)');g.addColorStop(1,'rgba(103,168,212,0)');
        c.fillStyle=g;c.fillRect(-.5,-.5,1,1);
      }else{
        c.beginPath();c.moveTo(.06,-.47);c.lineTo(.24,-.16);c.lineTo(.17,.29);c.lineTo(-.09,.46);
        c.lineTo(-.24,.12);c.lineTo(-.16,-.23);c.closePath();
        const g=c.createLinearGradient(-.19,0,.21,.08);
        g.addColorStop(0,'#717fbe');g.addColorStop(.48,'#a0dfed');g.addColorStop(.52,'#668dd1');g.addColorStop(1,'#d8ffff');
        c.fillStyle=g;c.fill();
      }
      c.restore();
    }
  }
  function prism(c,id,x,y,w,h,angle,flash=0) {
    c.save();c.translate(x,y);c.rotate(angle);image(c,id,-w/2,-h/2,w,h,flash);c.restore();
  }
  function gleam(c,x,y,rx,ry,opacity) {
    if(opacity<=.001)return;
    c.save();c.globalAlpha*=opacity;c.translate(x,y);c.scale(rx,ry);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'#f3ffff');g.addColorStop(.19,'#dcffff');g.addColorStop(.51,'rgba(126,221,243,.62)');g.addColorStop(1,'rgba(111,174,232,0)');
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
  }

  function iceFront(c,r,reach,t,seed) {
    const run=smooth(.09,.32,t),fade=1-smooth(.26,.46,t);
    if(run<=0||fade<=0)return;
    c.save();c.scale(reach*run,r*(.14+.91*run));c.globalAlpha*=fade;
    // Broken sheets of powder fly out on a low plane. Secondary ridges
    // inside the front give the flash depth even on light paper.
    for(let i=0;i<29;i++){
      const a=i*tau/29+noise(seed+i)*.055,len=.10+.15*noise(seed+i+30);
      const rad=.92+.10*noise(seed+i+14),thick=(.065+.12*noise(seed+i+9))*(1-.41*run);
      c.beginPath();
      for(let j=0;j<=6;j++){
        const angle=a+len*j/6,k=rad+.018*noise(seed+i*7+j);
        if(j)c.lineTo(Math.cos(angle)*k,Math.sin(angle)*k);else c.moveTo(Math.cos(angle)*k,Math.sin(angle)*k);
      }
      for(let j=5;j>=0;j--){
        const angle=a+len*j/6,k=rad-thick*noise(seed+11*i+j);
        c.lineTo(Math.cos(angle)*k,Math.sin(angle)*k);
      }
      c.closePath();c.fillStyle=i%4===0?'#628cba':i%3?'#b1e6ec':'#fcffff';c.fill();
    }
    c.restore();
  }

  // Offset along the slit, height, outward tilt and thickness. The tall
  // asymmetric crown sits behind the tilted foreground plates.
  const bed=[
    [-.53,.46,-1.14,.82], [.51,.52,1.04,.86],[-.29,.60,-.72,.89],
    [.26,.69,.54,.87],[-.12,.71,-.41,.74],[.04,1,-.08,.90],
    [.23,.54,.73,.94],[-.28,.52,-.94,.91],[-.04,.40,-.54,.84],[.08,.39,.49,.87]
  ];
  function splitY(row,column,salt) {
    if(row===0)return 0;
    if(row===4)return 1;
    return row*.25+(noise(salt+row*9+column)-.5)*.20;
  }
  function spire(c,id,x,y,w,h,angle,t,breakAt,salt,r,down) {
    const flash=.68*smooth(breakAt-.091,breakAt,t)*(1-smooth(breakAt,breakAt+.20,t));
    if(t<=breakAt){
      c.save();c.translate(x,y);c.rotate(angle);image(c,id,-w/2,-h,w,h,flash);c.restore();return;
    }
    // Each strip retains its original texels. Adjacent ragged boundaries
    // match while attached; the tip breaks off first and rotates about itself.
    for(let row=0;row<4;row++){
      const u=clamp((t-breakAt-row*.033)/.235);
      if(u>=1)continue;
      const pivot=(-1+(row+.5)/4)*h;
      const dir=noise(salt+row*5)-.50,lift=(1.32+.96*noise(salt+row+3))*(1-row*.12);
      c.save();c.globalAlpha*=1-smooth(.34,1,u);
      c.translate(x+r*(2.18*dir*u+down.x*1.65*u*u),y+r*(-lift*u+down.y*1.65*u*u));
      c.rotate(angle);c.translate(0,pivot);c.rotate(u*dir*2.55);
      const erosion=smooth(.15,.96,u);
      c.scale(1-.43*erosion,1-.30*erosion);c.translate(0,-pivot);
      c.beginPath();
      for(let j=0;j<5;j++){
        const px=(j/4-.5)*w,py=(splitY(row,j,salt)-1)*h;
        if(j)c.lineTo(px,py);else c.moveTo(px,py);
      }
      for(let j=4;j>=0;j--)c.lineTo((j/4-.5)*w,(splitY(row+1,j,salt)-1)*h);
      c.closePath();c.clip();image(c,id,-w/2,-h,w,h,flash*(1-u));c.restore();
    }
  }

  function spiral(c,r,t,seed) {
    if(t<=.55||t>=.98)return;
    const u=(t-.55)/.43;
    c.save();c.scale(r,r);c.globalAlpha*=Math.sin(Math.PI*u)*.80;
    for(let i=0;i<3;i++){
      const start=seed+i*2.4+u*5.6, end=2.40+i*.48;
      c.beginPath();
      for(let j=0;j<=21;j++){
        const v=j/21,a=start+end*v,rad=(.27+u*.83+.60*v)*(1+.13*i);
        const x=Math.cos(a)*rad, y=-.28-1.85*u-.80*v+Math.sin(a)*rad*.25;
        if(j)c.lineTo(x,y);else c.moveTo(x,y);
      }
      for(let j=20;j>=0;j--){
        const v=j/21,a=start+end*v,rad=(.27+u*.83+.60*v)*(1+.13*i);
        c.lineTo(Math.cos(a)*rad,-.28-1.85*u-.80*v+Math.sin(a)*rad*.25+.065*Math.sin(Math.PI*v));
      }
      c.closePath();c.fillStyle=i===1?'#91cce9':'#9a9fd9';c.fill();
    }
    c.restore();
  }

  function chips(c,r,reach,t,seed,down) {
    for(let i=0;i<21;i++){
      const a=noise(seed+i*9),b=noise(seed+i*11+6),late=i>=10;
      const u=clamp((t-(late?.55:.13)-a*.067)/(late?.32:.37));
      if(u<=0||u>=1)continue;
      const origin=late?(a-.5)*reach*.67:0;
      const x=origin+(a-.5)*(late?2.3*r:2.07*reach)*u+down.x*r*1.9*u*u;
      const y=-r*((late?.72+b*1.8:0)+(1.3+b*2.1)*u)+down.y*r*1.9*u*u;
      const d=r*(late?.11+.22*b:.045+.11*b);
      c.save();c.globalAlpha*=1-smooth(.53,1,u);
      if(!late){
        const dx=(a-.5)*reach*.16,dy=-(1.3+b*2.1)*r*.078;
        c.beginPath();c.moveTo(x-dx,y-dy);c.lineTo(x-r*.018,y+r*.012);
        c.lineTo(x+dx*.34,y+dy*.34);c.closePath();c.fillStyle='#72a9d1';c.fill();
      }
      prism(c,i%3,x,y,d*1.13,d,a*4+(b-.5)*u*6,.40*(1-u));c.restore();
    }
  }

  function eruption(c,r,p,t,seed,down) {
    const reach=r*(4.70+1.38*p),rise=smooth(.12,.34,t),fade=1-smooth(.67,1,t);
    if(t<=0||fade<=0)return;
    const ground=reach*(.057+.15*smooth(0,.13,t)+.79*rise)*(1-.20*smooth(.68,1,t));
    c.save();c.globalAlpha*=fade*smooth(0,.065,t);
    image(c,3,-ground*1.14,-ground*.255,ground*2.28,ground*.51);
    c.restore();
    iceFront(c,r,reach,t,seed);
    const height=r*(3.07+1.19*p);
    if(rise>.01){
      c.save();c.globalAlpha*=rise*(1-smooth(.61,.83,t));
      c.translate(0,r*.06);c.scale(reach*.70,r*.22);
      const shade=c.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'rgba(47,92,153,.68)');shade.addColorStop(.58,'rgba(57,117,170,.36)');
      shade.addColorStop(1,'rgba(91,158,195,0)');c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    }
    for(let i=0;i<bed.length;i++){
      const [offset,size,lean,thickness]=bed[i],a=noise(seed+i*3),b=noise(seed+i*7+1);
      const start=.156+.13*Math.abs(offset)+.026*a;
      const g=1-(1-clamp((t-start)/(.17+.048*b)))**3;
      if(g<=0)continue;
      const h=height*size*(i===5?1:.87+.20*a)*g;
      const x=reach*offset*(.83+.16*b),y=r*(.02+.17*Math.sin(i*1.81));
      const angle=lean+(b-.5)*(i===5?.15:.29);
      spire(c,i===5?0:i%3,x,y,h*thickness,h,angle,t,.54+(1-size)*.13+.033*a,seed+9*i,r,down);
    }
    const center=(.26+.66*rise)*(1-smooth(.59,.91,t));
    gleam(c,0,-r*.12,r*(.22+1.52*rise),r*(.12+.49*rise),center);
    spiral(c,r,t,seed);
    chips(c,r,reach,t,seed,down);
  }
  globalThis.InkIce={prepare,prism,eruption};
})();

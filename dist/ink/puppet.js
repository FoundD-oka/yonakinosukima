/* An articulated ink drawing. Its silhouette and expression are constructed in local
   body coordinates so physics can rotate, stretch or cut across the whole puppet. */
(() => {
  'use strict';
  const ink='#32182f', shade='#4d3b53', violet='#64536a';
  const lim=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=v=>{v=lim(v);return v*v*(3-2*v)};
  const field=(p,key,lo=0,hi=1)=>lim(Number.isFinite(p[key])?p[key]:0,lo,hi);
  const tau=Math.PI*2;

  function rig(p){
    const turn=field(p,'turn',-1,1),side=turn<0?-1:1;
    const back=field(p,'back'),swing=field(p,'reach'),squat=field(p,'crouch');
    const phase=Number.isFinite(p.phase)?p.phase:0,blow=field(p,'blow');
    const effort=field(p,'effort'),tilt=field(p,'tilt',-1,1)*side;
    const yaw=Math.abs(turn),inFlight=swing*(1-squat*.76);
    const tiltBody=tilt*.049+swing*.043;
    const fy=1-squat*.15-effort*.027+Math.sin(phase*3.4)*.009;
    const fx=1+squat*.10+blow*.060;
    return {side,yaw,back,phase,swing,inFlight,squat,effort,blow,fy,fx,tiltBody,
      grin:field(p,'grin'),eyeshut:field(p,'blink'),lx:side*field(p,'lookX',-1,1),
      ly:field(p,'lookY',-1,1),heat:field(p,'heat'),charge:field(p,'charge')};
  }
  // Drop the chest toward its contacts during a compression. Gaze and turning only
  // alter the face; roll and ballistic motion are supplied by the game world.
  function world(r,x,y){
    return {x:r.side*(x*r.fx+y*r.tiltBody),y:y*r.fy+r.squat*.125};
  }
  function expression(r){
    const a=r.yaw,turnAway=smooth(r.back),b=r.blow;
    const glide=r.inFlight;
    return {
      tx:.36*a+turnAway*.64+.025*r.lx, ty:-.005+r.ly*.033-glide*.030,
      width:1-.23*a, liftFar:a*.052,
      open:smooth(b), grin:.61+.38*r.grin-.24*r.effort,
      jaw:.053*r.squat+.036*glide
    };
  }
  function lip(r,f){
    const forward=.23*r.yaw+.02*r.lx;
    return {x:f.tx+(.04*r.yaw+forward*(.72+f.open*.23))*f.width, y:f.ty+.20+f.jaw*.42-.034*r.yaw};
  }
  function mouth(p={}){const r=rig(p),v=lip(r,expression(r));return world(r,v.x,v.y)}

  function brush(c,fill,width=.022,stroke=ink){
    if(fill){c.fillStyle=fill;c.fill()}
    if(width){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  }
  function line(c,x,y,cx,cy,dx,dy,color,w){
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(cx,cy,dx,dy);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function ellipse(c,x,y,rx,ry,rotation,fill,w=0){
    c.beginPath();c.ellipse(x,y,Math.max(.002,rx),Math.max(.002,ry),rotation,0,tau);brush(c,fill,w);
  }
  // Each contour point has its own front and three-quarter registration. This lets
  // the cheek round out while the crown sweeps toward the tail during a turn.
  function torso(c,r){
    const y=r.yaw*(1-r.back*.73),lean=r.inFlight*.10+r.squat*.035,top=r.charge*.027;
    const x=(a,b)=>mix(a,b,y), lift=(a,b)=>mix(a,b,y);
    c.beginPath();
    c.moveTo(x(-.57,-.43),.46);
    c.quadraticCurveTo(x(-.71,-.67),.25,x(-.683,-.61),lift(-.07,-.12));
    c.quadraticCurveTo(x(-.69,-.72)-lean*.5,lift(-.39,-.27),x(-.705,-.91)-lean,lift(-.77,-.43)-top);
    c.quadraticCurveTo(x(-.49,-.72),lift(-.71,-.53),x(-.34,-.43),lift(-.605,-.55));
    c.lineTo(x(-.278,-.61)-lean*.50,lift(-.772,-.69)-top);
    c.lineTo(x(-.182,-.34),lift(-.645,-.635));
    c.lineTo(x(-.028,-.46)-lean*.63,lift(-.914,-.868)-top);
    c.quadraticCurveTo(x(.055,-.18),lift(-.777,-.855),x(.145,.060),lift(-.636,-.707));
    c.lineTo(x(.212,-.133)-lean*.18,lift(-.72,-.755));
    c.lineTo(x(.267,.191),lift(-.59,-.602));
    c.quadraticCurveTo(x(.455,.439),lift(-.718,-.58),x(.678,.636),lift(-.795,-.456));
    c.quadraticCurveTo(x(.73,.702),lift(-.488,-.333),x(.69,.704),lift(-.116,-.066));
    c.bezierCurveTo(x(.729,.798),.22,x(.619,.646),.53,x(.499,.432),.675);
    c.quadraticCurveTo(x(.371,.324),.748,x(.182,.133),.737);
    c.quadraticCurveTo(x(-.061,-.105),.703,x(-.303,-.291),.755);
    c.quadraticCurveTo(x(-.479,-.451),.784,x(-.57,-.43),.46);
    c.closePath();
  }

  function foot(c,r,s){
    const near=s<0?1:1-r.yaw*.24;
    const walk=r.inFlight*(s<0?.20:-.10);
    const xx=s*(.405-.12*r.yaw)+(s<0?-.04:.014)-r.yaw*.046;
    const yy=.55+.058*r.squat+(s<0?0:-.035*r.yaw);
    c.save();c.translate(xx,yy);c.rotate(s*(-.08+.30*r.squat)+walk*1.85);
    c.scale(.97*near,near);
    c.beginPath();c.moveTo(-.19,-.143);
    c.bezierCurveTo(-.197,.017,-.175,.222,-.097,.319-.12*r.squat);
    c.quadraticCurveTo(-.071,.365-.13*r.squat,-.045,.357-.13*r.squat);
    c.quadraticCurveTo(.027,.30-.12*r.squat,.070,.216-.1*r.squat);
    c.quadraticCurveTo(.161,.156-.08*r.squat,.196,.071);
    c.lineTo(.14,-.127);c.closePath();brush(c,s>0&&r.yaw>.25?'#59455c':'#604c64',.025);c.restore();
  }
  function arm(c,r,s){
    const far=s>0?r.yaw:0;
    const stroke=.022;
    const stretch=r.inFlight;
    const waved=Math.sin(r.phase*3.35+s*.8);
    const x=s*(.517-.082*far)-r.back*r.yaw*.03,y=.104+.054*r.squat;
    c.save();c.translate(x,y);
    c.scale(s*(1-.24*far),1);
    // The elbows lag the gaze, and the far arm foreshortens in profile.
    const raised=.095+.27*r.grin+.065*waved-.09*r.squat;
    const angle=-raised+stretch*(s<0?.70:-.28)+r.blow*(s<0?.56:.10);
    c.rotate(angle);
    const ext=.38+stretch*.105-far*.074,claw=(1-far*.4)*(.028+stretch*.043);
    c.beginPath();c.moveTo(-.095,-.102);
    c.quadraticCurveTo(.021,-.219,.164,-.209);
    c.quadraticCurveTo(.279,-.215,ext-.026,-.132);
    c.quadraticCurveTo(ext-.004,-.124,ext+.052,-.127-claw);
    c.quadraticCurveTo(ext+.054,-.107,ext+.019,-.061);
    c.lineTo(ext+.067,-.052);
    c.quadraticCurveTo(ext+.037,-.008,ext-.003,.011);
    c.lineTo(ext+.027,.028);
    c.quadraticCurveTo(.247,.171,.028,.186);
    c.quadraticCurveTo(-.076,.174,-.095,.105);
    c.closePath();brush(c,s>0&&r.yaw>.35?'#514054':'#614c65',stroke);
    line(c,.13,-.162,.223,-.169,.270,-.148,'#8a7488',.009);
    c.restore();
  }
  function quills(c,r){
    const s=r.yaw*(1-r.back*.40),stretch=r.inFlight,profile=smooth(s+.12);
    // The silhouette stays readable front-on. Sweeping side quills take its place
    // as the front ear rotates toward profile.
    for(const side of [-1,1]){
      const trail=side<0?profile:profile*.06;
      const flared=.082*r.heat+.11*stretch*trail;
      c.save();c.scale(side,1);
      c.beginPath();c.moveTo(.52,-.40);
      c.quadraticCurveTo(.65,-.412,.774+trail*.16+flared,-.464-trail*.02);
      c.quadraticCurveTo(.706+trail*.12,-.35,.678+trail*.09,-.249);
      c.quadraticCurveTo(.748+trail*.11,-.282,.826+trail*.18+flared,-.284+trail*.11);
      c.quadraticCurveTo(.772+trail*.09,-.219,.687+trail*.09,-.137);
      c.quadraticCurveTo(.716,-.139,.779+trail*.22+flared,-.098+trail*.15);
      c.quadraticCurveTo(.696,.033,.616,.094+trail*.07);
      c.lineTo(.50,.048);c.closePath();brush(c,'#5d4660',.018);c.restore();
    }
  }
  function coat(c,r){
    c.save();torso(c,r);c.clip();
    const wash=c.createLinearGradient(-.55,-.75,.72,.83);
    wash.addColorStop(0,'#756071');wash.addColorStop(.35,'#68556d');wash.addColorStop(.71,'#614f66');wash.addColorStop(1,'#59465b');
    c.fillStyle=wash;c.fillRect(-1.3,-1.3,2.6,2.6);
    const edge=c.createRadialGradient(-.24,-.28,.12,-.08,-.14,1.1);
    edge.addColorStop(0,'rgba(105,90,114,.01)');edge.addColorStop(.64,'rgba(70,43,77,.018)');edge.addColorStop(1,'rgba(47,27,49,.16)');
    c.fillStyle=edge;c.fillRect(-1,-.97,2,2);
    c.lineCap='round';
    // Sparse dry-brush strokes follow anatomy rather than a screen-space texture.
    for(let i=0;i<13;i++){
      const x=-.66+i*.108;
      const a=Math.cos(i*2.7),fade=r.back*.11+.018;
      line(c,x,.78-.053*a,x-.065,.57,x-.075,.411+a*.047,`rgba(211,180,201,${fade})`,.009+(i%3)*.003);
    }
    if(r.back>.02){
      c.globalAlpha*=r.back;const cx=-.08*r.yaw;
      for(let i=-6;i<=6;i++){
        const u=i/7,k=i%2===0?1:.72;
        line(c,cx+u*.45,-.49+u*u*.12,cx+u*.665,.10,cx+u*.47,.56-u*u*.11,
          i%3===0?'rgba(49,29,52,.21)':'rgba(176,151,179,.22)',.009*k);
      }
    }
    c.restore();
    torso(c,r);brush(c,null,.026);
    line(c,-.659-r.yaw*.10,-.641+r.yaw*.18,-.533-r.yaw*.07,-.619+r.yaw*.13,-.429-r.yaw*.028,-.586+r.yaw*.089,'#887082',.013);
  }

  function eye(c,r,f,s){
    const far=s>0?r.yaw:0;
    const x=f.tx+s*(.333+(.008*r.grin))*f.width;
    const y=f.ty-.175+f.jaw*.22+s*(-.006-r.yaw*.067);
    const w=(s<0?.239:.227)*f.width*(1-.54*far)*(1+(s<0?.16:0)*r.yaw);
    const h=(s<0?.248:.244)*(1+.042*r.effort)*(1-.23*far);
    const lid=lim(r.eyeshut+.07*r.blow+.05*r.effort);
    c.save();c.translate(x,y);c.rotate(-s*(.085+.20*r.effort+.065*r.charge)+r.yaw*.14);c.scale(1,1-.968*lid);
    c.beginPath();c.moveTo(-w*.98,-h*.11);
    c.bezierCurveTo(-w*.96,-h*.68,-w*.61,-h*1.01,-w*.02,-h*.99);
    c.bezierCurveTo(w*.50,-h*1.02,w*.95,-h*.60,w,h*.03);
    c.bezierCurveTo(w*1.04,h*.62,w*.64,h*.98,w*.12,h);
    c.bezierCurveTo(-w*.48,h*1.045,-w*1.07,h*.70,-w*.98,-h*.11);
    c.closePath();
    const paint=c.createLinearGradient(-w*.25,-h*.99,w*.4,h);
    paint.addColorStop(0,r.heat>.45?'#f86c70':'#df566c');paint.addColorStop(.45,r.heat>.45?'#f35b6a':'#e35970');paint.addColorStop(1,'#cb465f');
    brush(c,paint,.0175);
    if(lid<.88){
      c.save();c.clip();
      for(let i=0;i<9;i++){
        const u=Math.sin(7.73*i+s*1.3),v=Math.cos(i*2.41+s*.59);
        ellipse(c,w*u*.82,h*v*.78,.004+i%3*.0016,.005,0,'rgba(103,44,72,.15)');
      }
      const px=w*(r.lx*.31+.065*r.yaw),py=h*(r.ly*.33+.062);
      ellipse(c,px,py,.026*(1-.24*far),.028,-.12,'#44243c');
      c.restore();
    }
    c.restore();
  }
  function grin(c,r,f){
    const b=f.open;
    const anchor=lip(r,f);
    const hw=f.width*(.55+.03*f.grin)*(1-b*.84);
    const center=mix(f.tx+.025*r.yaw,anchor.x,b), y=mix(f.ty+.017+f.jaw*.6,anchor.y,b);
    const smile=f.grin-.22*r.blow;
    const top=.112+.08*smile,depth=.362+.17*smile;
    const skew=r.yaw*.05;
    c.save();c.translate(center,y);c.rotate(-.043-r.yaw*.055);
    function lips(){c.beginPath();c.moveTo(-hw,mix(.011+skew,-.004,b));
    c.bezierCurveTo(-hw*.65,mix(top,-.120,b),hw*.52,mix(top+.035,-.124,b),hw,mix(-.022-skew,-.006,b));
    c.bezierCurveTo(hw*1.01,mix(depth*.44,.125,b),hw*.56,mix(depth, .149,b),hw*.09,mix(depth,.147,b));
    c.bezierCurveTo(-hw*.54,mix(depth+.012,.144,b),-hw*1.01,mix(depth*.47,.120,b),-hw,mix(.011+skew,-.004,b));
    c.closePath();}
    lips();brush(c,b>.57?'#49273e':'#f8f2e9',.022);
    c.save();c.clip();
    const whiten=1-smooth((b-.11)/.52);
    if(whiten>0){
      const bottom=c.createLinearGradient(0,0,.09,depth);
      bottom.addColorStop(0,'#fff9f0');bottom.addColorStop(.68,'#fffaf1');bottom.addColorStop(1,'#e9dcdf');
      c.fillStyle=bottom;c.globalAlpha*=whiten;c.fillRect(-1,-.1,2,1);
      for(let i=-2;i<=2;i++){
        const u=(i+.08)*.355;
        const toothX=hw*u;
        const lean=.068*(1-Math.abs(u))+.08*r.yaw+.035*u;
        line(c,toothX+.036,-.09,toothX-lean*.24,.28,toothX-lean,.61,'#644d58',.009);
      }
    }
    c.restore();
    if(b>.36){
      c.save();c.globalAlpha*=smooth((b-.36)/.43);lips();c.clip();
      ellipse(c,.012,.144,.092,.053,-.14,'#e17383');
      c.restore();
    }
    c.restore();
  }
  function draw(c,p={}){
    const r=rig(p),f=expression(r);
    c.save();c.lineJoin='round';c.lineCap='round';
    c.translate(0,r.squat*.125);c.transform(r.side*r.fx,0,r.side*r.tiltBody,r.fy,0,0);
    quills(c,r);arm(c,r,1);arm(c,r,-1);foot(c,r,1);foot(c,r,-1);
    coat(c,r);
    if(r.back<.91){
      c.save();torso(c,r);c.clip();c.globalAlpha*=1-smooth((r.back-.36)/.55);
      eye(c,r,f,1);eye(c,r,f,-1);
      const nX=f.tx+.024+r.yaw*.022,nY=f.ty+.013+f.jaw*.39;
      line(c,nX-.023,nY+.032,nX-.006,nY+.014,nX-.001,nY-.002,'#4e354b',.008);
      line(c,nX+.006,nY+.006,nX+.014,nY+.023,nX+.028,nY+.032,'#4e354b',.007);
      grin(c,r,f);c.restore();
    }
    c.restore();
  }
  globalThis.InkPuppet=Object.freeze({draw,mouth});
})();

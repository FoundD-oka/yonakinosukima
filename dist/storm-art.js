// Three different transports: a branching discharge, an airborne granular
// flow, and a refracting water sheet. The playfield provides all coordinates.
function createStormArt(brush){
  const {hash,glow}=brush, tau=Math.PI*2;
  function load(src){const image=new Image();image.src=src;return image;}
  const cloud=load('media/storm-vapor.webp');
  const breaker=load('media/storm-breaker.webp');
  const liquid=load('media/storm-waterjet.webp');
  const spindrift=load('media/storm-spindrift.webp');
  const snowfield=load('media/storm-snowfield.webp');
  const unit=x=>Math.max(0,Math.min(1,x));
  const fract=x=>x-Math.floor(x);
  const specks=Array.from({length:116},(_,i)=>[hash(i*7.31+21),hash(i*4.17+7),hash(i*12.41+18),hash(i*19.37+12)]);
  function tile(ctx,image,cols,frame,w,h,x,y,dw,dh){
    if(!image.complete||!image.naturalWidth||dw<=0||dh<=0)return;
    ctx.drawImage(image,(frame%cols)*w,Math.floor(frame/cols)*h,w,h,x,y,dw,dh);
  }
  function vapor(ctx,variant,x,y,w,h,alpha){
    const opacity=ctx.globalAlpha;ctx.globalAlpha*=unit(alpha);
    tile(ctx,cloud,4,variant,112,112,x-w*.5,y-h*.5,w,h);
    ctx.globalAlpha=opacity;
  }
  function phaseTime(v){return v.reduced?.413:v.t;}
  function sheetFrame(t,offset){return Math.floor(fract(t*.74+offset)*32);}
  function backdrop(ctx,w,h,stops){
    const grad=ctx.createLinearGradient(0,0,0,Math.max(1,h));
    for(const [at,color] of stops)grad.addColorStop(at,color);
    ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  }
  // A seeded, nested displacement shares a stable spine and attachment points
  // between the conducting branch and every fainter side leader.
  function makeChannels(seed){
    function span(x1,y1,x2,y2,bend,steps,k){
      const nodes=[{x:x1,y:y1}];
      function split(a,b,amp,n,id){
        if(!n){nodes.push(b);return;}
        const mid={x:(a.x+b.x)*.5+(hash(k+id*23.6)-.5)*Math.abs(b.x-a.x)*.24,
          y:(a.y+b.y)*.5+(hash(k+id*17.7)-.5)*amp};
        split(a,mid,amp*.53,n-1,id*2);split(mid,b,amp*.53,n-1,id*2+1);
      }
      split(nodes[0],{x:x2,y:y2},bend,steps,1);
      return nodes;
    }
    const trunk=span(0,0,1,0,.99,5,seed);
    const branches=[];
    for(let i=0;i<9;i++){
      const index=3+Math.floor(hash(seed+i*42.31)*23),a=trunk[index];
      const sign=i%2===0?-1:1,reach=.075+.18*hash(seed+i+49);
      const b=span(a.x,a.y,Math.min(1,a.x+reach),a.y+sign*(.10+.36*hash(seed+i+77)),.25,3,seed+i*12.9);
      branches.push(b);
      if(i%2===0){const k=b[3];branches.push(span(k.x,k.y,k.x+reach*.35,k.y-sign*.09,.15,2,seed+i*74.1));}
    }
    return {trunk,branches};
  }
  const channels=Array.from({length:12},(_,i)=>makeChannels(12.4+i*36.151));
  function lightning(ctx,a,b,breadth,width,channel,level){
    const {trunk,branches}=channels[(channel%12+12)%12],dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.hypot(dx,dy);if(len<.01)return;
    const nx=-dy/len,ny=dx/len;
    function line(nodes){nodes.forEach(({x,y},i)=>{
      const px=a.x+x*dx+nx*y*breadth,py=a.y+x*dy+ny*y*breadth;
      if(!i)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    });}
    ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha*=level;
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();for(const nodes of branches)line(nodes);
    ctx.strokeStyle='#8695e6';ctx.lineWidth=Math.max(.52,width*.59);ctx.stroke();
    ctx.beginPath();line(trunk);
    ctx.strokeStyle='rgba(120,136,255,.21)';ctx.lineWidth=width*4.3;ctx.stroke();
    ctx.shadowColor='#a0adff';ctx.shadowBlur=Math.min(6,width*2.2);
    ctx.strokeStyle='#acb9ff';ctx.lineWidth=width*1.7;ctx.stroke();
    ctx.shadowBlur=0;ctx.strokeStyle='#f3f9ff';ctx.lineWidth=Math.max(.49,width*.66);ctx.stroke();
    ctx.restore();
  }
  function thunder(ctx,v){
    const {phase,w,h,seed}=v,t=phaseTime(v),cycle=t*.72+seed*.13;
    const beat=fract(cycle),idx=Math.floor(cycle)+Math.floor(seed*10);
    const pulse=v.reduced?.72:.18+.82*Math.exp(-((beat-.28)**2)/.012);
    if(phase==='inside'){
      backdrop(ctx,w,h,[[0,'#0b1528'],[.57,'#3c4567'],[1,'#1c3346']]);
      const x=w*(.53+.07*Math.sin(seed+t*.42));
      glow(ctx,x,h*.36,Math.max(9,w*.40),h*.61,'#bec9ff',pulse*.68);
      for(let i=0;i<9;i++){const p=specks[i];
        vapor(ctx,i%2,(fract(p[0]+t*.017)*1.55-.24)*w,(.15+.54*p[1])*h,
          Math.max(28,w*.78),h*(.75+.35*p[2]),.89);
      }
      lightning(ctx,{x:x-w*.19,y:.16*h},{x:x+w*.06,y:h*.94},Math.min(w*.68,Math.max(29,h*1.5)),Math.max(.85,Math.min(2.6,h*.028)),idx,.47+.49*pulse);
      const intensity=ctx.globalAlpha;ctx.globalAlpha*=.31;ctx.strokeStyle='#b1becf';ctx.lineWidth=.65;ctx.beginPath();
      for(let i=0;i<30;i++){const p=specks[i],x=fract(p[0]+t*.18)*w,y=fract(p[1]+t*(.55+p[2]*.22))*h;ctx.moveTo(x,y);ctx.lineTo(x-1.7,y+3+p[3]*4);}
      ctx.stroke();ctx.globalAlpha=intensity;
    }else if(phase==='cast'){
      for(let i=0;i<8;i++){const p=specks[i+17],f=fract(t*.27+p[0]);
        vapor(ctx,i%2,f*w,(.5+.24*Math.sin(f*4+i*.83))*h,Math.min(w*.34,h*(1.05+p[2])),h*(.27+.40*f),.13+.21*f);
      }
      glow(ctx,w*.99,h*.50,h*.23,h*.23,'#a8baff',.45+pulse*.32);
      lightning(ctx,{x:0,y:h*.50},{x:w,y:h*.50},h*.81,Math.max(.93,Math.min(w*.008,h*.028)),idx,.74+.26*pulse);
    }else if(phase==='coat'){
      for(let i=0;i<4;i++)vapor(ctx,i%2,w*(.25+i*.16),h*(.33+.036*Math.sin(t+i)),w*.50,h*.35,.64);
      lightning(ctx,{x:w*.13,y:h*.72},{x:w*.55,y:h*.23},w*.38,w*.012,idx,.56+.36*pulse);
      lightning(ctx,{x:w*.62,y:h*.22},{x:w*.90,y:h*.69},w*.29,w*.010,idx+4,.49+.35*pulse);
    }else{
      vapor(ctx,1,w*.5,h*.70,w*.75,h*.46,.70);
      for(let i=0;i<3;i++){
        const dest=specks[i+7];lightning(ctx,{x:w*(.45+i*.047),y:h*.85},{x:(.14+.36*i)*w,y:h*(.09+.20*dest[2])},w*.31,
          Math.max(.75,w*.013),idx+i*2,.52+.48*pulse);
      }
    }
  }
  function snowfall(ctx,v){
    const {phase,w,h}=v,t=phaseTime(v),inside=phase==='inside',cast=phase==='cast';
    const n=v.reduced?38:inside?85:cast?96:65;
    if(inside){
      backdrop(ctx,w,h,[[0,'#3e586e'],[.64,'#8da9b5'],[1,'#d1dee0']]);
      if(snowfield.complete&&snowfield.naturalWidth){
        const scale=Math.max(w/snowfield.naturalWidth,h/snowfield.naturalHeight)*1.05;
        const width=snowfield.naturalWidth*scale,height=snowfield.naturalHeight*scale;
        ctx.drawImage(snowfield,(w-width)*(.49+.09*Math.sin(t*.21)),(h-height)*.51,width,height);
      }
    }
    const frame=sheetFrame(t*1.19,v.seed*.112);
    if(cast)tile(ctx,spindrift,8,frame,304,112,0,h*.07,w,h*.91);
    else if(phase==='vent'){
      ctx.save();ctx.translate(w*.5,h*.87);ctx.rotate(-Math.PI*.56);
      tile(ctx,spindrift,8,frame,304,112,0,-w*.5,h*.83,w);ctx.restore();
    }else if(phase==='coat'){
      ctx.save();ctx.translate(w*.19,h*.61);ctx.rotate(-Math.PI*.33);
      tile(ctx,spindrift,8,frame,304,112,0,-h*.19,w*.65,h*.44);ctx.restore();
      ctx.save();ctx.translate(w*.82,h*.68);ctx.rotate(-Math.PI*.64);
      tile(ctx,spindrift,8,(frame+14)%32,304,112,0,-h*.16,w*.61,h*.37);ctx.restore();
    }
    ctx.save();const opacity=ctx.globalAlpha;
    // Powder close to the ground is lifted in rolling eddies. The grains in the
    // three depth ranges have different speeds, exposure lengths and focus.
    for(let i=0;i<(inside?13:9);i++){
      const p=specks[17+i],f=fract(t*(.14+p[1]*.11)+p[0]);
      let x=f*w,y=(.47+.19*Math.sin(f*6+p[2]*6+t*.48))*h;
      let pw=Math.min(w*.35,h*(1.32+f)),ph=h*(.31+.38*f),alpha=.21*Math.sin(f*Math.PI);
      if(inside){x=(f*1.44-.22)*w;y=h*(.51+.32*p[3]);pw=Math.max(w*.51,h*.95);ph=h*(.72+p[0]*.41);alpha=.29;}
      if(phase==='coat'){x=(.50+Math.cos(f*tau)*.30)*w;y=(.15+.7*f)*h;pw=w*.37;ph=h*.31;alpha=.27*Math.sin(f*Math.PI);}
      if(phase==='vent'){x=w*(.51+(p[2]-.5)*1.14*f);y=h*(.85-f*.76);pw=w*(.12+.40*f);ph=h*(.22+.27*f);alpha=.27*Math.sin(f*Math.PI);}
      vapor(ctx,2+i%2,x,y,pw,ph,alpha);
    }
    const scale=Math.max(.54,Math.min(1.4,Math.max(w,h)/160));
    for(let i=0;i<n;i++){
      const [a,b,c,d]=specks[i],f=fract(a+t*(.35+.65*c)),edge=Math.sin(Math.PI*f);
      let x=w*f,y=h*(.5+(b-.5)*(.09+.72*f)+.105*Math.sin(f*6.4+d*6.2+t*.42)*f),
        vx=1,vy=.09+.145*Math.cos(6.4*f+6.2*d);
      if(inside){y=h*fract(b+t*.11+.06*Math.sin(a*8+t));vy=.18; }
      if(phase==='coat'){
        const ang=f*tau,pitch=.24+.13*Math.sin(t*.6);
        x=w*(.50+(.35+.10*b)*Math.cos(ang));y=h*(.51+.16*Math.sin(ang)+pitch*Math.cos(ang)-.19*d);
        vx=-Math.sin(ang);vy=.34*Math.cos(ang)-pitch*Math.sin(ang);
      }else if(phase==='vent'){x=w*(.5+(b-.5)*f*1.07+.047*Math.sin(d*8+f*5));y=h*(.85-.81*f);vx=(b-.5);vy=-.8;}
      const size=(.27+c*c*.64)*scale,stretch=(.69+c*c*3.15)*scale;
      ctx.globalAlpha=opacity*(.30+.55*c)*(inside?.86:Math.min(1,edge*5));
      ctx.strokeStyle=c>.70?'#f6fdff':c>.4?'#ccdfec':'#b7d1de';ctx.lineWidth=size;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-vx*stretch,y-vy*stretch);ctx.stroke();
      if(c>.96){ctx.beginPath();ctx.fillStyle='#f5fcff';ctx.ellipse(x,y,size*1.27,size*.79,a*3,0,tau);ctx.fill();}
    }
    ctx.restore();
  }
  function droplets(ctx,v,cx,cy,span,drop,clock,count){
    const opacity=ctx.globalAlpha,scale=Math.max(.65,Math.min(1.6,Math.min(v.w,v.h)/78));
    for(let i=0;i<count;i++){
      const [a,b,c,d]=specks[i+27],f=fract(clock*(.61+.61*b)+a),strength=Math.sin(f*Math.PI);
      const x=cx+span*((c-.45)*.85*f+.13*f*f),y=cy-drop*((.4+.6*d)*Math.sin(f*Math.PI)-.21*f*f);
      const r=(.45+.94*c)*scale;
      ctx.globalAlpha=opacity*.86*strength;ctx.fillStyle='rgba(174,220,218,.72)';
      ctx.beginPath();ctx.ellipse(x,y,r*(.65+.36*b),r*(.93+.37*strength),.45*(c-.5),0,tau);ctx.fill();
      ctx.fillStyle='#f6fffc';ctx.fillRect(x-r*.4,y-r*.72,Math.max(.48,r*.65),Math.max(.42,r*.45));
    }
    ctx.globalAlpha=opacity;
  }
  function surf(ctx,v){
    const {phase,w,h,seed}=v,t=phaseTime(v),frame=sheetFrame(t,seed*.127);
    if(phase==='cast'){
      tile(ctx,liquid,8,frame,320,104,0,0,w,h);
      droplets(ctx,v,w*.86,h*.49,w*.31,h*.34,t+seed,25);
    }else if(phase==='inside'){
      backdrop(ctx,w,h,[[0,'#243f4f'],[.39,'#6e95a2'],[.54,'#729398'],[.67,'#396e71'],[1,'#17494f']]);
      // A distant swell and a near plunging breaker move at different rates.
      const height=Math.min(w*1.3,Math.max(h*1.10,w*.31));
      const far=Math.max(height*.56,h*.22),farW=far*2.05;
      ctx.save();ctx.globalAlpha*=.63;
      for(let i=-1;i<=Math.ceil(w/farW);i++)tile(ctx,breaker,8,sheetFrame(t*.72,.30),296,176,(i+.074*Math.sin(t*.65))*farW,h*.72-far,farW*1.09,far);
      ctx.restore();
      const nearW=Math.max(w*.92,height*1.75),nearH=height;
      // For tall slits the wave occupies the lower foreground; sky remains in depth.
      const base=h*1.03;
      for(let i=-1;i<=Math.ceil(w/nearW);i++)tile(ctx,breaker,8,(frame+((i+1)%3)*3)%32,296,176,(i+.035*Math.sin(t*.8))*nearW,base-nearH,nearW*1.05,nearH);
      droplets(ctx,v,w*.55,base-nearH*.61,Math.min(w,nearW)*.80,nearH*.29,t+seed,18);
    }else if(phase==='coat'){
      tile(ctx,breaker,8,frame,296,176,w*.035,h*.05,w*.94,h*.86);
      droplets(ctx,v,w*.58,h*.37,w*.88,h*.27,t+seed,28);
    }else{
      tile(ctx,breaker,8,frame,296,176,w*.04,h*.08,w*.92,h*.83);
      droplets(ctx,v,w*.53,h*.41,w*.83,h*.33,t+seed,30);
    }
  }
  return {thunder,blizzard:snowfall,surf};
}

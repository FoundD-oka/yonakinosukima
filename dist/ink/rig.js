/* Realtime, closed-surface character rig. The contour, eyes, teeth, limbs, and
   emission point share one model space. Nothing in this rig samples a film frame. */
(() => {
  'use strict';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const sat=(p,k,a=0,b=1)=>clamp(Number.isFinite(p[k])?p[k]:0,a,b);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const smin=(a,b,k)=>Math.min(a,b)-Math.max(k-Math.abs(a-b),0)**2/(4*k);
  const angle=Math.PI*2,extent=1.35;
  const pigmentCode=hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)/255);

  // A tapered capsule with a fixed anisotropic cross section. Wide roots are
  // united with the skull so the pointed ears do not look glued onto a ball.
  function thorn(ax,ay,az,bx,by,bz,r0,r1,flat=1){
    az*=flat;bz*=flat;const dx=bx-ax,dy=by-ay,dz=bz-az,L=Math.hypot(dx,dy,dz);
    const ux=dx/L,uy=dy/L,uz=dz/L,dr=r0-r1,ratio=dr/Math.sqrt(Math.max(.0001,L*L-dr*dr));
    return (x,y,z)=>{
      x-=ax;y-=ay;z=z*flat-az;const h=x*ux+y*uy+z*uz;
      const radial=Math.sqrt(Math.max(0,x*x+y*y+z*z-h*h));
      const t=clamp((h-radial*ratio)/L),k=h-L*t;
      return Math.sqrt(radial*radial+k*k)-lerp(r0,r1,t);
    };
  }
  const baseY=-.045,ry=.70,rz=.571,bz=.006;
  function rx(lat){return .694*(1-.075*lat)}
  function skull(x,y,z){
    const lat=(y-baseY)/ry,xx=x/rx(lat),zz=(z-bz)/rz;
    return (Math.sqrt(lat*lat+xx*xx+zz*zz)-1)*.604;
  }
  function wholeSkull(){
    const protrusions=[];
    for(const s of [-1,1]){
      protrusions.push(thorn(s*.398,.273,.019,s*.732,.809,.020,.268,.011,1.46));
      protrusions.push(thorn(s*.485,.122,-.235,s*.831,.364,-.353,.137,.006,1.02));
      protrusions.push(thorn(s*.494,-.013,-.270,s*.823,.097,-.453,.148,.006,1.04));
      protrusions.push(thorn(s*.422,-.105,-.314,s*.677,-.152,-.643,.108,.007));
    }
    protrusions.push(thorn(-.041,.363,-.085,-.012,.930,-.171,.239,.011,1.14));
    protrusions.push(thorn(-.239,.377,-.105,-.285,.771,-.192,.138,.007));
    protrusions.push(thorn(.148,.378,-.106,.219,.739,-.210,.135,.007));
    protrusions.push(thorn(.018,.387,-.323,.011,.758,-.513,.185,.008));
    protrusions.push(thorn(.012,.150,-.411,.012,.419,-.755,.160,.008));
    protrusions.push(thorn(.000,-.121,-.444,.000,-.022,-.819,.126,.008));
    return (x,y,z)=>{
      let d=skull(x,y,z);
      for(let i=0;i<protrusions.length;i++)d=smin(d,protrusions[i](x,y,z),.079);
      return d;
    };
  }
  // March a tetrahedral subdivision once, at construction. Edge sharing and
  // analytic-field gradients keep the contour smooth, including on the crown.
  function volume(T,min,max,sub,field){
    const [nx,ny,nz]=sub,w=nx+1,hh=ny+1,layer=w*hh,N=layer*(nz+1);
    const pos=new Float32Array(N*3),val=new Float32Array(N);
    for(let z=0;z<=nz;z++)for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
      const i=x+y*w+z*layer,px=lerp(min[0],max[0],x/nx),py=lerp(min[1],max[1],y/ny),pz=lerp(min[2],max[2],z/nz);
      pos.set([px,py,pz],i*3);val[i]=field(px,py,pz);
    }
    const vertices=[],normals=[],indices=[],edges=new Map();
    function vertex(a,b){
      const low=Math.min(a,b),high=Math.max(a,b),key=low*N+high;
      if(edges.has(key))return edges.get(key);
      const t=val[a]/(val[a]-val[b]),i=a*3,j=b*3,x=lerp(pos[i],pos[j],t),y=lerp(pos[i+1],pos[j+1],t),z=lerp(pos[i+2],pos[j+2],t),ep=.0019;
      const X=field(x+ep,y,z)-field(x-ep,y,z),Y=field(x,y+ep,z)-field(x,y-ep,z),Z=field(x,y,z+ep)-field(x,y,z-ep);
      const length=Math.hypot(X,Y,Z)||1,k=vertices.length/3;
      vertices.push(x,y,z);normals.push(X/length,Y/length,Z/length);edges.set(key,k);return k;
    }
    function triangle(a,b,c){
      const aa=a*3,bb=b*3,cc=c*3;
      const x=vertices[bb]-vertices[aa],y=vertices[bb+1]-vertices[aa+1],z=vertices[bb+2]-vertices[aa+2];
      const u=vertices[cc]-vertices[aa],v=vertices[cc+1]-vertices[aa+1],wz=vertices[cc+2]-vertices[aa+2];
      if((y*wz-z*v)*normals[aa]+(z*u-x*wz)*normals[aa+1]+(x*v-y*u)*normals[aa+2]>=0)indices.push(a,b,c);else indices.push(a,c,b);
    }
    const corners=[0,1,w,w+1,layer,layer+1,layer+w,layer+w+1];
    const parts=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const i=x+y*w+z*layer;const start=val[i]<0;
      if(corners.every(o=>(val[i+o]<0)===start))continue;
      for(const tet of parts){
        const inside=[],outside=[];
        for(const k of tet){const j=i+corners[k];(val[j]<0?inside:outside).push(j)}
        if(!inside.length||!outside.length)continue;
        if(inside.length===1||outside.length===1){
          const one=inside.length===1?inside:outside,many=one===inside?outside:inside;
          triangle(...many.map(j=>vertex(one[0],j)));
        }else{
          const a=vertex(inside[0],outside[0]),b=vertex(inside[0],outside[1]),c=vertex(inside[1],outside[1]),d=vertex(inside[1],outside[0]);
          triangle(a,b,c);triangle(a,c,d);
        }
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(indices);g.computeBoundingSphere();return g;
  }

  // Inflated cheeks are a deformation of the skull. Face paint, contour and
  // the physical emission socket follow exactly the same displacement.
  const cheekFormula=`
    uniform float inflate;
    vec3 inflateCheeks(vec3 p){
      float d=(p.y+.17)*3.7;float w=inflate/(1.+d*d);
      p.x*=1.+.172*w;p.z*=1.+.116*w;p.y-=.035*w;return p;
    }`;
  const facialVisibility=`
    varying float facing;
    void faceNormal(){vec3 n=normalize(vec3(position.x/.482,(position.y+.045)/.49,(position.z-.006)/.326));
      facing=normalize(normalMatrix*n).z;}
  `;
  const faceVertex=`${cheekFormula}${facialVisibility}
    varying vec2 at;void main(){at=uv;faceNormal();gl_Position=projectionMatrix*modelViewMatrix*vec4(inflateCheeks(position),1.);}
  `;
  function swollen(p,b){
    const d=(p[1]+.17)*3.7,w=b/(1+d*d);return [p[0]*(1+.172*w),p[1]-.035*w,p[2]*(1+.116*w)];
  }
  const bodyVertex=`${cheekFormula}
    varying vec3 nEye; varying vec3 objectP;
    void main(){objectP=position;nEye=normalize(normalMatrix*normal);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(inflateCheeks(position),1.);}
  `;
  const bodyFragment=`
    uniform vec3 inkPigment; uniform float heat; uniform float charge;
    varying vec3 nEye; varying vec3 objectP;
    void main(){
      vec3 n=normalize(nEye);float key=dot(n,normalize(vec3(-.52,.79,.64)));
      float wrap=.854+.114*key+.082*smoothstep(-.23,.07,key)+.013*max(0.,n.y);
      float fibre=sin(objectP.x*113.+objectP.y*10.+sin(objectP.z*12.+objectP.y*9.)*3.);
      float brush=.005*fibre*max(0.,abs(n.x)-.38);
      vec3 rim=vec3(.10,.031,.026)*heat*(1.-smoothstep(.22,.91,n.z))+
               vec3(.037,.016,.063)*charge*.5*(1.-n.z);
      gl_FragColor=vec4(inkPigment*wrap+brush+rim,1.);
    }`;
  function shaded(T,hex){
    return new T.ShaderMaterial({uniforms:{inkPigment:{value:new T.Vector3(...pigmentCode(hex))},heat:{value:0},charge:{value:0},inflate:{value:0}},vertexShader:bodyVertex,fragmentShader:bodyFragment});
  }
  function outline(T,thickness){
    return new T.ShaderMaterial({side:T.BackSide,uniforms:{weight:{value:thickness},inflate:{value:0}},
      vertexShader:`${cheekFormula} uniform float weight;void main(){vec3 n=normalize(normal);float variation=.93+.095*sin(position.y*9.+position.x*5.);gl_Position=projectionMatrix*modelViewMatrix*vec4(inflateCheeks(position+n*weight*variation),1.);}`,
      fragmentShader:`void main(){gl_FragColor=vec4(.19,.085,.172,1.);}`});
  }
  function solid(T,parent,geo,material,edge){
    const mesh=new T.Mesh(geo,material);const contour=new T.Mesh(geo,edge);parent.add(contour,mesh);return mesh;
  }
  // Facial patches ride the ellipsoid. At a turn they recede in perspective,
  // wrap onto the side and eventually pass behind the opaque silhouette.
  function surface(lon,lat,offset){
    const sin=Math.sin(lat),cos=Math.cos(lat),px=rx(sin)*cos*Math.sin(lon),py=baseY+ry*sin,pz=bz+rz*cos*Math.cos(lon);
    return [px+(px/.694)*offset,py+sin*offset,pz+(pz/.571)*offset];
  }
  function sheet(T,columns,rows,paint){
    const positions=new Float32Array((columns+1)*(rows+1)*3),a=[],uv=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){uv.push(i/columns,j/rows);if(i<columns&&j<rows){let l=i+j*(columns+1);a.push(l,l+1,l+columns+2,l,l+columns+2,l+columns+1)}}
    const g=new T.BufferGeometry(),attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',attr);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(a);
    const mesh=new T.Mesh(g,paint);mesh.frustumCulled=false;
    return {mesh,update(fn){
      let k=0;for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
        const v=fn(i/columns,j/rows);positions[k++]=v[0];positions[k++]=v[1];positions[k++]=v[2];
      }
      attr.needsUpdate=true;
    }};
  }
  function flat(T,hex){
    return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{tone:{value:new T.Vector3(...pigmentCode(hex))},inflate:{value:0}},
      vertexShader:faceVertex,
      fragmentShader:`uniform vec3 tone;varying vec2 at;varying float facing;void main(){
        if(facing<.13)discard;vec3 rim=mix(vec3(.20,.095,.176),tone,smoothstep(.143,.254,facing));
        gl_FragColor=vec4(rim*(.976+.04*at.y),1.);}`});
  }
  function disk(s,u,v,sw,sh,rot,offset){
    // Equal-angle samples avoid a square edge in the moving eyelids.
    const theta=u*angle,dx=Math.cos(theta)*v*sw,dy=Math.sin(theta)*v*sh;
    return surface(s[0]+dx*Math.cos(rot)-dy*Math.sin(rot),s[1]+dx*Math.sin(rot)+dy*Math.cos(rot),offset);
  }
  function makeEye(T,model,sign,black,red){
    const rim=sheet(T,38,4,black),iris=sheet(T,38,5,red),pupil=sheet(T,18,2,black),lid=sheet(T,27,1,black);
    model.add(rim.mesh,iris.mesh,pupil.mesh,lid.mesh);
    return function poseEye(p){
      const shut=clamp(p.blink+.042*p.effort+.02*p.blow);
      const opt=Math.abs(Math.sin(p.yaw)),center=[sign*.504+p.lx*.026,.255-p.ly*.027];
      const facing=Math.acos(Math.cos(p.yaw+center[0]));
      const visible=facing<1.59;
      for(const patch of [rim,iris,pupil,lid])patch.mesh.visible=visible;
      if(!visible)return;
      const narrow=clamp((facing-1.20)/.39),width=(1-.64*narrow*narrow*(3-2*narrow));
      const w=.398*(1+.036*opt)*width,h=(.347+.032*p.grin+.014*p.effort)*Math.max(.025,1-shut*.975);
      const focus=.155+.245*p.effort+.134*p.charge+.072*p.grin;
      const tilt=sign*(.091+.19*p.effort+.062*p.charge);
      function outlinePoint(theta,v,sw,sh,offset){
        const xx=Math.cos(theta),yy=Math.sin(theta),outer=xx*sign;
        // The inner edge of the upper lid sits lower than the outer corner.
        // Retain the round lower eye, particularly when peeking.
        const upper=Math.max(0,yy);
        const dx=xx*v*sw;
        const dy=(yy-focus*upper*(.63-.46*outer)+Math.max(0,outer)*.063)*v*sh;
        return surface(center[0]+dx*Math.cos(tilt)-dy*Math.sin(tilt),center[1]+dx*Math.sin(tilt)+dy*Math.cos(tilt),offset);
      }
      rim.update((u,v)=>outlinePoint(u*angle,v,w+.028,h+.021,.011));
      iris.update((u,v)=>outlinePoint(u*angle,v,w,h,.018));
      lid.update((u,v)=>{
        const t=lerp(.055,.947,u)*Math.PI;
        const taper=Math.pow(Math.sin(Math.PI*u),.7);
        const heavy=(.038+.068*p.effort+.039*p.charge)*taper;
        return outlinePoint(t,.998+(v-.5)*heavy,w,h,.025);
      });
      pupil.mesh.visible=shut<.89&&facing<1.48;
      if(pupil.mesh.visible){
        const aim=[center[0]+p.lx*.117,center[1]-p.ly*.097*(1-shut)];
        pupil.update((u,v)=>disk(aim,u,v,.037*width,.039*(1-.75*shut),0,.034));
      }
    };
  }
  function mouthBasis(p){
    const b=p.blow*p.blow*(3-2*p.blow),wide=.886+.11*p.grin-.09*p.effort;
    return {b,wide:lerp(wide,.177,b),center:.032*p.lx+.055*p.blow*Math.sign(p.yaw),up:lerp(.031,-.224,b),chin:lerp(.64+.17*p.grin,.19,b)};
  }
  function mouthAngles(f,u,v){
    const x=u*2-1,arch=Math.max(0,1-x*x),smileTop=f.up-.207*arch,smileLow=f.up-f.chin*Math.pow(arch,.67);
    const peak=Math.sqrt(arch);
    const hi=lerp(smileTop,f.up+.143*peak,f.b),lo=lerp(smileLow,f.up-.166*peak,f.b);
    return [f.center+x*f.wide,lerp(lo,hi,v)];
  }
  function teethPaint(T){
    return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{blow:{value:0},inflate:{value:0}},
      vertexShader:`${cheekFormula}${facialVisibility} varying vec2 point;void main(){point=uv;faceNormal();gl_Position=projectionMatrix*modelViewMatrix*vec4(inflateCheeks(position),1.);}`,
      fragmentShader:`varying vec2 point;varying float facing;uniform float blow;void main(){
        if(facing<.17)discard;
        float u=point.x, v=point.y;
        float bends=.034*(1.-v)*(1.-v)*sin(u*3.1+1.2)+.008*sin(v*3.14);
        float slot=abs(fract((u+bends)*5.4+.15)-.5);
        float line=1.-smoothstep(.011,.026,slot);
        vec3 enamel=mix(vec3(.906,.857,.877),vec3(1.,.989,.966),.56+.42*v);
        enamel=mix(enamel,vec3(.396,.31,.374),line*.82);
        vec3 hollow=mix(vec3(.298,.145,.231),vec3(.858,.397,.475),1.-smoothstep(.03,.15,v));
        vec3 surfaceInk=mix(enamel,hollow,smoothstep(.33,.78,blow));gl_FragColor=vec4(mix(vec3(.20,.095,.176),surfaceInk,smoothstep(.18,.27,facing)),1.);
      }`});
  }
  function makeMouth(T,model,ink){
    const base=sheet(T,38,6,ink),coat=teethPaint(T),teeth=sheet(T,38,6,coat);
    model.add(base.mesh,teeth.mesh);
    return function poseMouth(p){
      const f=mouthBasis(p);coat.uniforms.blow.value=f.b;coat.uniforms.inflate.value=p.blow;
      base.update((u,v)=>{const a=mouthAngles(f,u,v);return surface(a[0],a[1],.014)});
      teeth.update((u,v)=>{
        const a=mouthAngles(f,.018+.964*u,.053+.888*v);return surface(a[0],a[1],.021);
      });
    };
  }

  const hand0=thorn(-.025,.008,0,.265,.04,.008,.140,.137,.94);
  const handTips=[
    thorn(.159,.053,-.023,.464,.089,-.084,.123,.005),
    thorn(.183,.052,.012,.486,.046,.018,.120,.006),
    thorn(.158,.002,.033,.448,-.022,.109,.110,.007)
  ];
  const handField=(x,y,z)=>{let d=hand0(x,y,z);for(const f of handTips)d=smin(d,f(x,y,z),.025);return d};
  const ankle=thorn(-.013,.064,-.016,.015,-.163,.014,.174,.125);
  const toe=thorn(.0,-.095,.03,.046,-.277,.135,.136,.014);
  function footField(x,y,z){return smin(ankle(x,y,z),toe(x,y,z),.058)}
  function values(p){
    const turn=sat(p,'turn',-1,1),back=sat(p,'back'),side=turn<0?-1:1;
    // Quarter turns reveal the second plane of the shoulders. Back can turn
    // through a half circle with the same local gaze and facial attachment.
    const yaw=side*lerp(Math.abs(turn)*1.26,Math.PI,back);
    return {yaw,turn,back,side,squat:sat(p,'crouch'),reach:sat(p,'reach'),grin:sat(p,'grin'),
      blow:sat(p,'blow'),effort:sat(p,'effort'),phase:Number.isFinite(p.phase)?p.phase:0,
      blink:sat(p,'blink'),heat:sat(p,'heat'),charge:sat(p,'charge'),tilt:sat(p,'tilt',-1,1),
      lx:sat(p,'lookX',-1,1),ly:sat(p,'lookY',-1,1)};
  }
  function createWebGL(T,canvas){
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
    renderer.setPixelRatio(1);renderer.setSize(400,400,false);renderer.setClearColor(0,0);
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-extent,extent,extent,-extent,.2,20);
    camera.position.set(0,0,4);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
    const model=new T.Group(),skeleton=new T.Group();scene.add(model);model.add(skeleton);
    model.name='Gengar';skeleton.name='Spine';
    const body=shaded(T,'#715f76'),limb=shaded(T,'#6c5872'),stroke=outline(T,.019),smallStroke=outline(T,.013);
    const flesh=volume(T,[-.90,-.78,-.86],[.90,.98,.63],[48,45,38],wholeSkull());
    const heart=solid(T,skeleton,flesh,body,stroke);heart.name='Skull and dorsal spines';
    const hands=volume(T,[-.20,-.17,-.18],[.52,.20,.19],[22,15,16],handField);
    const feet=volume(T,[-.22,-.32,-.22],[.23,.24,.22],[16,19,16],footField);
    const limbs=[];
    for(const sign of [-1,1]){
      const shoulder=new T.Group(),arm=new T.Group(),hip=new T.Group(),foot=new T.Group();
      shoulder.name=sign<0?'Left shoulder':'Right shoulder';hip.name=sign<0?'Left hip':'Right hip';
      shoulder.position.set(sign*.516,-.027,-.035);hip.position.set(sign*.398,-.529,.005);
      arm.scale.x=sign;foot.scale.x=sign;
      shoulder.add(arm);hip.add(foot);skeleton.add(shoulder,hip);
      solid(T,arm,hands,limb,smallStroke);solid(T,foot,feet,limb,smallStroke);
      limbs.push({sign,shoulder,hip});
    }
    const dark=flat(T,'#382039'),red=flat(T,'#e7566d');
    const faces=[makeEye(T,skeleton,-1,dark,red),makeEye(T,skeleton,1,dark,red),makeMouth(T,skeleton,dark)];
    const nose=sheet(T,15,2,dark);skeleton.add(nose.mesh);
    nose.update((u,v)=>disk([.0,.015],u,v,.014,.012,0,.019));
    const emit=new T.Vector3();
    function spine(p){
      const breath=Math.sin(p.phase*3.45)*.010;
      model.position.set(0,-p.squat*.080,0);
      model.scale.set(1+p.squat*.074+p.blow*.045,1-p.squat*.126+breath,1+p.squat*.055+p.blow*.058);
      skeleton.rotation.set(p.ly*.081-p.squat*.056,p.yaw,-p.tilt*.056,'YXZ');
    }
    function pose(p){
      spine(p);body.uniforms.heat.value=limb.uniforms.heat.value=p.heat;
      body.uniforms.charge.value=limb.uniforms.charge.value=p.charge;
      for(const mat of [body,stroke,dark,red])mat.uniforms.inflate.value=p.blow;
      for(const l of limbs){
        const s=l.sign,near=s*p.side,sw=p.reach*(1-p.squat*.7),bob=Math.sin(p.phase*3.3+s*.70);
        l.shoulder.rotation.set(-.09-sw*.58,-p.yaw*.44*(1-p.back)-s*sw*.33+near*p.blow*.11,s*(.18+p.grin*.25+p.charge*.32+sw*(near>.1?.06:-.61)+bob*.037-p.squat*.19),'ZXY');
        l.hip.rotation.set(sw*(near>0?-.72:.44)+p.squat*.17,s*p.squat*.22,s*(-.06-p.squat*.32)+sw*p.side*.16,'XYZ');
      }
      for(const f of faces)f(p);
    }
    let lost=false;canvas.addEventListener?.('webglcontextlost',e=>{e.preventDefault();lost=true});
    canvas.addEventListener?.('webglcontextrestored',()=>{lost=false});
    const api={kind:'webgl',renderer,scene,camera,model,
      draw(ctx,raw={}){
        if(lost){globalThis.InkPuppet.draw(ctx,raw);return}
        const p=values(raw);pose(p);renderer.render(scene,camera);
        ctx.drawImage(canvas,-extent,-extent,extent*2,extent*2);
      },
      mouth(raw={}){
        if(lost)return globalThis.InkPuppet.mouth(raw);
        const p=values(raw);spine(p);const f=mouthBasis(p),a=mouthAngles(f,.5,.5);
        emit.fromArray(swollen(surface(a[0],a[1],.036),p.blow));skeleton.localToWorld(emit);emit.project(camera);
        return {x:emit.x*extent,y:-emit.y*extent};
      },
      dispose(){scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose()});renderer.dispose()}
    };
    return api;
  }
  function create(){
    try{
      if(!globalThis.THREE)throw Error('Three.js unavailable');
      return createWebGL(globalThis.THREE,document.createElement('canvas'));
    }catch(err){
      const puppet=globalThis.InkPuppet;
      if(!puppet)throw err;
      return {kind:'canvas2d',renderer:null,scene:null,camera:null,model:null,draw:puppet.draw,mouth:puppet.mouth,reason:String(err?.message||err),dispose(){}};
    }
  }
  globalThis.InkRig=Object.freeze({create});
})();

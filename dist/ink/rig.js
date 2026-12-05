// Yonaki is an articulated cloth imp. Head-space coordinates are shared by the
// painted face, moving gaze and the physical socket that emits the fireball.
(() => {
  'use strict';
  const pi=Math.PI, extent=1.5;
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const mix=(a,b,t)=>a+(b-a)*t;

  // Hermite interpolation through tailored sections. The final sections turn
  // the plane of the hood opening down into the curved, bell-bearing tip.
  // station, x, y, z, half-width, half-depth, section tilt
  const hoodRows=[
    [-.51,0,-.51,-.03,.006,.006,0],[-.46,0,-.46,-.015,.29,.22,0],
    [-.36,-.004,-.36,0,.55,.386,0],[-.18,-.012,-.18,.012,.70,.495,0],
    [.05,-.024,.05,.018,.765,.55,0],[.24,-.023,.24,.012,.752,.549,0],
    [.42,-.006,.42,0,.687,.502,0],[.59,.033,.59,-.018,.542,.415,0],
    [.72,.107,.72,-.03,.433,.338,-.16],[.86,.255,.845,-.047,.325,.235,-.46],
    [1.03,.445,.943,-.071,.218,.148,-.97],[1.16,.621,.952,-.088,.147,.098,-1.54],
    [1.29,.758,.892,-.09,.092,.065,-2.12],[1.42,.834,.791,-.089,.046,.034,-2.69],
    [1.51,.846,.715,-.079,.01,.009,-3.18]
  ];
  function section(rows,t){
    let i=0;while(i<rows.length-2&&t>rows[i+1][0])i++;
    const a=rows[i],b=rows[i+1],prev=rows[Math.max(0,i-1)],next=rows[Math.min(rows.length-1,i+2)];
    const span=b[0]-a[0],u=clamp((t-a[0])/span),u2=u*u,u3=u2*u;
    return a.slice(1).map((v,j)=>{
      const k=j+1,m0=(b[k]-prev[k])*span/(b[0]-prev[0]),m1=(next[k]-v)*span/(next[0]-a[0]);
      return (2*u3-3*u2+1)*v+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[k]+(u3-u2)*m1;
    });
  }
  function hoodPoint(lon,s){
    const [cx,cy,cz,w,d,tilt]=section(hoodRows,s),side=w*Math.sin(lon);
    return [cx+side*Math.cos(tilt),cy+side*Math.sin(tilt),cz+d*Math.cos(lon)];
  }
  function hoodGeometry(T){
    const width=112,height=80,verts=[],normals=[],uv=[],tri=[];
    const tangent=new T.Vector3(),rise=new T.Vector3();
    for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
      const lon=pi*(2*i/width-1),s=mix(-.51,1.51,j/height);
      verts.push(...hoodPoint(lon,s));uv.push(lon,s);
      const l=hoodPoint(lon-.001,s),r=hoodPoint(lon+.001,s);
      const b=hoodPoint(lon,Math.max(-.51,s-.001)),t=hoodPoint(lon,Math.min(1.51,s+.001));
      tangent.set(r[0]-l[0],r[1]-l[1],r[2]-l[2]);rise.set(t[0]-b[0],t[1]-b[1],t[2]-b[2]);
      tangent.cross(rise).normalize().toArray(normals,normals.length);
      if(i<width&&j<height){
        const idx=j*(width+1)+i;
        tri.push(idx,idx+1,idx+width+1,idx+1,idx+width+2,idx+width+1);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(tri);return g;
  }
  const vertex=`
    varying vec3 N; varying vec3 P; varying vec2 track;
    void main(){N=normalMatrix*normal;P=position;track=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `;
  const cloth=`
    varying vec3 N; varying vec3 P; varying vec2 track;
    uniform vec3 pigment; uniform float heat; uniform vec3 rimLight;
    vec3 velvet(vec3 base){
      vec3 n=normalize(N);vec3 l=normalize(vec3(-.55,.85,.74));
      float key=dot(n,l), rim=pow(1.-max(0.,n.z),2.);
      float nap=.0027*sin((P.y*9.+P.x*4.+sin(P.z*12.))*24.);
      return base*(.66+.355*(key*.5+.5)+.065*smoothstep(-.1,.23,key))
             +vec3(.123,.112,.16)*rim*(.54+.46*max(0.,key))
             +rimLight*heat*rim+nap;
    }
  `;
  const facePaint=`
    uniform vec2 gaze;uniform float blink, grin, blow, effort, cheek, notice;uniform vec3 iris, glint;
    float square(float x){return x*x;}
    float fillEdge(float sdf){return 1.-smoothstep(-.009,.009,sdf);}
    float diamond(vec2 v,vec2 r){return abs(v.x)/r.x+abs(v.y)/r.y;}
    void main(){
      float u=track.x,y=track.y;
      vec3 color=velvet(pigment);
      float shadow=smoothstep(-.45,.26,-P.y)*(1.-smoothstep(.57,1.,abs(P.x)));
      color*=1.-.105*shadow;
      float dartU=1.48+.67*smoothstep(.08,1.35,y);
      float dart=abs(u-dartU);
      float dartEnd=smoothstep(.22,.47,y)*(1.-smoothstep(1.06,1.34,y));
      color*=1.-.23*exp(-square(dart/.048))*dartEnd;
      color+=vec3(.093,.073,.111)*exp(-square((u-dartU+.055)/.048))*dartEnd;
      float moon=clamp(dot(normalize(N),normalize(vec3(-.56,.80,.30))),0.,1.);
      color+=vec3(.058,.048,.085)*moon*moon;
      // The hood hem rolls inward around the completely dark face. The wide
      // lower cheeks and higher temple make room for the lopsided smile.
      float cy=(y-.061+.017*sin(u*2.1))/.405;
      float mask=length(vec2(u/(1.175-.10*cy),cy));
      float edgeGlow=exp(-square((mask-1.072)*20.));
      color+=vec3(.114,.087,.145)*edgeGlow*(.64+.36*clamp(-u+.5,0.,1.));
      color=mix(color,vec3(.169,.12,.205),1.-smoothstep(.992,1.035,mask));
      vec3 inside=mix(vec3(.095,.072,.143),vec3(.221,.137,.234),clamp(-cy*.56+.24,0.,1.));
      inside+=vec3(.036,.013,.029)*exp(-square((mask-.80)*5.))+.018*cheek;
      color=mix(color,inside,1.-smoothstep(.938,.991,mask));

      // Each lit almond has its own rising outer corner, pupil and catchlight.
      float side=u<0.?-1.:1.;
      float x=(u-side*.476-gaze.x*.025)/(.289+.026*grin);
      float midpoint=.177+(side>0.?.036+.030*notice:0.)+side*x*(.043+effort*.037+notice*.028)-gaze.y*.018;
      float lid=max(.045,1.-.97*blink-.14*effort);
      float ey=(y-midpoint)/(.129*lid);
      float k=max(0.,1.-x*x);
      float top=sqrt(k)*(.88+.14*side+.09*grin+side*notice*.17),low=-pow(k,.74)*(.95+.06*side);
      float eyeD=max(abs(x)-1.,max(ey-top,low-ey));
      float irisMask=1.-smoothstep(-.045,.045,eyeD);
      vec3 lightEye=mix(iris,glint,clamp(ey*.6+.48+.12*heat,0.,1.));
      float pupil=length(vec2((x-.21*gaze.x)/.20,(ey-.09+.20*gaze.y)/.83));
      lightEye=mix(lightEye,vec3(.152,.091,.145),1.-smoothstep(.9,1.05,pupil));
      float shine=length(vec2((x-.21*gaze.x+.06)/.092,(ey-.43+.20*gaze.y)/.19));
      lightEye=mix(lightEye,vec3(1.,.989,.818),1.-smoothstep(.75,1.1,shine));
      color=mix(color,lightEye,irisMask);
      float brow=abs(y-midpoint-.165+.037*x*x)-.012;
      color=mix(color,vec3(.419,.276,.40),fillEdge(max(brow,(abs(x)-.86)*.2))*.52*(1.-blink));

      // Curved ivory smile with a single fang opposite the raised cheek.
      float mx=(u-.032*grin-.040*gaze.x)/mix(.494+.212*grin,.168,blow);
      float arch=sqrt(max(0.,1.-mx*mx));
      float mY=mix(-.128+.103*mx*mx+(.026+.029*grin)*mx,-.114,blow);
      float upper=mY+arch*.020+blow*arch*.10;
      float lower=mY-arch*(.071+.037*grin)-blow*arch*.03;
      float mouthD=max((abs(mx)-1.)*.25,max(y-upper,lower-y));
      float mouth=fillEdge(mouthD)*step(abs(u),1.1);
      vec3 cavity=mix(vec3(.064,.043,.097),vec3(.72,.267,.328),
                      .76*(1.-smoothstep(.006,.047,y-lower)));
      float enamel=1.-smoothstep(.032+.009*grin,.046+.014*grin,upper-y);
      float toothX=(mx+.47)/.12;
      float fang=(1.-smoothstep(.78,1.07,abs(toothX)+(upper-y)/.105))*step(y,upper);
      cavity=mix(cavity,vec3(1.,.897,.726),max(enamel,fang)*(1.-blow));
      color=mix(color,cavity,mouth);
      float crease=length(vec2((abs(u)-.78)/.13,(y+.056+(abs(u)-.78)*side*.22)/.027));
      color=mix(color,vec3(.715,.391,.465),(1.-smoothstep(.42,1.13,crease))*.74);

      // The diamond and a line of short stitches identify the back in a spin.
      float back=piValue-abs(u);
      float embroidery=diamond(vec2(back,y-.217),vec2(.255,.15));
      color=mix(color,vec3(.855,.656,.390),exp(-square((embroidery-1.)*10.))*.69);
      color=mix(color,vec3(.811,.673,.454),1.-smoothstep(.21,.33,embroidery));
      float stitch=(1.-smoothstep(.016,.034,back))*smoothstep(.08,.26,fract((y+.5)*13.))*(1.-smoothstep(.65,.83,fract((y+.5)*13.)));
      color=mix(color,vec3(.61,.51,.67),stitch*.55*step(.21,abs(y-.22)));
      gl_FragColor=vec4(color,1.);
    }`.replace('piValue','3.14159265');

  function srgb(T,hex){
    const c=parseInt(hex.replace('#',''),16);
    return new T.Vector3((c>>16)/255,((c>>8)&255)/255,(c&255)/255);
  }
  function textile(T,color,face=false){
    const uniforms={pigment:{value:srgb(T,color)},heat:{value:0},rimLight:{value:srgb(T,'#21080b')}};
    if(face)Object.assign(uniforms,{gaze:{value:new T.Vector2()},blink:{value:0},grin:{value:0},blow:{value:0},effort:{value:0},cheek:{value:0},notice:{value:0},fold:{value:new T.Vector2()}});
    return new T.ShaderMaterial({side:T.DoubleSide,uniforms,vertexShader:face ? vertex.replace('void main()', 'uniform vec2 fold; void main()').replace('projectionMatrix*modelViewMatrix*vec4(position,1.)','projectionMatrix*modelViewMatrix*vec4(position+vec3(fold*smoothstep(.59,1.49,uv.y),0.),1.)') : vertex,
      fragmentShader:cloth+(face?facePaint:'void main(){gl_FragColor=vec4(velvet(pigment),1.);}')});
  }
  function metal(T){
    return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:`
      varying vec3 N;void main(){
        vec3 n=normalize(N);float s=dot(n,normalize(vec3(-.42,.67,.75)));
        vec3 c=mix(vec3(.40,.220,.14),vec3(.973,.739,.365),smoothstep(-.4,.63,s));
        c=mix(c,vec3(1.,.967,.77),smoothstep(.86,.986,s));
        c+=vec3(.156,.083,.034)*pow(1.-abs(n.z),2.);
        gl_FragColor=vec4(c,1.);
      }`});
  }
  // Sweep a varying cross section over a spline. The sleeves use an open tube
  // with a separate recessed lining and rolled edge, not a painted circle.
  function sweep(T,points,radii,sides=24,steps=30){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'catmullrom',.44);
    const samples=radii.map(([r,d],i)=>[i/(radii.length-1),r,d??r]);
    const positions=[],indices=[],uv=[];
    const first=path.getTangent(.01),a=new T.Vector3();
    const guide=Math.abs(first.z)<.82?new T.Vector3(0,0,1):new T.Vector3(0,1,0);
    a.crossVectors(guide,first).normalize();
    let prev=first.clone();
    const q=new T.Quaternion(),b=new T.Vector3();
    for(let j=0;j<=steps;j++){
      const t=j/steps,pt=path.getPoint(t),tangent=path.getTangent(t).normalize();
      q.setFromUnitVectors(prev,tangent);a.applyQuaternion(q).normalize();
      b.crossVectors(tangent,a).normalize();prev.copy(tangent);
      const [rx,rz]=section(samples,t);
      for(let i=0;i<=sides;i++){
        const u=i/sides,theta=2*pi*u,h=Math.max(.001,rx)*Math.cos(theta),v=Math.max(.001,rz)*Math.sin(theta);
        positions.push(pt.x+h*a.x+v*b.x,pt.y+h*a.y+v*b.y,pt.z+h*a.z+v*b.z);
        uv.push(u,t);
        if(i<sides&&j<steps){
          const k=j*(sides+1)+i;
          indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
        }
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    // Join seam normals after computing normals from the winding.
    const normals=g.attributes.normal,v1=new T.Vector3(),v2=new T.Vector3();
    for(let j=0;j<=steps;j++){
      const l=j*(sides+1),r=l+sides;v1.fromBufferAttribute(normals,l);v2.fromBufferAttribute(normals,r);
      v1.add(v2).normalize();normals.setXYZ(l,v1.x,v1.y,v1.z);normals.setXYZ(r,v1.x,v1.y,v1.z);
    }
    return g;
  }
  function mantle(T){
    const pos=[],index=[],uv=[],rows=28,cols=72;
    const profile=[[0,.49,-.689],[.11,.501,-.655],[.4,.433,-.527],[.76,.338,-.353],[1,.239,-.274]];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const t=j/rows,theta=2*pi*i/cols,[width,y]=section(profile,t);
      const fold=Math.cos(7*theta+.32)*(1-t)**1.7;
      const w=width*(1+.046*fold);
      pos.push(w*Math.sin(theta),y+.029*fold,w*.78*Math.cos(theta)-.037);
      uv.push(i/cols,t);if(i<cols&&j<rows){const k=j*(cols+1)+i;index.push(k,k+1,k+cols+1,k+1,k+cols+2,k+cols+1)}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  }
  function read(raw){
    const cap=(k,lo=0,hi=1)=>clamp(Number.isFinite(raw[k])?raw[k]:0,lo,hi);
    const turn=cap('turn',-1,1),back=cap('back');
    return {turn,yaw:(turn<0?-1:1)*mix(Math.abs(turn)*1.06,pi,back),time:raw.phase||0,
      lx:cap('lookX',-1,1),ly:cap('lookY',-1,1),tilt:cap('tilt',-1,1),reach:cap('reach'),
      squat:cap('crouch'),grin:cap('grin'),effort:cap('effort'),blink:cap('blink'),blow:cap('blow'),
      notice:cap('notice'),charge:cap('charge'),heat:cap('heat'),vy:cap('localVy',-30,30),vx:cap('localVx',-30,30)};
  }
  function createWebGL(T,canvas,theme){
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
    renderer.setClearColor(0,0);renderer.setPixelRatio(1);renderer.setSize(380,380,false);
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-extent,extent,extent,-extent,.1,15);
    camera.position.z=4;camera.updateMatrixWorld();
    const group=(parent,name)=>{
      const node=new T.Group();node.name=name;parent.add(node);return node;
    };
    const mesh=(parent,name,geo,material,xyz=[0,0,0])=>{
      const node=new T.Mesh(geo,material);node.position.fromArray(xyz);node.name=name;parent.add(node);return node;
    };
    const sphere=new T.SphereGeometry(1,36,24);
    const ell=(parent,name,material,xyz,scale)=>{
      const node=mesh(parent,name,sphere,material,xyz);node.scale.fromArray(scale);return node;
    };
    const pipe=(parent,name,points,radii,mat,sides,steps)=>mesh(parent,name,sweep(T,points,radii,sides,steps),mat);
    const model=group(scene,'Yonaki'),torso=group(model,'Body turn'),head=group(torso,'Articulated hood');
    const hood=textile(T,theme.hood,true),coat=textile(T,theme.coat),sleeve=textile(T,theme.sleeve);
    hood.uniforms.iris={value:srgb(T,theme.iris)};hood.uniforms.glint={value:srgb(T,theme.glint)};
    const glove=textile(T,'#33293e'),toe=textile(T,'#40334d'),liner=textile(T,'#713948');
    const red=textile(T,theme.scarf),ribbon=textile(T,theme.cuff),brass=metal(T);
    mesh(head,'One-piece hooked hood and shadow mask',hoodGeometry(T),hood);
    const bell=group(head,'Swinging bell');bell.position.set(.846,.724,-.079);
    pipe(bell,'Stitched cord',[[0,0,0],[.004,-.044,0],[-.002,-.074,.01]],[[.016],[.011],[.015]],coat,12,8);
    ell(bell,'Brass bell',brass,[0,-.118,.009],[.079,.070,.070]);
    ell(bell,'Bell lip',brass,[0,-.132,.009],[.081,.019,.071]);
    ell(bell,'Clapper slit',glove,[0,-.153,.051],[.045,.009,.015]);
    ell(bell,'Clapper',brass,[.003,-.187,.011],[.023,.024,.023]);
    mesh(torso,'Seven folded coat panels',mantle(T),coat);
    ell(torso,'Woven neck wrap',red,[.006,-.358,.001],[.554,.116,.445]).rotation.z=.052;
    const stole=pipe(torso,'Scarf end',[[.22,-.39,.385],[.265,-.453,.385],[.33,-.56,.38],[.366,-.601,.34]],
      [[.034,.014],[.073,.021],[.049,.017],[.003,.003]],red,24,16);
    const clasp=mesh(torso,'Brass diamond clasp',new T.OctahedronGeometry(.083),brass,[.082,-.411,.435]);clasp.scale.set(.84,1,.43);
    const rightTail=group(torso,'Fork-tail root');rightTail.position.set(.238,-.57,-.23);
    const tailMat=textile(T,'#594063'),tailLight=textile(T,'#765372');
    pipe(rightTail,'Tail stem',[[0,0,0],[.22,-.090,-.11],[.41,-.12,-.13],[.56,-.066,-.095]],
      [[.10],[.116],[.11],[.097]],tailMat);
    const fork=group(rightTail,'Trailing fork');fork.position.set(.545,-.072,-.10);
    pipe(fork,'Outer tail pennant',[[0,0,0],[.157,.105,0],[.219,.271,.051],[.25,.429,.08],[.296,.508,.121]],
      [[.094,.086],[.109,.085],[.082,.060],[.037,.024],[.002,.002]],tailMat);
    pipe(fork,'Inner tail pennant',[[.005,0,.006],[.085,.075,.053],[.10,.20,.08],[.073,.29,.124],[.081,.36,.14]],
      [[.075,.064],[.073,.053],[.063,.040],[.026,.018],[.002,.002]],tailLight);
    const limbs=[];
    for(const sign of [-1,1]){
      const shoulder=group(torso,sign<0?'Left sleeve':'Right sleeve');
      shoulder.position.set(sign*.365,-.34,.0);
      const arm=group(shoulder,'Sleeve and reaching mitten');arm.scale.x=sign;
      const path=[[0,0,0],[.154,-.057,.03],[.280,-.074,.095],[.415,-.061,.203]];
      pipe(arm,'Flared sleeve',path,[[.114,.113],[.15,.14],[.19,.181],[.219,.209]],sleeve);
      const rimCenter=new T.Vector3(...path.at(-1)),axis=rimCenter.clone().sub(new T.Vector3(...path.at(-2))).normalize();
      const rim=mesh(arm,'Turned cuff',new T.TorusGeometry(.209,.019,12,48),ribbon);
      rim.position.copy(rimCenter);rim.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
      const lining=mesh(arm,'Shadowed lining',new T.CircleGeometry(.205,48),liner);
      lining.position.copy(rimCenter).addScaledVector(axis,-.012);lining.quaternion.copy(rim.quaternion);
      const paw=group(arm,'Three-finger mitten');paw.position.copy(rimCenter).addScaledVector(axis,.010);
      ell(paw,'Palm',glove,[.035,.015,.026],[.116,.104,.098]);
      for(let k=0;k<3;k++){
        const h=.066-.067*k;
        pipe(paw,'Finger '+(k+1),[[.053,h*.73,.027],[.092,h,.044],[.143+.027*(k===1),h*1.40+.016,.064],[.17+.020*(k===1),h*1.64+.023,.061]],
          [[.046],[.049],[.032],[.004]],glove,14,13);
      }
      const hip=group(torso,'Soft boot');hip.position.set(sign*.239,-.626,.01);
      const boot=ell(hip,'Rounded foot',toe,[0,-.148,.051],[.154,.145,.194]);
      boot.rotation.z=sign*.15;
      limbs.push({shoulder,hip,paw,sign});
    }
    const fabric=[hood,coat,sleeve,glove,toe,liner,red,ribbon,tailMat,tailLight];
    for(const m of fabric)m.uniforms.rimLight.value=srgb(T,theme.rim);
    function spine(p){
      const breath=Math.sin(p.time*3.2);
      model.scale.set(1+.088*p.squat+.026*p.blow,1-.125*p.squat+.009*breath,1+.037*p.squat);
      model.position.y=.92*(model.scale.y-1);
      torso.rotation.set(.062*p.ly-.048*p.squat,p.yaw,-.038*p.tilt,'YXZ');
      head.position.y=-.027*p.squat;
      head.rotation.set(.045*p.ly+.045*p.blow,.08*p.lx*(1-Math.abs(p.turn)),-.041*p.lx-.032*Math.sin(p.time*2.0),'YXZ');
    }
    let elapsed=null,drag=0,lift=0;
    function pose(p){
      spine(p);
      const u=hood.uniforms;
      u.gaze.value.set(p.lx,p.ly);u.grin.value=p.grin;u.blink.value=p.blink;
      u.notice.value=p.notice;u.blow.value=p.blow;u.effort.value=p.effort;u.cheek.value=p.blow;
      fabric.forEach(m=>{m.uniforms.heat.value=.65*p.heat+.35*p.charge});
      if(elapsed===null||p.time<elapsed){drag=0;lift=0}
      const dt=elapsed===null ? .04 : clamp(p.time-elapsed,0,.18),catchUp=1-Math.exp(-dt*11);
      elapsed=p.time;
      drag+=(clamp(p.vx*.05,-1,1)-drag)*catchUp;lift+=(clamp(p.vy*.037,-1,1)-lift)*catchUp;
      const tipX=-.120*drag*Math.cos(p.yaw)+.020*Math.sin(p.time*2.8);
      const tipY=.081*lift+.012*Math.cos(p.time*3.1);
      u.fold.value.set(tipX,tipY);bell.position.set(.846+tipX,.724+tipY,-.079);
      bell.rotation.z=.12*Math.sin(p.time*3.1)-.51*drag;
      bell.rotation.x=.079*Math.cos(p.time*3.4)+.16*lift;
      rightTail.rotation.set(.07*Math.sin(p.time*2.2)+lift*.34,-.21+.18*Math.cos(p.time*2.5)+drag*.46,
        .084*Math.sin(p.time*2.85)-.23*lift+.23*p.squat);
      fork.rotation.z=.136*Math.sin(p.time*2.85-.76)-.32*lift;
      stole.rotation.z=.023*Math.sin(p.time*4.1)+.09*drag;
      for(const {shoulder,hip,paw,sign} of limbs){
        const forward=sign*(p.turn<0?-1:1),motion=p.reach*(1-.56*p.squat);
        const bounce=Math.sin(p.time*3.1+sign*.92);
        shoulder.rotation.set(-.17*p.blow-.28*motion,
          -sign*(.10+.46*p.blow+.26*p.squat)+sign*(forward>0?-.29:.43)*motion,
          sign*(.085+.087*bounce+.30*p.notice*(1+sign*p.lx)*.5+.28*p.squat+(forward>0?.54:-.51)*motion+.13*p.grin),'ZXY');
        paw.rotation.z=.17*bounce+.26*motion;
        hip.rotation.set((forward>0?-.74:.51)*motion+.19*p.squat,sign*.12,sign*(.055+.25*p.squat));
      }
    }
    const emit=new T.Vector3();let lost=false;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
    canvas.addEventListener('webglcontextrestored',()=>{lost=false;elapsed=null});
    return {kind:'webgl',renderer,model,scene,camera,
      draw(ctx,raw={}){
        if(lost){globalThis.InkPuppet.draw(ctx,raw,theme);return}
        pose(read(raw));renderer.render(scene,camera);ctx.drawImage(canvas,-extent,-extent,2*extent,2*extent);
      },
      mouth(raw={}){
        if(lost)return globalThis.InkPuppet.mouth(raw);
        const p=read(raw);spine(p);
        const lon=.032*p.grin+.040*p.lx,center=mix(-.128,-.114,p.blow);
        const y=center+(.020+.10*p.blow-.071-.037*p.grin-.03*p.blow)*.5;
        emit.fromArray(hoodPoint(lon,y));emit.z+=.018;head.localToWorld(emit);emit.project(camera);
        return {x:extent*emit.x,y:-extent*emit.y};
      },
      dispose(){
        const geometries=new Set(),materials=new Set();
        scene.traverse(n=>{if(n.isMesh){geometries.add(n.geometry);materials.add(n.material)}});
        geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer.dispose();
      }
    };
  }
  function create(theme=InkEditions.editions.fire){
    try{return createWebGL(globalThis.THREE,document.createElement('canvas'),theme)}
    catch(error){const puppet=globalThis.InkPuppet;if(!puppet)throw error;
      return {kind:'canvas2d',model:null,scene:null,camera:null,renderer:null,reason:String(error),draw:puppet.draw,mouth:puppet.mouth,dispose(){}};
    }
  }
  globalThis.InkRig=Object.freeze({create});
})();

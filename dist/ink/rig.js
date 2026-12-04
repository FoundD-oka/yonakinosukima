// The gel, eyes and mouth live on a closed three-dimensional surface.
// The flame is a small volume integrated front-to-back above its wick.
(() => {
  'use strict';
  const extent = 1.57;
  const pi = Math.PI;
  const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
  const input = (p, key) => Number.isFinite(p[key]) ? p[key] : 0;

  function surface(lon, lat, offset = 0) {
    const h = Math.sin(lat), ring = Math.pow(Math.max(0, Math.cos(lat)), .86);
    const foot = Math.pow((1 - h) * .5, 2);
    const lobes = 1 + .039 * foot * Math.cos(3 * lon + .74);
    const width = (.862 - .235 * h) * ring * lobes;
    const top = Math.pow((h + 1) * .5, 3);
    return [
      (width + offset * ring) * Math.sin(lon) + .052 * top,
      -.145 + .769 * h + offset * h,
      (.845 * width + offset * ring) * Math.cos(lon) - .032 * top
    ];
  }

  function shellGeometry(T) {
    const cols = 80, rows = 48, pos = [], normals = [], index = [];
    const tangent = new T.Vector3(), up = new T.Vector3();
    for (let j = 0; j <= rows; j++) {
      const lat = pi * (j / rows - .5);
      for (let i = 0; i <= cols; i++) {
        const lon = 2 * pi * i / cols;
        pos.push(...surface(lon, lat));
        if (j === 0 || j === rows) normals.push(0, j ? 1 : -1, 0);
        else {
          const a = surface(lon + .002, lat), b = surface(lon - .002, lat);
          const c = surface(lon, lat + .002), d = surface(lon, lat - .002);
          tangent.set(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
          up.set(c[0]-d[0], c[1]-d[1], c[2]-d[2]);
          tangent.cross(up).normalize().toArray(normals, normals.length);
        }
        if (i < cols && j < rows) {
          const k = j * (cols + 1) + i;
          if (j > 0) index.push(k, k + 1, k + cols + 1);
          if (j < rows - 1) index.push(k + 1, k + cols + 2, k + cols + 1);
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geo.setIndex(index);
    return geo;
  }

  const gelVertex = `
    varying vec3 nView; varying vec3 place; varying vec3 eyePlace;
    void main() {
      place = position; nView = normalMatrix * normal;
      vec4 mv = modelViewMatrix * vec4(position, 1.); eyePlace = mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const gelFragment = `
    varying vec3 nView; varying vec3 place; varying vec3 eyePlace;
    uniform float clock; uniform float warmth;
    float gaussian(vec2 p,vec2 r){return exp(-dot(p/r,p/r));}
    float bubble(vec2 p, vec2 centre, float radius){
      vec2 d = (p-centre)/radius; float dist = length(d);
      float rim = exp(-pow((dist-.85)*4.4,2.));
      float pinpoint=gaussian(d-vec2(-.28,.43),vec2(.33));
      return rim*(.24+.20*max(0.,-d.y)) + .62*pinpoint;
    }
    void main() {
      vec3 n=normalize(nView);
      float depth=clamp(n.z,0.,1.);
      vec2 p=eyePlace.xy;
      float diffuse=clamp(dot(n, normalize(vec3(-.55,.73,.55))),-1.,1.);
      float edge=pow(1.-depth,1.22);
      vec3 col=mix(vec3(.89,.276,.155),vec3(1.,.69,.36),.55+.43*diffuse);
      vec2 glass = p + n.xy*.20;
      float core=gaussian(glass-vec2(.038*sin(clock*1.95),-.36),vec2(.61,.42));
      float tongue=gaussian(glass-vec2(.07+.09*sin(4.*glass.y-clock*2.),-.18),vec2(.24,.39));
      col=mix(col,vec3(1.,.872,.393),min(.96,.81*core+.34*tongue+.13*warmth));
      // Inside the belly, refraction softens two tips of the molten ember.
      float level=(glass.y+.82)/.64;
      float flameX=.048*sin(clock*1.76+level*3.)+.05*level;
      float w=.33*pow(max(0.,1.-abs(2.*level-1.)),.50)*(1.-.53*clamp(level,0.,1.));
      float inner=(1.-smoothstep(w*.44,w+.072,abs(glass.x-flameX)))*smoothstep(.02,.21,level)*(1.-smoothstep(.76,1.,level));
      float split=gaussian(glass-vec2(-.144+.025*sin(clock*2.3),-.46),vec2(.125,.20));
      col=mix(col,vec3(1.,.905,.515),(.46*inner+.20*split)*depth);
      float wickLight=gaussian(p-vec2(.035,.495),vec2(.27,.22));
      col=mix(col,vec3(1.,.793,.396),wickLight*.58);
      col=mix(col,vec3(.72,.20,.143),edge*.69);
      float footlight=exp(-pow((n.y+.82)*5.4,2.))*(1.-smoothstep(.01,.54,n.y));
      col += vec3(.145,.177,.03)*footlight*(.28+.72*depth);
      // A rectangular studio reflection changes curvature with the gel's normal.
      vec2 d=n.xy-vec2(-.48,.57);
      vec2 sw=vec2(d.x*.78+d.y*.625,-d.x*.625+d.y*.78);
      float strip=exp(-pow(abs(sw.x)/.105,3.4)-pow(abs(sw.y)/.285,3.0))*smoothstep(.23,.50,depth);
      float halo=gaussian(sw,vec2(.24,.37))*.18;
      float glint=gaussian(n.xy-vec2(-.73,.21),vec2(.047,.08))*.72;
      float rim=gaussian(n.xy-vec2(.77,.27),vec2(.094,.24))*.37;
      col=mix(col,vec3(1.,.97,.818),clamp(strip*.91+halo+glint+rim,0.,1.));
      // The cheek pigments turn with the face; the small air inclusions are
      // optically offset from the shell by the surface normal.
      float flush=gaussian(vec2(abs(place.x)-.55,place.y+.29),vec2(.145,.072))*smoothstep(.30,.51,place.z);
      col=mix(col,vec3(.99,.33,.277),flush*.73);
      vec2 q=vec2(place.x,place.y)+n.xy*.105;
      float bubbles=bubble(q,vec2(-.53,-.42),.045)+bubble(q,vec2(.58,.035),.038)
            +bubble(q,vec2(.46,-.515),.030)+bubble(q,vec2(-.46,.12),.023);
      col=mix(col,vec3(1.,.9,.57),clamp(bubbles*depth*.73,0.,.8));
      gl_FragColor=vec4(col,.974-.12*edge);
    }`;

  const plumeVertex = `
    varying vec2 at;
    void main(){at=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `;
  const plumeFragment = `
    varying vec2 at; uniform float clock, lean, lift, warmth;
    void main(){
      float height=.79+lift+.14*warmth+.037*sin(5.6*clock)+.017*sin(10.7*clock+.8);
      float u=(at.y-.45)/height;
      if(u<0.||u>1.01)discard;
      float bend=lean*u*u + .105*u*u + .077*u*sin(5.4*u-3.9*clock+.3)
                       +.034*u*sin(9.8*u-6.*clock);
      float width=(.13+.16*sin(3.14*pow(u,.68)))*pow(max(0.,1.-u),.66);
      float sideU=(u-.07)/(.60+.09*sin(3.3*clock));
      float sideWidth=.12*pow(max(0.,1.-sideU),.88);
      float sideX=bend+.105+.18*sideU+.035*sin(sideU*5.-clock*4.);
      float light=0.,alpha=0.;
      for(int i=0;i<17;i++){
        float z=(float(i)+.5)/17.*.60-.30;
        float radial=length(vec2(at.x-bend,z*1.16));
        float tongue=(1.-smoothstep(width*.10,width,radial));
        float little=1.-smoothstep(sideWidth*.10,max(.002,sideWidth),length(vec2(at.x-sideX,z*1.14+.035)));
        little*=smoothstep(.01,.17,sideU)*(1.-smoothstep(.86,1.,sideU));
        float density=max(tongue,little*.91);
        float optical=1.-exp(-.39*density);
        light+=(1.-alpha)*optical*(density*.74+(1.-u)*.30);
        alpha+=(1.-alpha)*optical;
      }
      if(alpha<.005)discard;
      float temp=light/max(alpha,.001);
      vec3 color=mix(vec3(.996,.28,.08),vec3(1.,.654,.115),smoothstep(.19,.56,temp));
      color=mix(color,vec3(1.,.958,.653),smoothstep(.54,.88,temp+.045*warmth));
      gl_FragColor=vec4(color,alpha);
    }`;

  const enamelVertex = `
    varying vec3 n; void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `;
  function eyeMaterial(T) {
    return new T.ShaderMaterial({vertexShader:enamelVertex,fragmentShader:`
      varying vec3 n;void main(){
        vec3 v=normalize(n);
        float iris=pow(max(0.,-v.y),1.8);
        vec3 c=mix(vec3(.153,.072,.09),vec3(.535,.224,.135),iris*.89);
        gl_FragColor=vec4(c,1.);
      }`});
  }
  function flat(T, r, g, b) {
    return new T.ShaderMaterial({side:T.DoubleSide, vertexShader:`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`void main(){gl_FragColor=vec4(${r},${g},${b},1.);}`});
  }
  function mouthShape(p, u, v, offset) {
    const x=2*u-1, round=Math.sqrt(Math.max(0,1-x*x)), b=p.blow;
    const mid=-.182+(.085+.041*p.grin)*x*x*(1-b);
    const span=(.029+.043*p.grin+.147*b)*round;
    return surface(x*(.169+.038*p.grin-.066*b)+.018*p.lx, mid+span*(2*v-1), offset);
  }
  function mouthMesh(T, group, material, tongue) {
    const rows=5, cols=30, geo=new T.BufferGeometry(), indices=[];
    const pos=new T.BufferAttribute(new Float32Array((rows+1)*(cols+1)*3),3).setUsage(T.DynamicDrawUsage);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const k=j*(cols+1)+i;
      indices.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);
    }
    geo.setAttribute('position',pos);geo.setIndex(indices);
    const mesh=new T.Mesh(geo,material);mesh.name=tongue?'Lower lip':'Smile';mesh.frustumCulled=false;group.add(mesh);
    return p=>{
      let k=0;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=i/cols;
        // A small warm reflection at the bottom of the hollow mouth.
        const v=tongue ? .096+(j/rows)*.28*Math.sin(pi*u):j/rows;
        const a=mouthShape(p,tongue ? .16+.68*u : u,v,tongue ? .014 : .010);
        pos.setXYZ(k++,a[0],a[1],a[2]);
      }
      pos.needsUpdate=true;
    };
  }

  function readPose(raw) {
    const turn=clamp(input(raw,'turn'),-1,1), back=clamp(input(raw,'back'));
    return {yaw:turn*1.00+(turn<0?-1:1)*back*(pi-Math.abs(turn)),
      phase:input(raw,'phase'),lx:clamp(input(raw,'lookX'),-1,1),ly:clamp(input(raw,'lookY'),-1,1),
      crouch:clamp(input(raw,'crouch')),blow:clamp(input(raw,'blow')),grin:clamp(input(raw,'grin')),
      blink:clamp(input(raw,'blink')),effort:clamp(input(raw,'effort')),
      heat:clamp(input(raw,'heat')*.71+input(raw,'charge')*.29),
      vx:input(raw,'localVx'),vy:input(raw,'localVy')};
  }
  function webGL(T, canvas) {
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
    renderer.setPixelRatio(1);renderer.setSize(320,320,false);renderer.setClearColor(0,0);
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-extent,extent,extent,-extent,.1,12);
    camera.position.z=4;camera.updateMatrixWorld();
    const model=new T.Group(), face=new T.Group();model.name='Fire slime';face.name='Amber jelly';
    model.add(face);scene.add(model);
    const gel=new T.ShaderMaterial({transparent:true,depthWrite:true,
      uniforms:{clock:{value:0},warmth:{value:0}},vertexShader:gelVertex,fragmentShader:gelFragment});
    const skin=new T.Mesh(shellGeometry(T),gel);skin.name='Gel with submerged ember';skin.renderOrder=1;face.add(skin);
    const globe=new T.SphereGeometry(1,30,22),brown=eyeMaterial(T),ivory=flat(T,'1.0','.966','.841');
    const makeEye=side=>{
      const pivot=new T.Group(),lid=new T.Group();
      pivot.name=side<0?'Left eye':'Right eye';face.add(pivot);pivot.add(lid);
      const orb=new T.Mesh(globe,brown),spark=new T.Mesh(globe,ivory);
      orb.scale.set(.105,.148,.063);spark.scale.set(.032,.037,.014);spark.position.set(-.032,.052,.055);
      lid.add(orb,spark);
      return p=>{
        const lon=side*.445+p.lx*.049, lat=.014-p.ly*.045;
        const facing=Math.cos(p.yaw+lon);
        pivot.visible=facing>.06;
        if(!pivot.visible)return;
        const edge=clamp((facing-.06)/.30);
        pivot.position.fromArray(surface(lon,lat,.023-.045*(1-edge)));
        pivot.rotation.set(.17,lon,side*.055,'YXZ');
        const open=Math.max(.070,1-.965*p.blink-.09*p.effort);
        lid.scale.set(1+(1-open)*.13,open,.22+.78*edge);
      };
    };
    const eyes=[makeEye(-1),makeEye(1)];
    const smile=mouthMesh(T,face,flat(T,'.271','.089','.104'),false);
    const lip=mouthMesh(T,face,flat(T,'.931','.367','.306'),true);
    const fire=new T.ShaderMaterial({transparent:true,depthWrite:false,
      uniforms:{clock:{value:0},warmth:{value:0},lift:{value:0},lean:{value:0}},
      vertexShader:plumeVertex,fragmentShader:plumeFragment});
    const fireGeo=new T.PlaneGeometry(2.55,1.4);fireGeo.translate(.035,.93,0);
    const crown=new T.Mesh(fireGeo,fire);crown.name='Living flame';crown.renderOrder=2;model.add(crown);
    function bodyPose(p){
      const sy=1-.118*p.crouch+.016*Math.sin(p.phase*3.2),sx=1+.073*p.crouch+.047*p.blow;
      model.scale.set(sx,sy,1+.069*p.blow);
      model.position.y=.914*(sy-1);
      face.rotation.set(.075*p.ly-.04*p.crouch,p.yaw,0,'YXZ');
    }
    let lastTime=null,lean=0,vertical=0;
    function pose(p){
      bodyPose(p);eyes.forEach(fn=>fn(p));smile(p);lip(p);
      gel.uniforms.clock.value=fire.uniforms.clock.value=p.phase;
      gel.uniforms.warmth.value=fire.uniforms.warmth.value=p.heat;
      // A first-order lag keeps the tip moving briefly after a change in velocity.
      const dt=(lastTime===null || p.phase<lastTime) ? .2 : Math.min(.2,p.phase-lastTime);
      if(lastTime!==null&&p.phase<lastTime){lean=0;vertical=0}
      const response=1-Math.exp(-dt*11);
      lean+=(-clamp(p.vx*.043,-.54,.54)-lean)*response;
      vertical+=(clamp(p.vy*.014,-.16,.17)-vertical)*response;
      fire.uniforms.lean.value=lean;fire.uniforms.lift.value=vertical;lastTime=p.phase;
    }
    const emit=new T.Vector3();let lost=false;
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true});
    canvas.addEventListener('webglcontextrestored',()=>{lost=false;lastTime=null});
    return {kind:'webgl',renderer,scene,camera,model,
      draw(ctx,raw={}){
        if(lost){globalThis.InkPuppet.draw(ctx,raw);return}
        pose(readPose(raw));renderer.render(scene,camera);ctx.drawImage(canvas,-extent,-extent,2*extent,2*extent);
      },
      mouth(raw={}){
        if(lost)return globalThis.InkPuppet.mouth(raw);
        const p=readPose(raw);bodyPose(p);
        emit.fromArray(mouthShape(p,.5,.5,.032));face.localToWorld(emit);emit.project(camera);
        return {x:emit.x*extent,y:-emit.y*extent};
      },
      dispose(){
        const geometries=new Set(),materials=new Set();
        scene.traverse(node=>{if(node.isMesh){geometries.add(node.geometry);materials.add(node.material)}});
        geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer.dispose();
      }
    };
  }
  function create(){
    try{return webGL(globalThis.THREE,document.createElement('canvas'))}
    catch(err){
      const puppet=globalThis.InkPuppet;
      if(!puppet)throw err;
      return {kind:'canvas2d',model:null,scene:null,camera:null,renderer:null,reason:String(err),draw:puppet.draw,mouth:puppet.mouth,dispose(){}};
    }
  }
  globalThis.InkRig=Object.freeze({create});
})();

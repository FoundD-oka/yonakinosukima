// Glass and gel use the same normal-indexed light field in both renderers.
// Coordinates in the maps increase from the lower-left, as in the shaders.
function createGelOptics(T) {
  const clamp=x=>Math.max(0,Math.min(1,x));
  function map(size,paint){
    const data=new Uint8Array(size*size*4);
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const color=paint((i+.5)/size,(j+.5)/size);
      const p=(j*size+i)*4;
      for(let k=0;k<4;k++)data[p+k]=Math.round(255*clamp(color[k]));
    }
    const texture=new T.DataTexture(data,size,size);
    texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
    return {data,size,texture};
  }
  function highlight(rx,ry,rz,lx,ly,lz,width){
    const d=1-(rx*lx+ry*ly+rz*lz)/Math.hypot(lx,ly,lz);
    return Math.exp(-Math.max(0,d)/width);
  }
  const optical=map(224,(u,v)=>{
    let nx=2*u-1,ny=2*v-1;
    const rr=nx*nx+ny*ny;
    if(rr>=.9999){const f=.9999/Math.sqrt(rr);nx*=f;ny*=f;}
    const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    const rx=2*nx*nz,ry=2*ny*nz,rz=2*nz*nz-1;
    // Long bright openings between leaves break up the reflection. The small
    // high-luminance patches ride over the broad sky reflection on a moving gel.
    const crown=highlight(rx,ry,rz,-.46,.77,.42,.13);
    const streak=highlight(rx,ry,rz,-.34,.77,.31,.010);
    const pin=highlight(rx,ry,rz,-.49,.71,.39,.0018);
    const edge=highlight(rx,ry,rz,.75,.47,-.47,.035);
    const dapple=.68+.25*Math.sin(rx*12+rz*5+.9*Math.sin(ry*19))+.11*Math.sin(rx*35-ry*16);
    const horizon=Math.exp(-(((ry+.26+.07*Math.sin(rx*7))/.26)**2));
    const sky=clamp(.46+.53*ry);
    const fresnel=.028+.94*(1-nz)**4;
    const spec=clamp(crown*(.26+.23*dapple)+streak*.70+pin*1.45+edge*.52);
    const env=[.24+.47*sky+.20*crown,.32+.51*sky+.12*crown,.26+.50*sky];
    // Optical depth in the thick centre attenuates red first. Rim and floor
    // light transmit through the shorter path near the edge of the water drop.
    const thick=nz*(1.08-.14*ny);
    const trans=[Math.exp(-1.68*thick),Math.exp(-.67*thick),Math.exp(-.83*thick)];
    const soft=clamp(.52-.22*nx+.40*ny+.09*nz);
    const rim=(1-nz)**1.5;
    const caustic=highlight(nx,ny,nz,.34,-.77,.49,.072);
    const colors=trans.map((t,i)=>{
      const scatter=[.135,.31,.275][i]*(.40+.60*soft);
      const light=[.57,.73,.70][i]*(.69+.31*soft)*t+scatter+rim*[.11,.34,.25][i]+caustic*[.12,.24,.12][i];
      return light*(1-fresnel)+env[i]*fresnel-horizon*(.06+.09*fresnel)+spec*[1,.99,.93][i];
    });
    return [...colors,clamp(.47-.16*nz)];
  });
  const bubbles=[
    [-.54,.10,.048],[-.465,.18,.019],[.58,-.04,.027],[.65,.075,.038],[.49,.22,.017],
    [-.59,-.33,.022],[-.46,-.43,.032],[.49,-.45,.024],[.18,.40,.026],[.24,.49,.014],[.075,.13,.019],[-.33,.25,.015]
  ];
  const detail=map(256,(u,v)=>{
    const x=2*u-1,y=2*v-1;
    const cheek=clamp(Math.exp(-(((Math.abs(x)-.426)/.107)**2)-((y+.235)/.069)**2)*.9);
    let dark=0,light=0;
    for(const [cx,cy,r] of bubbles){
      if(Math.abs(x-cx)>r*1.3||Math.abs(y-cy)>r*1.3)continue;
      const bx=(x-cx)/r,by=(y-cy)/r,d=Math.hypot(bx,by);
      const ring=Math.exp(-(((d-.80)/.21)**2));
      dark=Math.max(dark,ring*(.37+.29*by)+.13*Math.exp(-d*d*2));
      light=Math.max(light,Math.exp(-((bx+.32)**2+(by-.47)**2)/.10)+.45*ring*clamp(-by));
    }
    return [cheek,dark,light,1];
  });
  const uniforms={
    optical:{value:optical.texture},detail:{value:detail.texture},backdrop:{value:optical.texture},
    backed:{value:0},warm:{value:0},fire:{value:0},side:{value:0},grade:{value:0},tint:{value:new T.Vector3(1,.62,.36)},
    field:{value:new T.Vector4(.5,.5,.1,.1)},cover:{value:new T.Vector2(1,1)}
  };
  const skin=new T.ShaderMaterial({uniforms,vertexShader:`
    attribute vec3 restPoint;
    varying vec3 N; varying vec3 rest; varying vec2 offset;
    void main(){
      N=normalMatrix*normal; rest=restPoint;
      vec4 m=modelViewMatrix*vec4(position,1.0);
      offset=m.xy; gl_Position=projectionMatrix*m;
    }`,fragmentShader:`
    uniform sampler2D optical,detail,backdrop;
    uniform vec4 field; uniform vec2 cover;
    uniform float backed,warm,fire,side,grade; uniform vec3 tint;
    varying vec3 N; varying vec3 rest; varying vec2 offset;
    void main(){
      vec3 n=normalize(N);
      vec4 shell=texture2D(optical,.5+.5*n.xy);
      vec3 subsurface=texture2D(detail,.5+.5*rest.xy).rgb*smoothstep(.10,.45,rest.z);
      vec2 uv=field.xy+vec2(offset.x,-offset.y)*field.zw*.96;
      uv+=vec2(-n.x,n.y)*field.zw*(.56+.45*n.z);
      uv=.5+(uv-.5)*cover;
      vec3 ground=texture2D(backdrop,clamp(uv,.001,.999)).rgb;
      vec3 ray=reflect(vec3(0.,0.,-1.),n);
      vec2 environment=vec2(.5+.40*ray.x+.07*ray.z,.40-.37*ray.y);
      vec3 reflection=texture2D(backdrop,clamp(environment,.001,.999)).rgb;
      vec3 c=shell.rgb;
      float boundary=pow(1.-clamp(n.z,0.,1.),2.);
      c+=(ground-vec3(.34,.36,.30))*shell.a*backed;
      c+=(reflection-vec3(.34,.36,.30))*(.095+.45*boundary+.14*max(n.y,0.))*backed;
      float lip=(rest.y+.57)/.105;
      float meniscus=exp(-lip*lip)*smoothstep(.15,.93,n.z);
      c+=vec3(.035,.095,.077)*meniscus;
      float hot=warm*(.24+.76*n.z)*(1.-.36*max(0.,rest.y));
      float lum=dot(c,vec3(.22,.65,.13));
      c=mix(c,tint*(.23+.80*lum)+c*.15,hot);
      c=mix(c,vec3(.98,.51,.47),.56*subsurface.r);
      c*=1.-.38*subsurface.g;
      c=mix(c,vec3(.96,1.,.91),subsurface.b*.79);
      float facing=clamp(.34+.59*side*n.x+.23*n.z-.10*n.y,0.,1.);
      float spill=fire*facing*facing;
      c=mix(c,tint*.88+c*.24,spill*.87);
      c+=grade*pow(1.-clamp(n.z,0.,1.),2.)*vec3(.05,.15,.18);
      gl_FragColor=vec4(c,1.);
    }`});
  const forms=[0,0,.045,.32,.48,.78];
  let image=null,plate=null;
  function update(pose){
    const level=pose.power||0,b=pose.underlay;
    uniforms.warm.value=forms[level];uniforms.fire.value=pose.firelight||0;
    if(pose.elementTint)uniforms.tint.value.fromArray(pose.elementTint);else uniforms.tint.value.set(1,.62,.36);
    uniforms.side.value=pose.fireSide||0;uniforms.grade.value=Math.max(0,(level-2)/3);
    if(b)uniforms.field.value.set(b.x,b.y,b.spanX,b.spanY);
    const picture=typeof window!=='undefined'&&window.sukimaGlade;
    if(picture&&picture!==image&&(picture.naturalWidth||picture.width)>0){
      const c=document.createElement('canvas');
      c.width=256;c.height=Math.max(24,Math.round(256*(picture.naturalHeight||picture.height)/(picture.naturalWidth||picture.width)));
      const g=c.getContext('2d');g.drawImage(picture,0,0,c.width,c.height);
      plate={data:g.getImageData(0,0,c.width,c.height).data,w:c.width,h:c.height};
      const tex=new T.DataTexture(plate.data,c.width,c.height);
      // Row zero of the optical backplate is the top of the photograph.
      tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
      uniforms.backdrop.value=tex;uniforms.backed.value=1;image=picture;
    }
    if(plate&&b){
      const aspect=(picture.naturalWidth||picture.width)/(picture.naturalHeight||picture.height);
      uniforms.cover.value.set(Math.min(1,b.aspect/aspect),Math.min(1,aspect/b.aspect));
    }
  }
  function index(map,x,y){
    const s=map.size;
    return 4*(Math.min(s-1,Math.max(0,Math.floor((.5+.5*y)*s)))*s+
             Math.min(s-1,Math.max(0,Math.floor((.5+.5*x)*s))));
  }
  const out=new Float32Array(3);
  function sample(nx,ny,nz,x,y,rx,ry,rz){
    const o=index(optical,nx,ny),d=index(detail,rx,ry),p=optical.data,features=detail.data;
    let r=p[o],g=p[o+1],b=p[o+2];
    if(plate){
      const f=uniforms.field.value,c=uniforms.cover.value;
      const u=.5+(f.x+(x*.96-nx*(.56+.45*nz))*f.z-.5)*c.x;
      const v=.5+(f.y+(-y*.96+ny*(.56+.45*nz))*f.w-.5)*c.y;
      const j=4*(Math.min(plate.h-1,Math.floor(clamp(v)*plate.h))*plate.w+Math.min(plate.w-1,Math.floor(clamp(u)*plate.w)));
      const a=p[o+3]/255;r+=(plate.data[j]-87)*a;g+=(plate.data[j+1]-92)*a;b+=(plate.data[j+2]-77)*a;
      const envX=.5+.80*nx*nz+.07*(2*nz*nz-1),envY=.40-.74*ny*nz;
      const k=4*(Math.min(plate.h-1,Math.floor(clamp(envY)*plate.h))*plate.w+Math.min(plate.w-1,Math.floor(clamp(envX)*plate.w)));
      const weight=.095+.45*(1-clamp(nz))**2+.14*Math.max(ny,0);
      r+=(plate.data[k]-87)*weight;g+=(plate.data[k+1]-92)*weight;b+=(plate.data[k+2]-77)*weight;
    }
    const meniscus=Math.exp(-(((ry+.57)/.105)**2))*clamp((nz-.15)/.78);
    r+=9*meniscus;g+=24*meniscus;b+=20*meniscus;
    const warm=uniforms.warm.value*(.24+.76*nz)*(1-.36*Math.max(0,ry));
    const tint=uniforms.tint.value,light=.23*255+.80*(r*.22+g*.65+b*.13);
    r+=(tint.x*light-r*.85)*warm;g+=(tint.y*light-g*.85)*warm;b+=(tint.z*light-b*.85)*warm;
    let front=clamp((rz-.10)/.35); front=front*front*(3-2*front);
    const blush=features[d]/255*.56*front,shade=1-features[d+1]/255*.38*front,glint=features[d+2]/255*.79*front;
    r=(r+(250-r)*blush)*shade;g=(g+(130-g)*blush)*shade;b=(b+(120-b)*blush)*shade;
    r+=(245-r)*glint;g+=(255-g)*glint;b+=(232-b)*glint;
    const lit=clamp(.34+.59*uniforms.side.value*nx+.23*nz-.10*ny);
    const spill=uniforms.fire.value*lit*lit*.87;
    r+=(224.4*tint.x-r*.76)*spill;g+=(224.4*tint.y-g*.76)*spill;b+=(224.4*tint.z-b*.76)*spill;
    const rim=uniforms.grade.value*(1-clamp(nz))**2;
    out[0]=r+13*rim;out[1]=g+38*rim;out[2]=b+46*rim;return out;
  }
  return {skin,update,sample};
}

// Both painters share this single, deformable droplet and its surface markings.
function createCharacterPainter() {
  THREE.ColorManagement.legacyMode=false;
  const size=240,gpuSize=400;
  let view=1.66;
  const surface=document.createElement('canvas');
  surface.width=surface.height=gpuSize;
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-view,view,view,-view,.1,12);
  camera.position.z=5;
  const body=new THREE.Group(),turn=new THREE.Group(),torso=new THREE.Group();
  scene.add(body);body.add(turn);turn.add(torso);
  const meshes=[], softParts=[];
  const optics=createGelOptics(THREE),skin=optics.skin;
  function paint(color,roughness=.28){
    const mat=new THREE.MeshPhysicalMaterial({color,roughness,clearcoat:1,clearcoatRoughness:.11});
    mat.userData.display=[(color>>16)&255,(color>>8)&255,color&255];return mat;
  }
  const ink=paint(0x1b211c,.13),iris=paint(0x4e4332,.18),froth=paint(0xfbf9de,.18);
  const bubble=paint(0x8dd2b5,.08),mouthPink=paint(0xbf776d,.34);
  function mesh(parent,geo,material){
    const m=new THREE.Mesh(geo,material);parent.add(m);meshes.push(m);return m;
  }
  function joint(parent,x,y,z){
    const j=new THREE.Group();j.position.set(x,y,z);parent.add(j);return j;
  }
  const ball=new THREE.SphereGeometry(1,28,16);
  function oval(parent,x,y,z,rx,ry,rz,material){
    const m=mesh(parent,ball,material);m.position.set(x,y,z);m.scale.set(rx,ry,rz);return m;
  }
  // The broad scalloped base narrows into a rounded, off-centre curl.
  const bottom=-.72,top=.86;
  const outline=new THREE.SplineCurve([
    [0,bottom],[.34,-.695],[.63,-.60],[.80,-.45],[.85,-.26],[.83,-.06],
    [.76,.13],[.63,.31],[.46,.43],[.28,.53],[.17,.635],[.108,.739],[.076,.814],[.043,.852],[0,top]
  ].map(([x,y])=>new THREE.Vector2(x,y))).getPoints(52);
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const curl=y=>.39*smooth((y-.13)/.86)-.062*Math.exp(-((y-.31)**2)/.046);
  function radiusAt(y){
    if(y<=bottom||y>=top)return 0;
    const i=outline.findIndex(p=>p.y>=y),a=outline[i-1],b=outline[i];
    return a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);
  }
  function surfacePoint(angle,y,radius=radiusAt(y)){
    const skirt=Math.exp(-((y+.48)**2)/.064);
    const lobe=radius*(1+.042*skirt*Math.cos(angle*4+.38));
    return [curl(y)+Math.sin(angle)*lobe,y,Math.cos(angle)*lobe*.84];
  }
  function gelGeometry(){
    const seg=56,pos=[0,bottom,0],tri=[];
    for(const row of outline.slice(1,-1)){
      for(let j=0;j<seg;j++){
        pos.push(...surfacePoint(j/seg*Math.PI*2,row.y,row.x));
      }
    }
    const pole=pos.length/3,last=pole-seg;
    pos.push(curl(top),top,0);
    for(let j=0;j<seg;j++){
      const k=(j+1)%seg;
      tri.push(0,1+k,1+j,last+j,last+k,pole);
      for(let start=1;start<last;start+=seg){
        tri.push(start+j,start+k,start+seg+j,start+k,start+seg+k,start+seg+j);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('restPoint',new THREE.Float32BufferAttribute(pos.slice(),3));
    g.setIndex(tri);g.computeVertexNormals();return g;
  }
  const hull=mesh(torso,gelGeometry(),skin);
  // These vertical weights also attach the facial features to the same gel surface.
  const span=top-bottom;
  const heightAt=y=>Math.max(0,Math.min(1,(y-bottom)/span));
  function flexible(g){
    const pos=g.attributes.position,norm=g.attributes.normal,weights=new Float32Array(pos.count);
    for(let j=0;j<pos.count;j++)weights[j]=heightAt(pos.getY(j));
    softParts.push({pos,norm,rest:pos.array.slice(),normals:norm.array.slice(),weights});
  }
  flexible(hull.geometry);
  const eyes=[],eyeY=-.10,eyeAngle=.36;
  for(const side of [-1,1]){
    const a=side*eyeAngle,[x,y,z]=surfacePoint(a,eyeY);
    const eye=joint(torso,x,y,z);
    eye.rotation.y=a*.82;eyes.push(eye);
    oval(eye,0,0,.012,.099,.120,.047,iris);
    oval(eye,0,.012,.026,.085,.102,.044,ink);
    oval(eye,-.026,.050,.065,.024,.025,.008,froth);
    oval(eye,.032,-.037,.059,.009,.008,.004,bubble);
  }
  const lips=joint(torso,0,-.256,surfacePoint(0,-.256)[2]);
  const smileCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.063,.009,.024),new THREE.Vector3(-.035,-.019,.034),
    new THREE.Vector3(.005,-.026,.036),new THREE.Vector3(.039,-.017,.032),new THREE.Vector3(.065,.012,.022)
  ]);
  const smile=mesh(lips,new THREE.TubeGeometry(smileCurve,18,.012,8,false),ink);
  const openMouth=joint(lips,0,-.003,.023);
  oval(openMouth,0,0,.005,.053,.044,.026,ink);
  oval(openMouth,.002,-.016,.028,.030,.012,.007,mouthPink);
  const bead=joint(torso,.47,.98,-.015);
  const dew=oval(bead,0,0,0,.068,.075,.063,skin);
  // A free droplet shares the wet surface but has no cheek or bubble markings.
  const dewGeo=dew.geometry.clone(),zero=new Float32Array(dewGeo.attributes.position.count*3);
  dewGeo.setAttribute('restPoint',new THREE.BufferAttribute(zero,3));dew.geometry=dewGeo;
  const light=new THREE.DirectionalLight(0xfff7e7,1.30);
  light.position.set(-2.7,4.5,4);
  const edgeLight=new THREE.DirectionalLight(0xdbfff5,.72);edgeLight.position.set(2,3,-2);
  scene.add(light,edgeLight,new THREE.HemisphereLight(0xfdfff7,0x8ac9c8,1.4));
  let renderer;
  try {
    const context = surface.getContext('webgl2', {alpha:true,antialias:true,premultipliedAlpha:true}) ||
                    surface.getContext('webgl', {alpha:true,antialias:true,premultipliedAlpha:true});
    if (context) {
      renderer = new THREE.WebGLRenderer({canvas:surface, context, alpha:true, antialias:true});
      renderer.setSize(gpuSize,gpuSize,false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.setClearColor(0x000000,0);
    }
  } catch (_) { /* Use the same 3D mesh with the software painter below. */ }

  const soft=document.createElement('canvas');
  soft.width=soft.height=size;
  const ctx=soft.getContext('2d'),pixels=ctx.createImageData(size,size);
  const depthBuffer=new Float32Array(size*size),projected=new WeakMap();
  const normalMatrix=new THREE.Matrix3(),v=new THREE.Vector3(),n=new THREE.Vector3();
  const key=light.position.clone().normalize();
  function triangle(a,b,c,points,gel){
    const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1];
    const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(area>=-.0001)return;
    const left=Math.max(0,Math.floor(Math.min(ax,bx,cx))),right=Math.min(size-1,Math.ceil(Math.max(ax,bx,cx)));
    const top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(size-1,Math.ceil(Math.max(ay,by,cy)));
    const dxA=(by-cy)/area,dyA=(cx-bx)/area,dxB=(cy-ay)/area,dyB=(ax-cx)/area;
    const zC=points[c+2],zA=points[a+2]-zC,zB=points[b+2]-zC;
    const pC=points[c+3],pA=points[a+3]-pC,pB=points[b+3]-pC;
    const qC=points[c+4],qA=points[a+4]-qC,qB=points[b+4]-qC;
    const tC=points[c+5],tA=points[a+5]-tC,tB=points[b+5]-tC;
    const uC=points[c+6],uA=points[a+6]-uC,uB=points[b+6]-uC;
    const vC=points[c+7],vA=points[a+7]-vC,vB=points[b+7]-vC;
    const wC=points[c+8],wA=points[a+8]-wC,wB=points[b+8]-wC;
    for(let y=top;y<=bottom;y++){
      let wa=dxA*(left+.5-cx)+dyA*(y+.5-cy),wb=dxB*(left+.5-cx)+dyB*(y+.5-cy);
      for(let x=left;x<=right;x++,wa+=dxA,wb+=dxB){
        if(wa<0||wb<0||wa+wb>1)continue;
        const pixel=y*size+x,z=zC+wa*zA+wb*zB;
        if(z<=depthBuffer[pixel])continue;
        depthBuffer[pixel]=z;
        let p=pC+wa*pA+wb*pB,q=qC+wa*qA+wb*qB,t=tC+wa*tA+wb*tB;
        if(gel){
          // Reconstruct a normal per sample: glints have soft, curved edges even
          // on a close-up rather than inheriting the tessellation of the hull.
          const inv=1/Math.sqrt(p*p+q*q+t*t||1);
          const rgb=optics.sample(p*inv,q*inv,t*inv,((x+.5)*2/size-1)*view,(1-(y+.5)*2/size)*view,
               uC+wa*uA+wb*uB,vC+wa*vA+wb*vB,wC+wa*wA+wb*wB);
          p=rgb[0];q=rgb[1];t=rgb[2];
        }
        const dst=4*pixel;
        pixels.data[dst]=p;pixels.data[dst+1]=q;pixels.data[dst+2]=t;pixels.data[dst+3]=255;
      }
    }
  }
  function softwareFrame(){
    body.updateMatrixWorld(true);depthBuffer.fill(-Infinity);pixels.data.fill(0);
    for(const mesh of meshes){
      if(!mesh.visible)continue;
      const geo=mesh.geometry,pos=geo.attributes.position,norm=geo.attributes.normal,indices=geo.index.array;
      const gel=mesh.material===skin,rest=geo.attributes.restPoint;
      const albedo=gel?null:mesh.material.userData.display;
      let points=projected.get(mesh);
      if(!points){points=new Float32Array(pos.count*9);projected.set(mesh,points);}
      normalMatrix.getNormalMatrix(mesh.matrixWorld);
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(norm,j).applyNormalMatrix(normalMatrix);
        const i=j*9;points[i]=(1+v.x/view)*size/2;points[i+1]=(1-v.y/view)*size/2;points[i+2]=v.z;
        if(gel){
          points[i+3]=n.x;points[i+4]=n.y;points[i+5]=n.z;
          points[i+6]=rest.getX(j);points[i+7]=rest.getY(j);points[i+8]=rest.getZ(j);
        }else{
          const gain=.56+.47*Math.max(0,n.dot(key));
          const sky=(1-Math.max(0,n.z))**2*Math.max(0,.58+.42*n.y);
          const shine=Math.exp(-((n.x+.32)**2+(n.y-.49)**2)/.014);
          points[i+3]=albedo[0]*gain+sky*26+shine*106;
          points[i+4]=albedo[1]*gain+sky*38+shine*124;
          points[i+5]=albedo[2]*gain+sky*36+shine*119;
        }
      }
      for(let j=0;j<indices.length;j+=3)triangle(9*indices[j],9*indices[j+1],9*indices[j+2],points,gel);
    }
    ctx.putImageData(pixels,0,0);
  }
  let lastFallback=-Infinity;
  const spinAxis=new THREE.Vector3();
  const tipOffset=new THREE.Vector2(),tipVelocity=new THREE.Vector2(),target=new THREE.Vector2();
  const belly=new THREE.Vector2(),bellyVelocity=new THREE.Vector2(),bellyTarget=new THREE.Vector2();
  let lastPaint=-Infinity,crownHeight=1,crownVelocity=0,crownLag=0;
  function spring(offset,velocity,goal,stiffness,damping,dt){
    velocity.x+=((goal.x-offset.x)*stiffness-damping*velocity.x)*dt;
    velocity.y+=((goal.y-offset.y)*stiffness-damping*velocity.y)*dt;
    offset.addScaledVector(velocity,dt);
  }
  // The belly bends first. The narrow end follows on a slower spring and can
  // stretch into a tail while the face stays broad enough to read.
  function warpPoint(out,x,y,z,t,smear){
    const tip=t*t,mid=4*t*(1-t),r=1-.48*smear*t;
    out.set(x*r+tipOffset.x*tip+belly.x*mid, y+smear*(2.55*tip-.17)+crownLag*tip,
            z*r+tipOffset.y*tip+belly.y*mid);
    return out;
  }
  function flexGel(smear){
    for(const {pos,norm,rest,normals,weights} of softParts){
      for(let i=0;i<pos.count;i++){
        const j=3*i,t=weights[i],x=rest[j],z=rest[j+2];
        warpPoint(v,x,rest[j+1],z,t,smear);
        pos.array[j]=v.x;pos.array[j+1]=v.y;pos.array[j+2]=v.z;
        const r=1-.48*smear*t,nx=normals[j]/r,nz=normals[j+2]/r;
        const dx=(-.48*smear*x+2*t*tipOffset.x+4*(1-2*t)*belly.x)/span;
        const dz=(-.48*smear*z+2*t*tipOffset.y+4*(1-2*t)*belly.y)/span;
        norm.array[j]=nx;norm.array[j+1]=(normals[j+1]-dx*nx-dz*nz)/(1+(5.10*smear+2*crownLag)*t/span);norm.array[j+2]=nz;
      }
      pos.needsUpdate=true;norm.needsUpdate=true;
    }
  }
  const flankL=surfacePoint(-1.36,.03),flankR=surfacePoint(1.36,.03);
  function attachPoints(canvas,smear){
    const anchors=canvas.anchors??={mouth:new THREE.Vector3(),crest:new THREE.Vector3(),
      left:new THREE.Vector3(),right:new THREE.Vector3()};
    lips.getWorldPosition(anchors.mouth);bead.getWorldPosition(anchors.crest);
    for(const [anchor,p] of [[anchors.left,flankL],[anchors.right,flankR]]){
      warpPoint(anchor,...p,heightAt(p[1]),smear);torso.localToWorld(anchor);
    }
    canvas.characterView=view;
  }
  return function paintFrame(time,pose){
    const {yaw,pitch,roll,spin,axisX,axisY,axisZ,squash,tuck,reach,look,blink,breath,bend=0,smear=0,ground=0}=pose;
    optics.update(pose);
    spinAxis.set(axisX,axisY,axisZ).normalize();body.quaternion.setFromAxisAngle(spinAxis,spin);
    turn.rotation.set(pitch,yaw,roll,'ZXY');
    const h=Math.max(.46,1-squash+.115*reach-.055*tuck+.035*breath);
    const width=1/Math.sqrt(h);
    // A smear can extend well past the normal sprite. Keep ordinary poses
    // high-resolution while giving the tail enough room on fast frames.
    const nextView=1.66+2.35*smear*Math.max(1,h);
    if(nextView!==view){
      view=nextView;camera.left=camera.bottom=-view;camera.top=camera.right=view;
      camera.updateProjectionMatrix();
    }
    torso.scale.set(width,h,width);torso.position.y=-bottom*(h-1)*ground;
    bellyTarget.set(bend*.70-.13*Math.sin(roll)+.042*breath,.15*tuck-.12*reach);
    target.set(-bend*.71-.29*Math.sin(roll)-look*(.11+.41*squash)+.055*breath,
               .25*reach-.27*tuck+.13*Math.sin(pitch)+.11*Math.sin(spin)*axisX);
    const elapsed=time-lastPaint;
    if(elapsed>.25||elapsed<0){
      crownHeight=h;crownVelocity=0;
      tipOffset.copy(target);belly.copy(bellyTarget);tipVelocity.set(0,0);bellyVelocity.set(0,0);
    }else{
      const steps=Math.max(1,Math.ceil(elapsed*120)),dt=elapsed/steps;
      for(let j=0;j<steps;j++){
        crownVelocity+=((h-crownHeight)*200-crownVelocity*15)*dt;
        crownHeight+=crownVelocity*dt;
        spring(belly,bellyVelocity,bellyTarget,250,17,dt);
        spring(tipOffset,tipVelocity,target,132,10,dt);
      }
    }
    // The crown keeps falling briefly after the base has taken the impact.
    crownLag=Math.max(-.30,Math.min(.30,(crownHeight-h)*.93));
    lastPaint=time;flexGel(smear);
    warpPoint(bead.position,.47,.98+.03*breath+.04*reach,-.015,1,smear);
    bead.position.x+=tipVelocity.x*.031;bead.position.y+=.045*smear-.024*crownVelocity;
    for(let i=0;i<eyes.length;i++){
      const a=(i*2-1)*eyeAngle+.09*look,eye=eyes[i];
      warpPoint(eye.position,...surfacePoint(a,eyeY),heightAt(eyeY),smear);eye.rotation.y=a*.82;
      eye.scale.y=Math.max(.09,(1-.91*blink)*(1-.50*squash+.12*reach));
    }
    warpPoint(lips.position,...surfacePoint(.044*look,-.256),heightAt(-.256),smear);
    const blow=pose.blow||0;
    smile.scale.y=Math.max(.18,1-.81*blow);smile.position.y=.014*blow;
    openMouth.scale.set(.88+.12*blow,.04+.96*blow,1);
    openMouth.visible=blow>.06;
    for(const m of openMouth.children)m.visible=openMouth.visible;
    lips.scale.set(1+.85*squash+.71*blow,Math.max(.40,1-.74*squash+.57*reach)+1.45*blow,1);
    if(renderer&&!renderer.getContext().isContextLost()){renderer.render(scene,camera);attachPoints(surface,smear);return surface;}
    if(time-lastFallback>=1/30-1e-6){softwareFrame();attachPoints(soft,smear);lastFallback=time;}
    return soft;
  };
}

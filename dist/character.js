// Both painters share this single, deformable droplet and its surface markings.
function createCharacterPainter() {
  THREE.ColorManagement.legacyMode=false;
  const size=320,view=1.32;
  const surface=document.createElement('canvas');
  surface.width=surface.height=size;
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-view,view,view,-view,.1,12);
  camera.position.z=5;
  const body=new THREE.Group(),turn=new THREE.Group(),torso=new THREE.Group();
  scene.add(body);body.add(turn);turn.add(torso);
  const meshes=[], softParts=[];
  const paint=(color,roughness=.46)=>new THREE.MeshStandardMaterial({color,roughness});
  const skin=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.35});
  const ink=paint(0x183e46), froth=paint(0xebfff4), blush=paint(0xffbca2);
  const bubble=paint(0xa6f3d7), mouthPink=paint(0xf8a79f);
  const baseColor=new THREE.Color(0x249f9b),midColor=new THREE.Color(0x68dfbd),tipColor=new THREE.Color(0xbef3cb);
  function gelColor(t){
    return t<.46?baseColor.clone().lerp(midColor,t/.46):midColor.clone().lerp(tipColor,(t-.46)/.54);
  }
  function mesh(parent,geo,material){
    const m=new THREE.Mesh(geo,material);parent.add(m);meshes.push(m);return m;
  }
  function joint(parent,x,y,z){
    const j=new THREE.Group();j.position.set(x,y,z);parent.add(j);return j;
  }
  const ball=new THREE.SphereGeometry(1,18,12);
  function oval(parent,x,y,z,rx,ry,rz,material){
    const m=mesh(parent,ball,material);m.position.set(x,y,z);m.scale.set(rx,ry,rz);return m;
  }
  // The broad scalloped base narrows into a rounded, off-centre curl.
  const bottom=-.72,top=.86;
  const outline=new THREE.SplineCurve([
    [0,bottom],[.34,-.695],[.61,-.62],[.79,-.47],[.84,-.25],[.82,-.045],
    [.74,.14],[.60,.31],[.43,.43],[.27,.54],[.16,.66],[.112,.77],[.072,.833],[0,top]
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
    const seg=48,pos=[0,bottom,0],tri=[],colors=[],heights=[0];
    colors.push(...gelColor(0).toArray());
    for(const row of outline.slice(1,-1)){
      const t=(row.y-bottom)/(top-bottom),color=gelColor(t).toArray();
      for(let j=0;j<seg;j++){
        pos.push(...surfacePoint(j/seg*Math.PI*2,row.y,row.x));colors.push(...color);heights.push(t);
      }
    }
    const pole=pos.length/3,last=pole-seg;
    pos.push(curl(top),top,0);colors.push(...gelColor(1).toArray());heights.push(1);
    for(let j=0;j<seg;j++){
      const k=(j+1)%seg;
      tri.push(0,1+k,1+j,last+j,last+k,pole);
      for(let start=1;start<last;start+=seg){
        tri.push(start+j,start+k,start+seg+j,start+k,start+seg+k,start+seg+j);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('gelHeight',new THREE.Float32BufferAttribute(heights,1));
    g.setIndex(tri);g.computeVertexNormals();return g;
  }
  const hull=mesh(torso,gelGeometry(),skin);
  function flexible(g){
    const pos=g.attributes.position,norm=g.attributes.normal,weights=new Float32Array(pos.count*2);
    for(let j=0;j<pos.count;j++){
      const q=Math.max(0,Math.min(1,(pos.getY(j)-.14)/.72));
      weights[2*j]=q*q;weights[2*j+1]=2*q/.72;
    }
    softParts.push({pos,norm,rest:pos.array.slice(),normals:norm.array.slice(),weights});
  }
  flexible(hull.geometry);
  // Sample each curved oval directly on the jelly, with a tiny radial lift.
  // The markings wrap out of sight cleanly when the droplet turns its back.
  function spot(angle,y,width,height,slant,lift,material){
    const pos=[],idx=[];
    function vertex(u,v){
      const yy=y+v*height+slant*u,az=angle+u*width;
      const p=surfacePoint(az,yy);p[0]+=lift*Math.sin(az);p[2]+=lift*Math.cos(az);pos.push(...p);
    }
    vertex(0,0);
    const seg=24,rings=3;
    for(let k=1;k<=rings;k++)for(let i=0;i<seg;i++){
      const a=i/seg*Math.PI*2;vertex(k/rings*Math.cos(a),k/rings*Math.sin(a));
      const j=1+(k-1)*seg+i,next=1+(k-1)*seg+(i+1)%seg;
      if(k===1)idx.push(0,j,next);
      else idx.push(j-seg,j,next,next,next-seg,j-seg);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    mesh(torso,g,material);if(y+height+Math.abs(slant)>.14)flexible(g);
  }
  const eyes=[], eyeY=-.105;
  for(const side of [-1,1]){
    const a=side*.318,[x,y,z]=surfacePoint(a,eyeY);
    const eye=joint(torso,x,y,z);
    eye.rotation.y=a*.8;eyes.push(eye);
    oval(eye,0,0,.016,.058,.082,.034,ink);
    oval(eye,-.013,.029,.046,.014,.017,.006,froth);
    spot(side*.57,-.205,.125,.036,side*.011,.013,blush);
  }
  const lips=joint(torso,0,-.236,surfacePoint(0,-.236)[2]);
  oval(lips,0,0,.012,.050,.040,.026,ink);
  oval(lips,0,-.013,.036,.026,.011,.005,mouthPink);

  // Two soft-box reflections and a few small bubbles identify the sides during a roll.
  spot(-.55,.268,.24,.067,.042,.014,froth);spot(-.91,.175,.060,.034,.008,.012,froth);
  spot(1.45,-.31,.065,.043,.0,.014,bubble);spot(1.62,-.24,.040,.028,.0,.012,froth);
  spot(2.60,-.15,.13,.076,.033,.012,bubble);spot(2.85,-.05,.058,.040,.01,.012,froth);
  const bead=joint(torso,.47,.98,-.015);
  oval(bead,0,0,0,.085,.084,.080,bubble);
  oval(bead,-.022,.026,.066,.020,.014,.009,froth);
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
      renderer.setSize(size,size,false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.setClearColor(0x000000,0);
    }
  } catch (_) { /* Use the same 3D mesh with the software painter below. */ }

  // The software painter uses the same gel gradient and deformed surface as WebGL.
  const soft=document.createElement('canvas');
  soft.width=soft.height=size;
  const ctx=soft.getContext('2d'), pixels=ctx.createImageData(size,size);
  const depthBuffer=new Float32Array(size*size);
  const projected=new WeakMap(), shades=new Map(), normalMatrix=new THREE.Matrix3();
  const v=new THREE.Vector3(), n=new THREE.Vector3();
  const key=light.position.clone().normalize(), rim=edgeLight.position.clone().normalize();
  function palette(material){
    if(!shades.has(material)){
      const bands=material===skin?33:1,table=new Uint8ClampedArray(bands*64*3);
      for(let band=0;band<bands;band++){
        const rgb=(material===skin?gelColor(band/(bands-1)):material.color.clone()).convertLinearToSRGB();
        for(let i=0;i<64;i++){
          const gain=.76+.31*i/63;
          table.set([255*rgb.r*gain,255*rgb.g*gain,255*rgb.b*gain],(band*64+i)*3);
        }
      }
      shades.set(material,table);
    }
    return shades.get(material);
  }
  function triangle(a,b,c,points,colors){
    const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1];
    const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(area>=-.0001)return;
    const left=Math.max(0,Math.floor(Math.min(ax,bx,cx))),right=Math.min(size-1,Math.ceil(Math.max(ax,bx,cx)));
    const top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(size-1,Math.ceil(Math.max(ay,by,cy)));
    const dxA=(by-cy)/area,dyA=(cx-bx)/area,dxB=(cy-ay)/area,dyB=(ax-cx)/area;
    const zC=points[c+2],zA=points[a+2]-zC,zB=points[b+2]-zC;
    const lightC=points[c+3],lightA=points[a+3]-lightC,lightB=points[b+3]-lightC;
    const bandC=points[c+4],bandA=points[a+4]-bandC,bandB=points[b+4]-bandC;
    for(let y=top;y<=bottom;y++){
      let wa=dxA*(left+.5-cx)+dyA*(y+.5-cy), wb=dxB*(left+.5-cx)+dyB*(y+.5-cy);
      for(let x=left;x<=right;x++,wa+=dxA,wb+=dxB){
        if(wa<0||wb<0||wa+wb>1)continue;
        const pixel=y*size+x,z=zC+wa*zA+wb*zB;
        if(z<=depthBuffer[pixel])continue;
        depthBuffer[pixel]=z;
        const band=Math.max(0,Math.min(32,Math.round(bandC+wa*bandA+wb*bandB)));
        const shade=3*64*band+3*Math.max(0,Math.min(63,Math.round(lightC+wa*lightA+wb*lightB)));
        const dst=4*pixel;
        pixels.data[dst]=colors[shade];pixels.data[dst+1]=colors[shade+1];
        pixels.data[dst+2]=colors[shade+2];pixels.data[dst+3]=255;
      }
    }
  }
  function softwareFrame(){
    body.updateMatrixWorld(true);depthBuffer.fill(-Infinity);pixels.data.fill(0);
    for(const mesh of meshes){
      const geo=mesh.geometry,pos=geo.attributes.position,norm=geo.attributes.normal,indices=geo.index.array;
      const colors=palette(mesh.material),heights=geo.attributes.gelHeight;
      let points=projected.get(mesh);
      if(!points){points=new Float32Array(pos.count*5);projected.set(mesh,points);}
      normalMatrix.getNormalMatrix(mesh.matrixWorld);
      for(let j=0;j<pos.count;j++){
        v.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(norm,j).applyNormalMatrix(normalMatrix);
        const i=j*5;points[i]=(1+v.x/view)*size/2;points[i+1]=(1-v.y/view)*size/2;points[i+2]=v.z;
        points[i+4]=heights?32*heights.getX(j):0;
        points[i+3]=63*(.85*Math.max(0,n.dot(key))+.15*Math.max(0,n.dot(rim)));
      }
      for(let j=0;j<indices.length;j+=3)triangle(5*indices[j],5*indices[j+1],5*indices[j+2],points,colors);
    }
    ctx.putImageData(pixels,0,0);
  }
  let lastFallback=-Infinity;
  const spinAxis=new THREE.Vector3();
  const tipOffset=new THREE.Vector2(),tipVelocity=new THREE.Vector2(),target=new THREE.Vector2();
  let lastPaint=-Infinity;
  function bendTip(x,z){
    for(const {pos,norm,rest,normals,weights} of softParts){
      for(let i=0;i<pos.count;i++){
        const j=3*i,w=weights[2*i],slope=weights[2*i+1];
        pos.array[j]=rest[j]+x*w;pos.array[j+2]=rest[j+2]+z*w;
        norm.array[j+1]=normals[j+1]-slope*(x*normals[j]+z*normals[j+2]);
      }
      pos.needsUpdate=true;norm.needsUpdate=true;
    }
  }
  return function paintFrame(time,pose){
    const {yaw,pitch,roll,spin,axisX,axisY,axisZ,squash,tuck,reach,look,blink,breath}=pose;
    spinAxis.set(axisX,axisY,axisZ).normalize();body.quaternion.setFromAxisAngle(spinAxis,spin);
    turn.rotation.set(pitch,yaw,roll,'ZXY');
    const h=1-squash+.115*reach-.055*tuck+.025*breath;
    const width=1/Math.sqrt(h);
    torso.scale.set(width,h,width);torso.position.y=-bottom*(h-1);
    target.set(-.18*Math.sin(roll)-look*(.09+.40*squash)+.019*breath,
               .13*reach-.16*tuck+.095*Math.sin(pitch)+.09*Math.sin(spin)*axisX);
    // Simulate the curl separately: it follows the launch late and overshoots on landing.
    const elapsed=time-lastPaint;
    if(elapsed>.25||elapsed<0){tipOffset.copy(target);tipVelocity.set(0,0);}
    else{
      const steps=Math.max(1,Math.ceil(elapsed*120)),dt=elapsed/steps;
      for(let j=0;j<steps;j++){
        tipVelocity.x+=((target.x-tipOffset.x)*168-12.5*tipVelocity.x)*dt;
        tipVelocity.y+=((target.y-tipOffset.y)*168-12.5*tipVelocity.y)*dt;
        tipOffset.addScaledVector(tipVelocity,dt);
      }
    }
    lastPaint=time;bendTip(tipOffset.x,tipOffset.y);
    bead.position.set(.47+tipOffset.x*1.17,.98+.024*breath+.035*reach,-.015+tipOffset.y*1.17);
    for(let i=0;i<eyes.length;i++){
      const a=(i*2-1)*.318+.036*look,eye=eyes[i];
      eye.position.set(...surfacePoint(a,eyeY));eye.rotation.y=a*.8;
      eye.scale.y=Math.max(.09,(1-.91*blink)*(1-.38*squash+.09*reach));
    }
    lips.scale.set(1+.72*squash,1-.42*squash+.45*reach,1);
    if(renderer&&!renderer.getContext().isContextLost()){renderer.render(scene,camera);return surface;}
    if(time-lastFallback>=1/30){softwareFrame();lastFallback=time;}
    return soft;
  };
}

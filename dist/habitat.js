// A stationary macro plate keeps the landing surface stable while the light changes.
function createHabitat(ctx, reduced) {
  const image = window.sukimaGlade || new Image();
  window.sukimaGlade = image;
  if (!image.src) image.src = 'media/glade.webp';
  let width = 1, height = 1;
  let sun, skylight;
  const dusk = [0, .045, .13, .37, .60, .79];
  let randomState = 731;
  function random() {
    randomState = (Math.imul(1664525, randomState) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }
  const dust = Array.from({length: 19}, () => ({
    x: random(), y: random(), depth: random(), seed: random() * Math.PI * 2
  }));

  function light(x,y,r,inner,outer) {
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,inner);
    gradient.addColorStop(1,outer);
    return gradient;
  }
  function resize(w, h) {
    width=w; height=h;
    const span=Math.max(w,h);
    sun=light(w*.08,-h*.06,span*.68,'rgba(244,205,149,.13)','rgba(244,205,149,0)');
    skylight=light(w*.94,h*.03,span*.80,'rgba(123,174,204,.10)','rgba(123,174,204,0)');
  }

  function draw(time, tier, previousTier, transition) {
    ctx.save();
    if (image.complete && image.naturalWidth) {
      const aspect=width/height;
      const sourceWidth=Math.min(image.naturalWidth,image.naturalHeight*aspect);
      const sourceHeight=sourceWidth/aspect;
      ctx.drawImage(image,(image.naturalWidth-sourceWidth)/2,(image.naturalHeight-sourceHeight)/2,
                    sourceWidth,sourceHeight,0,0,width,height);
    } else {
      ctx.fillStyle='#515750';
      ctx.fillRect(0,0,width,height);
    }

    // Multiply the illumination so stone detail survives even in the deepest shade.
    const shade=dusk[previousTier]+(dusk[tier]-dusk[previousTier])*transition;
    if (shade>0) {
      ctx.globalCompositeOperation='multiply';
      ctx.fillStyle='rgba(102,139,168,'+shade+')';
      ctx.fillRect(0,0,width,height);
      ctx.globalCompositeOperation='screen';
      ctx.globalAlpha=shade*.71;
      ctx.fillStyle=skylight;
      ctx.fillRect(0,0,width,height);
    }
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=(1-shade)*(.52+.06*Math.sin((reduced?0:time)*.39));
    ctx.fillStyle=sun;
    ctx.fillRect(0,0,width,height);

    if (!reduced) {
      const scale=Math.max(.7,Math.min(1.4,height/550));
      ctx.fillStyle='#ffe3a6';
      for (const p of dust) {
        const speed=.0015+.0027*p.depth;
        const x=((p.x+time*speed)%1.12-.06)*width+Math.sin(p.seed+time*.29)*3*scale;
        const y=(p.y+.013*Math.sin(time*.21+p.seed))*height;
        const sunbeam=Math.max(0,1-Math.abs(y/height*.58-x/width+.08)*2.2);
        const visibility=Math.max(0,.35+.65*Math.sin(p.seed+time*.48));
        ctx.globalAlpha=(1-shade*.68)*sunbeam*visibility*(.12+.19*p.depth);
        if (ctx.globalAlpha<.018) continue;
        const radius=(.44+p.depth*p.depth*1.15)*scale;
        ctx.beginPath();ctx.ellipse(x,y,radius*.81,radius,.3,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.restore();
  }
  resize(1,1);
  return {resize,draw};
}

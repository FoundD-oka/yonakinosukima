// Each element plays recorded sound effects from 効果音ラボ
// (https://soundeffect-lab.info/, free for use inside apps and games; the files
// must not be redistributed on their own). dist/sound/sel_*.mp3 are trimmed
// cuts of the site's files listed in `sources`.
// The music stays in charge of time: every layer lands on the 125 BPM sixteenth
// grid the caller quantizes to, relays in a chain climb E minor pentatonic steps
// (E G A B) by playback rate, and casts walk a four-note riff the same way.
// The game plays an eruption in place of the hit it comes from, so an eruption
// carries the impact as well as what spreads after it.
(() => {
  'use strict';
  const beat=60/125,sixteenth=beat/4;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  // Cut name: site file (page) and the trimmed range in seconds.
  const sources=Object.freeze({
    sel_fire_cast:'火炎魔法1 battle/mp3/magic-flame1.mp3 0.008-0.728',
    sel_fire_roar:'火炎魔法2 battle/mp3/magic-flame2.mp3 0.004-1.604',
    sel_fire_body:'火炎魔法3 battle/mp3/magic-flame3.mp3 0.040-1.640',
    sel_ice_cast:'氷魔法1 battle/mp3/magic-ice1.mp3 0.025-0.975',
    sel_ice_crack:'ガラスにひびが入る various/mp3/glass-crack1.mp3 0-0.62',
    sel_ice_freeze:'氷魔法2 battle/mp3/magic-ice2.mp3 0-0.62',
    sel_ice_shatter:'氷魔法3 battle/mp3/magic-ice3.mp3 0.935-2.335',
    sel_thunder_cast:'雷魔法1 battle/mp3/magic-electron1.mp3 0.030-0.530',
    sel_thunder_strike:'雷魔法2 battle/mp3/magic-electron2.mp3 0.815-1.315',
    sel_thunder_crackle:'雷魔法3 battle/mp3/magic-electron3.mp3 0-0.6',
    sel_thunder_rumble:'雷魔法4 battle/mp3/magic-electron4.mp3 0-1.8'
  });
  const samples=Object.freeze(Object.keys(sources));
  const rate=semitones=>2**(semitones/12);
  const chain=[0,3,5,7];
  const riffs={fire:[0,3,-2,5],ice:[0,5,3,7],thunder:[0,-2,3,-5]};
  // Output level per sound, set so each sits against the pads as heard through
  // a phone speaker: casts under a pad note, hits level, eruptions above.
  const levels={fire:{cast:.52,hit:1.3,eruption:1},ice:{cast:.42,hit:2.4,eruption:.85},
    thunder:{cast:.43,hit:1,eruption:1}};

  // A score is plain data, so the musical rules can be tested without audio.
  function compose(edition,kind,{power=1,hops=0,count=0}={}){
    const p=.6+.4*clamp(power,0,1),up=rate(chain[clamp(hops-1,0,3)]);
    const riff=rate(riffs[edition]?.[count%4]??0);
    const events=[];let send=.1,duck=1;
    const add=(sample,t,gain,more={})=>events.push({type:'sample',sample,t,gain,rate:1,...more});
    if(edition==='fire'){
      send=.14;
      if(kind==='cast')add('sel_fire_cast',0,1,{rate:riff});
      else if(kind==='hit'){
        add('sel_fire_body',0,.6*p,{rate:up,dur:.4});
        add('sel_fire_roar',0,.9*p,{rate:up,dur:.3});
      }else if(kind==='eruption'){
        duck=.55;
        add('sel_fire_roar',0,p,{rate:up});
        add('sel_fire_body',0,.7*p,{rate:up});
      }
    }else if(edition==='ice'){
      send=.3;
      if(kind==='cast')add('sel_ice_cast',0,1,{rate:riff});
      else if(kind==='hit')add('sel_ice_crack',0,p,{rate:up});
      else if(kind==='eruption'){
        // The ice locks in, then shatters one beat later with the visual break.
        duck=.6;
        add('sel_ice_freeze',0,p,{rate:up});
        add('sel_ice_shatter',4*sixteenth,p,{rate:up});
      }
    }else if(edition==='thunder'){
      send=.08;
      if(kind==='cast')add('sel_thunder_cast',0,1,{rate:riff});
      else if(kind==='hit'){
        add('sel_thunder_strike',0,p,{rate:up});
        add('sel_thunder_crackle',0,p,{rate:up,dur:.1});
      }else if(kind==='eruption'){
        // Three cracks on consecutive sixteenths, like the three drawn bolts,
        // over one long roll of thunder.
        duck=.35;
        [1,.75,.55].forEach((level,k)=>add('sel_thunder_crackle',k*sixteenth,1.6*p*level,{rate:up,dur:.1,offset:k*.2}));
        add('sel_thunder_strike',0,p,{rate:up});
        add('sel_thunder_rumble',0,.8*p,{rate:up});
      }
    }
    return events.length?{events,send,duck,level:levels[edition][kind]}:null;
  }

  function create(){
    const live=new Set(),counts=new Map();
    function release(v,t){
      if(v.released)return;
      v.released=true;live.delete(v);
      v.bus.gain.cancelScheduledValues(t);v.bus.gain.setValueAtTime(v.bus.gain.value,t);
      v.bus.gain.setTargetAtTime(0,t,.008);
      for(const src of v.sources){try{src.stop(t+.045)}catch{}}
    }
    function layer(ctx,v,t,e){
      const buffer=v.buffers.get(e.sample);
      if(!buffer)return;
      const src=ctx.createBufferSource(),amp=ctx.createGain(),offset=e.offset??0;
      src.buffer=buffer;src.playbackRate.value=e.rate;
      const whole=(buffer.duration-offset)/e.rate,length=Math.min(e.dur??whole,whole);
      amp.gain.setValueAtTime(e.gain,t);
      // A shortened cut fades over its second half instead of being chopped.
      if(length<whole){amp.gain.setValueAtTime(e.gain,t+length*.5);amp.gain.linearRampToValueAtTime(0,t+length)}
      src.connect(amp).connect(v.bus);v.nodes.push(amp);
      v.start(src,t,t+length,offset);
    }
    function play(ctx,{main,send,buffers},edition,kind,at,{power=1,hops=0,pan=0}={}){
      if(!buffers)return null;
      const key=edition+kind,count=counts.get(key)??0;
      const score=compose(edition,kind,{power,hops,count});
      if(!score)return null;
      counts.set(key,count+1);
      // Chained eruptions can stack; keep the newest dozen voices.
      if(live.size>=12)release(live.values().next().value,ctx.currentTime);
      const bus=ctx.createGain(),panner=ctx.createStereoPanner?.();
      bus.gain.value=score.level;
      if(panner){panner.pan.value=clamp(pan,-.6,.6);bus.connect(panner).connect(main)}else bus.connect(main);
      const v={bus,buffers,sources:new Set(),nodes:[panner].filter(Boolean),released:false};
      if(send){const wet=ctx.createGain();wet.gain.value=score.send;bus.connect(wet).connect(send);v.nodes.push(wet)}
      let pending=0;
      v.start=(src,t,end,offset)=>{
        pending++;v.sources.add(src);
        src.onended=()=>{
          src.disconnect();v.sources.delete(src);
          if(--pending)return;
          bus.disconnect();for(const n of v.nodes)n.disconnect();live.delete(v);
        };
        src.start(t,offset);src.stop(end+.02);
      };
      for(const e of score.events)layer(ctx,v,at+e.t,e);
      if(!pending){bus.disconnect();for(const n of v.nodes)n.disconnect();return null}
      live.add(v);
      return {duck:score.duck};
    }
    function stop(){
      for(const v of [...live])release(v,v.bus.context.currentTime);
    }
    return {play,stop};
  }
  globalThis.ElementVoices=Object.freeze({create,compose,samples,sources,rate,sixteenth});
})();

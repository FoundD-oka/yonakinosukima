// touch:waves sample bank. The pointer path uses stage fractions for the 3 × 9
// instrument and CSS pixels for the horizontal filter sweep.
(() => {
  'use strict';
  const eighth = 60 / 125 / 2;
  const bar = eighth * 8;
  const loop = bar * 2;
  const backing = [
    {gain:2, wet:1, feedback:.5, send:false},
    {gain:2, wet:.4, feedback:.1, send:true},
    {gain:1.5, wet:1, feedback:.5, send:false},
    {gain:2, wet:.3, feedback:.1, send:true}
  ];
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const bankNames = Array.from({length:26},(_,i)=>'tw'+(i+1))
    .concat(backing.map((_,i)=>'back_tr'+(i+1)),globalThis.ElementVoices?.samples??[]);
  function padAt(x,y) {
    return 1+clamp(Math.floor(y*9),0,8)*3+clamp(Math.floor(x*3),0,2);
  }
  // Sample both sides of every crossed cell boundary, including fast strokes
  // delivered as just one move. An exact diagonal corner is a single crossing.
  function walkCells(a,b,visit) {
    const cuts=[0,1];
    for(const [start,end,bands] of [[a.x,b.x,3],[a.y,b.y,9]]){
      if(start===end)continue;
      for(let i=1;i<bands;i++){
        const t=(i/bands-start)/(end-start);
        if(t>0&&t<1)cuts.push(t);
      }
    }
    cuts.sort((u,v)=>u-v);
    let previous=padAt(a.x,a.y);
    for(let i=1;i<cuts.length;i++){
      if(cuts[i]-cuts[i-1]<1e-9)continue;
      const t=(cuts[i]+cuts[i-1])*.5;
      const region=padAt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t);
      if(region!==previous){
        const at=cuts[i-1];
        visit(region,{x:a.x+(b.x-a.x)*at,y:a.y+(b.y-a.y)*at});previous=region;
      }
    }
    const last=padAt(b.x,b.y);
    if(last!==previous)visit(last,b);
  }
  function when(now,origin,step=eighth,allowLate=true){
    if(now<origin)return allowLate?origin:origin+step;
    const phase=(now-origin)%step;
    return allowLate&&phase<step*.15 ? now : now+step-phase;
  }
  function rollInterval(rows,track){
    return track%2===0 ? .48/Math.min(8,2**(rows+1)) : .48/Math.min(4,2**(rows-1));
  }
  function makeGraph(ctx) {
    const gain=(amount=1)=>{const g=ctx.createGain();g.gain.value=amount;return g};
    const lowpass=()=>{const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=Math.min(22000,ctx.sampleRate*.5);f.Q.value=1;return f};
    const bus=gain(.52),limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-5;limiter.knee.value=7;limiter.ratio.value=9;
    bus.connect(limiter).connect(ctx.destination);
    const pad=lowpass(),music=lowpass(),musicGain=gain(),delay=ctx.createDelay(1),send=gain(0),wet=gain(),feedback=gain(.5);
    delay.delayTime.value=eighth;
    pad.connect(bus);pad.connect(send).connect(delay);musicGain.connect(music).connect(bus);
    delay.connect(wet).connect(bus);delay.connect(feedback).connect(delay);
    return {bus,pad,music,musicGain,wet,feedback,send,delay,output:limiter};
  }

  class Instrument {
    constructor(onError,onChange){
      this.onError=onError;this.onChange=onChange;this.previewPending=false;
      this.enabled=true;this.hidden=false;this.ctx=null;this.graph=null;this.buffers=null;
      this.loading=null;this.failure=false;this.began=false;this.origin=null;this.track=0;
      this.voices=new Set();this.backSources=new Set();this.lastSlot=new Map();this.pulses=[];
      this.queued=[];this.stroke=null;this.timer=null;this.nextSwitch=-1;
      this.take=0;
      this.mobileOutput=null;
      this.prime();
    }
    prime(){
      if(this.loading||this.buffers||this.failure)return;
      const Decoder=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      if(!Decoder&&!this.ctx)return;
      let decoder=this.ctx;
      if(Decoder){
        try{decoder=new Decoder(1,1,44100)}catch{if(!decoder)return}
      }
      const el=document.getElementById('stroke-bank');
      const embedded=el?JSON.parse(el.textContent):null;
      this.loading=Promise.all(bankNames.map(async name=>{
        let bytes;
        if(embedded){
          const binary=atob(embedded[name]);
          bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)).buffer;
        }else{
          const response=await fetch('sound/'+name+'.mp3');
          if(!response.ok)throw Error(name+' '+response.status);
          bytes=await response.arrayBuffer();
        }
        return [name,await decoder.decodeAudioData(bytes)];
      })).then(entries=>{this.buffers=new Map(entries);this.flush()})
        .catch(()=>{this.failure=true;if(this.began||this.previewPending)this.onError?.();this.previewPending=false})
        .finally(()=>{this.loading=null;this.onChange?.()});
    }
    unlock(){
      if(!this.enabled||this.hidden)return;
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context){this.onError?.();return}
      const nav=window.navigator;
      if(!this.mobileOutput&&(/iP(ad|hone|od)/.test(nav.userAgent)||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1))){
        this.mobileOutput=new MobilePlayback(nav,()=>{
          this.flush();this.onChange?.();
        });
      }
      if(this.mobileOutput&&this.ctx&&(this.ctx.state==='interrupted'||this.ctx.state==='closed'||this.clockStalled())){
        this.releaseMobileContext();
      }
      this.mobileOutput?.selectSession();
      if(!this.ctx||this.ctx.state==='closed'){
        try{
          const ctx=new Context();
          this.graph=makeGraph(ctx);this.ctx=ctx;
          ctx.onstatechange=()=>{
            if(this.ctx!==ctx)return;
            this.flush();this.onChange?.();
          };
        }
        catch{this.onError?.();return}
      }
      this.mobileOutput?.start(this.ctx,this.graph);
      // Request playback in the input handler, before waiting for any samples.
      const ctx=this.ctx;
      if(ctx.state!=='running')ctx.resume().then(()=>{
        this.flush();this.onChange?.();
      }).catch(()=>{
        if(this.ctx===ctx&&this.enabled&&!this.hidden&&ctx.state!=='running'){
          this.onError?.();this.onChange?.();
        }
      });
      this.failure=false;this.prime();this.flush();this.onChange?.();
    }
    clockStalled(){
      const ctx=this.ctx;
      if(!this.mobileOutput||ctx?.state!=='running')return false;
      const time=ctx.currentTime,wall=performance.now();
      if(this.clockSample?.ctx===ctx&&this.clockSample.time===time)return wall-this.clockSample.wall>700;
      this.clockSample={ctx,time,wall};return false;
    }
    ready(){return this.enabled&&!this.hidden&&this.ctx?.state==='running'&&!!this.buffers&&(!this.mobileOutput||this.mobileOutput.ready&&!this.clockStalled())}
    get time(){return this.ctx?.currentTime??0}
    configure(index){
      const preset=backing[index],g=this.graph,t=this.ctx.currentTime;
      g.musicGain.gain.setValueAtTime(preset.gain,t);
      g.wet.gain.setValueAtTime(preset.wet,t);g.feedback.gain.setValueAtTime(preset.feedback,t);
      g.send.gain.setValueAtTime(preset.send?1:0,t);
    }
    startBacking(index,at){
      const src=this.ctx.createBufferSource();src.buffer=this.buffers.get('back_tr'+(index+1));
      src.loop=true;src.loopStart=0;src.loopEnd=loop;src.connect(this.graph.musicGain);
      this.backSources.add(src);src.onended=()=>{src.disconnect();this.backSources.delete(src)};
      src.start(at);this.currentBacking=src;
    }
    flush(){
      if(!this.ready())return;
      if(this.previewPending){
        this.previewPending=false;
        if(!this.queued.length)this.play(8,this.ctx.currentTime+.006,{x:.5,y:.5},.75);
      }
      if(!this.began)return;
      if(this.origin===null){
        this.origin=this.ctx.currentTime+.007;this.track=0;this.nextSwitch=-1;
        this.configure(0);this.startBacking(0,this.origin);
      }
      if(!this.queued.length)return;
      const events=this.queued.splice(0);
      // A cold page can finish decoding after the finger is up. Keep a short
      // gesture audible; don't release an entire backlog of obsolete notes.
      const fresh=events.filter(e=>performance.now()-e.wall<260).slice(-6);
      for(const e of fresh.length?fresh:[events.at(-1)])this.fireCell(e.id,e.pos,e.take);
      if(this.stroke?.last)this.filter(this.stroke.last.x*this.stroke.width-this.stroke.start.x*this.stroke.width,true);
    }
    queueCell(id,pos){
      const take=this.stroke?.take??this.take;
      if(this.ready()){this.flush();this.fireCell(id,pos,take);return}
      if(this.queued.length===18)this.queued.shift();
      this.queued.push({id,pos,take,wall:performance.now()});
    }
    fireCell(id,pos,take){
      const now=this.ctx.currentTime;
      if(id===27){
        if(take===this.switchedTake||now<this.nextSwitch-.001)return;
        this.switchedTake=take;
        const at=when(now,this.origin,bar,false);
        this.nextSwitch=at;this.track=(this.track+1)%backing.length;
        this.configure(this.track);this.currentBacking.stop(at);this.startBacking(this.track,at);
        // Give the pattern-switch cell an audible touch even before the downbeat.
        this.play(5,when(now,this.origin),pos,.68);return;
      }
      const at=when(now,this.origin);
      const slot=Math.round((at-this.origin)/eighth);
      if(this.lastSlot.get(id)===slot)return;
      this.lastSlot.set(id,slot);this.play(id,at,pos,1);
    }
    play(id,at,pos,level,rollSend=null){
      const buffer=this.buffers.get('tw'+id);
      const ctx=this.ctx,g=this.graph;
      // Bass notes choke the preceding bass, and any new pad cuts noise 26.
      for(const v of this.voices){
        if(v.id===26||(id>=19&&id<=23&&v.id>=19&&v.id<=23)||(rollSend!==null&&id===v.id))this.fade(v,at);
      }
      if(this.voices.size>=48)this.fade(this.voices.values().next().value,ctx.currentTime);
      const src=ctx.createBufferSource(),amp=ctx.createGain();src.buffer=buffer;amp.gain.value=level;
      const pan=ctx.createStereoPanner?.();
      if(pan){pan.pan.value=clamp((pos.x*2-1)*.75,-.75,.75);src.connect(pan).connect(amp)}else src.connect(amp);
      amp.connect(id===24?g.bus:g.pad);
      if(id!==24)g.send.gain.setValueAtTime(rollSend===null?(backing[this.track].send?1:0):Number(rollSend),at);
      const v={id,src,amp,pan,at,level,until:Infinity};this.voices.add(v);
      src.onended=()=>{src.disconnect();pan?.disconnect();amp.disconnect();this.voices.delete(v)};
      src.start(at);
      if(pos.mark){this.pulses.push({x:pos.x,y:pos.y,at});if(this.pulses.length>48)this.pulses.shift()}
      return v;
    }
    fade(v,at){
      if(!v||v.until<=at)return;
      v.until=at;
      const g=v.amp.gain;
      g.cancelScheduledValues(at);g.setValueAtTime(v.at>=at?0:v.level,at);g.linearRampToValueAtTime(0,at+.006);
      try{v.src.stop(at+.007)}catch{}
    }
    filter(distance,held){
      if(!this.graph)return;
      const t=this.ctx.currentTime,nyquist=Math.min(22000,this.ctx.sampleRate/2);
      for(const [node,k,floor] of [[this.graph.pad,85,500],[this.graph.music,55,1000]]){
        node.frequency.setTargetAtTime(held?clamp(22000-k*Math.abs(distance),floor,nyquist):nyquist,t,.012);
        node.Q.setTargetAtTime(held?10:1,t,.012);
      }
    }
    begin(x,y,width){
      this.end();if(!this.enabled||this.hidden)return;
      this.began=true;this.take++;
      const p={x,y,mark:true};
      this.stroke={take:this.take,start:p,last:p,width,id:padAt(x,y),roll:0,next:null,rollCount:0};
      if(this.failure)this.onError?.();
      this.queueCell(this.stroke.id,p);
    }
    move(x,y,width){
      const s=this.stroke;if(!s)return;
      const p={x,y,mark:true},id=padAt(x,y);
      walkCells(s.last,p,(key,at)=>{this.queueCell(key,{...at,mark:true})});
      const rows=Math.abs(Math.floor(Math.min(.999999,y)*9)-Math.floor(Math.min(.999999,s.start.y)*9));
      const now=this.ctx?.currentTime??0;
      if(rows){
        const interval=rollInterval(rows,this.track);
        if(interval!==s.roll||id!==s.id||s.next===null){
          s.roll=interval;s.next=this.origin===null?null:when(now,this.origin)+interval;s.rollCount=0;
        }
        if(!this.timer)this.timer=setInterval(()=>this.tick(),24);
      }
      s.last=p;s.id=id;s.width=width;
      this.filter((x-s.start.x)*width,true);
    }
    tick(){
      const s=this.stroke;
      if(!s||!s.roll||s.id===27||!this.ready()||this.origin===null)return;
      const now=this.ctx.currentTime;
      if(s.next===null||s.next<now-.035)s.next=when(now,this.origin)+s.roll;
      if(s.next<=now+.03){
        this.rollVoice=this.play(s.id,Math.max(now,s.next),s.last,.70,s.rollCount++>0);
        s.next+=s.roll;
      }
    }
    end(){
      if(this.timer){clearInterval(this.timer);this.timer=null}
      if(this.rollVoice&&this.ctx&&this.rollVoice.at>this.ctx.currentTime)this.fade(this.rollVoice,this.ctx.currentTime);
      this.rollVoice=null;
      if(this.stroke)this.filter(0,false);this.stroke=null;
    }
    cancel(){
      this.end();this.queued.length=0;
      if(this.ready()){
        const now=this.ctx.currentTime;
        for(const v of this.voices)if(v.at>now)this.fade(v,now);
        this.pulses=this.pulses.filter(p=>p.at<=now);
      }
    }
    // Keep rare gameplay accents underneath the line performance. The shot,
    // its hit and the relay eruption are the element's own sound effects, snapped
    // to the sixteenth grid so they play in time with the backing.
    accent(kind,power,pos,edition='fire',hops=0){
      if(!this.ready()||this.origin===null)return;
      const now=this.ctx.currentTime;
      if((kind==='cast'||kind==='hit'||kind==='eruption')&&globalThis.ElementVoices){
        this.elementVoices??=ElementVoices.create();
        const at=when(now,this.origin,ElementVoices.sixteenth);
        const sound=this.elementVoices.play(this.ctx,{main:this.graph.bus,send:this.graph.delay,buffers:this.buffers},edition,kind,at,
          {power,hops,pan:(pos.x*2-1)*.6});
        if(sound&&sound.duck<1)this.duck(at,sound.duck);
        return;
      }
      const id={swallow:8,pop:power>.8?22:9,land:8,cast:3,hit:5,eruption:24}[kind];
      if(id)this.play(id,when(now,this.origin),pos,kind==='eruption'?.56:.23);
    }
    // Dip the backing under a big hit, the way a sidechained mix breathes.
    duck(at,depth){
      const g=this.graph.musicGain.gain,full=backing[this.track].gain;
      g.cancelScheduledValues(at);g.setValueAtTime(full,at);
      g.linearRampToValueAtTime(full*depth,at+.012);g.setTargetAtTime(full,at+.07,.11);
    }
    reset(){
      this.elementVoices?.stop();
      this.previewPending=false;
      this.cancel();this.began=false;this.origin=null;this.switchedTake=null;this.pulses.length=0;this.lastSlot.clear();
      for(const s of this.backSources){try{s.stop()}catch{}}
      if(this.graph){
        const t=this.ctx.currentTime;
        for(const v of this.voices)this.fade(v,t);
        for(const g of [this.graph.send,this.graph.feedback,this.graph.wet]){g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(0,t)}
        // A fresh delay line prevents a previous phrase ringing into a new game.
        const g=this.graph;g.send.disconnect();g.feedback.disconnect();g.delay.disconnect();
        g.delay=this.ctx.createDelay(1);g.delay.delayTime.value=eighth;
        g.send.connect(g.delay);g.delay.connect(g.wet);g.delay.connect(g.feedback).connect(g.delay);
      }
    }
    retryPlayback(){
      if(!this.enabled||this.hidden)return;
      this.previewPending=true;this.unlock();
    }
    toggleFromButton(){
      this.enabled=!this.enabled;
      if(this.enabled)this.retryPlayback();
      else{this.reset();this.stopPlayback()}
      this.onChange?.();
    }
    releaseMobileContext(){
      const ctx=this.ctx;
      this.mobileOutput.stop();
      if(!ctx)return;
      ctx.onstatechange=null;
      this.elementVoices?.stop();
      this.elementVoices=null;
      this.voices.clear();this.backSources.clear();this.currentBacking=null;
      this.origin=null;this.switchedTake=null;this.lastSlot.clear();this.pulses=[];
      this.rollVoice=null;this.clockSample=null;
      if(this.stroke){
        this.stroke.next=null;
        if(!this.queued.length)this.queued.push({id:this.stroke.id,pos:this.stroke.last,take:this.stroke.take,wall:performance.now()});
      }
      this.ctx=null;this.graph=null;
      if(ctx.state!=='closed')ctx.close().catch(()=>{});
    }
    stopPlayback(){
      if(this.mobileOutput)this.releaseMobileContext();
      else this.ctx?.suspend().catch(()=>{});
    }
    visibility(hidden){
      this.hidden=hidden;
      if(hidden){this.reset();this.stopPlayback()}
      this.onChange?.();
    }
  }

  // On iOS the audio element carries the actual instrument mix. Keep the
  // direct output until media playback starts, including when play() is denied.
  class MobilePlayback {
    constructor(nav,onChange){
      this.session=nav.audioSession;this.previousType=null;this.hasSession=false;
      this.onChange=onChange;this.player=null;this.streamOutput=null;
      this.direct=true;this.ready=false;this.active=false;this.attempt=0;
    }
    selectSession(){
      if(!this.session)return;
      try{
        if(this.previousType===null)this.previousType=this.session.type;
        if(this.session.type!=='playback')this.session.type='playback';
        this.hasSession=this.session.type==='playback';
      }catch{this.hasSession=false}
    }
    setDirect(on){
      if(!this.streamOutput||this.direct===on)return;
      if(on)this.output.connect(this.ctx.destination);
      else this.output.disconnect(this.ctx.destination);
      this.direct=on;
    }
    start(ctx,graph){
      this.active=true;
      // A playback-category session can send the instrument straight to the
      // destination. Only older devices need the media-stream bridge.
      if(this.hasSession&&!this.player){this.ready=true;return}
      if(!this.player){
        const player=document.getElementById('ios-playback');
        this.player=player;this.ctx=ctx;this.output=graph?.output;
        if(this.output&&ctx.createMediaStreamDestination&&'srcObject' in player){
          try{
            this.streamOutput=ctx.createMediaStreamDestination();
            player.srcObject=this.streamOutput.stream;
            this.output.connect(this.streamOutput);
          }catch{this.detachStream()}
        }
        if(!this.streamOutput){this.player=null;this.ready=true;return}
        player.onplaying=()=>{
          if(!this.active||player.paused)return;
          this.setDirect(false);this.ready=true;this.onChange();
        };
        player.onpause=player.onerror=()=>{
          if(!this.active||(!player.paused&&!player.error))return;
          this.setDirect(true);this.ready=true;this.onChange();
        };
      }
      if(this.player.paused){
        const attempt=++this.attempt;
        this.player.play().catch(()=>{
          if(attempt!==this.attempt||!this.active)return;
          this.setDirect(true);this.ready=true;this.onChange();
        });
      }
    }
    detachStream(){
      if(!this.streamOutput)return;
      this.setDirect(true);
      try{this.output.disconnect(this.streamOutput)}catch{}
      for(const track of this.streamOutput.stream.getTracks())track.stop();
      this.player.srcObject=null;this.streamOutput=null;
    }
    stop(){
      this.active=false;this.ready=false;this.hasSession=false;this.attempt++;
      if(this.player){
        this.player.onplaying=this.player.onpause=this.player.onerror=null;
        this.player.pause();this.detachStream();this.player=null;
      }
      if(this.session&&this.previousType!==null){
        try{if(this.session.type==='playback')this.session.type=this.previousType}catch{}
        this.previousType=null;
      }
    }
  }
  globalThis.StrokeSound=Object.freeze({Instrument,padAt,walkCells,when,rollInterval,makeGraph});
})();

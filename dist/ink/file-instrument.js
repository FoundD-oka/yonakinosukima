// This path must keep working when Web Audio never resumes or decodes the bank.
(() => {
  'use strict';
  const {padAt,walkCells,when,rollInterval}=StrokeSound;
  const beat=60/125,eighth=beat/2;
  // Eight milliseconds of digital silence, played once per spare element in
  // the recovery gesture for Safari's per-element playback permission.
  const primer='data:audio/wav;base64,UklGRmQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YUAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
  // Last peak above -55 dBFS in each shipped pad, plus a 20 ms margin.
  // Only use these quiet tails if every native voice is already occupied.
  const tailAt=[1.94,1.20,1.64,3.03,.22,.45,1.52,.50,.42,.94,.78,.87,.94,.93,.87,.93,.94,.94,.96,.85,.98,.90,.99,.98,1.93,.98];

  class MediaVoice {
    constructor(loop,volume){
      this.audio=new Audio();this.audio.preload='auto';this.audio.playsInline=true;
      this.loop=loop;this.audio.volume=volume;this.busy=false;this.version=0;
      this.authorized=false;this.priming=false;
    }
    warm(){
      if(this.busy||this.priming||this.authorized)return;
      const version=++this.version,player=this.audio;
      this.priming=true;
      player.onerror=player.onended=null;
      this.name=null;player.loop=false;player.src=primer;
      const finished=ok=>{
        if(version!==this.version)return;
        this.authorized=ok;this.priming=false;player.pause();
      };
      try{player.play().then(()=>finished(true),()=>finished(false))}catch{finished(false)}
    }
    prepare(name,url){
      if(this.name===name&&!this.audio.error)return;
      this.name=name;this.audio.src=url;
    }
    start(name,url,onPlay,onFail){
      const version=++this.version,player=this.audio;
      this.priming=false;this.busy=true;player.loop=this.loop;
      const fail=error=>{
        if(this.version!==version||!this.busy)return;
        this.busy=false;if(error?.name==='NotAllowedError')this.authorized=false;
        onFail(error);
      };
      try{
        const rewind=this.name===name&&!player.error;
        this.prepare(name,url);
        if(rewind&&player.readyState&&player.currentTime>0)player.currentTime=0;
        player.onended=()=>{if(this.version===version&&player.ended)this.busy=false};
        player.onerror=()=>fail(player.error);
        player.play().then(()=>{
          if(this.version!==version||!this.busy)return;
          this.authorized=true;onPlay();
        },fail);
      }catch(error){fail(error)}
    }
    stop(){
      this.version++;this.priming=false;this.busy=false;
      this.audio.onerror=this.audio.onended=null;this.audio.pause();
    }
  }

  class FileInstrument {
    constructor(onError,onChange){
      this.onError=onError;this.onChange=onChange;this.enabled=true;this.hidden=false;
      // Construct these during the recovery tap, including both backing decks.
      this.voices=Array.from({length:16},()=>new MediaVoice(false,.65));
      this.decks=[new MediaVoice(true,.52),new MediaVoice(true,.52)];
      this.cache=new Map();
      const bank=document.getElementById('stroke-bank');
      this.embedded=bank?JSON.parse(bank.textContent):null;
      if(!this.embedded)this.cacheFiles();
      this.pulses=[];this.pending=new Map();this.noteVersion=0;this.reset();
    }
    get time(){return performance.now()/1000}
    ready(){
      return this.enabled&&!this.hidden&&this.confirmed&&!this.problem&&
        !(this.previewPending&&this.time-this.startedAt>2);
    }
    source(name){
      if(this.embedded)return 'data:audio/mpeg;base64,'+this.embedded[name];
      return this.cache.get(name)||'sound/'+name+'.mp3';
    }
    async cacheFiles(){
      const names=Array.from({length:26},(_,i)=>'tw'+(i+1)).concat(['back_tr1','back_tr2','back_tr3','back_tr4']);
      const load=async()=>{
        while(names.length){
          const name=names.shift();
          try{
            const res=await fetch('sound/'+name+'.mp3');
            if(res.ok)this.cache.set(name,URL.createObjectURL(new Blob([await res.arrayBuffer()],{type:'audio/mpeg'})));
          }catch{} // The original media URL is still playable if prefetch fails.
        }
      };
      await Promise.all(Array.from({length:4},load));
    }
    preparePlayers(){
      for(const voice of [...this.voices,...this.decks])voice.warm();
    }
    note(id,pos){
      const name='tw'+id,free=this.voices.filter(v=>!v.busy);
      const voice=free.find(v=>v.authorized&&v.name===name)||free.find(v=>v.authorized)||free[0]||
        this.voices.find(v=>v.audio.currentTime>=tailAt[v.pad-1]);
      if(!voice)return;
      const version=++this.noteVersion;
      this.lastNote=id;this.previewPending=true;this.startedAt=this.time;this.problem='';
      voice.pad=id;
      voice.start(name,this.source(name),()=>{
        if(version===this.noteVersion){this.confirmed=true;this.previewPending=false;this.problem=''}
        if(pos){this.pulses.push({...pos,at:this.time});if(this.pulses.length>48)this.pulses.shift()}
        this.onChange?.();
      },error=>{
        if(version!==this.noteVersion)return;
        this.previewPending=false;
        const messages={2:'音源を読み込めませんでした',3:'音源を読み取れませんでした',4:'音源の形式を再生できませんでした'};
        this.problem=error?.name==='NotAllowedError'?'ブラウザが再生を保留中':
          messages[error?.code]||'音源を再生できませんでした';
        this.onError?.();
      });
    }
    startMusic(track){
      const old=this.music,deck=old===this.decks[0]?this.decks[1]:this.decks[0];
      const name='back_tr'+(track+1);
      this.musicBlocked=false;this.wantedTrack=track;this.startingMusic=true;
      deck.start(name,this.source(name),()=>{
        this.music=deck;this.track=track;this.startingMusic=false;
        if(old)old.stop();
      },()=>{this.startingMusic=false;this.musicBlocked=true});
    }
    retryPlayback(){
      if(!this.enabled||this.hidden)return;
      this.note(8);this.preparePlayers();
      if(this.began&&this.musicBlocked)this.startMusic(this.wantedTrack);
    }
    unlock(){
      if(!this.enabled||this.hidden)return;
      if(this.problem||this.previewPending&&this.time-this.startedAt>2)this.note(this.lastNote||8);
      if(this.began&&this.musicBlocked)this.startMusic(this.wantedTrack);
      this.preparePlayers();
    }
    begin(x,y){
      this.end();if(!this.enabled||this.hidden)return;
      if(!this.began){this.began=true;this.origin=this.time;this.startMusic(0)}
      this.stroke={x,y,row:Math.min(8,Math.floor(y*9)),id:padAt(x,y),roll:0,switched:false};
      this.hit(this.stroke.id,{x,y},true);
    }
    hit(id,pos,immediate=false){
      if(id===27){
        if(this.stroke.switched)return;
        this.stroke.switched=true;
        if(!this.switchTimer&&(!this.startingMusic||!this.music)){
          const track=(this.track+1)%4,deck=this.music===this.decks[1]?this.decks[0]:this.decks[1];
          const name='back_tr'+(track+1);
          if(!deck.priming)deck.prepare(name,this.source(name));
          const delay=when(this.time,this.origin,beat*4,false)-this.time;
          this.switchTimer=setTimeout(()=>{this.switchTimer=null;this.startMusic(track)},Math.max(0,delay)*1000);
        }
        id=5;
      }
      if(immediate){this.pending.delete(id);this.note(id,pos);return}
      this.pending.set(id,pos);
      if(this.noteTimer)return;
      const delay=when(this.time,this.origin,eighth)-this.time;
      this.noteTimer=setTimeout(()=>{
        this.noteTimer=null;
        for(const [pad,point] of this.pending)this.note(pad,point);
        this.pending.clear();
      },Math.max(0,delay)*1000);
    }
    move(x,y){
      const s=this.stroke;if(!s)return;
      const pos={x,y},id=padAt(x,y);
      walkCells(s,pos,(cell,at)=>this.hit(cell,at));
      const rows=Math.abs(Math.min(8,Math.floor(y*9))-s.row);
      const interval=rows&&id!==27?rollInterval(rows,this.track):0;
      if(interval!==s.roll){
        clearInterval(this.rollTimer);s.roll=interval;
        if(interval)this.rollTimer=setInterval(()=>this.hit(s.id,{x:s.x,y:s.y},true),1000*interval);
      }
      Object.assign(s,{x,y,id});
    }
    end(){clearInterval(this.rollTimer);this.rollTimer=null;this.stroke=null}
    cancel(){this.end();clearTimeout(this.noteTimer);this.noteTimer=null;this.pending.clear()}
    accent(){}
    reset(){
      this.cancel();clearTimeout(this.switchTimer);this.switchTimer=null;this.noteVersion++;
      for(const voice of [...this.voices,...this.decks])voice.stop();
      this.began=false;this.previewPending=false;this.confirmed=false;this.problem='';
      this.music=null;this.startingMusic=false;this.musicBlocked=false;this.wantedTrack=0;this.track=0;
      this.lastNote=null;this.pulses.length=0;
    }
    toggleFromButton(){
      this.enabled=!this.enabled;
      if(this.enabled)this.retryPlayback();else this.reset();
      this.onChange?.();
    }
    visibility(hidden){this.hidden=hidden;if(hidden)this.reset();this.onChange?.()}
  }
  globalThis.FileInstrument=FileInstrument;
})();

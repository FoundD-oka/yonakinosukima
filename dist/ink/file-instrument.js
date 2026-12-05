// Recovery output uses regular audio files. It works independently of Web Audio,
// including when resume() or decoding the full instrument bank never finishes.
(() => {
  'use strict';
  const {padAt,walkCells,when,rollInterval}=StrokeSound;
  const beat=60/125,eighth=beat/2;
  class FileInstrument {
    constructor(onError,onChange){
      this.onError=onError;this.onChange=onChange;this.enabled=true;this.hidden=false;
      this.lead=new Audio();this.music=new Audio();this.music.loop=true;
      this.lead.playsInline=this.music.playsInline=true;
      this.lead.preload=this.music.preload='auto';
      this.lead.volume=.8;this.music.volume=.52;
      const bank=document.getElementById('stroke-bank');
      this.embedded=bank?JSON.parse(bank.textContent):null;
      this.pulses=[];this.leadVersion=0;this.musicVersion=0;this.reset();
    }
    get time(){return performance.now()/1000}
    ready(){
      return this.enabled&&!this.hidden&&this.confirmed&&!this.problem&&
        !(this.previewPending&&this.time-this.startedAt>2);
    }
    source(name){return this.embedded?'data:audio/mpeg;base64,'+this.embedded[name]:'sound/'+name+'.mp3'}
    startFile(player,name,pos){
      const lead=player===this.lead,version=lead?++this.leadVersion:++this.musicVersion;
      const current=()=>this.enabled&&!this.hidden&&version===(lead?this.leadVersion:this.musicVersion);
      const fail=error=>{
        if(!current())return;
        if(!lead){this.musicBlocked=true;return}
        this.previewPending=false;
        const messages={2:'音源を読み込めませんでした',3:'音源を読み取れませんでした',4:'音源の形式を再生できませんでした'};
        this.problem=error?.name==='NotAllowedError'?'ブラウザが再生を保留中':
          messages[error?.code]||'音源を再生できませんでした';
        this.onError?.();
      };
      if(lead){this.lastNote=name;this.previewPending=true;this.startedAt=this.time;this.problem=''}
      else this.musicBlocked=false;
      try{
        if(player.dataset.sample!==name||player.error){player.src=this.source(name);player.dataset.sample=name}
        else if(player.readyState)player.currentTime=0;
        player.onerror=()=>fail(player.error);
        player.play().then(()=>{
          if(!current()||!lead)return;
          this.confirmed=true;this.previewPending=false;this.problem='';
          if(pos){this.pulses.push({...pos,at:this.time});if(this.pulses.length>48)this.pulses.shift()}
          this.onChange?.();
        },fail);
      }catch(error){fail(error)}
    }
    retryPlayback(){
      if(!this.enabled||this.hidden)return;
      this.startFile(this.lead,'tw8');
      if(this.began&&this.musicBlocked)this.startFile(this.music,'back_tr'+(this.track+1));
    }
    unlock(){
      if(!this.enabled||this.hidden)return;
      if(this.problem||this.previewPending&&this.time-this.startedAt>2)this.startFile(this.lead,this.lastNote||'tw8');
      if(this.began&&this.musicBlocked)this.startFile(this.music,'back_tr'+(this.track+1));
    }
    begin(x,y){
      this.end();if(!this.enabled||this.hidden)return;
      if(!this.began){
        this.began=true;this.origin=this.time;
        this.startFile(this.music,'back_tr'+(this.track+1));
      }
      this.stroke={x,y,row:Math.min(8,Math.floor(y*9)),id:padAt(x,y),roll:0,switched:false};
      this.hit(this.stroke.id,{x,y},true);
    }
    hit(id,pos,immediate=false){
      if(id===27){
        if(this.stroke.switched)return;
        this.stroke.switched=true;
        if(!this.switchTimer){
          const delay=when(this.time,this.origin,beat*4,false)-this.time;
          this.switchTimer=setTimeout(()=>{
            this.switchTimer=null;this.track=(this.track+1)%4;
            this.startFile(this.music,'back_tr'+(this.track+1));
          },Math.max(0,delay)*1000);
        }
        id=5;
      }
      this.nextNote={id,pos};
      const fire=()=>{
        this.noteTimer=null;
        const note=this.nextNote;this.nextNote=null;
        this.startFile(this.lead,'tw'+note.id,note.pos);
      };
      if(immediate){clearTimeout(this.noteTimer);fire();return}
      if(this.noteTimer)return;
      const delay=when(this.time,this.origin,eighth)-this.time;
      this.noteTimer=setTimeout(fire,Math.max(0,delay)*1000);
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
    cancel(){this.end();clearTimeout(this.noteTimer);this.noteTimer=null;this.nextNote=null}
    // Leave the two native voices available for the player's notes and backing.
    accent(){}
    reset(){
      this.cancel();clearTimeout(this.switchTimer);this.switchTimer=null;
      this.leadVersion++;this.musicVersion++;
      this.lead.onerror=this.music.onerror=null;this.lead.pause();this.music.pause();
      this.began=false;this.previewPending=false;this.confirmed=false;this.problem='';
      this.musicBlocked=false;this.lastNote=null;this.pulses.length=0;this.track=0;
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

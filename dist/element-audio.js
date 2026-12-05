// Synthesized locally after the player's sound toggle; no audio downloads.
function createElementAudio(){
  let noise=null,owner=null;
  const voices=new Set();
  function stop(){
    for(const voice of voices){
      const t=voice.audio.currentTime;
      voice.bus.gain.cancelScheduledValues(t);
      voice.bus.gain.setTargetAtTime(0,t,.008);
      for(const source of voice.sources)source.stop(t+.045);
    }
    voices.clear();
  }
  function play(audio,id,output=audio?.destination){
    if(!audio||audio.state!=='running')return;
    const now=audio.currentTime;
    if(audio!==owner){owner=audio;noise=null;}
    const bus=audio.createGain();bus.gain.value=.25;bus.connect(output);
    const voice={audio,bus,sources:new Set()};voices.add(voice);
    function envelope(src,input,delay,duration,volume,attack){
      const start=now+delay,g=audio.createGain();
      g.gain.setValueAtTime(.0001,start);
      g.gain.exponentialRampToValueAtTime(volume,start+attack);
      g.gain.exponentialRampToValueAtTime(.0001,start+duration);
      input.connect(g);g.connect(bus);voice.sources.add(src);
      src.onended=()=>{src.disconnect();if(input!==src)input.disconnect();g.disconnect();voice.sources.delete(src);
        if(!voice.sources.size){bus.disconnect();voices.delete(voice);}};
      src.start(start);src.stop(start+duration+.018);
    }
    function air(delay,duration,from,to,volume,attack,type='lowpass'){
      if(!noise){
        noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*1.95),audio.sampleRate);
        const data=noise.getChannelData(0);
        for(let j=0;j<data.length;j++)data[j]=Math.random()*2-1;
      }
      const src=audio.createBufferSource(),filter=audio.createBiquadFilter();src.buffer=noise;src.loop=true;
      filter.type=type;filter.Q.value=.74;filter.frequency.setValueAtTime(from,now+delay);
      filter.frequency.exponentialRampToValueAtTime(to,now+delay+duration);
      src.connect(filter);envelope(src,filter,delay,duration,volume,attack);
    }
    function tone(delay,duration,from,to,volume,attack=.025,type='sine'){
      const src=audio.createOscillator();src.type=type;src.frequency.setValueAtTime(from,now+delay);
      src.frequency.exponentialRampToValueAtTime(to,now+delay+duration);
      envelope(src,src,delay,duration,volume,attack);
    }
    switch(id){
      case 'fire': air(0,.58,1700,280,.24,.06);break;
      case 'thunder':
        air(.14,.18,2100,240,.34,.012);
        air(.21,1.48,380,55,.72,.11);tone(.23,1.19,92,41,.29,.09);
        air(.54,.91,222,64,.39,.14);break;
      case 'blizzard': air(0,1.10,2200,670,.37,.19,'bandpass');tone(.14,.74,770,510,.044,.23);break;
      case 'surf': air(0,1.12,480,2200,.48,.24);air(.18,.86,1900,240,.48,.045);break;
      case 'sand': air(0,.72,1400,800,.33,.10,'highpass');air(.22,.52,2700,980,.25,.08,'bandpass');break;
      case 'petals': air(0,.63,2200,1200,.14,.19,'bandpass');tone(.06,.46,800,1000,.045,.12);break;
      case 'frost': [1080,1645,2440].forEach((hz,i)=>tone(.083*i,.50,hz,hz*.997,.085/(1+i*.3),.005));break;
      case 'fireflies': [870,1310,980].forEach((hz,i)=>tone(.14*i,.25,hz,hz*1.05,.05,.05));break;
      case 'aurora': [218,327,438].forEach((hz,i)=>tone(.06*i,1.2,hz*.97,hz,.082,.25));break;
      case 'meteor': tone(0,.46,1400,140,.12,.04,'triangle');air(.32,.67,740,90,.48,.03);break;
    }
  }
  return {play,stop};
}

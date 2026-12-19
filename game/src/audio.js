// Procedural WebAudio: engine, wind, chimes. No audio files.
'use strict';
const SkyAudio=(()=>{
  let ctx=null,engine=null,engineGain=null,windGain=null,muted=false;
  function ensure(){
    if(ctx){if(ctx.state==='suspended')ctx.resume();return;}
    try{
      ctx=new (window.AudioContext||window.webkitAudioContext)();
      const master=ctx.createGain();master.gain.value=muted?0:0.5;master.connect(ctx.destination);
      SkyAudio._master=master;
      engine=ctx.createOscillator();engine.type='sawtooth';engine.frequency.value=70;
      const filt=ctx.createBiquadFilter();filt.type='lowpass';filt.frequency.value=420;
      engineGain=ctx.createGain();engineGain.gain.value=0;
      engine.connect(filt).connect(engineGain).connect(master);engine.start();
      const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
      const src=ctx.createBufferSource();src.buffer=buf;src.loop=true;
      const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=700;bp.Q.value=0.6;
      windGain=ctx.createGain();windGain.gain.value=0;
      src.connect(bp).connect(windGain).connect(master);src.start();
    }catch(e){/* audio is optional */}
  }
  function update(throttle,speed,flying){
    if(!ctx)return;
    const t=ctx.currentTime;
    engine.frequency.setTargetAtTime(55+throttle*95+speed*0.12,t,0.08);
    engineGain.gain.setTargetAtTime(flying?0.028+throttle*0.05:0,t,0.1);
    windGain.gain.setTargetAtTime(flying?Math.min(0.09,speed*0.00045):0,t,0.15);
  }
  function tone(freq,dur,type,vol,when){
    if(!ctx)return;const t=ctx.currentTime+(when||0);
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type=type||'sine';o.frequency.value=freq;
    g.gain.setValueAtTime(vol||0.12,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g).connect(SkyAudio._master);o.start(t);o.stop(t+dur+0.02);
  }
  return {ensure,update,
    chime(){tone(880,0.25,'sine',0.14);tone(1318,0.35,'sine',0.11,0.09);},
    thud(){tone(64,0.5,'triangle',0.3);tone(42,0.7,'sine',0.3,0.03);},
    fanfare(){[523,659,784,1046].forEach((f,i)=>tone(f,0.4,'triangle',0.14,i*0.12));},
    click(){tone(660,0.06,'square',0.04);},
    setMuted(m){muted=m;if(SkyAudio._master)SkyAudio._master.gain.value=m?0:0.5;},
    get muted(){return muted;}};
})();
window.SkyAudio=SkyAudio;

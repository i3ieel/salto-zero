"use strict";
/* SALTO ZERO v0.5.0 — arena shooter 2D original.
   HTML5 Canvas + JavaScript puro, sem dependências externas (offline).
   Todo o conteúdo (arte, nomes, mapa, sons) é original, desenhado/sintetizado em código. */

// ---------------------------------------------------------------- util
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const dist2=(ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
const $=id=>document.getElementById(id);
function angDiff(a,b){let d=a-b;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d;}

const canvas=$("game"), ctx=canvas.getContext("2d");
let VW=1280, VH=720, DPR=1;
function resize(){
  DPR=Math.min(window.devicePixelRatio||1,2);
  VW=window.innerWidth; VH=window.innerHeight;
  canvas.width=Math.round(VW*DPR); canvas.height=Math.round(VH*DPR);
  $("rotateHint").classList.toggle("hidden", !(VH>VW && state.mode==="playing"));
}
window.addEventListener("resize",resize);

// ---------------------------------------------------------------- configurações / salvamento
const SAVE_KEY="salto-zero-save-v1";
const CONTROL_SCHEMES=["joystick","joystickJump","arrows"];
const DEFAULT_LAYOUT={
  left:{x:0.055,y:0.855,s:1}, right:{x:0.145,y:0.855,s:1},
  joystick:{x:0.105,y:0.79,s:1.08},
  jump:{x:0.925,y:0.60,s:0.92}, reload:{x:0.925,y:0.40,s:0.78},
  aimJoy:{x:0.855,y:0.80,s:1},
};
let settings={volume:80,mute:false,music:true,musicVolume:55,camera:"normal",
  btnSize:100,btnOpacity:55,controlScheme:"arrows",aimMode:"joystick",
  mapChoice:"aurora",lastMap:"aurora",
  layout:JSON.parse(JSON.stringify(DEFAULT_LAYOUT))};
let best=null;
try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(raw){const sv=JSON.parse(raw); if(sv.settings)settings=Object.assign(settings,sv.settings); best=sv.best||null;}
}catch(e){}
if(!["perto","normal","longe"].includes(settings.camera))settings.camera="normal";
if(!CONTROL_SCHEMES.includes(settings.controlScheme))settings.controlScheme="arrows";
if(!["joystick","touch"].includes(settings.aimMode))settings.aimMode="joystick";
if(typeof settings.musicVolume!=="number")settings.musicVolume=55;
settings.layout=settings.layout||{};
const hadAimJoy=!!settings.layout.aimJoy;
for(const k of Object.keys(DEFAULT_LAYOUT)){
  const d=DEFAULT_LAYOUT[k],v=settings.layout[k]||{};
  settings.layout[k]={
    x:clamp(typeof v.x==="number"?v.x:d.x,0.03,0.97),
    y:clamp(typeof v.y==="number"?v.y:d.y,0.08,0.96),
    s:clamp(typeof v.s==="number"?v.s:d.s,0.7,1.5),
  };
}
if(!hadAimJoy&&settings.layout.jump&&settings.layout.jump.y>0.75){
  // save da v0.3: PULAR ficava onde entra o joystick de mira; sobe PULAR/RECARREGAR
  settings.layout.jump={x:0.925,y:0.60,s:settings.layout.jump.s||0.92};
  settings.layout.reload={x:0.925,y:0.40,s:(settings.layout.reload&&settings.layout.reload.s)||0.78};
}
function save(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({settings,best}));}catch(e){}
  applyControlSettings();
}
const CONTROL_ELS={left:"btnLeft",right:"btnRight",joystick:"joystick",jump:"btnJump",reload:"btnReload",aimJoy:"aimJoystick"};
const CONTROL_BASE={left:66,right:66,joystick:112,jump:72,reload:58,aimJoy:104};
function controlsForScheme(scheme){
  let base;
  if(scheme==="joystick")base=["joystick","reload"];
  else if(scheme==="joystickJump")base=["joystick","jump","reload"];
  else base=["left","right","jump","reload"];
  if(settings.aimMode==="joystick")base.push("aimJoy");
  return base;
}
function applyControlSettings(){
  const wrap=$("wrap");
  wrap.style.setProperty("--btnScale",(settings.btnSize/100).toFixed(2));
  wrap.style.setProperty("--btnOpacity",(settings.btnOpacity/100).toFixed(2));
  const visible=controlsForScheme(settings.controlScheme);
  for(const [key,id] of Object.entries(CONTROL_ELS)){
    const el=$(id); if(!el||!el.style)continue;
    const pos=settings.layout[key]||DEFAULT_LAYOUT[key];
    const size=Math.round(CONTROL_BASE[key]*(settings.btnSize/100)*pos.s);
    el.style.left=(pos.x*100)+"%";
    el.style.top=(pos.y*100)+"%";
    el.style.width=size+"px"; el.style.height=size+"px";
    el.style.display=visible.includes(key)?"flex":"none";
    el.classList.toggle("selected",layoutSelected===key);
  }
  if(masterGain)masterGain.gain.value=settings.mute?0:(settings.volume/100)*0.9;
  updateMusicGain();
}
function setControlScheme(scheme){
  if(!CONTROL_SCHEMES.includes(scheme))return;
  settings.controlScheme=scheme;
  touch.left=touch.right=false;touch.joyX=0;touch.joyY=0;touch.joyUp=false;
  save();syncControlSchemeUI();refreshTouchUI();
}
function resetLayout(){
  settings.layout=JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
  save();refreshTouchUI();
}
function showBest(){
  $("bestLine").textContent=best?`★ Melhor resultado: ${best.kills} abates${best.won?" · vitória 🏆":""}`:"";
}
const CAMERA_VIEWS={perto:1040,normal:1400,longe:1760};
function cameraZoom(){return VW/(CAMERA_VIEWS[settings.camera]||1400);}
function setCamera(v){
  if(!CAMERA_VIEWS[v])return;
  settings.camera=v;save();syncCameraUI();
}

// ---------------------------------------------------------------- áudio (WebAudio sintetizado)
// Barramentos separados: sons (SFX) e música, com compressor no final para
// nenhum tiro estourar/clipar mesmo com vários bots atirando juntos.
let AC=null, masterGain=null, sfxGain=null, musicGain=null, musicTimer=null, musicStep=0, musicNextTime=0;
let reverbSend=null, musicDelaySend=null;
const audioStats={shots:0,musicSteps:0,lastShotAt:0};
function initAudio(){
  if(AC){ if(AC.state==="suspended")AC.resume(); return; }
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    const comp=AC.createDynamicsCompressor();
    comp.threshold.value=-16;comp.knee.value=22;comp.ratio.value=7;
    comp.attack.value=0.002;comp.release.value=0.16;
    comp.connect(AC.destination);
    masterGain=AC.createGain();masterGain.connect(comp);
    sfxGain=AC.createGain();sfxGain.gain.value=1;sfxGain.connect(masterGain);
    musicGain=AC.createGain();musicGain.gain.value=0;musicGain.connect(masterGain);
    // reverberação de arena (impulso gerado) + eco ritmado da trilha
    try{
      const conv=AC.createConvolver();
      const len=Math.floor(AC.sampleRate*1.15), imp=AC.createBuffer(2,len,AC.sampleRate);
      for(let ch=0;ch<2;ch++){const d=imp.getChannelData(ch);
        for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
      conv.buffer=imp;
      const wet=AC.createGain();wet.gain.value=0.5;
      conv.connect(wet);wet.connect(masterGain);
      reverbSend=AC.createGain();reverbSend.gain.value=0.34;reverbSend.connect(conv);
      const delay=AC.createDelay(1);delay.delayTime.value=60/132*0.75;
      const fb=AC.createGain();fb.gain.value=0.34;
      const dFilter=AC.createBiquadFilter();dFilter.type="lowpass";dFilter.frequency.value=2600;
      const dWet=AC.createGain();dWet.gain.value=0.4;
      delay.connect(dFilter);dFilter.connect(fb);fb.connect(delay);
      dFilter.connect(dWet);dWet.connect(musicGain);
      musicDelaySend=AC.createGain();musicDelaySend.gain.value=0.5;musicDelaySend.connect(delay);
    }catch(e){reverbSend=null;musicDelaySend=null;}
    applyControlSettings();startMusic();
  }catch(e){ AC=null; }
}
function outNode(dest,vol,pan){
  const g=AC.createGain();g.gain.value=vol;
  let head=g;
  if(pan&&AC.createStereoPanner){
    const pn=AC.createStereoPanner();pn.pan.value=clamp(pan,-0.85,0.85);
    g.connect(pn);head=pn;
  }
  head.connect(dest||sfxGain);
  if(!dest&&reverbSend)head.connect(reverbSend);
  return g;
}
function tone(freq,dur,type,vol,slideTo,delay,dest,pan,when){
  if(!AC)return;
  const t=when||(AC.currentTime+(delay||0));
  const o=AC.createOscillator(), g=outNode(dest,0.0001,pan);
  o.type=type||"square"; o.frequency.setValueAtTime(Math.max(24,freq),t);
  if(slideTo)o.frequency.exponentialRampToValueAtTime(Math.max(24,slideTo),t+dur);
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol||0.15),t+0.006);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); o.start(t); o.stop(t+dur+0.03);
}
// instrumento com filtro e envelope (baixo, pad, melodia) — timbre de produção, não bloquinho
function inst(freq,dur,type,vol,opts){
  if(!AC)return;opts=opts||{};
  const t=opts.when||AC.currentTime;
  const o=AC.createOscillator();o.type=type||"sawtooth";o.frequency.value=freq;
  if(opts.detune)o.detune.value=opts.detune;
  if(opts.vibrato){const lfo=AC.createOscillator(),lg=AC.createGain();
    lfo.frequency.value=5.2;lg.gain.value=freq*0.006;lfo.connect(lg);lg.connect(o.frequency);
    lfo.start(t);lfo.stop(t+dur+0.05);}
  const f=AC.createBiquadFilter();f.type="lowpass";f.Q.value=opts.q||0.8;
  f.frequency.setValueAtTime(opts.filter||1800,t);
  if(opts.filterEnd)f.frequency.exponentialRampToValueAtTime(Math.max(60,opts.filterEnd),t+dur);
  const g=AC.createGain();
  const atk=opts.attack||0.008;
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol),t+atk);
  g.gain.setTargetAtTime(Math.max(0.0002,vol*(opts.sustain==null?0.55:opts.sustain)),t+atk,dur*0.32);
  g.gain.setTargetAtTime(0.0001,t+Math.max(atk,dur-0.05),0.045);
  o.connect(f);f.connect(g);g.connect(opts.dest||musicGain);
  if(opts.echo&&musicDelaySend)g.connect(musicDelaySend);
  o.start(t);o.stop(t+dur+0.25);
}
let noiseBuffer=null;
function noiseBurst(dur,vol,filterFreq,delay,opts){
  if(!AC)return;
  opts=opts||{};
  const t=opts.when||(AC.currentTime+(delay||0));
  if(!noiseBuffer){
    noiseBuffer=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);
    const d=noiseBuffer.getChannelData(0);
    let last=0;
    for(let i=0;i<d.length;i++){const w=Math.random()*2-1;last=(last+0.22*w)/1.22;d[i]=(w*0.72+last*0.85)*0.8;}
  }
  const src=AC.createBufferSource(); src.buffer=noiseBuffer; src.loop=true;
  src.playbackRate.value=opts.rate||1;
  const f=AC.createBiquadFilter();
  f.type=opts.type||"lowpass"; f.frequency.value=filterFreq||1200; f.Q.value=opts.q||0.7;
  if(opts.slideTo)f.frequency.exponentialRampToValueAtTime(Math.max(40,opts.slideTo),t+dur);
  const g=outNode(opts.dest,0.0001,opts.pan);
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol),t+(opts.attack||0.004));
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  src.connect(f); f.connect(g); src.start(t,Math.random()*0.7); src.stop(t+dur+0.03);
}
// Tiro com corpo: estalo inicial + corpo grave + mecanismo. v = volume (distância).
function gunshot(v,pan,cfg){
  if(!AC)return;
  const j=rand(0.96,1.045); // variação leve para não enjoar na repetição
  noiseBurst(cfg.crackDur,0.34*v,cfg.crackHz,0,{type:"highpass",pan,rate:j});
  noiseBurst(cfg.bodyDur,0.42*v,cfg.bodyHz,0,{type:"lowpass",slideTo:cfg.bodyHz*0.32,pan,rate:j});
  tone(cfg.thump*j,cfg.thumpDur,"sine",0.34*v,cfg.thump*0.32,0,null,pan);
  if(cfg.click)noiseBurst(0.035,0.10*v,4200,cfg.click,{type:"bandpass",q:2.2,pan});
  if(cfg.tail)noiseBurst(cfg.tail,0.10*v,900,0.03,{type:"lowpass",slideTo:220,pan});
  audioStats.shots++;audioStats.lastShotAt=performance.now();
}
function energyShot(v,pan,base,slide,dur,type){
  if(!AC)return;
  const j=rand(0.97,1.03);
  tone(base*j,dur,type||"sawtooth",0.15*v,slide,0,null,pan);
  tone(base*2.02*j,dur*0.72,"sine",0.09*v,slide*1.8,0,null,pan);
  noiseBurst(dur*0.8,0.07*v,5200,0,{type:"bandpass",q:1.4,slideTo:1800,pan});
  audioStats.shots++;audioStats.lastShotAt=performance.now();
}
const SFX={
  pistol(v,pan){gunshot(v,pan,{crackDur:0.07,crackHz:1500,bodyDur:0.16,bodyHz:2400,thump:210,thumpDur:0.11,click:0.055});},
  smg(v,pan){gunshot(v*0.82,pan,{crackDur:0.045,crackHz:2100,bodyDur:0.09,bodyHz:3000,thump:260,thumpDur:0.07,click:0.04});},
  rifle(v,pan){gunshot(v,pan,{crackDur:0.06,crackHz:1700,bodyDur:0.17,bodyHz:2700,thump:190,thumpDur:0.12,click:0.07,tail:0.12});},
  shotgun(v,pan){gunshot(v*1.15,pan,{crackDur:0.09,crackHz:900,bodyDur:0.34,bodyHz:1500,thump:120,thumpDur:0.24,click:0.16,tail:0.3});},
  sniper(v,pan){gunshot(v*1.1,pan,{crackDur:0.08,crackHz:1300,bodyDur:0.42,bodyHz:2100,thump:105,thumpDur:0.3,click:0.22,tail:0.5});},
  heavy(v,pan){gunshot(v,pan,{crackDur:0.055,crackHz:1100,bodyDur:0.15,bodyHz:1800,thump:150,thumpDur:0.11,click:0.05});},
  grenade(v,pan){tone(190,0.2,"sine",0.3*v,62,0,null,pan);noiseBurst(0.16,0.2*v,800,0,{slideTo:240,pan});noiseBurst(0.04,0.1*v,3000,0.02,{type:"bandpass",q:2,pan});},
  rail(v,pan){energyShot(v,pan,1650,110,0.34,"sawtooth");tone(72,0.3,"sine",0.26*v,38,0,null,pan);},
  rocket(v,pan){noiseBurst(0.5,0.3*v,1100,0,{slideTo:300,pan,attack:0.02});tone(160,0.42,"sawtooth",0.12*v,58,0,null,pan);noiseBurst(0.1,0.16*v,2600,0,{type:"highpass",pan});},
  energy(v,pan){energyShot(v*0.9,pan,1180,430,0.11,"square");},
  plasma(v,pan){energyShot(v,pan,540,1380,0.24,"sine");tone(270,0.22,"triangle",0.12*v,690,0,null,pan);},
  cryo(v,pan){noiseBurst(0.24,0.16*v,6800,0,{type:"highpass",slideTo:2400,pan});tone(1720,0.2,"sine",0.1*v,2380,0,null,pan);tone(860,0.16,"triangle",0.07*v,1240,0.03,null,pan);},
  explosion(v,pan){v=v||1;noiseBurst(0.7,0.5*v,620,0,{slideTo:90,pan});tone(96,0.62,"sine",0.42*v,30,0,null,pan);noiseBurst(0.16,0.2*v,2400,0,{type:"highpass",pan});},
  jump(){tone(320,0.15,"sine",0.09,590);noiseBurst(0.08,0.035,1400,0,{type:"bandpass",q:1.2});},
  thruster(v,pan){noiseBurst(0.34,0.16*(v||1),1750,0,{slideTo:700,pan,attack:0.02});tone(430,0.27,"sawtooth",0.05*(v||1),790,0,null,pan);},
  pickup(){tone(680,0.09,"triangle",0.16);tone(1020,0.14,"triangle",0.16,null,0.07);noiseBurst(0.05,0.05,3600,0,{type:"bandpass",q:2});},
  heal(){tone(540,0.13,"sine",0.15);tone(810,0.18,"sine",0.15,null,0.1);tone(1080,0.2,"sine",0.09,null,0.2);},
  shieldUp(){tone(420,0.22,"sine",0.14,980);tone(840,0.26,"triangle",0.1,1560,0.05);},
  hurt(){tone(210,0.13,"square",0.12,105);noiseBurst(0.08,0.08,900);},
  hit(){tone(1250,0.045,"sine",0.07);},
  portal(v,pan){tone(240,0.42,"sine",0.16*(v||1),1480,0,null,pan);tone(480,0.42,"triangle",0.1*(v||1),1960,0.05,null,pan);noiseBurst(0.32,0.06*(v||1),3200,0,{type:"bandpass",q:1.4,pan});},
  death(v,pan){tone(430,0.48,"sawtooth",0.13*(v||1),58,0,null,pan);noiseBurst(0.34,0.16*(v||1),820,0,{pan});},
  reloadStart(v,pan){noiseBurst(0.045,0.13*(v||1),2800,0,{type:"bandpass",q:2.4,pan});tone(300,0.05,"square",0.05*(v||1),190,0.02,null,pan);},
  reloadEnd(v,pan){noiseBurst(0.04,0.12*(v||1),3400,0,{type:"bandpass",q:2.4,pan});tone(560,0.06,"square",0.06*(v||1),760,0.045,null,pan);},
  reload(){SFX.reloadStart(1,0);},
  empty(){tone(920,0.04,"square",0.07);noiseBurst(0.03,0.06,3800,0,{type:"bandpass",q:2});},
  respawn(){tone(460,0.11,"sine",0.11);tone(920,0.18,"sine",0.11,null,0.09);},
  ui(){tone(760,0.06,"triangle",0.08,980);},
  win(){[523,659,784,1046].forEach((f,i)=>tone(f,0.34,"triangle",0.18,null,i*0.16));},
  lose(){[392,330,262].forEach((f,i)=>tone(f,0.38,"triangle",0.16,null,i*0.2));},
  tie(){[440,440,587].forEach((f,i)=>tone(f,0.32,"triangle",0.16,null,i*0.18));},
  shieldBreak(v,pan){noiseBurst(0.28,0.22*(v||1),5200,0,{type:"highpass",slideTo:1400,pan});
    tone(1560,0.24,"sine",0.13*(v||1),420,0,null,pan);tone(2340,0.16,"triangle",0.08*(v||1),900,0.03,null,pan);},
  shieldHit(v,pan){tone(1180,0.09,"sine",0.08*(v||1),760,0,null,pan);
    noiseBurst(0.06,0.05*(v||1),4600,0,{type:"bandpass",q:2,pan});},
  weaponBreak(v,pan){noiseBurst(0.16,0.2*(v||1),2600,0,{type:"bandpass",q:1.2,slideTo:500,pan});
    tone(340,0.2,"square",0.1*(v||1),90,0,null,pan);
    noiseBurst(0.05,0.12*(v||1),3800,0.09,{type:"bandpass",q:2.4,pan});},
  durabilityWarn(){tone(980,0.09,"square",0.07);tone(980,0.09,"square",0.07,null,0.14);},
  swap(v,pan){noiseBurst(0.05,0.09*(v||1),3000,0,{type:"bandpass",q:2.2,pan});
    tone(520,0.07,"triangle",0.07*(v||1),780,0.04,null,pan);},
  land(v,pan){noiseBurst(0.1,0.1*(v||1),420,0,{slideTo:140,pan});tone(95,0.1,"sine",0.1*(v||1),52,0,null,pan);},
  killConfirm(){tone(880,0.1,"triangle",0.14);tone(1318,0.18,"triangle",0.14,null,0.08);},
  splash(){noiseBurst(0.7,0.1,900,0,{type:"bandpass",q:0.8,slideTo:3400,attack:0.25});
    tone(220,0.8,"sine",0.12,440,0.1);tone(440,0.7,"triangle",0.08,880,0.28);},
  mapPick(){tone(660,0.1,"triangle",0.13);tone(990,0.16,"triangle",0.13,null,0.09);},
};
// Volume/pan pelo distância até o jogador (tiros dos bots longe soam longe)
function sfxAt(name,x,y,base){
  if(!AC||!SFX[name])return;
  let v=base==null?1:base,pan=0;
  if(player&&typeof x==="number"){
    const d=Math.hypot(x-player.x,y-player.y);
    v*=clamp(1.15-d/1250,0.06,1);
    pan=clamp((x-player.x)/760,-0.8,0.8);
  }
  SFX[name](v,pan);
}
// Trilha original produzida em código: bateria, baixo com filtro, pads
// desafinados, cordas e melodia com eco. Menu = tema calmo; partida = tema
// intenso. Nada de chiptune/bloquinho: timbres filtrados e reverberação.
const MUSIC_CHORDS=[
  {root:110.0, notes:[220.0,261.63,329.63,440.0]},   // Lá menor
  {root:87.31, notes:[174.61,220.0,261.63,349.23]},  // Fá
  {root:130.81,notes:[261.63,329.63,392.0,523.25]},  // Dó
  {root:98.0,  notes:[196.0,246.94,293.66,392.0]},   // Sol
];
// melodia (índices na escala do acorde, -1 = pausa), 4 compassos de 16 passos
const MUSIC_LEAD=[
  3,-1,2,-1, 1,-1,2,3, -1,-1,2,-1, 1,-1,-1,-1,
  2,-1,3,-1, 2,-1,1,-1, 0,-1,1,2, -1,-1,-1,-1,
  3,-1,-1,2, 3,-1,2,1, 2,-1,-1,-1, 1,-1,2,-1,
  1,-1,2,-1, 3,-1,2,-1, 1,0,-1,-1, -1,-1,-1,-1,
];
function musicBpm(){return state.mode==="playing"?132:96;}
function musicTargetGain(){
  if(!settings.music||settings.mute)return 0;
  const base=(settings.musicVolume/100)*0.5;
  if(state.mode==="playing")return base;
  if(state.mode==="menu"||state.mode==="splash"||state.mode==="mapSelect")return base*0.55;
  return base*0.16; // pausa/configurações/layout/fim: abaixa, não some
}
function updateMusicGain(){
  if(!AC||!musicGain)return;
  musicGain.gain.setTargetAtTime(musicTargetGain(),AC.currentTime,0.18);
}
function scheduleMusicStep(step,when){
  const bar=Math.floor(step/16)%4, s16=step%16, chord=MUSIC_CHORDS[bar];
  const intense=state.mode==="playing";
  const dest=musicGain;
  // pad de cordas: acorde inteiro, ataque lento, duas vozes desafinadas
  if(s16===0){
    for(const f of chord.notes.slice(0,3)){
      inst(f,60/musicBpm()*4.2,"sawtooth",intense?0.020:0.026,
        {when,dest,filter:950,filterEnd:620,attack:0.5,sustain:0.8,detune:-6});
      inst(f,60/musicBpm()*4.2,"sawtooth",intense?0.016:0.021,
        {when,dest,filter:820,filterEnd:540,attack:0.6,sustain:0.8,detune:7});
    }
    // raiz grave de orquestra
    inst(chord.root/2,60/musicBpm()*3.6,"sine",0.10,{when,dest,filter:300,attack:0.08,sustain:0.7});
  }
  if(intense){
    // bateria produzida: bumbo com clique, caixa com corpo, chimbal fechado/aberto
    if(s16%4===0||s16===10){
      tone(128,0.17,"sine",0.52,40,0,dest,0,when);
      noiseBurst(0.02,0.10,3800,0,{type:"highpass",dest,when});
    }
    if(s16===4||s16===12){
      noiseBurst(0.13,0.20,1850,0,{type:"bandpass",q:0.8,dest,when});
      tone(196,0.09,"triangle",0.12,150,0,dest,0,when);
    }
    if(s16%2===0)noiseBurst(s16===14?0.16:0.035,s16%4===2?0.07:0.04,8200,0,{type:"highpass",dest,when});
    // baixo ritmado com filtro que abre
    if(s16%2===0){
      const bn=chord.root*(s16===14?1.5:s16===6?1.189:1);
      inst(bn,0.20,"sawtooth",0.115,{when,dest,filter:820,filterEnd:240,q:4,attack:0.006,sustain:0.4});
      inst(bn/2,0.20,"sine",0.15,{when,dest,filter:260,attack:0.005,sustain:0.5});
    }
    // melodia com vibrato e eco
    const li=MUSIC_LEAD[(bar*16+s16)%64];
    if(li>=0){
      const f=chord.notes[li]*2;
      inst(f,0.34,"triangle",0.085,{when,dest,filter:3200,attack:0.012,sustain:0.5,vibrato:true,echo:true});
      inst(f,0.30,"sawtooth",0.022,{when,dest,filter:2100,filterEnd:900,attack:0.015,sustain:0.4,echo:true});
    }
  }else{
    // tema de menu: piano elétrico suave + baixo redondo, sem bateria pesada
    if(s16%8===0)tone(96,0.22,"sine",0.16,48,0,dest,0,when);
    if(s16%4===2)noiseBurst(0.05,0.028,7000,0,{type:"highpass",dest,when});
    if(s16%8===0){
      const bn=chord.root;
      inst(bn,0.9,"sine",0.13,{when,dest,filter:420,attack:0.02,sustain:0.6});
      inst(bn*2,0.7,"triangle",0.045,{when,dest,filter:900,attack:0.02,sustain:0.5});
    }
    const li=MUSIC_LEAD[(bar*16+s16)%64];
    if(li>=0&&s16%2===0){
      const f=chord.notes[li]*2;
      inst(f,0.8,"sine",0.075,{when,dest,filter:2400,attack:0.01,sustain:0.35,echo:true});
      inst(f*2,0.5,"sine",0.020,{when,dest,filter:3000,attack:0.01,sustain:0.25,echo:true});
    }
  }
  audioStats.musicSteps++;
}
function startMusic(){
  if(musicTimer||!AC)return;
  musicNextTime=AC.currentTime+0.06;
  musicTimer=setInterval(()=>{
    if(!AC)return;
    updateMusicGain();
    const stepDur=60/musicBpm()/4;
    while(musicNextTime<AC.currentTime+0.24){
      scheduleMusicStep(musicStep,musicNextTime);
      musicStep++;musicNextTime+=stepDur;
    }
  },90);
}

// ---------------------------------------------------------------- mapas (4, originais)
// Sem paredes/obstáculos sólidos (pedido do Gabriel): circulação aberta,
// só plataformas one-way e portais no chão. Cada mapa tem layout, tema,
// portais e pontos de spawn próprios.
const WORLD={w:3400,h:1700};
const GRAV=1850;
const _P=(x,y,w)=>({x,y,w,h:24});
const _G=()=>({x:0,y:1580,w:3400,h:120,ground:true});
const MAPS=[
{ id:"aurora", name:"Estação Aurora", desc:"Arena orbital clássica, plataformas em 7 níveis",
  theme:{sky:["#160a38","#2a1160","#1a0b40","#0b0618"],neb:["rgba(124,58,237,0.30)","rgba(14,165,233,0.18)"],
    planet:["#c4a6ff","#7c3aed","#2e1065"],plat:["#58469f","#3a2a78","#1c1145"],accent:"#7df3ff",prop:"planet"},
  structures:[
    {kind:"ship",x:1980,y:680,s:0.95},{kind:"antenna",x:350,y:505,s:1},
    {kind:"antenna",x:1350,y:900,s:0.9},{kind:"antenna",x:3050,y:505,s:1,flip:-1},{kind:"bridge",x:850,y:1152,w:760},
    {kind:"bridge",x:2050,y:732,w:720},{kind:"dock",x:1700,y:1392,w:820}],
  platforms:[_G(),
    _P(120,1370,500),_P(940,1390,520),_P(1940,1390,520),_P(2780,1370,500),
    _P(420,1150,480),_P(1280,1140,840),_P(2500,1150,480),
    _P(180,940,460),_P(1050,940,460),_P(1890,940,460),_P(2760,940,460),
    _P(520,730,460),_P(1420,730,560),_P(2420,730,460),
    _P(240,530,460),_P(1150,530,460),_P(1790,530,460),_P(2700,530,460),
    _P(700,340,440),_P(1460,340,480),_P(2260,340,440),_P(1500,180,400)],
  portals:[{x:180,y:1548},{x:3220,y:1548},{x:420,y:498},{x:2980,y:498},{x:1700,y:698}],
  spawns:[{x:260,y:1480},{x:3140,y:1480},{x:1450,y:1480},{x:1950,y:1480},
    {x:400,y:850},{x:3000,y:850},{x:1700,y:1040},{x:800,y:640},
    {x:2600,y:640},{x:1700,y:250},{x:920,y:250},{x:2480,y:250}],
  weaponPoints:[{x:370,y:1336},{x:1200,y:1356},{x:2200,y:1356},{x:3030,y:1336},
    {x:660,y:1116},{x:1550,y:1106},{x:2740,y:1116},
    {x:410,y:906},{x:1280,y:906},{x:2120,y:906},{x:2990,y:906},
    {x:750,y:696},{x:1550,y:696},{x:2650,y:696},
    {x:470,y:496},{x:1380,y:496},{x:2020,y:496},{x:2930,y:496},
    {x:920,y:306},{x:1700,y:306},{x:2480,y:306},{x:1700,y:146}],
  supplyPoints:[{x:900,y:1546},{x:2500,y:1546},{x:520,y:1116},{x:2880,y:1116},
    {x:580,y:906},{x:2820,y:906},{x:900,y:696},{x:2500,y:696},
    {x:620,y:496},{x:2780,y:496},{x:1200,y:1546},{x:2200,y:1546},
    {x:1600,y:146},{x:1050,y:1356},{x:2350,y:1356}]},
{ id:"hangar", name:"Hangar do Reator", desc:"Núcleo de energia no centro, anéis de plataformas",
  theme:{sky:["#0a1428","#12304a","#1a1030","#070a18"],neb:["rgba(255,122,26,0.20)","rgba(20,184,166,0.20)"],
    planet:["#ffd9ae","#f97316","#431407"],plat:["#3f5a72","#274156","#101e2c"],accent:"#ffb35c",prop:"reactor"},
  structures:[
    {kind:"reactorMachine",x:1700,y:875,s:1.2},{kind:"crane",x:1700,y:430,w:1900},
    {kind:"tank",x:1350,y:1260,s:0.8},{kind:"tank",x:2050,y:1260,s:0.8,flip:-1},
    {kind:"pipes",x:850,y:1162,w:760},{kind:"pipes",x:2350,y:722,w:720}],
  platforms:[_G(),
    _P(100,1390,560),_P(980,1390,620),_P(1920,1390,620),_P(2740,1390,560),
    _P(520,1160,520),_P(1440,1160,520),_P(2360,1160,520),
    _P(160,940,480),_P(880,940,480),_P(2040,940,480),_P(2760,940,480),
    _P(620,720,560),_P(1420,720,560),_P(2220,720,560),
    _P(260,510,500),_P(1150,510,500),_P(1750,510,500),_P(2640,510,500),
    _P(760,320,520),_P(2120,320,520),_P(1450,170,500)],
  portals:[{x:240,y:1548},{x:3160,y:1548},{x:500,y:478},{x:2900,y:478},{x:1700,y:688}],
  spawns:[{x:340,y:1480},{x:3060,y:1480},{x:1290,y:1480},{x:2110,y:1480},
    {x:400,y:850},{x:3000,y:850},{x:1700,y:1070},{x:900,y:630},
    {x:2500,y:630},{x:1700,y:80},{x:1020,y:230},{x:2380,y:230}],
  weaponPoints:[{x:380,y:1356},{x:1290,y:1356},{x:2110,y:1356},{x:3020,y:1356},
    {x:780,y:1126},{x:1700,y:1126},{x:2620,y:1126},
    {x:400,y:906},{x:1120,y:906},{x:2280,y:906},{x:3000,y:906},
    {x:900,y:686},{x:1700,y:686},{x:2500,y:686},
    {x:510,y:476},{x:1400,y:476},{x:2000,y:476},{x:2890,y:476},
    {x:1020,y:286},{x:2380,y:286},{x:1700,y:136}],
  supplyPoints:[{x:820,y:1546},{x:2580,y:1546},{x:640,y:1126},{x:2760,y:1126},
    {x:560,y:906},{x:2840,y:906},{x:1020,y:686},{x:2380,y:686},
    {x:700,y:476},{x:2700,y:476},{x:1120,y:1546},{x:2280,y:1546},
    {x:1580,y:136},{x:1180,y:1356},{x:2220,y:1356}]},
{ id:"neon", name:"Terraços de Neon", desc:"Telhados da cidade futurista, saltos longos",
  theme:{sky:["#120826","#33104f","#1c0b3d","#09051a"],neb:["rgba(255,110,231,0.20)","rgba(56,200,255,0.18)"],
    planet:["#ffd7fb","#c026d3","#3b0764"],plat:["#5b3a8a","#3b2566","#1a0f38"],accent:"#ff6ee7",prop:"city"},
  structures:[
    {kind:"bridge",x:760,y:982,w:820},{kind:"bridge",x:2240,y:772,w:840},
    {kind:"waterTower",x:1400,y:1120,s:0.85},{kind:"waterTower",x:2300,y:900,s:0.85,flip:-1},
    {kind:"billboard",x:1900,y:920,s:0.85},{kind:"billboard",x:850,y:650,s:0.8}],
  platforms:[_G(),
    _P(80,1400,620),_P(1180,1400,420),_P(2100,1400,620),_P(2980,1400,340),
    _P(480,1190,460),_P(1420,1190,700),_P(2480,1190,460),
    _P(140,980,520),_P(980,980,420),_P(1760,980,520),_P(2680,980,520),
    _P(560,770,620),_P(1580,770,420),_P(2320,770,620),
    _P(220,560,460),_P(1040,560,620),_P(1980,560,460),_P(2820,560,420),
    _P(720,350,520),_P(1680,350,620),_P(1240,180,420),_P(2160,180,420)],
  portals:[{x:200,y:1548},{x:3200,y:1548},{x:450,y:528},{x:3000,y:528},{x:1790,y:738}],
  spawns:[{x:390,y:1480},{x:3010,y:1480},{x:1390,y:1480},{x:2410,y:1480},
    {x:400,y:890},{x:2940,y:890},{x:1770,y:1100},{x:870,y:680},
    {x:2630,y:680},{x:1450,y:90},{x:2370,y:90},{x:1990,y:260}],
  weaponPoints:[{x:390,y:1366},{x:1390,y:1366},{x:2410,y:1366},{x:3150,y:1366},
    {x:710,y:1156},{x:1770,y:1156},{x:2710,y:1156},
    {x:400,y:946},{x:1190,y:946},{x:2020,y:946},{x:2940,y:946},
    {x:870,y:736},{x:1790,y:736},{x:2630,y:736},
    {x:450,y:526},{x:1350,y:526},{x:2210,y:526},{x:3030,y:526},
    {x:980,y:316},{x:1990,y:316},{x:1450,y:146},{x:2370,y:146}],
  supplyPoints:[{x:900,y:1546},{x:2700,y:1546},{x:600,y:1156},{x:2600,y:1156},
    {x:560,y:946},{x:2820,y:946},{x:1020,y:736},{x:2480,y:736},
    {x:620,y:526},{x:2920,y:526},{x:1240,y:1546},{x:2260,y:1546},
    {x:1360,y:146},{x:1100,y:1366},{x:2300,y:1366}]},
{ id:"gruta", name:"Gruta Prisma", desc:"Caverna de cristais, escadarias diagonais",
  theme:{sky:["#04141c","#0a2e3a","#0d1b33","#040a12"],neb:["rgba(45,212,191,0.20)","rgba(167,139,250,0.20)"],
    planet:["#c9f7ff","#0ea5b7","#083344"],plat:["#2c5a66","#1b3d4a","#0b2231"],accent:"#2dd4bf",prop:"cave"},
  structures:[
    {kind:"crystals",x:1050,y:1280,s:1.05},{kind:"crystals",x:2350,y:1280,s:1.05,flip:-1},
    {kind:"miningRig",x:1700,y:930,s:1.05},{kind:"conveyor",x:850,y:1012,w:780},
    {kind:"conveyor",x:2350,y:612,w:720},{kind:"crystalArch",x:1700,y:300,s:1}],
  platforms:[_G(),
    _P(60,1420,520),_P(1080,1420,520),_P(2080,1420,520),_P(2820,1420,520),
    _P(420,1210,460),_P(1320,1210,460),_P(2220,1210,460),
    _P(120,1010,460),_P(920,1010,460),_P(1820,1010,460),_P(2720,1010,460),
    _P(520,810,520),_P(1420,810,560),_P(2320,810,520),
    _P(220,610,460),_P(1120,610,460),_P(2020,610,460),_P(2820,610,400),
    _P(720,410,520),_P(1620,410,520),_P(2420,410,460),
    _P(1220,220,460),_P(2120,220,460)],
  portals:[{x:260,y:1548},{x:3140,y:1548},{x:450,y:578},{x:3000,y:578},{x:1700,y:778}],
  spawns:[{x:320,y:1480},{x:3080,y:1480},{x:1340,y:1480},{x:2340,y:1480},
    {x:350,y:920},{x:2950,y:920},{x:1550,y:1120},{x:780,y:720},
    {x:2580,y:720},{x:1450,y:130},{x:2350,y:130},{x:1880,y:320}],
  weaponPoints:[{x:320,y:1386},{x:1340,y:1386},{x:2340,y:1386},{x:3080,y:1386},
    {x:650,y:1176},{x:1550,y:1176},{x:2450,y:1176},
    {x:350,y:976},{x:1150,y:976},{x:2050,y:976},{x:2950,y:976},
    {x:780,y:776},{x:1700,y:776},{x:2580,y:776},
    {x:450,y:576},{x:1350,y:576},{x:2250,y:576},{x:3020,y:576},
    {x:980,y:376},{x:1880,y:376},{x:2650,y:376},{x:1450,y:186},{x:2350,y:186}],
  supplyPoints:[{x:850,y:1546},{x:2550,y:1546},{x:560,y:1176},{x:2360,y:1176},
    {x:500,y:976},{x:2860,y:976},{x:920,y:776},{x:2440,y:776},
    {x:600,y:576},{x:2880,y:576},{x:1180,y:1546},{x:2220,y:1546},
    {x:1560,y:186},{x:1120,y:1386},{x:2280,y:1386}]},
];
let currentMap=MAPS[0];
let PLATFORMS=currentMap.platforms, PORTALS=currentMap.portals, SPAWNS=currentMap.spawns;
let WEAPON_POINTS=currentMap.weaponPoints, SUPPLY_POINTS=currentMap.supplyPoints;
function mapById(id){return MAPS.find(m=>m.id===id)||MAPS[0];}
function loadMap(id){
  currentMap=mapById(id);
  PLATFORMS=currentMap.platforms;PORTALS=currentMap.portals;SPAWNS=currentMap.spawns;
  WEAPON_POINTS=currentMap.weaponPoints;SUPPLY_POINTS=currentMap.supplyPoints;
  settings.lastMap=currentMap.id;
  return currentMap;
}
if(!MAPS.some(m=>m.id===settings.lastMap))settings.lastMap="aurora";
if(settings.mapChoice!=="random"&&!MAPS.some(m=>m.id===settings.mapChoice))settings.mapChoice=settings.lastMap;
loadMap(settings.lastMap);

// ---------------------------------------------------------------- armas (12, originais)
const WEAPONS={
  pistol: {id:"pistol", name:"Pistola P-9",          dmg:13,rate:260, speed:950, mag:12,reload:850, spread:0.016,pellets:1,auto:false,color:"#ffd76a",len:30,sfx:"pistol", pickupAmmo:0,  life:0.95,recoil:16, range:900,  weight:0,wear:0},
  smg:    {id:"smg",    name:"Submetralhadora Vespa",dmg:7, rate:75,  speed:980, mag:36,reload:1050,spread:0.062,pellets:1,auto:true, color:"#ffe9a3",len:36,sfx:"smg",    pickupAmmo:144,life:0.72,recoil:10, range:740,weight:5,wear:0.55},
  rifle:  {id:"rifle",  name:"Rifle Vetor",          dmg:10,rate:115, speed:1080,mag:30,reload:1250,spread:0.032,pellets:1,auto:true, color:"#bffcff",len:44,sfx:"rifle",  pickupAmmo:90, life:1.0, recoil:22, range:960,  weight:5,wear:0.8},
  shotgun:{id:"shotgun",name:"Escopeta Fragmento",   dmg:8, rate:850, speed:830, mag:6, reload:1500,spread:0.15, pellets:7,auto:false,color:"#ffb35c",len:42,sfx:"shotgun",pickupAmmo:24, life:0.42,recoil:150,range:460,  weight:4,wear:2.2},
  sniper: {id:"sniper", name:"Rifle Prisma",         dmg:85,rate:1500,speed:1950,mag:5, reload:1700,spread:0.002,pellets:1,auto:false,color:"#a3ffd7",len:54,sfx:"sniper", pickupAmmo:15, life:0.85,recoil:170,range:1180,weight:2,wear:4},
  heavy:  {id:"heavy",  name:"Metralhadora Muralha", dmg:8, rate:92,  speed:1020,mag:60,reload:2100,spread:0.055,pellets:1,auto:true, color:"#ffcf3f",len:50,sfx:"heavy",  pickupAmmo:180,life:0.92,recoil:34, range:900,  weight:3,wear:0.5},
  grenade:{id:"grenade",name:"Lança-Granadas Arco",  dmg:58,rate:900, speed:640, mag:6, reload:1600,spread:0.012,pellets:1,auto:false,color:"#9dff57",len:44,sfx:"grenade",pickupAmmo:18, life:2.4, recoil:80, range:780,  weight:3,wear:2.5,explosive:true,splash:135,grav:980},
  rocket: {id:"rocket", name:"Lançador Cometa",      dmg:56,rate:980, speed:660, mag:4, reload:1750,spread:0.01, pellets:1,auto:false,color:"#ff8a5c",len:48,sfx:"rocket", pickupAmmo:10, life:2.1, recoil:110,range:980,weight:2,wear:3.5,explosive:true,splash:130},
  energy: {id:"energy", name:"Pulso Neon",           dmg:7, rate:72,  speed:1180,mag:42,reload:1100,spread:0.042,pellets:1,auto:true, color:"#ff6ee7",len:40,sfx:"energy", pickupAmmo:126,life:0.85,recoil:8,  range:920,weight:4,wear:0.6},
  rail:   {id:"rail",   name:"Lança de Íons",        dmg:72,rate:1250,speed:2200,mag:4, reload:1650,spread:0,    pellets:1,auto:false,color:"#7df3ff",len:52,sfx:"rail",   pickupAmmo:12, life:0.78,recoil:120,range:1120,turn:4.8,weight:2,wear:4.5,pierce:true},
  plasma: {id:"plasma", name:"Plasma Perseguidor",   dmg:17,rate:330, speed:540, mag:18,reload:1400,spread:0.02, pellets:1,auto:true, color:"#c792ff",len:42,sfx:"plasma", pickupAmmo:54, life:2.6, recoil:26, range:920,  weight:3,wear:1.4,homing:true},
  cryo:   {id:"cryo",   name:"Congelante Geada",     dmg:9, rate:140, speed:920, mag:24,reload:1250,spread:0.03, pellets:1,auto:true, color:"#9be9ff",len:40,sfx:"cryo",   pickupAmmo:96, life:0.82,recoil:14, range:860,  weight:3,wear:0.9,slow:true},
};
const WEAPON_ORDER=["pistol","smg","rifle","shotgun","sniper","heavy","grenade","rocket","energy","rail","plasma","cryo"];

function randomWeaponId(){
  const pool=WEAPON_ORDER.filter(id=>WEAPONS[id].weight>0);
  let total=0;for(const id of pool)total+=WEAPONS[id].weight;
  let r=Math.random()*total;
  for(const id of pool){r-=WEAPONS[id].weight;if(r<=0)return id;}
  return pool[pool.length-1];
}

// ---------------------------------------------------------------- lutadores
const ROSTER=[
  {name:"Você",   type:"human", body:"#f4f6ff",accent:"#ff8a2a",visor:"#12304a",isPlayer:true},
  {name:"Vex",    type:"human", body:"#2ec4ff",accent:"#0b5f8a",visor:"#062a3d"},
  {name:"Rubi",   type:"human", body:"#ff4d6d",accent:"#8a1030",visor:"#3d0616"},
  {name:"Toro",   type:"robot", body:"#9fb4c7",accent:"#ffb020",visor:"#ffcf3f"},
  {name:"Nilo",   type:"human", body:"#37e08b",accent:"#0c6b3c",visor:"#063d22"},
  {name:"Zora",   type:"alien", body:"#b26bff",accent:"#5b21b6",visor:"#1e063d"},
];
function makeFighter(def,i){
  return {
    idx:i,name:def.name,type:def.type,body:def.body,accent:def.accent,visor:def.visor,
    isPlayer:!!def.isPlayer,
    x:0,y:0,vx:0,vy:0,w:36,h:64,
    hp:100,shield:0,alive:true,respawnT:0,
    kills:0,deaths:0,
    facing:1,aim:0,onGround:false,jumps:0,runPhase:0,
    weapon:"pistol",
    inv:{pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity,dur:100}},
    cooldown:0,reloadT:0,muzzle:0,hurtFlash:0,deadT:0,recoilT:0,slowT:0,portalCd:0,
    aiTarget:null,shootAnimT:0,aimPitch:0,flinchT:0,shieldRegenT:0,spawnProtectT:0,reloadDur:0,pickupAnimT:0,shieldAnimT:0,healAnimT:0,shieldHitT:0,landT:0,swapAnimT:0,coyoteT:0,jumpBufferT:0,wasGround:false,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,skill:rand(0.72,0.92),stuckT:0,lastX:0,reactT:0,burstT:rand(0.4,1),pauseT:0,retargetT:rand(0.5,1.4)},
  };
}

// ---------------------------------------------------------------- estado
const MATCH={duration:300};
const state={
  mode:"splash",
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[], fx:[],
  cam:{x:WORLD.w/2,y:WORLD.h/2}, tie:false, winner:null,
  stats:{portals:0,shots:0,dmgToPlayer:0,dmgToBots:0},
};
let player=null;
let cardsSignature="";

function makePickupSlots(){
  const slots=[];
  for(let i=0;i<9;i++)slots.push({kind:"weapon",weapon:null,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<4;i++)slots.push({kind:"health",amount:45,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<3;i++)slots.push({kind:"shield",amount:75,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  return slots;
}
function respawnPickup(p){
  const points=p.kind==="weapon"?WEAPON_POINTS:SUPPLY_POINTS;
  const occupied=new Set(state.pickups.filter(o=>o!==p&&o.active&&(o.kind==="weapon")===(p.kind==="weapon")).map(o=>o.pointIdx));
  let idx=p.pointIdx,tries=0;
  do{idx=Math.floor(Math.random()*points.length);tries++;}
  while((idx===p.pointIdx||occupied.has(idx))&&tries<40);
  p.pointIdx=idx;p.x=points[idx].x;p.y=points[idx].y;
  if(p.kind==="weapon")p.weapon=randomWeaponId();
  p.active=true;p.timer=0;
  return p;
}
function resetMatch(){
  state.fighters=ROSTER.map(makeFighter);
  player=state.fighters[0];
  state.bullets=[];state.particles=[];state.texts=[];state.feed=[];state.fx=[];
  state.time=0;state.timeLeft=MATCH.duration;state.shake=0;state.tie=false;state.winner=null;
  state.stats={portals:0,shots:0,dmgToPlayer:0,dmgToBots:0};
  state.pickups=makePickupSlots();
  for(const p of state.pickups)respawnPickup(p);
  state.fighters.forEach(f=>spawnFighter(f,true));
  state.cam.x=player.x;state.cam.y=player.y;
  cardsSignature="";
}
function spawnFighter(f,initial){
  let bestSpawn=SPAWNS[Math.floor(Math.random()*SPAWNS.length)],bestScore=-1;
  for(const s of SPAWNS){
    let minD=1e12;
    for(const o of state.fighters){ if(o!==f&&o.alive)minD=Math.min(minD,dist2(s.x,s.y,o.x,o.y)); }
    const score=minD+rand(0,90000);
    if(score>bestScore){bestScore=score;bestSpawn=s;}
  }
  f.x=bestSpawn.x;f.y=bestSpawn.y;f.vx=0;f.vy=0;
  f.hp=100;f.shield=40;f.shieldRegenT=0;f.spawnProtectT=initial?0:1.2;f.alive=true;f.respawnT=0;f.deadT=0;
  f.weapon="pistol";
  f.inv={pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity,dur:100}};
  f.cooldown=0;f.reloadT=0;f.hurtFlash=0;f.slowT=0;f.portalCd=1.2;f.aiTarget=null;
  f.facing=f.x<WORLD.w/2?1:-1;f.aim=f.facing>0?0:Math.PI;
  if(!initial)burst(f.x,f.y,18,"#7df3ff",260,0.45,3);
  if(f.isPlayer&&!initial&&state.mode==="playing")SFX.respawn();
}

// ---------------------------------------------------------------- partículas / textos
function burst(x,y,n,color,speed,life,size,grav){
  for(let i=0;i<n;i++){
    const a=rand(0,Math.PI*2),s=rand(speed*0.25,speed);
    state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-40,life:rand(life*0.5,life),maxLife:life,color,size:rand(size*0.5,size),grav:grav||0});
  }
  if(state.particles.length>700)state.particles.splice(0,state.particles.length-700);
}
function addText(x,y,str,color,size){
  state.texts.push({x,y,str,color:color||"#fff",size:size||17,life:0.95});
}
function addFeed(str,color){
  state.feed.unshift({str,color:color||"#fff",life:4});
  if(state.feed.length>5)state.feed.pop();
}

// ---------------------------------------------------------------- entrada (teclado/mouse/toque)
const keys={};
const mouse={x:VW/2,y:VH/2,down:false,seen:false};
// aim: ponto da tela para onde o jogador está mirando/atirando (toque ou mouse)
const aim={active:false,pointerId:null,x:0,y:0,fromTouch:false};
const touch={left:false,right:false,using:false,
  joyX:0,joyY:0,joyUp:false,joyPointerId:null,
  aimJoy:{active:false,firing:false,x:0,y:0,mag:0,angle:0,pointerId:null}};
let jumpQueued=false;
let layoutEditing=false, layoutSelected="jump", layoutReturn="settings", settingsFrom="menu";
let layoutDrag=null;
const activePointers=new Map(); // pointerId -> {x,y,origin:"button"|"joystick"|"aim"|"layout"}

function queueJump(){
  if(state.mode==="playing"&&player&&player.alive)player.jumpBufferT=0.15;
  jumpQueued=true;
}
window.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k))e.preventDefault();
  if(e.repeat)return;
  keys[k]=true;
  if(k==="w"||k===" "||k==="arrowup")queueJump();
  if(state.mode==="playing"&&player&&player.alive){
    if(k==="q")swapWeapon(player,-1);
    if(k==="e")swapWeapon(player,1);
    if(k==="r")startReload(player);
    const num=parseInt(k,10);
    if(!isNaN(num))selectWeapon(player,ownedWeapons(player)[num===0?9:num-1]);
  }
  if(k==="p"||k==="escape"){
    if(layoutEditing)closeLayoutEditor();
    else if(state.mode==="playing")pauseGame();
    else if(state.mode==="paused"&&!$("settings").classList.contains("hidden"))closeSettings();
    else if(state.mode==="paused")resumeGame();
  }
  if(k==="enter"&&state.mode==="menu")openMapSelect();
});
window.addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=false;});
canvas.addEventListener("wheel",e=>{
  if(state.mode==="playing"&&player&&player.alive)swapWeapon(player,e.deltaY>0?1:-1);
},{passive:true});
canvas.addEventListener("contextmenu",e=>e.preventDefault());

function screenToWorld(sx,sy){
  const zoom=cameraZoom();
  return {x:state.cam.x+(sx-VW/2)/zoom,y:state.cam.y+(sy-VH/2)/zoom};
}
function playerScreenPos(){
  const zoom=cameraZoom();
  return {x:VW/2+(player.x-state.cam.x)*zoom,y:VH/2+(player.y-10-state.cam.y)*zoom};
}
// Mira pelo ponto tocado: direção do personagem até o dedo/mouse.
function updateAimFromScreen(sx,sy){
  if(!player||!player.alive)return;
  const pp=playerScreenPos();
  const dx=sx-pp.x,dy=sy-pp.y;
  if(Math.hypot(dx,dy)<26)return; // perto demais: mantém a mira atual
  player.aim=Math.atan2(dy,dx);
  player.facing=Math.cos(player.aim)>=0?1:-1;
}
function setAimPointer(id,x,y,fromTouch){
  aim.active=true;aim.pointerId=id;aim.x=x;aim.y=y;aim.fromTouch=!!fromTouch;
  updateAimFromScreen(x,y);
}
function clearAimPointer(id){
  if(aim.pointerId===id){aim.active=false;aim.pointerId=null;}
}
// Tocar na área do jogo mira e atira naquela direção (estilo Raze).
// Botões/cards/HUD ficam acima do canvas: toque neles nunca chega aqui.
canvas.addEventListener("pointerdown",e=>{
  initAudio();
  if(e.pointerType==="mouse"){
    mouse.x=e.clientX;mouse.y=e.clientY;mouse.seen=true;
    if(e.button===0&&state.mode==="playing"){mouse.down=true;setAimPointer("mouse",e.clientX,e.clientY,false);}
    return;
  }
  touch.using=true;
  if(state.mode==="playing"&&settings.aimMode==="touch"){
    refreshTouchUI();
    activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"aim"});
    setAimPointer(e.pointerId,e.clientX,e.clientY,true);
  }
});
window.addEventListener("pointermove",e=>{
  if(e.pointerType==="mouse"){
    mouse.x=e.clientX;mouse.y=e.clientY;mouse.seen=true;
    if(aim.active&&aim.pointerId==="mouse"){aim.x=e.clientX;aim.y=e.clientY;updateAimFromScreen(e.clientX,e.clientY);}
    return;
  }
  const rec=activePointers.get(e.pointerId);
  if(!rec)return;
  rec.x=e.clientX;rec.y=e.clientY;
  if(layoutEditing&&layoutDrag&&layoutDrag.id===e.pointerId){
    const pos=settings.layout[layoutDrag.key];
    pos.x=clamp(e.clientX/VW,0.03,0.97);
    pos.y=clamp(e.clientY/VH,0.1,0.96);
    applyControlSettings();
    return;
  }
  if(rec.origin==="aim"&&aim.pointerId===e.pointerId){
    aim.x=e.clientX;aim.y=e.clientY;updateAimFromScreen(e.clientX,e.clientY);
  }else if(rec.origin==="joystick"){
    updateJoystick(e.clientX,e.clientY);
  }else if(rec.origin==="aimJoy"){
    updateAimJoystick(e.clientX,e.clientY);
  }else if(rec.origin==="button"){
    recomputeTouchButtons(); // deslizar entre botões troca sem perder o toque
  }
});
function endPointer(e){
  if(e.pointerType==="mouse"){
    mouse.down=false;clearAimPointer("mouse");return;
  }
  const rec=activePointers.get(e.pointerId);
  activePointers.delete(e.pointerId);
  clearAimPointer(e.pointerId);
  if(rec&&rec.origin==="joystick"&&touch.joyPointerId===e.pointerId)resetJoystick();
  if(rec&&rec.origin==="aimJoy"&&touch.aimJoy.pointerId===e.pointerId)resetAimJoystick();
  if(layoutEditing&&layoutDrag&&layoutDrag.id===e.pointerId){layoutDrag=null;save();}
  recomputeTouchButtons();
}
window.addEventListener("pointerup",endPointer);
window.addEventListener("pointercancel",endPointer);
window.addEventListener("blur",()=>{
  activePointers.clear();aim.active=false;aim.pointerId=null;mouse.down=false;
  touch.left=touch.right=false;resetJoystick();resetAimJoystick();recomputeTouchButtons();
});

// ---- botões de toque com multitouch real (um registro por dedo) ----
function controlAtPoint(x,y){
  for(const key of controlsForScheme(settings.controlScheme)){
    if(key==="joystick"||key==="aimJoy")continue;
    const el=$(CONTROL_ELS[key]);
    if(!el||el.style.display==="none")continue;
    const r=el.getBoundingClientRect(),pad=12;
    if(x>=r.left-pad&&x<=r.right+pad&&y>=r.top-pad&&y<=r.bottom+pad)return key;
  }
  return null;
}
function recomputeTouchButtons(){
  const held=new Set();
  if(!layoutEditing){
    for(const rec of activePointers.values()){
      if(rec.origin!=="button")continue;
      const key=controlAtPoint(rec.x,rec.y);
      if(key)held.add(key);
    }
  }
  touch.left=held.has("left");
  touch.right=held.has("right");
  for(const key of ["left","right","jump","reload"]){
    const el=$(CONTROL_ELS[key]);
    if(el)el.classList.toggle("pressed",held.has(key));
  }
}
function resetJoystick(){
  touch.joyX=0;touch.joyY=0;touch.joyUp=false;touch.joyPointerId=null;
  const knob=$("joyKnob");
  if(knob)knob.style.transform="translate(0px,0px)";
  const joy=$("joystick");
  if(joy)joy.classList.remove("pressed");
}
function updateJoystick(x,y){
  const el=$("joystick"),r=el.getBoundingClientRect();
  const cx=r.left+r.width/2,cy=r.top+r.height/2;
  const radius=r.width/2;
  let dx=(x-cx)/radius,dy=(y-cy)/radius;
  const len=Math.hypot(dx,dy);
  if(len>1){dx/=len;dy/=len;}
  const dead=0.16;
  touch.joyX=Math.abs(dx)<dead?0:clamp((Math.abs(dx)-dead)/(1-dead),0,1)*Math.sign(dx);
  touch.joyY=dy;
  const knob=$("joyKnob");
  if(knob)knob.style.transform=`translate(${dx*radius*0.52}px,${dy*radius*0.52}px)`;
  // Só no esquema "só joystick": empurrar para cima pula / propulsor
  if(settings.controlScheme==="joystick"){
    if(dy<-0.55&&!touch.joyUp){touch.joyUp=true;queueJump();}
    else if(dy>-0.28)touch.joyUp=false;
  }
}
function resetAimJoystick(){
  touch.aimJoy.active=false;touch.aimJoy.firing=false;touch.aimJoy.mag=0;touch.aimJoy.pointerId=null;
  const knob=$("aimKnob");if(knob)knob.style.transform="translate(0px,0px)";
  const el=$("aimJoystick");if(el)el.classList.remove("pressed");
}
// Joystick direito: empurrar mira (360°) e, passando do limiar, atira.
function updateAimJoystick(x,y){
  const el=$("aimJoystick"),r=el.getBoundingClientRect();
  const cx=r.left+r.width/2,cy=r.top+r.height/2,radius=r.width/2;
  let dx=(x-cx)/radius,dy=(y-cy)/radius;
  const len=Math.hypot(dx,dy);
  if(len>1){dx/=len;dy/=len;}
  const mag=Math.min(1,len);
  touch.aimJoy.x=dx;touch.aimJoy.y=dy;touch.aimJoy.mag=mag;
  const knob=$("aimKnob");
  if(knob)knob.style.transform=`translate(${dx*radius*0.52}px,${dy*radius*0.52}px)`;
  if(mag>0.18&&player&&player.alive){
    touch.aimJoy.angle=Math.atan2(dy,dx);
    player.aim=touch.aimJoy.angle;
    player.facing=Math.cos(player.aim)>=0?1:-1;
  }
  touch.aimJoy.firing=mag>0.38;
  el.classList.toggle("pressed",touch.aimJoy.firing);
}
function setAimMode(mode){
  if(!["joystick","touch"].includes(mode))return;
  settings.aimMode=mode;
  aim.active=false;aim.pointerId=null;resetAimJoystick();
  save();syncAimModeUI();refreshTouchUI();
}
function bindTouchControls(){
  for(const [key,id] of Object.entries(CONTROL_ELS)){
    const el=$(id);
    el.addEventListener("pointerdown",e=>{
      e.preventDefault();e.stopPropagation();initAudio();touch.using=true;
      try{el.setPointerCapture&&el.setPointerCapture(e.pointerId);}catch(err){}
      if(layoutEditing){
        layoutSelected=key;
        layoutDrag={id:e.pointerId,key};
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"layout"});
        syncLayoutEditorUI();applyControlSettings();
        return;
      }
      if(state.mode!=="playing")return;
      if(key==="joystick"){
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"joystick"});
        touch.joyPointerId=e.pointerId;
        el.classList.add("pressed");
        updateJoystick(e.clientX,e.clientY);
      }else if(key==="aimJoy"){
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"aimJoy"});
        touch.aimJoy.pointerId=e.pointerId;touch.aimJoy.active=true;
        updateAimJoystick(e.clientX,e.clientY);
      }else{
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"button"});
        const hit=controlAtPoint(e.clientX,e.clientY)||key;
        if(hit==="jump")queueJump();
        else if(hit==="reload"&&player&&player.alive)startReload(player);
        recomputeTouchButtons();
      }
    });
    el.addEventListener("contextmenu",e=>e.preventDefault());
  }
}
bindTouchControls();
$("btnPause").addEventListener("click",()=>{initAudio();if(state.mode==="playing")pauseGame();});
function refreshTouchUI(){
  const showUI=(state.mode==="playing"&&isTouchDevice())||layoutEditing;
  $("touchUI").classList.toggle("hidden",!showUI);
  $("touchUI").classList.toggle("editing",layoutEditing);
  applyControlSettings();
  recomputeTouchButtons();
}

// ---------------------------------------------------------------- fluxo de telas
function show(id){
  ["menu","how","settings","pause","end","mapSelect"].forEach(s=>$(s).classList.toggle("hidden",s!==id));
}
// ---- abertura profissional (tocar pula, some sozinha) ----
let splashDone=false;
function finishSplash(){
  if(splashDone)return;splashDone=true;
  const sp=$("splash");sp.classList.add("gone");
  setTimeout(()=>sp.classList.add("hidden"),480);
  if(state.mode==="splash"){state.mode="menu";show("menu");showBest();}
  updateMusicGain();
}
$("splash").addEventListener("pointerdown",e=>{e.preventDefault();initAudio();SFX.splash();finishSplash();});
setTimeout(finishSplash,2400);
// ---- seleção de mapa com prévia real de cada arena ----
function drawMapPreview(cv,map){
  const c=cv.getContext("2d"),W=cv.width,H=cv.height;
  const g=c.createLinearGradient(0,0,0,H);
  g.addColorStop(0,map.theme.sky[1]);g.addColorStop(1,map.theme.sky[3]);
  c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle="rgba(255,255,255,0.75)";
  for(let i=0;i<26;i++)c.fillRect((i*53)%W,(i*29)%(H*0.7),1.6,1.6);
  const sx=W/WORLD.w,sy=H/WORLD.h;
  for(const pl of map.platforms){
    c.fillStyle=map.theme.plat[0];
    c.fillRect(pl.x*sx,pl.y*sy,Math.max(3,pl.w*sx),pl.ground?H-pl.y*sy:3.2);
    c.fillStyle=map.theme.accent;c.fillRect(pl.x*sx,pl.y*sy,Math.max(3,pl.w*sx),1.4);
  }
  // construções próprias reconhecíveis já na prévia
  for(const st of map.structures||[]){
    const x=st.x*sx,y=st.y*sy;c.save();c.translate(x,y);c.scale(st.flip||1,1);
    c.fillStyle="rgba(10,6,30,0.88)";c.strokeStyle=map.theme.accent;c.lineWidth=1.6;
    if(st.kind==="ship"){
      c.beginPath();c.ellipse(0,0,30,8,0,0,6.29);c.fill();c.stroke();
      c.beginPath();c.moveTo(-8,5);c.lineTo(14,17);c.lineTo(24,15);c.lineTo(8,3);c.closePath();c.fill();
      c.fillStyle="#bffcff";c.beginPath();c.ellipse(15,-5,10,4,0,Math.PI,0);c.fill();
    }else if(st.kind==="antenna"){
      c.beginPath();c.moveTo(0,0);c.lineTo(0,-25);c.moveTo(-9,0);c.lineTo(0,-15);c.lineTo(9,0);c.stroke();
      c.beginPath();c.ellipse(7,-27,10,5,0,Math.PI*0.5,Math.PI*1.5);c.stroke();
    }else if(st.kind==="bridge"||st.kind==="dock"||st.kind==="pipes"||st.kind==="conveyor"){
      const w=Math.max(28,(st.w||700)*sx);c.fillRect(-w/2,-3,w,5);c.strokeRect(-w/2,-3,w,5);
      for(let bx=-w/2+6;bx<w/2;bx+=13){c.beginPath();c.moveTo(bx,2);c.lineTo(bx+7,11);c.stroke();}
    }else if(st.kind==="reactorMachine"){
      c.beginPath();c.arc(0,0,17,0,6.29);c.fill();c.stroke();
      c.fillStyle="#ffb35c";c.beginPath();c.arc(0,0,8,0,6.29);c.fill();
    }else if(st.kind==="crane"){
      const w=Math.max(54,(st.w||1800)*sx);
      c.beginPath();c.moveTo(-w/2,18);c.lineTo(-w/2,0);c.lineTo(w/2,0);c.lineTo(w/2,18);c.stroke();
      c.beginPath();c.moveTo(8,0);c.lineTo(8,15);c.stroke();c.fillRect(0,15,16,9);
    }else if(st.kind==="tank"||st.kind==="waterTower"){
      c.fillRect(-10,-28,20,30);c.strokeRect(-10,-28,20,30);
      c.beginPath();c.moveTo(-13,-28);c.lineTo(0,-38);c.lineTo(13,-28);c.closePath();c.fill();
      if(st.kind==="waterTower"){c.beginPath();c.moveTo(-9,2);c.lineTo(-5,16);c.moveTo(9,2);c.lineTo(5,16);c.stroke();}
    }else if(st.kind==="billboard"){
      c.fillRect(-24,-18,48,25);c.strokeRect(-24,-18,48,25);
      c.fillStyle=map.theme.accent;c.font="900 10px system-ui,sans-serif";c.textAlign="center";c.fillText("ZERO",0,-1);
    }else if(st.kind==="crystals"||st.kind==="crystalArch"){
      c.fillStyle="rgba(45,212,191,0.9)";
      for(const [dx,h] of [[-15,24],[0,38],[16,28]]){
        c.beginPath();c.moveTo(dx-8,0);c.lineTo(dx,-h);c.lineTo(dx+9,0);c.closePath();c.fill();}
    }else if(st.kind==="miningRig"){
      c.beginPath();c.moveTo(-22,20);c.lineTo(0,-28);c.lineTo(22,20);c.moveTo(0,-28);c.lineTo(0,18);c.stroke();
      c.fillRect(-14,-34,28,9);
    }
    c.restore();
  }
  c.fillStyle="#7df3ff";
  for(const po of map.portals){c.beginPath();c.ellipse(po.x*sx,(po.y+32)*sy,5,2.2,0,0,6.29);c.fill();}
  c.fillStyle="#ffd76a";
  for(const wp of map.weaponPoints.slice(0,10)){c.beginPath();c.arc(wp.x*sx,wp.y*sy,1.8,0,6.29);c.fill();}
}
function renderMapGrid(){
  const grid=$("mapGrid");grid.innerHTML="";
  const mk=(id,name,desc,map)=>{
    const b=document.createElement("button");
    b.className="map-opt"+(settings.mapChoice===id?" sel":"");
    b.dataset.map=id;
    const cv=document.createElement("canvas");cv.width=220;cv.height=110;
    if(map)drawMapPreview(cv,map);
    else{ // aleatório: mistura das cores dos 4 mapas
      const c=cv.getContext("2d");
      MAPS.forEach((m,i)=>{c.fillStyle=m.theme.sky[1];c.fillRect(i*55,0,55,110);
        c.fillStyle=m.theme.accent;c.fillRect(i*55+8,86,39,4);c.fillRect(i*55+16,58,24,3.4);c.fillRect(i*55+8,32,30,3);});
      c.fillStyle="#fff";c.font="900 44px system-ui,sans-serif";c.textAlign="center";c.fillText("?",110,72);
    }
    const t=document.createElement("b");t.textContent=name;
    const d=document.createElement("small");d.textContent=desc;
    b.appendChild(cv);b.appendChild(t);b.appendChild(d);
    b.addEventListener("click",()=>{
      initAudio();SFX.mapPick();
      settings.mapChoice=id;save();
      startGame(id==="random"?MAPS[Math.floor(Math.random()*MAPS.length)].id:id);
    });
    grid.appendChild(b);
  };
  for(const m of MAPS)mk(m.id,m.name,m.desc,m);
  mk("random","Aleatório","Uma arena surpresa a cada partida",null);
}
function openMapSelect(){
  initAudio();finishSplash();
  state.mode="mapSelect";renderMapGrid();show("mapSelect");
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  updateMusicGain();resize();
}
function isTouchDevice(){
  return touch.using||"ontouchstart" in window||navigator.maxTouchPoints>0||
    (window.matchMedia&&matchMedia("(pointer: coarse)").matches);
}
function startGame(mapId){
  initAudio();
  loadMap(mapId||settings.lastMap||"aurora");
  if(settings.mapChoice!=="random")settings.mapChoice=currentMap.id;
  save();
  resetMatch();
  layoutEditing=false;$("layoutEditor").classList.add("hidden");
  state.mode="playing";show(null);
  $("btnPause").classList.remove("hidden");
  $("weaponCards").classList.remove("hidden");
  touch.left=touch.right=false;mouse.down=false;aim.active=false;aim.pointerId=null;
  activePointers.clear();resetJoystick();resetAimJoystick();
  refreshTouchUI();updateCards(true);resize();updateMusicGain();
}
function pauseGame(){
  if(state.mode!=="playing")return;
  state.mode="paused";renderScore($("pauseScore"));show("pause");
  $("btnPause").classList.add("hidden");
  aim.active=false;aim.pointerId=null;mouse.down=false;
  touch.left=touch.right=false;resetJoystick();resetAimJoystick();refreshTouchUI();updateMusicGain();
}
function resumeGame(){
  if(state.mode!=="paused")return;
  state.mode="playing";show(null);$("btnPause").classList.remove("hidden");
  refreshTouchUI();updateMusicGain();
}
// Configurações sem perder a partida: pausa -> configurações -> pausa -> jogo
function openSettings(from){
  initAudio();settingsFrom=from||"menu";syncSettingsUI();show("settings");updateMusicGain();
}
function closeSettings(){
  save();
  if(settingsFrom==="pause"&&state.mode==="paused"){
    renderScore($("pauseScore"));show("pause");
  }else if(state.mode==="menu"||state.mode==="mapSelect"||settingsFrom==="menu"){
    state.mode="menu";show("menu");showBest();
  }
  refreshTouchUI();updateMusicGain();
}
function openLayoutEditor(){
  initAudio();layoutEditing=true;layoutReturn="settings";
  $("settings").classList.add("hidden");
  $("layoutEditor").classList.remove("hidden");
  if(!controlsForScheme(settings.controlScheme).includes(layoutSelected))
    layoutSelected=controlsForScheme(settings.controlScheme)[0];
  syncLayoutEditorUI();refreshTouchUI();
}
function closeLayoutEditor(){
  layoutEditing=false;layoutDrag=null;save();
  $("layoutEditor").classList.add("hidden");
  refreshTouchUI();syncSettingsUI();show("settings");updateMusicGain();
}
function syncLayoutEditorUI(){
  const pos=settings.layout[layoutSelected];
  if(pos)$("layoutBtnScale").value=Math.round(pos.s*100);
  $("layoutOpacity").value=settings.btnOpacity;
}
function goMenu(){
  finishSplash();
  layoutEditing=false;$("layoutEditor").classList.add("hidden");
  state.mode="menu";show("menu");showBest();
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  refreshTouchUI();updateMusicGain();resize();
}
function rankedFighters(){
  return [...state.fighters].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
}
function endMatch(){
  if(state.mode==="ended")return;
  state.mode="ended";
  const ranked=rankedFighters();
  const top=ranked[0], second=ranked[1];
  state.tie=!!(second&&second.kills===top.kills);
  state.winner=state.tie?null:top;
  const won=!state.tie&&top.isPlayer;
  if(state.tie){
    const tied=ranked.filter(f=>f.kills===top.kills).map(f=>f.name).join(" e ");
    $("endTitle").textContent="🤝 Empate!";
    $("endSub").textContent=`${tied} terminaram com ${top.kills} abates. Você fez ${player.kills} abates e ficou em ${ranked.indexOf(player)+1}º lugar.`;
  }else{
    $("endTitle").textContent=won?"🏆 Vitória!":`${top.name} venceu`;
    $("endSub").textContent=won
      ?`Você fez ${player.kills} abates em 5 minutos e dominou a estação.`
      :`Você fez ${player.kills} abates e ficou em ${ranked.indexOf(player)+1}º lugar. Tente de novo!`;
  }
  renderScore($("endScore"));show("end");
  $("btnPause").classList.add("hidden");
  $("touchUI").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  if(!best||player.kills>best.kills||(player.kills===best.kills&&won&&!best.won)){
    best={kills:player.kills,deaths:player.deaths,won,date:new Date().toISOString()};save();
  }
  if(state.tie)SFX.tie();else if(won)SFX.win();else SFX.lose();
}
function renderScore(el){
  el.innerHTML="<table><tr><th>LUTADOR</th><th>ABATES</th><th>MORTES</th></tr>"+
    rankedFighters().map(f=>`<tr class="${f.isPlayer?"me":""}"><td><span class="dot" style="background:${f.body}"></span>${f.name}</td><td>${f.kills}</td><td>${f.deaths}</td></tr>`).join("")+
    "</table>";
}
$("btnPlay").addEventListener("click",openMapSelect);
$("btnMapBack").addEventListener("click",goMenu);
$("btnHow").addEventListener("click",()=>{initAudio();show("how");});
$("btnSettings").addEventListener("click",()=>openSettings("menu"));
$("btnPauseSettings").addEventListener("click",()=>openSettings("pause"));
$("btnSettingsBack").addEventListener("click",closeSettings);
$("btnLayout").addEventListener("click",openLayoutEditor);
$("btnLayoutDone").addEventListener("click",closeLayoutEditor);
$("btnLayoutReset").addEventListener("click",()=>{resetLayout();syncLayoutEditorUI();SFX.ui();});
$("layoutBtnScale").addEventListener("input",e=>{
  if(settings.layout[layoutSelected])settings.layout[layoutSelected].s=+e.target.value/100;
  save();refreshTouchUI();
});
$("layoutOpacity").addEventListener("input",e=>{
  settings.btnOpacity=+e.target.value;save();refreshTouchUI();
});
document.querySelectorAll(".backBtn").forEach(b=>b.addEventListener("click",()=>{save();goMenu();}));
$("btnResume").addEventListener("click",resumeGame);
$("btnRestart").addEventListener("click",()=>startGame(currentMap.id));
$("btnQuit").addEventListener("click",goMenu);
$("btnAgain").addEventListener("click",()=>startGame(currentMap.id));
$("btnEndMaps").addEventListener("click",openMapSelect);
$("btnEndMenu").addEventListener("click",goMenu);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.mode==="playing")pauseGame();});

// configurações UI
function syncCameraUI(){
  document.querySelectorAll("#setCamera button").forEach(b=>
    b.classList.toggle("active",b.dataset.cam===settings.camera));
}
function syncAimModeUI(){
  document.querySelectorAll("#setAimMode button").forEach(b=>
    b.classList.toggle("active",b.dataset.aim===settings.aimMode));
}
function syncControlSchemeUI(){
  document.querySelectorAll("#setAimMode button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();setAimMode(b.dataset.aim);SFX.ui();}));
document.querySelectorAll("#setControlScheme button").forEach(b=>
    b.classList.toggle("active",b.dataset.scheme===settings.controlScheme));
}
function syncSettingsUI(){
  $("setVolume").value=settings.volume;$("setMute").checked=settings.mute;
  $("setMusic").checked=settings.music;$("setMusicVolume").value=settings.musicVolume;
  $("setBtnSize").value=settings.btnSize;$("setBtnOpacity").value=settings.btnOpacity;
  syncCameraUI();syncControlSchemeUI();syncAimModeUI();
}
$("setVolume").addEventListener("input",e=>{settings.volume=+e.target.value;settings.mute=false;$("setMute").checked=false;save();});
$("setMute").addEventListener("change",e=>{settings.mute=e.target.checked;save();});
$("setMusic").addEventListener("change",e=>{settings.music=e.target.checked;save();updateMusicGain();});
$("setMusicVolume").addEventListener("input",e=>{settings.musicVolume=+e.target.value;save();updateMusicGain();});
document.querySelectorAll("#setControlScheme button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();setControlScheme(b.dataset.scheme);SFX.ui();}));
$("setBtnSize").addEventListener("input",e=>{settings.btnSize=+e.target.value;save();});
$("setBtnOpacity").addEventListener("input",e=>{settings.btnOpacity=+e.target.value;save();});
document.querySelectorAll("#setCamera button").forEach(b=>
  b.addEventListener("click",()=>setCamera(b.dataset.cam)));

// ---------------------------------------------------------------- inventário / cards
const MAX_WEAPONS=5;
function ownedWeapons(f){return WEAPON_ORDER.filter(id=>f.inv[id]);}
function weaponUsable(f,id){
  const inv=f.inv[id];if(!inv)return false;
  if(id!=="pistol"&&inv.dur!=null&&inv.dur<=0)return false;
  return inv.mag>0||inv.reserve>0||inv.reserve===Infinity;
}
function weaponUtility(f,id){
  const inv=f.inv[id],w=WEAPONS[id];if(!inv)return -1;
  const total=inv.reserve===Infinity?w.mag+1:inv.mag+inv.reserve;
  const ammoFrac=clamp(total/Math.max(1,w.mag+w.pickupAmmo),0,1.5);
  const durFrac=id==="pistol"?1:clamp((inv.dur==null?100:inv.dur)/100,0,1);
  return ammoFrac*0.72+durFrac*0.28+(inv.mag>0?0.04:0);
}
function weakestWeapon(f,excludeId){
  return ownedWeapons(f).filter(id=>id!=="pistol"&&id!==excludeId)
    .sort((a,b)=>weaponUtility(f,a)-weaponUtility(f,b))[0]||null;
}
function trimInventory(f){
  // Nunca passa de 5, mesmo se algum estado antigo/teste montar inventário maior.
  while(ownedWeapons(f).length>MAX_WEAPONS){
    const removable=ownedWeapons(f).filter(id=>id!=="pistol"&&id!==f.weapon);
    const drop=(removable.length?removable:ownedWeapons(f).filter(id=>id!=="pistol"))
      .sort((a,b)=>weaponUtility(f,a)-weaponUtility(f,b))[0];
    if(!drop)break;
    delete f.inv[drop];
  }
  if(!f.inv[f.weapon])f.weapon=f.inv.pistol?"pistol":ownedWeapons(f)[0];
  return ownedWeapons(f).length;
}
function switchToUsableWeapon(f,reason){
  trimInventory(f);
  if(weaponUsable(f,f.weapon))return false;
  const pref=["rifle","energy","smg","heavy","cryo","plasma","shotgun","grenade","rocket","sniper","rail","pistol"];
  const next=pref.find(id=>weaponUsable(f,id))||"pistol";
  const changed=f.weapon!==next;
  f.weapon=next;f.reloadT=0;f.reloadDur=0;f.swapAnimT=0.25;
  f.cooldown=Math.max(f.cooldown,120);
  if(changed&&f.isPlayer){
    addText(f.x,f.y-82,(reason==="break"?"ARMA QUEBROU → ":"ARMA ACABOU → ")+WEAPONS[next].name,"#ffd76a",16);
    SFX.reloadStart(0.75,0);updateCards(true);
  }
  return changed;
}
function giveWeapon(f,id){
  const w=WEAPONS[id];
  f.lastReplacedWeapon=null;
  if(f.inv[id]){
    if(f.inv[id].reserve!==Infinity)f.inv[id].reserve+=w.pickupAmmo;
    f.inv[id].dur=100; // repetida restaura munição E durabilidade, sem ocupar espaço
    trimInventory(f);
    return false;
  }
  trimInventory(f);
  if(ownedWeapons(f).length>=MAX_WEAPONS){
    // Cheio: substitui a arma em uso; com a pistola na mão, sai a mais fraca.
    const replaceId=f.weapon!=="pistol"?f.weapon:weakestWeapon(f,id);
    if(replaceId){
      delete f.inv[replaceId];
      f.lastReplacedWeapon=replaceId;
      if(f.reloadT>0){f.reloadT=0;f.reloadDur=0;}
    }
  }
  f.inv[id]={mag:w.mag,reserve:w.pickupAmmo,dur:100};
  trimInventory(f);
  return true;
}
function selectWeapon(f,id){
  if(!id||!f.inv[id]||f.weapon===id||!weaponUsable(f,id))return false;
  f.weapon=id;f.reloadT=0;f.reloadDur=0;f.swapAnimT=0.22;f.cooldown=Math.max(f.cooldown,120);
  if(f.isPlayer){addText(f.x,f.y-58,WEAPONS[id].name,"#bffcff",16);SFX.reloadStart(0.7,0);}
  return true;
}
function swapWeapon(f,dir){
  const owned=ownedWeapons(f).filter(id=>weaponUsable(f,id));
  if(owned.length<2)return;
  let i=owned.indexOf(f.weapon);
  if(i<0)i=0;else i=(i+dir+owned.length)%owned.length;
  selectWeapon(f,owned[i]);
}
function totalAmmo(f,id){
  const inv=f.inv[id];if(!inv)return 0;
  return inv.reserve===Infinity?Infinity:inv.mag+inv.reserve;
}
function updateCards(force){
  if(!player)return;
  const owned=ownedWeapons(player);
  const sig=owned.map(id=>id+":"+(totalAmmo(player,id)===Infinity?"inf":totalAmmo(player,id))+":"+Math.round(player.inv[id].dur==null?100:player.inv[id].dur)).join("|")+"#"+player.weapon;
  if(!force&&sig===cardsSignature)return;
  cardsSignature=sig;
  const box=$("weaponCards");
  box.innerHTML="";
  for(const id of owned){
    const card=document.createElement("button");
    card.className="wcard"+(id===player.weapon?" sel":"")+(totalAmmo(player,id)===0?" empty":"");
    card.dataset.weapon=id;
    card.setAttribute("aria-label",WEAPONS[id].name);
    const icon=document.createElement("canvas");
    icon.width=84;icon.height=42;
    const ictx=icon.getContext("2d");
    const fit=Math.min(1.35,78/(WEAPONS[id].len+30));
    ictx.translate(42,21);ictx.scale(fit,fit);ictx.translate(-WEAPONS[id].len/2+6,0);
    drawGunShape(ictx,id,1);
    const ammo=document.createElement("span");
    ammo.className="ammo";
    const total=totalAmmo(player,id);
    ammo.textContent=total===Infinity?"∞":String(total);
    const dur=document.createElement("span");
    const durVal=player.inv[id].dur==null?100:player.inv[id].dur;
    dur.className="dur"+(durVal<=25?" low":"");
    const durFill=document.createElement("i");
    durFill.style.width=clamp(durVal,0,100)+"%";
    dur.appendChild(durFill);
    card.appendChild(icon);card.appendChild(dur);card.appendChild(ammo);
    card.addEventListener("pointerdown",e=>{
      e.preventDefault();e.stopPropagation();initAudio();
      if(state.mode==="playing"&&player.alive)selectWeapon(player,id);
    });
    box.appendChild(card);
  }
  const sel=box.querySelector&&box.querySelector(".sel");
  if(sel&&sel.scrollIntoView)sel.scrollIntoView({block:"nearest",inline:"nearest"});
}

// ---------------------------------------------------------------- alvo mais próximo (bots e plasma perseguidor)
// O jogador mira livre pelo toque; isto é só para IA e projétil perseguidor.
function nearestEnemy(f,maxRange){
  let bestT=null,bestD=1e12;
  const range=maxRange||WEAPONS[f.weapon].range;
  for(const o of state.fighters){
    if(o===f||!o.alive)continue;
    const d=dist2(f.x,f.y,o.x,o.y);
    if(d<bestD&&d<=range*range){bestD=d;bestT=o;}
  }
  return bestT;
}

// ---------------------------------------------------------------- armas / combate
function startReload(f){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.reloadT>0||inv.mag>=w.mag||inv.reserve<=0)return false;
  f.reloadT=w.reload;f.reloadDur=w.reload;
  sfxAt("reloadStart",f.x,f.y,f.isPlayer?1:0.8);
  return true;
}
function reloadProgress(f){
  if(!f||f.reloadT<=0||!f.reloadDur)return 0;
  return clamp(1-f.reloadT/f.reloadDur,0,1);
}
function nearPlayer(f,d){return player&&dist2(f.x,f.y,player.x,player.y)<d*d;}

// Geometria única do lutador: desenho, projétil, clarão, cápsula e linha de
// mira usam exatamente os mesmos pontos. Antes o tiro nascia de uma fórmula
// no centro do corpo, enquanto a arma desenhada ficava deslocada pelo
// ombro/tronco — mirando para cima, a trajetória parecia sair do chão.
const FIGHTER_BODY_SCALE=1.09,FIGHTER_GUN_SCALE=1.07,RUN_STRIDE=19;
const RUN_PHASE_PER_PX=1/(RUN_STRIDE*FIGHTER_BODY_SCALE);
// Ponta real do cano no desenho de cada arma (coordenada local de drawGunShape).
const WEAPON_MUZZLE_X={pistol:22,smg:33,rifle:41,shotgun:37,sniper:51,heavy:45,
  grenade:37,rocket:40,energy:36,rail:40,plasma:35,cryo:44};
// Centro do projétil nasce um pouco à frente da ponta, para a traseira do
// desenho do projétil começar no cano e nunca atravessar o personagem.
const WEAPON_SPAWN_AHEAD={pistol:3,smg:3,rifle:3,shotgun:3,sniper:6,heavy:3,
  grenade:8,rocket:11,energy:10,rail:6,plasma:7,cryo:10};
function fighterRunPose(f){
  const run=f.onGround&&Math.abs(f.vx)>30;
  const phase=f.runPhase||0;
  const moveDir=Math.abs(f.vx)>30?Math.sign(f.vx):f.facing;
  const bob=run?Math.abs(Math.sin(phase))*2.6:Math.sin(state.time*2.2+f.idx)*1.1;
  const hipY=9,footY=31;
  let feet,knees;
  if(run){
    const s1=Math.sin(phase),s2=Math.sin(phase+Math.PI);
    const lift1=Math.max(0,Math.cos(phase)),lift2=Math.max(0,-Math.cos(phase));
    feet=[[-3+s1*RUN_STRIDE,footY-lift1*10],[4+s2*RUN_STRIDE,footY-lift2*10]];
    knees=[[-3+s1*(RUN_STRIDE/2)+moveDir*(5+lift1*6),20-lift1*4],
           [4+s2*(RUN_STRIDE/2)+moveDir*(5+lift2*6),20-lift2*4]];
  }else if(!f.onGround){
    const d=f.facing,rising=f.vy<-120,falling=f.vy>260;
    feet=rising?[[d*-10,footY-4],[d*13,footY-16]]
      :falling?[[d*-12,footY-12],[d*11,footY-6]]:[[d*-9,footY-7],[d*12,footY-13]];
    knees=rising?[[d*-3,20],[d*8,15]]:falling?[[d*-5,16],[d*6,19]]:[[d*-2,19],[d*7,17]];
  }else{
    const d=f.facing;
    feet=[[d*-8,footY],[d*9,footY]];
    knees=[[d*-6,20],[d*7,20]];
  }
  return {run,phase,moveDir,bootDir:run?moveDir:f.facing,bob,hipY,footY,feet,knees};
}
function advanceRunPhase(f,dt){
  // Sinal pela velocidade: correr para a esquerda gira o ciclo ao contrário.
  // Sem o sinal, as pernas faziam o movimento de andar para trás nesse sentido.
  if(f.onGround&&Math.abs(f.vx)>30)f.runPhase+=f.vx*dt*RUN_PHASE_PER_PX;
  else if(!f.onGround)f.runPhase+=f.vx*dt*RUN_PHASE_PER_PX*0.35;
  f.runPhase%=Math.PI*2;
  return f.runPhase;
}
function fighterGunPose(f){
  const runPose=fighterRunPose(f),dir=f.facing;
  const recoilKick=f.recoilT>0?f.recoilT/130*0.06:0;
  const flinch=f.flinchT>0?Math.sin(clamp(f.flinchT/0.18,0,1)*Math.PI)*0.14:0;
  const leanRot=dir*clamp(f.aimPitch||0,-1.15,1.15)*0.52-dir*(recoilKick+flinch)
    +(runPose.run?dir*0.07:Math.sin(state.time*2.2+f.idx)*0.012);
  const rotPt=(px,py)=>{const c=Math.cos(leanRot),sn=Math.sin(leanRot);
    return [px*c-(py-4)*sn,4+px*sn+(py-4)*c];};
  const shoulderBack=rotPt(-dir*11,-22),shoulderFront=rotPt(dir*11,-22);
  const shoulderC=rotPt(0,-20);
  const w=WEAPONS[f.weapon];
  const recoil=f.recoilT>0?f.recoilT/130*5.5:0;
  const pickupRaise=f.pickupAnimT>0?Math.sin(clamp(1-f.pickupAnimT/0.55,0,1)*Math.PI)*9:0;
  const swapLift=f.swapAnimT>0?Math.sin(clamp(f.swapAnimT/0.22,0,1)*Math.PI)*7:0;
  const ax=Math.cos(f.aim),ay=Math.sin(f.aim);
  const gunLocal=[shoulderC[0]+ax*(15-recoil),
                  shoulderC[1]+8+ay*(15-recoil)-pickupRaise+swapLift];
  const muzzleLocal=[gunLocal[0]+ax*WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE,
                     gunLocal[1]+ay*WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE];
  const gunYAxis=ax>=0?[-ay,ax]:[ay,-ax]; // eixo +y do desenho da arma (com flip)
  const ejectLocal=[gunLocal[0]+ax*7-gunYAxis[0]*7,
                    gunLocal[1]+ay*7-gunYAxis[1]*7];
  const handBack=[gunLocal[0]+ax*2,gunLocal[1]+ay*2+5];
  const gripDist=Math.min(26,w.len*0.55);
  const handFront=[gunLocal[0]+ax*gripDist,gunLocal[1]+ay*gripDist+4];
  let bodyScaleX=1,bodyScaleY=1;
  if(f.landT>0){
    bodyScaleY=1-Math.sin(clamp(f.landT/0.18,0,1)*Math.PI)*0.10;
    bodyScaleX=2-bodyScaleY>1.1?1.08:1+(1-bodyScaleY)*0.8;
  }
  const toWorld=p=>({
    x:f.x+FIGHTER_BODY_SCALE*bodyScaleX*p[0],
    y:f.y-runPose.bob+31+FIGHTER_BODY_SCALE*bodyScaleY*(p[1]-31),
  });
  return {runPose,leanRot,shoulderBack,shoulderFront,shoulderC,
    gunLocal,muzzleLocal,ejectLocal,handBack,handFront,gunYAxis,
    bodyScaleX,bodyScaleY,toWorld,
    gun:toWorld(gunLocal),muzzle:toWorld(muzzleLocal),eject:toWorld(ejectLocal)};
}
function tryShoot(f,extraSpread){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.cooldown>0||f.reloadT>0||!f.alive)return false;
  if(inv.mag<=0){
    if(inv.reserve<=0){switchToUsableWeapon(f,"empty");return false;}
    if(f.isPlayer)SFX.empty();
    startReload(f);f.cooldown=220;return false;
  }
  inv.mag--;f.cooldown=w.rate;f.muzzle=80;f.recoilT=130;f.shootAnimT=0.16;
  if(f.isPlayer)state.stats.shots++;
  const pose=fighterGunPose(f),ahead=WEAPON_SPAWN_AHEAD[w.id]||3;
  const gx=pose.muzzle.x+Math.cos(f.aim)*ahead,gy=pose.muzzle.y+Math.sin(f.aim)*ahead;
  const spread=w.spread+(extraSpread||0);
  for(let i=0;i<w.pellets;i++){
    const a=f.aim+rand(-spread,spread)+(w.pellets>1?(i/(w.pellets-1)-0.5)*w.spread*1.7:0);
    state.bullets.push({
      x:gx,y:gy,vx:Math.cos(a)*w.speed,vy:Math.sin(a)*w.speed,age:0,spawnAhead:ahead,
      dmg:w.dmg,owner:f,weapon:w.id,color:w.color,life:w.life,
      pierce:!!w.pierce,explosive:!!w.explosive,splash:w.splash||0,
      grav:w.grav||0,homing:!!w.homing,slow:!!w.slow,
      target:w.homing?(f.aiTarget||nearestEnemy(f,900)):null,
      hitSet:new Set(),
    });
  }
  burst(pose.muzzle.x,pose.muzzle.y,w.id==="shotgun"||w.id==="sniper"?10:4,"#ffcf7a",210,0.15,3);
  // cápsulas ejetadas da janela da arma desenhada, para cima/trás do cano
  if(["pistol","smg","rifle","shotgun","sniper","heavy"].includes(w.id)){
    const upX=-pose.gunYAxis[0],upY=-pose.gunYAxis[1];
    for(let i=0;i<(w.id==="shotgun"?3:1);i++){
      const up=rand(105,175),back=rand(25,70);
      state.particles.push({x:pose.eject.x,y:pose.eject.y,
        vx:upX*up-Math.cos(f.aim)*back+rand(-18,18),
        vy:upY*up-Math.sin(f.aim)*back+rand(-18,18),
        life:rand(0.45,0.7),maxLife:0.7,color:"#ffcf7a",size:2.6,grav:900});
    }
  }
  f.vx-=Math.cos(f.aim)*w.recoil;
  sfxAt(w.sfx,f.x,f.y,f.isPlayer?1:0.92);
  // durabilidade: desgasta ao atirar; pistola nunca quebra
  if(w.wear>0&&inv.dur!=null){
    const before=inv.dur;
    inv.dur=Math.max(0,inv.dur-w.wear);
    if(f.isPlayer&&before>25&&inv.dur<=25&&inv.dur>0){
      addText(f.x,f.y-78,"⚠ "+w.name+" QUASE QUEBRANDO!","#ff9a5c",16);SFX.durabilityWarn();
    }
    if(inv.dur<=0){breakWeapon(f,w.id);return true;}
  }
  if(inv.mag===0){
    if(inv.reserve>0)startReload(f);
    else switchToUsableWeapon(f,"empty");
  }
  return true;
}
function breakWeapon(f,id){
  if(id==="pistol"||!f.inv[id])return false;
  const pose=f.weapon===id?fighterGunPose(f):null;
  delete f.inv[id];
  burst(pose?pose.gun.x:f.x,pose?pose.gun.y:f.y-10,20,"#ffb35c",280,0.5,3.6,500);
  sfxAt("weaponBreak",f.x,f.y,f.isPlayer?1:0.85);
  if(f.isPlayer)addText(f.x,f.y-78,"💥 "+WEAPONS[id].name+" QUEBROU!","#ff7a7a",18);
  if(f.weapon===id)switchToUsableWeapon(f,"break");
  if(f.isPlayer)updateCards(true);
  return true;
}
function explode(x,y,owner,weaponId){
  const w=WEAPONS[weaponId];
  burst(x,y,42,"#ff8a3c",460,0.6,6,500);
  burst(x,y,22,"#ffd76a",300,0.45,5,300);
  burst(x,y,14,"#8a7dff",200,0.7,7,-120);
  state.shake=Math.min(16,state.shake+(nearPlayer({x,y},620)?9:3));
  sfxAt("explosion",x,y,1);
  for(const f of state.fighters){
    if(!f.alive)continue;
    const d=Math.hypot(f.x-x,f.y-y);
    if(d<w.splash+f.w/2){
      const fall=1-(d/(w.splash+f.w/2))*0.65;
      damage(f,Math.round(w.dmg*fall),owner,weaponId);
      const a=Math.atan2(f.y-y,f.x-x);
      f.vx+=Math.cos(a)*380*fall;f.vy+=Math.sin(a)*380*fall-120;
    }
  }
}
function damage(victim,amount,attacker,weaponId){
  if(!victim.alive||amount<=0)return;
  if(victim.spawnProtectT>0&&amount<900)return; // proteção breve ao renascer
  let left=amount;
  victim.shieldRegenT=6;
  if(victim.shield>0){
    const absorbed=Math.min(left,victim.shield*1.5);
    victim.shield=Math.max(0,Math.round((victim.shield-absorbed/1.5)*1000)/1000);
    left=Math.max(0,left-absorbed); if(left<0.01)left=0;victim.shieldHitT=0.32;
    if(absorbed>0)sfxAt("shieldHit",victim.x,victim.y,victim.isPlayer?0.9:0.5);
    if(victim.shield<=0&&absorbed>0){
      sfxAt("shieldBreak",victim.x,victim.y,victim.isPlayer?1:0.7);
      burst(victim.x,victim.y-8,16,"#7df3ff",300,0.45,3.4);
      if(victim.isPlayer)addText(victim.x,victim.y-76,"ESCUDO QUEBROU!","#7df3ff",16);
    }
  }
  if(attacker&&attacker!==victim){
    if(victim.isPlayer)state.stats.dmgToPlayer+=amount;
    else if(!attacker.isPlayer)state.stats.dmgToBots+=amount;
  }
  victim.hp-=left;victim.hurtFlash=160;victim.flinchT=0.18;
  if(weaponId&&WEAPONS[weaponId]&&WEAPONS[weaponId].slow)victim.slowT=1.6;
  addText(victim.x+rand(-12,12),victim.y-50,"-"+amount,victim.isPlayer?"#ff7a7a":"#ffe9a3",victim.isPlayer?19:16);
  burst(victim.x,victim.y-8,7,victim.body,240,0.35,3.5,600);
  if(attacker&&attacker.isPlayer&&!victim.isPlayer){state.hitmark=110;SFX.hit();}
  if(victim.isPlayer){
    SFX.hurt();state.dmgT=420;
    if(attacker)state.dmgDir=Math.atan2(attacker.y-victim.y,attacker.x-victim.x);
  }
  if(victim.hp<=0)kill(victim,attacker,weaponId);
}
function kill(victim,attacker,weaponId){
  victim.hp=0;victim.alive=false;victim.deaths++;victim.deadT=0;victim.respawnT=2.6;
  victim.aiTarget=null;
  burst(victim.x,victim.y,34,victim.body,380,0.7,5,700);
  burst(victim.x,victim.y,18,victim.accent,280,0.6,4,500);
  sfxAt("death",victim.x,victim.y,0.95);
  if(attacker&&attacker!==victim){
    attacker.kills++;
    addFeed(`${attacker.name} ▸ ${victim.name}  (${WEAPONS[weaponId]?WEAPONS[weaponId].name:""})`,
            attacker.isPlayer?"#ffd76a":victim.isPlayer?"#ff9a9a":"#d9d2ff");
    if(attacker.isPlayer){addText(player.x,player.y-84,"ABATE! +1","#ffd76a",24);SFX.killConfirm();state.shake=Math.min(10,state.shake+2.5);}
  }else{
    addFeed(`${victim.name} caiu da estação`,"#d9d2ff");
  }
}

// ---------------------------------------------------------------- pickups / portais
function updatePickups(dt){
  for(const p of state.pickups){
    if(!p.active){
      p.timer-=dt;
      if(p.timer<=0)respawnPickup(p); // volta em outro lugar (e outra arma)
      continue;
    }
    for(const f of state.fighters){
      if(!f.alive)continue;
      if(Math.abs(f.x-p.x)>58||Math.abs(f.y-p.y)>68)continue;
      const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a";
      if(p.kind==="health"){
        if(f.hp>=100)continue;
        f.hp=Math.min(100,f.hp+p.amount);f.healAnimT=0.85;
        for(let i=0;i<9;i++)state.fx.push({kind:"cross",x:f.x+rand(-24,24),y:f.y+rand(-6,26),
          t:-i*0.045,dur:0.8,color:"#51ff8a"});
        if(f.isPlayer){addText(f.x,f.y-64,"+"+p.amount+" VIDA","#51ff8a",19);SFX.heal();}
        else sfxAt("heal",f.x,f.y,0.55);
      }else if(p.kind==="shield"){
        if(f.shield>=100)continue;
        f.shield=Math.min(100,f.shield+p.amount);f.shieldAnimT=0.9;
        state.fx.push({kind:"ring",x:f.x,y:f.y-8,t:0,dur:0.65,color:"#7df3ff",fighter:f});
        if(f.isPlayer){addText(f.x,f.y-64,"+"+p.amount+" ESCUDO","#7df3ff",19);SFX.shieldUp();}
        else sfxAt("shieldUp",f.x,f.y,0.55);
      }else{
        const isNew=giveWeapon(f,p.weapon),replaced=f.lastReplacedWeapon;f.pickupAnimT=0.55;
        state.fx.push({kind:"ring",x:p.x,y:p.y,t:0,dur:0.55,color:"#ffd76a"});
        if(f.isPlayer){
          if(isNew)f.weapon=p.weapon;
          const pp={x:VW/2+(p.x-state.cam.x)*cameraZoom(),y:VH/2+(p.y-state.cam.y)*cameraZoom()};
          state.fx.push({kind:"flyWeapon",weapon:p.weapon,sx:pp.x,sy:pp.y,t:0,dur:0.55,color:"#ffd76a"});
          addText(f.x,f.y-64,WEAPONS[p.weapon].name+(isNew?(replaced?" (trocou "+WEAPONS[replaced].name+")":"!"):" +munição"),"#ffd76a",19);SFX.pickup();
        }else{
          if(isNew&&Math.random()<0.8)f.weapon=p.weapon;
          sfxAt("pickup",f.x,f.y,0.5);
        }
      }
      burst(p.x,p.y,18,color,250,0.45,3.8);
      p.active=false;p.timer=p.kind==="weapon"?12:10;
      break;
    }
  }
}
function teleportFighter(f,fromPortal){
  const dests=PORTALS.filter(p=>p!==fromPortal);
  const dest=dests[Math.floor(Math.random()*dests.length)];
  burst(f.x,f.y,26,"#7df3ff",320,0.5,4);
  burst(f.x,f.y,16,"#c792ff",240,0.6,4);
  const dir=dest.x<WORLD.w/2?1:-1;
  f.x=dest.x+dir*72;f.y=dest.y;
  f.vx=dir*260;f.vy=-160;f.facing=dir;f.aim=dir>0?0:Math.PI;
  f.portalCd=3;f.aiTarget=null;
  burst(f.x,f.y,26,"#7df3ff",320,0.5,4);
  burst(f.x,f.y,16,"#c792ff",240,0.6,4);
  state.stats.portals++;
  sfxAt("portal",f.x,f.y,f.isPlayer?1:0.8);
  if(f.isPlayer)addText(f.x,f.y-64,"🌀 PORTAL!","#bffcff",19);
  return dest;
}
function updatePortals(){
  for(const f of state.fighters){
    if(!f.alive||f.portalCd>0)continue;
    for(const p of PORTALS){
      if(Math.abs(f.x-p.x)<42&&Math.abs(f.y-p.y)<58){teleportFighter(f,p);break;}
    }
  }
}

// ---------------------------------------------------------------- IA dos bots
function groundAhead(f,dir){
  const px=f.x+dir*(f.w/2+26), py=f.y+f.h/2+14;
  return PLATFORMS.some(p=>px>p.x&&px<p.x+p.w&&py>p.y-6&&py<p.y+p.h+70);
}
function botThink(f,dt){
  const ai=f.ai;ai.thinkT-=dt;ai.strafeT-=dt;
  if(ai.strafeT<=0){ai.strafe=Math.random()<0.5?-1:1;ai.strafeT=rand(0.7,1.8);}

  // Alvo equilibrado: distância + vida baixa + oportunidade, com penalidade
  // para o jogador e teto de bots atacando o jogador ao mesmo tempo.
  ai.retargetT-=dt;ai.reactT-=dt;
  const attackersOnPlayer=state.fighters.filter(o=>o!==f&&!o.isPlayer&&o.alive&&o.ai&&o.ai.target&&o.ai.target.isPlayer).length;
  let target=ai.target&&ai.target.alive?ai.target:null,bestD=target?dist2(f.x,f.y,target.x,target.y):1e12;
  if(!target||ai.retargetT<=0){
    ai.retargetT=rand(0.9,1.8);
    let bestScore=1e18;
    for(const o of state.fighters){
      if(o===f||!o.alive)continue;
      const d=Math.sqrt(dist2(f.x,f.y,o.x,o.y));
      let score=d*(0.72+0.28*(o.hp+o.shield)/140);      // perto e fraco = atraente
      if(o.isPlayer){
        score*=1.6;                                       // não persegue o jogador à toa
        if(attackersOnPlayer>=2)score*=2.6;               // teto prático: 2 por vez
        if(d<300)score*=0.55;                             // mas se estiver colado, luta
      }
      if(o===target)score*=0.78;                          // teimosia: não troca toda hora
      score*=rand(0.9,1.1);
      if(score<bestScore){bestScore=score;target=o;bestD=d*d;}
    }
    if(target!==ai.target)ai.reactT=rand(0.28,0.55);     // reação humana ao trocar de alvo
    ai.target=target;
  }

  let goalX=target?target.x:WORLD.w/2, goalY=target?target.y:WORLD.h/2;
  if(ai.thinkT<=0){
    ai.thinkT=0.28;ai.goal=null;ai.goalPortal=null;
    if(f.hp<42){
      const h=state.pickups.filter(p=>p.active&&p.kind==="health")
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(h)ai.goal=h;
    }
    if(!ai.goal&&f.shield<25&&Math.random()<0.5){
      const s=state.pickups.filter(p=>p.active&&p.kind==="shield")
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(s&&dist2(f.x,f.y,s.x,s.y)<620*620)ai.goal=s;
    }
    const curInv=f.inv[f.weapon];
    const needsWeapon=ownedWeapons(f).length<5||(curInv&&curInv.dur!=null&&curInv.dur<30);
    if(!ai.goal&&needsWeapon&&Math.random()<0.8){
      const wp=state.pickups.filter(p=>p.active&&p.kind==="weapon"&&(!f.inv[p.weapon]||f.inv[p.weapon].dur<45))
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(wp&&dist2(f.x,f.y,wp.x,wp.y)<760*760)ai.goal=wp;
    }
    // Alvo muito longe: usa portal próximo para atravessar o mapa
    if(!ai.goal&&target&&bestD>1450*1450&&f.portalCd<=0){
      const portal=[...PORTALS].sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(portal&&dist2(f.x,f.y,portal.x,portal.y)<820*820)ai.goalPortal=portal;
    }
    const pref=["sniper","rail","rocket","grenade","plasma","heavy","energy","rifle","cryo","smg","shotgun","pistol"];
    for(const id of pref){
      const inv=f.inv[id];
      if(inv&&weaponUsable(f,id)&&(id==="pistol"||inv.dur==null||inv.dur>12)){
        // escopeta só de perto; longe, prefere outra
        if(id==="shotgun"&&target&&bestD>420*420)continue;
        if(f.weapon!==id&&Math.random()<0.8)f.weapon=id;
        break;
      }
    }
    const cur=f.inv[f.weapon];
    if(cur&&cur.mag===0)startReload(f);
  }
  if(ai.goal&&ai.goal.active){goalX=ai.goal.x;goalY=ai.goal.y;}
  else if(ai.goalPortal){goalX=ai.goalPortal.x;goalY=ai.goalPortal.y;}

  const dx=goalX-f.x, dy=goalY-f.y;
  const distT=target?Math.hypot(target.x-f.x,target.y-f.y):9999;
  const los=!!(target&&distT<920);

  let move=0;
  if(ai.goal||ai.goalPortal){ move=Math.abs(dx)>24?Math.sign(dx):0; }
  else if(target){
    if(distT>340)move=Math.sign(dx);
    else if(distT<155)move=-Math.sign(dx);
    else move=ai.strafe*(los?1:Math.sign(dx)||1);
    if(dy>190&&Math.abs(dx)<130)move=ai.strafe; // alvo embaixo: procura a borda
  }
  // Anti-travamento: tentando andar e não saindo do lugar -> pula / muda de lado
  if(move!==0&&Math.abs(f.x-ai.lastX)<2&&f.onGround)ai.stuckT+=dt;else ai.stuckT=0;
  ai.lastX=f.x;
  ai.moveDir=move;

  ai.wantJump=false;
  if(f.onGround){
    if(dy<-70&&Math.abs(dx)<470)ai.wantJump=true;
    else if(move!==0&&!groundAhead(f,move)&&dy<120)ai.wantJump=Math.random()<0.85;
    else if(ai.stuckT>0.45){ai.wantJump=true;ai.strafe*=-1;ai.stuckT=0;}
    else if(Math.random()<dt*0.22)ai.wantJump=true;
  }else if(f.vy>60&&f.jumps===1&&dy<-40){
    ai.wantJump=true;
  }

  if(target&&los){
    const lead=clamp(distT/950,0,0.45)*0.45;
    const tx=target.x+target.vx*lead, ty=target.y-10+target.vy*lead*0.6;
    const err=(1.1-ai.skill)*0.24+0.045+(target.isPlayer?0.03:0);
    const desired=Math.atan2(ty-(f.y-10),tx-f.x)+rand(-err,err);
    f.aim+=clamp(angDiff(desired,f.aim),-4.6*dt,4.6*dt);
    f.facing=Math.cos(f.aim)>=0?1:-1;
    f.aiTarget=target;
    ai.burstT-=dt;ai.pauseT-=dt;
    if(ai.burstT<=0&&ai.pauseT<=0){ai.pauseT=rand(0.35,0.85);ai.burstT=rand(0.5,1.15);}
    if(ai.reactT<=0&&ai.pauseT<=0&&Math.abs(angDiff(desired,f.aim))<0.19&&distT<Math.min(840,WEAPONS[f.weapon].range+50)){
      // Automática e semiautomática repetem enquanto a rajada dura;
      // quem manda no intervalo é a cadência (cooldown) de cada arma.
      tryShoot(f,(1.08-ai.skill)*0.06);
    }
  }else{
    f.aiTarget=null;
    if(move!==0)f.facing=move;
    f.aim=f.facing>0?0:Math.PI;
  }
}

// ---------------------------------------------------------------- física / atualização
function jump(f){
  if(!f.alive)return false;
  if(f.onGround||f.coyoteT>0){
    f.vy=-862;f.onGround=false;f.coyoteT=0;f.jumps=1;f.jumpBufferT=0;
    burst(f.x,f.y+f.h/2,7,"#cfc6ff",160,0.3,3);
    if(f.isPlayer)SFX.jump();else sfxAt("jump",f.x,f.y,0.4);
    return true;
  }
  if(f.jumps===1){
    f.vy=-792;f.jumps=2;f.jumpBufferT=0;
    for(let i=0;i<18;i++)
      state.particles.push({x:f.x+rand(-8,8),y:f.y+f.h/2,vx:rand(-75,75)-f.vx*0.25,vy:rand(230,440),
        life:rand(0.25,0.5),maxLife:0.5,color:i%3?"#ffb35c":"#7df3ff",size:rand(2.5,5),grav:-300});
    sfxAt("thruster",f.x,f.y,f.isPlayer?1:0.75);
    return true;
  }
  return false;
}
function moveFighter(f,dt,moveDir){
  const slowMul=f.slowT>0?0.45:1;
  const maxSpeed=(f.isPlayer?398:338*f.ai.skill)*slowMul;
  const wasGround=f.onGround, prevVy=f.vy;
  const targetVx=clamp(moveDir,-1,1)*maxSpeed;
  const accel=f.onGround?(moveDir!==0?3900:3600):2500;
  f.vx+=clamp(targetVx-f.vx,-accel*dt,accel*dt);
  if(moveDir!==0&&(f.isPlayer||!f.ai.target))f.facing=Math.sign(moveDir);
  f.vy=Math.min(f.vy+GRAV*dt,1250);
  const prevBottom=f.y+f.h/2;
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  f.x=clamp(f.x,52,WORLD.w-52);
  f.y=Math.max(f.y,40);
  f.onGround=false;
  // plataformas one-way (sem paredes: circulação aberta)
  if(f.vy>=0){
    for(const p of PLATFORMS){
      if(f.x+f.w/2>p.x+4&&f.x-f.w/2<p.x+p.w-4){
        const bottom=f.y+f.h/2;
        if(prevBottom<=p.y+12&&bottom>=p.y){
          f.y=p.y-f.h/2;f.vy=0;f.onGround=true;f.jumps=0;break;
        }
      }
    }
  }
  if(f.onGround){
    f.coyoteT=0.11;
    if(!wasGround&&prevVy>260){
      f.landT=0.18;
      burst(f.x,f.y+f.h/2,Math.min(12,4+prevVy/90),"#b9a8ff",170,0.32,3);
      if(prevVy>520)sfxAt("land",f.x,f.y,f.isPlayer?0.9:0.45);
    }
    // buffer: apertou pular um instante antes de pousar -> pula ao encostar
    if(f.isPlayer&&f.jumpBufferT>0)jump(f);
  }else if(wasGround&&f.jumps===0){
    f.jumps=1; // saiu da borda: ainda tem o propulsor
  }
  if(f.y>WORLD.h+160)damage(f,999,null,null);
  advanceRunPhase(f,dt);
  if(f.slowT>0&&Math.random()<dt*14)
    state.particles.push({x:f.x+rand(-16,16),y:f.y+rand(-26,26),vx:rand(-20,20),vy:rand(-30,10),
      life:0.5,maxLife:0.5,color:"#bffcff",size:2.4,grav:0});
}
function updateFighterTimers(f,dt){
  if(f.alive&&f.reloadT<=0)switchToUsableWeapon(f,"empty");
  if(f.cooldown>0)f.cooldown-=dt*1000;
  if(f.muzzle>0)f.muzzle-=dt*1000;
  if(f.recoilT>0)f.recoilT-=dt*1000;
  if(f.hurtFlash>0)f.hurtFlash-=dt*1000;
  if(f.slowT>0)f.slowT-=dt;
  if(f.spawnProtectT>0)f.spawnProtectT-=dt;
  if(f.flinchT>0)f.flinchT-=dt;
  if(f.shieldRegenT>0)f.shieldRegenT-=dt;
  else if(f.alive&&f.shield<50)f.shield=Math.min(50,f.shield+5*dt); // regenera até metade
  // tronco acompanha a mira (suavizado)
  const pitch=Math.atan2(Math.sin(f.aim),Math.cos(f.aim)*f.facing);
  f.aimPitch=lerp(f.aimPitch||0,clamp(pitch,-1.15,1.15),1-Math.pow(0.0001,dt));
  if(f.portalCd>0)f.portalCd-=dt;
  if(f.shootAnimT>0)f.shootAnimT-=dt;
  if(f.pickupAnimT>0)f.pickupAnimT-=dt;
  if(f.shieldAnimT>0)f.shieldAnimT-=dt;
  if(f.healAnimT>0)f.healAnimT-=dt;
  if(f.shieldHitT>0)f.shieldHitT-=dt;
  if(f.landT>0)f.landT-=dt;
  if(f.swapAnimT>0)f.swapAnimT-=dt;
  if(f.coyoteT>0&&!f.onGround)f.coyoteT-=dt;
  if(f.jumpBufferT>0)f.jumpBufferT-=dt;
  if(f.reloadT>0){
    f.reloadT-=dt*1000;
    if(f.reloadT<=0){
      const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
      if(inv){
        const need=w.mag-inv.mag,take=inv.reserve===Infinity?need:Math.min(need,inv.reserve);
        inv.mag+=take;if(inv.reserve!==Infinity)inv.reserve-=take;
      }
      f.reloadDur=0;sfxAt("reloadEnd",f.x,f.y,f.isPlayer?1:0.7);
      if(f.isPlayer)addText(f.x,f.y-62,"PRONTA!","#51ff8a",14);
    }
  }
  if(!f.alive){
    f.deadT+=dt;f.respawnT-=dt;
    if(f.respawnT<=0&&state.mode==="playing")spawnFighter(f,false);
  }
}

function playerMoveInput(){
  let move=0;
  if(keys["a"]||keys["arrowleft"]||touch.left)move-=1;
  if(keys["d"]||keys["arrowright"]||touch.right)move+=1;
  if(settings.controlScheme!=="arrows"&&touch.joyX!==0)move=touch.joyX;
  return clamp(move,-1,1);
}
function updatePlayer(dt){
  if(!player.alive)return;
  const move=playerMoveInput();
  // pulo/propulsor antes de mover: resposta imediata ao toque
  if(jumpQueued||player.jumpBufferT>0){
    if(jump(player))jumpQueued=false;
    else if(player.onGround||player.coyoteT>0||player.jumps<2)jumpQueued=false;
  }
  moveFighter(player,dt,move);
  const firing=aim.active||mouse.down||keys["j"]||keys["f"]||touch.aimJoy.firing;
  if(touch.aimJoy.active&&touch.aimJoy.mag>0.18){
    player.aim=touch.aimJoy.angle;
    player.facing=Math.cos(player.aim)>=0?1:-1;
  }
  if(aim.active)updateAimFromScreen(aim.x,aim.y);
  if(firing){
    if(!aim.active&&mouse.seen&&!touch.using)updateAimFromScreen(mouse.x,mouse.y);
    // Segurar o joystick/toque/clique mantém o tiro: automática e
    // semiautomática repetem sozinhas na cadência própria da arma.
    tryShoot(player);
    player._triggerHeld=true;
  }else{
    player._triggerHeld=false;
    if(mouse.seen&&!touch.using){
      updateAimFromScreen(mouse.x,mouse.y);
    }else if(move!==0&&!aim.active&&!touch.aimJoy.active){
      player.facing=Math.sign(move);
      player.aim=move>0?0:Math.PI;
    }
  }
  const rb=$("btnReload");
  if(rb)rb.classList.toggle("reloading",player.reloadT>0);
}

function updateBullets(dt){
  for(let i=state.bullets.length-1;i>=0;i--){
    const b=state.bullets[i];
    b.life-=dt;b.age=(b.age||0)+dt;
    if(b.grav)b.vy+=b.grav*dt;
    if(b.homing){
      if(!b.target||!b.target.alive)b.target=nearestEnemy(b.owner,900);
      if(b.target){
        const desired=Math.atan2((b.target.y-10)-b.y,b.target.x-b.x);
        const cur=Math.atan2(b.vy,b.vx);
        const next=cur+clamp(angDiff(desired,cur),-3.4*dt,3.4*dt);
        const sp=Math.hypot(b.vx,b.vy);
        b.vx=Math.cos(next)*sp;b.vy=Math.sin(next)*sp;
      }
      // rastro curto: o antigo durava o bastante para desenhar uma linha
      // pontilhada do projétil até perto do chão quando ele subia
      if(Math.random()<dt*26)
        state.particles.push({x:b.x,y:b.y,vx:rand(-24,24),vy:rand(-24,24),life:0.18,maxLife:0.18,color:"#c792ff",size:3.2,grav:0});
    }
    const steps=(b.weapon==="rail"||b.weapon==="sniper")?5:3;
    let dead=b.life<=0;
    if(dead&&b.explosive)explode(b.x,b.y,b.owner,b.weapon);
    for(let s=0;s<steps&&!dead;s++){
      const prevY=b.y;
      b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
      if(b.weapon==="rocket"&&Math.random()<dt*10)
        state.particles.push({x:b.x,y:b.y,vx:rand(-30,30),vy:rand(-30,30),life:0.24,maxLife:0.24,color:"#ffb35c",size:3.4,grav:-160});
      if(b.x<16||b.x>WORLD.w-16||b.y<8||b.y>WORLD.h-4){
        if(b.explosive)explode(clamp(b.x,24,WORLD.w-24),clamp(b.y,24,WORLD.h-24),b.owner,b.weapon);
        dead=true;break;
      }
      for(const p of PLATFORMS){
        // Plataformas one-way: tiro atravessa por baixo e só bate vindo de cima
        if(b.x>p.x&&b.x<p.x+p.w&&b.y>p.y&&b.y<p.y+p.h&&(p.ground||(b.vy>0&&prevY<=p.y+3))){
          if(b.explosive)explode(b.x,b.y,b.owner,b.weapon);
          else burst(b.x,b.y,5,"#ffe9a3",200,0.25,2.5);
          dead=true;break;
        }
      }
      if(dead)break;
      for(const f of state.fighters){
        if(!f.alive||f===b.owner||b.hitSet.has(f))continue;
        if(Math.abs(b.x-f.x)<f.w/2+4&&b.y>f.y-f.h/2-4&&b.y<f.y+f.h/2+4){
          b.hitSet.add(f);
          if(b.explosive){explode(b.x,b.y,b.owner,b.weapon);dead=true;}
          else{
            damage(f,b.dmg,b.owner,b.weapon);
            if(!b.pierce)dead=true;
            else burst(b.x,b.y,10,"#7df3ff",300,0.3,3);
          }
          break;
        }
      }
    }
    if(dead)state.bullets.splice(i,1);
  }
}

function update(dt){
  state.time+=dt;
  if(state.mode==="playing"){
    state.timeLeft-=dt;
    if(state.timeLeft<=0){state.timeLeft=0;endMatch();return;}
  }
  updatePlayer(dt);
  for(const f of state.fighters){
    updateFighterTimers(f,dt);
    if(!f.isPlayer&&f.alive){
      botThink(f,dt);
      moveFighter(f,dt,f.ai.moveDir);
      if(f.ai.wantJump)jump(f);
    }
  }
  updateBullets(dt);
  updatePickups(dt);
  for(let i=state.fx.length-1;i>=0;i--){
    const e=state.fx[i];e.t+=dt;
    if(e.fighter){e.x=e.fighter.x;e.y=e.fighter.y-8;}
    if(e.t>=e.dur)state.fx.splice(i,1);
  }
  updatePortals();
  for(let i=state.particles.length-1;i>=0;i--){
    const p=state.particles[i];p.life-=dt;
    if(p.life<=0){state.particles.splice(i,1);continue;}
    p.vy+=(p.grav||0)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
  }
  for(let i=state.texts.length-1;i>=0;i--){
    const t=state.texts[i];t.life-=dt;t.y-=44*dt;
    if(t.life<=0)state.texts.splice(i,1);
  }
  for(const f of state.feed)f.life-=dt;
  state.feed=state.feed.filter(f=>f.life>0);
  if(state.hitmark>0)state.hitmark-=dt*1000;
  if(state.dmgT>0)state.dmgT-=dt*1000;
  state.shake=Math.max(0,state.shake-dt*46);
  updateCards(false);
  // Câmera suave com zoom da configuração, presa ao mundo
  const zoom=cameraZoom();
  const viewW=VW/zoom,viewH=VH/zoom;
  const lookX=player.alive?Math.cos(player.aim)*64:0;
  const tx=player.x+lookX, ty=player.y-26;
  const k=1-Math.pow(0.0018,dt);
  const minX=Math.min(viewW/2,WORLD.w/2),maxX=Math.max(WORLD.w-viewW/2,WORLD.w/2);
  const minY=Math.min(viewH/2,WORLD.h/2),maxY=Math.max(WORLD.h-viewH/2,WORLD.h/2);
  state.cam.x=lerp(state.cam.x,clamp(tx,minX,maxX),k);
  state.cam.y=lerp(state.cam.y,clamp(ty,minY,maxY),k);
}

// ---------------------------------------------------------------- desenho
const STARS=[];
for(let i=0;i<280;i++)STARS.push({x:Math.random(),y:Math.random(),r:rand(0.6,2.1),p:rand(0.06,0.36),tw:rand(0,6.28)});
function rr(c,x,y,w,h,r){
  c.beginPath();
  c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
}
function drawBackground(){
  const th=currentMap.theme;
  const g=ctx.createLinearGradient(0,0,0,VH);
  g.addColorStop(0,th.sky[0]);g.addColorStop(0.45,th.sky[1]);g.addColorStop(0.8,th.sky[2]);g.addColorStop(1,th.sky[3]);
  ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  const neb=(x,y,r,c)=>{const rg=ctx.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,c);rg.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=rg;ctx.fillRect(x-r,y-r,r*2,r*2);};
  neb(VW*0.18-state.cam.x*0.03,VH*0.3,VW*0.42,th.neb[0]);
  neb(VW*0.85-state.cam.x*0.02,VH*0.75,VW*0.36,th.neb[1]);
  neb(VW*0.55,VH*0.08,VW*0.3,"rgba(255,110,60,0.10)");
  for(const s of STARS){
    const x=((s.x*VW*1.4-state.cam.x*s.p)%(VW+8)+VW+8)%(VW+8)-4;
    const y=((s.y*VH*1.3-state.cam.y*s.p*0.6)%(VH+8)+VH+8)%(VH+8)-4;
    ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*1.4+s.tw));
    ctx.fillStyle="#e8f6ff";ctx.beginPath();ctx.arc(x,y,s.r,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  // planeta roxo com anel (parallax)
  const px=VW*0.78-state.cam.x*0.04, py=VH*0.30-state.cam.y*0.028, pr=Math.min(VW,VH)*0.30;
  const pg=ctx.createRadialGradient(px-pr*0.4,py-pr*0.4,pr*0.1,px,py,pr);
  pg.addColorStop(0,th.planet[0]);pg.addColorStop(0.55,th.planet[1]);pg.addColorStop(1,th.planet[2]);
  ctx.fillStyle=pg;ctx.beginPath();ctx.arc(px,py,pr,0,6.29);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(px,py,pr,0,6.29);ctx.clip();
  const spin=backgroundAnimState(state.time);
  // Superfície girando: faixas, continentes e nuvens deslizam pelo disco.
  for(let i=0;i<5;i++){
    const bandY=py-pr*0.62+i*pr*0.31;
    const speed=pr*(0.018+i*0.006), span=pr*2.7;
    const off=((state.time*speed+i*pr*0.73)%span+span)%span-pr*1.35;
    ctx.fillStyle=i%2?"rgba(255,255,255,0.16)":"rgba(20,8,60,0.20)";
    ctx.beginPath();ctx.ellipse(px+off,bandY,pr*0.78,pr*(0.07+i*0.012),0.1,0,6.29);ctx.fill();
    ctx.beginPath();ctx.ellipse(px+off-span,bandY,pr*0.78,pr*(0.07+i*0.012),0.1,0,6.29);ctx.fill();
  }
  for(let i=0;i<7;i++){
    const span=pr*2.5,speed=pr*0.028;
    const off=((state.time*speed+i*pr*0.61)%span+span)%span-pr*1.25;
    const cy=py-pr*0.55+(i%4)*pr*0.34+Math.sin(i*2.1)*pr*0.05;
    ctx.fillStyle="rgba(255,255,255,0.34)";
    for(const dx of [off,off-span]){
      ctx.beginPath();ctx.ellipse(px+dx,cy,pr*0.20,pr*0.055,0,0,6.29);ctx.fill();
      ctx.beginPath();ctx.ellipse(px+dx+pr*0.13,cy-pr*0.035,pr*0.13,pr*0.045,0,0,6.29);ctx.fill();
    }
  }
  ctx.fillStyle="rgba(10,4,32,0.38)";ctx.beginPath();ctx.ellipse(px+pr*0.55,py+pr*0.2,pr*0.75,pr*1.05,0.4,0,6.29);ctx.fill();
  ctx.restore();
  // satélite orbitando o planeta
  const satA=spin.satelliteAngle;
  const satX=px+Math.cos(satA)*pr*1.42,satY=py+pr*0.08+Math.sin(satA)*pr*0.28;
  ctx.fillStyle="#d9e6ff";ctx.fillRect(satX-5,satY-3,10,6);
  ctx.fillStyle="#38c8ff";ctx.fillRect(satX-17,satY-2,10,4);ctx.fillRect(satX+7,satY-2,10,4);
  if(Math.sin(state.time*5)>0.35){ctx.fillStyle="#ff5c5c";ctx.beginPath();ctx.arc(satX,satY-6,2.4,0,6.29);ctx.fill();}
  ctx.strokeStyle="rgba(125,243,255,0.5)";ctx.lineWidth=5;
  ctx.beginPath();ctx.ellipse(px,py+pr*0.08,pr*1.55,pr*0.30,-0.16,0.15,Math.PI-0.15);ctx.stroke();
  ctx.strokeStyle="rgba(255,170,90,0.35)";ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(px,py+pr*0.08,pr*1.72,pr*0.34,-0.16,0.15,Math.PI-0.15);ctx.stroke();
  // lua
  const mx=VW*0.10-state.cam.x*0.055,my=VH*0.16-state.cam.y*0.038;
  ctx.fillStyle="#d9e6ff";ctx.beginPath();ctx.arc(mx,my,17,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(120,140,190,0.55)";
  ctx.beginPath();ctx.arc(mx-5,my-3,4,0,6.29);ctx.arc(mx+6,my+6,3,0,6.29);ctx.fill();
  // estação orbital ao fundo (parallax, janelas e antenas piscando)
  ctx.fillStyle="rgba(16,8,42,0.72)";
  const baseY=VH*0.94-state.cam.y*0.045;
  for(let i=0;i<8;i++){
    const bx=((i*330-state.cam.x*0.13)%(VW+420)+VW+420)%(VW+420)-210;
    const bh=90+((i*67)%140);
    ctx.fillRect(bx,baseY-bh,118,bh+VH*0.1);
    ctx.fillRect(bx+46,baseY-bh-34,10,34);
    const blink=0.35+0.65*Math.abs(Math.sin(state.time*2+i*1.7));
    ctx.fillStyle=`rgba(125,243,255,${blink})`;
    ctx.beginPath();ctx.arc(bx+51,baseY-bh-38,3.2,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(255,190,90,0.8)";
    for(let wy=0;wy<4;wy++)for(let wx=0;wx<3;wx++)
      if((i+wy+wx)%2===0)ctx.fillRect(bx+16+wx*36,baseY-bh+18+wy*30,13,7);
    // painéis, tubulação e cabos da estação ao fundo
    ctx.strokeStyle="rgba(125,160,255,0.20)";ctx.lineWidth=1.6;
    for(let py=baseY-bh+34;py<baseY;py+=42){ctx.beginPath();ctx.moveTo(bx+5,py);ctx.lineTo(bx+113,py);ctx.stroke();}
    ctx.strokeStyle="rgba(10,5,30,0.65)";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(bx+51,baseY-bh-30);
    ctx.quadraticCurveTo(bx+190,baseY-bh+26,bx+330,baseY-((i+1)*67%140)-30);ctx.stroke();
    ctx.strokeStyle="rgba(125,243,255,0.28)";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(bx+92,baseY-bh-8,17,Math.PI*0.9,Math.PI*1.85);ctx.stroke();
    ctx.beginPath();ctx.moveTo(bx+92,baseY-bh-8);ctx.lineTo(bx+106,baseY-bh-24);ctx.stroke();
    ctx.fillStyle="rgba(16,8,42,0.72)";
  }
  // cenário de fundo próprio de cada mapa
  if(th.prop==="reactor"){
    const rx=VW/2-state.cam.x*0.06+VW*0.06, ry=VH*0.52-state.cam.y*0.03, rr2=Math.min(VW,VH)*0.34;
    const rg=ctx.createRadialGradient(rx,ry,4,rx,ry,rr2);
    rg.addColorStop(0,"rgba(255,240,200,0.95)");rg.addColorStop(0.25,"rgba(255,150,50,0.75)");
    rg.addColorStop(0.6,"rgba(249,115,22,0.25)");rg.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=rg;ctx.beginPath();ctx.arc(rx,ry,rr2,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(255,179,92,0.55)";ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(rx,ry,rr2*0.52,state.time*0.4,state.time*0.4+4.6);ctx.stroke();
    ctx.strokeStyle="rgba(45,212,191,0.5)";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.arc(rx,ry,rr2*0.68,-state.time*0.3,-state.time*0.3+4.2);ctx.stroke();
    ctx.fillStyle="rgba(10,20,36,0.8)";
    ctx.fillRect(rx-rr2*0.9,ry+rr2*0.72,rr2*1.8,10);
  }else if(th.prop==="city"){
    for(let i=0;i<6;i++){
      const bx=((i*430-state.cam.x*0.2)%(VW+460)+VW+460)%(VW+460)-230;
      const by=VH*(0.30+(i%3)*0.13)-state.cam.y*0.035;
      const col=i%2?"rgba(255,110,231,":"rgba(56,200,255,";
      ctx.strokeStyle=col+"0.75)";ctx.lineWidth=2.4;
      rr(ctx,bx,by,86,34,6);ctx.stroke();
      ctx.fillStyle=col+"0.9)";ctx.font="900 15px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(["NEON","ZERO","BAR","24H","HOTEL","CLUB"][i],bx+43,by+23);
    }
  }else if(th.prop==="cave"){
    for(let i=0;i<9;i++){
      const bx=((i*310-state.cam.x*0.16)%(VW+380)+VW+380)%(VW+380)-190;
      const hgt=70+((i*47)%110);
      ctx.fillStyle="rgba(8,34,44,0.85)";
      ctx.beginPath();ctx.moveTo(bx,-4);ctx.lineTo(bx+34,-4);ctx.lineTo(bx+15,hgt);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(45,212,191,0.5)";
      ctx.beginPath();ctx.moveTo(bx+13,hgt-16);ctx.lineTo(bx+19,hgt-16);ctx.lineTo(bx+15,hgt);ctx.closePath();ctx.fill();
    }
    for(let i=0;i<7;i++){
      const bx=((i*390-state.cam.x*0.24)%(VW+420)+VW+420)%(VW+420)-210;
      const hgt=54+((i*61)%86), by=VH+4;
      const cg=ctx.createLinearGradient(bx,by-hgt,bx,by);
      cg.addColorStop(0,"rgba(167,139,250,0.75)");cg.addColorStop(1,"rgba(13,60,72,0.9)");
      ctx.fillStyle=cg;
      ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+20,by-hgt);ctx.lineTo(bx+42,by);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.35)";
      ctx.beginPath();ctx.moveTo(bx+20,by-hgt);ctx.lineTo(bx+26,by);ctx.lineTo(bx+20,by);ctx.closePath();ctx.fill();
    }
  }
  // meteoros periódicos cruzando o céu
  for(let i=0;i<2;i++){
    const phase=((state.time+i*3.7)%7)/7;
    if(phase<0.16){
      const mp=phase/0.16,mx2=VW*(0.12+mp*0.72),my2=VH*(0.08+mp*0.30)+i*54;
      const grad=ctx.createLinearGradient(mx2-92,my2-42,mx2,my2);
      grad.addColorStop(0,"rgba(125,243,255,0)");grad.addColorStop(1,"rgba(255,255,255,0.95)");
      ctx.strokeStyle=grad;ctx.lineWidth=3.4;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(mx2-92,my2-42);ctx.lineTo(mx2,my2);ctx.stroke();
      ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(mx2,my2,3.4,0,6.29);ctx.fill();
    }
  }
  // vida extra própria de cada fundo
  if(th.prop==="city"){
    for(let i=0;i<18;i++){
      const x=((i*149-state.time*(34+(i%4)*9)-state.cam.x*0.18)%(VW+80)+VW+80)%(VW+80)-40;
      const y=VH*(0.72+(i%3)*0.075)-state.cam.y*0.02;
      ctx.fillStyle=i%2?"rgba(255,110,231,0.85)":"rgba(56,200,255,0.85)";
      ctx.fillRect(x,y,15,3);
    }
  }else if(th.prop==="cave"){
    for(let i=0;i<26;i++){
      const x=((i*173+Math.sin(state.time*0.7+i)*24-state.cam.x*0.14)%(VW+60)+VW+60)%(VW+60)-30;
      const y=((i*97-state.time*(12+(i%5)*4))%(VH+50)+VH+50)%(VH+50)-25;
      ctx.globalAlpha=0.25+0.55*Math.abs(Math.sin(state.time*1.6+i));
      ctx.fillStyle=i%3?"#7df3ff":"#c4b5fd";ctx.beginPath();ctx.arc(x,y,1.8+(i%3),0,6.29);ctx.fill();
    }
    ctx.globalAlpha=1;
  }else if(th.prop==="reactor"){
    for(let i=0;i<14;i++){
      const ph=(state.time*0.22+i/14)%1;
      const x=VW*(0.18+(i%7)*0.11)-state.cam.x*0.025+Math.sin(state.time+i)*12;
      const y=VH*0.92-ph*VH*0.55;
      ctx.globalAlpha=0.22*(1-ph);ctx.fillStyle="#ffd9ae";
      ctx.beginPath();ctx.arc(x,y,7+ph*18,0,6.29);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  // naves cruzando o fundo com luzes
  for(let i=0;i<3;i++){
    const speed=26+i*13, dir=i%2?-1:1;
    const span=VW+360;
    let sx=((state.time*speed*(dir>0?1:-1)+i*470-state.cam.x*0.05)%span+span)%span-180;
    const sy=VH*(0.14+i*0.17)+Math.sin(state.time*0.7+i*2)*9-state.cam.y*0.02;
    ctx.save();ctx.translate(sx,sy);ctx.scale(dir,1);
    ctx.fillStyle="rgba(24,14,58,0.9)";
    ctx.beginPath();ctx.ellipse(0,0,34,9,0,0,6.29);ctx.fill();
    ctx.beginPath();ctx.ellipse(4,-7,15,7,0,Math.PI,0);ctx.fill();
    ctx.fillStyle="rgba(125,243,255,0.9)";
    for(let wI=-2;wI<=2;wI++){ctx.beginPath();ctx.arc(wI*11,1,2.1,0,6.29);ctx.fill();}
    const blink=0.3+0.7*Math.abs(Math.sin(state.time*3.4+i*2.2));
    ctx.fillStyle=`rgba(255,90,90,${blink})`;ctx.beginPath();ctx.arc(-30,-3,2.6,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(255,170,60,0.55)";
    ctx.beginPath();ctx.moveTo(-34,-3);ctx.lineTo(-52-Math.random()*8,0);ctx.lineTo(-34,3);ctx.closePath();ctx.fill();
    ctx.restore();
  }
}
// Estado determinístico das animações de fundo (testável sem depender de sorteio).
function backgroundAnimState(t){
  const time=t==null?state.time:t;
  return {
    planetSpin:(time*0.035)%1,
    cloudSpin:(time*0.052)%1,
    satelliteAngle:time*0.55,
    meteorPhase:(time%7)/7,
    reactorPulse:0.5+0.5*Math.sin(time*2.6),
    signPulse:0.5+0.5*Math.sin(time*3.1),
    crystalGlow:0.5+0.5*Math.sin(time*1.9),
    craneX:Math.sin(time*0.42),
  };
}
function drawStructures(){
  const th=currentMap.theme,t=state.time,anim=backgroundAnimState(t);
  const dark="rgba(13,8,34,0.88)",mid="rgba(52,42,96,0.92)",edge=th.accent;
  const line=(x1,y1,x2,y2,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
  const box=(x,y,w,h,color,r)=>{ctx.fillStyle=color;rr(ctx,x,y,w,h,r||8);ctx.fill();};
  const glowDot=(x,y,r,color,alpha)=>{ctx.globalAlpha=alpha==null?1:alpha;ctx.fillStyle=color;
    ctx.beginPath();ctx.arc(x,y,r,0,6.29);ctx.fill();ctx.globalAlpha=1;};
  for(const st of currentMap.structures||[]){
    ctx.save();ctx.translate(st.x,st.y);ctx.scale((st.flip||1)*(st.s||1),st.s||1);
    if(st.kind==="ship"){
      // Nave atracada atrás da arena: casco, cabine, asa, motores e braço de atracação.
      const flick=0.75+0.25*Math.sin(t*11+st.x);
      ctx.fillStyle="rgba(255,138,42,0.55)";
      ctx.beginPath();ctx.moveTo(-285,-18);ctx.lineTo(-365*flick,0);ctx.lineTo(-285,20);ctx.closePath();ctx.fill();
      const hull=ctx.createLinearGradient(0,-72,0,72);
      hull.addColorStop(0,"#8fa8d8");hull.addColorStop(0.45,"#465a8f");hull.addColorStop(1,"#1c2447");
      ctx.fillStyle=hull;ctx.beginPath();
      ctx.moveTo(-300,-42);ctx.quadraticCurveTo(-80,-78,190,-48);ctx.quadraticCurveTo(315,-22,338,0);
      ctx.quadraticCurveTo(300,34,160,52);ctx.quadraticCurveTo(-110,74,-300,42);
      ctx.quadraticCurveTo(-330,0,-300,-42);ctx.closePath();ctx.fill();
      ctx.strokeStyle="rgba(220,240,255,0.55)";ctx.lineWidth=3;ctx.stroke();
      ctx.fillStyle="#26345f";ctx.beginPath();
      ctx.moveTo(-95,34);ctx.lineTo(70,112);ctx.lineTo(150,104);ctx.lineTo(35,28);ctx.closePath();ctx.fill();
      ctx.fillStyle="#ff8a2a";ctx.beginPath();
      ctx.moveTo(70,112);ctx.lineTo(150,104);ctx.lineTo(128,82);ctx.lineTo(48,88);ctx.closePath();ctx.fill();
      ctx.fillStyle="#17264d";ctx.beginPath();ctx.ellipse(178,-38,92,34,-0.08,Math.PI,0);ctx.fill();
      ctx.fillStyle="rgba(160,240,255,0.92)";ctx.beginPath();ctx.ellipse(196,-48,58,20,-0.08,Math.PI,0);ctx.fill();
      for(let i=0;i<9;i++)glowDot(-225+i*52,-8+Math.sin(i)*4,5,i%3?"#bffcff":"#ffd76a",0.65+0.35*Math.sin(t*2+i));
      line(-40,58,-40,190,mid,18);line(-40,190,120,190,mid,14);
      glowDot(-40,190,8,edge,0.55+0.45*Math.sin(t*3.4));
      ctx.fillStyle="rgba(255,255,255,0.85)";ctx.font="900 25px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("AURORA-1",-20,-28);
    }else if(st.kind==="antenna"){
      line(0,0,0,-205,mid,13);line(-58,0,0,-120,mid,8);line(58,0,0,-120,mid,8);
      for(let i=0;i<4;i++)line(-34+i*4,-48-i*38,34-i*4,-48-i*38,"rgba(150,170,230,0.55)",4);
      ctx.save();ctx.translate(0,-205);ctx.rotate(Math.sin(t*0.55+st.x)*0.22-0.35);
      ctx.fillStyle="#aebfe2";ctx.beginPath();ctx.ellipse(34,0,58,24,0,Math.PI*0.5,Math.PI*1.5);ctx.fill();
      ctx.strokeStyle=edge;ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(34,0,58,24,0,Math.PI*0.5,Math.PI*1.5);ctx.stroke();
      line(0,0,58,0,mid,6);glowDot(62,0,6,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*3+st.x)));
      ctx.restore();
      box(-42,-18,84,20,dark,6);
    }else if(st.kind==="bridge"||st.kind==="dock"){
      const w=st.w||760;
      box(-w/2,-10,w,18,mid,7);
      ctx.fillStyle=edge;ctx.fillRect(-w/2,-13,w,4);
      for(let x=-w/2+34;x<w/2-20;x+=86){
        line(x,8,x+42,72,"rgba(120,105,210,0.72)",6);
        line(x+42,8,x,72,"rgba(120,105,210,0.5)",5);
        line(x,-10,x,-48,"rgba(170,190,240,0.62)",4);
        glowDot(x,-52,4.5,"#ffd76a",0.45+0.55*Math.abs(Math.sin(t*2.6+x*0.02)));
      }
      line(-w/2,-46,w/2,-46,"rgba(170,190,240,0.5)",4);
      if(st.kind==="dock"){
        for(let i=0;i<5;i++){box(-w/2+70+i*150,-48-(i%2)*24,72,38,i%2?"#6d4b8f":"#315b78",6);
          ctx.fillStyle="rgba(255,255,255,0.25)";ctx.fillRect(-w/2+78+i*150,-42-(i%2)*24,56,5);}
      }
    }else if(st.kind==="reactorMachine"){
      for(const sx of [-1,1]){
        line(sx*120,40,sx*360,120,"rgba(90,140,170,0.82)",28);
        line(sx*120,-70,sx*330,-150,"rgba(90,140,170,0.62)",20);
        box(sx*330-42,72,84,150,"#24445c",18);
      }
      const core=ctx.createRadialGradient(0,0,8,0,0,190);
      core.addColorStop(0,"rgba(255,246,210,0.98)");core.addColorStop(0.3,"rgba(255,150,50,0.9)");
      core.addColorStop(0.65,"rgba(249,115,22,0.35)");core.addColorStop(1,"rgba(0,0,0,0)");
      ctx.fillStyle=core;ctx.beginPath();ctx.arc(0,0,190,0,6.29);ctx.fill();
      ctx.strokeStyle="#5b7d99";ctx.lineWidth=34;ctx.beginPath();ctx.arc(0,0,132,0,6.29);ctx.stroke();
      ctx.strokeStyle=edge;ctx.lineWidth=7;ctx.setLineDash([34,20]);ctx.lineDashOffset=-t*55;
      ctx.beginPath();ctx.arc(0,0,151,0,6.29);ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle="rgba(45,212,191,0.85)";ctx.lineWidth=6;ctx.setLineDash([22,18]);ctx.lineDashOffset=t*42;
      ctx.beginPath();ctx.arc(0,0,104,0,6.29);ctx.stroke();ctx.setLineDash([]);
      for(let i=0;i<8;i++){const a=i/8*Math.PI*2+t*0.18;
        glowDot(Math.cos(a)*132,Math.sin(a)*132,8,"#ffd76a",0.55+0.45*Math.sin(t*4+i));}
      for(let i=0;i<5;i++){const ph=(t*0.32+i/5)%1;
        glowDot(-70+i*35,-150-ph*95,10+ph*18,"rgba(220,240,255,0.5)",0.32*(1-ph));}
    }else if(st.kind==="crane"){
      const w=st.w||1800;
      line(-w/2,150,-w/2,0,mid,22);line(w/2,150,w/2,0,mid,22);
      box(-w/2-25,-24,w+50,34,"#4b3b78",8);
      ctx.fillStyle=edge;ctx.fillRect(-w/2-25,-24,w+50,5);
      for(let x=-w/2+50;x<w/2;x+=110)line(x,8,x+55,-18,"rgba(190,180,255,0.5)",5);
      const tx=anim.craneX*w*0.34, sway=Math.sin(t*1.15)*18;
      box(tx-48,-38,96,48,"#ff8a2a",8);
      line(tx,8,tx+sway,132,"rgba(230,240,255,0.82)",5);
      box(tx+sway-62,132,124,62,"#315b78",8);
      ctx.fillStyle="rgba(255,255,255,0.28)";ctx.fillRect(tx+sway-48,146,96,7);
      glowDot(tx,-48,7,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*3.2)));
    }else if(st.kind==="tank"){
      const tg=ctx.createLinearGradient(-78,0,78,0);
      tg.addColorStop(0,"#29465e");tg.addColorStop(0.5,"#6d93ad");tg.addColorStop(1,"#1d3448");
      ctx.fillStyle=tg;rr(ctx,-78,-190,156,210,34);ctx.fill();
      ctx.strokeStyle="rgba(220,240,255,0.42)";ctx.lineWidth=4;rr(ctx,-78,-190,156,210,34);ctx.stroke();
      for(let i=0;i<4;i++){ctx.fillStyle=i%2?"rgba(255,179,92,0.8)":"rgba(20,34,52,0.55)";
        ctx.fillRect(-78,-142+i*48,156,12);}
      ctx.fillStyle="rgba(125,243,255,0.82)";rr(ctx,-48,-92,28,92,8);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.75)";ctx.fillRect(-42,-82,7,72);
      line(78,-40,150,-40,"rgba(90,140,170,0.9)",20);
      glowDot(0,-205,7,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*2.8+st.x)));
    }else if(st.kind==="pipes"||st.kind==="conveyor"){
      const w=st.w||760;
      if(st.kind==="pipes"){
        for(let i=0;i<3;i++){line(-w/2,-24+i*30,w/2,-24+i*30,i===1?"rgba(255,150,70,0.78)":"rgba(95,150,180,0.82)",17-i*2);}
        for(let x=-w/2+80;x<w/2;x+=150){
          ctx.strokeStyle=edge;ctx.lineWidth=6;ctx.beginPath();ctx.arc(x,6,24,0,6.29);ctx.stroke();
          line(x-24,6,x+24,6,edge,5);line(x,-18,x,30,edge,5);
          const ph=(t*0.45+x*0.001)%1;glowDot(x+35,-48-ph*55,7+ph*10,"rgba(220,240,255,0.55)",0.3*(1-ph));
        }
      }else{
        box(-w/2,-18,w,28,"#263d4d",10);
        ctx.fillStyle="#101c28";ctx.fillRect(-w/2+8,-12,w-16,12);
        for(let x=-w/2+34;x<w/2-20;x+=64){
          ctx.fillStyle="#7fa6b8";ctx.beginPath();ctx.arc(x,2,13,0,6.29);ctx.fill();
          line(x,2,x+Math.cos(t*3+x)*10,2+Math.sin(t*3+x)*10,dark,4);
        }
        for(let i=0;i<6;i++){const x=-w/2+((t*95+i*w/6)%w);
          ctx.fillStyle=i%2?"#a78bfa":"#2dd4bf";
          ctx.beginPath();ctx.moveTo(x,-16);ctx.lineTo(x+15,-48-(i%3)*9);ctx.lineTo(x+30,-16);ctx.closePath();ctx.fill();}
        for(let x=-w/2+60;x<w/2;x+=170)line(x,10,x-34,86,mid,10);
      }
    }else if(st.kind==="waterTower"){
      line(-62,0,-34,-150,mid,13);line(62,0,34,-150,mid,13);
      line(-52,-62,52,-62,mid,8);line(-52,-62,52,-118,"rgba(150,130,220,0.55)",6);
      line(52,-62,-52,-118,"rgba(150,130,220,0.55)",6);
      const tg=ctx.createLinearGradient(-92,0,92,0);
      tg.addColorStop(0,"#3c2a66");tg.addColorStop(0.5,"#7a5aa8");tg.addColorStop(1,"#2a1d4d");
      ctx.fillStyle=tg;rr(ctx,-92,-255,184,112,28);ctx.fill();
      ctx.fillStyle="#241743";ctx.beginPath();ctx.moveTo(-104,-248);ctx.lineTo(0,-306);ctx.lineTo(104,-248);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,110,231,0.92)";ctx.font="900 34px system-ui,sans-serif";ctx.textAlign="center";
      ctx.globalAlpha=0.65+0.35*anim.signPulse;ctx.fillText("ZERO",0,-190);ctx.globalAlpha=1;
      glowDot(0,-316,7,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*3+st.x)));
    }else if(st.kind==="billboard"){
      line(-105,150,-105,42,mid,14);line(105,150,105,42,mid,14);
      box(-190,-112,380,164,"rgba(18,8,42,0.94)",18);
      ctx.strokeStyle=edge;ctx.lineWidth=6;rr(ctx,-190,-112,380,164,18);ctx.stroke();
      const flick=Math.sin(t*17+st.x)>-0.92?1:0.35;
      ctx.globalAlpha=flick*(0.72+0.28*anim.signPulse);
      ctx.fillStyle=edge;ctx.font="900 62px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(st.x<1700?"NEON":"SALTO",0,-28);
      ctx.fillStyle="#fff";ctx.font="900 34px system-ui,sans-serif";ctx.fillText("ZERO · 24H",0,24);
      ctx.globalAlpha=1;
      const scan=-100+((t*85)%150);ctx.fillStyle="rgba(255,255,255,0.16)";ctx.fillRect(-178,scan,356,8);
    }else if(st.kind==="crystals"||st.kind==="crystalArch"){
      const cluster=(cx,base,h,col)=>{
        const cg=ctx.createLinearGradient(cx,base-h,cx,base);
        cg.addColorStop(0,"rgba(255,255,255,0.95)");cg.addColorStop(0.35,col);cg.addColorStop(1,"rgba(8,45,58,0.95)");
        ctx.fillStyle=cg;ctx.beginPath();
        ctx.moveTo(cx-34,base);ctx.lineTo(cx-8,base-h);ctx.lineTo(cx+18,base-h*0.72);ctx.lineTo(cx+38,base);
        ctx.closePath();ctx.fill();
        ctx.fillStyle="rgba(255,255,255,0.42)";
        ctx.beginPath();ctx.moveTo(cx-8,base-h);ctx.lineTo(cx+2,base);ctx.lineTo(cx-18,base);ctx.closePath();ctx.fill();
      };
      if(st.kind==="crystals"){
        cluster(-78,0,190,"rgba(45,212,191,0.9)");cluster(0,0,285,"rgba(167,139,250,0.92)");
        cluster(82,0,215,"rgba(56,200,255,0.9)");cluster(145,0,125,"rgba(255,110,231,0.82)");
        glowDot(0,-285,10,"#fff",0.35+0.55*anim.crystalGlow);
      }else{
        cluster(-210,190,330,"rgba(45,212,191,0.9)");cluster(210,190,330,"rgba(167,139,250,0.92)");
        ctx.strokeStyle=`rgba(125,243,255,${0.45+0.4*anim.crystalGlow})`;ctx.lineWidth=13;
        ctx.beginPath();ctx.arc(0,190,218,Math.PI,0);ctx.stroke();
        for(let i=0;i<7;i++){const a=Math.PI+i/6*Math.PI;
          glowDot(Math.cos(a)*218,190+Math.sin(a)*218,7,i%2?"#a78bfa":"#2dd4bf",0.5+0.5*Math.sin(t*2.4+i));}
      }
    }else if(st.kind==="miningRig"){
      line(-190,190,-55,-190,mid,22);line(190,190,55,-190,mid,22);line(-135,20,135,20,mid,14);
      box(-105,-228,210,62,"#315b66",12);
      ctx.fillStyle=edge;ctx.fillRect(-105,-228,210,7);
      const drillY=-150+Math.sin(t*2.2)*16;
      line(0,-166,0,drillY+150,"rgba(220,240,255,0.9)",15);
      ctx.fillStyle="#b9c9d8";
      for(let i=0;i<6;i++){const y=drillY+34+i*24,off=Math.sin(t*13+i)*13;
        ctx.beginPath();ctx.moveTo(-28+off,y);ctx.lineTo(28-off,y+13);ctx.lineTo(-28+off,y+26);ctx.closePath();ctx.fill();}
      ctx.beginPath();ctx.moveTo(-24,drillY+178);ctx.lineTo(24,drillY+178);ctx.lineTo(0,drillY+225);ctx.closePath();ctx.fill();
      for(let i=0;i<4;i++)glowDot(-72+i*48,-196,6,"#ffd76a",0.45+0.55*Math.abs(Math.sin(t*3+i)));
      box(-250,128,110,62,"#24445c",9);box(145,128,110,62,"#3c2a66",9);
    }
    ctx.restore();
  }
}
function drawPlatforms(){
  for(const p of PLATFORMS){
    ctx.fillStyle="rgba(4,2,14,0.45)";
    rr(ctx,p.x+6,p.y+p.h,p.w-12,15,8);ctx.fill();
    if(!p.ground){
      // treliça/suportes e tubulação sob a plataforma
      ctx.strokeStyle="rgba(96,76,180,0.62)";ctx.lineWidth=5;ctx.lineCap="round";
      ctx.beginPath();
      ctx.moveTo(p.x+36,p.y+p.h);ctx.lineTo(p.x+14,p.y+p.h+58);
      ctx.moveTo(p.x+p.w-36,p.y+p.h);ctx.lineTo(p.x+p.w-14,p.y+p.h+58);
      ctx.moveTo(p.x+14,p.y+p.h+58);ctx.lineTo(p.x+p.w-14,p.y+p.h+58);
      ctx.stroke();
      ctx.strokeStyle="rgba(70,54,140,0.5)";ctx.lineWidth=3;
      ctx.beginPath();
      for(let x=p.x+60;x<p.x+p.w-50;x+=86){
        ctx.moveTo(x,p.y+p.h+4);ctx.lineTo(x+34,p.y+p.h+52);
        ctx.moveTo(x+34,p.y+p.h+4);ctx.lineTo(x,p.y+p.h+52);
      }
      ctx.stroke();
      ctx.strokeStyle="rgba(125,243,255,0.34)";ctx.lineWidth=3.4;
      ctx.beginPath();ctx.moveTo(p.x+22,p.y+p.h+9);ctx.lineTo(p.x+p.w-22,p.y+p.h+9);ctx.stroke();
    }
    const th=currentMap.theme;
    const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
    g.addColorStop(0,th.plat[0]);g.addColorStop(0.3,th.plat[1]);g.addColorStop(1,th.plat[2]);
    ctx.fillStyle=g;rr(ctx,p.x,p.y,p.w,p.h,7);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,0.16)";ctx.fillRect(p.x+5,p.y+4,p.w-10,3);
    ctx.fillStyle=th.accent;ctx.fillRect(p.x+4,p.y,p.w-8,3.5);
    // costuras de painel + rebites
    ctx.fillStyle="rgba(8,4,28,0.42)";
    for(let x=p.x+64;x<p.x+p.w-30;x+=86)ctx.fillRect(x,p.y+6,2.4,p.h-11);
    ctx.fillStyle="rgba(220,235,255,0.6)";
    for(let x=p.x+14;x<p.x+p.w-8;x+=43){ctx.beginPath();ctx.arc(x,p.y+p.h/2+2,2.2,0,6.29);ctx.fill();}
    // luzes de borda piscando em sequência
    for(let x=p.x+30,i=0;x<p.x+p.w-20;x+=92,i++){
      const on=0.35+0.65*Math.abs(Math.sin(state.time*2.4+i*0.9+p.x*0.01));
      ctx.fillStyle=`rgba(255,138,42,${on})`;
      rr(ctx,x,p.y+p.h-8,34,4,2);ctx.fill();
    }
    if(p.ground){
      ctx.fillStyle="rgba(125,243,255,0.16)";ctx.fillRect(p.x,p.y+10,p.w,2);
      ctx.fillStyle="rgba(255,255,255,0.07)";
      for(let x=p.x+90;x<p.x+p.w-90;x+=210)ctx.fillRect(x,p.y+16,120,3);
      [p.x+24,p.x+p.w-24].forEach(x=>{
        const lg=ctx.createLinearGradient(0,p.y-210,0,p.y);
        lg.addColorStop(0,"rgba(125,243,255,0)");lg.addColorStop(1,"rgba(125,243,255,0.5)");
        ctx.fillStyle=lg;ctx.fillRect(x-3,p.y-210,6,210);
      });
    }
  }
}
function drawForeground(){
  // silhuetas translúcidas nos cantos (parallax de primeiro plano, sem esconder o jogo)
  ctx.save();
  ctx.fillStyle="rgba(8,4,24,0.30)";
  const off=(state.cam.x*0.22)%180;
  for(let i=-1;i<3;i++){
    const x=i*520-off;
    ctx.fillRect(x,VH-54,150,54);
    ctx.fillRect(x+118,VH-92,16,92);
    ctx.beginPath();ctx.arc(x+126,VH-96,5,0,6.29);ctx.fill();
  }
  ctx.fillStyle="rgba(125,243,255,0.20)";
  for(let i=0;i<14;i++){
    const x=(i*173-state.cam.x*0.3%(VW+60)+VW+60)%(VW+60)-30;
    const y=VH-18-((i*37)%44)+Math.sin(state.time*1.8+i)*3;
    ctx.beginPath();ctx.arc(x,y,1.7,0,6.29);ctx.fill();
  }
  ctx.restore();
}
function drawPortals(){
  // Portal 2D no chão: base luminosa sobre a plataforma, anéis achatados,
  // energia subindo e setas indicando teletransporte. Sem volume 3D.
  for(const p of PORTALS){
    const t=state.time, gy=p.y+32; // superfície da plataforma
    ctx.save();ctx.translate(p.x,gy);
    const pulse=0.5+0.5*Math.sin(t*3.2+p.x*0.01);
    // brilho no chão
    const glow=ctx.createRadialGradient(0,0,2,0,0,86);
    glow.addColorStop(0,`rgba(125,243,255,${0.34+0.14*pulse})`);
    glow.addColorStop(0.6,"rgba(150,90,255,0.16)");glow.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=glow;
    ctx.beginPath();ctx.ellipse(0,0,86,26,0,0,6.29);ctx.fill();
    // base metálica 2D
    ctx.fillStyle="#1c2440";
    ctx.beginPath();ctx.ellipse(0,2,54,15,0,0,6.29);ctx.fill();
    ctx.fillStyle="#2c3a63";
    ctx.beginPath();ctx.ellipse(0,-1,54,15,0,0,6.29);ctx.fill();
    ctx.fillStyle="#141b31";
    ctx.beginPath();ctx.ellipse(0,-1,42,11,0,0,6.29);ctx.fill();
    // anéis de energia girando (achatados, no plano do chão)
    for(let i=0;i<3;i++){
      ctx.strokeStyle=i%2?"rgba(199,146,255,0.95)":"rgba(125,243,255,0.95)";
      ctx.lineWidth=3.2-i*0.7;ctx.lineCap="round";
      const rx=46-i*10, ry=12.5-i*2.8, off=t*(2.1+i*0.7)*(i%2?-1:1)+i*2.1;
      ctx.beginPath();ctx.ellipse(0,-1,rx,ry,0,off,off+4.3);ctx.stroke();
    }
    // núcleo luminoso
    const core=ctx.createRadialGradient(0,-1,1,0,-1,30);
    core.addColorStop(0,"rgba(255,255,255,0.95)");
    core.addColorStop(0.45,`rgba(125,243,255,${0.55+0.25*pulse})`);
    core.addColorStop(1,"rgba(125,243,255,0)");
    ctx.fillStyle=core;
    ctx.beginPath();ctx.ellipse(0,-1,32,9.5,0,0,6.29);ctx.fill();
    // partículas subindo + setas de teletransporte
    ctx.fillStyle="rgba(200,250,255,0.9)";
    for(let i=0;i<6;i++){
      const ph=(t*0.55+i/6)%1;
      const px=Math.sin(i*2.4+t*1.7)*30*(1-ph*0.5);
      ctx.globalAlpha=1-ph;
      ctx.beginPath();ctx.arc(px,-4-ph*54,2.3-ph*1.1,0,6.29);ctx.fill();
    }
    ctx.globalAlpha=0.55+0.45*pulse;
    ctx.fillStyle="#bffcff";
    for(const sx of [-24,0,24]){
      const ay=-34-((t*26+sx*3)%14);
      ctx.beginPath();ctx.moveTo(sx-6,ay);ctx.lineTo(sx+6,ay);ctx.lineTo(sx,ay-8);ctx.closePath();ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.restore();
  }
}
function drawPickup(p){
  if(!p.active)return;
  const bobY=Math.sin(state.time*2.6+p.bob)*6;
  const y=p.y+bobY;
  const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a";
  const sway=Math.sin(state.time*1.9+p.bob)*0.07;
  // sombra no chão + pedestal/anel luminoso
  ctx.fillStyle="rgba(0,0,0,0.42)";
  ctx.beginPath();ctx.ellipse(p.x,p.y+46,42,9,0,0,6.29);ctx.fill();
  ctx.save();ctx.translate(p.x,p.y+42);
  for(let i=0;i<2;i++){
    ctx.strokeStyle=color;ctx.globalAlpha=i?0.85:0.35;ctx.lineWidth=i?2.6:5;
    ctx.beginPath();ctx.ellipse(0,0,40-i*8+Math.sin(state.time*3.4+p.bob)*2.4,10-i*2,0,0,6.29);ctx.stroke();
  }
  ctx.restore();ctx.globalAlpha=1;
  ctx.save();ctx.translate(p.x,y);ctx.rotate(sway);
  ctx.shadowColor=color;ctx.shadowBlur=20;
  if(p.kind==="health"){
    // caixa médica com volume (frente + topo + lateral)
    ctx.fillStyle="#c9d4e8";ctx.beginPath();
    ctx.moveTo(-30,-22);ctx.lineTo(-18,-34);ctx.lineTo(30,-34);ctx.lineTo(18,-22);ctx.closePath();ctx.fill();
    ctx.fillStyle="#8fa0bd";ctx.beginPath();
    ctx.moveTo(18,-22);ctx.lineTo(30,-34);ctx.lineTo(30,14);ctx.lineTo(18,26);ctx.closePath();ctx.fill();
    const bg=ctx.createLinearGradient(-30,-22,18,26);
    bg.addColorStop(0,"#ffffff");bg.addColorStop(1,"#c7d2e6");
    ctx.fillStyle=bg;rr(ctx,-30,-22,48,48,7);ctx.fill();
    ctx.shadowBlur=0;
    ctx.strokeStyle="rgba(40,60,90,0.45)";ctx.lineWidth=2;rr(ctx,-30,-22,48,48,7);ctx.stroke();
    ctx.fillStyle="#e8323e";ctx.fillRect(-11,-15,10,34);ctx.fillRect(-23,-3,34,10);
    ctx.fillStyle="rgba(255,255,255,0.55)";ctx.fillRect(-27,-19,9,42);
  }else if(p.kind==="shield"){
    // emblema de escudo extrudado (camadas deslocadas = volume)
    const shieldPath=(ox,oy)=>{
      ctx.beginPath();
      ctx.moveTo(ox,oy-30);ctx.lineTo(ox+23,oy-19);ctx.lineTo(ox+23,oy+5);
      ctx.quadraticCurveTo(ox+23,oy+24,ox,oy+32);
      ctx.quadraticCurveTo(ox-23,oy+24,ox-23,oy+5);
      ctx.lineTo(ox-23,oy-19);ctx.closePath();
    };
    ctx.fillStyle="#0d5d78";shieldPath(7,5);ctx.fill();
    ctx.fillStyle="#1288ad";shieldPath(3.5,2.5);ctx.fill();
    const sg=ctx.createLinearGradient(-23,-30,23,32);
    sg.addColorStop(0,"#c9f7ff");sg.addColorStop(0.5,"#38c8ff");sg.addColorStop(1,"#0d6f96");
    ctx.fillStyle=sg;shieldPath(0,0);ctx.fill();
    ctx.shadowBlur=0;
    ctx.fillStyle="rgba(6,40,60,0.82)";shieldPath(0,1);ctx.save();ctx.clip();
    ctx.fillRect(-23,-30,46,62);ctx.restore();
    ctx.fillStyle="#bffcff";
    ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(12,-11);ctx.lineTo(12,3);
    ctx.quadraticCurveTo(12,14,0,19);ctx.quadraticCurveTo(-12,14,-12,3);
    ctx.lineTo(-12,-11);ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,255,255,0.75)";
    ctx.beginPath();ctx.ellipse(-10,-14,5,11,-0.4,0,6.29);ctx.fill();
  }else{
    // arma grande flutuando, com extrusão escura atrás (volume 3D)
    const sc=Math.min(1.5,92/(WEAPONS[p.weapon].len+34));
    ctx.translate(-WEAPONS[p.weapon].len*sc/2+8,0);ctx.scale(sc,sc);
    ctx.globalAlpha=0.55;ctx.translate(3.2,3.6);
    drawGunShape(ctx,p.weapon,1);
    ctx.translate(-3.2,-3.6);ctx.globalAlpha=1;ctx.shadowBlur=14;
    drawGunShape(ctx,p.weapon,1);
    ctx.shadowBlur=0;
  }
  ctx.restore();
  ctx.font="800 12.5px system-ui,sans-serif";ctx.textAlign="center";
  const label=p.kind==="health"?"CURA +45":p.kind==="shield"?"ESCUDO +75":WEAPONS[p.weapon].name.toUpperCase();
  const tw=ctx.measureText(label).width+16;
  ctx.fillStyle="rgba(6,3,18,0.72)";rr(ctx,p.x-tw/2,y+36,tw,19,9);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=1.2;rr(ctx,p.x-tw/2,y+36,tw,19,9);ctx.stroke();
  ctx.fillStyle="#fff";ctx.fillText(label,p.x,y+50);
}
// Desenho detalhado de cada arma (mão, chão e card). Origem = empunhadura, cano para +x.
function drawGunShape(c,id,scale){
  const w=WEAPONS[id];
  c.save();c.scale(scale||1,scale||1);
  const dark="#34345a",mid="#5c5c84",light="#d5ddf7",acc=w.color;
  c.lineCap="round";
  const rect=(x,y,ww,hh,col,r)=>{c.fillStyle=col;rr(c,x,y,ww,hh,r||2.5);c.fill();};
  if(id==="pistol"){
    rect(-9,-5,26,9,dark,3);rect(13,-4,8,6,mid,2);rect(-9,3,8,13,dark,3);
    rect(-2,-8,9,4,mid,2);c.fillStyle=acc;c.fillRect(15,-2.5,5,2.4);
    c.strokeStyle=light;c.lineWidth=1.6;c.beginPath();c.moveTo(-4,4);c.quadraticCurveTo(3,9,-2,11);c.stroke();
  }else if(id==="smg"){
    rect(-14,-5,38,10,dark,3);rect(22,-3.5,10,6,mid,2);rect(-20,-3,8,7,mid,2);
    rect(-2,4,8,15,dark,2);rect(12,4,6,10,mid,2);rect(-6,-10,14,5,mid,2);
    c.fillStyle=acc;c.fillRect(24,-2,7,2.2);c.fillRect(-12,-2.5,18,2);
  }else if(id==="rifle"){
    rect(-16,-5,46,10,dark,3);rect(28,-3,12,5,mid,2);rect(-24,-4,10,9,mid,3);
    rect(0,4,8,15,dark,2);rect(-10,4,7,11,mid,2);rect(4,-12,16,6,dark,3);
    c.fillStyle=acc;c.beginPath();c.arc(12,-9,2.6,0,6.29);c.fill();c.fillRect(30,-2,9,2.2);
  }else if(id==="shotgun"){
    rect(-15,-6,44,12,dark,4);rect(24,-4.5,12,8,mid,3);rect(-22,-3,9,12,"#8a5a2b",3);
    rect(4,5,18,8,"#a06a33",3);rect(-8,5,8,11,dark,2);
    c.fillStyle=acc;c.fillRect(27,-2.5,8,2.6);c.fillRect(-13,-3,20,2.4);
  }else if(id==="sniper"){
    rect(-18,-4.5,58,9,dark,3);rect(36,-2.5,14,4.5,mid,2);rect(-27,-5,11,12,mid,3);
    rect(-2,4,7,13,dark,2);rect(10,4,6,9,mid,2);
    rect(-4,-13,22,7,dark,3.5);c.fillStyle=acc;
    c.beginPath();c.arc(17,-9.5,3.2,0,6.29);c.fill();c.fillRect(40,-1.6,9,2);
    c.strokeStyle=light;c.lineWidth=2;c.beginPath();c.moveTo(22,5);c.lineTo(27,14);c.moveTo(30,5);c.lineTo(33,14);c.stroke();
  }else if(id==="heavy"){
    rect(-18,-8,50,16,dark,4);rect(30,-5,14,9,mid,3);rect(-26,-6,10,13,mid,3);
    rect(-4,7,10,14,dark,2);rect(14,7,7,10,mid,2);
    c.fillStyle=acc;for(let i=0;i<4;i++)c.fillRect(-12+i*11,-5.5,5,11);
    c.strokeStyle=light;c.lineWidth=2.4;c.beginPath();c.moveTo(2,-8);c.quadraticCurveTo(12,-17,24,-8);c.stroke();
  }else if(id==="grenade"){
    rect(-16,-8,42,16,dark,6);rect(22,-10,14,20,mid,5);rect(-24,-5,10,12,mid,3);
    rect(-6,7,8,12,dark,2);
    c.fillStyle=acc;c.beginPath();c.arc(2,0,6.5,0,6.29);c.fill();
    c.fillStyle="#173d08";c.beginPath();c.arc(2,0,3.4,0,6.29);c.fill();
    c.strokeStyle=acc;c.lineWidth=2.4;c.beginPath();c.moveTo(-12,-8);c.lineTo(18,-8);c.stroke();
  }else if(id==="rocket"){
    rect(-20,-10,56,20,dark,8);rect(30,-10,9,20,acc,4);rect(-27,-7,9,14,mid,3);
    rect(-6,9,9,12,dark,2);rect(12,-17,14,7,dark,3);
    c.fillStyle=acc;c.beginPath();c.arc(19,-13.5,2.8,0,6.29);c.fill();
    c.fillStyle="#fff";c.beginPath();c.moveTo(14,-4);c.lineTo(24,0);c.lineTo(14,4);c.closePath();c.fill();
  }else if(id==="energy"){
    rect(-15,-6,44,12,dark,6);rect(25,-4,10,7,mid,3);rect(-8,5,8,12,dark,2);
    c.fillStyle=acc;
    c.beginPath();c.arc(-4,0,5.4,0,6.29);c.arc(9,0,4.6,0,6.29);c.arc(20,0,3.6,0,6.29);c.fill();
    c.fillStyle="#fff";c.beginPath();c.arc(-4,0,2,0,6.29);c.arc(9,0,1.7,0,6.29);c.fill();
  }else if(id==="rail"){
    rect(-17,-5,54,10,dark,5);rect(-24,-4,9,10,mid,3);rect(-4,4,8,12,dark,2);
    c.strokeStyle=acc;c.lineWidth=3;
    for(let i=0;i<4;i++){c.beginPath();c.moveTo(-8+i*13,-8);c.lineTo(-8+i*13,8);c.stroke();}
    c.fillStyle=acc;c.beginPath();c.arc(34,0,5,0,6.29);c.fill();
    c.fillStyle="#fff";c.beginPath();c.arc(34,0,2.2,0,6.29);c.fill();
  }else if(id==="plasma"){
    rect(-15,-7,42,14,dark,7);rect(23,-5,11,9,mid,4);rect(-7,6,8,12,dark,2);
    c.fillStyle=acc;c.beginPath();c.ellipse(4,0,13,6.4,0,0,6.29);c.fill();
    c.fillStyle="#f3e8ff";c.beginPath();c.ellipse(4,0,7,3.4,0,0,6.29);c.fill();
    c.strokeStyle=acc;c.lineWidth=2.2;c.beginPath();c.moveTo(-13,-9);c.quadraticCurveTo(6,-15,24,-7);c.stroke();
  }else{ // cryo
    rect(-15,-6,44,12,dark,5);rect(25,-7,11,13,mid,4);rect(-7,5,8,12,dark,2);
    c.fillStyle=acc;rect(-10,7,12,10,"#bffcff",3);
    c.strokeStyle=acc;c.lineWidth=2.4;
    c.beginPath();c.moveTo(-12,-9);c.lineTo(22,-9);c.stroke();
    c.fillStyle="#fff";
    for(let i=0;i<3;i++){c.beginPath();c.arc(-6+i*12,-1,2.6,0,6.29);c.fill();}
    c.beginPath();c.moveTo(36,-9);c.lineTo(43,0);c.lineTo(36,9);c.lineTo(39,0);c.closePath();c.fillStyle=acc;c.fill();
  }
  // brilho metálico + parafusos (acabamento)
  c.fillStyle="rgba(255,255,255,0.20)";rr(c,-14,-7.5,44,2.6,1.3);c.fill();
  c.fillStyle="rgba(10,10,26,0.55)";
  c.beginPath();c.arc(-8,2.5,1.7,0,6.29);c.arc(8,2.5,1.7,0,6.29);c.fill();
  c.restore();
}

function reloadBarRect(f){
  const zoom=cameraZoom(),w=48,h=8;
  const viewL=state.cam.x-VW/(2*zoom),viewR=state.cam.x+VW/(2*zoom);
  const viewT=state.cam.y-VH/(2*zoom),viewB=state.cam.y+VH/(2*zoom);
  // Acima da cabeça (e do nome dos bots), mas sempre inteira na tela:
  // presa às bordas visíveis e abaixo do HUD superior.
  const cx=clamp(f.x,viewL+(w/2+8)/zoom,viewR-(w/2+8)/zoom);
  const y=clamp(f.y-(f.isPlayer?86:94),viewT+68/zoom,viewB-(h+10)/zoom);
  return {x:cx-w/2,y,w,h,progress:reloadProgress(f)};
}
function drawReloadBar(f){
  const r=reloadBarRect(f);
  ctx.save();
  ctx.fillStyle="rgba(6,3,18,0.78)";rr(ctx,r.x-2,r.y-2,r.w+4,r.h+4,6);ctx.fill();
  ctx.strokeStyle="rgba(255,215,106,0.9)";ctx.lineWidth=1.4;rr(ctx,r.x-2,r.y-2,r.w+4,r.h+4,6);ctx.stroke();
  ctx.fillStyle="rgba(255,255,255,0.18)";rr(ctx,r.x,r.y,r.w,r.h,4);ctx.fill();
  const fill=Math.max(0,(r.w-2)*r.progress);
  if(fill>1){
    const g=ctx.createLinearGradient(r.x,0,r.x+r.w,0);
    g.addColorStop(0,"#ffb35c");g.addColorStop(1,"#ffe9a3");
    ctx.fillStyle=g;rr(ctx,r.x+1,r.y+1,fill,r.h-2,3);ctx.fill();
  }
  ctx.restore();
  return r;
}
function drawFighter(f){
  if(!f.alive){
    if(f.deadT<0.85){
      ctx.save();ctx.globalAlpha=1-f.deadT/0.85;
      ctx.translate(f.x,f.y+f.deadT*60);ctx.rotate(f.deadT*2.4*f.facing);
      ctx.translate(-f.x,-f.y);drawFighterBody(f);ctx.restore();
    }
    return;
  }
  ctx.fillStyle="rgba(0,0,0,0.35)";
  ctx.beginPath();ctx.ellipse(f.x,f.y+f.h/2+7,21,5.5,0,0,6.29);ctx.fill();
  drawFighterBody(f);
  if(!f.isPlayer){
    ctx.font="700 12px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="rgba(6,3,18,0.55)";rr(ctx,f.x-30,f.y-74,60,16,8);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillText(f.name,f.x,f.y-62);
    ctx.fillStyle="rgba(0,0,0,0.55)";rr(ctx,f.x-26,f.y-56,52,6.5,3);ctx.fill();
    ctx.fillStyle=f.hp>35?"#51ff8a":"#ff5c5c";rr(ctx,f.x-25,f.y-55,50*clamp(f.hp/100,0,1),4.5,2);ctx.fill();
    if(f.shield>0){ctx.fillStyle="#7df3ff";rr(ctx,f.x-25,f.y-61,50*clamp(f.shield/100,0,1),3.4,2);ctx.fill();}
  }
  // anéis de escudo/cura/coleta e progresso de recarga sobre o lutador
  if(f.shieldAnimT>0||f.shieldHitT>0){
    const t=f.shieldAnimT>0?1-f.shieldAnimT/0.9:1-f.shieldHitT/0.32;
    ctx.strokeStyle=`rgba(125,243,255,${0.85*(1-t*0.55)})`;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(f.x,f.y-8,30+t*17,44+t*15,0,0,6.29);ctx.stroke();
    ctx.fillStyle=`rgba(125,243,255,${0.10*(1-t)})`;
    ctx.beginPath();ctx.ellipse(f.x,f.y-8,30+t*17,44+t*15,0,0,6.29);ctx.fill();
  }
  if(f.spawnProtectT>0){
    ctx.strokeStyle=`rgba(255,255,255,${0.35+0.3*Math.abs(Math.sin(state.time*9))})`;ctx.lineWidth=2.4;
    ctx.beginPath();ctx.ellipse(f.x,f.y-8,30,46,0,0,6.29);ctx.stroke();
  }
  if(f.healAnimT>0){
    ctx.strokeStyle=`rgba(81,255,138,${clamp(f.healAnimT,0,1)*0.8})`;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(f.x,f.y+30,26+(0.85-f.healAnimT)*22,8,0,0,6.29);ctx.stroke();
  }
  if(f.pickupAnimT>0){
    const t=1-f.pickupAnimT/0.55;
    ctx.strokeStyle=`rgba(255,215,106,${0.9*(1-t)})`;ctx.lineWidth=3.4;
    ctx.beginPath();ctx.arc(f.x,f.y-10,24+t*34,0,6.29);ctx.stroke();
  }
  if(f.reloadT>0)drawReloadBar(f);
}
function limb(x1,y1,x2,y2,x3,y3,width,color){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.stroke();
}
function drawFighterBody(f){
  const pose=fighterGunPose(f),runPose=pose.runPose;
  const run=runPose.run,bob=runPose.bob,dir=f.facing;
  ctx.save();ctx.translate(f.x,f.y-bob);ctx.translate(0,31);
  ctx.scale(FIGHTER_BODY_SCALE,FIGHTER_BODY_SCALE);ctx.translate(0,-31);
  if(f.landT>0){ctx.translate(0,31*(1-pose.bodyScaleY));ctx.scale(pose.bodyScaleX,pose.bodyScaleY);}
  // mochila propulsora atrás
  ctx.fillStyle="#2b2b44";rr(ctx,-dir*17-6,-26,12,28,5);ctx.fill();
  ctx.fillStyle=f.accent;ctx.fillRect(-dir*17-6,-26,12,6);
  ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(-dir*17,-13,2.6,0,6.29);ctx.fill();
  if(!f.onGround&&f.jumps===2&&f.vy<170){
    const fl=17+Math.random()*15;
    const fg=ctx.createLinearGradient(0,2,0,2+fl+15);
    fg.addColorStop(0,"rgba(190,250,255,0.95)");fg.addColorStop(0.4,"rgba(255,170,60,0.9)");fg.addColorStop(1,"rgba(255,90,20,0)");
    ctx.fillStyle=fg;ctx.beginPath();
    ctx.moveTo(-dir*17-5,2);ctx.lineTo(-dir*17+5,2);ctx.lineTo(-dir*17,2+fl+15);ctx.closePath();ctx.fill();
  }
  // pernas humanoides (coxa + canela + bota), animadas na direção do movimento
  const {hipY,feet,knees,bootDir}=runPose;
  const legColor=f.type==="robot"?"#5d7186":"#262640";
  limb(-4,hipY,knees[0][0],knees[0][1],feet[0][0],feet[0][1],8.5,legColor);
  limb(5,hipY,knees[1][0],knees[1][1],feet[1][0],feet[1][1],8.5,legColor);
  ctx.fillStyle="#39415e";
  ctx.beginPath();ctx.arc(knees[0][0],knees[0][1],5.6,0,6.29);ctx.arc(knees[1][0],knees[1][1],5.6,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,0.35)";
  ctx.beginPath();ctx.arc(knees[0][0]-1.5,knees[0][1]-1.8,2,0,6.29);ctx.arc(knees[1][0]-1.5,knees[1][1]-1.8,2,0,6.29);ctx.fill();
  ctx.fillStyle=f.accent;
  const bootX=foot=>foot[0]-(bootDir>0?4:10); // ponta da bota para onde ele anda
  rr(ctx,bootX(feet[0]),feet[0][1]-3.5,14,6.5,3);ctx.fill();
  rr(ctx,bootX(feet[1]),feet[1][1]-3.5,14,6.5,3);ctx.fill();
  ctx.fillStyle="#14142a";
  ctx.fillRect(bootX(feet[0]),feet[0][1]+1.8,14,2.2);
  ctx.fillRect(bootX(feet[1]),feet[1][1]+1.8,14,2.2);
  // quadril + tronco proporcional (tronco/cabeça inclinam conforme a mira)
  ctx.fillStyle="#1c1c30";rr(ctx,-11,3,22,10,4);ctx.fill();
  const {leanRot,shoulderBack,shoulderFront}=pose;
  ctx.save();ctx.translate(0,4);ctx.rotate(leanRot);ctx.translate(0,-4);
  const tg=ctx.createLinearGradient(-14,-28,14,10);
  tg.addColorStop(0,f.body);tg.addColorStop(1,f.accent);
  ctx.fillStyle=tg;
  if(f.type==="robot"){rr(ctx,-15,-29,30,36,6);ctx.fill();}
  else if(f.type==="alien"){
    ctx.beginPath();ctx.moveTo(-10,-28);ctx.lineTo(10,-28);ctx.lineTo(13,7);ctx.lineTo(-13,7);ctx.closePath();ctx.fill();
  }else{rr(ctx,-14,-29,28,37,10);ctx.fill();}
  ctx.fillStyle="rgba(255,255,255,0.26)";rr(ctx,-13,-29,26,10,8);ctx.fill();
  // placas segmentadas da armadura
  ctx.strokeStyle="rgba(8,5,26,0.4)";ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(-13,-18);ctx.lineTo(13,-18);ctx.moveTo(-13,-7);ctx.lineTo(13,-7);ctx.stroke();
  ctx.fillStyle="rgba(255,255,255,0.20)";rr(ctx,-11,-27,9,15,4);ctx.fill();
  ctx.fillStyle="#1c1c30";ctx.fillRect(-13,1,26,6);
  ctx.fillStyle="#39415e";
  rr(ctx,-12,2,7,8,2);ctx.fill();rr(ctx,5,2,7,8,2);ctx.fill();
  ctx.fillStyle="#ffd76a";ctx.fillRect(-2.5,2.5,5,4);
  ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(0,-15,4.4,0,6.29);ctx.fill();
  ctx.globalAlpha=0.35+0.3*Math.abs(Math.sin(state.time*3+f.idx));
  ctx.beginPath();ctx.arc(0,-15,7.5,0,6.29);ctx.fill();ctx.globalAlpha=1;
  ctx.fillStyle="rgba(255,255,255,0.30)";rr(ctx,-9,-24,7,17,3.5);ctx.fill();
  ctx.fillStyle="rgba(8,5,26,0.35)";rr(ctx,4,-24,7,17,3.5);ctx.fill();
  ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;rr(ctx,-14,-29,28,37,10);ctx.stroke();
  // ombreiras
  ctx.fillStyle=f.accent;
  ctx.beginPath();ctx.arc(-13,-24,7,0,6.29);ctx.arc(13,-24,7,0,6.29);ctx.fill();
  // cabeça por tipo
  if(f.type==="robot"){
    ctx.fillStyle=f.body;rr(ctx,-13,-52,26,24,6);ctx.fill();
    ctx.strokeStyle="rgba(10,6,30,0.4)";ctx.lineWidth=2;rr(ctx,-13,-52,26,24,6);ctx.stroke();
    ctx.strokeStyle="#8a97a8";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,-52);ctx.lineTo(0,-62);ctx.stroke();
    ctx.fillStyle="#ffcf3f";ctx.beginPath();ctx.arc(0,-65,4,0,6.29);ctx.fill();
    ctx.fillStyle="#14142a";rr(ctx,-10,-45,20,10,5);ctx.fill();
    ctx.fillStyle="#ffcf3f";
    ctx.beginPath();ctx.arc(-5+dir*2,-40,2.8,0,6.29);ctx.arc(5+dir*2,-40,2.8,0,6.29);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-13,-33,26,4);
    ctx.fillStyle="#5d7186";ctx.fillRect(-16,-44,3.5,11);ctx.fillRect(12.5,-44,3.5,11);
  }else if(f.type==="alien"){
    ctx.fillStyle=f.body;ctx.beginPath();ctx.ellipse(0,-41,14.5,17,0,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(30,6,61,0.45)";ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle="#160a30";
    ctx.beginPath();ctx.ellipse(-6+dir*2,-43,4.6,7.2,-0.35,0,6.29);ctx.fill();
    ctx.beginPath();ctx.ellipse(6+dir*2,-43,4.6,7.2,0.35,0,6.29);ctx.fill();
    ctx.fillStyle="#bffcff";
    ctx.beginPath();ctx.arc(-6+dir*3.4,-46,1.5,0,6.29);ctx.arc(6+dir*3.4,-46,1.5,0,6.29);ctx.fill();
    ctx.strokeStyle="#5b21b6";ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(-7,-55);ctx.quadraticCurveTo(-13,-66,-18,-64);ctx.stroke();
    ctx.beginPath();ctx.moveTo(7,-55);ctx.quadraticCurveTo(13,-66,18,-64);ctx.stroke();
    ctx.fillStyle="#7df3ff";
    ctx.beginPath();ctx.arc(-18,-64,3,0,6.29);ctx.arc(18,-64,3,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(30,6,61,0.6)";ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(dir*2,-31,4,0.15*Math.PI,0.85*Math.PI);ctx.stroke();
  }else{
    ctx.fillStyle=f.body;ctx.beginPath();ctx.arc(0,-41,14.5,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=f.accent;ctx.beginPath();ctx.arc(0,-41,14.5,Math.PI*1.08,Math.PI*1.92);ctx.lineTo(0,-41);ctx.fill();
    ctx.fillStyle=f.visor;rr(ctx,-11+dir*2,-47,22,11,5.5);ctx.fill();
    ctx.fillStyle="rgba(160,240,255,0.9)";rr(ctx,-8+dir*3,-45.4,13,3.4,1.7);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-3,-29,6,4);
    ctx.strokeStyle="rgba(255,255,255,0.5)";ctx.lineWidth=2.4;
    ctx.beginPath();ctx.arc(-3,-46,10,Math.PI*1.15,Math.PI*1.62);ctx.stroke();
    ctx.fillStyle="#39415e";
    rr(ctx,-16,-45,5,11,2.5);ctx.fill();rr(ctx,11,-45,5,11,2.5);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-1.6,-57,3.2,9);
  }
  ctx.restore();
  // braços (2) segurando a arma na direção da mira + arma detalhada
  const [gunX,gunY]=pose.gunLocal,{handBack,handFront}=pose;
  const armColor=f.type==="alien"?f.body:f.accent;
  // braço de trás (ombro oposto) até a empunhadura
  limb(shoulderBack[0],shoulderBack[1],(shoulderBack[0]+handBack[0])/2,(shoulderBack[1]+handBack[1])/2+10,handBack[0],handBack[1],7.5,armColor);
  ctx.fillStyle=f.accent;
  ctx.beginPath();ctx.arc((shoulderBack[0]+handBack[0])/2,(shoulderBack[1]+handBack[1])/2+10,4.6,0,6.29);ctx.fill();
  // arma (vira sem ficar de cabeça para baixo)
  const reloadTilt=f.reloadT>0?Math.sin(reloadProgress(f)*Math.PI)*0.55:0;
  ctx.save();ctx.translate(gunX,gunY);ctx.rotate(f.aim+reloadTilt*(Math.cos(f.aim)>=0?1:-1));
  if(Math.cos(f.aim)<0)ctx.scale(1,-1);
  drawGunShape(ctx,f.weapon,FIGHTER_GUN_SCALE);
  if(f.reloadT>0){
    const rp=reloadProgress(f),drop=Math.sin(clamp(rp*1.15,0,1)*Math.PI)*13;
    ctx.fillStyle="#22223e";rr(ctx,-1,7+drop,8,13,2);ctx.fill();
    ctx.fillStyle="#ffd76a";ctx.fillRect(1,9+drop,4,3);
  }
  if(f.muzzle>0){
    const mx=WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE+1;
    ctx.fillStyle="rgba(255,220,130,0.95)";
    ctx.beginPath();
    ctx.moveTo(mx,-7);ctx.lineTo(mx+23+Math.random()*13,0);ctx.lineTo(mx,7);ctx.lineTo(mx+6,0);
    ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,150,50,0.8)";
    ctx.beginPath();ctx.arc(mx+4,0,7,0,6.29);ctx.fill();
  }
  ctx.restore();
  // braço da frente até o apoio da arma + mãos
  limb(shoulderFront[0],shoulderFront[1],(shoulderFront[0]+handFront[0])/2,(shoulderFront[1]+handFront[1])/2+11,handFront[0],handFront[1],7.5,armColor);
  ctx.fillStyle=f.accent;
  ctx.beginPath();ctx.arc((shoulderFront[0]+handFront[0])/2,(shoulderFront[1]+handFront[1])/2+11,4.6,0,6.29);ctx.fill();
  ctx.fillStyle=f.type==="robot"?"#8a97a8":"#22223e";
  ctx.beginPath();ctx.arc(handBack[0],handBack[1],5.2,0,6.29);ctx.fill();
  ctx.beginPath();ctx.arc(handFront[0],handFront[1],5.2,0,6.29);ctx.fill();
  ctx.fillStyle=f.accent;
  ctx.beginPath();ctx.arc(handBack[0],handBack[1]-2.4,2.5,0,6.29);ctx.arc(handFront[0],handFront[1]-2.4,2.5,0,6.29);ctx.fill();
  if(f.slowT>0){
    ctx.globalAlpha=0.32;ctx.fillStyle="#9be9ff";
    rr(ctx,-18,-58,36,92,15);ctx.fill();ctx.globalAlpha=1;
  }
  if(f.hurtFlash>0){
    ctx.globalAlpha=clamp(f.hurtFlash/160,0,1)*0.5;
    ctx.fillStyle="#ff3b3b";rr(ctx,-18,-58,36,92,15);ctx.fill();ctx.globalAlpha=1;
  }
  ctx.restore();
}
function drawBullets(){
  for(const b of state.bullets){
    const a=Math.atan2(b.vy,b.vx);
    // O rastro só cresce com a distância já percorrida: nunca passa para
    // trás da ponta do cano de onde o projétil nasceu.
    const traveled=(b.age||0)*Math.hypot(b.vx,b.vy);
    const tail=full=>Math.min(full,(b.spawnAhead||3)+traveled);
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
    if(b.weapon==="rocket"){
      ctx.fillStyle="#e8ecf5";rr(ctx,-11,-4.5,20,9,4);ctx.fill();
      ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.moveTo(9,-4.5);ctx.lineTo(16,0);ctx.lineTo(9,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,170,60,0.9)";ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-tail(20+Math.random()*8),0);ctx.lineTo(-11,3);ctx.closePath();ctx.fill();
    }else if(b.weapon==="grenade"){
      ctx.fillStyle="#2e4d14";ctx.beginPath();ctx.arc(0,0,7.5,0,6.29);ctx.fill();
      ctx.fillStyle="#9dff57";ctx.beginPath();ctx.arc(-2,-2,3,0,6.29);ctx.fill();
      ctx.strokeStyle="#9dff57";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,7.5,state.time*7,state.time*7+3.6);ctx.stroke();
    }else if(b.weapon==="plasma"){
      ctx.shadowColor="#c792ff";ctx.shadowBlur=16;
      ctx.fillStyle="#f3e8ff";ctx.beginPath();ctx.arc(0,0,7,0,6.29);ctx.fill();
      ctx.fillStyle="#c792ff";ctx.beginPath();ctx.ellipse(11-tail(17),0,11,5,0,0,6.29);ctx.fill();
    }else if(b.weapon==="energy"){
      ctx.shadowColor="#ff6ee7";ctx.shadowBlur=14;
      ctx.fillStyle="#ffd7fb";ctx.beginPath();ctx.ellipse(0,0,10,4.4,0,0,6.29);ctx.fill();
      ctx.fillStyle="#ff6ee7";ctx.beginPath();ctx.ellipse(9-tail(13),0,9,3,0,0,6.29);ctx.fill();
    }else if(b.weapon==="cryo"){
      ctx.shadowColor="#9be9ff";ctx.shadowBlur=12;
      ctx.fillStyle="#eaffff";ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-4,-4.5);ctx.lineTo(-8,0);ctx.lineTo(-4,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="#9be9ff";ctx.beginPath();ctx.ellipse(8-tail(17),0,8,2.8,0,0,6.29);ctx.fill();
    }else if(b.weapon==="rail"||b.weapon==="sniper"){
      ctx.shadowColor=b.color;ctx.shadowBlur=16;
      ctx.strokeStyle=b.weapon==="rail"?"rgba(125,243,255,0.55)":"rgba(163,255,215,0.5)";
      ctx.lineWidth=7;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-tail(54),0);ctx.lineTo(4,0);ctx.stroke();
      ctx.strokeStyle="#eaffff";ctx.lineWidth=2.6;
      ctx.beginPath();ctx.moveTo(-tail(54),0);ctx.lineTo(6,0);ctx.stroke();
    }else{
      ctx.strokeStyle=b.color;ctx.lineWidth=b.weapon==="shotgun"?3:3.6;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-tail(17),0);ctx.lineTo(3,0);ctx.stroke();
      ctx.fillStyle="#fff7dd";ctx.beginPath();ctx.arc(3,0,2.4,0,6.29);ctx.fill();
    }
    ctx.restore();
  }
}

function fmtTime(s){s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+":" +String(s%60).padStart(2,"0");}
function playerRank(){
  const ranked=rankedFighters();
  return {rank:ranked.indexOf(player)+1,leader:ranked[0],ranked};
}
function fitFont(text,maxW,weight,startSize){
  let size=startSize;
  ctx.font=`${weight} ${size}px system-ui,sans-serif`;
  while(size>8.5&&ctx.measureText(text).width>maxW){
    size-=0.5;ctx.font=`${weight} ${size}px system-ui,sans-serif`;
  }
}
function panel(x,y,w,h){
  ctx.fillStyle="rgba(10,5,30,0.62)";rr(ctx,x,y,w,h,11);ctx.fill();
  ctx.strokeStyle="rgba(150,110,255,0.5)";ctx.lineWidth=1.3;rr(ctx,x,y,w,h,11);ctx.stroke();
}
function drawHUD(){
  if(state.mode==="menu"||state.mode==="splash"||state.mode==="mapSelect")return;
  const pad=10, top=10, barH=46;
  const compact=VW<980;
  // ---- vida/escudo (topo esquerdo, depois do botão de pausa)
  const hpX=pad+42, hpW=compact?Math.min(238,VW*0.30):262;
  panel(hpX,top,hpW,barH);
  ctx.fillStyle="#f4f6ff";ctx.beginPath();ctx.arc(hpX+21,top+23,14,0,6.29);ctx.fill();
  ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.arc(hpX+21,top+23,14,Math.PI*1.05,Math.PI*1.95);ctx.lineTo(hpX+21,top+23);ctx.fill();
  ctx.fillStyle="#12304a";rr(ctx,hpX+11,top+18,20,9,4.5);ctx.fill();
  ctx.fillStyle="rgba(160,240,255,0.95)";rr(ctx,hpX+14,top+20,12,3,1.5);ctx.fill();
  const barX=hpX+42,barW=hpW-52;
  ctx.textAlign="left";ctx.font="800 10px system-ui,sans-serif";ctx.fillStyle="#cfc6ff";
  ctx.fillText("VIDA",barX,top+13);
  ctx.textAlign="right";ctx.font="900 11.5px system-ui,sans-serif";ctx.fillStyle="#fff";
  ctx.fillText(Math.ceil(player.hp)+"%",barX+barW,top+13);
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,barX,top+16,barW,9,4.5);ctx.fill();
  const hpFill=(barW-2)*clamp(player.hp/100,0,1);
  const hg=ctx.createLinearGradient(barX,0,barX+barW,0);
  hg.addColorStop(0,player.hp>35?"#2ee66b":"#ff5c5c");hg.addColorStop(1,player.hp>35?"#8dffb0":"#ffb35c");
  ctx.fillStyle=hg;if(hpFill>2){rr(ctx,barX+1,top+17,hpFill,7,3.5);ctx.fill();}
  ctx.textAlign="left";ctx.font="800 10px system-ui,sans-serif";ctx.fillStyle="#9be9ff";
  ctx.fillText("ESCUDO",barX,top+37);
  ctx.textAlign="right";ctx.font="900 11px system-ui,sans-serif";ctx.fillStyle="#bffcff";
  ctx.fillText(Math.ceil(player.shield)+"%",barX+barW,top+37);
  const shX=barX+52,shW=barW-52;
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,shX,top+29,shW,8,4);ctx.fill();
  const shFill=(shW-2)*clamp(player.shield/100,0,1);
  ctx.fillStyle="#38c8ff";if(shFill>2){rr(ctx,shX+1,top+30,shFill,6,3);ctx.fill();}

  // ---- tempo / posição / pontuação (topo centro)
  const midW=compact?168:210, midX=VW/2-midW/2;
  panel(midX,top,midW,barH);
  const {rank,leader}=playerRank();
  ctx.textAlign="center";
  ctx.font="900 21px system-ui,sans-serif";
  ctx.fillStyle=state.timeLeft<30?"#ff7a7a":"#fff";
  ctx.fillText(fmtTime(state.timeLeft),VW/2,top+22);
  ctx.fillStyle="#ffd76a";
  const leaderTxt=leader.isPlayer?"você lidera!":`líder ${leader.name} ${leader.kills}`;
  const rankTxt=`${rank}º lugar · ${player.kills} abates · ${leaderTxt}`;
  fitFont(rankTxt,midW-12,700,11.5);
  ctx.fillText(rankTxt,VW/2,top+39);

  // ---- arma atual / munição / durabilidade (topo direito, compacto e com margem)
  const wpW=compact?146:172, wpX=VW-22-wpW, wpH=42;
  panel(wpX,top+2,wpW,wpH);
  const w=WEAPONS[player.weapon],inv=player.inv[player.weapon]||{mag:0,reserve:0,dur:100};
  ctx.save();ctx.translate(wpX+20,top+15);drawGunShape(ctx,player.weapon,0.5);ctx.restore();
  ctx.textAlign="left";ctx.fillStyle="#bffcff";
  fitFont(w.name.toUpperCase(),wpW-48,800,10.5);
  ctx.fillText(w.name.toUpperCase(),wpX+44,top+15);
  ctx.font="900 15px system-ui,sans-serif";ctx.fillStyle=inv.mag===0?"#ff7a7a":"#fff";
  const reserveTxt=inv.reserve===Infinity?"∞":inv.reserve;
  const ammoTxt=player.reloadT>0?`RECARREG. ${Math.round(reloadProgress(player)*100)}%`:`${inv.mag} / ${reserveTxt}`;
  ctx.fillText(ammoTxt,wpX+44,top+33);
  // barra de durabilidade (pistola = infinita)
  const durVal=w.wear>0?(inv.dur==null?100:inv.dur):100;
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,wpX+8,top+wpH-4,wpW-16,3.4,2);ctx.fill();
  ctx.fillStyle=durVal<=25?"#ff5c5c":durVal<=55?"#ffb35c":"#51ff8a";
  if(durVal>1){rr(ctx,wpX+8,top+wpH-4,(wpW-16)*clamp(durVal/100,0,1),3.4,2);ctx.fill();}
  if(player.reloadT>0){
    ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,wpX+8,top+wpH-9,wpW-16,3,2);ctx.fill();
    ctx.fillStyle="#ffd76a";rr(ctx,wpX+8,top+wpH-9,(wpW-16)*reloadProgress(player),3,2);ctx.fill();
  }

  // ---- minimapa discreto (só em telas altas)
  if(VH>520&&VW>760){
    const mw=176,mh=mw*WORLD.h/WORLD.w,mx=VW/2-mw/2,my=top+barH+7;
    ctx.fillStyle="rgba(10,5,30,0.45)";rr(ctx,mx,my,mw,mh,9);ctx.fill();
    ctx.strokeStyle="rgba(150,110,255,0.35)";ctx.lineWidth=1.2;rr(ctx,mx,my,mw,mh,9);ctx.stroke();
    ctx.fillStyle="rgba(150,130,230,0.55)";
    for(const p of PLATFORMS)ctx.fillRect(mx+p.x/WORLD.w*mw,my+p.y/WORLD.h*mh,p.w/WORLD.w*mw,2);
    ctx.fillStyle="rgba(125,243,255,0.9)";
    for(const p of PORTALS){ctx.beginPath();ctx.arc(mx+p.x/WORLD.w*mw,my+p.y/WORLD.h*mh,2.4,0,6.29);ctx.fill();}
    for(const f of state.fighters){
      if(!f.alive)continue;
      ctx.fillStyle=f.isPlayer?"#ffffff":f.body;
      ctx.beginPath();ctx.arc(mx+f.x/WORLD.w*mw,my+f.y/WORLD.h*mh,f.isPlayer?3.4:2.6,0,6.29);ctx.fill();
      if(f.isPlayer){ctx.strokeStyle="#ff8a2a";ctx.lineWidth=1.5;ctx.stroke();}
    }
  }

  // ---- feed de abates
  ctx.textAlign="left";ctx.font="700 12.5px system-ui,sans-serif";
  state.feed.forEach((f,i)=>{
    ctx.globalAlpha=clamp(f.life,0,1);
    const fw=ctx.measureText(f.str).width+18;
    ctx.fillStyle="rgba(10,5,30,0.55)";rr(ctx,pad,top+barH+8+i*25,fw,21,8);ctx.fill();
    ctx.fillStyle=f.color;ctx.fillText(f.str,pad+9,top+barH+8+i*25+15);
  });
  ctx.globalAlpha=1;

  // ---- indicador de dano / hitmarker / respawn
  if(state.dmgT>0){
    const a=clamp(state.dmgT/420,0,1)*0.4;
    const vg=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*0.32,VW/2,VH/2,Math.max(VW,VH)*0.72);
    vg.addColorStop(0,"rgba(255,30,30,0)");vg.addColorStop(1,`rgba(255,30,30,${a})`);
    ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
    if(state.dmgDir!==null){
      ctx.save();ctx.translate(VW/2,VH/2);ctx.rotate(state.dmgDir);
      ctx.fillStyle=`rgba(255,70,70,${a+0.25})`;
      ctx.beginPath();ctx.moveTo(92,-15);ctx.lineTo(118,0);ctx.lineTo(92,15);ctx.closePath();ctx.fill();
      ctx.restore();
    }
  }
  if(player.alive&&player.hp<=30&&state.mode==="playing"){
    const a=0.16+0.12*Math.abs(Math.sin(state.time*4.4));
    const vg=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*0.36,VW/2,VH/2,Math.max(VW,VH)*0.72);
    vg.addColorStop(0,"rgba(255,30,30,0)");vg.addColorStop(1,`rgba(255,30,30,${a})`);
    ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
  }
  if(state.hitmark>0){
    const hx=aim.active?aim.x:VW/2+Math.cos(player.aim)*130;
    const hy=aim.active?aim.y:VH/2+Math.sin(player.aim)*130;
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2.6;ctx.lineCap="round";
    for(const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      ctx.beginPath();ctx.moveTo(hx+dx*8,hy+dy*8);ctx.lineTo(hx+dx*15,hy+dy*15);ctx.stroke();
    }
  }
  if(!player.alive&&state.mode==="playing"){
    ctx.fillStyle="rgba(8,3,22,0.45)";ctx.fillRect(0,0,VW,VH);
    ctx.textAlign="center";
    ctx.font="900 38px system-ui,sans-serif";ctx.fillStyle="#ff8a8a";
    ctx.fillText("Você caiu!",VW/2,VH/2-14);
    ctx.font="700 19px system-ui,sans-serif";ctx.fillStyle="#fff";
    ctx.fillText(`Renascendo em ${Math.ceil(player.respawnT)}…`,VW/2,VH/2+24);
  }
}
function render(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  drawBackground();
  const zoom=cameraZoom();
  const shx=state.shake?rand(-state.shake,state.shake):0;
  const shy=state.shake?rand(-state.shake,state.shake):0;
  ctx.save();
  ctx.translate(VW/2+shx,VH/2+shy);
  ctx.scale(zoom,zoom);
  ctx.translate(-state.cam.x,-state.cam.y);
  drawStructures();
  drawPlatforms();
  drawPortals();
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")for(const p of state.pickups)drawPickup(p);
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")for(const f of state.fighters)drawFighter(f);
  drawBullets();
  for(const p of state.particles){
    ctx.globalAlpha=clamp(p.life/p.maxLife,0,1);
    ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  ctx.textAlign="center";
  for(const t of state.texts){
    ctx.globalAlpha=clamp(t.life,0,1);
    ctx.font=`900 ${t.size}px system-ui,sans-serif`;
    ctx.strokeStyle="rgba(6,3,18,0.8)";ctx.lineWidth=3.4;ctx.strokeText(t.str,t.x,t.y);
    ctx.fillStyle=t.color;ctx.fillText(t.str,t.x,t.y);
  }
  ctx.globalAlpha=1;
  // efeitos de coleta no mundo (anéis e cruzes de cura)
  for(const e of state.fx){
    if(e.t<0||e.kind==="flyWeapon")continue;
    const t=clamp(e.t/e.dur,0,1);
    if(e.kind==="ring"){
      ctx.strokeStyle=e.color;ctx.globalAlpha=0.9*(1-t);ctx.lineWidth=3.6;
      ctx.beginPath();ctx.ellipse(e.x,e.y,18+t*46,10+t*24,0,0,6.29);ctx.stroke();
    }else if(e.kind==="cross"){
      ctx.globalAlpha=1-t;ctx.fillStyle=e.color;
      const cy=e.y-t*52;
      ctx.fillRect(e.x-2.2,cy-7,4.4,14);ctx.fillRect(e.x-7,cy-2.2,14,4.4);
    }
  }
  ctx.globalAlpha=1;
  ctx.restore();
  drawForeground();
  drawHUD();
  // arma voando até os cards + mira “+” no ponto de mira
  for(const e of state.fx){
    if(e.kind!=="flyWeapon"||e.t<0)continue;
    const t=clamp(e.t/e.dur,0,1),ease=1-Math.pow(1-t,3);
    const x=lerp(e.sx,VW/2,ease),y=lerp(e.sy,VH-34,ease)-Math.sin(t*Math.PI)*54;
    ctx.save();ctx.translate(x,y);ctx.rotate((1-t)*-0.5);
    ctx.shadowColor=e.color;ctx.shadowBlur=16;
    drawGunShape(ctx,e.weapon,lerp(1.15,0.62,t));
    ctx.restore();
  }
  if(state.mode==="playing"&&player.alive&&(aim.active||touch.aimJoy.active||(mouse.seen&&!touch.using))){
    const pp=playerScreenPos();
    const cx=aim.active?aim.x:touch.aimJoy.active?pp.x+Math.cos(player.aim)*118:mouse.x;
    const cy=aim.active?aim.y:touch.aimJoy.active?pp.y+Math.sin(player.aim)*118:mouse.y;
    // Mira mínima pedida pelo Gabriel: só um símbolo de mais (+),
    // pequeno e discreto, com contorno escuro para ler em qualquer fundo.
    const plus=(color,width)=>{
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";
      ctx.beginPath();
      ctx.moveTo(cx-9,cy);ctx.lineTo(cx+9,cy);
      ctx.moveTo(cx,cy-9);ctx.lineTo(cx,cy+9);
      ctx.stroke();
    };
    plus("rgba(6,3,18,0.82)",5.2);
    plus((aim.active||touch.aimJoy.firing)?"#ffb35c":"#d9fbff",2.4);
  }
}

// ---------------------------------------------------------------- loop principal
let lastTs=performance.now(), menuPan=0;
function frame(ts){
  requestAnimationFrame(frame);
  let dt=(ts-lastTs)/1000;lastTs=ts;
  dt=Math.min(dt,1/30);
  if(state.mode==="playing"){
    update(dt);
  }else if(state.mode==="menu"||state.mode==="splash"||state.mode==="mapSelect"){
    state.time+=dt;menuPan+=dt*0.07;
    state.cam.x=WORLD.w/2+Math.sin(menuPan)*820;
    state.cam.y=850+Math.sin(menuPan*1.7)*260;
    for(let i=state.particles.length-1;i>=0;i--){
      const p=state.particles[i];p.life-=dt;
      if(p.life<=0){state.particles.splice(i,1);continue;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;
    }
    if(Math.random()<dt*6)
      state.particles.push({x:state.cam.x+rand(-800,800),y:state.cam.y+rand(-340,340),
        vx:rand(-16,16),vy:rand(-26,-8),life:rand(1.4,2.6),maxLife:2.6,color:"#7df3ff",size:rand(1.4,2.8),grav:0});
  }
  render();
}

// ---------------------------------------------------------------- início
resetMatch();
applyControlSettings();
showBest();
syncSettingsUI();
resize();
requestAnimationFrame(frame);

// Gancho de teste (headless): expõe estado e ações sem afetar o jogo
window.__SALTO__={
  state,settings,WEAPONS,WEAPON_ORDER,WORLD,MATCH,MAPS,
  get PLATFORMS(){return PLATFORMS;},get PORTALS(){return PORTALS;},
  get currentMap(){return currentMap;},
  loadMap,mapById,openMapSelect,finishSplash,breakWeapon,setAimMode,updateAimJoystick,resetAimJoystick,
  startGame,pauseGame,resumeGame,damage,swapWeapon,selectWeapon,giveWeapon,ownedWeapons,
  jump,endMatch,tryShoot,nearestEnemy,teleportFighter,respawnPickup,startReload,reloadProgress,MAX_WEAPONS,weaponUsable,weaponUtility,weakestWeapon,trimInventory,switchToUsableWeapon,reloadBarRect,drawReloadBar,backgroundAnimState,drawStructures,
  fighterGunPose,fighterRunPose,advanceRunPhase,WEAPON_MUZZLE_X,WEAPON_SPAWN_AHEAD,
  cameraZoom,setCamera,save,playerRank,totalAmmo,updateCards,touch,keys,aim,mouse,
  setControlScheme,resetLayout,openSettings,closeSettings,openLayoutEditor,closeLayoutEditor,
  controlsForScheme,applyControlSettings,refreshTouchUI,playerMoveInput,updateAimFromScreen,
  initAudio,audioStats,
  get layoutEditing(){return layoutEditing;},
  get settingsFrom(){return settingsFrom;},
  get audio(){return {ctx:AC?AC.state:null,musicSteps:audioStats.musicSteps,shots:audioStats.shots,
    musicGain:musicGain?musicGain.gain.value:0};},
  get player(){return player;},
  version:"0.5.0",
};
if(new URLSearchParams(location.search).get("autostart")==="1"){finishSplash();startGame();}

"use strict";
/* SALTO ZERO v0.3.0 — arena shooter 2D original.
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
  jump:{x:0.905,y:0.845,s:1}, reload:{x:0.815,y:0.665,s:0.82},
};
let settings={volume:80,mute:false,music:true,musicVolume:55,camera:"normal",
  btnSize:100,btnOpacity:55,controlScheme:"arrows",
  layout:JSON.parse(JSON.stringify(DEFAULT_LAYOUT))};
let best=null;
try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(raw){const sv=JSON.parse(raw); if(sv.settings)settings=Object.assign(settings,sv.settings); best=sv.best||null;}
}catch(e){}
if(!["perto","normal","longe"].includes(settings.camera))settings.camera="normal";
if(!CONTROL_SCHEMES.includes(settings.controlScheme))settings.controlScheme="arrows";
if(typeof settings.musicVolume!=="number")settings.musicVolume=55;
settings.layout=settings.layout||{};
for(const k of Object.keys(DEFAULT_LAYOUT)){
  const d=DEFAULT_LAYOUT[k],v=settings.layout[k]||{};
  settings.layout[k]={
    x:clamp(typeof v.x==="number"?v.x:d.x,0.03,0.97),
    y:clamp(typeof v.y==="number"?v.y:d.y,0.08,0.96),
    s:clamp(typeof v.s==="number"?v.s:d.s,0.7,1.5),
  };
}
function save(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({settings,best}));}catch(e){}
  applyControlSettings();
}
const CONTROL_ELS={left:"btnLeft",right:"btnRight",joystick:"joystick",jump:"btnJump",reload:"btnReload"};
const CONTROL_BASE={left:66,right:66,joystick:112,jump:72,reload:58};
function controlsForScheme(scheme){
  if(scheme==="joystick")return ["joystick","reload"];
  if(scheme==="joystickJump")return ["joystick","jump","reload"];
  return ["left","right","jump","reload"];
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
// Trilha original em loop: baixo + bateria sintetizada + arpejo + pad.
// Agendamento com lookahead (sem depender do timer para o ritmo).
const MUSIC_BPM=132;
const MUSIC_CHORDS=[
  {root:110.0, notes:[220.0,261.63,329.63,440.0]},   // Lá menor
  {root:87.31, notes:[174.61,220.0,261.63,349.23]},  // Fá
  {root:130.81,notes:[261.63,329.63,392.0,523.25]},  // Dó
  {root:98.0,  notes:[196.0,246.94,293.66,392.0]},   // Sol
];
const MUSIC_ARP=[0,2,1,3,2,1,3,2,0,2,1,3,2,3,1,2];
function musicTargetGain(){
  if(!settings.music||settings.mute)return 0;
  const base=(settings.musicVolume/100)*0.5;
  if(state.mode==="playing")return base;
  if(state.mode==="menu")return base*0.42;
  return base*0.16; // pausa/configurações/layout/fim: abaixa, não some
}
function updateMusicGain(){
  if(!AC||!musicGain)return;
  musicGain.gain.setTargetAtTime(musicTargetGain(),AC.currentTime,0.18);
}
function scheduleMusicStep(step,when){
  const bar=Math.floor(step/16)%4, s16=step%16, chord=MUSIC_CHORDS[bar];
  const dest=musicGain;
  if(s16===0)chord.notes.slice(0,3).forEach(f=>tone(f,1.9,"triangle",0.045,null,0,dest,0,when));
  if(s16%4===0)tone(120,0.16,"sine",0.5,42,0,dest,0,when);                    // bumbo
  if(s16===4||s16===12)noiseBurst(0.11,0.16,1900,0,{type:"bandpass",q:0.9,dest,when}); // caixa
  if(s16%2===0)noiseBurst(0.035,s16%4===2?0.075:0.045,7600,0,{type:"highpass",dest,when}); // chimbal
  if(s16%2===0){
    const bassNote=chord.root*(s16===14?1.5:1);
    tone(bassNote,0.21,"sawtooth",0.13,bassNote*0.99,0,dest,0,when);
    tone(bassNote/2,0.21,"sine",0.16,null,0,dest,0,when);
  }
  const arpNote=chord.notes[MUSIC_ARP[s16]]*2;
  tone(arpNote,0.16,"square",0.028,arpNote*0.995,0,dest,(s16%4-1.5)*0.18,when);
  audioStats.musicSteps++;
}
function startMusic(){
  if(musicTimer||!AC)return;
  musicNextTime=AC.currentTime+0.06;
  const stepDur=60/MUSIC_BPM/4;
  musicTimer=setInterval(()=>{
    if(!AC)return;
    updateMusicGain();
    while(musicNextTime<AC.currentTime+0.22){
      scheduleMusicStep(musicStep,musicNextTime);
      musicStep++;musicNextTime+=stepDur;
    }
  },90);
}

// ---------------------------------------------------------------- mundo / arena (original)
const WORLD={w:3400,h:1700};
const GRAV=1850;
const PLATFORMS=[
  {x:0,   y:1580,w:3400,h:120,ground:true},
  {x:120, y:1370,w:500,h:24},{x:940, y:1390,w:520,h:24},{x:1940,y:1390,w:520,h:24},{x:2780,y:1370,w:500,h:24},
  {x:420, y:1150,w:480,h:24},{x:1280,y:1140,w:840,h:24},{x:2500,y:1150,w:480,h:24},
  {x:180, y:940, w:460,h:24},{x:1050,y:940, w:460,h:24},{x:1890,y:940, w:460,h:24},{x:2760,y:940, w:460,h:24},
  {x:520, y:730, w:460,h:24},{x:1420,y:730, w:560,h:24},{x:2420,y:730, w:460,h:24},
  {x:240, y:530, w:460,h:24},{x:1150,y:530, w:460,h:24},{x:1790,y:530, w:460,h:24},{x:2700,y:530, w:460,h:24},
  {x:700, y:340, w:440,h:24},{x:1460,y:340, w:480,h:24},{x:2260,y:340, w:440,h:24},
  {x:1500,y:180, w:400,h:24},
];
// Sem paredes/obstáculos sólidos (pedido do Gabriel na v0.3): circulação aberta,
// só plataformas one-way e portais.
const PORTALS=[
  {x:180, y:1480},{x:3220,y:1480},{x:420,y:440},{x:2980,y:440},{x:1700,y:632},
];
const SPAWNS=[
  {x:260,y:1480},{x:3140,y:1480},{x:1450,y:1480},{x:1950,y:1480},
  {x:400,y:850},{x:3000,y:850},{x:1700,y:1040},{x:800,y:640},
  {x:2600,y:640},{x:1700,y:250},{x:920,y:250},{x:2480,y:250},
];

// ---------------------------------------------------------------- armas (12, originais)
const WEAPONS={
  pistol: {id:"pistol", name:"Pistola P-9",          dmg:13,rate:260, speed:950, mag:12,reload:850, spread:0.016,pellets:1,auto:false,color:"#ffd76a",len:30,sfx:"pistol", pickupAmmo:0,  life:0.95,recoil:16, range:900,  weight:0},
  smg:    {id:"smg",    name:"Submetralhadora Vespa",dmg:7, rate:75,  speed:980, mag:36,reload:1050,spread:0.062,pellets:1,auto:true, color:"#ffe9a3",len:36,sfx:"smg",    pickupAmmo:144,life:0.72,recoil:10, range:740,weight:5},
  rifle:  {id:"rifle",  name:"Rifle Vetor",          dmg:10,rate:115, speed:1080,mag:30,reload:1250,spread:0.032,pellets:1,auto:true, color:"#bffcff",len:44,sfx:"rifle",  pickupAmmo:90, life:1.0, recoil:22, range:960,  weight:5},
  shotgun:{id:"shotgun",name:"Escopeta Fragmento",   dmg:8, rate:850, speed:830, mag:6, reload:1500,spread:0.15, pellets:7,auto:false,color:"#ffb35c",len:42,sfx:"shotgun",pickupAmmo:24, life:0.42,recoil:150,range:460,  weight:4},
  sniper: {id:"sniper", name:"Rifle Prisma",         dmg:85,rate:1500,speed:1950,mag:5, reload:1700,spread:0.002,pellets:1,auto:false,color:"#a3ffd7",len:54,sfx:"sniper", pickupAmmo:15, life:0.85,recoil:170,range:1180,weight:2},
  heavy:  {id:"heavy",  name:"Metralhadora Muralha", dmg:8, rate:92,  speed:1020,mag:60,reload:2100,spread:0.055,pellets:1,auto:true, color:"#ffcf3f",len:50,sfx:"heavy",  pickupAmmo:180,life:0.92,recoil:34, range:900,  weight:3},
  grenade:{id:"grenade",name:"Lança-Granadas Arco",  dmg:58,rate:900, speed:640, mag:6, reload:1600,spread:0.012,pellets:1,auto:false,color:"#9dff57",len:44,sfx:"grenade",pickupAmmo:18, life:2.4, recoil:80, range:780,  weight:3,explosive:true,splash:135,grav:980},
  rocket: {id:"rocket", name:"Lançador Cometa",      dmg:56,rate:980, speed:660, mag:4, reload:1750,spread:0.01, pellets:1,auto:false,color:"#ff8a5c",len:48,sfx:"rocket", pickupAmmo:10, life:2.1, recoil:110,range:980,weight:2,explosive:true,splash:130},
  energy: {id:"energy", name:"Pulso Neon",           dmg:7, rate:72,  speed:1180,mag:42,reload:1100,spread:0.042,pellets:1,auto:true, color:"#ff6ee7",len:40,sfx:"energy", pickupAmmo:126,life:0.85,recoil:8,  range:920,weight:4},
  rail:   {id:"rail",   name:"Lança de Íons",        dmg:72,rate:1250,speed:2200,mag:4, reload:1650,spread:0,    pellets:1,auto:false,color:"#7df3ff",len:52,sfx:"rail",   pickupAmmo:12, life:0.78,recoil:120,range:1120,turn:4.8,weight:2,pierce:true},
  plasma: {id:"plasma", name:"Plasma Perseguidor",   dmg:17,rate:330, speed:540, mag:18,reload:1400,spread:0.02, pellets:1,auto:true, color:"#c792ff",len:42,sfx:"plasma", pickupAmmo:54, life:2.6, recoil:26, range:920,  weight:3,homing:true},
  cryo:   {id:"cryo",   name:"Congelante Geada",     dmg:9, rate:140, speed:920, mag:24,reload:1250,spread:0.03, pellets:1,auto:true, color:"#9be9ff",len:40,sfx:"cryo",   pickupAmmo:96, life:0.82,recoil:14, range:860,  weight:3,slow:true},
};
const WEAPON_ORDER=["pistol","smg","rifle","shotgun","sniper","heavy","grenade","rocket","energy","rail","plasma","cryo"];

const WEAPON_POINTS=[
  {x:370,y:1336},{x:1200,y:1356},{x:2200,y:1356},{x:3030,y:1336},
  {x:660,y:1116},{x:1550,y:1106},{x:2740,y:1116},
  {x:410,y:906},{x:1280,y:906},{x:2120,y:906},{x:2990,y:906},
  {x:750,y:696},{x:1550,y:696},{x:2650,y:696},
  {x:470,y:496},{x:1380,y:496},{x:2020,y:496},{x:2930,y:496},
  {x:920,y:306},{x:1700,y:306},{x:2480,y:306},{x:1700,y:146},
];
const SUPPLY_POINTS=[
  {x:900,y:1546},{x:2500,y:1546},{x:520,y:1116},{x:2880,y:1116},
  {x:580,y:906},{x:2820,y:906},{x:900,y:696},{x:2500,y:696},
  {x:620,y:496},{x:2780,y:496},{x:1200,y:1546},{x:2200,y:1546},
  {x:1600,y:146},{x:1050,y:1356},{x:2350,y:1356},
];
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
    inv:{pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity}},
    cooldown:0,reloadT:0,muzzle:0,hurtFlash:0,deadT:0,recoilT:0,slowT:0,portalCd:0,
    aiTarget:null,shootAnimT:0,reloadDur:0,pickupAnimT:0,shieldAnimT:0,healAnimT:0,shieldHitT:0,landT:0,swapAnimT:0,coyoteT:0,jumpBufferT:0,wasGround:false,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,skill:rand(0.82,1.02),stuckT:0,lastX:0},
  };
}

// ---------------------------------------------------------------- estado
const MATCH={duration:300};
const state={
  mode:"menu",
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[], fx:[],
  cam:{x:WORLD.w/2,y:WORLD.h/2}, tie:false, winner:null,
  stats:{portals:0,shots:0},
};
let player=null;
let cardsSignature="";

function makePickupSlots(){
  const slots=[];
  for(let i=0;i<9;i++)slots.push({kind:"weapon",weapon:null,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<4;i++)slots.push({kind:"health",amount:45,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<3;i++)slots.push({kind:"shield",amount:50,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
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
  state.stats={portals:0,shots:0};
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
  f.hp=100;f.shield=25;f.alive=true;f.respawnT=0;f.deadT=0;
  f.weapon="pistol";
  f.inv={pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity}};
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
  joyX:0,joyY:0,joyUp:false,joyPointerId:null};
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
  if(k==="enter"&&state.mode==="menu")startGame();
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
  if(state.mode==="playing"){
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
  if(layoutEditing&&layoutDrag&&layoutDrag.id===e.pointerId){layoutDrag=null;save();}
  recomputeTouchButtons();
}
window.addEventListener("pointerup",endPointer);
window.addEventListener("pointercancel",endPointer);
window.addEventListener("blur",()=>{
  activePointers.clear();aim.active=false;aim.pointerId=null;mouse.down=false;
  touch.left=touch.right=false;resetJoystick();recomputeTouchButtons();
});

// ---- botões de toque com multitouch real (um registro por dedo) ----
function controlAtPoint(x,y){
  for(const key of controlsForScheme(settings.controlScheme)){
    if(key==="joystick")continue;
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
  ["menu","how","settings","pause","end"].forEach(s=>$(s).classList.toggle("hidden",s!==id));
}
function isTouchDevice(){
  return touch.using||"ontouchstart" in window||navigator.maxTouchPoints>0||
    (window.matchMedia&&matchMedia("(pointer: coarse)").matches);
}
function startGame(){
  initAudio();resetMatch();
  layoutEditing=false;$("layoutEditor").classList.add("hidden");
  state.mode="playing";show(null);
  $("btnPause").classList.remove("hidden");
  $("weaponCards").classList.remove("hidden");
  touch.left=touch.right=false;mouse.down=false;aim.active=false;aim.pointerId=null;
  activePointers.clear();resetJoystick();
  refreshTouchUI();updateCards(true);resize();updateMusicGain();
}
function pauseGame(){
  if(state.mode!=="playing")return;
  state.mode="paused";renderScore($("pauseScore"));show("pause");
  $("btnPause").classList.add("hidden");
  aim.active=false;aim.pointerId=null;mouse.down=false;
  touch.left=touch.right=false;resetJoystick();refreshTouchUI();updateMusicGain();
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
  }else if(state.mode==="menu"||settingsFrom==="menu"){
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
$("btnPlay").addEventListener("click",startGame);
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
$("btnRestart").addEventListener("click",startGame);
$("btnQuit").addEventListener("click",goMenu);
$("btnAgain").addEventListener("click",startGame);
$("btnEndMenu").addEventListener("click",goMenu);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.mode==="playing")pauseGame();});

// configurações UI
function syncCameraUI(){
  document.querySelectorAll("#setCamera button").forEach(b=>
    b.classList.toggle("active",b.dataset.cam===settings.camera));
}
function syncControlSchemeUI(){
  document.querySelectorAll("#setControlScheme button").forEach(b=>
    b.classList.toggle("active",b.dataset.scheme===settings.controlScheme));
}
function syncSettingsUI(){
  $("setVolume").value=settings.volume;$("setMute").checked=settings.mute;
  $("setMusic").checked=settings.music;$("setMusicVolume").value=settings.musicVolume;
  $("setBtnSize").value=settings.btnSize;$("setBtnOpacity").value=settings.btnOpacity;
  syncCameraUI();syncControlSchemeUI();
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
function ownedWeapons(f){return WEAPON_ORDER.filter(id=>f.inv[id]);}
function giveWeapon(f,id){
  const w=WEAPONS[id];
  if(!f.inv[id]){f.inv[id]={mag:w.mag,reserve:w.pickupAmmo};return true;}
  if(f.inv[id].reserve!==Infinity)f.inv[id].reserve+=w.pickupAmmo;
  return false;
}
function selectWeapon(f,id){
  if(!id||!f.inv[id]||f.weapon===id)return false;
  f.weapon=id;f.reloadT=0;f.reloadDur=0;f.swapAnimT=0.22;f.cooldown=Math.max(f.cooldown,120);
  if(f.isPlayer){addText(f.x,f.y-58,WEAPONS[id].name,"#bffcff",16);SFX.reloadStart(0.7,0);}
  return true;
}
function swapWeapon(f,dir){
  const owned=ownedWeapons(f);if(owned.length<2)return;
  let i=owned.indexOf(f.weapon);
  i=(i+dir+owned.length)%owned.length;
  selectWeapon(f,owned[i]);
}
function totalAmmo(f,id){
  const inv=f.inv[id];if(!inv)return 0;
  return inv.reserve===Infinity?Infinity:inv.mag+inv.reserve;
}
function updateCards(force){
  if(!player)return;
  const owned=ownedWeapons(player);
  const sig=owned.map(id=>id+":"+(totalAmmo(player,id)===Infinity?"inf":totalAmmo(player,id))).join("|")+"#"+player.weapon;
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
    card.appendChild(icon);card.appendChild(ammo);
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
  if(f.isPlayer)addText(f.x,f.y-62,"RECARREGANDO…","#ffd76a",15);
  return true;
}
function reloadProgress(f){
  if(!f||f.reloadT<=0||!f.reloadDur)return 0;
  return clamp(1-f.reloadT/f.reloadDur,0,1);
}
function nearPlayer(f,d){return player&&dist2(f.x,f.y,player.x,player.y)<d*d;}
function tryShoot(f,extraSpread){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.cooldown>0||f.reloadT>0||!f.alive)return false;
  if(inv.mag<=0){
    if(f.isPlayer)SFX.empty();
    startReload(f);f.cooldown=220;return false;
  }
  inv.mag--;f.cooldown=w.rate;f.muzzle=80;f.recoilT=130;f.shootAnimT=0.16;
  if(f.isPlayer)state.stats.shots++;
  const gx=f.x+Math.cos(f.aim)*(w.len+14),gy=f.y-10+Math.sin(f.aim)*(w.len+14);
  const spread=w.spread+(extraSpread||0);
  for(let i=0;i<w.pellets;i++){
    const a=f.aim+rand(-spread,spread)+(w.pellets>1?(i/(w.pellets-1)-0.5)*w.spread*1.7:0);
    state.bullets.push({
      x:gx,y:gy,vx:Math.cos(a)*w.speed,vy:Math.sin(a)*w.speed,
      dmg:w.dmg,owner:f,weapon:w.id,color:w.color,life:w.life,
      pierce:!!w.pierce,explosive:!!w.explosive,splash:w.splash||0,
      grav:w.grav||0,homing:!!w.homing,slow:!!w.slow,
      target:w.homing?(f.aiTarget||nearestEnemy(f,900)):null,
      hitSet:new Set(),
    });
  }
  burst(gx,gy,w.id==="shotgun"||w.id==="sniper"?10:4,"#ffcf7a",210,0.15,3);
  // cápsulas ejetadas nas armas balísticas
  if(["pistol","smg","rifle","shotgun","sniper","heavy"].includes(w.id)){
    const side=f.facing;
    for(let i=0;i<(w.id==="shotgun"?3:1);i++)
      state.particles.push({x:f.x+Math.cos(f.aim)*16,y:f.y-16+Math.sin(f.aim)*10,
        vx:-side*rand(55,120)+rand(-25,25),vy:rand(-190,-110),life:rand(0.45,0.7),maxLife:0.7,
        color:"#ffcf7a",size:2.6,grav:900});
  }
  f.vx-=Math.cos(f.aim)*w.recoil;
  sfxAt(w.sfx,f.x,f.y,f.isPlayer?1:0.92);
  if(inv.mag===0)startReload(f);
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
  let left=amount;
  if(victim.shield>0){const absorbed=Math.min(victim.shield,left);victim.shield-=absorbed;left-=absorbed;victim.shieldHitT=0.32;}
  victim.hp-=left;victim.hurtFlash=160;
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
    if(attacker.isPlayer)addText(player.x,player.y-84,"ABATE! +1","#ffd76a",24);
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
        const isNew=giveWeapon(f,p.weapon);f.pickupAnimT=0.55;
        state.fx.push({kind:"ring",x:p.x,y:p.y,t:0,dur:0.55,color:"#ffd76a"});
        if(f.isPlayer){
          if(isNew)f.weapon=p.weapon;
          const pp={x:VW/2+(p.x-state.cam.x)*cameraZoom(),y:VH/2+(p.y-state.cam.y)*cameraZoom()};
          state.fx.push({kind:"flyWeapon",weapon:p.weapon,sx:pp.x,sy:pp.y,t:0,dur:0.55,color:"#ffd76a"});
          addText(f.x,f.y-64,WEAPONS[p.weapon].name+(isNew?"!":" +munição"),"#ffd76a",19);SFX.pickup();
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
  f.x=dest.x+dir*64;f.y=dest.y-6;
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
      if(Math.abs(f.x-p.x)<40&&Math.abs(f.y-p.y)<62){teleportFighter(f,p);break;}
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

  let target=null,bestD=1e12;
  for(const o of state.fighters){
    if(o===f||!o.alive)continue;
    const d=dist2(f.x,f.y,o.x,o.y);
    if(d<bestD){bestD=d;target=o;}
  }
  ai.target=target;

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
    if(!ai.goal&&ownedWeapons(f).length<5&&Math.random()<0.7){
      const wp=state.pickups.filter(p=>p.active&&p.kind==="weapon"&&!f.inv[p.weapon])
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
      if(inv&&(inv.mag>0||inv.reserve>0)){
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
    const lead=clamp(distT/950,0,0.45)*0.55;
    const tx=target.x+target.vx*lead, ty=target.y-10+target.vy*lead*0.6;
    const err=(1.08-ai.skill)*0.2+0.035;
    const desired=Math.atan2(ty-(f.y-10),tx-f.x)+rand(-err,err);
    f.aim+=clamp(angDiff(desired,f.aim),-6.2*dt,6.2*dt);
    f.facing=Math.cos(f.aim)>=0?1:-1;
    f.aiTarget=target;
    if(Math.abs(angDiff(desired,f.aim))<0.17&&distT<Math.min(860,WEAPONS[f.weapon].range+60)){
      const w=WEAPONS[f.weapon];
      if(w.auto||Math.random()<dt*7)tryShoot(f,(1.05-ai.skill)*0.05);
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
  const maxSpeed=(f.isPlayer?398:350*f.ai.skill)*slowMul;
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
    }
    // buffer: apertou pular um instante antes de pousar -> pula ao encostar
    if(f.isPlayer&&f.jumpBufferT>0)jump(f);
  }else if(wasGround&&f.jumps===0){
    f.jumps=1; // saiu da borda: ainda tem o propulsor
  }
  if(f.y>WORLD.h+160)damage(f,999,null,null);
  if(f.onGround&&Math.abs(f.vx)>30)f.runPhase+=dt*Math.abs(f.vx)*0.045;
  else if(!f.onGround)f.runPhase+=dt*2;
  if(f.slowT>0&&Math.random()<dt*14)
    state.particles.push({x:f.x+rand(-16,16),y:f.y+rand(-26,26),vx:rand(-20,20),vy:rand(-30,10),
      life:0.5,maxLife:0.5,color:"#bffcff",size:2.4,grav:0});
}
function updateFighterTimers(f,dt){
  if(f.cooldown>0)f.cooldown-=dt*1000;
  if(f.muzzle>0)f.muzzle-=dt*1000;
  if(f.recoilT>0)f.recoilT-=dt*1000;
  if(f.hurtFlash>0)f.hurtFlash-=dt*1000;
  if(f.slowT>0)f.slowT-=dt;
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
  const firing=aim.active||mouse.down||keys["j"]||keys["f"];
  if(aim.active)updateAimFromScreen(aim.x,aim.y);
  if(firing){
    if(!aim.active&&mouse.seen&&!touch.using)updateAimFromScreen(mouse.x,mouse.y);
    const w=WEAPONS[player.weapon];
    if(!player._triggerHeld)player._shotBuffer=0.16;
    if(w.auto)tryShoot(player);
    else if(player._shotBuffer>0&&tryShoot(player))player._shotBuffer=0;
    player._triggerHeld=true;
  }else{
    player._triggerHeld=false;
    if(mouse.seen&&!touch.using){
      updateAimFromScreen(mouse.x,mouse.y);
    }else if(move!==0&&!aim.active){
      player.facing=Math.sign(move);
      player.aim=move>0?0:Math.PI;
    }
  }
  if(player._shotBuffer>0)player._shotBuffer-=dt;
  const rb=$("btnReload");
  if(rb)rb.classList.toggle("reloading",player.reloadT>0);
}

function updateBullets(dt){
  for(let i=state.bullets.length-1;i>=0;i--){
    const b=state.bullets[i];
    b.life-=dt;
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
      if(Math.random()<0.85)
        state.particles.push({x:b.x,y:b.y,vx:rand(-24,24),vy:rand(-24,24),life:0.35,maxLife:0.35,color:"#c792ff",size:3.2,grav:0});
    }
    const steps=(b.weapon==="rail"||b.weapon==="sniper")?5:3;
    let dead=b.life<=0;
    if(dead&&b.explosive)explode(b.x,b.y,b.owner,b.weapon);
    for(let s=0;s<steps&&!dead;s++){
      const prevY=b.y;
      b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
      if(b.weapon==="rocket"&&Math.random()<0.8)
        state.particles.push({x:b.x,y:b.y,vx:rand(-30,30),vy:rand(-30,30),life:0.4,maxLife:0.4,color:"#ffb35c",size:3.4,grav:-160});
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
  const g=ctx.createLinearGradient(0,0,0,VH);
  g.addColorStop(0,"#160a38");g.addColorStop(0.45,"#2a1160");g.addColorStop(0.8,"#1a0b40");g.addColorStop(1,"#0b0618");
  ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  const neb=(x,y,r,c)=>{const rg=ctx.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,c);rg.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=rg;ctx.fillRect(x-r,y-r,r*2,r*2);};
  neb(VW*0.18-state.cam.x*0.03,VH*0.3,VW*0.42,"rgba(124,58,237,0.30)");
  neb(VW*0.85-state.cam.x*0.02,VH*0.75,VW*0.36,"rgba(14,165,233,0.18)");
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
  pg.addColorStop(0,"#c4a6ff");pg.addColorStop(0.55,"#7c3aed");pg.addColorStop(1,"#2e1065");
  ctx.fillStyle=pg;ctx.beginPath();ctx.arc(px,py,pr,0,6.29);ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(px,py,pr,0,6.29);ctx.clip();
  ctx.fillStyle="rgba(255,255,255,0.13)";
  for(let i=0;i<4;i++){ctx.beginPath();ctx.ellipse(px-pr*0.15,py-pr*0.45+i*pr*0.3,pr*0.95,pr*0.09,0.12,0,6.29);ctx.fill();}
  ctx.fillStyle="rgba(10,4,32,0.38)";ctx.beginPath();ctx.ellipse(px+pr*0.55,py+pr*0.2,pr*0.75,pr*1.05,0.4,0,6.29);ctx.fill();
  ctx.restore();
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
    const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
    g.addColorStop(0,"#58469f");g.addColorStop(0.3,"#3a2a78");g.addColorStop(1,"#1c1145");
    ctx.fillStyle=g;rr(ctx,p.x,p.y,p.w,p.h,7);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,0.16)";ctx.fillRect(p.x+5,p.y+4,p.w-10,3);
    ctx.fillStyle="#7df3ff";ctx.fillRect(p.x+4,p.y,p.w-8,3.5);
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
  for(const p of PORTALS){
    const t=state.time;
    ctx.save();ctx.translate(p.x,p.y);
    const glow=ctx.createRadialGradient(0,0,4,0,0,72);
    glow.addColorStop(0,"rgba(125,243,255,0.4)");glow.addColorStop(0.6,"rgba(150,90,255,0.22)");glow.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,72,0,6.29);ctx.fill();
    for(let i=0;i<3;i++){
      ctx.strokeStyle=i%2?"rgba(199,146,255,0.9)":"rgba(125,243,255,0.95)";
      ctx.lineWidth=4-i*0.8;
      ctx.beginPath();
      ctx.ellipse(0,0,30-i*6,52-i*8,Math.sin(t*1.6+i)*0.14,t*2.2+i*2.1,t*2.2+i*2.1+4.4);
      ctx.stroke();
    }
    ctx.fillStyle="rgba(230,255,255,0.9)";
    for(let i=0;i<5;i++){
      const a=t*3+i*1.26;
      ctx.beginPath();ctx.arc(Math.cos(a)*24,Math.sin(a)*42,2.2,0,6.29);ctx.fill();
    }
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
  const label=p.kind==="health"?"CURA +45":p.kind==="shield"?"ESCUDO +50":WEAPONS[p.weapon].name.toUpperCase();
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
  if(f.healAnimT>0){
    ctx.strokeStyle=`rgba(81,255,138,${clamp(f.healAnimT,0,1)*0.8})`;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(f.x,f.y+30,26+(0.85-f.healAnimT)*22,8,0,0,6.29);ctx.stroke();
  }
  if(f.pickupAnimT>0){
    const t=1-f.pickupAnimT/0.55;
    ctx.strokeStyle=`rgba(255,215,106,${0.9*(1-t)})`;ctx.lineWidth=3.4;
    ctx.beginPath();ctx.arc(f.x,f.y-10,24+t*34,0,6.29);ctx.stroke();
  }
  if(f.reloadT>0){
    ctx.strokeStyle="rgba(0,0,0,0.55)";ctx.lineWidth=5;ctx.lineCap="round";
    ctx.beginPath();ctx.arc(f.x,f.y-66,11,-Math.PI/2,Math.PI*1.5);ctx.stroke();
    ctx.strokeStyle="#ffd76a";
    ctx.beginPath();ctx.arc(f.x,f.y-66,11,-Math.PI/2,-Math.PI/2+reloadProgress(f)*Math.PI*2);ctx.stroke();
  }
}
function limb(x1,y1,x2,y2,x3,y3,width,color){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.stroke();
}
function drawFighterBody(f){
  const run=f.onGround&&Math.abs(f.vx)>30;
  const phase=f.runPhase;
  const bob=run?Math.abs(Math.sin(phase))*2.6:Math.sin(state.time*2.2+f.idx)*1.1;
  const dir=f.facing;
  ctx.save();ctx.translate(f.x,f.y-bob);ctx.translate(0,31);ctx.scale(1.09,1.09);ctx.translate(0,-31);
  if(f.landT>0){const sq=1-Math.sin(clamp(f.landT/0.18,0,1)*Math.PI)*0.10;ctx.translate(0,31*(1-sq));ctx.scale(2-sq>1.1?1.08:1+(1-sq)*0.8,sq);}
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
  // pernas humanoides (coxa + canela + bota), animadas
  const hipY=9,footY=31;
  let feet,knees;
  if(run){
    const s1=Math.sin(phase),s2=Math.sin(phase+Math.PI);
    feet=[[-3+s1*15,footY-Math.max(0,Math.cos(phase))*7],[4+s2*15,footY-Math.max(0,-Math.cos(phase))*7]];
    knees=[[-3+s1*8+dir*5,20],[4+s2*8+dir*5,20]];
  }else if(!f.onGround){
    feet=[[-9,footY-7],[12,footY-13]];
    knees=[[-2,19],[7,17]];
  }else{
    feet=[[-8,footY],[9,footY]];
    knees=[[-6,20],[7,20]];
  }
  const legColor=f.type==="robot"?"#5d7186":"#262640";
  limb(-4,hipY,knees[0][0],knees[0][1],feet[0][0],feet[0][1],8.5,legColor);
  limb(5,hipY,knees[1][0],knees[1][1],feet[1][0],feet[1][1],8.5,legColor);
  ctx.fillStyle="#39415e";
  ctx.beginPath();ctx.arc(knees[0][0],knees[0][1],5.6,0,6.29);ctx.arc(knees[1][0],knees[1][1],5.6,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,0.35)";
  ctx.beginPath();ctx.arc(knees[0][0]-1.5,knees[0][1]-1.8,2,0,6.29);ctx.arc(knees[1][0]-1.5,knees[1][1]-1.8,2,0,6.29);ctx.fill();
  ctx.fillStyle=f.accent;
  rr(ctx,feet[0][0]-4,feet[0][1]-3.5,14,6.5,3);ctx.fill();
  rr(ctx,feet[1][0]-4,feet[1][1]-3.5,14,6.5,3);ctx.fill();
  ctx.fillStyle="#14142a";
  ctx.fillRect(feet[0][0]-4,feet[0][1]+1.8,14,2.2);ctx.fillRect(feet[1][0]-4,feet[1][1]+1.8,14,2.2);
  // quadril + tronco proporcional
  ctx.fillStyle="#1c1c30";rr(ctx,-11,3,22,10,4);ctx.fill();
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
  // braços (2) segurando a arma na direção da mira + arma detalhada
  const w=WEAPONS[f.weapon];
  const recoil=f.recoilT>0?f.recoilT/130*5.5:0;
  const gunX=Math.cos(f.aim)*(13-recoil), gunY=-10+Math.sin(f.aim)*(13-recoil);
  const handBack=[gunX+Math.cos(f.aim)*2,gunY+Math.sin(f.aim)*2+5];
  const gripDist=Math.min(26,w.len*0.55);
  const handFront=[gunX+Math.cos(f.aim)*gripDist,gunY+Math.sin(f.aim)*gripDist+4];
  const armColor=f.type==="alien"?f.body:f.accent;
  // braço de trás (ombro oposto) até a empunhadura
  limb(-dir*11,-22,( -dir*11+handBack[0])/2,( -22+handBack[1])/2+9,handBack[0],handBack[1],7.5,armColor);
  // arma (vira sem ficar de cabeça para baixo)
  const reloadTilt=f.reloadT>0?Math.sin(reloadProgress(f)*Math.PI)*0.55:0;
  const swapLift=f.swapAnimT>0?Math.sin(clamp(f.swapAnimT/0.22,0,1)*Math.PI)*7:0;
  ctx.save();ctx.translate(gunX,gunY+swapLift);ctx.rotate(f.aim+reloadTilt*(Math.cos(f.aim)>=0?1:-1));
  if(Math.cos(f.aim)<0)ctx.scale(1,-1);
  drawGunShape(ctx,f.weapon,1.07);
  if(f.reloadT>0){
    const rp=reloadProgress(f),drop=Math.sin(clamp(rp*1.15,0,1)*Math.PI)*13;
    ctx.fillStyle="#22223e";rr(ctx,-1,7+drop,8,13,2);ctx.fill();
    ctx.fillStyle="#ffd76a";ctx.fillRect(1,9+drop,4,3);
  }
  if(f.muzzle>0){
    const mx=w.len*1.07+2;
    ctx.fillStyle="rgba(255,220,130,0.95)";
    ctx.beginPath();
    ctx.moveTo(mx,-7);ctx.lineTo(mx+23+Math.random()*13,0);ctx.lineTo(mx,7);ctx.lineTo(mx+6,0);
    ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,150,50,0.8)";
    ctx.beginPath();ctx.arc(mx+4,0,7,0,6.29);ctx.fill();
  }
  ctx.restore();
  // braço da frente até o apoio da arma + mãos
  limb(dir*11,-22,(dir*11+handFront[0])/2,(-22+handFront[1])/2+10,handFront[0],handFront[1],7.5,armColor);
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
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
    if(b.weapon==="rocket"){
      ctx.fillStyle="#e8ecf5";rr(ctx,-11,-4.5,20,9,4);ctx.fill();
      ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.moveTo(9,-4.5);ctx.lineTo(16,0);ctx.lineTo(9,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,170,60,0.9)";ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-20-Math.random()*8,0);ctx.lineTo(-11,3);ctx.closePath();ctx.fill();
    }else if(b.weapon==="grenade"){
      ctx.fillStyle="#2e4d14";ctx.beginPath();ctx.arc(0,0,7.5,0,6.29);ctx.fill();
      ctx.fillStyle="#9dff57";ctx.beginPath();ctx.arc(-2,-2,3,0,6.29);ctx.fill();
      ctx.strokeStyle="#9dff57";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,7.5,state.time*7,state.time*7+3.6);ctx.stroke();
    }else if(b.weapon==="plasma"){
      ctx.shadowColor="#c792ff";ctx.shadowBlur=16;
      ctx.fillStyle="#f3e8ff";ctx.beginPath();ctx.arc(0,0,7,0,6.29);ctx.fill();
      ctx.fillStyle="#c792ff";ctx.beginPath();ctx.ellipse(-6,0,11,5,0,0,6.29);ctx.fill();
    }else if(b.weapon==="energy"){
      ctx.shadowColor="#ff6ee7";ctx.shadowBlur=14;
      ctx.fillStyle="#ffd7fb";ctx.beginPath();ctx.ellipse(0,0,10,4.4,0,0,6.29);ctx.fill();
      ctx.fillStyle="#ff6ee7";ctx.beginPath();ctx.ellipse(-4,0,9,3,0,0,6.29);ctx.fill();
    }else if(b.weapon==="cryo"){
      ctx.shadowColor="#9be9ff";ctx.shadowBlur=12;
      ctx.fillStyle="#eaffff";ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-4,-4.5);ctx.lineTo(-8,0);ctx.lineTo(-4,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="#9be9ff";ctx.beginPath();ctx.ellipse(-9,0,8,2.8,0,0,6.29);ctx.fill();
    }else if(b.weapon==="rail"||b.weapon==="sniper"){
      ctx.shadowColor=b.color;ctx.shadowBlur=16;
      ctx.strokeStyle=b.weapon==="rail"?"rgba(125,243,255,0.55)":"rgba(163,255,215,0.5)";
      ctx.lineWidth=7;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-54,0);ctx.lineTo(4,0);ctx.stroke();
      ctx.strokeStyle="#eaffff";ctx.lineWidth=2.6;
      ctx.beginPath();ctx.moveTo(-54,0);ctx.lineTo(6,0);ctx.stroke();
    }else{
      ctx.strokeStyle=b.color;ctx.lineWidth=b.weapon==="shotgun"?3:3.6;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-17,0);ctx.lineTo(3,0);ctx.stroke();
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
  if(state.mode==="menu")return;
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

  // ---- arma atual / munição (topo direito)
  const wpW=compact?168:206, wpX=VW-pad-wpW;
  panel(wpX,top,wpW,barH);
  const w=WEAPONS[player.weapon],inv=player.inv[player.weapon]||{mag:0,reserve:0};
  ctx.save();ctx.translate(wpX+24,top+16);drawGunShape(ctx,player.weapon,0.58);ctx.restore();
  ctx.textAlign="left";ctx.fillStyle="#bffcff";
  fitFont(w.name.toUpperCase(),wpW-58,800,11);
  ctx.fillText(w.name.toUpperCase(),wpX+52,top+17);
  ctx.font="900 16px system-ui,sans-serif";ctx.fillStyle=inv.mag===0?"#ff7a7a":"#fff";
  const reserveTxt=inv.reserve===Infinity?"∞":inv.reserve;
  const ammoTxt=player.reloadT>0?`RECARREGANDO ${Math.round(reloadProgress(player)*100)}%`:`${inv.mag} / ${reserveTxt}`;
  ctx.fillText(ammoTxt,wpX+52,top+38);
  if(player.reloadT<=0&&!compact){
    const ammoW=ctx.measureText(ammoTxt).width;
    ctx.font="700 9.5px system-ui,sans-serif";ctx.fillStyle="#9d8fff";
    ctx.fillText("clip/reserva",wpX+52+ammoW+7,top+38);
  }
  if(player.reloadT>0){
    ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,wpX+10,top+barH-6,wpW-20,3.5,2);ctx.fill();
    ctx.fillStyle="#ffd76a";rr(ctx,wpX+10,top+barH-6,(wpW-20)*reloadProgress(player),3.5,2);ctx.fill();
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
  drawPlatforms();
  drawPortals();
  if(state.mode!=="menu")for(const p of state.pickups)drawPickup(p);
  // linha de mira discreta enquanto toca/segura para atirar
  if(state.mode==="playing"&&player.alive&&(aim.active||mouse.down||keys["j"]||keys["f"])){
    ctx.strokeStyle="rgba(125,243,255,0.30)";
    ctx.lineWidth=2/zoom+0.8;ctx.setLineDash([4,9]);
    ctx.beginPath();
    ctx.moveTo(player.x+Math.cos(player.aim)*56,player.y-10+Math.sin(player.aim)*56);
    ctx.lineTo(player.x+Math.cos(player.aim)*150,player.y-10+Math.sin(player.aim)*150);
    ctx.stroke();ctx.setLineDash([]);
  }
  if(state.mode!=="menu")for(const f of state.fighters)drawFighter(f);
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
  // arma voando até os cards + crosshair no ponto tocado
  for(const e of state.fx){
    if(e.kind!=="flyWeapon"||e.t<0)continue;
    const t=clamp(e.t/e.dur,0,1),ease=1-Math.pow(1-t,3);
    const x=lerp(e.sx,VW/2,ease),y=lerp(e.sy,VH-34,ease)-Math.sin(t*Math.PI)*54;
    ctx.save();ctx.translate(x,y);ctx.rotate((1-t)*-0.5);
    ctx.shadowColor=e.color;ctx.shadowBlur=16;
    drawGunShape(ctx,e.weapon,lerp(1.15,0.62,t));
    ctx.restore();
  }
  if(state.mode==="playing"&&player.alive&&(aim.active||(mouse.seen&&!touch.using))){
    const cx=aim.active?aim.x:mouse.x,cy=aim.active?aim.y:mouse.y;
    ctx.strokeStyle=aim.active?"rgba(255,179,92,0.95)":"rgba(125,243,255,0.8)";
    ctx.lineWidth=2.2;ctx.lineCap="round";
    ctx.beginPath();ctx.arc(cx,cy,13,0,6.29);ctx.stroke();
    for(const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]]){
      ctx.beginPath();
      ctx.moveTo(cx+dx*17,cy+dy*17);ctx.lineTo(cx+dx*24,cy+dy*24);
      ctx.stroke();
    }
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(cx,cy,2,0,6.29);ctx.fill();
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
  }else if(state.mode==="menu"){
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
  state,settings,WEAPONS,WEAPON_ORDER,WORLD,PLATFORMS,PORTALS,MATCH,
  startGame,pauseGame,resumeGame,damage,swapWeapon,selectWeapon,giveWeapon,ownedWeapons,
  jump,endMatch,tryShoot,nearestEnemy,teleportFighter,respawnPickup,startReload,reloadProgress,
  cameraZoom,setCamera,save,playerRank,totalAmmo,updateCards,touch,keys,aim,mouse,
  setControlScheme,resetLayout,openSettings,closeSettings,openLayoutEditor,closeLayoutEditor,
  controlsForScheme,applyControlSettings,refreshTouchUI,playerMoveInput,updateAimFromScreen,
  initAudio,audioStats,
  get layoutEditing(){return layoutEditing;},
  get settingsFrom(){return settingsFrom;},
  get audio(){return {ctx:AC?AC.state:null,musicSteps:audioStats.musicSteps,shots:audioStats.shots,
    musicGain:musicGain?musicGain.gain.value:0};},
  get player(){return player;},
  version:"0.3.0",
};
if(new URLSearchParams(location.search).get("autostart")==="1")startGame();

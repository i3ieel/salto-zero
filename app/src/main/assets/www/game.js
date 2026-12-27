"use strict";
/* SALTO ZERO v0.7.0 — arena shooter 2D original.
   HTML5 Canvas + JavaScript puro, sem dependências externas (offline).
   Todo o conteúdo (arte, nomes, mapa, sons) é original, desenhado/sintetizado em código. */

// ---------------------------------------------------------------- util
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const dist2=(ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
const $=id=>document.getElementById(id);
function angDiff(a,b){let d=a-b;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d;}

const canvas=$("game"); let ctx=canvas.getContext("2d"); const mainCtx=ctx;
let VW=1280, VH=720, DPR=1;
function resize(){
  DPR=settings.quality==="performance"?1:Math.min(window.devicePixelRatio||1,2);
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
// ---- personalização do personagem (v0.6) + elenco da folha (v0.7) ----
// IDs estáveis do manifest (assets/characters/manifest.json). O save antigo
// (v0.6) não tinha character/skin: a migração deriva de bodyType/primary
// sem mudar a chave do save nem apagar os campos antigos (cores/rastro/arma
// continuam valendo como tingimento).
const CHARACTER_IDS=["humano","humana","alienigena","robo","zumbi","mutante","ciborgue","ninja"];
const CHARACTER_LABELS={humano:"Humano (Soldado)",humana:"Humana (Soldada)",
  alienigena:"Alienígena (Invasor)",robo:"Robô (Android)",zumbi:"Zumbi (Infectado)",
  mutante:"Mutante (Aberração)",ciborgue:"Ciborgue (Cibernético)",ninja:"Ninja (Shadow)"};
const SKIN_IDS=["humano-vermelho","humano-verde","humano-azul","ciborgue-branco",
  "humano-dourado","armadura-vermelha","armadura-verde","armadura-azul",
  "armadura-branca","armadura-dourada"];
const SKIN_DEFS={
  "humano-vermelho":{character:"humano",label:"Humano Vermelho (base)",color:"#c1272d"},
  "humano-verde":{character:"humano",label:"Humano Verde",color:"#57c91e"},
  "humano-azul":{character:"humano",label:"Humano Azul",color:"#1e6fd9"},
  "ciborgue-branco":{character:"ciborgue",label:"Ciborgue Branco",color:"#e8ecf2"},
  "humano-dourado":{character:"humano",label:"Humano Dourado",color:"#d9a41e"},
  "armadura-vermelha":{character:"robo",label:"Armadura Vermelha",color:"#c1272d"},
  "armadura-verde":{character:"robo",label:"Armadura Verde",color:"#57c91e"},
  "armadura-azul":{character:"robo",label:"Armadura Azul",color:"#1e6fd9"},
  "armadura-branca":{character:"robo",label:"Armadura Branca",color:"#e8ecf2"},
  "armadura-dourada":{character:"robo",label:"Armadura Dourada",color:"#d9a41e"},
};
// Migração v0.6 -> v0.7 (manifest.customization.migrationFromV06)
const PRIMARY_TO_SKIN={"#e8323e":"humano-vermelho","#37e08b":"humano-verde",
  "#2ec4ff":"humano-azul","#f4f6ff":"ciborgue-branco","#ffd76a":"humano-dourado"};
const CUSTOM_COLORS=["#f4f6ff","#ff8a2a","#2ec4ff","#ff4d6d","#37e08b","#b26bff","#ffd76a","#ff6ee7","#2dd4bf","#9fb4c7","#334155","#e8323e","#0ea5b7","#f97316","#a3e635","#1e293b"];
const CUSTOM_OPTIONS={
  character:CHARACTER_IDS.map(id=>[id,CHARACTER_LABELS[id]]),
  skin:[["base","Skin base do personagem"]].concat(SKIN_IDS.map(id=>[id,SKIN_DEFS[id].label])),
  bodyType:[["m","Masculino"],["f","Feminino"]],
  helmet:[["padrao","Capacete padrão"],["aberto","Visor aberto"],["fechado","Capacete fechado"],["crista","Com crista"],["sem","Sem capacete"]],
  antenna:[["sem","Sem antena"],["curta","Antena curta"],["longa","Antena longa"],["dupla","Antena dupla"]],
  backpack:[["propulsor","Propulsor"],["mochila","Mochila"],["tanque","Tanque duplo"],["asa","Asas curtas"]],
  shoulders:[["padrao","Ombreiras"],["grandes","Ombreiras grandes"],["sem","Sem ombreiras"],["espinhos","Ombreiras angulares"]],
  gloves:[["padrao","Luvas padrão"],["claras","Luvas claras"],["escuras","Luvas escuras"]],
  boots:[["padrao","Botas padrão"],["altas","Botas altas"],["leves","Botas leves"]],
  belt:[["padrao","Cinto padrão"],["utilitario","Cinto utilitário"],["sem","Sem cinto"]],
  emblem:[["circulo","Emblema círculo"],["estrela","Emblema estrela"],["raio","Emblema raio"],["asa","Emblema asa"],["sem","Sem emblema"]],
  pattern:[["sem","Sem padrão"],["listras","Listras"],["camuflado","Camuflado"],["carbono","Carbono"],["raios","Raios de energia"]],
  trailShape:[["chama","Rastro chama"],["aneis","Rastro anéis"],["faiscas","Rastro faíscas"],["bolhas","Rastro bolhas"]],
  weaponPattern:[["sem","Arma lisa"],["listras","Arma listrada"],["camuflado","Arma camuflada"],["carbono","Arma carbono"],["neon","Arma neon"]],
};
const DEFAULT_CUSTOM={character:"humano",skin:"base",bodyType:"m",primary:"#f4f6ff",detail:"#ff8a2a",visor:"#12304a",lights:"#7df3ff",
  helmet:"padrao",antenna:"sem",backpack:"propulsor",shoulders:"padrao",gloves:"padrao",boots:"padrao",
  belt:"padrao",emblem:"circulo",pattern:"sem",trailColor:"#ffb35c",trailShape:"chama",
  weaponColor:"#ff8a2a",weaponPattern:"sem"};
function sanitizeCustom(c){
  const src=c||{};
  const out=Object.assign({},DEFAULT_CUSTOM,src);
  for(const k of Object.keys(CUSTOM_OPTIONS))
    if(!CUSTOM_OPTIONS[k].some(o=>o[0]===out[k]))out[k]=DEFAULT_CUSTOM[k];
  for(const k of ["primary","detail","visor","lights","trailColor","weaponColor"])
    if(!/^#[0-9a-fA-F]{6}$/.test(out[k]||""))out[k]=DEFAULT_CUSTOM[k];
  // --- migração segura do save v0.6 (sem character/skin salvos) ---
  if(!CHARACTER_IDS.includes(src.character)){
    // bodyType m->humano, f->humana (manifest); cor branca antiga era o
    // visual padrão da v0.5/v0.6, então o personagem segue o bodyType.
    out.character=out.bodyType==="f"?"humana":"humano";
  }
  if(!SKIN_IDS.includes(src.skin)&&src.skin!=="base"){
    const mapped=PRIMARY_TO_SKIN[String(out.primary).toLowerCase()];
    // Só aplica a skin migrada se ela for do personagem migrado; senão
    // fica a base dele (a cor antiga continua nos campos de tingimento).
    out.skin=(mapped&&SKIN_DEFS[mapped].character===out.character)?mapped:"base";
  }
  // Skin de outro personagem só vale trocando o personagem junto (a skin
  // é o modelo inteiro da folha); aqui, incoerência volta para a base.
  if(out.skin!=="base"&&SKIN_DEFS[out.skin].character!==out.character)out.skin="base";
  // bodyType acompanha humano/humana para o desenho vetorial de reserva.
  if(out.character==="humana")out.bodyType="f";
  else if(out.character==="humano")out.bodyType="m";
  return out;
}
// ---- modos de partida (v0.6) ----
const MODES=[
  {id:"arena",name:"Arena Livre",desc:"O clássico: 5 minutos, mais abates vence",icon:"⚔"},
  {id:"teams",name:"Equipe x Equipe",desc:"5 contra 5 · primeiro a 25 abates ou 5 min",icon:"👥"},
  {id:"core",name:"Capturar o Núcleo",desc:"Pegue o núcleo e leve à sua base · 3 pontos",icon:"◆"},
  {id:"defend",name:"Defender a Área",desc:"Fique na zona marcada e some 100 pontos",icon:"◎"},
  {id:"waves",name:"Sobrevivência",desc:"Você + 2 aliados contra ondas cada vez piores",icon:"🌊"},
];
const modeById=id=>MODES.find(m=>m.id===id)||MODES[0];
let settings={volume:80,mute:false,music:true,musicVolume:55,camera:"normal",
  btnSize:100,btnOpacity:55,controlScheme:"arrows",aimMode:"joystick",
  mapChoice:"aurora",lastMap:"aurora",modeChoice:"arena",
  quality:"quality",vibration:true,showFps:false,dmgNumbers:true,
  custom:Object.assign({},DEFAULT_CUSTOM),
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
settings.custom=sanitizeCustom(settings.custom);
if(!MODES.some(m=>m.id===settings.modeChoice))settings.modeChoice="arena";
if(!["quality","performance"].includes(settings.quality))settings.quality="quality";
if(typeof settings.vibration!=="boolean")settings.vibration=true;
if(typeof settings.showFps!=="boolean")settings.showFps=false;
if(typeof settings.dmgNumbers!=="boolean")settings.dmgNumbers=true;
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
  door(v,pan){noiseBurst(0.22,0.10*(v||1),900,0,{type:"bandpass",q:1.1,slideTo:1600,pan});
    tone(520,0.16,"sine",0.07*(v||1),880,0,null,pan);},
  airlock(v,pan){noiseBurst(0.55,0.20*(v||1),2400,0,{type:"highpass",slideTo:700,pan,attack:0.03});
    tone(300,0.4,"sine",0.08*(v||1),520,0.05,null,pan);},
  elevator(v,pan){tone(180,0.5,"triangle",0.08*(v||1),260,0,null,pan);
    noiseBurst(0.4,0.05*(v||1),600,0,{type:"bandpass",q:1,pan});},
  launch(v,pan){noiseBurst(0.4,0.22*(v||1),1400,0,{slideTo:3200,pan,attack:0.02});
    tone(240,0.38,"sawtooth",0.10*(v||1),980,0,null,pan);},
  panel(v,pan){tone(880,0.09,"triangle",0.12*(v||1));tone(1320,0.14,"triangle",0.12*(v||1),null,0.09);},
  alarm(){tone(740,0.18,"square",0.10,740);tone(740,0.18,"square",0.10,740,0.26);},
  core(){tone(660,0.14,"triangle",0.16);tone(990,0.2,"triangle",0.16,null,0.12);tone(1320,0.26,"triangle",0.14,null,0.26);},
  wave(){tone(392,0.22,"triangle",0.16);tone(523,0.22,"triangle",0.16,null,0.18);tone(784,0.34,"triangle",0.16,null,0.38);},
};
// Volume/pan pelo distância até o jogador (tiros dos bots longe soam longe)
function vibrate(pattern){
  if(settings.vibration&&navigator.vibrate){try{navigator.vibrate(pattern);}catch(e){}}
}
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
  if(["menu","splash","mapSelect","modeSelect","customize"].includes(state.mode))return base*0.55;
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
// Parede divisória (v0.7): retângulo sólido de verdade, centrado em x.
// Em mapas abertos ela desce do teto/plataforma de cima até 118px do piso,
// deixando um vão de passagem embaixo (divisória com cobertura, sem travar
// a locomoção). Na nave, as paredes fecham os cômodos e o vão é a porta.
const _W=(x,y,h,kind)=>({x:x-11,y,w:22,h,kind:kind||"bulkhead"});
const MAPS=[
{ id:"aurora", name:"Estação Aurora", desc:"A nave inteira: salas, portas automáticas e espaço lá fora",
  theme:{sky:["#0a0620","#1c0f4a","#120838","#05030f"],neb:["rgba(124,58,237,0.30)","rgba(14,165,233,0.18)"],
    planet:["#c4a6ff","#7c3aed","#2e1065"],plat:["#58469f","#3a2a78","#1c1145"],accent:"#7df3ff",prop:"planet"},
  // A nave inteira (v0.6) em formato de nave (v0.7): o próprio mapa é a
  // nave — casco em corte com proa à direita, motores na popa, cúpula da
  // ponte, quilha/aleta embaixo e asas solares. Salas x460..2940 com
  // paredes divisórias e portas planas que abrem para cima; câmaras de
  // descompressão nas laterais e gravidade baixa fora do casco.
  ship:{x:460,y:260,w:2480,h:1260,
    // contorno do casco (polígono em corte, desenhado atrás das salas)
    hull:[[400,430],[620,272],[1050,216],[2350,216],[2820,302],[3284,502],
      [3062,702],[2946,824],[2946,1480],[2620,1590],[2050,1638],[1350,1638],
      [760,1590],[454,1480],[400,1180],[400,700]],
    rooms:[
      {x:460,y:260,w:940,h:300,name:"PONTE DE COMANDO",kind:"bridge",tint:"rgba(56,120,220,0.13)"},
      {x:1400,y:260,w:900,h:300,name:"OBSERVATÓRIO",kind:"windows",tint:"rgba(14,165,233,0.10)"},
      {x:2300,y:260,w:640,h:300,name:"COMUNICAÇÕES",kind:"comms",tint:"rgba(167,139,250,0.12)"},
      {x:460,y:560,w:780,h:300,name:"ENFERMARIA",kind:"medbay",tint:"rgba(81,255,138,0.09)"},
      {x:1240,y:560,w:880,h:300,name:"CORREDOR CENTRAL",kind:"corridor",tint:"rgba(125,243,255,0.07)"},
      {x:2120,y:560,w:820,h:300,name:"ENGENHARIA · REATOR",kind:"engineering",tint:"rgba(255,138,42,0.11)"},
      {x:460,y:860,w:640,h:300,name:"CARGA",kind:"cargo",tint:"rgba(255,215,106,0.08)"},
      {x:1100,y:860,w:1000,h:300,name:"HANGAR",kind:"hangar",tint:"rgba(255,179,92,0.09)"},
      {x:2100,y:860,w:840,h:300,name:"OFICINA",kind:"workshop",tint:"rgba(45,212,191,0.09)"},
      {x:460,y:1160,w:780,h:300,name:"ARMAZÉM",kind:"cargo",tint:"rgba(255,215,106,0.07)"},
      {x:1240,y:1160,w:880,h:300,name:"DOCA DE CARGA",kind:"dock",tint:"rgba(125,243,255,0.07)"},
      {x:2120,y:1160,w:820,h:300,name:"SALA DE MÁQUINAS",kind:"engineering",tint:"rgba(255,110,80,0.10)"},
    ],
    doors:[
      {x:1400,y:560},{x:2300,y:560},
      {x:1240,y:860},{x:2120,y:860},
      {x:1100,y:1160},{x:2100,y:1160},
      {x:1240,y:1460},{x:2120,y:1460},
    ],
    airlocks:[{side:-1,y:1160},{side:1,y:1160}],
    elevators:[{x:965,yTop:590,yBottom:1430},{x:2365,yTop:590,yBottom:1430}],
  },
  structures:[
    {kind:"antenna",x:300,y:700,s:0.9},{kind:"antenna",x:3100,y:700,s:0.9,flip:-1},
    {kind:"solarWing",x:215,y:1050,s:1},{kind:"solarWing",x:3185,y:1050,s:1,flip:-1}],
  platforms:[
    {x:0,y:1580,w:430,h:120,ground:true},{x:2970,y:1580,w:430,h:120,ground:true},
    _P(760,252,1880),                       // teto do casco (fora da nave)
    _P(170,700,260),_P(2970,700,260),       // plataformas das antenas
    _P(60,1050,340),_P(3000,1050,340),      // asas solares
    _P(80,1160,380),_P(2940,1160,380),      // saídas das câmaras
    _P(1450,1620,500),                      // quilha de resgate sob a nave
    _P(460,1460,2480),                      // convés inferior
    _P(460,1160,490),_P(1130,1160,1200),_P(2510,1160,430),
    _P(460,860,490),_P(1130,860,1200),_P(2510,860,430),
    _P(460,560,490),_P(1130,560,1200),_P(2510,560,430),
    _P(700,400,420),_P(1500,400,420),_P(2280,400,420)],
  portals:[{x:1700,y:1428},{x:900,y:528},{x:1700,y:220},{x:250,y:1128},{x:3150,y:1128}],
  spawns:[{x:700,y:1370},{x:2700,y:1370},{x:1700,y:1370},{x:700,y:770},{x:2700,y:770},
    {x:1700,y:1070},{x:800,y:470},{x:2600,y:470},{x:1700,y:160},{x:600,y:1070},
    {x:2800,y:1070},{x:1700,y:770}],
  weaponPoints:[{x:700,y:1426},{x:1700,y:1426},{x:2700,y:1426},
    {x:700,y:1126},{x:1600,y:1126},{x:2700,y:1126},
    {x:700,y:826},{x:1700,y:826},{x:2700,y:826},
    {x:700,y:526},{x:1700,y:526},{x:2700,y:526},
    {x:900,y:366},{x:1700,y:366},{x:2500,y:366},{x:1700,y:218},
    {x:250,y:1126},{x:3150,y:1126}],
  supplyPoints:[{x:1000,y:1426},{x:2400,y:1426},{x:850,y:826},{x:2550,y:826},
    {x:850,y:526},{x:2550,y:526},{x:1400,y:1126},{x:2000,y:1126},
    {x:1200,y:218},{x:2200,y:218},{x:1700,y:366},{x:600,y:1126},{x:2800,y:1126}]},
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
  walls:[_W(800,964,78),_W(2780,964,78),_W(900,534,68),_W(2500,534,68)],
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
  walls:[_W(1770,1004,68,"building"),_W(870,584,68,"building"),_W(2630,584,68,"building")],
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
  walls:[_W(1550,1034,58,"rock"),_W(1700,634,58,"rock"),_W(1880,234,58,"rock")],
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
{ id:"gelo", name:"Lua de Gelo", desc:"Terraços congelados sob aurora boreal, chão escorregadio",
  theme:{sky:["#04121f","#0a2c44","#0d3a52","#030b14"],neb:["rgba(81,255,190,0.22)","rgba(56,200,255,0.20)"],
    planet:["#eaffff","#7dd3fc","#0c4a6e"],plat:["#7fb6cc","#4a7d99","#1d3d52"],accent:"#a5f3fc",prop:"ice"},
  structures:[{kind:"iceSpikes",x:700,y:1390,s:1},{kind:"iceSpikes",x:2700,y:1390,s:1,flip:-1},
    {kind:"researchDome",x:1700,y:1150,s:1},{kind:"auroraPost",x:1050,y:900,s:0.9},
    {kind:"auroraPost",x:2400,y:650,s:0.9,flip:-1}],
  platforms:[_G(),
    _P(80,1390,700),_P(1150,1390,1100),_P(2620,1390,700),
    _P(420,1170,620),_P(1390,1170,620),_P(2360,1170,620),
    _P(120,950,560),_P(1020,950,560),_P(1920,950,560),_P(2820,950,460),
    _P(560,730,620),_P(1490,730,620),_P(2420,730,520),
    _P(240,520,560),_P(1140,520,560),_P(2040,520,560),_P(2880,520,360),
    _P(760,320,560),_P(1760,320,560),_P(1260,170,880)],
  walls:[_W(1700,974,78,"ice"),_W(1800,544,68,"ice"),_W(1580,344,58,"ice")],
  portals:[{x:240,y:1548},{x:3160,y:1548},{x:520,y:488},{x:3000,y:488},{x:1700,y:698}]},
{ id:"deserto", name:"Colônia do Deserto", desc:"Dunas, domos da colônia e pirâmide de plataformas",
  theme:{sky:["#2a1408","#5c2e10","#7a3d16","#1c0d05"],neb:["rgba(255,170,60,0.22)","rgba(255,110,60,0.16)"],
    planet:["#ffe9c9","#f59e0b","#78350f"],plat:["#b07a45","#7d5228","#3d2712"],accent:"#ffd76a",prop:"desert"},
  structures:[{kind:"dune",x:600,y:1580,s:1.2},{kind:"dune",x:2800,y:1580,s:1.2,flip:-1},
    {kind:"colonyDome",x:900,y:1390,s:1},{kind:"colonyDome",x:2500,y:1390,s:1,flip:-1},
    {kind:"cactus",x:1450,y:1170,s:1},{kind:"solarFarm",x:1950,y:950,s:0.9}],
  platforms:[_G(),
    _P(100,1400,620),_P(2680,1400,620),_P(1240,1400,920),
    _P(420,1190,620),_P(1390,1190,620),_P(2360,1190,620),
    _P(700,980,620),_P(1680,980,620),_P(2500,980,460),
    _P(980,770,620),_P(1900,770,520),_P(300,770,460),
    _P(1240,560,920),_P(420,560,460),_P(2520,560,460),
    _P(1460,360,480),_P(760,360,420),_P(2220,360,420),_P(1520,190,360)],
  walls:[_W(1700,1004,68,"adobe"),_W(1290,584,68,"adobe"),_W(1700,384,58,"adobe")],
  portals:[{x:260,y:1548},{x:3140,y:1548},{x:650,y:528},{x:2750,y:528},{x:1700,y:528}]},
{ id:"submersa", name:"Estação Submersa", desc:"Bolhas, corais e flutuação suave no fundo do oceano",
  theme:{sky:["#02141f","#06334a","#084a63","#010a12"],neb:["rgba(45,212,191,0.20)","rgba(56,200,255,0.18)"],
    planet:["#c9f7ff","#0ea5b7","#083344"],plat:["#2c6a7a","#1b4757","#0b2733"],accent:"#2dd4bf",prop:"underwater"},
  structures:[{kind:"coral",x:650,y:1580,s:1.1},{kind:"coral",x:2750,y:1580,s:1.1,flip:-1},
    {kind:"submarine",x:1700,y:420,s:1},{kind:"bubbleVent",x:1100,y:1390,s:1},
    {kind:"bubbleVent",x:2300,y:1390,s:1},{kind:"kelp",x:1550,y:1580,s:1}],
  platforms:[_G(),
    _P(120,1400,560),_P(1080,1400,560),_P(2080,1400,560),_P(2880,1400,420),
    _P(520,1190,520),_P(1420,1190,560),_P(2360,1190,520),
    _P(160,980,520),_P(1020,980,520),_P(1920,980,520),_P(2820,980,440),
    _P(600,770,560),_P(1520,770,560),_P(2400,770,520),
    _P(260,560,520),_P(1160,560,520),_P(2060,560,520),_P(2900,560,360),
    _P(780,350,520),_P(1780,350,520),_P(1280,180,840)],
  walls:[_W(1700,1004,68),_W(1800,584,68),_W(1580,374,68)],
  portals:[{x:240,y:1548},{x:3160,y:1548},{x:520,y:528},{x:3000,y:528},{x:1700,y:738}]},
{ id:"cidade", name:"Cidade Abandonada", desc:"Telhados em ruínas de outro planeta, chuva e névoa",
  theme:{sky:["#0d1220","#1d2a3d","#2a3648","#070a12"],neb:["rgba(148,180,220,0.18)","rgba(255,150,80,0.12)"],
    planet:["#dbeafe","#64748b","#1e293b"],plat:["#5b6b82","#3a465c","#1a2233"],accent:"#fbbf24",prop:"ruin"},
  structures:[{kind:"ruinBuilding",x:500,y:1580,s:1.15},{kind:"ruinBuilding",x:2900,y:1580,s:1.15,flip:-1},
    {kind:"ruinBuilding",x:1700,y:1580,s:0.9},{kind:"brokenSign",x:1050,y:980,s:0.9},
    {kind:"wreck",x:2350,y:1170,s:0.95}],
  platforms:[_G(),
    _P(60,1410,520),_P(900,1410,420),_P(1620,1410,520),_P(2460,1410,420),_P(3060,1410,300),
    _P(380,1200,480),_P(1220,1200,560),_P(2140,1200,480),_P(2900,1200,400),
    _P(120,990,520),_P(980,990,420),_P(1760,990,520),_P(2680,990,520),
    _P(560,780,560),_P(1480,780,440),_P(2320,780,560),
    _P(240,570,460),_P(1060,570,560),_P(1980,570,460),_P(2820,570,420),
    _P(740,360,520),_P(1680,360,560),_P(1240,190,420),_P(2140,190,420)],
  walls:[_W(1500,1014,68,"ruin"),_W(1700,594,68,"ruin"),_W(1340,384,68,"ruin")],
  portals:[{x:220,y:1548},{x:3180,y:1548},{x:470,y:538},{x:3000,y:538},{x:1700,y:748}]},
];
// Mapas novos: spawns e pontos de itens derivados das plataformas (sempre alcançáveis).
for(const m of MAPS){
  const plats=m.platforms.filter(p=>!p.ground);
  if(!m.spawns)m.spawns=plats.filter((_,i)=>i%2===0).slice(0,12)
    .map(p=>({x:p.x+p.w/2,y:p.y-90}));
  if(!m.weaponPoints)m.weaponPoints=plats.map(p=>({x:p.x+p.w/2,y:p.y-34}));
  if(!m.supplyPoints)m.supplyPoints=plats.filter((_,i)=>i%2===1)
    .map(p=>({x:p.x+p.w*0.28,y:p.y-34}))
    .concat([{x:900,y:1546},{x:2500,y:1546}]);
}
let currentMap=MAPS[0];
let PLATFORMS=currentMap.platforms, PORTALS=currentMap.portals, SPAWNS=currentMap.spawns;
let WEAPON_POINTS=currentMap.weaponPoints, SUPPLY_POINTS=currentMap.supplyPoints;
let SHIP=currentMap.ship||null;
function mapById(id){return MAPS.find(m=>m.id===id)||MAPS[0];}
function loadMap(id){
  currentMap=mapById(id);
  PLATFORMS=currentMap.platforms;PORTALS=currentMap.portals;SPAWNS=currentMap.spawns;
  WEAPON_POINTS=currentMap.weaponPoints;SUPPLY_POINTS=currentMap.supplyPoints;
  SHIP=currentMap.ship||null;
  settings.lastMap=currentMap.id;
  return currentMap;
}
if(!MAPS.some(m=>m.id===settings.lastMap))settings.lastMap="aurora";
if(settings.mapChoice!=="random"&&!MAPS.some(m=>m.id===settings.mapChoice))settings.mapChoice=settings.lastMap;
loadMap(settings.lastMap);

// ---------------------------------------------------------------- paredes / portas (v0.7)
// Sistema de sólidos: paredes divisórias dos cômodos (e divisórias temáticas
// nos mapas abertos) + o retângulo dinâmico de cada porta. Colisão real para
// lutadores e projéteis, linha de visão para os bots e cobertura contra
// explosões. As paredes estáticas ficam num índice espacial (grade de
// 256px) para a consulta ser barata mesmo com muitos projéteis.
const DOOR_H=118, DOOR_W=46;
function shipWalls(ship){
  const walls=[];
  // divisórias entre cômodos: parede do teto da sala até o topo da porta
  for(const d of ship.doors)
    walls.push({x:d.x-11,y:d.y-300,w:22,h:300-DOOR_H,kind:"ship"});
  // casco lateral esquerdo/direito, com o vão das câmaras de descompressão
  // (porta em y=1160) aberto; o resto é casco sólido de verdade.
  for(const sx of [ship.x,ship.x+ship.w]){
    walls.push({x:sx-11,y:ship.y,w:22,h:1042-ship.y,kind:"hull"});
    walls.push({x:sx-11,y:1160,w:22,h:1520-1160,kind:"hull"});
  }
  // fundo do casco (quilha interna)
  walls.push({x:ship.x,y:1520,w:ship.w,h:24,kind:"hull"});
  return walls;
}
function mapWalls(map){
  const walls=(map.walls||[]).map(w=>Object.assign({},w));
  if(map.ship)walls.push(...shipWalls(map.ship));
  return walls;
}
const WALL_CELL=256;
function buildWallIndex(walls){
  const index=new Map();
  for(const w of walls){
    const cx0=Math.floor(w.x/WALL_CELL),cx1=Math.floor((w.x+w.w)/WALL_CELL);
    const cy0=Math.floor(w.y/WALL_CELL),cy1=Math.floor((w.y+w.h)/WALL_CELL);
    for(let cx=cx0;cx<=cx1;cx++)for(let cy=cy0;cy<=cy1;cy++){
      const key=cx+":"+cy;
      if(!index.has(key))index.set(key,[]);
      index.get(key).push(w);
    }
  }
  return index;
}
// Chama fn(retângulo) para cada sólido perto da área; para se fn devolver true.
function solidsEachNear(x,y,w,h,fn){
  const index=state.wallIndex;
  if(index){
    const seen=new Set();
    const cx0=Math.floor(x/WALL_CELL),cx1=Math.floor((x+w)/WALL_CELL);
    const cy0=Math.floor(y/WALL_CELL),cy1=Math.floor((y+h)/WALL_CELL);
    for(let cx=cx0;cx<=cx1;cx++)for(let cy=cy0;cy<=cy1;cy++){
      const cell=index.get(cx+":"+cy);
      if(!cell)continue;
      for(const r of cell){
        if(seen.has(r))continue;
        seen.add(r);
        if(fn(r))return true;
      }
    }
  }
  for(const d of state.doors){
    const r=doorSolidRect(d);
    if(r&&fn(r))return true;
  }
  return false;
}
// Retângulo sólido atual da porta: a lâmina recolhe para cima, então o
// sólido é a parte ainda fechada do vão (do topo até a borda inferior).
function doorSolidRect(d){
  const closedH=d.h*(1-d.open);
  if(closedH<=2)return null;
  return {x:d.x-DOOR_W/2,y:d.y-d.h,w:DOOR_W,h:closedH,kind:"door",door:d};
}
function segmentIntersectsRect(x1,y1,x2,y2,r){
  // método das lajes (slab): segmento x retângulo alinhado aos eixos
  let t0=0,t1=1;
  const dx=x2-x1,dy=y2-y1;
  if(Math.abs(dx)<1e-9){ if(x1<r.x||x1>r.x+r.w)return false; }
  else{
    let ta=(r.x-x1)/dx,tb=(r.x+r.w-x1)/dx;
    if(ta>tb)[ta,tb]=[tb,ta];
    t0=Math.max(t0,ta);t1=Math.min(t1,tb);
    if(t0>t1)return false;
  }
  if(Math.abs(dy)<1e-9){ if(y1<r.y||y1>r.y+r.h)return false; }
  else{
    let ta=(r.y-y1)/dy,tb=(r.y+r.h-y1)/dy;
    if(ta>tb)[ta,tb]=[tb,ta];
    t0=Math.max(t0,ta);t1=Math.min(t1,tb);
    if(t0>t1)return false;
  }
  return true;
}
// Visão livre entre dois pontos (paredes e portas fechadas bloqueiam).
function lineOfSight(x1,y1,x2,y2){
  const x=Math.min(x1,x2)-4,y=Math.min(y1,y2)-4;
  const w=Math.abs(x2-x1)+8,h=Math.abs(y2-y1)+8;
  return !solidsEachNear(x,y,w,h,r=>segmentIntersectsRect(x1,y1,x2,y2,r));
}
// Resolve a colisão do lutador com paredes/portas sem prender: empurra para
// fora pelo eixo certo (pouso no topo, batida no teto ou desvio lateral
// pelo lado de onde ele veio). Devolve true se pousou sobre um sólido.
function resolveFighterSolids(f){
  let landed=false;
  for(let iter=0;iter<2;iter++){
    let resolved=false;
    solidsEachNear(f.x-f.w/2-4,f.y-f.h/2-4,f.w+8,f.h+8,r=>{
      const left=f.x-f.w/2,right=f.x+f.w/2,top=f.y-f.h/2,bottom=f.y+f.h/2;
      if(right<=r.x||left>=r.x+r.w||bottom<=r.y||top>=r.y+r.h)return false;
      const prevBottom=f.prevY+f.h/2,prevTop=f.prevY-f.h/2;
      if(f.vy>=0&&prevBottom<=r.y+10){
        f.y=r.y-f.h/2;f.vy=0;landed=true;resolved=true; // pousou no topo
      }else if(f.vy<0&&prevTop>=r.y+r.h-10){
        f.y=r.y+r.h+f.h/2;f.vy=Math.max(f.vy,0);resolved=true; // teto
      }else{
        // lateral: sai pelo lado de onde veio (nunca atravessa nem prende)
        const fromLeft=f.prevX<=r.x+r.w/2;
        f.x=fromLeft?r.x-f.w/2:r.x+r.w+f.w/2;
        if(Math.sign(f.vx)===(fromLeft?1:-1))f.vx=0;
        resolved=true;
      }
      return false;
    });
    if(!resolved)break;
  }
  return landed;
}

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
// Bots com personalidade (v0.6): nome, visual próprio e estilo de jogo.
// aggression: persegue; heal: busca cura cedo; accuracy: precisão;
// portal: usa portais; strafe: troca de lado; weaponPref: armas favoritas.
const ROSTER=[
  {name:"Você",   type:"human", body:"#f4f6ff",accent:"#ff8a2a",visor:"#12304a",isPlayer:true},
  {name:"Vex",    type:"human", body:"#2ec4ff",accent:"#0b5f8a",visor:"#062a3d",
   personality:{label:"Agressivo",aggression:1.35,heal:0.25,accuracy:0.8,portal:0.5,strafe:1.4,weaponPref:["shotgun","smg","energy"]},
   look:{character:"humano",skin:"humano-azul",bodyType:"m",primary:"#2ec4ff",detail:"#0b5f8a",visor:"#062a3d",lights:"#bffcff",helmet:"crista",antenna:"curta",backpack:"propulsor",shoulders:"grandes",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"raio",pattern:"listras",trailColor:"#2ec4ff",trailShape:"faiscas",weaponColor:"#2ec4ff",weaponPattern:"neon"}},
  {name:"Rubi",   type:"human", body:"#ff4d6d",accent:"#8a1030",visor:"#3d0616",
   personality:{label:"Precisa",aggression:0.85,heal:0.6,accuracy:0.97,portal:0.35,strafe:0.7,weaponPref:["sniper","rail","rifle"]},
   look:{character:"humana",skin:"base",bodyType:"f",primary:"#ff4d6d",detail:"#8a1030",visor:"#3d0616",lights:"#ffd7e0",helmet:"padrao",antenna:"sem",backpack:"asa",shoulders:"padrao",gloves:"claras",boots:"leves",belt:"padrao",emblem:"estrela",pattern:"raios",trailColor:"#ff4d6d",trailShape:"aneis",weaponColor:"#ff4d6d",weaponPattern:"listras"}},
  {name:"Toro",   type:"robot", body:"#9fb4c7",accent:"#ffb020",visor:"#ffcf3f",
   personality:{label:"Tanque",aggression:1.1,heal:0.35,accuracy:0.68,portal:0.2,strafe:0.5,weaponPref:["heavy","rocket","grenade"]},
   look:{character:"robo",skin:"armadura-branca",bodyType:"m",primary:"#9fb4c7",detail:"#ffb020",visor:"#ffcf3f",lights:"#ffb020",helmet:"fechado",antenna:"dupla",backpack:"tanque",shoulders:"grandes",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"circulo",pattern:"carbono",trailColor:"#ffb020",trailShape:"chama",weaponColor:"#ffb020",weaponPattern:"carbono"}},
  {name:"Nilo",   type:"human", body:"#37e08b",accent:"#0c6b3c",visor:"#063d22",
   personality:{label:"Sobrevivente",aggression:0.7,heal:1.0,accuracy:0.78,portal:0.65,strafe:1.0,weaponPref:["rifle","cryo","plasma"]},
   look:{character:"humano",skin:"humano-verde",bodyType:"m",primary:"#37e08b",detail:"#0c6b3c",visor:"#063d22",lights:"#d1ffe2",helmet:"aberto",antenna:"sem",backpack:"mochila",shoulders:"sem",gloves:"padrao",boots:"padrao",belt:"utilitario",emblem:"asa",pattern:"camuflado",trailColor:"#37e08b",trailShape:"bolhas",weaponColor:"#37e08b",weaponPattern:"camuflado"}},
  {name:"Zora",   type:"alien", body:"#b26bff",accent:"#5b21b6",visor:"#1e063d",
   personality:{label:"Teleportadora",aggression:0.95,heal:0.5,accuracy:0.85,portal:1.0,strafe:1.7,weaponPref:["plasma","energy","rail"]},
   look:{character:"alienigena",skin:"base",bodyType:"f",primary:"#b26bff",detail:"#5b21b6",visor:"#1e063d",lights:"#e9d5ff",helmet:"sem",antenna:"longa",backpack:"asa",shoulders:"espinhos",gloves:"claras",boots:"leves",belt:"sem",emblem:"estrela",pattern:"raios",trailColor:"#b26bff",trailShape:"aneis",weaponColor:"#b26bff",weaponPattern:"neon"}},
  // Elenco completo da folha (v0.7): os outros 4 personagens entram como
  // bots com personalidade própria, sem tirar os 5 que já existiam.
  {name:"Necro",  type:"human", body:"#8a7a68",accent:"#5c4a38",visor:"#2b1d12",
   personality:{label:"Implacável",aggression:1.25,heal:0.15,accuracy:0.62,portal:0.25,strafe:0.8,weaponPref:["shotgun","heavy","grenade"]},
   look:{character:"zumbi",skin:"base",bodyType:"m",primary:"#8a7a68",detail:"#5c4a38",visor:"#2b1d12",lights:"#c9b896",helmet:"sem",antenna:"sem",backpack:"mochila",shoulders:"sem",gloves:"escuras",boots:"padrao",belt:"sem",emblem:"sem",pattern:"camuflado",trailColor:"#a3e635",trailShape:"bolhas",weaponColor:"#8a7a68",weaponPattern:"camuflado"}},
  {name:"Karg",   type:"alien", body:"#7b3fd4",accent:"#3b1470",visor:"#ff5c5c",
   personality:{label:"Brutal",aggression:1.3,heal:0.3,accuracy:0.6,portal:0.15,strafe:0.6,weaponPref:["heavy","rocket","shotgun"]},
   look:{character:"mutante",skin:"base",bodyType:"m",primary:"#7b3fd4",detail:"#3b1470",visor:"#ff5c5c",lights:"#ff8a5c",helmet:"sem",antenna:"sem",backpack:"tanque",shoulders:"espinhos",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"raio",pattern:"raios",trailColor:"#b26bff",trailShape:"chama",weaponColor:"#7b3fd4",weaponPattern:"neon"}},
  {name:"Vera",   type:"human", body:"#e8ecf2",accent:"#c1272d",visor:"#ff3b3b",
   personality:{label:"Calculista",aggression:0.9,heal:0.55,accuracy:0.95,portal:0.45,strafe:1.1,weaponPref:["rail","sniper","energy"]},
   look:{character:"ciborgue",skin:"ciborgue-branco",bodyType:"f",primary:"#e8ecf2",detail:"#c1272d",visor:"#ff3b3b",lights:"#ffb3b3",helmet:"aberto",antenna:"curta",backpack:"propulsor",shoulders:"padrao",gloves:"claras",boots:"leves",belt:"utilitario",emblem:"circulo",pattern:"carbono",trailColor:"#ff5c5c",trailShape:"faiscas",weaponColor:"#e8323e",weaponPattern:"carbono"}},
  {name:"Sombra", type:"human", body:"#3b2a6e",accent:"#17102e",visor:"#c4b5fd",
   personality:{label:"Furtiva",aggression:1.15,heal:0.45,accuracy:0.88,portal:0.9,strafe:1.8,weaponPref:["smg","energy","plasma"]},
   look:{character:"ninja",skin:"base",bodyType:"f",primary:"#3b2a6e",detail:"#17102e",visor:"#c4b5fd",lights:"#a78bfa",helmet:"fechado",antenna:"sem",backpack:"asa",shoulders:"sem",gloves:"escuras",boots:"leves",belt:"padrao",emblem:"estrela",pattern:"sem",trailColor:"#7c3aed",trailShape:"aneis",weaponColor:"#7c3aed",weaponPattern:"neon"}},
];
function makeFighter(def,i){
  const look=sanitizeCustom(def.isPlayer?settings.custom:(def.look||DEFAULT_CUSTOM));
  return {
    idx:i,name:def.name,type:def.type,look,personality:def.personality||null,
    character:look.character,skin:look.skin,
    body:look.primary,accent:look.detail,visor:look.visor,team:null,dmgMul:1,speedMul:1,
    auraShieldT:0,auraHealT:0,auraHitT:0,auraHitX:0,auraHitY:0,zonePts:0,padCd:0,prevX:0,prevY:0,
    gravityZone:"normal",inShip:true,trailT:0,
    isPlayer:!!def.isPlayer,
    x:0,y:0,vx:0,vy:0,w:36,h:64,
    hp:100,shield:0,alive:true,respawnT:0,
    kills:0,deaths:0,
    facing:1,aim:0,onGround:false,jumps:0,runPhase:0,
    weapon:"pistol",
    inv:{pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity,dur:100}},
    cooldown:0,reloadT:0,muzzle:0,hurtFlash:0,deadT:0,recoilT:0,slowT:0,portalCd:0,
    aiTarget:null,shootAnimT:0,portalAnimT:0,spawnAnimT:0,aimPitch:0,flinchT:0,shieldRegenT:0,spawnProtectT:0,reloadDur:0,pickupAnimT:0,shieldAnimT:0,healAnimT:0,shieldHitT:0,landT:0,swapAnimT:0,coyoteT:0,jumpBufferT:0,wasGround:false,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,skill:rand(0.72,0.92),stuckT:0,lastX:0,reactT:0,burstT:rand(0.4,1),pauseT:0,retargetT:rand(0.5,1.4)},
  };
}


// ---------------------------------------------------------------- sprites da folha do Gabriel (v0.7)
// Atlas único (assets/characters/): 8 personagens exatamente como nos
// modelos aprovados, 10 skins, retratos, armas de perfil e itens.
// Carregamento assíncrono e tolerante a falha: se atlas/máscara/manifest
// não carregarem (arquivo faltando, file:// sem fetch etc.), o jogo abre
// igual com o desenho vetorial de reserva — nunca tela travada.
// Só atlas + máscara + manifest entram no APK; contact-sheet/build/README
// ficam fora do pacote (tools/copy-game.sh).
const SPRITE_BASE="assets/characters/";
const SPRITE_BODY_SCALE=1.09; // mesmo FIGHTER_BODY_SCALE do desenho
const WEAPON_SHEET={pistol:"arma/pistola-01",smg:"arma/smg-01",rifle:"arma/rifle-01",
  shotgun:"arma/espingarda-01",sniper:"arma/sniper-01",heavy:"arma/rifle-05",
  grenade:"arma/rifle-04",rocket:"arma/rifle-08",energy:"arma/rifle-energia",
  rail:"arma/rifle-07",plasma:"arma/rifle-06",cryo:"arma/rifle-03"};
const WEAPON_SHEET_H={pistol:15,smg:16,rifle:18,shotgun:17,sniper:17,heavy:19,
  grenade:18,rocket:19,energy:17,rail:18,plasma:18,cryo:17};
// A humana e o ciborgue só têm o modelo grande (hero) na folha, com a arma
// desenhada no corpo. No gameplay usamos hero-transform (bob/inclinação/
// squash) sobre uma cópia com a arma do corpo apagada, para a arma da mira
// 360° nunca duplicar. Na personalização o hero original aparece intacto.
const HERO_WEAPON_ERASE={
  humana:[[84,50],[129,50],[129,72],[104,72],[104,100],[94,100],[92,84],[86,66]],
  ciborgue:[[34,74],[58,66],[113,124],[113,146],[84,146],[44,98],[34,92]],
};
const spriteAssets={status:"idle",manifest:null,atlas:null,mask:null,error:null,promise:null};
const spriteTintCache=new Map(),spriteRecolorCache=new Map(),
      spriteCleanCache=new Map(),spriteWeaponCache=new Map();
function spriteReady(){return spriteAssets.status==="ready"&&!!spriteAssets.manifest;}
function spriteFrame(id){return spriteReady()?spriteAssets.manifest.frames[id]||null:null;}
function characterOf(f){
  const id=f&&(f.look&&f.look.character||f.character);
  return CHARACTER_IDS.includes(id)?id:"humano";
}
function skinOf(f){
  const id=f&&(f.look&&f.look.skin||f.skin);
  return SKIN_IDS.includes(id)&&SKIN_DEFS[id].character===characterOf(f)?id:"base";
}
function installCharacterSpriteData(manifest,atlas,mask){
  try{
    if(!manifest||!manifest.frames||!manifest.characters)throw new Error("manifest inválido");
    const ids=Object.keys(manifest.frames);
    if(ids.length<100)throw new Error("manifest incompleto ("+ids.length+" quadros)");
    for(const cid of CHARACTER_IDS)
      if(!manifest.frames[cid+"/hero"]||!manifest.characters[cid])
        throw new Error("personagem faltando no atlas: "+cid);
    spriteAssets.manifest=manifest;spriteAssets.atlas=atlas;spriteAssets.mask=mask||null;
    spriteAssets.status="ready";spriteAssets.error=null;
    spriteTintCache.clear();spriteRecolorCache.clear();
    spriteCleanCache.clear();spriteWeaponCache.clear();
    if(typeof registerCharacterSpriteProvider==="function")
      registerCharacterSpriteProvider(spriteProvider);
    return true;
  }catch(e){
    spriteAssets.status="failed";spriteAssets.error=String(e&&e.message||e);
    return false;
  }
}
function loadCharacterSprites(){
  if(spriteAssets.promise)return spriteAssets.promise;
  spriteAssets.status="loading";
  const fail=e=>{ // reserva vetorial: o jogo continua sem os sprites
    spriteAssets.status="failed";spriteAssets.error=String(e&&e.message||e);
    return false;
  };
  if(typeof Image==="undefined"||typeof fetch==="undefined"){
    spriteAssets.promise=Promise.resolve(fail(new Error("sem Image/fetch neste ambiente")));
    return spriteAssets.promise;
  }
  const loadImg=src=>new Promise((resolve,reject)=>{
    const img=new Image();
    const timer=setTimeout(()=>reject(new Error("timeout carregando "+src)),9000);
    img.onload=()=>{clearTimeout(timer);
      if(img.decode)img.decode().then(()=>resolve(img),()=>resolve(img));
      else resolve(img);};
    img.onerror=()=>{clearTimeout(timer);reject(new Error("falha ao carregar "+src));};
    img.src=src;
  });
  const v="?v=0.7.0";
  spriteAssets.promise=Promise.all([
    fetch(SPRITE_BASE+"manifest.json"+v).then(r=>{
      if(!r.ok)throw new Error("manifest HTTP "+r.status);return r.json();}),
    loadImg(SPRITE_BASE+"characters-atlas.png"+v),
    loadImg(SPRITE_BASE+"characters-mask.png"+v).catch(()=>null), // máscara é bônus (aura)
  ]).then(([manifest,atlas,mask])=>installCharacterSpriteData(manifest,atlas,mask))
    .catch(fail);
  return spriteAssets.promise;
}
// ---- seleção de ação/quadro (ping-pong + bob nos ciclos curtos) ----
function pingPongSeq(n){
  if(n<=2||n>3)return Array.from({length:n},(_,i)=>i); // ciclo longo: loop normal
  const seq=[];for(let i=0;i<n;i++)seq.push(i);
  for(let i=n-2;i>=1;i--)seq.push(i);
  return seq;
}
function spriteAnimState(f){
  const character=characterOf(f),skin=skinOf(f);
  const speed=Math.abs(f.vx||0);
  let action;
  if(!f.alive)action="morrendo";
  else if(f.pickupAnimT>0&&f.onGround)action="agachando";       // coletar
  else if(!f.onGround)action="pulando";                          // pulo/propulsor
  else if(f.landT>0.09)action="agachando";                       // pouso (agacha)
  else if(speed>240)action="correndo";
  else if(speed>30)action="andando";
  else action="parado";
  const chDef=spriteReady()?spriteAssets.manifest.characters[character]:null;
  const anim=chDef&&chDef.animations[action];
  const heroTransform=!anim||anim.frames[0]===character+"/hero";
  let frameId=character+"/hero",index=0;
  if(anim){
    const frames=anim.frames,n=frames.length;
    if(action==="morrendo"){
      index=Math.min(n-1,Math.floor((f.deadT||0)*anim.fps));
    }else if(action==="pulando"){
      const t=clamp(((f.vy||0)+700)/1400,0,1); // subindo -> ápice -> caindo
      index=Math.min(n-1,Math.floor(t*n));
    }else if(action==="andando"||action==="correndo"){
      const seq=pingPongSeq(n);
      const phase=((f.runPhase||0)*f.facing)/(Math.PI*2);
      const pos=((phase%1)+1)%1;
      index=seq[Math.floor(pos*seq.length)%seq.length];
    }else{
      const seq=pingPongSeq(n);
      const t=state.time*anim.fps+(f.idx||0)*1.7;
      index=seq[Math.floor(t)%seq.length];
    }
    frameId=frames[index];
  }
  const frame=spriteFrame(frameId);
  // bob/squash/inclinação: ciclos curtos e hero-transform nunca estáticos
  let bob=0,squashX=1,squashY=1;
  const runPh=f.runPhase||0;
  if(action==="parado")bob=Math.sin(state.time*2.2+(f.idx||0))*1.15;
  else if(action==="andando")bob=Math.abs(Math.sin(runPh))*1.7;
  else if(action==="correndo")bob=Math.abs(Math.sin(runPh))*2.5;
  else if(action==="agachando")bob=Math.sin(state.time*5+(f.idx||0))*0.7;
  if(heroTransform){
    if(action==="correndo"||action==="andando"){
      bob=Math.abs(Math.sin(runPh))*(action==="correndo"?3.4:2.4);
      squashY=1+Math.sin(runPh*2)*0.035;squashX=1-Math.sin(runPh*2)*0.028;
    }else if(action==="pulando"){
      const rising=(f.vy||0)<-120;
      squashY=rising?1.07:0.98;squashX=rising?0.94:1.02;
    }else if(action==="agachando"){squashY=0.86;squashX=1.07;}
    else if(action==="parado"){squashY=1+Math.sin(state.time*2.2+(f.idx||0))*0.012;}
  }
  let lean=f.facing*clamp(f.aimPitch||0,-1.15,1.15)*0.15;
  if(action==="correndo")lean+=f.facing*0.07;
  else if(action==="andando")lean+=f.facing*0.04;
  if(f.flinchT>0)lean-=f.facing*Math.sin(clamp(f.flinchT/0.18,0,1)*Math.PI)*0.10;
  if(action==="morrendo"){
    const t=clamp((f.deadT||0)*2.4,0,1);
    if(heroTransform||frameId.endsWith("/0"))lean-=f.facing*t*1.25;
    bob=-t*2;
  }
  // materialização do respawn/portal (escala+transparência rápidas)
  let alpha=1,scaleMul=1;
  if(f.spawnAnimT>0){const t=1-clamp(f.spawnAnimT/0.4,0,1);alpha=0.25+0.75*t;scaleMul=0.82+0.18*t;}
  if(f.portalAnimT>0){const t=1-clamp(f.portalAnimT/0.45,0,1);
    alpha=Math.min(alpha,0.3+0.7*t);squashY*=1+0.22*(1-t);squashX*=1-0.16*(1-t);}
  const scale=frame?(frame.worldHeight/SPRITE_BODY_SCALE)/frame.rect.h:0.4;
  return {character,skin,action,frameId,frame,index,heroTransform,
    bob,squashX,squashY,lean,alpha,scaleMul,scale,facing:f.facing,
    shooting:(f.shootAnimT||0)>0,reloading:(f.reloadT||0)>0,
    thruster:!f.onGround&&f.jumps===2&&(f.vy||0)<170};
}
function spriteLocalPoint(pose,pt){
  const fr=pose.frame,feet=fr.anchors.feet;
  let x=pose.facing*(pt[0]-feet[0])*pose.scale;
  let y=31-(feet[1]-pt[1])*pose.scale;
  x*=pose.squashX*pose.scaleMul;
  y=31+(y-31)*pose.squashY*pose.scaleMul-pose.bob;
  const c=Math.cos(pose.lean),s=Math.sin(pose.lean),dy=y-31;
  return [x*c-dy*s,31+x*s+dy*c];
}
// Geometria da arma da folha: empunhadura na mão do quadro atual, boca real
// do cano ao longo da mira (360°) — projétil/flash nascem da ponta desenhada.
function spriteGunGeometry(f,pose){
  pose=pose||spriteAnimState(f);
  if(!pose.frame)return null;
  const fr=pose.frame,feet=fr.anchors.feet;
  const hand=fr.anchors.hand||[feet[0]+34,feet[1]-72];
  const head=fr.anchors.head||[feet[0],feet[1]-110];
  const grip=spriteLocalPoint(pose,hand);
  const ax=Math.cos(f.aim),ay=Math.sin(f.aim);
  const recoil=f.recoilT>0?f.recoilT/130*4.5:0;
  const pickupRaise=f.pickupAnimT>0?Math.sin(clamp(1-f.pickupAnimT/0.55,0,1)*Math.PI)*7:0;
  grip[0]+=ax*(7-recoil);grip[1]+=ay*(7-recoil)-2-pickupRaise;
  const wFrame=spriteFrame(WEAPON_SHEET[f.weapon]||WEAPON_SHEET.rifle);
  const wScale=(WEAPON_SHEET_H[f.weapon]||17)/(wFrame?wFrame.rect.h:90);
  let muzzleDist=30;
  if(wFrame&&wFrame.anchors.grip&&wFrame.anchors.muzzle){
    const dx=wFrame.anchors.muzzle[0]-wFrame.anchors.grip[0];
    const dy=wFrame.anchors.muzzle[1]-wFrame.anchors.grip[1];
    muzzleDist=Math.hypot(dx,dy)*wScale;
  }
  const muzzle=[grip[0]+ax*muzzleDist,grip[1]+ay*muzzleDist];
  const shoulderC=spriteLocalPoint(pose,[head[0],head[1]+34]);
  const shoulderBack=[shoulderC[0]-f.facing*7,shoulderC[1]+2];
  const shoulderFront=[shoulderC[0]+f.facing*5,shoulderC[1]];
  const handFront=[grip[0]+ax*Math.min(17,muzzleDist*0.55),
                   grip[1]+ay*Math.min(17,muzzleDist*0.55)+3.5];
  const gunYAxis=ax>=0?[-ay,ax]:[ay,-ax];
  const eject=[grip[0]+ax*6-gunYAxis[0]*6,grip[1]+ay*6-gunYAxis[1]*6];
  return {grip,muzzle,handBack:grip.slice(),handFront,shoulderBack,
    shoulderFront,shoulderC,eject,gunYAxis,muzzleDist,weaponScale:wScale,pose};
}
// ---- caches de imagem (tingimento/recoloração sem custo por frame) ----
function makeCanvas(w,h){
  const c=document.createElement("canvas");c.width=w;c.height=h;return c;
}
function frameCanvas(frameId,source){
  const fr=spriteFrame(frameId);if(!fr||!source)return null;
  const c=makeCanvas(fr.rect.w,fr.rect.h);
  c.getContext("2d").drawImage(source,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    0,0,fr.rect.w,fr.rect.h);
  return c;
}
function tintedMaskCanvas(frameId,color){
  if(!spriteAssets.mask)return null;
  const key=frameId+"|"+color;
  if(spriteTintCache.has(key))return spriteTintCache.get(key);
  let out=null;
  try{
    out=frameCanvas(frameId,spriteAssets.mask);
    if(out){
      const g=out.getContext("2d");
      g.globalCompositeOperation="source-in";g.fillStyle=color;
      g.fillRect(0,0,out.width,out.height);
    }
  }catch(e){out=null;}
  if(spriteTintCache.size>260)spriteTintCache.clear();
  spriteTintCache.set(key,out);
  return out;
}
function hexRgb(hex){
  const n=parseInt(String(hex).slice(1),16);
  return [(n>>16)&255,(n>>8)&255,n&255];
}
// Skin no gameplay: recolore só a armadura do quadro de animação (vermelho
// do humano/ciborgue, claro do robô) para a cor da skin da folha, mantendo
// rosto/cabelo/detalhes. Resultado em cache por quadro+skin.
function recoloredFrameCanvas(frameId,skinId){
  if(!skinId||skinId==="base"||!SKIN_DEFS[skinId])return null;
  const key=frameId+"|"+skinId;
  if(spriteRecolorCache.has(key))return spriteRecolorCache.get(key);
  let out=null;
  try{
    const def=SKIN_DEFS[skinId],target=hexRgb(def.color);
    if(def.character==="robo"&&skinId==="armadura-branca")out=null; // base já é branca
    else{
      out=frameCanvas(frameId,spriteAssets.atlas);
      const g=out.getContext("2d");
      const img=g.getImageData(0,0,out.width,out.height),d=img.data;
      for(let i=0;i<d.length;i+=4){
        const r=d[i],gg=d[i+1],b=d[i+2],a=d[i+3];
        if(a<24)continue;
        const mx=Math.max(r,gg,b),mn=Math.min(r,gg,b);
        let w=0;
        if(def.character==="robo"){
          // armadura clara e pouco saturada vira a cor da armadura
          if(mx>132&&(mx-mn)<58)w=clamp((mx-132)/90,0,1)*0.92;
        }else{
          // armadura vermelha vira a cor da skin
          if(r>72&&r>gg*1.32&&r>b*1.25)w=clamp((r-Math.max(gg,b))/110,0.25,1);
        }
        if(w<=0)continue;
        const lum=mx/255;
        for(let k=0;k<3;k++){
          const tinted=Math.min(255,target[k]*(0.35+lum*0.95));
          d[i+k]=Math.round(d[i+k]*(1-w)+tinted*w);
        }
      }
      g.putImageData(img,0,0);
    }
  }catch(e){out=null;}
  if(spriteRecolorCache.size>320)spriteRecolorCache.clear();
  spriteRecolorCache.set(key,out);
  return out;
}
function cleanedHeroCanvas(character){
  if(spriteCleanCache.has(character))return spriteCleanCache.get(character);
  let out=null;
  try{
    const frameId=character+"/hero",fr=spriteFrame(frameId);
    const body=frameCanvas(frameId,spriteAssets.atlas);
    if(body&&HERO_WEAPON_ERASE[character]){
      const g=body.getContext("2d");
      g.globalCompositeOperation="destination-out";
      g.beginPath();
      HERO_WEAPON_ERASE[character].forEach(([x,y],i)=>i===0?g.moveTo(x,y):g.lineTo(x,y));
      g.closePath();g.fill();
      g.globalCompositeOperation="source-over";
      out=makeCanvas(fr.rect.w,fr.rect.h);
      const og=out.getContext("2d");
      if(character==="ciborgue"){
        // remendo de armadura escura onde o rifle do corpo ficava
        og.fillStyle="#22222e";
        og.beginPath();
        [[30,70],[80,64],[90,104],[72,130],[38,124],[27,94]]
          .forEach(([x,y],i)=>i===0?og.moveTo(x,y):og.lineTo(x,y));
        og.closePath();og.fill();
        og.fillStyle="#17171f";og.fillRect(34,112,44,9);
        og.fillStyle="#c1272d";og.fillRect(40,114,10,5);
      }
      og.drawImage(body,0,0);
    }else out=body;
  }catch(e){out=null;}
  spriteCleanCache.set(character,out);
  return out;
}
function spriteBodySource(pose){
  // devolve {img,cropped} — cropped = canvas já recortado no quadro
  if(pose.heroTransform){
    const clean=cleanedHeroCanvas(pose.character);
    if(clean){
      if(pose.skin!=="base"){
        const rec=recoloredCanvasFrom(clean,pose.frameId,pose.skin);
        if(rec)return {img:rec,cropped:true};
      }
      return {img:clean,cropped:true};
    }
  }
  if(pose.skin!=="base"){
    const rec=recoloredFrameCanvas(pose.frameId,pose.skin);
    if(rec)return {img:rec,cropped:true};
  }
  return {img:spriteAssets.atlas,cropped:false};
}
function recoloredCanvasFrom(sourceCanvas,frameId,skinId){
  const key=frameId+"|clean|"+skinId;
  if(spriteRecolorCache.has(key))return spriteRecolorCache.get(key);
  let out=null;
  try{
    out=makeCanvas(sourceCanvas.width,sourceCanvas.height);
    const g=out.getContext("2d");g.drawImage(sourceCanvas,0,0);
    const def=SKIN_DEFS[skinId],target=hexRgb(def.color);
    const img=g.getImageData(0,0,out.width,out.height),d=img.data;
    for(let i=0;i<d.length;i+=4){
      const r=d[i],gg=d[i+1],b=d[i+2];
      if(d[i+3]<24||!(r>72&&r>gg*1.32&&r>b*1.25))continue;
      const w=clamp((r-Math.max(gg,b))/110,0.25,1),lum=Math.max(r,gg,b)/255;
      for(let k=0;k<3;k++)
        d[i+k]=Math.round(d[i+k]*(1-w)+Math.min(255,target[k]*(0.35+lum*0.95))*w);
    }
    g.putImageData(img,0,0);
  }catch(e){out=null;}
  spriteRecolorCache.set(key,out);
  return out;
}
// Desenha o quadro atual no espaço local do lutador (pés em y=31).
function drawSpriteFrame(c,pose,opts){
  opts=opts||{};
  const fr=pose.frame;if(!fr)return false;
  const src=opts.source||spriteBodySource(pose);
  if(!src.img)return false;
  const expand=opts.expand||1;
  c.save();
  if(opts.alpha!=null)c.globalAlpha*=opts.alpha;
  c.translate(0,31-pose.bob);
  c.rotate(pose.lean);
  c.scale(pose.squashX*pose.scaleMul*expand,pose.squashY*pose.scaleMul*expand);
  c.scale(pose.facing,1);
  const s=pose.scale,feet=fr.anchors.feet;
  if(src.cropped)c.drawImage(src.img,-feet[0]*s,-feet[1]*s,fr.rect.w*s,fr.rect.h*s);
  else c.drawImage(src.img,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    -feet[0]*s,-feet[1]*s,fr.rect.w*s,fr.rect.h*s);
  c.restore();
  return true;
}
function weaponTintCanvas(weaponId,look){
  const frameId=WEAPON_SHEET[weaponId]||WEAPON_SHEET.rifle;
  const color=look?look.weaponColor:"#ff8a2a";
  const pattern=look?look.weaponPattern:"sem";
  const key=frameId+"|"+color+"|"+pattern;
  if(spriteWeaponCache.has(key))return spriteWeaponCache.get(key);
  let out=null;
  try{
    out=frameCanvas(frameId,spriteAssets.atlas);
    if(out&&pattern!=="sem"){
      const g=out.getContext("2d");
      g.globalCompositeOperation="source-atop";
      g.globalAlpha=pattern==="neon"?0.34:0.22;g.fillStyle=color;
      g.fillRect(0,0,out.width,out.height);
      g.globalAlpha=0.85;
      if(pattern==="listras"){
        for(let x=8;x<out.width;x+=34){g.save();g.translate(x,0);g.rotate(0.5);
          g.fillRect(-4,-20,8,out.height+40);g.restore();}
      }else if(pattern==="camuflado"){
        const cols=[color,"#3f6212","#1c2b12"];
        for(let i=0;i<16;i++){g.fillStyle=cols[i%3];g.beginPath();
          g.ellipse((i*47)%out.width,(i*29)%out.height,17,9,(i*0.7)%3,0,6.29);g.fill();}
      }else if(pattern==="carbono"){
        g.fillStyle="rgba(10,10,16,0.55)";g.fillRect(0,0,out.width,out.height);
        g.globalAlpha=0.9;g.fillStyle=color;
        g.fillRect(0,out.height*0.62,out.width,4);
      }else if(pattern==="neon"){
        g.globalAlpha=0.95;g.fillRect(0,out.height*0.30,out.width,5);
        g.fillRect(0,out.height*0.66,out.width,5);
      }
      g.globalAlpha=1;g.globalCompositeOperation="source-over";
    }
  }catch(e){out=null;}
  if(spriteWeaponCache.size>160)spriteWeaponCache.clear();
  spriteWeaponCache.set(key,out);
  return out;
}
// Arma da folha com a empunhadura na origem e o cano alinhado ao eixo +x
// (quem chama gira/flipa para a mira). Devolve a distância até a boca.
function drawSheetWeapon(c,weaponId,scaleMul,look){
  const frameId=WEAPON_SHEET[weaponId]||WEAPON_SHEET.rifle;
  const fr=spriteFrame(frameId);if(!fr)return 0;
  const img=weaponTintCanvas(weaponId,look);
  const s=((WEAPON_SHEET_H[weaponId]||17)/fr.rect.h)*(scaleMul||1);
  const grip=fr.anchors.grip,muzzle=fr.anchors.muzzle;
  const ang=Math.atan2(muzzle[1]-grip[1],muzzle[0]-grip[0]);
  c.save();c.rotate(-ang);
  if(img)c.drawImage(img,-grip[0]*s,-grip[1]*s,fr.rect.w*s,fr.rect.h*s);
  else c.drawImage(spriteAssets.atlas,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    -grip[0]*s,-grip[1]*s,fr.rect.w*s,fr.rect.h*s);
  c.restore();
  return Math.hypot(muzzle[0]-grip[0],muzzle[1]-grip[1])*s;
}
function drawSpriteArm(c,from,elbow,to,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.lineCap="round";c.lineJoin="round";
  c.beginPath();c.moveTo(from[0],from[1]);c.lineTo(elbow[0],elbow[1]);
  c.lineTo(to[0],to[1]);c.stroke();
}
// Desenho completo do lutador com sprite (provedor registrado na API v0.7).
function drawSpriteBody(c,f,gunPose){
  if(!spriteReady())return false;
  const pose=spriteAnimState(f);
  if(!pose.frame)return false;
  const geo=spriteGunGeometry(f,pose);
  const look=f.look||DEFAULT_CUSTOM;
  const chDef=spriteAssets.manifest.characters[pose.character];
  const sleeve=(chDef&&chDef.sleeveColor)||look.detail;
  c.save();
  c.globalAlpha*=pose.alpha;
  c.imageSmoothingEnabled=settings.quality!=="performance";
  // chama do propulsor atrás do corpo
  if(pose.thruster&&f.alive){
    const fl=15+Math.random()*13,tx=-f.facing*9;
    const fg=c.createLinearGradient(0,16,0,16+fl+14);
    fg.addColorStop(0,"rgba(255,255,255,0.95)");
    fg.addColorStop(0.35,look.trailColor);
    fg.addColorStop(1,"rgba(255,90,20,0)");
    c.fillStyle=fg;c.beginPath();
    c.moveTo(tx-5,14);c.lineTo(tx+5,14);c.lineTo(tx,16+fl+14);
    c.closePath();c.fill();
  }
  if(f.alive&&geo){
    const elbowB=[(geo.shoulderBack[0]+geo.grip[0])/2,
                  (geo.shoulderBack[1]+geo.grip[1])/2+9];
    drawSpriteArm(c,geo.shoulderBack,elbowB,geo.grip,sleeve,6.4);
  }
  drawSpriteFrame(c,pose,{});
  if(f.alive&&geo){
    // arma da folha girando 360° em torno da empunhadura
    const reloadTilt=f.reloadT>0?Math.sin(reloadProgress(f)*Math.PI)*0.5:0;
    c.save();c.translate(geo.grip[0],geo.grip[1]);
    c.rotate(f.aim+reloadTilt*(Math.cos(f.aim)>=0?1:-1));
    if(Math.cos(f.aim)<0)c.scale(1,-1);
    drawSheetWeapon(c,f.weapon,1,look);
    if(f.reloadT>0){
      const rp=reloadProgress(f),drop=Math.sin(clamp(rp*1.15,0,1)*Math.PI)*11;
      c.fillStyle="#22223e";rr(c,-1,6+drop,7,12,2);c.fill();
      c.fillStyle="#ffd76a";c.fillRect(1,8+drop,3.4,3);
    }
    c.restore();
    const elbowF=[(geo.shoulderFront[0]+geo.handFront[0])/2,
                  (geo.shoulderFront[1]+geo.handFront[1])/2+10];
    drawSpriteArm(c,geo.shoulderFront,elbowF,geo.handFront,sleeve,6.4);
    const glove=look.gloves==="claras"?"#c7cfdd":
      look.gloves==="escuras"?"#101018":sleeve;
    c.fillStyle=glove;
    c.beginPath();c.arc(geo.grip[0],geo.grip[1],3.7,0,6.29);c.fill();
    c.beginPath();c.arc(geo.handFront[0],geo.handFront[1],3.7,0,6.29);c.fill();
    // clarão na boca real do cano
    if(f.muzzle>0){
      c.save();c.translate(geo.muzzle[0],geo.muzzle[1]);c.rotate(f.aim);
      const fl=15+Math.random()*10;
      c.fillStyle="rgba(255,220,130,0.95)";
      c.beginPath();c.moveTo(0,-6);c.lineTo(fl,0);c.lineTo(0,6);c.lineTo(4,0);
      c.closePath();c.fill();
      c.fillStyle="rgba(255,150,50,0.85)";
      c.beginPath();c.arc(3,0,5.6,0,6.29);c.fill();
      c.restore();
    }
  }
  // dano/congelamento tingindo a silhueta real (máscara), não um retângulo
  if(f.hurtFlash>0||f.slowT>0){
    const hurt=f.hurtFlash>0;
    const tint=tintedMaskCanvas(pose.frameId,hurt?"#ff3b3b":"#9be9ff");
    if(tint)drawSpriteFrame(c,pose,{source:{img:tint,cropped:true},
      alpha:hurt?clamp(f.hurtFlash/160,0,1)*0.45:0.30});
  }
  c.restore();
  return true;
}
function spriteOutlinePoints(f){
  const pose=spriteAnimState(f);
  if(!pose.frame)return null;
  const bb=pose.frame.anchors.bbox;
  const pts=[[bb[0],bb[1]],[bb[0]+bb[2],bb[1]],[bb[0]+bb[2],bb[1]+bb[3]],
             [bb[0],bb[1]+bb[3]]].map(p=>spriteLocalPoint(pose,p));
  const geo=spriteGunGeometry(f,pose);
  if(geo&&f.alive)pts.splice(1,0,geo.muzzle);
  return pts;
}
const spriteProvider={
  id:"folha-gabriel",
  outline(f){return spriteOutlinePoints(f);},
  draw(c,f,pose){return drawSpriteBody(c,f,pose);},
};
// Aura segunda pele com a máscara do quadro atual: verde só regenerando
// (kit médico), azul só na coleta do escudo e no impacto absorvido.
function drawSpriteAura(f,front){
  if(!spriteReady()||!spriteAssets.mask)return false;
  const st=auraState(f);
  if(!st.any)return true;
  const pose=spriteAnimState(f);
  if(!pose.frame)return false;
  const layers=[];
  if(st.shield)layers.push({kind:"shield",color:"#2dbdff",
    alpha:clamp(f.auraShieldT/3.6,0.15,1)});
  if(st.heal)layers.push({kind:"heal",color:"#37ff87",
    alpha:clamp(f.auraHealT/3.6,0.15,1)});
  ctx.save();
  ctx.translate(f.x,f.y);ctx.scale(SPRITE_BODY_SCALE,SPRITE_BODY_SCALE);
  for(const L of layers){
    const tint=tintedMaskCanvas(pose.frameId,L.color);
    if(!tint)continue;
    const pulse=0.88+0.12*Math.sin(state.time*9+(f.idx||0)*2);
    if(front){
      drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
        expand:1.045,alpha:L.alpha*0.16*pulse});
    }else{
      if(settings.quality!=="performance"){
        ctx.shadowColor=L.color;ctx.shadowBlur=17;
      }
      drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
        expand:1.10,alpha:L.alpha*0.52*pulse});
      ctx.shadowBlur=0;
      drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
        expand:1.055,alpha:L.alpha*0.85*pulse});
      const white=tintedMaskCanvas(pose.frameId,"#ffffff");
      if(white)drawSpriteFrame(ctx,pose,{source:{img:white,cropped:true},
        expand:1.02,alpha:L.alpha*0.35*pulse});
      if(L.kind==="heal"){
        // faixa de regeneração subindo colada à silhueta
        const scanY=34-((state.time*46+(f.idx||0)*17)%104);
        ctx.save();ctx.beginPath();ctx.rect(-46,scanY-13,92,26);ctx.clip();
        drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
          expand:1.06,alpha:L.alpha*0.75});
        ctx.restore();
        ctx.fillStyle=L.color;
        for(let i=0;i<7;i++){
          const ph=(state.time*0.85+i/7+(f.idx||0)*0.13)%1;
          const px=Math.sin(state.time*3+i*2.1)*15;
          const py=30-ph*86;
          ctx.globalAlpha=L.alpha*(1-ph)*0.95;
          ctx.fillRect(px-1.2,py-4.2,2.4,8.4);
          ctx.fillRect(px-4.2,py-1.2,8.4,2.4);
        }
        ctx.globalAlpha=1;
      }else{
        // anéis expandindo a partir do contorno do corpo
        for(let i=0;i<2;i++){
          const ph=(state.time*1.15+i*0.5+(f.idx||0)*0.21)%1;
          drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
            expand:1.06+ph*0.20,alpha:L.alpha*0.30*(1-ph)});
        }
      }
    }
  }
  if(st.hit&&!front){
    const t=1-clamp(f.auraHitT/0.5,0,1);
    const tint=tintedMaskCanvas(pose.frameId,"#2dbdff");
    if(tint){
      if(settings.quality!=="performance"){
        ctx.shadowColor="#2dbdff";ctx.shadowBlur=16;
      }
      drawSpriteFrame(ctx,pose,{source:{img:tint,cropped:true},
        expand:1.07,alpha:0.85*(1-t)});
      ctx.shadowBlur=0;
    }
    const hx=clamp((f.auraHitX-f.x)/SPRITE_BODY_SCALE,-34,38);
    const hy=clamp((f.auraHitY-f.y)/SPRITE_BODY_SCALE,-58,30);
    const rg=ctx.createRadialGradient(hx,hy,1,hx,hy,34+t*30);
    rg.addColorStop(0,`rgba(255,255,255,${0.95*(1-t)})`);
    rg.addColorStop(0.4,`rgba(45,189,255,${0.7*(1-t)})`);
    rg.addColorStop(1,"rgba(45,189,255,0)");
    ctx.fillStyle=rg;ctx.beginPath();ctx.arc(hx,hy,34+t*30,0,6.29);ctx.fill();
    ctx.strokeStyle=`rgba(191,252,255,${0.95*(1-t)})`;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(hx,hy,8+t*42,0,6.29);ctx.stroke();
  }
  ctx.restore();
  return true;
}
// Retrato do elenco (HUD/personalização) e modelo grande da prévia.
function drawCharacterPortrait(c,character,x,y,r){
  const fr=spriteFrame("retrato/"+character);
  if(!fr)return false;
  c.save();
  c.beginPath();c.arc(x,y,r,0,6.29);c.clip();
  const s=(r*2.15)/fr.rect.h;
  c.drawImage(spriteAssets.atlas,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    x-fr.rect.w*s/2,y-fr.rect.h*s/2+r*0.12,fr.rect.w*s,fr.rect.h*s);
  c.restore();
  c.strokeStyle="rgba(255,255,255,0.65)";c.lineWidth=1.6;
  c.beginPath();c.arc(x,y,r,0,6.29);c.stroke();
  return true;
}
function drawCharacterHero(c,look,x,feetY,height){
  const character=CHARACTER_IDS.includes(look&&look.character)?look.character:"humano";
  const skin=look&&SKIN_IDS.includes(look.skin)&&
    SKIN_DEFS[look.skin].character===character?look.skin:"base";
  const frameId=skin!=="base"?"skin/"+skin:character+"/hero";
  const fr=spriteFrame(frameId);
  if(!fr)return false;
  const s=height/fr.rect.h,feet=fr.anchors.feet;
  c.drawImage(spriteAssets.atlas,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    x-feet[0]*s,feetY-feet[1]*s,fr.rect.w*s,fr.rect.h*s);
  return true;
}
function drawSheetItem(c,itemId,x,y,height){
  const fr=spriteFrame("item/"+itemId);
  if(!fr)return false;
  const s=height/fr.rect.h;
  c.drawImage(spriteAssets.atlas,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    x-fr.rect.w*s/2,y-fr.rect.h*s/2,fr.rect.w*s,fr.rect.h*s);
  return true;
}
function drawSheetHelmet(c,helmetId,x,y,height){
  const map={aberto:"capacete/oculos-azul",fechado:"capacete/vermelho",
    crista:"capacete/verde-visor",padrao:"capacete/azul",sem:null};
  const fr=map[helmetId]?spriteFrame(map[helmetId]):null;
  if(!fr)return false;
  const s=height/fr.rect.h;
  c.drawImage(spriteAssets.atlas,fr.rect.x,fr.rect.y,fr.rect.w,fr.rect.h,
    x-fr.rect.w*s/2,y-fr.rect.h*s/2,fr.rect.w*s,fr.rect.h*s);
  return true;
}

// ---------------------------------------------------------------- estado
const MATCH={duration:300};
const state={
  mode:"splash", matchMode:"arena",
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, killmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[], fx:[],
  cam:{x:WORLD.w/2,y:WORLD.h/2}, tie:false, winner:null, winnerTeam:null,
  stats:{portals:0,shots:0,dmgToPlayer:0,dmgToBots:0},
  teamScore:[0,0], core:null, bases:[], defendZone:null, wave:{n:0,remaining:0,betweenT:0},
  event:null, eventNext:50, interactives:[], shortcut:null,
  doors:[], elevators:[], banner:null, gravityWarnT:0, fps:60,
  walls:[], wallIndex:null,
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
function teamForIndex(i){
  if(state.matchMode==="teams"||state.matchMode==="core")
    return [0,0,1,1,0,1,0,1,0,1][i%10];
  if(state.matchMode==="waves")return i<3?0:1;
  return null;
}
function makeInteractives(){
  // Objetos interativos (v0.6) em plataformas alcançáveis de cada mapa.
  const plats=PLATFORMS.filter(p=>!p.ground&&p.w>=380);
  const pick=(frac,off)=>{const pl=plats[Math.min(plats.length-1,Math.floor(plats.length*frac))]||PLATFORMS[0];
    return {x:pl.x+pl.w*(off==null?0.5:off),y:pl.y};};
  const b1=pick(0.12,0.82),b2=pick(0.62,0.18),b3=pick(0.88,0.7);
  const panel=pick(0.42,0.5),pad=pick(0.3,0.5),pad2=pick(0.75,0.5);
  return [
    {kind:"barrel",x:b1.x,y:b1.y,hp:30,active:true,respawnT:0},
    {kind:"barrel",x:b2.x,y:b2.y,hp:30,active:true,respawnT:0},
    {kind:"barrel",x:b3.x,y:b3.y,hp:30,active:true,respawnT:0},
    {kind:"panel",x:panel.x,y:panel.y,active:true,cd:0},
    {kind:"pad",x:pad.x,y:pad.y,active:true,cd:0},
    {kind:"pad",x:pad2.x,y:pad2.y,active:true,cd:0},
  ];
}
function resetMatch(){
  state.matchMode=modeById(settings.modeChoice).id;
  state.fighters=ROSTER.map(makeFighter);
  if(state.matchMode==="waves"){
    // drones extras entram nas ondas avançadas (ativados por startWave)
    for(let i=0;i<3;i++){
      const d=makeFighter({name:"Drone-"+(7+i),type:"robot",
        personality:{label:"Drone",aggression:1.15,heal:0,accuracy:0.72,portal:0.3,strafe:0.9,weaponPref:["smg","energy","rifle"]},
        look:Object.assign({},DEFAULT_CUSTOM,{character:"robo",skin:"armadura-vermelha",primary:"#64748b",detail:"#e8323e",visor:"#ff5c5c",lights:"#ff5c5c",helmet:"fechado",antenna:"dupla",trailColor:"#ff5c5c",weaponColor:"#e8323e"})},10+i);
      d.alive=false;d.respawnT=99999;state.fighters.push(d);
    }
  }
  player=state.fighters[0];
  state.fighters.forEach((f,i)=>{f.team=teamForIndex(i);f.zonePts=0;});
  state.bullets=[];state.particles=[];state.texts=[];state.feed=[];state.fx=[];
  state.time=0;state.shake=0;state.tie=false;state.winner=null;state.winnerTeam=null;
  state.timeLeft=state.matchMode==="waves"?Infinity:MATCH.duration;
  state.stats={portals:0,shots:0,dmgToPlayer:0,dmgToBots:0};
  state.teamScore=[0,0];state.banner=null;state.gravityWarnT=0;
  state.event=null;state.eventNext=rand(42,62);
  state.interactives=makeInteractives();state.shortcut=null;
  // portas/elevadores da nave (cópias vivas, sem mexer nos dados do mapa)
  state.doors=[];state.elevators=[];
  state.walls=mapWalls(currentMap);
  state.wallIndex=buildWallIndex(state.walls);
  if(SHIP){
    for(const d of SHIP.doors)state.doors.push({x:d.x,y:d.y,h:DOOR_H,open:0,airlock:false,holdT:0,sensor:"red"});
    for(const a of SHIP.airlocks){
      const innerX=a.side<0?SHIP.x:SHIP.x+SHIP.w;
      state.doors.push({x:innerX,y:a.y,h:DOOR_H,open:0,airlock:true,side:a.side,holdT:0,sensor:"red"});
      state.doors.push({x:innerX+a.side*110,y:a.y,h:DOOR_H,open:0,airlock:true,side:a.side,outer:true,holdT:0,sensor:"red"});
    }
    for(const e of SHIP.elevators)
      state.elevators.push({x:e.x,y:e.yBottom,w:150,h:22,yTop:e.yTop,yBottom:e.yBottom,
        dir:-1,speed:150,dy:0,waitT:0,elevator:true});
  }
  // objetivos por modo
  state.core=null;state.bases=[];state.defendZone=null;
  state.wave={n:0,remaining:0,betweenT:0};
  if(state.matchMode==="core"){
    state.bases=[{x:340,y:1500,team:0},{x:WORLD.w-340,y:1500,team:1}];
    state.core={x:WORLD.w/2,y:760,carrier:null,homeX:WORLD.w/2,homeY:760,respawnT:0};
  }
  if(state.matchMode==="defend"){
    state.defendZone={x:WORLD.w/2,y:900,r:230,rotateT:45};
    placeDefendZone(true);
  }
  state.pickups=makePickupSlots();
  for(const p of state.pickups)respawnPickup(p);
  state.fighters.forEach((f,i)=>{
    if(state.matchMode==="waves"&&i>=6){f.alive=false;f.x=-500;f.y=-500;return;}
    spawnFighter(f,true);
  });
  if(state.matchMode==="waves")startWave(1);
  state.cam.x=player.x;state.cam.y=player.y;
  cardsSignature="";
}
function placeDefendZone(center){
  // zona sempre sobre uma plataforma alcançável (dá para ficar nela)
  const plats=PLATFORMS.filter(p=>!p.ground&&p.w>=420);
  const pl=center?plats[Math.floor(plats.length/2)]
    :plats[Math.floor(Math.random()*plats.length)];
  if(pl&&state.defendZone){
    state.defendZone.x=pl.x+pl.w/2;
    state.defendZone.y=pl.y-80;
  }
  return state.defendZone;
}
function startWave(n){
  state.wave.n=n;state.wave.betweenT=0;
  const enemies=state.fighters.filter(f=>f.team===1);
  const count=Math.min(enemies.length,6,2+Math.ceil(n*0.8));
  state.wave.remaining=count;
  enemies.forEach((f,i)=>{
    if(i<count){
      f.hpMax=100+(n-1)*16;f.dmgMul=1+(n-1)*0.07;f.speedMul=Math.min(1.35,1+(n-1)*0.04);
      spawnFighter(f,true);f.hp=f.hpMax;f.shield=30+Math.min(50,n*5);
      if(n>=3&&i===0)giveWeapon(f,"heavy");
      if(n>=2)giveWeapon(f,["smg","rifle","energy","shotgun"][i%4]);
    }else{f.alive=false;f.respawnT=99999;f.x=-500;f.y=-500;}
  });
  state.banner={text:"ONDA "+n,sub:count+" inimigos a caminho",t:2.6};
  addFeed("🌊 Onda "+n+" — "+count+" inimigos","#ffd76a");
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
  f.hp=f.hpMax||100;f.shield=40;f.auraShieldT=0;f.auraHealT=0;f.auraHitT=0;f.shieldRegenT=0;f.spawnProtectT=initial?0:1.2;f.spawnAnimT=initial?0:0.4;f.portalAnimT=0;f.alive=true;f.respawnT=0;f.deadT=0;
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
  if(k==="enter"&&state.mode==="menu")openModeSelect();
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
  ["menu","how","settings","pause","end","mapSelect","modeSelect","customize"]
    .forEach(s=>{const el=$(s);if(el)el.classList.toggle("hidden",s!==id);});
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
    if(st.kind==="antenna"){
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
    }else if(["iceSpikes","coral","kelp","cactus"].includes(st.kind)){
      c.fillStyle=map.theme.accent;
      for(const [dx,h] of [[-14,26],[0,40],[15,30]]){
        c.beginPath();c.moveTo(dx-7,0);c.lineTo(dx,-h);c.lineTo(dx+8,0);c.closePath();c.fill();}
    }else if(["researchDome","colonyDome"].includes(st.kind)){
      c.beginPath();c.arc(0,0,26,Math.PI,0);c.fill();c.stroke();
      c.fillStyle="#bffcff";c.fillRect(-14,-16,10,8);c.fillRect(5,-16,10,8);
    }else if(st.kind==="submarine"){
      c.beginPath();c.ellipse(0,0,34,11,0,0,6.29);c.fill();c.stroke();
      c.fillRect(-6,-20,14,10);c.fillStyle="#bffcff";
      for(let i=-2;i<=2;i++){c.beginPath();c.arc(i*12,0,2.6,0,6.29);c.fill();}
    }else if(["ruinBuilding","brokenSign","wreck","dune","solarWing","solarFarm","bubbleVent","auroraPost"].includes(st.kind)){
      c.fillRect(-20,-34,40,36);c.strokeRect(-20,-34,40,36);
      c.fillStyle=map.theme.accent;c.fillRect(-14,-26,9,8);c.fillRect(4,-26,9,8);c.fillRect(-14,-12,9,8);
    }else if(st.kind==="miningRig"){
      c.beginPath();c.moveTo(-22,20);c.lineTo(0,-28);c.lineTo(22,20);c.moveTo(0,-28);c.lineTo(0,18);c.stroke();
      c.fillRect(-14,-34,28,9);
    }
    c.restore();
  }
  // paredes divisórias na prévia (a nave mostra o casco em formato de nave)
  c.fillStyle="rgba(220,238,255,0.75)";
  for(const w of mapWalls(map))c.fillRect(w.x*sx,w.y*sy,Math.max(1.6,w.w*sx),w.h*sy);
  if(map.ship){
    c.beginPath();
    map.ship.hull.forEach(([px,py],i)=>i===0?c.moveTo(px*sx,py*sy):c.lineTo(px*sx,py*sy));
    c.closePath();
    c.fillStyle="rgba(70,90,150,0.35)";c.fill();
    c.strokeStyle="rgba(191,252,255,0.9)";c.lineWidth=2;c.stroke();
    c.fillStyle="rgba(125,243,255,0.13)";
    for(const r of map.ship.rooms)c.fillRect(r.x*sx,r.y*sy,r.w*sx,r.h*sy);
    // motores + chama na popa
    c.fillStyle="rgba(255,150,60,0.9)";
    for(const ey of [640,860,1080]){
      c.beginPath();c.moveTo(392*sx,(ey-26)*sy);c.lineTo(240*sx,ey*sy);
      c.lineTo(392*sx,(ey+26)*sy);c.closePath();c.fill();
    }
    c.fillStyle="#ffd76a";
    for(const d of map.ship.doors)c.fillRect(d.x*sx-1.5,(d.y-DOOR_H)*sy,3,DOOR_H*sy);
    c.fillStyle="rgba(255,255,255,0.9)";c.font="900 9px system-ui,sans-serif";c.textAlign="center";
    c.fillText("AURORA-1",3035*sx,585*sy);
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
      MAPS.forEach((m,i)=>{const w=220/MAPS.length;c.fillStyle=m.theme.sky[1];c.fillRect(i*w,0,w+1,110);
        c.fillStyle=m.theme.accent;c.fillRect(i*w+4,86,w-8,4);c.fillRect(i*w+7,58,w-14,3.4);c.fillRect(i*w+4,32,w-10,3);});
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
function renderModeGrid(){
  const grid=$("modeGrid");if(!grid)return;grid.innerHTML="";
  for(const m of MODES){
    const b=document.createElement("button");
    b.className="mode-opt"+(settings.modeChoice===m.id?" sel":"");
    b.dataset.mode=m.id;
    b.innerHTML=`<span class="mode-icon">${m.icon}</span><b>${m.name}</b><small>${m.desc}</small>`;
    b.addEventListener("click",()=>{
      initAudio();SFX.mapPick();settings.modeChoice=m.id;save();openMapSelect();
    });
    grid.appendChild(b);
  }
}
function openModeSelect(){
  initAudio();finishSplash();
  state.mode="modeSelect";renderModeGrid();show("modeSelect");
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  updateMusicGain();resize();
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
function startGame(mapId,modeId){
  initAudio();
  if(modeId&&MODES.some(m=>m.id===modeId))settings.modeChoice=modeId;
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
  const list=state.fighters.filter(f=>!(state.matchMode==="waves"&&f.idx>=6&&!f.alive&&f.kills===0&&f.deaths===0));
  if(state.matchMode==="defend")
    return [...list].sort((a,b)=>b.zonePts-a.zonePts||b.kills-a.kills);
  return [...list].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
}
function endMatch(){
  if(state.mode==="ended")return;
  state.mode="ended";
  const ranked=rankedFighters();
  const top=ranked[0], second=ranked[1];
  let won=false,title="",sub="";
  state.tie=false;state.winner=null;state.winnerTeam=null;
  if(state.matchMode==="teams"||state.matchMode==="core"){
    const [a,b]=state.teamScore;
    state.tie=a===b;state.winnerTeam=state.tie?null:(a>b?0:1);
    won=state.winnerTeam===0;
    const what=state.matchMode==="core"?"núcleos":"abates";
    title=state.tie?"🤝 Empate!":won?"🏆 Sua equipe venceu!":"Equipe rival venceu";
    sub=`Placar ${a} x ${b} em ${what}. Você fez ${player.kills} abates.`;
  }else if(state.matchMode==="defend"){
    state.tie=!!(second&&Math.floor(second.zonePts)===Math.floor(top.zonePts));
    state.winner=state.tie?null:top;won=!state.tie&&top.isPlayer;
    title=state.tie?"🤝 Empate!":won?"🏆 Você defendeu melhor!":`${top.name} venceu`;
    sub=`Você somou ${Math.floor(player.zonePts)} pontos na área e ${player.kills} abates.`;
  }else if(state.matchMode==="waves"){
    won=false;state.winner=null;
    title="🌊 Você caiu na onda "+state.wave.n;
    sub=`Sobreviveu até a onda ${state.wave.n} com ${player.kills} abates. Tente ir mais longe!`;
  }else{
    state.tie=!!(second&&second.kills===top.kills);
    state.winner=state.tie?null:top;
    won=!state.tie&&top.isPlayer;
    if(state.tie){
      const tied=ranked.filter(f=>f.kills===top.kills).map(f=>f.name).join(" e ");
      title="🤝 Empate!";
      sub=`${tied} terminaram com ${top.kills} abates. Você fez ${player.kills} abates e ficou em ${ranked.indexOf(player)+1}º lugar.`;
    }else{
      title=won?"🏆 Vitória!":`${top.name} venceu`;
      sub=won?`Você fez ${player.kills} abates em 5 minutos e dominou a arena.`
        :`Você fez ${player.kills} abates e ficou em ${ranked.indexOf(player)+1}º lugar. Tente de novo!`;
    }
  }
  $("endTitle").textContent=title;
  $("endSub").textContent=sub;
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
  const teamTag=f=>f.team==null?"":` <small style="color:${f.team===0?"#7df3ff":"#ff9a9a"}">[${f.team===0?"AZUL":"VERMELHA"}]</small>`;
  const persTag=f=>f.personality?` <small style="opacity:.65">${f.personality.label}</small>`:"";
  const extra=state.matchMode==="defend"?"<th>ÁREA</th>":"";
  el.innerHTML=`<table><tr><th>LUTADOR</th><th>ABATES</th><th>MORTES</th>${extra}</tr>`+
    rankedFighters().map(f=>`<tr class="${f.isPlayer?"me":""}"><td><span class="dot" style="background:${f.body}"></span>${f.name}${teamTag(f)}${persTag(f)}</td><td>${f.kills}</td><td>${f.deaths}</td>${state.matchMode==="defend"?`<td>${Math.floor(f.zonePts)}</td>`:""}</tr>`).join("")+
    "</table>"+
    ((state.matchMode==="teams"||state.matchMode==="core")
      ?`<p class="note" style="margin:4px 0 0">Equipe azul <b>${state.teamScore[0]}</b> x <b>${state.teamScore[1]}</b> equipe vermelha</p>`:"");
}
$("btnPlay").addEventListener("click",openModeSelect);
$("btnMapBack").addEventListener("click",openModeSelect);
$("btnModeBack").addEventListener("click",goMenu);
$("btnCustomize").addEventListener("click",()=>openCustomize());
$("btnCustomBack").addEventListener("click",()=>{save();goMenu();});
$("btnCustomRandom").addEventListener("click",()=>{initAudio();randomizeCustom();SFX.mapPick();});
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
$("btnRestart").addEventListener("click",()=>startGame(currentMap.id,state.matchMode));
$("btnQuit").addEventListener("click",goMenu);
$("btnAgain").addEventListener("click",()=>startGame(currentMap.id,state.matchMode));
$("btnEndMaps").addEventListener("click",openMapSelect);
$("btnEndModes").addEventListener("click",openModeSelect);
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
function syncQualityUI(){
  document.querySelectorAll("#setQuality button").forEach(b=>
    b.classList.toggle("active",b.dataset.quality===settings.quality));
}
function syncSettingsUI(){
  $("setVolume").value=settings.volume;$("setMute").checked=settings.mute;
  $("setMusic").checked=settings.music;$("setMusicVolume").value=settings.musicVolume;
  $("setBtnSize").value=settings.btnSize;$("setBtnOpacity").value=settings.btnOpacity;
  if($("setVibration"))$("setVibration").checked=settings.vibration;
  if($("setFps"))$("setFps").checked=settings.showFps;
  if($("setDmgNumbers"))$("setDmgNumbers").checked=settings.dmgNumbers;
  syncCameraUI();syncControlSchemeUI();syncAimModeUI();syncQualityUI();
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
document.querySelectorAll("#setQuality button").forEach(b=>
  b.addEventListener("click",()=>{settings.quality=b.dataset.quality;save();syncQualityUI();resize();SFX.ui();}));
$("setVibration").addEventListener("change",e=>{settings.vibration=e.target.checked;save();if(settings.vibration)vibrate(30);});
$("setFps").addEventListener("change",e=>{settings.showFps=e.target.checked;save();});
$("setDmgNumbers").addEventListener("change",e=>{settings.dmgNumbers=e.target.checked;save();});

// ---------------------------------------------------------------- personalização
function applyCustom(){
  settings.custom=sanitizeCustom(settings.custom);
  if(player){
    player.look=Object.assign({},settings.custom);
    player.character=player.look.character;player.skin=player.look.skin;
    player.body=player.look.primary;player.accent=player.look.detail;player.visor=player.look.visor;
  }
  save();updateCards(true);
}
function setCustom(key,value){
  const c=Object.assign({},settings.custom,{[key]:value});
  // personagem/skin/corpo/cor principal andam juntos (modelo da folha)
  if(key==="character"){
    c.bodyType=value==="humana"?"f":"m";
    if(c.skin!=="base"&&SKIN_DEFS[c.skin].character!==value)c.skin="base";
  }else if(key==="skin"&&value!=="base"&&SKIN_DEFS[value]){
    c.character=SKIN_DEFS[value].character;
    c.bodyType=c.character==="humana"?"f":"m";
    c.primary=SKIN_DEFS[value].color;
  }else if(key==="bodyType"){
    c.character=value==="f"?"humana":"humano";
    if(c.skin!=="base"&&SKIN_DEFS[c.skin].character!==c.character)c.skin="base";
  }else if(key==="primary"){
    const mapped=PRIMARY_TO_SKIN[String(value).toLowerCase()];
    if(mapped&&SKIN_DEFS[mapped].character===c.character)c.skin=mapped;
  }
  settings.custom=sanitizeCustom(c);
  applyCustom();renderCustomizeControls();
}
function randomizeCustom(){
  const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
  const c={};
  for(const k of Object.keys(CUSTOM_OPTIONS))c[k]=pick(CUSTOM_OPTIONS[k])[0];
  for(const k of ["primary","detail","visor","lights","trailColor","weaponColor"])c[k]=pick(CUSTOM_COLORS);
  // sorteio coerente: skin manda no personagem (ou base do sorteado)
  if(c.skin!=="base"&&SKIN_DEFS[c.skin]){
    c.character=SKIN_DEFS[c.skin].character;
    c.primary=SKIN_DEFS[c.skin].color;
  }
  c.bodyType=c.character==="humana"?"f":"m";
  settings.custom=sanitizeCustom(c);
  applyCustom();renderCustomizeControls();
  return settings.custom;
}
const CUSTOM_COLOR_FIELDS=[
  ["primary","Cor principal"],["detail","Detalhes"],["visor","Visor"],["lights","Luzes"],
  ["trailColor","Rastro do propulsor"],["weaponColor","Cor das armas"]];
const CUSTOM_CYCLE_FIELDS=[
  ["character","Personagem"],["skin","Skin do personagem"],
  ["bodyType","Corpo"],["helmet","Capacete/visor"],["antenna","Antena"],["backpack","Mochila/propulsor"],
  ["shoulders","Ombreiras"],["gloves","Luvas"],["boots","Botas"],["belt","Cinto"],
  ["emblem","Emblema"],["pattern","Padrão da armadura"],["trailShape","Formato do rastro"],
  ["weaponPattern","Skin das armas"]];
function renderCustomizeControls(){
  const box=$("customControls");if(!box)return;
  box.innerHTML="";
  for(const [key,label] of CUSTOM_CYCLE_FIELDS){
    const row=document.createElement("div");row.className="custom-row";
    const cur=CUSTOM_OPTIONS[key].find(o=>o[0]===settings.custom[key])||CUSTOM_OPTIONS[key][0];
    row.innerHTML=`<span>${label}</span>`;
    const btn=document.createElement("button");
    btn.className="custom-cycle";btn.dataset.custom=key;btn.textContent=cur[1]+" ›";
    btn.addEventListener("click",()=>{
      initAudio();
      const opts=CUSTOM_OPTIONS[key];
      const i=opts.findIndex(o=>o[0]===settings.custom[key]);
      setCustom(key,opts[(i+1)%opts.length][0]);SFX.ui();
    });
    row.appendChild(btn);box.appendChild(row);
  }
  for(const [key,label] of CUSTOM_COLOR_FIELDS){
    const row=document.createElement("div");row.className="custom-row custom-colors";
    row.innerHTML=`<span>${label}</span>`;
    const sw=document.createElement("div");sw.className="swatches";
    for(const col of CUSTOM_COLORS){
      const b=document.createElement("button");
      b.className="swatch"+(settings.custom[key]===col?" sel":"");
      b.style.background=col;b.dataset.customColor=key;b.dataset.color=col;
      b.setAttribute("aria-label",label+" "+col);
      b.addEventListener("click",()=>{initAudio();setCustom(key,col);SFX.ui();});
      sw.appendChild(b);
    }
    row.appendChild(sw);box.appendChild(row);
  }
}
function openCustomize(){
  initAudio();finishSplash();
  state.mode="customize";renderCustomizeControls();show("customize");
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  updateMusicGain();resize();
}
let previewFighter=null;
function drawCustomizePreview(){
  const cv=$("customPreview");if(!cv||state.mode!=="customize")return;
  const pc=cv.getContext("2d");
  if(!previewFighter){
    previewFighter=makeFighter(ROSTER[0],0);
    previewFighter.weapon="rifle";
    previewFighter.inv.rifle={mag:30,reserve:90,dur:100};
  }
  const f=previewFighter;
  f.look=Object.assign({},settings.custom);
  f.body=f.look.primary;f.accent=f.look.detail;f.visor=f.look.visor;
  f.x=0;f.y=0;f.vx=210;f.vy=0;f.onGround=true;f.facing=1;
  f.aim=-0.18+Math.sin(state.time*0.9)*0.22;
  f.aimPitch=Math.atan2(Math.sin(f.aim),Math.cos(f.aim));
  f.runPhase=state.time*7.5;f.shield=80;
  // prévia mostra a aura de coleta de escudo em ciclos (não permanente)
  const auraCycle=state.time%7;
  f.auraShieldT=auraCycle<2.4?3.6-auraCycle:0;f.auraHealT=0;f.auraHitT=0;
  const W=cv.width,H=cv.height;
  pc.clearRect(0,0,W,H);
  const bg=pc.createLinearGradient(0,0,0,H);
  bg.addColorStop(0,"rgba(42,17,96,0.95)");bg.addColorStop(1,"rgba(11,6,24,0.95)");
  pc.fillStyle=bg;pc.fillRect(0,0,W,H);
  pc.fillStyle="rgba(255,255,255,0.8)";
  for(let i=0;i<40;i++)pc.fillRect((i*67)%W,(i*41)%H,1.8,1.8);
  pc.fillStyle="rgba(125,243,255,0.25)";
  pc.beginPath();pc.ellipse(W/2,H*0.86,W*0.36,H*0.055,0,0,6.29);pc.fill();
  pc.strokeStyle="#7df3ff";pc.lineWidth=2;
  pc.beginPath();pc.ellipse(W/2,H*0.86,W*0.36,H*0.055,0,0,6.29);pc.stroke();
  if(spriteReady()){
    // prévia grande: modelo hero/skin da folha + retrato + capacete da
    // folha + aura de coleta em ciclos atrás do modelo (máscara)
    const heroH=H*0.72,feetY=H*0.865;
    const bobY=Math.sin(state.time*2.2)*3;
    if(f.auraShieldT>0){
      const look=settings.custom;
      const frameId=look.skin!=="base"?"skin/"+look.skin:look.character+"/hero";
      const tint=tintedMaskCanvas(frameId,"#2dbdff");
      const fr=spriteFrame(frameId);
      if(tint&&fr){
        const sc=(heroH*1.07)/fr.rect.h,feet=fr.anchors.feet;
        pc.save();pc.globalAlpha=clamp(f.auraShieldT/3.6,0.15,1)*0.75;
        pc.shadowColor="#2dbdff";pc.shadowBlur=22;
        pc.drawImage(tint,W/2-feet[0]*sc,feetY+bobY-feet[1]*sc,fr.rect.w*sc,fr.rect.h*sc);
        pc.restore();
      }
    }
    drawCharacterHero(pc,settings.custom,W/2,feetY+bobY,heroH);
    drawCharacterPortrait(pc,settings.custom.character,44,44,34);
    drawSheetHelmet(pc,settings.custom.helmet,W-42,42,52);
    pc.fillStyle="rgba(6,3,18,0.72)";
    rr(pc,10,H-34,W-20,24,12);pc.fill();
    pc.strokeStyle="rgba(125,243,255,0.7)";pc.lineWidth=1.2;
    rr(pc,10,H-34,W-20,24,12);pc.stroke();
    pc.fillStyle="#fff";pc.textAlign="center";
    pc.font="800 13px system-ui,sans-serif";
    const skinTxt=settings.custom.skin!=="base"?
      " · "+SKIN_DEFS[settings.custom.skin].label:"";
    pc.fillText(CHARACTER_LABELS[settings.custom.character]+skinTxt,W/2,H-18);
  }else{
    // sem atlas (reserva): prévia vetorial com o mesmo código do jogo
    const saved=ctx;ctx=pc;
    try{
      pc.save();pc.translate(W/2,H*0.52);pc.scale(2.35,2.35);
      drawAura(f);
      drawFighterBody(f);
      pc.restore();
    }finally{ctx=saved;}
  }
  const label=$("customPreviewLabel");
  if(label)label.textContent=CHARACTER_LABELS[settings.custom.character]+
    " · salva automaticamente e vale nas partidas";
}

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
    drawGunShape(ictx,id,1,player.look);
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
    if(f.team!=null&&o.team===f.team)continue;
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
  // Com os sprites da folha: empunhadura/boca vêm do quadro atual e da
  // arma desenhada (mira 360°), para o projétil nascer da ponta real.
  if(spriteReady()){
    const sPose=spriteAnimState(f),geo=spriteGunGeometry(f,sPose);
    if(geo){
      let bodyScaleX=1,bodyScaleY=1;
      if(f.landT>0){
        bodyScaleY=1-Math.sin(clamp(f.landT/0.18,0,1)*Math.PI)*0.10;
        bodyScaleX=1+(1-bodyScaleY)*0.8;
      }
      const toWorld=p=>({
        x:f.x+FIGHTER_BODY_SCALE*bodyScaleX*p[0],
        y:f.y+31+FIGHTER_BODY_SCALE*bodyScaleY*(p[1]-31),
      });
      return {runPose,leanRot:sPose.lean,spritePose:sPose,
        shoulderBack:geo.shoulderBack,shoulderFront:geo.shoulderFront,
        shoulderC:geo.shoulderC,gunLocal:geo.grip,muzzleLocal:geo.muzzle,
        ejectLocal:geo.eject,handBack:geo.handBack,handFront:geo.handFront,
        gunYAxis:geo.gunYAxis,bodyScaleX,bodyScaleY,toWorld,
        gun:toWorld(geo.grip),muzzle:toWorld(geo.muzzle),eject:toWorld(geo.eject)};
    }
  }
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
  inv.mag--;f.cooldown=w.rate*(state.event&&state.event.active&&state.event.id==="overload"?0.72:1);f.muzzle=80;f.recoilT=130;f.shootAnimT=0.16;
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
    if(d<w.splash+f.w/2&&lineOfSight(x,y,f.x,f.y-8)){ // parede protege da explosão
      const fall=1-(d/(w.splash+f.w/2))*0.65;
      damage(f,Math.round(w.dmg*fall),owner,weaponId,x,y);
      const a=Math.atan2(f.y-y,f.x-x);
      f.vx+=Math.cos(a)*380*fall;f.vy+=Math.sin(a)*380*fall-120;
    }
  }
}
function explodeBarrel(it,owner){
  if(!it.active)return false;
  it.active=false;it.respawnT=18;
  burst(it.x,it.y-28,46,"#ff8a3c",500,0.65,6,500);
  burst(it.x,it.y-28,24,"#ffd76a",340,0.5,5,300);
  burst(it.x,it.y-28,16,"#7df3ff",260,0.7,5,-100);
  state.shake=Math.min(16,state.shake+(nearPlayer(it,620)?10:3));
  sfxAt("explosion",it.x,it.y-28,1.05);
  for(const f of state.fighters){
    if(!f.alive)continue;
    const d=Math.hypot(f.x-it.x,(f.y-10)-(it.y-28));
    if(d<175&&lineOfSight(it.x,it.y-28,f.x,f.y-8)){ // parede protege do barril
      const fall=1-(d/175)*0.6;
      damage(f,Math.round(58*fall),owner&&owner!==f?owner:null,null,it.x,it.y-28);
      const a=Math.atan2(f.y-(it.y-28),f.x-it.x);
      f.vx+=Math.cos(a)*430*fall;f.vy+=Math.sin(a)*430*fall-170;
    }
  }
  // explosão em cadeia acende barris vizinhos
  for(const o of state.interactives)
    if(o!==it&&o.kind==="barrel"&&o.active&&Math.hypot(o.x-it.x,o.y-it.y)<190)
      setTimeout(()=>explodeBarrel(o,owner),140);
  return true;
}
function damage(victim,amount,attacker,weaponId,hitX,hitY){
  if(!victim.alive||amount<=0)return;
  // fogo amigo desligado nos modos em equipe
  if(attacker&&attacker!==victim&&attacker.team!=null&&attacker.team===victim.team)return;
  if(victim.spawnProtectT>0&&amount<900)return; // proteção breve ao renascer
  if(attacker&&attacker.dmgMul)amount=Math.round(amount*attacker.dmgMul);
  let left=amount;
  victim.shieldRegenT=6;
  if(victim.shield>0){
    const absorbed=Math.min(left,victim.shield*1.5);
    victim.shield=Math.max(0,Math.round((victim.shield-absorbed/1.5)*1000)/1000);
    left=Math.max(0,left-absorbed); if(left<0.01)left=0;victim.shieldHitT=0.32;
    if(absorbed>0){
      // aura azul SÓ quando o escudo absorve o dano, reagindo no impacto
      victim.auraHitT=0.5;
      victim.auraHitX=hitX==null?(attacker?attacker.x:victim.x):hitX;
      victim.auraHitY=hitY==null?(attacker?attacker.y:victim.y-8):hitY;
      sfxAt("shieldHit",victim.x,victim.y,victim.isPlayer?0.9:0.5);
    }
    // faíscas ciano saindo do ponto atingido, ao longo do contorno
    const ha=Math.atan2(victim.auraHitY-(victim.y-8),victim.auraHitX-victim.x);
    for(let i=0;i<7;i++){
      const a=ha+rand(-0.9,0.9);
      state.particles.push({x:victim.x+Math.cos(ha)*24,y:victim.y-8+Math.sin(ha)*38,
        vx:Math.cos(a)*rand(90,240),vy:Math.sin(a)*rand(90,240),
        life:rand(0.2,0.42),maxLife:0.42,color:"#7df3ff",size:rand(1.8,3.2),grav:0});
    }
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
  if(settings.dmgNumbers)
    addText(victim.x+rand(-12,12),victim.y-50,"-"+amount,victim.isPlayer?"#ff7a7a":"#ffe9a3",victim.isPlayer?19:16);
  burst(victim.x,victim.y-8,7,victim.body,240,0.35,3.5,600);
  if(attacker&&attacker.isPlayer&&!victim.isPlayer){state.hitmark=130;SFX.hit();}
  if(victim.isPlayer){
    SFX.hurt();state.dmgT=420;vibrate(28);
    if(attacker)state.dmgDir=Math.atan2(attacker.y-victim.y,attacker.x-victim.x);
  }
  if(victim.hp<=0)kill(victim,attacker,weaponId);
}
function kill(victim,attacker,weaponId){
  victim.hp=0;victim.alive=false;victim.deaths++;victim.deadT=0;victim.respawnT=2.6;
  victim.aiTarget=null;victim.auraShieldT=0;victim.auraHealT=0;victim.auraHitT=0;
  // morte em partículas da cor da própria armadura (fragmentos, não corpo caindo)
  const cols=[victim.look.primary,victim.look.detail,victim.look.lights,"#ffffff"];
  const n=settings.quality==="performance"?26:52;
  for(let i=0;i<n;i++){
    const a=rand(0,Math.PI*2),sp=rand(60,430);
    state.particles.push({x:victim.x+rand(-15,15),y:victim.y+rand(-34,30),
      vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-130,life:rand(0.5,1.15),maxLife:1.15,
      color:cols[i%cols.length],size:rand(2.2,5.6),grav:640,shape:i%3?"rect":"circle",
      rot:rand(0,6.28),vr:rand(-9,9)});
  }
  burst(victim.x,victim.y-10,14,victim.look.lights,300,0.5,3.4,200);
  sfxAt("death",victim.x,victim.y,0.95);
  if(state.core&&state.core.carrier===victim){
    state.core.carrier=null;state.core.x=victim.x;state.core.y=victim.y;
    addFeed("◆ O núcleo caiu!","#ffd76a");
  }
  if(attacker&&attacker!==victim){
    attacker.kills++;
    if((state.matchMode==="teams")&&attacker.team!=null)state.teamScore[attacker.team]++;
    addFeed(`${attacker.name} ▸ ${victim.name}  (${WEAPONS[weaponId]?WEAPONS[weaponId].name:""})`,
            attacker.isPlayer?"#ffd76a":victim.isPlayer?"#ff9a9a":"#d9d2ff");
    if(attacker.isPlayer){
      addText(player.x,player.y-84,"ABATE! +1","#ffd76a",24);
      SFX.killConfirm();vibrate([18,40,30]);state.killmark=320;state.hitmark=0;
      state.shake=Math.min(10,state.shake+2.5);
    }
  }else{
    addFeed(`${victim.name} caiu da estação`,"#d9d2ff");
  }
  if(state.matchMode==="waves"){
    if(victim.team===1){
      victim.respawnT=99999;
      state.wave.remaining=Math.max(0,state.wave.remaining-1);
      if(state.wave.remaining<=0&&player.alive){
        state.wave.betweenT=4.5;
        state.banner={text:"ONDA "+state.wave.n+" VENCIDA!",sub:"Respire… a próxima vem aí",t:3};
        addFeed("🌊 Onda "+state.wave.n+" vencida!","#51ff8a");SFX.wave();
        player.hp=Math.min(player.hpMax||100,player.hp+45);player.shield=Math.min(100,player.shield+50);
        for(const f of state.fighters)if(f.team===0&&f.alive){f.hp=Math.min(f.hpMax||100,f.hp+35);}
      }
    }
    if(victim.isPlayer)endMatch();
  }
  if(state.matchMode==="teams"&&state.teamScore.some(v=>v>=25))endMatch();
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
        if(f.hp>=(f.hpMax||100))continue;
        f.hp=Math.min(f.hpMax||100,f.hp+p.amount);f.healAnimT=0.85;f.auraHealT=3.6;
        for(let i=0;i<9;i++)state.fx.push({kind:"cross",x:f.x+rand(-24,24),y:f.y+rand(-6,26),
          t:-i*0.045,dur:0.8,color:"#51ff8a"});
        if(f.isPlayer){addText(f.x,f.y-64,"+"+p.amount+" VIDA","#51ff8a",19);SFX.heal();}
        else sfxAt("heal",f.x,f.y,0.55);
      }else if(p.kind==="shield"){
        if(f.shield>=100)continue;
        f.shield=Math.min(100,f.shield+p.amount);f.shieldAnimT=0.9;f.auraShieldT=3.6;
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
  f.portalCd=3;f.portalAnimT=0.45;f.aiTarget=null;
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
  const pers=f.personality||{aggression:1,heal:0.5,accuracy:0.82,portal:0.5,strafe:1,weaponPref:[]};
  ai.skill=clamp(pers.accuracy,0.5,0.99);
  if(ai.strafeT<=0){ai.strafe=Math.random()<0.5?-1:1;ai.strafeT=rand(0.7,1.8)/pers.strafe;}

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
      if(f.team!=null&&o.team===f.team)continue;        // nunca ataca a própria equipe
      const d=Math.sqrt(dist2(f.x,f.y,o.x,o.y));
      let score=d*(0.72+0.28*(o.hp+o.shield)/140)/pers.aggression;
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
    if(f.hp<30+pers.heal*45){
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
    if(!ai.goal&&target&&bestD>Math.pow(1750-pers.portal*750,2)&&f.portalCd<=0){
      const portal=[...PORTALS].sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(portal&&dist2(f.x,f.y,portal.x,portal.y)<820*820)ai.goalPortal=portal;
    }
    const pref=[...pers.weaponPref,"sniper","rail","rocket","grenade","plasma","heavy","energy","rifle","cryo","smg","shotgun","pistol"];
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
  // objetivos dos modos novos (bots jogam cada modo de verdade)
  if(state.matchMode==="core"&&state.core){
    const core=state.core,base=state.bases[f.team];
    if(core.carrier===f){goalX=base.x;goalY=base.y-40;}
    else if(core.carrier&&core.carrier.team===f.team){goalX=core.carrier.x-90;goalY=core.carrier.y;}
    else if(core.carrier){goalX=core.carrier.x;goalY=core.carrier.y;}
    else{goalX=core.x;goalY=core.y;}
    ai.goal=null;ai.goalPortal=null;
  }else if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;
    const off=(f.idx%3-1)*80;
    if(Math.hypot(f.x-z.x,f.y-z.y)>z.r*0.55||!target||Math.hypot(target.x-f.x,target.y-f.y)>520){
      goalX=z.x+off;goalY=z.y;ai.goal=null;ai.goalPortal=null;
    }
  }else if(state.matchMode==="waves"&&f.team===0&&player.alive){
    if(!target||Math.hypot(target.x-f.x,target.y-f.y)>700){
      goalX=player.x+(f.idx===1?-150:150);goalY=player.y;ai.goal=null;ai.goalPortal=null;
    }
  }

  const dx=goalX-f.x, dy=goalY-f.y;
  const distT=target?Math.hypot(target.x-f.x,target.y-f.y):9999;
  // visão de verdade: parede/porta fechada entre o bot e o alvo = sem tiro
  // (ele anda até o alvo/porta em vez de atirar na parede)
  const los=!!(target&&distT<920&&lineOfSight(f.x,f.y-12,target.x,target.y-12));

  let move=0;
  const modeGoal=state.matchMode==="core"||state.matchMode==="defend"||state.matchMode==="waves";
  if(ai.goal||ai.goalPortal||modeGoal){ move=Math.abs(dx)>24?Math.sign(dx):0; }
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
function insideShip(x,y){
  return !!(SHIP&&x>=SHIP.x&&x<=SHIP.x+SHIP.w&&y>=SHIP.y-30&&y<=SHIP.y+SHIP.h+30);
}
function gravityAt(x,y){
  // Fora da nave: gravidade do espaço (queda lenta, saltos altos, deriva).
  if(SHIP)return insideShip(x,y)?1:0.21;
  if(currentMap.id==="submersa")return 0.52;      // flutuação debaixo d'água
  if(state.event&&state.event.active&&state.event.id==="emp")
    return 0.52+0.24*Math.sin(state.time*2.3);    // gravidade instável do EMP
  if(state.event&&state.event.active&&state.event.id==="resonance")return 0.78;
  return 1;
}
function windAt(x,y){
  const ev=state.event;
  if(!ev||!ev.active)return 0;
  if(ev.id==="solar"&&SHIP&&!insideShip(x,y))return Math.sin(state.time*0.7)*260;
  if(ev.id==="blizzard")return Math.sin(state.time*0.9)*330;
  if(ev.id==="sandstorm")return 300+Math.sin(state.time*1.3)*140;
  if(ev.id==="current")return Math.sin(state.time*0.55)*300;
  return 0;
}
function spawnTrail(f,n){
  const look=f.look||DEFAULT_CUSTOM;
  for(let i=0;i<n;i++){
    const base={x:f.x+rand(-8,8),y:f.y+f.h/2-4,life:rand(0.28,0.55),maxLife:0.55,
      color:look.trailColor,size:rand(2.6,5),grav:-260};
    if(look.trailShape==="aneis"){
      base.vx=rand(-26,26)-f.vx*0.12;base.vy=rand(150,240);base.shape="ring";base.size=rand(5,9);
    }else if(look.trailShape==="faiscas"){
      base.vx=rand(-190,190)-f.vx*0.3;base.vy=rand(120,380);base.shape="rect";
      base.rot=rand(0,6.28);base.vr=rand(-12,12);base.grav=240;
    }else if(look.trailShape==="bolhas"){
      base.vx=rand(-55,55);base.vy=rand(70,170);base.shape="circle";base.grav=-520;
      base.life=rand(0.45,0.85);base.maxLife=0.85;
    }else{ // chama
      base.vx=rand(-75,75)-f.vx*0.25;base.vy=rand(230,440);
      if(i%3===0)base.color="#7df3ff";
    }
    state.particles.push(base);
  }
}
function jump(f){
  if(!f.alive)return false;
  const g=gravityAt(f.x,f.y);
  const lowG=g<0.6;
  if(f.onGround||f.coyoteT>0){
    f.vy=lowG?-585:-862;f.onGround=false;f.coyoteT=0;f.jumps=1;f.jumpBufferT=0;
    burst(f.x,f.y+f.h/2,7,"#cfc6ff",160,0.3,3);
    if(f.isPlayer)SFX.jump();else sfxAt("jump",f.x,f.y,0.4);
    return true;
  }
  if(f.jumps===1){
    f.vy=lowG?-545:-792;f.jumps=2;f.jumpBufferT=0;
    spawnTrail(f,settings.quality==="performance"?9:18);
    sfxAt("thruster",f.x,f.y,f.isPlayer?1:0.75);
    return true;
  }
  return false;
}
function allPlatforms(){
  const list=PLATFORMS.concat(state.elevators);
  if(state.shortcut&&state.shortcut.t>0)list.push(state.shortcut);
  return list;
}
function moveFighter(f,dt,moveDir){
  const slowMul=f.slowT>0?0.45:1;
  const maxSpeed=(f.isPlayer?398:338*f.ai.skill)*(f.speedMul||1)*slowMul;
  const wasGround=f.onGround, prevVy=f.vy;
  f.prevX=f.x;f.prevY=f.y;
  const g=gravityAt(f.x,f.y);
  const wasInShip=f.inShip;
  f.inShip=SHIP?insideShip(f.x,f.y):true;
  f.gravityZone=g<0.6?"low":"normal";
  if(SHIP&&f.isPlayer&&wasInShip!==f.inShip&&state.mode==="playing"){
    // câmara de descompressão: vapor + aviso discreto
    state.gravityWarnT=2.6;
    state.banner={text:f.inShip?"GRAVIDADE NORMAL":"⚠ GRAVIDADE BAIXA",
      sub:f.inShip?"Bem-vindo de volta à nave":"Você está fora da nave — saltos longos!",
      t:2.2,small:true};
    sfxAt("airlock",f.x,f.y,1);
    for(let i=0;i<22;i++)
      state.particles.push({x:f.x+rand(-26,26),y:f.y+rand(-30,34),vx:rand(-70,70),
        vy:rand(-50,50),life:rand(0.4,0.9),maxLife:0.9,color:"rgba(230,248,255,0.9)",
        size:rand(3,7),grav:-60});
  }
  const slippery=currentMap.id==="gelo"&&f.onGround;
  const targetVx=clamp(moveDir,-1,1)*maxSpeed;
  let accel=f.onGround?(moveDir!==0?3900:3600):2500;
  if(slippery)accel*=0.42;                       // gelo escorrega
  if(g<0.6&&!f.onGround)accel=1900;              // controle responsivo no espaço
  f.vx+=clamp(targetVx-f.vx,-accel*dt,accel*dt);
  if(moveDir!==0&&(f.isPlayer||!f.ai.target))f.facing=Math.sign(moveDir);
  const wind=windAt(f.x,f.y);
  if(wind&&!f.onGround)f.vx+=wind*dt;
  else if(wind)f.vx+=wind*0.35*dt;
  if(g<0.6&&!f.onGround)f.vx*=Math.pow(0.55,dt); // leve deriva, sem perder controle
  f.vy=Math.min(f.vy+GRAV*g*dt,g<0.6?300:1250);
  const prevBottom=f.y+f.h/2;
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  f.x=clamp(f.x,52,WORLD.w-52);
  f.y=Math.max(f.y,36);
  f.onGround=false;f.standingOn=null;
  // plataformas one-way + elevadores + atalho do painel
  if(f.vy>=0){
    for(const p of allPlatforms()){
      if(f.x+f.w/2>p.x+4&&f.x-f.w/2<p.x+p.w-4){
        const bottom=f.y+f.h/2;
        if(prevBottom<=p.y+14&&bottom>=p.y){
          f.y=p.y-f.h/2;f.vy=0;f.onGround=true;f.jumps=0;f.standingOn=p;break;
        }
      }
    }
  }
  // paredes divisórias e portas: colisão sólida de verdade, sem prender
  if(resolveFighterSolids(f)){f.onGround=true;f.jumps=0;f.standingOn=null;}
  if(f.onGround){
    f.coyoteT=0.11;
    if(!wasGround&&prevVy>260){
      f.landT=0.18;
      burst(f.x,f.y+f.h/2,Math.min(12,4+prevVy/90),"#b9a8ff",170,0.32,3);
      if(prevVy>520)sfxAt("land",f.x,f.y,f.isPlayer?0.9:0.45);
    }
    if(f.isPlayer&&f.jumpBufferT>0)jump(f);
  }else if(wasGround&&f.jumps===0){
    f.jumps=1; // saiu da borda: ainda tem o propulsor
  }
  // retorno seguro: caiu longe da nave / do mundo -> cabo de segurança
  // traz de volta até a plataforma da quilha (sem bater no fundo do casco)
  if(SHIP&&!f.inShip&&f.y+f.h/2>1630){
    f.vy=Math.min(f.vy,-420);
    if(f.x>SHIP.x&&f.x<SHIP.x+SHIP.w)
      f.vx+=clamp(1700-f.x,-1,1)*900*dt; // mira a plataforma da quilha
    if(f.isPlayer&&state.gravityWarnT<=0){
      state.banner={text:"CABO DE SEGURANÇA",sub:"Trazendo você de volta para a nave",t:1.8,small:true};
      state.gravityWarnT=2;
    }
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
  if(f.portalAnimT>0)f.portalAnimT=Math.max(0,f.portalAnimT-dt);
  if(f.spawnAnimT>0)f.spawnAnimT=Math.max(0,f.spawnAnimT-dt);
  if(f.shootAnimT>0)f.shootAnimT-=dt;
  if(f.pickupAnimT>0)f.pickupAnimT-=dt;
  if(f.shieldAnimT>0)f.shieldAnimT-=dt;
  if(f.healAnimT>0)f.healAnimT-=dt;
  if(f.shieldHitT>0)f.shieldHitT-=dt;
  if(f.landT>0)f.landT-=dt;
  if(f.auraShieldT>0)f.auraShieldT-=dt;
  if(f.auraHealT>0)f.auraHealT-=dt;
  if(f.auraHitT>0)f.auraHitT-=dt;
  if(f.padCd>0)f.padCd-=dt;
  // rastro do propulsor enquanto sobe com o pulo duplo
  if(f.alive&&!f.onGround&&f.jumps===2&&f.vy<170){
    f.trailT-=dt;
    if(f.trailT<=0){f.trailT=settings.quality==="performance"?0.05:0.028;spawnTrail(f,2);}
  }
  if(f.swapAnimT>0)f.swapAnimT-=dt;
  if(f.coyoteT>0&&!f.onGround)f.coyoteT-=dt;
  if(f.jumpBufferT>0)f.jumpBufferT-=dt;
  if(f.reloadT>0){
    // sobrecarga do reator: recarrega bem mais rápido também
    const reloadMul=state.event&&state.event.active&&state.event.id==="overload"?1.45:1;
    f.reloadT-=dt*1000*reloadMul;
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
    const wavesEnemy=state.matchMode==="waves"&&f.team===1;
    if(f.respawnT<=0&&state.mode==="playing"&&!wavesEnemy&&!(state.matchMode==="waves"&&f.isPlayer))
      spawnFighter(f,false);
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
      const prevX=b.x,prevY=b.y;
      b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
      if(b.weapon==="rocket"&&Math.random()<dt*10)
        state.particles.push({x:b.x,y:b.y,vx:rand(-30,30),vy:rand(-30,30),life:0.24,maxLife:0.24,color:"#ffb35c",size:3.4,grav:-160});
      if(b.x<16||b.x>WORLD.w-16||b.y<8||b.y>WORLD.h-4){
        if(b.explosive)explode(clamp(b.x,24,WORLD.w-24),clamp(b.y,24,WORLD.h-24),b.owner,b.weapon);
        dead=true;break;
      }
      // paredes e portas fechadas param o projétil (cobertura de verdade);
      // nem o lança de íons atravessa parede — ele perfura lutadores, não casco
      let hitSolid=null;
      solidsEachNear(Math.min(prevX,b.x)-4,Math.min(prevY,b.y)-4,
        Math.abs(b.x-prevX)+8,Math.abs(b.y-prevY)+8,r=>{
          if(segmentIntersectsRect(prevX,prevY,b.x,b.y,r)){hitSolid=r;return true;}
          return false;
        });
      if(hitSolid){
        if(b.explosive)explode(prevX,prevY,b.owner,b.weapon);
        else burst(b.x,b.y,5,hitSolid.kind==="door"?"#bffcff":"#ffe9a3",200,0.25,2.5);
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
      for(const it of state.interactives){
        if(it.kind!=="barrel"||!it.active)continue;
        if(Math.abs(b.x-it.x)<24&&b.y>it.y-58&&b.y<it.y+4){
          it.hp-=b.dmg;burst(b.x,b.y,6,"#ffb35c",220,0.3,3);
          if(it.hp<=0)explodeBarrel(it,b.owner);
          if(!b.pierce)dead=true;
          break;
        }
      }
      if(dead)break;
      for(const f of state.fighters){
        if(!f.alive||f===b.owner||b.hitSet.has(f))continue;
        if(Math.abs(b.x-f.x)<f.w/2+4&&b.y>f.y-f.h/2-4&&b.y<f.y+f.h/2+4){
          b.hitSet.add(f);
          if(b.explosive){explode(b.x,b.y,b.owner,b.weapon);dead=true;}
          else{
            damage(f,b.dmg,b.owner,b.weapon,b.x,b.y);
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

// ---------------------------------------------------------------- eventos dos mapas (v0.7)
// Bem mais visuais: aviso grande com nome/descrição e contagem regressiva,
// barra de duração, alarmes nas bordas da tela e um efeito de tela/mapa
// inconfundível por evento — sem tirar a legibilidade da partida.
const MAP_EVENTS={
  aurora:{id:"solar",icon:"☀",name:"TEMPESTADE SOLAR",color:"#ffd76a",rgb:"255,190,80",
    desc:"Raios solares lá fora — dentro da nave é seguro!",dur:18},
  hangar:{id:"overload",icon:"⚡",name:"SOBRECARGA DO REATOR",color:"#ffb35c",rgb:"255,150,60",
    desc:"Energia no máximo: armas atiram e recarregam mais rápido!",dur:18},
  neon:{id:"blackout",icon:"🌃",name:"APAGÃO NEON",color:"#ff6ee7",rgb:"255,110,231",
    desc:"A cidade apagou — guie-se pelos brilhos e tiros!",dur:18},
  gruta:{id:"resonance",icon:"◆",name:"RESSONÂNCIA PRISMA",color:"#2dd4bf",rgb:"45,212,191",
    desc:"Cristais vibrando: gravidade leve e portais livres!",dur:18},
  gelo:{id:"blizzard",icon:"❄",name:"NEVASCA",color:"#a5f3fc",rgb:"165,243,252",
    desc:"Vento forte empurrando todo mundo na lua de gelo!",dur:18},
  deserto:{id:"sandstorm",icon:"🏜",name:"TEMPESTADE DE AREIA",color:"#fbbf24",rgb:"251,191,36",
    desc:"Areia e vento varrendo a colônia do deserto!",dur:18},
  submersa:{id:"current",icon:"🌊",name:"CORRENTEZA FORTE",color:"#38c8ff",rgb:"56,200,255",
    desc:"A correnteza empurra os lutadores de um lado para o outro!",dur:18},
  cidade:{id:"emp",icon:"⚡",name:"PULSO EMP",color:"#c4b5fd",rgb:"167,139,250",
    desc:"Gravidade instável na cidade abandonada — segure-se!",dur:18},
};
function triggerEvent(force){
  const def=MAP_EVENTS[currentMap.id];
  if(!def||state.event)return null;
  state.event={id:def.id,icon:def.icon,name:def.name,desc:def.desc,
    color:def.color,rgb:def.rgb,mapName:currentMap.name,
    phase:force?"active":"warning",active:!!force,
    warnT:force?0:3,t:def.dur,dur:def.dur,total:def.dur,age:0};
  state.banner={text:def.icon+" "+def.name,sub:def.desc,t:3.2,event:true};
  addFeed(def.icon+" "+def.name+" — "+def.desc,"#ffd76a");
  SFX.alarm();
  return state.event;
}
// Progresso do evento para a barra de duração / contagem (testável).
function eventProgress(ev){
  if(!ev)return null;
  if(ev.phase==="warning")
    return {phase:"warning",countdown:Math.max(0,Math.ceil(ev.warnT)),
      frac:clamp(1-ev.warnT/3,0,1)};
  return {phase:"active",countdown:Math.max(0,Math.ceil(ev.t)),
    frac:clamp(1-ev.t/ev.dur,0,1),remaining:clamp(ev.t/ev.dur,0,1)};
}
function updateEvent(dt){
  if(state.mode!=="playing")return;
  if(!state.event){
    state.eventNext-=dt;
    if(state.eventNext<=0)triggerEvent(false);
    return;
  }
  const ev=state.event;ev.age+=dt;
  if(ev.phase==="warning"){
    ev.warnT-=dt;
    if(ev.warnT<=0){
      ev.phase="active";ev.active=true;ev.t=ev.dur;
      SFX.alarm();
      if(ev.id==="resonance")for(const f of state.fighters)f.portalCd=0;
      if(player&&player.alive)addText(player.x,player.y-96,ev.icon+" "+ev.name+"!",ev.color,22);
    }
    return;
  }
  ev.t-=dt;
  // partículas do efeito perto da câmera (baratas, limitadas por qualidade)
  const density=settings.quality==="performance"?0.45:1;
  const camX=state.cam.x,camY=state.cam.y;
  const spawn=(n,make)=>{for(let i=0;i<n;i++)if(Math.random()<density)state.particles.push(make());};
  if(ev.id==="overload"){
    spawn(2,()=>{const a=rand(0,6.28);
      return {x:1700+Math.cos(a)*150,y:875+Math.sin(a)*150,
        vx:Math.cos(a)*rand(180,420),vy:Math.sin(a)*rand(180,420),
        life:0.34,maxLife:0.34,color:"#ffb35c",size:3,grav:0};});
  }else if(ev.id==="solar"){
    spawn(2,()=>({x:camX+rand(-900,900),y:camY+rand(-520,200),
      vx:rand(260,520),vy:rand(120,260),life:rand(0.5,1),maxLife:1,
      color:"#ffd76a",size:rand(2,4),grav:0}));
    // faíscas no escudo de quem está fora da nave
    for(const f of state.fighters)
      if(f.alive&&SHIP&&!insideShip(f.x,f.y)&&Math.random()<dt*7)
        state.particles.push({x:f.x+rand(-22,22),y:f.y+rand(-34,30),
          vx:rand(-120,120),vy:rand(-120,60),life:0.3,maxLife:0.3,
          color:"#7df3ff",size:2.6,grav:0});
  }else if(ev.id==="blizzard"||ev.id==="sandstorm"){
    const wind=windAt(camX,camY);
    spawn(3,()=>({x:camX-Math.sign(wind||1)*rand(500,950),y:camY+rand(-480,480),
      vx:wind*rand(1.4,2.2),vy:rand(-36,80),life:rand(0.7,1.3),maxLife:1.3,
      color:ev.id==="blizzard"?"#eaffff":"#f5c97a",size:rand(1.8,3.6),grav:0}));
  }else if(ev.id==="current"){
    const wind=windAt(camX,camY);
    spawn(2,()=>({x:camX-Math.sign(wind||1)*rand(500,950),y:camY+rand(-480,480),
      vx:wind*rand(1.1,1.8),vy:rand(-70,-16),life:rand(0.8,1.5),maxLife:1.5,
      color:"#bffcff",size:rand(2.4,5),grav:-120,shape:"ring"}));
  }else if(ev.id==="resonance"){
    spawn(1,()=>({x:camX+rand(-820,820),y:camY+rand(-420,420),
      vx:rand(-26,26),vy:rand(-90,-30),life:rand(0.7,1.4),maxLife:1.4,
      color:Math.random()<0.5?"#2dd4bf":"#c4b5fd",size:rand(2.4,4.4),grav:-60}));
  }else if(ev.id==="emp"){
    spawn(2,()=>({x:camX+rand(-850,850),y:camY+rand(-460,460),
      vx:rand(-190,190),vy:rand(-190,190),life:rand(0.2,0.45),maxLife:0.45,
      color:"#c4b5fd",size:rand(1.8,3.2),grav:0}));
  }else if(ev.id==="blackout"){
    spawn(1,()=>({x:camX+rand(-850,850),y:camY+rand(-420,420),
      vx:rand(-40,40),vy:rand(-60,-14),life:rand(0.6,1.2),maxLife:1.2,
      color:Math.random()<0.5?"#ff6ee7":"#38c8ff",size:rand(2,3.6),grav:0}));
  }
  if(ev.t<=0){
    state.event=null;state.eventNext=rand(48,72);
    addFeed("O evento passou. A arena voltou ao normal.","#bffcff");
    SFX.panel(0.8,0);
  }
}
// Estado do sensor da porta (v0.7): vermelho fechada, amarelo abrindo/
// fechando ou com alguém chegando, verde aberta. Testável e usado no desenho.
function doorSensorState(d,near){
  if(d.open>=0.85)return "green";
  if(near||d.open>0.04)return "yellow";
  return "red";
}
function updateDoorsElevators(dt){
  for(const d of state.doors){
    // sensor: abre rápido quando qualquer lutador (jogador ou bot) chega em
    // frente, segura aberta um instante depois de passar e nunca fecha em
    // cima de quem está no vão.
    let near=false,inDoorway=false;
    for(const f of state.fighters){
      if(!f.alive)continue;
      const feet=f.y+f.h/2,head=f.y-f.h/2;
      if(Math.abs(f.x-d.x)<178&&feet>d.y-d.h-34&&head<d.y+18)near=true;
      if(Math.abs(f.x-d.x)<DOOR_W/2+f.w/2+6&&feet>d.y-d.h&&head<d.y)inDoorway=true;
      if(near&&inDoorway)break;
    }
    if(near)d.holdT=0.55;
    else if(d.holdT>0)d.holdT-=dt;
    const wantOpen=near||inDoorway||d.holdT>0;
    const before=d.open;
    d.open=clamp(d.open+(wantOpen?3.2:-1.7)*dt,0,1);
    d.sensor=doorSensorState(d,near);
    if(before<0.12&&d.open>=0.12)sfxAt("door",d.x,d.y-60,0.65);
    if(before>0.88&&d.open<=0.88&&d.airlock){
      // câmara de descompressão soltando vapor ao fechar
      for(let i=0;i<10;i++)
        state.particles.push({x:d.x+rand(-20,20),y:d.y-rand(6,90),vx:rand(-46,46),
          vy:rand(-30,30),life:rand(0.35,0.8),maxLife:0.8,
          color:"rgba(230,248,255,0.85)",size:rand(2.6,5.6),grav:-50});
    }
  }
  for(const e of state.elevators){
    e.dy=0;
    if(e.waitT>0){e.waitT-=dt;continue;}
    const riders=state.fighters.filter(f=>f.alive&&f.standingOn===e);
    const callers=state.fighters.filter(f=>f.alive&&Math.abs(f.x-(e.x+e.w/2))<95&&
      Math.abs((f.y+f.h/2)-e.y)>70&&Math.abs((f.y+f.h/2)-e.y)<430);
    let dir=e.dir;
    if(riders.length){
      // leva quem está em cima para o outro extremo (ou para onde ele quer ir)
      const r=riders[0];
      const wantUp=r.isPlayer?(keys["w"]||keys["arrowup"]):(r.ai&&r.ai.wantJump);
      dir=wantUp?-1:(e.y<=e.yTop+4?1:e.y>=e.yBottom-4?-1:e.dir);
      if(Math.abs(e.y-e.yTop)<6)dir=1;
      if(Math.abs(e.y-e.yBottom)<6)dir=-1;
    }else if(callers.length){
      dir=callers[0].y+f0(callers[0])<e.y?-1:1;
    }
    function f0(f){return f.h/2;}
    const oldY=e.y;
    e.y=clamp(e.y+dir*e.speed*dt,e.yTop,e.yBottom);
    e.dy=e.y-oldY;e.dir=dir;
    if(e.dy!==0){
      for(const f of riders){f.y+=e.dy;f.vy=0;f.onGround=true;f.jumps=0;}
      if(riders.some(f=>f.isPlayer)&&Math.random()<dt*1.4)sfxAt("elevator",e.x,e.y,0.7);
    }
    if((e.y<=e.yTop||e.y>=e.yBottom)&&riders.length===0)e.waitT=0.7;
  }
}
function updateInteractives(dt){
  for(const it of state.interactives){
    if(it.kind==="barrel"&&!it.active){
      it.respawnT-=dt;
      if(it.respawnT<=0){it.active=true;it.hp=30;burst(it.x,it.y-28,12,"#ffb35c",200,0.4,3);}
      continue;
    }
    if(it.cd>0)it.cd-=dt;
    for(const f of state.fighters){
      if(!f.alive)continue;
      if(it.kind==="pad"&&it.cd<=0&&f.padCd<=0&&Math.abs(f.x-it.x)<46&&
         Math.abs((f.y+f.h/2)-it.y)<26&&f.vy>=-60){
        f.vy=-1180;f.onGround=false;f.jumps=1;f.padCd=0.8;it.cd=0.35;
        spawnTrail(f,10);sfxAt("launch",it.x,it.y,f.isPlayer?1:0.8);
        if(f.isPlayer)addText(f.x,f.y-70,"🚀 LANÇAMENTO!","#bffcff",17);
      }
      if(it.kind==="panel"&&it.cd<=0&&Math.abs(f.x-it.x)<58&&Math.abs(f.y-(it.y-40))<76){
        it.cd=25;
        // painel abre atalho: plataforma-ponte temporária no centro do mapa
        state.shortcut={x:WORLD.w/2-330,y:980,w:660,h:22,t:25,shortcut:true};
        sfxAt("panel",it.x,it.y,f.isPlayer?1:0.8);
        addFeed("⚙ "+f.name+" abriu um atalho no centro!","#7df3ff");
        if(f.isPlayer)addText(f.x,f.y-76,"ATALHO ABERTO!","#7df3ff",18);
        burst(it.x,it.y-46,18,"#7df3ff",260,0.45,3.4);
      }
    }
  }
  if(state.shortcut){state.shortcut.t-=dt;if(state.shortcut.t<=0)state.shortcut=null;}
}
function updateModeObjectives(dt){
  if(state.matchMode==="core"&&state.core){
    const core=state.core;
    if(core.carrier){
      if(!core.carrier.alive){core.carrier=null;}
      else{
        core.x=core.carrier.x;core.y=core.carrier.y-52;
        const base=state.bases[core.carrier.team];
        if(Math.hypot(core.carrier.x-base.x,core.carrier.y-base.y)<150){
          state.teamScore[core.carrier.team]++;
          addFeed("◆ "+core.carrier.name+" entregou o núcleo! "+state.teamScore[0]+" x "+state.teamScore[1],"#ffd76a");
          if(core.carrier.isPlayer){addText(player.x,player.y-90,"NÚCLEO ENTREGUE! +1","#ffd76a",24);vibrate([30,50,30]);}
          SFX.core();burst(base.x,base.y-60,36,"#ffd76a",380,0.7,4.5);
          core.carrier=null;core.x=core.homeX;core.y=core.homeY;
          if(state.teamScore.some(v=>v>=3))endMatch();
        }
      }
    }
    if(!core.carrier){
      for(const f of state.fighters){
        if(f.alive&&Math.hypot(f.x-core.x,f.y-core.y)<64){
          core.carrier=f;
          addFeed("◆ "+f.name+" pegou o núcleo!","#ffd76a");SFX.core();
          if(f.isPlayer)addText(f.x,f.y-84,"LEVE O NÚCLEO À SUA BASE!","#ffd76a",19);
          break;
        }
      }
    }
  }
  if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;z.rotateT-=dt;
    if(z.rotateT<=0){
      z.rotateT=45;
      placeDefendZone(false);
      addFeed("◎ A área de defesa mudou de lugar!","#7df3ff");SFX.panel(1,0);
    }
    for(const f of state.fighters){
      if(f.alive&&Math.hypot(f.x-z.x,f.y-z.y)<z.r){
        f.zonePts+=dt*2.2;
        if(Math.random()<dt*3)
          state.particles.push({x:f.x+rand(-20,20),y:f.y+30,vx:0,vy:-120,life:0.6,maxLife:0.6,color:"#7df3ff",size:2.6,grav:-160});
        if(f.zonePts>=100){endMatch();break;}
      }
    }
  }
  if(state.matchMode==="waves"&&state.wave.betweenT>0){
    state.wave.betweenT-=dt;
    if(state.wave.betweenT<=0&&player.alive){startWave(state.wave.n+1);SFX.wave();}
  }
}
function update(dt){
  state.time+=dt;
  if(state.banner){state.banner.t-=dt;if(state.banner.t<=0)state.banner=null;}
  if(state.gravityWarnT>0)state.gravityWarnT-=dt;
  if(state.killmark>0)state.killmark-=dt*1000;
  if(state.mode==="playing"){
    if(state.matchMode!=="waves"){
      state.timeLeft-=dt;
      if(state.timeLeft<=0){state.timeLeft=0;endMatch();return;}
    }
    updateEvent(dt);updateDoorsElevators(dt);updateInteractives(dt);updateModeObjectives(dt);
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
    if(p.vr)p.rot=(p.rot||0)+p.vr*dt;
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
  const starCount=settings.quality==="performance"?110:STARS.length;
  for(let si=0;si<starCount;si++){const s=STARS[si];
    const x=((s.x*VW*1.4-state.cam.x*s.p)%(VW+8)+VW+8)%(VW+8)-4;
    const y=((s.y*VH*1.3-state.cam.y*s.p*0.6)%(VH+8)+VH+8)%(VH+8)-4;
    ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*1.4+s.tw));
    ctx.fillStyle="#e8f6ff";ctx.beginPath();ctx.arc(x,y,s.r,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  // planeta com anel (parallax) — não no deserto (tem sol) nem submerso
  const showPlanet=!["desert","underwater"].includes(th.prop);
  const px=VW*0.78-state.cam.x*0.04, py=VH*0.30-state.cam.y*0.028,
    pr=Math.min(VW,VH)*(th.prop==="ice"||th.prop==="ruin"?0.19:0.30);
  if(showPlanet){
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
  }
  // lua
  const mx=VW*0.10-state.cam.x*0.055,my=VH*0.16-state.cam.y*0.038;
  ctx.fillStyle="#d9e6ff";ctx.beginPath();ctx.arc(mx,my,17,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(120,140,190,0.55)";
  ctx.beginPath();ctx.arc(mx-5,my-3,4,0,6.29);ctx.arc(mx+6,my+6,3,0,6.29);ctx.fill();
  // silhuetas de fundo: estação/cidade só onde faz sentido; nos outros
  // mapas, montanhas de gelo, dunas ou rochas submersas
  if(["ice","desert","underwater"].includes(th.prop)){
    for(let i=0;i<6;i++){
      const bx=((i*430-state.cam.x*0.14)%(VW+520)+VW+520)%(VW+520)-260;
      const bh=120+((i*83)%170),by=VH*0.98-state.cam.y*0.03;
      ctx.fillStyle=th.prop==="desert"?"rgba(90,50,20,0.55)"
        :th.prop==="ice"?"rgba(30,80,110,0.55)":"rgba(6,40,58,0.65)";
      ctx.beginPath();ctx.moveTo(bx-190,by);
      ctx.quadraticCurveTo(bx-40,by-bh,bx+60,by-bh*0.72);
      ctx.quadraticCurveTo(bx+150,by-bh*0.4,bx+210,by);ctx.closePath();ctx.fill();
      if(th.prop==="ice"){
        ctx.fillStyle="rgba(230,250,255,0.8)";
        ctx.beginPath();ctx.moveTo(bx-72,by-bh*0.86);ctx.lineTo(bx-40,by-bh);
        ctx.lineTo(bx-6,by-bh*0.84);ctx.lineTo(bx-30,by-bh*0.74);
        ctx.lineTo(bx-48,by-bh*0.8);ctx.closePath();ctx.fill();
      }
    }
  }else{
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
  // fundos animados próprios dos mapas novos
  if(th.prop==="ice"){
    // aurora boreal ondulando + neve caindo
    for(let band=0;band<3;band++){
      ctx.beginPath();
      for(let x=0;x<=VW;x+=28){
        const y=VH*(0.10+band*0.07)+Math.sin(x*0.008+state.time*0.7+band*1.7)*26;
        x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.strokeStyle=band===1?"rgba(167,139,250,0.35)":"rgba(81,255,190,0.42)";
      ctx.lineWidth=15-band*3;ctx.lineCap="round";ctx.stroke();
    }
    ctx.fillStyle="rgba(255,255,255,0.85)";
    const snowN=settings.quality==="performance"?26:60;
    for(let i=0;i<snowN;i++){
      const x=((i*137+state.time*(22+(i%5)*7))%(VW+30)+VW+30)%(VW+30)-15;
      const y=((i*89+state.time*(38+(i%4)*13))%(VH+24)+VH+24)%(VH+24)-12;
      ctx.beginPath();ctx.arc(x,y,1.4+(i%3)*0.7,0,6.29);ctx.fill();
    }
  }else if(th.prop==="desert"){
    // sol grande + poeira voando
    const sx=VW*0.16-state.cam.x*0.03,sy=VH*0.24;
    const sg=ctx.createRadialGradient(sx,sy,6,sx,sy,150);
    sg.addColorStop(0,"rgba(255,240,200,0.95)");sg.addColorStop(0.35,"rgba(255,180,80,0.55)");
    sg.addColorStop(1,"rgba(255,140,40,0)");
    ctx.fillStyle=sg;ctx.beginPath();ctx.arc(sx,sy,150,0,6.29);ctx.fill();
    ctx.fillStyle="#fff3d6";ctx.beginPath();ctx.arc(sx,sy,34,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(255,215,160,0.5)";ctx.lineWidth=2.4;ctx.lineCap="round";
    for(let i=0;i<16;i++){
      const x=((i*211-state.time*(90+(i%4)*35))%(VW+160)+VW+160)%(VW+160)-80;
      const y=VH*(0.55+(i%6)*0.07)+Math.sin(state.time*2+i)*6;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+42+(i%3)*16,y-4);ctx.stroke();
    }
  }else if(th.prop==="underwater"){
    // raios de luz da superfície + bolhas subindo + peixes
    for(let i=0;i<5;i++){
      const x=VW*(0.1+i*0.2)+Math.sin(state.time*0.4+i)*22-state.cam.x*0.02;
      const lg=ctx.createLinearGradient(x,0,x+70,VH);
      lg.addColorStop(0,"rgba(160,240,255,0.20)");lg.addColorStop(1,"rgba(160,240,255,0)");
      ctx.fillStyle=lg;ctx.beginPath();
      ctx.moveTo(x,0);ctx.lineTo(x+46,0);ctx.lineTo(x+120,VH);ctx.lineTo(x+30,VH);ctx.closePath();ctx.fill();
    }
    ctx.strokeStyle="rgba(200,250,255,0.75)";ctx.lineWidth=1.6;
    const bubN=settings.quality==="performance"?18:42;
    for(let i=0;i<bubN;i++){
      const x=((i*157+Math.sin(state.time+i)*16)%(VW+30)+VW+30)%(VW+30)-15;
      const y=VH-(((i*113+state.time*(26+(i%5)*10))%(VH+40)+VH+40)%(VH+40))+20;
      ctx.beginPath();ctx.arc(x,y,2+(i%4)*1.5,0,6.29);ctx.stroke();
    }
    for(let i=0;i<7;i++){
      const dir=i%2?-1:1,span=VW+220;
      const x=((state.time*(34+i*7)*dir+i*330)%span+span)%span-110;
      const y=VH*(0.22+(i%4)*0.16)+Math.sin(state.time*1.6+i*2)*10;
      ctx.save();ctx.translate(x,y);ctx.scale(dir,1);
      ctx.fillStyle="rgba(10,40,60,0.85)";
      ctx.beginPath();ctx.ellipse(0,0,17,6,0,0,6.29);ctx.fill();
      ctx.beginPath();ctx.moveTo(-15,0);ctx.lineTo(-25,-7+Math.sin(state.time*7+i)*2);
      ctx.lineTo(-25,7-Math.sin(state.time*7+i)*2);ctx.closePath();ctx.fill();
      ctx.fillStyle="#bffcff";ctx.beginPath();ctx.arc(10,-1.5,1.8,0,6.29);ctx.fill();
      ctx.restore();
    }
  }else if(th.prop==="ruin"){
    // chuva fina + névoa baixa + janelas distantes piscando
    ctx.strokeStyle="rgba(180,210,240,0.4)";ctx.lineWidth=1.4;ctx.lineCap="round";
    const rainN=settings.quality==="performance"?30:70;
    ctx.beginPath();
    for(let i=0;i<rainN;i++){
      const x=((i*97+state.time*130)%(VW+60)+VW+60)%(VW+60)-30;
      const y=((i*71+state.time*520)%(VH+50)+VH+50)%(VH+50)-25;
      ctx.moveTo(x,y);ctx.lineTo(x-5,y+15);
    }
    ctx.stroke();
    for(let i=0;i<4;i++){
      const x=((i*520-state.time*16-state.cam.x*0.06)%(VW+560)+VW+560)%(VW+560)-280;
      const fg=ctx.createRadialGradient(x,VH*0.88,10,x,VH*0.88,300);
      fg.addColorStop(0,"rgba(190,210,235,0.16)");fg.addColorStop(1,"rgba(190,210,235,0)");
      ctx.fillStyle=fg;ctx.fillRect(x-300,VH*0.88-120,600,240);
    }
  }
  // cometas com cauda longa (além dos meteoros curtos)
  for(let i=0;i<2;i++){
    const phase=((state.time*0.55+i*5.3)%11)/11;
    if(phase<0.2){
      const mp=phase/0.2,cx=VW*(0.85-mp*0.75),cy=VH*(0.06+mp*0.34)+i*70;
      const grad=ctx.createLinearGradient(cx,cy,cx+190,cy-76);
      grad.addColorStop(0,"rgba(255,255,255,0.95)");
      grad.addColorStop(0.25,"rgba(125,243,255,0.55)");grad.addColorStop(1,"rgba(125,243,255,0)");
      ctx.strokeStyle=grad;ctx.lineWidth=4.6;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+190,cy-76);ctx.stroke();
      ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(cx,cy,4.4,0,6.29);ctx.fill();
    }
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
    if(st.kind==="antenna"){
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
    }else if(st.kind==="solarWing"||st.kind==="solarFarm"){
      // asa de painéis solares girando devagar para o sol
      line(0,60,0,-40,mid,14);
      ctx.save();ctx.translate(0,-52);ctx.rotate(Math.sin(t*0.35+st.x)*0.16);
      for(let i=-2;i<=2;i++){
        box(i*86-40,-46,80,92,i%2?"#1d4e79":"#2563a8",6);
        ctx.strokeStyle="rgba(160,220,255,0.65)";ctx.lineWidth=2.4;
        rr(ctx,i*86-40,-46,80,92,6);ctx.stroke();
        line(i*86-40,-16,i*86+40,-16,"rgba(160,220,255,0.4)",2);
        line(i*86-40,14,i*86+40,14,"rgba(160,220,255,0.4)",2);
      }
      ctx.restore();
      glowDot(0,-52,7,edge,0.5+0.5*Math.sin(t*3+st.x));
    }else if(st.kind==="iceSpikes"||st.kind==="coral"||st.kind==="kelp"||st.kind==="cactus"){
      const cols=st.kind==="coral"?["rgba(255,120,150,0.92)","rgba(255,170,90,0.92)","rgba(199,146,255,0.92)"]
        :st.kind==="cactus"?["rgba(52,160,90,0.95)","rgba(74,190,110,0.95)","rgba(52,160,90,0.95)"]
        :st.kind==="kelp"?["rgba(30,160,120,0.9)","rgba(45,200,150,0.9)","rgba(30,160,120,0.9)"]
        :["rgba(190,240,255,0.95)","rgba(140,215,250,0.92)","rgba(220,250,255,0.95)"];
      const sway=st.kind==="kelp"?Math.sin(t*1.3+st.x)*14:0;
      [[-80,150],[-28,235],[34,190],[92,120]].forEach(([dx,h],i)=>{
        const cg=ctx.createLinearGradient(dx,-h,dx,0);
        cg.addColorStop(0,"rgba(255,255,255,0.92)");cg.addColorStop(0.4,cols[i%3]);cg.addColorStop(1,"rgba(10,30,50,0.92)");
        ctx.fillStyle=cg;ctx.beginPath();
        ctx.moveTo(dx-26,0);ctx.quadraticCurveTo(dx-8+sway,-h*0.6,dx+sway,-h);
        ctx.quadraticCurveTo(dx+12+sway,-h*0.55,dx+28,0);ctx.closePath();ctx.fill();
        if(st.kind==="cactus"){
          ctx.strokeStyle=cols[0];ctx.lineWidth=15;ctx.lineCap="round";
          ctx.beginPath();ctx.moveTo(dx,-h*0.55);ctx.lineTo(dx+34,-h*0.55);ctx.lineTo(dx+34,-h*0.8);ctx.stroke();
        }
      });
      glowDot(0,-235,8,"#fff",0.35+0.5*Math.abs(Math.sin(t*2+st.x)));
    }else if(st.kind==="researchDome"||st.kind==="colonyDome"){
      const dg=ctx.createLinearGradient(0,-190,0,0);
      dg.addColorStop(0,"rgba(220,245,255,0.92)");dg.addColorStop(0.55,"rgba(120,170,210,0.88)");
      dg.addColorStop(1,"rgba(40,70,105,0.94)");
      ctx.fillStyle=dg;ctx.beginPath();ctx.arc(0,0,190,Math.PI,0);ctx.closePath();ctx.fill();
      ctx.strokeStyle=edge;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,190,Math.PI,0);ctx.stroke();
      for(let i=-2;i<=2;i++){
        ctx.strokeStyle="rgba(255,255,255,0.4)";ctx.lineWidth=3;
        ctx.beginPath();ctx.ellipse(0,0,Math.abs(i)*62+20,190,0,Math.PI,0);ctx.stroke();
      }
      for(let i=0;i<5;i++){
        const wx=-130+i*65,wy=-64-((i*37)%70);
        ctx.fillStyle=Math.sin(t*1.7+i*2.3+st.x)>-0.4?"rgba(255,220,150,0.95)":"rgba(90,120,160,0.8)";
        rr(ctx,wx,wy,30,22,5);ctx.fill();
      }
      box(-30,-52,60,52,dark,8);
      line(0,-190,0,-248,mid,8);
      glowDot(0,-254,7,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*3+st.x)));
    }else if(st.kind==="auroraPost"){
      line(0,0,0,-170,mid,13);line(-46,0,0,-96,mid,8);line(46,0,0,-96,mid,8);
      box(-64,-196,128,34,dark,9);
      ctx.fillStyle=edge;ctx.font="900 19px system-ui,sans-serif";ctx.textAlign="center";
      ctx.globalAlpha=0.7+0.3*Math.abs(Math.sin(t*2.4+st.x));
      ctx.fillText("GELO-9",0,-172);ctx.globalAlpha=1;
      glowDot(0,-212,7,"#51ffbe",0.4+0.6*Math.abs(Math.sin(t*2.8+st.x)));
    }else if(st.kind==="dune"){
      const dg=ctx.createLinearGradient(0,-170,0,0);
      dg.addColorStop(0,"rgba(245,190,110,0.95)");dg.addColorStop(1,"rgba(140,85,35,0.95)");
      ctx.fillStyle=dg;ctx.beginPath();
      ctx.moveTo(-330,0);ctx.quadraticCurveTo(-90,-185,120,-120);
      ctx.quadraticCurveTo(260,-78,340,0);ctx.closePath();ctx.fill();
      ctx.strokeStyle="rgba(255,235,200,0.65)";ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(-300,-8);ctx.quadraticCurveTo(-80,-172,118,-112);ctx.stroke();
    }else if(st.kind==="submarine"){
      const bob=Math.sin(t*0.6+st.x)*9;
      ctx.translate(0,bob);
      const hg=ctx.createLinearGradient(0,-52,0,52);
      hg.addColorStop(0,"#7d97ad");hg.addColorStop(0.5,"#45657f");hg.addColorStop(1,"#22394d");
      ctx.fillStyle=hg;ctx.beginPath();ctx.ellipse(0,0,300,52,0,0,6.29);ctx.fill();
      ctx.strokeStyle="rgba(220,245,255,0.5)";ctx.lineWidth=4;ctx.stroke();
      box(-46,-96,110,52,"#334f68",14);
      line(20,-96,20,-140,mid,9);line(20,-140,64,-140,mid,8);
      ctx.fillStyle="#ffd76a";ctx.font="900 26px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("ABISSAL",-70,10);
      for(let i=0;i<7;i++)glowDot(-210+i*62,20,9,"#bffcff",0.55+0.45*Math.sin(t*2.4+i));
      ctx.fillStyle="#2c465e";
      ctx.beginPath();ctx.moveTo(-292,0);ctx.lineTo(-348,-46);ctx.lineTo(-348,46);ctx.closePath();ctx.fill();
      const prop=Math.sin(t*16)*26;
      line(-352,-prop,-352,prop,"rgba(220,240,255,0.85)",8);
      for(let i=0;i<6;i++){
        const ph=(t*0.4+i/6)%1;
        glowDot(120-i*44,-70-ph*90,4+ph*7,"rgba(220,250,255,0.8)",0.55*(1-ph));
      }
    }else if(st.kind==="bubbleVent"){
      box(-56,-30,112,30,"#1d4757",10);
      for(let i=0;i<9;i++){
        const ph=(t*0.34+i/9)%1;
        ctx.strokeStyle=`rgba(200,250,255,${0.75*(1-ph)})`;ctx.lineWidth=2.4;
        ctx.beginPath();ctx.arc(Math.sin(i*2.4+t*1.4)*34,-36-ph*210,5+ph*13,0,6.29);ctx.stroke();
      }
      glowDot(0,-36,8,edge,0.5+0.5*Math.sin(t*3.4+st.x));
    }else if(st.kind==="ruinBuilding"){
      const bw=300,bh=520;
      box(-bw/2,-bh,bw,bh,"rgba(24,32,48,0.94)",8);
      ctx.strokeStyle="rgba(160,180,210,0.4)";ctx.lineWidth=4;rr(ctx,-bw/2,-bh,bw,bh,8);ctx.stroke();
      for(let rI=0;rI<7;rI++)for(let cI=0;cI<4;cI++){
        const broken=(rI*4+cI+Math.floor(st.x/100))%5===0;
        const lit=!broken&&Math.sin(t*0.9+rI*3.1+cI*1.7+st.x)>0.55;
        ctx.fillStyle=broken?"rgba(5,8,14,0.95)":lit?"rgba(255,205,120,0.92)":"rgba(70,95,130,0.75)";
        rr(ctx,-bw/2+26+cI*68,-bh+30+rI*68,42,46,4);ctx.fill();
        if(broken){line(-bw/2+26+cI*68,-bh+30+rI*68,-bw/2+68+cI*68,-bh+76+rI*68,"rgba(200,220,245,0.5)",2.4);}
      }
      ctx.fillStyle="rgba(24,32,48,0.94)";
      ctx.beginPath();ctx.moveTo(-bw/2,-bh);ctx.lineTo(-60,-bh-54);ctx.lineTo(40,-bh-18);
      ctx.lineTo(bw/2,-bh-66);ctx.lineTo(bw/2,-bh);ctx.closePath();ctx.fill();
      line(90,-bh-40,90,-bh-130,mid,7);
      glowDot(90,-bh-136,6,"#ff5c5c",0.3+0.7*Math.abs(Math.sin(t*2.6+st.x)));
    }else if(st.kind==="brokenSign"||st.kind==="wreck"){
      if(st.kind==="brokenSign"){
        line(-80,120,-80,20,mid,13);line(80,120,80,20,mid,13);
        ctx.save();ctx.rotate(-0.05+Math.sin(t*1.1)*0.012);
        box(-170,-96,340,122,"rgba(14,20,34,0.95)",14);
        ctx.strokeStyle=edge;ctx.lineWidth=5;rr(ctx,-170,-96,340,122,14);ctx.stroke();
        const flick=Math.sin(t*13+st.x)>-0.75?1:0.25;
        ctx.globalAlpha=flick;ctx.fillStyle=edge;
        ctx.font="900 48px system-ui,sans-serif";ctx.textAlign="center";
        ctx.fillText("HOTEL",0,-38);
        ctx.fillStyle="#fff";ctx.font="900 30px system-ui,sans-serif";
        ctx.fillText("✦ ZERO ✦",0,4);ctx.globalAlpha=1;
        ctx.restore();
      }else{
        ctx.save();ctx.rotate(0.1);
        const hg=ctx.createLinearGradient(0,-50,0,50);
        hg.addColorStop(0,"#6b7d94");hg.addColorStop(1,"#2c3648");
        ctx.fillStyle=hg;ctx.beginPath();ctx.ellipse(0,0,240,46,0,0,6.29);ctx.fill();
        ctx.fillStyle="#1c2636";ctx.beginPath();ctx.ellipse(90,-34,86,28,-0.1,Math.PI,0);ctx.fill();
        ctx.fillStyle="rgba(160,220,255,0.75)";ctx.beginPath();ctx.ellipse(104,-42,50,16,-0.1,Math.PI,0);ctx.fill();
        for(let i=0;i<6;i++)glowDot(-170+i*58,8,6,i%3?"#ffd76a":"#ff5c5c",
          0.3+0.7*Math.abs(Math.sin(t*2.2+i*1.9)));
        ctx.restore();
        for(let i=0;i<5;i++){
          const ph=(t*0.3+i/5)%1;
          glowDot(-120+i*55,-56-ph*80,9+ph*16,"rgba(160,175,200,0.6)",0.3*(1-ph));
        }
      }
    }
    ctx.restore();
  }
}
// ---- A nave inteira (Estação Aurora): salas, janelões, portas, elevadores ----
function drawShip(){
  if(!SHIP)return;
  const t=state.time,{x,y,w,h}=SHIP;
  const hullPts=SHIP.hull;
  const hullPath=()=>{
    ctx.beginPath();
    hullPts.forEach(([px,py],i)=>i===0?ctx.moveTo(px,py):ctx.lineTo(px,py));
    ctx.closePath();
  };
  // chamas dos motores da popa (atrás do casco, animadas)
  for(const ey of [640,860,1080]){
    const flick=0.8+0.2*Math.sin(t*13+ey)+0.08*Math.sin(t*29+ey*2);
    const fl=228*flick;
    const fg=ctx.createLinearGradient(392,ey,392-fl,ey);
    fg.addColorStop(0,"rgba(255,255,255,0.95)");
    fg.addColorStop(0.3,"rgba(125,243,255,0.85)");
    fg.addColorStop(0.65,"rgba(255,150,60,0.55)");
    fg.addColorStop(1,"rgba(255,90,20,0)");
    ctx.fillStyle=fg;
    ctx.beginPath();
    ctx.moveTo(396,ey-36);ctx.lineTo(392-fl,ey);ctx.lineTo(396,ey+36);
    ctx.quadraticCurveTo(380,ey,396,ey-30);ctx.closePath();ctx.fill();
  }
  // casco grosso em corte: o próprio mapa é a nave (proa à direita,
  // motores à esquerda, cúpula da ponte em cima, quilha embaixo)
  const hull=ctx.createLinearGradient(x,180,x,1660);
  hull.addColorStop(0,"#46548c");hull.addColorStop(0.45,"#2c3866");hull.addColorStop(1,"#171f45");
  ctx.fillStyle=hull;hullPath();ctx.fill();
  ctx.save();hullPath();ctx.clip();
  // chapas do casco + faixa laranja da identidade
  ctx.strokeStyle="rgba(160,190,240,0.20)";ctx.lineWidth=2.4;
  for(let px=520;px<3300;px+=190){ctx.beginPath();ctx.moveTo(px,180);ctx.lineTo(px-60,1660);ctx.stroke();}
  for(let py=330;py<1660;py+=190){ctx.beginPath();ctx.moveTo(360,py);ctx.lineTo(3320,py-40);ctx.stroke();}
  ctx.fillStyle="rgba(255,138,42,0.85)";
  ctx.beginPath();
  ctx.moveTo(400,520);ctx.lineTo(2820,420);ctx.lineTo(3240,520);ctx.lineTo(3062,640);
  ctx.lineTo(400,640);ctx.closePath();ctx.globalAlpha=0.28;ctx.fill();ctx.globalAlpha=1;
  // janelinhas acesas ao longo do casco (proa e convés superior)
  for(let i=0;i<22;i++){
    const wx=640+i*104,wy=300+Math.sin(i*1.7)*10;
    ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(t*1.8+i*2.3));
    ctx.fillStyle=i%5===0?"#ffd76a":"#bffcff";
    rr(ctx,wx,wy,26,13,6);ctx.fill();
  }
  ctx.globalAlpha=1;
  ctx.restore();
  ctx.strokeStyle="rgba(191,252,255,0.75)";ctx.lineWidth=5;hullPath();ctx.stroke();
  ctx.strokeStyle="rgba(255,138,42,0.8)";ctx.lineWidth=2.4;
  ctx.beginPath();ctx.moveTo(620,272);ctx.lineTo(2350,216);ctx.lineTo(2820,302);ctx.lineTo(3284,502);ctx.stroke();
  // proa reforçada (mais clara que o fundo) + nome legível no casco
  const bow=ctx.createLinearGradient(2820,300,3284,760);
  bow.addColorStop(0,"#5d72ab");bow.addColorStop(0.6,"#3d4f85");bow.addColorStop(1,"#232f57");
  ctx.fillStyle=bow;
  ctx.beginPath();
  ctx.moveTo(2820,302);ctx.lineTo(3284,502);ctx.lineTo(3062,702);
  ctx.lineTo(2946,824);ctx.lineTo(2946,340);ctx.closePath();ctx.fill();
  ctx.strokeStyle="rgba(255,138,42,0.9)";ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(2880,420);ctx.lineTo(3228,528);ctx.stroke();
  ctx.fillStyle="rgba(191,252,255,0.95)";
  for(let i=0;i<5;i++){
    ctx.globalAlpha=0.5+0.5*Math.abs(Math.sin(t*2+i*1.8));
    rr(ctx,2986+i*52,452+i*17,30,14,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  ctx.save();ctx.translate(3062,618);ctx.rotate(0.42);
  ctx.shadowColor="rgba(4,6,20,0.9)";ctx.shadowBlur=7;
  ctx.fillStyle="#ffffff";ctx.font="900 40px system-ui,sans-serif";ctx.textAlign="center";
  ctx.fillText("AURORA-1",0,0);
  ctx.fillStyle="#ffb35c";ctx.font="800 16px system-ui,sans-serif";
  ctx.fillText("ESTAÇÃO · ARENA",0,27);
  ctx.restore();
  for(let i=0;i<hullPts.length;i++){
    const [lx,ly]=hullPts[i];
    ctx.globalAlpha=0.35+0.65*Math.abs(Math.sin(t*2.8+i*1.6));
    ctx.fillStyle=i%4===0?"#ff5c5c":i%4===2?"#51ff8a":"#7df3ff";
    ctx.beginPath();ctx.arc(lx,ly,5,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  // bocais dos motores na popa
  for(const ey of [640,860,1080]){
    const eg=ctx.createLinearGradient(330,ey-42,430,ey+42);
    eg.addColorStop(0,"#141b38");eg.addColorStop(0.6,"#3a4a7d");eg.addColorStop(1,"#232f57");
    ctx.fillStyle=eg;rr(ctx,338,ey-42,86,84,16);ctx.fill();
    ctx.strokeStyle="rgba(191,252,255,0.6)";ctx.lineWidth=3;rr(ctx,338,ey-42,86,84,16);ctx.stroke();
    ctx.fillStyle="#0a0f26";ctx.beginPath();ctx.ellipse(352,ey,17,30,0,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(125,243,255,0.9)";ctx.beginPath();ctx.ellipse(352,ey,8,17,0,0,6.29);ctx.fill();
  }
  // cúpula de vidro da ponte sobre o convés superior
  const domeX=1050,domeY=222;
  const dg=ctx.createRadialGradient(domeX-60,domeY-90,10,domeX,domeY,230);
  dg.addColorStop(0,"rgba(210,245,255,0.85)");
  dg.addColorStop(0.55,"rgba(90,160,230,0.45)");
  dg.addColorStop(1,"rgba(40,70,160,0.25)");
  ctx.fillStyle=dg;
  ctx.beginPath();ctx.ellipse(domeX,domeY,215,118,0,Math.PI,0);ctx.closePath();ctx.fill();
  ctx.strokeStyle="rgba(191,252,255,0.85)";ctx.lineWidth=4;
  ctx.beginPath();ctx.ellipse(domeX,domeY,215,118,0,Math.PI,0);ctx.stroke();
  ctx.strokeStyle="rgba(191,252,255,0.45)";ctx.lineWidth=2.6;
  for(const fx of [-140,-70,0,70,140]){
    ctx.beginPath();
    ctx.ellipse(domeX,domeY,Math.abs(fx)+18,118,0,Math.PI,0);
    ctx.stroke();
  }
  ctx.fillStyle="rgba(255,255,255,0.75)";
  for(let i=0;i<12;i++){
    ctx.globalAlpha=0.35+0.65*Math.abs(Math.sin(t*2.2+i*1.9));
    ctx.fillRect(domeX-160+((i*61)%320),domeY-96+((i*37)%76),2.6,2.6);
  }
  ctx.globalAlpha=1;
  // aleta/quilha inferior + braços de atracação até as plataformas laterais
  ctx.fillStyle="#232f57";
  ctx.beginPath();ctx.moveTo(1420,1632);ctx.lineTo(1980,1632);ctx.lineTo(1780,1700);
  ctx.lineTo(1560,1700);ctx.closePath();ctx.fill();
  ctx.strokeStyle="rgba(191,252,255,0.55)";ctx.lineWidth=3;ctx.stroke();
  ctx.fillStyle="#ff8a2a";ctx.fillRect(1560,1688,220,7);
  ctx.strokeStyle="rgba(110,140,210,0.75)";ctx.lineWidth=17;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(452,1560);ctx.lineTo(210,1586);ctx.stroke();
  ctx.beginPath();ctx.moveTo(2948,1560);ctx.lineTo(3190,1586);ctx.stroke();
  ctx.lineWidth=11;
  ctx.beginPath();ctx.moveTo(452,1110);ctx.lineTo(230,1062);ctx.stroke();
  ctx.beginPath();ctx.moveTo(2948,1110);ctx.lineTo(3170,1062);ctx.stroke();
  // interior: parede de fundo com painéis
  const inner=ctx.createLinearGradient(0,y,0,y+h);
  inner.addColorStop(0,"#1d2650");inner.addColorStop(1,"#111838");
  ctx.fillStyle=inner;ctx.fillRect(x,y,w,h);
  ctx.strokeStyle="rgba(120,150,230,0.16)";ctx.lineWidth=2;
  for(let px=x+120;px<x+w;px+=120){ctx.beginPath();ctx.moveTo(px,y);ctx.lineTo(px,y+h);ctx.stroke();}
  for(let py=y+150;py<y+h;py+=150){ctx.beginPath();ctx.moveTo(x,py);ctx.lineTo(x+w,py);ctx.stroke();}
  // salas reconhecíveis
  for(const r of SHIP.rooms){
    ctx.fillStyle=r.tint;ctx.fillRect(r.x,r.y,r.w,r.h);
    ctx.strokeStyle="rgba(150,180,255,0.4)";ctx.lineWidth=3;
    ctx.strokeRect(r.x+3,r.y+3,r.w-6,r.h-6);
    // placa com nome da sala
    ctx.font="800 17px system-ui,sans-serif";ctx.textAlign="left";
    const tw=ctx.measureText(r.name).width+26;
    ctx.fillStyle="rgba(8,10,34,0.78)";rr(ctx,r.x+16,r.y+40,tw,30,8);ctx.fill();
    ctx.strokeStyle="rgba(125,243,255,0.65)";ctx.lineWidth=1.6;rr(ctx,r.x+16,r.y+40,tw,30,8);ctx.stroke();
    ctx.fillStyle="#dff8ff";ctx.fillText(r.name,r.x+29,r.y+61);
    const floorY=r.y+r.h, cx=r.x+r.w/2;
    if(r.kind==="bridge"||r.kind==="comms"){
      // consoles com telas animadas + cadeiras
      for(let i=0;i<4;i++){
        const bx=r.x+90+i*(r.w-180)/3;
        ctx.fillStyle="#22315e";rr(ctx,bx-52,floorY-64,104,64,9);ctx.fill();
        const hue=["#38c8ff","#51ff8a","#ffb35c","#ff6ee7"][i%4];
        ctx.fillStyle="rgba(6,16,34,0.95)";rr(ctx,bx-44,floorY-112,88,50,7);ctx.fill();
        ctx.strokeStyle=hue;ctx.lineWidth=2.4;rr(ctx,bx-44,floorY-112,88,50,7);ctx.stroke();
        ctx.strokeStyle=hue;ctx.lineWidth=2;ctx.beginPath();
        for(let k=0;k<=8;k++){
          const gx=bx-38+k*9.5,gy=floorY-88+Math.sin(t*3.2+k*1.4+i)*13;
          k===0?ctx.moveTo(gx,gy):ctx.lineTo(gx,gy);
        }
        ctx.stroke();
        ctx.fillStyle="#31457e";rr(ctx,bx-20,floorY-34,40,34,8);ctx.fill();
      }
      if(r.kind==="bridge"){
        ctx.fillStyle="#ff8a2a";rr(ctx,cx-34,floorY-58,68,58,10);ctx.fill();
        ctx.fillStyle="#ffd9ae";ctx.beginPath();ctx.arc(cx,floorY-78,17,0,6.29);ctx.fill();
      }
    }else if(r.kind==="windows"){
      // janelões enormes para o espaço
      for(let i=0;i<3;i++){
        const wx=r.x+70+i*(r.w-140)/3,ww=(r.w-220)/3;
        const wg=ctx.createLinearGradient(wx,r.y+60,wx,r.y+230);
        wg.addColorStop(0,"#0a1a44");wg.addColorStop(1,"#2a1160");
        ctx.fillStyle=wg;rr(ctx,wx,r.y+62,ww,168,26);ctx.fill();
        ctx.strokeStyle="rgba(191,252,255,0.8)";ctx.lineWidth=4;rr(ctx,wx,r.y+62,ww,168,26);ctx.stroke();
        ctx.fillStyle="#fff";
        for(let k=0;k<14;k++){
          const sx=wx+16+((k*53+i*29)%Math.max(20,ww-32)),sy=r.y+80+((k*37)%130);
          ctx.globalAlpha=0.4+0.6*Math.abs(Math.sin(t*2+k));
          ctx.fillRect(sx,sy,2.4,2.4);
        }
        ctx.globalAlpha=1;
        if(i===1){
          const pg=ctx.createRadialGradient(wx+ww*0.62,r.y+128,4,wx+ww*0.62,r.y+128,52);
          pg.addColorStop(0,"#c4a6ff");pg.addColorStop(1,"#2e1065");
          ctx.fillStyle=pg;ctx.beginPath();ctx.arc(wx+ww*0.62,r.y+128,46,0,6.29);ctx.fill();
          ctx.strokeStyle="rgba(125,243,255,0.7)";ctx.lineWidth=3.4;
          ctx.beginPath();ctx.ellipse(wx+ww*0.62,r.y+134,74,15,-0.18,0,6.29);ctx.stroke();
        }
      }
      ctx.fillStyle="#22315e";rr(ctx,cx-150,floorY-40,300,40,10);ctx.fill();
    }else if(r.kind==="medbay"){
      for(let i=0;i<3;i++){
        const bx=r.x+110+i*(r.w-220)/2;
        ctx.fillStyle="#dfe9f7";rr(ctx,bx-86,floorY-46,172,30,9);ctx.fill();
        ctx.fillStyle="#9fb8d8";rr(ctx,bx-86,floorY-16,16,16,4);ctx.fill();rr(ctx,bx+70,floorY-16,16,16,4);ctx.fill();
        ctx.fillStyle="#51ff8a";ctx.fillRect(bx-10,floorY-40,20,7);ctx.fillRect(bx-3.5,floorY-46,7,20);
        ctx.fillStyle="rgba(6,26,20,0.95)";rr(ctx,bx-40,floorY-118,80,46,7);ctx.fill();
        ctx.strokeStyle="#51ff8a";ctx.lineWidth=2.2;rr(ctx,bx-40,floorY-118,80,46,7);ctx.stroke();
        ctx.beginPath();
        for(let k=0;k<=10;k++){
          const gx=bx-34+k*6.8;
          const gy=floorY-95+(k%5===2?-15:k%5===3?9:0)+Math.sin(t*4+k)*1.6;
          k===0?ctx.moveTo(gx,gy):ctx.lineTo(gx,gy);
        }
        ctx.stroke();
      }
      ctx.fillStyle="#e8323e";
      ctx.fillRect(cx-9,r.y+66,18,54);ctx.fillRect(cx-27,r.y+84,54,18);
    }else if(r.kind==="engineering"){
      // reator pulsante com anéis girando
      const rx=cx,ry=r.y+158;
      const core=ctx.createRadialGradient(rx,ry,6,rx,ry,128);
      const pulse=0.75+0.25*Math.sin(t*3.4);
      core.addColorStop(0,"rgba(255,246,210,0.98)");
      core.addColorStop(0.35,`rgba(255,150,50,${0.85*pulse})`);
      core.addColorStop(1,"rgba(249,115,22,0)");
      ctx.fillStyle=core;ctx.beginPath();ctx.arc(rx,ry,128,0,6.29);ctx.fill();
      ctx.strokeStyle="#5b7d99";ctx.lineWidth=20;ctx.beginPath();ctx.arc(rx,ry,86,0,6.29);ctx.stroke();
      ctx.strokeStyle="#ffb35c";ctx.lineWidth=5;ctx.setLineDash([26,16]);ctx.lineDashOffset=-t*70;
      ctx.beginPath();ctx.arc(rx,ry,102,0,6.29);ctx.stroke();ctx.setLineDash([]);
      ctx.strokeStyle="rgba(45,212,191,0.9)";ctx.lineWidth=4.4;ctx.setLineDash([18,14]);ctx.lineDashOffset=t*54;
      ctx.beginPath();ctx.arc(rx,ry,66,0,6.29);ctx.stroke();ctx.setLineDash([]);
      for(const sx of [-1,1]){
        ctx.strokeStyle="rgba(110,160,200,0.85)";ctx.lineWidth=22;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(rx+sx*90,ry+30);ctx.lineTo(rx+sx*(r.w/2-70),floorY-24);ctx.stroke();
        ctx.fillStyle="#24445c";rr(ctx,rx+sx*(r.w/2-130)-42,floorY-118,84,118,14);ctx.fill();
      }
    }else if(r.kind==="hangar"||r.kind==="dock"){
      // hangar/doca da própria nave (sem navezinha decorativa dentro):
      // portão plano na parede do fundo, faixa de pouso no piso, guindaste
      // de trilho no teto, contêineres e tanques de combustível
      const gateW=Math.min(520,r.w-260),gateX=cx-gateW/2,gateY=r.y+66,gateH=floorY-gateY;
      ctx.fillStyle="#141d40";rr(ctx,gateX,gateY,gateW,gateH,14);ctx.fill();
      ctx.strokeStyle="rgba(255,179,92,0.85)";ctx.lineWidth=4;rr(ctx,gateX,gateY,gateW,gateH,14);ctx.stroke();
      ctx.strokeStyle="rgba(140,170,230,0.35)";ctx.lineWidth=3;
      for(let i=1;i<6;i++){
        ctx.beginPath();ctx.moveTo(gateX+gateW*i/6,gateY+8);
        ctx.lineTo(gateX+gateW*i/6,floorY-8);ctx.stroke();
      }
      for(let i=1;i<4;i++){
        ctx.beginPath();ctx.moveTo(gateX+8,gateY+gateH*i/4);
        ctx.lineTo(gateX+gateW-8,gateY+gateH*i/4);ctx.stroke();
      }
      ctx.fillStyle="rgba(255,255,255,0.88)";ctx.font="900 25px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(r.kind==="hangar"?"HANGAR · AURORA-1":"DOCA DE CARGA",cx,gateY+40);
      for(let i=0;i<9;i++){
        ctx.globalAlpha=0.4+0.6*Math.abs(Math.sin(t*3.2+i*1.5));
        ctx.fillStyle=i%2?"#ffd76a":"#7df3ff";
        ctx.beginPath();ctx.arc(gateX+34+i*(gateW-68)/8,gateY+16,4.4,0,6.29);ctx.fill();
      }
      ctx.globalAlpha=1;
      // faixa de pouso/carga no piso
      ctx.strokeStyle="rgba(255,215,106,0.85)";ctx.lineWidth=4;ctx.setLineDash([26,18]);
      ctx.beginPath();ctx.ellipse(cx,floorY-8,gateW*0.42,17,0,0,6.29);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle="rgba(255,215,106,0.9)";ctx.font="900 19px system-ui,sans-serif";
      ctx.fillText("H",cx,floorY-26);
      // guindaste de trilho no teto com carga suspensa balançando
      ctx.strokeStyle="#ffb35c";ctx.lineWidth=7;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(r.x+70,r.y+46);ctx.lineTo(r.x+r.w-70,r.y+46);ctx.stroke();
      const hx=cx+Math.sin(t*0.65)*r.w*0.28,sway=Math.sin(t*1.3)*10;
      ctx.fillStyle="#ff8a2a";rr(ctx,hx-34,r.y+34,68,30,8);ctx.fill();
      ctx.strokeStyle="rgba(230,240,255,0.85)";ctx.lineWidth=3.4;
      ctx.beginPath();ctx.moveTo(hx,r.y+64);ctx.lineTo(hx+sway,r.y+132);ctx.stroke();
      ctx.fillStyle="#315b78";rr(ctx,hx+sway-46,r.y+132,92,58,9);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.3)";ctx.fillRect(hx+sway-36,r.y+142,72,7);
      ctx.fillStyle="#ffd76a";ctx.font="800 15px system-ui,sans-serif";
      ctx.fillText("SZ-CARGA",hx+sway,r.y+168);
      for(const bx of [r.x+52,r.x+r.w-146]){
        ctx.fillStyle="#6d4b8f";rr(ctx,bx,floorY-72,94,72,8);ctx.fill();
        ctx.fillStyle="#315b78";rr(ctx,bx+14,floorY-130,66,58,8);ctx.fill();
        ctx.fillStyle="rgba(255,255,255,0.28)";ctx.fillRect(bx+9,floorY-64,76,6);
        const tg=ctx.createLinearGradient(bx+102,0,bx+142,0);
        tg.addColorStop(0,"#29465e");tg.addColorStop(0.5,"#6d93ad");tg.addColorStop(1,"#1d3448");
        ctx.fillStyle=tg;rr(ctx,bx+102,floorY-104,40,104,15);ctx.fill();
        ctx.fillStyle="#ffb35c";ctx.fillRect(bx+102,floorY-78,40,9);
      }
    }else if(r.kind==="cargo"||r.kind==="workshop"){
      for(let i=0;i<5;i++){
        const bx=r.x+56+i*(r.w-112)/4,bh=64+((i*53)%86);
        ctx.fillStyle=["#6d4b8f","#315b78","#7d5228","#2c6a5a","#5b3a8a"][i%5];
        rr(ctx,bx-52,floorY-bh,104,bh,9);ctx.fill();
        ctx.strokeStyle="rgba(255,255,255,0.3)";ctx.lineWidth=3;rr(ctx,bx-52,floorY-bh,104,bh,9);ctx.stroke();
        ctx.fillStyle="rgba(255,255,255,0.24)";ctx.fillRect(bx-42,floorY-bh+10,84,7);
        ctx.fillStyle="#ffd76a";ctx.font="800 15px system-ui,sans-serif";ctx.textAlign="center";
        ctx.fillText("SZ-"+(10+i),bx,floorY-bh/2+5);
      }
      if(r.kind==="workshop"){
        ctx.strokeStyle="#ffb35c";ctx.lineWidth=6;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(cx-120,r.y+70);ctx.lineTo(cx+120,r.y+70);ctx.stroke();
        const hx=cx+Math.sin(t*0.8)*86;
        ctx.beginPath();ctx.moveTo(hx,r.y+70);ctx.lineTo(hx,r.y+142);ctx.stroke();
        ctx.fillStyle="#ff8a2a";rr(ctx,hx-30,r.y+142,60,42,7);ctx.fill();
      }
    }else{ // corredor
      for(let i=0;i<6;i++){
        const lx=r.x+80+i*(r.w-160)/5;
        ctx.fillStyle="rgba(125,243,255,0.85)";
        rr(ctx,lx-34,r.y+58,68,9,4.5);ctx.fill();
        const lg=ctx.createLinearGradient(0,r.y+66,0,floorY);
        lg.addColorStop(0,"rgba(125,243,255,0.14)");lg.addColorStop(1,"rgba(125,243,255,0)");
        ctx.fillStyle=lg;ctx.beginPath();
        ctx.moveTo(lx-34,r.y+66);ctx.lineTo(lx+34,r.y+66);
        ctx.lineTo(lx+74,floorY);ctx.lineTo(lx-74,floorY);ctx.closePath();ctx.fill();
      }
      ctx.fillStyle="rgba(255,215,106,0.8)";ctx.font="900 34px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("→",cx-180,floorY-120);ctx.fillText("←",cx+180,floorY-120);
    }
  }
  // poços dos elevadores
  for(const e of state.elevators){
    ctx.fillStyle="rgba(8,12,36,0.55)";
    ctx.fillRect(e.x-8,260,e.w+16,1200);
    ctx.strokeStyle="rgba(125,243,255,0.35)";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(e.x-8,262);ctx.lineTo(e.x-8,1460);
    ctx.moveTo(e.x+e.w+8,262);ctx.lineTo(e.x+e.w+8,1460);ctx.stroke();
  }
}
// Paredes divisórias desenhadas no tema de cada mapa (planas, 2D).
function drawWalls(){
  const zoom=cameraZoom();
  const viewL=state.cam.x-VW/(2*zoom)-80,viewR=state.cam.x+VW/(2*zoom)+80;
  const viewT=state.cam.y-VH/(2*zoom)-80,viewB=state.cam.y+VH/(2*zoom)+80;
  const th=currentMap.theme;
  for(const w of state.walls){
    if(w.x+w.w<viewL||w.x>viewR||w.y+w.h<viewT||w.y>viewB)continue;
    const kind=w.kind||"bulkhead";
    let c0,c1,c2,edge;
    if(kind==="ship"||kind==="hull"){c0="#54679e";c1="#36477a";c2="#1d2850";edge="#7df3ff";}
    else if(kind==="building"){c0="#5b3a8a";c1="#3b2566";c2="#1a0f38";edge="#ff6ee7";}
    else if(kind==="rock"){c0="#2c5a66";c1="#1b3d4a";c2="#0b2231";edge="#2dd4bf";}
    else if(kind==="ice"){c0="#a8d8ea";c1="#5d93ad";c2="#2a5872";edge="#eaffff";}
    else if(kind==="adobe"){c0="#c98d54";c1="#96662f";c2="#5c3a17";edge="#ffd76a";}
    else if(kind==="ruin"){c0="#66788f";c1="#42536b";c2="#222f45";edge="#fbbf24";}
    else{c0="#4a6076";c1="#2f4356";c2="#16242f";edge=th.accent;}
    const g=ctx.createLinearGradient(w.x,0,w.x+w.w,0);
    g.addColorStop(0,c2);g.addColorStop(0.28,c0);g.addColorStop(0.55,c1);g.addColorStop(1,c2);
    ctx.fillStyle=g;ctx.fillRect(w.x,w.y,w.w,w.h);
    // luz de borda dos dois lados (lê como parede, não como plataforma)
    ctx.fillStyle=edge;ctx.globalAlpha=0.85;
    ctx.fillRect(w.x,w.y,2.6,w.h);ctx.fillRect(w.x+w.w-2.6,w.y,2.6,w.h);
    ctx.globalAlpha=1;
    // painéis/rebites ou textura do tema
    ctx.strokeStyle="rgba(6,4,20,0.4)";ctx.lineWidth=2;
    for(let py=w.y+42;py<w.y+w.h-8;py+=58){
      ctx.beginPath();ctx.moveTo(w.x+3,py);ctx.lineTo(w.x+w.w-3,py);ctx.stroke();
    }
    ctx.fillStyle="rgba(230,242,255,0.65)";
    for(let py=w.y+16;py<w.y+w.h-6;py+=58){
      ctx.beginPath();ctx.arc(w.x+w.w/2,py,2.1,0,6.29);ctx.fill();
    }
    if(kind==="rock"||kind==="ice"){
      ctx.fillStyle=edge;ctx.globalAlpha=0.8;
      for(let py=w.y+26;py<w.y+w.h-14;py+=74){
        ctx.beginPath();
        ctx.moveTo(w.x+w.w/2,py-13);ctx.lineTo(w.x+w.w/2+6,py);
        ctx.lineTo(w.x+w.w/2,py+13);ctx.lineTo(w.x+w.w/2-6,py);
        ctx.closePath();ctx.fill();
      }
      ctx.globalAlpha=1;
    }
    if(kind==="ruin"){
      ctx.strokeStyle="rgba(10,14,24,0.65)";ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(w.x+4,w.y+18);ctx.lineTo(w.x+13,w.y+52);ctx.lineTo(w.x+6,w.y+88);
      ctx.stroke();
    }
    // base da divisória suspensa: faixa de aviso + luzinhas no vão
    if(kind!=="ship"&&kind!=="hull"){
      ctx.fillStyle="#14102a";ctx.fillRect(w.x-3,w.y+w.h-9,w.w+6,9);
      for(let i=0;i<3;i++){
        ctx.fillStyle=i%2?"#ffd76a":"#ff8a2a";
        ctx.save();ctx.translate(w.x+2+i*8,w.y+w.h-4.5);ctx.rotate(0.6);
        ctx.fillRect(-2.4,-5,4.8,10);ctx.restore();
      }
      ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*3.4+w.x*0.02));
      ctx.fillStyle=edge;
      ctx.beginPath();ctx.arc(w.x+w.w/2,w.y+w.h+7,3.4,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
    }
  }
}
function drawDoorsElevators(){
  const t=state.time;
  for(const d of state.doors){
    // Porta plana 2D que abre para cima (v0.7): painel único de lâminas
    // horizontais que recolhe dentro da parede superior. Sem perspectiva,
    // sem folhas laterais, sem moldura 3D — só trilhos finos no mesmo
    // plano, caixa superior onde as lâminas se empilham e o sensor.
    const top=d.y-d.h;
    const visibleH=d.h*(1-d.open);
    const bottomEdge=top+visibleH;
    // trilhos laterais finos (planos)
    ctx.fillStyle="#1a2347";
    ctx.fillRect(d.x-DOOR_W/2-5,top-30,5,d.h+30);
    ctx.fillRect(d.x+DOOR_W/2,top-30,5,d.h+30);
    ctx.fillStyle="rgba(150,190,240,0.75)";
    ctx.fillRect(d.x-DOOR_W/2-5,top-30,1.8,d.h+30);
    ctx.fillRect(d.x+DOOR_W/2+3.2,top-30,1.8,d.h+30);
    // caixa superior na parede onde as lâminas recolhem
    const boxG=ctx.createLinearGradient(0,top-34,0,top+4);
    boxG.addColorStop(0,"#3d4f85");boxG.addColorStop(1,"#232f57");
    ctx.fillStyle=boxG;rr(ctx,d.x-DOOR_W/2-9,top-34,DOOR_W+18,38,7);ctx.fill();
    ctx.strokeStyle=d.airlock?"#ffd76a":"rgba(125,243,255,0.85)";ctx.lineWidth=2.4;
    rr(ctx,d.x-DOOR_W/2-9,top-34,DOOR_W+18,38,7);ctx.stroke();
    // lâminas empilhadas dentro da caixa (mais pilha = mais aberta)
    const stackN=Math.round(2+d.open*5);
    for(let i=0;i<stackN;i++){
      ctx.fillStyle=i%2?"#6d82b8":"#8fa8d8";
      ctx.fillRect(d.x-DOOR_W/2+3,top-29+i*4.6,DOOR_W-6,3.2);
    }
    // painel de lâminas horizontais (a parte ainda fechada do vão)
    if(visibleH>2){
      const slats=9,slatH=visibleH/slats;
      for(let i=0;i<slats;i++){
        const sy=top+i*slatH;
        const sg=ctx.createLinearGradient(0,sy,0,sy+slatH);
        sg.addColorStop(0,"#93a9d8");sg.addColorStop(0.55,"#5d72ab");sg.addColorStop(1,"#33457a");
        ctx.fillStyle=sg;
        ctx.fillRect(d.x-DOOR_W/2,sy,DOOR_W,Math.max(1,slatH-1.4));
        ctx.fillStyle="rgba(255,255,255,0.35)";
        ctx.fillRect(d.x-DOOR_W/2+3,sy+1.2,DOOR_W-6,1.6);
      }
      // janelinha plana no painel + faixa de aviso na borda inferior
      if(visibleH>52){
        ctx.fillStyle="rgba(160,240,255,0.92)";
        rr(ctx,d.x-13,top+16,26,20,5);ctx.fill();
        ctx.strokeStyle="rgba(20,30,60,0.8)";ctx.lineWidth=2.2;
        rr(ctx,d.x-13,top+16,26,20,5);ctx.stroke();
        ctx.fillStyle="rgba(255,255,255,0.75)";ctx.fillRect(d.x-9,top+19,7,14);
      }
      ctx.fillStyle="#14102a";ctx.fillRect(d.x-DOOR_W/2,bottomEdge-9,DOOR_W,9);
      for(let i=0;i<6;i++){
        ctx.fillStyle=i%2?"#ffd76a":"#ff8a2a";
        ctx.save();ctx.translate(d.x-DOOR_W/2+5+i*7.6,bottomEdge-4.5);ctx.rotate(0.6);
        ctx.fillRect(-2.2,-5.4,4.4,10.8);ctx.restore();
      }
    }
    // sensor de estado: vermelho fechada, amarelo movendo, verde aberta
    const sensorCol=d.sensor==="green"?"#51ff8a":d.sensor==="yellow"?"#ffd76a":"#ff5c5c";
    ctx.fillStyle="#101736";rr(ctx,d.x-17,top-58,34,20,9);ctx.fill();
    ctx.strokeStyle=sensorCol;ctx.lineWidth=2;rr(ctx,d.x-17,top-58,34,20,9);ctx.stroke();
    ctx.globalAlpha=d.sensor==="yellow"?0.55+0.45*Math.abs(Math.sin(t*9+d.x)):1;
    ctx.shadowColor=sensorCol;ctx.shadowBlur=settings.quality==="performance"?0:13;
    ctx.fillStyle=sensorCol;
    ctx.beginPath();ctx.arc(d.x,top-48,6.4,0,6.29);ctx.fill();
    ctx.shadowBlur=0;ctx.globalAlpha=1;
    ctx.fillStyle="rgba(255,255,255,0.9)";
    ctx.beginPath();ctx.arc(d.x-2,top-50.4,2,0,6.29);ctx.fill();
    // faixa de aviso plana no chão em frente à porta
    ctx.globalAlpha=0.5;
    for(let i=0;i<7;i++){
      ctx.fillStyle=i%2?"#ffd76a":"#2a2148";
      ctx.save();ctx.translate(d.x-42+i*14,d.y+5);ctx.rotate(0.5);
      ctx.fillRect(-4,-3.4,8,6.8);ctx.restore();
    }
    ctx.globalAlpha=1;
    if(d.airlock&&!d.outer){
      ctx.fillStyle="rgba(8,10,34,0.82)";rr(ctx,d.x-66,top-88,132,25,8);ctx.fill();
      ctx.strokeStyle="rgba(255,215,106,0.8)";ctx.lineWidth=1.6;rr(ctx,d.x-66,top-88,132,25,8);ctx.stroke();
      ctx.fillStyle="#ffd76a";ctx.font="800 13px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("DESCOMPRESSÃO",d.x,top-71);
    }
  }
  for(const e of state.elevators){
    // cabine/plataforma do elevador com luzes e cabos
    ctx.strokeStyle="rgba(200,225,255,0.55)";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.moveTo(e.x+18,262);ctx.lineTo(e.x+18,e.y);
    ctx.moveTo(e.x+e.w-18,262);ctx.lineTo(e.x+e.w-18,e.y);ctx.stroke();
    const eg=ctx.createLinearGradient(0,e.y,0,e.y+e.h);
    eg.addColorStop(0,"#7d93c4");eg.addColorStop(1,"#33457a");
    ctx.fillStyle=eg;rr(ctx,e.x,e.y,e.w,e.h,8);ctx.fill();
    ctx.fillStyle="#7df3ff";ctx.fillRect(e.x+4,e.y,e.w-8,4);
    for(let i=0;i<5;i++){
      ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(t*4+i*1.4));
      ctx.fillStyle="#ffd76a";ctx.beginPath();ctx.arc(e.x+22+i*(e.w-44)/4,e.y+13,3.6,0,6.29);ctx.fill();
    }
    ctx.globalAlpha=1;
    ctx.strokeStyle="rgba(191,252,255,0.75)";ctx.lineWidth=3.4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(e.x+8,e.y);ctx.lineTo(e.x+8,e.y-52);
    ctx.moveTo(e.x+e.w-8,e.y);ctx.lineTo(e.x+e.w-8,e.y-52);
    ctx.moveTo(e.x+8,e.y-52);ctx.lineTo(e.x+e.w-8,e.y-52);ctx.stroke();
    ctx.fillStyle="#dff8ff";ctx.font="900 17px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillText(e.dy<0?"▲":e.dy>0?"▼":"⇅",e.x+e.w/2,e.y-58);
  }
  if(state.shortcut){
    const p=state.shortcut;
    ctx.globalAlpha=clamp(p.t,0,1);
    const sg=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
    sg.addColorStop(0,"#2c7a9e");sg.addColorStop(1,"#173d52");
    ctx.fillStyle=sg;rr(ctx,p.x,p.y,p.w,p.h,8);ctx.fill();
    ctx.fillStyle="#7df3ff";ctx.fillRect(p.x+4,p.y,p.w-8,4);
    ctx.fillStyle="#dff8ff";ctx.font="800 14px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillText("ATALHO · "+Math.ceil(p.t)+"s",p.x+p.w/2,p.y-10);
    ctx.globalAlpha=1;
  }
}
function drawInteractives(){
  const t=state.time;
  for(const it of state.interactives){
    if(it.kind==="barrel"){
      if(!it.active)continue;
      ctx.fillStyle="rgba(0,0,0,0.4)";
      ctx.beginPath();ctx.ellipse(it.x,it.y+4,27,7,0,0,6.29);ctx.fill();
      const bg=ctx.createLinearGradient(it.x-23,0,it.x+23,0);
      bg.addColorStop(0,"#8a4a12");bg.addColorStop(0.5,"#ff8a2a");bg.addColorStop(1,"#7a3d0c");
      ctx.fillStyle=bg;rr(ctx,it.x-23,it.y-58,46,58,10);ctx.fill();
      ctx.strokeStyle="rgba(60,30,5,0.7)";ctx.lineWidth=3;rr(ctx,it.x-23,it.y-58,46,58,10);ctx.stroke();
      ctx.fillStyle="#ffd76a";ctx.fillRect(it.x-23,it.y-44,46,8);ctx.fillRect(it.x-23,it.y-20,46,8);
      ctx.fillStyle="#fff";ctx.font="900 19px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("⚡",it.x,it.y-24);
      ctx.globalAlpha=0.4+0.6*Math.abs(Math.sin(t*4.6+it.x));
      ctx.fillStyle="#ff5c5c";ctx.beginPath();ctx.arc(it.x,it.y-64,4.6,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
      if(it.hp<30){
        ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,it.x-22,it.y-80,44,6,3);ctx.fill();
        ctx.fillStyle="#ffb35c";rr(ctx,it.x-21,it.y-79,42*clamp(it.hp/30,0,1),4,2);ctx.fill();
      }
    }else if(it.kind==="panel"){
      ctx.fillStyle="#22315e";rr(ctx,it.x-13,it.y-64,26,64,6);ctx.fill();
      ctx.fillStyle="rgba(6,20,34,0.96)";rr(ctx,it.x-34,it.y-112,68,52,9);ctx.fill();
      ctx.strokeStyle=it.cd>0?"rgba(150,160,190,0.7)":"#7df3ff";ctx.lineWidth=3;
      rr(ctx,it.x-34,it.y-112,68,52,9);ctx.stroke();
      ctx.fillStyle=it.cd>0?"#9fb4c7":"#7df3ff";
      ctx.font="900 22px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("⚙",it.x,it.y-76);
      ctx.font="800 11.5px system-ui,sans-serif";ctx.fillStyle="#dff8ff";
      ctx.fillText(it.cd>0?Math.ceil(it.cd)+"s":"ATALHO",it.x,it.y-122);
      if(it.cd<=0){
        ctx.globalAlpha=0.35+0.4*Math.abs(Math.sin(t*3.6));
        ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.6;
        ctx.beginPath();ctx.ellipse(it.x,it.y+3,44,11,0,0,6.29);ctx.stroke();
        ctx.globalAlpha=1;
      }
    }else if(it.kind==="pad"){
      const pulse=0.5+0.5*Math.sin(t*4.2+it.x);
      ctx.fillStyle="#173d52";rr(ctx,it.x-52,it.y-13,104,15,7);ctx.fill();
      ctx.fillStyle=`rgba(125,243,255,${0.65+0.35*pulse})`;
      rr(ctx,it.x-46,it.y-16,92,7,3.5);ctx.fill();
      ctx.fillStyle="#dff8ff";ctx.font="900 21px system-ui,sans-serif";ctx.textAlign="center";
      for(const dx of [-28,0,28]){
        const ay=it.y-30-((t*34+dx*2)%20);
        ctx.globalAlpha=0.95-((t*34+dx*2)%20)/26;
        ctx.beginPath();ctx.moveTo(it.x+dx-9,ay);ctx.lineTo(it.x+dx+9,ay);
        ctx.lineTo(it.x+dx,ay-12);ctx.closePath();ctx.fill();
      }
      ctx.globalAlpha=1;
    }
  }
}
function drawObjectives(){
  const t=state.time;
  if(state.matchMode==="core"&&state.core){
    for(const base of state.bases){
      const col=base.team===0?"#38c8ff":"#ff5c5c";
      ctx.globalAlpha=0.16+0.08*Math.sin(t*3.4);
      ctx.fillStyle=col;ctx.beginPath();ctx.arc(base.x,base.y-50,150,0,6.29);ctx.fill();
      ctx.globalAlpha=1;ctx.strokeStyle=col;ctx.lineWidth=4;ctx.setLineDash([18,13]);
      ctx.lineDashOffset=-t*46;
      ctx.beginPath();ctx.arc(base.x,base.y-50,150,0,6.29);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=col;ctx.font="900 19px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(base.team===0?"BASE AZUL":"BASE VERMELHA",base.x,base.y-216);
      ctx.fillRect(base.x-4,base.y-200,8,150);
      ctx.beginPath();ctx.moveTo(base.x+4,base.y-200);ctx.lineTo(base.x+58,base.y-184);
      ctx.lineTo(base.x+4,base.y-168);ctx.closePath();ctx.fill();
    }
    const core=state.core;
    const bob=core.carrier?0:Math.sin(t*3)*8;
    ctx.save();ctx.translate(core.x,core.y+bob);ctx.rotate(t*1.7);
    ctx.shadowColor="#ffd76a";ctx.shadowBlur=settings.quality==="performance"?0:26;
    ctx.fillStyle="#ffd76a";
    ctx.beginPath();ctx.moveTo(0,-30);ctx.lineTo(21,0);ctx.lineTo(0,30);ctx.lineTo(-21,0);
    ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff7dd";
    ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(11,0);ctx.lineTo(0,17);ctx.lineTo(-11,0);
    ctx.closePath();ctx.fill();
    ctx.restore();
    if(!core.carrier){
      ctx.fillStyle="#ffd76a";ctx.font="900 16px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("◆ NÚCLEO ◆",core.x,core.y-52+bob);
    }
  }
  if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;
    ctx.globalAlpha=0.13+0.06*Math.sin(t*3.2);
    ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,6.29);ctx.fill();
    ctx.globalAlpha=1;ctx.strokeStyle="#7df3ff";ctx.lineWidth=4.4;ctx.setLineDash([22,15]);
    ctx.lineDashOffset=-t*52;
    ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,6.29);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#dff8ff";ctx.font="900 20px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillText("◎ DEFENDA A ÁREA ◎",z.x,z.y-z.r-18);
    ctx.font="800 15px system-ui,sans-serif";ctx.fillStyle="#7df3ff";
    ctx.fillText("muda em "+Math.ceil(z.rotateT)+"s",z.x,z.y-z.r+8);
  }
}
// ---------------------------------------------------------------- aura / silhueta (v0.7)
// A aura SÓ aparece em três momentos (pedido do Gabriel pós-v0.6):
//   1. coletou kit médico  -> verde, animação de regeneração subindo;
//   2. coletou escudo      -> azul, animação de escudo energizando;
//   3. dano absorvido pelo escudo no impacto -> azul reagindo no ponto.
// Fora disso NENHUM contorno permanente, mesmo com escudo cheio.
//
// A silhueta segue o corpo como uma segunda pele (pose atual: correr,
// saltar, tronco inclinado, arma). Integração com os sprites da folha do
// Gabriel (frente assets/characters): registrar um provedor com
//   registerCharacterSpriteProvider({
//     id:"folha-gabriel",
//     // pontos [x,y] do contorno do quadro atual, no espaço local do
//     // lutador (origem no centro, pés em y=31, mesma escala do desenho
//     // atual). Devolver null usa a silhueta vetorial de reserva.
//     outline(f, pose){ return [[x,y],...]; },
//     // opcional: desenhar o personagem (sprite) no lugar do vetorial.
//     // Recebe o contexto já transformado igual ao drawFighterBody
//     // (translate p/ o lutador + escala). Devolver true = desenhou.
//     draw(c, f, pose){ return true; },
//   })
// A aura, a proteção de renascimento e o cache passam a usar o contorno
// do sprite automaticamente, quadro a quadro.
const characterSpriteProviders=[];
function registerCharacterSpriteProvider(provider){
  if(!provider||typeof provider!=="object")return false;
  if(typeof provider.outline!=="function"&&typeof provider.draw!=="function")return false;
  provider.id=String(provider.id||("sprite-"+characterSpriteProviders.length));
  const i=characterSpriteProviders.findIndex(p=>p.id===provider.id);
  if(i>=0)characterSpriteProviders[i]=provider;
  else characterSpriteProviders.push(provider);
  silhouetteCache.clear();
  return true;
}
function unregisterCharacterSpriteProvider(id){
  const i=characterSpriteProviders.findIndex(p=>p.id===id);
  if(i<0)return false;
  characterSpriteProviders.splice(i,1);
  silhouetteCache.clear();
  return true;
}
// Silhueta vetorial de reserva: contorno exato do corpo desenhado em código
// na pose atual (cabeça, tronco, braços até a arma e pernas).
function fighterSilhouettePoints(f){
  const pose=fighterGunPose(f),rp=pose.runPose,dir=f.facing;
  const [f0,f1]=rp.feet,[k0,k1]=rp.knees;
  const gunTip=[pose.gunLocal[0]+Math.cos(f.aim)*WEAPON_MUZZLE_X[f.weapon]*0.82,
                pose.gunLocal[1]+Math.sin(f.aim)*WEAPON_MUZZLE_X[f.weapon]*0.82];
  const back=-dir*24,front=dir*19;
  const pts=[
    [0,-60],[dir*13,-55],[dir*16,-41],[dir*13,-29],
    pose.shoulderFront,[pose.handFront[0]+dir*4,pose.handFront[1]-7],gunTip,
    [pose.handBack[0]+dir*3,pose.handBack[1]+8],
    [front,2],[front-2,12],
  ];
  // perna da frente (a de maior x na direção do corpo), depois a de trás
  const legs=[[k0,f0],[k1,f1]].sort((a,b)=>(b[1][0]-a[1][0])*dir);
  pts.push([legs[0][0][0]+dir*7,legs[0][0][1]],[legs[0][1][0]+dir*9,legs[0][1][1]+2],
           [legs[0][1][0]-dir*5,legs[0][1][1]+3],[0,17],
           [legs[1][1][0]+dir*5,legs[1][1][1]+3],[legs[1][1][0]-dir*9,legs[1][1][1]+2],
           [legs[1][0][0]-dir*7,legs[1][0][1]]);
  pts.push([back+2,10],[back,-8],[-dir*20,-27],[-dir*16,-41],[-dir*12,-55]);
  return pts;
}
// Cache de silhuetas por pose quantizada (quadro de corrida/mira/arma):
// a aura de vários lutadores não recalcula o contorno a cada frame.
const silhouetteCache=new Map();
function silhouetteCacheKey(f,providerId){
  const phaseBucket=Math.round(((f.runPhase||0)%(Math.PI*2))/(Math.PI/10));
  const aimBucket=Math.round(f.aim/(Math.PI/18));
  return [providerId,f.type,f.look?f.look.bodyType:"",characterOf(f),skinOf(f),
    f.alive?1:0,f.facing,f.weapon,
    f.onGround?1:0,phaseBucket,aimBucket,
    Math.round(clamp(f.vy,-900,900)/300)].join("|");
}
function characterOutlinePoints(f){
  const provider=characterSpriteProviders[characterSpriteProviders.length-1]||null;
  const key=silhouetteCacheKey(f,provider?provider.id:"vetor");
  const cached=silhouetteCache.get(key);
  if(cached)return cached;
  let pts=null;
  if(provider&&typeof provider.outline==="function"){
    try{pts=provider.outline(f,fighterGunPose(f));}catch(e){pts=null;}
    if(!Array.isArray(pts)||pts.length<3||
       !pts.every(p=>Array.isArray(p)&&isFinite(p[0])&&isFinite(p[1])))pts=null;
  }
  if(!pts)pts=fighterSilhouettePoints(f);
  if(silhouetteCache.size>320)silhouetteCache.clear();
  silhouetteCache.set(key,pts);
  return pts;
}
// Compatibilidade com testes/ferramentas da v0.6.
function auraOutlinePoints(f){return characterOutlinePoints(f);}
// Traça o caminho da silhueta expandido `grow` px para fora (segunda pele).
function traceSilhouettePath(c,pts,grow){
  const gp=pts.map(([px,py])=>{
    const dx=px,dy=py+12,len=Math.hypot(dx,dy)||1;
    return [px+dx/len*grow,py+dy/len*grow];
  });
  c.beginPath();
  const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  let m=mid(gp[gp.length-1],gp[0]);
  c.moveTo(m[0],m[1]);
  for(let i=0;i<gp.length;i++){
    const p=gp[i],n=gp[(i+1)%gp.length],mm=mid(p,n);
    c.quadraticCurveTo(p[0],p[1],mm[0],mm[1]);
  }
  c.closePath();
  return gp;
}
// Quais auras estão visíveis agora (regra da v0.7, testável sem desenho).
function auraState(f){
  if(!f||!f.alive)return {heal:false,shield:false,hit:false,any:false};
  const heal=f.auraHealT>0,shield=f.auraShieldT>0,hit=f.auraHitT>0;
  return {heal,shield,hit,any:heal||shield||hit};
}
function drawAura(f){
  const st=auraState(f);
  if(!st.any)return; // sem coleta/impacto: nenhum contorno, mesmo com escudo
  if(spriteReady()&&drawSpriteAura(f,false))return;
  const pose=fighterGunPose(f),bob=pose.runPose.bob;
  const layers=[];
  if(st.shield)
    layers.push({kind:"shield",color:"56,189,248",alpha:clamp(f.auraShieldT/3.6,0.2,1),width:5.4,glow:24});
  if(st.heal)
    layers.push({kind:"heal",color:"74,222,128",alpha:clamp(f.auraHealT/3.6,0.2,1),width:5.4,glow:24,off:5});
  ctx.save();
  ctx.translate(f.x,f.y-bob);ctx.translate(0,31);
  ctx.scale(FIGHTER_BODY_SCALE,FIGHTER_BODY_SCALE);ctx.translate(0,-31);
  const pts=characterOutlinePoints(f);
  for(const L of layers){
    const flick=0.9+0.1*Math.sin(state.time*9+f.idx*2);
    const grow=3.6+(L.off||0);
    // halo externo suave + linha principal + fio branco interno
    ctx.shadowColor=`rgba(${L.color},0.95)`;
    ctx.shadowBlur=settings.quality==="performance"?0:L.glow;
    ctx.strokeStyle=`rgba(${L.color},${L.alpha*flick})`;
    ctx.lineWidth=L.width;ctx.lineJoin="round";
    traceSilhouettePath(ctx,pts,grow);ctx.stroke();
    ctx.shadowBlur=0;
    ctx.strokeStyle=`rgba(255,255,255,${L.alpha*0.8})`;
    ctx.lineWidth=1.6;traceSilhouettePath(ctx,pts,grow);ctx.stroke();
    ctx.fillStyle=`rgba(${L.color},${L.alpha*0.10})`;
    traceSilhouettePath(ctx,pts,grow);ctx.fill();
    if(L.kind==="heal"){
      // regeneração: faixa de luz subindo pelo corpo + cruzes/sementes
      // verdes nascendo nos pés e subindo coladas à silhueta
      ctx.save();
      traceSilhouettePath(ctx,pts,grow+2);ctx.clip();
      const scanY=34-((state.time*46+f.idx*17)%104);
      const sg=ctx.createLinearGradient(0,scanY-16,0,scanY+16);
      sg.addColorStop(0,`rgba(${L.color},0)`);
      sg.addColorStop(0.5,`rgba(${L.color},${0.34*L.alpha})`);
      sg.addColorStop(1,`rgba(${L.color},0)`);
      ctx.fillStyle=sg;ctx.fillRect(-42,scanY-16,84,32);
      ctx.restore();
      ctx.fillStyle=`rgba(${L.color},${L.alpha})`;
      for(let i=0;i<8;i++){
        const ph=(state.time*0.85+i/8+f.idx*0.13)%1;
        const p=pts[(i*3+Math.floor(state.time*5))%pts.length];
        const px=p[0]+Math.sin(state.time*3+i*2.1)*2.4;
        const py=30-ph*88;
        ctx.globalAlpha=L.alpha*(1-ph)*0.95;
        ctx.fillRect(px-1.3,py-4.4,2.6,8.8);
        ctx.fillRect(px-4.4,py-1.3,8.8,2.6);
      }
      ctx.globalAlpha=1;
    }else{
      // escudo energizando: anéis de energia expandindo a partir do
      // contorno + faíscas correndo pela silhueta
      for(let i=0;i<2;i++){
        const ph=(state.time*1.15+i*0.5+f.idx*0.21)%1;
        ctx.strokeStyle=`rgba(${L.color},${L.alpha*0.55*(1-ph)})`;
        ctx.lineWidth=2.6;
        traceSilhouettePath(ctx,pts,grow+2+ph*13);ctx.stroke();
      }
      ctx.fillStyle=`rgba(${L.color},${L.alpha})`;
      for(let i=0;i<7;i++){
        const p=pts[(Math.floor(state.time*8)+i*3)%pts.length];
        ctx.beginPath();ctx.arc(p[0],p[1],2,0,6.29);ctx.fill();
      }
    }
  }
  // impacto absorvido: o escudo azul aparece reagindo no ponto atingido
  // (brilho + ondulação a partir do impacto, sem espinhos)
  if(st.hit){
    const t=1-f.auraHitT/0.5;
    const hx=clamp((f.auraHitX-f.x)/FIGHTER_BODY_SCALE,-32,36);
    const hy=clamp((f.auraHitY-(f.y-bob))/FIGHTER_BODY_SCALE,-58,30);
    // contorno azul curto, mais forte perto do impacto
    ctx.shadowColor="rgba(56,189,248,0.95)";
    ctx.shadowBlur=settings.quality==="performance"?0:18;
    ctx.strokeStyle=`rgba(56,189,248,${0.85*(1-t)})`;
    ctx.lineWidth=4.6;ctx.lineJoin="round";
    traceSilhouettePath(ctx,pts,3.6);ctx.stroke();
    ctx.shadowBlur=0;
    const rg=ctx.createRadialGradient(hx,hy,1,hx,hy,36+t*32);
    rg.addColorStop(0,`rgba(255,255,255,${0.95*(1-t)})`);
    rg.addColorStop(0.4,`rgba(56,189,248,${0.7*(1-t)})`);
    rg.addColorStop(1,"rgba(56,189,248,0)");
    ctx.fillStyle=rg;ctx.beginPath();ctx.arc(hx,hy,36+t*32,0,6.29);ctx.fill();
    ctx.strokeStyle=`rgba(191,252,255,${0.95*(1-t)})`;ctx.lineWidth=3.2;
    ctx.beginPath();ctx.arc(hx,hy,8+t*44,0,6.29);ctx.stroke();
    ctx.strokeStyle=`rgba(56,189,248,${0.65*(1-t)})`;ctx.lineWidth=2.2;
    ctx.beginPath();ctx.arc(hx,hy,4+t*25,0,6.29);ctx.stroke();
    // fragmentos hexagonais do escudo no ponto do impacto
    ctx.strokeStyle=`rgba(186,230,253,${0.9*(1-t)})`;ctx.lineWidth=1.8;
    for(let i=0;i<3;i++){
      const a=i*2.1+t*1.4,rr2=13+t*26;
      const cx=hx+Math.cos(a)*rr2*0.72,cy=hy+Math.sin(a)*rr2*0.72;
      ctx.beginPath();
      for(let k=0;k<6;k++){
        const ha=k*Math.PI/3+a;
        const px=cx+Math.cos(ha)*6,py=cy+Math.sin(ha)*6;
        k===0?ctx.moveTo(px,py):ctx.lineTo(px,py);
      }
      ctx.closePath();ctx.stroke();
    }
  }
  ctx.restore();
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
  if(p.kind==="health"&&spriteReady()&&drawSheetItem(ctx,"kit-medico",0,-4,64)){
    ctx.shadowBlur=0;
  }else if(p.kind==="shield"&&spriteReady()&&drawSheetItem(ctx,"lata-energia",0,-4,60)){
    ctx.shadowBlur=0;
  }else if(p.kind==="health"){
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
    drawGunShape(ctx,p.weapon,1,settings.custom);
    ctx.translate(-3.2,-3.6);ctx.globalAlpha=1;ctx.shadowBlur=14;
    drawGunShape(ctx,p.weapon,1,settings.custom);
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
function drawGunShape(c,id,scale,skin){
  // com o atlas pronto, toda arma desenhada (mão/card/chão/HUD) é a da
  // folha, com a skin de cor/padrão por cima; sem atlas, o vetor de antes
  if(spriteReady()&&drawSheetWeapon(c,id,scale||1,skin))return;
  const w=WEAPONS[id];
  c.save();c.scale(scale||1,scale||1);
  const sk=skin?sanitizeCustom(skin):null;
  const dark=sk&&sk.weaponPattern==="carbono"?"#17171f":"#34345a";
  const mid=sk&&sk.weaponPattern==="carbono"?"#2e2e3a":"#5c5c84";
  const light="#d5ddf7",acc=sk?sk.weaponColor:w.color;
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
  // padrão da skin (listras/camuflado/carbono/neon) sobre o corpo da arma
  if(sk&&sk.weaponPattern!=="sem"){
    c.save();rr(c,-26,-14,72,28,7);c.clip();
    if(sk.weaponPattern==="listras"){
      c.fillStyle=acc;c.globalAlpha=0.85;
      for(let i=0;i<5;i++){c.save();c.translate(-18+i*15,0);c.rotate(0.5);c.fillRect(-3,-16,6,32);c.restore();}
    }else if(sk.weaponPattern==="camuflado"){
      const cols=[acc,"#3f6212","#1c2b12","#78716c"];
      for(let i=0;i<14;i++){
        c.fillStyle=cols[i%4];c.globalAlpha=0.8;
        c.beginPath();c.ellipse(-20+((i*17)%62),-8+((i*11)%17),8+(i%3)*3,4.6,(i*0.7)%3,0,6.29);c.fill();
      }
    }else if(sk.weaponPattern==="carbono"){
      c.strokeStyle="rgba(255,255,255,0.22)";c.lineWidth=1.1;
      for(let i=0;i<12;i++){c.beginPath();c.moveTo(-26+i*7,-14);c.lineTo(-26+i*7+12,14);c.stroke();}
      c.fillStyle=acc;c.fillRect(-24,5.4,64,2.6);
    }else if(sk.weaponPattern==="neon"){
      c.shadowColor=acc;c.shadowBlur=9;
      c.strokeStyle=acc;c.lineWidth=2.6;
      c.beginPath();c.moveTo(-22,-6);c.lineTo(38,-6);c.moveTo(-22,6);c.lineTo(38,6);c.stroke();
      c.shadowBlur=0;
    }
    c.globalAlpha=1;c.restore();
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
    // animação de morte do quadro da folha por ~1,1s (além das partículas);
    // depois some até renascer. Sem atlas, só as partículas como antes.
    if(spriteReady()&&(f.deadT||0)<1.15&&f.respawnT<9000){
      ctx.fillStyle="rgba(0,0,0,0.30)";
      ctx.beginPath();ctx.ellipse(f.x+7,f.y+f.h/2+7,24,5.5,0,0,6.29);ctx.fill();
      drawFighterBody(f);
    }
    return;
  }
  ctx.fillStyle="rgba(0,0,0,0.35)";
  const shadowScale=f.onGround?1:0.72;
  ctx.beginPath();ctx.ellipse(f.x+7,f.y+f.h/2+7,21*shadowScale,5.5*shadowScale,0,0,6.29);ctx.fill();
  drawAura(f);
  drawFighterBody(f);
  if(spriteReady())drawSpriteAura(f,true); // véu fraco da aura à frente
  if(f.team!=null){
    ctx.fillStyle=f.team===0?"#38c8ff":"#ff5c5c";
    ctx.beginPath();ctx.moveTo(f.x-7,f.y-88);ctx.lineTo(f.x+7,f.y-88);ctx.lineTo(f.x,f.y-78);
    ctx.closePath();ctx.fill();
  }
  if(!f.isPlayer){
    ctx.font="700 12px system-ui,sans-serif";ctx.textAlign="center";
    const label=f.name+(f.personality?" · "+f.personality.label:"");
    const tw=Math.max(60,ctx.measureText(label).width+16);
    ctx.fillStyle="rgba(6,3,18,0.55)";rr(ctx,f.x-tw/2,f.y-74,tw,16,8);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillText(label,f.x,f.y-62);
    ctx.fillStyle="rgba(0,0,0,0.55)";rr(ctx,f.x-26,f.y-56,52,6.5,3);ctx.fill();
    ctx.fillStyle=f.hp>35?"#51ff8a":"#ff5c5c";rr(ctx,f.x-25,f.y-55,50*clamp(f.hp/(f.hpMax||100),0,1),4.5,2);ctx.fill();
    if(f.shield>0){ctx.fillStyle="#7df3ff";rr(ctx,f.x-25,f.y-61,50*clamp(f.shield/100,0,1),3.4,2);ctx.fill();}
  }
  if(f.spawnProtectT>0){
    ctx.strokeStyle=`rgba(255,255,255,${0.35+0.3*Math.abs(Math.sin(state.time*9))})`;
    ctx.lineWidth=2.2;ctx.setLineDash([7,6]);ctx.lineDashOffset=-state.time*26;
    const pts=auraOutlinePoints(f);
    ctx.beginPath();
    pts.forEach(([px,py],i)=>{
      const wx=f.x+px*FIGHTER_BODY_SCALE,wy=f.y-poseBob(f)+31+(py-31)*FIGHTER_BODY_SCALE;
      i===0?ctx.moveTo(wx,wy):ctx.lineTo(wx,wy);
    });
    ctx.closePath();ctx.stroke();ctx.setLineDash([]);
  }
  if(f.pickupAnimT>0){
    const t=1-f.pickupAnimT/0.55;
    ctx.strokeStyle=`rgba(255,215,106,${0.9*(1-t)})`;ctx.lineWidth=3.4;
    ctx.beginPath();ctx.ellipse(f.x,f.y+30,16+t*40,6+t*10,0,0,6.29);ctx.stroke();
  }
  if(f.reloadT>0)drawReloadBar(f);
}
function poseBob(f){return fighterRunPose(f).bob;}
function limb(x1,y1,x2,y2,x3,y3,width,color){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.stroke();
}
function drawFighterBody(f){
  const pose=fighterGunPose(f),runPose=pose.runPose;
  const run=runPose.run,bob=spriteReady()?0:runPose.bob,dir=f.facing;
  const look=f.look||DEFAULT_CUSTOM;
  const female=look.bodyType==="f"&&f.type==="human";
  ctx.save();ctx.translate(f.x,f.y-bob);ctx.translate(0,31);
  ctx.scale(FIGHTER_BODY_SCALE,FIGHTER_BODY_SCALE);ctx.translate(0,-31);
  if(f.landT>0){ctx.translate(0,31*(1-pose.bodyScaleY));ctx.scale(pose.bodyScaleX,pose.bodyScaleY);}
  // Sprite da folha do Gabriel (quando a frente de assets registrar o
  // provedor): desenha no mesmo espaço local; sem provedor, segue o
  // desenho vetorial atual sem nenhuma mudança.
  const spriteProvider=characterSpriteProviders[characterSpriteProviders.length-1];
  if(spriteProvider&&typeof spriteProvider.draw==="function"){
    let drew=false;
    try{drew=spriteProvider.draw(ctx,f,pose)===true;}catch(e){drew=false;}
    if(drew){
      if(spriteReady()){ctx.restore();return;} // dano/gelo já vão na máscara
      if(f.slowT>0){ctx.globalAlpha=0.32;ctx.fillStyle="#9be9ff";
        rr(ctx,-18,-58,36,92,15);ctx.fill();ctx.globalAlpha=1;}
      if(f.hurtFlash>0){ctx.globalAlpha=clamp(f.hurtFlash/160,0,1)*0.5;
        ctx.fillStyle="#ff3b3b";rr(ctx,-18,-58,36,92,15);ctx.fill();ctx.globalAlpha=1;}
      ctx.restore();
      return;
    }
  }
  // mochila/propulsor atrás (variantes da personalização)
  if(look.backpack==="asa"){
    ctx.fillStyle=f.accent;
    ctx.beginPath();ctx.moveTo(-dir*8,-24);ctx.lineTo(-dir*34,-38);ctx.lineTo(-dir*30,-12);
    ctx.lineTo(-dir*10,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle=look.lights;ctx.beginPath();ctx.arc(-dir*30,-34,3,0,6.29);ctx.fill();
  }
  ctx.fillStyle="#2b2b44";
  if(look.backpack==="tanque"){
    rr(ctx,-dir*20-7,-28,13,32,6);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-dir*20-7,-28,13,6);
    ctx.fillStyle=look.lights;ctx.beginPath();ctx.arc(-dir*20,-12,3,0,6.29);ctx.fill();
  }else if(look.backpack==="mochila"){
    rr(ctx,-dir*17-8,-24,16,26,7);ctx.fill();
    ctx.fillStyle=f.accent;rr(ctx,-dir*17-8,-24,16,9,4);ctx.fill();
    ctx.fillStyle=look.lights;rr(ctx,-dir*17-4,-10,8,7,2);ctx.fill();
  }else{
    rr(ctx,-dir*17-6,-26,12,28,5);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-dir*17-6,-26,12,6);
    ctx.fillStyle=look.lights;ctx.beginPath();ctx.arc(-dir*17,-13,2.6,0,6.29);ctx.fill();
  }
  if(!f.onGround&&f.jumps===2&&f.vy<170){
    const fl=17+Math.random()*15;
    const fg=ctx.createLinearGradient(0,2,0,2+fl+15);
    fg.addColorStop(0,"rgba(255,255,255,0.95)");fg.addColorStop(0.35,look.trailColor);
    fg.addColorStop(1,"rgba(255,90,20,0)");
    ctx.fillStyle=fg;ctx.beginPath();
    ctx.moveTo(-dir*17-5,2);ctx.lineTo(-dir*17+5,2);ctx.lineTo(-dir*17,2+fl+15);ctx.closePath();ctx.fill();
  }
  // cabelo preso (corpo feminino) atrás do capacete
  if(female&&look.helmet!=="fechado"){
    ctx.strokeStyle="#3b2416";ctx.lineWidth=6.4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(-dir*9,-52);
    ctx.quadraticCurveTo(-dir*22,-38+Math.sin(state.time*6+f.idx)*2,-dir*19,-20);ctx.stroke();
  }
  // pernas humanoides (coxa + canela + bota), animadas na direção do movimento
  const {hipY,feet,knees,bootDir}=runPose;
  const legColor=f.type==="robot"?"#5d7186":"#262640";
  const legW=female?7.2:8.5;
  limb(-4,hipY,knees[0][0],knees[0][1],feet[0][0],feet[0][1],legW,legColor);
  limb(5,hipY,knees[1][0],knees[1][1],feet[1][0],feet[1][1],legW,legColor);
  ctx.fillStyle="#39415e";
  ctx.beginPath();ctx.arc(knees[0][0],knees[0][1],5.6,0,6.29);ctx.arc(knees[1][0],knees[1][1],5.6,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,0.35)";
  ctx.beginPath();ctx.arc(knees[0][0]-1.5,knees[0][1]-1.8,2,0,6.29);ctx.arc(knees[1][0]-1.5,knees[1][1]-1.8,2,0,6.29);ctx.fill();
  ctx.fillStyle=look.boots==="leves"?look.lights:f.accent;
  const bootX=foot=>foot[0]-(bootDir>0?4:10); // ponta da bota para onde ele anda
  const bootH=look.boots==="altas"?11:6.5;
  rr(ctx,bootX(feet[0]),feet[0][1]-bootH+3,14,bootH,3);ctx.fill();
  rr(ctx,bootX(feet[1]),feet[1][1]-bootH+3,14,bootH,3);ctx.fill();
  ctx.fillStyle="#14142a";
  ctx.fillRect(bootX(feet[0]),feet[0][1]+1.8,14,2.2);
  ctx.fillRect(bootX(feet[1]),feet[1][1]+1.8,14,2.2);
  // quadril + tronco proporcional (tronco/cabeça inclinam conforme a mira)
  ctx.fillStyle="#1c1c30";
  if(female){ctx.beginPath();ctx.ellipse(0,7,13.5,7.5,0,0,6.29);ctx.fill();}
  else rr(ctx,-11,3,22,10,4),ctx.fill();
  const {leanRot,shoulderBack,shoulderFront}=pose;
  ctx.save();ctx.translate(0,4);ctx.rotate(leanRot);ctx.translate(0,-4);
  const tg=ctx.createLinearGradient(-14,-28,14,10);
  tg.addColorStop(0,f.body);tg.addColorStop(1,f.accent);
  ctx.fillStyle=tg;
  const torsoW=female?23:28;
  if(f.type==="robot"){rr(ctx,-15,-29,30,36,6);ctx.fill();}
  else if(f.type==="alien"){
    ctx.beginPath();ctx.moveTo(-10,-28);ctx.lineTo(10,-28);ctx.lineTo(13,7);ctx.lineTo(-13,7);ctx.closePath();ctx.fill();
  }else if(female){
    ctx.beginPath();
    ctx.moveTo(-torsoW/2,-28);ctx.quadraticCurveTo(0,-32,torsoW/2,-28);
    ctx.quadraticCurveTo(torsoW/2-3,-6,9,7);ctx.lineTo(-9,7);
    ctx.quadraticCurveTo(-torsoW/2+3,-6,-torsoW/2,-28);ctx.closePath();ctx.fill();
  }else{rr(ctx,-14,-29,28,37,10);ctx.fill();}
  // padrão da armadura
  if(look.pattern!=="sem"&&f.type!=="alien"){
    ctx.save();rr(ctx,-15,-29,30,37,10);ctx.clip();
    if(look.pattern==="listras"){
      ctx.fillStyle=f.accent;ctx.globalAlpha=0.75;
      for(let i=0;i<4;i++){ctx.save();ctx.translate(-16+i*11,0);ctx.rotate(0.45);ctx.fillRect(-2.6,-34,5.2,46);ctx.restore();}
    }else if(look.pattern==="camuflado"){
      const cols=[f.accent,"#3f6212","#1c2b12","rgba(255,255,255,0.5)"];
      for(let i=0;i<13;i++){
        ctx.fillStyle=cols[i%4];ctx.globalAlpha=0.72;
        ctx.beginPath();ctx.ellipse(-13+((i*13)%27),-25+((i*11)%31),6.4,3.8,(i*0.8)%3,0,6.29);ctx.fill();
      }
    }else if(look.pattern==="carbono"){
      ctx.strokeStyle="rgba(0,0,0,0.42)";ctx.lineWidth=1.3;
      for(let i=0;i<8;i++){
        ctx.beginPath();ctx.moveTo(-16+i*5,-30);ctx.lineTo(-16+i*5+13,9);ctx.stroke();
        ctx.beginPath();ctx.moveTo(-16+i*5,9);ctx.lineTo(-16+i*5+13,-30);ctx.stroke();
      }
    }else if(look.pattern==="raios"){
      ctx.strokeStyle=look.lights;ctx.lineWidth=2.4;ctx.lineCap="round";
      ctx.shadowColor=look.lights;ctx.shadowBlur=settings.quality==="performance"?0:8;
      ctx.beginPath();ctx.moveTo(-11,-27);ctx.lineTo(-3,-14);ctx.lineTo(-8,-13);ctx.lineTo(1,2);
      ctx.moveTo(12,-26);ctx.lineTo(5,-15);ctx.lineTo(10,-14);ctx.lineTo(3,-2);ctx.stroke();
      ctx.shadowBlur=0;
    }
    ctx.globalAlpha=1;ctx.restore();
  }
  ctx.fillStyle="rgba(255,255,255,0.26)";rr(ctx,-13,-29,26,10,8);ctx.fill();
  // placas segmentadas da armadura
  ctx.strokeStyle="rgba(8,5,26,0.4)";ctx.lineWidth=1.8;
  ctx.beginPath();ctx.moveTo(-13,-18);ctx.lineTo(13,-18);ctx.moveTo(-13,-7);ctx.lineTo(13,-7);ctx.stroke();
  ctx.fillStyle="rgba(255,255,255,0.20)";rr(ctx,-11,-27,9,15,4);ctx.fill();
  if(look.belt!=="sem"){
    ctx.fillStyle="#1c1c30";ctx.fillRect(-13,1,26,6);
    ctx.fillStyle="#39415e";
    rr(ctx,-12,2,7,8,2);ctx.fill();rr(ctx,5,2,7,8,2);ctx.fill();
    if(look.belt==="utilitario"){
      ctx.fillStyle=f.accent;rr(ctx,-16,1,6,10,2);ctx.fill();rr(ctx,10,1,6,10,2);ctx.fill();
    }
    ctx.fillStyle="#ffd76a";ctx.fillRect(-2.5,2.5,5,4);
  }
  // núcleo de luz + emblema no peito
  ctx.fillStyle=look.lights;ctx.beginPath();ctx.arc(0,-15,4.4,0,6.29);ctx.fill();
  ctx.globalAlpha=0.35+0.3*Math.abs(Math.sin(state.time*3+f.idx));
  ctx.beginPath();ctx.arc(0,-15,7.5,0,6.29);ctx.fill();ctx.globalAlpha=1;
  if(look.emblem!=="sem"){
    ctx.strokeStyle=look.lights;ctx.fillStyle=look.lights;ctx.lineWidth=2.2;ctx.lineCap="round";
    if(look.emblem==="circulo"){
      ctx.beginPath();ctx.arc(0,-15,8.6,0,6.29);ctx.stroke();
    }else if(look.emblem==="estrela"){
      ctx.beginPath();
      for(let i=0;i<10;i++){
        const a=-Math.PI/2+i*Math.PI/5,r=i%2?4.2:9.4;
        const px=Math.cos(a)*r,py=-15+Math.sin(a)*r;
        i===0?ctx.moveTo(px,py):ctx.lineTo(px,py);
      }
      ctx.closePath();ctx.stroke();
    }else if(look.emblem==="raio"){
      ctx.beginPath();ctx.moveTo(2.6,-25);ctx.lineTo(-4.6,-13);ctx.lineTo(0.4,-13);
      ctx.lineTo(-2.6,-4);ctx.lineTo(5.4,-16.4);ctx.lineTo(0.6,-16.4);ctx.closePath();ctx.fill();
    }else if(look.emblem==="asa"){
      for(const sd of [-1,1]){
        ctx.beginPath();ctx.moveTo(sd*3,-15);
        ctx.quadraticCurveTo(sd*13,-22,sd*15,-12);
        ctx.quadraticCurveTo(sd*9,-11,sd*3,-10);ctx.closePath();ctx.fill();
      }
    }
  }
  ctx.fillStyle="rgba(255,255,255,0.30)";rr(ctx,-9,-24,7,17,3.5);ctx.fill();
  ctx.fillStyle="rgba(8,5,26,0.35)";rr(ctx,4,-24,7,17,3.5);ctx.fill();
  ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;rr(ctx,-14,-29,28,37,10);ctx.stroke();
  // ombreiras (variantes)
  if(look.shoulders!=="sem"){
    ctx.fillStyle=f.accent;
    const sr=look.shoulders==="grandes"?9.6:7;
    ctx.beginPath();ctx.arc(-13,-24,sr,0,6.29);ctx.arc(13,-24,sr,0,6.29);ctx.fill();
    if(look.shoulders==="espinhos"){
      for(const sd of [-1,1]){
        ctx.beginPath();ctx.moveTo(sd*13-6,-29);ctx.lineTo(sd*13,-44);ctx.lineTo(sd*13+7,-28);
        ctx.closePath();ctx.fill();
      }
    }
    ctx.fillStyle=look.lights;
    ctx.beginPath();ctx.arc(-13,-26,2.4,0,6.29);ctx.arc(13,-26,2.4,0,6.29);ctx.fill();
  }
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
    const skinTone="#e8b48c";
    ctx.fillStyle=look.helmet==="sem"||look.helmet==="aberto"?skinTone:f.body;
    ctx.beginPath();ctx.arc(0,-41,14.5,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;ctx.stroke();
    if(look.helmet==="sem"){
      ctx.fillStyle=female?"#3b2416":"#241a12";
      ctx.beginPath();ctx.arc(0,-43,14.5,Math.PI*1.02,Math.PI*1.98);ctx.lineTo(0,-43);ctx.fill();
      ctx.fillStyle="#241a12";
      ctx.beginPath();ctx.arc(dir*5,-42,1.9,0,6.29);ctx.arc(dir*11,-42,1.9,0,6.29);ctx.fill();
      ctx.strokeStyle="#8a5a3b";ctx.lineWidth=1.8;
      ctx.beginPath();ctx.arc(dir*7,-35,3.6,0.15*Math.PI,0.8*Math.PI);ctx.stroke();
    }else{
      ctx.fillStyle=f.accent;
      ctx.beginPath();ctx.arc(0,-41,14.5,Math.PI*1.08,Math.PI*1.92);ctx.lineTo(0,-41);ctx.fill();
      if(look.helmet==="fechado"){
        ctx.fillStyle=f.body;ctx.beginPath();ctx.arc(0,-41,14.5,0,Math.PI);ctx.fill();
        ctx.fillStyle=f.accent;ctx.fillRect(-14.5,-32,29,4);
      }
      if(look.helmet==="crista"){
        ctx.fillStyle=f.accent;
        ctx.beginPath();ctx.moveTo(-3,-54);ctx.quadraticCurveTo(dir*4,-72,dir*13,-58);
        ctx.quadraticCurveTo(dir*4,-60,-3,-54);ctx.closePath();ctx.fill();
      }
      ctx.fillStyle=f.visor;
      if(look.helmet==="aberto")rr(ctx,-9+dir*3,-48,19,8,4),ctx.fill();
      else rr(ctx,-11+dir*2,-47,22,11,5.5),ctx.fill();
      ctx.fillStyle=look.lights;rr(ctx,-8+dir*3,-45.4,13,3.4,1.7);ctx.fill();
      ctx.fillStyle=f.accent;ctx.fillRect(-3,-29,6,4);
      ctx.strokeStyle="rgba(255,255,255,0.5)";ctx.lineWidth=2.4;
      ctx.beginPath();ctx.arc(-3,-46,10,Math.PI*1.15,Math.PI*1.62);ctx.stroke();
      ctx.fillStyle="#39415e";
      rr(ctx,-16,-45,5,11,2.5);ctx.fill();rr(ctx,11,-45,5,11,2.5);ctx.fill();
      if(look.helmet==="padrao"){ctx.fillStyle=f.accent;ctx.fillRect(-1.6,-57,3.2,9);}
    }
    // antena (variantes)
    if(look.antenna!=="sem"){
      ctx.strokeStyle="#8a97a8";ctx.lineWidth=2.6;ctx.lineCap="round";
      const ah=look.antenna==="longa"?30:17;
      const swayA=Math.sin(state.time*5+f.idx)*2.4;
      const drawAnt=(ax)=>{
        ctx.beginPath();ctx.moveTo(ax,-53);ctx.quadraticCurveTo(ax+dir*3,-53-ah*0.6,ax+dir*5+swayA,-53-ah);ctx.stroke();
        ctx.fillStyle=look.lights;
        ctx.beginPath();ctx.arc(ax+dir*5+swayA,-54-ah,3.4,0,6.29);ctx.fill();
      };
      if(look.antenna==="dupla"){drawAnt(-8);drawAnt(8);}
      else drawAnt(-dir*7);
    }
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
  drawGunShape(ctx,f.weapon,FIGHTER_GUN_SCALE,f.look);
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
  ctx.fillStyle=f.type==="robot"?"#8a97a8":
    look.gloves==="claras"?"#e8ecf5":look.gloves==="escuras"?"#101018":f.accent;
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
function crosshairPos(){
  if(!player||!player.alive)return null;
  const pp=playerScreenPos();
  if(aim.active)return {x:aim.x,y:aim.y};
  if(touch.aimJoy.active)
    return {x:pp.x+Math.cos(player.aim)*118,y:pp.y+Math.sin(player.aim)*118};
  if(mouse.seen&&!touch.using)return {x:mouse.x,y:mouse.y};
  return {x:pp.x+Math.cos(player.aim)*118,y:pp.y+Math.sin(player.aim)*118};
}
// Geometria do card da arma (canto superior direito). Recarga, barras e
// textos nascem dentro destas medidas — nada vaza para fora do card.
function weaponCardLayout(){
  const compact=VW<980;
  const w=compact?158:184,h=54,x=VW-22-w,y=10;
  return {x,y,w,h,
    textX:x+46,textW:w-46-10,
    barX:x+10,barW:w-20,
    reloadBarY:y+h-16,durBarY:y+h-9};
}
function drawHUD(){
  if(["menu","splash","mapSelect","modeSelect","customize"].includes(state.mode))return;
  const pad=10, top=10, barH=46;
  const compact=VW<980;
  // ---- vida/escudo (topo esquerdo, depois do botão de pausa)
  const hpX=pad+42, hpW=compact?Math.min(238,VW*0.30):262;
  panel(hpX,top,hpW,barH);
  if(spriteReady()&&drawCharacterPortrait(ctx,characterOf(player),hpX+21,top+23,15)){
    // retrato do elenco da folha
  }else{
  ctx.fillStyle=player.look.primary;ctx.beginPath();ctx.arc(hpX+21,top+23,14,0,6.29);ctx.fill();
  ctx.fillStyle=player.look.detail;ctx.beginPath();ctx.arc(hpX+21,top+23,14,Math.PI*1.05,Math.PI*1.95);ctx.lineTo(hpX+21,top+23);ctx.fill();
  ctx.fillStyle=player.look.visor;rr(ctx,hpX+11,top+18,20,9,4.5);ctx.fill();
  ctx.fillStyle="rgba(160,240,255,0.95)";rr(ctx,hpX+14,top+20,12,3,1.5);ctx.fill();
  }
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
  ctx.fillStyle=state.matchMode!=="waves"&&state.timeLeft<30?"#ff7a7a":"#fff";
  ctx.fillText(state.matchMode==="waves"?"ONDA "+state.wave.n:fmtTime(state.timeLeft),VW/2,top+22);
  ctx.fillStyle="#ffd76a";
  let rankTxt;
  if(state.matchMode==="teams")
    rankTxt=`AZUL ${state.teamScore[0]} x ${state.teamScore[1]} VERMELHA · meta 25`;
  else if(state.matchMode==="core")
    rankTxt=`NÚCLEOS ${state.teamScore[0]} x ${state.teamScore[1]} · meta 3`+
      (state.core&&state.core.carrier?(state.core.carrier.isPlayer?" · LEVE À BASE!":" · "+state.core.carrier.name+" com o núcleo"):" · pegue o núcleo ◆");
  else if(state.matchMode==="defend")
    rankTxt=`área ${Math.floor(player.zonePts)}/100 · ${rank}º lugar · ${player.kills} abates`;
  else if(state.matchMode==="waves")
    rankTxt=`${state.wave.remaining} inimigos restantes · ${player.kills} abates`;
  else{
    const leaderTxt=leader.isPlayer?"você lidera!":`líder ${leader.name} ${leader.kills}`;
    rankTxt=`${rank}º lugar · ${player.kills} abates · ${leaderTxt}`;
  }
  fitFont(rankTxt,midW-12,700,11.5);
  ctx.fillText(rankTxt,VW/2,top+39);

  // ---- arma atual / munição / recarga / durabilidade (canto superior
  // direito): TUDO dentro do card — nome, "RECARREGANDO 62%", barra de
  // recarga e barra de durabilidade, com recorte de segurança (v0.7)
  const card=weaponCardLayout();
  panel(card.x,card.y,card.w,card.h);
  const w=WEAPONS[player.weapon],inv=player.inv[player.weapon]||{mag:0,reserve:0,dur:100};
  ctx.save();
  rr(ctx,card.x+1.5,card.y+1.5,card.w-3,card.h-3,10);ctx.clip();
  ctx.save();ctx.translate(card.x+22,card.y+17);drawGunShape(ctx,player.weapon,0.5,player.look);ctx.restore();
  ctx.textAlign="left";ctx.fillStyle="#bffcff";
  fitFont(w.name.toUpperCase(),card.textW,800,10.5);
  ctx.fillText(w.name.toUpperCase(),card.textX,card.y+16);
  const reserveTxt=inv.reserve===Infinity?"∞":inv.reserve;
  const ammoTxt=player.reloadT>0
    ?`RECARREGANDO ${Math.round(reloadProgress(player)*100)}%`
    :`${inv.mag} / ${reserveTxt}`;
  ctx.fillStyle=player.reloadT>0?"#ffd76a":inv.mag===0?"#ff7a7a":"#fff";
  fitFont(ammoTxt,card.textW,900,15);
  ctx.fillText(ammoTxt,card.textX,card.y+34);
  // barra de recarga (só recarregando) acima da de durabilidade, ambas
  // inteiras dentro do card com margem dos dois lados
  if(player.reloadT>0){
    ctx.fillStyle="rgba(0,0,0,0.62)";rr(ctx,card.barX,card.reloadBarY,card.barW,4.6,2.3);ctx.fill();
    ctx.fillStyle="#ffd76a";
    const rf=(card.barW-2)*reloadProgress(player);
    if(rf>1){rr(ctx,card.barX+1,card.reloadBarY+1,rf,2.6,1.3);ctx.fill();}
  }
  const durVal=w.wear>0?(inv.dur==null?100:inv.dur):100;
  ctx.fillStyle="rgba(0,0,0,0.62)";rr(ctx,card.barX,card.durBarY,card.barW,4.6,2.3);ctx.fill();
  ctx.fillStyle=durVal<=25?"#ff5c5c":durVal<=55?"#ffb35c":"#51ff8a";
  if(durVal>1){rr(ctx,card.barX+1,card.durBarY+1,(card.barW-2)*clamp(durVal/100,0,1),2.6,1.3);ctx.fill();}
  ctx.restore();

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
  const feedY=top+barH+8+(state.event?104:0);
  state.feed.forEach((f,i)=>{
    ctx.globalAlpha=clamp(f.life,0,1);
    const fw=ctx.measureText(f.str).width+18;
    ctx.fillStyle="rgba(10,5,30,0.55)";rr(ctx,pad,feedY+i*25,fw,21,8);ctx.fill();
    ctx.fillStyle=f.color;ctx.fillText(f.str,pad+9,feedY+i*25+15);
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
  // marcador de acerto (amarelo) e de eliminação (vermelho, maior) na mira
  const cross=crosshairPos();
  if(cross&&(state.hitmark>0||state.killmark>0)){
    const killM=state.killmark>0;
    const a=clamp((killM?state.killmark:state.hitmark)/(killM?320:130),0,1);
    const r0=killM?11:8,r1=killM?21:15;
    ctx.globalAlpha=a;
    ctx.strokeStyle=killM?"#ff5c5c":"#ffd76a";ctx.lineWidth=killM?3.6:2.6;ctx.lineCap="round";
    for(const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      ctx.beginPath();ctx.moveTo(cross.x+dx*r0,cross.y+dy*r0);
      ctx.lineTo(cross.x+dx*r1,cross.y+dy*r1);ctx.stroke();
    }
    if(killM){
      ctx.fillStyle="#ff5c5c";ctx.font="900 13px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("ELIMINADO",cross.x,cross.y-28);
    }
    ctx.globalAlpha=1;
  }
  // banner grande do evento (nome/descrição/contagem/duração) ou o
  // banner discreto de modo/gravidade quando não há evento
  if(state.event&&state.mode==="playing")drawEventBanner();
  if(state.banner&&state.mode==="playing"&&!state.banner.event){
    const b=state.banner,a=clamp(b.t,0,1);
    ctx.globalAlpha=a;ctx.textAlign="center";
    const bw=Math.min(VW-40,b.small?400:520),bx=VW/2-bw/2;
    const by=top+barH+10+(state.event?104:0);
    ctx.fillStyle=b.small?"rgba(10,20,40,0.72)":"rgba(40,16,4,0.82)";
    rr(ctx,bx,by,bw,b.sub?52:36,12);ctx.fill();
    ctx.strokeStyle=b.small?"rgba(125,243,255,0.8)":"rgba(255,179,92,0.9)";ctx.lineWidth=1.8;
    rr(ctx,bx,by,bw,b.sub?52:36,12);ctx.stroke();
    ctx.fillStyle="#fff";fitFont(b.text,bw-24,900,b.small?16:19);
    ctx.fillText(b.text,VW/2,by+24);
    if(b.sub){
      ctx.fillStyle="#ffe9c9";fitFont(b.sub,bw-24,700,13);
      ctx.fillText(b.sub,VW/2,by+43);
    }
    ctx.globalAlpha=1;
  }
  if(settings.showFps){
    ctx.textAlign="right";ctx.font="800 13px system-ui,sans-serif";
    ctx.fillStyle="rgba(6,3,18,0.62)";rr(ctx,VW-86,VH-34,76,24,8);ctx.fill();
    ctx.fillStyle="#51ff8a";ctx.fillText(Math.round(state.fps)+" FPS",VW-18,VH-17);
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
// Camada visual do evento (tela): alarmes nas bordas + efeito inconfundível
// de cada evento, suave e legível. Contagens escalam com a qualidade.
function drawEventOverlay(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return;
  const t=state.time,prog=eventProgress(ev);
  const quality=settings.quality==="performance"?0.5:1;
  const warn=ev.phase==="warning";
  ctx.save();
  if(ev.active){
    if(ev.id==="solar"){
      // clarão + raios dourados diagonais varrendo a tela
      const glare=ctx.createRadialGradient(VW*0.92,-VH*0.12,10,VW*0.92,-VH*0.12,VW*0.85);
      glare.addColorStop(0,`rgba(255,240,200,${0.5+0.14*Math.sin(t*3.1)})`);
      glare.addColorStop(0.4,"rgba(255,190,80,0.22)");
      glare.addColorStop(1,"rgba(255,150,40,0)");
      ctx.fillStyle=glare;ctx.fillRect(0,0,VW,VH);
      ctx.strokeStyle="rgba(255,215,130,0.5)";ctx.lineCap="round";
      const rays=Math.round(14*quality);
      for(let i=0;i<rays;i++){
        const off=((i*173+t*620)%(VW+520))-260;
        ctx.lineWidth=2+(i%3)*1.6;
        ctx.globalAlpha=0.24+0.3*Math.abs(Math.sin(t*2.4+i*1.7));
        ctx.beginPath();ctx.moveTo(off,-30);ctx.lineTo(off-VH*0.55,VH+30);ctx.stroke();
      }
      ctx.globalAlpha=1;
    }else if(ev.id==="overload"){
      // arcos elétricos nas bordas + pulso laranja do reator
      const pulse=0.1+0.09*Math.abs(Math.sin(t*5.4));
      const vg=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*0.3,VW/2,VH/2,Math.max(VW,VH)*0.72);
      vg.addColorStop(0,"rgba(255,150,60,0)");vg.addColorStop(1,`rgba(255,130,40,${pulse})`);
      ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
      ctx.strokeStyle="rgba(255,205,130,0.9)";ctx.lineWidth=2.2;ctx.lineCap="round";
      const bucket=Math.floor(t*11);
      const arcs=Math.round(7*quality);
      for(let i=0;i<arcs;i++){
        const seed=(i*97+bucket*57)%360;
        const edge=i%4;
        let x=edge===1?VW-4:edge===3?4:((seed*7)%VW);
        let y=edge===0?4:edge===2?VH-4:((seed*11)%VH);
        ctx.globalAlpha=0.55+0.45*Math.abs(Math.sin(t*13+i*2.9));
        ctx.beginPath();ctx.moveTo(x,y);
        for(let k=0;k<5;k++){
          x+=(edge===1?-1:edge===3?1:((seed+k*31)%41)-20)*2.1;
          y+=(edge===0?1:edge===2?-1:((seed+k*43)%41)-20)*2.1;
          ctx.lineTo(x,y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha=1;
    }else if(ev.id==="blackout"){
      // apagão: neon das bordas + religa piscando no fim
      const relight=ev.t<1.5?(Math.sin(t*26)>0?0.34:0):0;
      if(relight){ctx.fillStyle=`rgba(190,220,255,${relight})`;ctx.fillRect(0,0,VW,VH);}
      for(const [y,col] of [[VH-6,"255,110,231"],[6,"56,200,255"]]){
        const flick=Math.sin(t*17+y)>-0.86?1:0.25;
        ctx.fillStyle=`rgba(${col},${0.75*flick})`;
        ctx.fillRect(0,y-2,VW,4);
        const gg=ctx.createLinearGradient(0,y-46,0,y+46);
        gg.addColorStop(0,`rgba(${col},0)`);
        gg.addColorStop(0.5,`rgba(${col},${0.2*flick})`);
        gg.addColorStop(1,`rgba(${col},0)`);
        ctx.fillStyle=gg;ctx.fillRect(0,y-46,VW,92);
      }
    }else if(ev.id==="resonance"||ev.id==="emp"){
      // ondas de energia expandindo do centro (prisma violeta / EMP)
      const col=ev.id==="emp"?"167,139,250":"45,212,191";
      for(let i=0;i<3;i++){
        const ph=(t*0.42+i/3)%1;
        const r=ph*Math.max(VW,VH)*0.72;
        ctx.strokeStyle=`rgba(${col},${0.5*(1-ph)})`;
        ctx.lineWidth=3.4-ph*1.6;
        ctx.beginPath();ctx.ellipse(VW/2,VH/2,r,r*0.62,0,0,6.29);ctx.stroke();
      }
      if(ev.id==="emp"){
        // falhas rápidas de imagem (glitch) sem esconder o jogo
        const bucket=Math.floor(t*9);
        for(let i=0;i<3;i++){
          const gy=((bucket*131+i*197)%Math.max(60,VH-40));
          ctx.fillStyle=`rgba(${col},${0.1+0.08*Math.abs(Math.sin(t*19+i))})`;
          ctx.fillRect(0,gy,VW,5+(i%2)*7);
        }
      }
    }else if(ev.id==="blizzard"||ev.id==="sandstorm"){
      const wind=windAt(state.cam.x,state.cam.y)||260;
      const dir=Math.sign(wind),speed=Math.abs(wind)*2.6+260;
      const streaks=Math.round(46*quality);
      ctx.lineCap="round";
      for(let i=0;i<streaks;i++){
        const span=VW+260;
        const x=(((i*211+t*speed*dir)%span)+span)%span-130;
        const y=((i*97+Math.sin(t*2.2+i)*26)%(VH+40)+VH+40)%(VH+40)-20;
        const len=44+(i%4)*22;
        ctx.strokeStyle=ev.id==="blizzard"
          ?`rgba(240,252,255,${0.34+0.3*Math.abs(Math.sin(t*3+i))})`
          :`rgba(245,201,122,${0.3+0.3*Math.abs(Math.sin(t*3+i))})`;
        ctx.lineWidth=ev.id==="blizzard"?2.4:3.2;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-dir*len,y+len*0.14);ctx.stroke();
      }
      // névoa de neve/areia nas bordas
      const fog=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*0.34,VW/2,VH/2,Math.max(VW,VH)*0.74);
      fog.addColorStop(0,"rgba(255,255,255,0)");
      fog.addColorStop(1,ev.id==="blizzard"?"rgba(230,248,255,0.34)":"rgba(220,160,80,0.36)");
      ctx.fillStyle=fog;ctx.fillRect(0,0,VW,VH);
    }else if(ev.id==="current"){
      const wind=windAt(state.cam.x,state.cam.y)||260;
      const dir=Math.sign(wind),speed=Math.abs(wind)*1.9+170;
      const bubbles=Math.round(34*quality);
      ctx.strokeStyle="rgba(200,250,255,0.8)";ctx.lineWidth=1.8;
      for(let i=0;i<bubbles;i++){
        const span=VW+180;
        const x=(((i*167+t*speed*dir)%span)+span)%span-90;
        const y=((i*113-t*(34+(i%4)*12))%(VH+60)+VH+60)%(VH+60)-30;
        ctx.globalAlpha=0.4+0.5*Math.abs(Math.sin(t*2.6+i*1.8));
        ctx.beginPath();ctx.arc(x,y,2.4+(i%4)*1.7,0,6.29);ctx.stroke();
      }
      ctx.globalAlpha=1;
      ctx.fillStyle=`rgba(20,110,170,${0.1+0.05*Math.sin(t*1.9)})`;
      ctx.fillRect(0,0,VW,VH);
      // ondas de correnteza atravessando
      ctx.strokeStyle="rgba(125,243,255,0.34)";ctx.lineWidth=3;ctx.lineCap="round";
      for(let i=0;i<4;i++){
        const wy=VH*(0.2+i*0.2)+Math.sin(t*2+i*1.7)*12;
        ctx.beginPath();
        for(let x=0;x<=VW;x+=36){
          const yy=wy+Math.sin(x*0.014+t*4.4*dir+i)*7;
          x===0?ctx.moveTo(x,yy):ctx.lineTo(x,yy);
        }
        ctx.stroke();
      }
    }
  }
  // alarmes nas bordas (aviso = rápido e forte; ativo = pulso constante)
  const alarmSpeed=warn?9:5.2;
  const a=(warn?0.5:0.34)+0.3*Math.abs(Math.sin(t*alarmSpeed));
  ctx.strokeStyle=`rgba(${ev.rgb},${a})`;
  ctx.lineWidth=warn?7:5;
  ctx.strokeRect(3,3,VW-6,VH-6);
  ctx.strokeStyle=`rgba(${ev.rgb},${a*0.45})`;
  ctx.lineWidth=15;
  ctx.strokeRect(9,9,VW-18,VH-18);
  for(const [cx,cy] of [[18,18],[VW-18,18],[18,VH-18],[VW-18,VH-18]]){
    ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(t*alarmSpeed+cx*0.02));
    ctx.shadowColor=ev.color;ctx.shadowBlur=settings.quality==="performance"?0:16;
    ctx.fillStyle=ev.color;
    ctx.beginPath();ctx.arc(cx,cy,6.4,0,6.29);ctx.fill();
  }
  ctx.shadowBlur=0;ctx.globalAlpha=1;
  ctx.restore();
  return prog;
}
// Banner grande do evento: nome, descrição, mapa, contagem e duração.
function drawEventBanner(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return null;
  const prog=eventProgress(ev);
  const warn=ev.phase==="warning";
  const slide=clamp(ev.age*2.6,0,1),ease=1-Math.pow(1-slide,3);
  const bw=Math.min(660,VW-28),bh=92;
  const bx=VW/2-bw/2,by=64-(1-ease)*36;
  ctx.save();
  ctx.globalAlpha=0.25+0.75*ease;
  const bg=ctx.createLinearGradient(bx,by,bx,by+bh);
  bg.addColorStop(0,"rgba(16,10,40,0.92)");bg.addColorStop(1,"rgba(8,5,26,0.88)");
  ctx.fillStyle=bg;rr(ctx,bx,by,bw,bh,16);ctx.fill();
  ctx.shadowColor=ev.color;ctx.shadowBlur=settings.quality==="performance"?0:20;
  ctx.strokeStyle=ev.color;ctx.lineWidth=2.6;rr(ctx,bx,by,bw,bh,16);ctx.stroke();
  ctx.shadowBlur=0;
  // ícone em círculo
  ctx.fillStyle=`rgba(${ev.rgb},0.2)`;
  ctx.beginPath();ctx.arc(bx+40,by+bh/2-6,27,0,6.29);ctx.fill();
  ctx.strokeStyle=ev.color;ctx.lineWidth=2.2;
  ctx.beginPath();ctx.arc(bx+40,by+bh/2-6,27,0,6.29);ctx.stroke();
  ctx.font="26px system-ui,sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff";
  ctx.fillText(ev.icon,bx+40,by+bh/2+3);
  // nome + descrição + mapa
  ctx.textAlign="left";
  ctx.fillStyle=ev.color;
  fitFont((warn?"⚠ ":"")+ev.name,bw-190,900,25);
  ctx.fillText((warn?"⚠ ":"")+ev.name,bx+80,by+34);
  ctx.fillStyle="#fff";
  fitFont(ev.desc,bw-190,700,14.5);
  ctx.fillText(ev.desc,bx+80,by+56);
  ctx.fillStyle="rgba(210,225,255,0.85)";
  ctx.font="800 11px system-ui,sans-serif";
  ctx.fillText(ev.mapName.toUpperCase()+(warn?" · PREPARE-SE":" · EVENTO ATIVO"),bx+80,by+73);
  // contagem regressiva grande à direita
  ctx.textAlign="center";
  ctx.fillStyle="#fff";ctx.font="900 40px system-ui,sans-serif";
  ctx.fillText(String(prog.countdown),bx+bw-52,by+50);
  ctx.font="800 10.5px system-ui,sans-serif";ctx.fillStyle="rgba(210,225,255,0.9)";
  ctx.fillText(warn?"COMEÇA EM":"SEGUNDOS",bx+bw-52,by+68);
  // barra de duração (aviso enche; ativo esvazia)
  const barX=bx+14,barY=by+bh-13,barW=bw-28;
  ctx.fillStyle="rgba(0,0,0,0.62)";rr(ctx,barX,barY,barW,7,3.5);ctx.fill();
  const frac=warn?prog.frac:prog.remaining;
  if(frac>0.01){
    const fg=ctx.createLinearGradient(barX,0,barX+barW,0);
    fg.addColorStop(0,ev.color);fg.addColorStop(1,"#ffffff");
    ctx.fillStyle=fg;rr(ctx,barX+1,barY+1,(barW-2)*clamp(frac,0,1),5,2.5);ctx.fill();
  }
  ctx.restore();
  return {x:bx,y:by,w:bw,h:bh,phase:ev.phase,countdown:prog.countdown};
}
function drawDynamicLighting(){
  if(state.mode!=="playing"&&state.mode!=="paused"&&state.mode!=="ended")return;
  const ev=state.event&&state.event.active?state.event:null;
  const blackout=ev&&ev.id==="blackout";
  if(blackout){
    ctx.fillStyle="rgba(2,2,12,0.62)";ctx.fillRect(0,0,VW,VH);
  }
  if(settings.quality==="performance"&&!blackout)return;
  const zoom=cameraZoom();
  const toScreen=(x,y)=>({x:VW/2+(x-state.cam.x)*zoom,y:VH/2+(y-state.cam.y)*zoom});
  ctx.save();ctx.globalCompositeOperation="lighter";
  const glow=(x,y,r,color)=>{
    const p=toScreen(x,y),sr=r*zoom;
    if(p.x<-sr||p.x>VW+sr||p.y<-sr||p.y>VH+sr)return;
    const g=ctx.createRadialGradient(p.x,p.y,2,p.x,p.y,sr);
    g.addColorStop(0,color);g.addColorStop(1,"rgba(0,0,0,0)");
    ctx.fillStyle=g;ctx.fillRect(p.x-sr,p.y-sr,sr*2,sr*2);
  };
  // luzes por sala da nave
  if(SHIP)for(const r of SHIP.rooms)
    glow(r.x+r.w/2,r.y+70,330,"rgba(150,200,255,0.10)");
  // clarão dos tiros iluminando paredes próximas
  for(const f of state.fighters){
    if(!f.alive||f.muzzle<=0)continue;
    const pose=fighterGunPose(f);
    glow(pose.muzzle.x,pose.muzzle.y,blackout?300:190,
      blackout?"rgba(255,205,120,0.34)":"rgba(255,190,100,0.20)");
  }
  for(const b of state.bullets)
    if(b.weapon==="plasma"||b.weapon==="energy"||b.weapon==="rail")
      glow(b.x,b.y,120,"rgba(160,200,255,0.14)");
  if(state.core&&!state.core.carrier)glow(state.core.x,state.core.y,190,"rgba(255,215,106,0.22)");
  ctx.restore();
  // alarmes piscando durante eventos
  if(ev){
    const a=0.10+0.10*Math.abs(Math.sin(state.time*5.2));
    const vg=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*0.34,VW/2,VH/2,Math.max(VW,VH)*0.74);
    vg.addColorStop(0,"rgba(255,60,40,0)");vg.addColorStop(1,`rgba(255,60,40,${a})`);
    ctx.fillStyle=vg;ctx.fillRect(0,0,VW,VH);
  }
  if(ev&&ev.id==="sandstorm"){
    ctx.fillStyle="rgba(220,160,80,0.20)";ctx.fillRect(0,0,VW,VH);
  }
  if(ev&&ev.id==="solar"&&SHIP&&player&&!insideShip(player.x,player.y)){
    ctx.fillStyle=`rgba(255,190,90,${0.10+0.06*Math.sin(state.time*3)})`;
    ctx.fillRect(0,0,VW,VH);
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
  drawShip();
  drawStructures();
  drawObjectives();
  drawPlatforms();
  drawWalls();
  drawDoorsElevators();
  drawInteractives();
  drawPortals();
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")for(const p of state.pickups)drawPickup(p);
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")for(const f of state.fighters)drawFighter(f);
  drawBullets();
  for(const p of state.particles){
    ctx.globalAlpha=clamp(p.life/p.maxLife,0,1);
    ctx.fillStyle=p.color;ctx.strokeStyle=p.color;
    if(p.shape==="rect"){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot||0);
      ctx.fillRect(-p.size,-p.size*0.62,p.size*2,p.size*1.24);ctx.restore();
    }else if(p.shape==="ring"){
      ctx.lineWidth=2.2;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,6.29);ctx.stroke();
    }else{
      ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,6.29);ctx.fill();
    }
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
  drawDynamicLighting();
  drawForeground();
  drawEventOverlay();
  drawHUD();
  // arma voando até os cards + mira “+” no ponto de mira
  for(const e of state.fx){
    if(e.kind!=="flyWeapon"||e.t<0)continue;
    const t=clamp(e.t/e.dur,0,1),ease=1-Math.pow(1-t,3);
    const x=lerp(e.sx,VW/2,ease),y=lerp(e.sy,VH-34,ease)-Math.sin(t*Math.PI)*54;
    ctx.save();ctx.translate(x,y);ctx.rotate((1-t)*-0.5);
    ctx.shadowColor=e.color;ctx.shadowBlur=16;
    drawGunShape(ctx,e.weapon,lerp(1.15,0.62,t),player.look);
    ctx.restore();
  }
  if(state.mode==="playing"&&player.alive&&(aim.active||touch.aimJoy.active||(mouse.seen&&!touch.using))){
    const cp=crosshairPos(),cx=cp.x,cy=cp.y;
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
  let rawDt=(ts-lastTs)/1000;lastTs=ts;
  if(rawDt>0)state.fps=lerp(state.fps,1/Math.max(rawDt,0.001),0.08);
  let dt=Math.min(rawDt,1/30);
  if(state.mode==="playing"){
    update(dt);
  }else if(["menu","splash","mapSelect","modeSelect","customize"].includes(state.mode)){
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
  if(state.mode==="customize")drawCustomizePreview();
}

// ---------------------------------------------------------------- início
loadCharacterSprites(); // assíncrono: o jogo abre já, sprites entram ao carregar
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
  get SHIP(){return SHIP;},get doors(){return state.doors;},
  get walls(){return state.walls;},
  get elevators(){return state.elevators;},get interactives(){return state.interactives;},
  get currentMap(){return currentMap;},
  loadMap,mapById,openMapSelect,openModeSelect,openCustomize,finishSplash,breakWeapon,setAimMode,updateAimJoystick,resetAimJoystick,
  MODES,modeById,MAP_EVENTS,triggerEvent,eventProgress,drawEventBanner,drawEventOverlay,
  gravityAt,insideShip,windAt,explodeBarrel,
  mapWalls,shipWalls,lineOfSight,doorSensorState,doorSolidRect,drawWalls,drawDoorsElevators,
  auraState,characterOutlinePoints,fighterSilhouettePoints,traceSilhouettePath,
  registerCharacterSpriteProvider,unregisterCharacterSpriteProvider,weaponCardLayout,
  CUSTOM_COLORS,CUSTOM_OPTIONS,DEFAULT_CUSTOM,sanitizeCustom,setCustom,randomizeCustom,applyCustom,
  CHARACTER_IDS,CHARACTER_LABELS,SKIN_IDS,SKIN_DEFS,PRIMARY_TO_SKIN,ROSTER,
  spriteAssets,spriteReady,loadCharacterSprites,installCharacterSpriteData,
  spriteAnimState,spriteGunGeometry,spriteOutlinePoints,drawSpriteBody,
  drawSpriteAura,drawSheetWeapon,drawCharacterPortrait,drawCharacterHero,
  characterOf,skinOf,WEAPON_SHEET,pingPongSeq,drawFighter,drawFighterBody,
  drawAura,auraOutlinePoints,drawShip,drawCustomizePreview,crosshairPos,vibrate,startWave,drawDynamicLighting,drawGunShape,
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
  version:"0.7.0",
};
if(new URLSearchParams(location.search).get("autostart")==="1"){finishSplash();startGame();}

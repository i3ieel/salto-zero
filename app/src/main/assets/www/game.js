"use strict";
/* SALTO ZERO v0.2.0 — arena shooter 2D original.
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
let settings={volume:80,mute:false,music:true,camera:"normal",btnSize:100,btnOpacity:55};
let best=null;
try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(raw){const s=JSON.parse(raw); if(s.settings)settings=Object.assign(settings,s.settings); best=s.best||null;}
}catch(e){}
if(!["perto","normal","longe"].includes(settings.camera))settings.camera="normal";
function save(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({settings,best}));}catch(e){}
  applyControlSettings();
}
function applyControlSettings(){
  const wrap=$("wrap");
  wrap.style.setProperty("--btnScale",(settings.btnSize/100).toFixed(2));
  wrap.style.setProperty("--btnOpacity",(settings.btnOpacity/100).toFixed(2));
  if(masterGain) masterGain.gain.value=settings.mute?0:(settings.volume/100)*0.9;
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
let AC=null, masterGain=null, musicTimer=null, musicStep=0;
function initAudio(){
  if(AC){ if(AC.state==="suspended")AC.resume(); return; }
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=AC.createGain(); masterGain.connect(AC.destination);
    applyControlSettings(); startMusic();
  }catch(e){ AC=null; }
}
function tone(freq,dur,type,vol,slideTo,delay){
  if(!AC)return;
  const t=AC.currentTime+(delay||0);
  const o=AC.createOscillator(), g=AC.createGain();
  o.type=type||"square"; o.frequency.setValueAtTime(freq,t);
  if(slideTo)o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+dur);
  g.gain.setValueAtTime(vol||0.15,t);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); g.connect(masterGain); o.start(t); o.stop(t+dur+0.02);
}
function noiseBurst(dur,vol,filterFreq,delay){
  if(!AC)return;
  const t=AC.currentTime+(delay||0);
  const len=Math.max(1,Math.floor(AC.sampleRate*dur));
  const buf=AC.createBuffer(1,len,AC.sampleRate), d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const src=AC.createBufferSource(); src.buffer=buf;
  const f=AC.createBiquadFilter(); f.type="lowpass"; f.frequency.value=filterFreq||1200;
  const g=AC.createGain(); g.gain.setValueAtTime(vol,t);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  src.connect(f); f.connect(g); g.connect(masterGain); src.start(t);
}
const SFX={
  pistol(){noiseBurst(0.09,0.20,2600);tone(720,0.07,"square",0.06,180);},
  smg(){noiseBurst(0.05,0.13,3400);tone(860,0.04,"square",0.045,300);},
  rifle(){noiseBurst(0.07,0.16,3200);tone(520,0.05,"sawtooth",0.05,160);},
  shotgun(){noiseBurst(0.22,0.34,1100);tone(180,0.18,"square",0.12,60);},
  sniper(){noiseBurst(0.3,0.3,2000);tone(340,0.26,"sawtooth",0.12,55);},
  heavy(){noiseBurst(0.08,0.19,1500);tone(210,0.07,"square",0.1,80);},
  grenade(){tone(300,0.16,"sine",0.14,90);noiseBurst(0.12,0.12,700);},
  rail(){tone(1400,0.28,"sawtooth",0.14,120);noiseBurst(0.2,0.1,5000);},
  rocket(){noiseBurst(0.35,0.22,900);tone(240,0.3,"sawtooth",0.08,70);},
  energy(){tone(980,0.09,"sine",0.11,420);},
  plasma(){tone(620,0.18,"sine",0.13,1240);tone(310,0.18,"triangle",0.08,620);},
  cryo(){noiseBurst(0.16,0.1,6500);tone(1560,0.14,"sine",0.08,2100);},
  explosion(){noiseBurst(0.55,0.4,500);tone(90,0.5,"sine",0.3,32);},
  jump(){tone(300,0.14,"sine",0.08,560);},
  thruster(){noiseBurst(0.28,0.14,1600);tone(420,0.24,"sawtooth",0.05,760);},
  pickup(){tone(660,0.09,"sine",0.14);tone(990,0.13,"sine",0.14,null,0.08);},
  heal(){tone(520,0.12,"sine",0.13);tone(780,0.16,"sine",0.13,null,0.1);},
  hurt(){tone(200,0.12,"square",0.12,110);},
  hit(){tone(1150,0.05,"sine",0.07);},
  lock(){tone(1320,0.06,"sine",0.06);},
  portal(){tone(240,0.4,"sine",0.16,1440);tone(480,0.4,"triangle",0.1,1920,0.05);noiseBurst(0.3,0.06,3000);},
  death(){tone(420,0.45,"sawtooth",0.13,60);noiseBurst(0.3,0.16,800);},
  reload(){tone(340,0.06,"square",0.07);tone(520,0.06,"square",0.07,null,0.14);},
  empty(){tone(900,0.04,"square",0.06);},
  respawn(){tone(440,0.1,"sine",0.1);tone(880,0.16,"sine",0.1,null,0.09);},
  win(){[523,659,784,1046].forEach((f,i)=>tone(f,0.32,"triangle",0.18,null,i*0.16));},
  lose(){[392,330,262].forEach((f,i)=>tone(f,0.36,"triangle",0.16,null,i*0.2));},
  tie(){[440,440,587].forEach((f,i)=>tone(f,0.3,"triangle",0.16,null,i*0.18));},
};
function startMusic(){
  if(musicTimer||!AC)return;
  const roots=[110,87.31,130.81,98], chords=[[220,261.6,329.6],[174.6,220,261.6],[261.6,329.6,392],[196,246.9,293.7]];
  musicTimer=setInterval(()=>{
    if(!settings.music||settings.mute||state.mode!=="playing")return;
    const bar=Math.floor(musicStep/8)%4, beat=musicStep%8;
    if(beat%2===0)tone(roots[bar],0.42,"triangle",0.055);
    if(beat===0)chords[bar].forEach(f=>tone(f,1.7,"sine",0.022));
    if(beat===4||beat===7)tone(chords[bar][beat%3]*2,0.3,"sine",0.028);
    musicStep++;
  },240);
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
// Obstáculos sólidos: bloqueiam movimento E tiros (coberturas/esconderijos)
const SOLIDS=[
  {x:760, y:1400,w:56, h:180,kind:"pillar"},
  {x:2584,y:1400,w:56, h:180,kind:"pillar"},
  {x:1620,y:1466,w:160,h:114,kind:"crate"},
  {x:280, y:1490,w:124,h:90, kind:"crate"},
  {x:2996,y:1490,w:124,h:90, kind:"crate"},
  {x:452, y:1242,w:46, h:128,kind:"pillar"},
  {x:2902,y:1242,w:46, h:128,kind:"pillar"},
  {x:1672,y:980, w:56, h:160,kind:"pillar"},
  {x:1080,y:760, w:52, h:180,kind:"pillar"},
  {x:2268,y:760, w:52, h:180,kind:"pillar"},
  {x:620, y:554, w:48, h:176,kind:"pillar"},
  {x:2732,y:554, w:48, h:176,kind:"pillar"},
  {x:1660,y:380, w:80, h:150,kind:"block"},
  {x:1240,y:1470,w:110,h:110,kind:"crate"},
  {x:2050,y:1470,w:110,h:110,kind:"crate"},
];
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
  pistol: {id:"pistol", name:"Pistola P-9",          dmg:13,rate:260, speed:950, mag:12,reload:850, spread:0.016,pellets:1,auto:false,color:"#ffd76a",len:30,sfx:"pistol", pickupAmmo:0,  life:0.95,recoil:16, lockRange:900, turn:9,  weight:0},
  smg:    {id:"smg",    name:"Submetralhadora Vespa",dmg:7, rate:75,  speed:980, mag:36,reload:1050,spread:0.062,pellets:1,auto:true, color:"#ffe9a3",len:36,sfx:"smg",    pickupAmmo:144,life:0.72,recoil:10, lockRange:740, turn:8.5,weight:5},
  rifle:  {id:"rifle",  name:"Rifle Vetor",          dmg:10,rate:115, speed:1080,mag:30,reload:1250,spread:0.032,pellets:1,auto:true, color:"#bffcff",len:44,sfx:"rifle",  pickupAmmo:90, life:1.0, recoil:22, lockRange:960, turn:8,  weight:5},
  shotgun:{id:"shotgun",name:"Escopeta Fragmento",   dmg:8, rate:850, speed:830, mag:6, reload:1500,spread:0.15, pellets:7,auto:false,color:"#ffb35c",len:42,sfx:"shotgun",pickupAmmo:24, life:0.42,recoil:150,lockRange:460, turn:7,  weight:4},
  sniper: {id:"sniper", name:"Rifle Prisma",         dmg:85,rate:1500,speed:1950,mag:5, reload:1700,spread:0.002,pellets:1,auto:false,color:"#a3ffd7",len:54,sfx:"sniper", pickupAmmo:15, life:0.85,recoil:170,lockRange:1180,turn:4.2,weight:2},
  heavy:  {id:"heavy",  name:"Metralhadora Muralha", dmg:8, rate:92,  speed:1020,mag:60,reload:2100,spread:0.055,pellets:1,auto:true, color:"#ffcf3f",len:50,sfx:"heavy",  pickupAmmo:180,life:0.92,recoil:34, lockRange:900, turn:5,  weight:3},
  grenade:{id:"grenade",name:"Lança-Granadas Arco",  dmg:58,rate:900, speed:640, mag:6, reload:1600,spread:0.012,pellets:1,auto:false,color:"#9dff57",len:44,sfx:"grenade",pickupAmmo:18, life:2.4, recoil:80, lockRange:780, turn:6,  weight:3,explosive:true,splash:135,grav:980},
  rocket: {id:"rocket", name:"Lançador Cometa",      dmg:56,rate:980, speed:660, mag:4, reload:1750,spread:0.01, pellets:1,auto:false,color:"#ff8a5c",len:48,sfx:"rocket", pickupAmmo:10, life:2.1, recoil:110,lockRange:980, turn:5.5,weight:2,explosive:true,splash:130},
  energy: {id:"energy", name:"Pulso Neon",           dmg:7, rate:72,  speed:1180,mag:42,reload:1100,spread:0.042,pellets:1,auto:true, color:"#ff6ee7",len:40,sfx:"energy", pickupAmmo:126,life:0.85,recoil:8,  lockRange:920, turn:8.5,weight:4},
  rail:   {id:"rail",   name:"Lança de Íons",        dmg:72,rate:1250,speed:2200,mag:4, reload:1650,spread:0,    pellets:1,auto:false,color:"#7df3ff",len:52,sfx:"rail",   pickupAmmo:12, life:0.78,recoil:120,lockRange:1120,turn:4.8,weight:2,pierce:true},
  plasma: {id:"plasma", name:"Plasma Perseguidor",   dmg:17,rate:330, speed:540, mag:18,reload:1400,spread:0.02, pellets:1,auto:true, color:"#c792ff",len:42,sfx:"plasma", pickupAmmo:54, life:2.6, recoil:26, lockRange:920, turn:7,  weight:3,homing:true},
  cryo:   {id:"cryo",   name:"Congelante Geada",     dmg:9, rate:140, speed:920, mag:24,reload:1250,spread:0.03, pellets:1,auto:true, color:"#9be9ff",len:40,sfx:"cryo",   pickupAmmo:96, life:0.82,recoil:14, lockRange:860, turn:8,  weight:3,slow:true},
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
    lockTarget:null,lockT:0,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,skill:rand(0.82,1.02),stuckT:0,lastX:0},
  };
}

// ---------------------------------------------------------------- estado
const MATCH={duration:300};
const state={
  mode:"menu",
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[],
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
  state.bullets=[];state.particles=[];state.texts=[];state.feed=[];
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
  f.cooldown=0;f.reloadT=0;f.hurtFlash=0;f.slowT=0;f.portalCd=1.2;f.lockTarget=null;f.lockT=0;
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
const touch={left:false,right:false,firing:false,jumpQueued:false,using:false};
let jumpQueued=false;

window.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k))e.preventDefault();
  if(e.repeat)return;
  keys[k]=true;
  if(k==="w"||k===" "||k==="arrowup")jumpQueued=true;
  if(state.mode==="playing"&&player&&player.alive){
    if(k==="q")swapWeapon(player,-1);
    if(k==="e")swapWeapon(player,1);
    if(k==="r")startReload(player);
    const num=parseInt(k,10);
    if(!isNaN(num))selectWeapon(player,ownedWeapons(player)[num===0?9:num-1]);
  }
  if(k==="p"||k==="escape"){
    if(state.mode==="playing")pauseGame();
    else if(state.mode==="paused")resumeGame();
  }
  if(k==="enter"&&state.mode==="menu")startGame();
});
window.addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=false;});
canvas.addEventListener("mousemove",e=>{mouse.x=e.clientX;mouse.y=e.clientY;mouse.seen=true;});
canvas.addEventListener("mousedown",e=>{initAudio();if(e.button===0)mouse.down=true;});
window.addEventListener("mouseup",()=>mouse.down=false);
canvas.addEventListener("wheel",e=>{
  if(state.mode==="playing"&&player&&player.alive)swapWeapon(player,e.deltaY>0?1:-1);
},{passive:true});
canvas.addEventListener("contextmenu",e=>e.preventDefault());
canvas.addEventListener("pointerdown",e=>{
  initAudio();
  if(e.pointerType!=="mouse"){touch.using=true;if(state.mode==="playing")$("touchUI").classList.remove("hidden");}
});

// Botões de toque: segurar = ativo (multitouch real, um ponteiro por botão)
function bindHoldButton(id,onDown,onUp){
  const el=$(id);
  const down=e=>{e.preventDefault();e.stopPropagation();initAudio();touch.using=true;
    try{el.setPointerCapture&&el.setPointerCapture(e.pointerId);}catch(err){}
    el.classList.add("pressed");onDown();};
  const up=e=>{el.classList.remove("pressed");if(onUp)onUp();};
  el.addEventListener("pointerdown",down);
  ["pointerup","pointercancel","lostpointercapture"].forEach(ev=>el.addEventListener(ev,up));
  el.addEventListener("contextmenu",e=>e.preventDefault());
}
bindHoldButton("btnLeft", ()=>{touch.left=true;},  ()=>{touch.left=false;});
bindHoldButton("btnRight",()=>{touch.right=true;}, ()=>{touch.right=false;});
bindHoldButton("btnJump", ()=>{touch.jumpQueued=true;});
bindHoldButton("btnFire", ()=>{touch.firing=true;},()=>{touch.firing=false;});
$("btnPause").addEventListener("click",()=>{initAudio();if(state.mode==="playing")pauseGame();});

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
  state.mode="playing";show(null);
  $("touchUI").classList.toggle("hidden",!isTouchDevice());
  $("btnPause").classList.remove("hidden");
  $("weaponCards").classList.remove("hidden");
  touch.left=touch.right=touch.firing=false;mouse.down=false;
  updateCards(true);resize();
}
function pauseGame(){
  if(state.mode!=="playing")return;
  state.mode="paused";renderScore($("pauseScore"));show("pause");
  $("btnPause").classList.add("hidden");
}
function resumeGame(){
  if(state.mode!=="paused")return;
  state.mode="playing";show(null);$("btnPause").classList.remove("hidden");
}
function goMenu(){
  state.mode="menu";show("menu");showBest();
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  resize();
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
$("btnSettings").addEventListener("click",()=>{initAudio();syncSettingsUI();show("settings");});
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
function syncSettingsUI(){
  $("setVolume").value=settings.volume;$("setMute").checked=settings.mute;
  $("setMusic").checked=settings.music;
  $("setBtnSize").value=settings.btnSize;$("setBtnOpacity").value=settings.btnOpacity;
  syncCameraUI();
}
$("setVolume").addEventListener("input",e=>{settings.volume=+e.target.value;settings.mute=false;$("setMute").checked=false;save();});
$("setMute").addEventListener("change",e=>{settings.mute=e.target.checked;save();});
$("setMusic").addEventListener("change",e=>{settings.music=e.target.checked;save();});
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
  f.weapon=id;f.reloadT=0;f.cooldown=Math.max(f.cooldown,150);
  if(f.isPlayer){addText(f.x,f.y-58,WEAPONS[id].name,"#bffcff",16);SFX.reload();}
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

// ---------------------------------------------------------------- mira travada
function hasLOS(a,b){
  const steps=22;
  for(let i=1;i<steps;i++){
    const t=i/steps,x=lerp(a.x,b.x,t),y=lerp(a.y-10,b.y-10,t);
    for(const s of SOLIDS){
      if(x>s.x&&x<s.x+s.w&&y>s.y&&y<s.y+s.h)return false;
    }
  }
  return true;
}
function lockRangeOf(f){return WEAPONS[f.weapon].lockRange;}
function isValidLock(f,target,rangeScale){
  return target&&target.alive&&target!==f&&
    dist2(f.x,f.y,target.x,target.y)<=Math.pow(lockRangeOf(f)*(rangeScale||1),2)&&
    hasLOS(f,target);
}
// Inimigo vivo/visível mais próximo dentro do alcance da arma
function selectLockTarget(f){
  let bestT=null,bestD=1e12;
  const range=lockRangeOf(f);
  for(const o of state.fighters){
    if(o===f||!o.alive)continue;
    const d=dist2(f.x,f.y,o.x,o.y);
    if(d<bestD&&d<=range*range&&hasLOS(f,o)){bestD=d;bestT=o;}
  }
  return bestT;
}
// Atualiza a trava: mantém o alvo enquanto válido; troca se morrer/sair de alcance/visão.
// A arma gira com velocidade limitada (sem acerto perfeito instantâneo).
function updateLock(f,dt){
  if(!isValidLock(f,f.lockTarget,1.12)){
    const next=selectLockTarget(f);
    if(next&&next!==f.lockTarget){f.lockT=0;if(f.isPlayer)SFX.lock();}
    f.lockTarget=next;
  }
  if(!f.lockTarget){f.lockT=0;return null;}
  f.lockT+=dt;
  const t=f.lockTarget,w=WEAPONS[f.weapon];
  const dist=Math.hypot(t.x-f.x,t.y-f.y);
  const lead=clamp(dist/Math.max(300,w.speed),0,0.6)*0.45;
  const tx=t.x+t.vx*lead, ty=(t.y-10)+t.vy*lead*0.55;
  const desired=Math.atan2(ty-(f.y-10),tx-f.x);
  const maxTurn=w.turn*dt;
  f.aim+=clamp(angDiff(desired,f.aim),-maxTurn,maxTurn);
  f.facing=Math.cos(f.aim)>=0?1:-1;
  return t;
}

// ---------------------------------------------------------------- armas / combate
function startReload(f){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.reloadT>0||inv.mag>=w.mag||inv.reserve<=0)return;
  f.reloadT=w.reload;
  if(f.isPlayer||nearPlayer(f,520))SFX.reload();
}
function nearPlayer(f,d){return player&&dist2(f.x,f.y,player.x,player.y)<d*d;}
function tryShoot(f,extraSpread){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.cooldown>0||f.reloadT>0||!f.alive)return false;
  if(inv.mag<=0){
    if(f.isPlayer)SFX.empty();
    startReload(f);f.cooldown=220;return false;
  }
  inv.mag--;f.cooldown=w.rate;f.muzzle=70;f.recoilT=110;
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
      target:w.homing?(f.lockTarget||selectLockTarget(f)):null,
      hitSet:new Set(),
    });
  }
  burst(gx,gy,w.id==="shotgun"||w.id==="sniper"?8:3,"#ffcf7a",190,0.14,3);
  f.vx-=Math.cos(f.aim)*w.recoil;
  if(f.isPlayer||nearPlayer(f,820))SFX[w.sfx]();
  if(inv.mag===0)startReload(f);
  return true;
}
function explode(x,y,owner,weaponId){
  const w=WEAPONS[weaponId];
  burst(x,y,42,"#ff8a3c",460,0.6,6,500);
  burst(x,y,22,"#ffd76a",300,0.45,5,300);
  burst(x,y,14,"#8a7dff",200,0.7,7,-120);
  state.shake=Math.min(16,state.shake+(nearPlayer({x,y},620)?9:3));
  if(nearPlayer({x,y},950))SFX.explosion();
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
  if(victim.shield>0){const absorbed=Math.min(victim.shield,left);victim.shield-=absorbed;left-=absorbed;}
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
  victim.lockTarget=null;
  burst(victim.x,victim.y,34,victim.body,380,0.7,5,700);
  burst(victim.x,victim.y,18,victim.accent,280,0.6,4,500);
  if(nearPlayer(victim,950))SFX.death();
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
      if(Math.abs(f.x-p.x)>42||Math.abs(f.y-p.y)>56)continue;
      if(p.kind==="health"){
        if(f.hp>=100)continue;
        f.hp=Math.min(100,f.hp+p.amount);
        if(f.isPlayer){addText(f.x,f.y-60,"+"+p.amount+" VIDA","#51ff8a",18);SFX.heal();}
      }else if(p.kind==="shield"){
        if(f.shield>=100)continue;
        f.shield=Math.min(100,f.shield+p.amount);
        if(f.isPlayer){addText(f.x,f.y-60,"+"+p.amount+" ESCUDO","#7df3ff",18);SFX.pickup();}
      }else{
        const isNew=giveWeapon(f,p.weapon);
        if(f.isPlayer){
          if(isNew)f.weapon=p.weapon;
          addText(f.x,f.y-60,WEAPONS[p.weapon].name+(isNew?"!":" +munição"),"#ffd76a",18);SFX.pickup();
        }else if(isNew&&Math.random()<0.8)f.weapon=p.weapon;
      }
      burst(p.x,p.y,14,p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a",220,0.4,3.5);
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
  f.portalCd=3;f.lockTarget=null;
  burst(f.x,f.y,26,"#7df3ff",320,0.5,4);
  burst(f.x,f.y,16,"#c792ff",240,0.6,4);
  state.stats.portals++;
  if(f.isPlayer||nearPlayer(f,700))SFX.portal();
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
  return PLATFORMS.some(p=>px>p.x&&px<p.x+p.w&&py>p.y-6&&py<p.y+p.h+70)||
         SOLIDS.some(s=>px>s.x&&px<s.x+s.w&&py>s.y-6&&py<s.y+s.h+70);
}
function solidAhead(f,dir){
  const px=f.x+dir*(f.w/2+16);
  return SOLIDS.some(s=>px>s.x&&px<s.x+s.w&&f.y+f.h/2>s.y+14&&f.y-f.h/2<s.y+s.h);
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
  const los=target&&distT<920&&hasLOS(f,target);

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
    else if(move!==0&&solidAhead(f,move))ai.wantJump=true;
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
    f.lockTarget=target;
    if(Math.abs(angDiff(desired,f.aim))<0.17&&distT<Math.min(860,WEAPONS[f.weapon].lockRange+60)){
      const w=WEAPONS[f.weapon];
      if(w.auto||Math.random()<dt*7)tryShoot(f,(1.05-ai.skill)*0.05);
    }
  }else{
    f.lockTarget=null;
    if(move!==0)f.facing=move;
    f.aim=f.facing>0?0:Math.PI;
  }
}

// ---------------------------------------------------------------- física / atualização
function jump(f){
  if(!f.alive)return;
  if(f.onGround){
    f.vy=-850;f.onGround=false;f.jumps=1;
    burst(f.x,f.y+f.h/2,6,"#cfc6ff",150,0.3,3);
    if(f.isPlayer)SFX.jump();
  }else if(f.jumps===1){
    f.vy=-780;f.jumps=2;
    for(let i=0;i<16;i++)
      state.particles.push({x:f.x+rand(-8,8),y:f.y+f.h/2,vx:rand(-70,70)-f.vx*0.25,vy:rand(220,420),
        life:rand(0.25,0.5),maxLife:0.5,color:i%3?"#ffb35c":"#7df3ff",size:rand(2.5,5),grav:-300});
    if(f.isPlayer||nearPlayer(f,560))SFX.thruster();
  }
}
function moveFighter(f,dt,moveDir){
  const slowMul=f.slowT>0?0.45:1;
  const maxSpeed=(f.isPlayer?382:346*f.ai.skill)*slowMul;
  const accel=f.onGround?2600:1700;
  if(moveDir!==0){
    f.vx=clamp(f.vx+moveDir*accel*dt,-maxSpeed,maxSpeed);
    if(f.isPlayer||!f.ai.target)f.facing=moveDir;
  }else{
    const fr=f.onGround?2400:260;
    f.vx=Math.abs(f.vx)<=fr*dt?0:f.vx-Math.sign(f.vx)*fr*dt;
  }
  f.vy=Math.min(f.vy+GRAV*dt,1250);
  const prevBottom=f.y+f.h/2;
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  f.x=clamp(f.x,52,WORLD.w-52);
  f.y=Math.max(f.y,40);
  f.onGround=false;
  // plataformas one-way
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
  // sólidos: empurra para fora pelo menor eixo
  for(const s of SOLIDS){
    const overlapX=Math.min(f.x+f.w/2,s.x+s.w)-Math.max(f.x-f.w/2,s.x);
    const overlapY=Math.min(f.y+f.h/2,s.y+s.h)-Math.max(f.y-f.h/2,s.y);
    if(overlapX<=0||overlapY<=0)continue;
    if(overlapY<=overlapX){
      if(f.y<s.y+s.h/2){f.y=s.y-f.h/2;if(f.vy>0)f.vy=0;f.onGround=true;f.jumps=0;}
      else{f.y=s.y+s.h+f.h/2;if(f.vy<0)f.vy=0;}
    }else{
      if(f.x<s.x+s.w/2)f.x=s.x-f.w/2;else f.x=s.x+s.w+f.w/2;
      f.vx=0;
    }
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
  if(f.reloadT>0){
    f.reloadT-=dt*1000;
    if(f.reloadT<=0){
      const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
      if(inv){
        const need=w.mag-inv.mag,take=inv.reserve===Infinity?need:Math.min(need,inv.reserve);
        inv.mag+=take;if(inv.reserve!==Infinity)inv.reserve-=take;
      }
    }
  }
  if(!f.alive){
    f.deadT+=dt;f.respawnT-=dt;
    if(f.respawnT<=0&&state.mode==="playing")spawnFighter(f,false);
  }
}

function updatePlayer(dt){
  if(!player.alive){player.lockTarget=null;return;}
  let move=0;
  if(keys["a"]||keys["arrowleft"]||touch.left)move-=1;
  if(keys["d"]||keys["arrowright"]||touch.right)move+=1;
  moveFighter(player,dt,move);
  if(jumpQueued||touch.jumpQueued){jump(player);jumpQueued=false;touch.jumpQueued=false;}

  const firing=touch.firing||mouse.down||keys["j"]||keys["f"];
  if(firing){
    // Mira travada: gira até o inimigo visível mais próximo; sem alvo, atira para onde olha
    const target=updateLock(player,dt);
    if(!target){
      if(move!==0)player.facing=move;
      const desired=player.facing>0?0:Math.PI;
      player.aim+=clamp(angDiff(desired,player.aim),-10*dt,10*dt);
    }
    const w=WEAPONS[player.weapon];
    // Dispersão extra enquanto a trava ainda está girando/alinhando
    let extra=0;
    if(target){
      const desired=Math.atan2((target.y-10)-(player.y-10),target.x-player.x);
      extra=Math.max(0,Math.abs(angDiff(desired,player.aim))-0.04)*0.35+(player.lockT<0.16?0.02:0);
    }
    if(!player._triggerHeld)player._shotBuffer=0.16;
    if(w.auto)tryShoot(player,extra);
    else if(player._shotBuffer>0&&tryShoot(player,extra))player._shotBuffer=0;
    player._triggerHeld=true;
  }else{
    player._triggerHeld=false;
    player.lockTarget=null;player.lockT=0;
    if(mouse.seen&&!touch.using){
      // Mouse só aponta a direção (para onde o personagem olha) quando não está atirando
      const zoom=cameraZoom();
      const wx=state.cam.x+(mouse.x-VW/2)/zoom, wy=state.cam.y+(mouse.y-VH/2)/zoom;
      player.aim=Math.atan2(wy-(player.y-10),wx-player.x);
      player.facing=Math.cos(player.aim)>=0?1:-1;
    }else if(move!==0){
      player.facing=move;
      player.aim=move>0?0:Math.PI;
    }
  }
  if(player._shotBuffer>0)player._shotBuffer-=dt;
}

function updateBullets(dt){
  for(let i=state.bullets.length-1;i>=0;i--){
    const b=state.bullets[i];
    b.life-=dt;
    if(b.grav)b.vy+=b.grav*dt;
    if(b.homing){
      if(!b.target||!b.target.alive)b.target=selectLockTarget(b.owner);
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
      for(const sol of SOLIDS){
        if(b.x>sol.x&&b.x<sol.x+sol.w&&b.y>sol.y&&b.y<sol.y+sol.h){
          if(b.explosive)explode(b.x,b.y,b.owner,b.weapon);
          else burst(b.x,b.y,5,"#ffe9a3",200,0.25,2.5);
          dead=true;break;
        }
      }
      if(dead)break;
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
      ctx.strokeStyle="rgba(90,70,170,0.5)";ctx.lineWidth=5;
      ctx.beginPath();
      ctx.moveTo(p.x+34,p.y+p.h);ctx.lineTo(p.x+16,p.y+p.h+50);
      ctx.moveTo(p.x+p.w-34,p.y+p.h);ctx.lineTo(p.x+p.w-16,p.y+p.h+50);
      ctx.stroke();
    }
    const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
    g.addColorStop(0,"#4b3a8f");g.addColorStop(0.35,"#33236e");g.addColorStop(1,"#1c1145");
    ctx.fillStyle=g;rr(ctx,p.x,p.y,p.w,p.h,7);ctx.fill();
    ctx.fillStyle="#7df3ff";ctx.fillRect(p.x+4,p.y,p.w-8,3.5);
    ctx.fillStyle="rgba(255,138,42,0.9)";
    for(let x=p.x+26;x<p.x+p.w-20;x+=92)ctx.fillRect(x,p.y+p.h-8,34,4);
    ctx.fillStyle="rgba(220,235,255,0.55)";
    for(let x=p.x+14;x<p.x+p.w-8;x+=46){ctx.beginPath();ctx.arc(x,p.y+p.h/2+2,2.2,0,6.29);ctx.fill();}
    if(p.ground){
      ctx.fillStyle="rgba(125,243,255,0.16)";ctx.fillRect(p.x,p.y+10,p.w,2);
      [p.x+24,p.x+p.w-24].forEach(x=>{
        const lg=ctx.createLinearGradient(0,p.y-210,0,p.y);
        lg.addColorStop(0,"rgba(125,243,255,0)");lg.addColorStop(1,"rgba(125,243,255,0.5)");
        ctx.fillStyle=lg;ctx.fillRect(x-3,p.y-210,6,210);
      });
    }
  }
  // sólidos / coberturas
  for(const s of SOLIDS){
    const g=ctx.createLinearGradient(s.x,s.y,s.x+s.w,s.y+s.h);
    g.addColorStop(0,"#5a459e");g.addColorStop(0.5,"#3a2a78");g.addColorStop(1,"#241653");
    ctx.fillStyle=g;rr(ctx,s.x,s.y,s.w,s.h,6);ctx.fill();
    ctx.strokeStyle="rgba(160,130,255,0.55)";ctx.lineWidth=2;rr(ctx,s.x,s.y,s.w,s.h,6);ctx.stroke();
    ctx.fillStyle="#7df3ff";ctx.fillRect(s.x+3,s.y,s.w-6,3.5);
    // painéis e faixas de alerta
    ctx.fillStyle="rgba(10,6,34,0.35)";
    const rows=Math.max(1,Math.floor(s.h/46));
    for(let i=1;i<rows;i++)ctx.fillRect(s.x+5,s.y+i*(s.h/rows),s.w-10,2.5);
    ctx.save();ctx.beginPath();ctx.rect(s.x,s.y+s.h-15,s.w,15);ctx.clip();
    ctx.fillStyle="rgba(255,170,40,0.85)";
    for(let x=s.x-16;x<s.x+s.w+16;x+=26){
      ctx.beginPath();ctx.moveTo(x,s.y+s.h);ctx.lineTo(x+10,s.y+s.h-15);ctx.lineTo(x+20,s.y+s.h-15);ctx.lineTo(x+10,s.y+s.h);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    const blink=0.4+0.6*Math.abs(Math.sin(state.time*2.6+s.x));
    ctx.fillStyle=`rgba(255,90,90,${blink})`;
    ctx.beginPath();ctx.arc(s.x+s.w/2,s.y+13,3,0,6.29);ctx.fill();
  }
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
  const bobY=Math.sin(state.time*2.6+p.bob)*5;
  const y=p.y+bobY;
  if(!p.active)return;
  const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a";
  const pulse=1+Math.sin(state.time*4+p.bob)*0.07;
  ctx.save();ctx.translate(p.x,y);ctx.scale(pulse,pulse);
  ctx.shadowColor=color;ctx.shadowBlur=15;
  ctx.fillStyle="rgba(14,8,38,0.9)";rr(ctx,-22,-22,44,44,11);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=2.2;rr(ctx,-22,-22,44,44,11);ctx.stroke();
  ctx.shadowBlur=0;
  if(p.kind==="health"){
    ctx.fillStyle="#51ff8a";ctx.fillRect(-4.5,-13,9,26);ctx.fillRect(-13,-4.5,26,9);
  }else if(p.kind==="shield"){
    ctx.fillStyle="#7df3ff";ctx.beginPath();
    ctx.moveTo(0,-14);ctx.lineTo(11,-8);ctx.lineTo(11,3);ctx.quadraticCurveTo(11,12,0,15);
    ctx.quadraticCurveTo(-11,12,-11,3);ctx.lineTo(-11,-8);ctx.closePath();ctx.fill();
    ctx.fillStyle="#0b3a4d";ctx.beginPath();
    ctx.moveTo(0,-8);ctx.lineTo(6,-5);ctx.lineTo(6,2);ctx.quadraticCurveTo(6,8,0,10);
    ctx.quadraticCurveTo(-6,8,-6,2);ctx.lineTo(-6,-5);ctx.closePath();ctx.fill();
  }else{
    ctx.translate(-4,0);
    drawGunShape(ctx,p.weapon,0.78);
  }
  ctx.restore();
  ctx.font="700 11px system-ui,sans-serif";ctx.textAlign="center";
  const label=p.kind==="health"?"CURA":p.kind==="shield"?"ESCUDO":WEAPONS[p.weapon].name.toUpperCase();
  const tw=ctx.measureText(label).width+12;
  ctx.fillStyle="rgba(6,3,18,0.65)";rr(ctx,p.x-tw/2,y+26,tw,16,8);ctx.fill();
  ctx.fillStyle="#fff";ctx.fillText(label,p.x,y+38);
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
  // marcador da mira travada do jogador
  if(player&&player.alive&&player.lockTarget===f&&state.mode==="playing"){
    const r=34+Math.sin(state.time*9)*2.5;
    ctx.strokeStyle="rgba(255,150,50,0.95)";ctx.lineWidth=2.6;ctx.lineCap="round";
    for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      ctx.beginPath();
      ctx.moveTo(f.x+sx*r,f.y+sy*r*0.72-sy*11);
      ctx.lineTo(f.x+sx*r,f.y+sy*r*0.72);
      ctx.lineTo(f.x+sx*r-sx*11,f.y+sy*r*0.72);
      ctx.stroke();
    }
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
  ctx.save();ctx.translate(f.x,f.y-bob);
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
  ctx.fillStyle=f.accent;
  rr(ctx,feet[0][0]-4,feet[0][1]-3.5,14,6.5,3);ctx.fill();
  rr(ctx,feet[1][0]-4,feet[1][1]-3.5,14,6.5,3);ctx.fill();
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
  ctx.fillStyle="#1c1c30";ctx.fillRect(-13,1,26,6);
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
  }
  // braços (2) segurando a arma na direção da mira + arma detalhada
  const w=WEAPONS[f.weapon];
  const recoil=f.recoilT>0?f.recoilT/110*5:0;
  const gunX=Math.cos(f.aim)*(13-recoil), gunY=-10+Math.sin(f.aim)*(13-recoil);
  const handBack=[gunX+Math.cos(f.aim)*2,gunY+Math.sin(f.aim)*2+5];
  const gripDist=Math.min(26,w.len*0.55);
  const handFront=[gunX+Math.cos(f.aim)*gripDist,gunY+Math.sin(f.aim)*gripDist+4];
  const armColor=f.type==="alien"?f.body:f.accent;
  // braço de trás (ombro oposto) até a empunhadura
  limb(-dir*11,-22,( -dir*11+handBack[0])/2,( -22+handBack[1])/2+9,handBack[0],handBack[1],7.5,armColor);
  // arma (vira sem ficar de cabeça para baixo)
  ctx.save();ctx.translate(gunX,gunY);ctx.rotate(f.aim);
  if(Math.cos(f.aim)<0)ctx.scale(1,-1);
  drawGunShape(ctx,f.weapon,1);
  if(f.muzzle>0){
    const mx=w.len+2;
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
  ctx.fillStyle=f.type==="robot"?"#8a97a8":f.body;
  ctx.beginPath();ctx.arc(handBack[0],handBack[1],4.6,0,6.29);ctx.fill();
  ctx.beginPath();ctx.arc(handFront[0],handFront[1],4.6,0,6.29);ctx.fill();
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
  const ammoTxt=player.reloadT>0?"RECARREGANDO…":`${inv.mag} / ${reserveTxt}`;
  ctx.fillText(ammoTxt,wpX+52,top+38);
  if(player.reloadT<=0&&!compact){
    const ammoW=ctx.measureText(ammoTxt).width;
    ctx.font="700 9.5px system-ui,sans-serif";ctx.fillStyle="#9d8fff";
    ctx.fillText("clip/reserva",wpX+52+ammoW+7,top+38);
  }
  if(player.reloadT>0){
    ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,wpX+10,top+barH-6,wpW-20,3.5,2);ctx.fill();
    ctx.fillStyle="#ffd76a";rr(ctx,wpX+10,top+barH-6,(wpW-20)*(1-player.reloadT/w.reload),3.5,2);ctx.fill();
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
  if(state.hitmark>0&&player.lockTarget){
    const zoom=cameraZoom();
    const hx=VW/2+(player.lockTarget.x-state.cam.x)*zoom;
    const hy=VH/2+(player.lockTarget.y-state.cam.y)*zoom;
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
  // linha de mira discreta (só com alvo travado ou atirando)
  if(state.mode==="playing"&&player.alive&&(player.lockTarget||touch.firing||mouse.down||keys["j"]||keys["f"])){
    ctx.strokeStyle=player.lockTarget?"rgba(255,150,50,0.4)":"rgba(125,243,255,0.28)";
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
  ctx.restore();
  drawHUD();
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
syncCameraUI();
resize();
requestAnimationFrame(frame);

// Gancho de teste (headless): expõe estado e ações sem afetar o jogo
window.__SALTO__={
  state,settings,WEAPONS,WEAPON_ORDER,WORLD,PLATFORMS,SOLIDS,PORTALS,MATCH,
  startGame,pauseGame,resumeGame,damage,swapWeapon,selectWeapon,giveWeapon,ownedWeapons,
  jump,endMatch,tryShoot,selectLockTarget,updateLock,teleportFighter,respawnPickup,
  cameraZoom,setCamera,save,playerRank,totalAmmo,updateCards,touch,keys,
  get player(){return player;},
  version:"0.2.0",
};
if(new URLSearchParams(location.search).get("autostart")==="1")startGame();

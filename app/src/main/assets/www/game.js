"use strict";
/* SALTO ZERO v0.1.0 — arena shooter 2D original.
   HTML5 Canvas + JavaScript puro, sem dependências externas (offline).
   Todo o conteúdo (arte, nomes, mapa, sons) é original, desenhado/sintetizado em código. */

// ---------------------------------------------------------------- util
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const dist2=(ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
const $=id=>document.getElementById(id);

const canvas=$("game"), ctx=canvas.getContext("2d");
let VW=1280, VH=720, DPR=1;
function resize(){
  DPR=Math.min(window.devicePixelRatio||1,2);
  VW=window.innerWidth; VH=window.innerHeight;
  canvas.width=Math.round(VW*DPR); canvas.height=Math.round(VH*DPR);
  $("rotateHint").classList.toggle("hidden", !(VH>VW && state.mode==="playing"));
}
window.addEventListener("resize",resize);

// ---------------------------------------------------------------- settings / save
const SAVE_KEY="salto-zero-save-v1";
let settings={volume:80,mute:false,music:true,sens:100,btnSize:100,btnOpacity:55};
let best=null; // {kills, deaths, won, date}
try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(raw){const s=JSON.parse(raw); if(s.settings)settings=Object.assign(settings,s.settings); best=s.best||null;}
}catch(e){/* localStorage indisponível: segue com padrões */}
function save(){
  try{localStorage.setItem(SAVE_KEY,JSON.stringify({settings,best}));}catch(e){}
  applyControlSettings();
}
function applyControlSettings(){
  const ui=$("touchUI");
  ui.style.setProperty("--btnScale",(settings.btnSize/100).toFixed(2));
  ui.style.setProperty("--btnOpacity",(settings.btnOpacity/100).toFixed(2));
  if(masterGain) masterGain.gain.value=settings.mute?0:(settings.volume/100)*0.9;
}
function showBest(){
  $("bestLine").textContent=best?`★ Melhor resultado: ${best.kills} abates${best.won?" · vitória 🏆":""}`:"";
}

// ---------------------------------------------------------------- audio (WebAudio sintetizado)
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
  rifle(){noiseBurst(0.07,0.16,3200);tone(520,0.05,"sawtooth",0.05,160);},
  shotgun(){noiseBurst(0.22,0.34,1100);tone(180,0.18,"square",0.12,60);},
  rail(){tone(1400,0.28,"sawtooth",0.14,120);noiseBurst(0.2,0.1,5000);},
  rocket(){noiseBurst(0.35,0.22,900);tone(240,0.3,"sawtooth",0.08,70);},
  energy(){tone(980,0.09,"sine",0.11,420);},
  explosion(){noiseBurst(0.55,0.4,500);tone(90,0.5,"sine",0.3,32);},
  jump(){tone(300,0.14,"sine",0.08,560);},
  thruster(){noiseBurst(0.28,0.14,1600);tone(420,0.24,"sawtooth",0.05,760);},
  pickup(){tone(660,0.09,"sine",0.14);tone(990,0.13,"sine",0.14,null,0.08);},
  heal(){tone(520,0.12,"sine",0.13);tone(780,0.16,"sine",0.13,null,0.1);},
  hurt(){tone(200,0.12,"square",0.12,110);},
  hit(){tone(1150,0.05,"sine",0.07);},
  death(){tone(420,0.45,"sawtooth",0.13,60);noiseBurst(0.3,0.16,800);},
  reload(){tone(340,0.06,"square",0.07);tone(520,0.06,"square",0.07,null,0.14);},
  empty(){tone(900,0.04,"square",0.06);},
  respawn(){tone(440,0.1,"sine",0.1);tone(880,0.16,"sine",0.1,null,0.09);},
  win(){[523,659,784,1046].forEach((f,i)=>tone(f,0.32,"triangle",0.18,null,i*0.16));},
  lose(){[392,330,262].forEach((f,i)=>tone(f,0.36,"triangle",0.16,null,i*0.2));},
};
function startMusic(){
  if(musicTimer||!AC)return;
  // Ambiente simples: baixo pulsante + acorde suave (lá menor / fá / dó / sol)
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

// ---------------------------------------------------------------- mundo / arena
const WORLD={w:2400,h:1350};
const GRAV=1850;
// Plataformas (x,y = canto sup. esquerdo; one-way: pousa vindo de cima, atravessa por baixo)
const PLATFORMS=[
  {x:36,  y:1240,w:2328,h:70, ground:true},          // chão principal
  {x:170, y:1045,w:430,h:26},
  {x:1800,y:1045,w:430,h:26},
  {x:880, y:1080,w:640,h:26},
  {x:420, y:855, w:380,h:24},
  {x:1600,y:855, w:380,h:24},
  {x:980, y:860, w:440,h:24},
  {x:150, y:660, w:330,h:24},
  {x:1920,y:660, w:330,h:24},
  {x:700, y:640, w:340,h:24},
  {x:1360,y:640, w:340,h:24},
  {x:980, y:470, w:440,h:24},
  {x:330, y:420, w:320,h:24},
  {x:1750,y:420, w:320,h:24},
  {x:1050,y:255, w:300,h:24},
];
const SPAWNS=[
  {x:220,y:1120},{x:2180,y:1120},{x:1200,y:960},{x:360,y:740},
  {x:2040,y:740},{x:1200,y:350},{x:310,y:540},{x:2090,y:540},
];

// ---------------------------------------------------------------- armas (originais)
const WEAPONS={
  pistol: {id:"pistol", name:"Pistola P-9",        dmg:13,rate:260, speed:950, mag:12,reload:850, spread:0.018,pellets:1,auto:false,color:"#ffd76a",len:26,sfx:"pistol", pickupAmmo:0},
  rifle:  {id:"rifle",  name:"Rifle Vetor",        dmg:9, rate:112, speed:1050,mag:30,reload:1250,spread:0.035,pellets:1,auto:true, color:"#ffe9a3",len:38,sfx:"rifle",  pickupAmmo:90},
  shotgun:{id:"shotgun",name:"Escopeta Fragmento", dmg:8, rate:820, speed:820, mag:6, reload:1500,spread:0.16, pellets:7,auto:false,color:"#ffb35c",len:36,sfx:"shotgun",pickupAmmo:24},
  rail:   {id:"rail",   name:"Lança de Íons",      dmg:72,rate:1250,speed:2100,mag:4, reload:1650,spread:0,    pellets:1,auto:false,color:"#7df3ff",len:44,sfx:"rail",   pickupAmmo:12,pierce:true},
  rocket: {id:"rocket", name:"Lançador Cometa",    dmg:56,rate:950, speed:640, mag:4, reload:1750,spread:0.01, pellets:1,auto:false,color:"#ff8a5c",len:42,sfx:"rocket", pickupAmmo:10,explosive:true,splash:125},
  energy: {id:"energy", name:"Pulso Neon",         dmg:7, rate:72,  speed:1150,mag:42,reload:1100,spread:0.045,pellets:1,auto:true, color:"#ff6ee7",len:34,sfx:"energy", pickupAmmo:126},
};
const WEAPON_ORDER=["pistol","rifle","shotgun","rail","rocket","energy"];

// Pickups: armas + cura + escudo (reaparecem após respawnTime)
const PICKUP_DEFS=[
  {kind:"weapon",weapon:"rifle",  x:385,y:1005},
  {kind:"weapon",weapon:"rifle",  x:2015,y:1005},
  {kind:"weapon",weapon:"shotgun",x:1200,y:1035},
  {kind:"weapon",weapon:"energy", x:610,y:815},
  {kind:"weapon",weapon:"energy", x:1790,y:815},
  {kind:"weapon",weapon:"rocket", x:1200,y:815},
  {kind:"weapon",weapon:"rail",   x:1200,y:210},
  {kind:"weapon",weapon:"shotgun",x:490,y:375},
  {kind:"weapon",weapon:"rocket", x:1910,y:375},
  {kind:"weapon",weapon:"rail",   x:870,y:595},
  {kind:"weapon",weapon:"energy", x:1530,y:595},
  {kind:"health",amount:45, x:315,y:615},
  {kind:"health",amount:45, x:2085,y:615},
  {kind:"health",amount:45, x:1200,y:1185},
  {kind:"shield",amount:50, x:1200,y:425},
  {kind:"shield",amount:50, x:1200,y:595},
  {kind:"shield",amount:50, x:240,y:1185},
  {kind:"health",amount:45, x:2160,y:1185},
];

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
    x:0,y:0,vx:0,vy:0,w:34,h:56,
    hp:100,shield:0,alive:true,respawnT:0,
    kills:0,deaths:0,
    facing:1,aim:0,onGround:false,jumps:0,runPhase:0,
    weapon:"pistol",
    inv:{pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity}},
    cooldown:0,reloadT:0,muzzle:0,hurtFlash:0,deadT:0,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,skill:rand(0.8,1.0)},
  };
}

// ---------------------------------------------------------------- estado
const MATCH={targetKills:10,duration:240};
const state={
  mode:"menu", // menu | playing | paused | ended
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[],
  cam:{x:WORLD.w/2,y:WORLD.h/2},
};
let player=null;

function resetMatch(){
  state.fighters=ROSTER.map(makeFighter);
  player=state.fighters[0];
  state.bullets=[];state.particles=[];state.texts=[];state.feed=[];
  state.time=0;state.timeLeft=MATCH.duration;state.shake=0;
  state.pickups=PICKUP_DEFS.map(d=>Object.assign({},d,{active:true,timer:0,bob:rand(0,6.28)}));
  state.fighters.forEach((f,i)=>spawnFighter(f,true));
  state.cam.x=player.x;state.cam.y=player.y;
}
function spawnFighter(f,initial){
  // Escolhe spawn longe dos outros lutadores vivos
  let bestSpawn=SPAWNS[Math.floor(Math.random()*SPAWNS.length)],bestScore=-1;
  for(const s of SPAWNS){
    let minD=1e12;
    for(const o of state.fighters){ if(o!==f&&o.alive)minD=Math.min(minD,dist2(s.x,s.y,o.x,o.y)); }
    const score=minD+rand(0,60000);
    if(score>bestScore){bestScore=score;bestSpawn=s;}
  }
  f.x=bestSpawn.x;f.y=bestSpawn.y;f.vx=0;f.vy=0;
  f.hp=100;f.shield=25;f.alive=true;f.respawnT=0;f.deadT=0;
  f.weapon="pistol";
  f.inv={pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity}};
  f.cooldown=0;f.reloadT=0;f.hurtFlash=0;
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
const touch={moveId:null,moveOX:0,moveOY:0,moveDX:0,moveDY:0,
             aimId:null,aimOX:0,aimOY:0,aimDX:0,aimDY:0,aiming:false,jumpQueued:false,using:false};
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

// Toque: metade esquerda = joystick de movimento; metade direita = mira+tiro
canvas.addEventListener("pointerdown",e=>{
  initAudio();
  if(e.pointerType==="mouse")return;
  touch.using=true;
  if(state.mode==="playing")$("touchUI").classList.remove("hidden");
  if(state.mode!=="playing")return;
  if(e.clientX<VW*0.45&&touch.moveId===null){
    touch.moveId=e.pointerId;touch.moveOX=e.clientX;touch.moveOY=e.clientY;touch.moveDX=0;touch.moveDY=0;
  }else if(touch.aimId===null){
    touch.aimId=e.pointerId;touch.aimOX=e.clientX;touch.aimOY=e.clientY;touch.aimDX=0;touch.aimDY=0;touch.aiming=false;
  }
});
canvas.addEventListener("pointermove",e=>{
  if(e.pointerId===touch.moveId){
    touch.moveDX=e.clientX-touch.moveOX;touch.moveDY=e.clientY-touch.moveOY;
    if(touch.moveDY<-46&&!touch._jumpHeld){touch.jumpQueued=true;touch._jumpHeld=true;}
    if(touch.moveDY>-24)touch._jumpHeld=false;
  }else if(e.pointerId===touch.aimId){
    touch.aimDX=e.clientX-touch.aimOX;touch.aimDY=e.clientY-touch.aimOY;
    touch.aiming=Math.hypot(touch.aimDX,touch.aimDY)>18;
  }
});
function endPointer(e){
  if(e.pointerId===touch.moveId){touch.moveId=null;touch.moveDX=0;touch.moveDY=0;touch._jumpHeld=false;}
  if(e.pointerId===touch.aimId){touch.aimId=null;touch.aiming=false;touch.aimDX=0;touch.aimDY=0;}
}
canvas.addEventListener("pointerup",endPointer);
canvas.addEventListener("pointercancel",endPointer);

function bindHoldButton(id,onPress){
  const el=$(id);
  el.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();initAudio();touch.using=true;el.classList.add("pressed");onPress();});
  ["pointerup","pointercancel","pointerleave"].forEach(ev=>el.addEventListener(ev,()=>el.classList.remove("pressed")));
}
bindHoldButton("btnJump",()=>{touch.jumpQueued=true;});
bindHoldButton("btnSwap",()=>{if(state.mode==="playing"&&player&&player.alive)swapWeapon(player,1);});
bindHoldButton("btnPause",()=>{if(state.mode==="playing")pauseGame();});

// ---------------------------------------------------------------- fluxo de telas
function show(id){
  ["menu","how","settings","pause","end"].forEach(s=>$(s).classList.toggle("hidden",s!==id));
  if(!id)["menu","how","settings","pause","end"].forEach(s=>$(s).classList.add("hidden"));
}
function startGame(){
  initAudio();resetMatch();
  state.mode="playing";show(null);
  const isTouch=touch.using||"ontouchstart" in window||navigator.maxTouchPoints>0||
    (window.matchMedia&&matchMedia("(pointer: coarse)").matches);
  $("touchUI").classList.toggle("hidden",!isTouch);
  resize();
}
function pauseGame(){
  if(state.mode!=="playing")return;
  state.mode="paused";renderScore($("pauseScore"));show("pause");
}
function resumeGame(){ if(state.mode==="paused"){state.mode="playing";show(null);} }
function goMenu(){
  state.mode="menu";show("menu");showBest();
  $("touchUI").classList.add("hidden");resize();
}
function endMatch(){
  state.mode="ended";
  const ranked=[...state.fighters].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
  const winner=ranked[0], won=winner.isPlayer;
  $("endTitle").textContent=won?"🏆 Vitória!":`${winner.name} venceu`;
  $("endSub").textContent=won
    ?`Você fez ${player.kills} abates e dominou a estação.`
    :`Você fez ${player.kills} abates e ficou em ${ranked.indexOf(player)+1}º lugar. Tente de novo!`;
  renderScore($("endScore"));show("end");
  if(!best||player.kills>best.kills||(player.kills===best.kills&&won&&!best.won)){
    best={kills:player.kills,deaths:player.deaths,won,date:new Date().toISOString()};save();
  }
  if(won)SFX.win();else SFX.lose();
}
function renderScore(el){
  const ranked=[...state.fighters].sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
  el.innerHTML="<table><tr><th>LUTADOR</th><th>ABATES</th><th>MORTES</th></tr>"+
    ranked.map(f=>`<tr class="${f.isPlayer?"me":""}"><td><span class="dot" style="background:${f.body}"></span>${f.name}</td><td>${f.kills}</td><td>${f.deaths}</td></tr>`).join("")+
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
function syncSettingsUI(){
  $("setVolume").value=settings.volume;$("setMute").checked=settings.mute;
  $("setMusic").checked=settings.music;$("setSens").value=settings.sens;
  $("setBtnSize").value=settings.btnSize;$("setBtnOpacity").value=settings.btnOpacity;
}
$("setVolume").addEventListener("input",e=>{settings.volume=+e.target.value;settings.mute=false;$("setMute").checked=false;save();});
$("setMute").addEventListener("change",e=>{settings.mute=e.target.checked;save();});
$("setMusic").addEventListener("change",e=>{settings.music=e.target.checked;save();});
$("setSens").addEventListener("input",e=>{settings.sens=+e.target.value;save();});
$("setBtnSize").addEventListener("input",e=>{settings.btnSize=+e.target.value;$("touchUI").classList.remove("hidden");save();});
$("setBtnOpacity").addEventListener("input",e=>{settings.btnOpacity=+e.target.value;$("touchUI").classList.remove("hidden");save();});

// ---------------------------------------------------------------- armas / combate
function ownedWeapons(f){return WEAPON_ORDER.filter(id=>f.inv[id]);}
function swapWeapon(f,dir){
  const owned=ownedWeapons(f);if(owned.length<2)return;
  let i=owned.indexOf(f.weapon);
  i=(i+dir+owned.length)%owned.length;
  f.weapon=owned[i];f.reloadT=0;f.cooldown=140; // troca zera o cooldown da arma anterior
  if(f.isPlayer){addText(f.x,f.y-52,WEAPONS[f.weapon].name,"#bffcff",16);SFX.reload();}
}
function startReload(f){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.reloadT>0||inv.mag>=w.mag||inv.reserve<=0)return;
  f.reloadT=w.reload;
  if(f.isPlayer||nearPlayer(f,520))SFX.reload();
}
function nearPlayer(f,d){return player&&dist2(f.x,f.y,player.x,player.y)<d*d;}
function tryShoot(f){
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.cooldown>0||f.reloadT>0||!f.alive)return false;
  if(inv.mag<=0){
    if(f.isPlayer)SFX.empty();
    startReload(f);f.cooldown=220;return false;
  }
  inv.mag--;f.cooldown=w.rate;f.muzzle=70;
  const gx=f.x+Math.cos(f.aim)*(w.len+8),gy=f.y-8+Math.sin(f.aim)*(w.len+8);
  for(let i=0;i<w.pellets;i++){
    const a=f.aim+rand(-w.spread,w.spread)+(w.pellets>1?(i/(w.pellets-1)-0.5)*w.spread*1.6:0);
    state.bullets.push({
      x:gx,y:gy,vx:Math.cos(a)*w.speed,vy:Math.sin(a)*w.speed,
      dmg:w.dmg,owner:f,weapon:w.id,color:w.color,life:w.id==="shotgun"?0.55:1.6,
      pierce:!!w.pierce,explosive:!!w.explosive,splash:w.splash||0,hitSet:new Set(),
    });
  }
  burst(gx,gy,w.id==="shotgun"?8:3,"#ffcf7a",190,0.14,3);
  f.vx-=Math.cos(f.aim)*(w.id==="shotgun"?130:w.id==="rail"?90:18);
  if(f.isPlayer||nearPlayer(f,760))SFX[w.sfx]();
  if(inv.mag===0)startReload(f);
  return true;
}
function explode(x,y,owner,w){
  burst(x,y,42,"#ff8a3c",460,0.6,6,500);
  burst(x,y,22,"#ffd76a",300,0.45,5,300);
  burst(x,y,14,"#8a7dff",200,0.7,7,-120);
  state.shake=Math.min(16,state.shake+(nearPlayer({x,y},620)?9:3));
  if(nearPlayer({x,y},900))SFX.explosion();
  for(const f of state.fighters){
    if(!f.alive)continue;
    const d=Math.hypot(f.x-x,f.y-y);
    if(d<w.splash+f.w/2){
      const fall=1-(d/(w.splash+f.w/2))*0.65;
      damage(f,Math.round(w.dmg*fall),owner,"rocket");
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
  addText(victim.x+rand(-12,12),victim.y-46,"-"+amount,victim.isPlayer?"#ff7a7a":"#ffe9a3",victim.isPlayer?19:16);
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
  burst(victim.x,victim.y,34,victim.body,380,0.7,5,700);
  burst(victim.x,victim.y,18,victim.accent,280,0.6,4,500);
  if(nearPlayer(victim,900))SFX.death();
  if(attacker&&attacker!==victim){
    attacker.kills++;
    addFeed(`${attacker.name} ▸ ${victim.name}  (${WEAPONS[weaponId]?WEAPONS[weaponId].name:""})`,
            attacker.isPlayer?"#ffd76a":victim.isPlayer?"#ff9a9a":"#d9d2ff");
    if(attacker.isPlayer)addText(player.x,player.y-78,"ABATE! +1","#ffd76a",24);
  }else{
    addFeed(`${victim.name} caiu da estação`,"#d9d2ff");
  }
  if(attacker&&attacker.kills>=MATCH.targetKills&&state.mode==="playing")endMatch();
}

// ---------------------------------------------------------------- pickups
function updatePickups(dt){
  for(const p of state.pickups){
    if(!p.active){p.timer-=dt;if(p.timer<=0)p.active=true;continue;}
    for(const f of state.fighters){
      if(!f.alive)continue;
      if(Math.abs(f.x-p.x)>40||Math.abs(f.y-p.y)>52)continue;
      if(p.kind==="health"){
        if(f.hp>=100)continue;
        f.hp=Math.min(100,f.hp+p.amount);
        if(f.isPlayer){addText(f.x,f.y-56,"+"+p.amount+" VIDA","#51ff8a",18);SFX.heal();}
      }else if(p.kind==="shield"){
        if(f.shield>=100)continue;
        f.shield=Math.min(100,f.shield+p.amount);
        if(f.isPlayer){addText(f.x,f.y-56,"+"+p.amount+" ESCUDO","#7df3ff",18);SFX.pickup();}
      }else{
        const w=WEAPONS[p.weapon];
        if(!f.inv[p.weapon])f.inv[p.weapon]={mag:w.mag,reserve:w.pickupAmmo};
        else f.inv[p.weapon].reserve+=w.pickupAmmo;
        if(f.isPlayer){f.weapon=p.weapon;addText(f.x,f.y-56,w.name+"!","#ffd76a",19);SFX.pickup();}
        else if(Math.random()<0.75)f.weapon=p.weapon;
      }
      burst(p.x,p.y,14,p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a",220,0.4,3.5);
      p.active=false;p.timer=p.kind==="weapon"?13:11;
      break;
    }
  }
}

// ---------------------------------------------------------------- IA dos bots
function hasLOS(a,b){
  // Amostra pontos ao longo da linha; plataformas bloqueiam
  const steps=14;
  for(let i=1;i<steps;i++){
    const t=i/steps,x=lerp(a.x,b.x,t),y=lerp(a.y-10,b.y-10,t);
    for(const p of PLATFORMS){
      if(x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h)return false;
    }
  }
  return true;
}
function botThink(f,dt){
  const ai=f.ai;ai.thinkT-=dt;ai.strafeT-=dt;
  if(ai.strafeT<=0){ai.strafe=Math.random()<0.5?-1:1;ai.strafeT=rand(0.7,1.8);}

  // Alvo: inimigo vivo mais próximo (com leve preferência por quem está visível)
  let target=null,bestD=1e12;
  for(const o of state.fighters){
    if(o===f||!o.alive)continue;
    const d=dist2(f.x,f.y,o.x,o.y);
    if(d<bestD){bestD=d;target=o;}
  }
  ai.target=target;

  // Objetivo de movimento: cura se ferido, arma se só tem pistola, senão o alvo
  let goalX=target?target.x:WORLD.w/2, goalY=target?target.y:WORLD.h/2;
  if(ai.thinkT<=0){
    ai.thinkT=0.28;ai.goal=null;
    if(f.hp<42){
      const h=state.pickups.filter(p=>p.active&&p.kind==="health")
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(h)ai.goal=h;
    }
    if(!ai.goal&&ownedWeapons(f).length<3&&Math.random()<0.65){
      const wp=state.pickups.filter(p=>p.active&&p.kind==="weapon"&&!f.inv[p.weapon])
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(wp&&dist2(f.x,f.y,wp.x,wp.y)<520*520)ai.goal=wp;
    }
    // Troca para a melhor arma disponível com munição
    const pref=["rail","rocket","energy","rifle","shotgun","pistol"];
    for(const id of pref){
      const inv=f.inv[id];
      if(inv&&(inv.mag>0||inv.reserve>0)){ if(f.weapon!==id&&Math.random()<0.8)f.weapon=id; break; }
    }
    const cur=f.inv[f.weapon];
    if(cur&&cur.mag===0)startReload(f);
  }
  if(ai.goal&&ai.goal.active){goalX=ai.goal.x;goalY=ai.goal.y;}

  const dx=goalX-f.x, dy=goalY-f.y;
  const distT=target?Math.hypot(target.x-f.x,target.y-f.y):9999;
  const los=target&&distT<860&&hasLOS(f,target);

  // Movimento horizontal: aproxima até uma distância de combate, depois strafes
  let move=0;
  if(ai.goal){ move=Math.abs(dx)>26?Math.sign(dx):0; }
  else if(target){
    if(distT>330)move=Math.sign(dx);
    else if(distT<150)move=-Math.sign(dx);
    else move=ai.strafe*(los?1:Math.sign(dx)||1);
  }
  ai.moveDir=move;

  // Pulos entre plataformas: alvo acima, ou obstáculo/gap à frente
  ai.wantJump=false;
  if(f.onGround){
    if(dy<-70&&Math.abs(dx)<430)ai.wantJump=true;
    else if(move!==0&&!groundAhead(f,move))ai.wantJump=Math.random()<0.85;
    else if(Math.random()<dt*0.25)ai.wantJump=true; // evasão ocasional
  }else if(f.vy>60&&f.jumps===1&&dy<-40){
    ai.wantJump=true; // propulsor para alcançar nível acima
  }

  // Mira e tiro com imprecisão humana (erro + atraso de reação)
  if(target&&los){
    const lead=clamp(distT/900,0,0.45)*0.55;
    const tx=target.x+target.vx*lead, ty=target.y-10+target.vy*lead*0.6;
    const err=(1.1-ai.skill)*0.22+0.04;
    const desired=Math.atan2(ty-(f.y-8),tx-f.x)+rand(-err,err);
    // Gira a mira com velocidade limitada (não é instantânea)
    let diff=desired-f.aim;
    while(diff>Math.PI)diff-=Math.PI*2;
    while(diff<-Math.PI)diff+=Math.PI*2;
    f.aim+=clamp(diff,-6.5*dt,6.5*dt);
    f.facing=Math.cos(f.aim)>=0?1:-1;
    if(Math.abs(diff)<0.16&&distT<780){
      const w=WEAPONS[f.weapon];
      if(w.auto||Math.random()<dt*7)tryShoot(f);
    }
  }else{
    f.aim=f.facing>0?0:Math.PI;
    if(move!==0)f.facing=move;
  }
}
function groundAhead(f,dir){
  const px=f.x+dir*(f.w/2+26), py=f.y+f.h/2+14;
  return PLATFORMS.some(p=>px>p.x&&px<p.x+p.w&&py>p.y-6&&py<p.y+p.h+70);
}

// ---------------------------------------------------------------- física / atualização
function jump(f){
  if(!f.alive)return;
  if(f.onGround){
    f.vy=-830;f.onGround=false;f.jumps=1;
    burst(f.x,f.y+f.h/2,6,"#cfc6ff",150,0.3,3);
    if(f.isPlayer)SFX.jump();
  }else if(f.jumps===1){
    f.vy=-760;f.jumps=2;
    for(let i=0;i<16;i++)
      state.particles.push({x:f.x+rand(-8,8),y:f.y+f.h/2,vx:rand(-70,70)-f.vx*0.25,vy:rand(220,420),
        life:rand(0.25,0.5),maxLife:0.5,color:i%3?"#ffb35c":"#7df3ff",size:rand(2.5,5),grav:-300});
    if(f.isPlayer||nearPlayer(f,560))SFX.thruster();
  }
}
function moveFighter(f,dt,moveDir){
  const maxSpeed=f.isPlayer?372:338*f.ai.skill;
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
  f.x=clamp(f.x,64,WORLD.w-64);
  f.onGround=false;
  if(f.vy>=0){
    for(const p of PLATFORMS){
      if(f.x+f.w/2>p.x+4&&f.x-f.w/2<p.x+p.w-4){
        const bottom=f.y+f.h/2;
        if(prevBottom<=p.y+10&&bottom>=p.y){
          f.y=p.y-f.h/2;f.vy=0;f.onGround=true;f.jumps=0;break;
        }
      }
    }
  }
  if(f.y>WORLD.h+160){ // caiu da estação
    damage(f,999,null,null);
  }
  if(f.onGround&&Math.abs(f.vx)>30)f.runPhase+=dt*Math.abs(f.vx)*0.045;
  else if(!f.onGround)f.runPhase+=dt*2;
}
function updateFighterTimers(f,dt){
  if(f.cooldown>0)f.cooldown-=dt*1000;
  if(f.muzzle>0)f.muzzle-=dt*1000;
  if(f.hurtFlash>0)f.hurtFlash-=dt*1000;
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
  if(!player.alive)return;
  let move=0;
  if(keys["a"]||keys["arrowleft"])move-=1;
  if(keys["d"]||keys["arrowright"])move+=1;
  if(touch.moveId!==null&&Math.abs(touch.moveDX)>12)
    move=clamp(touch.moveDX/52,-1,1);
  moveFighter(player,dt,move);
  if(jumpQueued||touch.jumpQueued){jump(player);jumpQueued=false;touch.jumpQueued=false;}

  // Mira: toque (arrasto à direita) tem prioridade; senão mouse
  let firing=false;
  if(touch.aiming){
    const sens=settings.sens/100;
    player.aim=Math.atan2(touch.aimDY*sens,touch.aimDX*sens);
    player.facing=Math.cos(player.aim)>=0?1:-1;
    firing=true;
  }else if(mouse.seen){
    const wx=state.cam.x+(mouse.x-VW/2), wy=state.cam.y+(mouse.y-VH/2);
    player.aim=Math.atan2(wy-(player.y-8),wx-player.x);
    player.facing=Math.cos(player.aim)>=0?1:-1;
    firing=mouse.down;
  }else if(move!==0){
    player.aim=move>0?0:Math.PI;player.facing=move;
  }
  if(firing){
    const w=WEAPONS[player.weapon];
    if(!player._triggerHeld)player._shotBuffer=0.16; // buffer: clique um pouco antes do cooldown não se perde
    if(w.auto)tryShoot(player);
    else if(player._shotBuffer>0&&tryShoot(player))player._shotBuffer=0;
    player._triggerHeld=true;
  }else player._triggerHeld=false;
  if(player._shotBuffer>0)player._shotBuffer-=dt;
}

function updateBullets(dt){
  for(let i=state.bullets.length-1;i>=0;i--){
    const b=state.bullets[i];
    b.life-=dt;
    const steps=b.weapon==="rail"?4:2;
    let dead=b.life<=0;
    for(let s=0;s<steps&&!dead;s++){
      b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
      if(b.weapon==="rocket"&&Math.random()<0.8)
        state.particles.push({x:b.x,y:b.y,vx:rand(-30,30),vy:rand(-30,30),life:0.4,maxLife:0.4,color:"#ffb35c",size:3.4,grav:-160});
      if(b.x<20||b.x>WORLD.w-20||b.y<10||b.y>WORLD.h){
        if(b.explosive)explode(b.x,clamp(b.y,20,WORLD.h-10),b.owner,WEAPONS.rocket);
        dead=true;break;
      }
      // Colisão com plataformas (só pela parte sólida: atravessa por baixo, como os lutadores)
      for(const p of PLATFORMS){
        if(b.x>p.x&&b.x<p.x+p.w&&b.y>p.y&&b.y<p.y+p.h){
          if(b.explosive)explode(b.x,b.y,b.owner,WEAPONS.rocket);
          else burst(b.x,b.y,5,"#ffe9a3",200,0.25,2.5);
          dead=true;break;
        }
      }
      if(dead)break;
      for(const f of state.fighters){
        if(!f.alive||f===b.owner||b.hitSet.has(f))continue;
        if(Math.abs(b.x-f.x)<f.w/2+4&&b.y>f.y-f.h/2-4&&b.y<f.y+f.h/2+4){
          b.hitSet.add(f);
          if(b.explosive){explode(b.x,b.y,b.owner,WEAPONS.rocket);dead=true;}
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
  // Câmera segue o jogador (suave, presa ao mundo)
  const lookX=player.alive?Math.cos(player.aim)*70:0;
  const tx=clamp(player.x+lookX,VW/2-140,WORLD.w-VW/2+140);
  const ty=clamp(player.y-30,VH/2-160,WORLD.h-VH/2+160);
  const k=1-Math.pow(0.0018,dt);
  state.cam.x=lerp(state.cam.x,clamp(tx,Math.min(VW/2,WORLD.w/2),Math.max(WORLD.w-VW/2,WORLD.w/2)),k);
  state.cam.y=lerp(state.cam.y,clamp(ty,Math.min(VH/2,WORLD.h/2),Math.max(WORLD.h-VH/2,WORLD.h/2)),k);
}

// ---------------------------------------------------------------- desenho
const STARS=[];
for(let i=0;i<260;i++)STARS.push({x:Math.random(),y:Math.random(),r:rand(0.6,2.1),p:rand(0.08,0.4),tw:rand(0,6.28)});
function rr(x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function drawBackground(){
  const g=ctx.createLinearGradient(0,0,0,VH);
  g.addColorStop(0,"#160a38");g.addColorStop(0.45,"#2a1160");g.addColorStop(0.8,"#1a0b40");g.addColorStop(1,"#0b0618");
  ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  // Nebulosas
  const neb=(x,y,r,c)=>{const rg=ctx.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,c);rg.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=rg;ctx.fillRect(x-r,y-r,r*2,r*2);};
  neb(VW*0.18-state.cam.x*0.03,VH*0.3,VW*0.42,"rgba(124,58,237,0.30)");
  neb(VW*0.85-state.cam.x*0.02,VH*0.75,VW*0.36,"rgba(14,165,233,0.18)");
  neb(VW*0.55,VH*0.08,VW*0.3,"rgba(255,110,60,0.10)");
  // Estrelas (parallax + cintilação)
  for(const s of STARS){
    const x=((s.x*VW*1.4-state.cam.x*s.p)%(VW+8)+VW+8)%(VW+8)-4;
    const y=((s.y*VH*1.3-state.cam.y*s.p*0.6)%(VH+8)+VH+8)%(VH+8)-4;
    ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*1.4+s.tw));
    ctx.fillStyle="#e8f6ff";ctx.beginPath();ctx.arc(x,y,s.r,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  // Planeta roxo com anel
  const px=VW*0.78-state.cam.x*0.045, py=VH*0.30-state.cam.y*0.03, pr=Math.min(VW,VH)*0.30;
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
  // Lua pequena
  const mx=VW*0.10-state.cam.x*0.06,my=VH*0.16-state.cam.y*0.04;
  ctx.fillStyle="#d9e6ff";ctx.beginPath();ctx.arc(mx,my,17,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(120,140,190,0.55)";
  ctx.beginPath();ctx.arc(mx-5,my-3,4,0,6.29);ctx.arc(mx+6,my+6,3,0,6.29);ctx.fill();
  // Silhueta da estação ao fundo
  ctx.fillStyle="rgba(16,8,42,0.75)";
  const baseY=VH*0.92-state.cam.y*0.05;
  for(let i=0;i<7;i++){
    const bx=((i*340-state.cam.x*0.14)%(VW+420)+VW+420)%(VW+420)-210;
    const bh=90+((i*67)%130);
    ctx.fillRect(bx,baseY-bh,120,bh+VH*0.1);
    ctx.fillRect(bx+46,baseY-bh-34,10,34);
    ctx.fillStyle="rgba(125,243,255,0.75)";
    ctx.beginPath();ctx.arc(bx+51,baseY-bh-38,3.2,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(255,190,90,0.8)";
    for(let wy=0;wy<4;wy++)for(let wx=0;wx<3;wx++)
      if((i+wy+wx)%2===0)ctx.fillRect(bx+16+wx*36,baseY-bh+18+wy*30,13,7);
    ctx.fillStyle="rgba(16,8,42,0.75)";
  }
}
function drawPlatforms(){
  for(const p of PLATFORMS){
    // sombra / suporte
    ctx.fillStyle="rgba(4,2,14,0.45)";
    rr(p.x+6,p.y+p.h,p.w-12,16,8);ctx.fill();
    if(!p.ground){
      ctx.strokeStyle="rgba(90,70,170,0.5)";ctx.lineWidth=5;
      ctx.beginPath();
      ctx.moveTo(p.x+34,p.y+p.h);ctx.lineTo(p.x+16,p.y+p.h+52);
      ctx.moveTo(p.x+p.w-34,p.y+p.h);ctx.lineTo(p.x+p.w-16,p.y+p.h+52);
      ctx.stroke();
    }
    const g=ctx.createLinearGradient(0,p.y,0,p.y+p.h);
    g.addColorStop(0,"#4b3a8f");g.addColorStop(0.35,"#33236e");g.addColorStop(1,"#1c1145");
    ctx.fillStyle=g;rr(p.x,p.y,p.w,p.h,7);ctx.fill();
    ctx.fillStyle="#7df3ff";ctx.fillRect(p.x+4,p.y,p.w-8,3.5);
    ctx.fillStyle="rgba(255,138,42,0.9)";
    for(let x=p.x+26;x<p.x+p.w-20;x+=92)ctx.fillRect(x,p.y+p.h-8,34,4);
    ctx.fillStyle="rgba(220,235,255,0.55)";
    for(let x=p.x+14;x<p.x+p.w-8;x+=46){ctx.beginPath();ctx.arc(x,p.y+p.h/2+2,2.2,0,6.29);ctx.fill();}
    if(p.ground){
      ctx.fillStyle="rgba(125,243,255,0.16)";ctx.fillRect(p.x,p.y+10,p.w,2);
      // pilares de luz nas pontas da arena
      [p.x+22,p.x+p.w-22].forEach(x=>{
        const lg=ctx.createLinearGradient(0,p.y-190,0,p.y);
        lg.addColorStop(0,"rgba(125,243,255,0)");lg.addColorStop(1,"rgba(125,243,255,0.5)");
        ctx.fillStyle=lg;ctx.fillRect(x-3,p.y-190,6,190);
      });
    }
  }
}
function drawPickup(p){
  const bobY=Math.sin(state.time*2.6+p.bob)*5;
  const y=p.y+bobY;
  if(!p.active){
    ctx.globalAlpha=0.16;ctx.strokeStyle="#bffcff";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(p.x,p.y,17,0,6.29);ctx.stroke();ctx.globalAlpha=1;return;
  }
  const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a";
  const pulse=1+Math.sin(state.time*4+p.bob)*0.08;
  ctx.save();ctx.translate(p.x,y);ctx.scale(pulse,pulse);
  ctx.shadowColor=color;ctx.shadowBlur=16;
  ctx.fillStyle="rgba(14,8,38,0.88)";rr(-21,-21,42,42,11);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=2.2;rr(-21,-21,42,42,11);ctx.stroke();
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
    drawGunShape(p.weapon,0.72);
  }
  ctx.restore();
  ctx.font="700 11.5px system-ui,sans-serif";ctx.textAlign="center";
  ctx.fillStyle="rgba(6,3,18,0.65)";
  const label=p.kind==="health"?"CURA":p.kind==="shield"?"ESCUDO":WEAPONS[p.weapon].name.toUpperCase();
  const tw=ctx.measureText(label).width+12;
  rr(p.x-tw/2,y+25,tw,17,8);ctx.fill();
  ctx.fillStyle="#fff";ctx.fillText(label,p.x,y+37.5);
}
function drawGunShape(id,scale){
  const w=WEAPONS[id];
  ctx.save();ctx.scale(scale||1,scale||1);
  ctx.fillStyle="#232338";
  const L=w.len;
  if(id==="pistol"){rr(-8,-4,L*0.62,8,3);ctx.fill();ctx.fillRect(-8,2,7,11);}
  else if(id==="rifle"){rr(-14,-4.5,L,9,3);ctx.fill();ctx.fillRect(-2,4,7,12);ctx.fillRect(6,-11,12,6);ctx.fillRect(L-14,-3,8,6);}
  else if(id==="shotgun"){rr(-13,-5.5,L,11,4);ctx.fill();ctx.fillStyle="#8a5a2b";ctx.fillRect(2,4,16,7);ctx.fillRect(-13,2,8,10);}
  else if(id==="rail"){rr(-15,-4,L,8,4);ctx.fill();ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(-10,0);ctx.lineTo(L-12,0);ctx.stroke();
    ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(L-15,0,4.5,0,6.29);ctx.fill();}
  else if(id==="rocket"){rr(-16,-8,L,16,7);ctx.fill();ctx.fillStyle="#ff8a2a";ctx.fillRect(L-20,-8,7,16);ctx.fillStyle="#232338";ctx.fillRect(-4,7,8,10);}
  else{rr(-13,-5,L,10,5);ctx.fill();ctx.fillStyle="#ff6ee7";
    ctx.beginPath();ctx.arc(2,0,4.6,0,6.29);ctx.arc(14,0,3.6,0,6.29);ctx.fill();ctx.fillStyle="#232338";ctx.fillRect(-6,4,7,11);}
  ctx.restore();
}
function drawFighter(f){
  if(!f.alive){
    if(f.deadT<0.85){ // corpo caindo/girando e sumindo
      ctx.save();ctx.globalAlpha=1-f.deadT/0.85;
      ctx.translate(f.x,f.y+f.deadT*60);ctx.rotate(f.deadT*2.4*f.facing);
      ctx.translate(-f.x,-f.y);drawFighterBody(f);ctx.restore();
    }
    return;
  }
  // sombra
  ctx.fillStyle="rgba(0,0,0,0.35)";
  ctx.beginPath();ctx.ellipse(f.x,f.y+f.h/2+7,20,5.5,0,0,6.29);ctx.fill();
  drawFighterBody(f);
  // nome + vida (bots)
  if(!f.isPlayer){
    ctx.font="700 12.5px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="rgba(6,3,18,0.55)";rr(f.x-30,f.y-66,60,16,8);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillText(f.name,f.x,f.y-54);
    ctx.fillStyle="rgba(0,0,0,0.55)";rr(f.x-26,f.y-48,52,6.5,3);ctx.fill();
    ctx.fillStyle=f.hp>35?"#51ff8a":"#ff5c5c";rr(f.x-25,f.y-47,50*clamp(f.hp/100,0,1),4.5,2);ctx.fill();
    if(f.shield>0){ctx.fillStyle="#7df3ff";rr(f.x-25,f.y-53,50*clamp(f.shield/100,0,1),3.4,2);ctx.fill();}
  }
}
function drawFighterBody(f){
  const run=f.onGround&&Math.abs(f.vx)>30;
  const swing=run?Math.sin(f.runPhase)*13:0;
  const bob=run?Math.abs(Math.sin(f.runPhase))*2.4:Math.sin(state.time*2.2+f.idx)*1.1;
  ctx.save();ctx.translate(f.x,f.y-bob);
  // propulsor (mochila) atrás
  ctx.fillStyle="#2b2b44";rr(-f.facing*19-6,-24,12,26,5);ctx.fill();
  ctx.fillStyle=f.accent;ctx.fillRect(-f.facing*19-6,-24,12,6);
  if(!f.onGround&&f.jumps===2&&f.vy<160){
    const fl=16+Math.random()*14;
    const fg=ctx.createLinearGradient(0,2,0,2+fl+14);
    fg.addColorStop(0,"rgba(190,250,255,0.95)");fg.addColorStop(0.4,"rgba(255,170,60,0.9)");fg.addColorStop(1,"rgba(255,90,20,0)");
    ctx.fillStyle=fg;ctx.beginPath();
    ctx.moveTo(-f.facing*19-5,2);ctx.lineTo(-f.facing*19+5,2);ctx.lineTo(-f.facing*19,2+fl+14);ctx.closePath();ctx.fill();
  }
  // pernas
  ctx.strokeStyle="#232338";ctx.lineWidth=9;ctx.lineCap="round";
  const legY=8,footY=27;
  if(f.onGround){
    ctx.beginPath();ctx.moveTo(-4,legY);ctx.lineTo(-4+swing,footY);ctx.stroke();
    ctx.beginPath();ctx.moveTo(5,legY);ctx.lineTo(5-swing,footY);ctx.stroke();
  }else{
    ctx.beginPath();ctx.moveTo(-4,legY);ctx.lineTo(-9,footY-4);ctx.stroke();
    ctx.beginPath();ctx.moveTo(5,legY);ctx.lineTo(11,footY-9);ctx.stroke();
  }
  // botas
  ctx.fillStyle=f.accent;
  ctx.fillRect((f.onGround?-10+swing:-15),footY-3,13,6);
  ctx.fillRect((f.onGround?-1-swing:5),footY-(f.onGround?3:12),13,6);
  // torso / armadura
  const tg=ctx.createLinearGradient(-15,-26,15,12);
  tg.addColorStop(0,f.body);tg.addColorStop(1,f.accent);
  ctx.fillStyle=tg;rr(-15,-27,30,39,10);ctx.fill();
  ctx.fillStyle="rgba(255,255,255,0.28)";rr(-15,-27,30,11,9);ctx.fill();
  ctx.fillStyle="#1c1c30";ctx.fillRect(-15,3,30,7); // cinto
  ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(0,-13,4.6,0,6.29);ctx.fill(); // núcleo
  ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;rr(-15,-27,30,39,10);ctx.stroke();
  // cabeça por tipo
  if(f.type==="robot"){
    ctx.fillStyle=f.body;rr(-13,-50,26,24,6);ctx.fill();
    ctx.strokeStyle="rgba(10,6,30,0.4)";rr(-13,-50,26,24,6);ctx.stroke();
    ctx.strokeStyle="#8a97a8";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,-50);ctx.lineTo(0,-60);ctx.stroke();
    ctx.fillStyle="#ffcf3f";ctx.beginPath();ctx.arc(0,-63,4,0,6.29);ctx.fill();
    ctx.fillStyle="#14142a";rr(-10,-43,20,10,5);ctx.fill();
    ctx.fillStyle="#ffcf3f";
    ctx.beginPath();ctx.arc(-5+f.facing*2,-38,2.8,0,6.29);ctx.arc(5+f.facing*2,-38,2.8,0,6.29);ctx.fill();
    ctx.fillStyle=f.accent;ctx.fillRect(-13,-31,26,4);
  }else if(f.type==="alien"){
    ctx.fillStyle=f.body;ctx.beginPath();ctx.ellipse(0,-39,14.5,16.5,0,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(30,6,61,0.45)";ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle="#160a30";
    ctx.beginPath();ctx.ellipse(-6+f.facing*2,-41,4.6,7,-0.35,0,6.29);ctx.fill();
    ctx.beginPath();ctx.ellipse(6+f.facing*2,-41,4.6,7,0.35,0,6.29);ctx.fill();
    ctx.fillStyle="#bffcff";
    ctx.beginPath();ctx.arc(-6+f.facing*3.4,-44,1.5,0,6.29);ctx.arc(6+f.facing*3.4,-44,1.5,0,6.29);ctx.fill();
    ctx.strokeStyle="#5b21b6";ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(-7,-53);ctx.quadraticCurveTo(-13,-64,-18,-62);ctx.stroke();
    ctx.beginPath();ctx.moveTo(7,-53);ctx.quadraticCurveTo(13,-64,18,-62);ctx.stroke();
    ctx.fillStyle="#7df3ff";
    ctx.beginPath();ctx.arc(-18,-62,3,0,6.29);ctx.arc(18,-62,3,0,6.29);ctx.fill();
  }else{
    // capacete humano
    ctx.fillStyle=f.body;ctx.beginPath();ctx.arc(0,-39,14.5,0,6.29);ctx.fill();
    ctx.strokeStyle="rgba(10,6,30,0.35)";ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=f.accent;ctx.beginPath();ctx.arc(0,-39,14.5,Math.PI*1.08,Math.PI*1.92);ctx.lineTo(0,-39);ctx.fill();
    ctx.fillStyle=f.visor;rr(-11+f.facing*2,-45,22,11,5.5);ctx.fill();
    ctx.fillStyle="rgba(160,240,255,0.9)";rr(-8+f.facing*3,-43.4,13,3.4,1.7);ctx.fill();
  }
  // braço + arma na direção da mira
  ctx.save();ctx.translate(0,-8);ctx.rotate(f.aim);
  ctx.strokeStyle=f.accent;ctx.lineWidth=8;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-2,4);ctx.lineTo(13,2);ctx.stroke();
  ctx.translate(12,0);
  drawGunShape(f.weapon,1);
  if(f.muzzle>0){
    const w=WEAPONS[f.weapon],mx=w.len-6;
    ctx.fillStyle="rgba(255,220,130,0.95)";
    ctx.beginPath();
    ctx.moveTo(mx,-7);ctx.lineTo(mx+22+Math.random()*12,0);ctx.lineTo(mx,7);ctx.lineTo(mx+6,0);
    ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,150,50,0.8)";
    ctx.beginPath();ctx.arc(mx+4,0,7,0,6.29);ctx.fill();
  }
  ctx.restore();
  // flash de dano
  if(f.hurtFlash>0){
    ctx.globalAlpha=clamp(f.hurtFlash/160,0,1)*0.55;
    ctx.fillStyle="#ff3b3b";rr(-17,-56,34,86,14);ctx.fill();ctx.globalAlpha=1;
  }
  ctx.restore();
}
function drawBullets(){
  for(const b of state.bullets){
    const a=Math.atan2(b.vy,b.vx);
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
    if(b.weapon==="rocket"){
      ctx.fillStyle="#e8ecf5";rr(-11,-4.5,20,9,4);ctx.fill();
      ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.moveTo(9,-4.5);ctx.lineTo(16,0);ctx.lineTo(9,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,170,60,0.9)";ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-20-Math.random()*8,0);ctx.lineTo(-11,3);ctx.closePath();ctx.fill();
    }else if(b.weapon==="energy"){
      ctx.shadowColor="#ff6ee7";ctx.shadowBlur=14;
      ctx.fillStyle="#ffd7fb";ctx.beginPath();ctx.ellipse(0,0,10,4.4,0,0,6.29);ctx.fill();
      ctx.fillStyle="#ff6ee7";ctx.beginPath();ctx.ellipse(-4,0,9,3,0,0,6.29);ctx.fill();
    }else if(b.weapon==="rail"){
      ctx.shadowColor="#7df3ff";ctx.shadowBlur=16;
      ctx.strokeStyle="rgba(125,243,255,0.55)";ctx.lineWidth=7;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-52,0);ctx.lineTo(4,0);ctx.stroke();
      ctx.strokeStyle="#eaffff";ctx.lineWidth=2.6;
      ctx.beginPath();ctx.moveTo(-52,0);ctx.lineTo(6,0);ctx.stroke();
    }else{
      ctx.strokeStyle=b.color;ctx.lineWidth=b.weapon==="shotgun"?3:3.6;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-17,0);ctx.lineTo(3,0);ctx.stroke();
      ctx.fillStyle="#fff7dd";ctx.beginPath();ctx.arc(3,0,2.4,0,6.29);ctx.fill();
    }
    ctx.restore();
  }
}

function fmtTime(s){s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
function drawHUD(){
  if(state.mode==="menu")return;
  const S=clamp(Math.min(VW/1150,VH/640),0.6,1); // HUD menor em telas baixas (celular deitado)
  const W=VW/S,H=VH/S;
  ctx.save();ctx.scale(S,S);
  const pad=14;
  // ---- vida/escudo (topo esquerdo)
  ctx.fillStyle="rgba(10,5,30,0.58)";rr(pad,pad,238,66,14);ctx.fill();
  ctx.strokeStyle="rgba(150,110,255,0.5)";ctx.lineWidth=1.4;rr(pad,pad,238,66,14);ctx.stroke();
  // mini retrato
  ctx.fillStyle="#f4f6ff";ctx.beginPath();ctx.arc(pad+26,pad+28,16,0,6.29);ctx.fill();
  ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.arc(pad+26,pad+28,16,Math.PI*1.05,Math.PI*1.95);ctx.lineTo(pad+26,pad+28);ctx.fill();
  ctx.fillStyle="#12304a";rr(pad+15,pad+23,22,10,5);ctx.fill();
  ctx.fillStyle="rgba(160,240,255,0.95)";rr(pad+18,pad+25,13,3.4,1.7);ctx.fill();
  ctx.textAlign="left";ctx.font="800 12px system-ui,sans-serif";ctx.fillStyle="#cfc6ff";
  ctx.fillText("VIDA",pad+52,pad+20);
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(pad+52,pad+25,172,13,6);ctx.fill();
  const hpW=170*clamp(player.hp/100,0,1);
  const hg=ctx.createLinearGradient(pad+52,0,pad+224,0);
  hg.addColorStop(0,player.hp>35?"#2ee66b":"#ff5c5c");hg.addColorStop(1,player.hp>35?"#8dffb0":"#ffb35c");
  ctx.fillStyle=hg;if(hpW>2){rr(pad+53,pad+26,hpW,11,5);ctx.fill();}
  ctx.font="900 12.5px system-ui,sans-serif";ctx.fillStyle="#fff";
  ctx.fillText(Math.ceil(player.hp),pad+58,pad+35.5);
  ctx.font="800 11px system-ui,sans-serif";ctx.fillStyle="#9be9ff";
  ctx.fillText("ESCUDO",pad+52,pad+52);
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(pad+108,pad+43,116,10,5);ctx.fill();
  const shW=114*clamp(player.shield/100,0,1);
  ctx.fillStyle="#38c8ff";if(shW>2){rr(pad+109,pad+44,shW,8,4);ctx.fill();}

  // ---- placar/tempo (topo direito)
  const bw=196,bx=W-pad-bw;
  ctx.fillStyle="rgba(10,5,30,0.58)";rr(bx,pad,bw,66,14);ctx.fill();
  ctx.strokeStyle="rgba(150,110,255,0.5)";rr(bx,pad,bw,66,14);ctx.stroke();
  ctx.textAlign="center";
  ctx.font="900 27px system-ui,sans-serif";
  ctx.fillStyle=state.timeLeft<30?"#ff7a7a":"#fff";
  ctx.fillText(fmtTime(state.timeLeft),bx+bw/2,pad+32);
  const leader=[...state.fighters].sort((a,b)=>b.kills-a.kills)[0];
  ctx.font="700 13.5px system-ui,sans-serif";ctx.fillStyle="#ffd76a";
  ctx.fillText(`Você ${player.kills}  ·  líder ${leader.name} ${leader.kills}  ·  meta ${MATCH.targetKills}`,bx+bw/2,pad+55);

  // ---- minimapa (topo centro, discreto)
  if(VW>700){
    const mw=190,mh=62,mx=W/2-mw/2,my=pad;
    ctx.fillStyle="rgba(10,5,30,0.45)";rr(mx,my,mw,mh,10);ctx.fill();
    ctx.strokeStyle="rgba(150,110,255,0.35)";rr(mx,my,mw,mh,10);ctx.stroke();
    ctx.fillStyle="rgba(150,130,230,0.55)";
    for(const p of PLATFORMS)ctx.fillRect(mx+p.x/WORLD.w*mw,my+p.y/WORLD.h*mh,p.w/WORLD.w*mw,2.4);
    for(const f of state.fighters){
      if(!f.alive)continue;
      ctx.fillStyle=f.isPlayer?"#ffffff":f.body;
      ctx.beginPath();ctx.arc(mx+f.x/WORLD.w*mw,my+f.y/WORLD.h*mh,f.isPlayer?3.6:2.8,0,6.29);ctx.fill();
      if(f.isPlayer){ctx.strokeStyle="#ff8a2a";ctx.lineWidth=1.6;ctx.stroke();}
    }
  }

  // ---- feed de abates
  ctx.textAlign="left";ctx.font="700 13.5px system-ui,sans-serif";
  state.feed.forEach((f,i)=>{
    ctx.globalAlpha=clamp(f.life,0,1);
    const w=ctx.measureText(f.str).width+20;
    ctx.fillStyle="rgba(10,5,30,0.55)";rr(pad,92+i*28,w,23,8);ctx.fill();
    ctx.fillStyle=f.color;ctx.fillText(f.str,pad+10,92+i*28+16);
  });
  ctx.globalAlpha=1;

  // ---- munição + armas (baixo, centro)
  const w=WEAPONS[player.weapon],inv=player.inv[player.weapon]||{mag:0,reserve:0};
  const aw=300,ax=W/2-aw/2,ay=H-64;
  ctx.fillStyle="rgba(10,5,30,0.58)";rr(ax,ay,aw,52,14);ctx.fill();
  ctx.strokeStyle="rgba(150,110,255,0.5)";rr(ax,ay,aw,52,14);ctx.stroke();
  ctx.textAlign="center";
  ctx.font="800 14px system-ui,sans-serif";ctx.fillStyle="#bffcff";
  ctx.fillText(w.name.toUpperCase(),W/2,ay+20);
  ctx.font="900 21px system-ui,sans-serif";ctx.fillStyle=inv.mag===0?"#ff7a7a":"#fff";
  const reserveTxt=inv.reserve===Infinity?"∞":inv.reserve;
  ctx.fillText(player.reloadT>0?"RECARREGANDO…":`${inv.mag} / ${reserveTxt}`,W/2,ay+44);
  if(player.reloadT>0){
    ctx.fillStyle="rgba(0,0,0,0.6)";rr(ax+16,ay+45,aw-32,4.5,2);ctx.fill();
    ctx.fillStyle="#ffd76a";rr(ax+16,ay+45,(aw-32)*(1-player.reloadT/w.reload),4.5,2);ctx.fill();
  }
  // slots de armas possuídas
  const owned=ownedWeapons(player);
  owned.forEach((id,i)=>{
    const sx=W/2+(i-(owned.length-1)/2)*46,sy=ay-24;
    ctx.fillStyle=id===player.weapon?"rgba(255,138,42,0.75)":"rgba(10,5,30,0.55)";
    rr(sx-20,sy-13,40,26,8);ctx.fill();
    ctx.save();ctx.translate(sx,sy);drawGunShape(id,0.52);ctx.restore();
  });

  // ---- indicador de dano / hitmarker / respawn
  if(state.dmgT>0){
    const a=clamp(state.dmgT/420,0,1)*0.4;
    const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.32,W/2,H/2,Math.max(W,H)*0.72);
    vg.addColorStop(0,"rgba(255,30,30,0)");vg.addColorStop(1,`rgba(255,30,30,${a})`);
    ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
    if(state.dmgDir!==null){
      ctx.save();ctx.translate(W/2,H/2);ctx.rotate(state.dmgDir);
      ctx.fillStyle=`rgba(255,70,70,${a+0.25})`;
      ctx.beginPath();ctx.moveTo(96,-16);ctx.lineTo(122,0);ctx.lineTo(96,16);ctx.closePath();ctx.fill();
      ctx.restore();
    }
  }
  if(state.hitmark>0){
    const hx=mouse.seen&&!touch.aiming?mouse.x/S:W/2,hy=mouse.seen&&!touch.aiming?mouse.y/S:H/2;
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2.6;ctx.lineCap="round";
    for(const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      ctx.beginPath();ctx.moveTo(hx+dx*7,hy+dy*7);ctx.lineTo(hx+dx*14,hy+dy*14);ctx.stroke();
    }
  }
  if(!player.alive&&state.mode==="playing"){
    ctx.fillStyle="rgba(8,3,22,0.45)";ctx.fillRect(0,0,W,H);
    ctx.textAlign="center";
    ctx.font="900 40px system-ui,sans-serif";ctx.fillStyle="#ff8a8a";
    ctx.fillText("Você caiu!",W/2,H/2-16);
    ctx.font="700 20px system-ui,sans-serif";ctx.fillStyle="#fff";
    ctx.fillText(`Renascendo em ${Math.ceil(player.respawnT)}…`,W/2,H/2+24);
  }
  // mira do mouse
  if(mouse.seen&&!touch.using&&state.mode==="playing"&&player.alive){
    ctx.strokeStyle="rgba(125,243,255,0.95)";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(mouse.x/S,mouse.y/S,11,0,6.29);ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mouse.x/S-17,mouse.y/S);ctx.lineTo(mouse.x/S-6,mouse.y/S);
    ctx.moveTo(mouse.x/S+6,mouse.y/S);ctx.lineTo(mouse.x/S+17,mouse.y/S);
    ctx.moveTo(mouse.x/S,mouse.y/S-17);ctx.lineTo(mouse.x/S,mouse.y/S-6);
    ctx.moveTo(mouse.x/S,mouse.y/S+6);ctx.lineTo(mouse.x/S,mouse.y/S+17);
    ctx.stroke();
    ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.arc(mouse.x/S,mouse.y/S,2.2,0,6.29);ctx.fill();
  }
  ctx.restore();
  drawTouchSticks();
}
function drawTouchSticks(){
  if(state.mode!=="playing")return;
  const op=settings.btnOpacity/100;
  const stick=(ox,oy,dx,dy,color)=>{
    const m=Math.hypot(dx,dy),max=56;
    const cx=ox+(m>max?dx/m*max:dx),cy=oy+(m>max?dy/m*max:dy);
    ctx.globalAlpha=op;
    ctx.fillStyle="rgba(20,12,54,0.55)";ctx.beginPath();ctx.arc(ox,oy,58,0,6.29);ctx.fill();
    ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.stroke();
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(cx,cy,25,0,6.29);ctx.fill();
    ctx.globalAlpha=1;
  };
  if(touch.moveId!==null)stick(touch.moveOX,touch.moveOY,touch.moveDX,touch.moveDY,"rgba(125,243,255,0.9)");
  else if(touch.using){ // base fantasma do joystick
    ctx.globalAlpha=op*0.4;ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(96,VH-104,58,0,6.29);ctx.stroke();
    ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(96,VH-104,24,0,6.29);ctx.fill();
    ctx.globalAlpha=1;
  }
  if(touch.aimId!==null)stick(touch.aimOX,touch.aimOY,touch.aimDX,touch.aimDY,"rgba(255,138,42,0.95)");
}
function render(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  drawBackground();
  const shx=state.shake?rand(-state.shake,state.shake):0;
  const shy=state.shake?rand(-state.shake,state.shake):0;
  ctx.save();
  ctx.translate(VW/2-state.cam.x+shx,VH/2-state.cam.y+shy);
  drawPlatforms();
  for(const p of state.pickups)drawPickup(p);
  // linha de mira discreta do jogador
  if(state.mode==="playing"&&player.alive){
    ctx.strokeStyle="rgba(125,243,255,0.28)";ctx.lineWidth=2;ctx.setLineDash([4,9]);
    ctx.beginPath();
    ctx.moveTo(player.x+Math.cos(player.aim)*52,player.y-8+Math.sin(player.aim)*52);
    ctx.lineTo(player.x+Math.cos(player.aim)*150,player.y-8+Math.sin(player.aim)*150);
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
    // Fundo vivo do menu: câmera passeia pela arena, partículas animam
    state.time+=dt;menuPan+=dt*0.07;
    state.cam.x=WORLD.w/2+Math.sin(menuPan)*620;
    state.cam.y=760+Math.sin(menuPan*1.7)*190;
    for(let i=state.particles.length-1;i>=0;i--){
      const p=state.particles[i];p.life-=dt;
      if(p.life<=0){state.particles.splice(i,1);continue;}
      p.x+=p.vx*dt;p.y+=p.vy*dt;
    }
    if(Math.random()<dt*6)
      state.particles.push({x:state.cam.x+rand(-700,700),y:state.cam.y+rand(-320,320),
        vx:rand(-16,16),vy:rand(-26,-8),life:rand(1.4,2.6),maxLife:2.6,color:"#7df3ff",size:rand(1.4,2.8),grav:0});
  }
  render();
}

// ---------------------------------------------------------------- início
resetMatch();
applyControlSettings();
showBest();
resize();
requestAnimationFrame(frame);

// Gancho de teste (headless): expõe estado e ações sem afetar o jogo
window.__SALTO__={
  state,settings,WEAPONS,startGame,pauseGame,resumeGame,damage,swapWeapon,jump,endMatch,
  get player(){return player;},
  version:"0.1.0",
};
if(new URLSearchParams(location.search).get("autostart")==="1")startGame();

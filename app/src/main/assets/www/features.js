"use strict";
/* SALTO ZERO v0.9.0-beta.1
   Camada local de teste: campanha, chefes, dash, espada, habilidades,
   sequências, raridades, melhorias, torretas/veículo,
   perfil/XP e multiplayer em rede local. Nada aqui publica ou envia
   dados para a internet; LAN usa somente a ponte TCP do app oficial. */
(function(){
const VERSION="0.9.6-beta.6"; // beta oficial
/* Torreta fixa balanceada (v0.9, aprovado por Gabriel): 20s de uso
   por carga, recarga de 25s, 260 de vida, respawn de 30s, dano 14 a
   cada 0,16s (~88 DPS; antes 16 a cada 0,13s, ~123 DPS). */
const TURRET_USE_TIME=20,TURRET_RECHARGE_TIME=25,TURRET_HP=260,TURRET_RESPAWN_TIME=30,TURRET_DAMAGE=14,TURRET_FIRE_CD=0.16;
/* Mecha de combate (v0.9, redesign aprovado por Gabriel): robô bípede
   pilotável, forte mas não roubado. 520 de vida, 30s de uso por carga
   (aviso nos últimos 5s, saída automática sem dano), recarga de 25s sem
   burla (sair e entrar não zera a carga), respawn de 30s se destruído.
   Canhão de braço: 30 de dano a cada 0,52s (~58 DPS diretos, sem splash
   escondido — abaixo do rifle/torreta, compensado pela blindagem).
   Velocidade máxima 250px/s (personagem corre 330, bot ~230) e pulo
   pesado único de -600px/s sob gravidade própria de 1550px/s²
   (~116px de altura, sem propulsor/duplo). */
const MECHA_HP=520,MECHA_USE_TIME=30,MECHA_RECHARGE_TIME=25,MECHA_RESPAWN_TIME=30,
  MECHA_DAMAGE=30,MECHA_FIRE_CD=0.52,MECHA_MAX_SPEED=250,MECHA_ACCEL=1150,
  MECHA_JUMP_VY=-600,MECHA_GRAVITY=1550,MECHA_WARN_TIME=5,MECHA_SHELL_SPEED=980;
/* Raio real de uso (mesmo que nearestUsable aceita): o prompt "USAR"
   só aparece dentro dele e some ao sair (pedido do Gabriel na v0.9). */
const TURRET_USE_RADIUS=112,MECHA_USE_RADIUS=136;
const RARITIES={
  common:{id:"common",label:"Comum",short:"",color:"#ffd76a",dmg:1,rate:1,reload:1,mag:1,wear:1,chance:0.70},
  uncommon:{id:"uncommon",label:"Incomum",short:"INCOMUM",color:"#51ff8a",dmg:1.08,rate:0.96,reload:0.94,mag:1.12,wear:0.9,chance:0.18},
  rare:{id:"rare",label:"Rara",short:"RARA",color:"#38c8ff",dmg:1.16,rate:0.92,reload:0.88,mag:1.25,wear:0.78,chance:0.08},
  legendary:{id:"legendary",label:"Lendária",short:"LENDÁRIA",color:"#ffd76a",dmg:1.28,rate:0.86,reload:0.8,mag:1.45,wear:0.62,chance:0.04},
};
const RARITY_ORDER=["common","uncommon","rare","legendary"];
const BUFFS={
  damage:{id:"damage",label:"DANO+",icon:"⚔",color:"#ff8a5c",dur:14,desc:"+35% de dano"},
  speed:{id:"speed",label:"VELOCIDADE+",icon:"≫",color:"#7df3ff",dur:14,desc:"+22% de velocidade"},
  reload:{id:"reload",label:"RECARGA+",icon:"↻",color:"#ffd76a",dur:16,desc:"recarga 45% mais rápida"},
  thruster:{id:"thruster",label:"PROPULSOR+",icon:"🚀",color:"#c4b5fd",dur:16,desc:"dash e propulsor recarregam rápido"},
  armor:{id:"armor",label:"RESISTÊNCIA+",icon:"⬢",color:"#51ff8a",dur:16,desc:"recebe 35% menos dano"},
};
const ABILITIES={
  humano:{id:"grenade",label:"Granada",icon:"✹",cd:7,desc:"granada explosiva na mira"},
  humana:{id:"shield",label:"Escudo",icon:"⬢",cd:12,desc:"escudo e resistência temporários"},
  alienigena:{id:"emp",label:"Pulso EMP",icon:"⌁",cd:11,desc:"atordoa e empurra inimigos próximos"},
  robo:{id:"turret",label:"Minitorreta",icon:"⌖",cd:16,desc:"torreta automática temporária"},
  zumbi:{id:"rage",label:"Fúria",icon:"☠",cd:14,desc:"dano, velocidade e cura por abate"},
  mutante:{id:"shockwave",label:"Onda",icon:"◎",cd:10,desc:"onda de choque ao redor"},
  ciborgue:{id:"overclock",label:"Overclock",icon:"⚡",cd:13,desc:"cadência e recarga aceleradas"},
  ninja:{id:"invisible",label:"Invisível",icon:"◐",cd:14,desc:"invisibilidade curta e dash rápido"},
};
const RANKS=["Recruta","Cadete Orbital","Combatente","Veterano","Especialista","Capitão de Arena","Comandante Aurora","Lenda do Salto"];
const FALLBACK_BOSSES={
  warRobot:{id:"warRobot",name:"Bastião-9",title:"Robô de guerra",character:"robo",hp:1450,shield:220,weapon:"heavy",scale:1.72,color:"#ffb020",weak:"núcleo do peito",phases:["rajadas e mísseis","investida e drones","sobrecarga radial"]},
  giantMutant:{id:"giantMutant",name:"Karg Prime",title:"Mutante gigante",character:"mutante",hp:1700,shield:80,weapon:"shotgun",scale:1.82,color:"#a3e635",weak:"cristal nas costas",phases:["saltos e espalhadas","onda de choque","fúria regenerativa"]},
  commander:{id:"commander",name:"Comandante Veyra",title:"Comandante da frota",character:"ciborgue",hp:1250,shield:320,weapon:"rail",scale:1.42,color:"#ff5c5c",weak:"visor de comando",phases:["tiros de íons","escudo e torretas","bombardeio orbital"]},
};
function fallbackCampaign(){
  const main=[
    ["m1","Primeiro salto","aurora","arena","kills",8,180,"Defenda o convés e elimine 8 invasores."],
    ["m2","Hangar em chamas","hangar","teams","kills",10,210,"Sua equipe precisa retomar o hangar."],
    ["m3","O núcleo roubado","neon","core","core",2,240,"Recupere o núcleo e entregue duas vezes."],
    ["m4","Bastião-9","hangar","arena","boss",1,300,"Destrua o robô de guerra Bastião-9."],
    ["m5","Defesa prisma","gruta","defend","defend",70,240,"Segure a zona de ressonância."],
    ["m6","Tempestade branca","gelo","waves","survive",150,180,"Sobreviva às ondas na Lua de Gelo."],
    ["m7","Cidade sem sinal","cidade","teams","kills",12,240,"Retome a cidade abandonada."],
    ["m8","Comandante Veyra","aurora","arena","boss",1,360,"Enfrente a comandante no Cruzador Aurora."],
  ].map((a,i)=>({id:a[0],title:a[1],map:a[2],mode:a[3],objective:{type:a[4],target:a[5]},duration:a[6],description:a[7],xp:160+i*45,boss:a[0]==="m4"?"warRobot":a[0]==="m8"?"commander":null,botCount:7,difficulty:0.85+i*0.06,
    dialogueBefore:[{speaker:"Capitã Lume",text:"Gabriel, a frota invasora tomou esta área. Você é nossa melhor chance."},{speaker:"Você",text:"Entendido. Vou limpar o setor e voltar com o núcleo."}],
    dialogueAfter:[{speaker:"Capitã Lume",text:"Setor seguro. Bom trabalho, combatente."}]}));
  const enemy=[
    ["e1","Abordagem sombria","aurora","teams","kills",10,210,"Invada o Cruzador Aurora."],
    ["e2","Roubo de núcleo","deserto","core","core",2,240,"Roube o núcleo da colônia."],
    ["e3","Karg Prime","gruta","arena","boss",1,300,"Controle o mutante gigante."],
    ["e4","Pressão submersa","submersa","defend","defend",70,240,"Domine a estação submersa."],
    ["e5","Noite neon","neon","waves","survive",150,180,"Resista à contraofensiva."],
    ["e6","Queda da Aurora","aurora","arena","boss",1,360,"Derrote a defesa final da nave."],
  ].map((a,i)=>({id:a[0],title:a[1],map:a[2],mode:a[3],objective:{type:a[4],target:a[5]},duration:a[6],description:a[7],xp:220+i*55,boss:a[0]==="e3"?"giantMutant":a[0]==="e6"?"commander":null,botCount:7,difficulty:1+i*0.07,
    dialogueBefore:[{speaker:"Veyra",text:"A Aurora cairá. Mostre que você pertence à frota."},{speaker:"Você",text:"A nave será nossa antes do próximo ciclo."}],
    dialogueAfter:[{speaker:"Veyra",text:"A frota reconhece seu valor."}]}));
  return {bosses:FALLBACK_BOSSES,campaigns:{main:{id:"main",title:"Campanha principal",missions:main},enemy:{id:"enemy",title:"Lado inimigo",missions:enemy}}};
}
function normalizeCampaign(raw){
  const fb=fallbackCampaign();
  if(!raw||typeof raw!=="object")return fb;
  let bosses={};
  if(Array.isArray(raw.bosses))for(const b of raw.bosses)bosses[b.id]=b;
  else bosses=Object.assign({},raw.bosses||raw.BOSSES||{});
  bosses=Object.assign({},fb.bosses,bosses);
  let campaigns=raw.campaigns||raw.CAMPAIGNS||null;
  if(!campaigns&&(raw.main||raw.enemy))campaigns={main:raw.main,enemy:raw.enemy};
  const byId={};
  if(Array.isArray(raw.missions))for(const m of raw.missions)byId[m.id]=m;
  const modeMap={team:"teams",survival:"waves",teams:"teams",waves:"waves",arena:"arena",core:"core",defend:"defend"};
  const objectiveMap={eliminations:"kills",team_score:"team",survive_time:"survive",survive_waves:"waves",
    capture_core:"core",defend_point:"defend",collect_items:"collect",activate_panels:"panels",
    escort_drone:"escort",defeat_boss:"boss"};
  const difficultyMap={facil:0.72,normal:0.92,dificil:1.08,extremo:1.24};
  const normMission=(m,i,fallback)=>{
    const objective=m.objective||m.objetivo||{};
    const rawType=typeof objective==="string"?objective:(objective.type||objective.tipo||m.objectiveType||"kills");
    const type=objectiveMap[rawType]||rawType;
    const target=typeof objective==="object"?(objective.target??objective.amount??objective.quantidade):null;
    const dialogue=m.dialogue||{};
    return {
      id:String(m.id||("missao-"+(i+1))),title:m.title||m.name||m.titulo||("Missão "+(i+1)),
      subtitle:m.subtitle||"",map:m.mapId||m.map||m.mapa||"aurora",
      mode:modeMap[m.modeId||m.mode||m.modo]||"arena",
      objective:{type:String(type),target:Number(target??m.target??m.goal??8),
        description:objective.description||m.briefing||""},
      duration:Number(m.duration||m.timeLimit||m.duracao||Math.max(180,(m.estimatedMinutes||4)*60)),
      description:m.synopsis||m.description||m.desc||m.descricao||m.briefing||"Complete o objetivo da missão.",
      briefing:m.briefing||"",xp:Number((m.rewards&&m.rewards.xp)||m.xp||m.rewardXp||180),
      boss:m.bossId||m.boss||m.chefe||null,
      botCount:Number((m.bots&&((m.bots.allies||0)+(m.bots.enemies||0)))||m.botCount||7),
      difficulty:Number(m.bots&&m.bots.skill?0.65+m.bots.skill*0.65:(difficultyMap[m.difficulty]||m.difficulty||1)),
      playerCharacter:m.playerCharacter||null,
      dialogueBefore:dialogue.before||m.dialogueBefore||m.dialoguesBefore||m.dialogoAntes||m.intro||fallback.dialogueBefore,
      dialogueDuring:dialogue.during||[],
      dialogueAfter:dialogue.after||m.dialogueAfter||m.dialoguesAfter||m.dialogoDepois||m.outro||fallback.dialogueAfter,
      raw:m,
    };
  };
  const normSide=(side,fallback)=>{
    let c=null;
    if(Array.isArray(campaigns))c=campaigns.find(x=>x.id===(side==="main"?"campanha_principal":"campanha_inimiga")||x.id===side);
    else if(campaigns)c=campaigns[side]||campaigns[side==="main"?"campanha_principal":"campanha_inimiga"];
    if(!c)return fallback;
    let missions=[];
    if(Array.isArray(c.missionIds))missions=c.missionIds.map(id=>byId[id]).filter(Boolean);
    else if(Array.isArray(c.missions))missions=c.missions.map(m=>typeof m==="string"?byId[m]:m).filter(Boolean);
    else if(Array.isArray(c))missions=c;
    if(!missions.length)return fallback;
    return {id:side,title:c.title||fallback.title,
      missions:missions.map((m,i)=>normMission(m,i,fallback.missions[Math.min(i,fallback.missions.length-1)]))};
  };
  return {bosses,campaigns:{main:normSide("main",fb.campaigns.main),enemy:normSide("enemy",fb.campaigns.enemy)}};
}
const CAMPAIGN=normalizeCampaign(window.SALTO_CAMPAIGN_DATA||window.CAMPAIGN_DATA||null);
const P={
  version:VERSION,profile:null,campaignTab:"main",selectedMission:null,mission:null,missionState:null,
  covers:[],turrets:[],vehicles:[],drones:[],strikes:[],notices:[],matchId:0,recordedMatchId:-1,
  lan:{role:null,connected:false,code:"",joinCode:"",host:"",hostIp:"",port:47821,map:null,mode:null,phase:"idle",
    statusTitle:"",statusDetail:"",picker:null,rooms:[],discovering:false,soloConfirm:false,
    selectedRoom:null,manualHost:"",manualOpen:false,remoteName:"",remoteLook:null,remoteAimAssist:null,remoteDifficulty:null,remoteAutoSword:null,remoteSwordModel:null,effectiveDifficulty:null,lastInput:null,lastSnapshotAt:0,sendT:0,inputT:0,seq:0,guestStarted:false,error:"",localIps:[],pending:{},tutorialPause:{local:false,remote:false,by:null,seq:0,pausedForRemote:false},
    relation:"opponent", // anfitrião escolhe: "ally"|"opponent" (padrão = comportamento v0.9.3)
    net:null}, // estado do netcode suave (buffer/relógio/métricas), ver resetLanNet
  tutorial:{open:false,index:0,steps:[],wasPlaying:false},
  dialogue:null,originalCustom:null,matchStartedAt:0,weaponKillsAtStart:{},pickupsCollected:0,panelsActivated:0,
};

function dist(ax,ay,bx,by){return Math.hypot(ax-bx,ay-by);}
function pick(arr){return arr&&arr.length?arr[Math.floor(Math.random()*arr.length)]:null;}
function isFriendly(a,b){return !!(a&&b&&a!==b&&a.team!=null&&a.team===b.team);}
function currentMove(f){
  if(f.isPlayer)return playerMoveInput();
  if(f.remote&&f.remoteInput)return f.remoteInput.move||0;
  return f.ai?f.ai.moveDir||0:0;
}
function playerFiring(){return aim.active||mouse.down||keys["j"]||keys["f"]||touch.aimJoy.firing;}
function shakeFx(v){state.shake=Math.min(16,state.shake+v);}
function safeSfx(name){try{if(SFX[name])SFX[name]();}catch(e){}}
function defaultProfile(){
  return {xp:0,matches:0,wins:0,kills:0,deaths:0,bestStreak:0,weaponKills:{},mapRecords:{},modeRecords:{},history:[],
    campaign:{main:{unlocked:1,completed:{},best:{}},enemy:{unlocked:0,completed:{},best:{}}}};
}
function sanitizeProfile(raw){
  const p=Object.assign(defaultProfile(),raw&&typeof raw==="object"?raw:{});
  for(const k of ["xp","matches","wins","kills","deaths","bestStreak"])p[k]=Math.max(0,Number(p[k])||0);
  p.weaponKills=p.weaponKills&&typeof p.weaponKills==="object"?p.weaponKills:{};
  p.mapRecords=p.mapRecords&&typeof p.mapRecords==="object"?p.mapRecords:{};
  p.modeRecords=p.modeRecords&&typeof p.modeRecords==="object"?p.modeRecords:{};
  p.history=Array.isArray(p.history)?p.history.slice(0,30):[];
  const dc=defaultProfile().campaign;
  p.campaign=p.campaign&&typeof p.campaign==="object"?p.campaign:dc;
  for(const side of ["main","enemy"]){
    p.campaign[side]=Object.assign({},dc[side],p.campaign[side]||{});
    p.campaign[side].completed=p.campaign[side].completed||{};
    p.campaign[side].best=p.campaign[side].best||{};
    p.campaign[side].unlocked=clamp(Number(p.campaign[side].unlocked)||0,0,CAMPAIGN.campaigns[side].missions.length);
  }
  if(p.campaign.main.unlocked<1)p.campaign.main.unlocked=1;
  const mainDone=CAMPAIGN.campaigns.main.missions.every(m=>p.campaign.main.completed[m.id]);
  if(mainDone&&p.campaign.enemy.unlocked<1)p.campaign.enemy.unlocked=1;
  return p;
}
function loadProfile(){
  let raw=null;
  try{const sv=JSON.parse(localStorage.getItem(SAVE_KEY)||"null");raw=sv&&sv.profile;}catch(e){}
  P.profile=sanitizeProfile(raw);
  return P.profile;
}
function persistProfile(){
  try{
    const sv=JSON.parse(localStorage.getItem(SAVE_KEY)||"{}");
    sv.settings=settings;sv.best=best;sv.profile=P.profile;
    localStorage.setItem(SAVE_KEY,JSON.stringify(sv));
  }catch(e){}
}
const originalSave=save;
save=function(){originalSave();persistProfile();};
function levelInfo(xp){
  xp=Math.max(0,Number(xp)||0);let level=1,need=300,spent=0;
  while(xp>=spent+need&&level<60){spent+=need;level++;need=Math.round(300*Math.pow(1.16,level-1));}
  return {level,xp,into:xp-spent,need,frac:clamp((xp-spent)/need,0,1),rank:RANKS[Math.min(RANKS.length-1,Math.floor((level-1)/3))]};
}
function addXp(amount,reason){
  amount=Math.max(0,Math.round(amount||0));if(!amount)return null;
  const before=levelInfo(P.profile.xp);P.profile.xp+=amount;const after=levelInfo(P.profile.xp);
  notice("+"+amount+" XP"+(reason?" · "+reason:""),"#ffd76a");
  if(after.level>before.level)notice("★ NÍVEL "+after.level+" · "+after.rank,"#51ff8a",4);
  persistProfile();return after;
}
function notice(text,color,dur){
  P.notices.unshift({text,color:color||"#fff",t:dur||2.8,max:dur||2.8});
  if(P.notices.length>4)P.notices.pop();
}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function missionById(side,id){return CAMPAIGN.campaigns[side].missions.find(m=>m.id===id)||null;}
function missionUnlocked(side,index){return index<P.profile.campaign[side].unlocked;}
function objectiveLabel(m){
  const o=m.objective,t=o.target;
  return {kills:"Elimine "+t+" inimigos",boss:"Derrote o chefe",survive:"Sobreviva "+t+" segundos",waves:"Sobreviva a "+t+" onda(s)",
    core:"Entregue o núcleo "+t+" vez(es)",defend:"Defenda a área por "+t+" segundos",collect:"Colete "+t+" itens",panels:"Ative "+t+" painel(is)",
    escort:"Leve a sonda por "+t+" pontos de rota",team:"Sua equipe: marque "+t+" pontos",
    score:"Alcance "+t+" pontos",win:"Vença a partida"}[o.type]||o.description||m.description;
}
function openPrivateScreen(id,mode){
  initAudio();finishSplash();state.mode=mode||id;show(id);
  $("touchUI").classList.add("hidden");$("btnPause").classList.add("hidden");$("weaponCards").classList.add("hidden");
  updateMusicGain();resize();
}
function renderCampaign(){
  const side=P.campaignTab,camp=CAMPAIGN.campaigns[side],prog=P.profile.campaign[side];
  const done=Object.keys(prog.completed).length;
  $("campaignProgress").textContent=camp.title+" · "+done+"/"+camp.missions.length+" missões concluídas"+
    (side==="enemy"&&prog.unlocked===0?" · termine a campanha principal para liberar":"");
  $("campaignTabMain").classList.toggle("sel",side==="main");
  $("campaignTabEnemy").classList.toggle("sel",side==="enemy");
  $("campaignTabEnemy").textContent=prog.unlocked===0&&side!=="enemy"?"Lado inimigo 🔒":"Lado inimigo";
  const grid=$("missionGrid");grid.innerHTML="";
  camp.missions.forEach((m,i)=>{
    const unlocked=missionUnlocked(side,i),completed=!!prog.completed[m.id];
    const b=document.createElement("button");
    b.className="mission-opt"+(P.selectedMission===m.id?" sel":"")+(unlocked?"":" locked");
    b.disabled=!unlocked;
    b.innerHTML="<b>"+(completed?"✓ ":unlocked?"":"🔒 ")+(i+1)+". "+esc(m.title)+"</b><small>"+esc(m.description)+"</small>"+
      "<div class='mission-meta'>"+esc(mapById(m.map).name)+" · "+esc(modeById(m.mode).name)+" · "+m.xp+" XP"+(m.boss?" · CHEFE":"")+"</div>";
    b.addEventListener("click",()=>{P.selectedMission=m.id;safeSfx("ui");renderCampaign();});
    grid.appendChild(b);
  });
  if(!P.selectedMission||!missionById(side,P.selectedMission)){
    const first=camp.missions.find((m,i)=>missionUnlocked(side,i)&&!prog.completed[m.id])||camp.missions[0];
    P.selectedMission=first&&first.id;
  }
  const m=missionById(side,P.selectedMission),detail=$("missionDetail");
  if(!m){detail.innerHTML="<p>Nenhuma missão disponível.</p>";return;}
  const idx=camp.missions.indexOf(m),unlocked=missionUnlocked(side,idx);
  const boss=m.boss?CAMPAIGN.bosses[m.boss]:null;
  const lines=(m.dialogueBefore||[]).slice(0,3).map(d=>"<div><b>"+esc(d.speaker||d.nome||"")+"</b>: "+esc(d.text||d.texto||"")+"</div>").join("");
  detail.innerHTML="<h3>"+esc(m.title)+"</h3><p>"+esc(m.description)+"</p>"+
    "<p class='objective'><b>Objetivo:</b> "+esc(objectiveLabel(m))+"<br><b>Mapa:</b> "+esc(mapById(m.map).name)+
    " · <b>Modo:</b> "+esc(modeById(m.mode).name)+"<br><b>Tempo:</b> "+fmtTime(m.duration)+" · <b>Recompensa:</b> "+m.xp+" XP</p>"+
    (boss?"<p><b>Chefe:</b> "+esc(boss.name||m.boss)+" — "+esc(boss.title||"")+"<br>Ponto fraco: "+esc(boss.weak||boss.weakPoint||"núcleo exposto")+"</p>":"")+
    "<button id='btnStartMission' class='btn primary' "+(unlocked?"":"disabled")+">"+(prog.completed[m.id]?"JOGAR NOVAMENTE":"INICIAR MISSÃO")+"</button>"+
    "<div class='dialogue-preview'>"+lines+"</div>";
  const start=$("btnStartMission");
  if(start)start.addEventListener("click",()=>showMissionBriefing(side,m));
}
function openCampaign(){openPrivateScreen("campaign","campaign");renderCampaign();}
function dialogueLines(lines){
  return (lines||[]).map(d=>"<div class='dialogue-line'><b>"+esc(d.speaker||d.nome||"")+"</b><br>"+esc(d.text||d.texto||d)+"</div>").join("");
}
function showDialogue(opts){
  P.dialogue=opts;
  $("dialogueKicker").textContent=opts.kicker||"SALTO ZERO";
  $("dialogueTitle").textContent=opts.title||"";
  $("dialogueLines").innerHTML=dialogueLines(opts.lines)+
    (opts.extra?"<div class='dialogue-line'>"+opts.extra+"</div>":"");
  $("btnDialoguePrimary").textContent=opts.primary||"CONTINUAR";
  $("btnDialogueSecondary").textContent=opts.secondary||"VOLTAR";
  openPrivateScreen("dialogue","dialogue");
}
function showMissionBriefing(side,m){
  showDialogue({kicker:CAMPAIGN.campaigns[side].title,title:m.title,lines:m.dialogueBefore,
    extra:"<b>Objetivo:</b> "+esc(objectiveLabel(m))+"<br><b>Mapa:</b> "+esc(mapById(m.map).name)+" · <b>Tempo:</b> "+fmtTime(m.duration),
    primary:"ENTRAR NA MISSÃO",secondary:"VOLTAR ÀS MISSÕES",
    onPrimary:()=>startMission(side,m),onSecondary:openCampaign});
}
function favoriteWeapon(){
  const entries=Object.entries(P.profile.weaponKills).sort((a,b)=>b[1]-a[1]);
  return entries.length?{id:entries[0][0],kills:entries[0][1]}:null;
}
function renderProfile(){
  const p=P.profile,info=levelInfo(p.xp),fav=favoriteWeapon();
  const kd=p.deaths?p.kills/p.deaths:p.kills;
  const records=Object.entries(p.mapRecords).sort((a,b)=>b[1].kills-a[1].kills).slice(0,5)
    .map(([id,r])=>"<li>"+esc(mapById(id).name)+": "+r.kills+" abates"+(r.won?" · vitória":"")+"</li>").join("")||"<li>Nenhum recorde ainda.</li>";
  const modes=Object.entries(p.modeRecords).sort((a,b)=>b[1].matches-a[1].matches).slice(0,5)
    .map(([id,r])=>"<li>"+esc(modeById(id).name)+": "+r.matches+" partida(s), "+r.wins+" vitória(s)</li>").join("")||"<li>Nenhuma partida registrada.</li>";
  const hist=p.history.slice(0,6).map(h=>"<li>"+esc(h.label||h.map||"Partida")+" — "+h.kills+" abates, "+h.deaths+" mortes"+(h.won?" · vitória":"")+" · +"+h.xp+" XP</li>").join("")||"<li>Sem histórico ainda.</li>";
  const mainDone=Object.keys(p.campaign.main.completed).length,enemyDone=Object.keys(p.campaign.enemy.completed).length;
  $("profileContent").innerHTML=
    "<div class='profile-hero'><canvas id='profileAvatar' class='profile-avatar' width='264' height='264'></canvas><div>"+
    "<p class='profile-rank'>"+esc(info.rank)+"</p><p class='profile-level'>Nível "+info.level+" · "+p.xp+" XP total</p>"+
    "<div class='xp-bar'><div class='xp-fill' style='width:"+Math.round(info.frac*100)+"%'></div></div>"+
    "<p class='feature-sub'>"+info.into+" / "+info.need+" XP para o próximo nível · Campanha "+mainDone+"/"+CAMPAIGN.campaigns.main.missions.length+
    " · Lado inimigo "+enemyDone+"/"+CAMPAIGN.campaigns.enemy.missions.length+"</p></div></div>"+
    "<div class='profile-grid'>"+
    [["Partidas",p.matches],["Vitórias",p.wins],["Abates",p.kills],["Mortes",p.deaths],["K/D",kd.toFixed(2)],["Melhor sequência",p.bestStreak],
     ["Arma favorita",fav?((WEAPONS[fav.id]&&WEAPONS[fav.id].name)||(fav.id==="melee"?"Espada":fav.id)):"—"],["Abates com ela",fav?fav.kills:0]]
     .map(([k,v])=>"<div class='stat-box'><b>"+esc(v)+"</b><span>"+esc(k)+"</span></div>").join("")+"</div>"+
    "<div class='profile-columns'><div class='profile-panel'><h3>Recordes por mapa</h3><ul>"+records+"</ul></div>"+
    "<div class='profile-panel'><h3>Modos</h3><ul>"+modes+"</ul></div>"+
    "<div class='profile-panel'><h3>Histórico recente</h3><ul>"+hist+"</ul></div>"+
    "<div class='profile-panel'><h3>Progressão</h3><ul><li>XP vem de partidas, abates, vitórias e missões.</li><li>Sequências liberam recompensas durante a partida.</li><li>Salvar é local neste aparelho.</li></ul></div></div>";
  const cv=$("profileAvatar");
  if(cv&&cv.getContext){
    const c=cv.getContext("2d");c.clearRect(0,0,264,264);
    const fake=makePreviewFighter(settings.custom);
    drawCharacterHero(c,settings.custom,132,238,205,fake);
  }
}
function openProfile(){openPrivateScreen("profile","profile");renderProfile();}

/* ---------- raridade, melhorias e estatísticas ---------- */
function rollRarity(){
  const r=Math.random();let acc=0;
  for(const id of RARITY_ORDER){acc+=RARITIES[id].chance;if(r<acc)return id;}
  return "common";
}
function rarityOf(f){return RARITIES[(f&&f.inv&&f.inv[f.weapon]&&f.inv[f.weapon].rarity)||"common"];}
function preparePickup(p){
  if(p.kind==="weapon")p.rarity=rollRarity();
  if(p.kind==="buff")p.buff=pick(Object.keys(BUFFS));
}
function upgradeRarity(f,id,rarity){
  if(!f.inv[id]||!rarity)return;
  const cur=RARITY_ORDER.indexOf(f.inv[id].rarity||"common"),next=RARITY_ORDER.indexOf(rarity);
  if(next>cur){f.inv[id].rarity=rarity;if(f.isPlayer)notice(WEAPONS[id].name+" agora é "+RARITIES[rarity].label+"!",RARITIES[rarity].color);}
}
function applyBuffPickup(f,p){
  const b=BUFFS[p.buff]||BUFFS.damage;
  f.buffs=f.buffs||{};f.buffs[b.id]=Math.max(f.buffs[b.id]||0,b.dur);
  if(f.isPlayer){notice(b.icon+" "+b.label+" · "+b.desc,b.color,3.2);safeSfx("pickup");}
}
function hasBuff(f,id){return !!(f&&f.buffs&&f.buffs[id]>0);}
function damageMultiplier(f){
  let m=rarityOf(f).dmg;
  if(hasBuff(f,"damage"))m*=1.35;
  if(f&&f.rageT>0)m*=1.25;
  return m;
}
function rateMultiplier(f){
  let m=rarityOf(f).rate;
  if(f&&f.overclockT>0)m*=0.68;
  return m;
}
function reloadMultiplier(f){
  let m=rarityOf(f).reload;
  if(hasBuff(f,"reload"))m*=0.55;
  if(f&&f.overclockT>0)m*=0.65;
  return m;
}
function magCapacity(f,id){
  const w=WEAPONS[id],r=RARITIES[(f.inv[id]&&f.inv[id].rarity)||"common"];
  return Math.max(1,Math.round(w.mag*r.mag));
}
function wearMultiplier(f){return rarityOf(f).wear;}
function speedMultiplier(f){
  let m=1;
  if(hasBuff(f,"speed"))m*=1.22;
  if(f&&f.rageT>0)m*=1.18;
  // corpo do piloto não anda sozinho dentro do mecha (quem move é a
  // física do veículo em updateVehicles) nem na torreta
  if(f&&(f.vehicleId||f.turretId))m=0;
  return m;
}
function bulletColor(f,w){const r=rarityOf(f);return r.id==="common"?w.color:r.color;}
function rarityColor(r){return (RARITIES[r]||RARITIES.common).color;}
function rarityLabel(r){return (RARITIES[r]||RARITIES.common).short;}
function raritySuffix(r){const s=rarityLabel(r);return s?" · "+s:"";}

/* ---------- dash, espada e habilidades ---------- */
function abilityFor(f){return ABILITIES[f&&f.look&&characterOf(f)]||ABILITIES.humano;}
function canAct(f){return f&&f.alive&&state.mode==="playing"&&!f.turretId;}
function doDash(f){
  if(!canAct(f)||f.dashCd>0||f.vehicleId)return false;
  const dir=(currentMove(f))?Math.sign(currentMove(f)):(f.facing||1);
  f.dashDir=dir;f.facing=dir;f.dashT=0.19;
  f.dashCd=hasBuff(f,"thruster")?0.75:(f.invisibleT>0?1.1:1.65);
  f.vx=dir*860;if(!f.onGround)f.vy=Math.min(f.vy,80);
  f.dashTrailT=0.24;
  burst(f.x-dir*18,f.y+8,16,"#7df3ff",280,0.32,3.4);
  addText(f.x,f.y-58,"DASH","#7df3ff",13);
  if(f.isPlayer){safeSfx("jump");vibrate(12);}
  return true;
}
/* Espada (itens 6-7): manual recarrega em 0,72s; automática em 1,1s.
   Os 12 modelos da coleção têm o MESMO dano/alcance/recarga — quem
   muda dano/alcance é o personagem, como já era (ninja/mutante). */
const AUTO_SWORD={cooldown:1.1,manualCooldown:0.72,aimCone:1.15,dy:58};
function meleeStats(f){
  const ch=characterOf(f);
  return {range:ch==="ninja"?86:74,dmg:ch==="mutante"?42:ch==="ninja"?38:32};
}
function doMelee(f,opts){
  if(!canAct(f)||f.meleeCd>0||f.vehicleId)return false;
  const auto=!!(opts&&opts.auto);
  // Espada sacada: saque → antecipação → corte → guarda. Humano com
  // modelo da coleção anima em 0,55s (hit-stop ~41ms); bot em 0,46s.
  f.meleeCd=auto?AUTO_SWORD.cooldown:AUTO_SWORD.manualCooldown;
  f.meleeDur=swordModelFor(f)?0.55:0.46;f.meleeT=f.meleeDur;
  breakSpawnImmunity(f); // espada termina a imunidade de spawn
  const {range,dmg}=meleeStats(f);
  let hit=false,hitX=f.x+f.facing*64,hitY=f.y-18;
  for(const v of state.fighters){
    if(v===f||!v.alive||isFriendly(f,v))continue;
    if(auto&&opts.target&&v!==opts.target)continue; // automático: só o alvo validado
    const dx=v.x-f.x,dy=v.y-f.y;
    if(Math.abs(dx)<=range&&Math.abs(dy)<=58&&Math.sign(dx||f.facing)===f.facing){
      damage(v,dmg,f,"melee",v.x,v.y);
      v.vx+=(f.facing)*(v.isBoss?90:430);v.vy=Math.min(v.vy,-180);hit=true;
      hitX=v.x-f.facing*12;hitY=v.y-16;
    }
  }
  // faíscas só no ponto de impacto da lâmina (sem círculo/arco solto)
  if(hit)burst(hitX,hitY,20,"#ffd76a",320,0.30,3.2);
  try{sfxAt("sword",f.x,f.y,f.isPlayer?1:0.72);if(hit)sfxAt("swordHit",hitX,hitY,f.isPlayer?1:0.72);}catch(e){}
  if(f.isPlayer)vibrate(hit?28:12);
  return true;
}
/* Espada automática (item 6, ligada por padrão nas Configurações):
   só humano, inimigo bem perto NA FRENTE e na direção da mira (nunca
   gira para trás), recarga pronta, sem parede/porta entre,
   e nunca contra quem está em torreta/mecha nem com o humano neles.
   No LAN o convidado declara a própria config e o anfitrião aplica
   na simulação dele (host autoritativo); no aparelho do convidado a
   automática não dispara localmente — vem pelo snapshot. */
function autoSwordEnabledFor(f){
  if(!isHumanFighter(f))return false;
  if(f.remote)return f.autoSword!=null?!!f.autoSword:true;
  return settings.autoSword!==false;
}
function autoSwordTarget(f){
  if(!canAct(f)||f.vehicleId||f.meleeCd>0||!autoSwordEnabledFor(f))return null;
  const {range}=meleeStats(f);
  let best=null,bestD=1e12;
  for(const v of state.fighters){
    if(v===f||!v.alive||isFriendly(f,v))continue;
    if(v.turretId||v.vehicleId||v.invisibleT>0)continue;
    const dx=v.x-f.x,dy=v.y-f.y;
    if(Math.abs(dx)>range||Math.abs(dy)>AUTO_SWORD.dy)continue;
    if(Math.sign(dx||f.facing)!==f.facing)continue; // atrás: nunca gira
    const ang=Math.atan2(dy,dx);
    if(Math.abs(angDiff(ang,f.aim||0))>AUTO_SWORD.aimCone)continue;
    if(!lineOfSight(f.x,f.y-12,v.x,v.y-12))continue; // parede bloqueia
    const d=dx*dx+dy*dy;
    if(d<bestD){bestD=d;best=v;}
  }
  return best;
}
function tryAutoSword(f){
  if(P.lan.role==="guest")return false; // host aplica e manda no snapshot
  const target=autoSwordTarget(f);
  if(!target)return false;
  return doMelee(f,{auto:true,target});
}
/* Chão sob um ponto: plataforma (ou ground) mais próxima abaixo dos pés,
   para a minitorreta nascer apoiada no topo — nunca flutuando nem afundada.
   Se o x cair fora da borda/poço, desce para a plataforma de baixo; se não
   houver nenhuma sob o x, usa a mais próxima ao lado e prende o x nela. */
function turretFloorAt(x,feetY){
  const plats=(typeof PLATFORMS!=="undefined"&&PLATFORMS)||[];
  const below=plats.filter(p=>p.y>=feetY-6);
  const under=below.filter(p=>x>=p.x&&x<=p.x+p.w).sort((a,b)=>a.y-b.y)[0];
  const near=under||below.map(p=>({p,dx:x<p.x?p.x-x:x>p.x+p.w?x-(p.x+p.w):0}))
    .filter(o=>o.dx<=300).sort((a,b)=>a.p.y-b.p.y||a.dx-b.dx).map(o=>o.p)[0];
  if(!near)return {x,y:feetY,platform:null};
  const half=28;
  const cx=near.w>half*2?clamp(x,near.x+half,near.x+near.w-half):near.x+near.w/2;
  return {x:cx,y:near.y,platform:{x:near.x,y:near.y,w:near.w,ground:!!near.ground}};
}
function spawnMiniTurret(owner,x,y,dur){
  const feetY=owner?owner.y+(owner.h||64)/2:y;
  const floor=turretFloorAt(x,feetY);
  x=floor.x;y=floor.y;
  const t={id:"mini-"+(++P.matchId)+"-"+Math.round(x),x,y,floorY:y,platform:floor.platform,
    hp:170,maxHp:170,active:true,owner,mini:true,
    angle:owner?owner.aim:0,cd:0.4,occupant:null,respawnT:0,homeX:x,homeY:y,life:dur||18,useT:0,rechargeT:0,recoilT:0,muzzleT:0,warnSec:99};
  P.turrets.push(t);return t;
}
const OFFENSIVE_ABILITIES=["grenade","emp","shockwave","turret","rage"];
function doAbility(f){
  if(!canAct(f)||f.abilityCd>0||f.vehicleId)return false;
  const ab=abilityFor(f);f.abilityCd=ab.cd;f.abilityT=0.45;
  // habilidade ofensiva termina a imunidade de spawn; escudo/sobre-
  // carga/invisibilidade (defensivas) não terminam
  if(OFFENSIVE_ABILITIES.includes(ab.id))breakSpawnImmunity(f);
  const aim=f.aim||(f.facing>0?0:Math.PI);
  if(ab.id==="grenade"){
    const m=fighterGunPose(f).muzzle;
    spawnBullet({x:m.x,y:m.y,vx:Math.cos(aim)*760+f.vx*0.25,vy:Math.sin(aim)*760-120,r:7,
      dmg:58,owner:f,weapon:"grenade",color:"#ffb020",life:2.2,grav:980,explosive:true,pierce:false});
  }else if(ab.id==="shield"){
    f.shield=Math.min(150,f.shield+90);f.armorT=Math.max(f.armorT,5);f.shieldFxT=1;f.shieldFxKind="shield";
  }else if(ab.id==="emp"||ab.id==="shockwave"){
    const radius=ab.id==="emp"?230:190;
    for(const v of state.fighters){
      if(v===f||!v.alive||isFriendly(f,v))continue;
      const d=dist(f.x,f.y,v.x,v.y);
      if(d<radius){
        damage(v,ab.id==="emp"?18:30,f,"ability",v.x,v.y);
        v.slowT=Math.max(v.slowT,ab.id==="emp"?2.2:1.1);
        const dir=v.x>=f.x?1:-1;v.vx+=dir*(v.isBoss?80:520);v.vy=Math.min(v.vy,-260);
      }
    }
    burst(f.x,f.y,42,ab.id==="emp"?"#7df3ff":"#a3e635",520,0.55,4);
    spawnFx({x:f.x,y:f.y,t:0,dur:0.45,type:"ring",color:ab.id==="emp"?"#7df3ff":"#a3e635",r:radius});
  }else if(ab.id==="turret"){
    spawnMiniTurret(f,f.x+f.facing*42,f.y+28,18);
  }else if(ab.id==="rage"){
    f.rageT=7;f.hp=Math.min(f.hpMax,f.hp+25);
  }else if(ab.id==="overclock"){
    f.overclockT=6;f.cooldown=0;if(f.reloadT>0)f.reloadT*=0.45;
  }else if(ab.id==="invisible"){
    f.invisibleT=4.5;f.dashCd=0;
  }
  addText(f.x,f.y-72,ab.icon+" "+ab.label.toUpperCase(),"#c4b5fd",13);
  burst(f.x,f.y-10,20,"#c4b5fd",300,0.4,3.4);
  if(f.isPlayer){safeSfx("pickup");vibrate(18);}
  return true;
}
function queueGuestAction(name){
  if(state.mode!=="playing"||P.tutorial.open||lanTutorialPauseActive())return;
  const net=lanNet();
  net.pendingActions.push({id:++net.actionSeq,name});
  if(net.pendingActions.length>8)net.pendingActions.shift();
  sendGuestInput();
}
function sendGuestInput(){
  const net=lanNet();
  return sendLan({type:"input",seq:++net.inputSeq,sentAt:lanNowMs(),ack:net.lastSeq,
    net:{jitterMs:Math.round(net.jitterMs),interpMs:Math.round(net.interpMs)},
    input:guestInput(),actions:net.pendingActions.slice(),
    autoSword:settings.autoSword,swordModel:settings.custom.sword});
}
function keyAction(k){
  if(state.mode!=="playing"||!player)return;
  if(P.lan.role==="guest"){
    if(k==="shift")queueGuestAction("dash");
    else if(k==="v")queueGuestAction("melee");
    else if(k==="g")queueGuestAction("ability");
    else if(k==="h")queueGuestAction("use");
    return;
  }
  if(k==="shift")doDash(player);
  else if(k==="v")doMelee(player);
  else if(k==="g")doAbility(player);
  else if(k==="h")useInteract(player);
}
function touchAction(hit){
  if(!player||state.mode!=="playing"||P.tutorial.open||lanTutorialPauseActive())return;
  if(P.lan.role==="guest"){queueGuestAction(hit);return;}
  if(hit==="dash")doDash(player);
  else if(hit==="melee")doMelee(player);
  else if(hit==="ability")doAbility(player);
  else if(hit==="use")useInteract(player);
}
function updateFighterFeature(f,dt){
  f.dashCd=Math.max(0,(f.dashCd||0)-dt);f.dashT=Math.max(0,(f.dashT||0)-dt);
  f.meleeCd=Math.max(0,(f.meleeCd||0)-dt);f.meleeT=Math.max(0,(f.meleeT||0)-dt);
  f.abilityCd=Math.max(0,(f.abilityCd||0)-dt);f.abilityT=Math.max(0,(f.abilityT||0)-dt);
  f.invisibleT=Math.max(0,(f.invisibleT||0)-dt);f.armorT=Math.max(0,(f.armorT||0)-dt);
  f.rageT=Math.max(0,(f.rageT||0)-dt);f.overclockT=Math.max(0,(f.overclockT||0)-dt);
  f.dashTrailT=Math.max(0,(f.dashTrailT||0)-dt);
  if(f.dashTrailT>0&&Math.random()<0.75)
    spawnParticle(f.x-f.dashDir*16,f.y+rand(-24,26),
      -f.dashDir*rand(80,220),rand(-30,30),rand(0.16,0.3),0.3,"#7df3ff",rand(2,4.5),0);
  if(f.buffs)for(const id in f.buffs){f.buffs[id]-=dt;if(f.buffs[id]<=0)delete f.buffs[id];}
  if(isHumanFighter(f))tryAutoSword(f);
  if(f.isPlayer)updateActionButtons();
}
/* Botões de ação (hot path, todo frame): assinatura numérica, refs DOM
   cacheadas e escrita só no bucket que mudou — sem array/join/objeto
   temporário nem classList repetido. Visual e textos idênticos. */
let _actionBtnSig=-1,_actionAbilityId="",_btnDashEl=null,_btnMeleeEl=null,
  _btnAbilityEl=null,_btnUseEl=null,_coolingBits=-1,_meleeHiddenBit=-1;
const _SWORD_ICON='<svg class="sword-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l2.2-.6L18.7 6.9c.8-1.7 1.1-3.4 1.1-4.9-1.5 0-3.2.3-4.9 1.1L3.4 15.6 2.8 17.8 4 20zm13.8-15.2l1.4 1.4-1.1 2-1.7-1.7 1.4-1.7zM6.2 14.8l3 3-2.1 2.1-3-3 2.1-2.1z"/></svg>';
function _setBtnHtml(el,html){
  if(el&&el._btnHtml!==html){el._btnHtml=html;el.innerHTML=html;}
}
function updateActionButtons(){
  const ab=abilityFor(player);
  const abilitySec=Math.ceil(player.abilityCd);
  const dash10=Math.round(player.dashCd*10),melee10=Math.round(player.meleeCd*10);
  const sig=(settings.autoSword?1:0)|(abilitySec<<1)|(dash10<<7)|(melee10<<13);
  if(sig===_actionBtnSig&&ab.id===_actionAbilityId){updateUseButton();return;}
  _actionBtnSig=sig;_actionAbilityId=ab.id;
  perfStats.domWrites++;
  if(!_btnMeleeEl)_btnMeleeEl=$("btnMelee");
  if(!_btnDashEl)_btnDashEl=$("btnDash");
  if(!_btnAbilityEl)_btnAbilityEl=$("btnAbility");
  const hiddenBit=settings.autoSword?1:0;
  if(_btnMeleeEl&&hiddenBit!==_meleeHiddenBit){
    _meleeHiddenBit=hiddenBit;
    _btnMeleeEl.classList.toggle("melee-hidden",!!settings.autoSword);
    _btnMeleeEl.setAttribute("aria-hidden",settings.autoSword?"true":"false");
  }
  const cooling=(player.dashCd>0.05?1:0)|(player.meleeCd>0.05?2:0)|
    (player.abilityCd>0.05?4:0);
  if(cooling!==_coolingBits){
    const prev=_coolingBits;_coolingBits=cooling;
    if(_btnDashEl&&(prev&1)!==(cooling&1))
      _btnDashEl.classList.toggle("cooling",!!(cooling&1));
    if(_btnMeleeEl&&(prev&2)!==(cooling&2))
      _btnMeleeEl.classList.toggle("cooling",!!(cooling&2));
    if(_btnAbilityEl&&(prev&4)!==(cooling&4))
      _btnAbilityEl.classList.toggle("cooling",!!(cooling&4));
  }
  updateUseButton();
  _setBtnHtml(_btnAbilityEl,ab.icon+"<span>"+
    (player.abilityCd>0.05?abilitySec+"s":"HAB.")+"</span>");
  _setBtnHtml(_btnDashEl,"≫<span>"+
    (player.dashCd>0.05?player.dashCd.toFixed(1):"DASH")+"</span>");
  _setBtnHtml(_btnMeleeEl,_SWORD_ICON+"<span>"+
    (player.meleeCd>0.05?player.meleeCd.toFixed(1):"ESPADA")+"</span>");
}
/* Botão USAR só quando precisa (v0.9.1): em partida fica oculto fora do
   raio, aparece suavemente ao entrar no raio de equipamento livre que dá
   para usar, e continua visível dentro dele para sair. Perto de
   equipamento ocupado/recarregando/destruído o prompt curto aparece,
   mas o botão não — apertar não faria nada. No editor de controles ele
   vira fantasma tracejado/translúcido (CSS .editing) para posicionar. */
function useButtonShouldShow(prompt){
  return !!(prompt&&(prompt.usable||prompt.occupied));
}
let _useBtnBits=-1;
function updateUseButton(){
  if(!_btnUseEl)_btnUseEl=$("btnUse");
  const useBtn=_btnUseEl;
  if(!useBtn)return false;
  /* Varredura sem alocar (equivalente a interactPromptState +
     useButtonShouldShow): dentro=exit; utilizável no raio=ready;
     qualquer equipamento no raio sem poder usar=blocked. */
  let bits=0; // 1 show, 2 ready, 4 exit, 8 blocked
  const f=player;
  if(f&&f.alive){
    if(f.vehicleId||f.turretId)bits=1|4;
    else if(typeof nearestElevatorPanel==="function"&&
            nearestElevatorPanel(f)){
      // privado.14: a varredura rápida esquecia o painel do elevador
      // (prompt existia, botão USAR nunca aparecia no POCO).
      const panel=nearestElevatorPanel(f);
      bits=1|(elevatorCallState(panel.elevator,panel.deckY)==="idle"?2:8);
    }else{
      let usable=false,near=false;
      for(let i=0;i<P.turrets.length;i++){
        const t=P.turrets[i];
        if(t.mini)continue;
        const dx=f.x-t.x,dy=f.y-(t.y-24);
        if(dx*dx+dy*dy>TURRET_USE_RADIUS*TURRET_USE_RADIUS)continue;
        near=true;
        if(t.active&&!t.occupant&&(t.rechargeT||0)<=0&&
           (t.useT==null||t.useT>0)){usable=true;break;}
      }
      if(!usable)for(let i=0;i<P.vehicles.length;i++){
        const v=P.vehicles[i];
        const dx=f.x-v.x,dy=f.y-(v.y-14);
        if(dx*dx+dy*dy>MECHA_USE_RADIUS*MECHA_USE_RADIUS)continue;
        near=true;
        if(v.active&&!v.occupant&&(v.rechargeT||0)<=0&&
           (v.useT==null||v.useT>0)){usable=true;break;}
      }
      if(usable)bits=1|2;
      else if(near)bits=8;
    }
  }
  if(bits!==_useBtnBits){
    _useBtnBits=bits;
    useBtn.classList.toggle("use-hidden",!(bits&1));
    useBtn.classList.toggle("use-ready",!!(bits&2));
    useBtn.classList.toggle("use-exit",!!(bits&4));
    useBtn.classList.toggle("use-blocked",!!(bits&8));
    useBtn.setAttribute("aria-hidden",(bits&1)?"false":"true");
  }
  return !!(bits&1);
}
function botActions(f,target,distT,los,dt){
  if(!f.alive||f.isPlayer||f.remote)return;
  if(f.isBoss){bossActions(f,target,distT,los,dt);return;}
  const r=Math.random();
  if(target&&distT<92&&f.meleeCd<=0&&r<1.4*dt)doMelee(f);
  else if(target&&los&&distT>260&&distT<560&&f.dashCd<=0&&r<0.32*dt)doDash(f);
  else if(!f.onGround&&f.vy>420&&f.dashCd<=0&&r<0.4*dt)doDash(f);
  else if(target&&los&&f.abilityCd<=0&&r<0.22*dt)doAbility(f);
  if(!f.turretId&&!f.vehicleId){
    // bot que passa ao lado do mecha pronto tende a assumir o robô
    const near=nearestUsable(f);
    if(near&&near.type==="vehicle"&&near.obj&&(near.obj.rechargeT||0)<=0
      &&state.time>(f._mechaCd||0)&&r<1.1*dt)useInteract(f);
    else if(r<0.07*dt)useInteract(f);
  }
  if(f.turretId&&!f.vehicleId&&(!target||distT>760)&&r<0.35*dt)useInteract(f);
  // no mecha: fica enquanto houver combate por perto; sem alvo, desce
  if(f.vehicleId&&(!target||distT>860)&&r<0.18*dt)useInteract(f);
}

/* ---------- torretas e veículo ---------- */
function rebuildWallIndex(){state.wallIndex=buildWallIndex(state.walls);}
function spotBlocked(x,y){
  const near=(px,py,dx,dy)=>Math.abs(px-x)<dx&&Math.abs(py-y)<dy;
  if(state.doors.some(d=>near(d.x,d.y-54,170,150)))return true;
  if(state.elevators.some(e=>x>e.x-80&&x<e.x+e.w+80))return true;
  if(SPAWNS.some(sp=>near(sp.x,sp.y,125,110)))return true;
  if(WEAPON_POINTS.some(sp=>near(sp.x,sp.y,105,100)))return true;
  if(SUPPLY_POINTS.some(sp=>near(sp.x,sp.y,105,100)))return true;
  if(state.interactives.some(it=>near(it.x,it.y-40,125,120)))return true;
  if(state.core&&near(state.core.x,state.core.y,180,160))return true;
  if(state.bases&&state.bases.some(b=>near(b.x,b.y,190,160)))return true;
  return false;
}
/* Caixas/coberturas/obstáculos sólidos removidos: setupCovers não cria
   sólido nem desenho; P.covers fica sempre [] (compatível com snapshot
   LAN antigo, que pode trazer covers e é ignorado). Plataformas,
   paredes e portas do mapa continuam como estão. */
function setupCovers(map){P.covers=[];return P.covers;}
function damageCover(c,amount,attacker){return false;}
function bulletHitSolid(solid,b){/* parede/porta do mapa: sem dano */}
/* Torretas fixas: candidatos ao longo de TODAS as plataformas de combate
   (não só o centro das mais largas — era isso que jogava a torreta da
   Aurora na quilha e as dos outros mapas no ground). Regras duras:
   base apoiada no topo da plataforma (t.y = topo), folga nas bordas,
   nunca ground/teto/quilha/fora da nave, nunca dentro de parede, porta,
   elevador, spawn, pickup ou interativo. Preferência por
   conveses/plataformas internas, convés inferior da nave e meio dos
   mapas abertos, com distância entre as duas torretas. Determinístico
   (sem sorteio) para host e convidado LAN derivarem os mesmos pontos. */
function turretBlockers(map){
  const ship=map.ship||null;
  const doors=[],elevators=[];
  if(ship){
    for(const d of ship.doors||[])doors.push({x:d.x,y:d.y});
    for(const a of ship.airlocks||[]){
      const innerX=a.side<0?ship.x:ship.x+ship.w;
      doors.push({x:innerX,y:a.y},{x:innerX+a.side*110,y:a.y});
    }
    for(const e of ship.elevators||[])elevators.push({x:e.x,w:150});
  }
  const isCurrent=typeof currentMap!=="undefined"&&map===currentMap;
  return {
    doors,elevators,
    spawns:map.spawns||[],weapons:map.weaponPoints||[],supplies:map.supplyPoints||[],
    walls:(typeof mapWalls==="function"?mapWalls(map):(map.walls||[])),
    interactives:isCurrent?(state.interactives||[]):[],
    core:isCurrent?state.core:null,
    bases:isCurrent?(state.bases||[]):[],
  };
}
function turretSpotBlocked(x,floorY,B,relax){
  const m=relax?0.72:1,cy=floorY-40;
  const near=(pts,dx,dy)=>pts.some(p=>Math.abs(p.x-x)<dx*m&&Math.abs(p.y-cy)<dy*m);
  if(near(B.spawns,122,105))return true;
  if(near(B.weapons,102,95)||near(B.supplies,102,95))return true;
  if(B.doors.some(d=>Math.abs(d.x-x)<150*m&&Math.abs(d.y-floorY)<60))return true;
  if(B.elevators.some(e=>x>e.x-82*m&&x<e.x+e.w+82*m))return true;
  if(B.interactives.some(it=>Math.abs(it.x-x)<118*m&&Math.abs(it.y-floorY)<110))return true;
  if(B.core&&Math.abs(B.core.x-x)<170*m&&Math.abs(B.core.y-cy)<150*m)return true;
  if(B.bases.some(b=>Math.abs(b.x-x)<180*m&&Math.abs(b.y-cy)<150*m))return true;
  // corpo da torreta (x±46, do topo da plataforma até 98px acima) fora de parede
  if(B.walls.some(w=>x+46>w.x&&x-46<w.x+w.w&&floorY>w.y&&floorY-98<w.y+w.h))return true;
  return false;
}
function turretPlatformOk(map,p,relax){
  if(!p||p.ground||p.w<(relax?180:220)||p.y<150||p.y>1560)return false;
  const ship=map.ship;
  if(ship){
    // só dentro do casco: exclui teto (y238), quilha (y1620) e saídas das câmaras
    if(p.x<ship.x||p.x+p.w>ship.x+ship.w)return false;
    if(p.y<ship.y+150||p.y>ship.y+ship.h-20)return false;
  }
  return true;
}
/* Pontos viáveis do mecha (mesmas frações de vehicleSpot): se forem poucos
   (Aurora tem só 2), a torreta evita ficar a menos de 560px deles, senão o
   mecha cairia no fallback e nasceria no teto da nave. */
function turretReservedSpots(map,B){
  const spots=[];
  for(const p of map.platforms){
    if(p.w<620||p.y<=WORLD.h*0.45)continue;
    for(const fr of [0.5,0.3,0.7,0.18,0.82]){
      const x=p.x+p.w*fr;
      if(!turretSpotBlocked(x,p.y,B,false))spots.push({x,y:p.y});
    }
  }
  return spots.length<=4?spots:[];
}
function turretCandidates(map,relax){
  const B=turretBlockers(map),ship=map.ship||null;
  const reserved=turretReservedSpots(map,B);
  const edgeMin=relax?60:78,out=[]; // saída do ocupante (±58 + meio corpo) cabe na plataforma
  for(const p of map.platforms){
    if(!turretPlatformOk(map,p,relax))continue;
    const xs=[];
    for(let x=p.x+edgeMin;x<=p.x+p.w-edgeMin;x+=20)xs.push(x);
    const mid=p.x+p.w/2;
    if(mid>=p.x+edgeMin&&mid<=p.x+p.w-edgeMin)xs.push(mid);
    for(const x of xs){
      const floorY=p.y;
      if(turretSpotBlocked(x,floorY,B,relax))continue;
      // teto baixo demais esconde ocupante/rótulo: plataforma logo acima bloqueia
      let headroom=999;
      for(const q of map.platforms){
        if(q===p||q.ground)continue;
        if(x+46>q.x&&x-46<q.x+q.w&&q.y+q.h<=floorY-40)
          headroom=Math.min(headroom,floorY-(q.y+q.h));
      }
      if(headroom<105&&!relax)continue;
      let clearance=999;
      for(const pts of [B.spawns,B.weapons,B.supplies,B.interactives])
        for(const pt of pts)clearance=Math.min(clearance,dist(x,floorY-40,pt.x,pt.y));
      const edge=Math.min(x-p.x,p.x+p.w-x);
      let score=Math.min(p.w,1050)*0.035+Math.min(edge,280)*0.07
        +Math.min(clearance,300)*0.09
        +(headroom>=260?12:headroom>=190?7:headroom>=160?0:-16);
      if(ship){
        const deck={600:14,900:26,1200:38,1500:60}[p.y];
        score+=deck!=null?deck:30; // convés inferior (Doca/Armazém) é o piso principal
        score-=Math.abs(x-WORLD.w/2)*0.006;
      }else{
        score-=Math.abs(p.y-1020)*0.04+Math.abs(x-WORLD.w/2)*0.004;
        if(p.y<380)score-=38;      // topo do mapa: último recurso
        if(p.y>1430)score-=10;     // fileira colada no ground
      }
      const reservedBlocked=reserved.filter(s=>dist(x,floorY,s.x,s.y)<560).length;
      if(reserved.length&&reservedBlocked===reserved.length)score-=80; // mataria o mecha
      else if(reservedBlocked)score-=18;
      out.push({x,y:floorY,floorY,score,
        platform:{x:p.x,y:p.y,w:p.w,ground:false}});
    }
  }
  out.sort((a,b)=>b.score-a.score||b.y-a.y||a.x-b.x);
  return out;
}
function turretSpots(map){
  const reserved=turretReservedSpots(map,turretBlockers(map));
  for(const relax of [false,true]){
    const cands=turretCandidates(map,relax);
    if(!cands.length)continue;
    const first=cands[0];
    let second=null,best=-Infinity;
    for(const c of cands.slice(1)){
      const d=dist(first.x,first.y,c.x,c.y);
      if(d<(relax?520:640))continue;
      // o par não pode bloquear todos os pontos viáveis do mecha
      if(reserved.length&&reserved.every(s=>
        dist(first.x,first.y,s.x,s.y)<560||dist(c.x,c.y,s.x,s.y)<560))continue;
      const s=c.score+Math.min(d,1200)*0.02
        +(Math.abs(c.y-first.y)>=260?18:0)
        +((c.x<WORLD.w/2)!==(first.x<WORLD.w/2)?14:0);
      if(s>best){best=s;second=c;}
    }
    if(second)return [first,second];
    if(relax&&cands.length>1)return [first,cands[1]];
    if(relax)return [first];
  }
  return [];
}
function setupTurrets(map){
  P.turrets=turretSpots(map).map((s,i)=>({id:"turret-"+i,x:s.x,y:s.y,floorY:s.floorY,platform:s.platform,
    hp:TURRET_HP,maxHp:TURRET_HP,active:true,owner:null,
    mini:false,angle:i?Math.PI:0,cd:0,occupant:null,respawnT:0,homeX:s.x,homeY:s.y,life:Infinity,
    useT:TURRET_USE_TIME,rechargeT:0,recoilT:0,muzzleT:0,warnSec:99}));
}
function vehicleSpot(map){
  const plats=[...map.platforms].filter(p=>p.w>=620&&p.y>WORLD.h*0.45).sort((a,b)=>b.w-a.w);
  for(const p of plats){
    for(const fr of [0.5,0.3,0.7,0.18,0.82]){
      const x=p.x+p.w*fr;
      if(spotBlocked(x,p.y-42))continue;
      if(P.turrets.some(t=>dist(t.x,t.y,x,p.y)<560))continue;
      return {x,y:p.y-42};
    }
  }
  const p=[...map.platforms].sort((a,b)=>b.w-a.w)[0];
  return p?{x:p.x+p.w/2,y:p.y-42}:null;
}
function setupVehicle(map){
  const s=vehicleSpot(map);
  P.vehicles=s?[{id:"vehicle-0",kind:"mecha",x:s.x,y:s.y,vx:0,vy:0,hp:MECHA_HP,maxHp:MECHA_HP,active:true,occupant:null,
    angle:0,cd:0,respawnT:0,homeX:s.x,homeY:s.y,onGround:false,facing:1,phase:0,
    useT:MECHA_USE_TIME,rechargeT:0,warnSec:99,recoilT:0,muzzleT:0,enterT:0,exitT:0,landT:0,exhaustT:0}]:[];
}
function setupPrivateWorld(map){
  setupCovers(map);setupTurrets(map);setupVehicle(map);
  P.drones=[];P.strikes=[];P.notices=[];
}
function equipmentCenter(type,obj){
  return type==="turret"?{x:obj.x,y:obj.y-24}:{x:obj.x,y:obj.y-14};
}
function equipmentDistance(f,type,obj){
  const dy=f.y-(obj.y-(type==="turret"?24:14));
  return Math.hypot(f.x-obj.x,dy);
}
function equipmentRadius(type){
  return type==="turret"?TURRET_USE_RADIUS:MECHA_USE_RADIUS;
}
function nearestUsable(f,out){
  if(f.vehicleId||f.turretId){
    const list=f.vehicleId?P.vehicles:P.turrets;
    const id=f.vehicleId||f.turretId;
    let obj=null;
    for(let i=0;i<list.length;i++)if(list[i].id===id){obj=list[i];break;}
    const r=out||{};r.type=f.vehicleId?"vehicle":"turret";r.obj=obj;
    r.distance=0;return r;
  }
  // mesmo raio e mesma escolha do prompt: o mais perto utilizável,
  // borda incluída (prompt diz USAR = toque funciona)
  let bestType=null,bestObj=null,bestD=0;
  for(let i=0;i<P.turrets.length;i++){
    const t=P.turrets[i];
    if(!t.active||t.mini||t.occupant||(t.rechargeT||0)>0||
       (t.useT!=null&&t.useT<=0))continue;
    const d=equipmentDistance(f,"turret",t);
    if(d<=TURRET_USE_RADIUS&&(!bestObj||d<bestD)){
      bestType="turret";bestObj=t;bestD=d;
    }
  }
  for(let i=0;i<P.vehicles.length;i++){
    const v=P.vehicles[i];
    if(!v.active||v.occupant||(v.rechargeT||0)>0||
       (v.useT!=null&&v.useT<=0))continue;
    const d=equipmentDistance(f,"vehicle",v);
    if(d<=MECHA_USE_RADIUS&&(!bestObj||d<bestD)){
      bestType="vehicle";bestObj=v;bestD=d;
    }
  }
  if(!bestObj)return null;
  const r=out||{};r.type=bestType;r.obj=bestObj;r.distance=bestD;
  return r;
}
/* Equipamento mais perto dentro do raio real de uso, em qualquer
   estado (livre, em uso, recarregando ou destruído): é o que decide
   se o prompt pequeno aparece. Fora do raio, nada flutua na tela. */
function nearestEquipment(f,out){
  if(!f)return null;
  let bestType=null,bestObj=null,bestD=0,bestR=0;
  for(let i=0;i<P.turrets.length;i++){
    const t=P.turrets[i];if(t.mini)continue;
    const d=equipmentDistance(f,"turret",t);
    if(d<=TURRET_USE_RADIUS&&(!bestObj||d<bestD)){
      bestType="turret";bestObj=t;bestD=d;bestR=TURRET_USE_RADIUS;
    }
  }
  for(let i=0;i<P.vehicles.length;i++){
    const v=P.vehicles[i];
    const d=equipmentDistance(f,"vehicle",v);
    if(d<=MECHA_USE_RADIUS&&(!bestObj||d<bestD)){
      bestType="vehicle";bestObj=v;bestD=d;bestR=MECHA_USE_RADIUS;
    }
  }
  if(!bestObj)return null;
  const r=out||{};
  r.type=bestType;r.obj=bestObj;r.distance=bestD;r.radius=bestR;
  r.inside=true;return r;
}
/* Estado do prompt de uso (função pura, testável): dentro do mecha/
   torreta não há pílula flutuante — só o botão USAR destacado (tecla
   H continua saindo). Perto e livre: "USAR · MECHA/TORRETA". Perto e
   indisponível: estado curto. Longe: invisível. */
const _nearScratch={},_promptScratch={};
function interactPromptState(f,out){
  f=f||player;
  const r=out||{};
  r.visible=false;r.usable=false;r.highlight=false;r.occupied=false;
  r.status=null;r.kind=null;r.label=null;r.type=null;r.obj=null;
  r.distance=0;r.radius=0;
  if(!f||!f.alive)return r;
  if(f.vehicleId||f.turretId){
    r.highlight=true;r.occupied=true;r.status="inside";
    r.kind=f.vehicleId?"mecha":"turret";
    return r;
  }
  const panel=(typeof nearestElevatorPanel==="function")?nearestElevatorPanel(f):null;
  if(panel){
    const st=elevatorCallState(panel.elevator,panel.deckY);
    r.visible=true;r.usable=st==="idle";r.highlight=st!=="idle";
    r.status=st;r.kind="elevator";r.type="elevator";r.obj=panel.elevator;
    r.label=st==="here"?"ELEVADOR AQUI":st==="coming"?"ELEVADOR VINDO":
      st==="queued"?"ELEVADOR NA FILA":"USAR · CHAMAR ELEVADOR";
    r.distance=panel.distance;r.radius=104;r.deckY=panel.deckY;r.panelX=panel.x;return r;
  }
  let near=nearestUsable(f,_nearScratch);
  if(near)near.radius=equipmentRadius(near.type);
  else near=nearestEquipment(f,_nearScratch);
  if(!near)return r;
  const o=near.obj,kind=near.type==="turret"?"turret":"mecha",
    name=kind==="turret"?"TORRETA":"MECHA";
  let status,label,usable=false;
  if(!o.active){
    status="destroyed";
    label=name+(kind==="turret"?" DESTRUÍDA":" DESTRUÍDO")+" · "+Math.max(0,Math.ceil(o.respawnT||0))+"s";
  }else if(o.occupant){
    status="occupied";label=name+" EM USO";
  }else if((o.rechargeT||0)>0||(o.useT!=null&&o.useT<=0)){
    status="recharging";
    label=name+" RECARREGANDO · "+Math.max(0,Math.ceil(o.rechargeT||0))+"s";
  }else{
    status="ready";label="USAR · "+name;usable=true;
  }
  r.visible=true;r.usable=usable;r.highlight=usable;r.occupied=false;
  r.status=status;r.kind=kind;r.label=label;r.type=near.type;r.obj=o;
  r.distance=near.distance;r.radius=near.radius;
  return r;
}
/* Pílula compacta do equipamento ocupado (função pura, testável):
   mesmo padrão do aviso de evento — 184×30 no canto esquerdo, abaixo
   de vida/escudo, empilhada depois de evento/banner sem cobrir o HUD.
   Ícone + nome (ou "VIDA BAIXA") + segundos + barrinha do tempo.
   Substitui os cards grandes de tempo/vida (topo direito e embaixo). */
function equipmentHudY(){
  return 64+(state.event?36:0)
    +((state.banner&&!state.banner.event)?((state.banner.sub?34:24)+8):0);
}
function equipmentHudState(f,out){
  f=f||player;
  if(!f)return null;
  let kind=null,obj=null,maxUse=0;
  if(f.vehicleId){kind="mecha";maxUse=MECHA_USE_TIME;
    for(let i=0;i<P.vehicles.length;i++)
      if(P.vehicles[i].id===f.vehicleId){obj=P.vehicles[i];break;}}
  else if(f.turretId){kind="turret";maxUse=TURRET_USE_TIME;
    for(let i=0;i<P.turrets.length;i++)
      if(P.turrets[i].id===f.turretId&&!P.turrets[i].mini){obj=P.turrets[i];break;}}
  if(!obj)return null;
  const useT=obj.useT==null?maxUse:obj.useT,maxHp=obj.maxHp||(kind==="mecha"?MECHA_HP:TURRET_HP);
  const hpFrac=clamp(obj.hp/maxHp,0,1),urgent=useT<=5,lowHp=hpFrac<=0.35;
  const name=kind==="mecha"?"MECHA":"TORRETA";
  const r=out||{};
  r.kind=kind;r.obj=obj;r.icon=kind==="mecha"?"⬢":"⌖";r.name=name;
  r.title=lowHp?"VIDA BAIXA":name;r.seconds=Math.max(0,Math.ceil(useT));
  r.useT=useT;r.frac=clamp(useT/maxUse,0,1);
  r.hp=Math.max(0,Math.ceil(obj.hp));r.maxHp=maxHp;r.hpFrac=hpFrac;
  r.urgent=urgent;r.lowHp=lowHp;r.x=10;r.y=equipmentHudY();
  r.w=Math.min(184,VW-20);r.h=30;r.corner="top-left";
  return r;
}
const _equipHudScratch={};
function drawEquipmentHud(){
  const s=equipmentHudState(player,_equipHudScratch);
  if(!s)return null;
  const pulse=s.urgent?0.65+0.35*Math.abs(Math.sin(state.time*9)):1;
  const color=s.urgent?"#ff5c5c":s.lowHp?"#ff8a5c":"#ffb35c";
  ctx.save();
  ctx.fillStyle="rgba(10,6,28,0.86)";rr(ctx,s.x,s.y,s.w,s.h,9);ctx.fill();
  ctx.globalAlpha=pulse;ctx.strokeStyle=color;ctx.lineWidth=1.6;
  rr(ctx,s.x,s.y,s.w,s.h,9);ctx.stroke();ctx.globalAlpha=1;
  ctx.fillStyle=s.urgent?"rgba(255,92,92,0.24)":"rgba(255,179,92,0.24)";
  ctx.beginPath();ctx.arc(s.x+15,s.y+14,9.5,0,6.29);ctx.fill();
  ctx.font="11px system-ui,sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff";
  ctx.fillText(s.icon,s.x+15,s.y+18);
  ctx.textAlign="left";ctx.fillStyle=color;
  fitFont((s.urgent?"⚠ ":"")+s.title,s.w-68,900,11.5);
  ctx.fillText((s.urgent?"⚠ ":"")+s.title,s.x+29,s.y+19);
  ctx.textAlign="right";ctx.fillStyle="#fff";
  ctx.font="900 13px system-ui,sans-serif";
  ctx.fillText(s.seconds+"s",s.x+s.w-7,s.y+19);
  const barX=s.x+8,barY=s.y+s.h-5,barW=s.w-16;
  ctx.fillStyle="rgba(0,0,0,0.55)";rr(ctx,barX,barY,barW,3,1.5);ctx.fill();
  if(s.frac>0.01){
    ctx.fillStyle=color;
    rr(ctx,barX+0.5,barY+0.5,(barW-1)*s.frac,2,1);ctx.fill();
  }
  ctx.restore();
  return s;
}
/* Prompt pequeno junto do equipamento (mundo, atrás dos lutadores):
   só dentro do raio real, sem cobrir o personagem. */
function drawInteractPrompt(){
  if(!player||!player.alive||(state.mode!=="playing"&&state.mode!=="paused"))return null;
  const p=interactPromptState(player,_promptScratch);
  if(!p.visible)return null;
  const o=p.obj,x=p.kind==="elevator"?(p.panelX!=null?p.panelX:o.x-58):o.x,y=p.kind==="elevator"?(p.deckY!=null?p.deckY:o.y)-92:p.kind==="mecha"?o.y-140:o.y-158;
  ctx.save();
  ctx.font="900 11px system-ui,sans-serif";ctx.textAlign="center";
  const w=Math.max(96,measureTextCached(ctx,p.label)+24),h=24;
  const color=p.usable?"#51ff8a":"#ff8a5c";
  ctx.fillStyle="rgba(5,3,18,0.82)";rr(ctx,x-w/2,y-h/2,w,h,12);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=1.6;rr(ctx,x-w/2,y-h/2,w,h,12);ctx.stroke();
  ctx.fillStyle=p.usable?"#b7ffc9":"#ffd9c2";
  ctx.fillText(p.label,x,y+4);
  ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(x-6,y+h/2+2);ctx.lineTo(x+6,y+h/2+2);ctx.lineTo(x,y+h/2+9);
  ctx.closePath();ctx.fill();
  ctx.restore();
  _promptScratch.x=x;_promptScratch.y=y;_promptScratch.w=w;
  _promptScratch.h=h;
  return _promptScratch;
}
/* Sai da torreta sem perder arma/munição/durabilidade: a arma pessoal só
   fica guardada (não desenhada) enquanto ocupado e volta ao sair. A carga
   (useT) é da torreta: sair e entrar de novo NÃO zera o tempo. */
function exitTurret(f,t,auto){
  if(!f||!t)return false;
  if(t.occupant===f)t.occupant=null;
  if(f.turretId===t.id)f.turretId=null;
  const dir=f.facing||1;
  f.x=t.x+dir*72;f.y=t.y-32;f.vx=dir*(auto?120:180);f.vy=auto?-120:0;
  if(f.isPlayer)updateCards(true);
  return true;
}
/* Mecha: o piloto senta na cabine e a arma pessoal fica guardada.
   Reaproveita a pose sentada/sem arma da torreta marcando também
   turretId com o id do veículo: é isso que faz o game.js esconder a
   arma, bloquear atirar/recarregar/trocar (tryShoot/startReload/
   selectWeapon) e trocar os cards pessoais pelo card do mecha
   (turretCardHTML delega para mechaCardHTML). A arma/munição/recarga
   do piloto são fotografadas ao entrar, mantidas durante o uso (bot
   troca de arma e timer de recarga do game.js não vazam para dentro)
   e restauradas ao sair. A carga (useT) é do mecha: sair e entrar de
   novo NÃO zera o tempo; só recarrega (25s) depois de esgotada. */
function savePilotWeapon(f){
  const inv=f.inv&&f.inv[f.weapon];
  f._mechaWeapon={id:f.weapon,reloadT:f.reloadT||0,reloadDur:f.reloadDur||0,
    mag:inv?inv.mag:null,reserve:inv?inv.reserve:null,dur:inv?inv.dur:null};
}
function holdPilotWeapon(f){
  const s=f._mechaWeapon;if(!s)return;
  const inv=f.inv&&f.inv[s.id];
  if(inv){f.weapon=s.id;if(s.mag!=null)inv.mag=s.mag;if(s.reserve!=null)inv.reserve=s.reserve;if(s.dur!=null)inv.dur=s.dur;}
  f.reloadT=0;f.reloadDur=0; // recarga congelada, sem barra dentro da cabine
}
function restorePilotWeapon(f){
  const s=f._mechaWeapon;
  holdPilotWeapon(f);
  if(s){f.reloadT=s.reloadT;f.reloadDur=s.reloadDur;}
  f._mechaWeapon=null;
}
function enterMecha(f,v){
  if(!f||!v||!v.active||v.occupant)return false;
  if((v.rechargeT||0)>0||(v.useT!=null&&v.useT<=0)){
    if(f.isPlayer)notice("MECHA RECARREGANDO · "+Math.ceil(v.rechargeT||0)+"s","#ff8a5c",2);
    return false;
  }
  savePilotWeapon(f);
  v.occupant=f;f.vehicleId=v.id;f.turretId=v.id;
  f.x=v.x;f.y=v.y-4;f.vx=v.vx;f.vy=v.vy;f.reloadT=0;f.jumpBufferT=0;f.crouchAmt=0;
  if(f.isPlayer)jumpQueued=false;
  if(v.useT==null)v.useT=MECHA_USE_TIME;
  v.warnSec=Math.ceil(v.useT);v.enterT=0.5;v.exitT=0;v.facing=f.facing||v.facing||1;
  burst(v.x,v.y+34,16,"#ffb35c",240,0.4,3.2);
  if(f.isPlayer)updateCards(true);
  return true;
}
function exitMecha(f,v,auto){
  if(!f||!v)return false;
  if(v.occupant===f)v.occupant=null;
  if(f.vehicleId===v.id)f.vehicleId=null;
  if(f.turretId===v.id)f.turretId=null;
  restorePilotWeapon(f);
  const dir=f.facing||v.facing||1;
  f.x=v.x+dir*80;
  f.y=v.onGround?v.y+10:v.y-12;
  f.vx=dir*(auto?150:210)+(v.vx||0)*0.35;
  f.vy=v.onGround?-170:-210;
  f.jumpBufferT=0;f.jumps=1;f.crouchAmt=0;
  if(auto)f.spawnProtectT=Math.max(f.spawnProtectT||0,0.6);
  if(f.isPlayer){jumpQueued=false;updateCards(true);}
  f._mechaCd=state.time+8; // bot não fica entrando/saindo em ciclo
  v.exitT=0.5;v.enterT=0;
  v.angle=dir>0?0.14:Math.PI-0.14; // canhão descansa apontando para a frente
  burst(f.x,f.y+26,12,"#7df3ff",220,0.35,3);
  return true;
}
function useInteract(f){
  if(!f||!f.alive||state.mode!=="playing")return false;
  const panel=(typeof nearestElevatorPanel==="function")?nearestElevatorPanel(f):null;
  if(panel){
    const ok=callElevator(f,panel.elevator,panel.deckY);
    if(ok&&f.isPlayer){notice("Elevador chamado","#7df3ff",1.6);safeSfx("pickup");}
    return ok;
  }
  const near=nearestUsable(f);if(!near||!near.obj)return false;
  const o=near.obj;
  if(near.type==="turret"){
    // ocupante sentado alto no assento (tronco/cabeça acima do cano, visível);
    // ao sair, pousa em pé sobre a mesma plataforma da base
    if(f.turretId===o.id){exitTurret(f,o,false);}
    else{
      if((o.rechargeT||0)>0||(o.useT!=null&&o.useT<=0)){
        if(f.isPlayer)notice("TORRETA RECARREGANDO · "+Math.ceil(o.rechargeT||0)+"s","#ff8a5c",2);
        return false;
      }
      o.occupant=f;f.turretId=o.id;f.x=o.x;f.y=o.y-54;f.vx=0;f.vy=0;f.reloadT=0;
      if(o.useT==null)o.useT=TURRET_USE_TIME;
      o.warnSec=Math.ceil(o.useT);
      updateCards(true);
    }
  }else{
    if(f.vehicleId===o.id)exitMecha(f,o,false);
    else if(!enterMecha(f,o))return false;
  }
  if(f.isPlayer){
    if(!f.vehicleId&&!f.turretId)notice(near.type==="vehicle"?"SAIU DO MECHA":"SAIU DA TORRETA","#51ff8a",1.6);
    safeSfx("pickup");
  }
  return true;
}
function fireTurret(t,owner,angle){
  if(!t.mini)breakSpawnImmunity(owner); // atirar da torreta encerra a imunidade
  const dmg=t.mini?9:TURRET_DAMAGE;
  // origem na boca real do cano desenhado: pivô em y-68 e boca a 88px
  // (mini em escala 0,58: pivô y-39, boca a ~51px)
  const pivotY=t.y-(t.mini?39:68),len=t.mini?51:88;
  t.recoilT=0.12;t.muzzleT=0.07;
  const mx=t.x+Math.cos(angle)*len,my=pivotY+Math.sin(angle)*len;
  spawnBullet({x:mx,y:my,
    vx:Math.cos(angle)*1120,vy:Math.sin(angle)*1120,r:4,dmg,owner,weapon:"turret",color:t.mini?"#c4b5fd":"#ffd76a",
    life:1.15,grav:0,explosive:false,pierce:false});
  burst(mx,my,5,"#ffd76a",180,0.18,2.6);
}
function updateTurrets(dt){
  for(const t of P.turrets){
    t.recoilT=Math.max(0,(t.recoilT||0)-dt);
    t.muzzleT=Math.max(0,(t.muzzleT||0)-dt);
    if(!t.active){
      t.respawnT-=dt;
      if(t.respawnT<=0&&!t.mini){
        t.active=true;t.hp=t.maxHp;t.x=t.homeX;t.y=t.homeY;
        t.useT=TURRET_USE_TIME;t.rechargeT=0;t.occupant=null;t.warnSec=99;
        burst(t.x,t.y-60,18,"#7df3ff",260,0.4,3);
      }
      continue;
    }
    if(t.mini){
      t.life-=dt;
      if(t.life<=0||!t.owner||!t.owner.alive){t.active=false;continue;}
      t.cd-=dt;
      const target=state.fighters.filter(f=>f.alive&&f!==t.owner&&!isFriendly(t.owner,f))
        .sort((a,b)=>dist(t.x,t.y,a.x,a.y)-dist(t.x,t.y,b.x,b.y))[0];
      if(target&&dist(t.x,t.y,target.x,target.y)<620&&lineOfSight(t.x,t.y-39,target.x,target.y)){
        t.angle=Math.atan2(target.y-(t.y-39),target.x-t.x);
        if(t.cd<=0){fireTurret(t,t.owner,t.angle);t.cd=0.24;}
      }
      continue;
    }
    // recarga da carga: 25s sem poder usar; ao fim, carga cheia de novo
    if((t.rechargeT||0)>0){
      t.rechargeT-=dt;
      if(t.rechargeT<=0){t.rechargeT=0;t.useT=TURRET_USE_TIME;t.warnSec=99;
        addText(t.x,t.y-140,"TORRETA PRONTA","#51ff8a",13);}
      continue;
    }
    if(t.useT==null)t.useT=TURRET_USE_TIME;
    const f=t.occupant;
    if(!f)continue;
    if(!f.alive){t.occupant=null;f.turretId=null;continue;}
    f.x=t.x;f.y=t.y-54;f.vx=0;f.vy=0;
    f.facing=Math.cos(f.aim)>=0?1:-1;
    t.angle=f.aim;t.cd-=dt;
    // a carga é da torreta e só desce com ocupante; sair não zera
    const before=t.useT;
    t.useT=Math.max(0,t.useT-dt);
    if(before>5&&t.useT<=5){
      if(f.isPlayer){safeSfx("alarm");vibrate(40);}
      t.warnSec=5;
    }else if(t.useT<=5&&t.useT>0){
      const sec=Math.ceil(t.useT);
      if(sec<t.warnSec){t.warnSec=sec;
        if(f.isPlayer){safeSfx("alarm");vibrate(18);}}
    }
    if(t.useT<=0){
      const wasPlayer=f.isPlayer;
      exitTurret(f,t,true);
      t.rechargeT=TURRET_RECHARGE_TIME;t.warnSec=99;
      if(wasPlayer){notice("TORRETA RECARREGANDO · 25s","#ff8a5c",2.4);safeSfx("alarm");}
      continue;
    }
    const wants=f.isPlayer?playerFiring()
      :f.remote?!!(f.remoteInput&&f.remoteInput.firing)
      :(f.aiTarget&&f.aiTarget.alive&&(!f.ai||(f.ai.reactT<=0&&f.ai.pauseT<=0))
        &&lineOfSight(t.x,t.y-68,f.aiTarget.x,f.aiTarget.y));
    if(wants&&t.cd<=0){fireTurret(t,f,t.angle);t.cd=TURRET_FIRE_CD;if(f.isPlayer)vibrate(8);}
  }
  P.turrets=P.turrets.filter(t=>!t.mini||t.active);
}
/* Geometria única do braço-canhão: desenho, projétil e clarão nascem
   do mesmo pivô (ombro da frente) e da mesma boca do cano. */
function mechaCannon(v){
  const dir=v.facing||1;
  const pivot={x:v.x+dir*38,y:v.y-30};
  const a=v.angle||0,len=66;
  return {dir,pivot,angle:a,muzzle:{x:pivot.x+Math.cos(a)*len,y:pivot.y+Math.sin(a)*len}};
}
function fireMecha(v,owner){
  breakSpawnImmunity(owner); // atirar do mecha encerra a imunidade
  const c=mechaCannon(v),a=c.angle;
  v.recoilT=0.16;v.muzzleT=0.09;v.cd=MECHA_FIRE_CD;
  spawnBullet({x:c.muzzle.x,y:c.muzzle.y,
    vx:Math.cos(a)*MECHA_SHELL_SPEED,vy:Math.sin(a)*MECHA_SHELL_SPEED,
    r:6,dmg:MECHA_DAMAGE,owner,weapon:"vehicle",color:"#ff8a2a",
    life:1.4,grav:60,explosive:false,pierce:false});
  burst(c.muzzle.x,c.muzzle.y,9,"#ffb35c",300,0.22,3.4);
  v.vx-=Math.cos(a)*26; // recuo empurra o robô de leve
  try{sfxAt("rocket",c.muzzle.x,c.muzzle.y,owner&&owner.isPlayer?0.85:0.6);}catch(e){}
  if(owner&&owner.isPlayer){vibrate(16);shakeFx(2.2);}
}
function updateVehicles(dt){
  for(const v of P.vehicles){
    v.recoilT=Math.max(0,(v.recoilT||0)-dt);
    v.muzzleT=Math.max(0,(v.muzzleT||0)-dt);
    v.enterT=Math.max(0,(v.enterT||0)-dt);
    v.exitT=Math.max(0,(v.exitT||0)-dt);
    v.landT=Math.max(0,(v.landT||0)-dt);
    if(!v.active){
      v.respawnT-=dt;
      if(v.respawnT<=0){
        v.active=true;v.hp=v.maxHp;v.x=v.homeX;v.y=v.homeY;v.vx=0;v.vy=0;
        v.useT=MECHA_USE_TIME;v.rechargeT=0;v.warnSec=99;v.occupant=null;
        burst(v.x,v.y-20,22,"#7df3ff",300,0.45,3.4);
        addText(v.x,v.y-96,"MECHA PRONTO","#51ff8a",13);
      }
      continue;
    }
    // recarga da carga: 25s sem poder entrar; ao fim, carga cheia
    if((v.rechargeT||0)>0){
      v.rechargeT-=dt;
      if(v.rechargeT<=0){v.rechargeT=0;v.useT=MECHA_USE_TIME;v.warnSec=99;
        addText(v.x,v.y-96,"MECHA PRONTO","#51ff8a",13);
        burst(v.x,v.y-24,16,"#51ff8a",260,0.4,3);}
    }
    if(v.useT==null)v.useT=MECHA_USE_TIME;
    let f=v.occupant;
    if(f&&!f.alive){
      v.occupant=null;f.vehicleId=null;if(f.turretId===v.id)f.turretId=null;
      restorePilotWeapon(f);f=null;
    }
    if(f){
      // arma pessoal congelada enquanto pilota (sem atirar/recarregar/trocar)
      holdPilotWeapon(f);f.crouchAmt=0;f.jumps=0;f.takeoffT=0;
      const move=f.isPlayer?playerMoveInput()
        :f.remote?clamp((f.remoteInput&&f.remoteInput.move)||0,-1,1)
        :clamp((f.ai&&f.ai.moveDir)||0,-1,1);
      const targetVx=move*MECHA_MAX_SPEED;
      const accel=v.onGround?MECHA_ACCEL:MECHA_ACCEL*0.55;
      v.vx+=clamp(targetVx-v.vx,-accel*dt,accel*dt);
      // pulo pesado único, sem propulsor: só do chão, consome o buffer
      const wantJump=f.isPlayer?(keys["w"]||keys[" "]||keys["arrowup"]||f.jumpBufferT>0)
        :f.remote?!!f._mechaJump:!!(f.ai&&f.ai.wantJump);
      if(wantJump&&v.onGround){
        v.vy=MECHA_JUMP_VY;v.onGround=false;
        burst(v.x,v.y+42,14,"#cfc6ff",220,0.35,3.4);
        try{sfxAt("land",v.x,v.y+30,f.isPlayer?0.7:0.4);}catch(e){}
        if(f.isPlayer)vibrate(14);
      }
      if(f.isPlayer&&v.onGround)f.jumpBufferT=0;
      f._mechaJump=false;
      v.angle=f.aim;v.facing=Math.cos(f.aim)>=0?1:-1;f.facing=v.facing;
      v.cd-=dt;
      // carga desce só com piloto; aviso nos últimos 5s e saída automática
      const before=v.useT;
      v.useT=Math.max(0,v.useT-dt);
      if(before>MECHA_WARN_TIME&&v.useT<=MECHA_WARN_TIME){
        v.warnSec=MECHA_WARN_TIME;
        if(f.isPlayer){safeSfx("alarm");vibrate(40);}
      }else if(v.useT<=MECHA_WARN_TIME&&v.useT>0){
        const sec=Math.ceil(v.useT);
        if(sec<v.warnSec){v.warnSec=sec;if(f.isPlayer){safeSfx("alarm");vibrate(18);}}
      }
      if(v.useT<=0){
        const wasPlayer=f.isPlayer;
        exitMecha(f,v,true); // saída automática sem dano
        v.rechargeT=MECHA_RECHARGE_TIME;v.warnSec=99;
        if(wasPlayer){notice("MECHA RECARREGANDO · 25s","#ff8a5c",2.4);safeSfx("alarm");}
        f=null;
      }else{
        const c=mechaCannon(v);
        const wants=f.isPlayer?playerFiring()
          :f.remote?!!(f.remoteInput&&f.remoteInput.firing)
          :(f.aiTarget&&f.aiTarget.alive&&(!f.ai||(f.ai.reactT<=0&&f.ai.pauseT<=0))
            &&dist(c.muzzle.x,c.muzzle.y,f.aiTarget.x,f.aiTarget.y)<920
            &&lineOfSight(c.muzzle.x,c.muzzle.y,f.aiTarget.x,f.aiTarget.y));
        if(wants&&v.cd<=0)fireMecha(v,f);
      }
    }else{
      v.vx+=clamp(0-v.vx,-MECHA_ACCEL*dt,MECHA_ACCEL*dt);
      v.cd-=dt;
    }
    const wasGround=v.onGround,prevVy=v.vy,prevBottom=v.y+42;
    const prevTop=v.y-42,prevLeft=v.x-48,prevRight=v.x+48;
    v.vy=Math.min(v.vy+MECHA_GRAVITY*dt,1150);
    v.x+=v.vx*dt;v.y+=v.vy*dt;v.onGround=false;
    solidsEachNear(v.x-52,v.y-42,104,84,s=>{
      if(v.x+48>s.x&&v.x-48<s.x+s.w&&v.y+42>s.y&&v.y-42<s.y+s.h){
        if(v.vy>=0&&prevBottom<=s.y+16){v.y=s.y-42;v.vy=0;v.onGround=true;}
        else if(v.vy<0&&v.y>s.y+s.h-18){v.y=s.y+s.h+42;v.vy=0;}
        else if(v.vx>0){v.x=s.x-48;v.vx=Math.min(v.vx,0);}
        else if(v.vx<0){v.x=s.x+s.w+48;v.vx=Math.max(v.vx,0);}
      }
      return false;
    });
    // mecha também respeita a parte de baixo sólida das plataformas
    if(v.vy<0)for(const pl of allPlatforms()){
      if(pl.ground)continue;
      if(v.x+42>pl.x+3&&v.x-42<pl.x+pl.w-3&&
         prevTop>=pl.y+pl.h-9&&v.y-42<pl.y+pl.h){
        v.y=pl.y+pl.h+42;v.vy=Math.max(v.vy,0);break;
      }
    }
    for(const pl of allPlatforms()){
      if(pl.ground||pl.elevatorBridge)continue; // grade do elevador: sem lateral
      if(!(v.y+42>pl.y+5&&v.y-42<pl.y+pl.h-3))continue;
      if(v.vx>0&&prevRight<=pl.x+7&&v.x+48>pl.x){v.x=pl.x-48;v.vx=Math.min(v.vx,0);}
      else if(v.vx<0&&prevLeft>=pl.x+pl.w-7&&v.x-48<pl.x+pl.w){
        v.x=pl.x+pl.w+48;v.vx=Math.max(v.vx,0);}
    }
    for(const pl of allPlatforms()){
      if(v.vy>=0&&v.x+42>pl.x&&v.x-42<pl.x+pl.w&&prevBottom<=pl.y+14&&v.y+42>=pl.y){
        v.y=pl.y-42;v.vy=0;v.onGround=true;
      }
    }
    v.x=clamp(v.x,60,WORLD.w-60);
    if(v.y>WORLD.h-46){v.y=WORLD.h-46;v.vy=0;v.onGround=true;}
    // fase da passada pela velocidade real: pé plantado não desliza
    if(v.onGround&&Math.abs(v.vx)>8)v.phase=(v.phase||0)+v.vx*dt/20;
    if(v.onGround&&!wasGround&&prevVy>300){
      v.landT=0.22;
      burst(v.x-30,v.y+42,10,"#b9a8ff",200,0.35,3.4);
      burst(v.x+30,v.y+42,10,"#b9a8ff",200,0.35,3.4);
      try{sfxAt("land",v.x,v.y+30,0.8);}catch(e){}
      if(v.occupant&&v.occupant.isPlayer){vibrate(20);shakeFx(2.5);}
    }
    // escapamento: baforadas enquanto pilota/anda
    v.exhaustT-=dt;
    if(v.occupant&&v.exhaustT<=0){
      v.exhaustT=Math.abs(v.vx)>40?0.14:0.34;
      state.particles.push({x:v.x-(v.facing||1)*46,y:v.y-46,vx:-(v.facing||1)*rand(30,70),
        vy:rand(-90,-50),life:rand(0.35,0.6),maxLife:0.6,color:"rgba(180,190,210,0.55)",
        size:rand(3,5.5),grav:-120});
    }
    if(v.occupant){
      const p=v.occupant;
      p.x=v.x;p.y=v.y-4;p.vx=v.vx;p.vy=v.vy;p.onGround=v.onGround;
    }
  }
}
function damageEntity(o,amount,attacker,label){
  if(!o||!o.active)return false;
  const isMecha=o.kind==="mecha"||P.vehicles.includes(o);
  o.hp-=amount;
  burst(o.x,o.y-(isMecha?14:28),10,"#ffb35c",280,0.35,3.4);
  if(o.hp<=0){
    o.active=false;
    o.respawnT=o.mini?0:isMecha?MECHA_RESPAWN_TIME:TURRET_RESPAWN_TIME;
    if(isMecha){o.useT=MECHA_USE_TIME;o.rechargeT=0;o.warnSec=99;o.vx=0;o.enterT=0;o.exitT=0;}
    else if(!o.mini){o.useT=TURRET_USE_TIME;o.rechargeT=0;o.warnSec=99;}
    if(o.occupant){const f=o.occupant;f.turretId=null;f.vehicleId=null;o.occupant=null;
      if(isMecha)restorePilotWeapon(f);
      const dir=f.facing||1;
      f.x=o.x+dir*76;f.y=o.y-(isMecha?64:70);f.vx=dir*260;f.vy=-320;f.jumpBufferT=0;
      if(f.isPlayer)updateCards(true);
      damage(f,28,attacker,"explosion",f.x,f.y);}
    if(typeof spawnFx==="function")spawnFx({kind:"barrelBlast",
      x:o.x,y:o.y-(isMecha?14:28),t:0,dur:0.9,r:isMecha?190:165,
      seed:(o.x*0.31+o.y*0.13)%17});
    burst(o.x,o.y-(isMecha?14:28),40,"#ff8a2a",560,0.8,5);
    addText(o.x,o.y-(isMecha?104:92),(label||"MÁQUINA")+(isMecha?" DESTRUÍDO":" DESTRUÍDA"),"#ff8a5c",14);
    safeSfx("explosion");
  }
  return true;
}
function bulletHitEntity(b){
  for(const t of P.turrets){
    if(!t.active||(t.occupant&&t.occupant===b.owner)||(t.mini&&t.owner===b.owner))continue;
    if(isFriendly(b.owner,t.occupant)||isFriendly(b.owner,t.owner))continue;
    if(Math.abs(b.x-t.x)<(t.mini?36:62)&&b.y>t.y-(t.mini?72:120)&&b.y<t.y+4)
      return damageEntity(t,b.dmg,b.owner,t.mini?"MINITORRETA":"TORRETA");
  }
  for(const v of P.vehicles){
    if(!v.active||v.occupant===b.owner)continue;
    if(v.occupant&&b.owner&&b.owner.team!=null&&b.owner.team===v.occupant.team)continue;
    // caixa cobre casco, pernas e cabine: tiro no piloto bate na blindagem
    if(Math.abs(b.x-v.x)<56&&b.y>v.y-74&&b.y<v.y+44){
      burst(b.x,b.y,7,"#ffd76a",260,0.28,3);
      return damageEntity(v,b.dmg,b.owner,"MECHA");
    }
  }
  for(const d of P.drones){
    if(!d.active||d.owner===b.owner||isFriendly(b.owner,d.owner))continue;
    if(dist(b.x,b.y,d.x,d.y)<28){d.hp-=b.dmg;if(d.hp<=0){d.active=false;burst(d.x,d.y,26,"#7df3ff",380,0.5,4);}return true;}
  }
  return false;
}
function explosionHit(x,y,owner,radius,dmg){
  // explosão de aliado não destrói torreta/mecha ocupado por aliado
  for(const t of P.turrets)
    if(t.active&&!isFriendly(owner,t.occupant)&&!isFriendly(owner,t.owner)&&
       dist(x,y,t.x,t.y-54)<radius+58)damageEntity(t,dmg,owner,"TORRETA");
  for(const v of P.vehicles)
    if(v.active&&v.occupant!==owner&&!isFriendly(owner,v.occupant)&&
       dist(x,y,v.x,v.y-14)<radius+56)damageEntity(v,dmg,owner,"MECHA");
}
function updatePlayerFeature(dt){
  const f=player;
  if(f.vehicleId){
    // pilotando: corpo não anda/atira/pula sozinho (updatePlayer para
    // aqui), mas a mira continua livre para o braço-canhão
    if(touch.aimJoy.active&&touch.aimJoy.mag>0.18){
      f.aim=touch.aimJoy.angle;f.facing=Math.cos(f.aim)>=0?1:-1;
    }else if(aim.active)updateAimFromScreen(aim.x,aim.y);
    else if(mouse.seen&&!touch.using)updateAimFromScreen(mouse.x,mouse.y);
    jumpQueued=false; // buffer de pulo é do mecha, não vaza para a saída
    return true;
  }
  if(f.turretId){
    f.vx=0;f.vy=0;
    return true;
  }
  return false;
}

/* ---------- sequência de abates ---------- */
function streakReward(f){
  if(f.streak===3){
    f.shield=Math.min(150,f.shield+65);f.armorT=Math.max(f.armorT,8);
    if(f.isPlayer)notice("Sequência 3 · ARMADURA TEMPORÁRIA","#51ff8a",3.4);
  }else if(f.streak===5){
    P.drones.push({x:f.x,y:f.y-120,vx:0,vy:0,hp:120,active:true,owner:f,cd:0.5,life:22,phase:rand(0,6)});
    if(f.isPlayer)notice("Sequência 5 · DRONE DE APOIO","#7df3ff",3.4);
  }else if(f.streak===7){
    // privado.10: humano recebe e equipa a Lança lendária (recompensa,
    // com animação/cooldown de troca); bot sem pose de rail recebe a
    // preferida lendária sem trocar — mão nunca mostra outra arma.
    if(isHumanFighter(f)||botWeaponAllowed(f,"rail")){
      giveWeapon(f,"rail","legendary");
      if(f.weapon!=="rail")selectWeapon(f,"rail");
      if(f.weapon!=="rail"){f.weapon="rail";f.swapAnimT=0.22;f.reloadT=0;f.reloadDur=0;}
    }else{
      const pref=(f.personality&&f.personality.weaponPref)||["rifle"];
      giveWeapon(f,pref[0],"legendary");
    }
    updateCards(true);
    if(f.isPlayer)notice("Sequência 7 · ÍON LENDÁRIO","#ffd76a",3.6);
  }else if(f.streak===9){
    P.strikes.push({owner:f,t:1.1,x:f.x,y:f.y});
    if(f.isPlayer)notice("Sequência 9 · BOMBARDEIO ORBITAL","#ff8a5c",3.6);
  }
}
function beforeKill(victim,attacker,weaponId){
  victim.streak=0;
  if(victim.vehicleId||victim.turretId){
    for(const o of [...P.turrets,...P.vehicles])if(o.occupant===victim)o.occupant=null;
    victim.vehicleId=null;victim.turretId=null;
    restorePilotWeapon(victim);
  }
  if(P.missionState&&victim.isBoss)P.missionState.bossDefeated=true;
}
function afterKill(victim,attacker,weaponId){
  attacker.streak=(attacker.streak||0)+1;
  attacker.bestStreak=Math.max(attacker.bestStreak||0,attacker.streak);
  if(attacker.rageT>0)attacker.hp=Math.min(attacker.maxHp,attacker.hp+18);
  if(attacker.isPlayer){
    P.profile.weaponKills[weaponId]=(P.profile.weaponKills[weaponId]||0)+1;
    if(attacker.streak>=2)notice("Sequência de "+attacker.streak+" abates","#ffd76a",2.2);
  }
  streakReward(attacker);
  if(P.missionState&&attacker.isPlayer)P.missionState.kills++;
}
function updateStreakEntities(dt){
  for(const d of P.drones){
    if(!d.active)continue;
    d.life-=dt;if(d.life<=0||!d.owner.alive){d.active=false;continue;}
    d.phase+=dt*3;
    const tx=d.owner.x+Math.cos(d.phase)*76,ty=d.owner.y-118+Math.sin(d.phase*1.7)*14;
    d.x=lerp(d.x,tx,Math.min(1,dt*4));d.y=lerp(d.y,ty,Math.min(1,dt*4));d.cd-=dt;
    const target=state.fighters.filter(f=>f.alive&&f!==d.owner&&!isFriendly(d.owner,f))
      .sort((a,b)=>dist(d.x,d.y,a.x,a.y)-dist(d.x,d.y,b.x,b.y))[0];
    if(target&&dist(d.x,d.y,target.x,target.y)<620&&lineOfSight(d.x,d.y,target.x,target.y)&&d.cd<=0){
      const a=Math.atan2(target.y-d.y,target.x-d.x);
      spawnBullet({x:d.x,y:d.y+8,vx:Math.cos(a)*980,vy:Math.sin(a)*980,r:3.5,dmg:11,owner:d.owner,
        weapon:"drone",color:"#7df3ff",life:1,grav:0,explosive:false,pierce:false});
      d.cd=0.34;
    }
  }
  P.drones=P.drones.filter(d=>d.active);
  for(const s of P.strikes){
    s.t-=dt;
    const target=state.fighters.filter(f=>f.alive&&f!==s.owner&&!isFriendly(s.owner,f))
      .sort((a,b)=>b.kills-a.kills)[0];
    if(target){s.x=target.x;s.y=target.y;}
    if(s.t<=0&&!s.done){
      s.done=true;
      for(let i=-2;i<=2;i++){
        const x=s.x+i*92,y=s.y;
        burst(x,y,34,"#ff8a2a",620,0.8,5);
        for(const f of state.fighters)if(f.alive&&f!==s.owner&&!isFriendly(s.owner,f)&&dist(x,y,f.x,f.y)<145)
          damage(f,72,s.owner,"orbital",f.x,f.y);
        explosionHit(x,y,s.owner,145,72);
      }
      safeSfx("explosion");shakeFx(10);
    }
  }
  P.strikes=P.strikes.filter(s=>!s.done);
}

/* ---------- chefes e campanha ---------- */
function bossDef(id){
  const raw=CAMPAIGN.bosses[id]||FALLBACK_BOSSES[id]||FALLBACK_BOSSES.warRobot;
  const name=raw.name||raw.nome||id;
  const character=raw.character||raw.personagem||(String(id).includes("mut")||String(id).includes("colosso")?"mutante":
    String(id).includes("comand")||String(id).includes("vorian")?"ciborgue":"robo");
  return {
    id,name,title:raw.title||raw.titulo||"Chefe",character,
    hp:Number(raw.hp||raw.health||raw.vida||(raw.hpMultiplier?raw.hpMultiplier*105:1400)),shield:Number(raw.shield||raw.escudo||180),
    weapon:raw.weapon||raw.arma||(character==="mutante"?"shotgun":character==="ciborgue"?"rail":"heavy"),
    scale:Math.min(1.85,Number(raw.scale||raw.escala||1.65)),color:raw.color||raw.cor||(character==="mutante"?"#a3e635":character==="ciborgue"?"#ff5c5c":"#ffb020"),
    weak:typeof raw.weak==="string"?raw.weak:(raw.weakness&&(raw.weakness.label||raw.weakness.description))||(raw.weakPoint&&(raw.weakPoint.name||raw.weakPoint.description))||raw.pontoFraco||"núcleo exposto",
    raw,
  };
}
function makeBoss(id){
  const def=bossDef(id);
  const look=Object.assign({},Object.assign({},DEFAULT_CUSTOM),{character:def.character,skin:"base",
    primary:def.color,detail:"#1f2937",lights:"#ffd76a",visor:"#ff2d55",pattern:"sem",emblem:def.character==="ciborgue"?"estrela":"circulo"});
  const b=makeFighter({name:def.name,type:"boss",look},state.fighters.length);
  b.isBoss=true;b.bossKind=id;b.bossDef=def;b.bossPhase=1;b.featureScale=def.scale;
  b.hpMax=def.hp;b.hp=def.hp;b.maxShield=Math.max(100,def.shield);b.shield=def.shield;
  b.w=54;b.h=104;b.team=1;b.ai.skill=1.02;b.speedMul=0.82;b.bossAttackT=2.2;b.bossSummonT=12;
  b.inv={pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity,dur:100,rarity:"rare"}};
  giveWeapon(b,def.weapon,"legendary");b.weapon=def.weapon;
  b.abilityCd=4;
  return b;
}
function bossPhaseFor(b){
  const frac=b.hp/b.hpMax;
  return frac>0.66?1:frac>0.33?2:3;
}
function bossActions(b,target,distT,los,dt){
  const phase=bossPhaseFor(b);
  if(phase!==b.bossPhase){
    b.bossPhase=phase;
    notice("⚠ "+b.name+" entrou na fase "+phase,b.bossDef.color,3.4);
    burst(b.x,b.y,54,b.bossDef.color,620,0.8,5);shakeFx(8);safeSfx("explosion");
    if(phase===3){b.speedMul=1.02;b.shield=Math.min(b.maxShield,b.shield+90);}
  }
  b.bossAttackT-=dt;b.bossSummonT-=dt;
  if(target&&los&&b.bossAttackT<=0){
    const kind=b.bossDef.character;
    if(kind==="robo"){
      for(let i=-2;i<=2;i++){
        const a=Math.atan2(target.y-b.y,target.x-b.x)+i*0.11;
        spawnBullet({x:b.x,y:b.y-34,vx:Math.cos(a)*760,vy:Math.sin(a)*760,r:7,dmg:24,owner:b,
          weapon:"rocket",color:"#ffb020",life:2,grav:120,explosive:true,pierce:false});
      }
      addText(b.x,b.y-105,"SALVA DE MÍSSEIS","#ffb020",14);
    }else if(kind==="mutante"){
      if(distT<330){
        for(const v of state.fighters)if(v!==b&&v.alive&&!isFriendly(b,v)&&dist(b.x,b.y,v.x,v.y)<330){
          damage(v,34,b,"ability",v.x,v.y);v.vx+=(v.x>=b.x?1:-1)*620;v.vy=Math.min(v.vy,-360);
        }
        spawnFx({x:b.x,y:b.y,t:0,dur:0.55,type:"ring",color:"#a3e635",r:330});
        addText(b.x,b.y-105,"ONDA SÍSMICA","#a3e635",14);shakeFx(9);
      }else{b.vx+=(target.x>b.x?1:-1)*760;b.vy=-880;addText(b.x,b.y-105,"SALTO PREDATÓRIO","#a3e635",14);}
    }else{
      P.strikes.push({owner:b,t:1.15,x:target.x,y:target.y});
      spawnMiniTurret(b,b.x+(target.x>b.x?-90:90),b.y+48,14);
      addText(b.x,b.y-105,"BOMBARDEIO + TORRETA","#ff5c5c",14);
    }
    b.bossAttackT=phase===3?3.4:phase===2?4.4:5.4;
  }
  if(b.bossSummonT<=0&&state.fighters.filter(f=>f.alive&&!f.isPlayer&&!f.isBoss).length<5){
    const look=Object.assign({},Object.assign({},DEFAULT_CUSTOM),{character:"robo",primary:"#374151",accent:b.bossDef.color});
    const drone=makeFighter({name:"Drone "+Math.floor(rand(10,99)),type:"robot",look},state.fighters.length);
    drone.team=b.team;drone.hpMax=65;drone.hp=65;drone.featureScale=0.78;drone.speedMul=1.12;
    drone.x=b.x+rand(-180,180);drone.y=b.y-160;drone.spawnProtectT=0.5;
    state.fighters.push(drone);
    addText(b.x,b.y-122,"REFORÇOS CHAMADOS",b.bossDef.color,13);
    b.bossSummonT=16;
  }
}
function adjustDamage(victim,amount,attacker,weaponId,hitX,hitY){
  // piloto dentro do mecha: explosão/espada/habilidade batem na
  // blindagem, não no corpo (tiro direto já é interceptado em
  // bulletHitEntity). Queda do mundo (999) continua matando o piloto.
  if(victim.vehicleId&&amount<900){
    const v=P.vehicles.find(x=>x.id===victim.vehicleId);
    if(v&&v.active){damageEntity(v,amount,attacker,"MECHA");return 0;}
  }
  if(victim.invisibleT>0&&attacker&&attacker!==victim)amount=Math.round(amount*0.65);
  if(hasBuff(victim,"armor"))amount=Math.round(amount*0.65);
  if(victim.armorT>0)amount=Math.round(amount*0.62);
  if(victim.isBoss&&hitY!=null){
    const weakY=victim.y-28*(victim.featureScale||1);
    if(Math.abs(hitY-weakY)<24&&Math.abs((hitX||victim.x)-victim.x)<30){
      amount=Math.round(amount*1.65);
      addText(victim.x,victim.y-118,"PONTO FRACO!","#ffd76a",15);
      burst(hitX,hitY,16,"#ffd76a",360,0.4,4);
    }
  }
  return amount;
}
function afterPickup(f,p){if(f.isPlayer)P.pickupsCollected++;}
function startMission(side,m){
  P.missionStarting=true;
  P.mission={side,id:m.id,data:m};
  P.missionState={kills:0,startedAt:performance.now(),bossDefeated:false,finished:false,panelsAtStart:P.panelsActivated,pickupsAtStart:P.pickupsCollected,defendSeconds:0,escortPoints:0,escort:null,escortTarget:0,duringShown:false};
  P.originalCustom=Object.assign({},settings.custom);
  // personagem da missão é temporário (humano/ninja base = masculino) e o
  // visual do jogador — gênero e loadout inclusos — volta no fim da missão
  if(m.playerCharacter){
    settings.custom=sanitizeCustom(Object.assign({},settings.custom,{gender:"m",bodyType:"m",character:m.playerCharacter,skin:"base"}));
  }
  if(side==="enemy"){
    settings.custom=sanitizeCustom(Object.assign({},settings.custom,{gender:"m",bodyType:"m",character:m.playerCharacter||"ninja",skin:"base",primary:"#1f2937",detail:"#4c1d95",lights:"#ff5c5c",visor:"#ff5c5c"}));
  }
  startGame(m.map,m.mode);
  P.missionStarting=false;
  if(P.missionState){
    state.timeLeft=m.duration;
    const diff=clamp(m.difficulty||1,0.65,1.45);
    for(const f of state.fighters)if(!f.isPlayer){f.ai.skill=clamp(f.ai.skill*diff,0.55,1.12);f.dmgMul=clamp(diff,0.8,1.25);}
    if(m.boss){
      const boss=makeBoss(m.boss);
      const spot=pick(SPAWNS.filter(s=>dist(s.x,s.y,player.x,player.y)>620))||pick(SPAWNS);
      boss.x=spot.x;boss.y=spot.y-30;boss.spawnProtectT=1;
      state.fighters.push(boss);
      notice("⚠ CHEFE: "+boss.name+" · ponto fraco: "+boss.bossDef.weak,boss.bossDef.color,4.5);
    }
    notice("Objetivo: "+objectiveLabel(m),"#ffd76a",4);
  }
}
function missionProgress(out){
  const m=P.mission&&P.mission.data,ms=P.missionState;
  if(!m||!ms)return null;
  const o=m.objective;let value=0;
  if(o.type==="kills")value=ms.kills;
  else if(o.type==="boss")value=ms.bossDefeated?1:0;
  else if(o.type==="survive")value=Math.floor(state.time||0);
  else if(o.type==="waves")value=Math.max(0,(state.wave?state.wave.n:1)-1);
  else if(o.type==="team")value=state.teamScore[0]||0;
  else if(o.type==="escort")value=ms.escortPoints||0;
  else if(o.type==="core")value=state.teamScore[0]||0;
  else if(o.type==="defend")value=Math.floor(ms.defendSeconds||0);
  else if(o.type==="collect")value=P.pickupsCollected-ms.pickupsAtStart;
  else if(o.type==="panels")value=P.panelsActivated-ms.panelsAtStart;
  else if(o.type==="score"||o.type==="win")value=player?player.kills:0;
  const r=out||{};
  r.value=value;r.target=o.target;r.label=objectiveLabel(m);
  r.done=value>=o.target;return r;
}
function finishMission(success,reason){
  const m=P.mission&&P.mission.data,side=P.mission&&P.mission.side,ms=P.missionState;
  if(!m||!ms||ms.finished)return;
  ms.finished=true;
  const prog=P.profile.campaign[side],idx=CAMPAIGN.campaigns[side].missions.indexOf(m);
  let xp=success?m.xp:Math.round(m.xp*0.25);
  if(success){
    const first=!prog.completed[m.id];
    prog.completed[m.id]=true;
    prog.best[m.id]=Math.max(prog.best[m.id]||0,player?player.kills:0);
    prog.unlocked=Math.max(prog.unlocked,Math.min(CAMPAIGN.campaigns[side].missions.length,idx+2));
    if(side==="main"&&CAMPAIGN.campaigns.main.missions.every(x=>prog.completed[x.id])){
      P.profile.campaign.enemy.unlocked=Math.max(1,P.profile.campaign.enemy.unlocked);
      notice("Campanha pelo lado inimigo liberada!","#ff5c5c",4.5);
    }
    if(!first)xp=Math.round(xp*0.45);
  }
  recordMatch(success,"Missão: "+m.title,xp);
  if(P.originalCustom){settings.custom=P.originalCustom;P.originalCustom=null;save();}
  const lines=success?m.dialogueAfter:[{speaker:"Capitã Lume",text:"Recue, recupere o fôlego e tente outra rota. A missão continua aberta."}];
  showDialogue({kicker:success?"MISSÃO CONCLUÍDA":"MISSÃO NÃO CONCLUÍDA",title:m.title,lines,
    extra:"<b>"+esc(reason||objectiveLabel(m))+"</b><br>Abates: "+(player?player.kills:0)+" · Mortes: "+(player?player.deaths:0)+" · Recompensa: +"+xp+" XP",
    primary:success?"CONTINUAR CAMPANHA":"TENTAR NOVAMENTE",secondary:"MENU PRINCIPAL",
    onPrimary:()=>{P.mission=null;P.missionState=null;if(success)openCampaign();else showMissionBriefing(side,m);},
    onSecondary:()=>{P.mission=null;P.missionState=null;goMenu();}});
}
function checkMission(dt){
  if(!P.mission||!P.missionState||P.missionState.finished||state.mode!=="playing")return;
  const ms=P.missionState,m=P.mission.data;
  if(m.objective.type==="defend"&&player&&player.alive&&state.defendZone&&
     Math.hypot(player.x-state.defendZone.x,player.y-state.defendZone.y)<state.defendZone.r)ms.defendSeconds+=dt;
  if(m.objective.type==="escort"){
    if(!ms.escort){
      ms.escort={x:player.x+90,y:player.y-70,vx:0,vy:0};
      ms.escortTarget=1;
    }
    const e=ms.escort,route=[0.18,0.38,0.62,0.84].map(fr=>({x:WORLD.w*fr,y:WORLD.h*0.42}));
    const target=route[Math.min(route.length-1,ms.escortTarget-1)];
    const dx=target.x-e.x,dy=target.y-e.y,d=Math.hypot(dx,dy)||1;
    const nearPlayer=player&&Math.hypot(player.x-e.x,player.y-e.y)<430;
    if(nearPlayer&&d>42){e.vx=dx/d*150;e.vy=dy/d*110;}
    else{e.vx*=0.9;e.vy*=0.9;}
    e.x+=e.vx*dt;e.y+=e.vy*dt;
    if(d<58&&nearPlayer){ms.escortPoints=ms.escortTarget;ms.escortTarget++;
      notice("Sonda chegou ao ponto "+ms.escortPoints+"/"+m.objective.target,"#7df3ff",2.6);}
  }
  const prog0=missionProgress();
  if(!ms.duringShown&&prog0&&prog0.value>=prog0.target/2&&m.dialogueDuring&&m.dialogueDuring.length){
    ms.duringShown=true;const line=m.dialogueDuring[0];
    notice((line.speaker?line.speaker+": ":"")+(line.text||""),"#c4b5fd",4.5);
  }
  const prog=missionProgress();
  if(prog&&prog.done){finishMission(true,"Objetivo concluído: "+prog.label);return;}
  if(state.timeLeft<=0){
    const m=P.mission.data;
    if(m.objective.type==="survive"||m.objective.type==="waves")finishMission(true,"Você sobreviveu até o fim.");
    else finishMission(false,"O tempo acabou antes do objetivo.");
  }
}

/* ---------- perfil / fim de partida ---------- */
function recordMatch(won,label,xpOverride){
  if(P.recordedMatchId===P.matchId)return 0;
  P.recordedMatchId=P.matchId;
  const p=P.profile;
  p.matches++;if(won)p.wins++;
  p.kills+=player?player.kills:0;p.deaths+=player?player.deaths:0;
  p.bestStreak=Math.max(p.bestStreak,player?player.bestStreak||0:0);
  const mapId=currentMap&&currentMap.id,modeId=state.matchMode;
  if(mapId){
    const r=p.mapRecords[mapId]||{kills:0,won:false,matches:0};
    r.kills=Math.max(r.kills,player?player.kills:0);r.won=r.won||!!won;r.matches++;p.mapRecords[mapId]=r;
  }
  if(modeId){
    const r=p.modeRecords[modeId]||{matches:0,wins:0,kills:0};
    r.matches++;if(won)r.wins++;r.kills+=player?player.kills:0;p.modeRecords[modeId]=r;
  }
  const xp=xpOverride!=null?xpOverride:Math.round(70+(player?player.kills*14:0)+(won?90:25)+(player?(player.bestStreak||0)*8:0));
  p.history.unshift({at:Date.now(),label:label||((currentMap?currentMap.name:"Partida")+" · "+modeById(modeId).name),
    map:mapId,mode:modeId,kills:player?player.kills:0,deaths:player?player.deaths:0,won:!!won,xp});
  p.history=p.history.slice(0,30);
  addXp(xp,won?"vitória":"partida");
  persistProfile();
  return xp;
}
function onStartGame(mapId,modeId){
  P.matchId++;P.recordedMatchId=-1;P.matchStartedAt=performance.now();
  P.pickupsCollected=0;P.panelsActivated=0;
  if(!P.missionStarting){P.mission=null;P.missionState=null;}
  setupPrivateWorld(currentMap);
  for(const f of state.fighters){f.streak=0;f.bestStreak=0;f.buffs={};}
  if(P.lan.role==="host"&&P.lan.connected)setupLanMatch();
}
function onEndMatch(won){
  if(P.lan.role==="host"&&P.lan.connected)
    sendLan({type:"end",won,winnerTeam:state.winnerTeam,teamScore:state.teamScore,
      wave:state.wave,relation:lanRelation()});
  if(P.mission&&P.missionState&&!P.missionState.finished){
    const prog=missionProgress();
    finishMission(!!(prog&&prog.done),prog?prog.label:"Fim da missão");
  }else if(!P.mission){
    recordMatch(won);
  }
}
function trackPanels(){
  for(const it of state.interactives){
    if(it.kind!=="panel")continue;
    const was=it._privateCd||0;
    if(was<=0&&it.cd>0&&player&&Math.abs(player.x-it.x)<90&&Math.abs(player.y-(it.y-40))<110)P.panelsActivated++;
    it._privateCd=it.cd||0;
  }
}

/* ---------- desenho das novidades ---------- */
function drawBuffPickup(p){
  const b=BUFFS[p.buff]||BUFFS.damage;
  if(typeof drawPickupPedestal==="function")
    drawPickupPedestal(p.x,p.y,b.color);
  ctx.save();ctx.translate(p.x,p.y);
  ctx.fillStyle="rgba(8,10,28,0.92)";ctx.strokeStyle=b.color;ctx.lineWidth=2.5;
  rr(ctx,-32,-34,64,62,14);ctx.fill();ctx.stroke();
  ctx.fillStyle=b.color;ctx.font="900 25px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.fillText(b.icon,0,-12);
  ctx.font="900 9px system-ui";ctx.fillStyle="#fff";ctx.fillText(b.label,0,14);
  ctx.restore();
}
/* Sem card grande de tempo/vida embaixo: dentro do mecha/torreta os
   cards pessoais somem e quem informa é a pílula compacta do canto
   esquerdo (equipmentHudState). Mantido vazio p/ updateCards. */
function mechaCardHTML(){return "";}
function turretCardHTML(){return "";}
/* part: "full" (vetor original completo) ou parte assável do privado.3
   ("body"|"head"|"barrel"|"wreck"). Nas partes, rótulo/vida/fumaça/
   faísca/clarão/anel de aviso NÃO entram — são overlay primitivo
   dinâmico (ver _equipmentSequence), então a chave da parte não tem
   tempo, timer, nome nem distância do jogador. */
function drawTurretVector(t,part,angleOverride){
  part=part||"full";
  if(!t.active){
    if(part!=="full"&&part!=="wreck")return;
    if(t.mini)return;
    // Destroço reconhecível (privado.8): a MESMA torreta quebrada —
    // base hexagonal rachada, anel torto, pedestal partido, cabeça
    // tombada com o sensor apagado, cano caído ao lado, caixa MUN
    // virada com munição espalhada e cabos rompidos. Nada de monte.
    const poly=(pts,fill,stroke,lw)=>{ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw||2.2;ctx.lineJoin="round";ctx.stroke();}};
    const bolt=(x,y,r)=>{ctx.fillStyle="#dbeafe";ctx.beginPath();ctx.arc(x,y,r||2.2,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(10,7,22,.65)";ctx.lineWidth=1;ctx.stroke();};
    ctx.save();ctx.translate(t.x,t.y);ctx.lineJoin="round";ctx.lineCap="round";
    ctx.fillStyle="rgba(0,0,0,0.42)";ctx.beginPath();ctx.ellipse(0,4,76,9,0,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(10,6,4,0.4)";ctx.beginPath();ctx.ellipse(-6,2,52,6,0,0,6.29);ctx.fill();
    // cano pesado caído na frente, levemente torto, freio de boca visível
    ctx.save();ctx.translate(18,-7);ctx.rotate(0.10);
    ctx.fillStyle="#1f2937";ctx.strokeStyle="#dbeafe";ctx.lineWidth=2;
    rr(ctx,-34,-7,76,14,7);ctx.fill();ctx.stroke();
    ctx.fillStyle="#475569";rr(ctx,-28,-10,32,20,6);ctx.fill();ctx.stroke();
    ctx.strokeStyle="#0b1020";ctx.lineWidth=3;
    for(let x=-22;x<=0;x+=6){ctx.beginPath();ctx.moveTo(x,-10);ctx.lineTo(x,10);ctx.stroke();}
    ctx.fillStyle="#111827";rr(ctx,24,-11,22,22,5);ctx.fill();
    ctx.strokeStyle="#dbeafe";ctx.lineWidth=1.8;rr(ctx,24,-11,22,22,5);ctx.stroke();
    ctx.fillStyle="#020617";rr(ctx,30,-6,5,12,2);ctx.fill();rr(ctx,38,-6,5,12,2);ctx.fill();
    ctx.fillStyle="#3a3548";ctx.beginPath();ctx.arc(46,0,4,0,6.29);ctx.fill();
    ctx.restore();
    // base hexagonal rachada em duas metades desalinhadas
    poly([[-64,2],[-52,-14],[-6,-16],[-12,2]],"#1c2942","#ff8a5c",2.6);
    poly([[-2,-15],[48,-13],[62,2],[4,3]],"#223354","#ff8a5c",2.6);
    poly([[-52,-14],[-42,-23],[-8,-24],[-6,-16]],"#2b3d5f","rgba(219,234,254,.5)",1.7);
    poly([[2,-23],[40,-22],[48,-13],[-2,-15]],"#31466e","rgba(219,234,254,.5)",1.7);
    ctx.strokeStyle="rgba(5,3,10,.9)";ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(-8,-24);ctx.lineTo(-3,-14);ctx.lineTo(-10,-4);ctx.stroke();
    for(const x of[-48,-28,28,48])bolt(x,-6,2.3);
    // faixa de aviso rasgada
    ctx.save();ctx.beginPath();ctx.rect(-58,-4,116,5);ctx.clip();
    for(let x=-62;x<62;x+=16){
      if(x>-14&&x<6)continue;
      ctx.fillStyle=((x/16)%2===0)?"#f59e0b":"#111827";
      ctx.beginPath();ctx.moveTo(x,1);ctx.lineTo(x+8,-4);ctx.lineTo(x+16,-4);ctx.lineTo(x+8,1);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    // anel giratório torto + pedestal partido inclinado
    ctx.save();ctx.translate(-4,-25);ctx.rotate(-0.07);
    ctx.fillStyle="#0f172a";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.2;
    ctx.beginPath();ctx.ellipse(0,0,46,10,0,0,6.29);ctx.fill();ctx.stroke();
    ctx.strokeStyle="rgba(219,234,254,.7)";ctx.lineWidth=2;
    for(let i=0;i<12;i++){if(i===5||i===6)continue;
      const x=-40+i*7;ctx.beginPath();ctx.moveTo(x,-6);ctx.lineTo(x+3,5);ctx.stroke();}
    ctx.restore();
    poly([[-30,-24],[-24,-48],[-2,-52],[4,-26]],"#33466b","#ffb35c",2.4);
    poly([[8,-26],[16,-44],[30,-40],[28,-24]],"#263856","#ffb35c",2.2);
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=4.5;
    ctx.beginPath();ctx.moveTo(-24,-27);ctx.lineTo(-17,-46);ctx.stroke();
    ctx.strokeStyle="#64748b";ctx.lineWidth=2.2;
    ctx.beginPath();ctx.moveTo(-24,-27);ctx.lineTo(-17,-46);ctx.stroke();
    bolt(-16,-38);bolt(18,-33);
    // cabeça blindada tombada de lado sobre o pedestal quebrado
    ctx.save();ctx.translate(-16,-58);ctx.rotate(-0.38);
    poly([[-26,-14],[14,-18],[30,-2],[22,16],[-18,18],[-32,2]],"#2b3d5f","#ffb35c",2.6);
    poly([[-19,-11],[10,-14],[21,-2],[13,11],[-14,12],[-24,1]],"#3b527a","rgba(219,234,254,.45)",1.6);
    ctx.fillStyle="#0b1020";ctx.strokeStyle="#5b7186";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(12,-2,7,0,6.29);ctx.fill();ctx.stroke();
    ctx.strokeStyle="rgba(219,234,254,.8)";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(7,-7);ctx.lineTo(13,-1);ctx.lineTo(9,4);ctx.stroke();
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-22,-12);ctx.lineTo(-34,-24);ctx.stroke();
    ctx.fillStyle="#3a3548";ctx.beginPath();ctx.arc(-35,-25,4,0,6.29);ctx.fill();
    bolt(-14,10);bolt(16,9);
    ctx.restore();
    // blindagem lateral caída + assento/encosto torto atrás
    poly([[34,-8],[62,-16],[70,-2],[44,4]],"#263856","#ffb35c",2.3);
    ctx.save();ctx.translate(-52,-30);ctx.rotate(0.22);
    ctx.fillStyle="#17233d";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.4;
    rr(ctx,-10,-26,20,42,9);ctx.fill();ctx.stroke();
    ctx.fillStyle="#243656";rr(ctx,-7,-22,14,22,6);ctx.fill();
    ctx.restore();
    // caixa de munição virada com cartuchos espalhados
    ctx.save();ctx.translate(56,-18);ctx.rotate(0.5);
    ctx.fillStyle="#3f2d16";ctx.strokeStyle="#ffd76a";ctx.lineWidth=2.2;
    rr(ctx,-14,-14,28,28,5);ctx.fill();ctx.stroke();
    ctx.fillStyle="#ffd76a";ctx.font="900 8px system-ui";ctx.textAlign="center";
    ctx.fillText("MUN",0,3);ctx.restore();
    ctx.fillStyle="#ffd76a";
    for(const q of[[38,-3],[46,-1],[70,-4],[76,-2]]){
      ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(0.7);
      ctx.fillRect(-1.6,-5,3.2,8);ctx.restore();
    }
    // cabos rompidos e destroços pequenos
    ctx.strokeStyle="#0b1020";ctx.lineWidth=3.6;
    ctx.beginPath();ctx.moveTo(-8,-48);ctx.quadraticCurveTo(14,-34,30,-38);ctx.stroke();
    ctx.strokeStyle="#7df3ff";ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(-8,-48);ctx.quadraticCurveTo(14,-34,30,-38);ctx.stroke();
    ctx.fillStyle="#475569";
    for(const q of[[-72,-2],[-66,-6],[72,-8],[80,-3],[-38,-3]]){
      ctx.beginPath();ctx.moveTo(q[0]-5,q[1]+3);ctx.lineTo(q[0],q[1]-4);
      ctx.lineTo(q[0]+6,q[1]+3);ctx.closePath();ctx.fill();
    }
    if(part==="full"){
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;
    for(let i=0;i<4;i++){const a=state.time*6+i*1.9;ctx.beginPath();ctx.moveTo(-14,-58);ctx.lineTo(-14+Math.cos(a)*16,-58+Math.sin(a)*10);ctx.stroke();}
    for(let i=0;i<4;i++){const ph=(state.time*.5+i*.25)%1;
      ctx.fillStyle="rgba(35,35,48,"+(0.45*(1-ph))+")";
      ctx.beginPath();ctx.arc(-18+i*8+Math.sin(state.time*2+i)*4,-72-ph*44,8+ph*14,0,Math.PI*2);ctx.fill();}
    const nearDestroyed=player&&equipmentDistance(player,"turret",t)<=TURRET_USE_RADIUS;
    const label=nearDestroyed?"TORRETA DESTRUÍDA · "+Math.max(0,Math.ceil(t.respawnT||0))+"s":"TORRETA";
    ctx.font="900 11px system-ui";ctx.textAlign="center";
    const tw=Math.max(150,measureTextCached(ctx,label)+20);
    ctx.fillStyle="rgba(5,3,18,.8)";rr(ctx,-tw/2,-128,tw,20,10);ctx.fill();
    ctx.strokeStyle="#ff8a5c";ctx.lineWidth=1.8;rr(ctx,-tw/2,-128,tw,20,10);ctx.stroke();
    ctx.fillStyle="#ffb35c";ctx.fillText(label,0,-114);
    }
    ctx.restore();
    return;
  }
  // PRÉVIA aprovado: torreta militar/futurista de verdade. t.y = topo da
  // plataforma; base hexagonal, anel giratório, pedestal hidráulico,
  // blindagem, assento/encosto, console com alavancas, cabeça blindada e
  // cano pesado com freio de boca. Ocupante fica visível e sem arma pessoal.
  const mini=!!t.mini, s=mini?0.58:1;
  const dir=t.occupant?(t.occupant.facing||1):(Math.cos(t.angle||0)>=0?1:-1);
  const frac=Math.max(0,Math.min(1,t.hp/(t.maxHp||260)));
  const useT=t.useT==null?20:t.useT, rechargeT=t.rechargeT||0;
  const warning=!mini&&t.occupant&&useT<=5;
  const blink=Math.sin(state.time*11)>0;
  const accent=warning?(blink?"#ff5c5c":"#ffd76a"):(mini?"#c4b5fd":"#ffb35c");
  const status=rechargeT>0?"#ff8a5c":warning?"#ff5c5c":t.occupant?"#51ff8a":"#7df3ff";
  const poly=(pts,fill,stroke,lw)=>{ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw||2.2;ctx.lineJoin="round";ctx.stroke();}};
  const bolt=(x,y,r)=>{ctx.fillStyle="#dbeafe";ctx.beginPath();ctx.arc(x,y,r||2.2,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(10,7,22,.65)";ctx.lineWidth=1;ctx.stroke();};
  ctx.save();ctx.translate(t.x,t.y);ctx.scale(s,s);
  if(part==="full"||part==="body"){
  ctx.fillStyle="rgba(0,0,0,0.38)";ctx.beginPath();ctx.ellipse(0,3,66,8,0,0,Math.PI*2);ctx.fill();

  // encosto + assento atrás do ocupante (ele é desenhado depois, por cima)
  if(!mini){
    const bx=-dir*39;
    ctx.fillStyle="#17233d";ctx.strokeStyle=accent;ctx.lineWidth=2.6;
    rr(ctx,bx-11,-112,22,66,10);ctx.fill();ctx.stroke();
    ctx.fillStyle="#243656";rr(ctx,bx-8,-108,16,34,7);ctx.fill();
    ctx.fillStyle="#0f172a";rr(ctx,bx-9,-88,18,7,3);ctx.fill();rr(ctx,bx-9,-72,18,7,3);ctx.fill();
    ctx.fillStyle="#1e2b47";ctx.strokeStyle=accent;rr(ctx,-38,-52,76,13,6);ctx.fill();ctx.stroke();
    ctx.fillStyle="#31466e";rr(ctx,-34,-50,68,5,3);ctx.fill();
    // apoio dos pés
    ctx.strokeStyle="#94a3b8";ctx.lineWidth=4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(dir*8,-38);ctx.lineTo(dir*24,-29);ctx.moveTo(dir*30,-38);ctx.lineTo(dir*38,-29);ctx.stroke();
    ctx.fillStyle="#111827";ctx.strokeStyle=accent;ctx.lineWidth=2;
    rr(ctx,dir>0?8:-46,-31,38,7,3);ctx.fill();ctx.stroke();
  }

  // base hexagonal + placa inferior com parafusos e faixa de aviso
  poly([[-62,0],[-50,-15],[50,-15],[62,0],[48,3],[-48,3]],"#1c2942",accent,2.6);
  poly([[-52,-14],[-42,-24],[42,-24],[52,-14]],"#2b3d5f","rgba(219,234,254,.55)",1.8);
  for(const x of[-48,-28,28,48])bolt(x,-7,2.4);
  ctx.save();ctx.beginPath();ctx.rect(-58,-5,116,5);ctx.clip();
  for(let x=-62;x<62;x+=16){ctx.fillStyle=((x/16)%2===0)?"#f59e0b":"#111827";ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+8,-5);ctx.lineTo(x+16,-5);ctx.lineTo(x+8,0);ctx.closePath();ctx.fill();}
  ctx.restore();

  // anel giratório dentado
  ctx.fillStyle="#0f172a";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.2;
  ctx.beginPath();ctx.ellipse(0,-25,48,10,0,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle="rgba(219,234,254,.75)";ctx.lineWidth=2;
  for(let i=0;i<13;i++){const x=-42+i*7;ctx.beginPath();ctx.moveTo(x,-31);ctx.lineTo(x+3,-20);ctx.stroke();}
  ctx.fillStyle=status;ctx.beginPath();ctx.ellipse(0,-25,34,6,0,0,Math.PI*2);ctx.globalAlpha=.28;ctx.fill();ctx.globalAlpha=1;

  // pedestal hidráulico central
  poly([[-27,-24],[-19,-52],[19,-52],[27,-24]],"#33466b",accent,2.4);
  poly([[-19,-52],[-12,-64],[12,-64],[19,-52]],"#1e2b47","rgba(219,234,254,.6)",1.8);
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=5;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-24,-27);ctx.lineTo(-15,-49);ctx.moveTo(24,-27);ctx.lineTo(15,-49);ctx.stroke();
  ctx.strokeStyle="#64748b";ctx.lineWidth=2.4;
  ctx.beginPath();ctx.moveTo(-24,-27);ctx.lineTo(-15,-49);ctx.moveTo(24,-27);ctx.lineTo(15,-49);ctx.stroke();
  bolt(-17,-43);bolt(17,-43);bolt(0,-34,2.6);

  // blindagens laterais inclinadas (frente e trás), sem esconder o ocupante
  poly([[dir*18,-25],[dir*52,-25],[dir*58,-48],[dir*34,-66],[dir*18,-58]],"#263856",accent,2.5);
  poly([[-dir*18,-25],[-dir*52,-25],[-dir*56,-46],[-dir*34,-62],[-dir*18,-56]],"#1d2c49",accent,2.5);
  ctx.strokeStyle="rgba(255,179,92,.9)";ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(dir*24,-34);ctx.lineTo(dir*50,-34);ctx.moveTo(-dir*24,-34);ctx.lineTo(-dir*48,-34);ctx.stroke();
  bolt(dir*43,-43);bolt(-dir*42,-42);bolt(dir*29,-55);bolt(-dir*28,-53);

  // caixa de munição atrás + cabos até a cabeça
  if(!mini){
    const ax=-dir*55;
    ctx.fillStyle="#3f2d16";ctx.strokeStyle="#ffd76a";ctx.lineWidth=2.2;
    rr(ctx,ax-14,-62,28,34,5);ctx.fill();ctx.stroke();
    ctx.fillStyle="#6b4a1f";rr(ctx,ax-11,-59,22,8,3);ctx.fill();
    ctx.fillStyle="#ffd76a";ctx.font="900 8px system-ui";ctx.textAlign="center";ctx.fillText("MUN",ax,-40);
    ctx.strokeStyle="#0b1020";ctx.lineWidth=4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(ax+dir*10,-58);ctx.quadraticCurveTo(-dir*24,-78,-dir*8,-70);ctx.stroke();
    ctx.strokeStyle="#7df3ff";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(ax+dir*10,-58);ctx.quadraticCurveTo(-dir*24,-78,-dir*8,-70);ctx.stroke();
  }

  // console de comando + duas alavancas onde as mãos do ocupante encostam
  if(!mini){
    poly([[dir*16,-42],[dir*50,-42],[dir*55,-62],[dir*28,-70],[dir*16,-60]],"#14213c",accent,2.4);
    ctx.save();ctx.translate(dir*36,-59);ctx.rotate(dir*-0.16);
    ctx.fillStyle="#06202b";ctx.strokeStyle="#7df3ff";ctx.lineWidth=1.8;rr(ctx,-13,-8,26,15,3);ctx.fill();ctx.stroke();
    ctx.strokeStyle=warning?"#ff5c5c":"#51ff8a";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-9,3);ctx.lineTo(-3,-3);ctx.lineTo(2,1);ctx.lineTo(9,-5);ctx.stroke();ctx.restore();
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=4;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(dir*12,-44);ctx.lineTo(dir*16.4,-58.4);ctx.moveTo(dir*29,-44);ctx.lineTo(dir*33.8,-49.2);ctx.stroke();
    ctx.fillStyle="#111827";ctx.strokeStyle=accent;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(dir*16.4,-58.4,5,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(dir*33.8,-49.2,5.4,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle=status;ctx.beginPath();ctx.arc(dir*16.4,-58.4,2,0,Math.PI*2);ctx.arc(dir*33.8,-49.2,2,0,Math.PI*2);ctx.fill();
  }

  if(part==="body"&&frac<0.45){
    ctx.strokeStyle="rgba(5,3,10,.88)";ctx.lineWidth=2;ctx.beginPath();
    ctx.moveTo(dir*38,-62);ctx.lineTo(dir*30,-48);ctx.lineTo(dir*42,-34);ctx.stroke();
  }
  } // fim body
  // cabeça blindada + cano pesado (recuo e clarão ao atirar)
  const pivotY=-68, recoil=part==="full"&&((t.recoilT||0)>0)?Math.min(1,t.recoilT/0.12)*8:0;
  if(part==="full"||part==="barrel"){
  ctx.save();ctx.translate(0,pivotY);
  ctx.rotate(angleOverride!=null?angleOverride:(t.angle||0));ctx.translate(-recoil,0);
  // cano com aletas de resfriamento e freio de boca
  ctx.fillStyle="#1f2937";ctx.strokeStyle="#dbeafe";ctx.lineWidth=2;
  rr(ctx,8,-8,76,16,7);ctx.fill();ctx.stroke();
  ctx.fillStyle="#475569";rr(ctx,14,-11,34,22,6);ctx.fill();ctx.stroke();
  ctx.strokeStyle="#0b1020";ctx.lineWidth=3;
  for(let x=20;x<=44;x+=6){ctx.beginPath();ctx.moveTo(x,-11);ctx.lineTo(x,11);ctx.stroke();}
  ctx.fillStyle="#111827";rr(ctx,66,-12,22,24,5);ctx.fill();ctx.stroke();
  ctx.fillStyle="#020617";rr(ctx,72,-7,5,14,2);ctx.fill();rr(ctx,80,-7,5,14,2);ctx.fill();
  ctx.fillStyle="#ffd76a";ctx.beginPath();ctx.arc(88,0,4.6,0,Math.PI*2);ctx.fill();
  if(part==="full"&&(t.muzzleT||0)>0){
    const fl=30+Math.sin(state.time*95)*7;
    ctx.fillStyle="rgba(255,138,42,.78)";ctx.beginPath();ctx.arc(94,0,13,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(255,224,140,.98)";ctx.beginPath();ctx.moveTo(88,-11);ctx.lineTo(88+fl,0);ctx.lineTo(88,11);ctx.lineTo(96,0);ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff";ctx.beginPath();ctx.moveTo(90,-4);ctx.lineTo(88+fl*.62,0);ctx.lineTo(90,4);ctx.closePath();ctx.fill();
  }
  ctx.restore();
  } // fim barrel
  if(part==="full"||part==="head"){
  // carcaça da cabeça sobre a culatra, sensor e farol
  poly([[-24,-84],[16,-88],[30,-72],[22,-54],[-18,-52],[-30,-68]],"#2b3d5f",accent,2.6);
  poly([[-18,-82],[12,-85],[22,-73],[14,-60],[-14,-59],[-23,-70]],"#3b527a","rgba(219,234,254,.45)",1.6);
  ctx.fillStyle="#0b1020";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(dir*13,-72,7,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle=status;ctx.beginPath();ctx.arc(dir*13,-72,3.4,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-dir*24,-82);ctx.lineTo(-dir*31,-100);ctx.stroke();
  ctx.fillStyle=status;ctx.beginPath();ctx.arc(-dir*31,-102,4.4,0,Math.PI*2);ctx.fill();
  if(part==="full"&&(warning||rechargeT>0)){ctx.strokeStyle=status;ctx.globalAlpha=.35+.3*Math.abs(Math.sin(state.time*8));ctx.lineWidth=3;ctx.beginPath();ctx.arc(-dir*31,-102,10+3*Math.sin(state.time*8),0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}
  bolt(-16,-60);bolt(18,-61);
  if(part==="head"&&frac<0.72){
    ctx.strokeStyle="rgba(5,3,10,.88)";ctx.lineWidth=2;ctx.beginPath();
    ctx.moveTo(-8,-84);ctx.lineTo(2,-72);ctx.lineTo(-4,-58);ctx.stroke();
  }
  } // fim head

  // dano progressivo: rachaduras, faíscas e fumaça (full; nas partes
  // as rachaduras entram na parte e fumaça/faísca viram overlay)
  if(part==="full"&&frac<0.72){
    ctx.strokeStyle="rgba(5,3,10,.88)";ctx.lineWidth=2;ctx.beginPath();
    ctx.moveTo(-8,-84);ctx.lineTo(2,-72);ctx.lineTo(-4,-58);
    if(frac<0.45){ctx.moveTo(dir*38,-62);ctx.lineTo(dir*30,-48);ctx.lineTo(dir*42,-34);}
    ctx.stroke();
  }
  if(part==="full"&&frac<0.48){
    for(let i=0;i<4;i++){
      const ph=(state.time*.55+i*.23)%1, sx=-8+i*7+Math.sin(state.time*2+i)*4, sy=-88-ph*42;
      ctx.fillStyle="rgba(40,40,52,"+(0.42*(1-ph))+")";
      ctx.beginPath();ctx.arc(sx,sy,7+ph*13,0,Math.PI*2);ctx.fill();
    }
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;ctx.lineCap="round";
    for(let i=0;i<5;i++){const a=state.time*7+i*1.7;ctx.beginPath();ctx.moveTo(4,-66);ctx.lineTo(4+Math.cos(a)*15,-66+Math.sin(a)*11);ctx.stroke();}
  }

  // rótulo + vida + tempo/recarga (full; overlay nas partes)
  if(part==="full"){
  const nearTurret=player&&equipmentDistance(player,"turret",t)<=TURRET_USE_RADIUS;
  const label=mini?"MINITORRETA":rechargeT>0?(nearTurret?"TORRETA RECARREGANDO "+Math.ceil(rechargeT)+"s":"TORRETA"):t.occupant&&!t.occupant.isPlayer?"TORRETA · "+(t.occupant.name||"EM USO"):"TORRETA";
  const labelY=t.occupant&&!mini?-132:-122;
  ctx.font="900 11px system-ui";ctx.textAlign="center";
  const tw=Math.max(104,measureTextCached(ctx,label)+20);
  ctx.fillStyle="rgba(5,3,18,.78)";rr(ctx,-tw/2,labelY-14,tw,20,10);ctx.fill();
  ctx.strokeStyle=accent;ctx.lineWidth=1.8;rr(ctx,-tw/2,labelY-14,tw,20,10);ctx.stroke();
  ctx.fillStyle=warning?"#ffb35c":"#fff";ctx.fillText(label,0,labelY);
  ctx.fillStyle="rgba(0,0,0,.68)";rr(ctx,-52,labelY+9,104,8,4);ctx.fill();
  ctx.fillStyle=frac>0.4?"#51ff8a":"#ff5c5c";rr(ctx,-51,labelY+10,102*frac,6,3);ctx.fill();
  }
  ctx.restore();
}
/* Pose de uma perna do mecha (função pura, testável/prévia): fase vem
   da velocidade real (updateVehicles), pé plantado não desliza e o pé
   em balanço levanta. i=0 perna de trás (escura), i=1 da frente. */
function mechaLegPose(v,i,out){
  const dir=v.facing||1,phase=v.phase||0;
  const hip=out?out.hip:{x:0,y:0};hip.x=i?9:-9;hip.y=10;
  const amp=v.onGround?clamp(Math.abs(v.vx||0)/170,0,1):0;
  const foot=out?out.foot:{x:0,y:0};
  if(!v.onGround){
    // no ar: pernas recolhidas, prontas para o pouso pesado
    foot.x=i?16:-18;foot.y=i?34:29;
  }else{
    const ph=phase+i*Math.PI;
    const swingX=hip.x+Math.sin(ph)*21;
    const idleX=i?21:-21;
    const lift=13*Math.pow(Math.max(0,Math.cos(ph)*Math.sign(v.vx||1)),1.1)*amp;
    foot.x=lerp(idleX,swingX,amp);foot.y=42-lift;
  }
  // joelho por IK de dois ossos, sempre dobrando para a frente
  const L1=25,L2=25;
  let dx=foot.x-hip.x,dy=(foot.y-6)-hip.y;
  let d=Math.hypot(dx,dy)||1;
  const maxD=L1+L2-1.5;
  if(d>maxD){dx*=maxD/d;dy*=maxD/d;d=maxD;}
  const a=(L1*L1-L2*L2+d*d)/(2*d),h=Math.sqrt(Math.max(0,L1*L1-a*a));
  const mx=hip.x+dx*a/d,my=hip.y+dy*a/d;
  const knee=out?out.knee:{x:0,y:0};
  knee.x=mx+dir*h*Math.abs(dy)/d;knee.y=my-h*Math.abs(dx)/d*0.35;
  const ankle=out?out.ankle:{x:0,y:0};
  ankle.x=hip.x+dx;ankle.y=hip.y+dy;
  if(out){out.amp=amp;return out;}
  return {hip,knee,ankle,foot,amp};
}
/* part: "full" ou parte assável ("hull"|"barrel"|"plate"|"wreck").
   Pernas/garra/para-brisa/capota são overlay primitivo (fase, balanço
   e abertura contínuos sem bake); rótulo/vida/fumaça/faísca/fogo/
   clarão/anel idem. Casco assado sem bob/lean — viram transform da
   parte na hora de desenhar. */
function drawVehicleVector(v,part,angleOverride){
  part=part||"full";
  const dir=v.facing||1;
  const poly=(pts,fill,stroke,lw)=>{ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw||2.2;ctx.lineJoin="round";ctx.stroke();}};
  const bolt=(x,y,r)=>{ctx.fillStyle="#dbeafe";ctx.beginPath();ctx.arc(x,y,r||2.2,0,Math.PI*2);ctx.fill();ctx.strokeStyle="rgba(10,7,22,.65)";ctx.lineWidth=1;ctx.stroke();};
  const labelBar=(label,labelY,accent,frac,timeFrac,timeColor)=>{
    ctx.font="900 11px system-ui";ctx.textAlign="center";
    const tw=Math.max(112,measureTextCached(ctx,label)+20);
    ctx.fillStyle="rgba(5,3,18,.78)";rr(ctx,-tw/2,labelY-14,tw,20,10);ctx.fill();
    ctx.strokeStyle=accent;ctx.lineWidth=1.8;rr(ctx,-tw/2,labelY-14,tw,20,10);ctx.stroke();
    ctx.fillStyle="#fff";ctx.fillText(label,0,labelY);
    ctx.fillStyle="rgba(0,0,0,.68)";rr(ctx,-52,labelY+9,104,8,4);ctx.fill();
    ctx.fillStyle=frac>0.4?"#51ff8a":"#ff5c5c";rr(ctx,-51,labelY+10,102*Math.max(0,Math.min(1,frac)),6,3);ctx.fill();
    if(timeFrac!=null){
      ctx.fillStyle="rgba(0,0,0,.68)";rr(ctx,-52,labelY+19,104,7,3.5);ctx.fill();
      ctx.fillStyle=timeColor;rr(ctx,-51,labelY+20,102*Math.max(0,Math.min(1,timeFrac)),5,2.5);ctx.fill();
    }
  };
  ctx.save();ctx.translate(v.x,v.y);
  if(!v.active){
    if(part!=="full"&&part!=="wreck"){ctx.restore();return;}
    // Destroço reconhecível (privado.8): o MESMO mecha tombado —
    // cabine aberta esmagada e inclinada, encosto, placa "01", mochila
    // com escapamentos, perna dobrada embaixo, outra perna/pé soltos
    // ao lado, braço-canhão caído na frente e garra retorcida.
    ctx.lineJoin="round";ctx.lineCap="round";
    ctx.fillStyle="rgba(0,0,0,0.42)";ctx.beginPath();ctx.ellipse(0,46,84,10,0,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(10,6,4,0.4)";ctx.beginPath();ctx.ellipse(-4,43,58,7,0,0,6.29);ctx.fill();
    // perna solta à direita: canela + pé mecânico deitado
    ctx.strokeStyle="#1a2436";ctx.lineWidth=13;
    ctx.beginPath();ctx.moveTo(44,30);ctx.lineTo(72,40);ctx.stroke();
    ctx.strokeStyle="#c85a16";ctx.lineWidth=9;
    ctx.beginPath();ctx.moveTo(44,30);ctx.lineTo(72,40);ctx.stroke();
    ctx.fillStyle="#263856";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.2;
    ctx.beginPath();ctx.arc(44,30,8,0,6.29);ctx.fill();ctx.stroke();bolt(44,30,2.4);
    poly([[66,44],[70,34],[88,34],[96,42],[96,46]],"#2b3d5f","#ffb35c",2.2);
    bolt(86,40,1.8);
    // braço-canhão caído na frente (ombro, cano, freio de boca)
    ctx.save();ctx.translate(34,30);ctx.rotate(0.16);
    poly([[-16,-13],[12,-15],[18,0],[6,13],[-14,11]],"#e86a17","#ffb35c",2.5);
    ctx.fillStyle="#0b1020";ctx.strokeStyle="#5b7186";ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(4,-5,5.4,0,6.29);ctx.fill();ctx.stroke();
    ctx.fillStyle="#1f2937";ctx.strokeStyle="#dbeafe";ctx.lineWidth=2;
    rr(ctx,14,-6,52,12,6);ctx.fill();ctx.stroke();
    ctx.fillStyle="#475569";rr(ctx,20,-9,28,18,6);ctx.fill();ctx.stroke();
    ctx.strokeStyle="#0b1020";ctx.lineWidth=3;
    for(let x=26;x<=44;x+=6){ctx.beginPath();ctx.moveTo(x,-9);ctx.lineTo(x,9);ctx.stroke();}
    ctx.fillStyle="#111827";rr(ctx,52,-10,16,20,5);ctx.fill();
    ctx.strokeStyle="#dbeafe";ctx.lineWidth=1.7;rr(ctx,52,-10,16,20,5);ctx.stroke();
    ctx.fillStyle="#020617";rr(ctx,57,-5,4,10,2);ctx.fill();rr(ctx,63,-5,4,10,2);ctx.fill();
    ctx.restore();
    // garra retorcida à esquerda
    ctx.strokeStyle="#263856";ctx.lineWidth=10;
    ctx.beginPath();ctx.moveTo(-38,6);ctx.lineTo(-62,24);ctx.stroke();
    ctx.strokeStyle="#8a4515";ctx.lineWidth=7;
    ctx.beginPath();ctx.moveTo(-62,24);ctx.lineTo(-70,40);ctx.stroke();
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3.4;
    for(const s of[-1,0,1]){
      ctx.beginPath();ctx.moveTo(-70,40);
      ctx.lineTo(-70+s*8,50-Math.abs(s)*3);ctx.stroke();
    }
    // perna dobrada embaixo do casco
    ctx.strokeStyle="#1a2436";ctx.lineWidth=14;
    ctx.beginPath();ctx.moveTo(-16,16);ctx.lineTo(-34,36);ctx.lineTo(-12,44);ctx.stroke();
    ctx.strokeStyle="#7a3c14";ctx.lineWidth=10;
    ctx.beginPath();ctx.moveTo(-16,16);ctx.lineTo(-34,36);ctx.lineTo(-12,44);ctx.stroke();
    ctx.fillStyle="#263856";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.2;
    ctx.beginPath();ctx.arc(-34,36,8,0,6.29);ctx.fill();ctx.stroke();bolt(-34,36,2.4);
    poly([[-24,46],[-20,38],[2,38],[10,44],[10,47]],"#1c2942","#ffb35c",2.1);
    // casco/cabine tombados (inclinação de queda)
    ctx.save();ctx.translate(-4,8);ctx.rotate(-0.13);
    // mochila com escapamentos e caixa MUN
    poly([[-54,-30],[-36,-38],[-32,6],[-52,12]],"#1d2c49","#ffb35c",2.4);
    ctx.fillStyle="#0f172a";ctx.strokeStyle="#94a3b8";ctx.lineWidth=2;
    for(const ey of[-28,-16]){rr(ctx,-60,ey,14,8,3);ctx.fill();ctx.stroke();}
    ctx.fillStyle="#3f2d16";ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;
    rr(ctx,-52,-6,24,19,4);ctx.fill();ctx.stroke();
    ctx.fillStyle="#ffd76a";ctx.font="900 8px system-ui";ctx.textAlign="center";
    ctx.fillText("MUN",-40,6);
    // antena entortada, farol apagado
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-44,-36);ctx.lineTo(-58,-58);ctx.lineTo(-50,-66);ctx.stroke();
    ctx.fillStyle="#3a3548";ctx.beginPath();ctx.arc(-50,-67,4.2,0,6.29);ctx.fill();
    // quadril blindado rachado + faixa de aviso
    poly([[-38,0],[38,0],[31,21],[-31,21]],"#263856","#ffb35c",2.6);
    poly([[-31,2],[31,2],[27,12],[-27,12]],"#c85a16","rgba(219,234,254,.5)",1.6);
    ctx.strokeStyle="rgba(5,3,10,.9)";ctx.lineWidth=2.3;
    ctx.beginPath();ctx.moveTo(-6,1);ctx.lineTo(2,10);ctx.lineTo(-4,20);ctx.stroke();
    bolt(-24,7);bolt(24,7);
    // encosto alto torto + assento esmagado (cabine aberta reconhecível)
    ctx.save();ctx.translate(-34,-24);ctx.rotate(0.18);
    ctx.fillStyle="#17233d";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.6;
    rr(ctx,-10,-30,20,58,10);ctx.fill();ctx.stroke();
    ctx.fillStyle="#243656";rr(ctx,-7,-26,14,28,7);ctx.fill();
    ctx.fillStyle="#0f172a";rr(ctx,-8,-8,16,7,3);ctx.fill();rr(ctx,-8,8,16,7,3);ctx.fill();
    ctx.restore();
    ctx.fillStyle="#1e2b47";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.4;
    rr(ctx,-34,-4,70,13,6);ctx.fill();ctx.stroke();
    // blindagens laterais amassadas + placa 01
    poly([[16,-6],[48,-6],[52,13],[22,17]],"#c85a16","#ffb35c",2.5);
    poly([[-16,-6],[-44,-6],[-46,13],[-20,17]],"#8a4515","#ffb35c",2.5);
    ctx.fillStyle="#ffd76a";ctx.font="900 11px system-ui";ctx.textAlign="center";
    ctx.fillText("01",36,9);
    bolt(24,1);bolt(-28,1);
    // painel quebrado com tela rachada
    poly([[20,-18],[46,-14],[48,2],[24,4]],"#14213c","#ffb35c",2.3);
    ctx.fillStyle="#06202b";ctx.strokeStyle="#5b7186";ctx.lineWidth=1.7;
    rr(ctx,27,-13,17,11,3);ctx.fill();ctx.stroke();
    ctx.strokeStyle="rgba(219,234,254,.85)";ctx.lineWidth=1.4;
    ctx.beginPath();ctx.moveTo(29,-11);ctx.lineTo(35,-6);ctx.lineTo(31,-3);ctx.stroke();
    // para-brisa estilhaçado caído sobre a cabine
    poly([[34,-38],[52,-14],[52,0],[38,-6]],"rgba(125,243,255,0.16)","#7df3ff",2);
    ctx.strokeStyle="rgba(255,255,255,0.65)";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(40,-32);ctx.lineTo(46,-16);ctx.lineTo(40,-8);ctx.stroke();
    ctx.restore();
    // cabos e destroços pequenos
    ctx.strokeStyle="#0b1020";ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(-30,-18);ctx.quadraticCurveTo(2,2,30,24);ctx.stroke();
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=1.8;ctx.setLineDash([4,5]);
    ctx.beginPath();ctx.moveTo(-30,-18);ctx.quadraticCurveTo(2,2,30,24);ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle="#475569";
    for(const q of[[-86,42],[-78,36],[88,48],[-52,46],[58,48]]){
      ctx.beginPath();ctx.moveTo(q[0]-6,q[1]+4);ctx.lineTo(q[0],q[1]-5);
      ctx.lineTo(q[0]+7,q[1]+4);ctx.closePath();ctx.fill();
    }
    if(part==="full"){
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;
    for(let i=0;i<5;i++){const a=state.time*7+i*1.6;ctx.beginPath();ctx.moveTo(-6,-24);ctx.lineTo(-6+Math.cos(a)*17,-24+Math.sin(a)*11);ctx.stroke();}
    for(let i=0;i<5;i++){const ph=(state.time*.5+i*.21)%1;
      ctx.fillStyle="rgba(35,35,48,"+(0.45*(1-ph))+")";
      ctx.beginPath();ctx.arc(-16+i*9+Math.sin(state.time*2+i)*4,-42-ph*48,8+ph*15,0,Math.PI*2);ctx.fill();}
    const nearWreck=player&&equipmentDistance(player,"vehicle",v)<=MECHA_USE_RADIUS;
    labelBar(nearWreck?"MECHA DESTRUÍDO · "+Math.max(0,Math.ceil(v.respawnT||0))+"s":"MECHA",-112,"#ff8a5c",0,null,"#ff8a5c");
    }
    ctx.restore();
    return;
  }
  const frac=Math.max(0,Math.min(1,v.hp/(v.maxHp||MECHA_HP)));
  const useT=v.useT==null?MECHA_USE_TIME:v.useT,rechargeT=v.rechargeT||0;
  const warning=!!v.occupant&&useT<=MECHA_WARN_TIME;
  const blink=Math.sin(state.time*11)>0;
  const accent=warning?(blink?"#ff5c5c":"#ffd76a"):"#ffb35c";
  const status=rechargeT>0?"#ff8a5c":warning?"#ff5c5c":v.occupant?"#51ff8a":"#7df3ff";
  const amp=v.onGround?clamp(Math.abs(v.vx||0)/170,0,1):0;
  const bob=v.onGround?-Math.abs(Math.sin(v.phase||0))*2.4*amp
    +((v.landT||0)>0?Math.sin(clamp(v.landT/0.22,0,1)*Math.PI)*4.5:0)
    :clamp((v.vy||0)*0.004,-2,3);
  const lean=clamp((v.vx||0)*0.00032,-0.055,0.055);
  const open=clamp(Math.max(v.enterT||0,v.exitT||0)/0.5,0,1); // capota abrindo/fechando
  if(part==="full"){
  ctx.fillStyle="rgba(0,0,0,0.38)";
  ctx.beginPath();ctx.ellipse(0,45,v.onGround?68:54,9,0,0,Math.PI*2);ctx.fill();
  }

  const drawLeg=(i,inHull)=>{
    // perna da frente é desenhada sobre o casco inclinado, mas o pé
    // compensa o balanço para continuar plantado no chão
    if(inHull){ctx.save();ctx.translate(0,-bob);}
    const p=mechaLegPose(v,i),dark=i===0;
    const armor=dark?"#7a3c14":"#c85a16",plate=dark?"#5b2d10":"#e86a17",joint=dark?"#1a2436":"#263856";
    // coxa blindada (quadril -> joelho) e canela (joelho -> tornozelo)
    ctx.lineCap="round";
    ctx.strokeStyle=joint;ctx.lineWidth=15;
    ctx.beginPath();ctx.moveTo(p.hip.x,p.hip.y+bob);ctx.lineTo(p.knee.x,p.knee.y+bob*0.5);ctx.stroke();
    ctx.strokeStyle=armor;ctx.lineWidth=11;
    ctx.beginPath();ctx.moveTo(p.hip.x,p.hip.y+bob);ctx.lineTo(p.knee.x,p.knee.y+bob*0.5);ctx.stroke();
    ctx.strokeStyle=joint;ctx.lineWidth=12;
    ctx.beginPath();ctx.moveTo(p.knee.x,p.knee.y+bob*0.5);ctx.lineTo(p.ankle.x,p.ankle.y);ctx.stroke();
    ctx.strokeStyle=plate;ctx.lineWidth=8;
    ctx.beginPath();ctx.moveTo(p.knee.x,p.knee.y+bob*0.5);ctx.lineTo(p.ankle.x,p.ankle.y);ctx.stroke();
    // pistão hidráulico atrás da canela
    ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.moveTo(p.knee.x-dir*7,p.knee.y+4+bob*0.5);ctx.lineTo(p.ankle.x-dir*6,p.ankle.y-2);ctx.stroke();
    // articulações com anel e parafuso central
    for(const j of[p.hip,p.knee]){
      const jy=j===p.hip?j.y+bob:j.y+bob*0.5;
      ctx.fillStyle=joint;ctx.strokeStyle=accent;ctx.lineWidth=2.2;
      ctx.beginPath();ctx.arc(j.x,jy,j===p.hip?9:8,0,Math.PI*2);ctx.fill();ctx.stroke();
      bolt(j.x,jy,2.6);
    }
    // pé mecânico: sola plantada no chão, bico para a frente
    const fx=p.foot.x,fy=p.foot.y;
    poly([[fx-dir*11,fy],[fx-dir*9,fy-7],[fx+dir*7,fy-8],[fx+dir*17,fy-2],[fx+dir*17,fy]],
      dark?"#1c2942":"#2b3d5f",accent,2.2);
    ctx.fillStyle=dark?"#0f172a":"#17233d";
    ctx.fillRect(Math.min(fx-dir*11,fx+dir*17),fy-2.4,28,2.4);
    bolt(fx+dir*9,fy-4.5,1.8);
    if(inHull)ctx.restore();
  };
  if(part==="full")drawLeg(0,false);

  // casco (balanço da passada + inclinação), sem mover os pés plantados
  ctx.save();ctx.translate(0,12+bob);ctx.rotate(lean);ctx.translate(0,-12);

  // braço de trás com garra, balançando contra a passada (full/overlay)
  if(part==="full"){
  const clawSwing=Math.sin((v.phase||0)+Math.PI)*9*amp;
  ctx.strokeStyle="#263856";ctx.lineWidth=11;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-dir*30,-24);ctx.lineTo(-dir*42,-2+clawSwing*0.4);ctx.stroke();
  ctx.strokeStyle="#8a4515";ctx.lineWidth=8;
  ctx.beginPath();ctx.moveTo(-dir*42,-2+clawSwing*0.4);ctx.lineTo(-dir*38,16+clawSwing);ctx.stroke();
  ctx.fillStyle="#1c2942";ctx.strokeStyle=accent;ctx.lineWidth=2.2;
  ctx.beginPath();ctx.arc(-dir*30,-24,10,0,Math.PI*2);ctx.fill();ctx.stroke();bolt(-dir*30,-24,2.6);
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3.6;
  for(const s of[-1,0,1]){
    ctx.beginPath();ctx.moveTo(-dir*38,16+clawSwing);
    ctx.lineTo(-dir*38+dir*s*7,27+clawSwing-Math.abs(s)*3);ctx.stroke();
  }
  } // fim garra

  const c=mechaCannon(v),px=c.pivot.x-v.x,py=c.pivot.y-v.y;
  if(part==="full"||part==="hull"){
  // mochila: escapamentos, caixa de munição, antena com farol de estado
  poly([[-dir*52,-34],[-dir*34,-40],[-dir*30,4],[-dir*50,10]],"#1d2c49",accent,2.4);
  ctx.fillStyle="#0f172a";ctx.strokeStyle="#94a3b8";ctx.lineWidth=2;
  for(const ey of[-30,-18]){
    rr(ctx,dir>0?-58:44,ey,14,8,3);ctx.fill();ctx.stroke();
  }
  ctx.fillStyle="#3f2d16";ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;
  rr(ctx,dir>0?-50:26,-8,24,20,4);ctx.fill();ctx.stroke();
  ctx.fillStyle="#ffd76a";ctx.font="900 8px system-ui";ctx.textAlign="center";
  ctx.fillText("MUN",-dir*38,4);
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=3;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-dir*44,-38);ctx.lineTo(-dir*52,-70);ctx.stroke();
  ctx.fillStyle=status;ctx.beginPath();ctx.arc(-dir*52,-73,4.6,0,Math.PI*2);ctx.fill();
  if(part==="full"&&(warning||rechargeT>0)){
    ctx.strokeStyle=status;ctx.globalAlpha=.35+.3*Math.abs(Math.sin(state.time*8));ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(-dir*52,-73,11+3*Math.sin(state.time*8),0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
  }

  // quadril blindado com faixa de aviso
  poly([[-36,2],[36,2],[30,22],[-30,22]],"#263856",accent,2.6);
  poly([[-30,4],[30,4],[26,13],[-26,13]],"#e86a17","rgba(219,234,254,.5)",1.6);
  ctx.save();ctx.beginPath();ctx.rect(-32,16,64,5);ctx.clip();
  for(let x=-36;x<36;x+=14){ctx.fillStyle=((x/14)%2===0)?"#f59e0b":"#111827";
    ctx.beginPath();ctx.moveTo(x,21);ctx.lineTo(x+7,16);ctx.lineTo(x+14,16);ctx.lineTo(x+7,21);ctx.closePath();ctx.fill();}
  ctx.restore();
  bolt(-24,8);bolt(24,8);

  // cabine blindada aberta: encosto alto, assento, laterais e painel.
  // O piloto é desenhado depois (drawFighter) sentado aqui dentro.
  const bx=-dir*33;
  ctx.fillStyle="#17233d";ctx.strokeStyle=accent;ctx.lineWidth=2.6;
  rr(ctx,bx-10,-56,20,62,10);ctx.fill();ctx.stroke();
  ctx.fillStyle="#243656";rr(ctx,bx-7,-52,14,30,7);ctx.fill();
  ctx.fillStyle="#0f172a";rr(ctx,bx-8,-34,16,7,3);ctx.fill();rr(ctx,bx-8,-18,16,7,3);ctx.fill();
  ctx.fillStyle="#1e2b47";ctx.strokeStyle=accent;
  rr(ctx,-34,-2,72,14,6);ctx.fill();ctx.stroke(); // base do assento
  ctx.fillStyle="#31466e";rr(ctx,-30,0,64,5,3);ctx.fill();
  // blindagem lateral baixa (não esconde o piloto) + placa do peito
  poly([[dir*18,-4],[dir*48,-4],[dir*52,14],[dir*24,18]],"#c85a16",accent,2.5);
  poly([[-dir*18,-4],[-dir*44,-4],[-dir*46,14],[-dir*22,18]],"#8a4515",accent,2.5);
  ctx.fillStyle="#ffd76a";ctx.font="900 11px system-ui";ctx.textAlign="center";
  ctx.fillText("01",dir*36,10);
  bolt(dir*26,2);bolt(-dir*30,2);
  // painel de comando com tela e alavancas onde as mãos do piloto encostam
  poly([[dir*22,-16],[dir*48,-12],[dir*50,4],[dir*26,6]],"#14213c",accent,2.4);
  ctx.save();ctx.translate(dir*37,-6);ctx.rotate(dir*-0.14);
  ctx.fillStyle="#06202b";ctx.strokeStyle="#7df3ff";ctx.lineWidth=1.8;
  rr(ctx,-11,-7,22,13,3);ctx.fill();ctx.stroke();
  ctx.strokeStyle=warning?"#ff5c5c":"#51ff8a";ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-8,3);ctx.lineTo(-3,-3);ctx.lineTo(2,1);ctx.lineTo(8,-4);ctx.stroke();
  ctx.restore();
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=4;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(dir*14,2);ctx.lineTo(dir*16,-7);ctx.moveTo(dir*30,4);ctx.lineTo(dir*34,0);ctx.stroke();
  ctx.fillStyle="#111827";ctx.strokeStyle=accent;ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(dir*16,-8,5,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.arc(dir*34,1,5.4,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle=status;
  ctx.beginPath();ctx.arc(dir*16,-8,2,0,Math.PI*2);ctx.arc(dir*34,1,2,0,Math.PI*2);ctx.fill();
  // para-brisa blindado inclinado + arco da capota (abre ao entrar/sair;
  // full aqui, overlay primitivo no caminho de partes)
  if(part==="full"){
  poly([[dir*36,-42-open*12],[dir*52,-14],[dir*52,2],[dir*38,-4]],
    "rgba(125,243,255,0.20)","#7df3ff",2.2);
  ctx.strokeStyle="rgba(255,255,255,0.55)";ctx.lineWidth=2.4;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(dir*41,-34-open*10);ctx.lineTo(dir*48,-16);ctx.stroke();
  ctx.strokeStyle="#1c2942";ctx.lineWidth=6;
  ctx.beginPath();ctx.moveTo(-dir*36,-52);
  ctx.quadraticCurveTo(0,-78-open*16,dir*40,-44-open*12);ctx.stroke();
  ctx.strokeStyle=accent;ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(-dir*36,-52);
  ctx.quadraticCurveTo(0,-78-open*16,dir*40,-44-open*12);ctx.stroke();
  } // fim para-brisa/capota
  // sensor frontal e faróis do casco
  ctx.fillStyle="#0b1020";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(dir*44,-22,6.4,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle=status;ctx.beginPath();ctx.arc(dir*44,-22,3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#ffe9a3";
  ctx.beginPath();ctx.arc(dir*50,10,3.6,0,Math.PI*2);ctx.arc(-dir*44,10,3.2,0,Math.PI*2);ctx.fill();

  if(part==="full")drawLeg(1,true);

  // braço-canhão: ombro blindado, pistão, carcaça e cano seguindo a mira
  ctx.strokeStyle="#263856";ctx.lineWidth=13;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(dir*22,-12);ctx.lineTo(px,py);ctx.stroke();
  ctx.strokeStyle="#cbd5e1";ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(dir*24,-4);ctx.lineTo(px-dir*4,py+9);ctx.stroke();
  // cinta de munição da mochila até a culatra
  ctx.strokeStyle="#0b1020";ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(-dir*38,-2);ctx.quadraticCurveTo(0,16,px-dir*8,py+12);ctx.stroke();
  ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;ctx.setLineDash([4,5]);
  ctx.beginPath();ctx.moveTo(-dir*38,-2);ctx.quadraticCurveTo(0,16,px-dir*8,py+12);ctx.stroke();
  ctx.setLineDash([]);
  } // fim hull (mochila/quadril/cabine/painel/braço/cinta)
  const recoil=part==="full"&&((v.recoilT||0)>0)?Math.min(1,v.recoilT/0.16)*9:0;
  if(part==="full"||part==="barrel"){
  ctx.save();ctx.translate(px,py);
  ctx.rotate(angleOverride!=null?angleOverride:c.angle);ctx.translate(-recoil,0);
  ctx.fillStyle="#1f2937";ctx.strokeStyle="#dbeafe";ctx.lineWidth=2;
  rr(ctx,10,-7,56,14,6);ctx.fill();ctx.stroke(); // cano
  ctx.fillStyle="#475569";rr(ctx,16,-10,30,20,6);ctx.fill();ctx.stroke(); // aletas
  ctx.strokeStyle="#0b1020";ctx.lineWidth=3;
  for(let x=22;x<=42;x+=6){ctx.beginPath();ctx.moveTo(x,-10);ctx.lineTo(x,10);ctx.stroke();}
  ctx.fillStyle="#111827";rr(ctx,52,-11,16,22,5);ctx.fill();ctx.stroke(); // freio de boca
  ctx.fillStyle="#020617";rr(ctx,57,-6,4,12,2);ctx.fill();rr(ctx,63,-6,4,12,2);ctx.fill();
  ctx.fillStyle="#ffd76a";ctx.beginPath();ctx.arc(66,0,4.4,0,Math.PI*2);ctx.fill();
  if(part==="full"&&(v.muzzleT||0)>0){
    const fl=34+Math.sin(state.time*95)*8;
    ctx.fillStyle="rgba(255,138,42,.8)";ctx.beginPath();ctx.arc(72,0,14,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(255,224,140,.98)";
    ctx.beginPath();ctx.moveTo(66,-12);ctx.lineTo(66+fl,0);ctx.lineTo(66,12);ctx.lineTo(74,0);ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff";
    ctx.beginPath();ctx.moveTo(68,-4.4);ctx.lineTo(66+fl*.62,0);ctx.lineTo(68,4.4);ctx.closePath();ctx.fill();
  }
  ctx.restore();
  } // fim barrel
  if(part==="full"||part==="plate"){
  // ombreira sobre a culatra, com olho-sensor
  poly([[px-dir*17,py-16],[px+dir*13,py-18],[px+dir*19,py-2],[px+dir*8,py+12],[px-dir*14,py+10]],
    "#e86a17",accent,2.6);
  poly([[px-dir*11,py-12],[px+dir*9,py-13],[px+dir*13,py-3],[px-dir*8,py+5]],
    "#f07f24","rgba(219,234,254,.45)",1.6);
  ctx.fillStyle="#0b1020";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(px+dir*4,py-6,5.6,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle=status;ctx.beginPath();ctx.arc(px+dir*4,py-6,2.7,0,Math.PI*2);ctx.fill();
  bolt(px-dir*9,py+6);bolt(px+dir*11,py+6);
  } // fim plate
  if(part==="hull"||part==="full"){

  // dano progressivo: rachaduras, faíscas, fumaça e fogo
  if(frac<0.72){
    ctx.strokeStyle="rgba(5,3,10,.88)";ctx.lineWidth=2;ctx.beginPath();
    ctx.moveTo(dir*24,-2);ctx.lineTo(dir*34,6);ctx.lineTo(dir*28,15);
    if(frac<0.45){ctx.moveTo(-dir*30,-40);ctx.lineTo(-dir*22,-24);ctx.lineTo(-dir*32,-10);}
    ctx.stroke();
    ctx.fillStyle="rgba(10,6,4,0.35)";
    ctx.beginPath();ctx.ellipse(dir*34,8,13,8,0.4,0,Math.PI*2);ctx.fill();
  }
  if(part==="full"&&frac<0.48){
    for(let i=0;i<4;i++){
      const ph=(state.time*.55+i*.23)%1,sx=-dir*36+i*6+Math.sin(state.time*2+i)*4,sy=-44-ph*44;
      ctx.fillStyle="rgba(40,40,52,"+(0.42*(1-ph))+")";
      ctx.beginPath();ctx.arc(sx,sy,7+ph*13,0,Math.PI*2);ctx.fill();
    }
    ctx.strokeStyle="#ffd76a";ctx.lineWidth=2;ctx.lineCap="round";
    for(let i=0;i<5;i++){const a=state.time*7+i*1.7;
      ctx.beginPath();ctx.moveTo(dir*30,4);ctx.lineTo(dir*30+Math.cos(a)*15,4+Math.sin(a)*11);ctx.stroke();}
  }
  if(part==="full"&&frac<0.28){
    const fl=10+Math.sin(state.time*17)*4;
    ctx.fillStyle="rgba(255,110,30,0.85)";
    ctx.beginPath();ctx.moveTo(-dir*44,-34);ctx.lineTo(-dir*38,-34-fl);ctx.lineTo(-dir*31,-32);ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,214,110,0.95)";
    ctx.beginPath();ctx.moveTo(-dir*41,-34);ctx.lineTo(-dir*38,-34-fl*0.6);ctx.lineTo(-dir*34,-33);ctx.closePath();ctx.fill();
  }
  } // fim dano (rachaduras no hull; fumaça/fogo no overlay)
  ctx.restore(); // fim do casco inclinado

  // rótulo curto + vida: tempo/recarga moram na pílula do canto e no
  // prompt junto do equipamento; sem texto de uso sobre o mecha
  if(part==="full"){
  const nearMecha=player&&equipmentDistance(player,"vehicle",v)<=MECHA_USE_RADIUS;
  const label=rechargeT>0?(nearMecha?"MECHA RECARREGANDO "+Math.ceil(rechargeT)+"s":"MECHA")
    :v.occupant&&!v.occupant.isPlayer?"MECHA · "+(v.occupant.name||"PILOTO")
    :"MECHA";
  labelBar(label,-104,accent,frac,null,"#ffb35c");
  }
  ctx.restore();
}

/* Equipamentos sem bake/upload em gameplay (privado.3).
   O privado.2 assava o equipamento INTEIRO com chave contendo tempo
   (fumaça/pisca), timer (recarga/respawn), nome do ocupante, vida
   contínua, recuo/clarão e escala por LOD de zoom: em combate era
   bake+upload perpétuo. Agora:
   - escala FIXA por qualidade (sem LOD/zoom): 1,4 qualidade / 1,1
     desempenho, perto do antigo "normal" (1,3/1,05);
   - o vetor aprovado é decomposto em PARTES assáveis de chave finita
     e sem tempo/timer/nome/distância: torreta body/head (direção ×
     estado livre/ocupado/recarga/aviso-pisca × banda de dano × mini),
     cano em 48 ângulos, destroço; mecha hull (facing × estado × banda
     de dano), cano em 48 ângulos, ombreira, destroço;
   - tudo que é dinâmico/contínuo vira OVERLAY primitivo/texto na hora
     de desenhar (sem bake): rótulo+tempo, barra de vida, fumaça,
     faíscas, fogo, clarão, recuo (offset), anel de aviso, sombra,
     pernas/garra do mecha (fase contínua), para-brisa/capota
     (abertura contínua), bob/lean (transform da parte hull);
   - preloadEquipmentForGL() assa sincronicamente o working set atual
     + todos os estados prováveis acima (210 partes, teto de cache
     24MB) e liga a flag interna: depois disso — ou com
     SaltoGL.gameplayLock ligado fora da janela de preload — miss de
     parte NUNCA assa: retorna a parte stale do mesmo slot (ou null
     se nem stale existe, p/ a cena GL pular; no Canvas, desenha a
     parte vetorial sem assar). Sem preload e sem lock (warmup/Canvas
     frio) o bake sob demanda continua, respeitando _spriteBakeBudget.
   Contrato p/ a cena GL (equipmentSpriteForGL):
     spr.sequence — itens NA ORDEM de desenho, consumir na hora
       (arrays/objetos reutilizados, válidos até a próxima chamada):
       {kind:"part",key,entry,glX,glY,w,h,rot,stale}
         desenhar quad da textura de entry.canvas (chave "equip|"+key)
         em (obj.x+glX, obj.y+glY, w, h) com rot (rad, centro do quad);
       {kind:"prim",type,...} primitivas em coordenadas de MUNDO:
         line{x1,y1,x2,y2,width,color,alpha}
         circle{x,y,r,fill,stroke,width,alpha}
         ellipse{x,y,rx,ry,fill,alpha}  ring{x,y,rx,ry,width,color,alpha}
         poly{points:[[x,y],...],pointCount,fill,stroke,width,alpha}
         roundRect{x,y,w,h,r,fill,stroke,width,alpha}
         rect{x,y,w,h,fill,alpha}
         text{text,x,y,size,weight,color,align,alpha}
     spr.parts — só as partes (mesmos objetos da sequence);
     spr.overlayBack/Mid/Front — só as primitivas, por camada;
     spr.entry/spr.key — compat: primeira parte / assinatura.
   preloadEquipmentForGL() retorna stats com entries:[{key,slot,entry}]
   p/ a cena subir TODAS as texturas na janela de preload. */
const equipmentSpriteCache=makeLru(700,24*1024*1024);
const _equipStale={};
const _equipStats={bake:0,hit:0,stale:0,lockedMiss:0,preloadBake:0};
let _equipPreloading=false,_equipPreloadSig="",_equipPreloadStats=null;
function _equipmentScale(){
  return settings.quality==="performance"?1.1:1.4;
}
function _equipQualitySig(){
  return settings.quality==="performance"?"p":"q";
}
function _equipmentLocked(){
  if(_equipPreloading)return false;
  if(_equipPreloadSig&&_equipPreloadSig===_equipQualitySig())return true;
  const gl=typeof window!=="undefined"?window.SaltoGL:null;
  return !!(gl&&gl.gameplayLock&&!gl.preloadMode);
}
function equipmentCacheStats(){
  return {entries:equipmentSpriteCache.size,bytes:equipmentSpriteCache.bytes,
    bake:_equipStats.bake,hit:_equipStats.hit,stale:_equipStats.stale,
    lockedMiss:_equipStats.lockedMiss,locked:_equipmentLocked(),
    preloadDone:!!(_equipPreloadSig&&_equipPreloadSig===_equipQualitySig()),
    scale:_equipmentScale(),quality:settings.quality};
}
/* estado assável: 0 livre, 1 ocupado, 2 recarregando,
   3 aviso (pisca vermelho), 4 aviso (pisca amarelo) */
function _equipStateOf(obj,warnTime){
  if((obj.rechargeT||0)>0)return 2;
  if(obj.occupant){
    const useT=obj.useT==null?warnTime+1:obj.useT;
    if(useT<=warnTime)return Math.sin(state.time*11)>0?3:4;
    return 1;
  }
  return 0;
}
function _equipDmgBand(frac){return frac>=0.72?0:frac>=0.48?1:2;}
function _angleBucket(a){
  const b=Math.round((a||0)/(Math.PI*2)*48)%48;
  return b<0?b+48:b;
}
function _barrelBounds(cache,bucket,x0,x1,halfH){
  let b=cache[bucket];
  if(b)return b;
  const a=bucket*(Math.PI*2/48),cos=Math.cos(a),sin=Math.sin(a);
  let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
  const xs=[x0,x1],ys=[-halfH,halfH];
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    const x=xs[i]*cos-ys[j]*sin,y=xs[i]*sin+ys[j]*cos;
    if(x<minX)minX=x;if(x>maxX)maxX=x;
    if(y<minY)minY=y;if(y>maxY)maxY=y;
  }
  b={x:Math.floor(minX)-2,y:Math.floor(minY)-2,
     w:Math.ceil(maxX-minX)+4,h:Math.ceil(maxY-minY)+4};
  cache[bucket]=b;return b;
}
const _turretBarrelBounds=new Array(48),_mechaBarrelBounds=new Array(48);
const _B={
  tBody:{x:-78,y:-118,w:156,h:130},tHead:{x:-38,y:-108,w:76,h:62},
  tBodyMini:{x:-46,y:-69,w:92,h:76},tHeadMini:{x:-23,y:-63,w:46,h:37},
  tWreck:{x:-88,y:-92,w:176,h:100},
  mHull:{x:-72,y:-98,w:144,h:124},mWreck:{x:-98,y:-82,w:196,h:134},
};
function _mPlateBounds(dir){return dir>0?{x:18,y:-50,w:40,h:34}:{x:-58,y:-50,w:40,h:34};}
const _mPlateBoundsR=_mPlateBounds(1),_mPlateBoundsL=_mPlateBounds(-1);
/* objetos sintéticos p/ assar partes (origem local, sem timers/nomes) */
const _BAND_FRAC=[0.9,0.6,0.35];
function _synthTurret(dir,st,dmg,mini){
  return {x:0,y:0,active:true,mini:!!mini,angle:dir>0?0:Math.PI,
    hp:260*_BAND_FRAC[dmg],maxHp:260,
    occupant:(st===1||st>=3)?{facing:dir,name:""}:null,
    useT:st>=3?3:20,rechargeT:st===2?10:0,respawnT:10,
    muzzleT:0,recoilT:0};
}
function _synthMecha(dir,st,dmg){
  return {x:0,y:0,active:true,kind:"mecha",facing:dir,angle:0,
    vx:0,vy:0,phase:0,onGround:true,hp:MECHA_HP*_BAND_FRAC[dmg],
    maxHp:MECHA_HP,occupant:(st===1||st>=3)?{facing:dir,name:""}:null,
    useT:st>=3?3:MECHA_USE_TIME,rechargeT:st===2?10:0,respawnT:10,
    muzzleT:0,recoilT:0,enterT:0,exitT:0,landT:0};
}
function _bakePart(key,slot,bounds,drawFn,blinkState){
  const S=_equipmentScale();
  const cv=makeCanvas(bounds.w*S,bounds.h*S),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.translate(-bounds.x*S,-bounds.y*S);g.scale(S,S);
  const prevCtx=ctx,prevTime=state.time;
  ctx=g;
  /* tempo fixo por estado de pisca: parte não depende do relógio */
  state.time=blinkState===3?0.1:blinkState===4?0.4:0;
  try{drawFn();}finally{ctx=prevCtx;state.time=prevTime;}
  const entry={canvas:cv,x:bounds.x,y:bounds.y,w:bounds.w,h:bounds.h,
    _bounds:bounds,_pinnedUntil:perfStats.frames+2};
  equipmentSpriteCache.set(key,entry,canvasBytes(cv));
  _equipStale[slot]=entry;
  _equipStats.bake++;perfStats.equipmentBake++;
  if(_equipPreloading)_equipStats.preloadBake++;
  return entry;
}
function _ensurePart(slot,key,bounds,drawFn,blinkState){
  let entry=equipmentSpriteCache.get(key);
  if(entry){
    entry._pinnedUntil=perfStats.frames+2;
    _equipStale[slot]=entry;_equipStats.hit++;perfStats.equipmentHit++;
    return entry;
  }
  if(_equipmentLocked()){
    _equipStats.lockedMiss++;
    return null;
  }
  if(!_equipPreloading&&typeof _spriteBakeBudget!=="undefined"){
    if(_spriteBakeBudget<=0)return null;
    _spriteBakeBudget--;
  }
  return _bakePart(key,slot,bounds,drawFn,blinkState);
}
/* ---- pools de partes/primitivas (sem alocação no hot path) ---- */
const _partPool=[],_primPool=[];
let _partCount=0,_primCount=0;
const _spr={entry:null,key:"",parts:[],sequence:[],overlayBack:[],
  overlayMid:[],overlayFront:[],stale:false,misses:0};
let _curOverlay=null;
function _nextPart(){
  let p=_partPool[_partCount];
  if(!p){p={kind:"part"};_partPool[_partCount]=p;}
  _partCount++;return p;
}
function _prim(type){
  let p=_primPool[_primCount];
  if(!p){p={kind:"prim",points:[]};_primPool[_primCount]=p;}
  _primCount++;
  p.type=type;p.x=0;p.y=0;p.w=0;p.h=0;p.r=0;p.rx=0;p.ry=0;
  p.x1=0;p.y1=0;p.x2=0;p.y2=0;p.width=1;p.color=null;p.fill=null;
  p.stroke=null;p.alpha=1;p.text="";p.size=11;p.weight=900;
  p.align="center";p.pointCount=0;
  _spr.sequence.push(p);
  if(_curOverlay)_curOverlay.push(p);
  return p;
}
/* transform corrente p/ primitivas: mode 0 identidade×escala,
   1 casco do mecha (bob/lean), 2 perna da frente (lean+bob) */
let _xfMode=0,_xfScale=1,_xfBob=0,_xfCos=1,_xfSin=0,_tx=0,_ty=0;
function _xf(x,y){
  if(_xfMode===0){_tx=x*_xfScale;_ty=y*_xfScale;return;}
  const py=12+_xfBob;
  const dx=x,dy=y-(_xfMode===1?12:12+_xfBob);
  _tx=dx*_xfCos-dy*_xfSin;
  _ty=py+dx*_xfSin+dy*_xfCos;
}
function _pLine(obj,x1,y1,x2,y2,width,color,alpha){
  _xf(x1,y1);const ax=obj.x+_tx,ay=obj.y+_ty;
  _xf(x2,y2);
  const p=_prim("line");
  p.x1=ax;p.y1=ay;p.x2=obj.x+_tx;p.y2=obj.y+_ty;
  p.width=width*_xfScale;p.color=color;p.alpha=alpha==null?1:alpha;
  return p;
}
function _pCircle(obj,x,y,r,fill,stroke,width,alpha){
  _xf(x,y);
  const p=_prim("circle");
  p.x=obj.x+_tx;p.y=obj.y+_ty;p.r=r*_xfScale;
  p.fill=fill;p.stroke=stroke||null;p.width=(width||1)*_xfScale;
  p.alpha=alpha==null?1:alpha;
  return p;
}
function _pBolt(obj,x,y,r){
  return _pCircle(obj,x,y,r||2.2,"#dbeafe","rgba(10,7,22,.65)",1,1);
}
function _pPoly(obj,fill,alpha,stroke,width){
  const p=_prim("poly");
  p.fill=fill;p.alpha=alpha==null?1:alpha;
  p.stroke=stroke||null;p.width=(width||1)*_xfScale;
  p._obj=obj;
  return p;
}
function _pPt(p,x,y){
  _xf(x,y);
  let pt=p.points[p.pointCount];
  if(!pt){pt=[0,0];p.points[p.pointCount]=pt;}
  pt[0]=p._obj.x+_tx;pt[1]=p._obj.y+_ty;
  p.pointCount++;
}
function _pRoundRect(x,y,w,h,r,fill,stroke,width,alpha){
  const p=_prim("roundRect");
  p.x=x;p.y=y;p.w=w;p.h=h;p.r=r;p.fill=fill;p.stroke=stroke||null;
  p.width=width||1;p.alpha=alpha==null?1:alpha;
  return p;
}
function _pText(text,x,y,size,color,align){
  const p=_prim("text");
  p.text=text;p.x=x;p.y=y;p.size=size;p.color=color;
  p.align=align||"center";p.weight=900;
  return p;
}
function _pRing(obj,x,y,rx,ry,width,color,alpha){
  _xf(x,y);
  const p=_prim("ring");
  p.x=obj.x+_tx;p.y=obj.y+_ty;p.rx=rx*_xfScale;p.ry=ry*_xfScale;
  p.width=width*_xfScale;p.color=color;p.alpha=alpha==null?1:alpha;
  return p;
}
/* resolve uma parte e entra na sequence na ordem de desenho.
   place={pivotX,pivotY,offX,offY,sx,sy,rot} relativos ao objeto;
   local = bounds.x*sx+offX (bounds da entry stale se for o caso). */
function _addPart(obj,slot,key,bounds,drawFn,blinkState,place,fb){
  const entry=_ensurePart(slot,key,bounds,drawFn,blinkState);
  const p=_nextPart();
  p.slot=slot;p.key=key;p.stale=false;p.entry=entry;
  p.fbKind=fb?fb[0]:null;p.fbObj=obj;p.fbPart=fb?fb[1]:null;
  p.fbAngle=fb&&fb.length>2?fb[2]:null;
  let useEntry=entry;
  if(!useEntry){
    useEntry=_equipStale[slot]||null;
    if(useEntry){p.stale=true;_spr.stale=true;_equipStats.stale++;}
    else _spr.misses++;
    p.entry=useEntry;
  }
  const b=useEntry?useEntry._bounds:bounds;
  const sx=place.sx||1,sy=place.sy||1;
  p.pivotX=place.pivotX||0;p.pivotY=place.pivotY||0;
  p.localX=b.x*sx+(place.offX||0);p.localY=b.y*sy+(place.offY||0);
  p.w=b.w*sx;p.h=b.h*sy;p.rot=place.rot||0;
  p.x=obj.x+p.pivotX+p.localX;p.y=obj.y+p.pivotY+p.localY;
  if(p.rot){
    const cos=Math.cos(p.rot),sin=Math.sin(p.rot);
    const cx=p.localX+p.w/2,cy=p.localY+p.h/2;
    p.glX=p.pivotX+cx*cos-cy*sin-p.w/2;
    p.glY=p.pivotY+cx*sin+cy*cos-p.h/2;
  }else{p.glX=p.pivotX+p.localX;p.glY=p.pivotY+p.localY;}
  _spr.parts.push(p);_spr.sequence.push(p);
  return p;
}
/* ---- overlay dinâmico compartilhado ---- */
function _smokeSparksPrims(obj,cx,stepX,smokeY,smokeH,sparkX,sparkY){
  for(let i=0;i<4;i++){
    const ph=(state.time*.55+i*.23)%1;
    _pCircle(obj,cx+i*stepX+Math.sin(state.time*2+i)*4,smokeY-ph*smokeH,
      7+ph*13,"rgb(40,40,52)",null,1,0.42*(1-ph));
  }
  for(let i=0;i<5;i++){
    const a=state.time*7+i*1.7;
    _pLine(obj,sparkX,sparkY,sparkX+Math.cos(a)*15,
      sparkY+Math.sin(a)*11,2,"#ffd76a",1);
  }
}
function _wreckFxPrims(obj,sparkX,sparkY,smokeX,smokeStep,smokeBaseY,smokeH,sparkLen,smokeR){
  for(let i=0;i<5;i++){
    const a=state.time*7+i*1.6;
    _pLine(obj,sparkX,sparkY,sparkX+Math.cos(a)*sparkLen,
      sparkY+Math.sin(a)*(sparkLen-6),2,"#ffd76a",1);
  }
  for(let i=0;i<5;i++){
    const ph=(state.time*.5+i*.21)%1;
    _pCircle(obj,smokeX+i*smokeStep+Math.sin(state.time*2+i)*4,
      smokeBaseY-ph*smokeH,8+ph*smokeR,"rgb(35,35,48)",null,1,0.45*(1-ph));
  }
}
function _labelPrims(obj,label,labelY,accent,frac,s,textColor,minW){
  ctx.font="900 11px system-ui";
  const tw=Math.max(minW,measureTextCached(ctx,label)+20);
  _pRoundRect(obj.x-tw/2*s,obj.y+(labelY-14)*s,tw*s,20*s,10*s,
    "rgba(5,3,18,.78)",accent,1.8*s,1);
  _pText(label,obj.x,obj.y+labelY*s,11*s,textColor,"center");
  _pRoundRect(obj.x-52*s,obj.y+(labelY+9)*s,104*s,8*s,4*s,
    "rgba(0,0,0,.68)",null,1,1);
  if(frac>0.005)
    _pRoundRect(obj.x-51*s,obj.y+(labelY+10)*s,102*frac*s,6*s,3*s,
      frac>0.4?"#51ff8a":"#ff5c5c",null,1,1);
}
function _muzzlePrims(obj,pivotX,pivotY,angle,s,recoil,base){
  /* base: 88 torreta / 66 mecha (local do cano) */
  const turret=base===88;
  const fl=(turret?30:34)+Math.sin(state.time*95)*(turret?7:8);
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const push=(poly,lx,ly)=>{
    const x=(lx-recoil)*s,y=ly*s;
    let pp=poly.points[poly.pointCount];
    if(!pp){pp=[0,0];poly.points[poly.pointCount]=pp;}
    pp[0]=obj.x+pivotX+x*cos-y*sin;
    pp[1]=obj.y+pivotY+x*sin+y*cos;
    poly.pointCount++;
  };
  const c=_prim("circle");
  const cx=(base+6-recoil)*s;
  c.x=obj.x+pivotX+cx*cos;c.y=obj.y+pivotY+cx*sin;
  c.r=(turret?13:14)*s;
  c.fill="rgb(255,138,42)";c.alpha=turret?0.78:0.8;
  let poly=_prim("poly");poly.fill="rgb(255,224,140)";poly.alpha=0.98;
  push(poly,base,-(turret?11:12));push(poly,base+fl,0);
  push(poly,base,turret?11:12);push(poly,base+8,0);
  poly=_prim("poly");poly.fill="#fff";poly.alpha=1;
  push(poly,base+2,-(turret?4:4.4));push(poly,base+fl*.62,0);
  push(poly,base+2,turret?4:4.4);
}
function _warnRingPrim(obj,x,y,baseR,color){
  const alpha=.35+.3*Math.abs(Math.sin(state.time*8));
  const r=baseR+3*Math.sin(state.time*8);
  _pRing(obj,x,y,r,r,3,color,alpha);
}
/* ---- sequence da torreta/minitorreta ---- */
function _turretSequence(t){
  const q=_equipQualitySig(),mini=!!t.mini,s=mini?0.58:1;
  _xfMode=0;_xfScale=s;
  if(!t.active){
    if(mini)return;
    _addPart(t,"tWreck","tWreck|"+q,_B.tWreck,()=>{
      const w=_synthTurret(1,0,2,false);w.active=false;
      drawTurretVector(w,"wreck");
    },0,{pivotX:0,pivotY:0},["turret","wreck"]);
    _curOverlay=_spr.overlayFront;
    _xfScale=1;
    _wreckFxPrims(t,-14,-72,-18,8,-58,44,16,14);
    const near=player&&equipmentDistance(player,"turret",t)<=TURRET_USE_RADIUS;
    const label=near?"TORRETA DESTRUÍDA · "+
      Math.max(0,Math.ceil(t.respawnT||0))+"s":"TORRETA";
    ctx.font="900 11px system-ui";
    const tw=Math.max(150,measureTextCached(ctx,label)+20);
    _pRoundRect(t.x-tw/2,t.y-128,tw,20,10,"rgba(5,3,18,.8)",
      "#ff8a5c",1.8,1);
    _pText(label,t.x,t.y-114,11,"#ffb35c","center");
    return;
  }
  const dir=t.occupant?(t.occupant.facing||1):
    (Math.cos(t.angle||0)>=0?1:-1);
  const frac=clamp(t.hp/(t.maxHp||260),0,1);
  const st=mini?0:_equipStateOf(t,5),dmg=_equipDmgBand(frac);
  const bucket=_angleBucket(t.angle),angleQ=bucket*(Math.PI*2/48);
  const sig=(mini?1:0)|(dir>0?2:0)|(st<<2)|(dmg<<5)|(bucket<<7)|
    (q==="p"?1<<13:0);
  if(t._equipSig!==sig){
    t._equipSig=sig;
    t._equipKeys=[
      "tBody|"+dir+"|"+st+"|"+dmg+"|"+(mini?1:0)+"|"+q,
      "tBarrel|"+bucket+"|"+q,
      "tHead|"+dir+"|"+st+"|"+dmg+"|"+(mini?1:0)+"|"+q];
  }
  const keys=t._equipKeys;
  _addPart(t,mini?"tBodyMini":"tBody",keys[0],
    mini?_B.tBodyMini:_B.tBody,
    ()=>drawTurretVector(_synthTurret(dir,st,dmg,mini),"body"),
    st,{pivotX:0,pivotY:0},["turret","body"]);
  const recoil=(t.recoilT||0)>0?Math.min(1,t.recoilT/0.12)*8:0;
  _addPart(t,"tBarrel",keys[1],
    _barrelBounds(_turretBarrelBounds,bucket,4,92,14),
    ()=>{
      const w=_synthTurret(1,0,0,false);w.y=68;
      drawTurretVector(w,"barrel",angleQ);
    },0,{pivotX:0,pivotY:-68*s,sx:s,sy:s,
      offX:-recoil*s*Math.cos(angleQ),offY:-recoil*s*Math.sin(angleQ)},
    ["turret","barrel",angleQ]);
  _addPart(t,mini?"tHeadMini":"tHead",keys[2],
    mini?_B.tHeadMini:_B.tHead,
    ()=>drawTurretVector(_synthTurret(dir,st,dmg,mini),"head"),
    st,{pivotX:0,pivotY:0},["turret","head"]);
  _curOverlay=_spr.overlayFront;
  const warning=st>=3;
  const accent=warning?(st===3?"#ff5c5c":"#ffd76a"):
    (mini?"#c4b5fd":"#ffb35c");
  const status=st===2?"#ff8a5c":warning?"#ff5c5c":
    t.occupant?"#51ff8a":"#7df3ff";
  if(warning||st===2)_warnRingPrim(t,-dir*31,-102,10,status);
  if(frac<0.48)_smokeSparksPrims(t,-8,7,-88,42,4,-66);
  if((t.muzzleT||0)>0)
    _muzzlePrims(t,0,-68*s,angleQ,s,recoil,88);
  const rechargeT=t.rechargeT||0;
  const near=player&&equipmentDistance(player,"turret",t)<=TURRET_USE_RADIUS;
  const labelKey=(mini?1:0)|(near?2:0)|(Math.ceil(rechargeT)<<2)|
    (t.occupant&&!t.occupant.isPlayer?1<<9:0);
  if(t._equipLabelKey!==labelKey||t._equipLabelName!==(t.occupant?t.occupant.name:null)){
    t._equipLabelKey=labelKey;
    t._equipLabelName=t.occupant?t.occupant.name:null;
    t._equipLabel=mini?"MINITORRETA":
      rechargeT>0?(near?"TORRETA RECARREGANDO "+Math.ceil(rechargeT)+"s":"TORRETA"):
      t.occupant&&!t.occupant.isPlayer?
        "TORRETA · "+(t.occupant.name||"EM USO"):"TORRETA";
  }
  const label=t._equipLabel;
  _labelPrims(t,label,t.occupant&&!mini?-132:-122,accent,frac,s,
    warning?"#ffb35c":"#fff",104);
}
/* ---- overlay do mecha: pernas, garra, capota ---- */
const _legScratch={hip:{x:0,y:0},knee:{x:0,y:0},ankle:{x:0,y:0},
  foot:{x:0,y:0},amp:0};
function _legPrims(v,i,bob,accent){
  const p=mechaLegPose(v,i,_legScratch),dir=v.facing||1,dark=i===0;
  const armor=dark?"#7a3c14":"#c85a16",plate=dark?"#5b2d10":"#e86a17",
    joint=dark?"#1a2436":"#263856";
  const hipY=p.hip.y+bob,kneeY=p.knee.y+bob*0.5;
  _pLine(v,p.hip.x,hipY,p.knee.x,kneeY,15,joint,1);
  _pLine(v,p.hip.x,hipY,p.knee.x,kneeY,11,armor,1);
  _pLine(v,p.knee.x,kneeY,p.ankle.x,p.ankle.y,12,joint,1);
  _pLine(v,p.knee.x,kneeY,p.ankle.x,p.ankle.y,8,plate,1);
  _pLine(v,p.knee.x-dir*7,kneeY+4,p.ankle.x-dir*6,p.ankle.y-2,
    3.4,"#cbd5e1",1);
  _pCircle(v,p.hip.x,hipY,9,joint,accent,2.2,1);
  _pBolt(v,p.hip.x,hipY,2.6);
  _pCircle(v,p.knee.x,kneeY,8,joint,accent,2.2,1);
  _pBolt(v,p.knee.x,kneeY,2.6);
  const fx=p.foot.x,fy=p.foot.y;
  let poly=_pPoly(v,dark?"#1c2942":"#2b3d5f",1,accent,2.2);
  _pPt(poly,fx-dir*11,fy);_pPt(poly,fx-dir*9,fy-7);
  _pPt(poly,fx+dir*7,fy-8);_pPt(poly,fx+dir*17,fy-2);
  _pPt(poly,fx+dir*17,fy);
  poly=_pPoly(v,dark?"#0f172a":"#17233d",1,null,1);
  const soleX=Math.min(fx-dir*11,fx+dir*17);
  _pPt(poly,soleX,fy-2.4);_pPt(poly,soleX+28,fy-2.4);
  _pPt(poly,soleX+28,fy);_pPt(poly,soleX,fy);
  _pBolt(v,fx+dir*9,fy-4.5,1.8);
}
function _clawPrims(v,amp,accent){
  const dir=v.facing||1;
  const swing=Math.sin((v.phase||0)+Math.PI)*9*amp;
  _pLine(v,-dir*30,-24,-dir*42,-2+swing*0.4,11,"#263856",1);
  _pLine(v,-dir*42,-2+swing*0.4,-dir*38,16+swing,8,"#8a4515",1);
  _pCircle(v,-dir*30,-24,10,"#1c2942",accent,2.2,1);
  _pBolt(v,-dir*30,-24,2.6);
  for(let s=-1;s<=1;s++)
    _pLine(v,-dir*38,16+swing,-dir*38+dir*s*7,
      27+swing-Math.abs(s)*3,3.6,"#cbd5e1",1);
}
function _canopyPrims(v,open,accent){
  const dir=v.facing||1;
  let poly=_pPoly(v,"rgb(125,243,255)",0.20,"#7df3ff",2.2);
  _pPt(poly,dir*36,-42-open*12);_pPt(poly,dir*52,-14);
  _pPt(poly,dir*52,2);_pPt(poly,dir*38,-4);
  _pLine(v,dir*41,-34-open*10,dir*48,-16,2.4,
    "rgba(255,255,255,0.55)",1);
  /* arco da capota: quadrática amostrada em segmentos */
  const x0=-dir*36,y0=-52,cx=0,cy=-78-open*16,
    x1=dir*40,y1=-44-open*12;
  for(let pass=0;pass<2;pass++){
    const width=pass===0?6:2.2,color=pass===0?"#1c2942":accent;
    let prevX=x0,prevY=y0;
    for(let i=1;i<=10;i++){
      const t=i/10,u=1-t;
      const x=u*u*x0+2*u*t*cx+t*t*x1;
      const y=u*u*y0+2*u*t*cy+t*t*y1;
      _pLine(v,prevX,prevY,x,y,width,color,1);
      prevX=x;prevY=y;
    }
  }
}
/* ---- sequence do mecha ---- */
function _mechaSequence(v){
  const q=_equipQualitySig(),dir=v.facing||1;
  _xfScale=1;
  if(!v.active){
    _xfMode=0;
    _addPart(v,"mWreck","mWreck|"+q,_B.mWreck,()=>{
      const w=_synthMecha(1,0,2);w.active=false;
      drawVehicleVector(w,"wreck");
    },0,{pivotX:0,pivotY:0},["vehicle","wreck"]);
    _curOverlay=_spr.overlayFront;
    _wreckFxPrims(v,-6,-42,-16,9,-24,48,17,15);
    const near=player&&equipmentDistance(player,"vehicle",v)<=MECHA_USE_RADIUS;
    _labelPrims(v,near?"MECHA DESTRUÍDO · "+
      Math.max(0,Math.ceil(v.respawnT||0))+"s":"MECHA",
      -112,"#ff8a5c",0,1,"#fff",112);
    return;
  }
  const frac=clamp(v.hp/(v.maxHp||MECHA_HP),0,1);
  const st=_equipStateOf(v,MECHA_WARN_TIME),dmg=_equipDmgBand(frac);
  const amp=v.onGround?clamp(Math.abs(v.vx||0)/170,0,1):0;
  const bob=v.onGround?-Math.abs(Math.sin(v.phase||0))*2.4*amp
    +((v.landT||0)>0?Math.sin(clamp(v.landT/0.22,0,1)*Math.PI)*4.5:0)
    :clamp((v.vy||0)*0.004,-2,3);
  const lean=clamp((v.vx||0)*0.00032,-0.055,0.055);
  const bucket=_angleBucket((v.angle||0)+lean);
  const angleQ=bucket*(Math.PI*2/48);
  const sig=(dir>0?1:0)|(st<<1)|(dmg<<4)|(bucket<<6)|(q==="p"?1<<12:0);
  if(v._equipSig!==sig){
    v._equipSig=sig;
    v._equipKeys=[
      "mHull|"+dir+"|"+st+"|"+dmg+"|"+q,
      "mBarrel|"+bucket+"|"+q,
      "mPlate|"+dir+"|"+st+"|"+q];
  }
  const keys=v._equipKeys;
  const warning=st>=3;
  const accent=warning?(st===3?"#ff5c5c":"#ffd76a"):"#ffb35c";
  const status=st===2?"#ff8a5c":warning?"#ff5c5c":
    v.occupant?"#51ff8a":"#7df3ff";
  _xfBob=bob;_xfCos=Math.cos(lean);_xfSin=Math.sin(lean);
  /* fundo: sombra, perna de trás, garra */
  _curOverlay=_spr.overlayBack;_xfMode=0;
  const sh=_prim("ellipse");
  sh.x=v.x;sh.y=v.y+45;sh.rx=v.onGround?68:54;sh.ry=9;
  sh.fill="rgb(0,0,0)";sh.alpha=0.38;
  _legPrims(v,0,bob,accent);
  _xfMode=1;_clawPrims(v,amp,accent);
  /* casco assado com bob/lean como transform */
  _addPart(v,"mHull",keys[0],_B.mHull,
    ()=>drawVehicleVector(_synthMecha(dir,st,dmg),"hull"),
    st,{pivotX:0,pivotY:12+bob,offY:-12,rot:lean},["vehicle","hull"]);
  /* meio: para-brisa/capota + perna da frente */
  _curOverlay=_spr.overlayMid;_xfMode=1;
  _canopyPrims(v,clamp(Math.max(v.enterT||0,v.exitT||0)/0.5,0,1),accent);
  _xfMode=2;_legPrims(v,1,bob,accent);
  /* cano (48 ângulos) + ombreira */
  const px=dir*38,py=-30;
  _xfMode=1;_xf(px,py);
  const pivotX=_tx,pivotY=_ty;
  const recoil=(v.recoilT||0)>0?Math.min(1,v.recoilT/0.16)*9:0;
  _addPart(v,"mBarrel",keys[1],
    _barrelBounds(_mechaBarrelBounds,bucket,6,72,14),
    ()=>{
      const w=_synthMecha(1,0,0);w.x=-38;w.y=30;
      drawVehicleVector(w,"barrel",angleQ);
    },0,{pivotX,pivotY,
      offX:-recoil*Math.cos(angleQ),offY:-recoil*Math.sin(angleQ)},
    ["vehicle","barrel",angleQ]);
  _addPart(v,"mPlate",keys[2],
    dir>0?_mPlateBoundsR:_mPlateBoundsL,
    ()=>drawVehicleVector(_synthMecha(dir,st,0),"plate"),
    st,{pivotX:0,pivotY:12+bob,offY:-12,rot:lean},
    ["vehicle","plate"]);
  /* frente: anel, fumaça/faísca/fogo, clarão, rótulo/vida */
  _curOverlay=_spr.overlayFront;_xfMode=1;
  if(warning||st===2)_warnRingPrim(v,-dir*52,-73,11,status);
  if(frac<0.48)_smokeSparksPrims(v,-dir*36,6,-44,44,dir*30,4);
  if(frac<0.28){
    const fl=10+Math.sin(state.time*17)*4;
    let poly=_pPoly(v,"rgb(255,110,30)",0.85,null,1);
    _pPt(poly,-dir*44,-34);_pPt(poly,-dir*38,-34-fl);
    _pPt(poly,-dir*31,-32);
    poly=_pPoly(v,"rgb(255,214,110)",0.95,null,1);
    _pPt(poly,-dir*41,-34);_pPt(poly,-dir*38,-34-fl*0.6);
    _pPt(poly,-dir*34,-33);
  }
  if((v.muzzleT||0)>0)
    _muzzlePrims(v,pivotX,pivotY,angleQ,1,recoil,66);
  const rechargeT=v.rechargeT||0;
  const near=player&&equipmentDistance(player,"vehicle",v)<=MECHA_USE_RADIUS;
  const labelKey=(near?1:0)|(Math.ceil(rechargeT)<<1)|
    (v.occupant&&!v.occupant.isPlayer?1<<8:0);
  if(v._equipLabelKey!==labelKey||v._equipLabelName!==(v.occupant?v.occupant.name:null)){
    v._equipLabelKey=labelKey;
    v._equipLabelName=v.occupant?v.occupant.name:null;
    v._equipLabel=rechargeT>0?(near?"MECHA RECARREGANDO "+Math.ceil(rechargeT)+"s":"MECHA"):
      v.occupant&&!v.occupant.isPlayer?
        "MECHA · "+(v.occupant.name||"PILOTO"):"MECHA";
  }
  const label=v._equipLabel;
  _xfMode=0;
  _labelPrims(v,label,-104,accent,frac,1,"#fff",112);
}
function _equipmentSequence(kind,obj){
  _partCount=0;_primCount=0;
  _spr.parts.length=0;_spr.sequence.length=0;
  _spr.overlayBack.length=0;_spr.overlayMid.length=0;
  _spr.overlayFront.length=0;
  _spr.stale=false;_spr.misses=0;_spr.entry=null;
  _curOverlay=null;
  if(kind==="turret")_turretSequence(obj);
  else _mechaSequence(obj);
  _curOverlay=null;
  _spr.entry=_spr.parts.length?_spr.parts[0].entry:null;
  _spr.key=kind+"|"+(obj._equipSig||0);
  return _spr;
}
function equipmentSpriteForGL(kind,obj){
  return _equipmentSequence(kind,obj);
}
/* ---- desenho Canvas da sequence (fallback sem GL) ---- */
function _drawPrimCanvas(p){
  ctx.globalAlpha=p.alpha==null?1:p.alpha;
  const type=p.type;
  if(type==="line"){
    ctx.strokeStyle=p.color;ctx.lineWidth=p.width;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(p.x1,p.y1);ctx.lineTo(p.x2,p.y2);ctx.stroke();
  }else if(type==="circle"){
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
    if(p.fill){ctx.fillStyle=p.fill;ctx.fill();}
    if(p.stroke){ctx.strokeStyle=p.stroke;ctx.lineWidth=p.width;ctx.stroke();}
  }else if(type==="ellipse"||type==="ring"){
    ctx.beginPath();ctx.ellipse(p.x,p.y,p.rx,p.ry,0,0,Math.PI*2);
    if(type==="ellipse"){ctx.fillStyle=p.fill;ctx.fill();}
    else{ctx.strokeStyle=p.color;ctx.lineWidth=p.width;ctx.stroke();}
  }else if(type==="poly"){
    if(p.pointCount<2)return;
    ctx.beginPath();
    ctx.moveTo(p.points[0][0],p.points[0][1]);
    for(let i=1;i<p.pointCount;i++)ctx.lineTo(p.points[i][0],p.points[i][1]);
    ctx.closePath();
    if(p.fill){ctx.fillStyle=p.fill;ctx.fill();}
    if(p.stroke){
      ctx.strokeStyle=p.stroke;ctx.lineWidth=p.width;
      ctx.lineJoin="round";ctx.stroke();
    }
  }else if(type==="roundRect"){
    rr(ctx,p.x,p.y,p.w,p.h,p.r);
    if(p.fill){ctx.fillStyle=p.fill;ctx.fill();}
    if(p.stroke){ctx.strokeStyle=p.stroke;ctx.lineWidth=p.width;ctx.stroke();}
  }else if(type==="rect"){
    ctx.fillStyle=p.fill;ctx.fillRect(p.x,p.y,p.w,p.h);
  }else if(type==="text"){
    ctx.font=p.weight+" "+p.size+"px system-ui";
    ctx.textAlign=p.align;ctx.fillStyle=p.color;
    ctx.fillText(p.text,p.x,p.y);
  }
}
function _drawEquipmentSequenceCanvas(spr,obj){
  const seq=spr.sequence;
  for(let i=0;i<seq.length;i++){
    const it=seq[i];
    if(it.kind==="prim"){_drawPrimCanvas(it);continue;}
    if(it.entry){
      ctx.globalAlpha=1;
      if(it.rot){
        ctx.save();
        ctx.translate(obj.x+it.pivotX,obj.y+it.pivotY);
        ctx.rotate(it.rot);
        ctx.drawImage(it.entry.canvas,it.localX,it.localY,it.w,it.h);
        ctx.restore();
      }else{
        ctx.drawImage(it.entry.canvas,obj.x+it.glX,obj.y+it.glY,it.w,it.h);
      }
    }else if(it.fbKind==="turret"){
      ctx.globalAlpha=1;
      drawTurretVector(obj,it.fbPart,it.fbAngle);
    }else{
      ctx.globalAlpha=1;
      drawVehicleVector(obj,it.fbPart,it.fbAngle);
    }
  }
  ctx.globalAlpha=1;
}
function drawTurret(t){
  _drawEquipmentSequenceCanvas(_equipmentSequence("turret",t),t);
}
function drawVehicle(v){
  _drawEquipmentSequenceCanvas(_equipmentSequence("vehicle",v),v);
}
/* Preload síncrono e idempotente (por qualidade): assa o working set
   atual + estados prováveis completos das partes finitas e liga o
   lock interno. Retorna stats com entries p/ upload GL na janela de
   preload. Depois dele, gameplay não assa nem sobe equipamento. */
function preloadEquipmentForGL(){
  const sig=_equipQualitySig(),q=sig;
  if(_equipPreloadSig===sig&&_equipPreloadStats)return _equipPreloadStats;
  const t0=(typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
  const entries=[],seen={};
  let baked=0,hits=0,bytes=0;
  const bakeBefore=_equipStats.bake;
  const add=(slot,key,bounds,drawFn,blinkState)=>{
    if(seen[key])return;
    seen[key]=1;
    const had=!!equipmentSpriteCache.get(key);
    const entry=_ensurePart(slot,key,bounds,drawFn,blinkState);
    if(!entry)return;
    if(had)hits++;
    entries.push({key,slot,entry});
    bytes+=canvasBytes(entry.canvas);
  };
  _equipPreloading=true;
  try{
    /* torreta: body/head direção×estado×dano (+mini), cano 48, destroço */
    for(const dir of[-1,1])for(let st=0;st<5;st++)for(let dmg=0;dmg<3;dmg++){
      add("tBody","tBody|"+dir+"|"+st+"|"+dmg+"|0|"+q,_B.tBody,
        ()=>drawTurretVector(_synthTurret(dir,st,dmg,false),"body"),st);
      add("tHead","tHead|"+dir+"|"+st+"|"+dmg+"|0|"+q,_B.tHead,
        ()=>drawTurretVector(_synthTurret(dir,st,dmg,false),"head"),st);
    }
    for(const dir of[-1,1])for(let dmg=0;dmg<3;dmg++){
      add("tBodyMini","tBody|"+dir+"|0|"+dmg+"|1|"+q,_B.tBodyMini,
        ()=>drawTurretVector(_synthTurret(dir,0,dmg,true),"body"),0);
      add("tHeadMini","tHead|"+dir+"|0|"+dmg+"|1|"+q,_B.tHeadMini,
        ()=>drawTurretVector(_synthTurret(dir,0,dmg,true),"head"),0);
    }
    for(let bucket=0;bucket<48;bucket++){
      const angleQ=bucket*(Math.PI*2/48);
      add("tBarrel","tBarrel|"+bucket+"|"+q,
        _barrelBounds(_turretBarrelBounds,bucket,4,92,14),
        ()=>{
          const w=_synthTurret(1,0,0,false);w.y=68;
          drawTurretVector(w,"barrel",angleQ);
        },0);
    }
    add("tWreck","tWreck|"+q,_B.tWreck,()=>{
      const w=_synthTurret(1,0,2,false);w.active=false;
      drawTurretVector(w,"wreck");
    },0);
    /* mecha: hull facing×estado×dano, cano 48, ombreira, destroço */
    for(const dir of[-1,1])for(let st=0;st<5;st++)for(let dmg=0;dmg<3;dmg++){
      add("mHull","mHull|"+dir+"|"+st+"|"+dmg+"|"+q,_B.mHull,
        ()=>drawVehicleVector(_synthMecha(dir,st,dmg),"hull"),st);
    }
    for(let bucket=0;bucket<48;bucket++){
      const angleQ=bucket*(Math.PI*2/48);
      add("mBarrel","mBarrel|"+bucket+"|"+q,
        _barrelBounds(_mechaBarrelBounds,bucket,6,72,14),
        ()=>{
          const w=_synthMecha(1,0,0);w.x=-38;w.y=30;
          drawVehicleVector(w,"barrel",angleQ);
        },0);
    }
    for(const dir of[-1,1])for(let st=0;st<5;st++){
      add("mPlate","mPlate|"+dir+"|"+st+"|"+q,
        dir>0?_mPlateBoundsR:_mPlateBoundsL,
        ()=>drawVehicleVector(_synthMecha(dir,st,0),"plate"),st);
    }
    add("mWreck","mWreck|"+q,_B.mWreck,()=>{
      const w=_synthMecha(1,0,2);w.active=false;
      drawVehicleVector(w,"wreck");
    },0);
  }finally{_equipPreloading=false;}
  baked=_equipStats.bake-bakeBefore;
  _equipPreloadSig=sig;
  /* working set atual: resolve sem assar (lock já ligado) e popula
     os slots stale com as partes certas de cada objeto presente */
  let currentMisses=0,currentStale=0;
  for(const t of P.turrets){
    const spr=_equipmentSequence("turret",t);
    currentMisses+=spr.misses;if(spr.stale)currentStale++;
  }
  for(const v of P.vehicles){
    const spr=_equipmentSequence("vehicle",v);
    currentMisses+=spr.misses;if(spr.stale)currentStale++;
  }
  const t1=(typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
  const labelTexts=["TORRETA","MECHA","MINITORRETA"];
  for(let sec=1;sec<=25;sec++){
    labelTexts.push("TORRETA RECARREGANDO "+sec+"s");
    labelTexts.push("MECHA RECARREGANDO "+sec+"s");
  }
  for(let sec=1;sec<=30;sec++){
    labelTexts.push("TORRETA DESTRUÍDA · "+sec+"s");
    labelTexts.push("MECHA DESTRUÍDO · "+sec+"s");
  }
  if(typeof state!=="undefined"&&state.fighters)
    for(const f of state.fighters)if(f&&f.name){
      labelTexts.push("TORRETA · "+f.name);
      labelTexts.push("MECHA · "+f.name);
    }
  _equipPreloadStats={
    version:VERSION,quality:settings.quality,scale:_equipmentScale(),
    labelTexts,
    entries,count:entries.length,baked,hits,bytes,
    cacheEntries:equipmentSpriteCache.size,
    cacheBytes:equipmentSpriteCache.bytes,
    cacheCapBytes:24*1024*1024,angles:48,
    currentMisses,currentStale,ms:Math.round((t1-t0)*10)/10,
    locked:_equipmentLocked(),
  };
  return _equipPreloadStats;
}
const _DASH_8_7=[8,7];
function drawWorld(){
  const wView=viewRect(220);
  const wl=wView.l,wr=wView.r,wt=wView.t-80,wb=wView.b+80;
  for(let i=0;i<P.turrets.length;i++){
    const t=P.turrets[i];
    if(t.x>=wl&&t.x<=wr&&t.y>=wt&&t.y<=wb)drawTurret(t);
  }
  for(let i=0;i<P.vehicles.length;i++){
    const v=P.vehicles[i];
    if(v.x>=wl&&v.x<=wr&&v.y>=wt&&v.y<=wb)drawVehicle(v);
  }
  drawInteractPrompt();
  for(let i=0;i<P.drones.length;i++){
    const d=P.drones[i];
    if(!d.active||d.x<wl||d.x>wr||d.y<wt||d.y>wb)continue;
    ctx.save();ctx.translate(d.x,d.y);
    ctx.fillStyle="#172033";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.5;
    rr(ctx,-24,-13,48,26,10);ctx.fill();ctx.stroke();
    ctx.strokeStyle="rgba(125,243,255,0.75)";ctx.lineWidth=3;
    const spin=Math.sin(state.time*45)*12;
    ctx.beginPath();ctx.moveTo(-34,-16);ctx.lineTo(-12+spin,-16);ctx.moveTo(12-spin,-16);ctx.lineTo(34,-16);ctx.stroke();
    ctx.fillStyle="#51ff8a";ctx.beginPath();ctx.arc(0,0,6,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  for(let i=0;i<P.strikes.length;i++){
    const s=P.strikes[i];
    if(s.x<wl||s.x>wr||s.y<wt||s.y>wb)continue;
    ctx.save();ctx.strokeStyle="rgba(255,92,92,0.9)";ctx.lineWidth=3;ctx.setLineDash(_DASH_8_7);
    ctx.beginPath();ctx.arc(s.x,s.y,92+Math.sin(state.time*12)*8,0,Math.PI*2);ctx.stroke();
    ctx.setLineDash([]);ctx.font="900 13px system-ui";ctx.textAlign="center";ctx.fillStyle="#ff8a5c";
    ctx.fillText("BOMBARDEIO",s.x,s.y-104);ctx.restore();
  }
  if(P.missionState&&P.missionState.escort){
    const e=P.missionState.escort;
    ctx.save();ctx.translate(e.x,e.y);
    ctx.fillStyle="#172033";ctx.strokeStyle="#7df3ff";ctx.lineWidth=3;
    rr(ctx,-34,-20,68,40,14);ctx.fill();ctx.stroke();
    ctx.fillStyle="#51ff8a";ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.fill();
    ctx.font="900 10px system-ui";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.fillText("SONDA",0,-28);
    ctx.restore();
  }
  for(let i=0;i<state.fighters.length;i++){
    const f=state.fighters[i];
    // espada é desenhada no rig, na mão do personagem (sem círculo solto)
    if(f.abilityT>0&&f.alive&&f.x>=wl&&f.x<=wr&&f.y>=wt&&f.y<=wb){
      ctx.save();ctx.globalAlpha=Math.min(0.75,f.abilityT*1.6);ctx.strokeStyle="#c4b5fd";ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(f.x,f.y-8,52+(0.45-f.abilityT)*70,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
  }
}
const _missionScratch={};
let _missionLabel="",_missionLabelValue=-1,_missionLabelTitle="",
  _lanLabel="",_lanLabelKey="";
function drawScreen(){
  if(state.mode!=="playing"&&state.mode!=="paused")return;
  const W=VW,H=VH;
  ctx.save();
  updateUseButton(); // destaque do USAR vale também pausado/convidado LAN
  // tempo/vida do equipamento: só a pílula compacta no canto esquerdo
  const equipHud=drawEquipmentHud();
  let y=64+(state.event?36:0)
    +((state.banner&&!state.banner.event)?((state.banner.sub?34:24)+8):0)
    +(equipHud?36:0)+((state.feed&&state.feed.length)?state.feed.length*22:0);
  for(let i=0;i<P.notices.length;i++){
    const n=P.notices[i];
    ctx.globalAlpha=clamp(n.t/0.45,0,1);
    ctx.font="900 12px system-ui";ctx.textAlign="left";
    const w=Math.min(264,measureTextCached(ctx,n.text)+24);
    ctx.fillStyle="rgba(5,3,18,0.76)";rr(ctx,12,y,w,27,13);ctx.fill();
    ctx.strokeStyle=n.color;ctx.lineWidth=1.4;rr(ctx,12,y,w,27,13);ctx.stroke();
    ctx.fillStyle=n.color;ctx.fillText(n.text,24,y+18);
    y+=32;
  }
  ctx.globalAlpha=1;
  if(player&&player.alive){
    let x=12;const by=H-112;
    for(const id in player.buffs){
      const t=player.buffs[id],b=BUFFS[id];if(!b)continue;
      ctx.fillStyle="rgba(5,3,18,0.78)";rr(ctx,x,by,92,28,13);ctx.fill();
      ctx.strokeStyle=b.color;ctx.stroke();
      ctx.fillStyle=b.color;ctx.font="900 11px system-ui";ctx.textAlign="left";
      ctx.fillText(b.icon+" "+Math.ceil(t)+"s",x+10,by+18);x+=98;
    }
    if(player.streak>=2){
      ctx.fillStyle="rgba(80,48,0,0.82)";rr(ctx,12,by-34,150,28,13);ctx.fill();
      ctx.strokeStyle="#ffd76a";ctx.stroke();ctx.fillStyle="#ffd76a";ctx.font="900 12px system-ui";
      ctx.fillText("🔥 Sequência "+player.streak,22,by-16);
    }
  }
  const prog=P.mission?missionProgress(_missionScratch):null;
  if(prog&&P.mission){
    const shown=Math.min(prog.value,prog.target);
    if(_missionLabelValue!==shown||_missionLabelTitle!==P.mission.data.title){
      _missionLabelValue=shown;_missionLabelTitle=P.mission.data.title;
      _missionLabel="◆ "+P.mission.data.title+" · "+prog.label+
        " ("+shown+"/"+prog.target+")";
    }
    const label=_missionLabel;
    ctx.font="900 12px system-ui";const w=Math.min(W-24,measureTextCached(ctx,label)+28);
    ctx.fillStyle="rgba(35,22,82,0.84)";rr(ctx,W/2-w/2,48,w,28,14);ctx.fill();
    ctx.strokeStyle="#c4b5fd";ctx.stroke();ctx.fillStyle="#fff";ctx.textAlign="center";
    ctx.fillText(label,W/2,66);
  }
  let boss=null;
  for(let i=0;i<state.fighters.length;i++){
    const f=state.fighters[i];
    if(f.isBoss&&f.alive){boss=f;break;}
  }
  if(boss){
    const w=Math.min(560,W-150),x=W/2-w/2,by=H-96;
    ctx.fillStyle="rgba(5,3,18,0.86)";rr(ctx,x,by,w,38,13);ctx.fill();
    ctx.strokeStyle=boss.bossDef.color;ctx.lineWidth=2;rr(ctx,x,by,w,38,13);ctx.stroke();
    ctx.fillStyle="#fff";ctx.font="900 12px system-ui";ctx.textAlign="left";
    ctx.fillText("⚠ "+boss.name+" · fase "+boss.bossPhase+" · ponto fraco: "+boss.bossDef.weak,x+12,by+16);
    ctx.fillStyle="rgba(255,255,255,0.18)";rr(ctx,x+12,by+22,w-24,9,5);ctx.fill();
    ctx.fillStyle=boss.bossDef.color;rr(ctx,x+12,by+22,(w-24)*clamp(boss.hp/boss.hpMax,0,1),9,5);ctx.fill();
  }
  if(P.lan.role){
    const lanKey=P.lan.role+"|"+(P.lan.connected?lanRelation():"off");
    if(_lanLabelKey!==lanKey){
      _lanLabelKey=lanKey;
      _lanLabel=P.lan.connected?"⌁ LAN "+(P.lan.role==="host"?"anfitrião":"convidado")+" · "+lanRelationLabel(lanRelation()).toLowerCase()+" conectado":"⌁ LAN aguardando conexão";
    }
    const label=_lanLabel;
    ctx.font="800 11px system-ui";const w=measureTextCached(ctx,label)+22;
    ctx.fillStyle="rgba(5,3,18,0.72)";rr(ctx,W-w-12,44,w,25,12);ctx.fill();
    ctx.fillStyle=P.lan.connected?"#51ff8a":"#ffd76a";ctx.textAlign="left";ctx.fillText(label,W-w,60);
  }
  ctx.restore();
}
function beforeUpdate(dt){
  pollLan();
  if(P.lan.role==="host"&&P.lan.connected&&!lanTutorialPauseActive())applyRemoteInput(dt);
}
function afterUpdate(dt){
  if(state.mode!=="playing")return;
  trackPanels();updateTurrets(dt);updateVehicles(dt);updateStreakEntities(dt);
  for(const f of state.fighters){
    if(!isFinite(f.x))f.x=WORLD.w/2;
    if(!isFinite(f.y))f.y=WORLD.h/2;
    if(!isFinite(f.vx))f.vx=0;
    if(!isFinite(f.vy))f.vy=0;
    // beta.3: sem clamp inferior de y — prender em WORLD.h-36
    // impedia a morte/respawn de quem caía no espaço (flutuava vivo).
    f.x=clamp(f.x,24,WORLD.w-24);f.y=Math.max(f.y,36);
    if(f.alive&&f.y-(f.h||62)/2>WORLD.h+40){f.hp=0;kill(f,null,null);}
    f.hp=isFinite(f.hp)?clamp(f.hp,0,f.hpMax||100):(f.hpMax||100);
  }
  for(const n of P.notices)n.t-=dt;
  P.notices=P.notices.filter(n=>n.t>0);
  checkMission(dt);
  if(P.lan.role==="host"&&P.lan.connected){
    const net=lanNet();
    net.snapHz=lanSnapRateHz(state.fps,net.sendFails);
    P.lan.sendT-=dt;
    if(P.lan.sendT<=0){
      const ok=sendLan(lanEncodeSnapshot(snapshot()));
      net.sendFails=ok?0:net.sendFails+1;
      P.lan.sendT=1/net.snapHz;
    }
  }
}

/* ---------- multiplayer local Wi-Fi (host autoritativo) ---------- */
function lanBridge(){return window.SaltoZeroAndroid||null;}
function lanAvailable(){const b=lanBridge();return !!(b&&b.lanHost&&b.lanJoin&&b.lanSend&&b.lanPoll);}
function lanInfo(){
  try{return JSON.parse(lanBridge().lanInfo()||"{}");}catch(e){return {};}
}
function makeRoomCode(){
  const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let c="";
  for(let i=0;i<6;i++)c+=chars[Math.floor(Math.random()*chars.length)];
  return c;
}
function parseLanResult(raw){
  if(raw&&typeof raw==="object")return raw;
  try{return JSON.parse(raw||"{}");}catch(e){return {ok:false,message:String(raw||"")};}
}
function sendLan(obj){
  if(!lanAvailable()||!P.lan.role)return false;
  try{const r=parseLanResult(lanBridge().lanSend(JSON.stringify(obj)));return r.ok!==false;}catch(e){return false;}
}
function lanSelectedMap(){return MAPS.find(m=>m.id===P.lan.map)||MAPS.find(m=>m.id===settings.lastMap)||MAPS[0];}
function lanSelectedMode(){return MODES.find(m=>m.id===P.lan.mode)||modeById(settings.modeChoice);}
function setLanStatus(phase,title,detail){
  P.lan.phase=phase;P.lan.statusTitle=title||"";P.lan.statusDetail=detail||"";
  P.lan.error=phase==="error"?title:"";
}
function lanPlayersCount(){return P.lan.connected?2:(P.lan.role?1:0);}
/* Relação do convidado (equipes LAN): só o anfitrião escolhe, antes de
   iniciar; o convidado vê em tempo real (welcome/room/start/snap) e não
   altera. Trocar antes do start sincroniza na hora pelo canal "room". */
function lanRelation(){return P.lan.relation==="ally"?"ally":"opponent";}
function lanRelationLabel(rel){return rel==="ally"?"ALIADO":"OPONENTE";}
function lanRelationNote(modeId,rel){
  const ally=rel==="ally";
  if(modeId==="waves")return ally
    ?"Coop: vocês dois + 1 bot aliado contra as ondas."
    :"Convidado lidera as ondas contra o anfitrião + 2 bots aliados.";
  if(modeId==="teams"||modeId==="core")return ally
    ?"Mesma equipe: vocês + 3 bots contra 5 bots."
    :"Equipes opostas: cada um com 4 bots (5 contra 5).";
  if(modeId==="defend")return ally
    ?"Mesma equipe: segurar a área soma ponto para a equipe."
    :"Todos contra todos na área, como no solo.";
  return ally
    ?"Mesma equipe: placar de equipe 5 contra 5, sem fogo amigo."
    :"Todos contra todos, como no solo.";
}
function setLanRelation(rel){
  if(rel!=="ally"&&rel!=="opponent")return false;
  if(P.lan.role==="guest")return false; // convidado não altera
  if(state.mode==="playing"||state.mode==="paused")return false;
  if(P.lan.relation===rel)return true;
  P.lan.relation=rel;
  safeSfx("ui");
  syncLanRoomInfo(); // avisa o convidado em tempo real
  if(state.mode==="localMulti")renderLocal(null,{force:true});
  return true;
}
function applyLanRelation(rel){
  if(rel!=="ally"&&rel!=="opponent")return false;
  const changed=P.lan.relation!==rel;
  P.lan.relation=rel;
  if(changed&&P.lan.role==="guest"&&state.mode==="localMulti")renderLocal(null,{force:true});
  return changed;
}
function lanRelationHtml(){
  const rel=lanRelation(),mode=lanSelectedMode();
  const guest=P.lan.role==="guest";
  const btn=(value,icon,title,sub)=>
    "<button type='button' class='lan-relation-btn"+(rel===value?" sel":"")+
    "' data-lan-relation='"+value+"' aria-pressed='"+(rel===value)+"'"+
    (guest?" disabled":"")+"><b>"+icon+" "+title+"</b><small>"+sub+"</small></button>";
  return "<div id='lanRelationHost'><label>Jogador 2 entra como</label>"+
    "<div class='lan-relation'>"+
    btn("ally","🤝","ALIADO","mesma equipe")+
    btn("opponent","⚔","OPONENTE","equipe rival")+
    "</div><p class='lan-relation-note'>"+esc(lanRelationNote(mode.id,rel))+
    (guest?" O anfitrião escolhe; você só acompanha.":"")+"</p></div>";
}
function bindLanRelationButtons(){
  if(typeof document==="undefined"||!document.querySelectorAll)return;
  document.querySelectorAll("[data-lan-relation]").forEach(btn=>{
    if(btn._lanRelationBound)return;btn._lanRelationBound=true;
    btn.addEventListener("click",()=>setLanRelation(btn.dataset.lanRelation));
  });
}
/* LAN justo (v0.9.1): cada jogador usa a própria assistência no seu
   celular; a dificuldade efetiva dos bots é a maior entre a dificuldade
   do anfitrião e o mínimo exigido pela assistência mais forte dos dois.
   Ex.: convidado com Muito forte eleva os bots a Muito difícil mesmo se
   o anfitrião estiver no Normal — trava visível no lobby, sem aumento
   escondido além da dificuldade mostrada. */
function lanEffectiveDifficulty(){
  let idx=DIFFICULTY_ORDER.indexOf(settings.difficulty);
  for(const assist of [settings.aimAssist,P.lan.remoteAimAssist]){
    const cfg=AIM_ASSIST_LEVELS[assist];
    if(cfg)idx=Math.max(idx,DIFFICULTY_ORDER.indexOf(cfg.minDifficulty));
  }
  return DIFFICULTY_ORDER[clamp(idx,0,DIFFICULTY_ORDER.length-1)];
}
function refreshLanDifficulty(){
  if(P.lan.role==="host"&&P.lan.connected){
    const eff=lanEffectiveDifficulty();
    P.lan.effectiveDifficulty=eff;
    state.matchDifficulty=eff;
    sendLan({type:"difficulty",difficulty:eff,
      hostAimAssist:settings.aimAssist,hostDifficulty:settings.difficulty});
    return true;
  }
  if(P.lan.role==="guest"&&P.lan.effectiveDifficulty){
    state.matchDifficulty=P.lan.effectiveDifficulty;
    return true;
  }
  return false;
}
// Config de espada do convidado (automática + modelo da coleção):
// ele declara, o anfitrião valida e aplica no lutador remoto dele.
function applyRemoteSwordConfig(msg){
  if(!msg)return;
  if(typeof msg.autoSword==="boolean")P.lan.remoteAutoSword=msg.autoSword;
  if(msg.swordModel)P.lan.remoteSwordModel=sanitizeSwordModel(msg.swordModel);
  else if(msg.look&&msg.look.sword)P.lan.remoteSwordModel=sanitizeSwordModel(msg.look.sword);
  const r=state.fighters.find(f=>f.remote);
  if(r){
    if(P.lan.remoteAutoSword!=null)r.autoSword=P.lan.remoteAutoSword;
    if(P.lan.remoteSwordModel){
      r.swordModel=P.lan.remoteSwordModel;
      if(r.look)r.look.sword=P.lan.remoteSwordModel;
    }
  }
}
function onSwordConfigChanged(){
  if(player){player.autoSword=settings.autoSword;player.swordModel=settings.custom.sword;}
  if(P.lan.role==="guest"&&P.lan.connected)
    sendLan({type:"assist",aimAssist:settings.aimAssist,difficulty:settings.difficulty,
      autoSword:settings.autoSword,swordModel:settings.custom.sword});
}
function onAimAssistChanged(){
  if(P.lan.role==="guest"&&P.lan.connected)
    sendLan({type:"assist",aimAssist:settings.aimAssist,difficulty:settings.difficulty});
  refreshLanDifficulty();
  if(state.mode==="localMulti")renderLocal();
}
function lanDifficultyNote(){
  const eff=P.lan.role?lanEffectiveDifficulty():settings.difficulty;
  const mine=AIM_ASSIST_LEVELS[settings.aimAssist],theirs=AIM_ASSIST_LEVELS[P.lan.remoteAimAssist];
  return "Dificuldade dos bots: "+DIFFICULTY[eff].label+
    " · sua assistência: "+(mine?mine.label:settings.aimAssist)+
    (theirs?" · assistência do outro jogador: "+theirs.label:"")+
    (eff!==settings.difficulty?" (elevada pela assistência mais forte, para manter justo)":"");
}
function syncLanRoomInfo(){
  const b=lanBridge();
  if(b&&b.lanSetRoomInfo&&P.lan.role==="host"){
    try{b.lanSetRoomInfo(P.lan.map,P.lan.mode);}catch(e){}
  }
  if(P.lan.role==="host"&&P.lan.connected)
    sendLan({type:"room",map:P.lan.map,mode:P.lan.mode,players:lanPlayersCount(),
      relation:lanRelation()});
}
function lanMapArt(m){return "background:linear-gradient(145deg,"+m.theme.sky[1]+","+m.theme.sky[3]+" 72%);box-shadow:inset 0 -3px 0 "+m.theme.accent;}
function lanPickerHtml(kind){
  const isMap=kind==="map",selected=isMap?lanSelectedMap().id:lanSelectedMode().id;
  const items=isMap?MAPS:MODES;
  return "<div class='lan-picker-backdrop' id='lanPickerBackdrop'><div class='lan-picker' role='dialog' aria-label='Escolher "+(isMap?"mapa":"modo")+"'>"+
    "<div class='lan-picker-head'><div><h3>"+(isMap?"🗺 Escolha o mapa":"⚔ Escolha o modo")+"</h3><p>Toque numa opção para confirmar. Toque fora para fechar sem mudar.</p></div>"+
    "<button class='lan-picker-close' id='lanPickerClose' aria-label='Fechar'>×</button></div>"+
    "<div class='lan-option-grid"+(isMap?"":" modes")+"'>"+items.map(item=>
      "<button class='lan-option"+(item.id===selected?" sel":"")+"' data-lan-pick='"+kind+"' data-value='"+item.id+"'>"+
      (item.id===selected?"<span class='opt-check'>✓</span>":"")+
      (isMap?"<div class='opt-art' style='"+lanMapArt(item)+"'></div>":"<div class='opt-icon'>"+esc(item.icon||"◆")+"</div>")+
      "<b>"+esc(item.name)+"</b><small>"+esc(item.desc||"")+"</small></button>").join("")+"</div></div></div>";
}
function closeLanPicker(){P.lan.picker=null;const h=$("lanPickerHost");if(h)h.innerHTML="";}
function openLanPicker(kind){
  if(P.lan.role==="guest")return; // mapa/modo são escolha do anfitrião
  P.lan.picker=kind;const h=$("lanPickerHost");if(!h)return;
  h.innerHTML=lanPickerHtml(kind);
  const backdrop=$("lanPickerBackdrop"),close=$("lanPickerClose");
  if(close)close.addEventListener("click",closeLanPicker);
  if(backdrop)backdrop.addEventListener("click",e=>{if(e.target===backdrop)closeLanPicker();});
  h.querySelectorAll("[data-lan-pick]").forEach(btn=>btn.addEventListener("click",()=>{
    if(kind==="map"){P.lan.map=btn.dataset.value;settings.lastMap=P.lan.map;}
    else{P.lan.mode=btn.dataset.value;settings.modeChoice=P.lan.mode;}
    save();safeSfx("ui");closeLanPicker();syncLanRoomInfo();renderLocal();
  }));
}
/* Seleção de sala LAN robusta: tocar numa sala encontrada guarda a
   sala inteira em P.lan.selectedRoom (IP/mapa/modo/jogadores) e esse
   IP só sai ao entrar, cancelar a seleção ou sair da tela. O input
   manual vazio NUNCA sobrescreve o IP selecionado (era o bug do
   vídeo: captureLanInputs apagava P.lan.host a cada render do
   polling e a sala "sumia" ao digitar o código). O código digitado
   também persiste entre renders/polling/expiração da descoberta. */
function lanRoomKey(r){return r?String(r.roomId||r.ip||""):"";}
function selectLanRoom(room){
  if(!room||!room.ip)return null;
  P.lan.selectedRoom={ip:String(room.ip),port:room.port||P.lan.port,map:room.map||P.lan.map,
    mode:room.mode||P.lan.mode,players:room.players||1,roomId:room.roomId||room.ip,
    seenAt:room.seenAt||Date.now(),selectedAt:Date.now()};
  P.lan.host=P.lan.selectedRoom.ip;
  if(room.map)P.lan.map=room.map;
  if(room.mode)P.lan.mode=room.mode;
  return P.lan.selectedRoom;
}
function clearLanSelection(){
  P.lan.selectedRoom=null;
  P.lan.host=P.lan.manualHost||"";
}
function cancelLanSelection(){
  const hadRole=!!P.lan.role,hadSel=!!P.lan.selectedRoom;
  closeLan(true);clearLanSelection();P.lan.joinCode="";
  const codeEl=$("lanCode");if(codeEl)codeEl.value=""; // senão o capture do render restaura
  setLanStatus("idle",hadRole?"Conexão local encerrada.":hadSel?"Seleção cancelada.":"Conexão local encerrada.",
    "Você pode criar uma sala ou entrar em outra.");
  startLanDiscovery();renderLocal(null,{force:true});
}
function lanEffectiveHost(){
  if(P.lan.selectedRoom&&P.lan.selectedRoom.ip)return P.lan.selectedRoom.ip;
  return String(P.lan.manualHost||P.lan.host||"").trim();
}
function captureLanInputs(){
  const ip=$("lanHostIp"),code=$("lanCode");
  if(code)P.lan.joinCode=String(code.value||"").trim().toUpperCase();
  if(ip){
    P.lan.manualHost=String(ip.value||"").trim();
    const det=ip.closest?ip.closest("details"):null;
    if(det)P.lan.manualOpen=!!det.open;
  }
  // com sala selecionada, o IP dela manda — manual vazio não apaga
  P.lan.host=lanEffectiveHost();
}
function lanTyping(){
  const a=typeof document!=="undefined"?document.activeElement:null;
  return !!(a&&(a.id==="lanCode"||a.id==="lanHostIp"));
}
function lanVisibleRooms(){
  const now=Date.now();
  const rooms=(P.lan.rooms||[]).filter(r=>now-r.seenAt<6500&&!P.lan.localIps.includes(r.ip));
  const sel=P.lan.selectedRoom;
  if(sel&&!P.lan.localIps.includes(sel.ip)&&
     !rooms.some(r=>lanRoomKey(r)===lanRoomKey(sel)||r.ip===sel.ip))
    rooms.unshift(Object.assign({},sel,{stale:true})); // selecionada não some ao expirar
  return rooms;
}
function lanSelectedHtml(){
  const sel=P.lan.selectedRoom;
  if(!sel)return "<div id='lanSelectedHost'></div>";
  const rm=MAPS.find(m=>m.id===sel.map),rmode=MODES.find(m=>m.id===sel.mode);
  const stale=Date.now()-(sel.seenAt||0)>=6500;
  return "<div id='lanSelectedHost'><div class='lan-selected' role='status'>"+
    "<span class='lan-selected-dot'></span><span class='lan-selected-main'><b>Sala selecionada · IP "+esc(sel.ip)+"</b>"+
    "<small>"+esc((rm?rm.name:sel.map||"Mapa")+" · "+(rmode?rmode.name:sel.mode||"Modo")+
      " · "+(sel.players||1)+"/2 jogadores")+
    (P.lan.role==="guest"&&P.lan.connected?" · conectado ✓":
     P.lan.phase==="connecting"?" · conectando…":
     stale?" · aguardando o anúncio da sala de novo (IP guardado)":" · digite o código e toque em ENTRAR")+
    "</small></span>"+
    (P.lan.connected?"":"<button type='button' class='lan-selected-cancel' id='btnLanCancelSel'>CANCELAR</button>")+
    "</div></div>";
}
function lanDiscoveryHtml(available,rooms){
  if(P.lan.role==="guest"&&P.lan.connected)return "<div id='lanDiscoveryHost'></div>";
  const sel=P.lan.selectedRoom;
  return "<div id='lanDiscoveryHost'><div class='lan-discovery'><h4>📡 Salas encontradas nesta rede</h4>"+
    (rooms.length?rooms.map((r,i)=>{
      const rm=MAPS.find(m=>m.id===r.map),rmode=MODES.find(m=>m.id===r.mode);
      const isSel=!!(sel&&(lanRoomKey(r)===lanRoomKey(sel)||r.ip===sel.ip));
      return "<button class='lan-found"+(isSel?" sel":"")+"' data-room-index='"+i+"' aria-pressed='"+(isSel?"true":"false")+"'><span>⌁</span><span><b>Sala do SALTO ZERO"+(isSel?" · selecionada ✓":"")+"</b><small>"+
        esc((rm?rm.name:r.map||"Mapa")+" · "+(rmode?rmode.name:r.mode||"Modo")+" · IP "+r.ip+" · "+(r.players||1)+"/2 jogadores"+(r.stale?" · IP guardado":""))+
        "</small></span><span class='found-go'>"+(isSel?"SELECIONADA":"ENTRAR ›")+"</span></button>";}).join("")
      :"<div class='lan-searching'>"+(available?"Procurando salas… o anfitrião precisa tocar em CRIAR SALA no outro celular, na mesma rede Wi-Fi.":"Descoberta disponível só no APK Android.")+"</div>")+"</div></div>";
}
function lanStatusHtml(available,ips){
  const phase=P.lan.phase||"idle";
  let title=P.lan.statusTitle,detail=P.lan.statusDetail;
  if(!title){
    if(!available){title="Multiplayer local só no APK Android";detail="No navegador esta tela não finge conectar. Abra o SALTO ZERO no celular.";}
    else if(P.lan.role==="host"&&P.lan.connected){title="Jogador 2 conectado ✓";detail="Sala pronta: "+lanSelectedMap().name+" · "+lanSelectedMode().name+" · Jogador 2 como "+lanRelationLabel(lanRelation())+". Toque em INICIAR COM JOGADOR 2.";}
    else if(P.lan.role==="host"){title="Sala criada — aguardando o outro celular";detail="No outro celular, abra LOCAL: a sala deve aparecer em “Salas encontradas”. Ele toca nela e digita o código abaixo.";}
    else if(P.lan.role==="guest"&&P.lan.connected){title="Conectado ao anfitrião ✓";detail="Aguardando o anfitrião iniciar: "+lanSelectedMap().name+" · "+lanSelectedMode().name+" · você entra como "+lanRelationLabel(lanRelation())+".";}
    else if(P.lan.role==="guest"||phase==="connecting"){title="Conectando ao anfitrião…";detail="IP "+lanEffectiveHost()+" · conferindo o código da sala.";}
    else if(P.lan.selectedRoom){title="Sala selecionada: "+P.lan.selectedRoom.ip;detail="Digite o código de 6 caracteres mostrado no celular anfitrião e toque em ENTRAR NA SALA.";}
    else{title="Pronto para jogar em dois celulares";detail="Um celular cria a sala. O outro entra pela lista de salas encontradas e confirma com o código. Bots completam as vagas.";}
  }
  const cls=phase==="error"?" error":P.lan.connected?" connected":P.lan.role||phase==="connecting"?" waiting":"";
  return "<div id='lanStatusHost'><div class='local-status"+cls+"' aria-live='polite'><span class='lan-dot'></span><div><b>"+esc(title)+"</b><small>"+esc(detail)+
    ((ips.length&&!detail.includes(ips[0]))?" IP deste aparelho: "+ips.join(" · ")+".":ips.length?"":" Nenhum IP Wi-Fi encontrado — confira se o Wi-Fi está ligado.")+"</small></div></div></div>";
}
/* Teclado virtual: visualViewport mede a área visível de verdade;
   a classe keyboard-open encolhe o painel para a área acima do
   teclado (rolável, sem pular/sobrepor) e os botões de ação ficam
   acessíveis. Sem visualViewport, cai para o resize da janela. */
function updateKeyboardViewport(){
  if(typeof window==="undefined"||typeof document==="undefined")return false;
  const vv=window.visualViewport||null;
  const vh=vv?vv.height:(window.innerHeight||0);
  // alguns WebViews encolhem o próprio innerHeight com o teclado:
  // guarda a maior altura vista (por largura/orientação) como base
  if(window._szVvWidth!==window.innerWidth){
    window._szVvWidth=window.innerWidth;window._szVvBaseline=window.innerHeight||vh;
  }
  window._szVvBaseline=Math.max(window._szVvBaseline||0,window.innerHeight||vh);
  const kb=vv?Math.max(0,(window.innerHeight||vh)-vv.height-(vv.offsetTop||0),
    window._szVvBaseline-vv.height-(vv.offsetTop||0)):0;
  const wasOpen=!!(document.documentElement&&document.documentElement.classList&&
    document.documentElement.classList.contains("keyboard-open"));
  const open=kb>120&&lanTyping();
  const root=document.documentElement;
  if(root&&root.style&&root.style.setProperty){
    root.style.setProperty("--vv-height",Math.round(vh)+"px");
    root.style.setProperty("--kb-height",Math.round(open?kb:0)+"px");
  }
  for(const el of [root,document.body,$("wrap"),$("localMulti")]){
    if(el&&el.classList)el.classList.toggle("keyboard-open",open);
  }
  if(open&&!wasOpen&&document.activeElement&&document.activeElement.scrollIntoView){
    const el=document.activeElement;
    setTimeout(()=>{try{el.scrollIntoView({block:"center",behavior:"smooth"});}catch(e){}},80);
  }
  return open;
}
function lanScrollInputIntoView(el){
  updateKeyboardViewport();
  if(el&&el.scrollIntoView){
    try{el.scrollIntoView({block:"center",behavior:"smooth"});}catch(e){try{el.scrollIntoView();}catch(_){}}
  }
}
function bindLanInputs(){
  const code=$("lanCode"),ip=$("lanHostIp");
  if(code&&!code._lanBound){
    code._lanBound=true;
    code.addEventListener("input",()=>{
      const pos=code.selectionStart;
      P.lan.joinCode=String(code.value||"").trim().toUpperCase();
      const up=P.lan.joinCode;
      if(code.value!==up){code.value=up;
        try{code.setSelectionRange(pos,pos);}catch(e){}}
    });
    code.addEventListener("focus",()=>setTimeout(()=>lanScrollInputIntoView(code),60));
    code.addEventListener("blur",()=>setTimeout(updateKeyboardViewport,60));
  }
  if(ip&&!ip._lanBound){
    ip._lanBound=true;
    ip.addEventListener("input",()=>{
      P.lan.manualHost=String(ip.value||"").trim();
      // digitar um IP manual diferente é trocar de sala de propósito
      if(P.lan.selectedRoom&&P.lan.manualHost&&P.lan.manualHost!==P.lan.selectedRoom.ip){
        P.lan.selectedRoom=null;
        setLanStatus("idle","IP manual: "+P.lan.manualHost,"Confira o código do anfitrião e toque em ENTRAR NA SALA.");
        updateLocalDynamic();
      }
      P.lan.host=lanEffectiveHost();
    });
    ip.addEventListener("focus",()=>setTimeout(()=>lanScrollInputIntoView(ip),60));
    ip.addEventListener("blur",()=>setTimeout(updateKeyboardViewport,60));
  }
  const det=ip&&ip.closest?ip.closest("details"):null;
  if(det&&!det._lanBound){det._lanBound=true;
    det.addEventListener("toggle",()=>{P.lan.manualOpen=!!det.open;});}
}
function bindLanRoomButtons(rooms){
  if(typeof document==="undefined"||!document.querySelectorAll)return;
  document.querySelectorAll("[data-room-index]").forEach(btn=>{if(btn._lanRoomBound)return;btn._lanRoomBound=true;
    btn.addEventListener("click",()=>{
    const room=rooms[Number(btn.dataset.roomIndex)];if(!room)return;
    selectLanRoom(room);
    setLanStatus("idle","Sala selecionada: "+room.ip,"Agora digite o código de 6 caracteres mostrado no celular anfitrião e toque em ENTRAR NA SALA.");
    renderLocal(null,{force:true});
    const code=$("lanCode");if(code)code.focus();
    });});
  const cancel=$("btnLanCancelSel");
  if(cancel&&!cancel._lanBound){cancel._lanBound=true;cancel.addEventListener("click",cancelLanSelection);}
}
/* Atualização parcial (polling/descoberta enquanto digita): troca só
   status, sala selecionada, lista e botões — os inputs, o foco, a
   seleção do cursor e a rolagem ficam intactos. */
function updateLocalDynamic(){
  const host=$("localContent");
  if(!host||!$("lanCode"))return false;
  const available=lanAvailable(),info=available?lanInfo():{};
  const ips=(info.ips||info.addresses||[]).filter(Boolean);
  if(ips.length)P.lan.localIps=ips;
  const rooms=lanVisibleRooms();
  const setHtml=(id,html)=>{const el=$(id);if(el&&el.outerHTML!==html)el.outerHTML=html;};
  setHtml("lanStatusHost",lanStatusHtml(available,ips));
  setHtml("lanSelectedHost",lanSelectedHtml());
  setHtml("lanDiscoveryHost",lanDiscoveryHtml(available,rooms));
  setHtml("lanRelationHost",lanRelationHtml());
  bindLanRelationButtons();
  const join=$("btnLanJoin"),close=$("btnLanClose"),start=$("btnLanStart"),hostBtn=$("btnLanHost");
  if(join){
    join.disabled=!(available&&!P.lan.connected&&P.lan.phase!=="connecting");
    join.textContent=P.lan.phase==="connecting"?"CONECTANDO…":P.lan.role==="guest"&&P.lan.connected?"CONECTADO ✓":"ENTRAR NA SALA";
  }
  if(close){
    close.disabled=!(P.lan.role||P.lan.selectedRoom);
    close.textContent=P.lan.role?"ENCERRAR CONEXÃO":P.lan.selectedRoom?"CANCELAR SELEÇÃO":"ENCERRAR CONEXÃO";
  }
  if(start)start.disabled=!(P.lan.role==="host"&&P.lan.connected);
  if(hostBtn){hostBtn.disabled=!(available&&!P.lan.role);
    hostBtn.textContent=P.lan.role==="host"?"SALA CRIADA ✓":"CRIAR SALA";}
  bindLanRoomButtons(rooms);
  return true;
}
function renderLocal(status,opts){
  captureLanInputs();
  if(typeof status==="string"&&status)setLanStatus(P.lan.connected?"connected":P.lan.role?"waiting":"idle",status,"");
  // digitando: nunca reconstruir a tela (mataria foco/teclado/cursor)
  if(!(opts&&opts.force)&&lanTyping()&&updateLocalDynamic())return;
  const available=lanAvailable(),info=available?lanInfo():{};
  const ips=(info.ips||info.addresses||[]).filter(Boolean);
  if(ips.length)P.lan.localIps=ips;
  if(!P.lan.map)P.lan.map=settings.lastMap||"aurora";
  if(!P.lan.mode)P.lan.mode=settings.modeChoice||"arena";
  const map=lanSelectedMap(),mode=lanSelectedMode();
  const hostIp=P.lan.role==="host"?(P.lan.hostIp||ips[0]||""):"";
  const rooms=lanVisibleRooms();
  const step=!P.lan.role?1:P.lan.connected?3:2;
  // preserva rolagem do card/painéis num render completo
  const card=document.querySelector?document.querySelector("#localMulti .local-card"):null;
  const scrolls=[];
  if(card)scrolls.push([card,card.scrollTop]);
  if(document.querySelectorAll)document.querySelectorAll("#localMulti .local-panel")
    .forEach((el,i)=>scrolls.push([i,el.scrollTop]));
  const roomCard=P.lan.role==="host"?
    "<div class='lan-room-card'><div class='room-label'>Sala aberta · passe para o outro jogador</div>"+
    "<div class='lan-room-ip'>IP "+esc(hostIp||"procurando…")+"</div>"+
    "<div class='lan-room-code'>"+esc(P.lan.code||"------")+"</div>"+
    "<div>"+esc(map.name)+" · "+esc(mode.name)+" · Jogador 2: <b>"+lanRelationLabel(lanRelation())+"</b></div>"+
    "<div class='lan-players'><span class='on'>Jogadores: "+lanPlayersCount()+"/2 · você é o anfitrião</span><span class='"+(P.lan.connected?"on":"")+"'>"+(P.lan.connected?"● Jogador 2 conectado":"○ Aguardando jogador 2")+"</span></div></div>":"";
  $("localContent").innerHTML=
    lanStatusHtml(available,ips)+
    "<div class='lan-steps'><span class='"+(step>=1?"on":"")+"'>1 · Criar ou encontrar</span><span class='"+(step>=2?"on":"")+"'>2 · Conectar</span><span class='"+(step>=3?"on":"")+"'>3 · Iniciar</span></div>"+
    "<div class='local-grid"+(P.lan.role==="host"?" host-active":P.lan.role==="guest"?" guest-active":"")+"'><div class='local-panel'><h3>"+
    (P.lan.role==="guest"?"Sala do anfitrião · você é o Jogador 2 ("+lanRelationLabel(lanRelation())+")":"1 · Criar sala neste celular")+"</h3>"+
    "<p>Este aparelho será o anfitrião. O outro jogador entra de <b>outro celular</b>, na mesma rede Wi-Fi.</p>"+
    // convidado só acompanha: mapa/modo/equipe são escolha do anfitrião
    "<label>Mapa</label><button class='lan-picker-btn' id='btnLanMap'"+(P.lan.role==="guest"?" disabled":"")+"><span class='pick-swatch' style='"+lanMapArt(map)+"'></span><span><b>"+esc(map.name)+"</b><small>"+esc(map.desc)+"</small></span><span class='pick-arrow'>›</span></button>"+
    "<label>Modo</label><button class='lan-picker-btn' id='btnLanMode'"+(P.lan.role==="guest"?" disabled":"")+"><span class='pick-icon'>"+esc(mode.icon||"◆")+"</span><span><b>"+esc(mode.name)+"</b><small>"+esc(mode.desc)+"</small></span><span class='pick-arrow'>›</span></button>"+
    lanRelationHtml()+
    roomCard+
    "<button id='btnLanHost' class='btn primary' "+(available&&!P.lan.role?"":"disabled")+">"+(P.lan.role==="host"?"SALA CRIADA ✓":"CRIAR SALA")+"</button>"+
    "<button id='btnLanStart' class='btn' "+(P.lan.role==="host"&&P.lan.connected?"":"disabled")+">INICIAR COM JOGADOR 2</button>"+
    "<button id='btnLanSolo' class='btn lan-solo'>"+(P.lan.soloConfirm?"CONFIRMAR: JOGAR SÓ COM BOTS":"JOGAR SÓ COM BOTS")+"</button></div>"+
    "<div class='local-panel'><h3>2 · Entrar de outro celular</h3>"+
    "<p>Toque numa sala encontrada e digite o código mostrado no celular anfitrião.</p>"+
    lanSelectedHtml()+
    lanDiscoveryHtml(available,rooms)+
    "<label>Código da sala</label><input id='lanCode' maxlength='6' autocapitalize='characters' autocomplete='off' enterkeyhint='go' placeholder='Digite o código do anfitrião' value='"+esc(P.lan.joinCode||"")+"'>"+
    "<details class='lan-manual'"+(P.lan.manualOpen||(!P.lan.selectedRoom&&P.lan.manualHost)?" open":"")+"><summary>Não achou a sala? Digitar IP manualmente</summary>"+
    "<label>IP do anfitrião</label><input id='lanHostIp' inputmode='decimal' autocomplete='off' enterkeyhint='go' placeholder='Ex.: 192.168.1.25' value='"+esc(P.lan.manualHost||"")+"'></details>"+
    "<div class='lan-actions'><button id='btnLanJoin' class='btn primary' "+(available&&!P.lan.connected&&P.lan.phase!=="connecting"?"":"disabled")+">"+
      (P.lan.phase==="connecting"?"CONECTANDO…":P.lan.role==="guest"&&P.lan.connected?"CONECTADO ✓":"ENTRAR NA SALA")+"</button>"+
    "<button id='btnLanClose' class='btn' "+(P.lan.role||P.lan.selectedRoom?"":"disabled")+">"+
      (P.lan.role?"ENCERRAR CONEXÃO":P.lan.selectedRoom?"CANCELAR SELEÇÃO":"ENCERRAR CONEXÃO")+"</button></div></div></div>"+
    "<p class='feature-sub'>"+esc(lanDifficultyNote())+"</p>"+
    "<p class='feature-sub'>Sem servidor na internet e sem conta. Se o roteador isolar os aparelhos (isolamento de cliente), a descoberta/conexão pode falhar mesmo no mesmo Wi-Fi; nesse caso, use o hotspot de um dos celulares.</p>"+
    "<div id='lanPickerHost'></div>";
  const on=(id,fn)=>{const el=$(id);if(el)el.addEventListener("click",fn);};
  on("btnLanMap",()=>openLanPicker("map"));
  on("btnLanMode",()=>openLanPicker("mode"));
  on("btnLanHost",hostLan);
  on("btnLanJoin",()=>joinLan());
  on("btnLanStart",startLanMatch);
  on("btnLanSolo",startSoloFromLan);
  on("btnLanClose",cancelLanSelection);
  bindLanInputs();
  bindLanRoomButtons(rooms);
  bindLanRelationButtons();
  for(const [key,top] of scrolls){
    if(typeof key==="number"){
      const panels=document.querySelectorAll?document.querySelectorAll("#localMulti .local-panel"):[];
      if(panels[key])panels[key].scrollTop=top;
    }else if(key)key.scrollTop=top;
  }
  if(P.lan.picker)openLanPicker(P.lan.picker);
  updateKeyboardViewport();
}
function startLanDiscovery(){
  const b=lanBridge();
  if(!lanAvailable()||P.lan.role||P.lan.discovering)return;
  if(b&&b.lanDiscoverStart){try{const r=parseLanResult(b.lanDiscoverStart());P.lan.discovering=r.ok!==false;}catch(e){P.lan.discovering=false;}}
}
function stopLanDiscovery(){
  const b=lanBridge();
  if(b&&b.lanDiscoverStop){try{b.lanDiscoverStop();}catch(e){}}
  P.lan.discovering=false;
}
function openLocal(){
  if(!P.lan.map)P.lan.map=settings.lastMap||"aurora";
  if(!P.lan.mode)P.lan.mode=settings.modeChoice||"arena";
  openPrivateScreen("localMulti","localMulti");
  startLanDiscovery();renderLocal();
}
function hostLan(){
  if(!lanAvailable()||P.lan.role)return;
  captureLanInputs();stopLanDiscovery();clearLanSelection();
  P.lan.role="host";P.lan.code=makeRoomCode();P.lan.connected=false;P.lan.error="";P.lan.soloConfirm=false;
  setLanStatus("creating","Criando sala…","Abrindo a conexão local neste celular.");
  renderLocal();
  const result=parseLanResult(lanBridge().lanHost(P.lan.port,P.lan.code));
  const ok=result.ok!==false;
  if(ok){
    if(result.code)P.lan.code=result.code;
    P.lan.hostIp=result.ip||(result.ips&&result.ips[0])||P.lan.localIps[0]||"";
    if(result.ips)P.lan.localIps=result.ips;
    syncLanRoomInfo();
    setLanStatus("waiting","Sala criada — aguardando o outro celular",
      "No outro celular, abra LOCAL, toque na sala encontrada e digite o código "+P.lan.code+".");
  }else{
    P.lan.role=null;P.lan.code="";
    setLanStatus("error",result.message||"Não foi possível criar a sala.","Confira se o Wi-Fi está ligado e tente de novo.");
    startLanDiscovery();
  }
  renderLocal();
}
function lanErrorTitle(ev){
  const code=ev&&(ev.error||ev.reason||ev.code);
  return {auth_failed:"Código errado — confira o código da sala.",
    room_full:"Sala cheia — já tem 2 jogadores.",
    host_closed:"Anfitrião saiu — a sala foi encerrada.",
    closed:"Anfitrião saiu — a sala foi encerrada.",
    connect_timeout:"Não conectou a tempo — confira o mesmo Wi-Fi.",
    connection_refused:"Ninguém respondeu nesse IP.",
    host_unreachable:"Anfitrião não encontrado nesta rede."}[code]||"";
}
function joinLan(room){
  if(!lanAvailable())return;
  captureLanInputs();
  if(room&&room.ip)selectLanRoom(room);
  const host=lanEffectiveHost();
  const code=(P.lan.joinCode||"").trim().toUpperCase();
  if(P.lan.role==="host"){
    setLanStatus("error","Você já é o anfitrião desta sala.",
      "Não dá para entrar na própria sala no mesmo celular. O jogador 2 precisa abrir o jogo em outro aparelho, na mesma rede Wi-Fi, tocar na sala encontrada e digitar o código "+P.lan.code+".");
    renderLocal(null,{force:true});return;
  }
  if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)){
    setLanStatus("error","Falta o IP do anfitrião.","Toque numa sala encontrada ou abra “Digitar IP manualmente” e copie o IP mostrado no outro celular.");
    renderLocal(null,{force:true});return;
  }
  if(P.lan.localIps.includes(host)){
    setLanStatus("error","Esse IP é deste próprio celular.",
      "Entrar na própria sala não cria um segundo jogador. Use outro celular na mesma rede Wi-Fi para o jogador 2.");
    renderLocal(null,{force:true});return;
  }
  if(!/^[A-Z0-9]{6}$/.test(code)){
    setLanStatus("error","Código incompleto.","Digite os 6 caracteres mostrados no celular anfitrião. A sala selecionada continua guardada.");
    renderLocal();const el=$("lanCode");if(el)el.focus();return;
  }
  closeLan(false);stopLanDiscovery();
  P.lan.role="guest";P.lan.host=host;P.lan.joinCode=code;P.lan.connected=false;P.lan.error="";P.lan.guestStarted=false;
  setLanStatus("connecting","Conectando ao anfitrião…","IP "+host+" · conferindo o código da sala.");
  renderLocal(null,{force:true});
  const result=parseLanResult(lanBridge().lanJoin(host,P.lan.port,code));
  if(result.ok===false){
    P.lan.role=null;P.lan.phase="error";
    setLanStatus("error",lanErrorTitle(result)||result.message||"Não foi possível conectar.",
      "A sala selecionada e o código continuam guardados: confira e toque em ENTRAR NA SALA de novo.");
    startLanDiscovery();renderLocal(null,{force:true});
  }
}
function closeLan(notifyPeer){
  if(P.lan.role&&notifyPeer)sendLan({type:"bye"});
  try{if(lanBridge()&&lanBridge().lanClose)lanBridge().lanClose();}catch(e){}
  if(P.lan.role==="guest")P.lan.relation="opponent";
  resetLanNet();
  P.lan.tutorialPause={local:false,remote:false,by:null,seq:0,pausedForRemote:false};P.lan.pending={};P.lan.role=null;P.lan.connected=false;P.lan.remoteName="";P.lan.remoteAimAssist=null;P.lan.remoteDifficulty=null;P.lan.remoteAutoSword=null;P.lan.remoteSwordModel=null;P.lan.effectiveDifficulty=null;P.lan.lastInput=null;P.lan.guestStarted=false;
  P.lan.code="";P.lan.hostIp="";P.lan.soloConfirm=false;P.lan.phase="idle";P.lan.statusTitle="";P.lan.statusDetail="";
  for(const f of state.fighters)if(f.remote){f.remote=false;f.remoteInput=null;f.name=f._botName||f.name;}
}
function startSoloFromLan(){
  if(P.lan.role&&!P.lan.soloConfirm){
    P.lan.soloConfirm=true;
    setLanStatus("waiting","Jogar só com bots?","Isso encerra a sala local e nenhum outro jogador entra. Toque de novo para confirmar.");
    renderLocal();return;
  }
  const map=P.lan.map||settings.lastMap||"aurora",mode=P.lan.mode||settings.modeChoice||"arena";
  closeLan(true);clearLanSelection();stopLanDiscovery();P.mission=null;P.missionState=null;
  startGame(map,mode);
  notice("Partida só com bots (sem jogador local)","#ffd76a",3.5);
}
function startLanMatch(){
  if(P.lan.role!=="host"||!P.lan.connected)return;
  P.mission=null;P.missionState=null;
  setLanStatus("starting","Iniciando partida…","Jogador 2 conectado · bots completam as vagas.");
  startGame(P.lan.map||settings.lastMap||"aurora",P.lan.mode||settings.modeChoice||"arena");
}
function setupLanMatch(){
  const remote=state.fighters.find(f=>!f.isPlayer);
  if(remote){
    remote._botName=remote.name;remote.remote=true;remote.name=P.lan.remoteName||"Jogador 2";
    if(P.lan.remoteLook)remote.look=sanitizeCustom(P.lan.remoteLook);
    remote.character=remote.look.character;remote.skin=remote.look.skin;
    remote.body=remote.look.primary;remote.accent=remote.look.detail;remote.visor=remote.look.visor;
    remote.swordModel=P.lan.remoteSwordModel||remote.look.sword;
    remote.autoSword=P.lan.remoteAutoSword!=null?P.lan.remoteAutoSword:true;
    applyHumanSpawn(remote); // nasceu como bot: vira humano (100/3s)
    remote.remoteInput={move:0,aim:Math.PI,firing:false,jump:false};
  }
  syncLanRoomInfo();P.lan.effectiveDifficulty=lanEffectiveDifficulty();state.matchDifficulty=P.lan.effectiveDifficulty;
  resetLanNet();P.lan.sendT=0;
  sendLan({type:"start",map:currentMap.id,mode:state.matchMode,hostName:"Gabriel",hostLook:settings.custom,
    relation:lanRelation(),
    aimAssist:settings.aimAssist,difficulty:settings.difficulty,effectiveDifficulty:P.lan.effectiveDifficulty,
    autoSword:settings.autoSword,swordModel:settings.custom.sword});
  notice("Multiplayer local iniciado · Jogador 2 como "+lanRelationLabel(lanRelation())+" · bots completam as vagas","#51ff8a",3.5);
}
function applyRemoteInput(dt){
  const f=state.fighters.find(x=>x.remote);
  if(!f||!f.alive||!f.remoteInput)return;
  const inp=f.remoteInput;
  // beta.3: sem pacote novo há >0,4s, o convidado para (antes o
  // último move/firing valia para sempre se o envio travasse).
  if(inp._at&&lanNowMs()-inp._at>400){
    inp.move=0;inp.firing=false;inp.jump=false;
  }
  // input chega a 30/s: suaviza degraus de movimento/mira entre pacotes
  // (resposta rápida, sem tranco visual no anfitrião nem no snapshot)
  const step=Math.max(0,Math.min(dt||0,0.1));
  const moveTarget=clamp(Number(inp.move)||0,-1,1);
  f.ai.moveDir=lerp(f.ai.moveDir||0,moveTarget,1-Math.exp(-18*step));
  if(Math.abs(f.ai.moveDir)<0.02&&moveTarget===0)f.ai.moveDir=0;
  if(typeof inp.aim==="number"){
    f.aim+=angDiff(inp.aim,f.aim)*(1-Math.exp(-24*step));
    f.facing=Math.cos(inp.aim)>=0?1:-1;
  }
  if(inp.jump&&!inp._jumpHeld){
    if(f.vehicleId)f._mechaJump=true; // pulo pesado do mecha, não do piloto
    else if(!f.turretId)jump(f);
  }
  inp._jumpHeld=!!inp.jump;
  if(inp.firing&&!f.vehicleId)tryShoot(f);
  if(inp.dash){doDash(f);inp.dash=false;}
  if(inp.melee){doMelee(f);inp.melee=false;}
  if(inp.ability){doAbility(f);inp.ability=false;}
  if(inp.use){useInteract(f);inp.use=false;}
  // troca pedida pelo convidado: completa (animação/cooldown/recarga
  // cancelada), igual ao toque no card local — privado.10
  if(inp.weapon&&f.inv[inp.weapon]&&!f.turretId&&!f.vehicleId&&f.weapon!==inp.weapon)
    selectWeapon(f,inp.weapon);
}
/* ---------- netcode LAN suave (pós-v0.9.3) ----------
   Host autoritativo continua, mas o convidado não teleporta mais a cada
   snapshot: host manda snapshot adaptativo (30/s normal, 24/20 com FPS
   baixo ou falha de envio) com seq+timestamp monotônico; convidado
   descarta atrasado/fora de ordem, estima o relógio do host (filtro de
   mínimo), guarda buffer curto e desenha entidades remotas/bots/mecha/
   torreta/projéteis interpoladas ~80-170ms atrás do presente (atraso
   cresce com jitter), extrapolando no máximo 130ms quando falta
   snapshot (perda/atraso) e depois segurando a posição. O próprio
   personagem é previsto localmente e reconciliado com correção suave
   limitada (sem rubberband; teleporte só em respawn/erro enorme).
   Estado não-posicional (vida/escudo/placar/inventário/evento) aplica
   na hora, sem esperar o buffer. Métricas em P.lan.net.metrics e
   lanNetStats() para testes/capturas da integração. */
const LAN_NET={snapHz:30,snapHzMid:24,snapHzLow:20,inputHz:30,
  interpBaseMs:80,interpMaxMs:170,extrapolateMs:130,bufferMax:32,
  teleportDist:340,correctionRate:9,correctionMaxSpeed:460};
function lanNowMs(){
  return (typeof performance!=="undefined"&&performance.now)?performance.now():Date.now();
}
function freshLanNet(){
  return {buffer:[],lastSeq:0,lastTs:0,lastRecvAt:0,offsetMs:null,
    jitterMs:0,intervalMs:1000/LAN_NET.snapHz,interpMs:LAN_NET.interpBaseMs,
    received:0,discarded:0,extrapolated:0,teleports:0,bulletSeq:0,
    correction:{x:0,y:0},predHistory:[],inputSeq:0,lastInputSeq:0,
    actionSeq:0,pendingActions:[],lastActionId:0,sendFails:0,
    lastSentSnap:null,lastRecvFull:null,lastInputAtGuest:null,
    pingMs:null,pingJitterMs:0,seqGaps:0,seqExpected:0,snapBytes:0,snapCount:0,
    snapHz:LAN_NET.snapHz,guestJitterMs:0,guestInterpMs:0,
    metrics:{maxStep:0,errSum:0,errN:0,maxErr:0,lastErr:0}};
}
function lanNet(){if(!P.lan.net)P.lan.net=freshLanNet();return P.lan.net;}
function resetLanNet(){P.lan.net=freshLanNet();return P.lan.net;}
function lanSnapRateHz(fps,sendFails){
  if(sendFails>=3)return LAN_NET.snapHzLow;
  if(fps&&fps<35)return LAN_NET.snapHzLow;
  if(fps&&fps<50)return LAN_NET.snapHzMid;
  return LAN_NET.snapHz;
}
function lanNetStats(){
  const n=lanNet();
  return {snapHz:n.snapHz,inputHz:LAN_NET.inputHz,interpMs:Math.round(n.interpMs),
    jitterMs:Math.round(n.jitterMs*10)/10,received:n.received,discarded:n.discarded,
    extrapolated:n.extrapolated,teleports:n.teleports,buffer:n.buffer.length,
    meanErr:n.metrics.errN?Math.round(n.metrics.errSum/n.metrics.errN*10)/10:0,
    maxErr:Math.round(n.metrics.maxErr*10)/10,
    maxCorrectionStep:Math.round(n.metrics.maxStep*10)/10,
    guestJitterMs:n.guestJitterMs,guestInterpMs:n.guestInterpMs,
    pingMs:n.pingMs==null?null:Math.round(n.pingMs),
    pingJitterMs:Math.round(n.pingJitterMs*10)/10,
    lossPct:n.seqExpected?Math.round(1000*n.seqGaps/n.seqExpected)/10:0,
    avgSnapBytes:n.snapCount?Math.round(n.snapBytes/n.snapCount):0};
}
/* Amostra o buffer no instante de renderização (relógio do host):
   devolve par de snapshots + fração, ou extrapolação limitada. */
function lanSampleBuffer(net,renderTs){
  const buf=net.buffer;
  if(!buf.length)return null;
  if(renderTs<=buf[0].ts)return {a:buf[0],b:buf[0],t:0,extrapMs:0};
  const last=buf[buf.length-1];
  if(renderTs>=last.ts)
    return {a:last,b:last,t:0,extrapMs:Math.min(renderTs-last.ts,LAN_NET.extrapolateMs)};
  for(let i=1;i<buf.length;i++){
    if(renderTs<=buf[i].ts){
      const a=buf[i-1],b=buf[i],span=Math.max(1,b.ts-a.ts);
      return {a,b,t:clamp((renderTs-a.ts)/span,0,1),extrapMs:0};
    }
  }
  return {a:last,b:last,t:0,extrapMs:0};
}
function lanLerpPos(a,b,t,extrapSec,grav){
  if(!a)return null;
  if(!b||a===b){
    const e=extrapSec||0;
    return {x:a.x+(a.vx||0)*e,y:a.y+(a.vy||0)*e+0.5*(grav||0)*e*e,
      vx:a.vx||0,vy:(a.vy||0)+(grav||0)*e};
  }
  return {x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),
    vx:lerp(a.vx||0,b.vx||0,t),vy:lerp(a.vy||0,b.vy||0,t)};
}
function lanLerpAngle(a,b,t){
  if(a==null)return b;if(b==null)return a;
  return a+angDiff(b,a)*t;
}
/* Aplica posições interpoladas/extrapoladas nas entidades remotas.
   nowMs explícito permite teste determinístico de latência/jitter/perda. */
function applyLanInterpolation(nowMs){
  const net=lanNet();
  if(!net.buffer.length)return false;
  const now=nowMs==null?lanNowMs():nowMs;
  const offset=net.offsetMs==null?0:net.offsetMs;
  const renderTs=now-offset-net.interpMs;
  const s=lanSampleBuffer(net,renderTs);
  if(!s)return false;
  if(s.extrapMs>0)net.extrapolated++;
  const ex=s.extrapMs/1000;
  const fightersA=s.a.fighters||[],fightersB=s.b.fighters||[];
  for(let i=1;i<state.fighters.length;i++){
    const f=state.fighters[i],a=fightersA[i],b=fightersB[i];
    if(!f||!a)continue;
    if(f.turretId||f.vehicleId)continue; // ocupante segue o equipamento
    const p=lanLerpPos(a,b,s.t,ex,0);
    if(p){f.x=p.x;f.y=p.y;f.vx=p.vx;f.vy=p.vy;}
    if(a.aim!=null)f.aim=lanLerpAngle(a.aim,b?b.aim:a.aim,s.t);
    if(b&&b.facing!=null&&s.t>=0.5)f.facing=b.facing;
    else if(a.facing!=null)f.facing=a.facing;
  }
  const vehA=s.a.vehicles||[],vehB=s.b.vehicles||[];
  (P.vehicles||[]).forEach((v,i)=>{
    const a=vehA[i],b=vehB[i];if(!a)return;
    const p=lanLerpPos(a,b,s.t,ex,0);
    if(p){v.x=p.x;v.y=p.y;v.vx=p.vx;v.vy=p.vy;}
    if(a.angle!=null)v.angle=lanLerpAngle(a.angle,b?b.angle:a.angle,s.t);
    if(a.phase!=null)v.phase=lerp(a.phase,b&&b.phase!=null?b.phase:a.phase,s.t);
  });
  const turA=s.a.turrets||[],turB=s.b.turrets||[];
  (P.turrets||[]).filter(t=>!t.mini).forEach((t,i)=>{
    const a=turA[i],b=turB[i];if(!a||a.angle==null)return;
    t.angle=lanLerpAngle(a.angle,b?b.angle:a.angle,s.t);
  });
  if(s.a.core&&state.core){
    const p=lanLerpPos(s.a.core,s.b.core,s.t,ex,0);
    if(p&&!state.core.carrier){state.core.x=p.x;state.core.y=p.y;}
  }
  const eleA=s.a.elevators||[],eleB=s.b.elevators||[];
  (state.elevators||[]).forEach((e,i)=>{
    const a=eleA[i],b=eleB[i];if(!a||a.y==null)return;
    e.y=lerp(a.y,b&&b.y!=null?b.y:a.y,s.t)+(a.dy||0)*ex;
  });
  const doorA=s.a.doors||[],doorB=s.b.doors||[];
  (state.doors||[]).forEach((d,i)=>{
    const a=doorA[i],b=doorB[i];if(!a||a.open==null)return;
    d.open=lerp(a.open,b&&b.open!=null?b.open:a.open,s.t);
  });
  // projéteis casados pelo id estável do host
  const byId=new Map();
  for(const bb of (s.b.bullets||[]))if(bb.id!=null)byId.set(bb.id,bb);
  for(const bullet of state.bullets){
    const a=(s.a.bullets||[]).find(x=>x.id!=null&&x.id===bullet._nid);
    if(!a)continue;
    const p=lanLerpPos(a,byId.get(bullet._nid),s.t,ex,a.grav||0);
    if(p){bullet.x=p.x;bullet.y=p.y;bullet.vx=p.vx;bullet.vy=p.vy;}
  }
  // ocupantes colados no equipamento já interpolado (label único)
  for(const t of (P.turrets||[]))if(t.occupant){
    t.occupant.x=t.x;t.occupant.y=t.y-54;t.occupant.vx=0;t.occupant.vy=0;
  }
  for(const v of (P.vehicles||[]))if(v.occupant){
    v.occupant.x=v.x;v.occupant.y=v.y-4;
    v.occupant.vx=v.vx||0;v.occupant.vy=v.vy||0;v.occupant.onGround=!!v.onGround;
  }
  return true;
}
/* Reconciliação do convidado: compara a posição autoritativa com a
   prevista NO MESMO instante (histórico de previsão + relógio estimado)
   e guarda a correção para aplicar aos poucos — sem puxão/rubberband. */
function lanReconcileSelf(sf,msg,now){
  const net=lanNet(),f=player;
  if(!f||!sf||sf.x==null||sf.y==null)return;
  const authGuestT=(msg.ts!=null&&net.offsetMs!=null)?msg.ts+net.offsetMs:now;
  let hist=null,best=1e12;
  for(const h of net.predHistory){
    const d=Math.abs(h.t-authGuestT);
    if(d<best){best=d;hist=h;}
  }
  const base=(hist&&best<300)?hist:f;
  const ex=sf.x-base.x,ey=sf.y-base.y,err=Math.hypot(ex,ey);
  net.metrics.errSum+=err;net.metrics.errN++;
  net.metrics.maxErr=Math.max(net.metrics.maxErr,err);
  net.metrics.lastErr=err;
  if(!sf.alive||!f.alive||f.turretId||f.vehicleId||err>LAN_NET.teleportDist){
    if(sf.alive&&f.alive&&err>LAN_NET.teleportDist)net.teleports++;
    f.x=sf.x;f.y=sf.y;net.correction={x:0,y:0};
  }else if(err>1.5){
    const cap=Math.min(err,200),k=cap/Math.max(1,err);
    net.correction={x:ex*k,y:ey*k};
  }else net.correction={x:0,y:0};
  if(sf.vy!=null&&f.alive&&Math.abs(sf.vy-f.vy)>300)
    f.vy=lerp(f.vy,sf.vy,0.6); // pouso/pulo confirmado pelo host
}
function lanApplyCorrection(dt){
  const net=lanNet(),c=net.correction,f=player;
  if(!f||!f.alive||f.turretId||f.vehicleId)return 0;
  const mag=Math.hypot(c.x,c.y);
  if(mag<0.05){c.x=0;c.y=0;return 0;}
  const step=Math.min(mag,
    Math.max(mag*(1-Math.exp(-LAN_NET.correctionRate*Math.max(0,dt))),
      Math.min(mag,26*dt)),
    LAN_NET.correctionMaxSpeed*Math.max(0,dt)+0.001);
  const k=step/mag;
  f.x+=c.x*k;f.y+=c.y*k;c.x-=c.x*k;c.y-=c.y*k;
  net.metrics.maxStep=Math.max(net.metrics.maxStep,step);
  return step;
}
function fighterSnap(f){
  // look viaja inteiro (gênero/personagem/traje/cores/acessórios/espada);
  // quem recebe passa por sanitizeCustom, que valida o gênero e deriva
  // de traje/personagem se vier de uma versão antiga sem o campo gender
  return {name:f.name,look:f.look,x:Math.round(f.x),y:Math.round(f.y),vx:Math.round(f.vx),vy:Math.round(f.vy),
    hp:Math.round(f.hp*10)/10,hpMax:f.hpMax||100,shield:Math.round(f.shield*10)/10,alive:f.alive,facing:f.facing,aim:+f.aim.toFixed(3),
    spawnProtectT:Math.round((f.spawnProtectT||0)*100)/100,
    auraShieldT:Math.round((f.auraShieldT||0)*100)/100,
    auraHealT:Math.round((f.auraHealT||0)*100)/100,
    auraHitT:Math.round((f.auraHitT||0)*100)/100,
    auraHitX:Math.round(f.auraHitX||0),auraHitY:Math.round(f.auraHitY||0),
    shieldRegenT:Math.round((f.shieldRegenT||0)*100)/100,
    meleeT:Math.round((f.meleeT||0)*1000)/1000,meleeDur:f.meleeDur||0.46,
    reloadT:Math.round(f.reloadT||0),reloadDur:Math.round(f.reloadDur||0),
    muzzle:Math.round(f.muzzle||0),recoilT:Math.round(f.recoilT||0),
    pickupAnimT:Math.round((f.pickupAnimT||0)*1000)/1000,
    swapAnimT:Math.round((f.swapAnimT||0)*1000)/1000,
    crouchAmt:Math.round((f.crouchAmt||0)*100)/100,
    meleeCd:Math.round((f.meleeCd||0)*100)/100,
    swordModel:swordModelFor(f),
    autoSword:isHumanFighter(f)?autoSwordEnabledFor(f):null,
    weapon:f.weapon,kills:f.kills,deaths:f.deaths,team:f.team,remote:!!f.remote,isBoss:!!f.isBoss,
    bossKind:f.bossKind,featureScale:f.featureScale||1,invisibleT:f.invisibleT||0,streak:f.streak||0,turretId:f.turretId||null,vehicleId:f.vehicleId||null,
    onGround:!!f.onGround,zonePts:Math.round((f.zonePts||0)*10)/10,
    respawnT:Math.round(Math.min(9999,f.respawnT||0)*100)/100,
    inv:Object.fromEntries(Object.entries(f.inv).map(([id,v])=>[id,{mag:v.mag,reserve:v.reserve===Infinity?9999:v.reserve,dur:v.dur,rarity:v.rarity||"common"}]))};
}
function snapshot(){
  const ordered=state.fighters.length>1?[state.fighters[1],state.fighters[0],...state.fighters.slice(2)]:state.fighters;
  const remap=i=>i===0?1:i===1?0:i;
  const net=lanNet();
  return {type:"snap",seq:++P.lan.seq,ts:Math.round(lanNowMs()*10)/10,
    relation:lanRelation(),ackInputSeq:net.lastInputSeq,ackActionId:net.lastActionId,ackInputAt:net.lastInputAtGuest,
    ended:state.mode==="ended",winnerTeam:state.winnerTeam,
    map:currentMap.id,mode:state.matchMode,timeLeft:state.timeLeft,effectiveDifficulty:effectiveDifficultyId(),tutorialPause:lanTutorialPauseSnapshot(),
    teamScore:state.teamScore,fighters:ordered.map(fighterSnap),
    bullets:state.bullets.slice(0,90).map(b=>{
      if(b._nid==null)b._nid=++net.bulletSeq;
      return {id:b._nid,x:Math.round(b.x),y:Math.round(b.y),vx:Math.round(b.vx),vy:Math.round(b.vy),
        weapon:b.weapon,color:b.color,r:b.r,grav:b.grav||0,
        owner:b.owner?remap(state.fighters.indexOf(b.owner)):-1};
    }),
    pickups:state.pickups.map(p=>({kind:p.kind,weapon:p.weapon,buff:p.buff,rarity:p.rarity,x:p.x,y:p.y,active:p.active})),
    doors:state.doors.map(d=>({open:d.open,sensor:d.sensor})),
    elevators:state.elevators.map(e=>({y:e.y,dy:e.dy,dir:e.dir,phase:e.phase,targetY:e.targetY,queue:(e.queue||[]).slice()})),
    covers:[], // compat: versões antigas esperam o campo; sem coberturas
    turrets:P.turrets.filter(t=>!t.mini).map(t=>({hp:t.hp,maxHp:t.maxHp,active:t.active,angle:t.angle,useT:+(t.useT==null?TURRET_USE_TIME:t.useT).toFixed(2),rechargeT:+(t.rechargeT||0).toFixed(2),respawnT:+(t.respawnT||0).toFixed(2),occupant:t.occupant?remap(state.fighters.indexOf(t.occupant)):-1})),
    vehicles:P.vehicles.map(v=>({x:Math.round(v.x),y:Math.round(v.y),vx:Math.round(v.vx||0),vy:Math.round(v.vy||0),
      hp:v.hp,maxHp:v.maxHp,active:v.active,angle:+(v.angle||0).toFixed(3),facing:v.facing||1,
      useT:+Math.max(0,v.useT==null?MECHA_USE_TIME:v.useT).toFixed(2),rechargeT:+Math.max(0,v.rechargeT||0).toFixed(2),
      respawnT:+Math.max(0,v.respawnT||0).toFixed(2),phase:+(v.phase||0).toFixed(3),onGround:!!v.onGround,
      recoilT:+(v.recoilT||0).toFixed(3),muzzleT:+(v.muzzleT||0).toFixed(3),
      enterT:+(v.enterT||0).toFixed(2),exitT:+(v.exitT||0).toFixed(2),landT:+(v.landT||0).toFixed(2),
      occupant:v.occupant?remap(state.fighters.indexOf(v.occupant)):-1})),
    core:state.core?{x:state.core.x,y:state.core.y,carrier:state.core.carrier?remap(state.fighters.indexOf(state.core.carrier)):-1}:null,
    defendZone:state.defendZone,wave:state.wave,event:state.event?JSON.parse(JSON.stringify(state.event)):null};
}

/* privado.13: snapshot delta — só o que mudou (look/inventário/evento
   não viajam 30x/s). Full a cada 30 snapshots ou sob pedido. */
function _lanDiffObj(a,b,always){
  const out={};
  for(const k of always)if(b[k]!==undefined)out[k]=b[k];
  for(const k in b){
    if(always.includes(k))continue;
    if(JSON.stringify(a?a[k]:undefined)!==JSON.stringify(b[k]))out[k]=b[k];
  }
  return out;
}
function lanEncodeSnapshot(full){
  const net=lanNet();
  const prev=net.lastSentSnap;
  net.lastSentSnap=full;
  if(!prev||full.seq%30===1||prev.map!==full.map||prev.mode!==full.mode){
    full.delta=false;return full;
  }
  const d={type:"snapd",seq:full.seq,ts:full.ts,baseSeq:prev.seq,
    relation:full.relation,ackInputSeq:full.ackInputSeq,
    ackActionId:full.ackActionId,ackInputAt:full.ackInputAt,
    ended:full.ended,winnerTeam:full.winnerTeam,map:full.map,mode:full.mode,
    timeLeft:full.timeLeft,effectiveDifficulty:full.effectiveDifficulty,
    tutorialPause:full.tutorialPause,teamScore:full.teamScore,wave:full.wave,
    fighters:full.fighters.map((f,i)=>_lanDiffObj(prev.fighters[i],f,
      ["x","y","vx","vy","aim","facing","alive","hp","shield","weapon","onGround"])),
    bullets:full.bullets,
    doors:full.doors,elevators:full.elevators,core:full.core};
  if(JSON.stringify(prev.pickups)!==JSON.stringify(full.pickups))d.pickups=full.pickups;
  if(JSON.stringify(prev.event)!==JSON.stringify(full.event))d.event=full.event;
  if(JSON.stringify(prev.defendZone)!==JSON.stringify(full.defendZone))d.defendZone=full.defendZone;
  d.turrets=full.turrets.map((t,i)=>_lanDiffObj(prev.turrets[i],t,["angle","occupant","active"]));
  d.vehicles=full.vehicles.map((v,i)=>_lanDiffObj(prev.vehicles[i],v,["x","y","vx","vy","angle","phase","occupant","active"]));
  return d;
}
function lanDecodeSnapshot(msg){
  const net=lanNet();
  if(msg.type!=="snapd"){
    net.lastRecvFull=JSON.parse(JSON.stringify(msg));return msg;
  }
  const base=net.lastRecvFull;
  if(!base||base.seq!==msg.baseSeq){
    sendLan({type:"needFull"});return null;
  }
  const full=JSON.parse(JSON.stringify(base));
  for(const k of ["seq","ts","relation","ackInputSeq","ackActionId","ackInputAt",
    "ended","winnerTeam","map","mode","timeLeft","effectiveDifficulty",
    "tutorialPause","teamScore","wave","bullets","doors","elevators","core"])
    if(msg[k]!==undefined)full[k]=msg[k];
  for(const k of ["pickups","event","defendZone"])
    if(msg[k]!==undefined)full[k]=msg[k];
  full.fighters=base.fighters.map((f,i)=>Object.assign({},f,msg.fighters[i]||{}));
  full.turrets=(base.turrets||[]).map((t,i)=>Object.assign({},t,(msg.turrets||[])[i]||{}));
  full.vehicles=(base.vehicles||[]).map((v,i)=>Object.assign({},v,(msg.vehicles||[])[i]||{}));
  full.type="snap";
  net.lastRecvFull=JSON.parse(JSON.stringify(full));
  return full;
}
function ensureGuestMatch(msg){
  if(msg.relation)applyLanRelation(msg.relation);
  if(DIFFICULTY[msg.effectiveDifficulty])P.lan.effectiveDifficulty=msg.effectiveDifficulty;
  if(AIM_ASSIST_LEVELS[msg.aimAssist])P.lan.remoteAimAssist=msg.aimAssist;
  if(P.lan.guestStarted&&currentMap.id===msg.map&&state.matchMode===msg.mode&&
     state.mode!=="ended"){
    if(P.lan.effectiveDifficulty)state.matchDifficulty=P.lan.effectiveDifficulty;
    return;
  }
  P.lan.guestStarted=true;P.mission=null;P.missionState=null;
  P.lan.map=msg.map;P.lan.mode=msg.mode;
  resetLanNet();
  startGame(msg.map,msg.mode);
  if(P.lan.effectiveDifficulty)state.matchDifficulty=P.lan.effectiveDifficulty;
  const host=state.fighters.find(f=>!f.isPlayer);
  if(host){host.remote=true;host.name=msg.hostName||"Anfitrião";if(msg.hostLook)host.look=sanitizeCustom(msg.hostLook);
    host.character=host.look.character;host.skin=host.look.skin;
    host.body=host.look.primary;host.accent=host.look.detail;host.visor=host.look.visor;
    host.swordModel=msg.swordModel?sanitizeSwordModel(msg.swordModel):host.look.sword;
    if(typeof msg.autoSword==="boolean")host.autoSword=msg.autoSword;
    applyHumanSpawn(host); // nasceu como bot: vira humano (100/3s)
  }
  notice("Conectado ao anfitrião · você é "+lanRelationLabel(lanRelation())+" · partida local","#51ff8a",3.5);
}
function applySnapSword(f,sf){
  if(sf.spawnProtectT!=null)f.spawnProtectT=sf.spawnProtectT;
  if(sf.auraShieldT!=null)f.auraShieldT=sf.auraShieldT;
  if(sf.auraHealT!=null)f.auraHealT=sf.auraHealT;
  if(sf.auraHitT!=null){f.auraHitT=sf.auraHitT;
    f.auraHitX=sf.auraHitX||f.x;f.auraHitY=sf.auraHitY||f.y;}
  if(sf.shieldRegenT!=null)f.shieldRegenT=sf.shieldRegenT;
  if(sf.meleeDur!=null)f.meleeDur=sf.meleeDur;
  if(sf.meleeT!=null)f.meleeT=sf.meleeT;
  if(sf.meleeCd!=null)f.meleeCd=sf.meleeCd;
  if(sf.reloadDur!=null)f.reloadDur=sf.reloadDur;
  if(sf.reloadT!=null)f.reloadT=sf.reloadT;
  if(sf.muzzle!=null)f.muzzle=sf.muzzle;
  if(sf.recoilT!=null)f.recoilT=sf.recoilT;
  if(sf.pickupAnimT!=null)f.pickupAnimT=sf.pickupAnimT;
  if(sf.swapAnimT!=null)f.swapAnimT=sf.swapAnimT;
  if(sf.crouchAmt!=null)f.crouchAmt=sf.crouchAmt;
  if("swordModel" in sf)
    f.swordModel=(sf.swordModel&&SWORD_IDS.includes(sf.swordModel))?sf.swordModel:null;
  if(typeof sf.autoSword==="boolean")f.autoSword=sf.autoSword;
}
function applySnapshot(msg,nowMs){
  const now=nowMs==null?lanNowMs():nowMs;
  let net=lanNet();
  net.snapBytes+=JSON.stringify(msg).length;net.snapCount++;
  if(msg.seq!=null&&net.lastSeq&&msg.seq>net.lastSeq+1){
    net.seqGaps+=msg.seq-net.lastSeq-1;
  }
  if(msg.seq!=null)net.seqExpected=Math.max(net.seqExpected,msg.seq);
  if(msg.ackInputAt!=null){
    const rtt=Math.max(0,now-msg.ackInputAt);
    if(net.pingMs==null)net.pingMs=rtt;
    else{
      net.pingJitterMs=lerp(net.pingJitterMs,Math.abs(rtt-net.pingMs),0.2);
      net.pingMs=lerp(net.pingMs,rtt,0.25);
    }
  }
  msg=lanDecodeSnapshot(msg);
  if(!msg)return false;
  net=lanNet();
  // atrasado/fora de ordem: descarta sem tocar no estado (seq e ts do host)
  if(P.lan.guestStarted&&msg.seq!=null&&net.lastSeq&&msg.seq<=net.lastSeq){
    net.discarded++;return false;
  }
  if(P.lan.guestStarted&&msg.ts!=null&&net.lastTs&&msg.ts<=net.lastTs){
    net.discarded++;return false;
  }
  ensureGuestMatch(msg); // pode resetar o netcode numa partida nova
  net=lanNet();
  if(msg.relation)applyLanRelation(msg.relation);
  if(DIFFICULTY[msg.effectiveDifficulty]){
    P.lan.effectiveDifficulty=msg.effectiveDifficulty;
    state.matchDifficulty=msg.effectiveDifficulty;
  }
  P.lan.lastSnapshotAt=now;
  if(msg.ackActionId!=null)
    net.pendingActions=net.pendingActions.filter(a=>a.id>msg.ackActionId);
  // relógio/jitter/atraso de interpolação adaptativo
  const ts=msg.ts!=null?msg.ts:now-(net.offsetMs||0);
  if(msg.ts!=null){
    const rawOffset=now-msg.ts;
    if(net.offsetMs==null)net.offsetMs=rawOffset;
    else if(rawOffset<net.offsetMs)net.offsetMs=rawOffset;
    else net.offsetMs+=(rawOffset-net.offsetMs)*0.01;
    if(net.lastTs&&net.lastRecvAt){
      const hostDelta=msg.ts-net.lastTs,recvDelta=now-net.lastRecvAt;
      if(hostDelta>0&&hostDelta<1000){
        net.intervalMs=lerp(net.intervalMs,hostDelta,0.25);
        net.jitterMs=lerp(net.jitterMs,Math.abs(recvDelta-hostDelta),0.2);
      }
    }
    net.interpMs=clamp(45+net.intervalMs*1.15+net.jitterMs*1.6,
      LAN_NET.interpBaseMs,LAN_NET.interpMaxMs);
  }
  if(msg.seq!=null)net.lastSeq=msg.seq;
  net.lastTs=ts;net.lastRecvAt=now;net.received++;
  // buffer de interpolação (só posições; estado aplica já abaixo)
  net.buffer.push({seq:msg.seq,ts,
    fighters:(msg.fighters||[]).map(sf=>({x:sf.x,y:sf.y,vx:sf.vx||0,vy:sf.vy||0,
      aim:sf.aim,facing:sf.facing,alive:sf.alive})),
    vehicles:(msg.vehicles||[]).map(sv=>({x:sv.x,y:sv.y,vx:sv.vx||0,vy:sv.vy||0,
      angle:sv.angle,phase:sv.phase||0})),
    turrets:(msg.turrets||[]).map(st=>({angle:st.angle})),
    bullets:(msg.bullets||[]).map(b=>({id:b.id,x:b.x,y:b.y,vx:b.vx||0,vy:b.vy||0,grav:b.grav||0})),
    core:msg.core?{x:msg.core.x,y:msg.core.y,vx:0,vy:0}:null,
    elevators:(msg.elevators||[]).map(se=>({y:se.y,dy:se.dy||0})),
    doors:(msg.doors||[]).map(sd=>({open:sd.open}))});
  const renderTs=now-(net.offsetMs||0)-net.interpMs;
  while(net.buffer.length>2&&net.buffer[1].ts<renderTs-400)net.buffer.shift();
  while(net.buffer.length>LAN_NET.bufferMax)net.buffer.shift();
  if(msg.tutorialPause)applyLanTutorialPauseSnapshot(msg.tutorialPause);
  state.timeLeft=msg.timeLeft;state.teamScore=msg.teamScore||[0,0];
  (msg.fighters||[]).forEach((sf,i)=>{
    let f=state.fighters[i];
    if(!f){
      f=makeFighter({name:sf.name,type:"remote",look:sf.look},i);state.fighters.push(f);
    }
    if(i===0){
      // próprio personagem: previsão local + reconciliação suave
      lanReconcileSelf(sf,msg,now);
      f.hp=sf.hp;f.hpMax=sf.hpMax||f.hpMax;f.shield=sf.shield;f.alive=sf.alive;
      f.kills=sf.kills;f.deaths=sf.deaths;f.team=sf.team;
      if(sf.zonePts!=null)f.zonePts=sf.zonePts;
      if(sf.respawnT!=null)f.respawnT=sf.respawnT;
      applySnapSword(f,sf);
      f.turretId=sf.turretId||null;f.vehicleId=sf.vehicleId||null;
      if(sf.inv){f.inv=sf.inv;
        for(const id of Object.keys(f.inv))if(f.inv[id].reserve>=9999)f.inv[id].reserve=Infinity;}
      if(f.inv[sf.weapon])f.weapon=sf.weapon;
      return;
    }
    // remotos/bots: estado na hora, posição pelo buffer interpolado
    f.name=sf.name;f.look=sanitizeCustom(sf.look||f.look);
    if(net.buffer.length===1){f.x=sf.x;f.y=sf.y;f.vx=sf.vx;f.vy=sf.vy;f.aim=sf.aim;f.facing=sf.facing;}
    f.hp=sf.hp;f.hpMax=sf.hpMax;f.shield=sf.shield;f.alive=sf.alive;
    applySnapSword(f,sf);
    f.weapon=sf.weapon;f.kills=sf.kills;f.deaths=sf.deaths;f.team=sf.team;f.isBoss=sf.isBoss;
    if(sf.zonePts!=null)f.zonePts=sf.zonePts;
    if(sf.respawnT!=null)f.respawnT=sf.respawnT;
    f.featureScale=sf.featureScale||1;f.invisibleT=sf.invisibleT||0;f.streak=sf.streak||0;
    if(sf.isBoss&&!f.bossDef)f.bossDef=bossDef(sf.bossKind);
  });
  // projéteis: conjunto casado por id; posição vem do buffer
  {
    const incoming=msg.bullets||[];
    const keep=new Map();
    for(const b of state.bullets)if(b._nid!=null)keep.set(b._nid,b);
    const pred=state.bullets.filter(b=>b._pred&&lanNowMs()-b._pred<220&&
      !incoming.some(sb=>sb.owner===0&&Math.hypot(sb.x-b.x,sb.y-b.y)<260));
    state.bullets=pred.concat(incoming.map(sb=>{
      const old=sb.id!=null?keep.get(sb.id):null;
      if(old){old.weapon=sb.weapon;old.color=sb.color;old.r=sb.r;old.grav=sb.grav||0;
        old.owner=(sb.owner>=0&&state.fighters[sb.owner])||old.owner;return old;}
      return Object.assign({},sb,{_nid:sb.id,
        owner:(sb.owner>=0&&state.fighters[sb.owner])||state.fighters[1]||player,
        life:0.6});
    }));
  }
  (msg.pickups||[]).forEach((sp,i)=>{const p=state.pickups[i];if(p)Object.assign(p,sp);});
  (msg.doors||[]).forEach((sd,i)=>{const d=state.doors[i];if(d)d.sensor=sd.sensor;});
  (msg.elevators||[]).forEach((se,i)=>{const e=state.elevators[i];if(!e)return;
    e.dir=se.dir!=null?se.dir:e.dir;e.phase=se.phase||e.phase;
    e.targetY=se.targetY!=null?se.targetY:null;e.queue=(se.queue||[]).slice();});
  /* msg.covers de snapshot antigo é ignorado: não recria sólidos. */
  (msg.turrets||[]).forEach((st,i)=>{const t=P.turrets.filter(x=>!x.mini)[i];if(!t)return;
    const occ=(typeof st.occupant==="number"&&st.occupant>=0)?state.fighters[st.occupant]:null;
    Object.assign(t,{hp:st.hp,maxHp:st.maxHp||t.maxHp,active:st.active,
      useT:st.useT==null?t.useT:st.useT,rechargeT:st.rechargeT||0,respawnT:st.respawnT||0});
    if(net.buffer.length===1)t.angle=st.angle;
    t.occupant=occ||null;
    if(occ)occ.turretId=t.id;
  });
  (msg.vehicles||[]).forEach((sv,i)=>{const v=P.vehicles[i];if(!v)return;
    const occ=(typeof sv.occupant==="number"&&sv.occupant>=0)?state.fighters[sv.occupant]:null;
    Object.assign(v,{hp:sv.hp,maxHp:sv.maxHp||v.maxHp,
      active:sv.active,facing:sv.facing||v.facing||1,
      useT:sv.useT==null?v.useT:sv.useT,rechargeT:sv.rechargeT||0,respawnT:sv.respawnT||0,
      onGround:!!sv.onGround,recoilT:sv.recoilT||0,muzzleT:sv.muzzleT||0,
      enterT:sv.enterT||0,exitT:sv.exitT||0,landT:sv.landT||0});
    if(net.buffer.length===1){v.x=sv.x;v.y=sv.y;v.vx=sv.vx||0;v.vy=sv.vy||0;
      v.angle=sv.angle;v.phase=sv.phase||0;}
    v.occupant=occ||null;
    if(occ){occ.vehicleId=v.id;occ.turretId=v.id;}
  });
  // quem o host diz que NÃO está em torreta/mecha, sai também no convidado
  for(const f of state.fighters){
    if(f.vehicleId&&!P.vehicles.some(v=>v.id===f.vehicleId&&v.occupant===f)){
      if(f.turretId===f.vehicleId)f.turretId=null;
      f.vehicleId=null;
    }
    if(f.turretId&&!f.vehicleId&&!P.turrets.some(t=>t.id===f.turretId&&t.occupant===f)){
      f.turretId=null;
    }
  }
  if(msg.core&&state.core){
    state.core.carrier=msg.core.carrier>=0?state.fighters[msg.core.carrier]:null;
    if(net.buffer.length===1||state.core.carrier){
      state.core.x=msg.core.x;state.core.y=msg.core.y;
    }
  }
  if(msg.defendZone)state.defendZone=msg.defendZone;
  if(msg.wave)state.wave=msg.wave;
  // evento do anfitrião (zonas/cópias/intensidade) manda no convidado
  state.event=(msg.event&&typeof msg.event==="object"&&typeof msg.event.id==="string")
    ?JSON.parse(JSON.stringify(msg.event)):null;
  if(state.event)state.lastEventId=state.event.id;
  applyLanInterpolation(now);
  if(msg.ended&&state.mode==="playing"){
    // fim autoritativo do host: tela final local com a equipe do convidado
    if(msg.winnerTeam!=null)state.winnerTeam=msg.winnerTeam;
    endMatch();
  }
  updateCards(false);
  return true;
}
function handleLanMessage(msg){
  if(!msg||typeof msg!=="object")return;
  if(msg.type==="hello"){
    P.lan.connected=true;P.lan.remoteName=msg.name||"Jogador 2";P.lan.remoteLook=msg.look||null;
    P.lan.remoteAimAssist=AIM_ASSIST_LEVELS[msg.aimAssist]?msg.aimAssist:null;
    P.lan.remoteDifficulty=DIFFICULTY[msg.difficulty]?msg.difficulty:null;
    applyRemoteSwordConfig(msg);
    P.lan.effectiveDifficulty=lanEffectiveDifficulty();
    sendLan({type:"welcome",name:"Gabriel",look:settings.custom,map:P.lan.map,mode:P.lan.mode,players:2,relation:lanRelation(),
      aimAssist:settings.aimAssist,difficulty:settings.difficulty,effectiveDifficulty:P.lan.effectiveDifficulty,
      autoSword:settings.autoSword,swordModel:settings.custom.sword});
    syncLanRoomInfo();
    setLanStatus("connected","Jogador 2 conectado ✓","Sala pronta: "+lanSelectedMap().name+" · "+lanSelectedMode().name+". Toque em INICIAR COM JOGADOR 2.");
    if(state.mode==="localMulti")renderLocal(null,{force:true});
    notice("Jogador local conectado","#51ff8a",3);
  }else if(msg.type==="welcome"){
    P.lan.connected=true;P.lan.remoteName=msg.name||"Anfitrião";P.lan.remoteLook=msg.look||null;
    P.lan.remoteAimAssist=AIM_ASSIST_LEVELS[msg.aimAssist]?msg.aimAssist:null;
    P.lan.remoteDifficulty=DIFFICULTY[msg.difficulty]?msg.difficulty:null;
    if(typeof msg.autoSword==="boolean")P.lan.remoteAutoSword=msg.autoSword;
    if(msg.swordModel)P.lan.remoteSwordModel=sanitizeSwordModel(msg.swordModel);
    if(DIFFICULTY[msg.effectiveDifficulty])P.lan.effectiveDifficulty=msg.effectiveDifficulty;
    if(msg.map)P.lan.map=msg.map;if(msg.mode)P.lan.mode=msg.mode;
    if(msg.relation)applyLanRelation(msg.relation);
    setLanStatus("connected","Conectado ao anfitrião ✓","Aguardando o anfitrião iniciar: "+lanSelectedMap().name+" · "+lanSelectedMode().name+".");
    if(state.mode==="localMulti")renderLocal(null,{force:true});
  }else if(msg.type==="room"&&P.lan.role==="guest"){
    if(msg.map)P.lan.map=msg.map;if(msg.mode)P.lan.mode=msg.mode;
    if(msg.relation)applyLanRelation(msg.relation); // tempo real no lobby
    if(state.mode==="localMulti")renderLocal();
  }else if(msg.type==="assist"&&P.lan.role==="host"){
    P.lan.remoteAimAssist=AIM_ASSIST_LEVELS[msg.aimAssist]?msg.aimAssist:null;
    P.lan.remoteDifficulty=DIFFICULTY[msg.difficulty]?msg.difficulty:null;
    applyRemoteSwordConfig(msg);
    refreshLanDifficulty();
    if(state.mode==="localMulti")renderLocal();
  }else if(msg.type==="difficulty"&&P.lan.role==="guest"){
    if(DIFFICULTY[msg.difficulty]){
      P.lan.effectiveDifficulty=msg.difficulty;state.matchDifficulty=msg.difficulty;
    }
    if(AIM_ASSIST_LEVELS[msg.hostAimAssist])P.lan.remoteAimAssist=msg.hostAimAssist;
    if(state.mode==="localMulti")renderLocal();
  }else if(msg.type==="tutorialPause"&&P.lan.role){
    applyRemoteTutorialPause(msg);
  }else if(msg.type==="input"&&P.lan.role==="host"){
    if(lanTutorialPauseActive()){clearQueuedLanInputs();return;}
    const net=lanNet();
    const f=state.fighters.find(x=>x.remote);
    // ações (dash/espada/habilidade/usar) têm id próprio: executam uma
    // vez mesmo se o pacote de movimento chegar fora de ordem/atrasado
    if(f&&Array.isArray(msg.actions)){
      for(const a of msg.actions){
        if(a&&a.id>net.lastActionId&&["dash","melee","ability","use"].includes(a.name)){
          net.lastActionId=a.id;
          f.remoteInput=Object.assign({},f.remoteInput||{});
          f.remoteInput[a.name]=true;
        }
      }
    }
    if(msg.seq!=null&&net.lastInputSeq&&msg.seq<=net.lastInputSeq){
      net.discarded++;return; // movimento atrasado não volta no tempo
    }
    if(msg.seq!=null)net.lastInputSeq=msg.seq;
    if(msg.sentAt!=null)net.lastInputAtGuest=msg.sentAt;
    if(msg.net){net.guestJitterMs=msg.net.jitterMs||0;net.guestInterpMs=msg.net.interpMs||0;}
    if(f){
      const keep={};
      for(const k of ["dash","melee","ability","use"])
        if(f.remoteInput&&f.remoteInput[k])keep[k]=true;
      f.remoteInput=Object.assign({},f.remoteInput||{},msg.input||{},keep);
      f.remoteInput._at=lanNowMs();
    }
    P.lan.lastInput=msg.input;
    applyRemoteSwordConfig(msg);
  }else if(msg.type==="start"&&P.lan.role==="guest"){
    ensureGuestMatch(msg);
  }else if(msg.type==="needFull"&&P.lan.role==="host"){
    lanNet().lastSentSnap=null;
  }else if((msg.type==="snap"||msg.type==="snapd")&&P.lan.role==="guest"){
    P.lan.connected=true;applySnapshot(msg);
  }else if(msg.type==="end"&&P.lan.role==="guest"){
    if(msg.relation)applyLanRelation(msg.relation);
    if(msg.teamScore)state.teamScore=msg.teamScore;
    if(msg.wave)state.wave=msg.wave;
    if(state.mode==="playing")endMatch(); // tela final com a equipe local
    else notice("Partida local encerrada pelo anfitrião","#ffd76a",4);
  }else if(msg.type==="bye"){
    const wasHost=P.lan.role==="host";
    P.lan.connected=false;notice("O outro celular saiu da sala local","#ff8a5c",4);
    if(wasHost){setLanStatus("waiting","Jogador 2 saiu — sala continua aberta","Aguardando outro celular entrar com o código "+P.lan.code+".");syncLanRoomInfo();}
    else{closeLan(false);clearLanSelection();setLanStatus("error","Anfitrião saiu — a sala foi encerrada.","Crie uma sala neste celular ou entre em outra sala encontrada.");startLanDiscovery();}
    if(state.mode==="localMulti")renderLocal();
  }
}
function pollLan(){
  if(!lanAvailable()||(!P.lan.role&&!P.lan.discovering))return;
  let raw="[]";
  try{raw=lanBridge().lanPoll()||"[]";}catch(e){return;}
  let parsed;
  try{parsed=JSON.parse(raw);}catch(e){return;}
  let events=Array.isArray(parsed)?parsed:(parsed.events||[parsed]);
  for(const ev of events){
    if(!ev)continue;
    if(ev.type==="room_found"){
      if(P.lan.role)continue;
      const room={ip:ev.ip,port:ev.port,map:ev.map,mode:ev.mode,players:ev.players||1,roomId:ev.roomId||ev.ip,seenAt:Date.now()};
      const ix=P.lan.rooms.findIndex(r=>r.roomId===room.roomId||r.ip===room.ip);
      const before=ix>=0?JSON.stringify(P.lan.rooms[ix]):"";
      if(ix>=0)P.lan.rooms[ix]=room;else P.lan.rooms.push(room);
      const sel=P.lan.selectedRoom;
      if(sel&&(lanRoomKey(room)===lanRoomKey(sel)||room.ip===sel.ip)){
        Object.assign(sel,{ip:room.ip,map:room.map||sel.map,mode:room.mode||sel.mode,
          players:room.players||sel.players,seenAt:room.seenAt});
        P.lan.host=sel.ip;
      }
      if(state.mode==="localMulti"&&JSON.stringify(room)!==before)renderLocal();
    }else if(ev.type==="hosting"){
      if(ev.ip)P.lan.hostIp=ev.ip;syncLanRoomInfo();
    }else if(ev.type==="connected"){
      if(P.lan.role==="guest"){
        setLanStatus("connecting","Anfitrião encontrado — confirmando código…","Quase lá: validando a entrada na sala.");
        sendLan({type:"hello",name:"Jogador 2",look:settings.custom,aimAssist:settings.aimAssist,difficulty:settings.difficulty,
          autoSword:settings.autoSword,swordModel:settings.custom.sword});
        if(state.mode==="localMulti")renderLocal();
      }
    }else if(ev.type==="peer_joined"){
      setLanStatus("waiting","Outro celular entrou — confirmando…","Validando o código do jogador 2.");
      if(state.mode==="localMulti")renderLocal();
    }else if(ev.type==="peer_left"){
      P.lan.connected=false;
      if(P.lan.role==="host"){setLanStatus("waiting","Jogador 2 saiu — sala continua aberta","Aguardando outro celular entrar com o código "+P.lan.code+".");syncLanRoomInfo();}
      if(state.mode==="localMulti")renderLocal();
    }else if(ev.type==="closed"){
      if(P.lan.role==="guest"&&state.mode!=="playing"){
        closeLan(false);clearLanSelection();
        setLanStatus("error","Anfitrião saiu — a sala foi encerrada.","Crie uma sala neste celular ou entre em outra sala encontrada.");
        startLanDiscovery();
      }else if(P.lan.role==="guest"){
        P.lan.connected=false;notice("Anfitrião saiu — a sala foi encerrada","#ff8a5c",4);
      }
      if(state.mode==="localMulti")renderLocal();
    }else if(ev.type==="disconnected"||ev.type==="error"){
      const wasGuest=P.lan.role==="guest",wasHost=P.lan.role==="host";
      const detail={auth_failed:"Confira os 6 caracteres mostrados no celular anfitrião e tente de novo.",
        room_full:"Essa sala já tem 2 jogadores. Peça para o anfitrião criar outra sala.",
        connect_timeout:"Os celulares não se enxergaram a tempo. Confira o mesmo Wi-Fi; se o roteador isolar aparelhos, use o hotspot de um celular.",
        connection_refused:"Ninguém respondeu nesse IP. A sala foi criada no outro celular? Confira o IP ou toque numa sala encontrada.",
        host_unreachable:"Esse aparelho não foi encontrado nesta rede. Confira o mesmo Wi-Fi/hotspot.",
        host_closed:"O anfitrião encerrou a sala. Entre em outra sala encontrada ou crie a sua."}[ev.error]||
        "Confira os dois celulares na mesma rede Wi-Fi e tente de novo.";
      if(wasGuest&&state.mode!=="playing"){closeLan(false);startLanDiscovery();}
      else P.lan.connected=false;
      if(wasHost&&ev.error==="peer_rejected"){
        setLanStatus("waiting",ev.reason==="auth_failed"?"Código errado — sala continua aberta":"Tentativa recusada — sala continua aberta",
          (ev.reason==="auth_failed"?"Alguém digitou o código errado. ":"")+"Aguardando o jogador 2 com o código "+P.lan.code+".");
      }else{
        const title=lanErrorTitle(ev)||ev.message||"Conexão local interrompida.";
        if(ev.error==="host_closed")clearLanSelection();
        setLanStatus("error",title,detail+
          (P.lan.selectedRoom?" A sala selecionada e o código continuam guardados para tentar de novo.":""));
        notice(title,"#ff8a5c",4);
      }
      if(state.mode==="localMulti")renderLocal();
    }else if(ev.type==="discovery_unavailable"){
      if(P.lan.role==="host")setLanStatus("waiting","Sala criada — descoberta indisponível nesta rede",
        "Passe o IP "+(P.lan.hostIp||"")+" e o código "+P.lan.code+" para o outro jogador digitar manualmente.");
      if(state.mode==="localMulti")renderLocal();
    }else if(ev.type==="message"){
      let msg=ev.data;
      if(typeof msg==="string"){try{msg=JSON.parse(msg);}catch(e){continue;}}
      handleLanMessage(msg);
    }else if(ev.type==="hello"||ev.type==="welcome"||ev.type==="input"||ev.type==="start"||ev.type==="snap"||ev.type==="snapd"||ev.type==="needFull"||ev.type==="bye"||ev.type==="end"||ev.type==="tutorialPause"){
      handleLanMessage(ev);
    }
  }
}
function guestInput(){
  return {move:playerMoveInput(),aim:player?player.aim:0,firing:playerFiring(),
    jump:!!(keys["w"]||keys[" "]||keys["arrowup"]||(player&&player.jumpBufferT>0)),
    weapon:player?player.weapon:"pistol"};
}
function updateGuest(dt){
  if(P.lan.role!=="guest")return false;
  pollLan();
  // Tutorial aberto (local ou do anfitrião): nenhuma previsão, timer,
  // projétil, dano ou câmera avança no convidado. Só o polling LAN
  // continua, para receber a retomada/snapshot congelado.
  if(state.mode!=="playing"||P.tutorial.open||lanTutorialPauseActive())return true;
  const net=lanNet(),now=lanNowMs();
  P.lan.inputT-=dt;
  if(P.lan.inputT<=0){sendGuestInput();P.lan.inputT=1/LAN_NET.inputHz;}
  // previsão local do próprio personagem; bots/dano/objetivos vêm do host
  if(player&&player.alive){
    const move=playerMoveInput();
    if(player.vehicleId){
      // pilotando no convidado: posição vem do mecha interpolado
      const v=P.vehicles.find(x=>x.id===player.vehicleId);
      if(v){player.x=v.x;player.y=v.y-4;player.vx=v.vx||0;player.vy=v.vy||0;player.onGround=!!v.onGround;}
      jumpQueued=false;
    }
    else if(player.turretId){
      const t=P.turrets.find(x=>x.id===player.turretId);
      if(t){player.x=t.x;player.y=t.y-54;}
      player.vx=0;player.vy=0;
    }
    else{
      if(jumpQueued||player.jumpBufferT>0){if(jump(player))jumpQueued=false;}
      moveFighter(player,dt,move);
      lanApplyCorrection(dt); // reconciliação suave, sem rubberband
    }
    if(touch.aimJoy.active&&touch.aimJoy.mag>0.18){player.aim=touch.aimJoy.angle;player.facing=Math.cos(player.aim)>=0?1:-1;}
    if(aim.active)updateAimFromScreen(aim.x,aim.y);
    updateFighterTimers(player,dt);
    if(player.meleeT>0)player.meleeT=Math.max(0,player.meleeT-dt);
    if(player.meleeCd>0)player.meleeCd-=dt;
    // privado.13: tiro previsto na hora (cosmético; dano é do host).
    // O projétil autoritativo substitui o previsto ao chegar.
    if(playerFiring()&&!player.turretId&&!player.vehicleId){
      const before=state.bullets.length;
      if(tryShoot(player))
        for(let i=before;i<state.bullets.length;i++)
          state.bullets[i]._pred=lanNowMs();
    }
    for(const b of state.bullets)if(b._pred){
      b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=(b.grav||0)*dt;
    }
    state.bullets=state.bullets.filter(b=>!b._pred||lanNowMs()-b._pred<260);
    // histórico da previsão p/ reconciliar no instante certo
    net.predHistory.push({t:now,x:player.x,y:player.y});
    while(net.predHistory.length&&now-net.predHistory[0].t>1200)net.predHistory.shift();
  }
  // entidades remotas/bots/mecha/torreta/projéteis: buffer interpolado
  applyLanInterpolation(now);
  for(const f of state.fighters)if(f!==player&&f.alive){advanceRunPhase(f,dt);
    // imunidade/espera/espada descem entre snapshots; vida/escudo só
    // mudam pelo snapshot do anfitrião (autoritativo, sem regen local)
    if(f.spawnProtectT>0)f.spawnProtectT-=dt;
    if(f.shieldRegenT>0)f.shieldRegenT-=dt;
    if(f.auraShieldT>0)f.auraShieldT-=dt;
    if(f.auraHealT>0)f.auraHealT-=dt;
    if(f.auraHitT>0)f.auraHitT-=dt;
    if(f.meleeT>0)f.meleeT=Math.max(0,f.meleeT-dt);
    if(f.meleeCd>0)f.meleeCd-=dt;
    if(f.reloadT>0)f.reloadT=Math.max(0,f.reloadT-dt*1000);
  }
  if(!net.buffer.length)for(const b of state.bullets){b.x+=b.vx*dt;b.y+=b.vy*dt;}
  for(const n of P.notices)n.t-=dt;
  P.notices=P.notices.filter(n=>n.t>0);
  // câmera: quem suaviza é updateCamera (game.js) sobre a posição
  // prevista+reconciliada — sem o caminho cru que competia com ela
  return true;
}



/* ---------- congelamento do tutorial (solo + LAN compartilhado) ----------
   Solo/campanha: openTutorial entra em state.mode="paused" e frame()
   só chama update() em "playing"; bots, projéteis, dano, timers,
   eventos, armadilhas, regen/imunidade, equipamentos, buffs e spawns
   usam dt da simulação, então nada avança e a retomada não dá salto
   (frame recalcula lastTs a cada quadro, inclusive pausado).
   LAN: abrir o tutorial pausa a partida dos DOIS lados. Quem abre é
   o dono da pausa; o outro celular entra na tela de pausa com aviso
   claro e não retoma sozinho. "Pular" volta à pausa e mantém o
   congelamento; só "Voltar à partida"/CONTINUAR do dono retoma.
   Se os dois abrirem, retoma quando os dois fecharem. Inputs
   enfileirados são descartados para nada disparar ao retomar. */
function lanTutorialPauseState(){
  if(!P.lan.tutorialPause)P.lan.tutorialPause={local:false,remote:false,by:null,seq:0,pausedForRemote:false};
  return P.lan.tutorialPause;
}
function lanTutorialPauseActive(){
  const t=lanTutorialPauseState();
  return !!(P.lan.role&&P.lan.connected&&(t.local||t.remote));
}
function lanTutorialPauseSnapshot(){
  const t=lanTutorialPauseState();
  return {active:!!(t.local||t.remote),by:t.by||null,seq:t.seq||0};
}
function clearQueuedLanInputs(){
  P.lan.pending={};P.lan.lastInput=null;
  const f=state.fighters.find(x=>x.remote);
  if(f)f.remoteInput={move:0,aim:f.aim||0,firing:false,jump:false,dash:false,melee:false,ability:false,use:false};
  aim.active=false;aim.pointerId=null;mouse.down=false;
  touch.left=touch.right=false;
  if(typeof resetJoystick==="function")resetJoystick();
  if(typeof resetAimJoystick==="function")resetAimJoystick();
}
function showLanTutorialPauseNotice(){
  const t=lanTutorialPauseState();
  if(t.remote&&!P.tutorial.open)
    notice("🎓 O outro jogador abriu o tutorial — partida pausada para os dois","#ffd76a",4.5);
}
function freezeForRemoteTutorial(){
  const t=lanTutorialPauseState();
  clearQueuedLanInputs();
  if(state.mode==="playing"){
    t.pausedForRemote=true;
    if(typeof pauseGame==="function")pauseGame();
    if(state.mode!=="paused")state.mode="paused";
  }
  if(!P.tutorial.open&&state.mode==="paused"){
    if(typeof renderScore==="function"&&$("pauseScore"))renderScore($("pauseScore"));
    if(typeof show==="function")show("pause");
    const bp=$("btnPause");if(bp)bp.classList.add("hidden");
    if(typeof refreshTouchUI==="function")refreshTouchUI();
  }
  showLanTutorialPauseNotice();
}
function beginLanTutorialPause(){
  if(!P.lan.role||!P.lan.connected)return false;
  const t=lanTutorialPauseState();
  if(t.local)return true;
  t.local=true;t.by=P.lan.role;t.seq=(t.seq||0)+1;
  clearQueuedLanInputs();
  sendLan({type:"tutorialPause",paused:true,by:P.lan.role,seq:t.seq});
  if(P.lan.role==="host")sendLan(snapshot());
  return true;
}
function endLanTutorialPause(){
  const t=lanTutorialPauseState();
  if(!t.local)return !t.remote;
  t.local=false;t.seq=(t.seq||0)+1;
  if(!t.remote)t.by=null;
  clearQueuedLanInputs();
  if(P.lan.role&&P.lan.connected){
    sendLan({type:"tutorialPause",paused:false,by:P.lan.role,seq:t.seq});
    if(P.lan.role==="host")sendLan(snapshot());
  }
  return !t.remote;
}
function applyRemoteTutorialPause(msg){
  if(!P.lan.role||!msg||msg.by===P.lan.role)return false;
  const t=lanTutorialPauseState();
  if(msg.seq&&t.seq&&msg.seq<t.seq)return false;
  if(msg.seq)t.seq=msg.seq;
  if(msg.paused){
    const was=t.remote;
    t.remote=true;t.by=msg.by||t.by;
    freezeForRemoteTutorial();
    if(P.lan.role==="host")sendLan(snapshot());
    return !was;
  }
  t.remote=false;
  if(!t.local)t.by=null;
  clearQueuedLanInputs();
  if(!t.local&&!P.tutorial.open&&t.pausedForRemote&&state.mode==="paused"){
    t.pausedForRemote=false;
    notice("▶ Tutorial fechado — partida retomada","#51ff8a",3);
    if(typeof resumeGame==="function")resumeGame();
  }else if(t.local){
    notice("O outro jogador fechou o tutorial; o seu continua pausando a partida","#ffd76a",3.5);
  }
  return true;
}
function applyLanTutorialPauseSnapshot(snap){
  if(P.lan.role!=="guest"||!snap)return false;
  const t=lanTutorialPauseState();
  if(snap.active&&snap.by==="host"){
    if(!t.remote){t.remote=true;t.by="host";freezeForRemoteTutorial();}
    return true;
  }
  if(!snap.active&&t.remote&&t.by==="host"){
    return applyRemoteTutorialPause({paused:false,by:"host",seq:snap.seq});
  }
  return false;
}
function tutorialFreezeState(){
  const t=lanTutorialPauseState();
  return {tutorialOpen:!!P.tutorial.open,mode:state.mode,
    lanRole:P.lan.role,lanConnected:!!P.lan.connected,
    lanPauseActive:lanTutorialPauseActive(),localOwner:!!t.local,
    remoteOwner:!!t.remote,by:t.by||null,seq:t.seq||0};
}

/* ---------- tutorial dentro da partida (sobre a pausa) ---------- */
/* Passo a passo sobre a partida PAUSADA, destacando os botões reais
   do layout atual (esquema de controle + espada automática). Nada
   retoma até "Voltar à partida"; "Pular" volta para a tela de pausa.
   API p/ testes/capturas: window.SaltoFeatures.tutorial. */
function tutorialSteps(){
  const scheme=settings.controlScheme||"arrows";
  const aimJoy=settings.aimMode!=="touch";
  const autoSword=settings.autoSword!==false;
  const ab=player?abilityFor(player):ABILITIES.humano;
  const moveTargets=scheme==="arrows"?["btnLeft","btnRight"]:["joystick"];
  const jumpTargets=scheme==="joystick"?["joystick"]:["btnJump"];
  const steps=[
    {id:"mover",title:"Mover",targets:moveTargets,
     text:scheme==="arrows"
       ?"Segure ◀ ou ▶ para correr para cada lado. No computador: A/D ou ←/→."
       :"Empurre o joystick esquerdo para o lado que quer correr; quanto mais empurrar, mais rápido. No computador: A/D ou ←/→."},
    {id:"pular",title:"Pular e pulo duplo",targets:jumpTargets,
     text:(scheme==="joystick"
       ?"Empurre o joystick esquerdo para cima para pular. "
       :"Toque em PULAR para pular. ")+
       "No ar, pule de novo para usar o propulsor (pulo duplo) e alcançar plataformas altas. No computador: W ou Espaço, duas vezes para o propulsor."},
    {id:"mirar-atirar",title:"Mirar e atirar",targets:aimJoy?["aimJoystick"]:[],
     text:aimJoy
       ?"Empurre e segure o joystick direito de mira (MIRA) na direção do alvo: você mira e atira sem cobrir a tela, com a mirinha “+”. Segurar continua atirando na cadência da arma. No computador: aponte com o mouse e segure o clique."
       :"Você escolheu atirar tocando na tela: toque e segure onde quer atirar. Nas Configurações dá para trocar pelo joystick direito de mira. No computador: aponte com o mouse e segure o clique."},
    {id:"camera-pinca",title:"Zoom da câmera (pinça)",targets:[],
     text:"Na partida, coloque dois dedos na área do jogo — fora dos joysticks, botões e cards — e afaste os dedos para aproximar a câmera ou junte para afastar. O zoom é suave e contínuo, um pouco além de Perto/Longe, com um indicador pequeno que some sozinho, e fica salvo neste aparelho. Segurando os joysticks com os polegares dá para pinçar com outros dedos: movimento e tiro continuam, só os dedos da pinça não miram. Nas Configurações, Perto/Normal/Longe são atalhos para a mesma câmera."},
    {id:"dash",title:"Dash",targets:["btnDash"],
     text:"Toque em DASH para um avanço rápido na direção que está correndo (ou para onde está virado). Serve para fugir, atravessar vãos e sair da mira. No computador: Shift."},
    {id:"espada",title:"Espada",targets:autoSword?[]:["btnMelee"],
     text:autoSword
       ?"Sua espada automática está LIGADA (Configurações): com um inimigo bem perto, na sua frente e na direção da mira, ela corta sozinha — por isso o botão ESPADA não aparece. Recarga de 1,1s. Desligando nas Configurações, o botão ESPADA volta (recarga de 0,72s). No computador: V."
       :"Toque em ESPADA de perto para sacar a lâmina das costas e cortar: dano e empurrão no inimigo, recarga de 0,72s. Nas Configurações dá para ligar a espada automática (corta sozinha de perto, recarga de 1,1s, e o botão some). No computador: V."},
    {id:"habilidade",title:"Habilidade especial",targets:["btnAbility"],
     text:"Toque em HAB. para usar a habilidade do seu personagem"+(ab?" — a sua agora é "+ab.icon+" "+ab.label+" ("+ab.desc+"), recarga de "+ab.cd+"s":"")+
       ". Cada um dos 8 personagens tem a sua. No computador: G."},
    {id:"trocar-arma",title:"Trocar de arma",targets:["weaponCards"],
     text:"Toque num card embaixo para trocar de arma. Você carrega até 5 armas contando a pistola; arma que acaba a munição ou quebra troca sozinha para outra. Pegar uma repetida restaura munição e durabilidade. No computador: Q/E ou roda do mouse."},
    {id:"recarregar",title:"Recarregar",targets:["btnReload"],
     text:"Toque em RECARREGAR (↻) para recarregar antes de o pente acabar — recarregar no meio do tiroteio deixa você exposto, então escolha o momento. No computador: R."},
    {id:"usar",title:"USAR: torreta e mecha",targets:["btnUse"],forceUse:true,
     text:"Chegue perto de uma torreta ou do mecha e o botão verde USAR aparece (longe ele some para não poluir a tela). Toque para entrar e toque de novo para sair. Dentro, você não usa a arma pessoal: a torreta tem 20s de uso por carga e o mecha 30s, com recarga de 25s. No computador: H."},
    {id:"portas-elevadores",title:"Portas e elevadores",targets:[],
     text:"Na Estação Aurora, as portas são planas e abrem para cima quando você chega perto — o sensor muda de vermelho para amarelo e verde. Nos elevadores, use o painel ao lado do poço para chamar (botão USAR), entre quando a cabine chegar e ela leva você entre os conveses; chamadas entram em fila. Paredes e plataformas protegem: tiros e explosões não atravessam parede."},
    {id:"itens",title:"Itens do mapa",targets:[],
     text:"Pegue armas novas, cura ✚, escudo e melhorias temporárias (dano, velocidade, recarga, propulsor e resistência) espalhados pelo mapa. Eles mudam de lugar a cada reaparecimento, então explore em vez de esperar no mesmo ponto."},
    {id:"escudo-regen",title:"Escudo e regeneração",targets:[],rect:"hud",
     text:"Você nasce e renasce com escudo cheio (100) e 3s de imunidade (aura laranja); atirar, usar a espada ou habilidade ofensiva encerra a imunidade. Depois de 5s sem tomar dano, o escudo regenera +8/s até 100 e a vida +3/s até 100 — tomar dano reinicia a espera. A aura só aparece ao pegar kit (verde), escudo (azul) ou quando o escudo absorve dano."},
    {id:"eventos",title:"Eventos do mapa",targets:[],
     text:"Cada mapa tem 3 eventos sorteados (tempestade, apagão, correnteza e outros): um aviso pequeno aparece no canto por 4 segundos e o efeito dura de 15 a 20 segundos. Leia o aviso, procure abrigo atrás de parede/plataforma e saia das zonas marcadas."},
    {id:"armadilhas",title:"Armadilhas e objetos",targets:[],
     text:"Fique de olho nos objetos do cenário: barris ⚡ explodem (atire de longe ou fuja do raio), painéis ⚙ abrem atalhos e plataformas com setas lançam você. Zonas marcadas no chão, poças e cristais instáveis também machucam — não fique parado neles."},
    {id:"pausa",title:"Pausa",targets:["btnPause"],
     text:"Toque em ❚❚ (ou P/Esc no computador) para pausar: dá para continuar, abrir as Configurações, rever este tutorial, reiniciar ou voltar ao menu. A partida fica congelada enquanto você lê."},
  ];
  return steps;
}
function ensureTutorialDom(){
  let overlay=$("tutorialOverlay");
  if(!overlay&&document.createElement&&document.body&&document.body.appendChild){
    overlay=document.createElement("section");
    overlay.id="tutorialOverlay";
    overlay.className="tutorial-overlay hidden";
    overlay.innerHTML=
      "<div class='tutorial-highlight' id='tutorialHighlight'></div>"+
      "<div class='tutorial-card' id='tutorialCard' role='dialog' aria-modal='true' aria-labelledby='tutorialTitle'>"+
      "<p class='tutorial-kicker' id='tutorialKicker'></p>"+
      "<h2 id='tutorialTitle'></h2><p id='tutorialText'></p>"+
      "<div class='tutorial-dots' id='tutorialDots'></div>"+
      "<div class='tutorial-actions'>"+
      "<button type='button' class='btn' id='btnTutorialPrev'>Anterior</button>"+
      "<button type='button' class='btn primary' id='btnTutorialNext'>Próximo</button>"+
      "<button type='button' class='btn' id='btnTutorialSkip'>Pular</button>"+
      "<button type='button' class='btn tutorial-back' id='btnTutorialBack'>Voltar à partida</button>"+
      "</div></div>";
    ($("wrap")||document.body).appendChild(overlay);
  }
  if(overlay&&!overlay._tutorialBound){
    overlay._tutorialBound=true;
    const on=(id,fn)=>{const el=$(id);if(el)el.addEventListener("click",fn);};
    on("btnTutorialPrev",()=>tutorialPrev());
    on("btnTutorialNext",()=>tutorialNext());
    on("btnTutorialSkip",()=>tutorialSkip());
    on("btnTutorialBack",()=>tutorialBackToMatch());
  }
  return overlay;
}
function ensurePauseTutorialButton(){
  let btn=$("btnPauseTutorial");
  if(!btn&&document.createElement){
    const pauseCard=document.querySelector?document.querySelector("#pause .pause-card"):null;
    if(pauseCard&&pauseCard.appendChild){
      btn=document.createElement("button");
      btn.id="btnPauseTutorial";btn.type="button";btn.className="btn";
      btn.textContent="🎓 TUTORIAL";
      pauseCard.appendChild(btn);
    }
  }
  if(btn&&!btn._tutorialBound){
    btn._tutorialBound=true;
    btn.addEventListener("click",()=>{initAudio();safeSfx("ui");openTutorial();});
  }
  return btn;
}
function tutorialTargetRect(step){
  const wrap=$("wrap");
  const wrapRect=wrap&&wrap.getBoundingClientRect?wrap.getBoundingClientRect()
    :{left:0,top:0,width:window.innerWidth||1280,height:window.innerHeight||720};
  if(step.rect==="hud")
    return {left:wrapRect.left+8,top:wrapRect.top+44,width:230,height:64,wrapRect};
  let rect=null;
  for(const id of step.targets||[]){
    const el=$(id);
    if(!el||!el.getBoundingClientRect)continue;
    if(el.classList&&el.classList.contains("hidden"))continue;
    if(el.style&&el.style.display==="none")continue;
    const r=el.getBoundingClientRect();
    if(!r||(!r.width&&!r.height))continue;
    rect=rect?{left:Math.min(rect.left,r.left),top:Math.min(rect.top,r.top),
      right:Math.max(rect.right,r.right),bottom:Math.max(rect.bottom,r.bottom)}
      :{left:r.left,top:r.top,right:r.right,bottom:r.bottom};
  }
  if(!rect)return null;
  return {left:rect.left,top:rect.top,width:rect.right-rect.left,
    height:rect.bottom-rect.top,wrapRect};
}
function renderTutorialStep(){
  const t=P.tutorial,step=t.steps[t.index];
  if(!step)return null;
  const overlay=ensureTutorialDom();
  if(!overlay)return step;
  overlay.classList.remove("hidden");
  const kicker=$("tutorialKicker"),title=$("tutorialTitle"),text=$("tutorialText"),
    dots=$("tutorialDots"),prev=$("btnTutorialPrev"),next=$("btnTutorialNext"),
    hl=$("tutorialHighlight"),card=$("tutorialCard");
  if(kicker)kicker.textContent="Tutorial · passo "+(t.index+1)+" de "+t.steps.length;
  if(title)title.textContent=step.title;
  if(text)text.textContent=step.text;
  if(dots)dots.innerHTML=t.steps.map((s,i)=>
    "<span class='"+(i===t.index?"on":i<t.index?"done":"")+"'></span>").join("");
  if(prev)prev.disabled=t.index<=0;
  if(next)next.textContent=t.index>=t.steps.length-1?"Concluir":"Próximo";
  // USAR só existe perto de equipamento: força a exibição neste passo
  // para destacar o botão real, na posição real do layout.
  const useBtn=$("btnUse");
  if(useBtn&&useBtn.classList){
    useBtn.classList.toggle("tutorial-force",!!step.forceUse);
    if(step.forceUse)useBtn.classList.remove("use-hidden");
  }
  const rect=tutorialTargetRect(step);
  if(hl&&hl.style){
    if(rect){
      const pad=8;
      hl.style.display="block";
      hl.style.left=(rect.left-rect.wrapRect.left-pad)+"px";
      hl.style.top=(rect.top-rect.wrapRect.top-pad)+"px";
      hl.style.width=(rect.width+pad*2)+"px";
      hl.style.height=(rect.height+pad*2)+"px";
    }else hl.style.display="none";
  }
  if(card&&card.classList){
    const vh=window.innerHeight||720;
    const targetLow=rect&&(rect.top+rect.height/2)>vh*0.52;
    card.classList.toggle("tutorial-card-top",!!targetLow);
    card.classList.toggle("tutorial-card-bottom",!targetLow);
  }
  return step;
}
function openTutorial(index){
  if(state.mode!=="playing"&&state.mode!=="paused")return false;
  if(P.tutorial.open){renderTutorialStep();return true;}
  if(state.mode==="playing"&&typeof pauseGame==="function")pauseGame();
  if(state.mode!=="paused")state.mode="paused";
  // Congela solo/campanha pela pausa e, no LAN, pausa os dois lados.
  beginLanTutorialPause();
  P.tutorial.open=true;
  P.tutorial.steps=tutorialSteps();
  P.tutorial.index=clamp(Number(index)||0,0,P.tutorial.steps.length-1);
  ensureTutorialDom();ensurePauseTutorialButton();
  const pause=$("pause");if(pause)pause.classList.add("hidden");
  // botões reais visíveis atrás do overlay (sem receber toque)
  for(const id of ["touchUI","weaponCards","btnPause"]){
    const el=$(id);if(el)el.classList.remove("hidden");
  }
  const touchUI=$("touchUI");
  if(touchUI)touchUI.classList.add("tutorial-locked");
  if(typeof applyControlSettings==="function")applyControlSettings();
  renderTutorialStep();
  return true;
}
function closeTutorial(){
  P.tutorial.open=false;
  const overlay=$("tutorialOverlay");
  if(overlay)overlay.classList.add("hidden");
  const touchUI=$("touchUI");
  if(touchUI)touchUI.classList.remove("tutorial-locked");
  const useBtn=$("btnUse");
  if(useBtn&&useBtn.classList)useBtn.classList.remove("tutorial-force");
  _useBtnBits=-1; // tutorial mexeu nas classes: reavalia o USAR
  if(typeof updateUseButton==="function")updateUseButton();
}
function tutorialSkip(){
  if(!P.tutorial.open)return false;
  closeTutorial();
  // Pular volta para a pausa — a partida continua congelada (no LAN,
  // continua pausada para os dois até o dono retomar).
  if(state.mode==="paused"){
    if(typeof renderScore==="function"&&$("pauseScore"))renderScore($("pauseScore"));
    if(typeof show==="function")show("pause");
    const bp=$("btnPause");if(bp)bp.classList.add("hidden");
    if(typeof refreshTouchUI==="function")refreshTouchUI();
  }
  return true;
}
function tutorialBackToMatch(){
  if(!P.tutorial.open)return false;
  closeTutorial();
  const canResume=endLanTutorialPause();
  if(!canResume){
    lanTutorialPauseState().pausedForRemote=true;
    // O outro jogador também está no tutorial: segue congelado.
    if(state.mode==="paused"){
      if(typeof renderScore==="function"&&$("pauseScore"))renderScore($("pauseScore"));
      if(typeof show==="function")show("pause");
    }
    notice("🎓 O outro jogador ainda está no tutorial — partida pausada","#ffd76a",4);
    return true;
  }
  if(state.mode==="paused"&&typeof resumeGame==="function")resumeGame();
  else if(state.mode==="paused"){state.mode="playing";if(typeof show==="function")show(null);}
  return true;
}
function tutorialNext(){
  if(!P.tutorial.open)return false;
  if(P.tutorial.index>=P.tutorial.steps.length-1)return tutorialSkip();
  P.tutorial.index++;renderTutorialStep();return true;
}
function tutorialPrev(){
  if(!P.tutorial.open||P.tutorial.index<=0)return false;
  P.tutorial.index--;renderTutorialStep();return true;
}
function tutorialGoTo(index){
  if(!P.tutorial.open)return false;
  P.tutorial.index=clamp(Number(index)||0,0,P.tutorial.steps.length-1);
  renderTutorialStep();return true;
}
const tutorialApi={
  open:openTutorial,close:tutorialSkip,skip:tutorialSkip,back:tutorialBackToMatch,
  next:tutorialNext,prev:tutorialPrev,goTo:tutorialGoTo,
  steps:()=>tutorialSteps(),
  current:()=>P.tutorial.steps[P.tutorial.index]||null,
  state:()=>({open:P.tutorial.open,index:P.tutorial.index,
    total:P.tutorial.steps.length,
    step:P.tutorial.steps[P.tutorial.index]||null,mode:state.mode,
    freeze:tutorialFreezeState()}),
};


/* Retomar pela pausa respeita o dono do tutorial no LAN: quem não
   abriu não despausa a partida do outro. Quem abriu e toca CONTINUAR
   encerra a pausa compartilhada e avisa o outro celular. Sair para o
   menu/reiniciar também encerra a pausa do dono (sem deixar o outro
   congelado numa partida abandonada). */
const originalResumeGame=resumeGame;
resumeGame=function(){
  if(P.tutorial.open)return;
  const t=lanTutorialPauseState();
  if(P.lan.role&&P.lan.connected&&t.remote&&!t.local){
    notice("🎓 O outro jogador está no tutorial — aguardando ele voltar à partida","#ffd76a",4);
    if(state.mode==="paused"&&typeof show==="function")show("pause");
    return;
  }
  if(t.local&&!endLanTutorialPause()){
    t.pausedForRemote=true;
    notice("🎓 O outro jogador ainda está no tutorial — partida pausada","#ffd76a",4);
    if(state.mode==="paused"&&typeof show==="function")show("pause");
    return;
  }
  return originalResumeGame();
};
const originalGoMenu=goMenu;
goMenu=function(){
  if(P.tutorial.open)closeTutorial();
  endLanTutorialPause();
  return originalGoMenu();
};
const originalStartGame=startGame;
startGame=function(mapId,modeId){
  if(P.tutorial.open)closeTutorial();
  endLanTutorialPause();
  const t=lanTutorialPauseState();
  t.remote=false;t.pausedForRemote=false;if(!t.local)t.by=null;
  return originalStartGame(mapId,modeId);
};

/* ---------- inicialização / API ---------- */
/* Voltar do Android nas telas v0.9: seletor LAN fecha primeiro, diálogo
   volta pelo botão secundário, campanha/perfil/local voltam ao menu
   (local encerra a sala). Retorna false fora dessas telas. */
function handleBack(){
  if(P.tutorial.open){tutorialSkip();return true;}
  if(P.lan.picker){closeLanPicker();return true;}
  const visible=id=>{const el=$(id);return el&&!el.classList.contains("hidden");};
  if(visible("dialogue")||state.mode==="dialogue"){
    const d=P.dialogue;
    if(d&&d.onSecondary)d.onSecondary();else goMenu();
    return true;
  }
  if(visible("localMulti")||state.mode==="localMulti"){
    stopLanDiscovery();closeLanPicker();closeLan(true);clearLanSelection();goMenu();return true;
  }
  if(visible("campaign")||state.mode==="campaign"){goMenu();return true;}
  if(visible("profile")||state.mode==="profile"){goMenu();return true;}
  return false;
}
function bindPrivateUI(){
  const on=(id,fn)=>{const el=$(id);if(el)el.addEventListener("click",()=>{initAudio();safeSfx("ui");fn();});};
  ensureTutorialDom();ensurePauseTutorialButton();
  window.addEventListener("resize",()=>{if(P.tutorial.open)renderTutorialStep();});
  on("btnCampaign",openCampaign);
  on("btnProfile",openProfile);
  on("btnLocalMulti",openLocal);
  on("btnCampaignBack",goMenu);
  on("btnProfileBack",goMenu);
  on("btnLocalBack",()=>{stopLanDiscovery();closeLanPicker();closeLan(true);clearLanSelection();goMenu();});
  on("campaignTabMain",()=>{P.campaignTab="main";P.selectedMission=null;renderCampaign();});
  on("campaignTabEnemy",()=>{P.campaignTab="enemy";P.selectedMission=null;renderCampaign();});
  on("btnDialoguePrimary",()=>{const d=P.dialogue;if(d&&d.onPrimary)d.onPrimary();});
  on("btnDialogueSecondary",()=>{const d=P.dialogue;if(d&&d.onSecondary)d.onSecondary();else goMenu();});
  window.addEventListener("beforeunload",()=>{try{closeLan(true);}catch(e){}});
  window.addEventListener("resize",updateKeyboardViewport);
  if(window.visualViewport&&window.visualViewport.addEventListener){
    window.visualViewport.addEventListener("resize",updateKeyboardViewport);
    window.visualViewport.addEventListener("scroll",updateKeyboardViewport);
  }
  // O lobby também precisa processar eventos LAN (antes o polling só
  // rodava durante a partida e a conexão parecia nunca acontecer).
  setInterval(()=>{
    pollLan();
    const before=P.lan.rooms.length;
    P.lan.rooms=P.lan.rooms.filter(r=>Date.now()-r.seenAt<6500);
    // expiração só atualiza a lista (parcial se digitando); a sala
    // selecionada continua visível via lanVisibleRooms()
    if(state.mode==="localMulti"&&P.lan.rooms.length!==before)renderLocal();
  },150);
}
loadProfile();
bindPrivateUI();
if(window.__SALTO__){window.__SALTO__.resumeGame=resumeGame;window.__SALTO__.goMenu=goMenu;window.__SALTO__.startGame=startGame;}
window.SaltoFeatures={
  interpObjects(){return [...P.turrets,...P.vehicles,...P.drones];},
  version:VERSION,P,CAMPAIGN,RARITIES,BUFFS,ABILITIES,
  profile:()=>P.profile,levelInfo,addXp,notice,openCampaign,openProfile,openLocal,renderCampaign,renderProfile,renderLocal,
  startMission,missionProgress,finishMission,bossDef,makeBoss,
  doDash,doMelee,doAbility,useInteract,keyAction,touchAction,botActions,
  preparePickup,upgradeRarity,applyBuffPickup,damageMultiplier,rateMultiplier,reloadMultiplier,magCapacity,
  wearMultiplier,speedMultiplier,bulletColor,rarityColor,rarityLabel,raritySuffix,rollRarity,
  adjustDamage,beforeKill,afterKill,afterPickup,bulletHitSolid,bulletHitEntity,explosionHit,damageCover,
  updateFighterFeature,updatePlayerFeature,beforeUpdate,afterUpdate,updateGuest,drawWorld,drawScreen,drawBuffPickup,equipmentSpriteForGL,equipmentSequenceForGL:equipmentSpriteForGL,preloadEquipmentForGL,equipmentCacheStats,handleBack,showMissionBriefing,onAimAssistChanged,refreshLanDifficulty,lanEffectiveDifficulty,lanDifficultyNote,useButtonShouldShow,updateUseButton,
  lanAvailable,hostLan,joinLan,closeLan,startLanMatch,startSoloFromLan,openLanPicker,closeLanPicker,startLanDiscovery,stopLanDiscovery,snapshot,applySnapshot,handleLanMessage,pollLan,lanEncodeSnapshot,lanDecodeSnapshot,lanNetStats,
  LAN_NET,lanNetStats,resetLanNet,applyLanInterpolation,lanSnapRateHz,lanSampleBuffer,
  setLanRelation,applyLanRelation,lanRelation,lanRelationLabel,lanRelationNote,lanRelationHtml,
  sendGuestInput,queueGuestAction,isFriendly,
  selectLanRoom,clearLanSelection,cancelLanSelection,lanEffectiveHost,lanVisibleRooms,captureLanInputs,updateLocalDynamic,updateKeyboardViewport,lanErrorTitle,setupCovers,
  tutorial:tutorialApi,openTutorial,tutorialSteps,tutorialFreezeState,lanTutorialPauseActive,beginLanTutorialPause,endLanTutorialPause,applyRemoteTutorialPause,clearQueuedLanInputs,
  AUTO_SWORD,OFFENSIVE_ABILITIES,meleeStats,autoSwordEnabledFor,autoSwordTarget,tryAutoSword,doMelee,
  onSwordConfigChanged,applyRemoteSwordConfig,fighterSnap,setupLanMatch,ensureGuestMatch,
  setupPrivateWorld,nearestUsable,nearestEquipment,interactPromptState,equipmentHudState,drawEquipmentHud,drawInteractPrompt,equipmentDistance,equipmentRadius,TURRET_USE_RADIUS,MECHA_USE_RADIUS,abilityFor,onStartGame,onEndMatch,turretCardHTML,drawTurret,exitTurret,updateTurrets,fireTurret,
  mechaCardHTML,drawVehicle,drawMecha:drawVehicle,updateVehicles,fireMecha,enterMecha,exitMecha,mechaCannon,mechaLegPose,
  TURRET_USE_TIME,TURRET_RECHARGE_TIME,TURRET_HP,TURRET_RESPAWN_TIME,TURRET_DAMAGE,TURRET_FIRE_CD,
  MECHA_HP,MECHA_USE_TIME,MECHA_RECHARGE_TIME,MECHA_RESPAWN_TIME,MECHA_DAMAGE,MECHA_FIRE_CD,
  MECHA_MAX_SPEED,MECHA_ACCEL,MECHA_JUMP_VY,MECHA_GRAVITY,MECHA_WARN_TIME,MECHA_SHELL_SPEED,
};
})();

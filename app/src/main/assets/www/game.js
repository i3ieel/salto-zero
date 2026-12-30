"use strict";
/* SALTO ZERO v0.9.6-beta.6 (promovida da privado.14 aprovada) — diagonal seguindo a mira, painel/fila de chamada dos elevadores com botão USAR visível, LAN do convidado suave (previsão local, snapshot delta, diagnóstico ping/jitter/perda) e loading mais rápido; base privado.12/beta.4 — grade de segurança nos poços de elevador, working-set íntegro, arma na mão sincronizada, pegar sem trocar. arena shooter 2D original.
   HTML5 Canvas + JavaScript puro, sem dependências externas (offline).
   Todo o conteúdo (arte, nomes, mapa, sons) é original, desenhado/sintetizado em código. */

// ---------------------------------------------------------------- util
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const dist2=(ax,ay,bx,by)=>{const dx=ax-bx,dy=ay-by;return dx*dx+dy*dy;};
const _elCache={};
const $=id=>{
  const cached=_elCache[id];
  if(cached&&cached.isConnected!==false)return cached;
  const el=document.getElementById(id);
  if(el)_elCache[id]=el;
  return el;
};
function angDiff(a,b){let d=a-b;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d;}

const canvas=$("game"); let ctx=canvas.getContext("2d"); const mainCtx=ctx;
let VW=1280, VH=720, DPR=1;
// ---------------------------------------------------------------- performance (v0.9.5, sem mudar visual/mecânicas)
// Resolução/nitidez: Qualidade perto do DPR real (teto 1,85) e
// Desempenho em 1,30 — nada de cair para ~1092x503 (upscale 2,3x,
// borrado) como na v0.9.4. A qualidade dinâmica corta PRIMEIRO o custo
// invisível (fx: partículas/estrelas/shadowBlur restante) em degraus
// discretos e SÓ DEPOIS a resolução, com piso alto (0,85 Qualidade /
// 0,80 Desempenho), histerese (desce <48 FPS sustentado, sobe >57 por
// 4s) e resize só quando o degrau de resolução muda de verdade.
// Não é promessa de 60 FPS no POCO: é tirar o borrão e o custo de ops;
// a prova continua sendo o aparelho.
const PERF_CFG={qualityDprCap:1.85,performanceDpr:1.3,
  minDprScale:0.85,minDprScaleQuality:0.85,minDprScalePerformance:0.8,
  minFxScale:0.32,shadowCutFx:0.85,lowFps:48,severeFps:32,highFps:57,
  fxSteps:[1,0.82,0.64,0.46,0.32],
  dprStepsQuality:[1,0.94,0.88,0.85],
  dprStepsPerformance:[1,0.93,0.86,0.8],
  maxCanvasW:2560,maxCanvasPx:3200000};
const perfState={dprScale:1,fxScale:1,fxStep:0,dprStep:0,lowT:0,highT:0,
  adjustT:0,perfFps:60,mode:null,resizes:0,workMs:8,presentedMs:16.7,
  refreshHz:60,renderFps:60,simSteps:0,renders:0,skippedRenders:0,
  // privado.3: em partida DPR/fx/resolução NÃO mudam. O governador só
  // observa e guarda no máximo um degrau pendente p/ aplicar fora da
  // partida (menu/próxima partida, antes do preload).
  pendingAdjust:0,fixedInMatch:false,matchQuality:null,matchDpr:0,
  matchFxScale:1,appliedWinW:0,appliedWinH:0,deferredResizes:0};
// Instrumentação leve atrás de flag (?perf=1 ou localStorage
// "salto-zero-perf"=1): desligada, o custo é um teste booleano por
// seção do render; ligada, mede tempo por sistema e contadores de
// cache/ops próprias (gradientes, glow, tiles, máscaras, resolução).
const perfDebugOn=(()=>{try{
  return new URLSearchParams(location.search).get("perf")==="1"||
    (window.localStorage&&localStorage.getItem("salto-zero-perf")==="1");
}catch(e){return false;}})();
const perfStats={frames:0,frameMs:0,sections:{},gradHit:0,gradMiss:0,
  glow:0,measureHit:0,measureMiss:0,tileHit:0,tileBake:0,tileFallback:0,
  tileStale:0,tilePrefetch:0,contourHit:0,contourBake:0,maskBake:0,
  spriteHit:0,spriteBake:0,spriteFallback:0,equipmentHit:0,equipmentBake:0,
  gunHit:0,gunBake:0,shadow:0,domWrites:0,audioVoices:0,audioDropped:0,
  spriteStale:0,tileVector:0,bakeBlocked:0,preloadBakes:0,preloadHits:0};
function perfSection(name,ms){
  if(!perfDebugOn)return;
  const sec=perfStats.sections[name]||(perfStats.sections[name]={ms:0,n:0,max:0});
  sec.ms+=ms;sec.n++;if(ms>sec.max)sec.max=ms;
}
// ---------------------------------------------------------------- privado.3
const GAME_VERSION="0.9.6-beta.6";
// Bake só em preload/warmup ou fora de partida. Durante playing/paused
// o gameplay usa cache/stale/vetor — nunca assa sprite/tile/equipamento
// no meio do combate (era a fonte dos uploads/travamentos da privado.2).
let _warmupBake=false,_preloadBake=false;
function _inMatch(){
  return typeof state!=="undefined"&&!!state&&
    (state.mode==="playing"||state.mode==="paused");
}
function _bakeAllowed(){return _warmupBake||_preloadBake||!_inMatch();}
function _bakeBlocked(){perfStats.bakeBlocked++;return false;}
// Diagnóstico (diagnostic.js, opcional): objetos reutilizados, sem
// alocação por frame. _diagRef é relido a cada frame apresentado.
let _diagRef=null,_diagOn=false,_diagInited=false;
const _diagCtx={map:"",mapId:"",mode:"",modeId:"",screen:"",state:"",
  quality:"",renderer:"canvas",zoom:0,cameraView:0,resolution:"",
  canvasWidth:0,canvasHeight:0,dpr:0,fxScale:1,inMatch:false,playing:false};
const _diagMetrics={dtMs:16.7,workMs:0,updateMs:0,renderMs:0,entities:0,
  bullets:0,particles:0,drawCalls:0,uploads:0,uploadKB:0,bakes:0,quads:0,
  cacheMB:0,zoom:0,cameraView:0,simSteps:0,skippedRenders:0,fxScale:1,dpr:0};
let _diagPrevBakes=0,_diagPrevSkipped=0;
function _diagLookup(){
  _diagRef=(typeof window!=="undefined"&&window.SaltoDiag)||null;
  _diagOn=!!(_diagRef&&_diagRef.frameStart);
  return _diagRef;
}
function diagInit(){
  const d=_diagLookup();if(!d||!d.init)return false;
  try{d.init({appVersion:GAME_VERSION,enabled:true});}catch(e){return false;} // beta.4/privado.9: coleta sempre ligada ao abrir (toggle vale na sessão); export sem quadros não ajuda
  _diagInited=true;diagContext();return true;
}
function diagContext(){
  const d=_diagRef||_diagLookup();if(!d||!d.setContext)return;
  try{
    const c=_diagCtx;
    c.mapId=(typeof currentMap!=="undefined"&&currentMap)?currentMap.id:"";
    c.map=(typeof currentMap!=="undefined"&&currentMap)?currentMap.name:c.mapId;
    c.modeId=(typeof state!=="undefined"&&state)?(state.matchMode||""):"";
    c.mode=c.modeId;
    c.screen=(typeof state!=="undefined"&&state)?state.mode:"";
    c.state=c.screen;
    c.quality=(typeof settings!=="undefined"&&settings)?settings.quality:"quality";
    c.renderer=(typeof webglIsActive==="function"&&webglIsActive())?"webgl":"canvas";
    c.cameraView=(typeof cameraViewCurrent!=="undefined")?Math.round(cameraViewCurrent):0;
    c.zoom=(typeof cameraZoom==="function")?Math.round(cameraZoom()*1000)/1000:0;
    c.canvasWidth=canvas.width;c.canvasHeight=canvas.height;
    c.resolution=canvas.width+"x"+canvas.height;
    c.dpr=Math.round(DPR*100)/100;
    c.fxScale=Math.round(perfFx()*100)/100;
    c.inMatch=_inMatch();
    try{
      const F=window.SaltoFeatures;
      c.lan=(F&&F.lanNetStats&&F.P&&F.P.lan&&F.P.lan.role)?
        Object.assign({role:F.P.lan.role,connected:!!F.P.lan.connected},F.lanNetStats()):null;
    }catch(e){c.lan=null;}
    c.playing=typeof state!=="undefined"&&!!state&&state.mode==="playing";
    d.setContext(c);
  }catch(e){}
}
function _diagBegin(name){if(_diagOn&&_diagRef.begin)_diagRef.begin(name);}
function _diagEnd(name){if(_diagOn&&_diagRef.end)_diagRef.end(name);}
function _diagMark(name,ms){
  if(_diagOn&&_diagRef.markSystem)_diagRef.markSystem(name,ms);
}
const qA=v=>(Math.round(v*50)/50).toFixed(2);
function perfFx(){
  const base=(typeof settings!=="undefined"&&settings.quality==="performance")?0.5:1;
  return base*perfState.fxScale;
}
// Escala de partículas segue o fx (corte invisível antes da resolução).
function perfParticleScale(){return clamp(perfFx(),0.3,1);}
// shadowBlur só com fôlego; no caminho quente ele foi trocado por
// sprite de glow pré-renderizado (drawGlow) — o que resta (texto da
// proa, laser de armadilha, banner) continua passando por aqui.
function perfShadow(v){perfStats.shadow++;return perfFx()<PERF_CFG.shadowCutFx?0:v;}
function perfDprSteps(){
  return (typeof settings!=="undefined"&&settings.quality==="performance")
    ?PERF_CFG.dprStepsPerformance:PERF_CFG.dprStepsQuality;
}
// Governador privado.3: durante a partida ele NÃO muda DPR, fx nem
// resolução (qualidade fixa escolhida no início). Só mede e, se o
// desempenho ficar baixo/alto de forma sustentada, guarda UM degrau
// pendente. applyPendingPerfQuality() aplica esse degrau fora da
// partida (menu ou início da próxima, antes do preload) — fx primeiro
// ao descer, nitidez primeiro ao subir, sempre com piso alto.
function _perfStepDown(){
  if(perfState.fxStep<PERF_CFG.fxSteps.length-1){
    perfState.fxStep++;perfState.fxScale=PERF_CFG.fxSteps[perfState.fxStep];
    return true;
  }
  const steps=perfDprSteps();
  if(perfState.dprStep<steps.length-1){
    perfState.dprStep++;perfState.dprScale=steps[perfState.dprStep];
    resize();return true;
  }
  return false;
}
function _perfStepUp(){
  if(perfState.dprStep>0){
    perfState.dprStep--;perfState.dprScale=perfDprSteps()[perfState.dprStep];
    resize();return true;
  }
  if(perfState.fxStep>0){
    perfState.fxStep--;perfState.fxScale=PERF_CFG.fxSteps[perfState.fxStep];
    return true;
  }
  return false;
}
function applyPendingPerfQuality(){
  if(_inMatch()||!perfState.pendingAdjust)return false;
  const dir=perfState.pendingAdjust;perfState.pendingAdjust=0;
  perfState.lowT=0;perfState.highT=0;perfState.adjustT=0;
  return dir<0?_perfStepDown():_perfStepUp();
}
function updatePerfQuality(rawDt,workMs){
  if(typeof state==="undefined"||!(rawDt>0)||rawDt>=0.25)return false;
  if(state.mode!=="playing"){
    // fora da partida é o único momento seguro p/ adaptar
    if(state.mode!=="paused")applyPendingPerfQuality();
    return false;
  }
  // Com pacing de 60, o intervalo apresentado sozinho esconde custo:
  // 16,7ms pode ser folga ou quadro no limite. O governador usa o
  // maior entre trabalho CPU medido e apresentação (GPU/composição).
  let inst=1/Math.max(rawDt,0.001);
  if(workMs!=null&&Number.isFinite(workMs)){
    perfState.workMs=lerp(perfState.workMs,workMs,0.14);
    perfState.presentedMs=lerp(perfState.presentedMs,rawDt*1000,0.14);
    const effectiveMs=Math.max(perfState.workMs,perfState.presentedMs*0.94);
    inst=Math.min(60,1000/Math.max(effectiveMs,1));
  }
  perfState.perfFps=lerp(perfState.perfFps,inst,0.12);
  perfState.adjustT+=rawDt;
  if(perfState.perfFps<PERF_CFG.lowFps)
    perfState.lowT+=rawDt*(perfState.perfFps<PERF_CFG.severeFps?2:1);
  else perfState.lowT=Math.max(0,perfState.lowT-rawDt*2);
  if(perfState.perfFps>PERF_CFG.highFps)perfState.highT+=rawDt;
  else perfState.highT=0;
  // Nenhuma mudança agora: só intenção p/ depois da partida. Baixo
  // sustentado (>2,5s) pede um degrau p/ baixo; folga longa (>6s)
  // devolve um degrau. Nunca mais de um degrau pendente.
  if(perfState.perfFps<PERF_CFG.lowFps&&inst<PERF_CFG.lowFps+6&&
     perfState.lowT>2.5){
    perfState.pendingAdjust=-1;perfState.lowT=0;
  }else if(perfState.highT>6&&(perfState.dprStep>0||perfState.fxStep>0)){
    perfState.pendingAdjust=1;perfState.highT=0;
  }
  return false;
}
function resize(force){
  const quality=(typeof settings!=="undefined"&&settings.quality==="performance")
    ?"performance":"quality";
  const winW=window.innerWidth,winH=window.innerHeight;
  // Em partida, resize NÃO invalida canvas/caches por troca de
  // qualidade/degrau nem por tremida pequena da janela: só mudança
  // real de janela/orientação (giro ou delta grande) reaplica.
  if(_inMatch()&&!force&&perfState.appliedWinW){
    const orientFlip=(perfState.appliedWinW>perfState.appliedWinH)!==(winW>winH);
    const bigChange=Math.abs(winW-perfState.appliedWinW)>48||
      Math.abs(winH-perfState.appliedWinH)>48;
    if(!orientFlip&&!bigChange){
      perfState.deferredResizes++;
      const hint=$("rotateHint");
      if(hint&&hint.classList)
        hint.classList.toggle("hidden",!(VH>VW&&state.mode==="playing"));
      return false;
    }
  }
  if(perfState.mode!==quality){ // trocou o modo: degraus recomeçam do topo
    perfState.mode=quality;perfState.fxStep=0;perfState.dprStep=0;
    perfState.fxScale=1;perfState.dprScale=1;perfState.lowT=0;perfState.highT=0;
    perfState.pendingAdjust=0;
  }
  const deviceDpr=window.devicePixelRatio||1;
  let dpr=(quality==="performance"
    ?Math.min(deviceDpr,PERF_CFG.performanceDpr)
    :Math.min(deviceDpr,PERF_CFG.qualityDprCap))*perfState.dprScale;
  VW=winW;VH=winH;
  // teto de pixels p/ telas CSS enormes (desktop 4K): nitidez sem
  // estourar fill-rate/memória; no POCO (1255 CSS) não morde.
  if(VW*dpr>PERF_CFG.maxCanvasW)dpr=PERF_CFG.maxCanvasW/VW;
  if(VW*VH*dpr*dpr>PERF_CFG.maxCanvasPx)
    dpr=Math.sqrt(PERF_CFG.maxCanvasPx/(VW*VH));
  DPR=Math.max(0.5,dpr);
  perfState.appliedWinW=winW;perfState.appliedWinH=winH;
  const w=Math.round(VW*DPR),h=Math.round(VH*DPR);
  if(canvas.width!==w||canvas.height!==h){ // sem resize à toa (limpa o canvas)
    canvas.width=w;canvas.height=h;perfState.resizes++;
    if(typeof bgLayersInvalidate==="function")bgLayersInvalidate();
    if(window.SaltoGL&&SaltoGL.canvas)SaltoGL.resize(VW,VH,DPR);
    diagContext();
  }
  ctx.imageSmoothingEnabled=true;
  const hint=$("rotateHint");
  if(hint&&hint.classList)
    hint.classList.toggle("hidden",!(VH>VW&&typeof state!=="undefined"&&state.mode==="playing"));
  return true;
}
window.addEventListener("resize",()=>resize());

// ---- caches LRU com teto de entradas e de memória estimada ----
function makeLru(maxEntries,maxBytes){
  return {map:new Map(),bytes:0,maxEntries:maxEntries||256,maxBytes:maxBytes||0,
    get(k){const v=this.map.get(k);
      if(v!==undefined){this.map.delete(k);this.map.set(k,v);}return v;},
    set(k,v,bytes){
      const old=this.map.get(k);
      if(old!==undefined){this.bytes-=(old&&old._bytes)||0;this.map.delete(k);}
      try{v._bytes=bytes||0;}catch(e){}
      this.bytes+=bytes||0;this.map.set(k,v);
      while(this.map.size>this.maxEntries||
            (this.maxBytes&&this.bytes>this.maxBytes&&this.map.size>1)){
        let victim=null;
        for(const cand of this.map.keys()){
          if(cand===k)continue;
          const cv=this.map.get(cand);
          // pin protege o working set, mas teto duro de memória vence:
          // acima de 1,25x o teto, o pinado mais antigo sai mesmo assim
          if(cv&&cv._pinnedUntil>perfStats.frames&&
             !(this.maxBytes&&this.bytes>this.maxBytes*1.25))continue;
          victim=cand;break;
        }
        if(victim==null)break;
        const fv=this.map.get(victim);this.bytes-=(fv&&fv._bytes)||0;this.map.delete(victim);
      }
      return v;},
    delete(k){const v=this.map.get(k);if(v!==undefined){this.bytes-=(v&&v._bytes)||0;this.map.delete(k);}return v;},
    clear(){this.map.clear();this.bytes=0;},
    get size(){return this.map.size;}};
}
function makeCanvas(w,h){
  const cv=document.createElement("canvas");
  cv.width=Math.max(1,Math.round(w));cv.height=Math.max(1,Math.round(h));
  return cv;
}
function canvasBytes(cv){return cv&&cv.width&&cv.height?cv.width*cv.height*4:0;}
// measureText cacheado por fonte+texto (rótulos/HUD repetem todo frame)
const _measureCache=makeLru(600,0);
function measureTextCached(c,text){
  const key=c.font+"|"+text;
  const hit=_measureCache.get(key);
  if(hit!==undefined){perfStats.measureHit++;return hit.w;}
  perfStats.measureMiss++;
  const w=c.measureText(text).width;
  _measureCache.set(key,{w},0);
  return w;
}
// Gradientes cacheados por geometria+paradas: o objeto CanvasGradient
// é reutilizável entre frames/contextos; recriar 130-180/frame era
// alocação + shader. Paradas planas: linGrad(c,x0,y0,x1,y1,0,cor,1,cor)
const _gradCache=makeLru(420,0);
function _gradFrom(c,radial,coords,stops){
  let key=(radial?"r":"l")+coords.join(",");
  for(let i=0;i<stops.length;i+=2)key+="|"+stops[i]+":"+stops[i+1];
  let g=_gradCache.get(key);
  if(g){perfStats.gradHit++;return g;}
  perfStats.gradMiss++;
  g=radial?c.createRadialGradient(coords[0],coords[1],coords[2],coords[0],coords[1],coords[3])
          :c.createLinearGradient(coords[0],coords[1],coords[2],coords[3]);
  for(let i=0;i<stops.length;i+=2)g.addColorStop(stops[i],stops[i+1]);
  _gradCache.set(key,g,0);
  return g;
}
function linGrad(c,x0,y0,x1,y1,...stops){return _gradFrom(c,false,[x0,y0,x1,y1],stops);}
function radGrad(c,x,y,r0,r1,...stops){return _gradFrom(c,true,[x,y,r0,r1],stops);}
// Glow radial pré-renderizado (substitui shadowBlur no caminho quente:
// balas, pickups, portas, objetivos, iluminação, eventos). Sprite
// 128x128 por cor, desenhado escalado — mesma cor/forma de brilho.
const _glowCache=makeLru(72,72*128*128*4);
function _colorRgb(color){
  const s=String(color||"#ffffff");
  if(s[0]==="#"){
    const n=parseInt(s.slice(1),16);
    if(s.length===4)return [((n>>8)&15)*17,((n>>4)&15)*17,(n&15)*17,1];
    return [(n>>16)&255,(n>>8)&255,n&255,1];
  }
  const m=/rgba?\(([^)]+)\)/.exec(s);
  if(m){const p=m[1].split(",").map(Number);
    return [p[0]||0,p[1]||0,p[2]||0,p.length>3?p[3]:1];}
  return [255,255,255,1];
}
let _glowMemoColor=null,_glowMemoCanvas=null,_glowMemoAlpha=1;
function glowSprite(color){
  if(color===_glowMemoColor&&_glowMemoCanvas)return _glowMemoCanvas;
  const rgb=_colorRgb(color);
  // chave só RGB: alfa da cor multiplica no drawGlow, então variantes
  // rgba(...,a) da mesma cor não assam um sprite novo por alfa.
  const key=rgb[0]+","+rgb[1]+","+rgb[2];
  let entry=_glowCache.get(key);
  if(!entry&&!_bakeAllowed()&&_glowCache.size>0){
    // zero bake em gameplay: stale do cache
    _bakeBlocked();
    for(const e of _glowCache.map.values())entry=e;
    if(!entry)return null;
    _glowMemoColor=color;_glowMemoCanvas=entry.canvas;
    _glowMemoAlpha=rgb[3];
    return entry.canvas;
  }
  if(!entry){
    const cv=makeCanvas(128,128),g=cv.getContext("2d");
    const grad=g.createRadialGradient(64,64,2,64,64,64);
    grad.addColorStop(0,"rgba("+key+",1)");
    grad.addColorStop(0.35,"rgba("+key+",0.55)");
    grad.addColorStop(1,"rgba("+key+",0)");
    g.fillStyle=grad;g.fillRect(0,0,128,128);
    entry={canvas:cv};
    _glowCache.set(key,entry,canvasBytes(cv));
  }
  _glowMemoColor=color;_glowMemoCanvas=entry.canvas;_glowMemoAlpha=rgb[3];
  return entry.canvas;
}
function drawGlow(c,x,y,rx,ry,color,alpha){
  if(!(rx>0)||!(ry>0)||alpha<=0)return;
  const spr=glowSprite(color);
  if(!spr)return; // sem bake em gameplay: glow novo só no preload/menu
  perfStats.glow++;
  const prev=c.globalAlpha;
  c.globalAlpha=prev*clamp(alpha*_glowMemoAlpha,0,1);
  c.drawImage(spr,x-rx,y-ry,rx*2,ry*2);
  c.globalAlpha=prev;
}
function drawGlowCircle(c,x,y,r,color,alpha){drawGlow(c,x,y,r,r,color,alpha);}

// ---------------------------------------------------------------- configurações / salvamento
const SAVE_KEY="salto-zero-save-v1";
const CONTROL_SCHEMES=["joystick","joystickJump","arrows"];
const DEFAULT_LAYOUT={
  left:{x:0.055,y:0.855,s:1}, right:{x:0.145,y:0.855,s:1},
  joystick:{x:0.105,y:0.79,s:1.08},
  jump:{x:0.925,y:0.60,s:0.92}, reload:{x:0.925,y:0.40,s:0.78},
  aimJoy:{x:0.855,y:0.80,s:1},
  dash:{x:0.735,y:0.66,s:0.72}, melee:{x:0.735,y:0.50,s:0.72},
  ability:{x:0.825,y:0.42,s:0.72}, use:{x:0.645,y:0.58,s:0.68},
};
// ---- personalização do personagem + elenco de 8 (IDs estáveis) ----
// O save antigo (v0.6) não tinha character/skin: a migração deriva de
// bodyType/primary sem mudar a chave do save nem apagar os campos antigos
// (cores/rastro/arma continuam valendo no desenho novo do rig v0.8).
const CHARACTER_IDS=["humano","humana","alienigena","robo","zumbi","mutante","ciborgue","ninja"];
const CHARACTER_LABELS={humano:"Humano (Soldado)",humana:"Humana (Soldada)",
  alienigena:"Alienígena (Invasor)",robo:"Robô (Android)",zumbi:"Zumbi (Infectado)",
  mutante:"Mutante (Aberração)",ciborgue:"Ciborgue (Cibernético)",ninja:"Ninja (Shadow)"};
const SKIN_IDS=["humano-vermelho","humano-verde","humano-azul","ciborgue-branco",
  "humano-dourado","armadura-vermelha","armadura-verde","armadura-azul",
  "armadura-branca","armadura-dourada",
  // coleção feminina: humana + variantes femininas de ninja/alienígena/ciborgue
  "capita-aurora","engenheira-solar","piloto-neon","guarda-prisma",
  "exploradora-deserto","medica-orbital","cacadora-lunar","rainha-vazio",
  "valquiria-cibernetica","embaixadora-nebulosa"];
// Skins femininas: identidade desenhada no rig real (cabelo próprio,
// acessório de cabeça, motivo no tronco/mochila, pele/tecido/calça/bota
// próprios) — não é só recolorir. Mesmo hitbox/atributos de qualquer
// skin: só o visual muda. A seleção sincroniza personagem+corpo+cores+
// equipamentos padrão da skin (setCustom); no LAN basta o look existente
// (skin viaja dentro dele e o outro aparelho desenha igual).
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
  "capita-aurora":{character:"humana",female:true,label:"Capitã Aurora",color:"#1d3a8f",
    desc:"Azul-marinho e ouro · coque com diadema · capa de comando",
    detail:"#d9a41e",visor:"#0b1e4b",lights:"#ffe9a3",skinTone:"#c98a5e",hair:"#241611",
    hairStyle:"coque",cloth:"#24365e",pants:"#1a2440",boot:"#2c1e12",build:0.92,motif:"capita",
    defaults:{helmet:"sem",antenna:"sem",backpack:"asa",shoulders:"grandes",gloves:"claras",
      boots:"altas",belt:"padrao",emblem:"estrela",pattern:"listras"}},
  "engenheira-solar":{character:"humana",female:true,label:"Engenheira Solar",color:"#e06a12",
    desc:"Laranja solar · trança lateral · óculos de oficina e painel",
    detail:"#7c2d12",visor:"#431407",lights:"#ffd76a",skinTone:"#8a5a34",hair:"#160d08",
    hairStyle:"tranca",cloth:"#5c3a1e",pants:"#3d2c1c",boot:"#33200f",build:0.93,motif:"solar",
    defaults:{helmet:"aberto",antenna:"curta",backpack:"tanque",shoulders:"padrao",gloves:"escuras",
      boots:"altas",belt:"utilitario",emblem:"circulo",pattern:"listras"}},
  "piloto-neon":{character:"humana",female:true,label:"Piloto Neon",color:"#c026d3",
    desc:"Magenta neon · moicano lateral rosa · jaqueta de corrida",
    detail:"#164e63",visor:"#2a0a3a",lights:"#67e8f9",skinTone:"#e8b48c",hair:"#ff4da6",
    hairStyle:"moicano",cloth:"#2b1540",pants:"#1e1030",boot:"#1c0f2e",build:0.91,motif:"neon",
    defaults:{helmet:"sem",antenna:"curta",backpack:"propulsor",shoulders:"padrao",gloves:"escuras",
      boots:"leves",belt:"padrao",emblem:"raio",pattern:"raios"}},
  "guarda-prisma":{character:"humana",female:true,label:"Guarda Prisma",color:"#0e7c86",
    desc:"Verde-azulado prisma · chanel turquesa · cristal no peito",
    detail:"#134e4a",visor:"#042f2e",lights:"#a5f3fc",skinTone:"#6e4426",hair:"#0f766e",
    hairStyle:"chanel",cloth:"#173f3d",pants:"#12302e",boot:"#10201e",build:0.92,motif:"prisma",
    defaults:{helmet:"sem",antenna:"sem",backpack:"asa",shoulders:"espinhos",gloves:"claras",
      boots:"leves",belt:"padrao",emblem:"estrela",pattern:"carbono"}},
  "exploradora-deserto":{character:"humana",female:true,label:"Exploradora do Deserto",color:"#b07a45",
    desc:"Areia e terracota · cabelo longo ondulado · lenço e cantil",
    detail:"#7a3d16",visor:"#3d2712",lights:"#ffd76a",skinTone:"#a06a3c",hair:"#2e1a0c",
    hairStyle:"longo",cloth:"#6e4f2a",pants:"#54401f",boot:"#3d2712",build:0.92,motif:"deserto",
    defaults:{helmet:"sem",antenna:"sem",backpack:"mochila",shoulders:"sem",gloves:"padrao",
      boots:"altas",belt:"utilitario",emblem:"asa",pattern:"camuflado"}},
  "medica-orbital":{character:"humana",female:true,label:"Médica Orbital",color:"#e8ecf2",
    desc:"Branco clínico · rabo alto loiro · cruz médica e maleta",
    detail:"#c1272d",visor:"#12304a",lights:"#51ff8a",skinTone:"#f0c09a",hair:"#d9a441",
    hairStyle:"rabo-alto",cloth:"#c7d2e0",pants:"#5b7186",boot:"#374151",build:0.91,motif:"medica",
    defaults:{helmet:"sem",antenna:"curta",backpack:"mochila",shoulders:"padrao",gloves:"claras",
      boots:"leves",belt:"utilitario",emblem:"circulo",pattern:"sem"}},
  "cacadora-lunar":{character:"ninja",female:true,label:"Caçadora Lunar (ninja)",color:"#4c3a8f",
    desc:"Violeta lunar · trança prateada fora do capuz · lua crescente",
    detail:"#1e1640",visor:"#c4b5fd",lights:"#e9d5ff",skinTone:"#d99a68",hair:"#c9d4e2",
    hairStyle:"tranca-lunar",cloth:"#2c2154",pants:"#241a46",boot:"#17102e",build:0.90,motif:"lunar",
    defaults:{helmet:"fechado",antenna:"sem",backpack:"asa",shoulders:"sem",gloves:"escuras",
      boots:"leves",belt:"padrao",emblem:"estrela",pattern:"sem"}},
  "rainha-vazio":{character:"alienigena",female:true,label:"Rainha do Vazio (alienígena)",color:"#3b1470",
    desc:"Roxo do vazio · coroa de chifres e tentáculos · gema negra",
    detail:"#17082e",visor:"#e879f9",lights:"#f0abfc",skinTone:"#5da244",hair:"#2e6b1e",
    hairStyle:"coroa-vazio",cloth:"#2a1650",pants:"#221040",boot:"#17082e",build:0.92,motif:"vazio",
    defaults:{helmet:"sem",antenna:"longa",backpack:"asa",shoulders:"espinhos",gloves:"claras",
      boots:"leves",belt:"sem",emblem:"estrela",pattern:"raios"}},
  "valquiria-cibernetica":{character:"ciborgue",female:true,label:"Valquíria Cibernética",color:"#8f1d3a",
    desc:"Rubi e ouro rosé · rabo longo carmesim · asas-lâmina",
    detail:"#d9a41e",visor:"#ff5c7a",lights:"#ffd7e0",skinTone:"#e0aa80",hair:"#c1274d",
    hairStyle:"rabo-longo",cloth:"#3a2430",pants:"#2c1a24",boot:"#22121a",build:0.92,motif:"valquiria",
    defaults:{helmet:"aberto",antenna:"curta",backpack:"asa",shoulders:"grandes",gloves:"claras",
      boots:"altas",belt:"padrao",emblem:"asa",pattern:"carbono"}},
  "embaixadora-nebulosa":{character:"alienigena",female:true,label:"Embaixadora Nebulosa (alienígena)",color:"#155e75",
    desc:"Azul nebulosa · crista de tentáculos com gemas · orbes orbitais",
    detail:"#0b3547",visor:"#a5f3fc",lights:"#67e8f9",skinTone:"#7ac74f",hair:"#155e3a",
    hairStyle:"crista-nebulosa",cloth:"#173a4d",pants:"#122e3d",boot:"#0d2231",build:0.91,motif:"nebulosa",
    defaults:{helmet:"sem",antenna:"dupla",backpack:"asa",shoulders:"padrao",gloves:"claras",
      boots:"leves",belt:"padrao",emblem:"circulo",pattern:"raios"}},
};
const FEMALE_SKIN_IDS=SKIN_IDS.filter(id=>SKIN_DEFS[id].female);
const FEMALE_SKIN_DEFS=Object.fromEntries(FEMALE_SKIN_IDS.map(id=>[id,SKIN_DEFS[id]]));
function skinDefOf(id){return SKIN_DEFS[id]||null;}
// ---- gênero primeiro (frente B pós-v0.9.3) ----
// A personalização começa escolhendo Feminino ou Masculino e SÓ mostra
// personagens/trajes daquele gênero: feminino = humana (base + 6 trajes)
// + as variantes femininas de ninja/alienígena/ciborgue (10 trajes novos
// no total); masculino = humano + personagens neutros na base deles
// (alienígena/robô/zumbi/mutante/ciborgue/ninja) + trajes masculinos.
// Trocar traje, cabelo (vem do traje), cor ou acessório NUNCA muda o
// gênero: opções do outro gênero nem aparecem e setCustom ignora pedidos
// incoerentes. Cada gênero/personagem guarda o próprio loadout
// (settings.customLoadouts); settings.custom continua sendo o visual
// ativo (save antigo e LAN seguem lendo o mesmo campo, agora com gender).
const GENDERS=[{id:"f",label:"Feminino"},{id:"m",label:"Masculino"}];
const GENDER_LABELS={f:"Feminino",m:"Masculino"};
const FEMALE_CHARACTERS=["humana","ninja","alienigena","ciborgue"];
const MALE_CHARACTERS=["humano","alienigena","robo","zumbi","mutante","ciborgue","ninja"];
const MALE_SKIN_IDS=SKIN_IDS.filter(id=>!SKIN_DEFS[id].female);
function genderCharacters(gender){
  return (gender==="f"?FEMALE_CHARACTERS:MALE_CHARACTERS).slice();
}
function skinGender(id){
  if(!id||id==="base"||!SKIN_DEFS[id])return null;
  return SKIN_DEFS[id].female?"f":"m";
}
// Trajes oferecidos num gênero (opcionalmente só de um personagem).
// "base" só entra onde a base já é daquele gênero: humana no feminino;
// todos os personagens masculinos/neutros no masculino. Ninja/
// alienígena/ciborgue femininas só existem pelos trajes femininos.
function genderSkins(gender,character){
  const out=[];
  const chars=character?[character]:genderCharacters(gender);
  for(const ch of chars){
    if(gender==="m"||ch==="humana")
      out.push({id:"base",character:ch,label:"Base · "+CHARACTER_LABELS[ch]});
    for(const id of SKIN_IDS){
      const def=SKIN_DEFS[id];
      if(def.character!==ch)continue;
      if((def.female?"f":"m")!==gender)continue;
      out.push({id,character:ch,label:def.label});
    }
  }
  return out;
}
function genderOutfitCount(gender){return genderSkins(gender).length;}
// Gênero de um visual: traje/personagem mandam (save antigo sem gender,
// look de LAN de versão anterior e bots derivam daqui). Base neutra sem
// traje feminino é masculina/neutra.
function lookGender(c){
  if(!c)return "m";
  const sg=skinGender(c.skin);
  if(sg)return sg;
  if(c.character==="humana")return "f";
  if(c.character==="humano")return "m";
  return "m";
}
function isLookGenderCoherent(c){
  if(!c||!CHARACTER_IDS.includes(c.character))return false;
  const g=c.gender==="f"||c.gender==="m"?c.gender:lookGender(c);
  if(!genderCharacters(g).includes(c.character))return false;
  return genderSkins(g,c.character).some(s=>s.id===(c.skin||"base"));
}
// Personagem correspondente no outro gênero (primeira visita ao gênero:
// mantém o mesmo personagem quando ele existe dos dois lados).
function genderCounterpartCharacter(character,gender){
  if(genderCharacters(gender).includes(character))return character;
  if(character==="humano"&&gender==="f")return "humana";
  if(character==="humana"&&gender==="m")return "humano";
  return gender==="f"?"humana":"humano";
}
// Migração v0.6 -> v0.7 (manifest.customization.migrationFromV06)
const PRIMARY_TO_SKIN={"#e8323e":"humano-vermelho","#37e08b":"humano-verde",
  "#2ec4ff":"humano-azul","#f4f6ff":"ciborgue-branco","#ffd76a":"humano-dourado"};
// Coleção de espadas chunky (v0.9.2-beta.1, item 7; protótipos
// aprovados preview-espadas-chunky + preview-espadas-anim-corrigida).
// IDs estáveis salvos em settings.custom.sword; save antigo sem o campo
// migra para a Básica Aurora. Só humanos (local/LAN) usam a coleção —
// bots mantêm a espada atual por personagem (swordModelFor devolve null).
const SWORD_DEFS=[
 {id:"basica-aurora",name:"Básica Aurora",desc:"Aço claro · gema ciano"},
 {id:"longa-vetor",name:"Longa Vetor",desc:"Lâmina longa · corte rápido"},
 {id:"pesada-cruzador",name:"Pesada Cruzador",desc:"Grafite larga · impacto forte"},
 {id:"dupla-ion",name:"Dupla Íon",desc:"Duas lâminas azuis · corte em X"},
 {id:"magica-vazio",name:"Mágica Vazio",desc:"Cristal roxo · runas do vazio"},
 {id:"elemental-solar",name:"Elemental Solar",desc:"Fogo vivo · rastro ígneo"},
 {id:"tatica-rubi",name:"Tática Rubi",desc:"Preta e vermelha · corte preciso"},
 {id:"venenosa-prisma",name:"Venenosa Prisma",desc:"Verde neon · fio serrilhado"},
 {id:"gigante-tita",name:"Gigante Titã",desc:"Lâmina enorme · impacto no chão"},
 {id:"lendaria-aurora-prime",name:"Lendária Aurora Prime",desc:"Dourada · guarda alada"},
 {id:"foice-sombria",name:"Foice Sombria",desc:"Crescente roxa · corte puxando"},
 {id:"foice-lunar",name:"Foice Lunar",desc:"Meia-lua ciano · giro elegante"}];
const SWORD_IDS=SWORD_DEFS.map(d=>d.id);
function sanitizeSwordModel(id){
  return SWORD_IDS.includes(id)?id:"basica-aurora";
}
function swordDef(id){
  return SWORD_DEFS.find(d=>d.id===sanitizeSwordModel(id))||SWORD_DEFS[0];
}
// Modelo chunky do lutador, ou null p/ bot (espada atual por personagem).
// Humano local: settings.custom.sword (via look). Convidado LAN: modelo
// declarado ao anfitrião (f.swordModel/look.sword) e vindo no snapshot.
// Prévia de personalização: f.swordModel explícito.
function swordModelFor(f){
  if(!f)return null;
  // bot nunca usa a coleção (mesmo se um dia foi o remoto do LAN);
  // prévia de personalização usa o modelo escolhido explicitamente
  if(!isHumanFighter(f)&&!f.isPreview)return null;
  if(SWORD_IDS.includes(f.swordModel))return f.swordModel;
  return sanitizeSwordModel(f.look&&f.look.sword);
}
const CUSTOM_COLORS=["#f4f6ff","#ff8a2a","#2ec4ff","#ff4d6d","#37e08b","#b26bff","#ffd76a","#ff6ee7","#2dd4bf","#9fb4c7","#334155","#e8323e","#0ea5b7","#f97316","#a3e635","#1e293b"];
const CUSTOM_OPTIONS={
  gender:[["f","Feminino"],["m","Masculino"]],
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
const DEFAULT_CUSTOM={gender:"m",character:"humano",skin:"base",bodyType:"m",primary:"#f4f6ff",detail:"#ff8a2a",visor:"#12304a",lights:"#7df3ff",
  helmet:"padrao",antenna:"sem",backpack:"propulsor",shoulders:"padrao",gloves:"padrao",boots:"padrao",
  belt:"padrao",emblem:"circulo",pattern:"sem",trailColor:"#ffb35c",trailShape:"chama",
  weaponColor:"#ff8a2a",weaponPattern:"sem",sword:"basica-aurora"};
function sanitizeCustom(c){
  const src=c||{};
  const out=Object.assign({},DEFAULT_CUSTOM,src);
  for(const k of Object.keys(CUSTOM_OPTIONS))
    if(!CUSTOM_OPTIONS[k].some(o=>o[0]===out[k]))out[k]=DEFAULT_CUSTOM[k];
  for(const k of ["primary","detail","visor","lights","trailColor","weaponColor"])
    if(!/^#[0-9a-fA-F]{6}$/.test(out[k]||""))out[k]=DEFAULT_CUSTOM[k];
  // espada da coleção: save antigo/inválido migra p/ a Básica Aurora
  out.sword=sanitizeSwordModel(src.sword);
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
  // --- gênero coerente (frente B) ---
  // Save antigo/LAN antigo/bot não têm gender: deriva do traje/personagem
  // sem mudar o que já era desenhado. Com gender salvo, ele só resolve a
  // base neutra: Feminino + ninja/alienígena/ciborgue na base vira o
  // primeiro traje feminino daquele personagem (nunca um visual
  // masculino); personagem sem variante feminina (robô/zumbi/mutante)
  // preserva o personagem e o gênero volta p/ masculino/neutro.
  const sg=skinGender(out.skin);
  if(sg)out.gender=sg;
  else if(out.character==="humana")out.gender="f";
  else if(out.character==="humano")out.gender="m";
  else if(src.gender==="f"){
    const fem=genderSkins("f",out.character).find(s=>s.id!=="base");
    if(fem){out.skin=fem.id;out.gender="f";}
    else out.gender="m";
  }else out.gender="m";
  // bodyType é o espelho legado do gênero (saves/leituras antigas).
  out.bodyType=out.gender;
  return out;
}
// ---- loadouts separados por gênero/personagem ----
// settings.customLoadouts = {f:{personagem:visual}, m:{...}} e
// settings.customActive = {f:personagem, m:personagem} (último usado de
// cada gênero). Save antigo sem esses campos migra semeando só o visual
// atual no seu gênero/personagem; o outro gênero nasce na primeira troca
// herdando cores/acessórios/espada (depois cada um guarda o seu).
function sanitizeLoadouts(rawLoadouts,rawActive,activeCustom){
  const loadouts={f:{},m:{}};
  const active={f:"humana",m:"humano"};
  for(const g of ["f","m"]){
    const src=(rawLoadouts&&rawLoadouts[g])||{};
    for(const ch of genderCharacters(g)){
      if(!src[ch])continue;
      const look=sanitizeCustom(Object.assign({},src[ch],{gender:g,character:ch}));
      // só guarda se o visual sanitizado continua sendo deste
      // gênero/personagem (entrada corrompida é descartada, não vira
      // outro personagem escondido no loadout)
      if(look.gender===g&&look.character===ch&&isLookGenderCoherent(look))
        loadouts[g][ch]=look;
    }
    if(rawActive&&loadouts[g][rawActive[g]])active[g]=rawActive[g];
  }
  const cur=sanitizeCustom(activeCustom);
  if(!loadouts[cur.gender][cur.character])loadouts[cur.gender][cur.character]=cur;
  active[cur.gender]=cur.character;
  return {loadouts,active};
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
// ---- câmera contínua (pinça) + presets compatíveis ----
// settings.cameraView = largura do mundo visível (contínuo, salvo);
// settings.camera = preset mais próximo (compatibilidade com save/UI
// antigos). Limites um pouco além de Perto/Longe, mas seguros: perto
// demais esconderia o entorno e longe demais encolheria os personagens
// a ponto de atrapalhar a leitura no celular.
const CAMERA_VIEWS={perto:1040,normal:1400,longe:1760};
const CAMERA_VIEW_MIN=920,CAMERA_VIEW_MAX=1920;
function clampCameraView(v,fallback){
  const n=typeof v==="number"?v:Number(v);
  return Number.isFinite(n)?clamp(n,CAMERA_VIEW_MIN,CAMERA_VIEW_MAX)
    :(fallback!=null?fallback:CAMERA_VIEWS.normal);
}
function cameraPresetForView(view){
  const v=clampCameraView(view);
  // fronteiras na média geométrica: zoom é razão, não diferença
  if(v<Math.sqrt(CAMERA_VIEWS.perto*CAMERA_VIEWS.normal))return "perto";
  if(v<Math.sqrt(CAMERA_VIEWS.normal*CAMERA_VIEWS.longe))return "normal";
  return "longe";
}
let settings={volume:80,mute:false,music:true,musicVolume:55,camera:"normal",
  btnSize:100,btnOpacity:55,controlScheme:"arrows",aimMode:"joystick",
  mapChoice:"aurora",lastMap:"aurora",modeChoice:"arena",
  quality:"quality",vibration:true,showFps:false,dmgNumbers:true,difficulty:"normal",aimAssist:"normal",autoSword:true,
  custom:Object.assign({},DEFAULT_CUSTOM),
  customLoadouts:{f:{},m:{}},customActive:{f:"humana",m:"humano"},
  layout:JSON.parse(JSON.stringify(DEFAULT_LAYOUT))};
let best=null;
try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(raw){const sv=JSON.parse(raw); if(sv.settings)settings=Object.assign(settings,sv.settings); best=sv.best||null;}
}catch(e){}
if(!["perto","normal","longe"].includes(settings.camera))settings.camera="normal";
// Migração da pinça: save antigo só tem o preset -> a vista contínua
// nasce exatamente nele; save novo tem cameraView (a verdade) e o
// preset é só o mais próximo. Valor corrompido/fora da faixa é preso
// nos limites seguros sem apagar o resto do save.
settings.cameraView=clampCameraView(settings.cameraView,CAMERA_VIEWS[settings.camera]);
settings.camera=cameraPresetForView(settings.cameraView);
if(!CONTROL_SCHEMES.includes(settings.controlScheme))settings.controlScheme="arrows";
if(!["joystick","touch"].includes(settings.aimMode))settings.aimMode="joystick";
if(typeof settings.musicVolume!=="number")settings.musicVolume=55;
settings.custom=sanitizeCustom(settings.custom);
{ // migração segura dos loadouts por gênero (save antigo sem os campos)
  const mig=sanitizeLoadouts(settings.customLoadouts,settings.customActive,settings.custom);
  settings.customLoadouts=mig.loadouts;settings.customActive=mig.active;
}
if(!MODES.some(m=>m.id===settings.modeChoice))settings.modeChoice="arena";
if(!["quality","performance"].includes(settings.quality))settings.quality="quality";
if(typeof settings.vibration!=="boolean")settings.vibration=true;
if(typeof settings.showFps!=="boolean")settings.showFps=false;
if(typeof settings.dmgNumbers!=="boolean")settings.dmgNumbers=true;
// Espada automática (item 6): ligada por padrão; save antigo sem o campo
// entra ligada, valor salvo (ligada/desligada) é respeitado.
if(typeof settings.autoSword!=="boolean")settings.autoSword=true;
if(!["facil","normal","dificil","muitoDificil"].includes(settings.difficulty))settings.difficulty="normal";
if(!["desligada","leve","normal","forte","muitoForte"].includes(settings.aimAssist))settings.aimAssist="normal";
// Migração v0.9 -> v0.9.1: save antigo não tinha aimAssist, então entra
// "normal" (sem punir quem já jogava) e a dificuldade salva continua
// válida. Combinação impossível vinda de save adulterado/corrompido:
// baixa a assistência para Normal em vez de subir a dificuldade sozinho.
if((settings.aimAssist==="forte"&&!["dificil","muitoDificil"].includes(settings.difficulty))||
   (settings.aimAssist==="muitoForte"&&settings.difficulty!=="muitoDificil"))
  settings.aimAssist="normal";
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
const CONTROL_ELS={left:"btnLeft",right:"btnRight",joystick:"joystick",jump:"btnJump",reload:"btnReload",aimJoy:"aimJoystick",dash:"btnDash",melee:"btnMelee",ability:"btnAbility",use:"btnUse"};
const CONTROL_BASE={left:66,right:66,joystick:112,jump:72,reload:58,aimJoy:104,dash:58,melee:58,ability:58,use:54};
function controlsForScheme(scheme){
  let base;
  if(scheme==="joystick")base=["joystick","reload"];
  else if(scheme==="joystickJump")base=["joystick","jump","reload"];
  else base=["left","right","jump","reload"];
  if(settings.aimMode==="joystick")base.push("aimJoy");
  base.push("dash","melee","ability","use");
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
    // espada automática ligada: botão ESPADA some em partida, mas continua
    // no layout salvo e fantasma selecionável/movível no editor (CSS)
    if(key==="melee"){
      el.classList.toggle("melee-hidden",!!settings.autoSword);
      el.setAttribute("aria-hidden",settings.autoSword&&!layoutEditing?"true":"false");
    }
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
// ---- zoom contínuo da câmera (pinça suave) ----
// current = vista desenhada agora; target = vista pedida (pinça ou
// preset); velocity = velocidade da mola em log(vista)/s (zoom é
// razão: afastar/aproximar na mesma proporção sente igual em qualquer
// distância). Ao soltar a pinça com movimento, uma inércia leve
// continua o target e decai — sem passar dos limites seguros.
// A câmera é SÓ local: nada disto entra em snapshot/input do LAN.
let cameraViewCurrent=clampCameraView(settings.cameraView);
let cameraViewTarget=cameraViewCurrent;
let cameraViewVelocity=0;      // mola current -> target (log/s)
let cameraViewInertia=0;       // embalo do target ao soltar a pinça (log/s)
let cameraViewDirty=false;     // target mudou e ainda não salvou
let cameraIndicatorT=0;        // tempo restante do indicador discreto
let cameraIndicatorCache="";
// Estado do gesto (os handlers de toque ficam na seção de entrada).
const cameraPinch={active:false,recognized:false,ids:[],startDist:0,lastDist:0,
  startView:cameraViewTarget,lastT:0,lastSaveT:0,velocity:0};
function cameraZoom(){return VW/cameraViewCurrent;}
function cameraViewLabel(view){
  const v=clampCameraView(view==null?cameraViewCurrent:view);
  const zoom=(CAMERA_VIEWS.normal/v).toFixed(2).replace(".",",")+"×";
  const near=p=>Math.abs(v-CAMERA_VIEWS[p])/CAMERA_VIEWS[p]<=0.035;
  let where;
  if(near("perto"))where="Perto";
  else if(near("normal"))where="Normal";
  else if(near("longe"))where="Longe";
  else if(v<CAMERA_VIEWS.perto)where="mais perto que Perto";
  else if(v<CAMERA_VIEWS.normal)where="entre Perto e Normal";
  else if(v<CAMERA_VIEWS.longe)where="entre Normal e Longe";
  else where="mais longe que Longe";
  return {zoom,where,text:zoom+" · "+where};
}
function refreshCameraIndicator(){
  const el=$("cameraZoomIndicator");if(!el)return;
  const lab=cameraViewLabel(cameraViewCurrent);
  const pos=clamp((Math.log(CAMERA_VIEW_MAX)-Math.log(cameraViewCurrent))/
    (Math.log(CAMERA_VIEW_MAX)-Math.log(CAMERA_VIEW_MIN)),0,1);
  const key=lab.text+"|"+Math.round(pos*100);
  if(key===cameraIndicatorCache)return;
  cameraIndicatorCache=key;
  const label=$("cameraZoomLabel");
  if(label)label.textContent=lab.text;
  const fill=$("cameraZoomFill");
  if(fill&&fill.style)fill.style.width=Math.round(pos*100)+"%";
}
function showCameraIndicator(seconds){
  cameraIndicatorT=Math.max(cameraIndicatorT,seconds==null?1.15:seconds);
  const el=$("cameraZoomIndicator");
  if(el&&el.classList)el.classList.add("show");
  refreshCameraIndicator();
}
function hideCameraIndicator(){
  cameraIndicatorT=0;
  const el=$("cameraZoomIndicator");
  if(el&&el.classList)el.classList.remove("show");
}
function setCameraView(view,opts){
  const o=opts||{};
  cameraViewTarget=clampCameraView(view,cameraViewTarget);
  settings.cameraView=cameraViewTarget;
  settings.camera=cameraPresetForView(cameraViewTarget);
  if(!o.keepInertia)cameraViewInertia=0;
  if(o.immediate){cameraViewCurrent=cameraViewTarget;cameraViewVelocity=0;}
  syncCameraUI();
  if(o.save===false)cameraViewDirty=true;
  else{save();cameraViewDirty=false;}
  if(o.showIndicator)showCameraIndicator();
  else refreshCameraIndicator();
  return cameraViewTarget;
}
// Preset das Configurações: anima suave até a vista exata do preset e
// salva na hora (settings.camera continua sendo o preset escolhido).
function setCamera(v){
  if(!CAMERA_VIEWS[v])return false;
  setCameraView(CAMERA_VIEWS[v],{showIndicator:true});
  settings.camera=v;
  return true;
}
function updateCameraView(dt){
  const step=clamp(dt||0,0,0.1);
  if(step>0){
    // inércia leve ao soltar a pinça: o target desliza e freia sozinho
    if(!cameraPinch.active&&Math.abs(cameraViewInertia)>0.02){
      const next=clampCameraView(
        cameraViewTarget*Math.exp(cameraViewInertia*step));
      if(next===CAMERA_VIEW_MIN||next===CAMERA_VIEW_MAX)cameraViewInertia=0;
      cameraViewTarget=next;
      settings.cameraView=next;
      settings.camera=cameraPresetForView(next);
      cameraViewInertia*=Math.exp(-3.4*step);
      if(Math.abs(cameraViewInertia)<=0.02)cameraViewInertia=0;
      cameraViewDirty=true;
      cameraIndicatorT=Math.max(cameraIndicatorT,0.4);
      syncCameraUI();
    }
    // mola amortecida em log(vista): responsiva na pinça, macia no preset
    const stiff=cameraPinch.active&&cameraPinch.recognized?150:78;
    const damp=2*0.94*Math.sqrt(stiff);
    let rest=step;
    while(rest>0){
      const h=Math.min(rest,1/120);rest-=h;
      const err=Math.log(cameraViewTarget)-Math.log(cameraViewCurrent);
      cameraViewVelocity+=(stiff*err-damp*cameraViewVelocity)*h;
      cameraViewCurrent=clampCameraView(
        cameraViewCurrent*Math.exp(cameraViewVelocity*h));
      if(cameraViewCurrent===CAMERA_VIEW_MIN&&cameraViewVelocity<0)cameraViewVelocity=0;
      if(cameraViewCurrent===CAMERA_VIEW_MAX&&cameraViewVelocity>0)cameraViewVelocity=0;
    }
    const err=Math.abs(Math.log(cameraViewTarget)-Math.log(cameraViewCurrent));
    if(err<0.0008&&Math.abs(cameraViewVelocity)<0.012&&!cameraPinch.active){
      cameraViewCurrent=cameraViewTarget;cameraViewVelocity=0;
      if(cameraViewDirty&&cameraViewInertia===0){
        settings.cameraView=cameraViewTarget;
        settings.camera=cameraPresetForView(cameraViewTarget);
        save();cameraViewDirty=false;syncCameraUI();
      }
    }
    if(cameraPinch.active&&cameraPinch.recognized)
      cameraIndicatorT=Math.max(cameraIndicatorT,0.25);
    if(cameraIndicatorT>0){
      cameraIndicatorT-=step;
      refreshCameraIndicator();
      if(cameraIndicatorT<=0)hideCameraIndicator();
    }
  }
  return cameraViewCurrent;
}
function cameraViewState(){
  return {current:cameraViewCurrent,target:cameraViewTarget,
    velocity:cameraViewVelocity,inertia:cameraViewInertia,
    min:CAMERA_VIEW_MIN,max:CAMERA_VIEW_MAX,
    preset:settings.camera,label:cameraViewLabel(cameraViewCurrent).text,
    pinch:{active:cameraPinch.active,recognized:cameraPinch.recognized,
      ids:cameraPinch.ids.slice(),velocity:cameraPinch.velocity}};
}
// Fator do cone de assistência pela vista CONTÍNUA: interpola em
// log(vista) entre as âncoras dos presets (Perto 0,96 · Normal 1,12 ·
// Longe 1,38 — os mesmos números de antes nos presets) e extrapola
// com teto nos extremos da pinça.
function cameraConeFactor(view){
  const v=clampCameraView(view==null?cameraViewCurrent:view);
  const anchors=[[CAMERA_VIEWS.perto,0.96],[CAMERA_VIEWS.normal,1.12],
    [CAMERA_VIEWS.longe,1.38]];
  const lv=Math.log(v);
  let f;
  if(v<=anchors[0][0]){
    const slope=(anchors[1][1]-anchors[0][1])/
      (Math.log(anchors[1][0])-Math.log(anchors[0][0]));
    f=anchors[0][1]+slope*(lv-Math.log(anchors[0][0]));
  }else if(v>=anchors[2][0]){
    const slope=(anchors[2][1]-anchors[1][1])/
      (Math.log(anchors[2][0])-Math.log(anchors[1][0]));
    f=anchors[2][1]+slope*(lv-Math.log(anchors[2][0]));
  }else{
    const i=v<anchors[1][0]?0:1;
    const t=(lv-Math.log(anchors[i][0]))/
      (Math.log(anchors[i+1][0])-Math.log(anchors[i][0]));
    f=lerp(anchors[i][1],anchors[i+1][1],t);
  }
  return clamp(f,0.90,1.48);
}

// ---------------------------------------------------------------- dificuldade (bots)
// Fácil/Normal/Difícil/Muito difícil muda o comportamento dos bots
// (reação, erro de mira persistente por rajada, pausas, previsão de
// movimento, agressividade). Não muda velocidade (330/280) nem vida.
// Na campanha soma com o multiplicador da missão; no LAN quem manda é
// o anfitrião (ele simula os bots para os dois), então vale a
// dificuldade dele para a partida inteira.
//
// v0.9.2-beta.1 (itens 1-2, pedido do Gabriel: no Difícil os bots
// estavam certeiros e o dano efetivo alto demais): mira HUMANIZADA —
// erro mínimo obrigatório mesmo no Muito difícil (minAimErr, nunca
// zero), menos previsão (leadMul), giro de mira mais lento, reação
// maior, rajadas mais curtas com pausas reais mais longas e no máximo
// 2 bots focando um humano ao mesmo tempo. Desafiador, não certeiro.
// E um pequeno desconto de dano bot->humano só nas dificuldades altas
// (botDamageToHumanMul; Fácil/Normal = 1, bot->bot sempre normal).
const DIFFICULTY={
  facil:  {id:"facil",  label:"Fácil",  reaction:[0.60,1.00],errorMul:1.55,minAimErr:0.050,pause:[0.85,1.55],burst:[0.32,0.68],
           leadMul:0.34,turnRate:2.7,extraSpreadMul:1.7,aggressionMul:0.78,accuracyMul:0.82,
           fireAngle:0.14,playerScoreMul:2.1,maxAttackersOnPlayer:1,botDamageToHumanMul:1},
  normal: {id:"normal", label:"Normal", reaction:[0.44,0.74],errorMul:1.18,minAimErr:0.042,pause:[0.62,1.12],burst:[0.42,0.85],
           leadMul:0.50,turnRate:3.3,extraSpreadMul:1.3,aggressionMul:0.92,accuracyMul:0.93,
           fireAngle:0.16,playerScoreMul:1.75,maxAttackersOnPlayer:2,botDamageToHumanMul:1},
  dificil:{id:"dificil",label:"Difícil",reaction:[0.32,0.55],errorMul:0.95,minAimErr:0.034,pause:[0.45,0.85],burst:[0.52,1.05],
           leadMul:0.62,turnRate:3.9,extraSpreadMul:1.0,aggressionMul:1.08,accuracyMul:1.04,
           fireAngle:0.18,playerScoreMul:1.5,maxAttackersOnPlayer:2,botDamageToHumanMul:0.88},
  muitoDificil:{id:"muitoDificil",label:"Muito difícil",reaction:[0.26,0.46],errorMul:0.85,minAimErr:0.028,pause:[0.36,0.70],burst:[0.60,1.15],
           leadMul:0.68,turnRate:4.3,extraSpreadMul:0.88,aggressionMul:1.14,accuracyMul:1.08,
           fireAngle:0.19,playerScoreMul:1.35,maxAttackersOnPlayer:2,botDamageToHumanMul:0.84},
};
// Humano = jogador local OU convidado/anfitrião LAN (remote). As
// proteções dos itens 2-3 valem para os dois humanos no LAN: o anfitrião
// simula os bots e o convidado é remote=true na simulação dele (e
// isPlayer=true no aparelho dele), então ninguém fica de fora.
function isHumanFighter(f){return !!(f&&(f.isPlayer||f.remote));}
// Item 5 (v0.9.2-beta.1): sobrevivência SÓ dos humanos (local e os
// dois do LAN). Spawn/respawn com escudo cheio (100) e imunidade de 3s
// (aura laranja segunda pele, ver drawAura) que termina ao atirar, usar
// a espada ou habilidade ofensiva. Depois de 5s sem tomar dano, escudo
// regenera +8/s até 100 e vida +3/s até 100; dano reinicia a espera
// (shieldRegenT é o timer da espera). Bots mantêm as regras atuais:
// escudo 40 no spawn, proteção de 1,2s só no respawn, regen +5/s até 50
// após 6s sem dano. No LAN o anfitrião é autoritativo: ele simula os
// dois humanos e o snapshot sincroniza vida/escudo/imunidade/espera.
const HUMAN_SURVIVAL={spawnShield:100,shieldMax:100,hpMax:100,
  spawnImmunity:3,regenDelay:5,shieldRegen:8,hpRegen:3};
// Termina a imunidade de spawn do humano (atirar/espada/habilidade
// ofensiva/torreta/mecha). Bots não têm essa imunidade: a proteção
// curta de respawn deles não é afetada por atacar.
function breakSpawnImmunity(f){
  if(!isHumanFighter(f)||!(f.spawnProtectT>0))return false;
  f.spawnProtectT=0;return true;
}
// Estado de spawn humano aplicado também quando o convidado LAN vira
// remote depois do resetMatch (setupLanMatch) ou o anfitrião aparece
// no aparelho do convidado (ensureGuestMatch).
function applyHumanSpawn(f){
  if(!f)return f;
  f.hp=f.hpMax||HUMAN_SURVIVAL.hpMax;
  f.shield=HUMAN_SURVIVAL.spawnShield;
  f.spawnProtectT=HUMAN_SURVIVAL.spawnImmunity;
  f.shieldRegenT=0;
  return f;
}
function isLanGuest(){
  return !!(window.SaltoFeatures&&SaltoFeatures.P&&SaltoFeatures.P.lan&&
    SaltoFeatures.P.lan.role==="guest");
}
// Item 3 (TTK pistola/rifle contra escudo): multiplicador SÓ do dano
// que um humano causa ao ESCUDO de um bot (não-chefe) com pistola/
// rifle. Não é buff da arma: bot com a mesma arma não fica mais forte
// contra o jogador, humano x humano no LAN não muda, chefe/campanha
// (escudo do chefe) não muda e o dano que passa do escudo para a vida
// continua sendo o dano normal da arma. Números em
// tests/balance-v092-test.mjs.
const BALANCE={humanShieldMul:{pistol:1.6,rifle:1.5},shieldAbsorbFactor:1.5};
// Amplitude do erro de mira da rajada (além do mínimo obrigatório).
function botAimErrorAmp(diff,effAcc,targetHuman){
  return ((1.05-effAcc)*0.16+0.028+(targetHuman?0.012:0))*diff.errorMul;
}
// Erro persistente da rajada: sinal sorteado, magnitude NUNCA abaixo de
// minAimErr (mesmo a bot mais precisa no Muito difícil erra um pouco
// a rajada inteira, como gente). rng opcional p/ teste determinístico.
function rollBotAimError(diff,effAcc,targetHuman,rng){
  const r=rng||Math.random;
  const mag=diff.minAimErr+r()*botAimErrorAmp(diff,effAcc,targetHuman);
  return (r()<0.5?-1:1)*mag;
}
// Espalhamento extra do tiro do bot (antes era ~0,003 rad p/ bot bom:
// tiro de laser). Agora há uma base humana mesmo p/ a mais precisa.
function botExtraSpread(diff,effAcc){
  return Math.min(0.06,(0.026+Math.max(0,1.05-effAcc)*0.09)*diff.extraSpreadMul);
}
function botDamageToHumanMul(diff){
  return diff&&diff.botDamageToHumanMul!=null?diff.botDamageToHumanMul:1;
}
const DIFFICULTY_ORDER=["facil","normal","dificil","muitoDificil"];
const AIM_ASSIST_LEVELS={
  // Régua v0.9.2-beta.1 (Assistência Preditiva 2.0): Leve ≈ Normal da
  // v0.9.1; Normal ≈ Forte da v0.9.1 + previsão/trava; Forte/Muito forte
  // mais firmes, mantendo EXATAMENTE as travas de dificuldade da v0.9.1.
  desligada:{id:"desligada",label:"Desligada",strength:0,maxCorrection:0,coneBasePx:0,minCone:0,maxCone:0,
             friction:0,tracking:0,stickyTime:0,minDifficulty:"facil",
             predict:0,lockStrength:0,lockRate:0,lockMaxCorrection:0,releaseCone:0,
             bulletMagnet:0,magnetBudget:0,grazePx:0,spreadMul:1,recoilMul:1},
  leve:{id:"leve",label:"Leve",strength:0.68,maxCorrection:0.065,coneBasePx:58,minCone:0.042,maxCone:0.125,
        friction:0.45,tracking:0.38,stickyTime:0.55,minDifficulty:"facil",
        predict:0.55,lockStrength:0.30,lockRate:2.4,lockMaxCorrection:0.11,releaseCone:0.24,
        bulletMagnet:0.30,magnetBudget:0.05,grazePx:4,spreadMul:0.82,recoilMul:0.88},
  normal:{id:"normal",label:"Normal",strength:0.82,maxCorrection:0.10,coneBasePx:82,minCone:0.058,maxCone:0.17,
          friction:0.62,tracking:0.58,stickyTime:0.80,minDifficulty:"facil",
          predict:0.86,lockStrength:0.52,lockRate:3.8,lockMaxCorrection:0.21,releaseCone:0.32,
          bulletMagnet:0.55,magnetBudget:0.07,grazePx:6,spreadMul:0.62,recoilMul:0.72},
  forte:{id:"forte",label:"Forte",strength:0.90,maxCorrection:0.125,coneBasePx:96,minCone:0.066,maxCone:0.20,
         friction:0.76,tracking:0.72,stickyTime:1.0,minDifficulty:"dificil",
         predict:0.95,lockStrength:0.74,lockRate:4.8,lockMaxCorrection:0.27,releaseCone:0.38,
         bulletMagnet:0.85,magnetBudget:0.12,grazePx:9,spreadMul:0.50,recoilMul:0.62},
  muitoForte:{id:"muitoForte",label:"Muito forte",strength:0.96,maxCorrection:0.15,coneBasePx:112,minCone:0.074,maxCone:0.23,
              friction:0.88,tracking:0.85,stickyTime:1.2,minDifficulty:"muitoDificil",
              predict:1.0,lockStrength:0.86,lockRate:5.8,lockMaxCorrection:0.33,releaseCone:0.44,
              bulletMagnet:1.10,magnetBudget:0.15,grazePx:11,spreadMul:0.42,recoilMul:0.54},
};
function aimAssistConfig(){return AIM_ASSIST_LEVELS[settings.aimAssist]||AIM_ASSIST_LEVELS.normal;}
function difficultyAllowedForAssist(difficulty,assist){
  const cfg=AIM_ASSIST_LEVELS[assist]||AIM_ASSIST_LEVELS.normal;
  return DIFFICULTY_ORDER.indexOf(difficulty)>=DIFFICULTY_ORDER.indexOf(cfg.minDifficulty);
}
function assistDifficultyComboValid(assist,difficulty){
  return !!AIM_ASSIST_LEVELS[assist]&&!!DIFFICULTY[difficulty]&&
    difficultyAllowedForAssist(difficulty,assist);
}
// Dificuldade efetiva da partida: normalmente a das Configurações; no LAN
// o anfitrião pode elevar (state.matchDifficulty) para compensar a
// assistência mais forte entre os dois jogadores — trava visível, sem
// aumento escondido além da dificuldade mostrada.
function effectiveDifficultyId(){
  const v=(typeof state!=="undefined"&&state&&state.matchDifficulty)||settings.difficulty;
  return DIFFICULTY[v]?v:"normal";
}
function difficultyConfig(){return DIFFICULTY[effectiveDifficultyId()]||DIFFICULTY.normal;}
function refreshMatchDifficulty(){
  if(typeof state==="undefined"||!state)return;
  if(window.SaltoFeatures&&SaltoFeatures.refreshLanDifficulty&&SaltoFeatures.refreshLanDifficulty())return;
  state.matchDifficulty=settings.difficulty;
}
function setDifficulty(v){
  if(!DIFFICULTY[v])return false;
  if(!difficultyAllowedForAssist(v,settings.aimAssist)){
    showGameModal({title:"Dificuldade travada",
      text:"Com a assistência "+aimAssistConfig().label+", a dificuldade "+DIFFICULTY[v].label+
        " fica travada para manter o desafio justo. Reduza a assistência de mira para Normal, Leve ou Desligada para liberar esta dificuldade.",
      buttons:[{label:"ENTENDI",primary:true}]});
    syncDifficultyUI();syncAimAssistUI();
    return false;
  }
  settings.difficulty=v;save();refreshMatchDifficulty();syncDifficultyUI();syncAimAssistUI();
  return true;
}
function applyAimAssistChoice(assist,difficulty){
  if(!assistDifficultyComboValid(assist,difficulty))return false;
  settings.aimAssist=assist;settings.difficulty=difficulty;
  aimAssistSticky={target:null,until:0};aimLock={target:null,angle:0,since:0};
  save();refreshMatchDifficulty();syncDifficultyUI();syncAimAssistUI();
  if(window.SaltoFeatures&&SaltoFeatures.onAimAssistChanged)SaltoFeatures.onAimAssistChanged();
  return true;
}
// Escolha nas Configurações, com a mecânica exata do Gabriel:
// Desligada-Normal em qualquer dificuldade; Forte só Difícil/Muito
// difícil (pergunta qual); Muito forte só Muito difícil (muda sozinho).
function requestAimAssist(v){
  if(!AIM_ASSIST_LEVELS[v])return false;
  if(v===settings.aimAssist){syncAimAssistUI();return true;}
  if(v==="forte"){
    showGameModal({title:"Assistência Forte",
      text:"Sua mira vai receber mais ajuda. Para manter o desafio justo, a assistência Forte só funciona nas dificuldades Difícil ou Muito difícil — Fácil e Normal ficam travadas. Qual você quer jogar?",
      buttons:[
        {label:"DIFÍCIL",primary:settings.difficulty!=="muitoDificil",
         onClick:()=>applyAimAssistChoice("forte","dificil")},
        {label:"MUITO DIFÍCIL",primary:settings.difficulty==="muitoDificil",
         onClick:()=>applyAimAssistChoice("forte","muitoDificil")},
        {label:"CANCELAR",onClick:()=>syncAimAssistUI()},
      ]});
    return false;
  }
  if(v==="muitoForte"){
    showGameModal({title:"Assistência Muito forte",
      text:"Sua mira vai receber a ajuda máxima. Para manter o desafio justo, a assistência Muito forte só funciona na dificuldade Muito difícil. Ao confirmar, o jogo mudará a dificuldade automaticamente e travará as mais baixas.",
      buttons:[
        {label:"CANCELAR",onClick:()=>syncAimAssistUI()},
        {label:"CONFIRMAR",primary:true,
         onClick:()=>applyAimAssistChoice("muitoForte","muitoDificil")},
      ]});
    return false;
  }
  return applyAimAssistChoice(v,settings.difficulty);
}

// ---------------------------------------------------------------- câmera além dos limites
// A câmera pode passar da borda do mundo de forma controlada (overscan),
// para acompanhar o personagem nas laterais e principalmente no topo da
// Estação Aurora ao pular/flutuar fora da nave. O fundo (céu/estrelas/
// planeta) é desenhado em espaço de tela, então o overscan mostra espaço,
// não vazio preto, e o mapa continua como referência. Vale para todos os
// mapas e distâncias (Perto/Normal/Longe): o overscan é fração da vista.
const CAMERA_CFG={
  overscanX:0.18,      // fração da largura da vista além de cada lateral
  overscanTop:0.34,    // fração da altura da vista acima do topo do mundo
  overscanBottom:0.16, // fração da altura da vista abaixo do fundo
  hudSafeTopPx:68,     // marcador "VOCÊ" nunca entra atrás do HUD superior
  screenMarginPx:54,   // personagem nunca colado na borda lateral da tela
  screenBottomPx:28,   // pés nunca fora da parte de baixo da tela
  markerTopOffset:125, // topo do marcador VOCÊ em relação ao centro (mundo)
  rateX:5.4,rateY:4.8,rateYRising:6.4,rateUrgent:10, // suavização (1/s)
};
let camSmooth=null; // posição suavizada própria (o convidado LAN também usa)
function cameraBounds(zoom){
  const z=zoom||cameraZoom();
  const viewW=VW/z,viewH=VH/z;
  let minX=viewW/2-viewW*CAMERA_CFG.overscanX;
  let maxX=WORLD.w-viewW/2+viewW*CAMERA_CFG.overscanX;
  let minY=viewH/2-viewH*CAMERA_CFG.overscanTop;
  let maxY=WORLD.h-viewH/2+viewH*CAMERA_CFG.overscanBottom;
  if(minX>maxX)minX=maxX=WORLD.w/2;
  if(minY>maxY)minY=maxY=WORLD.h/2;
  return {minX,maxX,minY,maxY,viewW,viewH,zoom:z,
    overscanX:viewW*CAMERA_CFG.overscanX,
    overscanTop:viewH*CAMERA_CFG.overscanTop,
    overscanBottom:viewH*CAMERA_CFG.overscanBottom};
}
function cameraTarget(){
  const b=cameraBounds();
  if(!player)return {x:WORLD.w/2,y:WORLD.h/2,bounds:b};
  const alive=player.alive;
  // olhar à frente: mira + velocidade; subindo/flutuando a câmera sobe
  // antes (lookahead vertical), caindo ela desce só um pouco (ver o pouso
  // sem enjoo).
  const lookX=alive?clamp(Math.cos(player.aim)*64*(b.viewW/1400)+player.vx*0.045,-96,96):0;
  let lookY=alive?Math.sin(player.aim)*40*(b.viewH/787):0;
  if(alive&&player.vy<-60)lookY-=clamp(-player.vy*0.15,0,b.viewH*0.17);
  else if(alive&&player.vy>140)lookY+=clamp(player.vy*0.035,0,48);
  let tx=clamp(player.x+lookX,b.minX,b.maxX);
  let ty=clamp(player.y-30+lookY,b.minY,b.maxY);
  if(alive){
    const z=b.zoom;
    // garantias de tela (podem passar do overscan só o necessário):
    // marcador VOCÊ abaixo do HUD superior, pés dentro da tela e corpo
    // longe das bordas laterais.
    ty=Math.max(ty,(player.y+38)-(VH/2-CAMERA_CFG.screenBottomPx)/z);
    ty=Math.min(ty,(player.y-CAMERA_CFG.markerTopOffset)+(VH/2-CAMERA_CFG.hudSafeTopPx)/z);
    const side=(VW/2-CAMERA_CFG.screenMarginPx)/z;
    tx=clamp(tx,player.x-side,player.x+side);
  }
  return {x:tx,y:ty,bounds:b,lookX,lookY};
}
function updateCamera(dt){
  // zoom contínuo primeiro: bounds/overscan/lookahead/anti-HUD abaixo
  // já leem a vista deste frame (cameraBounds/cameraTarget usam
  // cameraZoom() = VW/cameraViewCurrent).
  updateCameraView(dt);
  if(!player)return state.cam;
  const t=cameraTarget();
  if(!camSmooth)camSmooth={x:state.cam.x,y:state.cam.y};
  const dx=t.x-camSmooth.x,dy=t.y-camSmooth.y;
  // renascimento/troca de mapa: longe demais, encaixa direto (sem varredura)
  if(Math.hypot(dx,dy)>Math.max(t.bounds.viewW,t.bounds.viewH)*0.85){
    camSmooth.x=t.x;camSmooth.y=t.y;
  }else{
    const step=Math.max(0,Math.min(dt||0,0.1));
    // urgência: personagem perto do HUD/borda acelera a correção
    const z=t.bounds.zoom;
    const headScreenY=VH/2+(player.y-CAMERA_CFG.markerTopOffset-camSmooth.y)*z;
    const bodyScreenX=VW/2+(player.x-camSmooth.x)*z;
    const urgentY=player.alive&&headScreenY<CAMERA_CFG.hudSafeTopPx+26;
    const urgentX=player.alive&&(bodyScreenX<CAMERA_CFG.screenMarginPx+30||bodyScreenX>VW-CAMERA_CFG.screenMarginPx-30);
    const rateX=urgentX?CAMERA_CFG.rateUrgent:CAMERA_CFG.rateX;
    const rateY=urgentY?CAMERA_CFG.rateUrgent
      :(player.alive&&player.vy<-60?CAMERA_CFG.rateYRising:CAMERA_CFG.rateY);
    camSmooth.x+=dx*(1-Math.exp(-rateX*step));
    camSmooth.y+=dy*(1-Math.exp(-rateY*step));
  }
  state.cam.x=camSmooth.x;state.cam.y=camSmooth.y;
  return state.cam;
}

// ---------------------------------------------------------------- mira equilibrada + Assistência Preditiva 2.0
// v0.9.2-beta.1: previsão balística real do ponto de interceptação
// (distância, velocidade do projétil por arma, velocidade/direção/pulo/
// queda/aceleração do alvo, gravidade do alvo e do projétil quando a arma
// tem), trava suave no centro do corpo/peito enquanto segura mira/tiro,
// magnetismo limitado do projétil em voo, cone dinâmico (câmera Longe,
// alvo longe/pequeno, FPS baixo), tiro mais estável com "+" no alvo,
// acerto por raspão em cápsula um pouco maior só para tiros do jogador e
// escolha de alvo por chance real de acerto. Sensação de referência tipo
// Free Fire adaptada/original, sem copiar código/números e sem virar
// aimbot: só pega se o jogador já apontou perto, parede quebra, há
// velocidade máxima de acompanhamento (dash/mudança brusca pode perder
// por instante), nunca trava na cabeça e arrastar o joystick para longe
// vence a ajuda. Sem dano base maior e sem mudar a hitbox dos bots contra
// o jogador. Vale para o jogador local de cada aparelho; no LAN cada um
// usa a própria assistência no seu celular (a mira do convidado já vem
// assistida do aparelho dele) e o anfitrião aplica magnetismo/raspão/
// estabilidade do convidado usando o nível que ele declarou — o mesmo
// nível que eleva a dificuldade dos bots, então declarar assistência
// maior para ganhar ajuda também endurece os bots (sem cheat óbvio além
// do modelo atual). Níveis/travas de dificuldade exatamente como v0.9.1.
const AIM_ASSIST={minRange:70,joyDeadzone:0.18,joyFireAt:0.38,chestY:-14};
let aimAssistState={target:null,onTarget:false,onTargetFighter:null,correction:0,rawAngle:0,level:"normal",friction:0,locked:false,lockTarget:null,predicted:null,chance:0};
let aimAssistSticky={target:null,until:0};
let aimLock={target:null,angle:0,since:0};
// Curva do joystick de mira: perto do centro o ajuste é fino (curva
// suave), empurrando até o fim a resposta é total.
function aimJoyCurve(mag){
  const t=clamp((mag-AIM_ASSIST.joyDeadzone)/(1-AIM_ASSIST.joyDeadzone),0,1);
  return Math.pow(t,1.3);
}
function assistConfigFor(levelId){return AIM_ASSIST_LEVELS[levelId]||AIM_ASSIST_LEVELS.normal;}
// Regras por tipo de arma (identidade preservada):
// explosivas: sem magnetismo/raspão (a explosão em área já perdoa);
// plasma perseguidor: sem magnetismo extra (já teleguiado), raspão metade;
// rail/sniper: sem magnetismo (precisão é a identidade), raspão 60%;
// escopeta: sem magnetismo por pellet e raspão/estabilidade reduzidos
// (o padrão de chumbo continua padrão); demais: ajuda completa.
function assistWeaponRules(weaponId){
  const w=WEAPONS[weaponId]||{};
  if(w.explosive)return{magnet:0,graze:0,spread:0.5,predict:1};
  if(w.homing)return{magnet:0,graze:0.5,spread:0.7,predict:0.8};
  if(weaponId==="rail"||weaponId==="sniper")return{magnet:0,graze:0.6,spread:0.4,predict:1};
  if(weaponId==="shotgun")return{magnet:0,graze:0.4,spread:0.4,predict:0.9};
  return{magnet:1,graze:1,spread:1,predict:1};
}
// Cone dinâmico: maior com inimigo longe/pequeno na tela, câmera Longe e
// FPS baixo (menos quadros para corrigir na mão = ajuda um pouco maior).
function aimDynamicCone(cfg,dist){
  let cone=clamp(Math.atan2(cfg.coneBasePx,Math.max(60,dist)),cfg.minCone,cfg.maxCone);
  const cam=cameraConeFactor(cameraViewCurrent); // vista contínua da pinça
  const far=1+clamp((dist-520)/620,0,1)*0.34;
  const fps=(typeof state!=="undefined"&&state&&state.fps)||60;
  const lowFps=fps<48?1+clamp((48-fps)/48,0,1)*0.55:1;
  return Math.min(cone*cam*far*lowFps,cfg.maxCone*1.75);
}
// Ponto de interceptação iterativo e estável: onde o peito do alvo estará
// quando o projétil chegar. predict<1 encurta a previsão (níveis baixos
// não preveem perfeito); gravidade só com alvo no ar; aceleração estimada
// e amortecida; projétil com gravidade (granada) mira acima para compensar.
function predictIntercept(shooter,target,weaponId,cfg){
  const w=WEAPONS[weaponId]||WEAPONS.pistol;
  const rules=assistWeaponRules(weaponId);
  const predict=(cfg?cfg.predict:1)*rules.predict;
  const sx=shooter.x,sy=shooter.y-12;
  const cx=target.x,cy=target.y+AIM_ASSIST.chestY;
  const vx=(target.vx||0)*predict,vy=(target.vy||0)*predict;
  const ax=clamp(target._assistAx||0,-1500,1500)*predict*0.5;
  const ay=clamp(target._assistAy||0,-1500,1500)*predict*0.35;
  const airborne=!target.onGround||Math.abs(target.vy||0)>40;
  const gTarget=!airborne?0:GRAV*(typeof gravityAt==="function"?gravityAt(target.x,target.y):1);
  let t=Math.min(0.85,Math.hypot(cx-sx,cy-sy)/Math.max(120,w.speed)),px=cx,py=cy;
  for(let i=0;i<4;i++){
    px=cx+vx*t+0.5*ax*t*t;
    // queda com teto de velocidade terminal aproximado (sem previsão perfeita)
    const fallVy=Math.min(vy+gTarget*predict*t,1250);
    py=cy+(!airborne?0:(vy+fallVy)/2*t)+0.5*ay*t*t;
    if(w.grav)py-=0.5*w.grav*t*t; // compensa a queda do projétil
    const nt=Math.hypot(px-sx,py-sy)/Math.max(120,w.speed);
    if(Math.abs(nt-t)<0.004){t=nt;break;}
    t=clamp(nt,0,0.85);
  }
  px=cx+clamp(px-cx,-250,250);py=cy+clamp(py-cy,-270,270);
  return{x:px,y:py,t,angle:Math.atan2(py-sy,px-sx),dist:Math.hypot(cx-sx,cy-sy),
         chestX:cx,chestY:cy};
}
// Chance real de acerto (0..1) para escolher o alvo sem pular entre dois.
function aimHitChance(cand,range){
  const ang=clamp(1-Math.abs(cand.acquireDiff==null?cand.diff:cand.acquireDiff)/Math.max(0.001,cand.cone),0,1);
  const near=clamp(1-cand.dist/Math.max(1,range),0,1);
  const speed=Math.hypot(cand.target.vx||0,cand.target.vy||0);
  const calm=clamp(1-speed/900,0,1);
  const screen=clamp(340/Math.max(120,cand.dist),0,1); // alvo maior na tela
  let chance=ang*0.52+near*0.16+calm*0.14+screen*0.10+(cand.sticky?0.16:0)+(cand.locked?0.22:0);
  return clamp(chance,0,1);
}
function aimAssistCandidateFor(shooter,rawAngle,levelId){
  const cfg=assistConfigFor(levelId);
  if(!shooter||!shooter.alive||cfg.strength<=0)return null;
  const range=Math.min((WEAPONS[shooter.weapon]||{}).range||900,1180);
  const now=(typeof state!=="undefined"&&state)?state.time||0:0;
  let best=null;
  for(const o of state.fighters){
    if(o===shooter||!o.alive||o.invisibleT>0)continue;
    if(shooter.team!=null&&o.team===shooter.team)continue;
    const pred=predictIntercept(shooter,o,shooter.weapon,cfg);
    if(pred.dist<AIM_ASSIST.minRange||pred.dist>range)continue;
    const diff=angDiff(pred.angle,rawAngle);
    // aquisição vale apontando para o corpo atual OU para o ponto previsto
    // (alvo caindo/pulando desloca muito durante o voo do projétil)
    const diffNow=angDiff(Math.atan2(pred.chestY-(shooter.y-12),pred.chestX-shooter.x),rawAngle);
    const acquireDiff=Math.abs(diffNow)<Math.abs(diff)?diffNow:diff;
    const cone=aimDynamicCone(cfg,pred.dist);
    const sticky=shooter===player&&aimAssistSticky.target===o&&now<aimAssistSticky.until;
    const locked=shooter===player&&aimLock.target===o;
    if(Math.abs(acquireDiff)>cone*(locked?1.6:sticky?1.22:1))continue;
    if(!lineOfSight(shooter.x,shooter.y-12,o.x,o.y-12))continue; // parede bloqueia
    const cand={target:o,diff,acquireDiff,cone,dist:pred.dist,sticky,locked,predicted:pred,range};
    cand.chance=aimHitChance(cand,range);
    if(!best||cand.chance>best.chance)best=cand;
  }
  if(best&&shooter===player){
    aimAssistSticky={target:best.target,until:now+cfg.stickyTime};
  }else if(shooter===player&&now>=aimAssistSticky.until){
    aimAssistSticky={target:null,until:0};
  }
  return best;
}
function aimAssistCandidate(rawAngle){return aimAssistCandidateFor(player,rawAngle,settings.aimAssist);}
function releaseAimLock(){aimLock={target:null,angle:0,since:0};}
// Aplica a assistência: sem trava, correção proporcional limitada; com
// trava (segurando mira/tiro e já apontando perto), a mira gruda no peito
// previsto e acompanha com velocidade máxima — puxar o joystick para
// longe (diff além do cone de soltura), perder LOS, sair do alcance/cone
// ou o alvo morrer/sumir solta na hora.
function applyAimAssist(rawAngle,dt,opts){
  const cfg=aimAssistConfig();
  const step=clamp(dt==null?1/60:dt,0,0.1);
  const holding=!opts||opts.holding!==false;
  if(cfg.strength<=0||!player||!player.alive){releaseAimLock();
    return{angle:rawAngle,target:null,correction:0,friction:0,level:cfg.id,locked:false,predicted:null,chance:0};}
  // trava ativa: valida condições de manutenção/soltura antes do candidato
  if(aimLock.target){
    const o=aimLock.target;
    const range=Math.min((WEAPONS[player.weapon]||{}).range||900,1180);
    const pred=predictIntercept(player,o,player.weapon,cfg);
    const diff=angDiff(pred.angle,rawAngle);
    const diffNow=angDiff(Math.atan2(pred.chestY-(player.y-12),pred.chestX-player.x),rawAngle);
    const lost=!holding||!o.alive||o.invisibleT>0||player.turretId||
      isFriendlyFighter(player,o)|| // aliado nunca fica travado na mira
      pred.dist<AIM_ASSIST.minRange||pred.dist>range||
      Math.min(Math.abs(diff),Math.abs(diffNow))>cfg.releaseCone||
      !lineOfSight(player.x,player.y-12,o.x,o.y-12);
    if(lost)releaseAimLock();
    else{
      // acompanha com teto de velocidade angular; correção total limitada
      const desired=rawAngle+clamp(diff*cfg.lockStrength,-cfg.lockMaxCorrection,cfg.lockMaxCorrection);
      const maxStep=cfg.lockRate*step;
      const next=aimLock.angle+clamp(angDiff(desired,aimLock.angle),-maxStep,maxStep);
      aimLock.angle=next;
      const friction=cfg.friction*(1-clamp(Math.abs(diff)/cfg.releaseCone,0,1));
      return{angle:next,target:o,correction:angDiff(next,rawAngle),friction,
             level:cfg.id,locked:true,predicted:pred,chance:1};
    }
  }
  const c=aimAssistCandidate(rawAngle);
  if(!c)return{angle:rawAngle,target:null,correction:0,friction:0,level:cfg.id,locked:false,predicted:null,chance:0};
  const fall=1-Math.abs(c.diff)/c.cone*0.28;
  const correction=clamp(c.diff*cfg.strength*fall,-cfg.maxCorrection,cfg.maxCorrection);
  const friction=cfg.friction*(1-clamp(Math.abs(c.acquireDiff)/c.cone,0,1));
  const angle=rawAngle+correction;
  // adquire a trava só segurando mira/tiro e já apontando perto do peito
  if(holding&&cfg.lockStrength>0&&Math.abs(c.acquireDiff)<c.cone*0.9){
    aimLock={target:c.target,angle,since:(state&&state.time)||0};
    return{angle,target:c.target,correction,friction,level:cfg.id,locked:true,predicted:c.predicted,chance:c.chance};
  }
  return{angle,target:c.target,correction,friction,level:cfg.id,locked:false,predicted:c.predicted,chance:c.chance};
}
// O "+" está sobre um inimigo? (raio da mira final, com LOS e alcance)
function crosshairOnTarget(angle){
  if(!player||!player.alive)return null;
  const a=angle==null?player.aim:angle;
  const range=Math.min((WEAPONS[player.weapon]||{}).range||900,1180);
  const ux=Math.cos(a),uy=Math.sin(a);
  let best=null,bestDist=1e9;
  for(const o of state.fighters){
    if(o===player||!o.alive||o.invisibleT>0)continue;
    if(player.team!=null&&o.team===player.team)continue;
    const dx=o.x-player.x,dy=(o.y+AIM_ASSIST.chestY)-(player.y-12);
    const along=dx*ux+dy*uy;
    if(along<AIM_ASSIST.minRange||along>range)continue;
    const perp=Math.abs(dx*uy-dy*ux);
    if(perp>30)continue;
    if(!lineOfSight(player.x,player.y-12,o.x,o.y-12))continue;
    if(along<bestDist){bestDist=along;best=o;}
  }
  return best;
}
// Estima aceleração dos lutadores (amortecida) para a previsão balística.
function updateAssistKinematics(dt){
  if(!state||!state.fighters)return;
  const step=Math.max(0.001,Math.min(dt||1/60,0.1));
  for(const f of state.fighters){
    if(f._assistPrevVx!=null){
      const ax=clamp(((f.vx||0)-f._assistPrevVx)/step,-2200,2200);
      const ay=clamp(((f.vy||0)-f._assistPrevVy)/step,-2200,2200);
      f._assistAx=lerp(f._assistAx||0,ax,0.35);
      f._assistAy=lerp(f._assistAy||0,ay,0.35);
    }
    f._assistPrevVx=f.vx||0;f._assistPrevVy=f.vy||0;
  }
}
// Mira local por frame: suavização angular do joystick (ajuste fino perto
// do centro, resposta rápida empurrando longe) + fricção perto do alvo +
// assistência preditiva do nível escolhido. A mira "crua" fica em
// player._aimRaw; player.aim é a mira final usada no tiro e no "+".
function updateLocalAim(dt){
  if(!player||!player.alive)return aimAssistState;
  updateAssistKinematics(dt);
  if(player._aimRaw==null)player._aimRaw=player.aim;
  const joy=touch.aimJoy;
  const joyAiming=joy.active&&joy.mag>AIM_ASSIST.joyDeadzone;
  if(joyAiming){
    const target=joy.targetAngle==null?joy.angle:joy.targetAngle;
    const diff=angDiff(target,player._aimRaw);
    const curve=aimJoyCurve(joy.mag);
    const fine=0.55+0.45*Math.min(1,Math.abs(diff)/0.6);
    const friction=clamp(aimAssistState.friction||0,0,0.88);
    // resposta mais viva em FPS baixo (menos quadros, passo maior por quadro)
    const fpsBoost=(state&&state.fps<48)?1.35:1;
    const rate=(5+34*Math.pow(curve,1.6))*fine*(1-friction*0.62)*fpsBoost;
    player._aimRaw+=diff*(1-Math.exp(-rate*Math.max(0,Math.min(dt||0,0.1))));
    player._aimRaw=Math.atan2(Math.sin(player._aimRaw),Math.cos(player._aimRaw));
    joy.angle=player._aimRaw;
  }
  const aiming=joyAiming||aim.active||mouse.down;
  if(!aiming){player._aimRaw=player.aim;releaseAimLock();}
  const firing=joy.firing||aim.active||mouse.down||keys["j"]||keys["f"];
  const assisted=aiming&&!player.turretId
    ?applyAimAssist(player._aimRaw,dt,{holding:aiming||firing})
    :{angle:player._aimRaw,target:null,correction:0,friction:0,level:settings.aimAssist,locked:false,predicted:null,chance:0};
  player.aim=assisted.angle;
  player.facing=Math.cos(player.aim)>=0?1:-1;
  const on=crosshairOnTarget(player.aim);
  aimAssistState={target:assisted.target,onTarget:!!on,onTargetFighter:on,
    correction:assisted.correction,rawAngle:player._aimRaw,
    level:assisted.level,friction:assisted.friction||0,
    locked:!!assisted.locked,lockTarget:assisted.locked?assisted.target:null,
    predicted:assisted.predicted||null,chance:assisted.chance||0};
  return aimAssistState;
}
// Nível de assistência de quem atira: jogador local usa o dele; convidado
// LAN usa o nível declarado (host aplica); bots nunca recebem assistência.
function shooterAssistLevel(f){
  if(!f)return null;
  if(f===player)return settings.aimAssist;
  if(f.remote&&window.SaltoFeatures&&SaltoFeatures.P&&SaltoFeatures.P.lan)
    return AIM_ASSIST_LEVELS[SaltoFeatures.P.lan.remoteAimAssist]?SaltoFeatures.P.lan.remoteAimAssist:null;
  return null;
}
// Distância segmento-segmento (caminho varrido da bala × cápsula do corpo).
function segSegDist(x1,y1,x2,y2,x3,y3,x4,y4){
  const ptSeg=(px,py,ax,ay,bx,by)=>{
    const dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy||1;
    const t=clamp(((px-ax)*dx+(py-ay)*dy)/len2,0,1);
    return Math.hypot(px-(ax+dx*t),py-(ay+dy*t));
  };
  const orient=(ax,ay,bx,by,cx,cy)=>(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
  const d1=orient(x3,y3,x4,y4,x1,y1),d2=orient(x3,y3,x4,y4,x2,y2);
  const d3=orient(x1,y1,x2,y2,x3,y3),d4=orient(x1,y1,x2,y2,x4,y4);
  if(((d1>0)!==(d2>0))&&((d3>0)!==(d4>0)))return 0;
  return Math.min(ptSeg(x1,y1,x3,y3,x4,y4),ptSeg(x2,y2,x3,y3,x4,y4),
                  ptSeg(x3,y3,x1,y1,x2,y2),ptSeg(x4,y4,x1,y1,x2,y2));
}
// Acerto por raspão: só projétil assistido do jogador, cápsula um pouco
// maior conforme o nível; bots contra o jogador usam a caixa de sempre.
function assistGrazeHit(b,prevX,prevY,f){
  if(!b.assistGrazePx)return false;
  const r=f.w/2+4+b.assistGrazePx;
  return segSegDist(prevX,prevY,b.x,b.y,f.x,f.y-f.h/2+6,f.x,f.y+f.h/2-6)<=r;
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
const _noiseOpts={type:"lowpass",pan:0,rate:1,slideTo:0,q:0.7,
  when:0,attack:0,dest:null};
function _noise(dur,vol,hz,delay,type,pan,rate,slideTo,q){
  const o=_noiseOpts;
  o.type=type;o.pan=pan;o.rate=rate||1;o.slideTo=slideTo||0;
  o.q=q||0.7;o.when=0;o.attack=0;o.dest=null;
  noiseBurst(dur,vol,hz,delay,o);
}
function gunshot(v,pan,cfg){
  if(!AC)return;
  const j=rand(0.96,1.045); // variação leve para não enjoar na repetição
  _noise(cfg.crackDur,0.34*v,cfg.crackHz,0,"highpass",pan,j,0,0.7);
  _noise(cfg.bodyDur,0.42*v,cfg.bodyHz,0,"lowpass",pan,j,cfg.bodyHz*0.32,0.7);
  tone(cfg.thump*j,cfg.thumpDur,"sine",0.34*v,cfg.thump*0.32,0,null,pan);
  if(cfg.click)_noise(0.035,0.10*v,4200,cfg.click,"bandpass",pan,1,0,2.2);
  if(cfg.tail)_noise(cfg.tail,0.10*v,900,0.03,"lowpass",pan,1,220,0.7);
  audioStats.shots++;audioStats.lastShotAt=performance.now();
}
const _GUN_CFG={
  pistol:{crackDur:0.07,crackHz:1500,bodyDur:0.16,bodyHz:2400,thump:210,thumpDur:0.11,click:0.055},
  smg:{crackDur:0.045,crackHz:2100,bodyDur:0.09,bodyHz:3000,thump:260,thumpDur:0.07,click:0.04},
  rifle:{crackDur:0.06,crackHz:1700,bodyDur:0.17,bodyHz:2700,thump:190,thumpDur:0.12,click:0.07,tail:0.12},
  shotgun:{crackDur:0.09,crackHz:900,bodyDur:0.34,bodyHz:1500,thump:120,thumpDur:0.24,click:0.16,tail:0.3},
  sniper:{crackDur:0.08,crackHz:1300,bodyDur:0.42,bodyHz:2100,thump:105,thumpDur:0.3,click:0.22,tail:0.5},
  heavy:{crackDur:0.055,crackHz:1100,bodyDur:0.15,bodyHz:1800,thump:150,thumpDur:0.11,click:0.05},
};
function energyShot(v,pan,base,slide,dur,type){
  if(!AC)return;
  const j=rand(0.97,1.03);
  tone(base*j,dur,type||"sawtooth",0.15*v,slide,0,null,pan);
  tone(base*2.02*j,dur*0.72,"sine",0.09*v,slide*1.8,0,null,pan);
  noiseBurst(dur*0.8,0.07*v,5200,0,{type:"bandpass",q:1.4,slideTo:1800,pan});
  audioStats.shots++;audioStats.lastShotAt=performance.now();
}
const SFX={
  pistol(v,pan){gunshot(v,pan,_GUN_CFG.pistol);},
  smg(v,pan){gunshot(v*0.82,pan,_GUN_CFG.smg);},
  rifle(v,pan){gunshot(v,pan,_GUN_CFG.rifle);},
  shotgun(v,pan){gunshot(v*1.15,pan,_GUN_CFG.shotgun);},
  sniper(v,pan){gunshot(v*1.1,pan,_GUN_CFG.sniper);},
  heavy(v,pan){gunshot(v,pan,_GUN_CFG.heavy);},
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
  sword(v,pan){v=v||1;
    // saque metálico curto + assobio do corte (ruído filtrado, sem chiptune)
    noiseBurst(0.11,0.10*v,5200,0,{type:"bandpass",q:5,slideTo:7600,pan});
    tone(2380,0.13,"sine",0.045*v,3180,0.015,null,pan);
    noiseBurst(0.20,0.16*v,2600,0.13,{type:"bandpass",q:1.15,slideTo:620,pan,attack:0.025});
    tone(880,0.16,"triangle",0.035*v,330,0.15,null,pan);},
  swordHit(v,pan){v=v||1;
    noiseBurst(0.09,0.20*v,3400,0.20,{type:"bandpass",q:1.6,slideTo:900,pan});
    tone(1640,0.16,"sine",0.075*v,720,0.20,null,pan);
    tone(2460,0.10,"triangle",0.045*v,1180,0.225,null,pan);},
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
  trapWarn(v,pan){v=v||1;tone(1180,0.09,"square",0.075*v,1180,0,null,pan);
    tone(1180,0.09,"square",0.075*v,1180,0.17,null,pan);
    noiseBurst(0.05,0.045*v,3600,0,{type:"bandpass",q:2.4,pan});},
  trapActive(v,pan){v=v||1;noiseBurst(0.22,0.13*v,1500,0,{type:"bandpass",q:1.1,slideTo:420,pan});
    tone(220,0.2,"sawtooth",0.07*v,96,0,null,pan);},
};
// Volume/pan pelo distância até o jogador (tiros dos bots longe soam longe)
function vibrate(pattern){
  if(settings.vibration&&navigator.vibrate){try{navigator.vibrate(pattern);}catch(e){}}
}
const _audioVoiceTimes=[];
function sfxAt(name,x,y,base){
  if(!AC||!SFX[name])return;
  let v=base==null?1:base,pan=0,d=0;
  if(player&&typeof x==="number"){
    d=Math.hypot(x-player.x,y-player.y);
    // corte real de distância: longe demais nem cria nós WebAudio
    if(d>1500&&v<1.2){perfStats.audioDropped++;return;}
    v*=clamp(1.15-d/1250,0.06,1);
    pan=clamp((x-player.x)/760,-0.8,0.8);
  }
  // teto de vozes: combate com muitos bots não cria centenas de nós/s;
  // sons próximos/importantes têm prioridade sobre tiros distantes
  const now=performance.now();
  while(_audioVoiceTimes.length&&now-_audioVoiceTimes[0]>120)
    _audioVoiceTimes.shift();
  const important=v>=0.85||d<420;
  if(_audioVoiceTimes.length>=(important?34:22)){
    perfStats.audioDropped++;return;
  }
  _audioVoiceTimes.push(now);
  perfStats.audioVoices++;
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
// Circulação por plataformas, aberturas e elevadores: desde a privado.8
// a parte de baixo de toda plataforma é sólida (não atravessa pulando de
// baixo para cima); sobe-se pelas bordas/vãos, portas, pads e elevadores.
// Cada mapa tem layout, tema e pontos de spawn próprios.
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
{ id:"aurora", name:"Estação Aurora", desc:"Cruzador Aurora: a nave militar inteira, salas e espaço lá fora",
  theme:{sky:["#0a0620","#1c0f4a","#120838","#05030f"],neb:["rgba(124,58,237,0.30)","rgba(14,165,233,0.18)"],
    planet:["#c4a6ff","#7c3aed","#2e1065"],plat:["#58469f","#3a2a78","#1c1145"],accent:"#7df3ff",prop:"planet"},
  // Cruzador Aurora (v0.8.3, opção 2 escolhida por Gabriel): nave militar
  // robusta — casco externo grosso em camadas envolvendo as 12 salas, proa
  // evidente à direita, torre de comando com antena no topo, canhões
  // externos decorativos (sem colisão), motores duplos grandes na popa com
  // chamas animadas, janelões, placas/faixas do casco, luzes de navegação
  // e AURORA-1 na placa da proa. Conveses em y=600/900/1200/1500, salas
  // y=300..1500, 8 portas planas que abrem para cima, 2 elevadores,
  // descompressão nas laterais (y=1200) e gravidade baixa fora do casco.
  ship:{x:520,y:250,w:2400,h:1280,
    hull:[[330,500],[520,300],[1250,235],[2380,260],[2920,420],[3360,720],
      [3060,1010],[2920,1280],[2350,1530],[1050,1560],[520,1400],[360,1120]],
    // bolsos dos cantos afunilados fechados com casco sólido, alinhados às
    // bordas das salas/conveses (ninguém cai nem fica preso num canto morto)
    hullSolids:[
      {x:520,y:250,w:180,h:350},{x:2820,y:250,w:100,h:350},
      {x:520,y:1200,w:130,h:300},{x:2820,y:1200,w:100,h:300}],
    rooms:[
      {x:700,y:300,w:750,h:300,name:"PONTE DE COMANDO",kind:"bridge",tint:"rgba(56,120,220,0.13)"},
      {x:1450,y:300,w:800,h:300,name:"OBSERVATÓRIO",kind:"windows",tint:"rgba(14,165,233,0.10)"},
      {x:2250,y:300,w:570,h:300,name:"COMUNICAÇÕES",kind:"comms",tint:"rgba(167,139,250,0.12)"},
      {x:560,y:600,w:690,h:300,name:"ENFERMARIA",kind:"medbay",tint:"rgba(81,255,138,0.09)"},
      {x:1250,y:600,w:850,h:300,name:"CORREDOR CENTRAL",kind:"corridor",tint:"rgba(125,243,255,0.07)"},
      {x:2100,y:600,w:800,h:300,name:"ENGENHARIA · REATOR",kind:"engineering",tint:"rgba(255,138,42,0.11)"},
      {x:540,y:900,w:660,h:300,name:"CARGA",kind:"cargo",tint:"rgba(255,215,106,0.08)"},
      {x:1200,y:900,w:950,h:300,name:"HANGAR",kind:"hangar",tint:"rgba(255,179,92,0.09)"},
      {x:2150,y:900,w:750,h:300,name:"OFICINA",kind:"workshop",tint:"rgba(45,212,191,0.09)"},
      {x:650,y:1200,w:750,h:300,name:"ARMAZÉM",kind:"cargo",tint:"rgba(255,215,106,0.07)"},
      {x:1400,y:1200,w:850,h:300,name:"DOCA DE CARGA",kind:"dock",tint:"rgba(125,243,255,0.07)"},
      {x:2250,y:1200,w:570,h:300,name:"SALA DE MÁQUINAS",kind:"engineering",tint:"rgba(255,110,80,0.10)"},
    ],
    doors:[
      {x:1450,y:600},{x:2250,y:600},
      {x:1250,y:900},{x:2100,y:900},
      {x:1200,y:1200},{x:2150,y:1200},
      {x:1400,y:1500},{x:2250,y:1500},
    ],
    airlocks:[{side:-1,y:1200},{side:1,y:1200}],
    // elevadores alinhados aos conveses (600..1500): embarca/desembarca
    // andando, sem degrau nem queda ao sair da cabine
    elevators:[{x:920,yTop:600,yBottom:1500},{x:2480,yTop:600,yBottom:1500}],
  },
  structures:[],
  platforms:[
    // conveses contínuos sob as portas (atravessa andando), com vão só nos
    // poços dos elevadores (x=920..1070 e 2480..2630)
    _P(700,600,220),_P(1070,600,1410),_P(2630,600,190),
    _P(560,900,360),_P(1070,900,1410),_P(2630,900,270),
    _P(540,1200,380),_P(1070,1200,1410),_P(2630,1200,270),
    _P(650,1500,270),_P(1070,1500,1410),_P(2630,1500,190),
    // plataformas internas de combate/escalada, ligadas aos conveses.
    // Privado.8: nenhuma encosta nas portas nem invade o poço do
    // elevador — sobra vão livre dos dois lados p/ pular sem enganchar.
    _P(1100,455,190),_P(1680,455,340),_P(1420,755,340),_P(2240,755,200),
    _P(1370,1055,340),_P(2660,1055,220),_P(1570,1355,510),
    _P(900,238,1600),                       // teto do casco (fora da nave)
    _P(70,1200,450),_P(2920,1200,410),      // saídas das câmaras, presas ao casco
    _P(1450,1620,500)],                     // quilha de resgate sob a nave
  spawns:[{x:1150,y:568},{x:2350,y:568},{x:850,y:868},{x:2700,y:868},
    {x:850,y:1168},{x:2700,y:1168},{x:1150,y:1468},{x:1700,y:1468},{x:2350,y:1468},
    {x:1700,y:206},{x:300,y:1168},{x:3120,y:1168}],
  weaponPoints:[{x:1150,y:566},{x:1700,y:566},{x:2350,y:566},
    {x:850,y:866},{x:1700,y:866},{x:2700,y:866},
    {x:850,y:1166},{x:1700,y:1166},{x:2700,y:1166},
    {x:1150,y:1466},{x:1700,y:1466},{x:2350,y:1466},
    {x:1195,y:421},{x:1850,y:421},{x:1700,y:204},
    {x:300,y:1166},{x:3100,y:1166},{x:1700,y:1321}],
  supplyPoints:[{x:1250,y:866},{x:2250,y:866},{x:1250,y:1166},{x:2250,y:1166},
    {x:1300,y:1466},{x:2100,y:1466},{x:1590,y:721},{x:2770,y:1021},
    {x:1200,y:204},{x:1700,y:566},{x:850,y:1466}]},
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
  walls:[_W(1700,974,78,"ice"),_W(1800,544,68,"ice"),_W(1580,344,58,"ice")],},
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
  walls:[_W(1700,1004,68,"adobe"),_W(1290,584,68,"adobe"),_W(1700,384,58,"adobe")],},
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
  walls:[_W(1700,1004,68),_W(1800,584,68),_W(1580,374,68)],},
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
  walls:[_W(1500,1014,68,"ruin"),_W(1700,594,68,"ruin"),_W(1340,384,68,"ruin")],},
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

// Spawn de item nunca dentro de parede/porta/elevador/plataforma:
// valida a caixa visual inteira (arma + pedestal + rótulo) e, se o
// ponto encostar num sólido, desloca na mesma plataforma até liberar.
function pickupPointSafe(map,pt){
  const box={x:pt.x-70,y:pt.y-42,w:140,h:84};
  const hit=r=>box.x<r.x+r.w&&box.x+box.w>r.x&&box.y<r.y+r.h&&box.y+box.h>r.y;
  const solids=mapWalls(map);
  if(map.ship){
    for(const d of map.ship.doors)solids.push({x:d.x-23,y:d.y-118,w:46,h:118});
    for(const e of map.ship.elevators)solids.push({x:e.x,y:e.yTop,w:150,h:e.yBottom-e.yTop});
  }
  if(solids.some(hit))return false;
  let supported=false;
  for(const r of map.platforms){
    const isSupport=Math.abs(r.y-(pt.y+34))<=4&&pt.x>=r.x+70&&pt.x<=r.x+r.w-70;
    if(isSupport)supported=true;
    else if(hit(r))return false;
  }
  return supported;
}
function sanitizePickupPoints(map){
  for(const pts of [map.weaponPoints,map.supplyPoints]){
    for(const pt of pts){
      if(pickupPointSafe(map,pt))continue;
      const supports=map.platforms.filter(r=>r.w>=150)
        .sort((a,b)=>Math.abs(a.y-(pt.y+34))-Math.abs(b.y-(pt.y+34))||
          Math.abs((a.x+a.w/2)-pt.x)-Math.abs((b.x+b.w/2)-pt.x));
      let fixed=false;
      for(const r of supports){
        const y=r.y-34,lo=r.x+70,hi=r.x+r.w-70;
        const candidates=[];
        for(let x=lo;x<=hi;x+=10)candidates.push(x);
        candidates.sort((a,b)=>Math.abs(a-pt.x)-Math.abs(b-pt.x));
        for(const x of candidates){
          if(pickupPointSafe(map,{x,y})){pt.x=x;pt.y=y;fixed=true;break;}
        }
        if(fixed)break;
      }
    }
  }
  return map;
}
let currentMap=MAPS[0];
let PLATFORMS=currentMap.platforms, SPAWNS=currentMap.spawns;
let WEAPON_POINTS=currentMap.weaponPoints, SUPPLY_POINTS=currentMap.supplyPoints;
let SHIP=currentMap.ship||null;
function mapById(id){return MAPS.find(m=>m.id===id)||MAPS[0];}
function loadMap(id){
  currentMap=mapById(id);
  PLATFORMS=currentMap.platforms;SPAWNS=currentMap.spawns;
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
for(const m of MAPS)sanitizePickupPoints(m);
function shipWalls(ship){
  const walls=[];
  // divisórias entre cômodos: parede do teto da sala até o topo da porta
  for(const d of ship.doors)
    walls.push({x:d.x-11,y:d.y-300,w:22,h:300-DOOR_H,kind:"ship"});
  // casco lateral esquerdo/direito, com o vão das câmaras de descompressão
  // aberto (altura da porta, no convés da câmara); o resto é casco sólido.
  const airY=ship.airlocks&&ship.airlocks[0]?ship.airlocks[0].y:ship.y+ship.h;
  const keelY=ship.y+ship.h;
  for(const sx of [ship.x,ship.x+ship.w]){
    walls.push({x:sx-11,y:ship.y,w:22,h:(airY-DOOR_H)-ship.y,kind:"hull"});
    walls.push({x:sx-11,y:airY,w:22,h:keelY-airY,kind:"hull"});
  }
  // fundo do casco (quilha interna), logo abaixo do convés inferior
  walls.push({x:ship.x,y:keelY,w:ship.w,h:24,kind:"hull"});
  // afunilamento dos conveses: casco sólido onde a nave estreita
  for(const hs of ship.hullSolids||[])
    walls.push({x:hs.x,y:hs.y,w:hs.w,h:hs.h,kind:"hull"});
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
      const key=(cx+64)*4096+(cy+64);
      if(!index.has(key))index.set(key,[]);
      index.get(key).push(w);
    }
  }
  return index;
}
// Chama fn(retângulo) para cada sólido perto da área; para se fn devolver true.
let _solidsStamp=0;
function solidsEachNear(x,y,w,h,fn){
  const index=state.wallIndex;
  if(index){
    const stamp=++_solidsStamp;
    const cx0=Math.floor(x/WALL_CELL),cx1=Math.floor((x+w)/WALL_CELL);
    const cy0=Math.floor(y/WALL_CELL),cy1=Math.floor((y+h)/WALL_CELL);
    for(let cx=cx0;cx<=cx1;cx++)for(let cy=cy0;cy<=cy1;cy++){
      const cell=index.get((cx+64)*4096+(cy+64));
      if(!cell)continue;
      for(const r of cell){
        if(r._seenStamp===stamp)continue;
        r._seenStamp=stamp;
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
// Empunhaduras REAIS de cada modelo (privado.10), nas coordenadas locais
// do desenho da arma (drawGunShapeVector): back = mão do cabo/gatilho,
// front = mão de apoio (guarda-mão/bomba/alça), mag = onde a mão da
// frente vai na recarga. Antes as mãos ficavam numa posição genérica
// igual para as 12 armas — flutuando fora do cabo e do guarda-mão, a
// arma na mão parecia outra (relato do Gabriel na privado.9).
const WEAPON_GRIPS={
  pistol: {back:[-0.5,9], front:[2.0,10],  mag:[0,12]},
  smg:    {back:[-3.5,9], front:[4.5,10],  mag:[4.5,12]},
  rifle:  {back:[-5.5,9], front:[16,3],    mag:[3,11]},
  shotgun:{back:[-4.5,9], front:[9,8],     mag:[9,10]},
  sniper: {back:[-7.5,9], front:[14,2.5],  mag:[1.5,11]},
  heavy:  {back:[-8.5,9], front:[0,-12.5], mag:[2,13]},
  grenade:{back:[-6.5,9], front:[17,8],    mag:[0.5,11]},
  rocket: {back:[-5.5,9], front:[16,11],   mag:[3.5,11]},
  energy: {back:[-4.5,9], front:[14,4],    mag:[3.5,11]},
  rail:   {back:[-6.5,9], front:[13,5],    mag:[2.5,11]},
  plasma: {back:[-4.5,9], front:[13,5],    mag:[3.5,11]},
  cryo:   {back:[-4.5,9], front:[14,5],    mag:[1,14]},
};
function weaponGrips(id){return WEAPON_GRIPS[id]||WEAPON_GRIPS.rifle;}
// beta.6: limites visuais REAIS de cada design. Card/chão centralizam por
// estes limites e usam escala própria: pistola continua curta, sniper
// continua extralonga e nenhuma arma é esticada para parecer igual.
const WEAPON_VISUAL={
  pistol:{x0:-12,x1:23,y0:-11,y1:18,card:1.72,pickup:1.28},
  smg:{x0:-24,x1:34,y0:-12,y1:20,card:1.52,pickup:1.16},
  rifle:{x0:-27,x1:42,y0:-14,y1:18,card:1.28,pickup:1.02},
  shotgun:{x0:-27,x1:38,y0:-10,y1:19,card:1.34,pickup:1.06},
  sniper:{x0:-30,x1:52,y0:-15,y1:18,card:1.08,pickup:0.92},
  heavy:{x0:-30,x1:46,y0:-20,y1:20,card:1.18,pickup:0.98},
  grenade:{x0:-28,x1:38,y0:-13,y1:18,card:1.34,pickup:1.06},
  rocket:{x0:-31,x1:41,y0:-20,y1:19,card:1.22,pickup:1.0},
  energy:{x0:-24,x1:37,y0:-13,y1:18,card:1.42,pickup:1.1},
  rail:{x0:-27,x1:41,y0:-12,y1:18,card:1.3,pickup:1.04},
  plasma:{x0:-24,x1:36,y0:-18,y1:18,card:1.4,pickup:1.08},
  cryo:{x0:-24,x1:45,y0:-16,y1:19,card:1.28,pickup:1.02},
};
function weaponVisual(id){return WEAPON_VISUAL[id]||WEAPON_VISUAL.rifle;}
// Armas que um bot pode equipar: as que têm poses no banco GL
// (preferidas + pistola + a que ele tinha no preload, ex. chefe/drone).
// Fora disso o bot nem pega a arma do chão — sem pose da arma certa, o
// banco desenhava outra na mão enquanto ele atirava com a pegada.
function botWeaponAllowed(f,id){
  if(!id)return false;
  if(isHumanFighter(f))return true;
  if(f._bankWeapons)return f._bankWeapons.includes(id);
  if(id==="pistol"||id===f.weapon)return true;
  const pref=(f.personality&&f.personality.weaponPref)||[];
  return pref.includes(id);
}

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
// strafe: troca de lado; weaponPref: armas favoritas.
const ROSTER=[
  {name:"Você",   type:"human", body:"#f4f6ff",accent:"#ff8a2a",visor:"#12304a",isPlayer:true},
  {name:"Vex",    type:"human", body:"#2ec4ff",accent:"#0b5f8a",visor:"#062a3d",
   personality:{label:"Agressivo",aggression:1.35,heal:0.25,accuracy:0.8,strafe:1.4,weaponPref:["shotgun","smg","energy"]},
   look:{character:"humano",skin:"humano-azul",bodyType:"m",primary:"#2ec4ff",detail:"#0b5f8a",visor:"#062a3d",lights:"#bffcff",helmet:"crista",antenna:"curta",backpack:"propulsor",shoulders:"grandes",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"raio",pattern:"listras",trailColor:"#2ec4ff",trailShape:"faiscas",weaponColor:"#2ec4ff",weaponPattern:"neon"}},
  {name:"Rubi",   type:"human", body:"#ff4d6d",accent:"#8a1030",visor:"#3d0616",
   personality:{label:"Precisa",aggression:0.85,heal:0.6,accuracy:0.97,strafe:0.7,weaponPref:["sniper","rail","rifle"]},
   look:{character:"humana",skin:"piloto-neon",bodyType:"f",primary:"#c026d3",detail:"#164e63",visor:"#2a0a3a",lights:"#67e8f9",helmet:"sem",antenna:"curta",backpack:"propulsor",shoulders:"padrao",gloves:"escuras",boots:"leves",belt:"padrao",emblem:"raio",pattern:"raios",trailColor:"#ff4d6d",trailShape:"aneis",weaponColor:"#ff4d6d",weaponPattern:"listras"}},
  {name:"Toro",   type:"robot", body:"#9fb4c7",accent:"#ffb020",visor:"#ffcf3f",
   personality:{label:"Tanque",aggression:1.1,heal:0.35,accuracy:0.68,strafe:0.5,weaponPref:["heavy","rocket","grenade"]},
   look:{character:"robo",skin:"armadura-branca",bodyType:"m",primary:"#9fb4c7",detail:"#ffb020",visor:"#ffcf3f",lights:"#ffb020",helmet:"fechado",antenna:"dupla",backpack:"tanque",shoulders:"grandes",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"circulo",pattern:"carbono",trailColor:"#ffb020",trailShape:"chama",weaponColor:"#ffb020",weaponPattern:"carbono"}},
  {name:"Nilo",   type:"human", body:"#37e08b",accent:"#0c6b3c",visor:"#063d22",
   personality:{label:"Sobrevivente",aggression:0.7,heal:1.0,accuracy:0.78,strafe:1.0,weaponPref:["rifle","cryo","plasma"]},
   look:{character:"humano",skin:"humano-verde",bodyType:"m",primary:"#37e08b",detail:"#0c6b3c",visor:"#063d22",lights:"#d1ffe2",helmet:"aberto",antenna:"sem",backpack:"mochila",shoulders:"sem",gloves:"padrao",boots:"padrao",belt:"utilitario",emblem:"asa",pattern:"camuflado",trailColor:"#37e08b",trailShape:"bolhas",weaponColor:"#37e08b",weaponPattern:"camuflado"}},
  {name:"Zora",   type:"alien", body:"#b26bff",accent:"#5b21b6",visor:"#1e063d",
   personality:{label:"Imprevisível",aggression:0.95,heal:0.5,accuracy:0.85,strafe:1.7,weaponPref:["plasma","energy","rail"]},
   look:{character:"alienigena",skin:"rainha-vazio",bodyType:"f",primary:"#3b1470",detail:"#17082e",visor:"#e879f9",lights:"#f0abfc",helmet:"sem",antenna:"longa",backpack:"asa",shoulders:"espinhos",gloves:"claras",boots:"leves",belt:"sem",emblem:"estrela",pattern:"raios",trailColor:"#b26bff",trailShape:"aneis",weaponColor:"#b26bff",weaponPattern:"neon"}},
  // Elenco completo: os outros 4 personagens entram como
  // bots com personalidade própria, sem tirar os 5 que já existiam.
  {name:"Necro",  type:"human", body:"#8a7a68",accent:"#5c4a38",visor:"#2b1d12",
   personality:{label:"Implacável",aggression:1.25,heal:0.15,accuracy:0.62,strafe:0.8,weaponPref:["shotgun","heavy","grenade"]},
   look:{character:"zumbi",skin:"base",bodyType:"m",primary:"#8a7a68",detail:"#5c4a38",visor:"#2b1d12",lights:"#c9b896",helmet:"sem",antenna:"sem",backpack:"mochila",shoulders:"sem",gloves:"escuras",boots:"padrao",belt:"sem",emblem:"sem",pattern:"camuflado",trailColor:"#a3e635",trailShape:"bolhas",weaponColor:"#8a7a68",weaponPattern:"camuflado"}},
  {name:"Karg",   type:"alien", body:"#7b3fd4",accent:"#3b1470",visor:"#ff5c5c",
   personality:{label:"Brutal",aggression:1.3,heal:0.3,accuracy:0.6,strafe:0.6,weaponPref:["heavy","rocket","shotgun"]},
   look:{character:"mutante",skin:"base",bodyType:"m",primary:"#7b3fd4",detail:"#3b1470",visor:"#ff5c5c",lights:"#ff8a5c",helmet:"sem",antenna:"sem",backpack:"tanque",shoulders:"espinhos",gloves:"escuras",boots:"altas",belt:"utilitario",emblem:"raio",pattern:"raios",trailColor:"#b26bff",trailShape:"chama",weaponColor:"#7b3fd4",weaponPattern:"neon"}},
  {name:"Vera",   type:"human", body:"#e8ecf2",accent:"#c1272d",visor:"#ff3b3b",
   personality:{label:"Calculista",aggression:0.9,heal:0.55,accuracy:0.95,strafe:1.1,weaponPref:["rail","sniper","energy"]},
   look:{character:"ciborgue",skin:"valquiria-cibernetica",bodyType:"f",primary:"#8f1d3a",detail:"#d9a41e",visor:"#ff5c7a",lights:"#ffd7e0",helmet:"aberto",antenna:"curta",backpack:"asa",shoulders:"grandes",gloves:"claras",boots:"altas",belt:"padrao",emblem:"asa",pattern:"carbono",trailColor:"#ff5c5c",trailShape:"faiscas",weaponColor:"#e8323e",weaponPattern:"carbono"}},
  {name:"Sombra", type:"human", body:"#3b2a6e",accent:"#17102e",visor:"#c4b5fd",
   personality:{label:"Furtiva",aggression:1.15,heal:0.45,accuracy:0.88,strafe:1.8,weaponPref:["smg","energy","plasma"]},
   look:{character:"ninja",skin:"cacadora-lunar",bodyType:"f",primary:"#4c3a8f",detail:"#1e1640",visor:"#c4b5fd",lights:"#e9d5ff",helmet:"fechado",antenna:"sem",backpack:"asa",shoulders:"sem",gloves:"escuras",boots:"leves",belt:"padrao",emblem:"estrela",pattern:"sem",trailColor:"#7c3aed",trailShape:"aneis",weaponColor:"#7c3aed",weaponPattern:"neon"}},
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
    cooldown:0,reloadT:0,muzzle:0,hurtFlash:0,deadT:0,recoilT:0,slowT:0,
    aiTarget:null,shootAnimT:0,spawnAnimT:0,aimPitch:0,flinchT:0,shieldRegenT:0,spawnProtectT:0,reloadDur:0,pickupAnimT:0,shieldAnimT:0,healAnimT:0,shieldHitT:0,landT:0,swapAnimT:0,coyoteT:0,jumpBufferT:0,wasGround:false,
    crouchAmt:0,crouchWantT:0,takeoffT:0,hurtDir:1,deathDir:1,
    ai:{target:null,thinkT:rand(0,0.3),moveDir:0,wantJump:false,strafe:1,strafeT:0,goal:null,
      skill:def.personality?def.personality.accuracy:0.82,stuckT:0,lastX:0,
      reactT:rand(0.3,0.7),burstT:rand(0.4,0.9),pauseT:rand(0,0.35),retargetT:rand(0.5,1.4),
      aimErr:0,aimErr0:0,aimErrTarget:null,leadFactor:1,losT:0,wasLos:false,extSkillMul:1,_skillWritten:null},
    dashCd:0,dashT:0,dashDir:1,meleeCd:0,meleeT:0,meleeDur:0.46,abilityCd:0,abilityT:0,
    swordModel:def.isPlayer?look.sword:(SWORD_IDS.includes(def.swordModel)?def.swordModel:null),
    autoSword:def.isPlayer?settings.autoSword:null,
    invisibleT:0,armorT:0,streak:0,bestStreak:0,buffs:{},vehicleId:null,turretId:null,
    isBoss:false,bossKind:null,bossPhase:1,featureScale:1,remote:false,remoteInput:null,
    eventSlowT:0,iceStandT:0,iceCdT:0,iceDipT:0,
  };
}


// ---------------------------------------------------------------- personagens v0.8
// Reconstrução completa dos personagens: rig articulado desenhado em código
// (Canvas 2D), sem atlas/quadros recortados e sem assets externos. Cada
// lutador é um soldado/combatente sci-fi de perfil, anatomia estilizada
// proporcional (cabeça ~1/7 da altura), com partes independentes — cabeça,
// tronco, braços com IK até as empunhaduras, pernas com IK e pés plantados
// pela fase do deslocamento — animadas por estado (idle/run/jump/fall/land/
// crouch/shoot/reload/hurt/death). Mira 360°: tronco, cabeça e braços
// acompanham, as mãos ficam nas empunhaduras e o projétil nasce na ponta
// real do cano (fighterGunPose usa exatamente estes pontos).
// Espaço local do lutador: origem no centro da hitbox (36x64), sola dos pés
// em y=31, topo da cabeça em y≈-41 (altura visual ~72, escala 1.09).
const CHAR_SOLE_Y=31, CHAR_ANKLE_Y=27.6, CHAR_HEAD_TOP=-41.3;
function characterOf(f){
  const id=f&&(f.look&&f.look.character||f.character);
  return CHARACTER_IDS.includes(id)?id:"humano";
}
function skinOf(f){
  const id=f&&(f.look&&f.look.skin||f.skin);
  return SKIN_IDS.includes(id)&&SKIN_DEFS[id].character===characterOf(f)?id:"base";
}
// ---- cores (com cache: nada de recalcular por frame) ----
const _shadeCache=new Map();
function _rgb(hex){
  const n=parseInt(String(hex).slice(1),16);
  return [(n>>16)&255,(n>>8)&255,n&255];
}
function shade(hex,f){
  const key=hex+"|"+f;
  let v=_shadeCache.get(key);
  if(v)return v;
  const c=_rgb(hex).map(x=>clamp(Math.round(x*f),0,255));
  v="rgb("+c[0]+","+c[1]+","+c[2]+")";
  if(_shadeCache.size>600)_shadeCache.clear();
  _shadeCache.set(key,v);
  return v;
}
function mixc(a,b,t){
  const key=a+"|"+b+"|"+t;
  let v=_shadeCache.get(key);
  if(v)return v;
  const ca=_rgb(a),cb=_rgb(b);
  const c=ca.map((x,i)=>clamp(Math.round(x+(cb[i]-x)*t),0,255));
  v="rgb("+c[0]+","+c[1]+","+c[2]+")";
  if(_shadeCache.size>600)_shadeCache.clear();
  _shadeCache.set(key,v);
  return v;
}
// ---- legibilidade dos mapas (frente B pós-v0.9.3) ----
// Só desenho, zero colisão/layout/gameplay: fundo mais escuro e
// dessaturado com véu suave (desfoque leve simulado sem ctx.filter, que
// custaria fill-rate no celular) e parallax mais lento que o mundo;
// plataformas sólidas e escuras com borda superior clara; neon forte só
// em itens, armadilhas, portas e eventos; rótulos menores e únicos.
// A identidade roxo/ciano/laranja e o Cruzador Aurora aprovado ficam:
// o véu cobre só o fundo (céu/planeta/silhuetas/letreiros), nunca a nave.
const MAP_READABILITY={
  bgDesat:0.45,          // dessaturação do céu/planeta/estruturas
  bgDark:0.62,           // escurecimento do fundo (multiplicador)
  nebAlpha:0.42,         // nebulosas bem mais discretas
  veil:0.30,             // véu escuro suave sobre o fundo
  platDesat:0.22,platDark:0.80, // corpo sólido e escuro da plataforma
  edgeLightMix:0.80,     // borda superior: acento clareado p/ quase branco
  accentMutedDesat:0.55,accentMutedDark:0.72, // neon decorativo contido
  labelScale:0.78,       // rótulos do mundo menores
  // mapas claros (deserto/gelo) escurecem mais p/ o mesmo contraste
  perMap:{deserto:{bgDark:0.48,veil:0.38},gelo:{bgDark:0.55,veil:0.34},
    cidade:{bgDark:0.66,veil:0.28},neon:{bgDark:0.58,veil:0.34}},
};
function muteColor(hex,desat,dark){
  const key="mute|"+hex+"|"+desat+"|"+dark;
  let v=_shadeCache.get(key);
  if(v)return v;
  const c=_rgb(hex);
  const gray=0.299*c[0]+0.587*c[1]+0.114*c[2];
  const out=c.map(x=>clamp(Math.round((x+(gray-x)*desat)*dark),0,255));
  v="rgb("+out[0]+","+out[1]+","+out[2]+")";
  if(_shadeCache.size>600)_shadeCache.clear();
  _shadeCache.set(key,v);
  return v;
}
function muteRgba(rgba,alphaMul,desat,dark){
  const m=/rgba?\(([^)]+)\)/.exec(String(rgba));
  if(!m)return rgba;
  const p=m[1].split(",").map(Number);
  const gray=0.299*p[0]+0.587*p[1]+0.114*p[2];
  const c=p.slice(0,3).map(x=>clamp(Math.round((x+(gray-x)*(desat||0))*(dark==null?1:dark)),0,255));
  const a=(p.length>3?p[3]:1)*alphaMul;
  return "rgba("+c[0]+","+c[1]+","+c[2]+","+a.toFixed(3)+")";
}
const _readabilityCache=new Map();
function readabilityFor(map){
  const cached=_readabilityCache.get(map.id);
  if(cached)return cached;
  const th=map.theme,over=MAP_READABILITY.perMap[map.id]||{};
  const bgDark=over.bgDark==null?MAP_READABILITY.bgDark:over.bgDark;
  const veil=over.veil==null?MAP_READABILITY.veil:over.veil;
  const rt={
    bgDark,veil,
    sky:th.sky.map(c=>muteColor(c,MAP_READABILITY.bgDesat,bgDark)),
    neb:th.neb.map(c=>muteRgba(c,MAP_READABILITY.nebAlpha,MAP_READABILITY.bgDesat,bgDark)),
    planet:th.planet.map(c=>muteColor(c,MAP_READABILITY.bgDesat,bgDark*1.08)),
    plat:th.plat.map(c=>muteColor(c,MAP_READABILITY.platDesat,MAP_READABILITY.platDark)),
    accent:th.accent, // neon vivo reservado (itens/armadilhas/portas/eventos)
    accentMuted:muteColor(th.accent,MAP_READABILITY.accentMutedDesat,MAP_READABILITY.accentMutedDark),
    edge:mixc(th.accent,"#ffffff",MAP_READABILITY.edgeLightMix),
  };
  _readabilityCache.set(map.id,rt);
  return rt;
}
// Identidade visual de cada personagem do elenco (mesma anatomia/escala;
// mudam pele/cabelo/uniforme/equipamento/silhueta). Só o robô é mecânico;
// ciborgue é majoritariamente humano; alienígena/zumbi/mutante são
// orgânicos mas soldados; ninja é tecido.
const CHAR_DESIGN={
  humano:    {skin:"#d99a68",hair:"#2a1c12",cloth:"#39415a",pants:"#2e3448",boot:"#4a3220",build:1.0, kind:"human"},
  humana:    {skin:"#e2aa7c",hair:"#503016",cloth:"#37456b",pants:"#2c3350",boot:"#3c2a1e",build:0.92,kind:"human",ponytail:true,female:true},
  alienigena:{skin:"#6fbf4a",hair:"#2e6b1e",cloth:"#3d2a63",pants:"#33255c",boot:"#243018",build:0.94,kind:"alien"},
  robo:      {skin:"#c9d4e2",hair:"#8a97a8",cloth:"#5d7186",pants:"#46586c",boot:"#2c3644",build:1.05,kind:"robot"},
  zumbi:     {skin:"#9aa06b",hair:"#3a3325",cloth:"#6b5a43",pants:"#4c4234",boot:"#33291d",build:0.97,kind:"zombie",hunch:0.20},
  mutante:   {skin:"#7c4dbb",hair:"#3b1470",cloth:"#3b245e",pants:"#2e1d4a",boot:"#241636",build:1.14,kind:"mutant",hunch:0.08},
  ciborgue:  {skin:"#e0aa80",hair:"#e8ecf2",cloth:"#3a3f4a",pants:"#2c3038",boot:"#22262e",build:0.96,kind:"cyborg",ponytail:true},
  ninja:     {skin:"#d99a68",hair:"#17102e",cloth:"#33255c",pants:"#2a1f52",boot:"#1c1436",build:0.93,kind:"ninja",hunch:0.05},
};
const _paletteCache=makeLru(160,0);
const LOOK_KEY_FIELDS=["gender","character","skin","bodyType","primary","detail",
  "visor","lights","helmet","antenna","backpack","shoulders","gloves","boots",
  "belt","emblem","pattern","weaponColor","weaponPattern","sword"];
function lookKey(look){
  if(!look)return "none";
  let k="";
  for(const f of LOOK_KEY_FIELDS)k+=(look[f]==null?"":look[f])+"|";
  return k;
}
function charPalette(f){
  const look=f.look||DEFAULT_CUSTOM;
  const cacheKey=lookKey(look)+"#"+characterOf(f)+"#"+skinOf(f);
  const cachedPal=_paletteCache.get(cacheKey);
  if(cachedPal)return cachedPal;
  const character=characterOf(f), skin=skinOf(f);
  const skinDef=skin!=="base"?SKIN_DEFS[skin]:null;
  const d=CHAR_DESIGN[character];
  const armor=skin!=="base"?SKIN_DEFS[skin].color:look.primary; // skin recolore o uniforme
  const accent=look.detail;
  // Luva padrão: tecido tático escuro só tingido pelo detalhe — nunca uma
  // bola saturada da cor de destaque (o laranja padrão lia como esfera).
  const glove=look.gloves==="claras"?"#c7cfdd":look.gloves==="escuras"?"#14141f":mixc("#2e3444",accent,0.30);
  const gloveDark=look.gloves==="claras"?"#8d99ad":look.gloves==="escuras"?"#05060a":mixc("#171b24",accent,0.22);
  const gloveLight=look.gloves==="claras"?"#eef2f8":look.gloves==="escuras"?"#343845":mixc("#596274",accent,0.30);
  const pal={look,character,skin,skinDef,design:d,kind:d.kind,
    build:skinDef&&skinDef.build?skinDef.build:d.build,
    armor,armorDark:shade(armor,0.62),armorLight:shade(armor,1.14),
    accent,accentDark:shade(accent,0.66),
    visor:look.visor,lights:look.lights,
    skinTone:(skinDef&&skinDef.skinTone)||d.skin,
    skinDark:shade((skinDef&&skinDef.skinTone)||d.skin,0.74),
    skinLight:shade((skinDef&&skinDef.skinTone)||d.skin,1.13),
    hair:(skinDef&&skinDef.hair)||d.hair,
    hairDark:shade((skinDef&&skinDef.hair)||d.hair,0.7),
    hairStyle:skinDef?skinDef.hairStyle||null:null,
    motif:skinDef?skinDef.motif||null:null,
    cloth:(skinDef&&skinDef.cloth)||d.cloth,
    clothDark:shade((skinDef&&skinDef.cloth)||d.cloth,0.68),
    clothLight:shade((skinDef&&skinDef.cloth)||d.cloth,1.22),
    pants:mixc((skinDef&&skinDef.pants)||d.pants,accent,0.14),
    pantsDark:shade((skinDef&&skinDef.pants)||d.pants,0.66),
    boot:look.boots==="leves"&&!(skinDef&&skinDef.female)?"#7d8aa0":((skinDef&&skinDef.boot)||d.boot),
    bootDark:shade((skinDef&&skinDef.boot)||d.boot,0.62),
    glove,gloveDark,gloveLight,
    metal:"#aebdd2",metalDark:"#5d7186",bone:"#e8e0cc"};
  _paletteCache.set(cacheKey,pal,0);
  return pal;
}
// IK de dois ossos: devolve o cotovelo/joelho entre a e alvo, dobrando
// para o lado do vetor pole (joelho para frente, cotovelo para baixo/trás).
function ikJoint(ax,ay,tx,ty,l1,l2,poleX,poleY){
  let dx=tx-ax,dy=ty-ay;
  let d=Math.hypot(dx,dy);
  const maxD=l1+l2-0.01;
  if(d>maxD){dx*=maxD/d;dy*=maxD/d;d=maxD;tx=ax+dx;ty=ay+dy;}
  if(d<0.001){dx=0.001;d=0.001;}
  const a=(l1*l1-l2*l2+d*d)/(2*d);
  const h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const ux=dx/d,uy=dy/d;
  // perpendicular escolhida pelo lado do pole
  let px=-uy,py=ux;
  if(px*poleX+py*poleY<0){px=-px;py=-py;}
  return [ax+ux*a+px*h,ay+uy*a+py*h];
}
const _smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Estado de animação atual (testável sem desenho).
function fighterAnimState(f){
  const speed=Math.abs(f.vx||0);
  const shooting=(f.shootAnimT||0)>0||(f.recoilT||0)>40;
  const reloading=(f.reloadT||0)>0;
  const hurt=(f.flinchT||0)>0;
  const crouching=(f.crouchAmt||0)>0.45;
  let state;
  if(!f.alive)state="death";
  else if(hurt)state="hurt";
  else if(!f.onGround)state=(f.vy||0)<-140?"jump":"fall";
  else if((f.landT||0)>0.05)state="land";
  else if(crouching)state="crouch";
  else if(speed>40)state="run";
  else if(shooting)state="shoot";
  else if(reloading)state="reload";
  else state="idle";
  return {state,shooting,reloading,hurt,crouching,
    running:!!f.alive&&!!f.onGround&&speed>40,
    airborne:!!f.alive&&!f.onGround,
    thruster:!!f.alive&&!f.onGround&&f.jumps===2&&(f.vy||0)<170};
}
// Pose completa do rig no espaço local. Função pura dos campos do lutador
// (velocidade, mira, timers) — desenho, cano, aura e testes usam a mesma.
function fighterRigPose(f){
  const dir=f.facing||1;
  const vx=f.vx||0,vy=f.vy||0,speed=Math.abs(vx);
  const moveDir=speed>30?Math.sign(vx):dir;
  const anim=fighterAnimState(f);
  const time=state.time+(f.idx||0)*1.37;
  const breath=Math.sin(time*2.1);
  const crouch=clamp(f.crouchAmt||0,0,1);
  const land=(f.landT||0)>0?Math.sin(clamp(f.landT/0.18,0,1)*Math.PI):0;
  const takeoff=(f.takeoffT||0)>0?Math.sin(clamp((0.2-f.takeoffT)/0.2,0,1)*Math.PI):0;
  const hurt=(f.flinchT||0)>0?Math.sin(clamp(f.flinchT/0.18,0,1)*Math.PI):0;
  const hurtDir=f.hurtDir||dir;
  const recoil=clamp((f.recoilT||0)/130,0,1);
  const run=f.alive&&f.onGround&&speed>40;
  const air=f.alive&&!f.onGround;
  const phase=f.runPhase||0;
  const design=CHAR_DESIGN[characterOf(f)];
  // ---- quadril ----
  let hipX=dir*0.8,hipY=-5.6;
  if(run){hipY=-4.4+1.3*Math.cos(2*phase);hipX+=Math.sin(phase)*1.1;}
  else if(air){hipY=-6.4;}
  else{hipY+=breath*0.55;hipX+=Math.sin(time*0.7)*0.7;}
  hipY+=crouch*8.6+land*6.0-takeoff*1.6;
  hipX+=hurtDir*hurt*2.2-crouch*dir*1.2;
  // ---- tronco / cabeça (inclinação segue mira, corrida, agachar, dano) ----
  const aimPitch=clamp(f.aimPitch||0,-1.15,1.15);
  let lean=0.09+(design.hunch||0)+breath*0.015;
  if(run)lean+=0.10+0.12*clamp(speed/330,0,1);
  if(air)lean+=vy<-140?0.13:-0.03;
  lean+=aimPitch*0.34*(1-crouch*0.55);
  lean+=crouch*0.27+land*0.22-takeoff*0.06;
  lean+=hurtDir*dir*hurt*0.20-recoil*0.045; // tronco estala para longe do tiro
  const spineLen=20.6*(1-crouch*0.06-land*0.04);
  const shoulderC=[hipX+dir*Math.sin(lean)*spineLen,hipY-Math.cos(lean)*spineLen];
  const headLean=lean*0.5;
  const headC=[shoulderC[0]+dir*Math.sin(headLean)*8.4+dir*0.9,
               shoulderC[1]-Math.cos(headLean)*8.4];
  const headPitch=clamp(aimPitch,-1.2,1.2)*0.62-lean*0.30+hurt*0.10;
  const shoulderBack=[shoulderC[0]-dir*3.1,shoulderC[1]+0.8];
  const shoulderFront=[shoulderC[0]+dir*2.7,shoulderC[1]+0.5];
  // ---- pés (tornozelos) por estado ----
  const feet=[null,null],footPitch=[0,0];
  if(run){
    const amp=runAmp(speed);
    for(let i=0;i<2;i++){
      const ph=phase+i*Math.PI;
      const s=Math.sin(ph),c=Math.cos(ph);
      // alcance maior atrás (toe-off) que na frente (touchdown), como
      // num sprint de verdade; a derivada no pé plantado casa com
      // RUN_STRIDE para não deslizar
      const reach=(s*moveDir>=0?13.5:17.5)*amp; // frente/trás em relação ao deslocamento
      let lift=c>0?Math.pow(c,1.25)*9.5*amp:0;
      if(s<-0.68)lift+=(-s-0.68)*9; // calcanhar sobe ao sair do chão
      feet[i]=[s*reach,CHAR_ANKLE_Y-lift];
      footPitch[i]=moveDir*(lift>1.2?0.38:-0.40*s+0.08);
    }
  }else if(air){
    const t=_smooth(-260,340,vy); // 0 subindo -> 1 caindo (prepara pouso)
    const trail=clamp(-vx*0.010,-4.5,4.5);
    let a=[dir*-10+trail,24],b=[dir*9.5+trail,15.5];       // elevação: joelho da frente alto
    let a2=[dir*-8+trail,25.5],b2=[dir*10+trail,23];       // queda: pernas prontas p/ pousar
    if(anim.thruster){a=[dir*-4.5,28];b=[dir*3,26];a2=a;b2=b;}
    feet[0]=[lerp(a[0],a2[0],t),lerp(a[1],a2[1],t)];
    feet[1]=[lerp(b[0],b2[0],t),lerp(b[1],b2[1],t)];
    footPitch[0]=dir*0.55;footPitch[1]=dir*(0.15+0.35*t);
  }else{
    const spread=1+crouch*0.42+land*0.3;
    feet[0]=[dir*-6.8*spread,CHAR_ANKLE_Y-crouch*1.1];
    feet[1]=[dir*7.4*spread,CHAR_ANKLE_Y];
    footPitch[0]=dir*(0.06+crouch*0.62); // calcanhar de trás levanta no agachamento
    footPitch[1]=dir*0.03;
  }
  const hips=[[hipX-dir*2.7,hipY+0.6],[hipX+dir*2.7,hipY+0.6]];
  const knees=[0,1].map(i=>ikJoint(hips[i][0],hips[i][1],feet[i][0],feet[i][1],
    17.5,17.5,moveDir*16,4));
  // ---- arma e mãos (empunhaduras reais) ----
  const ax=Math.cos(f.aim||0),ay=Math.sin(f.aim||0);
  const gunYAxis=ax>=0?[-ay,ax]:[ay,-ax]; // lado de baixo do desenho da arma
  const pickupRaise=(f.pickupAnimT||0)>0?Math.sin(clamp(1-f.pickupAnimT/0.55,0,1)*Math.PI)*7:0;
  const swapDip=(f.swapAnimT||0)>0?Math.sin(clamp(f.swapAnimT/0.22,0,1)*Math.PI)*5:0;
  // privado.10: a arma é posicionada pela empunhadura do modelo — a mão
  // de trás fica a ~9px do ombro na direção da mira e as duas mãos caem
  // exatamente no cabo e no guarda-mão/bomba/alça desenhados (antes a
  // posição era genérica e as mãos flutuavam fora da arma).
  const grips=weaponGrips(f.weapon);
  const gunScale=typeof FIGHTER_GUN_SCALE!=="undefined"?FIGHTER_GUN_SCALE:0.68;
  const gripAhead=clamp(9-3-grips.back[0]*gunScale,5,12.5);
  let grip=[shoulderC[0]+ax*(gripAhead-recoil*3.0),
            shoulderC[1]+3.2+ay*(gripAhead-recoil*3.0)-pickupRaise+swapDip+hurt*1.6];
  let gunAngle=f.aim||0;
  const rp=typeof reloadProgress==="function"?reloadProgress(f):0;
  if((f.reloadT||0)>0)gunAngle+=Math.sin(rp*Math.PI)*0.5*(ax>=0?1:-1);
  // Ponto local do desenho da arma -> rig: origem 3px à frente do grip,
  // escala da arma na mão e achatamento vertical 0,94 do desenho, com o
  // lado de baixo seguindo o flip quando mira para a esquerda.
  const gax=Math.cos(gunAngle),gay=Math.sin(gunAngle);
  const gunDown=gax>=0?[-gay,gax]:[gay,-gax];
  const gunOrigin=[grip[0]+gax*3,grip[1]+gay*3];
  const gunPoint=p=>[gunOrigin[0]+gax*p[0]*gunScale+gunDown[0]*p[1]*gunScale*0.94,
                     gunOrigin[1]+gay*p[0]*gunScale+gunDown[1]*p[1]*gunScale*0.94];
  let handBack=gunPoint(grips.back);
  let handFront=gunPoint(grips.front);
  if((f.reloadT||0)>0){
    // mão da frente sai do apoio, busca o carregador daquela arma e volta
    const amt=Math.sin(clamp(rp,0,1)*Math.PI);
    const mag=gunPoint(grips.mag);
    handFront=[lerp(handFront[0],mag[0],amt),lerp(handFront[1],mag[1],amt)];
  }
  // ---- espada sacada (v0.9): mão da frente saca das costas, corta
  // em arco amplo e guarda; a arma de fogo baixa na outra mão e volta.
  let sword=null;
  if(f.alive&&(f.meleeT||0)>0){
    const model=swordModelFor(f); // null = bot, espada atual
    const dur=f.meleeDur||(model?0.55:0.46);
    const rawProg=clamp(1-(f.meleeT||0)/dur,0,1);
    // Animação corrigida (coleção chunky): antecipação 0-.40, corte
    // rápido .40-.52, hit-stop .52-.595 (~41ms em 0,55s), follow-through
    // .595-.78 e guarda suave .78-1. A lâmina é RÍGIDA (blade=1, sem
    // crescer/encolher/deformar); a mão fica no cabo o tempo todo.
    // Bot mantém o tempo/coreografia atuais.
    const prog=!model?rawProg:
      rawProg<0.40? rawProg/0.40*0.42 :
      rawProg<0.52? 0.42+(rawProg-0.40)/0.12*0.22 :
      rawProg<0.595? 0.64 :
      rawProg<0.78? 0.64+(rawProg-0.595)/0.185*0.18 :
      0.82+(rawProg-0.78)/0.22*0.18;
    // [tempo, mão x (rel. ombro, p/ frente), mão y, ângulo rel., lâmina fora]
    const BOT_SWORD_KEYS=[
      [0.00,-12.5,17.5,-2.55,0.10],
      [0.16,-9.0,-7.5,-2.05,0.72],
      [0.34,0.5,-17.5,-1.62,1.00],
      [0.58,22.5,-1.5,0.28,1.00],
      [0.76,18.5,15.5,0.88,1.00],
      [1.00,-10.5,18.0,2.45,0.08],
    ];
    const SWORD_KEYS={
      "basica-aurora":[ // Básica: saque das costas e diagonal limpa
        [0.00,-12.5,17.5,-2.65,0.05],[0.20,-9.0,-7.0,-2.30,0.62],
        [0.40,0.0,-19.0,-1.85,1.00],[0.52,13.0,-12.0,-0.85,1.00],
        [0.64,24.0,5.0,0.45,1.00],[0.80,18.0,16.0,0.95,1.00],
        [1.00,-10.5,18.0,2.45,0.06]],
      "longa-vetor":[ // Longa: preparação lateral e horizontal rápida
        [0.00,-13.0,16.0,-2.95,0.05],[0.24,-14.0,5.0,-3.05,0.55],
        [0.42,-8.0,2.0,-2.85,1.00],[0.52,8.0,0.0,-1.15,1.00],
        [0.62,26.0,2.0,0.08,1.00],[0.76,22.0,-3.0,-0.18,1.00],
        [0.90,4.0,7.0,1.65,0.75],[1.00,-10.5,18.0,2.45,0.06]],
      "pesada-cruzador":[ // Pesada: levanta com peso e desce
        [0.00,-12.5,18.0,-2.55,0.08],[0.24,-8.0,-8.0,-2.28,0.78],
        [0.44,-1.0,-23.0,-2.00,1.00],[0.55,10.0,-16.0,-1.22,1.00],
        [0.68,23.0,10.0,0.82,1.00],[0.82,18.0,19.0,1.15,1.00],
        [1.00,-10.5,18.5,2.45,0.08]],
      "dupla-ion":[ // Dupla: mão da frente desce; segunda lâmina sobe em X
        [0.00,-12.5,17.5,-2.65,0.05],[0.22,-9.0,-8.0,-2.25,0.70],
        [0.42,0.0,-20.0,-1.90,1.00],[0.54,14.0,-10.0,-0.78,1.00],
        [0.64,24.0,8.0,0.58,1.00],[0.80,17.0,16.0,1.00,1.00],
        [1.00,-10.5,18.0,2.45,0.06]],
      "magica-vazio":[ // Mágica: arco amplo com pausa de runas
        [0.00,-12.5,17.5,-2.70,0.05],[0.22,-9.0,-10.0,-2.38,0.72],
        [0.42,-2.0,-22.0,-2.02,1.00],[0.54,12.0,-15.0,-0.92,1.00],
        [0.66,25.0,3.0,0.42,1.00],[0.82,17.0,15.0,1.05,1.00],
        [1.00,-10.5,18.0,2.45,0.06]],
      "elemental-solar":[ // Elemental: varredura ígnea ascendente
        [0.00,-12.5,18.0,-2.55,0.06],[0.20,-8.0,10.0,-1.85,0.62],
        [0.40,2.0,15.0,-0.78,1.00],[0.54,17.0,7.0,0.05,1.00],
        [0.66,24.0,-9.0,-0.78,1.00],[0.82,15.0,-18.0,-1.62,1.00],
        [1.00,-10.5,18.0,2.40,0.06]],
      "tatica-rubi":[ // Tática: saque curto, corte preciso e retorno rápido
        [0.00,-12.5,17.0,-2.80,0.06],[0.20,-10.0,4.0,-2.90,0.72],
        [0.40,-4.0,-4.0,-2.35,1.00],[0.52,12.0,-3.0,-0.55,1.00],
        [0.62,25.0,3.0,0.16,1.00],[0.74,18.0,7.0,0.48,1.00],
        [0.88,2.0,10.0,1.90,0.70],[1.00,-10.5,18.0,2.45,0.06]],
      "venenosa-prisma":[ // Venenosa: horizontal serrilhada com respingo
        [0.00,-12.5,17.5,-2.70,0.06],[0.22,-10.0,-2.0,-2.75,0.68],
        [0.42,-5.0,-8.0,-2.20,1.00],[0.54,12.0,-5.0,-0.65,1.00],
        [0.65,25.0,5.0,0.30,1.00],[0.80,18.0,13.0,0.82,1.00],
        [1.00,-10.5,18.0,2.45,0.06]],
      "gigante-tita":[ // Gigante: levantamento lento e impacto no chão
        [0.00,-12.5,18.5,-2.45,0.08],[0.26,-8.0,-10.0,-2.22,0.82],
        [0.46,-1.0,-25.0,-1.96,1.00],[0.57,10.0,-17.0,-1.18,1.00],
        [0.70,22.0,13.0,0.92,1.00],[0.84,17.0,20.0,1.22,1.00],
        [1.00,-10.5,18.5,2.45,0.08]],
      "lendaria-aurora-prime":[ // Lendária: arco heroico amplo e luminoso
        [0.00,-12.5,17.5,-2.68,0.05],[0.20,-9.0,-11.0,-2.40,0.70],
        [0.40,-2.0,-23.0,-2.02,1.00],[0.53,13.0,-15.0,-0.88,1.00],
        [0.66,26.0,4.0,0.48,1.00],[0.82,18.0,16.0,1.02,1.00],
        [1.00,-10.5,18.0,2.45,0.06]],
      "foice-sombria":[ // Foice sombria: nasce baixa e puxa para cima
        [0.00,-12.0,19.0,-2.30,0.08],[0.20,-7.0,12.0,-1.55,0.58],
        [0.40,4.0,15.0,-0.55,0.95],[0.54,18.0,8.0,0.18,1.00],
        [0.67,24.0,-8.0,-0.72,1.00],[0.82,15.0,-17.0,-1.58,1.00],
        [1.00,-10.5,18.0,2.35,0.06]],
      "foice-lunar":[ // Foice lunar: giro elegante completo
        [0.00,-12.0,18.5,-2.40,0.08],[0.18,-8.0,8.0,-1.80,0.62],
        [0.38,2.0,13.0,-0.85,0.96],[0.52,17.0,6.0,0.08,1.00],
        [0.65,24.0,-5.0,-0.68,1.00],[0.80,14.0,-14.0,-2.05,1.00],
        [0.91,2.0,-5.0,2.65,0.82],[1.00,-10.5,18.0,2.40,0.06]],
    };
    const keys=model?SWORD_KEYS[model]:BOT_SWORD_KEYS;
    let a=keys[0],b=keys[keys.length-1];
    for(let i=0;i<keys.length-1;i++)if(prog>=keys[i][0]&&prog<=keys[i+1][0]){a=keys[i];b=keys[i+1];break;}
    const raw=clamp((prog-a[0])/Math.max(0.0001,b[0]-a[0]),0,1);
    // o corte acelera; saque/guarda são suaves
    const tt=model
      ?((a[0]>=0.36&&b[0]<=0.66)?Math.pow(raw,1.7):raw*raw*(3-2*raw))
      :((a[0]>=0.34&&b[0]<=0.58)?raw*raw*(3-2*raw)*(0.72+0.28*raw):raw*raw*(3-2*raw));
    const relAngle=lerp(a[3],b[3],tt);
    const hand=[shoulderC[0]+dir*lerp(a[1],b[1],tt),shoulderC[1]+lerp(a[2],b[2],tt)];
    sword={progress:prog,rawProgress:rawProg,model,hand,relAngle,
      angle:dir>0?relAngle:Math.PI-relAngle,
      blade:model?1:clamp(lerp(a[4],b[4],tt),0,1),
      phase:model
        ?(rawProg<0.40?"preparando":rawProg<0.595?"cortando":rawProg<0.78?"terminando":"guardando")
        :(prog<0.20?"sacando":prog<0.40?"preparando":prog<0.64?"cortando":prog<0.84?"terminando":"guardando"),
      alpha:prog>0.90?clamp((1-prog)/0.10,0,1):1};
    handFront=hand;
    handBack=[shoulderC[0]-dir*6.5,shoulderC[1]+17.5];
    grip=[handBack[0]+dir*2.5,handBack[1]+1.5];
    gunAngle=dir>0?0.58:Math.PI-0.58;
    if(model==="dupla-ion"){
      // Dupla Íon: exatamente 2 lâminas cruzando em X; a pistola fica
      // guardada (sem desenho de arma de fogo) e a mão de trás segura
      // o cabo da segunda lâmina.
      const p2=clamp((prog-0.34)/0.34,0,1), e2=p2*p2*(3-2*p2);
      const rel2=lerp(0.68,-0.62,e2);
      handBack=[shoulderC[0]+dir*lerp(-3,20,e2),shoulderC[1]+lerp(18,-12,e2)];
      sword.second={hand:handBack,relAngle:rel2,angle:dir>0?rel2:Math.PI-rel2,
        blade:1,alpha:sword.alpha,phase:sword.phase,progress:prog,rawProgress:rawProg,model};
      grip=handBack;gunAngle=sword.second.angle;
    }
  }
  let turretPose=false;
  if(f.alive&&f.turretId){
    turretPose=true;sword=null;
    // sentado no assento: quadril apoiado, joelhos dobrados para a frente,
    // pés no apoio e as duas mãos nas alavancas da torreta (sem arma pessoal)
    hipX=dir*-1.5;hipY=-1.5;
    hips[0]=[hipX-dir*2.7,hipY+0.6];hips[1]=[hipX+dir*2.7,hipY+0.6];
    feet[0]=[dir*19.5,25.6];feet[1]=[dir*27.5,23.8];
    footPitch[0]=dir*0.08;footPitch[1]=dir*0.05;
    knees[0]=[dir*23.5,10.5];knees[1]=[dir*29.5,8.6];
    handBack=[dir*15.0,-1.5];handFront=[dir*31.0,7.0];
    grip=handFront;gunAngle=f.aim||0;
  }
  const elbows=[
    ikJoint(shoulderBack[0],shoulderBack[1],handBack[0],handBack[1],12.5,11.5,-dir*7,13),
    ikJoint(shoulderFront[0],shoulderFront[1],handFront[0],handFront[1],12.5,11.5,-dir*7,13),
  ];
  // ---- morte: corpo tomba com física visual e assenta no chão ----
  let alpha=1,scaleMul=1,deathP=0;
  const pose={anim,state:anim.state,dir,moveDir,run,air,phase,breath,crouch,land,takeoff,
    hurt,recoil,lean,headPitch,hip:[hipX,hipY],hips,shoulderC,shoulderBack,shoulderFront,
    headC,feet,footPitch,knees,elbows,hands:[handBack,handFront],grip,gunAngle,gunYAxis,
    aimVec:[ax,ay],sword,turret:turretPose,handAngles:[sword&&sword.second?sword.second.angle:gunAngle,sword?sword.angle:gunAngle],bob:run?1.3*Math.cos(2*phase):-breath*0.55,alpha,scaleMul,deathP,
    chestExpand:1+breath*0.03+(run?0.02:0),
    sway:Math.sin(time*3.1)+(run?Math.sin(phase)*1.6:0)+clamp(-vx*0.006,-3,3)};
  if(!f.alive){
    const dt2=f.deadT||0;
    deathP=_smooth(0,0.55,dt2);
    const rot=(f.deathDir||dir)*deathP*1.42;
    const slide=clamp((f.vx||0)*0.10,-16,16)*deathP;
    const cos=Math.cos(rot),sin=Math.sin(rot);
    const pivot=[0,30];
    const tf=p=>{
      const dx=p[0]-pivot[0],dy=p[1]-pivot[1];
      return [pivot[0]+dx*cos-dy*sin+slide,pivot[1]+dx*sin+dy*cos];
    };
    // membros relaxam antes de tombar: mãos soltam a arma, pernas assentam
    pose.hands=[[lerp(handBack[0],dir*-6,deathP),lerp(handBack[1],26,deathP)],
                [lerp(handFront[0],dir*13,deathP),lerp(handFront[1],27,deathP)]];
    pose.feet=[[lerp(feet[0][0],dir*-9,deathP),lerp(feet[0][1],CHAR_ANKLE_Y,deathP)],
               [lerp(feet[1][0],dir*7,deathP),lerp(feet[1][1],CHAR_ANKLE_Y-1,deathP)]];
    pose.grip=[grip[0]+(f.deathDir||dir)*deathP*7,grip[1]+deathP*17];
    pose.gunAngle=lerp(gunAngle,(f.deathDir||dir)>0?0.12:Math.PI-0.12,deathP);
    for(const k of ["hip","shoulderC","shoulderBack","shoulderFront","headC","grip"])
      pose[k]=tf(pose[k]);
    for(const k of ["hips","feet","knees","elbows","hands"])
      pose[k]=pose[k].map(tf);
    pose.deathP=deathP;
    pose.alpha=1-clamp((dt2-0.85)/0.30,0,1)*0.92;
    pose.lean+=rot;
  }
  if((f.spawnAnimT||0)>0){const t=1-clamp(f.spawnAnimT/0.4,0,1);
    pose.alpha*=0.25+0.75*t;pose.scaleMul*=0.84+0.16*t;}
  return pose;
}
// Compatibilidade: pose de corrida usada por testes/ferramentas.
function fighterRunPose(f){
  const p=fighterRigPose(f);
  return {run:p.run,phase:p.phase,moveDir:p.moveDir,bootDir:p.run?p.moveDir:p.dir,
    bob:p.bob,hipY:p.hip[1],footY:CHAR_SOLE_Y,feet:p.feet,knees:p.knees};
}
// ---- primitivas de desenho ilustrado (formas preenchidas com sombra) ----
const OUTLINE="rgba(10,7,22,0.62)";
function pathPoly(c,pts,smooth){
  c.beginPath();
  if(!smooth||pts.length<3){
    pts.forEach((p,i)=>i===0?c.moveTo(p[0],p[1]):c.lineTo(p[0],p[1]));
  }else{
    const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
    let m=mid(pts[pts.length-1],pts[0]);
    c.moveTo(m[0],m[1]);
    for(let i=0;i<pts.length;i++){
      const p=pts[i],mm=mid(p,pts[(i+1)%pts.length]);
      c.quadraticCurveTo(p[0],p[1],mm[0],mm[1]);
    }
  }
  c.closePath();
}
function fillPoly(c,pts,fill,smooth,strokeW){
  pathPoly(c,pts,smooth);
  c.fillStyle=fill;c.fill();
  if(strokeW!==0){
    c.strokeStyle=OUTLINE;c.lineWidth=strokeW||1.05;c.lineJoin="round";c.stroke();
  }
}
// Membro afunilado com volume: contorno a partir dos três pontos da
// articulação, sombra na borda inferior e luz na superior. Nada de
// placas segmentadas nem juntas circulares nos orgânicos.
function drawLimb(c,a,b,d,w0,w1,w2,fill,dark,light,bulge,midBDW){
  const perp=(p,q)=>{
    let dx=q[0]-p[0],dy=q[1]-p[1];
    const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;
    return [-dy,dx];
  };
  const p0=perp(a,b),p1=perp(a,d),p2=perp(b,d);
  // lado "de baixo" (sombra) é o de maior y médio
  const sgn=(p0[1]+p2[1])>=0?1:-1;
  const midAB=[(a[0]+b[0])/2,(a[1]+b[1])/2],midBD=[(b[0]+d[0])/2,(b[1]+d[1])/2];
  const bw=(bulge||0);
  // largura no meio do segundo segmento: permite a panturrilha encher
  // logo abaixo do joelho e afunilar até o tornozelo (anatomia, não tubo)
  const halfBD=midBDW?midBDW/2:(w1+w2)/4;
  const top=[
    [a[0]-sgn*p0[0]*w0/2,a[1]-sgn*p0[1]*w0/2],
    [midAB[0]-sgn*p0[0]*(w0+w1)/4-Math.abs(p0[1])*0,midAB[1]-sgn*p0[1]*(w0+w1)/4-bw],
    [b[0]-sgn*p1[0]*w1/2,b[1]-sgn*p1[1]*w1/2],
    [midBD[0]-sgn*p2[0]*halfBD,midBD[1]-sgn*p2[1]*halfBD],
    [d[0]-sgn*p2[0]*w2/2,d[1]-sgn*p2[1]*w2/2],
  ];
  const bot=[
    [d[0]+sgn*p2[0]*w2/2,d[1]+sgn*p2[1]*w2/2],
    [midBD[0]+sgn*p2[0]*halfBD,midBD[1]+sgn*p2[1]*halfBD],
    [b[0]+sgn*p1[0]*w1/2,b[1]+sgn*p1[1]*w1/2],
    [midAB[0]+sgn*p0[0]*(w0+w1)/4,midAB[1]+sgn*p0[1]*(w0+w1)/4],
    [a[0]+sgn*p0[0]*w0/2,a[1]+sgn*p0[1]*w0/2],
  ];
  fillPoly(c,top.concat(bot),fill,true);
  // sombra ao longo da borda inferior
  const sh=[bot[4],bot[3],bot[2],bot[1],bot[0],
    [d[0]+sgn*p2[0]*w2*0.08,d[1]+sgn*p2[1]*w2*0.08],
    [b[0]+sgn*p1[0]*w1*0.10,b[1]+sgn*p1[1]*w1*0.10],
    [a[0]+sgn*p0[0]*w0*0.08,a[1]+sgn*p0[1]*w0*0.08]];
  pathPoly(c,sh,true);c.fillStyle=dark;c.globalAlpha*=0.55;c.fill();c.globalAlpha/=0.55;
  // fio de luz na borda superior
  c.strokeStyle=light;c.lineWidth=1.15;c.lineCap="round";c.globalAlpha*=0.8;
  c.beginPath();c.moveTo(top[0][0],top[0][1]);
  c.quadraticCurveTo(top[1][0],top[1][1],top[2][0],top[2][1]);
  c.quadraticCurveTo(top[3][0],top[3][1],top[4][0],top[4][1]);c.stroke();
  c.globalAlpha/=0.8;
}
function drawBoot(c,ankle,pitch,dir,pal,far,detail){
  const col=far?shade(pal.boot.startsWith("#")?pal.boot:"#555555",0.72):pal.boot;
  c.save();c.translate(ankle[0],ankle[1]);c.rotate(pitch);
  const altos=pal.look.boots==="altas",leves=pal.look.boots==="leves";
  // bota de perfil: cano, calcanhar, peito do pé e biqueira proporcional
  const pts=[[-dir*3.1,-4.0],[dir*2.3,-4.0],[dir*3.0,-0.8],[dir*6.7,0.7],
    [dir*7.3,2.7],[dir*6.6,3.6],[-dir*3.5,3.6],[-dir*3.9,1.0]];
  fillPoly(c,pts,col,true);
  c.fillStyle=pal.bootDark;
  c.fillRect(dir>0?-3.9:-7.3,2.7,11.2,1.35); // sola
  c.fillStyle=far?pal.accentDark:pal.accent;c.globalAlpha*=0.85;
  pathPoly(c,[[dir*4.4,0.1],[dir*6.7,0.7],[dir*7.3,2.7],[dir*4.6,3.0]],true);c.fill(); // biqueira
  c.globalAlpha/=0.85;
  if(detail&&!leves){ // cadarços
    c.strokeStyle="rgba(0,0,0,0.5)";c.lineWidth=0.75;
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(dir*(0.4+i*1.5),-3.6+i*1.15);
      c.lineTo(dir*(2.4+i*1.5),-2.9+i*1.15);c.stroke();
    }
  }
  if(altos){ // cano alto com proteção
    fillPoly(c,[[-dir*3.6,-9.5],[dir*2.8,-9.5],[dir*3.2,-4.2],[-dir*3.4,-4.2]],
      pal.armorDark,true);
    c.fillStyle=pal.accent;c.fillRect(dir>0?-3.6:-2.8,-9.5,6.4,1.6);
  }
  c.restore();
}
function drawLeg(c,f,pose,pal,i,detail){
  const far=i===0,dir=pose.dir;
  const hip=pose.hips[i],knee=pose.knees[i],ankle=pose.feet[i];
  const build=pal.build;
  const pants=far?pal.pantsDark:pal.pants;
  const pantsDark=shade(pal.pants,0.52),pantsLight=shade(pal.pants,1.3);
  const skin=far?pal.skinDark:pal.skinTone;
  // coxa cheia afunilando até o joelho, panturrilha enchendo logo abaixo
  // dele e afunilando até o tornozelo — perna de soldado, sem tubo fino
  // nem membro grosso demais
  drawLimb(c,hip,knee,ankle,7.9*build,5.6*build,4.2*build,pants,pantsDark,pantsLight,0.9,6.1*build);
  if(detail){ // bolso cargo + costura da calça
    const mx=(hip[0]+knee[0])/2,my=(hip[1]+knee[1])/2;
    c.save();c.translate(mx,my);
    c.rotate(Math.atan2(knee[1]-hip[1],knee[0]-hip[0])-Math.PI/2);
    c.fillStyle=far?pal.clothDark:pal.cloth;
    rr(c,-2.8,-3.4,5.6,6.4,1.2);c.fill();
    c.strokeStyle=OUTLINE;c.lineWidth=0.8;rr(c,-2.8,-3.4,5.6,6.4,1.2);c.stroke();
    c.fillStyle=pal.accent;c.fillRect(-2.8,-3.4,5.6,1.5);
    c.restore();
  }
  // Joelheira de tecido alongada no eixo da canela (proteção macia com
  // tiras e costura), nunca disco/junta circular segmentada.
  if(pal.kind==="ninja"||pal.kind==="zombie"){
    const shinAng=Math.atan2(ankle[1]-knee[1],ankle[0]-knee[0]);
    c.save();c.translate(knee[0],knee[1]);c.rotate(shinAng-Math.PI/2);c.scale(dir,1);
    c.strokeStyle=far?pal.clothDark:pal.cloth;c.lineCap="round";
    for(const off of[-2.6,0.4,3.2]){
      c.lineWidth=2.5;
      c.beginPath();c.moveTo(-2.7,off);c.quadraticCurveTo(0.6,off+0.9,3.0,off+0.4);c.stroke();
    }
    c.restore();
  }else if(pal.kind!=="alien"&&pal.kind!=="mutant"){
    const shinAng=Math.atan2(ankle[1]-knee[1],ankle[0]-knee[0]);
    const fabric=far?mixc("#232833",pal.armor.startsWith("#")?pal.armor:"#888888",0.20)
                    :mixc("#3a4152",pal.armor.startsWith("#")?pal.armor:"#888888",0.28);
    c.save();c.translate(knee[0]+dir*0.7,knee[1]);c.rotate(shinAng-Math.PI/2);c.scale(dir,1);
    // almofada trapezoidal comprida, mais larga em cima e estreita embaixo
    fillPoly(c,[[-2.5,-4.6],[1.9,-4.2],[3.2,-1.4],[2.8,3.2],[0.7,4.8],[-2.2,4.0],[-3.1,0.1]],fabric,true);
    // painel central acolchoado (tecido, sem brilho de placa)
    fillPoly(c,[[-1.5,-3.6],[1.4,-3.3],[2.3,-0.8],[2.0,2.8],[0.4,3.9],[-1.4,3.1],[-2.1,0.0]],
      far?fabric:mixc("#4a5266",pal.armor.startsWith("#")?pal.armor:"#888888",0.24),true);
    // costura tracejada da borda
    c.strokeStyle="rgba(255,255,255,0.34)";c.lineWidth=0.75;c.setLineDash([1.5,1.3]);
    pathPoly(c,[[-1.9,-3.9],[1.6,-3.6],[2.6,-1.2],[2.3,2.9],[0.6,4.1],[-1.8,3.4],[-2.5,0.1]],true);
    c.stroke();c.setLineDash([]);
    // tiras de tecido acima e abaixo do joelho
    c.fillStyle=far?pal.clothDark:"#20242f";
    c.fillRect(-3.15,-3.35,6.35,1.25);
    c.fillRect(-3.0,2.75,6.05,1.25);
    c.fillStyle=pal.accent;c.globalAlpha*=0.9;
    c.fillRect(1.85,-0.75,1.05,2.3); // etiquetinha do detalhe, não faixa inteira
    c.globalAlpha/=0.9;
    c.restore();
  }
  // canela: pele rasgada (zumbi), pele (alien/mutante), metal (robô), calça
  if(pal.kind==="zombie"||pal.kind==="alien"||pal.kind==="mutant"){
    drawLimb(c,knee,[(knee[0]+ankle[0])/2,(knee[1]+ankle[1])/2],ankle,
      4.9*build,4.4*build,3.2*build,skin,pal.skinDark,pal.skinLight,0.6,4.8*build);
  }else if(pal.kind==="robot"){
    drawLimb(c,knee,[(knee[0]+ankle[0])/2,(knee[1]+ankle[1])/2],ankle,
      5.4,5.0,3.8,far?pal.metalDark:pal.metal,pal.metalDark,"#ffffff",0.2,5.2);
    c.strokeStyle=pal.accent;c.lineWidth=1.3;
    c.beginPath();c.moveTo(knee[0]+dir*2,knee[1]+2);c.lineTo(ankle[0]+dir*1.6,ankle[1]-2);c.stroke();
  }
  if(pal.motif&&detail){ // risca luminosa na canela da coleção feminina
    c.strokeStyle=far?pal.accentDark:pal.lights;c.lineWidth=1.45;c.lineCap="round";
    c.beginPath();c.moveTo(knee[0]+dir*2.2,knee[1]+3.2);
    c.lineTo(ankle[0]+dir*1.9,ankle[1]-3.4);c.stroke();
  }
  if(pal.kind==="mutant"||pal.kind==="alien"){
    // pé com garras/dedos longos no lugar da bota
    c.save();c.translate(ankle[0],ankle[1]);c.rotate(pose.footPitch[i]);
    fillPoly(c,[[-dir*3.6,-3.4],[dir*2.4,-3.2],[dir*6.4,1.2],[dir*8.6,3.4],
      [dir*5.4,3.9],[-dir*3.8,3.9]],skin,true);
    c.fillStyle=pal.bone;
    for(let tI=0;tI<3;tI++){
      const tx=dir*(5.6+tI*1.7);
      pathPoly(c,[[tx,2.2],[tx+dir*2.6,3.6],[tx,3.9]],false);c.fill();
    }
    c.restore();
  }else{
    drawBoot(c,ankle,pose.footPitch[i],dir,pal,far,detail);
  }
}
function drawArm(c,f,pose,pal,i,detail){
  const far=i===0,dir=pose.dir;
  const sh=far?pose.shoulderBack:pose.shoulderFront;
  const el=pose.elbows[i],hand=pose.hands[i];
  const build=pal.build;
  const cloth=far?pal.clothDark:pal.cloth;
  const skin=far?pal.skinDark:pal.skinTone;
  // braço superior: manga do uniforme (músculo sob o tecido)
  drawLimb(c,sh,el,hand,5.1*build,4.2*build,3.3*build,cloth,pal.clothDark,pal.clothLight,0.8);
  // antebraço por personagem
  const mid=[(el[0]+hand[0])/2,(el[1]+hand[1])/2];
  if(pal.kind==="zombie"||pal.kind==="alien"||pal.kind==="mutant"){
    drawLimb(c,el,mid,hand,4.6*build,4.2*build,3.3*build,skin,pal.skinDark,pal.skinLight,0.55);
  }else if(pal.kind==="robot"||(pal.kind==="cyborg"&&!far)){
    drawLimb(c,el,mid,hand,4.8,4.4,3.5,far?pal.metalDark:pal.metal,pal.metalDark,"#ffffff",0.15);
    c.fillStyle=pal.lights;c.beginPath();c.arc(mid[0],mid[1],1.5,0,6.29);c.fill();
  }else if(pal.kind==="ninja"){
    drawLimb(c,el,mid,hand,4.5,4.1,3.3,cloth,pal.clothDark,pal.clothLight,0.4);
    if(detail){ // faixas enroladas no antebraço
      c.strokeStyle=pal.accentDark;c.lineWidth=1.5;
      for(let bI=1;bI<=2;bI++){
        const t=bI/3,bx=lerp(el[0],hand[0],t),by=lerp(el[1],hand[1],t);
        c.beginPath();c.moveTo(bx-2.2,by-2.4);c.lineTo(bx+2.2,by+2.4);c.stroke();
      }
    }
  }else{
    // punho da luva (tecido escuro) com uma fitinha do detalhe — sem o
    // bloco saturado que fundia com a mão e virava bola colorida
    const cuff=[lerp(el[0],hand[0],0.84),lerp(el[1],hand[1],0.84)];
    c.strokeStyle=far?pal.gloveDark:pal.glove;c.lineWidth=3.5;c.lineCap="round";
    c.beginPath();c.moveTo(cuff[0],cuff[1]);c.lineTo(hand[0],hand[1]);c.stroke();
    const band=[lerp(el[0],hand[0],0.90),lerp(el[1],hand[1],0.90)];
    c.strokeStyle=far?pal.accentDark:pal.accent;c.lineWidth=1.15;
    c.beginPath();c.moveTo(band[0]-1.5,band[1]-1.5);c.lineTo(band[0]+1.5,band[1]+1.5);c.stroke();
  }
  if(pal.motif&&detail){ // faixa de braço da coleção feminina
    const bx=lerp(sh[0],el[0],0.38),by=lerp(sh[1],el[1],0.38);
    c.strokeStyle=far?pal.accentDark:pal.accent;c.lineWidth=2.3;c.lineCap="round";
    c.beginPath();c.moveTo(bx-2.3,by-2.1);c.lineTo(bx+2.3,by+2.1);c.stroke();
    c.fillStyle=pal.lights;c.beginPath();c.arc(bx,by,0.95,0,6.29);c.fill();
  }
  // cotoveleira pequena e alongada
  if(pal.kind==="human"||pal.kind==="cyborg"){
    fillPoly(c,[[el[0]-dir*1,el[1]-3],[el[0]+dir*2.8,el[1]-0.6],
      [el[0]+dir*2.2,el[1]+2.8],[el[0]-dir*1.6,el[1]+2.4]],
      far?pal.armorDark:pal.armor,true);
  }
  // ombreira sobre o ombro (personalização)
  const shOpt=pal.look.shoulders;
  if(shOpt!=="sem"){
    const big=shOpt==="grandes"?1.35:1;
    const cx=sh[0],cy=sh[1]-0.9;
    const pts=[[cx-dir*4.4*big,cy+2.2],[cx-dir*3.7*big,cy-2.7*big],
      [cx+dir*0.4,cy-4.1*big],[cx+dir*4.2*big,cy-2.1*big],[cx+dir*4.7*big,cy+2.3],
      [cx+dir*1.2,cy+3.4],[cx-dir*2.0,cy+3.4]];
    fillPoly(c,pts,far?pal.armorDark:shade(pal.armor.startsWith("#")?pal.armor:"#888888",0.82),true);
    c.strokeStyle=far?pal.accentDark:pal.accent;c.lineWidth=1.6;c.lineCap="round";
    c.beginPath();c.moveTo(cx-dir*3.9*big,cy-1.9*big);
    c.quadraticCurveTo(cx,cy-4.3*big,cx+dir*4.3*big,cy-1.5*big);c.stroke();
    if(shOpt==="espinhos"){ // lâmina angular (não espinho de robô nos humanos)
      fillPoly(c,[[cx-dir*3.4,cy-3.6],[cx-dir*6.8,cy-9.5],[cx-dir*0.6,cy-4.6]],
        far?pal.accentDark:pal.accent,false);
    }
    c.fillStyle=pal.lights;
    c.beginPath();c.arc(cx+dir*2.9*big,cy+0.5,0.9,0,6.29);c.fill();
  }
}
function drawHand(c,pose,pal,i,detail){
  const hand=pose.hands[i];
  const claw=pal.kind==="mutant"||pal.kind==="alien";
  const col=claw?pal.skinTone:(i===0?pal.gloveDark:pal.glove);
  const colDark=claw?pal.skinDark:pal.gloveDark;
  const colLight=claw?pal.skinLight:(i===0?pal.glove:pal.gloveLight);
  const handAngle=(pose.handAngles&&pose.handAngles[i]!=null)?pose.handAngles[i]:pose.gunAngle;
  c.save();c.translate(hand[0],hand[1]);c.rotate(handAngle);
  if(Math.cos(handAngle)<0)c.scale(1,-1);
  // Dorso da mão alongado sobre a empunhadura (nunca um disco): punho
  // atrás, nós dos dedos na frente. Dedos sempre desenhados, mesmo no
  // modo desempenho — são eles que leem como "mão segurando".
  fillPoly(c,[[-4.5,-2.0],[-3.2,-3.1],[1.4,-3.3],[3.7,-1.7],[3.9,0.7],
    [2.2,2.7],[-1.8,3.1],[-4.3,1.7]],col,true);
  // quatro dedos enrolados na empunhadura: faixa escura de separação +
  // dedo por cima, ponta aparecendo embaixo do cabo/guarda-mão
  c.lineCap="round";
  for(let fi=0;fi<4;fi++){
    const fx=-2.55+fi*1.72, lean=0.55+fi*0.16;
    c.strokeStyle="rgba(5,4,14,0.72)";c.lineWidth=2.05;
    c.beginPath();c.moveTo(fx,-2.85);
    c.quadraticCurveTo(fx+lean+0.55,-0.2,fx+lean*0.55,2.85);c.stroke();
    c.strokeStyle=fi%2?col:colLight;c.lineWidth=1.32;
    c.beginPath();c.moveTo(fx,-2.8);
    c.quadraticCurveTo(fx+lean+0.5,-0.2,fx+lean*0.55,2.7);c.stroke();
    // ponta do dedo por baixo da empunhadura
    c.fillStyle=colDark;
    c.beginPath();c.ellipse(fx+lean*0.55,3.05,0.78,0.62,0,0,6.29);c.fill();
    if(claw){
      c.fillStyle=pal.bone;
      pathPoly(c,[[fx+lean*0.55-0.55,3.35],[fx+lean*0.55+0.75,5.5],
        [fx+lean*0.55+0.95,3.25]],false);c.fill();
    }
  }
  // polegar cruzando por baixo, do outro lado do cabo
  c.strokeStyle="rgba(5,4,14,0.72)";c.lineWidth=2.75;
  c.beginPath();c.moveTo(-3.9,1.55);
  c.quadraticCurveTo(-0.9,4.15,2.35,3.15);c.stroke();
  c.strokeStyle=col;c.lineWidth=1.95;
  c.beginPath();c.moveTo(-3.9,1.45);
  c.quadraticCurveTo(-0.9,3.95,2.35,3.0);c.stroke();
  if(detail&&!claw){
    // almofadinhas táticas nos nós + costura do punho (cor da luva)
    c.fillStyle=pal.accent;c.globalAlpha*=0.75;
    for(let fi=0;fi<3;fi++)c.fillRect(-1.95+fi*1.72,-3.15,1.15,0.95);
    c.globalAlpha/=0.75;
    c.strokeStyle="rgba(255,255,255,0.30)";c.lineWidth=0.7;c.setLineDash([1.2,1.1]);
    c.beginPath();c.moveTo(-4.15,-1.7);c.quadraticCurveTo(-3.4,0.2,-4.0,1.9);c.stroke();
    c.setLineDash([]);
  }
  c.restore();
}

// ---- coleção feminina: desenho no rig real ----
// Cabelo atrás da cabeça (cada estilo é uma silhueta própria, balança
// com pose.sway/corrida/ar como o rabo original). Devolve true quando
// assumiu o cabelo (suprime o rabo genérico do personagem).
function drawFemaleHairBack(c,f,pose,pal){
  const style=pal.hairStyle;if(!style)return false;
  const dir=pose.dir,HC=pose.headC;
  const sway=pose.sway*1.5+(pose.air?2.2:0);
  c.lineCap="round";
  const strand=(x0,y0,x1,y1,x2,y2,w,col)=>{
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();
    c.moveTo(x0,y0);c.quadraticCurveTo(x1,y1,x2,y2);c.stroke();};
  if(style==="coque"){ // coque alto de capitã + mecha solta
    c.fillStyle=pal.hairDark;
    c.beginPath();c.arc(HC[0]-dir*4.6,HC[1]-6.4,3.9,0,6.29);c.fill();
    c.fillStyle=pal.hair;
    c.beginPath();c.arc(HC[0]-dir*5.0,HC[1]-7.0,3.2,0,6.29);c.fill();
    c.strokeStyle=pal.accent;c.lineWidth=1.5;
    c.beginPath();c.arc(HC[0]-dir*4.8,HC[1]-6.6,3.55,0.4,2.6);c.stroke();
    strand(HC[0]-dir*5.2,HC[1]-3.6,HC[0]-dir*8.6,HC[1]+2+sway*0.3,
      HC[0]-dir*7.6,HC[1]+9+sway,2.6,pal.hair);
  }else if(style==="tranca"||style==="tranca-lunar"){ // trança segmentada
    const len=style==="tranca-lunar"?30:23;
    for(let i=0;i<7;i++){
      const t=i/6;
      const bx=HC[0]-dir*(4.2+Math.sin(t*2.6)*1.7+t*3.4);
      const by=HC[1]-3.4+t*len+sway*t;
      c.fillStyle=i%2?pal.hairDark:pal.hair;
      c.beginPath();c.ellipse(bx,by,2.9-t*1.15,2.35-t*0.8,dir*0.5,0,6.29);c.fill();
      c.strokeStyle=OUTLINE;c.lineWidth=0.7;c.stroke();
    }
    const tx=HC[0]-dir*7.6,ty=HC[1]-3.4+len+sway;
    c.fillStyle=pal.accent;c.beginPath();c.arc(tx,ty+1.4,1.65,0,6.29);c.fill();
    strand(tx,ty+2.6,tx-dir*1.4,ty+6.4,tx-dir*0.4,ty+9.2,2.0,pal.hair);
  }else if(style==="chanel"){ // chanel reto até o queixo
    fillPoly(c,[[HC[0]-dir*1.5,HC[1]-7.6],[HC[0]-dir*6.4,HC[1]-5.2],
      [HC[0]-dir*7.0,HC[1]+1.5],[HC[0]-dir*6.2,HC[1]+6.8+sway*0.3],
      [HC[0]-dir*3.4,HC[1]+6.2],[HC[0]-dir*4.6,HC[1]-1.0]],pal.hair,true);
    c.strokeStyle=pal.lights;c.lineWidth=1.25;
    c.beginPath();c.moveTo(HC[0]-dir*6.5,HC[1]+5.4+sway*0.3);
    c.lineTo(HC[0]-dir*3.8,HC[1]+5.0);c.stroke();
  }else if(style==="longo"){ // longo ondulado até as costas
    fillPoly(c,[[HC[0]-dir*1.0,HC[1]-7.8],[HC[0]-dir*6.2,HC[1]-5.6],
      [HC[0]-dir*8.4,HC[1]+2+sway*0.3],[HC[0]-dir*6.6,HC[1]+9+sway*0.6],
      [HC[0]-dir*8.8,HC[1]+16+sway],[HC[0]-dir*5.2,HC[1]+15.4+sway],
      [HC[0]-dir*4.8,HC[1]+6],[HC[0]-dir*4.9,HC[1]-1.4]],pal.hair,true);
    c.strokeStyle=pal.hairDark;c.lineWidth=1.1;
    c.beginPath();c.moveTo(HC[0]-dir*5.8,HC[1]-4.6);
    c.quadraticCurveTo(HC[0]-dir*7.4,HC[1]+5,HC[0]-dir*6.2,HC[1]+13.6+sway);c.stroke();
  }else if(style==="rabo-alto"||style==="rabo-longo"){ // rabo alto / longo
    const top=style==="rabo-alto"?-8.6:-5.2, len=style==="rabo-alto"?19:27;
    strand(HC[0]-dir*3.4,HC[1]+top,HC[0]-dir*10.5,HC[1]+top+7+sway*0.4,
      HC[0]-dir*8.6,HC[1]+top+len+sway,4.6,pal.hairDark);
    strand(HC[0]-dir*3.4,HC[1]+top-0.8,HC[0]-dir*9.8,HC[1]+top+6+sway*0.4,
      HC[0]-dir*8.1,HC[1]+top+len-0.8+sway,3.1,pal.hair);
    c.fillStyle=pal.accent;
    c.beginPath();c.arc(HC[0]-dir*3.7,HC[1]+top-0.3,1.8,0,6.29);c.fill();
  }else if(style==="coroa-vazio"||style==="crista-nebulosa"){
    // tentáculos-cabelo alienígenas com pontas luminosas
    for(let i=0;i<3;i++){
      const y0=HC[1]-5.6+i*3.1, tipX=HC[0]-dir*(11.5-i*1.6);
      const tipY=y0+5.5+i*3.6+sway*(0.5+i*0.25);
      strand(HC[0]-dir*4.4,y0,HC[0]-dir*9.6,y0+1.2,tipX,tipY,3.0-i*0.45,
        i%2?pal.hairDark:pal.hair);
      c.fillStyle=pal.lights;
      c.beginPath();c.arc(tipX,tipY,1.45,0,6.29);c.fill();
    }
  }else if(style==="moicano"){
    // moicano é desenho de topo; atrás só a nuca raspada com risca neon
    c.strokeStyle=pal.lights;c.lineWidth=1.3;
    c.beginPath();c.moveTo(HC[0]-dir*5.4,HC[1]-1.6);
    c.quadraticCurveTo(HC[0]-dir*6.0,HC[1]+1.8,HC[0]-dir*4.8,HC[1]+4.6);c.stroke();
  }else return false;
  return true;
}
// Franja + acessório de cabeça, no espaço local da cabeça (+x = frente).
function drawFemaleHeadTop(c,f,pose,pal,detail){
  const motif=pal.motif;if(!motif)return;
  const style=pal.hairStyle,helmet=pal.look.helmet;
  if(style==="moicano"){ // crista rosa do moicano lateral
    fillPoly(c,[[-4.8,-4.6],[-3.4,-10.8],[-0.4,-12.0],[2.6,-10.2],[4.6,-6.4],
      [2.2,-6.8],[0.2,-8.8],[-2.2,-7.6]],pal.hair,false);
    fillPoly(c,[[-3.4,-10.8],[-0.4,-12.0],[0.6,-8.6],[-1.8,-8.2]],pal.hairDark,false);
  }else if(helmet==="sem"&&pal.kind!=="alien"&&pal.kind!=="ninja"){
    // franjas próprias sobre o cabelo base
    if(style==="chanel")
      fillPoly(c,[[-1.5,-7.0],[3.6,-6.2],[5.1,-4.2],[4.7,-2.9],[1.4,-4.0],[-1.2,-4.8]],pal.hair,true);
    else if(style==="longo")
      fillPoly(c,[[-2.2,-7.0],[2.8,-6.6],[5.0,-4.6],[3.4,-3.6],[0.6,-5.0],[-2.6,-4.6]],pal.hair,true);
    else if(style==="rabo-alto"||style==="rabo-longo"||style==="coque")
      fillPoly(c,[[-2.6,-6.8],[2.2,-6.9],[4.8,-5.2],[4.2,-3.9],[0.4,-5.2],[-2.8,-4.9]],pal.hair,true);
  }
  if(motif==="capita"){ // diadema dourado com gema
    c.strokeStyle=pal.accent;c.lineWidth=1.7;c.lineCap="round";
    c.beginPath();c.moveTo(-4.9,-4.4);c.quadraticCurveTo(0,-6.7,4.7,-4.9);c.stroke();
    fillPoly(c,[[0.4,-7.3],[1.7,-5.9],[0.4,-4.6],[-0.9,-5.9]],pal.lights,false);
  }else if(motif==="solar"){ // óculos de oficina levantados na testa
    c.strokeStyle="#2a1a0c";c.lineWidth=1.6;
    c.beginPath();c.moveTo(-5.4,-3.9);c.quadraticCurveTo(0,-5.6,5.2,-4.4);c.stroke();
    for(const gx of[0.6,3.7]){
      c.fillStyle="#173a4d";c.strokeStyle=pal.accent;c.lineWidth=1.25;
      c.beginPath();c.ellipse(gx,-4.75,1.55,1.25,0,0,6.29);c.fill();c.stroke();
      c.fillStyle="rgba(190,240,255,0.9)";c.fillRect(gx-0.9,-5.45,1.5,0.55);
    }
  }else if(motif==="neon"){ // faixa-visor neon + luz na orelha
    fillPoly(c,[[-4.6,-4.9],[4.9,-4.4],[5.2,-2.9],[-4.2,-3.4]],pal.clothDark,true);
    c.strokeStyle=pal.lights;c.lineWidth=1.35;
    c.beginPath();c.moveTo(-4.3,-4.15);c.lineTo(5.0,-3.65);c.stroke();
    c.fillStyle=pal.lights;c.beginPath();c.arc(-1.1,0.4,1.0,0,6.29);c.fill();
  }else if(motif==="prisma"){ // tiara de cristais
    for(let i=0;i<3;i++){
      const gx=-2.2+i*2.5,gh=4.6-Math.abs(i-1)*1.3;
      fillPoly(c,[[gx-1.15,-5.6],[gx,-5.6-gh],[gx+1.15,-5.6]],i===1?pal.lights:pal.armor,false);
    }
    c.strokeStyle=pal.accent;c.lineWidth=1.2;
    c.beginPath();c.moveTo(-4.6,-5.2);c.quadraticCurveTo(0.2,-6.4,4.8,-5.3);c.stroke();
  }else if(motif==="deserto"){ // lenço de cabeça com nó lateral
    fillPoly(c,[[-5.9,-2.6],[-4.2,-6.0],[0.2,-7.2],[4.4,-6.0],[5.4,-4.2],
      [2.2,-4.6],[-2.2,-4.8],[-5.2,-3.8]],pal.accent,true);
    c.strokeStyle=pal.accentDark;c.lineWidth=1.1;
    c.beginPath();c.moveTo(-4.8,-4.9);c.quadraticCurveTo(0,-6.3,4.6,-5.2);c.stroke();
    c.fillStyle=pal.accentDark;c.beginPath();c.arc(-5.3,-3.4,1.55,0,6.29);c.fill();
  }else if(motif==="medica"){ // faixa clínica com cruz
    fillPoly(c,[[-5.2,-4.7],[4.9,-4.3],[5.1,-2.8],[-4.8,-3.2]],"#f4f6ff",true);
    c.fillStyle=pal.accent;
    c.fillRect(2.55,-4.35,0.95,1.55);c.fillRect(2.25,-3.95,1.55,0.75);
  }else if(motif==="lunar"){ // lua crescente presa no capuz + mecha prateada
    c.strokeStyle=pal.lights;c.lineWidth=1.7;c.lineCap="round";
    c.beginPath();c.arc(3.1,-5.1,2.15,0.75,5.55);c.stroke();
    c.fillStyle=pal.lights;c.beginPath();c.arc(4.9,-6.6,0.75,0,6.29);c.fill();
    c.strokeStyle=pal.hair;c.lineWidth=1.8;
    c.beginPath();c.moveTo(4.9,-2.2);c.quadraticCurveTo(6.0,1.4,5.2,4.8);c.stroke();
  }else if(motif==="vazio"){ // coroa de chifres curvos + gema do vazio
    for(const sd of[-1,1]){
      fillPoly(c,[[sd*2.6-1.1,-6.2],[sd*5.6,-11.6],[sd*6.4,-6.0],[sd*3.9,-5.0]],
        sd<0?pal.accentDark:pal.accent,false);
    }
    fillPoly(c,[[0,-8.6],[1.8,-6.5],[0,-4.4],[-1.8,-6.5]],pal.lights,false);
    c.fillStyle="#17082e";c.beginPath();c.arc(0,-6.5,0.72,0,6.29);c.fill();
  }else if(motif==="valquiria"){ // circlet alado ouro rosé
    c.strokeStyle=pal.accent;c.lineWidth=1.6;c.lineCap="round";
    c.beginPath();c.moveTo(-5.0,-4.2);c.quadraticCurveTo(0,-6.5,4.8,-4.7);c.stroke();
    fillPoly(c,[[-4.6,-4.8],[-8.6,-8.2],[-7.4,-4.4],[-9.2,-3.4],[-5.2,-2.9]],pal.accent,false);
    fillPoly(c,[[0.4,-7.1],[1.6,-5.8],[0.4,-4.5],[-0.8,-5.8]],pal.lights,false);
  }else if(motif==="nebulosa"){ // circlet de gemas da nebulosa
    c.strokeStyle=pal.lights;c.lineWidth=1.25;c.lineCap="round";
    c.beginPath();c.moveTo(-5.0,-4.3);c.quadraticCurveTo(0,-6.6,4.9,-4.8);c.stroke();
    for(const gx of[-3.2,0.2,3.4]){
      fillPoly(c,[[gx,-7.0],[gx+1.05,-5.7],[gx,-4.5],[gx-1.05,-5.7]],
        gx===0.2?pal.lights:pal.armor,false);
    }
  }
}
// Silhueta atrás do corpo: capa, painel, asas-lâmina, cristais, orbes…
function drawFemaleBack(c,f,pose,pal,detail){
  const motif=pal.motif;if(!motif)return;
  const dir=pose.dir,S=pose.shoulderC,H=pose.hip;
  const sway=pose.sway*1.3+(pose.air?2.4:0),run=pose.run?Math.sin(pose.phase)*2.2:0;
  if(motif==="capita"){ // capa de comando fluindo
    fillPoly(c,[[S[0]-dir*3.5,S[1]-1],[S[0]-dir*12.5,S[1]+8+sway*0.4],
      [H[0]-dir*14.5,H[1]+15+sway+run],[H[0]-dir*7.5,H[1]+13+run],
      [H[0]-dir*5.2,H[1]+2]],shade(pal.armor.startsWith("#")?pal.armor:"#1d3a8f",0.55),true);
    c.strokeStyle=pal.accent;c.lineWidth=1.6;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]-dir*12.5,S[1]+8+sway*0.4);
    c.quadraticCurveTo(H[0]-dir*14.8,H[1]+11,H[0]-dir*14.5,H[1]+15+sway+run);c.stroke();
  }else if(motif==="solar"){ // painel solar nas costas
    c.save();c.translate(S[0]-dir*10.5,S[1]+6);c.rotate(dir*0.32);
    fillPoly(c,[[-8.5,-10],[8.5,-10],[8.5,9],[-8.5,9]],"#123a5c",true);
    c.strokeStyle=pal.lights;c.lineWidth=0.85;
    for(let i=-1;i<=1;i++){
      c.beginPath();c.moveTo(i*5.4,-10);c.lineTo(i*5.4,9);c.stroke();
      c.beginPath();c.moveTo(-8.5,i*5.8);c.lineTo(8.5,i*5.8);c.stroke();
    }
    c.strokeStyle=pal.accent;c.lineWidth=1.7;
    rr(c,-8.5,-10,17,19,1.6);c.stroke();
    c.restore();
  }else if(motif==="neon"){ // aerofólio de piloto com luz
    fillPoly(c,[[S[0]-dir*4,S[1]+2],[S[0]-dir*14.5,S[1]-5.5+sway*0.3],
      [S[0]-dir*15.5,S[1]+1.5],[S[0]-dir*6,S[1]+6]],pal.armorDark,false);
    c.strokeStyle=pal.lights;c.lineWidth=1.7;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]-dir*14.2,S[1]-4.6+sway*0.3);
    c.lineTo(S[0]-dir*6.4,S[1]+3.4);c.stroke();
  }else if(motif==="prisma"||motif==="vazio"){ // cristais/fragmentos flutuantes
    for(let i=0;i<3;i++){
      const bx=S[0]-dir*(10.5+i*3.6),by=S[1]-4+i*8.5+Math.sin(state.time*2.6+i*2.1)*1.7;
      const sz=5.6-i*1.15;
      fillPoly(c,[[bx,by-sz],[bx+dir*sz*0.52,by],[bx,by+sz],[bx-dir*sz*0.52,by]],
        i===1?pal.lights:pal.armor,false);
      c.fillStyle="rgba(255,255,255,0.75)";
      c.beginPath();c.arc(bx-dir*0.8,by-sz*0.34,0.85,0,6.29);c.fill();
    }
  }else if(motif==="deserto"){ // saco de dormir enrolado + cantil
    c.save();c.translate(H[0]-dir*9.5,H[1]+3+run*0.4);c.rotate(dir*0.5);
    fillPoly(c,[[-3.4,-10],[3.4,-10],[3.4,10],[-3.4,10]],pal.cloth,true);
    c.fillStyle=pal.accent;c.fillRect(-3.4,-6.4,6.8,2.1);c.fillRect(-3.4,3.6,6.8,2.1);
    c.restore();
  }else if(motif==="medica"){ // maleta médica branca atrás do ombro
    c.save();c.translate(S[0]-dir*11,S[1]+7+run*0.4);c.rotate(dir*0.14);
    fillPoly(c,[[-6.4,-8],[6.4,-8],[6.4,8.6],[-6.4,8.6]],"#eef2f8",true);
    c.fillStyle=pal.accent;
    c.fillRect(-1.35,-4.6,2.7,9.2);c.fillRect(-4.6,-1.35,9.2,2.7);
    c.strokeStyle=pal.clothDark;c.lineWidth=1.1;rr(c,-6.4,-8,12.8,16.6,1.8);c.stroke();
    c.restore();
  }else if(motif==="lunar"){ // lenço lunar longo prateado
    fillPoly(c,[[S[0]-dir*3.6,S[1]-2],[S[0]-dir*15,S[1]+3+sway*0.5],
      [H[0]-dir*13,H[1]+13+sway],[H[0]-dir*6.4,H[1]+8],[H[0]-dir*4.6,H[1]-1]],
      pal.hairDark,true);
    c.strokeStyle=pal.lights;c.lineWidth=1.3;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]-dir*14.4,S[1]+3.6+sway*0.5);
    c.quadraticCurveTo(H[0]-dir*13.4,H[1]+8,H[0]-dir*13,H[1]+13+sway);c.stroke();
  }else if(motif==="valquiria"){ // asas-lâmina em camadas
    for(let i=0;i<3;i++){
      const y0=S[1]-3+i*5.4,len=17.5-i*3.4;
      fillPoly(c,[[S[0]-dir*3.6,y0],[S[0]-dir*(3.6+len),y0-7.5+i*2.6+sway*0.35],
        [S[0]-dir*(2.6+len*0.72),y0+2.6],[S[0]-dir*4.4,y0+4.6]],
        i===1?pal.accent:pal.armorDark,false);
    }
  }else if(motif==="nebulosa"){ // orbes orbitais atrás do ombro
    c.strokeStyle=pal.lights;c.globalAlpha*=0.55;c.lineWidth=1.1;
    c.beginPath();c.ellipse(S[0]-dir*9,S[1]+1,10.5,5.6,dir*0.5,0,6.29);c.stroke();
    c.globalAlpha/=0.55;
    for(let i=0;i<3;i++){
      const a=state.time*1.7+i*2.09;
      const bx=S[0]-dir*9+Math.cos(a)*10.5,by=S[1]+1+Math.sin(a)*5.2;
      c.fillStyle=i===0?pal.lights:pal.armor;
      c.beginPath();c.arc(bx,by,2.15-i*0.32,0,6.29);c.fill();
      c.fillStyle="rgba(255,255,255,0.85)";
      c.beginPath();c.arc(bx-0.6,by-0.7,0.65,0,6.29);c.fill();
    }
  }
}
// Motivo no tronco/quadril: faixa, núcleo, cristal, cruz, lua, gema…
function drawFemaleTorsoMotif(c,f,pose,pal,detail){
  const motif=pal.motif;if(!motif)return;
  const dir=pose.dir,S=pose.shoulderC,H=pose.hip;
  const cx=S[0]+dir*3.4,cy=S[1]+8.4;
  const tassets=(col,trim)=>{ // saiote de placas da armadura (quadril)
    for(const off of[-4.6,0.4,5.0]){
      const px=H[0]+dir*off;
      fillPoly(c,[[px-2.7,H[1]+1.2],[px+2.7,H[1]+1.2],[px+2.1,H[1]+9.6],
        [px,H[1]+11.4],[px-2.1,H[1]+9.6]],col,true);
      c.strokeStyle=trim;c.lineWidth=1.05;c.lineCap="round";
      c.beginPath();c.moveTo(px-2.1,H[1]+9.2);c.lineTo(px,H[1]+10.9);
      c.lineTo(px+2.1,H[1]+9.2);c.stroke();
    }};
  if(motif==="capita"){
    c.strokeStyle=pal.accent;c.lineWidth=3.4;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]-dir*3.6,S[1]+2.2);c.lineTo(H[0]+dir*4.6,H[1]-1.4);c.stroke();
    c.strokeStyle=pal.accentDark;c.lineWidth=1.1;
    c.beginPath();c.moveTo(S[0]-dir*3.6,S[1]+4.1);c.lineTo(H[0]+dir*4.6,H[1]+0.5);c.stroke();
    tassets(pal.armorDark,pal.accent);
  }else if(motif==="solar"){
    c.fillStyle="#2a1a0c";c.beginPath();c.arc(cx,cy,3.9,0,6.29);c.fill();
    c.fillStyle=pal.lights;c.beginPath();c.arc(cx,cy,2.75,0,6.29);c.fill();
    c.strokeStyle=pal.accent;c.lineWidth=1.35;c.lineCap="round";
    for(let i=0;i<8;i++){const a=i*Math.PI/4;
      c.beginPath();c.moveTo(cx+Math.cos(a)*4.3,cy+Math.sin(a)*4.3);
      c.lineTo(cx+Math.cos(a)*5.9,cy+Math.sin(a)*5.9);c.stroke();}
    // chave inglesa pendurada no cinto
    c.strokeStyle=pal.metalDark;c.lineWidth=1.9;
    c.beginPath();c.moveTo(H[0]+dir*6.2,H[1]+2.4);c.lineTo(H[0]+dir*7.4,H[1]+9.4);c.stroke();
    c.beginPath();c.arc(H[0]+dir*6.1,H[1]+1.9,1.85,0.7,5.5);c.stroke();
  }else if(motif==="neon"){
    c.lineCap="round";
    for(let i=0;i<3;i++){
      c.strokeStyle=i===1?pal.lights:pal.accent;c.lineWidth=1.8;
      c.beginPath();c.moveTo(S[0]-dir*2.6,S[1]+4.6+i*3.6);
      c.lineTo(cx+dir*1.4,S[1]+7.4+i*3.6);c.lineTo(S[0]+dir*6.6,S[1]+4.6+i*3.6);c.stroke();
    }
  }else if(motif==="prisma"){
    fillPoly(c,[[cx,cy-5.6],[cx+dir*3.6,cy],[cx,cy+5.6],[cx-dir*3.6,cy]],pal.lights,false);
    fillPoly(c,[[cx,cy-5.6],[cx+dir*3.6,cy],[cx,cy]],pal.armor,false);
    c.fillStyle="rgba(255,255,255,0.9)";c.beginPath();c.arc(cx-dir*0.9,cy-2.2,0.9,0,6.29);c.fill();
  }else if(motif==="deserto"){
    c.strokeStyle=pal.accentDark;c.lineWidth=3.0;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]+dir*4.8,S[1]+2.4);c.lineTo(H[0]-dir*4.2,H[1]-1.2);c.stroke();
    // bolsa lateral + cantil
    fillPoly(c,[[H[0]-dir*8.6,H[1]+1.4],[H[0]-dir*2.8,H[1]+1.4],
      [H[0]-dir*3.4,H[1]+9.8],[H[0]-dir*8.0,H[1]+9.8]],pal.cloth,true);
    c.fillStyle=pal.accent;c.fillRect(dir>0?H[0]-8.6:H[0]+2.8,H[1]+1.4,5.8,2.0);
    c.fillStyle=pal.metalDark;
    c.beginPath();c.ellipse(H[0]+dir*6.6,H[1]+5.8,2.5,3.4,0,0,6.29);c.fill();
    c.fillStyle=pal.lights;c.fillRect(H[0]+dir*6.6-1.1,H[1]+1.9,2.2,1.5);
  }else if(motif==="medica"){
    fillPoly(c,[[cx-3.6,cy-4.4],[cx+3.6,cy-4.4],[cx+3.6,cy+4.4],[cx-3.6,cy+4.4]],"#f4f6ff",true);
    c.fillStyle=pal.accent;
    c.fillRect(cx-1.05,cy-3.3,2.1,6.6);c.fillRect(cx-3.3,cy-1.05,6.6,2.1);
    c.strokeStyle=pal.clothDark;c.lineWidth=1.25;c.lineCap="round";
    c.beginPath();c.moveTo(S[0]+dir*1.2,S[1]+1.8);
    c.quadraticCurveTo(S[0]+dir*6.4,S[1]+9.5,H[0]+dir*5.6,H[1]-2.4);c.stroke();
    c.fillStyle=pal.metalDark;c.beginPath();c.arc(H[0]+dir*5.6,H[1]-1.6,1.7,0,6.29);c.fill();
  }else if(motif==="lunar"){
    c.strokeStyle=pal.lights;c.lineWidth=2.2;c.lineCap="round";
    c.beginPath();c.arc(cx,cy,3.9,0.8,5.5);c.stroke();
    c.fillStyle=pal.lights;c.beginPath();c.arc(cx+dir*3.9,cy-3.6,1.0,0,6.29);c.fill();
  }else if(motif==="vazio"){
    fillPoly(c,[[cx,cy-6.2],[cx+dir*4.0,cy],[cx,cy+6.2],[cx-dir*4.0,cy]],pal.lights,false);
    fillPoly(c,[[cx,cy-3.9],[cx+dir*2.4,cy],[cx,cy+3.9],[cx-dir*2.4,cy]],"#17082e",false);
    tassets(pal.armorDark,pal.lights);
  }else if(motif==="valquiria"){
    c.strokeStyle=pal.accent;c.lineWidth=1.6;c.lineCap="round";
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(S[0]-dir*3.2,S[1]+4.4+i*3.8);
      c.quadraticCurveTo(cx,S[1]+7.2+i*3.8,S[0]+dir*6.8,S[1]+4.4+i*3.8);c.stroke();
    }
    tassets(pal.armorDark,pal.accent);
  }else if(motif==="nebulosa"){
    for(let i=0;i<7;i++){
      const a=i*2.4,r=1.4+i*0.62;
      c.fillStyle=i%2?pal.lights:"rgba(255,255,255,0.85)";
      c.beginPath();c.arc(cx+Math.cos(a)*r,cy+Math.sin(a)*r*0.82,1.05-i*0.07,0,6.29);c.fill();
    }
    c.strokeStyle=pal.lights;c.globalAlpha*=0.6;c.lineWidth=1.05;
    c.beginPath();c.ellipse(cx,cy,5.6,3.1,dir*0.45,0,6.29);c.stroke();
    c.globalAlpha/=0.6;
  }
}

function drawBackpack(c,f,pose,pal,detail){
  const dir=pose.dir,look=pal.look;
  const mid=[(pose.hip[0]+pose.shoulderC[0])/2,(pose.hip[1]+pose.shoulderC[1])/2];
  const bx=mid[0]-dir*7.7,by=mid[1]-1.2+pose.breath*0.3;
  const bounce=pose.run?Math.sin(pose.phase+0.9)*1.1:0;
  c.save();c.translate(bx,by+bounce);c.rotate(dir*pose.lean*0.85);
  const kind=look.backpack;
  if(kind==="asa"){
    fillPoly(c,[[dir*2,-5],[-dir*10,-12.5],[-dir*11.4,-4.4],[-dir*4.6,2.5],[dir*2,4.5]],
      pal.accentDark,false);
    fillPoly(c,[[dir*1,-3.4],[-dir*7.8,-9.6],[-dir*8.8,-4],[-dir*3.2,1.6]],pal.armorDark,false);
    c.fillStyle=pal.lights;c.beginPath();c.arc(-dir*9.6,-9.2,1.3,0,6.29);c.fill();
  }
  if(kind==="mochila"){
    fillPoly(c,[[-dir*5.5,-10],[dir*4.5,-10.5],[dir*5.5,7],[-dir*4.5,8.5]],
      pal.cloth,true);
    fillPoly(c,[[-dir*5.5,-10],[dir*4.5,-10.5],[dir*5,-3],[-dir*5,-2.6]],pal.accent,true);
    if(detail){
      c.strokeStyle="rgba(0,0,0,0.4)";c.lineWidth=0.9;
      rr(c,-dir*3.4-2.6,0.5,5.2,6,1.4);c.stroke();
      c.beginPath();c.moveTo(-dir*4,-6);c.lineTo(dir*4,-6.4);c.stroke();
    }
    c.fillStyle=pal.lights;rr(c,-1.8,-1.6,3.6,2.6,1);c.fill();
  }else if(kind==="tanque"){
    for(const off of[-3.4,2.6]){
      const x=dir*off;
      fillPoly(c,[[x-2.9,-11],[x+2.9,-11],[x+3.2,8],[x-3.2,8]],pal.metalDark,true);
      c.fillStyle=pal.accent;c.fillRect(x-2.9,-11,5.8,3);
      c.fillStyle="rgba(255,255,255,0.35)";c.fillRect(x-1.8,-7,1.5,13);
    }
    c.fillStyle=pal.lights;c.beginPath();c.arc(0,-13.4,1.8,0,6.29);c.fill();
  }else{ // propulsor (padrão) — também a base da asa
    fillPoly(c,[[-dir*5.0,-9.6],[dir*4.0,-10],[dir*4.7,6.6],[-dir*4.2,7.5]],
      pal.clothDark,true);
    fillPoly(c,[[-dir*5.0,-9.6],[dir*4.0,-10],[dir*4.4,-4.8],[-dir*4.5,-4.4]],pal.armor,true);
    c.fillStyle=pal.accent;c.fillRect(dir>0?-4.7:-4.2,-5.0,8.9,1.9);
    if(detail){
      c.strokeStyle="rgba(0,0,0,0.42)";c.lineWidth=0.9;
      c.beginPath();c.moveTo(-dir*3.6,-2);c.lineTo(-dir*3.2,6);
      c.moveTo(dir*2.6,-2.4);c.lineTo(dir*3,6.4);c.stroke();
    }
    c.fillStyle=pal.lights;c.beginPath();c.arc(-dir*1.2,-8.2,1.9,0,6.29);c.fill();
    // bocais do propulsor
    for(const off of[-2.9,2.1]){
      const x=dir*off;
      fillPoly(c,[[x-2.0,6.7],[x+2.0,6.7],[x+2.7,10.3],[x-2.7,10.3]],pal.metalDark,false);
    }
  }
  // chama do propulsor no pulo duplo (qualquer mochila tem bocais laterais)
  if(pose.anim.thruster){
    const fl=15+Math.sin(state.time*42+(f.idx||0)*3)*4.5;
    const cols=["rgba(255,255,255,0.95)",look.trailColor,"rgba(255,90,20,0)"];
    for(const off of[-2.9,2.1]){
      const x=dir*off;
      for(let li=0;li<3;li++){
        const wdt=3.4-li*1.05,len=fl*(1-li*0.26);
        c.fillStyle=cols[li];
        c.beginPath();
        c.moveTo(x-wdt,10.0);
        c.quadraticCurveTo(x-wdt*0.4,10.0+len*0.55,x-dir*1.5,10.0+len);
        c.quadraticCurveTo(x+wdt*0.4,10.0+len*0.55,x+wdt,10.0);
        c.closePath();c.fill();
      }
    }
  }
  c.restore();
  // katana nas costas do ninja
  if(pal.kind==="ninja"){
    const sx=pose.shoulderC[0]-dir*4.6,sy=pose.shoulderC[1]-5.5;
    c.save();c.translate(sx,sy);c.rotate(dir*0.72);
    c.fillStyle="#241a3e";rr(c,-1.7,-4,3.4,24,1.6);c.fill();
    c.strokeStyle=OUTLINE;c.lineWidth=0.9;rr(c,-1.7,-4,3.4,24,1.6);c.stroke();
    c.fillStyle=pal.accent;c.fillRect(-2.6,-6.5,5.2,2.4);
    c.fillStyle="#17102e";rr(c,-1.4,-14,2.8,8,1.2);c.fill();
    c.strokeStyle=pal.lights;c.lineWidth=1;
    c.beginPath();c.moveTo(-1.4,-12);c.lineTo(1.4,-9);c.moveTo(-1.4,-9);c.lineTo(1.4,-12);c.stroke();
    c.restore();
  }
  // cauda do alienígena com ponta luminosa
  if(pal.kind==="alien"){
    const hx=pose.hip[0]-dir*4.5,hy=pose.hip[1]+2;
    const sway=pose.sway*1.6;
    c.strokeStyle=pal.skinDark;c.lineCap="round";
    c.lineWidth=4.6;
    c.beginPath();c.moveTo(hx,hy);
    c.quadraticCurveTo(hx-dir*13,hy+9,hx-dir*17,hy-2+sway);c.stroke();
    c.strokeStyle=pal.skinTone;c.lineWidth=3.1;
    c.beginPath();c.moveTo(hx,hy-0.8);
    c.quadraticCurveTo(hx-dir*13,hy+7.6,hx-dir*17,hy-2.8+sway);c.stroke();
    c.fillStyle=pal.lights;
    c.beginPath();c.arc(hx-dir*17.4,hy-3.4+sway,2.5,0,6.29);c.fill();
  }
  // espinhos ósseos nas costas do mutante
  if(pal.kind==="mutant"){
    for(let si=0;si<3;si++){
      const t=si/2;
      const px=lerp(pose.shoulderC[0],pose.hip[0],t)-dir*(5.4-si*0.7);
      const py=lerp(pose.shoulderC[1],pose.hip[1],t)+1;
      fillPoly(c,[[px,py-3.4],[px-dir*(7.5-si*1.6),py-8.5+si*2.4],[px-dir*1.2,py+2.6]],
        pal.bone,false);
    }
  }
}
function drawTorso(c,f,pose,pal,detail){
  const dir=pose.dir,build=pal.build,look=pal.look;
  const S=pose.shoulderC,H=pose.hip;
  const chest=6.9*build*pose.chestExpand,back=5.9*build;
  const waistF=5.3*build,waistB=5.5*build;
  const neck=[S[0]+dir*1.2,S[1]-1.6];
  const chestF=[S[0]+dir*chest,S[1]+3.4];
  const bellyF=[lerp(S[0],H[0],0.62)+dir*(waistF+0.7),lerp(S[1],H[1],0.62)];
  const waistFront=[H[0]+dir*waistF,H[1]-0.5];
  const waistBack=[H[0]-dir*waistB,H[1]-0.5];
  const backMid=[lerp(S[0],H[0],0.45)-dir*back,lerp(S[1],H[1],0.45)];
  const shoulderBack=[S[0]-dir*(back-0.6),S[1]+2.6];
  const torsoPts=[neck,chestF,bellyF,waistFront,waistBack,backMid,shoulderBack];
  // pelve / quadril da calça
  fillPoly(c,[[H[0]-dir*6*build,H[1]-1.5],[H[0]+dir*6.2*build,H[1]-1.5],
    [H[0]+dir*5.4*build,H[1]+5.6],[H[0]+dir*1.2,H[1]+7.2],
    [H[0]-dir*2.2,H[1]+7.0],[H[0]-dir*5.8*build,H[1]+4.6]],
    pal.pants,true);
  c.fillStyle=pal.pantsDark;
  pathPoly(c,[[H[0]-dir*6*build,H[1]-1.5],[H[0]-dir*1,H[1]-1.5],
    [H[0]-dir*2.2,H[1]+7],[H[0]-dir*5.8*build,H[1]+4.6]],true);c.fill();
  // tronco: colete/uniforme futurista sobre o corpo
  const torsoFill=pal.kind==="ninja"?pal.armor:pal.armor;
  fillPoly(c,torsoPts,torsoFill,true);
  c.save();pathPoly(c,torsoPts,true);c.clip();
  // sombra das costas + luz do peito (sombreamento desenhado)
  c.fillStyle=pal.armorDark;c.globalAlpha=0.75;
  c.beginPath();
  c.moveTo(shoulderBack[0],shoulderBack[1]-4);
  c.lineTo(backMid[0]+dir*3.4,backMid[1]);
  c.lineTo(waistBack[0]+dir*3.2,waistBack[1]+2);
  c.lineTo(waistBack[0]-dir*4,waistBack[1]+2);
  c.lineTo(shoulderBack[0]-dir*4,shoulderBack[1]-4);
  c.closePath();c.fill();c.globalAlpha=1;
  c.fillStyle=pal.armorLight;c.globalAlpha=0.8;
  c.beginPath();
  c.moveTo(neck[0],neck[1]-3);
  c.lineTo(chestF[0]+dir*2,chestF[1]);
  c.lineTo(bellyF[0]+dir*1,bellyF[1]+3);
  c.lineTo(bellyF[0]-dir*3.6,bellyF[1]+2);
  c.lineTo(neck[0]-dir*2.6,neck[1]+4);
  c.closePath();c.fill();c.globalAlpha=1;
  // padrão da personalização sobre o colete
  if(detail&&look.pattern!=="sem"){
    const bx=Math.min(S[0],H[0])-12,bw=26,by=S[1]-5,bh=30;
    if(look.pattern==="listras"){
      c.fillStyle=pal.accent;c.globalAlpha=0.8;
      for(let i=0;i<4;i++){c.save();c.translate(bx+4+i*7,by+bh/2);c.rotate(0.45);
        c.fillRect(-1.7,-bh/2,3.4,bh);c.restore();}
    }else if(look.pattern==="camuflado"){
      const cols=[pal.accent,"#3f6212","#1c2b12","rgba(255,255,255,0.45)"];
      for(let i=0;i<11;i++){c.fillStyle=cols[i%4];c.globalAlpha=0.7;
        c.beginPath();c.ellipse(bx+3+((i*7)%20),by+3+((i*9)%24),4.4,2.7,(i*0.8)%3,0,6.29);c.fill();}
    }else if(look.pattern==="carbono"){
      c.strokeStyle="rgba(0,0,0,0.4)";c.lineWidth=1;
      for(let i=0;i<7;i++){
        c.beginPath();c.moveTo(bx+i*4.4,by);c.lineTo(bx+i*4.4+9,by+bh);c.stroke();
        c.beginPath();c.moveTo(bx+i*4.4,by+bh);c.lineTo(bx+i*4.4+9,by);c.stroke();
      }
    }else if(look.pattern==="raios"){
      c.strokeStyle=pal.lights;c.lineWidth=1.9;c.lineCap="round";
      c.beginPath();
      c.moveTo(S[0]-dir*4,S[1]+1);c.lineTo(S[0]+dir*1,S[1]+9);c.lineTo(S[0]-dir*2.4,S[1]+9.6);
      c.lineTo(S[0]+dir*2.6,S[1]+19);
      c.moveTo(S[0]+dir*5,S[1]+2);c.lineTo(S[0]+dir*1.4,S[1]+10);c.stroke();
    }
    c.globalAlpha=1;
  }
  // abertura do colete / camisa por baixo
  if(pal.kind==="human"||pal.kind==="cyborg"||pal.kind==="alien"){
    c.fillStyle=pal.cloth;
    c.beginPath();
    c.moveTo(neck[0]+dir*0.6,neck[1]+1);
    c.lineTo(chestF[0]-dir*1.8,chestF[1]+2.5);
    c.lineTo(bellyF[0]-dir*2.8,bellyF[1]+1);
    c.lineTo(lerp(S[0],H[0],0.3)+dir*0.4,lerp(S[1],H[1],0.3));
    c.closePath();c.fill();
    c.strokeStyle="rgba(0,0,0,0.45)";c.lineWidth=1;
    c.beginPath();c.moveTo(neck[0]+dir*0.6,neck[1]+1);
    c.quadraticCurveTo(chestF[0]-dir*2.6,chestF[1]+4,bellyF[0]-dir*2.8,bellyF[1]+1);c.stroke();
  }
  if(pal.kind==="zombie"){ // camisa rasgada + ferida
    c.fillStyle=pal.skinTone;
    c.beginPath();
    c.moveTo(chestF[0]-dir*2,chestF[1]+1);c.lineTo(bellyF[0]-dir*1,bellyF[1]);
    c.lineTo(bellyF[0]-dir*4.6,bellyF[1]-2);c.lineTo(neck[0]-dir*1,neck[1]+4);
    c.closePath();c.fill();
    c.strokeStyle="#8a2432";c.lineWidth=1.7;c.lineCap="round";
    c.beginPath();c.moveTo(chestF[0]-dir*3.4,chestF[1]+4);
    c.lineTo(bellyF[0]-dir*2.6,bellyF[1]-3);c.stroke();
    c.strokeStyle="rgba(138,36,50,0.7)";c.lineWidth=1.1;
    c.beginPath();c.moveTo(chestF[0]-dir*2.2,chestF[1]+6.5);
    c.lineTo(chestF[0]-dir*3,bellyF[1]-1);c.stroke();
  }
  if(pal.kind==="mutant"){ // peito exposto entre as alças rasgadas
    c.fillStyle=pal.skinTone;
    c.beginPath();
    c.moveTo(neck[0],neck[1]+1);c.lineTo(chestF[0]-dir*1,chestF[1]+3);
    c.lineTo(bellyF[0]-dir*2,bellyF[1]);c.lineTo(S[0]-dir*1,S[1]+8);
    c.closePath();c.fill();
    c.strokeStyle=pal.skinDark;c.lineWidth=1.2;
    c.beginPath();c.moveTo(chestF[0]-dir*3.4,chestF[1]+5);
    c.quadraticCurveTo(S[0]+dir*1,S[1]+10,bellyF[0]-dir*3,bellyF[1]-2);c.stroke();
  }
  if(pal.kind==="ninja"){ // faixa diagonal do traje
    c.strokeStyle=mixc(pal.accent.startsWith("#")?pal.accent:"#33255c",pal.lights,0.38);c.lineWidth=4.4;c.lineCap="round";
    c.beginPath();c.moveTo(shoulderBack[0]+dir*1,shoulderBack[1]+1);
    c.lineTo(bellyF[0]-dir*0.6,bellyF[1]+1.5);c.stroke();
    c.strokeStyle=pal.clothDark;c.lineWidth=1.2;
    c.beginPath();c.moveTo(neck[0],neck[1]+2);
    c.lineTo(bellyF[0]-dir*3.4,bellyF[1]);c.stroke();
  }
  if(pal.kind==="robot"){ // placa do peito, núcleo e respiros
    c.strokeStyle="rgba(20,28,44,0.55)";c.lineWidth=1.1;
    c.beginPath();c.moveTo(backMid[0],backMid[1]-2);c.lineTo(bellyF[0],bellyF[1]-4);
    c.moveTo(S[0]-dir*3,S[1]+12);c.lineTo(bellyF[0]-dir*1,bellyF[1]+2);c.stroke();
    c.fillStyle="#1c2739";
    c.beginPath();c.arc(S[0]+dir*2.2,S[1]+8.6,3.6,0,6.29);c.fill();
    c.fillStyle=pal.lights;
    c.beginPath();c.arc(S[0]+dir*2.2,S[1]+8.6,2.3,0,6.29);c.fill();
    c.fillStyle="rgba(255,255,255,0.9)";
    c.beginPath();c.arc(S[0]+dir*1.6,S[1]+7.9,0.9,0,6.29);c.fill();
    if(detail){c.fillStyle="rgba(20,28,44,0.6)";
      for(let vi=0;vi<3;vi++)c.fillRect(bellyF[0]-dir*4.6,bellyF[1]-3+vi*2.4,dir*3.6,1.2);}
  }
  c.restore();
  pathPoly(c,torsoPts,true);
  c.strokeStyle=OUTLINE;c.lineWidth=1.1;c.lineJoin="round";c.stroke();
  // gola / colarinho
  fillPoly(c,[[neck[0]-dir*4.6,neck[1]+2.6],[neck[0]+dir*3.4,neck[1]+1.2],
    [neck[0]+dir*2.2,neck[1]+5.2],[neck[0]-dir*3.2,neck[1]+6]],
    pal.kind==="ninja"?pal.accent:pal.clothDark,true);
  // bolsos do colete com aba + alças
  if(detail&&(pal.kind==="human"||pal.kind==="cyborg"||pal.kind==="alien")){
    for(const t of[0.52,0.78]){
      const px=lerp(S[0],H[0],t)+dir*2.6,py=lerp(S[1],H[1],t)+1.5;
      c.save();c.translate(px,py);c.rotate(dir*pose.lean*0.8);
      c.fillStyle=pal.armorDark;rr(c,-3.1,-2.7,6.2,5.6,1.1);c.fill();
      c.strokeStyle=OUTLINE;c.lineWidth=0.8;rr(c,-3.1,-2.7,6.2,5.6,1.1);c.stroke();
      c.fillStyle=pal.accent;c.fillRect(-3.1,-2.7,6.2,1.7);
      c.restore();
    }
    c.strokeStyle=pal.accentDark;c.lineWidth=1.6;c.lineCap="round";
    c.beginPath();c.moveTo(shoulderBack[0]+dir*2,shoulderBack[1]+2.4);
    c.quadraticCurveTo(S[0]+dir*1,S[1]+10,bellyF[0]-dir*3.4,bellyF[1]+2);c.stroke();
  }
  // emblema no peito (personalização)
  if(look.emblem!=="sem"&&pal.kind!=="robot"){
    const ex=S[0]+dir*3.6,ey=S[1]+7.6;
    c.save();c.translate(ex,ey);
    c.strokeStyle=pal.lights;c.fillStyle=pal.lights;c.lineWidth=1.25;c.lineCap="round";
    c.globalAlpha*=0.9;
    if(look.emblem==="circulo"){
      c.beginPath();c.arc(0,0,2.25,0,6.29);c.stroke();
      c.beginPath();c.arc(0,0,0.85,0,6.29);c.fill();
    }else if(look.emblem==="estrela"){
      c.beginPath();
      for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?1.5:3.4;
        const px=Math.cos(a)*r,py=Math.sin(a)*r;
        i===0?c.moveTo(px,py):c.lineTo(px,py);}
      c.closePath();c.fill();
    }else if(look.emblem==="raio"){
      c.beginPath();c.moveTo(1.1,-3.6);c.lineTo(-1.9,0.4);c.lineTo(0.1,0.4);
      c.lineTo(-1.1,3.6);c.lineTo(2, -0.6);c.lineTo(0,-0.6);c.closePath();c.fill();
    }else if(look.emblem==="asa"){
      for(const sd of[-1,1]){
        c.beginPath();c.moveTo(sd*0.8,0.6);
        c.quadraticCurveTo(sd*4.4,-2.6,sd*5,0.8);
        c.quadraticCurveTo(sd*2.8,1.2,sd*0.8,1.8);c.closePath();c.fill();
      }
    }
    c.globalAlpha/=0.9;
    c.restore();
  }
  // cinto (personalização)
  if(look.belt!=="sem"){
    const by=H[1]-1.9;
    fillPoly(c,[[H[0]-dir*6.1*build,by],[H[0]+dir*6.3*build,by],
      [H[0]+dir*6.1*build,by+3.6],[H[0]-dir*5.9*build,by+3.6]],
      pal.kind==="ninja"?pal.accent:"#241d16",true);
    c.fillStyle="#ffd76a";rr(c,H[0]+dir*2.6-1.9,by+0.7,3.8,2.4,0.7);c.fill();
    c.strokeStyle=OUTLINE;c.lineWidth=0.7;rr(c,H[0]+dir*2.6-1.9,by+0.7,3.8,2.4,0.7);c.stroke();
    if(look.belt==="utilitario"){
      for(const off of[-4.6,4.9]){
        const px=H[0]+dir*off;
        fillPoly(c,[[px-2.3,by+2.6],[px+2.3,by+2.6],[px+2,by+8.2],[px-2,by+8.2]],
          pal.cloth,true);
        c.fillStyle=pal.accent;c.fillRect(px-2.3,by+2.6,4.6,1.7);
      }
    }
    if(pal.kind==="ninja"){ // nó da faixa atrás
      const kx=H[0]-dir*6.4;
      c.strokeStyle=pal.accent;c.lineWidth=2.6;c.lineCap="round";
      c.beginPath();c.moveTo(kx,by+1.6);
      c.quadraticCurveTo(kx-dir*3.6,by+5+pose.sway,kx-dir*2.6,by+10.5);c.stroke();
    }
  }
  drawFemaleTorsoMotif(c,f,pose,pal,detail);
}
function drawHead(c,f,pose,pal,detail){
  const dir=pose.dir,look=pal.look,kind=pal.kind;
  const HC=pose.headC,S=pose.shoulderC;
  // pescoço (pele/metal/tecido conforme o personagem)
  const neckCol=kind==="robot"?pal.metalDark:kind==="ninja"?pal.clothDark:pal.skinDark;
  fillPoly(c,[[S[0]-dir*2.6,S[1]+1],[HC[0]-dir*2.4,HC[1]+3.4],
    [HC[0]+dir*2.2,HC[1]+4.6],[S[0]+dir*3.4,S[1]+1.6]],neckCol,true);
  if(kind==="robot"){
    c.strokeStyle="rgba(20,28,44,0.6)";c.lineWidth=1;
    c.beginPath();c.moveTo(S[0]-dir*2,S[1]-1.4);c.lineTo(S[0]+dir*3,S[1]-0.6);c.stroke();
  }
  // cabelo preso / lenço fluindo atrás (balança com corrida e ar)
  const femaleHair=drawFemaleHairBack(c,f,pose,pal);
  if(!femaleHair&&pal.design.ponytail&&look.helmet!=="fechado"&&kind!=="ninja"){
    const sway=pose.sway*1.5+(pose.air?2.2:0);
    c.strokeStyle=pal.hairDark;c.lineCap="round";c.lineWidth=4.4;
    c.beginPath();c.moveTo(HC[0]-dir*3.8,HC[1]-3.4);
    c.quadraticCurveTo(HC[0]-dir*9.5,HC[1]+3+sway*0.4,HC[0]-dir*8.2,HC[1]+13+sway);
    c.stroke();
    c.strokeStyle=pal.hair;c.lineWidth=3.0;
    c.beginPath();c.moveTo(HC[0]-dir*3.8,HC[1]-4.1);
    c.quadraticCurveTo(HC[0]-dir*9,HC[1]+2.4+sway*0.4,HC[0]-dir*7.8,HC[1]+12.4+sway);
    c.stroke();
    c.fillStyle=pal.accent;
    c.beginPath();c.arc(HC[0]-dir*4.1,HC[1]-3.7,1.7,0,6.29);c.fill();
  }
  if(kind==="ninja"){ // lenço do ninja
    const sway=pose.sway*2+(pose.air?3:0);
    const nx=HC[0]-dir*3.6,ny=HC[1]+3.6;
    fillPoly(c,[[nx,ny],[nx-dir*13,ny+1.5+sway*0.5],[nx-dir*16.5,ny+5.5+sway],
      [nx-dir*8,ny+6.5+sway*0.7],[nx-dir*1,ny+5]],pal.accentDark,true);
    fillPoly(c,[[nx,ny],[nx-dir*11,ny+1+sway*0.5],[nx-dir*13.5,ny+4.6+sway],
      [nx-dir*6,ny+5.2+sway*0.7],[nx-dir*1,ny+4]],pal.accent,true);
  }
  c.save();
  c.translate(HC[0],HC[1]);
  c.rotate(dir*pose.headPitch);
  c.scale(dir*1.09,1.09); // +x = frente do rosto, sempre de perfil
  const skin=pal.skinTone,skinD=pal.skinDark;
  // ---- rosto de perfil por personagem ----
  let face;
  if(kind==="alien"){
    face=[[-0.8,-7.4],[3.2,-5.2],[4.5,-2.6],[4.9,-0.6],[5.3,0.7],[4.6,1.8],
      [4.5,3.0],[3.5,4.8],[0.6,5.7],[-2.8,5.3],[-5.8,2.6],[-6.4,-1.2],[-4.8,-5.6]];
  }else if(kind==="mutant"){
    face=[[-0.4,-6.2],[3.8,-4.8],[5.4,-2.8],[5.2,-1.2],[6.0,0.6],[5.2,1.9],
      [5.9,3.4],[5.7,5.3],[2.8,6.3],[-2.2,5.8],[-5.4,3.0],[-5.8,-1.0],[-4.0,-5.0]];
  }else if(kind==="robot"){
    face=[[-1.2,-6.4],[3.4,-5.6],[5.0,-3.6],[5.3,0.4],[4.9,3.6],[3.4,5.6],
      [-1.6,6.0],[-4.8,4.4],[-5.6,0.6],[-5.2,-3.8]];
  }else{
    face=[[0.4,-6.1],[4.2,-4.4],[4.9,-2.0],[5.0,-0.7],[6.3,0.7],[4.9,1.7],
      [5.3,2.7],[4.8,3.5],[4.7,4.9],[2.4,6.0],[-1.8,5.7],[-5.0,3.2],
      [-5.6,-0.8],[-3.9,-4.9]];
  }
  if(kind==="ninja"&&look.helmet!=="aberto"){
    // capuz + máscara de tecido: só a faixa dos olhos aparece
    fillPoly(c,[[-0.6,-6.8],[4.0,-5.2],[5.6,-2.4],[5.8,1.6],[4.9,5.2],
      [1.8,6.6],[-3.2,6.0],[-6.2,2.8],[-6.5,-2.2],[-4.2,-5.8]],pal.armor,true);
    c.fillStyle=pal.armorDark;c.globalAlpha=0.8;
    pathPoly(c,[[-6.5,-2.2],[-3.4,-1.4],[-3.8,6.0],[-6.2,2.8]],true);c.fill();
    c.globalAlpha=1;
    // faixa de pele + olho
    fillPoly(c,[[1.2,-2.6],[5.5,-2.2],[5.7,-0.2],[1.4,0.2]],skin,true);
    c.fillStyle="#1c1428";
    c.beginPath();c.ellipse(3.7,-1.2,1.25,0.85,0,0,6.29);c.fill();
    c.fillStyle="#fff";c.beginPath();c.arc(4.05,-1.5,0.34,0,6.29);c.fill();
    c.strokeStyle=pal.clothDark;c.lineWidth=1.15;c.lineCap="round";
    c.beginPath();c.moveTo(2.2,-2.9);c.lineTo(5.2,-2.5);c.stroke(); // sobrancelha
    // dobras da máscara
    if(detail){
      c.strokeStyle="rgba(0,0,0,0.38)";c.lineWidth=0.9;
      c.beginPath();c.moveTo(5.4,1.8);c.quadraticCurveTo(2.6,2.8,0.4,2.4);
      c.moveTo(5.1,4.0);c.quadraticCurveTo(2.4,4.9,0.2,4.6);c.stroke();
    }
    c.fillStyle=pal.accent;c.fillRect(-6.1,-4.4,11.4,1.7); // faixa do capuz
    c.fillStyle=pal.lights;c.beginPath();c.arc(4.9,-3.55,1.05,0,6.29);c.fill();
  }else{
    fillPoly(c,face,kind==="robot"?pal.metal:skin,true);
    // sombra da mandíbula/pescoço + luz da testa/bochecha
    c.fillStyle=skinD;c.globalAlpha=kind==="robot"?0.35:0.55;
    pathPoly(c,[[-2.2,5.7],[2.4,6.0],[4.7,4.9],[2.6,3.9],[-1.4,4.2]],true);c.fill();
    c.globalAlpha=1;
    c.fillStyle="rgba(255,255,255,0.28)";
    pathPoly(c,[[0.4,-6.1],[4.2,-4.4],[4.6,-2.8],[1.2,-3.4],[-1.6,-4.6]],true);c.fill();
    if(kind==="robot"){
      // visor único com olhos de sensor (só o robô é mecânico)
      const raised=look.helmet==="aberto";
      if(raised){
        fillPoly(c,[[-3.4,-5.9],[4.6,-5.2],[5.1,-3.2],[-2.8,-3.9]],pal.visor,true);
        c.fillStyle=pal.lights;
        c.beginPath();c.ellipse(2.9,-1.3,1.5,1.05,0,0,6.29);c.fill();
        c.fillStyle="#10202e";c.beginPath();c.arc(3.4,-1.3,0.55,0,6.29);c.fill();
      }else{
        fillPoly(c,[[-3.2,-3.1],[4.9,-2.7],[5.25,-0.1],[-2.9,0.3]],pal.visor,true);
        c.fillStyle=pal.lights;
        rr(c,-1.4,-2.05,5.6,1.75,0.85);c.fill();
        c.fillStyle="rgba(255,255,255,0.85)";c.fillRect(0.4,-1.9,2.6,0.7);
      }
      // respiros da mandíbula + placa lateral
      c.fillStyle=pal.metalDark;
      for(let vi=0;vi<3;vi++)c.fillRect(2.2+vi*1.15,3.3,0.72,2.1);
      c.beginPath();c.arc(-2.6,0.9,2.1,0,6.29);c.fill();
      c.fillStyle=pal.accent;c.beginPath();c.arc(-2.6,0.9,1.05,0,6.29);c.fill();
      c.strokeStyle="rgba(20,28,44,0.5)";c.lineWidth=1;
      c.beginPath();c.moveTo(-4.9,-3.6);c.quadraticCurveTo(0,-5.2,4.7,-3.4);c.stroke();
    }else if(kind==="alien"){
      // olho grande de perfil + narina + boca pequena
      c.fillStyle="#14260e";
      c.beginPath();c.ellipse(2.3,-1.5,2.35,1.55,-0.42,0,6.29);c.fill();
      c.fillStyle=pal.lights;
      c.beginPath();c.ellipse(2.75,-1.75,1.15,0.78,-0.42,0,6.29);c.fill();
      c.fillStyle="#0c1a08";c.beginPath();c.arc(3.15,-1.7,0.5,0,6.29);c.fill();
      c.fillStyle="rgba(255,255,255,0.9)";c.beginPath();c.arc(3.45,-2.15,0.34,0,6.29);c.fill();
      c.fillStyle=skinD;c.beginPath();c.arc(4.85,1.15,0.42,0,6.29);c.fill();
      c.strokeStyle=skinD;c.lineWidth=1.05;c.lineCap="round";
      c.beginPath();c.moveTo(3.4,3.15);c.quadraticCurveTo(4.3,3.5,4.9,3.15);c.stroke();
      // crista/tentáculos curtos atrás da cabeça
      c.strokeStyle=skinD;c.lineWidth=2.1;
      for(let ti=0;ti<2;ti++){
        c.beginPath();c.moveTo(-4.6+ti*1.6,-4.4+ti*1.8);
        c.quadraticCurveTo(-8.2,-6.4+ti*2.6,-9.6,-3.4+ti*3.4+pose.sway*0.5);c.stroke();
      }
      c.fillStyle=pal.lights;
      c.beginPath();c.arc(-9.7,-3.6+pose.sway*0.5,1.25,0,6.29);c.fill();
    }else{
      // olho humano de perfil: branco, íris, pupila, sobrancelha de combate
      const eyeCol=kind==="cyborg"?"#ff3b3b":kind==="zombie"?"#d8e6a8":"#2a1c12";
      c.fillStyle="#fff";
      c.beginPath();c.ellipse(3.25,-1.15,1.45,0.95,0,0,6.29);c.fill();
      c.fillStyle=eyeCol;
      c.beginPath();c.arc(3.75,-1.15,0.72,0,6.29);c.fill();
      c.fillStyle="#120c08";c.beginPath();c.arc(3.9,-1.15,0.36,0,6.29);c.fill();
      c.fillStyle="rgba(255,255,255,0.95)";c.beginPath();c.arc(4.05,-1.42,0.24,0,6.29);c.fill();
      c.strokeStyle=pal.hairDark;c.lineWidth=1.25;c.lineCap="round";
      c.beginPath();c.moveTo(1.9,-2.75);c.quadraticCurveTo(3.6,-3.15,5.05,-2.45);c.stroke();
      c.strokeStyle="rgba(0,0,0,0.35)";c.lineWidth=0.8;
      c.beginPath();c.moveTo(2.0,-1.95);c.quadraticCurveTo(3.5,-2.35,4.8,-1.8);c.stroke();
      // orelha + narina + boca
      c.fillStyle=skinD;
      c.beginPath();c.ellipse(-1.1,0.35,1.15,1.65,0,0,6.29);c.fill();
      c.fillStyle=skin;
      c.beginPath();c.ellipse(-0.95,0.35,0.62,1.05,0,0,6.29);c.fill();
      c.fillStyle=skinD;c.beginPath();c.arc(5.35,1.35,0.36,0,6.29);c.fill();
      c.strokeStyle=shade(skin.startsWith("#")?skin:"#cc9966",0.55);
      c.lineWidth=1.05;c.lineCap="round";
      if(kind==="mutant"){
        c.beginPath();c.moveTo(3.4,3.2);c.quadraticCurveTo(4.9,3.7,5.8,3.3);c.stroke();
        c.fillStyle=pal.bone; // presas do maxilar inferior
        pathPoly(c,[[4.35,3.55],[4.95,1.95],[5.35,3.6]],false);c.fill();
        pathPoly(c,[[3.3,3.7],[3.75,2.7],[4.15,3.75]],false);c.fill();
        // sobrancelha óssea pesada
        fillPoly(c,[[1.6,-3.5],[5.5,-3.1],[5.4,-1.9],[2.0,-2.3]],skinD,true);
      }else if(kind==="zombie"){
        c.beginPath();c.moveTo(3.5,3.35);c.quadraticCurveTo(4.7,3.15,5.25,3.5);c.stroke();
        c.fillStyle=pal.bone;
        c.fillRect(4.15,3.45,0.85,1.25);c.fillRect(5.05,3.5,0.7,1.0);
        // ferida na bochecha
        c.strokeStyle="#8a2432";c.lineWidth=1.25;
        c.beginPath();c.moveTo(1.7,1.6);c.lineTo(3.1,3.0);c.stroke();
        c.fillStyle="rgba(90,40,50,0.5)";
        c.beginPath();c.ellipse(3.25,-0.15,1.7,0.85,0,0,6.29);c.fill(); // olheira
      }else{
        c.beginPath();c.moveTo(3.9,3.35);c.quadraticCurveTo(4.75,3.55,5.3,3.3);c.stroke();
      }
      if(kind==="cyborg"){
        // implante metálico cobrindo a parte de trás/cima da cabeça
        fillPoly(c,[[-5.6,-0.8],[-3.9,-4.9],[0.4,-6.1],[2.6,-5.3],[1.2,-2.6],
          [-0.6,0.6],[-2.4,3.4],[-5.0,3.2]],pal.metal,true);
        c.strokeStyle="rgba(20,28,44,0.55)";c.lineWidth=0.95;
        c.beginPath();c.moveTo(-3.6,-4.2);c.quadraticCurveTo(-0.4,-3.2,1.5,-3.9);
        c.moveTo(-2.2,2.6);c.quadraticCurveTo(-0.9,0.2,0.4,-2.2);c.stroke();
        c.fillStyle=pal.lights;c.beginPath();c.arc(-2.7,-1.8,1.05,0,6.29);c.fill();
        c.strokeStyle=pal.metalDark;c.lineWidth=1.6;c.lineCap="round";
        c.beginPath();c.moveTo(-4.4,2.8);c.quadraticCurveTo(-6.6,5.6,-5.4,9.2);c.stroke();
      }
    }
  }
  // ---- cabelo (quando sem capacete / visor aberto) ----
  const helmet=look.helmet;
  if(kind!=="robot"&&kind!=="alien"&&kind!=="ninja"&&(helmet==="sem"||helmet==="aberto")){
    const hairPts=kind==="zombie"
      ?[[-5.6,-0.6],[-4.4,-5.2],[-0.6,-6.9],[3.6,-5.6],[4.7,-3.9],[3.2,-4.3],
        [2.2,-5.3],[0.6,-4.2],[-1.2,-5.4],[-3.0,-4.0],[-4.6,-2.2]]
      :[[-5.7,-0.4],[-4.6,-5.0],[-0.8,-6.8],[3.4,-5.9],[4.9,-4.1],[3.4,-4.5],
        [1.8,-5.2],[-0.6,-4.9],[-2.8,-4.2],[-4.8,-2.4]];
    fillPoly(c,hairPts,pal.hair,true);
    c.strokeStyle=pal.hairDark;c.lineWidth=1;c.lineCap="round";
    if(detail){
      c.beginPath();c.moveTo(-3.4,-5.2);c.quadraticCurveTo(0,-6.3,3.2,-5.2);
      c.moveTo(-4.4,-3.2);c.quadraticCurveTo(-1.4,-4.6,1.8,-4.7);c.stroke();
    }
    if(kind==="mutant"){ // moicano de espinhos de cabelo
      for(let hi=0;hi<3;hi++){
        const hx=-2.6+hi*2.3;
        fillPoly(c,[[hx,-5.9],[hx+0.9,-9.3+hi*0.5],[hx+2.1,-5.7]],pal.hair,false);
      }
    }
  }
  // ---- capacete / visor (personalização), rosto visível no padrão ----
  if(kind!=="ninja"&&helmet!=="sem"){
    const shell=pal.armor,shellD=pal.armorDark;
    if(helmet==="aberto"){
      // boné tático + óculos levantados na testa
      fillPoly(c,[[-5.8,-2.2],[-4.4,-5.6],[-0.4,-7.0],[3.8,-6.0],[5.2,-4.3],
        [3.0,-4.2],[-1.4,-4.7],[-4.9,-3.4]],shell,true);
      fillPoly(c,[[3.4,-4.6],[7.6,-4.1],[7.9,-3.1],[3.8,-3.3]],shellD,false); // aba
      fillPoly(c,[[0.8,-6.3],[5.0,-5.7],[5.3,-3.9],[1.2,-4.5]],pal.visor,true);
      c.fillStyle="rgba(190,240,255,0.85)";c.fillRect(1.7,-5.9,2.7,0.85);
      c.strokeStyle=pal.accent;c.lineWidth=1.5;
      c.beginPath();c.moveTo(-5.2,-3.5);c.quadraticCurveTo(-1,-4.8,1.0,-5.2);c.stroke();
    }else{
      // casco aberto: cobre topo/nuca, rosto livre, faixa e presilha
      const shellPts=[[-6.1,1.8],[-6.0,-2.6],[-4.2,-5.9],[-0.2,-7.3],[3.9,-6.3],
        [5.5,-4.2],[3.4,-4.3],[0.4,-5.3],[-3.2,-4.4],[-4.9,-1.8],[-4.9,0.8]];
      fillPoly(c,shellPts,shell,true);
      c.fillStyle=shellD;c.globalAlpha=0.85;
      pathPoly(c,[[-6.1,1.8],[-6.0,-2.6],[-4.4,-3.4],[-4.9,0.8]],true);c.fill();
      c.globalAlpha=1;
      c.strokeStyle=pal.accent;c.lineWidth=1.15;c.lineCap="round";
      c.beginPath();c.moveTo(-4.9,-4.6);c.quadraticCurveTo(-0.4,-6.6,4.3,-5.2);c.stroke();
      // trilho lateral + lanterninha
      c.fillStyle=shellD;rr(c,-4.9,-2.7,4.4,1.9,0.9);c.fill();
      c.fillStyle=pal.lights;c.beginPath();c.arc(-1.35,-1.75,0.85,0,6.29);c.fill();
      // presilha do queixo
      c.strokeStyle="#241d16";c.lineWidth=1.35;
      c.beginPath();c.moveTo(-3.9,0.7);c.quadraticCurveTo(-0.6,6.3,3.3,5.3);c.stroke();
      if(helmet==="crista"){
        fillPoly(c,[[-4.4,-5.4],[-1.8,-10.6],[1.8,-10.9],[4.6,-6.4],[2.2,-6.9],
          [-0.6,-8.6],[-2.8,-6.8]],pal.accent,false);
        c.fillStyle=pal.accentDark;
        pathPoly(c,[[-4.4,-5.4],[-2.8,-6.8],[-0.6,-8.6],[-1.8,-10.6]],false);c.fill();
      }
      if(helmet==="fechado"){
        // placa facial com visor (só quando o jogador escolhe fechado)
        fillPoly(c,[[1.4,-4.9],[5.6,-4.0],[6.1,1.2],[5.4,5.4],[2.2,6.3],[0.6,2.6],[0.9,-2.2]],
          shell,true);
        fillPoly(c,[[1.7,-3.0],[5.75,-2.5],[5.95,-0.3],[1.8,0.1]],pal.visor,true);
        c.fillStyle=pal.lights;rr(c,2.5,-2.25,3.1,1.15,0.55);c.fill();
        c.fillStyle=shellD;
        for(let vi=0;vi<3;vi++)c.fillRect(3.1+vi*1.05,3.1,0.66,2.0);
      }
    }
  }
  if(kind==="ninja"&&helmet==="crista"){
    fillPoly(c,[[-4.2,-5.6],[-1.4,-10.2],[2.2,-10.4],[4.4,-6.6],[1.8,-7.0],
      [-0.8,-8.4],[-2.8,-6.9]],pal.accent,false);
  }
  drawFemaleHeadTop(c,f,pose,pal,detail);
  // antena (personalização)
  if(look.antenna!=="sem"){
    const ah=look.antenna==="longa"?13.5:8.5;
    const swayA=Math.sin(state.time*5+(f.idx||0))*1.4;
    const drawAnt=(ax2,ay2)=>{
      c.strokeStyle=pal.metalDark;c.lineWidth=1.35;c.lineCap="round";
      c.beginPath();c.moveTo(ax2,ay2);
      c.quadraticCurveTo(ax2-2.2,ay2-ah*0.6,ax2-3.4+swayA,ay2-ah);c.stroke();
      const blink=0.55+0.45*Math.abs(Math.sin(state.time*3.4+(f.idx||0)));
      c.globalAlpha*=blink;c.fillStyle=pal.lights;
      c.beginPath();c.arc(ax2-3.4+swayA,ay2-ah-0.8,1.65,0,6.29);c.fill();
      c.globalAlpha/=blink;
    };
    if(look.antenna==="dupla"){drawAnt(-4.4,-4.6);drawAnt(-1.4,-6.2);}
    else drawAnt(-3.6,-5.2);
  }
  c.restore();
}
function rigBodyScale(pose){
  const sy=1-0.06*pose.land+0.045*pose.takeoff;
  return {x:1+(1-sy)*0.75,y:sy};
}

// ---- espada sacada (v0.9): lâmina de verdade na mão da frente ----
// Nada de círculo solto: bainha nas costas, saque, corte com rastro atrás
// da lâmina e guarda suave. Variações por personagem mantêm a leitura de
// espada (katana, energia, mecânica, curva, orgânica).
// Bots mantêm a espada atual por personagem (katana, energia, mecânica,
// curva, orgânica); humanos usam a coleção chunky abaixo. Mesmo dano,
// alcance e recarga p/ os 12 modelos (só visual/coreografia muda).
function botSwordStyle(f,pal){
  const kind=characterOf(f);
  const base={len:58,width:5.2,curve:2.6,edge:"#ffffff",core:"#7df3ff",metal:"#dbeafe",dark:"#334155",guard:"#ffb35c",grip:"#1f2937",jagged:false,segments:false};
  if(kind==="ninja")return Object.assign(base,{len:61,width:4.2,curve:6.0,core:"#c4b5fd",metal:"#ede9fe",guard:"#7c3aed",grip:"#17102e"});
  if(kind==="alienigena")return Object.assign(base,{len:59,width:4.8,curve:9.0,core:"#e879f9",metal:"#f5d0fe",guard:"#a855f7",grip:"#3b0764"});
  if(kind==="robo")return Object.assign(base,{len:54,width:6.8,curve:0.7,core:"#ffb020",metal:"#cbd5e1",dark:"#475569",guard:"#f59e0b",grip:"#111827",segments:true});
  if(kind==="ciborgue")return Object.assign(base,{len:58,width:5.3,curve:3.2,core:"#ff5c5c",metal:"#f8fafc",guard:"#dc2626",grip:"#450a0a"});
  if(kind==="mutante"||kind==="zumbi")return Object.assign(base,{len:57,width:6.0,curve:5.2,core:"#a3e635",metal:"#e7e5c8",dark:"#57534e",guard:"#65a30d",grip:"#292524",jagged:true});
  if(kind==="humana")return Object.assign(base,{core:"#ff8fb3",guard:"#ff4d6d"});
  return Object.assign(base,{core:(f.look&&f.look.lights)||"#7df3ff"});
}
function botSwordBladePath(c,st,blade){
  const len=st.len*Math.max(0.06,blade),w=st.width,curve=st.curve;
  c.beginPath();
  c.moveTo(3.2,-w*0.52);
  c.quadraticCurveTo(len*0.52,-w*0.42-curve,len,-curve*0.72); // fio até a ponta
  c.quadraticCurveTo(len*0.58,w*0.52-curve*0.45,3.2,w*0.58); // dorso de volta
  c.closePath();
  return len;
}
function drawBotSword(c,f,pose,pal,detail){
  const sw=pose.sword;if(!sw||sw.blade<=0.03)return;
  const st=botSwordStyle(f,pal);
  c.save();c.globalAlpha*=sw.alpha;
  c.translate(sw.hand[0],sw.hand[1]);c.rotate(sw.angle);
  if(Math.cos(sw.angle)<0)c.scale(1,-1);
  // cabo atrás da mão + pomo (a mão desenhada depois cobre a empunhadura)
  c.fillStyle=st.grip;c.strokeStyle=OUTLINE;c.lineWidth=0.9;
  rr(c,-12.5,-2.8,16,5.6,2.6);c.fill();c.stroke();
  c.strokeStyle="rgba(255,255,255,0.38)";c.lineWidth=0.75;
  for(let i=0;i<4;i++){c.beginPath();c.moveTo(-8.6+i*2.7,-2.0);c.lineTo(-7.4+i*2.7,2.0);c.stroke();}
  c.fillStyle=st.guard;c.beginPath();c.arc(-13.6,0,3.9,0,6.29);c.fill();c.stroke();
  c.fillStyle=st.core;c.beginPath();c.arc(-13.6,0,1.55,0,6.29);c.fill();
  // lâmina detalhada: corpo metálico, fio claro, sulco de energia e ponta
  const len=botSwordBladePath(c,st,sw.blade);
  if(perfFx()>=PERF_CFG.shadowCutFx)drawGlow(c,32,0,42,st.width*2.4,st.core,0.45);
  c.fillStyle=linGrad(c,0,-st.width,0,st.width,0,st.edge,0.42,st.metal,1,st.dark);
  c.fill();
  c.strokeStyle="rgba(8,6,24,0.78)";c.lineWidth=0.95;botSwordBladePath(c,st,sw.blade);c.stroke();
  // fio luminoso
  c.strokeStyle=st.edge;c.lineWidth=1.05;c.lineCap="round";
  c.beginPath();c.moveTo(4.2,-st.width*0.46);
  c.quadraticCurveTo(len*0.52,-st.width*0.36-st.curve,len-1.2,-st.curve*0.72);c.stroke();
  // sulco/energia central
  c.strokeStyle=st.core;c.lineWidth=1.9;
  c.beginPath();c.moveTo(6,0.15);
  c.quadraticCurveTo(len*0.52,-st.curve*0.62,Math.max(7,len-6),-st.curve*0.68);c.stroke();
  if(st.segments){
    c.strokeStyle="rgba(15,23,42,0.72)";c.lineWidth=1.0;
    for(let x=11;x<len-5;x+=8){c.beginPath();c.moveTo(x,-st.width*0.52-st.curve*x/len);c.lineTo(x+2.2,st.width*0.52-st.curve*x/len);c.stroke();}
  }
  if(st.jagged){
    c.fillStyle=st.metal;c.strokeStyle="rgba(8,6,24,0.65)";c.lineWidth=0.7;
    for(let x=12;x<len-7;x+=8){
      const y=st.width*0.48-st.curve*x/len;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+3.2,y+3.0);c.lineTo(x+5.6,y-0.4);c.closePath();c.fill();c.stroke();
    }
  }
  // guarda perpendicular entre cabo e lâmina
  c.fillStyle=st.guard;c.strokeStyle=OUTLINE;c.lineWidth=0.9;
  rr(c,0.8,-8.6,4.4,17.2,2.0);c.fill();c.stroke();
  c.fillStyle=st.core;c.beginPath();c.arc(3.0,0,2.0,0,6.29);c.fill();
  c.restore();
}
function swordStyle(f,pal){
  const model=swordModelFor(f);
  if(!model)return botSwordStyle(f,pal);
  const m=SWORD_IDS.indexOf(model)+1;
  const base=[
   {len:62,width:13,curve:3,metal:"#dbe7f5",light:"#ffffff",dark:"#7f93ad",edge:"#eaf7ff",glow:"#22d3ee",guard:"#26314d",grip:"#17142a",gem:"#22d3ee",kind:"sword"},
   {len:74,width:10,curve:4,metal:"#e6eef9",light:"#ffffff",dark:"#8296b2",edge:"#f2fbff",glow:"#38bdf8",guard:"#26314d",grip:"#1b1830",gem:"#38bdf8",kind:"long"},
   {len:64,width:19,curve:2,metal:"#596579",light:"#aebdd2",dark:"#232b3d",edge:"#d7e6f7",glow:"#ff8a2a",guard:"#1d2436",grip:"#2a1a12",gem:"#22d3ee",kind:"heavy"},
   {len:58,width:9,curve:5,metal:"#38bdf8",light:"#cffafe",dark:"#0369a1",edge:"#ffffff",glow:"#00c8ff",guard:"#172554",grip:"#111827",gem:"#67e8f9",kind:"dual"},
   {len:66,width:15,curve:5,metal:"#c084fc",light:"#fae8ff",dark:"#7e22ce",edge:"#fae8ff",glow:"#c026d3",guard:"#3b1163",grip:"#1e1033",gem:"#e879f9",kind:"magic"},
   {len:64,width:16,curve:3,metal:"#f97316",light:"#fde68a",dark:"#991b1b",edge:"#fff7cc",glow:"#ff5a00",guard:"#451a03",grip:"#2a1206",gem:"#fbbf24",kind:"fire"},
   {len:64,width:13,curve:4,metal:"#374151",light:"#9ca3af",dark:"#0b0f1a",edge:"#ff2d3f",glow:"#e11d48",guard:"#111827",grip:"#170b12",gem:"#fb7185",kind:"tactical"},
   {len:64,width:14,curve:6,metal:"#65a30d",light:"#d9f99d",dark:"#14532d",edge:"#a3e635",glow:"#84cc16",guard:"#12351f",grip:"#101f14",gem:"#bef264",kind:"poison"},
   {len:76,width:21,curve:2,metal:"#4b5563",light:"#cbd5e1",dark:"#111827",edge:"#ff2d3f",glow:"#dc2626",guard:"#111827",grip:"#2a0d12",gem:"#ef4444",kind:"giant"},
   {len:68,width:16,curve:7,metal:"#f8fafc",light:"#ffffff",dark:"#b45309",edge:"#fff7cc",glow:"#f59e0b",guard:"#d97706",grip:"#3a2405",gem:"#22d3ee",kind:"legendary"},
   {len:58,width:17,curve:34,metal:"#6d28d9",light:"#c4b5fd",dark:"#1e1033",edge:"#e9d5ff",glow:"#9333ea",guard:"#1e1033",grip:"#140b26",gem:"#c084fc",kind:"scythe"},
   {len:56,width:16,curve:31,metal:"#a5f3fc",light:"#ffffff",dark:"#155e75",edge:"#ecfeff",glow:"#22d3ee",guard:"#164e63",grip:"#10233a",gem:"#67e8f9",kind:"scythe"}][m-1];
  return Object.assign({model,modelIndex:m,chunky:true},base);
}
function smooth01(x){x=clamp(x,0,1);return x*x*(3-2*x);}
function swordCenterY(st,t){
  if(st.kind==="scythe")return -st.curve*Math.pow(t,1.45);
  if(st.kind==="legendary")return -st.curve*Math.sin(t*Math.PI*0.72);
  return -st.curve*t*t;
}
function swordHalfWidth(st,t){
  let w=st.width*0.5;
  if(st.kind==="heavy"||st.kind==="giant")w*=0.92+0.16*Math.sin(Math.min(1,t*1.15)*Math.PI*0.55);
  else if(st.kind==="magic")w*=0.78+0.42*Math.sin(t*Math.PI*0.78);
  else if(st.kind==="legendary")w*=0.72+0.58*Math.sin(Math.min(1,t*1.08)*Math.PI*0.66);
  else if(st.kind==="scythe")w*=0.58+0.72*Math.sin(Math.min(1,t*1.05)*Math.PI*0.64);
  else w*=1-0.22*t;
  const tipT=st.kind==="scythe"?0.88:0.90;
  if(t>tipT)w*=Math.max(0.05,(1-t)/(1-tipT));
  return Math.max(0.7,w);
}
function swordEdgeOffset(st,t,side){
  let y=swordCenterY(st,t)+side*swordHalfWidth(st,t);
  if(side<0&&(st.kind==="poison"))y-=((Math.floor(t*18)%2)?2.4:0.4); // serrilha
  if(side<0&&(st.kind==="fire"))y-=Math.abs(Math.sin(t*22))*3.2;      // chamas facetadas
  if(side<0&&(st.kind==="magic"))y-=((Math.floor(t*10)%2)?1.8:0);    // cristal
  return y;
}
function swordBladePath(c,st,blade){
  const len=st.len*Math.max(0.05,blade),N=34;
  c.beginPath();
  for(let i=0;i<=N;i++){const t=i/N,x=4+(len-4)*t,y=swordEdgeOffset(st,t,-1);
    i?c.lineTo(x,y):c.moveTo(x,y);}
  for(let i=N;i>=0;i--){const t=i/N,x=4+(len-4)*t,y=swordEdgeOffset(st,t,1);c.lineTo(x,y);}
  c.closePath();return len;
}
function swordSidePath(c,st,blade,side,from,to){
  const len=st.len*Math.max(0.05,blade),N=30;c.beginPath();
  for(let i=0;i<=N;i++){const t=from+(to-from)*i/N,x=4+(len-4)*t,
    y=side===0?swordCenterY(st,t):swordEdgeOffset(st,t,side)*0.92+swordCenterY(st,t)*0.08;
    i?c.lineTo(x,y):c.moveTo(x,y);}
}
function drawSwordParticles(c,st,sw){
  if(spriteBaking)return;
  if(sw.phase!=="cortando"&&sw.phase!=="terminando")return;
  // partículas só no impacto/follow-through, não o corte inteiro
  if(sw.progress<0.60||sw.progress>0.78)return;
  const seed=(st.modelIndex||1)*17;
  c.save();c.globalAlpha*=0.9;
  for(let i=0;i<18;i++){
    const t=((i*37+seed)%83)/83, x=8+st.len*t*sw.blade;
    const y=swordCenterY(st,t)-swordHalfWidth(st,t)-2-((i*29)%13);
    const r=1.4+((i*13)%4)*0.55;
    c.fillStyle=i%3?st.glow:st.light;
    if(st.kind==="fire"){c.beginPath();c.moveTo(x-r,y+r);c.quadraticCurveTo(x,y-r*2.4,x+r,y+r);c.closePath();c.fill();}
    else if(st.kind==="poison"){c.beginPath();c.ellipse(x,y+r,r*0.75,r*1.25,0,0,6.29);c.fill();}
    else if(st.kind==="magic"||st.kind==="legendary"){
      c.save();c.translate(x,y);c.rotate(i*0.7);c.fillRect(-r,-r*0.35,r*2,r*0.7);c.fillRect(-r*0.35,-r,r*0.7,r*2);c.restore();
    }else{c.beginPath();c.arc(x,y,r*0.75,0,6.29);c.fill();}
  }
  c.restore();
}
function drawSwordTrail(c,f,pose,pal){
  if(spriteBaking)return;
  const sw=pose.sword;if(!sw||sw.phase!=="cortando"&&sw.phase!=="terminando")return;
  const st=swordStyle(f,pal);
  if(!st.chunky){
    // bot: rastro atual (fantasmas colados na lâmina)
    c.save();c.globalAlpha*=sw.alpha;
    for(let i=5;i>=1;i--){
      c.save();c.translate(sw.hand[0],sw.hand[1]);
      c.rotate(sw.angle-pose.dir*i*0.22);
      c.globalAlpha*=0.30*(1-i/8);
      c.fillStyle=st.core;botSwordBladePath(c,st,sw.blade);c.fill();
      c.restore();
    }
    c.restore();return;
  }
  // coleção chunky: faixa de luz em arco atrás do fio — nenhuma cópia
  // da lâmina (correção aprovada; cópias davam sensação de duplicação)
  const baseAlpha=c.globalAlpha;
  const ribbon=(one,sign)=>{
    const sweep=1.05, r0=st.len*0.42, r1=st.len*1.02;
    const a1=one.angle, a0=one.angle-pose.dir*sign*sweep;
    c.save();c.translate(one.hand[0],one.hand[1]);
    for(let i=0;i<14;i++){
      const t0=i/14,t1=(i+1)/14;
      c.globalAlpha=baseAlpha*sw.alpha*0.30*Math.pow(t0,1.6);
      c.fillStyle=i>10?st.light:st.glow;
      c.beginPath();
      c.arc(0,0,r1,a0+(a1-a0)*t0,a0+(a1-a0)*t1,pose.dir*sign<0);
      c.arc(0,0,r0,a0+(a1-a0)*t1,a0+(a1-a0)*t0,pose.dir*sign>0);
      c.closePath();c.fill();
    }
    c.restore();
  };
  c.save();ribbon(sw,1);if(sw.second)ribbon(sw.second,-1);c.restore();
}
function drawScabbard(c,f,pose,pal){
  const sw=pose.sword;if(!sw)return;
  const model=swordModelFor(f);
  if(model&&(model==="dupla-ion"||model==="foice-sombria"||model==="foice-lunar"))return;
  if(!model){
    // bot: bainha diagonal atual nas costas
    const dirB=pose.dir;
    c.save();c.globalAlpha*=0.92*sw.alpha;
    c.translate(pose.shoulderC[0]-dirB*6.8,pose.shoulderC[1]+2.5);
    c.rotate(dirB>0?2.28:Math.PI-2.28);
    c.fillStyle="#141b33";c.strokeStyle=pal.accent;c.lineWidth=1.15;
    rr(c,0,-3.1,34,6.2,3);c.fill();c.stroke();
    c.fillStyle=pal.accent;c.fillRect(3,-3.1,3.2,6.2);c.fillRect(27,-3.1,3.2,6.2);
    c.restore();return;
  }
  const st=swordStyle(f,pal),dir=pose.dir;
  c.save();c.globalAlpha*=0.96*sw.alpha;c.lineCap="round";
  c.translate(pose.hip[0]-dir*5,pose.hip[1]+5);c.rotate(dir>0?0.38:Math.PI-0.38);
  c.strokeStyle="#100b22";c.lineWidth=9;c.beginPath();c.moveTo(0,0);c.lineTo(38,-3);c.stroke();
  c.strokeStyle=st.guard;c.lineWidth=6;c.beginPath();c.moveTo(0,0);c.lineTo(38,-3);c.stroke();
  c.strokeStyle=st.glow;c.lineWidth=1.6;c.beginPath();c.moveTo(2,-2);c.lineTo(36,-5);c.stroke();
  c.fillStyle=st.gem;c.beginPath();c.arc(2,0,2.6,0,6.29);c.fill();c.restore();
}
function drawChunkyGuard(c,st){
  const gw=st.kind==="giant"?15:st.kind==="heavy"?13.5:st.kind==="scythe"?9:11.5;
  c.save();c.lineJoin="round";
  if(st.kind==="legendary"){ // guarda alada dourada
    c.fillStyle="#fbbf24";c.strokeStyle="#120b1e";c.lineWidth=2.4;
    for(const s of[-1,1]){c.beginPath();c.moveTo(2,s*3);c.quadraticCurveTo(-3,s*15,-10,s*20);
      c.quadraticCurveTo(-1,s*18,4,s*12);c.quadraticCurveTo(0,s*17,7,s*15);c.lineTo(6,s*4);c.closePath();c.fill();c.stroke();}
  }
  c.fillStyle=st.guard;c.strokeStyle="#0d0918";c.lineWidth=2.6;
  rr(c,-1,-gw,8,gw*2,3.4);c.fill();c.stroke();
  c.fillStyle=st.dark;rr(c,1,-gw+2,3.2,gw*2-4,2.4);c.fill();
  for(const yy of[-gw,gw]){c.fillStyle=st.guard;c.beginPath();c.arc(3,yy,3.3,0,6.29);c.fill();c.stroke();
    c.fillStyle=st.glow;c.beginPath();c.arc(3,yy,1.7,0,6.29);c.fill();}
  // gema central em losango
  c.fillStyle=st.gem;c.strokeStyle="#0d0918";c.lineWidth=1.8;
  c.beginPath();c.moveTo(3,-5.2);c.lineTo(7.4,0);c.lineTo(3,5.2);c.lineTo(-1.4,0);c.closePath();c.fill();c.stroke();
  c.fillStyle="rgba(255,255,255,.9)";c.beginPath();c.arc(1.8,-2,1.35,0,6.29);c.fill();
  c.restore();
}
function drawSword(c,f,pose,pal,detail,one){
  const sw=one||pose.sword;if(!sw||sw.blade<=0.03)return;const st=swordStyle(f,pal);
  if(!st.chunky){drawBotSword(c,f,pose,pal,detail);return;}
  c.save();c.globalAlpha*=sw.alpha;c.translate(sw.hand[0],sw.hand[1]);c.rotate(sw.angle);
  if(Math.cos(sw.angle)<0)c.scale(1,-1);
  c.translate(8,0); // mão no meio do cabo, guarda à frente dos dedos
  const gripLen=st.kind==="scythe"?20:st.kind==="giant"?18:16;
  // cabo grosso com faixas e pomo grande
  c.lineCap="round";c.strokeStyle="#0d0918";c.lineWidth=10.5;c.beginPath();
  c.moveTo(2,0);c.quadraticCurveTo(-gripLen*0.55,1.4,-gripLen,3.2);c.stroke();
  c.strokeStyle=st.grip;c.lineWidth=7.6;c.beginPath();
  c.moveTo(2,0);c.quadraticCurveTo(-gripLen*0.55,1.4,-gripLen,3.2);c.stroke();
  c.strokeStyle=st.glow;c.lineWidth=1.7;
  for(let i=0;i<4;i++){const gx=-gripLen+3+i*(gripLen-5)/3.2;
    c.beginPath();c.moveTo(gx,-2.5+i*0.55);c.lineTo(gx+2.2,4.6+i*0.55);c.stroke();}
  c.fillStyle=st.guard;c.strokeStyle="#0d0918";c.lineWidth=2.4;
  c.beginPath();c.arc(-gripLen-1.5,3.6,4.0,0,6.29);c.fill();c.stroke();
  c.fillStyle=st.gem;
  c.beginPath();c.arc(-gripLen-1.5,3.6,2.2,0,6.29);c.fill();
  // lâmina larga facetada: base, faceta clara, faceta escura, fio brilhante
  const len=swordBladePath(c,st,sw.blade);
  if(perfFx()>=PERF_CFG.shadowCutFx)drawGlow(c,36,0,48,st.width*2.6,st.glow,0.5);
  c.fillStyle=linGrad(c,0,-st.width,0,st.width,0,st.light,0.38,st.metal,0.72,st.dark,1,st.metal);
  c.fill();
  // faceta superior clara
  c.save();swordBladePath(c,st,sw.blade);c.clip();c.globalAlpha*=0.55;c.fillStyle=st.light;
  c.beginPath();c.moveTo(4,-st.width);c.lineTo(len,-st.curve-st.width*0.25);
  c.lineTo(len,swordCenterY(st,1));c.lineTo(4,0);c.closePath();c.fill();
  c.globalAlpha/=0.55;c.globalAlpha*=0.34;c.fillStyle=st.dark;
  c.beginPath();c.moveTo(4,2);c.lineTo(len,swordCenterY(st,1)+2);c.lineTo(len,st.width);c.lineTo(4,st.width);
  c.closePath();c.fill();c.restore();
  c.strokeStyle="#0d0918";c.lineWidth=2.7;c.lineJoin="round";
  swordBladePath(c,st,sw.blade);c.stroke();
  c.lineCap="round";c.strokeStyle=st.edge;c.lineWidth=2.6;
  swordSidePath(c,st,sw.blade,-1,0.03,0.99);c.stroke();
  c.strokeStyle="rgba(13,9,24,.72)";c.lineWidth=2.1;
  swordSidePath(c,st,sw.blade,0,0.08,0.88);c.stroke(); // sulco central grosso
  c.strokeStyle=st.glow;c.globalAlpha*=0.75;c.lineWidth=1.25;
  swordSidePath(c,st,sw.blade,0,0.12,0.84);c.stroke();c.globalAlpha/=0.75;
  drawSwordParticles(c,st,sw);
  drawChunkyGuard(c,st);
  c.restore();
}
let auraMaskRendering=false; // ligado ao renderizar a mascara da aura
let spriteBaking=false; // bake de sprite: sem clarão/rastro/tintura dinâmicos
// Desenha o lutador inteiro no espaço local (pés em y=31). É o único
// caminho de desenho dos personagens: gameplay, prévia e retrato.
function drawRigFigure(c,f,pose){
  const pal=charPalette(f);
  const detail=settings.quality!=="performance";
  const bs=rigBodyScale(pose);
  c.save();
  c.globalAlpha*=pose.alpha;
  c.translate(0,CHAR_SOLE_Y);
  c.scale(pose.scaleMul*bs.x,pose.scaleMul*bs.y);
  c.translate(0,-CHAR_SOLE_Y);
  drawFemaleBack(c,f,pose,pal,detail);
  drawBackpack(c,f,pose,pal,detail);
  drawScabbard(c,f,pose,pal);
  drawLeg(c,f,pose,pal,0,detail);          // perna de trás (mais escura)
  drawTorso(c,f,pose,pal,detail);
  drawArm(c,f,pose,pal,0,detail);          // braço de trás até a empunhadura
  drawHand(c,pose,pal,0,detail);
  drawHead(c,f,pose,pal,detail);
  drawLeg(c,f,pose,pal,1,detail);          // perna da frente
  // arma na empunhadura, girando com a mira sem ficar de cabeça para baixo
  if((f.alive||pose.deathP<0.9)&&!pose.turret&&!(pose.sword&&pose.sword.second)){
    c.save();
    c.translate(pose.grip[0]+Math.cos(pose.gunAngle)*GUN_ORIGIN_AHEAD,
                pose.grip[1]+Math.sin(pose.gunAngle)*GUN_ORIGIN_AHEAD);
    c.rotate(pose.gunAngle);
    if(Math.cos(pose.gunAngle)<0)c.scale(1,-1);
    drawGunShape(c,f.weapon,FIGHTER_GUN_SCALE,f.look);
    if((f.reloadT||0)>0&&f.alive){
      // carregador cai do encaixe real daquela arma (privado.10)
      const rp=reloadProgress(f),drop=Math.sin(clamp(rp*1.15,0,1)*Math.PI)*9.5;
      const mg=weaponGrips(f.weapon).mag;
      const mx0=mg[0]*FIGHTER_GUN_SCALE-3.2,my0=mg[1]*FIGHTER_GUN_SCALE*0.94-2+drop;
      c.fillStyle="#22223e";rr(c,mx0,my0,6.4,10.2,2);c.fill();
      c.strokeStyle=OUTLINE;c.lineWidth=0.9;rr(c,mx0,my0,6.4,10.2,2);c.stroke();
      c.fillStyle="#ffd76a";c.fillRect(mx0+1.7,my0+1.8,3.1,2.4);
    }
    if(!spriteBaking&&(f.muzzle||0)>0&&f.alive){
      const mx=WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE+1;
      const fl=16+Math.sin(state.time*90+(f.idx||0)*7)*5;
      c.fillStyle="rgba(255,150,50,0.75)";
      c.beginPath();c.arc(mx+3,0,6.4,0,6.29);c.fill();
      c.fillStyle="rgba(255,224,140,0.96)";
      c.beginPath();
      c.moveTo(mx,-5.4);c.lineTo(mx+fl,0);c.lineTo(mx,5.4);c.lineTo(mx+4.7,0);
      c.closePath();c.fill();
      c.fillStyle="rgba(255,255,255,0.95)";
      c.beginPath();c.moveTo(mx,-2.4);c.lineTo(mx+fl*0.55,0);c.lineTo(mx,2.4);
      c.closePath();c.fill();
    }
    c.restore();
  }
  drawSwordTrail(c,f,pose,pal);
  if(pose.sword&&pose.sword.second){drawSword(c,f,pose,pal,detail,pose.sword.second);drawHand(c,pose,pal,0,detail);}
  drawArm(c,f,pose,pal,1,detail);          // braço da frente (apoio ou espada)
  drawSword(c,f,pose,pal,detail);
  drawHand(c,pose,pal,1,detail);
  // gelo/dano tingem a silhueta real do corpo (mascara), sem poligono
  if(!auraMaskRendering&&!spriteBaking&&((f.slowT||0)>0||(f.hurtFlash||0)>0)){
    if((f.slowT||0)>0)drawMaskContour(c,f,"rgba(155,233,255,1)",0.34,0);
    if((f.hurtFlash||0)>0)
      drawMaskContour(c,f,"rgba(255,59,59,1)",clamp(f.hurtFlash/160,0,1)*0.34,0);
  }
  c.restore();
}
// Contorno do corpo na pose atual, a partir das partes do rig (aura
// segunda pele, proteção de renascimento). Sem bolha/círculo.
function rigOutlinePoints(f,pose){
  pose=pose||fighterRigPose(f);
  const dir=pose.dir;
  const legs=[0,1].sort((a,b)=>(pose.feet[b][0]-pose.feet[a][0])*dir);
  const front=legs[0],back=legs[1];
  const gunTipDist=GUN_ORIGIN_AHEAD+WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE;
  const gunTip=[pose.grip[0]+pose.aimVec[0]*gunTipDist,
                pose.grip[1]+pose.aimVec[1]*gunTipDist];
  const mid=[(pose.hip[0]+pose.shoulderC[0])/2,(pose.hip[1]+pose.shoulderC[1])/2];
  const pts=[
    [pose.headC[0]-dir*1.5,pose.headC[1]-7.6],
    [pose.headC[0]+dir*5.2,pose.headC[1]-4.6],
    [pose.headC[0]+dir*7.0,pose.headC[1]+0.6],
    [pose.shoulderFront[0]+dir*5.4,pose.shoulderFront[1]+3.4],
    [pose.hands[1][0]+dir*3.4,pose.hands[1][1]-4.6],
    gunTip,
    [pose.hands[0][0]+dir*2.4,pose.hands[0][1]+6.4],
    [pose.hip[0]+dir*7.2,pose.hip[1]+3.5],
    [pose.knees[front][0]+dir*4.6,pose.knees[front][1]],
    [pose.feet[front][0]+dir*9.2,CHAR_SOLE_Y+0.6],
    [pose.feet[front][0]-dir*4.6,CHAR_SOLE_Y+0.8],
    [pose.feet[back][0]+dir*6.5,CHAR_SOLE_Y+0.8],
    [pose.feet[back][0]-dir*5.2,CHAR_SOLE_Y+0.6],
    [pose.knees[back][0]-dir*4.6,pose.knees[back][1]],
    [pose.hip[0]-dir*7.0,pose.hip[1]+3.0],
    [mid[0]-dir*15.5,mid[1]-4],
    [pose.shoulderBack[0]-dir*6.4,pose.shoulderBack[1]-2.5],
    [pose.headC[0]-dir*7.2,pose.headC[1]-1.5],
  ];
  const bs=rigBodyScale(pose);
  return pts.map(p=>[p[0]*pose.scaleMul*bs.x,
    CHAR_SOLE_Y+(p[1]-CHAR_SOLE_Y)*pose.scaleMul*bs.y]);
}
function makePreviewFighter(look){
  const clean=sanitizeCustom(look||DEFAULT_CUSTOM);
  const type=clean.character==="robo"?"robot":
    (clean.character==="alienigena"||clean.character==="mutante")?"alien":"human";
  const f=makeFighter({name:"Prévia",type,look:clean,swordModel:clean.sword},0);
  f.isPreview=true;
  f.weapon="rifle";
  f.inv.rifle={mag:30,reserve:90,dur:100};
  f.x=0;f.y=0;f.vx=0;f.vy=0;f.onGround=true;f.alive=true;
  f.facing=1;f.aim=-0.10;f.aimPitch=-0.10;
  return f;
}
// Retrato (HUD/personalização): busto do personagem novo, de perfil.
function drawCharacterPortraitVector(c,lookOrId,x,y,r){
  const look=typeof lookOrId==="string"
    ?Object.assign({},DEFAULT_CUSTOM,{character:lookOrId,
        gender:lookOrId==="humana"?"f":"m",
        bodyType:lookOrId==="humana"?"f":"m"})
    :(lookOrId||DEFAULT_CUSTOM);
  const f=makePreviewFighter(look);
  f.aim=0.42;f.aimPitch=0.42;
  const pose=fighterRigPose(f);
  c.save();
  c.beginPath();c.arc(x,y,r,0,6.29);c.clip();
  const pal=charPalette(f);
  c.fillStyle=shade(pal.armor.startsWith("#")?pal.armor:"#888888",0.42);
  c.fillRect(x-r,y-r,r*2,r*2);
  c.fillStyle="rgba(255,255,255,0.16)";
  c.beginPath();c.arc(x-r*0.35,y-r*0.45,r*0.75,0,6.29);c.fill();
  const s=r/15.5;
  c.translate(x-pose.headC[0]*s,y-r*0.16-pose.headC[1]*s);
  c.scale(s,s);
  drawRigFigure(c,f,pose);
  c.restore();
  c.strokeStyle="rgba(160,240,255,0.75)";c.lineWidth=Math.max(1.2,r*0.07);
  c.beginPath();c.arc(x,y,r-0.8,0,6.29);c.stroke();
  return true;
}

const _portraitCache=makeLru(48,6*1024*1024);
function drawCharacterPortrait(c,lookOrId,x,y,r){
  const look=typeof lookOrId==="string"
    ?Object.assign({},DEFAULT_CUSTOM,{character:lookOrId,
        gender:lookOrId==="humana"?"f":"m",
        bodyType:lookOrId==="humana"?"f":"m"})
    :(lookOrId||DEFAULT_CUSTOM);
  const rQ=Math.round(r*2)/2;
  const key=lookKey(look)+"|"+rQ+"|"+(settings.quality==="performance"?"p":"q");
  let entry=_portraitCache.get(key);
  if(!entry&&!_bakeAllowed()){
    _bakeBlocked();
    return drawCharacterPortraitVector(c,look,x,y,r);
  }
  if(!entry){
    const SS=settings.quality==="performance"?2:2.5;
    const cv=makeCanvas(rQ*2*SS,rQ*2*SS),g=cv.getContext("2d");
    g.scale(SS,SS);
    drawCharacterPortraitVector(g,look,rQ,rQ,rQ);
    entry={canvas:cv};
    _portraitCache.set(key,entry,canvasBytes(cv));
  }
  c.drawImage(entry.canvas,x-rQ,y-rQ,rQ*2,rQ*2);
  return true;
}
// Modelo grande da prévia de personalização (personagem novo, animado).
function drawCharacterHero(c,look,x,feetY,height,fighter){
  const f=fighter||makePreviewFighter(look);
  if(fighter)f.look=sanitizeCustom(look);
  const pose=fighterRigPose(f);
  const s=height/72.3;
  c.save();
  c.translate(x,feetY-CHAR_SOLE_Y*s);
  c.scale(s,s);
  drawRigFigure(c,f,pose);
  c.restore();
  return true;
}
const MATCH={duration:300};
const state={
  mode:"splash", matchMode:"arena", matchDifficulty:null,
  time:0, timeLeft:MATCH.duration, shake:0, hitmark:0, killmark:0, dmgDir:null, dmgT:0,
  fighters:[], bullets:[], particles:[], texts:[], pickups:[], feed:[], fx:[],
  cam:{x:WORLD.w/2,y:WORLD.h/2}, tie:false, winner:null, winnerTeam:null,
  stats:{shots:0,dmgToPlayer:0,dmgToBots:0},
  teamScore:[0,0], core:null, bases:[], defendZone:null, wave:{n:0,remaining:0,betweenT:0},
  lanRelation:null, // "ally"|"opponent" na partida LAN; null no solo/campanha
  event:null, eventNext:50, lastEventId:null, interactives:[], shortcut:null,
  doors:[], elevators:[], banner:null, gravityWarnT:0, fps:60,
  walls:[], wallIndex:null, traps:[], trapsMapId:null,
};
let player=null;
let cardsSignature="";

// ---------------------------------------------------------------- armadilhas por mapa
// 3 por mapa (24 no total), temáticas, em plataformas reais, longe de
// spawn/pickups/portas/elevadores e sem cobrir a plataforma inteira
// (sempre sobra passagem andando/pulando; nada é sólido). Ciclo
// determinístico pelo relógio da partida: idle -> warning (aviso visual
// + sonoro) -> active (dano por tick, com cooldown por lutador) ->
// cooldown. Como a fase deriva só do relógio (timeLeft sincronizado no
// snapshot LAN; state.time no solo/campanha/ondas), anfitrião e
// convidado veem o mesmo estado sem campo novo no snapshot — e só o
// anfitrião/solo aplica dano (convidado só vê/ouve).
const TRAP_TYPES={
  eletrico:{label:"Piso elétrico",color:"#7df3ff",dark:"#0e4a63",dmg:6,tick:0.6,zoneH:62},
  vapor:   {label:"Vapor pressurizado",color:"#e8f6ff",dark:"#5b7186",dmg:5,tick:0.6,zoneH:104},
  laser:   {label:"Grade de laser",color:"#ff3b5c",dark:"#5c0f22",dmg:8,tick:0.7,zoneH:88},
  espinhos:{label:"Espinhos",color:"#d7dee8",dark:"#3a465c",dmg:7,tick:0.65,zoneH:58},
  toxico:  {label:"Poça tóxica",color:"#a3e635",dark:"#2c4a12",dmg:5,tick:0.6,zoneH:56,slow:true},
  cristal: {label:"Cristais cortantes",color:"#2dd4bf",dark:"#0b3d3a",dmg:7,tick:0.65,zoneH:72},
  gelo:    {label:"Gelo cortante",color:"#a5f3fc",dark:"#155e75",dmg:4,tick:0.6,zoneH:64,slow:true},
  fogo:    {label:"Chamas",color:"#ff8a2a",dark:"#5c2408",dmg:7,tick:0.6,zoneH:86},
  areia:   {label:"Areia movediça quente",color:"#e8b45c",dark:"#6e4a16",dmg:4,tick:0.6,zoneH:52,slow:true},
};
const TRAP_CYCLE={idle:3.4,warning:1.15,active:2.4,cooldown:2.1};
// Posições fixas (centro x, topo da plataforma y, largura). Conferidas
// por teste: dentro de uma plataforma com margem, passagem livre dos
// lados, longe de spawn (>=210), pickups (>=140), portas (>=210),
// elevadores (>=240) e paredes divisórias (>=140).
const TRAP_DEFS_BY_MAP={
  aurora:[
    {type:"eletrico",x:1940,y:600,w:160,name:"Piso elétrico da Engenharia"},
    {type:"laser",x:1550,y:900,w:160,name:"Grade de laser do Hangar"},
    {type:"vapor",x:1480,y:1200,w:160,name:"Vapor da Doca de Carga"}],
  hangar:[
    {type:"vapor",x:2430,y:1390,w:160,name:"Vapor do reator"},
    {type:"eletrico",x:1530,y:720,w:160,name:"Piso elétrico do anel"},
    {type:"laser",x:370,y:510,w:160,name:"Laser de segurança"}],
  neon:[
    {type:"laser",x:1150,y:560,w:160,name:"Laser do terraço"},
    {type:"eletrico",x:2170,y:980,w:160,name:"Cabo neon exposto"},
    {type:"toxico",x:1530,y:1190,w:160,name:"Poça química neon"}],
  gruta:[
    {type:"cristal",x:790,y:1210,w:150,name:"Cristais cortantes"},
    {type:"espinhos",x:1530,y:810,w:160,name:"Estalagmites da gruta"},
    {type:"vapor",x:830,y:410,w:160,name:"Gás da gruta"}],
  gelo:[
    {type:"gelo",x:2120,y:1390,w:160,name:"Gelo cortante"},
    {type:"espinhos",x:930,y:1170,w:160,name:"Espinhos de gelo"},
    {type:"vapor",x:1980,y:730,w:160,name:"Gêiser frio"}],
  deserto:[
    {type:"espinhos",x:1350,y:1400,w:160,name:"Espinhos da colônia"},
    {type:"fogo",x:1490,y:770,w:160,name:"Coletor solar em chamas"},
    {type:"areia",x:3190,y:1400,w:160,name:"Areia movediça quente"}],
  submersa:[
    {type:"toxico",x:1530,y:1400,w:160,name:"Vazamento ácido"},
    {type:"eletrico",x:2330,y:980,w:160,name:"Cabo submerso exposto"},
    {type:"vapor",x:1390,y:180,w:160,name:"Fonte hidrotermal"}],
  cidade:[
    {type:"espinhos",x:530,y:990,w:160,name:"Ferro retorcido"},
    {type:"eletrico",x:1510,y:570,w:160,name:"Cabo caído energizado"},
    {type:"fogo",x:2750,y:780,w:160,name:"Vazamento de gás em chamas"}],
};
function trapsForMap(mapId){
  const defs=TRAP_DEFS_BY_MAP[mapId]||[];
  const mapIdx=Math.max(0,MAPS.findIndex(m=>m.id===mapId));
  return defs.map((d,i)=>{
    const t=TRAP_TYPES[d.type];
    return {id:mapId+"-trap-"+i,mapId,index:i,type:d.type,name:d.name||t.label,
      x:d.x,y:d.y,w:d.w||160,zoneH:t.zoneH,color:t.color,dark:t.dark,
      dmg:t.dmg,tick:t.tick,slow:!!t.slow,
      // defasagem fixa: no relógio 0 todas estão em idle e os avisos
      // não disparam todos juntos
      offset:(i*0.83+mapIdx*0.47)%2.2,_phaseSeen:null};
  });
}
function setupTraps(mapId){
  state.traps=trapsForMap(mapId||currentMap.id);
  state.trapsMapId=mapId||currentMap.id;
  return state.traps;
}
function ensureTraps(){
  if(!state.traps||state.trapsMapId!==currentMap.id)setupTraps(currentMap.id);
  return state.traps;
}
// Relógio das armadilhas: solo/campanha/ondas/anfitrião usam state.time
// (zera no resetMatch). O convidado LAN não avança state.time no update
// dele, então deriva do timeLeft que o snapshot sincroniza — como o
// anfitrião parte de MATCH.duration, MATCH.duration-timeLeft é o mesmo
// tempo decorrido nos dois aparelhos, sem campo novo no snapshot.
function trapClock(){
  if(isLanGuest()&&isFinite(state.timeLeft))
    return Math.max(0,MATCH.duration-state.timeLeft);
  return state.time||0;
}
// Fase pura do ciclo num instante do relógio (testável/preview).
function trapPhaseAt(trap,clock){
  const c=TRAP_CYCLE,period=c.idle+c.warning+c.active+c.cooldown;
  const t=((clock+(trap.offset||0))%period+period)%period;
  if(t<c.idle)return {phase:"idle",t,frac:t/c.idle,period};
  if(t<c.idle+c.warning){
    const wt=t-c.idle;return {phase:"warning",t:wt,frac:wt/c.warning,period};}
  if(t<c.idle+c.warning+c.active){
    const at=t-c.idle-c.warning;return {phase:"active",t:at,frac:at/c.active,period};}
  const ct=t-c.idle-c.warning-c.active;
  return {phase:"cooldown",t:ct,frac:ct/c.cooldown,period};
}
function trapContains(trap,f,padX){
  if(!f||!f.alive)return false;
  const feet=f.y+f.h/2;
  return Math.abs(f.x-trap.x)<=trap.w/2+(padX||0)&&
    feet>trap.y-trap.zoneH&&feet<trap.y+18;
}
// Dano/aviso das armadilhas. authoritative=false (convidado LAN) só
// toca o aviso na transição de fase — o dano vem do anfitrião.
function updateTraps(dt,authoritative){
  const traps=ensureTraps(),clock=trapClock();
  for(const trap of traps){
    const st=trapPhaseAt(trap,clock);
    trap.phase=st.phase;trap.phaseT=st.t;trap.phaseFrac=st.frac;
    if(trap._phaseSeen!==st.phase){
      const first=trap._phaseSeen===null;
      trap._phaseSeen=st.phase;
      if(!first&&player&&(st.phase==="warning"||st.phase==="active")&&
         Math.hypot(player.x-trap.x,player.y-trap.y)<980)
        sfxAt(st.phase==="warning"?"trapWarn":"trapActive",trap.x,trap.y-30,
          st.phase==="warning"?0.95:0.8);
    }
    if(!authoritative||st.phase!=="active"||state.mode!=="playing")continue;
    for(const f of state.fighters){
      if(!f.alive||f.turretId||f.vehicleId)continue; // sentado/pilotando: fora da zona
      if(!trapContains(trap,f,0))continue;
      f._trapNext=f._trapNext||{};
      if(clock<(f._trapNext[trap.id]||0))continue; // cooldown por lutador
      f._trapNext[trap.id]=clock+trap.tick;
      if(trap.slow)f.eventSlowT=Math.max(f.eventSlowT||0,0.85);
      damage(f,trap.dmg,null,null,trap.x,trap.y-26);
      burst(f.x,trap.y-16,7,trap.color,210,0.38,3.2,320);
      if(f.isPlayer)addText(f.x,f.y-72,"⚠ "+trap.name,trap.color,15);
    }
  }
  return traps;
}
// Bot: percebe aviso/ativo perto ou no caminho e desvia, espera na
// borda ou pula por cima. Devolve o movimento ajustado (testável).
function trapBotAvoidance(f,move,goalX,goalY){
  const out={move,wantJump:false,avoiding:false,trapId:null};
  if(!f||!f.alive)return out;
  const clock=trapClock(),feet=f.y+f.h/2;
  for(const trap of ensureTraps()){
    const st=trapPhaseAt(trap,clock);
    const danger=st.phase==="active"||(st.phase==="warning"&&st.frac>0.35);
    if(!danger)continue;
    if(Math.abs(feet-trap.y)>86)continue; // outro andar: não é com ele
    const half=trap.w/2,dx=f.x-trap.x;
    const inside=Math.abs(dx)<=half+16;
    const approaching=move!==0&&Math.sign(move)===-Math.sign(dx||move)&&
      Math.abs(dx)<=half+128;
    if(!inside&&!approaching)continue;
    out.avoiding=true;out.trapId=trap.id;
    const goalInside=Math.abs(goalX-trap.x)<=half&&Math.abs((goalY+f.h/2)-trap.y)<=86;
    const goalBeyond=!goalInside&&Math.sign(goalX-trap.x)!==Math.sign(dx||1)&&
      Math.abs(goalX-trap.x)>half;
    if(inside){
      // sai pela borda mais perto (ou segue p/ o objetivo do outro lado)
      out.move=goalBeyond?Math.sign(goalX-f.x)||move:(dx>=0?1:-1);
      out.wantJump=!!f.onGround;
    }else if(goalInside){
      // objetivo dentro da zona: espera na borda segura, sem entrar
      out.move=Math.abs(dx)>half+72?-Math.sign(dx):0;
    }else if(goalBeyond&&Math.abs(dx)<=half+118){
      out.move=move;out.wantJump=!!f.onGround; // pula por cima
    }else{
      out.move=0; // contorna esperando o ciclo passar
    }
    return out;
  }
  return out;
}
const TRAP_SIGN={eletrico:["⚡","ELÉTRICO"],vapor:["♨","VAPOR"],
  laser:["⌖","LASER"],espinhos:["▲","ESPINHOS"],toxico:["☣","TÓXICO"],
  cristal:["◆","CRISTAL"],gelo:["❄","GELO"],fogo:["♨","FOGO"],
  areia:["◐","AREIA QUENTE"]};
function drawTrapSign(c,trap,st,t){
  // plaquinha no topo da zona: ícone + nome do perigo (legível de longe,
  // sem caixa translúcida cobrindo a ação). Pisca no aviso, vermelha ativa.
  const warn=st.phase==="warning",active=st.phase==="active";
  const sign=TRAP_SIGN[trap.type]||["⚠","PERIGO"];
  const label=sign[1],icon=sign[0];
  c.font="900 10.5px system-ui,sans-serif";
  const tw=Math.max(74,measureTextCached(c,label)+42);
  const cx=trap.x,top=trap.y-trap.zoneH-30;
  const blink=warn?(Math.sin(t*14)>0?1:0.45):1;
  c.save();c.globalAlpha*=blink;
  c.strokeStyle="rgba(10,7,22,0.8)";c.lineWidth=2.6;c.lineCap="round";
  c.beginPath();c.moveTo(cx-tw/2+12,top+19);c.lineTo(cx-tw/2+12,trap.y-4);
  c.moveTo(cx+tw/2-12,top+19);c.lineTo(cx+tw/2-12,trap.y-4);c.stroke();
  c.fillStyle="rgba(8,10,28,0.92)";
  rr(c,cx-tw/2,top,tw,20,9);c.fill();
  c.strokeStyle=active?"#ff3b5c":warn?"#ffb020":trap.color;c.lineWidth=2;
  rr(c,cx-tw/2,top,tw,20,9);c.stroke();
  // triângulo de aviso com o ícone do tipo dentro
  const ix=cx-tw/2+15,iy=top+10;
  fillPoly(c,[[ix,iy-8],[ix+8,iy+6],[ix-8,iy+6]],
    active?"#ff3b5c":warn?"#ffb020":trap.color,false);
  c.fillStyle="#17102e";c.textAlign="center";c.textBaseline="middle";
  c.font="900 9px system-ui,sans-serif";c.fillText(icon,ix,iy+2.5);
  c.fillStyle="#fff";c.textAlign="left";
  c.font="900 10.5px system-ui,sans-serif";
  c.fillText(label,cx-tw/2+27,top+10.5);
  if(warn){ // barra do aviso embutida na plaquinha
    c.fillStyle="rgba(255,255,255,0.18)";
    rr(c,cx-tw/2+5,top+16.5,tw-10,2.6,1.3);c.fill();
    c.fillStyle="#ffb020";
    rr(c,cx-tw/2+5,top+16.5,(tw-10)*clamp(st.frac,0,1),2.6,1.3);c.fill();
  }
  c.restore();
}
function drawTraps(inView){
  const traps=ensureTraps(),clock=trapClock(),t=clock;
  const detail=settings.quality!=="performance";
  for(const trap of traps){
    if(inView&&!inView(trap.x,trap.y-40))continue;
    const st=trapPhaseAt(trap,clock);
    trap.phase=st.phase;trap.phaseT=st.t;trap.phaseFrac=st.frac;
    const x0=trap.x-trap.w/2,x1=trap.x+trap.w/2,y=trap.y;
    const warn=st.phase==="warning",active=st.phase==="active";
    const idle=st.phase==="idle";
    const k=active?1:warn?0.4+0.35*st.frac:0.16;
    const seed=trap.index*37+trap.x*0.01;
    ctx.save();
    ctx.lineJoin="round";ctx.lineCap="round";
    // ---- base mecânica embutida: placa de aço, slots e faixa neon ----
    ctx.fillStyle="rgba(0,0,0,0.35)";
    ctx.beginPath();ctx.ellipse(trap.x,y+4,trap.w/2+4,6,0,0,6.29);ctx.fill();
    const baseGrad=linGrad(ctx,0,y-16,0,y+5,0,"#2c3550",0.55,"#171e33",1,"#0d1224");
    ctx.fillStyle=baseGrad;
    ctx.beginPath();
    ctx.moveTo(x0-3,y+4);ctx.lineTo(x0+5,y-11);ctx.lineTo(x1-5,y-11);
    ctx.lineTo(x1+3,y+4);ctx.closePath();ctx.fill();
    ctx.strokeStyle="rgba(191,252,255,0.35)";ctx.lineWidth=1.4;ctx.stroke();
    // slots escuros de onde sai o efeito
    ctx.fillStyle="#05070f";
    for(let i=0;i<5;i++){
      const sx=x0+16+i*(trap.w-32)/4;
      rr(ctx,sx-11,y-9,22,5,2.5);ctx.fill();
    }
    // faixa neon do tipo + chevrons de perigo só nas pontas
    ctx.globalAlpha=active?1:warn?0.75+0.25*Math.sin(t*13):0.55;
    ctx.fillStyle=trap.color;ctx.fillRect(x0+8,y-4.5,trap.w-16,2.6);
    ctx.globalAlpha=1;
    for(const side of[-1,1]){
      const bx=side<0?x0+2:x1-18;
      ctx.save();ctx.beginPath();ctx.rect(bx,y-11,16,15);ctx.clip();
      for(let i=0;i<3;i++){
        ctx.fillStyle=i%2?"#ffb020":"#111827";
        ctx.beginPath();
        ctx.moveTo(bx+i*8-4,y+4);ctx.lineTo(bx+i*8+2,y-11);
        ctx.lineTo(bx+i*8+8,y-11);ctx.lineTo(bx+i*8+2,y+4);
        ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
    // parafusos da placa
    ctx.fillStyle="#cbd5e1";
    for(const bx of[x0+12,trap.x,x1-12]){
      ctx.beginPath();ctx.arc(bx,y+1,2,0,6.29);ctx.fill();
    }
    // ---- zona: só cantos + brilho no piso (sem caixa translúcida) ----
    const zoneTop=y-trap.zoneH;
    if(warn||active){
      const pulse=warn?0.5+0.5*Math.abs(Math.sin(t*13)):1;
      ctx.globalAlpha=(active?0.30:0.20)*pulse+0.08;
      ctx.fillStyle=trap.color;
      ctx.beginPath();ctx.ellipse(trap.x,y-6,trap.w/2-4,9,0,0,6.29);ctx.fill();
      ctx.globalAlpha=0.55+0.45*pulse;
      ctx.strokeStyle=warn?"#ffb020":trap.color;ctx.lineWidth=2.6;
      for(const side of[-1,1]){
        const cx=side<0?x0+3:x1-3,dir=side<0?1:-1;
        ctx.beginPath();
        ctx.moveTo(cx+dir*17,zoneTop+2);ctx.lineTo(cx,zoneTop+2);
        ctx.lineTo(cx,zoneTop+20);ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx,y-14);ctx.lineTo(cx,zoneTop+26);ctx.stroke();
      }
      ctx.globalAlpha=1;
    }else if(idle&&detail){
      ctx.globalAlpha=0.28;ctx.strokeStyle=trap.color;ctx.lineWidth=1.6;
      for(const side of[-1,1]){
        const cx=side<0?x0+3:x1-3,dir=side<0?1:-1;
        ctx.beginPath();ctx.moveTo(cx+dir*14,zoneTop+2);
        ctx.lineTo(cx,zoneTop+2);ctx.lineTo(cx,zoneTop+16);ctx.stroke();
      }
      ctx.globalAlpha=1;
    }
    // ---- efeito por tipo: silhueta própria, reconhecível de longe ----
    if(trap.type==="eletrico"){
      // bobinas laterais com anéis + arcos ramificados entre placas
      for(const ex of[x0+9,x1-9]){
        ctx.fillStyle="#14213c";ctx.strokeStyle=trap.color;ctx.lineWidth=1.8;
        rr(ctx,ex-7,y-34,14,24,4);ctx.fill();ctx.stroke();
        ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
        for(let i=0;i<3;i++){
          ctx.beginPath();ctx.ellipse(ex,y-28+i*7,6.5,2.6,0,0,6.29);ctx.stroke();
        }
        ctx.fillStyle=active||warn?"#eaffff":trap.color;
        ctx.beginPath();ctx.arc(ex,y-38,3.4,0,6.29);ctx.fill();
      }
      const arcs=active?6:warn?3:1;
      for(let i=0;i<arcs;i++){
        const ax=x0+20+((i*47+Math.floor(t*12)*31)%Math.max(24,trap.w-40));
        const topY=y-16-((i*19)%30)*k-10*k;
        ctx.globalAlpha=0.4+0.6*k;ctx.strokeStyle="#bffcff";
        ctx.lineWidth=active?2.6:1.7;
        ctx.beginPath();ctx.moveTo(ax,y-8);
        ctx.lineTo(ax+((i%2)?9:-9),y-22*k-6);
        ctx.lineTo(ax+((i%2)?-5:5),topY);ctx.stroke();
        if(active&&detail){ // ramificação do arco
          ctx.lineWidth=1.4;ctx.beginPath();
          ctx.moveTo(ax+((i%2)?9:-9),y-22*k-6);
          ctx.lineTo(ax+((i%2)?20:-20),y-30*k-8);ctx.stroke();
        }
      }
      ctx.globalAlpha=1;
      ctx.fillStyle="#eaffff";ctx.font="900 13px system-ui,sans-serif";
      ctx.textAlign="center";
      ctx.globalAlpha=active?0.95:0.5;
      ctx.fillText("⚡",trap.x,y-18);ctx.globalAlpha=1;
    }else if(trap.type==="vapor"){
      // bocais cônicos + colunas de vapor em camadas
      for(let i=0;i<4;i++){
        const bx=x0+22+i*(trap.w-44)/3;
        fillPoly(ctx,[[bx-9,y-6],[bx-4,y-17],[bx+4,y-17],[bx+9,y-6]],
          "#334155",true);
        ctx.fillStyle="#0f172a";ctx.beginPath();
        ctx.ellipse(bx,y-17,4.4,1.8,0,0,6.29);ctx.fill();
      }
      const cols=active?6:warn?4:2;
      for(let i=0;i<cols;i++){
        const cx=x0+18+i*(trap.w-36)/Math.max(1,cols-1);
        for(let j=0;j<3;j++){
          const ph=(t*0.85+i*0.19+j*0.33+seed)%1;
          const py=y-18-ph*(trap.zoneH-26)*k;
          ctx.globalAlpha=(active?0.5:warn?0.34:0.18)*(1-ph*0.6);
          ctx.fillStyle=j===0?"#ffffff":trap.color;
          ctx.beginPath();
          ctx.ellipse(cx+Math.sin(t*3.2+i*2+j)*5,py,
            8+ph*15,7+ph*10,0,0,6.29);ctx.fill();
        }
      }
      ctx.globalAlpha=1;
    }else if(trap.type==="laser"){
      // emissores altos nas pontas + feixes com núcleo branco
      for(const ex of[x0+8,x1-8]){
        ctx.fillStyle="#1c1030";ctx.strokeStyle="#ff3b5c";ctx.lineWidth=2;
        rr(ctx,ex-8,y-trap.zoneH+8,16,trap.zoneH-14,5);ctx.fill();ctx.stroke();
        ctx.fillStyle="#2b1650";rr(ctx,ex-5,y-trap.zoneH+14,10,16,3);ctx.fill();
        for(const hy of[18,42,66]){
          if(hy>trap.zoneH-10)continue;
          ctx.fillStyle=active?"#fff":warn?"#ff8fa5":"rgba(255,59,92,0.45)";
          ctx.beginPath();ctx.arc(ex,y-hy,3.6,0,6.29);ctx.fill();
          ctx.strokeStyle="#ff3b5c";ctx.lineWidth=1.6;
          ctx.beginPath();ctx.arc(ex,y-hy,6,0,6.29);ctx.stroke();
        }
        ctx.fillStyle=active?"#ff3b5c":"#5c0f22";
        ctx.beginPath();ctx.arc(ex,y-trap.zoneH+16,3,0,6.29);ctx.fill();
      }
      for(const hy of[18,42,66]){
        if(hy>trap.zoneH-10)continue;
        if(active||warn){
          ctx.globalAlpha=active?0.5:0.22+0.2*Math.abs(Math.sin(t*13));
          ctx.strokeStyle="#ff3b5c";ctx.lineWidth=7;
          ctx.beginPath();ctx.moveTo(x0+8,y-hy);ctx.lineTo(x1-8,y-hy);ctx.stroke();
          ctx.globalAlpha=active?1:0.65;
          ctx.strokeStyle="#ff5c7a";ctx.lineWidth=3;
          ctx.beginPath();ctx.moveTo(x0+8,y-hy);ctx.lineTo(x1-8,y-hy);ctx.stroke();
          ctx.strokeStyle="#fff";ctx.lineWidth=1.3;
          ctx.beginPath();ctx.moveTo(x0+8,y-hy);ctx.lineTo(x1-8,y-hy);ctx.stroke();
        }else if(detail){
          ctx.globalAlpha=0.3;ctx.strokeStyle="#ff3b5c";ctx.lineWidth=1.4;
          ctx.setLineDash([5,8]);
          ctx.beginPath();ctx.moveTo(x0+8,y-hy);ctx.lineTo(x1-8,y-hy);ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.globalAlpha=1;
    }else if(trap.type==="espinhos"||trap.type==="cristal"||trap.type==="gelo"){
      const n=7,rise=active?1:warn?0.4+0.45*st.frac:0.24;
      for(let i=0;i<n;i++){
        const bx=x0+15+i*(trap.w-30)/(n-1);
        const hgt=(30+((i*29)%19))*rise+5;
        const wdt=trap.type==="cristal"?10:trap.type==="gelo"?8.5:7.5;
        const lean=(i%2?2.6:-2.6);
        const main=trap.type==="espinhos"?"#8fa3bd":
          trap.type==="cristal"?"#14b8a6":"#7dd3fc";
        const light=trap.type==="espinhos"?"#e8eef7":
          trap.type==="cristal"?"#99f6e4":"#e0f7ff";
        // metade escura + metade clara = faceta legível
        fillPoly(ctx,[[bx-wdt,y-6],[bx+lean,y-6-hgt],[bx,y-6]],
          main,false);
        fillPoly(ctx,[[bx,y-6],[bx+lean,y-6-hgt],[bx+wdt,y-6]],
          light,false);
        ctx.strokeStyle="rgba(8,12,26,0.65)";ctx.lineWidth=1.3;
        ctx.beginPath();ctx.moveTo(bx-wdt,y-6);
        ctx.lineTo(bx+lean,y-6-hgt);ctx.lineTo(bx+wdt,y-6);ctx.stroke();
        if(trap.type==="espinhos"&&(active||warn)){
          ctx.fillStyle="#ff3b5c";ctx.beginPath();
          ctx.arc(bx+lean,y-6-hgt+2,2.2,0,6.29);ctx.fill();
        }
        if(detail&&(trap.type!=="espinhos")){
          ctx.strokeStyle="rgba(255,255,255,0.75)";ctx.lineWidth=1.2;
          ctx.beginPath();ctx.moveTo(bx+lean*0.4,y-8-hgt*0.35);
          ctx.lineTo(bx+lean,y-6-hgt*0.86);ctx.stroke();
        }
      }
      if(trap.type==="gelo"){ // geada na base
        ctx.globalAlpha=0.5;ctx.fillStyle="#e0f7ff";
        ctx.beginPath();ctx.ellipse(trap.x,y-6,trap.w/2-12,5,0,0,6.29);ctx.fill();
        ctx.globalAlpha=1;
      }
    }else if(trap.type==="toxico"||trap.type==="areia"){
      const sand=trap.type==="areia";
      // poça brilhante / funil de areia com anéis girando
      ctx.globalAlpha=active?0.92:warn?0.78:0.6;
      ctx.fillStyle=sand?"#c98a2e":trap.dark;
      ctx.beginPath();ctx.ellipse(trap.x,y-6,trap.w/2-6,9,0,0,6.29);ctx.fill();
      ctx.fillStyle=trap.color;
      ctx.beginPath();ctx.ellipse(trap.x,y-7.5,trap.w/2-13,6.4,0,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
      if(sand){
        for(let i=0;i<3;i++){
          const rr2=(trap.w/2-16)*(1-i*0.26);
          ctx.strokeStyle=i%2?"#ffe9c9":"#8a5a16";ctx.lineWidth=2.2;
          ctx.setLineDash([13,9]);ctx.lineDashOffset=t*(26+i*14)*(i%2?-1:1);
          ctx.beginPath();ctx.ellipse(trap.x,y-7-i*3*k,rr2,5.4-i,0,0,6.29);
          ctx.stroke();ctx.setLineDash([]);
        }
        // grãos subindo no redemoinho
        ctx.fillStyle="#ffd76a";
        for(let i=0;i<(active?9:4);i++){
          const ph=(t*1.1+i*0.23+seed)%1;
          const gx=trap.x+Math.sin(ph*9+i*2.4)*(34-ph*22);
          ctx.globalAlpha=0.85*(1-ph);
          ctx.beginPath();ctx.arc(gx,y-10-ph*38*k,2,0,6.29);ctx.fill();
        }
        ctx.globalAlpha=1;
      }else{
        // brilho na superfície + bolhas estourando
        ctx.globalAlpha=0.55;ctx.fillStyle="#ecfccb";
        ctx.beginPath();ctx.ellipse(trap.x-26,y-9,26,2.6,-0.08,0,6.29);ctx.fill();
        ctx.globalAlpha=1;
        const bubbles=active?8:4;
        for(let i=0;i<bubbles;i++){
          const bx=x0+18+((i*41+Math.floor(t*2.4)*17)%Math.max(24,trap.w-36));
          const ph=(t*1.25+i*0.31+seed)%1;
          ctx.globalAlpha=(active?0.9:0.55)*(1-ph*0.7);
          ctx.strokeStyle="#d9f99d";ctx.lineWidth=1.8;
          ctx.beginPath();ctx.arc(bx,y-10-ph*30*k,2.6+ph*4,0,6.29);ctx.stroke();
          ctx.fillStyle="#ecfccb";ctx.beginPath();
          ctx.arc(bx-1.4,y-12-ph*30*k,1.1,0,6.29);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
    }else if(trap.type==="fogo"){
      // grade do queimador + chamas em três camadas
      ctx.fillStyle="#1c0d05";
      for(let i=0;i<6;i++){
        const bx=x0+14+i*(trap.w-28)/5;
        rr(ctx,bx-7,y-10,14,5,2);ctx.fill();
      }
      const flames=active?7:warn?5:2;
      for(let i=0;i<flames;i++){
        const fx=x0+15+i*(trap.w-30)/Math.max(1,flames-1);
        const fh=(40+Math.sin(t*13+i*2.4)*10+((i*19)%15))*k+8;
        const sway=Math.sin(t*9+i*1.7)*4;
        const layer=(w,h,col,alpha)=>{
          ctx.globalAlpha=alpha;ctx.fillStyle=col;
          ctx.beginPath();ctx.moveTo(fx-w,y-7);
          ctx.quadraticCurveTo(fx-w*0.55,y-h*0.6,fx+sway,y-h);
          ctx.quadraticCurveTo(fx+w*0.6,y-h*0.52,fx+w,y-7);
          ctx.closePath();ctx.fill();
        };
        layer(11,fh,"#e83e0c",0.9);
        layer(7.5,fh*0.74,"#ff8a2a",0.95);
        layer(4,fh*0.46,"#ffe9a3",1);
      }
      ctx.globalAlpha=1;
      if(active&&detail){ // fagulhas
        ctx.fillStyle="#ffd76a";
        for(let i=0;i<7;i++){
          const ph=(t*1.6+i*0.29+seed)%1;
          ctx.globalAlpha=0.9*(1-ph);
          ctx.beginPath();
          ctx.arc(x0+18+((i*37)%Math.max(24,trap.w-36))+
            Math.sin(t*7+i)*6,y-16-ph*52,1.8,0,6.29);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
    }
    if(st.phase==="cooldown"&&detail){ // vapor de resfriamento
      ctx.globalAlpha=0.34*(1-st.frac);ctx.fillStyle="#e8f6ff";
      for(let i=0;i<3;i++){
        const cx=x0+28+i*(trap.w-56)/2;
        ctx.beginPath();ctx.ellipse(cx,y-15-st.frac*18,11,7,0,0,6.29);ctx.fill();
      }
      ctx.globalAlpha=1;
    }
    drawTrapSign(ctx,trap,st,t);
    ctx.restore();
  }
  return traps;
}
const TRAPS={types:TRAP_TYPES,cycle:TRAP_CYCLE,defsByMap:TRAP_DEFS_BY_MAP,
  setup:setupTraps,ensure:ensureTraps,update:updateTraps,draw:drawTraps,
  phaseAt:trapPhaseAt,clock:trapClock,forMap:trapsForMap,
  contains:trapContains,botAvoidance:trapBotAvoidance};


function makePickupSlots(){
  const slots=[];
  for(let i=0;i<9;i++)slots.push({kind:"weapon",weapon:null,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<4;i++)slots.push({kind:"health",amount:45,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<3;i++)slots.push({kind:"shield",amount:75,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  for(let i=0;i<3;i++)slots.push({kind:"buff",buff:null,x:0,y:0,active:false,timer:0,bob:rand(0,6.28),pointIdx:-1});
  return slots;
}
function respawnPickup(p){
  const points=p.kind==="weapon"?WEAPON_POINTS:SUPPLY_POINTS;
  if(window.SaltoFeatures&&SaltoFeatures.preparePickup)SaltoFeatures.preparePickup(p);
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
/* Equipes LAN (pós-v0.9.3): o anfitrião escolhe no lobby se o convidado
   é ALIADO ou OPONENTE; features.js guarda em P.lan.relation e sincroniza
   antes do start. Índices: 0 = anfitrião, 1 = convidado na simulação do
   anfitrião (no aparelho do convidado os dois trocam de lugar, por isso
   swapHumans espelha só os dois primeiros — os bots ficam idênticos e o
   snapshot continua autoritativo). Solo/campanha: relation null e o
   teamForIndex clássico manda, sem nenhuma mudança.
   - teams/core: 5x5 sempre; aliado = humanos juntos (3 bots com eles,
     5 contra), oponente = humanos separados (4 bots de cada lado).
   - arena/defend aliado: vira partida de equipe 5x5 (placar de equipe);
     oponente mantém o clássico todos-contra-todos (team null).
   - waves aliado: coop — 2 humanos + 1 bot aliado contra as ondas
     (mesmo tamanho de equipe do solo). Waves oponente: convidado lidera
     o lado das ondas (equipe 1) e anfitrião fica com 2 bots aliados. */
function lanRelationNow(){
  const F=window.SaltoFeatures;
  if(!F||!F.P||!F.P.lan||!F.P.lan.role||!F.P.lan.connected)return null;
  if(F.P.mission||F.P.missionStarting)return null; // campanha nunca é LAN
  return F.P.lan.relation==="ally"?"ally":F.P.lan.relation==="opponent"?"opponent":null;
}
function lanTeamPlan(mode,relation,count,swapHumans){
  if(relation!=="ally"&&relation!=="opponent")return null;
  const n=Math.max(2,count||10),plan=new Array(n).fill(null);
  if(mode==="waves"){
    if(relation==="ally"){plan[0]=0;plan[1]=0;if(n>2)plan[2]=0;
      for(let i=3;i<n;i++)plan[i]=1;}
    else{plan[0]=0;plan[1]=1;if(n>2)plan[2]=0;if(n>3)plan[3]=0;
      for(let i=4;i<n;i++)plan[i]=1;}
  }else if((mode==="arena"||mode==="defend")&&relation==="opponent"){
    return plan; // todos contra todos clássico
  }else{
    plan[0]=0;plan[1]=relation==="ally"?0:1;
    const bots=n-2,target0=Math.ceil(n/2);
    const need0=Math.max(0,target0-plan.filter(v=>v===0).length);
    // distribui os bots da equipe 0 espaçados (personalidades misturadas)
    for(let k=0;k<bots;k++)
      plan[2+k]=(bots>0&&Math.floor((k+1)*need0/bots)>Math.floor(k*need0/bots))?0:1;
  }
  if(swapHumans){const t=plan[0];plan[0]=plan[1];plan[1]=t;}
  return plan;
}
function isTeamMatch(){
  return state.matchMode==="teams"||state.matchMode==="core"||
    (state.lanRelation==="ally"&&(state.matchMode==="arena"||state.matchMode==="defend"));
}
function isFriendlyFighter(a,b){
  return !!(a&&b&&a!==b&&a.team!=null&&a.team===b.team);
}
function makeInteractives(){
  // Objetos interativos (v0.6) em plataformas alcançáveis de cada mapa.
  // na Aurora, interativos só nos conveses internos (nada no teto/quilha/fora)
  const plats=PLATFORMS.filter(p=>!p.ground&&p.w>=380&&
    (!SHIP||(p.x>=SHIP.x&&p.x+p.w<=SHIP.x+SHIP.w&&p.y>=600&&p.y<=1500)));
  const pick=(frac,off)=>{const pl=plats[Math.min(plats.length-1,Math.floor(plats.length*frac))]||PLATFORMS[0];
    return {x:pl.x+pl.w*(off==null?0.5:off),y:pl.y};};
  const b1=pick(0.12,0.82),b2=pick(0.62,0.18),b3=pick(0.88,0.7);
  const panel=pick(0.42,0.5);
  // Pad de lançamento (privado.8): com a parte de baixo sólida, o pad
  // precisa de coluna livre acima (senão o lançamento bate a cabeça no
  // piso de cima). Procura ponto com vão livre e piso alcançável ao lado.
  const padPlats=PLATFORMS.filter(p=>!p.ground&&p.w>=180&&
    (!SHIP||(p.x>=SHIP.x-60&&p.x+p.w<=SHIP.x+SHIP.w+60&&p.y>=600&&p.y<=1500)));
  const padSpot=(frac,avoid)=>{
    let best=null,bestScore=-1e12;
    padPlats.forEach((pl,pi)=>{
      for(const off of[0.16,0.3,0.5,0.7,0.84]){
        const x=pl.x+pl.w*off;
        const blocked=PLATFORMS.some(q=>q!==pl&&!q.ground&&
          x>q.x-42&&x<q.x+q.w+42&&q.y<pl.y-70&&q.y>pl.y-430)||
          mapWalls(currentMap).some(w=>x>w.x-42&&x<w.x+w.w+42&&
            w.y<pl.y-70&&w.y+w.h>pl.y-430);
        if(blocked)continue;
        const landing=PLATFORMS.some(q=>q!==pl&&!q.ground&&
          q.y<pl.y-120&&q.y>pl.y-430&&
          Math.min(Math.abs(x-q.x),Math.abs(x-(q.x+q.w)))<300);
        if(avoid&&Math.hypot(x-avoid.x,pl.y-avoid.y)<420)continue;
        const score=(landing?500:0)-Math.abs(pi/padPlats.length-frac)*420-
          Math.abs(off-0.5)*60;
        if(score>bestScore){bestScore=score;best={x,y:pl.y};}
      }
    });
    return best||pick(frac,0.5);
  };
  const pad=padSpot(0.3),pad2=padSpot(0.75,pad);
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
        personality:{label:"Drone",aggression:1.15,heal:0,accuracy:0.72,strafe:0.9,weaponPref:["smg","energy","rifle"]},
        look:Object.assign({},DEFAULT_CUSTOM,{character:"robo",skin:"armadura-vermelha",primary:"#64748b",detail:"#e8323e",visor:"#ff5c5c",lights:"#ff5c5c",helmet:"fechado",antenna:"dupla",trailColor:"#ff5c5c",weaponColor:"#e8323e"})},10+i);
      d.alive=false;d.respawnT=99999;state.fighters.push(d);
    }
  }
  player=state.fighters[0];
  state.lanRelation=lanRelationNow();
  const lanPlan=state.lanRelation
    ?lanTeamPlan(state.matchMode,state.lanRelation,state.fighters.length,
        !!(window.SaltoFeatures&&SaltoFeatures.P.lan.role==="guest"))
    :null;
  state.fighters.forEach((f,i)=>{f.team=lanPlan?lanPlan[i]:teamForIndex(i);f.zonePts=0;});
  state.bullets=[];state.particles=[];state.texts=[];state.feed=[];state.fx=[];
  state.time=0;state.shake=0;state.tie=false;state.winner=null;state.winnerTeam=null;
  state.timeLeft=state.matchMode==="waves"?Infinity:MATCH.duration;
  state.stats={shots:0,dmgToPlayer:0,dmgToBots:0};
  state.teamScore=[0,0];state.banner=null;state.gravityWarnT=0;
  state.event=null;state.eventNext=rand(42,62);state.lastEventId=null;
  state.interactives=makeInteractives();state.shortcut=null;
  setupTraps(currentMap.id); // armadilhas do mapa (ciclo pelo relógio)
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
        dir:-1,speed:150,dy:0,waitT:0,elevator:true,queue:[],targetY:null,phase:"idle",boardT:0});
  }
  // objetivos por modo
  state.core=null;state.bases=[];state.defendZone=null;
  state.wave={n:0,remaining:0,betweenT:0};
  if(state.matchMode==="core"){
    // na Aurora, bases e núcleo ficam dentro da nave (conveses reais)
    state.bases=SHIP?[{x:820,y:1468,team:0},{x:2580,y:1468,team:1}]
      :[{x:340,y:1500,team:0},{x:WORLD.w-340,y:1500,team:1}];
    const coreY=SHIP?868:760;
    state.core={x:WORLD.w/2,y:coreY,carrier:null,homeX:WORLD.w/2,homeY:coreY,respawnT:0};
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
  state.cam.x=player.x;state.cam.y=player.y;camSmooth=null;player._aimRaw=player.aim;
  cardsSignature="";
}
function placeDefendZone(center){
  // zona sempre sobre uma plataforma alcançável (dá para ficar nela)
  const plats=PLATFORMS.filter(p=>!p.ground&&p.w>=420&&
    (!SHIP||(p.x>=SHIP.x&&p.x+p.w<=SHIP.x+SHIP.w&&p.y>=600&&p.y<=1500)));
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
      // convidado humano liderando as ondas (LAN oponente): sem escala
      // de bot (vida/dano/velocidade de humano) e escudo de spawn humano
      const lanGuestEnemy=state.lanRelation==="opponent"&&f.idx===1;
      if(lanGuestEnemy){f.hpMax=100;f.dmgMul=1;f.speedMul=1;}
      else{f.hpMax=100+(n-1)*16;f.dmgMul=1+(n-1)*0.07;f.speedMul=Math.min(1.35,1+(n-1)*0.04);}
      spawnFighter(f,true);f.hp=f.hpMax;
      f.shield=lanGuestEnemy?HUMAN_SURVIVAL.spawnShield:30+Math.min(50,n*5);
      if(lanGuestEnemy)f.spawnProtectT=HUMAN_SURVIVAL.spawnImmunity;
      // privado.10: arma de onda é da preferência do bot (tem pose no
      // banco); arma fora do banco deixava a mão com outro modelo.
      const wavePref=(f.personality&&f.personality.weaponPref)||["rifle","smg","energy"];
      if(!lanGuestEnemy&&n>=3&&i===0)giveWeapon(f,wavePref[0],"rare");
      if(!lanGuestEnemy&&n>=2)giveWeapon(f,wavePref[i%wavePref.length]);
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
  f.x=bestSpawn.x;f.y=bestSpawn.y;f.vx=0;f.vy=0;f._pvalid=false;
  f.hp=f.hpMax||100;
  // humano: escudo cheio + imunidade de 3s no spawn E no respawn;
  // bot: regras atuais (escudo 40, proteção de 1,2s só no respawn)
  if(isHumanFighter(f)){f.shield=HUMAN_SURVIVAL.spawnShield;f.spawnProtectT=HUMAN_SURVIVAL.spawnImmunity;}
  else{f.shield=40;f.spawnProtectT=initial?0:1.2;}
  f.auraShieldT=0;f.auraHealT=0;f.auraHitT=0;f.shieldRegenT=0;f.spawnAnimT=initial?0:0.4;f.alive=true;f.respawnT=0;f.deadT=0;f.crouchAmt=0;f.crouchWantT=0;f.takeoffT=0;
  f.weapon="pistol";
  f.inv={pistol:{mag:WEAPONS.pistol.mag,reserve:Infinity,dur:100}};
  f.cooldown=0;f.reloadT=0;f.hurtFlash=0;f.slowT=0;f.aiTarget=null;
  f.dashCd=0;f.dashT=0;f.meleeCd=0;f.meleeT=0;f.abilityCd=Math.min(f.abilityCd||0,2);f.abilityT=0;
  f.invisibleT=0;f.armorT=0;f.buffs={};f.vehicleId=null;f.turretId=null;
  f.eventSlowT=0;f.iceStandT=0;f.iceCdT=0;f.iceDipT=0;f._trapNext={};
  f.facing=f.x<WORLD.w/2?1:-1;f.aim=f.facing>0?0:Math.PI;f._aimRaw=f.aim;
  if(f.ai){const dc=difficultyConfig();
    f.ai.reactT=Math.max(f.ai.reactT||0,rand(dc.reaction[0],dc.reaction[1]));
    f.ai.aimErr=0;f.ai.aimErr0=0;f.ai.aimErrTarget=null;f.ai.wasLos=false;f.ai.losT=0;
    f.ai.pauseT=Math.max(f.ai.pauseT||0,rand(0,0.3));}
  if(!initial)burst(f.x,f.y,18,"#7df3ff",260,0.45,3);
  if(f.isPlayer&&!initial&&state.mode==="playing")SFX.respawn();
}

// ---------------------------------------------------------------- partículas / textos
// Pooling: partículas/textos/fx/balas mortos voltam p/ free-list e são
// reutilizados (sem alocação por tiro/explosão). A remoção é compactação
// em ordem (não swap-remove): a ordem de desenho/colisão não muda.
// Bala reciclada limpa hitSet e solta owner/target/assistTarget.
const particlePool=[],textPool=[],fxPool=[],bulletPool=[],feedPool=[];
function spawnParticle(x,y,vx,vy,life,maxLife,color,size,grav,shape,rot,vr){
  const p=particlePool.pop()||{};
  p._pvalid=false;
  p.x=x;p.y=y;p.vx=vx;p.vy=vy;p.life=life;p.maxLife=maxLife;
  p.color=color;p.size=size;p.grav=grav||0;p.shape=shape;p.rot=rot||0;p.vr=vr||0;
  state.particles.push(p);return p;
}
function recycleParticle(p){if(particlePool.length<900)particlePool.push(p);}
function trimParticles(cap){
  const arr=state.particles;
  if(arr.length<=cap)return;
  const drop=arr.length-cap;
  for(let i=0;i<drop;i++)recycleParticle(arr[i]);
  arr.copyWithin(0,drop);arr.length=cap;
}
function burst(x,y,n,color,speed,life,size,grav){
  n=Math.max(1,Math.round(n*perfParticleScale()));
  for(let i=0;i<n;i++){
    const a=rand(0,Math.PI*2),sp=rand(speed*0.25,speed);
    spawnParticle(x,y,Math.cos(a)*sp,Math.sin(a)*sp-40,
      rand(life*0.5,life),life,color,rand(size*0.5,size),grav||0);
  }
  trimParticles(perfFx()<0.8?380:700);
}
function addText(x,y,str,color,size){
  const t=textPool.pop()||{};
  t._pvalid=false;
  t.x=x;t.y=y;t.str=str;t.color=color||"#fff";t.size=size||17;t.life=0.95;
  state.texts.push(t);
  if(state.texts.length>48){
    const drop=state.texts.length-48;
    for(let i=0;i<drop;i++)if(textPool.length<80)textPool.push(state.texts[i]);
    state.texts.copyWithin(0,drop);state.texts.length=48;
  }
  return t;
}
function addFeed(str,color){
  const f=feedPool.pop()||{};
  f.str=str;f.color=color||"#fff";f.life=4;
  state.feed.unshift(f);
  if(state.feed.length>5){
    const old=state.feed.pop();
    if(feedPool.length<12)feedPool.push(old);
  }
}
function allocFx(props){
  const e=fxPool.pop()||{};
  e._pvalid=false;
  e.kind=undefined;e.type=undefined;e.x=0;e.y=0;e.t=0;e.dur=0.5;
  e.color="#fff";e.weapon=undefined;e.sx=0;e.sy=0;e.fighter=null;e.r=0;e.seed=0;
  Object.assign(e,props);return e;
}
function spawnFx(props){const e=allocFx(props);state.fx.push(e);return e;}
function recycleFx(e){e.fighter=null;if(fxPool.length<80)fxPool.push(e);}
function allocBullet(props){
  const b=bulletPool.pop()||{hitSet:new Set(),trail:[]};
  if(!b.hitSet)b.hitSet=new Set();else b.hitSet.clear();
  if(b.trail)b.trail.length=0;else b.trail=[];
  b.x=0;b.y=0;b.vx=0;b.vy=0;b.age=0;b.spawnAhead=3;b.dmg=0;b.owner=null;
  b.weapon="pistol";b.color="#fff";b.life=1;b.rarity="common";b.r=undefined;
  b.pierce=false;b.explosive=false;b.splash=0;b.grav=0;b.homing=false;
  b._pvalid=false;
  b.slow=false;b.assistTarget=null;b.assistMagnet=0;b.magnetBudget=0;
  b.assistGrazePx=0;b.target=null;b._dead=false;b._nid=null;
  Object.assign(b,props);
  if(!b.hitSet)b.hitSet=new Set();
  return b;
}
function spawnBullet(props){const b=allocBullet(props);state.bullets.push(b);return b;}
function recycleBullet(b){
  if(!b)return;
  if(b.hitSet)b.hitSet.clear();
  b.owner=null;b.target=null;b.assistTarget=null;b._dead=false;b._nid=null;
  if(b.trail)b.trail.length=0;
  if(bulletPool.length<180)bulletPool.push(b);
}
// Compactação estável: remove mortos preservando a ordem dos vivos.
function compactInPlace(arr,isDead,recycle){
  let w=0;
  for(let i=0;i<arr.length;i++){
    const item=arr[i];
    if(isDead(item,i)){if(recycle)recycle(item);}
    else arr[w++]=item;
  }
  arr.length=w;
  return arr;
}

// ---------------------------------------------------------------- entrada (teclado/mouse/toque)
const keys={};
const mouse={x:VW/2,y:VH/2,down:false,seen:false};
// aim: ponto da tela para onde o jogador está mirando/atirando (toque ou mouse)
const aim={active:false,pointerId:null,x:0,y:0,fromTouch:false};
const touch={left:false,right:false,using:false,
  joyX:0,joyY:0,joyUp:false,joyPointerId:null,
  aimJoy:{active:false,firing:false,x:0,y:0,mag:0,angle:0,targetAngle:null,curveMag:0,pointerId:null}};
let jumpQueued=false;
let layoutEditing=false, layoutSelected="jump", layoutReturn="settings", settingsFrom="menu";
let layoutDrag=null;
const activePointers=new Map(); // pointerId -> {x,y,origin:"button"|"joystick"|"aimJoy"|"aim"|"canvas"|"pinch"|"pinchDead"|"layout",pinchEligible}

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
    if(window.SaltoFeatures&&SaltoFeatures.keyAction)SaltoFeatures.keyAction(k);
    const num=parseInt(k,10);
    if(!isNaN(num))selectWeapon(player,ownedWeapons(player)[num===0?9:num-1]);
  }
  if(k==="escape"){handleAndroidBack();}
  else if(k==="p"){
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
  player._aimRaw=Math.atan2(dy,dx);
  player.aim=player._aimRaw;
  player.facing=Math.cos(player.aim)>=0?1:-1;
}
function setAimPointer(id,x,y,fromTouch){
  aim.active=true;aim.pointerId=id;aim.x=x;aim.y=y;aim.fromTouch=!!fromTouch;
  updateAimFromScreen(x,y);
}
function clearAimPointer(id){
  if(aim.pointerId===id){aim.active=false;aim.pointerId=null;}
}
// ---- pinça de câmera (dois dedos na área do jogo) ----
// Regras anti-conflito (pedido do Gabriel):
// - só em partida, com os DOIS dedos começando na área do jogo (canvas
//   livre): dedo sobre joystick/botão/HUD/cards nunca entra na pinça
//   (esses elementos ficam acima do canvas e/ou são excluídos aqui);
// - joystick de movimento, joystick de mira e botões segurados por
//   OUTROS dedos continuam funcionando durante a pinça — só os dedos
//   da pinça são cancelados (mira por toque deles para na hora, antes
//   mesmo de reconhecer, para não atirar sem querer);
// - reconhecer exige variar a distância entre os dedos (limiar), e a
//   vista é rebaseada no reconhecimento: nenhum salto de zoom;
// - ao soltar um dedo, o que ficou NÃO volta a mirar/atirar/mover:
//   ele fica "morto" (pinchDead) até levantar — mas um dedo NOVO pode
//   formar outra pinça com ele. Terceiro dedo durante a pinça também
//   fica morto e não entra depois.
function pinchEventTime(e){
  return e&&Number.isFinite(e.timeStamp)&&e.timeStamp>0
    ?e.timeStamp:performance.now();
}
function pointOverHudOrCards(x,y){
  if(y<64)return true; // faixa do HUD superior (vida/tempo/arma/pausa)
  for(const id of ["btnPause","weaponCards"]){
    const el=$(id);
    if(!el||(el.classList&&el.classList.contains("hidden")))continue;
    const r=el.getBoundingClientRect&&el.getBoundingClientRect();
    if(r&&r.width>0&&x>=r.left-6&&x<=r.right+6&&y>=r.top-6&&y<=r.bottom+6)
      return true;
  }
  for(const key of controlsForScheme(settings.controlScheme)){
    const el=$(CONTROL_ELS[key]);
    if(!el||(el.style&&el.style.display==="none"))continue;
    if(key==="use"&&el.classList.contains("use-hidden")&&!layoutEditing)continue;
    if(key==="melee"&&el.classList.contains("melee-hidden")&&!layoutEditing)continue;
    const r=el.getBoundingClientRect&&el.getBoundingClientRect();
    if(r&&r.width>0&&x>=r.left-10&&x<=r.right+10&&y>=r.top-10&&y<=r.bottom+10)
      return true;
  }
  return false;
}
function isPinchAreaPoint(x,y){
  return state.mode==="playing"&&!layoutEditing&&!gameModalOpen()&&
    !pointOverHudOrCards(x,y);
}
function cancelCameraPinch(){
  if(cameraPinch.active){
    for(const id of cameraPinch.ids){
      const rec=activePointers.get(id);
      if(rec)rec.origin="pinchDead";
    }
  }
  cameraPinch.active=false;cameraPinch.recognized=false;
  cameraPinch.ids=[];cameraPinch.velocity=0;
  cameraViewInertia=0;
  if(cameraViewDirty){
    settings.cameraView=cameraViewTarget;
    settings.camera=cameraPresetForView(cameraViewTarget);
    save();cameraViewDirty=false;
  }
  hideCameraIndicator();
}
function endCameraPinch(releasedId,now){
  if(!cameraPinch.active||!cameraPinch.ids.includes(releasedId))return false;
  const remainingId=cameraPinch.ids.find(id=>id!==releasedId);
  const remaining=remainingId!=null?activePointers.get(remainingId):null;
  if(remaining)remaining.origin="pinchDead"; // não retoma mira/tiro/movimento
  const wasRecognized=cameraPinch.recognized;
  // inércia só se o gesto ainda estava andando ao soltar (segurar
  // parado e soltar não pode dar embalo)
  const age=now-cameraPinch.lastT;
  let inertia=wasRecognized?cameraPinch.velocity:0;
  if(age>250)inertia=0;
  else if(age>120)inertia*=Math.exp(-(age-120)/90);
  cameraViewInertia=Math.abs(inertia)<0.08?0:clamp(inertia,-1.6,1.6);
  settings.cameraView=cameraViewTarget;
  settings.camera=cameraPresetForView(cameraViewTarget);
  save();cameraViewDirty=cameraViewInertia!==0;
  syncCameraUI();
  cameraPinch.active=false;cameraPinch.recognized=false;
  cameraPinch.ids=[];cameraPinch.velocity=0;
  if(wasRecognized)showCameraIndicator();
  return true;
}
function moveCameraPinch(now){
  const a=activePointers.get(cameraPinch.ids[0]);
  const b=activePointers.get(cameraPinch.ids[1]);
  if(!a||!b)return;
  const dist=Math.hypot(a.x-b.x,a.y-b.y);
  cameraPinch.lastDist=dist;
  if(!cameraPinch.recognized){
    const threshold=Math.max(14,cameraPinch.startDist*0.05);
    if(Math.abs(dist-cameraPinch.startDist)<threshold)return;
    // reconheceu: rebaseia aqui para o zoom começar sem salto
    cameraPinch.recognized=true;
    cameraPinch.startDist=Math.max(dist,24);
    cameraPinch.startView=cameraViewTarget;
    cameraPinch.lastT=now;cameraPinch.velocity=0;
    showCameraIndicator();
    return;
  }
  // afastar os dedos aproxima (vista menor); juntar afasta (vista maior)
  const desired=cameraPinch.startView*cameraPinch.startDist/Math.max(dist,24);
  const prevTarget=cameraViewTarget;
  setCameraView(desired,{save:false});
  const dt=(now-cameraPinch.lastT)/1000;
  if(dt>0.001&&cameraViewTarget!==prevTarget){
    const inst=clamp(Math.log(cameraViewTarget/prevTarget)/
      clamp(dt,0.008,0.1),-2.4,2.4);
    cameraPinch.velocity=lerp(cameraPinch.velocity,inst,0.4);
  }
  cameraPinch.lastT=now;
  showCameraIndicator(0.9);
  if(now-cameraPinch.lastSaveT>500){ // preferência salva mesmo no meio do gesto
    cameraPinch.lastSaveT=now;save();cameraViewDirty=false;
  }
}
// Tocar na área do jogo mira e atira naquela direção (estilo Raze),
// quando o jeito de atirar é toque. Com joystick de mira, um dedo só
// no canvas não faz nada — dois dedos viram a pinça da câmera.
// Botões/cards/HUD ficam acima do canvas: toque neles nunca chega aqui.
canvas.addEventListener("pointerdown",e=>{
  initAudio();
  if(e.pointerType==="mouse"){
    mouse.x=e.clientX;mouse.y=e.clientY;mouse.seen=true;
    if(e.button===0&&state.mode==="playing"){mouse.down=true;setAimPointer("mouse",e.clientX,e.clientY,false);}
    return;
  }
  touch.using=true;
  if(state.mode!=="playing"||layoutEditing)return;
  refreshTouchUI();
  const now=pinchEventTime(e);
  const eligible=isPinchAreaPoint(e.clientX,e.clientY);
  const rec={x:e.clientX,y:e.clientY,origin:"canvas",pinchEligible:eligible};
  if(cameraPinch.active){
    rec.origin="pinchDead"; // terceiro dedo não entra nem atira
    activePointers.set(e.pointerId,rec);
    return;
  }
  let partnerId=null,partner=null,hasDead=false;
  for(const [id,other] of activePointers){
    if(other.origin==="pinchDead")hasDead=true;
    if(partner==null&&other.pinchEligible&&
       (other.origin==="aim"||other.origin==="canvas"||other.origin==="pinchDead")){
      partnerId=id;partner=other;
    }
  }
  if(eligible&&partner){
    // segundo dedo na área do jogo: vira pinça potencial e a mira por
    // toque dos dois dedos é cancelada JÁ (sem tiro acidental)
    partner.origin="pinch";rec.origin="pinch";
    activePointers.set(e.pointerId,rec);
    clearAimPointer(partnerId);clearAimPointer(e.pointerId);
    cameraPinch.active=true;cameraPinch.recognized=false;
    cameraPinch.ids=[partnerId,e.pointerId];
    cameraPinch.startDist=Math.hypot(partner.x-e.clientX,partner.y-e.clientY);
    cameraPinch.lastDist=cameraPinch.startDist;
    cameraPinch.startView=cameraViewTarget;
    cameraPinch.lastT=now;cameraPinch.lastSaveT=now;cameraPinch.velocity=0;
    cameraViewInertia=0;
    return;
  }
  activePointers.set(e.pointerId,rec);
  if(settings.aimMode==="touch"&&!aim.active&&!hasDead){
    rec.origin="aim";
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
  if(rec.origin==="pinch"&&cameraPinch.active&&cameraPinch.ids.includes(e.pointerId)){
    moveCameraPinch(pinchEventTime(e));
  }else if(rec.origin==="aim"&&aim.pointerId===e.pointerId){
    aim.x=e.clientX;aim.y=e.clientY;updateAimFromScreen(e.clientX,e.clientY);
  }else if(rec.origin==="joystick"){
    updateJoystick(e.clientX,e.clientY);
  }else if(rec.origin==="aimJoy"){
    updateAimJoystick(e.clientX,e.clientY);
  }else if(rec.origin==="button"){
    recomputeTouchButtons(); // deslizar entre botões troca sem perder o toque
  }
  // canvas/pinchDead: dedo parado de propósito (não mira, não move)
});
function endPointer(e){
  if(e.pointerType==="mouse"){
    mouse.down=false;clearAimPointer("mouse");return;
  }
  const rec=activePointers.get(e.pointerId);
  endCameraPinch(e.pointerId,pinchEventTime(e));
  activePointers.delete(e.pointerId);
  clearAimPointer(e.pointerId);
  if(rec&&rec.origin==="joystick"&&touch.joyPointerId===e.pointerId)resetJoystick();
  if(rec&&rec.origin==="aimJoy"&&touch.aimJoy.pointerId===e.pointerId)resetAimJoystick();
  if(layoutEditing&&layoutDrag&&layoutDrag.id===e.pointerId){layoutDrag=null;save();}
  recomputeTouchButtons();
}
window.addEventListener("pointerup",endPointer);
window.addEventListener("pointercancel",endPointer);
window.addEventListener("blur",resetAllInputs);
document.addEventListener("pointerup",endPointer,true);
document.addEventListener("pointercancel",endPointer,true);

// ---- botões de toque com multitouch real (um registro por dedo) ----
function controlAtPoint(x,y){
  for(const key of controlsForScheme(settings.controlScheme)){
    if(key==="joystick"||key==="aimJoy")continue;
    const el=$(CONTROL_ELS[key]);
    if(!el||el.style.display==="none")continue;
    if(key==="use"&&el.classList.contains("use-hidden")&&!layoutEditing)continue;
    if(key==="melee"&&el.classList.contains("melee-hidden")&&!layoutEditing)continue;
    const r=el.getBoundingClientRect(),pad=12;
    if(x>=r.left-pad&&x<=r.right+pad&&y>=r.top-pad&&y<=r.bottom+pad)return key;
  }
  return null;
}
/* beta.3: nenhum dedo/tecla fantasma atravessa pausa, morte, menu,
   loading ou fim de partida. Antes, pausar com o dedo na seta e soltar
   durante a pausa deixava o registro em activePointers; ao retomar,
   recomputeTouchButtons() reacendia a seta e o personagem andava
   sozinho para sempre (vídeo do Gabriel). */
function resetAllInputs(){
  cancelCameraPinch();
  activePointers.clear();
  for(const k in keys)keys[k]=false;
  aim.active=false;aim.pointerId=null;mouse.down=false;
  jumpQueued=false;
  touch.left=touch.right=false;
  resetJoystick();resetAimJoystick();
  recomputeTouchButtons();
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
  for(const key of ["left","right","jump","reload","dash","melee","ability","use"]){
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
  touch.aimJoy.active=false;touch.aimJoy.firing=false;touch.aimJoy.mag=0;touch.aimJoy.curveMag=0;touch.aimJoy.targetAngle=null;touch.aimJoy.pointerId=null;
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
  touch.aimJoy.curveMag=aimJoyCurve(mag);
  const knob=$("aimKnob");
  if(knob)knob.style.transform=`translate(${dx*radius*0.52}px,${dy*radius*0.52}px)`;
  if(mag>AIM_ASSIST.joyDeadzone&&player&&player.alive){
    // alvo cru do dedo; a mira de verdade suaviza por frame em
    // updateLocalAim (ajuste fino perto do centro, rápido no fim do curso)
    touch.aimJoy.targetAngle=Math.atan2(dy,dx);
    if(player._aimRaw==null)player._aimRaw=player.aim;
  }
  touch.aimJoy.firing=mag>AIM_ASSIST.joyFireAt;
  el.classList.toggle("pressed",touch.aimJoy.firing);
}
function setAimMode(mode){
  if(!["joystick","touch"].includes(mode))return;
  cancelCameraPinch();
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
      if(key==="use"&&el.classList.contains("use-hidden"))return;
      if(key==="melee"&&el.classList.contains("melee-hidden"))return;
      if(key==="joystick"){
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"joystick"});
        touch.joyPointerId=e.pointerId;
        el.classList.add("pressed");
        updateJoystick(e.clientX,e.clientY);
      }else if(key==="aimJoy"){
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"aimJoy"});
        touch.aimJoy.pointerId=e.pointerId;touch.aimJoy.active=true;
        if(player)player._aimRaw=player.aim;
        updateAimJoystick(e.clientX,e.clientY);
      }else{
        activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY,origin:"button"});
        const hit=controlAtPoint(e.clientX,e.clientY)||key;
        if(hit==="jump")queueJump();
        else if(hit==="reload"&&player&&player.alive)startReload(player);
        else if(window.SaltoFeatures&&SaltoFeatures.touchAction)SaltoFeatures.touchAction(hit);
        recomputeTouchButtons();
      }
    });
    el.addEventListener("contextmenu",e=>e.preventDefault());
    el.addEventListener("lostpointercapture",e=>{
      if(activePointers.has(e.pointerId))endPointer(e);
    });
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
  ["menu","how","settings","pause","end","mapSelect","modeSelect","customize","campaign","profile","localMulti","dialogue"]
    .forEach(s=>{const el=$(s);if(el)el.classList.toggle("hidden",s!==id);});
}
// ---- card próprio do jogo (sair / assistência / avisos) ----
let gameModalState=null;
function showGameModal(opts){
  const modal=$("gameModal");if(!modal)return false;
  gameModalState=opts||{};
  $("gameModalTitle").textContent=gameModalState.title||"";
  $("gameModalText").textContent=gameModalState.text||"";
  const host=$("gameModalButtons");host.innerHTML="";
  if(Array.isArray(host.children))host.children.length=0;
  for(const b of gameModalState.buttons||[{label:"OK",primary:true}]){
    const btn=document.createElement("button");
    btn.type="button";btn.className="btn"+(b.primary?" primary":"");
    btn.textContent=b.label;
    btn.addEventListener("click",()=>{
      initAudio();closeGameModal();
      if(b.onClick)b.onClick();
      SFX.ui();
    });
    host.appendChild(btn);
  }
  modal.classList.remove("hidden");
  return true;
}
function closeGameModal(){
  const modal=$("gameModal");if(modal)modal.classList.add("hidden");
  const was=gameModalState;gameModalState=null;
  return was;
}
function gameModalOpen(){
  const modal=$("gameModal");
  return !!(modal&&!modal.classList.contains("hidden"));
}
let exitRequested=false;
function exitGame(){
  exitRequested=true;save();
  try{
    if(window.SaltoZeroAndroid&&SaltoZeroAndroid.exitApp){SaltoZeroAndroid.exitApp();return true;}
  }catch(e){}
  try{window.close();}catch(e){}
  return true;
}
function confirmExitGame(){
  showGameModal({title:"Sair do SALTO ZERO?",
    text:"Você quer mesmo sair do jogo? Seu progresso, campanha, perfil e configurações ficam salvos neste aparelho.",
    buttons:[
      {label:"FICAR",primary:true},
      {label:"SAIR",onClick:exitGame},
    ]});
}
// ---- voltar do Android (gesto e botão) ----
// Regra do Gabriel: em partida abre a pausa e não fecha; fora de partida
// volta à tela anterior; na tela principal pergunta se quer mesmo sair.
// Sempre retorna true (tratado) para o wrapper nunca fechar direto; sair
// de verdade só pelo botão SAIR do card, via ponte nativa exitApp().
function visibleScreenId(){
  for(const id of ["dialogue","settings","pause","end","campaign","profile","localMulti","customize","mapSelect","modeSelect","how","menu"]){
    const el=$(id);if(el&&!el.classList.contains("hidden"))return id;
  }
  return null;
}
function handleAndroidBack(){
  initAudio();
  if(gameModalOpen()){closeGameModal();syncDifficultyUI();syncAimAssistUI();return true;}
  if(layoutEditing){closeLayoutEditor();return true;}
  if(window.SaltoFeatures&&SaltoFeatures.handleBack&&SaltoFeatures.handleBack())return true;
  const screen=visibleScreenId();
  if(state.mode==="playing"){pauseGame();return true;}
  if(screen==="settings"){closeSettings();return true;}
  if(screen==="pause"||state.mode==="paused"){resumeGame();return true;}
  if(screen==="mapSelect"||state.mode==="mapSelect"){openModeSelect();return true;}
  if(screen==="modeSelect"||state.mode==="modeSelect"){goMenu();return true;}
  if(screen==="customize"||state.mode==="customize"){save();goMenu();return true;}
  if(screen==="how"){goMenu();return true;}
  if(screen==="end"||state.mode==="ended"){goMenu();return true;}
  if(screen==="campaign"||screen==="profile"||screen==="localMulti"||screen==="dialogue"){goMenu();return true;}
  if(state.mode==="splash"){finishSplash();return true;}
  if(screen==="menu"||state.mode==="menu"){confirmExitGame();return true;}
  goMenu();return true;
}
window.__saltoZeroBack=handleAndroidBack;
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
  if(map.ship){c.save();c.scale(sx,sy);drawAuroraBack(c,2.4);c.restore();}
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
  for(const w of mapWalls(map)){
    if(map.ship&&w.kind==="hull")continue; // casco é a moldura, não bloco claro
    c.fillRect(w.x*sx,w.y*sy,Math.max(1.6,w.w*sx),w.h*sy);
  }
  if(map.ship){
    c.beginPath();
    map.ship.hull.forEach(([px,py],i)=>i===0?c.moveTo(px*sx,py*sy):c.lineTo(px*sx,py*sy));
    c.closePath();
    c.fillStyle="rgba(70,90,150,0.42)";c.fill();
    c.save();c.beginPath();
    map.ship.hull.forEach(([px,py],i)=>i===0?c.moveTo(px*sx,py*sy):c.lineTo(px*sx,py*sy));
    c.closePath();c.clip();
    for(const r of map.ship.rooms){
      c.fillStyle="rgba(56,90,160,0.38)";c.fillRect(r.x*sx,r.y*sy,r.w*sx,r.h*sy);
      c.fillStyle=r.tint;c.fillRect(r.x*sx,r.y*sy,r.w*sx,r.h*sy);
    }
    c.restore();
    c.fillStyle="#ffd76a";
    for(const d of map.ship.doors)c.fillRect(d.x*sx-1.5,(d.y-DOOR_H)*sy,3,DOOR_H*sy);
    c.save();c.scale(sx,sy);drawAuroraFront(c,2.4);c.restore();
  }
  c.fillStyle="#7df3ff";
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
      queueStartGame(id==="random"?MAPS[Math.floor(Math.random()*MAPS.length)].id:id);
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
  updateMusicGain();resize();diagContext();
}
function openMapSelect(){
  initAudio();finishSplash();
  state.mode="mapSelect";renderMapGrid();show("mapSelect");
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  updateMusicGain();resize();diagContext();
}
function isTouchDevice(){
  return touch.using||"ontouchstart" in window||navigator.maxTouchPoints>0||
    (window.matchMedia&&matchMedia("(pointer: coarse)").matches);
}

let _matchLoading=false,_matchLoadingToken=null;
function setMatchLoadingProgress(percent,label){
  const pct=Math.max(0,Math.min(100,Math.round(percent||0)));
  const bar=$("matchLoadingBar"),num=$("matchLoadingPercent"),
    text=$("matchLoadingText");
  if(bar)bar.style.width=pct+"%";
  if(num)num.textContent=pct+"%";
  if(label&&text)text.textContent=label;
  return pct;
}
function cancelMatchLoading(){
  if(_matchLoadingToken)_matchLoadingToken.cancelled=true;
}
function queueStartGame(mapId,modeId){
  if(_matchLoading)return false;
  _matchLoading=true;
  const token={cancelled:false};
  _matchLoadingToken=token;
  const map=mapById(mapId||settings.lastMap||"aurora");
  const el=$("matchLoading"),title=$("matchLoadingTitle");
  if(title)title.textContent="Preparando "+map.name+"…";
  setMatchLoadingProgress(0,"Preparando partida");
  if(el)el.classList.remove("hidden");
  const tick=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  (async()=>{
    try{
      await tick(); // loading pintado antes do trabalho
      if(token.cancelled)throw {cancelled:true};
      setMatchLoadingProgress(4,"Preparando mapa e lutadores");
      await tick();
      prepareGame(map.id,modeId);
      setMatchLoadingProgress(8,"Preparando mapa e lutadores");
      await tick();
      if(token.cancelled)throw {cancelled:true};
      let glStats=null;
      if(window.SaltoGLScene&&SaltoGLScene.preloadMatchAsync){
        const stats=glStats=await SaltoGLScene.preloadMatchAsync(
          (pct,label)=>setMatchLoadingProgress(8+pct*0.82,label),
          ()=>token.cancelled);
        if(!stats||token.cancelled)throw {cancelled:true};
      }else if(window.SaltoGLScene&&SaltoGLScene.preloadMatch){
        glStats=SaltoGLScene.preloadMatch();
      }
      setMatchLoadingProgress(92,"Ajustando os últimos detalhes");
      await tick();
      if(token.cancelled)throw {cancelled:true};
      try{
        _warmupBake=true;_preloadBake=true;
        _spriteBakeBudget=4096;_tileBakeBudget=4096;
      }finally{_warmupBake=false;_preloadBake=false;}
      if(typeof warmupRenderCaches==="function")warmupRenderCaches(glStats&&glStats.gl);
      if(token.cancelled)throw {cancelled:true};
      setMatchLoadingProgress(100,"Pronto");
      await tick();
      if(token.cancelled)throw {cancelled:true};
      finishPreparedGame();
    }catch(e){
      if(e&&e.cancelled){
        // Cancelar volta à tela inicial limpa; a partida preparada é
        // descartada e nada entra em jogo pela metade.
        goMenu();
      }else{
        try{finishPreparedGame();}catch(_){goMenu();}
      }
    }finally{
      if(_matchLoadingToken===token)_matchLoadingToken=null;
      _matchLoading=false;
      if(el)el.classList.add("hidden");
    }
  })();
  return true;
}
function prepareGame(mapId,modeId){
  initAudio();
  if(modeId&&MODES.some(m=>m.id===modeId))settings.modeChoice=modeId;
  state.mode="loading";
  applyPendingPerfQuality();
  loadMap(mapId||settings.lastMap||"aurora");
  if(settings.mapChoice!=="random")settings.mapChoice=currentMap.id;
  save();
  state.matchDifficulty=settings.difficulty;
  resetMatch();
  layoutEditing=false;$("layoutEditor").classList.add("hidden");
  cancelCameraPinch();
  resize();
  fixTileScaleForMatch();fighterLod();
  perfState.fixedInMatch=true;
  perfState.matchQuality=settings.quality;
  perfState.matchDpr=DPR;perfState.matchFxScale=perfFx();
  perfState.lowT=0;perfState.highT=0;perfState.adjustT=0;
  _simAcc=0;_nextRenderDeadline=0;_lastRenderTs=0;
  _clearInterpValidity();
  show(null);
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  resetAllInputs();
  if(window.SaltoFeatures&&SaltoFeatures.onStartGame)SaltoFeatures.onStartGame(currentMap.id,state.matchMode);
}
function finishPreparedGame(){
  resetAllInputs();
  state.mode="playing";show(null);
  $("btnPause").classList.remove("hidden");
  $("weaponCards").classList.remove("hidden");
  refreshTouchUI();updateCards(true);updateMusicGain();
  diagContext();
}
function startGame(mapId,modeId){
  let _glPreloadStats=null;
  prepareGame(mapId,modeId);
  try{
    _warmupBake=true;_preloadBake=true;
    _spriteBakeBudget=4096;_tileBakeBudget=4096;
    if(window.SaltoGLScene&&SaltoGLScene.preloadMatch)
      _glPreloadStats=SaltoGLScene.preloadMatch();
  }catch(e){}finally{_warmupBake=false;_preloadBake=false;}
  if(typeof warmupRenderCaches==="function")
    warmupRenderCaches(_glPreloadStats&&_glPreloadStats.gl);
  finishPreparedGame();
}
function pauseGame(){
  if(state.mode!=="playing")return;
  cancelCameraPinch();
  state.mode="paused";renderScore($("pauseScore"));show("pause");
  $("btnPause").classList.add("hidden");
  resetAllInputs();refreshTouchUI();updateMusicGain();
  diagContext();
}
function resumeGame(){
  if(state.mode!=="paused")return;
  resetAllInputs();
  state.mode="playing";show(null);$("btnPause").classList.remove("hidden");
  refreshTouchUI();updateMusicGain();diagContext();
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
  resetAllInputs();
  finishSplash();
  layoutEditing=false;$("layoutEditor").classList.add("hidden");
  state.mode="menu";show("menu");showBest();
  $("touchUI").classList.add("hidden");
  $("btnPause").classList.add("hidden");
  $("weaponCards").classList.add("hidden");
  perfState.fixedInMatch=false;
  applyPendingPerfQuality();
  refreshTouchUI();updateMusicGain();resize();diagContext();
  if(window.SaltoGLScene&&SaltoGLScene.prewarmMenuAssets)
    SaltoGLScene.prewarmMenuAssets();
}
const _rankedCache={sig:0,sig2:0,mode:"",list:null,fightersRef:null};
function rankedFighters(){
  // Assinatura numérica barata: só reordena quando kills/deaths/
  // zonePts mudam, sem montar string por frame. fightersRef invalida
  // quando uma nova partida troca os objetos.
  let sig=state.fighters.length*2654435761,sig2=97;
  const waves=state.matchMode==="waves";
  for(const f of state.fighters){
    const zp=Math.round((f.zonePts||0)*100);
    sig=(sig*31+f.kills*131+f.deaths*17+zp+(waves&&f.alive?7:0))|0;
    sig2=(sig2*37+f.kills*7+f.deaths*101+zp*3+(waves&&f.alive?1:0))|0;
  }
  if(sig===_rankedCache.sig&&sig2===_rankedCache.sig2&&
     _rankedCache.mode===state.matchMode&&_rankedCache.list&&
     _rankedCache.fightersRef===state.fighters)return _rankedCache.list;
  const list=state.fighters.filter(f=>!(waves&&f.idx>=6&&!f.alive&&f.kills===0&&f.deaths===0));
  const ranked=state.matchMode==="defend"
    ?list.sort((a,b)=>b.zonePts-a.zonePts||b.kills-a.kills)
    :list.sort((a,b)=>b.kills-a.kills||a.deaths-b.deaths);
  _rankedCache.sig=sig;_rankedCache.sig2=sig2;
  _rankedCache.mode=state.matchMode;_rankedCache.list=ranked;
  _rankedCache.fightersRef=state.fighters;
  return ranked;
}
function endMatch(){
  if(state.mode==="ended")return;
  resetAllInputs();
  state.mode="ended";
  const ranked=rankedFighters();
  const top=ranked[0], second=ranked[1];
  let won=false,title="",sub="";
  state.tie=false;state.winner=null;state.winnerTeam=null;
  if(isTeamMatch()){
    const [a,b]=state.teamScore;
    const fa=Math.floor(a),fb=Math.floor(b);
    state.tie=fa===fb;state.winnerTeam=state.tie?null:(fa>fb?0:1);
    // vitória é da equipe do jogador LOCAL (convidado oponente é a
    // vermelha; solo continua equipe azul, como sempre)
    won=!state.tie&&player.team!=null&&state.winnerTeam===player.team;
    const what=state.matchMode==="core"?"núcleos"
      :state.matchMode==="defend"?"pontos de área":"abates";
    title=state.tie?"🤝 Empate!":won?"🏆 Sua equipe venceu!":"Equipe rival venceu";
    sub=`Placar azul ${fa} x ${fb} vermelha em ${what}. Você fez ${player.kills} abates.`;
  }else if(state.matchMode==="defend"){
    state.tie=!!(second&&Math.floor(second.zonePts)===Math.floor(top.zonePts));
    state.winner=state.tie?null:top;won=!state.tie&&top.isPlayer;
    title=state.tie?"🤝 Empate!":won?"🏆 Você defendeu melhor!":`${top.name} venceu`;
    sub=`Você somou ${Math.floor(player.zonePts)} pontos na área e ${player.kills} abates.`;
  }else if(state.matchMode==="waves"){
    state.winner=null;
    if(player.team===1){
      // convidado liderando as ondas: derrubar o anfitrião é a vitória
      won=true;state.winnerTeam=1;
      title="🏆 As ondas venceram na onda "+state.wave.n+"!";
      sub=`Você derrubou o anfitrião com ${player.kills} abates.`;
    }else{
      won=false;state.winnerTeam=1;
      title="🌊 Você caiu na onda "+state.wave.n;
      sub=`Sobreviveu até a onda ${state.wave.n} com ${player.kills} abates. Tente ir mais longe!`;
    }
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
  if(window.SaltoFeatures&&SaltoFeatures.onEndMatch)SaltoFeatures.onEndMatch(won);
  perfState.fixedInMatch=false;diagContext();
}
function renderScore(el){
  const teamTag=f=>f.team==null?"":` <small style="color:${f.team===0?"#7df3ff":"#ff9a9a"}">[${f.team===0?"AZUL":"VERMELHA"}]</small>`;
  const persTag=f=>f.personality?` <small style="opacity:.65">${f.personality.label}</small>`:"";
  const extra=state.matchMode==="defend"?"<th>ÁREA</th>":"";
  el.innerHTML=`<table><tr><th>LUTADOR</th><th>ABATES</th><th>MORTES</th>${extra}</tr>`+
    rankedFighters().map(f=>`<tr class="${f.isPlayer?"me":""}"><td><span class="dot" style="background:${f.body}"></span>${f.name}${teamTag(f)}${persTag(f)}</td><td>${f.kills}</td><td>${f.deaths}</td>${state.matchMode==="defend"?`<td>${Math.floor(f.zonePts)}</td>`:""}</tr>`).join("")+
    "</table>"+
    (isTeamMatch()
      ?`<p class="note" style="margin:4px 0 0">Equipe azul <b>${Math.floor(state.teamScore[0])}</b> x <b>${Math.floor(state.teamScore[1])}</b> equipe vermelha${player.team!=null?` · você é ${player.team===0?"AZUL":"VERMELHA"}`:""}</p>`:"");
}
$("btnPlay").addEventListener("click",openModeSelect);
$("matchLoadingCancel").addEventListener("click",cancelMatchLoading);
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
$("btnRestart").addEventListener("click",()=>queueStartGame(currentMap.id,state.matchMode));
$("btnQuit").addEventListener("click",goMenu);
$("btnAgain").addEventListener("click",()=>queueStartGame(currentMap.id,state.matchMode));
$("btnEndMaps").addEventListener("click",openMapSelect);
$("btnEndModes").addEventListener("click",openModeSelect);
$("btnEndMenu").addEventListener("click",goMenu);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&state.mode==="playing")pauseGame();});

// configurações UI
let cameraUiCache="";
function syncCameraUI(){
  const lab=cameraViewLabel(cameraViewTarget);
  const key=lab.text+"|"+settings.camera;
  if(key===cameraUiCache)return;
  cameraUiCache=key;
  document.querySelectorAll("#setCamera button").forEach(b=>{
    const preset=CAMERA_VIEWS[b.dataset.cam];
    // acende só quando a vista contínua está (quase) no preset; entre
    // presets nenhum acende e o rótulo diz onde a pinça deixou
    b.classList.toggle("active",!!preset&&
      Math.abs(cameraViewTarget-preset)/preset<=0.035);
  });
  const label=$("cameraViewLabel");
  if(label)label.textContent=lab.text;
}
function syncAimModeUI(){
  document.querySelectorAll("#setAimMode button").forEach(b=>
    b.classList.toggle("active",b.dataset.aim===settings.aimMode));
}
function syncControlSchemeUI(){
  document.querySelectorAll("#setControlScheme button").forEach(b=>
    b.classList.toggle("active",b.dataset.scheme===settings.controlScheme));
}
function syncDifficultyUI(){
  document.querySelectorAll("#setDifficulty button").forEach(b=>{
    const locked=!difficultyAllowedForAssist(b.dataset.difficulty,settings.aimAssist);
    b.classList.toggle("active",b.dataset.difficulty===settings.difficulty);
    b.classList.toggle("locked",locked);
    b.setAttribute("aria-disabled",locked?"true":"false");
    b.title=locked?"Travada com a assistência "+aimAssistConfig().label+
      " — reduza a assistência para liberar":"";
  });
}
function syncAimAssistUI(){
  document.querySelectorAll("#setAimAssist button").forEach(b=>
    b.classList.toggle("active",b.dataset.aimAssist===settings.aimAssist));
  const note=$("assistLockNote");
  if(note){
    note.textContent=settings.aimAssist==="forte"
      ?"🔒 Assistência Forte: Fácil e Normal travadas. Baixe a assistência para liberar."
      :settings.aimAssist==="muitoForte"
      ?"🔒 Assistência Muito forte: só Muito difícil. Baixe a assistência para liberar as outras dificuldades."
      :"Forte só em Difícil/Muito difícil · Muito forte só em Muito difícil.";
  }
  syncDifficultyUI();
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
  if($("setAutoSword"))$("setAutoSword").checked=settings.autoSword;
  syncCameraUI();syncControlSchemeUI();syncAimModeUI();syncQualityUI();syncDifficultyUI();syncAimAssistUI();
}
$("setVolume").addEventListener("input",e=>{settings.volume=+e.target.value;settings.mute=false;$("setMute").checked=false;save();});
$("setMute").addEventListener("change",e=>{settings.mute=e.target.checked;save();});
$("setMusic").addEventListener("change",e=>{settings.music=e.target.checked;save();updateMusicGain();});
$("setMusicVolume").addEventListener("input",e=>{settings.musicVolume=+e.target.value;save();updateMusicGain();});
document.querySelectorAll("#setControlScheme button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();setControlScheme(b.dataset.scheme);SFX.ui();}));
document.querySelectorAll("#setAimMode button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();setAimMode(b.dataset.aim);SFX.ui();}));
$("setBtnSize").addEventListener("input",e=>{settings.btnSize=+e.target.value;save();});
$("setBtnOpacity").addEventListener("input",e=>{settings.btnOpacity=+e.target.value;save();});
document.querySelectorAll("#setCamera button").forEach(b=>
  b.addEventListener("click",()=>setCamera(b.dataset.cam)));
document.querySelectorAll("#setDifficulty button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();if(setDifficulty(b.dataset.difficulty))SFX.ui();}));
document.querySelectorAll("#setAimAssist button").forEach(b=>
  b.addEventListener("click",()=>{initAudio();requestAimAssist(b.dataset.aimAssist);SFX.ui();}));
document.querySelectorAll("#setQuality button").forEach(b=>
  b.addEventListener("click",()=>{settings.quality=b.dataset.quality;save();syncQualityUI();resize();SFX.ui();}));
$("setVibration").addEventListener("change",e=>{settings.vibration=e.target.checked;save();if(settings.vibration)vibrate(30);});
$("setFps").addEventListener("change",e=>{settings.showFps=e.target.checked;save();});
$("setDmgNumbers").addEventListener("change",e=>{settings.dmgNumbers=e.target.checked;save();});
$("setAutoSword").addEventListener("change",e=>{
  settings.autoSword=e.target.checked;save();refreshTouchUI();
  if(player)player.autoSword=settings.autoSword;
  // convidado LAN declara a própria config ao anfitrião (ele aplica)
  if(window.SaltoFeatures&&SaltoFeatures.onSwordConfigChanged)SaltoFeatures.onSwordConfigChanged();
});

// ---------------------------------------------------------------- personalização
function applyCustom(){
  settings.custom=sanitizeCustom(settings.custom);
  if(player){
    player.look=Object.assign({},settings.custom);
    player.character=player.look.character;player.skin=player.look.skin;
    player.body=player.look.primary;player.accent=player.look.detail;player.visor=player.look.visor;
    player.swordModel=player.look.sword;
  }
  save();updateCards(true);
}
// Loadout separado por gênero/personagem: toda troca na personalização
// grava o visual atual no seu slot antes de sair dele e restaura o slot
// de destino (ou cria um herdando cores/acessórios/espada na 1ª visita).
function ensureLoadouts(){
  if(!settings.customLoadouts||!settings.customActive||
     !settings.customLoadouts.f||!settings.customLoadouts.m){
    const mig=sanitizeLoadouts(settings.customLoadouts,settings.customActive,settings.custom);
    settings.customLoadouts=mig.loadouts;settings.customActive=mig.active;
  }
}
function storeCurrentLoadout(){
  ensureLoadouts();
  const cur=sanitizeCustom(settings.custom);
  settings.customLoadouts[cur.gender][cur.character]=Object.assign({},cur);
  settings.customActive[cur.gender]=cur.character;
  return cur;
}
function applySkinDefaults(c,skinId){
  const def=SKIN_DEFS[skinId];if(!def)return c;
  c.skin=skinId;c.character=def.character;c.primary=def.color;
  if(def.detail)c.detail=def.detail;
  if(def.visor)c.visor=def.visor;
  if(def.lights)c.lights=def.lights;
  if(def.defaults)Object.assign(c,def.defaults);
  return c;
}
// Visual novo p/ um gênero/personagem sem slot salvo: herda cores,
// acessórios, rastro, arma e espada do visual atual; personagem sem base
// naquele gênero (ninja/alienígena/ciborgue femininas) nasce no primeiro
// traje feminino dele, com as cores/equipamentos padrão do traje.
function inheritLook(gender,character){
  const c=Object.assign({},settings.custom,
    {gender,bodyType:gender,character,skin:"base"});
  const skins=genderSkins(gender,character);
  if(!skins.some(s=>s.id==="base")&&skins.length)applySkinDefaults(c,skins[0].id);
  return sanitizeCustom(c);
}
function finishCustomChange(prevSword){
  storeCurrentLoadout();
  applyCustom();renderCustomizeControls();
  if(settings.custom.sword!==prevSword&&window.SaltoFeatures&&
     SaltoFeatures.onSwordConfigChanged)SaltoFeatures.onSwordConfigChanged();
  return settings.custom;
}
// Primeiro passo da personalização: Feminino ou Masculino. Trocar de
// gênero restaura o último visual daquele gênero (loadout separado);
// na primeira visita mantém o personagem correspondente, se existir.
function switchGender(gender){
  if(gender!=="f"&&gender!=="m")return settings.custom;
  const prevSword=settings.custom.sword;
  storeCurrentLoadout();
  if(settings.custom.gender===gender){renderCustomizeControls();return settings.custom;}
  ensureLoadouts();
  const saved=settings.customLoadouts[gender][settings.customActive[gender]];
  settings.custom=saved?sanitizeCustom(saved)
    :inheritLook(gender,genderCounterpartCharacter(settings.custom.character,gender));
  return finishCustomChange(prevSword);
}
function switchCharacter(character){
  const gender=settings.custom.gender;
  if(!genderCharacters(gender).includes(character))return settings.custom;
  const prevSword=settings.custom.sword;
  storeCurrentLoadout();
  if(settings.custom.character===character){renderCustomizeControls();return settings.custom;}
  ensureLoadouts();
  const saved=settings.customLoadouts[gender][character];
  settings.custom=saved?sanitizeCustom(saved):inheritLook(gender,character);
  return finishCustomChange(prevSword);
}
function setCustom(key,value,characterHint){
  const gender=settings.custom.gender;
  // gênero primeiro: "bodyType" é o nome legado da mesma troca
  if(key==="gender"||key==="bodyType")return switchGender(value);
  if(key==="character")return switchCharacter(value);
  const prevSword=settings.custom.sword;
  if(key==="skin"){
    // traje só do gênero atual: pedido do outro gênero é ignorado
    // (trocar de traje nunca vira outro gênero)
    let targetChar;
    if(value==="base"){
      targetChar=characterHint||settings.custom.character;
      if(!genderSkins(gender,targetChar).some(s=>s.id==="base"))
        return settings.custom;
    }else{
      const def=SKIN_DEFS[value];
      if(!def||skinGender(value)!==gender)return settings.custom;
      targetChar=def.character;
    }
    storeCurrentLoadout();ensureLoadouts();
    const saved=targetChar!==settings.custom.character
      ?settings.customLoadouts[gender][targetChar]:null;
    const c=Object.assign({},saved||settings.custom,
      {gender,bodyType:gender,character:targetChar,skin:value});
    if(value!=="base")applySkinDefaults(c,value);
    settings.custom=sanitizeCustom(c);
    return finishCustomChange(prevSword);
  }
  const c=Object.assign({},settings.custom,{[key]:value});
  if(key==="primary"){
    // cor principal pode sugerir um traje clássico, mas só dentro do
    // mesmo gênero/personagem (branco na ciborgue feminina NÃO vira o
    // traje masculino Ciborgue Branco)
    const mapped=PRIMARY_TO_SKIN[String(value).toLowerCase()];
    if(mapped&&SKIN_DEFS[mapped].character===c.character&&
       skinGender(mapped)===gender)c.skin=mapped;
  }
  c.gender=gender;c.bodyType=gender;
  settings.custom=sanitizeCustom(c);
  return finishCustomChange(prevSword);
}
function randomizeCustom(){
  // aleatório DENTRO do gênero atual: sorteia um traje do gênero e os
  // acessórios/cores; nunca troca Feminino<->Masculino
  const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
  const gender=settings.custom.gender;
  const prevSword=settings.custom.sword;
  const outfit=pick(genderSkins(gender));
  const c={gender,bodyType:gender,character:outfit.character,skin:outfit.id};
  for(const k of ["helmet","antenna","backpack","shoulders","gloves","boots",
                  "belt","emblem","pattern","trailShape","weaponPattern"])
    c[k]=pick(CUSTOM_OPTIONS[k])[0];
  for(const k of ["primary","detail","visor","lights","trailColor","weaponColor"])
    c[k]=pick(CUSTOM_COLORS);
  if(outfit.id!=="base")applySkinDefaults(c,outfit.id);
  c.sword=settings.custom.sword; // aleatório não troca a espada da coleção
  settings.custom=sanitizeCustom(c);
  finishCustomChange(prevSword);
  return settings.custom;
}
const CUSTOM_COLOR_FIELDS=[
  ["primary","Cor principal"],["detail","Detalhes"],["visor","Visor"],["lights","Luzes"],
  ["trailColor","Rastro do propulsor"],["weaponColor","Cor das armas"]];
const CUSTOM_CYCLE_FIELDS=[
  ["helmet","Capacete/visor"],["antenna","Antena"],["backpack","Mochila/propulsor"],
  ["shoulders","Ombreiras"],["gloves","Luvas"],["boots","Botas"],["belt","Cinto"],
  ["emblem","Emblema"],["pattern","Padrão da armadura"],["trailShape","Formato do rastro"],
  ["weaponPattern","Skin das armas"]];
function renderCustomizeControls(){
  const box=$("customControls");if(!box)return;
  const scrollTop=box.scrollTop||0;
  box.innerHTML="";
  const gender=settings.custom.gender;
  const rndBtn=$("btnCustomRandom");
  if(rndBtn)rndBtn.textContent="🎲 ALEATÓRIO ("+GENDER_LABELS[gender]+")";
  // 1) gênero primeiro: só aparecem personagens/trajes deste gênero e
  // cada gênero guarda o próprio visual (loadout separado)
  const gSec=document.createElement("div");gSec.className="gender-custom-section";
  gSec.innerHTML="<h3>1 · Gênero</h3><p>Só personagens e trajes do gênero escolhido · cada gênero guarda seu visual</p>";
  const gRow=document.createElement("div");gRow.className="gender-toggle";
  for(const g of GENDERS){
    const b=document.createElement("button");
    b.className="gender-btn"+(gender===g.id?" sel":"");b.dataset.gender=g.id;
    b.setAttribute("aria-pressed",gender===g.id?"true":"false");
    b.innerHTML="<strong>"+g.label+"</strong><span>"+
      genderCharacters(g.id).length+" personagens · "+
      genderOutfitCount(g.id)+" trajes</span>";
    b.addEventListener("click",()=>{initAudio();setCustom("gender",g.id);SFX.ui();});
    gRow.appendChild(b);
  }
  gSec.appendChild(gRow);box.appendChild(gSec);
  // 2) personagem (filtrado pelo gênero)
  const cSec=document.createElement("div");cSec.className="gender-custom-section";
  cSec.innerHTML="<h3>2 · Personagem ("+GENDER_LABELS[gender]+")</h3>"+
    "<p>Cada personagem guarda seu traje, cores e acessórios</p>";
  const cGrid=document.createElement("div");cGrid.className="custom-chip-grid";
  for(const ch of genderCharacters(gender)){
    const b=document.createElement("button");
    b.className="custom-chip"+(settings.custom.character===ch?" sel":"");
    b.dataset.character=ch;
    b.setAttribute("aria-pressed",settings.custom.character===ch?"true":"false");
    b.innerHTML="<strong>"+CHARACTER_LABELS[ch]+"</strong><span>"+
      genderSkins(gender,ch).length+" traje(s)</span>";
    b.addEventListener("click",()=>{initAudio();setCustom("character",ch);SFX.ui();});
    cGrid.appendChild(b);
  }
  cSec.appendChild(cGrid);box.appendChild(cSec);
  // 3) traje (filtrado pelo gênero; cabelo vem do traje)
  const sSec=document.createElement("div");sSec.className="gender-custom-section";
  sSec.innerHTML="<h3>3 · Traje ("+GENDER_LABELS[gender]+")</h3>"+
    "<p>Trocar de traje nunca muda o gênero · cabelo e acessório de cabeça vêm do traje</p>";
  const sGrid=document.createElement("div");sGrid.className="custom-chip-grid";
  for(const outfit of genderSkins(gender)){
    const sel=settings.custom.skin===outfit.id&&
      settings.custom.character===outfit.character;
    const b=document.createElement("button");
    b.className="custom-chip"+(sel?" sel":"");
    b.dataset.skin=outfit.id;b.dataset.character=outfit.character;
    b.setAttribute("aria-pressed",sel?"true":"false");
    const desc=outfit.id!=="base"&&SKIN_DEFS[outfit.id].desc
      ?SKIN_DEFS[outfit.id].desc:CHARACTER_LABELS[outfit.character];
    b.innerHTML="<strong>"+outfit.label+"</strong><span>"+desc+"</span>";
    b.addEventListener("click",()=>{
      initAudio();setCustom("skin",outfit.id,outfit.character);SFX.ui();});
    sGrid.appendChild(b);
  }
  sSec.appendChild(sGrid);box.appendChild(sSec);
  const sec=document.createElement("div");sec.className="sword-custom-section";
  sec.innerHTML="<h3>⚔ Espada</h3><p>Coleção chunky e foices · mesmo dano, alcance e recarga · salva automaticamente</p>";
  const grid=document.createElement("div");grid.className="sword-grid";
  const cols=["#dbe7f5","#e6eef9","#596579","#38bdf8","#a855f7","#f97316","#374151","#65a30d","#4b5563","#f8fafc","#6d28d9","#a5f3fc"];
  const glows=["#22d3ee","#38bdf8","#ff8a2a","#00c8ff","#c026d3","#ff5a00","#e11d48","#84cc16","#dc2626","#f59e0b","#9333ea","#22d3ee"];
  const swordIcon=(i)=>{
    const col=cols[i],glow=glows[i];
    if(i===3)return `<svg viewBox="0 0 86 54"><g stroke="#0d0918" stroke-width="3" stroke-linejoin="round"><path d="M31 46 L39 6 L44 2 L40 42 Z" fill="${col}"/><path d="M55 46 L47 6 L42 2 L46 42 Z" fill="${col}"/></g><path d="M24 43 H48 M38 43 H62" stroke="#172554" stroke-width="7" stroke-linecap="round"/><path d="M36 43 V52 M50 43 V52" stroke="#111827" stroke-width="6" stroke-linecap="round"/><circle cx="36" cy="43" r="3" fill="${glow}"/><circle cx="50" cy="43" r="3" fill="${glow}"/></svg>`;
    if(i>=10)return `<svg viewBox="0 0 86 54"><path d="M25 50 Q22 12 68 3 Q38 14 34 42 Q29 52 25 50Z" fill="${col}" stroke="#0d0918" stroke-width="3" stroke-linejoin="round"/><path d="M28 48 L22 53" stroke="#140b26" stroke-width="7" stroke-linecap="round"/><circle cx="29" cy="45" r="4" fill="${glow}" stroke="#0d0918" stroke-width="2"/></svg>`;
    const wide=i===2||i===8?15:i===1?8:12, top=i===1?1:5;
    return `<svg viewBox="0 0 86 54"><path d="M${43-wide} 39 L${43-wide+3} ${top+8} L43 ${top} L${43+wide-3} ${top+8} L${43+wide} 39 Z" fill="${col}" stroke="#0d0918" stroke-width="3" stroke-linejoin="round"/><path d="M43 ${top+4} V36" stroke="${glow}" stroke-width="3"/><path d="M25 40 H61" stroke="#1d2436" stroke-width="8" stroke-linecap="round"/><path d="M43 40 V51" stroke="#17142a" stroke-width="7" stroke-linecap="round"/><path d="M43 34 L48 40 L43 46 L38 40Z" fill="${glow}" stroke="#0d0918" stroke-width="2"/></svg>`;
  };
  SWORD_DEFS.forEach((def,i)=>{
    const b=document.createElement("button");
    b.className="sword-card"+(settings.custom.sword===def.id?" sel":"");b.dataset.sword=def.id;
    b.setAttribute("aria-label",def.name+" — "+def.desc);
    b.innerHTML=`${swordIcon(i)}<strong>${def.name}</strong><span>${def.desc}</span>`;
    b.addEventListener("click",()=>{initAudio();setCustom("sword",def.id);SFX.ui();});
    grid.appendChild(b);
  });
  sec.appendChild(grid);box.appendChild(sec);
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
  box.scrollTop=scrollTop;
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
  f.character=f.look.character;f.skin=f.look.skin;
  f.type=f.look.character==="robo"?"robot":
    (f.look.character==="alienigena"||f.look.character==="mutante")?"alien":"human";
  f.x=0;f.y=0;f.vx=0;f.vy=0;f.onGround=true;f.alive=true;f.facing=1;
  f.aim=-0.14+Math.sin(state.time*0.9)*0.20;
  f.aimPitch=f.aim;
  f.crouchAmt=0;f.landT=0;f.flinchT=0;f.recoilT=0;f.reloadT=0;f.muzzle=0;
  f.isPreview=true;f.swordModel=settings.custom.sword;f.spawnProtectT=0;
  const swordCycle=state.time%1.7;f.meleeDur=0.55;
  f.meleeT=swordCycle<0.55?0.55-swordCycle:0;
  f.shield=80;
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
  // modelo grande do rig novo (mesmo desenho do jogo) + aura em ciclos
  // seguindo o contorno do corpo + retrato do personagem
  const heroH=H*0.74,feetY=H*0.865;
  const pose=fighterRigPose(f);
  const sc=heroH/72.3;
  if(f.auraShieldT>0){
    pc.save();
    pc.translate(W/2-16,feetY-CHAR_SOLE_Y*sc);pc.scale(sc,sc);
    const aa=clamp(f.auraShieldT/3.6,0.25,1);
    drawMaskContour(pc,f,"rgba(56,189,248,1)",aa*0.32,3.2);
    drawMaskContour(pc,f,"rgba(56,189,248,1)",aa*0.9,1.9);
    drawMaskContour(pc,f,"rgba(255,255,255,1)",aa*0.4,1.0);
    pc.restore();
  }
  drawCharacterHero(pc,settings.custom,W/2-16,feetY,heroH,f);
  drawCharacterPortrait(pc,settings.custom,44,44,34);
  pc.fillStyle="rgba(6,3,18,0.72)";
  rr(pc,10,H-34,W-20,24,12);pc.fill();
  pc.strokeStyle="rgba(125,243,255,0.7)";pc.lineWidth=1.2;
  rr(pc,10,H-34,W-20,24,12);pc.stroke();
  pc.fillStyle="#fff";pc.textAlign="center";
  pc.font="800 13px system-ui,sans-serif";
  const skinTxt=settings.custom.skin!=="base"?
    " · "+SKIN_DEFS[settings.custom.skin].label:"";
  pc.fillText(swordDef(settings.custom.sword).name,W/2,H-18);
  // selo do gênero na prévia (o filtro ativo fica visível junto do modelo)
  const gTxt=GENDER_LABELS[settings.custom.gender].toUpperCase();
  pc.font="900 11px system-ui,sans-serif";
  const gW=pc.measureText(gTxt).width+22;
  pc.fillStyle=settings.custom.gender==="f"?"rgba(120,20,80,0.85)":"rgba(16,52,96,0.85)";
  rr(pc,W-gW-10,10,gW,22,11);pc.fill();
  pc.strokeStyle=settings.custom.gender==="f"?"#ff8ac2":"#7dd3fc";pc.lineWidth=1.4;
  rr(pc,W-gW-10,10,gW,22,11);pc.stroke();
  pc.fillStyle="#fff";pc.fillText(gTxt,W-gW/2-10,25);
  const label=$("customPreviewLabel");
  if(label)label.textContent=GENDER_LABELS[settings.custom.gender]+" · "+
    CHARACTER_LABELS[settings.custom.character]+skinTxt+
    " · "+swordDef(settings.custom.sword).name+" · salva automaticamente";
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
  // bot só cai para arma com pose no banco (senão a mão mostra outra)
  const next=pref.find(id=>weaponUsable(f,id)&&botWeaponAllowed(f,id))||"pistol";
  const changed=f.weapon!==next;
  f.weapon=next;f.reloadT=0;f.reloadDur=0;f.swapAnimT=0.25;
  f.cooldown=Math.max(f.cooldown,120);
  if(changed&&f.isPlayer){
    addText(f.x,f.y-82,(reason==="break"?"ARMA QUEBROU → ":"ARMA ACABOU → ")+WEAPONS[next].name,"#ffd76a",16);
    SFX.reloadStart(0.75,0);updateCards(true);
  }
  return changed;
}
function giveWeapon(f,id,rarity){
  const w=WEAPONS[id];
  f.lastReplacedWeapon=null;
  if(f.inv[id]){
    if(f.inv[id].reserve!==Infinity)f.inv[id].reserve+=w.pickupAmmo;
    f.inv[id].dur=100; // repetida restaura munição E durabilidade, sem ocupar espaço
    if(window.SaltoFeatures&&SaltoFeatures.upgradeRarity)SaltoFeatures.upgradeRarity(f,id,rarity);
    trimInventory(f);
    return false;
  }
  trimInventory(f);
  if(ownedWeapons(f).length>=MAX_WEAPONS){
    // Cheio (privado.10): sai a mais fraca que NÃO está na mão — pegar
    // arma nunca derruba/troca a equipada (antes substituía a em uso e
    // o boneco caía para a pistola sozinho).
    const replaceId=weakestWeapon(f,id)===f.weapon
      ?ownedWeapons(f).filter(x=>x!=="pistol"&&x!==id&&x!==f.weapon)
        .sort((a,b)=>weaponUtility(f,a)-weaponUtility(f,b))[0]||null
      :weakestWeapon(f,id);
    if(replaceId){
      delete f.inv[replaceId];
      f.lastReplacedWeapon=replaceId;
      if(f.reloadT>0){f.reloadT=0;f.reloadDur=0;}
    }
  }
  f.inv[id]={mag:w.mag,reserve:w.pickupAmmo,dur:100,rarity:rarity||"common"};
  trimInventory(f);
  return true;
}
function selectWeapon(f,id){
  if(f.turretId)return false; // arma pessoal guardada enquanto usa a torreta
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
let _cardNodes=null;
const _cardOwned=[];
function updateCards(force){
  if(!player)return;
  if(player.turretId&&window.SaltoFeatures&&SaltoFeatures.turretCardHTML){
    const html=SaltoFeatures.turretCardHTML();
    if(force||html!==cardsSignature){cardsSignature=html;$("weaponCards").innerHTML=html;}
    return;
  }
  // lista e assinatura numérica reutilizadas: updateCards roda a
  // 60Hz e não pode alocar array/string nem escrever DOM à toa.
  const owned=_cardOwned;owned.length=0;
  let structSig=2166136261;
  for(let i=0;i<WEAPON_ORDER.length;i++){
    const id=WEAPON_ORDER[i],inv=player.inv[id];
    if(!inv)continue;
    owned.push(id);
    structSig=(structSig*31+i+1)|0;
    const rar=inv.rarity||"common";
    for(let j=0;j<rar.length;j++)
      structSig=(structSig*31+rar.charCodeAt(j))|0;
  }
  structSig=(structSig*31+WEAPON_ORDER.indexOf(player.weapon)+1)|0;
  if(player.look){
    const wc=player.look.weaponColor||"",wp=player.look.weaponPattern||"";
    for(let j=0;j<wc.length;j++)structSig=(structSig*31+wc.charCodeAt(j))|0;
    for(let j=0;j<wp.length;j++)structSig=(structSig*31+wp.charCodeAt(j))|0;
  }
  // estrutura (armas/raridade/arma atual/skin) separada dos números:
  // atirar só muda munição/durabilidade e atualiza os nós existentes,
  // sem reconstruir DOM nem redesenhar ícones a cada tiro
  if(!force&&structSig===cardsSignature&&_cardNodes){
    for(const id of owned){
      const n=_cardNodes[id];if(!n)continue;
      const total=totalAmmo(player,id);
      if(n._ammoTotal!==total){
        n._ammoTotal=total;
        n.ammo.textContent=total===Infinity?"∞":String(total);
        perfStats.domWrites++;
      }
      const durVal=player.inv[id].dur==null?100:player.inv[id].dur;
      if(n._durVal!==durVal){
        const low=durVal<=25;
        if(n._durLow!==low){
          n._durLow=low;n.dur.className="dur"+(low?" low":"");
        }
        n._durVal=durVal;
        n.durFill.style.width=clamp(durVal,0,100)+"%";
        perfStats.domWrites++;
      }
      const clsKey=(id===player.weapon?2:0)+(total===0?1:0);
      if(n._clsKey!==clsKey){
        n._clsKey=clsKey;
        n.card.className="wcard rarity-"+(player.inv[id].rarity||"common")+
          (id===player.weapon?" sel":"")+(total===0?" empty":"");
        perfStats.domWrites++;
      }
    }
    return;
  }
  cardsSignature=structSig;
  _cardNodes={};
  const box=$("weaponCards");
  box.innerHTML="";
  for(const id of owned){
    const card=document.createElement("button");
    card.className="wcard rarity-"+(player.inv[id].rarity||"common")+(id===player.weapon?" sel":"")+(totalAmmo(player,id)===0?" empty":"");
    card.dataset.weapon=id;
    card.setAttribute("aria-label",WEAPONS[id].name);
    const icon=document.createElement("canvas");
    icon.width=116;icon.height=62;
    const ictx=icon.getContext("2d"),vis=weaponVisual(id);
    ictx.translate(58-(vis.x0+vis.x1)/2*vis.card,31-(vis.y0+vis.y1)/2*vis.card);
    drawGunShape(ictx,id,vis.card,player.look);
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
    const rar=document.createElement("span");rar.className="rarity-tag";
    rar.textContent=(window.SaltoFeatures&&SaltoFeatures.rarityLabel)?SaltoFeatures.rarityLabel(player.inv[id].rarity):"";
    card.appendChild(icon);card.appendChild(dur);card.appendChild(ammo);if(rar.textContent)card.appendChild(rar);
    _cardNodes[id]={card,ammo,dur,durFill};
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
  if(f.turretId)return false;
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.reloadT>0||inv.mag>=w.mag||inv.reserve<=0)return false;
  const reloadMul=(window.SaltoFeatures&&SaltoFeatures.reloadMultiplier)?SaltoFeatures.reloadMultiplier(f):1;
  f.reloadT=w.reload*reloadMul;f.reloadDur=f.reloadT;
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
// Arma na mão ~15% menor que a v0.8 inicial (0,80 -> 0,68 em comprimento
// e espessura) para caber na proporção do corpo sem perder leitura; os
// ícones de chão/card/HUD mantêm o tamanho próprio.
const FIGHTER_BODY_SCALE=1.09,FIGHTER_GUN_SCALE=0.68,RUN_STRIDE=17.5;
const GUN_ORIGIN_AHEAD=3.0; // origem do desenho da arma à frente da empunhadura
const RUN_PHASE_PER_PX=1/(RUN_STRIDE*FIGHTER_BODY_SCALE);
// Ponta real do cano no desenho de cada arma (coordenada local de drawGunShape).
const WEAPON_MUZZLE_X={pistol:22,smg:33,rifle:41,shotgun:37,sniper:51,heavy:45,
  grenade:37,rocket:40,energy:36,rail:40,plasma:35,cryo:44};
// Centro do projétil nasce um pouco à frente da ponta, para a traseira do
// desenho do projétil começar no cano e nunca atravessar o personagem.
const WEAPON_SPAWN_AHEAD={pistol:3,smg:3,rifle:3,shotgun:3,sniper:6,heavy:3,
  grenade:8,rocket:11,energy:10,rail:6,plasma:7,cryo:10};
function runAmp(speed){return clamp(Math.abs(speed)/300,0.55,1);}
function advanceRunPhase(f,dt){
  // Sinal pela velocidade: correr para a esquerda gira o ciclo ao contrário.
  // Sem o sinal, as pernas faziam o movimento de andar para trás nesse sentido.
  // A fase anda pelo deslocamento: o pé plantado acompanha o chão sem deslizar.
  const amp=runAmp(f.vx);
  if(f.onGround&&Math.abs(f.vx)>30)f.runPhase+=f.vx*dt*RUN_PHASE_PER_PX/amp;
  else if(!f.onGround)f.runPhase+=f.vx*dt*RUN_PHASE_PER_PX*0.35/amp;
  f.runPhase%=Math.PI*2;
  return f.runPhase;
}
function fighterGunPose(f){
  const rig=fighterRigPose(f);
  const runPose=fighterRunPose(f);
  const ax=rig.aimVec[0],ay=rig.aimVec[1];
  const muzzleLocal=[rig.grip[0]+ax*(GUN_ORIGIN_AHEAD+WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE),
                     rig.grip[1]+ay*(GUN_ORIGIN_AHEAD+WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE)];
  const ejectLocal=[rig.grip[0]+ax*6.8-rig.gunYAxis[0]*5.1,
                    rig.grip[1]+ay*6.8-rig.gunYAxis[1]*5.1];
  const bs=rigBodyScale(rig);
  const bodyScaleX=bs.x*rig.scaleMul,bodyScaleY=bs.y*rig.scaleMul;
  const toWorld=p=>({
    x:f.x+FIGHTER_BODY_SCALE*bodyScaleX*p[0],
    y:f.y+31+FIGHTER_BODY_SCALE*bodyScaleY*(p[1]-31),
  });
  return {runPose,rig,leanRot:rig.dir*rig.lean,
    shoulderBack:rig.shoulderBack,shoulderFront:rig.shoulderFront,
    shoulderC:rig.shoulderC,gunLocal:rig.grip,muzzleLocal,ejectLocal,
    handBack:rig.hands[0],handFront:rig.hands[1],gunYAxis:rig.gunYAxis,
    bodyScaleX,bodyScaleY,toWorld,
    gun:toWorld(rig.grip),muzzle:toWorld(muzzleLocal),eject:toWorld(ejectLocal)};
}
function tryShoot(f,extraSpread){
  if(f.turretId)return false; // quem atira é a torreta, não a arma pessoal
  const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
  if(!inv||f.cooldown>0||f.reloadT>0||!f.alive)return false;
  if(inv.mag<=0){
    if(inv.reserve<=0){switchToUsableWeapon(f,"empty");return false;}
    if(f.isPlayer)SFX.empty();
    startReload(f);f.cooldown=220;return false;
  }
  breakSpawnImmunity(f); // atirar termina a imunidade de spawn (humano)
  inv.mag--;f.cooldown=w.rate*(state.event&&state.event.active&&state.event.id==="overload"?0.68:1)*((window.SaltoFeatures&&SaltoFeatures.rateMultiplier)?SaltoFeatures.rateMultiplier(f):1);f.muzzle=80;f.recoilT=130;f.shootAnimT=0.16;
  if(f.isPlayer)state.stats.shots++;
  const pose=fighterGunPose(f),ahead=WEAPON_SPAWN_AHEAD[w.id]||3;
  const gx=pose.muzzle.x+Math.cos(f.aim)*ahead,gy=pose.muzzle.y+Math.sin(f.aim)*ahead;
  // Assistência Preditiva 2.0 no disparo (jogador local ou convidado LAN
  // pelo nível declarado; bots nunca): candidato precisa nascer perto do
  // alvo (dentro do cone) para magnetismo/raspão; "+" no alvo reduz
  // espalhamento/recuo conforme o nível, sem mudar o dano base.
  const assistLevel=shooterAssistLevel(f);
  const assistCfg=assistLevel?assistConfigFor(assistLevel):null;
  const assistRules=assistWeaponRules(w.id);
  let assistCand=null,assistOnTarget=false;
  if(assistCfg&&assistCfg.strength>0){
    assistCand=f===player&&(aimAssistState.lockTarget||aimAssistState.target)
      ?{target:aimAssistState.lockTarget||aimAssistState.target}
      :aimAssistCandidateFor(f,f.aim,assistLevel);
    assistOnTarget=f===player?!!aimAssistState.onTarget:!!assistCand;
  }
  const spreadMul=assistOnTarget&&assistCfg
    ?1-(1-assistCfg.spreadMul)*assistRules.spread:1;
  const spread=(w.spread+(extraSpread||0))*spreadMul;
  for(let i=0;i<w.pellets;i++){
    const a=f.aim+eventAimOffset(f)+rand(-spread,spread)+(w.pellets>1?(i/(w.pellets-1)-0.5)*w.spread*1.7:0);
    spawnBullet({
      x:gx,y:gy,vx:Math.cos(a)*w.speed,vy:Math.sin(a)*w.speed,age:0,spawnAhead:ahead,
      dmg:Math.round(w.dmg*((window.SaltoFeatures&&SaltoFeatures.damageMultiplier)?SaltoFeatures.damageMultiplier(f):1)),owner:f,weapon:w.id,color:(window.SaltoFeatures&&SaltoFeatures.bulletColor)?SaltoFeatures.bulletColor(f,w):w.color,life:w.life,rarity:inv.rarity||"common",
      pierce:!!w.pierce,explosive:!!w.explosive,splash:w.splash||0,
      grav:w.grav||0,homing:!!w.homing,slow:!!w.slow,
      assistTarget:assistCand?assistCand.target:null,
      assistMagnet:assistCfg?assistCfg.bulletMagnet*assistRules.magnet:0,
      magnetBudget:assistCfg?assistCfg.magnetBudget*assistRules.magnet:0,
      assistGrazePx:assistCfg?assistCfg.grazePx*assistRules.graze:0,
      target:w.homing?(f.aiTarget||nearestEnemy(f,900)):null,
    });
  }
  burst(pose.muzzle.x,pose.muzzle.y,w.id==="shotgun"||w.id==="sniper"?10:4,"#ffcf7a",210,0.15,3);
  // cápsulas ejetadas da janela da arma desenhada, para cima/trás do cano
  if(["pistol","smg","rifle","shotgun","sniper","heavy"].includes(w.id)){
    const upX=-pose.gunYAxis[0],upY=-pose.gunYAxis[1];
    for(let i=0;i<(w.id==="shotgun"?3:1);i++){
      const up=rand(105,175),back=rand(25,70);
      spawnParticle(pose.eject.x,pose.eject.y,
        upX*up-Math.cos(f.aim)*back+rand(-18,18),
        upY*up-Math.sin(f.aim)*back+rand(-18,18),
        rand(0.45,0.7),0.7,"#ffcf7a",2.6,900);
    }
  }
  const recoilMul=assistOnTarget&&assistCfg?assistCfg.recoilMul:1;
  f.vx-=Math.cos(f.aim)*w.recoil*recoilMul;
  sfxAt(w.sfx,f.x,f.y,f.isPlayer?1:0.92);
  // durabilidade: desgasta ao atirar; pistola nunca quebra
  if(w.wear>0&&inv.dur!=null){
    const before=inv.dur;
    inv.dur=Math.max(0,inv.dur-w.wear*((window.SaltoFeatures&&SaltoFeatures.wearMultiplier)?SaltoFeatures.wearMultiplier(f):1));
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
  const w=WEAPONS[weaponId]||{splash:150,dmg:42};
  if(window.SaltoFeatures&&SaltoFeatures.explosionHit)SaltoFeatures.explosionHit(x,y,owner,w.splash||130,w.dmg);
  burst(x,y,42,"#ff8a3c",460,0.6,6,500);
  burst(x,y,22,"#ffd76a",300,0.45,5,300);
  burst(x,y,14,"#8a7dff",200,0.7,7,-120);
  state.shake=Math.min(16,state.shake+(nearPlayer({x,y},620)?9:3));
  sfxAt("explosion",x,y,1);
  for(const f of state.fighters){
    if(!f.alive||isFriendlyFighter(owner,f))continue;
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
  if(window.SaltoFeatures&&SaltoFeatures.explosionHit)SaltoFeatures.explosionHit(it.x,it.y-28,owner,175,58);
  it.active=false;it.respawnT=18;
  spawnFx({kind:"barrelBlast",x:it.x,y:it.y-28,t:0,dur:0.9,
    r:175,seed:(it.x*0.37+it.y*0.11)%17});
  burst(it.x,it.y-28,34,"#ff8a3c",520,0.65,6,500);
  burst(it.x,it.y-28,20,"#ffd76a",350,0.5,5,300);
  burst(it.x,it.y-28,12,"#7df3ff",270,0.7,5,-100);
  // fragmentos do casco voando e girando
  for(let i=0;i<14;i++){
    const a=rand(-2.9,-0.25),sp=rand(240,620);
    spawnParticle(it.x+rand(-14,14),it.y-30+rand(-16,10),
      Math.cos(a)*sp,Math.sin(a)*sp-120,rand(0.55,1.05),1.05,
      i%3?"#3a2a5c":"#ff8a2a",rand(3.5,7),760,"rect",rand(0,6.28),
      rand(-13,13));
  }
  state.shake=Math.min(16,state.shake+(nearPlayer(it,620)?10:3));
  sfxAt("explosion",it.x,it.y-28,1.05);
  for(const f of state.fighters){
    if(!f.alive||isFriendlyFighter(owner,f))continue;
    const d=Math.hypot(f.x-it.x,(f.y-10)-(it.y-28));
    if(d<175&&lineOfSight(it.x,it.y-28,f.x,f.y-8)){ // parede protege do barril
      const fall=1-(d/175)*0.6;
      damage(f,Math.round(58*fall),owner&&owner!==f?owner:null,null,it.x,it.y-28);
      const a=Math.atan2(f.y-(it.y-28),f.x-it.x);
      f.vx+=Math.cos(a)*430*fall;f.vy+=Math.sin(a)*430*fall-170;
    }
  }
  // Explosão em cadeia usa timer da SIMULAÇÃO (não setTimeout): com
  // pausa/tutorial aberto nada explode nem causa dano; ao retomar,
  // a cadeia continua de onde parou, sem salto.
  for(const o of state.interactives)
    if(o!==it&&o.kind==="barrel"&&o.active&&Math.hypot(o.x-it.x,o.y-it.y)<190){
      o.chainT=Math.min(o.chainT==null?0.14:o.chainT,0.14);
      o.chainOwner=owner;
    }
  return true;
}
function damage(victim,amount,attacker,weaponId,hitX,hitY){
  if(!victim.alive||amount<=0)return;
  // fogo amigo desligado nos modos em equipe
  if(attacker&&attacker!==victim&&attacker.team!=null&&attacker.team===victim.team)return;
  if(victim.spawnProtectT>0&&amount<900)return; // proteção breve ao renascer
  if(window.SaltoFeatures&&SaltoFeatures.adjustDamage){
    amount=SaltoFeatures.adjustDamage(victim,amount,attacker,weaponId,hitX,hitY);
    if(amount<=0)return;
  }
  if(attacker&&attacker.dmgMul)amount=Math.round(amount*attacker.dmgMul);
  // Item 2: pequeno desconto de dano bot->humano só nas dificuldades
  // altas (Difícil x0,88 / Muito difícil x0,84; Fácil/Normal x1).
  // Bot->bot, humano->bot, humano x humano (LAN) e chefe->humano
  // continuam com o dano normal. Vale p/ local e convidado LAN.
  if(attacker&&attacker!==victim&&!isHumanFighter(attacker)&&!attacker.isBoss&&isHumanFighter(victim))
    amount=Math.round(amount*botDamageToHumanMul(difficultyConfig())*10)/10;
  let left=amount;
  victim.shieldRegenT=isHumanFighter(victim)?HUMAN_SURVIVAL.regenDelay:6;
  if(victim.shield>0){
    // Item 3: pistola/rifle na mão de humano derretem o escudo de bot
    // (não-chefe) mais rápido; o que sobra p/ a vida é dano normal.
    const shieldMul=(attacker&&isHumanFighter(attacker)&&!isHumanFighter(victim)&&
      !victim.isBoss&&BALANCE.humanShieldMul[weaponId])||1;
    const absorbed=Math.min(left*shieldMul,victim.shield*BALANCE.shieldAbsorbFactor);
    victim.shield=Math.max(0,Math.round((victim.shield-absorbed/BALANCE.shieldAbsorbFactor)*1000)/1000);
    left=Math.max(0,left-absorbed/shieldMul); if(left<0.01)left=0;victim.shieldHitT=0.32;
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
  victim.hurtDir=attacker&&attacker!==victim?(Math.sign(victim.x-attacker.x)||victim.facing):victim.facing;
  if(weaponId&&WEAPONS[weaponId]&&WEAPONS[weaponId].slow)victim.slowT=1.6;
  if(settings.dmgNumbers)
    addText(victim.x+rand(-12,12),victim.y-50,"-"+Math.round(amount),victim.isPlayer?"#ff7a7a":"#ffe9a3",victim.isPlayer?19:16);
  burst(victim.x,victim.y-8,7,victim.body,240,0.35,3.5,600);
  if(attacker&&attacker.isPlayer&&!victim.isPlayer){state.hitmark=130;SFX.hit();}
  if(victim.isPlayer){
    SFX.hurt();state.dmgT=420;vibrate(28);
    if(attacker)state.dmgDir=Math.atan2(attacker.y-victim.y,attacker.x-victim.x);
  }
  if(victim.hp<=0)kill(victim,attacker,weaponId);
}
function kill(victim,attacker,weaponId){
  if(victim&&victim.isPlayer)resetAllInputs();
  if(window.SaltoFeatures&&SaltoFeatures.beforeKill)SaltoFeatures.beforeKill(victim,attacker,weaponId);
  victim.hp=0;victim.alive=false;victim.deaths++;victim.deadT=0;victim.respawnT=2.6;
  victim.deathDir=attacker&&attacker!==victim?(Math.sign(victim.x-attacker.x)||victim.facing):victim.facing;
  victim.crouchAmt=0;victim.crouchWantT=0;
  victim.aiTarget=null;victim.auraShieldT=0;victim.auraHealT=0;victim.auraHitT=0;
  victim.spawnProtectT=0;victim.meleeT=0;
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
    if(window.SaltoFeatures&&SaltoFeatures.afterKill)SaltoFeatures.afterKill(victim,attacker,weaponId);
    if(attacker.team!=null&&(state.matchMode==="teams"||
       (state.matchMode==="arena"&&state.lanRelation==="ally")))
      state.teamScore[attacker.team]++;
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
    if(victim.isPlayer){
      // coop LAN aliado: só acaba quando os dois humanos caem; com o
      // convidado vivo o anfitrião renasce como qualquer aliado
      const allyHumanAlive=state.lanRelation==="ally"&&
        state.fighters.some(f=>f.remote&&f.alive);
      if(allyHumanAlive)victim.respawnT=2.6;
      else endMatch();
    }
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
      const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":p.kind==="buff"?"#c4b5fd":((window.SaltoFeatures&&SaltoFeatures.rarityColor)?SaltoFeatures.rarityColor(p.rarity):"#ffd76a");
      if(p.kind==="health"){
        if(f.hp>=(f.hpMax||100))continue;
        f.hp=Math.min(f.hpMax||100,f.hp+p.amount);f.healAnimT=0.85;f.auraHealT=3.6;
        for(let i=0;i<9;i++)spawnFx({kind:"cross",x:f.x+rand(-24,24),y:f.y+rand(-6,26),
          t:-i*0.045,dur:0.8,color:"#51ff8a"});
        if(f.isPlayer){addText(f.x,f.y-64,"+"+p.amount+" VIDA","#51ff8a",19);SFX.heal();}
        else sfxAt("heal",f.x,f.y,0.55);
      }else if(p.kind==="shield"){
        if(f.shield>=100)continue;
        f.shield=Math.min(100,f.shield+p.amount);f.shieldAnimT=0.9;f.auraShieldT=3.6;
        if(f.isPlayer){addText(f.x,f.y-64,"+"+p.amount+" ESCUDO","#7df3ff",19);SFX.shieldUp();}
        else sfxAt("shieldUp",f.x,f.y,0.55);
      }else if(p.kind==="buff"){
        if(window.SaltoFeatures&&SaltoFeatures.applyBuffPickup)SaltoFeatures.applyBuffPickup(f,p);
        f.pickupAnimT=0.55;
      }else{
        // Bot não pega arma fora do banco dele (sem pose = mão errada);
        // deixa no chão para o jogador/outro bot. Repetida ele pega:
        // só soma munição e restaura a durabilidade.
        if(!isHumanFighter(f)&&!f.inv[p.weapon]&&!botWeaponAllowed(f,p.weapon))continue;
        const isNew=giveWeapon(f,p.weapon,p.rarity),replaced=f.lastReplacedWeapon;f.pickupAnimT=0.55;
        spawnFx({kind:"ring",x:p.x,y:p.y,t:0,dur:0.55,color:"#ffd76a"});
        if(isHumanFighter(f)){
          // privado.10 (pedido do Gabriel): pegar NÃO troca a arma da
          // mão — ela entra no inventário/card e ele troca quando quer.
          // Só troca sozinho se a atual quebrou/acabou (fallback).
          if(!weaponUsable(f,f.weapon))switchToUsableWeapon(f,"empty");
          if(f.isPlayer){
            const pp={x:VW/2+(p.x-state.cam.x)*cameraZoom(),y:VH/2+(p.y-state.cam.y)*cameraZoom()};
            spawnFx({kind:"flyWeapon",weapon:p.weapon,sx:pp.x,sy:pp.y,t:0,dur:0.55,color:"#ffd76a"});
            addText(f.x,f.y-64,WEAPONS[p.weapon].name+(isNew?(replaced?" guardada (saiu "+WEAPONS[replaced].name+")":" guardada"):" +munição"),"#ffd76a",19);SFX.pickup();
            updateCards(true);
          }
        }else{
          // bot pode equipar a que pegou (lógica dele), mas com a troca
          // completa: animação, cooldown e recarga cancelada — nunca a
          // atribuição direta que herdava recarga/cooldown da anterior.
          if(isNew&&Math.random()<0.8)selectWeapon(f,p.weapon);
          sfxAt("pickup",f.x,f.y,0.5);
        }
      }
      burst(p.x,p.y,18,color,250,0.45,3.8);
      if(window.SaltoFeatures&&SaltoFeatures.afterPickup)SaltoFeatures.afterPickup(f,p);
      p.active=false;p.timer=p.kind==="weapon"?12:10;
      break;
    }
  }
}
// ---------------------------------------------------------------- IA dos bots
function groundAhead(f,dir){
  const px=f.x+dir*(f.w/2+26), py=f.y+f.h/2+14;
  return PLATFORMS.some(p=>px>p.x&&px<p.x+p.w&&py>p.y-6&&py<p.y+p.h+70);
}
/* ---------- navegação dos bots com plataformas sólidas (privado.8) ----
   Grafo de plataformas do mapa (cache por mapa): arestas de andar,
   cair pela borda, pular pela borda/vão (nunca através do piso) e
   elevador da Aurora (embarcar, esperar, subir/descer, sair). O bot
   segue waypoints (takeoff -> pouso) em vez de perseguir o alvo em
   linha reta batendo a cabeça no teto. Campanha/chefes/ondas/LAN usam
   o mesmo botThink do anfitrião, então herdam as rotas. */
let _navCache={mapId:null,nodes:[],edges:[]};
function _navClampX(n,x,inset){
  inset=inset==null?30:inset;
  return clamp(x,n.x+Math.min(inset,n.w/2),n.x+n.w-Math.min(inset,n.w/2));
}
function _navPathClear(x1,y1,x2,y2,apexY,skipA,skipB){
  const pts=[[x1,y1],[(x1+x2)/2,apexY==null?(y1+y2)/2:apexY],[x2,y2]];
  const walls=mapWalls(currentMap);
  for(let i=0;i<2;i++){
    const ax=pts[i][0],ay=pts[i][1],bx=pts[i+1][0],by=pts[i+1][1];
    for(const p of PLATFORMS){
      if(p===skipA||p===skipB||p.ground)continue;
      if(segmentIntersectsRect(ax,ay,bx,by,
        {x:p.x-16,y:p.y-4,w:p.w+32,h:p.h+8}))return false;
    }
    for(const w of walls){
      if(segmentIntersectsRect(ax,ay,bx,by,
        {x:w.x-14,y:w.y-4,w:w.w+28,h:w.h+8}))return false;
    }
  }
  return true;
}
function navGraph(){
  if(_navCache.mapId===currentMap.id)return _navCache;
  const nodes=PLATFORMS.map((p,i)=>({i,p,x:p.x,y:p.y,w:p.w,
    cx:p.x+p.w/2,elevator:-1}));
  const edges=nodes.map(()=>[]);
  const add=(from,to,kind,takeoffX,landX,cost)=>{
    const list=edges[from];
    const old=list.find(e=>e.to===to&&e.kind===kind);
    const e={from,to,kind,takeoffX,landX,cost};
    if(old){if(cost<old.cost)Object.assign(old,e);}
    else list.push(e);
  };
  for(const a of nodes)for(const b of nodes){
    if(a===b)continue;
    const dy=b.y-a.y;
    const gap=Math.max(0,Math.max(a.x-(b.x+b.w),b.x-(a.x+a.w)));
    if(dy<-55&&dy>=-355){
      // subir: decola FORA da projeção do piso de cima (borda/vão)
      const cands=[a.x+28,a.x+a.w-28,
        _navClampX(a,b.x-56,24),_navClampX(a,b.x+b.w+56,24)];
      for(const tx of cands){
        if(tx>b.x-30&&tx<b.x+b.w+30)continue;
        const lx=_navClampX(b,tx,34);
        if(Math.abs(lx-tx)>345)continue;
        if(!_navPathClear(tx,a.y-34,lx,b.y-34,Math.min(a.y,b.y)-82,a.p,b.p))
          continue;
        add(a.i,b.i,"jump",tx,lx,Math.abs(lx-tx)+Math.abs(dy)*1.25+70);
      }
    }else if(dy>=-55&&dy<=580){
      if(Math.abs(dy)<=55&&gap<=330){
        const tx=gap===0?_navClampX(a,b.cx,28):
          (b.cx>a.cx?a.x+a.w-26:a.x+26);
        const lx=gap===0?_navClampX(b,a.cx,28):
          (b.cx>a.cx?b.x+30:b.x+b.w-30);
        if(_navPathClear(tx,a.y-34,lx,b.y-34,
          Math.min(a.y,b.y)-(gap>24?105:36),a.p,b.p))
          add(a.i,b.i,gap>24?"gap":"walk",tx,lx,
            Math.abs(lx-tx)+Math.abs(dy)+30);
      }else if(dy>55){
        for(const tx of[a.x-14,a.x+a.w+14]){
          const lx=_navClampX(b,tx,34);
          if(Math.abs(lx-tx)>390)continue;
          if(!_navPathClear(tx,a.y-34,lx,b.y-34,
            Math.min(a.y,b.y)-30,a.p,b.p))continue;
          add(a.i,b.i,"drop",tx,lx,Math.abs(lx-tx)+dy*0.45+35);
        }
      }
    }
  }
  if(SHIP&&SHIP.elevators){
    SHIP.elevators.forEach((def,ei)=>{
      const decks=[600,900,1200,1500],enodes=[];
      for(const deckY of decks){
        const n={i:nodes.length,p:null,x:def.x,y:deckY,w:150,
          cx:def.x+75,elevator:ei};
        nodes.push(n);edges.push([]);enodes.push(n);
        for(const a of nodes.slice(0,PLATFORMS.length)){
          if(a.y!==deckY)continue;
          const adjacent=Math.abs((a.x+a.w)-def.x)<34||
            Math.abs(a.x-(def.x+150))<34;
          if(!adjacent)continue;
          const tx=a.cx<def.x?a.x+a.w-26:a.x+26;
          add(a.i,n.i,"board",tx,n.cx,90);
          add(n.i,a.i,"board",n.cx,tx,90);
        }
      }
      for(let k=0;k<enodes.length;k++)for(let j=0;j<enodes.length;j++){
        if(k===j)continue;
        add(enodes[k].i,enodes[j].i,"elevator",enodes[k].cx,
          enodes[j].cx,Math.abs(enodes[j].y-enodes[k].y)*0.9+80);
      }
    });
  }
  _navCache={mapId:currentMap.id,nodes,edges};
  return _navCache;
}
function navNodeAt(x,feetY){
  const g=navGraph();let best=null,bestScore=1e12;
  for(const n of g.nodes){
    if(n.elevator>=0)continue;
    const outside=x<n.x?n.x-x:x>n.x+n.w?x-(n.x+n.w):0;
    const dy=feetY-n.y;
    if(outside>190||dy<-170||dy>150)continue;
    const score=Math.abs(dy)*2.2+outside*1.6+(n.p&&n.p.ground?24:0);
    if(score<bestScore){bestScore=score;best=n;}
  }
  return best;
}
function navRoute(fromI,toI){
  const g=navGraph(),n=g.nodes.length;
  if(fromI==null||toI==null||fromI===toI)return [];
  const dist=new Array(n).fill(Infinity),prev=new Array(n).fill(null);
  const done=new Array(n).fill(false);dist[fromI]=0;
  for(let iter=0;iter<n;iter++){
    let u=-1,best=Infinity;
    for(let i=0;i<n;i++)if(!done[i]&&dist[i]<best){best=dist[i];u=i;}
    if(u<0)break;done[u]=true;
    if(u===toI)break;
    for(const e of g.edges[u]){
      const nd=dist[u]+e.cost;
      if(nd<dist[e.to]){dist[e.to]=nd;prev[e.to]=e;}
    }
  }
  if(!isFinite(dist[toI]))return null;
  const path=[];let cur=toI;
  while(cur!==fromI){const e=prev[cur];if(!e)return null;
    path.unshift(e);cur=e.from;}
  return path;
}
function navCurrentNode(f){
  const g=navGraph();
  if(f.standingOn&&f.standingOn.elevator){
    const ei=state.elevators.indexOf(f.standingOn);
    let best=null,bd=1e12;
    for(const n of g.nodes)if(n.elevator===ei){
      const d=Math.abs(n.y-f.standingOn.y);
      if(d<bd){bd=d;best=n;}
    }
    if(best)return best;
  }
  return navNodeAt(f.x,f.y+f.h/2);
}
/* Devolve {move,wantJump,elevatorWantUp,kind} ou null (rota direta). */
function navPlan(f,goalX,goalFeetY){
  const ai=f.ai,g=navGraph();
  const from=navCurrentNode(f),to=navNodeAt(goalX,goalFeetY);
  if(!from||!to||from.i===to.i){ai.navPath=null;ai.navGoalNode=null;return null;}
  const pathStale=ai.navPath&&ai.navPath.length&&
    from.i!==ai.navPath[0].from&&
    !ai.navPath.some(e=>e.from===from.i||e.to===from.i)&&
    !(f.standingOn&&f.standingOn.elevator);
  if(ai.navGoalNode!==to.i||!ai.navPath||
     (pathStale&&state.time-(ai.navT||-9)>1.4)){
    ai.navPath=navRoute(from.i,to.i);ai.navGoalNode=to.i;ai.navT=state.time;
  }
  let path=ai.navPath;
  if(!path||!path.length){
    // sem rota no grafo: sai de baixo do piso pela borda mais perto
    const feet=f.y+f.h/2;
    for(const p of PLATFORMS){
      if(p.ground||f.x<p.x-10||f.x>p.x+p.w+10)continue;
      if(p.y+p.h<feet-190||p.y>feet-70)continue;
      const edgeX=f.x<p.x+p.w/2?p.x-52:p.x+p.w+52;
      return {move:Math.sign(edgeX-f.x)||1,
        wantJump:Math.abs(edgeX-f.x)<46&&!!f.onGround,
        elevatorWantUp:null,kind:"escape"};
    }
    return null;
  }
  // avança passos já cumpridos
  while(path.length){
    const e=path[0],dest=g.nodes[e.to];
    const onElevator=!!(f.standingOn&&f.standingOn.elevator);
    if(e.kind==="elevator"&&onElevator&&
       Math.abs(f.standingOn.y-dest.y)<26){path.shift();continue;}
    if(from.i===e.to&&e.kind!=="elevator"){path.shift();continue;}
    break;
  }
  if(!path.length)return null;
  const e=path[0],dest=g.nodes[e.to];
  const out={move:0,wantJump:false,elevatorWantUp:null,kind:e.kind};
  const toward=x=>Math.abs(x-f.x)>16?Math.sign(x-f.x):0;
  if(e.kind==="elevator"){
    const cab=state.elevators[dest.elevator];
    if(f.standingOn===cab){
      out.move=toward(dest.cx);
      out.elevatorWantUp=dest.y<cab.y-8?true:dest.y>cab.y+8?false:null;
    }else out.move=toward(dest.cx);
    return out;
  }
  if(e.kind==="board"){
    const cab=state.elevators[dest.elevator];
    if(dest.elevator>=0&&cab&&Math.abs(cab.y-dest.y)>34&&
       !(f.standingOn===cab)){
      // espera na borda do poço (não cai no vão chamando o elevador)
      out.move=toward(e.takeoffX);return out;
    }
    out.move=toward(e.landX);return out;
  }
  if(f.onGround&&Math.abs(f.x-e.takeoffX)>30&&
     Math.abs((f.y+f.h/2)-g.nodes[e.from].y)<70){
    out.move=toward(e.takeoffX);return out;
  }
  out.move=toward(e.landX)||(e.landX>=f.x?1:-1);
  if(e.kind==="jump"||e.kind==="gap"){
    if(f.onGround)out.wantJump=true;
    else if(f.vy>25&&f.jumps===1&&(f.y+f.h/2)>dest.y-24)
      out.wantJump=true;
  }else if(e.kind==="drop"&&f.onGround&&ai.stuckT>0.5){
    out.wantJump=true;
  }
  return out;
}
const NAV={graph:navGraph,nodeAt:navNodeAt,route:navRoute,plan:navPlan};
const _attackersCache={step:-1,map:new Map()};
function botThink(f,dt){
  const ai=f.ai;ai.thinkT-=dt;ai.strafeT-=dt;
  const pers=f.personality||{aggression:1,heal:0.5,accuracy:0.82,strafe:1,weaponPref:[]};
  const diff=difficultyConfig();
  // skill externa (missão da campanha multiplica ai.skill, chefe nasce
  // com 1.02): captura o fator em vez de apagar, e soma com a dificuldade
  // escolhida nas configurações. ai.skill continua mandando na velocidade
  // do bot (base 280), a dificuldade não mexe nisso.
  if(ai._skillWritten==null)
    ai.extSkillMul=clamp(ai.skill/Math.max(0.3,pers.accuracy),0.6,1.45);
  else if(Math.abs(ai.skill-ai._skillWritten)>0.001)
    ai.extSkillMul=clamp(ai.extSkillMul*(ai.skill/Math.max(0.1,ai._skillWritten)),0.5,1.6);
  ai.skill=clamp(pers.accuracy*ai.extSkillMul,0.5,1.12);
  ai._skillWritten=ai.skill;
  const effAcc=clamp(pers.accuracy*ai.extSkillMul*diff.accuracyMul,0.35,1.05);
  ai.effAcc=effAcc;
  if(ai.strafeT<=0){ai.strafe=Math.random()<0.5?-1:1;ai.strafeT=rand(0.7,1.8)/pers.strafe;}

  // Alvo equilibrado: distância + vida baixa + oportunidade, com
  // penalidade para humanos e teto de bots focando CADA humano ao
  // mesmo tempo (item 2: máx. 2 no Difícil/Muito difícil; vale p/ o
  // jogador local e p/ o convidado LAN, que é remote na simulação).
  ai.retargetT-=dt;ai.reactT-=dt;
  // contagem de foco em humanos: uma vez por passo, não por bot
  if(_attackersCache.step!==perfState.simSteps){
    _attackersCache.step=perfState.simSteps;
    _attackersCache.map.clear();
    for(const o of state.fighters){
      if(!o.alive||isHumanFighter(o)||!o.ai||!o.ai.target)continue;
      if(isHumanFighter(o.ai.target))
        _attackersCache.map.set(o.ai.target,
          (_attackersCache.map.get(o.ai.target)||0)+1);
    }
  }
  const attackersOnHuman=_attackersCache.map;
  let target=ai.target&&ai.target.alive?ai.target:null,bestD=target?dist2(f.x,f.y,target.x,target.y):1e12;
  // já passou do teto no humano e não está colado nele: troca de alvo já
  if(target&&isHumanFighter(target)&&bestD>260*260&&
     (attackersOnHuman.get(target)||0)>=diff.maxAttackersOnPlayer)
    ai.retargetT=Math.min(ai.retargetT,0.2);
  if(!target||ai.retargetT<=0){
    ai.retargetT=rand(0.9,1.8);
    let bestScore=1e18;
    for(const o of state.fighters){
      if(o===f||!o.alive)continue;
      if(f.team!=null&&o.team===f.team)continue;        // nunca ataca a própria equipe
      const d=Math.sqrt(dist2(f.x,f.y,o.x,o.y));
      let score=d*(0.72+0.28*(o.hp+o.shield)/140)/(pers.aggression*diff.aggressionMul);
      if(o===target)score*=0.78;                          // teimosia: não troca toda hora
      if(isHumanFighter(o)){
        score*=diff.playerScoreMul;                       // não persegue humano à toa
        // teto de foco: com o teto cheio e longe, praticamente sai da
        // disputa (só fica se for a única opção ou estiver colado)
        if((attackersOnHuman.get(o)||0)>=diff.maxAttackersOnPlayer&&d>=260)score*=8;
        if(d<300)score*=0.55;                             // mas se estiver colado, luta
      }
      score*=rand(0.9,1.1);
      if(score<bestScore){bestScore=score;target=o;bestD=d*d;}
    }
    if(target!==ai.target){ // reação humana ao trocar de alvo
      ai.reactT=Math.max(ai.reactT,rand(diff.reaction[0],diff.reaction[1])*(target&&isHumanFighter(target)?1.25:1));
      ai.aimErrTarget=null;
    }
    ai.target=target;
  }

  let goalX=target?target.x:WORLD.w/2, goalY=target?target.y:WORLD.h/2;
  if(ai.thinkT<=0){
    ai.thinkT=0.28;ai.goal=null;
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
      const wp=state.pickups.filter(p=>p.active&&p.kind==="weapon"&&(f.inv[p.weapon]?f.inv[p.weapon].dur<45:botWeaponAllowed(f,p.weapon)))
        .sort((a,b)=>dist2(f.x,f.y,a.x,a.y)-dist2(f.x,f.y,b.x,b.y))[0];
      if(wp&&dist2(f.x,f.y,wp.x,wp.y)<760*760)ai.goal=wp;
    }
    // privado.10: bot só equipa arma do banco dele (preferidas +
    // pistola + inicial); fora disso a mão desenharia outra arma.
    const pref=[...pers.weaponPref,"pistol"].filter(id=>botWeaponAllowed(f,id));
    if(f._bankWeapons)for(const id of f._bankWeapons)if(!pref.includes(id))pref.push(id);
    for(const id of pref){
      const inv=f.inv[id];
      if(inv&&weaponUsable(f,id)&&(id==="pistol"||inv.dur==null||inv.dur>12)){
        // escopeta só de perto; longe, prefere outra
        if(id==="shotgun"&&target&&bestD>420*420)continue;
        if(f.weapon!==id&&Math.random()<0.8)selectWeapon(f,id);
        break;
      }
    }
    const cur=f.inv[f.weapon];
    if(cur&&cur.mag===0)startReload(f);
  }
  if(ai.goal&&ai.goal.active){goalX=ai.goal.x;goalY=ai.goal.y;}
  
  // objetivos dos modos novos (bots jogam cada modo de verdade)
  if(state.matchMode==="core"&&state.core){
    const core=state.core,base=state.bases[f.team];
    if(core.carrier===f){goalX=base.x;goalY=base.y-40;}
    else if(core.carrier&&core.carrier.team===f.team){goalX=core.carrier.x-90;goalY=core.carrier.y;}
    else if(core.carrier){goalX=core.carrier.x;goalY=core.carrier.y;}
    else{goalX=core.x;goalY=core.y;}
    ai.goal=null;
  }else if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;
    const off=(f.idx%3-1)*80;
    if(Math.hypot(f.x-z.x,f.y-z.y)>z.r*0.55||!target||Math.hypot(target.x-f.x,target.y-f.y)>520){
      goalX=z.x+off;goalY=z.y;ai.goal=null;
    }
  }else if(state.matchMode==="waves"&&f.team===0&&player.alive){
    if(!target||Math.hypot(target.x-f.x,target.y-f.y)>700){
      goalX=player.x+(f.idx===1?-150:150);goalY=player.y;ai.goal=null;
    }
  }

  // evento perigoso: bot procura abrigo (interior/cobertura/alto/longe da
  // zona) já no aviso, sem parar de atirar se tiver linha de visão
  const evGoal=eventBotGoal(f);
  ai.eventGoal=evGoal;
  if(evGoal){goalX=evGoal.x;goalY=evGoal.y;}
  const dx=goalX-f.x, dy=goalY-f.y;
  const distT=target?Math.hypot(target.x-f.x,target.y-f.y):9999;
  // visão de verdade: parede/porta fechada entre o bot e o alvo = sem tiro
  // (ele anda até o alvo/porta em vez de atirar na parede)
  const losRange=activeEvent("blackout")?610:920; // apagão: visão curta
  let los=false;
  if(target&&distT<losRange){
    if(ai._losTarget===target&&state.time-(ai._losT||-9)<0.08)los=ai._los;
    else{
      los=lineOfSight(f.x,f.y-12,target.x,target.y-12);
      ai._los=los;ai._losTarget=target;ai._losT=state.time;
    }
  }

  // ocasionalmente agacha para atirar em alvo abaixo / segurar posição
  if(f.onGround&&target&&los&&distT<560&&(target.y-f.y>150||Math.random()<dt*0.05))
    f.crouchWantT=Math.max(f.crouchWantT||0,rand(0.5,1.1));
  let move=0;
  const modeGoal=state.matchMode==="core"||state.matchMode==="defend"||state.matchMode==="waves";
  if(ai.goal||modeGoal||ai.eventGoal){ move=Math.abs(dx)>24?Math.sign(dx):0; }
  else if(target){
    if(distT>340/diff.aggressionMul)move=Math.sign(dx);
    else if(distT<150/Math.sqrt(diff.aggressionMul))move=-Math.sign(dx);
    else move=ai.strafe*(los?1:Math.sign(dx)||1);
    if(dy>190&&Math.abs(dx)<130)move=ai.strafe; // alvo embaixo: procura a borda
  }
  // gelo quebradiço: bot não fica parado rachando o chão
  if(activeEvent("brittleIce")&&f.onGround&&move===0)move=ai.strafe;
  // Rota com plataformas sólidas (privado.8): objetivo em outro piso,
  // sem visão ou longe -> waypoints por borda/vão/elevador. Combate
  // próximo com visão continua livre (strafe), sem rota forçada.
  ai.elevatorWantUp=null;ai.navKind=null;
  const goalFeetY=(ai.goal&&ai.goal.active)?ai.goal.y+34:goalY+f.h/2;
  const needNav=!!(ai.goal||modeGoal||ai.eventGoal)||
    !!(target&&(Math.abs(dy)>95||(!los&&distT>250)));
  const nav=needNav?navPlan(f,goalX,goalFeetY):null;
  if(nav){move=nav.move;ai.navKind=nav.kind;
    ai.elevatorWantUp=nav.elevatorWantUp;}
  else if(!needNav){ai.navPath=null;ai.navGoalNode=null;}
  // armadilha avisando/ativa no caminho: desvia, espera na borda ou
  // pula por cima (sem parar de mirar/atirar)
  const trapAvoid=trapBotAvoidance(f,move,goalX,goalY);
  ai.trapAvoid=trapAvoid.avoiding?trapAvoid.trapId:null;
  move=trapAvoid.move;
  // Anti-travamento: tentando andar e não saindo do lugar -> pula / muda de lado
  if(move!==0&&Math.abs(f.x-ai.lastX)<2&&f.onGround)ai.stuckT+=dt;else ai.stuckT=0;
  ai.lastX=f.x;
  ai.moveDir=move;

  ai.wantJump=false;
  if(nav){
    // a rota manda no pulo: só pula na borda/vão (ou propulsor p/ pousar)
    ai.wantJump=!!nav.wantJump;
    if(ai.stuckT>0.55&&f.onGround&&nav.kind!=="elevator"&&
       nav.kind!=="board"){ai.wantJump=true;ai.stuckT=0;}
  }else if(f.standingOn&&f.standingOn.elevator){
    ai.wantJump=false; // no elevador não pula: espera a cabine chegar
  }else if(f.onGround){
    if(dy<-70&&Math.abs(dx)<470){
      // alvo acima: só pula se não há piso sólido sobre a cabeça
      const feet=f.y+f.h/2;
      const overhead=PLATFORMS.some(p=>!p.ground&&
        f.x>p.x-8&&f.x<p.x+p.w+8&&p.y+p.h<feet-66&&p.y>feet-330);
      ai.wantJump=!overhead;
      if(overhead)move=f.x<1700?-1:1;
    }
    else if(move!==0&&!groundAhead(f,move)&&dy<120)ai.wantJump=Math.random()<0.85;
    else if(ai.stuckT>0.45){ai.wantJump=true;ai.strafe*=-1;ai.stuckT=0;}
    else if(Math.random()<dt*0.22)ai.wantJump=true;
  }else if(f.vy>60&&f.jumps===1&&dy<-40){
    ai.wantJump=true;
  }
  if(trapAvoid.wantJump&&!(f.standingOn&&f.standingOn.elevator))
    ai.wantJump=true;
  ai.moveDir=move;

  if(window.SaltoFeatures&&SaltoFeatures.botActions)SaltoFeatures.botActions(f,target,distT,los,dt);
  // ganhou linha de visão agora: tempo de reação antes do primeiro tiro
  if(los&&!ai.wasLos&&ai.losT<=0)
    ai.reactT=Math.max(ai.reactT,rand(diff.reaction[0],diff.reaction[1])*(target&&isHumanFighter(target)?1.25:1)*(activeEvent("blackout")?1.55:1));
  ai.wasLos=los;ai.losT=los?0.35:Math.max(0,(ai.losT||0)-dt);
  if(target&&los){
    // rajada/pausa: pausa é pausa de verdade (não come a próxima rajada)
    if(ai.pauseT>0){
      ai.pauseT-=dt;
      if(ai.pauseT<=0)ai.aimErrTarget=null; // nova rajada, novo erro
    }else{
      ai.burstT-=dt;
      if(ai.burstT<=0){ai.pauseT=rand(diff.pause[0],diff.pause[1]);ai.burstT=rand(diff.burst[0],diff.burst[1]);}
    }
    // erro persistente da rajada: sorteado uma vez, corrige aos poucos
    // (humano ajustando), nunca um sorteio novo a cada frame
    if(ai.aimErrTarget!==target){
      // erro da rajada com MÍNIMO obrigatório (item 1): nunca mira
      // perfeita, nem a bot mais precisa no Muito difícil
      ai.aimErr0=rollBotAimError(diff,effAcc,isHumanFighter(target))*eventAimErrorMul(f);
      ai.aimErr=ai.aimErr0;
      ai.leadFactor=rand(0.5,1.0); // previsão imperfeita, por rajada
      ai.aimErrTarget=target;
    }
    // corrige devagar e só até 72% do erro inicial: a rajada inteira
    // carrega o erro (humano ajustando), sem virar laser no fim dela
    ai.aimErr=ai.aimErr0*0.72+(ai.aimErr-ai.aimErr0*0.72)*Math.exp(-0.35*dt);
    const wSpeed=(WEAPONS[f.weapon]||{}).speed||950;
    const lead=clamp(distT/wSpeed,0,0.45)*diff.leadMul*ai.leadFactor;
    const tx=target.x+target.vx*lead, ty=target.y-10+target.vy*lead*0.5;
    const desired=Math.atan2(ty-(f.y-10),tx-f.x)+ai.aimErr;
    const turn=diff.turnRate*(0.85+effAcc*0.3);
    f.aim+=clamp(angDiff(desired,f.aim),-turn*dt,turn*dt);
    f.facing=Math.cos(f.aim)>=0?1:-1;
    f.aiTarget=target;
    if(ai.reactT<=0&&ai.pauseT<=0&&Math.abs(angDiff(desired,f.aim))<diff.fireAngle&&distT<Math.min(840,WEAPONS[f.weapon].range+50)){
      // Automática e semiautomática repetem enquanto a rajada dura;
      // quem manda no intervalo é a cadência (cooldown) de cada arma.
      tryShoot(f,botExtraSpread(diff,effAcc));
    }
  }else{
    f.aiTarget=null;
    if(move!==0)f.facing=move;
    f.aim=f.facing>0?0:Math.PI;
  }
  // hologramas/miragem: às vezes o bot gasta tiro na cópia falsa
  const decoyEv=activeEvent();
  if(decoyEv&&(decoyEv.id==="holograms"||decoyEv.id==="mirage")&&(decoyEv.decoys||[]).length){
    ai.decoyCd=Math.max(0,(ai.decoyCd||0)-dt);
    if((ai.decoyT||0)>0){
      ai.decoyT-=dt;
      const desired=Math.atan2((ai.decoyY-10)-(f.y-10),ai.decoyX-f.x);
      f.aim+=clamp(angDiff(desired,f.aim),-4.2*dt,4.2*dt);
      f.facing=Math.cos(f.aim)>=0?1:-1;
      if(ai.reactT<=0&&ai.pauseT<=0&&Math.abs(angDiff(desired,f.aim))<0.2)
        tryShoot(f,0.03);
    }else if(ai.decoyCd<=0&&Math.random()<dt*0.3){
      const near=decoyEv.decoys.filter(d=>dist2(f.x,f.y,d.x,d.y)<620*620);
      if(near.length){
        const d=near[Math.floor(Math.random()*near.length)];
        ai.decoyX=d.x;ai.decoyY=d.y;ai.decoyT=rand(0.6,1.15);
        ai.decoyCd=rand(2.6,5.2);
      }
    }
  }else ai.decoyT=0;
}

// ---------------------------------------------------------------- física / atualização
function insideShip(x,y){
  return !!(SHIP&&x>=SHIP.x&&x<=SHIP.x+SHIP.w&&y>=SHIP.y-30&&y<=SHIP.y+SHIP.h+30);
}
function gravityAt(x,y){
  const ev=activeEvent();
  if(ev){
    if(ev.id==="gravityFail") // flutua dentro e fora da nave
      return SHIP?(insideShip(x,y)?0.34:0.14):0.3;
    if(ev.id==="resonance")return 0.62;   // gravidade leve da gruta
    if(ev.id==="emp")return 0.52+0.24*Math.sin(state.time*2.3); // instável
  }
  // Fora da nave: gravidade do espaço (queda lenta, saltos altos, deriva).
  if(SHIP)return insideShip(x,y)?1:0.21;
  if(currentMap.id==="submersa")return 0.52;      // flutuação debaixo d'água
  return 1;
}
function windAt(x,y){
  const ev=activeEvent();
  if(!ev)return 0;
  const inten=eventInten(ev);
  let wind=0;
  if(ev.id==="solar"&&SHIP&&!insideShip(x,y))wind=Math.sin(state.time*0.7)*190;
  else if(ev.id==="blizzard")wind=Math.sin(state.time*0.9)*340;
  else if(ev.id==="sandstorm")wind=310+Math.sin(state.time*1.3)*150;
  else if(ev.id==="current")wind=Math.sin(state.time*0.55)*310;
  else return 0;
  wind*=inten;
  // cobertura (plataforma acima/interior) corta o empurrão: counterplay
  if(ev.id!=="solar"&&hasRoofAt(x,y))wind*=0.25;
  return wind;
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
    f.vy=lowG?-585:-862;f.onGround=false;f.coyoteT=0;f.jumps=1;f.jumpBufferT=0;f.takeoffT=0.2;f.crouchAmt=0;
    burst(f.x,f.y+f.h/2,7,"#cfc6ff",160,0.3,3);
    if(f.isPlayer)SFX.jump();else sfxAt("jump",f.x,f.y,0.4);
    return true;
  }
  if(f.jumps===1){
    f.vy=lowG?-545:-792;f.jumps=2;f.jumpBufferT=0;f.takeoffT=0.2;
    spawnTrail(f,settings.quality==="performance"?9:18);
    sfxAt("thruster",f.x,f.y,f.isPlayer?1:0.75);
    return true;
  }
  return false;
}
// privado.12: grade de segurança em cada convés do poço do elevador.
// Sem ela, o vão de 150px entre conveses fazia o lutador cair um pouco
// e a lateral sólida do convés oposto zerava o movimento (enganchava
// andando). A grade sustenta a travessia horizontal quando a cabine
// está em outro andar; quem para no centro para embarcar continua
// caindo/transferindo para a cabine (ver filtro em moveFighter), e
// quem está na cabine atravessa a grade sem bater a cabeça.
function elevatorDeckYs(e){
  const ys=[];
  for(let y=e.yTop;y<=e.yBottom+1;y+=300)ys.push(y);
  if(ys[ys.length-1]!==e.yBottom)ys.push(e.yBottom);
  return ys;
}
function elevatorBridges(e){
  if(!e._bridges)e._bridges=elevatorDeckYs(e).map(y=>({
    x:e.x,y,w:e.w,h:24,elevatorBridge:true,elevatorRef:e}));
  return e._bridges;
}
function allPlatforms(){
  const list=PLATFORMS.concat(state.elevators);
  for(const e of state.elevators)list.push(...elevatorBridges(e));
  if(state.shortcut&&state.shortcut.t>0)list.push(state.shortcut);
  return list;
}
// Velocidades de corrida (v0.8.2): jogador 398 -> 330 px/s e base dos
// bots 338 -> 280 px/s (antes da habilidade), cerca de 17% mais calmo,
// com aceleração/frenagem proporcionais para continuar responsivo.
const MOVE_SPEEDS={player:330,botBase:280,groundAccel:3200,groundBrake:3000,airAccel:2100,spaceAccel:1650};
function moveFighter(f,dt,moveDir){
  const slowMul=Math.min(f.slowT>0?0.45:1,(f.eventSlowT||0)>0?0.62:1);
  const featureSpeed=(window.SaltoFeatures&&SaltoFeatures.speedMultiplier)?SaltoFeatures.speedMultiplier(f):1;
  // chuva neon acelera fora de cobertura; pressão profunda pesa sem proteção
  let eventSpeed=1;
  if(activeEvent("neonRain"))eventSpeed=hasRoofAt(f.x,f.y)?1.05:1.18;
  else if(activeEvent("deepPressure")&&!eventSheltered(f))eventSpeed=0.86;
  const maxSpeed=(f.isPlayer?MOVE_SPEEDS.player:MOVE_SPEEDS.botBase*f.ai.skill)*(f.speedMul||1)*slowMul*featureSpeed*eventSpeed;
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
  const slippery=(currentMap.id==="gelo"||(activeEvent("neonRain")&&!hasRoofAt(f.x,f.y)))&&f.onGround;
  // deriva externa do evento entra na velocidade-alvo (senão a frenagem
  // anularia vento/correnteza/magnetismo/onda em quem está no chão):
  // vento e correnteza empurram de verdade, cobertura já cortou no windAt.
  let extDrift=windAt(f.x,f.y)*(f.onGround?0.5:0.9);
  const magEv=activeEvent("magnetism");
  if(magEv){
    const dx=magEv.cx-f.x,dy=magEv.cy-f.y,d=Math.max(80,Math.hypot(dx,dy));
    const grip=f.crouchAmt>0.5?0.22:f.onGround?0.5:1;
    extDrift+=dx/d*320*eventInten(magEv)*clamp(1-d/1600,0.22,1)*grip;
  }
  const giantEv=activeEvent("giantCreature");
  if(giantEv&&giantEv.waveT<=0&&f.y>=620&&Math.abs(f.x-giantEv.waveX)<175)
    extDrift+=giantEv.waveDir*440*eventInten(giantEv);
  const targetVx=clamp(moveDir,-1,1)*maxSpeed+extDrift;
  let accel=f.onGround?((moveDir!==0||extDrift!==0)?MOVE_SPEEDS.groundAccel:MOVE_SPEEDS.groundBrake):MOVE_SPEEDS.airAccel;
  if(slippery)accel*=0.42;                       // gelo escorrega
  if(g<0.6&&!f.onGround)accel=MOVE_SPEEDS.spaceAccel;              // controle responsivo no espaço
  f.vx+=clamp(targetVx-f.vx,-accel*dt,accel*dt);
  if(f.dashT>0)f.vx=f.dashDir*860;
  if(moveDir!==0&&(f.isPlayer||!f.ai.target))f.facing=Math.sign(moveDir);
  if(g<0.6&&!f.onGround)f.vx*=Math.pow(0.55,dt); // leve deriva, sem perder controle
  f.vy=Math.min(f.vy+GRAV*g*dt,g<0.6?300:1250);
  const prevBottom=f.y+f.h/2,prevTop=f.y-f.h/2;
  const prevStandingOn=f.standingOn;
  const prevLeft=f.x-f.w/2,prevRight=f.x+f.w/2;
  f.x+=f.vx*dt;f.y+=f.vy*dt;
  f.x=clamp(f.x,52,WORLD.w-52);
  f.y=Math.max(f.y,36);
  f.onGround=false;f.standingOn=null;
  // Plataformas SÓLIDAS por baixo e nas laterais (privado.8, pedido do
  // Gabriel): pulando de baixo bate a cabeça na parte inferior e cai de
  // volta; para subir usa a borda/vão, porta, pad ou elevador. Vale p/
  // jogador, bots, chefe, convidado LAN (previsão local) e anfitrião
  // (simulação autoritativa do remoto), pois todos passam por aqui.
  // O pouso por cima continua o mesmo de antes.
  const movingHoriz=moveDir!==0||Math.abs(f.vx)>55;
  const platsNow=allPlatforms().filter(p=>{
    if(!p.elevatorBridge)return true;
    const cab=p.elevatorRef;
    // passageiro da cabine (ou pulando logo acima dela, já abaixo da
    // grade) não bate a cabeça na grade ao passar pelo convés
    if(prevStandingOn===cab)return false;
    if(prevBottom>p.y+30&&Math.abs(prevBottom-cab.y)<96)return false;
    // parado no centro esperando embarcar: a grade recolhe quando a
    // cabine está logo abaixo, e o lutador desce para dentro dela
    const centered=Math.abs(f.x-(cab.x+cab.w/2))<62;
    const cabBelow=cab.y-p.y;
    if(!movingHoriz&&centered&&cabBelow>6&&cabBelow<112)return false;
    return true;
  });
  if(f.vy<0){
    for(const p of platsNow){
      if(p.ground)continue;
      if(f.x+f.w/2>p.x+3&&f.x-f.w/2<p.x+p.w-3&&
         prevTop>=p.y+p.h-9&&f.y-f.h/2<p.y+p.h){
        f.y=p.y+p.h+f.h/2;f.vy=Math.max(f.vy,0);
        if(f.isPlayer&&state.mode==="playing")sfxAt("land",f.x,f.y,0.35);
        break;
      }
    }
  }
  // lateral da espessura: não entra pelo lado p/ depois "nascer" em cima
  for(const p of platsNow){
    if(p.ground||p.elevatorBridge)continue; // grade: sem lateral p/ enganchar
    const overlapY=f.y+f.h/2>p.y+5&&f.y-f.h/2<p.y+p.h-3;
    if(!overlapY)continue;
    if(f.vx>0&&prevRight<=p.x+7&&f.x+f.w/2>p.x){
      f.x=p.x-f.w/2;f.vx=Math.min(f.vx,0);
    }else if(f.vx<0&&prevLeft>=p.x+p.w-7&&f.x-f.w/2<p.x+p.w){
      f.x=p.x+p.w+f.w/2;f.vx=Math.max(f.vx,0);
    }
  }
  if(f.vy>=0){
    // atravessando (em movimento ou fora do centro) a grade vence a
    // cabine alinhada — ninguém é carregado sem querer no meio da
    // travessia; parado no centro, a cabine vence e embarca.
    const landingPlats=platsNow.slice().sort((a,b)=>{
      const rank=p=>p.elevatorBridge?
        ((movingHoriz||Math.abs(f.x-(p.elevatorRef.x+p.elevatorRef.w/2))>=62)?0:2):1;
      return rank(a)-rank(b);
    });
    for(const p of landingPlats){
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
  // beta.3: caiu no espaço/fora do mapa = morte e respawn normal,
  // para jogador, bots e convidado LAN (previsão local) e remoto
  // (anfitrião autoritativo) — todos passam por moveFighter.
  // O antigo "cabo de segurança" empurrava para cima para sempre e,
  // somado ao clamp de y em features.afterUpdate, prendia o lutador
  // vivo flutuando fora da nave (vídeo do Gabriel).
  if(f.alive&&(f.y-f.h/2>WORLD.h+40||f.x<-240||f.x>WORLD.w+240)){
    f.hp=0;kill(f,null,null);
    return;
  }
  advanceRunPhase(f,dt);
  if(f.slowT>0&&Math.random()<dt*14)
    state.particles.push({x:f.x+rand(-16,16),y:f.y+rand(-26,26),vx:rand(-20,20),vy:rand(-30,10),
      life:0.5,maxLife:0.5,color:"#bffcff",size:2.4,grav:0});
}
function updateFighterTimers(f,dt){
  if(window.SaltoFeatures&&SaltoFeatures.updateFighterFeature)SaltoFeatures.updateFighterFeature(f,dt);
  if(f.alive&&f.reloadT<=0)switchToUsableWeapon(f,"empty");
  if(f.cooldown>0)f.cooldown-=dt*1000;
  if(f.muzzle>0)f.muzzle-=dt*1000;
  if(f.recoilT>0)f.recoilT-=dt*1000;
  if(f.hurtFlash>0)f.hurtFlash-=dt*1000;
  if(f.slowT>0)f.slowT-=dt;
  if(f.eventSlowT>0)f.eventSlowT-=dt;
  if(f.iceCdT>0)f.iceCdT-=dt;
  if(f.iceDipT>0)f.iceDipT-=dt;
  if(f.spawnProtectT>0)f.spawnProtectT-=dt;
  if(f.flinchT>0)f.flinchT-=dt;
  if(f.shieldRegenT>0)f.shieldRegenT-=dt;
  else if(f.alive&&isHumanFighter(f)){
    // humano: após 5s sem dano, escudo +8/s até 100 e vida +3/s até 100.
    // No convidado LAN quem manda é o snapshot do anfitrião (autorita-
    // tivo): aqui só os timers descem p/ a aura não piscar entre snaps.
    if(!isLanGuest()){
      if(f.shield<HUMAN_SURVIVAL.shieldMax)
        f.shield=Math.min(HUMAN_SURVIVAL.shieldMax,f.shield+HUMAN_SURVIVAL.shieldRegen*dt);
      const hpCap=Math.min(HUMAN_SURVIVAL.hpMax,f.hpMax||HUMAN_SURVIVAL.hpMax);
      if(f.hp<hpCap)f.hp=Math.min(hpCap,f.hp+HUMAN_SURVIVAL.hpRegen*dt);
    }
  }
  else if(f.alive&&f.shield<50)f.shield=Math.min(50,f.shield+5*dt); // bot: regenera até metade
  // tronco acompanha a mira (suavizado)
  const pitch=Math.atan2(Math.sin(f.aim),Math.cos(f.aim)*f.facing);
  f.aimPitch=lerp(f.aimPitch||0,clamp(pitch,-1.15,1.15),1-Math.pow(0.0001,dt));
  if(f.spawnAnimT>0)f.spawnAnimT=Math.max(0,f.spawnAnimT-dt);
  if(f.shootAnimT>0)f.shootAnimT-=dt;
  if(f.pickupAnimT>0)f.pickupAnimT-=dt;
  if(f.shieldAnimT>0)f.shieldAnimT-=dt;
  if(f.healAnimT>0)f.healAnimT-=dt;
  if(f.shieldHitT>0)f.shieldHitT-=dt;
  if(f.landT>0)f.landT-=dt;
  if(f.takeoffT>0)f.takeoffT-=dt;
  if(f.crouchWantT>0)f.crouchWantT-=dt;
  // Agachar (visual): mirando bem para baixo no chão, sem correr — vale
  // para o jogador e para os bots (que também pedem crouchWantT às vezes).
  // Não muda controles, física nem hitbox; só a pose do rig.
  const crouchTarget=(f.alive&&f.onGround&&Math.abs(f.vx)<270&&
    (Math.sin(f.aim)>0.72||f.crouchWantT>0))?1:0;
  f.crouchAmt=lerp(f.crouchAmt||0,crouchTarget,1-Math.pow(0.000001,dt));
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
    const reloadMul=state.event&&state.event.active&&state.event.id==="overload"?1.5:1;
    f.reloadT-=dt*1000*reloadMul;
    if(f.reloadT<=0){
      const w=WEAPONS[f.weapon],inv=f.inv[f.weapon];
      if(inv){
        const magCap=(window.SaltoFeatures&&SaltoFeatures.magCapacity)?SaltoFeatures.magCapacity(f,f.weapon):w.mag;
        const need=Math.max(0,magCap-inv.mag),take=inv.reserve===Infinity?need:Math.min(need,inv.reserve);
        inv.mag+=take;if(inv.reserve!==Infinity)inv.reserve-=take;
      }
      f.reloadDur=0;sfxAt("reloadEnd",f.x,f.y,f.isPlayer?1:0.7);
      if(f.isPlayer)addText(f.x,f.y-62,"PRONTA!","#51ff8a",14);
    }
  }
  if(!f.alive){
    f.deadT+=dt;f.respawnT-=dt;
    const wavesEnemy=state.matchMode==="waves"&&f.team===1;
    const wavesPlayerDown=state.matchMode==="waves"&&f.isPlayer&&state.lanRelation!=="ally";
    if(f.respawnT<=0&&state.mode==="playing"&&!wavesEnemy&&!wavesPlayerDown)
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
  if(window.SaltoFeatures&&SaltoFeatures.updatePlayerFeature&&SaltoFeatures.updatePlayerFeature(dt)){
    updateLocalAim(dt); // torreta: joystick continua mirando (sem assistência)
    return;
  }
  const move=playerMoveInput();
  // pulo/propulsor antes de mover: resposta imediata ao toque
  if(jumpQueued||player.jumpBufferT>0){
    if(jump(player))jumpQueued=false;
    else if(player.onGround||player.coyoteT>0||player.jumps<2)jumpQueued=false;
  }
  moveFighter(player,dt,move);
  const firing=aim.active||mouse.down||keys["j"]||keys["f"]||touch.aimJoy.firing;
  if(aim.active)updateAimFromScreen(aim.x,aim.y);
  else if(mouse.seen&&!touch.using&&(mouse.down||firing))updateAimFromScreen(mouse.x,mouse.y);
  updateLocalAim(dt);
  if(firing){
    // Segurar o joystick/toque/clique mantém o tiro: automática e
    // semiautomática repetem sozinhas na cadência própria da arma.
    tryShoot(player);
    player._triggerHeld=true;
  }else{
    player._triggerHeld=false;
    if(mouse.seen&&!touch.using){
      updateAimFromScreen(mouse.x,mouse.y);
      updateLocalAim(dt);
    }else if(move!==0&&!aim.active&&!touch.aimJoy.active){
      player.facing=Math.sign(move);
      player.aim=move>0?0:Math.PI;player._aimRaw=player.aim;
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
        spawnParticle(b.x,b.y,rand(-24,24),rand(-24,24),0.18,0.18,"#c792ff",3.2,0);
    }
    // magnetismo: projéteis metálicos curvam para o reator (energia/plasma/
    // íons/crio não são metálicos e passam retos — counterplay de arma)
    const magEv=activeEvent("magnetism");
    if(magEv&&["pistol","smg","rifle","shotgun","sniper","heavy","grenade","rocket"].includes(b.weapon)){
      const dx=magEv.cx-b.x,dy=magEv.cy-b.y,d=Math.max(70,Math.hypot(dx,dy));
      const sp=Math.hypot(b.vx,b.vy),acc=880*eventInten(magEv)*dt;
      b.vx+=dx/d*acc;b.vy+=dy/d*acc;
      const ns=Math.hypot(b.vx,b.vy)||1;
      b.vx=b.vx/ns*sp;b.vy=b.vy/ns*sp;
    }
    // Magnetismo limitado do projétil (Assistência Preditiva 2.0): só tiro
    // que nasceu perto do alvo travado/candidato, só no começo do voo, com
    // orçamento total de curva e teto de giro por segundo — sem teleguiado,
    // sem atravessar parede (LOS checada a cada quadro) e sem agir de longe.
    if(b.assistMagnet>0&&b.magnetBudget>0&&b.age<0.5&&b.assistTarget&&b.assistTarget.alive&&
       b.assistTarget.invisibleT<=0){
      const t=b.assistTarget;
      const distT=Math.hypot(t.x-b.x,(t.y+AIM_ASSIST.chestY)-b.y);
      if(distT<460&&lineOfSight(b.x,b.y,t.x,t.y-12)){
        const sp=Math.hypot(b.vx,b.vy)||1;
        const lead=clamp(distT/sp,0,0.6)*0.85;
        const desired=Math.atan2((t.y+AIM_ASSIST.chestY)+(t.vy||0)*lead-b.y,
                                 t.x+(t.vx||0)*lead-b.x);
        const cur=Math.atan2(b.vy,b.vx);
        const diff=angDiff(desired,cur);
        if(Math.abs(diff)<0.38){
          const turn=clamp(diff,-b.assistMagnet*dt,b.assistMagnet*dt);
          const capped=clamp(turn,-b.magnetBudget,b.magnetBudget);
          b.magnetBudget-=Math.abs(capped);
          const next=cur+capped;
          b.vx=Math.cos(next)*sp;b.vy=Math.sin(next)*sp;
        }
      }
    }
    const steps=(b.weapon==="rail"||b.weapon==="sniper")?5:3;
    let dead=b.life<=0;
    if(dead&&b.explosive)explode(b.x,b.y,b.owner,b.weapon);
    for(let s=0;s<steps&&!dead;s++){
      const prevX=b.x,prevY=b.y;
      b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
      if(b.weapon==="rocket"&&Math.random()<dt*10)
        spawnParticle(b.x,b.y,rand(-30,30),rand(-30,30),0.24,0.24,"#ffb35c",3.4,-160);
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
        if(window.SaltoFeatures&&SaltoFeatures.bulletHitSolid)SaltoFeatures.bulletHitSolid(hitSolid,b);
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
      // cristal instável: atirar nele explode (de longe é o counterplay)
      const cryEv=activeEvent("unstableCrystals");
      if(cryEv){
        let hitCrystal=null;
        for(const z of cryEv.zones||[]){
          if(z.spent)continue;
          if(Math.hypot(b.x-z.x,b.y-(z.y-34))<32){hitCrystal=z;break;}
        }
        if(hitCrystal){
          hitCrystal.hp-=b.dmg;
          burst(b.x,b.y,7,"#5eead4",240,0.3,3);
          if(hitCrystal.hp<=0)explodeCrystal(hitCrystal,b.owner);
          if(!b.pierce)dead=true;
          break;
        }
      }
      if(window.SaltoFeatures&&SaltoFeatures.bulletHitEntity&&SaltoFeatures.bulletHitEntity(b)){
        if(b.explosive)explode(b.x,b.y,b.owner,b.weapon);
        if(!b.pierce)dead=true;
        break;
      }
      for(const f of state.fighters){
        if(!f.alive||f===b.owner||b.hitSet.has(f))continue;
        if(isFriendlyFighter(b.owner,f))continue; // tiro atravessa aliado
        if((Math.abs(b.x-f.x)<f.w/2+4&&b.y>f.y-f.h/2-4&&b.y<f.y+f.h/2+4)||
           assistGrazeHit(b,prevX,prevY,f)){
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
    if(dead)b._dead=true;
  }
  compactInPlace(state.bullets,b=>b._dead,recycleBullet);
}

// ---------------------------------------------------------------- eventos dos mapas (v0.9 expandido)
// 3 eventos por mapa (24 no total). Sorteio sem repetir o anterior
// (state.lastEventId); o primeiro evento de cada partida é o clássico do
// mapa (compatibilidade com testes/ids antigos: solar, overload, blackout,
// resonance, blizzard, sandstorm, current, emp). Aviso compacto de 4s no
// canto (184x30, drawEventBanner) e duração ativa de 15-20s. Efeitos reais
// nos lutadores, zonas marcadas no mundo, cópias falsas sem colisão/dano,
// bots procurando abrigo e intensidade pela dificuldade:
// fácil/easy 0.65 · normal 1 · difícil/hard 1.3 (dano/empurrão/dreno).
// Dano ambiental é moderado, escudo primeiro e nunca morte instantânea:
// drenos contínuos param em 1 de vida; impactos têm teto e telegrafia.
// state.event é 100% serializável (sem funções/ciclos): zones/decoys são
// objetos simples, prontos para o snapshot LAN de features.js.
const EVENT_WARN_DUR=4;
const EVENT_INTENSITY={facil:0.65,easy:0.65,normal:1,dificil:1.3,hard:1.3,muitoDificil:1.45};
function eventIntensity(){
  const v=EVENT_INTENSITY[effectiveDifficultyId()];
  return typeof v==="number"?v:1;
}
function _ev(id,icon,name,desc,color,rgb,dur,danger){
  return {id,icon,name,desc,counterplay:desc,color,rgb,dur,danger:!!danger};
}
const MAP_EVENTS={
  aurora:[
    _ev("solar","☀","TEMPESTADE SOLAR","Fora da nave o escudo drena — entre na nave!","#ffd76a","255,190,80",18,true),
    _ev("gravityFail","🪐","FALHA DE GRAVIDADE","Gravidade falhando: todo mundo flutua — fique no convés e agache!","#7df3ff","125,243,255",16,true),
    _ev("debris","☄","CHUVA DE DESTROÇOS","Impactos marcados no casco — saia das zonas vermelhas!","#ffb35c","255,150,60",18,true),
  ],
  hangar:[
    _ev("overload","⚡","SOBRECARGA DO REATOR","Energia no máximo: tiros e recarga bem mais rápidos!","#ffb35c","255,150,60",16,false),
    _ev("plasmaLeak","♨","VAZAMENTO DE PLASMA","Poças de plasma queimam e lentificam — contorne pelas plataformas!","#a3e635","163,230,53",18,true),
    _ev("magnetism","🧲","MAGNETISMO DO REATOR","O reator puxa lutadores e tiros metálicos — agache e se afaste do centro!","#38c8ff","56,200,255",16,true),
  ],
  neon:[
    _ev("blackout","🌃","APAGÃO NEON","Visão curta no escuro — siga brilhos, tiros e o minimapa!","#ff6ee7","255,110,231",17,true),
    _ev("neonRain","🌧","CHUVA NEON","Chão rápido e escorregadio — freie cedo e use cobertura!","#38c8ff","56,200,255",16,true),
    _ev("holograms","👥","HOLOGRAMAS","Cópias falsas sem dano nem colisão — não gaste munição nelas!","#c792ff","199,146,255",18,false),
  ],
  gruta:[
    _ev("resonance","◆","RESSONÂNCIA PRISMA","Cristais vibrando: gravidade leve e saltos mais altos!","#2dd4bf","45,212,191",17,false),
    _ev("unstableCrystals","💎","CRISTAIS INSTÁVEIS","Cristais explodem ao atirar ou chegar perto — atire de longe!","#5eead4","94,234,212",19,true),
    _ev("sonicEcho","🔊","ECO SÔNICO","Ondas empurram do centro — parede na frente e agachar protegem!","#a78bfa","167,139,250",16,true),
  ],
  gelo:[
    _ev("blizzard","❄","NEVASCA","Vento forte empurrando — busque cobertura sob plataformas!","#a5f3fc","165,243,252",18,true),
    _ev("brittleIce","🧊","GELO QUEBRADIÇO","O gelo racha sob os pés — não pare no mesmo lugar!","#bae6fd","186,230,253",17,true),
    _ev("auroraPolar","🌌","AURORA POLAR","Em área aberta o escudo regenera — saia debaixo das plataformas!","#51ffbe","81,255,190",19,false),
  ],
  deserto:[
    _ev("sandstorm","🏜","TEMPESTADE DE AREIA","Areia e vento varrendo a colônia — cobertura reduz o empurrão!","#fbbf24","251,191,36",18,true),
    _ev("heatWave","🌡","ONDA DE CALOR","A mira oscila no sol — fique na sombra e atire em rajadas curtas!","#ff8a5c","255,138,92",16,true),
    _ev("mirage","👁","MIRAGEM","Silhuetas falsas no calor, sem dano — confira antes de atirar!","#ffd76a","255,215,106",18,false),
  ],
  submersa:[
    _ev("current","🌊","CORRENTEZA FORTE","A correnteza empurra todo mundo — segure posição sob cobertura!","#38c8ff","56,200,255",17,true),
    _ev("deepPressure","🫧","PRESSÃO PROFUNDA","Fora de proteção o escudo drena — suba ou fique sob cobertura!","#2dd4bf","45,212,191",18,true),
    _ev("giantCreature","🐙","CRIATURA GIGANTE","A onda da criatura arrasta embaixo — suba para as plataformas altas!","#818cf8","129,140,248",19,true),
  ],
  cidade:[
    _ev("emp","⚡","PULSO EMP","Gravidade e habilidades instáveis — fique no chão e confie nas armas!","#c4b5fd","167,139,250",16,true),
    _ev("toxicRain","☣","CHUVA TÓXICA","A chuva queima fora de cobertura — fique sob telhados e plataformas!","#a3e635","163,230,53",18,true),
    _ev("collapse","🏚","DESABAMENTO","Escombros caem nas zonas marcadas — saia de baixo delas!","#fbbf24","251,191,36",18,true),
  ],
};
// Compatibilidade: código/testes antigos liam MAP_EVENTS[mapa] como um
// objeto único (name/desc/color/icon/dur). O array carrega esses campos do
// evento clássico (primeiro da lista) sem deixar de ser array de 3.
for(const list of Object.values(MAP_EVENTS)){
  const first=list[0];
  list.id=first.id;list.icon=first.icon;list.name=first.name;
  list.desc=first.desc;list.color=first.color;list.rgb=first.rgb;list.dur=first.dur;
}
function eventDefById(id){
  for(const [mapId,list] of Object.entries(MAP_EVENTS)){
    const def=list.find(d=>d.id===id);
    if(def)return {def,mapId};
  }
  return null;
}
// Sorteio sem repetir seguido. Sem evento anterior na partida, entra o
// clássico do mapa (ids antigos esperados por testes e jogadores).
function pickMapEvent(mapId,eventId){
  const list=MAP_EVENTS[mapId]||MAP_EVENTS.aurora;
  if(eventId){
    const found=eventDefById(eventId);
    return found?found.def:null;
  }
  if(!state.lastEventId)return list[0];
  const pool=list.filter(d=>d.id!==state.lastEventId);
  return pool[Math.floor(Math.random()*pool.length)]||list[0];
}
function activeEvent(id){
  const ev=state.event;
  return ev&&ev.active&&(!id||ev.id===id)?ev:null;
}
function eventInten(ev){return ev&&typeof ev.intensity==="number"?ev.intensity:eventIntensity();}
// Cobertura: plataforma acima da cabeça (telhado) ou interior da nave.
const _roofCache={mapId:null,cells:new Map()};
function hasRoofAt(x,y){
  if(SHIP&&insideShip(x,y))return true;
  if(_roofCache.mapId!==currentMap.id){
    _roofCache.mapId=currentMap.id;_roofCache.cells.clear();
  }
  const key=(Math.floor(x/32)+64)*4096+(Math.floor(y/32)+64);
  let cached=_roofCache.cells.get(key);
  if(cached!==undefined)return cached;
  let result=false;
  for(const p of PLATFORMS){
    if(p.ground)continue;
    if(x>p.x+4&&x<p.x+p.w-4&&p.y<y-46&&p.y>y-370){result=true;break;}
  }
  if(_roofCache.cells.size>4000)_roofCache.cells.clear();
  _roofCache.cells.set(key,result);
  return result;
}
function eventZoneAt(ev,x,y,pad){
  if(!ev||!ev.zones)return null;
  for(const z of ev.zones){
    if(z.spent)continue;
    if(z.kind==="plasma"){
      if(Math.abs(x-z.x)<z.w/2+(pad||0)&&y>z.y-78&&y<z.y+16)return z;
    }else if(Math.hypot(x-z.x,y-(z.y-30))<(z.r||100)+(pad||0))return z;
  }
  return null;
}
// O lutador está protegido/abrigado do evento atual?
function eventSheltered(f,ev){
  ev=ev||state.event;
  if(!ev||!f)return true;
  switch(ev.id){
    case "solar": case "gravityFail": case "debris":
      return SHIP?insideShip(f.x,f.y):hasRoofAt(f.x,f.y);
    case "plasmaLeak": case "collapse": case "unstableCrystals":
      return !eventZoneAt(ev,f.x,f.y,ev.id==="unstableCrystals"?70:10);
    case "magnetism":
      return f.onGround&&(Math.hypot(f.x-ev.cx,f.y-ev.cy)>520||f.crouchAmt>0.5);
    case "sonicEcho":
      return (f.onGround&&f.crouchAmt>0.5)||!lineOfSight(ev.cx,ev.cy,f.x,f.y-8);
    case "giantCreature":
      return f.y<620||Math.abs(f.x-ev.waveX)>260;
    case "deepPressure":
      return hasRoofAt(f.x,f.y)||f.y<680;
    case "auroraPolar":
      return !hasRoofAt(f.x,f.y); // aqui "abrigado" = aproveitando o bônus
    case "brittleIce":
      return !f.onGround||Math.abs(f.vx)>90;
    case "blackout": case "holograms": case "mirage":
    case "overload": case "resonance":
      return true;
    default: // blizzard, sandstorm, current, toxicRain, heatWave, neonRain, emp
      return hasRoofAt(f.x,f.y);
  }
}
// Indicador do efeito no personagem (ícone/cor), ou null se não afetado.
function fighterEventEffect(f){
  const ev=activeEvent();
  if(!ev||!f||!f.alive)return null;
  const sheltered=eventSheltered(f,ev);
  const mark=(icon,color,label)=>({id:ev.id,icon,color,label});
  switch(ev.id){
    case "solar": return sheltered?null:mark("☀","#ffd76a","escudo drenando");
    case "gravityFail": return f.onGround?null:mark("🪐","#7df3ff","flutuando");
    case "debris": return eventZoneAt(ev,f.x,f.y,0)?mark("☄","#ff8a5c","zona de impacto"):null;
    case "overload": return mark("⚡","#ffb35c","tiros e recarga rápidos");
    case "plasmaLeak": return sheltered?null:mark("♨","#a3e635","queimando no plasma");
    case "magnetism": return sheltered?null:mark("🧲","#38c8ff","sendo puxado");
    case "blackout": return f.isPlayer?mark("🌃","#ff6ee7","visão reduzida"):null;
    case "neonRain": return sheltered?null:mark("🌧","#38c8ff","rápido e escorregadio");
    case "resonance": return f.onGround?null:mark("◆","#2dd4bf","gravidade leve");
    case "unstableCrystals": return sheltered?null:mark("💎","#5eead4","cristal instável perto");
    case "sonicEcho": return ev.pulseT<0.7&&!sheltered?mark("🔊","#a78bfa","onda vindo"):null;
    case "blizzard": return sheltered?null:mark("❄","#a5f3fc","vento empurrando");
    case "brittleIce": return f.onGround&&f.iceStandT>0.45?mark("🧊","#bae6fd","gelo rachando"):null;
    case "auroraPolar": return sheltered&&f.shield<100?mark("🌌","#51ffbe","escudo regenerando"):null;
    case "sandstorm": return sheltered?null:mark("🏜","#fbbf24","vento e areia");
    case "heatWave": return sheltered?null:mark("🌡","#ff8a5c","mira oscilando");
    case "current": return sheltered?null:mark("🌊","#38c8ff","correnteza empurrando");
    case "deepPressure": return sheltered?null:mark("🫧","#2dd4bf","pressão drenando escudo");
    case "giantCreature": return sheltered?null:mark("🐙","#818cf8","onda arrastando");
    case "emp": return mark("⚡","#c4b5fd","gravidade/habilidades instáveis");
    case "toxicRain": return sheltered?null:mark("☣","#a3e635","chuva tóxica");
    case "collapse": return eventZoneAt(ev,f.x,f.y,0)?mark("🏚","#fbbf24","escombros caindo"):null;
    default: return null; // holograms/mirage: efeito é visual, sem marca
  }
}
// Dreno ambiental contínuo: escudo primeiro, depois vida até o piso de 1
// (nunca mata sozinho). Respeita proteção de renascimento.
function envDrain(f,ratePerSec,dt,color){
  if(!f.alive||f.spawnProtectT>0||ratePerSec<=0)return 0;
  let amount=ratePerSec*dt;
  f.shieldRegenT=Math.max(f.shieldRegenT,
    isHumanFighter(f)?HUMAN_SURVIVAL.regenDelay:1.6);
  if(f.shield>0){
    const used=Math.min(f.shield,amount);
    f.shield-=used;amount-=used;
    if(used>0)f.auraHitT=Math.max(f.auraHitT,0.22);
  }
  if(amount>0)f.hp=Math.max(1,f.hp-amount*0.55);
  if(Math.random()<dt*9)
    state.particles.push({x:f.x+rand(-20,20),y:f.y+rand(-34,28),
      vx:rand(-90,90),vy:rand(-110,-20),life:0.32,maxLife:0.32,
      color:color||"#ffd76a",size:2.6,grav:0});
  return ratePerSec;
}
function eventPlatformPoint(minW){
  const plats=PLATFORMS.filter(p=>!p.ground&&p.w>=(minW||320));
  const p=plats[Math.floor(Math.random()*plats.length)]||PLATFORMS[0];
  return {x:p.x+70+Math.random()*Math.max(40,p.w-140),y:p.y,p};
}
function makeEventZones(def){
  const zones=[];
  if(def.id==="debris"){
    if(SHIP){
      zones.push({kind:"debris",x:rand(1050,2350),y:238,r:112,t:rand(1.4,3.2),seed:rand(0,9)});
      zones.push({kind:"debris",x:rand(150,430),y:1200,r:104,t:rand(2,4),seed:rand(0,9)});
      zones.push({kind:"debris",x:rand(2980,3250),y:1200,r:104,t:rand(2.6,4.6),seed:rand(0,9)});
    }else for(let i=0;i<3;i++){const pt=eventPlatformPoint(420);
      zones.push({kind:"debris",x:pt.x,y:pt.y,r:110,t:rand(1.4,4.2),seed:rand(0,9)});}
  }else if(def.id==="collapse"){
    for(let i=0;i<3;i++){const pt=eventPlatformPoint(420);
      zones.push({kind:"collapse",x:pt.x,y:pt.y,r:118,t:rand(1.6,4.4),seed:rand(0,9)});}
  }else if(def.id==="plasmaLeak"){
    for(let i=0;i<3;i++){const pt=eventPlatformPoint(520);
      zones.push({kind:"plasma",x:pt.x,y:pt.y,w:230,h:26,r:115,t:0,seed:rand(0,9)});}
  }else if(def.id==="unstableCrystals"){
    for(let i=0;i<5;i++){const pt=eventPlatformPoint(380);
      zones.push({kind:"crystal",x:pt.x,y:pt.y,r:150,hp:30,fuse:0,spent:false,t:0,seed:rand(0,9)});}
  }
  return zones;
}
function makeEventDecoys(def){
  if(def.id!=="holograms"&&def.id!=="mirage")return [];
  const decoys=[];
  for(let i=0;i<4;i++){
    const pt=eventPlatformPoint(460);
    decoys.push({x:pt.x,y:pt.y-32,minX:pt.p.x+46,maxX:pt.p.x+pt.p.w-46,
      dir:Math.random()<0.5?-1:1,speed:rand(85,150),facing:1,
      fighterIdx:1+Math.floor(Math.random()*Math.max(1,state.fighters.length-1)),
      phase:rand(0,6.28),runPhase:rand(0,6.28)});
  }
  return decoys;
}
function triggerEvent(force,eventId){
  // compatível: triggerEvent(true) / (false) / (true,"debris") / ("debris")
  if(typeof force==="string"){eventId=force;force=true;}
  const def=pickMapEvent(currentMap.id,eventId);
  if(!def||state.event)return null;
  const found=eventDefById(def.id);
  state.event={id:def.id,mapId:currentMap.id,defMapId:found?found.mapId:currentMap.id,
    icon:def.icon,name:def.name,desc:def.desc,counterplay:def.counterplay,
    color:def.color,rgb:def.rgb,mapName:currentMap.name,danger:def.danger,
    phase:force?"active":"warning",active:!!force,
    warnT:force?0:EVENT_WARN_DUR,warnDur:EVENT_WARN_DUR,
    t:def.dur,dur:def.dur,total:def.dur,age:0,
    intensity:eventIntensity(),seed:rand(0,1000),
    cx:1700,cy:def.id==="magnetism"?875:850,
    zones:makeEventZones(def),decoys:makeEventDecoys(def),
    waveX:-320,waveDir:1,waveT:1.1,pulseT:1.4,pulses:[]};
  state.lastEventId=def.id;
  state.banner={text:def.icon+" "+def.name,sub:def.desc,t:4.2,event:true};
  // sem feed/banner grande duplicado: o aviso compacto no canto informa
  SFX.alarm();
  return state.event;
}
// Progresso do evento para a barra de duração / contagem (testável).
function eventProgress(ev){
  if(!ev)return null;
  if(ev.phase==="warning")
    return {phase:"warning",countdown:Math.max(0,Math.ceil(ev.warnT)),
      frac:clamp(1-ev.warnT/(ev.warnDur||EVENT_WARN_DUR),0,1)};
  return {phase:"active",countdown:Math.max(0,Math.ceil(ev.t)),
    frac:clamp(1-ev.t/ev.dur,0,1),remaining:clamp(ev.t/ev.dur,0,1)};
}
// --- pontos de abrigo para bots (interior, cobertura, alto, aberto, longe)
const _shelterCache={mapId:null,byKind:{}};
function eventShelterPoints(kind){
  if(_shelterCache.mapId!==currentMap.id){
    _shelterCache.mapId=currentMap.id;_shelterCache.byKind={};
  }
  if(_shelterCache.byKind[kind])return _shelterCache.byKind[kind];
  const pts=[];
  if(kind==="inside"&&SHIP){
    for(const y of [600,900,1200,1500])
      for(let x=760;x<=2640;x+=235)pts.push({x,y:y-32});
    _shelterCache.byKind[kind]=pts;
    return pts;
  }
  for(const p of PLATFORMS){
    const fracs=p.ground?[0.12,0.3,0.5,0.7,0.88]:[0.25,0.5,0.75];
    for(const fr of fracs){
      const x=p.x+p.w*fr,y=p.y-32;
      if(kind==="roof"&&!hasRoofAt(x,y))continue;
      if(kind==="open"&&hasRoofAt(x,y))continue;
      if(kind==="high"&&y>700)continue;
      pts.push({x,y});
    }
  }
  _shelterCache.byKind[kind]=pts;
  return pts;
}
function nearestEventPoint(f,pts,ev){
  let best=null,bestScore=1e18;
  for(const pt of pts){
    let score=dist2(f.x,f.y,pt.x,pt.y);
    if(ev&&eventZoneAt(ev,pt.x,pt.y,60))score+=900*900; // abrigo fora da zona
    if(score<bestScore){bestScore=score;best=pt;}
  }
  return best;
}
// Objetivo de abrigo/reação do bot durante o evento (aviso inclusive, para
// ele já se posicionar). Null = pode lutar normalmente.
function eventBotGoal(f){
  const ev=state.event;
  if(!ev||!f||f.isPlayer)return null;
  // abrigo não muda a cada quadro: recalcula a 4Hz por bot
  if(f.ai&&f.ai._evGoalId===ev.id&&state.time-(f.ai._evGoalT||-9)<0.25)
    return f.ai._evGoal;
  const goal=eventBotGoalCompute(f,ev);
  if(f.ai){f.ai._evGoal=goal;f.ai._evGoalId=ev.id;f.ai._evGoalT=state.time;}
  return goal;
}
function eventBotGoalCompute(f,ev){
  const id=ev.id;
  if(id==="auroraPolar"){
    if(f.shield<72&&hasRoofAt(f.x,f.y))
      return nearestEventPoint(f,eventShelterPoints("open"),ev);
    return null;
  }
  if(id==="overload"||id==="resonance"||id==="holograms"||id==="mirage"||
     id==="blackout"||id==="emp")return null; // reação é mira/reação, não abrigo
  if(id==="brittleIce"){
    if(f.onGround&&Math.abs(f.vx)<70&&(f.iceStandT||0)>0.55)
      return {x:clamp(f.x+(f.ai?f.ai.strafe:1)*260,80,WORLD.w-80),y:f.y};
    return null;
  }
  if(eventSheltered(f,ev))return null;
  if(id==="solar"||id==="gravityFail"||id==="debris")
    return nearestEventPoint(f,eventShelterPoints(SHIP?"inside":"roof"),ev);
  if(id==="deepPressure"||id==="giantCreature")
    return nearestEventPoint(f,eventShelterPoints("high")
      .concat(eventShelterPoints("roof")),ev);
  if(id==="magnetism"){
    const pts=eventShelterPoints("any")
      .filter(pt=>Math.hypot(pt.x-ev.cx,pt.y-ev.cy)>680);
    return nearestEventPoint(f,pts,ev);
  }
  if(id==="sonicEcho"){
    // atrás da parede mais próxima em relação ao centro do eco
    let best=null,bestScore=1e18;
    for(const w of state.walls){
      const side=Math.sign((w.x+w.w/2)-ev.cx)||1;
      const pt={x:w.x+w.w/2+side*64,y:w.y+w.h-32};
      const score=dist2(f.x,f.y,pt.x,pt.y);
      if(score<bestScore){bestScore=score;best=pt;}
    }
    if(f.onGround)f.crouchWantT=Math.max(f.crouchWantT||0,0.7);
    return best;
  }
  if(id==="plasmaLeak"||id==="collapse"||id==="unstableCrystals"){
    const pts=eventShelterPoints("any")
      .filter(pt=>!eventZoneAt(ev,pt.x,pt.y,90));
    return nearestEventPoint(f,pts,ev);
  }
  if(id==="neonRain"&&!(f.personality&&f.personality.heal>0.4))return null;
  // blizzard, sandstorm, current, toxicRain, heatWave, neonRain (cautelosos)
  return nearestEventPoint(f,eventShelterPoints("roof"),ev);
}
function eventAimErrorMul(f){
  const ev=activeEvent();
  if(!ev)return 1;
  if(ev.id==="blackout")return 1.5;
  if(ev.id==="heatWave"&&!hasRoofAt(f.x,f.y))return 1.35;
  if(ev.id==="emp")return 1.4;
  if(ev.id==="sandstorm"&&!hasRoofAt(f.x,f.y))return 1.3;
  if(ev.id==="blizzard"&&!hasRoofAt(f.x,f.y))return 1.2;
  return 1;
}
// Oscilação de mira do calor (e tremida leve do EMP), fora de cobertura.
function eventAimOffset(f){
  const ev=activeEvent();
  if(!ev)return 0;
  if(ev.id==="heatWave"&&!hasRoofAt(f.x,f.y))
    return Math.sin(state.time*2.3+(f.idx||0)*1.7)*0.038*eventInten(ev);
  if(ev.id==="emp")
    return Math.sin(state.time*13+(f.idx||0)*2.1)*0.012*eventInten(ev);
  return 0;
}
function explodeCrystal(z,owner){
  const ev=state.event;
  if(!z||z.spent)return false;
  z.spent=true;z.t=4;z.fuse=0;
  const inten=eventInten(ev),x=z.x,y=z.y-34;
  burst(x,y,34,"#5eead4",430,0.55,4.6,420);
  burst(x,y,18,"#c4b5fd",300,0.45,3.6,200);
  state.shake=Math.min(14,state.shake+(nearPlayer({x,y},620)?7:2.5));
  sfxAt("explosion",x,y,0.9);
  for(const f of state.fighters){
    if(!f.alive)continue;
    const d=Math.hypot(f.x-x,f.y-y);
    if(d<155&&lineOfSight(x,y,f.x,f.y-8)){
      const fall=1-(d/155)*0.6;
      damage(f,Math.round(19*inten*fall),owner&&owner!==f?owner:null,null,x,y);
      const a=Math.atan2(f.y-y,f.x-x);
      f.vx+=Math.cos(a)*340*fall*inten;f.vy+=Math.sin(a)*300*fall*inten-110;
    }
  }
  return true;
}
function strikeEventZone(z){
  const ev=state.event,inten=eventInten(ev);
  const x=z.x,y=z.y-16;
  burst(x,y,36,z.kind==="debris"?"#ffb35c":"#d6c7a8",460,0.6,5,620);
  burst(x,y,16,"#8a7dff",260,0.5,4,300);
  state.shake=Math.min(15,state.shake+(nearPlayer({x,y},660)?8:3));
  sfxAt("explosion",x,y,0.95);
  for(const f of state.fighters){
    if(!f.alive)continue;
    const d=Math.hypot(f.x-x,f.y-y);
    if(d<z.r+18&&lineOfSight(x,y,f.x,f.y-8)){
      const fall=1-(d/(z.r+18))*0.62;
      // teto moderado: impacto telegrafado, nunca morte instantânea
      damage(f,Math.round((z.kind==="debris"?20:22)*inten*fall),null,null,x,y);
      f.vx+=(f.x<x?-1:1)*300*fall*inten;f.vy-=170*fall*inten;
    }
  }
  // zona muda de lugar: próximo impacto em outro ponto marcado
  if(z.kind==="debris"&&SHIP){
    const spots=[{x:rand(1050,2350),y:238},{x:rand(150,430),y:1200},
      {x:rand(2980,3250),y:1200}];
    const s=spots[Math.floor(Math.random()*spots.length)];
    z.x=s.x;z.y=s.y;
  }else{
    const pt=eventPlatformPoint(420);z.x=pt.x;z.y=pt.y;
  }
  z.t=rand(2.4,4.6);z.seed=rand(0,9);
}
function updateEventZones(dt){
  const ev=state.event;
  if(!ev||!ev.zones)return;
  for(const z of ev.zones){
    if(z.kind==="debris"||z.kind==="collapse"){
      z.t-=dt;
      if(z.t<=0)strikeEventZone(z);
    }else if(z.kind==="crystal"){
      if(z.spent){
        z.t-=dt;
        if(z.t<=0){
          const pt=eventPlatformPoint(380);
          z.x=pt.x;z.y=pt.y;z.hp=30;z.fuse=0;z.spent=false;
          burst(z.x,z.y-34,14,"#5eead4",240,0.4,3.4);
        }
        continue;
      }
      // perto demais acende o pavio; afastar apaga
      const near=state.fighters.some(f=>f.alive&&
        Math.hypot(f.x-z.x,f.y-(z.y-30))<82);
      z.fuse=near?z.fuse+dt:Math.max(0,z.fuse-dt*1.6);
      if(z.fuse>0.55)explodeCrystal(z,null);
      else if(near&&Math.random()<dt*16)
        state.particles.push({x:z.x+rand(-16,16),y:z.y-rand(8,58),
          vx:rand(-60,60),vy:rand(-90,-20),life:0.28,maxLife:0.28,
          color:"#ff8a5c",size:2.6,grav:0});
    }
  }
}
function updateEventEffects(dt){
  const ev=state.event,inten=eventInten(ev),id=ev.id;
  updateEventZones(dt);
  // cópias falsas andam na plataforma, sem colisão/dano
  for(const d of ev.decoys||[]){
    d.x+=d.dir*d.speed*dt;d.runPhase+=dt*7;d.facing=d.dir;
    if(d.x<d.minX){d.x=d.minX;d.dir=1;}
    if(d.x>d.maxX){d.x=d.maxX;d.dir=-1;}
  }
  if(id==="sonicEcho"){
    ev.pulseT-=dt;
    ev.pulses=(ev.pulses||[]).filter(p=>(p.r+=620*dt)<1750);
    if(ev.pulseT<=0){
      ev.pulseT=3.6;ev.pulses.push({r:40});
      sfxAt("panel",ev.cx,ev.cy,0.8);
      for(const f of state.fighters){
        if(!f.alive||eventSheltered(f,ev))continue;
        const dx=f.x-ev.cx,dy=f.y-ev.cy,d=Math.max(90,Math.hypot(dx,dy));
        const force=430*inten*clamp(1-d/1900,0.25,1)*(f.onGround?0.62:1);
        f.vx+=dx/d*force;f.vy+=dy/d*force*0.42-60*inten;
      }
    }
  }
  if(id==="giantCreature"){
    if(ev.waveT>0)ev.waveT-=dt;
    else{
      ev.waveX+=ev.waveDir*640*dt;
      if(ev.waveX>WORLD.w+340){ev.waveDir=-1;ev.waveX=WORLD.w+340;ev.waveT=1.6;}
      if(ev.waveX<-340){ev.waveDir=1;ev.waveX=-340;ev.waveT=1.6;}
    }
  }
  for(const f of state.fighters){
    if(!f.alive)continue;
    const sheltered=eventSheltered(f,ev);
    switch(id){
      case "solar":
        if(!sheltered)envDrain(f,7*inten,dt,"#ffd76a");
        break;
      case "gravityFail":
        if(!f.onGround){f.vy-=58*inten*dt;f.vx*=Math.pow(0.72,dt);}
        break;
      case "plasmaLeak":
        if(!sheltered){envDrain(f,9*inten,dt,"#a3e635");f.eventSlowT=0.45;}
        break;
      case "magnetism": {
        const dx=ev.cx-f.x,dy=ev.cy-f.y,d=Math.max(80,Math.hypot(dx,dy));
        const grip=f.crouchAmt>0.5?0.22:f.onGround?0.45:1;
        const force=310*inten*clamp(1-d/1600,0.22,1)*grip;
        f.vx+=dx/d*force*dt;
        if(!f.onGround)f.vy+=dy/d*force*0.55*dt;
        if(!sheltered&&Math.random()<dt*8)
          state.particles.push({x:f.x+rand(-18,18),y:f.y+rand(-30,26),
            vx:dx/d*130,vy:dy/d*130,life:0.3,maxLife:0.3,
            color:"#38c8ff",size:2.4,grav:0});
        break;
      }
      case "brittleIce":
        if(f.onGround&&Math.abs(f.vx)<72)f.iceStandT=(f.iceStandT||0)+dt;
        else f.iceStandT=Math.max(0,(f.iceStandT||0)-dt*1.8);
        if(f.iceStandT>1.15&&(f.iceCdT||0)<=0){
          // racha: tropeço/queda curta + lentidão, sem prender nem derrubar
          f.iceCdT=2.6;f.iceStandT=0;f.iceDipT=0.42;f.eventSlowT=0.85;
          f.vx*=0.32;f.crouchWantT=Math.max(f.crouchWantT||0,0.4);
          burst(f.x,f.y+f.h/2,16,"#bae6fd",230,0.42,3.2,520);
          sfxAt("land",f.x,f.y,f.isPlayer?0.9:0.45);
          if(f.isPlayer)addText(f.x,f.y-76,"GELO RACHOU!","#bae6fd",15);
        }
        break;
      case "auroraPolar":
        if(sheltered&&f.shield<100){
          f.shield=Math.min(100,f.shield+9*inten*dt);
          if(Math.random()<dt*10)
            state.particles.push({x:f.x+rand(-24,24),y:f.y+rand(6,34),
              vx:rand(-24,24),vy:rand(-130,-60),life:0.55,maxLife:0.55,
              color:Math.random()<0.5?"#51ffbe":"#c4b5fd",size:2.8,grav:-40});
        }
        break;
      case "deepPressure":
        if(!sheltered)envDrain(f,6.5*inten,dt,"#2dd4bf");
        break;
      case "giantCreature":
        if(ev.waveT<=0&&f.y>=620&&Math.abs(f.x-ev.waveX)<165){
          f.vx=lerp(f.vx,ev.waveDir*450*inten,1-Math.pow(0.02,dt));
          if(!f.onGround)f.vy-=150*inten*dt;
          if(Math.random()<dt*14)
            state.particles.push({x:f.x+rand(-24,24),y:f.y+rand(-20,32),
              vx:ev.waveDir*rand(140,300),vy:rand(-120,-20),
              life:0.42,maxLife:0.42,color:"#bffcff",size:3.2,grav:-80});
        }
        break;
      case "emp":
        // habilidades recarregam instáveis (mais devagar); armas normais
        if(f.abilityCd>0)f.abilityCd=Math.min(8,f.abilityCd+dt*0.42*inten);
        if(f.dashCd>0)f.dashCd=Math.min(4,f.dashCd+dt*0.3*inten);
        if(f.meleeCd>0)f.meleeCd=Math.min(4,f.meleeCd+dt*0.3*inten);
        if(Math.random()<dt*6)
          state.particles.push({x:f.x+rand(-20,20),y:f.y+rand(-34,28),
            vx:rand(-150,150),vy:rand(-150,150),life:0.24,maxLife:0.24,
            color:"#c4b5fd",size:2.4,grav:0});
        break;
      case "toxicRain":
        if(!sheltered)envDrain(f,5.5*inten,dt,"#a3e635");
        break;
      case "overload":
        if(Math.random()<dt*7)
          state.particles.push({x:f.x+rand(-20,20),y:f.y+rand(-34,28),
            vx:rand(-170,170),vy:rand(-170,170),life:0.22,maxLife:0.22,
            color:"#ffb35c",size:2.4,grav:0});
        break;
      default: break; // vento/gravidade/visão/velocidade: física e desenho
    }
  }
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
    }
    return;
  }
  ev.t-=dt;
  updateEventEffects(dt);
  // partículas do efeito perto da câmera (baratas, limitadas por qualidade)
  const density=settings.quality==="performance"?0.45:1;
  const camX=state.cam.x,camY=state.cam.y;
  const spawn=(n,make)=>{for(let i=0;i<n;i++)if(Math.random()<density)state.particles.push(make());};
  const inten=eventInten(ev);
  if(ev.id==="overload"||ev.id==="magnetism"){
    spawn(2,()=>{const a=rand(0,6.28);
      return {x:1700+Math.cos(a)*150,y:875+Math.sin(a)*150,
        vx:Math.cos(a)*rand(180,420),vy:Math.sin(a)*rand(180,420),
        life:0.34,maxLife:0.34,color:ev.color,size:3,grav:0};});
  }else if(ev.id==="solar"||ev.id==="heatWave"||ev.id==="mirage"){
    spawn(2,()=>({x:camX+rand(-900,900),y:camY+rand(-520,200),
      vx:rand(200,460),vy:rand(90,220),life:rand(0.5,1),maxLife:1,
      color:"#ffd76a",size:rand(2,4),grav:0}));
  }else if(ev.id==="blizzard"||ev.id==="sandstorm"||ev.id==="current"){
    const wind=windAt(camX,camY)||260*inten;
    spawn(3,()=>({x:camX-Math.sign(wind||1)*rand(500,950),y:camY+rand(-480,480),
      vx:wind*rand(1.4,2.2),vy:rand(-36,80),life:rand(0.7,1.3),maxLife:1.3,
      color:ev.id==="blizzard"?"#eaffff":ev.id==="sandstorm"?"#f5c97a":"#bffcff",
      size:rand(1.8,3.6),grav:ev.id==="current"?-120:0,
      shape:ev.id==="current"?"ring":undefined}));
  }else if(ev.id==="neonRain"||ev.id==="toxicRain"){
    spawn(3,()=>({x:camX+rand(-900,900),y:camY-rand(320,560),
      vx:rand(-70,-20),vy:rand(620,900),life:rand(0.55,0.9),maxLife:0.9,
      color:ev.id==="neonRain"?(Math.random()<0.5?"#ff6ee7":"#38c8ff"):"#a3e635",
      size:rand(1.8,3),grav:0}));
  }else if(ev.id==="resonance"||ev.id==="gravityFail"||ev.id==="auroraPolar"){
    spawn(2,()=>({x:camX+rand(-820,820),y:camY+rand(-420,420),
      vx:rand(-26,26),vy:rand(-110,-36),life:rand(0.7,1.4),maxLife:1.4,
      color:ev.color,size:rand(2.4,4.4),grav:-60}));
  }else if(ev.id==="emp"||ev.id==="plasmaLeak"||ev.id==="unstableCrystals"){
    spawn(2,()=>({x:camX+rand(-850,850),y:camY+rand(-460,460),
      vx:rand(-190,190),vy:rand(-190,190),life:rand(0.2,0.45),maxLife:0.45,
      color:ev.color,size:rand(1.8,3.2),grav:0}));
  }else if(ev.id==="blackout"||ev.id==="holograms"){
    spawn(1,()=>({x:camX+rand(-850,850),y:camY+rand(-420,420),
      vx:rand(-40,40),vy:rand(-60,-14),life:rand(0.6,1.2),maxLife:1.2,
      color:Math.random()<0.5?"#ff6ee7":"#38c8ff",size:rand(2,3.6),grav:0}));
  }else if(ev.id==="deepPressure"||ev.id==="giantCreature"){
    spawn(2,()=>({x:camX+rand(-880,880),y:camY+rand(-200,520),
      vx:rand(-50,50),vy:rand(-150,-60),life:rand(0.7,1.3),maxLife:1.3,
      color:"#bffcff",size:rand(2.2,4.6),grav:-90,shape:"ring"}));
  }else if(ev.id==="debris"||ev.id==="collapse"||ev.id==="brittleIce"||ev.id==="sonicEcho"){
    spawn(2,()=>({x:camX+rand(-880,880),y:camY-rand(300,540),
      vx:rand(-60,60),vy:rand(180,380),life:rand(0.6,1.1),maxLife:1.1,
      color:ev.color,size:rand(2,3.8),grav:260}));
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

/* privado.13: painel de chamada ao lado do poço, em cada convés.
   Chamar não exige ficar embaixo/no centro: USAR registra a chamada,
   ela fica na fila mesmo saindo dali, uma viagem por vez sem mudar
   de ideia no caminho. */
function elevatorPanelPos(e,deckY){return {x:e.x-58,y:deckY};}
function nearestElevatorPanel(f){
  if(!f||!f.alive)return null;
  let best=null,bestD=1e12;
  for(const e of state.elevators)for(const deckY of elevatorDeckYs(e)){
    const pp=elevatorPanelPos(e,deckY);
    const dx=Math.abs(f.x-pp.x),dy=Math.abs((f.y+f.h/2)-deckY);
    if(dx<=104&&dy<=58&&dx+dy<bestD){bestD=dx+dy;best={elevator:e,deckY,x:pp.x,y:pp.y,distance:bestD};}
  }
  return best;
}
function callElevator(f,e,deckY){
  if(!e)return false;
  if(!e.queue)e.queue=[];
  const atDeck=Math.abs(e.y-deckY)<8;
  if(atDeck&&e.phase!=="moving"){
    e.phase="boarding";e.boardT=Math.max(e.boardT||0,1.25);e.targetY=null;
    return true;
  }
  if(e.targetY!=null&&Math.abs(e.targetY-deckY)<8)return true;
  if(!e.queue.some(y=>Math.abs(y-deckY)<8))e.queue.push(deckY);
  if(f&&f.isPlayer)sfxAt("elevator",e.x,e.y,0.55);
  return true;
}
function elevatorCallState(e,deckY){
  if(Math.abs(e.y-deckY)<8&&e.phase!=="moving")return "here";
  if(e.targetY!=null&&Math.abs(e.targetY-deckY)<8)return "coming";
  if((e.queue||[]).some(y=>Math.abs(y-deckY)<8))return "queued";
  return "idle";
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
    if(!e.queue)e.queue=[];
    if(!e.phase)e.phase="idle";
    const riders=state.fighters.filter(f=>f.alive&&f.standingOn===e);
    // bots chamam pelo painel ao esperar na borda (nunca embaixo)
    for(const f of state.fighters){
      if(!f.alive||f.isPlayer||!f.ai)continue;
      if(f.ai.navKind!=="elevator"&&f.ai.elevatorWantUp==null)continue;
      const feet=f.y+f.h/2;
      for(const deckY of elevatorDeckYs(e)){
        if(Math.abs(feet-deckY)<58&&Math.abs(f.x-(e.x+e.w/2))<260&&
           Math.abs(e.y-deckY)>40)callElevator(f,e,deckY);
      }
    }
    const riderWant=()=>{
      if(!riders.length)return null;
      const r=riders[0];
      const wantUp=r.isPlayer?(keys["w"]||keys["arrowup"]):
        (r.ai&&(r.ai.elevatorWantUp!=null?r.ai.elevatorWantUp:r.ai.wantJump));
      if(wantUp)return e.yTop;
      if(r.ai&&r.ai.elevatorWantUp===false)return e.yBottom;
      return e.y<=e.yTop+8?e.yBottom:e.y>=e.yBottom-8?e.yTop:
        (e.dir<0?e.yTop:e.yBottom);
    };
    if(e.phase==="boarding"){
      e.boardT-=dt;
      if(riders.length&&e.boardT<=0){
        e.targetY=riderWant();e.phase="moving";
      }else if(!riders.length&&e.boardT<=0){
        e.phase="idle";
      }
    }
    if(e.phase==="idle"){
      if(riders.length){
        // embarcou sem chamada (cabine já estava aqui): espera curta
        e.phase="boarding";e.boardT=Math.max(e.boardT||0,0.45);
      }else if(e.queue.length){
        e.targetY=e.queue.shift();e.phase="moving";
      }
    }
    if(e.phase==="moving"&&e.targetY!=null){
      const dir=e.targetY<e.y?-1:1;e.dir=dir;
      const oldY=e.y;
      const step=dir*e.speed*dt;
      e.y=dir<0?Math.max(e.targetY,e.y+step):Math.min(e.targetY,e.y+step);
      e.dy=e.y-oldY;
      if(e.dy!==0){
        for(const f of riders){f.y+=e.dy;f.vy=0;f.onGround=true;f.jumps=0;}
        if(riders.some(f=>f.isPlayer)&&Math.random()<dt*1.4)sfxAt("elevator",e.x,e.y,0.7);
      }
      if(Math.abs(e.y-e.targetY)<0.5){
        e.y=e.targetY;e.targetY=null;e.phase="boarding";e.boardT=1.25;
        e.queue=e.queue.filter(y=>Math.abs(y-e.y)>8);
      }
    }
  }
}
function updateInteractives(dt){
  for(const it of state.interactives){
    if(it.kind==="barrel"&&it.active&&it.chainT!=null){
      it.chainT-=dt;
      if(it.chainT<=0){const owner=it.chainOwner;it.chainT=null;it.chainOwner=null;explodeBarrel(it,owner);}
      continue;
    }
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
        state.shortcut={x:WORLD.w/2-330,y:SHIP?1020:980,w:660,h:22,t:25,shortcut:true};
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
  if(state.matchMode==="defend"&&state.defendZone&&
     rectInView(state.defendZone.x-state.defendZone.r,state.defendZone.y-state.defendZone.r-40,
       state.defendZone.r*2,state.defendZone.r*2+40,40)){
    const z=state.defendZone;z.rotateT-=dt;
    if(z.rotateT<=0){
      z.rotateT=45;
      placeDefendZone(false);
      addFeed("◎ A área de defesa mudou de lugar!","#7df3ff");SFX.panel(1,0);
    }
    const teamDefend=state.lanRelation==="ally";
    const teamInZone=[false,false];
    for(const f of state.fighters){
      if(f.alive&&Math.hypot(f.x-z.x,f.y-z.y)<z.r){
        f.zonePts+=dt*2.2;
        if(teamDefend&&f.team!=null)teamInZone[f.team]=true;
        if(Math.random()<dt*3)
          state.particles.push({x:f.x+rand(-20,20),y:f.y+30,vx:0,vy:-120,life:0.6,maxLife:0.6,color:"#7df3ff",size:2.6,grav:-160});
        if(!teamDefend&&f.zonePts>=100){endMatch();break;}
      }
    }
    if(teamDefend){
      // ponto de equipe conta uma vez por equipe na zona (não por
      // membro): segurar a área junto não acelera além do ritmo solo
      for(let t=0;t<2;t++)if(teamInZone[t])state.teamScore[t]+=dt*2.2;
      if(state.teamScore.some(v=>v>=100))endMatch();
    }
  }
  if(state.matchMode==="waves"&&state.wave.betweenT>0){
    state.wave.betweenT-=dt;
    if(state.wave.betweenT<=0&&player.alive){startWave(state.wave.n+1);SFX.wave();}
  }
}
const _fxDead=e=>e.t>=e.dur,_particleDead=p=>p.life<=0;
const _textDead=t=>t.life<=0,_feedDead=f=>f.life<=0;
const _recycleText=t=>{if(textPool.length<80)textPool.push(t);};
const _recycleFeed=f=>{if(feedPool.length<12)feedPool.push(f);};
function update(dt){
  if(window.SaltoFeatures&&SaltoFeatures.updateGuest&&SaltoFeatures.updateGuest(dt)){
    // convidado LAN: mesma câmera além dos limites e mesma mira local
    // (suavização + assistência) do anfitrião, no aparelho dele.
    // Armadilhas: fase determinística pelo timeLeft do snapshot —
    // aqui só aviso visual/sonoro, o dano é do anfitrião.
    if(state.mode==="playing"){updateLocalAim(dt);updateTraps(dt,false);updateCamera(dt);}
    return;
  }
  state.time+=dt;
  if(window.SaltoFeatures&&SaltoFeatures.beforeUpdate)SaltoFeatures.beforeUpdate(dt);
  if(state.banner){state.banner.t-=dt;if(state.banner.t<=0)state.banner=null;}
  if(state.gravityWarnT>0)state.gravityWarnT-=dt;
  if(state.killmark>0)state.killmark-=dt*1000;
  if(state.mode==="playing"){
    if(state.matchMode!=="waves"){
      state.timeLeft-=dt;
      if(state.timeLeft<=0){state.timeLeft=0;endMatch();return;}
    }
    _diagBegin("update:world");
    updateEvent(dt);updateDoorsElevators(dt);updateInteractives(dt);updateModeObjectives(dt);
    _diagEnd("update:world");
  }
  _diagBegin("update:bots");
  updatePlayer(dt);
  for(const f of state.fighters){
    updateFighterTimers(f,dt);
    if(!f.isPlayer&&f.alive){
      if(f.remote){
        moveFighter(f,dt,f.ai.moveDir||0);
      }else{
        botThink(f,dt);
        moveFighter(f,dt,f.ai.moveDir);
        if(f.ai.wantJump)jump(f);
      }
    }
  }
  if(state.mode==="playing")updateTraps(dt,true);
  _diagEnd("update:bots");
  _diagBegin("update:bullets");
  updateBullets(dt);
  updatePickups(dt);
  _diagEnd("update:bullets");
  _diagBegin("update:fx");
  for(const e of state.fx){
    e.t+=dt;
    if(e.fighter){e.x=e.fighter.x;e.y=e.fighter.y-8;}
  }
  compactInPlace(state.fx,_fxDead,recycleFx);
  for(const p of state.particles){
    p.life-=dt;
    if(p.life>0){
      p.vy+=(p.grav||0)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      if(p.vr)p.rot=(p.rot||0)+p.vr*dt;
    }
  }
  compactInPlace(state.particles,_particleDead,recycleParticle);
  for(const t of state.texts){t.life-=dt;t.y-=44*dt;}
  compactInPlace(state.texts,_textDead,_recycleText);
  for(const f of state.feed)f.life-=dt;
  compactInPlace(state.feed,_feedDead,_recycleFeed);
  if(state.hitmark>0)state.hitmark-=dt*1000;
  if(state.dmgT>0)state.dmgT-=dt*1000;
  state.shake=Math.max(0,state.shake-dt*46);
  _diagEnd("update:fx");
  _diagBegin("update:camera");
  updateCards(false);
  updateCamera(dt); // overscan controlado + lookahead + anti-HUD
  _diagEnd("update:camera");
  if(window.SaltoFeatures&&SaltoFeatures.afterUpdate)SaltoFeatures.afterUpdate(dt);
}

// ---------------------------------------------------------------- desenho
const STARS=[];
for(let i=0;i<280;i++)STARS.push({x:Math.random(),y:Math.random(),r:rand(0.6,2.1),p:rand(0.06,0.36),tw:rand(0,6.28)});
function rr(c,x,y,w,h,r){
  c.beginPath();
  c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
}
let skyGradCache={key:"",grad:null};
// Retângulo visível do mundo (+margem) para culling barato: o que está
// fora da câmera não entra no Canvas. Cacheado por câmera/margem no
// frame (sem alocar um objeto por sistema) e com override durante o
// bake de um tile estático (culling pela área do tile, não da câmera).
let _cullOverride=null;
const _viewCache={camX:NaN,camY:NaN,vw:0,vh:0,z:0,rects:{}};
const _cullRect={l:0,r:0,t:0,b:0};
function viewRect(margin){
  const m=margin||0;
  if(_cullOverride){
    _cullRect.l=_cullOverride.l-m;_cullRect.r=_cullOverride.r+m;
    _cullRect.t=_cullOverride.t-m;_cullRect.b=_cullOverride.b+m;
    return _cullRect;
  }
  const z=cameraZoom(),vc=_viewCache;
  if(vc.camX!==state.cam.x||vc.camY!==state.cam.y||
     vc.vw!==VW||vc.vh!==VH||vc.z!==z){
    vc.camX=state.cam.x;vc.camY=state.cam.y;vc.vw=VW;vc.vh=VH;vc.z=z;
    for(const k in vc.rects){
      const r=vc.rects[k],mm=+k;
      r.l=state.cam.x-VW/(2*z)-mm;r.r=state.cam.x+VW/(2*z)+mm;
      r.t=state.cam.y-VH/(2*z)-mm;r.b=state.cam.y+VH/(2*z)+mm;
    }
  }
  let rect=vc.rects[m];
  if(!rect){
    rect={l:state.cam.x-VW/(2*z)-m,r:state.cam.x+VW/(2*z)+m,
          t:state.cam.y-VH/(2*z)-m,b:state.cam.y+VH/(2*z)+m};
    vc.rects[m]=rect;
  }
  return rect;
}
function rectInView(x,y,w,h,margin){
  const v=viewRect(margin||0);
  return x+w>=v.l&&x<=v.r&&y+h>=v.t&&y<=v.b;
}

// ---- tiles estáticos do mundo (camadas A e B, z-order sagrado) ----
// Privado v0.9.6: o zoom afastado era o pior caso (mais tiles visíveis
// + mais lutadores). Tiles menores (384), working set visível PINADO
// (nunca evicta o que está na tela), prefetch do anel ao redor, trim de
// escalas/mapas antigos e — crucial — NUNCA fallback vetorial em
// gameplay: tile frio usa o mesmo tile em outra escala já assada
// (stale) enquanto o bake entra no orçamento; só o primeiro bake de um
// mapa/escala sem nenhum stale assa na hora. Pinça não re-assa.
const TILE_SIZE=384,TILE_PAD=5;
const TILE_SCALES=[0.55,0.7,0.85,1,1.15,1.32,1.52,1.76,2.04,2.3];
const tileCaches={A:makeLru(140,34*1024*1024),B:makeLru(140,30*1024*1024),
  F:makeLru(140,24*1024*1024)};
const tileScaleState={bucket:0,mapId:null,quality:null,fixedBucket:0};
const _tileVectorRects=[]; // coords reutilizadas do fallback vetorial
let _tileBakeBudget=2,_tileBakeDeadline=0;
const _tileQueue=[]; // {layer,tx,ty,scale,quality,drawStatic,prefetch}
function _pickTileScale(target){
  let best=TILE_SCALES[0];
  for(const b of TILE_SCALES)
    if(Math.abs(Math.log(b/target))<Math.abs(Math.log(best/target)))best=b;
  return best;
}
// Escala de tile FIXA por partida/qualidade (vista normal como
// referência): zoom/pinça nunca trocam o bucket nem pedem re-bake.
function fixTileScaleForMatch(){
  const cap=settings.quality==="performance"?1.32:2.3;
  const target=Math.min(cap,(VW/1400)*DPR*0.96);
  tileScaleState.fixedBucket=_pickTileScale(target);
  tileScaleState.bucket=tileScaleState.fixedBucket;
  return tileScaleState.fixedBucket;
}
function tileScaleBucket(){
  if(_inMatch()&&tileScaleState.fixedBucket)
    return tileScaleState.fixedBucket;
  if(tileScaleState.bucket&&typeof cameraPinch!=="undefined"&&cameraPinch.active)
    return tileScaleState.bucket; // pinça: usa o tile que tem, sem re-assar
  const cap=settings.quality==="performance"?1.32:2.3;
  const target=Math.min(cap,cameraZoom()*DPR*0.96);
  if(!tileScaleState.bucket){
    tileScaleState.bucket=_pickTileScale(target);
    return tileScaleState.bucket;
  }
  const ratio=target/tileScaleState.bucket;
  if(ratio>0.86&&ratio<1.17)return tileScaleState.bucket; // histerese
  tileScaleState.bucket=_pickTileScale(target);
  return tileScaleState.bucket;
}
function _tileKey(layer,tx,ty,scale,quality){
  return currentMap.id+"|"+layer+"|"+tx+"|"+ty+"|"+scale+"|"+quality;
}
function _bakeTile(layer,tx,ty,scale,quality,drawStatic){
  const dx=tx*TILE_SIZE-TILE_PAD,dy=ty*TILE_SIZE-TILE_PAD;
  const dw=TILE_SIZE+TILE_PAD*2;
  const cv=makeCanvas(dw*scale,dw*scale),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.scale(scale,scale);g.translate(-dx,-dy);
  const prevCtx=ctx,prevCull=_cullOverride;
  ctx=g;_cullOverride={l:dx,r:dx+dw,t:dy,b:dy+dw};
  try{drawStatic();}finally{ctx=prevCtx;_cullOverride=prevCull;}
  const baked={canvas:cv,_pinnedUntil:perfStats.frames+2};
  tileCaches[layer].set(_tileKey(layer,tx,ty,scale,quality),baked,canvasBytes(cv));
  perfStats.tileBake++;
  return baked;
}
function _trimTileCaches(scale,quality){
  // Fora do working set (outro mapa/escala distante/qualidade) sai
  // primeiro; escalas vizinhas ficam como stale p/ pinça/zoom.
  const idx=TILE_SCALES.indexOf(scale);
  for(const layer of ["A","B"]){
    const cache=tileCaches[layer];
    if(cache.bytes<cache.maxBytes*0.72)continue;
    for(const key of [...cache.map.keys()]){
      const parts=key.split("|");
      const kScale=parseFloat(parts[4]),kIdx=TILE_SCALES.indexOf(kScale);
      const stale=parts[0]!==currentMap.id||parts[5]!==quality||
        (idx>=0&&kIdx>=0&&Math.abs(kIdx-idx)>1);
      if(stale)cache.delete(key);
      if(cache.bytes<cache.maxBytes*0.72)break;
    }
  }
}
function _queueTile(layer,tx,ty,scale,quality,drawStatic,prefetch){
  const key=_tileKey(layer,tx,ty,scale,quality);
  for(const q of _tileQueue)if(q.key===key)return;
  if(_tileQueue.length>96)_tileQueue.shift();
  _tileQueue.push({key,layer,tx,ty,scale,quality,drawStatic,prefetch:!!prefetch});
}
function _drainTileQueue(){
  if(!_bakeAllowed())return; // zero bake em gameplay
  while(_tileQueue.length&&_tileBakeBudget>0){
    const q=_tileQueue.shift();
    if(tileCaches[q.layer].map.has(q.key))continue;
    _tileBakeBudget--;
    if(q.prefetch)perfStats.tilePrefetch++;
    _bakeTile(q.layer,q.tx,q.ty,q.scale,q.quality,q.drawStatic);
  }
}
function drawStaticTiles(layer,drawStatic){
  const view=viewRect(0),scale=tileScaleBucket();
  const quality=settings.quality==="performance"?"p":"q";
  if(tileScaleState.mapId!==currentMap.id||tileScaleState.quality!==quality){
    tileScaleState.mapId=currentMap.id;tileScaleState.quality=quality;
    _tileQueue.length=0;
  }
  const bakeOk=_bakeAllowed();
  if(bakeOk)_trimTileCaches(scale,quality);
  const tx0=Math.floor(view.l/TILE_SIZE),tx1=Math.floor(view.r/TILE_SIZE);
  const ty0=Math.floor(view.t/TILE_SIZE),ty1=Math.floor(view.b/TILE_SIZE);
  const pinch=typeof cameraPinch!=="undefined"&&cameraPinch.active;
  const dw=TILE_SIZE+TILE_PAD*2;
  const idx=TILE_SCALES.indexOf(scale);
  let missing=0;
  _tileVectorRects.length=0;
  for(let ty=ty0;ty<=ty1;ty++)for(let tx=tx0;tx<=tx1;tx++){
    const dx=tx*TILE_SIZE-TILE_PAD,dy=ty*TILE_SIZE-TILE_PAD;
    const entry=tileCaches[layer].get(_tileKey(layer,tx,ty,scale,quality));
    if(entry){
      entry._pinnedUntil=perfStats.frames+2;
      perfStats.tileHit++;
      ctx.drawImage(entry.canvas,dx,dy,dw,dw);
      continue;
    }
    missing++;
    // stale: mesmo tile em qualquer escala já assada (zoom sem vetor
    // e sem pop). Em gameplay é o caminho normal p/ tile frio.
    let stale=null;
    for(let d=1;d<TILE_SCALES.length&&!stale;d++){
      const up=TILE_SCALES[idx+d],down=TILE_SCALES[idx-d];
      if(up)stale=tileCaches[layer].get(_tileKey(layer,tx,ty,up,quality));
      if(!stale&&down)
        stale=tileCaches[layer].get(_tileKey(layer,tx,ty,down,quality));
    }
    if(stale){
      stale._pinnedUntil=perfStats.frames+2;
      perfStats.tileStale++;
      ctx.drawImage(stale.canvas,dx,dy,dw,dw);
      if(bakeOk&&!pinch)_queueTile(layer,tx,ty,scale,quality,drawStatic,false);
    }else if(bakeOk&&!pinch&&_tileBakeBudget>0){
      _tileBakeBudget--;
      const baked=_bakeTile(layer,tx,ty,scale,quality,drawStatic);
      ctx.drawImage(baked.canvas,dx,dy,dw,dw);
    }else{
      // Zero bake em gameplay e sem stale: vetor recortado só neste
      // tile (uma passada clipada p/ todos os tiles frios do quadro).
      perfStats.tileFallback++;perfStats.tileVector++;perfStats.bakeBlocked++;
      _tileVectorRects.push(dx,dy);
    }
  }
  if(_tileVectorRects.length){
    ctx.save();
    ctx.beginPath();
    for(let i=0;i<_tileVectorRects.length;i+=2)
      ctx.rect(_tileVectorRects[i],_tileVectorRects[i+1],dw,dw);
    ctx.clip();
    drawStatic();
    ctx.restore();
  }
  // Prefetch do anel só onde bake é permitido (preload/menu).
  if(bakeOk&&!missing&&!pinch){
    for(let ty=ty0-1;ty<=ty1+1;ty++)for(let tx=tx0-1;tx<=tx1+1;tx++){
      if(tx>=tx0&&tx<=tx1&&ty>=ty0&&ty<=ty1)continue;
      if(!tileCaches[layer].map.has(_tileKey(layer,tx,ty,scale,quality)))
        _queueTile(layer,tx,ty,scale,quality,drawStatic,true);
    }
  }
  _drainTileQueue();
}
function tileCacheStats(){
  return {A:{tiles:tileCaches.A.size,bytes:tileCaches.A.bytes},
          B:{tiles:tileCaches.B.size,bytes:tileCaches.B.bytes},
          scale:tileScaleState.bucket,queued:_tileQueue.length};
}

// ---- fundo distante em camadas reutilizáveis ----
// Céu+nebulosas (parallax ~0,017) e silhuetas (parallax ~0,095) são
// assadas em faixas mais largas que a tela e deslocadas pela câmera;
// só re-assam em troca de mapa/resize/qualidade ou deslocamento além
// da margem. Estrelas/planeta/props animados continuam por frame, na
// mesma ordem de sempre (silhueta depois da lua, antes dos props).
const bgLayerState={sky:null,sil:null,version:0};
function bgLayersInvalidate(){
  bgLayerState.sky=null;bgLayerState.sil=null;bgLayerState.version++;
}
function bgLayerScale(kind){
  if(kind==="sky")return settings.quality==="performance"?0.85:1;
  // teto 2048: canvas maior que a textura máxima era recusado pelo GL
  // todo quadro (silhueta sumia e re-subia sem parar)
  return Math.min(DPR,settings.quality==="performance"?1.1:1.35,
    2048/(VW+384),2048/(VH+96));
}
function ensureSkyNebLayer(){
  const rt=readabilityFor(currentMap);
  const fxBucket=perfFx()>=PERF_CFG.shadowCutFx?1:0;
  const key=currentMap.id+"|"+VW+"|"+VH+"|"+settings.quality+"|"+fxBucket;
  let layer=bgLayerState.sky;
  if(layer&&layer.key===key){
    const dx=-(state.cam.x-layer.camX)*0.017,dy=-(state.cam.y-layer.camY)*0.01;
    if(Math.abs(dx)<=52&&Math.abs(dy)<=16)return layer;
  }
  if(!_bakeAllowed()){
    if(layer)return layer; // stale: parallax clampado no desenho
    _bakeBlocked();return null;
  }
  const scale=bgLayerScale("sky"),W=VW+128,H=VH+48;
  const cv=makeCanvas(W*scale,H*scale),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;g.scale(scale,scale);g.translate(64,24);
  g.fillStyle=linGrad(g,0,-24,0,VH+24,0,rt.sky[0],0.45,rt.sky[1],0.8,rt.sky[2],1,rt.sky[3]);
  g.fillRect(-64,-24,W,H);
  const camX=state.cam.x,camY=state.cam.y;
  drawGlow(g,VW*0.18-camX*0.02,VH*0.3,VW*0.42,VW*0.42,rt.neb[0],1);
  drawGlow(g,VW*0.85-camX*0.014,VH*0.75,VW*0.36,VW*0.36,rt.neb[1],1);
  if(fxBucket)drawGlow(g,VW*0.55,VH*0.08,VW*0.3,VW*0.3,"rgba(255,110,60,0.045)",1);
  layer={canvas:cv,key,camX,camY,version:bgLayerState.version+1};
  bgLayerState.sky=layer;bgLayerState.version++;
  return layer;
}
function drawSkyNebLayer(){
  const layer=ensureSkyNebLayer();
  if(!layer){ // sem camada e sem bake: gradiente direto, mesmo céu
    const rt=readabilityFor(currentMap);
    ctx.fillStyle=linGrad(ctx,0,0,0,VH,0,rt.sky[0],0.45,rt.sky[1],0.8,rt.sky[2],1,rt.sky[3]);
    ctx.fillRect(0,0,VW,VH);return;
  }
  const dx=clamp(-(state.cam.x-layer.camX)*0.017,-52,52);
  const dy=clamp(-(state.cam.y-layer.camY)*0.01,-16,16);
  ctx.drawImage(layer.canvas,-64+dx,-24+dy,VW+128,VH+48);
}
// ---------------------------------------------------------------- WebGL1
// O compositor experimental antigo (só céu+nebulosa num canvas atrás
// do Canvas 2D) foi REMOVIDO na privado.2: dois canvas fullscreen
// empilhados custavam composição e o fundo sozinho não resolvia o
// travamento. Quem apresenta o gameplay agora é o renderizador
// WebGL1 completo em gl-renderer.js + gl-scene.js (um canvas GL,
// atlas/batching/shaders, fallback Canvas integral). Os nomes abaixo
// ficam só como ponte de status p/ testes/diagnóstico.
function webglIsActive(){
  return !!(window.SaltoGLScene&&SaltoGLScene.active());
}
function webglStatus(){
  return window.SaltoGLScene?SaltoGLScene.status():
    {enabled:false,active:false,failed:true,fallbacks:0};
}
function webglSetEnabled(on){
  return window.SaltoGLScene?SaltoGLScene.setEnabled(on):webglStatus();
}
function webglDrawBackground(){return false;} // legado: fundo é da cena GL

// Posições originais das silhuetas (wrap da v0.9.4) estendidas p/ a faixa
function silhouetteItems(){
  const th=currentMap.theme,items=[];
  if(["ice","desert","underwater"].includes(th.prop)){
    for(let i=0;i<6;i++){
      const bx=((i*430-state.cam.x*0.10)%(VW+520)+VW+520)%(VW+520)-260;
      items.push({bx,i,step:430,count:6});
    }
  }else{
    for(let i=0;i<8;i++){
      const bx=((i*330-state.cam.x*0.09)%(VW+420)+VW+420)%(VW+420)-210;
      items.push({bx,i,step:330,count:8});
    }
  }
  items.sort((a,b)=>a.bx-b.bx);
  const step=items[0].step,count=items[0].count;
  const first=items[0],last=items[items.length-1];
  for(let k=1;k<=2;k++){
    items.unshift({bx:first.bx-step*k,i:((first.i-k)%count+count)%count,step,count});
    items.push({bx:last.bx+step*k,i:(last.i+k)%count,step,count});
  }
  return items;
}
function drawSilhouetteBase(g,items,camY){
  const th=currentMap.theme;
  if(["ice","desert","underwater"].includes(th.prop)){
    for(const it of items){
      const i=it.i,bx=it.bx,bh=120+((i*83)%170),by=VH*0.98-camY*0.03;
      g.fillStyle=th.prop==="desert"?"rgba(90,50,20,0.55)"
        :th.prop==="ice"?"rgba(30,80,110,0.55)":"rgba(6,40,58,0.65)";
      g.beginPath();g.moveTo(bx-190,by);
      g.quadraticCurveTo(bx-40,by-bh,bx+60,by-bh*0.72);
      g.quadraticCurveTo(bx+150,by-bh*0.4,bx+210,by);g.closePath();g.fill();
      if(th.prop==="ice"){
        g.fillStyle="rgba(210,235,250,0.42)";
        g.beginPath();g.moveTo(bx-72,by-bh*0.86);g.lineTo(bx-40,by-bh);
        g.lineTo(bx-6,by-bh*0.84);g.lineTo(bx-30,by-bh*0.74);
        g.lineTo(bx-48,by-bh*0.8);g.closePath();g.fill();
      }
    }
    return;
  }
  const baseY=VH*0.94-camY*0.045;
  for(const it of items){
    const i=it.i,bx=it.bx,bh=90+((i*67)%140);
    g.fillStyle="rgba(16,8,42,0.72)";
    g.fillRect(bx,baseY-bh,118,bh+VH*0.1);
    g.fillRect(bx+46,baseY-bh-34,10,34);
    g.fillStyle="rgba(255,190,90,0.38)";
    for(let wy=0;wy<4;wy++)for(let wx=0;wx<3;wx++)
      if((i+wy+wx)%2===0)g.fillRect(bx+16+wx*36,baseY-bh+18+wy*30,13,7);
    g.strokeStyle="rgba(125,160,255,0.20)";g.lineWidth=1.6;
    for(let py=baseY-bh+34;py<baseY;py+=42){g.beginPath();g.moveTo(bx+5,py);g.lineTo(bx+113,py);g.stroke();}
    g.strokeStyle="rgba(10,5,30,0.65)";g.lineWidth=3;
    g.beginPath();g.moveTo(bx+51,baseY-bh-30);
    g.quadraticCurveTo(bx+190,baseY-bh+26,bx+330,baseY-((i+1)*67%140)-30);g.stroke();
    g.strokeStyle="rgba(125,243,255,0.14)";g.lineWidth=2;
    g.beginPath();g.arc(bx+92,baseY-bh-8,17,Math.PI*0.9,Math.PI*1.85);g.stroke();
    g.beginPath();g.moveTo(bx+92,baseY-bh-8);g.lineTo(bx+106,baseY-bh-24);g.stroke();
  }
}
function ensureSilhouetteLayer(){
  const key=currentMap.id+"|"+VW+"|"+VH+"|"+settings.quality;
  let layer=bgLayerState.sil;
  if(layer&&layer.key===key){
    const dx=-(state.cam.x-layer.camX)*0.095,dy=-(state.cam.y-layer.camY)*0.04;
    if(Math.abs(dx)<=168&&Math.abs(dy)<=36)return layer;
  }
  if(!_bakeAllowed()){
    if(layer)return layer;
    _bakeBlocked();return null;
  }
  const scale=bgLayerScale("sil"),W=VW+384,H=VH+96;
  const cv=makeCanvas(W*scale,H*scale),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;g.scale(scale,scale);g.translate(192,48);
  const camX=state.cam.x,camY=state.cam.y;
  drawSilhouetteBase(g,silhouetteItems(),camY);
  layer={canvas:cv,key,camX,camY,version:(bgLayerState.silVersion||0)+1};
  bgLayerState.silVersion=layer.version;
  bgLayerState.sil=layer;
  return layer;
}
function drawSilhouetteLayer(){
  const layer=ensureSilhouetteLayer();
  if(layer){
    const dx=clamp(-(state.cam.x-layer.camX)*0.095,-168,168);
    const dy=clamp(-(state.cam.y-layer.camY)*0.04,-36,36);
    ctx.drawImage(layer.canvas,-192+dx,-48+dy,VW+384,VH+96);
  }
  // luzinhas piscando das torres (acento animado, fora do bake)
  const th=currentMap.theme;
  if(!["ice","desert","underwater"].includes(th.prop)){
    const baseY=VH*0.94-state.cam.y*0.045;
    for(let i=0;i<8;i++){
      const bx=((i*330-state.cam.x*0.09)%(VW+420)+VW+420)%(VW+420)-210;
      const bh=90+((i*67)%140);
      const blink=0.35+0.65*Math.abs(Math.sin(state.time*2+i*1.7));
      ctx.fillStyle="rgba(125,243,255,"+(blink*0.45)+")";
      ctx.beginPath();ctx.arc(bx+51,baseY-bh-38,3.2,0,6.29);ctx.fill();
    }
  }
}
// Campo de estrelas assado em tile repetível (privado v0.9.6): antes
// eram 280 estrelas recalculadas em 4 buckets por quadro. Duas camadas
// do mesmo tile com parallax/alfa diferentes mantêm profundidade e
// cintilação suave sem custo por estrela.
const _starTileCache=makeLru(4,3*1024*1024);
function starTile(){
  const quality=settings.quality==="performance"?"p":"q";
  let entry=_starTileCache.get(quality);
  if(entry)return entry.canvas;
  if(!_bakeAllowed()&&_starTileCache.size>0){
    for(const e of _starTileCache.map.values())return e.canvas; // stale
  }
  const S=512,SS=1.5,cv=makeCanvas(S*SS,S*SS),g=cv.getContext("2d");
  g.scale(SS,SS);g.fillStyle="#e8f6ff";
  const count=quality==="p"?150:280;
  for(let i=0;i<count;i++){
    const st=STARS[i%STARS.length];
    g.globalAlpha=0.28+((i*37)%70)/100;
    g.beginPath();g.arc(st.x*S,st.y*S,st.r,0,6.29);g.fill();
  }
  g.globalAlpha=1;
  entry={canvas:cv};
  _starTileCache.set(quality,entry,canvasBytes(cv));
  return cv;
}
function drawStarfield(){
  const tile=starTile(),size=512;
  if(!tile)return;
  const fx=perfFx()<PERF_CFG.shadowCutFx?0.55:1;
  for(let layer=0;layer<2;layer++){
    const par=layer?0.16:0.07;
    const ox=-(((state.cam.x*par)%size)+size)%size;
    const oy=-(((state.cam.y*par*0.6)%size)+size)%size;
    ctx.globalAlpha=(layer?0.55:0.8)*fx*
      (0.88+0.12*Math.sin(state.time*1.4+layer*2.1));
    for(let x=ox-size;x<VW;x+=size)
      for(let y=oy-size;y<VH;y+=size)
        ctx.drawImage(tile,x,y,size,size);
  }
  ctx.globalAlpha=1;
}
// Planeta completo assado por tema (disco+faixas+nuvens+sombra): antes
// faixas/nuvens eram redesenhadas com clip por quadro. Anel e satélite
// continuam dinâmicos por cima, no mesmo lugar.
const _planetCache=makeLru(16,8*1024*1024);
function planetSprite(){
  const rt=readabilityFor(currentMap);
  const key=currentMap.id+"|"+settings.quality;
  let entry=_planetCache.get(key);
  if(entry)return entry.canvas;
  if(!_bakeAllowed()&&_planetCache.size>0){
    for(const e of _planetCache.map.values())return e.canvas; // stale
  }
  const S=512,cv=makeCanvas(S,S),g=cv.getContext("2d");
  const grad=g.createRadialGradient(S*0.3,S*0.3,S*0.05,S/2,S/2,S/2);
  grad.addColorStop(0,rt.planet[0]);grad.addColorStop(0.55,rt.planet[1]);
  grad.addColorStop(1,rt.planet[2]);
  g.fillStyle=grad;g.beginPath();g.arc(S/2,S/2,S/2,0,6.29);g.fill();
  g.save();g.beginPath();g.arc(S/2,S/2,S/2,0,6.29);g.clip();
  for(let i=0;i<5;i++){
    const bandY=S/2-S*0.31+i*S*0.155;
    g.fillStyle=i%2?"rgba(255,255,255,0.08)":"rgba(20,8,60,0.16)";
    g.beginPath();g.ellipse(S/2+((i*97)%160)-80,bandY,S*0.39,S*(0.035+i*0.006),0.1,0,6.29);g.fill();
  }
  for(let i=0;i<7;i++){
    const cx=S*0.22+((i*83)%300),cy=S*0.24+(i%4)*S*0.17;
    g.fillStyle="rgba(255,255,255,0.17)";
    g.beginPath();g.ellipse(cx,cy,S*0.10,S*0.028,0,0,6.29);g.fill();
    g.beginPath();g.ellipse(cx+S*0.065,cy-S*0.018,S*0.065,S*0.023,0,0,6.29);g.fill();
  }
  g.fillStyle="rgba(10,4,32,0.38)";
  g.beginPath();g.ellipse(S/2+S*0.275,S/2+S*0.1,S*0.375,S*0.525,0.4,0,6.29);g.fill();
  g.restore();
  entry={canvas:cv};
  _planetCache.set(key,entry,canvasBytes(cv));
  return cv;
}
function drawBackground(){
  const th=currentMap.theme;
  // legibilidade: céu dessaturado/escuro (readabilityFor) + véu no fim.
  // Céu+nebulosas vêm da camada distante assada (ou do compositor
  // WebGL experimental, se ligado); o resto anima por cima, igual.
  const rt=readabilityFor(currentMap);
  drawSkyNebLayer();
  drawStarfield();
  // planeta com anel (parallax) — não no deserto (tem sol) nem submerso
  const showPlanet=!["desert","underwater"].includes(th.prop);
  const px=VW*0.78-state.cam.x*0.028, py=VH*0.30-state.cam.y*0.02,
    pr=Math.min(VW,VH)*(th.prop==="ice"||th.prop==="ruin"?0.19:0.30);
  if(showPlanet){
  const _planet=planetSprite();
  if(_planet)ctx.drawImage(_planet,px-pr,py-pr,pr*2,pr*2);
  const spin=backgroundAnimState(state.time);
  // satélite orbitando o planeta
  const satA=spin.satelliteAngle;
  const satX=px+Math.cos(satA)*pr*1.42,satY=py+pr*0.08+Math.sin(satA)*pr*0.28;
  ctx.fillStyle="#d9e6ff";ctx.fillRect(satX-5,satY-3,10,6);
  ctx.fillStyle="#38c8ff";ctx.fillRect(satX-17,satY-2,10,4);ctx.fillRect(satX+7,satY-2,10,4);
  if(Math.sin(state.time*5)>0.35){ctx.fillStyle="#ff5c5c";ctx.beginPath();ctx.arc(satX,satY-6,2.4,0,6.29);ctx.fill();}
  ctx.strokeStyle="rgba(125,243,255,0.26)";ctx.lineWidth=5;
  ctx.beginPath();ctx.ellipse(px,py+pr*0.08,pr*1.55,pr*0.30,-0.16,0.15,Math.PI-0.15);ctx.stroke();
  ctx.strokeStyle="rgba(255,170,90,0.18)";ctx.lineWidth=3;
  ctx.beginPath();ctx.ellipse(px,py+pr*0.08,pr*1.72,pr*0.34,-0.16,0.15,Math.PI-0.15);ctx.stroke();
  }
  // lua
  const mx=VW*0.10-state.cam.x*0.055,my=VH*0.16-state.cam.y*0.038;
  ctx.fillStyle="rgba(190,205,230,0.55)";ctx.beginPath();ctx.arc(mx,my,17,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(120,140,190,0.55)";
  ctx.beginPath();ctx.arc(mx-5,my-3,4,0,6.29);ctx.arc(mx+6,my+6,3,0,6.29);ctx.fill();
  // silhuetas de fundo: camada assada c/ parallax + luzes piscando
  drawSilhouetteLayer();
  // cenário de fundo próprio de cada mapa
  if(th.prop==="reactor"){
    const rx=VW/2-state.cam.x*0.06+VW*0.06, ry=VH*0.52-state.cam.y*0.03, rr2=Math.min(VW,VH)*0.34;
    drawGlowCircle(ctx,rx,ry,rr2,"rgba(249,115,22,1)",0.30);
    drawGlowCircle(ctx,rx,ry,rr2*0.55,"rgba(255,200,130,1)",0.55);
    ctx.strokeStyle="rgba(255,179,92,0.30)";ctx.lineWidth=5;
    ctx.beginPath();ctx.arc(rx,ry,rr2*0.52,state.time*0.4,state.time*0.4+4.6);ctx.stroke();
    ctx.strokeStyle="rgba(45,212,191,0.28)";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.arc(rx,ry,rr2*0.68,-state.time*0.3,-state.time*0.3+4.2);ctx.stroke();
    ctx.fillStyle="rgba(10,20,36,0.8)";
    ctx.fillRect(rx-rr2*0.9,ry+rr2*0.72,rr2*1.8,10);
  }else if(th.prop==="city"){
    for(let i=0;i<6;i++){
      const bx=((i*430-state.cam.x*0.13)%(VW+460)+VW+460)%(VW+460)-230;
      const by=VH*(0.30+(i%3)*0.13)-state.cam.y*0.035;
      const col=i%2?"rgba(255,110,231,":"rgba(56,200,255,";
      ctx.strokeStyle=col+"0.34)";ctx.lineWidth=2;
      rr(ctx,bx,by,72,28,6);ctx.stroke();
      ctx.fillStyle=col+"0.42)";ctx.font="900 12px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(["NEON","ZERO","BAR","24H","HOTEL","CLUB"][i],bx+36,by+19);
    }
  }else if(th.prop==="cave"){
    for(let i=0;i<9;i++){
      const bx=((i*310-state.cam.x*0.11)%(VW+380)+VW+380)%(VW+380)-190;
      const hgt=70+((i*47)%110);
      ctx.fillStyle="rgba(8,34,44,0.85)";
      ctx.beginPath();ctx.moveTo(bx,-4);ctx.lineTo(bx+34,-4);ctx.lineTo(bx+15,hgt);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(45,212,191,0.26)";
      ctx.beginPath();ctx.moveTo(bx+13,hgt-16);ctx.lineTo(bx+19,hgt-16);ctx.lineTo(bx+15,hgt);ctx.closePath();ctx.fill();
    }
    for(let i=0;i<7;i++){
      const bx=((i*390-state.cam.x*0.16)%(VW+420)+VW+420)%(VW+420)-210;
      const hgt=54+((i*61)%86), by=VH+4;
      ctx.fillStyle=linGrad(ctx,0,by-hgt,0,by,0,"rgba(150,130,220,0.42)",1,"rgba(13,60,72,0.9)");
      ctx.beginPath();ctx.moveTo(bx,by);ctx.lineTo(bx+20,by-hgt);ctx.lineTo(bx+42,by);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.18)";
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
      ctx.strokeStyle=band===1?"rgba(167,139,250,0.20)":"rgba(81,255,190,0.24)";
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
    drawGlowCircle(ctx,sx,sy,150,"rgba(255,180,80,1)",0.42);
    drawGlowCircle(ctx,sx,sy,80,"rgba(255,240,200,1)",0.60);
    ctx.fillStyle="rgba(255,240,210,0.75)";ctx.beginPath();ctx.arc(sx,sy,34,0,6.29);ctx.fill();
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
      lg.addColorStop(0,"rgba(160,240,255,0.11)");lg.addColorStop(1,"rgba(160,240,255,0)");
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
      drawGlow(ctx,x,VH*0.88,300,120,"rgba(190,210,235,1)",0.16);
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
  // véu escuro suave sobre TODO o fundo: separa o cenário dos
  // personagens/plataformas (desfoque leve percebido, sem custo de filtro)
  ctx.fillStyle=linGrad(ctx,0,0,0,VH,
    0,"rgba(5,3,16,"+rt.veil+")",1,"rgba(5,3,16,"+(rt.veil*0.72).toFixed(3)+")");
  ctx.fillRect(0,0,VW,VH);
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
  // estruturas são cenário: acento dessaturado/escuro, sem neon vivo
  // (neon forte fica p/ itens, armadilhas, portas e eventos)
  const dark="rgba(10,6,26,0.92)",mid="rgba(38,32,72,0.92)",
    edge=readabilityFor(currentMap).accentMuted;
  const line=(x1,y1,x2,y2,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
  const box=(x,y,w,h,color,r)=>{ctx.fillStyle=color;rr(ctx,x,y,w,h,r||8);ctx.fill();};
  const glowDot=(x,y,r,color,alpha)=>{ctx.globalAlpha=alpha==null?1:alpha;ctx.fillStyle=color;
    ctx.beginPath();ctx.arc(x,y,r,0,6.29);ctx.fill();ctx.globalAlpha=1;};
  const sView=viewRect(340);
  for(const st of currentMap.structures||[]){
    const sRad=((st.w||760)/2+340)*(st.s||1);
    if(st.x+sRad<sView.l||st.x-sRad>sView.r||st.y+460*(st.s||1)<sView.t||st.y-460*(st.s||1)>sView.b)continue;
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
      ctx.fillStyle=radGrad(ctx,0,0,8,190,0,"rgba(255,246,210,0.98)",
        0.3,"rgba(255,150,50,0.9)",0.65,"rgba(249,115,22,0.35)",1,"rgba(0,0,0,0)");
      ctx.beginPath();ctx.arc(0,0,190,0,6.29);ctx.fill();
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
      ctx.fillStyle=linGrad(ctx,-78,0,78,0,0,"#29465e",0.5,"#6d93ad",1,"#1d3448");
      rr(ctx,-78,-190,156,210,34);ctx.fill();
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
      ctx.fillStyle=linGrad(ctx,-92,0,92,0,0,"#3c2a66",0.5,"#7a5aa8",1,"#2a1d4d");
      rr(ctx,-92,-255,184,112,28);ctx.fill();
      ctx.fillStyle="#241743";ctx.beginPath();ctx.moveTo(-104,-248);ctx.lineTo(0,-306);ctx.lineTo(104,-248);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(230,110,200,0.55)";ctx.font="900 24px system-ui,sans-serif";ctx.textAlign="center";
      ctx.globalAlpha=0.45+0.25*anim.signPulse;ctx.fillText("ZERO",0,-192);ctx.globalAlpha=1;
      glowDot(0,-316,7,"#ff5c5c",0.35+0.65*Math.abs(Math.sin(t*3+st.x)));
    }else if(st.kind==="billboard"){
      line(-105,150,-105,42,mid,14);line(105,150,105,42,mid,14);
      box(-190,-112,380,164,"rgba(18,8,42,0.94)",18);
      ctx.strokeStyle=edge;ctx.lineWidth=6;rr(ctx,-190,-112,380,164,18);ctx.stroke();
      const flick=Math.sin(t*17+st.x)>-0.92?1:0.35;
      ctx.globalAlpha=flick*(0.42+0.18*anim.signPulse);
      ctx.fillStyle=edge;ctx.font="900 44px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(st.x<1700?"NEON":"SALTO",0,-28);
      ctx.fillStyle="rgba(255,255,255,0.75)";ctx.font="900 24px system-ui,sans-serif";ctx.fillText("ZERO · 24H",0,20);
      ctx.globalAlpha=1;
      const scan=-100+((t*85)%150);ctx.fillStyle="rgba(255,255,255,0.16)";ctx.fillRect(-178,scan,356,8);
    }else if(st.kind==="crystals"||st.kind==="crystalArch"){
      const cluster=(cx,base,h,col)=>{
        ctx.fillStyle=linGrad(ctx,cx,base-h,cx,base,0,"rgba(255,255,255,0.95)",0.35,col,1,"rgba(8,45,58,0.95)");
        ctx.beginPath();
        ctx.moveTo(cx-34,base);ctx.lineTo(cx-8,base-h);ctx.lineTo(cx+18,base-h*0.72);ctx.lineTo(cx+38,base);
        ctx.closePath();ctx.fill();
        ctx.fillStyle="rgba(255,255,255,0.42)";
        ctx.beginPath();ctx.moveTo(cx-8,base-h);ctx.lineTo(cx+2,base);ctx.lineTo(cx-18,base);ctx.closePath();ctx.fill();
      };
      if(st.kind==="crystals"){
        cluster(-78,0,190,"rgba(45,180,165,0.72)");cluster(0,0,285,"rgba(150,130,220,0.74)");
        cluster(82,0,215,"rgba(70,170,215,0.72)");cluster(145,0,125,"rgba(215,110,195,0.62)");
        glowDot(0,-285,10,"#fff",0.35+0.55*anim.crystalGlow);
      }else{
        cluster(-210,190,330,"rgba(45,180,165,0.72)");cluster(210,190,330,"rgba(150,130,220,0.74)");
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
        ctx.fillStyle=linGrad(ctx,dx,-h,dx,0,0,"rgba(255,255,255,0.92)",0.4,cols[i%3],1,"rgba(10,30,50,0.92)");
        ctx.beginPath();
        ctx.moveTo(dx-26,0);ctx.quadraticCurveTo(dx-8+sway,-h*0.6,dx+sway,-h);
        ctx.quadraticCurveTo(dx+12+sway,-h*0.55,dx+28,0);ctx.closePath();ctx.fill();
        if(st.kind==="cactus"){
          ctx.strokeStyle=cols[0];ctx.lineWidth=15;ctx.lineCap="round";
          ctx.beginPath();ctx.moveTo(dx,-h*0.55);ctx.lineTo(dx+34,-h*0.55);ctx.lineTo(dx+34,-h*0.8);ctx.stroke();
        }
      });
      glowDot(0,-235,8,"#fff",0.35+0.5*Math.abs(Math.sin(t*2+st.x)));
    }else if(st.kind==="researchDome"||st.kind==="colonyDome"){
      ctx.fillStyle=linGrad(ctx,0,-190,0,0,0,"rgba(195,220,240,0.78)",
        0.55,"rgba(105,150,190,0.80)",1,"rgba(40,70,105,0.94)");
      ctx.beginPath();ctx.arc(0,0,190,Math.PI,0);ctx.closePath();ctx.fill();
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
      ctx.fillStyle=edge;ctx.font="900 15px system-ui,sans-serif";ctx.textAlign="center";
      ctx.globalAlpha=0.7+0.3*Math.abs(Math.sin(t*2.4+st.x));
      ctx.fillText("GELO-9",0,-172);ctx.globalAlpha=1;
      glowDot(0,-212,7,"#51ffbe",0.4+0.6*Math.abs(Math.sin(t*2.8+st.x)));
    }else if(st.kind==="dune"){
      ctx.fillStyle=linGrad(ctx,0,-170,0,0,0,"rgba(215,165,100,0.85)",1,"rgba(120,72,32,0.92)");
      ctx.beginPath();
      ctx.moveTo(-330,0);ctx.quadraticCurveTo(-90,-185,120,-120);
      ctx.quadraticCurveTo(260,-78,340,0);ctx.closePath();ctx.fill();
      ctx.strokeStyle="rgba(255,235,200,0.65)";ctx.lineWidth=4;
      ctx.beginPath();ctx.moveTo(-300,-8);ctx.quadraticCurveTo(-80,-172,118,-112);ctx.stroke();
    }else if(st.kind==="submarine"){
      const bob=Math.sin(t*0.6+st.x)*9;
      ctx.translate(0,bob);
      ctx.fillStyle=linGrad(ctx,0,-52,0,52,0,"#7d97ad",0.5,"#45657f",1,"#22394d");
      ctx.beginPath();ctx.ellipse(0,0,300,52,0,0,6.29);ctx.fill();
      ctx.strokeStyle="rgba(220,245,255,0.5)";ctx.lineWidth=4;ctx.stroke();
      box(-46,-96,110,52,"#334f68",14);
      line(20,-96,20,-140,mid,9);line(20,-140,64,-140,mid,8);
      ctx.fillStyle="rgba(230,190,110,0.7)";ctx.font="900 19px system-ui,sans-serif";ctx.textAlign="center";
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
        ctx.font="900 34px system-ui,sans-serif";ctx.textAlign="center";
        ctx.fillText("HOTEL",0,-38);
        ctx.fillStyle="rgba(255,255,255,0.75)";ctx.font="900 22px system-ui,sans-serif";
        ctx.fillText("✦ ZERO ✦",0,4);ctx.globalAlpha=1;
        ctx.restore();
      }else{
        ctx.save();ctx.rotate(0.1);
        ctx.fillStyle=linGrad(ctx,0,-50,0,50,0,"#6b7d94",1,"#2c3648");
        ctx.beginPath();ctx.ellipse(0,0,240,46,0,0,6.29);ctx.fill();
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

// ---- Cruzador Aurora (v0.8.3): exterior da opção 2 escolhida ----
// Camada de trás: aletas + motores duplos grandes com chamas animadas.
// Camada da frente: casco grosso em camadas, torre de comando com antena,
// canhões externos decorativos (sem colisão), janelões, luzes de
// navegação e AURORA-1 na placa da proa (fora das salas, sem poluir o
// combate). Usado no jogo e na prévia de seleção/minimapa.
function auroraPoly(c,pts,fill,stroke,lw){
  c.beginPath();
  pts.forEach(([px,py],i)=>i===0?c.moveTo(px,py):c.lineTo(px,py));
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lw||4;c.lineJoin="round";c.stroke();}
}
function auroraEngine(c,x,y,w,h,flame,t,pass){
  if(pass!=="body"){ // chama animada (atrás do casco/tile)
    const flick=0.86+0.14*Math.sin(t*13+y)+0.05*Math.sin(t*29+y*2);
    const fg=c.createLinearGradient(x,y,x-flame*flick,y);
    fg.addColorStop(0,"rgba(255,255,255,0.98)");
    fg.addColorStop(0.28,"rgba(125,243,255,0.92)");
    fg.addColorStop(0.62,"rgba(255,150,60,0.62)");
    fg.addColorStop(1,"rgba(255,90,20,0)");
    c.fillStyle=fg;c.beginPath();
    c.moveTo(x+18,y-h*0.34);c.lineTo(x-flame*flick,y);c.lineTo(x+18,y+h*0.34);
    c.quadraticCurveTo(x-8,y,x+18,y-h*0.28);c.closePath();c.fill();
    if(pass==="flame")return;
  }
  c.fillStyle=linGrad(c,x,y-h/2,x+w,y+h/2,0,"#141b38",0.55,"#46548c",1,"#232f57");
  rr(c,x,y-h/2,w,h,22);c.fill();
  c.strokeStyle="rgba(191,252,255,0.85)";c.lineWidth=4;rr(c,x,y-h/2,w,h,22);c.stroke();
  c.fillStyle="#ff8a2a";c.fillRect(x+w-24,y-h/2+10,12,h-20);
  c.fillStyle="#070d24";c.beginPath();c.ellipse(x+16,y,20,h*0.34,0,0,6.29);c.fill();
  c.fillStyle="rgba(191,252,255,0.98)";c.beginPath();c.ellipse(x+16,y,9,h*0.2,0,0,6.29);c.fill();
}
function auroraWindows(c,x,y,n,dx,dy,t){
  for(let i=0;i<n;i++){
    c.globalAlpha=0.55+0.45*Math.abs(Math.sin(t*2.1+i*1.7));
    c.fillStyle=i%5===0?"#ffd76a":"#bffcff";
    rr(c,x+i*dx,y+i*dy,30,14,7);c.fill();
  }
  c.globalAlpha=1;
}
function drawAuroraBack(c,t,pass){
  if(pass==="back"){ // só as chamas, atrás do tile estático
    auroraEngine(c,245,620,230,220,350,t,"flame");
    auroraEngine(c,245,1010,230,220,350,t,"flame");
    return;
  }
  auroraPoly(c,[[760,330],[300,150],[1050,245],[1180,330]],"#232f57","rgba(191,252,255,0.75)",5);
  auroraPoly(c,[[820,1380],[330,1600],[1180,1530],[1300,1420]],"#1d2850","rgba(191,252,255,0.7)",5);
  const enginePass=pass==="static"?"body":undefined;
  auroraEngine(c,245,620,230,220,350,t,enginePass);
  auroraEngine(c,245,1010,230,220,350,t,enginePass);
}
function drawAuroraFront(c,t,pass){
  const stat=pass!=="front",anim=pass!=="static";
  const hull=SHIP?SHIP.hull:MAPS[0].ship.hull;
  if(stat){
  // placa da proa: área do casco à direita das salas, onde vai o nome
  auroraPoly(c,[[2920,420],[3360,720],[3060,1010],[2920,1080]],
    "rgba(44,56,102,0.55)","rgba(191,252,255,0.35)",3);
  // moldura externa grossa em camadas: o casco manda na silhueta
  c.lineJoin="round";
  auroraPoly(c,hull,null,"#141b38",58);
  auroraPoly(c,hull,null,"#46548c",40);
  auroraPoly(c,hull,null,"rgba(191,252,255,0.95)",6);
  auroraPoly(c,hull,null,"rgba(255,138,42,0.9)",3);
  // faixas/placas do casco acompanhando o contorno (camadas internas)
  for(const off of [34,72]){
    c.strokeStyle=off===34?"rgba(93,114,171,0.9)":"rgba(255,138,42,0.75)";
    c.lineWidth=off===34?20:7;c.lineCap="round";c.beginPath();
    c.moveTo(520,330+off);c.lineTo(1250,260+off);c.lineTo(2380,290+off);
    c.lineTo(2920,455+off);c.lineTo(3310,720);c.stroke();
    c.beginPath();c.moveTo(560,1370-off);c.lineTo(1100,1525-off);
    c.lineTo(2350,1495-off);c.lineTo(2900,1250-off);c.stroke();
  }
  // torre de comando com antena no topo
  auroraPoly(c,[[1320,255],[1400,80],[1720,55],[1840,255]],
    "#36477a","rgba(191,252,255,0.95)",6);
  c.strokeStyle="#bffcff";c.lineWidth=5;c.lineCap="round";
  c.beginPath();c.moveTo(1570,60);c.lineTo(1570,-45);c.stroke();
  } // fim estático (moldura/faixas/torre)
  if(anim){
    auroraWindows(c,1445,130,4,72,0,t);
    c.globalAlpha=0.45+0.55*Math.abs(Math.sin(t*3.4));
    c.fillStyle="#ff5c5c";c.beginPath();c.arc(1570,-52,9,0,6.29);c.fill();
    c.globalAlpha=1;
  }
  if(stat){
  // canhões externos decorativos (só desenho, sem colisão confusa)
  for(const [x,y,dir] of [[2280,300,-1],[2380,1450,1]]){
    c.save();c.translate(x,y);c.scale(1,dir);
    auroraPoly(c,[[-95,0],[-55,-58],[95,-58],[135,0]],"#2c3866","rgba(191,252,255,0.9)",5);
    c.fillStyle="#141b38";rr(c,70,-48,250,27,12);c.fill();
    rr(c,70,-14,215,24,11);c.fill();
    c.fillStyle="#ff8a2a";c.fillRect(292,-48,28,27);c.fillRect(257,-14,28,24);
    c.restore();
  }
  } // fim estático (canhões)
  if(anim){
    // janelões do convés superior + luzes de navegação (piscam)
    auroraWindows(c,850,390,12,105,0,t);
    hull.forEach(([lx,ly],i)=>{
      if(c===ctx&&!rectInView(lx-10,ly-10,20,20,0))return;
      c.globalAlpha=0.35+0.65*Math.abs(Math.sin(t*3+i*1.6));
      c.fillStyle=i%4===0?"#ff5c5c":i%4===2?"#51ff8a":"#7df3ff";
      c.beginPath();c.arc(lx,ly,7,0,6.29);c.fill();
    });
    c.globalAlpha=1;
  }
  if(stat){
  // AURORA-1 na placa da proa, legível e fora das salas de combate
  c.save();c.translate(3045,655);c.rotate(0.42);
  c.shadowColor="rgba(4,6,20,0.95)";c.shadowBlur=perfShadow(8);
  c.fillStyle="#ffffff";c.font="900 40px system-ui,sans-serif";c.textAlign="center";
  c.fillText("AURORA-1",0,0);
  c.fillStyle="#ffb35c";c.font="800 15px system-ui,sans-serif";
  c.fillText("ESTAÇÃO · ARENA",0,27);
  c.restore();
  } // fim estático (AURORA-1)
}
// ---- A nave inteira (Estação Aurora): salas, janelões, portas, elevadores ----
function drawShip(pass){
  if(!SHIP)return;
  const t=state.time,{x,y,w,h}=SHIP;
  const stat=pass!=="front",anim=pass!=="static";
  const sView=viewRect(160);
  if(pass==="back"){ // chamas atrás do tile, só se a popa está na tela
    if(sView.l<1400&&sView.r>-160)drawAuroraBack(ctx,t,"back");
    return;
  }
  if(sView.r<200||sView.l>3450||sView.b<-80||sView.t>1750)return;
  const hullPts=SHIP.hull;
  const hullPath=()=>{
    ctx.beginPath();
    hullPts.forEach(([px,py],i)=>i===0?ctx.moveTo(px,py):ctx.lineTo(px,py));
    ctx.closePath();
  };
  if(stat){
  // aletas + motores duplos grandes da popa, atrás do casco
  drawAuroraBack(ctx,t,pass==="static"?"static":undefined);
  // casco grosso em corte: o próprio mapa é o Cruzador Aurora
  ctx.fillStyle=linGrad(ctx,x,180,x,1660,0,"#46548c",0.45,"#2c3866",1,"#171f45");
  hullPath();ctx.fill();
  ctx.save();hullPath();ctx.clip();
  // chapas do casco (só as da área visível/do tile)
  ctx.strokeStyle="rgba(160,190,240,0.20)";ctx.lineWidth=2.4;
  const plateX0=Math.max(520,Math.floor((sView.l-80)/190)*190);
  const plateX1=Math.min(3300,sView.r+160);
  for(let px=plateX0;px<plateX1;px+=190){ctx.beginPath();ctx.moveTo(px,180);ctx.lineTo(px-60,1660);ctx.stroke();}
  const plateY0=Math.max(330,Math.floor((sView.t-80)/190)*190);
  const plateY1=Math.min(1660,sView.b+160);
  for(let py=plateY0;py<plateY1;py+=190){ctx.beginPath();ctx.moveTo(360,py);ctx.lineTo(3320,py-40);ctx.stroke();}
  ctx.restore();
  }
  // interior recortado pelo contorno do casco: as salas não formam um
  // retângulo; os cantos afunilados mostram espaço/casco (v0.8.2)
  ctx.save();hullPath();ctx.clip();
  if(stat){
    ctx.fillStyle=linGrad(ctx,0,y,0,y+h,0,"#1d2650",1,"#111838");
    ctx.fillRect(x,y,w,h);
    ctx.strokeStyle="rgba(120,150,230,0.16)";ctx.lineWidth=2;
    const gridX0=x+120+Math.max(0,Math.floor((sView.l-x-120)/120))*120;
    for(let px=gridX0;px<x+w&&px<sView.r+80;px+=120){ctx.beginPath();ctx.moveTo(px,y);ctx.lineTo(px,y+h);ctx.stroke();}
    const gridY0=y+150+Math.max(0,Math.floor((sView.t-y-150)/150))*150;
    for(let py=gridY0;py<y+h&&py<sView.b+80;py+=150){ctx.beginPath();ctx.moveTo(x,py);ctx.lineTo(x+w,py);ctx.stroke();}
  }
  // salas reconhecíveis (culling por sala: fora da câmera/tile, fora)
  for(const r of SHIP.rooms){
    if(r.x+r.w<sView.l||r.x>sView.r||r.y+r.h<sView.t||r.y>sView.b)continue;
    if(stat){
      ctx.fillStyle=r.tint;ctx.fillRect(r.x,r.y,r.w,r.h);
      ctx.strokeStyle="rgba(150,180,255,0.4)";ctx.lineWidth=3;
      ctx.strokeRect(r.x+3,r.y+3,r.w-6,r.h-6);
      // placa com nome da sala (rótulo menor, único por sala)
      ctx.font="800 13px system-ui,sans-serif";ctx.textAlign="left";
      const tw=measureTextCached(ctx,r.name)+20;
      ctx.fillStyle="rgba(8,10,34,0.72)";rr(ctx,r.x+14,r.y+34,tw,23,7);ctx.fill();
      ctx.strokeStyle="rgba(160,220,240,0.45)";ctx.lineWidth=1.3;rr(ctx,r.x+14,r.y+34,tw,23,7);ctx.stroke();
      ctx.fillStyle="rgba(223,248,255,0.92)";ctx.fillText(r.name,r.x+24,r.y+50);
    }
    const floorY=r.y+r.h, cx=r.x+r.w/2;
    if(r.kind==="bridge"||r.kind==="comms"){
      // consoles com telas animadas + cadeiras
      for(let i=0;i<4;i++){
        const bx=r.x+90+i*(r.w-180)/3;
        const hue=["#38c8ff","#51ff8a","#ffb35c","#ff6ee7"][i%4];
        if(stat){
          ctx.fillStyle="#22315e";rr(ctx,bx-52,floorY-64,104,64,9);ctx.fill();
          ctx.fillStyle="rgba(6,16,34,0.95)";rr(ctx,bx-44,floorY-112,88,50,7);ctx.fill();
          ctx.strokeStyle=hue;ctx.lineWidth=2.4;rr(ctx,bx-44,floorY-112,88,50,7);ctx.stroke();
          ctx.fillStyle="#31457e";rr(ctx,bx-20,floorY-34,40,34,8);ctx.fill();
        }
        if(anim){
          ctx.strokeStyle=hue;ctx.lineWidth=2;ctx.beginPath();
          for(let k=0;k<=8;k++){
            const gx=bx-38+k*9.5,gy=floorY-88+Math.sin(t*3.2+k*1.4+i)*13;
            k===0?ctx.moveTo(gx,gy):ctx.lineTo(gx,gy);
          }
          ctx.stroke();
        }
      }
      if(stat&&r.kind==="bridge"){
        ctx.fillStyle="#ff8a2a";rr(ctx,cx-34,floorY-58,68,58,10);ctx.fill();
        ctx.fillStyle="#ffd9ae";ctx.beginPath();ctx.arc(cx,floorY-78,17,0,6.29);ctx.fill();
      }
    }else if(r.kind==="windows"){
      // janelões enormes para o espaço
      for(let i=0;i<3;i++){
        const wx=r.x+70+i*(r.w-140)/3,ww=(r.w-220)/3;
        if(stat){
          ctx.fillStyle=linGrad(ctx,0,r.y+60,0,r.y+230,0,"#0a1a44",1,"#2a1160");
          rr(ctx,wx,r.y+62,ww,168,26);ctx.fill();
          ctx.strokeStyle="rgba(191,252,255,0.8)";ctx.lineWidth=4;rr(ctx,wx,r.y+62,ww,168,26);ctx.stroke();
          if(i===1){
            ctx.fillStyle=radGrad(ctx,wx+ww*0.62,r.y+128,4,52,0,"#c4a6ff",1,"#2e1065");
            ctx.beginPath();ctx.arc(wx+ww*0.62,r.y+128,46,0,6.29);ctx.fill();
            ctx.strokeStyle="rgba(125,243,255,0.7)";ctx.lineWidth=3.4;
            ctx.beginPath();ctx.ellipse(wx+ww*0.62,r.y+134,74,15,-0.18,0,6.29);ctx.stroke();
          }
        }
        if(anim){
          ctx.fillStyle="#fff";
          for(let k=0;k<14;k++){
            const sx=wx+16+((k*53+i*29)%Math.max(20,ww-32)),sy=r.y+80+((k*37)%130);
            ctx.globalAlpha=0.4+0.6*Math.abs(Math.sin(t*2+k));
            ctx.fillRect(sx,sy,2.4,2.4);
          }
          ctx.globalAlpha=1;
        }
      }
      if(stat){ctx.fillStyle="#22315e";rr(ctx,cx-150,floorY-40,300,40,10);ctx.fill();}
    }else if(r.kind==="medbay"){
      for(let i=0;i<3;i++){
        const bx=r.x+110+i*(r.w-220)/2;
        if(stat){
          ctx.fillStyle="#dfe9f7";rr(ctx,bx-86,floorY-46,172,30,9);ctx.fill();
          ctx.fillStyle="#9fb8d8";rr(ctx,bx-86,floorY-16,16,16,4);ctx.fill();rr(ctx,bx+70,floorY-16,16,16,4);ctx.fill();
          ctx.fillStyle="#51ff8a";ctx.fillRect(bx-10,floorY-40,20,7);ctx.fillRect(bx-3.5,floorY-46,7,20);
          ctx.fillStyle="rgba(6,26,20,0.95)";rr(ctx,bx-40,floorY-118,80,46,7);ctx.fill();
          ctx.strokeStyle="#51ff8a";ctx.lineWidth=2.2;rr(ctx,bx-40,floorY-118,80,46,7);ctx.stroke();
        }
        if(anim){
          ctx.strokeStyle="#51ff8a";ctx.lineWidth=2.2;ctx.beginPath();
          for(let k=0;k<=10;k++){
            const gx=bx-34+k*6.8;
            const gy=floorY-95+(k%5===2?-15:k%5===3?9:0)+Math.sin(t*4+k)*1.6;
            k===0?ctx.moveTo(gx,gy):ctx.lineTo(gx,gy);
          }
          ctx.stroke();
        }
      }
      if(stat){ctx.fillStyle="#e8323e";
        ctx.fillRect(cx-9,r.y+66,18,54);ctx.fillRect(cx-27,r.y+84,54,18);}
    }else if(r.kind==="engineering"){
      // reator pulsante com anéis girando
      const rx=cx,ry=r.y+158;
      if(anim){
        const pulse=0.75+0.25*Math.sin(t*3.4);
        drawGlowCircle(ctx,rx,ry,128,"rgba(249,115,22,1)",0.55*pulse);
        drawGlowCircle(ctx,rx,ry,72,"rgba(255,220,170,1)",0.95*pulse);
        ctx.strokeStyle="#ffb35c";ctx.lineWidth=5;ctx.setLineDash([26,16]);ctx.lineDashOffset=-t*70;
        ctx.beginPath();ctx.arc(rx,ry,102,0,6.29);ctx.stroke();ctx.setLineDash([]);
        ctx.strokeStyle="rgba(45,212,191,0.9)";ctx.lineWidth=4.4;ctx.setLineDash([18,14]);ctx.lineDashOffset=t*54;
        ctx.beginPath();ctx.arc(rx,ry,66,0,6.29);ctx.stroke();ctx.setLineDash([]);
      }
      if(stat){
        ctx.strokeStyle="#5b7d99";ctx.lineWidth=20;ctx.beginPath();ctx.arc(rx,ry,86,0,6.29);ctx.stroke();
      }
      for(const sx of stat?[-1,1]:[]){
        ctx.strokeStyle="rgba(110,160,200,0.85)";ctx.lineWidth=22;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(rx+sx*90,ry+30);ctx.lineTo(rx+sx*(r.w/2-70),floorY-24);ctx.stroke();
        ctx.fillStyle="#24445c";rr(ctx,rx+sx*(r.w/2-130)-42,floorY-118,84,118,14);ctx.fill();
      }
    }else if(r.kind==="hangar"||r.kind==="dock"){
      // hangar/doca da própria nave (sem navezinha decorativa dentro):
      // portão plano na parede do fundo, faixa de pouso no piso, guindaste
      // de trilho no teto, contêineres e tanques de combustível
      const gateW=Math.min(520,r.w-260),gateX=cx-gateW/2,gateY=r.y+66,gateH=floorY-gateY;
      if(stat){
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
      ctx.fillStyle="rgba(255,255,255,0.66)";ctx.font="900 18px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(r.kind==="hangar"?"HANGAR · AURORA-1":"DOCA DE CARGA",cx,gateY+40);
      }
      for(let i=0;anim&&i<9;i++){
        ctx.globalAlpha=0.4+0.6*Math.abs(Math.sin(t*3.2+i*1.5));
        ctx.fillStyle=i%2?"#ffd76a":"#7df3ff";
        ctx.beginPath();ctx.arc(gateX+34+i*(gateW-68)/8,gateY+16,4.4,0,6.29);ctx.fill();
      }
      ctx.globalAlpha=1;
      if(stat){
        // faixa de pouso/carga no piso + trilho do guindaste
        ctx.strokeStyle="rgba(255,215,106,0.85)";ctx.lineWidth=4;ctx.setLineDash([26,18]);
        ctx.beginPath();ctx.ellipse(cx,floorY-8,gateW*0.42,17,0,0,6.29);ctx.stroke();ctx.setLineDash([]);
        ctx.fillStyle="rgba(255,215,106,0.75)";ctx.font="900 15px system-ui,sans-serif";
        ctx.fillText("H",cx,floorY-26);
        ctx.strokeStyle="#ffb35c";ctx.lineWidth=7;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(r.x+70,r.y+46);ctx.lineTo(r.x+r.w-70,r.y+46);ctx.stroke();
      }
      if(anim){
        // carrinho + carga suspensa balançando
        const hx=cx+Math.sin(t*0.65)*r.w*0.28,sway=Math.sin(t*1.3)*10;
        ctx.fillStyle="#ff8a2a";rr(ctx,hx-34,r.y+34,68,30,8);ctx.fill();
        ctx.strokeStyle="rgba(230,240,255,0.85)";ctx.lineWidth=3.4;
        ctx.beginPath();ctx.moveTo(hx,r.y+64);ctx.lineTo(hx+sway,r.y+132);ctx.stroke();
        ctx.fillStyle="#315b78";rr(ctx,hx+sway-46,r.y+132,92,58,9);ctx.fill();
        ctx.fillStyle="rgba(255,255,255,0.3)";ctx.fillRect(hx+sway-36,r.y+142,72,7);
        ctx.fillStyle="rgba(255,215,106,0.75)";ctx.font="800 12px system-ui,sans-serif";ctx.textAlign="center";
        ctx.fillText("SZ-CARGA",hx+sway,r.y+168);
      }
      for(const bx of stat?[r.x+52,r.x+r.w-146]:[]){
        ctx.fillStyle="#6d4b8f";rr(ctx,bx,floorY-72,94,72,8);ctx.fill();
        ctx.fillStyle="#315b78";rr(ctx,bx+14,floorY-130,66,58,8);ctx.fill();
        ctx.fillStyle="rgba(255,255,255,0.28)";ctx.fillRect(bx+9,floorY-64,76,6);
        ctx.fillStyle=linGrad(ctx,bx+102,0,bx+142,0,0,"#29465e",0.5,"#6d93ad",1,"#1d3448");
        rr(ctx,bx+102,floorY-104,40,104,15);ctx.fill();
        ctx.fillStyle="#ffb35c";ctx.fillRect(bx+102,floorY-78,40,9);
      }
    }else if(r.kind==="cargo"||r.kind==="workshop"){
      for(let i=0;stat&&i<5;i++){
        const bx=r.x+56+i*(r.w-112)/4,bh=64+((i*53)%86);
        ctx.fillStyle=["#6d4b8f","#315b78","#7d5228","#2c6a5a","#5b3a8a"][i%5];
        rr(ctx,bx-52,floorY-bh,104,bh,9);ctx.fill();
        ctx.strokeStyle="rgba(255,255,255,0.3)";ctx.lineWidth=3;rr(ctx,bx-52,floorY-bh,104,bh,9);ctx.stroke();
        ctx.fillStyle="rgba(255,255,255,0.24)";ctx.fillRect(bx-42,floorY-bh+10,84,7);
        ctx.fillStyle="rgba(255,215,106,0.7)";ctx.font="800 12px system-ui,sans-serif";ctx.textAlign="center";
        ctx.fillText("SZ-"+(10+i),bx,floorY-bh/2+5);
      }
      if(r.kind==="workshop"){
        if(stat){
          ctx.strokeStyle="#ffb35c";ctx.lineWidth=6;ctx.lineCap="round";
          ctx.beginPath();ctx.moveTo(cx-120,r.y+70);ctx.lineTo(cx+120,r.y+70);ctx.stroke();
        }
        if(anim){
          const hx=cx+Math.sin(t*0.8)*86;
          ctx.strokeStyle="#ffb35c";ctx.lineWidth=6;ctx.lineCap="round";
          ctx.beginPath();ctx.moveTo(hx,r.y+70);ctx.lineTo(hx,r.y+142);ctx.stroke();
          ctx.fillStyle="#ff8a2a";rr(ctx,hx-30,r.y+142,60,42,7);ctx.fill();
        }
      }
    }else if(stat){ // corredor (tudo estático)
      for(let i=0;i<6;i++){
        const lx=r.x+80+i*(r.w-160)/5;
        ctx.fillStyle="rgba(125,243,255,0.85)";
        rr(ctx,lx-34,r.y+58,68,9,4.5);ctx.fill();
        ctx.fillStyle=linGrad(ctx,0,r.y+66,0,floorY,0,"rgba(125,243,255,0.14)",1,"rgba(125,243,255,0)");
        ctx.beginPath();
        ctx.moveTo(lx-34,r.y+66);ctx.lineTo(lx+34,r.y+66);
        ctx.lineTo(lx+74,floorY);ctx.lineTo(lx-74,floorY);ctx.closePath();ctx.fill();
      }
      ctx.fillStyle="rgba(255,215,106,0.55)";ctx.font="900 24px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("→",cx-180,floorY-120);ctx.fillText("←",cx+180,floorY-120);
    }
  }
  // poços dos elevadores
  for(const e of stat?state.elevators:[]){
    if(e.x+e.w<sView.l||e.x>sView.r)continue;
    ctx.fillStyle="rgba(8,12,36,0.55)";
    ctx.fillRect(e.x-8,300,e.w+16,1200);
    ctx.strokeStyle="rgba(125,243,255,0.35)";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(e.x-8,302);ctx.lineTo(e.x-8,1500);
    ctx.moveTo(e.x+e.w+8,302);ctx.lineTo(e.x+e.w+8,1500);ctx.stroke();
  }
  ctx.restore();
  drawAuroraFront(ctx,t,pass==="static"?"static":pass==="front"?"front":undefined);
}
// Paredes divisórias desenhadas no tema de cada mapa (planas, 2D).
function drawWalls(pass){
  const stat=pass!=="anim",anim=pass!=="static";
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
    // parede sólida e escura; borda clara contida, sem neon decorativo
    c0=muteColor(c0,0.22,0.82);c1=muteColor(c1,0.22,0.82);c2=muteColor(c2,0.22,0.85);
    edge=mixc(edge,"#ffffff",0.55);
    if(!stat){
      // só a luzinha piscando na base da divisória suspensa
      if(kind!=="ship"&&kind!=="hull"){
        ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*3.4+w.x*0.02));
        ctx.fillStyle=edge;
        ctx.beginPath();ctx.arc(w.x+w.w/2,w.y+w.h+7,3.4,0,6.29);ctx.fill();
        ctx.globalAlpha=1;
      }
      continue;
    }
    ctx.fillStyle=linGrad(ctx,w.x,0,w.x+w.w,0,0,c2,0.28,c0,0.55,c1,1,c2);
    ctx.fillRect(w.x,w.y,w.w,w.h);
    // luz de borda dos dois lados (lê como parede, não como plataforma)
    ctx.fillStyle=edge;ctx.globalAlpha=0.9;
    ctx.fillRect(w.x,w.y,3.2,w.h);ctx.fillRect(w.x+w.w-3.2,w.y,3.2,w.h);
    ctx.strokeStyle="rgba(3,2,12,0.8)";ctx.lineWidth=2;
    ctx.strokeRect(w.x+1,w.y+1,w.w-2,w.h-2);
    ctx.globalAlpha=1;
    // painéis/rebites ou textura do tema
    ctx.strokeStyle="rgba(6,4,20,0.4)";ctx.lineWidth=2;
    for(let py=w.y+42;py<w.y+w.h-8;py+=58){
      ctx.beginPath();ctx.moveTo(w.x+3,py);ctx.lineTo(w.x+w.w-3,py);ctx.stroke();
    }
    ctx.fillStyle="rgba(215,232,250,0.42)";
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
      if(anim){
        ctx.globalAlpha=0.45+0.55*Math.abs(Math.sin(state.time*3.4+w.x*0.02));
        ctx.fillStyle=edge;
        ctx.beginPath();ctx.arc(w.x+w.w/2,w.y+w.h+7,3.4,0,6.29);ctx.fill();
        ctx.globalAlpha=1;
      }
    }
  }
}
function drawDoorsElevators(){
  const t=state.time;
  const dView=viewRect(180);
  for(const d of state.doors){
    if(d.x<dView.l||d.x>dView.r||d.y<dView.t-80||d.y-d.h>dView.b)continue;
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
    ctx.fillStyle=linGrad(ctx,0,top-34,0,top+4,0,"#3d4f85",1,"#232f57");
    rr(ctx,d.x-DOOR_W/2-9,top-34,DOOR_W+18,38,7);ctx.fill();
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
      const slatGrad=linGrad(ctx,0,top,0,top+slatH,0,"#93a9d8",0.55,"#5d72ab",1,"#33457a");
      for(let i=0;i<slats;i++){
        const sy=top+i*slatH;
        ctx.save();ctx.translate(0,i*slatH);
        ctx.fillStyle=slatGrad;
        ctx.fillRect(d.x-DOOR_W/2,top,DOOR_W,Math.max(1,slatH-1.4));
        ctx.fillStyle="rgba(255,255,255,0.35)";
        ctx.fillRect(d.x-DOOR_W/2+3,top+1.2,DOOR_W-6,1.6);
        ctx.restore();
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
    const sensorAlpha=d.sensor==="yellow"?0.55+0.45*Math.abs(Math.sin(t*9+d.x)):1;
    if(perfFx()>=PERF_CFG.shadowCutFx)
      drawGlowCircle(ctx,d.x,top-48,20,sensorCol,0.55*sensorAlpha);
    ctx.globalAlpha=sensorAlpha;
    ctx.fillStyle=sensorCol;
    ctx.beginPath();ctx.arc(d.x,top-48,6.4,0,6.29);ctx.fill();
    ctx.globalAlpha=1;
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
      ctx.fillStyle="#ffd76a";ctx.font="800 11px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("DESCOMPRESSÃO",d.x,top-71);
    }
  }
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r||e.y<dView.t-80||302>dView.b)continue;
    // grade de segurança do convés (privado.12): visível quando a
    // cabine não está neste andar, some quando ela chega
    for(const deckY of elevatorDeckYs(e)){
      const dist=Math.abs(e.y-deckY);
      if(dist<10||deckY<dView.t-40||deckY>dView.b+40)continue;
      ctx.globalAlpha=clamp((dist-10)/60,0,1)*0.85;
      ctx.fillStyle="rgba(20,42,72,0.72)";ctx.fillRect(e.x,deckY,e.w,10);
      ctx.fillStyle="#7df3ff";ctx.fillRect(e.x,deckY,e.w,3);
      ctx.strokeStyle="rgba(191,252,255,0.55)";ctx.lineWidth=2;
      ctx.beginPath();
      for(let gx=e.x+12;gx<e.x+e.w-4;gx+=24){
        ctx.moveTo(gx,deckY+10);ctx.lineTo(gx+12,deckY+3);
      }
      ctx.stroke();ctx.globalAlpha=1;
    }
    // painel de chamada (privado.13): ao lado do poço, luz/seta/fila
    for(const deckY of elevatorDeckYs(e)){
      if(deckY<dView.t-40||deckY>dView.b+40)continue;
      const pp=elevatorPanelPos(e,deckY),st=elevatorCallState(e,deckY);
      const col=st==="here"?"#51ff8a":st==="coming"?"#ffd76a":st==="queued"?"#ff9a5c":"#7df3ff";
      ctx.fillStyle="rgba(10,16,40,0.92)";rr(ctx,pp.x-17,deckY-72,34,52,7);ctx.fill();
      ctx.strokeStyle=col;ctx.lineWidth=2.2;rr(ctx,pp.x-17,deckY-72,34,52,7);ctx.stroke();
      ctx.fillStyle=col;ctx.font="900 19px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(st==="here"?"⇅":(e.dir<0?"▲":"▼"),pp.x,deckY-44);
      ctx.beginPath();ctx.arc(pp.x,deckY-30,5,0,6.29);ctx.fill();
      if(st==="queued"){ctx.font="900 10px system-ui,sans-serif";ctx.fillText("FILA",pp.x,deckY-82);}
    }
    // cabine/plataforma do elevador com luzes e cabos
    ctx.strokeStyle="rgba(200,225,255,0.55)";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.moveTo(e.x+18,302);ctx.lineTo(e.x+18,e.y);
    ctx.moveTo(e.x+e.w-18,302);ctx.lineTo(e.x+e.w-18,e.y);ctx.stroke();
    ctx.fillStyle=linGrad(ctx,0,e.y,0,e.y+e.h,0,"#7d93c4",1,"#33457a");
    rr(ctx,e.x,e.y,e.w,e.h,8);ctx.fill();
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
  if(state.shortcut&&rectInView(state.shortcut.x,state.shortcut.y-30,
      state.shortcut.w,state.shortcut.h+30,60)){
    const p=state.shortcut;
    ctx.globalAlpha=clamp(p.t,0,1);
    ctx.fillStyle=linGrad(ctx,0,p.y,0,p.y+p.h,0,"#2c7a9e",1,"#173d52");
    rr(ctx,p.x,p.y,p.w,p.h,8);ctx.fill();
    ctx.fillStyle="#7df3ff";ctx.fillRect(p.x+4,p.y,p.w-8,4);
    ctx.fillStyle="#dff8ff";ctx.font="800 14px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillText("ATALHO · "+Math.ceil(p.t)+"s",p.x+p.w/2,p.y-10);
    ctx.globalAlpha=1;
  }
}
function drawInteractives(){
  const t=state.time;
  const iView=viewRect(160);
  for(const it of state.interactives){
    if(it.x<iView.l||it.x>iView.r||it.y<iView.t-60||it.y-90>iView.b)continue;
    if(it.kind==="barrel"){
      if(!it.active)continue;
      const hpFrac=clamp(it.hp/30,0,1);
      const blink=0.35+0.65*Math.abs(Math.sin(t*4.6+it.x));
      ctx.save();ctx.translate(it.x,it.y);ctx.lineJoin="round";
      // sombra de contato chapada (sem pedestal: é objeto do cenário)
      ctx.fillStyle="rgba(0,0,0,0.42)";
      ctx.beginPath();ctx.ellipse(0,4,30,7,0,0,6.29);ctx.fill();
      // alças laterais
      ctx.strokeStyle="#2b1650";ctx.lineWidth=5;ctx.lineCap="round";
      ctx.beginPath();
      ctx.moveTo(-24,-42);ctx.quadraticCurveTo(-34,-34,-24,-24);
      ctx.moveTo(24,-42);ctx.quadraticCurveTo(34,-34,24,-24);ctx.stroke();
      ctx.strokeStyle="#ffb35c";ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(-24,-42);ctx.quadraticCurveTo(-33,-34,-24,-24);
      ctx.moveTo(24,-42);ctx.quadraticCurveTo(33,-34,24,-24);ctx.stroke();
      // corpo: aço violeta da pegada do jogo + núcleo laranja
      ctx.fillStyle=linGrad(ctx,-25,0,25,0,0,"#241239",0.28,"#4c2a7a",
        0.52,"#ff8a2a",0.78,"#7a3d0c",1,"#1c0d33");
      rr(ctx,-25,-60,50,60,11);ctx.fill();
      ctx.strokeStyle="rgba(10,7,22,0.85)";ctx.lineWidth=3;
      rr(ctx,-25,-60,50,60,11);ctx.stroke();
      // topo/tampa com válvula e farol de pressão
      ctx.fillStyle="#1c1030";ctx.strokeStyle="#ffb35c";ctx.lineWidth=2.2;
      ctx.beginPath();ctx.ellipse(0,-60,25,7.5,0,0,6.29);ctx.fill();ctx.stroke();
      ctx.fillStyle="#334155";rr(ctx,-7,-71,14,10,3);ctx.fill();
      ctx.strokeStyle="#cbd5e1";ctx.lineWidth=1.6;rr(ctx,-7,-71,14,10,3);ctx.stroke();
      ctx.globalAlpha=blink;ctx.fillStyle="#ff3b5c";
      ctx.beginPath();ctx.arc(0,-74,4.4,0,6.29);ctx.fill();
      ctx.globalAlpha=blink*0.35;
      ctx.beginPath();ctx.arc(0,-74,9,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
      // aros de reforço com rebites
      for(const ry of[-50,-14]){
        ctx.fillStyle="#17102e";ctx.fillRect(-25,ry,50,6);
        ctx.fillStyle="#ffd76a";ctx.fillRect(-25,ry,50,2);
        ctx.fillStyle="#e8eef7";
        for(const rx of[-18,-6,6,18]){
          ctx.beginPath();ctx.arc(rx,ry+3.8,1.7,0,6.29);ctx.fill();
        }
      }
      // janela do núcleo pressurizado (brilha mais conforme apanha)
      const coreGlow=0.55+0.45*(1-hpFrac)+0.18*Math.sin(t*7+it.x);
      ctx.fillStyle="rgba(12,6,24,0.92)";ctx.strokeStyle="#7df3ff";ctx.lineWidth=2;
      rr(ctx,-13,-43,26,24,7);ctx.fill();ctx.stroke();
      ctx.globalAlpha=clamp(coreGlow,0.35,1);
      ctx.fillStyle=hpFrac<0.35?"#ff3b5c":"#ffb35c";
      ctx.beginPath();ctx.ellipse(0,-31,8.5,9.5,0,0,6.29);ctx.fill();
      ctx.fillStyle="#fff3c4";
      ctx.beginPath();ctx.ellipse(-2,-34,3.4,4.6,-0.3,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
      // triângulo de perigo + chama
      fillPoly(ctx,[[0,-8],[9,5],[-9,5]],"#ffb020",false);
      ctx.fillStyle="#17102e";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.font="900 10px system-ui,sans-serif";ctx.fillText("!",0,1.5);
      // listras de perigo na base
      ctx.save();rr(ctx,-25,-60,50,60,11);ctx.clip();
      for(let i=0;i<6;i++){
        ctx.fillStyle=i%2?"rgba(255,176,32,0.9)":"rgba(10,7,22,0.75)";
        ctx.beginPath();
        ctx.moveTo(-28+i*11,0);ctx.lineTo(-22+i*11,-8);
        ctx.lineTo(-16+i*11,-8);ctx.lineTo(-22+i*11,0);
        ctx.closePath();ctx.fill();
      }
      ctx.restore();
      // dano: rachaduras e vazamento brilhante
      if(it.hp<24){
        ctx.strokeStyle="rgba(8,4,16,0.9)";ctx.lineWidth=2;ctx.lineCap="round";
        ctx.beginPath();ctx.moveTo(-19,-56);ctx.lineTo(-12,-44);
        ctx.lineTo(-18,-34);ctx.stroke();
        if(it.hp<14){
          ctx.beginPath();ctx.moveTo(18,-52);ctx.lineTo(11,-40);
          ctx.lineTo(17,-28);ctx.stroke();
          ctx.strokeStyle="#ff8a2a";ctx.lineWidth=1.6;
          ctx.beginPath();ctx.moveTo(17,-28);ctx.lineTo(15,-18);ctx.stroke();
        }
      }
      ctx.restore();
      if(it.hp<30){
        ctx.fillStyle="rgba(0,0,0,0.62)";rr(ctx,it.x-23,it.y-88,46,7,3.5);ctx.fill();
        ctx.fillStyle=hpFrac>0.35?"#ffb35c":"#ff3b5c";
        rr(ctx,it.x-22,it.y-87,44*hpFrac,5,2.5);ctx.fill();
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
      if(!rectInView(base.x-160,base.y-230,320,260,40))continue;
      const col=base.team===0?"#38c8ff":"#ff5c5c";
      ctx.globalAlpha=0.16+0.08*Math.sin(t*3.4);
      ctx.fillStyle=col;ctx.beginPath();ctx.arc(base.x,base.y-50,150,0,6.29);ctx.fill();
      ctx.globalAlpha=1;ctx.strokeStyle=col;ctx.lineWidth=4;ctx.setLineDash([18,13]);
      ctx.lineDashOffset=-t*46;
      ctx.beginPath();ctx.arc(base.x,base.y-50,150,0,6.29);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=col;ctx.font="900 15px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(base.team===0?"BASE AZUL":"BASE VERMELHA",base.x,base.y-216);
      ctx.fillRect(base.x-4,base.y-200,8,150);
      ctx.beginPath();ctx.moveTo(base.x+4,base.y-200);ctx.lineTo(base.x+58,base.y-184);
      ctx.lineTo(base.x+4,base.y-168);ctx.closePath();ctx.fill();
    }
    const core=state.core;
    const bob=core.carrier?0:Math.sin(t*3)*8;
    if(rectInView(core.x-60,core.y-80,120,140,40)){
    if(perfFx()>=PERF_CFG.shadowCutFx)
      drawGlowCircle(ctx,core.x,core.y+bob,52,"#ffd76a",0.65);
    ctx.save();ctx.translate(core.x,core.y+bob);ctx.rotate(t*1.7);
    ctx.fillStyle="#ffd76a";
    ctx.beginPath();ctx.moveTo(0,-30);ctx.lineTo(21,0);ctx.lineTo(0,30);ctx.lineTo(-21,0);
    ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff7dd";
    ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(11,0);ctx.lineTo(0,17);ctx.lineTo(-11,0);
    ctx.closePath();ctx.fill();
    ctx.restore();
    if(!core.carrier){
      ctx.fillStyle="#ffd76a";ctx.font="900 13px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText("◆ NÚCLEO ◆",core.x,core.y-52+bob);
    }
    }
  }
  if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;
    ctx.globalAlpha=0.13+0.06*Math.sin(t*3.2);
    ctx.fillStyle="#7df3ff";ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,6.29);ctx.fill();
    ctx.globalAlpha=1;ctx.strokeStyle="#7df3ff";ctx.lineWidth=4.4;ctx.setLineDash([22,15]);
    ctx.lineDashOffset=-t*52;
    ctx.beginPath();ctx.arc(z.x,z.y,z.r,0,6.29);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#dff8ff";ctx.font="900 16px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillText("◎ DEFENDA A ÁREA ◎",z.x,z.y-z.r-18);
    ctx.font="800 12.5px system-ui,sans-serif";ctx.fillStyle="#7df3ff";
    ctx.fillText("muda em "+Math.ceil(z.rotateT)+"s",z.x,z.y-z.r+8);
  }
}
// ---------------------------------------------------------------- aura / silhueta
// A aura SÓ aparece nestes momentos (pedido do Gabriel pós-v0.6):
//   1. coletou kit médico  -> verde, animação de regeneração subindo;
//   2. coletou escudo      -> azul, animação de escudo energizando;
//   3. dano absorvido pelo escudo no impacto -> azul reagindo no ponto;
//   4. imunidade de spawn/respawn do humano (item 5) -> laranja,
//      segunda pele seguindo a silhueta enquanto durar (3s ou até atacar).
// Fora disso NENHUM contorno permanente, mesmo com escudo cheio.
// O contorno é desenhado a partir das partes do rig na pose atual
// (segunda pele: acompanha corrida, salto, tronco, agachamento e arma).
function fighterSilhouettePoints(f){return rigOutlinePoints(f);}
// Cache de silhuetas por pose quantizada: a aura de vários lutadores não
// recalcula o contorno a cada frame.
const silhouetteCache=makeLru(320,0);
function silhouetteCacheKey(f){
  const phaseBucket=Math.round(((f.runPhase||0)%(Math.PI*2))/(Math.PI/10));
  const aimBucket=Math.round((f.aim||0)/(Math.PI/18));
  return [characterOf(f),skinOf(f),f.alive?1:0,f.facing,f.weapon,
    f.onGround?1:0,phaseBucket,aimBucket,
    Math.round(clamp(f.vy||0,-900,900)/300),
    Math.round((f.crouchAmt||0)*4),Math.round(clamp(f.landT||0,0,0.2)*20),
    Math.round(clamp(f.flinchT||0,0,0.2)*20),
    Math.round(clamp(f.deadT||0,0,1.2)*10),
    Math.round(Math.sin((state.time+(f.idx||0)*1.37)*2.1)*4)].join("|");
}
function characterOutlinePoints(f){
  const key=silhouetteCacheKey(f);
  const cached=silhouetteCache.get(key);
  if(cached)return cached;
  const pts=rigOutlinePoints(f);
  silhouetteCache.set(key,pts,0);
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
  if(!f||!f.alive)return {heal:false,shield:false,hit:false,spawn:false,any:false};
  const heal=f.auraHealT>0,shield=f.auraShieldT>0,hit=f.auraHitT>0;
  const spawn=isHumanFighter(f)&&f.spawnProtectT>0; // só humano (item 5)
  return {heal,shield,hit,spawn,any:heal||shield||hit||spawn};
}
// Silhueta REAL do personagem: renderiza o rig da pose atual num canvas
// fora da tela e tinge pelo alfa. O contorno desenhado a partir dessa
// mascara segue cada curva (capacete, ombro, braco, arma, pernas, botas)
// como segunda pele — sem poligono suavizado virando oval.
const AURA_BOUNDS={x:-96,y:-104,w:204,h:160}; // cabe a lâmina chunky (76px)
const auraMaskCache=makeLru(96,12*1024*1024);
const contourSpriteCache=makeLru(128,24*1024*1024);
function auraMaskKey(f,color){
  const look=f.look||{};
  // Sem tempo bruto nem idx: a pose já define a silhueta; o que varia
  // com o relógio (respiração/balanço) entra quantizado, então a
  // máscara não expira várias vezes por segundo por lutador.
  // breath/sway FORA da chave (validação 2026-12-29): mudavam todo
  // frame e forçavam re-bake de máscara+contorno de todos os lutadores
  // com aura (drawImage 1152/frame, pior que a v0.9.4). A pose
  // quantizada abaixo já define a silhueta; respiração é subpixel.
  return [color,characterOf(f),skinOf(f),look.gender,look.bodyType,
    look.helmet,look.antenna,look.backpack,look.shoulders,look.gloves,
    look.boots,look.belt,look.emblem,look.pattern,
    look.weaponColor,look.weaponPattern,f.weapon,f.facing,
    f.onGround?1:0,Math.round(((f.runPhase||0)%(Math.PI*2))/(Math.PI/12)),
    Math.round(clamp(Math.abs(f.vx||0),0,360)/90),
    Math.round((f.aim||0)/(Math.PI/24)),Math.round(clamp(f.vy||0,-900,900)/260),
    Math.round((f.crouchAmt||0)*6),Math.round(clamp(f.landT||0,0,0.2)*24),
    Math.round(clamp(f.flinchT||0,0,0.2)*24),Math.round(clamp(f.deadT||0,0,1.2)*12),
    Math.round(clamp((f.recoilT||0)/130,0,1)*4),
    Math.round(clamp(f.takeoffT||0,0,0.2)*20),
    (f.pickupAnimT||0)>0?Math.round(clamp(1-f.pickupAnimT/0.55,0,1)*6):0,
    (f.swapAnimT||0)>0?Math.round(clamp(f.swapAnimT/0.22,0,1)*4):0,
    (f.spawnAnimT||0)>0?Math.round(clamp(f.spawnAnimT/0.4,0,1)*4):0,
    f.jumps===2?1:0,f.turretId?1:0,f.vehicleId?1:0,
    (f.reloadT||0)>0?Math.round(reloadProgress(f)*6):0,
    swordModelFor(f)||"bot",
    (f.meleeT||0)>0?Math.round(clamp(1-f.meleeT/(f.meleeDur||0.46),0,1)*14):0,
    settings.quality==="performance"?"p":"q"].join("|");
}
function fighterMaskCanvas(f,color){
  const key=auraMaskKey(f,color);
  const cached=auraMaskCache.get(key);
  if(cached)return cached;
  if(!_bakeAllowed()){_bakeBlocked();return null;} // zero bake em gameplay
  perfStats.maskBake++;
  const S=settings.quality==="performance"?1.5:1.8;
  const cv=document.createElement("canvas");
  cv.width=Math.ceil(AURA_BOUNDS.w*S);cv.height=Math.ceil(AURA_BOUNDS.h*S);
  const mc=cv.getContext("2d");
  mc.translate(-AURA_BOUNDS.x*S,-AURA_BOUNDS.y*S);mc.scale(S,S);
  const muzzle=f.muzzle,slow=f.slowT,hurt=f.hurtFlash;
  f.muzzle=0;f.slowT=0;f.hurtFlash=0;auraMaskRendering=true;
  try{drawRigFigure(mc,f,fighterRigPose(f));}finally{
    f.muzzle=muzzle;f.slowT=slow;f.hurtFlash=hurt;auraMaskRendering=false;
  }
  mc.setTransform(1,0,0,1,0,0);
  mc.globalCompositeOperation="source-in";
  mc.fillStyle=color;mc.fillRect(0,0,cv.width,cv.height);
  const out={canvas:cv,scale:S};
  auraMaskCache.set(key,out,canvasBytes(cv));
  return out;
}
// Contorno segunda pele PRÉ-COMPOSTO: o anel de cópias deslocadas da
// máscara (antes 10-20 drawImage por camada, até 60/lutador com aura)
// é assado 1x por máscara/cor/raio quantizado e desenhado com UM
// drawImage. O corpo por cima cobre o interior e sobra só a borda que
// acompanha as curvas exatas da pose — mesmo visual, sem círculo.
function contourSprite(f,color,radius,dirs){
  const radiusQ=Math.max(1,Math.round(radius)); // inteiro: pulso não re-assa
  const key=auraMaskKey(f,color)+"|r"+radiusQ+"|d"+dirs;
  let entry=contourSpriteCache.get(key);
  if(entry){perfStats.contourHit++;return entry;}
  if(!_bakeAllowed()){_bakeBlocked();return null;}
  perfStats.contourBake++;
  const m=fighterMaskCanvas(f,color);
  if(!m)return null;
  const pad=radiusQ+2,S=m.scale;
  const w=AURA_BOUNDS.w+pad*2,h=AURA_BOUNDS.h+pad*2;
  const cv=makeCanvas(w*S,h*S),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.scale(S,S);g.translate(pad-AURA_BOUNDS.x,pad-AURA_BOUNDS.y);
  for(let i=0;i<dirs;i++){
    const a=i/dirs*Math.PI*2;
    g.drawImage(m.canvas,
      AURA_BOUNDS.x+Math.cos(a)*radiusQ,AURA_BOUNDS.y+Math.sin(a)*radiusQ,
      AURA_BOUNDS.w,AURA_BOUNDS.h);
  }
  entry={canvas:cv,pad,w,h};
  contourSpriteCache.set(key,entry,canvasBytes(cv));
  return entry;
}
function drawMaskContour(c,f,color,alpha,radius,dirsOpt,spriteEntry){
  if(spriteEntry&&drawSpriteContour(c,spriteEntry,color,alpha,radius,dirsOpt))
    return;
  if(radius<=0.01){ // tintura da silhueta: uma cópia só, sem acumular alfa
    const m=spriteEntry?null:fighterMaskCanvas(f,color);
    if(m){
      c.save();c.globalAlpha*=alpha;
      c.drawImage(m.canvas,AURA_BOUNDS.x,AURA_BOUNDS.y,AURA_BOUNDS.w,AURA_BOUNDS.h);
      c.restore();
    }
    return;
  }
  if(!spriteEntry){
    const dirs=dirsOpt||(settings.quality==="performance"?12:20);
    const spr=contourSprite(f,color,radius,dirs);
    if(spr){
      c.save();
      c.globalAlpha*=alpha;
      c.drawImage(spr.canvas,AURA_BOUNDS.x-spr.pad,AURA_BOUNDS.y-spr.pad,spr.w,spr.h);
      c.restore();return;
    }
  }
  // Sem bake em gameplay e sem contorno assado: silhueta vetorial
  // expandida (segunda pele aproximada) em vez de assar ou sumir.
  try{
    const pts=characterOutlinePoints(f);
    c.save();c.globalAlpha*=alpha;
    c.strokeStyle=color;c.lineWidth=Math.max(1.2,radius*1.7);
    c.lineJoin="round";
    traceSilhouettePath(c,pts,radius);
    c.stroke();c.restore();
  }catch(e){}
}
const _auraAnchors=new Array(9),_auraJoints=new Array(12);
function drawAura(f,poseOpt,spriteEntry){
  const st=auraState(f);
  if(!st.any)return; // sem coleta/impacto: nenhum contorno, mesmo com escudo
  const pose=poseOpt||fighterRigPose(f);
  const layers=[];
  if(st.shield)
    layers.push({kind:"shield",rgb:"56,189,248",alpha:clamp(f.auraShieldT/3.6,0.25,1)});
  if(st.heal)
    layers.push({kind:"heal",rgb:"74,222,128",alpha:clamp(f.auraHealT/3.6,0.25,1)});
  if(st.spawn)
    layers.push({kind:"spawn",rgb:"255,138,42",
      alpha:clamp(f.spawnProtectT/HUMAN_SURVIVAL.spawnImmunity,0.35,1)});
  ctx.save();
  ctx.translate(f.x,f.y);ctx.translate(0,31);
  ctx.scale(FIGHTER_BODY_SCALE,FIGHTER_BODY_SCALE);ctx.translate(0,-31);
  for(const L of layers){
    const pulse=0.5+0.5*Math.sin(state.time*7+f.idx*2.1);
    // halo colado ao corpo + borda viva + fio claro, todos da mascara real
    drawMaskContour(ctx,f,`rgba(${L.rgb},1)`,L.alpha*0.30,3.4+pulse*0.9,null,spriteEntry);
    drawMaskContour(ctx,f,`rgba(${L.rgb},1)`,L.alpha*0.85,2.1,null,spriteEntry);
    drawMaskContour(ctx,f,"rgba(255,255,255,1)",L.alpha*0.38,1.15,null,spriteEntry);
    // sem partículas fora do corpo: só a segunda pele
  }
  // impacto absorvido: contorno azul curto seguindo o corpo, reagindo
  // no ponto atingido (brilho local, sem espinhos e sem oval)
  if(st.hit){
    const t=1-f.auraHitT/0.5;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- sprites de lutador (privado.3)
// O rig vetorial continua sendo a fonte da arte. A pose quantizada é
// assada UMA vez (corpo + contorno escuro), recortada na silhueta real
// no preload e desenhada com 1 drawImage. Escala/LOD são FIXOS por
// qualidade (não mudam com zoom/pinça): zoom nunca pede re-bake.
// Durante a partida o bake é ZERO: pose sem sprite exato usa o stale
// mais próximo da mesma identidade (anel de poses pré-assadas do
// roster) ou, sem stale, o vetor naquele quadro. _alphaBBox/
// getImageData só roda no bake de preload/fora de partida, nunca quente.
const fighterSpriteCache=makeLru(1200,88*1024*1024);
const spriteContourCache=makeLru(260,16*1024*1024);
const spriteTintCache=makeLru(160,10*1024*1024);
let _spriteBakeBudget=4,_spriteBakeDeadline=0,_fighterLod="fixed";
let _fighterBodyOnly=false; // GL: contorno/aura são shader, bake só corpo
const _fighterStale=new Map(); // identidade -> anel de entries (poses)
function fighterLod(){
  _fighterLod=settings.quality==="performance"?"fixed-performance":"fixed";
  return _fighterLod;
}
function _fighterCfg(){
  return settings.quality==="performance"
    ?{run:14,aim:28,crouch:4,scale:1.0}
    :{run:16,aim:32,crouch:4,scale:1.25};
}
function _qBucket(v,steps){return Math.round(clamp(v,0,1)*steps);}
function fighterSpriteSpec(f){
  const lod=fighterLod(),cfg=_fighterCfg();
  const quality=settings.quality==="performance";
  const featureScale=f.featureScale||1;
  if(featureScale>1.15)cfg.scale=Math.min(3.2,cfg.scale*featureScale);
  const runPhase=((f.runPhase||0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
  const q={
    lod,scale:cfg.scale,
    run:Math.round(runPhase/(Math.PI*2)*cfg.run)%cfg.run,
    aim:Math.round((f.aim||0)/(Math.PI*2)*cfg.aim),
    aimPitch:Math.round(clamp(f.aimPitch||0,-1.2,1.2)/0.3),
    vx:Math.round(clamp(f.vx||0,-420,420)/105),
    vy:Math.round(clamp(f.vy||0,-950,950)/300),
    crouch:_qBucket(f.crouchAmt||0,cfg.crouch),
    land:_qBucket(clamp((f.landT||0)/0.18,0,1),2),
    flinch:_qBucket(clamp((f.flinchT||0)/0.18,0,1),2),
    takeoff:_qBucket(clamp((f.takeoffT||0)/0.2,0,1),2),
    recoil:_qBucket(clamp((f.recoilT||0)/130,0,1),2),
    dead:_qBucket(clamp((f.deadT||0)/1.15,0,1),8),
    pickup:(f.pickupAnimT||0)>0?_qBucket(1-f.pickupAnimT/0.55,4):-1,
    swap:(f.swapAnimT||0)>0?_qBucket(clamp(f.swapAnimT/0.22,0,1),4):-1,
    spawn:(f.spawnAnimT||0)>0?_qBucket(1-clamp(f.spawnAnimT/0.4,0,1),4):-1,
    reload:(f.reloadT||0)>0?_qBucket(reloadProgress(f),6):-1,
    melee:(f.meleeT||0)>0?_qBucket(1-f.meleeT/(f.meleeDur||0.46),12):-1,
    breath:0, // respiração é subpixel: fora da chave (não multiplica poses)
  };
  q.identity=[lod,quality?"p":"q",lookKey(f.look),characterOf(f),skinOf(f),
    f.weapon,f.facing||1,f.alive?1:0,f.onGround?1:0,f.jumps===2?1:0,
    f.turretId?1:0,f.vehicleId?1:0,swordModelFor(f)||"bot",
    Math.round(featureScale*10)].join("|");
  q.key=q.identity+"|"+(f.hurtDir||0)+"|"+(f.deathDir||0)+"|"+
    [q.run,q.aim,q.aimPitch,q.vx,q.vy,q.crouch,q.land,q.flinch,q.takeoff,
     q.recoil,q.dead,q.pickup,q.swap,q.spawn,q.reload,q.melee].join("|");
  q.cfg=cfg;
  return q;
}
function _applySpriteSpec(f,q){
  const cfg=q.cfg,saved={};
  const fields=["runPhase","aim","aimPitch","vx","vy","crouchAmt","landT",
    "flinchT","takeoffT","recoilT","deadT","pickupAnimT","swapAnimT",
    "spawnAnimT","reloadT","muzzle","slowT","hurtFlash","invisibleT"];
  for(const k of fields)saved[k]=f[k];
  saved.time=state.time;
  f.runPhase=q.run/cfg.run*Math.PI*2;
  f.aim=q.aim/cfg.aim*Math.PI*2;
  f.aimPitch=q.aimPitch*0.3;
  f.vx=q.vx*105;
  f.vy=q.vy*300;
  f.crouchAmt=q.crouch/cfg.crouch;
  f.landT=q.land/2*0.18;f.flinchT=q.flinch/2*0.18;
  f.takeoffT=q.takeoff/2*0.2;f.recoilT=q.recoil/2*130;
  f.deadT=q.dead/8*1.15;
  f.pickupAnimT=q.pickup<0?0:(1-q.pickup/4)*0.55;
  f.swapAnimT=q.swap<0?0:q.swap/4*0.22;
  f.spawnAnimT=q.spawn<0?0:(1-q.spawn/4)*0.4;
  if(q.reload>=0&&f.reloadDur)f.reloadT=(1-q.reload/6)*f.reloadDur;
  else if(q.reload<0)f.reloadT=0;
  saved.meleeT=f.meleeT;
  if(q.melee>=0)f.meleeT=(1-q.melee/12)*(f.meleeDur||0.46);
  f.muzzle=0;f.slowT=0;f.hurtFlash=0;f.invisibleT=0;
  state.time=(q.breath+0.5)/4*(Math.PI*2/2.1)-(f.idx||0)*1.37;
  return ()=>{for(const k of fields)f[k]=saved[k];f.meleeT=saved.meleeT;state.time=saved.time;};
}
// SÓ no bake (preload/fora de partida): nunca no caminho quente.
function _alphaBBox(cv){
  try{
    const g=cv.getContext("2d");
    const img=g.getImageData(0,0,cv.width,cv.height);
    if(!img||!img.data)return null;
    const d=img.data,w=cv.width,h=cv.height;
    let x0=w,y0=h,x1=-1,y1=-1;
    for(let y=0;y<h;y++){
      let row=y*w*4+3;
      for(let x=0;x<w;x++,row+=4){
        if(d[row]>8){
          if(x<x0)x0=x;if(x>x1)x1=x;
          if(y<y0)y0=y;if(y>y1)y1=y;
        }
      }
    }
    if(x1<0)return null;
    return {x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
  }catch(e){return null;}
}
function _cropCanvas(src,box){
  const cv=makeCanvas(box.w,box.h),g=cv.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.drawImage(src,box.x,box.y,box.w,box.h,0,0,box.w,box.h);
  return cv;
}
function _tintCanvas(src,color){
  const cv=makeCanvas(src.width,src.height),g=cv.getContext("2d");
  g.drawImage(src,0,0);
  g.globalCompositeOperation="source-in";
  g.fillStyle=color;g.fillRect(0,0,cv.width,cv.height);
  return cv;
}
function _rememberFighterStale(entry){
  if(!entry||!entry.identity)return;
  let ring=_fighterStale.get(entry.identity);
  if(!ring){
    if(_fighterStale.size>512)_fighterStale.clear();
    ring=[];_fighterStale.set(entry.identity,ring);
  }
  if(ring.indexOf(entry)>=0)return;
  ring.push(entry);
  if(ring.length>56)ring.shift();
}
function _nearestFighterStale(q){
  const ring=_fighterStale.get(q.identity);
  if(!ring||!ring.length)return null;
  const cfg=q.cfg;let best=null,bestD=1e9;
  for(let i=0;i<ring.length;i++){
    const e=ring[i],b=e.q;if(!b)continue;
    let dr=Math.abs(b.run-q.run);dr=Math.min(dr,cfg.run-dr);
    let da=Math.abs(b.aim-q.aim);da=Math.min(da,cfg.aim-da);
    const d=dr*1.6+da*2.2+Math.abs(b.aimPitch-q.aimPitch)*1.2+
      Math.abs(b.crouch-q.crouch)*2+Math.abs(b.vx-q.vx)*0.5+
      Math.abs(b.vy-q.vy)*0.8+Math.abs(b.melee-q.melee)*0.7+
      Math.abs(b.reload-q.reload)*0.5+Math.abs(b.dead-q.dead)*1.5+
      Math.abs(b.land-q.land)+Math.abs(b.flinch-q.flinch);
    if(d<bestD){bestD=d;best=e;}
  }
  return best;
}
function bakeFighterSprite(f,q){
  const S=q.scale,b=AURA_BOUNDS;
  const big=makeCanvas(b.w*S,b.h*S),g=big.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.translate(-b.x*S,-b.y*S);g.scale(S,S);
  const restore=_applySpriteSpec(f,q);
  let pose;
  spriteBaking=true;auraMaskRendering=true;
  try{
    pose=fighterRigPose(f);
    drawRigFigure(g,f,pose);
  }finally{
    spriteBaking=false;auraMaskRendering=false;restore();
  }
  // Recorte na silhueta real (só aqui, no preload): quad menor =
  // menos memória/upload que os bounds fixos da privado.2.
  let body=big,bodyX=b.x,bodyY=b.y,bodyW=b.w,bodyH=b.h;
  const box=_alphaBBox(big);
  if(box&&box.w>4&&box.h>4){
    body=_cropCanvas(big,box);
    bodyX=b.x+box.x/S;bodyY=b.y+box.y/S;bodyW=box.w/S;bodyH=box.h/S;
  }
  if(_fighterBodyOnly){
    const entry={key:q.key,identity:q.identity,q,canvas:body,body,pose,scale:S,
      x:bodyX,y:bodyY,w:bodyW,h:bodyH,
      bodyX,bodyY,bodyW,bodyH,_pinnedUntil:perfStats.frames+2};
    fighterSpriteCache.set(q.key,entry,canvasBytes(body));
    _rememberFighterStale(entry);
    perfStats.spriteBake++;
    return entry;
  }
  // contorno escuro assado junto: tintura do corpo deslocada (10 direções)
  const dark=_tintCanvas(body,"rgba(4,2,14,1)");
  const r=1.9,cpad=Math.ceil((r+1)*S);
  const cv=makeCanvas(body.width+cpad*2,body.height+cpad*2),cg=cv.getContext("2d");
  cg.imageSmoothingEnabled=true;
  cg.globalAlpha=0.62;
  for(let i=0;i<10;i++){
    const a=i/10*Math.PI*2;
    cg.drawImage(dark,cpad+Math.cos(a)*r*S,cpad+Math.sin(a)*r*S);
  }
  cg.globalAlpha=1;
  cg.drawImage(body,cpad,cpad);
  const entry={key:q.key,identity:q.identity,q,canvas:cv,body,pose,scale:S,
    x:bodyX-cpad/S,y:bodyY-cpad/S,w:cv.width/S,h:cv.height/S,
    bodyX,bodyY,bodyW,bodyH,_pinnedUntil:perfStats.frames+2};
  fighterSpriteCache.set(q.key,entry,canvasBytes(cv)+canvasBytes(body));
  _rememberFighterStale(entry);
  perfStats.spriteBake++;
  return entry;
}
function fighterSprite(f){
  const q=fighterSpriteSpec(f);
  const hit=fighterSpriteCache.get(q.key);
  if(hit){
    hit._pinnedUntil=perfStats.frames+2;perfStats.spriteHit++;
    if(!hit.identity){hit.identity=q.identity;hit.q=q;}
    _rememberFighterStale(hit);
    return hit;
  }
  if(!_bakeAllowed()||_spriteBakeBudget<=0){
    // Zero bake em gameplay: stale mais próximo da mesma identidade
    // (pose pré-assada) ou vetor (null) se nem stale existe.
    const stale=_nearestFighterStale(q);
    if(stale){
      stale._pinnedUntil=perfStats.frames+2;
      perfStats.spriteStale++;perfStats.bakeBlocked++;
      return stale;
    }
    perfStats.spriteFallback++;perfStats.bakeBlocked++;
    return null;
  }
  _spriteBakeBudget--;
  return bakeFighterSprite(f,q);
}
// Helper claro p/ a cena GL pré-assar o roster antes de liberar o
// combate: síncrono, com teto de bakes/tempo, restaura o lutador e
// devolve {baked,hits,count,entries} — entries são os sprites
// (canvas/body/x/y/w/h/bodyX/bodyY/bodyW/bodyH/key) p/ upload GL.
// Poses: corrida (2 sentidos), mira varrida, ar/pulo duplo, agachar,
// morte, espada/recarga do jogador e núcleo de cada arma relevante.
function preloadFighterSprites(opts){
  const o=opts||{};
  const maxBakes=o.maxBakes!=null?o.maxBakes:540;
  const maxMs=o.maxMs!=null?o.maxMs:2600;
  const roster=(o.fighters||state.fighters||[]).slice()
    .sort((a,b)=>(b.isPlayer?1:0)-(a.isPlayer?1:0));
  const entries=[],seen=new Set();
  const bake0=perfStats.spriteBake,hit0=perfStats.spriteHit;
  const prevWarm=_warmupBake,prevPre=_preloadBake,prevBudget=_spriteBakeBudget;
  const t0=(typeof performance!=="undefined")?performance.now():0;
  _warmupBake=true;_preloadBake=true;_spriteBakeBudget=maxBakes;
  if(o.fresh!==false)_fighterStale.clear();
  const FIELDS=["weapon","facing","alive","onGround","jumps","runPhase",
    "aim","aimPitch","vx","vy","crouchAmt","landT","flinchT","takeoffT",
    "recoilT","deadT","pickupAnimT","swapAnimT","spawnAnimT","reloadT",
    "reloadDur","meleeT","meleeDur","muzzle","hurtFlash","slowT",
    "invisibleT","hurtDir","deathDir"];
  let stopped=false;
  const collect=f=>{
    if(stopped)return;
    if(maxMs&&typeof performance!=="undefined"&&
       performance.now()-t0>maxMs){stopped=true;return;}
    const e=fighterSprite(f);
    if(e&&!seen.has(e.key)){seen.add(e.key);entries.push(e);}
  };
  try{
    for(const f of roster){
      if(stopped)break;
      const saved={};for(const k of FIELDS)saved[k]=f[k];
      const baseWeapon=f.weapon||"pistol";
      const pose=props=>{
        Object.assign(f,{alive:true,onGround:true,jumps:0,runPhase:0,
          vx:0,vy:0,crouchAmt:0,landT:0,flinchT:0,takeoffT:0,recoilT:0,
          deadT:0,pickupAnimT:0,swapAnimT:0,spawnAnimT:0,reloadT:0,
          meleeT:0,muzzle:0,hurtFlash:0,slowT:0,invisibleT:0,
          weapon:baseWeapon},props);
        collect(f);
      };
      const cfg=_fighterCfg();
      for(const dir of [1,-1]){
        const aimH=dir>0?0:Math.PI;
        // corrida: fases pares do ciclo (ímpares caem no stale vizinho)
        for(let i=0;i<cfg.run;i+=2)
          pose({facing:dir,aim:aimH,aimPitch:0,vx:dir*300,
            runPhase:i/cfg.run*Math.PI*2});
        // mira varrida parado + agachado (jogador: varredura fina)
        const sweeps=f.isPlayer?[-1.2,-0.6,0,0.6,1.2]:[-0.9,0,0.9];
        for(const ap of sweeps)
          pose({facing:dir,aim:aimH+ap*(dir>0?1:-1),aimPitch:ap});
        pose({facing:dir,aim:aimH,aimPitch:0,crouchAmt:1});
        if(f.isPlayer)
          pose({facing:dir,aim:aimH,aimPitch:0,crouchAmt:0.55});
        // ar: subindo/caindo + pulo duplo
        for(const vy of [-700,700])
          pose({facing:dir,aim:aimH,aimPitch:0,onGround:false,
            vx:dir*220,vy,runPhase:Math.PI/2});
        pose({facing:dir,aim:aimH,aimPitch:0,onGround:false,jumps:2,
          vx:dir*220,vy:-700,runPhase:Math.PI/2});
        // morte tombando
        for(const dt of (f.isPlayer?[0,0.3,0.65,1.05]:[0,0.65]))
          pose({facing:dir,aim:aimH,aimPitch:0,alive:false,deadT:dt});
        if(f.isPlayer){
          for(let i=0;i<=6;i++)
            pose({facing:dir,aim:aimH,aimPitch:0,
              meleeT:(1-i/6)*(f.meleeDur||0.46)});
          for(let i=0;i<=4;i++)
            pose({facing:dir,aim:aimH,aimPitch:0,
              reloadDur:1000,reloadT:(1-i/4)*1000});
        }else{
          pose({facing:dir,aim:aimH,aimPitch:0,
            meleeT:0.5*(f.meleeDur||0.46)});
          pose({facing:dir,aim:aimH,aimPitch:0,
            reloadDur:1000,reloadT:500});
        }
      }
      // núcleo das outras armas: jogador todas, bots as preferidas
      const pref=f.isPlayer?WEAPON_ORDER
        :((f.personality&&f.personality.weaponPref)||["rifle","smg"]);
      for(const wid of pref){
        if(wid===baseWeapon)continue;
        for(const dir of [1,-1]){
          const aimH=dir>0?0:Math.PI;
          pose({weapon:wid,facing:dir,aim:aimH,aimPitch:0});
          if(f.isPlayer)
            pose({weapon:wid,facing:dir,aim:aimH,aimPitch:0,
              vx:dir*300,runPhase:Math.PI/2});
        }
      }
      for(const k of FIELDS)f[k]=saved[k];
    }
  }finally{
    _warmupBake=prevWarm;_preloadBake=prevPre;_spriteBakeBudget=prevBudget;
  }
  const baked=perfStats.spriteBake-bake0,hits=perfStats.spriteHit-hit0;
  perfStats.preloadBakes+=baked;perfStats.preloadHits+=hits;
  return {baked,hits,count:entries.length,entries,stopped};
}
// Equipamentos/rótulos do roster pré-assados (armas de cada look +
// nomes): miss em gameplay cai p/ vetor/texto, nunca assa.
function preloadEquipmentSprites(){
  const prevWarm=_warmupBake,prevPre=_preloadBake;
  _warmupBake=true;_preloadBake=true;
  let guns=0,labels=0;
  try{
    const scratch=makeCanvas(8,8),g=scratch.getContext("2d");
    const looks=[];
    for(const f of state.fighters){
      if(f.look&&looks.indexOf(f.look)<0)looks.push(f.look);
      if(f.name&&!f.isPlayer){
        fighterLabelSprite(f.name,false);
        fighterLabelSprite(f.name+" · ALIADO",true);
        labels+=2;
      }
    }
    for(const look of looks)
      for(const wid of WEAPON_ORDER){drawGunShape(g,wid,1,look);guns++;}
    if(player&&player.look)drawCharacterPortrait(g,player.look,0,0,15);
    minimapPlatformSprite(176,176*WORLD.h/WORLD.w);
  }catch(e){}
  _warmupBake=prevWarm;_preloadBake=prevPre;
  return {guns,labels};
}
function spriteTint(entry,color){
  const key=entry.key+"|tint|"+color;
  let tint=spriteTintCache.get(key);
  if(tint)return tint;
  if(!_bakeAllowed()){_bakeBlocked();return null;}
  tint={canvas:_tintCanvas(entry.body,color)};
  spriteTintCache.set(key,tint,canvasBytes(tint.canvas));
  return tint;
}
function drawSpriteContour(c,entry,color,alpha,radius,dirsOpt){
  if(radius<=0.01){
    const tint=spriteTint(entry,color);
    if(!tint)return false;
    c.save();c.globalAlpha*=alpha;
    c.drawImage(tint.canvas,entry.bodyX,entry.bodyY,entry.bodyW,entry.bodyH);
    c.restore();return true;
  }
  const radiusQ=Math.max(1,Math.round(radius));
  const dirs=dirsOpt||(settings.quality==="performance"?12:16);
  const key=entry.key+"|contour|"+color+"|"+radiusQ+"|"+dirs;
  let spr=spriteContourCache.get(key);
  if(!spr){
    if(!_bakeAllowed()){
      // stale de contorno: mesmo sprite/cor, raio vizinho já assado
      for(const altR of [radiusQ-1,radiusQ+1,radiusQ-2,radiusQ+2]){
        if(altR<1)continue;
        spr=spriteContourCache.get(
          entry.key+"|contour|"+color+"|"+altR+"|"+dirs);
        if(spr)break;
      }
      if(!spr){_bakeBlocked();return false;}
    }else{
      const tint=spriteTint(entry,color);
      if(!tint)return false;
      const S=entry.scale;
      const pad=Math.ceil((radiusQ+1.5)*S);
      const cv=makeCanvas(entry.body.width+pad*2,entry.body.height+pad*2);
      const g=cv.getContext("2d");
      g.imageSmoothingEnabled=true;
      for(let i=0;i<dirs;i++){
        const a=i/dirs*Math.PI*2;
        g.drawImage(tint.canvas,pad+Math.cos(a)*radiusQ*S,pad+Math.sin(a)*radiusQ*S);
      }
      spr={canvas:cv,x:entry.bodyX-pad/S,y:entry.bodyY-pad/S,
        w:cv.width/S,h:cv.height/S};
      spriteContourCache.set(key,spr,canvasBytes(cv));
      perfStats.contourBake++;
    }
  }else perfStats.contourHit++;
  c.save();c.globalAlpha*=alpha;
  c.drawImage(spr.canvas,spr.x,spr.y,spr.w,spr.h);
  c.restore();return true;
}
function fighterSpriteStats(){
  return {sprites:fighterSpriteCache.size,spriteBytes:fighterSpriteCache.bytes,
    contours:spriteContourCache.size,contourBytes:spriteContourCache.bytes,
    tints:spriteTintCache.size,lod:_fighterLod,
    staleIdentities:_fighterStale.size};
}

function drawPlatforms(pass){
  const stat=pass!=="anim",anim=pass!=="static";
  // legibilidade: corpo sólido/escuro + borda superior CLARA (quase
  // branca, tingida do acento) — o topo pisável lê de relance em
  // qualquer mapa; neon vivo não mora mais na plataforma
  const rt=readabilityFor(currentMap);
  const pView=viewRect(120);
  for(const p of PLATFORMS){
    if(p.x+p.w<pView.l||p.x>pView.r||p.y+p.h+110<pView.t||p.y-40>pView.b)continue;
    if(!stat){
      // só as luzinhas inferiores piscando
      for(let x=p.x+30,i=0;x<p.x+p.w-20;x+=92,i++){
        if(x<pView.l-40||x>pView.r+40)continue;
        const on=0.16+0.26*Math.abs(Math.sin(state.time*2.4+i*0.9+p.x*0.01));
        ctx.fillStyle="rgba(255,150,70,"+on+")";
        rr(ctx,x,p.y+p.h-7,26,3,1.5);ctx.fill();
      }
      continue;
    }
    ctx.fillStyle="rgba(2,1,10,0.62)";
    rr(ctx,p.x+6,p.y+p.h,p.w-12,15,8);ctx.fill();
    if(!p.ground){
      // treliça/suportes e tubulação sob a plataforma
      ctx.strokeStyle="rgba(64,52,120,0.55)";ctx.lineWidth=5;ctx.lineCap="round";
      ctx.beginPath();
      ctx.moveTo(p.x+36,p.y+p.h);ctx.lineTo(p.x+14,p.y+p.h+58);
      ctx.moveTo(p.x+p.w-36,p.y+p.h);ctx.lineTo(p.x+p.w-14,p.y+p.h+58);
      ctx.moveTo(p.x+14,p.y+p.h+58);ctx.lineTo(p.x+p.w-14,p.y+p.h+58);
      ctx.stroke();
      ctx.strokeStyle="rgba(48,38,96,0.45)";ctx.lineWidth=3;
      ctx.beginPath();
      for(let x=p.x+60;x<p.x+p.w-50;x+=86){
        ctx.moveTo(x,p.y+p.h+4);ctx.lineTo(x+34,p.y+p.h+52);
        ctx.moveTo(x+34,p.y+p.h+4);ctx.lineTo(x,p.y+p.h+52);
      }
      ctx.stroke();
      ctx.strokeStyle="rgba(140,200,220,0.20)";ctx.lineWidth=3.4;
      ctx.beginPath();ctx.moveTo(p.x+22,p.y+p.h+9);ctx.lineTo(p.x+p.w-22,p.y+p.h+9);ctx.stroke();
    }
    ctx.fillStyle=linGrad(ctx,0,p.y,0,p.y+p.h,0,rt.plat[0],0.3,rt.plat[1],1,rt.plat[2]);
    rr(ctx,p.x,p.y,p.w,p.h,7);ctx.fill();
    // contorno escuro forte + borda superior clara e grossa
    ctx.strokeStyle="rgba(3,2,12,0.85)";ctx.lineWidth=2.4;
    rr(ctx,p.x+1,p.y+1,p.w-2,p.h-2,7);ctx.stroke();
    ctx.fillStyle=rt.edge;ctx.fillRect(p.x+3,p.y,p.w-6,5);
    ctx.fillStyle="rgba(255,255,255,0.92)";ctx.fillRect(p.x+3,p.y,p.w-6,2);
    ctx.fillStyle="rgba(0,0,0,0.35)";ctx.fillRect(p.x+3,p.y+5,p.w-6,2);
    // costuras de painel + rebites
    ctx.fillStyle="rgba(8,4,28,0.42)";
    for(let x=p.x+64;x<p.x+p.w-30;x+=86)ctx.fillRect(x,p.y+6,2.4,p.h-11);
    ctx.fillStyle="rgba(200,218,240,0.38)";
    for(let x=p.x+14;x<p.x+p.w-8;x+=43){ctx.beginPath();ctx.arc(x,p.y+p.h/2+2,2.2,0,6.29);ctx.fill();}
    // luzinhas inferiores discretas (identidade laranja, sem neon)
    for(let x=p.x+30,i=0;anim&&x<p.x+p.w-20;x+=92,i++){
      const on=0.16+0.26*Math.abs(Math.sin(state.time*2.4+i*0.9+p.x*0.01));
      ctx.fillStyle=`rgba(255,150,70,${on})`;
      rr(ctx,x,p.y+p.h-7,26,3,1.5);ctx.fill();
    }
    if(p.ground){
      ctx.fillStyle="rgba(170,220,240,0.14)";ctx.fillRect(p.x,p.y+11,p.w,2);
      ctx.fillStyle="rgba(255,255,255,0.07)";
      for(let x=p.x+90;x<p.x+p.w-90;x+=210)ctx.fillRect(x,p.y+16,120,3);
      for(const x of [p.x+24,p.x+p.w-24]){
        if(x<pView.l-20||x>pView.r+20)continue;
        ctx.fillStyle=linGrad(ctx,0,p.y-210,0,p.y,0,"rgba(160,220,240,0)",1,"rgba(160,220,240,0.30)");
        ctx.fillRect(x-3,p.y-210,6,210);
      }
    }
  }
}
function drawForeground(){
  // silhuetas translúcidas nos cantos (parallax de primeiro plano, sem esconder o jogo)
  ctx.save();
  ctx.fillStyle="rgba(8,4,24,0.18)";
  const off=(state.cam.x*0.22)%180;
  for(let i=-1;i<3;i++){
    const x=i*520-off;
    ctx.fillRect(x,VH-54,150,54);
    ctx.fillRect(x+118,VH-92,16,92);
    ctx.beginPath();ctx.arc(x+126,VH-96,5,0,6.29);ctx.fill();
  }
  ctx.fillStyle="rgba(160,220,240,0.10)";
  for(let i=0;i<14;i++){
    const x=(i*173-state.cam.x*0.3%(VW+60)+VW+60)%(VW+60)-30;
    const y=VH-18-((i*37)%44)+Math.sin(state.time*1.8+i)*3;
    ctx.beginPath();ctx.arc(x,y,1.7,0,6.29);ctx.fill();
  }
  ctx.restore();
}
// Rótulos do mundo menores e ÚNICOS por frame: o mesmo texto (ex.:
// "CURA +45", nome de arma repetida) só aparece uma vez na tela; os
// outros itens continuam com ícone/anel neon, sem poluir a leitura.
function worldLabelOnce(label){
  if(!state._labelsSeen)state._labelsSeen=new Set();
  if(state._labelsSeen.has(label))return false;
  state._labelsSeen.add(label);return true;
}
function drawPickupPedestal(x,y,color){
  // Pedestal 2D levemente saltado do chão, sem sombra/círculo 3D e
  // sem colisão: é só desenho, o personagem passa por cima livre.
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle="#17112e";
  ctx.beginPath();
  ctx.moveTo(-46,34);ctx.lineTo(46,34);ctx.lineTo(38,46);ctx.lineTo(-38,46);
  ctx.closePath();ctx.fill();
  ctx.fillStyle="#2b2052";rr(ctx,-50,24,100,10,5);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=2.2;rr(ctx,-50,24,100,10,5);ctx.stroke();
  ctx.fillStyle=color;ctx.globalAlpha=0.85;
  ctx.fillRect(-34,28.5,68,2.2);
  ctx.globalAlpha=1;
  ctx.fillStyle="#120c28";ctx.fillRect(-30,38,60,5);
  ctx.restore();
}
function drawPickup(p){
  if(!p.active)return;
  if(p.kind==="buff"&&window.SaltoFeatures&&SaltoFeatures.drawBuffPickup){SaltoFeatures.drawBuffPickup(p);return;}
  const y=p.y;
  const color=p.kind==="health"?"#51ff8a":p.kind==="shield"?"#7df3ff":"#ffd76a";
  drawPickupPedestal(p.x,p.y,color);
  ctx.save();ctx.translate(p.x,y);
  if(p.kind==="health"){
    // kit médico 2D chapado, sem topo/lateral 3D
    ctx.fillStyle="#ffffff";rr(ctx,-29,-27,58,52,8);ctx.fill();
    ctx.strokeStyle="#9fb2cc";ctx.lineWidth=2.4;rr(ctx,-29,-27,58,52,8);ctx.stroke();
    ctx.fillStyle="#e8323e";ctx.fillRect(-6,-18,12,34);ctx.fillRect(-17,-7,34,12);
    ctx.fillStyle="#51ff8a";ctx.fillRect(-24,19,48,3);
  }else if(p.kind==="shield"){
    // escudo 2D chapado, uma camada só
    ctx.beginPath();
    ctx.moveTo(0,-32);ctx.lineTo(25,-21);ctx.lineTo(25,4);
    ctx.quadraticCurveTo(25,24,0,33);
    ctx.quadraticCurveTo(-25,24,-25,4);
    ctx.lineTo(-25,-21);ctx.closePath();
    ctx.fillStyle="#38c8ff";ctx.fill();
    ctx.strokeStyle="#dff6ff";ctx.lineWidth=2.6;ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0,-18);ctx.lineTo(13,-12);ctx.lineTo(13,3);
    ctx.quadraticCurveTo(13,15,0,20);
    ctx.quadraticCurveTo(-13,15,-13,3);
    ctx.lineTo(-13,-12);ctx.closePath();
    ctx.fillStyle="#e8fbff";ctx.fill();
  }else{
    const vis=weaponVisual(p.weapon);
    ctx.translate(-(vis.x0+vis.x1)/2*vis.pickup,-4-(vis.y0+vis.y1)/2*vis.pickup);
    drawGunShape(ctx,p.weapon,vis.pickup,settings.custom);
  }
  ctx.restore();
  const label=p.kind==="health"?"CURA +45":p.kind==="shield"?"ESCUDO +75":WEAPONS[p.weapon].name.toUpperCase()+((window.SaltoFeatures&&SaltoFeatures.raritySuffix)?SaltoFeatures.raritySuffix(p.rarity):"");
  if(!worldLabelOnce(label))return;
  ctx.font="800 11px system-ui,sans-serif";ctx.textAlign="center";
  const tw=measureTextCached(ctx,label)+14;
  ctx.fillStyle="rgba(6,3,18,0.72)";rr(ctx,p.x-tw/2,y+50,tw,17,8);ctx.fill();
  ctx.strokeStyle=color;ctx.lineWidth=1.2;rr(ctx,p.x-tw/2,y+50,tw,17,8);ctx.stroke();
  ctx.fillStyle="#fff";ctx.fillText(label,p.x,y+62);
}
// Desenho de cada arma (mao, chao, card e HUD): design proprio e
// reconhecivel por silhueta/cor/detalhe (v0.8.1 — antes pareciam todas
// iguais na mao). Origem = empunhadura, cano para +x, ponta em
// WEAPON_MUZZLE_X[id]. A skin muda cor de destaque/padrao sem apagar a
// identidade de cada arma.
const GUN_BODY={
  pistol:{body:"#d7e1f2",dark:"#39415a",mid:"#8fa3c4"},
  smg:{body:"#159a8c",dark:"#0b4f4a",mid:"#52d6c2"},
  rifle:{body:"#2477c9",dark:"#123d6e",mid:"#63b7ff"},
  shotgun:{body:"#7a4a22",dark:"#2c1e12",mid:"#c07a35"},
  sniper:{body:"#159a68",dark:"#0b4a34",mid:"#63ffc0"},
  heavy:{body:"#d8a928",dark:"#5c4308",mid:"#ffd76a"},
  grenade:{body:"#58a832",dark:"#2c5c16",mid:"#9dff57"},
  rocket:{body:"#e06a28",dark:"#6e2f10",mid:"#ffab63"},
  energy:{body:"#a832c9",dark:"#4a1e5c",mid:"#ff6ee7"},
  rail:{body:"#1e7fae",dark:"#103d5c",mid:"#54e9ff"},
  plasma:{body:"#7a54d8",dark:"#35245f",mid:"#c792ff"},
  cryo:{body:"#76bfd4",dark:"#2a5c6e",mid:"#dff8ff"},
};
function drawGunShapeVector(c,id,scale,skin){
  const w=WEAPONS[id],pal=GUN_BODY[id]||GUN_BODY.rifle;
  c.save();c.scale(scale||1,(scale||1)*0.94);
  const sk=skin?sanitizeCustom(skin):null;
  const carbono=sk&&sk.weaponPattern==="carbono";
  const dark=carbono?"#17171f":pal.dark,body=carbono?"#2b2b36":pal.body;
  const mid=carbono?"#454552":pal.mid,light="#e8eefc";
  const acc=sk?sk.weaponColor:w.color;
  c.lineCap="round";c.lineJoin="round";
  const rect=(x,y,ww,hh,col,r)=>{c.fillStyle=col;rr(c,x,y,ww,hh,r==null?2.2:r);c.fill();
    c.strokeStyle="rgba(5,3,16,0.88)";c.lineWidth=1.35;rr(c,x,y,ww,hh,r==null?2.2:r);c.stroke();};
  const poly=(pts,col)=>{c.fillStyle=col;c.beginPath();
    pts.forEach((q,i)=>i===0?c.moveTo(q[0],q[1]):c.lineTo(q[0],q[1]));
    c.closePath();c.fill();c.strokeStyle="rgba(5,3,16,0.88)";c.lineWidth=1.35;c.stroke();};
  const circ=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,6.29);c.fill();
    c.strokeStyle="rgba(5,3,16,0.88)";c.lineWidth=1.25;c.stroke();};
  const line=(x1,y1,x2,y2,col,lw)=>{c.strokeStyle=col;c.lineWidth=lw||2;
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
  const grip=(x,col)=>poly([[x,3],[x+7,3],[x+5.4,16],[x-1.6,16]],col||dark);
  const mag=(x,col,curve)=>{ // carregador sob a mao da frente/recarga
    if(curve)poly([[x,3],[x+7,3],[x+10,15],[x+3.4,17],[x+0.6,8]],col||dark);
    else poly([[x,3],[x+7.4,3],[x+6.2,16.5],[x-0.8,16.5]],col||dark);};
  const stock=(x,col)=>poly([[x,-4.6],[x+11,-3.4],[x+11,4.6],[x,7.6],[x-2.6,3]],col||dark);
  const sight=(x,col)=>{rect(x,-9.5,3.4,5,col||dark,1);circ(x+1.7,-8.2,1.15,acc);};
  const scope=(x,len)=>{rect(x,-11.5,len,6,dark,3);
    circ(x+len-2.4,-8.5,2.5,"#9be9ff");circ(x+len-1.8,-9.1,0.9,"#fff");
    rect(x+2,-6,3,3.4,mid,1);rect(x+len-6,-6,3,3.4,mid,1);};

  if(id==="pistol"){
    // pistola compacta: slide prateado, cano curto, cabo inclinado
    grip(-5,"#7a4b16");rect(-11,-8,29,10.5,body,2.6);rect(-11,-8,29,4,mid,2);
    rect(15,-5.4,7,6.4,dark,1.8);rect(19.5,-4.2,2.6,3.8,"#11141c",1);
    sight(11);rect(-11,-8.6,4.5,3.4,dark,1.2);
    c.fillStyle=acc;c.fillRect(-7,-2.6,16,3.2);
    line(-1,4.5,4.5,4.5,light,1.5); // guarda-mato
    for(let i=0;i<3;i++)line(-7+i*2.6,-5.6,-7+i*2.6,-1.4,dark,1.1);
  }else if(id==="smg"){
    // submetralhadora: supressor cilindrico, carregador curvo, coronha dobravel
    line(-23,-5,-12,-5,light,2.6);line(-23,5,-12,5,light,2.6);line(-23,-5,-23,5,light,2.6);grip(-7);poly([[0,3],[8,3],[13,19],[5,20],[1,10]],dark);
    rect(-13,-7,30,12,body,3);rect(15,-5.4,19,9,dark,4); // supressor
    for(let i=0;i<4;i++)line(19+i*3.6,-4.4,19+i*3.6,2.8,mid,1.5);
    rect(-9,-10,17,4,mid,1.6);sight(4);
    c.fillStyle=acc;c.fillRect(-11,-1.8,20,2.4);
    circ(-8,0.5,2.1,acc);
  }else if(id==="rifle"){
    // rifle angular azul: cano longo, mira optica, carregador reto
    stock(-24);grip(-9);mag(-0.5);
    poly([[-15,-6],[24,-6],[29,-2.6],[29,3.4],[-15,4.6]],body);
    rect(27,-3.4,14,4.6,dark,1.6);rect(38,-4.4,3.4,6.6,mid,1.2);
    rect(-2,-14,22,7.5,dark,3.5);circ(17,-10.2,3.2,"#a8ecff");rect(1,-7,3.4,4,mid,1);rect(13,-7,3.4,4,mid,1);c.fillStyle=acc;c.fillRect(-12,-1.6,26,2.3);
    for(let i=0;i<4;i++)line(16+i*3.4,-4.8,16+i*3.4,2.6,dark,1.4);
  }else if(id==="shotgun"){
    // escopeta de madeira: cano duplo, bomba de madeira, cartuchos
    poly([[-23,-3.5],[-11,-4.5],[-10,6],[-20,10.5],[-24,4]],"#8a5a2b");
    grip(-8,"#6e4520");rect(-13,-6.5,34,6,dark,2.6);rect(-13,-0.8,34,5.4,mid,2.4);
    rect(19,-7.6,18,5.6,"#2c2c38",2);rect(19,-2.2,18,5.6,"#3d3d4d",2);
    circ(36,-4.8,2.1,"#0c0c14");circ(36,0.6,2.1,"#0c0c14");
    rect(0,3.6,20,8.4,"#c07a35",3.4); // bomba
    for(let i=0;i<4;i++)line(5.5+i*3.8,4.8,5.5+i*3.8,10.6,"#6e4520",1.5);
    c.fillStyle="#e8323e";c.fillRect(-4,12.5,4.6,5);c.fillStyle="#ffd76a";c.fillRect(-4,12.5,4.6,1.8);
    sight(15,dark);
  }else if(id==="sniper"){
    // precisao: cano finissimo e longo, luneta grande, bipé
    stock(-27);grip(-11);mag(-2);
    rect(-17,-4.2,42,7.6,body,2.6);rect(23,-1.8,29,3,dark,1.4);
    rect(45,-3.6,6,6.4,mid,1.4);line(47.5,-3.4,47.5,2.6,dark,1.6);
    rect(-7,-15,28,8.5,dark,4);circ(18,-10.7,3.8,"#dff8ff");rect(-3,-7,3.6,4.4,mid,1);rect(12,-7,3.6,4.4,mid,1);c.fillStyle=acc;c.fillRect(-14,-0.8,24,2);
    line(20,4,25.5,15,light,2.2);line(28,4,31,15,light,2.2);
    circ(25.5,15.4,1.8,dark);circ(31,15.4,1.8,dark);
  }else if(id==="heavy"){
    // metralhadora pesada: corpo caixa dourado, cano triplo, caixa de municao
    stock(-27,mid);grip(-12);
    rect(-20,-10,44,19,body,3.4);rect(-19,-9,42,5,mid,2.6);
    for(const dy of[-6.4,-1.6,3.2]){rect(21,dy,24,3.8,dark,1.8);circ(44,dy+1.9,1.5,"#0c0c14");}
    rect(-6,7.5,17,11.5,dark,2.4); // caixa de municao
    c.fillStyle="#ffd76a";for(let i=0;i<4;i++)c.fillRect(-3.4+i*4,10,2.4,5.4);
    c.strokeStyle=light;c.lineWidth=2.6;c.beginPath();
    c.moveTo(-8,-9);c.quadraticCurveTo(2,-18,14,-9);c.stroke(); // alca
    c.fillStyle=acc;for(let i=0;i<3;i++)c.fillRect(-15+i*12,-5.4,6,10.5);
    sight(12);
  }else if(id==="grenade"){
    // lanca-granadas: tambor grosso verde, boca larga, granada visivel
    stock(-25,mid);grip(-10);
    rect(-18,-9.5,37,18,body,7);circ(1,0,9.6,mid);circ(2,0,5.6,dark);
    circ(2,0,3.2,acc);
    rect(17,-11.5,21,22,mid,6);circ(37,0,8.4,dark);circ(36.5,0,4.6,"#0c1408");
    c.fillStyle=acc;c.fillRect(-14,-6.4,24,2.6);
    sight(8);mag(-3,dark);
  }else if(id==="rocket"){
    // lancador: tubo enorme laranja, cone traseiro, aletas, mira caixa
    poly([[-28,-6],[-19,-9],[-19,9],[-28,6]],mid); // cone de exaustao
    grip(-9);rect(-21,-11.5,53,23,body,9);rect(-20,-10.5,52,6.4,mid,4);
    rect(29,-10.5,11,21,acc,4);circ(39.5,0,7.8,dark);circ(39.5,0,4.4,"#140c08");
    poly([[8,9],[18,9],[13,17]],mid);poly([[8,-9],[18,-9],[13,-17]],mid); // aletas
    rect(-2,-18.5,16,8,dark,2.6);circ(10.5,-14.5,3,"#9be9ff");circ(11.4,-15.4,1.1,"#fff");
    c.fillStyle="#fff";poly([[12,-4.6],[23,0],[12,4.6]],"#fff");
    mag(0,dark);
  }else if(id==="energy"){
    // pulso neon: bobinas magenta com cristais, sem cano convencional
    stock(-21,dark);grip(-8);mag(0,dark);
    poly([[-14,-7],[24,-5],[30,0],[24,6],[-14,7]],body);
    for(let i=0;i<3;i++){const x=-6+i*13,r=8.8-i*1.6;
      circ(x,0,r,mid);circ(x,0,r-2.6,acc);circ(x,0,2.1,"#fff");}
    poly([[27,-5.5],[36,0],[27,5.5],[30.5,0]],acc); // cristal da ponta
    line(-12,-9.5,20,-9.5,acc,2.2);
  }else if(id==="rail"){
    // lanca de ions: trilhos gemeos ciano com 4 bobinas e garras
    stock(-24,dark);grip(-10);mag(-1,dark);
    rect(-16,-3.2,50,3.4,mid,1.6);rect(-16,1.8,50,3.4,mid,1.6);
    rect(-17,-7,20,13,body,3.4);
    for(let i=0;i<4;i++){const x=-6+i*12;
      c.strokeStyle=acc;c.lineWidth=3.4;c.beginPath();
      c.moveTo(x,-11);c.lineTo(x,11);c.stroke();
      circ(x,-11,2.4,acc);circ(x,11,2.4,acc);}
    poly([[31,-8],[40,-2.6],[34,-1]],acc);poly([[31,8],[40,2.6],[34,1]],acc);
    circ(24,0,3.4,"#fff");
  }else if(id==="plasma"){
    // plasma: tanque bulboso roxo, mangueira, bocal curto
    stock(-21,dark);grip(-8);mag(0,dark);
    poly([[-14,-7.5],[20,-6],[27,0],[20,7],[-14,7.5]],body);
    c.fillStyle=acc;c.beginPath();c.ellipse(1,0,16,8.4,0,0,6.29);c.fill();
    c.strokeStyle="rgba(8,6,20,0.55)";c.lineWidth=0.9;c.stroke();
    c.fillStyle="#f3e8ff";c.beginPath();c.ellipse(1,0,8,3.8,0,0,6.29);c.fill();
    circ(-8,0,3.4,"#fff");
    rect(24,-5,11,9.6,mid,3.6);circ(34.5,0,3.6,acc);
    c.strokeStyle=acc;c.lineWidth=2.6;c.beginPath();
    c.moveTo(-13,-8);c.quadraticCurveTo(4,-16.5,23,-7.5);c.stroke(); // mangueira
    circ(4,-14.6,2.6,mid);
  }else{ // cryo
    // congelante: tanque palido, bocal sino, cristais de gelo
    stock(-21,mid);grip(-8);
    rect(-15,-7,38,13.4,body,5);rect(-15,-7,38,4.6,mid,3);
    rect(-6,5.5,14,12.5,"#bffcff",3.4); // tanque de gelo
    c.fillStyle=acc;c.fillRect(-6,11.5,14,2.4);
    poly([[20,-9.5],[35,-14.5],[45,0],[35,14.5],[20,9.5]],mid); // sino
    circ(41,0,5.4,dark);circ(41,0,3,"#dff8ff");
    for(let i=0;i<3;i++){const x=-9+i*11;
      poly([[x,-7],[x+3,-13.5],[x+6,-7]],"#dff8ff");}
    c.fillStyle="#fff";for(let i=0;i<3;i++)circ(-7+i*11,-1.4,2.3,"#fff");
    line(-13,4.8,18,4.8,acc,2.2);
  }
  // padrao da skin sobre o corpo (recortado, sem apagar o design)
  if(sk&&sk.weaponPattern!=="sem"&&sk.weaponPattern!=="carbono"){
    c.save();rr(c,-24,-10,66,20,6);c.clip();
    if(sk.weaponPattern==="listras"){
      c.fillStyle=acc;c.globalAlpha=0.34;
      for(let i=0;i<5;i++){c.save();c.translate(-17+i*13,0);c.rotate(0.5);
        c.fillRect(-1.7,-11,3.4,22);c.restore();}
    }else if(sk.weaponPattern==="camuflado"){
      const cols=[acc,"#3f6212","#1c2b12","#78716c"];
      for(let i=0;i<12;i++){c.fillStyle=cols[i%4];c.globalAlpha=0.4;
        c.beginPath();c.ellipse(-19+((i*15)%58),-6+((i*7)%13),6.4+(i%3)*2,3.4,(i*0.7)%3,0,6.29);c.fill();}
    }else if(sk.weaponPattern==="neon"){
      c.strokeStyle=acc;c.lineWidth=2;c.beginPath();
      c.moveTo(-19,-5.2);c.lineTo(28,-5.2);c.moveTo(-19,5.6);c.lineTo(25,5.6);c.stroke();
    }
    c.globalAlpha=1;c.restore();
  }
  if(carbono){c.fillStyle=acc;c.globalAlpha=0.85;c.fillRect(-20,5.2,50,2.1);c.globalAlpha=1;}
  c.restore();
}


const GUN_SPRITE_BOUNDS={x:-32,y:-22,w:90,h:44};
const _gunSpriteCache=makeLru(48,7*1024*1024);
let _gunSpriteRendering=false;
function drawGunShape(c,id,scale,skin){
  if(_gunSpriteRendering){drawGunShapeVector(c,id,scale,skin);return;}
  const pattern=skin&&CUSTOM_OPTIONS.weaponPattern.some(o=>o[0]===skin.weaponPattern)
    ?skin.weaponPattern:"sem";
  const color=!skin?"none":(/^#[0-9a-fA-F]{6}$/.test(skin.weaponColor||"")
    ?skin.weaponColor:DEFAULT_CUSTOM.weaponColor);
  const quality=settings.quality==="performance"?"p":"q";
  const key="beta6|"+id+"|"+color+"|"+pattern+"|"+quality;
  let entry=_gunSpriteCache.get(key);
  if(entry)perfStats.gunHit++;
  else if(!_bakeAllowed()){
    _bakeBlocked();drawGunShapeVector(c,id,scale,skin);return;
  }else{
    perfStats.gunBake++;perfStats.equipmentBake++;
    const SS=quality==="p"?2:3,B=GUN_SPRITE_BOUNDS;
    const cv=makeCanvas(B.w*SS,B.h*SS),g=cv.getContext("2d");
    g.scale(SS,SS);g.translate(-B.x,-B.y);
    _gunSpriteRendering=true;
    try{drawGunShapeVector(g,id,1,skin);}finally{_gunSpriteRendering=false;}
    entry={canvas:cv};
    _gunSpriteCache.set(key,entry,canvasBytes(cv));
  }
  const B=GUN_SPRITE_BOUNDS,sc=scale||1;
  c.save();c.scale(sc,sc);
  // o sprite já nasceu com o achatamento 0,94 do desenho vetorial
  c.drawImage(entry.canvas,B.x,B.y*0.94,B.w,B.h*0.94);
  c.restore();
}

function reloadBarRect(f){
  const zoom=cameraZoom(),w=48,h=8;
  const viewL=state.cam.x-VW/(2*zoom),viewR=state.cam.x+VW/(2*zoom);
  const viewT=state.cam.y-VH/(2*zoom),viewB=state.cam.y+VH/(2*zoom);
  // Acima da cabeça (e do nome dos bots), mas sempre inteira na tela:
  // presa às bordas visíveis e abaixo do HUD superior.
  const cx=clamp(f.x,viewL+(w/2+8)/zoom,viewR-(w/2+8)/zoom);
  const y=clamp(f.y-(f.isPlayer?132:94),viewT+68/zoom,viewB-(h+10)/zoom);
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
    ctx.fillStyle=linGrad(ctx,r.x,0,r.x+r.w,0,0,"#ffb35c",1,"#ffe9a3");rr(ctx,r.x+1,r.y+1,fill,r.h-2,3);ctx.fill();
  }
  ctx.restore();
  return r;
}
// Marcador do jogador (v0.8.2): só ele tem seta pulsante acima da
// cabeça, nome "VOCÊ" destacado e anel laranja/branco nos pés, para se
// encontrar no meio do combate. Não é aura nem contorno do corpo.
// Dentro de mecha/torreta o marcador some por inteiro (pílula, seta e
// anel): ele cobria o nome do equipamento (pedido do Gabriel na v0.9).
// Vale para o jogador local e para o convidado LAN (o "player" dele);
// bots nunca têm marcador. Ao sair, volta sozinho.
function playerMarkerGeometry(f){
  const bob=Math.sin(state.time*5.2)*3;
  return {visible:!!(f.isPlayer&&f.alive&&!f.turretId&&!f.vehicleId),
    ringX:f.x,ringY:f.y+f.h/2+6,ringRx:30,ringRy:9,
    chevronX:f.x,chevronY:f.y-92+bob,labelX:f.x,labelY:f.y-112+bob};
}
function drawPlayerMarker(f,underBody){
  if(!f.isPlayer||!f.alive||f.turretId||f.vehicleId)return null;
  const m=playerMarkerGeometry(f),pulse=0.72+0.28*Math.abs(Math.sin(state.time*5.2));
  ctx.save();
  if(underBody){
    ctx.globalAlpha=0.28+0.2*pulse;ctx.fillStyle="#ff8a2a";
    ctx.beginPath();ctx.ellipse(m.ringX,m.ringY,m.ringRx+5,m.ringRy+2,0,0,6.29);ctx.fill();
    ctx.globalAlpha=1;ctx.strokeStyle="#ff8a2a";ctx.lineWidth=3.4;
    ctx.beginPath();ctx.ellipse(m.ringX,m.ringY,m.ringRx,m.ringRy,0,0,6.29);ctx.stroke();
    ctx.strokeStyle="rgba(255,255,255,0.95)";ctx.lineWidth=1.7;
    ctx.beginPath();ctx.ellipse(m.ringX,m.ringY,m.ringRx-4,m.ringRy-2,0,0,6.29);ctx.stroke();
  }else{
    ctx.font="900 12px system-ui,sans-serif";ctx.textAlign="center";
    const tw=measureTextCached(ctx,"VOCÊ")+18;
    ctx.fillStyle="rgba(80,32,0,0.88)";rr(ctx,m.labelX-tw/2,m.labelY-13,tw,18,9);ctx.fill();
    ctx.strokeStyle="#ffb35c";ctx.lineWidth=1.8;rr(ctx,m.labelX-tw/2,m.labelY-13,tw,18,9);ctx.stroke();
    ctx.fillStyle="#fff";ctx.fillText("VOCÊ",m.labelX,m.labelY);
    if(perfFx()>=PERF_CFG.shadowCutFx)
      drawGlowCircle(ctx,m.chevronX,m.chevronY-3,26,"#ff8a2a",0.55*pulse);
    ctx.fillStyle="#ffb35c";ctx.strokeStyle="#fff";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.moveTo(m.chevronX-10,m.chevronY-9);
    ctx.lineTo(m.chevronX+10,m.chevronY-9);ctx.lineTo(m.chevronX,m.chevronY+3);
    ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
  return m;
}

const _fighterLabelCache=makeLru(64,2*1024*1024);
function fighterLabelSprite(label,ally){
  const key=label+"|"+(ally?1:0);
  let entry=_fighterLabelCache.get(key);
  if(entry)return entry;
  if(!_bakeAllowed()){_bakeBlocked();return null;}
  const SS=2.2;
  const measure=makeCanvas(8,8).getContext("2d");
  measure.font="700 11px system-ui,sans-serif";
  const tw=Math.max(46,measureTextCached(measure,label)+14);
  const cv=makeCanvas(tw*SS,15*SS),g=cv.getContext("2d");
  g.scale(SS,SS);
  g.fillStyle="rgba(6,3,18,0.62)";rr(g,0,0,tw,15,7);g.fill();
  if(ally){g.strokeStyle="#51ff8a";g.lineWidth=1.4;rr(g,0,0,tw,15,7);g.stroke();}
  g.font="700 11px system-ui,sans-serif";g.textAlign="center";
  g.fillStyle=ally?"#b9ffd2":"#fff";g.fillText(label,tw/2,11);
  entry={canvas:cv,w:tw,h:15};
  _fighterLabelCache.set(key,entry,canvasBytes(cv));
  return entry;
}
function drawFighter(f){
  if(!f.alive){
    // corpo tombando com física visual por ~1,1s (além das partículas);
    // depois some até renascer
    if((f.deadT||0)<1.15&&f.respawnT<9000){
      ctx.fillStyle="rgba(0,0,0,0.30)";
      ctx.beginPath();ctx.ellipse(f.x+7,f.y+f.h/2+7,24,5.5,0,0,6.29);ctx.fill();
      drawFighterBody(f);
    }
    return;
  }
  // sombra forte no chão (legibilidade): escura e marcada sob os pés
  ctx.fillStyle="rgba(0,0,0,0.55)";
  const shadowScale=f.onGround?1:0.72;
  ctx.beginPath();ctx.ellipse(f.x+6,f.y+f.h/2+7,26*shadowScale,7*shadowScale,0,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(0,0,0,0.38)";
  ctx.beginPath();ctx.ellipse(f.x+6,f.y+f.h/2+7,34*shadowScale,9.5*shadowScale,0,0,6.29);ctx.fill();
  drawPlayerMarker(f,true);
  const sprite=fighterSprite(f);
  const pose=sprite?sprite.pose:fighterRigPose(f);
  drawAura(f,pose,sprite);
  if(f.spawnProtectT>0&&!isHumanFighter(f)){
    // bot: contorno branco curto do respawn (regra atual); humano usa
    // a aura laranja de imunidade desenhada em drawAura
    ctx.save();
    ctx.translate(f.x,f.y);ctx.translate(0,31);
    ctx.scale(FIGHTER_BODY_SCALE,FIGHTER_BODY_SCALE);ctx.translate(0,-31);
    drawMaskContour(ctx,f,"rgba(255,255,255,1)",
      0.30+0.28*Math.abs(Math.sin(state.time*9)),2.0,null,sprite);
    ctx.restore();
  }
  drawFighterBody(f,pose,sprite);
  drawPlayerMarker(f,false);
  const evMark=fighterEventEffect(f);
  if(evMark){ // ícone do efeito colado no personagem
    const mx=f.x+36,my=f.y-70+Math.sin(state.time*5+(f.idx||0))*2;
    ctx.save();
    ctx.fillStyle="rgba(8,4,24,0.78)";
    ctx.beginPath();ctx.arc(mx,my,11,0,6.29);ctx.fill();
    ctx.strokeStyle=evMark.color;ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(mx,my,11,0,6.29);ctx.stroke();
    ctx.font="11px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="#fff";ctx.fillText(evMark.icon,mx,my+4);
    ctx.restore();
  }
  const ally=isFriendlyFighter(player,f);
  if(f.team!=null&&!(f.isPlayer&&(f.turretId||f.vehicleId))){
    // aliado: losango verde inconfundível; demais: triângulo da equipe
    ctx.fillStyle=ally?"#51ff8a":f.team===0?"#38c8ff":"#ff5c5c";
    ctx.beginPath();
    if(ally){ctx.moveTo(f.x,f.y-92);ctx.lineTo(f.x+7,f.y-84);ctx.lineTo(f.x,f.y-76);ctx.lineTo(f.x-7,f.y-84);}
    else{ctx.moveTo(f.x-7,f.y-88);ctx.lineTo(f.x+7,f.y-88);ctx.lineTo(f.x,f.y-78);}
    ctx.closePath();ctx.fill();
  }
  // um único label por lutador: dentro de torreta/mecha quem nomeia é o
  // rótulo do equipamento ("TORRETA · nome"/"MECHA · nome"), sem repetir
  // o nome do ocupante por cima; humano LAN não mostra personalidade de bot
  if(!f.isPlayer&&!f.turretId&&!f.vehicleId){
    // rótulo menor e único: só o nome (+ ALIADO p/ humano da equipe);
    // a personalidade do bot sai do mundo (continua no placar)
    const label=f.name+(ally&&isHumanFighter(f)?" · ALIADO":"");
    const labelSprite=fighterLabelSprite(label,ally);
    if(labelSprite){
      ctx.drawImage(labelSprite.canvas,f.x-labelSprite.w/2,f.y-72,
        labelSprite.w,labelSprite.h);
    }else{ // sem bake em gameplay: texto direto, mesmo rótulo
      ctx.font="700 11px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillStyle=ally?"#b9ffd2":"#fff";ctx.fillText(label,f.x,f.y-61);
    }
    ctx.fillStyle="rgba(0,0,0,0.55)";rr(ctx,f.x-26,f.y-56,52,6.5,3);ctx.fill();
    ctx.fillStyle=f.hp>35?"#51ff8a":"#ff5c5c";rr(ctx,f.x-25,f.y-55,50*clamp(f.hp/(f.hpMax||100),0,1),4.5,2);ctx.fill();
    if(f.shield>0){ctx.fillStyle="#7df3ff";rr(ctx,f.x-25,f.y-61,50*clamp(f.shield/100,0,1),3.4,2);ctx.fill();}
  }
  if(f.pickupAnimT>0){
    const t=1-f.pickupAnimT/0.55;
    ctx.strokeStyle=`rgba(255,215,106,${0.9*(1-t)})`;ctx.lineWidth=3.4;
    ctx.beginPath();ctx.ellipse(f.x,f.y+30,16+t*40,6+t*10,0,0,6.29);ctx.stroke();
  }
  if(f.reloadT>0)drawReloadBar(f);
}
function poseBob(f){return fighterRunPose(f).bob;}
// Corpo do lutador no mundo: transforma para o espaço local do rig e
// desenha o personagem novo (único caminho, sem atlas).
function drawFighterBody(f,poseOpt,spriteOpt){
  const sprite=spriteOpt===undefined?fighterSprite(f):spriteOpt;
  const pose=poseOpt||(sprite?sprite.pose:fighterRigPose(f));
  ctx.save();
  const iceDip=(f.iceDipT||0)>0?Math.sin((1-f.iceDipT/0.42)*Math.PI)*13:0;
  ctx.translate(f.x,f.y+iceDip);ctx.translate(0,31);
  const featureScale=f.featureScale||1;
  ctx.scale(FIGHTER_BODY_SCALE*featureScale,FIGHTER_BODY_SCALE*featureScale);ctx.translate(0,-31);
  if(f.invisibleT>0)ctx.globalAlpha*=0.34;
  if(sprite){
    // 1 drawImage: corpo + contorno escuro já assados da arte vetorial
    ctx.drawImage(sprite.canvas,sprite.x,sprite.y,sprite.w,sprite.h);
    // tinturas dinâmicas pela silhueta do sprite (gelo/dano)
    if((f.slowT||0)>0)drawSpriteContour(ctx,sprite,"rgba(155,233,255,1)",0.34,0);
    if((f.hurtFlash||0)>0)
      drawSpriteContour(ctx,sprite,"rgba(255,59,59,1)",
        clamp(f.hurtFlash/160,0,1)*0.34,0);
    // rastro/partículas da espada e clarão continuam vivos por cima
    if((f.meleeT||0)>0)drawSwordTrail(ctx,f,pose,charPalette(f));
    if((f.muzzle||0)>0&&f.alive&&!pose.turret){
      ctx.save();
      ctx.translate(pose.grip[0]+Math.cos(pose.gunAngle)*GUN_ORIGIN_AHEAD,
                    pose.grip[1]+Math.sin(pose.gunAngle)*GUN_ORIGIN_AHEAD);
      ctx.rotate(pose.gunAngle);
      if(Math.cos(pose.gunAngle)<0)ctx.scale(1,-1);
      const mx=WEAPON_MUZZLE_X[f.weapon]*FIGHTER_GUN_SCALE+1;
      const fl=16+Math.sin(state.time*90+(f.idx||0)*7)*5;
      ctx.fillStyle="rgba(255,150,50,0.75)";
      ctx.beginPath();ctx.arc(mx+3,0,6.4,0,6.29);ctx.fill();
      ctx.fillStyle="rgba(255,224,140,0.96)";
      ctx.beginPath();
      ctx.moveTo(mx,-5.4);ctx.lineTo(mx+fl,0);ctx.lineTo(mx,5.4);ctx.lineTo(mx+4.7,0);
      ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,255,255,0.95)";
      ctx.beginPath();ctx.moveTo(mx,-2.4);ctx.lineTo(mx+fl*0.55,0);ctx.lineTo(mx,2.4);
      ctx.closePath();ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  // fallback vetorial (orçamento de bake): mesmo desenho de sempre
  if(!auraMaskRendering)
    drawMaskContour(ctx,f,"rgba(4,2,14,1)",
      (f.invisibleT>0?0.20:0.62),1.9,10);
  drawRigFigure(ctx,f,pose);
  ctx.restore();
}
const _bulletGroups=new Map();
function _isSpecialBullet(w){
  return w==="rocket"||w==="grenade"||w==="plasma"||w==="energy"||
    w==="cryo"||w==="rail"||w==="sniper";
}
function drawBullets(inView){
  // projéteis simples em lote por cor/largura (um stroke por grupo),
  // grupos reutilizados entre frames
  _resetGroups(_bulletGroups,64);
  for(const b of state.bullets){
    if(inView&&!inView(b.x,b.y))continue;
    if(_isSpecialBullet(b.weapon))continue;
    const width=b.weapon==="shotgun"?3:3.6;
    const key=b.color+"|"+width;
    let group=_bulletGroups.get(key);
    if(!group){
      group={color:b.color,width,items:[]};
      _bulletGroups.set(key,group);
    }
    group.items.push(b);
  }
  for(const group of _bulletGroups.values()){
    if(!group.items.length)continue;
    ctx.strokeStyle=group.color;ctx.lineWidth=group.width;ctx.lineCap="round";
    ctx.beginPath();
    for(const b of group.items){
      const a=Math.atan2(b.vy,b.vx);
      const traveled=(b.age||0)*Math.hypot(b.vx,b.vy);
      const len=Math.min(17,(b.spawnAhead||3)+traveled);
      ctx.moveTo(b.x-Math.cos(a)*len,b.y-Math.sin(a)*len);
      ctx.lineTo(b.x+Math.cos(a)*3,b.y+Math.sin(a)*3);
    }
    ctx.stroke();
    ctx.fillStyle="#fff7dd";ctx.beginPath();
    for(const b of group.items){
      const a=Math.atan2(b.vy,b.vx);
      ctx.moveTo(b.x+Math.cos(a)*3+2.4,b.y+Math.sin(a)*3);
      ctx.arc(b.x+Math.cos(a)*3,b.y+Math.sin(a)*3,2.4,0,6.29);
    }
    ctx.fill();
  }
  for(const b of state.bullets){
    if(!_isSpecialBullet(b.weapon))continue;
    if(inView&&!inView(b.x,b.y))continue;
    const a=Math.atan2(b.vy,b.vx);
    // O rastro só cresce com a distância já percorrida: nunca passa para
    // trás da ponta do cano de onde o projétil nasceu.
    const traveled=(b.age||0)*Math.hypot(b.vx,b.vy);
    const tailMax=(b.spawnAhead||3)+traveled;
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(a);
    if(b.weapon==="rocket"){
      ctx.fillStyle="#e8ecf5";rr(ctx,-11,-4.5,20,9,4);ctx.fill();
      ctx.fillStyle="#ff8a2a";ctx.beginPath();ctx.moveTo(9,-4.5);ctx.lineTo(16,0);ctx.lineTo(9,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="rgba(255,170,60,0.9)";ctx.beginPath();ctx.moveTo(-11,-3);ctx.lineTo(-Math.min(20+Math.random()*8,tailMax),0);ctx.lineTo(-11,3);ctx.closePath();ctx.fill();
    }else if(b.weapon==="grenade"){
      ctx.fillStyle="#2e4d14";ctx.beginPath();ctx.arc(0,0,7.5,0,6.29);ctx.fill();
      ctx.fillStyle="#9dff57";ctx.beginPath();ctx.arc(-2,-2,3,0,6.29);ctx.fill();
      ctx.strokeStyle="#9dff57";ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,7.5,state.time*7,state.time*7+3.6);ctx.stroke();
    }else if(b.weapon==="plasma"){
      if(perfFx()>=PERF_CFG.shadowCutFx)drawGlowCircle(ctx,0,0,24,"#c792ff",0.8);
      ctx.fillStyle="#f3e8ff";ctx.beginPath();ctx.arc(0,0,7,0,6.29);ctx.fill();
      ctx.fillStyle="#c792ff";ctx.beginPath();ctx.ellipse(11-Math.min(17,tailMax),0,11,5,0,0,6.29);ctx.fill();
    }else if(b.weapon==="energy"){
      if(perfFx()>=PERF_CFG.shadowCutFx)drawGlow(ctx,0,0,24,13,"#ff6ee7",0.8);
      ctx.fillStyle="#ffd7fb";ctx.beginPath();ctx.ellipse(0,0,10,4.4,0,0,6.29);ctx.fill();
      ctx.fillStyle="#ff6ee7";ctx.beginPath();ctx.ellipse(9-Math.min(13,tailMax),0,9,3,0,0,6.29);ctx.fill();
    }else if(b.weapon==="cryo"){
      if(perfFx()>=PERF_CFG.shadowCutFx)drawGlow(ctx,0,0,22,12,"#9be9ff",0.8);
      ctx.fillStyle="#eaffff";ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-4,-4.5);ctx.lineTo(-8,0);ctx.lineTo(-4,4.5);ctx.closePath();ctx.fill();
      ctx.fillStyle="#9be9ff";ctx.beginPath();ctx.ellipse(8-Math.min(17,tailMax),0,8,2.8,0,0,6.29);ctx.fill();
    }else if(b.weapon==="rail"||b.weapon==="sniper"){
      if(perfFx()>=PERF_CFG.shadowCutFx)drawGlow(ctx,-14,0,34,13,b.color,0.65);
      ctx.strokeStyle=b.weapon==="rail"?"rgba(125,243,255,0.55)":"rgba(163,255,215,0.5)";
      ctx.lineWidth=7;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-Math.min(54,tailMax),0);ctx.lineTo(4,0);ctx.stroke();
      ctx.strokeStyle="#eaffff";ctx.lineWidth=2.6;
      ctx.beginPath();ctx.moveTo(-Math.min(54,tailMax),0);ctx.lineTo(6,0);ctx.stroke();
    }else{
      ctx.strokeStyle=b.color;ctx.lineWidth=b.weapon==="shotgun"?3:3.6;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(-Math.min(17,tailMax),0);ctx.lineTo(3,0);ctx.stroke();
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
  while(size>8.5&&measureTextCached(ctx,text)>maxW){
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
const _minimapCache=makeLru(8,2*1024*1024);
function minimapPlatformSprite(mw,mh){
  const key=currentMap.id+"|"+mw+"|"+Math.round(mh)+"|"+PLATFORMS.length;
  let cv=_minimapCache.get(key);
  if(cv)return cv;
  if(!_bakeAllowed()){_bakeBlocked();return null;}
  const SS=2;
  cv=makeCanvas(mw*SS,mh*SS);cv._bytes=canvasBytes(cv);
  const g=cv.getContext("2d");g.scale(SS,SS);
  g.fillStyle="rgba(150,130,230,0.55)";
  for(const p of PLATFORMS)
    g.fillRect(p.x/WORLD.w*mw,p.y/WORLD.h*mh,p.w/WORLD.w*mw,2);
  _minimapCache.set(key,cv);
  return cv;
}
function drawHUD(){
  if(["menu","splash","mapSelect","modeSelect","customize","campaign","profile","localMulti","dialogue"].includes(state.mode))return;
  const pad=10, top=10, barH=46;
  const compact=VW<980;
  // ---- vida/escudo (topo esquerdo, depois do botão de pausa)
  const hpX=pad+42, hpW=compact?Math.min(238,VW*0.30):262;
  panel(hpX,top,hpW,barH);
  drawCharacterPortrait(ctx,player.look,hpX+21,top+23,15);
  const barX=hpX+42,barW=hpW-52;
  ctx.textAlign="left";ctx.font="800 10px system-ui,sans-serif";ctx.fillStyle="#cfc6ff";
  ctx.fillText("VIDA",barX,top+13);
  ctx.textAlign="right";ctx.font="900 11.5px system-ui,sans-serif";ctx.fillStyle="#fff";
  ctx.fillText(Math.ceil(player.hp)+"%",barX+barW,top+13);
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,barX,top+16,barW,9,4.5);ctx.fill();
  const hpFill=(barW-2)*clamp(player.hp/100,0,1);
  ctx.fillStyle=linGrad(ctx,barX,0,barX+barW,0,0,player.hp>35?"#2ee66b":"#ff5c5c",
    1,player.hp>35?"#8dffb0":"#ffb35c");if(hpFill>2){rr(ctx,barX+1,top+17,hpFill,7,3.5);ctx.fill();}
  ctx.textAlign="left";ctx.font="800 10px system-ui,sans-serif";
  if(player.spawnProtectT>0){ // imunidade de spawn (item 5), sem poluir
    ctx.fillStyle="#ffb35c";
    ctx.fillText("IMUNE "+Math.ceil(player.spawnProtectT)+"s",barX,top+37);
  }else{
    ctx.fillStyle="#9be9ff";
    ctx.fillText("ESCUDO",barX,top+37);
  }
  ctx.textAlign="right";ctx.font="900 11px system-ui,sans-serif";ctx.fillStyle="#bffcff";
  ctx.fillText(Math.ceil(player.shield)+"%",barX+barW,top+37);
  const shX=barX+52,shW=barW-52;
  ctx.fillStyle="rgba(0,0,0,0.6)";rr(ctx,shX,top+29,shW,8,4);ctx.fill();
  const shFill=(shW-2)*clamp(player.shield/100,0,1);
  ctx.fillStyle=player.spawnProtectT>0?"#ff8a2a":"#38c8ff";if(shFill>2){rr(ctx,shX+1,top+30,shFill,6,3);ctx.fill();}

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
  else if(state.matchMode==="defend"&&state.lanRelation==="ally")
    rankTxt=`área da equipe ${Math.floor(state.teamScore[player.team||0])}/100 · rival ${Math.floor(state.teamScore[player.team===0?1:0])} · ${player.kills} abates`;
  else if(state.matchMode==="defend")
    rankTxt=`área ${Math.floor(player.zonePts)}/100 · ${rank}º lugar · ${player.kills} abates`;
  else if(state.matchMode==="waves"&&player.team===1)
    rankTxt=`você lidera as ondas · derrube o anfitrião · ${player.kills} abates`;
  else if(state.matchMode==="waves")
    rankTxt=`${state.wave.remaining} inimigos restantes · ${player.kills} abates`;
  else if(state.matchMode==="arena"&&state.lanRelation==="ally")
    rankTxt=`EQUIPE AZUL ${state.teamScore[0]} x ${state.teamScore[1]} VERMELHA · ${player.kills} abates`;
  else{
    const leaderTxt=leader.isPlayer?"você lidera!":`líder ${leader.name} ${leader.kills}`;
    rankTxt=`${rank}º lugar · ${player.kills} abates · ${leaderTxt}`;
  }
  fitFont(rankTxt,midW-12,700,11.5);
  ctx.fillText(rankTxt,VW/2,top+39);

  // ---- arma atual / munição / recarga / durabilidade (canto superior
  // direito): TUDO dentro do card — nome, "RECARREGANDO 62%", barra de
  // recarga e barra de durabilidade, com recorte de segurança (v0.7)
  // dentro de mecha/torreta a arma pessoal está guardada: sem card de
  // arma no topo (tempo do equipamento fica na pílula do canto esquerdo)
  const card=weaponCardLayout();
  if(!(player.turretId||player.vehicleId)){
  panel(card.x,card.y,card.w,card.h);
  const w=WEAPONS[player.weapon],inv=player.inv[player.weapon]||{mag:0,reserve:0,dur:100};
  ctx.save();
  rr(ctx,card.x+1.5,card.y+1.5,card.w-3,card.h-3,10);ctx.clip();
  ctx.save();ctx.translate(card.x+22,card.y+17);drawGunShape(ctx,player.weapon,0.5,player.look);ctx.restore();
  ctx.textAlign="left";ctx.fillStyle="#bffcff";
  const weaponLabel=w.name.toUpperCase()+((window.SaltoFeatures&&SaltoFeatures.raritySuffix)?SaltoFeatures.raritySuffix(inv.rarity):"");
  if(window.SaltoFeatures&&SaltoFeatures.rarityColor)ctx.fillStyle=SaltoFeatures.rarityColor(inv.rarity);
  fitFont(weaponLabel,card.textW,800,10.5);
  ctx.fillText(weaponLabel,card.textX,card.y+16);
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
  }

  // ---- minimapa discreto (só em telas altas)
  if(VH>520&&VW>760){
    const mw=176,mh=mw*WORLD.h/WORLD.w,mx=VW/2-mw/2,my=top+barH+7;
    ctx.fillStyle="rgba(10,5,30,0.45)";rr(ctx,mx,my,mw,mh,9);ctx.fill();
    ctx.strokeStyle="rgba(150,110,255,0.35)";ctx.lineWidth=1.2;rr(ctx,mx,my,mw,mh,9);ctx.stroke();
    const _mini=minimapPlatformSprite(mw,mh);
    if(_mini)ctx.drawImage(_mini,mx,my,mw,mh);
    for(const f of state.fighters){
      if(!f.alive)continue;
      const ally=isFriendlyFighter(player,f);
      ctx.fillStyle=f.isPlayer?"#ffffff":ally?"#51ff8a":isHumanFighter(f)?"#ff8a5c":f.body;
      ctx.beginPath();ctx.arc(mx+f.x/WORLD.w*mw,my+f.y/WORLD.h*mh,f.isPlayer?3.4:ally||isHumanFighter(f)?3.1:2.6,0,6.29);ctx.fill();
      if(f.isPlayer){ctx.strokeStyle="#ff8a2a";ctx.lineWidth=1.5;ctx.stroke();}
      else if(ally){ctx.strokeStyle="#b9ffd2";ctx.lineWidth=1.2;ctx.stroke();}
    }
  }

  // ---- feed de abates
  ctx.textAlign="left";ctx.font="700 11.5px system-ui,sans-serif";
  // pilha do canto esquerdo: evento, aviso, pílula do equipamento
  // (mecha/torreta, desenhada em features.js) e só depois o feed
  const feedY=top+barH+8+(state.event?36:0)+((state.banner&&!state.banner.event)?((state.banner.sub?34:24)+8):0)
    +((player.turretId||player.vehicleId)?36:0);
  state.feed.forEach((f,i)=>{
    ctx.globalAlpha=clamp(f.life,0,1);
    const fw=Math.min(196,measureTextCached(ctx,f.str)+16);
    ctx.fillStyle="rgba(10,5,30,0.55)";rr(ctx,pad,feedY+i*22,fw,19,8);ctx.fill();
    ctx.fillStyle=f.color;ctx.fillText(f.str,pad+8,feedY+i*22+14);
  });
  ctx.globalAlpha=1;

  // ---- indicador de dano / hitmarker / respawn
  if(state.dmgT>0){
    const a=clamp(state.dmgT/420,0,1)*0.4;
    ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.32,Math.max(VW,VH)*0.72,
      0,"rgba(255,30,30,0)",1,`rgba(255,30,30,${qA(a)})`);
    ctx.fillRect(0,0,VW,VH);
    if(state.dmgDir!==null){
      ctx.save();ctx.translate(VW/2,VH/2);ctx.rotate(state.dmgDir);
      ctx.fillStyle=`rgba(255,70,70,${a+0.25})`;
      ctx.beginPath();ctx.moveTo(92,-15);ctx.lineTo(118,0);ctx.lineTo(92,15);ctx.closePath();ctx.fill();
      ctx.restore();
    }
  }
  if(player.alive&&player.hp<=30&&state.mode==="playing"){
    const a=0.16+0.12*Math.abs(Math.sin(state.time*4.4));
    ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.36,Math.max(VW,VH)*0.72,
      0,"rgba(255,30,30,0)",1,`rgba(255,30,30,${qA(a)})`);
    ctx.fillRect(0,0,VW,VH);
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
  // aviso compacto do evento ou aviso discreto de modo/gravidade:
  // pilulas pequenas no topo, sem cobrir a acao (v0.8.1)
  if(state.event&&state.mode==="playing")drawEventBanner();
  if(state.banner&&state.mode==="playing"&&!state.banner.event){
    // aviso semelhante ao de evento: compacto no canto esquerdo, abaixo
    // do HUD de vida, sem cobrir o centro da ação (v0.8.2)
    const b=state.banner,a=clamp(b.t,0,1);
    const bw=Math.min(184,VW-20),bh=b.sub?34:24;
    const bx=pad,by=top+barH+8+(state.event?36:0);
    ctx.save();ctx.globalAlpha=a;ctx.textAlign="left";
    ctx.fillStyle=b.small?"rgba(10,20,40,0.84)":"rgba(40,16,4,0.88)";
    rr(ctx,bx,by,bw,bh,9);ctx.fill();
    ctx.strokeStyle=b.small?"rgba(125,243,255,0.85)":"rgba(255,179,92,0.92)";ctx.lineWidth=1.5;
    rr(ctx,bx,by,bw,bh,9);ctx.stroke();
    ctx.fillStyle="#fff";fitFont(b.text,bw-18,900,12.5);
    ctx.fillText(b.text,bx+8,by+(b.sub?15:16));
    if(b.sub){
      ctx.fillStyle="#ffe9c9";fitFont(b.sub,bw-16,700,10);
      ctx.fillText(b.sub,bx+8,by+28);
    }
    ctx.restore();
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
// Zonas/objetos do evento desenhados no mundo (atrás dos lutadores):
// impactos marcados, poças, cristais, campo magnético, ondas, criatura,
// rachaduras do gelo. Visíveis já no aviso de 4s (telegrafia/counterplay).
function drawEventZones(){
  const ev=state.event;
  if(!ev||!["playing","paused","ended"].includes(state.mode))return;
  const t=state.time,warn=ev.phase==="warning";
  ctx.save();
  const zView=viewRect(260);
  for(const z of ev.zones||[]){
    const zw=z.w||(z.r?z.r*2:200);
    if(z.x+zw/2<zView.l||z.x-zw/2>zView.r||z.y<zView.t-80||z.y>zView.b+80)continue;
    if(z.kind==="debris"||z.kind==="collapse"){
      const urgent=!warn&&z.t<0.85;
      const pulse=0.55+0.45*Math.abs(Math.sin(t*(urgent?13:5)+z.seed));
      ctx.fillStyle=`rgba(255,70,50,${(warn?0.10:0.16)+0.12*pulse})`;
      ctx.beginPath();ctx.ellipse(z.x,z.y-4,z.r,z.r*0.30,0,0,6.29);ctx.fill();
      ctx.strokeStyle=urgent?"#ff5c5c":ev.color;ctx.lineWidth=urgent?4:3;
      ctx.setLineDash([12,8]);ctx.lineDashOffset=-t*36;
      ctx.beginPath();ctx.ellipse(z.x,z.y-4,z.r,z.r*0.30,0,0,6.29);ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle=`rgba(255,120,80,${0.5+0.5*pulse})`;ctx.lineWidth=2.4;
      ctx.beginPath();ctx.ellipse(z.x,z.y-4,z.r*(0.45+0.2*pulse),z.r*0.15,0,0,6.29);ctx.stroke();
      if(urgent){ // destroço caindo na zona
        ctx.strokeStyle="rgba(255,200,150,0.9)";ctx.lineWidth=4;ctx.lineCap="round";
        for(let i=0;i<4;i++){
          const fx=z.x-z.r*0.6+i*z.r*0.4,fy=z.y-190+((t*640+i*67)%170);
          ctx.beginPath();ctx.moveTo(fx,fy);ctx.lineTo(fx-14,fy+44);ctx.stroke();
        }
      }
      ctx.font="900 17px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillStyle="#fff";ctx.fillText("⚠",z.x,z.y-16);
    }else if(z.kind==="plasma"){
      ctx.fillStyle=radGrad(ctx,z.x,z.y-6,8,z.w/2,0,"rgba(220,255,150,0.95)",
        0.45,"rgba(163,230,53,0.75)",1,"rgba(80,160,30,0.12)");
      ctx.beginPath();ctx.ellipse(z.x,z.y-5,z.w/2,17,0,0,6.29);ctx.fill();
      ctx.strokeStyle="rgba(220,255,150,0.85)";ctx.lineWidth=2.4;
      ctx.beginPath();ctx.ellipse(z.x,z.y-5,z.w/2,17,0,0,6.29);ctx.stroke();
      for(let i=0;i<6;i++){ // borbulhas subindo da poça
        const bx=z.x-z.w/2+22+((i*53+z.seed*31)%(z.w-44));
        const by=z.y-10-((t*46+i*29)%64);
        ctx.globalAlpha=0.35+0.5*Math.abs(Math.sin(t*4+i*1.9));
        ctx.fillStyle="#dcff96";ctx.beginPath();ctx.arc(bx,by,3+(i%3)*1.6,0,6.29);ctx.fill();
      }
      ctx.globalAlpha=1;
      ctx.font="900 15px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillStyle="#fff";ctx.fillText("♨",z.x,z.y-30);
    }else if(z.kind==="crystal"){
      if(z.spent)continue;
      const fuse=z.fuse>0.05,flash=fuse&&Math.sin(t*26)>0;
      ctx.strokeStyle=`rgba(94,234,212,${fuse?0.55:0.22})`;ctx.lineWidth=2;
      ctx.setLineDash([8,9]);ctx.lineDashOffset=t*22;
      ctx.beginPath();ctx.ellipse(z.x,z.y-4,86,24,0,0,6.29);ctx.stroke();
      ctx.setLineDash([]);
      const hgt=62+Math.sin(t*2.4+z.seed)*3;
      if(perfFx()>=PERF_CFG.shadowCutFx)
        drawGlowCircle(ctx,z.x,z.y-hgt*0.5,80,flash?"#ff8a5c":"#2dd4bf",0.55);
      ctx.fillStyle=linGrad(ctx,z.x,z.y-Math.round(hgt/8)*8,z.x,z.y,
        0,flash?"#ffd9c9":"#ccfff4",0.5,flash?"#ff8a5c":"#2dd4bf",1,"#0b4a5a");ctx.strokeStyle="rgba(230,255,250,0.9)";ctx.lineWidth=2;
      const shard=(ox,w,h,lean)=>{
        ctx.beginPath();
        ctx.moveTo(z.x+ox-w,z.y);ctx.lineTo(z.x+ox+lean,z.y-h);
        ctx.lineTo(z.x+ox+w,z.y);ctx.closePath();ctx.fill();ctx.stroke();
      };
      shard(-24,15,hgt*0.62,-8);shard(24,14,hgt*0.55,9);shard(0,19,hgt,0);
      if(z.hp<30){ // rachaduras conforme apanha tiro
        ctx.strokeStyle="rgba(10,30,40,0.85)";ctx.lineWidth=2;
        ctx.beginPath();
        ctx.moveTo(z.x-8,z.y-hgt*0.72);ctx.lineTo(z.x+3,z.y-hgt*0.45);
        ctx.lineTo(z.x-5,z.y-hgt*0.2);ctx.stroke();
      }
      ctx.font="900 14px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillStyle="#fff";ctx.fillText("💎",z.x,z.y-hgt-12);
    }
  }
  if(ev.active&&ev.id==="magnetism"){
    for(let i=0;i<3;i++){
      const r=150+i*150+Math.sin(t*3+i)*12;
      ctx.strokeStyle=`rgba(56,200,255,${0.5-i*0.13})`;ctx.lineWidth=3;
      ctx.setLineDash([16,12]);ctx.lineDashOffset=(i%2?1:-1)*t*70;
      ctx.beginPath();ctx.ellipse(ev.cx,ev.cy,r,r*0.72,0,0,6.29);ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font="900 30px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="#bffcff";ctx.fillText("🧲",ev.cx,ev.cy-168);
  }
  if(ev.active&&ev.id==="sonicEcho"){
    for(const p of ev.pulses||[]){
      ctx.strokeStyle=`rgba(167,139,250,${clamp(0.75-p.r/2400,0.08,0.75)})`;
      ctx.lineWidth=5;ctx.beginPath();
      ctx.ellipse(ev.cx,ev.cy,p.r,p.r*0.68,0,0,6.29);ctx.stroke();
    }
    if(ev.pulseT<0.7){ // anel encolhendo = onda vindo, hora de agachar
      const r=60+ev.pulseT*260;
      ctx.strokeStyle="rgba(255,215,106,0.9)";ctx.lineWidth=3.4;
      ctx.beginPath();ctx.ellipse(ev.cx,ev.cy,r,r*0.68,0,0,6.29);ctx.stroke();
    }
    ctx.font="900 28px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="#e9d5ff";ctx.fillText("🔊",ev.cx,ev.cy-150);
  }
  if(ev.active&&ev.id==="giantCreature"&&ev.waveT<=0){
    const x=ev.waveX,dir=ev.waveDir;
    // sombra/corpo enorme embaixo + frente da onda (só arrasta y>=620)
    ctx.fillStyle="rgba(8,20,60,0.55)";
    ctx.beginPath();ctx.ellipse(x-dir*190,1330,330,215,0,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(20,50,110,0.65)";
    ctx.beginPath();ctx.ellipse(x-dir*250,1240,210,130,0,0,6.29);ctx.fill();
    ctx.fillStyle="rgba(129,140,248,0.8)"; // olho da criatura
    ctx.beginPath();ctx.arc(x-dir*120,1210+Math.sin(t*2.2)*14,15,0,6.29);ctx.fill();
    ctx.fillStyle="#0b1026";
    ctx.beginPath();ctx.arc(x-dir*120,1210+Math.sin(t*2.2)*14,7,0,6.29);ctx.fill();
    const qx=Math.round(x/16)*16;
    ctx.fillStyle=linGrad(ctx,qx-dir*190,0,qx+dir*70,0,0,"rgba(56,200,255,0)",
      0.75,"rgba(56,200,255,0.34)",1,"rgba(220,250,255,0.72)");ctx.fillRect(Math.min(x-dir*190,x+dir*70),620,260,960);
    ctx.strokeStyle="rgba(230,252,255,0.95)";ctx.lineWidth=5;ctx.lineCap="round";
    ctx.beginPath();
    for(let y=620;y<=1580;y+=48){
      const fx=x+Math.sin(y*0.02+t*7)*20;
      y===620?ctx.moveTo(fx,y):ctx.lineTo(fx,y);
    }
    ctx.stroke();
    ctx.font="900 26px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle="#dbeafe";ctx.fillText("🐙",x-dir*190,1030);
  }
  if(ev.active&&ev.id==="brittleIce"){
    for(const f of state.fighters){
      if(!f.alive||!f.onGround||!(f.iceStandT>0.25))continue;
      const a=clamp(f.iceStandT/1.15,0,1),fy=f.y+f.h/2+3;
      ctx.strokeStyle=`rgba(230,250,255,${0.35+0.6*a})`;ctx.lineWidth=2.2;
      for(let i=0;i<5;i++){
        const ang=-0.25+i*0.42,len=22+a*46;
        ctx.beginPath();ctx.moveTo(f.x,fy);
        ctx.lineTo(f.x+Math.cos(ang)*(i%2?len:-len),fy+Math.abs(Math.sin(ang))*9+3);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
// Cópias falsas (hologramas/miragem): mesmo rig, translúcidas e tremulando,
// sem colisão, sem dano, sem barra de vida — só enganam o olho (e os bots).
const _decoyProxy={};
function drawEventDecoys(){
  const ev=activeEvent();
  if(!ev||!(ev.decoys||[]).length)return;
  const t=state.time,mirage=ev.id==="mirage";
  const dView=viewRect(90);
  for(const d of ev.decoys){
    if(d.x<dView.l||d.x>dView.r||d.y<dView.t||d.y>dView.b)continue;
    const src=state.fighters[d.fighterIdx]||state.fighters[1]||player;
    if(!src)continue;
    const wob=mirage?Math.sin(t*6+d.phase)*7:Math.sin(t*17+d.phase)*2.4;
    const proxy=Object.assign(_decoyProxy,src,{
      x:d.x+wob,y:d.y+Math.sin(t*3.1+d.phase)*3,vx:d.dir*d.speed,vy:0,
      facing:d.facing,aim:d.facing>0?0:Math.PI,aimPitch:0,onGround:true,
      runPhase:d.runPhase,alive:true,isPlayer:false,invisibleT:0,
      crouchAmt:0,crouchWantT:0,reloadT:0,muzzle:0,shootAnimT:0,
      auraShieldT:0,auraHealT:0,auraHitT:0,spawnAnimT:0,featureScale:1,
    });
    ctx.save();
    ctx.globalAlpha=mirage?0.34+0.1*Math.sin(t*5+d.phase):0.46;
    drawFighterBody(proxy);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle=mirage?"rgba(255,215,106,0.75)":"rgba(199,146,255,0.85)";
    ctx.lineWidth=2.2;ctx.setLineDash([7,7]);ctx.lineDashOffset=-t*30;
    ctx.beginPath();ctx.ellipse(d.x,d.y+38,30,9,0,0,6.29);ctx.stroke();
    ctx.setLineDash([]);
    if(!mirage){ // linhas de varredura do holograma
      ctx.fillStyle="rgba(199,146,255,0.20)";
      for(let i=0;i<4;i++)ctx.fillRect(d.x-24,d.y-42+i*22+((t*36+d.phase*9)%10),48,3);
    }
    ctx.font="900 13px system-ui,sans-serif";ctx.textAlign="center";
    ctx.fillStyle=mirage?"#ffd76a":"#e9d5ff";
    ctx.fillText(mirage?"👁":"👥",d.x,d.y-58);
    ctx.restore();
  }
}
function drawEventWorld(){drawEventZones();drawEventDecoys();}
// Camada visual do evento (tela): alarmes nas bordas + efeito inconfundível
// de cada evento, suave e legível. Contagens escalam com a qualidade.
function drawEventOverlay(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return;
  const t=state.time,prog=eventProgress(ev);
  const quality=clamp(perfFx(),0.3,1);
  const warn=ev.phase==="warning";
  ctx.save();
  if(ev.active){
    if(ev.id==="solar"){
      // clarão + raios dourados diagonais varrendo a tela
      drawGlow(ctx,VW*0.92,-VH*0.12,VW*0.85,VW*0.85,"#ffc878",
        0.62+0.16*Math.sin(t*3.1));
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
      ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.3,Math.max(VW,VH)*0.72,
        0,"rgba(255,150,60,0)",1,`rgba(255,130,40,${qA(pulse)})`);
      ctx.fillRect(0,0,VW,VH);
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
        ctx.fillStyle=linGrad(ctx,0,y-46,0,y+46,0,`rgba(${col},0)`,
          0.5,`rgba(${col},${qA(0.2*flick)})`,1,`rgba(${col},0)`);
        ctx.fillRect(0,y-46,VW,92);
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
      ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.34,Math.max(VW,VH)*0.74,
        0,"rgba(255,255,255,0)",
        1,ev.id==="blizzard"?"rgba(230,248,255,0.34)":"rgba(220,160,80,0.36)");
      ctx.fillRect(0,0,VW,VH);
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
  if(ev.active&&["neonRain","toxicRain"].includes(ev.id)){
    const col=ev.id==="neonRain"?"56,200,255":"163,230,53";
    ctx.lineCap="round";ctx.lineWidth=2.2;
    const drops=Math.round(52*quality);
    for(let i=0;i<drops;i++){
      const x=(((i*173-t*190)%(VW+120))+(VW+120))%(VW+120)-60;
      const y=(((i*211+t*880)%(VH+90))+(VH+90))%(VH+90)-45;
      ctx.strokeStyle=`rgba(${i%3&&ev.id==="neonRain"?"255,110,231":col},${0.3+0.3*Math.abs(Math.sin(t*3+i))})`;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-7,y+30);ctx.stroke();
    }
    if(ev.id==="toxicRain"){ctx.fillStyle="rgba(120,200,40,0.10)";ctx.fillRect(0,0,VW,VH);}
  }else if(ev.active&&ev.id==="heatWave"){
    ctx.fillStyle=`rgba(255,130,50,${0.08+0.04*Math.sin(t*2.6)})`;ctx.fillRect(0,0,VW,VH);
    ctx.strokeStyle="rgba(255,190,120,0.4)";ctx.lineWidth=2.4;ctx.lineCap="round";
    for(let i=0;i<5;i++){
      const wy=VH*(0.16+i*0.18);
      ctx.beginPath();
      for(let x=0;x<=VW;x+=34){
        const yy=wy+Math.sin(x*0.016+t*5.2+i*1.8)*8;
        x===0?ctx.moveTo(x,yy):ctx.lineTo(x,yy);
      }
      ctx.stroke();
    }
  }else if(ev.active&&ev.id==="auroraPolar"){
    for(let i=0;i<3;i++){
      const col=i===1?"196,181,253":"81,255,190";
      ctx.fillStyle=linGrad(ctx,0,0,0,VH*0.55,
        0,`rgba(${col},${qA(0.20+0.10*Math.sin(t*1.7+i*2))})`,1,`rgba(${col},0)`);
      ctx.beginPath();ctx.moveTo(0,0);
      for(let x=0;x<=VW;x+=42)
        ctx.lineTo(x,VH*0.30+Math.sin(x*0.006+t*1.4+i*2.2)*52+i*36);
      ctx.lineTo(VW,0);ctx.closePath();ctx.fill();
    }
  }else if(ev.active&&(ev.id==="deepPressure"||ev.id==="giantCreature")){
    ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.3,Math.max(VW,VH)*0.72,
      0,"rgba(4,30,70,0)",1,`rgba(4,30,70,${qA(0.34+0.08*Math.sin(t*2.1))})`);
    ctx.fillRect(0,0,VW,VH);
  }else if(ev.active&&(ev.id==="gravityFail"||ev.id==="holograms"||ev.id==="mirage")){
    ctx.fillStyle=`rgba(${ev.rgb},0.07)`;ctx.fillRect(0,0,VW,VH);
    ctx.strokeStyle=`rgba(${ev.rgb},0.35)`;ctx.lineWidth=2;
    const lines=Math.round(7*quality);
    for(let i=0;i<lines;i++){
      const y=(((i*149+t*(ev.id==="gravityFail"?-64:120))%(VH+60))+(VH+60))%(VH+60)-30;
      ctx.beginPath();ctx.moveTo(0,y);
      for(let x=0;x<=VW;x+=52)ctx.lineTo(x,y+Math.sin(x*0.012+t*4+i)*6);
      ctx.stroke();
    }
  }else if(ev.active&&["plasmaLeak","debris","collapse","unstableCrystals","brittleIce","magnetism","sonicEcho"].includes(ev.id)){
    ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.34,Math.max(VW,VH)*0.74,
      0,`rgba(${ev.rgb},0)`,1,`rgba(${ev.rgb},${qA(0.13+0.07*Math.abs(Math.sin(t*4.2)))})`);
    ctx.fillRect(0,0,VW,VH);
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
    const dotAlpha=0.45+0.55*Math.abs(Math.sin(t*alarmSpeed+cx*0.02));
    if(perfFx()>=PERF_CFG.shadowCutFx)
      drawGlowCircle(ctx,cx,cy,26,ev.color,0.6*dotAlpha);
    ctx.globalAlpha=dotAlpha;
    ctx.fillStyle=ev.color;
    ctx.beginPath();ctx.arc(cx,cy,6.4,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  ctx.restore();
  return prog;
}
// Aviso compacto do evento: pilula pequena no topo, nome + descricao
// curta + contagem e barra fina. Nao cobre o centro da acao, personagens,
// HUD nem controles (pedido do Gabriel apos a v0.8). O efeito visual do
// evento no mapa continua o mesmo; so a notificacao encolheu.
function drawEventBanner(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return null;
  const prog=eventProgress(ev);
  const warn=ev.phase==="warning";
  const slide=clamp(ev.age*3.2,0,1),ease=1-Math.pow(1-slide,3);
  // Bem menor e no canto (v0.8.2): abaixo do HUD de vida, à esquerda.
  // Só ícone, nome curto, segundos e barrinha fina — sem descrição.
  const bw=Math.min(184,VW-20),bh=30;
  const bx=10-(1-ease)*14,by=64;
  ctx.save();
  ctx.globalAlpha=0.3+0.7*ease;
  ctx.fillStyle="rgba(10,6,28,0.86)";rr(ctx,bx,by,bw,bh,9);ctx.fill();
  ctx.strokeStyle=ev.color;ctx.lineWidth=1.6;rr(ctx,bx,by,bw,bh,9);ctx.stroke();
  ctx.fillStyle=`rgba(${ev.rgb},0.24)`;
  ctx.beginPath();ctx.arc(bx+15,by+14,9.5,0,6.29);ctx.fill();
  ctx.font="11px system-ui,sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff";
  ctx.fillText(ev.icon,bx+15,by+18);
  ctx.textAlign="left";ctx.fillStyle=ev.color;
  fitFont((warn?"⚠ ":"")+ev.name,bw-68,900,11.5);
  ctx.fillText((warn?"⚠ ":"")+ev.name,bx+29,by+19);
  ctx.textAlign="right";ctx.fillStyle="#fff";
  ctx.font="900 13px system-ui,sans-serif";
  ctx.fillText(prog.countdown+"s",bx+bw-7,by+19);
  const barX=bx+8,barY=by+bh-5,barW=bw-16;
  ctx.fillStyle="rgba(0,0,0,0.55)";rr(ctx,barX,barY,barW,3,1.5);ctx.fill();
  const frac=warn?prog.frac:prog.remaining;
  if(frac>0.01){
    ctx.fillStyle=ev.color;
    rr(ctx,barX+0.5,barY+0.5,(barW-1)*clamp(frac,0,1),2,1);ctx.fill();
  }
  ctx.restore();
  return {x:bx,y:by,w:bw,h:bh,phase:ev.phase,countdown:prog.countdown,corner:"top-left"};
}
let _lightZoom=1;
const _roomLights=[null,null,null,null],_roomLightD=[0,0,0,0];
function _lightGlow(x,y,r,color,alpha){
  const zoom=_lightZoom;
  const px=VW/2+(x-state.cam.x)*zoom,py=VH/2+(y-state.cam.y)*zoom,sr=r*zoom;
  if(px<-sr||px>VW+sr||py<-sr||py>VH+sr)return;
  drawGlowCircle(ctx,px,py,sr,color,alpha);
}
function drawDynamicLighting(){
  if(state.mode!=="playing"&&state.mode!=="paused"&&state.mode!=="ended")return;
  const ev=state.event&&state.event.active?state.event:null;
  const blackout=ev&&ev.id==="blackout";
  if(blackout){
    // visão reduzida de verdade: escuro com um halo curto ao redor do
    // jogador; brilhos/tiros continuam guiando (counterplay)
    const zoom0=cameraZoom();
    const px=VW/2+(player.x-state.cam.x)*zoom0,py=VH/2+(player.y-state.cam.y)*zoom0;
    const hole=Math.min(VW,VH)*0.34;
    const qx=Math.round(px/24)*24,qy=Math.round(py/24)*24;
    ctx.fillStyle=radGrad(ctx,qx,qy,hole*0.35,hole*1.9,
      0,"rgba(2,2,12,0.18)",0.55,"rgba(2,2,12,0.58)",1,"rgba(2,2,12,0.86)");
    ctx.fillRect(0,0,VW,VH);
  }
  if(ev&&ev.id==="toxicRain"){ctx.fillStyle="rgba(120,200,40,0.08)";ctx.fillRect(0,0,VW,VH);}
  if(ev&&ev.id==="auroraPolar"){ctx.fillStyle="rgba(81,255,190,0.06)";ctx.fillRect(0,0,VW,VH);}
  if(settings.quality==="performance"&&!blackout)return;
  _lightZoom=cameraZoom();
  ctx.save();ctx.globalCompositeOperation="lighter";
  const glow=_lightGlow;
  // luzes por sala da nave (culling por sala antes do glow)
  if(SHIP){
    // teto de luzes de sala: as 4 mais próximas do centro da câmera,
    // seleção manual sem filter/sort/slice por frame
    let n=0;
    for(const r of SHIP.rooms){
      if(!rectInView(r.x,r.y,r.w,r.h,340))continue;
      const dx=r.x+r.w/2-state.cam.x,dy=r.y-state.cam.y;
      const d=dx*dx+dy*dy;
      let i;
      if(n<4){i=n;n++;}
      else{i=3;if(d>=_roomLightD[3])continue;}
      while(i>0&&_roomLightD[i-1]>d){
        _roomLightD[i]=_roomLightD[i-1];
        _roomLights[i]=_roomLights[i-1];i--;
      }
      _roomLightD[i]=d;_roomLights[i]=r;
    }
    for(let i=0;i<n;i++){
      const r=_roomLights[i];
      glow(r.x+r.w/2,r.y+70,330,"#96c8ff",0.10);
    }
  }
  // clarão dos tiros iluminando paredes próximas
  let muzzleLights=0;
  for(const f of state.fighters){
    if(muzzleLights>=6)break;
    if(!f.alive||f.muzzle<=0)continue;
    muzzleLights++;
    const pose=fighterGunPose(f);
    glow(pose.muzzle.x,pose.muzzle.y,blackout?300:190,
      blackout?"#ffcd78":"#ffbe64",blackout?0.34:0.20);
  }
  let bulletLights=0;
  for(const b of state.bullets){
    if(bulletLights>=8)break;
    if(b.weapon==="plasma"||b.weapon==="energy"||b.weapon==="rail"){
      glow(b.x,b.y,120,"#a0c8ff",0.14);bulletLights++;
    }
  }
  if(state.core&&!state.core.carrier)glow(state.core.x,state.core.y,190,"#ffd76a",0.22);
  ctx.restore();
  // alarmes piscando durante eventos
  if(ev){
    const a=0.10+0.10*Math.abs(Math.sin(state.time*5.2));
    ctx.fillStyle=radGrad(ctx,VW/2,VH/2,Math.min(VW,VH)*0.34,Math.max(VW,VH)*0.74,
      0,"rgba(255,60,40,0)",1,`rgba(255,60,40,${qA(a)})`);
    ctx.fillRect(0,0,VW,VH);
  }
  if(ev&&ev.id==="sandstorm"){
    ctx.fillStyle="rgba(220,160,80,0.20)";ctx.fillRect(0,0,VW,VH);
  }
  if(ev&&ev.id==="solar"&&SHIP&&player&&!insideShip(player.x,player.y)){
    ctx.fillStyle=`rgba(255,190,90,${0.10+0.06*Math.sin(state.time*3)})`;
    ctx.fillRect(0,0,VW,VH);
  }
}
// Grupos de desenho reutilizados entre frames (sem Map/array novo por
// frame): os valores guardam {color,alpha,shape,items[]} e items é
// esvaziado no início de cada uso. Teto de chaves evita crescimento.
const _particleGroups=new Map(),_textGroups=new Map();
function _resetGroups(map,cap){
  if(map.size>cap){map.clear();return;}
  for(const g of map.values())g.items.length=0;
}
let _viewHW=0,_viewHH=0;
function _inViewHot(x,y){
  return Math.abs(x-state.cam.x)<_viewHW&&Math.abs(y-state.cam.y)<_viewHH;
}
function warmupRenderCaches(glReady){
  // Preload síncrono na transição p/ a partida (antes de liberar o
  // combate): poses do roster, equipamentos/rótulos, fundo centrado
  // no mundo (parallax nunca pede re-bake) e a cena inicial. Durante
  // o gameplay o bake é zero — cache/stale/vetor.
  try{
    _warmupBake=true;_preloadBake=true;
    // privado.14: com o working-set GL pronto, o warmup Canvas
    // (poses/equipamentos de novo, até 2,6s) era trabalho duplicado
    // no loading. Só aquece Canvas se o GL falhou (fallback).
    if(!glReady&&typeof preloadFighterSprites==="function")preloadFighterSprites();
    if(!glReady&&typeof preloadEquipmentSprites==="function")preloadEquipmentSprites();
    const camX=state.cam.x,camY=state.cam.y;
    state.cam.x=WORLD.w/2;state.cam.y=WORLD.h/2;
    try{ensureSkyNebLayer();ensureSilhouetteLayer();starTile();planetSprite();}
    catch(e){}
    state.cam.x=camX;state.cam.y=camY;
    render();
  }catch(e){}finally{_warmupBake=false;_preloadBake=false;}
}
function drawCrossPlus(cx,cy,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";
  ctx.beginPath();
  ctx.moveTo(cx-9,cy);ctx.lineTo(cx+9,cy);
  ctx.moveTo(cx,cy-9);ctx.lineTo(cx,cy+9);
  ctx.stroke();
}

/* Tela inicial fixa/limpa também no fallback Canvas: nunca o mapa. */
function drawHomeBackground(){
  const t=state.time;
  ctx.fillStyle="#0b0618";ctx.fillRect(0,0,VW,VH);
  ctx.fillStyle="rgba(23,11,56,0.72)";ctx.fillRect(0,0,VW,VH*0.55);
  drawGlowCircle(ctx,VW*0.78,VH*0.30,Math.min(VW,VH)*0.72,"#6d28d9",0.34);
  drawGlowCircle(ctx,VW*0.16,VH*0.72,Math.min(VW,VH)*0.55,"#0e7490",0.20);
  for(let i=0;i<150;i++){
    const x=((i*173.3)%VW+VW)%VW,y=((i*97.7)%(VH*0.92)+VH)%(VH*0.92);
    ctx.globalAlpha=(0.35+0.65*Math.abs(Math.sin(t*1.3+i*1.71)))*(i%5===0?0.95:0.55);
    ctx.fillStyle="#dff6ff";ctx.beginPath();
    ctx.arc(x,y,i%17===0?2.1:1.15,0,6.29);ctx.fill();
  }
  ctx.globalAlpha=1;
  const px=VW*0.80,py=VH*0.30,pr=Math.min(VW,VH)*0.27;
  ctx.fillStyle="rgba(76,29,149,0.92)";ctx.beginPath();ctx.arc(px,py,pr,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(124,58,237,0.55)";ctx.beginPath();ctx.arc(px-pr*0.28,py-pr*0.22,pr*0.72,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(196,181,253,0.34)";ctx.beginPath();ctx.arc(px-pr*0.42,py-pr*0.38,pr*0.34,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(125,243,255,0.20)";ctx.beginPath();ctx.ellipse(px,py+pr*0.10,pr*1.38,pr*0.20,0,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(190,205,230,0.55)";ctx.beginPath();ctx.arc(VW*0.10,VH*0.16,17,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(5,2,16,0.72)";ctx.beginPath();ctx.ellipse(VW*0.50,VH*1.04,VW*0.62,VH*0.20,0,0,6.29);ctx.fill();
  ctx.fillStyle="rgba(5,3,16,0.16)";ctx.fillRect(0,0,VW,VH);
}
function render(){
  // WebGL1 completo do gameplay (privado.2): um canvas GL apresenta
  // tudo; qualquer falha/contexto perdido volta ao Canvas 2D abaixo
  // no mesmo quadro, com a simulação intacta.
  if(window.SaltoGLScene&&SaltoGLScene.render())return;
  const glEl=document.getElementById("glGame");
  if(glEl)glEl.classList.add("hidden");
  canvas.classList.remove("hidden");
  ctx.setTransform(DPR,0,0,DPR,0,0);
  if(!(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")){
    drawHomeBackground();
    return;
  }
  // Orçamento de bake: alto SÓ no preload/warmup; ZERO durante a
  // partida (stale/vetor); pequeno fora dela p/ aquecer menus.
  const _bakeNow=_warmupBake||_preloadBake;
  _tileBakeBudget=_bakeNow?512:(_inMatch()?0:2);
  _tileBakeDeadline=(typeof performance!=="undefined"?performance.now():0)+
    (_bakeNow?4000:6);
  _spriteBakeBudget=_bakeNow?1024:(_inMatch()?0:6);
  _spriteBakeDeadline=(typeof performance!=="undefined"?performance.now():0)+
    (_bakeNow?4000:5);
  perfStats.frames++;
  const _perfT0=(perfDebugOn||_diagOn)?performance.now():0;
  let _perfPrev=_perfT0;
  const _mark=(perfDebugOn||_diagOn)?name=>{
    const now=performance.now(),ms=now-_perfPrev;_perfPrev=now;
    if(perfDebugOn)perfSection(name,ms);
    if(_diagOn)_diagMark("render:"+name,ms);
  }:null;
  drawBackground();
  if(_mark)_mark("background");
  const zoom=cameraZoom();
  const shx=state.shake?rand(-state.shake,state.shake):0;
  const shy=state.shake?rand(-state.shake,state.shake):0;
  ctx.save();
  ctx.translate(VW/2+shx,VH/2+shy);
  ctx.scale(zoom,zoom);
  ctx.translate(-state.cam.x,-state.cam.y);
  _viewHW=VW/2/zoom+140;_viewHH=VH/2/zoom+160;
  const inView=_inViewHot;
  // z-order sagrado com tiles: A nave estática (chamas atrás, acentos
  // animados na frente), estruturas, objetivos, B plataformas/paredes
  // estáticas + luzinhas animadas — objectives continua entre os dois
  if(SHIP){
    drawShip("back");
    drawStaticTiles("A",()=>drawShip("static"));
    drawShip("front");
  }
  drawStructures();
  if(_mark)_mark("ship+structures");
  drawObjectives();
  drawStaticTiles("B",()=>{drawPlatforms("static");drawWalls("static");});
  drawPlatforms("anim");
  drawWalls("anim");
  drawDoorsElevators();
  drawInteractives();
  drawTraps(inView);
  if(window.SaltoFeatures&&SaltoFeatures.drawWorld)SaltoFeatures.drawWorld();
  if(_mark)_mark("objectives+platforms+doors+features");
  if(state._labelsSeen)state._labelsSeen.clear();
  else state._labelsSeen=new Set();
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")
    for(const p of state.pickups)if(inView(p.x,p.y))drawPickup(p);
  drawEventZones();
  if(state.mode==="playing"||state.mode==="paused"||state.mode==="ended")
    for(const f of state.fighters)if(inView(f.x,f.y))drawFighter(f);
  drawEventDecoys();
  if(_mark)_mark("pickups+zones+fighters");
  drawBullets(inView);
  // partículas em lote: mesmo cor/alfa/forma = um único path+fill
  _resetGroups(_particleGroups,160);
  for(const p of state.particles){
    if(!inView(p.x,p.y))continue;
    if(p.shape==="rect"){
      ctx.globalAlpha=clamp(p.life/p.maxLife,0,1);
      ctx.fillStyle=p.color;
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot||0);
      ctx.fillRect(-p.size,-p.size*0.62,p.size*2,p.size*1.24);ctx.restore();
      continue;
    }
    const alpha=Math.round(clamp(p.life/p.maxLife,0,1)*10)/10;
    const key=p.color+"|"+alpha+"|"+(p.shape||"dot");
    let group=_particleGroups.get(key);
    if(!group){
      group={color:p.color,alpha,shape:p.shape||"dot",items:[]};
      _particleGroups.set(key,group);
    }
    group.items.push(p);
  }
  for(const group of _particleGroups.values()){
    if(!group.items.length)continue;
    ctx.globalAlpha=group.alpha;
    ctx.beginPath();
    for(const p of group.items){ctx.moveTo(p.x+p.size,p.y);ctx.arc(p.x,p.y,p.size,0,6.29);}
    if(group.shape==="ring"){
      ctx.strokeStyle=group.color;ctx.lineWidth=2.2;ctx.stroke();
    }else{
      ctx.fillStyle=group.color;ctx.fill();
    }
  }
  ctx.globalAlpha=1;
  ctx.textAlign="center";
  _resetGroups(_textGroups,32);
  for(const t of state.texts){
    if(!inView(t.x,t.y))continue;
    let group=_textGroups.get(t.size);
    if(!group){group={size:t.size,items:[]};_textGroups.set(t.size,group);}
    group.items.push(t);
  }
  for(const group of _textGroups.values()){
    if(!group.items.length)continue;
    ctx.font=`900 ${group.size}px system-ui,sans-serif`;
    ctx.strokeStyle="rgba(6,3,18,0.8)";ctx.lineWidth=3.4;
    for(const t of group.items){
      ctx.globalAlpha=clamp(t.life,0,1);
      ctx.strokeText(t.str,t.x,t.y);
      ctx.fillStyle=t.color;ctx.fillText(t.str,t.x,t.y);
    }
  }
  ctx.globalAlpha=1;
  // efeitos de coleta no mundo (anéis e cruzes de cura)
  for(const e of state.fx){
    if(e.t<0||e.kind==="flyWeapon"||!inView(e.x,e.y))continue;
    const t=clamp(e.t/e.dur,0,1);
    if(e.kind==="barrelBlast"){
      // explosão em etapas: clarão -> bola de fogo -> onda de choque ->
      // fumaça subindo + marca de queimado no piso (só primitivas)
      const seed=e.seed||0;
      const flash=clamp(1-t/0.16,0,1);
      if(flash>0){
        ctx.globalAlpha=flash*0.95;ctx.fillStyle="#fff7dd";
        ctx.beginPath();ctx.arc(e.x,e.y,14+t*230,0,6.29);ctx.fill();
        ctx.globalAlpha=flash*0.55;ctx.fillStyle="#ffd76a";
        ctx.beginPath();ctx.arc(e.x,e.y,26+t*330,0,6.29);ctx.fill();
      }
      const fire=clamp(t/0.42,0,1),fireFade=clamp(1-(t-0.34)/0.4,0,1);
      if(fireFade>0){
        for(let i=0;i<9;i++){
          const a=i/9*6.283+seed;
          const dist=(18+fire*72)*(0.72+0.28*Math.sin(seed*3+i*2.7));
          const lx=e.x+Math.cos(a)*dist;
          const ly=e.y+Math.sin(a)*dist*0.78-fire*34;
          const lr=(30-fire*9)*(0.75+0.35*Math.abs(Math.sin(seed+i*1.9)));
          ctx.globalAlpha=0.82*fireFade;
          ctx.fillStyle=i%3?"#e83e0c":"#ff8a2a";
          ctx.beginPath();ctx.arc(lx,ly,lr,0,6.29);ctx.fill();
          ctx.globalAlpha=0.9*fireFade;ctx.fillStyle="#ffd76a";
          ctx.beginPath();ctx.arc(lx,ly-lr*0.18,lr*0.55,0,6.29);ctx.fill();
        }
        ctx.globalAlpha=0.95*fireFade;ctx.fillStyle="#fff3c4";
        ctx.beginPath();ctx.arc(e.x,e.y-fire*26,34-fire*16,0,6.29);ctx.fill();
        // coluna de chama inicial
        if(t<0.34){
          ctx.globalAlpha=0.75*(1-t/0.34);ctx.fillStyle="#ff8a2a";
          ctx.beginPath();
          ctx.moveTo(e.x-24,e.y+28);
          ctx.quadraticCurveTo(e.x-8,e.y-70-t*160,e.x,e.y-118-t*190);
          ctx.quadraticCurveTo(e.x+10,e.y-66-t*150,e.x+24,e.y+28);
          ctx.closePath();ctx.fill();
        }
      }
      const shock=clamp(t/0.55,0,1);
      if(shock<1){
        ctx.globalAlpha=0.75*(1-shock);ctx.strokeStyle="#ffe9c9";
        ctx.lineWidth=5-3*shock;
        ctx.beginPath();ctx.ellipse(e.x,e.y,24+shock*168,
          15+shock*104,0,0,6.29);ctx.stroke();
        ctx.globalAlpha=0.4*(1-shock);ctx.strokeStyle="#7df3ff";ctx.lineWidth=2.4;
        ctx.beginPath();ctx.ellipse(e.x,e.y+4,16+shock*132,
          9+shock*66,0,0,6.29);ctx.stroke();
      }
      const smoke=clamp((t-0.22)/0.78,0,1);
      if(smoke>0){
        for(let i=0;i<7;i++){
          const ph=clamp(smoke*1.25-i*0.07,0,1);
          if(ph<=0)continue;
          const sx=e.x+Math.sin(seed*2+i*2.3)*(16+ph*38);
          const sy=e.y-24-ph*118;
          ctx.globalAlpha=0.42*(1-ph)*(0.5+0.5*smoke);
          ctx.fillStyle=i%2?"#3a3548":"#554a6e";
          ctx.beginPath();ctx.arc(sx,sy,15+ph*27,0,6.29);ctx.fill();
        }
      }
      ctx.globalAlpha=0.5*(1-t);ctx.fillStyle="#12081f";
      ctx.beginPath();ctx.ellipse(e.x,e.y+30,58,9,0,0,6.29);ctx.fill();
      ctx.globalAlpha=1;
    }else if(e.kind==="ring"){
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
  if(_mark)_mark("bullets+particles+fx");
  drawDynamicLighting();
  drawForeground();
  drawEventOverlay();
  if(_mark)_mark("lighting+foreground+overlay");
  drawHUD();
  if(window.SaltoFeatures&&SaltoFeatures.drawScreen)SaltoFeatures.drawScreen();
  if(_mark)_mark("hud+features");
  // arma voando até os cards + mira “+” no ponto de mira
  for(const e of state.fx){
    if(e.kind!=="flyWeapon"||e.t<0)continue;
    const t=clamp(e.t/e.dur,0,1),ease=1-Math.pow(1-t,3);
    const x=lerp(e.sx,VW/2,ease),y=lerp(e.sy,VH-34,ease)-Math.sin(t*Math.PI)*54;
    if(perfFx()>=PERF_CFG.shadowCutFx)drawGlowCircle(ctx,x,y,44,e.color,0.55);
    ctx.save();ctx.translate(x,y);ctx.rotate((1-t)*-0.5);
    drawGunShape(ctx,e.weapon,lerp(1.15,0.62,t),player.look);
    ctx.restore();
  }
  if(state.mode==="playing"&&player.alive&&(aim.active||touch.aimJoy.active||(mouse.seen&&!touch.using))){
    const cp=crosshairPos(),cx=cp.x,cy=cp.y;
    // Mira mínima pedida pelo Gabriel: só um símbolo de mais (+),
    // pequeno e discreto, com contorno escuro para ler em qualquer fundo.
    // Sem elipse/círculo no inimigo (v0.9.2): só o "+" verde com pontinho.
    drawCrossPlus(cx,cy,"rgba(6,3,18,0.82)",5.2);
    // sobre inimigo (LOS/alcance): "+" verde discreto com pontinho central
    if(aimAssistState.onTarget){
      drawCrossPlus(cx,cy,"#69f0ae",2.4);
      ctx.fillStyle="#69f0ae";ctx.beginPath();ctx.arc(cx,cy,1.7,0,6.29);ctx.fill();
    }else{
      drawCrossPlus(cx,cy,(aim.active||touch.aimJoy.firing)?"#ffb35c":"#d9fbff",2.4);
    }
  }
}
// ---------------------------------------------------------------- loop principal
// Frame pacing 60 estável (privado.3): simulação fixa de 60Hz com
// acumulador (cap 3 passos, backlog descartado — sem espiral) +
// interpolação visual só do último passo (sem ghost). Em tela
// >=100Hz apresenta por deadline temporal de 60 FPS (nunca paridade
// de rAF); em 90/60Hz apresenta no refresh com interpolação. Listas
// e objetos de interpolação/estatística são reutilizados: zero
// spread/Map/sort/alocação por frame neste caminho.
let lastTs=performance.now(), menuPan=0;
const SIM_STEP=1/60;
let _simAcc=0,_rafCount=0,_lastRenderTs=0,_nextRenderDeadline=0;
const _interpList=[],_interpMoved=[];
const _interpCam={x:0,y:0,view:0};
let _interpFeatureList=null,_interpFeatureFresh=false;
function _collectInterp(){
  _interpList.length=0;
  for(const o of state.fighters)_interpList.push(o);
  for(const o of state.bullets)_interpList.push(o);
  for(const o of state.particles)_interpList.push(o);
  for(const o of state.texts)_interpList.push(o);
  for(const o of state.fx)_interpList.push(o);
  if(window.SaltoFeatures&&SaltoFeatures.interpObjects){
    if(!_interpFeatureFresh){
      _interpFeatureList=SaltoFeatures.interpObjects();
      _interpFeatureFresh=true;
    }
    if(_interpFeatureList)
      for(const o of _interpFeatureList)_interpList.push(o);
  }
  return _interpList;
}
function _clearInterpValidity(){
  const lists=[state.fighters,state.bullets,state.particles,
    state.texts,state.fx];
  for(const list of lists)for(const o of list)if(o)o._pvalid=false;
  state.cam._px=null;state.cam._py=null;state.cam._pview=null;
  _interpFeatureFresh=false;
}
function _snapshotInterp(){
  for(const o of _collectInterp()){
    if(o&&Number.isFinite(o.x)&&Number.isFinite(o.y)){
      o._px=o.x;o._py=o.y;o._pvalid=true;
    }
  }
  state.cam._px=state.cam.x;state.cam._py=state.cam.y;
  state.cam._pview=state.cam.view;
}
function _applyInterp(alpha){
  if(alpha>=0.999)return false;
  _interpMoved.length=0;
  for(const o of _collectInterp()){
    if(!o||!o._pvalid)continue;
    const dx=o.x-o._px,dy=o.y-o._py;
    if(Math.abs(dx)>220||Math.abs(dy)>220)continue; // salto brusco/respawn
    if(dx===0&&dy===0)continue;
    _interpMoved.push(o,o.x,o.y);
    o.x=o._px+dx*alpha;o.y=o._py+dy*alpha;
  }
  _interpCam.x=state.cam.x;_interpCam.y=state.cam.y;
  _interpCam.view=state.cam.view;
  if(state.cam._px!=null&&Math.abs(_interpCam.x-state.cam._px)<400){
    state.cam.x=state.cam._px+(_interpCam.x-state.cam._px)*alpha;
    state.cam.y=state.cam._py+(_interpCam.y-state.cam._py)*alpha;
    if(state.cam._pview)
      state.cam.view=state.cam._pview+
        (_interpCam.view-state.cam._pview)*alpha;
  }
  return true;
}
function _restoreInterp(saved){
  _interpFeatureFresh=false;
  if(!saved)return;
  for(let i=0;i<_interpMoved.length;i+=3){
    _interpMoved[i].x=_interpMoved[i+1];
    _interpMoved[i].y=_interpMoved[i+2];
  }
  _interpMoved.length=0;
  state.cam.x=_interpCam.x;state.cam.y=_interpCam.y;
  state.cam.view=_interpCam.view;
}
// p95 sem sort frequente nem alocação: anel de intervalos + cópia em
// Float32Array reutilizado, ordenado a cada 30 quadros apresentados.
let _fsRingIdx=0,_fsRingCount=0;
const _p95Buf=new Float32Array(120);
function _frameStats(presentedDt){
  const fs=window.__saltoFrameStats||(window.__saltoFrameStats={});
  if(!fs.intervals)fs.intervals=[];
  if(fs.p95==null)fs.p95=16.7;
  fs.intervals[_fsRingIdx]=presentedDt*1000;
  _fsRingIdx=(_fsRingIdx+1)%120;
  if(_fsRingCount<120)_fsRingCount++;
  if(_fsRingCount>=20&&perfState.renders%30===0){
    for(let i=0;i<_fsRingCount;i++)_p95Buf[i]=fs.intervals[i];
    const sorted=_p95Buf.subarray(0,_fsRingCount).sort();
    fs.p95=sorted[Math.min(_fsRingCount-1,
      Math.floor(_fsRingCount*0.95))];
  }
  return fs;
}
function _diagFrameEnd(fs,presentedDt,workMs,updateMs,renderMs,steps){
  if(!_diagOn||!_diagRef.frameEnd)return;
  try{_diagFrameEndInner(fs,presentedDt,workMs,updateMs,renderMs,steps);}
  catch(e){ // métrica quebrada nunca pode zerar a coleta de quadros
    try{_diagRef.frameEnd({dtMs:presentedDt*1000,workMs:workMs,
      updateMs:updateMs,renderMs:renderMs,simSteps:steps});}catch(e2){}
  }
}
function _diagFrameEndInner(fs,presentedDt,workMs,updateMs,renderMs,steps){
  const m=_diagMetrics,gl=webglIsActive();
  const bakes=perfStats.spriteBake+perfStats.tileBake+
    perfStats.contourBake+perfStats.maskBake+perfStats.gunBake+
    perfStats.equipmentBake;
  m.dtMs=presentedDt*1000;m.workMs=workMs;
  m.updateMs=updateMs;m.renderMs=renderMs;
  m.entities=state.fighters.length;
  m.bullets=state.bullets.length;
  m.particles=state.particles.length;
  m.drawCalls=gl?(fs.drawCalls||0):0;
  m.uploads=gl?(fs.uploads||0):0;
  m.uploadKB=gl?(fs.uploadKB||0):0;
  m.quads=gl?(fs.quads||0):0;
  m.bakes=Math.max(0,bakes-_diagPrevBakes);_diagPrevBakes=bakes;
  m.cacheMB=Math.round((tileCaches.A.bytes+tileCaches.B.bytes+
    tileCaches.F.bytes+fighterSpriteCache.bytes+
    spriteContourCache.bytes+spriteTintCache.bytes+
    contourSpriteCache.bytes+auraMaskCache.bytes+
    _gunSpriteCache.bytes+_glowCache.bytes)/104857.6)/10;
  m.zoom=Math.round(cameraZoom()*1000)/1000;
  m.cameraView=Math.round(cameraViewCurrent);
  m.simSteps=steps;
  m.skippedRenders=Math.max(0,perfState.skippedRenders-_diagPrevSkipped);
  _diagPrevSkipped=perfState.skippedRenders;
  m.fxScale=Math.round(perfFx()*100)/100;
  m.dpr=Math.round(DPR*100)/100;
  _diagRef.frameEnd(m);
}
function frame(ts){
  requestAnimationFrame(frame);
  const frameStart=performance.now();
  let rawDt=(ts-lastTs)/1000;lastTs=ts;
  if(!(rawDt>0)||rawDt>0.5)rawDt=SIM_STEP;
  // detecta o refresh real pelos intervalos curtos sustentados
  if(rawDt<0.011){
    perfState._hzVotes=(perfState._hzVotes||0)+1;
    if(perfState._hzVotes>=3)perfState.refreshHz=120;
  }else if(rawDt<0.0135){
    if(perfState.refreshHz<90)perfState.refreshHz=90;
    perfState._hzVotes=0;
  }else perfState._hzVotes=0;
  _rafCount++;
  // Pacing por DEADLINE temporal, nunca por paridade de rAF: em tela
  // >=100Hz mira 60 FPS estáveis com fase preservada; se um quadro
  // atrasar muito, rebasa o deadline (sem rajada de recuperação).
  if(perfState.refreshHz>=100){
    if(_nextRenderDeadline&&ts<_nextRenderDeadline-1.5){
      perfState.skippedRenders++;
      return;
    }
    _nextRenderDeadline=Math.max(ts,_nextRenderDeadline||ts)+1000/60;
  }
  const presentedDt=_lastRenderTs?(ts-_lastRenderTs)/1000:SIM_STEP;
  _lastRenderTs=ts;
  if(presentedDt>0)
    state.fps=lerp(state.fps,1/Math.max(presentedDt,0.001),0.12);
  perfState.renderFps=state.fps;
  const fs=_frameStats(presentedDt);
  _diagLookup();
  if(_diagOn&&_diagRef.frameStart)_diagRef.frameStart(ts);
  let updateMs=0,renderMs=0,steps=0;
  if(state.mode==="playing"){
    _simAcc+=Math.min(presentedDt,0.1);
    const u0=performance.now();
    _diagBegin("update");
    while(_simAcc>=SIM_STEP&&steps<3){
      // snapshot ANTES DE CADA passo: o estado anterior válido é o de
      // antes do ÚLTIMO passo (sem ghost/atraso de vários passos).
      _snapshotInterp();
      update(SIM_STEP);
      _simAcc-=SIM_STEP;steps++;perfState.simSteps++;
      if(state.mode!=="playing")break;
    }
    _diagEnd("update");
    updateMs=performance.now()-u0;
    if(steps===3&&_simAcc>=SIM_STEP)_simAcc=0; // sem espiral da morte
    const alpha=clamp(_simAcc/SIM_STEP,0,1);
    const saved=_applyInterp(alpha);
    const r0=performance.now();
    _diagBegin("render");
    render();
    if(state.mode==="customize")drawCustomizePreview();
    _diagEnd("render");
    renderMs=performance.now()-r0;
    _restoreInterp(saved);
  }else{
    _simAcc=0;
    const dt=Math.min(presentedDt,1/30);
    const u0=performance.now();
    _diagBegin("update");
    updateCameraView(dt);
    const mode=state.mode;
    if(mode==="menu"||mode==="splash"||mode==="mapSelect"||
       mode==="modeSelect"||mode==="customize"||mode==="campaign"||
       mode==="profile"||mode==="localMulti"||mode==="dialogue"){
      state.time+=dt;menuPan+=dt*0.07;
      state.cam.x=WORLD.w/2+Math.sin(menuPan)*820;
      state.cam.y=850+Math.sin(menuPan*1.7)*260;
      for(const p of state.particles){
        p.life-=dt;
        if(p.life>0){p.x+=p.vx*dt;p.y+=p.vy*dt;}
      }
      compactInPlace(state.particles,p=>p.life<=0,recycleParticle);
      if(Math.random()<dt*6)
        spawnParticle(state.cam.x+rand(-800,800),state.cam.y+rand(-340,340),
          rand(-16,16),rand(-26,-8),rand(1.4,2.6),2.6,"#7df3ff",rand(1.4,2.8),0);
    }
    _diagEnd("update");
    updateMs=performance.now()-u0;
    const r0=performance.now();
    _diagBegin("render");
    render();
    if(state.mode==="customize")drawCustomizePreview();
    _diagEnd("render");
    renderMs=performance.now()-r0;
  }
  perfState.renders++;
  fs.updateMs=lerp(fs.updateMs||0,updateMs,0.15);
  fs.renderMs=lerp(fs.renderMs||0,renderMs,0.15);
  const workMs=performance.now()-frameStart;
  updatePerfQuality(Math.min(presentedDt,0.1),workMs);
  _diagFrameEnd(fs,presentedDt,workMs,updateMs,renderMs,steps);
}

// ---------------------------------------------------------------- início
resetMatch();
applyControlSettings();
showBest();
syncSettingsUI();
resize();
diagInit(); // versão + contexto inicial (mapa/modo/qualidade/renderer)
requestAnimationFrame(frame);

// ---- ganchos de captura (prévias futuras da frente B) ----
// Cenas determinísticas p/ screenshot headless: personalização nos dois
// gêneros e gameplay pausado em cada mapa. Não gera prévia sozinho —
// quem captura chama stageCaptureScene(id) e fotografa a tela.
const CAPTURE_SCENES=[
  {id:"personalizacao-feminino",kind:"customize",gender:"f"},
  {id:"personalizacao-masculino",kind:"customize",gender:"m"},
].concat(MAPS.map(m=>({id:"mapa-"+m.id,kind:"map",map:m.id})));
function stageCaptureScene(id){
  const scene=CAPTURE_SCENES.find(c=>c.id===id);
  if(!scene)return null;
  if(scene.kind==="customize"){
    switchGender(scene.gender);
    openCustomize();
  }else{
    startGame(scene.map,"arena");
    state.time=12.34; // fundo/eventos determinísticos p/ a foto
    state.cam.x=WORLD.w/2;state.cam.y=850;
    state.mode="paused";
  }
  return {id:scene.id,kind:scene.kind,mode:state.mode,
    map:currentMap.id,gender:settings.custom.gender,
    character:settings.custom.character,skin:settings.custom.skin};
}

// Gancho de teste (headless): expõe estado e ações sem afetar o jogo
window.__SALTO__={
  state,settings,WEAPONS,WEAPON_ORDER,WORLD,MATCH,MAPS,
  get PLATFORMS(){return PLATFORMS;},
  get SHIP(){return SHIP;},get doors(){return state.doors;},
  get walls(){return state.walls;},
  get elevators(){return state.elevators;},get interactives(){return state.interactives;},
  get currentMap(){return currentMap;},
  loadMap,mapById,openMapSelect,openModeSelect,openCustomize,finishSplash,breakWeapon,setAimMode,updateAimJoystick,resetAimJoystick,
  MODES,modeById,MAP_EVENTS,triggerEvent,eventProgress,drawEventBanner,drawEventOverlay,
  EVENT_WARN_DUR,EVENT_INTENSITY,eventIntensity,eventDefById,pickMapEvent,activeEvent,
  hasRoofAt,eventZoneAt,eventSheltered,fighterEventEffect,eventBotGoal,eventAimOffset,
  eventAimErrorMul,envDrain,explodeCrystal,drawEventZones,drawEventDecoys,drawEventWorld,
  gravityAt,insideShip,windAt,explodeBarrel,placeDefendZone,
  mapWalls,shipWalls,lineOfSight,doorSensorState,doorSolidRect,drawWalls,drawDoorsElevators,updateDoorsElevators,elevatorDeckYs,elevatorPanelPos,nearestElevatorPanel,callElevator,elevatorCallState,
  auraState,characterOutlinePoints,fighterSilhouettePoints,traceSilhouettePath,
  weaponCardLayout,
  CUSTOM_COLORS,CUSTOM_OPTIONS,DEFAULT_CUSTOM,sanitizeCustom,setCustom,randomizeCustom,applyCustom,renderCustomizeControls,buildWallIndex,lineOfSight,
  CHARACTER_IDS,CHARACTER_LABELS,SKIN_IDS,SKIN_DEFS,PRIMARY_TO_SKIN,ROSTER,
  FEMALE_SKIN_IDS,FEMALE_SKIN_DEFS,skinDefOf,
  GENDERS,GENDER_LABELS,FEMALE_CHARACTERS,MALE_CHARACTERS,MALE_SKIN_IDS,
  genderCharacters,genderSkins,genderOutfitCount,skinGender,lookGender,
  isLookGenderCoherent,genderCounterpartCharacter,sanitizeLoadouts,
  switchGender,switchCharacter,storeCurrentLoadout,
  MAP_READABILITY,readabilityFor,muteColor,muteRgba,worldLabelOnce,
  drawBackground,drawHomeBackground,drawPlatforms,CAPTURE_SCENES,stageCaptureScene,
  TRAPS,TRAP_TYPES,TRAP_CYCLE,TRAP_DEFS_BY_MAP,setupTraps,ensureTraps,updateTraps,drawTraps,
  trapPhaseAt,trapClock,trapsForMap,trapContains,trapBotAvoidance,NAV,navGraph,navNodeAt,navRoute,navPlan,
  fighterRigPose,fighterAnimState,rigOutlinePoints,drawRigFigure,charPalette,
  CHAR_DESIGN,CHAR_SOLE_Y,CHAR_HEAD_TOP,makePreviewFighter,makeFighter,
  drawCharacterPortrait,drawCharacterHero,
  characterOf,skinOf,drawFighter,drawFighterBody,
  drawAura,auraOutlinePoints,drawPickup,drawPickupPedestal,fighterMaskCanvas,drawMaskContour,drawShip,drawMapPreview,playerMarkerGeometry,drawPlayerMarker,MOVE_SPEEDS,drawCustomizePreview,crosshairPos,vibrate,startWave,drawDynamicLighting,drawGunShape,GUN_BODY,
  startGame,queueStartGame,cancelMatchLoading,setMatchLoadingProgress,pickupPointSafe,sanitizePickupPoints,pauseGame,resumeGame,damage,swapWeapon,selectWeapon,giveWeapon,ownedWeapons,update,updateInteractives,
  jump,moveFighter,WORLD,resetAllInputs,endMatch,tryShoot,nearestEnemy,respawnPickup,startReload,reloadProgress,MAX_WEAPONS,weaponUsable,weaponUtility,weakestWeapon,trimInventory,switchToUsableWeapon,reloadBarRect,drawReloadBar,backgroundAnimState,drawStructures,
  fighterGunPose,fighterRunPose,advanceRunPhase,WEAPON_MUZZLE_X,WEAPON_SPAWN_AHEAD,
  FIGHTER_GUN_SCALE,GUN_ORIGIN_AHEAD,WEAPON_GRIPS,weaponGrips,WEAPON_VISUAL,weaponVisual,botWeaponAllowed,
  cameraZoom,setCamera,save,playerRank,totalAmmo,updateCards,touch,keys,aim,mouse,
  CAMERA_VIEWS,CAMERA_VIEW_MIN,CAMERA_VIEW_MAX,clampCameraView,cameraPresetForView,
  setCameraView,updateCameraView,cameraViewState,cameraViewLabel,cameraConeFactor,
  cameraPinch,cancelCameraPinch,activePointers,isPinchAreaPoint,pointOverHudOrCards,
  showCameraIndicator,hideCameraIndicator,syncCameraUI,
  CAMERA_CFG,cameraBounds,cameraTarget,updateCamera,
  DIFFICULTY,DIFFICULTY_ORDER,difficultyConfig,effectiveDifficultyId,setDifficulty,
  AIM_ASSIST_LEVELS,aimAssistConfig,difficultyAllowedForAssist,assistDifficultyComboValid,
  requestAimAssist,applyAimAssistChoice,syncDifficultyUI,syncAimAssistUI,
  showGameModal,closeGameModal,gameModalOpen,confirmExitGame,exitGame,handleAndroidBack,visibleScreenId,
  goMenu,openSettings,closeSettings,openLayoutEditor,closeLayoutEditor,pauseGame,resumeGame,
  get layoutEditing(){return layoutEditing;},
  get exitRequested(){return exitRequested;},get gameModal(){return gameModalState;},
  AIM_ASSIST,aimJoyCurve,aimAssistCandidate,aimAssistCandidateFor,applyAimAssist,crosshairOnTarget,updateLocalAim,botThink,
  predictIntercept,aimDynamicCone,aimHitChance,assistWeaponRules,assistConfigFor,shooterAssistLevel,
  segSegDist,assistGrazeHit,releaseAimLock,updateAssistKinematics,perfState,perfFx,
  PERF_CFG,perfShadow,updatePerfQuality,applyPendingPerfQuality,
  viewRect,resize,fixTileScaleForMatch,tileScaleBucket,
  // privado.3: preload p/ cena GL + trava de bake em gameplay.
  // preloadFighterSprites(opts?) -> {baked,hits,count,entries,stopped}
  // (entries: sprites do roster p/ upload). setPreloadBake(true)
  // libera bake só durante um preload síncrono da cena.
  preloadFighterSprites,preloadEquipmentSprites,
  setPreloadBake(on){
    _preloadBake=!!on;_warmupBake=!!on;
    if(on){_spriteBakeBudget=4096;_tileBakeBudget=4096;}
    return _bakeAllowed();
  },
  bakeAllowed:_bakeAllowed,inMatch:_inMatch,
  diagContext,diagInit,GAME_VERSION,
  perfStats,perfDebugOn,tileCacheStats,drawStaticTiles,
  fighterSprite,fighterSpriteStats,fighterLod,drawStarfield,planetSprite,
  render,warmupRenderCaches,eventBotGoal,lineOfSight,hasRoofAt,eventShelterPoints,
  measureTextCached,linGrad,radGrad,drawGlow,drawGlowCircle,glowSprite,
  makeLru,contourSprite,spawnBullet,allocBullet,recycleBullet,
  spawnParticle,spawnFx,compactInPlace,rankedFighters,
  webgl:{status:webglStatus,setEnabled:webglSetEnabled,
    drawBackground:webglDrawBackground,isActive:webglIsActive},
  get DPR(){return DPR;},get VW(){return VW;},get VH(){return VH;},
  BALANCE,isHumanFighter,botAimErrorAmp,rollBotAimError,botExtraSpread,botDamageToHumanMul,
  lanTeamPlan,lanRelationNow,isTeamMatch,isFriendlyFighter,teamForIndex,
  HUMAN_SURVIVAL,breakSpawnImmunity,applyHumanSpawn,isLanGuest,updateFighterTimers,spawnFighter,
  SWORD_DEFS,SWORD_IDS,sanitizeSwordModel,swordDef,swordModelFor,swordStyle,botSwordStyle,
  get aimLock(){return aimLock;},
  get aimAssist(){return aimAssistState;},
  get camSmooth(){return camSmooth;},
  setControlScheme,resetLayout,openSettings,closeSettings,openLayoutEditor,closeLayoutEditor,
  controlsForScheme,applyControlSettings,refreshTouchUI,playerMoveInput,updateAimFromScreen,
  initAudio,audioStats,
  get layoutEditing(){return layoutEditing;},
  get settingsFrom(){return settingsFrom;},
  get audio(){return {ctx:AC?AC.state:null,musicSteps:audioStats.musicSteps,shots:audioStats.shots,
    musicGain:musicGain?musicGain.gain.value:0};},
  get player(){return player;},
  get features(){return window.SaltoFeatures||null;},
  version:GAME_VERSION,
};
if(new URLSearchParams(location.search).get("autostart")==="1"){finishSplash();startGame();}

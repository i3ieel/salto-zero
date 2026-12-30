"use strict";
/* SALTO ZERO — cena WebGL1 v3 (beta oficial).
   Mesma simulação/mecânicas/visual/save; muda só a apresentação.
   Arquitetura: preloadMatch() síncrono assa/sobe TODO o working-set
   da partida (fundo, chunks do mapa inteiro A/B, frente da nave
   decomposta em primitivas, estruturas, portas/elevadores,
   interativos, armadilhas, pickups, equipamentos, banco de poses
   dos lutadores, glifos/textos, HUD) ANTES do combate. Em
   playing/paused/ended o gameplayLock fica ligado e os orçamentos
   de bake são ZERO: capture/textEntry/GL.texture só devolvem
   pré-assado/stale ou primitivas — nunca bake, upload, canvas novo
   nem getImageData durante o gameplay. Escala de captura FIXA por
   qualidade (zoom/pinça não re-assam nada; LOD de lutador/equipamento
   travado no normal). Se o GL falhar, render() volta ao Canvas 2D. */
(function(){
const GL=window.SaltoGL;
if(!GL)return;
const cam={zoom:1,shx:0,shy:0};
const diag={enabled:false};
try{
  diag.enabled=new URLSearchParams(location.search).get("diag")==="1"||
    localStorage.getItem("salto-zero-diag")==="1";
}catch(e){}
window.SaltoGLDiag=diag;

/* ---------- escalas fixas por qualidade (nunca por zoom/pinça) ---------- */
function isPerf(){return settings.quality==="performance";}
function captureScale(){return isPerf()?1.0:1.32;}   // portas/traps/pickups…
function tileScaleFixed(){return isPerf()?0.75:0.92;} // chunks A/B do mapa
function structScale(){return isPerf()?0.82:1.0;}    // estruturas (fundo)
function scaleBucket(){return captureScale();}       // compat interna

/* ---------- estado do preload ---------- */
const PL={
  active:false,        // dentro de preloadMatch (bake permitido)
  done:false,          // working-set da assinatura atual pronto
  sig:"", bgSig:"", gen:-1, mapId:"",
  stats:null,          // {textures,bakes,uploads,ms,missing,...}
  missing:0, missingBy:{},
};
function miss(cat){
  PL.missing++;
  PL.missingBy[cat]=(PL.missingBy[cat]||0)+1;
}
const _staleByPrefix=new Map();
function rememberStale(prefix,key){_staleByPrefix.set(prefix,key);}
function captureStale(prefix){
  const k=_staleByPrefix.get(prefix);
  if(!k)return null;
  const e=GL.cache.get(k)||GL.large.get(k);
  return e&&GL.valid(e)?e:null;
}
function texHit(key){
  const e=GL.cache.get(key)||GL.large.get(key);
  if(e&&GL.valid(e)){
    e.last=GL.stats.frames;e.wsGen=GL.wsGen;GL.stats.cacheHit++;
    return e;
  }
  return null;
}

/* ---------- primitivas mundo->tela (sem arrays temporários) ---------- */
function sx(x){return (x-state.cam.x)*cam.zoom+VW/2+cam.shx;}
function sy(y){return (y-state.cam.y)*cam.zoom+VH/2+cam.shy;}
function inViewW(x,y,m){
  const hw=VW/2/cam.zoom+(m||160),hh=VH/2/cam.zoom+(m||160);
  return Math.abs(x-state.cam.x)<hw&&Math.abs(y-state.cam.y)<hh;
}
const _quadOpts={alpha:1};
function quadW(tex,x,y,w,h,opts){
  if(!tex)return;
  GL.quad(tex,sx(x),sy(y),w*cam.zoom,h*cam.zoom,opts||_quadOpts);
}
const _clipOpts={alpha:1,uvRect:[0,0,0,0]};
function clipQuadS(tex,x,y,w,h,alpha){
  if(!tex)return;
  const x0=Math.max(0,x),y0=Math.max(0,y);
  const x1=Math.min(VW,x+w),y1=Math.min(VH,y+h);
  if(x1<=x0||y1<=y0)return;
  if(x0===x&&y0===y&&x1===x+w&&y1===y+h){
    _glyphOpts.alpha=alpha==null?1:alpha;_glyphOpts.color=null;
    GL.quad(tex,x,y,w,h,_glyphOpts);_glyphOpts.alpha=1;return;
  }
  const fu0=(x0-x)/w,fu1=(x1-x)/w,fv0=(y0-y)/h,fv1=(y1-y)/h;
  _clipOpts.alpha=alpha==null?1:alpha;
  _clipOpts.uvRect[0]=tex.u0+(tex.u1-tex.u0)*fu0;
  _clipOpts.uvRect[1]=tex.v0+(tex.v1-tex.v0)*fv0;
  _clipOpts.uvRect[2]=tex.u0+(tex.u1-tex.u0)*fu1;
  _clipOpts.uvRect[3]=tex.v0+(tex.v1-tex.v0)*fv1;
  GL.quad(tex,x0,y0,x1-x0,y1-y0,_clipOpts);
}
function rectW(x,y,w,h,color,alpha,blend){
  GL.rect(sx(x),sy(y),w*cam.zoom,h*cam.zoom,color,alpha,blend);
}
function roundRectW(x,y,w,h,r,color,alpha,blend){
  GL.roundRect(sx(x),sy(y),w*cam.zoom,h*cam.zoom,r*cam.zoom,color,alpha,blend);
}
function lineW(x1,y1,x2,y2,width,color,alpha,blend){
  GL.line(sx(x1),sy(y1),sx(x2),sy(y2),Math.max(0.6,width*cam.zoom),
    color,alpha,blend);
}
function circleW(x,y,r,color,alpha,blend){
  GL.circle(sx(x),sy(y),r*cam.zoom,color,alpha,blend);
}
function ellipseW(x,y,rx,ry,color,alpha,blend){
  GL.ellipse(sx(x),sy(y),rx*cam.zoom,ry*cam.zoom,color,alpha,blend);
}
function ringW(x,y,rx,ry,width,color,alpha,blend){
  GL.ring(sx(x),sy(y),rx*cam.zoom,ry*cam.zoom,width*cam.zoom,
    color,alpha,blend);
}
/* polyW transforma os pontos NO LUGAR (sem .map/alocação): quem chama
   passa literais descartáveis ou arrays já em coordenadas de tela
   via polyS. */
function polyW(pts,color,alpha,blend){
  for(let i=0;i<pts.length;i++){
    const p=pts[i];p[0]=sx(p[0]);p[1]=sy(p[1]);
  }
  GL.poly(pts,color,alpha,blend);
}
function glowW(x,y,r,color,alpha){
  GL.glow(sx(x),sy(y),r*cam.zoom,r*cam.zoom,color,alpha,GL.BLEND.ADD);
}
function dashedEllipseW(x,y,rx,ry,color,alpha,width,dash,offset){
  const circ=Math.PI*(rx+ry);
  let n=Math.floor(circ/(dash*2));
  if(n<10)n=10;else if(n>64)n=64;
  const step=Math.PI*2/n,arc=(dash/circ)*Math.PI*2;
  for(let i=0;i<n;i++){
    const a0=i*step+offset,a1=a0+arc;
    lineW(x+Math.cos(a0)*rx,y+Math.sin(a0)*ry,
      x+Math.cos(a1)*rx,y+Math.sin(a1)*ry,width,color,alpha);
  }
}
function dashedCircleW(x,y,r,color,alpha,width,dash,offset){
  dashedEllipseW(x,y,r,r,color,alpha,width,dash,offset);
}
function dashedEllipseS(x,y,rx,ry,color,alpha,width,dash,offset){
  const circ=Math.PI*(rx+ry);
  let n=Math.floor(circ/(dash*2));
  if(n<10)n=10;else if(n>72)n=72;
  const step=Math.PI*2/n,arc=(dash/circ)*Math.PI*2;
  for(let i=0;i<n;i++){
    const a0=i*step+offset,a1=a0+arc;
    GL.line(x+Math.cos(a0)*rx,y+Math.sin(a0)*ry,
      x+Math.cos(a1)*rx,y+Math.sin(a1)*ry,width,color,alpha);
  }
}

/* ---------- captura vetorial -> textura (SÓ no preload) ---------- */
function capture(key,bounds,scale,draw,opts){
  opts=opts||{};
  const hit=texHit(key);
  if(hit)return hit;
  if(!PL.active){
    if(opts.stalePrefix)return captureStale(opts.stalePrefix);
    miss("capture:"+String(key).split("|")[0]);
    return null;
  }
  scale=Math.min(scale,2048/bounds.w,2048/bounds.h);
  const tex=GL.texture(key,()=>{
    const cv=makeCanvas(bounds.w*scale,bounds.h*scale);
    const g=cv.getContext("2d");
    g.imageSmoothingEnabled=true;
    g.scale(scale,scale);g.translate(-bounds.x,-bounds.y);
    const prevCtx=ctx,prevCull=_cullOverride;
    ctx=g;
    _cullOverride={l:bounds.x,r:bounds.x+bounds.w,
      t:bounds.y,b:bounds.y+bounds.h};
    try{draw();}finally{ctx=prevCtx;_cullOverride=prevCull;}
    return cv;
  },{budget:false,large:!!opts.large,kind:opts.kind,
     stalePrefix:opts.stalePrefix||undefined});
  if(tex&&opts.stalePrefix)rememberStale(opts.stalePrefix,key);
  return tex;
}
function uploadCanvas(key,cv,opts){
  opts=opts||{};
  const hit=texHit(key);
  if(hit)return hit;
  if(!PL.active||!cv){
    if(!PL.active)miss("upload:"+String(key).split("|")[0]);
    return null;
  }
  const tex=GL.upload(key,cv,{large:!!opts.large,kind:opts.kind,
    stalePrefix:opts.stalePrefix||undefined});
  if(tex&&opts.stalePrefix)rememberStale(opts.stalePrefix,key);
  return tex;
}

/* ---------- texto: glifos pré-assados + strings estáticas ---------- */
const _measureCv=document.createElement("canvas");
const _measureCtx=_measureCv.getContext("2d");
const GLYPH_MASTERS=[11,13,16,20,28];
const GLYPH_CHARS=
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"+
  "ÀÁÂÃÇÈÉÊÌÍÎÒÓÔÕÙÚÛÜàáâãçèéêìíîòóôõùúûü"+
  "0123456789 .,;:!?+-/%()·ºª'…_=<>|[]#@&*°"+
  "◆◎⚠▸→←↑↓★⌁⚙⚡♨∞≫↻⬢✹⌖◐▲▼⇅✦♥✓✗";
const GLYPH_BIG=
  "ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÇÈÉÊÌÍÎÒÓÔÕÙÚÛÜ"+
  "0123456789 .,;:!?+-/%()·ºª'…◆◎⚠★∞";
const GLYPH_STROKE=
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"+
  "ÀÁÂÃÇÈÉÊÌÍÎÒÓÔÕÙÚÛÜàáâãçèéêìíîòóôõùúûü0123456789 .,;:!?+-/%()·ºª'…";
const GLYPH_EMOJI="💎🧲🔊🐙👁👥🌊🚀💥🔥🌧❄🏜🫧🏚🌃🌌☀🪐☄";
const _glyphs=new Map();       // master|weight|ch -> {tex,adv,pad,ss,h}
const _glyphStroke=new Map();  // master|ch -> idem (contorno)
const _staticText=new Map();   // chave completa -> {tex,tw,pad,ss,h}
const _widthCache=new Map();
function glyphMaster(size){
  let best=GLYPH_MASTERS[0],bd=1e9;
  for(const m of GLYPH_MASTERS){
    const d=Math.abs(Math.log(m/size));
    if(d<bd){bd=d;best=m;}
  }
  return best;
}
function glyphWeight(weight,size){
  if(weight<=700)return 700;
  if(weight===800&&size<=11.5)return 700;
  return 900;
}
function isTintable(ch){
  const c=ch.codePointAt(0);
  return c<0x2500; // letras/dígitos/pontuação/símbolos monocromáticos
}
function bakeGlyph(ch,master,weight,stroke){
  const SS=2;
  const key=(stroke?"gs|":"g|")+master+"|"+weight+"|"+ch;
  const map=stroke?_glyphStroke:_glyphs;
  const mkey=master+"|"+weight+"|"+ch;
  if(map.has(mkey)){
    const hit=map.get(mkey);
    if(hit&&GL.valid(hit.tex)){GL.touch(hit.tex);return hit;}
    map.delete(mkey); // textura reciclada: re-assar no preload
  }
  _measureCtx.font=weight+" "+master+"px system-ui,sans-serif";
  const adv=Math.max(1,_measureCtx.measureText(ch).width);
  const pad=Math.ceil(master*0.34)+3;
  const cv=makeCanvas((adv+pad*2)*SS,Math.ceil(master*1.5)*SS);
  const g=cv.getContext("2d");
  g.scale(SS,SS);
  g.font=weight+" "+master+"px system-ui,sans-serif";
  g.textAlign="left";g.textBaseline="alphabetic";
  if(stroke){
    g.strokeStyle="#ffffff";
    g.lineWidth=Math.max(2,master*0.22);
    g.lineJoin="round";
    g.strokeText(ch,pad,master*1.08);
  }else{
    g.fillStyle="#ffffff";
    g.fillText(ch,pad,master*1.08);
  }
  const tex=uploadCanvas(key,cv,{kind:"t"});
  const entry=tex?{tex:tex,adv:adv,pad:pad,ss:SS,
    w:cv.width/SS,h:cv.height/SS,tint:isTintable(ch)}:null;
  if(entry)map.set(mkey,entry);
  return entry;
}
function preloadGlyphs(){
  const combos=[[11,700],[11,900],[13,900],[16,900],
    [20,900],[28,900]];
  for(const combo of combos){
    const chars=combo[0]>=28?GLYPH_BIG:GLYPH_CHARS;
    for(const ch of chars)bakeGlyph(ch,combo[0],combo[1],false);
    if(combo[0]<=16||combo[0]===28)
      for(const ch of GLYPH_EMOJI)bakeGlyph(ch,combo[0],combo[1],false);
  }
  for(const ch of GLYPH_STROKE)bakeGlyph(ch,16,900,true);
}
function glyphFor(ch,size,weight,stroke){
  const master=glyphMaster(size);
  const w=glyphWeight(weight,size);
  const map=stroke?_glyphStroke:_glyphs;
  let e=map.get(master+"|"+w+"|"+ch);
  if(!e&&stroke)e=map.get("16|900|"+ch);
  if(!e&&!stroke)e=map.get(master+"|900|"+ch)||map.get(master+"|700|"+ch);
  return e||null;
}
function textWidth(text,size,weight){
  const key=weight+"|"+size+"|"+text;
  let w=_widthCache.get(key);
  if(w!=null)return w;
  w=0;
  for(const ch of text){
    if(ch===" "){w+=size*0.32;continue;}
    const e=glyphFor(ch,size,weight||900,false);
    w+=e?e.adv*(size/glyphMaster(size)):size*0.6;
  }
  if(_widthCache.size>768)_widthCache.clear();
  _widthCache.set(key,w);
  return w;
}
function fitSize(text,maxW,weight,start){
  let size=start;
  while(size>8.5&&textWidth(text,size,weight)>maxW)size-=0.5;
  return size;
}
/* string inteira pré-assada (rótulos estáticos): só no preload */
function staticTextEntry(text,size,weight,color,stroke){
  const key="txt|"+weight+"|"+size+"|"+color+"|"+(stroke||"")+"|"+text;
  let e=_staticText.get(key);
  if(e&&GL.valid(e.tex))return e;
  if(e)_staticText.delete(key);
  if(!PL.active)return null;
  const SS=2;
  _measureCtx.font=weight+" "+size+"px system-ui,sans-serif";
  const tw=Math.ceil(_measureCtx.measureText(text).width);
  const pad=Math.ceil(size*0.35)+3;
  const cv=makeCanvas((tw+pad*2)*SS,Math.ceil(size*1.5)*SS);
  const g=cv.getContext("2d");
  g.scale(SS,SS);
  g.font=weight+" "+size+"px system-ui,sans-serif";
  g.textAlign="left";g.textBaseline="alphabetic";
  if(stroke){
    g.strokeStyle=stroke;g.lineWidth=Math.max(2,size*0.22);
    g.lineJoin="round";g.strokeText(text,pad,size*1.08);
  }
  g.fillStyle=color;
  g.fillText(text,pad,size*1.08);
  const tex=uploadCanvas(key,cv,{kind:"t"});
  if(!tex)return null;
  e={tex:tex,tw:tw,pad:pad,w:cv.width/SS,h:cv.height/SS};
  _staticText.set(key,e);
  return e;
}
const _glyphOpts={alpha:1,color:null};
function drawTextGL(text,x,y,size,weight,color,align,alpha,stroke,world){
  weight=weight||900;color=color||"#fff";
  alpha=alpha==null?1:alpha;
  const key="txt|"+weight+"|"+size+"|"+color+"|"+(stroke||"")+"|"+text;
  let st=_staticText.get(key);
  if(st&&!GL.valid(st.tex))st=null;
  const tw=st?st.tw:textWidth(text,size,weight);
  let dx=x;
  if(align==="center")dx=x-tw/2;
  else if(align==="right")dx=x-tw;
  if(st){
    if(world)quadW(st.tex,dx-st.pad,y-size*1.08,st.w,st.h,{alpha:alpha});
    else GL.quad(st.tex,dx-st.pad,y-size*1.08,st.w,st.h,{alpha:alpha});
    return tw;
  }
  const master=glyphMaster(size),sf=size/master;
  let cx=dx;
  for(const ch of text){
    if(ch===" "){cx+=size*0.32;continue;}
    if(stroke){
      const se=glyphFor(ch,size,weight,true);
      if(se){
        _glyphOpts.alpha=alpha;_glyphOpts.color=stroke;
        const gx=cx-se.pad*sf,gy=y-size*1.08;
        if(world)quadW(se.tex,gx,gy,se.w*sf,se.h*sf,_glyphOpts);
        else GL.quad(se.tex,gx,gy,se.w*sf,se.h*sf,_glyphOpts);
      }
    }
    const e=glyphFor(ch,size,weight,false);
    if(e){
      _glyphOpts.alpha=alpha;
      _glyphOpts.color=e.tint?color:null;
      const gx=cx-e.pad*sf,gy=y-size*1.08;
      if(world)quadW(e.tex,gx,gy,e.w*sf,e.h*sf,_glyphOpts);
      else GL.quad(e.tex,gx,gy,e.w*sf,e.h*sf,_glyphOpts);
      cx+=e.adv*sf;
    }else cx+=size*0.6;
  }
  return tw;
}
function textW(text,x,y,size,weight,color,align,alpha,stroke){
  return drawTextGL(text,x,y,size,weight,color,align,alpha,stroke,true);
}
function textS(text,x,y,size,weight,color,align,alpha,stroke){
  return drawTextGL(text,x,y,size,weight,color,align,alpha,stroke,false);
}

/* ---------- fundo: camadas pré-assadas no preload ---------- */
const BG={skyTex:null,skyLayer:null,silTex:null,silLayer:null,
  starTex:null,planetTex:null,planetRing:false};
function scaledCanvas(cv,factor){
  if(!cv||factor>=1)return cv;
  const out=makeCanvas(cv.width*factor,cv.height*factor);
  const g=out.getContext("2d");
  g.imageSmoothingEnabled=true;
  g.drawImage(cv,0,0,out.width,out.height);
  return out;
}
function preloadBackground(){
  const savedCamX=state.cam.x,savedCamY=state.cam.y;
  state.cam.x=WORLD.w/2;state.cam.y=WORLD.h/2; // parallax centrado
  try{
    const sky=ensureSkyNebLayer();
    BG.skyLayer=sky;
    // privado.14: hit antes de escalar/redesenhar (antes escalava
    // canvas grande toda partida p/ depois descartar no hit)
    BG.skyTex=texHit("sky|"+sky.key+"|"+sky.version+"|s85")||
      uploadCanvas("sky|"+sky.key+"|"+sky.version+"|s85",
        scaledCanvas(sky.canvas,0.85),{large:true});
    const sil=ensureSilhouetteLayer();
    BG.silLayer=sil;
    BG.silTex=texHit("sil|"+sil.key+"|"+(sil.version||0)+"|s75")||
      uploadCanvas("sil|"+sil.key+"|"+(sil.version||0)+"|s75",
        scaledCanvas(sil.canvas,0.75),{large:true});
    BG.starTex=texHit("stars|"+settings.quality)||
      uploadCanvas("stars|"+settings.quality,starTile(),{large:true});
    // planeta + anel frontal assados juntos (1 quad; satélite dinâmico)
    const th=currentMap.theme;
    const planetHit=(th.prop!=="desert"&&th.prop!=="underwater")?
      texHit("planetring|"+currentMap.id+"|"+settings.quality):null;
    if(planetHit){BG.planetTex=planetHit;BG.planetRing=true;}
    else if(th.prop!=="desert"&&th.prop!=="underwater"){
      const S=512,pad=210,cv=makeCanvas(S+pad*2,S+pad*2);
      const g=cv.getContext("2d");
      g.drawImage(planetSprite(),pad,pad,S,S);
      const cx=pad+S/2,cy=pad+S/2+S*0.08;
      g.strokeStyle="rgba(125,243,255,0.26)";g.lineWidth=9;
      g.beginPath();
      g.ellipse(cx,cy,S*0.775,S*0.15,-0.16,0.15,Math.PI-0.15);g.stroke();
      g.strokeStyle="rgba(255,170,90,0.18)";g.lineWidth=5.4;
      g.beginPath();
      g.ellipse(cx,cy,S*0.86,S*0.17,-0.16,0.15,Math.PI-0.15);g.stroke();
      BG.planetTex=uploadCanvas(
        "planetring|"+currentMap.id+"|"+settings.quality,cv,{large:true});
      BG.planetRing=true;
    }else{BG.planetTex=null;BG.planetRing=false;}
  }finally{
    state.cam.x=savedCamX;state.cam.y=savedCamY;
  }
}
function drawBackgroundGL(){
  const th=currentMap.theme,rt=readabilityFor(currentMap),t=state.time;
  if(BG.skyTex&&BG.skyLayer){
    const sdx=-(state.cam.x-BG.skyLayer.camX)*0.017,
          sdy=-(state.cam.y-BG.skyLayer.camY)*0.01;
    clipQuadS(BG.skyTex,-64+sdx,-24+sdy,VW+128,VH+48,1);
  }else GL.rect(0,0,VW,VH,rt.sky[1],1);
  if(BG.starTex){
    const size=512,fx=perfFx()<PERF_CFG.shadowCutFx?0.55:1;
    for(let layer=0;layer<2;layer++){
      const par=layer?0.16:0.07;
      const ox=-(((state.cam.x*par)%size)+size)%size;
      const oy=-(((state.cam.y*par*0.6)%size)+size)%size;
      const alpha=(layer?0.55:0.8)*fx*
        (0.88+0.12*Math.sin(t*1.4+layer*2.1));
      _glyphOpts.alpha=alpha;_glyphOpts.color=null;
      for(let x=ox;x<VW;x+=size)
        for(let y=oy;y<VH;y+=size)
          GL.quad(BG.starTex,x,y,size,size,_glyphOpts);
    }
    _glyphOpts.alpha=1;
  }
  const showPlanet=th.prop!=="desert"&&th.prop!=="underwater";
  const px=VW*0.78-state.cam.x*0.028,py=VH*0.30-state.cam.y*0.02;
  const pr=Math.min(VW,VH)*(th.prop==="ice"||th.prop==="ruin"?0.19:0.30);
  if(showPlanet&&BG.planetTex){
    const padFrac=210/512;
    clipQuadS(BG.planetTex,px-pr*(1+padFrac*2),py-pr*(1+padFrac*2),
      pr*2*(1+padFrac*2),pr*2*(1+padFrac*2),1);
    const satA=backgroundAnimState(t).satelliteAngle;
    const satX=px+Math.cos(satA)*pr*1.42,
          satY=py+pr*0.08+Math.sin(satA)*pr*0.28;
    GL.rect(satX-5,satY-3,10,6,"#d9e6ff",1);
    GL.rect(satX-17,satY-2,10,4,"#38c8ff",1);
    GL.rect(satX+7,satY-2,10,4,"#38c8ff",1);
    if(Math.sin(t*5)>0.35)GL.circle(satX,satY-6,2.4,"#ff5c5c",1);
  }
  const mx=VW*0.10-state.cam.x*0.055,my=VH*0.16-state.cam.y*0.038;
  GL.circle(mx,my,17,"rgba(190,205,230,0.55)",1);
  GL.circle(mx-5,my-3,4,"rgba(120,140,190,0.55)",1);
  GL.circle(mx+6,my+6,3,"rgba(120,140,190,0.55)",1);
  if(BG.silTex&&BG.silLayer){
    const dx=-(state.cam.x-BG.silLayer.camX)*0.095,
          dy=-(state.cam.y-BG.silLayer.camY)*0.04;
    clipQuadS(BG.silTex,-192+dx,-48+dy,VW+384,VH+96,1);
  }
  if(th.prop!=="ice"&&th.prop!=="desert"&&th.prop!=="underwater"){
    const baseY=VH*0.94-state.cam.y*0.045;
    for(let i=0;i<8;i++){
      const bx=((i*330-state.cam.x*0.09)%(VW+420)+VW+420)%(VW+420)-210;
      if(bx<-60||bx>VW+60)continue;
      const bh=90+((i*67)%140);
      const blink=0.35+0.65*Math.abs(Math.sin(t*2+i*1.7));
      GL.circle(bx+51,baseY-bh-38,3.2,"#7df3ff",blink*0.45);
    }
  }
  drawBackgroundPropsGL(th,t);
  // meteoros
  for(let i=0;i<2;i++){
    const phase=((t+i*3.7)%7)/7;
    if(phase<0.16){
      const mp=phase/0.16,mx2=VW*(0.12+mp*0.72),my2=VH*(0.08+mp*0.30)+i*54;
      GL.line(mx2-92,my2-42,mx2,my2,3.4,"rgba(180,240,255,0.7)",1,
        GL.BLEND.ADD);
      GL.circle(mx2,my2,3.4,"#ffffff",1);
    }
  }
  drawBackgroundLifeGL(th,t);
  // cometas
  for(let i=0;i<2;i++){
    const phase=((t*0.55+i*5.3)%11)/11;
    if(phase<0.2){
      const mp=phase/0.2,cx=VW*(0.85-mp*0.75),cy=VH*(0.06+mp*0.34)+i*70;
      GL.line(cx,cy,cx+190,cy-76,4.6,"rgba(160,230,255,0.55)",1,
        GL.BLEND.ADD);
      GL.circle(cx,cy,4.4,"#ffffff",1);
    }
  }
  // naves do fundo
  for(let i=0;i<3;i++){
    const speed=26+i*13,dir=i%2?-1:1,span=VW+360;
    const nx=((t*speed*(dir>0?1:-1)+i*470-state.cam.x*0.05)%span+span)%span-180;
    if(nx<-90||nx>VW+90)continue;
    const ny=VH*(0.14+i*0.17)+Math.sin(t*0.7+i*2)*9-state.cam.y*0.02;
    GL.ellipse(nx,ny,34,9,"rgba(24,14,58,0.9)",1);
    GL.ellipse(nx+dir*4,ny-7,15,7,"rgba(24,14,58,0.9)",1);
    for(let wI=-2;wI<=2;wI++)
      GL.circle(nx+wI*11,ny+1,2.1,"rgba(125,243,255,0.9)",1);
    const blink=0.3+0.7*Math.abs(Math.sin(t*3.4+i*2.2));
    GL.circle(nx-dir*30,ny-3,2.6,"#ff5a5a",blink);
    GL.poly([[nx-dir*34,ny-3],[nx-dir*54,ny],[nx-dir*34,ny+3]],
      "rgba(255,170,60,0.55)",1,GL.BLEND.ADD);
  }
  GL.rect(0,0,VW,VH,"#050310",rt.veil*0.86);
}
const NEON_SIGNS=["NEON","ZERO","BAR","24H","HOTEL","CLUB"];
function drawBackgroundPropsGL(th,t){
  if(th.prop==="reactor"){
    const rx=VW/2-state.cam.x*0.06+VW*0.06,
          ry=VH*0.52-state.cam.y*0.03,rr2=Math.min(VW,VH)*0.34;
    GL.glow(rx,ry,rr2,rr2,"#f97316",0.30,GL.BLEND.ADD);
    GL.glow(rx,ry,rr2*0.55,rr2*0.55,"#ffc882",0.55,GL.BLEND.ADD);
    dashedEllipseS(rx,ry,rr2*0.52,rr2*0.52,
      "rgba(255,179,92,0.30)",1,5,26,t*0.4);
    dashedEllipseS(rx,ry,rr2*0.68,rr2*0.68,
      "rgba(45,212,191,0.28)",1,3.4,22,-t*0.3);
    GL.rect(rx-rr2*0.9,ry+rr2*0.72,rr2*1.8,10,"rgba(10,20,36,0.8)",1);
  }else if(th.prop==="city"){
    for(let i=0;i<6;i++){
      const bx=((i*430-state.cam.x*0.13)%(VW+460)+VW+460)%(VW+460)-230;
      if(bx<-90||bx>VW+20)continue;
      const by=VH*(0.30+(i%3)*0.13)-state.cam.y*0.035;
      const col=i%2?"#ff6ee7":"#38c8ff";
      GL.roundRect(bx,by,72,28,6,col,0.10);
      textS(NEON_SIGNS[i],bx+36,by+19,12,900,col,"center",0.55);
    }
  }else if(th.prop==="cave"){
    for(let i=0;i<9;i++){
      const bx=((i*310-state.cam.x*0.11)%(VW+380)+VW+380)%(VW+380)-190;
      if(bx<-50||bx>VW+20)continue;
      const hgt=70+((i*47)%110);
      GL.poly([[bx,-4],[bx+34,-4],[bx+15,hgt]],"rgba(8,34,44,0.85)",1);
      GL.poly([[bx+13,hgt-16],[bx+19,hgt-16],[bx+15,hgt]],
        "rgba(45,212,191,0.26)",1);
    }
    for(let i=0;i<7;i++){
      const bx=((i*390-state.cam.x*0.16)%(VW+420)+VW+420)%(VW+420)-210;
      if(bx<-60||bx>VW+20)continue;
      const hgt=54+((i*61)%86),by=VH+4;
      GL.poly([[bx,by],[bx+20,by-hgt],[bx+42,by]],
        "rgba(40,60,90,0.9)",1);
    }
  }
}
function drawBackgroundLifeGL(th,t){
  if(th.prop==="city"){
    for(let i=0;i<18;i++){
      const x=((i*149-t*(34+(i%4)*9)-state.cam.x*0.18)%(VW+80)+VW+80)%(VW+80)-40;
      const y=VH*(0.72+(i%3)*0.075)-state.cam.y*0.02;
      GL.rect(x,y,15,3,i%2?"rgba(255,110,231,0.85)":
        "rgba(56,200,255,0.85)",1);
    }
  }else if(th.prop==="cave"){
    for(let i=0;i<26;i++){
      const x=((i*173+Math.sin(t*0.7+i)*24-state.cam.x*0.14)%(VW+60)+VW+60)%(VW+60)-30;
      const y=((i*97-t*(12+(i%5)*4))%(VH+50)+VH+50)%(VH+50)-25;
      GL.circle(x,y,1.8+(i%3),i%3?"#7df3ff":"#c4b5fd",
        0.25+0.55*Math.abs(Math.sin(t*1.6+i)));
    }
  }else if(th.prop==="reactor"){
    for(let i=0;i<14;i++){
      const ph=(t*0.22+i/14)%1;
      const x=VW*(0.18+(i%7)*0.11)-state.cam.x*0.025+Math.sin(t+i)*12;
      const y=VH*0.92-ph*VH*0.55;
      GL.circle(x,y,7+ph*18,"#ffd9ae",0.22*(1-ph));
    }
  }
  if(th.prop==="ice"){
    for(let band=0;band<3;band++){
      let px0=0,py0=VH*(0.10+band*0.07)+Math.sin(t*0.7+band*1.7)*26;
      for(let x=56;x<=VW+56;x+=56){
        const yy=VH*(0.10+band*0.07)+
          Math.sin(x*0.008+t*0.7+band*1.7)*26;
        GL.line(px0,py0,x,yy,15-band*3,
          band===1?"rgba(167,139,250,0.20)":"rgba(81,255,190,0.24)",
          1,GL.BLEND.ADD);
        px0=x;py0=yy;
      }
    }
    const snowN=settings.quality==="performance"?26:60;
    for(let i=0;i<snowN;i++){
      const x=((i*137+t*(22+(i%5)*7))%(VW+30)+VW+30)%(VW+30)-15;
      const y=((i*89+t*(38+(i%4)*13))%(VH+24)+VH+24)%(VH+24)-12;
      GL.circle(x,y,1.4+(i%3)*0.7,"rgba(255,255,255,0.85)",1);
    }
  }else if(th.prop==="desert"){
    const sx2=VW*0.16-state.cam.x*0.03,sy2=VH*0.24;
    GL.glow(sx2,sy2,150,150,"#ffb450",0.42,GL.BLEND.ADD);
    GL.glow(sx2,sy2,80,80,"#fff0c8",0.60,GL.BLEND.ADD);
    GL.circle(sx2,sy2,34,"rgba(255,240,210,0.75)",1);
    for(let i=0;i<16;i++){
      const x=((i*211-t*(90+(i%4)*35))%(VW+160)+VW+160)%(VW+160)-80;
      const y=VH*(0.55+(i%6)*0.07)+Math.sin(t*2+i)*6;
      GL.line(x,y,x+42+(i%3)*16,y-4,2.4,"rgba(255,215,160,0.5)",1);
    }
  }else if(th.prop==="underwater"){
    for(let i=0;i<5;i++){
      const x=VW*(0.1+i*0.2)+Math.sin(t*0.4+i)*22-state.cam.x*0.02;
      GL.poly([[x,0],[x+46,0],[x+120,VH],[x+30,VH]],
        "rgba(160,240,255,0.07)",1,GL.BLEND.ADD);
    }
    const bubN=settings.quality==="performance"?18:42;
    for(let i=0;i<bubN;i++){
      const x=((i*157+Math.sin(t+i)*16)%(VW+30)+VW+30)%(VW+30)-15;
      const y=VH-(((i*113+t*(26+(i%5)*10))%(VH+40)+VH+40)%(VH+40))+20;
      const r=2+(i%4)*1.5;
      GL.ring(x,y,r,r,1.6,"rgba(200,250,255,0.75)",1);
    }
    for(let i=0;i<7;i++){
      const dir=i%2?-1:1,span=VW+220;
      const x=((t*(34+i*7)*dir+i*330)%span+span)%span-110;
      if(x<-40||x>VW+40)continue;
      const y=VH*(0.22+(i%4)*0.16)+Math.sin(t*1.6+i*2)*10;
      GL.ellipse(x,y,17,6,"rgba(10,40,60,0.85)",1);
      GL.poly([[x-dir*15,y],[x-dir*25,y-7+Math.sin(t*7+i)*2],
        [x-dir*25,y+7-Math.sin(t*7+i)*2]],"rgba(10,40,60,0.85)",1);
      GL.circle(x+dir*10,y-1.5,1.8,"#bffcff",1);
    }
  }else if(th.prop==="ruin"){
    const rainN=settings.quality==="performance"?30:70;
    for(let i=0;i<rainN;i++){
      const x=((i*97+t*130)%(VW+60)+VW+60)%(VW+60)-30;
      const y=((i*71+t*520)%(VH+50)+VH+50)%(VH+50)-25;
      GL.line(x,y,x-5,y+15,1.4,"rgba(180,210,240,0.4)",1);
    }
    for(let i=0;i<4;i++){
      const x=((i*520-t*16-state.cam.x*0.06)%(VW+560)+VW+560)%(VW+560)-280;
      GL.glow(x,VH*0.88,300,120,"#bed2eb",0.16,GL.BLEND.ADD);
    }
  }
}

/* ---------- mapa inteiro em chunks A/B pré-assados (sem refresh) ---------- */
const CHUNKS={A:[],B:[]}; // {tex,x,y,w,h}
function preloadChunks(){
  CHUNKS.A.length=0;CHUNKS.B.length=0;
  const scale=tileScaleFixed(),quality=isPerf()?"p":"q";
  const saved={camX:state.cam.x,camY:state.cam.y,view:cameraViewCurrent,
    vw:VW,vh:VH,time:state.time};
  const layers=SHIP?["A","B"]:["B"];
  for(const layer of layers){
    for(let cy=0;cy<2;cy++)for(let cx=0;cx<2;cx++){
      const bx=cx*1700-6,by=cy*850-6,bw=1712,bh=862;
      const key="chunk|"+currentMap.id+"|"+layer+"|"+cx+"|"+cy+"|"+
        scale+"|"+quality;
      // câmera/view temporários p/ drawWalls (culling por câmera)
      // enxergar o chunk inteiro durante o bake
      state.cam.x=bx+bw/2;state.cam.y=by+bh/2;
      VW=1700;VH=900;cameraViewCurrent=1700;
      state.time=1.7;
      const tex=capture(key,{x:bx,y:by,w:bw,h:bh},scale,()=>{
        if(layer==="A")drawShip("static");
        else{drawPlatforms("static");drawWalls("static");}
      },{large:true});
      if(tex)CHUNKS[layer].push({tex:tex,x:bx,y:by,w:bw,h:bh});
      else miss("chunk");
    }
  }
  state.cam.x=saved.camX;state.cam.y=saved.camY;
  cameraViewCurrent=saved.view;VW=saved.vw;VH=saved.vh;
  state.time=saved.time;
}
function drawChunks(layer){
  const list=CHUNKS[layer];
  const view=viewRect(0);
  for(let i=0;i<list.length;i++){
    const c=list[i];
    if(c.x+c.w<view.l||c.x>view.r||c.y+c.h<view.t||c.y>view.b)continue;
    clipQuadS(c.tex,sx(c.x),sy(c.y),c.w*cam.zoom,c.h*cam.zoom,1);
  }
}
/* chamas dos motores: primitivas (flicker fiel, sem bake por frame) */
function drawShipBackGL(){
  if(!SHIP)return;
  const view=viewRect(160);
  if(!(view.l<1400&&view.r>-160))return;
  const t=state.time;
  for(const ey of [620,1010]){
    if(ey+160<view.t||ey-160>view.b)continue;
    const flick=0.86+0.14*Math.sin(t*13+ey)+0.05*Math.sin(t*29+ey*2);
    const x=245,flame=350*flick;
    glowW(x-flame*0.45,ey,120,"#ff8a2a",0.35);
    polyW([[x+18,ey-75],[x-flame,ey],[x+18,ey+75],[x-8,ey]],
      "rgba(255,90,20,0.55)",1,GL.BLEND.ADD);
    polyW([[x+18,ey-52],[x-flame*0.72,ey],[x+18,ey+52],[x-4,ey]],
      "rgba(125,243,255,0.75)",1,GL.BLEND.ADD);
    polyW([[x+18,ey-30],[x-flame*0.42,ey],[x+18,ey+30],[x,ey]],
      "rgba(255,255,255,0.95)",1,GL.BLEND.ADD);
  }
}
/* frente da nave decomposta: janelas/luzes/telas/reator/guindastes
   em primitivas suaves (antes: tile F re-assado a 4Hz p/ sempre) */
function drawShipFrontGL(){
  if(!SHIP)return;
  const t=state.time,view=viewRect(160);
  if(view.r<200||view.l>3450||view.b<-80||view.t>1750)return;
  const inR=(x,y,w,h)=>x+w>=view.l&&x<=view.r&&y+h>=view.t&&y<=view.b;
  // janelões do convés + torre
  for(let i=0;i<12;i++){
    const x=850+i*105;
    if(!inR(x,390,30,14))continue;
    const a=0.55+0.45*Math.abs(Math.sin(t*2.1+i*1.7));
    roundRectW(x,390,30,14,7,i%5===0?"#ffd76a":"#bffcff",a);
  }
  for(let i=0;i<4;i++){
    const x=1445+i*72;
    if(!inR(x,130,30,14))continue;
    const a=0.55+0.45*Math.abs(Math.sin(t*2.1+i*1.7));
    roundRectW(x,130,30,14,7,i%5===0?"#ffd76a":"#bffcff",a);
  }
  if(inR(1540,-70,60,40))
    circleW(1570,-52,9,"#ff5c5c",0.45+0.55*Math.abs(Math.sin(t*3.4)));
  // luzes de navegação no casco
  const hull=SHIP.hull||[];
  for(let i=0;i<hull.length;i++){
    const lx=hull[i][0],ly=hull[i][1];
    if(!inR(lx-10,ly-10,20,20))continue;
    const a=0.35+0.65*Math.abs(Math.sin(t*3+i*1.6));
    circleW(lx,ly,7,i%4===0?"#ff5c5c":i%4===2?"#51ff8a":"#7df3ff",a);
  }
  for(const r of SHIP.rooms){
    if(!inR(r.x,r.y,r.w,r.h))continue;
    const floorY=r.y+r.h,cx=r.x+r.w/2;
    if(r.kind==="bridge"||r.kind==="comms"){
      for(let i=0;i<4;i++){
        const bx=r.x+90+i*(r.w-180)/3;
        if(!inR(bx-52,floorY-112,104,64))continue;
        const hue=["#38c8ff","#51ff8a","#ffb35c","#ff6ee7"][i%4];
        let px0=bx-38,py0=floorY-88+Math.sin(t*3.2+i)*13;
        for(let k=1;k<=8;k++){
          const gx=bx-38+k*9.5,gy=floorY-88+Math.sin(t*3.2+k*1.4+i)*13;
          lineW(px0,py0,gx,gy,2,hue,1);
          px0=gx;py0=gy;
        }
      }
    }else if(r.kind==="windows"){
      for(let i=0;i<3;i++){
        const wx=r.x+70+i*(r.w-140)/3,ww=(r.w-220)/3;
        if(!inR(wx,r.y+62,ww,168))continue;
        for(let k=0;k<14;k++){
          const sx2=wx+16+((k*53+i*29)%Math.max(20,ww-32));
          const sy2=r.y+80+((k*37)%130);
          rectW(sx2,sy2,2.4,2.4,"#ffffff",
            0.4+0.6*Math.abs(Math.sin(t*2+k)));
        }
      }
    }else if(r.kind==="medbay"){
      for(let i=0;i<3;i++){
        const bx=r.x+110+i*(r.w-220)/2;
        if(!inR(bx-46,floorY-118,92,52))continue;
        let px0=bx-34,py0=floorY-95+Math.sin(t*4)*1.6;
        for(let k=1;k<=10;k++){
          const gx=bx-34+k*6.8;
          const gy=floorY-95+(k%5===2?-15:k%5===3?9:0)+
            Math.sin(t*4+k)*1.6;
          lineW(px0,py0,gx,gy,2.2,"#51ff8a",1);
          px0=gx;py0=gy;
        }
      }
    }else if(r.kind==="engineering"){
      const rx=cx,ry=r.y+158;
      if(inR(rx-140,ry-140,280,280)){
        const pulse=0.75+0.25*Math.sin(t*3.4);
        glowW(rx,ry,128,"#f97316",0.55*pulse);
        glowW(rx,ry,72,"#ffdcAA",0.95*pulse);
        dashedCircleW(rx,ry,102,"#ffb35c",1,5,26,-t*70/102);
        dashedCircleW(rx,ry,66,"rgba(45,212,191,0.9)",1,4.4,18,t*54/66);
      }
    }else if(r.kind==="hangar"||r.kind==="dock"){
      const gateW=Math.min(520,r.w-260),gateX=cx-gateW/2,gateY=r.y+66;
      for(let i=0;i<9;i++){
        const gx=gateX+34+i*(gateW-68)/8;
        if(!inR(gx-8,gateY+8,16,16))continue;
        circleW(gx,gateY+16,4.4,i%2?"#ffd76a":"#7df3ff",
          0.4+0.6*Math.abs(Math.sin(t*3.2+i*1.5)));
      }
      const hx=cx+Math.sin(t*0.65)*r.w*0.28,sway=Math.sin(t*1.3)*10;
      if(inR(hx-80,r.y+30,160,170)){
        roundRectW(hx-34,r.y+34,68,30,8,"#ff8a2a",1);
        lineW(hx,r.y+64,hx+sway,r.y+132,3.4,"rgba(230,240,255,0.85)",1);
        roundRectW(hx+sway-46,r.y+132,92,58,9,"#315b78",1);
        rectW(hx+sway-36,r.y+142,72,7,"rgba(255,255,255,0.3)",1);
        textW("SZ-CARGA",hx+sway,r.y+168,12,800,
          "rgba(255,215,106,0.75)","center");
      }
    }else if(r.kind==="workshop"){
      const hx=cx+Math.sin(t*0.8)*86;
      if(inR(hx-40,r.y+60,80,130)){
        lineW(hx,r.y+70,hx,r.y+142,6,"#ffb35c",1);
        roundRectW(hx-30,r.y+142,60,42,7,"#ff8a2a",1);
      }
    }
  }
}

/* ---------- estruturas: estático 1x / frames discretos p/ movimento ---------- */
const STRUCT_BOUNDS={
  antenna:[-130,-310,170,40],bridge:[-460,-100,460,120],
  dock:[-460,-110,460,120],reactorMachine:[-450,-320,450,270],
  crane:[-1010,-100,1010,240],tank:[-120,-250,190,50],
  pipes:[-410,-120,410,80],conveyor:[-410,-100,410,120],
  waterTower:[-140,-350,140,40],billboard:[-230,-150,230,200],
  crystals:[-220,-340,230,40],crystalArch:[-290,-190,290,250],
  miningRig:[-310,-290,310,270],solarWing:[-270,-180,270,120],
  solarFarm:[-270,-180,270,120],iceSpikes:[-160,-290,180,40],
  coral:[-160,-290,180,40],kelp:[-160,-290,180,40],
  cactus:[-160,-290,180,40],researchDome:[-240,-310,240,40],
  colonyDome:[-240,-310,240,40],auroraPost:[-110,-260,110,40],
  dune:[-380,-230,380,40],submarine:[-410,-270,370,100],
  bubbleVent:[-100,-310,100,40],ruinBuilding:[-210,-730,210,40],
  brokenSign:[-220,-160,220,180],wreck:[-330,-200,330,100],
};
const STRUCT_MOVING={crane:1,miningRig:1,conveyor:1,submarine:1,
  antenna:1,solarWing:1,solarFarm:1,kelp:1,billboard:1,brokenSign:1};
const STRUCT_FRAMES=8; // 2Hz discreto, loop 4s (mesma cadência de antes)
const _structBank=[];  // por índice: {frames:[tex],bounds}
function structBounds(st){
  const b=STRUCT_BOUNDS[st.kind]||[-460,-470,460,470];
  const s=st.s||1,flip=st.flip||1;
  let x0=b[0],x1=b[2];
  if(st.w){x0=Math.min(x0,-st.w/2-30);x1=Math.max(x1,st.w/2+30);}
  const w=(x1-x0)*s,h=(b[3]-b[1])*s;
  const x=flip<0?st.x-x1*s:st.x+x0*s;
  return {x:x,y:st.y+b[1]*s,w:w,h:h};
}
function preloadStructures(){
  _structBank.length=0;
  const list=currentMap.structures||[];
  const savedTime=state.time,savedStructs=currentMap.structures;
  const savedCamX=state.cam.x,savedCamY=state.cam.y;
  for(let i=0;i<list.length;i++){
    const st=list[i],bounds=structBounds(st);
    const moving=!!STRUCT_MOVING[st.kind];
    const n=moving?STRUCT_FRAMES:1;
    const frames=[];
    state.cam.x=st.x;state.cam.y=st.y;
    for(let k=0;k<n;k++){
      state.time=moving?k*0.5:1.7;
      const key="struct|"+currentMap.id+"|"+i+"|"+k+"|"+
        structScale()+"|"+settings.quality;
      const tex=capture(key,bounds,structScale(),()=>{
        currentMap.structures=[st];
        try{drawStructures();}
        finally{currentMap.structures=savedStructs;}
      },{large:true});
      frames.push(tex);
      if(!tex)miss("struct");
    }
    _structBank.push({frames:frames,bounds:bounds,moving:moving});
  }
  state.time=savedTime;currentMap.structures=savedStructs;
  state.cam.x=savedCamX;state.cam.y=savedCamY;
}
function drawStructuresGL(){
  const list=currentMap.structures||[];
  const view=viewRect(340),t=state.time;
  for(let pass=0;pass<2;pass++)
  for(let i=0;i<list.length;i++){
    const st=list[i],bank=_structBank[i];
    if(!bank)continue;
    const b=bank.bounds;
    if(b.x+b.w<view.l||b.x>view.r||b.y+b.h<view.t||b.y>view.b)continue;
    if(pass===0){
      const tex=bank.moving?
        bank.frames[Math.floor(t*2)%STRUCT_FRAMES]:bank.frames[0];
      if(tex)quadW(tex,b.x,b.y,b.w,b.h);
    }else if(!bank.moving)drawStructureOverlayGL(st,t);
  }
}
/* acentos animados das estruturas estáticas (pontos/janelas/vapor) */
function drawStructureOverlayGL(st,t){
  const s=st.s||1,flip=st.flip||1;
  const X=lx=>st.x+flip*lx*s,Y=ly=>st.y+ly*s;
  const dot=(lx,ly,r,col,a)=>circleW(X(lx),Y(ly),r*s,col,a);
  const kind=st.kind;
  if(kind==="bridge"||kind==="dock"){
    const w=st.w||760;
    for(let x=-w/2+34;x<w/2-20;x+=86)
      dot(x,-52,4.5,"#ffd76a",0.45+0.55*Math.abs(Math.sin(t*2.6+x*0.02)));
  }else if(kind==="reactorMachine"){
    dashedCircleW(st.x,st.y,151*s,"#ffb35c",1,7*s,34,-t*55/(151*s));
    dashedCircleW(st.x,st.y,104*s,"rgba(45,212,191,0.85)",1,6*s,22,
      t*42/(104*s));
    for(let i=0;i<8;i++){
      const a=i/8*Math.PI*2+t*0.18;
      dot(Math.cos(a)*132,Math.sin(a)*132,8,"#ffd76a",
        0.55+0.45*Math.sin(t*4+i));
    }
    for(let i=0;i<5;i++){
      const ph=(t*0.32+i/5)%1;
      dot(-70+i*35,-150-ph*95,10+ph*18,"rgba(220,240,255,0.5)",
        0.32*(1-ph));
    }
  }else if(kind==="tank"||kind==="waterTower"||kind==="auroraPost"||
      kind==="researchDome"||kind==="colonyDome"||kind==="ruinBuilding"){
    const ly=kind==="tank"?-205:kind==="waterTower"?-316:
      kind==="auroraPost"?-212:kind==="ruinBuilding"?-656:-254;
    const lx=kind==="ruinBuilding"?90:0;
    dot(lx,ly,7,kind==="auroraPost"?"#51ffbe":"#ff5c5c",
      0.35+0.65*Math.abs(Math.sin(t*3+st.x)));
    if(kind==="researchDome"||kind==="colonyDome"){
      for(let i=0;i<5;i++){
        const wx=-130+i*65,wy=-64-((i*37)%70);
        const lit=Math.sin(t*1.7+i*2.3+st.x)>-0.4;
        roundRectW(X(wx),Y(wy),30*s,22*s,5*s,
          lit?"rgba(255,220,150,0.95)":"rgba(90,120,160,0.8)",1);
      }
    }
    if(kind==="ruinBuilding"){
      for(let rI=0;rI<7;rI++)for(let cI=0;cI<4;cI++){
        const broken=(rI*4+cI+Math.floor(st.x/100))%5===0;
        if(broken)continue;
        const lit=Math.sin(t*0.9+rI*3.1+cI*1.7+st.x)>0.55;
        roundRectW(X(-124+cI*68),Y(-490+rI*68),42*s,46*s,4*s,
          lit?"rgba(255,205,120,0.92)":"rgba(70,95,130,0.75)",1);
      }
    }
  }else if(kind==="pipes"){
    const w=st.w||760;
    for(let x=-w/2+80;x<w/2;x+=150){
      const ph=(t*0.45+x*0.001)%1;
      dot(x+35,-48-ph*55,7+ph*10,"rgba(220,240,255,0.55)",0.3*(1-ph));
    }
  }else if(kind==="crystals"){
    dot(0,-285,10,"#ffffff",
      0.35+0.55*(0.5+0.5*Math.sin(t*1.9)));
  }else if(kind==="crystalArch"){
    const glow=0.5+0.5*Math.sin(t*1.9);
    for(let i=0;i<16;i++){
      const a0=Math.PI+i/16*Math.PI,a1=Math.PI+(i+0.72)/16*Math.PI;
      lineW(st.x+Math.cos(a0)*218*s,st.y+(190+Math.sin(a0)*218)*s,
        st.x+Math.cos(a1)*218*s,st.y+(190+Math.sin(a1)*218)*s,
        13*s,"rgba(125,243,255,"+(0.45+0.4*glow)+")",1);
    }
    for(let i=0;i<7;i++){
      const a=Math.PI+i/6*Math.PI;
      dot(Math.cos(a)*218,190+Math.sin(a)*218,7,
        i%2?"#a78bfa":"#2dd4bf",0.5+0.5*Math.sin(t*2.4+i));
    }
  }else if(kind==="iceSpikes"||kind==="coral"||kind==="cactus"){
    dot(0,-235,8,"#ffffff",0.35+0.5*Math.abs(Math.sin(t*2+st.x)));
  }else if(kind==="bubbleVent"){
    for(let i=0;i<9;i++){
      const ph=(t*0.34+i/9)%1;
      ringW(X(Math.sin(i*2.4+t*1.4)*34),Y(-36-ph*210),
        (5+ph*13)*s,(5+ph*13)*s,2.4*s,
        "rgba(200,250,255,"+(0.75*(1-ph))+")",1);
    }
  }else if(kind==="wreck"){
    for(let i=0;i<6;i++)
      dot(-170+i*58,8,6,i%3?"#ffd76a":"#ff5c5c",
        0.3+0.7*Math.abs(Math.sin(t*2.2+i*1.9)));
    for(let i=0;i<5;i++){
      const ph=(t*0.3+i/5)%1;
      dot(-120+i*55,-56-ph*80,9+ph*16,"rgba(160,175,200,0.6)",
        0.3*(1-ph));
    }
  }
}

/* ---------- objetivos / luzinhas de plataforma-parede ---------- */
function drawObjectivesGL(){
  const t=state.time;
  if(state.matchMode==="core"&&state.core){
    for(const base of state.bases){
      if(!rectInView(base.x-160,base.y-230,320,260,40))continue;
      const col=base.team===0?"#38c8ff":"#ff5c5c";
      circleW(base.x,base.y-50,150,col,0.16+0.08*Math.sin(t*3.4));
      dashedCircleW(base.x,base.y-50,150,col,1,4,18,-t*46/150);
      textW(base.team===0?"BASE AZUL":"BASE VERMELHA",
        base.x,base.y-216,15,900,col,"center");
      rectW(base.x-4,base.y-200,8,150,col,1);
      polyW([[base.x+4,base.y-200],[base.x+58,base.y-184],
        [base.x+4,base.y-168]],col,1);
    }
    const core=state.core,bob=core.carrier?0:Math.sin(t*3)*8;
    if(rectInView(core.x-60,core.y-80,120,140,40)){
      glowW(core.x,core.y+bob,52,"#ffd76a",0.65);
      const rot=t*1.7,cx=core.x,cy=core.y+bob;
      const sr=Math.sin(rot),cr=Math.cos(rot);
      polyW([[cx+sr*30,cy-cr*30],[cx+cr*21,cy+sr*21],
        [cx-sr*30,cy+cr*30],[cx-cr*21,cy-sr*21]],"#ffd76a",1);
      polyW([[cx+sr*17,cy-cr*17],[cx+cr*11.9,cy+sr*11.9],
        [cx-sr*17,cy+cr*17],[cx-cr*11.9,cy-sr*11.9]],"#fff7dd",1);
      if(!core.carrier)
        textW("◆ NÚCLEO ◆",core.x,core.y-52+bob,13,900,"#ffd76a","center");
    }
  }
  if(state.matchMode==="defend"&&state.defendZone){
    const z=state.defendZone;
    circleW(z.x,z.y,z.r,"#7df3ff",0.13+0.06*Math.sin(t*3.2));
    dashedCircleW(z.x,z.y,z.r,"#7df3ff",1,4.4,22,-t*52/z.r);
    textW("◎ DEFENDA A ÁREA ◎",z.x,z.y-z.r-18,16,900,"#dff8ff","center");
    textW("muda em "+Math.ceil(z.rotateT)+"s",z.x,z.y-z.r+8,12.5,800,
      "#7df3ff","center");
  }
}
function drawPlatformWallAnimGL(){
  const pView=viewRect(120);
  for(const p of PLATFORMS){
    if(p.x+p.w<pView.l||p.x>pView.r||p.y+p.h+110<pView.t||p.y-40>pView.b)
      continue;
    for(let x=p.x+30,i=0;x<p.x+p.w-20;x+=92,i++){
      if(x<pView.l-40||x>pView.r+40)continue;
      const on=0.16+0.26*Math.abs(Math.sin(state.time*2.4+i*0.9+p.x*0.01));
      roundRectW(x,p.y+p.h-7,26,3,1.5,"#ff9646",on);
    }
  }
  const viewL=pView.l,viewR=pView.r,viewT=pView.t,viewB=pView.b;
  for(const w of state.walls){
    if(w.x+w.w<viewL||w.x>viewR||w.y+w.h<viewT||w.y>viewB)continue;
    const kind=w.kind||"bulkhead";
    if(kind==="ship"||kind==="hull")continue;
    const edge=kind==="building"?"#ff6ee7":kind==="rock"?"#2dd4bf":
      kind==="ice"?"#eaffff":kind==="adobe"?"#ffd76a":
      kind==="ruin"?"#fbbf24":currentMap.theme.accent;
    circleW(w.x+w.w/2,w.y+w.h+7,3.4,edge,
      0.45+0.55*Math.abs(Math.sin(state.time*3.4+w.x*0.02)));
  }
}

/* ---------- portas/elevadores: templates pré-assados ---------- */
const DOOR_STEPS=12;
const _doorTex=new Map();   // openStep|sensor|phase -> tex
const _elevTex=new Map();   // dySign -> tex
function preloadDoorsElevators(){
  _doorTex.clear();_elevTex.clear();
  if(!state.doors.length&&!state.elevators.length)return;
  const saved={doors:state.doors,elevators:state.elevators,
    shortcut:state.shortcut,time:state.time,
    camX:state.cam.x,camY:state.cam.y};
  const bounds={x:-95,y:-DOOR_H-105,w:190,h:DOOR_H+125};
  state.cam.x=0;state.cam.y=0;
  for(let step=0;step<=DOOR_STEPS;step++){
    const open=step/DOOR_STEPS;
    const sensors=step===0?["red"]:step===DOOR_STEPS?["green"]:["yellow"];
    for(const sensor of sensors){
      const phases=sensor==="yellow"?2:1;
      for(let ph=0;ph<phases;ph++){
        state.time=sensor==="yellow"?
          (Math.asin(ph*2-1)+Math.PI/2)/9:1.7;
        const fake={x:0,y:0,h:DOOR_H,open:open,airlock:false,
          outer:false,sensor:sensor,holdT:0};
        const key="door|"+step+"|"+sensor+"|"+ph+"|"+captureScale();
        const tex=capture(key,bounds,captureScale(),()=>{
          state.doors=[fake];state.elevators=[];state.shortcut=null;
          drawDoorsElevators();
        },{large:true});
        if(tex)_doorTex.set(step+"|"+sensor+"|"+ph,tex);
        else miss("door");
      }
    }
  }
  const eBounds={x:-16,y:314,w:182,h:124};
  for(const dySign of [-1,0,1]){
    state.time=1.7;
    const fake={x:0,y:400,w:150,h:22,dy:dySign,yTop:-900,yBottom:400};
    const key="elev|"+dySign+"|"+captureScale();
    const tex=capture(key,eBounds,captureScale(),()=>{
      state.doors=[];state.elevators=[fake];state.shortcut=null;
      drawDoorsElevators();
    },{large:true});
    if(tex)_elevTex.set(dySign,tex);
    else miss("elev");
  }
  state.doors=saved.doors;state.elevators=saved.elevators;
  state.shortcut=saved.shortcut;state.time=saved.time;
  state.cam.x=saved.camX;state.cam.y=saved.camY;
}
function drawDoorsElevatorsGL(){
  const dView=viewRect(180),t=state.time;
  for(const d of state.doors){
    if(d.x<dView.l||d.x>dView.r||d.y<dView.t-80||d.y-d.h>dView.b)continue;
    const step=Math.round(clamp(d.open,0,1)*DOOR_STEPS);
    const sensor=step===0?"red":step===DOOR_STEPS?"green":
      (d.sensor==="yellow"?"yellow":d.sensor);
    const ph=sensor==="yellow"?
      Math.floor((Math.abs(Math.sin(t*9+d.x)))*1.999):0;
    let tex=_doorTex.get(step+"|"+sensor+"|"+ph)||
      _doorTex.get(step+"|yellow|"+ph)||
      _doorTex.get(step+"|"+(step===0?"red":"green")+"|0");
    if(tex)quadW(tex,d.x-95,d.y-d.h-105,190,d.h+125);
  }
  for(const d of state.doors){
    if(!d.airlock||d.outer)continue;
    if(d.x<dView.l||d.x>dView.r||d.y<dView.t-80||d.y-d.h>dView.b)continue;
    const top=d.y-d.h;
    roundRectW(d.x-66,top-88,132,25,8,"rgba(8,10,34,0.82)",1);
    ringW(d.x,top-75.5,66,12.5,1.6,"#ffd76a",0.8);
    textW("DESCOMPRESSÃO",d.x,top-71,11,800,"#ffd76a","center");
  }
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r||e.y<dView.t-80||302>dView.b)continue;
    lineW(e.x+18,302,e.x+18,e.y,3.4,"rgba(200,225,255,0.55)",1);
    lineW(e.x+e.w-18,302,e.x+e.w-18,e.y,3.4,"rgba(200,225,255,0.55)",1);
  }
  // grade de segurança do convés (privado.12), igual ao Canvas
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r)continue;
    for(const deckY of elevatorDeckYs(e)){
      const dist=Math.abs(e.y-deckY);
      if(dist<10||deckY<dView.t-40||deckY>dView.b+40)continue;
      const a=clamp((dist-10)/60,0,1)*0.85;
      rectW(e.x,deckY,e.w,10,"rgba(20,42,72,0.72)",a);
      rectW(e.x,deckY,e.w,3,"#7df3ff",a);
      for(let gx=e.x+12;gx<e.x+e.w-4;gx+=24)
        lineW(gx,deckY+10,gx+12,deckY+3,2,"rgba(191,252,255,0.55)",a);
    }
  }
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r)continue;
    for(const deckY of elevatorDeckYs(e)){
      if(deckY<dView.t-40||deckY>dView.b+40)continue;
      const pp=elevatorPanelPos(e,deckY),st=elevatorCallState(e,deckY);
      const col=st==="here"?"#51ff8a":st==="coming"?"#ffd76a":st==="queued"?"#ff9a5c":"#7df3ff";
      roundRectW(pp.x-17,deckY-72,34,52,7,"rgba(10,16,40,0.92)",1);
      ringW(pp.x,deckY-46,17,26,2.2,col,1);
      textW(st==="here"?"⇅":(e.dir<0?"▲":"▼"),pp.x,deckY-44,19,900,col,"center");
      circleW(pp.x,deckY-30,5,col,1);
      if(st==="queued")textW("FILA",pp.x,deckY-82,10,900,col,"center");
    }
  }
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r||e.y<dView.t-80||302>dView.b)continue;
    const tex=_elevTex.get(e.dy<0?-1:e.dy>0?1:0);
    if(tex)quadW(tex,e.x-16,e.y-86,e.w+32,e.h+102);
  }
  for(const e of state.elevators){
    if(e.x+e.w<dView.l||e.x>dView.r||e.y<dView.t-80||302>dView.b)continue;
    for(let i=0;i<5;i++)
      circleW(e.x+22+i*(e.w-44)/4,e.y+13,3.6,"#ffd76a",
        0.45+0.55*Math.abs(Math.sin(t*4+i*1.4)));
  }
  if(state.shortcut&&rectInView(state.shortcut.x,state.shortcut.y-30,
      state.shortcut.w,state.shortcut.h+30,60)){
    const p=state.shortcut,a=clamp(p.t,0,1);
    roundRectW(p.x,p.y,p.w,p.h,8,"#2c7a9e",a);
    rectW(p.x+4,p.y,p.w-8,4,"#7df3ff",a);
    textW("ATALHO · "+Math.ceil(p.t)+"s",p.x+p.w/2,p.y-10,14,800,
      "#dff8ff","center",a);
  }
}

/* ---------- interativos: templates por tipo/estado ---------- */
const _interTex=new Map();
function preloadInteractives(){
  _interTex.clear();
  const saved={list:state.interactives,time:state.time,
    camX:state.cam.x,camY:state.cam.y};
  state.cam.x=0;state.cam.y=0;
  const bake=(key2,fake,bounds,time)=>{
    state.time=time;
    const tex=capture("inter|"+key2+"|"+captureScale(),bounds,
      captureScale(),()=>{
        state.interactives=[fake];
        drawInteractives();
      },{});
    if(tex)_interTex.set(key2,tex);else miss("inter");
  };
  const bBounds={x:-56,y:-92,w:112,h:104};
  for(const hp of [30,24,18,12,6,1])
    for(let ph=0;ph<2;ph++)
      bake("barrel|"+hp+"|"+ph,
        {kind:"barrel",x:0,y:0,hp:hp,active:true},bBounds,
        ph?Math.PI/9.2:0);
  const pBounds={x:-58,y:-138,w:116,h:150};
  bake("panel|0",{kind:"panel",x:0,y:0,cd:0,active:true},pBounds,1.7);
  for(let cd=2;cd<=20;cd+=2)
    bake("panel|"+cd,{kind:"panel",x:0,y:0,cd:cd,active:true},pBounds,1.7);
  const padBounds={x:-64,y:-64,w:128,h:80};
  for(let ph=0;ph<8;ph++)
    bake("pad|"+ph,{kind:"pad",x:0,y:0,cd:0,active:true},padBounds,
      ph*(20/34)/8);
  state.interactives=saved.list;state.time=saved.time;
  state.cam.x=saved.camX;state.cam.y=saved.camY;
}
function drawInteractivesGL(){
  const iView=viewRect(160),t=state.time;
  for(const it of state.interactives){
    if(it.x<iView.l||it.x>iView.r||it.y<iView.t-60||it.y-90>iView.b)continue;
    let tex=null,bx=0,by=0,bw=0,bh=0;
    if(it.kind==="barrel"){
      if(!it.active)continue;
      const hp=it.hp>=30?30:it.hp>21?24:it.hp>15?18:
        it.hp>9?12:it.hp>3?6:1;
      const ph=Math.abs(Math.sin(t*4.6+it.x))>0.5?1:0;
      tex=_interTex.get("barrel|"+hp+"|"+ph);
      bx=it.x-56;by=it.y-92;bw=112;bh=104;
    }else if(it.kind==="panel"){
      const cd=it.cd>0?Math.min(20,Math.ceil(it.cd/2)*2):0;
      tex=_interTex.get("panel|"+cd);
      bx=it.x-58;by=it.y-138;bw=116;bh=150;
      if(cd<=0)
        ringW(it.x,it.y+3,44,11,2.6,"#7df3ff",
          0.35+0.4*Math.abs(Math.sin(t*3.6)));
    }else if(it.kind==="pad"){
      const ph=Math.floor(((t*34)%20)/20*8)%8;
      tex=_interTex.get("pad|"+ph);
      bx=it.x-64;by=it.y-64;bw=128;bh=80;
    }
    if(tex)quadW(tex,bx,by,bw,bh);
  }
}

/* ---------- armadilhas: frames discretos por fase ---------- */
const _trapBank=[]; // por índice: {idle:[],warning:[],active:[],cooldown:[],bounds}
function preloadTraps(){
  _trapBank.length=0;
  const traps=ensureTraps();
  const saved={traps:state.traps,time:state.time,timeLeft:state.timeLeft,
    camX:state.cam.x,camY:state.cam.y};
  const cycle={idle:3.4,warning:1.15,active:2.4,cooldown:2.1};
  const period=cycle.idle+cycle.warning+cycle.active+cycle.cooldown;
  const starts={idle:0,warning:cycle.idle,
    active:cycle.idle+cycle.warning,
    cooldown:cycle.idle+cycle.warning+cycle.active};
  const counts={idle:2,warning:4,active:6,cooldown:3};
  for(let i=0;i<traps.length;i++){
    const trap=traps[i];
    const bounds={x:trap.x-trap.w/2-26,y:trap.y-trap.zoneH-44,
      w:trap.w+52,h:trap.zoneH+64};
    const bank={bounds:bounds};
    state.cam.x=trap.x;state.cam.y=trap.y;
    for(const phase of ["idle","warning","active","cooldown"]){
      bank[phase]=[];
      const n=counts[phase];
      for(let k=0;k<n;k++){
        const frac=(k+0.5)/n;
        let clock=starts[phase]+frac*cycle[phase]-(trap.offset||0);
        clock=((clock%period)+period)%period;
        state.time=clock;
        state.timeLeft=MATCH.duration-clock;
        const key="trap|"+currentMap.id+"|"+i+"|"+phase+"|"+k+"|"+
          captureScale();
        const tex=capture(key,bounds,captureScale(),()=>{
          state.traps=[trap];
          drawTraps(null);
        },{large:true});
        bank[phase].push(tex);
        if(!tex)miss("trap");
      }
    }
    _trapBank.push(bank);
  }
  state.traps=saved.traps;state.time=saved.time;
  state.timeLeft=saved.timeLeft;
  state.cam.x=saved.camX;state.cam.y=saved.camY;
}
function drawTrapsGL(){
  const traps=ensureTraps(),clock=trapClock();
  for(let i=0;i<traps.length;i++){
    const trap=traps[i],bank=_trapBank[i];
    if(!bank||!inViewW(trap.x,trap.y-40,240))continue;
    const st=trapPhaseAt(trap,clock);
    trap.phase=st.phase;trap.phaseT=st.t;trap.phaseFrac=st.frac;
    const frames=bank[st.phase]||bank.idle;
    const idx=Math.min(frames.length-1,
      Math.floor(clamp(st.frac,0,0.999)*frames.length));
    const tex=frames[idx];
    if(tex)quadW(tex,bank.bounds.x,bank.bounds.y,
      bank.bounds.w,bank.bounds.h);
  }
}

/* ---------- pickups: ícone 1x + rótulo em primitivas/glifos ---------- */
const _pickupTex=new Map();
function pickupLabel(p){
  if(!p.active)return null;
  if(p.kind==="health")return "CURA +45";
  if(p.kind==="shield")return "ESCUDO +75";
  if(p.kind==="buff")return null;
  const F=window.SaltoFeatures;
  return WEAPONS[p.weapon].name.toUpperCase()+
    (F&&F.raritySuffix?F.raritySuffix(p.rarity):"");
}
function preloadPickups(){
  _pickupTex.clear();
  const saved={time:state.time,labels:state._labelsSeen,
    camX:state.cam.x,camY:state.cam.y};
  state.cam.x=0;state.cam.y=0;state.time=1.7;
  const bounds={x:-70,y:-70,w:140,h:140};
  const bake=(key2,fake)=>{
    const tex=capture("pickup|"+key2+"|"+captureScale()+
      "|"+(settings.custom?lookKey(settings.custom):""),
      bounds,captureScale(),()=>{
        state._labelsSeen=new Set();
        state._labelsSeen.add(pickupLabel(fake)||"buff");
        if(fake.kind==="buff"&&window.SaltoFeatures&&
           SaltoFeatures.drawBuffPickup)
          SaltoFeatures.drawBuffPickup(fake);
        else drawPickup(fake);
      },{kind:"p"}); // privado.11: página protegida, nunca reciclada
    if(tex)_pickupTex.set(key2,tex);else miss("pickup");
  };
  bake("health",{kind:"health",x:0,y:0,active:true,bob:0});
  bake("shield",{kind:"shield",x:0,y:0,active:true,bob:0});
  for(const id of WEAPON_ORDER)
    bake("weapon|"+id,{kind:"weapon",weapon:id,x:0,y:0,active:true,bob:0});
  const F=window.SaltoFeatures;
  if(F&&F.BUFFS)for(const id of Object.keys(F.BUFFS))
    bake("buff|"+id,{kind:"buff",buff:id,x:0,y:0,active:true,bob:0});
  state.time=saved.time;state._labelsSeen=saved.labels;
  state.cam.x=saved.camX;state.cam.y=saved.camY;
}
function drawPickupGL(p,showLabel){
  if(!p.active)return;
  const key2=p.kind==="weapon"?"weapon|"+p.weapon:
    p.kind==="buff"?"buff|"+p.buff:p.kind;
  const tex=_pickupTex.get(key2);
  if(tex&&GL.valid(tex))quadW(tex,p.x-70,p.y-70,140,140);
  else{
    // privado.11: fallback primitivo — pickup NUNCA invisível, mesmo se
    // a textura faltar (pedestal + ícone colorido + símbolo).
    const col=p.kind==="health"?"#51ff8a":
      p.kind==="shield"?"#7df3ff":p.kind==="buff"?"#c4b5fd":"#ffd76a";
    roundRectW(p.x-30,p.y+34,60,10,5,"rgba(10,6,26,0.85)",1);
    ringW(p.x,p.y+39,30,5,2,col,1);
    circleW(p.x,p.y+8,17,"rgba(10,6,26,0.85)",1);
    ringW(p.x,p.y+8,17,17,2.4,col,1);
    textW(p.kind==="health"?"✚":p.kind==="shield"?"⬢":
      p.kind==="buff"?"★":"◆",p.x,p.y+14,17,900,col,"center");
  }
  if(showLabel)drawPickupLabelGL(p,pickupLabel(p));
}
function drawPickupLabelGL(p,label){
  if(label){
    const color=p.kind==="health"?"#51ff8a":
      p.kind==="shield"?"#7df3ff":"#ffd76a";
    const y=p.y;
    const tw=textWidth(label,11,800)+14;
    roundRectW(p.x-tw/2,y+50,tw,17,8,"rgba(6,3,18,0.72)",1);
    ringW(p.x,y+58.5,tw/2,8.5,1.2,color,1);
    textW(label,p.x,y+62,11,800,"#ffffff","center");
  }
}

/* ---------- equipamentos: partes pré-assadas + overlay primitivo ----
   features.js decompõe torreta/mecha em partes finitas (sem tempo/
   timer/nome) + primitivas dinâmicas. Preload sobe TODAS as partes;
   gameplay só consome a sequence (stale interno se faltar algo),
   nunca assa/sobe. */
const _equipTex=new Map(); // "equip|"+key -> tex
let _equipPreloadStats=null;
function preloadEquipment(){
  // beta.3: reusa partes válidas entre partidas (loading).
  const F=window.SaltoFeatures;
  if(!F||!F.preloadEquipmentForGL)return;
  let stats=null;
  try{stats=F.preloadEquipmentForGL();}catch(e){}
  _equipPreloadStats=stats;
  if(stats&&stats.entries){
    for(const item of stats.entries){
      if(!item||!item.entry||!item.entry.canvas)continue;
      const hit=_equipTex.get(item.key);
      if(hit&&GL.valid(hit)){GL.touch(hit);continue;}
      const tex=uploadCanvas("equip|"+item.key,item.entry.canvas,
        {large:true});
      if(tex)_equipTex.set(item.key,tex);else miss("equip");
    }
  }
  // working set atual: garante textura de cada parte em uso agora
  if(F.P&&F.equipmentSpriteForGL){
    const warm=(kind,obj)=>{
      const spr=F.equipmentSpriteForGL(kind,obj);
      if(!spr||!spr.sequence)return;
      for(const item of spr.sequence){
        if(item.kind!=="part")continue;
        const hit=_equipTex.get(item.key);
        if(hit&&GL.valid(hit))continue;
        const tex=uploadCanvas("equip|"+item.key,item.entry.canvas,
        {large:true});
        if(tex)_equipTex.set(item.key,tex);else miss("equipWarm");
      }
    };
    for(const t of F.P.turrets)warm("turret",t);
    for(const v of F.P.vehicles)warm("vehicle",v);
  }
}
function angDiff(a,b){
  let d=(a-b)%(Math.PI*2);
  if(d>Math.PI)d-=Math.PI*2;
  if(d<-Math.PI)d+=Math.PI*2;
  return Math.abs(d);
}
const _equipQuadOpts={alpha:1,rot:0};
function drawEquipPrim(p){
  const a=p.alpha==null?1:p.alpha;
  switch(p.type){
    case "line":
      lineW(p.x1,p.y1,p.x2,p.y2,p.width||2,p.stroke||p.color||"#fff",a);
      break;
    case "circle":
      if(p.fill)circleW(p.x,p.y,p.r,p.fill,a);
      if(p.stroke)ringW(p.x,p.y,p.r,p.r,p.width||2,p.stroke,a);
      break;
    case "ellipse":
      ellipseW(p.x,p.y,p.rx,p.ry,p.fill||"#fff",a);
      if(p.stroke)ringW(p.x,p.y,p.rx,p.ry,p.width||2,p.stroke,a);
      break;
    case "ring":
      ringW(p.x,p.y,p.rx,p.ry,p.width||2,p.stroke||p.color||"#fff",a);
      break;
    case "poly": {
      const n=p.pointCount||p.points.length;
      const pts=[];
      for(let i=0;i<n;i++)pts.push([p.points[i][0],p.points[i][1]]);
      if(p.fill)polyW(pts,p.fill,a);
      if(p.stroke){
        for(let i=0;i<n;i++){
          const q=pts[i],r=pts[(i+1)%n];
          lineW(q[0],q[1],r[0],r[1],p.width||2,p.stroke,a);
        }
      }
      break;
    }
    case "roundRect":
      if(p.fill)roundRectW(p.x,p.y,p.w,p.h,p.r||6,p.fill,a);
      if(p.stroke)ringW(p.x+p.w/2,p.y+p.h/2,p.w/2,p.h/2,
        p.width||2,p.stroke,a);
      break;
    case "rect":
      rectW(p.x,p.y,p.w,p.h,p.fill||"#fff",a);
      break;
    case "text":
      textW(p.text,p.x,p.y,p.size||11,p.weight||800,
        p.color||"#ffffff",p.align||"center",a);
      break;
  }
}
function equipmentGL(kind,obj){
  const F=window.SaltoFeatures;
  if(!F||!F.equipmentSpriteForGL)return;
  const spr=F.equipmentSpriteForGL(kind,obj);
  if(!spr||!spr.sequence)return;
  for(const item of spr.sequence){
    if(item.kind==="part"){
      const tex=_equipTex.get(item.key);
      if(!tex)continue; // sem bake/upload no gameplay: pula a parte
      if(item.rot){
        _equipQuadOpts.alpha=1;_equipQuadOpts.rot=item.rot;
        quadW(tex,obj.x+item.glX,obj.y+item.glY,item.w,item.h,
          _equipQuadOpts);
      }else quadW(tex,obj.x+item.glX,obj.y+item.glY,item.w,item.h);
    }else if(item.kind==="prim"){
      drawEquipPrim(item);
    }
  }
}
function drawFeaturesWorldGL(){
  const F=window.SaltoFeatures;
  if(!F||!F.P)return;
  const P=F.P,wView=viewRect(220);
  const inW=(x,y)=>x>=wView.l&&x<=wView.r&&y>=wView.t-80&&y<=wView.b+80;
  for(const t of P.turrets)if(inW(t.x,t.y))equipmentGL("turret",t);
  for(const v of P.vehicles)if(inW(v.x,v.y))equipmentGL("vehicle",v);
  if(player&&player.alive&&
     (state.mode==="playing"||state.mode==="paused")&&
     F.interactPromptState){
    const p=F.interactPromptState(player);
    if(p&&p.visible){
      const o=p.obj,x=p.kind==="elevator"?(p.panelX!=null?p.panelX:o.x-58):o.x,y=p.kind==="elevator"?(p.deckY!=null?p.deckY:o.y)-92:p.kind==="mecha"?o.y-140:o.y-158;
      const w=Math.max(96,textWidth(p.label,11,900)+24),h=24;
      const color=p.usable?"#51ff8a":"#ff8a5c";
      roundRectW(x-w/2,y-h/2,w,h,12,"rgba(5,3,18,0.82)",1);
      ringW(x,y,w/2,h/2,1.6,color,0.9);
      textW(p.label,x,y+4,11,900,p.usable?"#b7ffc9":"#ffd9c2","center");
      polyW([[x-6,y+h/2+2],[x+6,y+h/2+2],[x,y+h/2+9]],color,1);
    }
  }
  for(const d of P.drones){
    if(!d.active||!inW(d.x,d.y))continue;
    roundRectW(d.x-24,d.y-13,48,26,10,"#172033",1);
    ringW(d.x,d.y,24,13,2.5,"#7df3ff",0.9);
    const spin=Math.sin(state.time*45)*12;
    lineW(d.x-34,d.y-16,d.x-12+spin,d.y-16,3,"rgba(125,243,255,0.75)",1);
    lineW(d.x+12-spin,d.y-16,d.x+34,d.y-16,3,"rgba(125,243,255,0.75)",1);
    circleW(d.x,d.y,6,"#51ff8a",1);
  }
  for(const s of P.strikes){
    if(!inW(s.x,s.y))continue;
    dashedCircleW(s.x,s.y,92+Math.sin(state.time*12)*8,
      "rgba(255,92,92,0.9)",1,3,8,state.time*0.4);
    textW("BOMBARDEIO",s.x,s.y-104,13,900,"#ff8a5c","center");
  }
  if(P.missionState&&P.missionState.escort){
    const e=P.missionState.escort;
    roundRectW(e.x-34,e.y-20,68,40,14,"#172033",1);
    ringW(e.x,e.y,34,20,3,"#7df3ff",0.9);
    circleW(e.x,e.y,9,"#51ff8a",1);
    textW("SONDA",e.x,e.y-28,10,900,"#ffffff","center");
  }
  for(const f of state.fighters){
    if(f.abilityT>0&&f.alive&&inW(f.x,f.y)){
      const r=52+(0.45-f.abilityT)*70;
      ringW(f.x,f.y-8,r,r,3,"#c4b5fd",Math.min(0.75,f.abilityT*1.6));
    }
  }
}

/* ---------- lutadores: banco de poses pré-assado (nearest) ---------- */
const _fighterBank=new Map(); // assinatura -> [entradas]
const _fighterTexByKey=new Map();
function fighterBankSig(f){
  return lookKey(f.look)+"|"+(f.isPlayer?1:0)+"|"+
    (swordModelFor(f)||"bot");
}
function fighterBodyCanvas(sprite){
  // sprite.body JÁ é o recorte alpha-bbox do bake (game.js), com
  // bodyX/bodyY/bodyW/bodyH próprios. A privado.3 recortava esse
  // canvas como se ele cobrisse AURA_BOUNDS inteiro: deslocava/
  // cortava o corpo e o personagem ficava pequeno, escuro e
  // ilegível no POCO. Upload direto do body preserva escala/cor.
  return {canvas:sprite.body,bodyX:sprite.bodyX,bodyY:sprite.bodyY,
    bodyW:sprite.bodyW,bodyH:sprite.bodyH};
}
function bakeFighterPose(f,desc){
  const clone=Object.assign({},f);
  clone.alive=desc.alive!==false;
  clone.onGround=!!desc.ground;
  clone.jumps=desc.ground?0:(desc.jumps||1);
  clone.vx=desc.vx||0;clone.vy=desc.vy||0;
  clone.runPhase=desc.run||0;
  clone.facing=desc.facing||1;
  clone.aim=desc.aim||0;clone.aimPitch=desc.pitch||0;
  clone.weapon=desc.weapon||f.weapon;
  clone.crouchAmt=desc.crouch||0;
  clone.landT=0;clone.flinchT=0;clone.takeoffT=0;clone.recoilT=0;
  clone.deadT=desc.dead||0;
  clone.pickupAnimT=0;clone.swapAnimT=0;clone.spawnAnimT=0;
  clone.reloadDur=1000;
  clone.reloadT=desc.reload!=null?(1-desc.reload)*1000:0;
  clone.meleeDur=0.46;
  clone.meleeT=desc.melee!=null?(1-desc.melee)*0.46:0;
  clone.turretId=null;clone.vehicleId=null;
  clone.muzzle=0;clone.slowT=0;clone.hurtFlash=0;clone.invisibleT=0;
  // beta.3 (loading): pose quantizada já assada/subida e ainda válida
  // é reusada sem re-assar nem re-subir — vale entre partidas.
  const specKey=fighterSpriteSpec(clone).key+"|body";
  const cached=_fighterTexByKey.get(specKey);
  if(cached&&GL.valid(cached.tex)){
    GL.touch(cached.tex);
    return {desc:desc,tex:cached.tex,pose:cached.pose,
      bodyX:cached.bodyX,bodyY:cached.bodyY,bodyW:cached.bodyW,
      bodyH:cached.bodyH};}
  if(cached)_fighterTexByKey.delete(specKey);
  const sprite=fighterSprite(clone);
  if(!sprite){miss("fighterSprite");return null;}
  const cacheKey=sprite.key+"|body";
  let entry=_fighterTexByKey.get(cacheKey);
  if(entry&&!GL.valid(entry.tex)){_fighterTexByKey.delete(cacheKey);entry=null;}
  if(!entry){
    const cropped=fighterBodyCanvas(sprite);
    const tex=uploadCanvas("fighter|"+cacheKey,cropped.canvas,{kind:"f"});
    if(!tex){miss("fighterTex");return null;}
    entry={tex:tex,pose:sprite.pose,bodyX:cropped.bodyX,
      bodyY:cropped.bodyY,bodyW:cropped.bodyW,bodyH:cropped.bodyH};
    _fighterTexByKey.set(cacheKey,entry);
  }
  return {desc:desc,tex:entry.tex,pose:entry.pose,
    bodyX:entry.bodyX,bodyY:entry.bodyY,bodyW:entry.bodyW,
    bodyH:entry.bodyH};
}
const _fighterBankCache=new Map();
function preloadFighters(){
  _fighterBank.clear();
  // beta.3: _fighterTexByKey NÃO é limpo — poses válidas são reusadas
  // na próxima partida (loading bem mais rápido ao rejogar).
  const saved={time:state.time,view:cameraViewCurrent,
    budget:_spriteBakeBudget,lod:_fighterLod,bodyOnly:_fighterBodyOnly};
  state.time=0;cameraViewCurrent=1300;_fighterLod="normal";
  _spriteBakeBudget=1000000;
  // corpo sem contorno assado: o GL desenha contorno/aura por shader;
  // pular tint+contorno no bake acelera o preload do banco maior.
  _fighterBodyOnly=true;
  const perf=isPerf();
  const roster=state.fighters.slice();
  // Drones que o chefe convoca no meio da missão: banco pronto desde o
  // preload (matchSignature os ignora, então não há re-preload no combate).
  if(roster.some(f=>f.isBoss)){
    for(const accent of ["#ffb020","#a3e635","#ff5c5c"]){
      const look=Object.assign({},DEFAULT_CUSTOM,
        {character:"robo",primary:"#374151",accent:accent});
      const drone=makeFighter({name:"Drone",type:"robot",look},99);
      drone.featureScale=0.78;drone.weapon="smg";
      roster.push(drone);
    }
  }
  const bankWeaponsBySig=new Map();
  for(const f of roster){
    const sig=fighterBankSig(f);
    delete f._glBankSig; // visual pode ter mudado entre partidas
    if(_fighterBank.has(sig)){
      // mesmo visual: compartilha o banco E a lista de armas dele —
      // o bot só equipa arma que tem pose nesse banco (privado.10)
      f._bankWeapons=bankWeaponsBySig.get(sig)||f._bankWeapons;
      continue;
    }
    const human0=isHumanFighter(f);
    const pref0=(f.personality&&f.personality.weaponPref)||[];
    const cacheKey=sig+"|w14|"+(human0?"H":pref0.join(","))+"|"+
      (perf?"p":"q")+"|"+settings.quality;
    const cachedBank=_fighterBankCache.get(cacheKey);
    if(cachedBank&&cachedBank.length){
      f._bankWeapons=cachedBank._weapons||f._bankWeapons;
      bankWeaponsBySig.set(sig,f._bankWeapons);
      let valid=0;
      for(const e of cachedBank)if(GL.valid(e.tex)){valid++;GL.touch(e.tex);}
      if(valid===cachedBank.length){
        _fighterBank.set(sig,cachedBank);continue;
      }
      // só re-assar as poses cuja textura foi reciclada
      for(let i=0;i<cachedBank.length;i++){
        if(GL.valid(cachedBank[i].tex))continue;
        const e=bakeFighterPose(f,cachedBank[i].desc);
        if(e)cachedBank[i]=e;
      }
      _fighterBank.set(sig,cachedBank);continue;
    }
    const bank=[];
    const add=desc=>{
      const e=bakeFighterPose(f,desc);
      if(e)bank.push(e);
    };
    // Humano (local e convidado LAN) pode usar qualquer arma; bot usa as
    // preferidas (+ atual). ANTES: arma fora da principal tinha UMA pose
    // no banco e a penalidade de arma errada prendia o lutador nela —
    // personagem estático ao trocar de arma (vídeo do Gabriel, .5).
    // Agora cada arma relevante tem o ciclo animado completo.
    const human=isHumanFighter(f);
    const pref=(f.personality&&f.personality.weaponPref)||[];
    const weapons=[];
    const pushW=w=>{if(w&&!weapons.includes(w))weapons.push(w);};
    pushW(f.weapon);
    if(human)for(const id of WEAPON_ORDER)pushW(id);
    else{for(const id of pref)pushW(id);pushW("pistol");}
    // privado.10: bot só equipa arma desta lista (preferidas + pistola
    // + inicial). Antes a pistola nem tinha pose no banco do bot e arma
    // pega fora da preferência aparecia errada na mão.
    f._bankWeapons=weapons.slice();
    bankWeaponsBySig.set(sig,f._bankWeapons);
    const runSteps=human?(perf?6:8):(perf?4:6);
    const idleAims=human?(perf?[-0.9,-0.45,0,0.45,0.9,1.35]
        :[-1.35,-0.9,-0.45,0,0.45,0.9,1.35])
      :[-0.9,-0.45,0,0.45,0.9,1.35];
    const airVys=human?[-650,-150,450]:[-650,450];
    for(const weapon of weapons){
      for(const facing of [1]){ // privado.14: esquerda = espelho (flipX), metade dos bakes
        const baseAim=facing>0?0:Math.PI;
        for(let i=0;i<runSteps;i++)
          add({ground:true,facing:facing,run:i/runSteps*Math.PI*2,
            vx:facing*300,aim:baseAim,weapon:weapon});
        // privado.13: corrida diagonal de verdade. Antes só a corrida
        // horizontal existia e a mira varrida era parado: andando e
        // atirando na diagonal, braços/arma ficavam horizontais.
        for(const ao of [-0.9,-0.45,0.45,0.9])
          for(let i=0;i<runSteps;i+=2)
            add({ground:true,facing:facing,run:i/runSteps*Math.PI*2,
              vx:facing*300,pitch:ao,aim:baseAim+ao*facing,weapon:weapon});
        for(const ao of [-0.75,0.75])
          add({ground:false,facing:facing,vy:ao<0?-450:450,
            vx:facing*220,pitch:ao,aim:baseAim+ao*facing,weapon:weapon});
        for(const ao of idleAims)
          add({ground:true,facing:facing,run:0,vx:0,pitch:ao,
            aim:baseAim+ao*facing,weapon:weapon,idle:true});
        for(const vy of airVys)
          add({ground:false,facing:facing,vy:vy,vx:facing*180,
            aim:baseAim,weapon:weapon});
        // mira p/ baixo coerente em todo estado (beta.2): agachado,
        // correndo e no ar têm pose própria com pitch — antes só havia
        // agachado mirando reto e o pick caía em pose torta/estática.
        add({ground:true,facing:facing,crouch:1,vx:0,
          aim:baseAim,weapon:weapon});
        for(const ao of [0.9,1.35])
          add({ground:true,facing:facing,crouch:1,vx:0,pitch:ao,
            aim:baseAim+ao*facing,weapon:weapon});
        for(let i=0;i<runSteps;i+=2)
          add({ground:true,facing:facing,run:i/runSteps*Math.PI*2,
            vx:facing*300,pitch:1.2,aim:baseAim+1.2*facing,weapon:weapon});
        add({ground:false,facing:facing,vy:450,vx:facing*180,pitch:1.2,
          aim:baseAim+1.2*facing,weapon:weapon});
        // recarga andando (beta.2): ciclo de corrida completo com as
        // mãos recarregando — antes só existia recarga parado e o
        // personagem deslizava estático ao recarregar em movimento.
        for(let i=0;i<runSteps;i++)
          add({ground:true,facing:facing,run:i/runSteps*Math.PI*2,
            vx:facing*300,aim:baseAim,weapon:weapon,reload:0.5});
        for(const rp of [0.2,0.8])
          add({ground:true,facing:facing,run:Math.PI/2,
            vx:facing*300,aim:baseAim,weapon:weapon,reload:rp});
        for(const ao of [-0.6,0.6])
          add({ground:true,facing:facing,run:Math.PI/2,
            vx:facing*300,pitch:ao,aim:baseAim+ao*facing,
            weapon:weapon,reload:0.5});
        for(const rp of [0.2,0.5,0.8])
          add({ground:true,facing:facing,run:0,vx:0,aim:baseAim,
            weapon:weapon,reload:rp,idle:true});
        add({ground:false,facing:facing,vy:450,vx:facing*180,
          aim:baseAim,weapon:weapon,reload:0.5});
      }
    }
    // espada/morte (privado.10): a arma de fogo baixada na outra mão é
    // a equipada de verdade — poses por arma do banco, com menos
    // passos que o ciclo principal para não pesar o preload.
    for(const weapon of weapons){
      for(const facing of [1]){ // privado.14: esquerda = espelho (flipX), metade dos bakes
        const baseAim=facing>0?0:Math.PI;
        const meleeSteps=human?3:2;
        for(let i=0;i<meleeSteps;i++)
          add({ground:true,facing:facing,run:0,vx:0,aim:baseAim,
            weapon:weapon,melee:(i+0.5)/meleeSteps});
      }
      add({alive:false,ground:false,facing:1,dead:0.55,
        weapon:weapon});
    }
    bank._weapons=f._bankWeapons;
    _fighterBank.set(sig,bank);
    _fighterBankCache.set(cacheKey,bank);
    if(_fighterBankCache.size>24){
      const first=_fighterBankCache.keys().next().value;
      if(first!==cacheKey)_fighterBankCache.delete(first);
    }
  }
  state.time=saved.time;cameraViewCurrent=saved.view;
  _spriteBakeBudget=saved.budget;_fighterLod=saved.lod;
  _fighterBodyOnly=saved.bodyOnly;
}
function fighterDescOf(f){
  return {
    alive:f.alive,ground:!!f.onGround,facing:f.facing||1,
    run:((f.runPhase||0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2),
    vx:f.vx||0,vy:f.vy||0,aim:f.aim||0,weapon:f.weapon,
    crouch:f.crouchAmt||0,
    idle:!!f.onGround&&Math.abs(f.vx||0)<25&&(f.crouchAmt||0)<0.3,
    melee:(f.meleeT||0)>0?1-f.meleeT/(f.meleeDur||0.46):null,
    reload:(f.reloadT||0)>0?reloadProgress(f):null,
    dead:!f.alive?clamp((f.deadT||0)/1.15,0,1):null,
  };
}
function pickFighterPose(f){
  const sig=f._glBankSig||(f._glBankSig=fighterBankSig(f));
  const bank=_fighterBank.get(sig);
  if(!bank||!bank.length)return null;
  const d=fighterDescOf(f);
  // privado.14: banco só facing=1; facing=-1 escolhe a pose espelhada
  // (mira/vx invertidos) e desenha com flipX — mesmo visual, metade
  // dos bakes/uploads no loading frio.
  const mirror=(d.facing||1)<0;
  if(mirror){d.facing=1;d.aim=Math.PI-d.aim;d.vx=-(d.vx||0);}
  let best=null,bestScore=1e18;
  for(let i=0;i<bank.length;i++){
    const e=bank[i],bd=e.desc;
    if(!GL.valid(e.tex))continue;
    // privado.10: arma na mão é a equipada, sem exceção — pose de outra
    // arma nunca vence por estado parecido (antes a penalidade 9 perdia
    // para agachar/recarregar/facing e ele segurava uma atirando outra).
    if(bd.weapon!==d.weapon)continue;
    // privado.11: classe de estado é rígida — sem espada na mão fora do
    // golpe, sem pose de morte vivo, sem pose normal morto. Antes, com
    // poses de corrida recicladas, a pose de espada (assada por último)
    // vencia e o boneco atirava/andava de espada gigante (privado.10).
    if((bd.melee!=null)!==(d.melee!=null))continue;
    if((bd.dead!=null)!==(d.dead!=null))continue;
    let score=0;
    if((bd.alive!==false)!==!!d.alive)score+=200;
    if(d.dead!=null&&bd.dead!=null)
      score+=Math.abs(bd.dead-d.dead)*30;
    else if((d.dead!=null)!==(bd.dead!=null))score+=60;
    if((bd.melee!=null)!==(d.melee!=null))score+=26;
    else if(d.melee!=null)score+=Math.abs(bd.melee-d.melee)*22;
    if((bd.reload!=null)!==(d.reload!=null))score+=12;
    else if(d.reload!=null)score+=Math.abs(bd.reload-d.reload)*4;
    if((bd.facing||1)!==d.facing)score+=14;
    if(!!bd.ground!==d.ground)score+=10;
    if(Math.abs((bd.crouch||0)-d.crouch)>0.45)score+=11;
    score+=angDiff(bd.aim||0,d.aim)*5.2; // privado.13: mira manda na pose
    if(d.ground&&bd.ground){
      if(d.idle&&!bd.idle)score+=3.2;
      if(!d.idle&&bd.idle)score+=3.2;
      if(!d.idle){
        let rd=Math.abs(((bd.run||0)-d.run)%(Math.PI*2));
        if(rd>Math.PI)rd=Math.PI*2-rd;
        score+=rd*1.7;
      }
    }
    if(!d.ground&&!bd.ground)
      score+=Math.abs((bd.vy||0)-d.vy)/420;
    if(score<bestScore){bestScore=score;best=e;}
  }
  if(!best||!GL.valid(best.tex))return null;
  if(!mirror)return best;
  if(!best._mirror){
    const p=best.pose||{};
    const mirSword=sw=>sw?Object.assign({},sw,{
      hand:[-sw.hand[0],sw.hand[1]],angle:Math.PI-sw.angle,
      dir:-(sw.dir||1),
      second:sw.second?Object.assign({},sw.second,{
        hand:[-sw.second.hand[0],sw.second.hand[1]],
        angle:Math.PI-sw.second.angle}):sw.second}):sw;
    best._mirror={desc:best.desc,tex:best.tex,flip:true,
      bodyX:-(best.bodyX+best.bodyW),bodyY:best.bodyY,
      bodyW:best.bodyW,bodyH:best.bodyH,
      pose:Object.assign({},p,{
        grip:p.grip?[-p.grip[0],p.grip[1]]:p.grip,
        gunAngle:p.gunAngle!=null?Math.PI-p.gunAngle:p.gunAngle,
        sword:mirSword(p.sword)})};
  }
  return best._mirror;
}
function fighterQuadRect(f,entry){
  const S=FIGHTER_BODY_SCALE*(f.featureScale||1);
  const iceDip=(f.iceDipT||0)>0?
    Math.sin((1-f.iceDipT/0.42)*Math.PI)*13:0;
  return {
    x:f.x+entry.bodyX*S,
    y:f.y+iceDip+31+(entry.bodyY-31)*S,
    w:entry.bodyW*S,h:entry.bodyH*S,S:S,
  };
}
const _auraOpts={mode:0,color:null,alpha:1,p0:0,uvRect:null,flipX:false};
let _auraFlip=false;
function auraQuad(tex,rect,color,alpha,radiusWorld){
  const pad=radiusWorld+2;
  const uPad=pad/rect.w*(tex.u1-tex.u0);
  const vPad=pad/rect.h*(tex.v1-tex.v0);
  const texelsPerWorld=tex.w/rect.w;
  _auraOpts.mode=GL.MODE.AURA;
  _auraOpts.color=color;_auraOpts.alpha=alpha;
  _auraOpts.p0=Math.max(1,radiusWorld*texelsPerWorld);
  if(!_auraOpts.uvRect)_auraOpts.uvRect=[0,0,0,0];
  _auraOpts.uvRect[0]=tex.u0-uPad;_auraOpts.uvRect[1]=tex.v0-vPad;
  _auraOpts.uvRect[2]=tex.u1+uPad;_auraOpts.uvRect[3]=tex.v1+vPad;
  _auraOpts.flipX=_auraFlip;
  GL.quad(tex,sx(rect.x-pad),sy(rect.y-pad),
    (rect.w+pad*2)*cam.zoom,(rect.h+pad*2)*cam.zoom,_auraOpts);
}
function drawAuraGL(f,tex,rect,pose){
  const st=auraState(f);
  if(!st.any)return;
  const S=rect.S;
  const toWX=px=>f.x+px*FIGHTER_BODY_SCALE;
  const toWY=py=>f.y+31+(py-31)*FIGHTER_BODY_SCALE;
  // camadas: escudo azul / cura verde / spawn laranja (2ª pele)
  for(let layer=0;layer<3;layer++){
    let rgb=null,alpha=0,kind=null;
    if(layer===0&&st.shield){
      rgb="#38bdf8";kind="shield";
      alpha=clamp(f.auraShieldT/3.6,0.25,1);
    }else if(layer===1&&st.heal){
      rgb="#4ade80";kind="heal";
      alpha=clamp(f.auraHealT/3.6,0.25,1);
    }else if(layer===2&&st.spawn){
      rgb="#ff8a2a";kind="spawn";
      alpha=clamp(f.spawnProtectT/HUMAN_SURVIVAL.spawnImmunity,0.35,1);
    }
    if(!rgb)continue;
    const pulse=0.5+0.5*Math.sin(state.time*7+f.idx*2.1);
    auraQuad(tex,rect,rgb,alpha*0.34,(4.8+pulse*1.2)*S);
    auraQuad(tex,rect,rgb,alpha*0.92,3.1*S);
    auraQuad(tex,rect,"#ffffff",alpha*0.50,1.7*S);
    // sem partículas decorativas fora do corpo: só a segunda pele
  }
  if(st.hit){
    const t=1-f.auraHitT/0.5;
    auraQuad(tex,rect,"#38bdf8",0.95*(1-t),3.4*S);
    auraQuad(tex,rect,"#ffffff",0.55*(1-t),1.8*S);
  }
}
/* rastro da espada em primitivas (faixa de luz / fantasmas do bot) */
function drawSwordTrailGL(f,pose){
  if(!pose||!pose.sword)return;
  const sw=pose.sword;
  if(sw.phase!=="cortando"&&sw.phase!=="terminando")return;
  let st=null;
  try{st=swordStyle(f,charPalette(f));}catch(e){}
  if(!st)return;
  const S=FIGHTER_BODY_SCALE*(f.featureScale||1);
  const hx=f.x+sw.hand[0]*S,hy=f.y+31+(sw.hand[1]-31)*S;
  if(!st.chunky){
    for(let i=5;i>=1;i--){
      const a=sw.angle-pose.dir*i*0.22;
      const len=(st.len||46)*S,ca=Math.cos(a),sa=Math.sin(a);
      const px2=-sa*3.2*S,py2=ca*3.2*S;
      polyW([[hx+px2,hy+py2],[hx+ca*len,hy+sa*len],
        [hx-px2,hy-py2]],st.core,sw.alpha*0.30*(1-i/8));
    }
    return;
  }
  const ribbon=(one,sign)=>{
    const sweep=1.05,r0=st.len*0.42*S,r1=st.len*1.02*S;
    const ohx=f.x+one.hand[0]*S,ohy=f.y+31+(one.hand[1]-31)*S;
    const a1=one.angle,a0=one.angle-pose.dir*sign*sweep;
    for(let i=0;i<14;i++){
      const t0=i/14,t1=(i+1)/14;
      const aa0=a0+(a1-a0)*t0,aa1=a0+(a1-a0)*t1;
      polyW([
        [ohx+Math.cos(aa0)*r1,ohy+Math.sin(aa0)*r1],
        [ohx+Math.cos(aa1)*r1,ohy+Math.sin(aa1)*r1],
        [ohx+Math.cos(aa1)*r0,ohy+Math.sin(aa1)*r0],
        [ohx+Math.cos(aa0)*r0,ohy+Math.sin(aa0)*r0],
      ],i>10?st.light:st.glow,sw.alpha*0.30*Math.pow(t0,1.6));
    }
  };
  ribbon(sw,1);
  if(sw.second)ribbon(sw.second,-1);
}
function drawFighterBodyGL(f,entry){
  const r=fighterQuadRect(f,entry);
  // privado.10: recoil da arma equipada no caminho GL (o banco de poses
  // é assado sem recoil) — corpo+arma recuam juntos na direção contrária
  // da mira, mais nas armas pesadas; o clarão acompanha a ponta.
  let recoilX=0,recoilY=0;
  if((f.recoilT||0)>0&&f.alive&&!(f.meleeT>0)&&!f.turretId){
    const w=WEAPONS[f.weapon];
    const amt=clamp(f.recoilT/130,0,1)*
      Math.min(6,1.5+((w&&w.recoil)||16)*0.03)*r.S;
    recoilX=-Math.cos(f.aim||0)*amt;
    recoilY=-Math.sin(f.aim||0)*amt;
    r.x+=recoilX;r.y+=recoilY;
  }
  // Contorno escuro primeiro: desenhado depois da aura (como na .5),
  // ele cobria quase toda a faixa colorida e a aura sumia no POCO.
  _auraFlip=!!entry.flip;
  auraQuad(entry.tex,r,"#04020e",f.invisibleT>0?0.20:0.62,1.9*r.S);
  drawAuraGL(f,entry.tex,r,entry.pose);
  if(f.spawnProtectT>0&&!isHumanFighter(f))
    auraQuad(entry.tex,r,"#ffffff",
      0.42+0.30*Math.abs(Math.sin(state.time*9)),2.6*r.S);
  _auraFlip=false;
  _glyphOpts.alpha=f.invisibleT>0?0.34:1;_glyphOpts.color=null;
  _glyphOpts.flipX=!!entry.flip;
  quadW(entry.tex,r.x,r.y,r.w,r.h,_glyphOpts);
  _glyphOpts.alpha=1;_glyphOpts.flipX=false;
  if((f.slowT||0)>0){
    _auraOpts.mode=GL.MODE.TINT;_auraOpts.color="#9be9ff";
    _auraOpts.alpha=0.34;_auraOpts.p0=0;_auraOpts.uvRect=null;
    _auraOpts.flipX=!!entry.flip;
    GL.quad(entry.tex,sx(r.x),sy(r.y),r.w*cam.zoom,r.h*cam.zoom,
      _auraOpts);
  }
  if((f.hurtFlash||0)>0){
    _auraOpts.mode=GL.MODE.TINT;_auraOpts.color="#ff3b3b";
    _auraOpts.alpha=clamp(f.hurtFlash/160,0,1)*0.34;
    _auraOpts.p0=0;_auraOpts.uvRect=null;_auraOpts.flipX=!!entry.flip;
    GL.quad(entry.tex,sx(r.x),sy(r.y),r.w*cam.zoom,r.h*cam.zoom,
      _auraOpts);
  }
  const pose=entry.pose;
  if((f.meleeT||0)>0)drawSwordTrailGL(f,pose);
  if((f.muzzle||0)>0&&f.alive&&pose&&!pose.turret){
    const gx=f.x+recoilX+(pose.grip[0]+
      Math.cos(pose.gunAngle)*GUN_ORIGIN_AHEAD)*r.S;
    const gy=f.y+31+recoilY+(pose.grip[1]+
      Math.sin(pose.gunAngle)*GUN_ORIGIN_AHEAD-31)*r.S;
    const mx=(WEAPON_MUZZLE_X[f.weapon]||30)*FIGHTER_GUN_SCALE+1;
    const fl=(16+Math.sin(state.time*90+(f.idx||0)*7)*5)*r.S;
    const ca=Math.cos(pose.gunAngle),sa=Math.sin(pose.gunAngle);
    const tipX=gx+ca*mx*r.S,tipY=gy+sa*mx*r.S;
    glowW(tipX,tipY,13*r.S,"#ff9632",0.75);
    const px2=-sa,py2=ca;
    polyW([[tipX+px2*5.4*r.S,tipY+py2*5.4*r.S],
      [tipX+ca*fl,tipY+sa*fl],
      [tipX-px2*5.4*r.S,tipY-py2*5.4*r.S]],"#ffe08c",0.96,GL.BLEND.ADD);
    polyW([[tipX+px2*2.4*r.S,tipY+py2*2.4*r.S],
      [tipX+ca*fl*0.55,tipY+sa*fl*0.55],
      [tipX-px2*2.4*r.S,tipY-py2*2.4*r.S]],"#ffffff",0.95,GL.BLEND.ADD);
  }
}
const _labelTex=new Map();
function preloadLabels(){
  // beta.3: reusa rótulos válidos entre partidas (loading mais
  // rápido) e guarda em página protegida "t" (nunca reciclada).
  for(const f of state.fighters){
    if(f.isPlayer)continue;
    for(const ally of [false,true]){
      const label=f.name+(ally?" · ALIADO":"");
      const key=label+"|"+(ally?1:0);
      const hit=_labelTex.get(key);
      if(hit&&GL.valid(hit.tex)){GL.touch(hit.tex);continue;}
      const ls=fighterLabelSprite(label,ally);
      const tex=uploadCanvas("flabel|"+key,ls.canvas,{kind:"t"});
      if(tex)_labelTex.set(key,{tex:tex,w:ls.w,h:ls.h});
    }
  }
}
function drawFightersGL(){
  const viewHW=VW/2/cam.zoom+140,viewHH=VH/2/cam.zoom+160;
  const visible=[];
  for(const f of state.fighters){
    if(Math.abs(f.x-state.cam.x)>=viewHW||
       Math.abs(f.y-state.cam.y)>=viewHH)continue;
    visible.push(f);
  }
  // sombras + anel VOCÊ
  for(const f of visible){
    if(!f.alive){
      if((f.deadT||0)<1.15&&f.respawnT<9000)
        ellipseW(f.x+7,f.y+f.h/2+7,24,5.5,"#000000",0.30);
      continue;
    }
    const ss=f.onGround?1:0.72;
    ellipseW(f.x+6,f.y+f.h/2+7,34*ss,9.5*ss,"#000000",0.38);
    ellipseW(f.x+6,f.y+f.h/2+7,26*ss,7*ss,"#000000",0.55);
    const marker=playerMarkerGeometry(f);
    if(marker.visible){
      const pulse=0.72+0.28*Math.abs(Math.sin(state.time*5.2));
      ellipseW(marker.ringX,marker.ringY,marker.ringRx+5,
        marker.ringRy+2,"#ff8a2a",0.28+0.2*pulse);
      ringW(marker.ringX,marker.ringY,marker.ringRx,marker.ringRy,3.4,
        "#ff8a2a",1);
      ringW(marker.ringX,marker.ringY,marker.ringRx-4,marker.ringRy-2,
        1.7,"#ffffff",0.95);
    }
  }
  // corpos (banco de poses; stale se lutador novo sem banco)
  for(const f of visible){
    if(!f.alive&&!((f.deadT||0)<1.15&&f.respawnT<9000))continue;
    const stale=f._glPoseEntry;
    const meleeNow=(f.meleeT||0)>0,deadNow=!f.alive;
    const entry=pickFighterPose(f)||
      (stale&&stale.desc&&stale.desc.weapon===f.weapon&&
       (stale.desc.melee!=null)===meleeNow&&
       (stale.desc.dead!=null)===deadNow&&GL.valid(stale.tex)?stale:null);
    if(entry){
      f._glPoseEntry=entry;
      drawFighterBodyGL(f,entry);
    }else if(f.alive){
      // privado.11: lutador nunca invisível — silhueta primitiva com a
      // arma equipada na direção da mira até o banco se recuperar.
      const col=(f.look&&f.look.primary)||"#8b5cf6";
      circleW(f.x,f.y-38,11,col,1);
      roundRectW(f.x-11,f.y-28,22,52,8,col,1);
      lineW(f.x,f.y-14,f.x+Math.cos(f.aim||0)*34,
        f.y-14+Math.sin(f.aim||0)*34,5,"#e8e4ff",1);
    }
  }
  // marcadores/rótulos/barras
  for(const f of visible){
    if(!f.alive)continue;
    const marker=playerMarkerGeometry(f);
    if(marker.visible){
      const pulse=0.72+0.28*Math.abs(Math.sin(state.time*5.2));
      const tw=textWidth("VOCÊ",12,900)+18;
      roundRectW(marker.labelX-tw/2,marker.labelY-13,tw,18,9,
        "rgba(80,32,0,0.88)",1);
      ringW(marker.labelX,marker.labelY-4,tw/2,9,1.8,"#ffb35c",0.95);
      textW("VOCÊ",marker.labelX,marker.labelY,12,900,"#ffffff","center");
      glowW(marker.chevronX,marker.chevronY-3,26,"#ff8a2a",0.55*pulse);
      polyW([[marker.chevronX-10,marker.chevronY-9],
        [marker.chevronX+10,marker.chevronY-9],
        [marker.chevronX,marker.chevronY+3]],"#ffb35c",1);
    }
    const evMark=fighterEventEffect(f);
    if(evMark){
      const mx=f.x+36,my=f.y-70+Math.sin(state.time*5+(f.idx||0))*2;
      circleW(mx,my,11,"rgba(8,4,24,0.78)",1);
      ringW(mx,my,11,11,2,evMark.color,1);
      textW(evMark.icon,mx,my+4,11,400,"#ffffff","center");
    }
    const ally=isFriendlyFighter(player,f);
    if(f.team!=null&&!(f.isPlayer&&(f.turretId||f.vehicleId))){
      const col=ally?"#51ff8a":f.team===0?"#38c8ff":"#ff5c5c";
      if(ally)polyW([[f.x,f.y-92],[f.x+7,f.y-84],[f.x,f.y-76],
        [f.x-7,f.y-84]],col,1);
      else polyW([[f.x-7,f.y-88],[f.x+7,f.y-88],[f.x,f.y-78]],col,1);
    }
    if(!f.isPlayer&&!f.turretId&&!f.vehicleId){
      const label=f.name+(ally&&isHumanFighter(f)?" · ALIADO":"");
      const lt=_labelTex.get(label+"|"+(ally?1:0))||
        _labelTex.get(f.name+"|0");
      if(lt&&GL.valid(lt.tex))quadW(lt.tex,f.x-lt.w/2,f.y-72,lt.w,lt.h);
      else{
        const tw=textWidth(label,11,700)+14;
        roundRectW(f.x-tw/2,f.y-72,tw,15,7,"rgba(6,3,18,0.62)",1);
        textW(label,f.x,f.y-61,11,700,ally?"#b9ffd2":"#ffffff","center");
      }
      roundRectW(f.x-26,f.y-56,52,6.5,3,"rgba(0,0,0,0.55)",1);
      roundRectW(f.x-25,f.y-55,50*clamp(f.hp/(f.hpMax||100),0,1),4.5,2,
        f.hp>35?"#51ff8a":"#ff5c5c",1);
      if(f.shield>0)
        roundRectW(f.x-25,f.y-61,50*clamp(f.shield/100,0,1),3.4,2,
          "#7df3ff",1);
    }
    if(f.pickupAnimT>0){
      const t=1-f.pickupAnimT/0.55;
      ringW(f.x,f.y+30,16+t*40,6+t*10,3.4,"#ffd76a",0.9*(1-t));
    }
    if(f.reloadT>0){
      const r=reloadBarRect(f);
      roundRectW(r.x-2,r.y-2,r.w+4,r.h+4,6,"rgba(6,3,18,0.78)",1);
      ringW(r.x+r.w/2,r.y+r.h/2,r.w/2+2,r.h/2+2,1.4,"#ffd76a",0.9);
      roundRectW(r.x,r.y,r.w,r.h,4,"rgba(255,255,255,0.18)",1);
      const fill=Math.max(0,(r.w-2)*r.progress);
      if(fill>1)roundRectW(r.x+1,r.y+1,fill,r.h-2,3,"#ffcf7a",1);
    }
  }
}
const _decoyProxy={};
function drawEventDecoysGL(){
  const ev=activeEvent();
  if(!ev||!(ev.decoys||[]).length)return;
  const t=state.time,mirage=ev.id==="mirage";
  for(const d of ev.decoys){
    if(!inViewW(d.x,d.y,120))continue;
    const src=state.fighters[d.fighterIdx]||state.fighters[1]||player;
    if(!src)continue;
    const wob=mirage?Math.sin(t*6+d.phase)*7:Math.sin(t*17+d.phase)*2.4;
    const proxy=Object.assign(_decoyProxy,src,{
      x:d.x+wob,y:d.y+Math.sin(t*3.1+d.phase)*3,vx:d.dir*d.speed,vy:0,
      facing:d.facing,aim:d.facing>0?0:Math.PI,aimPitch:0,onGround:true,
      runPhase:d.runPhase,alive:true,isPlayer:false,invisibleT:0,
      crouchAmt:0,crouchWantT:0,reloadT:0,muzzle:0,shootAnimT:0,
      auraShieldT:0,auraHealT:0,auraHitT:0,spawnAnimT:0,featureScale:1,
      turretId:null,vehicleId:null,meleeT:0,slowT:0,hurtFlash:0,
      _glBankSig:src._glBankSig||fighterBankSig(src),
    });
    const entry=pickFighterPose(proxy);
    const alpha=mirage?0.34+0.1*Math.sin(t*5+d.phase):0.46;
    if(entry){
      const r=fighterQuadRect(proxy,entry);
      _glyphOpts.alpha=alpha;_glyphOpts.color=null;
      quadW(entry.tex,r.x,r.y,r.w,r.h,_glyphOpts);
      _glyphOpts.alpha=1;
    }
    dashedEllipseW(d.x,d.y+38,30,9,
      mirage?"rgba(255,215,106,0.75)":"rgba(199,146,255,0.85)",
      1,2.2,7,-t*30/30);
    if(!mirage){
      for(let i=0;i<4;i++)
        rectW(d.x-24,d.y-42+i*22+((t*36+d.phase*9)%10),48,3,
          "rgba(199,146,255,0.20)",1);
    }
    textW(mirage?"👁":"👥",d.x,d.y-58,13,900,
      mirage?"#ffd76a":"#e9d5ff","center");
  }
}
function drawBulletsGL(){
  for(const b of state.bullets){
    if(!inViewW(b.x,b.y,80))continue;
    const a=Math.atan2(b.vy,b.vx);
    const traveled=(b.age||0)*Math.hypot(b.vx,b.vy);
    const tailMax=(b.spawnAhead||3)+traveled;
    const cos=Math.cos(a),sin=Math.sin(a);
    const pt=(lx,ly)=>[b.x+lx*cos-ly*sin,b.y+lx*sin+ly*cos];
    if(b.weapon==="rocket"){
      polyW([pt(-11,-4.5),pt(9,-4.5),pt(9,4.5),pt(-11,4.5)],"#e8ecf5",1);
      polyW([pt(9,-4.5),pt(16,0),pt(9,4.5)],"#ff8a2a",1);
      polyW([pt(-11,-3),pt(-Math.min(24,tailMax),0),pt(-11,3)],
        "rgba(255,170,60,0.9)",1,GL.BLEND.ADD);
    }else if(b.weapon==="grenade"){
      circleW(b.x,b.y,7.5,"#2e4d14",1);
      const hp=pt(-2,-2);circleW(hp[0],hp[1],3,"#9dff57",1);
      ringW(b.x,b.y,7.5,7.5,2,"#9dff57",0.8);
    }else if(b.weapon==="plasma"){
      glowW(b.x,b.y,24,"#c792ff",0.8);
      circleW(b.x,b.y,7,"#f3e8ff",1);
      const tp=pt(11-Math.min(17,tailMax),0);
      ellipseW(tp[0],tp[1],11,5,"#c792ff",0.9);
    }else if(b.weapon==="energy"){
      glowW(b.x,b.y,24,"#ff6ee7",0.8);
      ellipseW(b.x,b.y,10,4.4,"#ffd7fb",1);
      const tp=pt(9-Math.min(13,tailMax),0);
      ellipseW(tp[0],tp[1],9,3,"#ff6ee7",0.9);
    }else if(b.weapon==="cryo"){
      glowW(b.x,b.y,22,"#9be9ff",0.8);
      polyW([pt(10,0),pt(-4,-4.5),pt(-8,0),pt(-4,4.5)],"#eaffff",1);
      const tp=pt(8-Math.min(17,tailMax),0);
      ellipseW(tp[0],tp[1],8,2.8,"#9be9ff",0.9);
    }else if(b.weapon==="rail"||b.weapon==="sniper"){
      glowW(b.x-14*cos,b.y-14*sin,34,b.color,0.65);
      const tail=Math.min(54,tailMax);
      lineW(b.x-cos*tail,b.y-sin*tail,b.x+cos*4,b.y+sin*4,7,
        b.weapon==="rail"?"rgba(125,243,255,0.55)":
        "rgba(163,255,215,0.5)",1,GL.BLEND.ADD);
      lineW(b.x-cos*tail,b.y-sin*tail,b.x+cos*6,b.y+sin*6,2.6,
        "#eaffff",1,GL.BLEND.ADD);
    }else{
      const len=Math.min(17,tailMax);
      lineW(b.x-cos*len,b.y-sin*len,b.x+cos*3,b.y+sin*3,
        b.weapon==="shotgun"?3:3.6,b.color,1);
      circleW(b.x+cos*3,b.y+sin*3,2.4,"#fff7dd",1);
    }
  }
}
function drawParticlesTextsFxGL(){
  for(const p of state.particles){
    if(!inViewW(p.x,p.y,60))continue;
    const alpha=clamp(p.life/p.maxLife,0,1);
    if(p.shape==="rect"){
      const c=Math.cos(p.rot||0),s=Math.sin(p.rot||0);
      const x1=-p.size,y1=-p.size*0.62,x2=p.size,y2=p.size*0.62;
      polyW([
        [p.x+x1*c-y1*s,p.y+x1*s+y1*c],
        [p.x+x2*c-y1*s,p.y+x2*s+y1*c],
        [p.x+x2*c-y2*s,p.y+x2*s+y2*c],
        [p.x+x1*c-y2*s,p.y+x1*s+y2*c],
      ],p.color,alpha);
    }else if(p.shape==="ring"){
      ringW(p.x,p.y,p.size,p.size,2.2,p.color,alpha);
    }else{
      circleW(p.x,p.y,p.size,p.color,alpha);
    }
  }
  for(const t of state.texts){
    if(!inViewW(t.x,t.y,80))continue;
    textW(t.str,t.x,t.y,t.size,900,t.color,"center",
      clamp(t.life,0,1),"rgba(6,3,18,0.8)");
  }
  for(const e of state.fx){
    if(e.t<0||e.kind==="flyWeapon"||!inViewW(e.x,e.y,80))continue;
    const t=clamp(e.t/e.dur,0,1);
    if(e.kind==="barrelBlast"){
      const seed=e.seed||0;
      const flash=clamp(1-t/0.16,0,1);
      if(flash>0){
        glowW(e.x,e.y,90+t*560,"#ffd76a",flash*0.8);
        circleW(e.x,e.y,14+t*230,"#fff7dd",flash*0.95);
      }
      const fire=clamp(t/0.42,0,1),fireFade=clamp(1-(t-0.34)/0.4,0,1);
      if(fireFade>0){
        for(let i=0;i<9;i++){
          const a=i/9*6.283+seed;
          const dist=(18+fire*72)*(0.72+0.28*Math.sin(seed*3+i*2.7));
          const lx=e.x+Math.cos(a)*dist;
          const ly=e.y+Math.sin(a)*dist*0.78-fire*34;
          const lr=(30-fire*9)*(0.75+0.35*Math.abs(Math.sin(seed+i*1.9)));
          circleW(lx,ly,lr,i%3?"#e83e0c":"#ff8a2a",0.82*fireFade);
          circleW(lx,ly-lr*0.18,lr*0.55,"#ffd76a",0.9*fireFade);
        }
        circleW(e.x,e.y-fire*26,34-fire*16,"#fff3c4",0.95*fireFade);
        if(t<0.34)polyW([[e.x-24,e.y+28],[e.x,e.y-118-t*190],
          [e.x+24,e.y+28]],"#ff8a2a",0.75*(1-t/0.34));
      }
      const shock=clamp(t/0.55,0,1);
      if(shock<1){
        ringW(e.x,e.y,24+shock*168,15+shock*104,5-3*shock,
          "#ffe9c9",0.75*(1-shock));
        ringW(e.x,e.y+4,16+shock*132,9+shock*66,2.4,
          "#7df3ff",0.4*(1-shock));
      }
      const smoke=clamp((t-0.22)/0.78,0,1);
      if(smoke>0)for(let i=0;i<7;i++){
        const ph=clamp(smoke*1.25-i*0.07,0,1);
        if(ph<=0)continue;
        circleW(e.x+Math.sin(seed*2+i*2.3)*(16+ph*38),
          e.y-24-ph*118,15+ph*27,i%2?"#3a3548":"#554a6e",
          0.42*(1-ph)*(0.5+0.5*smoke));
      }
      ellipseW(e.x,e.y+30,58,9,"#12081f",0.5*(1-t));
    }else if(e.kind==="ring"){
      ringW(e.x,e.y,18+t*46,10+t*24,3.6,e.color,0.9*(1-t));
    }else if(e.kind==="cross"){
      const cy=e.y-t*52;
      rectW(e.x-2.2,cy-7,4.4,14,e.color,1-t);
      rectW(e.x-7,cy-2.2,14,4.4,e.color,1-t);
    }
  }
}

/* ---------- zonas de evento decompostas em primitivas ---------- */
function drawEventZonesGL(){
  const ev=state.event;
  if(!ev||(state.mode!=="playing"&&state.mode!=="paused"&&
      state.mode!=="ended"))return;
  const t=state.time,warn=ev.phase==="warning";
  for(const z of ev.zones||[]){
    const zw=z.w||(z.r?z.r*2:200);
    if(!inViewW(z.x,z.y,340))continue;
    if(z.kind==="debris"||z.kind==="collapse"){
      const urgent=!warn&&z.t<0.85;
      const pulse=0.55+0.45*Math.abs(Math.sin(t*(urgent?13:5)+z.seed));
      ellipseW(z.x,z.y-4,z.r,z.r*0.30,"#ff4632",
        (warn?0.10:0.16)+0.12*pulse);
      dashedEllipseW(z.x,z.y-4,z.r,z.r*0.30,
        urgent?"#ff5c5c":ev.color,1,urgent?4:3,12,-t*36/(z.r||1));
      ringW(z.x,z.y-4,z.r*(0.45+0.2*pulse),z.r*0.15,2.4,
        "rgba(255,120,80,"+(0.5+0.5*pulse)+")",1);
      if(urgent){
        for(let i=0;i<4;i++){
          const fx=z.x-z.r*0.6+i*z.r*0.4;
          const fy=z.y-190+((t*640+i*67)%170);
          lineW(fx,fy,fx-14,fy+44,4,"rgba(255,200,150,0.9)",1);
        }
      }
      textW("⚠",z.x,z.y-16,17,900,"#ffffff","center");
    }else if(z.kind==="plasma"){
      glowW(z.x,z.y-5,z.w/2,"#a3e635",0.55);
      ellipseW(z.x,z.y-5,z.w/2,17,"rgba(163,230,53,0.55)",1);
      ringW(z.x,z.y-5,z.w/2,17,2.4,"rgba(220,255,150,0.85)",1);
      for(let i=0;i<6;i++){
        const bx=z.x-z.w/2+22+((i*53+z.seed*31)%Math.max(10,z.w-44));
        const by=z.y-10-((t*46+i*29)%64);
        circleW(bx,by,3+(i%3)*1.6,"#dcff96",
          0.35+0.5*Math.abs(Math.sin(t*4+i*1.9)));
      }
      textW("♨",z.x,z.y-30,15,900,"#ffffff","center");
    }else if(z.kind==="crystal"){
      if(z.spent)continue;
      const fuse=z.fuse>0.05,flash=fuse&&Math.sin(t*26)>0;
      dashedEllipseW(z.x,z.y-4,86,24,
        fuse?"rgba(94,234,212,0.55)":"rgba(94,234,212,0.22)",
        1,2,8,t*22/86);
      const hgt=62+Math.sin(t*2.4+z.seed)*3;
      glowW(z.x,z.y-hgt*0.5,80,flash?"#ff8a5c":"#2dd4bf",0.55);
      const col=flash?"#ff8a5c":"#2dd4bf";
      const shard=(ox,w,h,lean)=>{
        polyW([[z.x+ox-w,z.y],[z.x+ox+lean,z.y-h],[z.x+ox+w,z.y]],
          col,0.92);
      };
      shard(-24,15,hgt*0.62,-8);
      shard(24,14,hgt*0.55,9);
      shard(0,19,hgt,0);
      if(z.hp<30){
        lineW(z.x-8,z.y-hgt*0.72,z.x+3,z.y-hgt*0.45,2,
          "rgba(10,30,40,0.85)",1);
        lineW(z.x+3,z.y-hgt*0.45,z.x-5,z.y-hgt*0.2,2,
          "rgba(10,30,40,0.85)",1);
      }
      textW("💎",z.x,z.y-hgt-12,14,900,"#ffffff","center");
    }
  }
  if(ev.active&&ev.id==="magnetism"){
    for(let i=0;i<3;i++){
      const r=150+i*150+Math.sin(t*3+i)*12;
      dashedEllipseW(ev.cx,ev.cy,r,r*0.72,
        "rgba(56,200,255,"+(0.5-i*0.13)+")",1,3,16,
        (i%2?1:-1)*t*70/r);
    }
    textW("🧲",ev.cx,ev.cy-168,30,900,"#bffcff","center");
  }
  if(ev.active&&ev.id==="sonicEcho"){
    for(const p of ev.pulses||[])
      ringW(ev.cx,ev.cy,p.r,p.r*0.68,5,"#a78bfa",
        clamp(0.75-p.r/2400,0.08,0.75));
    if(ev.pulseT<0.7){
      const r=60+ev.pulseT*260;
      ringW(ev.cx,ev.cy,r,r*0.68,3.4,"rgba(255,215,106,0.9)",1);
    }
    textW("🔊",ev.cx,ev.cy-150,28,900,"#e9d5ff","center");
  }
  if(ev.active&&ev.id==="giantCreature"&&ev.waveT<=0){
    const x=ev.waveX,dir=ev.waveDir;
    ellipseW(x-dir*190,1330,330,215,"rgba(8,20,60,0.55)",1);
    ellipseW(x-dir*250,1240,210,130,"rgba(20,50,110,0.65)",1);
    circleW(x-dir*120,1210+Math.sin(t*2.2)*14,15,
      "rgba(129,140,248,0.8)",1);
    circleW(x-dir*120,1210+Math.sin(t*2.2)*14,7,"#0b1026",1);
    rectW(Math.min(x-dir*190,x+dir*70),620,260,960,
      "rgba(56,200,255,0.30)",1);
    let px0=x+Math.sin(620*0.02+t*7)*20,py0=620;
    for(let y=668;y<=1580;y+=48){
      const fx=x+Math.sin(y*0.02+t*7)*20;
      lineW(px0,py0,fx,y,5,"rgba(230,252,255,0.95)",1);
      px0=fx;py0=y;
    }
    textW("🐙",x-dir*190,1030,26,900,"#dbeafe","center");
  }
  if(ev.active&&ev.id==="brittleIce"){
    for(const f of state.fighters){
      if(!f.alive||!f.onGround||!(f.iceStandT>0.25))continue;
      const a=clamp(f.iceStandT/1.15,0,1),fy=f.y+f.h/2+3;
      for(let i=0;i<5;i++){
        const ang=-0.25+i*0.42,len=22+a*46;
        lineW(f.x,fy,f.x+Math.cos(ang)*(i%2?len:-len),
          fy+Math.abs(Math.sin(ang))*9+3,2.2,
          "rgba(230,250,255,"+(0.35+0.6*a)+")",1);
      }
    }
  }
}

/* ---------- iluminação / foreground / overlay de evento ---------- */
function drawLightingGL(){
  if(state.mode!=="playing"&&state.mode!=="paused"&&
     state.mode!=="ended")return;
  const ev=state.event&&state.event.active?state.event:null;
  const blackout=ev&&ev.id==="blackout";
  if(blackout&&player){
    const px=sx(player.x),py=sy(player.y);
    const hole=Math.min(VW,VH)*0.34;
    GL.vignette(px,py,hole*0.35,hole*1.9,"#02020c",0.86);
  }
  if(ev&&ev.id==="toxicRain")GL.rect(0,0,VW,VH,"#78c828",0.08);
  if(ev&&ev.id==="auroraPolar")GL.rect(0,0,VW,VH,"#51ffbe",0.06);
  if(settings.quality!=="performance"||blackout){
    const glowS=(x,y,r,color,alpha)=>{
      const px=sx(x),py=sy(y),sr=r*cam.zoom;
      if(px<-sr||px>VW+sr||py<-sr||py>VH+sr)return;
      GL.glow(px,py,sr,sr,color,alpha,GL.BLEND.ADD);
    };
    if(SHIP){
      let drawn=0;
      for(const r of SHIP.rooms){
        if(drawn>=4)break;
        if(!rectInView(r.x,r.y,r.w,r.h,340))continue;
        glowS(r.x+r.w/2,r.y+70,330,"#96c8ff",0.10);
        drawn++;
      }
    }
    let muzzleLights=0;
    for(const f of state.fighters){
      if(muzzleLights>=6)break;
      if(!f.alive||f.muzzle<=0)continue;
      muzzleLights++;
      glowS(f.x+(f.facing||1)*40,f.y-14,blackout?300:190,
        blackout?"#ffcd78":"#ffbe64",blackout?0.34:0.20);
    }
    let bulletLights=0;
    for(const b of state.bullets){
      if(bulletLights>=8)break;
      if(b.weapon==="plasma"||b.weapon==="energy"||b.weapon==="rail"){
        glowS(b.x,b.y,120,"#a0c8ff",0.14);bulletLights++;
      }
    }
    if(state.core&&!state.core.carrier)
      glowS(state.core.x,state.core.y,190,"#ffd76a",0.22);
  }
  if(ev){
    const a=0.10+0.10*Math.abs(Math.sin(state.time*5.2));
    GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.34,
      Math.max(VW,VH)*0.74,"#ff3c28",a);
  }
  if(ev&&ev.id==="sandstorm")GL.rect(0,0,VW,VH,"#dca050",0.20);
  if(ev&&ev.id==="solar"&&SHIP&&player&&!insideShip(player.x,player.y))
    GL.rect(0,0,VW,VH,"#ffbe5a",0.10+0.06*Math.sin(state.time*3));
}
function drawForegroundGL(){
  const off=(state.cam.x*0.22)%520;
  for(let i=-1;i<4;i++){
    const x=i*520-off;
    if(x>VW+40||x+170<0)continue;
    GL.rect(x,VH-54,150,54,"rgba(8,4,24,0.18)",1);
    GL.rect(x+118,VH-92,16,92,"rgba(8,4,24,0.18)",1);
    GL.circle(x+126,VH-96,5,"rgba(8,4,24,0.18)",1);
  }
  for(let i=0;i<14;i++){
    const x=(i*173-state.cam.x*0.3%(VW+60)+VW+60)%(VW+60)-30;
    const y=VH-18-((i*37)%44)+Math.sin(state.time*1.8+i)*3;
    GL.circle(x,y,1.7,"rgba(160,220,240,0.10)",1);
  }
}
function drawEventOverlayGL(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return;
  const t=state.time,quality=clamp(perfFx(),0.3,1);
  const warn=ev.phase==="warning";
  if(ev.active){
    if(ev.id==="solar"){
      GL.glow(VW*0.92,-VH*0.12,VW*0.85,VW*0.85,"#ffc878",
        0.62+0.16*Math.sin(t*3.1),GL.BLEND.ADD);
      const rays=Math.round(14*quality);
      for(let i=0;i<rays;i++){
        const off=((i*173+t*620)%(VW+520))-260;
        GL.line(off,-30,off-VH*0.55,VH+30,2+(i%3)*1.6,
          "rgba(255,215,130,0.5)",
          0.24+0.3*Math.abs(Math.sin(t*2.4+i*1.7)),GL.BLEND.ADD);
      }
    }else if(ev.id==="overload"){
      const pulse=0.1+0.09*Math.abs(Math.sin(t*5.4));
      GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.3,
        Math.max(VW,VH)*0.72,"#ff8228",pulse);
      const bucket=Math.floor(t*11),arcs=Math.round(7*quality);
      for(let i=0;i<arcs;i++){
        const seed=(i*97+bucket*57)%360,edge=i%4;
        let x=edge===1?VW-4:edge===3?4:((seed*7)%VW);
        let y=edge===0?4:edge===2?VH-4:((seed*11)%VH);
        const alpha=0.55+0.45*Math.abs(Math.sin(t*13+i*2.9));
        for(let k=0;k<5;k++){
          const nx=x+(edge===1?-1:edge===3?1:((seed+k*31)%41)-20)*2.1;
          const ny=y+(edge===0?1:edge===2?-1:((seed+k*43)%41)-20)*2.1;
          GL.line(x,y,nx,ny,2.2,"rgba(255,205,130,0.9)",alpha,
            GL.BLEND.ADD);
          x=nx;y=ny;
        }
      }
    }else if(ev.id==="blackout"){
      const relight=ev.t<1.5?(Math.sin(t*26)>0?0.34:0):0;
      if(relight)GL.rect(0,0,VW,VH,"#bedcff",relight);
      for(let i=0;i<2;i++){
        const y=i===0?VH-6:6,col=i===0?"#ff6ee7":"#38c8ff";
        const flick=Math.sin(t*17+y)>-0.86?1:0.25;
        GL.rect(0,y-2,VW,4,col,0.75*flick);
        GL.glow(VW/2,y,VW/2,46,col,0.20*flick,GL.BLEND.ADD);
      }
    }else if(ev.id==="resonance"||ev.id==="emp"){
      const col=ev.id==="emp"?"#a78bfa":"#2dd4bf";
      for(let i=0;i<3;i++){
        const ph=(t*0.42+i/3)%1,r=ph*Math.max(VW,VH)*0.72;
        GL.ring(VW/2,VH/2,r,r*0.62,3.4-ph*1.6,col,0.5*(1-ph));
      }
      if(ev.id==="emp"){
        const bucket=Math.floor(t*9);
        for(let i=0;i<3;i++){
          const gy=((bucket*131+i*197)%Math.max(60,VH-40));
          GL.rect(0,gy,VW,5+(i%2)*7,col,
            0.1+0.08*Math.abs(Math.sin(t*19+i)));
        }
      }
    }else if(ev.id==="blizzard"||ev.id==="sandstorm"){
      const wind=windAt(state.cam.x,state.cam.y)||260;
      const dir=Math.sign(wind),speed=Math.abs(wind)*2.6+260;
      const streaks=Math.round(46*quality);
      for(let i=0;i<streaks;i++){
        const span=VW+260;
        const x=(((i*211+t*speed*dir)%span)+span)%span-130;
        const y=((i*97+Math.sin(t*2.2+i)*26)%(VH+40)+VH+40)%(VH+40)-20;
        const len=44+(i%4)*22;
        GL.line(x,y,x-dir*len,y+len*0.14,
          ev.id==="blizzard"?2.4:3.2,
          ev.id==="blizzard"?"#f0fcff":"#f5c97a",
          0.3+0.3*Math.abs(Math.sin(t*3+i)));
      }
      GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.34,
        Math.max(VW,VH)*0.74,
        ev.id==="blizzard"?"#e6f8ff":"#dca050",0.35);
    }else if(ev.id==="current"){
      const wind=windAt(state.cam.x,state.cam.y)||260;
      const dir=Math.sign(wind),speed=Math.abs(wind)*1.9+170;
      const bubbles=Math.round(34*quality);
      for(let i=0;i<bubbles;i++){
        const span=VW+180;
        const x=(((i*167+t*speed*dir)%span)+span)%span-90;
        const y=((i*113-t*(34+(i%4)*12))%(VH+60)+VH+60)%(VH+60)-30;
        const r=2.4+(i%4)*1.7;
        GL.ring(x,y,r,r,1.8,"rgba(200,250,255,0.8)",
          0.4+0.5*Math.abs(Math.sin(t*2.6+i*1.8)));
      }
      GL.rect(0,0,VW,VH,"#146eaa",0.1+0.05*Math.sin(t*1.9));
      for(let i=0;i<4;i++){
        const wy=VH*(0.2+i*0.2)+Math.sin(t*2+i*1.7)*12;
        let px0=0,py0=wy+Math.sin(t*4.4*dir+i)*7;
        for(let x=64;x<=VW+64;x+=64){
          const yy=wy+Math.sin(x*0.014+t*4.4*dir+i)*7;
          GL.line(px0,py0,x,yy,3,"rgba(125,243,255,0.34)",1);
          px0=x;py0=yy;
        }
      }
    }
  }
  if(ev.active&&(ev.id==="neonRain"||ev.id==="toxicRain")){
    const drops=Math.round(52*quality);
    for(let i=0;i<drops;i++){
      const x=(((i*173-t*190)%(VW+120))+(VW+120))%(VW+120)-60;
      const y=(((i*211+t*880)%(VH+90))+(VH+90))%(VH+90)-45;
      const col=ev.id==="toxicRain"?"#a3e635":
        (i%3?"#ff6ee7":"#38c8ff");
      GL.line(x,y,x-7,y+30,2.2,col,0.3+0.3*Math.abs(Math.sin(t*3+i)));
    }
    if(ev.id==="toxicRain")GL.rect(0,0,VW,VH,"#78c828",0.10);
  }else if(ev.active&&ev.id==="heatWave"){
    GL.rect(0,0,VW,VH,"#ff8232",0.08+0.04*Math.sin(t*2.6));
    for(let i=0;i<5;i++){
      const wy=VH*(0.16+i*0.18);
      let px0=0,py0=wy+Math.sin(t*5.2+i*1.8)*8;
      for(let x=56;x<=VW+56;x+=56){
        const yy=wy+Math.sin(x*0.016+t*5.2+i*1.8)*8;
        GL.line(px0,py0,x,yy,2.4,"rgba(255,190,120,0.4)",1);
        px0=x;py0=yy;
      }
    }
  }else if(ev.active&&ev.id==="auroraPolar"){
    for(let i=0;i<3;i++){
      const col=i===1?"#c4b5fd":"#51ffbe";
      const pts=[[0,0]];
      for(let x=0;x<=VW;x+=56)
        pts.push([x,VH*0.30+Math.sin(x*0.006+t*1.4+i*2.2)*52+i*36]);
      pts.push([VW,0]);
      GL.poly(pts,col,0.13+0.06*Math.sin(t*1.7+i*2),GL.BLEND.ADD);
    }
  }else if(ev.active&&(ev.id==="deepPressure"||ev.id==="giantCreature")){
    GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.3,
      Math.max(VW,VH)*0.72,"#041e46",0.34+0.08*Math.sin(t*2.1));
  }else if(ev.active&&
      (ev.id==="gravityFail"||ev.id==="holograms"||ev.id==="mirage")){
    GL.rect(0,0,VW,VH,ev.color,0.07);
    const lines=Math.round(7*quality);
    for(let i=0;i<lines;i++){
      const y=(((i*149+t*(ev.id==="gravityFail"?-64:120))%(VH+60))+
        (VH+60))%(VH+60)-30;
      let px0=0,py0=y+Math.sin(t*4+i)*6;
      for(let x=64;x<=VW+64;x+=64){
        const yy=y+Math.sin(x*0.012+t*4+i)*6;
        GL.line(px0,py0,x,yy,2,ev.color,0.35);
        px0=x;py0=yy;
      }
    }
  }else if(ev.active&&(ev.id==="plasmaLeak"||ev.id==="debris"||
      ev.id==="collapse"||ev.id==="unstableCrystals"||
      ev.id==="brittleIce"||ev.id==="magnetism"||ev.id==="sonicEcho")){
    GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.34,
      Math.max(VW,VH)*0.74,ev.color,
      0.13+0.07*Math.abs(Math.sin(t*4.2)));
  }
  const alarmSpeed=warn?9:5.2;
  const a=(warn?0.5:0.34)+0.3*Math.abs(Math.sin(t*alarmSpeed));
  const lw=warn?7:5;
  GL.rect(0,0,VW,lw,ev.color,a);GL.rect(0,VH-lw,VW,lw,ev.color,a);
  GL.rect(0,0,lw,VH,ev.color,a);GL.rect(VW-lw,0,lw,VH,ev.color,a);
  GL.rect(0,0,VW,15,ev.color,a*0.22);
  GL.rect(0,VH-15,VW,15,ev.color,a*0.22);
  const corners=[[18,18],[VW-18,18],[18,VH-18],[VW-18,VH-18]];
  for(const c of corners){
    const dotAlpha=0.45+0.55*Math.abs(Math.sin(t*alarmSpeed+c[0]*0.02));
    GL.glow(c[0],c[1],26,26,ev.color,0.6*dotAlpha,GL.BLEND.ADD);
    GL.circle(c[0],c[1],6.4,ev.color,dotAlpha);
  }
}

/* ---------- HUD: assets pré-assados + desenho primitivo/glifo ---------- */
let _portraitTex=null,_minimapTex=null;
const _gunTex=new Map();
let _portraitKey="";
function preloadHUDAssets(){
  // beta.3: HUD/texto em páginas protegidas "t" e reuso entre
  // partidas — nada de vida/escudo/feed/arma pretos nem re-upload.
  if(player){
    const pk="portrait|"+lookKey(player.look)+"|"+settings.quality;
    if(_portraitKey!==pk||!GL.valid(_portraitTex)){
      _portraitKey=pk;
    _portraitTex=GL.texture(pk,()=>{
        const cv=makeCanvas(75,75),g=cv.getContext("2d");
        g.scale(2.5,2.5);
        drawCharacterPortraitVector(g,player.look,15,15,15);
        return cv;
      },{budget:false,kind:"t"});
    }
    for(const id of WEAPON_ORDER){
      const gk="gun|beta6|"+id+"|"+lookKey(player.look)+"|"+settings.quality;
      const hit=_gunTex.get(id);
      if(hit&&hit.key===gk&&GL.valid(hit))continue;
      const tex=GL.texture(gk,()=>{
          const B=GUN_SPRITE_BOUNDS,SS=2.2;
          const cv=makeCanvas(B.w*SS,B.h*SS),g=cv.getContext("2d");
          g.scale(SS,SS);g.translate(-B.x,-B.y);
          drawGunShapeVector(g,id,1,player.look);
          return cv;
        },{budget:false,kind:"t"});
      if(tex)_gunTex.set(id,tex);else miss("gun");
    }
  }
  const mw=176,mh=mw*WORLD.h/WORLD.w;
  const mmHit=texHit("minimap|"+currentMap.id+"|"+mw);
  if(mmHit)_minimapTex=mmHit;
  else{
    const mm=minimapPlatformSprite(mw,mh);
    if(mm)_minimapTex=uploadCanvas("minimap|"+currentMap.id+"|"+mw,mm,{kind:"t"});
  }
  // strings estáticas frequentes (1 quad cada; resto vai por glifos)
  const statics=[
    ["VIDA",10,800,"#cfc6ff"],["ESCUDO",10,800,"#9be9ff"],
    ["VOCÊ",12,900,"#ffffff"],["ELIMINADO",13,900,"#ff5c5c"],
    ["Você caiu!",38,900,"#ff8a8a"],["BOMBARDEIO",13,900,"#ff8a5c"],
    ["SONDA",10,900,"#ffffff"],["◆ NÚCLEO ◆",13,900,"#ffd76a"],
    ["◎ DEFENDA A ÁREA ◎",13,900,"#51ff8a"],
    ["BASE AZUL",13,900,"#bffcff"],["BASE VERMELHA",13,900,"#ffc9c9"],
    ["DESCOMPRESSÃO",11,800,"#ffd76a"],
  ];
  for(const s of statics)staticTextEntry(s[0],s[1],s[2],s[3]);
  for(const id of WEAPON_ORDER)
    staticTextEntry(WEAPONS[id].name.toUpperCase(),10.5,800,"#bffcff");
  for(const sign of NEON_SIGNS)
    staticTextEntry(sign,13,900,"#ff6ee7");
  if(currentMap.events)
    for(const ev of currentMap.events){
      staticTextEntry(ev.name,11.5,900,ev.color);
      staticTextEntry("⚠ "+ev.name,11.5,900,ev.color);
    }
}
function panelGL(x,y,w,h){
  GL.roundRect(x,y,w,h,11,"rgba(10,5,30,0.62)",1);
  GL.roundRectStroke(x,y,w,h,11,1.3,"rgba(150,110,255,0.5)",0.9);
}
function drawEventBannerGL(){
  const ev=state.event;
  if(!ev||state.mode!=="playing")return;
  const prog=eventProgress(ev),warn=ev.phase==="warning";
  const slide=clamp(ev.age*3.2,0,1),ease=1-Math.pow(1-slide,3);
  const bw=Math.min(184,VW-20),bh=30,bx=10-(1-ease)*14,by=64;
  const alpha=0.3+0.7*ease;
  GL.roundRect(bx,by,bw,bh,9,"rgba(10,6,28,0.86)",alpha);
  GL.roundRectStroke(bx,by,bw,bh,9,1.6,ev.color,alpha);
  GL.circle(bx+15,by+14,9.5,ev.color,0.24*alpha);
  textS(ev.icon,bx+15,by+18,11,400,"#ffffff","center",alpha);
  const name=(warn?"⚠ ":"")+ev.name;
  textS(name,bx+29,by+19,fitSize(name,bw-68,900,11.5),900,ev.color,
    "left",alpha);
  textS(prog.countdown+"s",bx+bw-7,by+19,13,900,"#ffffff","right",alpha);
  const barX=bx+8,barY=by+bh-5,barW=bw-16;
  GL.roundRect(barX,barY,barW,3,1.5,"rgba(0,0,0,0.55)",alpha);
  const frac=warn?prog.frac:prog.remaining;
  if(frac>0.01)
    GL.roundRect(barX+0.5,barY+0.5,(barW-1)*clamp(frac,0,1),2,1,
      ev.color,alpha);
}
function drawHUDGL(){
  if(state.mode==="menu"||state.mode==="splash"||
     state.mode==="mapSelect"||state.mode==="modeSelect"||
     state.mode==="customize"||state.mode==="campaign"||
     state.mode==="profile"||state.mode==="localMulti"||
     state.mode==="dialogue")return;
  const pad=10,top=10,barH=46,compact=VW<980;
  const hpX=pad+42,hpW=compact?Math.min(238,VW*0.30):262;
  panelGL(hpX,top,hpW,barH);
  if(_portraitTex)GL.quad(_portraitTex,hpX+6,top+8,30,30,_quadOpts);
  const barX=hpX+42,barW=hpW-52;
  textS("VIDA",barX,top+13,10,800,"#cfc6ff","left");
  textS(Math.ceil(player.hp)+"%",barX+barW,top+13,11.5,900,"#ffffff",
    "right");
  GL.roundRect(barX,top+16,barW,9,4.5,"rgba(0,0,0,0.6)",1);
  const hpFill=(barW-2)*clamp(player.hp/100,0,1);
  if(hpFill>2)GL.roundRect(barX+1,top+17,hpFill,7,3.5,
    player.hp>35?"#5df08a":"#ff7a5c",1);
  if(player.spawnProtectT>0)
    textS("IMUNE "+Math.ceil(player.spawnProtectT)+"s",barX,top+37,10,
      800,"#ffb35c","left");
  else textS("ESCUDO",barX,top+37,10,800,"#9be9ff","left");
  textS(Math.ceil(player.shield)+"%",barX+barW,top+37,11,900,"#bffcff",
    "right");
  const shX=barX+52,shW=barW-52;
  GL.roundRect(shX,top+29,shW,8,4,"rgba(0,0,0,0.6)",1);
  const shFill=(shW-2)*clamp(player.shield/100,0,1);
  if(shFill>2)GL.roundRect(shX+1,top+30,shFill,6,3,
    player.spawnProtectT>0?"#ff8a2a":"#38c8ff",1);
  const midW=compact?168:210,midX=VW/2-midW/2;
  panelGL(midX,top,midW,barH);
  const rankInfo=playerRank(),rank=rankInfo.rank,leader=rankInfo.leader;
  textS(state.matchMode==="waves"?"ONDA "+state.wave.n:
    fmtTime(state.timeLeft),VW/2,top+22,21,900,
    state.matchMode!=="waves"&&state.timeLeft<30?"#ff7a7a":"#ffffff",
    "center");
  let rankTxt;
  if(state.matchMode==="teams")
    rankTxt="AZUL "+state.teamScore[0]+" x "+state.teamScore[1]+
      " VERMELHA · meta 25";
  else if(state.matchMode==="core")
    rankTxt="NÚCLEOS "+state.teamScore[0]+" x "+state.teamScore[1]+
      " · meta 3"+(state.core&&state.core.carrier?
        (state.core.carrier.isPlayer?" · LEVE À BASE!":
          " · "+state.core.carrier.name+" com o núcleo"):
        " · pegue o núcleo ◆");
  else if(state.matchMode==="defend"&&state.lanRelation==="ally")
    rankTxt="área da equipe "+
      Math.floor(state.teamScore[player.team||0])+"/100 · rival "+
      Math.floor(state.teamScore[player.team===0?1:0])+" · "+
      player.kills+" abates";
  else if(state.matchMode==="defend")
    rankTxt="área "+Math.floor(player.zonePts)+"/100 · "+rank+
      "º lugar · "+player.kills+" abates";
  else if(state.matchMode==="waves"&&player.team===1)
    rankTxt="você lidera as ondas · derrube o anfitrião · "+
      player.kills+" abates";
  else if(state.matchMode==="waves")
    rankTxt=state.wave.remaining+" inimigos restantes · "+
      player.kills+" abates";
  else if(state.matchMode==="arena"&&state.lanRelation==="ally")
    rankTxt="EQUIPE AZUL "+state.teamScore[0]+" x "+state.teamScore[1]+
      " VERMELHA · "+player.kills+" abates";
  else{
    const leaderTxt=leader.isPlayer?"você lidera!":
      "líder "+leader.name+" "+leader.kills;
    rankTxt=rank+"º lugar · "+player.kills+" abates · "+leaderTxt;
  }
  textS(rankTxt,VW/2,top+39,fitSize(rankTxt,midW-12,700,11.5),700,
    "#ffd76a","center");
  const card=weaponCardLayout();
  if(!(player.turretId||player.vehicleId)){
    panelGL(card.x,card.y,card.w,card.h);
    const w=WEAPONS[player.weapon],
          inv=player.inv[player.weapon]||{mag:0,reserve:0,dur:100};
    const gunTex=_gunTex.get(player.weapon);
    if(gunTex)GL.quad(gunTex,card.x+22+GUN_SPRITE_BOUNDS.x*0.5,
      card.y+17+GUN_SPRITE_BOUNDS.y*0.94*0.5,
      GUN_SPRITE_BOUNDS.w*0.5,GUN_SPRITE_BOUNDS.h*0.94*0.5,_quadOpts);
    const F=window.SaltoFeatures;
    const weaponLabel=w.name.toUpperCase()+
      ((F&&F.raritySuffix)?F.raritySuffix(inv.rarity):"");
    const labelColor=(F&&F.rarityColor)?
      F.rarityColor(inv.rarity):"#bffcff";
    textS(weaponLabel,card.textX,card.y+16,
      fitSize(weaponLabel,card.textW,800,10.5),800,labelColor,"left");
    const reserveTxt=inv.reserve===Infinity?"∞":inv.reserve;
    const ammoTxt=player.reloadT>0?
      "RECARREGANDO "+Math.round(reloadProgress(player)*100)+"%":
      inv.mag+" / "+reserveTxt;
    textS(ammoTxt,card.textX,card.y+34,
      fitSize(ammoTxt,card.textW,900,15),900,
      player.reloadT>0?"#ffd76a":inv.mag===0?"#ff7a7a":"#ffffff","left");
    if(player.reloadT>0){
      GL.roundRect(card.barX,card.reloadBarY,card.barW,4.6,2.3,
        "rgba(0,0,0,0.62)",1);
      const rf=(card.barW-2)*reloadProgress(player);
      if(rf>1)GL.roundRect(card.barX+1,card.reloadBarY+1,rf,2.6,1.3,
        "#ffd76a",1);
    }
    const durVal=w.wear>0?(inv.dur==null?100:inv.dur):100;
    GL.roundRect(card.barX,card.durBarY,card.barW,4.6,2.3,
      "rgba(0,0,0,0.62)",1);
    if(durVal>1)GL.roundRect(card.barX+1,card.durBarY+1,
      (card.barW-2)*clamp(durVal/100,0,1),2.6,1.3,
      durVal<=25?"#ff5c5c":durVal<=55?"#ffb35c":"#51ff8a",1);
  }
  if(VH>520&&VW>760){
    const mw=176,mh=mw*WORLD.h/WORLD.w,mx=VW/2-mw/2,my=top+barH+7;
    GL.roundRect(mx,my,mw,mh,9,"rgba(10,5,30,0.45)",1);
    GL.roundRectStroke(mx,my,mw,mh,9,1.2,"rgba(150,110,255,0.35)",0.9);
    if(_minimapTex){
      _glyphOpts.alpha=0.92;_glyphOpts.color=null;
      GL.quad(_minimapTex,mx,my,mw,mh,_glyphOpts);
      _glyphOpts.alpha=1;
    }
    for(const f of state.fighters){
      if(!f.alive)continue;
      const ally=isFriendlyFighter(player,f);
      const col=f.isPlayer?"#ffffff":ally?"#51ff8a":
        isHumanFighter(f)?"#ff8a5c":f.body;
      const fx=mx+f.x/WORLD.w*mw,fy=my+f.y/WORLD.h*mh;
      GL.circle(fx,fy,f.isPlayer?3.4:ally||isHumanFighter(f)?3.1:2.6,
        col,1);
      if(f.isPlayer)GL.ring(fx,fy,3.4,3.4,1.5,"#ff8a2a",1);
      else if(ally)GL.ring(fx,fy,3.1,3.1,1.2,"#b9ffd2",1);
    }
  }
  const feedY=top+barH+8+(state.event?36:0)+
    ((state.banner&&!state.banner.event)?
      ((state.banner.sub?34:24)+8):0)+
    ((player.turretId||player.vehicleId)?36:0);
  for(let i=0;i<state.feed.length;i++){
    const f=state.feed[i],alpha=clamp(f.life,0,1);
    const fw=Math.min(196,textWidth(f.str,11.5,700)+16);
    GL.roundRect(pad,feedY+i*22,fw,19,8,"rgba(10,5,30,0.55)",alpha);
    textS(f.str,pad+8,feedY+i*22+14,11.5,700,f.color,"left",alpha);
  }
  if(state.dmgT>0){
    const a=clamp(state.dmgT/420,0,1)*0.4;
    GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.32,
      Math.max(VW,VH)*0.72,"#ff1e1e",a);
    if(state.dmgDir!==null){
      const cx=VW/2+Math.cos(state.dmgDir)*105,
            cy=VH/2+Math.sin(state.dmgDir)*105;
      const px2=-Math.sin(state.dmgDir),py2=Math.cos(state.dmgDir);
      GL.poly([[cx-Math.cos(state.dmgDir)*13+px2*15,
                cy-Math.sin(state.dmgDir)*13+py2*15],
               [cx+Math.cos(state.dmgDir)*13,cy+Math.sin(state.dmgDir)*13],
               [cx-Math.cos(state.dmgDir)*13-px2*15,
                cy-Math.sin(state.dmgDir)*13-py2*15]],
        "#ff4646",a+0.25);
    }
  }
  if(player.alive&&player.hp<=30&&state.mode==="playing"){
    const a=0.16+0.12*Math.abs(Math.sin(state.time*4.4));
    GL.vignette(VW/2,VH/2,Math.min(VW,VH)*0.36,
      Math.max(VW,VH)*0.72,"#ff1e1e",a);
  }
  const cross=crosshairPos();
  if(cross&&(state.hitmark>0||state.killmark>0)){
    const killM=state.killmark>0;
    const a=clamp((killM?state.killmark:state.hitmark)/(killM?320:130),0,1);
    const r0=killM?11:8,r1=killM?21:15;
    for(let i=0;i<4;i++){
      const dx=i%2?1:-1,dy=i<2?-1:1;
      GL.line(cross.x+dx*r0,cross.y+dy*r0,cross.x+dx*r1,cross.y+dy*r1,
        killM?3.6:2.6,killM?"#ff5c5c":"#ffd76a",a);
    }
    if(killM)textS("ELIMINADO",cross.x,cross.y-28,13,900,"#ff5c5c",
      "center",a);
  }
  if(state.event&&state.mode==="playing")drawEventBannerGL();
  if(state.banner&&state.mode==="playing"&&!state.banner.event){
    const b=state.banner,a=clamp(b.t,0,1);
    const bw=Math.min(184,VW-20),bh=b.sub?34:24;
    const bx=pad,by=top+barH+8+(state.event?36:0);
    GL.roundRect(bx,by,bw,bh,9,
      b.small?"rgba(10,20,40,0.84)":"rgba(40,16,4,0.88)",a);
    GL.ring(bx+bw/2,by+bh/2,bw/2,bh/2,1.5,
      b.small?"rgba(125,243,255,0.85)":"rgba(255,179,92,0.92)",a);
    textS(b.text,bx+8,by+(b.sub?15:16),fitSize(b.text,bw-18,900,12.5),
      900,"#ffffff","left",a);
    if(b.sub)textS(b.sub,bx+8,by+28,fitSize(b.sub,bw-16,700,10),700,
      "#ffe9c9","left",a);
  }
  if(!player.alive&&state.mode==="playing"){
    GL.rect(0,0,VW,VH,"rgba(8,3,22,0.45)",1);
    textS("Você caiu!",VW/2,VH/2-14,38,900,"#ff8a8a","center");
    textS("Renascendo em "+Math.ceil(player.respawnT)+"…",VW/2,VH/2+24,
      19,700,"#ffffff","center");
  }
}
function drawFeaturesScreenGL(){
  const F=window.SaltoFeatures;
  if(!F||!F.P)return;
  if(state.mode!=="playing"&&state.mode!=="paused")return;
  const P=F.P,W=VW,H=VH;
  if(F.updateUseButton)F.updateUseButton();
  let equipHud=null;
  if(F.equipmentHudState){
    const s=F.equipmentHudState(player);
    if(s){
      equipHud=s;
      const pulse=s.urgent?0.65+0.35*Math.abs(Math.sin(state.time*9)):1;
      const color=s.urgent?"#ff5c5c":s.lowHp?"#ff8a5c":"#ffb35c";
      GL.roundRect(s.x,s.y,s.w,s.h,9,"rgba(10,6,28,0.86)",1);
      GL.ring(s.x+s.w/2,s.y+s.h/2,s.w/2,s.h/2,1.6,color,pulse);
      GL.circle(s.x+15,s.y+14,9.5,color,0.24);
      textS(s.icon,s.x+15,s.y+18,11,400,"#ffffff","center");
      const title=(s.urgent?"⚠ ":"")+s.title;
      textS(title,s.x+29,s.y+19,fitSize(title,s.w-68,900,11.5),900,
        color,"left");
      textS(s.seconds+"s",s.x+s.w-7,s.y+19,13,900,"#ffffff","right");
      const barX=s.x+8,barY=s.y+s.h-5,barW=s.w-16;
      GL.roundRect(barX,barY,barW,3,1.5,"rgba(0,0,0,0.55)",1);
      if(s.frac>0.01)
        GL.roundRect(barX+0.5,barY+0.5,(barW-1)*s.frac,2,1,color,1);
    }
  }
  let y=64+(state.event?36:0)+
    ((state.banner&&!state.banner.event)?
      ((state.banner.sub?34:24)+8):0)+
    (equipHud?36:0)+((state.feed&&state.feed.length)?
      state.feed.length*22:0);
  for(const n of P.notices){
    const alpha=clamp(n.t/0.45,0,1);
    const w=Math.min(264,textWidth(n.text,12,900)+24);
    GL.roundRect(12,y,w,27,13,"rgba(5,3,18,0.76)",alpha);
    GL.ring(12+w/2,y+13.5,w/2,13.5,1.4,n.color,alpha);
    textS(n.text,24,y+18,12,900,n.color,"left",alpha);
    y+=32;
  }
  if(player&&player.alive&&player.buffs){
    let x=12;const by=H-112;
    for(const id in player.buffs){
      const t=player.buffs[id];
      if(!(t>0))continue;
      const b=F.BUFFS[id];if(!b)continue;
      GL.roundRect(x,by,92,28,13,"rgba(5,3,18,0.78)",1);
      GL.ring(x+46,by+14,46,14,1.2,b.color,0.9);
      textS(b.icon+" "+Math.ceil(t)+"s",x+10,by+18,11,900,b.color,"left");
      x+=98;
    }
    if(player.streak>=2){
      GL.roundRect(12,by-34,150,28,13,"rgba(80,48,0,0.82)",1);
      GL.ring(87,by-20,75,14,1.2,"#ffd76a",0.9);
      textS("🔥 Sequência "+player.streak,22,by-16,12,900,"#ffd76a",
        "left");
    }
  }
  const prog=F.missionProgress?F.missionProgress():null;
  if(prog&&P.mission){
    const label="◆ "+P.mission.data.title+" · "+prog.label+" ("+
      Math.min(prog.value,prog.target)+"/"+prog.target+")";
    const w=Math.min(W-24,textWidth(label,12,900)+28);
    GL.roundRect(W/2-w/2,48,w,28,14,"rgba(35,22,82,0.84)",1);
    GL.ring(W/2,62,w/2,14,1.2,"#c4b5fd",0.9);
    textS(label,W/2,66,12,900,"#ffffff","center");
  }
  let boss=null;
  for(const f of state.fighters)if(f.isBoss&&f.alive){boss=f;break;}
  if(boss){
    const w=Math.min(560,W-150),x=W/2-w/2,by=H-96;
    GL.roundRect(x,by,w,38,13,"rgba(5,3,18,0.86)",1);
    GL.ring(x+w/2,by+19,w/2,19,2,boss.bossDef.color,0.95);
    textS("⚠ "+boss.name+" · fase "+boss.bossPhase+
      " · ponto fraco: "+boss.bossDef.weak,x+12,by+16,12,900,
      "#ffffff","left");
    GL.roundRect(x+12,by+22,w-24,9,5,"rgba(255,255,255,0.18)",1);
    GL.roundRect(x+12,by+22,(w-24)*clamp(boss.hp/boss.hpMax,0,1),9,5,
      boss.bossDef.color,1);
  }
  if(P.lan.role){
    const label=P.lan.connected?
      "⌁ LAN "+(P.lan.role==="host"?"anfitrião":"convidado")+" · "+
      F.lanRelationLabel(F.lanRelation()).toLowerCase()+" conectado":
      "⌁ LAN aguardando conexão";
    const w=textWidth(label,11,800)+22;
    GL.roundRect(W-w-12,44,w,25,12,"rgba(5,3,18,0.72)",1);
    textS(label,W-w,60,11,800,P.lan.connected?"#51ff8a":"#ffd76a",
      "left");
  }
}
function drawDiagnosticGL(){
  // beta.2: overlay técnico (GL/p95/draws/bake/cache) removido da
  // HUD/partida/pause. Diagnóstico vive só em Configurações
  // (simplificado). Mostrar FPS = só o contador normal, sem caixa.
  if(!settings.showFps)return;
  const label=Math.round(state.fps)+" FPS";
  const w=textWidth(label,13,800)+26;
  GL.roundRect(VW-w-10,VH-34,w,24,8,"rgba(6,3,18,0.62)",1);
  textS(label,VW-23,VH-17,13,800,"#51ff8a","right");
}

/* ---------- preloadMatch: working-set síncrono e idempotente ---------- */
let glCanvasEl=null,glPreference=true;
try{
  glPreference=new URLSearchParams(location.search).get("gl")!=="0"&&
    localStorage.getItem("salto-zero-gl")!=="0";
}catch(e){}
function ensureGL(){
  if(!glPreference)return false;
  if(!glCanvasEl)glCanvasEl=document.getElementById("glGame");
  if(!glCanvasEl)return false;
  if(!GL.active()){
    if(GL.failed)return false;
    if(!GL.init(glCanvasEl))return false;
  }
  GL.resize(VW,VH,DPR);
  return GL.active();
}
function setGLVisible(on){
  const game=document.getElementById("game");
  if(glCanvasEl)glCanvasEl.classList.toggle("hidden",!on);
  if(game)game.classList.toggle("hidden",!!on);
}
function matchSignature(){
  let sig=currentMap.id+"|"+state.matchMode+"|"+settings.quality+
    "|"+VW+"x"+VH+"|"+DPR;
  for(const f of state.fighters){
    if(f.featureScale===0.78&&!f.isBoss&&
       typeof f.name==="string"&&f.name.startsWith("Drone"))continue;
    sig+="|"+fighterBankSig(f)+":"+
      ((f.personality&&f.personality.weaponPref)||[]).join(",");
  }
  if(player)sig+="|pl"+lookKey(player.look);
  return sig;
}
function checkGLGen(){
  if(PL.gen===GL.gen)return;
  PL.gen=GL.gen;PL.done=false;PL.sig="";PL.bgSig="";PL.stats=null;
  _glyphs.clear();_glyphStroke.clear();_staticText.clear();
  _labelTex.clear();_gunTex.clear();_portraitTex=null;_portraitKey="";
  _minimapTex=null;_fighterBank.clear();_fighterBankCache.clear();
  _fighterTexByKey.clear();_equipTex.clear();
  BG.skyTex=null;BG.silTex=null;BG.starTex=null;BG.planetTex=null;
}
function preloadMatchSteps(){
  return [
    // beta.4: textos/HUD PRIMEIRO p/ reservar as páginas protegidas
    // "t" antes de o atlas encher de sprites/mapa. Com "t" protegido
    // de reciclagem, a ordem não apaga mais nada (beta.3 punha por
    // último e cada texto reciclava uma página do jogo).
    {label:"Preparando textos e HUD",weight:6,run:()=>{preloadGlyphs();preloadLabels();preloadHUDAssets();}},
    {label:"Preparando o céu do mapa",weight:8,run:preloadBackground},
    {label:"Preparando torretas e mechas",weight:12,run:preloadEquipment},
    {label:"Preparando portas e elevadores",weight:8,run:preloadDoorsElevators},
    {label:"Preparando objetos do mapa",weight:8,run:()=>{preloadInteractives();preloadTraps();}},
    {label:"Preparando itens nos pedestais",weight:8,run:preloadPickups},
    {label:"Preparando estruturas",weight:12,run:preloadStructures},
    {label:"Montando o mapa",weight:16,run:preloadChunks},
    {label:"Preparando lutadores e animações",weight:22,run:preloadFighters},
  ];
}
function preloadContextBegin(){
  const saved={tile:_tileBakeBudget,sprite:_spriteBakeBudget,
    bake:GL.bakeBudget,warm:_warmupBake,pre:_preloadBake};
  PL.active=true;
  _tileBakeBudget=100000;_spriteBakeBudget=100000;
  GL.bakeBudget=100000;_warmupBake=true;_preloadBake=true;
  if(GL.beginPreload)GL.beginPreload();
  return saved;
}
function preloadContextEnd(saved){
  if(GL.endPreload)GL.endPreload();
  PL.active=false;
  _tileBakeBudget=saved.tile;_spriteBakeBudget=saved.sprite;
  GL.bakeBudget=saved.bake;
  _warmupBake=saved.warm;_preloadBake=saved.pre;
}
/* privado.11: inventário completo do working-set. Upload "bem-sucedido"
   reciclando página alheia não conta como pronto: cada pickup, pose,
   chunk, estrutura, armadilha, porta, equipamento e glifo precisa estar
   VÁLIDO ao fim do preload, senão repara (re-assa o inválido) antes de
   liberar o combate. Era a falta desta conferência que deixava a
   privado.10 entrar em partida com pickups invisíveis e poses mortas. */
function validateWorkingSet(){
  let invalid=0;const by={};
  const bad=(cat,n)=>{if(n>0){invalid+=n;by[cat]=(by[cat]||0)+n;}};
  const expect=["health","shield"];
  for(const id of WEAPON_ORDER)expect.push("weapon|"+id);
  const F=window.SaltoFeatures;
  if(F&&F.BUFFS)for(const id of Object.keys(F.BUFFS))expect.push("buff|"+id);
  for(const k of expect){
    const tex=_pickupTex.get(k);
    if(!tex||!GL.valid(tex))bad("pickup",1);
  }
  for(const bank of _fighterBank.values()){
    const runByWeapon={};
    for(const e of bank){
      if(!GL.valid(e.tex)){bad("fighterPose",1);continue;}
      if(e.desc.ground&&!e.desc.idle&&e.desc.melee==null&&
         e.desc.reload==null&&!e.desc.crouch)
        runByWeapon[e.desc.weapon]=(runByWeapon[e.desc.weapon]||0)+1;
    }
    for(const w of (bank._weapons||[]))
      if(!runByWeapon[w])bad("fighterRun",1);
  }
  for(const layer of ["A","B"])
    for(const c of CHUNKS[layer])if(!GL.valid(c.tex))bad("chunk",1);
  for(const bank of _structBank)
    for(const tex of bank.frames)if(tex&&!GL.valid(tex))bad("struct",1);
  for(const bank of _trapBank)
    for(const phase of ["idle","warning","active","cooldown"])
      for(const tex of (bank[phase]||[]))
        if(tex&&!GL.valid(tex))bad("trap",1);
  for(const tex of _doorTex.values())if(!GL.valid(tex))bad("door",1);
  for(const tex of _elevTex.values())if(!GL.valid(tex))bad("elev",1);
  for(const tex of _interTex.values())if(!GL.valid(tex))bad("inter",1);
  for(const tex of _equipTex.values())if(!GL.valid(tex))bad("equip",1);
  for(const e of _glyphs.values())if(!GL.valid(e.tex))bad("glyph",1);
  for(const e of _glyphStroke.values())if(!GL.valid(e.tex))bad("glyph",1);
  return {invalid:invalid,by:by};
}
function preloadBegin(sig){
  // geração nova do working-set: o que não for tocado neste preload é
  // da partida anterior e será liberado no fim (pruneUnused).
  GL.wsGen=(GL.wsGen||0)+1;
  if(PL.mapId&&PL.mapId!==currentMap.id){
    // mapa trocou: libera já o cenário anterior p/ o novo caber no
    // atlas sem reciclar nada da partida atual.
    for(const pre of ["chunk|","struct|","trap|","planetring|",
                      "sky|","sil|","minimap|"])
      GL.invalidate(pre);
  }
  PL.mapId=currentMap.id;
}
function preloadFinish(sig,t0,bakes0,uploads0,repairDepth){
  let validation=validateWorkingSet();
  if(validation.invalid>0&&(repairDepth||0)<2){
    // repara: re-executa as etapas (só o inválido re-assa/re-sobe) e
    // confere de novo, ainda na tela de carregamento.
    const saved=preloadContextBegin();
    try{for(const step of preloadMatchSteps())step.run();}
    finally{preloadContextEnd(saved);}
    return preloadFinish(sig,t0,bakes0,uploads0,(repairDepth||0)+1);
  }
  const pruned=GL.pruneUnused?
    GL.pruneUnused(["g|","gs|","txt|","gun|","portrait|","flabel|",
                    "stars|"]):0;
  const t1=(typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
  PL.sig=sig;PL.done=true;
  PL.bgSig=currentMap.id+"|"+settings.quality+"|"+VW+"x"+VH;
  PL.stats={
    textures:(GL.cache?GL.cache.size:0)+(GL.large?GL.large.size:0),
    bakes:(GL.stats.bakes||0)-bakes0,
    uploads:(GL.stats.uploads||0)-uploads0,
    ms:t1-t0,missing:PL.missing,missingBy:PL.missingBy,gl:true,
    pages:GL.pages?GL.pages.length:0,
    fighters:_fighterBank.size,
    equipParts:_equipTex.size,
    invalid:validation.invalid,invalidBy:validation.by,
    repairs:repairDepth||0,pruned:pruned,
    pageRecycles:GL.stats.pageRecycles||0,
  };
  return PL.stats;
}
function preloadMatch(){
  if(!ensureGL())
    return {textures:0,bakes:0,uploads:0,ms:0,missing:0,gl:false};
  checkGLGen();
  const sig=matchSignature();
  if(PL.done&&PL.sig===sig&&PL.stats)return PL.stats;
  const t0=(typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
  const bakes0=GL.stats.bakes||0,uploads0=GL.stats.uploads||0;
  PL.missing=0;PL.missingBy={};PL.done=false;
  preloadBegin(sig);
  const saved=preloadContextBegin();
  try{for(const step of preloadMatchSteps())step.run();}
  finally{preloadContextEnd(saved);}
  return preloadFinish(sig,t0,bakes0,uploads0);
}
/* Preload em etapas reais p/ loading com % e Cancelar (privado.7):
   cada etapa roda, devolve o controle p/ pintar a barra e só então
   continua. Cancelar entre etapas aborta sem marcar pronto. */
async function preloadMatchAsync(onProgress,isCancelled){
  if(!ensureGL()){
    if(onProgress)onProgress(100,"Preparando partida");
    return {textures:0,bakes:0,uploads:0,ms:0,missing:0,gl:false};
  }
  checkGLGen();
  const sig=matchSignature();
  if(PL.done&&PL.sig===sig&&PL.stats){
    if(onProgress)onProgress(100,"Pronto");
    return PL.stats;
  }
  const t0=(typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
  const bakes0=GL.stats.bakes||0,uploads0=GL.stats.uploads||0;
  PL.missing=0;PL.missingBy={};PL.done=false;
  preloadBegin(sig);
  const steps=preloadMatchSteps();
  const total=steps.reduce((a,st)=>a+st.weight,0);
  let doneWeight=0;
  const tick=()=>new Promise(r=>requestAnimationFrame(r)); // privado.9: 1 frame/etapa, sem espera extra
  for(const step of steps){
    if(isCancelled&&isCancelled())return null;
    if(onProgress)onProgress(Math.round(doneWeight/total*100),step.label);
    await tick();
    if(isCancelled&&isCancelled())return null;
    const saved=preloadContextBegin();
    try{step.run();}finally{preloadContextEnd(saved);}
    doneWeight+=step.weight;
    if(onProgress)onProgress(Math.round(doneWeight/total*100),step.label);
  }
  if(isCancelled&&isCancelled())return null;
  const stats=preloadFinish(sig,t0,bakes0,uploads0);
  if(onProgress)onProgress(100,"Pronto");
  return stats;
}
/* privado.14: prewarm seguro no menu/seleção — glifos e fundo em
   fatias ociosas (uma combinação por vez), só fora de partida/
   loading. O loading depois encontra hit e anda mais rápido; menu
   continua responsivo e Cancelar/porcentagem não mudam. */
let _prewarmTimer=0,_prewarmStep=0;
function prewarmMenuAssets(){
  if(_prewarmTimer||PL.active)return;
  const run=()=>{
    _prewarmTimer=0;
    if(PL.active||state.mode==="playing"||state.mode==="paused"||
       state.mode==="loading")return;
    if(!ensureGL())return;
    checkGLGen();
    const combos=GLYPH_COMBOS.length+2;
    if(_prewarmStep>=combos)return;
    preloadContextBegin();
    try{
      if(_prewarmStep<GLYPH_COMBOS.length){
        const c=GLYPH_COMBOS[_prewarmStep];
        for(const ch of GLYPH_CHARS)bakeGlyph(ch,c[0],c[1],c[2]);
      }else if(_prewarmStep===GLYPH_COMBOS.length){
        for(const ch of GLYPH_CHARS)bakeStrokeGlyph(ch,13,900);
      }else{
        preloadBackground();
        PL.bgSig=backgroundSignature();
      }
    }catch(e){}
    preloadContextEnd();
    _prewarmStep++;
    if(_prewarmStep<combos)_prewarmTimer=setTimeout(run,40);
  };
  _prewarmTimer=setTimeout(run,350);
}
function preloadBackgroundOnly(){
  checkGLGen();
  const sig=currentMap.id+"|"+settings.quality+"|"+VW+"x"+VH;
  if(PL.bgSig===sig&&BG.skyTex)return;
  const saved={tile:_tileBakeBudget,sprite:_spriteBakeBudget,
    bake:GL.bakeBudget,warm:_warmupBake,pre:_preloadBake};
  const run=()=>{
    PL.active=true;
    _tileBakeBudget=100000;_spriteBakeBudget=100000;
    GL.bakeBudget=100000;_warmupBake=true;_preloadBake=true;
    try{preloadGlyphs();preloadBackground();}
    finally{
      PL.active=false;
      _tileBakeBudget=saved.tile;_spriteBakeBudget=saved.sprite;
      GL.bakeBudget=saved.bake;
      _warmupBake=saved.warm;_preloadBake=saved.pre;
    }
  };
  if(GL.preload)GL.preload(run);else run();
  PL.bgSig=sig;
}


/* Tela inicial fixa e limpa (privado.7): céu orbital aprovado, sem
   mapa/plataformas/nomes/objetos do cenário — igual antes e depois
   de entrar/sair de uma partida, e sem custo de desenhar o mundo. */
function drawHomeBackgroundGL(){
  const t=state.time;
  GL.rect(0,0,VW,VH,"#0b0618",1);
  GL.rect(0,0,VW,VH*0.55,"#170b38",0.72);
  GL.glow(VW*0.78,VH*0.30,Math.min(VW,VH)*0.72,Math.min(VW,VH)*0.72,
    "#6d28d9",0.34,GL.BLEND.ADD);
  GL.glow(VW*0.16,VH*0.72,Math.min(VW,VH)*0.55,Math.min(VW,VH)*0.55,
    "#0e7490",0.20,GL.BLEND.ADD);
  for(let i=0;i<150;i++){
    const x=((i*173.3)%VW+VW)%VW;
    const y=((i*97.7)%(VH*0.92)+VH)%(VH*0.92);
    const tw=0.35+0.65*Math.abs(Math.sin(t*1.3+i*1.71));
    GL.circle(x,y,i%17===0?2.1:1.15,"#dff6ff",tw*(i%5===0?0.95:0.55));
  }
  const px=VW*0.80,py=VH*0.30,pr=Math.min(VW,VH)*0.27;
  GL.circle(px,py,pr,"#4c1d95",0.92);
  GL.circle(px-pr*0.28,py-pr*0.22,pr*0.72,"#7c3aed",0.55);
  GL.circle(px-pr*0.42,py-pr*0.38,pr*0.34,"#c4b5fd",0.34);
  GL.ellipse(px,py+pr*0.10,pr*1.38,pr*0.20,"rgba(125,243,255,0.20)",1);
  GL.ellipse(px,py+pr*0.10,pr*1.18,pr*0.15,"rgba(255,170,90,0.16)",1);
  GL.circle(VW*0.10,VH*0.16,17,"rgba(190,205,230,0.55)",1);
  GL.circle(VW*0.10-5,VH*0.16-3,4,"rgba(120,140,190,0.55)",1);
  // silhueta orbital distante, abstrata e sem nomes/linhas do mapa
  GL.ellipse(VW*0.50,VH*1.04,VW*0.62,VH*0.20,"rgba(5,2,16,0.72)",1);
  GL.roundRect(VW*0.08,VH*0.88,VW*0.20,VH*0.10,18,"rgba(10,6,30,0.58)",1);
  GL.roundRect(VW*0.72,VH*0.88,VW*0.20,VH*0.10,18,"rgba(10,6,30,0.58)",1);
  GL.rect(0,0,VW,VH,"#050310",0.16);
}
/* ---------- render completo (lock + budgets zero no gameplay) ---------- */
function renderGL(){
  if(!ensureGL()){setGLVisible(false);return false;}
  checkGLGen();
  const inMatch=state.mode==="playing"||state.mode==="paused"||
    state.mode==="ended";
  if(inMatch){
    if(!PL.done||PL.sig!==matchSignature())preloadMatch();
    if(GL.setGameplayLock)GL.setGameplayLock(true);
    GL.bakeBudget=0;_tileBakeBudget=0;_spriteBakeBudget=0;
  }else{
    if(GL.setGameplayLock)GL.setGameplayLock(false);
    // fora de partida: só a tela inicial fixa/limpa. Nunca desenha o
    // mundo do último mapa (linhas, nomes e objetos bugados no menu).
    setGLVisible(true);
    perfStats.frames++;
    GL.begin([0.043,0.024,0.094,1]);
    drawHomeBackgroundGL();
    GL.end();
    return true;
  }
  setGLVisible(true);
  perfStats.frames++;
  GL.begin([0.043,0.024,0.094,1]);
  cam.zoom=cameraZoom();
  cam.shx=state.shake?rand(-state.shake,state.shake):0;
  cam.shy=state.shake?rand(-state.shake,state.shake):0;
  drawBackgroundGL();
  if(SHIP)drawShipBackGL();
  drawChunks("A");
  if(SHIP)drawShipFrontGL();
  drawStructuresGL();
  drawObjectivesGL();
  drawChunks("B");
  drawPlatformWallAnimGL();
  drawDoorsElevatorsGL();
  drawInteractivesGL();
  drawTrapsGL();
  drawFeaturesWorldGL();
  if(state._labelsSeen)state._labelsSeen.clear();
  else state._labelsSeen=new Set();
  if(inMatch){
    const hw=VW/2/cam.zoom+140,hh=VH/2/cam.zoom+160;
    for(const p of state.pickups){
      if(Math.abs(p.x-state.cam.x)>=hw||
         Math.abs(p.y-state.cam.y)>=hh)continue;
      drawPickupGL(p,false);
    }
    for(const p of state.pickups){
      if(!p.active||Math.abs(p.x-state.cam.x)>=hw||
         Math.abs(p.y-state.cam.y)>=hh)continue;
      const label=pickupLabel(p);
      if(label&&worldLabelOnce(label))drawPickupLabelGL(p,label);
    }
  }
  drawEventZonesGL();
  if(inMatch)drawFightersGL();
  drawEventDecoysGL();
  drawBulletsGL();
  drawParticlesTextsFxGL();
  drawLightingGL();
  drawForegroundGL();
  drawEventOverlayGL();
  drawHUDGL();
  drawFeaturesScreenGL();
  for(const e of state.fx){
    if(e.kind!=="flyWeapon"||e.t<0)continue;
    const t=clamp(e.t/e.dur,0,1),ease=1-Math.pow(1-t,3);
    const x=lerp(e.sx,VW/2,ease),
          y=lerp(e.sy,VH-34,ease)-Math.sin(t*Math.PI)*54;
    GL.glow(x,y,44,44,e.color,0.55,GL.BLEND.ADD);
    const gunTex=_gunTex.get(e.weapon);
    if(gunTex){
      const sc=lerp(1.15,0.62,t);
      GL.quad(gunTex,x+GUN_SPRITE_BOUNDS.x*sc,
        y+GUN_SPRITE_BOUNDS.y*0.94*sc,
        GUN_SPRITE_BOUNDS.w*sc,GUN_SPRITE_BOUNDS.h*0.94*sc,
        {rot:(1-t)*-0.5,alpha:1});
    }
  }
  if(state.mode==="playing"&&player.alive&&
     (aim.active||touch.aimJoy.active||(mouse.seen&&!touch.using))){
    const cp=crosshairPos(),cx=cp.x,cy=cp.y;
    const col=aimAssistState.onTarget?"#69f0ae":
      (aim.active||touch.aimJoy.firing)?"#ffb35c":"#d9fbff";
    GL.line(cx-9,cy,cx+9,cy,5.2,"rgba(6,3,18,0.82)",1);
    GL.line(cx,cy-9,cx,cy+9,5.2,"rgba(6,3,18,0.82)",1);
    GL.line(cx-9,cy,cx+9,cy,2.4,col,1);
    GL.line(cx,cy-9,cx,cy+9,2.4,col,1);
    if(aimAssistState.onTarget)GL.circle(cx,cy,1.7,col,1);
  }
  drawDiagnosticGL();
  GL.end();
  const lf=(GL.stats&&GL.stats.lastFrame)||{};
  const fs=window.__saltoFrameStats||(window.__saltoFrameStats={});
  fs.drawCalls=lf.drawCalls||0;
  fs.quads=lf.quads||0;
  fs.bakes=lf.bakes||0;
  fs.uploads=lf.uploads||0;
  fs.lockedMisses=lf.lockedMisses||0;
  return true;
}
window.SaltoGLScene={
  render:renderGL,
  preloadMatch:preloadMatch,
  preloadMatchAsync:preloadMatchAsync,
  prewarmMenuAssets:prewarmMenuAssets,
  preloadStats:function(){return PL.stats;},
  active:function(){return GL.active()&&glPreference;},
  status:function(){
    const st=GL.status?GL.status():{};
    st.preference=glPreference;
    st.gameplayLock=!!GL.gameplayLock;
    st.preloadDone=PL.done;
    st.preloadSig=PL.sig;
    st.preloadStats=PL.stats;
    st.missing=PL.missing;st.missingBy=PL.missingBy;
    return st;
  },
  setEnabled:function(on){
    glPreference=!!on;
    if(!on){
      if(GL.setGameplayLock)GL.setGameplayLock(false);
      setGLVisible(false);
    }
    return this.status();
  },
  diagnostic:diag,
  // teste/diagnóstico: poses por arma no banco (animação não pode
  // depender de uma pose só ao trocar de arma)
  fighterBankInfo:function(){
    const out=[];
    for(const bank of _fighterBank.values()){
      const byWeapon={};
      for(const e of bank){
        const w=e.desc.weapon||"?";
        byWeapon[w]=byWeapon[w]||{total:0,run:0};
        byWeapon[w].total++;
        if(e.desc.ground&&!e.desc.idle&&e.desc.melee==null&&
           e.desc.reload==null&&!e.desc.crouch)byWeapon[w].run++;
      }
      out.push({poses:bank.length,byWeapon:byWeapon});
    }
    return out;
  },
  pickFighterPose:pickFighterPose,
  validateWorkingSet:validateWorkingSet,
  pickupTexInfo:function(){
    const out={};
    for(const pair of _pickupTex)out[pair[0]]=GL.valid(pair[1]);
    return out;
  },
};
})();

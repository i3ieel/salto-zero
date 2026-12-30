"use strict";
/* SALTO ZERO — núcleo WebGL1 v3 (beta oficial).
   Reconstrução INTERNA de apresentação: simulação, mecânicas, visual,
   personagens, aura, zoom e save são os mesmos; muda só quem apresenta
   os quadros. Canvas2D continua apenas como fonte de bake (sprites
   assados do vetor aprovado) e fallback se o contexto GL falhar/cair.

   Arquitetura v3 (meta: <=45 draw calls, zero bake/upload de textura,
   zero getImageData e zero alocação relevante durante o gameplay):
   - Batching SÓ por textura+blend. O modo (textura/sólido/aura/glow/
     vinheta/tint/anel/roundRect-SDF/disco) e TODOS os parâmetros de
     efeito (raio+texel da aura, centro/raios da vinheta, SDF etc.)
     viajam POR VÉRTICE: nenhum efeito força flush.
   - Primitivas que não amostram textura (sólido, glow, anel, vinheta,
     círculo/elipse, roundRect) fundem no range vizinho de mesmo blend
     qualquer que seja a textura dele; um range só de primitivas adota
     a textura do primeiro quad texturizado seguinte. Painel+texto do
     HUD viram um draw call só.
   - Os vértices do quadro inteiro acumulam num Float32Array pré-alocado
     e os ranges (textura, blend, início, contagem) em arrays paralelos
     reutilizados. No end() há UM upload de vértices (bufferData com
     orphaning num ring de 3 VBOs) e um drawArrays por range. Nada de
     bufferSubData por flush. flush() público continua existindo e
     submete o pendente na hora (contado nas stats).
   - Atlas de páginas 2048 (limitado ao MAX_TEXTURE_SIZE) com packing
     guillotine best-fit e reaproveitamento de slots invalidados.
     Páginas separadas para sprites pequenos e para texturas "large"
     agrupáveis (<=1024 nos dois eixos: tiles, equipamentos...), para a
     reciclagem de uma classe não despejar a outra. Só o que passa de
     1024 num eixo (céu, silhueta, estruturas) ganha textura dedicada.
   - gameplayLock: com o lock ligado (setGameplayLock(true)) miss de
     textura NÃO assa nem sobe nada — retorna opts.stale/stalePrefix se
     houver, senão null — e não há reciclagem de página nem despejo de
     textura dedicada. preload(fn)/beginPreload() abrem janela de
     aquecimento (warmup) onde bake/upload voltam a ser permitidos.
   - Cores: cache por string + parser manual (sem regex, sem alocação
     no caminho quente; resultado vai para registradores escalares).
   - Primitivas sem arrays temporários: círculo/elipse/roundRect/
     roundRectStroke são quads com SDF no shader (6 vértices), linha é
     um quad direto, poly triangula em leque direto nos vértices.
   - Stats por quadro completas em stats.lastFrame (drawCalls, quads,
     verts, uploads de textura, bakes, binds, blendSwitches,
     textureSwitches, overdrawPx estimado, vertexUploads/Bytes...).
   Compatibilidade: WebGL1 puro, nenhuma extensão obrigatória (a de
   debug só enriquece o diagnóstico de GPU quando existe), texturas
   NPOT com clamp/linear sem mipmap — Adreno/Mali/PowerVR. */
(function(){
const MAX_VERTS=131072;          // vértices por submissão (overflow submete e segue)
const STRIDE=16;                 // x,y,u,v, r,g,b,a, mode,p0,p1,p2, p3,p4,p5,p6
const ATLAS_PAD=2;
// privado.11: páginas por classe com teto próprio (alocação preguiçosa,
// só quando o working-set pede). "t" textos/HUD e "p" pickups são
// PROTEGIDAS (nunca recicladas); "f" poses de lutadores, "s" sprites do
// mapa, "l" grandes. Antes tudo dividia "s" com teto 11/8: ao reentrar
// em partida o banco de poses reciclava páginas de pickups e das poses
// de corrida (sobravam espada/morte, assadas por último) — pickups
// invisíveis e boneco de espada atirando no POCO (privado.10).
const MAX_PAGES=14;
const KIND_CAPS={t:2,p:2,f:9,s:9,l:7};
const PROTECTED_KINDS={t:1,p:1};
const MAX_DEDICATED=640, MAX_DEDICATED_BYTES=192*1048576;
const BLEND_NORMAL=0, BLEND_ADD=1, BLEND_NONE=2;
const MODE_TEX=0, MODE_SOLID=1, MODE_AURA=2, MODE_GLOW=3, MODE_VIGNETTE=4,
      MODE_TINT=5, MODE_RING=6, MODE_RRECT=7, MODE_DISC=8;

function nowMs(){
  return (typeof performance!=="undefined"&&performance.now)?
    performance.now():Date.now();
}

const G={
  canvas:null, gl:null, prog:null, vbos:null, vboIdx:0, dummyTex:null,
  ok:false, failed:false, lost:false, lostCount:0, restored:0, gen:0,
  cssW:0, cssH:0, scale:1, maxTex:2048, atlasSize:2048, groupLimit:1024,
  verts:new Float32Array(MAX_VERTS*STRIDE), vcount:0,
  pages:[], pageSeq:0, cache:new Map(), cacheBytes:0,
  large:new Map(), dedicatedBytes:0,   // texturas dedicadas (>1024 num eixo)
  gameplayLock:false, preloadMode:false, wsGen:0,
  gpu:null,
  stats:{frames:0,drawCalls:0,quads:0,verts:0,uploads:0,uploadPx:0,
    cacheHit:0,cacheMiss:0,bakes:0,bakeMs:0,flushes:0,fallbacks:0,
    vertexUploads:0,vertexBytes:0,binds:0,blendSwitches:0,
    textureSwitches:0,overdrawPx:0,lockedMisses:0,invalidQuads:0,
    overflowFlushes:0,atlasFallbacks:0,evictions:0,pageRecycles:0,
    skippedAlpha:0,lastDrawCalls:0,lastQuads:0,lastUploads:0,lastBakes:0,
    lastFrame:null},
  frameUploads:0, frameBakes:0, bakeBudget:2, bakeDeadline:0,
  uniforms:{}, attribs:{},
};
window.SaltoGL=G;
G.BLEND={NORMAL:BLEND_NORMAL,ADD:BLEND_ADD,NONE:BLEND_NONE};
G.MODE={TEX:MODE_TEX,SOLID:MODE_SOLID,AURA:MODE_AURA,GLOW:MODE_GLOW,
  VIGNETTE:MODE_VIGNETTE,TINT:MODE_TINT,RING:MODE_RING,
  RRECT:MODE_RRECT,DISC:MODE_DISC,CIRCLE:MODE_DISC};
G.MAX_VERTS=MAX_VERTS; G.STRIDE=STRIDE;

/* stats do último quadro encerrado (objeto reutilizado, sem alocação) */
const lastFrame={frame:0,drawCalls:0,quads:0,verts:0,uploads:0,bakes:0,
  binds:0,blendSwitches:0,textureSwitches:0,overdrawPx:0,
  vertexUploads:0,vertexBytes:0,ranges:0,cacheHit:0,cacheMiss:0,
  flushes:0,lockedMisses:0,skippedAlpha:0};
G.lastFrame=lastFrame; G.stats.lastFrame=lastFrame;
/* contadores do quadro corrente */
let fDraws=0,fQuads=0,fVerts=0,fBinds=0,fBlendSw=0,fTexSw=0,fOver=0,
    fVertUp=0,fVertBytes=0,fRanges=0,fHit0=0,fMiss0=0,fFlushes=0,
    fLocked=0,fSkipped=0;

/* ranges pendentes: arrays paralelos reutilizados */
let rCap=512, rCount=0;
let rTex=new Array(rCap), rBlend=new Int8Array(rCap),
    rStart=new Int32Array(rCap), rLen=new Int32Array(rCap),
    rHasTex=new Uint8Array(rCap);
let boundTex=undefined, boundBlend=-1;   // estado GL conhecido (undefined=incerto)
let preloadDepth=0;
const deferred=[];        // slots/texturas p/ liberar após a submissão
const staleIndex=new Map(); // stalePrefix -> chave da última entrada boa

function growRanges(){
  const nCap=rCap*2;
  const nTex=new Array(nCap); for(let i=0;i<rCount;i++)nTex[i]=rTex[i];
  const nBlend=new Int8Array(nCap); nBlend.set(rBlend);
  const nStart=new Int32Array(nCap); nStart.set(rStart);
  const nLen=new Int32Array(nCap); nLen.set(rLen);
  const nHas=new Uint8Array(nCap); nHas.set(rHasTex);
  rCap=nCap;rTex=nTex;rBlend=nBlend;rStart=nStart;rLen=nLen;rHasTex=nHas;
}

/* ---------------- shaders ---------------- */
function shader(gl,type,src){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,src); gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
    try{console.warn("SaltoGL shader:",gl.getShaderInfoLog(sh));}catch(e){}
    gl.deleteShader(sh); return null;
  }
  return sh;
}
const VS=[
"attribute vec2 aPos; attribute vec2 aUv; attribute vec4 aCol;",
"attribute vec4 aPar; attribute vec4 aPar2;",
"varying vec2 vUv; varying vec4 vCol; varying vec4 vPar; varying vec4 vPar2;",
"uniform vec2 uView;",
"void main(){ vUv=aUv; vCol=aCol; vPar=aPar; vPar2=aPar2;",
" vec2 clip=vec2(aPos.x/uView.x*2.0-1.0, 1.0-aPos.y/uView.y*2.0);",
" gl_Position=vec4(clip,0.0,1.0); }"].join("\n");
/* highp quando existe: uv de atlas 2048 em mediump (fp16 em alguns
   Mali/Adreno) quantiza ~1/1024 e o sprite treme/vaza do vizinho. */
const FS=[
"#ifdef GL_FRAGMENT_PRECISION_HIGH",
"precision highp float;",
"#else",
"precision mediump float;",
"#endif",
"varying vec2 vUv; varying vec4 vCol; varying vec4 vPar; varying vec4 vPar2;",
"uniform sampler2D uTex; uniform float uAspect;",
"float texA(vec2 uv){ return texture2D(uTex,uv).a; }",
"void main(){",
" float mode=vPar.x;",
" if(mode<0.5){", // textura
"   vec4 t=texture2D(uTex,vUv); gl_FragColor=t*vCol; return; }",
" if(mode<1.5){ gl_FragColor=vCol; return; }", // sólido
" if(mode<2.5){", // aura/contorno: blur gaussiano da silhueta, recortado ao sprite",
"   float r=vPar.y; vec2 tx=vec2(vPar.z,vPar.w);",
"   vec2 lo=vPar2.xy, hi=vPar2.zw;",
"   float acc=0.0; float wsum=0.0;",
"   for(int iy=-2;iy<=2;iy++)for(int ix=-2;ix<=2;ix++){",
"     vec2 off=vec2(float(ix),float(iy))*0.5;",
"     vec2 uv=vUv+off*r*tx;",
"     float w=exp(-dot(off,off)*1.35);",
"     float inside=step(lo.x,uv.x)*step(uv.x,hi.x)*step(lo.y,uv.y)*step(uv.y,hi.y);",
"     acc+=texA(uv)*inside*w; wsum+=w; }",
"   float blur=acc/max(wsum,0.0001);",
"   float inner=texA(vUv)*step(lo.x,vUv.x)*step(vUv.x,hi.x)*step(lo.y,vUv.y)*step(vUv.y,hi.y);",
"   float shell=smoothstep(0.035,0.42,blur);",
"   shell*=1.0-inner*0.82;",
"   float alpha=shell*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*shell,alpha); return; }",
" if(mode<3.5){", // glow radial (uv 0..1 no quad)
"   vec2 c=vUv-0.5; float d=length(c)*2.0;",
"   float fall=clamp(1.0-d,0.0,1.0); fall=fall*fall*(3.0-2.0*fall);",
"   float alpha=fall*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*alpha,alpha); return; }",
" if(mode<4.5){", // vinheta: par=(cx,cy,r0) par2.x=r1 (fração da altura)
"   float d=distance(vec2(vUv.x*uAspect,vUv.y),vec2(vPar.y*uAspect,vPar.z));",
"   float t=smoothstep(vPar.w,vPar2.x,d);",
"   float alpha=t*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*alpha,alpha); return; }",
" if(mode<5.5){", // tintura pela silhueta (gelo/dano/invisível)
"   float t=texA(vUv); float a=t*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*t,a); return; }",
" if(mode<6.5){", // anel: par.y=largura fracionária
"   vec2 c=vUv-0.5; float d=length(c)*2.0;",
"   float w=vPar.y; float alpha=(1.0-smoothstep(w,1.0,d))*",
"     smoothstep(1.0-w*2.4,1.0-w,d)*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*alpha,alpha); return; }",
" if(mode<7.5){", // roundRect SDF: par=(hw,hh,r) par2=(aa,stroke,quadHw,quadHh)
"   vec2 lp=(vUv-0.5)*2.0*vec2(vPar2.z,vPar2.w);",
"   vec2 dd=abs(lp)-vec2(vPar.y,vPar.z)+vPar.w;",
"   float sd=length(max(dd,vec2(0.0)))+min(max(dd.x,dd.y),0.0)-vPar.w;",
"   float dist=vPar2.y>0.0?abs(sd)-vPar2.y*0.5:sd;",
"   float alpha=(1.0-smoothstep(-vPar2.x,vPar2.x,dist))*vCol.a;",
"   gl_FragColor=vec4(vCol.rgb*alpha,alpha); return; }",
" vec2 c=vUv-0.5; float d=length(c)*2.0;", // disco/elipse: par.y=aa fracionário
" float alpha=(1.0-smoothstep(1.0-vPar.y,1.0,d))*vCol.a;",
" gl_FragColor=vec4(vCol.rgb*alpha,alpha);",
"}"].join("\n");

/* ---------------- cores: cache + parser manual, sem regex ---------------- */
const colorCache=new Map();
const NAMED={white:[1,1,1,1],black:[0,0,0,1],transparent:[0,0,0,0],
  red:[1,0,0,1],green:[0,0.502,0,1],lime:[0,1,0,1],blue:[0,0,1,1],
  yellow:[1,1,0,1],orange:[1,0.647,0,1],purple:[0.502,0,0.502,1],
  gray:[0.502,0.502,0.502,1],grey:[0.502,0.502,0.502,1],
  cyan:[0,1,1,1],magenta:[1,0,1,1],pink:[1,0.753,0.796,1],
  brown:[0.647,0.165,0.165,1],teal:[0,0.502,0.502,1],
  navy:[0,0,0.502,1],maroon:[0.502,0,0,1],olive:[0.502,0.502,0,1],
  silver:[0.753,0.753,0.753,1],gold:[1,0.843,0,1]};
const WHITE=[1,1,1,1];
function hexVal(code){
  if(code>=48&&code<=57)return code-48;
  if(code>=97&&code<=102)return code-87;
  if(code>=65&&code<=70)return code-55;
  return -1;
}
function parseColorStr(s){
  const n=s.length;
  if(n>1&&s.charCodeAt(0)===35){ // '#'
    if(n===4||n===5){
      const r=hexVal(s.charCodeAt(1)),g=hexVal(s.charCodeAt(2)),
            b=hexVal(s.charCodeAt(3));
      const a=n===5?hexVal(s.charCodeAt(4)):15;
      if(r<0||g<0||b<0||a<0)return WHITE;
      return [r*17/255,g*17/255,b*17/255,a/15];
    }
    if(n===7||n===9){
      let v=0;
      for(let i=1;i<n;i++){
        const h=hexVal(s.charCodeAt(i));
        if(h<0)return WHITE;
        v=v*16+h;
      }
      if(n===7)return [((v>>16)&255)/255,((v>>8)&255)/255,(v&255)/255,1];
      return [((v>>24)&255)/255,((v>>16)&255)/255,((v>>8)&255)/255,
        (v&255)/255];
    }
    return WHITE;
  }
  if(n>4&&s.charCodeAt(0)===114&&s.charCodeAt(1)===103&&
     s.charCodeAt(2)===98){ // rgb/rgba(...)
    let i=s.indexOf("(");
    if(i<0)return WHITE;
    i++;
    const out=[0,0,0,1];
    for(let comp=0;comp<4;comp++){
      while(i<n&&(s.charCodeAt(i)===32||s.charCodeAt(i)===44||
            s.charCodeAt(i)===47))i++;
      if(i>=n||s.charCodeAt(i)===41)break;
      let sign=1;
      if(s.charCodeAt(i)===45){sign=-1;i++;}
      else if(s.charCodeAt(i)===43)i++;
      let val=0,frac=0,div=1,digits=0;
      while(i<n){
        const c=s.charCodeAt(i);
        if(c>=48&&c<=57){
          if(div===1)val=val*10+(c-48);
          else{frac=frac*10+(c-48);div*=10;}
          digits++;i++;
        }else if(c===46&&div===1){div=10;i++;}
        else break;
      }
      if(!digits)break;
      val=sign*(val+frac/(div===1?1:div/10));
      let pct=false;
      if(i<n&&s.charCodeAt(i)===37){pct=true;i++;}
      if(comp<3)out[comp]=(pct?val/100:val/255);
      else out[3]=pct?val/100:val;
    }
    return out;
  }
  return NAMED[s]||WHITE;
}
function cachedColor(s){
  let c=colorCache.get(s);
  if(c===undefined){
    if(colorCache.size>=1024)colorCache.clear();
    c=parseColorStr(s);
    colorCache.set(s,c);
  }
  return c;
}
/* registradores escalares do caminho quente: cor resolvida + parâmetros */
let _cr=1,_cg=1,_cb=1,_ca=1;
let _mode=0,_p0=0,_p1=0,_p2=0,_p3=0,_p4=0,_p5=0,_p6=0;
function resolveColor(css,alphaMul,premul){
  let r,g,b,a;
  if(css==null){r=1;g=1;b=1;a=1;}
  else if(typeof css==="string"){
    const c=cachedColor(css); r=c[0];g=c[1];b=c[2];a=c[3];
  }else{ // array [r,g,b,a?]
    r=css[0];g=css[1];b=css[2];a=css.length>3?css[3]:1;
  }
  if(alphaMul!=null)a*=alphaMul;
  if(a<0)a=0;else if(a>1)a=1;
  if(premul){r*=a;g*=a;b*=a;}
  _cr=r;_cg=g;_cb=b;_ca=a;
}
/* API pública (compat): retorna o array em cache — somente leitura.
   Com alphaMul diferente de 1 retorna array novo. */
G.parseColor=function(css,alphaMul){
  if(Array.isArray(css)){
    if(alphaMul==null||alphaMul===1)return css;
    return [css[0],css[1],css[2],(css.length>3?css[3]:1)*alphaMul];
  }
  if(!css)return WHITE;
  const c=cachedColor(css);
  if(alphaMul==null||alphaMul===1)return c;
  return [c[0],c[1],c[2],c[3]*alphaMul];
};

/* ---------------- lock de gameplay / preload ---------------- */
function locked(){
  return G.gameplayLock&&!G.preloadMode&&preloadDepth===0;
}
G.setGameplayLock=function(on){
  G.gameplayLock=!!on;
  return G.gameplayLock;
};
G.beginPreload=function(){preloadDepth++;G.preloadMode=true;};
G.endPreload=function(){
  if(preloadDepth>0)preloadDepth--;
  if(preloadDepth===0)G.preloadMode=false;
};
G.preload=function(fn){
  const prevMode=G.preloadMode;
  preloadDepth++;G.preloadMode=true;
  try{return fn?fn():undefined;}
  finally{
    preloadDepth--;
    G.preloadMode=preloadDepth>0?true:prevMode;
  }
};

/* ---------------- texturas: atlas guillotine + dedicadas ---------------- */
function makeTexture(gl,w,h,canvasSrc){
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  boundTex=undefined;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(canvasSrc)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvasSrc);
  else
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  return tex;
}
function pageFreeFull(page){
  const s=G.atlasSize;
  page.free.length=0;
  page.free.push({x:ATLAS_PAD,y:ATLAS_PAD,
    w:s-ATLAS_PAD*2,h:s-ATLAS_PAD*2});
  page.usedArea=0;
}
function newPage(kind){
  const gl=G.gl,s=G.atlasSize;
  const page={tex:makeTexture(gl,s,s,null),kind:kind,seq:++G.pageSeq,
    entries:new Set(),free:[],usedFrame:0,usedArea:0};
  pageFreeFull(page);
  G.pages.push(page);
  return page;
}
function resetPage(page){
  for(const key of page.entries){
    const e=G.cache.get(key);
    if(e&&e.page===page){
      e.dead=true;G.cache.delete(key);G.cacheBytes-=e.bytes||0;
    }
  }
  page.entries.clear();
  page.seq=++G.pageSeq;
  pageFreeFull(page);
  G.stats.pageRecycles++;
}
/* best-fit guillotine: menor sobra de área; desempate pelo menor lado */
function allocInPage(page,w,h){
  const free=page.free;
  let bi=-1,bScore=Infinity,bShort=Infinity;
  for(let i=0;i<free.length;i++){
    const f=free[i];
    if(w>f.w||h>f.h)continue;
    const score=f.w*f.h-w*h;
    const short=Math.min(f.w-w,f.h-h);
    if(score<bScore||(score===bScore&&short<bShort)){
      bi=i;bScore=score;bShort=short;
      if(score===0)break;
    }
  }
  if(bi<0)return null;
  const f=free[bi];
  free.splice(bi,1);
  const slot={page:page,x:f.x,y:f.y};
  const rw=f.w-w-ATLAS_PAD, bh=f.h-h-ATLAS_PAD;
  if(f.w-w>f.h-h){ // corte vertical: direita com altura cheia
    if(rw>0)free.push({x:f.x+w+ATLAS_PAD,y:f.y,w:rw,h:f.h});
    if(bh>0)free.push({x:f.x,y:f.y+h+ATLAS_PAD,w:w,h:bh});
  }else{           // corte horizontal: baixo com largura cheia
    if(bh>0)free.push({x:f.x,y:f.y+h+ATLAS_PAD,w:f.w,h:bh});
    if(rw>0)free.push({x:f.x+w+ATLAS_PAD,y:f.y,w:rw,h:h});
  }
  page.usedArea+=w*h;
  return slot;
}
function freeSlot(page,x,y,w,h){
  page.usedArea-=w*h;
  if(page.usedArea<0)page.usedArea=0;
  const free=page.free;
  let rx=x,ry=y,rw=w,rh=h,merged=true;
  while(merged){
    merged=false;
    for(let i=0;i<free.length;i++){
      const f=free[i];
      if(f.x===rx&&f.w===rw&&f.y+f.h+ATLAS_PAD===ry){
        ry=f.y;rh+=f.h+ATLAS_PAD;free.splice(i,1);merged=true;break;
      }
      if(f.x===rx&&f.w===rw&&ry+rh+ATLAS_PAD===f.y){
        rh+=f.h+ATLAS_PAD;free.splice(i,1);merged=true;break;
      }
      if(f.y===ry&&f.h===rh&&f.x+f.w+ATLAS_PAD===rx){
        rx=f.x;rw+=f.w+ATLAS_PAD;free.splice(i,1);merged=true;break;
      }
      if(f.y===ry&&f.h===rh&&rx+rw+ATLAS_PAD===f.x){
        rw+=f.w+ATLAS_PAD;free.splice(i,1);merged=true;break;
      }
    }
  }
  free.push({x:rx,y:ry,w:rw,h:rh});
  if(free.length>192){ // teto frio: mantém os maiores retângulos
    free.sort(function(a,b){return b.w*b.h-a.w*a.h;});
    free.length=192;
  }
}
function texInPendingRanges(tex){
  for(let i=0;i<rCount;i++)if(rTex[i]===tex)return true;
  return false;
}
function atlasAlloc(w,h,kind){
  let slot=null;
  for(let i=0;i<G.pages.length;i++){
    const p=G.pages[i];
    if(p.kind!==kind)continue;
    slot=allocInPage(p,w,h);
    if(slot)return slot;
  }
  let kindCount=0;
  for(let i=0;i<G.pages.length;i++)if(G.pages[i].kind===kind)kindCount++;
  if(G.pages.length<MAX_PAGES&&kindCount<(KIND_CAPS[kind]||4)){
    return allocInPage(newPage(kind),w,h);
  }
  // privado.11: NUNCA reciclar página durante o preload da partida —
  // reciclar apaga sprites já preparados desta partida (pickups/poses).
  // Sem slot no atlas, o upload cai para textura dedicada (válida).
  if(locked()||G.preloadMode||preloadDepth>0)return null;
  /* recicla a página LRU da mesma classe que NÃO foi usada neste quadro
     (ranges pendentes ainda vão amostrar as usadas — nunca sobrescrever) */
  let oldest=null;
  for(let i=0;i<G.pages.length;i++){
    const p=G.pages[i];
    // beta.3: páginas de texto/HUD (kind "t") nunca são recicladas —
    // era a reciclagem delas pelo banco de poses que apagava vida/
    // escudo/feed/arma/nomes (informações pretas no POCO). Para alocar
    // texto com o atlas cheio, recicla a página comum mais antiga.
    if(PROTECTED_KINDS[p.kind])continue; // t/p nunca recicladas
    if(PROTECTED_KINDS[kind]?false:p.kind!==kind)continue;
    if(p.usedFrame>=G.stats.frames)continue;
    if(texInPendingRanges(p.tex))continue;
    if(!oldest||p.usedFrame<oldest.usedFrame||
       (p.usedFrame===oldest.usedFrame&&p.seq<oldest.seq))oldest=p;
  }
  if(!oldest)return null;
  resetPage(oldest);
  /* beta.4: a página reciclada ADOTA o kind pedido. Sem isto, texto
     (kind "t") com atlas cheio reciclava uma página "s" por glifo/
     rótulo — cada upload destruía uma página de sprites/mapa e os
     textos anteriores (fantasma/duplicação, HUD preto, personagens
     invisíveis no POCO, beta.3). */
  oldest.kind=kind;
  return allocInPage(oldest,w,h);
}
function evictDedicated(keepKey){
  // privado.11: dedicada criada no preload é working-set da partida;
  // expulsar no meio do preload apagava sprite já preparado.
  if(locked()||G.preloadMode||preloadDepth>0)return;
  while(G.large.size>MAX_DEDICATED||
        G.dedicatedBytes>MAX_DEDICATED_BYTES){
    let vk=null,vt=Infinity;
    for(const pair of G.large){
      const k=pair[0],e=pair[1];
      if(k===keepKey)continue;
      if(e.usedFrame>=G.stats.frames)continue;
      if(texInPendingRanges(e.tex))continue;
      if(e.last<vt){vt=e.last;vk=k;}
    }
    if(vk===null)break;
    const e=G.large.get(vk);
    e.dead=true;
    if(G.gl&&!G.lost)G.gl.deleteTexture(e.tex);
    G.cacheBytes-=e.bytes;G.dedicatedBytes-=e.bytes;
    G.large.delete(vk);
    G.stats.evictions++;
  }
}
function releaseEntry(e){
  /* libera slot/textura de uma entrada morta; se ela ainda pode estar
     num range pendente deste quadro, adia para depois da submissão */
  if(e.usedFrame>=G.stats.frames&&rCount>0){deferred.push(e);return;}
  releaseEntryNow(e);
}
function releaseEntryNow(e){
  if(e.page){
    if(e.pageSeq===e.page.seq)
      freeSlot(e.page,e.atlasX,e.atlasY,e.w,e.h);
  }else if(e.tex&&G.gl&&!G.lost){
    G.gl.deleteTexture(e.tex);
    if(boundTex===e.tex)boundTex=undefined;
  }
}
function processDeferred(){
  if(!deferred.length)return;
  for(let i=0;i<deferred.length;i++)releaseEntryNow(deferred[i]);
  deferred.length=0;
}
function staleFor(opts){
  if(!opts)return null;
  if(opts.stale&&G.valid(opts.stale))return opts.stale;
  if(opts.stalePrefix){
    const k=staleIndex.get(opts.stalePrefix);
    if(k!==undefined){
      const e=G.cache.get(k)||G.large.get(k);
      if(e&&G.valid(e))return e;
    }
  }
  return null;
}

G.valid=function(e){
  return !!e&&!e.dead&&e.gen===G.gen&&
    (!e.page||e.pageSeq===e.page.seq);
};
/* Textura a partir de um canvas assado, com cache por chave.
   makeCanvasFn só é chamado em miss (bake) — e nunca sob gameplayLock
   (miss retorna stale/null) nem acima do orçamento quando opts.budget. */
G.texture=function(key,makeCanvasFn,opts){
  opts=opts||{};
  const hit=G.cache.get(key)||G.large.get(key);
  if(hit){
    if(G.valid(hit)){
      hit.last=G.stats.frames;hit.wsGen=G.wsGen;G.stats.cacheHit++;
      if(opts.stalePrefix)staleIndex.set(opts.stalePrefix,key);
      return hit;
    }
    G.cache.delete(key);G.large.delete(key);
    G.cacheBytes-=hit.bytes||0;
    if(!hit.page)G.dedicatedBytes-=hit.bytes||0;
  }
  G.stats.cacheMiss++;
  if(locked()&&!opts.force){
    G.stats.lockedMisses++;fLocked++;
    return staleFor(opts);
  }
  if(opts.budget&&G.frameBakes>=G.bakeBudget)return staleFor(opts);
  const t0=nowMs();
  const cv=makeCanvasFn();
  if(!cv||!cv.width||!cv.height)return staleFor(opts);
  G.frameBakes++;G.stats.bakes++;
  G.stats.bakeMs+=nowMs()-t0;
  const entry=uploadImpl(key,cv,opts);
  if(entry&&opts.stalePrefix)staleIndex.set(opts.stalePrefix,key);
  return entry||staleFor(opts);
};
function uploadImpl(key,cv,opts){
  const gl=G.gl;
  if(!gl||G.lost||!cv)return null;
  const w=cv.width,h=cv.height;
  if(!w||!h||w>G.maxTex||h>G.maxTex)return null;
  /* substituindo entrada existente da mesma chave */
  const old=G.cache.get(key)||G.large.get(key);
  if(old){
    old.dead=true;
    G.cache.delete(key);G.large.delete(key);
    G.cacheBytes-=old.bytes||0;
    if(!old.page)G.dedicatedBytes-=old.bytes||0;
    releaseEntry(old);
  }
  let entry=null;
  const groupable=w<=G.groupLimit&&h<=G.groupLimit&&
    w<=G.atlasSize-ATLAS_PAD*2&&h<=G.atlasSize-ATLAS_PAD*2;
  if(groupable){
    const kind=opts.kind||(opts.large?"l":"s");
    const slot=atlasAlloc(w,h,kind);
    if(slot){
      gl.bindTexture(gl.TEXTURE_2D,slot.page.tex);
      boundTex=undefined;
      gl.texSubImage2D(gl.TEXTURE_2D,0,slot.x,slot.y,gl.RGBA,
        gl.UNSIGNED_BYTE,cv);
      const s=G.atlasSize;
      entry={key:key,tex:slot.page.tex,page:slot.page,
        pageSeq:slot.page.seq,atlasX:slot.x,atlasY:slot.y,
        u0:slot.x/s,v0:slot.y/s,u1:(slot.x+w)/s,v1:(slot.y+h)/s,
        w:w,h:h,bytes:w*h*4,last:G.stats.frames,usedFrame:0,
        texW:s,texH:s,gen:G.gen,dead:false,dedicated:false};
      slot.page.entries.add(key);
      G.cache.set(key,entry);
    }else{
      G.stats.atlasFallbacks++; // atlas cheio/sem reciclagem: dedicada
    }
  }
  if(!entry){
    const tex=makeTexture(gl,w,h,cv);
    entry={key:key,tex:tex,page:null,pageSeq:0,atlasX:0,atlasY:0,
      u0:0,v0:0,u1:1,v1:1,w:w,h:h,bytes:w*h*4,last:G.stats.frames,
      usedFrame:0,texW:w,texH:h,gen:G.gen,dead:false,dedicated:true};
    G.large.set(key,entry);
    G.dedicatedBytes+=entry.bytes;
    evictDedicated(key);
  }
  entry.wsGen=G.wsGen;
  G.cacheBytes+=entry.bytes;
  G.frameUploads++;G.stats.uploads++;G.stats.uploadPx+=w*h;
  return entry;
}
G.upload=function(key,cv,opts){
  opts=opts||{};
  if(locked()&&!opts.force){
    const hit=G.cache.get(key)||G.large.get(key);
    if(hit&&G.valid(hit)){hit.last=G.stats.frames;hit.wsGen=G.wsGen;return hit;}
    G.stats.lockedMisses++;fLocked++;
    return staleFor(opts);
  }
  return uploadImpl(key,cv,opts);
};
G.invalidate=function(prefix){
  for(const pair of Array.from(G.cache)){
    const k=pair[0],e=pair[1];
    if(!prefix||k.startsWith(prefix)){
      e.dead=true;
      if(e.page)e.page.entries.delete(k);
      G.cache.delete(k);G.cacheBytes-=e.bytes||0;
      releaseEntry(e);
    }
  }
  for(const pair of Array.from(G.large)){
    const k=pair[0],e=pair[1];
    if(!prefix||k.startsWith(prefix)){
      e.dead=true;
      G.large.delete(k);G.cacheBytes-=e.bytes||0;
      G.dedicatedBytes-=e.bytes||0;
      releaseEntry(e);
    }
  }
};

/* privado.11: marca entrada como parte do working-set atual e, ao fim
   do preload, libera tudo que não foi tocado nesta geração (partida
   anterior) — sem isso o cache acumulava mapas/bancos antigos até o
   atlas estourar e reciclar sprites da partida atual. Prefixos globais
   (glifos/HUD) são mantidos pela cena via keepPrefixes. */
G.touch=function(e){
  if(e&&G.valid(e)){e.last=G.stats.frames;e.wsGen=G.wsGen;}
  return e;
};
G.pruneUnused=function(keepPrefixes){
  let pruned=0;
  const keep=k=>{
    if(!keepPrefixes)return false;
    for(const pre of keepPrefixes)if(k.startsWith(pre))return true;
    return false;
  };
  for(const pair of Array.from(G.cache)){
    const k=pair[0],e=pair[1];
    if(e.wsGen===G.wsGen||keep(k))continue;
    e.dead=true;
    if(e.page)e.page.entries.delete(k);
    G.cache.delete(k);G.cacheBytes-=e.bytes||0;
    releaseEntry(e);pruned++;
  }
  for(const pair of Array.from(G.large)){
    const k=pair[0],e=pair[1];
    if(e.wsGen===G.wsGen||keep(k))continue;
    e.dead=true;
    G.large.delete(k);G.cacheBytes-=e.bytes||0;
    G.dedicatedBytes-=e.bytes||0;
    releaseEntry(e);pruned++;
  }
  return pruned;
};

/* ---------------- init / resize / contexto ---------------- */
function collectGpuInfo(gl){
  const info={vendor:null,renderer:null,version:null,glsl:null,
    maxTex:G.maxTex,debugExt:false};
  try{
    info.vendor=gl.getParameter(gl.VENDOR);
    info.renderer=gl.getParameter(gl.RENDERER);
    info.version=gl.getParameter(gl.VERSION);
    info.glsl=gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
  }catch(e){}
  try{
    const ext=gl.getExtension&&
      gl.getExtension("WEBGL_debug_renderer_info");
    if(ext){
      info.debugExt=true;
      const v=gl.getParameter(ext.UNMASKED_VENDOR_WEBGL);
      const r=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if(v)info.vendor=v;
      if(r)info.renderer=r;
    }
  }catch(e){}
  G.gpu=info;
}
G.init=function(canvas){
  if(G.ok&&G.canvas===canvas&&G.active())return true;
  if(!canvas||!canvas.getContext)return false;
  G.canvas=canvas;
  try{
    const attrs={antialias:false,alpha:false,depth:false,stencil:false,
      preserveDrawingBuffer:false,premultipliedAlpha:true,
      powerPreference:"high-performance"};
    const gl=canvas.getContext("webgl",attrs)||
      canvas.getContext("experimental-webgl",attrs);
    if(!gl||typeof gl.createShader!=="function"){G.failed=true;return false;}
    if(gl.isContextLost&&gl.isContextLost()){
      /* contexto ainda perdido: não marca failed — o restore reabilita */
      G.gl=gl;G.lost=true;G.ok=false;
      return false;
    }
    G.gl=gl;
    G.maxTex=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048);
    G.atlasSize=Math.min(2048,G.maxTex);
    if(G.atlasSize<512){G.failed=true;G.ok=false;return false;}
    G.groupLimit=Math.min(1024,G.atlasSize>>1);
    const vs=shader(gl,gl.VERTEX_SHADER,VS);
    const fs=shader(gl,gl.FRAGMENT_SHADER,FS);
    if(!vs||!fs){G.failed=true;G.ok=false;return false;}
    const prog=gl.createProgram();
    gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){
      G.failed=true;G.ok=false;return false;
    }
    G.prog=prog;
    G.vbos=[gl.createBuffer(),gl.createBuffer(),gl.createBuffer()];
    G.vboIdx=0;
    G.uniforms={
      view:gl.getUniformLocation(prog,"uView"),
      tex:gl.getUniformLocation(prog,"uTex"),
      aspect:gl.getUniformLocation(prog,"uAspect"),
    };
    G.attribs={
      pos:gl.getAttribLocation(prog,"aPos"),
      uv:gl.getAttribLocation(prog,"aUv"),
      col:gl.getAttribLocation(prog,"aCol"),
      par:gl.getAttribLocation(prog,"aPar"),
      par2:gl.getAttribLocation(prog,"aPar2"),
    };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    boundBlend=BLEND_NORMAL;
    /* textura dummy 1x1 p/ ranges só de primitivas (não amostram) */
    G.dummyTex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,G.dummyTex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,
      gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    boundTex=undefined;
    collectGpuInfo(gl);
    G.gen++;
    G.pages=[];G.cache.clear();G.large.clear();
    G.cacheBytes=0;G.dedicatedBytes=0;
    deferred.length=0;staleIndex.clear();
    G.vcount=0;rCount=0;
    G.ok=true;G.failed=false;G.lost=false;
    if(!canvas._saltoGlBound){
      canvas._saltoGlBound=true;
      canvas.addEventListener("webglcontextlost",function(e){
        e.preventDefault();
        G.lost=true;G.ok=false;G.lostCount++;G.stats.fallbacks++;
        G.gen++;G.vcount=0;rCount=0;boundTex=undefined;boundBlend=-1;
        deferred.length=0;
      });
      canvas.addEventListener("webglcontextrestored",function(){
        G.lost=false;G.restored++;
        /* cena chama init() no próximo quadro (ensureGL); failed limpo
           para não bloquear a tentativa */
        G.ok=false;G.failed=false;G.prog=null;G.vbos=null;
        G.dummyTex=null;G.gen++;
        G.pages=[];G.cache.clear();G.large.clear();
        G.cacheBytes=0;G.dedicatedBytes=0;
        deferred.length=0;staleIndex.clear();
        G.vcount=0;rCount=0;boundTex=undefined;boundBlend=-1;
      });
    }
    if(G.cssW>0&&G.cssH>0)G.resize(G.cssW,G.cssH,G.scale);
    return true;
  }catch(e){G.failed=true;G.ok=false;return false;}
};
G.resize=function(cssW,cssH,scale){
  if(!G.canvas)return;
  G.cssW=cssW;G.cssH=cssH;G.scale=scale;
  const w=Math.max(2,Math.round(cssW*scale));
  const h=Math.max(2,Math.round(cssH*scale));
  if(G.canvas.width!==w)G.canvas.width=w;
  if(G.canvas.height!==h)G.canvas.height=h;
  if(G.gl&&!G.lost)G.gl.viewport(0,0,w,h);
};
G.active=function(){
  return !!(G.ok&&G.gl&&!G.lost&&!G.failed&&
    !(G.gl.isContextLost&&G.gl.isContextLost()));
};

/* ---------------- batching: ranges + submissão única ---------------- */
function setBlendState(b){
  const gl=G.gl;
  if(b===BLEND_NONE){gl.disable(gl.BLEND);return;}
  gl.enable(gl.BLEND);
  if(b===BLEND_ADD)gl.blendFunc(gl.ONE,gl.ONE);
  else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
}
/* garante range corrente p/ (tex,blend); hasTex=false funde em qualquer
   textura de mesmo blend; range sem textura adota a do quad seguinte */
function ensureRange(texObj,blend,hasTex,needVerts){
  if(G.vcount+needVerts>MAX_VERTS&&G.vcount>0){
    submit();
    G.stats.overflowFlushes++;
  }
  if(rCount>0){
    const i=rCount-1;
    if(rBlend[i]===blend&&
       (!hasTex||!rHasTex[i]||rTex[i]===texObj)){
      if(hasTex&&!rHasTex[i]){rTex[i]=texObj;rHasTex[i]=1;}
      return;
    }
  }
  if(rCount>=rCap)growRanges();
  const i=rCount++;
  rTex[i]=hasTex?texObj:(i>0?rTex[i-1]:null);
  rHasTex[i]=hasTex?1:0;
  rBlend[i]=blend;
  rStart[i]=G.vcount;
  rLen[i]=0;
}
function vert(x,y,u,v){
  const o=G.vcount*STRIDE,arr=G.verts;
  arr[o]=x;arr[o+1]=y;arr[o+2]=u;arr[o+3]=v;
  arr[o+4]=_cr;arr[o+5]=_cg;arr[o+6]=_cb;arr[o+7]=_ca;
  arr[o+8]=_mode;arr[o+9]=_p0;arr[o+10]=_p1;arr[o+11]=_p2;
  arr[o+12]=_p3;arr[o+13]=_p4;arr[o+14]=_p5;arr[o+15]=_p6;
  G.vcount++;
  rLen[rCount-1]++;
}
function setParams(mode,p0,p1,p2,p3,p4,p5,p6){
  _mode=mode;_p0=p0||0;_p1=p1||0;_p2=p2||0;_p3=p3||0;
  _p4=p4||0;_p5=p5||0;_p6=p6||0;
}
function emitQuadUV(x,y,w,h,u0,v0,u1,v1){
  const x2=x+w,y2=y+h;
  vert(x,y,u0,v0);vert(x2,y,u1,v0);vert(x,y2,u0,v1);
  vert(x,y2,u0,v1);vert(x2,y,u1,v0);vert(x2,y2,u1,v1);
}
function addOverdraw(x,y,w,h,factor){
  /* área estimada em px de dispositivo, recortada à viewport */
  let x0=x,y0=y,x1=x+w,y1=y+h;
  if(x1<=0||y1<=0||x0>=G.cssW||y0>=G.cssH)return;
  if(x0<0)x0=0;if(y0<0)y0=0;
  if(x1>G.cssW)x1=G.cssW;if(y1>G.cssH)y1=G.cssH;
  const s=G.scale||1;
  fOver+=(x1-x0)*(y1-y0)*s*s*factor;
}
function submit(){
  if(G.vcount===0){rCount=0;return 0;}
  const gl=G.gl;
  if(!gl||G.lost||!G.prog){G.vcount=0;rCount=0;return 0;}
  G.vboIdx=(G.vboIdx+1)%G.vbos.length;
  gl.bindBuffer(gl.ARRAY_BUFFER,G.vbos[G.vboIdx]);
  /* UM upload por submissão: bufferData com orphaning (o driver renomeia
     o armazenamento em vez de sincronizar com o quadro anterior) */
  gl.bufferData(gl.ARRAY_BUFFER,
    G.verts.subarray(0,G.vcount*STRIDE),gl.DYNAMIC_DRAW);
  const bytes=G.vcount*STRIDE*4;
  G.stats.vertexUploads++;G.stats.vertexBytes+=bytes;
  fVertUp++;fVertBytes+=bytes;
  const a=G.attribs,st=STRIDE*4;
  gl.enableVertexAttribArray(a.pos);
  gl.enableVertexAttribArray(a.uv);
  gl.enableVertexAttribArray(a.col);
  gl.enableVertexAttribArray(a.par);
  gl.enableVertexAttribArray(a.par2);
  gl.vertexAttribPointer(a.pos,2,gl.FLOAT,false,st,0);
  gl.vertexAttribPointer(a.uv,2,gl.FLOAT,false,st,8);
  gl.vertexAttribPointer(a.col,4,gl.FLOAT,false,st,16);
  gl.vertexAttribPointer(a.par,4,gl.FLOAT,false,st,32);
  gl.vertexAttribPointer(a.par2,4,gl.FLOAT,false,st,48);
  let draws=0;
  for(let i=0;i<rCount;i++){
    if(rLen[i]===0)continue;
    const tex=rTex[i]||G.dummyTex;
    if(tex!==boundTex){
      gl.bindTexture(gl.TEXTURE_2D,tex);
      boundTex=tex;
      G.stats.binds++;G.stats.textureSwitches++;
      fBinds++;fTexSw++;
    }
    if(rBlend[i]!==boundBlend){
      setBlendState(rBlend[i]);
      boundBlend=rBlend[i];
      G.stats.blendSwitches++;fBlendSw++;
    }
    gl.drawArrays(gl.TRIANGLES,rStart[i],rLen[i]);
    draws++;
  }
  G.stats.drawCalls+=draws;G.stats.flushes++;
  G.stats.verts+=G.vcount;
  fDraws+=draws;fVerts+=G.vcount;fRanges+=draws;fFlushes++;
  G.vcount=0;rCount=0;
  return draws;
}
G.flush=function(){return submit();};

/* ---------------- primitivas (sem alocação) ---------------- */
/* Quad texturizado em coordenadas de tela (CSS px). opts:
   rot (rad, em torno do centro), flipX, color, alpha, blend, mode,
   p0..p3 (parâmetros por vértice; aura: p0=raio em texels),
   uvRect [u0,v0,u1,v1] */
G.quad=function(tex,x,y,w,h,opts){
  if(!tex)return;
  if(!G.valid(tex)){G.stats.invalidQuads++;return;}
  if(!(w>0)||!(h>0))return;
  opts=opts||{};
  const mode=opts.mode==null?MODE_TEX:opts.mode;
  const blend=opts.blend==null?BLEND_NORMAL:opts.blend;
  if(opts.color!=null)resolveColor(opts.color,opts.alpha,mode!==MODE_TEX);
  else resolveColor(null,opts.alpha,mode!==MODE_TEX);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  tex.last=G.stats.frames;tex.usedFrame=G.stats.frames;tex.wsGen=G.wsGen;
  if(tex.page)tex.page.usedFrame=G.stats.frames;
  ensureRange(tex.tex,blend,true,6);
  setParams(mode,opts.p0,opts.p1,opts.p2,opts.p3,opts.p4,opts.p5,opts.p6);
  if(mode===MODE_AURA){
    _p1=1/(tex.texW||G.atlasSize);
    _p2=1/(tex.texH||G.atlasSize);
    // limites UV do sprite: taps da aura nunca leem o vizinho do atlas
    _p3=tex.u0;_p4=tex.v0;_p5=tex.u1;_p6=tex.v1;
  }
  let u0,v0,u1,v1;
  if(opts.uvRect){
    u0=opts.uvRect[0];v0=opts.uvRect[1];
    u1=opts.uvRect[2];v1=opts.uvRect[3];
  }else{u0=tex.u0;v0=tex.v0;u1=tex.u1;v1=tex.v1;}
  if(opts.flipX){const t=u0;u0=u1;u1=t;}
  if(opts.rot){
    const cx=x+w/2,cy=y+h/2,cos=Math.cos(opts.rot),sin=Math.sin(opts.rot);
    const hw=w/2,hh=h/2;
    const ax=cx-hw*cos+hh*sin, ay=cy-hw*sin-hh*cos;
    const bx=cx+hw*cos+hh*sin, by=cy+hw*sin-hh*cos;
    const cx2=cx-hw*cos-hh*sin, cy2=cy-hw*sin+hh*cos;
    const dx=cx+hw*cos-hh*sin, dy=cy+hw*sin+hh*cos;
    vert(ax,ay,u0,v0);vert(bx,by,u1,v0);vert(cx2,cy2,u0,v1);
    vert(cx2,cy2,u0,v1);vert(bx,by,u1,v0);vert(dx,dy,u1,v1);
  }else{
    emitQuadUV(x,y,w,h,u0,v0,u1,v1);
  }
  addOverdraw(x,y,w,h,1);
  G.stats.quads++;fQuads++;
};
function solidPrim(blend,needVerts){
  ensureRange(null,blend,false,needVerts);
}
G.rect=function(x,y,w,h,color,alpha,blend){
  if(!(w>0)||!(h>0))return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  solidPrim(blend,6);
  setParams(MODE_SOLID,0,0,0,0,0,0,0);
  emitQuadUV(x,y,w,h,0,0,1,1);
  addOverdraw(x,y,w,h,1);
  G.stats.quads++;fQuads++;
};
/* retângulo arredondado por SDF (preenchimento ou traço centrado) */
function roundRectImpl(x,y,w,h,r,width,color,alpha,blend){
  if(!(w>0)||!(h>0))return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  const hw=w/2,hh=h/2;
  r=Math.min(r,hw,hh);if(r<0)r=0;
  const aa=1/Math.max(0.25,G.scale||1); // ~1px de dispositivo em CSS px
  const expand=(width>0?width/2:0)+aa;
  solidPrim(blend,6);
  setParams(MODE_RRECT,hw,hh,r,aa,width>0?width:0,hw+expand,hh+expand);
  emitQuadUV(x-expand,y-expand,w+expand*2,h+expand*2,0,0,1,1);
  addOverdraw(x,y,w,h,1);
  G.stats.quads++;fQuads++;
}
G.roundRect=function(x,y,w,h,r,color,alpha,blend){
  roundRectImpl(x,y,w,h,r,0,color,alpha,blend);
};
G.roundRectStroke=function(x,y,w,h,r,width,color,alpha,blend){
  roundRectImpl(x,y,w,h,r,width,color,alpha,blend);
};
G.poly=function(pts,color,alpha,blend){
  const n=pts?pts.length:0;
  if(n<3)return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  solidPrim(blend,(n-2)*3);
  setParams(MODE_SOLID,0,0,0,0,0,0,0);
  const x0=pts[0][0],y0=pts[0][1];
  let minX=x0,maxX=x0,minY=y0,maxY=y0;
  for(let i=1;i<n-1;i++){
    const ax=pts[i][0],ay=pts[i][1],bx=pts[i+1][0],by=pts[i+1][1];
    vert(x0,y0,0,0);vert(ax,ay,0,0);vert(bx,by,0,0);
    if(ax<minX)minX=ax;if(ax>maxX)maxX=ax;
    if(ay<minY)minY=ay;if(ay>maxY)maxY=ay;
    if(bx<minX)minX=bx;if(bx>maxX)maxX=bx;
    if(by<minY)minY=by;if(by>maxY)maxY=by;
  }
  addOverdraw(minX,minY,maxX-minX,maxY-minY,0.6);
  G.stats.quads++;fQuads++;
};
G.line=function(x1,y1,x2,y2,width,color,alpha,blend){
  if(!(width>0))return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  const dx=x2-x1,dy=y2-y1;
  const len=Math.sqrt(dx*dx+dy*dy);
  if(len<0.001){
    /* ponto: quad mínimo centrado (antes o poly degenerava) */
    const hw=width/2;
    solidPrim(blend,6);
    setParams(MODE_SOLID,0,0,0,0,0,0,0);
    emitQuadUV(x1-hw,y1-hw,width,width,0,0,1,1);
    addOverdraw(x1-hw,y1-hw,width,width,1);
    G.stats.quads++;fQuads++;
    return;
  }
  const nx=-dy/len*width/2,ny=dx/len*width/2;
  solidPrim(blend,6);
  setParams(MODE_SOLID,0,0,0,0,0,0,0);
  vert(x1+nx,y1+ny,0,0);vert(x2+nx,y2+ny,1,0);vert(x1-nx,y1-ny,0,1);
  vert(x1-nx,y1-ny,0,1);vert(x2+nx,y2+ny,1,0);vert(x2-nx,y2-ny,1,1);
  addOverdraw(Math.min(x1,x2)-width/2,Math.min(y1,y2)-width/2,
    Math.abs(dx)+width,Math.abs(dy)+width,
    (len*width)/Math.max(1,(Math.abs(dx)+width)*(Math.abs(dy)+width)));
  G.stats.quads++;fQuads++;
};
function discImpl(x,y,rx,ry,color,alpha,blend){
  if(!(rx>0)||!(ry>0))return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  const aaCss=1/Math.max(0.25,G.scale||1);
  let aa=aaCss/Math.min(rx,ry);
  if(aa<0.002)aa=0.002;else if(aa>1)aa=1;
  solidPrim(blend,6);
  setParams(MODE_DISC,aa,0,0,0,0,0,0);
  emitQuadUV(x-rx,y-ry,rx*2,ry*2,0,0,1,1);
  addOverdraw(x-rx,y-ry,rx*2,ry*2,0.785);
  G.stats.quads++;fQuads++;
}
/* seg é aceito por compatibilidade, mas o disco é SDF (6 vértices) */
G.circle=function(x,y,r,color,alpha,blend,seg){
  discImpl(x,y,r,r,color,alpha,blend);
};
G.ellipse=function(x,y,rx,ry,color,alpha,blend,seg){
  discImpl(x,y,rx,ry,color,alpha,blend);
};
G.ring=function(x,y,rx,ry,width,color,alpha,blend){
  if(!(rx>0)||!(ry>0))return;
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  let wFrac=width/Math.max(rx,ry);
  if(wFrac<0.02)wFrac=0.02;else if(wFrac>0.6)wFrac=0.6;
  solidPrim(blend,6);
  setParams(MODE_RING,wFrac,0,0,0,0,0,0);
  emitQuadUV(x-rx,y-ry,rx*2,ry*2,0,0,1,1);
  addOverdraw(x-rx,y-ry,rx*2,ry*2,0.785);
  G.stats.quads++;fQuads++;
};
G.glow=function(x,y,rx,ry,color,alpha,blend){
  if(!(rx>0)||!(ry>0))return;
  blend=blend==null?BLEND_ADD:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  solidPrim(blend,6);
  setParams(MODE_GLOW,0,0,0,0,0,0,0);
  emitQuadUV(x-rx,y-ry,rx*2,ry*2,0,0,1,1);
  addOverdraw(x-rx,y-ry,rx*2,ry*2,0.785);
  G.stats.quads++;fQuads++;
};
/* overlay de tela cheia com vinheta (iluminação/eventos/dano):
   cx,cy em px de tela; r0/r1 em px. Parâmetros por vértice — sem flush. */
G.vignette=function(cx,cy,r0,r1,color,alpha,blend){
  blend=blend==null?BLEND_NORMAL:blend;
  resolveColor(color,alpha,true);
  if(_ca<=0&&blend!==BLEND_NONE){
    G.stats.skippedAlpha++;fSkipped++;return;
  }
  const W=G.cssW,H=G.cssH;
  if(!(W>0)||!(H>0))return;
  solidPrim(blend,6);
  setParams(MODE_VIGNETTE,cx/W,cy/H,r0/H,r1/H,0,0,0);
  emitQuadUV(0,0,W,H,0,0,1,1);
  addOverdraw(0,0,W,H,1);
  G.stats.quads++;fQuads++;
};

/* ---------------- quadro ---------------- */
G.begin=function(clearColor){
  const gl=G.gl;
  if(!gl||G.lost||!G.ok)return false;
  processDeferred();
  G.stats.frames++;
  G.frameUploads=0;G.frameBakes=0;
  fDraws=0;fQuads=0;fVerts=0;fBinds=0;fBlendSw=0;fTexSw=0;fOver=0;
  fVertUp=0;fVertBytes=0;fRanges=0;fFlushes=0;fLocked=0;fSkipped=0;
  fHit0=G.stats.cacheHit;fMiss0=G.stats.cacheMiss;
  G.stats.lastDrawCalls=G.stats.drawCalls; // compat: acumulado pré-quadro
  G.vcount=0;rCount=0;
  gl.useProgram(G.prog);
  gl.uniform2f(G.uniforms.view,Math.max(1,G.cssW),Math.max(1,G.cssH));
  gl.uniform1f(G.uniforms.aspect,G.cssW/Math.max(1,G.cssH));
  gl.uniform1i(G.uniforms.tex,0);
  gl.activeTexture(gl.TEXTURE0);
  if(G.canvas)gl.viewport(0,0,G.canvas.width,G.canvas.height);
  let r=0.043,g=0.024,b=0.094,a=1;
  if(Array.isArray(clearColor)){
    r=clearColor[0];g=clearColor[1];b=clearColor[2];
    a=clearColor.length>3?clearColor[3]:1;
  }else if(typeof clearColor==="string"){
    const c=cachedColor(clearColor);
    r=c[0];g=c[1];b=c[2];a=c[3];
  }
  gl.clearColor(r,g,b,a);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return true;
};
G.end=function(){
  submit();
  processDeferred();
  lastFrame.frame=G.stats.frames;
  lastFrame.drawCalls=fDraws;
  lastFrame.quads=fQuads;
  lastFrame.verts=fVerts;
  lastFrame.uploads=G.frameUploads;
  lastFrame.bakes=G.frameBakes;
  lastFrame.binds=fBinds;
  lastFrame.blendSwitches=fBlendSw;
  lastFrame.textureSwitches=fTexSw;
  lastFrame.overdrawPx=Math.round(fOver);
  lastFrame.vertexUploads=fVertUp;
  lastFrame.vertexBytes=fVertBytes;
  lastFrame.ranges=fRanges;
  lastFrame.cacheHit=G.stats.cacheHit-fHit0;
  lastFrame.cacheMiss=G.stats.cacheMiss-fMiss0;
  lastFrame.flushes=fFlushes;
  lastFrame.lockedMisses=fLocked;
  lastFrame.skippedAlpha=fSkipped;
  G.stats.overdrawPx=lastFrame.overdrawPx;
  /* compat com a cena atual (acumulados; ela tira a diferença) */
  G.stats.lastQuads=G.stats.quads;
  G.stats.lastUploads=G.frameUploads;
  G.stats.lastBakes=G.frameBakes;
  return lastFrame;
};
G.status=function(){
  let smallPages=0,largePages=0;
  for(let i=0;i<G.pages.length;i++){
    if(G.pages[i].kind==="l")largePages++;else smallPages++;
  }
  const allocated=G.pages.length*G.atlasSize*G.atlasSize*4+
    G.dedicatedBytes;
  return {active:G.active(),failed:G.failed,lost:G.lost,
    lostCount:G.lostCount,restored:G.restored,maxTex:G.maxTex,
    atlasSize:G.atlasSize,pages:G.pages.length,
    smallPages:smallPages,largePages:largePages,
    cache:G.cache.size,large:G.large.size,
    cacheMB:+(allocated/1048576).toFixed(1),
    entryMB:+(G.cacheBytes/1048576).toFixed(1),
    drawCalls:G.stats.drawCalls,quads:G.stats.quads,
    uploads:G.stats.uploads,bakes:G.stats.bakes,
    vertexUploads:G.stats.vertexUploads,
    binds:G.stats.binds,blendSwitches:G.stats.blendSwitches,
    textureSwitches:G.stats.textureSwitches,
    overdrawPx:lastFrame.overdrawPx,
    gameplayLock:G.gameplayLock,preloadMode:G.preloadMode,
    pageRecycles:G.stats.pageRecycles,evictions:G.stats.evictions,
    atlasFallbacks:G.stats.atlasFallbacks,wsGen:G.wsGen,
    pageKinds:G.pages.map(p=>p.kind).join(""),
    lockedMisses:G.stats.lockedMisses,
    fallbacks:G.stats.fallbacks,gpu:G.gpu,lastFrame:lastFrame};
};
})();

// Teste lógico headless do SALTO ZERO v0.4.0 em Node puro (stubs de DOM/Canvas).
// Exercita o loop real do jogo (update + render) sem navegador.
// Uso: node tests/logic-test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const results = [];
const check = (name, ok, extra = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`); };

// ---------- stubs ----------
const grad = () => ({ addColorStop() {} });
const ctxStub = new Proxy({}, {
  get(t, p) {
    if (p in t) return t[p];
    if (p === "measureText") return () => ({ width: 60 });
    if (p === "createLinearGradient" || p === "createRadialGradient") return grad;
    return () => {};
  },
  set(t, p, v) { t[p] = v; return true; },
});
function makeEl(id) {
  const classes = new Set(["touchUI", "rotateHint", "btnPause", "weaponCards"].includes(id) ? ["hidden"] : []);
  const el = {
    id, textContent: "", innerHTML: "", value: 0, checked: false, width: 0, height: 0,
    dataset: {}, children: [],
    style: { setProperty() {} },
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, force) => { if (force === undefined) force = !classes.has(c); force ? classes.add(c) : classes.delete(c); },
    },
    _listeners: {},
    addEventListener(ev, fn) { (this._listeners[ev] ||= []).push(fn); },
    appendChild(child) { this.children.push(child); return child; },
    setAttribute() {},
    querySelector: () => null,
    getContext: () => ctxStub,
    getBoundingClientRect() {
      const w = parseFloat(this.style.width) || 100, h = parseFloat(this.style.height) || 40;
      const cx = (parseFloat(this.style.left) || 50) / 100 * 1280;
      const cy = (parseFloat(this.style.top) || 50) / 100 * 720;
      return { x: cx - w / 2, y: cy - h / 2, left: cx - w / 2, top: cy - h / 2,
               right: cx + w / 2, bottom: cy + h / 2, width: w, height: h };
    },
  };
  Object.defineProperty(el, "className", {
    get: () => [...classes].join(" "),
    set: v => { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
  });
  return el;
}
const elements = {};
const windowListeners = {};
const storage = new Map();
let rafCb = null;
const sandbox = {
  console, Math, JSON, Date, URLSearchParams, setInterval, clearInterval, setTimeout,
  performance: { now: () => 0 },
  location: { search: "" },
  localStorage: {
    getItem: k => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)),
  },
  document: {
    hidden: false,
    getElementById: id => elements[id] ||= makeEl(id),
    createElement: tag => makeEl(tag),
    querySelectorAll: () => [],
    addEventListener() {},
  },
  requestAnimationFrame: cb => { rafCb = cb; },
};
sandbox.window = sandbox;
sandbox.innerWidth = 1280; sandbox.innerHeight = 720; sandbox.devicePixelRatio = 1;
sandbox.navigator = { maxTouchPoints: 0 };
sandbox.matchMedia = () => ({ matches: false });
sandbox.addEventListener = (ev, fn) => { (windowListeners[ev] ||= []).push(fn); };
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(ROOT, "game.js"), "utf8"), sandbox, { filename: "game.js" });

const S = sandbox.__SALTO__;
let ts = 0;
function runFrames(seconds) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) { ts += 1000 / 60; const cb = rafCb; rafCb = null; cb(ts); }
}
const key = (type, k) => (windowListeners[type] || []).forEach(fn => fn({ key: k, repeat: false, preventDefault() {} }));
let nextPointer = 10;
const elCenter = id => { const r = elements[id].getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
const fireEl = (id, ev, pointerId) => {
  const c = elCenter(id);
  (elements[id]._listeners[ev] || []).forEach(fn =>
    fn({ preventDefault() {}, stopPropagation() {}, pointerId: pointerId ?? 1,
         clientX: c.x, clientY: c.y, pointerType: "touch" }));
  if (ev === "pointerup")
    (windowListeners.pointerup || []).forEach(fn =>
      fn({ pointerId: pointerId ?? 1, pointerType: "touch", clientX: c.x, clientY: c.y }));
};
const canvasPointer = (ev, x, y, pointerId = 77) =>
  (elements.game._listeners[ev] || []).forEach(fn =>
    fn({ preventDefault() {}, pointerId, clientX: x, clientY: y, pointerType: "touch", button: 0 }));
const windowPointer = (ev, x, y, pointerId = 77) =>
  (windowListeners[ev] || []).forEach(fn =>
    fn({ pointerId, clientX: x, clientY: y, pointerType: "touch" }));
function stage(x, y) {
  S.player.x = x; S.player.y = y; S.player.vx = 0; S.player.vy = 0;
  S.player.hp = 100; S.player.shield = 25; S.player.alive = true; S.player.portalCd = 99;
}
function parkBots() {
  S.state.fighters.slice(1).forEach((f, i) => {
    f.alive = true; f.hp = 100; f.shield = 25; f.portalCd = 99;
    f.x = 300 + i * 60; f.y = 250; f.vx = 0; f.vy = 0;
  });
}

// ---------- testes ----------
check("abre na ceninha de abertura v0.4.0", S.state.mode === "splash" && S.version === "0.4.0");
S.finishSplash();
check("tocar na abertura pula para o menu", S.state.mode === "menu");
const weaponIds = Object.keys(S.WEAPONS);
check("12 armas (normais + futuristas)", weaponIds.length === 12, weaponIds.join(","));
check("armas com comportamentos distintos", new Set(weaponIds.map(id => S.WEAPONS[id].rate)).size >= 10 &&
  S.WEAPONS.grenade.grav > 0 && S.WEAPONS.plasma.homing && S.WEAPONS.cryo.slow &&
  S.WEAPONS.rail.pierce && S.WEAPONS.shotgun.pellets > 1 && S.WEAPONS.sniper.dmg > 70);
check("mapa grande, SEM paredes sólidas, com plataformas e portais",
  S.WORLD.w > 2400 && S.WORLD.h > 1350 && S.PLATFORMS.length >= 15 && S.PORTALS.length >= 4 &&
  !("SOLIDS" in S),
  `${S.WORLD.w}x${S.WORLD.h}, ${S.PLATFORMS.length} plataformas, ${S.PORTALS.length} portais`);
check("partida de 5 minutos (sem meta de abates)", S.MATCH.duration === 300 && !("targetKills" in S.MATCH));
const filesText = ["game.js", "index.html", "style.css"].map(f => readFileSync(join(ROOT, f), "utf8")).join("\n");
check("sem mira travada, sem botão ATIRAR, sem paredes no código/telas",
  !/mira travada|btnFire|lockTarget|SOLIDS/i.test(filesText));
check("3 esquemas de controle + editor de layout + música nas telas",
  filesText.includes("Só joystick") && filesText.includes("Joystick + pular") &&
  filesText.includes("Setas + pular") && filesText.includes("PERSONALIZAR CONTROLES") &&
  filesText.includes("Volume da música") && filesText.includes("RECARREGAR"));
check("versão v0.4.0 visível no HTML", filesText.includes("SALTO ZERO v0.4.0") && filesText.includes(">v0.4.0<"));
runFrames(1);

S.startGame();
check("partida: jogador + 5 bots", S.state.mode === "playing" && S.state.fighters.length === 6);
check("pickups ativos (9 armas + cura + escudo)", S.state.pickups.length === 16 &&
  S.state.pickups.filter(p => p.kind === "weapon" && p.active).length === 9 &&
  S.state.pickups.some(p => p.kind === "health" && p.active) &&
  S.state.pickups.some(p => p.kind === "shield" && p.active),
  S.state.pickups.map(p => p.kind === "weapon" ? p.weapon : p.kind).join(","));

// botões de direção: segurar corre e NUNCA pula
stage(1000, 1548); parkBots(); runFrames(0.3);
const xDir0 = S.player.x;
fireEl("btnRight", "pointerdown"); runFrames(0.8);
const dirMoved = S.player.x - xDir0, dirY = S.player.y, dirJumps = S.player.jumps;
fireEl("btnRight", "pointerup");
check("botão ▶ segurado corre sem pular", dirMoved > 80 && dirJumps === 0 && dirY > 1500,
  `dx=${Math.round(dirMoved)} y=${Math.round(dirY)} jumps=${dirJumps}`);
const xDir1 = S.player.x;
fireEl("btnLeft", "pointerdown"); runFrames(0.5); fireEl("btnLeft", "pointerup");
check("botão ◀ segurado corre para a esquerda", S.player.x < xDir1 - 50, `dx=${Math.round(S.player.x - xDir1)}`);

// teclado D + pulo duplo
stage(900, 1548); parkBots(); runFrames(0.3);
const x0 = S.player.x;
key("keydown", "d"); runFrames(0.7); key("keyup", "d");
check("jogador corre com D", S.player.x - x0 > 80, `x ${Math.round(x0)} -> ${Math.round(S.player.x)}`);
stage(1700, 1548); runFrames(0.3);
S.jump(S.player);
const vy1 = S.player.vy;
runFrames(0.15); S.jump(S.player);
check("pulo e pulo duplo (propulsor)", vy1 < -500 && S.player.jumps === 2 && S.player.vy < -500,
  `vy1=${Math.round(vy1)} jumps=${S.player.jumps}`);

// tiro por toque (opção nas configurações; padrão é joystick direito)
S.setAimMode("touch");
S.giveWeapon(S.player, "rifle"); S.selectWeapon(S.player, "rifle");
stage(850, 1548); parkBots();
S.state.fighters.slice(2).forEach(f => { f.alive = false; f.respawnT = 999; });
const botA = S.state.fighters[1], botB = S.state.fighters[2];
botA.x = 1010; botA.y = 1548; botA.hp = 100; botA.shield = 25; botA.ai.skill = 0.55;
S.player.inv.rifle.mag = 30; S.player.cooldown = 0; S.player.aim = Math.PI;
S.state.cam.x = 850; S.state.cam.y = 1400; runFrames(0.05);
const magTouch = S.player.inv.rifle.mag, botHpTouch = botA.hp + botA.shield;
// toca à direita do personagem, na mesma altura dele: mira p/ direita e atira
const touchY = 360 + (S.player.y - 10 - S.state.cam.y) * S.cameraZoom();
canvasPointer("pointerdown", 1050, touchY, 77);
runFrames(0.55);
const aimRight = Math.abs(S.player.aim) < 0.6;
const magAfterTouch = S.player.inv.rifle.mag;
windowPointer("pointerup", 1050, touchY, 77);
runFrames(0.5);
check("tocar/segurar na tela atira na direção do toque",
  aimRight && magAfterTouch < magTouch && S.state.stats.shots > 0,
  `aim=${S.player.aim.toFixed(2)} mag ${magTouch}->${magAfterTouch} alvo ${botHpTouch}->${Math.round(botA.hp + botA.shield)}`);
check("soltar o dedo para de atirar", S.player.inv.rifle.mag === magAfterTouch && !S.aim.active);
// arrastar muda a mira (para cima/esquerda)
canvasPointer("pointerdown", 1050, 360, 78); runFrames(0.1);
windowPointer("pointermove", 300, 90, 78); runFrames(0.1);
check("arrastar o dedo muda a mira continuamente",
  S.player.aim < -1.2 && S.player.facing === -1, `aim=${S.player.aim.toFixed(2)}`);
windowPointer("pointerup", 300, 90, 78);
// semiautomática: segurar não dispara em rajada; toques repetidos sim
stage(1000, 1548); parkBots(); runFrames(0.2);
S.giveWeapon(S.player, "pistol"); S.selectWeapon(S.player, "pistol");
S.player.inv.pistol.mag = 12; S.player.cooldown = 0; S.player.reloadT = 0;
S.state.cam.x = S.player.x; S.state.cam.y = 1400;
canvasPointer("pointerdown", 1050, 360, 79); runFrames(0.8);
const semiHeld = S.player.inv.pistol.mag;
windowPointer("pointerup", 1050, 360, 79); runFrames(0.3);
S.player.cooldown = 0; S.player.hp = 100; S.player.alive = true;
canvasPointer("pointerdown", 1050, 360, 80); runFrames(0.15);
windowPointer("pointerup", 1050, 360, 80);
check("semiautomática: 1 tiro por toque, sem rajada ao segurar",
  semiHeld === 11 && S.player.inv.pistol.mag === 10, `mag=${S.player.inv.pistol.mag}`);
// nearestEnemy (bots/plasma) escolhe o mais próximo
stage(850, 1548); parkBots(); botA.x = 1200; botA.y = 1548; botB.x = 1050; botB.y = 1548;
check("nearestEnemy escolhe o inimigo mais próximo", S.nearestEnemy(S.player) === botB);
S.setAimMode("joystick");

// inventário + cards (ícone + balas, troca pelo card)
const isNewShotgun = S.giveWeapon(S.player, "shotgun");
const reserveBefore = S.player.inv.shotgun.reserve;
const isNewAgain = S.giveWeapon(S.player, "shotgun");
check("pegar arma nova adiciona; repetida soma munição",
  isNewShotgun === true && isNewAgain === false && S.player.inv.shotgun.reserve === reserveBefore + S.WEAPONS.shotgun.pickupAmmo);
S.selectWeapon(S.player, "shotgun");
S.updateCards(true);
const cards = elements.weaponCards.children.slice(-S.ownedWeapons(S.player).length);
check("cards = armas do inventário, com total de balas",
  cards.length === S.ownedWeapons(S.player).length &&
  cards.every(c => c.children.length === 3) &&
  cards.find(c => c.dataset.weapon === "shotgun").children[2].textContent === String(S.totalAmmo(S.player, "shotgun")),
  cards.map(c => c.dataset.weapon + ":" + c.children[2].textContent).join(" "));
check("card selecionado destacado", cards.find(c => c.dataset.weapon === "shotgun").classList.contains("sel"));
const rifleCard = cards.find(c => c.dataset.weapon === "rifle");
(rifleCard._listeners.pointerdown || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} }));
check("toque no card troca de arma", S.player.weapon === "rifle");

// todas as armas disparam; efeitos especiais
for (const id of weaponIds) S.giveWeapon(S.player, id);
stage(1700, 620); parkBots();
let firedAll = true; const firedNames = [];
for (const id of weaponIds) {
  S.player.weapon = id; S.player.cooldown = 0; S.player.reloadT = 0; S.player.aim = 0;
  S.player.inv[id].mag = S.WEAPONS[id].mag;
  const before = S.player.inv[id].mag;
  const bulletsBefore = S.state.bullets.length;
  if (S.tryShoot(S.player) && S.player.inv[id].mag === before - 1 && S.state.bullets.length > bulletsBefore) firedNames.push(id);
  else firedAll = false;
  runFrames(0.05);
}
check("as 12 armas disparam", firedAll, firedNames.join(","));
S.damage(botA, 5, S.player, "cryo");
check("congelante aplica lentidão", botA.slowT > 0, `slowT=${botA.slowT.toFixed(2)}`);

// spawn de armas varia de lugar e de arma
const slot = S.state.pickups.find(p => p.kind === "weapon");
const seenPoints = [], seenWeapons = new Set();
let neverSamePointTwice = true, lastPoint = slot.pointIdx;
for (let i = 0; i < 40; i++) {
  S.respawnPickup(slot);
  if (slot.pointIdx === lastPoint) neverSamePointTwice = false;
  lastPoint = slot.pointIdx;
  seenPoints.push(slot.pointIdx); seenWeapons.add(slot.weapon);
}
check("spawn muda de lugar a cada reaparecimento",
  neverSamePointTwice && new Set(seenPoints).size >= 8 && seenWeapons.size >= 4,
  `${new Set(seenPoints).size} pontos, ${seenWeapons.size} armas em 40 sorteios`);

// portal: teletransporta com cooldown anti-loop
stage(S.PORTALS[0].x, S.PORTALS[0].y);
S.player.portalCd = 0;
const portalsBefore = S.state.stats.portals;
runFrames(0.1);
const afterPortal = { x: S.player.x, y: S.player.y, cd: S.player.portalCd };
runFrames(0.6);
check("portal teletransporta para longe com cooldown",
  S.state.stats.portals > portalsBefore && Math.hypot(afterPortal.x - S.PORTALS[0].x, afterPortal.y - S.PORTALS[0].y) > 400 &&
  afterPortal.cd > 0 && Math.hypot(S.player.x - S.PORTALS[0].x, S.player.y - S.PORTALS[0].y) > 300,
  `destino=(${Math.round(afterPortal.x)},${Math.round(afterPortal.y)}) cd=${afterPortal.cd.toFixed(1)}`);

// câmera: distâncias + salvamento
const zoomNormal = S.cameraZoom();
S.setCamera("longe"); const zoomLonge = S.cameraZoom();
const savedCam = (storage.get("salto-zero-save-v1") || "").includes('"camera":"longe"');
S.setCamera("perto"); const zoomPerto = S.cameraZoom();
S.setCamera("normal");
check("câmera Perto/Normal/Longe salva e muda o zoom",
  zoomLonge < zoomNormal && zoomNormal < zoomPerto && savedCam && S.settings.camera === "normal",
  `perto=${zoomPerto.toFixed(2)} normal=${zoomNormal.toFixed(2)} longe=${zoomLonge.toFixed(2)}`);

// ---- 3 esquemas de controle ----
stage(1000, 1548); parkBots(); runFrames(0.3);
S.setControlScheme("joystick");
check("esquema só joystick: sem botão PULAR, com joystick+recarregar",
  JSON.stringify(S.controlsForScheme("joystick")) === JSON.stringify(["joystick", "reload", "aimJoy"]) &&
  elements.btnJump.style.display === "none" && elements.joystick.style.display === "flex" &&
  elements.btnLeft.style.display === "none");
const joyC = elCenter("joystick");
fireEl("joystick", "pointerdown", 31);
windowPointer("pointermove", joyC.x + 70, joyC.y, 31); runFrames(0.7);
const joyMovedX = S.player.x;
check("joystick para a direita corre (analógico)", joyMovedX > 1060 && S.touch.joyX > 0.5,
  `x=${Math.round(joyMovedX)} joyX=${S.touch.joyX.toFixed(2)}`);
// empurrar para cima pula (só neste esquema)
stage(1000, 1548); runFrames(0.3);
windowPointer("pointermove", joyC.x, joyC.y - 80, 31); runFrames(0.12);
check("só joystick: empurrar para cima pula", S.player.jumps === 1 && S.player.vy < -300,
  `jumps=${S.player.jumps} vy=${Math.round(S.player.vy)}`);
windowPointer("pointermove", joyC.x, joyC.y, 31); runFrames(0.1);
windowPointer("pointermove", joyC.x, joyC.y - 80, 31); runFrames(0.12);
check("só joystick: cima de novo no ar = propulsor", S.player.jumps === 2, `jumps=${S.player.jumps}`);
windowPointer("pointerup", joyC.x, joyC.y, 31);
S.setControlScheme("joystickJump");
check("esquema joystick + PULAR mostra os dois",
  elements.joystick.style.display === "flex" && elements.btnJump.style.display === "flex" &&
  elements.btnLeft.style.display === "none");
stage(1000, 1548); runFrames(0.4);
fireEl("joystick", "pointerdown", 32);
windowPointer("pointermove", joyC.x, joyC.y - 80, 32); runFrames(0.25);
check("joystick + PULAR: cima NÃO pula", S.player.jumps === 0 && S.player.onGround);
windowPointer("pointerup", joyC.x, joyC.y, 32);
fireEl("btnJump", "pointerdown", 33); runFrames(0.12); fireEl("btnJump", "pointerup", 33);
check("botão PULAR pula", S.player.jumps === 1 && S.player.vy < -300);
S.setControlScheme("arrows");
check("esquema setas + PULAR (padrão) sem joystick",
  elements.btnLeft.style.display === "flex" && elements.btnRight.style.display === "flex" &&
  elements.joystick.style.display === "none" && S.settings.controlScheme === "arrows");
check("esquema salvo no aparelho", (storage.get("salto-zero-save-v1") || "").includes('"controlScheme":"arrows"'));

// ---- editor de layout: arrastar, salvar, restaurar ----
S.openLayoutEditor();
check("editor de layout abre sobre o jogo", S.layoutEditing === true &&
  !elements.layoutEditor.classList.contains("hidden"));
const jumpBefore = { ...S.settings.layout.jump };
fireEl("btnJump", "pointerdown", 41);
windowPointer("pointermove", 640, 300, 41);
windowPointer("pointerup", 640, 300, 41);
check("arrastar controle move e salva a posição",
  Math.abs(S.settings.layout.jump.x - 0.5) < 0.02 && Math.abs(S.settings.layout.jump.y - 300 / 720) < 0.02 &&
  (storage.get("salto-zero-save-v1") || "").includes('"layout"'),
  `jump=(${S.settings.layout.jump.x.toFixed(2)},${S.settings.layout.jump.y.toFixed(2)})`);
S.closeLayoutEditor();
check("fechar editor volta às configurações", !S.layoutEditing &&
  !elements.settings.classList.contains("hidden"));
S.resetLayout();
check("restaurar padrão devolve o layout original",
  Math.abs(S.settings.layout.jump.x - jumpBefore.x) < 0.001 &&
  Math.abs(S.settings.layout.jump.y - jumpBefore.y) < 0.001);

// ---- recarga manual e automática ----
stage(1000, 1548); parkBots(); runFrames(0.3);
S.giveWeapon(S.player, "rifle"); S.selectWeapon(S.player, "rifle");
S.player.inv.rifle.mag = 5; S.player.inv.rifle.reserve = 40; S.player.reloadT = 0; S.player.cooldown = 0;
const reloadStarted = S.startReload(S.player);
runFrames(0.4);
const reloadMid = S.reloadProgress(S.player);
runFrames(1.6);
check("recarga manual: progresso visível e pente cheio no fim",
  reloadStarted && reloadMid > 0.1 && reloadMid < 1 &&
  S.player.inv.rifle.mag === S.WEAPONS.rifle.mag && S.player.inv.rifle.reserve === 15,
  `progresso=${reloadMid.toFixed(2)} mag=${S.player.inv.rifle.mag} reserva=${S.player.inv.rifle.reserve}`);
S.state.fighters.slice(1).forEach(f => { f.alive = false; f.respawnT = 999; });
S.player.hp = 100; S.player.shield = 100;
S.player.inv.rifle.mag = 1; S.player.inv.rifle.reserve = 60; S.player.cooldown = 0; S.player.aim = 0;
S.tryShoot(S.player);
check("acabar o pente recarrega sozinho", S.player.inv.rifle.mag === 0 && S.player.reloadT > 0);
runFrames(2);
check("recarga automática completa", S.player.inv.rifle.mag === S.WEAPONS.rifle.mag);

// ---- animações/eventos de pickup ----
stage(1000, 1548); parkBots();
S.state.fighters.slice(1).forEach(f => { f.alive = false; f.respawnT = 999; });
runFrames(0.2);
const wp = S.state.pickups.find(p => p.kind === "weapon");
wp.active = true; wp.weapon = "rail"; wp.x = S.player.x; wp.y = S.player.y;
const fxBefore = S.state.fx.length;
runFrames(0.1);
check("pegar arma: efeito + ícone voando + animação",
  !wp.active && S.player.pickupAnimT > 0 &&
  S.state.fx.some(e => e.kind === "flyWeapon") && S.state.fx.length > fxBefore);
const hp2 = S.state.pickups.find(p => p.kind === "health");
S.player.hp = 40; hp2.active = true; hp2.x = S.player.x; hp2.y = S.player.y;
runFrames(0.1);
check("pegar cura: vida sobe + cruzes animadas",
  S.player.hp === 85 && S.player.healAnimT > 0 && S.state.fx.some(e => e.kind === "cross"),
  `hp=${Math.round(S.player.hp)} healAnim=${S.player.healAnimT.toFixed(2)}`);
const sp2 = S.state.pickups.find(p => p.kind === "shield");
S.player.shield = 0; sp2.active = true; sp2.x = S.player.x; sp2.y = S.player.y;
runFrames(0.1);
check("pegar escudo: escudo sobe + bolha/anel",
  S.player.shield >= 75 && S.player.shield < 76 && S.player.shieldAnimT > 0 && S.state.fx.some(e => e.kind === "ring"),
  `shield=${S.player.shield} shieldAnim=${S.player.shieldAnimT.toFixed(2)} fx=${S.state.fx.map(e=>e.kind).join(",")}`);

// ---- configurações dentro da partida sem perder estado ----
S.player.kills = 3; S.state.timeLeft = 222;
S.pauseGame();
S.openSettings("pause");
check("configurações abrem pela pausa", S.settingsFrom === "pause" &&
  !elements.settings.classList.contains("hidden") && S.state.mode === "paused");
S.setControlScheme("joystickJump");
S.closeSettings();
check("voltar das configurações mantém placar/tempo e mostra a pausa",
  S.state.mode === "paused" && S.player.kills === 3 && Math.abs(S.state.timeLeft - 222) < 0.01 &&
  !elements.pause.classList.contains("hidden") && S.settings.controlScheme === "joystickJump");
S.setControlScheme("arrows");
S.resumeGame();
check("retomar continua a mesma partida", S.state.mode === "playing" && S.player.kills === 3);

// pausa / retomada
S.pauseGame();
const tFrozen = S.state.timeLeft; runFrames(1);
check("pausa congela a partida", S.state.mode === "paused" && S.state.timeLeft === tFrozen);
S.resumeGame();
check("retoma da pausa", S.state.mode === "playing");

// 10 abates NÃO encerram mais; morte/respawn
S.player.kills = 9;
botA.alive = true; botA.hp = 100; botA.shield = 0;
S.damage(botA, 999, S.player, "rail");
check("10º abate não encerra (vale o tempo)", S.player.kills === 10 && S.state.mode === "playing" && !botA.alive);
runFrames(3.2);
check("bot renasce após alguns segundos", botA.alive && botA.hp === 100);

// simulação longa: bots lutam no mapa sem paredes sem travar/fora do mundo
S.startGame();
const botStart = S.state.fighters.slice(1).map(f => [f.x, f.y]);
runFrames(80);
const midPos = S.state.fighters.slice(1).map(f => [f.x, f.y]);
runFrames(10);
const st = S.state;
const totalKills = st.fighters.reduce((a, f) => a + f.kills, 0);
const botsMoved = st.fighters.slice(1).some((f, i) => Math.hypot(f.x - botStart[i][0], f.y - botStart[i][1]) > 250);
const botsStillMoving = st.fighters.slice(1).filter((f, i) => Math.hypot(f.x - midPos[i][0], f.y - midPos[i][1]) > 40).length;
check("bots se movem pelo mapa sem paredes", botsMoved);
check("bots não ficam presos (seguem se movendo)", botsStillMoving >= 3, `${botsStillMoving}/5 se moveram nos últimos 10s`);
check("combate acontece (abates/dano)", totalKills > 0 || st.fighters.some(f => f.deaths > 0 || f.hp < 100),
  `abates=${totalKills} (${st.fighters.map(f => f.name + ":" + f.kills + "/" + f.deaths).join(" ")}) portais=${st.stats.portals}`);
const dmgShare = st.stats.dmgToPlayer / Math.max(1, st.stats.dmgToPlayer + st.stats.dmgToBots);
check("bots não focam só no jogador (dano distribuído)",
  st.stats.dmgToBots > st.stats.dmgToPlayer && dmgShare < 0.45,
  `dano no jogador=${Math.round(st.stats.dmgToPlayer)} entre bots=${Math.round(st.stats.dmgToBots)} (${Math.round(dmgShare*100)}% no jogador)`);
check("tempo avança rumo aos 5 min", st.timeLeft < 300 && st.timeLeft > 180, `restante=${Math.round(st.timeLeft)}s`);
check("ninguém fora do mundo / sem NaN", st.fighters.every(f =>
  isFinite(f.x) && isFinite(f.y) && isFinite(f.vx) && isFinite(f.vy) &&
  f.x >= 0 && f.x <= S.WORLD.w && f.y >= 0 && f.y <= S.WORLD.h && f.hp >= 0 && f.hp <= 100) &&
  st.bullets.every(b => isFinite(b.x) && isFinite(b.y)));

// fim aos 5 minutos: maior pontuação vence
S.startGame();
S.player.kills = 6; S.state.fighters[1].kills = 4;
S.state.timeLeft = 0.05; runFrames(0.3);
check("fim aos 5 min com vitória do maior placar",
  S.state.mode === "ended" && S.state.winner === S.player && !S.state.tie &&
  elements.endTitle.textContent.includes("Vitória"));
check("melhor resultado salvo no localStorage", (storage.get("salto-zero-save-v1") || "").includes('"kills":6'),
  storage.get("salto-zero-save-v1") || "(vazio)");

// empate claro
S.startGame();
S.player.kills = 7; S.state.fighters[1].kills = 7; S.state.fighters[2].kills = 3;
S.endMatch();
check("empate no topo é empate (tela clara)",
  S.state.mode === "ended" && S.state.tie === true && S.state.winner === null &&
  elements.endTitle.textContent.includes("Empate"),
  elements.endTitle.textContent + " | " + elements.endSub.textContent);

// ---- v0.4: joystick direito de mira/tiro ----
S.startGame("aurora");
stage(1000, 1548); parkBots(); runFrames(0.3);
S.giveWeapon(S.player, "rifle"); S.selectWeapon(S.player, "rifle");
S.player.inv.rifle.mag = 30; S.player.cooldown = 0; S.player.aim = Math.PI;
const aimC = elCenter("aimJoystick");
fireEl("aimJoystick", "pointerdown", 51);
windowPointer("pointermove", aimC.x + 8, aimC.y, 51); runFrames(0.3);
check("joystick direito: zona morta não atira nem muda a mira",
  S.player.inv.rifle.mag === 30 && Math.abs(S.player.aim - Math.PI) < 0.01 && !S.touch.aimJoy.firing);
windowPointer("pointermove", aimC.x + 70, aimC.y - 70, 51); runFrames(0.5);
check("joystick direito: empurrar mira 360° e atira",
  Math.abs(S.player.aim - (-Math.PI / 4)) < 0.05 && S.player.inv.rifle.mag < 30 && S.touch.aimJoy.firing,
  `aim=${S.player.aim.toFixed(2)} mag=${S.player.inv.rifle.mag}`);
windowPointer("pointermove", aimC.x - 70, aimC.y + 40, 51); runFrames(0.1);
check("joystick direito: direção contínua para baixo-esquerda",
  S.player.aim > 2.2 && S.player.facing === -1, `aim=${S.player.aim.toFixed(2)}`);
windowPointer("pointerup", aimC.x, aimC.y, 51);
const magAimJoy = S.player.inv.rifle.mag; runFrames(0.4);
check("soltar o joystick direito para de atirar", S.player.inv.rifle.mag === magAimJoy && !S.touch.aimJoy.firing);
// semiautomática no joystick direito: segurar = 1 tiro; soltar e empurrar = outro
S.selectWeapon(S.player, "pistol"); S.player.inv.pistol.mag = 12; S.player.cooldown = 0; S.player.reloadT = 0;
stage(1000, 1548); runFrames(0.2);
fireEl("aimJoystick", "pointerdown", 52);
windowPointer("pointermove", aimC.x + 80, aimC.y, 52); runFrames(0.8);
const semiJoyHeld = S.player.inv.pistol.mag;
windowPointer("pointermove", aimC.x, aimC.y, 52); runFrames(0.35);
windowPointer("pointermove", aimC.x + 80, aimC.y, 52); runFrames(0.15);
windowPointer("pointerup", aimC.x, aimC.y, 52);
check("semiautomática no joystick: exige soltar e empurrar de novo",
  semiJoyHeld === 11 && S.player.inv.pistol.mag === 10, `mag=${S.player.inv.pistol.mag}`);
// layout inclui o joystick de mira
S.openLayoutEditor();
const aimBefore = { ...S.settings.layout.aimJoy };
fireEl("aimJoystick", "pointerdown", 53);
windowPointer("pointermove", 900, 500, 53);
windowPointer("pointerup", 900, 500, 53);
check("editor de layout move o joystick de mira e salva",
  Math.abs(S.settings.layout.aimJoy.x - 900 / 1280) < 0.02 &&
  (storage.get("salto-zero-save-v1") || "").includes('"aimJoy"'));
S.closeLayoutEditor(); S.resetLayout();
check("PADRÃO restaura também o joystick de mira",
  Math.abs(S.settings.layout.aimJoy.x - aimBefore.x) < 0.001);

// ---- v0.4: durabilidade ----
S.startGame("aurora"); stage(1000, 1548); parkBots(); runFrames(0.2);
S.giveWeapon(S.player, "rifle"); S.selectWeapon(S.player, "rifle");
S.player.inv.rifle.dur = 30; S.giveWeapon(S.player, "rifle");
check("pegar repetida restaura durabilidade", S.player.inv.rifle.dur === 100);
S.player.inv.rifle.dur = S.WEAPONS.rifle.wear * 0.5;
S.player.inv.rifle.mag = 30; S.player.cooldown = 0; S.player.aim = 0;
S.tryShoot(S.player);
check("arma quebra ao zerar a durabilidade e troca sozinha",
  !S.player.inv.rifle && S.player.weapon !== "rifle" && S.ownedWeapons(S.player).length >= 1,
  `arma atual=${S.player.weapon}`);
S.selectWeapon(S.player, "pistol");
for (let i = 0; i < 15; i++) { S.player.cooldown = 0; S.player.inv.pistol.mag = 12; S.tryShoot(S.player); }
check("pistola básica nunca quebra", !!S.player.inv.pistol && S.player.weapon === "pistol");
const botDur = S.state.fighters[1];
S.giveWeapon(botDur, "sniper"); botDur.weapon = "sniper";
botDur.inv.sniper.dur = 1; botDur.inv.sniper.mag = 5; botDur.cooldown = 0; botDur.alive = true;
S.tryShoot(botDur);
check("durabilidade vale para os bots também", !botDur.inv.sniper && botDur.weapon !== "sniper");

// ---- v0.4: escudo eficiente ----
stage(1000, 1548); parkBots(); runFrames(0.2);
S.player.hp = 100; S.player.shield = 100; S.player.spawnProtectT = 0;
let shotsToBreak = 0;
while (S.player.shield > 0 && shotsToBreak < 40) { S.damage(S.player, S.WEAPONS.rifle.dmg, botA, "rifle"); shotsToBreak++; }
check("escudo cheio aguenta muitos tiros de rifle sem tocar na vida",
  shotsToBreak >= 14 && S.player.hp === 100, `${shotsToBreak} tiros de ${S.WEAPONS.rifle.dmg} de dano`);
S.player.shield = 20; S.player.shieldRegenT = 0; S.player.hp = 100;
runFrames(4);
check("escudo regenera sozinho até a metade", S.player.shield > 35 && S.player.shield <= 50,
  `shield=${S.player.shield}`);

// ---- v0.4: tronco acompanha a mira ----
stage(1000, 1548); parkBots(); runFrames(0.2);
S.player.facing = 1; S.player.aim = Math.PI / 2; runFrames(0.6);
const pitchDown = S.player.aimPitch;
S.player.aim = -Math.PI / 2; runFrames(0.6);
check("tronco inclina para baixo/cima conforme a mira",
  pitchDown > 0.8 && S.player.aimPitch < -0.8,
  `baixo=${pitchDown.toFixed(2)} cima=${S.player.aimPitch.toFixed(2)}`);

// ---- v0.4: 4 mapas ----
check("4 mapas com layouts e temas diferentes",
  S.MAPS.length === 4 && new Set(S.MAPS.map(m => m.id)).size === 4 &&
  new Set(S.MAPS.map(m => JSON.stringify(m.platforms))).size === 4 &&
  S.MAPS.every(m => m.portals.length >= 4 && m.weaponPoints.length >= 18 && m.name && m.desc),
  S.MAPS.map(m => m.name).join(" · "));
for (const m of S.MAPS) {
  S.startGame(m.id);
  const startPos = S.state.fighters.slice(1).map(f => [f.x, f.y]);
  runFrames(14);
  const moved = S.state.fighters.slice(1).filter((f, i) =>
    Math.hypot(f.x - startPos[i][0], f.y - startPos[i][1]) > 120).length;
  const sane = S.state.fighters.every(f => isFinite(f.x) && isFinite(f.y) &&
    f.x >= 0 && f.x <= S.WORLD.w && f.y >= 0 && f.y <= S.WORLD.h);
  check(`mapa ${m.name}: carrega, bots circulam, ninguém fora do mundo`,
    S.currentMap.id === m.id && moved >= 3 && sane && S.state.pickups.every(pk => pk.active || pk.timer > 0),
    `${moved}/5 bots se moveram, plataformas=${S.PLATFORMS.length}`);
  check(`portais do ${m.name} ficam no chão das plataformas`,
    S.PORTALS.every(po => S.PLATFORMS.some(pl => po.x > pl.x && po.x < pl.x + pl.w && Math.abs((po.y + 32) - pl.y) < 2)));
}
// seleção/aleatório/revanche lembram o mapa
S.openMapSelect();
check("tela de escolha de mapa abre com 4 mapas + aleatório",
  S.state.mode === "mapSelect" && elements.mapGrid.children.length === 5);
S.startGame("gruta");
check("último mapa fica salvo", S.settings.lastMap === "gruta" &&
  (storage.get("salto-zero-save-v1") || "").includes('"lastMap":"gruta"'));
S.endMatch();
check("fim de partida oferece revanche e troca de mapa",
  filesText.includes("REVANCHE (MESMO MAPA)") && filesText.includes("TROCAR MAPA"));

const failed = results.filter(r => !r).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram`);
process.exit(failed ? 1 : 0);

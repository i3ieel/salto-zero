// Teste headless do SALTO ZERO v0.4.0 via Chrome DevTools Protocol (sem dependências).
// Uso: node tests/headless-test.mjs [caminho-do-chrome]
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
function findChrome() {
  if (process.argv[2]) return process.argv[2];
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  // Chromium headless baixado pelo Playwright (o /opt/meta-chromium exige a policy do runtime)
  try {
    for (const dir of readdirSync("/tmp/pw-browsers")) {
      const bin = `/tmp/pw-browsers/${dir}/chrome-linux/headless_shell`;
      if (existsSync(bin)) return bin;
    }
  } catch {}
  const cft = "/tmp/cft/chrome-headless-shell-linux64/chrome-headless-shell";
  if (existsSync(cft)) return cft;
  return "/opt/meta-chromium/chrome";
}
const CHROME = findChrome();
const PORT = 9334, HTTP_PORT = 8771;
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(join(ROOT, "screenshots"), { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(HTTP_PORT), "--directory", ROOT], { stdio: "ignore" });
const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/salto-zero-chrome-v04",
  "--window-size=1280,720", "about:blank",
], { stdio: "ignore" });

const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok, extra }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`); };

let ws, msgId = 0;
const pending = new Map();
const consoleErrors = [];
function rpc(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expr) {
  const r = await rpc("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error("evaluate: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
async function shot(name) {
  const r = await rpc("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(ROOT, "screenshots", name), Buffer.from(r.data, "base64"));
  console.log("screenshot:", name);
}
const key = async (type, k, code, vk) =>
  rpc("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
const rectOf = sel => ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
  return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}})()`);
async function clickEl(sel) {
  const r = await rectOf(sel);
  const x = r.x + r.w / 2, y = r.y + r.h / 2;
  await rpc("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await rpc("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await rpc("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await sleep(220);
}
const fitsViewport = r => r.x >= 0 && r.y >= 0 && r.right <= 844.5 && r.bottom <= 390.5;

try {
  let targets = null;
  for (let i = 0; i < 50 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); } catch { await sleep(200); }
  }
  const page = targets.find(t => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id).resolve(d.result || {}); pending.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown")
      consoleErrors.push("exception: " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error")
      consoleErrors.push("console.error: " + d.params.args.map(a => a.value || a.description || "").join(" "));
    if (d.method === "Log.entryAdded" && d.params.entry.level === "error")
      consoleErrors.push("log: " + d.params.entry.text);
  };
  await rpc("Page.enable"); await rpc("Runtime.enable"); await rpc("Log.enable");
  await rpc("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await rpc("Page.navigate", { url: `http://127.0.0.1:${HTTP_PORT}/index.html` });
  await sleep(900);
  await ev(`localStorage.clear()`); // perfil limpo: screenshots sem resíduo de execuções anteriores
  await rpc("Page.reload", {});
  await sleep(750);
  check("abertura animada aparece ao abrir", await ev(`window.__SALTO__.state.mode === 'splash' && !document.getElementById('splash').classList.contains('hidden')`));
  await shot("splash.png");
  await clickEl("#splash");
  await sleep(350);
  check("tocar na abertura pula para o menu v0.4.0", await ev(`document.querySelector('.version').textContent === 'v0.4.0' && !document.getElementById('menu').classList.contains('hidden')`));
  check("12 armas definidas", await ev(`Object.keys(window.__SALTO__.WEAPONS).length === 12`),
    await ev(`Object.keys(window.__SALTO__.WEAPONS).join(',')`));
  check("sem botão ATIRAR; setas/joystick/pular/recarregar existem",
    await ev(`!document.getElementById('btnFire') && !!document.getElementById('btnLeft') && !!document.getElementById('btnRight') && !!document.getElementById('joystick') && !!document.getElementById('btnJump') && !!document.getElementById('btnReload') && !!document.getElementById('aimJoystick')`));
  await shot("menu.png");

  // --- configurações + como jogar cabendo em 844x390 ---
  await rpc("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await rpc("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await sleep(300);
  await ev(`document.getElementById('btnSettings').click()`);
  await sleep(350);
  const settingsRect = await rectOf("#settings .card");
  check("configurações cabem inteiras em 844x390", fitsViewport(settingsRect), JSON.stringify(settingsRect));
  await shot("settings.png");
  await ev(`document.querySelector('#setCamera button[data-cam="longe"]').click()`);
  await sleep(150);
  check("câmera Longe salva nas configurações",
    await ev(`window.__SALTO__.settings.camera === 'longe' && (localStorage.getItem('salto-zero-save-v1')||'').includes('"camera":"longe"')`));
  await ev(`document.querySelector('#setCamera button[data-cam="normal"]').click()`);
  check("configurações têm 3 tipos de controle e volume de música",
    await ev(`document.querySelectorAll('#setControlScheme button').length === 3 && !!document.getElementById('setMusicVolume')`));
  await ev(`document.getElementById('btnLayout').click()`);
  await sleep(400);
  check("editor de layout abre com controles arrastáveis",
    await ev(`window.__SALTO__.layoutEditing && !document.getElementById('layoutEditor').classList.contains('hidden') && !document.getElementById('touchUI').classList.contains('hidden')`));
  await shot("layout-editor.png");
  // arrasta o botão PULAR para outro lugar e confere que salvou
  const jumpC = await ev(`(()=>{const r=document.getElementById('btnJump').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await rpc("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: jumpC.x, y: jumpC.y, id: 9 }] });
  await rpc("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 620, y: 250, id: 9 }] });
  await sleep(150);
  await rpc("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(200);
  check("arrastar no editor move e salva o controle",
    await ev(`Math.abs(window.__SALTO__.settings.layout.jump.x - 620/844) < 0.03 && (localStorage.getItem('salto-zero-save-v1')||'').includes('"layout"')`),
    await ev(`JSON.stringify(window.__SALTO__.settings.layout.jump)`));
  await ev(`document.getElementById('btnLayoutReset').click()`);
  await sleep(150);
  check("botão PADRÃO restaura o layout",
    await ev(`Math.abs(window.__SALTO__.settings.layout.jump.x - 0.925) < 0.01`));
  await ev(`document.getElementById('btnLayoutDone').click()`);
  await sleep(250);
  check("PRONTO volta às configurações",
    await ev(`!window.__SALTO__.layoutEditing && !document.getElementById('settings').classList.contains('hidden')`));
  await ev(`document.getElementById('btnSettingsBack').click()`);
  await sleep(250);
  await ev(`document.getElementById('btnHow').click()`);
  await sleep(350);
  const howRect = await rectOf("#how .card");
  const howText = await ev(`document.getElementById('how').innerText`);
  check("como jogar cabe em 844x390 e explica toque p/ atirar/5 min",
    fitsViewport(howRect) && howText.includes("joystick direito") && howText.includes("Durabilidade") && howText.includes("5 minutos") && !howText.includes("travada"),
    JSON.stringify(howRect));
  await ev(`document.querySelector('#how .backBtn').click()`);
  await sleep(250);

  // --- partida no PC ---
  await rpc("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await rpc("Emulation.setTouchEmulationEnabled", { enabled: false });
  await sleep(300);
  await clickEl("#btnPlay");
  await sleep(400);
  check("JOGAR abre a escolha de mapa (4 mapas + aleatório)",
    await ev(`window.__SALTO__.state.mode === 'mapSelect' && document.querySelectorAll('.map-opt').length === 5`));
  await shot("map-select.png");
  await clickEl(".map-opt[data-map='hangar']");
  await sleep(500);
  check("escolher mapa inicia a partida nele",
    await ev(`window.__SALTO__.currentMap.id === 'hangar' && window.__SALTO__.settings.lastMap === 'hangar'`));
  await ev(`window.__SALTO__.startGame('aurora')`);
  await sleep(300);
  check("partida iniciou (jogador + 5 bots)",
    await ev(`window.__SALTO__.state.mode === 'playing' && window.__SALTO__.state.fighters.length === 6`));
  const pauseRect = await rectOf("#btnPause");
  check("pausa discreta no topo esquerdo (antes da vida/escudo)",
    pauseRect.x < 50 && pauseRect.y < 50 && pauseRect.w <= 40, JSON.stringify(pauseRect));
  check("cards de armas visíveis", await ev(`!document.getElementById('weaponCards').classList.contains('hidden') && document.querySelectorAll('.wcard').length >= 1`));

  // atirar segurando J na direção da mira (cena preparada: bot na frente)
  await ev(`(()=>{const S=window.__SALTO__;
    S.giveWeapon(S.player,'rifle');S.giveWeapon(S.player,'shotgun');S.giveWeapon(S.player,'energy');
    S.selectWeapon(S.player,'rifle');S.updateCards(true);
    S.player.x=850;S.player.y=1548;S.player.vx=0;S.player.vy=0;S.player.hp=100;S.player.shield=25;S.player.aim=0;S.player.facing=1;S.player.portalCd=99;
    const b=S.state.fighters[1];b.x=1075;b.y=1548;b.hp=80;b.shield=0;b.alive=true;b.portalCd=99;
    S.state.fighters.slice(2).forEach((f,i)=>{f.x=300+i*60;f.y=250;f.portalCd=99;f.alive=false;f.respawnT=999;});
    S.state.pickups.forEach(p=>{p.active=false;p.timer=999;});
  })()`);
  const magBefore = await ev(`window.__SALTO__.player.inv.rifle.mag`);
  await key("keyDown", "j", "KeyJ", 74);
  await sleep(1000);
  const lockInfo = await ev(`(()=>{const S=window.__SALTO__;return {aim:S.player.aim,mag:S.player.inv.rifle.mag,botHp:S.state.fighters[1].hp+S.state.fighters[1].shield}})()`);
  await key("keyUp", "j", "KeyJ", 74);
  check("segurar J: atira na direção da mira e acerta", lockInfo.mag < magBefore && lockInfo.botHp < 80, JSON.stringify(lockInfo));
  check("áudio e música inicializaram sem erro",
    await ev(`window.__SALTO__.audio.ctx === 'running' && window.__SALTO__.audio.musicSteps > 10 && window.__SALTO__.audio.shots > 0`),
    await ev(`JSON.stringify(window.__SALTO__.audio)`));

  // correr + pulo duplo
  const x0 = await ev(`window.__SALTO__.player.x`);
  await key("keyDown", "d", "KeyD", 68);
  await sleep(650);
  await key("keyDown", " ", "Space", 32); await key("keyUp", " ", "Space", 32);
  await sleep(300);
  await key("keyDown", " ", "Space", 32); await key("keyUp", " ", "Space", 32);
  await sleep(250);
  await key("keyUp", "d", "KeyD", 68);
  const x1 = await ev(`window.__SALTO__.player.x`);
  check("jogador correu e pulou (tecla D + espaço)", Math.abs(x1 - x0) > 60, `x ${Math.round(x0)} -> ${Math.round(x1)}`);

  // troca de arma clicando no card
  const weaponBefore = await ev(`window.__SALTO__.player.weapon`);
  await clickEl(".wcard[data-weapon='energy']");
  check("clique no card troca de arma", await ev(`window.__SALTO__.player.weapon === 'energy'`),
    `${weaponBefore} -> energy`);

  // bots jogando + cena de gameplay para screenshot
  const botPos0 = await ev(`window.__SALTO__.state.fighters.slice(1).map(f=>Math.round(f.x)+','+Math.round(f.y)).join('|')`);
  await sleep(5000);
  const botPos1 = await ev(`window.__SALTO__.state.fighters.slice(1).map(f=>Math.round(f.x)+','+Math.round(f.y)).join('|')`);
  check("bots se moveram pela arena", botPos0 !== botPos1);
  const combat = await ev(`(()=>{const s=window.__SALTO__.state;return {kills:s.fighters.reduce((a,f)=>a+f.kills,0),hurt:s.fighters.filter(f=>f.hp<100||f.shield<25).length,pickupsOff:s.pickups.filter(p=>!p.active).length,portals:s.stats.portals}})()`);
  check("houve combate/pickups", combat.kills > 0 || combat.hurt > 0 || combat.pickupsOff > 0, JSON.stringify(combat));
  await ev(`(()=>{const S=window.__SALTO__;
    ['smg','sniper','plasma','cryo'].forEach(id=>S.giveWeapon(S.player,id));
    S.selectWeapon(S.player,'energy');S.updateCards(true);
    S.player.x=1500;S.player.y=1108;S.player.vx=0;S.player.vy=0;S.player.hp=82;S.player.shield=40;S.player.alive=true;S.player.portalCd=99;S.player.aim=0;S.player.facing=1;
    const pos=[[1850,1108],[1250,906],[2100,906],[1700,698],[1050,1358]];
    S.state.fighters.slice(1).forEach((f,i)=>{f.x=pos[i][0];f.y=pos[i][1];f.hp=100;f.shield=25;f.alive=true;f.portalCd=99;});
    S.state.cam.x=1700;S.state.cam.y=980;
  })()`);
  await key("keyDown", "j", "KeyJ", 74);
  await sleep(420);
  await shot("gameplay.png");
  await key("keyUp", "j", "KeyJ", 74);

  // pausa compacta com jogo ao fundo
  await key("keyDown", "p", "KeyP", 80); await key("keyUp", "p", "KeyP", 80);
  await sleep(300);
  const pauseCard = await rectOf("#pause .card");
  check("pausa compacta com placar (não ocupa a tela)",
    await ev(`window.__SALTO__.state.mode === 'paused' && document.querySelectorAll('#pauseScore tr').length === 7`) &&
    pauseCard.w <= 380 && pauseCard.h <= 460, JSON.stringify(pauseCard));
  await shot("pause.png");
  const pauseState = await ev(`(()=>{const S=window.__SALTO__;return {kills:S.player.kills,time:S.state.timeLeft};})()`);
  await clickEl("#btnPauseSettings");
  await sleep(300);
  check("configurações abrem dentro da partida (pela pausa)",
    await ev(`window.__SALTO__.state.mode === 'paused' && !document.getElementById('settings').classList.contains('hidden')`));
  await ev(`document.querySelector('#setControlScheme button[data-scheme="joystickJump"]').click()`);
  await sleep(150);
  await clickEl("#btnSettingsBack");
  await sleep(250);
  const backState = await ev(`(()=>{const S=window.__SALTO__;return {kills:S.player.kills,time:S.state.timeLeft,scheme:S.settings.controlScheme,pauseVisible:!document.getElementById('pause').classList.contains('hidden')};})()`);
  check("voltar mantém placar/tempo e troca de controle aplicada",
    backState.kills === pauseState.kills && Math.abs(backState.time - pauseState.time) < 0.05 &&
    backState.scheme === "joystickJump" && backState.pauseVisible, JSON.stringify(backState));
  await ev(`window.__SALTO__.setControlScheme('arrows')`);
  await clickEl("#btnResume");
  check("continuar retoma a partida", await ev(`window.__SALTO__.state.mode === 'playing'`));

  // fim por tempo (5 min) e empate claro
  await ev(`(()=>{const S=window.__SALTO__;S.player.kills=6;S.state.fighters[1].kills=4;S.state.timeLeft=0.15;})()`);
  await sleep(600);
  check("fim ao zerar o tempo, maior placar vence",
    await ev(`window.__SALTO__.state.mode === 'ended' && document.getElementById('endTitle').textContent.includes('Vitória')`));
  await ev(`(()=>{const S=window.__SALTO__;S.startGame();S.player.kills=7;S.state.fighters[1].kills=7;S.endMatch();})()`);
  await sleep(350);
  check("empate mostrado na tela de fim",
    await ev(`document.getElementById('endTitle').textContent.includes('Empate')`),
    await ev(`document.getElementById('endSub').textContent`));
  await shot("end.png");

  // --- mobile landscape: multitouch direção + atirar, cards sem sobrepor botões ---
  await rpc("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await rpc("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await ev(`(()=>{const S=window.__SALTO__;S.startGame();
    S.WEAPON_ORDER.forEach(id=>S.giveWeapon(S.player,id));
    S.selectWeapon(S.player,'rifle');S.updateCards(true);
    S.player.x=850;S.player.y=1548;S.player.vx=0;S.player.vy=0;S.player.hp=100;S.player.shield=25;S.player.aim=0;S.player.facing=1;S.player.portalCd=99;
    const b=S.state.fighters[1];b.x=1180;b.y=1548;b.hp=100;b.shield=25;b.alive=true;b.portalCd=99;
    S.state.fighters.slice(2).forEach((f,i)=>{f.x=2600+i*90;f.y=850;f.portalCd=99;});
    S.state.cam.x=1000;S.state.cam.y=1400;
  })()`);
  await sleep(500);
  const overlap = await ev(`(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();
    const cards=r('#weaponCards');
    const hit=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    return {cards:{x:cards.x,w:cards.width},count:document.querySelectorAll('.wcard').length,
      overlaps:['#btnLeft','#btnRight','#btnJump','#btnReload','#aimJoystick'].filter(s=>hit(cards,r(s))),
      touchUI:!document.getElementById('touchUI').classList.contains('hidden')};})()`);
  check("mobile: inventário cheio (12 cards) sem cobrir os botões",
    overlap.count === 12 && overlap.overlaps.length === 0 && overlap.touchUI, JSON.stringify(overlap));

  const centers = await ev(`(()=>{const c=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}};
    return {right:c('#btnRight'),jump:c('#btnJump'),aim:c('#aimJoystick')};})()`);
  const mx0 = await ev(`window.__SALTO__.player.x`);
  const mmag0 = await ev(`window.__SALTO__.player.inv.rifle.mag`);
  // dedo 1 corre, dedo 2 empurra o joystick de mira p/ direita, dedo 3 pula
  await rpc("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [
    { x: centers.right.x, y: centers.right.y, id: 1 },
    { x: centers.aim.x, y: centers.aim.y, id: 2 },
  ] });
  await rpc("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [
    { x: centers.right.x, y: centers.right.y, id: 1 },
    { x: centers.aim.x + 52, y: centers.aim.y - 14, id: 2 },
  ] });
  await sleep(350);
  await rpc("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [
    { x: centers.right.x, y: centers.right.y, id: 1 },
    { x: centers.aim.x + 52, y: centers.aim.y - 14, id: 2 },
    { x: centers.jump.x, y: centers.jump.y, id: 3 },
  ] });
  await sleep(950);
  const multi = await ev(`(()=>{const S=window.__SALTO__;return {x:S.player.x,mag:S.player.inv.rifle.mag,
    aim:S.player.aim,jumps:S.player.jumps,mode:S.state.mode};})()`);
  await shot("gameplay-mobile.png");
  await rpc("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(200);
  check("multitouch: correr + joystick de mira atirando + pular ao mesmo tempo",
    multi.mode === "playing" && multi.x > mx0 + 40 && multi.mag < mmag0,
    `x ${Math.round(mx0)}->${Math.round(multi.x)} mag ${mmag0}->${multi.mag} aim=${multi.aim.toFixed(2)} jumps=${multi.jumps}`);
  // esquemas de controle no mobile + screenshot do joystick
  await ev(`window.__SALTO__.setControlScheme('joystick')`);
  await sleep(300);
  check("só joystick: joystick visível, sem PULAR/setas",
    await ev(`document.getElementById('joystick').style.display === 'flex' && document.getElementById('btnJump').style.display === 'none' && document.getElementById('btnLeft').style.display === 'none'`));
  await shot("controls-joystick.png");
  await ev(`window.__SALTO__.setControlScheme('arrows')`);
  await sleep(200);

  // toque no card troca de arma (mobile)
  const cardCenter = await ev(`(()=>{const el=document.querySelector(".wcard[data-weapon='plasma']");
    el.scrollIntoView({inline:'center',block:'nearest'});
    const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await sleep(200);
  await rpc("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cardCenter.x, y: cardCenter.y, id: 3 }] });
  await sleep(120);
  await rpc("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
  check("toque no card troca de arma (mobile)", await ev(`window.__SALTO__.player.weapon === 'plasma'`),
    await ev(`window.__SALTO__.player.weapon`));

  // screenshot de gameplay de cada mapa
  for (const mapId of ["aurora", "hangar", "neon", "gruta"]) {
    await ev(`(()=>{const S=window.__SALTO__;S.startGame('${mapId}');
      ['rifle','energy','plasma'].forEach(id=>S.giveWeapon(S.player,id));
      S.selectWeapon(S.player,'rifle');S.updateCards(true);
      S.player.x=1500;S.player.y=1108;S.player.vx=0;S.player.vy=0;S.player.hp=88;S.player.shield=64;
      S.player.alive=true;S.player.portalCd=99;S.player.aim=-0.35;S.player.facing=1;
      const pos=[[1880,1108],[1240,906],[2140,906],[1700,698],[1080,1358]];
      S.state.fighters.slice(1).forEach((f,i)=>{f.x=pos[i][0];f.y=pos[i][1];f.hp=100;f.shield=40;f.alive=true;f.portalCd=99;});
      S.state.cam.x=1700;S.state.cam.y=980;})()`);
    await sleep(650);
    await shot("map-" + mapId + ".png");
    check("mapa " + mapId + " renderiza em partida", await ev(`window.__SALTO__.currentMap.id === '${mapId}' && window.__SALTO__.state.mode === 'playing'`));
  }

  check("sem erros de console", consoleErrors.length === 0, consoleErrors.join(" | ") || "nenhum");
} catch (e) {
  check("execução do teste", false, e.message);
} finally {
  try { ws && ws.close(); } catch {}
  chrome.kill(); server.kill();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} testes passaram`);
  process.exit(failed.length ? 1 : 0);
}

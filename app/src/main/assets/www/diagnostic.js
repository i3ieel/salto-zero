/* SALTO ZERO — diagnóstico privado.5 (overhead mínimo, opcional e discreto)
 *
 * O que faz: registra tempos de frame/sistemas em ring buffers pré-alocados
 * (typed arrays, ~60 s a 120 Hz), travamentos >25/>50 ms com contexto,
 * e erros. Exporta JSON ou
 * texto legível SOMENTE quando o jogador toca em exportar/compartilhar.
 * Nada é enviado automaticamente. Não coleta conta, save, localização,
 * IP, identificadores do aparelho nem dados pessoais.
 *
 * Integração (o jogo chama; tudo é opcional e barato por frame):
 *   SaltoDiag.init({ appVersion: '0.9.6-beta.2' });
 *   SaltoDiag.setContext({ map:'Aurora', mode:'mata-mata', inMatch:true,
 *     quality:'quality', renderer:'canvas', zoom:1.0,
 *     resolution:'2322x1069', canvasWidth:2322, canvasHeight:1069 });
 *   // no loop:
 *   SaltoDiag.frameStart(ts);
 *   SaltoDiag.begin('update'); ...update...; SaltoDiag.end('update');
 *   SaltoDiag.begin('render'); ...render...; SaltoDiag.end('render');
 *   SaltoDiag.frameEnd({ entities: n, bullets: n, particles: n,
 *     drawCalls: n, uploads: n, uploadKB: n });
 *   // ou: SaltoDiag.markSystem('bots', ms);
 * Ponte Android opcional (wrapper): SaltoZeroAndroid.diagnosticInfo()
 *   -> string JSON; saveDiagnostic(nome, conteudo, mime);
 *   shareDiagnostic(nome, conteudo, mime). Sem ponte: download/clipboard/
 *   navigator.share.
 */
(function (global) {
  'use strict';
  if (global.SaltoDiag && global.SaltoDiag.__saltoDiag) return;

  var CAP = 7200;              // frames no ring (~60 s a 120 Hz, ~120 s a 60 Hz)
  var MAX_EVENTS = 120;        // travamentos guardados (contadores são totais)
  var MAX_ERRORS = 50;
  var MAX_SYSTEMS = 24;
  var MAX_METRIC_KEYS = 32;
  var WINDOW = 90;             // frames antes/depois num travamento forte
  var LS_ENABLED = 'saltoDiag.enabled';

  var doc = global.document || null;
  var nav = global.navigator || {};
  var perf = global.performance || null;

  function now() { return perf && perf.now ? perf.now() : Date.now(); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function r1(v) { return isNum(v) ? Math.round(v * 10) / 10 : null; }
  function r2(v) { return isNum(v) ? Math.round(v * 100) / 100 : null; }
  function clampStr(s, max) {
    s = String(s == null ? '' : s);
    return s.length > max ? s.slice(0, max) + '…' : s;
  }
  // Remove o que nunca deve sair num diagnóstico (e-mail, tokens longos).
  function sanitizeText(s, max) {
    s = clampStr(s, max || 500);
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail removido]');
    s = s.replace(/\b(?:token|senha|password|secret|authorization)\s*[:=]\s*\S+/gi, '$1=[removido]');
    s = s.replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[valor longo removido]');
    return s;
  }
  var SENSITIVE_KEY = /(e-?mail|account|conta|userid|user_?id|playername|nickname|password|senha|token|secret|auth|save|location|latitude|longitude|\blat\b|\blng\b|address|endereco|phone|telefone|imei|serial|android_?id|device_?id|\bip\b|cpf)/i;
  function scalar(v) {
    if (v == null) return null;
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? v : null;
    if (t === 'boolean') return v;
    if (t === 'string') return sanitizeText(v, 120);
    return undefined; // objetos/arrays não entram no contexto
  }
  function sanitizeObject(obj, depth) {
    var out = {}, n = 0, k, v, i;
    if (!obj || typeof obj !== 'object' || depth > 3) return out;
    for (k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (SENSITIVE_KEY.test(k) || n >= 60) continue;
      v = obj[k];
      if (Array.isArray(v)) {
        var arr = [];
        for (i = 0; i < v.length && i < 20; i++) {
          var s = scalar(v[i]);
          if (s !== undefined) arr.push(s);
        }
        out[k] = arr; n++;
      } else if (v && typeof v === 'object') {
        out[k] = sanitizeObject(v, depth + 1); n++;
      } else {
        var sv = scalar(v);
        if (sv !== undefined) { out[k] = sv; n++; }
      }
    }
    return out;
  }
  function storageGet(key) {
    try { return global.localStorage ? global.localStorage.getItem(key) : null; }
    catch (e) { return null; }
  }
  function storageSet(key, val) {
    try { if (global.localStorage) global.localStorage.setItem(key, val); } catch (e) {}
  }

  /* ---------------- estado (pré-alocado) ---------------- */
  var bufT = new Float64Array(CAP);       // ms relativos ao início da sessão
  var bufDt = new Float32Array(CAP);      // intervalo entre frames
  var bufWork = new Float32Array(CAP);    // CPU frameStart->frameEnd
  var bufUpdate = new Float32Array(CAP);
  var bufRender = new Float32Array(CAP);
  var bufTopSysMs = new Float32Array(CAP);
  var bufTopSysIdx = new Int16Array(CAP);
  var bufEntities = new Float32Array(CAP);
  var bufBullets = new Float32Array(CAP);
  var bufParticles = new Float32Array(CAP);
  var bufDraws = new Float32Array(CAP);
  var bufUploads = new Float32Array(CAP);
  bufTopSysIdx.fill(-1);

  var state = {
    initialized: false,
    enabled: storageGet(LS_ENABLED) !== '0',
    options: {},
    sessionStartWall: Date.now(),
    sessionStartPerf: now(),
    frames: 0, gaps: 0, hiddenCount: 0, contextLost: 0, contextRestored: 0,
    stutters25: 0, stutters50: 0,
    lastFrameStart: 0, frameStartTs: 0, pendingDt: 0, inFrame: false,
    curUpdate: 0, curRender: 0, curTopMs: 0, curTopIdx: -1,
    emaDt: 0, lastDt: 0, lastWork: 0,
    context: {}, contextChanges: [], lastChangeAt: {},
    systems: {}, systemNames: [], curSystems: {}, beginAt: {},
    metrics: {}, metricKeyCount: 0, lastMetrics: {},
    events: [], errors: [], pendingCaptures: [],
    longTasks: { count: 0, totalMs: 0, maxMs: 0 },
    deviceExtra: {}, gpu: null, battery: null, uaHighEntropy: null,
    lastAutoCaptureAt: -1e9
  };

  function relMs() { return now() - state.sessionStartPerf; }
  function copyContext() {
    var out = {}, k;
    for (k in state.context) out[k] = state.context[k];
    return out;
  }

  /* ---------------- aparelho / tela / GPU / ponte Android ---------------- */
  function parseUserAgent(ua) {
    var out = { userAgent: sanitizeText(ua || '', 300) };
    var m;
    if ((m = /Android\s+([\d.]+)/.exec(ua))) out.androidVersion = m[1];
    if ((m = /;\s*([^;)]+?)\s+Build\//.exec(ua))) out.modelFromUserAgent = clampStr(m[1].trim(), 80);
    if ((m = /Chrome\/([\d.]+)/.exec(ua))) out.chromeVersion = m[1];
    out.webView = /;\s*wv\)/.test(ua) || /\bwv\b/.test(ua);
    return out;
  }
  function collectDevice() {
    var d = parseUserAgent(nav.userAgent || '');
    d.platform = nav.platform || null;
    d.hardwareConcurrency = nav.hardwareConcurrency || null;
    d.deviceMemoryGB = nav.deviceMemory || null; // aproximado (navegador)
    d.maxTouchPoints = nav.maxTouchPoints || 0;
    if (state.uaHighEntropy) d.userAgentData = state.uaHighEntropy;
    if (state.battery) d.battery = state.battery;
    var scr = global.screen || {};
    d.screen = {
      width: scr.width || null, height: scr.height || null,
      availWidth: scr.availWidth || null, availHeight: scr.availHeight || null,
      colorDepth: scr.colorDepth || null,
      refreshRateHz: isNum(scr.refreshRate) ? scr.refreshRate : null,
      orientation: (scr.orientation && scr.orientation.type) || null,
      orientationAngle: (scr.orientation && isNum(scr.orientation.angle)) ? scr.orientation.angle : null
    };
    d.viewport = {
      innerWidth: global.innerWidth || null, innerHeight: global.innerHeight || null,
      devicePixelRatio: global.devicePixelRatio || null,
      visualWidth: (global.visualViewport && Math.round(global.visualViewport.width)) || null,
      visualHeight: (global.visualViewport && Math.round(global.visualViewport.height)) || null
    };
    return d;
  }
  function collectGPU() {
    if (state.gpu) return state.gpu;
    var out = { available: false };
    try {
      if (!doc || !doc.createElement) return out;
      var canvas = doc.createElement('canvas');
      var gl = canvas.getContext('webgl2') || canvas.getContext('webgl') ||
               canvas.getContext('experimental-webgl');
      if (!gl) { state.gpu = out; return out; }
      out.available = true;
      out.version = gl.getParameter(gl.VERSION);
      out.shadingLanguageVersion = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        out.vendor = sanitizeText(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL), 120);
        out.renderer = sanitizeText(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), 160);
      } else {
        out.vendor = sanitizeText(gl.getParameter(gl.VENDOR), 120);
        out.renderer = sanitizeText(gl.getParameter(gl.RENDERER), 160);
      }
      out.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      out.maxRenderbufferSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext(); // libera o contexto temporário
    } catch (e) { out.error = sanitizeText(e && e.message, 160); }
    state.gpu = out;
    return out;
  }
  function androidBridge() {
    try { return global.SaltoZeroAndroid || null; } catch (e) { return null; }
  }
  function collectAndroid() {
    var bridge = androidBridge();
    if (!bridge || typeof bridge.diagnosticInfo !== 'function') return null;
    try {
      var raw = bridge.diagnosticInfo();
      var parsed = (typeof raw === 'string') ? JSON.parse(raw) : raw;
      return sanitizeObject(parsed, 0);
    } catch (e) {
      return { error: 'diagnosticInfo falhou: ' + sanitizeText(e && e.message, 160) };
    }
  }
  function collectMemory() {
    var out = {};
    try {
      if (perf && perf.memory) {
        out.jsHeapUsedMB = r1(perf.memory.usedJSHeapSize / 1048576);
        out.jsHeapTotalMB = r1(perf.memory.totalJSHeapSize / 1048576);
        out.jsHeapLimitMB = r1(perf.memory.jsHeapSizeLimit / 1048576);
      }
    } catch (e) {}
    if (nav.deviceMemory) out.deviceMemoryGBApprox = nav.deviceMemory;
    return out;
  }
  function collectAsyncDeviceHints() {
    try {
      if (nav.userAgentData && nav.userAgentData.getHighEntropyValues) {
        nav.userAgentData.getHighEntropyValues(
          ['platform', 'platformVersion', 'model', 'architecture', 'bitness', 'mobile']
        ).then(function (v) { state.uaHighEntropy = sanitizeObject(v, 0); }, function () {});
      }
    } catch (e) {}
    try {
      if (nav.getBattery) {
        nav.getBattery().then(function (b) {
          function upd() {
            state.battery = { levelPercent: Math.round(b.level * 100), charging: !!b.charging };
          }
          upd();
          if (b.addEventListener) {
            b.addEventListener('levelchange', upd);
            b.addEventListener('chargingchange', upd);
          }
        }, function () {});
      }
    } catch (e) {}
  }

  /* ---------------- contexto (mapa/modo/qualidade/...) ---------------- */
  var WATCH_KEYS = { map: 1, mapId: 1, mode: 1, modeId: 1, quality: 1,
    renderer: 1, screen: 1, state: 1, inMatch: 1, playing: 1, inGame: 1 };
  function setContext(partial) {
    if (!partial || typeof partial !== 'object') return;
    var k, v, count = 0;
    for (k in state.context) count++;
    for (k in partial) {
      if (!Object.prototype.hasOwnProperty.call(partial, k)) continue;
      if (SENSITIVE_KEY.test(k)) continue;      // nunca conta/save/localização
      v = scalar(partial[k]);
      if (v === undefined) continue;
      if (!(k in state.context) && count >= 40) continue;
      var prev = state.context[k];
      if (prev === v) continue;
      state.context[k] = v;
      if (WATCH_KEYS[k] && prev !== undefined) {
        var t = relMs();
        if (t - (state.lastChangeAt[k] || -1e9) > 500) {
          state.lastChangeAt[k] = t;
          state.contextChanges.push({ atMs: Math.round(t), key: k, from: prev, to: v });
          if (state.contextChanges.length > 100) state.contextChanges.shift();
        }
      }
    }
  }

  /* ---------------- sistemas e métricas escalares ---------------- */
  function systemIndex(name) {
    var s = state.systems[name];
    if (s) return s.index;
    if (state.systemNames.length >= MAX_SYSTEMS) return -1;
    var idx = state.systemNames.length;
    state.systemNames.push(name);
    state.systems[name] = { index: idx, count: 0, sum: 0, max: 0, last: 0 };
    state.curSystems[name] = 0;
    return idx;
  }
  function markSystem(name, ms) {
    if (!state.enabled || !isNum(ms) || ms < 0) return;
    name = clampStr(name, 40);
    var idx = systemIndex(name);
    if (idx < 0) return;
    var s = state.systems[name];
    s.count++; s.sum += ms; s.last = ms;
    if (ms > s.max) s.max = ms;
    state.curSystems[name] += ms;
    if (name === 'update') state.curUpdate += ms;
    else if (name === 'render') state.curRender += ms;
    if (state.curSystems[name] > state.curTopMs) {
      state.curTopMs = state.curSystems[name];
      state.curTopIdx = idx;
    }
  }
  function beginSystem(name) {
    if (!state.enabled) return;
    state.beginAt[clampStr(name, 40)] = now();
  }
  function endSystem(name) {
    if (!state.enabled) return;
    name = clampStr(name, 40);
    var t0 = state.beginAt[name];
    if (t0 != null) { markSystem(name, now() - t0); state.beginAt[name] = null; }
  }
  function aggregateMetric(name, value) {
    var m = state.metrics[name];
    if (!m) {
      if (state.metricKeyCount >= MAX_METRIC_KEYS) return;
      m = state.metrics[name] = { count: 0, sum: 0, max: -Infinity, min: Infinity, last: 0 };
      state.metricKeyCount++;
    }
    m.count++; m.sum += value; m.last = value;
    if (value > m.max) m.max = value;
    if (value < m.min) m.min = value;
    state.lastMetrics[name] = value;
  }

  /* ---------------- janelas antes/depois ---------------- */
  function windowBefore(n) {
    var dt = [], work = [], valid = Math.min(state.frames, CAP);
    var take = Math.min(n, valid), i, idx;
    for (i = take; i >= 1; i--) {
      idx = (state.frames - i) % CAP; if (idx < 0) idx += CAP;
      dt.push(r1(bufDt[idx])); work.push(r1(bufWork[idx]));
    }
    return { dtMs: dt, workMs: work };
  }
  function startCapture(record, tRel) {
    var before = windowBefore(WINDOW);
    record.window = {
      beforeDtMs: before.dtMs, beforeWorkMs: before.workMs,
      afterDtMs: [], afterWorkMs: []
    };
    state.pendingCaptures.push({ record: record, until: tRel + 4000 });
  }
  function feedCaptures(dt, work, tRel) {
    if (!state.pendingCaptures.length) return;
    for (var i = state.pendingCaptures.length - 1; i >= 0; i--) {
      var c = state.pendingCaptures[i], w = c.record.window;
      if (w.afterDtMs.length < WINDOW) {
        w.afterDtMs.push(r1(dt)); w.afterWorkMs.push(r1(work));
      }
      if (w.afterDtMs.length >= WINDOW || tRel > c.until) {
        state.pendingCaptures.splice(i, 1);
      }
    }
  }
  function snapshotMetrics() {
    var out = {}, k;
    for (k in state.lastMetrics) out[k] = r2(state.lastMetrics[k]);
    var sys = {};
    for (k in state.curSystems) if (state.curSystems[k] > 0) sys[k] = r2(state.curSystems[k]);
    out.__systemsMs = sys;
    return out;
  }

  /* ---------------- loop de frame (caminho quente) ---------------- */
  function frameStart(ts) {
    if (!state.enabled) return;
    var t = isNum(ts) ? ts : now();
    state.pendingDt = state.lastFrameStart ? (t - state.lastFrameStart) : 0;
    state.lastFrameStart = t;
    state.frameStartTs = t;
    state.inFrame = true;
    state.curUpdate = 0; state.curRender = 0;
    state.curTopMs = 0; state.curTopIdx = -1;
    for (var k in state.curSystems) state.curSystems[k] = 0;
  }
  function frameEnd(metrics, ts) {
    if (!state.enabled) return;
    var tEnd = isNum(ts) ? ts : now();
    var dt = state.pendingDt;
    var work = state.inFrame ? Math.max(0, tEnd - state.frameStartTs) : 0;
    var entities = NaN, bullets = NaN, particles = NaN, draws = NaN, uploads = NaN;
    if (metrics && typeof metrics === 'object') {
      for (var k in metrics) {
        if (!Object.prototype.hasOwnProperty.call(metrics, k)) continue;
        var v = metrics[k];
        if (!isNum(v)) continue;
        switch (k) {
          case 'dt': case 'frameMs': case 'dtMs': if (v > 0) dt = v; break;
          case 'workMs': case 'cpuMs': work = v; break;
          case 'update': case 'updateMs': state.curUpdate = v; aggregateMetric('updateMs', v); break;
          case 'render': case 'renderMs': state.curRender = v; aggregateMetric('renderMs', v); break;
          case 'entities': case 'entityCount': entities = v; aggregateMetric('entities', v); break;
          case 'bullets': case 'shots': case 'projectiles': bullets = v; aggregateMetric('bullets', v); break;
          case 'particles': case 'particleCount': particles = v; aggregateMetric('particles', v); break;
          case 'drawCalls': case 'draws': draws = v; aggregateMetric('drawCalls', v); break;
          case 'uploads': case 'uploadCount': uploads = v; aggregateMetric('uploads', v); break;
          case 'uploadKB': aggregateMetric('uploadKB', v); break;
          case 'uploadBytes': aggregateMetric('uploadKB', v / 1024); break;
          default:
            if (!SENSITIVE_KEY.test(k)) aggregateMetric(clampStr(k, 40), v);
        }
      }
    }
    var tRel = relMs();
    var i = state.frames % CAP;
    bufT[i] = tRel; bufDt[i] = dt; bufWork[i] = work;
    bufUpdate[i] = state.curUpdate; bufRender[i] = state.curRender;
    bufTopSysMs[i] = state.curTopMs; bufTopSysIdx[i] = state.curTopIdx;
    bufEntities[i] = entities; bufBullets[i] = bullets;
    bufParticles[i] = particles; bufDraws[i] = draws; bufUploads[i] = uploads;
    state.frames++;
    state.inFrame = false;
    state.lastDt = dt; state.lastWork = work;
    if (dt > 0 && dt < 250) {
      state.emaDt = state.emaDt ? state.emaDt * 0.95 + dt * 0.05 : dt;
    }
    feedCaptures(dt, work, tRel);
    if (dt > 1000) { state.gaps++; return; } // pausa/aba oculta: não é travamento
    if (dt > 25) {
      state.stutters25++;
      if (dt > 50) state.stutters50++;
      var ev = {
        atMs: Math.round(tRel), at: new Date().toISOString(),
        frameMs: r1(dt), workMs: r1(work),
        updateMs: r1(state.curUpdate), renderMs: r1(state.curRender),
        topSystem: state.curTopIdx >= 0 ? state.systemNames[state.curTopIdx] : null,
        topSystemMs: r1(state.curTopMs),
        context: copyContext(), metrics: snapshotMetrics()
      };
      state.events.push(ev);
      if (state.events.length > MAX_EVENTS) state.events.shift();
      // Janela completa só em travamento forte (ou espaçado), p/ não pesar
      // justamente quando o jogo já está travando.
      if (dt > 50 && tRel - state.lastAutoCaptureAt > 2000) {
        state.lastAutoCaptureAt = tRel;
        startCapture(ev, tRel);
      }
    }
  }

  /* ---------------- erros / crashes / longtask ---------------- */
  function recordError(err, info) {
    var rec = {
      atMs: Math.round(relMs()), at: new Date().toISOString(),
      type: (info && info.type) || 'error',
      message: sanitizeText((err && err.message) || err || 'erro desconhecido', 500),
      context: copyContext()
    };
    if (err && err.stack) rec.stack = sanitizeText(err.stack, 2000);
    if (info && info.source) rec.source = sanitizeText(info.source, 200);
    if (info && isNum(info.line)) rec.line = info.line;
    if (info && isNum(info.column)) rec.column = info.column;
    state.errors.push(rec);
    if (state.errors.length > MAX_ERRORS) state.errors.shift();
    return rec;
  }
  function installErrorCapture() {
    if (!global.addEventListener) return;
    global.addEventListener('error', function (e) {
      recordError(e.error || e.message, {
        type: 'window.onerror', source: e.filename, line: e.lineno, column: e.colno
      });
    });
    global.addEventListener('unhandledrejection', function (e) {
      recordError(e.reason, { type: 'unhandledrejection' });
    });
    if (doc && doc.addEventListener) {
      doc.addEventListener('webglcontextlost', function (e) {
        state.contextLost++;
        recordError('WebGL context lost', { type: 'webglcontextlost',
          source: (e.target && e.target.id) || 'canvas' });
      }, true);
      doc.addEventListener('webglcontextrestored', function () {
        state.contextRestored++;
        recordError('WebGL context restored', { type: 'webglcontextrestored' });
      }, true);
      doc.addEventListener('visibilitychange', function () {
        if (doc.hidden) state.hiddenCount++;
      });
    }
    try {
      if (global.PerformanceObserver) {
        var po = new PerformanceObserver(function (list) {
          var entries = list.getEntries();
          for (var i = 0; i < entries.length; i++) {
            state.longTasks.count++;
            state.longTasks.totalMs += entries[i].duration;
            if (entries[i].duration > state.longTasks.maxMs) {
              state.longTasks.maxMs = entries[i].duration;
            }
          }
        });
        po.observe({ entryTypes: ['longtask'] });
      }
    } catch (e) { /* longtask nem sempre existe no WebView */ }
  }

  /* ---------------- estatísticas (só na exportação) ---------------- */
  function seriesStats(buf, filter) {
    var valid = Math.min(state.frames, CAP), vals = [], i, idx, v;
    for (i = 0; i < valid; i++) {
      idx = (state.frames - valid + i) % CAP;
      v = buf[idx];
      if (!isNum(v)) continue;
      if (filter && !filter(v)) continue;
      vals.push(v);
    }
    if (!vals.length) return null;
    vals.sort(function (a, b) { return a - b; });
    var sum = 0;
    for (i = 0; i < vals.length; i++) sum += vals[i];
    function pct(p) {
      var pos = Math.min(vals.length - 1, Math.max(0, Math.ceil(p / 100 * vals.length) - 1));
      return r2(vals[pos]);
    }
    return {
      count: vals.length, mean: r2(sum / vals.length),
      p50: pct(50), p95: pct(95), p99: pct(99),
      max: r2(vals[vals.length - 1])
    };
  }
  function worstFrames(n) {
    var valid = Math.min(state.frames, CAP), out = [], i, idx;
    for (i = 0; i < valid; i++) {
      idx = (state.frames - valid + i) % CAP;
      if (bufDt[idx] > 0 && bufDt[idx] <= 1000) {
        out.push({
          atMs: Math.round(bufT[idx]), frameMs: r1(bufDt[idx]),
          workMs: r1(bufWork[idx]), updateMs: r1(bufUpdate[idx]),
          renderMs: r1(bufRender[idx]),
          topSystem: bufTopSysIdx[idx] >= 0 ? state.systemNames[bufTopSysIdx[idx]] : null,
          entities: isNum(bufEntities[idx]) ? bufEntities[idx] : null,
          bullets: isNum(bufBullets[idx]) ? bufBullets[idx] : null,
          particles: isNum(bufParticles[idx]) ? bufParticles[idx] : null,
          drawCalls: isNum(bufDraws[idx]) ? bufDraws[idx] : null,
          uploads: isNum(bufUploads[idx]) ? bufUploads[idx] : null
        });
      }
    }
    out.sort(function (a, b) { return b.frameMs - a.frameMs; });
    return out.slice(0, n || 10);
  }
  function estimateRefreshHz(p50) {
    if (!p50) return null;
    var hz = 1000 / p50, common = [60, 90, 120, 144, 165, 240], i;
    for (i = 0; i < common.length; i++) {
      if (Math.abs(hz - common[i]) / common[i] < 0.08) return common[i];
    }
    return Math.round(hz);
  }
  function buildReport() {
    var frameMs = seriesStats(bufDt, function (v) { return v > 0 && v <= 1000; });
    var device = collectDevice();
    var android = collectAndroid();
    var refresh = (device.screen && device.screen.refreshRateHz) ||
      (android && (android.refreshRateHz || android.displayRefreshRateHz)) ||
      estimateRefreshHz(frameMs && frameMs.p50);
    var systems = {}, k, s;
    for (k in state.systems) {
      s = state.systems[k];
      systems[k] = {
        count: s.count, meanMs: s.count ? r2(s.sum / s.count) : null,
        maxMs: r2(s.max), lastMs: r2(s.last), totalMs: r1(s.sum)
      };
    }
    var metrics = {}, m;
    for (k in state.metrics) {
      m = state.metrics[k];
      metrics[k] = {
        count: m.count, mean: r2(m.sum / m.count),
        min: r2(m.min), max: r2(m.max), last: r2(m.last)
      };
    }
    var thermal = null;
    if (android) {
      thermal = {};
      ['thermalStatus', 'thermalHeadroom', 'batteryTemperatureC',
       'cpuTemperatureC', 'skinTemperatureC'].forEach(function (key) {
        if (android[key] != null) thermal[key] = android[key];
      });
      if (!Object.keys(thermal).length) thermal = null;
    }
    return {
      schema: 'salto-zero-diagnostic', version: 1,
      generatedAt: new Date().toISOString(),
      privacy: 'Sem conta, save, localização, IP ou identificadores. ' +
        'Gerado localmente; nada foi enviado automaticamente.',
      app: {
        title: doc ? sanitizeText(doc.title, 120) : null,
        version: state.options.appVersion || state.context.appVersion || null,
        build: state.options.build || state.context.build || null
      },
      session: {
        startedAt: new Date(state.sessionStartWall).toISOString(),
        durationMs: Math.round(relMs()),
        framesRecorded: state.frames,
        enabled: state.enabled,
        ringCapacityFrames: CAP,
        pausesOver1s: state.gaps,
        timesHidden: state.hiddenCount,
        webglContextLost: state.contextLost,
        webglContextRestored: state.contextRestored
      },
      device: device,
      displayRefreshHz: refresh,
      displayRefreshSource: (device.screen && device.screen.refreshRateHz) ? 'screen' :
        (android && (android.refreshRateHz || android.displayRefreshRateHz)) ? 'android-bridge' :
        'estimado pelo p50 dos frames',
      gpu: collectGPU(),
      android: android,
      thermal: thermal, // null = WebView não expõe; requer ponte Android
      memory: collectMemory(),
      context: copyContext(),
      contextChanges: state.contextChanges.slice(),
      performance: {
        frameMs: frameMs,
        fps: frameMs ? {
          average: r1(1000 / frameMs.mean),
          median: r1(1000 / frameMs.p50),
          low1Percent: r1(1000 / frameMs.p99),
          worstFrame: r1(1000 / frameMs.max)
        } : null,
        workMs: seriesStats(bufWork, function (v) { return v >= 0; }),
        updateMs: seriesStats(bufUpdate, function (v) { return v > 0; }),
        renderMs: seriesStats(bufRender, function (v) { return v > 0; }),
        systems: systems,
        metrics: metrics,
        worstFrames: worstFrames(10),
        stutters: {
          over25ms: state.stutters25, over50ms: state.stutters50,
          events: state.events.slice()
        },
        longTasks: {
          count: state.longTasks.count,
          totalMs: r1(state.longTasks.totalMs), maxMs: r1(state.longTasks.maxMs)
        }
      },
      errors: state.errors.slice()
    };
  }
  function exportJSON() { return JSON.stringify(buildReport(), null, 2); }

  function fmt(v, suffix) { return v == null ? '—' : v + (suffix || ''); }
  function exportText() {
    var r = buildReport(), p = r.performance, L = [], k;
    L.push('SALTO ZERO — diagnóstico');
    L.push('Gerado: ' + r.generatedAt + ' | App: ' + fmt(r.app.version) +
      (r.app.build ? ' (' + r.app.build + ')' : ''));
    L.push(r.privacy);
    L.push('');
    L.push('== Aparelho ==');
    L.push('Android: ' + fmt(r.device.androidVersion) +
      ' | Modelo (UA): ' + fmt(r.device.modelFromUserAgent) +
      ' | WebView: ' + (r.device.webView ? 'sim' : 'não detectado') +
      (r.device.chromeVersion ? ' | Chrome/WebView ' + r.device.chromeVersion : ''));
    if (r.device.userAgentData) L.push('UA-CH: ' + JSON.stringify(r.device.userAgentData));
    if (r.android) L.push('Ponte Android: ' + JSON.stringify(r.android));
    L.push('GPU: ' + fmt(r.gpu.renderer) + (r.gpu.vendor ? ' (' + r.gpu.vendor + ')' : '') +
      ' | ' + fmt(r.gpu.version));
    L.push('Tela: ' + fmt(r.device.screen.width) + 'x' + fmt(r.device.screen.height) +
      ' | viewport ' + fmt(r.device.viewport.innerWidth) + 'x' +
      fmt(r.device.viewport.innerHeight) + ' | DPR ' +
      fmt(r.device.viewport.devicePixelRatio) + ' | refresh ~' +
      fmt(r.displayRefreshHz, ' Hz') + ' (' + r.displayRefreshSource + ')');
    L.push('CPU (núcleos): ' + fmt(r.device.hardwareConcurrency) +
      ' | RAM aprox.: ' + fmt(r.device.deviceMemoryGB, ' GB') +
      ' | JS heap: ' + fmt(r.memory.jsHeapUsedMB, ' MB') + ' / ' +
      fmt(r.memory.jsHeapLimitMB, ' MB'));
    L.push('Aquecimento: ' + (r.thermal ? JSON.stringify(r.thermal) :
      'indisponível no WebView (requer ponte Android)'));
    if (r.device.battery) {
      L.push('Bateria: ' + r.device.battery.levelPercent + '%' +
        (r.device.battery.charging ? ' (carregando)' : ''));
    }
    L.push('');
    L.push('== Contexto ==');
    L.push(JSON.stringify(r.context));
    if (r.contextChanges.length) {
      L.push('Mudanças: ' + r.contextChanges.map(function (c) {
        return c.key + ' ' + c.from + '→' + c.to + ' @' + Math.round(c.atMs / 1000) + 's';
      }).join('; '));
    }
    L.push('');
    L.push('== Desempenho (' + Math.round(r.session.durationMs / 1000) + 's, ' +
      r.session.framesRecorded + ' frames) ==');
    if (p.frameMs) {
      L.push('Frame ms: média ' + p.frameMs.mean + ' | p50 ' + p.frameMs.p50 +
        ' | p95 ' + p.frameMs.p95 + ' | p99 ' + p.frameMs.p99 +
        ' | pior ' + p.frameMs.max);
      L.push('FPS: médio ' + p.fps.average + ' | mediano ' + p.fps.median +
        ' | 1% low ' + p.fps.low1Percent);
    } else L.push('Sem frames registrados ainda.');
    if (p.workMs) L.push('CPU/frame ms: média ' + p.workMs.mean + ' | p95 ' +
      p.workMs.p95 + ' | p99 ' + p.workMs.p99 + ' | pior ' + p.workMs.max);
    if (p.updateMs) L.push('Update ms: média ' + p.updateMs.mean + ' | p95 ' +
      p.updateMs.p95 + ' | pior ' + p.updateMs.max);
    if (p.renderMs) L.push('Render ms: média ' + p.renderMs.mean + ' | p95 ' +
      p.renderMs.p95 + ' | pior ' + p.renderMs.max);
    var sysKeys = Object.keys(p.systems);
    if (sysKeys.length) {
      L.push('Sistemas (média/pior ms): ' + sysKeys.map(function (name) {
        return name + ' ' + p.systems[name].meanMs + '/' + p.systems[name].maxMs;
      }).join(' · '));
    }
    var metKeys = Object.keys(p.metrics);
    if (metKeys.length) {
      L.push('Métricas (média/máx/último): ' + metKeys.map(function (name) {
        var mm = p.metrics[name];
        return name + ' ' + mm.mean + '/' + mm.max + '/' + mm.last;
      }).join(' · '));
    } else {
      L.push('Métricas (entidades/tiros/partículas/draw/uploads): não fornecidas pelo jogo.');
    }
    L.push('Travamentos: >25ms ' + p.stutters.over25ms + ' | >50ms ' +
      p.stutters.over50ms + ' | longtasks ' + p.longTasks.count +
      ' (pior ' + p.longTasks.maxMs + 'ms) | pausas >1s ' + r.session.pausesOver1s +
      ' | context lost ' + r.session.webglContextLost);
    if (p.worstFrames.length) {
      L.push('Piores frames: ' + p.worstFrames.map(function (w) {
        return w.frameMs + 'ms@' + Math.round(w.atMs / 1000) + 's' +
          (w.topSystem ? '(' + w.topSystem + ')' : '');
      }).join(' · '));
    }
    L.push('');
    L.push('== Travamentos recentes (' + p.stutters.events.length + ') ==');
    p.stutters.events.slice(-20).forEach(function (ev) {
      L.push('@' + Math.round(ev.atMs / 1000) + 's ' + ev.frameMs + 'ms CPU ' +
        ev.workMs + 'ms update ' + ev.updateMs + ' render ' + ev.renderMs +
        (ev.topSystem ? ' pior sistema: ' + ev.topSystem + ' ' + ev.topSystemMs + 'ms' : '') +
        ' ' + JSON.stringify(ev.context));
    });
    L.push('');
    L.push('== Erros (' + r.errors.length + ') ==');
    r.errors.forEach(function (e) {
      L.push('[' + e.type + '] @' + Math.round(e.atMs / 1000) + 's ' + e.message);
    });
    return L.join('\n');
  }

  /* ---------------- exportar / compartilhar ---------------- */
  function fileName(ext) {
    var d = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'salto-zero-diagnostico-' + d.getFullYear() + pad(d.getMonth() + 1) +
      pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) +
      pad(d.getSeconds()) + '.' + ext;
  }
  function downloadBlob(name, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = doc.createElement('a');
      a.href = url; a.download = name;
      doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      return true;
    } catch (e) { return false; }
  }
  function copyClipboard(text) {
    if (nav.clipboard && nav.clipboard.writeText) {
      return nav.clipboard.writeText(text).then(function () { return true; },
        function () { return false; });
    }
    return Promise.resolve(false);
  }
  // format: 'json' (padrão) | 'text'
  function download(format) {
    var isText = format === 'text';
    var content = isText ? exportText() : exportJSON();
    var name = fileName(isText ? 'txt' : 'json');
    var mime = isText ? 'text/plain' : 'application/json';
    var bridge = androidBridge();
    if (bridge && typeof bridge.saveDiagnostic === 'function') {
      try {
        bridge.saveDiagnostic(name, content, mime);
        toast('Diagnóstico salvo: ' + name);
        return Promise.resolve('android');
      } catch (e) { /* cai para download */ }
    }
    if (doc && downloadBlob(name, content, mime)) {
      toast('Diagnóstico exportado: ' + name);
      return Promise.resolve('download');
    }
    return copyClipboard(content).then(function (ok) {
      toast(ok ? 'Diagnóstico copiado para a área de transferência'
               : 'Não foi possível exportar neste aparelho');
      return ok ? 'clipboard' : 'failed';
    });
  }
  function share(format) {
    var isText = format === 'text';
    var content = isText ? exportText() : exportJSON();
    var name = fileName(isText ? 'txt' : 'json');
    var mime = isText ? 'text/plain' : 'application/json';
    var bridge = androidBridge();
    if (bridge && typeof bridge.shareDiagnostic === 'function') {
      try {
        bridge.shareDiagnostic(name, content, mime);
        return Promise.resolve('android');
      } catch (e) { /* cai para Web Share */ }
    }
    try {
      if (nav.share && typeof File !== 'undefined') {
        var file = new File([content], name, { type: mime });
        if (!nav.canShare || nav.canShare({ files: [file] })) {
          return nav.share({ title: 'Diagnóstico SALTO ZERO', files: [file] })
            .then(function () { return 'share-file'; },
                  function () { return download(format); });
        }
      }
      if (nav.share) {
        return nav.share({ title: 'Diagnóstico SALTO ZERO', text: exportText() })
          .then(function () { return 'share-text'; },
                function () { return download(format); });
      }
    } catch (e) { /* cai para download/clipboard */ }
    return download(format);
  }

  /* ---------------- DOM: Configurações + toast ---------------- */
  var toastEl = null, toastTimer = 0, statusEl = null;
  var settingsObserver = null;

  function toast(msg) {
    if (!doc || !doc.body) return;
    if (!toastEl) {
      toastEl = doc.createElement('div');
      toastEl.className = 'salto-diag-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      doc.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('salto-diag-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove('salto-diag-visible');
    }, 2600);
  }
  function refreshStatusLine() {
    if (!statusEl) return;
    var s = status();
    statusEl.textContent = state.enabled
      ? ('FPS ~' + fmt(s.fpsApprox) + ' · travamentos: ' +
         (s.stutters25 + s.stutters50) + ' · erros: ' + s.errors)
      : 'Desligado.';
  }
  function findSettingsRoot() {
    if (!doc) return null;
    var selectors = ['#settingsScreen', '#settings', '[id*="settings" i]',
      '.settings-card', '.settings-grid'];
    for (var i = 0; i < selectors.length; i++) {
      var el = null;
      try { el = doc.querySelector(selectors[i]); } catch (e) {}
      if (el) return el;
    }
    return null;
  }
  function makeButton(label, onClick) {
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'salto-diag-btn';
    b.textContent = label;
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      onClick();
      setTimeout(refreshStatusLine, 50);
    });
    return b;
  }
  function injectSettings() {
    if (!doc || !doc.body) return false;
    if (doc.querySelector('.salto-diag-section')) return true;
    var root = findSettingsRoot();
    if (!root) return false;
    var section = doc.createElement('div');
    section.className = 'salto-diag-section';
    section.setAttribute('aria-label', 'Diagnóstico de desempenho');

    var h = doc.createElement('h3');
    h.textContent = 'Diagnóstico';
    section.appendChild(h);
    var note = doc.createElement('p');
    note.className = 'salto-diag-note';
    note.textContent = 'FPS e travamentos neste aparelho. Nada é enviado automaticamente.';
    section.appendChild(note);

    var toggles = doc.createElement('div');
    toggles.className = 'salto-diag-toggles';
    function makeToggle(label, checked, onChange) {
      var lab = doc.createElement('label');
      var input = doc.createElement('input');
      input.type = 'checkbox'; input.checked = checked;
      input.addEventListener('change', function () { onChange(input.checked); });
      lab.appendChild(input);
      lab.appendChild(doc.createTextNode(label));
      return { label: lab, input: input };
    }
    var tEnabled = makeToggle('Ativo', state.enabled, function (on) {
      setEnabled(on); refreshStatusLine();
    });
    toggles.appendChild(tEnabled.label);
    section.appendChild(toggles);

    var buttons = doc.createElement('div');
    buttons.className = 'salto-diag-buttons';
    buttons.appendChild(makeButton('Compartilhar', function () { share('json'); }));
    buttons.appendChild(makeButton('Exportar', function () { download('json'); }));
    buttons.appendChild(makeButton('Limpar', function () {
      reset(); toast('Diagnóstico limpo'); refreshStatusLine();
    }));
    section.appendChild(buttons);

    statusEl = doc.createElement('p');
    statusEl.className = 'salto-diag-status';
    statusEl.setAttribute('aria-live', 'polite');
    section.appendChild(statusEl);

    // Encaixa antes das ações (VOLTAR) sem mexer no resto da tela.
    var actions = root.querySelector ? root.querySelector('.settings-actions') : null;
    if (actions && actions.parentNode) actions.parentNode.insertBefore(section, actions);
    else root.appendChild(section);
    refreshStatusLine();
    return true;
  }
  function watchDom() {
    if (!doc) return;
    var injected = injectSettings();
    if (typeof MutationObserver === 'undefined') return;
    var settings = doc.querySelector('#settingsScreen, #settings');
    if (settings) new MutationObserver(refreshStatusLine)
      .observe(settings, { attributes: true, attributeFilter: ['class'] });
    if (!injected && doc.documentElement) {
      var deadline = Date.now() + 15000;
      settingsObserver = new MutationObserver(function () {
        if (injectSettings() || Date.now() > deadline) {
          settingsObserver.disconnect(); settingsObserver = null;
        }
      });
      settingsObserver.observe(doc.documentElement, { childList: true, subtree: true });
    }
  }

  /* ---------------- status / reset / init ---------------- */
  function status() {
    return {
      enabled: state.enabled,
      frames: state.frames,
      durationMs: Math.round(relMs()),
      fpsApprox: state.emaDt ? r1(1000 / state.emaDt) : null,
      lastFrameMs: r1(state.lastDt), lastWorkMs: r1(state.lastWork),
      stutters25: state.stutters25, stutters50: state.stutters50,
      errors: state.errors.length,
      contextLost: state.contextLost,
      context: copyContext()
    };
  }
  function reset() {
    state.frames = 0; state.gaps = 0; state.hiddenCount = 0;
    state.stutters25 = 0; state.stutters50 = 0;
    state.lastFrameStart = 0; state.pendingDt = 0; state.inFrame = false;
    state.emaDt = 0; state.lastDt = 0; state.lastWork = 0;
    state.events.length = 0; state.errors.length = 0;
    state.contextChanges.length = 0; state.pendingCaptures.length = 0;
    state.longTasks.count = 0; state.longTasks.totalMs = 0; state.longTasks.maxMs = 0;
    var k;
    for (k in state.systems) {
      state.systems[k].count = 0; state.systems[k].sum = 0;
      state.systems[k].max = 0; state.systems[k].last = 0;
    }
    for (k in state.metrics) delete state.metrics[k];
    for (k in state.lastMetrics) delete state.lastMetrics[k];
    state.metricKeyCount = 0;
    state.sessionStartWall = Date.now();
    state.sessionStartPerf = now();
    state.lastAutoCaptureAt = -1e9;
    refreshStatusLine();
  }
  function setEnabled(on) {
    state.enabled = !!on;
    storageSet(LS_ENABLED, on ? '1' : '0');
  }
  function init(options) {
    if (options && typeof options === 'object') {
      for (var k in options) {
        if (Object.prototype.hasOwnProperty.call(options, k) &&
            !SENSITIVE_KEY.test(k)) {
          var v = scalar(options[k]);
          if (v !== undefined) state.options[k] = v;
        }
      }
      if (options.enabled != null) setEnabled(!!options.enabled);
      if (options.context) setContext(options.context);
    }
    if (!state.initialized) {
      state.initialized = true;
      installErrorCapture();
      collectAsyncDeviceHints();
    }
    if (doc) {
      if (doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', function () {
          watchDom();
        });
      } else {
        watchDom();
      }
    }
    return status();
  }

  global.SaltoDiag = {
    __saltoDiag: true,
    init: init,
    setContext: setContext,
    frameStart: frameStart,
    frameEnd: frameEnd,
    markSystem: markSystem,
    begin: beginSystem, end: endSystem,
    beginSystem: beginSystem, endSystem: endSystem,
    recordError: recordError,
    exportJSON: exportJSON,
    exportText: exportText,
    share: share,
    download: download,
    status: status,
    reset: reset,
    setEnabled: setEnabled
  };

  // Auto-inicia (seção/erros) mesmo se o jogo não chamar init().
  init();
})(typeof window !== 'undefined' ? window : globalThis);

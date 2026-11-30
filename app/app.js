/*
 * Mouse Jiggler Pad – App-Steuerung
 * Zustände: 'idle' (Startscreen), 'run' (Pad aktiv), 'calib' (Kalibriermodus)
 */
(function () {
  'use strict';

  // ---------- Einstellungen ----------
  const STORE = 'mjp.settings';
  const PROFILES = 'mjp.profiles';
  const DEFAULTS = {
    texPattern: 'noise', texSize: 2, brightness: 50, contrast: 100,
    pattern: 'circle', speed: 60, amplitude: 40, naturalness: 30,
    interval: false, moveSec: 30, pauseSec: 10, variation: 30,
    timerValue: 0, timerUnit: 'min',
    theme: 'auto', brightnessHint: true, haptics: true,
  };
  const TEX_KEYS = ['texPattern', 'texSize', 'brightness', 'contrast'];
  const PROFILE_KEYS = [...TEX_KEYS, 'pattern', 'speed', 'amplitude', 'naturalness',
    'interval', 'moveSec', 'pauseSec', 'variation', 'timerValue', 'timerUnit'];
  const UNITS = {
    texSize: ' px', brightness: ' %', contrast: ' %', speed: ' px/s', amplitude: ' px',
    naturalness: ' %', moveSec: ' s', pauseSec: ' s', variation: ' %',
  };
  // Varianten, die der Kalibriermodus nacheinander durchprobiert
  const CALIB_PRESETS = [
    { texPattern: 'noise', texSize: 2, brightness: 50, contrast: 100 },
    { texPattern: 'noise', texSize: 3, brightness: 50, contrast: 100 },
    { texPattern: 'gravel', texSize: 2, brightness: 50, contrast: 100 },
    { texPattern: 'dots', texSize: 2, brightness: 55, contrast: 100 },
    { texPattern: 'noise', texSize: 1, brightness: 50, contrast: 100 },
    { texPattern: 'noise', texSize: 4, brightness: 40, contrast: 80 },
    { texPattern: 'gravel', texSize: 4, brightness: 35, contrast: 70 },
    { texPattern: 'noise', texSize: 6, brightness: 60, contrast: 100 },
  ];

  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { toast('Speichern nicht möglich (privater Modus?)'); }
  }
  // Gespeicherte Daten sind nicht vertrauenswürdig: nur bekannte Schlüssel mit passendem Typ übernehmen
  function sanitize(obj) {
    const out = { ...DEFAULTS };
    if (obj && typeof obj === 'object') {
      for (const k in DEFAULTS) if (typeof obj[k] === typeof DEFAULTS[k]) out[k] = obj[k];
    }
    return out;
  }

  const settings = sanitize(readJSON(STORE));
  let profiles = (readJSON(PROFILES) || []).filter(
    (p) => p && typeof p.name === 'string' && p.settings && typeof p.settings === 'object');

  // ---------- Elemente & Zustand ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('pad');
  const ctx = canvas.getContext('2d', { alpha: false });
  const home = $('home');
  const sheet = $('sheet');
  const toggleBtn = $('toggle');

  let mode = 'idle';
  let motion = Motion.createMotion();
  let tile = null;
  let textureDirty = true;
  let dpr = 1;
  let rafId = 0, lastFrame = 0, startedAt = 0, lastShownSec = -1;
  let hideTimer = 0, hintTimer = 0, toastTimer = 0;
  let sheetOpen = false;
  let calibIndex = -1;

  // ---------- Canvas & Render-Loop ----------
  function resize() {
    const next = Math.min(window.devicePixelRatio || 1, 3);
    if (next !== dpr) { dpr = next; textureDirty = true; }
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }

  function motionConfig() {
    const c = {
      pattern: settings.pattern, speed: settings.speed, amplitude: settings.amplitude,
      naturalness: settings.naturalness / 100, interval: settings.interval,
      moveSec: settings.moveSec, pauseSec: settings.pauseSec, variation: settings.variation / 100,
    };
    if (mode === 'calib') { // beim Kalibrieren dauerhaft und deutlich bewegen
      c.interval = false;
      c.naturalness = 0;
      if (c.pattern === 'micro') c.pattern = 'circle';
    }
    return c;
  }

  function frame(now) {
    rafId = 0;
    if (mode === 'idle') return;
    const dt = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;

    if (textureDirty) {
      tile = Texture.buildTile({
        pattern: settings.texPattern, size: settings.texSize,
        brightness: settings.brightness, contrast: settings.contrast,
      }, dpr);
      textureDirty = false;
    }
    const s = motion.step(dt, motionConfig());
    ctx.imageSmoothingEnabled = false;
    Texture.drawTiled(ctx, tile, s.x * dpr, s.y * dpr, canvas.width, canvas.height);

    if (mode === 'run' && !tickClock()) return;
    keepAwakeTick(now);
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId) return;
    lastFrame = 0;
    rafId = requestAnimationFrame(frame);
  }

  // ---------- Laufzeit & Timer ----------
  const pad2 = (n) => String(n).padStart(2, '0');
  function fmt(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`;
  }
  function timerMs() {
    return settings.timerValue * (settings.timerUnit === 'h' ? 3600 : 60) * 1000;
  }
  function setStatus(text, on) {
    const el = $('status');
    el.textContent = text;
    el.classList.toggle('on', !!on);
  }
  // Gibt false zurück, wenn der Timer abgelaufen ist und gestoppt wurde
  function tickClock() {
    const ms = Date.now() - startedAt;
    const limit = timerMs();
    if (limit && ms >= limit) {
      stop();
      toast('Timer abgelaufen – gestoppt');
      return false;
    }
    const sec = Math.floor(ms / 1000);
    if (sec !== lastShownSec) {
      lastShownSec = sec;
      setStatus('Aktiv · ' + fmt(ms), true);
      $('substatus').textContent = limit ? 'Automatischer Stopp in ' + fmt(limit - ms + 999) : '';
    }
    return true;
  }

  // ---------- Start / Stop ----------
  function start() {
    mode = 'run';
    motion = Motion.createMotion();
    startedAt = Date.now();
    lastShownSec = -1;
    document.body.classList.add('active');
    toggleBtn.textContent = 'Stop';
    toggleBtn.classList.add('stop');
    haptic();
    keepAwake(true);
    startLoop();
    tickClock();
    hideControls();
    showHint();
  }

  function stop() {
    const ms = Date.now() - startedAt;
    mode = 'idle';
    cancelAnimationFrame(rafId);
    rafId = 0;
    keepAwake(false);
    clearTimeout(hideTimer);
    document.body.classList.remove('active');
    $('hint').hidden = true;
    toggleBtn.textContent = 'Start';
    toggleBtn.classList.remove('stop');
    setStatus('Gestoppt nach ' + fmt(ms), false);
    $('substatus').textContent = '';
    showControls();
    haptic();
  }

  // ---------- Bedienung ein-/ausblenden ----------
  function showControls() {
    home.classList.remove('hidden');
    home.inert = false;
    scheduleHide();
  }
  function hideControls() {
    if (mode !== 'run' || sheetOpen) return;
    clearTimeout(hideTimer);
    home.classList.add('hidden');
    home.inert = true;
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    if (mode === 'run' && !sheetOpen) hideTimer = setTimeout(hideControls, 5000);
  }

  function showHint() {
    const hint = $('hint');
    $('brightHint').hidden = !settings.brightnessHint;
    hint.classList.remove('out');
    hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      hint.classList.add('out');
      hintTimer = setTimeout(() => { hint.hidden = true; }, 500);
    }, 3500);
  }

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------- Haptik ----------
  function haptic() {
    if (!settings.haptics) return;
    if (navigator.vibrate) navigator.vibrate(12);
    else $('haptic').click(); // iOS 18+: Umschalten eines <input switch> erzeugt Haptik
  }

  // ---------- Display wach halten ----------
  let wakeLock = null;
  let fbVideo = null, fbCanvas = null, fbLast = 0;

  async function keepAwake(on) {
    if (!on) {
      if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
      if (fbVideo) fbVideo.pause();
      return;
    }
    if ('wakeLock' in navigator) {
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (mode === 'idle') { lock.release().catch(() => {}); return; } // inzwischen gestoppt
        wakeLock = lock;
        lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
        return;
      } catch (e) { /* z. B. nicht erlaubt → Fallback */ }
    }
    startVideoFallback();
  }

  // Fallback für ältere iOS-Versionen: ein unsichtbares, stummes Inline-Video läuft in Schleife.
  // shortcut: Video-Stream aus einem 2×2-Canvas statt einer MP4-Datei; falls ein altes iOS trotzdem dimmt,
  // eine echte stumme MP4 (loop, muted, playsinline) als Quelle einbinden.
  function startVideoFallback() {
    if (!fbVideo) {
      fbCanvas = document.createElement('canvas');
      fbCanvas.width = fbCanvas.height = 2;
      fbVideo = document.createElement('video');
      fbVideo.muted = true;
      fbVideo.loop = true;
      fbVideo.playsInline = true;
      fbVideo.setAttribute('playsinline', '');
      fbVideo.setAttribute('aria-hidden', 'true');
      fbVideo.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.01;pointer-events:none;bottom:0;left:0';
      if (fbCanvas.captureStream) fbVideo.srcObject = fbCanvas.captureStream(2);
      document.body.appendChild(fbVideo);
    }
    fbVideo.play().catch(() => {});
  }
  function keepAwakeTick(now) {
    if (!fbVideo || fbVideo.paused || now - fbLast < 500) return;
    fbLast = now;
    const c = fbCanvas.getContext('2d');
    c.fillStyle = `rgb(${(Math.random() * 255) | 0},0,0)`;
    c.fillRect(0, 0, 2, 2);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && mode !== 'idle') {
      lastFrame = 0;
      if (!wakeLock) keepAwake(true); // Wake Lock geht beim Verlassen der App verloren
      startLoop();
    }
  });

  // ---------- Einstellungen ↔ UI ----------
  function applyTheme() {
    const root = document.documentElement;
    if (settings.theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }

  function commit(keys) {
    writeJSON(STORE, settings);
    if (keys.some((k) => TEX_KEYS.includes(k))) textureDirty = true;
    if (keys.includes('theme')) applyTheme();
    syncUI();
  }

  function readInput(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'range' || el.type === 'number') {
      const v = Number(el.value);
      if (!Number.isFinite(v) || el.value === '') return DEFAULTS[el.dataset.key];
      return Math.min(Number(el.max), Math.max(Number(el.min), Math.round(v)));
    }
    return el.value;
  }

  function syncUI() {
    document.querySelectorAll('[data-key]').forEach((el) => {
      const v = settings[el.dataset.key];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'radio') el.checked = el.value === v;
      else if (!(el.type === 'number' && el === document.activeElement)) el.value = v;
      if (el.type === 'range') el.style.setProperty('--pct', ((v - el.min) / (el.max - el.min)) * 100 + '%');
    });
    document.querySelectorAll('[data-out]').forEach((o) => {
      o.textContent = settings[o.dataset.out] + UNITS[o.dataset.out];
    });
    document.querySelectorAll('[data-dep]').forEach((row) => {
      row.classList.toggle('disabled', !settings[row.dataset.dep]);
    });
  }

  document.querySelectorAll('[data-key]').forEach((el) => {
    el.addEventListener(el.type === 'number' ? 'change' : 'input', () => {
      settings[el.dataset.key] = readInput(el);
      commit([el.dataset.key]);
    });
  });

  // ---------- Profile ----------
  function renderProfiles() {
    const list = $('profileList');
    list.textContent = '';
    if (!profiles.length) {
      const empty = document.createElement('div');
      empty.className = 'row profile-row empty';
      empty.textContent = 'Noch keine Profile';
      list.appendChild(empty);
      return;
    }
    profiles.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'row profile-row';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'name';
      name.textContent = p.name;
      name.dataset.load = i;
      name.setAttribute('aria-label', `Profil ${p.name} laden`);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.textContent = 'Löschen';
      del.dataset.del = i;
      del.setAttribute('aria-label', `Profil ${p.name} löschen`);
      row.append(name, del);
      list.appendChild(row);
    });
  }

  function saveProfile(rawName) {
    const name = String(rawName || '').trim().slice(0, 40);
    if (!name) return false;
    const data = {};
    PROFILE_KEYS.forEach((k) => { data[k] = settings[k]; });
    const existing = profiles.find((p) => p.name === name);
    if (existing) {
      if (!confirm(`Profil „${name}“ überschreiben?`)) return false;
      existing.settings = data;
    } else {
      profiles.push({ name, settings: data });
    }
    writeJSON(PROFILES, profiles);
    renderProfiles();
    toast(`Profil „${name}“ gespeichert`);
    return true;
  }

  $('profileList').addEventListener('click', (e) => {
    const load = e.target.closest('[data-load]');
    const del = e.target.closest('[data-del]');
    if (load) {
      const p = profiles[Number(load.dataset.load)];
      Object.assign(settings, sanitize({ ...settings, ...p.settings }));
      commit(PROFILE_KEYS);
      haptic();
      toast(`Profil „${p.name}“ geladen`);
    } else if (del) {
      const i = Number(del.dataset.del);
      if (!confirm(`Profil „${profiles[i].name}“ löschen?`)) return;
      profiles.splice(i, 1);
      writeJSON(PROFILES, profiles);
      renderProfiles();
    }
  });

  $('saveProfile').addEventListener('click', () => {
    const name = prompt('Name für das Profil (z. B. „Büro-Maus“):', '');
    if (name !== null) saveProfile(name);
  });

  // ---------- Kalibrierung ----------
  function startCalibration() {
    closeSheet();
    if (mode === 'run') stop();
    mode = 'calib';
    calibIndex = -1;
    motion = Motion.createMotion();
    document.body.classList.add('active');
    home.classList.add('hidden');
    home.inert = true;
    $('calib').hidden = false;
    keepAwake(true);
    startLoop();
    haptic();
  }
  function endCalibration() {
    mode = 'idle';
    cancelAnimationFrame(rafId);
    rafId = 0;
    keepAwake(false);
    $('calib').hidden = true;
    document.body.classList.remove('active');
    showControls();
  }

  $('calibrate').addEventListener('click', startCalibration);
  $('calibrate2').addEventListener('click', startCalibration);
  $('calibCancel').addEventListener('click', endCalibration);
  $('calibNext').addEventListener('click', () => {
    calibIndex = (calibIndex + 1) % CALIB_PRESETS.length;
    Object.assign(settings, CALIB_PRESETS[calibIndex]);
    commit(TEX_KEYS);
    haptic();
    toast(`Variante ${calibIndex + 1} von ${CALIB_PRESETS.length}`);
  });
  $('calibOk').addEventListener('click', () => {
    const name = prompt('Super! Name für dieses Profil:', profiles.length ? `Maus ${profiles.length + 1}` : 'Meine Maus');
    if (name !== null && saveProfile(name)) {
      haptic();
      endCalibration();
    }
  });

  // ---------- Bottom Sheet ----------
  function openSheet() {
    sheetOpen = true;
    clearTimeout(hideTimer);
    renderProfiles();
    sheet.inert = false;
    sheet.classList.add('open');
    $('backdrop').classList.add('open');
    haptic();
  }
  function closeSheet() {
    if (!sheetOpen) return;
    sheetOpen = false;
    sheet.classList.remove('open');
    sheet.style.transform = '';
    sheet.inert = true;
    $('backdrop').classList.remove('open');
    if (document.activeElement) document.activeElement.blur();
    scheduleHide();
  }

  // Sheet am Kopf nach unten ziehen zum Schließen
  const head = $('sheetHead');
  let dragStart = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragStart = e.clientY;
    sheet.classList.add('dragging');
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', (e) => {
    if (dragStart === null) return;
    sheet.style.transform = `translateY(${Math.max(0, e.clientY - dragStart)}px)`;
  });
  function endDrag(e) {
    if (dragStart === null) return;
    const dist = e.clientY - dragStart;
    dragStart = null;
    sheet.classList.remove('dragging');
    sheet.style.transform = '';
    if (dist > 90) closeSheet();
  }
  head.addEventListener('pointerup', endDrag);
  head.addEventListener('pointercancel', endDrag);

  // ---------- Ereignisse ----------
  toggleBtn.addEventListener('click', () => (mode === 'run' ? stop() : start()));
  $('openSettings').addEventListener('click', openSheet);
  $('closeSettings').addEventListener('click', closeSheet);
  $('backdrop').addEventListener('click', closeSheet);
  canvas.addEventListener('click', () => { if (mode === 'run') showControls(); });
  home.addEventListener('click', (e) => {
    if (mode !== 'run') return;
    if (e.target.closest('button')) scheduleHide();
    else hideControls(); // Tipp auf freie Fläche blendet sofort aus
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (sheetOpen) closeSheet();
    else if (mode === 'calib') endCalibration();
    else if (mode === 'run') (home.classList.contains('hidden') ? showControls() : hideControls());
  });
  window.addEventListener('resize', resize);

  // ---------- Init ----------
  resize();
  applyTheme();
  syncUI();
  renderProfiles();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();

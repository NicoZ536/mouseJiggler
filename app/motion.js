/*
 * Bewegungslogik des Pads – rein rechnerisch, ohne DOM.
 * Liefert pro Frame die Verschiebung (x, y in CSS-px) der Textur.
 * Zeitbasiert: step(dt) mit dt in Sekunden, daher unabhängig von der Framerate.
 * Läuft im Browser (window.Motion) und in Node (module.exports) für den Selbsttest.
 */
(function (root) {
  'use strict';

  // Kleiner, schneller Zufallsgenerator mit Seed (reproduzierbar im Test)
  function mulberry32(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 1D-Perlin-Noise (Gradient-Noise), Wertebereich ca. -1…1
  function makeNoise(rand) {
    const perm = new Uint8Array(512);
    const grad = new Float32Array(256);
    for (let i = 0; i < 256; i++) { perm[i] = i; grad[i] = rand() * 2 - 1; }
    for (let i = 255; i > 0; i--) {
      const j = (rand() * (i + 1)) | 0;
      const tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
    }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
    return function (x) {
      const i = Math.floor(x), f = x - i, a = i & 255;
      const u = f * f * f * (f * (f * 6 - 15) + 10); // Quintic-Fade für weiche Übergänge
      const g0 = grad[perm[a]] * f;
      const g1 = grad[perm[a + 1]] * (f - 1);
      return Math.max(-1, Math.min(1, (g0 + u * (g1 - g0)) * 2));
    };
  }

  /**
   * Erzeugt einen Bewegungs-Zustand.
   * cfg (pro step, live änderbar):
   *   pattern: 'linear' | 'circle' | 'eight' | 'random' | 'micro'
   *   speed: px/s, amplitude: px, naturalness: 0…1
   *   interval: bool, moveSec, pauseSec, variation: 0…1
   */
  function createMotion(seed) {
    const rand = mulberry32(seed === undefined ? (Date.now() ^ (Math.random() * 1e9)) : seed);
    const nx = makeNoise(rand), ny = makeNoise(rand), nv = makeNoise(rand);

    // Normierte Pfade (Amplitude 1), Parameter θ
    const paths = {
      linear: (t) => [Math.sin(t), 0],
      circle: (t) => [Math.cos(t), Math.sin(t)],
      eight: (t) => [Math.sin(t), 0.5 * Math.sin(2 * t)],
      random: (t) => [nx(t * 0.5), ny(t * 0.5)],
      micro: (t) => [nx(t * 0.5), ny(t * 0.5)],
    };

    const s = {
      t: 0, theta: 0, speed: 0,
      x: 0, y: 0, baseX: 0, baseY: 0, key: '',
      moving: false, phaseLeft: 0, pauseLeft: 0,
    };

    function vary(base, variation) {
      return Math.max(0.2, base * (1 + (rand() * 2 - 1) * variation));
    }

    function step(dt, cfg) {
      dt = Math.min(Math.max(dt, 0), 0.1); // nach Hintergrund/Rucklern keine Sprünge
      s.t += dt;

      // Intervallbetrieb: X s bewegen, Y s Pause, jeweils mit Zufallsvariation
      if (cfg.interval) {
        s.phaseLeft -= dt;
        if (s.phaseLeft <= 0) {
          s.moving = !s.moving;
          s.phaseLeft = vary(s.moving ? cfg.moveSec : cfg.pauseSec, cfg.variation);
        }
      } else {
        s.moving = true;
        s.phaseLeft = 0;
      }

      // Natürlichkeit: zufällige kurze Pausen und schwankende Geschwindigkeit
      const nat = Math.max(0, Math.min(1, cfg.naturalness));
      if (s.pauseLeft > 0) s.pauseLeft -= dt;
      else if (nat > 0 && rand() < nat * 0.06 * dt) s.pauseLeft = 0.4 + rand() * 1.6 * (0.5 + nat);

      const micro = cfg.pattern === 'micro';
      let target = micro ? Math.min(cfg.speed, 12) : cfg.speed;
      if (nat > 0) target *= 1 + 0.6 * nat * nv(s.t * 0.35);
      if (!s.moving || s.pauseLeft > 0) target = 0;

      // Weiche Beschleunigung: exponentielle Annäherung (framerate-unabhängig)
      const tau = 0.08 + 0.5 * nat;
      s.speed += (target - s.speed) * (1 - Math.exp(-dt / tau));

      // Auf dem Pfad um genau speed·dt Pixel weitergehen (konstante Bahngeschwindigkeit)
      const A = Math.max(1, micro ? Math.min(cfg.amplitude, 6) : cfg.amplitude);
      const path = paths[cfg.pattern] || paths.linear;
      const h = 1e-3;
      const p0 = path(s.theta), p1 = path(s.theta + h);
      const deriv = A * Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / h;
      s.theta += (s.speed * dt) / Math.max(0.2 * A, deriv);

      const p = path(s.theta);
      const rawX = A * p[0], rawY = A * p[1];

      // Muster/Weite geändert → Basis verschieben, damit die Textur nicht springt
      const key = cfg.pattern + '|' + A;
      if (key !== s.key) {
        s.baseX = s.x - rawX;
        s.baseY = s.y - rawY;
        s.key = key;
      }
      s.x = s.baseX + rawX;
      s.y = s.baseY + rawY;
      return s;
    }

    return { step, state: s };
  }

  const api = { createMotion, makeNoise, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Motion = api;
})(typeof window !== 'undefined' ? window : globalThis);

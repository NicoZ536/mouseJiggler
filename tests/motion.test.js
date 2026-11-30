// Selbsttest der Bewegungslogik: node tests/motion.test.js
const assert = require('assert');
const { createMotion } = require('../app/motion.js');

const base = { pattern: 'circle', speed: 100, amplitude: 40, naturalness: 0, interval: false, moveSec: 1, pauseSec: 1, variation: 0 };

function run(m, cfg, seconds, fps) {
  const dt = 1 / fps;
  let len = 0, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let px = m.state.x, py = m.state.y;
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const s = m.step(dt, cfg);
    len += Math.hypot(s.x - px, s.y - py);
    px = s.x; py = s.y;
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { len, w: maxX - minX, h: maxY - minY };
}

// 1) Bahngeschwindigkeit entspricht der eingestellten px/s (nach Anlaufphase)
for (const pattern of ['circle', 'eight', 'random']) {
  const m = createMotion(1);
  const cfg = { ...base, pattern };
  run(m, cfg, 1, 60);
  const { len } = run(m, cfg, 2, 60);
  assert(Math.abs(len - 200) < 10, `${pattern}: Strecke ${len.toFixed(1)} statt ~200 px`);
}

// 2) Bewegung bleibt innerhalb der Weite
for (const pattern of ['linear', 'circle', 'eight', 'random']) {
  const m = createMotion(2);
  const { w, h } = run(m, { ...base, pattern }, 20, 60);
  assert(w <= 2 * 40 + 1 && h <= 2 * 40 + 1, `${pattern}: Ausdehnung ${w.toFixed(1)}×${h.toFixed(1)} > 2·Weite`);
}
{
  const m = createMotion(3);
  const { w, h } = run(m, { ...base, pattern: 'micro', amplitude: 100 }, 20, 60);
  assert(w <= 13 && h <= 13, 'micro: Drift muss klein bleiben');
}

// 3) Framerate-unabhängig: 30 fps und 120 fps landen am selben Punkt
{
  const a = createMotion(4), b = createMotion(4);
  const cfg = { ...base, pattern: 'linear' };
  run(a, cfg, 3, 30); run(b, cfg, 3, 120);
  const d = Math.hypot(a.state.x - b.state.x, a.state.y - b.state.y);
  assert(d < 1.5, `30 vs 120 fps weichen um ${d.toFixed(2)} px ab`);
}

// 4) Intervallbetrieb: in der Pause steht die Textur (weich abgebremst)
{
  const m = createMotion(5);
  const cfg = { ...base, interval: true, moveSec: 1, pauseSec: 1 };
  run(m, cfg, 0.9, 60);
  assert(m.state.speed > 90, 'Bewegungsphase sollte volle Geschwindigkeit haben');
  run(m, cfg, 0.6, 60); // jetzt bei t≈1.5 s mitten in der Pause
  assert(m.state.speed < 1, `Pause: speed ${m.state.speed.toFixed(2)} statt ~0`);
  run(m, cfg, 0.9, 60); // t≈2.4 s: wieder Bewegung
  assert(m.state.speed > 90, 'nach der Pause sollte es weitergehen');
}

// 5) Muster-/Weitenwechsel und großes dt erzeugen keinen Sprung
{
  const m = createMotion(6);
  run(m, base, 1, 60);
  for (const cfg of [{ ...base, pattern: 'eight' }, { ...base, pattern: 'eight', amplitude: 150 }]) {
    const x = m.state.x, y = m.state.y;
    m.step(1 / 60, cfg);
    assert(Math.hypot(m.state.x - x, m.state.y - y) < 5, 'Sprung beim Wechsel');
  }
  const x = m.state.x, y = m.state.y;
  m.step(5, base); // App war 5 s im Hintergrund
  assert(Math.hypot(m.state.x - x, m.state.y - y) <= 100 * 0.1 + 1, 'großes dt muss begrenzt werden');
}

// 6) Natürlichkeit: Geschwindigkeit schwankt, es gibt Pausen, Werte bleiben endlich
{
  const m = createMotion(7);
  const cfg = { ...base, naturalness: 1 };
  let min = Infinity, max = 0;
  for (let i = 0; i < 60 * 120; i++) {
    const s = m.step(1 / 60, cfg);
    assert(Number.isFinite(s.x) && Number.isFinite(s.y));
    if (i > 120) { min = Math.min(min, s.speed); max = Math.max(max, s.speed); }
  }
  assert(min < 5 && max > 110, `Natürlichkeit: speed ${min.toFixed(1)}…${max.toFixed(1)}`);
}

console.log('motion.test.js: alle Tests bestanden');

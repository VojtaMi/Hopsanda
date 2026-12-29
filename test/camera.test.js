import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { addSolid, clearance } from '../src/solids.js';
import { Boom } from '../src/boom.js';

const v = (x, y, z) => new Vector3(x, y, z);
addSolid({ x: 0, z: 5, hw: 4, hd: 0.5, top: 100 });
addSolid({ x: 40, z: 5, hw: 4, hd: 0.5, top: 100, bottom: 50 });
addSolid({ x: 80, z: 5, r: 0.4, top: 100, tree: true });

test('Kamera se zastaví před zdí', () => {
  const t = clearance(v(0, 20, 0), v(0, 20, 10));
  assert.ok(t > 0.35 && t < 0.45, `volná část ${t}`);
});
test('Nad zdí, pod obloukem a za stromem má kamera volno', () => {
  assert.equal(clearance(v(0, 101, 0), v(0, 101, 10)), 1);
  assert.equal(clearance(v(40, 20, 0), v(40, 20, 10)), 1);
  assert.equal(clearance(v(80, 20, 0), v(80, 20, 10)), 1);
});

// Ulička s výklenky: postava jde prostředkem a hráč se přitom rozhlíží.
for (let i = 0; i < 12; i++) for (const s of [-1, 1]) addSolid({ x: 200 + s * 3.6, z: i * 5, hw: 2, hd: 1.6, top: 100 });
function alley(step) {
  const dt = 1 / 60, d = [];
  let last, hidden = 0, worst = 0, frames = 0;
  for (let t = 0; t < 9; t += dt) {
    const yaw = Math.sin(t * 1.3) * 1.2, look = v(200, 20, 2 + t * 5), want = v(200 - Math.sin(yaw) * 4.7, 20.6, look.z - Math.cos(yaw) * 4.7);
    const free = look.distanceTo(want) * clearance(look, want, 0), r = step(look, want, dt);
    if (last != null && t > 0.5) d.push(Math.abs(r - last) / dt);
    hidden = r > free + 0.05 ? hidden + dt : 0; worst = Math.max(worst, hidden); frames += hidden > 0;
    last = r;
  }
  return { speed: Math.max(...d), worst, share: frames * dt / 9 };
}
test('V úzké uličce kamera neskáče a za zdí se nezdrží', (t) => {
  let f = 9;
  const old = alley((a, b, dt) => { const g = a.distanceTo(b) * clearance(a, b); return f = g < f ? g : f + (g - f) * (1 - Math.exp(-4 * dt)); });
  const boom = new Boom(), now = alley((a, b, dt) => boom.reach(a, b, dt));
  t.diagnostic(JSON.stringify({ old, now }));
  assert.ok(now.speed < 14 && now.speed < old.speed / 5, `${now.speed} m/s, dřív ${old.speed}`);
  assert.ok(now.worst < 0.2, `za zdí ${now.worst} s`);
});
test('Na volnu se kamera vrátí na plný odstup, rameno do zdi nezajede', () => {
  const boom = new Boom(); boom.arm.v = 0.5;
  for (let i = 0; i < 300; i++) boom.reach(v(300, 20, 0), v(300, 20, 4), 1 / 60);
  assert.ok(boom.arm.v > 3.9);
  for (let i = 0; i < 60; i++) assert.ok(boom.shoulder(v(0, 20, 4), 0, 1, 0.95, 1 / 60) <= 0.5);
});

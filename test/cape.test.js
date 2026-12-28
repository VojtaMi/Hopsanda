import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacter } from '../src/characters.js';

/** Největší cuknutí cípu pláště (změna posunu mezi snímky) při rozjezdu a brzdění. */
function jerk(start) {
  const bee = createCharacter('vcela'), dt = 1 / 60;
  let cape; bee.root.traverse((o) => { if (o.geometry?.type === 'PlaneGeometry') cape = o; });
  const p = cape.geometry.attributes.position, i = p.count - 5, y = [];
  let worst = 0;
  for (let f = 0; f < 360; f++) {
    const speed = 7 - 7 * Math.cos(f / 60 * Math.PI * 2 / 3);
    bee.update({ speed, grounded: true, bouncing: false, charge: 0, vy: 0, gliding: false, diving: false, turn: 0, impact: 0, time: start + f * dt }, dt);
    y.push([p.getY(i), p.getZ(i)]);
    if (f > 60) worst = Math.max(worst, Math.hypot(...[0, 1].map((k) => y[f][k] - 2 * y[f - 1][k] + y[f - 2][k])));
  }
  return worst;
}

test('Plášť Včely se při změně rychlosti netřese ani po delším hraní', () => {
  const early = jerk(0), late = jerk(600);
  assert.ok(late < 0.01, `cuknutí po 10 minutách: ${late.toFixed(4)} m, na začátku ${early.toFixed(4)} m`);
});

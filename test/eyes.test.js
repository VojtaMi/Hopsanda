import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacter } from '../src/characters.js';
import { Eyes } from '../src/eyes.js';

function look(id, speed, turn = 0) {
  const model = createCharacter(id), eyes = new Eyes(), dt = 1 / 60, h = [];
  for (let i = 0; i < 480; i++) {
    model.update({ speed, slope: 0, side: 0, grounded: true, charge: 0, vy: 0, turn, impact: 0, time: i * dt }, dt);
    eyes.update(model, dt);
    if (i > 240) h.push(eyes.height);
  }
  const low = Math.min(...h), high = Math.max(...h);
  return { mean: (low + high) / 2, bob: high - low, roll: eyes.roll };
}
test('Kobylka kouká z větší výšky než Včela a za běhu se mírně houpe', (t) => {
  const still = look('kobylka', 0), run = look('kobylka', 14), bee = look('vcela', 0), ride = look('vcela', 14);
  t.diagnostic(JSON.stringify({ still, run, bee, ride }));
  assert.ok(still.mean > 2.05 && still.mean > bee.mean + 0.1 && run.mean > ride.mean + 0.2);
  assert.ok(run.bob > 0.06 && run.bob < 0.16, `houpání ${run.bob}`);
  assert.ok(still.bob < 0.045 && ride.bob < 0.01);
});
test('V zatáčce se obzor nakloní jen lehce, Včele víc', () => {
  const k = look('kobylka', 10, 1), v = look('vcela', 10, 1);
  assert.ok(Math.abs(k.roll) > 0.02 && Math.abs(v.roll) > Math.abs(k.roll) && Math.abs(v.roll) < 0.1);
  assert.ok(k.roll > 0 === v.roll > 0);
});

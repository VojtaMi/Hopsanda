import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createCharacter } from '../src/characters.js';

for (const [speed, slope] of [[1.5, 0], [2.5, 0], [2.5, 0.65], [3, 0.5], [2.5, -0.5]]) test(`Kobylce při chůzi neklouže chodidlo (${speed} m/s, sklon ${slope})`, () => {
  const model = createCharacter('kobylka'), hoofs = [], dt = 1 / 120;
  model.root.traverse((o) => { if (o.name === 'kopytko') hoofs.push(o); });
  let slip = 0, stance = 0, steps = 0, free = 0, low = 9, prev;
  for (let i = 0; i < 960; i++) {
    const z = i * speed * dt;
    const step = model.update({ speed, slope, side: 0, grounded: true, charge: 0, vy: 0, turn: 0, impact: 0, time: i * dt }, dt);
    model.root.position.set(0, z * slope, z); model.root.updateMatrixWorld(true);
    const feet = hoofs.map((h) => h.getWorldPosition(new Vector3())).map((p) => ({ z: p.z, h: p.y - p.z * slope }));
    if (i > 240) {
      if (step) steps++;
      let down = 0;
      feet.forEach((p, k) => { low = Math.min(low, p.h); if (p.h < 0.012 && prev[k].h < 0.012) { down++; stance += dt; slip += Math.abs(p.z - prev[k].z); } });
      if (!down) free++;
    }
    prev = feet;
  }
  const rate = slip / stance;
  assert.ok(rate < speed * 0.12, `prokluz ${rate.toFixed(2)} m/s`);
  assert.ok(low > -0.03, `chodidlo je ${low.toFixed(3)} m pod zemí`);
  assert.ok(free < 720 * 0.05, `bez opory ${free} snímků`);
  assert.ok(steps / 6 > 2 && steps / 6 < 4.2, `kroků za sekundu ${steps / 6}`);
});

test('Přechod chůze v běh neposkočí', () => {
  const model = createCharacter('kobylka'), hoofs = [], dt = 1 / 120;
  model.root.traverse((o) => { if (o.name === 'kopytko') hoofs.push(o); });
  let prev, jump = 0;
  for (let i = 0; i < 1200; i++) {
    const speed = 5 - 4.5 * Math.cos(i / 1200 * Math.PI * 2);
    model.update({ speed, slope: 0.3, side: 0, grounded: true, charge: 0, vy: 0, turn: 0, impact: 0, time: i * dt }, dt);
    model.root.updateMatrixWorld(true);
    const feet = hoofs.map((h) => h.getWorldPosition(new Vector3()));
    if (i > 5) feet.forEach((p, k) => { jump = Math.max(jump, p.distanceTo(prev[k]) / dt); });
    prev = feet;
  }
  assert.ok(jump < 16, `nejrychlejší pohyb chodidla ${jump.toFixed(1)} m/s`);
});

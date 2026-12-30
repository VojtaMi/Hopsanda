import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { stick } from '../src/touch.js';
import { Player } from '../src/player.js';

const force = (s) => Math.hypot(s.x, s.y);

test('Drobné chvění palce postavu nerozjede', () => {
  assert.deepEqual(stick(4, -5), { x: 0, y: 0, sprint: false });
});

test('Joystick drží směr a přidává plynule do plné rychlosti', () => {
  const small = stick(12, -16), full = stick(30, -40);
  assert.ok(force(small) > 0 && force(small) < 0.5);
  assert.ok(Math.abs(force(full) - 1) < 1e-9 && !full.sprint);
  assert.ok(Math.abs(full.x / -full.y - 0.75) < 1e-9);
  assert.ok(Math.abs(force(stick(300, 0)) - 1) < 1e-9);
});

test('Sprint začne za okrajem a na hranici necuká', () => {
  assert.ok(stick(0, -60).sprint);
  assert.ok(!stick(0, -54).sprint);
  assert.ok(stick(0, -54, true).sprint);
  assert.ok(!stick(0, -46, true).sprint);
});

test('Na telefonu jezdí postavy o čtvrtinu pomaleji', () => {
  const top = (id, pace) => {
    const p = new Player(new Scene(), new Proxy({}, { get: () => () => {} }), { pace });
    p.setCharacter(id); let best = 0;
    for (let i = 0; i < 240; i++) { p.update({ x: -1, z: 0, sprint: true, jump: false }, 1 / 60); best = Math.max(best, p.speed); }
    return best;
  };
  for (const id of ['kobylka', 'vcela']) {
    const ratio = top(id, 0.75) / top(id, 1);
    assert.ok(ratio > 0.65 && ratio < 0.85, `${id}: ${ratio.toFixed(2)}`);
  }
});

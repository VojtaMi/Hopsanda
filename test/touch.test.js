import test from 'node:test';
import assert from 'node:assert/strict';
import { stick } from '../src/touch.js';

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

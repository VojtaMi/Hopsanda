import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { addSolid, clearance } from '../src/solids.js';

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

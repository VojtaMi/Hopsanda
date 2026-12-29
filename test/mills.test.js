import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { BROOK, FLUME, WINDMILL, heightAt, pathDist, pathPoints } from '../src/terrain.js';
import { brookLevels } from '../src/brook.js';
import { bales, createWindmill } from '../src/windmill.js';

test('Potok teče pořád z kopce a náhon navazuje', () => {
  const y = brookLevels();
  y.forEach((v, i) => { assert.ok(!i || v <= y[i - 1]); assert.ok(v - heightAt(BROOK[i].x, BROOK[i].z) < 0.25 && v > heightAt(BROOK[i].x, BROOK[i].z) - 0.12, `bod ${i}: ${(v - heightAt(BROOK[i].x, BROOK[i].z)).toFixed(2)}`); });
  assert.ok(Math.abs(y.at(-1) - FLUME.y0) < 0.35, `potok končí ve výšce ${y.at(-1).toFixed(2)}`);
  assert.ok(FLUME.y0 > FLUME.y1);
});
test('Pod náhonem se po cestě projede', () => {
  const { x0, z0, x1, z1, y0, y1 } = FLUME;
  let crossings = 0;
  for (const p of pathPoints.flat()) for (let t = 0; t <= 1; t += 0.02) if (Math.hypot(x0 + (x1 - x0) * t - p.x, z0 + (z1 - z0) * t - p.z) < 1) { crossings++; assert.ok(y0 + (y1 - y0) * t - 0.4 - heightAt(p.x, p.z) > 2.6); }
  assert.ok(crossings);
});
test('Větrný mlýn stojí na rovině mimo cestu, balíky na louce', () => {
  assert.ok(pathDist(WINDMILL.x, WINDMILL.z) > 6);
  for (let a = 0; a < 6.28; a += 0.4) assert.ok(Math.abs(heightAt(WINDMILL.x + Math.cos(a) * 4.5, WINDMILL.z + Math.sin(a) * 4.5) - WINDMILL.y) < 0.3);
  assert.ok(bales().length > 8);
  createWindmill(new Scene()).update(0.1);
});

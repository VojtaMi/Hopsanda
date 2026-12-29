import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { BROOK, FLUME, WINDMILL, heightAt, pathDist, pathPoints } from '../src/terrain.js';
import { BED } from '../src/brookbed.js';
import { bales, createWindmill } from '../src/windmill.js';

test('Potok teče pořád z kopce a náhon navazuje', () => {
  BROOK.forEach((p, i) => {
    const depth = p.y - heightAt(p.x, p.z);
    assert.ok(!i || p.y <= BROOK[i - 1].y);
    assert.ok(depth > 0.08 && depth < 0.42, `bod ${i}: hloubka ${depth.toFixed(2)}`);
  });
  assert.ok(Math.abs(BROOK.at(-1).y - FLUME.y0) < 0.03, `potok končí ve výšce ${BROOK.at(-1).y.toFixed(2)}`);
});
test('Potok leží v korytě a od pramene se rozšiřuje', () => {
  for (let i = 2; i < BROOK.length - 6; i++) {
    const p = BROOK[i], a = BROOK[i - 1], b = BROOK[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    for (const s of [-1, 1]) {
      const d = s * (p.half + 1) / l, h = heightAt(p.x - (b.z - a.z) * d, p.z + (b.x - a.x) * d);
      assert.ok(h > p.y + 0.04, `bod ${i}: břeh je nad vodou jen ${(h - p.y).toFixed(2)}`);
    }
  }
  const mean = (list) => list.reduce((s, p) => s + p.half, 0) / list.length;
  assert.ok(mean(BROOK.slice(6, 20)) < 0.5 && mean(BROOK.slice(-20)) > 0.9);
});
test('Jemná síť kolem potoka navazuje na okolní terén', () => {
  const e = 0.001, { x, z, w, d } = BED;
  for (let t = 0.1; t < w; t += 0.37) for (const [q, s] of [[z, -1], [z + d, 1]]) assert.ok(Math.abs(heightAt(x + t, q + s * e) - heightAt(x + t, q - s * e)) < 0.01);
  for (let t = 0.1; t < d; t += 0.37) for (const [q, s] of [[x, -1], [x + w, 1]]) assert.ok(Math.abs(heightAt(q + s * e, z + t) - heightAt(q - s * e, z + t)) < 0.01);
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

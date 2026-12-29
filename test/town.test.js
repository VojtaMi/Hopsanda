import test from 'node:test';
import assert from 'node:assert/strict';
import { STREETS, TOWN, heightAt, pathDist } from '../src/terrain.js';
import { TOWN_PLAN, apart } from '../src/town.js';

const { houses, lamps } = TOWN_PLAN;
test('Domy se nepřekrývají a stojí průčelím u ulice', () => {
  assert.ok(houses.length > 60 && houses.length < 130, `${houses.length} domů`);
  houses.forEach((a, i) => houses.slice(i + 1).forEach((b) => assert.ok(apart(a, b, 0.2))));
  for (const { x, z, rot, d } of houses) {
    const fx = x + Math.sin(rot) * (d / 2 + 4), fz = z + Math.cos(rot) * (d / 2 + 4);
    const square = Math.max(Math.abs(fx - TOWN.x), Math.abs(fz - TOWN.z)) < 36;
    assert.ok(square || pathDist(fx, fz) < 4, `dům (${x.toFixed(0)}, ${z.toFixed(0)}) nekouká do ulice`);
  }
});
test('Ulice jsou volné a skoro rovné', () => {
  assert.ok(lamps.length > 12);
  for (const { pts } of STREETS) pts.forEach((p, i) => {
    for (const h of houses) assert.ok(apart({ ...p, hw: 1.5, hd: 1.5, rot: 0 }, h, 0));
    if (i > 2) { const q = pts[i - 3]; assert.ok(Math.abs(heightAt(p.x, p.z) - heightAt(q.x, q.z)) / Math.hypot(p.x - q.x, p.z - q.z) < 0.25, `(${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); }
  });
});

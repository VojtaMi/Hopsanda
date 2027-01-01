import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CROWN, bareModels, isBare } from '../src/baretrees.js';
import { createTerrain, oldForestAt, pathDist } from '../src/terrain.js';
import { createVegetation } from '../src/vegetation.js';

const scene = new Scene(), veg = createVegetation(scene, createTerrain(scene).dataTex, { value: 0 });
test('Holé smrky rostou uvnitř severního lesa, stranou cest a mezi zelenými', (t) => {
  const inside = veg.spruces.filter(({ elements: m }) => m[0] ** 2 + m[2] ** 2 > 0.6 && m[12] > 200 && m[12] < 480 && m[14] < -330 && pathDist(m[12], m[14]) > 16);
  const share = inside.filter((m) => veg.bare.has(m)).length / inside.length;
  t.diagnostic(`holých ${veg.bare.size}, ve vnitrozemí ${(share * 100).toFixed(0)} %`);
  assert.ok(veg.bare.size > 120 && share > 0.4 && share < 0.85, `${veg.bare.size}, ${share}`);
  for (const { elements: m } of veg.bare) assert.ok(isBare(m[12], m[14]) && pathDist(m[12], m[14]) >= 15 && oldForestAt(m[12], m[14]) > 0.3);
});
test('Pod korunou je volno a všechny tvary mají stejný obrys', () => {
  for (const [name, g] of Object.entries(bareModels())) {
    g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position;
    assert.ok(min.y < 0 && Math.abs(max.y - CROWN.top) < 0.5, `${name}: ${max.y}`);
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 3.9) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 1.6, `${name}: větev ve výšce ${p.getY(i)}`);
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 1.5) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 0.3);
  }
});

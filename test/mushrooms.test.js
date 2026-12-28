import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createVegetation } from '../src/vegetation.js';
import { START, coniferAt, createTerrain, forestAt, pathDist } from '../src/terrain.js';

const scene = new Scene(), { dataTex } = createTerrain(scene);
const { mushrooms, cones, coned, spruces } = createVegetation(scene, dataTex, { value: 0 });

test('Bedly rostou v listnatém lese, muchomůrky a hřiby v jehličnatém, choroše v horách', () => {
  const names = ['bedla', 'muchomůrka', 'hřib', 'choroš'], count = {};
  for (const [kind, { elements: e }] of mushrooms) {
    const x = e[12], z = e[14], c = coniferAt(x, z);
    count[names[kind]] = (count[names[kind]] ?? 0) + 1;
    if (kind === 3) { assert.ok(x > START.x - 14); continue; }
    assert.ok(forestAt(x, z) > 0.25 && pathDist(x, z) > 2);
    assert.ok(kind === 0 ? c < 0.55 : c > 0.35, `${names[kind]} ${c}`);
  }
  console.log(count);
  for (const name of names) assert.ok(count[name] > 100, name);
});

test('Šišky má jen část smrků a leží pod nimi, mimo cesty', () => {
  console.log('šišky', cones.length, 'smrky se šiškami', coned.length, 'z', spruces.length);
  assert.ok(coned.length > spruces.length * 0.3 && coned.length < spruces.length * 0.5);
  assert.ok(cones.length > 500);
  for (const [, { elements: e }] of cones) assert.ok(coniferAt(e[12], e[14]) > 0.35 && pathDist(e[12], e[14]) > 1.5);
  for (const [, { elements: e }] of cones) assert.ok(coned.some(({ elements: t }) => Math.hypot(t[12] - e[12], t[14] - e[14]) < 4.2));
});

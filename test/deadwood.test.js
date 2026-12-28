import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createVegetation } from '../src/vegetation.js';
import { START, createTerrain, heightAt, pathDist } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';

const scene = new Scene(), { dataTex } = createTerrain(scene);
const { deadWood, twigs } = createVegetation(scene, dataTex, { value: 0 });

test('Padlé dřevo leží mimo cesty a dá se na něj postavit', () => {
  console.log(Object.fromEntries(Object.entries(deadWood).map(([k, v]) => [k, v.length])));
  assert.ok(deadWood.log.length > 60 && deadWood.stump.length > 150 && deadWood.snag.length > 15);
  for (const [type, list] of Object.entries(deadWood)) for (const { elements: e } of list) {
    assert.ok(pathDist(e[12], e[14]) > 4);
    if (type !== 'stump') assert.ok(e[12] > START.x - 10, 'kmeny a soušky jen v horách za startem');
    if (type === 'snag') continue;
    const rise = groundAt(e[12], e[14]) - heightAt(e[12], e[14]);
    assert.ok(rise > 0.35 && rise < 1.6, `${type} ${rise}`);
  }
});

test('Spadlé větve leží jen v horách za startem a mimo cesty', () => {
  console.log('větve', twigs.length);
  assert.ok(twigs.length > 300);
  for (const [, { elements: e }] of twigs) {
    assert.ok(e[12] > START.x - 5 && pathDist(e[12], e[14]) > 2);
    assert.ok(Math.abs(e[13] - heightAt(e[12], e[14])) < 1e-3);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { earshot } from '../src/earshot.js';
import { CRAGS, CRAG_TOP } from '../src/cragplan.js';
import { LOOKOUT, TOWN, VIADUCT, heightAt } from '../src/terrain.js';
import { STATION } from '../src/railplan.js';

const spot = (x, z, up = 0) => ({ x, y: heightAt(x, z) + up, z }), line = [-440, -368, -300, -228, -100, 40, 140].map((z) => ({ x: STATION.x, y: 31, z }));

test('V lese u skal a na náměstí není vlak slyšet, ať je kdekoli', () => {
  const quiet = [spot(CRAGS.x, CRAGS.z), spot(385, -325), { x: CRAG_TOP.x, y: CRAG_TOP.up, z: CRAG_TOP.z }];
  for (const ear of quiet) for (const t of line) assert.equal(earshot(ear, t), 0, `${ear.x}, ${ear.z} slyší vlak na ${t.z}`);
  for (const z of [-368, -228]) assert.equal(earshot(spot(TOWN.x, TOWN.z), { x: STATION.x, y: 31, z }), 0);
});

test('U přejezdu, na zastávce a kousek od trati je vlak slyšet vždy', () => {
  for (const ear of [spot(STATION.x - 4, -283), spot(STATION.x + 60, -300), spot(STATION.x - 100, -300)]) for (const t of line) assert.equal(earshot(ear, t), 1);
  for (let z = VIADUCT.z0 + 10; z < VIADUCT.z1; z += 20) for (const dx of [-60, 0, 60]) assert.equal(earshot(spot(STATION.x + dx, z), { x: STATION.x, y: 31, z }), 1);
});

test('Z rozhledny je vlak na trati vidět, a tedy i slyšet', () => {
  for (const z of [-368, -228]) assert.ok(earshot(spot(LOOKOUT.x, LOOKOUT.z, 20), { x: STATION.x, y: 31, z }) > 0.9);
});

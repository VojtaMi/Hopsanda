import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { FARMS, FIELDS, createTerrain, fieldAt, forestAt, heightAt, pathDist, shore } from '../src/terrain.js';
import { crops, orchard } from '../src/fields.js';

test('Statky ani pole nestojí v lese, ve vodě ani na cestě', () => {
  for (const f of FARMS) assert.ok(forestAt(f.x, f.z) === 0 && Math.abs(heightAt(f.x + 10, f.z) - heightAt(f.x - 10, f.z)) < 1.2);
  for (const [, { elements: e }] of crops()) assert.ok(pathDist(e[12], e[14]) >= 4 && forestAt(e[12], e[14]) === 0 && shore(e[12], e[14]) > 1.2);
  for (const t of orchard()) assert.ok(pathDist(t.x, t.z) > 4.5 && forestAt(t.x, t.z) === 0);
});

test('Pole se nepřekrývají a mají plodiny', () => {
  for (const f of FIELDS) assert.equal(fieldAt(f.x, f.z).field, f);
  assert.ok(crops().length > 8000 && crops().length < 26000, String(crops().length));
  assert.ok(orchard().length > 40);
});

test('Krajina jde postavit i s kopci daleko za okrajem mapy', () => {
  assert.ok(fieldAt(2900, -2900).inside < -100);
  assert.doesNotThrow(() => createTerrain(new Scene()));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { needleModels, needleTexture, placeNeedles } from '../src/needles.js';
import { HALF, heightAt, litterAt, pathDist, sunny, treeGaps } from '../src/terrain.js';

test('Textura jehliček kryje jen část země a na okrajích navazuje', () => {
  const size = 256, { data } = needleTexture(size, 5200).image, rows = new Array(size).fill(0);
  let cover = 0;
  for (let i = 0; i < size * size; i++) { cover += data[i * 4 + 1] / 255; rows[Math.floor(i / size)] += data[i * 4 + 1] / 255; }
  assert.ok(cover / size ** 2 > 0.15 && cover / size ** 2 < 0.8, `${cover / size ** 2}`);
  for (const r of [0, size - 1]) assert.ok(rows[r] > cover / size * 0.5, `řádek ${r}: ${rows[r]}`);
});
test('Chomáčky leží na zemi v jehličnatém lese a ne na cestách', () => {
  const trees = [];
  for (let x = -HALF + 20; x < HALF - 20; x += 11) for (let z = -HALF + 20; z < HALF - 20; z += 11) trees.push(new Matrix4().makeTranslation(x, 0, z));
  const items = placeNeedles(trees);
  assert.ok(items.length > 300, `${items.length}`);
  for (const [, { elements: m }] of items) {
    assert.ok(litterAt(m[12], m[14]).needle > 0 && pathDist(m[12], m[14]) >= 2.8);
    assert.ok(Math.abs(m[13] - heightAt(m[12], m[14])) < 1e-4);
  }
});
test('Do dálky mají chomáčky jednodušší tvar', () => {
  const [[near, far]] = needleModels();
  assert.ok(far.attributes.position.count < near.attributes.position.count / 2);
});
test('Světliny jsou jen v mezerách mezi stromy a je jich málo', () => {
  const gap = treeGaps([new Matrix4().makeTranslation(3, 0, 4), new Matrix4().makeTranslation(-20, 0, 0)]);
  assert.equal(gap(0, 0), 5); assert.equal(gap(100, 100), 8); assert.ok(Math.abs(gap(-15.9, 0) - 4.1) < 1e-9);
  let lit = 0, n = 0;
  for (let x = -400; x < 400; x += 7) for (let z = -400; z < 400; z += 7) { n++; if (sunny(x, z, 8) > 0.5) lit++; assert.equal(sunny(x, z, 3.5), 0); }
  assert.ok(lit / n > 0.2 && lit / n < 0.65, `${lit / n}`);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CROWN, bareModels, isBare, yellowDist } from '../src/baretrees.js';
import { POSTS, directions } from '../src/trails.js';
import { LOOKOUT, coniferAt, createTerrain, oldForestAt, pathDist } from '../src/terrain.js';
import { createVegetation } from '../src/vegetation.js';

const scene = new Scene(), veg = createVegetation(scene, createTerrain(scene).dataTex, { value: 0 });
const grown = veg.spruces.filter(({ elements: m }) => m[0] ** 2 + m[2] ** 2 > 0.6);
const share = (ok) => { const list = grown.filter(({ elements: m }) => ok(m[12], m[14])); return [list.filter((m) => veg.bare.has(m)).length / list.length, list.length]; };
test('Holé smrky jsou uvnitř lesů smíchané se zelenými, nejvíc jich je kolem řopíků', (t) => {
  const [north] = share((x, z) => x > 200 && x < 480 && z < -330 && pathDist(x, z) > 17), [all, count] = share(() => true);
  t.diagnostic(`holých ${veg.bare.size}, u řopíků ${(north * 100).toFixed(0)} %, celkem ${(all * 100).toFixed(0)} % z ${count}`);
  assert.ok(north > 0.4 && north < 0.85, `${north}`);
  assert.ok(all > 0.1 && all < 0.5 && all < north, `${all}`);
  for (const { elements: m } of veg.bare) assert.ok(isBare(m[12], m[14]) && pathDist(m[12], m[14]) > 7.5 && oldForestAt(m[12], m[14]) > 0.3);
});
test('Podél žluté nejsou holé smrky, ve smíšeném lese jich je víc než v čisté smrčině', () => {
  const [near, count] = share((x, z) => yellowDist(x, z) < 50), away = (x, z) => z > -280 && yellowDist(x, z) > 75 && pathDist(x, z) > 17;
  assert.ok(count > 150 && near === 0, `${near} z ${count}`);
  const [mixed, a] = share((x, z) => away(x, z) && coniferAt(x, z) < 0.52), [pure, b] = share((x, z) => away(x, z) && coniferAt(x, z) > 0.68);
  assert.ok(a > 100 && b > 100 && mixed > pure * 2, `${mixed} z ${a}, ${pure} z ${b}`);
});
test('Na kopci s rozhlednou zůstávají smrky zelené až k zemi', () => {
  const [hill, count] = share((x, z) => Math.hypot(x - LOOKOUT.x, z - LOOKOUT.z) < 75);
  assert.ok(count > 40 && hill === 0, `${hill} z ${count}`);
});
test('Pod korunou je volno a všechny tvary mají stejný obrys', () => {
  for (const [name, g] of Object.entries(bareModels())) {
    g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position;
    assert.ok(min.y < 0 && Math.abs(max.y - CROWN.top) < 0.5, `${name}: ${max.y}`);
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 3.9) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 1.6, `${name}: větev ve výšce ${p.getY(i)}`);
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 1.5) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 0.3);
  }
});
test('Ramena rozcestníků nezakrývají koruny stromů', () => {
  const crowns = [[veg.spruces, 2.7], [veg.leafy, 3.2]].flatMap(([list, r]) => list.map(({ elements: m }) => ({ x: m[12], z: m[14], r: r * Math.hypot(m[0], m[2]) })));
  for (const [x, z, names] of POSTS) for (const name of names) {
    const { dx, dz } = directions(x, z, name);
    for (const k of [0, 1, 2.1]) for (const t of crowns) assert.ok(Math.hypot(t.x - x - dx * k, t.z - z - dz * k) > t.r, `${name} z (${x}, ${z}) je ve stromě`);
  }
});

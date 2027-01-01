import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Builder } from '../src/builder.js';
import { createStation } from '../src/station.js';
import { createRailway } from '../src/railway.js';
import { createViaduct } from '../src/viaduct.js';
import { createPeople } from '../src/people.js';
import { createTrain } from '../src/train.js';
import { GOALS, HOMEWARD, Locals } from '../src/tourists.js';
import { STATION } from '../src/railplan.js';
import { collide } from '../src/solids.js';
import { heightAt } from '../src/terrain.js';

const scene = new Scene();
createViaduct(scene); createRailway(scene); createStation(new Builder(), new Builder(), new Builder());
const stop = GOALS.find((g) => g.id === 'zastavka');
const viewer = (x = STATION.x - 12, z = -283) => ({ pos: { x, y: 30, z }, vel: { x: 0, y: 0, z: 0 } });
const settled = (seed) => {
  const people = createPeople(new Scene(), { seed }), train = createTrain(new Scene()), group = people.groups.at(-1);
  for (const g of people.groups) g.gone = g !== group;
  group.ride = null; group.arrive(stop); group.awake = false;
  return { people, train, group };
};

test('Místa na zastávce jsou volná a dostupná', () => {
  const { zastavka: zone } = createPeople(new Scene(), { seed: 1 }).zones;
  for (const s of [...zone.spots, { x: STATION.x - 2.05, z: -287.6 }, { x: STATION.x - 2.05, z: -278.4 }]) {
    assert.ok(zone.isFree(s.x, s.z, 0.27), `${s.kind} ${s.x}, ${s.z}`);
    let at = zone.entry; for (const p of zone.path(zone.entry, s)) { assert.ok(zone.straight(at, p), `k ${s.kind} vede cesta překážkou`); at = p; }
    assert.ok(Math.hypot(at.x - s.x, at.z - s.z) < 0.01);
  }
});

test('Čekající nastoupí do osobního vlaku a ten na ně počká', () => {
  for (const [seed, id] of [[1, 'motoracek'], [2, 'motoracek2'], [3, 'bemu'], [4, 'motoracek']]) for (const dir of [1, -1]) {
    const { people, train, group } = settled(seed), player = viewer();
    for (let i = 0; i < 600; i++) people.update(0.05, player, train);
    assert.ok(group.waiting && group.awake);
    train.dir = dir; train.go(id); train.update(0.001);
    for (let i = 0; i < 4000 && !(train.halt > 0); i++) { train.update(0.05); people.update(0.05, player, train); }
    while (train.halt > 0) {
      train.update(0.05); people.update(0.05, player, train);
      for (const p of group.members) if (!p.hidden && !group.gone) assert.ok(p.pos.y > 29.8 && p.pos.y < 31.1, `výška ${p.pos.y}`);
      if (group.gone) for (const g of people.groups) g.gone = true;
    }
    assert.ok(group.gone, `${id} odjel bez nich`);
  }
});

test('Z vlaku někdo vystoupí, sejde z nástupiště a dojde až na náměstí', () => {
  const { people, train, group } = settled(5), player = viewer(), home = GOALS.find((g) => g.id === 'mesto');
  assert.ok(group instanceof Locals);
  group.vanish(); train.dir = 1; train.go('motoracek'); train.update(0.001);
  while (!(train.halt > 0)) train.update(0.05);
  group.alight(train, player);
  for (let i = 0; i < 1200 && !group.walking; i++) { train.update(0.05); group.update(0.05, player, train); }
  assert.ok(group.walking && group.to === home, 'nevyrazili');
  for (let i = 0; i < 14000 && group.walking; i++) { Object.assign(player.pos, { x: group.dot.x + 15, z: group.dot.z }); group.update(0.05, player, train); }
  assert.equal(group.place, home);
});

test('Pěšina z Kvítkova na zastávku je průchozí', () => {
  for (const p of HOMEWARD.slice(0, -4)) assert.equal(collide({ x: p.x, y: heightAt(p.x, p.z), z: p.z }, 0.3, 1.7), null, `překážka na ${p.x}, ${p.z}`);
});

test('Na zastávce někdy někdo je, ale často nikdo', (t) => {
  let some = 0, all = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const people = createPeople(new Scene(), { seed }), train = createTrain(new Scene()), far = viewer(400, 400);
    for (let i = 0; i < 7200; i++) { train.update(0.5); people.update(0.5, far, train); if (i > 600) { all++; some += people.groups.some((g) => g.waiting); } }
  }
  t.diagnostic(`obsazeno ${(some / all * 100).toFixed(0)} % času`);
  assert.ok(some / all > 0.15 && some / all < 0.65);
});

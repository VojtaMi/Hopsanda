import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene, Vector3 } from 'three';
import { FARMS, fieldAt, forestAt, heightAt, shore } from '../src/terrain.js';
import { SPECIES, createAnimals, population } from '../src/animals.js';

const trees = [];
for (let x = -480; x < 480; x += 12) for (let z = -480; z < 480; z += 12) if (forestAt(x, z) > 0.4) trees.push({ x, z, r: 0.3, s: 1 });
const far = new Vector3(0, 900, 0), all = population(trees), of = (kind) => all.filter((a) => a.kind === kind);
const run = (list, player, time, each = () => {}) => { for (let t = 0; t < time; t += 0.03) for (const a of list) { a.update(0.03, player); each(a); } };

test('Každý druh má své místo', () => {
  for (const kind of Object.keys(SPECIES)) assert.ok(of(kind).length, `chybí ${kind}`);
  assert.ok(of('srnka').some((a) => a.parent) && of('srnka').some((a) => !a.parent) && of('srnec').length);
  for (const a of [...of('srnka'), ...of('srnec')].filter((a) => !a.parent)) assert.ok(forestAt(a.home.x, a.home.z) < 0.3 && shore(a.home.x, a.home.z) > 1.1);
  for (const a of of('prase').filter((a) => !a.parent)) assert.ok(forestAt(a.home.x, a.home.z) > 0.4);
  for (const a of [...of('pes'), ...of('kocka')]) assert.ok(FARMS.some((f) => Math.hypot(f.x - a.home.x, f.z - a.home.z) < 15));
  assert.ok(all.length < 110, `${all.length} zvířat`);
});

test('Ovce se popásají a nikdy neopustí ohradu, ani když je hráč honí', () => {
  const sheep = population().filter((a) => a.kind === 'ovce'), start = sheep.map((a) => a.pos.clone());
  const inside = (a) => assert.ok(fieldAt(a.pos.x, a.pos.z).inside > 0.5, `ovce utekla na (${a.pos.x.toFixed(1)}, ${a.pos.z.toFixed(1)})`);
  run(sheep, far, 60, inside);
  assert.ok(sheep.filter((a, i) => a.pos.distanceTo(start[i]) > 1).length > 6);
  const dog = sheep[0].pos.clone();
  for (let k = 0; k < 40; k++) { dog.copy(sheep[k % sheep.length].pos); dog.x += 1; run(sheep, dog, 1, inside); }
});

test('Srnka uteče i s mládětem, pak se zklidní a zase se drží u sebe', () => {
  const fawn = of('srnka').find((a) => a.parent), doe = fawn.parent, pair = [doe, fawn];
  const player = doe.pos.clone().add(new Vector3(10, 0, 0));
  run(pair, player, 4);
  assert.ok(doe.pos.distanceTo(player) > 21 && fawn.pos.distanceTo(player) > 18, `${doe.pos.distanceTo(player).toFixed(1)}, ${fawn.pos.distanceTo(player).toFixed(1)}`);
  run(pair, far, 45);
  assert.ok(doe.speed < 2.5 && fawn.pos.distanceTo(doe.pos) < 8);
});

test('Jeleni jsou jediné stádo na pasece, utíkají už z dálky a drží spolu', () => {
  const herd = [...of('lan'), ...of('jelen')], lead = herd.find((a) => !a.parent), player = lead.pos.clone().add(new Vector3(-30, 0, 0));
  assert.equal(of('jelen').length, 1); assert.equal(of('lan').length, 4);
  assert.ok(forestAt(lead.home.x, lead.home.z) < 0.35);
  run(herd, player, 6);
  for (const a of herd) assert.ok(a.pos.distanceTo(player) > 34 && a.pos.distanceTo(lead.pos) < 22, `${a.kind} ${a.pos.distanceTo(player).toFixed(0)} m od hráče, ${a.pos.distanceTo(lead.pos).toFixed(0)} m od stáda`);
});

test('Cval srnky je plynulý, asi dva až tři skoky za vteřinu', () => {
  const a = of('srnec')[0], player = a.pos.clone();
  let from = 0, turn = 0, yaw = a.yaw;
  run([a], player.add(new Vector3(6, 0, 0)), 2.5);
  from = a.phase; yaw = a.yaw; player.copy(a.pos).x += 8;
  run([a], player, 1, () => { turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(a.yaw - yaw), Math.cos(a.yaw - yaw))) / 0.03); yaw = a.yaw; });
  const leaps = (a.phase - from) / (2 * Math.PI);
  assert.ok(leaps > 1.4 && leaps < 3.2, `${leaps.toFixed(1)} skoku za vteřinu`);
  assert.ok(turn < 6, `otočka ${turn.toFixed(1)} rad/s`);
});

test('Veverka vyleze na strom a po odchodu hráče sleze', () => {
  const a = of('veverka')[0], player = a.pos.clone().add(new Vector3(3, 0, 0));
  run([a], player, 6);
  assert.ok(a.mode === 'strom' && a.climb > 3, `${a.mode} ${a.climb}`);
  run([a], far, 12);
  assert.ok(a.mode !== 'strom' && Math.abs(a.pos.y - heightAt(a.pos.x, a.pos.z)) < 0.01);
});

test('Pes k hráči přiběhne, ale statek neopustí', () => {
  const a = of('pes')[0], player = a.pos.clone().add(new Vector3(9, 0, 3));
  run([a], player, 5);
  assert.ok(a.pos.distanceTo(player) < 4.5, `${a.pos.distanceTo(player)}`);
  player.x += 200; run([a], player, 40);
  assert.ok(Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z) < 30);
});

test('Kreslí se jen zvířata poblízku', () => {
  const scene = new Scene(), fauna = createAnimals(scene, { spruces: [], leafy: [new Matrix4()] }, { list: population(trees) });
  const sheep = fauna.animals[0].pos;
  fauna.update(0.02, sheep);
  assert.ok(scene.children.some((m) => m.visible && m.count));
  fauna.update(0.02, new Vector3(5000, 0, 5000));
  assert.ok(scene.children.every((m) => !m.visible));
});

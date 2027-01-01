import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene, Vector3 } from 'three';
import { FARMS, TOWN, fieldAt, forestAt, heightAt } from '../src/terrain.js';
import { SPECIES, allowed, createAnimals, population } from '../src/animals.js';
import { COATS, SLEEP, WAKE, escape, likes, trailDist } from '../src/herds.js';
import { rng } from '../src/utils.js';

const trees = [];
for (let x = -480; x < 480; x += 12) for (let z = -480; z < 480; z += 12) if (forestAt(x, z) > 0.4) trees.push({ x, z, r: 0.3, s: 1 });
const far = new Vector3(0, 900, 0), world = (seed) => population(rng(seed), trees), { animals: all, herds } = world(4711), of = (kind) => all.filter((a) => a.kind === kind);
const run = (list, player, time, each = () => {}) => { for (let t = 0; t < time; t += 0.03) for (const a of list) { a.update(0.03, player); each(a); } };

/** Hráč stojí na místě a svět kolem něj běží. */
const live = (h, player, time, each = () => {}) => { for (let t = 0; t < time; t += 0.03) { h.update(0.03, player); if (h.awake) for (const a of h.members) a.update(0.03, player); each(t); } };
const beside = (h, d, a = 0) => new Vector3(h.pos.x + Math.sin(a) * d, heightAt(h.pos.x, h.pos.z), h.pos.z + Math.cos(a) * d);
const herdOf = (kind, seed = 4711) => world(seed).herds.find((h) => h.kind === kind && h.members.length > 1);

test('Každý druh ve světě je a stáda pobývají, kde se jim líbí, stranou tras', () => {
  for (const kind of Object.keys(SPECIES)) assert.ok(of(kind).length, `chybí ${kind}`);
  assert.equal(of('jelen').length, 1); assert.equal(of('lan').length, 4);
  for (const h of herds) {
    assert.ok(h.places.length > 1, `${h.kind} nemá kam jít`);
    for (const p of h.places.slice(h.kind === 'lan' ? 1 : 0)) assert.ok(likes(h.kind, p.x, p.z) > 0.7 && trailDist(p.x, p.z) > 27);
  }
  for (const a of [...of('pes'), ...of('kocka')]) assert.ok(FARMS.some((f) => Math.hypot(f.x - a.home.x, f.z - a.home.z) < 15));
  assert.ok(all.length < 110, `${all.length} zvířat`);
});

test('Jeleni jsou na pasece nejraději, ale jen asi v jednom případě ze tří', (t) => {
  let start = 0, time = 0, n = 0;
  for (let i = 0; i < 120; i++) {
    const h = world(i * 77 + 5).herds.find((h) => h.kind === 'lan'), home = () => Math.hypot(h.pos.x - h.places[0].x, h.pos.z - h.places[0].z) < 25;
    start += home();
    for (let k = 0; k < 1800; k++) { h.update(1, far.clone().setX(5000)); time += home(); n++; }
  }
  t.diagnostic(`na začátku ${(start / 120).toFixed(2)}, během hry ${(time / n).toFixed(2)}`);
  assert.ok(start / 120 > 0.2 && start / 120 < 0.42 && time / n > 0.25 && time / n < 0.45);
});

test('Mimo dohled stádo putuje mezi místy, po souši a mimo město', () => {
  for (const h of world(9).herds) {
    let way = 0; const last = { ...h.pos };
    for (let t = 0; t < 1500; t += 0.5) {
      h.update(0.5, far.clone().setX(5000)); way += Math.hypot(h.pos.x - last.x, h.pos.z - last.z); Object.assign(last, h.pos);
      assert.ok(!h.awake && allowed(h.kind, h.pos.x, h.pos.z), `${h.kind} (${h.pos.x.toFixed(0)}, ${h.pos.z.toFixed(0)})`);
    }
    assert.ok(way > 100, `${h.kind} ušlo ${way.toFixed(0)} m`);
  }
});

test('Stádo ožije dřív, než je vidět, a usne až mimo dohled', () => {
  assert.ok(WAKE > 150 + 15 && SLEEP > WAKE + 10);
  for (const h of world(21).herds) {
    const p = beside(h, 260);
    for (let d = 260; d > 60 && !h.awake; d -= 0.75) { p.z = h.pos.z + d; h.update(0.03, p); }
    for (const a of h.members) assert.ok(Math.hypot(a.pos.x - p.x, a.pos.z - p.z) > 155 && Math.hypot(a.pos.x - h.pos.x, a.pos.z - h.pos.z) < 12);
  }
});

test('Bdělé stádo přejde na jiné místo pohromadě', () => {
  const h = herdOf('srnka'), p = beside(h, 120); h.goal = null; h.wait = 0;
  h.update(0.03, p); const goal = h.goal, from = { ...h.pos };
  live(h, p, 60);
  assert.ok(goal && Math.hypot(h.pos.x - from.x, h.pos.z - from.z) > 25);
  for (const a of h.members) assert.ok(a.pos.distanceTo(h.lead.pos) < 22, `${a.pos.distanceTo(h.lead.pos).toFixed(0)} m od vůdce`);
});

test('Srnky i jeleni utečou od hráče, drží spolu a po útěku se nevracejí', () => {
  for (const kind of ['srnka', 'lan']) for (const seed of [4711, 12, 33]) {
    const h = herdOf(kind, seed), p = beside(h, 14, seed); h.goal = null; h.wait = 99;
    live(h, p, 6);
    assert.ok(h.lead.pos.distanceTo(p) > SPECIES[kind].flee, `${kind} ${h.lead.pos.distanceTo(p).toFixed(0)} m`);
    for (const a of h.members) assert.ok(a.pos.distanceTo(h.lead.pos) < 24, `${kind} ${a.pos.distanceTo(h.lead.pos).toFixed(0)} m od vůdce`);
    live(h, p, 40);
    assert.ok(h.lead.speed < 3 && h.lead.pos.distanceTo(p) > SPECIES[kind].flee);
  }
});

test('Srnka utíká k louce a ne k městu, vždycky pryč od hráče', () => {
  let better = 0, n = 0;
  const rand = rng(3), value = (x, z, a) => [30, 60].reduce((s, d) => s + likes('srnka', x + Math.sin(a) * d, z + Math.cos(a) * d), 0);
  while (n < 150) {
    const x = (rand() - 0.5) * 800, z = (rand() - 0.5) * 800, away = rand() * 6.28;
    if (!allowed('srnka', x, z)) continue;
    const a = escape('srnka', { x, z }, { x: x - Math.sin(away) * 15, z: z - Math.cos(away) * 15 }, allowed); n++;
    assert.ok(Math.cos(a - away) > 0.2);
    better += value(x, z, a) - value(x, z, away);
  }
  assert.ok(better / n > 0.1, `zisk ${(better / n).toFixed(2)}`);
  // u města s hráčem na druhé straně uhne stranou
  const pos = { x: TOWN.x + 112, z: TOWN.z }, a = escape('srnka', pos, { x: pos.x + 15, z: pos.z }, allowed);
  assert.ok(Math.abs(Math.sin(a) + 1) > 0.15, 'míří rovnou do města');
});

test('Ovce se popásají a nikdy neopustí ohradu, ani když je hráč honí', () => {
  const sheep = world(1).animals.filter((a) => a.kind === 'ovce'), start = sheep.map((a) => a.pos.clone());
  const inside = (a) => assert.ok(fieldAt(a.pos.x, a.pos.z).inside > 0.5, `ovce utekla na (${a.pos.x.toFixed(1)}, ${a.pos.z.toFixed(1)})`);
  run(sheep, far, 60, inside);
  assert.ok(sheep.filter((a, i) => a.pos.distanceTo(start[i]) > 1).length > 6);
  const dog = sheep[0].pos.clone();
  for (let k = 0; k < 40; k++) { dog.copy(sheep[k % sheep.length].pos); dog.x += 1; run(sheep, dog, 1, inside); }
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

test('Veverka je náhodná událost: sleze, přeběhne před hráčem a zmizí na jiném stromě', () => {
  const { squirrels: run } = world(8), spot = trees.find((t) => trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 45).length > 40), player = new Vector3(spot.x + 3, heightAt(spot.x, spot.z), spot.z + 2);
  let seen = 0, time = 0, shown = 0, jump = 0, prev = null;
  for (; time < 900; time += 0.03) {
    const was = run.busy; run.update(0.03, player, 0.4);
    const q = run.squirrels[0];
    if (run.busy && !was) { seen++; prev = null; assert.ok(q.climb > 3 && q.pos.distanceTo(player) > 0); }
    if (!q.hidden) { shown += 0.03; if (prev) jump = Math.max(jump, q.pos.distanceTo(prev)); prev = q.pos.clone(); }
  }
  assert.ok(seen >= 3 && seen < 20, `${seen}× za čtvrt hodiny`);
  assert.ok(shown / seen > 3 && shown / seen < 15, `trvá ${(shown / seen).toFixed(1)} s`);
  assert.ok(jump < 0.7, `skok ${jump.toFixed(2)} m`);
  const calm = world(8).squirrels;
  for (let t = 0; t < 300; t += 0.1) calm.update(0.1, new Vector3(TOWN.x, heightAt(TOWN.x, TOWN.z), TOWN.z), 0);
  assert.ok(!calm.busy, 've městě se neobjeví');
});

test('Veverky mají různé barvy, dvojice je vzácná a každá v ní běží po svém', () => {
  const { squirrels: run } = world(8), spot = trees.find((t) => trees.filter((o) => Math.hypot(o.x - t.x, o.z - t.z) < 45).length > 40), player = new Vector3(spot.x + 3, heightAt(spot.x, spot.z), spot.z + 2);
  let all = 0, pairs = 0; const coats = new Map(COATS.map((c) => [c[0], 0]));
  for (let i = 0; i < 3000; i++) {
    for (const q of run.squirrels) q.hidden = true;
    if (!run.begin(player, 0.4)) continue;
    const [a, b] = run.squirrels; all++; coats.set(a.tint, coats.get(a.tint) + 1);
    if (b.hidden) continue;
    pairs++; assert.notEqual(a.tint, b.tint); assert.ok(a.bow * b.bow < 0 && a.pace !== b.pace);
  }
  assert.ok(all > 500 && Math.abs(pairs / all - 0.12) < 0.04, `${pairs} dvojic z ${all}`);
  for (const [tint, share] of COATS) assert.ok(Math.abs(coats.get(tint) / all - share) < 0.06, `${tint.toString(16)}: ${coats.get(tint)} z ${all}`);
});

test('Pes k hráči přiběhne, ale statek neopustí', () => {
  const a = of('pes')[0], player = a.pos.clone().add(new Vector3(9, 0, 3));
  run([a], player, 5);
  assert.ok(a.pos.distanceTo(player) < 4.5, `${a.pos.distanceTo(player)}`);
  player.x += 200; run([a], player, 40);
  assert.ok(Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z) < 30);
});

test('Kreslí se jen zvířata poblízku', () => {
  const scene = new Scene(), fauna = createAnimals(scene, { spruces: [], leafy: [new Matrix4()] }, { seed: 5 });
  const sheep = fauna.animals[0].pos;
  fauna.update(0.02, sheep);
  assert.ok(scene.children.some((m) => m.visible && m.count));
  fauna.update(0.02, new Vector3(5000, 0, 5000));
  assert.ok(scene.children.every((m) => !m.visible));
});

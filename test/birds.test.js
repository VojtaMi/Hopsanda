import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene } from 'three';
import { BIRDS } from '../src/birdmodels.js';
import { Buzzard, Ducks, Flock, Heron, Skies, createBirds, heronSpots } from '../src/birds.js';
import { CASTLE, POND, SCREE, heightAt, shore, waterDepth } from '../src/terrain.js';
import { rng } from '../src/utils.js';

const DT = 1 / 30, far = { x: 262, y: 40, z: 32 };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Model v klidu i v letu má stejné vrcholy a konečné souřadnice', () => {
  for (const [kind, make] of Object.entries(BIRDS)) {
    const g = make();
    assert.equal(g.attributes.position.count, g.attributes.aFly.count, kind);
    for (const k of ['position', 'aFly', 'normal']) assert.ok(g.attributes[k].array.every(Number.isFinite), `${kind} ${k}`);
  }
});

test('Na obloze je naráz jen jedna událost a mezi nimi aspoň minuta klidu', () => {
  for (const seed of [1, 2, 3]) {
    const s = new Skies(rng(seed)), seen = new Set(); let empty = 99, events = 0, busy = 0, was = false;
    for (let t = 0; t < 1800; t += DT) {
      s.update(DT, far, { x: 0, z: 1 });
      const on = [s.buzzard, s.flock].filter((b) => !b.hidden);
      assert.ok(on.length < 2);
      if (on.length) { if (!was) { assert.ok(empty >= 59, `klid jen ${empty.toFixed(0)} s`); events++; } seen.add(on[0]); busy += DT; empty = 0; } else empty += DT;
      was = on.length > 0;
    }
    assert.ok(events >= 5 && seen.size === 2 && busy < 1100, `událostí ${events}, obsazeno ${busy.toFixed(0)} s`);
  }
});

test('Káně krouží nad zemí, zakřičí a zase odletí', () => {
  const places = [far, { x: -150, y: 20, z: 250 }, { x: CASTLE.x + 10, y: 70, z: CASTLE.z }];
  for (const player of places) for (let seed = 0; seed < 6; seed++) {
    let cries = 0, round = 0, t = 0; const b = new Buzzard(rng(seed), { cry() { cries++; } });
    assert.ok(b.begin(player, { x: 0, z: 1 }));
    for (; t < 300 && !b.hidden; t += DT) {
      b.update(DT, player);
      const low = b.pos.y - heightAt(b.pos.x, b.pos.z);
      assert.ok(low > 10, `u země ${low.toFixed(1)} m`);
      if (Math.abs(flat(b.pos, b.at) - 24) < 9) round += DT;
    }
    assert.ok(b.hidden && round > 45 && cries > 1, `krouží ${round.toFixed(0)} s, volání ${cries}, čas ${t.toFixed(0)}`);
  }
});

test('U hradu krouží vedle hradeb ve výšce hráče', () => {
  let level = 0;
  for (let seed = 0; seed < 12; seed++) {
    const b = new Buzzard(rng(seed), {}), player = { x: CASTLE.x, y: 73, z: CASTLE.z }; b.begin(player, null);
    if (flat(b.at, { x: CASTLE.x + SCREE.dx * 88, z: CASTLE.z + SCREE.dz * 88 }) > 1) continue;
    for (let t = 0; t < 80; t += DT) { b.update(DT, player); assert.ok(flat(b.pos, CASTLE) > 42 || b.pos.y > 120, `${flat(b.pos, CASTLE).toFixed(0)} m od středu ve výšce ${b.pos.y.toFixed(0)}`); if (flat(b.pos, b.at) < 32 && Math.abs(b.pos.y - player.y) < 14) level += DT; }
  }
  assert.ok(level > 100, `${level}`);
});

test('Hejnko přeletí hráči před očima a zmizí', () => {
  for (let seed = 0; seed < 8; seed++) {
    const f = new Flock(rng(seed)); let near = 1e9, t = 0; f.begin(far, { x: 0, z: 1 });
    for (; t < 120 && !f.hidden; t += DT) { f.update(DT, far); for (const b of f.birds) if (!b.hidden) { near = Math.min(near, flat(b.pos, far)); assert.ok(b.pos.y - heightAt(b.pos.x, b.pos.z) > 10); } }
    assert.ok(f.hidden && near < 110 && t < 70, `nejblíž ${near.toFixed(0)} m, ${t.toFixed(0)} s`);
  }
});

test('Volavka stojí v mělčině, před hráčem přeletí jinam a znovu dosedne', () => {
  const spots = heronSpots();
  assert.ok(spots.length >= 6, `míst ${spots.length}`);
  for (let seed = 0; seed < 12; seed++) {
    let wings = 0; const h = new Heron(rng(seed), spots, { wings() { wings++; } });
    h.update(DT, far); assert.equal(h.mode, 'stojí');
    const first = { ...h.site }, player = { x: first.x + (first.x - POND.x) * 0.25, y: POND.level, z: first.z + (first.z - POND.z) * 0.25 };
    h.update(DT, player); assert.equal(h.mode, 'přelétá'); assert.equal(wings, 1);
    let t = 0, last = h.pos.clone();
    for (; t < 60 && h.mode !== 'stojí'; t += DT) { h.update(DT, player); assert.ok(h.pos.distanceTo(last) < 0.5); assert.ok(h.pos.y >= heightAt(h.pos.x, h.pos.z) - 0.1); last.copy(h.pos); }
    assert.ok(t < 30, `letí ${t.toFixed(0)} s`);
    assert.ok(flat(h.pos, first) > 25 && waterDepth(h.pos.x, h.pos.z) > 0.05 && waterDepth(h.pos.x, h.pos.z) < 0.45);
  }
});

test('Volavka občas přeletí sama od sebe a od rybníka přitom neuteče', () => {
  const watcher = { x: POND.x, y: POND.level + 3, z: POND.z - 60 };
  for (let seed = 0; seed < 6; seed++) {
    let flights = 0, was = ''; const h = new Heron(rng(seed), heronSpots()); h.update(DT, far);
    for (let t = 0; t < 420; t += DT) {
      h.update(DT, watcher); assert.ok(h.mode === 'stojí' || h.mode === 'přelétá', h.mode);
      if (h.mode === 'přelétá' && was === 'stojí') flights++;
      assert.ok(h.pos.y >= heightAt(h.pos.x, h.pos.z) - 0.1); was = h.mode;
    }
    assert.ok(flights >= 3 && flights <= 11, `${flights} přeletů za 7 minut`);
  }
});

test('Volavka po dalším vyplašení odletí a později se vrátí', () => {
  let left = 0;
  for (let seed = 0; seed < 12; seed++) {
    const h = new Heron(rng(seed), heronSpots()); h.update(DT, far); h.scares = 1;
    h.takeOff({ x: h.pos.x + 5, y: POND.level, z: h.pos.z }); if (h.mode !== 'odlétá') continue;
    left++; const watcher = { x: POND.x, y: POND.level + 3, z: POND.z - 47 };
    for (let t = 0; t < 70 && h.mode !== 'pryč'; t += DT) h.update(DT, watcher);
    assert.equal(h.mode, 'pryč');
    for (let t = 0; t < 280 && h.mode !== 'stojí'; t += DT) h.update(DT, watcher);
    assert.equal(h.mode, 'stojí');
  }
  assert.ok(left > 2);
});

test('Kachny plují po vodě, hráči uhnou a před útokem popolétnou', () => {
  for (let seed = 0; seed < 8; seed++) {
    const ducks = new Ducks(rng(seed)), wet = () => { for (const b of ducks.birds) assert.ok(shore(b.pos.x, b.pos.z) < 0.98, `na břehu ${shore(b.pos.x, b.pos.z).toFixed(2)}`); };
    for (let t = 0; t < 120; t += DT) { ducks.update(DT, far); wet(); assert.ok(ducks.birds.every((b) => b.mode === 'plave')); }
    const d0 = ducks.birds[0].pos, player = { x: d0.x + 10, y: POND.level, z: d0.z };
    const gap = () => Math.min(...ducks.birds.map((b) => flat(b.pos, player)));
    for (let t = 0; t < 24; t += DT) { ducks.update(DT, player); wet(); assert.ok(t < 6 || gap() > 7, `${gap().toFixed(1)} m od hráče`); }
    assert.ok(gap() > 10 && ducks.birds.every((b) => b.mode === 'plave'), 'neuhnuly');
    Object.assign(player, { x: ducks.birds[1].pos.x + 2, z: ducks.birds[1].pos.z });
    ducks.update(DT, player); assert.ok(ducks.birds.some((b) => b.mode !== 'plave'));
    let high = 0;
    for (let t = 0; t < 14; t += DT) { ducks.update(DT, player); high = Math.max(high, ducks.birds[0].pos.y - POND.level); }
    assert.ok(high > 1 && ducks.birds.every((b) => b.mode === 'plave' && flat(b.pos, player) > 13), `výška ${high.toFixed(1)}`); wet();
  }
});

test('Ptáci mají čtyři vykreslení a mimo dohled žádné', () => {
  const scene = new Scene(), birds = createBirds(scene, { spruces: [], leafy: [new Matrix4()] }, {}, rng(4));
  birds.update(DT, { x: 400, y: 40, z: -400 }, null);
  assert.equal(scene.children.length, 4); assert.ok(scene.children.every((m) => !m.visible));
});

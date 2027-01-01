import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Scene } from 'three';
import { BIRDS } from '../src/birdmodels.js';
import { Buzzard, Ducks, Flock, Heron, Kestrel, STORKS, Skies, createBirds, heronSpots } from '../src/birds.js';
import { Choir, Woodpecker, againstTree, forest, hiddenFrom } from '../src/songbirds.js';
import { Storks, nestAt } from '../src/stork.js';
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

test('Na obloze je naráz jen jedna událost a mezi nimi aspoň 20 vteřin klidu', () => {
  for (const seed of [1, 2, 3]) {
    const s = new Skies(rng(seed)), seen = new Set(); let empty = 99, events = 0, busy = 0, was = false;
    for (let t = 0; t < 1800; t += DT) {
      s.update(DT, far, { x: 0, z: 1 });
      const on = [s.buzzard, s.flock, s.storks].filter((b) => !b.hidden);
      assert.ok(on.length < 2);
      if (on.length) { if (!was) { assert.ok(empty >= 19.9, `klid jen ${empty.toFixed(0)} s`); events++; } seen.add(on[0]); busy += DT; empty = 0; } else empty += DT;
      was = on.length > 0;
    }
    assert.ok(events >= 10 && seen.size === 3 && busy < 1500, `událostí ${events}, obsazeno ${busy.toFixed(0)} s`);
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

test('Hejnko i čápi přeletí hráči před očima a zmizí', () => {
  for (let seed = 0; seed < 16; seed++) {
    const f = seed % 2 ? new Flock(rng(seed), STORKS) : new Flock(rng(seed)); let near = 1e9, t = 0; f.begin(far, { x: 0, z: 1 });
    for (; t < 120 && !f.hidden; t += DT) { f.update(DT, far); for (const b of f.birds) if (!b.hidden) { near = Math.min(near, flat(b.pos, far)); assert.ok(b.pos.y - heightAt(b.pos.x, b.pos.z) > 10); } }
    assert.ok(f.hidden && near < 110 && t < 85, `nejblíž ${near.toFixed(0)} m, ${t.toFixed(0)} s`);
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

const ground = (x, z) => ({ x, y: heightAt(x, z), z });
const grove = (at, n = 24) => forest({ spruces: Array.from({ length: n }, (_, i) => new Matrix4().makeTranslation(at.x + Math.sin(i * 2.4) * (12 + i * 1.7), heightAt(at.x, at.z), at.z + Math.cos(i * 2.4) * (12 + i * 1.7))), leafy: Array.from({ length: n }, (_, i) => new Matrix4().makeRotationY(i).setPosition(at.x + Math.sin(i * 2.4 + 1) * (13 + i * 1.7), heightAt(at.x, at.z), at.z + Math.cos(i * 2.4 + 1) * (13 + i * 1.7))) });

test('Každý zpěv vychází z ptáka, na kterého hráč vidí', () => {
  const player = ground(0, -150), trees = grove(player), heard = {}; let all = 0;
  const choir = new Choir(rng(5), trees, { song(kind, at) {
    const b = choir.birds.find((o) => o.pos === at);
    assert.ok(b && !b.hidden && b.kind === kind && b.mode === 'sedí' && flat(at, player) < 60);
    assert.ok(!hiddenFrom(player, at, trees, b.tree), 'zakrytý korunou'); assert.ok(againstTree(player, at, b.tree), 'proti obloze'); heard[kind] = (heard[kind] ?? 0) + 1;
  } });
  for (let t = 0; t < 180; t += DT) { choir.update(DT, player, { x: 0, z: 1 }); all += choir.birds.filter((b) => !b.hidden).length * DT / 180; }
  assert.ok(all > 2.4, `vidět jich je ${all.toFixed(1)}`); assert.ok(heard.kos > 3 && heard.sykora > 3 && heard.penkava > 3, JSON.stringify(heard));
});

test('Zpěvák před hráčem uletí na jiný strom', () => {
  const player = ground(0, -150), choir = new Choir(rng(2), grove(player));
  for (let t = 0; t < 5; t += DT) choir.update(DT, player, null);
  const b = choir.birds.find((o) => o.mode === 'sedí'), from = b.pos.clone(), close = { x: from.x + 2, y: from.y - 3, z: from.z };
  choir.update(DT, close, null); assert.equal(b.mode, 'letí');
  let t = 0; for (; t < 30 && b.mode === 'letí'; t += DT) choir.update(DT, player, null);
  assert.ok(b.mode === 'sedí' && b.pos.distanceTo(from) > 5, `${b.mode} po ${t.toFixed(0)} s`);
});

test('Datel ťuká na kmeni obráceném k hráči a hlavou buší do zvuku', () => {
  const player = ground(0, -150), trees = grove(player); let drums = 0, hits = 0, before = 0, rising = false;
  const d = new Woodpecker(rng(3), trees, { drum(at) { drums++; assert.equal(d.mode, 'ťuká'); assert.ok(Math.min(...trees.filter((t) => t.leaf).map((t) => flat(t, at))) < 0.45); } });
  for (let t = 0; t < 900; t += 1 / 240) {
    d.update(1 / 240, player, null);
    if (d.mode === 'ťuká' && d.bang < 0.6) { if (rising && d.neck < before) hits++; rising = d.neck > before; } before = d.neck;
    if (d.mode === 'ťuká') assert.ok(d.trunk.x * (player.x - d.pos.x) + d.trunk.z * (player.z - d.pos.z) > 0);
  }
  assert.ok(drums >= 4 && Math.abs(hits / drums - 11) <= 1, `${drums} ťukání, ${hits} úderů`);
});

test('Datel je jen občasné setkání: párkrát zaťuká, uletí a pár minut je klid', () => {
  const player = ground(0, -150), at = (i, r) => { const x = Math.sin(i * 2.4) * r, z = -150 + Math.cos(i * 2.4) * r; return new Matrix4().makeRotationY(i).setPosition(x, heightAt(x, z), z); }, trees = forest({ spruces: [], leafy: Array.from({ length: 24 }, (_, i) => at(i, 12 + i * 1.7)) }); let here = 0, time = 0, visits = 0, drums = 0;
  for (let seed = 0; seed < 6; seed++) {
    const d = new Woodpecker(rng(seed), trees, { drum() { drums++; } }); let was = true, gone = 0, first = true;
    for (let t = 0; t < 1200; t += DT) {
      const before = d.pos.clone(); d.update(DT, player, null); time += DT;
      if (d.hidden) gone += DT; else here += DT;
      if (was && !d.hidden) { visits++; if (!first) assert.ok(gone >= 89, `klid jen ${gone.toFixed(0)} s`); first = false; gone = 0; }
      else if (!was && !d.hidden) assert.ok(d.pos.distanceTo(before) < 0.8);
      if (!was && d.hidden) assert.ok(flat(before, player) > 100, 'zmizel na očích');
      was = d.hidden;
    }
  }
  assert.ok(here / time < 0.5, `${(here / time * 100).toFixed(0)} % času u hráče`);
  assert.ok(drums / visits >= 1.5 && drums / visits < 7, `${(drums / visits).toFixed(1)} ťukání na návštěvu`);
});

test('Datel už na stromě sedí, nebo přiletí, ale nezjeví se hráči před očima', () => {
  const player = ground(0, -150), view = { x: 0, z: 1 }, at = (i, r) => { const x = Math.sin(i * 2.4) * r, z = -150 + Math.cos(i * 2.4) * r; return new Matrix4().makeRotationY(i).setPosition(x, heightAt(x, z), z); };
  const trees = forest({ spruces: [], leafy: Array.from({ length: 24 }, (_, i) => at(i, 12 + i * 1.7)) }); let sits = 0, flies = 0, landed = 0;
  for (let seed = 0; seed < 12; seed++) {
    const d = new Woodpecker(rng(seed), trees); let was = 'pryč', prev = null;
    for (let t = 0; t < 900; t += DT) {
      d.update(DT, player, view);
      if (was === 'pryč' && d.mode === 'ťuká') { sits++; const l = flat(d.pos, player), ahead = (d.pos.z - player.z) / l; assert.ok(ahead < -0.2 || hiddenFrom(player, d.pos, trees, trees.reduce((a, b) => flat(a, d.pos) < flat(b, d.pos) ? a : b)), 'zjevil se před hráčem'); }
      if (was === 'pryč' && d.mode === 'přilétá') { flies++; assert.ok(flat(d.pos, player) > 110); d.coming = t; }
      if (d.coming && d.mode === 'ťuká') { landed++; assert.ok(t - d.coming < 30, `letěl ${(t - d.coming).toFixed(0)} s`); d.coming = 0; }
      if (was !== 'pryč' && d.mode !== 'pryč') assert.ok(d.pos.distanceTo(prev) < 0.8);
      was = d.mode; prev = d.pos.clone();
    }
  }
  assert.ok(sits > 8 && flies > 8 && landed >= flies - 2, `sedí ${sits}, přilétá ${flies}, dosedl ${landed}`);
});

test('Poštolka visí nad volným místem, spustí se k zemi a odletí', () => {
  let stoops = 0, hung = 0, gone = 0;
  for (let seed = 0; seed < 8; seed++) {
    const player = ground(-300, 250), k = new Kestrel(rng(seed)); let was = '';
    for (let t = 0; t < 260; t += DT) {
      k.update(DT, player, null); if (k.hidden) { if (was === 'odlétá') gone++; was = k.mode; continue; }
      const high = k.pos.y - heightAt(k.pos.x, k.pos.z); assert.ok(high >= 0);
      if (k.mode === 'visí') { hung += DT; assert.ok(high > 9 && flat(k.pos, k.at) < 1.5, `${high}`); }
      if (k.mode === 'na zemi' && was === 'padá') stoops++; was = k.mode;
    }
  }
  assert.ok(stoops > 5 && hung > 100 && gone > 3, `${stoops} útoků, visí ${hung.toFixed(0)} s, odletěla ${gone}`);
});

test('Čápi hlídají hnízdo, klapou a chodí po louce', () => {
  let claps = 0, walked = 0, air = 0; const nest = nestAt(), s = new Storks(rng(6), nest, { clatter() { claps++; } }), player = ground(nest.x + 60, nest.z + 60);
  const last = s.birds.map((b) => b.pos.clone());
  for (let t = 0; t < 900; t += DT) {
    s.update(DT, player);
    assert.ok(s.birds.some((b) => b.mode === 'v hnízdě'), 'hnízdo je prázdné');
    s.birds.forEach((b, i) => { assert.ok(b.pos.distanceTo(last[i]) < 0.8); if (b.mode === 'na louce') { walked += flat(b.pos, last[i]); assert.ok(Math.abs(b.pos.y - heightAt(b.pos.x, b.pos.z)) < 0.01); } else if (b.mode !== 'v hnízdě') air += DT; last[i].copy(b.pos); });
  }
  assert.ok(claps > 5 && walked > 25 && air > 40, `klapání ${claps}, ušli ${walked.toFixed(0)} m, ve vzduchu ${air.toFixed(0)} s`);
});

test('Mimo dohled se z ptáků nic nekreslí, jen hnízdo', () => {
  const scene = new Scene(), birds = createBirds(scene, { spruces: [], leafy: [new Matrix4()] }, {}, rng(4));
  birds.update(DT, { x: 400, y: 40, z: 400 }, null);
  assert.equal(scene.children.filter((m) => m.isInstancedMesh && m.visible).length, 0);
});

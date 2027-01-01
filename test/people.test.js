import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { CASTLE, TOWN, heightAt, pathDist } from '../src/terrain.js';
import { Builder } from '../src/builder.js';
import { gatehouse, ramparts, square, townHall } from '../src/landmarks.js';
import { palace } from '../src/castle.js';
import { collide } from '../src/solids.js';
import { ROUTES, createPeople } from '../src/people.js';
import { GOALS } from '../src/tourists.js';

import { TOWN_PLAN } from '../src/town.js';
import { addSolid } from '../src/solids.js';
import { createYards } from '../src/yards.js';

{ const b = new Builder(), g = new Builder(); townHall(b, g); square(b, g); gatehouse(b, g); ramparts(b, g); palace(b, g); }
const DT = 0.05, world = (seed) => createPeople(new Scene(), { seed });
const player = (x, z, vx = 0, vz = 0) => ({ pos: new Vector3(x, heightAt(x, z), z), vel: new Vector3(vx, 0, vz) });
const run = (w, pl, time, each = () => {}) => { for (let t = 0; t < time; t += DT) { w.update(DT, pl); each(t); } };
const hidden = player(TOWN.x + 30, TOWN.z - 24);

test('Zastávky na náměstí i na nádvoří jsou volné a dostupné', () => {
  const { zones } = world(1);
  for (const [name, z] of Object.entries(zones)) for (const s of z.spots) {
    assert.ok(z.isFree(s.x, s.z, 0.3), `${name}: ${s.kind} (${(s.x - z.centre.x).toFixed(1)}, ${(s.z - z.centre.z).toFixed(1)}) stojí v překážce`);
    let at = z.entry;
    for (const p of z.path(z.entry, s)) { assert.ok(z.straight(at, p) || Math.hypot(p.x - at.x, p.z - at.z) < 1.5, `${name}: ${s.kind} není dostupné`); at = p; }
    assert.equal(at, s);
  }
});

test('Na náměstí se prodává, sedí i chodí a nikdo neprochází překážkou', () => {
  for (const seed of [3, 8]) {
    const w = world(seed), { sellers, people } = w.town, kinds = new Set(), sat = new Set(); let walked = 0;
    assert.equal(sellers.length, 2); assert.equal(people.filter((p) => p.sit === 1).length, 3);
    run(w, hidden, 360, () => {
      for (const p of people) {
        if (p.arrived) kinds.add(p.spot.kind);
        if (p.sit === 1) { sat.add(p); assert.ok(!p.spot.solid.off); }
        if (p.speed > 0.5) walked++;
        assert.ok(Number.isFinite(p.pos.x + p.pose.thighL + p.lift));
        if (!p.sit) assert.ok(!collide({ x: p.pos.x, z: p.pos.z, y: p.pos.y }, 0.2, 1.7), 'stojí v překážce');
      }
      for (const s of sellers) assert.ok(Math.hypot(s.pos.x - s.place(0).x, s.pos.z - s.place(0).z) < 1.2);
    });
    assert.deepEqual([...kinds].sort(), ['kašna', 'lavička', 'pult']); assert.ok(sat.size >= 4 && walked > 500);
  }
});

test('Před rychlým hráčem každý uskočí a pak se vrátí', () => {
  let tried = 0;
  for (let seed = 1; seed < 9; seed++) {
    const w = world(seed), p = w.town.people[4], spot = p.spot, dir = spot.face + Math.PI / 2, v = 16, pl = player(p.pos.x - Math.sin(dir) * 20, p.pos.z - Math.cos(dir) * 20, Math.sin(dir) * v, Math.cos(dir) * v);
    p.wait = 60; let least = 9;
    run(w, pl, 2.4, () => { pl.pos.addScaledVector(pl.vel, DT); least = Math.min(least, Math.hypot(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z)); });
    assert.ok(least > 0.7, `prošel jím na ${least.toFixed(2)} m`); tried++;
    pl.vel.set(0, 0, 0); run(w, pl, 6);
    assert.ok(Math.hypot(p.pos.x - spot.x, p.pos.z - spot.z) < 0.6, 'nevrátil se');
  }
  assert.equal(tried, 8);
});

test('Turisté dojdou po cestách ke všem cílům a na hradě někdo občas je', (t) => {
  const far = player(480, -480), seen = new Set(); let some = 0, start = 0, n = 0;
  for (let seed = 0; seed < 40; seed++) {
    const { groups } = world(seed * 31 + 2), at = (g) => !g.walking && g.place.id === 'hrad';
    start += groups.some(at);
    for (let k = 0; k < 3600; k++) { for (const g of groups) { g.update(1, far); if (!g.walking) seen.add(g.place.id); } some += groups.some(at); n++; }
  }
  t.diagnostic(`na začátku ${(start / 40).toFixed(2)}, během hry ${(some / n).toFixed(2)}`);
  assert.equal(seen.size, GOALS.length);
  assert.ok(start / 40 > 0.45 && start / 40 < 0.9 && some / n > 0.35 && some / n < 0.75);
});

test('Turisté zblízka jdou po cestě, na hradě se rozejdou po nádvoří a zase vyrazí', () => {
  let castle = 0, trail = 0;
  for (let seed = 0; seed < 30 && (castle < 2 || trail < 3); seed++) {
    const w = world(seed);
    for (const g of w.groups) {
      const pl = player(0, 0), follow = () => { pl.pos.set(g.dot.x + 25, heightAt(g.dot.x + 25, g.dot.z), g.dot.z); };
      g.update(0, pl);
      if (g.walking && trail < 3 && g.length - g.s > 200) {
        trail++; const s = g.s;
        for (let k = 0; k < 90 / DT; k++) { follow(); g.update(DT, pl); for (const p of g.members) assert.ok(pathDist(p.pos.x, p.pos.z) < 4, 'sešel z cesty'); }
        assert.ok(g.s - s > 95, `ušli jen ${(g.s - s).toFixed(0)} m`);
      } else if (!g.walking && g.place.id === 'hrad' && castle < 2) {
        castle++; g.wait = 60;
        for (let k = 0; k < 150 / DT && !g.walking; k++) { follow(); g.update(DT, pl); for (const p of g.members) assert.ok(Math.abs(p.pos.x - CASTLE.x) < 19 && Math.abs(p.pos.z - CASTLE.z) < 21); }
        assert.ok(g.walking, 'z hradu neodešli');
      }
    }
  }
  assert.ok(castle === 2 && trail === 3);
});

test('Chodci obcházejí uličky a neuváznou', () => {
  createYards(new Scene(), new Builder(), new Builder(), new Builder());
  for (const h of TOWN_PLAN.houses) addSolid({ x: h.x, z: h.z, rot: h.rot, hw: h.hw + 0.3, hd: h.hd + 0.3, top: 40 });
  for (const l of TOWN_PLAN.lamps) addSolid({ x: l.x, z: l.z, r: 0.15, top: 40 });
  const { walkers } = world(5), pl = player(TOWN.x, TOWN.z), gone = walkers.map(() => 0);
  for (let t = 0; t < 420; t += DT) walkers.forEach((w, i) => {
    const { x, z } = w.pos; w.tour(DT, pl); gone[i] += Math.hypot(w.pos.x - x, w.pos.z - z);
    assert.ok(ROUTES[i >> 1].some((p) => Math.hypot(p.x - w.pos.x, p.z - w.pos.z) < 4), 'sešel z ulice');
  });
  for (const g of gone) assert.ok(g > 230, `ušel jen ${g.toFixed(0)} m`);
});

test('Nikdo nevisí ve vzduchu ani není zabořený v zemi', () => {
  for (const seed of [2, 9]) {
    const w = world(seed), pl = player(TOWN.x, TOWN.z + 10);
    run(w, pl, 90, () => {
      for (const p of [...w.town.sellers, ...w.town.people, ...w.walkers, ...w.children.out, ...w.groups.filter((g) => g.awake).flatMap((g) => g.members)]) {
        const up = p.pos.y - heightAt(p.pos.x, p.pos.z) + p.lift, ladder = p.spot?.kind === 'žebřík';
        assert.ok(up > -0.75 && up < (ladder ? 1 : 0.6), `${p.constructor.name} ${p.spot?.kind ?? ''} je ${up.toFixed(2)} m nad zemí`);
      }
    });
  }
});

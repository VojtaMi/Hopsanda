import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { COURT, TOWN, heightAt } from '../src/terrain.js';
import { Builder } from '../src/builder.js';
import { addSolid, collide } from '../src/solids.js';
import { LADDER, TOWN_PLAN } from '../src/town.js';
import { createYards } from '../src/yards.js';
import { createPeople } from '../src/people.js';
import { RING } from '../src/children.js';

createYards(new Scene(), new Builder(), new Builder(), new Builder());
for (const h of TOWN_PLAN.houses) addSolid({ ...h, hw: h.hw + 0.3, hd: h.hd + 0.3, top: 40 });
for (const t of TOWN_PLAN.trees) addSolid({ x: t.x, z: t.z, r: 0.24 * t.s, top: 40, noStand: true, tree: true });
addSolid({ x: COURT.tree.x, z: COURT.tree.z, r: 0.38 * COURT.tree.s, top: 40, noStand: true, tree: true });

const DT = 0.05, world = (seed) => createPeople(new Scene(), { seed }).children;
const player = (x, z, vx = 0, vz = 0) => ({ pos: new Vector3(x, heightAt(x, z), z), vel: new Vector3(vx, 0, vz) });
const near = () => player(TOWN.x - 25, TOWN.z - 100), away = () => player(TOWN.x + 200, TOWN.z + 200);
const run = (c, pl, time, each = () => {}) => { for (let t = 0; t < time; t += DT) { c.update(DT, pl, true); each(t); } };
const free = (p) => !collide({ x: p.pos.x, z: p.pos.z, y: p.pos.y }, 0.18, 1.2);

test('Místa dětí i okruh honičky jsou volné a dostupné', () => {
  const { orchard, court } = world(1);
  for (const z of [orchard, court]) for (const s of z.spots) {
    const name = `${s.kind} (${(s.x - TOWN.x).toFixed(1)}, ${(s.z - TOWN.z).toFixed(1)})`;
    assert.ok(z.isFree(s.x, s.z, 0.27), `${name} stojí v překážce`);
    let at = z.entry;
    for (const p of z.path(z.entry, s)) { assert.ok(z.straight(at, p) || Math.hypot(p.x - at.x, p.z - at.z) < 1.5, `${name} není dostupné`); at = p; }
    assert.equal(at, s);
  }
  for (let a = 0; a < 6.28; a += 0.1) for (const r of [RING - 0.9, RING, RING + 0.6]) assert.ok(court.isFree(COURT.tree.x + Math.sin(a) * r, COURT.tree.z + Math.cos(a) * r, 0.27), `okruh ${a.toFixed(1)} / ${r}`);
});

test('Pokaždé je to jiné, ale vždy je někde aspoň jedna dvojice', () => {
  const plans = new Set(), ladder = [0, 0], chase = [0, 0], minder = [0, 0], c = world(4), hide = away(), pl = near();
  for (let k = 0; k < 150; k++) {
    const kids = c.out.filter((p) => p.kid);
    assert.ok(kids.length >= 2 && kids.length <= 5 && c.out.length <= 6);
    plans.add(c.plan.join()); ladder[+kids.some((p) => p.spot?.kind === 'žebřík')]++; chase[+!!c.chase]++; minder[+c.out.includes(c.minder)]++;
    const before = c.plan; c.update(DT, pl, true); assert.equal(c.plan, before, 'přeskupily se před hráčem');
    c.update(DT, hide, true); assert.notEqual(c.plan, before, 'zůstaly stejně');
  }
  assert.ok(plans.size > 6); for (const two of [ladder, chase, minder]) assert.ok(Math.min(...two) > 20, two.join());
});

test('Děti si hrají, jedí a střídají místa, neprojdou překážkou a neuváznou', () => {
  const kinds = new Set(); let catches = 0, chases = 0;
  for (let seed = 0; seed < 8; seed++) {
    const c = world(seed), pl = near(), stuck = new Map(); let last = null;
    run(c, pl, 150, () => {
      if (c.chase !== last) { catches += last?.catches ?? 0; if (c.chase) chases++; last = c.chase; }
      for (const p of c.out) {
        assert.ok(Number.isFinite(p.pos.x + p.lift + p.pose.thighL + p.pose.kneeR + p.pose.armR));
        if (p.arrived) kinds.add(p.spot.kind);
        if (!p.chair) assert.ok(free(p), `${p.spot?.kind} v překážce (${(p.pos.x - TOWN.x).toFixed(1)}, ${(p.pos.z - TOWN.z).toFixed(1)})`);
        const s = p.way.length && !p.chair ? (stuck.get(p) ?? 0) + DT : 0; stuck.set(p, s); assert.ok(s < 45, `${p.spot?.kind} uvázl`);
      }
    });
  }
  for (const k of ['košík', 'tráva', 'strom', 'žebřík']) assert.ok(kinds.has(k), k);
  assert.ok(chases > 3 && catches > 3, `${chases} honiček, ${catches} chycení`);
});

test('Dítě na žebříku stojí oběma nohama na příčkách', () => {
  let c; for (let seed = 0; !c?.out.some((p) => p.spot?.kind === 'žebřík'); seed++) c = world(seed);
  const p = c.out.find((o) => o.spot?.kind === 'žebřík'); run(c, near(), 6);
  const { tree, rot, top, foot, lean, rungs, stand } = LADDER, hip = p.pos.y + p.lift + 0.9 * p.size - heightAt(tree.x, tree.z), out = (p.pos.x - tree.x) * Math.sin(rot) + (p.pos.z - tree.z) * Math.cos(rot);
  for (const [side, k] of [['R', stand], ['L', stand + 1]]) {
    const t = p.pose[`thigh${side}`], n = p.pose[`knee${side}`], s = p.size * p.legs;
    const y = hip - (0.42 * Math.cos(t) + 0.48 * Math.cos(t - n)) * s, z = out - (0.42 * Math.sin(t) + 0.48 * Math.sin(t - n)) * s;
    assert.ok(Math.abs(y - top * k / rungs) < 0.05, `${side} výška ${(y - top * k / rungs).toFixed(3)}`);
    assert.ok(Math.abs(z - (foot - (foot - lean) * k / rungs)) < 0.12, `${side} vodorovně ${(z - (foot - (foot - lean) * k / rungs)).toFixed(3)}`);
  }
});

test('Před hráčem děti uhnou i při honičce', () => {
  let c; for (let seed = 0; !c?.chase; seed++) c = world(seed);
  const pl = player(COURT.tree.x + RING, COURT.tree.z); let least = 9;
  c.chase.time = 60;
  run(c, pl, 30, (t) => { for (const p of c.chase.kids) { if (t > 1) least = Math.min(least, Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z)); assert.ok(free(p)); } });
  assert.ok(least > 0.6, `prošly hráčem na ${least.toFixed(2)} m`);
  assert.ok(c.chase.catches > 0, 'honička se zasekla');
});

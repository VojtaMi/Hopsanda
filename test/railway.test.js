import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { VIADUCT, heightAt, pathPoints } from '../src/terrain.js';
import { MOUTHS, RAIL, RAIL_Y as Y, STATION, railAt } from '../src/railplan.js';
import { collide, groundAt } from '../src/solids.js';
import { createViaduct } from '../src/viaduct.js';
import { BRIDGE, CROSSING, createRailway } from '../src/railway.js';
import { createTrain } from '../src/train.js';
import { Player } from '../src/player.js';
import { Builder } from '../src/builder.js';
import { createStation, timetable } from '../src/station.js';

const scene = new Scene();
createViaduct(scene); createRailway(scene); createStation(new Builder(), new Builder(), new Builder());
const honks = [];
const train = createTrain(scene, { horn(kind, at) { honks.push({ kind, z: at.z }); } });
const open = RAIL.filter((p) => p.s > MOUTHS[0] + 1 && p.s < MOUTHS[1] - 1);
const body = (x, z, y) => ({ pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true });

test('Po celé trati jde přejít od tunelu k tunelu', () => {
  for (const { x, z, s } of open) {
    assert.ok(Math.abs(groundAt(x, z, Y + 0.3) - Y) < 0.1, `výška na ${s}: ${groundAt(x, z, Y + 0.3)}`);
    assert.equal(collide({ x, y: Y, z }, 0.4), null, `překážka na ${s}`);
  }
});

test('Oblouk je dost pozvolný', () => {
  for (let s = 560; s < MOUTHS[1]; s += 2) assert.ok(Math.abs(railAt(s + 10).yaw - railAt(s).yaw) < 10 / 50, `ostrý oblouk na ${s}`);
});

test('Nad tunely je kopec, který vlak schová', () => {
  for (const p of RAIL) if (p.s < MOUTHS[0] - 6 || p.s > MOUTHS[1] + 6) for (const side of [-1.5, 0, 1.5]) {
    const { yaw } = railAt(p.s);
    assert.ok(heightAt(p.x + Math.cos(yaw) * side, p.z - Math.sin(yaw) * side) > Y + 4.5, `nízko na ${p.s}`);
  }
});

test('Pod mostem jde po zelené projít', () => {
  let passed = 0;
  for (const pts of pathPoints) for (const p of pts) {
    if (!RAIL.some((r) => r.s > BRIDGE[0] && r.s < BRIDGE[1] && Math.hypot(r.x - p.x, r.z - p.z) < 6)) continue;
    const y = heightAt(p.x, p.z);
    assert.ok(Y - 1.7 - y > 3.5); assert.equal(collide({ x: p.x, y, z: p.z }, 0.4), null, `překážka na ${p.x}, ${p.z}`);
    passed++;
  }
  assert.ok(passed > 2);
});

const clear = () => { for (let i = 0; i < 9000 && train.out(); i++) train.update(0.05); };
for (const { def } of train.sets) for (const dir of [1, -1]) test(`${def.name} (${dir > 0 ? 'na jih' : 'na sever'}) projede a sveze hráče na střeše každého vozu`, () => {
  clear(); train.dir = dir; train.go(def.id); train.update(0.001);
  for (const c of train.cars) assert.ok(c.solid.off === false && heightAt(c.x, c.z) > Y + 4, 'vlak se objevil venku');
  while (train.dir > 0 ? train.s < 250 : train.s > 800) train.update(0.05);
  const riders = train.cars.map((c) => ({ c, p: body(c.x, c.z, c.solid.top(0, 0)) }));
  for (const { c, p } of riders) { // každý zvlášť, ať se neovlivní
    for (let i = 0; i < 100; i++) { p.pos.x = i ? p.pos.x : c.x; p.pos.z = i ? p.pos.z : c.z; train.update(0.05, p); train.board(p); }
    assert.ok(Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 0.05, 'hráč sjel'); train.ride = null;
  }
  clear(); assert.equal(train.out(), false); assert.equal(train.dir, -dir);
});

test('Vlaky jezdí náhodně a vždy s pauzou, časem se objeví všechny', () => {
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    clear(); train.go(); train.update(0.001); clear();
    assert.ok(train.wait >= 119 && train.wait <= 270); seen.add(train.def.id);
  }
  assert.equal(seen.size, train.sets.length);
});

test('Skok na jedoucím vlaku dopadne na stejné místo střechy', () => {
  for (const dt of [0.012, 0.007]) {
    clear(); train.dir = 1; train.go('bemu'); train.update(0.001);
    while (train.s < 300) train.update(0.05);
    const [c] = train.cars, p = new Player(new Scene(), { jump() {}, land() {}, step() {} });
    p.setCharacter('kobylka'); p.pos.set(c.x, Y + 3.72, c.z); p.resetMotion(); p.grounded = true; p.vel.z = train.v;
    let air = 0;
    for (let i = 0; i < 4 / dt; i++) {
      const now = i * dt, held = now > 0.5 && now < 0.7;
      train.update(dt, p); p.update({ x: 0, z: 0, sprint: false, jump: held, now }, dt); train.board(p); air += !p.grounded;
    }
    assert.ok(air > 20, 'neskočil'); assert.ok(p.grounded && Math.abs(p.pos.y - Y - 3.72) < 0.1, `výška ${p.pos.y}`);
    assert.ok(Math.abs(p.pos.z - c.z) < 1.5, `posun ${p.pos.z - c.z}`); train.ride = null;
  }
});

test('Před hráčem na kolejích vlak přibrzdí a jen ho odstrčí', () => {
  clear(); train.dir = 1; train.go('nakladni'); train.update(0.05);
  const p = body(VIADUCT.x, -200, Y);
  for (let i = 0; i < 1200 && p.pos.z < -190; i++) { train.update(0.05, p); collide(p.pos, 0.36); }
  assert.ok(train.v < 3, `rychlost ${train.v}`); assert.ok(p.pos.z >= -190);
});

test('Kola jsou slyšet z nejbližšího vozu a houkačka při průjezdu klesne', () => {
  clear(); train.dir = 1; train.go('nakladni'); train.update(0.001);
  while (train.s < 300) train.update(0.05);
  const last = train.cars.at(-1), { body: at } = train.hear({ x: last.x + 5, y: Y + 1, z: last.z }, 0);
  assert.ok(Math.hypot(at.x - last.x, at.z - last.z) < 0.1, 'zvuk není od posledního vozu');
  const ear = { x: VIADUCT.x + 5, y: Y + 1, z: -60 }, bends = [];
  for (let i = 0; i < 1200 && train.pos.z < 0; i++) { train.update(0.02); bends.push([train.pos.z, train.hear(ear, 0.02).bend]); }
  const near = (z) => bends.find(([p]) => p > z)[1];
  assert.ok(near(-100) > 35 && near(-100) < 70, `přijíždí ${near(-100)}`); assert.ok(near(-20) < -35 && near(-20) > -70, `odjíždí ${near(-20)}`);
  for (let i = 0; i < 100; i++) { train.update(0.02); train.hear(train.pos.clone(), 0.02); }
  assert.ok(Math.abs(train.hear(train.pos.clone(), 0.02).bend) < 1, 'na vlaku se tón mění');
});

test('Každý vlak houká jednou, před přejezdem', () => {
  for (const { def } of train.sets) for (const dir of [1, -1]) {
    clear(); honks.length = 0; train.dir = dir; train.go(def.id); train.update(0.05); clear();
    assert.equal(honks.length, 1, `${def.name} houkal ${honks.length}krát`); assert.equal(honks[0].kind, def.horn);
    const before = (CROSSING.z - honks[0].z) * dir, leaving = dir < 0 && def.stops; // ze zastávky houká až při odjezdu
    assert.ok(leaving ? before > 4 && before < 22 : before > 40 && before < 80, `před přejezdem ${before}`);
  }
});

test('V zastávce staví osobní vlaky, přejezd nechají volný a nákladní projede', () => {
  for (const { def, total } of train.sets) for (const dir of [1, -1]) {
    clear(); train.dir = dir; train.go(def.id); train.update(0.001);
    const plan = train.next(); let time = 0, stood = 0, arrived = 0, hardest = 0;
    while (train.out() && train.def === def && time < 300) {
      const v = train.v; train.update(0.02); time += 0.02;
      if (train.halt > 0) { arrived ||= time; stood += 0.02; const north = RAIL[0].z + train.s - total; assert.ok(north > CROSSING.z + 3, 'stojí na přejezdu'); assert.ok(north < STATION.z1 - 10); assert.equal(train.next().here, true); }
      else if (v > 0.3) hardest = Math.max(hardest, (v - train.v) / 0.02);
    }
    assert.equal(stood > 0, !!def.stops, def.name);
    if (def.stops) { assert.ok(Math.abs(stood - 15) < 0.2, `stál ${stood}`); assert.ok(Math.abs(arrived - plan.seconds) < 4, `řád ${plan.seconds}, přijel ${arrived}`); assert.ok(hardest < 1.6, `brzdil ${hardest}`); }
  }
});

test('Hráč na nástupišti vlaku nepřekáží a stojící vlak na nikoho netroubí', () => {
  clear(); train.dir = -1; train.go('motoracek'); train.update(0.001);
  const edge = body(STATION.x - 1.85, STATION.z0 + 5, Y + 0.5), onCrossing = body(VIADUCT.x, CROSSING.z, Y); honks.length = 0;
  while (!(train.halt > 0)) train.update(0.02, edge);
  while (train.halt > 2) train.update(0.02, onCrossing);
  assert.equal(honks.length, 0);
  for (let i = 0; i < 150; i++) train.update(0.02, onCrossing);
  assert.ok(honks.length >= 1 && train.v <= 2.3, 'nerozjel se opatrně');
});

test('Přes bedny a střechu přístřešku se na vlak dostane i Včela', () => {
  clear(); train.dir = 1; train.go('motoracek'); train.update(0.001); while (!(train.halt > 0)) train.update(0.02);
  const p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter('vcela');
  const hop = (from, to, y) => { // rozjezd a skok z místa na místo
    for (let run = 0; run < 14; run++) for (let wait = 0; wait < 40; wait += 4) {
      const dx = to[0] - from[0], dz = to[1] - from[1], l = Math.hypot(dx, dz);
      p.pos.set(from[0], from[2], from[1]); p.resetMotion(); p.settle(); p.vel.set(dx / l * run * 0.6, 0, dz / l * run * 0.6);
      for (let i = 0; i < 130; i++) { const now = 100 * run + wait + i * 0.012; p.update({ x: 0, z: 0, sprint: false, jump: i >= wait && i < wait + 6, now }, 0.012); if (p.grounded && Math.abs(p.pos.y - y(p.pos)) < 0.25 && i > wait + 8) return true; }
    }
    return false;
  };
  const near = (h) => () => Y + h, hut = [-35.9, -283.5];
  assert.ok(hop([-35.8, -279.75, Y + 1.55], [hut[0], hut[1]], near(2.8)), 'z bedny na střechu');
  assert.ok(hop([-35.2, -283.5, Y + 2.83], [STATION.x, -283.5], near(3.6)), 'ze střechy na vlak');
});

test('Jízdní řád mluví česky', () => {
  const def = { name: 'Motoráček', stops: true }, say = (o) => timetable({ def, dir: 1, here: false, seconds: 0, ...o })[1];
  assert.equal(say({ seconds: 12 }), 'Pojede na jih za chvíli'); assert.equal(say({ seconds: 62 }), 'Pojede na jih asi za minutu');
  assert.equal(say({ seconds: 130, dir: -1 }), 'Pojede na sever asi za 2 minuty'); assert.equal(say({ seconds: 300 }), 'Pojede na jih asi za 5 minut');
  assert.equal(say({ here: true }), 'Stojí v zastávce, jede na jih'); assert.match(say({ def: { name: 'Nákladní vlak' } }), /nezastavuje/);
});

test('První vlak je náhodný: čas, druh i směr', () => {
  const first = Array.from({ length: 60 }, () => createTrain(new Scene()));
  for (const t of first) { assert.equal(t.out(), false); assert.ok(t.wait >= 30 && t.wait <= 270); }
  assert.equal(new Set(first.map((t) => t.dir)).size, 2); assert.ok(new Set(first.map((t) => t.def.id)).size > 1);
});

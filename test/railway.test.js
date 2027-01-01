import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { VIADUCT, heightAt, pathPoints } from '../src/terrain.js';
import { MOUTHS, RAIL, RAIL_Y as Y, railAt } from '../src/railplan.js';
import { collide, groundAt } from '../src/solids.js';
import { createViaduct } from '../src/viaduct.js';
import { BRIDGE, createRailway } from '../src/railway.js';
import { createTrain } from '../src/train.js';

const scene = new Scene();
createViaduct(scene); createRailway(scene);
const train = createTrain(scene);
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

test('Vlak projede tam i zpět a sveze hráče na střeše', () => {
  train.go(); train.update(0.05);
  while (train.s < 300) train.update(0.05);
  const car = train.cars[0], rider = body(car.x, car.z, Y + 3.72);
  for (let i = 0; i < 600; i++) train.update(0.05, rider);
  assert.ok(Math.hypot(rider.pos.x - car.x, rider.pos.z - car.z) < 0.3, 'hráč sjel');
  assert.ok(rider.pos.z > VIADUCT.z0 + 300);
  for (let i = 0; i < 4000 && train.out(); i++) train.update(0.05);
  assert.equal(train.out(), false); assert.equal(train.dir, -1);
  train.go(); train.update(0.05);
  for (let i = 0; i < 4000 && train.out(); i++) train.update(0.05);
  assert.equal(train.dir, 1);
});

test('Před hráčem na kolejích vlak přibrzdí a jen ho odstrčí', () => {
  train.go(); train.update(0.05);
  const p = body(VIADUCT.x, -200, Y);
  for (let i = 0; i < 1200 && p.pos.z < -190; i++) { train.update(0.05, p); collide(p.pos, 0.36); }
  assert.ok(train.v < 3, `rychlost ${train.v}`); assert.ok(p.pos.z >= -190);
});

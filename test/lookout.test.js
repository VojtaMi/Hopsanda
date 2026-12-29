import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Builder } from '../src/builder.js';
import { LOOKOUT } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';
import { FLOORS, LADDER, createLookout } from '../src/lookout.js';
import { Player } from '../src/player.js';

createLookout(new Builder());
const X = LOOKOUT.x - 7, Z = LOOKOUT.z, [low, high] = FLOORS;
const spawn = (x, z, y) => {
  const p = new Player(new Scene(), { jump() {}, land() {}, step() {} });
  p.setCharacter('kobylka'); p.respawn(x, z); if (y) p.pos.y = y;
  return p;
};

test('Vyhlídka z úkolu leží na horní podlaze', () => assert.equal(groundAt(X, Z), high.y));

test('Kobylka vyskáče na první i druhé patro', () => {
  // z hranice dřeva: krátké nabití na první patro, plné rovnou na druhé
  for (const [x, z, y, dx, dz, goal, charge] of [[X - 0.5, Z + 4.1, 0, 0, -1, low.y, 0.3], [X - 0.5, Z + 4.1, 0, 0, -1, high.y, 0.7]]) {
    const p = spawn(x, z, y); let t = 0, best = false;
    for (; t < 5 && !best; t += 0.01) {
      p.update({ x: p.pos.y > goal - 0.5 ? dx * 0.6 : 0, z: p.pos.y > goal - 0.5 ? dz * 0.6 : 0, jump: t < charge, now: t }, 0.01);
      best = p.grounded && Math.abs(p.pos.y - goal) < 0.01;
    }
    assert.ok(best, `nedoskočila na ${(goal - p.pos.y).toFixed(1)} m`);
  }
});

test('Zábradlí horního patra chůzi zastaví, u žebříku je průchod', () => {
  for (const [dx, dz, stays] of [[-1, 0, true], [0, 1, true], [0, -1, true], [1, 0, false]]) {
    const p = spawn(X, Z, high.y);
    for (let i = 0; i < 200; i++) p.update({ x: dx * 0.4, z: dz * 0.4 }, 0.01);
    assert.equal(p.pos.y === high.y, stays, `směr ${dx}, ${dz}`);
  }
});

test('Žebřík stojí na zemi a končí u horní podlahy', () => {
  assert.ok(Math.abs(groundAt(LADDER.x0 + 0.1, LADDER.z, LADDER.y0) - LADDER.y0) < 0.15);
  assert.equal(LADDER.y1, high.y);
});

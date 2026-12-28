import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { addSolid } from '../src/solids.js';
import { heightAt, pathPoints } from '../src/terrain.js';

// Kmen napříč cestou u startu a nízký dlouhý stupeň na jiném místě cesty.
const path = pathPoints[0];
const place = (i) => { const a = path[i], b = path[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: a.x, z: a.z, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; };
const log = place(70), step = place(100), y = heightAt(log.x, log.z), ys = heightAt(step.x, step.z);
addSolid({ x: log.x, z: log.z, rot: Math.atan2(log.dx, log.dz) + Math.PI / 2, hw: 0.45, hd: 3, top: (lx) => y + 0.3 + 0.45 * Math.sqrt(Math.max(0, 1 - (lx / 0.45) ** 2)) });
addSolid({ x: step.x, z: step.z, r: 6, top: ys + 0.45 });

function ride({ x, z, dx, dz }, speed, fps, from, to, id = 'vcela') {
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {} }), dt = 1 / fps;
  player.setCharacter(id); player.respawn(x - dx * from, z - dz * from); player.animate(dt);
  let air = 0, apex = 0, jolt = 0, shown = player.model.root.position.y;
  for (let i = 0; i < 6 * fps; i++) {
    player.vel.x = dx * speed; player.vel.z = dz * speed;
    player.update({ x: dx, z: dz }, dt);
    const { pos } = player, along = (pos.x - x) * dx + (pos.z - z) * dz, ground = heightAt(pos.x, pos.z);
    assert.ok(pos.y >= ground - 1e-6);
    if (!player.grounded) air += dt;
    apex = Math.max(apex, pos.y - ground);
    jolt = Math.max(jolt, player.model.root.position.y - shown); shown = player.model.root.position.y;
    if (along > to) return { air, apex, jolt, grounded: player.grounded };
  }
  assert.fail('překážka kolo zastavila');
}

for (const fps of [60, 100]) test(`Jednokolka přes kmen letí obloukem a rychlejší dál (${fps} FPS)`, () => {
  const slow = ride(log, 4, fps, 4, 9), mid = ride(log, 10, fps, 4, 14), fast = ride(log, 18, fps, 4, 24);
  console.log(slow, mid, fast);
  assert.ok(slow.air > 0.12 && mid.air > 0.3 && mid.air < 0.8 && fast.air >= mid.air - 0.05);
  assert.ok(mid.apex > 0.8 && fast.apex < 2);
  assert.ok(mid.jolt < 0.45, `trhnutí ${mid.jolt}`);
  assert.ok(slow.grounded && mid.grounded && fast.grounded);
});

test('Na plochém stupni kolo neposkakuje', () => {
  const { air } = ride(step, 6, 100, 8, 4);
  assert.ok(air < 0.35, `ve vzduchu ${air}`);
});

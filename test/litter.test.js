import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Litter } from '../src/litter.js';
import { grassAt, heightAt, litterAt, pathDist, screeAt, screePoint } from '../src/terrain.js';
import { rng } from '../src/utils.js';

function find(ok) { for (let x = -450; x < 450; x += 7) for (let z = -450; z < 450; z += 7) if (ok(x, z)) return { x, y: heightAt(x, z), z }; }
const leaves = find((x, z) => litterAt(x, z).leaf > 0.95), needles = find((x, z) => litterAt(x, z).needle > 0.95);
const path = find((x, z) => pathDist(x, z) < 0.8), meadow = find((x, z) => grassAt(x, z) > 0.95 && litterAt(x, z).leaf + litterAt(x, z).needle < 0.01);
const make = () => new Litter(new Scene(), rng(5)), go = { x: 10, z: 0 };

test('Listí víří v listnatém lese, jehličí v jehličnatém, na cestě a louce nic', () => {
  for (const [p, size] of [[leaves, 0.14], [needles, 0.15]]) {
    const l = make();
    assert.ok(l.kick(p, go, 20) > 15);
    assert.ok(l.bits.filter((b) => b.life > 0).every((b) => b.kind.size[1] === size));
  }
  assert.equal(make().kick(path, go, 50), 0);
  assert.equal(make().kick(meadow, go, 50), 0);
  const blades = make().kick(meadow, go, 40, { ring: 2, blades: true });
  assert.ok(blades > 0 && blades < 25, `${blades} stébel`);
});
test('Na kmenu nebo střeše se nic nezvedne', () => {
  assert.equal(make().kick({ ...leaves, y: leaves.y + 1 }, go, 30), 0);
});
test('Kolo víří víc v rychlosti a v zatáčce', () => {
  const count = (vx, turn) => { const l = make(); let n = 0; for (let i = 0; i < 120; i++) n += l.roll(leaves, { x: vx, z: 0 }, turn, 1 / 60); return n; };
  const slow = count(3, 0), fast = count(18, 0), bend = count(18, 1);
  assert.ok(slow < 12 && fast > 35 && bend > fast * 1.5, `${slow}, ${fast}, ${bend}`);
});
test('Lístky zůstanou nízko, dopadnou na zem a zmizí', (t) => {
  for (const p of [leaves, needles]) {
    const l = make(); let high = 0, time = 0;
    l.kick(p, go, 40, { ring: 2.5 });
    for (; time < 8 && (time === 0 || l.alive); time += 1 / 60) {
      l.update(1 / 60);
      for (const b of l.bits) if (b.life > 0) { const h = b.p.y - heightAt(b.p.x, b.p.z); high = Math.max(high, h); assert.ok(h > -0.05); }
    }
    t.diagnostic(`nejvýš ${high.toFixed(2)} m, zmizí za ${time.toFixed(1)} s`);
    assert.ok(high > 0.1 && high < 1.6 && time < 5);
    l.update(1 / 60); assert.equal(l.mesh.visible, false);
  }
});
test('V suti nelétá listí, ale kamínky', () => {
  for (const side of [-0.5, 0, 0.5]) {
    const { x, z } = screePoint(0.5, side), l = make();
    if (screeAt(x, z) < 0.95) continue;
    const n = l.kick({ x, y: heightAt(x, z), z }, go, 60), flying = l.bits.filter((b) => b.life > 0);
    assert.ok(n > 8 && n < 45, `${n}`);
    assert.ok(flying.every((b) => b.kind.fall === 9.8));
  }
  const { x, z } = screePoint(0.5, 0);
  assert.ok(screeAt(x, z) > 0.95 && litterAt(x, z).leaf < 0.05);
});

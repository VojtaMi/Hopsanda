import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createScree } from '../src/scree.js';
import { Basking, Lizard, PERCHES } from '../src/lizard.js';
import { heightAt, screePoint } from '../src/terrain.js';
import { rng } from '../src/utils.js';

createScree(new Scene(), { value: 0 });
const DT = 1 / 60, away = { x: 0, y: 0, z: 0 };

test('Ještěrka zůstává na vršku balvanu a většinou se nehýbe', () => {
  assert.ok(PERCHES.length >= 8, `${PERCHES.length}`);
  let still = 0, all = 0, ran = 0;
  PERCHES.forEach((rock, i) => {
    const l = new Lizard(rng(i + 1)); l.appear(rock);
    for (let t = 0; t < 45; t += DT) {
      l.update(DT, away); all++;
      if (l.speed < 0.05) still++; else ran++;
      assert.ok(Math.hypot(l.pos.x - rock.x, l.pos.z - rock.z) < rock.r * 0.68);
      assert.ok(Math.abs(l.pos.y - rock.y - rock.r) < 1e-6);
    }
  });
  assert.ok(still / all > 0.8 && ran > 0, `${still / all}`);
});

test('Před hráčem do dvou vteřin zmizí mezi kameny, z jakékoli strany', () => {
  PERCHES.forEach((rock, i) => { for (let k = 0; k < 8; k++) {
    const l = new Lizard(rng(i * 8 + k)); l.appear(rock);
    const a = k * 0.785, at = (d) => ({ x: l.pos.x + Math.sin(a) * d, y: l.pos.y, z: l.pos.z + Math.cos(a) * d });
    l.update(DT, at(5.2)); assert.equal(l.mode, 'sluní se');
    const player = at(3.9); let t = 0, jump = 0;
    for (; t < 2 && !l.hidden; t += DT) { const y = l.pos.y; l.update(DT, player); jump = Math.max(jump, Math.abs(l.pos.y - y)); }
    assert.ok(l.hidden, `balvan ${i}, směr ${k}`);
    assert.ok(l.pos.y < heightAt(l.pos.x, l.pos.z) && jump < 0.15, `skok ${jump}`);
    assert.ok(Math.hypot(l.pos.x - player.x, l.pos.z - player.z) > 3.9);
  } });
});

test('Ukáže se jen občas, daleko od hráče a nejvýš dvě', () => {
  const { x, z } = screePoint(-0.25, 0), player = { x, y: heightAt(x, z), z };
  let shown = 0, time = 0, visits = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const b = new Basking(rng(seed)); let was = false;
    for (let t = 0; t < 600; t += 0.05) {
      b.update(0.05, player);
      const on = b.lizards.filter((l) => !l.hidden); time++;
      if (on.length) shown++;
      if (on.length && !was) { visits++; for (const l of on) assert.ok(Math.hypot(l.pos.x - x, l.pos.z - z) > 12); }
      was = on.length > 0;
    }
    b.update(0.05, away); assert.ok(b.lizards.every((l) => l.hidden)); // s odchodem hráče zmizí
  }
  assert.ok(visits >= 20 && shown / time < 0.65, `${visits} ${shown / time}`);
});

const rock = PERCHES[Math.floor(PERCHES.length / 2)], l0 = Math.hypot(rock.x + 340, rock.z + 70);
// 13 m níž po svahu, pohledem nahoru na balvan
const spot = { x: rock.x + (rock.x + 340) / l0 * 13, z: rock.z + (rock.z + 70) / l0 * 13 }; spot.y = heightAt(spot.x, spot.z);
const toward = { x: (rock.x - spot.x) / 13, z: (rock.z - spot.z) / 13 }, back = { x: -toward.x, z: -toward.z };

test('Kdo se na suť déle dívá, tomu ještěrka vyleze před očima', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const b = new Basking(rng(seed)); b.wait = 1e9;
    let t = 0;
    for (; t < 5; t += DT) { b.update(DT, spot, toward); assert.ok(b.lizards.every((l) => l.hidden)); }
    for (; t < 8 && b.lizards.every((l) => l.hidden); t += DT) b.update(DT, spot, toward);
    const l = b.lizards.find((o) => !o.hidden);
    assert.ok(l && l.mode === 'vylézá', `za ${t} s nic`);
    const dx = l.rock.x - spot.x, dz = l.rock.z - spot.z;
    assert.ok((dx * toward.x + dz * toward.z) / Math.hypot(dx, dz) > 0.9);
    let runs = 0, still = true;
    for (let k = 0; k < 20; k += DT) { b.update(DT, spot, toward); if (still && l.speed > 0.5) runs++; still = l.speed < 0.05 || still && l.speed < 0.5; }
    assert.equal(runs, 4); assert.ok(l.pos.y < l.rock.y + l.rock.r * 0.9);
    assert.equal(l.mode, 'na stěně'); assert.equal(l.fade, 1);
    const n = l.wall.normal; // hřbetem k hráči
    assert.ok((n.x * (spot.x - l.pos.x) + n.y * (spot.y + 1.7 - l.pos.y) + n.z * (spot.z - l.pos.z)) / Math.hypot(spot.x - l.pos.x, spot.y + 1.7 - l.pos.y, spot.z - l.pos.z) > 0.5);
    const close = { x: l.pos.x + dx * -0.2, y: l.pos.y, z: l.pos.z + dz * -0.2 };
    let k = 0; for (; k < 3 && !l.hidden; k += DT) l.update(DT, close);
    assert.ok(l.hidden, 'neutekla ze stěny');
  }
});

test('Kdo se dívá jinam nebo ji nedávno viděl, tomu nevyleze', () => {
  const away = new Basking(rng(3)); away.wait = 1e9;
  for (let t = 0; t < 30; t += DT) away.update(DT, spot, back);
  assert.ok(away.lizards.every((l) => l.hidden));
  const b = new Basking(rng(4)); b.wait = 1e9;
  for (let t = 0; t < 12; t += DT) b.update(DT, spot, toward);
  assert.ok(b.unseen < 1);
  b.lizards.forEach((l) => { l.hidden = true; }); b.wait = 1e9;
  for (let t = 0; t < 50; t += DT) { b.update(DT, spot, toward); assert.ok(b.lizards.every((l) => l.hidden)); }
  for (let t = 0; t < 15; t += DT) b.update(DT, spot, toward);
  assert.ok(b.lizards.some((l) => !l.hidden));
});

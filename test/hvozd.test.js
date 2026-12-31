import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, PlaneGeometry, Scene, Vector3 } from 'three';
import { HVOZD, LODGE, TOWER, createBeside, createHvozd, hvozdHeight, onHvozd } from '../src/hvozd.js';
import { farHeight } from '../src/farwoods.js';
import { HALF, createTerrain, heightAt, rawHeight } from '../src/terrain.js';

/** Hrubé kopce jako ve hře. */
function hills(cells) {
  const far = new PlaneGeometry(6000, 6000, cells, cells).rotateX(-Math.PI / 2), p = far.attributes.position;
  for (let k = 0; k < p.count; k++) p.setY(k, rawHeight(p.getX(k), p.getZ(k)));
  return far;
}
for (const cells of [150, 90]) test(`Věž i bouda na Hvozdu stojí na zemi, síť ${cells}`, () => {
  const far = hills(cells), full = far.index.count;
  const [ground, houses] = createHvozd(far, 6000, cells, rawHeight, (x, z, h, out) => out.set(0)).children;
  assert.ok(far.index.count < full, 'hrubá síť má pod kopcem díru');
  const p = ground.geometry.attributes.position, h = houses.geometry.attributes.position, v = new Vector3();
  for (const [name, at] of Object.entries({ TOWER, LODGE })) {
    const x = HVOZD.x + at.x, z = HVOZD.z + at.z;
    let foot = Infinity, near = 0;
    for (let k = 0; k < h.count; k++) { v.fromBufferAttribute(h, k); if (Math.hypot(v.x - x, v.z - z) < 25) foot = Math.min(foot, v.y); }
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      if (Math.hypot(v.x - x, v.z - z) > 20) continue;
      near++;
      assert.ok(v.y > foot && v.y < hvozdHeight(x, z, rawHeight) + 1, `${name}: země ${v.y}, pata ${foot}`);
    }
    assert.ok(near > 3);
  }
});
test('Hvozd na okraji navazuje na okolní kopce', () => {
  for (let a = 0; a < 6.28; a += 0.1) {
    const x = HVOZD.x + Math.cos(a) * 461, z = HVOZD.z + Math.sin(a) * 386;
    assert.equal(hvozdHeight(x, z, rawHeight), rawHeight(x, z));
  }
});
test('Les na sousedním hřebeni navazuje na Hvozd a nezasahuje do něj', () => {
  const m = new Matrix4(), v = new Vector3(), ground = farHeight(hills(150), 6000, 150);
  let count = 0;
  for (const mesh of createBeside(ground).children) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m); v.setFromMatrixPosition(m); count++;
    assert.ok(!onHvozd(v.x, v.z) && v.z < -HALF && Math.abs(v.y - ground(v.x, v.z)) < 0.01);
  }
  assert.ok(count > 300 && count < 2500, `${count} stromků`);
});
for (const cells of [150, 90]) test(`Hrubé kopce neprorazí hratelnou krajinu, síť ${cells}`, () => {
  const scene = new Scene();
  createTerrain(scene, cells);
  let far;
  scene.traverse((o) => { if (o.geometry?.attributes.position.count === (cells + 1) ** 2) far = o.geometry; });
  const ground = farHeight(far, 6000, cells);
  for (let x = -495; x <= 495; x += 5) for (let z = -495; z <= 495; z += 5) assert.ok(ground(x, z) < heightAt(x, z), `${x}, ${z}: ${ground(x, z)} nad ${heightAt(x, z)}`);
});

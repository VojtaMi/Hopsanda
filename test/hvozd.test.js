import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, PlaneGeometry, Vector3 } from 'three';
import { HVOZD, LODGE, TOWER, createHvozd, hvozdHeight, onHvozd } from '../src/hvozd.js';
import { createSkyline } from '../src/farwoods.js';
import { HALF, rawHeight } from '../src/terrain.js';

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
test('Stromky na obzoru nerostou v hratelné krajině ani na Hvozdu', () => {
  const m = new Matrix4(), v = new Vector3();
  let count = 0;
  for (const mesh of createSkyline(hills(150), 6000, 150, [{ x: 208, y: 104, z: -235 }, { x: -170, y: 25, z: 60 }], onHvozd).children) for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m); v.setFromMatrixPosition(m); count++;
    assert.ok(Number.isFinite(v.y) && Math.max(Math.abs(v.x), Math.abs(v.z)) > HALF && !onHvozd(v.x, v.z));
  }
  assert.ok(count > 500 && count < 6000, `${count} stromků`);
});

// Skalní věže kolem divadla: osamělé pískovcové sloupy, stejné vrstvy a mech jako skála nad jevištěm.
import * as THREE from 'three';
import { createLod } from './lod.js';
import { addSolid } from './solids.js';
import { heightAt } from './terrain.js';
import { boulder, pine, pineMaterial } from './theatre.js';
import { TOWERS, TOWER_PINES } from './towerplan.js';

/** Obrys věže podle poměrné výšky: rozšířená pata, nad ní pás a nahoře hlava zpátky na plný poloměr. */
const waist = (t) => 1 + 0.16 * Math.max(0, 1 - t * 5) - 0.17 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.1) / 0.75)));

function mass(list, cx, y, cz, seed, simple) {
  const pos = [], col = [], g = new THREE.BufferGeometry();
  list.forEach(({ x, z, r, h }, i) => { const foot = heightAt(x, z) - y, from = pos.length; boulder(pos, col, { u: x - cx, v: z - cz, r, h }, seed + i * 13, simple ? 7 : 13, simple, h > 6 ? waist : undefined); for (let k = from + 1; k < pos.length; k += 3) pos[k] += foot; });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

export function createTowers(scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), up = new THREE.Vector3(0, 1, 0);
  const lods = TOWERS.map((list, k) => {
    const x = list.reduce((s, t) => s + t.x, 0) / list.length, z = list.reduce((s, t) => s + t.z, 0) / list.length, y = heightAt(x, z);
    for (const t of list) { const top = heightAt(t.x, t.z) + t.h; addSolid({ x: t.x, z: t.z, r: t.r, top: (d) => top - 0.04 - Math.max(0, d - 0.6) * 1.1 - Math.max(0, d - 0.86) * 2.8 }); }
    return createLod(scene, mass(list, x, y, z, 211 + k * 50, false), mass(list, x, y, z, 211 + k * 50, true), mat, [new THREE.Matrix4().makeTranslation(x, y, z)], 90);
  });
  for (const { x, z, s } of TOWER_PINES) addSolid({ x, z, r: 0.34 * s, top: heightAt(x, z) + 11 * s, noStand: true, tree: true });
  lods.push(createLod(scene, pine(false), pine(true), pineMaterial(), TOWER_PINES.map(({ x, z, s, turn }) => new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(up, turn), new THREE.Vector3(s, s, s))), 70));
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); } };
}

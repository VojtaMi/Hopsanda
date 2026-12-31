// Lesy na vzdálených kopcích: společné barvy a nejjednodušší stromky, ať k sobě obzor ladí.
import * as THREE from 'three';
import { lerp, smooth, fbm, rng } from './utils.js';

const MEADOW = new THREE.Color(0.14, 0.17, 0.05), WOOD = new THREE.Color(0.03, 0.055, 0.028), LEAF = new THREE.Color(0.06, 0.072, 0.028);
/** Kde na vzdálených kopcích roste les, 0–1. */
export const woodland = (x, z) => smooth(0.42, 0.5, fbm(x / 260, z / 260, 3));
/** Podíl listnáčů v lese, 0–1. */
export const leafy = (x, z) => smooth(0.5, 0.64, fbm(x / 75 + 15, z / 45 + 33, 3));

const wood = new THREE.Color();
/** Zbarví zem: louka přejde do lesa podle woods. amount je síla celého nátěru. */
export function paintWoods(x, z, woods, amount, out) {
  wood.copy(WOOD).lerp(LEAF, leafy(x, z));
  return out.lerp(MEADOW, amount * (1 - woods)).lerp(wood, amount * woods);
}

/** Vysadí stromky na místa { x, y, z, s, turn, shade, leaf }. */
export function plant(spots) {
  const shapes = [new THREE.ConeGeometry(4.3, 15, 5, 1, true).translate(0, 6, 0), new THREE.SphereGeometry(5.4, 5, 2, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 1.15, 1).translate(0, 4.5, 0)];
  const colors = [[0.045, 0.08, 0.038], [0.078, 0.1, 0.034]], m = new THREE.Matrix4(), c = new THREE.Color(), size = new THREE.Vector3(), mat = new THREE.MeshLambertMaterial();
  return shapes.map((shape, k) => {
    const own = spots.filter((p) => p.leaf === !!k), mesh = new THREE.InstancedMesh(shape, mat, own.length);
    own.forEach((p, i) => {
      mesh.setMatrixAt(i, m.makeRotationY(p.turn).scale(size.setScalar(p.s)).setPosition(p.x, p.y, p.z));
      mesh.setColorAt(i, c.setRGB(...colors[k]).multiplyScalar(p.shade));
    });
    mesh.computeBoundingSphere();
    return mesh;
  }).filter((mesh) => mesh.count);
}
/** Náhodný stromek na místě x, z. */
export const sapling = (random, x, y, z) => ({ x, y, z, s: 0.75 + random() * 0.55, turn: random() * 6, shade: 0.8 + random() * 0.45, leaf: random() < leafy(x, z) });

const NEAR = 560, FAR = 1750, STEP = 21, SECTORS = 8;
/** Řídké stromky na hrubých kopcích far, nejvíc na hřebenech, kde kreslí obrys. skip(x, z) vynechá místa s vlastním lesem. */
export function createFarWoods(far, span, cells, skip) {
  const p = far.attributes.position, cell = span / cells, random = rng(260), sectors = Array.from({ length: SECTORS }, () => []);
  const at = (i, j) => p.getY(j * (cells + 1) + i);
  /** Výška přesně na trojúhelníku hrubé sítě. */
  const ground = (x, z) => {
    const gx = (x + span / 2) / cell, gz = (z + span / 2) / cell, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    return u + v <= 1 ? at(i, j) + (at(i + 1, j) - at(i, j)) * u + (at(i, j + 1) - at(i, j)) * v
      : at(i + 1, j + 1) + (at(i, j + 1) - at(i + 1, j + 1)) * (1 - u) + (at(i + 1, j) - at(i + 1, j + 1)) * (1 - v);
  };
  for (let gz = -FAR; gz < FAR; gz += STEP) for (let gx = -FAR; gx < FAR; gx += STEP) {
    const x = gx + random() * STEP, z = gz + random() * STEP, luck = random(), r = Math.hypot(x, z);
    if (Math.max(Math.abs(x), Math.abs(z)) < NEAR || r > FAR || skip(x, z)) continue;
    const woods = woodland(x, z);
    if (luck > woods) continue;
    const y = ground(x, z), ridge = y - (ground(x - 90, z) + ground(x + 90, z) + ground(x, z - 90) + ground(x, z + 90)) / 4;
    if (luck > woods * lerp(0.22, 0.9, smooth(0, 9, ridge))) continue;
    const tree = sapling(random, x, y - 1, z);
    tree.shade *= lerp(2, 1, smooth(650, 1150, r)); // blíž je méně oparu, barva musí navázat na stromy ve hře
    if (r < 950) tree.leaf = false;
    sectors[Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 0.5) * SECTORS) % SECTORS].push(tree);
  }
  const group = new THREE.Group();
  for (const spots of sectors) if (spots.length) group.add(...plant(spots)); // po výsečích, ať se mimo záběr nekreslí
  return group;
}

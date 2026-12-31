// Lesy na vzdálených kopcích: společné barvy a nejjednodušší stromky, ať k sobě obzor ladí.
import * as THREE from 'three';
import { smooth, fbm, rng } from './utils.js';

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

/** Výška hrubé sítě far v místě x, z, přesně na jejím trojúhelníku. */
export function farHeight(far, span, cells) {
  const p = far.attributes.position, cell = span / cells, at = (i, j) => p.getY(j * (cells + 1) + i);
  return (x, z) => {
    const gx = (x + span / 2) / cell, gz = (z + span / 2) / cell, i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j;
    return u + v <= 1 ? at(i, j) + (at(i + 1, j) - at(i, j)) * u + (at(i, j + 1) - at(i, j)) * v
      : at(i + 1, j + 1) + (at(i, j + 1) - at(i + 1, j + 1)) * (1 - u) + (at(i + 1, j) - at(i + 1, j + 1)) * (1 - v);
  };
}
/** Hustý les v obdélníku. woods(x, z) je hustota 0–1, crest(x, z, y) je 1 na hřebeni: tam rostou hlavně oblé listnáče, špičky smrků by obrys rozzubatily. */
export function growForest({ x0, x1, z0, z1 }, seed, height, woods, crest) {
  const random = rng(seed), step = 10.5, spots = [];
  for (let gz = z0; gz < z1; gz += step) for (let gx = x0; gx < x1; gx += step) {
    const x = gx + (random() - 0.5) * step, z = gz + (random() - 0.5) * step;
    if (random() >= woods(x, z)) continue;
    const y = height(x, z), tree = sapling(random, x, y, z);
    if (random() < crest(x, z, y) * 0.9) tree.leaf = true;
    spots.push(tree);
  }
  return plant(spots);
}

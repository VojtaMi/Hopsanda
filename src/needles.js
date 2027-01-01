// Spadané jehličí v jehličnatém lese: jehličky nakreslené v povrchu země a pod smrky řídké chomáčky, které z ní trčí.
import * as THREE from 'three';
import { coniferAt, forestAt, heightAt, litterAt, normalAt, pathDist } from './terrain.js';
import { rng } from './utils.js';

const SIZE = 1024, COUNT = 5200;
/** Kolik metrů země pokryje jedna dlaždice textury. */
export const NEEDLE_TILE = 3.4;

/** Opakovatelná textura jehliček: R odstín, G krytí, B pořadí (podle hustoty zmizí celé jehličky, ne kousky), A stín pod nimi. */
export function needleTexture(size = SIZE, count = COUNT) {
  const data = new Uint8Array(size * size * 4), rand = rng(2411), px = size / NEEDLE_TILE;
  const line = (x, y, a, bend, length, r, set) => {
    const steps = Math.ceil(length * 1.5), reach = Math.ceil(r + 1);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, b = a + bend * (t - 0.5), cx = x + Math.cos(b) * length * (t - 0.5), cy = y + Math.sin(b) * length * (t - 0.5), w = r * (1 - 0.6 * Math.abs(t - 0.35));
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        const qx = Math.floor(cx) + i, qy = Math.floor(cy) + j, cover = Math.min(1, w + 0.5 - Math.hypot(qx + 0.5 - cx, qy + 0.5 - cy));
        if (cover > 0) set((((qy % size) + size) % size * size + ((qx % size) + size) % size) * 4, cover);
      }
    }
  };
  for (let i = 0; i < count; i++) {
    const x = rand() * size, y = rand() * size, a = rand() * 6.28, bend = (rand() - 0.5) * 0.5, length = (0.07 + rand() * 0.11) * px, r = (0.0032 + rand() * 0.0026) * px, tone = 40 + rand() * 215, rank = rand() * 255;
    line(x + 0.007 * px, y + 0.009 * px, a, bend, length, r * 1.3, (o, c) => { data[o + 3] = Math.max(data[o + 3], c * 255); });
    line(x, y, a, bend, length, r, (o, c) => { if (c * 255 < data[o + 1] * 0.6) return; data[o] = tone; data[o + 1] = Math.max(data[o + 1], c * 255); data[o + 2] = rank; });
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

/** Chomáček jehliček opřených o sebe: [plný tvar, tvar do dálky]. */
export function needleModels() {
  const spray = (count, wide) => {
    const rand = rng(78), pos = [], col = [], tone = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, d = rand() * 6.28, r = rand() * 0.55, l = 0.1 + rand() * 0.13, x = Math.sin(d) * r, z = Math.cos(d) * r, y = 0.01 + (0.6 - r) * 0.07 * rand(), s = Math.sin(a), c = Math.cos(a);
      tone.set(0x8a6a4c).multiplyScalar(0.55 + rand() * 0.8);
      pos.push(x - c * wide, y, z + s * wide, x + c * wide, y, z - s * wide, x + s * l, y + 0.01 + rand() * 0.05, z + c * l);
      for (let k = 0; k < 3; k++) col.push(tone.r, tone.g, tone.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  return [[spray(38, 0.008), spray(13, 0.016)]];
}
/** Chomáčky pod smrky v jehličnatém lese, srovnané se svahem. Na cestách nejsou. */
export function placeNeedles(trees) {
  const rand = rng(2412), items = [], q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  for (const { elements: m } of trees) {
    if (coniferAt(m[12], m[14]) < 0.4 || forestAt(m[12], m[14]) < 0.5) continue;
    for (let i = 0; i < 4; i++) {
      const a = rand() * 6.28, d = 0.7 + rand() ** 1.5 * 3.2, x = m[12] + Math.sin(a) * d, z = m[14] + Math.cos(a) * d;
      if (rand() > litterAt(x, z).needle || pathDist(x, z) < 2.8) continue;
      q.setFromUnitVectors(up, normalAt(x, z, n)).multiply(turn.setFromAxisAngle(up, rand() * 6.28));
      items.push([0, new THREE.Matrix4().compose(at.set(x, heightAt(x, z), z), q, size.setScalar(0.8 + rand() * 0.8))]);
    }
  }
  return items;
}

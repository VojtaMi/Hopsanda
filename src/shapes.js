// Stavebnice tvarů pro postavy: hladká tělesa, zahnuté pláty a slučování dílů v kloubu do jednoho vykreslení.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from './utils.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
export const tube = (pts, r, n = 12, side = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, side);
export const ball = new THREE.SphereGeometry(1, 16, 12);
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/** Zjemní řadu průřezů hladkou křivkou. */
export function refine(rows, n) {
  const src = rows[0][0] > rows[rows.length - 1][0] ? [...rows].reverse() : rows, out = [];
  for (let i = 0; i < src.length - 1; i++) for (let j = 0; j < n; j++) {
    const t = j / n, [a, b, c, d] = [src[Math.max(0, i - 1)], src[i], src[i + 1], src[Math.min(src.length - 1, i + 2)]];
    out.push(b.map((v, k) => k ? v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))) : lerp(v, c[k], t)));
  }
  out.push(src[src.length - 1]);
  return out;
}
const geometry = (pos, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
/** Plné těleso z eliptických průřezů [y, rx, rz, posun z]. */
export function loft(rows, seg = 18, n = 3) {
  const rs = refine(rows, n), pos = [], idx = [];
  for (const [y, rx, rz, z] of rs) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz + z); }
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const lo = pos.length / 3, last = (rs.length - 1) * seg;
  pos.push(0, rs[0][0], rs[0][3], 0, rs[rs.length - 1][0], rs[rs.length - 1][3]);
  for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; idx.push(lo, k, j, lo + 1, last + j, last + k); }
  return geometry(pos, idx);
}
/** Zahnutý plát s tloušťkou z průřezů [y, rx, rz, posun z, poloviční úhel, střed]; úhel 0 míří dopředu. */
export const onPlate = ([y, rx, rz, z, w, c], u, t = 0) => { const a = c + u * w; return [Math.sin(a) * (rx - t), y, Math.cos(a) * (rz - t) + z]; };
export function plate(rows, t = 0.014, seg = 12, n = 3) {
  const rs = refine(rows, n), pos = [], idx = [], W = seg + 1, N = rs.length * W, loop = [];
  for (const d of [0, t]) for (const r of rs) for (let j = 0; j <= seg; j++) pos.push(...onPlate(r, j / seg * 2 - 1, d));
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * W + j; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    idx.push(N + a, N + a + W, N + a + 1, N + a + 1, N + a + W, N + a + W + 1);
  }
  for (let j = 0; j < seg; j++) loop.push(j);
  for (let i = 0; i < rs.length - 1; i++) loop.push(i * W + seg);
  for (let j = seg; j > 0; j--) loop.push((rs.length - 1) * W + j);
  for (let i = rs.length - 1; i > 0; i--) loop.push(i * W);
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], b = pos.length / 3;
    for (const v of [p, q, N + p, N + q]) pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  });
  return geometry(pos, idx);
}
/** Svítící lem podél jednoho průřezu plátu. */
export const rim = (row, r = 0.006, n = 14) => tube(Array.from({ length: 9 }, (_, i) => onPlate(row, i / 4 - 1)), r, n, 5);
export function createParts() {
  const groups = new Map();
  return {
    add(group, look, geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.deleteAttribute('uv'); g.applyMatrix4(m);
      if (m.determinant() < 0) for (const { array: a } of Object.values(g.attributes)) for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]];
      const mat = look.mat ?? look;
      if (look.mat) g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => look.color.toArray()).flat(), 3));
      if (!groups.has(group)) groups.set(group, new Map());
      const mats = groups.get(group);
      if (!mats.has(mat)) mats.set(mat, []);
      mats.get(mat).push(g);
    },
    finish() {
      for (const [group, mats] of groups) for (const [mat, list] of mats) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.transparent; group.add(m); }
    },
  };
}

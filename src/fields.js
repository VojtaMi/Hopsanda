// Statky, pole, sady a pastvina.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { scatter } from './vegetation.js';
import { createLod } from './lod.js';
import { rng } from './utils.js';
import { SUN_DIR } from './sky.js';
import { TOWN_PLAN } from './town.js';
import { FARMS, FIELDS, heightAt, pathDist } from './terrain.js';

const toWorld = (f, x, z) => { const c = Math.cos(f.rot), s = Math.sin(f.rot); return { x: f.x + x * c + z * s, z: f.z - x * s + z * c }; };
const OBILI = 0, ZELI = 1, SLUNECNICE = 2, HROUDA = 3;

function cropModels() {
  const blade = (b, x, z, a, h, lean, w, c) => b.at(x, 0, z, a).add(new THREE.ConeGeometry(w, h, 3, 1, true).translate(0, h / 2, 0).rotateX(lean), c);
  const wheat = new Builder(), wheatFar = new Builder();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, r = 0.09 + (i % 3) * 0.13, h = 0.78 + (i % 4) * 0.07, x = Math.cos(a) * r, z = Math.sin(a) * r;
    blade(wheat, x, z, a, h, 0.12, 0.028, 0xb98f35);
    wheat.add(new THREE.ConeGeometry(0.052, 0.24, 3, 1, true), 0xdcb455, 0, h * 0.98, h * 0.12, 0.25);
  }
  for (let i = 0; i < 3; i++) blade(wheatFar, Math.cos(i * 2.1) * 0.2, Math.sin(i * 2.1) * 0.2, i, 0.98, 0.08, 0.17, 0xc79d42);
  const cabbage = new Builder().add(new THREE.IcosahedronGeometry(0.2, 0), 0x8fae5a, 0, 0.17, 0);
  for (let i = 0; i < 6; i++) { const a = i * 1.047; cabbage.at(Math.cos(a) * 0.17, 0.11, Math.sin(a) * 0.17, -a).add(new THREE.CircleGeometry(0.19, 5).rotateY(Math.PI / 2).rotateZ(-0.7), i % 2 ? 0x5f8a45 : 0x6d9a4e); }
  const cabbageFar = new Builder().add(new THREE.OctahedronGeometry(0.3).scale(1, 0.75, 1), 0x6d9548, 0, 0.13, 0);
  // slunečnice se dívají za sluncem
  const face = Math.atan2(SUN_DIR.x, SUN_DIR.z), sun = new Builder(), sunFar = new Builder();
  sun.at(0, 0, 0, face).add(new THREE.CylinderGeometry(0.025, 0.04, 1.75, 4), 0x5f7a30, 0, 0.87, 0);
  for (const [y, s] of [[0.6, 1], [0.95, -1], [1.25, 1]]) sun.add(new THREE.CircleGeometry(0.21, 5).scale(1.3, 0.8, 1), 0x5a7f32, s * 0.22, y, 0.02, -0.9, 0, s * 0.3);
  for (let i = 0; i < 11; i++) { const a = i * 0.571; sun.add(new THREE.CircleGeometry(0.12, 3, -0.6, 4.2).scale(0.7, 1.5, 1).rotateZ(a), i % 2 ? 0xf2b21c : 0xe89c12, -Math.sin(a) * 0.2, 1.78 + Math.cos(a) * 0.2, 0.05, -0.12); }
  sun.add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 9), 0x4a2c14, 0, 1.78, 0.07, Math.PI / 2 - 0.12);
  sunFar.at(0, 0, 0, face).add(new THREE.ConeGeometry(0.13, 1.7, 3), 0x5a7a30, 0, 0.85, 0).add(new THREE.CircleGeometry(0.3, 6), 0xeaa818, 0, 1.78, 0.08).add(new THREE.CircleGeometry(0.13, 5), 0x4a2c14, 0, 1.78, 0.1);
  const ridge = (n) => new THREE.CylinderGeometry(0.05, 0.3, 0.2, n, 1).scale(1, 1, 3.3);
  const clod = new Builder().add(ridge(6), 0x5e4029, 0, 0.06, 0).add(new THREE.IcosahedronGeometry(0.1, 0), 0x6d4c32, 0.24, 0.05, 0.4), clodFar = new Builder().add(ridge(4), 0x5e4029, 0, 0.06, 0);
  return [[wheat, wheatFar], [cabbage, cabbageFar], [sun, sunFar], [clod, clodFar]].map((pair) => pair.map((b) => b.geometry()));
}

/** Rostliny v řádcích. Vrací [druh, matice] pro všechna pole. */
export function crops() {
  const rand = rng(4242), items = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const plan = { obili: [OBILI, 0.82, 0.82, 0.5], zeli: [ZELI, 1.15, 0.8, 0.12], slunecnice: [SLUNECNICE, 1.35, 1.0, 0.2], oranice: [HROUDA, 1, 1.9, 0.1] };
  for (const f of FIELDS) {
    const p = plan[f.kind];
    if (!p) continue;
    const [kind, dx, dz, loose] = p, row = kind === ZELI || kind === HROUDA;
    for (let x = -f.hw + 0.8; x < f.hw - 0.5; x += dx) for (let z = -f.hd + 0.8; z < f.hd - 0.5; z += dz) {
      if (rand() < 0.03) continue;
      const w = toWorld(f, x + (rand() - 0.5) * loose, z + (rand() - 0.5) * loose);
      if (pathDist(w.x, w.z) < 4) continue;
      const rot = kind === SLUNECNICE ? (rand() - 0.5) * 0.4 : row ? f.rot + (kind === ZELI ? rand() * 6 : 0) : rand() * 6.28;
      items.push([kind, new THREE.Matrix4().compose(at.set(w.x, heightAt(w.x, w.z) - 0.03, w.z), q.setFromAxisAngle(up, rot), size.setScalar(0.85 + rand() * 0.3))]);
    }
  }
  return items;
}

/** Stromy v sadech: místa v řadách po šesti metrech. */
export function orchard() {
  const rand = rng(77), out = [];
  for (const f of FIELDS) if (f.kind === 'sad') for (let x = -f.hw + 3; x <= f.hw - 2; x += 6.2) for (let z = -f.hd + 3; z <= f.hd - 2; z += 6) {
    const w = toWorld(f, x + (rand() - 0.5) * 0.7, z + (rand() - 0.5) * 0.7);
    if (pathDist(w.x, w.z) > 4.5 && rand() > 0.05) out.push({ ...w, s: 0.85 + rand() * 0.35, rot: rand() * 6.28 });
  }
  return out;
}

function appleTree(ripe) {
  const b = new Builder(), r = rng(ripe + 3), T = 0x5a4430, G = [0x5d8232, 0x6c9139, 0x4f742c];
  b.add(new THREE.CylinderGeometry(0.13, 0.2, 1.7, 6), T, 0, 0.7, 0).add(new THREE.CylinderGeometry(0.06, 0.1, 1.1, 5), T, 0.32, 1.8, 0, 0, 0, -0.7).add(new THREE.CylinderGeometry(0.06, 0.1, 1.1, 5), T, -0.3, 1.8, 0.1, 0, 0, 0.7);
  [[0, 3, 0, 1.25], [0.85, 2.45, 0.2, 0.95], [-0.8, 2.5, 0.35, 0.95], [0.1, 2.4, -0.85, 0.9], [-0.1, 2.35, 0.95, 0.8]].forEach(([x, y, z, s], i) => {
    b.add(new THREE.IcosahedronGeometry(s, 1).scale(1, 0.82, 1), G[i % 3], x, y, z, i, i);
    for (let k = 0; k < 6; k++) { const a = r() * 6.28, v = r() * 1.3 - 0.75, h = Math.sqrt(1 - v * v); b.add(new THREE.IcosahedronGeometry(0.095, 0), ripe, x + Math.cos(a) * h * s, y + v * s * 0.82, z + Math.sin(a) * h * s); }
  });
  for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = 0.6 + r() * 1.3; b.add(new THREE.IcosahedronGeometry(0.085, 0), ripe, Math.cos(a) * d, 0.06, Math.sin(a) * d); }
  return b.geometry();
}

/** Jabloň do dálky: jen obrys koruny a kmen. */
function appleFar() {
  const b = new Builder().add(new THREE.CylinderGeometry(0.11, 0.2, 2.2, 4, 1, true), 0x5a4430, 0, 0.9, 0);
  [[0, 3, 0, 1.35], [0.75, 2.45, -0.25, 1.15], [-0.65, 2.45, 0.45, 1.2]].forEach(([x, y, z, s], i) => b.add(new THREE.IcosahedronGeometry(s, 0).scale(1, 0.85, 1), [0x5d8232, 0x6c9139, 0x4f742c][i], x, y, z, i, i));
  return b.geometry();
}

function farm(b, glow, f, big) {
  const y = heightAt(f.x, f.z), D = 0x553a26, rand = rng(Math.round(-f.x));
  /** Dům se sedlovou střechou, štítem podél místní osy z. */
  const gable = (x, z, turn, w, d, h, wall, roof, front) => {
    const p = toWorld(f, x, z), rot = f.rot + turn, rh = w * 0.52, o = 0.6, k = rh / (w / 2);
    b.at(p.x, y, p.z, rot); glow.at(p.x, y, p.z, rot);
    b.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-w / 2, -2], [w / 2, -2], [w / 2, h], [0, h + rh], [-w / 2, h]].map((v) => new THREE.Vector2(...v))), { depth: d, bevelEnabled: false }), wall, 0, 0, -d / 2);
    b.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-w / 2 - o, h - o * k], [0, h + rh], [w / 2 + o, h - o * k], [w / 2 + o, h - o * k + 0.42], [0, h + rh + 0.45], [-w / 2 - o, h - o * k + 0.42]].map((v) => new THREE.Vector2(...v))), { depth: d + 1, bevelEnabled: false }), roof, 0, 0, -d / 2 - 0.5);
    b.box(w + 0.16, 0.8, d + 0.16, 0x8b8172, 0, 0, 0);
    front(w, d, h);
    addSolid({ ...p, rot, hw: w / 2 + 0.2, hd: d / 2 + 0.2, top: (lx) => y + h + 0.4 + rh * (1 - Math.min(1, Math.abs(lx) / (w / 2))) });
  };
  const prop = (x, z, turn = 0) => { const p = toWorld(f, x, z); b.at(p.x, heightAt(p.x, p.z), p.z, f.rot + turn); return p; };

  // obytné stavení, delší stranou do dvora (+x)
  gable(-11, 0, 0, 7, 14, 3.1, 0xeadfc6, 0x8a4a34, (w, d) => {
    b.box(0.14, 2.2, 1.2, 0x4b6a44, w / 2 + 0.02, 1.1, 0).box(0.2, 0.2, 1.6, D, w / 2 + 0.04, 2.3, 0).box(1, 0.2, 1.7, 0x9a8f7f, w / 2 + 0.5, 0.02, 0);
    for (const z of [-5, -2.6, 2.6, 5]) {
      b.box(0.1, 1.35, 1.25, 0xf4ecd9, w / 2, 1.75, z).box(0.1, 1.35, 1.25, 0xf4ecd9, -w / 2, 1.75, z);
      (z > 0 ? glow : b).box(0.14, 1.05, 0.95, z > 0 ? 0xffb85c : 0x3a3f52, w / 2, 1.75, z);
      for (const s of [-1, 1]) b.box(0.08, 1.3, 0.36, 0x4b6a44, w / 2 + 0.03, 1.75, z + s * 0.82);
      b.box(0.26, 0.2, 1.1, D, w / 2 + 0.16, 1.02, z); for (let i = -2; i <= 2; i++) b.box(0.2, 0.18, 0.18, i % 2 ? 0xd8433a : 0x55722f, w / 2 + 0.18, 1.17, z + i * 0.22);
    }
    for (const s of [-1, 1]) glow.box(0.9, 1.1, 0.12, 0xffb85c, 0, 4.1, s * d / 2);
    b.box(0.8, 2, 0.8, 0x7d5a4a, -0.9, 6.6, 3);
  });
  // stodola s vraty do dvora
  gable(1, -13, 0, big ? 10 : 8.4, big ? 13 : 9, 4.4, 0x7a5434, 0x6b4a38, (w, d, h) => {
    for (let i = -w / 2 + 0.6; i < w / 2; i += 1.1) b.box(0.08, h, 0.08, 0x5f3f27, i, h / 2, d / 2 + 0.02);
    b.box(3.6, 3.6, 0.14, 0x5a3b25, 0, 1.8, d / 2 + 0.04).box(0.12, 3.6, 0.1, 0xcbb894, 0, 1.8, d / 2 + 0.12);
    for (const s of [-1, 1]) b.box(3.8, 0.16, 0.08, 0xcbb894, s * 0.9 - s * 0.9, 1.8 + s * 1.7, d / 2 + 0.13).box(0.14, 3.7, 0.08, 0xcbb894, s * 0.9, 1.8, d / 2 + 0.13, 0, 0, s * 0.42);
    b.box(1.3, 1.3, 0.12, 0x2f241c, 0, h + 1.2, d / 2 + 0.03).box(0.2, 0.2, 1.4, D, 0, h + 2.5, d / 2 + 0.6);
  });
  if (big) gable(11.5, -4, 0, 5.4, 9, 2.7, 0xcdbb9c, 0x7c4630, (w) => { for (const z of [-2.8, 0, 2.8]) b.box(0.12, 1.9, 1.3, 0x5a3b25, -w / 2 - 0.02, 0.95, z).box(0.14, 0.12, 1.3, 0xcbb894, -w / 2 - 0.04, 1.2, z); });

  // --- dvůr ---
  let p = prop(2.5, 3.5);
  b.add(new THREE.CylinderGeometry(1, 1.05, 0.9, 10), 0x9a8f7f, 0, 0.45, 0).add(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 10), 0x22343a, 0, 0.91, 0).box(0.14, 2.2, 0.14, D, -0.9, 1.5, 0).box(0.14, 2.2, 0.14, D, 0.9, 1.5, 0).add(new THREE.CylinderGeometry(0.09, 0.09, 1.8, 6), 0x7a5536, 0, 2, 0, 0, 0, Math.PI / 2).add(new THREE.ConeGeometry(1.6, 0.9, 4), 0x6b4a38, 0, 3, 0, 0, Math.PI / 4);
  addSolid({ ...p, r: 1.05, top: heightAt(p.x, p.z) + 0.9 });
  for (const [x, z, s] of [[-4, -9.5, 1.5], [8.6, 5.6, 1.9]]) {
    p = prop(x, z);
    b.add(new THREE.CylinderGeometry(0.75 * s, 0.95 * s, s, 10), 0xc4a044, 0, s / 2, 0).add(new THREE.ConeGeometry(0.98 * s, 1.1 * s, 10), 0xd0ad50, 0, s * 1.5, 0).add(new THREE.CylinderGeometry(0.05, 0.05, s, 5), D, 0, s * 2.2, 0);
    addSolid({ ...p, r: 0.95 * s, top: (t) => heightAt(f.x, f.z) + s * (1 + 1.05 * (1 - t)) });
  }
  p = prop(7, -0.5, 0.7); // žebřiňák
  b.box(1.5, 0.1, 3.2, 0x8a6440, 0, 0.95, 0).box(0.1, 0.1, 2.2, D, -0.35, 0.8, 2.5, 0.22).box(0.1, 0.1, 2.2, D, 0.35, 0.8, 2.5, 0.22);
  for (const s of [-1, 1]) { b.box(0.07, 0.08, 3.4, 0x7a5536, s * 0.95, 1.65, 0); for (let i = -3; i <= 3; i++) b.box(0.05, 0.75, 0.05, 0x7a5536, s * 0.86, 1.3, i * 0.5, 0, 0, -s * 0.24); for (const z of [-1, 1]) b.add(new THREE.TorusGeometry(0.55, 0.06, 5, 12), D, s * 0.95, 0.6, z, 0, Math.PI / 2).box(0.05, 1.05, 0.07, D, s * 0.95, 0.6, z).box(0.05, 0.07, 1.05, D, s * 0.95, 0.6, z); }
  b.add(new THREE.SphereGeometry(0.95, 8, 5).scale(0.75, 0.6, 1.5), 0xcfac4e, 0, 1.25, 0);
  addSolid({ ...p, rot: f.rot + 0.7, hw: 0.95, hd: 1.7, top: heightAt(p.x, p.z) + 1.6 });
  if (big) { // vozík se senem, u stodoly bedny a pytle
    p = prop(-4.3, 8, 0.5);
    b.box(1.25, 0.1, 2.3, 0x8a6440, 0, 0.78, 0).box(1.3, 0.4, 0.07, 0x7a5838, 0, 1, -1.15).add(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), D, 0, 0.55, -0.1, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.box(0.07, 0.42, 2.3, 0x7a5838, s * 0.66, 1, 0, 0, 0, -s * 0.18).box(0.08, 0.08, 1.7, 0x7a5838, s * 0.45, 0.62, 1.85, 0.2).add(new THREE.TorusGeometry(0.55, 0.06, 5, 14), 0x5a4030, s * 0.82, 0.55, -0.1, 0, Math.PI / 2);
      for (let i = 0; i < 4; i++) b.box(0.05, 1.05, 0.05, 0x7a5838, s * 0.82, 0.55, -0.1, i * Math.PI / 4);
    }
    b.add(new THREE.IcosahedronGeometry(0.75, 1).scale(0.85, 0.72, 1.4), 0xc9a94e, 0, 1.12, 0).add(new THREE.IcosahedronGeometry(0.45, 0).scale(1, 0.8, 1.2), 0xd6b85e, 0.12, 1.5, -0.3);
    addSolid({ ...p, rot: f.rot + 0.5, hw: 0.9, hd: 1.25, top: heightAt(p.x, p.z) + 1.4 });
    p = prop(4.6, -5.8);
    b.box(0.8, 0.65, 0.85, 0x94703f, 0, 0.3, 0).box(0.65, 0.55, 0.7, 0x84603c, 0.02, 0.9, 0.05, 0, 0.3).box(0.75, 0.6, 0.75, 0x8a6440, 0.95, 0.28, 0.02, 0, -0.15);
    for (const [u, v, s] of [[-0.55, 0.75, 1], [-0.95, 0.35, 0.9]]) b.add(new THREE.IcosahedronGeometry(0.38 * s, 1).scale(0.85, 1.1, 0.75), 0xc4b089, u, 0.33, v, 0, u).add(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 6), 0xb09a70, u, 0.76 * s, v);
    addSolid({ ...p, rot: f.rot, hw: 1.3, hd: 0.5, top: heightAt(p.x, p.z) + 1 });
  }
  for (let i = 0; i < 7; i++) { // slepice
    prop(-2 + rand() * 6, -3 + rand() * 5, rand() * 6.28); const c = i % 3 ? 0xb5703a : 0xf0e8da;
    b.add(new THREE.SphereGeometry(0.17, 7, 5).scale(0.8, 0.9, 1.2), c, 0, 0.27, 0).add(new THREE.ConeGeometry(0.1, 0.24, 4), c, 0, 0.38, -0.2, -0.7).add(new THREE.SphereGeometry(0.075, 6, 5), c, 0, 0.47, 0.17).box(0.03, 0.08, 0.09, 0xc62f2b, 0, 0.55, 0.17).box(0.03, 0.03, 0.08, 0xe0a030, 0, 0.46, 0.26).box(0.03, 0.16, 0.03, 0xe0a030, 0.05, 0.08, 0).box(0.03, 0.16, 0.03, 0xe0a030, -0.05, 0.08, 0);
  }
}

/** Ohrada kolem pastviny, uprostřed jižní strany je vjezd. */
function pasture(b, f) {
  const rail = (x0, z0, x1, z1) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.6);
    for (let i = 0; i < n; i++) {
      const p = toWorld(f, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n), q = toWorld(f, x0 + ((x1 - x0) * (i + 1)) / n, z0 + ((z1 - z0) * (i + 1)) / n);
      if (pathDist(p.x, p.z) < 3.5 || pathDist(q.x, q.z) < 3.5) continue;
      const hp = heightAt(p.x, p.z), hq = heightAt(q.x, q.z), l = Math.hypot(q.x - p.x, q.z - p.z), rot = Math.atan2(-(q.z - p.z), q.x - p.x), mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2;
      b.at(p.x, hp, p.z, rot).box(0.14, 1.5, 0.14, 0x6b4a2f, 0, 0.45, 0);
      b.at(mx, (hp + hq) / 2, mz, rot);
      for (const u of [0.5, 0.95]) b.box(Math.hypot(l, hq - hp), 0.1, 0.07, 0x8a6846, 0, u, 0.06, 0, 0, Math.atan2(hq - hp, l));
      addSolid({ x: mx, z: mz, rot, hw: l / 2, hd: 0.1, top: Math.max(hp, hq) + 1.05, noStand: true });
    }
  };
  const { hw: w, hd: d } = f;
  rail(-w, -d, w, -d); rail(w, -d, w, d); rail(w, d, 2.5, d); rail(-2.5, d, -w, d); rail(-w, d, -w, -d);
}

function scarecrow(b, f) {
  const p = toWorld(f, 4, -3);
  b.at(p.x, heightAt(p.x, p.z), p.z, f.rot + 0.4).box(0.12, 2.6, 0.12, 0x5a3d28, 0, 1.2, 0).box(1.9, 0.1, 0.1, 0x5a3d28, 0, 1.75, 0).add(new THREE.CylinderGeometry(0.24, 0.42, 1, 7), 0x7a3a32, 0, 1.4, 0)
    .box(0.7, 0.22, 0.2, 0x7a3a32, -0.55, 1.75, 0).box(0.7, 0.22, 0.2, 0x7a3a32, 0.55, 1.75, 0).add(new THREE.SphereGeometry(0.24, 9, 7), 0xd9c08a, 0, 2.18, 0).add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10), 0x4a3524, 0, 2.34, 0).add(new THREE.CylinderGeometry(0.19, 0.26, 0.34, 9), 0x4a3524, 0, 2.52, 0);
  addSolid({ ...p, r: 0.25, top: heightAt(p.x, p.z) + 2.5, noStand: true });
}

export function createFields(scene, uTime) {
  const b = new Builder(), glow = new Builder();
  FARMS.forEach((f, i) => farm(b, glow, f, i === 0));
  for (const f of FIELDS) if (f.kind === 'pastvina') pasture(b, f); else if (f.kind === 'obili') scarecrow(b, f);
  scene.add(b.tiles(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.55, side: THREE.DoubleSide })));
  const lights = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.3, 1.1) }));
  lights.castShadow = false; scene.add(lights);

  const trees = [...orchard(), ...TOWN_PLAN.trees], mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, envMapIntensity: 0.5 }), up = new THREE.Vector3(0, 1, 0);
  const apples = [0xc8301f, 0xd9b53a].map((ripe, k) => {
    const list = trees.filter((_, i) => (i % 3 === 0) === (k === 1));
    const places = list.map(({ x, z, s, rot }) => {
      addSolid({ x, z, r: 0.24 * s, top: heightAt(x, z) + 3 * s, noStand: true, tree: true });
      return new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.05, z), new THREE.Quaternion().setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s));
    });
    return createLod(scene, appleTree(ripe), appleFar(), mat, places, 42);
  });
  const plants = scatter(scene, cropModels(), crops(), uTime, { swap: 19, fade: [130, 180], sway: true });
  return { update(camera) { plants.update(camera); for (const a of apples) a.update(camera); } };
}

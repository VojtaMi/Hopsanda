// Skály v severovýchodním lese: hranaté bloky ze šikmých vrstev, na všechny římsy jde doskočit.
import * as THREE from 'three';
import { BLOCKS, CRAGS, CRAG_FERNS, CRAG_STONES, DIP, PINES } from './cragplan.js';
import { Builder } from './builder.js';
import { createLod } from './lod.js';
import { block } from './scree.js';
import { addSolid } from './solids.js';
import { heightAt } from './terrain.js';
import { rng } from './utils.js';
import { jitter, scatter, shade } from './vegetation.js';

const GREY = [0x838b85, 0x747d79, 0x8f958d, 0x7b837d].map((c) => new THREE.Color(c)), BEIGE = new THREE.Color(0xa1988a), MOSS = new THREE.Color(0x5f6f33);

/** Trojúhelníky s barvou vrcholů, plošky hranaté. */
class Mesher {
  constructor(x, y, z) { this.o = [x, y, z]; this.pos = []; this.col = []; }
  tri(a, b, c, ca, cb, cc) {
    for (const p of [a, b, c]) this.pos.push(p[0] - this.o[0], p[1] - this.o[1], p[2] - this.o[2]);
    for (const [k, v] of [ca, cb, cc]) this.col.push(k.r * v, k.g * v, k.b * v);
  }
  /** Hranol mezi dvěma stejně četnými obrysy proti směru hodin při pohledu shora. */
  prism(low, high, side, top, dark, cap) {
    const n = low.length, d = [side, dark], l = [side, 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.tri(low[i], low[j], high[j], d, d, l); this.tri(low[i], high[j], high[i], d, l, l);
    }
    for (let i = 1; i < n - 1; i++) {
      this.tri(high[0], high[i], high[i + 1], [top, 1], [top, 1], [top, 1]);
      if (cap) this.tri(low[0], low[i + 1], low[i], d, d, d);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Hranice vrstev nad patou, společné všem skaliskům. */
function beds(rand) {
  const out = [-6];
  while (out.at(-1) < 22) out.push(out.at(-1) + 0.45 + rand() ** 2 * 2.6);
  return out;
}

/** Trs kapradí: listy do oblouku, do dálky jen obrys. */
function fern(fronds, detail) {
  const m = new Mesher(0, 0, 0), dark = new THREE.Color(0x3f5a22), light = new THREE.Color(0x6f8f36);
  for (let i = 0; i < fronds; i++) {
    const a = i / fronds * 6.28 + (i % 2) * 0.3, s = Math.sin(a), c = Math.cos(a), l = 0.62 + (i % 3) * 0.1;
    const at = (r, y, w) => [s * r * l + c * w, y, c * r * l - s * w];
    const base = at(0, 0, 0), tip = at(1.25, 0.2, 0), D = [dark, 0.7], L = [light, 1], M = [light, 0.8];
    if (!detail) { m.tri(base, at(0.7, 0.5, 0.15), tip, D, L, M); m.tri(base, tip, at(0.7, 0.5, -0.15), D, M, L); continue; }
    const mid = at(0.6, 0.48, 0), l1 = at(0.45, 0.4, 0.15), r1 = at(0.45, 0.4, -0.15), l2 = at(0.85, 0.42, 0.11), r2 = at(0.85, 0.42, -0.11);
    m.tri(base, l1, mid, D, M, L); m.tri(base, mid, r1, D, L, M);
    m.tri(mid, l2, tip, L, M, M); m.tri(mid, tip, r2, L, M, M);
  }
  return m.geometry();
}

/** Borovice ohnutá větrem ve směru osy x: kroucený kmen, ploché chomáče jehličí a suché větve. */
function pine(detail) {
  const b = new Builder(), up = new THREE.Vector3(0, 1, 0), sides = detail ? 6 : 4, BARK = 0x5e4536, RED = 0x7a5b45, DRY = 0x65574c;
  /** Větev přes body [x, y, z, poloměr]. */
  const limb = (pts, color) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [p, q] = [pts[i], pts[i + 1]].map((v) => new THREE.Vector3(...v)), d = q.clone().sub(p), l = d.length();
      b.add(new THREE.CylinderGeometry(pts[i + 1][3], pts[i][3], l * 1.04, sides, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())), color, p.x, p.y, p.z);
    }
  };
  limb([[-0.1, -0.4, 0, 0.3], [0.08, 0.5, 0.05, 0.23], [-0.14, 1.15, -0.04, 0.2], [0.08, 1.75, 0, 0.18]], BARK);
  limb([[0.08, 1.75, 0, 0.18], [0.65, 2.2, 0.06, 0.15], [1.45, 2.4, -0.05, 0.11], [2.3, 2.32, 0.1, 0.075], [3, 2.02, 0, 0.03]], RED);
  if (detail) {
    limb([[0.04, 1.65, 0, 0.16], [-0.5, 1.98, 0.05, 0.13], [-0.95, 1.9, 0, 0.1]], RED); // ulomený pahýl
    limb([[-0.45, 1.95, 0.04, 0.08], [-0.4, 2.5, -0.05, 0.04]], RED);
    limb([[0.9, 2.25, 0, 0.08], [1.05, 2.8, 0.1, 0.03]], RED);
    limb([[1.2, 2.34, 0, 0.07], [1.6, 2.6, -0.55, 0.03]], RED);
    for (const twig of [[[0.7, 2.2, 0.05, 0.05], [0.95, 1.6, 0.2, 0.035], [0.75, 1.1, 0.3, 0.008]], [[1.6, 2.38, 0, 0.04], [1.75, 1.85, -0.2, 0.008]], [[2.2, 2.3, 0.1, 0.035], [2.45, 1.75, 0.2, 0.008]],
      [[-0.1, 1.1, 0, 0.06], [-0.65, 1.0, 0.25, 0.035], [-1.05, 0.65, 0.3, 0.008]], [[0.05, 0.75, 0, 0.05], [0.6, 0.8, -0.3, 0.03], [0.95, 0.5, -0.4, 0.008]], [[-0.65, 1.0, 0.25, 0.03], [-0.95, 1.2, 0.5, 0.008]]]) limb(twig, DRY);
  }
  const clumps = [[1.05, 2.92, 0.1, 0.78], [1.95, 2.78, -0.05, 0.85], [2.8, 2.3, 0.05, 0.62], [-0.4, 2.62, 0, 0.6]];
  if (detail) clumps.push([1.6, 2.72, -0.68, 0.55], [1.45, 2.7, 0.66, 0.5], [3.2, 1.95, 0, 0.36], [0.35, 2.72, -0.25, 0.42]);
  clumps.forEach(([x, y, z, r], i) => b.add(jitter(new THREE.IcosahedronGeometry(r, detail ? 1 : 0), 0.55 * r, i * 3 + 1).scale(1.12, 0.5, 1), i % 2 ? 0x587a35 : 0x4a6b31, x, y, z));
  return shade(b.geometry(), 1.6, 3, 0.75);
}

export function createCrags(scene, uTime) {
  const rand = rng(1908), levels = beds(rand), count = Math.max(...BLOCKS.map((b) => b.crag)) + 1;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const parts = Array.from({ length: count }, (_, k) => {
    const own = BLOCKS.filter((b) => b.crag === k), x = own.reduce((s, b) => s + b.x, 0) / own.length, z = own.reduce((s, b) => s + b.z, 0) / own.length;
    return { x, z, near: new Mesher(x, CRAGS.y, z), far: new Mesher(x, CRAGS.y, z) };
  });
  for (const b of BLOCKS) {
    const { near, far } = parts[b.crag], c = Math.cos(b.rot), s = Math.sin(b.rot);
    /** Bod v osách bloku, drop metrů pod vrškem. */
    const at = (lx, lz, drop) => [b.x + lx * c + lz * s, b.height(lx, lz) - drop, b.z - lx * s + lz * c];
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => [i * b.hw, j * b.hd]);
    const foot = Math.min(...corners.map(([lx, lz]) => { const p = at(lx, lz, 0); return heightAt(p[0], p[2]) - p[1]; })) - 0.8; // pata bloku pod terénem
    const crown = b.h - b.u * DIP.u - b.v * DIP.v, moss = rand() < 0.45 ? 0.25 + rand() * 0.4 : 0;
    const base = GREY[Math.floor(rand() * GREY.length)].clone().lerp(BEIGE, rand() ** 2 * 0.5), tint = () => base.clone().multiplyScalar(0.9 + rand() * 0.18);
    // spáry pod vrškem, v osách vrstev; blokem jich projde jen část, jinak by skála vypadala jako zeď
    const cuts = [0, ...levels.map((l) => crown - l).filter((d) => d > 0.55 && d < -foot - 0.4 && rand() < 0.55).sort((p, q) => p - q), -foot];
    for (let i = 0; i + 1 < cuts.length; i++) {
      // vršek drží přesný půdorys kolizí, nižší vrstvy trochu vystupují a couvají
      const out = i ? (rand() - 0.45) * 0.45 : 0, ring = [];
      for (const [k, [px, pz]] of corners.entries()) {
        const cut = 0.1 + rand() ** 2 * 0.9, sx = Math.sign(px), sz = Math.sign(pz), x = px + sx * (out + (rand() - 0.5) * 0.12), z = pz + sz * (out + (rand() - 0.5) * 0.12);
        const alongX = [x - sx * cut, z], alongZ = [x, z - sz * cut * (0.5 + rand())];
        ring.push(...(k % 2 ? [alongX, alongZ] : [alongZ, alongX]));
        // stěna k dalšímu rohu se uprostřed láme ven
        const [qx, qz] = corners[(k + 1) % 4], t = 0.3 + rand() * 0.4, bulge = out + 0.1 + rand() * (i ? 0.45 : 0.15), mx = px + (qx - px) * t, mz = pz + (qz - pz) * t;
        ring.push(k % 2 ? [mx + sx * bulge, mz] : [mx, mz + sz * bulge]);
      }
      const lean = 0.93 + rand() * 0.06, side = tint(), top = side.clone().multiplyScalar(1.08).lerp(MOSS, i ? 0.2 : moss);
      near.prism(ring.map(([x, z]) => at(x, z, cuts[i + 1])), ring.map(([x, z]) => at(x * lean, z * lean, cuts[i])), side, top, 0.78, true);
    }
    const side = GREY[1].clone().multiplyScalar(0.93);
    far.prism(corners.map(([x, z]) => at(x, z, -foot)), corners.map(([x, z]) => at(x, z, 0)), side, GREY[2].clone().lerp(MOSS, moss), 0.75, false);
    addSolid({ x: b.x, z: b.z, rot: b.rot, hw: b.hw, hd: b.hd, top: b.height });
  }
  const shapes = GREY.map(() => block([[-1.2, 0.95], [0.35, 1.04], [0.95, 0.76]], 6, 0xffffff, rand, 0.1));
  CRAG_STONES.forEach(({ x, y, z, r, rot, crag }, i) => {
    const shape = shapes[i % shapes.length].clone().scale(r, r, r).rotateY(rot).translate(x, y, z), p = shape.attributes.position, shade = shape.attributes.color, color = GREY[i % GREY.length].clone().multiplyScalar(0.88);
    const v = (k) => [p.getX(k), p.getY(k), p.getZ(k)], t = (k) => [color, shade.getX(k)];
    for (const m of [parts[crag].near, parts[crag].far]) for (let k = 0; k < p.count; k += 3) m.tri(v(k), v(k + 1), v(k + 2), t(k), t(k + 1), t(k + 2));
    addSolid({ x, z, r, top: (d) => y + r * (d < 0.76 ? 0.95 : 0.95 - (d - 0.76) * 2) });
  });
  const lods = parts.map(({ x, z, near, far }) => createLod(scene, near.geometry(), far.geometry(), mat, [new THREE.Matrix4().makeTranslation(x, CRAGS.y, z)], 95));
  const up = new THREE.Vector3(0, 1, 0);
  lods.push(createLod(scene, pine(true), pine(false), mat, PINES.map(({ x, y, z, s, rot }) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s))), 90));
  for (const { x, y, z, s } of PINES) addSolid({ x, z, r: 0.27 * s, bottom: y - 0.5, top: y + 1.7 * s, noStand: true, tree: true });
  const ferns = scatter(scene, [[fern(8, true), fern(5, false)]], CRAG_FERNS.map(({ x, y, z, s, rot }) => [0, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s))]), uTime, { swap: 22, fade: [55, 80], sway: false });
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); ferns.update(camera); } };
}

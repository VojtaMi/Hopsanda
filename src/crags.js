// Skály v severovýchodním lese: hranaté bloky ze šikmých vrstev, na všechny římsy jde doskočit.
import * as THREE from 'three';
import { BLOCKS, CRAGS, CRAG_STONES, DIP } from './cragplan.js';
import { createLod } from './lod.js';
import { block } from './scree.js';
import { addSolid } from './solids.js';
import { heightAt } from './terrain.js';
import { clamp, noise, rng, smooth } from './utils.js';

const GREY = [0x838b85, 0x747d79, 0x8f958d, 0x7b837d].map((c) => new THREE.Color(c)), BEIGE = new THREE.Color(0xa1988a), MOSS = new THREE.Color(0x64763a);
/** Stěny osvětluje zdola hnědá zem, proto je mech na nich zelenější. */
const WALL_MOSS = new THREE.Color(0x50733a);

/** Barva kamene v bodě p s mechem. Roste ve skvrnách, cover 0–1 udává, jak moc se mu na bloku daří. */
export function mossy(stone, [x, , z], cover) {
  const patch = noise(x / 1.5 + 5, z / 1.5) * 0.7 + noise(x / 0.6, z / 0.6 + 9) * 0.3, w = smooth(0.72, 0.44, patch + 0.45 * (1 - cover)) * clamp(cover * 1.6);
  return [stone.clone().lerp(MOSS, w * 0.85), 1];
}

/** Mech na stěnách bloku se středem x, z: jen na severní straně, nejvíc u země. Vrací, jak moc je bod p porostlý (0–1). */
export function northern({ x, z }, cover) {
  const ground = heightAt(x, z);
  return ([px, py, pz]) => {
    const north = smooth(0.15, 0.85, (z - pz) / (Math.hypot(px - x, pz - z) || 1)), along = px * 0.8 - pz * 0.6;
    if (!north) return 0;
    const patch = noise(along / 1.7 + 3, py / 1.3) * 0.7 + noise(along / 0.7, py / 0.6 + 4) * 0.3, damp = 0.24 * clamp(1 - (py - ground) / 9);
    return north * smooth(0.53, 0.3, patch - damp + 0.25 * (1 - cover));
  };
}
export const greener = ([color, k], w) => (w > 0 ? [color.clone().lerp(WALL_MOSS, w * 0.62), k] : [color, k]);

/** Trojúhelníky s barvou vrcholů, plošky hranaté. */
export class Mesher {
  constructor(x, y, z) { this.o = [x, y, z]; this.pos = []; this.col = []; }
  tri(a, b, c, ca, cb, cc) {
    for (const p of [a, b, c]) this.pos.push(p[0] - this.o[0], p[1] - this.o[1], p[2] - this.o[2]);
    for (const [k, v] of [ca, cb, cc]) this.col.push(k.r * v, k.g * v, k.b * v);
  }
  /** Stěna mezi spodní hranou a–b a horní d–c, barvy dole a nahoře. Kde roste mech, rozdělí se na menší dílky. */
  wall(a, b, c, d, low, high, grow) {
    const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), at = (u, v) => mix(mix(a, b, u), mix(d, c, u), v);
    const green = grow && [0, 0.5, 1].some((u) => [0, 0.5, 1].some((v) => grow(at(u, v)) > 0.02));
    const rows = green ? Math.min(6, Math.ceil((d[1] - a[1]) / 0.8)) : 1, cols = green ? 2 : 1;
    const paint = (p, v) => greener([low[0], low[1] + (high[1] - low[1]) * v], green ? grow(p) : 0);
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = k / rows, v1 = (k + 1) / rows, p = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], q = [paint(p[0], v0), paint(p[1], v0), paint(p[2], v1), paint(p[3], v1)];
      this.tri(p[0], p[1], p[2], q[0], q[1], q[2]); this.tri(p[0], p[2], p[3], q[0], q[2], q[3]);
    }
  }
  /** Hranol mezi dvěma stejně četnými obrysy proti směru hodin při pohledu shora. */
  prism(low, high, side, top, dark, cap, grow) {
    const n = low.length, d = [side, dark], l = [side, 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.wall(low[i], low[j], high[j], high[i], d, l, grow);
    }
    for (let i = 1; i < n - 1; i++) {
      this.tri(high[0], high[i], high[i + 1], [top, 1], [top, 1], [top, 1]);
      if (cap) this.tri(low[0], low[i + 1], low[i], d, d, d);
    }
  }
  /** Vršek se skvrnami mechu: obrys, vnitřní prstenec a střed, ať má kam přecházet barva. */
  crown(ring, at, stone, cover) {
    const n = ring.length, c = ring.reduce((q, [x, z]) => [q[0] + x / n, q[1] + z / n], [0, 0]), mid = at(...c, 0);
    const outer = ring.map(([x, z]) => at(x, z, 0)), inner = ring.map(([x, z]) => at(c[0] + (x - c[0]) * 0.55, c[1] + (z - c[1]) * 0.55, 0));
    const o = outer.map((p) => mossy(stone, p, cover)), q = inner.map((p) => mossy(stone, p, cover)), m = mossy(stone, mid, cover);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.tri(outer[i], outer[j], inner[j], o[i], o[j], q[j]); this.tri(outer[i], inner[j], inner[i], o[i], q[j], q[i]);
      this.tri(inner[i], inner[j], mid, q[i], q[j], m);
    }
  }
  /** Horní vrstva bloku: mech se z vršku vytrácí dolů po stěně. ring: obrys, lean: zúžení vršku, drape: kam v kterém rohu sahá. */
  capped(ring, lean, at, drop, side, stone, cover, drape, grow) {
    const n = ring.length, high = ring.map(([x, z]) => [x * lean, z * lean]), low = ring.map(([x, z]) => at(x, z, drop)), up = high.map(([x, z]) => at(x, z, 0));
    const mid = up.map((h, i) => { const t = Math.min(0.85, drape[i] / drop); return h.map((v, k) => v + (low[i][k] - v) * t); });
    const d = [side, 0.78], l = [side, 0.97], edge = up.map((p) => mossy(side, p, cover * 0.8));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.wall(low[i], low[j], mid[j], mid[i], d, l, grow);
      const [mi, mj] = [mid[i], mid[j]].map((p) => greener(l, grow(p))), [ui, uj] = [i, j].map((k) => greener(edge[k], grow(up[k]) * 0.7));
      this.tri(mid[i], mid[j], up[j], mi, mj, uj); this.tri(mid[i], up[j], up[i], mi, uj, ui);
    }
    for (let i = 1; i < n - 1; i++) this.tri(low[0], low[i + 1], low[i], d, d, d);
    this.crown(high, at, stone, cover);
  }
  /** Oblý ležící blok: obrys z dvanácti bodů, dole vypouklé břicho, mech ve skvrnách. at(x, z, drop) jako u bloků. */
  boulder(at, hw, hd, foot, stone, cover, rand, grow) {
    const n = 12, ring = (k, rough) => Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a), f = k * (1 + (rand() - 0.5) * rough) / Math.pow(c ** 4 + s ** 4, 0.25);
      return [c * f * hw, s * f * hd];
    });
    const put = (pts, drop, color) => pts.map(([x, z]) => { const p = at(x, z, drop()); return [p, color(p)]; });
    const top = ring(0.76, 0.1);
    const levels = [put(ring(0.98, 0.06), () => foot, () => [stone, 0.6]), put(ring(1.07, 0.09), () => 0.85 + rand() * 0.35, (p) => greener([stone, 0.95], grow(p))),
      put(ring(1, 0.07), () => 0.2 + rand() ** 2 * 0.5, (p) => greener(mossy(stone, p, cover * 0.55), grow(p) * 0.8)), put(top, () => 0, (p) => mossy(stone, p, cover))];
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [lo, hi] = [levels[k], levels[k + 1]];
      this.tri(lo[i][0], lo[j][0], hi[j][0], lo[i][1], lo[j][1], hi[j][1]); this.tri(lo[i][0], hi[j][0], hi[i][0], lo[i][1], hi[j][1], hi[i][1]);
    }
    this.crown(top, at, stone, cover);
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

export function createCrags(scene) {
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
    const crown = b.h - b.u * DIP.u - b.v * DIP.v, cover = b.lying ? 1 : clamp(0.15 + rand() * 0.75 - Math.max(0, b.h - 7) * 0.06); // nahoře na slunci je mechu míň
    const base = GREY[Math.floor(rand() * GREY.length)].clone().lerp(BEIGE, rand() ** 2 * 0.5), tint = () => base.clone().multiplyScalar(0.9 + rand() * 0.18);
    const grow = northern(b, clamp(cover + 0.25));
    // spáry pod vrškem, v osách vrstev; blokem jich projde jen část, jinak by skála vypadala jako zeď
    const cuts = [0, ...(b.lying ? [] : levels).map((l) => crown - l).filter((d) => d > 0.55 && d < -foot - 0.4 && rand() < 0.55).sort((p, q) => p - q), -foot];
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
      const lean = 0.93 + rand() * 0.06, side = tint(), top = side.clone().multiplyScalar(1.08).lerp(MOSS, i ? 0.15 : 0);
      if (b.lying) near.boulder(at, b.hw, b.hd, -foot, side, cover, rand, grow);
      else if (!i) near.capped(ring, lean, at, cuts[1], side, top, cover, ring.map(() => 0.1 + rand() ** 2 * 0.7), grow);
      else near.prism(ring.map(([x, z]) => at(x, z, cuts[i + 1])), ring.map(([x, z]) => at(x * lean, z * lean, cuts[i])), side, top, 0.78, true, grow);
    }
    const side = GREY[1].clone().multiplyScalar(0.93);
    far.prism(corners.map(([x, z]) => at(x, z, -foot)), corners.map(([x, z]) => at(x, z, 0)), side, GREY[2].clone().lerp(MOSS, cover * 0.55), 0.75, false, grow);
    addSolid({ x: b.x, z: b.z, rot: b.rot, hw: b.hw, hd: b.hd, top: b.height });
  }
  const shapes = GREY.map(() => block([[-1.2, 0.95], [0.35, 1.04], [0.95, 0.76]], 6, 0xffffff, rand, 0.1));
  CRAG_STONES.forEach(({ x, y, z, r, rot, crag }, i) => {
    const shape = shapes[i % shapes.length].clone().scale(r, r, r).rotateY(rot).translate(x, y, z), p = shape.attributes.position, shade = shape.attributes.color, color = GREY[i % GREY.length].clone().multiplyScalar(0.88);
    const v = (k) => [p.getX(k), p.getY(k), p.getZ(k)], t = (k) => [color, shade.getX(k)];
    const normal = shapes[i % shapes.length].attributes.normal, cover = [0.95, 0.3, 0.7, 0][i % 4];
    for (const m of [parts[crag].near, parts[crag].far]) for (let k = 0; k < p.count; k += 3) {
      const grown = normal.getY(k) > 0.3, paint = (q) => (grown ? [mossy(color, v(q), cover * clamp(normal.getY(k)))[0], shade.getX(q)] : t(q));
      m.tri(v(k), v(k + 1), v(k + 2), paint(k), paint(k + 1), paint(k + 2));
    }
    addSolid({ x, z, r, top: (d) => y + r * (d < 0.76 ? 0.95 : 0.95 - (d - 0.76) * 2) });
  });
  const lods = parts.map(({ x, z, near, far }) => createLod(scene, near.geometry(), far.geometry(), mat, [new THREE.Matrix4().makeTranslation(x, CRAGS.y, z)], 95));
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); } };
}

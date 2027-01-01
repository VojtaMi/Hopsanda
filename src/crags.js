// Skály v severovýchodním lese: hranaté bloky ze šikmých vrstev, na všechny římsy jde doskočit.
import * as THREE from 'three';
import { BLOCKS, CRAGS, CRAG_STONES, DIP } from './cragplan.js';
import { createLod } from './lod.js';
import { block } from './scree.js';
import { addSolid } from './solids.js';
import { heightAt } from './terrain.js';
import { rng } from './utils.js';

const GREY = [0x838b85, 0x747d79, 0x8f958d, 0x7b837d].map((c) => new THREE.Color(c)), BEIGE = new THREE.Color(0xa1988a), MOSS = new THREE.Color(0x64763a);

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
  /** Jako prism, ale vršek pokrývá mech a nestejně přetéká přes hranu. drape: kolik metrů v kterém rohu. */
  mossy(low, high, side, moss, dark, drape) {
    const n = low.length, d = [side, dark], l = [side, 0.97], edge = [moss, 0.72], top = [moss, 1];
    const mid = high.map((h, i) => { const t = Math.min(0.85, drape[i] / (h[1] - low[i][1])); return h.map((v, k) => v + (low[i][k] - v) * t); });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.tri(low[i], low[j], mid[j], d, d, l); this.tri(low[i], mid[j], mid[i], d, l, l);
      this.tri(mid[i], mid[j], high[j], edge, edge, top); this.tri(mid[i], high[j], high[i], edge, top, top);
    }
    for (let i = 1; i < n - 1; i++) {
      this.tri(high[0], high[i], high[i + 1], top, top, top);
      this.tri(low[0], low[i + 1], low[i], d, d, d);
    }
  }
  /** Oblý ležící blok: obrys z dvanácti bodů, dole vypouklé břicho, nahoře mech různě přetéká přes oblinu. at(x, z, drop) jako u bloků. */
  boulder(at, hw, hd, foot, stone, moss, rand) {
    const n = 12, ring = (k, rough) => Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = -Math.sin(a), f = k * (1 + (rand() - 0.5) * rough) / Math.pow(c ** 4 + s ** 4, 0.25);
      return [c * f * hw, s * f * hd];
    });
    const put = (pts, drop) => pts.map(([x, z]) => at(x, z, drop()));
    const levels = [[put(ring(0.98, 0.06), () => foot), [stone, 0.6]], [put(ring(1.07, 0.09), () => 0.85 + rand() * 0.35), [stone, 0.95]], [put(ring(1, 0.07), () => 0.2 + rand() ** 2 * 0.5), [moss, 0.8]], [put(ring(0.74, 0.1), () => 0), [moss, 1]]];
    for (let k = 0; k < 3; k++) {
      const [lo, dark] = levels[k], [hi, light] = levels[k + 1], rim = k === 1 ? [stone, 1.02] : light, from = k === 2 ? [moss, 0.75] : dark;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.tri(lo[i], lo[j], hi[j], from, from, rim); this.tri(lo[i], hi[j], hi[i], from, rim, rim); }
    }
    const top = levels[3][0];
    for (let i = 1; i < n - 1; i++) this.tri(top[0], top[i], top[i + 1], [moss, 1], [moss, 1], [moss, 1]);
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
    const crown = b.h - b.u * DIP.u - b.v * DIP.v, moss = b.lying ? 1 : rand() < 0.62 - Math.max(0, b.h - 9) * 0.05 ? 0.75 + rand() * 0.25 : 0; // nahoře na slunci je mechu míň
    const base = GREY[Math.floor(rand() * GREY.length)].clone().lerp(BEIGE, rand() ** 2 * 0.5), tint = () => base.clone().multiplyScalar(0.9 + rand() * 0.18);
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
      const lean = 0.93 + rand() * 0.06, side = tint(), top = side.clone().multiplyScalar(1.08).lerp(MOSS, i ? 0.25 : moss);
      const low = ring.map(([x, z]) => at(x, z, cuts[i + 1])), high = ring.map(([x, z]) => at(x * lean, z * lean, cuts[i]));
      if (b.lying) near.boulder(at, b.hw, b.hd, -foot, side, top, rand);
      else if (!i && moss) near.mossy(low, high, side, top, 0.78, ring.map(() => 0.08 + rand() ** 2 * 0.85));
      else near.prism(low, high, side, top, 0.78, true);
    }
    const side = GREY[1].clone().multiplyScalar(0.93);
    far.prism(corners.map(([x, z]) => at(x, z, -foot)), corners.map(([x, z]) => at(x, z, 0)), side, GREY[2].clone().lerp(MOSS, moss), 0.75, false);
    addSolid({ x: b.x, z: b.z, rot: b.rot, hw: b.hw, hd: b.hd, top: b.height });
  }
  const shapes = GREY.map(() => block([[-1.2, 0.95], [0.35, 1.04], [0.95, 0.76]], 6, 0xffffff, rand, 0.1));
  CRAG_STONES.forEach(({ x, y, z, r, rot, crag }, i) => {
    const shape = shapes[i % shapes.length].clone().scale(r, r, r).rotateY(rot).translate(x, y, z), p = shape.attributes.position, shade = shape.attributes.color, color = GREY[i % GREY.length].clone().multiplyScalar(0.88);
    const v = (k) => [p.getX(k), p.getY(k), p.getZ(k)], t = (k) => [color, shade.getX(k)];
    const normal = shapes[i % shapes.length].attributes.normal, green = i % 3 < 2; // dva ze tří mají mechovou čepici
    for (const m of [parts[crag].near, parts[crag].far]) for (let k = 0; k < p.count; k += 3) {
      const cap = green && normal.getY(k) > 0.75;
      m.tri(v(k), v(k + 1), v(k + 2), ...(cap ? [[MOSS, 1], [MOSS, 1], [MOSS, 1]] : [t(k), t(k + 1), t(k + 2)]));
    }
    addSolid({ x, z, r, top: (d) => y + r * (d < 0.76 ? 0.95 : 0.95 - (d - 0.76) * 2) });
  });
  const lods = parts.map(({ x, z, near, far }) => createLod(scene, near.geometry(), far.geometry(), mat, [new THREE.Matrix4().makeTranslation(x, CRAGS.y, z)], 95));
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); } };
}

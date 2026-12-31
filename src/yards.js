// Život kolem domů v městečku: dvorky s ploty, zdmi a staveními, zahrádky, hospoda, náměstíčko s kovárnou a kaplička.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { createLod } from './lod.js';
import { addSolid } from './solids.js';
import { CHAPEL, COURT, NOOK, PLAZA, TOWN, WORKYARD, heightAt } from './terrain.js';
import { FLOWERPOT, LADDER, TOWN_PLAN, inside } from './town.js';
import { rng } from './utils.js';

const PANEL = 2.4, WOOD = 0x7a5838, DARK = 0x5a3d28;
const cyl = (a, b, h, n = 8, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
const BLOOMS = [0xd8433a, 0xe8b23a, 0xd76aa0, 0xf0ead8];

/** Díl plotu ze dvou vodorovných prken dlouhý PANEL metrů, zblízka i zdálky stejný, aby nepřeskakoval. */
function planks() {
  const g = new Builder().box(0.13, 1.35, 0.13, DARK, -PANEL / 2, 0.42, 0).box(PANEL, 0.24, 0.05, 0x8a6641, 0, 0.36, 0.08).box(PANEL, 0.24, 0.05, 0x957048, 0, 0.8, 0.08).geometry();
  return [g, g];
}
/** Díl zastřiženého živého plotu, zblízka i zdálky stejný. Přesahuje, ať jsou rohy plné. */
function hedgerow() {
  const g = new Builder().box(PANEL + 0.5, 1.1, 0.6, 0x4d6f2d, 0, 0.45, 0).box(PANEL + 0.5, 0.06, 0.6, 0x5d8236, 0, 1.03, 0).geometry();
  return [g, g];
}

/** b: velké tvary, fine: drobnosti viditelné jen zblízka, glow: světla. */
export function createYards(scene, b, fine, glow) {
  const rand = rng(388), put = (p, ...more) => { const y = heightAt(p.x, p.z); for (const q of more) q.at(p.x, y, p.z, p.rot ?? 0); return y; };

  // --- ploty ---
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.5, side: THREE.DoubleSide });
  const fences = [planks(), hedgerow()].map(([near, far], k) => {
    const places = TOWN_PLAN.fences.filter((f) => f.hedge === (k === 1)).map(({ a, b: e }) => {
      const ha = heightAt(a.x, a.z), hb = heightAt(e.x, e.z), dx = e.x - a.x, dz = e.z - a.z, l = Math.hypot(dx, dz);
      addSolid({ x: (a.x + e.x) / 2, z: (a.z + e.z) / 2, rot: Math.atan2(-dz, dx), hw: l / 2, hd: k ? 0.24 : 0.1, top: Math.max(ha, hb) + 1.05, noStand: true });
      // zkosí se podle svahu, sloupky zůstanou svisle
      return new THREE.Matrix4().makeBasis(new THREE.Vector3(dx / PANEL, (hb - ha) / PANEL, dz / PANEL), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dz / l, 0, dx / l)).setPosition((a.x + e.x) / 2, (ha + hb) / 2, (a.z + e.z) / 2);
    });
    return createLod(scene, near, far, mat, places, k ? 24 : 30, false);
  });

  // --- do ulice: kamenná zeď po dílech podle svahu, nebo nízké stavení s vraty ---
  /** Dvoukřídlá vrata v ploše z, od země. */
  const gate = (w, h, z) => { b.box(w, h, 0.08, 0x6b4a2f, 0, h / 2, z).box(w + 0.3, 0.2, 0.16, DARK, 0, h + 0.08, z); fine.box(0.05, h, 0.03, 0x3a2a1c, 0, h / 2, z + 0.05); for (const y of [0.4, h - 0.4]) fine.box(w - 0.1, 0.13, 0.04, DARK, 0, y, z + 0.06); };
  for (const w of TOWN_PLAN.walls) {
    const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / 2.6)), door = w.gate && n > 2 ? n >> 1 : -1, rot = Math.atan2(-dz, dx);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, p = { x: w.a.x + dx * t, z: w.a.z + dz * t, rot }, e = l / n / 2, hs = [-1, 1].map((s) => heightAt(p.x + dx / l * e * s, p.z + dz / l * e * s)), y = Math.max(...hs);
      for (const q of [b, fine]) q.at(p.x, y, p.z, rot);
      if (k === door) { for (const s of [-1, 1]) gate(e * 2 - 0.4, 2, s * 0.06); } else b.box(e * 2 + 0.02, 2.4, 0.34, [0x9a9082, 0x8f8576, 0xa39888][k % 3], 0, 0.6, 0).box(e * 2 + 0.06, 0.12, 0.5, 0x8a5a44, 0, 1.84, 0);
      addSolid({ ...p, hw: e + 0.05, hd: 0.22, top: y + 1.9, noStand: true });
    }
  }
  for (const s of TOWN_PLAN.barns) {
    const y = put(s, b, fine), h = 2.5, rise = 1.5, o = 0.35, c = [0xe0cfae, 0xcbb994, 0x8f8576][Math.floor(rand() * 3)];
    // hřeben podél ulice, štíty k sousedům
    const side = new THREE.Shape([[-s.hd, -1], [s.hd, -1], [s.hd, h], [0, h + rise], [-s.hd, h]].map((p) => new THREE.Vector2(...p))), k = rise / s.hd;
    const roof = new THREE.Shape([[-s.hd - o, h - o * k], [0, h + rise], [s.hd + o, h - o * k], [s.hd + o, h - o * k + 0.25], [0, h + rise + 0.28], [-s.hd - o, h - o * k + 0.25]].map((p) => new THREE.Vector2(...p)));
    b.add(new THREE.ExtrudeGeometry(side, { depth: s.w, bevelEnabled: false }).translate(0, 0, -s.hw).rotateY(Math.PI / 2), c, 0, 0, 0);
    b.add(new THREE.ExtrudeGeometry(roof, { depth: s.w + 0.3, bevelEnabled: false }).translate(0, 0, -s.hw - 0.15).rotateY(Math.PI / 2), 0x8a4a34, 0, 0, 0);
    gate(2.6, 2.1, s.hd + 0.03);
    b.box(0.7, 0.55, 0.06, 0x2f2a28, s.hw - 1.1, 1.6, s.hd + 0.02);
    addSolid({ ...s, hw: s.hw + 0.1, hd: s.hd + 0.15, top: (_, lz) => y + h + rise * (1 - Math.min(1, Math.abs(lz) / s.hd)) });
  }

  // --- co stojí na dvorku ---
  for (const s of TOWN_PLAN.sheds) {
    const y = put(s, b, fine), c = [0x7a5434, 0x6d5138, 0x84603c][Math.floor(rand() * 3)];
    b.box(s.w, 2.3, s.d, c, 0, 0.85, 0).box(s.w + 0.5, 0.12, s.d + 0.6, 0x6b4a38, 0, 2.1, 0, 0.2);
    fine.box(0.85, 1.7, 0.06, DARK, 0, 0.88, s.d / 2 + 0.02).box(0.06, 0.16, 0.06, 0x2c2a28, 0.3, 0.9, s.d / 2 + 0.06);
    addSolid({ ...s, hw: s.w / 2, hd: s.d / 2, top: y + 2.2 });
  }
  for (const p of TOWN_PLAN.beds) {
    put(p, fine); fine.box(p.w, 0.3, p.d, 0x4a3220, 0, 0.02, 0);
    if (p.green) for (let i = 0; i < 5; i++) fine.add(new THREE.IcosahedronGeometry(0.24, 0).scale(1, 0.75, 1), i % 2 ? 0x6d9a4e : 0x7fa655, -1.02 + i * 0.51, 0.27, (rand() - 0.5) * 0.12, 0, i);
    else for (let i = 0; i < 6; i++) fine.add(new THREE.IcosahedronGeometry(0.17, 0), i % 2 ? 0x5d7f35 : BLOOMS[Math.floor(rand() * 4)], -1.05 + i * 0.42, 0.28, (rand() - 0.5) * 0.4, i, i);
  }
  for (const p of TOWN_PLAN.piles) {
    const y = put(p, fine);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) fine.add(cyl(0.13, 0.13, 0.7, 5), (r + i) % 2 ? 0x9a734a : 0x84603c, (i - (5 - r) / 2) * 0.27, 0.13 + r * 0.23, 0, Math.PI / 2);
    addSolid({ ...p, hw: 0.8, hd: 0.35, top: y + 0.7 });
  }
  // --- prádlo: každá šňůra je jinak dlouhá, jinak natočená a visí na ní něco jiného ---
  const cloth = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(...q)))); // visí od nuly dolů
  const sheet = (w, h) => cloth([[-w / 2, -h], [w / 2, -h], [w / 2, 0], [-w / 2, 0]]);
  const shirt = (s) => cloth([[-0.24, -0.72], [0.24, -0.72], [0.24, -0.24], [0.42, -0.34], [0.5, -0.18], [0.2, 0], [-0.2, 0], [-0.5, -0.18], [-0.42, -0.34], [-0.24, -0.24]].map(([u, v]) => [u * s, v * s]));
  const trousers = (s) => cloth([[-0.22, 0], [0.22, 0], [0.27, -0.95], [0.06, -0.95], [0, -0.32], [-0.06, -0.95], [-0.27, -0.95]].map(([u, v]) => [u * s, v * s]));
  const WHITES = [0xf0ead8, 0xe6e2da, 0xf4f0e6], COLORS = [0x7f9cb8, 0xc8685a, 0xd9b45c, 0x7d9a6a, 0x9a7fa6, 0x4f6a8a, 0xb98a6a, 0xd9a0a8], wash = rng(515), pick = (list) => list[Math.floor(wash() * list.length)];
  // [šířka, tvar, barva]: povlečení, košile, kalhoty, ručníky, dětské věci a ponožky
  const ITEMS = [() => [1.35, sheet(1.25, 1.05), pick(WHITES)], () => [0.95, shirt(0.95), pick([...WHITES, ...COLORS])], () => [0.65, trousers(1), pick([0x4f6a8a, 0x6a5a4a, 0x7f9cb8])], () => [0.55, sheet(0.45, 0.75), pick(COLORS)], () => [0.62, shirt(0.6), pick(COLORS)], () => [0.24, sheet(0.13, 0.32), pick([...WHITES, 0x4a4a55])]];
  const LOADS = [[0, 0, 3], [1, 1, 2, 4], [3, 3, 5, 5, 5, 5, 1], [2, 1, 4, 4], [0, 3, 3, 3], [4, 4, 5, 5, 2], [1, 0]];
  TOWN_PLAN.lines.forEach((p, i) => {
    const load = LOADS[i % LOADS.length].map((k) => ITEMS[k]()), used = load.reduce((s, [w]) => s + w, 0), half = Math.min(2, Math.max(1.5, used / 2 + 0.25 + wash() * 0.3)), h = 1.75 + wash() * 0.2;
    Object.assign(p, { along: (p.rot ?? 0) + (i % 3 === 1 ? Math.PI / 2 : 0) + (wash() - 0.5) * 0.5, half }); // podle toho se k ní postaví ten, kdo věší
    put({ ...p, rot: p.along }, fine);
    fine.add(cyl(0.26, 0.2, 0.26, 9), 0xa8824c, 0.62, 0.13, half - 0.1).add(cyl(0.22, 0.2, 0.08, 7), 0xe6e2da, 0.62, 0.27, half - 0.1);
    for (const v of [-half, half]) fine.box(0.09, h + 0.2, 0.09, DARK, 0, h / 2 - 0.05, v);
    fine.box(0.02, 0.02, half * 2, 0xd8d0c0, 0, h, 0);
    let v = -half + 0.15 + wash() * Math.max(0, half * 2 - 0.3 - used); // volný kus šňůry je pokaždé jinde
    for (const [w, geo, c] of load) { fine.add(geo, c, 0, h, v + w / 2, 0, Math.PI / 2 + (wash() - 0.5) * 0.12); v += w; }
  });

  // --- před průčelím je jen metr: záhonek, lavička nebo sud ---
  for (const h of TOWN_PLAN.houses) {
    const u = h.w * 0.2, v = h.hd + 0.42, at = (a, c) => ({ x: h.x + a * Math.cos(h.rot) + c * Math.sin(h.rot), z: h.z - a * Math.sin(h.rot) + c * Math.cos(h.rot), rot: h.rot }), roll = rand(), y = heightAt(h.x, h.z);
    const foot = at(u, v), low = heightAt(foot.x, foot.z), kind = h.kind || Math.abs(low - y) > 0.5 ? 1 : roll;
    fine.at(h.x, low, h.z, h.rot);
    if (kind < 0.4) {
      fine.box(2.8, 0.34, 0.6, 0x8f8576, u, 0.1, v).box(2.6, 0.06, 0.44, 0x4a3220, u, 0.28, v);
      const bloom = BLOOMS[Math.floor(rand() * 4)];
      for (let i = 0; i < 9; i++) fine.add(new THREE.IcosahedronGeometry(0.13 + rand() * 0.05, 0), i % 3 ? bloom : 0x55722f, u - 1.15 + i * 0.29, 0.42 + rand() * 0.1, v + (rand() - 0.5) * 0.24, i, i);
    } else if (kind < 0.62) {
      fine.box(1.7, 0.08, 0.42, 0x8a6440, u, 0.46, v).box(1.7, 0.34, 0.06, 0x8a6440, u, 0.78, v - 0.2);
      for (const s of [-0.65, 0.65]) fine.box(0.09, 0.46, 0.4, 0x4a3a2c, u + s, 0.22, v);
      addSolid({ ...at(u, v), hw: 0.85, hd: 0.22, top: low + 0.5 });
    } else if (kind < 0.76) {
      fine.add(cyl(0.3, 0.27, 0.85, 9), 0x7a5536, h.w / 2 - 0.5, 0.42, v).add(cyl(0.31, 0.31, 0.05, 9), 0x4a4644, h.w / 2 - 0.5, 0.62, v);
      addSolid({ ...at(h.w / 2 - 0.5, v), r: 0.32, top: low + 0.85 });
    }
    if (h.kind === 'hospoda') pub(h, y, at);
    if (h.kind === 'kovarna') smithy(h, y, at);
  }

  /** Vývěsní štít s korbelem, stoly a sudy na náměstí. */
  function pub(h, y, at) {
    for (const q of [b, glow, fine]) q.at(h.x, y, h.z, h.rot);
    const f = h.hd, u = -h.w / 2 + 2.6;
    b.box(0.09, 0.09, 1.7, 0x24282a, u, 3.55, f + 0.85).box(0.07, 0.07, 1.1, 0x24282a, u, 3.2, f + 0.45, -0.75).box(0.12, 1.15, 1.15, 0x4b2f1e, u, 2.85, f + 1.05).box(0.16, 0.95, 0.95, 0xe9d29a, u, 2.85, f + 1.05);
    for (const s of [-1, 1]) b.box(0.05, 0.5, 0.36, 0xc98a2c, u + s * 0.1, 2.76, f + 1.05).box(0.06, 0.16, 0.42, 0xfffaf0, u + s * 0.1, 3.06, f + 1.05).box(0.05, 0.3, 0.07, 0x8a5a2c, u + s * 0.1, 2.76, f + 1.32);
    glow.add(new THREE.SphereGeometry(0.16, 8, 6), 0xffc878, u + 1.1, 2.75, f + 0.3);
    for (const [a, c] of [[-1.4, 2.4], [2, 2.6]]) {
      b.box(1.9, 0.08, 0.8, 0x94703f, a, 0.78, f + c).box(0.12, 0.76, 0.6, DARK, a - 0.7, 0.38, f + c).box(0.12, 0.76, 0.6, DARK, a + 0.7, 0.38, f + c);
      for (const s of [-1, 1]) b.box(1.9, 0.07, 0.3, 0x8a6440, a, 0.45, f + c + s * 0.75).box(0.1, 0.44, 0.26, DARK, a - 0.75, 0.22, f + c + s * 0.75).box(0.1, 0.44, 0.26, DARK, a + 0.75, 0.22, f + c + s * 0.75);
      for (const s of [-0.5, 0.35]) fine.add(cyl(0.07, 0.08, 0.2, 7), 0xd9a040, a + s, 0.92, f + c + s * 0.3).add(cyl(0.075, 0.075, 0.05, 7), 0xfffaf0, a + s, 1.03, f + c + s * 0.3);
      addSolid({ ...at(a, f + c), hw: 1, hd: 0.95, top: y + 0.8 });
    }
    for (const [a, r] of [[h.w / 2 - 0.4, 0.42], [h.w / 2 - 1.25, 0.36]]) {
      b.add(cyl(r, r * 0.9, r * 2.3, 10), 0x7a5536, a, r * 1.15, f + 0.55).add(cyl(r * 1.04, r * 1.04, 0.06, 10), 0x4a4644, a, r * 1.7, f + 0.55);
      addSolid({ ...at(a, f + 0.55), r, top: y + r * 2.3 });
    }
  }

  /** Přístřešek s výhní a kovadlinou vedle domu, nad dveřmi podkova. */
  function smithy(h, y, at) {
    b.at(h.x, y, h.z, h.rot); glow.at(h.x, y, h.z, h.rot);
    const u = h.hw + 2, R = 0x5a4038;
    for (const v of [-2.4, 2.4]) b.box(0.2, 2.7, 0.2, DARK, u + 1.7, 1.25, v);
    b.box(4.4, 0.16, 5.8, R, u, 2.95, 0, 0, 0, -0.17).box(0.16, 0.2, 5.2, DARK, u + 1.7, 2.6, 0);
    b.box(1.5, 1, 1.5, 0x7d746a, h.hw + 0.8, 0.45, -1.7).box(0.8, 2.6, 0.8, 0x7d746a, h.hw + 0.5, 2.1, -1.9); glow.box(0.95, 0.1, 0.95, 0xff7a2c, h.hw + 0.95, 0.96, -1.6);
    b.add(cyl(0.3, 0.36, 0.55, 8), 0x6b4a2f, u + 0.5, 0.27, 0.2).box(0.62, 0.22, 0.28, 0x33363a, u + 0.5, 0.68, 0.2).add(new THREE.ConeGeometry(0.12, 0.4, 6), 0x33363a, u + 0.98, 0.72, 0.2, 0, 0, -Math.PI / 2);
    b.add(new THREE.TorusGeometry(0.62, 0.07, 5, 14), WOOD, h.hw + 0.22, 0.66, 1.6, 0, Math.PI / 2 + 0.2);
    for (let i = 0; i < 4; i++) b.box(0.07, 1.2, 0.07, WOOD, h.hw + 0.22, 0.66, 1.6, i * Math.PI / 4, 0.2);
    b.add(new THREE.TorusGeometry(0.42, 0.1, 5, 12, 4.3).rotateZ(-0.58 - Math.PI / 2 + Math.PI), 0x3a3d42, -h.w / 2 + 1.7, 3.1, h.hd + 0.14);
    addSolid({ ...at(h.hw + 0.8, -1.7), hw: 0.75, hd: 0.75, top: y + 1 }); addSolid({ ...at(u + 0.6, 0.2), r: 0.4, top: y + 0.8 });
    for (const v of [-2.4, 2.4]) addSolid({ ...at(u + 1.7, v), r: 0.14, top: y + 2.6, noStand: true });
    addSolid({ ...at(u, 0), hw: 2.2, hd: 2.9, top: (lx) => y + 3 - lx * 0.17, bottom: y + 2.4 });
  }

  // --- náměstíčko: roubená studna uprostřed, lípa s lavičkou ---
  {
    const { x, z } = PLAZA, S = 0xa79c8e, y = put(PLAZA, b, fine);
    b.add(cyl(1.15, 1.25, 1.1, 10, true), S, 0, 0.35, 0).add(new THREE.TorusGeometry(1.1, 0.14, 4, 10), 0xb8ad9c, 0, 0.92, 0, Math.PI / 2).add(new THREE.CircleGeometry(1.05, 10), 0x2f4a52, 0, 0.6, 0, -Math.PI / 2);
    for (const s of [-1, 1]) b.box(0.16, 2.2, 0.16, DARK, s * 1.12, 1.5, 0).box(2.9, 0.1, 1.15, 0x8a4a34, 0, 2.86, s * 0.45, s * 0.7);
    b.add(cyl(0.1, 0.1, 2.3, 7), WOOD, 0, 1.95, 0, 0, 0, Math.PI / 2);
    fine.add(cyl(0.02, 0.02, 0.6, 4), 0xd8c8a0, 0, 1.6, 0).add(cyl(0.18, 0.14, 0.32, 8), WOOD, 0, 1.2, 0).add(new THREE.TorusGeometry(0.22, 0.03, 4, 10), 0x33363a, 1.28, 1.95, 0, 0, Math.PI / 2);
    addSolid({ x, z, r: 1.3, top: y + 1.05 }); addSolid({ x, z, hw: 1.4, hd: 0.8, top: y + 3.1, bottom: y + 2.4 });

    const t = { x: x - 4.9, z: z + 0.6 }, ty = put(t, b, fine), leaf = [0x6f9440, 0x628638, 0x7da34a];
    b.add(cyl(0.24, 0.4, 3.2, 8), 0x5d4a38, 0, 1.4, 0).add(cyl(1, 1.1, 0.4, 10), 0x8f8576, 0, 0.05, 0);
    [[0, 5.2, 0, 2.1], [1.2, 4.3, 0.5, 1.5], [-1.1, 4.4, 0.7, 1.5], [-0.2, 4.2, -1.3, 1.5], [0.2, 6.6, 0.1, 1.4]].forEach(([u, v, w, r], i) => b.add(new THREE.IcosahedronGeometry(r, 1), leaf[i % 3], u, v, w, i, i));
    addSolid({ ...t, r: 0.42, top: ty + 3, noStand: true });
    b.at(t.x + 1.7, ty, t.z, Math.PI / 2).box(1.8, 0.08, 0.45, 0x8a6440, 0, 0.46, 0).box(1.8, 0.36, 0.06, 0x8a6440, 0, 0.8, -0.22);
    for (const s of [-0.7, 0.7]) b.box(0.1, 0.46, 0.42, 0x4a3a2c, s, 0.22, 0);
    addSolid({ x: t.x + 1.7, z: t.z, rot: Math.PI / 2, hw: 0.9, hd: 0.25, top: ty + 0.5 });
  }

  // --- společný dvorek na konci Hradní: dlouhý stůl s lavicemi a lavička u zdi ---
  {
    const y = put(COURT.table, b, fine), q = put(TOWN_PLAN.seat, b);
    b.at(COURT.table.x, y, COURT.table.z, COURT.table.rot).box(3.2, 0.08, 0.85, 0x8a6a44, 0, 0.78, 0);
    for (const u of [-1.2, 1.2]) b.box(0.1, 0.9, 0.7, DARK, u, 0.32, 0);
    for (const s of [-1, 1]) { b.box(3, 0.07, 0.32, 0x7d5c3a, 0, 0.46, s * 0.82); for (const u of [-1.2, 1.2]) b.box(0.1, 0.6, 0.28, DARK, u, 0.15, s * 0.82); }
    fine.add(cyl(0.11, 0.09, 0.26, 8), 0xb9c6cf, 0.3, 0.95, 0.05).add(cyl(0.19, 0.12, 0.1, 9), 0xd8c8a0, -0.4, 0.87, -0.1);
    for (const [u, v] of [[-0.9, 0.25], [0.8, -0.24], [0.1, 0.28]]) fine.add(cyl(0.05, 0.05, 0.12, 7), 0xf0ead8, u, 0.88, v);
    addSolid({ ...COURT.table, hw: 1.65, hd: 1, top: y + 0.8 });
    b.at(TOWN_PLAN.seat.x, q, TOWN_PLAN.seat.z, TOWN_PLAN.seat.rot).box(1.9, 0.08, 0.42, 0x8a6440, 0, 0.46, 0);
    for (const u of [-0.7, 0.7]) b.box(0.1, 0.6, 0.36, 0x4a3a2c, u, 0.15, 0);
    addSolid({ ...TOWN_PLAN.seat, hw: 0.95, hd: 0.22, top: q + 0.5 });
  }

  // --- průjezd mezi domy: zeď s obloukem, nad ním stříška, dlažba pokračuje pod ní ---
  for (const p of TOWN_PLAN.passages) {
    const y = put(p, b, glow, fine), W = p.w / 2 + 0.1, R = 2.6, h = 4.4, rise = 1.2, D = p.d / 2, u = p.open;
    const s = new THREE.Shape([[-W, -1], [u - R, -1], [u - R, 2.3]].map((q) => new THREE.Vector2(...q)));
    s.absellipse(u, 2.3, R, 1.2, Math.PI, 0, true); s.lineTo(u + R, -1); s.lineTo(W, -1); s.lineTo(W, h); s.lineTo(-W, h); s.closePath();
    b.add(new THREE.ExtrudeGeometry(s, { depth: p.d, bevelEnabled: false, curveSegments: 7 }), 0xd9c9a4, 0, 0, -D);
    const roof = new THREE.Shape([[-D - 0.4, h - 0.1], [0, h + rise], [D + 0.4, h - 0.1], [D + 0.4, h + 0.18], [0, h + rise + 0.3], [-D - 0.4, h + 0.18]].map((q) => new THREE.Vector2(...q)));
    b.add(new THREE.ExtrudeGeometry(roof, { depth: W * 2, bevelEnabled: false }).translate(0, 0, -W).rotateY(Math.PI / 2), 0x9c4a30);
    for (const v of [-1, 1]) { // trám nad obloukem, podezdívka a lucerna
      b.box(W * 2, 0.2, 0.1, DARK, 0, 4.1, v * (D + 0.04));
      for (const [l, r] of [[-W, u - R], [u + R, W]]) if (r - l > 0.2) b.box(r - l + 0.12, 0.7, p.d + 0.16, 0x8f8576, (l + r) / 2, 0, 0);
    }
    const left = u - R + W, m = -W + left / 2;
    if (left > 2) { // širší pilíř má dvířka a sud
      b.box(1.1, 2, 0.08, 0x6b4a2f, m, 1.05, D + 0.05).box(1.3, 0.16, 0.14, DARK, m, 2.12, D + 0.06);
      fine.add(cyl(0.3, 0.27, 0.85, 9), 0x7a5536, m + 1.05, 0.42, D + 0.42).add(cyl(0.31, 0.31, 0.05, 9), 0x4a4644, m + 1.05, 0.62, D + 0.42);
    }
    b.box(0.05, 0.3, 0.05, 0x24282a, u, 3.4, 0); glow.add(new THREE.SphereGeometry(0.16, 8, 6), 0xffc878, u, 3.16, 0);
    for (const [l, r] of [[-W, u - R], [u + R, W]]) if (r - l > 0.2) addSolid({ ...inside(p, (l + r) / 2, 0), hw: (r - l) / 2, hd: D, top: y + h });
    addSolid({ ...p, hw: W, hd: D + 0.3, top: (_, v) => y + h + 0.3 + rise * (1 - Math.min(1, Math.abs(v) / D)), bottom: y + 3.2 });
  }

  // --- kout u Rybniční: svatý u zdi, vedle něj lavička ---
  {
    const p = NOOK.statue, y = put(p, b, fine), S = 0xb3a896;
    b.box(1.5, 0.5, 1.3, 0x8f8576, 0, 0.1, 0).box(1, 1.3, 0.9, 0xa79c8e, 0, 0.95, 0).box(1.25, 0.16, 1.1, 0xb8ad9c, 0, 1.66, 0);
    b.add(cyl(0.2, 0.42, 1.35, 9), S, 0, 2.4, 0).add(new THREE.SphereGeometry(0.19, 9, 7), S, 0, 3.26, 0).add(cyl(0.14, 0.2, 0.14, 8), S, 0, 3.44, 0).box(0.62, 0.17, 0.2, S, 0, 2.72, 0.2).box(0.1, 0.62, 0.05, 0x9b9082, 0.08, 2.72, 0.34, 0, 0, -0.35).box(0.34, 0.09, 0.05, 0x9b9082, 0.03, 2.85, 0.34, 0, 0, -0.35);
    b.add(new THREE.TorusGeometry(0.34, 0.022, 4, 16), 0xe0b04a, 0, 3.36, -0.16);
    for (let i = 0; i < 5; i++) b.add(new THREE.OctahedronGeometry(0.06, 0), 0xe0b04a, Math.cos(i * 0.79) * 0.34, 3.36 + Math.sin(i * 0.79) * 0.34, -0.16);
    for (let i = 0; i < 12; i++) { const u = -0.95 + i * 0.173; fine.add(new THREE.IcosahedronGeometry(0.13, 0), i % 3 ? BLOOMS[i % 4] : 0x55722f, u, 0.12, 0.85 + (i % 2) * 0.14, i, i); }
    addSolid({ ...p, hw: 0.75, hd: 0.65, top: y + 3.3, noStand: true });
    const h = TOWN_PLAN.houses.reduce((q, o) => (Math.hypot(o.x - NOOK.x, o.z - NOOK.z) < Math.hypot(q.x - NOOK.x, q.z - NOOK.z) ? o : q));
    const seat = { ...inside(h, -h.hw - 0.5, -1.2), rot: h.rot - Math.PI / 2 }, low = put(seat, b);
    b.box(1.9, 0.08, 0.44, 0x8a6440, 0, 0.46, 0).box(1.9, 0.36, 0.06, 0x8a6440, 0, 0.8, -0.22);
    for (const u of [-0.75, 0.75]) b.box(0.1, 0.6, 0.4, 0x4a3a2c, u, 0.15, 0);
    addSolid({ ...seat, hw: 0.95, hd: 0.25, top: low + 0.5 });
    put(NOOK.tree, b); b.add(cyl(0.95, 1, 0.3, 10), 0x8f8576, 0, 0.03, 0).add(cyl(0.8, 0.8, 0.04, 10), 0x4a3220, 0, 0.19, 0);
  }

  // --- pracovní kout u Hradní: litinová pumpa nad korytem a kamenný truhlík s květinami ---
  {
    const p = WORKYARD.pump, y = put(p, b, fine), G = 0x1f4a38, L = 0x2a5c47, S = 0x9a9082;
    // koryto podél zdi, voda sahá skoro po okraj
    b.box(2.5, 0.75, 0.16, S, 1.7, 0.22, 0.42).box(2.5, 0.75, 0.16, S, 1.7, 0.22, -0.42).box(0.16, 0.75, 1, S, 0.5, 0.22, 0).box(0.16, 0.75, 1, S, 2.9, 0.22, 0).box(2.3, 0.05, 0.7, 0x4f8494, 1.7, 0.47, 0);
    b.box(0.8, 0.55, 0.8, 0x8f8576, -0.25, 0.1, 0);
    // pumpa: patka, válec, okraj, hubice s kolenem a zahnutá páka na opačné straně
    b.add(cyl(0.24, 0.26, 0.1, 10), G, -0.25, 0.42, 0).add(cyl(0.12, 0.13, 0.5, 10), G, -0.25, 0.7, 0).add(cyl(0.145, 0.145, 0.05, 10), L, -0.25, 0.92, 0).add(cyl(0.17, 0.16, 0.5, 10), G, -0.25, 1.18, 0).add(cyl(0.21, 0.2, 0.05, 10), L, -0.25, 1.44, 0);
    b.add(cyl(0.075, 0.1, 0.62, 8), G, 0.2, 1.17, 0, 0, 0, Math.PI / 2 - 0.12).add(cyl(0.07, 0.085, 0.2, 8), G, 0.53, 1.09, 0, 0, 0, 0.35).add(cyl(0.1, 0.1, 0.03, 8), L, 0.57, 0.99, 0);
    b.box(0.05, 0.42, 0.07, L, -0.42, 1.62, 0, 0, 0, 0.35).add(cyl(0.018, 0.018, 0.5, 5), 0x8a908c, -0.25, 1.68, 0);
    b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.23, 1.92], [-0.34, 2.02], [-0.5, 1.96], [-0.57, 1.76], [-0.6, 1.45], [-0.7, 1.15], [-0.73, 0.9], [-0.68, 0.72]].map(([u, v]) => new THREE.Vector3(u, v, 0))), 14, 0.032, 5), L);
    fine.add(cyl(0.02, 0.035, 0.5, 5), 0xb9dde4, 0.58, 0.73, 0).add(cyl(0.2, 0.16, 0.34, 9), WOOD, 0.1, 0.17, 0.75);
    addSolid({ x: p.x + 1.7, z: p.z, hw: 1.3, hd: 0.52, top: y + 0.6 }); addSolid({ x: p.x - 0.25, z: p.z, r: 0.42, top: y + 1.9, noStand: true });

    const pot = FLOWERPOT, py = put(pot, b, fine);
    b.add(cyl(1.02, 1.1, 0.22, 16), 0xa79c8e, 0, 0.06, 0).add(cyl(1.12, 0.86, 0.62, 16), 0xb8ad9c, 0, 0.44, 0).add(cyl(1.22, 1.16, 0.14, 16), 0xcabfad, 0, 0.8, 0).add(cyl(1.06, 1.06, 0.06, 16), 0x4a3220, 0, 0.86, 0);
    b.add(new THREE.IcosahedronGeometry(0.98, 1).scale(1, 0.34, 1), 0x4d6f2d, 0, 0.92, 0).add(new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.95, 1), 0x587f33, 0, 1.3, 0);
    for (let i = 0; i < 26; i++) { // květy: venku červené, uprostřed bílé a růžové
      const ring = i < 15 ? 0 : 1, a = (i - ring * 15) / (ring ? 11 : 15) * 6.283 + ring * 0.2;
      b.add(new THREE.IcosahedronGeometry(0.15 + rand() * 0.05, 0), ring ? [0xf0ead8, 0xd76aa0][i % 2] : [0xd8433a, 0xc93430, 0xe0584a][i % 3], Math.cos(a) * (ring ? 0.62 : 0.94), ring ? 1.24 : 1.03, Math.sin(a) * (ring ? 0.62 : 0.94), i, i);
    }
    addSolid({ x: pot.x, z: pot.z, r: 1.15, top: py + 0.95 });
  }

  // --- ovocný sad na severním kraji: žebřík opřený o strom a košíky jablek ---
  {
    const { tree: t, rot, top, foot, baskets } = LADDER, y = put({ ...t, rot }, b, fine), tilt = -Math.atan2(foot - 0.3, top), L = Math.hypot(foot - 0.3, top) + 0.35;
    for (const s of [-1, 1]) b.box(0.07, L, 0.07, 0x8f6b45, s * 0.24, top / 2, (foot + 0.3) / 2, tilt);
    for (let i = 1; i < 8; i++) fine.box(0.46, 0.045, 0.045, WOOD, 0, top * i / 8, foot - (foot - 0.3) * i / 8);
    for (const [u, v] of baskets) {
      fine.add(cyl(0.3, 0.22, 0.34, 9), 0xa8824c, u, 0.15, v).add(cyl(0.32, 0.32, 0.05, 9), 0x8a6640, u, 0.32, v);
      for (let i = 0; i < 6; i++) fine.add(new THREE.IcosahedronGeometry(0.09, 0), i % 3 ? 0xc8301f : 0xd9b53a, u + Math.cos(i * 1.26) * (i ? 0.16 : 0), i ? 0.37 : 0.42, v + Math.sin(i * 1.26) * (i ? 0.16 : 0));
    }
    addSolid({ x: t.x + Math.sin(rot) * 0.8, z: t.z + Math.cos(rot) * 0.8, r: 0.35, top: y + 1.6, noStand: true });
  }

  // --- kaplička ---
  {
    const c = CHAPEL, y = put(c, b, glow, fine), P = 0xf0e4cc, w = c.hw, d = c.hd;
    b.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-w, -2], [w, -2], [w, 2.9], [0, 4.7], [-w, 2.9]].map((p) => new THREE.Vector2(...p))), { depth: d * 2, bevelEnabled: false }), P, 0, 0, -d);
    for (const s of [-1, 1]) b.box(2.85, 0.16, d * 2 + 0.6, 0x9c4a30, s * 1.08, 3.85, 0, 0, 0, -s * 0.755);
    b.box(w * 2 + 0.2, 0.5, d * 2 + 0.2, 0x8f8576, 0, 0.05, 0).box(0.9, 1.1, 0.9, P, 0, 4.9, d - 0.7).add(new THREE.ConeGeometry(0.85, 1.5, 4), 0x45504f, 0, 6.2, d - 0.7, 0, Math.PI / 4).add(new THREE.SphereGeometry(0.12, 6, 5), 0xe0b04a, 0, 7, d - 0.7);
    b.box(1.3, 2.1, 0.1, 0x4b3021, 0, 1.25, d + 0.03).box(1.6, 0.18, 0.6, 0xa79c8e, 0, 0.12, d + 0.35);
    glow.add(new THREE.CircleGeometry(0.34, 10), 0xffc070, 0, 3.2, d + 0.02); for (const s of [-1, 1]) glow.box(0.08, 1.2, 0.6, 0xffb85c, s * w, 1.9, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) fine.add(new THREE.IcosahedronGeometry(0.16, 0), i % 2 ? 0x55722f : BLOOMS[i], s * (1.1 + i * 0.2), 0.42, d + 0.35 + (i % 2) * 0.15, i, i);
    addSolid({ ...c, hw: w + 0.1, hd: d + 0.1, top: (lx) => y + 4.9 - Math.abs(lx) * 0.95 });
  }
  return { fences, update(camera) { for (const f of fences) f.update(camera); } };
}

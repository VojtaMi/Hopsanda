// Hrad podle Bezdězu: palác, kaple a velká věž jsou opravené, opevnění kolem nich se rozpadá.
// Zámek podle Lemberka (castle.js) čeká na jiné místo, na kopci se ukáže s adresou ?lemberk.
import * as THREE from 'three';
import { addSolid } from './solids.js';
import { rng } from './utils.js';

export const BEZDEZ = !new URLSearchParams(globalThis.location?.search ?? '').has('lemberk');
const WALL = 0xa8a294, TRIM = 0x8d887b, ROOF = 0x4c4d52, SPIRE = 0x5f9a82, HOLE = 0x2b2a2e;
const cyl = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
/** Budovy: půdorys a výška zdi. Všechny stojí zády k hradbě, mezi nimi nejsou uličky. */
export const HOUSES = [
  { x0: -20.8, x1: -9.5, z0: -21.8, z1: 1, h: 14, rise: 6.5 }, // palác
  { x0: -9.5, x1: 5, z0: -21.8, z1: -14, h: 10.5 }, // spojovací část s cimbuřím
  { x0: 5, x1: 20.8, z0: -21.8, z1: -9, h: 13, rise: 9, along: true }, // kaple
];
/** Rozpadlá zeď po svahu končí dolní věží: začátek a konec na východ od středu hradu. */
export const LOWER = { from: 26, to: 80 };
/** Vzdálenost od dolní zdi a věže, souřadnice jsou od středu hradu. */
export const lowerDist = (dx, dz) => (BEZDEZ ? Math.min(Math.hypot(dx - Math.min(LOWER.to, Math.max(LOWER.from, dx)), dz) - 0.9, Math.hypot(dx - LOWER.to, dz) - 4.6) : Infinity);
const KEEP = { x: -2.5, z: -15, r: 5.2, h: 35 };

/** Cimbuří věže. Rozpadlé má zuby různě vysoké a některé chybí. */
export function crown(b, r, h, n, rand, gone = 0.3) {
  for (let i = 0; i < n; i++) {
    if (rand && rand() < gone) continue;
    const a = (i / n) * Math.PI * 2, up = rand ? 0.5 + rand() * 1.4 : 1.2;
    b.box((r * Math.PI * 2) / n * 0.58, up, 0.8, WALL, Math.sin(a) * (r - 0.4), h + up / 2, Math.cos(a) * (r - 0.4), 0, a);
  }
}

export function bezdez(b, glow, { x, z }, heightAt) {
  const y = heightAt(x, z), rand = rng(77);
  /** Úzké gotické okno: kamenné ostění a tmavý otvor s lomeným vrškem. */
  const slit = (u, h, v, nx, nz, w = 0.8, t = 2.2, lit = false) => {
    const a = Math.atan2(nx, nz), shape = (w2, t2, up) => new THREE.ShapeGeometry(new THREE.Shape([[-w2, 0], [w2, 0], [w2, t2], [0, t2 + up], [-w2, t2]].map((p) => new THREE.Vector2(...p))));
    b.add(shape(w / 2 + 0.25, t + 0.1, w * 0.95), TRIM, u + nx * 0.14, h - 0.2, v + nz * 0.14, 0, a);
    (lit ? glow : b).add(shape(w / 2, t, w * 0.8), lit ? 0xffb85c : HOLE, u + nx * 0.26, h, v + nz * 0.26, 0, a);
  };
  for (const { x0, x1, z0, z1, h, rise, along } of HOUSES) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = along ? z1 - z0 : x1 - x0, d = along ? x1 - x0 : z1 - z0, rot = along ? Math.PI / 2 : 0;
    const prism = (pts, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth, bevelEnabled: false });
    b.at(x + cx, y, z + cz, rot);
    if (rise) {
      b.add(prism([[-w / 2, -3], [w / 2, -3], [w / 2, h], [0, h + rise], [-w / 2, h]], d), WALL, 0, 0, -d / 2);
      const s = rise / (w / 2), o = 0.35;
      b.add(prism([[-w / 2 - o, h - o * s], [0, h + rise], [w / 2 + o, h - o * s], [w / 2 + o, h - o * s + 0.35], [0, h + rise + 0.4], [-w / 2 - o, h - o * s + 0.35]], d - 2.2), ROOF, 0, 0, -d / 2 + 1.1);
      // štíty přečnívají nad střechu
      for (const e of [-d / 2, d / 2 - 1.1]) b.add(prism([[-w / 2, h - 1], [w / 2, h - 1], [w / 2, h + 0.9], [0.5, h + rise + 1.1], [-0.5, h + rise + 1.1], [-w / 2, h + 0.9]], 1.1), WALL, 0, 0, e);
    } else {
      b.box(w, h + 3, d, WALL, 0, h / 2 - 1.5, 0);
      for (let i = -w / 2 + 0.8; i < w / 2; i += 1.9) { const up = 0.4 + rand() * 0.9; if (rand() > 0.2) b.box(1.1, up, 0.8, WALL, i, h + up / 2, d / 2 - 0.4); }
    }
    addSolid({ x: x + cx, z: z + cz, rot, hw: w / 2 + 0.18, hd: d / 2 + 0.18, top: rise ? (lx) => y + h + 0.4 + rise * (1 - Math.min(1, Math.abs(lx) / (w / 2))) : y + h });
  }
  b.at(x, y, z); glow.at(x, y, z);
  const [P, , C] = HOUSES;
  for (let v = P.z1 - 2.5; v > -13; v -= 3.6) for (const h of [2.2, 8.6]) slit(P.x1, h, v, 1, 0, 0.9, 1.9, rand() < 0.55);
  for (let v = P.z1 - 2.5; v > -20; v -= 3.9) slit(P.x0, 9, v, -1, 0, 0.9, 1.9, rand() < 0.5);
  for (const u of [-18, -12.3]) for (const h of [2.4, 8.6]) slit(u, h, P.z1, 0, 1, 1, 2, h > 5);
  slit(-15.15, 14.4, P.z1, 0, 1, 1, 2, true);
  for (const u of [-18, -12.3]) slit(u, 9, P.z0, 0, -1, 0.9, 1.9);
  // kaple: vysoká okna a opěráky k nádvoří
  for (let u = C.x0 + 2.4; u < C.x1 - 1; u += 3.6) { slit(u, 4.2, C.z1, 0, 1, 1.3, 5.2, true); slit(u, 8.6, C.z0, 0, -1, 1.1, 2.6, true); }
  for (const v of [-18.4, -12.4]) slit(C.x1, 8.4, v, 1, 0, 1.1, 3, true);
  slit(C.x1, 15, -15.4, 1, 0, 1.2, 2.6);
  b.at(x + 14, y, z - 15.4).box(1.7, 2.4, 1.7, WALL, 0, C.h + C.rise + 0.7, 0).add(cyl(0.05, 1.25, 8, 8), SPIRE, 0, C.h + C.rise + 5.8, 0).add(new THREE.SphereGeometry(0.22, 8, 6), 0xe0b04a, 0, C.h + C.rise + 9.9, 0);

  // vchod do paláce, dveře spojovací části a střílny v hradbách
  b.at(x, y, z); glow.at(x, y, z);
  b.box(3, 3.9, 0.5, TRIM, -15.15, 1.95, P.z1).box(2.1, 3.3, 0.8, 0x4b3021, -15.15, 1.65, P.z1).box(3.4, 0.3, 1.4, TRIM, -15.15, 0.1, P.z1 + 0.5);
  for (let i = -2; i <= 2; i++) for (const [u, v, nx, nz] of [[-24, i * 7.4, -1, 0], [24, i * 7.4, 1, 0], [i * 7.4, -25, 0, -1]]) slit(u, 3.4, v, nx, nz, 0.45, 1.5);
  for (const u of [-16, -11, 13, 18]) slit(u, 3.4, 25, 0, 1, 0.45, 1.5);

  for (const s of [-1, 1]) for (const h of [4.2, 8.2]) slit(1 + s * 5.6, h, h > 5 ? 26.97 : 27.03, 0, 1, 0.6, 1.5); // věže brány

  // --- velká věž ---
  b.at(x + KEEP.x, y, z + KEEP.z).add(cyl(KEEP.r * 0.97, KEEP.r * 1.05, KEEP.h + 3), WALL, 0, KEEP.h / 2 - 1.5, 0); b.add(cyl(KEEP.r * 1.07, KEEP.r * 0.98, 1, 18), TRIM, 0, KEEP.h - 0.5, 0); crown(b, KEEP.r * 1.05, KEEP.h, 12, rng(21), 0.12);
  b.box(0.12, 5, 0.12, 0x5a3d28, 0, KEEP.h + 2.5, 0).box(2.6, 1.3, 0.05, 0xb8322a, 1.35, KEEP.h + 4.2, 0);
  for (const [a, h] of [[0.2, 14], [-0.5, 21], [0.6, 28], [2.2, 24], [-1.7, 27]]) { const nx = Math.sin(a), nz = Math.cos(a); b.at(x + KEEP.x, y, z + KEEP.z); glow.at(x + KEEP.x, y, z + KEEP.z); slit(nx * KEEP.r * 1.01, h, nz * KEEP.r * 1.01, nx, nz, 0.7, 1.5, h > 20); }
  addSolid({ x: x + KEEP.x, z: z + KEEP.z, r: KEEP.r * 1.04, top: y + KEEP.h });

  // --- rozpadlá zeď po východním svahu a dolní věž ---
  for (let u = LOWER.from; u < LOWER.to - 3; u += 2.6) {
    const g = heightAt(x + u, z), h = 4.7 - 1.9 * Math.max(0, Math.sin(u * 0.21)) * rand();
    b.at(x + u, g, z).box(2.62, h + 4, 1.8, WALL, 0, h / 2 - 2, 0);
    if (rand() < 0.7) b.box(1.3, 0.6 + rand() * 0.7, 0.7, WALL, 0.3, h + 0.4, 0.5);
    addSolid({ x: x + u, z, hw: 1.31, hd: 0.9, top: g + h });
  }
  const g = heightAt(x + LOWER.to, z);
  b.at(x + LOWER.to, g, z).add(cyl(4.3, 4.7, 21), WALL, 0, 5.5, 0); crown(b, 4.3, 16, 11, rand);
  for (const [a, h] of [[1.57, 8], [0.7, 11.5], [2.5, 11.5]]) slit(Math.sin(a) * 4.42, h, Math.cos(a) * 4.42, Math.sin(a), Math.cos(a), 0.6, 1.3);
  addSolid({ x: x + LOWER.to, z, r: 4.6, top: g + 16 });
}
export const BEZDEZ_COLORS = { wall: WALL, trim: TRIM, roof: ROOF };

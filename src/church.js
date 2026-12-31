// Kostel na náměstí: věž, loď s pilíři a apsidou, za ním hřbitůvek s nízkou zídkou.
import * as THREE from 'three';
import { addSolid } from './solids.js';
import { CHURCHYARD, TOWN, heightAt } from './terrain.js';

const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
const shape = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
const WALL = 0xd8c7a4, TRIM = 0xb7a27c, STONE = 0x8f8576, ROOF = 0x8a3f2c, SLATE = 0x45504f;
/** Vysoké okno s obloukem, počátek dole uprostřed. */
function arch(w, h) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.closePath(); return s; }
const arched = (w, h) => new THREE.ShapeGeometry(arch(w, h), 5);

export function createChurch(b, glow, fine) {
  const x = TOWN.x + 4, z = TOWN.z - 34, y = heightAt(x, z), W = 5.5, H = 10, RISE = 5.6, Z0 = -15.5, Z1 = 1.5;
  for (const q of [b, glow, fine]) q.at(x, y, z);
  // věž
  b.box(9, 28, 9, WALL, 0, 12, 5).box(9.8, 0.7, 9.8, TRIM, 0, 18, 5).box(10, 0.8, 10, TRIM, 0, 26, 5);
  b.add(cone(6.4, 15, 4), SLATE, 0, 33.8, 5, 0, Math.PI / 4).add(new THREE.SphereGeometry(0.5, 8, 6), 0xe0b04a, 0, 41.6, 5);
  for (const [cx, cz] of [[-4, 1], [4, 1], [-4, 9], [4, 9]]) b.add(cone(1, 5, 6), SLATE, cx, 28.6, cz);
  front(b, glow, fine);
  addSolid({ x, z: z + 10.2, hw: 2.4, hd: 0.8, top: y + 0.4 });
  addSolid({ x, z: z + 5, hw: 4.7, hd: 4.7, top: y + 26.4 });

  // loď se sedlovou střechou
  const o = 0.5, k = RISE / W;
  b.add(new THREE.ExtrudeGeometry(shape([[-W, -2], [W, -2], [W, H], [0, H + RISE], [-W, H]]), { depth: Z1 - Z0, bevelEnabled: false }), WALL, 0, 0, Z0);
  b.add(new THREE.ExtrudeGeometry(shape([[-W - o, H - o * k], [0, H + RISE], [W + o, H - o * k], [W + o, H - o * k + 0.4], [0, H + RISE + 0.45], [-W - o, H - o * k + 0.4]]), { depth: Z1 - Z0 + 0.4, bevelEnabled: false }), ROOF, 0, 0, Z0 - 0.4);
  const mid = (Z0 + Z1) / 2;
  b.box(W * 2 + 0.3, 1.6, Z1 - Z0 + 0.3, STONE, 0, 0, mid);
  for (const s of [-1, 1]) {
    b.box(0.3, 0.4, Z1 - Z0, TRIM, s * (W + 0.12), H - 1, mid);
    for (const v of [-13.4, -9.6, -5.8, -2]) {
      b.add(arched(1.7, 5), TRIM, s * (W + 0.02), 2.6, v, 0, s * Math.PI / 2);
      glow.add(arched(1.2, 4.5), 0xffb85c, s * (W + 0.05), 2.85, v, 0, s * Math.PI / 2);
      fine.box(0.05, 4.4, 0.08, 0x5a4a3a, s * (W + 0.07), 5, v).box(0.05, 0.08, 1.2, 0x5a4a3a, s * (W + 0.07), 4.6, v).box(0.05, 0.08, 1.2, 0x5a4a3a, s * (W + 0.07), 6.2, v);
    }
    for (const v of [-15.1, -11.5, -7.7, -3.9]) { // opěrné pilíře se zkosenou hlavou
      b.box(1.1, 7.4, 0.8, TRIM, s * (W + 0.5), 2.7, v).box(1.45, 0.16, 0.95, STONE, s * (W + 0.5), 6.75, v, 0, 0, -s * 0.6).box(1.4, 1.3, 1, STONE, s * (W + 0.5), 0.1, v);
      addSolid({ x: x + s * (W + 0.5), z: z + v, hw: 0.6, hd: 0.45, top: y + 6.4, noStand: true });
    }
  }
  addSolid({ x, z: z + mid, hw: W, hd: (Z1 - Z0) / 2, top: (lx) => y + H + 0.4 + RISE * (1 - Math.min(1, Math.abs(lx) / W)) });
  // apsida, nad ní kulaté okno ve štítě
  const R = 3.3, A = 6.6, half = (r0, r1, h, open = false) => new THREE.CylinderGeometry(r0, r1, h, 9, 1, open, Math.PI / 2, Math.PI);
  b.add(half(R, R, A + 2, true), WALL, 0, A / 2 - 1, Z0).add(half(R + 0.18, R + 0.18, 1.6), STONE, 0, 0, Z0).add(half(R + 0.2, R + 0.2, 0.35), TRIM, 0, A, Z0).add(half(0.02, R + 0.45, 2.7), ROOF, 0, A + 1.5, Z0);
  for (const a of [-0.87, 0, 0.87]) {
    const at = (r) => [-Math.sin(a) * r, 2.2, Z0 - Math.cos(a) * r, 0, Math.PI + a];
    b.add(arched(1.2, 3.6), TRIM, ...at(R + 0.03)); glow.add(arched(0.8, 3.1), 0xffb85c, ...at(R + 0.07));
  }
  b.add(new THREE.CircleGeometry(1.05, 14), TRIM, 0, H + 1.6, Z0 - 0.03, 0, Math.PI); glow.add(new THREE.CircleGeometry(0.75, 14), 0xffc070, 0, H + 1.6, Z0 - 0.06, 0, Math.PI);
  addSolid({ x, z: z + Z0, r: R + 0.1, top: (t) => y + A + 0.4 + 2.5 * (1 - t) });

  yard(b, fine);
}

/** Průčelí věže: portál se schody, okna, nárožní kameny a hodiny na třech stranách. Souřadnice jsou od středu kostela, čelo je v z 9,5. */
function front(b, glow, fine) {
  const F = 9.5;
  b.box(9.35, 1.7, 9.35, STONE, 0, 0, 5).box(5, 0.5, 1.7, 0xa79c8e, 0, -0.02, F + 0.85).box(4.2, 0.5, 1, 0xb8ad9c, 0, 0.22, F + 0.5);
  b.add(new THREE.ExtrudeGeometry(arch(3.7, 5.3), { depth: 0.45, bevelEnabled: false, curveSegments: 6 }), TRIM, 0, 0.4, F).add(new THREE.ExtrudeGeometry(arch(3, 4.8), { depth: 0.06, bevelEnabled: false, curveSegments: 6 }), WALL, 0, 0.4, F + 0.45);
  b.add(arched(2.4, 4.3), 0x4a2f20, 0, 0.45, F + 0.53);
  fine.box(0.05, 4.2, 0.04, 0x24180f, 0, 2.55, F + 0.55);
  for (const s of [-1, 1]) { for (const v of [1.2, 3]) fine.box(0.95, 0.09, 0.03, 0x24282a, s * 0.68, v, F + 0.55); fine.box(0.07, 0.24, 0.08, 0xc9a24a, s * 0.2, 2, F + 0.58); }
  b.add(new THREE.CircleGeometry(1.15, 16), TRIM, 0, 7.9, F + 0.02); glow.add(new THREE.CircleGeometry(0.85, 16), 0xffb85c, 0, 7.9, F + 0.05);
  for (let i = 0; i < 4; i++) fine.box(0.06, 1.7, 0.04, 0x5a4a3a, 0, 7.9, F + 0.07, 0, 0, i * Math.PI / 4);
  b.add(arched(2.1, 5), TRIM, 0, 11, F + 0.02); glow.add(arched(1.5, 4.4), 0xffa850, 0, 11.3, F + 0.05); fine.box(0.07, 4.3, 0.04, 0x5a4a3a, 0, 13.4, F + 0.07).box(1.5, 0.07, 0.04, 0x5a4a3a, 0, 13, F + 0.07);
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const w = i % 2 ? 0.7 : 1.15; b.box(w, 0.85, w, i % 2 ? 0xc4b089 : TRIM, s * (4.56 - w / 2), 1.4 + i * 1.26, F + 0.06 - w / 2); }
  for (const [cx, cz, ry] of [[0, 4.5, 0], [4.5, 0, Math.PI / 2], [-4.5, 0, -Math.PI / 2]]) {
    const c = Math.cos(ry), s = Math.sin(ry), at = (u, v, w) => [cx + u * c + w * s, v, 5 + cz - u * s + w * c, 0, ry], hand = (w, h, a) => new THREE.BoxGeometry(w, h, 0.04).translate(0, h / 2 - 0.08, 0).rotateZ(a);
    b.add(arched(2, 3.5), TRIM, ...at(0, 18.8, 0.02)); glow.add(arched(1.4, 3), 0xffc070, ...at(0, 19, 0.05));
    b.add(new THREE.CircleGeometry(1.3, 20), 0x5a3d28, ...at(0, 24.05, 0.02)); glow.add(new THREE.CircleGeometry(1.13, 20), 0xd8cba6, ...at(0, 24.05, 0.05));
    b.add(hand(0.13, 0.7, 1.15), 0x2a2420, ...at(0, 24.05, 0.09)).add(hand(0.09, 1.02, -0.5), 0x2a2420, ...at(0, 24.05, 0.1));
    for (let i = 0; i < 12; i++) b.add(new THREE.PlaneGeometry(0.08, 0.18).translate(0, 0.96, 0).rotateZ(i * Math.PI / 6), 0x2a2420, ...at(0, 24.05, 0.07));
  }
}

/** Zídka s průchodem, kříž a pár náhrobků. Strom je mezi lesními ve vegetation.js. */
function yard(b, fine) {
  const { walls, cross, graves } = CHURCHYARD;
  for (const [[x0, z0], [x1, z1]] of walls) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.5)), rot = Math.atan2(z0 - z1, x1 - x0);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = TOWN.x + x0 + (x1 - x0) * t, z = TOWN.z + z0 + (z1 - z0) * t, y = heightAt(x, z);
      b.at(x, y, z, rot).box(l / n + 0.02, 1.5, 0.42, [0x9a9082, 0x8f8576, 0xa39888][k % 3], 0, 0.3, 0).box(l / n + 0.06, 0.12, 0.56, 0xb0a596, 0, 1.08, 0);
      addSolid({ x, z, rot, hw: l / n / 2 + 0.03, hd: 0.26, top: y + 1.14 });
    }
    for (const [x, z] of [[x0, z0], [x1, z1]]) b.at(TOWN.x + x, heightAt(TOWN.x + x, TOWN.z + z), TOWN.z + z, rot).box(0.6, 1.9, 0.6, 0x8f8576, 0, 0.4, 0).add(cone(0.5, 0.4, 4), 0xb0a596, 0, 1.55, 0, 0, Math.PI / 4);
  }
  {
    const x = TOWN.x + cross[0], z = TOWN.z + cross[1], y = heightAt(x, z);
    b.at(x, y, z).box(1.5, 0.5, 1.2, STONE, 0, 0.1, 0).box(0.9, 0.9, 0.7, 0xa79c8e, 0, 0.75, 0).box(0.22, 2.3, 0.2, 0xa79c8e, 0, 2.3, 0).box(1.2, 0.22, 0.2, 0xa79c8e, 0, 2.75, 0);
    addSolid({ x, z, hw: 0.75, hd: 0.6, top: y + 1.2, noStand: true });
  }
  graves.forEach(([u, v, r], i) => {
    const x = TOWN.x + u, z = TOWN.z + v, y = heightAt(x, z), c = [0x9a9288, 0x8a8278, 0xa8a094][i % 3];
    b.at(x, y, z, r);
    if (i % 3 === 1) b.box(0.13, 1.3, 0.12, 0x5a4636, 0, 0.55, 0).box(0.7, 0.13, 0.12, 0x5a4636, 0, 0.85, 0);
    else b.box(0.75, 1.1, 0.18, c, 0, 0.35, 0).add(cyl(0.375, 0.375, 0.18, 12), c, 0, 0.9, 0, Math.PI / 2);
    fine.at(x, y, z, r).box(0.8, 0.14, 1.5, 0x4a3a28, 0, 0.03, 0.9);
    for (let j = 0; j < 4; j++) fine.add(new THREE.IcosahedronGeometry(0.11, 0), j % 2 ? 0x55722f : [0xe8b23a, 0xf0ead8, 0xd76aa0][i % 3], (j - 1.5) * 0.18, 0.16, 0.5 + (j % 2) * 0.15, j, j);
    addSolid({ x, z, rot: r, hw: 0.4, hd: 0.14, top: y + 1.2, noStand: true });
  });
}

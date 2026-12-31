// Radnice, tržiště s kašnou a hradní brána. Staví do společné geometrie budov.
import * as THREE from 'three';
import { addSolid } from './solids.js';
import { rng } from './utils.js';
import { BEZDEZ, BEZDEZ_COLORS, crown } from './bezdez.js';
import { BAND, DOME, PLASTER, SLATE, TRIM, WALK, facade, onion } from './castle.js';
export { WALK };
import { CASTLE, SHELTER, TOWN, heightAt, pathDist } from './terrain.js';

const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
export const TOWN_HALL = { x: TOWN.x + 2, z: TOWN.z + 33 };

/** Radnice s podloubím a hodinovou věží, průčelím k náměstí. */
export function townHall(b, glow) {
  const { x, z } = TOWN_HALL, y = heightAt(x, z), W = 16.4, D = 10, H = 9.4, P = 0xe9cf96, S = 0xcbb894, T = 0xb59f7c;
  b.at(x, y, z, Math.PI); glow.at(x, y, z, Math.PI);
  b.box(W, H - 3.4, D, P, 0, 3.4 + (H - 3.4) / 2, 0).box(W, 5, D - 3, P, 0, 0.9, -1.5);
  b.box(W + 0.5, 0.35, D + 0.5, S, 0, 3.5, 0).box(W + 0.7, 0.45, D + 0.7, S, 0, H, 0).box(W + 0.2, 0.22, D + 0.2, S, 0, 6.5, 0);
  // podloubí: pět oblouků na sloupech
  const n = 5, span = W / n;
  for (let i = 0; i < n; i++) {
    const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(-span / 2 + 0.4, 0); s.lineTo(-span / 2 + 0.4, 1.7);
    s.absarc(0, 1.7, span / 2 - 0.4, Math.PI, 0, true); s.lineTo(span / 2 - 0.4, 0); s.lineTo(span / 2, 0); s.lineTo(span / 2, 3.4); s.lineTo(-span / 2, 3.4); s.closePath();
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false, curveSegments: 7 }), S, (i - 2) * span, 0, D / 2 - 0.7);
    glow.box(1.1, 1.7, 0.1, 0xffb85c, (i - 2) * span, 1.5, 2.02);
    for (const [wy, k] of [[4.95, 0], [7.85, 1]]) {
      b.box(1.5, 1.9, 0.1, S, (i - 2) * span, wy, D / 2 + 0.04).box(1.7, 0.18, 0.4, T, (i - 2) * span, wy - 1, D / 2 + 0.15);
      ((i + k) % 3 ? glow : b).box(1.05, 1.5, 0.14, (i + k) % 3 ? 0xffc070 : 0x3a3f52, (i - 2) * span, wy, D / 2 + 0.05);
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const wy of [4.95, 7.85]) (i % 2 ? glow : b).box(0.14, 1.5, 1.05, i % 2 ? 0xffc070 : 0x3a3f52, s * (W / 2 + 0.02), wy, (i - 1) * 3);
  // valbová střecha a věž
  const roof = new THREE.BufferGeometry(), a = W / 2 + 0.5, d = D / 2 + 0.5, r = W / 2 - 4, up = 3.8;
  const [A, B, C, E, F, G] = [[-a, 0, d], [a, 0, d], [a, 0, -d], [-a, 0, -d], [-r, up, 0], [r, up, 0]];
  roof.setAttribute('position', new THREE.Float32BufferAttribute([A, B, G, A, G, F, C, E, F, C, F, G, B, C, G, E, A, F].flat(), 3)); roof.computeVertexNormals();
  b.add(roof, 0x8f3f2b, 0, H + 0.2, 0);
  b.box(3.8, 9, 3.8, P, 0, H + 1.6, 2.6).box(4.3, 0.4, 4.3, S, 0, H + 6.1, 2.6).box(4.1, 0.3, 4.1, S, 0, H + 3.1, 2.6);
  b.add(cyl(1.5, 3, 1.6, 4), 0x4b6b5c, 0, H + 7.1, 2.6, 0, Math.PI / 4).box(1.5, 1.5, 1.5, S, 0, H + 8.6, 2.6).add(cone(1.75, 3.2, 4), 0x4b6b5c, 0, H + 10.9, 2.6, 0, Math.PI / 4).add(new THREE.SphereGeometry(0.24, 8, 6), 0xe0b04a, 0, H + 12.6, 2.6);
  // hodiny na třech stranách
  for (const [cx, cz, ry] of [[0, 1.93, 0], [1.93, 0, Math.PI / 2], [-1.93, 0, -Math.PI / 2]]) {
    const c = Math.cos(ry), s = Math.sin(ry), at = (u, v, w) => [cx + u * c + w * s, H + 4.6 + v, 2.6 + cz - u * s + w * c];
    const disc = (rad, h) => cyl(rad, rad, h, 20).rotateX(Math.PI / 2);
    b.add(disc(1.25, 0.1), 0x5a3d28, ...at(0, 0, 0), 0, ry); glow.add(disc(1.08, 0.1), 0xd8cba6, ...at(0, 0, 0.04), 0, ry);
    b.add(new THREE.BoxGeometry(0.12, 0.62, 0.06).translate(0, 0.27, 0).rotateZ(1.15), 0x2a2420, ...at(0, 0, 0.12), 0, ry).add(new THREE.BoxGeometry(0.08, 0.9, 0.06).translate(0, 0.4, 0).rotateZ(-0.5), 0x2a2420, ...at(0, 0, 0.13), 0, ry);
    for (let i = 0; i < 12; i++) b.add(new THREE.BoxGeometry(0.07, 0.18, 0.05).translate(0, 0.92, 0).rotateZ((i / 12) * 6.2832), 0x2a2420, ...at(0, 0, 0.1), 0, ry);
  }
  // česká vlajka visí svisle dolů: modrý klín nahoře, z náměstí bílá vlevo a červená vpravo
  b.box(0.07, 0.07, 0.75, 0x5a3d28, 1.64, 8.62, D / 2 + 0.35).box(1.36, 0.07, 0.07, 0x5a3d28, 1.64, 8.62, D / 2 + 0.7);
  for (const [c, depth, pts] of [[0xf4f1ea, 0.03, [[-0.6, -2.4], [0, -2.4], [0, 0], [-0.6, 0]]], [0xc8202c, 0.03, [[0, -2.4], [0.6, -2.4], [0.6, 0], [0, 0]]], [0x1f4a86, 0.05, [[-0.6, 0], [0, -1.2], [0.6, 0]]]])
    b.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), c, 1.64, 8.6, D / 2 + 0.7);
  addSolid({ x, z: z + 1.5, hw: W / 2 + 0.2, hd: D / 2 - 1.3, top: y + H + 0.4 });
  addSolid({ x, z, hw: W / 2 + 0.2, hd: D / 2 + 0.2, top: y + H + 0.4, bottom: y + 3.2 });
  for (let i = 0; i <= n; i++) addSolid({ x: x + (i - n / 2) * span, z: z - D / 2 + 0.35, hw: 0.42, hd: 0.4, top: y + 3.4, noStand: true });
}

/** Místa stánků: posun od středu náměstí a natočení pultem k chodcům. */
export const STALLS = [[-13, -19.5, 0], [14.5, -17, 0], [26, -9, -Math.PI / 2], [25.5, 10, -Math.PI / 2], [-26, 8, Math.PI / 2]];
/** Lavičky na náměstí, posun od středu a natočení. Ty moc blízko cesty vypadnou. */
export const BENCHES = [[-6.2, -10, 0.9], [6.2, -10, -0.9], [18, 20, Math.PI], [-24, -3, Math.PI / 2]].filter(([dx, dz]) => pathDist(TOWN.x + dx, TOWN.z + dz) >= 2.6);

export function square(b, glow) {
  const { x, z } = TOWN, rand = rng(909), S = 0xa79c8e;
  // --- kašna se sochou ---
  {
    const y = heightAt(x, z - 6);
    b.at(x, y, z - 6).add(cyl(4.4, 4.6, 0.24, 8), 0x8d8377, 0, 0.12, 0).add(cyl(3.5, 3.7, 0.95, 8, 1), S, 0, 0.6, 0).add(cyl(3.72, 3.72, 0.16, 8), 0xb8ad9c, 0, 1.08, 0)
      .add(cyl(3.2, 3.2, 0.06, 16), 0x4f8494, 0, 1.15, 0).add(cyl(0.5, 0.75, 1.9, 8), S, 0, 1.9, 0).add(cyl(1.7, 0.5, 0.5, 12), S, 0, 2.95, 0).add(cyl(1.5, 1.5, 0.05, 14), 0x5a92a2, 0, 3.21, 0)
      .add(cyl(0.32, 0.42, 1, 8), S, 0, 3.6, 0);
    // kamenný poutník s holí
    b.add(cyl(0.2, 0.46, 1.5, 8), 0xb3a896, 0, 4.8, 0).add(new THREE.SphereGeometry(0.25, 10, 8), 0xb3a896, 0, 5.75, 0).add(cyl(0.42, 0.46, 0.07, 10), 0xa2978a, 0, 5.92, 0).add(cone(0.24, 0.36, 8), 0xa2978a, 0, 6.1, 0).add(cyl(0.035, 0.035, 2.1, 5), 0x9b9082, 0.5, 5.05, 0.12);
    for (let i = 0; i < 4; i++) { // čtyři pramínky
      const a = i * Math.PI / 2 + Math.PI / 4;
      b.add(cyl(0.04, 0.07, 1.95, 5), 0xb9dde4, Math.cos(a) * 2, 2.15, Math.sin(a) * 2, Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32);
    }
    addSolid({ x, z: z - 6, r: 3.7, top: y + 1.15 });
    addSolid({ x, z: z - 6, r: 0.8, top: y + 3, noStand: true });
  }
  // --- stánky ---
  const cloth = [0xc23a30, 0x2f7a5a, 0xd9962e, 0x3a62a8, 0xb0486e], goods = [[0xc8402a, 0xe0912c], [0xd8b04a, 0x8a5a2c], [0x6d8f34, 0xc8402a], [0xe8d9b0, 0xb98a50], [0x7d4a8a, 0xd8b04a]];
  STALLS.forEach(([dx, dz, rot], k) => {
    const px = x + dx, pz = z + dz, y = heightAt(px, pz), W = 3.6;
    if (pathDist(px, pz) < 4) return;
    b.at(px, y, pz, rot); glow.at(px, y, pz, rot);
    b.box(W, 0.12, 1.3, 0x8a6440, 0, 1, 0.4).box(W - 0.2, 0.9, 1.1, 0x6d4b30, 0, 0.5, 0.4);
    for (const sx of [-1, 1]) b.box(0.12, 2.9, 0.12, 0x5a3d28, sx * (W / 2 - 0.1), 1.45, 1).box(0.12, 2.5, 0.12, 0x5a3d28, sx * (W / 2 - 0.1), 1.25, -1);
    for (let i = 0; i < 8; i++) {
      const c = i % 2 ? 0xf0e6d2 : cloth[k], u = (i - 3.5) * (W + 0.4) / 8;
      b.box((W + 0.4) / 8, 0.07, 2.9, c, u, 2.85, 0.1, -0.16).box((W + 0.4) / 8, 0.36, 0.05, c, u, 2.88, 1.55);
    }
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) * 0.84;
      b.box(0.72, 0.2, 0.85, 0x9a734a, u, 1.14, 0.42, 0.14);
      for (let j = 0; j < 7; j++) b.add(new THREE.IcosahedronGeometry(0.11 + rand() * 0.04, 0), goods[k][i % 2], u + ((j % 3) - 1) * 0.2, 1.3, 0.2 + Math.floor(j / 3) * 0.2);
    }
    glow.add(new THREE.SphereGeometry(0.13, 8, 6), 0xffc878, 0, 2.45, 0.8);
    addSolid({ x: px, z: pz, rot, hw: W / 2 + 0.1, hd: 1.2, top: y + 2.75 });
  });
  // --- lavičky, sudy a bedny ---
  for (const [dx, dz, rot] of BENCHES) {
    const px = x + dx, pz = z + dz, y = heightAt(px, pz);
    b.at(px, y, pz, rot).box(1.9, 0.09, 0.5, 0x8a6440, 0, 0.48, 0).box(1.9, 0.4, 0.08, 0x8a6440, 0, 0.85, -0.24, -0.14);
    for (const s of [-0.75, 0.75]) b.box(0.1, 0.48, 0.5, 0x33302e, s, 0.24, 0);
    addSolid({ x: px, z: pz, rot, hw: 0.95, hd: 0.3, top: y + 0.55 });
  }
  for (const [dx, dz] of [[-16.2, -20], [-16.9, -19], [17.6, -18], [27, -12.2], [26.6, 13], [-27, 10.9]]) {
    const px = x + dx, pz = z + dz, y = heightAt(px, pz);
    if (rand() < 0.5) b.at(px, y, pz).add(cyl(0.34, 0.34, 0.95, 10), 0x7a5536, 0, 0.47, 0).add(cyl(0.4, 0.4, 0.4, 10), 0x7a5536, 0, 0.47, 0).add(cyl(0.41, 0.41, 0.05, 10), 0x4a4644, 0, 0.7, 0);
    else b.at(px, y, pz, rand()).box(0.8, 0.8, 0.8, 0x94703f, 0, 0.4, 0).box(0.84, 0.1, 0.84, 0x6d4b30, 0, 0.75, 0);
    addSolid({ x: px, z: pz, r: 0.45, top: y + 0.9 });
  }
}

/** Hradní brána, vybavení nádvoří a rampa na východní hradbu. */
export function gatehouse(b, glow) {
  const { x, z } = CASTLE, y = heightAt(x, z), S = PLASTER, L = TRIM, R = 0x978874, D = 0x5a3d28, gx = x + 1, gz = z + 24;
  b.at(gx, y, gz); glow.at(gx, y, gz);
  for (const s of [-1, 1]) {
    const tx = s * 5.6;
    b.add(cyl(2.3, 2.6, 16, 12), S, tx, 4, 0.6).add(cyl(2.7, 2.5, 1, 12), L, tx, 11.6, 0.6);
    if (BEZDEZ && s < 0) { b.at(gx + tx, y, gz + 0.6); crown(b, 2.6, 12, 8, rng(9), 0.25); b.at(gx, y, gz); } // levá věž přišla o střechu
    else if (BEZDEZ) b.add(cone(3.1, 4.4, 12), BEZDEZ_COLORS.roof, tx, 14.3, 0.6); else b.add(onion(2.4), DOME, tx, 12, 0.6);
    if (!BEZDEZ) { // praporce, vlajky a světla, Bezděz má jen tmavá okna
      for (const h of [5, 9]) glow.box(0.35, 1.3, 0.2, 0xffb050, tx, h, 2.95);
      b.box(0.06, 2.6, 0.06, D, tx, 17.6, 0.6).box(1.5, 0.8, 0.04, s < 0 ? 0xb8322a : 0xf0e6d2, tx + 0.78, 18.3, 0.6);
      b.box(1.5, 2.4, 0.06, 0xa82c26, tx, 7, 3.02).box(0.5, 0.5, 0.08, 0xe0b04a, tx, 7.5, 3.04);
    }
    addSolid({ x: gx + tx, z: gz + 0.6, r: 2.6, top: y + 12 });
  }
  const arch = new THREE.Shape(); arch.moveTo(-3.6, 0); arch.lineTo(-2.9, 0); arch.lineTo(-2.9, 3.2); arch.absarc(0, 3.2, 2.9, Math.PI, 0, true); arch.lineTo(2.9, 0); arch.lineTo(3.6, 0); arch.lineTo(3.6, 9); arch.lineTo(-3.6, 9); arch.closePath();
  b.add(new THREE.ExtrudeGeometry(arch, { depth: 3.4, bevelEnabled: false, curveSegments: 10 }), S, 0, 0, -1.4);
  if (BEZDEZ) { // koruna brány je olámaná
    b.box(7.3, 0.3, 3.9, L, 0, 8.7, 0.3);
    for (const [u, w, up] of [[-2.9, 1.3, 1.3], [-1.1, 1.1, 0.5], [0.8, 1.2, 0.95], [2.9, 1.3, 0.35]]) b.box(w, up, 0.6, S, u, 8.95 + up / 2, 1.7);
    for (const [u, w, up] of [[-2.6, 1.5, 0.6], [0.2, 1.2, 1.1], [2.5, 1.4, 0.8]]) b.box(w, up, 0.6, S, u, 8.95 + up / 2, -1.1);
  } else {
    for (const s of [-1.1, 1.7]) b.box(7.2, 0.9, 0.5, S, 0, 9.4, s).box(7.3, 0.14, 0.7, BAND, 0, 9.9, s);
    b.box(7.3, 0.3, 3.9, BAND, 0, 8.7, 0.3);
  }
  for (let i = -3; i <= 3; i++) b.box(0.13, 1.7, 0.13, 0x33302e, i * 0.8, 5.35 - Math.abs(i) * 0.12, 1.2).add(cone(0.1, 0.3, 4), 0x33302e, i * 0.8, 4.4 - Math.abs(i) * 0.12, 1.2, Math.PI); // vytažená mříž
  b.box(5.4, 0.13, 0.14, 0x33302e, 0, 5.4, 1.2);
  for (const s of [-1, 1]) glow.add(new THREE.SphereGeometry(0.22, 8, 6), 0xffa040, s * 3.3, 3.3, 2.3);
  addSolid({ x: gx, z: gz + 0.3, hw: 3.6, hd: 1.7, top: y + 9, bottom: y + 5.6 });
  for (const s of [-1, 1]) addSolid({ x: gx + s * 3.25, z: gz + 0.3, hw: 0.35, hd: 1.7, top: y + 9, noStand: true });

  // studna, kupka sena a vůz
  b.at(x - 9, y, z + 9).add(cyl(1.15, 1.2, 1, 12, 1), R, 0, 0.5, 0).add(cyl(0.9, 0.9, 0.06, 12), 0x22343a, 0, 0.99, 0).box(0.16, 2.4, 0.16, D, -1, 1.7, 0).box(0.16, 2.4, 0.16, D, 1, 1.7, 0).add(cyl(0.1, 0.1, 2, 7), 0x7a5536, 0, 2.3, 0, 0, 0, Math.PI / 2).add(cone(1.9, 1.1, 4), 0x5a4038, 0, 3.4, 0, 0, Math.PI / 4);
  addSolid({ x: x - 9, z: z + 9, r: 1.2, top: y + 1 });
  b.at(x - 17, y, z + 17).add(new THREE.SphereGeometry(1.7, 9, 6).scale(1, 0.9, 1), 0xc9a544, 0, 0.5, 0);
  addSolid({ x: x - 17, z: z + 17, r: 1.7, top: (t) => y + 0.5 + 1.5 * Math.sqrt(Math.max(0, 1 - t * t * 0.9)) });
  b.at(x - 17.5, y, z + 7, 0.5).box(1.7, 0.1, 3, 0x8a6440, 0, 0.95, 0).box(0.08, 0.5, 3, 0x7a5536, -0.85, 1.2, 0).box(0.08, 0.5, 3, 0x7a5536, 0.85, 1.2, 0).box(0.1, 0.1, 2.2, D, -0.4, 0.8, 2.4, 0.2).box(0.1, 0.1, 2.2, D, 0.4, 0.8, 2.4, 0.2);
  for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.62, 0.07, 5, 14), D, s, 0.68, -0.3, 0, Math.PI / 2).box(0.06, 1.2, 0.08, D, s, 0.68, -0.3).box(0.06, 0.08, 1.2, D, s, 0.68, -0.3);
  addSolid({ x: x - 17.5, z: z + 7, rot: 0.5, hw: 1, hd: 1.6, top: y + 1.05 });
}

const RAIL = 1.9; // zídky brzdí výš, než jsou vidět, aby z nich kolo nespadlo

/** Po hradbách se dá objet celý hrad: rohové věže jsou průchozí, za bránou je dřevěný most. */
export function ramparts(b, glow) {
  const { x, z } = CASTLE, y = heightAt(x, z), { h, w } = WALK, S = PLASTER, L = TRIM, F = 0x8f8371, W = 0x7a5536, D = 0x5a3d28;
  const solid = (dx, dz, hw, hd, top, more = {}) => addSolid({ x: x + dx, z: z + dz, hw, hd, top: y + top, ...more });
  /** Zídka nebo zábradlí mezi dvěma body rovnoběžně s osou. */
  const fence = (x0, z0, x1, z1, wood, bottom = h - 0.4) => {
    const l = Math.hypot(x1 - x0, z1 - z0), along = z0 === z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(l / 2.2));
    const bar = (len, high, thick, c, u, up) => b.box(along ? len : thick, high, along ? thick : len, c, cx + (along ? u : 0), h + up, cz + (along ? 0 : u));
    b.at(x, y, z);
    if (wood) {
      for (const up of [0.5, 0.98]) bar(l, 0.09, 0.09, W, 0, up);
      for (let i = 0; i <= n; i++) bar(0.13, 1.1, 0.13, D, (i / n - 0.5) * l, 0.52);
    } else {
      if (BEZDEZ) { // olámané cimbuří, nejvíc na jihozápadě
        const worn = cx < -5 && cz > -1, chip = rng(Math.round(200 + cx * 3 + cz * 7));
        bar(l, 0.7, 0.45, S, 0, 0.35);
        for (let i = 0; i < n; i++) if (chip() > (worn ? 0.4 : 0.22)) { const up = 0.25 + chip() * (worn ? 0.35 : 0.6); bar(l / n * (0.4 + chip() * 0.25), up, 0.45, S, ((i + 0.5) / n - 0.5) * l, 0.69 + up / 2); }
      }
      else { bar(l, 0.95, 0.45, S, 0, 0.47); bar(l, 0.14, 0.62, BAND, 0, 1); }
    }
    const t = wood ? 0.1 : 0.2;
    solid(cx, cz, along ? l / 2 : t, along ? t : l / 2, h + RAIL, { noStand: true, bottom: y + bottom });
  };
  const wall = (dx, dz, wx, wz) => {
    b.at(x + dx, y, z + dz).box(wx, h + 6, wz, S, 0, h / 2 - 3 - 0.06, 0).box(wx + 0.02, 0.12, wz + 0.02, F, 0, h - 0.06, 0);
    solid(dx, dz, wx / 2, wz / 2, h);
  };
  const { x: X, z: Z } = WALK, ox = X + w / 2 - 0.22, oz = Z + w / 2 - 0.22, ix = X - w / 2 + 0.08, iz = Z - w / 2 + 0.08;
  wall(0, -Z, 2 * X, w); wall(-X, 0, w, 2 * Z); wall(X, 0, w, 2 * Z);
  wall(-13.5, Z, 13.5, w); wall(15.2, Z, 13.2, w); // jižní hradba má uprostřed bránu
  fence(-19, -oz, 19, -oz); fence(-ox, -20, -ox, 20); fence(ox, -20, ox, 20); fence(-19.6, oz, -6.8, oz); fence(8.7, oz, 19.6, oz);
  fence(-ix, 1, -ix, iz, true); fence(ix, -6, ix, iz, true); // na severu a severozápadě sahá k ochozu zámek
  fence(-ix, iz, -12, iz, true); fence(14, iz, ix, iz, true);

  // most za bránou, pod ním se vjíždí na nádvoří
  const m0 = Z - w / 2 - w, m1 = Z - w / 2;
  b.at(x + 1, y, z + (m0 + m1) / 2);
  for (let i = 0; i < 52; i++) b.box(0.47, 0.1, w, i % 3 ? W : 0x6d4b30, -12.75 + i * 0.5, h - 0.05, 0);
  for (const s of [-1, 1]) b.box(26, 0.3, 0.22, D, 0, h - 0.25, s * (w / 2 - 0.25));
  for (const u of [-12.6, -5.4, 5.4, 12.6]) for (const s of [-1, 1]) {
    b.box(0.3, h, 0.3, D, u, h / 2 - 0.2, s * (w / 2 - 0.25));
    solid(1 + u, (m0 + m1) / 2 + s * (w / 2 - 0.25), 0.17, 0.17, h - 0.3, { noStand: true });
  }
  solid(1, (m0 + m1) / 2, 13, w / 2, h, { bottom: y + h - 0.4 });
  fence(-12, m0 + 0.08, 14, m0 + 0.08, true); fence(-12, m0, -12, m1, true); fence(14, m0, 14, m1, true); fence(-7.2, m1 + 0.1, 9.2, m1 + 0.1, true);
  for (const u of [-7.2, 9.2]) fence(u, m1 + 0.1, u, m1 + 1.4, true); // mezera k věži brány

  // --- rohové věže: na ochozu otevřené, výš plné ---
  for (const [sx, sz, r, top, roof] of [[-1, -1, 4, 13, 5.6], [1, -1, 4, 13, 5.6], [1, 1, 3.8, 12, 5.6], [-1, 1, 3.8, 12, 5.6]]) {
    const dx = sx * 23, dz = sz * 24, open = BEZDEZ && sx < 0 && sz > 0; // jihozápadní věž přišla o celé patro
    b.at(x + dx, y, z + dz).add(cyl(r, r * 1.1, h + 6, 14), S, 0, h / 2 - 3 - 0.02, 0).add(cyl(r * 1.02, r * 1.02, 0.16, 14), F, 0, h - 0.08, 0);
    if (!open) b.add(cyl(r, r, top - 10, 14), S, 0, (top + 10) / 2, 0).add(cyl(r * 1.14, r * 1.14, 0.9, 14), L, 0, top - 0.4, 0).add(cyl(r * 1.05, r * 1.05, 0.35, 14), L, 0, 10.05, 0);
    if (BEZDEZ && !open) crown(b, r * 1.12, top, 10, rng(31 + sx * 3 + sz), 0.24);
    else if (!open) b.add(cone(r * 1.3, roof, 14), SLATE, 0, top + roof / 2, 0);
    addSolid({ x: x + dx, z: z + dz, r, top: y + h });
    if (!open) addSolid({ x: x + dx, z: z + dz, r: r * 1.08, top: y + top, bottom: y + 9.9 });
    const out = Math.atan2(sz, sx), R = r - 0.3;
    for (let i = 0; i < 8; i++) {
      const rel = i * Math.PI / 4; // 0 míří ven z hradu, průchody jsou dva dovnitř podél zdí
      if (i === 3 || i === 5) continue;
      const a = out + rel, px = Math.cos(a) * R, pz = Math.sin(a) * R, tall = open ? 1.3 + ((i * 5) % 8) * 0.2 : 3; // pahýly sloupů
      b.at(x + dx, y, z + dz).add(cyl(0.3, 0.34, tall, 8), L, px, h + tall / 2, pz);
      addSolid({ x: x + dx + px, z: z + dz + pz, r: 0.32, top: y + h + tall, bottom: y + h - 0.4, noStand: true });
    }
    for (const [rel, half] of [[-103.5, 13.5], [-67.5, 22.5], [-22.5, 22.5], [22.5, 22.5], [67.5, 22.5], [103.5, 13.5]]) { // zídka na vnější straně, ve stupních
      const a = out + rel * Math.PI / 180, l = 2 * R * Math.tan(half * Math.PI / 180), px = Math.cos(a) * R, pz = Math.sin(a) * R, rot = Math.PI / 2 - a;
      b.at(x + dx, y, z + dz).box(l, 1.1, 0.4, S, px, h + 0.55, pz, 0, rot, 0);
      if (open && Math.abs(rel) < 70) b.box(l * 0.55, 0.9 - Math.abs(rel) * 0.009, 0.4, S, px, h + 1.3, pz, 0, rot, 0); // zbytky zdi
      addSolid({ x: x + dx + px, z: z + dz + pz, rot, hw: l / 2, hd: 0.2, top: y + h + RAIL, bottom: y + h - 0.4, noStand: true });
    }
    if (open) continue;
    b.at(x + dx, y, z + dz).box(0.05, 0.7, 0.05, 0x33302e, 0, 9.6, 0);
    glow.at(x + dx, y, z + dz).add(new THREE.SphereGeometry(0.2, 8, 6), 0xffb050, 0, 9.2, 0);
  }

  // --- rampa podél východní hradby na ochoz ---
  const rw = 3, x0 = X - w / 2 - rw / 2, z0 = 17, z1 = -6, l = z0 - z1, pitch = Math.atan2(h, l), rise = (v) => h * Math.min(1, Math.max(0, 0.5 - v / l)), mz = (z0 + z1) / 2;
  addSolid({ x: x + x0, z: z + mz, hw: rw / 2, hd: l / 2, top: (lx, lz) => y + rise(lz) });
  solid(x0, z1 - 1.5, rw / 2, 1.5, h);
  b.at(x + x0, y, z + mz);
  for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12; b.box(rw, h * t + 1, l / 12 + 0.02, i % 2 ? S : L, 0, (h * t - 1) / 2 - 0.25, l / 2 - t * l); }
  b.box(rw, 0.14, Math.hypot(l, h), F, 0, h / 2 - 0.07, 0, pitch).box(rw, h + 1, 3, S, 0, h / 2 - 0.5, -l / 2 - 1.5);
  // zábradlí na straně nádvoří, u paty rampy ještě chybí
  const e = -rw / 2 + 0.1, a0 = l / 2 - 3, a1 = -l / 2, len = a0 - a1;
  for (const up of [0.5, 0.98]) b.box(0.09, 0.09, Math.hypot(len, len * h / l), W, e, rise((a0 + a1) / 2) + up, (a0 + a1) / 2, pitch);
  for (let i = 0; i <= 9; i++) { const v = a0 - (len * i) / 9; b.box(0.13, 1.1, 0.13, D, e, rise(v) + 0.5, v); }
  addSolid({ x: x + x0 + e, z: z + mz + (a0 + a1) / 2, hw: 0.1, hd: len / 2, top: (lx, lz) => y + rise(lz + (a0 + a1) / 2) + RAIL, noStand: true });
  fence(x0 + e, z1, x0 + e, z1 - 3, true);
  facade(b, glow);
}

/** Altánek: dva silné kmeny, sedlová střecha, stůl a lavice. */
export function shelter(b) {
  const { x, z, rot } = SHELTER, y = heightAt(x, z), LOG = 0xa8672e, D = 0x5f3d25, P = 0x7d5432, T = 0x4a3a2c, c = Math.cos(rot), s = Math.sin(rot);
  const at = (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, rot }), EAVE = 2.65, RIDGE = 3.75, HW = 2.1, HL = 2.3, pitch = Math.atan2(RIDGE - EAVE, HW);
  b.at(x, y, z, rot);
  for (const v of [-1.25, 1.25]) {
    b.add(cyl(0.19, 0.22, RIDGE + 0.4, 10), LOG, 0, (RIDGE - 0.6) / 2, v).add(cyl(0.45, 0.5, 0.3, 10), 0x9a958c, 0, 0, v);
    b.box(HW * 1.7, 0.18, 0.14, D, 0, EAVE + 0.12, v);
    for (const u of [-1, 1]) b.box(1.5, 0.13, 0.13, D, u * 0.55, EAVE + 0.42, v, 0, 0, -u * 0.55);
    addSolid({ ...at(0, v), r: 0.24, top: y + 2.6, noStand: true });
  }
  b.box(0.16, 0.2, HL * 2, D, 0, RIDGE - 0.12, 0);
  for (const u of [-1, 1]) {
    const l = Math.hypot(HW, RIDGE - EAVE) + 0.15;
    b.box(l, 0.09, HL * 2 + 0.2, T, u * HW / 2, (RIDGE + EAVE) / 2 + 0.05, 0, 0, 0, -u * pitch);
    for (let i = 0; i < 4; i++) b.box(0.05, 0.05, HL * 2 + 0.22, 0x4d5c26, u * (0.35 + i * 0.5), RIDGE + 0.09 - (0.35 + i * 0.5) * (RIDGE - EAVE) / HW, 0, 0, 0, -u * pitch); // mech ve spárách
    b.box(0.14, 0.16, HL * 1.7, D, u * HW * 0.8, EAVE + 0.2, 0);
    b.box(0.36, 0.07, 2.1, P, u * 0.19, 0.8, 0);
    for (const o of [-0.13, 0.13]) b.box(0.23, 0.07, 2.3, P, u * 1.02 + o, 0.47, 0);
    for (const v of [-0.85, 0.85]) b.box(0.18, 0.44, 0.18, D, u * 1.02, 0.22, v).box(0.34, 0.14, 0.34, 0x9a958c, u * 1.02, 0.02, v);
    addSolid({ ...at(u * 1.02, 0), hw: 0.26, hd: 1.15, top: y + 0.5 });
  }
  for (const v of [-0.85, 0.85]) b.box(2, 0.14, 0.12, D, 0, 0.36, v).box(0.5, 0.12, 0.12, D, 0, 0.7, v);
  addSolid({ ...at(0, 0), hw: 0.38, hd: 1.05, top: y + 0.84 });
  addSolid({ ...at(0, 0), hw: HW, hd: HL + 0.1, top: (lx) => y + RIDGE + 0.1 - Math.abs(lx) * (RIDGE - EAVE) / HW, bottom: y + EAVE });
}

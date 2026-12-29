// Studánka u pramene potoka: kamenné zídky do U, nad nimi dřevěná stříška, voda vytéká mezi dvěma kameny.
import * as THREE from 'three';
import { addSolid } from './solids.js';
import { rng } from './utils.js';
import { BROOK } from './brookbed.js';

const [SPRING, next] = BROOK;
/** Natočení: otevřená strana míří po proudu. */
const ROT = Math.atan2(next.x - SPRING.x, next.z - SPRING.z);
const IN = 0.62, WALL = 0.36, BACK = -0.78, FRONT = 0.72, TOP = 1.05;

/** Zeď z plochých kamenů v maltě. Leží podél osy x nebo z, kameny lícují na obou stranách i na čelech. */
function masonry(b, rand, x0, x1, z0, z1) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, STONES = [0x97948c, 0x85827b, 0xa19a8d, 0x7b7a76, 0x9c8e78];
  b.box(w, TOP + 0.6, d, 0xbdb9ae, cx, TOP / 2 - 0.3, cz);
  const face = (length, place) => {
    for (let y = -0.08; y < TOP - 0.06; y += 0.098) for (let u = -length / 2 + 0.01 + rand() * 0.07; u < length / 2 - 0.08;) {
      const l = Math.min(0.1 + rand() ** 1.5 * 0.34, length / 2 - 0.01 - u), h = 0.04 + rand() * 0.05, tilt = (rand() - 0.5) * 0.12;
      place(u + l / 2, y + 0.05 + (rand() - 0.5) * 0.03, l, tilt, h, STONES[Math.floor(rand() * STONES.length)]);
      u += l + 0.03 + rand() * 0.03;
    }
  };
  for (const s of [-1, 1]) {
    face(w, (u, y, l, tilt, h, c) => b.box(l, h, 0.03, c, cx + u, y, cz + s * d / 2, 0, 0, tilt));
    face(d, (u, y, l, tilt, h, c) => b.box(0.03, h, l, c, cx + s * w / 2, y, cz + u, tilt));
  }
}

export function buildSpring(b) {
  const rand = rng(83), { x, z, y } = SPRING, out = IN + WALL, len = FRONT - BACK, mid = (FRONT + BACK) / 2;
  const PINE = 0xd9b06c, PINE2 = 0xc99c58, ORANGE = 0x9c5a30;
  b.at(x, y, z, ROT);
  for (const s of [-1, 1]) masonry(b, rand, s < 0 ? -out : IN, s < 0 ? -IN : out, BACK, FRONT);
  masonry(b, rand, -out, out, BACK - WALL, BACK);
  // dva velké kameny vpředu, mezi nimi odtéká voda
  const slab = new THREE.DodecahedronGeometry(1, 0);
  b.add(slab.clone().scale(0.44, 0.34, 0.36), 0x7d7a72, -0.66, -0.02, FRONT + 0.3, 0, 0.3, 0).add(slab.clone().scale(0.52, 0.38, 0.4), 0x8a857b, 0.72, -0.02, FRONT + 0.34, 0, -0.2, 0);

  // --- trámky a bednění ---
  const beam = IN + WALL / 2, eave = TOP + 0.5;
  for (const s of [-1, 1]) {
    b.box(0.17, 0.13, len + 0.3, PINE, s * beam, TOP + 0.065, mid + 0.02).box(0.15, 0.13, len + 0.42, PINE, s * beam, eave - 0.03, mid + 0.06);
    b.box(0.14, 0.32, 0.14, PINE, s * beam, TOP + 0.28, FRONT - 0.12);
    for (let i = 0; i < 2; i++) b.box(0.05, 0.15, len, i ? PINE : PINE2, s * beam, TOP + 0.2 + i * 0.155, mid - 0.2);
  }
  const rise = 0.72, half = out + 0.32, pitch = Math.atan2(rise, half), slope = Math.hypot(rise, half), base = eave - 0.17, depth = len + WALL + 0.55, rz = mid - WALL / 2 + 0.08;
  for (let i = 0; i < 2; i++) b.box(beam * 2, 0.15, 0.05, i ? PINE : PINE2, 0, TOP + 0.2 + i * 0.155, BACK - WALL / 2);
  b.box(beam * 2 + 0.17, 0.13, 0.17, PINE, 0, TOP + 0.065, BACK - WALL / 2).box(beam * 2, 0.13, 0.12, PINE, 0, eave - 0.03, BACK - WALL / 2);
  const gable = new THREE.Shape([[-beam, 0], [beam, 0], [0, beam * rise / half]].map((p) => new THREE.Vector2(...p)));
  for (const gz of [BACK - WALL / 2 - 0.025, FRONT - 0.42]) b.add(new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false }), PINE2, 0, eave, gz);

  // --- stříška ze šindelů ve třech řadách, vpředu a vzadu oranžová prkna ---
  const roof = [0x84563a, 0x754a32, 0x916245];
  for (const s of [-1, 1]) {
    const on = (t, lift) => [s * (half * (1 - t) + Math.sin(pitch) * lift), base + rise * t + Math.cos(pitch) * lift];
    for (let row = 0; row < 3; row++) for (let i = 0, n = 13; i < n; i++) {
      const [px, py] = on((row + 0.5) / 3, 0.05 + rand() * 0.008);
      b.box(slope / 3 + 0.05, 0.035, depth / n - 0.008, roof[Math.floor(rand() * 3)], px, py, rz - depth / 2 + (i + 0.5) * depth / n, 0, 0, -s * (pitch - 0.05));
    }
    const [bx, by] = on(0.5, 0);
    b.box(slope, 0.03, depth, PINE2, bx, by, rz, 0, 0, -s * pitch);
    for (const e of [-1, 1]) b.box(slope + 0.03, 0.17, 0.045, ORANGE, bx, by, rz + e * (depth / 2 + 0.02), 0, 0, -s * pitch);
  }
  b.box(0.16, 0.05, depth + 0.04, roof[1], 0, base + rise + 0.08, rz);
  const c = Math.cos(ROT), n = Math.sin(ROT);
  addSolid({ x: x + n * rz, z: z + c * rz, rot: ROT, hw: out, hd: len / 2 + WALL / 2, top: (lx) => y + base + 0.08 + rise * (1 - Math.min(1, Math.abs(lx) / half)) });
}

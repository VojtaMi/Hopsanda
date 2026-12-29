// Rozhledna u startu modré: větší posed se dvěma patry a žebříkem po hraně, který míří k cestě.
import * as THREE from 'three';
import { addSolid } from './solids.js';
import { LOOKOUT, heightAt } from './terrain.js';
import { rng } from './utils.js';

const X = LOOKOUT.x - 7, Z = LOOKOUT.z, Y = heightAt(X, Z);
const LOG = 0x6b4a2f, DARK = 0x5a3d28, PLANKS = [0x8a6440, 0x7d5a3a, 0x94704a, 0x82603c], SHINGLE = [0x5a3a28, 0x664430, 0x513424], STONE = 0x94866f;
/** Patra: výška podlahy nad středem a polovina šířky. Nohy se nahoru sbíhají, horní je proto menší. */
export const FLOORS = [{ h: 3.3, w: 2.8 }, { h: 6.1, w: 2.5 }].map((f) => ({ ...f, y: Y + f.h }));
const RAIL = 0.95, GAP = 0.55; // výška zábradlí, půlka mezery u žebříku
const EAVE = 9; // pod střechu se musí vejít i kamera za postavou
/** Vzdálenost žebříku od osy rozhledny ve výšce h, sleduje hrany obou podlah. */
const rungX = (h) => FLOORS[0].w + 0.12 - ((h - FLOORS[0].h) * (FLOORS[0].w - FLOORS[1].w)) / (FLOORS[1].h - FLOORS[0].h);
const leg = (h) => rungX(h) - 0.34;
const FOOT = heightAt(X + rungX(1.1), Z) - Y;
/** Žebřík ve světových souřadnicích: pata, vršek; leze se čelem k −x. */
export const LADDER = { x0: X + rungX(FOOT), y0: Y + FOOT, x1: X + rungX(FLOORS[1].h), y1: FLOORS[1].y, z: Z };

export function createLookout(b) {
  const rand = rng(77), up = new THREE.Vector3(0, 1, 0);
  const wood = () => PLANKS[Math.floor(rand() * PLANKS.length)];
  b.at(X, Y, Z);
  /** Kulatina z bodu do bodu. */
  const pole = (p, q, r, color, r2 = r) => {
    const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a), l = d.length();
    b.add(new THREE.CylinderGeometry(r2, r, l, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())), color, a.x + d.x * l / 2, a.y + d.y * l / 2, a.z + d.z * l / 2);
  };
  const solid = (x, z, hw, hd, top, more) => addSolid({ x: X + x, z: Z + z, hw, hd, top: Y + top, ...more });
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

  // --- nohy na kamenných patkách ---
  const base = corners.map(([i, j]) => heightAt(X + i * leg(0), Z + j * leg(0)) - Y);
  corners.forEach(([i, j], n) => {
    const g = base[n] + 0.18, a = leg(g), t = leg(EAVE);
    b.add(new THREE.CylinderGeometry(0.34, 0.46, 1, 7), STONE, i * a, g - 0.42, j * a, 0, n, 0);
    pole([i * a, g, j * a], [i * t, EAVE, j * t], 0.19, LOG, 0.14);
    // krátké vzpěry pod horní podlahou a pod střechou
    for (const h of [FLOORS[1].h - 0.4, EAVE - 0.05]) {
      const k = leg(h - 0.6), q = leg(h);
      pole([i * k, h - 0.6, j * k], [i * (q - 0.62), h, j * q], 0.06, DARK);
      pole([i * k, h - 0.6, j * k], [i * q, h, j * (q - 0.62)], 0.06, DARK);
    }
    addSolid({ x: X + i * a, z: Z + j * a, r: 0.24, top: Y + FLOORS[0].h - 0.3, noStand: true });
  });
  // křížové zavětrování, strana s žebříkem zůstává volná
  for (const [p, q] of [[0, 1], [2, 3], [3, 0]]) for (const [m, n] of [[p, q], [q, p]]) {
    const lo = base[m] + 0.45, hi = FLOORS[0].h - 0.4, a = leg(lo), c = leg(hi);
    pole([corners[m][0] * a, lo, corners[m][1] * a], [corners[n][0] * c, hi, corners[n][1] * c], 0.075, DARK);
  }

  // --- podlahy a zábradlí ---
  FLOORS.forEach(({ h, w }, floor) => {
    const l = leg(h - 0.3), n = 13, step = (2 * w) / n;
    for (const s of [-1, 1]) pole([-w, h - 0.33, s * l], [w, h - 0.33, s * l], 0.13, LOG);
    for (const x of [-l, 0, l]) b.box(0.16, 0.16, 2 * w - 0.1, DARK, x, h - 0.17, 0);
    for (let i = 0; i < n; i++) b.box(2 * w + (rand() - 0.5) * 0.12, 0.09, step - 0.025, wood(), 0, h - 0.045, -w + (i + 0.5) * step);
    solid(0, 0, w, w, h, { bottom: Y + h - 0.3 });

    const e = w - 0.08;
    // strany: [osa x?, pevná souřadnice, od, do]; dole je k hranici dřeva otevřeno
    const sides = [[true, -e, -e, e], [false, -e, -e, e], [false, e, -e, -GAP], [false, e, GAP, e]];
    if (floor) sides.push([true, e, -e, e]);
    for (const [alongX, at, from, to] of sides) {
      const len = to - from, mid = (from + to) / 2, posts = Math.max(1, Math.round(len / 1.3));
      const put = (long, tall, thick, color, u, v, off = 0) => (alongX ? b.box(long, tall, thick, color, u, h + v, at + off) : b.box(thick, tall, long, color, at + off, h + v, u));
      put(len + 0.12, 0.08, 0.15, DARK, mid, RAIL);
      for (let i = 0; i <= posts; i++) put(0.1, RAIL, 0.1, LOG, from + (len * i) / posts, RAIL / 2);
      // nahoře je ohrazení z prken jako na posedu, dole jen dvě tyče
      if (floor) for (let i = 0; i < 4; i++) put(len, 0.17, 0.035, wood(), mid, 0.17 + i * 0.2, Math.sign(at) * 0.06);
      else put(len, 0.08, 0.07, DARK, mid, RAIL * 0.52);
      solid(alongX ? mid : at, alongX ? at : mid, alongX ? len / 2 : 0.08, alongX ? 0.08 : len / 2, h + RAIL, { bottom: Y + h, noStand: true });
    }
  });

  // --- střecha: řady šindelů, každá o kousek přesahuje tu pod sebou ---
  const t = leg(EAVE), rows = 7, wide = 3.05, high = 1.75;
  for (const s of [-1, 1]) { pole([-t - 0.5, EAVE, s * t], [t + 0.5, EAVE, s * t], 0.11, LOG); pole([s * t, EAVE, -t - 0.5], [s * t, EAVE, t + 0.5], 0.11, LOG); }
  for (let i = 0; i < rows; i++) {
    const r = (k) => wide * (1 - k / rows) * Math.SQRT2, lo = r(i) + 0.16, hi = Math.max(0.03, r(i + 1));
    const row = new THREE.CylinderGeometry(hi, lo, high / rows + 0.05, 4).toNonIndexed(); row.computeVertexNormals();
    b.add(row, SHINGLE[i % 3], 0, EAVE - 0.12 + (high * (i + 0.5)) / rows, 0, 0, Math.PI / 4);
  }
  b.add(new THREE.CylinderGeometry(0.05, 0.13, 0.6, 6), DARK, 0, EAVE + high + 0.02, 0);

  // --- žebřík ---
  const end = FLOORS[1].h + RAIL + 0.15;
  for (const s of [-1, 1]) pole([rungX(FOOT - 0.3), FOOT - 0.3, s * 0.34], [rungX(end), end, s * 0.34], 0.06, LOG, 0.05);
  for (let h = FOOT + 0.3; h < FLOORS[1].h - 0.05; h += 0.32) pole([rungX(h), h, -0.38], [rungX(h), h, 0.38], 0.035, 0x9a7650);

  // --- lavička a tabule s výhledem nahoře ---
  const top = FLOORS[1].h;
  b.box(0.42, 0.07, 2.6, PLANKS[2], -1.95, top + 0.46, 0.4);
  for (const z of [-0.6, 1.4]) b.box(0.34, 0.44, 0.09, DARK, -1.95, top + 0.22, z);
  b.box(1.5, 0.05, 0.5, 0xe6d6b0, 0, top + RAIL + 0.13, -2.32, 0.45).box(1.6, 0.05, 0.6, DARK, 0, top + RAIL + 0.09, -2.32, 0.45);

  // --- hranice dřeva: schod na první patro pro skokany ---
  const pile = { x: -0.5, z: 4.1, w: 1.5, d: 0.8, h: 1.3 }, r = 0.165;
  const ground = heightAt(X + pile.x, Z + pile.z) - Y;
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - (row % 2); i++) {
    const x = pile.x - pile.w + r + (i + (row % 2) / 2) * 2 * r * 1.04, y = pile.h - r - (4 - row) * r * 1.74;
    b.add(new THREE.CylinderGeometry(r, r, 2 * pile.d - rand() * 0.12, 8), [LOG, 0x7d5a3a, 0x745033][Math.floor(rand() * 3)], x, y, pile.z, Math.PI / 2);
    for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.02, 8), 0xb8935f, x, y, pile.z + s * pile.d, Math.PI / 2);
  }
  for (const s of [-1, 1]) b.box(0.1, pile.h - ground + 0.5, 0.1, DARK, pile.x + s * (pile.w + 0.07), (pile.h + ground) / 2 - 0.1, pile.z);
  solid(pile.x, pile.z, pile.w, pile.d, pile.h);
}

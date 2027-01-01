// Lesní divadlo mezi městečkem a hradem: kde co stojí. Bez závislosti na terénu, ten si odsud bere rovinu a pěšinu.
// Místní osy při pohledu z hlediště: u doprava, v od jeviště k divákům. Výšky jsou nad zemí před jevištěm.
import { noise, smooth } from './utils.js';

export const THEATRE = { x: -156, z: -114, y: 19.2, rot: -1.7 };
const COS = Math.cos(THEATRE.rot), SIN = Math.sin(THEATRE.rot);
export const toWorld = (u, v) => ({ x: THEATRE.x + u * COS + v * SIN, z: THEATRE.z - u * SIN + v * COS });
const toLocal = (x, z) => ({ u: (x - THEATRE.x) * COS - (z - THEATRE.z) * SIN, v: (x - THEATRE.x) * SIN + (z - THEATRE.z) * COS });

/** Jeviště: výška, půlka šířky, zadní hrana a oblouk přední hrany (střed na ose, poloměr). */
export const STAGE = { h: 1.05, half: 15, back: -8, arc: -14, r: 20 };
export const stageFront = (u) => STAGE.arc + Math.sqrt(STAGE.r ** 2 - u * u);
export const TOWER = { u: -15, v: -2.5, r: 2.6, h: 5.2 }, ARBOUR = { u: -18.2, v: 9, r: 1.6, h: 1 };
/** Zdi na jevišti: od–do v ose u, kde stojí, tloušťka, výška a průchod [od, do, výška]. */
export const GATE = { u0: -12.6, u1: -5.6, v: -4.6, d: 0.9, h: 3.3, hole: [-9.4, -7.4, 2.5] }, SCREEN = { u0: 9.8, u1: 14.8, v: -4.5, d: 0.3, h: 2.8, hole: [10.4, 12.1, 2.45] };
export const STEPS = { u: 5, half: 0.8, run: 2.1 };

/** Skalní kupy za jevištěm [u, v, poloměr, výška]. Prvních šest je výstup zprava až na vršek. */
export const ROCKS = [
  [7.6, -7, 1.6, 2.3], [10.4, -9.3, 2, 3.5], [8.6, -11.8, 2.3, 4.8], [5, -10.6, 2.4, 6.1], [1.6, -11.2, 2.8, 7.4], [-1.9, -12.6, 3.1, 8.7],
  [-4.2, -9.9, 2.4, 5.2], [3.2, -15, 3, 7.7], [7.8, -15.4, 2.8, 5.9], [12.4, -13, 2.3, 3.5], [-6.4, -14.2, 2.6, 5.6], [14.6, -9.6, 0.9, 1.2], [-9.6, -12.4, 1.1, 1.4],
].map(([u, v, r, h]) => ({ u, v, r, h, ...toWorld(u, v) }));
export const ROCK_TOP = { ...ROCKS[5] };

/** Lavičky v obloucích: střed, natočení a délka. Mezi bloky vede ulička. */
export const SEATS = [[-5.2, 7, 14, 9], [5.6, 7.6, 14, 9], [14, 4.6, 15, 6]].flatMap(([u, length, first, rows]) => Array.from({ length: rows }, (_, i) => {
  const r = first + 10 + i * 2.2, a = Math.asin(u / r), v = r * Math.cos(a) - 10;
  return { u, v, length, rot: THEATRE.rot + a, ...toWorld(u, v) };
}));
/** Borovice [u, v, velikost, natočení]. */
export const PINES = [[-10.6, 16.5, 1, 0], [-10.8, 28, 1.12, 2], [10.6, 20.4, 1.08, 4], [10.8, 30.5, 0.95, 1], [-13.5, 9, 0.92, 3], [16, 6.5, 1.1, 5], [3.7, -7.2, 0.9, 2.5]]
  .map(([u, v, s, turn]) => ({ u, v, s, turn, ...toWorld(u, v) }));

/** Pěšina z modré trasy do uličky mezi lavičkami. */
export const THEATRE_PATH = [[-223.5, -118], [-213, -121.5], [-202, -117.5], ...[36, 27, 15, 9].map((v) => { const p = toWorld(0.2, v); return [p.x, p.z]; })];

/** Kolik metrů je od okraje mýtiny, uvnitř záporně. */
export function theatreDist(x, z) {
  if (Math.abs(x - THEATRE.x) > 75 || Math.abs(z - THEATRE.z) > 75) return 99;
  const { u, v } = toLocal(x, z), a = Math.abs(u + 1) - 15, b = Math.abs(v - 7) - 21; // zaoblený obdélník
  return Math.hypot(Math.max(0, a), Math.max(0, b)) + Math.min(0, Math.max(a, b)) - 5;
}
/** Kolik metrů je pěšina daleko. */
export function theatrePathDist(x, z) {
  let best = 99;
  for (let i = 1; i < THEATRE_PATH.length; i++) {
    const [ax, az] = THEATRE_PATH[i - 1], [bx, bz] = THEATRE_PATH[i], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
/** Jeviště stojí na rovině, hlediště se mírně zvedá. h je původní výška. */
export function theatreGround(x, z, h) {
  const d = theatreDist(x, z);
  if (d > 14) return h;
  return h + (THEATRE.y + 0.085 * Math.max(0, toLocal(x, z).v - 9) - h) * smooth(14, 0, d);
}
/** Ušlapaná hlína (0–1), okraj se ztrácí v listí. */
export const theatreWorn = (x, z) => { const d = theatreDist(x, z); return d > 5 ? 0 : smooth(1, -4, d + (noise(x / 3 + 11, z / 3) - 0.5) * 6); };

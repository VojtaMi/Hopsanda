// Řopíky v severním lese: kde stojí a jak jsou velké. Místní osy: x podél čela, z dozadu ke vchodu (k jihu).
import { noise, smooth } from './utils.js';

/** Řada od západu na východ. y: výška srovnané země, seed: čím se liší mech, šmouhy a přísyp, boulders: balvany opodál [x, z, půl délky, půl šířky, výška nad zemí, natočení, stoupání podél]. */
export const BUNKERS = [
  { x: 238, z: -385, y: 88.6, rot: -0.2, seed: 31, boulders: [[6.4, -5.4, 1.7, 1.3, 1, -0.4, 0.12]] },
  { x: 300, z: -405, y: 89.6, rot: 0.16, seed: 0, boulders: [[-6.6, -4.6, 2.1, 1.45, 1.2, 0.5, 0.1], [5.9, 3.6, 1.5, 1.15, 0.95, 0.55, -0.14]] },
  { x: 368, z: -383, y: 86.7, rot: -0.07, seed: 67, boulders: [[-6.2, 3.2, 1.6, 1.2, 0.8, 1.1, 0.1]] },
  { x: 442, z: -399, y: 90.4, rot: 0.3, seed: 94, boulders: [[6.8, -2.6, 1.9, 1.35, 1.1, 0.9, -0.1], [-5.6, 4.8, 1.2, 0.95, 0.6, 0.2, 0.1]] },
];
/** Rozměry: tělo a čelní zeď s ušima, která kryje střílny. Výšky nad zemí. Dovnitř se nechodí. */
export const SIZE = { hw: 3.6, back: 2, front: -3.1, wall: -1.9, ear: 4.7, roof: 3.15 };
export const DOOR = { x0: 0.8, x1: 2, top: 2.15 };

export const toWorld = ({ x, z, rot }, lx, lz) => { const c = Math.cos(rot), s = Math.sin(rot); return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }; };
export const toLocal = (b, x, z) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };

/** Kolik metrů je bod od zdí nebo balvanů nejbližšího řopíku, uvnitř nula. */
export function bunkerDist(x, z) {
  let best = 99;
  for (const b of BUNKERS) {
    if (Math.abs(x - b.x) > 40 || Math.abs(z - b.z) > 40) continue;
    const p = toLocal(b, x, z), box = (hw, z0, z1) => Math.hypot(Math.max(0, Math.abs(p.x) - hw), Math.max(0, z0 - p.z, p.z - z1));
    best = Math.min(best, box(SIZE.ear, SIZE.front, SIZE.back), ...b.boulders.map(([bx, bz, hw, hd]) => Math.max(0, Math.hypot(p.x - bx, p.z - bz) - (hw + hd) / 2)));
  }
  return best;
}
const wallDist = (x, z) => Math.min(Math.hypot(Math.max(0, Math.abs(x) - SIZE.hw), Math.max(0, SIZE.front - z, z - SIZE.back)), Math.hypot(Math.max(0, Math.abs(x) - SIZE.ear), Math.max(0, SIZE.front - z, z - SIZE.wall)));
/** O kolik je kolem zdí přihrnutá lesní půda: nejvíc u severního čela, po bocích klesá pod střílny, u vchodu je rovno. */
export function heaped(b, x, z) {
  const p = toLocal(b, x, z), d = wallDist(p.x, p.z);
  return d > 9 ? 0 : smooth(1.6, -3.2, p.z) * smooth(8.5, 0.2, d) * (1.5 + (noise(x / 2.6, z / 2.6) - 0.5) * 0.7);
}
/** Nízký přísyp hlíny a jehličí u paty zdí, v místních osách: výška nad terénem. Před vchodem není. */
export function drift({ seed }, x, z) {
  const reach = 0.65 + noise(x * 0.7 + 20 + seed, z * 0.7) * 0.6, door = z > SIZE.back - 0.1 ? smooth(0.15, 0.9, Math.max(DOOR.x0 - x, x - DOOR.x1)) : 1;
  return (0.12 + noise(x * 0.9 + 5 + seed, z * 0.9 + 11) * 0.34) * (1 - smooth(-0.15, reach, wallDist(x, z))) * door;
}
/** Kde kolem řopíku nerostou stromy ani keře: těsně kolem zdí a před vchodem. */
export const cleared = (x, z) => bunkerDist(x, z) < 4.2 || BUNKERS.some((b) => { const p = toLocal(b, x, z); return Math.abs(p.x - DOOR.x0) < 3.5 && p.z > 0 && p.z < 9; });

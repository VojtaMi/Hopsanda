// Řopíky v severním lese: kde stojí a jak jsou velké. Místní osy: x podél čela, z dozadu ke vchodu (k jihu).
import { smooth } from './utils.js';

/** y je výška srovnané země kolem. */
export const BUNKERS = [{ x: 300, z: -405, y: 89.6, rot: 0.16 }];
/** Rozměry: tělo, čelní zeď s ušima, která kryje střílny, a vnitřek. Výšky nad zemí. */
export const SIZE = { hw: 3.6, back: 2, front: -3.1, wall: -1.9, ear: 4.7, roof: 3.15, inHw: 2.9, inBack: 1.3, floor: 0.1, ceiling: 2.7 };
export const DOOR = { x0: 0.8, x1: 2.2, top: 2.35 };
/** Zásyp před čelem: sahá od front o length metrů na sever. */
export const BANK = { hw: 8.6, length: 6.4, height: 2.65 };

export const toWorld = ({ x, z, rot }, lx, lz) => { const c = Math.cos(rot), s = Math.sin(rot); return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }; };
export const toLocal = (b, x, z) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };

/** Výška zásypu nad zemí. */
export function bankHeight(lx, lz) {
  const t = Math.min(1, Math.max(0, (lz - SIZE.front + BANK.length) / (BANK.length - 0.6)));
  return BANK.height * t * smooth(BANK.hw, 3.2, Math.abs(lx));
}
/** Kolik metrů je bod od zdí nebo zásypu nejbližšího řopíku, uvnitř nula. */
export function bunkerDist(x, z) {
  let best = 99;
  for (const b of BUNKERS) {
    if (Math.abs(x - b.x) > 40 || Math.abs(z - b.z) > 40) continue;
    const p = toLocal(b, x, z), box = (hw, z0, z1) => Math.hypot(Math.max(0, Math.abs(p.x) - hw), Math.max(0, z0 - p.z, p.z - z1));
    best = Math.min(best, box(SIZE.ear, SIZE.front, SIZE.back), box(BANK.hw - 1, SIZE.front - BANK.length + 1, SIZE.front));
  }
  return best;
}
/** Kde kolem řopíku nerostou stromy ani keře: těsně kolem zdí a před vchodem. */
export const cleared = (x, z) => bunkerDist(x, z) < 4.2 || BUNKERS.some((b) => { const p = toLocal(b, x, z); return Math.abs(p.x - DOOR.x0) < 5 && p.z > 0 && p.z < 11; });

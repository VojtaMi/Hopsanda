// Řopíky v severním lese: kde stojí a jak jsou velké. Místní osy: x podél čela, z dozadu ke vchodu (k jihu).

/** y je výška srovnané země kolem. */
export const BUNKERS = [{ x: 300, z: -405, y: 89.6, rot: 0.16 }];
/** Rozměry: tělo a čelní zeď s ušima, která kryje střílny. Výšky nad zemí. Dovnitř se nechodí. */
export const SIZE = { hw: 3.6, back: 2, front: -3.1, wall: -1.9, ear: 4.7, roof: 3.15 };
export const DOOR = { x0: 0.8, x1: 2, top: 2.15 };
/** Balvany kolem: [x, z, půl délky, půl šířky, výška, natočení, stoupání podél]. Přes největší se dá vyskákat na střechu, střílny a vchod zůstávají volné. */
export const BOULDERS = [[-2.3, -4.9, 2.5, 1.55, 1.75, 0.22, 0.1], [2.9, -4.7, 1.6, 1.25, 1.15, -0.4, -0.12], [-6.4, -3.3, 1.35, 1.05, 0.85, 0.9, 0.1], [5.2, 3.3, 1.5, 1.15, 1.05, 0.55, -0.14], [-4.9, 3.4, 0.95, 0.8, 0.6, -0.3, 0]];

export const toWorld = ({ x, z, rot }, lx, lz) => { const c = Math.cos(rot), s = Math.sin(rot); return { x: x + lx * c + lz * s, z: z - lx * s + lz * c }; };
export const toLocal = (b, x, z) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; };

/** Kolik metrů je bod od zdí nebo balvanů nejbližšího řopíku, uvnitř nula. */
export function bunkerDist(x, z) {
  let best = 99;
  for (const b of BUNKERS) {
    if (Math.abs(x - b.x) > 40 || Math.abs(z - b.z) > 40) continue;
    const p = toLocal(b, x, z), box = (hw, z0, z1) => Math.hypot(Math.max(0, Math.abs(p.x) - hw), Math.max(0, z0 - p.z, p.z - z1));
    best = Math.min(best, box(SIZE.ear, SIZE.front, SIZE.back), ...BOULDERS.map(([bx, bz, hw, hd]) => Math.max(0, Math.hypot(p.x - bx, p.z - bz) - (hw + hd) / 2)));
  }
  return best;
}
/** Kde kolem řopíku nerostou stromy ani keře: těsně kolem zdí a před vchodem. */
export const cleared = (x, z) => bunkerDist(x, z) < 4.2 || BUNKERS.some((b) => { const p = toLocal(b, x, z); return Math.abs(p.x - DOOR.x0) < 3.5 && p.z > 0 && p.z < 9; });

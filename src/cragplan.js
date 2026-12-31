// Křemencový hřebínek v severovýchodním lese: kde stojí které skalní bloky a odvalené balvany.
// Místní osy: u podél hřebene k jihovýchodu, v napříč ke žluté trase (tam je stěna, vzadu stupně).
import { heightAt } from './terrain.js';
import { lerp, rng } from './utils.js';

export const CRAGS = { x: 425, z: -365, rot: -Math.PI / 4 };
CRAGS.y = heightAt(CRAGS.x, CRAGS.z);
/** Společný sklon vrstev: o kolik stoupnou na metr napříč a podél. */
export const DIP = { u: 0.09, v: 0.3 };
const COS = Math.cos(CRAGS.rot), SIN = Math.sin(CRAGS.rot);
export const toWorld = (u, v) => ({ x: CRAGS.x + u * COS + v * SIN, z: CRAGS.z - u * SIN + v * COS });
const toLocal = (x, z) => ({ u: (x - CRAGS.x) * COS - (z - CRAGS.z) * SIN, v: (x - CRAGS.x) * SIN + (z - CRAGS.z) * COS });

/** Skaliska: bloky [u, v, půl délky, půl hloubky, výška středu nad patou]. */
const LAYOUT = [
  // hlavní: vzadu tři řady stupňů nahoru, vpředu stěna s římsami na velké skoky
  [[7.6, -8, 1.8, 1.9, 2.5], [4.3, -8.4, 1.7, 2.1, 3.5], [1, -8, 1.8, 1.8, 4.4], [-2.6, -7.8, 2, 1.8, 5.7],
    [-4.7, -4.4, 2.1, 2, 7.1], [-1.1, -4.7, 1.7, 1.8, 8.4], [2.3, -4.5, 1.9, 2, 9.8], [5.9, -4.6, 1.9, 1.9, 11.1],
    [6.3, -1, 2, 1.9, 12.5], [2.7, -1, 1.8, 1.8, 13.9], [-0.8, -1, 1.8, 1.8, 15.2], [-4.8, -0.9, 2.3, 1.8, 12.2],
    [0.6, 2.7, 2.7, 2.1, 16.6], [-4.5, 2.6, 2.5, 1.9, 13], [5.2, 2.5, 2.1, 1.9, 14.3],
    [-3.9, 5.6, 2.1, 1.4, 4.2], [-0.2, 5.9, 1.8, 1.5, 8.6], [3.4, 5.6, 2, 1.4, 12.2], [6.6, 5.2, 1.4, 1.2, 6.3]],
  // za průrvou
  [[-11.4, 0.6, 2.2, 2.8, 11.3], [-11.6, -4, 2, 2, 7.4], [-15.5, 1.1, 2.1, 2.5, 8.6], [-15.4, -3.2, 2, 2, 4.8], [-18.8, 0, 1.5, 2.2, 5.2], [-12.8, 4.5, 1.9, 1.3, 4], [-18.4, -3.6, 1.3, 1.6, 2.7]],
  [[13.6, 0.4, 2.1, 2.6, 8.2], [17.2, 0.8, 1.8, 2.3, 6.4], [14.6, -3.6, 2.1, 1.7, 4.4], [18.2, -2.8, 1.8, 1.6, 2.7], [14.8, 4, 1.8, 1.2, 3.4]],
  [[25.2, 0.6, 2.2, 2, 4.4], [28.6, 0.2, 1.5, 1.7, 2.6], [25.6, -2.9, 1.7, 1.6, 1.9]],
  [[-26, 0.8, 1.9, 2.1, 5.2], [-29.3, 0.4, 1.7, 1.7, 3], [-26.4, -2.8, 1.8, 1.7, 2.4]],
];

/** height(lx, lz) je výška vršku ve světě pro bod v osách bloku. */
function place([u, v, hw, hd, h], crag, turn) {
  const c = Math.cos(turn), s = Math.sin(turn), y = CRAGS.y + h;
  return { crag, u, v, hw, hd, h, turn, ...toWorld(u, v), rot: CRAGS.rot + turn, height: (lx, lz) => y + (lx * c + lz * s) * DIP.u + (lz * c - lx * s) * DIP.v };
}
const rand = rng(1907);
export const BLOCKS = LAYOUT.flatMap((list, crag) => list.map((b) => place(b, crag, (rand() - 0.5) * 0.34)));

/** Kolik metrů je bod od nejbližšího bloku, uvnitř nula. */
export function cragDist(x, z) {
  const { u, v } = toLocal(x, z);
  if (Math.abs(u) > 60 || Math.abs(v) > 40) return 99;
  let best = 99;
  for (const b of BLOCKS) best = Math.min(best, Math.hypot(Math.max(0, Math.abs(u - b.u) - b.hw), Math.max(0, Math.abs(v - b.v) - b.hd)));
  return best;
}

function placeStones() {
  const out = [];
  for (let i = 0; i < 600 && out.length < 34; i++) {
    const u = (rand() - 0.5) * 72, front = rand() < 0.7, v = front ? lerp(3, 17, rand()) : -lerp(3, 14, rand()), r = lerp(0.45, 1.5, rand() ** 2), { x, z } = toWorld(u, v), d = cragDist(x, z);
    if (d < r + 0.9 || d > 8 || (Math.abs(u + 8.2) < 2.6 + r) || (!front && u > 5 && u < 13)) continue; // průrva a nástup zůstanou volné
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.9)) continue;
    const crag = BLOCKS.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)).crag;
    out.push({ x, z, r, y: heightAt(x, z), rot: rand() * 6.28, crag });
  }
  return out;
}
export const CRAG_STONES = placeStones();

/** Vrchol pro hlášku o nalezení. */
export const CRAG_TOP = { x: BLOCKS[12].x, z: BLOCKS[12].z, up: CRAGS.y + 15.4 };
/** Bloky, po kterých se skáče nahoru. Na nich nic nepřekáží. */
export const CLIMBS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 16, 17];
/** Bod u paty skal: mimo balvany, průrvu a místa, kde začíná výstup. */
const footFree = (x, z, gap) => {
  const { u, v } = toLocal(x, z);
  return Math.abs(u + 8.2) > 2.2 + gap && !(v < -6 && u > 4 && u < 14) && !(v > 5 && u > -7 && u < 1) && CRAG_STONES.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + gap);
};

/** Pokroucené borovice na hranách, mimo cesty nahoru: [blok, posun podél a napříč, velikost, natočení]. Ohýbají se po větru, první přes průrvu. */
export const PINES = [[13, -1.5, 0.7, 1.1, 0.15], [26, 1.1, 1.5, 0.85, -0.45], [21, -1, 1.3, 0.95, 0.4]].map(([i, lx, lz, s, turn]) => {
  const b = BLOCKS[i], c = Math.cos(b.rot), n = Math.sin(b.rot);
  return { block: i, x: b.x + lx * c + lz * n, y: b.height(lx, lz), z: b.z - lx * n + lz * c, s, rot: CRAGS.rot + Math.PI + turn };
});

function placeGreen() {
  const rand = rng(1909), trees = [], ferns = [];
  const around = () => toWorld((rand() - 0.5) * 72, (rand() - 0.5) * 32);
  for (let i = 0, n = 0; i < 900 && n < 14; i++) {
    const { x, z } = around(), d = cragDist(x, z);
    if (d < 1.2 || d > 5 || !footFree(x, z, 0.8) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 3.5)) continue;
    n++;
    trees.push({ leafy: n % 3 === 0, x, y: heightAt(x, z) - 0.15, z, s: lerp(0.22, 0.55, rand()), rot: rand() * 6.28 });
  }
  // kapradí v trsech, nejvíc těsně u stěn
  for (let i = 0; i < 4000 && ferns.length < 130; i++) {
    const { x, z } = around(), d = cragDist(x, z);
    if (d < 0.3 || d > 4 || rand() < d / 5 || !footFree(x, z, 0.15)) continue;
    for (let k = 0; k < 3; k++) {
      const px = x + (rand() - 0.5) * 1.6 * (k > 0), pz = z + (rand() - 0.5) * 1.6 * (k > 0);
      if (cragDist(px, pz) > 0.25) ferns.push({ x: px, y: heightAt(px, pz) - 0.03, z: pz, s: lerp(0.65, 1.25, rand()), rot: rand() * 6.28 });
    }
  }
  return { trees, ferns };
}
export const { trees: CRAG_TREES, ferns: CRAG_FERNS } = placeGreen();

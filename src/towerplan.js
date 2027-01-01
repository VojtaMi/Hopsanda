// Skalní věže v lese kolem divadla a les, který kvůli nim sahá dál na sever do louky. Bez závislosti na terénu.
import { toWorld } from './theatreplan.js';
import { noise, smooth } from './utils.js';

const behind = (u, v, r, h) => { const p = toWorld(u, v); return [p.x, p.z, r, h]; };
/** Skupiny věží [x, z, poloměr, výška nad zemí], seřazené tak, jak se po nich dá vyskákat. */
const GROUPS = [
  // za divadlem: pokračují od skály nad jevištěm, prostřední kouká přes koruny
  [behind(4.6, -22, 2.3, 11.8), behind(-4.2, -25.5, 2.5, 16), behind(-11.5, -21.5, 1.9, 8.2)],
  // dvojice s průrvou
  [[-189.5, -159.5, 1.3, 3.4], [-186.5, -165, 1.8, 7.4], [-180.6, -165.8, 2.2, 11.2]],
  // nejmohutnější samotář se dvěma odlomenými bloky
  [[-157.4, -168.2, 1.5, 3.7], [-154.5, -173.4, 1.8, 7.9], [-148.6, -171.4, 2.8, 12.4]],
  [[-126.4, -161.2, 1.4, 4], [-123, -164.8, 1.8, 8.6]],
  [[-170.6, -189.8, 1.2, 2.8], [-167.4, -186.6, 2, 6.6]], // na kraji, vykukuje do louky
];
export const TOWERS = GROUPS.map((list) => list.map(([x, z, r, h]) => ({ x, z, r, h })));
const ALL = TOWERS.flat();
/** Vršek nejvyšší věže. */
export const TOWER_TOP = TOWERS[0][1];

/** Kolik metrů je od paty nejbližší věže. */
export function towerDist(x, z) {
  if (x < -220 || x > -90 || z < -215 || z > -85) return 99;
  let best = 99;
  for (const t of ALL) best = Math.min(best, Math.hypot(t.x - x, t.z - z) - t.r);
  return best;
}
/** Přírůstek lesa (0–1) s rozeklaným okrajem. */
export function groveAt(x, z) {
  const d = Math.hypot((x + 155) / 57, (z + 168) / 34);
  return d > 1.4 ? 0 : smooth(1.06, 0.88, d + (noise(x / 15 + 4, z / 15 + 8) - 0.5) * 0.55);
}
/** Borovice u věží [x, z, velikost]. */
export const TOWER_PINES = [[-181.5, -159.8, 1], [-192.6, -166.4, 0.85], [-175.4, -168.5, 1.1], [-160.2, -174.8, 1.05], [-143.6, -167, 1.15], [-150.8, -179, 0.9], [-129.6, -166.6, 1], [-118.4, -161.4, 1.1], [-164.2, -182.4, 0.95], [-166, -161, 1.12], [-137.5, -176.5, 1]]
  .map(([x, z, s], i) => ({ x, z, s, turn: i * 2.1 }));

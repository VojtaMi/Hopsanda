// Půdorys městečka: domy stojí v řadách podél ulic, průčelím k nim.
import { rng } from './utils.js';
import { TOWN, heightAt, pathDist, pathPoints, STREETS } from './terrain.js';

const CHURCH = { x: TOWN.x + 4, z: TOWN.z - 37, hw: 7, hd: 13, rot: 0 }, HALL = { x: TOWN.x + 2, z: TOWN.z + 33, hw: 9.5, hd: 6.5, rot: 0 };
/** Kde na hranách náměstí stojí průčelí, měřeno od středu. */
const SQUARE = [[[-36, -28.5], [36, -28.5]], [[35.5, -29], [35.5, 29]], [[36, 28.5], [-36, 28.5]], [[-35.5, 29], [-35.5, -29]]];

const corners = (h) => {
  const c = Math.cos(h.rot), s = Math.sin(h.rot);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [h.x + u * h.hw * c + v * h.hd * s, h.z - u * h.hw * s + v * h.hd * c]);
};
/** Dělicí osa: dva natočené obdélníky se nepřekrývají ani o mezeru gap. */
export function apart(a, b, gap = 0.3) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hw, a.hd) + Math.hypot(b.hw, b.hd) + gap) return true;
  const A = corners(a), B = corners(b);
  return [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2].some((r) => {
    const ux = Math.cos(r), uz = -Math.sin(r), p = A.map(([x, z]) => x * ux + z * uz), q = B.map(([x, z]) => x * ux + z * uz);
    return Math.min(...p) > Math.max(...q) + gap || Math.min(...q) > Math.max(...p) + gap;
  });
}

/** Domy { x, z, rot, w, d, h } a lampy podél ulic. */
export function townPlan() {
  const rand = rng(23), houses = [], lamps = [], taken = [CHURCH, HALL];
  const tryHouse = (px, pz, nx, nz, w, d, h, front) => { // (px, pz) je bod na ose ulice, (nx, nz) míří k domu
    const x = px + nx * (front + d / 2), z = pz + nz * (front + d / 2), house = { x, z, rot: Math.atan2(-nx, -nz), hw: w / 2, hd: d / 2, w, d, h };
    if (Math.hypot(x - TOWN.x, z - TOWN.z) > 88 || taken.some((o) => !apart(house, o))) return false;
    const c = Math.cos(house.rot), s = Math.sin(house.rot);
    let lo = Infinity, hi = -Infinity;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const u = i / 4 * w / 2, v = j / 4 * d / 2, qx = x + u * c + v * s, qz = z - u * s + v * c, y = heightAt(qx, qz);
      if (pathDist(qx, qz) < 2.4) return false;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    if (hi - lo > 1.9) return false;
    houses.push(house); taken.push(house);
    return true;
  };
  /** Po obou stranách čáry staví dům vedle domu, občas nechá proluku se zahradou. */
  const line = (pts, sides, front, floors, gap) => {
    const seg = [];
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.01) seg.push({ a, l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }); }
    const total = seg.reduce((s, q) => s + q.l, 0);
    const at = (v) => { for (const q of seg) { if (v <= q.l || q === seg[seg.length - 1]) return { x: q.a[0] + q.dx * v, z: q.a[1] + q.dz * v, dx: q.dx, dz: q.dz }; v -= q.l; } };
    for (const s of sides) for (let v = 3; v < total - 2;) {
      const w = 6.6 + rand() * 1.8, d = 8.6 + rand() * 2.2, h = floors(rand()), p = at(v + w / 2);
      if (tryHouse(p.x, p.z, -p.dz * s, p.dx * s, w, d, h, front)) v += w + 0.5 + (rand() < gap ? 4 + rand() * 4 : 0);
      else v += 1.5;
    }
    return { total, at };
  };
  for (const pts of SQUARE) line(pts.map(([x, z]) => [TOWN.x + x, TOWN.z + z]), [-1], 0, (r) => 5.4 + Math.floor(r * 2) * 2.7, 0);
  for (const { pts, half } of STREETS) {
    const { total, at } = line(pts.map((p) => [p.x, p.z]), [1, -1], half + 1, (r) => 3.2 + Math.floor(r * 2.4) * 2.4, 0.3);
    for (let v = 10, side = 1; v < total - 4; v += 23, side = -side) {
      const p = at(v), x = p.x - p.dz * side * (half + 0.35), z = p.z + p.dx * side * (half + 0.35);
      const clear = STREETS.every((o) => o.pts === pts || o.pts.every((q) => Math.hypot(q.x - x, q.z - z) > o.half + 0.6)) && pathPoints.every((o) => o.every((q) => Math.hypot(q.x - x, q.z - z) > 2.6));
      if (clear && Math.max(Math.abs(x - TOWN.x), Math.abs(z - TOWN.z)) > 38) lamps.push({ x, z });
    }
  }
  return { houses, lamps };
}
export const TOWN_PLAN = townPlan();

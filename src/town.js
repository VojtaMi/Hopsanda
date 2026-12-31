// Půdorys městečka: domy stojí v řadách podél ulic, průčelím k nim.
import { rng } from './utils.js';
import { CHAPEL, FARMS, FIELDS, HOMES, LANES, TOWN, heightAt, pathDist, pathPoints, STREETS } from './terrain.js';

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

/** Lampy na náměstí. */
const SQUARE_LAMPS = [[-20, -18], [20, -18], [-20, 16], [20, 16], [-8, 18], [9, 18]];

/** Dvorky a zahrady za domy, jak hluboko to jde. Vrací { x, z, rot, w, d, hw, hd }, dům je na straně +z. */
function yardsBehind(houses, taken) {
  const ways = [...STREETS.map((s) => [s.pts, s.half]), ...LANES.map((p) => [p, 2]), ...pathPoints.map((p) => [p, 2.4])]
    .map(([pts, half]) => [pts.filter((p) => Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < 140), half]);
  const free = (o, gap, near) => near.every(([pts, half]) => pts.every((p) => {
    const dx = p.x - o.x, dz = p.z - o.z, c = Math.cos(o.rot), s = Math.sin(o.rot);
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - o.hw), Math.max(0, Math.abs(dx * s + dz * c) - o.hd)) > half + gap;
  }));
  const yards = [], farm = { ...FARMS[2], hw: 17, hd: 17 };
  houses.forEach((h, i) => {
    const near = ways.map(([pts, half]) => [pts.filter((p) => Math.hypot(p.x - h.x, p.z - h.z) < 26), half]), around = taken.filter((o) => o !== h && Math.hypot(o.x - h.x, o.z - h.z) < 26 + Math.hypot(o.hw, o.hd));
    for (let d = 13; d >= 3; d -= 0.5) {
      const k = h.hd + d / 2 + 0.05, w = h.w + 0.3, y = { x: h.x - Math.sin(h.rot) * k, z: h.z - Math.cos(h.rot) * k, rot: h.rot, w, d, hw: w / 2, hd: d / 2, house: i };
      if (corners(y).some(([x, z]) => Math.abs(x - TOWN.x) < 36.6 && Math.abs(z - TOWN.z) < 29.6)) continue;
      if (around.some((o) => !apart(y, o, 0.1)) || !apart(y, farm, 0) || yards.some((o) => !apart(y, o, -0.4)) || !free(y, 0.5, near)) continue;
      const ys = corners(y).map(([x, z]) => heightAt(x, z));
      if (Math.max(...ys) - Math.min(...ys) > d * 0.3) continue;
      yards.push(y); break;
    }
  });
  return yards;
}

/** Vybavení dvorků: ploty, kůlny, záhony, stromy. Místa u { x, z, rot } jsou už ve světě. */
function furnish(yards) {
  const rand = rng(61), fences = [], sheds = [], beds = [], trees = [], piles = [], lines = [];
  const fence = (pts, hedge) => pts.slice(1).forEach((b, i) => {
    const a = pts[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2.4)), on = (k) => ({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    for (let k = 0; k < n; k++) {
      const p = on(k), q = on(k + 1), x = (p.x + q.x) / 2, z = (p.z + q.z) / 2;
      if (pathDist(x, z) > 2.2 && !fences.some((f) => Math.hypot(f.x - x, f.z - z) < 1.1)) fences.push({ x, z, a: p, b: q, hedge }); // společný plot jen jednou
    }
  });
  // zahrady samostatných domků: plot vede od domu kolem celého sadu, obilí je volné
  for (const f of FIELDS) if (f.home !== undefined && f.kind !== 'obili') {
    const h = HOMES[f.home], c = Math.cos(h.rot), s = Math.sin(h.rot), at = (u, v) => ({ x: h.x + u * c + v * s, z: h.z - u * s + v * c }), back = -h.hd - f.hd * 2 - 2.2, w = f.hw + 0.8;
    fence([at(-h.hw, 1), at(-w, 1), at(-w, back), at(w, back), at(w, 1), at(h.hw, 1)], false);
  }
  for (const y of yards) {
    const c = Math.cos(y.rot), s = Math.sin(y.rot), at = (u, v) => ({ x: y.x + u * c + v * s, z: y.z - u * s + v * c, rot: y.rot });
    const hedge = rand() < 0.22, open = y.d > 6 && rand() < 0.15; // některé zahrady plot nemají
    const { hw, hd } = y;
    if (!open) fence([at(-hw, hd), at(-hw, -hd), at(hw, -hd), at(hw, hd)], hedge);
    const side = rand() < 0.5 ? 1 : -1;
    if (y.d > 4.6 && rand() < 0.6) sheds.push({ ...at(side * (hw - 1.45), -hd + 1.35), w: 2.2, d: 1.8 });
    if (y.d > 5.5 && rand() < 0.65) { const p = at(-side * (hw - 2), -hd + 2.1); trees.push({ x: p.x, z: p.z, s: 0.62 + rand() * 0.25, rot: rand() * 6.28 }); }
    if (y.d > 3.6) for (let k = 0, n = Math.min(4, Math.floor((y.d - 2.6) / 1.5)); k < n; k++) if (rand() < 0.8) beds.push({ ...at(-side * (hw - 1.9), hd - 1.3 - k * 1.5), w: 2.6, d: 0.85, green: rand() < 0.7 });
    if (rand() < 0.4) piles.push(at(side * (hw - 1.4), hd - 0.5));
    if (y.d > 7 && rand() < 0.4) lines.push(at(side * (hw - 2.3), hd - 3.4));
  }
  return { fences, sheds, beds, trees, piles, lines };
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
    const at = (v) => { for (const q of seg) { if (v <= q.l || q === seg.at(-1)) return { x: q.a[0] + q.dx * v, z: q.a[1] + q.dz * v, dx: q.dx, dz: q.dz }; v -= q.l; } };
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
  for (const h of HOMES) houses.push({ ...h, h: 3.4 + (h.w > 8 ? 2.4 : 0) });
  for (const [kind, x, z] of [['hospoda', 40.5, 8.1], ['kovarna', -55.8, -54]]) houses.reduce((b, h) => (Math.hypot(h.x - TOWN.x - x, h.z - TOWN.z - z) < Math.hypot(b.x - TOWN.x - x, b.z - TOWN.z - z) ? h : b)).kind = kind;
  const yards = yardsBehind(houses, [CHURCH, HALL, ...houses, CHAPEL, ...FIELDS]);
  lamps.unshift(...SQUARE_LAMPS.map(([x, z]) => ({ x: TOWN.x + x, z: TOWN.z + z })));
  return { houses, lamps, yards, ...furnish(yards) };
}
export const TOWN_PLAN = townPlan();
/** Kam se ve městě dají namalovat turistické značky: lampy a přední nároží domů. Nároží má normálu rot a stranu u. */
export const MARK_SPOTS = [
  ...TOWN_PLAN.lamps.map((p) => ({ ...p, r: 0.1, lamp: true })),
  ...TOWN_PLAN.houses.flatMap((h) => [-1, 1].map((u) => ({ x: h.x + u * h.hw * Math.cos(h.rot) + h.hd * Math.sin(h.rot), z: h.z - u * h.hw * Math.sin(h.rot) + h.hd * Math.cos(h.rot), rot: h.rot, u, r: 0.1, wall: true }))),
].filter((p) => pathDist(p.x, p.z) > 1.51);

// Půdorys městečka: domy stojí v řadách podél ulic, průčelím k nim, zahrady mají vzadu.
import { rng } from './utils.js';
import { CHAPEL, CHURCHYARD, COURT, FIELDS, HOMES, LANES, PLAZA, TOWN, heightAt, pathDist, pathPoints, pavedStreet, STREETS } from './terrain.js';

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

/** Ulice, polní cesty a trasy ve městě: [body, volná šířka od osy]. */
const WAYS = (() => {
  const main = new Set(STREETS.filter((s) => s.main).flatMap((s) => s.pts)), near = (pts) => pts.filter((p) => !main.has(p) && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < 140);
  return [...STREETS.map((s) => [s.pts, s.half]), ...LANES.map((p) => [p, 2]), ...pathPoints.map((p) => [near(p), 1.8])].filter(([pts]) => pts.length);
})();
/** Je obdélník od všech cest dál než o gap? */
const offRoad = (o, gap) => {
  const c = Math.cos(o.rot), s = Math.sin(o.rot), reach = Math.hypot(o.hw, o.hd) + 12;
  return WAYS.every(([pts, half]) => pts.every((p) => {
    const dx = p.x - o.x, dz = p.z - o.z;
    return Math.abs(dx) > reach || Math.abs(dz) > reach || Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - o.hw), Math.max(0, Math.abs(dx * s + dz * c) - o.hd)) > half + gap;
  }));
};
/** Bod v souřadnicích domu nebo dvorku: u doprava, v dopředu. */
export const inside = (o, u, v) => ({ x: o.x + u * Math.cos(o.rot) + v * Math.sin(o.rot), z: o.z - u * Math.sin(o.rot) + v * Math.cos(o.rot), rot: o.rot });
/** Přístřešek kovárny na boku domu. */
export const awning = (h) => ({ ...inside(h, h.hw + 2.1, 0), hw: 2.2, hd: 2.95 });

/** Dvorky a zahrady za domy, jak hluboko to jde. Vrací { x, z, rot, w, d, hw, hd }, dům je na straně +z. */
function yardsBehind(houses, taken) {
  const yards = [];
  houses.forEach((h, i) => {
    const around = taken.filter((o) => o !== h && Math.hypot(o.x - h.x, o.z - h.z) < 26 + Math.hypot(o.hw, o.hd));
    for (let d = 13; d >= 3; d -= 0.5) {
      const w = h.w + 0.3, y = { ...inside(h, 0, -h.hd - d / 2 - 0.05), w, d, hw: w / 2, hd: d / 2, house: i };
      if (corners(y).some(([x, z]) => Math.abs(x - TOWN.x) < 36.6 && Math.abs(z - TOWN.z) < 29.6)) continue;
      if (around.some((o) => !apart(y, o, 0.1)) || yards.some((o) => !apart(y, o, -0.4)) || !offRoad(y, 0.5)) continue;
      const ys = corners(y).map(([x, z]) => heightAt(x, z));
      if (Math.max(...ys) - Math.min(...ys) > d * 0.3) continue;
      yards.push(y); break;
    }
  });
  return yards;
}

/** Vede hrana a–b dvorku podél dláždění? */
const alongStreet = (a, b) => [1, 2, 3, 4, 5].filter((i) => {
  const x = a.x + (b.x - a.x) * i / 6, z = a.z + (b.z - a.z) * i / 6;
  return STREETS.some((t) => t.pts.some((p) => pavedStreet(t, p) && Math.hypot(p.x - x, p.z - z) < t.half + 2.2));
}).length >= 2;

/**
 * Vybavení dvorků. Do ulice nekouká plot, ale nízké stavení (barns) nebo zeď s vraty (walls: { a, b, gate }).
 * Místa u { x, z, rot } jsou už ve světě.
 */
function furnish(yards, court) {
  const rand = rng(61), fences = [], walls = [], barns = [], sheds = [], beds = [], trees = [], piles = [], lines = [];
  const fence = (pts, hedge) => pts.slice(1).forEach((b, i) => {
    const a = pts[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2.4)), on = (k) => ({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    for (let k = 0; k < n; k++) {
      const p = on(k), q = on(k + 1), x = (p.x + q.x) / 2, z = (p.z + q.z) / 2;
      if (offRoad({ x, z, rot: 0, hw: 0, hd: 0 }, 0.4) && !fences.some((f) => Math.hypot(f.x - x, f.z - z) < 1.1)) fences.push({ x, z, a: p, b: q, hedge }); // společný plot jen jednou
    }
  });
  // zahrady samostatných domků: plot vede od domu kolem celého záhonu
  for (const f of FIELDS) if (f.home !== undefined) {
    const h = HOMES[f.home], back = -h.hd - f.hd * 2 - 2.2, w = f.hw + 0.8;
    fence([[-h.hw, 1], [-w, 1], [-w, back], [w, back], [w, 1], [h.hw, 1]].map(([u, v]) => inside(h, u, v)), false);
  }
  let facing = 0;
  yards.forEach((y, i) => {
    const { hw } = y, at = (u, v) => inside(y, u, v), front = y.hd, [fl, bl, br, fr] = [at(-hw, front), at(-hw, -front), at(hw, -front), at(hw, front)];
    const street = [[fl, bl], [bl, br], [br, fr]].map(([a, b]) => alongStreet(a, b)), hedge = rand() < 0.22;
    const barn = street[1] && y.d >= 5.5 && facing++ % 3 < 2, back = barn ? -front + 4 : -front, d = front - back;
    if (barn) barns.push({ ...at(0, -front + 2), rot: y.rot + Math.PI, w: y.w, d: 4, hw, hd: 2 }); // vraty do ulice
    // šikmé zahrady a některé rovné plot nemají, jen občas kus křoví
    const open = !street.some(Boolean) && (Math.abs(Math.sin(2 * y.rot)) > 0.15 || i % 4 === 1);
    if (open) { if (rand() < 0.5) fence([at(-hw, back), at(0, back)], true); }
    else {
      const [l, r] = [at(-hw, back), at(hw, back)];
      for (const [k, a, b] of [[0, fl, l], [1, l, r], [2, r, fr]]) {
        if (k === 1 && barn) continue;
        if (street[k]) walls.push({ a, b, gate: k === 1 }); else fence([a, b], hedge);
      }
    }
    const side = rand() < 0.5 ? 1 : -1;
    if (!barn && d > 4.6 && rand() < (open ? 0.35 : 0.6)) sheds.push({ ...at(side * (hw - 1.45), back + 1.35), w: 2.2, d: 1.8 });
    if (d > 5.5 && rand() < (open ? 0.9 : 0.65)) { const p = at(-side * (hw - 2), back + 2.1); trees.push({ x: p.x, z: p.z, s: 0.62 + rand() * 0.25, rot: rand() * 6.28 }); }
    if (d > 3.6) for (let k = 0, n = Math.min(open ? 2 : 4, Math.floor((d - 2.6) / 1.5)); k < n; k++) if (rand() < 0.8) beds.push({ ...at(-side * (hw - 1.9), front - 1.3 - k * 1.5), w: 2.6, d: 0.85, green: rand() < 0.7 });
    if (rand() < 0.4) piles.push(at(side * (hw - 1.4), front - 0.5));
    if (d > 7 && rand() < 0.4) { const p = at(side * (hw - 2.3), front - 3.4); if (lines.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 9)) lines.push(p); } // ne u sousedů vedle sebe
  });
  // společný dvorek: záhony, dřevo a prádlo u zdí okolních domů, uprostřed zůstane místo
  const [end, next, mid, east, north] = court, wall = (h, u, v) => inside(h, u, -h.hd - v);
  beds.push({ ...wall(next, 0.8, 0.8), w: 2.6, d: 0.85, green: true }, { ...wall(mid, -1.2, 0.8), w: 2.6, d: 0.85, green: false }, { ...wall(north, 1.6, 0.8), w: 2.6, d: 0.85, green: false });
  piles.push(wall(end, 0.6, 0.5), wall(north, -1.6, 0.5));
  lines.push(wall(mid, 1.8, 3.2));
  const seat = { ...wall(east, 0, 0.45), rot: east.rot + Math.PI };
  return { fences, walls, barns, sheds, beds, trees, piles, lines, seat };
}

/** Volný ovocný sad na severním kraji: posun od středu města, velikost a případně natočení (strom se žebříkem má k němu mezeru v koruně). U domů hustší, k lesu řidší. */
const ORCHARD = [[-2, -75.5, 0.9], [8.6, -77.5, 0.8], [-8.5, -81.5, 1.05, -1.38], [17.5, -75.6, 0.85], [2.6, -82.5, 1], [13.8, -84.5, 0.95], [21, -81, 1.05], [-27.5, -84.5, 0.9], [-19.5, -87, 1], [4.5, -91.5, 1.1], [25.5, -88, 0.9], [15.5, -94, 0.85], [35.5, -87.5, 1], [-6, -90.5, 0.8]];
/** Severní zahrady, které se otevřely do sadu. */
const opened = (y) => y.z - TOWN.z < -75 && y.x - TOWN.x < 24;

/** Domy { x, z, rot, w, d, h } a lampy podél ulic. */
export function townPlan() {
  const rand = rng(6), houses = [], lamps = [], taken = [CHURCH, HALL];
  const tryHouse = (px, pz, nx, nz, w, d, h, front) => { // (px, pz) je bod na ose ulice, (nx, nz) míří k domu
    const house = { x: px + nx * (front + d / 2), z: pz + nz * (front + d / 2), rot: Math.atan2(-nx, -nz), hw: w / 2, hd: d / 2, w, d, h };
    if (Math.hypot(house.x - TOWN.x, house.z - TOWN.z) > 88 || taken.some((o) => !apart(house, o))) return false;
    let lo = Infinity, hi = -Infinity;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const p = inside(house, i / 8 * w, j / 8 * d), y = heightAt(p.x, p.z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo > 2.6 || !offRoad(house, 0.7)) return false;
    houses.push(house); taken.push(house);
    return true;
  };
  /** Po stranách čáry staví dům vedle domu, občas nechá proluku se zahradou. */
  const line = (pts, sides, front, floors, gap) => {
    const seg = [];
    for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 0.01) seg.push({ a, l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }); }
    const total = seg.reduce((s, q) => s + q.l, 0);
    const at = (v) => { for (const q of seg) { if (v <= q.l || q === seg.at(-1)) return { x: q.a[0] + q.dx * v, z: q.a[1] + q.dz * v, dx: q.dx, dz: q.dz }; v -= q.l; } };
    for (const s of sides) for (let v = 0; v < total - 2;) {
      const w = 6.6 + rand() * 1.8, d = 8.6 + rand() * 2.2, h = floors(rand()), p = at(v + w / 2);
      if (tryHouse(p.x, p.z, -p.dz * s, p.dx * s, w, d, h, front)) v += w + 0.5 + (rand() < gap ? 4 + rand() * 4 : 0);
      else v += 0.5;
    }
    return { total, at };
  };
  const list = (pts) => pts.map((p) => [p.x, p.z]), tall = (r) => 5.6 + Math.floor(r * 2) * 2.4;
  // náměstíčko: domy dokola čelem doprostřed
  line(Array.from({ length: 49 }, (_, i) => { const t = -Math.PI * 0.93 + i / 48 * Math.PI * 2; return [PLAZA.x + Math.cos(t) * PLAZA.half, PLAZA.z + Math.sin(t) * PLAZA.half]; }), [-1], 0.9, tall, 0);
  const smith = houses.find((h) => taken.every((o) => o === h || apart(awning(h), o, 0.1)) && offRoad(awning(h), 0.4));
  if (smith) { smith.kind = 'kovarna'; taken.push(awning(smith)); }
  // hlavní ulice mají přednost: souvislé řady od nároží náměstí
  const away = (p) => Math.hypot(p.x - TOWN.x, p.z - TOWN.z);
  for (const { pts, half } of STREETS.filter((q) => q.main)) line(list([...pts].sort((a, b) => away(a) - away(b))), [1, -1], half + 1, tall, 0);
  for (const { pts, half } of STREETS.filter((q) => q.end)) {
    const a = pts.at(-3), b = pts.at(-1), l = Math.hypot(b.x - a.x, b.z - a.z);
    tryHouse(b.x, b.z, (b.x - a.x) / l, (b.z - a.z) / l, 8.6, 9, 5.6, half + 0.9);
  }
  for (const pts of SQUARE) line(pts.map(([x, z]) => [TOWN.x + x, TOWN.z + z]), [-1], 0, (r) => 5.4 + Math.floor(r * 2) * 2.7, 0);
  for (const { pts, half, main, plaza } of STREETS) if (!plaza) {
    const { total, at } = line(list(pts), main ? [] : [1, -1], half + 1, (r) => 3.2 + Math.floor(r * 1.6) * 2.4, 0.15);
    for (let v = 10, side = 1; v < total - 4; v += 23, side = -side) {
      const p = at(v), x = p.x - p.dz * side * (half + 0.35), z = p.z + p.dx * side * (half + 0.35);
      const clear = STREETS.every((o) => o.pts === pts || o.pts.every((q) => Math.hypot(q.x - x, q.z - z) > o.half + 0.6)) && pathPoints.every((o) => o.every((q) => Math.hypot(q.x - x, q.z - z) > 2.6));
      if (clear && Math.max(Math.abs(x - TOWN.x), Math.abs(z - TOWN.z)) > 38) lamps.push({ x, z });
    }
  }
  for (const h of HOMES) houses.push({ ...h, h: 3.4 + (h.w > 8 ? 2.4 : 0) });
  // konec Hradní ulice: k poslednímu domu je přilepený nízký domek, za nimi mají sousedé společný dvorek
  const by = (x, z) => houses.reduce((b, h) => (Math.hypot(h.x - TOWN.x - x, h.z - TOWN.z - z) < Math.hypot(b.x - TOWN.x - x, b.z - TOWN.z - z) ? h : b));
  const last = by(-55, -52), low = { ...inside(last, -last.hw - 2.85, 0), hw: 2.6, hd: 3.6, w: 5.2, d: 7.2, h: 2.9 };
  for (let v = 1.3; v > -2; v -= 0.1) { Object.assign(low, inside(last, -last.hw - 2.85, v)); if (offRoad(low, 1.2)) break; }
  houses.push(low); taken.push(low);
  const court = [low, last, by(-49, -46), by(-28, -57), by(-29, -64)];
  // průjezd se stříškou nad začátkem východní uličky, od domu k domu
  const [west, east] = [by(47, -7), by(63, -7)], pa = inside(west, west.hw, 2.25), pb = inside(east, -east.hw, 2.25); // celé zakryje krajní boční okna
  const pass = { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2, rot: Math.atan2(pa.z - pb.z, pb.x - pa.x), w: Math.hypot(pb.x - pa.x, pb.z - pa.z), d: 3.1 };
  pass.open = TOWN.x + 56 - pass.x; // kde je osa uličky
  // hospoda kouká na východní stranu náměstí
  houses.filter((h) => Math.abs(h.rot + Math.PI / 2) < 0.1 && h.x - TOWN.x < 44).reduce((b, h) => (Math.abs(h.z - TOWN.z - 14) < Math.abs(b.z - TOWN.z - 14) ? h : b)).kind = 'hospoda';
  const yards = yardsBehind(houses, [...taken, ...HOMES, CHAPEL, ...FIELDS, { x: TOWN.x - 42, z: TOWN.z - 57, rot: 0, hw: 11, hd: 9.5 }]); // společný dvorek se nedělí na zahrady
  lamps.unshift(...SQUARE_LAMPS.map(([x, z]) => ({ x: TOWN.x + x, z: TOWN.z + z })), { x: PLAZA.x + 6.2, z: PLAZA.z + 2.6 });
  // dvorek, který by zasahoval na hřbitůvek, zmizí i s vybavením
  const clear = (p) => apart({ ...p, rot: 0, hw: 0.1, hd: 0.1 }, CHURCHYARD.area, 0), stuff = furnish(yards, court);
  for (const k of ['fences', 'sheds', 'beds', 'trees', 'piles', 'lines']) stuff[k] = stuff[k].filter(clear);
  // severní zahrady se otevřely do sadu: zbylo v nich prádlo, dřevo a záhon u zdi, ploty jen k sousedům
  const open = yards.filter(opened), kept = yards.filter((y) => !opened(y)), over = (list, p, m) => list.some((y) => !apart({ ...p, rot: 0, hw: 0.05, hd: 0.05 }, y, m));
  for (const k of ['fences', 'sheds', 'trees']) stuff[k] = stuff[k].filter((p) => !over(open, p, 0.4) || over(kept, p, 0.4));
  stuff.beds = stuff.beds.filter((p) => !open.some((y) => over([y], p, 0) && p.z - y.z < y.hd - 1.5));
  const orchard = ORCHARD.map(([x, z, s, rot], i) => ({ x: TOWN.x + x, z: TOWN.z + z, s, rot: rot ?? i * 2.4 }));
  stuff.trees.push(...orchard);
  return { houses, lamps, yards: kept.filter(clear), passages: [pass], orchard, ...stuff };
}
export const TOWN_PLAN = townPlan();
/** Žebřík opřený o strom v severním sadu: top je výška, foot a lean vzdálenost paty a vršku od kmene. stand je příčka, na které stojí dítě, baskets jsou košíky ve směru žebříku. */
export const LADDER = { tree: TOWN_PLAN.orchard[2], rot: 0.9, top: 2.3 * TOWN_PLAN.orchard[2].s, foot: 1.15, lean: 0.3, rungs: 8, stand: 2, baskets: [[0.95, 1.2], [-0.8, 1.45], [1.4, 0.75]] };
/** Kulatý kamenný truhlík s květinami vedle domu u pumpy. */
export const FLOWERPOT = (() => {
  const far = (o) => Math.hypot(o.x - TOWN.x + 35.3, o.z - TOWN.z + 35.9), h = TOWN_PLAN.houses.reduce((q, o) => (far(o) < far(q) ? o : q));
  return inside(h, h.hw + 1.75, 0.6);
})();
/** Kam se ve městě dají namalovat turistické značky: lampy a přední nároží domů. Nároží má normálu rot a stranu u. */
export const MARK_SPOTS = [
  ...TOWN_PLAN.lamps.map((p) => ({ ...p, r: 0.1, lamp: true })),
  ...TOWN_PLAN.houses.flatMap((h) => [-1, 1].map((u) => ({ x: h.x + u * h.hw * Math.cos(h.rot) + h.hd * Math.sin(h.rot), z: h.z - u * h.hw * Math.sin(h.rot) + h.hd * Math.cos(h.rot), rot: h.rot, u, r: 0.1, wall: true }))),
].filter((p) => pathDist(p.x, p.z) > 1.6); // roh těsně u cesty ne, značka by koukala do zdi

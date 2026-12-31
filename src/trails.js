// Turistické značky a rozcestníky podél tras.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { MARK_SPOTS, TOWN_PLAN, inside } from './town.js';
import { CASTLE, SPRING_TRAIL, STREETS, TOWN, TRAILS, VIADUCT, heightAt, pathDist, pathPoints } from './terrain.js';

const WHITE = 0xf2efe6, WOOD = 0x6b4a2f, SPACING = 42, STRIPE = 0.065;

export const PLACES = {
  Městečko: [TOWN.x, TOWN.z], Náměstí: [TOWN.x, TOWN.z], Hrad: [-339, -58], Rozhledna: [215, -235], Zřícenina: [293, 291],
  Rybník: [-187, 329], Mlýn: [-274, 300], 'Větrný mlýn': [-145, 300], Statky: [-388, -284], Viadukt: [-30, 72], 'Pole a sady': [-392, 300],
};
/** Rozcestníky: x, z, cíle. Směr, vzdálenost i barva se dopočítají ze sítě cest. Za dvojtečkou je trasa, po které ukazují. */
export const POSTS = [
  [211, -229, ['Statky', 'Zřícenina:zluta']],
  [288, 44.5, ['Rybník:zelena', 'Zřícenina', 'Městečko']],
  [361.5, 29.5, ['Rozhledna:zluta', 'Zřícenina']],
  [229, 191, ['Zřícenina', 'Rybník']],
  [-36, 239.5, ['Větrný mlýn', 'Viadukt']],
  [-49.5, 75.5, ['Rybník', 'Městečko']],
  [-237.5, 114.5, ['Mlýn', 'Pole a sady', 'Městečko']],
  [-268.5, 346, ['Městečko', 'Pole a sady', 'Větrný mlýn']],
  [179.3, -98.4, ['Statky']], // stojí vpravo, ať je od startu čitelný; k rozhledně vedou jen trojúhelníky
  [-225.5, -103.5, ['Statky', 'Hrad', 'Městečko']],
  // ve městečku stojí jen tenhle kamenný na náměstí, jinak vedou značky a tabulky na domech
  [TOWN.x + 1.5, TOWN.z + 4.6, ['Hrad', 'Rozhledna', 'Rybník:zelena', 'Mlýn'], true],
];

// --- síť cest: body cest jsou uzly, křižovatka spojí blízké body různých cest ---
const nodes = pathPoints.flatMap((pts, path) => pts.map((p, i) => ({ x: p.x, z: p.z, path, links: [], last: i === pts.length - 1 })));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const within = (a, b, d) => Math.abs(a.x - b.x) < d && Math.abs(a.z - b.z) < d && gap(a, b) < d;
nodes.forEach((a, i) => {
  const link = (b) => { const d = gap(a, b); a.links.push([b, d]); b.links.push([a, d]); };
  if (!a.last) link(nodes[i + 1]);
  for (let j = i + 1; j < nodes.length; j++) if (nodes[j].path !== a.path && within(a, nodes[j], 4.5)) link(nodes[j]);
});
const nearest = (x, z) => nodes.reduce((b, n) => (gap(n, { x, z }) < gap(b, { x, z }) ? n : b));
const cache = new Map();
/** Nejkratší vzdálenosti všech uzlů sítě od cíle. Mimo zvolenou trasu se počítají trojnásobně. */
function distances([x, z], trail) {
  const key = `${x},${z},${trail}`;
  if (cache.has(key)) return cache.get(key);
  const parts = TRAILS.find((t) => t.id === trail)?.parts, off = pathPoints.map((pts) => (parts && !parts.includes(pts) ? 3 : 1));
  const start = nearest(x, z), dist = new Map([[start, 0]]), queue = new Set([start]);
  for (const n of queue) { // uzel se vrátí do fronty, když se k němu najde kratší cesta
    queue.delete(n);
    for (const [m, d] of n.links) {
      const l = dist.get(n) + d * Math.max(off[n.path], off[m.path]);
      if (l < (dist.get(m) ?? Infinity)) { dist.set(m, l); queue.add(m); }
    }
  }
  cache.set(key, dist);
  return dist;
}
/** Kudy po cestách k cíli: skutečná délka, směr prvních metrů a cesta, po které se vyráží. */
export function directions(x, z, name) {
  const [place, trail] = name.split(':'), dist = distances(PLACES[place], trail), from = nearest(x, z);
  let n = from, out = null, length = gap(from, { x, z });
  while (dist.get(n) > 0) {
    const [next, d] = n.links.reduce((b, l) => (dist.get(l[0]) < dist.get(b[0]) ? l : b));
    length += d; n = next;
    if (!out && gap(n, from) > 14) out = n;
  }
  out ??= n;
  const l = gap(out, from) || 1;
  return { place, length, dx: (out.x - from.x) / l, dz: (out.z - from.z) / l, path: out.path };
}
/** Body cesty po síti z místa na místo, obojí je [x, z]. */
export function route(from, to) {
  const dist = distances(to), out = [nearest(...from)];
  while (dist.get(out.at(-1)) > 0) out.push(out.at(-1).links.reduce((b, l) => (dist.get(l[0]) < dist.get(b[0]) ? l : b))[0]);
  return out.map(({ x, z }) => ({ x, z }));
}
const colorOf = (path) => TRAILS.find((t) => t.parts.includes(pathPoints[path]))?.color;

// Modrá cestou od rozhledny kříží sama sebe. Hlavní trasa na křížení odbočí, smyčka k rozhledně je odbočka k vyhlídce.
const [up, down] = TRAILS.find((t) => t.id === 'modra').parts;
const [forkUp, forkDown] = up.flatMap((p, i) => down.map((q, j) => [i, j, gap(p, q)])).filter(([, j]) => j > 5).reduce((a, b) => (b[2] < a[2] ? b : a));
export const FORK = up[forkUp];
/** Úseky k vyznačení: `peak` je odbočka k vyhlídce s trojúhelníky místo pásů, `spring` odbočka ke studánce s půlkruhy. */
const SECTIONS = TRAILS.flatMap(({ id, color, parts }) => (id === 'modra'
  ? [{ pts: [...up.slice(0, forkUp), ...down.slice(forkDown)] }, { pts: up.slice(forkUp), peak: true }, { pts: down.slice(0, forkDown + 1), peak: true }]
  : parts.map((pts) => ({ pts }))).map((s) => ({ peak: false, ...s, id, color, parts })));
SECTIONS.push({ pts: SPRING_TRAIL, spring: true, every: 11, id: 'zelena', color: TRAILS.find((t) => t.id === 'zelena').color, parts: [SPRING_TRAIL] });

/** Místa pásových značek a trojúhelníků. Přednost má strom u cesty, jinak stojí sloupek. */
export function blazes(trees) {
  const out = [], used = new Set();
  for (const { id, color, pts, peak, spring = false, every = SPACING } of SECTIONS) {
    let run = every * 0.6, side = 1;
    const aside = spring ? 1.9 : 3; // odbočka je úzká
    for (let i = 1; i < pts.length - 2; i++) {
      run += gap(pts[i], pts[i - 1]);
      const town = Math.max(Math.abs(pts[i].x - TOWN.x), Math.abs(pts[i].z - TOWN.z)) < 66;
      if (run < (town ? 18 : every)) continue;
      const p = pts[i], q = pts[i + 1], l = gap(p, q), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
      if (Math.hypot(p.x - CASTLE.x, p.z - CASTLE.z) < 30) continue;
      if (town) { // mezi domy jsou značky na lampách a nárožích
        const spot = MARK_SPOTS.filter((s) => !used.has(s) && gap(s, p) < 9.5).reduce((b, s) => (!b || gap(s, p) < gap(b, p) ? s : b), null);
        if (spot) { used.add(spot); out.push({ ...spot, id, color, dx, dz, peak, spring, tree: true }); run = 0; }
        continue;
      }
      let best = null, bd = 7.5;
      for (const t of trees) { const d = gap(t, p); if (d < bd && !used.has(t)) { bd = d; best = t; } }
      if (best) { used.add(best); out.push({ ...best, id, color, dx, dz, peak, spring, tree: true }); }
      else {
        // ze dvou stran cesty ta volná, ne do jiné cesty ani pod viadukt
        const spot = [side, -side].map((s) => ({ x: p.x - dz * s * aside, z: p.z + dx * s * aside })).find((s) => pathDist(s.x, s.z) > 2 && Math.abs(s.x - VIADUCT.x) > 5);
        if (!spot) continue;
        out.push({ ...spot, r: 0.09, id, color, dx, dz, peak, spring, tree: false });
        side = -side;
      }
      run = 0;
    }
  }
  return out;
}

/** Odbočky: před ostrou zatáčkou trasy v obou směrech šipka, jako na stromě u cesty. */
export function turns(trees) {
  const out = [], REACH = 3;
  for (const { id, color, pts, parts } of SECTIONS) for (const way of [pts, [...pts].reverse()]) {
    let last = -99;
    for (let i = REACH + 2; i < way.length - REACH; i++) {
      const a = way[i - REACH], p = way[i], c = way[i + REACH], bend = Math.atan2((p.x - a.x) * (c.z - p.z) - (p.z - a.z) * (c.x - p.x), (p.x - a.x) * (c.x - p.x) + (p.z - a.z) * (c.z - p.z));
      const crossing = pathPoints.some((o) => !parts.includes(o) && o.some((q) => within(q, p, 5)));
      if (i - last < 12 || Math.abs(bend) < (crossing ? 0.35 : 0.95) || Math.max(Math.abs(p.x - TOWN.x), Math.abs(p.z - TOWN.z)) < 48 || Math.hypot(p.x - CASTLE.x, p.z - CASTLE.z) < 36) continue;
      const q = way[i - 1], l = gap(q, p), dx = (p.x - q.x) / l, dz = (p.z - q.z) / l;
      const tree = trees.find((t) => gap(t, q) < 5.5), outer = bend > 0 ? 1 : -1;
      const spot = tree ?? [outer, -outer].map((s) => ({ x: q.x + dz * s * 2.8, z: q.z - dx * s * 2.8, r: 0.09 })).find((s) => pathDist(s.x, s.z) > 1.7);
      if (!spot) continue;
      out.push({ ...spot, id, color, dx, dz, right: bend > 0, tree: !!tree });
      last = i;
    }
  }
  return out;
}

/** Kde značené trasy opouštějí náměstí: nároží po obou stranách ulice a šipka do ní. */
export function gateways() {
  // přední nároží domů: průčelí i boční stěna, u je strana, na které roh v té stěně leží
  const corners = TOWN_PLAN.houses.flatMap((h) => [-1, 1].flatMap((u) => { const p = inside(h, u * h.hw, h.hd); return [{ x: p.x, z: p.z, rot: h.rot, u }, { x: p.x, z: p.z, rot: h.rot + u * Math.PI / 2, u: -u }]; })), out = [];
  for (const { pts } of STREETS.filter((s) => s.main)) {
    const trail = TRAILS.find((t) => t.parts.some((q) => q.includes(pts[0]))); if (!trail) continue;
    const away = (p) => Math.hypot(p.x - TOWN.x, p.z - TOWN.z), mouth = pts.reduce((b, p) => (away(p) < away(b) ? p : b)), found = [];
    for (const s of [...corners].sort((a, b) => gap(a, mouth) - gap(b, mouth))) {
      const nx = Math.sin(s.rot), nz = Math.cos(s.rot), ax = Math.cos(s.rot), az = -Math.sin(s.rot);
      const facing = (nx * (TOWN.x - s.x) + nz * (TOWN.z - s.z)) / away(s), along = (mouth.x - s.x) * ax + (mouth.z - s.z) * az;
      if (gap(s, mouth) > 14 || found.length === 2) break;
      if (facing < 0.45 || along * s.u < 0 || Math.max(Math.abs(s.x - TOWN.x) - 37, Math.abs(s.z - TOWN.z) - 31) > 0 || found.some((f) => f.u === s.u)) continue;
      found.push({ x: s.x - s.u * 0.5 * ax, z: s.z - s.u * 0.5 * az, rot: s.rot, u: s.u, right: along > 0, color: trail.color, id: trail.id });
    }
    out.push(...found);
  }
  return out;
}

/** Šipka jako na stromech: barevná mezi dvěma bílými pruhy, hrot vpravo. Tvary leží v rovině xy se středem v nule. */
const ARROW = [
  [WHITE, [[-0.2, 0.05], [0.03, 0.05], [0.03, 0.1], [-0.2, 0.1]]], [WHITE, [[-0.2, -0.1], [0.03, -0.1], [0.03, -0.05], [-0.2, -0.05]]],
  [WHITE, [[0.1, 0.13], [0.15, 0.13], [0.26, 0], [0.15, -0.13], [0.1, -0.13], [0.205, 0]]],
  [null, [[-0.2, -0.037], [0.05, -0.037], [0.05, -0.12], [0.085, -0.12], [0.185, 0], [0.085, 0.12], [0.05, 0.12], [0.05, 0.037], [-0.2, 0.037]]],
].map(([c, pts]) => [c, new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)))]);
const arrow = (b, color, depth, place) => { for (const [c, shape] of ARROW) b.add(place(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)), c ?? color); };

/** Odbočky: bílý čtverec s barevným tvarem, k vyhlídce trojúhelník, ke studánce půlkruh. */
const badge = (inner) => [[WHITE, 0.02, [[-0.14, -0.14], [0.14, -0.14], [0.14, 0.14], [-0.14, 0.14]]], [null, 0.03, inner]]
  .map(([c, depth, pts]) => [c, new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth, bevelEnabled: false })]);
const PEAK = badge([[-0.1, -0.085], [0.1, -0.085], [0, 0.095]]);
const WELL = badge(Array.from({ length: 13 }, (_, i) => [-Math.cos(i / 12 * Math.PI) * 0.1, 0.045 - Math.sin(i / 12 * Math.PI) * 0.1]));

export function createTrails(scene, { spruces, leafy }) {
  const b = new Builder(), box = new THREE.Vector3();
  const trees = [[spruces, 0.2], [leafy, 0.285]].flatMap(([list, r]) => list.map((m) => {
    const s = box.setFromMatrixScale(m).x;
    return { x: m.elements[12], z: m.elements[14], r: r * s };
  }));
  const marks = blazes(trees);
  for (const m of marks) {
    const y = heightAt(m.x, m.z), h = m.tree ? 1.62 : 1.42;
    b.at(m.x, y, m.z);
    if (!m.tree) {
      b.add(new THREE.CylinderGeometry(0.07, 0.085, 2.1, 7), WOOD, 0, 0.7, 0);
      addSolid({ x: m.x, z: m.z, r: 0.1, top: y + 1.7, noStand: true });
    }
    if (m.wall) { // na nároží zahýbá přes roh, takže je vidět z ulice i zboku
      b.at(m.x, y, m.z, m.rot);
      [WHITE, m.color, WHITE].forEach((c, i) => b.box(0.34, STRIPE * 1.7, 0.34, c, -m.u * 0.145, 1.95 + (1 - i) * STRIPE * 1.7, -0.145));
      continue;
    }
    // značka je vidět z obou směrů chůze
    if (m.peak || m.spring) {
      for (const s of [1, -1]) for (const [c, geo] of m.peak ? PEAK : WELL) b.add(geo.clone().translate(0, 0, m.r + 0.015).rotateY(Math.atan2(m.dx * s, m.dz * s)), c ?? m.color, 0, h + STRIPE / 2, 0);
      continue;
    }
    for (const s of [1, -1]) [WHITE, m.color, WHITE].forEach((c, i) => {
      const a = Math.atan2(m.dx * s, m.dz * s), R = m.r + (m.tree ? 0.04 : 0.02), w = Math.min(2.4, 0.22 / R);
      b.add(new THREE.CylinderGeometry(R, R, STRIPE, 4, 1, true, a - w / 2, w), c, 0, h + (1 - i) * STRIPE, 0);
    });
  }

  for (const m of turns(trees)) {
    const y = heightAt(m.x, m.z), h = 1.5, rot = Math.atan2(-m.dx, -m.dz); // čelem k tomu, kdo přichází
    b.at(m.x, y, m.z, rot);
    if (!m.tree) {
      b.add(new THREE.CylinderGeometry(0.07, 0.085, 2.3, 7), WOOD, 0, 0.8, 0).box(0.62, 0.34, 0.05, 0x5a3d28, 0, h, 0.1);
      addSolid({ x: m.x, z: m.z, r: 0.1, top: y + 1.9, noStand: true });
    }
    arrow(b, m.color, 0.02, (g) => g.rotateZ(m.right ? 0 : Math.PI).translate(0, h, m.tree ? m.r + 0.04 : 0.135));
  }

  for (const m of gateways()) { // tabulka se šipkou na nároží, kudy trasa opouští náměstí
    b.at(m.x, heightAt(m.x, m.z), m.z, m.rot).box(0.86, 0.5, 0.05, 0x5a3d28, 0, 2.86, 0.03);
    arrow(b, m.color, 0.02, (g) => g.rotateZ(m.right ? 0 : Math.PI).scale(1.55, 1.55, 1).translate(0, 2.86, 0.07));
  }

  // --- rozcestníky: ramena míří po cestě, popisky jsou v jedné textuře ---
  const arms = POSTS.flatMap(([x, z, names, stone]) => names.map((name, k) => ({ x, z, k, stone, ...directions(x, z, name) })));
  const rows = arms.length, canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = rows * 64;
  const g = canvas.getContext('2d'), planes = [];
  g.fillStyle = '#ffe4ad'; g.textBaseline = 'middle';
  const tip = new THREE.Shape([[0, -0.17], [1.86, -0.17], [2.08, 0], [1.86, 0.17], [0, 0.17]].map((p) => new THREE.Vector2(...p)));
  for (const [x, z, , stone] of POSTS) {
    const y = heightAt(x, z);
    if (stone) { // kamenný sloup s podstavcem a hlavicí
      const S = 0xd9c9a4, T = 0xbfae8a, col = (r0, r1, h, at, c, n = 8) => b.add(new THREE.CylinderGeometry(r0, r1, h, n), c, 0, at, 0, 0, Math.PI / 8);
      b.at(x, y, z); col(0.78, 0.82, 0.5, 0, T); col(0.52, 0.56, 0.42, 0.42, S); col(0.17, 0.21, 2.7, 1.9, S); col(0.32, 0.18, 0.2, 3.2, T); col(0.02, 0.3, 0.3, 3.44, S, 4);
      b.add(new THREE.SphereGeometry(0.13, 8, 6), T, 0, 3.66, 0);
      addSolid({ x, z, r: 0.6, top: y + 3, noStand: true });
      continue;
    }
    b.at(x, y, z).add(new THREE.CylinderGeometry(0.09, 0.12, 3.4, 8), 0x5a3d28, 0, 1.3, 0);
    addSolid({ x, z, r: 0.16, top: y + 3, noStand: true });
  }
  arms.forEach(({ x, z, place, k, length, dx, dz, path, stone }, i) => {
    const y = heightAt(x, z) + 2.72 - k * 0.42, rot = Math.atan2(-dz, dx), color = colorOf(path), off = stone ? 0.17 : 0; // od silnějšího sloupu dál
    b.at(x + dx * off, y, z + dz * off, rot).add(new THREE.ExtrudeGeometry(tip, { depth: 0.06, bevelEnabled: false }), k % 2 ? 0x70502f : 0x7b5638, 0, 0, -0.03);
    if (color) arrow(b, color, 0.075, (g) => g.translate(1.66, 0, 0));
    const km = length < 950 ? `${Math.round(length / 50) * 50} m` : `${(length / 1000).toFixed(1).replace('.', ',')} km`;
    g.font = 'bold 40px serif'; g.textAlign = 'left'; g.fillText(place, 12, i * 64 + 33, 335);
    g.font = '34px serif'; g.textAlign = 'right'; g.fillText(km, 500, i * 64 + 33, 145);
    for (const s of [1, -1]) {
      const plane = new THREE.PlaneGeometry(1.3, 0.3), uv = plane.attributes.uv;
      for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / rows);
      plane.rotateY(s < 0 ? Math.PI : 0).translate(0.74, 0, s * 0.036).rotateY(rot).translate(x + dx * off, y, z + dz * off);
      planes.push(plane);
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  scene.add(new THREE.Mesh(mergeGeometries(planes), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
  scene.add(b.tiles(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 })));
  return marks;
}

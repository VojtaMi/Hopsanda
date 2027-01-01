// Lehký objekt vz. 37, lidově řopík: zaoblený beton zapuštěný do zásypu, dovnitř se dá vejít a na střechu vyběhnout po zásypu.
import * as THREE from 'three';
import { BANK, BUNKERS, DOOR, SIZE, bankHeight, toWorld } from './bunkerplan.js';
import { Mesher, greener, mossy, northern } from './crags.js';
import { createLod } from './lod.js';
import { block } from './scree.js';
import { addSolid } from './solids.js';
import { heightAt } from './terrain.js';
import { noise, rng, smooth } from './utils.js';

const CONCRETE = new THREE.Color(0x5d645a), STAIN = new THREE.Color(0x2c3029), LIME = new THREE.Color(0x8b897c), EARTH = new THREE.Color(0x5b4838), RUST = new THREE.Color(0x4c3327), CEIL = new THREE.Color(0x3b4a5c), BLACK = new THREE.Color(0x1c1b19);
const { hw, back, front, wall, ear, roof, inHw, inBack, floor, ceiling } = SIZE;
const EAVE = roof - 0.42; // kde se stěna začíná oblit do střechy
/** Střílny v bocích: z–z a výšky, zvenku širší. */
const SLIT = { out: [-0.95, 0.05, 1, 1.6], in: [-0.65, -0.25, 1.15, 1.45] };

/** Půdorys proti směru hodin při pohledu shora, vnější rohy oblé. */
function outline(steps) {
  const pts = [[-hw, back], [hw, back], [hw, wall], [ear, wall], [ear, front], [-ear, front], [-ear, wall], [-hw, wall]], out = [], n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], da = [p[0] - a[0], p[1] - a[1]], db = [b[0] - p[0], b[1] - p[1]];
    const la = Math.hypot(...da), lb = Math.hypot(...db), convex = da[0] * db[1] - da[1] * db[0] < 0, r = 0.42;
    if (!convex) { out.push(p); return; }
    const s = [p[0] - da[0] / la * r, p[1] - da[1] / la * r], e = [p[0] + db[0] / lb * r, p[1] + db[1] / lb * r];
    for (let k = 0; k <= steps; k++) { const t = k / steps, u = 1 - t; out.push([0, 1].map((c) => u * u * s[c] + 2 * u * t * p[c] + t * t * e[c])); }
  });
  return out;
}
/** Obrys zmenšený o d dovnitř. */
function inset(ring, d) {
  const n = ring.length;
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n];
    const normal = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [(r[1] - q[1]) / l, -(r[0] - q[0]) / l]; };
    const u = normal(a, p), v = normal(p, b), k = 1 + u[0] * v[0] + u[1] * v[1];
    return [p[0] + (u[0] + v[0]) / k * d, p[1] + (u[1] + v[1]) / k * d];
  });
}

function build(b, detail) {
  const m = new Mesher(b.x, b.y, b.z), at = (x, y, z) => { const p = toWorld(b, x, z); return [p.x, b.y + y, p.z]; };
  const grow = northern(b, 0.95);
  /** Beton: fleky, stékající šmouhy pod okrajem, vlhko u země a mech. */
  const concrete = (x, y, z) => {
    const p = at(x, y, z), along = x * 0.9 + z * 1.1, run = noise(along * 2.2 + 7, y * 0.25) * smooth(0.4, 2.9, y), wet = smooth(1, -0.1, y + noise(along, 3) * 0.6);
    const c = CONCRETE.clone().multiplyScalar(0.86 + noise(along * 0.8, y * 0.8 + 20) * 0.28).lerp(STAIN, Math.min(0.75, smooth(0.45, 0.8, run) * 0.6 + wet * 0.45));
    const drip = smooth(0.35, 0.75, noise(along * 1.3 + 31, 2) - (EAVE + 0.1 - y) * 0.75) * 0.8;
    return greener([c, 1], Math.min(1, Math.max(grow(p), drip, wet * 0.9 * noise(along * 1.6, 8), smooth(0.55, 0.8, noise(along * 0.9 + 3, y * 0.7 + 11)) * 0.75)));
  };
  const top = (x, y, z) => { const p = at(x, y, z), q = mossy(CONCRETE.clone().multiplyScalar(0.9), p, 1.25); return q; };
  const lime = (k) => (x, y, z) => [LIME.clone().lerp(STAIN, 0.2 + noise(x * 1.3 + z * 1.7, y * 0.9 + 4) * 0.5), k * (0.75 + 0.25 * smooth(0, 1.4, y))];
  const quad = (p, paint) => { const v = p.map((q) => at(...q)), c = p.map((q) => paint(...q)); m.tri(v[0], v[1], v[2], c[0], c[1], c[2]); m.tri(v[0], v[2], v[3], c[0], c[2], c[3]); };
  const size = detail ? 0.7 : 9;
  const cuts = (a, z, extra) => { const e = [a, z, ...extra].sort((p, q) => p - q), out = []; for (let i = 0; i + 1 < e.length; i++) { const n = Math.max(1, Math.ceil((e[i + 1] - e[i]) / size)); for (let k = 0; k < n; k++) out.push(e[i] + (e[i + 1] - e[i]) * k / n); } return [...out, z]; };
  /** Svislá stěna z bodu p do q (vlevo–vpravo při pohledu na líc), hole: [od, do, dole, nahoře] v metrech od p. */
  const panel = (p, q, y0, y1, paint, hole) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), us = cuts(0, l, hole ? hole.slice(0, 2) : []), ys = cuts(y0, y1, hole ? hole.slice(2).filter((y) => y > y0) : []);
    const P = (u, y) => [p[0] + (q[0] - p[0]) * u / l, y, p[1] + (q[1] - p[1]) * u / l];
    for (let i = 0; i + 1 < us.length; i++) for (let k = 0; k + 1 < ys.length; k++) {
      const u = (us[i] + us[i + 1]) / 2, y = (ys[k] + ys[k + 1]) / 2;
      if (hole && u > hole[0] && u < hole[1] && y > hole[2] && y < hole[3]) continue;
      quad([P(us[i], ys[k]), P(us[i + 1], ys[k]), P(us[i + 1], ys[k + 1]), P(us[i], ys[k + 1])], paint);
    }
  };
  const ring = outline(detail ? 3 : 1), n = ring.length;
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let hole = null;
    if (p[1] === back && q[1] === back && l > 2) hole = [DOOR.x0 - p[0], DOOR.x1 - p[0], floor - 9, DOOR.top];
    else if (Math.abs(p[0]) === hw && p[0] === q[0] && l > 2) { const e = [SLIT.out[0], SLIT.out[1]].map((z) => Math.abs(z - p[1])).sort((a, c) => a - c); hole = [...e, SLIT.out[2], SLIT.out[3]]; }
    panel(p, q, -0.7, EAVE, concrete, hole);
  }
  // oblina a střecha
  const rings = [[ring, EAVE], [inset(ring, 0.13), roof - 0.15], [inset(ring, 0.42), roof]];
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [lo, y0] = rings[k], [hi, y1] = rings[k + 1], split = detail ? Math.max(1, Math.ceil(Math.hypot(lo[j][0] - lo[i][0], lo[j][1] - lo[i][1]) / size)) : 1;
    const mix = (r, t) => [r[i][0] + (r[j][0] - r[i][0]) * t, r[i][1] + (r[j][1] - r[i][1]) * t];
    for (let s = 0; s < split; s++) { const [a, c, d, e] = [mix(lo, s / split), mix(lo, (s + 1) / split), mix(hi, (s + 1) / split), mix(hi, s / split)]; quad([[a[0], y0, a[1]], [c[0], y0, c[1]], [d[0], y1, d[1]], [e[0], y1, e[1]]], (x, y, z) => (y > EAVE + 0.01 ? top(x, y, z) : concrete(x, y, z))); }
  }
  const cap = rings[2][0].map(([x, z]) => new THREE.Vector2(x, z));
  const fill = (a, c, d, depth) => {
    if (!depth) { const v = [a, c, d].map(([x, z]) => at(x, roof, z)), k = [a, c, d].map(([x, z]) => top(x, roof, z)); m.tri(...v, ...k); return; }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ac = mid(a, c), cd = mid(c, d), da = mid(d, a);
    fill(a, ac, da, depth - 1); fill(ac, c, cd, depth - 1); fill(da, cd, d, depth - 1); fill(ac, cd, da, depth - 1);
  };
  for (const t of THREE.ShapeUtils.triangulateShape(cap, [])) {
    let [a, c, d] = t.map((i) => cap[i].toArray());
    if ((c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0) [c, d] = [d, c]; // líc nahoru
    fill(a, c, d, detail ? 3 : 1);
  }
  // zásyp: hlína s kamením, srůstá s lesní půdou
  const NX = detail ? 14 : 6, NZ = detail ? 8 : 4, z0 = front - BANK.length;
  const earth = (i, k) => { const x = -BANK.hw + 2 * BANK.hw * i / NX, z = z0 + (BANK.length + 0.4) * k / NZ, h = bankHeight(x, z); return [x, h - 0.12 + (h > 0.3 ? (noise(x * 1.1 + 5, z * 1.1) - 0.5) * 0.3 : -0.1) + Math.max(0, heightAt(at(x, 0, z)[0], at(x, 0, z)[2]) - b.y), z]; };
  const soil = (x, y, z) => mossy(EARTH.clone().multiplyScalar(0.8 + noise(x * 1.4, z * 1.4 + 2) * 0.4), at(x, y, z), 0.62);
  for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) quad([earth(i, k + 1), earth(i + 1, k + 1), earth(i + 1, k), earth(i, k)], soil);

  // kameny vysypané před čelem a v zásypu
  const rand = rng(1938), rubble = [0, 1, 2].map(() => block([[-0.6, 0.9], [0.3, 1], [0.7, 0.7]], 5, 0xffffff, rand));
  for (let i = 0; i < 22; i++) {
    const x = (rand() - 0.5) * 2 * (BANK.hw - 1), z = front - rand() * (BANK.length - 0.3), r = 0.18 + rand() ** 2 * 0.42, p = at(x, 0, z), g = rubble[i % 3].clone().scale(r, r, r).rotateY(rand() * 6).translate(p[0], Math.max(b.y + bankHeight(x, z) - 0.12, heightAt(p[0], p[2])), p[2]);
    const q = g.attributes.position, k = g.attributes.color, v = (j) => [q.getX(j), q.getY(j), q.getZ(j)], stone = CONCRETE.clone().multiplyScalar(1 + rand() * 0.3);
    for (let j = 0; j < q.count; j += 3) m.tri(v(j), v(j + 1), v(j + 2), ...[j, j + 1, j + 2].map((o) => [mossy(stone, v(o), 0.6)[0], k.getX(o)]));
  }

  const hole = (o, q, paint) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([o[i], o[j], q[j], q[i]], paint); } };
  const slit = (s) => { // s: strana 1 nebo -1, rohy zvenku zleva dole
    const rect = (x, [za, zb, y0, y1]) => (s > 0 ? [[x, y0, zb], [x, y0, za], [x, y1, za], [x, y1, zb]] : [[-x, y0, za], [-x, y0, zb], [-x, y1, zb], [-x, y1, za]]);
    return [rect(hw, SLIT.out), rect(inHw, SLIT.in)];
  };
  if (!detail) { // zdálky stačí tmavé otvory
    for (const s of [1, -1]) quad(slit(s)[0].map(([x, y, z]) => [x - s * 0.1, y, z]), () => [BLACK, 1]);
    quad([[DOOR.x0, -0.3, back - 0.1], [DOOR.x1, -0.3, back - 0.1], [DOOR.x1, DOOR.top, back - 0.1], [DOOR.x0, DOOR.top, back - 0.1]], () => [BLACK, 1]);
    return m.geometry();
  }
  // --- vnitřek, líc dovnitř ---
  for (const s of [1, -1]) hole(...slit(s), (x, y, z) => [CONCRETE, Math.abs(x) > 3.3 ? 0.9 : 0.75]);
  const jamb = (z) => [[DOOR.x0, floor, z], [DOOR.x1, floor, z], [DOOR.x1, DOOR.top, z], [DOOR.x0, DOOR.top, z]];
  hole(jamb(back), jamb(inBack), (x, y, z) => [CONCRETE, z > 1.7 ? 0.95 : 0.8]);
  quad([[DOOR.x0, -0.5, back], [DOOR.x1, -0.5, back], [DOOR.x1, floor, back], [DOOR.x0, floor, back]], concrete); // práh
  const inside = lime(0.95);
  panel([inHw, inBack], [-inHw, inBack], floor, ceiling, inside, [inHw - DOOR.x1, inHw - DOOR.x0, floor - 1, DOOR.top]);
  panel([-inHw, inBack], [-inHw, wall], floor, ceiling, inside, [inBack - SLIT.in[1], inBack - SLIT.in[0], SLIT.in[2], SLIT.in[3]]);
  panel([-inHw, wall], [inHw, wall], floor, ceiling, inside);
  panel([inHw, wall], [inHw, inBack], floor, ceiling, inside, [SLIT.in[0] - wall, SLIT.in[1] - wall, SLIT.in[2], SLIT.in[3]]);
  const ground = (x, y, z) => [EARTH.clone().lerp(STAIN, 0.5), 1.9 + 0.5 * smooth(0, 1.6, z) * smooth(1.6, 0.4, Math.abs(x - 1.5))];
  const X = cuts(-inHw, inHw, []), Z = cuts(wall, inBack, []);
  for (let i = 0; i + 1 < X.length; i++) for (let k = 0; k + 1 < Z.length; k++) {
    quad([[X[i], floor, Z[k + 1]], [X[i + 1], floor, Z[k + 1]], [X[i + 1], floor, Z[k]], [X[i], floor, Z[k]]], ground);
    quad([[X[i], ceiling, Z[k]], [X[i + 1], ceiling, Z[k]], [X[i + 1], ceiling, Z[k + 1]], [X[i], ceiling, Z[k + 1]]], (x, y, z) => [CEIL, 1.5 + 0.4 * noise(x * 1.5, z * 1.5)]);
  }
  /** Kvádr bez spodku, [x0, x1, y0, y1, z0, z1]. */
  const box = ([x0, x1, y0, y1, za, zb], paint) => {
    quad([[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]], paint); quad([[x1, y0, zb], [x1, y0, za], [x1, y1, za], [x1, y1, zb]], paint);
    quad([[x1, y0, za], [x0, y0, za], [x0, y1, za], [x1, y1, za]], paint); quad([[x0, y0, za], [x0, y0, zb], [x0, y1, zb], [x0, y1, za]], paint);
    quad([[x0, y1, zb], [x1, y1, zb], [x1, y1, za], [x0, y1, za]], paint);
  };
  for (const s of [1, -1]) box([...[s * inHw, s * (inHw - 0.5)].sort((a, c) => a - c), floor, 0.85, -1.05, 0.15], lime(1)); // stolice pro kulomet
  // pancéřové dveře otevřené na zeď
  const rust = (x, y) => [RUST.clone().lerp(STAIN, noise(x * 3, y * 2.4) * 0.6), 1];
  box([DOOR.x1 + 0.06, DOOR.x1 + 1.3, 0.14, 2.3, back + 0.02, back + 0.12], rust);
  for (const y of [0.5, 1.9]) box([DOOR.x1 - 0.02, DOOR.x1 + 1.15, y, y + 0.12, back + 0.12, back + 0.16], (x, yy) => [rust(x, yy)[0], 0.75]);
  return m.geometry();
}

function collisions(b) {
  const solid = (x0, x1, z0, z1, top, more = {}) => { const p = toWorld(b, (x0 + x1) / 2, (z0 + z1) / 2); addSolid({ ...p, rot: b.rot, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, top: typeof top === 'number' ? b.y + top : top, ...more }); };
  solid(-ear, ear, front, wall, roof);
  solid(-hw, -inHw, wall, back, roof); solid(inHw, hw, wall, back, roof);
  solid(-inHw, DOOR.x0, inBack, back, roof); solid(DOOR.x1, inHw, inBack, back, roof);
  solid(DOOR.x0, DOOR.x1, inBack, back, roof, { bottom: b.y + DOOR.top, ceiling: true });
  solid(-inHw, inHw, wall, inBack, roof, { bottom: b.y + ceiling, ceiling: true });
  solid(-inHw, inHw, wall, inBack, floor); solid(DOOR.x0, DOOR.x1, inBack, back, floor);
  for (const s of [1, -1]) solid(Math.min(s * inHw, s * (inHw - 0.5)), Math.max(s * inHw, s * (inHw - 0.5)), -1.05, 0.15, 0.85);
  const mid = front - BANK.length / 2;
  solid(-BANK.hw, BANK.hw, front - BANK.length, front, (lx, lz) => b.y - 0.12 + bankHeight(lx, mid + lz));
}

export function createBunkers(scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lods = BUNKERS.map((b) => { collisions(b); return createLod(scene, build(b, true), build(b, false), mat, [new THREE.Matrix4().makeTranslation(b.x, b.y, b.z)], 75); });
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); } };
}

// Lehký objekt vz. 37, lidově řopík: omšelý beton s přihrnutou lesní půdou a polštářem mechu na střeše. Dovnitř se nechodí, na střechu se dá vyskočit ze severu.
import * as THREE from 'three';
import { BUNKERS, DOOR, SIZE, bunkerDist, drift, toWorld } from './bunkerplan.js';
import { Mesher, greener, mossy, northern } from './crags.js';
import { createLod } from './lod.js';
import { block } from './scree.js';
import { addSolid } from './solids.js';
import { heightAt, soilGeometry } from './terrain.js';
import { lerp, noise as noiseAt, rng, smooth } from './utils.js';
import { scatter } from './vegetation.js';

const CONCRETE = new THREE.Color(0x89887a), STAIN = new THREE.Color(0x38382b), PALE = new THREE.Color(0xb2b09c), ROCK = new THREE.Color(0x6d746c), BLACK = new THREE.Color(0x121311);
const LUSH = new THREE.Color(0x6e8040), DEEP = new THREE.Color(0x4f5c34), STRAW = new THREE.Color(0x94864e), NEEDLES = new THREE.Color(0x8a6a4c);
const { hw, back, front, wall, ear, roof } = SIZE;
const EAVE = roof - 0.45; // kde se stěna začíná oblit do střechy
/** Střílny v bocích: z–z a výšky, zvenku širší, vzadu tma. */
const SLIT = { depth: 0.5, out: [-0.95, 0.05, 1, 1.6], in: [-0.65, -0.25, 1.15, 1.45] };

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
  const noise = (x, z) => noiseAt(x + b.seed, z);
  const m = new Mesher(b.x, b.y, b.z), at = (x, y, z) => { const p = toWorld(b, x, z); return [p.x, b.y + y, p.z]; };
  const grow = northern(b, 0.95);
  const ground = (x, z) => { const p = at(x, 0, z); return heightAt(p[0], p[2]) - b.y; };
  /** Beton: světle šedý, pod okrajem tmavé svislé šmouhy, místy bílé výkvěty, u země vlhko. */
  const concrete = (x, y, z) => {
    const along = x * 0.9 + z * 1.1, below = EAVE - y, n = noise(along * 1.7 + 7, y * 0.35) * 0.6 + noise(along * 4.3, y * 0.6 + 9) * 0.4;
    const run = smooth(0.38, 0.7, n + 0.22 - below * 0.13) * (0.75 + 0.25 * noise(along * 3, y * 2)), wet = smooth(0.75, 0, y - ground(x, z) + noise(along, 3) * 0.5 - 0.1);
    const pale = smooth(0.68, 0.84, noise(along * 2.3 + 40, y * 1.5 + 2)) * 0.4;
    const c = CONCRETE.clone().multiplyScalar(0.85 + noise(along * 0.8, y * 0.8 + 20) * 0.3).lerp(PALE, pale).lerp(STAIN, Math.min(0.85, run * 0.55 + wet * 0.5));
    return greener([c, 1], Math.min(1, Math.max(grow(at(x, y, z)) * 0.8, wet * 0.8 * noise(along * 1.6, 8), smooth(0.5, 0.1, below) * smooth(0.35, 0.6, n) * 0.9)));
  };
  /** Mech na střeše: tlumený, na vršku proschlý a zapadaný jehličím, dolním okrajem přechází do vlhkého betonu. */
  const cushion = (x, y, z) => {
    const p = at(x, y, z), a = noise(p[0] * 1.3, p[2] * 1.3 + 6), d = noise(p[0] * 0.8 + 9, p[2] * 0.8), top = smooth(roof - 0.12, roof + 0.08, y);
    const c = DEEP.clone().lerp(LUSH, smooth(0.25, 0.75, a) * smooth(EAVE - 0.3, roof, y)).lerp(STRAW, smooth(0.45, 0.75, d) * top * 0.65).lerp(NEEDLES, smooth(0.5, 0.75, noise(p[0] * 1.1 + 30, p[2] * 1.1)) * top * 0.6);
    return [c.lerp(STAIN, smooth(EAVE + 0.1, EAVE - 0.3, y) * 0.45), 1];
  };
  const quad = (p, paint) => { const v = p.map((q) => at(...q)), c = p.map((q) => paint(...q)); m.tri(v[0], v[1], v[2], c[0], c[1], c[2]); m.tri(v[0], v[2], v[3], c[0], c[2], c[3]); };
  const size = detail ? 0.36 : 9;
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
    if (p[1] === back && q[1] === back && l > 2) hole = [DOOR.x0 - p[0], DOOR.x1 - p[0], -9, DOOR.top];
    else if (Math.abs(p[0]) === hw && p[0] === q[0] && l > 2) { const e = [SLIT.out[0], SLIT.out[1]].map((z) => Math.abs(z - p[1])).sort((a, c) => a - c); hole = [...e, SLIT.out[2], SLIT.out[3]]; }
    panel(p, q, -0.7, EAVE, concrete, hole);
  }
  const walls = m.pos.length / 3; // kam až v síti sahá beton, jen ten má otisky bednění
  // mechový polštář: přes hranu střechy nepravidelně přetéká, nahoře je vyklenutý
  const fine = ring.flatMap((p, i) => { const q = ring[(i + 1) % n], k = detail ? Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.55)) : 1; return Array.from({ length: k }, (_, j) => [p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]); });
  const count = fine.length, hem = fine.map(([x, z]) => EAVE - 0.02 - smooth(0.35, 0.8, noise(x * 0.8 + z * 0.9 + 50, 4)) * 0.3);
  const shelf = (d, y) => inset(ring, d).flatMap((p, i, all) => { const q = all[(i + 1) % n], r = ring[i], t = ring[(i + 1) % n], k = detail ? Math.max(1, Math.round(Math.hypot(t[0] - r[0], t[1] - r[1]) / 0.55)) : 1; return Array.from({ length: k }, (_, j) => [p[0] + (q[0] - p[0]) * j / k, y, p[1] + (q[1] - p[1]) * j / k]); });
  const wave = (v, a) => v.map(([x, y, z]) => [x, y + (noise(x * 1.4 + 3, z * 1.4) - 0.5) * a, z]);
  const layers = [shelf(-0.01, 0).map(([x, , z], i) => [x, hem[i], z]), shelf(-0.05, 0).map(([x, , z], i) => [x, hem[i] + 0.12, z]), wave(shelf(0.02, roof - 0.2), 0.16), shelf(0.34, roof - 0.01)];
  for (let k = 0; k < 3; k++) for (let i = 0; i < count; i++) { const j = (i + 1) % count; quad([layers[k][i], layers[k][j], layers[k + 1][j], layers[k + 1][i]], cushion); }
  const edge = (x, z) => Math.max(Math.min(hw - Math.abs(x), back - z, z - front), Math.min(ear - Math.abs(x), wall - z, z - front)) - 0.28;
  const hump = ([x, z]) => roof - 0.01 + smooth(0, 1, edge(x, z)) * (0.06 + noise(x * 1.1 + 8, z * 1.1) * 0.2);
  const cap = layers[3].map(([x, , z]) => new THREE.Vector2(x, z));
  const fill = (a, c, d, depth) => {
    if (!depth) { const v = [a, c, d].map((p) => at(p[0], hump(p), p[1])), k = [a, c, d].map((p) => cushion(p[0], hump(p), p[1])); m.tri(...v, ...k); return; }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ac = mid(a, c), cd = mid(c, d), da = mid(d, a);
    fill(a, ac, da, depth - 1); fill(ac, c, cd, depth - 1); fill(da, cd, d, depth - 1); fill(ac, cd, da, depth - 1);
  };
  for (const t of THREE.ShapeUtils.triangulateShape(cap, [])) {
    let [a, c, d] = t.map((i) => cap[i].toArray());
    if ((c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]) > 0) [c, d] = [d, c]; // líc nahoru
    fill(a, c, d, detail ? 2 : 0);
  }
  // balvany kolem a drobnější kamení, které se z nich odlomilo
  const rand = rng(1938 + b.seed);
  for (const [x, z, bw, bd, h, turn, rise] of b.boulders) {
    const c = Math.cos(turn), s = Math.sin(turn), base = h + ground(x, z), on = (lx, lz, drop) => at(x + lx * c + lz * s, base + lx * rise - drop, z - lx * s + lz * c);
    m.boulder(on, bw, bd, h + 0.9, ROCK.clone().multiplyScalar(0.85 + rand() * 0.25), 1, rand, northern(toWorld(b, x, z), 1));
  }
  const rubble = [0, 1, 2].map(() => block([[-0.6, 0.9], [0.3, 1], [0.7, 0.7]], 5, 0xffffff, rand));
  /** Kámen v osách řopíku, y je výška pod ním. */
  const stone = (x, y, z, r, i, cover = 0.7) => {
    const p = at(x, y, z), g = rubble[i % 3].clone().scale(r, r, r).rotateY(rand() * 6).translate(p[0], y > 0 ? p[1] : heightAt(p[0], p[2]), p[2]);
    const q = g.attributes.position, k = g.attributes.color, v = (j) => [q.getX(j), q.getY(j), q.getZ(j)], color = ROCK.clone().multiplyScalar(0.8 + rand() * 0.3);
    for (let j = 0; j < q.count; j += 3) m.tri(v(j), v(j + 1), v(j + 2), ...[j, j + 1, j + 2].map((o) => [g.attributes.normal.getY(j) > 0.5 ? mossy(color, v(o), cover)[0] : color, k.getX(o)]));
  };
  for (let i = 0; i < 8; i++) { const [x, z, bw, bd] = b.boulders[i % b.boulders.length], a = rand() * 6.28, d = 1.1 + rand() * 0.5; stone(x + Math.cos(a) * bw * d, 0, z + Math.sin(a) * bd * d, 0.14 + rand() ** 2 * 0.3, i); }

  const hole = (o, q, paint) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([o[i], o[j], q[j], q[i]], paint); } };
  const slit = (s) => { // s: strana 1 nebo -1, rohy zvenku zleva dole
    const rect = (x, [za, zb, y0, y1]) => (s > 0 ? [[x, y0, zb], [x, y0, za], [x, y1, za], [x, y1, zb]] : [[-x, y0, za], [-x, y0, zb], [-x, y1, zb], [-x, y1, za]]);
    return [rect(hw, SLIT.out), rect(hw - SLIT.depth, SLIT.in)];
  };
  const dark = () => [BLACK, 1];
  const finish = () => { const g = m.geometry(), n = g.attributes.position.count; g.setAttribute('aWall', new THREE.Float32BufferAttribute(Float32Array.from({ length: n }, (_, i) => (i < walls ? 1 : 0)), 1)); return g; };
  if (!detail) { // zdálky stačí tmavé otvory
    for (const s of [1, -1]) quad(slit(s)[0].map(([x, y, z]) => [x - s * 0.1, y, z]), dark);
    quad([[DOOR.x0, -0.3, back - 0.1], [DOOR.x1, -0.3, back - 0.1], [DOOR.x1, DOOR.top, back - 0.1], [DOOR.x0, DOOR.top, back - 0.1]], dark);
    return finish();
  }
  for (const s of [1, -1]) { const [o, q] = slit(s); hole(o, q, (x, y, z) => [CONCRETE, Math.abs(x) > hw - 0.1 ? 0.8 : 0.3]); quad(q, dark); }
  // vchod: ostění, hned za ním stěna a úzká chodbička, která mizí doleva do tmy
  const inner = back - 0.45, end = back - 1.05, left = -0.9, shade = (x, y, z) => [CONCRETE, 0.06 + (0.42 + 0.4 * smooth(end, back, z)) * smooth(left + 0.3, DOOR.x0 + 0.5, x) * smooth(-0.6, 1.3, y)];
  const jamb = (z) => [[DOOR.x0, 0, z], [DOOR.x1, 0, z], [DOOR.x1, DOOR.top, z], [DOOR.x0, DOOR.top, z]];
  hole(jamb(back), jamb(inner), shade);
  panel([left, end], [DOOR.x1, end], 0, DOOR.top, shade);
  panel([DOOR.x1, end], [DOOR.x1, inner], 0, DOOR.top, shade);
  panel([left, inner], [left, end], 0, DOOR.top, dark);
  quad([[left, 0.02, inner], [DOOR.x1, 0.02, inner], [DOOR.x1, 0.02, end], [left, 0.02, end]], shade);
  quad([[left, DOOR.top, end], [DOOR.x1, DOOR.top, end], [DOOR.x1, DOOR.top, inner], [left, DOOR.top, inner]], dark);
  return finish();
}

/** Přísyp u paty zdí: pás kolem půdorysu, vnějším okrajem zajede pod terén. */
function footing(b) {
  const ring = outline(3), pos = [], rows = [-0.06, 0.12, 0.35, 0.7, 1.3].map((d) => inset(ring, -d).flatMap((p, i, all) => {
    const q = all[(i + 1) % all.length], r = ring[i], t = ring[(i + 1) % ring.length], k = Math.max(1, Math.round(Math.hypot(t[0] - r[0], t[1] - r[1]) / 0.35));
    return Array.from({ length: k }, (_, j) => { const x = lerp(p[0], q[0], j / k), z = lerp(p[1], q[1], j / k), w = toWorld(b, x, z); return [w.x, heightAt(w.x, w.z) + drift(b, x, z) * 1.15 - 0.05, w.z]; });
  }));
  for (let k = 0; k + 1 < rows.length; k++) rows[k].forEach((p, i) => { const j = (i + 1) % rows[k].length, [a, c, d] = [rows[k][j], rows[k + 1][j], rows[k + 1][i]]; pos.push(...d, ...c, ...a, ...d, ...a, ...p); });
  return soilGeometry(pos);
}

/** Beton: vodorovné otisky prken z bednění a jemné zrno, v dálce se ztratí. */
function concreteMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.DoubleSide }); // zdi jsou jednostranné, jinak jimi prosvítá slunce
  mat.customProgramCacheKey = () => 'ropik';
  mat.onBeforeCompile = (s) => {
    s.vertexShader = ('attribute float aWall; varying float vWall; varying vec3 vP, vN;\n' + s.vertexShader).replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall; vP = position; vN = normal;');
    s.fragmentShader = `varying float vWall; varying vec3 vP, vN;
      float ch(vec2 p) { p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
      float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float near = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition));
      if (near > 0.0) {
        vec2 q = abs(vN.y) > 0.6 ? vP.xz : vec2(abs(vN.x) > abs(vN.z) ? vP.z : vP.x, vP.y);
        float grain = cn(q*vec2(9.0, 14.0))*0.6 + cn(q*38.0)*0.4, board = q.y/0.23 + cn(q*vec2(0.9, 0.3))*0.12, edge = abs(fract(board) - 0.5);
        float planks = 0.95 + 0.1*ch(vec2(floor(board), 3.0)) - 0.16*smoothstep(0.44, 0.49, edge)*cn(q*vec2(2.3, 1.0) + 9.0) - 0.22*smoothstep(0.8, 0.95, cn(q*23.0 + 5.0))*smoothstep(0.4, 0.7, cn(q*1.7 + 2.0));
        diffuseColor.rgb *= mix(1.0, (0.78 + 0.44*grain)*mix(1.0, planks, vWall), near);
      }`);
  };
  return mat;
}

function collisions(b) {
  const solid = (x0, x1, z0, z1, top, more = {}) => { const p = toWorld(b, (x0 + x1) / 2, (z0 + z1) / 2); addSolid({ ...p, rot: b.rot, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, top: typeof top === 'number' ? b.y + top : top, ...more }); };
  solid(-ear, ear, front, wall, roof); solid(-hw, hw, wall, back, roof);
  for (const [x, z, bw, bd, h, turn, rise] of b.boulders) { const p = toWorld(b, x, z), y = heightAt(p.x, p.z) + h; addSolid({ ...p, rot: b.rot + turn, hw: bw * 0.95, hd: bd * 0.95, top: (lx) => y + lx * rise }); }
}

/** Trs suché trávy a rozházené jehličí: [podrobný tvar, tvar do dálky]. */
function litterModels() {
  const tuft = (blades, wide) => {
    const m = new Mesher(0, 0, 0), rand = rng(77);
    for (let i = 0; i < blades; i++) {
      const a = i / blades * 6.28 + rand(), r = 0.05 + rand() * 0.1, h = 0.45 + rand() * 0.55, lean = 0.12 + rand() * 0.3, s = Math.sin(a), c = Math.cos(a), tone = STRAW.clone().multiplyScalar(0.8 + rand() * 0.5);
      m.tri([s * r - c * wide, 0, c * r + s * wide], [s * r + c * wide, 0, c * r - s * wide], [s * (r + lean), h, c * (r + lean)], [tone, 0.55], [tone, 0.55], [tone, 1.1]);
    }
    return m.geometry();
  };
  const spray = (count, wide) => {
    const m = new Mesher(0, 0, 0), rand = rng(78);
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.28, r = Math.sqrt(rand()) * 0.8, l = 0.1 + rand() * 0.2, x = Math.sin(a * 3.7) * r, z = Math.cos(a * 3.7) * r, y = 0.02 + rand() * 0.05, s = Math.sin(a), c = Math.cos(a), tone = NEEDLES.clone().multiplyScalar(0.6 + rand() * 0.8);
      m.tri([x - c * wide, y, z + s * wide], [x + c * wide, y, z - s * wide], [x + s * l, y + 0.03, z + c * l], [tone, 1], [tone, 1], [tone, 1]);
    }
    return m.geometry();
  };
  return [[tuft(11, 0.012), tuft(5, 0.022)], [spray(46, 0.011), spray(16, 0.022)]];
}
/** Suchá tráva na střeše a u zdí, jehličí nafoukané ke zdem a v lese kolem. */
function placeLitter(b) {
  const rand = rng(1937 + b.seed), items = [], up = new THREE.Vector3(0, 1, 0);
  const put = (kind, x, y, z, sx, sy) => items.push([kind, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, rand() * 6.28), new THREE.Vector3(sx, sy, sx))]);
  for (let i = 0; i < 400 && items.length < 95; i++) {
    const x = (rand() - 0.5) * 2 * ear, z = lerp(front, back, rand()), e = Math.max(Math.min(hw - Math.abs(x), back - z, z - front), Math.min(ear - Math.abs(x), wall - z, z - front)), p = toWorld(b, x, z);
    if (e < 0.3 || noiseAt(x * 0.8 + 4 + b.seed, z * 0.8) < 0.38) continue;
    put(0, p.x, b.y + roof, p.z, 0.8 + rand() * 0.5, 0.7 + rand() * 0.6);
  }
  for (let i = 0; i < 900; i++) {
    const x = (rand() - 0.5) * 30, z = (rand() - 0.5) * 30, p = toWorld(b, x, z), d = bunkerDist(p.x, p.z), kind = rand() < 0.65 ? 1 : 0;
    if (d < 0.08 || rand() > 0.1 + 0.9 * Math.exp(-d / 1.1) || (z > back - 0.2 && Math.abs(x - 1.4) < 1.3 && z < 8)) continue;
    const s = 0.35 + rand() * 0.75;
    if (kind) put(1, p.x, heightAt(p.x, p.z) + drift(b, x, z), p.z, 0.6 + s, 1); else put(0, p.x, heightAt(p.x, p.z) + drift(b, x, z) - 0.02, p.z, 0.7 + rand() * 0.5, 0.45 + rand() * 0.6);
  }
  return items;
}

/** soil: materiál terénu pro přísyp u zdí. */
export function createBunkers(scene, uTime, soil) {
  const mat = concreteMaterial();
  const lods = BUNKERS.map((b) => { collisions(b); return createLod(scene, build(b, true), build(b, false), mat, [new THREE.Matrix4().makeTranslation(b.x, b.y, b.z)], 75); });
  const soils = BUNKERS.map((b) => { const mesh = new THREE.Mesh(footing(b), soil); mesh.geometry.computeVertexNormals(); mesh.receiveShadow = true; scene.add(mesh); return mesh; });
  const litter = scatter(scene, litterModels(), BUNKERS.flatMap(placeLitter), uTime, { swap: 24, fade: [60, 85], sway: true });
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); soils.forEach((m, i) => { m.visible = Math.hypot(camera.position.x - BUNKERS[i].x, camera.position.z - BUNKERS[i].z) < 75; }); litter.update(camera); } };
}

// Včela na jednokolce. Díly se stejným materiálem se v každém kloubu slučují do jednoho vykreslení.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, legIK } from './utils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const tube = (pts, r, n = 12, side = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, side);
const ball = new THREE.SphereGeometry(1, 16, 12);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/** Zjemní řadu průřezů hladkou křivkou. */
function refine(rows, n) {
  const src = rows[0][0] > rows[rows.length - 1][0] ? [...rows].reverse() : rows, out = [];
  for (let i = 0; i < src.length - 1; i++) for (let j = 0; j < n; j++) {
    const t = j / n, [a, b, c, d] = [src[Math.max(0, i - 1)], src[i], src[i + 1], src[Math.min(src.length - 1, i + 2)]];
    out.push(b.map((v, k) => k ? v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))) : lerp(v, c[k], t)));
  }
  out.push(src[src.length - 1]);
  return out;
}
const geometry = (pos, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
};
/** Plné těleso z eliptických průřezů [y, rx, rz, posun z]. */
function loft(rows, seg = 18, n = 3) {
  const rs = refine(rows, n), pos = [], idx = [];
  for (const [y, rx, rz, z] of rs) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2; pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz + z); }
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const lo = pos.length / 3, last = (rs.length - 1) * seg;
  pos.push(0, rs[0][0], rs[0][3], 0, rs[rs.length - 1][0], rs[rs.length - 1][3]);
  for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; idx.push(lo, k, j, lo + 1, last + j, last + k); }
  return geometry(pos, idx);
}
/** Zahnutý plát s tloušťkou z průřezů [y, rx, rz, posun z, poloviční úhel, střed]; úhel 0 míří dopředu. */
const onPlate = ([y, rx, rz, z, w, c], u, t = 0) => { const a = c + u * w; return [Math.sin(a) * (rx - t), y, Math.cos(a) * (rz - t) + z]; };
function plate(rows, t = 0.014, seg = 12, n = 3) {
  const rs = refine(rows, n), pos = [], idx = [], W = seg + 1, N = rs.length * W, loop = [];
  for (const d of [0, t]) for (const r of rs) for (let j = 0; j <= seg; j++) pos.push(...onPlate(r, j / seg * 2 - 1, d));
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * W + j; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
    idx.push(N + a, N + a + W, N + a + 1, N + a + 1, N + a + W, N + a + W + 1);
  }
  for (let j = 0; j < seg; j++) loop.push(j);
  for (let i = 0; i < rs.length - 1; i++) loop.push(i * W + seg);
  for (let j = seg; j > 0; j--) loop.push((rs.length - 1) * W + j);
  for (let i = rs.length - 1; i > 0; i--) loop.push(i * W);
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], b = pos.length / 3;
    for (const v of [p, q, N + p, N + q]) pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  });
  return geometry(pos, idx);
}
/** Svítící lem podél jednoho průřezu plátu. */
const rim = (row, r = 0.006, n = 14) => tube(Array.from({ length: 9 }, (_, i) => onPlate(row, i / 4 - 1)), r, n, 5);
/** Prstenec kolem osy kola; profil je [poloměr, x]. */
const ring = (profile, seg, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), seg, from, len).rotateZ(Math.PI / 2);

function createParts() {
  const groups = new Map();
  return {
    add(group, look, geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
      const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(...s));
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.deleteAttribute('uv'); g.applyMatrix4(m);
      if (m.determinant() < 0) for (const { array: a } of Object.values(g.attributes)) for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]];
      const mat = look.mat ?? look;
      if (look.mat) g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => look.color.toArray()).flat(), 3));
      if (!groups.has(group)) groups.set(group, new Map());
      const mats = groups.get(group);
      if (!mats.has(mat)) mats.set(mat, []);
      mats.get(mat).push(g);
    },
    finish() {
      for (const [group, mats] of groups) for (const [mat, list] of mats) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.transparent; group.add(m); }
    },
  };
}

/** Plášť jako včelí křídlo: vykrojený okraj a plástvové žilky jsou v textuře, síť proto zůstává jednoduchá. */
function capeMaterial() {
  const W = 256, H = 256, color = new Uint8Array(W * H * 4), light = new Uint8Array(W * H * 4);
  const tips = [[0, 0.56], [0.3, 0.84], [0.66, 1], [1, 0.76]];
  const limit = (u) => { const i = u < 0.3 ? 0 : u < 0.66 ? 1 : 2, [a, p] = tips[i], [b, q] = tips[i + 1], t = (u - a) / (b - a); return lerp(p, q, t) - Math.sin(t * Math.PI) * (i ? 0.1 : 0.05); };
  const cell = 0.115, hx = cell * Math.sqrt(3), near = (x, y) => { const dx = x - Math.round(x / hx) * hx, dy = y - Math.round(y / (cell * 3)) * cell * 3; return [Math.abs(dx), Math.abs(dy)]; };
  const toEdge = ([x, y]) => hx / 2 - Math.max(x, x * 0.5 + y * 0.8660254);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = Math.abs(i / (W - 1) * 2 - 1), v = 1 - j / (H - 1), half = 0.17 + v * 0.36, k = (j * W + i) * 4;
    const slope = (limit(Math.min(1, u + 0.01)) - limit(Math.max(0, u - 0.01))) / 0.02 / half;
    const rim = Math.min((limit(u) - v) * 0.98 / Math.hypot(1, slope), (1 - u) * half);
    const x = u * half + Math.sin(v * 9) * 0.02, y = v + Math.sin(u * 7) * 0.02;
    const hex = Math.max(toEdge(near(x, y)), toEdge(near(x + hx / 2, y + cell * 1.5)));
    const line = Math.max(clamp((0.018 - rim) / 0.005), clamp((0.0085 - hex) / 0.004) * clamp((v - 0.3) / 0.25));
    const c = [lerp(226, 255, line), lerp(142, 190, line), lerp(32, 60, line), rim < 0 ? 0 : lerp(lerp(225, 135, clamp(v * 1.3)), 255, line)];
    for (let n = 0; n < 4; n++) { color[k + n] = c[n]; light[k + n] = n === 3 ? 255 : 30 + 225 * line; }
  }
  const texture = (data) => { const t = new THREE.DataTexture(data, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return std(0xffffff, 0, 0.55, { map: texture(color), emissiveMap: texture(light), emissive: 0xff9a10, emissiveIntensity: 0.75, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide });
}

/** Zdvih odpružení v metrech: v klidu je rám o tolik výš nad kolem. */
const SUSPENSION = 0.06;

export function createBee() {
  // Barvy nesou vrcholy, takže látka i zbroj potřebují v kloubu jen po jednom vykreslení.
  const matte = std(0xffffff, 0.05, 0.8, { vertexColors: true }), glossy = std(0xffffff, 0.25, 0.35, { vertexColors: true });
  const paint = (mat, color) => ({ mat, color: new THREE.Color(color) });
  const suit = paint(matte, 0x17171a), cloth = paint(matte, 0x222226), scarf = paint(matte, 0xd98f14), hair = paint(matte, 0x2a1c14), canvas = paint(matte, 0xd9d0bf);
  const cream = paint(glossy, 0xeee7da), gold = paint(glossy, 0xf0a010), dark = paint(glossy, 0x303035), black = paint(glossy, 0x151518);
  const visor = std(0x08080a, 0.7, 0.1);
  const glow = std(0xffb516, 0.1, 0.4, { emissive: 0xff9a00, emissiveIntensity: 1.3 });
  const membrane = std(0xffd27a, 0.1, 0.22, { transparent: true, opacity: 0.6, side: THREE.DoubleSide, emissive: 0xd07a08, emissiveIntensity: 0.5, depthWrite: false });
  const { add, finish } = createParts(), PI = Math.PI;
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const none = undefined;

  const root = new THREE.Group(), lean = group(root), hips = group(lean), torso = group(hips), head = group(torso, 0, 0.66);

  // --- pánev, opasek a kapsy ---
  add(hips, suit, loft([[-0.13, 0.07, 0.07, 0], [-0.06, 0.158, 0.118, -0.006], [0.03, 0.143, 0.108, 0], [0.12, 0.102, 0.08, 0]]));
  add(hips, black, plate([[0.035, 0.153, 0.119, 0, PI, 0], [0.083, 0.132, 0.106, 0, PI, 0]], 0.014, 28, 1));
  add(hips, glow, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 6), [0, 0.06, 0.115], [PI / 2, PI / 6, 0]);
  const pouch = (look, flap, a, y, w, h) => {
    const x = Math.sin(a) * 0.172, z = Math.cos(a) * 0.138;
    add(hips, look, box(w, h, 0.05), [x, y, z], [0, a, 0]); add(hips, flap, box(w + 0.008, h * 0.42, 0.058), [x, y + h * 0.32, z], [0, a, 0]);
    add(hips, gold, box(0.014, 0.022, 0.064), [x, y + h * 0.1, z], [0, a, 0]);
  };
  pouch(canvas, cream, -1.5, -0.01, 0.12, 0.13); pouch(black, dark, -0.8, 0.04, 0.066, 0.085); pouch(black, dark, 0.85, 0.04, 0.066, 0.085); pouch(black, dark, 1.55, 0.035, 0.08, 0.095);

  // --- vepředu rozstřižená sukně ---
  const skirt = group(hips);
  const flare = (y, out, w, c = PI) => [y, 0.146 + out, 0.112 + out, 0, w, c];
  const cut = [flare(-0.3, 0.135, 2.3), flare(-0.17, 0.082, 2.42), flare(-0.05, 0.034, 2.55), flare(0.045, 0, 2.7)];
  add(skirt, cloth, plate(cut, 0.008, 36)); add(skirt, glow, rim(cut[0], 0.007, 40));
  for (const s of [-1, 1]) {
    add(skirt, glow, tube(cut.map((row) => onPlate(row, s)), 0.006, 14, 5));
    const panel = [flare(-0.255, 0.127, 0.2, s * 1.75), flare(-0.15, 0.084, 0.34, s * 1.75), flare(0.02, 0.018, 0.36, s * 1.75)];
    add(skirt, cream, plate(panel, 0.008, 10));
  }

  // --- trup: úzký pas a tvarovaný kyrys ---
  add(torso, suit, loft([[0.02, 0.104, 0.082, 0], [0.12, 0.092, 0.074, 0], [0.26, 0.124, 0.09, 0], [0.4, 0.148, 0.098, 0], [0.51, 0.115, 0.075, 0], [0.58, 0.052, 0.054, 0], [0.72, 0.047, 0.05, 0.01]]));
  const chest = [[0.215, 0.118, 0.1, 0.004, 0.6, 0], [0.285, 0.144, 0.122, 0.008, 1.15, 0], [0.375, 0.164, 0.148, 0.01, 1.3, 0], [0.46, 0.156, 0.118, 0.01, 1.2, 0], [0.54, 0.115, 0.08, 0.01, 0.85, 0]];
  add(torso, dark, plate(chest, 0.014, 22)); add(torso, glow, rim(chest[1], 0.005, 20));
  add(torso, black, plate([[0.05, 0.108, 0.092, 0, 0.5, 0], [0.13, 0.1, 0.086, 0, 0.55, 0], [0.225, 0.12, 0.102, 0, 0.4, 0]], 0.01, 10));
  add(torso, glow, tube([[0, 0.235, 0.115], [0, 0.3, 0.139], [0, 0.375, 0.162], [0, 0.44, 0.141]], 0.0045, 12, 5));
  for (const s of [-1, 1]) {
    add(torso, cream, plate([[0.05, 0.111, 0.09, 0, 0.32, s * 1.25], [0.13, 0.102, 0.084, 0, 0.42, s * 1.25], [0.25, 0.135, 0.1, 0, 0.3, s * 1.35]], 0.01, 8));
  }
  for (let i = 0; i < 4; i++) { // zádové pláty, vidět jsou při jízdě pod zvednutým pláštěm
    const y = 0.09 + i * 0.085, r = 0.106 + i * 0.016;
    add(torso, dark, plate([[y, r + 0.012, 0.094 + i * 0.006, 0, 0.7, PI], [y + 0.1, r + 0.007, 0.09 + i * 0.005, 0, 0.7, PI]], 0.012, 12, 1));
  }

  // --- šátek ---
  for (const [y, r, thick, tilt] of [[0.548, 0.098, 0.036, 0.2], [0.59, 0.083, 0.034, -0.08], [0.622, 0.07, 0.026, 0.14]]) add(torso, scarf, new THREE.TorusGeometry(r, thick, 8, 24), [0, y, 0.008], [PI / 2 + tilt, 0, tilt * 0.6], [1, 0.92, 0.9]);
  add(torso, scarf, plate([[0.42, 0.13, 0.158, 0.012, 0.05, 0.15], [0.49, 0.13, 0.148, 0.012, 0.42, 0.05], [0.56, 0.11, 0.122, 0.012, 0.95, 0]], 0.014, 12));

  // --- hlava ---
  add(head, black, loft([[-0.06, 0.028, 0.034, 0.065], [-0.035, 0.058, 0.07, 0.046], [0.03, 0.1, 0.115, 0.012], [0.11, 0.123, 0.138, -0.004], [0.19, 0.107, 0.122, -0.01], [0.24, 0.06, 0.07, -0.012], [0.258, 0.012, 0.014, -0.012]], 24, 4));
  add(head, visor, plate([[-0.03, 0.066, 0.085, 0.04, 0.35, 0], [0.03, 0.107, 0.125, 0.014, 0.75, 0], [0.1, 0.129, 0.146, 0, 0.95, 0], [0.165, 0.121, 0.136, -0.006, 0.85, 0]], 0.012, 20));
  // bílý pruh přes čelo a zlatá linka na temeni
  add(head, cream, plate([[0.158, 0.127, 0.142, -0.006, 1.5, 0], [0.198, 0.111, 0.126, -0.01, 1.5, 0]], 0.012, 26, 2));
  add(head, gold, tube([[0, 0.205, 0.107], [0, 0.254, 0.03], [0, 0.257, -0.05], [0, 0.2, -0.128], [0, 0.12, -0.146]], 0.009, 20, 6));
  add(head, dark, plate([[-0.01, 0.095, 0.112, 0, 0.9, PI], [0.08, 0.125, 0.143, -0.002, 1.0, PI], [0.13, 0.127, 0.145, -0.004, 0.7, PI]], 0.012, 14));
  const antennae = [];
  for (const s of [-1, 1]) {
    const m = [s, 1, 1];
    // usměvavé oko kopíruje zakřivení hledí
    add(head, glow, tube([[0.028, 0.08, 0.144], [0.038, 0.097, 0.143], [0.053, 0.103, 0.136], [0.068, 0.097, 0.128], [0.078, 0.08, 0.116]], 0.0055, 16, 6), none, none, m);
    // sluchátko se svítícím kruhem
    add(head, dark, new THREE.CylinderGeometry(0.056, 0.06, 0.04, 20), [s * 0.127, 0.085, -0.012], [0, 0, PI / 2]);
    add(head, glow, new THREE.TorusGeometry(0.041, 0.008, 8, 26), [s * 0.149, 0.085, -0.012], [0, PI / 2, 0]);
    add(head, black, ball, [s * 0.147, 0.085, -0.012], none, [0.01, 0.026, 0.026]);
    // dvě malá křidélka
    for (const k of [0, 1]) {
      const L = k ? 0.13 : 0.19, w = k ? 0.05 : 0.066, pts = [[0, 0], [L * 0.45, w * 0.5], [L * 0.88, w * 0.42], [L, 0], [L * 0.75, -w * 0.4], [L * 0.35, -w * 0.28]];
      const at = [s * 0.142, 0.118 - k * 0.022, -0.04], turn = [0, PI / 2 - s * 0.32, k ? 0.2 : 0.62];
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0)), true);
      add(head, membrane, new THREE.ShapeGeometry(new THREE.Shape(curve.getPoints(28).map((p) => new THREE.Vector2(p.x, p.y)))), at, turn);
      add(head, gold, new THREE.TubeGeometry(curve, 28, 0.0038, 5, true), at, turn);
      add(head, gold, tube([[0, 0, 0], [L * 0.5, w * 0.12, 0], [L * 0.94, 0, 0]], 0.0025, 8, 4), at, turn);
    }
    const a = group(head, s * 0.058, 0.215, 0.045); antennae.push(a);
    add(a, dark, ball, none, none, [0.018, 0.015, 0.018]);
    add(a, black, tube([[0, 0, 0], [0.025, 0.12, 0.012], [0.08, 0.22, -0.02], [0.155, 0.262, -0.09]], 0.0095, 18), none, none, m);
    add(a, glow, tube([[0.15, 0.26, -0.085], [0.22, 0.262, -0.16], [0.285, 0.215, -0.235]], 0.0115, 14), none, none, m);
    add(a, glow, ball, [s * 0.285, 0.215, -0.235], none, [0.0115, 0.0115, 0.0115]);
  }

  // --- cop se zlatými pruhy ---
  const braid = group(head, 0, 0.05, -0.135), braidEnd = group(braid, 0, -0.2);
  for (let i = 0; i < 8; i++) {
    const g = i < 4 ? braid : braidEnd, y = -(i % 4) * 0.05 - 0.02, r = 0.039 - Math.max(0, i - 2) * 0.0035;
    for (const s of [-1, 1]) add(g, hair, ball, [s * r * 0.42, y - (s > 0 ? 0.012 : 0), 0], [0, 0, s * 0.55], [r * 0.72, 0.034, r * 0.85]);
    if (i % 2) add(g, gold, new THREE.TorusGeometry(r * 0.9, 0.008, 6, 16), [0, y - 0.03, 0], [PI / 2, 0, 0]);
  }
  add(braidEnd, hair, new THREE.ConeGeometry(0.021, 0.085, 8), [0, -0.245, 0], [PI, 0, 0]);
  add(braidEnd, glow, new THREE.TorusGeometry(0.02, 0.008, 6, 14), [0, -0.205, 0], [PI / 2, 0, 0]);

  // --- plášť ---
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 18, 16).translate(0, -0.5, 0), capeMaterial()), capeRest = cape.geometry.attributes.position.clone();
  cape.position.set(0, 0.525, -0.13); cape.castShadow = true; cape.frustumCulled = false; torso.add(cape);

  // --- ruce ---
  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * 0.186, 0.47), el = group(sh, 0, -0.27), m = [s, 1, 1];
    add(sh, suit, loft([[-0.28, 0.034, 0.036, 0], [-0.16, 0.042, 0.045, 0], [-0.04, 0.047, 0.05, 0], [0.035, 0.026, 0.026, 0]], 12));
    add(sh, cream, plate([[-0.225, 0.046, 0.049, 0, 0.8, PI / 2], [-0.15, 0.054, 0.057, 0, 1.25, PI / 2], [-0.05, 0.056, 0.059, 0, 1.2, PI / 2]], 0.01, 10), none, none, m);
    const guard = [[-0.075, 0.09, 0.092, 0, 1.2, PI / 2], [-0.01, 0.084, 0.087, 0, 1.35, PI / 2], [0.05, 0.056, 0.06, 0, 1.45, PI / 2], [0.076, 0.016, 0.018, 0, 1.45, PI / 2]];
    add(sh, dark, plate(guard, 0.012, 14), none, none, m); add(sh, glow, rim(guard[0], 0.0055), none, none, m);
    add(el, suit, loft([[-0.25, 0.026, 0.028, 0], [-0.1, 0.038, 0.04, 0], [0.02, 0.035, 0.037, 0]], 12));
    add(el, dark, ball, [0, 0, -0.024], none, [0.032, 0.04, 0.022]);
    add(el, dark, plate([[-0.235, 0.04, 0.042, 0, 1.9, 2.2], [-0.13, 0.051, 0.053, 0, 1.7, 2.2], [-0.06, 0.053, 0.055, 0, 1.1, 2.2]], 0.009), none, none, m);
    add(el, cream, plate([[-0.14, 0.057, 0.059, 0, 0.12, 2.1], [-0.09, 0.059, 0.061, 0, 0.7, 2.1], [-0.03, 0.055, 0.057, 0, 0.95, 2.1]], 0.009, 8), none, none, m);
    add(el, glow, rim([-0.235, 0.042, 0.044, 0, 1.9, 2.2], 0.004), none, none, m);
    add(el, black, loft([[-0.335, 0.016, 0.03, 0.004], [-0.295, 0.022, 0.037, 0.002], [-0.245, 0.023, 0.027, 0]], 10));
    for (let f = 0; f < 4; f++) add(el, suit, tube([[0, -0.32, -0.023 + f * 0.017], [-0.004, -0.36, -0.024 + f * 0.019], [-0.022, -0.385 + Math.abs(f - 1.5) * 0.006, -0.022 + f * 0.018]], 0.0085, 5), none, none, m);
    add(el, suit, tube([[-0.005, -0.27, 0.028], [-0.012, -0.302, 0.048], [-0.02, -0.335, 0.047]], 0.0095, 5), none, none, m);
    return { s, sh, el };
  });

  // --- nohy ---
  const A = 0.45, SHIN = 0.45;
  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * 0.092, -0.03), knee = group(hip, 0, -A), foot = group(knee, 0, -SHIN), m = [s, 1, 1];
    add(hip, suit, loft([[-0.46, 0.046, 0.048, 0], [-0.3, 0.06, 0.064, 0], [-0.1, 0.078, 0.084, 0], [0.03, 0.06, 0.07, 0]], 14));
    // kraťasy se zlatým lemem
    const hem = [-0.255, 0.083, 0.088, 0, PI, 0];
    add(hip, cloth, plate([hem, [-0.12, 0.087, 0.094, 0, PI, 0], [0, 0.077, 0.085, 0, PI, 0]], 0.008, 20)); add(hip, gold, rim(hem, 0.006, 24));
    add(knee, suit, loft([[-0.43, 0.034, 0.038, 0], [-0.27, 0.045, 0.05, -0.004], [-0.13, 0.055, 0.063, -0.012], [0, 0.048, 0.05, 0]], 14));
    add(knee, dark, plate([[-0.085, 0.046, 0.062, 0.008, 0.35, 0], [-0.02, 0.061, 0.072, 0.008, 1.15, 0], [0.03, 0.061, 0.072, 0.008, 1.15, 0], [0.08, 0.046, 0.058, 0.008, 0.6, 0]], 0.012, 12));
    add(knee, gold, plate([[-0.035, 0.066, 0.079, 0.008, 0.12, 0], [0.03, 0.067, 0.079, 0.008, 0.3, 0]], 0.01, 6));
    add(knee, cream, plate([[-0.36, 0.047, 0.052, 0, 1.0, 0], [-0.24, 0.057, 0.063, 0, 1.3, 0], [-0.1, 0.064, 0.07, 0, 0.9, 0]], 0.011));
    add(knee, dark, plate([[-0.34, 0.046, 0.052, -0.002, 0.9, PI], [-0.22, 0.056, 0.066, -0.006, 1.05, PI], [-0.09, 0.062, 0.076, -0.01, 0.7, PI]], 0.01, 10));
    // kotníkové tenisky se silnou bílou podrážkou
    add(foot, dark, loft([[-0.06, 0.05, 0.055, 0], [0.02, 0.05, 0.054, -0.002], [0.075, 0.053, 0.058, -0.004]], 14)); add(foot, cream, rim([0.075, 0.053, 0.058, -0.004, PI, 0], 0.009, 20));
    add(foot, dark, loft([[-0.065, 0.02, 0.02, 0], [-0.04, 0.05, 0.05, 0], [0.06, 0.054, 0.046, 0.004], [0.13, 0.052, 0.032, 0.012], [0.18, 0.03, 0.02, 0.016]], 14), [0, -0.045, 0], [PI / 2, 0, 0]);
    add(foot, cream, loft([[-0.085, 0.036, 0.013, 0], [-0.05, 0.058, 0.017, 0], [0.06, 0.06, 0.017, 0], [0.16, 0.057, 0.017, 0], [0.205, 0.034, 0.014, 0]], 14), [0, -0.077, 0], [PI / 2, 0, 0]);
    add(foot, cream, ball, [0, -0.052, 0.155], none, [0.05, 0.022, 0.042]);
    for (let i = 0; i < 4; i++) add(foot, cream, box(0.05, 0.007, 0.009), [0, 0.022 - i * 0.012, 0.055 + i * 0.022], [0.5, 0, 0]);
    add(foot, gold, box(0.112, 0.012, 0.06), [0, -0.035, 0.03], [0.5, 0, 0]);
    return { s, hip, knee, foot };
  });

  // --- jednokolka: hladký disk s jedním svítícím obloukem ---
  const uni = group(lean, 0, 0.3), spin = group(uni), frame = group(uni, 0, SUSPENSION); frame.name = 'ram';
  add(spin, suit, ring([[0.2, -0.055], [0.255, -0.066], [0.285, -0.05], [0.3, 0], [0.285, 0.05], [0.255, 0.066], [0.2, 0.055]], 44));
  for (let i = 0; i < 28; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / 28 * PI * 2; add(spin, black, box(0.045, 0.006, 0.014), [s * 0.026, Math.cos(a) * 0.296, Math.sin(a) * 0.296], [a, s * 0.5, 0]); }
  for (const s of [-1, 1]) {
    const x = [0, 0, PI / 2];
    add(spin, dark, new THREE.CylinderGeometry(0.215, 0.215, 0.012, 40), [s * 0.054, 0, 0], x);
    add(spin, black, new THREE.CylinderGeometry(0.155, 0.17, 0.014, 6), [s * 0.063, 0, 0], x);
    add(spin, gold, new THREE.CylinderGeometry(0.03, 0.03, 0.012, 6), [s * 0.072, 0, 0], x);
    add(spin, glow, new THREE.TorusGeometry(0.193, 0.0085, 6, 44, PI * 1.25), [s * 0.064, 0, 0], [0, PI / 2, 0]);
    add(frame, black, tube([[s * 0.085, -0.06, 0], [s * 0.1, 0.08, -0.03], [s * 0.088, 0.26, -0.03]], 0.018, 12, 8));
    add(frame, black, box(0.13, 0.022, 0.26), [s * 0.155, -0.062, 0.04]);
    add(frame, glow, box(0.004, 0.008, 0.2), [s * 0.221, -0.062, 0.04]);
    add(frame, suit, ball, [s * 0.084, 0.29, 0.01], none, [0.02, 0.075, 0.1]);
  }
  add(frame, dark, ring([[0.314, -0.082], [0.327, -0.082], [0.352, -0.058], [0.364, 0], [0.352, 0.058], [0.327, 0.082], [0.314, 0.082], [0.314, -0.082]], 28, PI / 2 - 1.15, 2.3));
  for (const s of [-1, 1]) add(frame, gold, ring([[0.345, -0.007], [0.352, 0], [0.345, 0.007]], 28, PI / 2 - 1.1, 2.2), [s * 0.066, 0, 0]);
  add(frame, black, loft([[0.3, 0.078, 0.17, 0], [0.38, 0.074, 0.15, 0], [0.43, 0.05, 0.11, 0], [0.445, 0.02, 0.06, 0]]));
  add(frame, std(0xfff2d0, 0, 0.3, { emissive: 0xfff0c0, emissiveIntensity: 3 }), ball, [0, 0.238, 0.277], [-0.7, 0, 0], [0.04, 0.02, 0.014]);
  add(frame, std(0xff3a20, 0, 0.4, { emissive: 0xff2008, emissiveIntensity: 2 }), ball, [0, 0.225, -0.288], [0.65, 0, 0], [0.045, 0.014, 0.012]);
  finish();

  const st = { air: 0, squash: 0, spin: 0, trail: 0, sway: 0, wave: 0, sus: 0, susSpeed: 0, legs: 0, slope: 0, grounded: true };
  return {
    root, head, hips, lean, id: 'vcela',
    update(s, dt) {
      const k = clamp(s.speed / 14);
      st.air = damp(st.air, s.grounded ? 0 : s.bouncing && !s.gliding ? 0.4 : 1, 12, dt);
      st.squash = damp(st.squash, s.grounded ? Math.max(s.charge, s.impact) : 0, 16, dt);
      const swing = Math.sin(s.time * 2.2) * 0.02;
      lean.rotation.z = damp(lean.rotation.z, -s.turn * 0.55, 7, dt);
      // Kolo se svahu dotýká bokem pláště, proto se střed o kousek zvedne. Jezdkyně se nakloní proti svahu.
      st.slope = damp(st.slope, s.grounded ? clamp(s.slope ?? 0, -1, 1) : 0, 8, dt);
      lean.position.y = 0.3 * (Math.hypot(1, st.slope) - 1);
      lean.rotation.x = damp(lean.rotation.x, 0.03 + k * 0.17 + clamp(st.slope, -0.5, 0.8) * 0.22, 5, dt);
      st.spin = (st.spin + s.speed * dt / 0.3) % (PI * 2); spin.rotation.x = st.spin;

      // Kolo zůstává na zemi, rám s jezdkyní se po dopadu zhoupne na tlumené pružině.
      if (s.grounded && !st.grounded) st.susSpeed -= Math.min(1.6, s.impact * 3.8);
      if (!s.grounded && st.grounded && s.vy > 3) st.susSpeed += 0.45;
      st.grounded = s.grounded;
      // Výskok: nohy se odrazí do natažení, na vrcholu skrčí kolena a před dopadem se zase natáhnou.
      const top = 1 - clamp(Math.abs(s.vy) / 7.5) ** 2;
      st.legs = damp(st.legs, s.grounded ? 0 : lerp(-0.03 - k * 0.08, 0.17, top), 15, dt);
      st.susSpeed += ((s.grounded ? 0 : 0.018) - st.sus) * 210 * dt; st.susSpeed *= Math.exp(-9 * dt);
      st.sus += st.susSpeed * dt;
      if (st.sus < -SUSPENSION) { st.sus = -SUSPENSION; st.susSpeed = 0; }
      frame.position.y = SUSPENSION + st.sus;

      const crouch = 0.05 + k * 0.1 + st.squash * 0.18 + st.legs - st.sus * 1.5, hh = 1.19 - crouch;
      hips.position.set(0, hh + frame.position.y, -0.03 - crouch * 0.25);
      for (const l of legs) { legIK(l, 0.02 + crouch * 0.25, hh - 0.375, A, SHIN); l.hip.rotation.z = l.s * 0.07; l.foot.rotation.x = -(l.hip.rotation.x + l.knee.rotation.x); }
      torso.rotation.x = 0.1 + k * 0.3 + st.squash * 0.3 + st.legs * 0.9;
      for (const a of arms) { a.sh.rotation.set(0.15 + k * 0.55 + swing * 3, 0, a.s * (0.2 + st.air * 0.85 + Math.abs(s.turn) * 0.4)); a.el.rotation.x = -0.35 - k * 0.2; }
      head.rotation.x = -torso.rotation.x * 0.8 - lean.rotation.x * 0.7; head.rotation.y = s.turn * 0.25;

      // Látka a cop dobíhají rychlost i pád, v zatáčce se vychýlí ven.
      st.trail = damp(st.trail, clamp(k * 0.95 + clamp(-s.vy * 0.05, -0.15, 0.4) * st.air, -0.1, 1.15), 5, dt);
      st.sway = damp(st.sway, s.turn, 4, dt);
      skirt.rotation.x = st.trail * 0.12 + swing * 0.5;
      const flutter = Math.sin(s.time * 9) * 0.05 * k + swing;
      braid.rotation.set(0.3 + st.trail * 0.62 + flutter, 0, st.sway * 0.3); braidEnd.rotation.set(-0.12 + flutter * 2, 0, st.sway * 0.25);
      // Fáze se sčítá po snímcích; čas × rychlost by při každé změně rychlosti poskočil.
      st.wave = (st.wave + dt * (2.5 + k * 6.5)) % (PI * 2);
      const p = cape.geometry.attributes.position, lift = 0.14 + st.trail * 0.5 + st.air * 0.1, wide = 0.36 + st.air * 0.16;
      for (let i = 0; i < p.count; i++) {
        const u = capeRest.getX(i), d = -capeRest.getY(i), bend = lift * (0.75 + 0.25 * d);
        const wave = Math.sin(d * 6 - st.wave + u * 1.6) * d * (0.012 + 0.036 * k), fold = Math.cos(u * 9) * 0.022 * d * (1 - st.air * 0.6);
        const out = d * 0.98, off = wave + fold - 0.05 * u * u * (1 - d);
        p.setXYZ(i, u * (0.17 + d * wide) + st.sway * d * d * 0.18, -out * Math.cos(bend) + off * Math.sin(bend), -out * Math.sin(bend) - off * Math.cos(bend) + 0.09 * u * u * (1 - d));
      }
      p.needsUpdate = true; cape.geometry.computeVertexNormals();
      antennae.forEach((a, i) => { a.rotation.x = -k * 0.2 + Math.sin(s.time * 6 + i) * (0.02 + k * 0.05) + clamp(s.vy * 0.012, -0.2, 0.2); });
      return 0;
    },
  };
}

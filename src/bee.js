// Včela na jednokolce. Díly se stejným materiálem se v každém kloubu slučují do jednoho vykreslení.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp, legIK, rng } from './utils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const tube = (pts, r, n = 12, side = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, side);
const ball = new THREE.SphereGeometry(1, 16, 12);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

/** Zjemní řadu průřezů hladkou křivkou. */
function refine(rows, n) {
  const src = rows[0][0] > rows.at(-1)[0] ? [...rows].reverse() : rows, out = [];
  for (let i = 0; i < src.length - 1; i++) for (let j = 0; j < n; j++) {
    const t = j / n, [a, b, c, d] = [src[Math.max(0, i - 1)], src[i], src[i + 1], src[Math.min(src.length - 1, i + 2)]];
    out.push(b.map((v, k) => k ? v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))) : lerp(v, c[k], t)));
  }
  out.push(src.at(-1));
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
  pos.push(0, rs[0][0], rs[0][3], 0, rs.at(-1)[0], rs.at(-1)[3]);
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

export function createBee() {
  // Barvy nesou vrcholy, takže látka i zbroj potřebují v kloubu jen po jednom vykreslení.
  const matte = std(0xffffff, 0.05, 0.8, { vertexColors: true }), glossy = std(0xffffff, 0.25, 0.35, { vertexColors: true });
  const paint = (mat, color) => ({ mat, color: new THREE.Color(color) });
  const suit = paint(matte, 0x191816), fur = paint(matte, 0xe3a03a), vein = paint(matte, 0x4a2a0a);
  const cream = paint(glossy, 0xeee5d2), gold = paint(glossy, 0xf0a010), dark = paint(glossy, 0x24221f);
  const eyeMat = std(0x120b05, 0.65, 0.12);
  const glow = std(0xffb516, 0.1, 0.4, { emissive: 0xff9a00, emissiveIntensity: 1.1 });
  const membrane = std(0xffd27a, 0.1, 0.22, { transparent: true, opacity: 0.45, side: THREE.DoubleSide, emissive: 0xb86a08, emissiveIntensity: 0.3, depthWrite: false });
  const { add, finish } = createParts(), PI = Math.PI;
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group(), lean = group(root), hips = group(lean), torso = group(hips), head = group(torso, 0, 0.66);

  // --- pánev, pás a pláty na bocích ---
  add(hips, suit, loft([[-0.12, 0.06, 0.06, 0], [-0.06, 0.145, 0.105, 0], [0.03, 0.145, 0.105, 0], [0.12, 0.118, 0.09, 0]]));
  add(hips, dark, plate([[0.035, 0.158, 0.122, 0, PI, 0], [0.085, 0.142, 0.112, 0, PI, 0]], 0.014, 28, 1));
  add(hips, glow, new THREE.CylinderGeometry(0.034, 0.034, 0.02, 6), [0, 0.06, 0.122], [PI / 2, PI / 6, 0]);
  add(hips, cream, plate([[-0.15, 0.13, 0.13, 0, 0.12, 0], [-0.07, 0.155, 0.135, 0, 0.42, 0], [0.03, 0.158, 0.124, 0, 0.5, 0]]));
  for (const s of [-1, 1]) {
    const tasset = [[-0.17, 0.205, 0.165, 0, 0.32, 1.45], [-0.09, 0.2, 0.16, 0, 0.6, 1.45], [0.03, 0.162, 0.128, 0, 0.72, 1.45]];
    add(hips, cream, plate(tasset), undefined, undefined, [s, 1, 1]);
    add(hips, glow, rim(tasset[0]), undefined, undefined, [s, 1, 1]);
  }

  // --- pruhovaný zadeček ---
  const abdomen = group(hips, 0, 0.02, -0.075), girth = (t) => 0.05 + 0.088 * Math.sin(PI * Math.min(1, t * 0.86 + 0.12)) ** 0.8;
  for (let i = 0; i < 7; i++) {
    const a = girth(i / 7) - (i ? 0.007 : 0), b = girth((i + 1) / 7), y = -i * 0.071, e = y - 0.071;
    add(abdomen, i % 2 ? suit : gold, loft([[y + 0.012, a * 0.9, a * 0.86, 0], [y, a, a * 0.95, 0], [e + 0.012, b * 1.05, b, 0], [e, b * 1.03, b * 0.98, 0], [e - 0.002, b * 0.8, b * 0.76, 0]], 20, 2));
  }
  add(abdomen, dark, new THREE.ConeGeometry(0.026, 0.13, 8), [0, -0.55, 0], [PI, 0, 0]);

  // --- trup ---
  add(torso, suit, loft([[0.02, 0.122, 0.09, 0], [0.14, 0.11, 0.085, 0], [0.28, 0.145, 0.1, 0], [0.42, 0.17, 0.105, 0], [0.52, 0.125, 0.08, 0], [0.59, 0.06, 0.06, 0], [0.72, 0.054, 0.056, 0.01]]));
  const chest = [[0.2, 0.135, 0.112, 0.006, 0.35, 0], [0.28, 0.172, 0.135, 0.008, 1.05, 0], [0.4, 0.198, 0.145, 0.01, 1.25, 0], [0.5, 0.17, 0.115, 0.01, 1.15, 0], [0.55, 0.13, 0.09, 0.01, 0.8, 0]];
  add(torso, cream, plate(chest, 0.018, 20)); add(torso, glow, rim(chest[1], 0.0065, 20));
  add(torso, gold, plate([[0.23, 0.17, 0.142, 0.01, 0.05, 0], [0.33, 0.195, 0.153, 0.01, 0.15, 0], [0.46, 0.195, 0.14, 0.01, 0.34, 0]], 0.012, 6));
  for (let i = 0; i < 3; i++) add(torso, i % 2 ? gold : dark, plate([[0.05 + i * 0.054, 0.128, 0.104, 0, 0.72, 0], [0.098 + i * 0.054, 0.134 + i * 0.006, 0.108, 0, 0.8, 0]], 0.012, 10, 1));
  // záda: přes sebe ložené pláty, ať má model podobu i z pohledu kamery
  for (let i = 0; i < 4; i++) {
    const y = 0.1 + i * 0.085, r = 0.128 + i * 0.02;
    const row = [[y, r + 0.012, 0.112 + i * 0.008, 0, 0.75 + i * 0.12, PI], [y + 0.1, r + 0.006, 0.106 + i * 0.006, 0, 0.7 + i * 0.12, PI]];
    add(torso, i % 2 ? gold : cream, plate(row, 0.014, 14, 1));
  }
  add(torso, glow, tube([[0, 0.14, -0.126], [0, 0.25, -0.138], [0, 0.4, -0.15]], 0.009));

  // kožíškový límec
  const rnd = rng(7), tuft = new THREE.ConeGeometry(0.019, 0.062, 5, 1, true).translate(0, 0.02, 0), up = V(0, 1, 0);
  add(torso, fur, loft([[0.48, 0.15, 0.115, -0.005], [0.54, 0.145, 0.12, -0.005], [0.6, 0.095, 0.09, 0], [0.63, 0.06, 0.06, 0]]));
  for (let i = 0; i < 7; i++) for (let j = 0, n = 34 - i * 3; j < n; j++) {
    const a = (j + (i % 2) / 2 + (rnd() - 0.5) * 0.4) / n * PI * 2, t = i / 6, r = lerp(0.15, 0.085, t), k = 0.8 + rnd() * 0.45;
    const back = Math.max(0, -Math.cos(a)) * (1 - t);
    const dir = V(Math.sin(a), lerp(-1.5, -0.1, t), Math.cos(a)).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    add(torso, fur, tuft, [Math.sin(a) * r, lerp(0.505, 0.61, t) - back * 0.045, Math.cos(a) * r * 0.82], [e.x, e.y, e.z], [k, k, k]);
  }

  // --- hlava ---
  add(head, cream, loft([[-0.055, 0.035, 0.04, 0.055], [-0.03, 0.066, 0.075, 0.04], [0.04, 0.108, 0.122, 0.008], [0.12, 0.128, 0.143, -0.005], [0.2, 0.108, 0.122, -0.008], [0.25, 0.06, 0.07, -0.01], [0.268, 0.012, 0.014, -0.01]], 24, 4));
  add(head, eyeMat, plate([[0.02, 0.112, 0.128, 0.012, 0.3, 0], [0.07, 0.127, 0.143, 0.006, 0.7, 0], [0.13, 0.133, 0.15, 0, 0.8, 0], [0.175, 0.124, 0.139, -0.004, 0.55, 0]], 0.014, 18));
  // hřeben a týlní pláty
  add(head, gold, tube([[0, 0.185, 0.128], [0, 0.262, 0.04], [0, 0.268, -0.06], [0, 0.19, -0.138], [0, 0.08, -0.158]], 0.017, 20, 8));
  for (let i = 0; i < 3; i++) add(head, i % 2 ? gold : dark, plate([[-0.035 + i * 0.05, 0.1 + i * 0.012, 0.12 + i * 0.012, 0, 0.75, PI], [0.022 + i * 0.05, 0.112 + i * 0.01, 0.13 + i * 0.01, 0, 0.8, PI]], 0.014, 12, 1));
  const antennae = [];
  for (const s of [-1, 1]) {
    const m = [s, 1, 1];
    // složené oči přečnívají přes boky přilby, takže jsou znát i zezadu
    add(head, eyeMat, ball, [s * 0.112, 0.125, 0.035], [0.25, s * 0.25, -s * 0.12], [0.042, 0.088, 0.075]);
    add(head, glow, new THREE.TorusGeometry(1, 0.075, 6, 28), [s * 0.119, 0.125, 0.032], [0, PI / 2 + s * 0.25, 0], [0.076, 0.09, 0.08]);
    add(head, glow, ball, [s * 0.05, 0.118, 0.142], [0, 0, s * 0.35], [0.03, 0.008, 0.012]);
    add(head, dark, tube([[0.062, 0.0, 0.1], [0.055, -0.04, 0.128], [0.014, -0.062, 0.137]], 0.013), undefined, undefined, m);
    const a = group(head, s * 0.052, 0.225, 0.065); antennae.push(a);
    add(a, dark, ball, undefined, undefined, [0.02, 0.016, 0.02]);
    add(a, dark, tube([[0, 0, 0], [0.025, 0.09, 0.005], [0.06, 0.17, 0]], 0.0095), undefined, undefined, m);
    add(a, dark, tube([[0.06, 0.17, 0], [0.12, 0.215, 0.04], [0.2, 0.215, 0.09]], 0.009), undefined, undefined, m);
    add(a, glow, tube([[0.17, 0.218, 0.07], [0.215, 0.212, 0.1], [0.255, 0.195, 0.125]], 0.015), undefined, undefined, m);
  }

  // --- ruce ---
  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * 0.212, 0.47), el = group(sh, 0, -0.27), m = [s, 1, 1];
    add(sh, suit, loft([[-0.28, 0.04, 0.042, 0], [-0.16, 0.05, 0.053, 0], [-0.04, 0.056, 0.058, 0], [0.04, 0.03, 0.03, 0]], 12));
    for (let i = 0; i < 3; i++) {
      const row = [[-0.12 + i * 0.05, 0.08 + i * 0.009, 0.084 + i * 0.009, 0, 1.15, PI / 2], [-0.05 + i * 0.05, 0.072 + i * 0.006, 0.076 + i * 0.006, 0, 1.25, PI / 2], [i === 2 ? 0.1 : i * 0.05, i === 2 ? 0.02 : 0.055, i === 2 ? 0.022 : 0.059, 0, 1.4, PI / 2]];
      add(sh, i === 1 ? gold : cream, plate(row, 0.012, 12, 2), undefined, undefined, m);
      if (!i) add(sh, glow, rim(row[0]), undefined, undefined, m);
    }
    add(el, suit, loft([[-0.25, 0.03, 0.032, 0], [-0.1, 0.045, 0.047, 0], [0.02, 0.041, 0.043, 0]], 12));
    add(el, gold, ball, [0, 0, -0.03], undefined, [0.036, 0.045, 0.024]);
    const guard = [[-0.24, 0.046, 0.048, 0, 1.9, 2.2], [-0.13, 0.06, 0.062, 0, 1.7, 2.2], [-0.035, 0.062, 0.064, 0, 0.8, 2.2]];
    add(el, cream, plate(guard, 0.01), undefined, undefined, m); add(el, glow, rim(guard[0], 0.005), undefined, undefined, m);
    add(el, dark, loft([[-0.345, 0.018, 0.034, 0.004], [-0.3, 0.026, 0.043, 0.002], [-0.245, 0.026, 0.03, 0]], 10));
    for (let f = 0; f < 4; f++) add(el, suit, tube([[0, -0.33, -0.027 + f * 0.02], [-0.004, -0.37, -0.028 + f * 0.022], [-0.024, -0.395 + Math.abs(f - 1.5) * 0.006, -0.026 + f * 0.021]], 0.0098, 5), undefined, undefined, m);
    add(el, suit, tube([[-0.006, -0.275, 0.032], [-0.014, -0.31, 0.055], [-0.024, -0.345, 0.054]], 0.011, 5), undefined, undefined, m);
    return { s, sh, el };
  });

  // --- nohy ---
  const A = 0.45, SHIN = 0.45;
  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * 0.095, -0.03), knee = group(hip, 0, -A), foot = group(knee, 0, -SHIN), m = [s, 1, 1];
    add(hip, suit, loft([[-0.46, 0.05, 0.052, 0], [-0.3, 0.064, 0.068, 0], [-0.1, 0.08, 0.085, 0], [0.03, 0.06, 0.07, 0]], 14));
    const thigh = [[-0.38, 0.068, 0.076, 0, 0.55, 0.5], [-0.25, 0.082, 0.09, 0, 1.2, 0.6], [-0.1, 0.092, 0.099, 0, 1.0, 0.7]];
    add(hip, cream, plate(thigh, 0.012), undefined, undefined, m); add(hip, gold, plate([[-0.36, 0.075, 0.083, 0, 0.2, 1.2], [-0.12, 0.099, 0.106, 0, 0.3, 1.2]], 0.012, 6), undefined, undefined, m);
    add(knee, suit, loft([[-0.43, 0.038, 0.042, 0], [-0.27, 0.05, 0.055, -0.004], [-0.13, 0.061, 0.069, -0.012], [0, 0.052, 0.054, 0]], 14));
    add(knee, gold, plate([[-0.075, 0.05, 0.066, 0.008, 0.35, 0], [0, 0.064, 0.074, 0.008, 1.15, 0], [0.07, 0.05, 0.062, 0.008, 0.45, 0]], 0.012, 10));
    add(knee, cream, plate([[-0.41, 0.05, 0.056, 0, 1.2, 0], [-0.25, 0.062, 0.069, 0, 1.35, 0], [-0.1, 0.07, 0.075, 0, 0.9, 0]], 0.012));
    for (let i = 0; i < 3; i++) add(knee, i % 2 ? gold : dark, plate([[-0.31 + i * 0.075, 0.064 + i * 0.004, 0.075 + i * 0.007, -0.006, 0.9, PI], [-0.24 + i * 0.075, 0.063 + i * 0.004, 0.073 + i * 0.006, -0.006, 0.8, PI]], 0.01, 8, 1));
    // „pylový košíček“ na lýtku
    add(knee, glow, ball, [s * 0.063, -0.19, -0.012], undefined, [0.013, 0.05, 0.026]);
    // bota
    add(foot, dark, loft([[-0.1, 0.045, 0.045, 0], [-0.045, 0.052, 0.052, 0], [0.015, 0.055, 0.058, 0]], 12), [0, 0.02, 0]);
    add(foot, dark, loft([[-0.06, 0.03, 0.026, 0], [-0.02, 0.052, 0.044, 0], [0.09, 0.056, 0.036, 0.006], [0.17, 0.046, 0.025, 0.014], [0.2, 0.02, 0.012, 0.018]], 14), [0, -0.045, 0], [PI / 2, 0, 0]);
    add(foot, cream, plate([[0.08, 0.063, 0.045, -0.002, 1.35, PI], [0.16, 0.055, 0.034, 0.01, 1.4, PI], [0.207, 0.025, 0.018, 0.016, 1.4, PI]], 0.008), [0, -0.045, 0], [PI / 2, 0, 0]);
    add(foot, suit, box(0.105, 0.022, 0.25), [0, -0.087, 0.06]);
    return { s, hip, knee, foot };
  });

  // --- křídla: dva páry s žilkami ---
  const wings = [];
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const g = group(torso, s * 0.075, 0.43 - k * 0.07, -0.135 - k * 0.012), L = k ? 0.62 : 0.92, w = k ? 0.2 : 0.25;
    const top = [[0, 0.012], [L * 0.35, 0.05], [L * 0.75, 0.055], [L * 0.95, 0.0], [L, -0.07]], low = [[L * 0.93, -w * 0.72], [L * 0.7, -w], [L * 0.4, -w * 0.78], [L * 0.15, -w * 0.3], [0, -0.012]];
    const flat = ([x, y]) => [x * s, y, 0], edge = [...top, ...low].map(flat);
    const outline = new THREE.CatmullRomCurve3(edge.map((p) => V(...p))).getPoints(44).map((p) => new THREE.Vector2(p.x, p.y));
    add(g, membrane, new THREE.ShapeGeometry(new THREE.Shape(outline)));
    add(g, vein, tube(edge, 0.0055, 44, 5)); add(g, gold, tube(top.map(flat), 0.0095, 20, 6));
    for (const [end, bend] of [[[L * 0.95, -w * 0.5], -0.01], [[L * 0.78, -w * 0.93], -w * 0.25], [[L * 0.48, -w * 0.84], -w * 0.3]]) add(g, vein, tube([[0, 0], [end[0] * 0.5, bend], end].map(flat), 0.004, 12, 4));
    for (const x of [0.36, 0.55, 0.74]) add(g, vein, tube([[L * x, 0.048], [L * (x + 0.035), -w * 0.3], [L * x, -w * (0.62 + x * 0.28)]].map(flat), 0.003, 8, 4));
    wings.push({ g, s, k });
  }

  // --- jednokolka ---
  const uni = group(lean, 0, 0.3), spin = group(uni);
  add(spin, suit, ring([[0.17, -0.05], [0.24, -0.066], [0.28, -0.052], [0.292, 0], [0.28, 0.052], [0.24, 0.066], [0.17, 0.05]], 40));
  for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / 22 * PI * 2; add(spin, dark, box(0.062, 0.02, 0.032), [s * 0.031, Math.cos(a) * 0.288, Math.sin(a) * 0.288], [a, s * 0.45, 0]); }
  for (const s of [-1, 1]) {
    add(spin, dark, new THREE.CylinderGeometry(0.175, 0.175, 0.02, 32), [s * 0.045, 0, 0], [0, 0, PI / 2]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; add(spin, gold, new THREE.CylinderGeometry(0.036, 0.036, 0.012, 6), [s * 0.059, Math.cos(a) * 0.105, Math.sin(a) * 0.105], [a, 0, PI / 2]); }
    add(spin, glow, new THREE.CylinderGeometry(0.032, 0.032, 0.018, 6), [s * 0.059, 0, 0], [0, 0, PI / 2]);
    add(uni, glow, new THREE.TorusGeometry(0.182, 0.008, 6, 40), [s * 0.074, 0, 0], [0, PI / 2, 0]);
    // rameno od náboje ke krytu, stupačka a opěrka lýtka
    add(uni, dark, tube([[s * 0.075, -0.06, 0], [s * 0.095, 0.08, -0.03], [s * 0.088, 0.26, -0.03]], 0.02, 12, 8));
    add(uni, dark, box(0.13, 0.022, 0.24), [s * 0.155, -0.062, 0.03]);
    for (let i = 0; i < 4; i++) add(uni, gold, box(0.11, 0.008, 0.012), [s * 0.158, -0.049, -0.05 + i * 0.053]);
    add(uni, suit, ball, [s * 0.084, 0.29, 0.01], undefined, [0.02, 0.075, 0.1]);
  }
  const shell = (a, b, r, w) => ring([[a, -w], [b, -w], [r, -w * 0.72], [r + 0.012, 0], [r, w * 0.72], [b, w], [a, w], [a, -w]], 28, PI / 2 - 1.5, 3.05);
  add(uni, cream, shell(0.312, 0.325, 0.352, 0.082));
  add(uni, gold, ring([[0.35, -0.022], [0.372, -0.016], [0.372, 0.016], [0.35, 0.022]], 28, PI / 2 - 1.4, 2.85));
  add(uni, dark, loft([[0.3, 0.078, 0.17, 0], [0.38, 0.074, 0.15, 0], [0.43, 0.05, 0.11, 0], [0.445, 0.02, 0.06, 0]]));
  add(uni, std(0xfff2d0, 0, 0.3, { emissive: 0xfff0c0, emissiveIntensity: 3 }), ball, [0, 0.215, 0.292], [-0.6, 0, 0], [0.042, 0.03, 0.02]);
  add(uni, std(0xff3a20, 0, 0.4, { emissive: 0xff2008, emissiveIntensity: 2 }), ball, [0, 0.2, -0.3], [0.6, 0, 0], [0.045, 0.016, 0.014]);
  finish();

  const st = { air: 0, squash: 0, spin: 0, lift: 0, sway: 0 };
  return {
    root, id: 'vcela',
    update(s, dt) {
      const k = clamp(s.speed / 14);
      st.air = damp(st.air, s.grounded ? 0 : s.bouncing && !s.gliding ? 0.4 : 1, 12, dt);
      st.squash = damp(st.squash, s.grounded ? Math.max(s.charge, s.impact) : 0, 16, dt);
      const swing = Math.sin(s.time * 2.2) * 0.02;
      lean.rotation.z = damp(lean.rotation.z, -s.turn * 0.55, 7, dt);
      lean.rotation.x = damp(lean.rotation.x, 0.03 + k * 0.17, 5, dt);
      st.spin = (st.spin + s.speed * dt / 0.3) % (PI * 2); spin.rotation.x = st.spin;

      const crouch = 0.05 + k * 0.1 + st.squash * 0.18 + st.air * 0.12, hh = 1.19 - crouch;
      hips.position.set(0, hh, -0.03 - crouch * 0.25);
      for (const l of legs) { legIK(l, 0.02 + crouch * 0.25, hh - 0.375, A, SHIN); l.hip.rotation.z = l.s * 0.09; l.foot.rotation.x = -(l.hip.rotation.x + l.knee.rotation.x); }
      torso.rotation.x = 0.1 + k * 0.3 + st.squash * 0.3;
      for (const a of arms) { a.sh.rotation.set(0.15 + k * 0.55 + swing * 3, 0, a.s * (0.28 + st.air * 0.8 + Math.abs(s.turn) * 0.4)); a.el.rotation.x = -0.35 - k * 0.2; }

      // Zadeček dobíhá pohyb, křídla se s rychlostí skládají dozadu a ve skoku rozevřou.
      st.lift = damp(st.lift, k * 0.4 + clamp(-s.vy * 0.03, -0.2, 0.3) * st.air - st.squash * 0.2, 6, dt);
      st.sway = damp(st.sway, s.turn, 4, dt);
      abdomen.rotation.set(0.62 + st.lift + swing, 0, -st.sway * 0.25);
      for (const w of wings) {
        const flap = Math.sin(s.time * 42 + w.k * 0.8) * (0.03 * k + 0.24 * st.air) + swing;
        w.g.rotation.set(0, w.s * (0.5 + k * 0.4 - st.air * 0.35 + w.k * 0.08), w.s * (-0.5 - w.k * 0.5 - k * 0.05 + st.air * 0.65 + flap));
      }
      head.rotation.x = -torso.rotation.x * 0.8 - lean.rotation.x * 0.7; head.rotation.y = s.turn * 0.25;
      antennae.forEach((a, i) => { a.rotation.x = -k * 0.3 + Math.sin(s.time * 6 + i) * (0.02 + k * 0.05) + clamp(s.vy * 0.012, -0.2, 0.2); });
      return 0;
    },
  };
}

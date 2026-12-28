// Kobylka na skákacích botách. Staví jen tvary a klouby; pohyb má společný s Tesaříkem v characters.js.
import * as THREE from 'three';
import { clamp, damp, lerp } from './utils.js';
import { V, std, tube, ball, box, refine, loft, onPlate, plate, rim, createParts } from './shapes.js';

const PI = Math.PI;

/** Plochý pás zadané šířky podél křivky v rovině YZ; body jsou [y, z, šířka, tloušťka]. */
function leaf(pts, n = 28) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([y, z]) => V(0, y, z))), pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPoint(t), d = curve.getTangent(t), k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - k;
    const w = lerp(pts[k][2], pts[k + 1][2], f) / 2, h = lerp(pts[k][3], pts[k + 1][3], f) / 2;
    for (const [x, o] of [[-w, -h], [w, -h], [w, h], [-w, h]]) pos.push(x, p.y + d.z * o, p.z - d.y * o);
  }
  // Každá strana má vlastní vrcholy, aby hrany pružiny zůstaly ostré.
  const flat = [];
  for (let e = 0; e < 4; e++) for (let i = 0; i <= n; i++) for (const c of [e, (e + 1) % 4]) flat.push(...pos.slice((i * 4 + c) * 3, (i * 4 + c) * 3 + 3));
  for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const a = (e * (n + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Křídlo z řádků [y, vnitřní okraj, vnější okraj]: blána s přechodem barvy a síť žilek. */
function wing(rows, cols, bars, camber) {
  const rs = refine(rows, 5).reverse(), last = rs.length - 1, W = 9, pos = [], col = [], idx = [];
  const at = (u, v) => {
    const i = Math.min(last - 1, Math.floor(v * last)), f = v * last - i, [a, b] = [rs[i], rs[i + 1]];
    return [lerp(lerp(a[1], a[2], u), lerp(b[1], b[2], u), f), lerp(a[0], b[0], f), Math.sin(u * PI) * camber * Math.sin(Math.min(1, v * 1.4) * PI / 2)];
  };
  const root = new THREE.Color(0x5f9c22), tip = new THREE.Color(0xe6f29a), c = new THREE.Color();
  for (let i = 0; i <= last; i++) for (let j = 0; j < W; j++) { pos.push(...at(j / (W - 1), i / last)); c.lerpColors(root, tip, i / last); col.push(c.r, c.g, c.b); }
  for (let i = 0; i < last; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skin.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); skin.setIndex(idx); skin.computeVertexNormals();
  const line = (from, to, r, n) => tube(Array.from({ length: n + 1 }, (_, i) => at(lerp(from[0], to[0], i / n), lerp(from[1], to[1], i / n))), r, n, 4);
  const edge = [line([0, 0], [0, 1], 0.0042, 12), line([1, 0], [1, 1], 0.0065, 12)], veins = [];
  for (let j = 1; j < cols; j++) veins.push(line([j / cols, 0.02], [j / cols, 0.985], 0.0032, 10));
  for (let j = 0; j < cols; j++) for (let i = 0; i < bars; i++) { const v = 0.16 + (i + (j % 2) * 0.5) / bars * 0.78; veins.push(line([j / cols, v], [(j + 1) / cols, v + 0.018], 0.0022, 2)); }
  return { skin, edge, veins };
}

export function createGrasshopper() {
  const matte = std(0xffffff, 0.05, 0.8, { vertexColors: true }), glossy = std(0xffffff, 0.3, 0.36, { vertexColors: true });
  const paint = (mat, color) => ({ mat, color: new THREE.Color(color) });
  const suit = paint(matte, 0x17181a), felt = paint(matte, 0x1d1e22), coat = paint(matte, 0x2c4a1c), leather = paint(matte, 0x6a3f22), flap = paint(matte, 0x84512c);
  const green = paint(glossy, 0x4a8a22), deep = paint(glossy, 0x2b5218), lime = paint(glossy, 0xb4d63c), cream = paint(glossy, 0xeee9d6), dark = paint(glossy, 0x303235), black = paint(glossy, 0x151618), brass = paint(glossy, 0xc99a3a);
  const visor = std(0x08080a, 0.7, 0.1);
  const glow = std(0xc4ff4a, 0.1, 0.4, { emissive: 0x86e010, emissiveIntensity: 1.15 });
  const membrane = std(0xffffff, 0.1, 0.25, { vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: 0x6c8a1c, emissiveIntensity: 0.35, depthWrite: false });
  const { add, finish } = createParts(), none = undefined;
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

  const root = new THREE.Group(), lean = group(root), hips = group(lean), torso = group(hips), head = group(torso, 0, 0.66);

  // --- pánev, opasek, kapsy a kurýrní brašna ---
  add(hips, suit, loft([[-0.13, 0.07, 0.07, 0], [-0.06, 0.156, 0.116, -0.006], [0.03, 0.143, 0.108, 0], [0.07, 0.108, 0.082, 0], [0.12, 0.085, 0.065, 0]]));
  add(hips, leather, plate([[0.035, 0.156, 0.122, 0, PI, 0], [0.09, 0.136, 0.108, 0, PI, 0]], 0.014, 28, 1));
  add(hips, brass, box(0.07, 0.056, 0.014), [0, 0.062, 0.12]); add(hips, glow, box(0.04, 0.028, 0.018), [0, 0.062, 0.121]);
  for (const a of [0.8, 1.45]) {
    const x = Math.sin(a) * 0.17, z = Math.cos(a) * 0.137;
    add(hips, leather, box(0.075, 0.09, 0.046), [x, 0.03, z], [0, a, 0]); add(hips, flap, box(0.082, 0.04, 0.054), [x, 0.06, z], [0, a, 0]); add(hips, brass, box(0.014, 0.02, 0.06), [x, 0.042, z], [0, a, 0]);
  }
  const bag = group(hips, -0.215, 0, -0.035); bag.rotation.set(0, 0.12, -0.1);
  add(bag, leather, box(0.075, 0.18, 0.22), [0, -0.06, 0]); add(bag, flap, box(0.088, 0.095, 0.232), [-0.002, -0.01, 0]); add(bag, flap, new THREE.CylinderGeometry(0.044, 0.044, 0.232, 12), [-0.002, 0.036, 0], [PI / 2, 0, 0]);
  for (const z of [-0.065, 0.065]) { add(bag, leather, box(0.012, 0.11, 0.024), [-0.045, -0.035, z]); add(bag, brass, box(0.014, 0.024, 0.032), [-0.047, -0.075, z]); }

  // --- šosy fraku ---
  const tails = [-1, 1].map((s) => {
    const g = group(hips), c = PI - s * 0.52;
    const rows = [[-0.43, 0.208, 0.19, 0, 0.09, c + s * 0.02], [-0.37, 0.206, 0.186, 0, 0.23, c], [-0.24, 0.196, 0.174, 0, 0.42, c], [-0.1, 0.176, 0.146, 0, 0.5, c], [0.04, 0.153, 0.118, 0, 0.5, c]];
    const fine = refine(rows, 3);
    add(g, coat, plate(rows, 0.01, 12));
    for (const e of [-1, 1]) add(g, glow, tube(fine.map((r) => onPlate(r, e)), 0.0055, 20, 5));
    add(g, glow, rim(rows[0], 0.0055, 6));
    for (const y of [2, 3]) add(g, brass, ball, onPlate(rows[y], -s * 0.72), none, [0.012, 0.012, 0.012]);
    return { s, g };
  });

  // --- trup, krk a vesta ---
  add(torso, suit, loft([[0.02, 0.108, 0.084, 0], [0.12, 0.099, 0.078, 0], [0.26, 0.128, 0.094, 0], [0.4, 0.156, 0.102, 0], [0.51, 0.122, 0.078, 0], [0.575, 0.058, 0.058, -0.002], [0.76, 0.05, 0.053, 0.01]]));
  for (const y of [0.604, 0.634, 0.664, 0.694]) add(torso, dark, new THREE.TorusGeometry(0.053, 0.0105, 8, 22), [0, y, 0.004], [PI / 2, 0, 0], [1, 1.04, 1]);
  const vest = [[0.04, 0.116, 0.094, 0, 0.62, 0], [0.13, 0.108, 0.09, 0, 0.66, 0], [0.26, 0.137, 0.108, 0.002, 0.62, 0], [0.4, 0.166, 0.124, 0.004, 0.5, 0], [0.53, 0.112, 0.086, 0.006, 0.36, 0]];
  add(torso, cream, plate(vest, 0.012, 14));
  for (const y of [1, 2, 3]) add(torso, brass, ball, onPlate(vest[y], 0), none, [0.011, 0.011, 0.008]);
  // frak je vepředu rozevřený, klopy mají svítící hranu
  const jacket = [[0.03, 0.122, 0.1, 0, 2.3, PI], [0.13, 0.113, 0.094, 0, 2.3, PI], [0.26, 0.142, 0.112, 0, 2.4, PI], [0.4, 0.172, 0.128, 0, 2.55, PI], [0.51, 0.138, 0.096, 0, 2.7, PI], [0.565, 0.078, 0.076, 0, 2.75, PI]];
  add(torso, coat, plate(jacket, 0.012, 34));
  for (const s of [-1, 1]) {
    add(torso, glow, tube(refine(jacket.slice(0, 5), 3).map((r) => onPlate(r, s)), 0.0055, 26, 5));
    add(torso, green, plate([[0.26, 0.153, 0.124, 0, 0.05, s * 0.76], [0.38, 0.182, 0.141, 0, 0.2, s * 0.76], [0.49, 0.155, 0.112, 0, 0.24, s * 0.68], [0.54, 0.115, 0.094, 0, 0.2, s * 0.6]], 0.01, 8));
  }
  // ramenní kloub zakryje přechod mezi štítem a nárameníkem
  for (const s of [-1, 1]) add(torso, coat, ball, [s * 0.142, 0.478, -0.002], [0, 0, -s * 0.35], [0.074, 0.062, 0.07]);
  // stojací límec nechává krk zezadu vidět
  const collar = [[0.54, 0.096, 0.088, -0.002, 2.45, PI], [0.585, 0.083, 0.084, -0.006, 2.35, PI]];
  add(torso, deep, plate(collar, 0.011, 28, 2)); add(torso, glow, rim(collar[1], 0.0055, 34));
  // motýlek
  add(torso, lime, ball, [0, 0.585, 0.088], none, [0.017, 0.02, 0.015]);
  for (const s of [-1, 1]) add(torso, lime, loft([[0, 0.012, 0.009, 0], [0.035, 0.026, 0.012, 0], [0.075, 0.034, 0.009, 0]], 10), [s * 0.008, 0.585, 0.088], [0, s * 0.25, -s * PI / 2]);

  // --- sedlovitý štít přes ramena a záda, typický znak kobylek ---
  const saddle = [[0.17, 0.128, 0.122, -0.004, 0.16, PI], [0.235, 0.148, 0.133, -0.004, 0.62, PI], [0.33, 0.18, 0.15, -0.004, 1.02, PI], [0.43, 0.19, 0.147, -0.004, 1.25, PI], [0.52, 0.15, 0.112, -0.004, 1.4, PI], [0.57, 0.1, 0.092, -0.004, 1.45, PI]];
  const shell = refine(saddle, 3);
  add(torso, green, plate(saddle, 0.016, 26));
  for (const s of [-1, 1]) add(torso, glow, tube(shell.slice(0, 13).map((r) => onPlate(r, s)), 0.006, 28, 5));
  add(torso, glow, rim(saddle[0], 0.006, 8));
  add(torso, lime, tube(shell.map((r) => onPlate(r, 0)), 0.0085, 24, 6));
  for (const [i, w] of [[2, 0.86], [3, 0.9]]) add(torso, deep, tube(Array.from({ length: 11 }, (_, k) => onPlate(saddle[i], (k / 5 - 1) * w, -0.001)), 0.0055, 24, 5));
  // článkovaná bedra pod štítem
  for (let i = 0; i < 3; i++) add(torso, deep, plate([[0.045 + i * 0.055, 0.128 - i * 0.002, 0.108 - i * 0.001, 0, 0.62 - i * 0.06, PI], [0.105 + i * 0.055, 0.12, 0.102, 0, 0.62 - i * 0.06, PI]], 0.01, 12, 1));
  // popruh brašny
  const girth = refine([[0.02, 0.132, 0.11, 0], [0.13, 0.126, 0.104, 0], [0.26, 0.16, 0.136, 0], [0.4, 0.194, 0.154, 0], [0.5, 0.166, 0.124, 0], [0.56, 0.112, 0.1, 0]], 8);
  const strap = [[0.02, -1.2], [0.14, -0.78], [0.27, -0.25], [0.39, 0.25], [0.49, 0.8], [0.54, 1.5], [0.49, 2.25], [0.39, 2.85], [0.27, 3.4], [0.14, 4.0], [0.02, 4.6]];
  add(torso, leather, tube(strap.map(([y, a]) => { const r = girth.reduce((p, q) => Math.abs(q[0] - y) < Math.abs(p[0] - y) ? q : p); return [Math.sin(a) * r[1], y, Math.cos(a) * r[2] * (Math.cos(a) > 0 ? 0.93 : 1)]; }), 0.0105, 60, 6));

  // --- hlava ---
  const skull = group(head, 0, 0.058, 0.005);
  add(skull, black, loft([[-0.075, 0.026, 0.032, 0.075], [-0.045, 0.056, 0.068, 0.05], [0.03, 0.098, 0.113, 0.012], [0.11, 0.119, 0.136, -0.004], [0.19, 0.105, 0.12, -0.01], [0.24, 0.06, 0.07, -0.012]], 24, 4));
  add(skull, visor, plate([[-0.03, 0.066, 0.088, 0.042, 0.35, 0], [0.03, 0.105, 0.125, 0.014, 0.75, 0], [0.1, 0.125, 0.144, 0, 0.92, 0], [0.165, 0.118, 0.134, -0.006, 0.85, 0]], 0.012, 20));
  // týl: hladká skořepina, pod ní dva překrývající se pláty ke krku a hřeben
  const nape = [[0.045, 0.114, 0.13, 0.004, 1.25, PI], [0.12, 0.13, 0.148, -0.004, 1.42, PI], [0.2, 0.114, 0.13, -0.01, 1.42, PI]];
  add(skull, green, plate(nape, 0.014, 24)); add(skull, glow, rim(nape[0], 0.0055, 26));
  const guard = [[[-0.005, 0.098, 0.12, 0.004, 1.02, PI], [0.055, 0.108, 0.125, 0.004, 1.15, PI]], [[-0.052, 0.082, 0.106, 0.006, 0.8, PI], [0.008, 0.092, 0.114, 0.004, 0.95, PI]]];
  guard.forEach((g, i) => { add(skull, i ? deep : green, plate(g, 0.012, 18, 2)); add(skull, lime, rim(g[0], 0.004, 20)); });
  add(skull, lime, tube(refine(nape, 3).map((r) => onPlate(r, 0)), 0.009, 14, 6));
  for (const s of [-1, 1]) {
    const m = [s, 1, 1];
    for (const u of [0.42]) add(skull, deep, tube(refine(nape, 3).map((r) => onPlate(r, s * u)), 0.005, 14, 5));
    // složené oko vyčnívá do strany, takže je vidět i zezadu
    add(skull, dark, ball, [s * 0.112, 0.088, 0.022], [0, 0, -s * 0.18], [0.034, 0.066, 0.056]);
    add(skull, lime, ball, [s * 0.124, 0.09, 0.022], [0, 0, -s * 0.18], [0.034, 0.056, 0.046]);
    add(skull, glow, new THREE.TorusGeometry(0.052, 0.0055, 6, 28), [s * 0.13, 0.09, 0.022], [0, PI / 2, 0], [0.86, 1.14, 1]);
    // přívětivé oči na hledí a kusadla
    add(skull, glow, ball, [s * 0.045, 0.082, 0.135], [-0.12, s * 0.36, 0], [0.018, 0.029, 0.006]);
    add(skull, green, plate([[-0.066, 0.05, 0.075, 0.056, 0.32, 0.62], [-0.02, 0.086, 0.108, 0.03, 0.4, 0.8], [0.025, 0.112, 0.13, 0.012, 0.3, 1.05]], 0.011, 8), none, none, m);
  }

  // --- cylindr ---
  const hat = group(skull, 0, 0.187, -0.006); hat.rotation.set(-0.05, 0, -0.07);
  const lathe = (pts, n = 36) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
  add(hat, felt, lathe([[0.1, 0], [0.18, -0.004], [0.232, 0.002], [0.25, 0.012], [0.252, 0.02], [0.245, 0.024], [0.225, 0.016], [0.18, 0.011], [0.137, 0.013], [0.132, 0.03], [0.133, 0.12], [0.147, 0.2], [0.158, 0.243], [0.157, 0.252], [0.149, 0.256], [0.14, 0.25], [0, 0.246]]), none, none, [1, 1, 1.06]);
  add(hat, lime, lathe([[0.25, 0.01], [0.256, 0.015], [0.254, 0.022], [0.247, 0.026]]), none, none, [1, 1, 1.06]);
  add(hat, green, lathe([[0.133, 0.014], [0.141, 0.018], [0.139, 0.07], [0.132, 0.074]]), none, none, [1, 1, 1.06]);
  for (const y of [0.02, 0.07]) add(hat, glow, new THREE.TorusGeometry(0.139, 0.0042, 5, 40), [0, y, 0], [PI / 2, 0, 0], [1, 1.06, 1]);
  add(hat, brass, new THREE.TorusGeometry(0.024, 0.006, 6, 4), [0, 0.045, -0.151], [0, 0, PI / 4]);
  // pera zastrčená za stuhou, vějíř míří dozadu
  const feather = (len, w, look, p, r) => {
    const rows = [[0, 0.004, 0.003, 0], [len * 0.22, w * 0.5, 0.005, -len * 0.01], [len * 0.55, w, 0.006, -len * 0.06], [len * 0.82, w * 0.72, 0.005, -len * 0.16], [len, 0.003, 0.002, -len * 0.28]];
    add(hat, look, loft(rows, 10), p, r);
    add(hat, cream, tube([[0, -0.03, 0], [0, len * 0.3, -len * 0.02], [0, len * 0.6, -len * 0.075], [0, len * 0.92, -len * 0.215]], 0.0035, 12, 5), p, r);
  };
  feather(0.36, 0.034, green, [0.128, 0.05, -0.05], [-0.42, 0.75, -0.42]);
  feather(0.3, 0.03, lime, [0.136, 0.045, -0.03], [-0.3, 0.75, -0.72]);
  feather(0.24, 0.026, cream, [0.14, 0.04, -0.012], [-0.2, 0.75, -1.02]);
  add(hat, brass, ball, [0.138, 0.045, -0.035], none, [0.018, 0.022, 0.022]);

  // tykadla procházejí krempou kovovými průchodkami
  const antennae = [-1, 1].map((s) => {
    const a = group(skull, s * 0.105, 0.2, 0.155), m = [s, 1, 1];
    add(a, brass, new THREE.TorusGeometry(0.016, 0.006, 6, 16), [0, 0.003, 0], [PI / 2, 0, 0]);
    add(a, deep, tube([[-0.03, -0.06, -0.045], [0, 0, 0], [0.03, 0.17, 0.045], [0.085, 0.36, 0.02], [0.15, 0.49, -0.08]], 0.0095, 26), none, none, m);
    for (const p of [[0.03, 0.17, 0.045], [0.085, 0.36, 0.02]]) add(a, lime, ball, [s * p[0], p[1], p[2]], none, [0.013, 0.013, 0.013]);
    add(a, glow, tube([[0.147, 0.485, -0.075], [0.21, 0.55, -0.2], [0.27, 0.54, -0.33], [0.32, 0.46, -0.44]], 0.0105, 18), none, none, m);
    add(a, glow, ball, [s * 0.32, 0.46, -0.44], none, [0.0105, 0.0105, 0.0105]);
    return a;
  });

  // --- ruce ---
  const arms = [-1, 1].map((s) => {
    const sh = group(torso, s * 0.186, 0.47), el = group(sh, 0, -0.27), m = [s, 1, 1];
    add(sh, coat, loft([[-0.29, 0.037, 0.039, 0], [-0.16, 0.046, 0.049, 0], [-0.04, 0.052, 0.055, 0], [0.035, 0.028, 0.03, 0]], 14));
    const pad = [[-0.105, 0.088, 0.09, 0, 0.75, PI / 2], [-0.065, 0.092, 0.095, 0, 1.2, PI / 2], [-0.005, 0.085, 0.09, 0, 1.4, PI / 2], [0.052, 0.056, 0.062, 0, 1.5, PI / 2], [0.078, 0.016, 0.018, 0, 1.5, PI / 2]];
    add(sh, green, plate(pad, 0.012, 16), none, none, m); add(sh, glow, rim(pad[0], 0.0055, 18), none, none, m);
    add(sh, lime, tube(refine(pad, 2).map((r) => onPlate(r, 0)), 0.006, 14, 5), none, none, m);
    add(sh, deep, plate([[-0.21, 0.052, 0.055, 0, 0.8, PI / 2], [-0.14, 0.058, 0.061, 0, 1.2, PI / 2], [-0.08, 0.06, 0.063, 0, 1.1, PI / 2]], 0.01, 10), none, none, m);
    add(el, suit, loft([[-0.25, 0.027, 0.029, 0], [-0.1, 0.038, 0.04, 0], [0.0, 0.031, 0.033, 0], [0.025, 0.02, 0.022, 0]], 12));
    add(el, green, ball, [0, 0, -0.024], none, [0.033, 0.042, 0.024]);
    const brace = [[-0.225, 0.042, 0.044, 0, 1.9, 2.2], [-0.13, 0.053, 0.055, 0, 1.7, 2.2], [-0.045, 0.054, 0.056, 0, 1.1, 2.2]];
    add(el, green, plate(brace, 0.01, 16), none, none, m); add(el, glow, rim(brace[0], 0.004), none, none, m);
    for (let i = 0; i < 3; i++) { const p = onPlate([-0.09 - i * 0.045, 0.052, 0.054, 0, 0, 2.4], 0); add(el, lime, new THREE.ConeGeometry(0.009, 0.036 - i * 0.004, 6), [s * (p[0] + 0.008), p[1], p[2] - 0.008], [-PI / 2 - 0.5, 0, -s * 0.7]); }
    // světlé rukavice k fraku
    add(el, cream, rim([-0.24, 0.03, 0.033, 0, PI, 0], 0.0085, 18));
    add(el, cream, loft([[-0.335, 0.016, 0.03, 0.004], [-0.295, 0.023, 0.038, 0.002], [-0.24, 0.025, 0.029, 0]], 12));
    for (let f = 0; f < 4; f++) add(el, cream, tube([[0, -0.32, -0.023 + f * 0.017], [-0.004, -0.36, -0.024 + f * 0.019], [-0.022, -0.385 + Math.abs(f - 1.5) * 0.006, -0.022 + f * 0.018]], 0.0088, 5), none, none, m);
    add(el, cream, tube([[-0.005, -0.27, 0.028], [-0.012, -0.302, 0.048], [-0.02, -0.335, 0.047]], 0.0098, 5), none, none, m);
    return { s, sh, el };
  });

  // --- nohy ve skákacích botách ---
  const A = 0.45, SHIN = 0.45, TIP = 0.97, CLAMP = V(0, -0.075, -0.098);
  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * 0.1, -0.03), knee = group(hip, 0, -A), foot = group(knee, 0, -SHIN), m = [s, 1, 1];
    // mohutné stehno kobylky se šípovou kresbou
    add(hip, suit, loft([[-0.46, 0.046, 0.048, 0], [-0.3, 0.06, 0.066, 0], [-0.1, 0.08, 0.09, -0.004], [0.03, 0.062, 0.074, 0]], 16));
    const thigh = [[-0.375, 0.058, 0.064, 0, 0.7, 2.15], [-0.28, 0.073, 0.083, -0.002, 1.25, 2.15], [-0.15, 0.09, 0.105, -0.006, 1.5, 2.15], [-0.04, 0.09, 0.102, -0.004, 1.3, 2.15], [0.03, 0.074, 0.084, 0, 0.7, 2.15]];
    const skin = refine(thigh, 6).reverse(), on = (u, y) => onPlate(skin.reduce((a, b) => Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a), u, -0.001);
    add(hip, green, plate(thigh, 0.013, 18), none, none, m); add(hip, glow, rim(thigh[0], 0.005, 12), none, none, m);
    add(hip, lime, tube([-0.01, -0.09, -0.17, -0.25, -0.34].map((y) => on(0, y)), 0.0055, 18, 5), none, none, m);
    for (let i = 0; i < 5; i++) { const y = -0.05 - i * 0.056, w = 0.66 - i * 0.05; for (const e of [-1, 1]) add(hip, lime, tube([on(0, y - 0.03), on(e * w * 0.5, y - 0.004), on(e * w, y + 0.026)], 0.0042, 8, 5), none, none, m); }

    add(knee, suit, loft([[-0.44, 0.034, 0.038, 0], [-0.27, 0.045, 0.05, -0.004], [-0.13, 0.055, 0.062, -0.01], [0, 0.048, 0.05, 0]], 14));
    const cap = [[-0.085, 0.046, 0.062, 0.008, 0.35, 0], [-0.02, 0.062, 0.074, 0.008, 1.15, 0], [0.03, 0.062, 0.074, 0.008, 1.15, 0], [0.085, 0.046, 0.058, 0.008, 0.5, 0]];
    add(knee, green, plate(cap, 0.012, 12)); add(knee, lime, tube(refine(cap, 2).map((r) => onPlate(r, 0)), 0.0065, 10, 5));
    const greave = [[-0.335, 0.049, 0.054, 0, 1.0, 0], [-0.24, 0.057, 0.063, 0, 1.3, 0], [-0.11, 0.064, 0.07, 0, 0.9, 0]];
    add(knee, cream, plate(greave, 0.011)); add(knee, deep, plate([[-0.32, 0.054, 0.06, 0, 0.3, 0], [-0.24, 0.062, 0.069, 0, 0.42, 0], [-0.13, 0.068, 0.075, 0, 0.25, 0]], 0.01, 8));

    // rám boty: objímka lýtka, páteř a třmen, který pevně drží botu
    add(knee, dark, plate([[-0.125, 0.074, 0.086, -0.004, 2.0, PI], [-0.045, 0.074, 0.086, -0.004, 2.0, PI]], 0.014, 24, 1));
    add(knee, black, plate([[-0.103, 0.08, 0.092, -0.004, PI, 0], [-0.07, 0.08, 0.092, -0.004, PI, 0]], 0.008, 28, 1));
    add(knee, brass, box(0.02, 0.042, 0.02), [s * 0.08, -0.087, 0.012]);
    add(knee, dark, box(0.062, 0.085, 0.036), [0, -0.085, -0.1]);
    for (const x of [-1, 1]) {
      add(knee, green, tube([[x * 0.026, -0.1, -0.1], [x * 0.03, -0.24, -0.088], [x * 0.044, -0.38, -0.082], [x * 0.056, -0.5, -0.05], [x * 0.056, -0.556, 0.0]], 0.0125, 22, 8));
      add(knee, brass, ball, [x * 0.058, -0.5, -0.05], none, [0.012, 0.014, 0.014]);
    }
    for (const y of [-0.2, -0.31]) add(knee, dark, box(0.066, 0.016, 0.018), [0, y, -0.09 + (y + 0.2) * -0.04]);

    // vysoká bota stojí na stupačce, dva řemeny ji drží u rámu
    foot.rotation.x = -0.24;
    add(foot, dark, loft([[-0.06, 0.05, 0.055, 0], [0.02, 0.05, 0.054, -0.002], [0.1, 0.054, 0.059, -0.004]], 16)); add(foot, glow, rim([0.1, 0.054, 0.059, -0.004, PI, 0], 0.0065, 22));
    add(foot, dark, loft([[-0.068, 0.02, 0.02, 0], [-0.04, 0.05, 0.05, 0], [0.06, 0.054, 0.047, 0.004], [0.13, 0.052, 0.033, 0.012], [0.18, 0.03, 0.02, 0.016]], 16), [0, -0.045, 0], [PI / 2, 0, 0]);
    add(foot, green, ball, [0, -0.052, 0.145], none, [0.052, 0.027, 0.054]);
    add(foot, green, plate([[-0.07, 0.056, 0.062, 0, 0.95, PI], [0.0, 0.057, 0.062, 0, 0.8, PI], [0.05, 0.056, 0.062, 0, 0.35, PI]], 0.01, 14));
    add(foot, black, loft([[-0.09, 0.046, 0.011, 0], [-0.05, 0.062, 0.013, 0], [0.06, 0.064, 0.013, 0], [0.16, 0.06, 0.013, 0], [0.205, 0.036, 0.011, 0]], 16), [0, -0.085, 0], [PI / 2, 0, 0]);
    add(foot, green, box(0.14, 0.018, 0.25), [0, -0.105, 0.05]); add(foot, glow, box(0.144, 0.006, 0.2), [0, -0.105, 0.05]);
    for (const [z, y, h] of [[0.095, -0.05, 0.047], [0.012, -0.02, 0.05]]) {
      add(foot, leather, tube([[-0.064, -0.095, z], [-0.061, y, z], [-0.035, y + h * 0.75, z + 0.004], [0, y + h, z + 0.006], [0.035, y + h * 0.75, z + 0.004], [0.061, y, z], [0.064, -0.095, z]], 0.0095, 26, 6));
      add(foot, brass, box(0.012, 0.024, 0.026), [s * 0.066, y, z]);
    }

    // teleskop pod stupačkou; píst jezdí s kopýtkem dovnitř
    add(knee, dark, new THREE.CylinderGeometry(0.023, 0.027, 0.17, 14), [0, -0.625, 0]); add(knee, lime, new THREE.TorusGeometry(0.0245, 0.0055, 6, 18), [0, -0.705, 0], [PI / 2, 0, 0]);
    const hoof = group(knee, 0, -TIP), pad = group(hoof); // patka se natáčí podle svahu, píst ne
    add(hoof, brass, new THREE.CylinderGeometry(0.0125, 0.0125, 0.28, 10), [0, 0.19, 0]);
    add(pad, green, loft([[0.035, 0.05, 0.05, 0], [0.06, 0.045, 0.05, 0], [0.1, 0.03, 0.036, 0]], 16)); add(pad, glow, new THREE.TorusGeometry(0.05, 0.0045, 5, 24), [0, 0.04, 0], [PI / 2, 0, 0]);
    add(pad, suit, loft([[-0.006, 0.046, 0.05, 0], [0.004, 0.058, 0.062, 0], [0.03, 0.054, 0.058, 0], [0.042, 0.044, 0.048, 0]], 18));

    // listová pružina je upnutá do rámu i kopýtka; při stlačení se vyklene kolem spojnice obou konců
    const bow = group(knee, CLAMP.x, CLAMP.y, CLAMP.z), end = V(0, -TIP + 0.055, -0.03), rest = end.distanceTo(CLAMP);
    hoof.name = 'kopytko'; bow.name = 'pruzina'; bow.userData.length = rest;
    const arc = [[0.03, 0.004, 0.056, 0.02], [-0.1, -0.135, 0.056, 0.02], [-rest * 0.42, -0.262, 0.054, 0.018], [-rest * 0.76, -0.205, 0.05, 0.016], [-rest, 0, 0.044, 0.016]];
    add(bow, dark, leaf(arc)); add(bow, black, leaf(arc.slice(1).map(([y, z, w, t], i, l) => [y, z + (i === l.length - 1 ? 0.01 : 0.022), w * 0.8, t])));
    add(bow, glow, leaf(arc.slice(1, 4).map(([y, z, w]) => [y, z - 0.011, w * 0.3, 0.007]), 18));
    for (const i of [1, 3]) add(bow, green, box(0.07, 0.034, 0.052), [0, arc[i][0], arc[i][1] + 0.01], [i === 1 ? 0.62 : -0.62, 0, 0]);
    return { s, hip, knee, foot, hoof, pad, bow, end, rest, spring: new THREE.Group() };
  });

  // --- křídla: úzké krovky nahoře, široká blanitá pod nimi ---
  const wings = [];
  for (const s of [-1, 1]) for (const k of [0, 1]) {
    const g = group(torso, s * (k ? 0.075 : 0.092), 0.5, k ? -0.148 : -0.162);
    const shape = k ? wing([[0, -0.012, 0.016], [-0.2, -0.05, 0.11], [-0.45, -0.06, 0.215], [-0.68, -0.035, 0.22], [-0.82, 0.03, 0.15], [-0.86, 0.085, 0.1]], 6, 6, -0.02)
      : wing([[0, -0.014, 0.018], [-0.18, -0.045, 0.072], [-0.5, -0.05, 0.112], [-0.8, -0.03, 0.108], [-0.97, 0.018, 0.075], [-1.02, 0.04, 0.052]], 4, 8, -0.026);
    const m = [s, 1, 1];
    const film = new THREE.Mesh(shape.skin, membrane); film.scale.x = s; g.add(film);
    for (const e of shape.edge) add(g, glow, e, none, none, m);
    for (const v of shape.veins) add(g, lime, v, none, none, m);
    add(g, deep, ball, none, none, [0.02, 0.028, 0.016]);
    wings.push({ g, s, k });
  }
  finish();

  let trail = 0, sway = 0;
  return {
    root, lean, hips, torso, head, antennae, arms, legs, wings,
    /** Díly, které jen dobíhají společný pohyb: pružiny, šosy a vějíř křídel. */
    follow(s, dt, st) {
      for (const l of legs) {
        const { y, z } = l.spring.scale, comp = (1 - y) * TIP;
        l.hoof.position.y = -TIP + comp;
        const dy = l.end.y + comp - CLAMP.y, dz = l.end.z - CLAMP.z;
        l.bow.rotation.x = Math.atan2(-dz, -dy); l.bow.scale.set(1, Math.hypot(dy, dz) / l.rest, z);
      }
      const k = clamp(s.speed / 14);
      trail = damp(trail, (k * 0.55 + clamp(-s.vy * 0.045, -0.1, 0.4) * st.air) * (1 - st.glide * 0.75), 6, dt); sway = damp(sway, s.turn, 4, dt);
      for (const t of tails) t.g.rotation.set(0.05 + trail + (st.lag - st.bounce) * 0.8 + Math.sin(s.time * 8 + t.s) * 0.03 * k, 0, t.s * (0.02 + st.glide * 0.1) + sway * 0.12);
      for (const w of wings) if (w.k) w.g.scale.x = lerp(0.6, 1.3, st.glide);
    },
  };
}

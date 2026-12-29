// Dokončení hradu na kopci a zámek podle Lemberka, který je teď jen v záloze (viz bezdez.js): dvě křídla opřená zády o hradby, věž s bání a zašlá omítka.
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { addSolid } from './solids.js';
import { CASTLE, heightAt } from './terrain.js';
import { BEZDEZ, BEZDEZ_COLORS, HOUSES, bezdez } from './bezdez.js';
import { fbm, noise, smooth } from './utils.js';

export const PLASTER = BEZDEZ ? BEZDEZ_COLORS.wall : 0xdcc597, TRIM = BEZDEZ ? BEZDEZ_COLORS.trim : 0xcdb283, BAND = 0xa84a30, SLATE = 0x566f5f, COPPER = 0x456a5e, STONE = 0xa99a86, DOME = 0x4a3a38;
/** Hradby: h, w výška a šířka ochozu, x, z vzdálenost jeho osy od středu. */
export const WALK = { h: 7, w: 3.2, x: 22.4, z: 23.4 };
const IX = WALK.x - WALK.w / 2, IZ = WALK.z - WALK.w / 2, OX = WALK.x + WALK.w / 2, OZ = WALK.z + WALK.w / 2;
const HIGH = 18.5; // výška okapu
/** Křídla: půdorys od–do. Severní vyplňuje celou šířku nádvoří, západní na něj navazuje. */
export const WINGS = [{ x0: -IX, x1: IX, z0: -IZ, z1: -9, rise: 7, along: true }, { x0: -IX, x1: -11.8, z0: -9, z1: 1, rise: 5 }];
export const TOWER = { x: 3, z: -9, r: 4.3, h: 32 };

const cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
const lathe = (pts, r) => new THREE.LatheGeometry([[0, 0], ...pts].map(([a, h]) => new THREE.Vector2(a * r, h * r)), 20);
/** Cibulová báň s hrotem, r je poloměr věžičky, výška 2,6 r. */
export const onion = (r) => lathe([[1.22, 0], [1.1, 0.16], [0.72, 0.4], [0.66, 0.5], [0.86, 0.68], [0.94, 0.88], [0.86, 1.1], [0.58, 1.32], [0.3, 1.48], [0.2, 1.62], [0.26, 1.74], [0.3, 1.86], [0.2, 2.02], [0.06, 2.2], [0.03, 2.6], [0, 2.62]], r);

// Okno: rám kolem skla, nic se nepřekrývá, aby to z dálky neproblikávalo.
const FACE = 0.24, GLASS = 0.16;
const frame = (() => {
  const p = [], quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d), X = 0.75, Y = 1.05, x = 0.5, y = 0.8;
  const out = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]], inn = [[-x, -y], [x, -y], [x, y], [-x, y]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = out[i], b = out[j], c = inn[j], d = inn[i];
    quad([...a, FACE], [...b, FACE], [...c, FACE], [...d, FACE]);
    quad([...a, 0], [...b, 0], [...b, FACE], [...a, FACE]);
    quad([...d, FACE], [...c, FACE], [...c, GLASS], [...d, GLASS]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
})();
const glass = new THREE.PlaneGeometry(1, 1.6);
/** Okno na zdi, která se dívá směrem nx, nz. Souřadnice jsou od středu hradu, stavitel už tam stojí. */
function pane(b, glow, x, y, z, nx, nz, lit) {
  const ry = Math.atan2(nx, nz);
  b.add(frame, BAND, x, y, z, 0, ry); (lit ? glow : b).add(glass, lit ? 0xffb85c : 0x3a3f52, x + nx * GLASS, y, z + nz * GLASS, 0, ry);
}

export function palace(b, glow) {
  if (BEZDEZ) return bezdez(b, glow, CASTLE, heightAt);
  const { x, z } = CASTLE, y = heightAt(x, z);
  let k = 0;
  const lit = () => (k++ * 7) % 5 < 2;
  for (const { x0, x1, z0, z1, rise, along } of WINGS) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = along ? z1 - z0 : x1 - x0, d = along ? x1 - x0 : z1 - z0, rot = along ? Math.PI / 2 : 0;
    const shape = (pts) => new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), prism = (pts, depth) => new THREE.ExtrudeGeometry(shape(pts), { depth, bevelEnabled: false });
    const o = 0.6, s = rise / (w / 2), back = along ? 0.4 : 5; // střecha západního křídla zajíždí do severní
    b.at(x + cx, y, z + cz, rot);
    b.add(prism([[-w / 2, -3], [w / 2, -3], [w / 2, HIGH], [0, HIGH + rise], [-w / 2, HIGH]], d), PLASTER, 0, 0, -d / 2);
    b.add(prism([[-w / 2 - o, HIGH - o * s], [0, HIGH + rise], [w / 2 + o, HIGH - o * s], [w / 2 + o, HIGH - o * s + 0.4], [0, HIGH + rise + 0.45], [-w / 2 - o, HIGH - o * s + 0.4]], d + 0.4 + back), SLATE, 0, 0, -d / 2 - back);
    for (const f of [11.25, HIGH - 0.6]) b.box(w + 0.5, 0.32, d + 0.5, BAND, 0, f, 0);
    for (const v of along ? [-0.3, 0.02, 0.32] : [0.1]) b.box(1, 3, 1, PLASTER, w * 0.22, HIGH + rise * 0.75, d * v).box(1.4, 0.25, 1.4, BAND, w * 0.22, HIGH + rise * 0.75 + 1.5, d * v);
    // zeď brzdí o 18 cm dřív, přesně v linii zábradlí, aby se o jeho konec nezastavilo kolo
    addSolid({ x: x + cx, z: z + cz, rot, hw: w / 2 + 0.18, hd: d / 2 + 0.18, top: (lx) => y + HIGH + 0.4 + rise * (1 - Math.min(1, Math.abs(lx) / (w / 2))) });
  }
  b.at(x, y, z); glow.at(x, y, z);
  const UP = [9.6, 12.9, 16.2], ALL = [3, 6.3, ...UP], [N, W] = WINGS; // nad ochozem jsou okna až od prvního patra
  const row = (from, to, levels, at) => { const n = Math.floor((to - from) / 3.1); for (const h of levels) for (let i = 0; i < n; i++) at(from + ((i + 0.5) / n) * (to - from), h); };
  for (const [from, to] of [[W.x1, TOWER.x - 4.6], [TOWER.x + 4.6, IX]]) row(from, to, ALL, (u, h) => { if (h > 7 || Math.abs(u + 6.7) > 1.7) pane(b, glow, u, h, N.z1, 0, 1, lit()); });
  row(N.x0 + 2, N.x1 - 2, UP, (u, h) => pane(b, glow, u, h, N.z0, 0, -1, lit()));
  row(N.z0 + 2, N.z1, UP, (u, h) => { pane(b, glow, N.x1, h, u, 1, 0, lit()); pane(b, glow, N.x0, h, u, -1, 0, lit()); });
  row(W.z0, W.z1, UP, (u, h) => pane(b, glow, W.x0, h, u, -1, 0, lit()));
  row(W.z0, W.z1, ALL, (u, h) => pane(b, glow, W.x1, h, u, 1, 0, lit()));
  row(W.x0, W.x1, ALL, (u, h) => pane(b, glow, u, h, W.z1, 0, 1, lit()));
  pane(b, glow, (W.x0 + W.x1) / 2, HIGH + 1.9, W.z1, 0, 1, true);
  for (const s of [-1, 1]) for (const u of [-1.5, 1.5]) pane(b, glow, s * IX, HIGH + 2.1, (N.z0 + N.z1) / 2 + u, s, 0, u > 0);
  // vchod z nádvoří
  b.box(3, 4, 0.5, BAND, -6.7, 2, N.z1).box(2.2, 3.4, 0.9, 0x4b3021, -6.7, 1.7, N.z1).box(3.4, 0.3, 1.4, STONE, -6.7, 0.1, N.z1 + 0.5);

  // --- věž ---
  const R = TOWER.r, H = TOWER.h, WOOD = 0x7a5536;
  b.at(x + TOWER.x, y, z + TOWER.z); glow.at(x + TOWER.x, y, z + TOWER.z);
  b.add(cyl(R, R * 1.08, H + 3), PLASTER, 0, H / 2 - 1.5, 0).add(cyl(R * 0.88, R * 0.88, 4.2), PLASTER, 0, H + 2, 0);
  for (const f of [11.25, HIGH - 0.6, 26]) b.add(cyl(R * 1.12, R * 1.12, 0.35), BAND, 0, f, 0);
  b.add(cyl(R * 1.28, R * 1.05, 0.9), TRIM, 0, H - 0.3, 0).add(new THREE.TorusGeometry(R * 1.24, 0.1, 5, 24), WOOD, 0, H + 1.5, 0, Math.PI / 2);
  for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; b.box(0.18, 1.4, 0.18, WOOD, Math.cos(a) * R * 1.24, H + 0.8, Math.sin(a) * R * 1.24); }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, nx = Math.round(Math.sin(a)), nz = Math.round(Math.cos(a)), up = H - 2.7;
    const on = (g, c, out, u = 0, v = 0, rz = 0, to = b) => { // tvar kreslený na čelní plochu, u doprava, v nahoru
      to.add(g.clone().rotateZ(rz), c, nx * (R + out) + nz * u, up + v, nz * (R + out) - nx * u, 0, a);
    };
    on(cyl(1.5, 1.5, 0.9, 20).rotateX(Math.PI / 2), 0x24282a, -0.05); on(new THREE.TorusGeometry(1.5, 0.14, 5, 20), 0xe0b04a, 0.4);
    for (let n = 0; n < 12; n += 3) on(new THREE.BoxGeometry(0.14, 0.32, 0.1), 0xe0b04a, 0.45, Math.sin(n * Math.PI / 6) * 1.15, Math.cos(n * Math.PI / 6) * 1.15, -n * Math.PI / 6);
    on(new THREE.BoxGeometry(0.16, 0.8, 0.1), 0xe0b04a, 0.5, -0.28, 0.2, 0.95); on(new THREE.BoxGeometry(0.12, 1.15, 0.1), 0xe0b04a, 0.5, 0.3, 0.42, -0.62);
    glow.box(nx ? 0.6 : 1, 1.8, nx ? 1 : 0.6, 0xffb85c, nx * R * 0.86, H + 2.3, nz * R * 0.86);
    if (nz > 0) for (const h of [7, 14.5, 23]) pane(b, glow, 0, h, R * (h < 10 ? 1.06 : 1.03), 0, 1, true);
  }
  b.add(lathe([[1.3, 0], [1.24, 0.14], [0.86, 0.5], [0.76, 0.62], [0.95, 0.84], [1.02, 1.06], [0.92, 1.3], [0.62, 1.54], [0.46, 1.64], [0, 1.66]], R), COPPER, 0, H + 3.7, 0);
  const T = H + 3.7 + 1.62 * R;
  b.add(cyl(1.7, 1.9, 2.2, 12), COPPER, 0, T + 0.9, 0).add(onion(2), COPPER, 0, T + 1.9, 0).add(new THREE.SphereGeometry(0.4, 8, 6), 0xe0b04a, 0, T + 7.1, 0);
  addSolid({ x: x + TOWER.x, z: z + TOWER.z, r: R * 1.08, top: y + H });
}

/** Vnější líc hradeb: sokl, římsa a okna jako na zámku. */
export function facade(b, glow) {
  if (BEZDEZ) return;
  const { x, z } = CASTLE, y = heightAt(x, z);
  b.at(x, y, z); glow.at(x, y, z);
  for (const [ax, az, bx, bz, nx, nz] of [[-OX, -19.5, -OX, 19.5, -1, 0], [OX, -19.5, OX, 19.5, 1, 0], [-19, -OZ, 19, -OZ, 0, -1], [-19, OZ, -7.5, OZ, 0, 1], [9.5, OZ, 19, OZ, 0, 1]]) {
    const l = Math.hypot(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2, n = Math.floor(l / 3.6);
    for (const [high, up, c] of [[3, -0.6, STONE], [0.35, 6.75, BAND]]) b.box(nx ? 0.5 : l + 1, high, nx ? l + 1 : 0.5, c, cx, up, cz);
    for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * l; pane(b, glow, cx + (nx ? 0 : u), 4, cz + (nx ? u : 0), nx, nz, i % 4 === 1); }
  }
}

const POWER = 0.5; // síla zašlosti: 0 čerstvá omítka, 1 hodně zašlá
const color = (h) => new THREE.Color(h), DAMP = color(0x7a6a50), GRIME = color(0x77766c), SOOT = color(0x8c7a5e), MOSS = color(0x6b6040), VERDIGRIS = color(0x7fa596), DARK = color(0x2f423b);
const AGED = [[PLASTER, BEZDEZ ? 1.8 : 2.4, 'wall'], [TRIM, 3, 'wall'], [SLATE, 2.6, 'roof'], [COPPER, 1.4, 'copper']].map(([c, edge, kind]) => ({ base: color(c), edge, kind }));
const { h } = WALK, MASS = [...(BEZDEZ ? HOUSES : WINGS).map((w) => [w.x0, w.x1, w.z0, w.z1, w.h ?? HIGH]), [-OX, OX, -OZ, -IZ, h], [-OX, -IX, -OZ, OZ, h], [IX, OX, -OZ, OZ, h], [-20, -6.8, IZ, OZ, h], [8.7, 20, IZ, OZ, h]];

/** Je trojúhelník pod zemí nebo přilepený k jiné zdi? */
function buried(p, n, i, y0) {
  if (Math.max(p[i + 1], p[i + 4], p[i + 7]) < Math.min(y0, heightAt(p[i], p[i + 2])) - 1.8) return true;
  const inside = ([x0, x1, z0, z1, top]) => {
    for (let k = i; k < i + 9; k += 3) {
      const x = p[k] + n[i] * 0.1 - CASTLE.x, y = p[k + 1] + n[i + 1] * 0.1 - y0, z = p[k + 2] + n[i + 2] * 0.1 - CASTLE.z;
      if (x < x0 - 0.01 || x > x1 + 0.01 || z < z0 - 0.01 || z > z1 + 0.01 || y > top - 0.07) return false;
    }
    return true;
  };
  return MASS.some(inside);
}

/**
 * Dokončí hrad: špínu zapeče jednou do barev vrcholů a skryté plochy vynechá.
 * Stín vrhá původní hrubý tvar, protože jemně dělený by se kreslil zbytečně dvakrát.
 */
export function finish(b, material) {
  const y0 = heightAt(CASTLE.x, CASTLE.z), group = new THREE.Group(), c = color(0);
  const shade = new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }));
  shade.castShadow = true;
  b.parts = b.parts.map((part) => {
    const a = part.attributes.color.array, aged = AGED.find(({ base }) => Math.abs(base.r - a[0]) + Math.abs(base.g - a[1]) + Math.abs(base.b - a[2]) < 1e-4);
    part.computeBoundingBox();
    const top = part.boundingBox.max.y - y0, g = aged ? new TessellateModifier(aged.edge, 9).modify(part) : part;
    const p = g.attributes.position.array, n = g.attributes.normal.array, col = g.attributes.color.array, keep = [];
    for (let i = 0; i < p.length; i += 9) if (!buried(p, n, i, y0)) keep.push(i);
    if (aged) for (const from of keep) for (let i = from; i < from + 9; i += 3) {
      const x = p[i] + 700, y = p[i + 1] - y0, z = p[i + 2] + 700, u = x + z; // u běží podél zdi
      const big = fbm((x + y * 0.6) / 6, (z - y * 0.8) / 6, 3), fine = noise((x + y) / 1.3, (z - y) / 1.3);
      c.copy(aged.base);
      if (BEZDEZ && aged.kind === 'wall') { // lomové zdivo: světlé vápno, kámen od kamene jiný, dolní zeď špinavější
        const up = p[i + 1] - Math.min(y0, heightAt(p[i], p[i + 2])), stone = noise(p[from] * 3.1 + p[from + 1] * 1.7 + 900, p[from + 2] * 3.1 - p[from + 1] * 2.3 + 900);
        c.lerp(GRIME, (p[i] > CASTLE.x + 25.5 ? 0.75 : 0.42) * smooth(0.42, 0.7, big)).lerp(GRIME, 0.45 * smooth(3, 0, up + fine)).multiplyScalar(0.78 + 0.26 * fine + 0.26 * stone);
        c.toArray(col, i); continue;
      }
      if (aged.kind === 'wall') {
        c.lerp(SOOT, 0.75 * smooth(0.42, 0.72, big) + 0.16 * fine);
        c.lerp(SOOT, 0.6 * smooth(0.5, 0.85, noise(u * 0.85, y * 0.09 + 9)) * smooth(6, 0, top - y)); // stékance od okapu
        c.lerp(DAMP, 0.75 * smooth(3.4, 0.2, y + fine * 1.4)); // vlhká pata
      } else if (aged.kind === 'roof') c.lerp(MOSS, 0.8 * smooth(0.38, 0.68, big) + 0.15 * fine).multiplyScalar(0.86 + 0.25 * fine);
      else c.lerp(VERDIGRIS, 0.55 * smooth(0.4, 0.7, big)).lerp(DARK, 0.5 * smooth(0.5, 0.85, noise(u * 1.2, y * 0.15)));
      c.lerpColors(aged.base, c, POWER).toArray(col, i);
    }
    const out = new THREE.BufferGeometry();
    for (const [name, src] of [['position', p], ['normal', n], ['color', col]]) {
      const to = new Float32Array(keep.length * 9);
      keep.forEach((i, k) => to.set(src.subarray(i, i + 9), k * 9));
      out.setAttribute(name, new THREE.BufferAttribute(to, 3));
    }
    return out;
  }).filter((g) => g.attributes.position.count);
  const mesh = new THREE.Mesh(b.geometry(), material); mesh.receiveShadow = true;
  return group.add(mesh, shade);
}

// Modely ptáků. Každý má dvě polohy, v klidu a v letu, mezi nimi přechází shader. Ten také mává křídly.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';
import { clamp } from './utils.js';

const UP = new THREE.Vector3(0, 1, 0);
const ball = (r, x, y, z, detail = 1) => new THREE.IcosahedronGeometry(r, detail).scale(x, y, z);
/** Kuželový článek z bodu a do bodu c. */
function limb(b, a, c, r0, r1, color, n = 5) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...c), l = from.distanceTo(to), q = new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize());
  b.add(new THREE.CylinderGeometry(r1, r0, l, n).applyQuaternion(q), color, ...from.add(to).multiplyScalar(0.5).toArray());
}
/** Plochý čtyřúhelník s horní a spodní barvou. */
function panel(b, p, top, under, side = 1, out = UP) {
  const v = p.map((a) => new THREE.Vector3(...a));
  for (const [i, color] of [[1, top], [-1, under]]) {
    const order = i * side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((k) => v[k].clone().addScaledVector(out, i * 0.004).toArray()), 3));
    g.computeVertexNormals(); b.add(g, color);
  }
}

/** root: rameno, rows: [vzdálenost od ramene, přední a zadní hrana, horní a spodní barva dílu dál], rest: kde leží složené křídlo. */
function wings(part, fly, { root, wrist, rows, tips = [], rest }) {
  const span = Math.max(...rows.map((r) => r[0]), ...tips.map((t) => t[2]));
  for (const s of [-1, 1]) part([root[0], root[1], wrist, 0], (b) => {
    const out = fly ? UP : new THREE.Vector3(s, 0, 0);
    // složené křídlo leží podél boku, rozpětí míří dozadu
    const at = (d, z) => (fly ? [s * (root[0] + d), root[1], root[2] + z] : [s * (rest.x - 0.02 * d / span), rest.y - z * rest.h, rest.z - d / span * rest.l]);
    for (let i = 0; i + 1 < rows.length; i++) { const [d, f, r, top, under] = rows[i], [e, g, h] = rows[i + 1]; panel(b, [at(d, f), at(e, g), at(e, h), at(d, r)], top, under, s, out); }
    for (const [d, z, e, y, w, color] of tips) panel(b, [at(d, z + w), at(e, y + w * 0.5), at(e, y - w * 0.4), at(d, z - w)], color, color, s, out);
  });
}

/** Tutéž kresbu udělá dvakrát, vrcholy si proto odpovídají. aWing: rameno x a y, délka předloktí, váha krku.
 * Krk s kloubem má v x a y jeho polohu z a y, noha stranu, výšku kyčle a −1. */
function morph(draw) {
  const [rest, air] = [0, 1].map((fly) => {
    const parts = [];
    draw((rig, fill) => {
      const b = new Builder(); fill(b);
      const g = b.geometry(), n = g.attributes.position.count, a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) a.set(typeof rig === 'function' ? rig(g.attributes.position.getY(i)) : rig, i * 4);
      g.setAttribute('aWing', new THREE.BufferAttribute(a, 4)); parts.push(g);
    }, fly);
    return mergeGeometries(parts);
  });
  rest.setAttribute('aFly', air.attributes.position);
  return rest;
}
const BODY = [0, 0, 0, 0], NECK = [0, 0, 0, 1];

/** Zpěvný ptáček asi 20 cm dlouhý: hřbet, břicho, hlava, tváře, křídla a pruh na nich, zobák. */
const small = ({ back, belly, head, cheek = head, wing, bar = wing, bill }) => morph((part, fly) => {
  const p = (rest, air) => (fly ? air : rest), y = p(0.075, 0.06), tilt = p(-0.5, 0), joint = [0.05, 0.1, 0, 1];
  part(BODY, (b) => {
    b.add(ball(0.046, 0.9, 0.9, 1.55, 2).rotateX(tilt), back, 0, y, 0).add(ball(0.04, 0.95, 0.85, 1.5).rotateX(tilt), belly, 0, y - 0.012, 0.014);
    for (const s of [-1, 1]) limb(b, [s * 0.016, p(0.045, 0.045), p(-0.005, -0.04)], [s * 0.016, p(0, 0.04), p(0.005, -0.07)], 0.004, 0.003, 0x3a2e26, 3);
    const t = p(0.045, 0.06), u = p(0.012, 0.06);
    for (const s of [1, -1]) panel(b, [[-0.014, t, -0.05], [0.014, t, -0.05], [0.024, u, -0.145], [-0.024, u, -0.145]], wing, wing, s);
  });
  part(joint, (b) => {
    const h = p(0.128, 0.07), z = p(0.045, 0.085);
    b.add(ball(0.032, 0.95, 0.95, 1.05, 2), head, 0, h, z).add(new THREE.ConeGeometry(0.009, 0.034, 5), bill, 0, h - 0.002, z + 0.044, 1.57);
    for (const s of [-1, 1]) b.add(ball(0.017, 0.7, 0.8, 1.1), cheek, s * 0.021, h - 0.004, z + 0.008).add(ball(0.0055, 1, 1, 1, 0), 0x0c0a09, s * 0.028, h + 0.008, z + 0.018);
  });
  wings(part, fly, { root: [0.03, 0.075, 0.03], wrist: 0.06, rest: { x: 0.043, y: 0.082, z: 0.035, h: 0.6, l: 0.115 }, rows: [[0, 0.02, -0.045, wing, belly], [0.05, 0.03, -0.045, bar, belly], [0.075, 0.03, -0.04, wing, wing], [0.15, -0.015, -0.035, wing, wing]] });
});

export const BIRDS = {
  kos: () => small({ back: 0x1d1b1c, belly: 0x262324, head: 0x1d1b1c, wing: 0x171516, bill: 0xf09a20 }),
  sykora: () => small({ back: 0x6f8a4a, belly: 0xf2cf3a, head: 0x15181c, cheek: 0xf6f4ec, wing: 0x55708c, bar: 0xe8ecec, bill: 0x24221f }),
  penkava: () => small({ back: 0x7c5640, belly: 0xd08a6c, head: 0x6c8296, cheek: 0xc8826a, wing: 0x2d2724, bar: 0xf4f0e6, bill: 0x6e7884 }),
  // y míří od kmene, z nahoru po kmeni
  datel: () => morph((part, fly) => {
    const p = (rest, air) => (fly ? air : rest), K = 0x17171a, W = 0xeeeae0, R = 0xd02a24, y = p(0.07, 0.07);
    part(BODY, (b) => {
      b.add(ball(0.052, 0.95, 0.9, 1.75, 2), K, 0, y + 0.006, 0).add(ball(0.046, 0.95, 0.85, 1.7), 0xe6dccb, 0, y - 0.012, 0.012).add(ball(0.034, 0.95, 0.8, 1.1), R, 0, y - 0.022, -0.065);
      for (const s of [-1, 1]) { panel(b, [[-0.02, y - 0.005, -0.07], [0.02, y - 0.005, -0.07], [0.012, p(0.008, 0.065), -0.19], [-0.012, p(0.008, 0.065), -0.19]], K, K, s); limb(b, [s * 0.025, 0.04, 0.02], [s * 0.035, p(0, 0.035), p(0.035, -0.03)], 0.006, 0.004, 0x5a554e, 3); }
    });
    part([0.075, 0.08, 0, 1], (b) => {
      const h = p(0.1, 0.075), z = p(0.115, 0.125);
      b.add(ball(0.035, 0.92, 0.95, 1.1, 2), K, 0, h, z).add(ball(0.024, 1, 0.8, 0.8), R, 0, h + 0.016, z - 0.022);
      limb(b, [0, h - 0.012, z + 0.02], [0, p(0.002, 0.07), z + p(0.036, 0.095)], 0.011, 0.003, 0x3c3b3a, 5);
      for (const s of [-1, 1]) b.add(ball(0.018, 0.6, 0.8, 1.1), W, s * 0.024, h - 0.004, z + 0.006).add(ball(0.006, 1, 1, 1, 0), 0x8a1c18, s * 0.033, h + 0.006, z + 0.014);
    });
    wings(part, fly, { root: [0.035, 0.09, 0.04], wrist: 0.08, rest: { x: 0.05, y: 0.095, z: 0.045, h: 0.55, l: 0.16 }, rows: [[0, 0.03, -0.055, W, 0xb8b4aa], [0.045, 0.035, -0.055, K, 0xb8b4aa], [0.09, 0.04, -0.05, W, W], [0.11, 0.04, -0.05, K, 0x4a484a], [0.2, -0.01, -0.04, K, K]] });
  }),
  postolka: () => morph((part, fly) => {
    const p = (rest, air) => (fly ? air : rest), C = 0xa8562e, L = 0xd9b78c, G = 0x7d8894, K = 0x2c2624;
    part(BODY, (b) => {
      b.add(ball(0.05, 0.9, 0.88, 2.1, 2), C, 0, 0, 0).add(ball(0.043, 0.95, 0.8, 1.9), L, 0, -0.014, 0.02).add(ball(0.036, 0.95, 0.95, 1.1), G, 0, 0.012, 0.125).add(new THREE.ConeGeometry(0.01, 0.028, 4), K, 0, 0.004, 0.17, 1.9);
      for (let i = -2; i <= 2; i++) { const a = i * 0.13, x = Math.sin(a), f = (r) => -0.08 - r * Math.cos(a), w = 0.018; for (const [r0, r1, c] of [[0, 0.15, G], [0.15, 0.185, K]]) panel(b, [[x * r0 - w, i * 0.001, f(r0)], [x * r0 + w, i * 0.001, f(r0)], [x * r1 + w, i * 0.001, f(r1)], [x * r1 - w, i * 0.001, f(r1)]], c, c === K ? K : 0xb9bcbc); }
    });
    wings(part, fly, { root: [0.03, 0.015, 0.05], wrist: 0.14, rest: { x: 0.052, y: 0.03, z: 0.06, h: 0.6, l: 0.22 }, rows: [[0, 0.035, -0.08, C, L], [0.14, 0.055, -0.075, 0x6a3a26, 0xe0c8a4], [0.25, 0.02, -0.075, K, 0x9a8a78], [0.36, -0.05, -0.085, K, K]] });
  }),
  cap: () => morph((part, fly) => {
    const p = (rest, air) => (fly ? air : rest), W = 0xf1ede3, K = 0x1b1a1c, R = 0xd8402a, tilt = p(-0.3, 0), joint = [0.17, 0.68];
    part(BODY, (b) => {
      b.add(ball(0.125, 0.85, 0.9, 1.9, 2).rotateX(tilt), W, 0, 0.62, 0).add(ball(0.06, 1.1, 0.4, 1.9).rotateX(tilt), p(K, W), 0, p(0.58, 0.63), -0.2);
    });
    for (const s of [-1, 1]) part([s, 0.56, -1, 0], (b) => {
      const x = s * 0.05, knee = [x, p(0.29, 0.585), p(-0.03, -0.38)], foot = [x, p(0.01, 0.575), p(0, -0.66)];
      limb(b, [x, p(0.56, 0.59), p(0, -0.14)], knee, 0.017, 0.012, R, 5); limb(b, knee, foot, 0.013, 0.01, R, 5);
      for (const t of [-0.5, 0, 0.5]) limb(b, foot, [x + Math.sin(t) * 0.07, p(0.005, 0.57), p(Math.cos(t) * 0.08, -0.74)], 0.008, 0.004, R, 3);
    });
    const bones = p([[0, 0.68, 0.17], [0, 0.8, 0.23], [0, 0.93, 0.22], [0, 1.03, 0.24]], [[0, 0.63, 0.18], [0, 0.635, 0.31], [0, 0.63, 0.44], [0, 0.63, 0.55]]);
    bones.slice(1).forEach((c, i) => part((y) => [...joint, 0, clamp((y - 0.66) / 0.34)], (b) => { limb(b, bones[i], c, 0.056 - i * 0.01, 0.046 - i * 0.01, W, 7); b.add(ball(0.047 - i * 0.009, 1, 1, 1), W, ...c); }));
    part([...joint, 0, 1], (b) => {
      const [, y, z] = bones[3];
      b.add(ball(0.045, 0.9, 0.9, 1.3), W, 0, y + 0.012, z + 0.025); limb(b, [0, y + 0.008, z + 0.07], [0, y - 0.03, z + 0.29], 0.021, 0.004, R, 6);
      for (const s of [-1, 1]) b.add(ball(0.011, 0.7, 1, 1.3, 0), K, s * 0.036, y + 0.018, z + 0.05);
    });
    wings(part, fly, { root: [0.07, 0.67, 0.08], wrist: 0.42, rest: { x: 0.112, y: 0.62, z: 0.17, h: 0.5, l: 0.46 },
      rows: [[0, 0.11, -0.08, W, W], [0.42, 0.16, -0.07, W, W], [0.72, 0.08, -0.08, K, K], [0.86, 0.03, -0.08, K, K]],
      tips: [[0.42, -0.14, 0.7, -0.14, 0.075, K], [0, -0.15, 0.42, -0.14, 0.075, K], [0.84, 0.015, 1.02, 0, 0.02, K], [0.83, -0.03, 1, -0.06, 0.02, K], [0.81, -0.075, 0.95, -0.12, 0.02, K]] });
  }),
  kane: () => morph((part) => {
    const C = 0x5a4130;
    part(BODY, (b) => {
      b.add(ball(0.09, 0.9, 0.85, 2.3, 2), C, 0, 0, 0).add(ball(0.07, 0.95, 0.7, 1.7), 0xa98a66, 0, -0.03, 0.05);
      b.add(ball(0.055, 0.95, 0.9, 1.15), 0x4e3828, 0, 0.02, 0.23).add(new THREE.ConeGeometry(0.018, 0.05, 4), 0xd9b23c, 0, 0.005, 0.3, 1.9);
      for (let i = -2; i <= 2; i++) { const a = i * 0.17, x = Math.sin(a), c = Math.cos(a); panel(b, [[x * 0.05 - 0.02, i * 0.001, -0.15], [x * 0.05 + 0.02, i * 0.001, -0.15], [x * 0.3 + 0.03, i * 0.001, -0.14 - c * 0.24], [x * 0.3 - 0.03, i * 0.001, -0.14 - c * 0.24]], 0x6d4d36, 0xbfa582); }
    });
    wings(part, 1, { root: [0.05, 0.02, 0.06], wrist: 0.27,
      rows: [[0, 0.07, -0.16, C, 0x94785a], [0.13, 0.09, -0.16, C, 0xac9270], [0.27, 0.12, -0.14, 0x553c2b, 0xc2ab8a], [0.41, 0.09, -0.11, 0x45311f, 0x4a372a], [0.46, 0.07, -0.08, 0x3a2a20, 0x3a2a20]],
      tips: [[0.44, 0.06, 0.6, 0.06, 0.018, 0x2e221b], [0.44, 0.025, 0.61, 0.0, 0.018, 0x2e221b], [0.44, -0.012, 0.58, -0.055, 0.018, 0x2e221b], [0.43, -0.048, 0.53, -0.1, 0.018, 0x2e221b]] });
  }),
  hejno: () => morph((part) => {
    const C = 0x35312f;
    part(BODY, (b) => {
      b.add(ball(0.04, 0.9, 0.85, 2.1), C).add(ball(0.027, 1, 0.95, 1.1), C, 0, 0.008, 0.09).add(new THREE.ConeGeometry(0.009, 0.035, 4), 0x8a7440, 0, 0.004, 0.13, 1.57);
      panel(b, [[-0.015, 0, -0.06], [0.015, 0, -0.06], [0.03, 0, -0.15], [-0.03, 0, -0.15]], C, C);
    });
    wings(part, 1, { root: [0.02, 0.012, 0.03], wrist: 0.09, rows: [[0, 0.03, -0.055, C, 0x564e48], [0.09, 0.045, -0.05, C, 0x4a433e], [0.21, -0.02, -0.045, C, C]] });
  }),
  volavka: () => morph((part, fly) => {
    const G = 0x7f8a96, L = 0xd9d8d2, D = 0x2b3038, Y = 0x8d8152, B = 0xd8a040;
    const p = (rest, air) => (fly ? air : rest);
    part(BODY, (b) => {
      const tilt = p(-0.55, 0);
      b.add(ball(0.105, 0.85, 0.9, 2.1, 2).rotateX(tilt), G, 0, 0.62, 0).add(ball(0.075, 0.85, 0.75, 1.9).rotateX(tilt), L, 0, p(0.6, 0.585), p(0.05, 0.03)).add(ball(0.05, 1.1, 0.4, 2).rotateX(tilt), G, 0, p(0.53, 0.63), -0.2);
      for (const s of [-1, 1]) {
        limb(b, [s * 0.045, p(0.56, 0.58), p(-0.02, -0.14)], [s * 0.045, p(0.3, 0.575), p(-0.05, -0.36)], 0.016, 0.011, Y, 4);
        limb(b, [s * 0.045, p(0.3, 0.575), p(-0.05, -0.36)], [s * 0.045, p(0.01, 0.565), p(0, -0.62)], 0.012, 0.009, Y, 4);
        for (const t of [-0.5, 0, 0.5]) limb(b, [s * 0.045, p(0.01, 0.565), p(0, -0.62)], [s * 0.045 + Math.sin(t) * 0.07, p(0.005, 0.56), p(Math.cos(t) * 0.08, -0.7)], 0.007, 0.004, Y, 3);
      }
    });
    // krk: v klidu do esíčka vzhůru, v letu složený mezi rameny
    const bones = p([[0, 0.7, 0.13], [0, 0.82, 0.2], [0, 0.95, 0.14], [0, 1.07, 0.16]], [[0, 0.63, 0.15], [0, 0.58, 0.27], [0, 0.66, 0.24], [0, 0.69, 0.31]]);
    const head = bones[3];
    bones.slice(1).forEach((c, i) => part((y) => [0, 0, 0, clamp((y - 0.7) / 0.37)], (b) => { limb(b, bones[i], c, 0.044 - i * 0.008, 0.036 - i * 0.008, i ? L : 0xb9bdc0, 7); b.add(ball(0.037 - i * 0.007, 1, 1, 1), i ? L : 0xb9bdc0, ...c); }));
    part(NECK, (b) => {
      const [, y, z] = head;
      b.add(ball(0.036, 0.85, 0.85, 1.6), 0xeeece4, 0, y + 0.01, z + 0.03);
      limb(b, [0, y + 0.005, z + 0.07], [0, y - 0.01, z + 0.24], 0.018, 0.003, B, 5);
      for (const s of [-1, 1]) { limb(b, [s * 0.02, y + 0.028, z + 0.05], [s * 0.012, y + p(0.01, 0.02), z - 0.13], 0.011, 0.003, D, 4); b.add(ball(0.007, 1, 1, 1, 0), 0xe8c030, s * 0.03, y + 0.013, z + 0.058); }
    });
    wings(part, fly, { root: [0.06, 0.66, 0.06], wrist: 0.4, rest: { x: 0.1, y: 0.61, z: 0.13, h: 0.42, l: 0.4 },
      rows: [[0, 0.09, -0.2, G, 0x8f98a0], [0.2, 0.12, -0.21, G, 0x8f98a0], [0.4, 0.15, -0.19, 0x5a636e, 0x6a727b], [0.62, 0.11, -0.17, D, 0x3a4048], [0.78, 0.04, -0.12, D, D]],
      tips: [[0.76, 0.02, 0.92, -0.02, 0.022, D], [0.75, -0.03, 0.89, -0.08, 0.022, D], [0.73, -0.08, 0.83, -0.14, 0.022, D]] });
  }),
  kachna: () => morph((part, fly) => {
    const p = (rest, air) => (fly ? air : rest);
    part(BODY, (b) => b.add(new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 0.65, 1.35), 0x8d7a62, 0, 0.07, 0).add(new THREE.ConeGeometry(0.09, 0.2, 5), 0x6e5d49, 0, p(0.14, 0.09), -0.28, p(-1.1, -1.5)));
    part(NECK, (b) => b.add(new THREE.CylinderGeometry(0.05, 0.07, 0.17, 6), 0xe8e2d2, 0, p(0.21, 0.13), p(0.2, 0.27), p(0, 1.1)).add(new THREE.SphereGeometry(0.095, 8, 6), 0x1f5b3a, 0, p(0.33, 0.18), p(0.22, 0.39)).box(0.07, 0.03, 0.13, 0xe0a030, 0, p(0.32, 0.17), p(0.34, 0.51)));
    wings(part, fly, { root: [0.1, 0.14, 0.07], wrist: 0.22, rest: { x: 0.165, y: 0.13, z: 0.13, h: 0.35, l: 0.32 },
      rows: [[0, 0.08, -0.15, 0x7a6853, 0xd8d0c0], [0.12, 0.1, -0.14, 0x6f7f9c, 0xd8d0c0], [0.24, 0.11, -0.1, 0x6e5d49, 0xb8ac98], [0.4, 0.05, -0.04, 0x54473a, 0x8a7c6a], [0.52, -0.03, -0.05, 0x54473a, 0x54473a]] });
  }),
};

/** aPose: úhel v rameni, ohyb v zápěstí, roztažení křídel, natažení krku. */
export function birdMaterials() {
  const bend = (s) => {
    s.vertexShader = 'attribute vec3 aFly; attribute vec4 aWing; attribute vec4 aPose;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed = mix(position, aFly, aPose.z);
      if (aWing.z > 0.0) {
        float side = sign(transformed.x), d = max(abs(transformed.x) - aWing.x, 0.0), arm = min(d, aWing.z), hand = d - arm;
        float a = aPose.x*aPose.z, h = a + aPose.y*aPose.z, lift = transformed.y - aWing.y;
        transformed.x = side*(abs(transformed.x) - d + arm*cos(a) + hand*cos(h));
        transformed.y = aWing.y + lift + arm*sin(a) + hand*sin(h);
      }
      if (aWing.z < 0.0) transformed.z -= aPose.x*aWing.x*(1.0 - aPose.z)*(transformed.y - aWing.y);
      if (aWing.w > 0.0 && aWing.y > 0.0) { // hlava se sklání (−) a zvrací (+) kolem kloubu
        float t = aPose.w*aWing.w*(1.0 - aPose.z), c = cos(t), s = sin(t); vec2 r = transformed.yz - aWing.yx;
        transformed.yz = aWing.yx + vec2(r.x*c + r.y*s, r.y*c - r.x*s);
      } else { transformed.y += aWing.w*aPose.w*0.13; transformed.z -= aWing.w*(1.0 - aWing.w)*aPose.w*0.12; }`);
  };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6, flatShading: true });
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = depth.onBeforeCompile = bend;
  return { material, depth };
}

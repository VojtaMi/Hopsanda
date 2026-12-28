export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Ohne kyčel a koleno tak, aby chodidlo leželo ve vzdálenosti f dopředu a d dolů. */
export function legIK(leg, f, d, A, len) {
  const c = clamp(Math.hypot(f, d), Math.abs(len - A) + 0.02, A + len - 0.004);
  leg.hip.rotation.x = -Math.atan2(f, d) - Math.acos(clamp((A * A + c * c - len * len) / (2 * A * c), -1, 1));
  leg.knee.rotation.x = Math.PI - Math.acos(clamp((A * A + len * len - c * c) / (2 * A * len), -1, 1));
}

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; }
  return s / n;
}

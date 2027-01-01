// Modely vozů. Jede se směrem +z, kolejnice jsou ve výšce 0. Každý vůz: long délka, bogie půlka rozvoru, top(stranou, podél) výška, na které se dá stát, doors kde má dveře.
import * as THREE from 'three';
import { Builder } from './builder.js';

const DARK = 0x2a2826, W = 1.36;
const rod = (r, l, n = 8) => new THREE.CylinderGeometry(r, r, l, n);
const lamp = (r) => rod(r, 0.1, 12).rotateX(Math.PI / 2);
/** Protáhne obrys z boku [podél, výška] na šířku w. */
const side = (points, w) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(w / 2, 0, 0);
/** Protáhne obrys zepředu [stranou, výška] na délku l. */
const along = (points, l) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2);

function chassis(b, L, bogie) {
  const wheel = rod(0.42, 0.12, 12).rotateZ(Math.PI / 2);
  for (const t of [-1, 1]) {
    b.box(1.9, 0.3, 2.7, DARK, 0, 0.58, t * bogie);
    for (const k of [-0.95, 0.95]) for (const s of [-0.78, 0.78]) b.add(wheel, 0x3b3835, s, 0.62, t * bogie + k);
    for (const s of [-0.85, 0.85]) b.add(new THREE.CylinderGeometry(0.17, 0.1, 0.4, 8).rotateX(t * Math.PI / 2), DARK, s, 0.95, t * (L / 2 + 0.2));
  }
}
const arch = (w, eave, top) => Array.from({ length: 9 }, (_, i) => { const x = (i / 4 - 1) * w; return [x, top - (top - eave) * (x / w) ** 2]; });
const start = () => [new Builder().at(0, 0, 0), new Builder().at(0, 0, 0)];
const done = (b, glow, o) => ({ body: b.geometry(), glow: glow.parts.length ? glow.geometry() : null, ...o });

/** Motorový vůz podle řady 810: červený s krémovým pásem, kabina na obou koncích, jen dvě nápravy. */
function railcar() {
  const [b, glow] = start(), RED = 0xa3222a, DEEP = 0x86191f, CREAM = 0xeadcae, ROOF = 0x9c9a86, GLASS = 0x161c20, FRAME = 0xa9a8a2, YELLOW = 0xe6b31e;
  const long = 12.8, L = long - 0.5, F = L / 2, wall = W + 0.015;
  b.box(W * 2, 2.2, L, RED, 0, 1.95, 0).box(wall * 2, 0.64, L + 0.03, CREAM, 0, 1.75, 0);
  const vault = [[-W - 0.05, 3.02], ...arch(W, 3.2, 3.72), [W + 0.05, 3.02]];
  b.add(along(vault, L - 1), ROOF);
  b.box(0.7, 0.16, 1.1, 0x8a8877, 0, 3.72, -1.8).box(0.5, 0.14, 0.7, 0x8a8877, 0, 3.72, 2.2).add(rod(0.09, 0.35), DARK, 0.5, 3.72, 0.4);
  // spodek: nádrže, motor pod červeným krytem, dvě nápravy
  b.box(2.3, 0.22, L - 1.2, DARK, 0, 0.8, 0).box(2.5, 0.42, 2.5, DEEP, 0, 0.68, -0.5).add(rod(0.25, 1.9).rotateZ(Math.PI / 2), 0x4a4742, 0, 0.56, 1.5).box(2.2, 0.4, 1.2, 0x35322f, 0, 0.6, -2.5);
  const wheel = rod(0.44, 0.12, 14).rotateZ(Math.PI / 2);
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) b.add(wheel, 0x3b3835, s * 0.78, 0.64, e * 3.9).box(0.14, 0.34, 1.3, DARK, s * 0.98, 0.7, e * 3.9);
    // čelo: klenutý červený štít, dvě velká okna, dvojice světel a zúžený spodek se žlutým pluhem
    b.add(along(vault, 0.58), RED, 0, 0, e * (F - 0.22));
    b.box(0.72, 0.3, 0.05, DARK, 0, 3.26, e * (F + 0.07)); for (const x of [-0.16, 0.16]) glow.add(lamp(0.1), 0xfff0c8, x, 3.26, e * (F + 0.07));
    for (const s of [-1, 1]) {
      b.box(1.2, 0.94, 0.04, FRAME, s * 0.66, 2.6, e * (F + 0.01)).box(1.12, 0.86, 0.06, GLASS, s * 0.66, 2.6, e * (F + 0.015));
      b.box(0.03, 0.62, 0.03, DARK, s * 0.5, 2.7, e * (F + 0.06), 0, 0, s * 0.5); // stěrač
      b.box(0.66, 0.32, 0.14, CREAM, s * 0.96, 1.78, e * (F + 0.05));
      glow.add(lamp(0.115), 0xfff0c8, s * 0.81, 1.78, e * (F + 0.1)); b.add(lamp(0.115), 0x5e1414, s * 1.11, 1.78, e * (F + 0.1));
      b.add(rod(0.09, 0.4).rotateX(Math.PI / 2), DARK, s * 0.88, 1.08, e * (F + 0.16)).add(rod(0.25, 0.07, 12).rotateX(Math.PI / 2), 0x35373a, s * 0.88, 1.08, e * (F + 0.38));
    }
    b.add(along([[-1.3, 0.9], [-0.95, 0.4], [0.95, 0.4], [1.3, 0.9]], 0.3), RED, 0, 0, e * (F - 0.16)).add(along([[-1.02, 0.5], [-0.95, 0.4], [0.95, 0.4], [1.02, 0.5]], 0.34), YELLOW, 0, 0, e * (F - 0.16));
    b.box(0.16, 0.34, 0.2, DARK, 0, 1.02, e * (F + 0.1));
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { // okna s vyklápěcí horní částí
      const z = -3.3 + i * 1.32;
      b.box(0.03, 0.96, 1.16, FRAME, s * W, 2.56, z); glow.box(0.05, 0.84, 1.04, 0xffc98a, s * (W + 0.002), 2.56, z); b.box(0.07, 0.05, 1.04, FRAME, s * W, 2.76, z);
    }
    for (const e of [-1, 1]) {
      b.box(0.06, 2.16, 0.84, DEEP, s * wall, 1.94, e * 4.62).box(0.09, 0.98, 0.42, GLASS, s * wall, 2.48, e * 4.62); glow.box(0.1, 0.86, 0.3, 0xd9a672, s * wall, 2.48, e * 4.62);
      b.box(0.05, 0.96, 0.46, GLASS, s * W, 2.54, e * 5.6).box(0.08, 0.34, 0.14, DARK, s * (W + 0.1), 2.35, e * 5.98); // okno kabiny a zrcátko
      b.box(0.3, 0.06, 0.84, YELLOW, s * 1.2, 0.56, e * 4.62);
    }
  }
  return done(b, glow, { long, bogie: 3.9, doors: [-4.62, 4.62], top: (x) => 3.72 - 0.32 * (x / W) ** 2 });
}

/** Půlka bateriové jednotky: zelená přechází do tmavě modré, bílý rám čela, žlutý pluh a na střeše modré skříně s bateriemi. */
function bemu() {
  const [b, glow] = start(), WHITE = 0xe9eded, NAVY = 0x16307a, GREEN = 0x1fa548, LIME = 0x46c46a, GLASS = 0x12181d, GEAR = 0x23508f, YELLOW = 0xf0b020;
  const long = 14.4, L = long - 0.4, F = L / 2, B = -L / 2, IN = W * 2 + 0.03;
  const slant = (y) => F - Math.max(0, y - 1.25) * 0.36; // kde je v této výšce čelo
  b.add(side([[B + 0.04, 0.5], [F - 0.2, 0.5], [F, 0.8], [F, 1.25], [slant(3.1), 3.1], [slant(3.1) - 0.35, 3.38], [B + 0.04, 3.38]], W * 2), WHITE);
  // boky: modrý spodek, bílá linka, zelená a u přechodu do druhého vozu modrá
  b.add(side([[B, 0.49], [F - 0.55, 0.49], [F - 0.9, 0.98], [B, 0.98]], IN), NAVY);
  b.add(side([[B, 1.16], [F - 0.8, 1.16], [F - 0.84, 1.3], [B, 1.3]], IN), NAVY);
  b.add(side([[-2.9, 1.3], [F - 0.84, 1.3], [F - 1.3, 2.96], [-2.9, 2.96]], IN), GREEN);
  b.add(side([[B, 1.3], [-2.9, 1.3], [-2.9, 2.96], [B, 2.96]], IN), NAVY);
  b.add(side([[F - 1.75, 1.85], [F - 1.02, 1.85], [F - 1.2, 2.82], [F - 1.62, 2.82]], IN + 0.02), GLASS); // boční okno kabiny
  // čelo: mezi bílými sloupky zelená, sklo a modrý vršek
  const lean = Math.atan(0.36), panel = (y0, y1, w, color, lift) => b.box(w, (y1 - y0) / Math.cos(lean), 0.05, color, 0, (y0 + y1) / 2, slant((y0 + y1) / 2) + lift, -lean);
  panel(1.27, 1.72, 1.8, GREEN, 0.01); panel(1.72, 2.72, 1.8, GLASS, 0.015); panel(2.72, 3.1, 1.8, NAVY, 0.01);
  b.box(1.8, 0.4, 0.05, 0x24282c, 0, 1.05, F + 0.01).box(0.5, 0.3, 0.35, DARK, 0, 0.92, F + 0.15);
  b.box(2.5, 0.3, 0.5, NAVY, 0, 0.55, F - 0.12).box(2.4, 0.13, 0.6, YELLOW, 0, 0.36, F - 0.08);
  for (const s of [-1, 1]) {
    b.box(0.3, 0.42, 0.05, GLASS, s * 1.12, 1.03, F + 0.01); glow.box(0.17, 0.2, 0.05, 0xf4f8ff, s * 1.12, 1.07, F + 0.03);
    const wall = s * (W + 0.02);
    for (const z of [4.55, 1.7, 0.85, 0, -0.85, -3.5, -4.5, -5.5]) { b.box(0.03, 1.12, 0.66, GLASS, wall, 2.2, z); glow.box(0.04, 0.92, 0.46, 0xe9c48c, wall, 2.22, z); }
    for (const z of [3.1, -2.05]) { // dvoukřídlé dveře
      b.box(0.05, 2.2, 1.35, NAVY, wall, 1.85, z);
      for (const k of [-0.32, 0.32]) { b.box(0.07, 1.4, 0.44, GLASS, wall, 2.1, z + k); glow.box(0.08, 1.1, 0.28, 0xc9a877, wall, 2.15, z + k); }
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) if (j === 0 || j === 4 || i === 3) b.box(0.03, 0.17, 0.17, LIME, s * (W + 0.012), 1.45 + j * 0.34, -1.2 + i * 0.42, Math.PI / 4); // světlejší vzor u přechodu barev
  }
  glow.add(lamp(0.11), 0xf4f8ff, 0, 2.93, slant(2.93) + 0.06);
  // technika na střeše, vršek je skoro rovný, ať se po něm dá chodit
  const end = slant(3.1) - 0.7;
  b.add(side([[B + 0.1, 3.36], [end, 3.36], [end - 0.35, 3.66], [B + 0.1, 3.66]], 1.9), NAVY);
  for (let z = B + 1, i = 0; z < end - 1.2; z += 1.75, i++) {
    b.box(2.1 + (i % 2) * 0.16, 0.34, 1.5, i % 3 === 1 ? 0x2f65a8 : GEAR, 0, 3.55, z);
    b.box(1.3, 0.03, 1, 0x1b3c70, 0, 3.725, z);
    if (i % 3 === 2) b.box(0.1, 0.1, 0.5, 0xd2542c, 0.8, 3.7, z + 0.87);
  }
  chassis(b, L - 0.9, 4.6);
  for (let i = 0; i < 4; i++) b.box(i % 2 ? 2.1 : 2.3, i % 2 ? 2.3 : 2.45, 0.17, i % 2 ? 0x1b1e21 : 0x2c3236, 0, 2.05, B - 0.06 - i * 0.16); // měch k druhému vozu
  return done(b, glow, { long, bogie: 4.6, doors: [-2.05, 3.1], top: (x, z) => z < end - 0.2 ? 3.72 : z < slant(3.1) - 0.3 ? 3.38 : Math.max(1.25, Math.min(3.1, 1.25 + (F - z) / 0.36)) });
}

/** Posunovací dieselová lokomotiva: nízká kapota vpředu, vysoká kabina vzadu. */
function diesel() {
  const [b, glow] = start(), RED = 0x9c2b1f, YELLOW = 0xe0ac2c, ROOF = 0x55534e, long = 11, L = long - 0.5;
  b.box(2.72, 0.4, L, DARK, 0, 1.05, 0).box(2.76, 0.12, L + 0.02, YELLOW, 0, 1.28, 0).box(2, 0.5, 3, 0x35322f, 0, 0.72, 0);
  b.box(1.9, 1.65, 6.6, RED, 0, 2.15, 1.6).box(1.94, 0.18, 6.62, YELLOW, 0, 2.05, 1.6).box(1.7, 0.1, 6.4, ROOF, 0, 3, 1.6);
  b.box(2.66, 2.1, 2.5, RED, 0, 2.38, -3).box(2.68, 0.18, 2.52, YELLOW, 0, 2.05, -3).box(2.8, 0.22, 2.8, ROOF, 0, 3.55, -3);
  b.add(rod(0.16, 0.5), DARK, 0, 3.2, 0.6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) b.box(0.04, 0.9, 0.7, 0x5d1f18, s * 0.96, 2.5, -0.9 + i * 1.15);
    b.box(0.05, 0.72, 1.7, 0x1d2428, s * 1.33, 2.85, -3);
    for (const z of [-1.74, -4.26]) b.box(0.62, 0.7, 0.05, 0x1d2428, s * 0.85, 2.9, z);
    for (let z = -1.4; z < 5.2; z += 1.6) b.box(0.05, 0.9, 0.05, YELLOW, s * 1.3, 1.78, z);
    b.box(0.05, 0.05, 6.5, YELLOW, s * 1.3, 2.24, 1.8);
    for (const z of [L / 2 + 0.03, -L / 2 - 0.03]) glow.add(lamp(0.13), 0xfff0c8, s * 1, 1.5, z);
  }
  glow.add(lamp(0.2), 0xfff0c8, 0, 2.6, 4.95);
  chassis(b, L, 3.2);
  return done(b, glow, { long, bogie: 3.2, top: (x, z) => z < -1.55 ? 3.66 : Math.abs(x) < 0.95 && z < 4.9 ? 3.05 : 1.34 });
}

/** Plošinový vůz s kládami. */
function logs() {
  const [b, glow] = start(), long = 9.4, L = long - 0.5, R = 0.37;
  b.box(2.6, 0.28, L, 0x4d3b2e, 0, 1.12, 0).box(1.6, 0.3, L - 0.3, DARK, 0, 0.88, 0);
  for (const s of [-1, 1]) for (const z of [-3.2, -1.1, 1.1, 3.2]) b.box(0.1, 1.5, 0.12, DARK, s * 1.27, 1.95, z);
  [[-0.78, 0, 0.78], [-0.4, 0.4], [0]].forEach((row, j) => row.forEach((x, i) => {
    const l = 7.9 - ((i + j) % 2) * 0.5, y = 1.27 + R + j * 0.64;
    b.add(rod(R, l, 9).rotateX(Math.PI / 2), [0x6b4a32, 0x7a563a, 0x5f412c][(i + j) % 3], x, y, 0);
    for (const t of [-1, 1]) b.add(rod(R * 0.86, 0.04, 9).rotateX(Math.PI / 2), 0xc79a63, x, y, t * (l / 2 + 0.01));
  }));
  chassis(b, L, 2.9);
  return done(b, glow, { long, bogie: 2.9, top: (x, z) => Math.abs(z) > 3.9 ? 1.27 : Math.abs(x) < 0.4 ? 3.26 : Math.abs(x) < 0.78 ? 2.6 : 2.0 });
}

/** Krytý nákladní vůz s posuvnými vraty. */
function boxcar() {
  const [b, glow] = start(), BROWN = 0x6e3f2c, long = 9.4, L = long - 0.5;
  b.box(2.66, 2.05, L - 0.2, BROWN, 0, 2.22, 0).box(2.5, 0.3, L, DARK, 0, 1.05, 0);
  b.add(along([[-1.42, 3.2], ...arch(1.36, 3.3, 3.62), [1.42, 3.2]], L), 0x6d6a64);
  for (const s of [-1, 1]) {
    for (let z = -4; z <= 4; z += 1) if (Math.abs(z) > 1.2) b.box(0.07, 2, 0.1, 0x573022, s * 1.34, 2.22, z);
    b.box(0.08, 1.85, 2, 0x7d4a33, s * 1.35, 2.2, 0).box(0.1, 0.08, 4.4, DARK, s * 1.37, 3.14, 0.8);
  }
  chassis(b, L, 2.9);
  return done(b, glow, { long, bogie: 2.9, top: (x) => 3.62 - 0.32 * (x / W) ** 2 });
}

/** Soupravy: vozy od čela, back = otočený dozadu. horn je houkačka ze zvuků, hum povaha zvuku, often jak často jezdí, stops jestli staví v zastávce. */
export const TRAINS = (() => {
  const unit = railcar(), cell = bemu(), load = logs();
  return [
    { id: 'motoracek', stops: true, often: 3, name: 'Motoráček', horn: 'motoracek', speed: 13, hum: 'diesel', cars: [{ ...unit }] },
    { id: 'motoracek2', stops: true, often: 2, name: 'Motoráček se dvěma vozy', horn: 'motoracek', speed: 13, hum: 'diesel', cars: [{ ...unit }, { ...unit, back: true }] },
    { id: 'bemu', stops: true, often: 3, name: 'Bateriová jednotka', horn: 'trubka', speed: 16, hum: 'electric', cars: [{ ...cell }, { ...cell, back: true }] },
    { id: 'nakladni', often: 2, name: 'Nákladní vlak', horn: 'lokomotiva', speed: 10, hum: 'heavy', cars: [diesel(), { ...load }, boxcar(), { ...load }] },
  ];
})();

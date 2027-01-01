// Zastávka u přejezdu modré: nástupiště, otevřený přístřešek, jízdní řád a lampa. Stojí na rovině mezi přejezdem a viaduktem.
import * as THREE from 'three';
import { RAIL_Y as Y, STATION as P } from './railplan.js';
import { addSolid } from './solids.js';

const TOP = 0.5, EDGE = P.x - 1.7, WIDE = 3.2, MID = EDGE - WIDE / 2, Z = (P.z0 + P.z1) / 2, LONG = P.z1 - P.z0;
export const HUT = { x: EDGE - WIDE - 1, z: Z - 0.5, hd: 2.7 }; // přístřešek, otevřený ke kolejím
const FRONT = 2.95, BACK = 2.7; // výška střechy vpředu a vzadu
/** Jízdní řád na kraji nástupiště. */
export const BOARD = { x: MID - 1.1, z: Z + 3.9 };
const SIGN = { x: MID - 1.3, z: P.z1 - 2.9 }; // mezi jízdním řádem a lampou
const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);

/** Modrá cedule se jménem, nápis jen ke kolejím. */
export function nameplate(scene) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 116;
  const g = canvas.getContext('2d');
  g.fillStyle = '#1238a8'; g.fillRect(0, 0, 512, 116);
  g.fillStyle = '#f6f8f4'; g.font = 'bold 88px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kvítkov', 256, 62);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 })); // lehce prosvícená
  plate.position.set(SIGN.x + 0.045, Y + TOP + 2.1, SIGN.z); plate.rotation.y = Math.PI / 2; scene.add(plate);
}

/** Opřené kolo tu v nové hře někdy je a někdy ne: někdo na něm přijel a odjel vlakem. */
const randomBike = () => Math.random() < 0.5 ? [0x2c6e8f, 0xa3352b, 0x3f7a3a, 0xd0962c, 0x6a4a7a][Math.floor(Math.random() * 5)] : null;

/** b pevné stavby, glow světla, fine drobnosti kreslené jen zblízka, bike barva kola nebo null. */
export function createStation(b, glow, fine, bike = randomBike()) {
  const WOOD = 0x7d5432, DARK = 0x54371f, STONE = 0xa08c76, STEEL = 0x8b9499, TRIM = 0xb8a88f;
  // nástupiště: kamenná hrana s bílým pruhem, uvnitř ušlapaný štěrk
  b.at(MID, Y, Z).box(WIDE, 0.8, LONG, STONE, 0, TOP - 0.42, 0).box(WIDE - 0.7, 0.04, LONG - 0.5, 0x8c8271, -0.1, TOP, 0);
  b.box(0.45, 0.12, LONG + 0.1, TRIM, WIDE / 2 - 0.2, TOP - 0.05, 0).box(0.12, 0.02, LONG - 0.3, 0xe9e4d6, WIDE / 2 - 0.55, TOP + 0.02, 0);
  addSolid({ x: MID, z: Z, hw: WIDE / 2, hd: LONG / 2, top: Y + TOP });

  // přístřešek
  const { x, z, hd } = HUT, slope = Math.atan2(FRONT - BACK, 3.4);
  b.at(x, Y, z).box(2.1, 0.12, hd * 2, 0x8f8573, 0, 0.02, 0);
  for (const s of [-1, 1]) {
    b.box(0.16, 2.75, 0.16, DARK, 0.95, 1.4, s * (hd - 0.1)).box(0.16, 2.6, 0.16, DARK, -0.95, 1.3, s * (hd - 0.1));
    b.box(0.13, 0.13, 3.2, DARK, s * 0.95, s > 0 ? 2.72 : 2.56, 0).box(2.9, 0.14, 0.14, DARK, 0.35, 2.66, s * (hd - 0.1), 0, 0, slope);
    for (let i = 0; i < 5; i++) b.box(1.75, 0.24, 0.05, i % 2 ? WOOD : 0x86603c, 0, 0.35 + i * 0.27, s * (hd - 0.1)); // nízké boční stěny
    addSolid({ x, z: z + s * (hd - 0.1), hw: 1.05, hd: 0.1, top: Y + 1.6, noStand: true });
  }
  b.box(0.13, 0.13, hd * 2, DARK, 0.95, 2.74, 0).box(0.13, 0.13, hd * 2, DARK, -0.95, 2.56, 0);
  for (let i = 0; i < 9; i++) b.box(0.05, 0.25, hd * 2 - 0.2, i % 2 ? WOOD : 0x86603c, -0.98, 0.3 + i * 0.27, 0);
  b.box(3.4, 0.1, hd * 2 + 0.7, 0x6b3a2c, 0.35, (FRONT + BACK) / 2 - 0.05, 0, 0, 0, slope);
  for (let i = -3; i <= 3; i++) fine.at(x, Y, z).box(3.4, 0.04, 0.06, 0x583024, 0.35, (FRONT + BACK) / 2 + 0.01, i * 0.9, 0, 0, slope);
  addSolid({ x: x - 0.98, z, hw: 0.1, hd, top: Y + 2.55, noStand: true });
  addSolid({ x: x + 0.35, z, hw: 1.7, hd: hd + 0.35, top: (lx) => Y + (FRONT + BACK) / 2 + lx * (FRONT - BACK) / 3.4, bottom: Y + 2.6 });
  // lavička a lampička pod střechou
  b.at(x - 0.6, Y, z); for (const o of [-0.13, 0.13]) b.box(0.22, 0.06, 3.6, WOOD, o, 0.5, 0);
  for (const s of [-1.4, 0, 1.4]) b.box(0.4, 0.42, 0.1, DARK, 0, 0.26, s);
  addSolid({ x: x - 0.6, z, hw: 0.26, hd: 1.8, top: Y + 0.53 });
  glow.at(x, Y, z).add(new THREE.SphereGeometry(0.11, 8, 6), 0xffc878, 0, 2.42, 0);

  // bedny: přes ně a střechu se na vlak dostane i jednokolka
  const crate = (cx, cz, w, h, y = 0) => {
    b.at(cx, Y + y, cz, 0.06).box(w, h, w, 0x94693f, 0, h / 2, 0);
    for (const s of [-1, 1]) { b.box(w + 0.05, 0.1, 0.08, DARK, 0, h * 0.5 + s * (h / 2 - 0.05), w / 2).box(w + 0.05, 0.1, 0.08, DARK, 0, h * 0.5 + s * (h / 2 - 0.05), -w / 2).box(0.08, 0.1, w, DARK, s * w / 2, h - 0.05, 0).box(0.09, h, 0.09, DARK, s * w / 2, h / 2, w / 2); }
    addSolid({ x: cx, z: cz, hw: w / 2 + 0.03, hd: w / 2 + 0.03, top: Y + y + h });
  };
  crate(x + 0.1, z + hd + 2.35, 1.2, 0.8); crate(x + 0.1, z + hd + 1.05, 1.3, 1.55);

  // lampa na jižním konci, tabule s jízdním řádem
  const lx = MID - 1.25, lz = P.z1 - 0.8;
  b.at(lx, Y + TOP, lz).add(cyl(0.06, 0.11, 3.5, 6), 0x24282a, 0, 1.75, 0).box(0.7, 0.07, 0.07, 0x24282a, 0.3, 3.45, 0).add(new THREE.ConeGeometry(0.32, 0.22, 8), 0x24282a, 0.6, 3.42, 0);
  glow.at(lx, Y + TOP, lz).add(new THREE.SphereGeometry(0.16, 8, 6), 0xffc878, 0.6, 3.24, 0);
  addSolid({ x: lx, z: lz, r: 0.12, top: Y + 4, noStand: true });
  b.at(BOARD.x, Y + TOP, BOARD.z);
  for (const s of [-1, 1]) b.box(0.09, 2, 0.09, DARK, 0, 1, s * 0.5);
  b.box(0.07, 0.95, 1.1, WOOD, 0, 1.45, 0).box(0.3, 0.06, 1.3, DARK, 0.03, 2.02, 0);
  addSolid({ x: BOARD.x, z: BOARD.z, hw: 0.1, hd: 0.58, top: Y + TOP + 2, noStand: true });
  fine.at(BOARD.x + 0.045, Y + TOP, BOARD.z).box(0.02, 0.78, 0.42, 0xf1ecdc, 0, 1.45, 0.25).box(0.02, 0.78, 0.42, 0xf3dd8c, 0, 1.45, -0.25);
  for (const s of [-0.25, 0.25]) { fine.box(0.025, 0.07, 0.34, 0x2f4d7a, 0, 1.76, s); for (let i = 0; i < 7; i++) fine.box(0.025, 0.022, i % 3 ? 0.32 : 0.24, 0x55524a, 0, 1.64 - i * 0.075, s); }

  // stojan cedule se jménem
  b.at(SIGN.x, Y + TOP, SIGN.z).box(0.07, 0.58, 2.28, STEEL, 0, 2.1, 0);
  for (const s of [-1, 1]) { b.box(0.08, 1.85, 0.08, STEEL, 0, 0.92, s * 0.75); addSolid({ x: SIGN.x, z: SIGN.z + s * 0.75, r: 0.09, top: Y + TOP + 2.3, noStand: true }); }

  // kolo opřené o bok přístřešku a sud s květinami
  if (bike !== null) bicycle(fine, bike);
  const fx = MID - 1.2, fz = P.z0 + 0.8;
  b.at(fx, Y + TOP, fz).add(cyl(0.34, 0.28, 0.5, 10), WOOD, 0, 0.25, 0);
  addSolid({ x: fx, z: fz, r: 0.34, top: Y + TOP + 0.5 });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.08 + (i % 3) * 0.08; fine.at(fx, Y + TOP, fz).add(new THREE.ConeGeometry(0.1, 0.24, 5), 0x4f7a34, Math.cos(a) * r, 0.58, Math.sin(a) * r).add(new THREE.IcosahedronGeometry(0.065, 0), [0xd8453a, 0xf0c33c, 0xe9e2f2][i % 3], Math.cos(a) * r * 1.1, 0.74, Math.sin(a) * r * 1.1); }
}

function bicycle(fine, color) {
  const tyre = new THREE.TorusGeometry(0.33, 0.025, 5, 16);
  fine.at(HUT.x - 0.1, Y, HUT.z - HUT.hd - 0.28);
  for (const s of [-0.5, 0.5]) fine.add(tyre, 0x232323, s, 0.35, 0, -0.14);
  const tube = (ax, ay, bx, by) => { const l = Math.hypot(bx - ax, by - ay); fine.add(cyl(0.02, 0.02, l, 5), color, (ax + bx) / 2, (ay + by) / 2, 0.05 - (ay + by) * 0.07 + 0.05, 0, 0, Math.atan2(ax - bx, by - ay)); };
  tube(-0.5, 0.35, -0.05, 0.33); tube(-0.05, 0.33, -0.2, 0.85); tube(-0.5, 0.35, -0.18, 0.75); tube(-0.18, 0.75, 0.38, 0.78); tube(-0.05, 0.33, 0.38, 0.78); tube(0.5, 0.35, 0.36, 0.95);
  fine.box(0.24, 0.05, 0.12, 0x2a211b, -0.2, 0.88, 0).box(0.05, 0.04, 0.46, 0x3a3a3a, 0.35, 0.97, 0);
}

const minutes = (s) => { const n = Math.round(s / 60); return n < 1 ? 'za chvíli' : n === 1 ? 'asi za minutu' : `asi za ${n} ${n < 5 ? 'minuty' : 'minut'}`; };
/** Co je na jízdním řádu: [nadpis, podrobnost]. next je z train.next(). */
export function timetable({ def, dir, here, seconds }) {
  const way = dir > 0 ? 'na jih' : 'na sever';
  if (here) return [def.name, `Stojí v zastávce, jede ${way}`];
  return [def.name, `Pojede ${way} ${minutes(seconds)}${def.stops ? '' : ', nezastavuje'}`];
}

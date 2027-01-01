import { THEATRE_PATH, theatreDist, theatreGround, theatrePathDist, theatreWorn } from './theatreplan.js';
import { groveAt } from './towerplan.js';
import * as THREE from 'three';
import { NEEDLE_TILE, needleTexture } from './needles.js';
import { clamp, lerp, smooth, fbm, noise } from './utils.js';
import { BEZDEZ, lowerDist } from './bezdez.js';
import { createBeside, createHvozd, hvozdRise, hvozdShade } from './hvozd.js';
import { farHeight, paintWoods, woodland } from './farwoods.js';
import { BED, bankDist, bankGrass, bedHeight, bedSize, brookDist, digBrook, inBed, waterwayDist } from './brookbed.js';
import { STATION, railDist, railGround, railNear } from './railplan.js';
export { BROOK, FLUME, waterwayDist } from './brookbed.js';

export const HALF = 500, N = 400, CELL = (HALF * 2) / N;
export const START = { x: 262, z: 32 }, TOWN = { x: -170, z: 60 }, CASTLE = { x: -340, z: -70 }, LOOKOUT = { x: 215, z: -235 };
/** Zřícenina na kopci u žluté trasy. Plocha pod ní je srovnaná, okno věže míří na hrad. */
export const RUIN = { x: 288, z: 316, y: 83.4, rot: -0.55 };
/** Altánek u křižovatky červené a žluté. */
export const SHELTER = { x: 377, z: 20, rot: 0.5 };
/** Lesní paseka v horách, kde se drží jeleni. */
export const GLADE = { x: 430, z: 140 };
/** Větrný mlýn na louce východně od rybníka, lopatkami k vodě. */
export const WINDMILL = { x: -149, z: 285, y: 17.4, rot: -0.95 };
/** Rybník: střed, poloměry a hladina. Západní zátoka vede k mlýnskému kolu. */
export const POND = { x: -215, z: 280, rx: 44, rz: 36, level: 15 };
/** Poloha vůči břehu: pod 1 je voda, nad 1 souš. */
export function shore(x, z) {
  const dx = x - POND.x, dz = z - POND.z;
  if (Math.abs(dx) > 100 || Math.abs(dz) > 90) return 9;
  const wobble = (noise(x / 13 + 30, z / 13 + 9) - 0.5) * 0.16;
  return Math.min(Math.hypot(dx / POND.rx, dz / POND.rz) + wobble, Math.hypot((dx + 41) / 9, (dz - 14) / 7));
}
/** Suťové pole na jihozápadním svahu pod hradem: osa vede od hradu dolů, začíná kousek pod cestou. */
export const SCREE = { dx: -0.87, dz: 0.493, from: 64, length: 54, top: 11, bottom: 20 };
/** Bod v poli: t po svahu dolů (0–1), side napříč (−1 až 1 je mezi okraji). */
export function screePoint(t, side) {
  const r = SCREE.from + t * SCREE.length, w = side * lerp(SCREE.top, SCREE.bottom, t);
  return { x: CASTLE.x + SCREE.dx * r - SCREE.dz * w, z: CASTLE.z + SCREE.dz * r + SCREE.dx * w };
}
/** Kolik země kryje suť (0–1): okraj je roztřepený a zasahují do něj ostrůvky trávy. */
export function screeAt(x, z) {
  const dx = x - CASTLE.x, dz = z - CASTLE.z, r = dx * SCREE.dx + dz * SCREE.dz - SCREE.from, side = dz * SCREE.dx - dx * SCREE.dz;
  if (r < -6 || r > SCREE.length + 12 || Math.abs(side) > SCREE.bottom + 8) return 0;
  const inside = Math.min(r, lerp(SCREE.top, SCREE.bottom, r / SCREE.length) - Math.abs(side), (SCREE.length - r) * 0.7);
  const island = smooth(0.7, 0.82, noise(x / 6 + 11, z / 6 + 47)) * smooth(13, 5, inside);
  return smooth(-1.5, 3, inside + (noise(x / 5 + 70, z / 5 + 20) - 0.5) * 9) * (1 - island) * smooth(5, 8, pathDist(x, z));
}
/** Statky: střed dvora a natočení. */
export const FARMS = [{ x: -392, z: -288, rot: 0.62 }, { x: -228, z: -250, rot: -0.35 }];
/** Samostatné domky na kraji městečka: x, z, bod na cestě, ke kterému koukají, šířka a hloubka. Každý stojí na srovnané plošině. */
export const HOMES = [
  [-63, 98, -53, 97, 7.4, 9],
].map(([x, z, tx, tz, w, d]) => ({ x: TOWN.x + x, z: TOWN.z + z, rot: Math.atan2(tx - x, tz - z), w, d, hw: w / 2, hd: d / 2 }));
/** Kaplička, kde se polní cesta z městečka napojí na zelenou. */
export const CHAPEL = { x: TOWN.x - 101, z: TOWN.z + 61, rot: 1.4, hw: 1.9, hd: 2.3 };
/** Společný dvorek za domy na konci Hradní ulice: stůl a velký strom. */
export const COURT = { table: { x: TOWN.x - 38.2, z: TOWN.z - 59, rot: 1.66 }, tree: { x: TOWN.x - 41.8, z: TOWN.z - 55.6, s: 1.35, sy: 1.5 } };
/** Hřbitůvek za kostelem, od středu města: zídky [odkud, kam], kříž a náhrobky [x, z, natočení]. area je celý prostor. */
export const CHURCHYARD = {
  area: { x: TOWN.x - 9, z: TOWN.z - 45.5, rot: 0, hw: 8.2, hd: 7.6 },
  walls: [[[-17, -46.4], [-17, -52.9]], [[-17, -52.9], [-5.2, -52.9]], [[-2.8, -52.9], [-1.4, -52.9]], [[-1.4, -52.9], [-1.4, -50.2]]],
  cross: [-9.2, -46.9], graves: [[-7.4, -51.9, 0], [-9.2, -51.9, 0.06], [-11, -51.9, -0.05], [-7, -48.9, 0.04], [-15.8, -49.2, 1.55], [-15.8, -47.4, 1.6]],
  tree: { x: TOWN.x - 12.6, z: TOWN.z - 49.2, s: 0.95, sy: 1.1 },
};
/** Kout u Rybniční: dlážděný plácek se sochou u zdi, lavičkou a stromem. */
export const NOOK = { x: TOWN.x - 51.6, z: TOWN.z + 37.4, half: 3.7, statue: { x: TOWN.x - 50.7, z: TOWN.z + 34.6, rot: -0.96 }, tree: { x: TOWN.x - 50.1, z: TOWN.z + 40.2, s: 0.7, sy: 0.75 } };
/** Pracovní kout mezi domy u Hradní: koryto s pumpou, vozík a bedny. */
export const WORKYARD = { x: TOWN.x - 27, z: TOWN.z - 35.5, half: 4.6, pump: { x: TOWN.x - 28.5, z: TOWN.z - 38.5 } };
/** Jak moc je tráva u stolu vyšlapaná (0–1), okraj je nepravidelný. */
const worn = (x, z) => { const d = Math.hypot(x - COURT.table.x, z - COURT.table.z); return d > 8 ? 0 : smooth(5.4, 2.2, d + (noise(x / 2.4 + 5, z / 2.4 + 9) - 0.5) * 4); };
const PADS = [...HOMES, CHAPEL];
/** Pole nebo sad hned za domkem. */
const behind = (home, kind, hw, hd) => { const { x, z, rot } = HOMES[home], k = HOMES[home].hd + hd + 1.5; return { kind, home, x: x - Math.sin(rot) * k, z: z - Math.cos(rot) * k, hw, hd, rot }; };
/** Pole, sady a pastviny: střed, půlrozměry, natočení. */
export const FIELDS = [
  { kind: 'obili', x: -434, z: -330, hw: 34, hd: 20, rot: 0.08 },
  { kind: 'zeli', x: -436, z: -262, hw: 26, hd: 20, rot: -0.1 },
  { kind: 'pastvina', x: -344, z: -312, hw: 26, hd: 18, rot: 0.12 },
  { kind: 'zeli', x: -186, z: -252, hw: 20, hd: 17, rot: 0.1 },
  { kind: 'obili', x: -216, z: -214, hw: 22, hd: 13, rot: -0.06 },
  { kind: 'obili', x: -328, z: 292, hw: 33, hd: 25, rot: 0.1 },
  { kind: 'slunecnice', x: -226, z: 394, hw: 33, hd: 20, rot: -0.05 },
  { kind: 'oranice', x: -146, z: 368, hw: 24, hd: 18, rot: 0.15 },
  { kind: 'sad', x: -440, z: 290, hw: 22, hd: 28, rot: 0 },
  { kind: 'sad', x: -318, z: 340, hw: 25, hd: 11, rot: -0.2 },
  // u městečka
  behind(0, 'zeli', 9, 8), // k domku číslo podle HOMES
];
for (const f of FIELDS) { f.cos = Math.cos(f.rot); f.sin = Math.sin(f.rot); }
/** Nejbližší pole a vzdálenost od jeho okraje, uvnitř kladná. */
export function fieldAt(x, z) {
  let best = FIELDS[0], inside = -Infinity;
  for (const f of FIELDS) {
    const dx = x - f.x, dz = z - f.z, d = Math.min(f.hw - Math.abs(dx * f.cos - dz * f.sin), f.hd - Math.abs(dx * f.sin + dz * f.cos));
    if (d > inside) { inside = d; best = f; }
  }
  return { field: best, inside };
}
const farmDist = (x, z) => { let d = Infinity; for (const f of FARMS) d = Math.min(d, Math.hypot(x - f.x, z - f.z)); return d; };
export const VIADUCT = { x: -30, z0: -272, z1: 160, y: 30 };

const townDist = (x, z) => Math.hypot(x - TOWN.x, z - TOWN.z);
const TOWN_Y = 9, CASTLE_Y = 66;
const PATHS = [
  [[368, 22], [320, 45], [262, 32], [215, 48], [165, 28], [110, 70], [50, 58], [-30, 72], [-100, 62], [-170, 60]],
  // na hrad: mírná cesta kolem celého kopce
  [[-170, 60], [-200, 37], [-224, 21], [-236, 6], [-234, -9], [-219, -37], [-222, -70], [-230, -100], [-250, -122], [-271, -139], [-295, -149], [-317, -154], [-340, -154],
    [-361, -148], [-379, -137], [-393, -123], [-402, -106], [-405, -87], [-403, -70], [-398, -55], [-389, -42], [-377, -33], [-362, -27], [-347, -28], [-339, -40], [-339, -58]],
  [[165, 28], [195, -40], [172, -120], [205, -190], [215, -235]],
  // vyšlapaná zkratka na hrad, nahoře se napojí na cestu
  [[-224, 21], [-241, 18], [-256, 15], [-276, 21], [-297, 22], [-316, 19], [-333, 15], [-347, 7], [-358, -3], [-366, -14], [-371, -28]],
];
export const CASTLE_ROAD = 1, CASTLE_TRAIL = 3;
// Nové cesty: zaříznuté do svahu, sklon do 16 %. Křižovatky drží výšku starších cest.
const NEW_PATHS = {
  modra: [[215, -235], [250, -221], [274, -201], [282, -176], [275, -150], [260, -126], [244, -105], [227, -87], [210, -79], [190, -86], [168, -107], [147, -136], [131, -166], [120, -193], [110, -220], [100, -249], [91, -276], [85, -303], [78, -333], [65, -365], [49, -390], [37, -397], [31, -388], [30, -369], [25, -346], [13, -323], [-7, -305], [-30, -298], [-53, -301], [-76, -310], [-99, -320], [-120, -330], [-140, -338], [-163, -339], [-190, -331], [-220, -316], [-253, -296], [-286, -277], [-318, -260], [-346, -246], [-348, -215], [-337, -190], [-318, -181], [-296, -172], [-272, -160], [-245, -148], [-222, -132], [-230, -100]],
  zelena: [[285, 39], [278, 61], [270, 84], [260, 111], [251, 140], [245, 169], [234, 195], [215, 220], [195, 249], [181, 279], [170, 305], [157, 320], [144, 319], [131, 302], [120, 277], [110, 250], [100, 224], [89, 199], [73, 183], [52, 183], [27, 198], [-1, 217], [-32, 233], [-63, 248], [-92, 264], [-120, 281], [-145, 300], [-165, 316], [-187, 329], [-215, 337], [-246, 344], [-274, 351], [-299, 363], [-322, 372], [-343, 367], [-360, 350], [-378, 327], [-392, 300], [-393, 271], [-378, 244], [-356, 220], [-333, 197], [-310, 173], [-289, 150], [-263, 132], [-233, 119], [-205, 104], [-188, 85], [-171, 61]],
  zluta: [[215, -235], [230, -261], [247, -285], [271, -304], [297, -310], [319, -302], [337, -281], [354, -256], [371, -229], [389, -200], [402, -173], [405, -147], [400, -122], [390, -96], [380, -69], [371, -40], [367, -12], [368, 22], [370, 45], [374, 73], [381, 101], [389, 130], [392, 160], [385, 191], [367, 224], [344, 258], [324, 287], [307, 299], [293, 291], [281, 271], [270, 250], [258, 227], [234, 195]],
  mlynska: [[-233, 119], [-222, 157], [-228, 183], [-246, 212], [-264, 245], [-274, 276], [-274, 300], [-272, 321], [-274, 351]],
  statek1: [[-346, -246], [-362, -258], [-376, -272], [-388, -284]],
  statek2: [[-253, -296], [-246, -280], [-237, -265], [-230, -254]],
  spojka: [[-45, 70], [-52, 96], [-60, 121], [-67, 150], [-66, 180], [-57, 208], [-32, 233]],
};
const CART = ['mlynska', 'spojka', 'statek1', 'statek2']; // širší, vyjeté od vozů
const curve = (p, type) => new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, type);
const oldPaths = PATHS.map((p) => curve(p).getSpacedPoints(160));
const newPaths = Object.entries(NEW_PATHS).map(([id, p]) => {
  const c = curve(p, 'centripetal');
  return [id, c.getSpacedPoints(Math.round(c.getLength() / 4))];
});
export const pathPoints = [...oldPaths, ...newPaths.map(([, pts]) => pts)];
const added = Object.fromEntries(newPaths);
/** Neoficiální pěšiny: jen vyšlapané, terén se kvůli nim neupravuje. R na ně nevrací a na mapě jsou až po projití. */
export const FOOTPATHS = [
  [[299, 299], [299, 306], [297, 314]],
  [[268, 88], [281, 122], [287, 158], [302, 196], [299, 238], [306, 270], [303, 298]],
  [[222, -227], [236, -190], [246, -146], [262, -98], [258, -52], [270, -10], [264, 30]],
  [[-41, -300], [-44, -242], [-40, -186], [-45, -128], [-41, -66], [-46, -8], [-42, 40], [-45, 70]],
  [[-170, 319], [-160, 300], [-157, 276], [-165, 252], [-184, 237], [-210, 232], [-236, 234], [-255, 236]],
  [[403, -168], [424, -158], [441, -132], [438, -102], [418, -84], [384, -79]],
  THEATRE_PATH,
].map((p) => { const c = curve(p, 'centripetal'); return c.getSpacedPoints(Math.round(c.getLength() / 3)); });
/** Značená odbočka ze zelené ke studánce u pramene. */
export const SPRING_TRAIL = curve([[-361.7, 225.8], [-355.5, 230], [-348.5, 237.5], [-342.5, 242.3], [-339.8, 245]], 'centripetal').getSpacedPoints(11);
/** Značené trasy, u každé úseky cest, kudy vede. */
export const TRAILS = [
  { id: 'cervena', color: 0xd22b24, parts: [oldPaths[0], oldPaths[1]] },
  { id: 'modra', color: 0x2468c8, parts: [oldPaths[2], added.modra] },
  { id: 'zelena', color: 0x1c9440, parts: [added.zelena] },
  { id: 'zluta', color: 0xf2c414, parts: [added.zluta] },
];

// Ulice městečka: hlavní se z náměstí paprsčitě rozbíhají k hradu, k rybníku, k viaduktu a k náměstíčku, mezi nimi jsou užší uličky.
const town = (p) => p.map(([x, z]) => [TOWN.x + x, TOWN.z + z]);
const out = (pts) => pts.filter((p) => Math.max(Math.abs(p.x - TOWN.x), Math.abs(p.z - TOWN.z)) > 34 && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < 92);
/** Body lomené čáry po stejných krocích. */
export function evenly(p, step) {
  const pts = [];
  for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step); for (let k = 0; k < n; k++) pts.push({ x: lerp(a[0], b[0], k / n), z: lerp(a[1], b[1], k / n) }); }
  return [...pts, { x: p.at(-1)[0], z: p.at(-1)[1] }];
}
/** Náměstíčko za severovýchodním rohem náměstí: střed a poloměr dlažby. */
export const PLAZA = { x: TOWN.x + 49, z: TOWN.z - 49, half: 7.5 };
/** Boční ulice jsou dlážděné jen u domů, dál je z nich hlína. */
export const pavedStreet = (street, p) => street.until ? townDist(p.x, p.z) < street.until : !street.side || Math.max(Math.abs(p.x - TOWN.x), Math.abs(p.z - TOWN.z)) < 59;
/** main: hlavní ulice se souvislými řadami domů, until: jak daleko od středu je dlážděná, side: vede ven z města, end: na konci ji uzavírá dům. */
export const STREETS = [
  ...[oldPaths[1], added.zelena, oldPaths[0]].map((pts) => ({ pts: out(pts), half: 2.6, main: true, ...(pts === added.zelena && { until: 84 }) })),
  { pts: evenly(town([[34, -27], [49, -49]]), 2), half: 2.2, main: true },
  { pts: [{ x: PLAZA.x, z: PLAZA.z }], half: PLAZA.half, plaza: true },
  ...[
    [[[-20, -30], [-20, -56], [-21, -67.5]], 'end'], [[[17, 30], [17, 56], [18.7, 67.5]], 'end'],
    [[[-20, -56], [42, -56], [56, -42], [56, 42], [42, 56], [-34, 56], [-46, 51]]], [[[-55, -38], [-56, -32], [-56, 55.5]]],
    [[[49, -49], [64, -74]], 'side'], [[[-56, 34], [-86, 28]], 'side'],
  ].map(([p, kind]) => ({ pts: evenly(town(p), 2), half: 2, ...(kind && { [kind]: true }) })),
];

/** Polní cesty navazující na boční ulice: západní k zelené, severovýchodní kolem pole k červené. Zaříznou se do svahu. */
export const LANES = [
  [[-86, 28], [-92.5, 31], [-96.5, 41], [-96, 56], [-91, 70.4]],
  [[64, -74], [77, -64.5], [86, -49], [91, -29], [95.5, -10], [98, 6.5]],
].map((p) => { const c = curve(town(p), 'centripetal'); return c.getSpacedPoints(Math.round(c.getLength() / 2)); });

const flat = (h, x, z, p, target, r0, r1) => lerp(h, target, smooth(r1, r0, Math.hypot(x - p.x, z - p.z)));

for (const f of FARMS) f.y = rawHeight(f.x, f.z, true);
for (const h of PADS) h.y = (rawHeight(h.x, h.z) + rawHeight(h.x + Math.sin(h.rot) * (h.hd + 3), h.z + Math.cos(h.rot) * (h.hd + 3))) / 2; // dveře v úrovni cesty

export function rawHeight(x, z, natural = false) {
  const r = Math.hypot(x, z);
  let h = 4 + fbm(x / 130 + 40, z / 130 + 40, 4) * 24;
  h += 58 * (0.35 * smooth(10, 250, x) + 0.65 * clamp((x - 5) / 250));
  h += 24 * Math.exp(-(((x - LOOKOUT.x) ** 2 + (z - LOOKOUT.z) ** 2) / 70 ** 2));
  h += smooth(430, 1500, r) * (fbm(x / 520 + 9, z / 520 + 3, 4) * 300 - 60);
  h += hvozdRise(x, z); // Hvozd na obzoru
  if (natural) return h;
  h = flat(h, x, z, TOWN, TOWN_Y, 78, 130);
  h = flat(h, x, z, RUIN, RUIN.y, 13, 24);
  h = flat(h, x, z, WINDMILL, WINDMILL.y, 6, 15);
  for (const f of FARMS) h = flat(h, x, z, f, f.y, 17, 32);
  if (townDist(x, z) < 160) for (const p of PADS) if (p.y !== undefined && Math.abs(x - p.x) < p.hd + 10 && Math.abs(z - p.z) < p.hd + 10) h = flat(h, x, z, p, p.y, p.hd + 3.2, p.hd + 10);
  h = theatreGround(x, z, h);
  const e = shore(x, z);
  if (e < 2) {
    // hráz kolem dokola a mísa pod hladinou, všude se dá brodit
    h = lerp(h, Math.max(h, POND.level + 0.75), smooth(1.55, 1.2, e));
    h = lerp(h, POND.level + 0.6, smooth(1.3, 1.06, e));
    h = lerp(h, POND.level - 1.05, smooth(1.12, 0.62, e));
  }
  const dc = Math.hypot(x - CASTLE.x, z - CASTLE.z);
  h = lerp(h, CASTLE_Y, smooth(125, 30, dc));
  h = flat(h, x, z, { x: VIADUCT.x, z: VIADUCT.z0 - 6 }, VIADUCT.y, 12, 60);
  h = flat(h, x, z, { x: VIADUCT.x, z: VIADUCT.z1 + 6 }, VIADUCT.y, 12, 50);
  return h;
}

// --- mřížka výšek a masek ---
const W = N + 1;
const H = new Float32Array(W * W), PD = new Float32Array(W * W).fill(999);
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) H[j * W + i] = rawHeight(i * CELL - HALF, j * CELL - HALF);
for (const pts of oldPaths) for (const p of pts) {
  const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
  for (let j = Math.max(0, cj - 8); j <= Math.min(N, cj + 8); j++) for (let i = Math.max(0, ci - 8); i <= Math.min(N, ci + 8); i++) {
    const d = Math.hypot(i * CELL - HALF - p.x, j * CELL - HALF - p.z);
    if (d < PD[j * W + i]) PD[j * W + i] = d;
  }
}
// cesty jsou uhlazené
for (let k = 0; k < 4; k++) {
  const src = H.slice();
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const o = j * W + i, w = smooth(8, 3, PD[o]);
    if (w > 0) H[o] = lerp(src[o], (src[o - 1] + src[o + 1] + src[o - W] + src[o + W]) / 4, w);
  }
}

/** Zařízne cestu do svahu: napříč je rovná, podélně drží výšky z profilu. Větší wear cestu v masce zúží, yields nechá starší cesty být. */
function carve(pts, profile, core, edge, wear, yields = false) {
  const near = new Map();
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, ll = dx * dx + dz * dz;
    const lo = (v) => Math.max(0, Math.floor((v - edge + HALF) / CELL)), hi = (v) => Math.min(N, Math.ceil((v + edge + HALF) / CELL));
    for (let j = lo(Math.min(a.z, b.z)); j <= hi(Math.max(a.z, b.z)); j++) for (let i = lo(Math.min(a.x, b.x)); i <= hi(Math.max(a.x, b.x)); i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / ll);
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), o = j * W + i;
      if (d < edge && !(near.get(o)?.d <= d)) near.set(o, { d, h: lerp(profile[k], profile[k + 1], t) });
    }
  }
  for (const [o, { d, h }] of near) {
    H[o] = lerp(H[o], h, smooth(edge, core, d) * (yields ? smooth(1.5, 5, PD[o]) : 1));
    PD[o] = Math.min(PD[o], Math.max(0, d + wear));
  }
}
/** Stálé stoupání mezi body i0 a i1, na obou koncích zaoblené. */
function grade(pts, i0, i1, h0, h1) {
  const raw = pts.map((_, i) => lerp(h0, h1, clamp((i - i0) / (i1 - i0))));
  return raw.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += raw[clamp(i + k, 0, raw.length - 1)]; return s / 9; });
}
/** Uhlazený profil terénu pod cestou, konce drží, sklon nepřekročí max. */
function follow(pts, max) {
  let h = pts.map((p) => sampleGrid(H, p.x, p.z));
  const n = h.length - 1, step = Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z) * max;
  for (let k = 0; k < 25; k++) h = h.map((v, i) => i && i < n ? (h[i - 1] + 2 * v + h[i + 1]) / 4 : v);
  for (let k = 0, steep = true; steep && k < 4000; k++) {
    steep = false;
    for (let i = 1; i <= n; i++) {
      const d = h[i] - h[i - 1], e = (Math.abs(d) - step) * Math.sign(d);
      if (Math.abs(d) <= step + 0.001) continue;
      steep = true;
      const a = i === 1 ? 0 : i === n ? 1 : 0.5;
      h[i - 1] += e * a; h[i] -= e * (1 - a);
    }
  }
  return h;
}
{
  const nearest = (pts, x, z) => pts.reduce((b, p, i) => Math.hypot(p.x - x, p.z - z) < Math.hypot(pts[b].x - x, pts[b].z - z) ? i : b, 0);
  const road = pathPoints[CASTLE_ROAD], trail = pathPoints[CASTLE_TRAIL];
  const roadH = grade(road, nearest(road, -230, 14), nearest(road, -339, -42), TOWN_Y, CASTLE_Y);
  const top = roadH[nearest(road, trail.at(-1).x, trail.at(-1).z)];
  carve(trail, grade(trail, nearest(trail, -241, 18), trail.length - 5, TOWN_Y, top), 2, 6.5, 0.35);
  carve(road, roadH, 3.4, 11, -0.9);
  for (const [id, pts] of newPaths) {
    const cart = CART.includes(id);
    carve(pts, follow(pts, 0.155), cart ? 2.6 : 2.2, 8, cart ? -0.3 : 0.4, true);
  }
  for (const pts of [...STREETS.filter((s) => s.side).map((s) => s.pts.filter((p) => !pavedStreet(s, p))), ...LANES]) carve(pts, follow(pts, 0.15), 2.2, 7, 0.1, true);
}
// železnice mimo viadukt: násep, zářezy a kopce nad tunely. Zelená vede pod mostem, násep se k ní svahem otevře.
{
  const under = added.zelena.filter((p) => Math.hypot(p.x + 6, p.z - 220) < 60).map((p) => ({ ...p, y: sampleGrid(H, p.x, p.z) }));
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, o = j * W + i;
    if (z > VIADUCT.z0 && z < VIADUCT.z1) continue;
    const n = railNear(x, z);
    if (!n) continue;
    let h = railGround(n, H[o]);
    if (h > H[o] && under.length) {
      const p = under.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
      h = Math.min(h, Math.max(H[o], p.y + Math.max(0, Math.hypot(p.x - x, p.z - z) - 4) * 0.95));
    }
    H[o] = h;
    if (x > STATION.x - 9 && x < STATION.x && z > STATION.z0 - 4 && z < STATION.z1 + 1) PD[o] = Math.min(PD[o], 0.6); // ušlapáno kolem zastávky
    if (railDist(x, z) < 6 && h > 29) PD[o] = Math.min(PD[o], Math.max(0, n.d - 1.6));
  }
}

const planted = PD.slice(); // vzdálenosti bez pěšiny k divadlu: les se sází podle nich, ať se jinde nepřeskládá
for (const pts of FOOTPATHS) for (let k = 1; k < pts.length; k++) {
  const a = pts[k - 1], b = pts[k], n = 3;
  for (let s = 0; s < n; s++) {
    // šířka kolísá, místy pěšina skoro mizí
    const x = lerp(a.x, b.x, s / n), z = lerp(a.z, b.z, s / n), wear = 0.55 + noise(x / 7 + 60, z / 7) * 1.1;
    const ci = Math.round((x + HALF) / CELL), cj = Math.round((z + HALF) / CELL);
    for (let j = cj - 3; j <= cj + 3; j++) for (let i = ci - 3; i <= ci + 3; i++) {
      const d = Math.hypot(i * CELL - HALF - x, j * CELL - HALF - z) + wear, o = j * W + i;
      if (d < PD[o]) PD[o] = d;
      if (pts !== FOOTPATHS.at(-1) && d < planted[o]) planted[o] = d;
    }
  }
}

// ulice: vzdálenost od okraje dlažby, pro postavy a trávu platí jako cesta
// SD sahá na hlavních ulicích a nárožích až ke zdem, GD je ušlapaná hlína podél domů v zadních uličkách
const SD = new Float32Array(W * W).fill(99), GD = PD.slice(), mainPts = STREETS.filter((s) => s.main).flatMap((s) => s.pts);
for (const street of STREETS) for (const p of street.pts) {
  // u posledních domů se dlažba zúží a rozpadne do cesty
  const end = street.until ? smooth(street.until - 9, street.until, townDist(p.x, p.z)) : 0;
  const half = street.half, paved = pavedStreet(street, p), ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
  const corner = smooth(12, 7, Math.min(...mainPts.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))) * 3.4;
  const wide = (street.main || street.plaza || street.end ? Math.max(1.8, street.main ? 0 : corner) : corner) * smooth(92, 80, townDist(p.x, p.z)) * (1 - end) - end * 1.6;
  for (let j = cj - 5; j <= cj + 5; j++) for (let i = ci - 5; i <= ci + 5; i++) {
    const o = j * W + i, d = Math.hypot(i * CELL - HALF - p.x, j * CELL - HALF - p.z);
    if (paved) { SD[o] = Math.min(SD[o], d - half - wide); GD[o] = Math.min(GD[o], Math.max(0, d - half + 0.3)); }
    PD[o] = Math.min(PD[o], Math.max(0, d - half + 1.9)); planted[o] = Math.min(planted[o], PD[o]);
  }
}

for (const q of [NOOK, WORKYARD]) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { // dlážděné kouty
  const ci = Math.round((q.x + HALF) / CELL) + i, cj = Math.round((q.z + HALF) / CELL) + j, o = cj * W + ci;
  SD[o] = Math.min(SD[o], Math.hypot(ci * CELL - HALF - q.x, cj * CELL - HALF - q.z) - q.half);
}

/**
 * Poloha vůči odbočce ke studánce: vzdálenost od osy, na každé straně s jiným znaménkem, a kolik metrů je místo za koncem.
 * Znaménko udrží mezi body hrubé sítě i úzkou pěšinu. Osa za konci pomyslně pokračuje, proto se tam musí pěšina utnout podle druhé hodnoty.
 */
export function springAxis(x, z) {
  let best = Infinity, out;
  const last = SPRING_TRAIL.length - 1;
  for (let k = 1; k <= last; k++) {
    const a = SPRING_TRAIL[k - 1], b = SPRING_TRAIL[k], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    const along = ((x - a.x) * dx + (z - a.z) * dz) / l, side = ((x - a.x) * dz - (z - a.z) * dx) / l, d = Math.hypot(side, along - clamp(along, 0, l));
    if (d >= best) continue;
    best = d;
    const over = k === 1 && along < 0 ? -along : k === last && along > l ? along - l : 0;
    out = [over ? side : d * (side < 0 ? -1 : 1), over];
  }
  return out;
}
/** Vzdálenost od pěšiny ke studánce, dál od ní 99. */
export function springTrail(x, z) {
  return x < -372 || x > -329 || z < 215 || z > 256 ? 99 : Math.hypot(...springAxis(x, z));
}

function sampleGrid(grid, x, z) {
  const gx = clamp((x + HALF) / CELL, 0, N - 0.001), gz = clamp((z + HALF) / CELL, 0, N - 0.001);
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, o = j * W + i;
  // stejné rozdělení na trojúhelníky jako PlaneGeometry
  if (u + v <= 1) return grid[o] + (grid[o + 1] - grid[o]) * u + (grid[o + W] - grid[o]) * v;
  return grid[o + W + 1] + (grid[o + W] - grid[o + W + 1]) * (1 - u) + (grid[o + 1] - grid[o + W + 1]) * (1 - v);
}
digBrook((x, z) => sampleGrid(H, x, z));
export function heightAt(x, z) {
  return inBed(x, z) ? bedHeight(x, z) : sampleGrid(H, x, z);
}
function pavedAt(x, z) {
  const square = smooth(44, 36, Math.max(Math.abs(x - TOWN.x), Math.abs(z - TOWN.z) + 6));
  const castle = smooth(32, 26, Math.hypot(x - CASTLE.x, z - CASTLE.z));
  return Math.max(square, castle, smooth(1.5, -0.2, sampleGrid(SD, x, z)));
}
export function grassAt(x, z) {
  return smooth(1.6, 3.6, Math.min(sampleGrid(PD, x, z), sampleGrid(GD, x, z))) * (1 - pavedAt(x, z)) * smooth(0.98, 1.08, shore(x, z)) * meadow(x, z) * bankGrass(x, z) * smooth(0.3, 0.8, springTrail(x, z)) * (1 - screeAt(x, z));
}
export function pathDist(x, z) {
  const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N);
  return PD[j * W + i];
}
/** Totéž pro sázení lesa: pěšina k divadlu se nepočítá, strany má volné přes inTheatre. */
export function plantDist(x, z) {
  const i = clamp(Math.round((x + HALF) / CELL), 0, N), j = clamp(Math.round((z + HALF) / CELL), 0, N);
  return planted[j * W + i];
}
/** Mýtina divadla a pěšina k ní, kde nic neroste. */
export const inTheatre = (x, z, edge = 2, path = 2.6) => { const d = theatreDist(x, z); return d < edge || (d < 60 && theatrePathDist(x, z) < path); };
/** Hloubka vody v daném místě, na souši 0. */
export function waterDepth(x, z) {
  return shore(x, z) < 1.12 ? Math.max(0, POND.level - heightAt(x, z)) : 0;
}
export function normalAt(x, z, out) {
  return out.set(heightAt(x - 1, z) - heightAt(x + 1, z), 2, heightAt(x, z - 1) - heightAt(x, z + 1)).normalize();
}

/** Paseka: uprostřed 1, roztřepeným okrajem se ztrácí v lese. */
export function gladeAt(x, z) {
  const d = Math.hypot(x - GLADE.x, z - GLADE.z);
  return d > 38 ? 0 : smooth(27, 9, d + (noise(x / 8 + 3, z / 8) - 0.5) * 15);
}
/** Les i s přírůstkem kolem skalních věží u divadla. */
export function forestAt(x, z) {
  const g = groveAt(x, z), f = oldForestAt(x, z);
  return g > f ? Math.max(f, g * smooth(-3, -9, fieldAt(x, z).inside) * smooth(24, 36, farmDist(x, z))) : f;
}
/** Les bez přírůstku. Sází se podle něj jako první, ať se jinde stromy nepřeskládají. */
export function oldForestAt(x, z) {
  let f = smooth(165, 225, x + (noise(x / 40, z / 40) - 0.5) * 70);
  if (f < 1) f = Math.max(f, smooth(0.54, 0.62, fbm(x / 95 + 3, z / 95 + 71, 3)));
  // na volné louce už dál není co ubírat, jen kopec s hradem má vlastní les
  if (f === 0 && Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z)) > 100) return 0;
  f *= smooth(100, 135, townDist(x, z)) * smooth(48, 75, Math.hypot(x - CASTLE.x, z - CASTLE.z));
  f *= smooth(9, 20, z > VIADUCT.z0 && z < VIADUCT.z1 ? Math.abs(x - VIADUCT.x) : railDist(x, z)) * smooth(16, 30, Math.hypot(x - LOOKOUT.x, z - LOOKOUT.z));
  f *= smooth(1.25, 1.7, shore(x, z)) * smooth(-3, -9, fieldAt(x, z).inside) * smooth(24, 36, farmDist(x, z));
  f *= smooth(19, 31, Math.hypot(x - RUIN.x, z - RUIN.z)) * smooth(6, 12, Math.hypot(x - SHELTER.x, z - SHELTER.z));
  if (BEZDEZ) { // zalesněný kopec, zeď po svahu zůstane volná
    const dx = x - CASTLE.x, dz = z - CASTLE.z, d = Math.hypot(dx, dz);
    f = Math.max(f, 0.95 * smooth(44, 52, d) * smooth(100, 88, d) * smooth(3, 7, lowerDist(dx, dz)));
  }
  f *= 1 - 0.92 * gladeAt(x, z); // les do paseky přechází pozvolna
  f *= smooth(24, 38, Math.hypot(x - WINDMILL.x, z - WINDMILL.z)) * smooth(3, 8, waterwayDist(x, z));
  // průhled z výchozího místa na městečko a hrad
  const dx = START.x - x, dz = z - START.z;
  if (dx > 0 && dx < 230) f *= smooth(0, 14, Math.max(dz - 7 - dx * 0.3, -dz - 9 - dx * 0.5));
  return f;
}
/** Nad 0,45 převažují smrky, pod tím listnáče. */
export const coniferAt = (x, z) => noise(x / 60 + 8, z / 60);
const needleShare = (x, z) => smooth(0.35, 0.55, coniferAt(x, z));
/** Kolik listí a jehličí leží na zemi (0–1), na vyšlapané cestě a dlažbě nic. Odpovídá barvě povrchu. */
export function litterAt(x, z) {
  const f = forestAt(x, z) * smooth(1.6, 2.8, sampleGrid(PD, x, z)) * (1 - pavedAt(x, z)), n = needleShare(x, z);
  const s = screeAt(x, z);
  return { leaf: f * (1 - n) * (1 - s), needle: f * n * (1 - s) };
}
export const flowersAt = (x, z) => {
  const f = smooth(0.52, 0.66, fbm(x / 28 + 5, z / 28 + 90, 2));
  return f && f * (1 - forestAt(x, z) * 0.6) * (1 - gladeAt(x, z) * 0.75);
};

const CROP_SOIL = { obili: [0.42, 0.29, 0.075], zeli: [0.15, 0.10, 0.055], slunecnice: [0.20, 0.17, 0.05], oranice: [0.17, 0.105, 0.06] };
/** Kolik trávy zbude: na oraných polích a na dvoře statku žádná. */
const meadow = (x, z) => {
  const { field, inside } = fieldAt(x, z);
  return (CROP_SOIL[field.kind] ? smooth(1, -1, inside) : 1) * smooth(9, 16, farmDist(x, z)) * smooth(2.5, 4.5, Math.hypot(x - SHELTER.x, z - SHELTER.z)) * (1 - theatreWorn(x, z));
};
/** Výška trávy pro vykreslení, v lese a na pasece nižší. */
function turf(x, z, pd, paved, forest, needles) {
  const mown = lerp(0.35, 1, smooth(80, 98, townDist(x, z))) * (1 - worn(x, z) * 0.9); // mezi domy je posekáno
  return mown * smooth(1.6, 3.6, pd) * smooth(0.98, 1.08, shore(x, z)) * meadow(x, z) * (1 - paved) * (1 - forest * 0.55 - needles * 0.35) * (1 - gladeAt(x, z) * 0.6 * noise(x / 4 + 7, z / 4)) * (1 - screeAt(x, z));
}
/** Totéž s břehem potoka, jen uvnitř jemné sítě. */
export function bankTurf(x, z) {
  const forest = forestAt(x, z);
  return turf(x, z, sampleGrid(PD, x, z), pavedAt(x, z), forest, forest * needleShare(x, z)) * bankGrass(x, z) * smooth(0.3, 0.8, springTrail(x, z));
}
/** Výška země a trávy kolem potoka pro shader trávy. */
export function bankTexture() {
  const [nx, nz] = bedSize, data = new Uint16Array(nx * nz * 4), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = BED.x + i * BED.cell, z = BED.z + j * BED.cell;
    data.set([half(bedHeight(x, z)), half(bankTurf(x, z)), 0, half(1)], (j * nx + i) * 4);
  }
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Jemná síť země kolem potoka. Barvy, masky i normály na okraji navazují na hrubou síť. */
function brookGround(col, mask, normal, mat) {
  const [nx, nz] = bedSize, geo = new THREE.PlaneGeometry(BED.w, BED.d, nx - 1, nz - 1).rotateX(-Math.PI / 2).translate(BED.x + BED.w / 2, 0, BED.z + BED.d / 2);
  const pos = geo.attributes.position, colors = [], masks = [], spur = [], normals = [], c = new THREE.Color(), n = new THREE.Vector3();
  const clay = new THREE.Color(0.17, 0.105, 0.052), mud = new THREE.Color(0.062, 0.046, 0.028), gravel = new THREE.Color(0.17, 0.145, 0.10);
  const pick = (attr, size, x, z) => {
    const gx = clamp((x + HALF) / CELL, 0, N - 0.001), gz = clamp((z + HALF) / CELL, 0, N - 0.001), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, o = j * W + i;
    const at = (k, a) => attr[k * size + a];
    return Array.from({ length: size }, (_, a) => u + v <= 1 ? at(o, a) + (at(o + 1, a) - at(o, a)) * u + (at(o + W, a) - at(o, a)) * v
      : at(o + W + 1, a) + (at(o + W, a) - at(o + W + 1, a)) * (1 - u) + (at(o + 1, a) - at(o + W + 1, a)) * (1 - v));
  };
  const dug = (x, z) => heightAt(x, z) - sampleGrid(H, x, z), e = BED.cell;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), s = bankDist(x, z) + (noise(x * 1.9, z * 1.9) - 0.5) * 0.3;
    pos.setY(k, bedHeight(x, z));
    c.fromArray(pick(col, 3, x, z));
    c.lerp(clay, smooth(1, 0.45, s) * 0.85).lerp(mud, smooth(0.35, 0.08, s) * 0.9).lerp(gravel, smooth(-0.1, -0.4, s) * 0.8);
    colors.push(c.r, c.g, c.b); masks.push(...pick(mask, 4, x, z)); spur.push(...springAxis(x, z));
    n.fromArray(pick(normal, 3, x, z)); n.divideScalar(n.y);
    n.x -= (dug(x + e, z) - dug(x - e, z)) / (2 * e); n.z -= (dug(x, z + e) - dug(x, z - e)) / (2 * e);
    normals.push(...n.normalize());
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geo.setAttribute('aMask', new THREE.Float32BufferAttribute(masks, 4)); geo.setAttribute('aSpur', new THREE.Float32BufferAttribute(spur, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.renderOrder = 1;
  return mesh;
}
const shade = new THREE.Color(), SHADES = [
  new THREE.Color(0.42, 0.33, 0.10), new THREE.Color(0.23, 0.16, 0.085), new THREE.Color(0.2, 0.14, 0.075), new THREE.Color(0.095, 0.115, 0.036), new THREE.Color(0.085, 0.085, 0.032), new THREE.Color(0.105, 0.112, 0.108), new THREE.Color(0.075, 0.06, 0.032), new THREE.Color(0.10, 0.12, 0.09), new THREE.Color(0.36, 0.265, 0.16),
];
export function colorAt(x, z, h, out) {
  const n = fbm(x / 34, z / 34, 3), field = noise(x / 75 + 20, z / 75);
  out.setRGB(lerp(0.11, 0.24, n), lerp(0.17, 0.27, n), 0.045);
  if (field > 0.62) out.lerp(SHADES[0], smooth(0.62, 0.68, field) * 0.55);
  const { field: crop, inside } = fieldAt(x, z), soil = CROP_SOIL[crop.kind];
  if (soil && inside > -1) out.lerp(shade.setRGB(...soil), smooth(-1, 1.5, inside) * 0.92);
  out.lerp(SHADES[1], smooth(17, 9, farmDist(x, z)) * 0.8); // udusaný dvůr
  out.lerp(SHADES[2], smooth(5, 2.5, Math.hypot(x - SHELTER.x, z - SHELTER.z)) * 0.8); // ušlapáno u altánku
  out.lerp(SHADES[2], worn(x, z) * 0.75);
  out.lerp(SHADES[3], gladeAt(x, z) * 0.75); // na pasece mech
  out.lerp(SHADES[4], forestAt(x, z) * 0.8);
  out.lerp(SHADES[8], theatreWorn(x, z) * 0.85); // ušlapaná mýtina divadla
  out.lerp(SHADES[5], screeAt(x, z) * 0.95);
  out.lerp(SHADES[6], smooth(1.06, 0.94, shore(x, z))); // bahno u vody
  out.lerp(SHADES[7], smooth(120, 330, h) * 0.6);
  return out;
}

/** Dílec země z polí 2 × 2. Krajní pole drží všechny body obvodu, aby vedle jemného dílce nevznikly škvíry. */
export function coarseIndex(row, col, size, stride) {
  const out = [], at = (i, j) => (row + j) * stride + col + i;
  for (let j = 0; j < size; j += 2) for (let i = 0; i < size; i += 2) {
    const a = at(i, j), b = at(i, j + 2), c = at(i + 2, j + 2), d = at(i + 2, j);
    if (i && j && i + 2 < size && j + 2 < size) { out.push(a, b, d, b, c, d); continue; }
    const rim = [a, ...(i ? [] : [at(0, j + 1)]), b, ...(j + 2 < size ? [] : [at(i + 1, size)]), c, ...(i + 2 < size ? [] : [at(size, j + 1)]), d, ...(j ? [] : [at(i + 1, 0)])];
    rim.forEach((p, k) => out.push(at(i + 1, j + 1), p, rim[(k + 1) % rim.length]));
  }
  return out;
}

/** hills: na kolik polí se dělí vzdálené kopce. */
const grassHeight = (k, x, z, paved, forest, needles) => turf(x, z, Math.min(PD[k], GD[k]), paved, forest, needles) * smooth(0.9, 2, brookDist(x, z));

/** Světlina v jehličnatém lese (0–1): dost daleko od kmenů, a ani tam ne všude. near: vzdálenost nejbližšího stromu. */
export const sunny = (x, z, near) => smooth(3.8, 6, near) * smooth(0.4, 0.62, noise(x / 10 + 70, z / 10 + 31));
/** Vzdálenost nejbližšího stromu, dál než 8 m vrací 8. trees: matice stromů. */
export function treeGaps(trees) {
  const cells = new Map(), key = (i, j) => i * 1000 + j;
  for (const { elements: m } of trees) { const k = key(Math.floor(m[12] / 8), Math.floor(m[14] / 8)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(m); }
  return (x, z) => {
    const i = Math.floor(x / 8), j = Math.floor(z / 8);
    let best = 8;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of cells.get(key(i + a, j + b)) ?? []) best = Math.min(best, Math.hypot(m[12] - x, m[14] - z));
    return best;
  };
}

export function createTerrain(scene, hills = 150) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, N, N).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), mask = new Float32Array(pos.count * 4), spur = new Float32Array(pos.count * 2);
  const tex = new Uint16Array(pos.count * 4), c = new THREE.Color(), half = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = H[k];
    pos.setY(k, h);
    colorAt(x, z, h, c).toArray(col, k * 3);
    const paved = pavedAt(x, z);
    const forest = forestAt(x, z), needles = forest * needleShare(x, z), scree = screeAt(x, z);
    const fallen = 1 - theatreWorn(x, z) * 0.5; // na mýtině divadla prosvítá mezi listím hlína
    mask.set([Math.min(PD[k], GD[k]), paved, needles * (1 - scree) * fallen, lerp((forest - needles) * fallen, -1, scree)], k * 4); // cesta, dlažba, jehličí, listí (záporné je kamenná drť)
    tex[k * 4] = half(h);
    tex[k * 4 + 1] = half(grassHeight(k, x, z, paved, forest, needles));
    tex[k * 4 + 2] = half(flowersAt(x, z));
    spur.set(x < -385 || x > -316 || z < 202 || z > 269 ? [99, 99] : springAxis(x, z), k * 2); // jinde pěšina ke studánce není
    tex[k * 4 + 3] = half(1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMask', new THREE.BufferAttribute(mask, 4));
  geo.setAttribute('aSpur', new THREE.BufferAttribute(spur, 2));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 });
  const needles = { value: needleTexture() };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNeedles = needles;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMask; attribute vec2 aSpur; varying vec2 vSpur; varying vec4 vMask; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vSpur = aSpur; vW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMask; varying vec2 vSpur; varying vec3 vW; uniform sampler2D uNeedles;
      float th(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }
      float bump; `)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float nA = tn(vW.xz*0.9), nB = tn(vW.xz*4.3), nC = tn(vW.xz*17.0);
      float fd = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
      bump = (nB*0.6 + nC*0.4*fd);
      diffuseColor.rgb *= 0.62 + 0.4*nA + 0.36*bump;
      // lesní podklad: rezavé jehličí pod smrky, okrové listí pod listnáči
      if (vMask.z + vMask.w > 0.01) {
        vec2 litter = smoothstep(0.3, 0.8, vMask.zw + (nA-0.5)*0.55 + (nB-0.5)*0.35);
        vec3 needle = mix(vec3(0.12,0.066,0.026), vec3(0.27,0.15,0.056), nB*0.5 + mix(0.5, nC, fd)*0.5);
        float bare = smoothstep(0.25, 0.6, tn(vW.xz*0.33 + 40.0));
        vec2 lp = vW.xz*5.5 + vec2(nB, nA)*1.6; float leafId = th(floor(lp));
        vec3 leaf = mix(vec3(0.15,0.085,0.03), vec3(0.27,0.165,0.05), nB);
        vec3 fallen = leafId > 0.8 ? vec3(0.46,0.27,0.045) : leafId > 0.62 ? vec3(0.36,0.13,0.035) : leafId > 0.4 ? vec3(0.22,0.12,0.04) : leaf;
        leaf = mix(leaf, fallen, fd*0.75*(1.0 - smoothstep(0.32, 0.48, length(fract(lp)-0.5))));
        diffuseColor.rgb = mix(diffuseColor.rgb, needle, litter.x*mix(0.5, 0.9, bare)); // místy prosvítá mech
        diffuseColor.rgb = mix(diffuseColor.rgb, leaf, litter.y*0.8);
        float close = litter.x*(1.0 - smoothstep(14.0, 38.0, length(vViewPosition)));
        if (close > 0.0) { // jednotlivé jehličky, hustota se mění po kouscích
          vec4 nd = texture2D(uNeedles, vW.xz/${NEEDLE_TILE.toFixed(1)}); float some = mix(0.08, 0.5, bare) + (nA-0.5)*0.75;
          float shown = close*(1.0 - smoothstep(some - 0.06, some + 0.06, nd.b));
          diffuseColor.rgb *= 1.0 - 0.45*nd.a*close*smoothstep(0.1, 0.6, some);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.15,0.066,0.022), vec3(0.56,0.29,0.1), nd.r*nd.r), nd.g*shown*0.9);
        }
      }
      // mezi kameny v suti leží šedá drť
      float grit = smoothstep(0.1, 0.6, -vMask.w + (nB-0.5)*0.3);
      if (grit > 0.0) {
        vec2 gp = vW.xz*6.5, gi = floor(gp); float near1 = 9.0, near2 = 9.0, chipId = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { // nejbližší dva kamínky, mezi nimi je spára
          vec2 gc = gi + vec2(i, j); float id = th(gc), gd = length(gc + 0.15 + 0.7*vec2(id, th(gc + 17.3)) - gp)*(0.8 + 0.5*th(gc + 5.1));
          if (gd < near1) { near2 = near1; near1 = gd; chipId = id; } else near2 = min(near2, gd);
        }
        vec3 chip = mix(vec3(0.045,0.058,0.058), vec3(0.125,0.152,0.148), fract(chipId*7.7))*mix(0.35, 1.0, smoothstep(0.02, 0.22, near2 - near1))*(1.15 - 0.5*near1);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.06,0.075,0.074), chip, fd)*(0.8 + 0.4*nB), grit);
      }
      float path = 1.0 - smoothstep(1.3, 2.7, vMask.x + (nA-0.5)*1.5 + (nB-0.5)*0.7);
      path = max(path, 0.9*(1.0 - smoothstep(0.3, 0.75, abs(vSpur.x) + (nA-0.5)*0.3 + (nB-0.5)*0.3))*(1.0 - smoothstep(0.0, 0.6, vSpur.y))); // úzká pěšina ke studánce
      vec3 dirt = mix(vec3(0.17,0.115,0.055), vec3(0.31,0.215,0.115), bump) * (0.8+0.35*nA);
      dirt = mix(dirt, vec3(0.34,0.28,0.20), smoothstep(0.80, 0.95, nC)*fd*0.35);
      dirt *= 1.0 + 0.45*clamp(vMask.z + vMask.w, 0.0, 1.0); // v lese je pěšina světlejší než podklad
      diffuseColor.rgb = mix(diffuseColor.rgb, dirt, path);
      vec2 cb = vW.xz*1.5; cb.x += 0.5*mod(floor(cb.y),2.0); vec2 cf = abs(fract(cb)-0.5);
      float gap = smoothstep(0.38,0.49,max(cf.x,cf.y))*fd;
      vec3 cob = mix(vec3(0.17,0.15,0.15), vec3(0.29,0.26,0.24), th(floor(cb)))*(1.0-0.6*gap);
      diffuseColor.rgb = mix(diffuseColor.rgb, cob, vMask.y);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, vMask.y);')
      // dlažba má jen slabý odlesk, s plným by proti nízkému slunci vypadala jako mokrá
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1.0 - 0.5*vMask.y; reflectedLight.indirectSpecular *= 1.0 - 0.5*vMask.y;');
  };
  group.add(brookGround(col, mask, geo.attributes.normal.array, mat));
  // pod jemnou sítí potoka hrubá není
  for (let z = BED.z; z < BED.z + BED.d; z += CELL) {
    const first = ((z + HALF) / CELL * N + (BED.x + HALF) / CELL) * 6;
    geo.index.array.fill(0, first, first + BED.w / CELL * 6);
  }
  // Dílce sdílejí vrcholy i normály. Vlastní indexy a meze umožní ořez mimo záběr.
  const tile = 50, parts = [];
  for (let row = 0; row < N; row += tile) for (let col = 0; col < N; col += tile) {
    const part = new THREE.BufferGeometry();
    for (const attr of ['position', 'normal', 'color', 'aMask', 'aSpur']) part.setAttribute(attr, geo.attributes[attr]);
    const indices = new Uint32Array(tile * tile * 6);
    let min = Infinity, max = -Infinity;
    for (let j = 0; j <= tile; j++) {
      const start = ((row + j) * N + col) * 6;
      if (j < tile) indices.set(geo.index.array.subarray(start, start + tile * 6), j * tile * 6);
      for (let i = 0; i <= tile; i++) {
        const h = H[(row + j) * W + col + i];
        min = Math.min(min, h); max = Math.max(max, h);
      }
    }
    part.setIndex(new THREE.BufferAttribute(indices, 1));
    const x = col * CELL - HALF, z = row * CELL - HALF;
    part.boundingBox = new THREE.Box3(new THREE.Vector3(x, min, z), new THREE.Vector3(x + tile * CELL, max, z + tile * CELL));
    part.boundingSphere = part.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(part, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1; // až po stromech a trávě, zakryté pixely se pak nepočítají
    group.add(mesh);
    if (indices[0] === indices[1] || indices.some((v, i) => i % 3 === 0 && v === indices[i + 1])) continue; // díra pro potok
    const simple = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(part.attributes)) simple.setAttribute(name, attr);
    simple.setIndex(coarseIndex(row, col, tile, W));
    simple.boundingBox = part.boundingBox; simple.boundingSphere = part.boundingSphere;
    const far = new THREE.Mesh(simple, mat);
    far.receiveShadow = true; far.renderOrder = 1; far.visible = false;
    group.add(far); parts.push({ mesh, far });
  }
  /** Dílce dál než range se kreslí hrubě. */
  const update = (camera, range) => {
    for (const { mesh, far } of parts) mesh.visible = !(far.visible = mesh.geometry.boundingBox.distanceToPoint(camera.position) > range);
  };

  // vzdálené kopce: hrubá síť, pod hratelnou plochou zapuštěná. U okraje jen málo, jinak by za ním byl tmavý příkop.
  const paint = (x, z, h, out) => paintWoods(x, z, Math.max(woodland(x, z), hvozdShade(x, z)), 0.8 * smooth(HALF + 20, HALF + 380, Math.max(Math.abs(x), Math.abs(z))), colorAt(x, z, h, out));
  const far = new THREE.PlaneGeometry(6000, 6000, hills, hills).rotateX(-Math.PI / 2);
  const fp = far.attributes.position, fc = new Float32Array(fp.count * 3);
  for (let k = 0; k < fp.count; k++) {
    const x = fp.getX(k), z = fp.getZ(k), h = rawHeight(x, z);
    fp.setY(k, h);
    paint(x, z, h, c);
    c.toArray(fc, k * 3);
  }
  far.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  far.computeVertexNormals(); // ještě před zapuštěním, ať okraj navazuje i stínem
  for (let k = 0; k < fp.count; k++) { const d = HALF - Math.max(Math.abs(fp.getX(k)), Math.abs(fp.getZ(k))); if (d > 1) fp.setY(k, fp.getY(k) - (d > 70 ? 40 : 1800 / hills)); }
  const horizon = new THREE.Group();
  horizon.add(createBeside(farHeight(far, 6000, hills)), createHvozd(far, 6000, hills, rawHeight, paint), new THREE.Mesh(far, new THREE.MeshLambertMaterial({ vertexColors: true })));
  horizon.traverse((o) => { o.renderOrder = 2; }); // až po všem blízkém, zakryté pixely se pak nepočítají
  group.add(horizon);
  scene.add(group);

  const dataTex = new THREE.DataTexture(tex, W, W, THREE.RGBAFormat, THREE.HalfFloatType);
  dataTex.minFilter = dataTex.magFilter = THREE.LinearFilter;
  dataTex.needsUpdate = true;
  /** Ve světlinách mezi smrky poroste tráva a jehličí prořídne. Volá se, až stojí stromy. */
  function lighten(trees) {
    const gap = treeGaps(trees);
    for (let k = 0; k < pos.count; k++) {
      if (mask[k * 4 + 2] < 0.3) continue;
      const x = pos.getX(k), z = pos.getZ(k), light = sunny(x, z, gap(x, z)), now = THREE.DataUtils.fromHalfFloat(tex[k * 4 + 1]);
      if (!light) continue;
      tex[k * 4 + 1] = half(Math.max(now, grassHeight(k, x, z, mask[k * 4 + 1], 0, 0) * light * 0.6));
      mask[k * 4 + 2] *= 1 - 0.5 * light;
    }
    geo.attributes.aMask.needsUpdate = dataTex.needsUpdate = true;
  }
  return { dataTex, update, lighten };
}

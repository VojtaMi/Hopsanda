// Suťové pole pod hradem: drobná suť jen k vidění, velké balvany jsou pevné a dá se po nich skákat.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { SCREE, heightAt, normalAt, pathDist, screeAt, screePoint } from './terrain.js';
import { lerp, rng } from './utils.js';
import { scatter } from './vegetation.js';

const GREY = [0x6c7674, 0x59625f, 0x7d8580, 0x505a5a];

/** Hranatý blok z prstenců bodů [výška, poloměr], dole tmavší. */
export function block(rings, sides, color, rand, rough = 0.16) {
  const pts = [], turn = rand() * 6.28;
  for (const [y, r] of rings) for (let i = 0; i < sides; i++) {
    const a = turn + ((i + (rand() - 0.5) * 0.5) / sides) * 6.28, q = r * (1 + (rand() - 0.5) * rough * 2);
    pts.push(new THREE.Vector3(Math.cos(a) * q, y + (rand() - 0.5) * rough * 0.4, Math.sin(a) * q));
  }
  const hull = new ConvexGeometry(pts), { position, normal } = hull.attributes, seen = [];
  for (let i = 0; i < position.count; i += 3) if (normal.getY(i) > -0.45) for (let k = i; k < i + 3; k++) seen.push(k);
  hull.setIndex(seen); // spodek leží v zemi
  const geo = new Builder().add(hull, color).geometry(), p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) { const k = lerp(0.42, 1, Math.min(1, Math.max(0, (p.getY(i) + 0.45) / 0.8))); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return geo;
}

/** Balvany: v poli s rozestupem na skok, pod ním pár odvalených v trávě. */
function placeBoulders() {
  const rand = rng(1409), out = [];
  for (let i = 0; i < 900 && out.length < 30; i++) {
    const loose = i > 600, { x, z } = screePoint(loose ? lerp(1, 1.3, rand()) : rand(), (rand() - 0.5) * 2.2), s = screeAt(x, z);
    if (loose ? s > 0.3 : s < 0.75) continue;
    const r = loose ? lerp(0.5, 0.85, rand()) : lerp(0.65, 1.05, rand());
    if (pathDist(x, z) < 6 || out.some((b) => Math.hypot(b.x - x, b.z - z) < (loose ? 5 : 6.2))) continue;
    out.push({ x, z, r, y: heightAt(x, z), rot: rand() * 6.28 });
  }
  return out;
}
export const BOULDERS = placeBoulders();

function placeStones(kinds) {
  const rand = rng(1410), items = [], up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const q = new THREE.Quaternion(), spin = new THREE.Quaternion(), e = new THREE.Euler(), STEP = 0.62, R = SCREE.length;
  const mid = screePoint(0.5, 0);
  for (let gx = mid.x - R; gx < mid.x + R; gx += STEP) for (let gz = mid.z - R; gz < mid.z + R; gz += STEP) {
    const x = gx + (rand() - 0.5) * 0.5, z = gz + (rand() - 0.5) * 0.5, s = screeAt(x, z), pick = rand(), big = rand(), a = rand(), b = rand(), c = rand();
    if (pick > s * 1.15 || BOULDERS.some((o) => Math.hypot(o.x - x, o.z - z) < o.r * 0.85)) continue;
    const r = lerp(0.24, 0.56, big ** 1.8);
    q.setFromUnitVectors(up, normalAt(x, z, n)).multiply(spin.setFromEuler(e.set((a - 0.5) * 0.9, b * 6.28, (c - 0.5) * 0.9)));
    items.push([Math.floor(a * 997) % kinds, new THREE.Matrix4().compose(at.set(x, heightAt(x, z) + r * 0.12, z), q, size.set(r * (0.9 + b * 0.35), r * (0.75 + c * 0.35), r))]);
  }
  return items;
}

let boulders = null;
const caster = new THREE.Raycaster(), side = new THREE.Vector3();
/** Bod a normála na stěně balvanu ve směru dir a ve výšce y. Nad stěnou nebo pod ní null. */
export function boulderWall({ x, z, r }, dir, y) {
  side.set(-Math.sin(dir), 0, -Math.cos(dir));
  caster.set(new THREE.Vector3(x - side.x * r * 1.6, y, z - side.z * r * 1.6), side); caster.far = r * 1.6;
  const hit = boulders && caster.intersectObject(boulders)[0];
  return hit ? { point: hit.point, normal: hit.face.normal } : null;
}

export function createScree(scene, uTime) {
  const rand = rng(1411);
  const models = GREY.map((color, i) => {
    const flat = i % 2 ? 0.55 : 0.75;
    return [block([[-0.6, 0.85], [0.1, 1.05], [flat, 0.72]], 5, color, rand), block([[-0.4, 1], [flat, 0.8]], 4, color, rand)];
  });
  const stones = scatter(scene, models, placeStones(models.length), uTime, { swap: 20, fade: [230, 300], sway: false, patch: 20, side: THREE.FrontSide });

  const b = new Builder(), shapes = GREY.map((color) => block([[-1.2, 0.95], [0.4, 1.02], [1, 0.78]], 7, color, rand, 0.07));
  const colors = [];
  BOULDERS.forEach(({ x, y, z, r, rot }, i) => {
    const shape = shapes[i % shapes.length];
    b.at(x, y, z, rot).add(shape.clone().scale(r, r, r), 0xffffff);
    colors.push(...shape.attributes.color.array);
    addSolid({ x, z, r, top: (t) => y + r * (t < 0.76 ? 1 : 1 - (t - 0.76) * 2) });
  });
  const geo = b.geometry();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh); boulders = mesh;
  return stones;
}

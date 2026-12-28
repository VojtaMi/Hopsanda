// Rybník s rákosím, molem a kachnami, na západním břehu mlýn s otáčivým kolem.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { rng } from './utils.js';
import { CELL, HALF, POND, heightAt, pathDist, shore, waterDepth } from './terrain.js';

export const MILL = { x: -265.5, z: 297 };
const WHEEL = { x: -260.1, z: 294.5, y: POND.level + 1.5, r: 2.7 };
const PIER = { x: -206, z0: 313.5, z1: 301, y: POND.level + 0.55 };

function water(scene, uTime) {
  const pos = [], depth = [], index = [], ids = new Map();
  const vertex = (i, j) => {
    const key = i * 1000 + j;
    if (!ids.has(key)) {
      const x = i * CELL - HALF, z = j * CELL - HALF;
      ids.set(key, ids.size); pos.push(x, POND.level, z); depth.push(POND.level - heightAt(x, z));
    }
    return ids.get(key);
  };
  const cell = (v) => Math.round((v + HALF) / CELL);
  for (let j = cell(POND.z - 48); j < cell(POND.z + 48); j++) for (let i = cell(POND.x - 58); i < cell(POND.x + 58); i++) {
    const corners = [[i, j], [i, j + 1], [i + 1, j], [i + 1, j + 1]];
    if (!corners.some(([a, b]) => shore(a * CELL - HALF, b * CELL - HALF) < 1.06)) continue;
    const [a, b, c, d] = corners.map(([p, q]) => vertex(p, q));
    index.push(a, b, c, c, b, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  // odraz oblohy z mapy prostředí, krajina se kvůli výkonu neodráží
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b3a3d, roughness: 0.1, metalness: 0, envMapIntensity: 1.6, transparent: true });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'attribute float aDepth; varying float vDepth; varying vec2 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = aDepth; vP = position.xz;');
    s.fragmentShader = 'uniform float uTime; varying float vDepth; varying vec2 vP;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float edge = vDepth + 0.05*sin(uTime*1.1 + vP.x*0.7 + vP.y*0.5);
        diffuseColor.a = smoothstep(0.0, 0.7, edge)*0.42 + 0.5;
        diffuseColor.rgb = mix(vec3(0.32,0.36,0.30), diffuseColor.rgb, smoothstep(0.02, 0.22, edge));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float wf = 1.0/(1.0 + length(vViewPosition)*0.03);
        vec2 wv = vec2(cos(vP.x*1.7 + vP.y*0.6 + uTime*1.3) + 0.6*cos(vP.x*3.9 - vP.y*2.3 - uTime*1.9), cos(vP.y*1.9 - vP.x*0.7 + uTime*1.1) + 0.6*cos(vP.y*4.3 + vP.x*2.1 + uTime*2.2));
        normal = normalize(normal + mat3(viewMatrix)*vec3(wv.x, 0.0, wv.y)*0.035*wf);`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.renderOrder = 2;
  scene.add(mesh);
}

/** Rákosí v mělčině, mezery nechává u mola, zátoky a cest. */
export function reeds() {
  const rand = rng(515), out = [];
  for (let k = 0; k < 9000 && out.length < 520; k++) {
    const x = POND.x + (rand() - 0.5) * 112, z = POND.z + (rand() - 0.5) * 92, e = shore(x, z), a = Math.atan2(z - POND.z, x - POND.x);
    if (e < 0.86 || e > 1.02 || Math.sin(a * 5 + 1) + Math.sin(a * 2.3) < -0.1) continue;
    if (Math.abs(x - PIER.x) < 5 && z > POND.z || x < -243 && z > 282 || pathDist(x, z) < 3) continue;
    out.push({ x, z, s: 0.75 + rand() * 0.6, rot: rand() * 6.28 });
  }
  return out;
}

function mill(scene, b, glow) {
  const { x, z } = MILL, y = POND.level + 0.6, w = 8, d = 11, h = 6.2, S = 0x968a78, P = 0xe6d8bd, D = 0x553a26;
  b.at(x, y, z); glow.at(x, y, z);
  b.box(w, 6, d, S, 0, -0.2, 0); // kamenné přízemí i se základy
  b.box(w - 0.2, h - 2.6, d - 0.2, P, 0, 2.6 + (h - 2.6) / 2, 0);
  const gable = new THREE.Shape([[-w / 2, h - 0.2], [w / 2, h - 0.2], [0, h + 4]].map((p) => new THREE.Vector2(...p)));
  b.add(new THREE.ExtrudeGeometry(gable, { depth: d - 0.2, bevelEnabled: false }), 0x8a6440, 0, 0, -d / 2 + 0.1);
  const roof = new THREE.Shape([[-w / 2 - 0.6, h - 0.75], [0, h + 4.05], [w / 2 + 0.6, h - 0.75], [w / 2 + 0.6, h - 0.4], [0, h + 4.45], [-w / 2 - 0.6, h - 0.4]].map((p) => new THREE.Vector2(...p)));
  b.add(new THREE.ExtrudeGeometry(roof, { depth: d + 1, bevelEnabled: false }), 0x7c4630, 0, 0, -d / 2 - 0.5);
  // hrázdění
  for (const s of [-1, 1]) {
    for (const u of [2.75, h - 0.2]) b.box(0.14, 0.24, d, D, s * (w / 2 - 0.05), u, 0).box(w, 0.24, 0.14, D, 0, u, s * (d / 2 - 0.05));
    for (let i = -2; i <= 2; i++) b.box(0.14, h - 2.8, 0.22, D, s * (w / 2 - 0.05), h / 2 + 1.3, i * 2.65);
    for (let i = -1; i <= 1; i++) b.box(0.22, h - 2.8, 0.14, D, i * 3.85, h / 2 + 1.3, s * (d / 2 - 0.05));
    for (const i of [-1.33, 0, 1.33]) glow.box(0.1, 1.1, 0.9, i ? 0xffb85c : 0xffc878, s * (w / 2), 4.4, i * 2);
    glow.box(0.9, 1.1, 0.1, 0xffb85c, -1.9, 4.4, s * (d / 2)); b.box(0.9, 1.1, 0.12, 0x3a3f52, 1.9, 4.4, s * (d / 2));
  }
  b.box(0.16, 2.3, 1.7, 0x4b3021, -w / 2 - 0.02, 1.15, 1).box(0.2, 0.2, 2.1, D, -w / 2 - 0.03, 2.4, 1).box(1, 0.2, 2.2, S, -w / 2 - 0.45, 0.02, 1);
  b.box(1, 2.4, 1, 0x7d5a4a, 2, h + 3.4, -2.6);
  // pytle mouky, mlýnský kámen a lavička u vrat
  for (const [px, py, pz] of [[-4.7, 0.3, -1.2], [-4.75, 0.3, -2.1], [-4.7, 0.85, -1.65]]) b.add(new THREE.IcosahedronGeometry(0.46, 1).scale(0.85, 0.75, 1.05), 0xd9c9a4, px, py, pz);
  b.add(new THREE.CylinderGeometry(0.95, 0.95, 0.26, 16), 0xa39a8b, -4.35, 0.8, 3.7, 0, 0, Math.PI / 2 - 0.22).add(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 8), 0x3c342c, -4.37, 0.8, 3.7, 0, 0, Math.PI / 2 - 0.22);
  addSolid({ x, z, hw: w / 2 + 0.2, hd: d / 2 + 0.2, top: (lx) => y + h + 0.3 + 4 * (1 - Math.min(1, Math.abs(lx) / (w / 2))) });
  // ložisko a stavidlo
  b.at(WHEEL.x, WHEEL.y, WHEEL.z).box(0.4, 5, 0.4, D, 1, -2.4, 0).box(0.7, 0.3, 0.7, D, 1, 0.1, 0);
  b.at(WHEEL.x + 0.2, POND.level, WHEEL.z).box(0.3, 3, 0.3, D, -1, 0, -4).box(0.3, 3, 0.3, D, 1.4, 0, -4).box(2.9, 0.25, 0.3, D, 0.2, 1.4, -4).box(2.2, 1.2, 0.12, 0x6d4b30, 0.2, 0.5, -4);

  const wheel = new Builder(), W = 0x5d412b, r = WHEEL.r, n = 16;
  for (const s of [-0.5, 0.5]) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    wheel.box(0.12, 0.34, (2 * Math.PI * r) / n + 0.06, i % 3 ? W : 0x6a4c31, s, Math.cos(a) * r, Math.sin(a) * r, a, 0, 0);
    if (i % 4 === 0) wheel.box(0.1, r, 0.18, W, s, Math.cos(a) * r / 2, Math.sin(a) * r / 2, a, 0, 0);
  }
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; wheel.box(1, 0.62, 0.07, 0x7a5a3a, 0, Math.cos(a) * (r + 0.1), Math.sin(a) * (r + 0.1), a, 0, 0); }
  wheel.add(new THREE.CylinderGeometry(0.17, 0.17, 2.6, 8), 0x3c2a1c, 0, 0, 0, 0, 0, Math.PI / 2);
  const mesh = wheel.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  mesh.position.set(WHEEL.x, WHEEL.y, WHEEL.z);
  scene.add(mesh);
  addSolid({ x: WHEEL.x, z: WHEEL.z, hw: 0.9, hd: r, top: WHEEL.y + r, noStand: true });
  return mesh;
}

export function createPond(scene, uTime) {
  const b = new Builder(), glow = new Builder(), rand = rng(88);
  water(scene, uTime);
  const wheel = mill(scene, b, glow);

  // --- molo ---
  const L = PIER.z0 - PIER.z1, mz = (PIER.z0 + PIER.z1) / 2;
  b.at(PIER.x, PIER.y, mz);
  for (let i = 0; i < L / 0.42; i++) b.box(2.1, 0.08, 0.37, i % 3 ? 0x8a6846 : 0x76583a, (rand() - 0.5) * 0.08, -0.04, -L / 2 + (i + 0.5) * 0.42);
  for (const s of [-1, 1]) {
    b.box(0.14, 0.18, L, 0x5a3d28, s * 0.8, -0.17, 0);
    for (let i = 0; i < 4; i++) b.add(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 7), 0x4b3524, s * 0.98, -1.3, -L / 2 + 0.3 + i * (L / 3.6));
  }
  addSolid({ x: PIER.x, z: mz, hw: 1.05, hd: L / 2, top: PIER.y, bottom: PIER.y - 0.3 });
  // --- loďka přivázaná u mola ---
  {
    const boat = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.72, 0.5, 1.9);
    b.at(PIER.x + 2.3, POND.level + 0.32, PIER.z1 + 3.4, 0.16).add(boat, 0x7c3f2a).add(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(0.66, 1, 1.8), 0x55402c, 0, -0.14, 0)
      .add(new THREE.TorusGeometry(1, 0.06, 5, 14).rotateX(Math.PI / 2).scale(0.72, 1, 1.9), 0xd8c49a).box(1.3, 0.07, 0.34, 0xa07a50, 0, -0.03, 0.4).box(1.1, 0.07, 0.3, 0xa07a50, 0, -0.03, -0.8);
  }
  // --- lekníny ---
  for (let i = 0; i < 90; i++) {
    const c = i % 3, cx = [-184, -232, -200][c], cz = [268, 257, 262][c], a = rand() * 6.28, r = Math.sqrt(rand()) * 8, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.7;
    if (waterDepth(x, z) < 0.25) continue;
    b.at(x, POND.level + 0.035, z, rand() * 6.28).add(new THREE.CircleGeometry(0.28 + rand() * 0.25, 9, 0.3, 5.7).rotateX(-Math.PI / 2), i % 2 ? 0x3f6a2a : 0x527a30);
    if (i % 5 === 0) b.add(new THREE.ConeGeometry(0.14, 0.16, 6, 1, true).rotateX(Math.PI), 0xf6dfe6, 0, 0.09, 0).add(new THREE.SphereGeometry(0.05, 5, 4), 0xf0c040, 0, 0.08, 0);
  }
  scene.add(b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6, side: THREE.DoubleSide })));
  const lights = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.3, 1.1) }));
  lights.castShadow = false; scene.add(lights);

  // --- rákosí ---
  const clump = new Builder();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4, r = 0.12 + (i % 3) * 0.12, h = 1.5 + (i % 4) * 0.28, t = 0.1 + (i % 3) * 0.05;
    clump.at(Math.cos(a) * r, 0, Math.sin(a) * r, a).add(new THREE.ConeGeometry(0.045, h, 3), i % 2 ? 0x6d7a34 : 0x8a8a42, 0, h / 2, 0, 0, 0, t);
    if (i % 2 === 0) clump.add(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 5), 0x4a2d18, -Math.sin(t) * h * 0.36, h * 0.86, 0, 0, 0, t);
  }
  const list = reeds(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime*1.5 + instanceMatrix[3].x*0.4 + instanceMatrix[3].z*0.3)*position.y*position.y*0.035;');
  };
  const reed = new THREE.InstancedMesh(clump.geometry(), mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(({ x, z, s, rot }, i) => reed.setMatrixAt(i, m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.05, z), q.setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s))));
  reed.receiveShadow = true; reed.computeBoundingSphere();
  scene.add(reed);

  // --- kachny ---
  const duck = new Builder().add(new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 0.65, 1.35), 0x8d7a62, 0, 0.07, 0).add(new THREE.ConeGeometry(0.09, 0.2, 5), 0x6e5d49, 0, 0.14, -0.28, -1.1)
    .add(new THREE.CylinderGeometry(0.05, 0.07, 0.17, 6), 0xe8e2d2, 0, 0.21, 0.2).add(new THREE.SphereGeometry(0.095, 8, 6), 0x1f5b3a, 0, 0.33, 0.22).box(0.07, 0.03, 0.13, 0xe0a030, 0, 0.32, 0.34);
  const dg = duck.geometry(), dm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const ducks = [0, 1, 2, 3].map((i) => { const d = new THREE.Mesh(dg, dm); d.scale.setScalar(i ? 1 - i * 0.12 : 1.15); d.castShadow = true; scene.add(d); return d; });

  let t = 0;
  return {
    update(dt) {
      t += dt;
      wheel.rotation.x += dt * 0.75;
      ducks.forEach((d, i) => { // plují za sebou po protáhlém oblouku
        const a = t * 0.05 - i * 0.055, at = (v) => [POND.x + 4 + Math.cos(v) * 21 + Math.sin(v * 3) * 3, POND.z - 4 + Math.sin(v) * 13], [x, z] = at(a), [nx, nz] = at(a + 0.02);
        d.position.set(x, POND.level + Math.sin(t * 2 + i) * 0.015, z); d.rotation.y = Math.atan2(nx - x, nz - z);
      });
    },
  };
}

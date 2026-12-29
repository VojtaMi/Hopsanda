// Potok od pramene na stráni a dřevěný náhon, který z něj vede vodu na mlýnské kolo.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { rng } from './utils.js';
import { BROOK, FLUME, heightAt, pathDist } from './terrain.js';

/** Hladina potoka: drží se dna a po proudu nikdy nestoupá. */
export function brookLevels() {
  let y = Infinity;
  return BROOK.map(({ x, z }) => (y = Math.min(y, heightAt(x, z) + 0.2)));
}

export function createBrook(scene, uTime) {
  const b = new Builder(), rand = rng(77), W = 0x7a5a3c, D = 0x5a3d28, S = [0x9a958c, 0x857f75, 0xaaa294];
  const pos = [], uv = [], index = [], levels = brookLevels();
  /** Pás vody: body { x, y, z }, půlka šířky a směr napříč. */
  const ribbon = (pts, half) => {
    let run = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, nx = -(c.z - a.z) / l * half, nz = (c.x - a.x) / l * half;
      if (i) run += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y, p.z - pts[i - 1].z);
      const o = pos.length / 3;
      pos.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz); uv.push(-half, run, half, run);
      if (i) index.push(o - 2, o, o - 1, o - 1, o, o + 1);
    });
  };
  ribbon(BROOK.map((p, i) => ({ ...p, y: levels[i] })), 1.05);
  const { x0, z0, x1, z1, x2, z2, y0, y1 } = FLUME;
  ribbon([{ x: x0 - 0.8, y: y0 + 0.02, z: z0 - 0.7 }, { x: x0, y: y0, z: z0 }, { x: x1, y: y1 + 0.02, z: z1 }], 0.38);
  ribbon([{ x: x1, y: y1 + 0.02, z: z1 - 0.38 }, { x: x2, y: y1, z: z2 }, { x: x2, y: y1 - 0.5, z: z2 + 0.45 }, { x: x2, y: y1 - 1.7, z: z2 + 0.8 }], 0.36);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x3d6a70, roughness: 0.15, envMapIntensity: 1.4, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'varying vec2 vFlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;');
    s.fragmentShader = 'uniform float uTime; varying vec2 vFlow;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float w = sin(vFlow.x*9.0 + sin(vFlow.y*1.7)*1.5) * sin(vFlow.y*3.1 - uTime*5.0 + vFlow.x*4.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62,0.74,0.74), smoothstep(0.55, 0.95, w)*0.6);`);
  };
  const water = new THREE.Mesh(g, mat); water.receiveShadow = true; scene.add(water);

  // kameny podél břehů a pramen
  const stone = new THREE.IcosahedronGeometry(1, 0);
  BROOK.forEach(({ x, z }, i) => {
    if (i % 2 || i > BROOK.length - 3) return;
    for (const s of [-1, 1]) {
      const px = x + (rand() - 0.5) * 1.4, pz = z + s * (1.15 + rand() * 0.5), r = 0.16 + rand() * 0.3;
      b.at(px, heightAt(px, pz), pz, rand() * 6).add(stone.clone().scale(r * 1.3, r * 0.8, r), S[i % 3]);
    }
  });
  const p = BROOK[0];
  for (let i = 0; i < 7; i++) { const a = 1.9 + i * 0.42, x = p.x + Math.cos(a) * 1.5, z = p.z + Math.sin(a) * 1.5; b.at(x, heightAt(x, z), z, a).add(stone.clone().scale(0.6, 0.75, 0.55), S[i % 3], 0, 0.2, 0); }

  // --- náhon: dřevěné koryto na kozách ---
  const trough = (ax, ay, az, bx, by, bz) => {
    const l = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az), pitch = -Math.atan2(by - ay, l), y = (ay + by) / 2;
    b.at((ax + bx) / 2, y, (az + bz) / 2, rot);
    b.box(1, 0.1, l, W, 0, -0.2, 0, pitch);
    for (const s of [-1, 1]) b.box(0.09, 0.48, l, W, s * 0.46, -0.02, 0, pitch);
    addSolid({ x: (ax + bx) / 2, z: (az + bz) / 2, rot, hw: 0.5, hd: l / 2, top: y + 0.1, bottom: y - 0.4 });
  };
  const L = Math.hypot(x1 - x0, z1 - z0), n = 8, at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
  for (let i = 0; i < n; i++) trough(...at(i / n), ...at((i + 1) / n));
  trough(x1, y1, z1 - 0.5, x2, y1, z2);
  const rot = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 1; i <= n; i++) {
    const [x, y, z] = at(i / n - 0.02), h = heightAt(x, z), high = y - 0.25 - h;
    if (high < 0.3) continue;
    if (pathDist(x, z) < 2.6) continue; // nad cestou zůstává volno
    b.at(x, h, z, rot);
    for (const s of [-1, 1]) {
      b.box(0.18, high + 0.6, 0.18, D, s * (0.35 + high * 0.06), high / 2 - 0.25, 0, 0, 0, s * 0.12);
      addSolid({ x: x + Math.cos(rot) * s * 0.55, z: z - Math.sin(rot) * s * 0.55, r: 0.12, top: y - 0.3, noStand: true });
    }
    b.box(1.5, 0.16, 0.2, D, 0, high - 0.02, 0);
    if (high > 1.6) b.box(Math.hypot(1.2, high * 0.6), 0.1, 0.08, D, 0, high * 0.5, 0.1, 0, 0, Math.atan2(high * 0.6, 1.2));
  }
  scene.add(b.tiles(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.6 })));
  return L;
}

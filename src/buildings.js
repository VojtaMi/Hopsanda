import * as THREE from 'three';
import { rng } from './utils.js';
import { TOWN, CASTLE, LOOKOUT, START, VIADUCT, heightAt, pathDist } from './terrain.js';
import { addSolid } from './solids.js';
import { Builder } from './builder.js';
import { TOWN_HALL, townHall, square, gatehouse } from './landmarks.js';

const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);

export function createBuildings(scene) {
  const rand = rng(11), deco = rng(47), b = new Builder(), glow = new Builder();

  // --- domy: hřeben podél místní osy z, štít s okny do ulice (+z) ---
  const plaster = [0xe8d3a8, 0xdfae86, 0xe9dfca, 0xc9d0b0, 0xe2b9a4, 0xd9c08a, 0xb9c6cf];
  const shutters = [0x4f6b4a, 0x7a4030, 0x44607a, 0x8a6a3a], blooms = [0xd8433a, 0xe8b23a, 0xd76aa0];
  const roofs = [0x9c4a30, 0x8a3f2c, 0xa8573a, 0x74392b];
  const house = (x, z, rot, w, d, h) => {
    const y = heightAt(x, z), rh = w * 0.48, wall = plaster[Math.floor(rand() * plaster.length)], roof = roofs[Math.floor(rand() * 4)];
    b.at(x, y, z, rot); glow.at(x, y, z, rot);
    const s = new THREE.Shape([[-w / 2, -2], [w / 2, -2], [w / 2, h], [0, h + rh], [-w / 2, h]].map((p) => new THREE.Vector2(...p)));
    b.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), wall, 0, 0, -d / 2);
    const o = 0.45, k = rh / (w / 2);
    const r = new THREE.Shape([[-w / 2 - o, h - o * k], [0, h + rh], [w / 2 + o, h - o * k], [w / 2 + o, h - o * k + 0.35], [0, h + rh + 0.38], [-w / 2 - o, h - o * k + 0.35]].map((p) => new THREE.Vector2(...p)));
    b.add(new THREE.ExtrudeGeometry(r, { depth: d + 0.8, bevelEnabled: false }), roof, 0, 0, -d / 2 - 0.4);
    b.box(0.7, 1.7, 0.7, 0x7d5a4a, w * 0.22, h + rh * 0.85, -d * 0.2);
    const shutter = shutters[Math.floor(deco() * 4)], bloom = blooms[Math.floor(deco() * 3)], timber = deco() < 0.3;
    const floors = Math.max(1, Math.floor(h / 2.7)), cols = Math.max(2, Math.floor(w / 2.4));
    for (const side of [1, -1]) for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      const wx = (c - (cols - 1) / 2) * (w / cols), wy = 1.6 + f * 2.7, zz = side * (d / 2 + 0.03);
      if (side === 1 && f === 0 && c === 0) { b.box(1.25, 2.4, 0.12, 0x4b3021, wx, 1.1, zz); continue; }
      b.box(1.16, 1.5, 0.08, 0xf0e6d2, wx, wy, zz);
      (rand() < 0.6 ? glow : b).box(0.86, 1.2, 0.12, rand() < 0.5 ? 0xffb85c : 0x3a3f52, wx, wy, zz);
      if (side < 0) continue;
      for (const s of [-1, 1]) b.box(0.42, 1.46, 0.07, shutter, wx + s * 0.8, wy, zz + 0.02);
      if (f && deco() < 0.6) { b.box(1.2, 0.2, 0.28, 0x6b4a2f, wx, wy - 0.84, zz + 0.16); for (let i = -2; i <= 2; i++) b.box(0.2, 0.18, 0.2, i % 2 ? bloom : 0x55722f, wx + i * 0.24, wy - 0.68, zz + 0.18, 0.3, i, 0); }
    }
    b.box(w + 0.12, 0.7, d + 0.12, 0x8f8576, 0, -0.1, 0); // kamenná podezdívka
    if (timber) { // hrázděný štít
      const D = 0x5a3d28, zz = d / 2 + 0.05;
      b.box(w, 0.2, 0.08, D, 0, h, zz).box(0.18, rh - 0.3, 0.08, D, 0, h + rh / 2 - 0.1, zz);
      for (const s of [-1, 1]) b.box(0.16, rh * 0.8, 0.08, D, s * w * 0.2, h + rh * 0.3, zz, 0, 0, s * 0.62);
    }
    for (const side of [1, -1]) for (let f = 0; f < floors; f++) for (let c = 0; c < Math.floor(d / 3); c++) {
      const wz = (c - (Math.floor(d / 3) - 1) / 2) * 3;
      b.box(0.08, 1.5, 1.16, 0xf0e6d2, side * (w / 2 + 0.02), 1.6 + f * 2.7, wz);
      (rand() < 0.45 ? glow : b).box(0.12, 1.2, 0.86, rand() < 0.5 ? 0xffb85c : 0x3a3f52, side * (w / 2 + 0.02), 1.6 + f * 2.7, wz);
    }
    addSolid({ x, z, rot, hw: w / 2 + 0.3, hd: d / 2 + 0.3, top: (lx) => y + h + 0.35 + rh * (1 - Math.min(1, Math.abs(lx) / (w / 2))) });
  };

  const { x: tx, z: tz } = TOWN;
  const placed = [];
  const tryHouse = (x, z, rot, w, d, h) => {
    if (pathDist(x, z) < Math.max(w, d) / 2 + 3.2) return;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + Math.max(w, d)) / 2 + 0.2)) return;
    placed.push([x, z, Math.min(w, d)]);
    house(x, z, rot, w, d, h);
  };
  placed.push([tx + 4, tz - 34, 24]); // místo pro kostel
  placed.push([TOWN_HALL.x, TOWN_HALL.z, 14]);
  townHall(b, glow); square(b, glow);
  for (let i = -4; i <= 4; i++) {
    const h = () => 5.4 + Math.floor(rand() * 2) * 2.7;
    tryHouse(tx + i * 8.3, tz + 34, Math.PI, 8, 11, h());
    tryHouse(tx + i * 8.3, tz - 34, 0, 8, 11, h());
    if (Math.abs(i) < 3) { tryHouse(tx - 41, tz + i * 8.3, Math.PI / 2, 8, 11, h()); tryHouse(tx + 41, tz + i * 8.3, -Math.PI / 2, 8, 11, h()); }
  }
  for (let i = 0; i < 240; i++) {
    const a = rand() * 6.28, r = 50 + rand() * 45, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
    if (Math.max(Math.abs(x - tx), Math.abs(z - tz)) < 48) continue;
    tryHouse(x, z, Math.round(a / 0.4) * 0.4 + Math.PI / 2, 6.5 + rand() * 2, 9 + rand() * 3, 3.2 + Math.floor(rand() * 2) * 2.4);
  }

  // --- kostel ---
  {
    const x = tx + 4, z = tz - 34, y = heightAt(x, z);
    b.at(x, y, z); glow.at(x, y, z);
    b.box(9, 28, 9, 0xd8c7a4, 0, 12, 5).box(9.8, 0.7, 9.8, 0xb7a27c, 0, 18, 5).box(10, 0.8, 10, 0xb7a27c, 0, 26, 5);
    b.add(cone(6.4, 15, 4), 0x45504f, 0, 33.8, 5, 0, Math.PI / 4).add(new THREE.SphereGeometry(0.5, 8, 6), 0xe0b04a, 0, 41.6, 5);
    for (const [cx, cz] of [[-4, 1], [4, 1], [-4, 9], [4, 9]]) b.add(cone(1, 5, 6), 0x45504f, cx, 28.6, cz);
    b.box(11, 12, 17, 0xd8c7a4, 0, 4, -7);
    b.add(cyl(0.01, 6.6, 5.5, 4), 0x8a3f2c, 0, 12.6, -7, 0, Math.PI / 4);
    for (const s of [0, 1]) glow.box(s ? 0.1 : 1.6, 3.4, s ? 1.6 : 0.1, 0xffc070, s ? 4.52 : 0, 21.8, s ? 5 : 9.52);
    glow.box(2, 4.5, 0.1, 0xffa850, 0, 9, 9.52);
    b.box(2.6, 4, 0.2, 0x3e281c, 0, 2, 9.5);
    addSolid({ x, z: z + 5, hw: 4.7, hd: 4.7, top: y + 26.4 });
    addSolid({ x, z: z - 7, hw: 5.5, hd: 8.5, top: y + 10 });
  }
  // --- lampy na náměstí ---
  {
    for (const [lx, lz] of [[-20, -18], [20, -18], [-20, 16], [20, 16], [-8, 18], [9, 18]]) {
      const ly = heightAt(tx + lx, tz + lz);
      b.at(tx + lx, ly, tz + lz).add(cyl(0.07, 0.13, 4, 6), 0x24282a, 0, 2, 0).add(cone(0.42, 0.35, 6), 0x24282a, 0, 4.75, 0);
      glow.at(tx + lx, ly, tz + lz).add(new THREE.SphereGeometry(0.3, 8, 6), 0xffc878, 0, 4.3, 0);
      addSolid({ x: tx + lx, z: tz + lz, r: 0.15, top: ly + 4, noStand: true });
    }
  }

  // --- hrad ---
  {
    const { x, z } = CASTLE, y = heightAt(x, z), S = 0xa99a86, R = 0x5a4038;
    const part = (dx, dz, w, h, d) => {
      b.at(x + dx, y, z + dz).box(w, h + 6, d, S, 0, h / 2 - 3, 0);
      addSolid({ x: x + dx, z: z + dz, hw: w / 2, hd: d / 2, top: y + h });
      for (let i = -w / 2 + 0.7; i < w / 2; i += 1.9) for (const s of [-1, 1]) b.box(0.95, 0.9, 0.5, S, i, h + 0.4, s * (d / 2 - 0.25));
    };
    const tower = (dx, dz, r, h, roof) => {
      b.at(x + dx, y, z + dz).add(cyl(r, r * 1.1, h + 6, 14), S, 0, h / 2 - 3, 0).add(cyl(r * 1.14, r * 1.14, 1.4, 14), 0x978874, 0, h - 0.6, 0);
      if (roof) b.add(cone(r * 1.25, roof, 14), R, 0, h + roof / 2, 0);
      glow.at(x + dx, y, z + dz);
      for (let a = 0; a < 6; a++) glow.box(0.7, 1.4, 0.7, 0xffb050, Math.cos(a * 1.05) * (r * 0.92), h - 4, Math.sin(a * 1.05) * (r * 0.92));
      addSolid({ x: x + dx, z: z + dz, r: r * 1.08, top: y + h });
    };
    // brána na jihovýchodní straně, kam vede cesta
    part(-13, 24, 18, 7, 2); part(14, 24, 16, 7, 2); part(0, -24, 44, 7, 2); part(-23, 0, 2, 7, 46); part(23, 0, 2, 7, 46);
    tower(-23, -24, 4, 13, 7); tower(23, -24, 4, 13, 7); tower(23, 24, 3.6, 11, 6); tower(-23, 24, 3.6, 11, 6);
    part(-8, -12, 16, 13, 13); tower(6, -13, 5.2, 27, 12); part(14, -8, 9, 10, 18);
    gatehouse(b, glow);
    glow.at(x - 8, y, z - 5.4); for (let i = -2; i < 3; i++) for (const h of [4, 8.5]) glow.box(1, 1.7, 0.1, 0xffb050, i * 2.8, h, 0);
  }

  // --- viadukt ---
  {
    const V = VIADUCT, C = 0xa08c76;
    const s = new THREE.Shape(); s.moveTo(-8, 9); s.lineTo(8, 9); s.lineTo(8, 0); s.lineTo(6, 0); s.absarc(0, 0, 6, 0, Math.PI, false); s.lineTo(-8, 0); s.closePath();
    const arch = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -2.5).rotateY(Math.PI / 2);
    for (let z = V.z0 + 8; z < V.z1; z += 16) {
      b.at(V.x, V.y - 9.4, z).add(arch, C);
      const pz = z + 8;
      if (pz < V.z1 - 1) {
        const g = heightAt(V.x, pz), top = V.y - 9.4, h = top - g + 3;
        if (h > 0) { b.at(V.x, 0, pz).box(5, h, 4, 0x937f6a, 0, top - h / 2, 0).box(5.8, 0.6, 4.7, C, 0, top, 0); }
        addSolid({ x: V.x, z: pz, hw: 2.6, hd: 2.1, top: V.y - 9 });
      }
    }
    const L = V.z1 - V.z0, mz = (V.z0 + V.z1) / 2;
    b.at(V.x, V.y, mz).box(6.4, 0.5, L, 0x7f6f60, 0, -0.25, 0).box(0.4, 0.8, L, C, -3, 0.4, 0).box(0.4, 0.8, L, C, 3, 0.4, 0);
    for (const o of [-0.75, 0.75]) b.box(0.1, 0.14, L, 0x4c4643, o, 0.12, 0);
    for (let i = -L / 2; i < L / 2; i += 1.6) b.box(2.5, 0.08, 0.35, 0x4a3524, 0, 0.04, i);
    addSolid({ x: V.x, z: mz, hw: 3.2, hd: L / 2, top: V.y, bottom: V.y - 3 });
  }

  // --- rozhledna ---
  {
    const { x, z } = LOOKOUT, y = heightAt(x, z), D = 0x6b4a2f;
    const px = x - 7;
    b.at(px, y, z);
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.32, 9, 0.32, D, i * 2.2, 3.6, j * 2.2);
    for (const f of [[3.2, -1.2], [6, 0]]) b.box(5.6, 0.25, 5.6, 0x8a6440, 0, f[0], 0);
    for (const s of [-1, 1]) b.box(5.4, 0.12, 0.12, D, 0, 7.1, s * 2.7).box(0.12, 0.12, 5.4, D, s * 2.7, 7.1, 0);
    b.add(cone(4.6, 2.2, 4), 0x5a3a28, 0, 10.4, 0, 0, Math.PI / 4);
    b.box(2.6, 1.3, 2.6, 0x7d5a3a, 4.6, 0.65, 0);
    addSolid({ x: px + 4.6, z, hw: 1.3, hd: 1.3, top: y + 1.3 });
    addSolid({ x: px, z, hw: 2.8, hd: 2.8, top: y + 3.3, bottom: y + 3 });
    addSolid({ x: px, z, hw: 2.8, hd: 2.8, top: y + 6.1, bottom: y + 5.8 });
  }

  // --- rozcestník s červenou značkou ---
  const labels = ['Rozhledna', 'Náměstí', 'Hrad'].map((name) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffe4ad'; ctx.font = 'bold 76px serif'; ctx.textAlign = 'center';
    ctx.fillText(name, 256, 89);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  });
  const plank = new THREE.PlaneGeometry(1.62, 0.41);
  const sign = (x, z, rot) => {
    const y = heightAt(x, z);
    b.at(x, y, z, rot).add(cyl(0.13, 0.17, 3.2, 8), 0x5a3d28, 0, 1.4, 0);
    [0x7b5638, 0x70502f, 0x7b5638].forEach((c, i) => {
      const s = new THREE.Shape([[-1, -0.24], [0.7, -0.24], [1, 0], [0.7, 0.24], [-1, 0.24]].map((p) => new THREE.Vector2(...p)));
      b.add(new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), c, i ? -0.15 : 0.1, 2.68 - i * 0.62, 0.14, 0, i ? Math.PI : 0, 0);
      const label = new THREE.Mesh(plank, labels[i]);
      const depth = i ? 0.15 : 0.24;
      label.rotation.y = rot;
      label.position.set(x + Math.sin(rot)*depth, y + 2.68 - i*0.62, z + Math.cos(rot)*depth);
      scene.add(label);
    });
    b.box(0.32, 0.36, 0.04, 0xf2efe6, 0, 0.84, 0.17).box(0.33, 0.12, 0.05, 0xc62f2b, 0, 0.84, 0.175);
    addSolid({ x, z, r: 0.2, top: y + 3, noStand: true });
  };
  sign(START.x - 6, START.z - 6.7, Math.PI / 2 - 0.22);
  sign(168, 23, Math.PI / 2);
  sign(-112, 56, Math.PI / 2);

  scene.add(b.tiles(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 })));
  const gm = glow.tiles(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.3, 1.1) }));
  for (const m of gm.children) m.castShadow = false;
  scene.add(gm);

  // --- klády, které Kobylka prorazí prudkým dopadem ---
  const logs = new Builder();
  for (let i = 0; i < 3; i++) logs.add(cyl(0.34, 0.34, 5, 9), 0x7a5637, 0, 0.35 + i * 0.6, (i % 2) * 0.12, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) logs.box(0.22, 2.3, 0.22, 0x5a3d28, s * 2, 1.1, 0.42).box(0.22, 2.3, 0.22, 0x5a3d28, s * 2, 1.1, -0.42);
  const lg = logs.geometry(), lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  return [[137, 46.5, 1.0], [80, 69.5, 1.45], [8, 59, 1.4], [187, -80, 0.3], [-242, 17.8, 1.33]].map(([x, z, rot]) => {
    const m = new THREE.Mesh(lg, lm), y = heightAt(x, z);
    m.position.set(x, y - 0.1, z); m.rotation.y = rot; m.castShadow = m.receiveShadow = true;
    scene.add(m);
    const solid = addSolid({ x, z, rot, hw: 2.5, hd: 0.5, top: y + 1.85, barricade: true });
    return { x, z, mesh: m, solid };
  });
}

// Potok od pramene na stráni a dřevěný náhon, který z něj vede vodu na mlýnské kolo.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { rng, smooth } from './utils.js';
import { heightAt, pathDist } from './terrain.js';
import { BROOK, FLUME, STEPS, bankDist, nearBrook } from './brookbed.js';
import { buildSpring } from './spring.js';

const STONE = [0x9a958c, 0x857f75, 0xaaa294], WET = [0x66645f, 0x57544f, 0x736d62];

/** Kameny ve vodě a u ní: stupně, balvany v proudu, břehy a pramen. */
function stones() {
  const rand = rng(77), out = [], last = BROOK[BROOK.length - 1].run;
  const at = (run, side) => {
    const i = Math.max(1, BROOK.findIndex((p) => p.run >= run)), a = BROOK[i - 1], b = BROOK[i], l = Math.hypot(b.x - a.x, b.z - a.z), w = side * a.half;
    return { x: a.x - (b.z - a.z) / l * w, z: a.z + (b.x - a.x) / l * w };
  };
  const put = (p, r, sink, flat = 0.7) => out.push({ ...p, r, y: heightAt(p.x, p.z) - sink * r, flat, rot: rand() * 6.28, tint: Math.floor(rand() * 3) });
  for (const { run } of STEPS) for (const side of [-1.15, -0.55, 0.1, 0.65, 1.2]) put(at(run - 0.1 + (rand() - 0.5) * 0.3, side), 0.2 + rand() * 0.1, 0.1, 0.62);
  for (let run = 3; run < last - 3; run += 1.1 + rand() * 1.6) put(at(run, (rand() - 0.5) * 1.5), 0.1 + rand() * 0.17, 0);
  for (let run = 1; run < last - 1; run += 0.55 + rand() * 0.8) for (const s of [-1, 1]) if (rand() < 0.7) put(at(run, s * (1.05 + rand() * 0.3)), 0.09 + rand() ** 2 * 0.3, 0.15);
  // balvany kolem studánky, zepředu je volno
  const p = BROOK[0], turn = Math.atan2(BROOK[1].x - p.x, BROOK[1].z - p.z);
  for (const [a, d, r] of [[1.9, 1.5, 0.3], [2.5, 1.75, 0.48], [3.3, 1.9, 0.3], [3.9, 1.8, 0.4], [4.5, 1.5, 0.25]]) put({ x: p.x + Math.sin(turn + a) * d, z: p.z + Math.cos(turn + a) * d }, r, 0.1, 0.8);
  return out;
}

export function createBrook(scene, uTime) {
  const b = new Builder(), rand = rng(78), W = 0x7a5a3c, D = 0x5a3d28;
  const pos = [], uv = [], look = [], index = [], rocks = stones();
  /** Pás vody napříč rozdělený na díly. look(x, z, i) vrací hloubku a pěnu. */
  const ribbon = (pts, cols, edge, info) => {
    let run = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, half = p.half + edge, nx = -(c.z - a.z) / l, nz = (c.x - a.x) / l;
      if (i) run += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y, p.z - pts[i - 1].z);
      for (let k = 0; k <= cols; k++) {
        const s = (1 - k / cols * 2) * half, x = p.x + nx * s, z = p.z + nz * s, o = pos.length / 3;
        pos.push(x, p.y, z); uv.push(-s, run); look.push(...info(x, z, p, i));
        if (i && k) index.push(o - cols - 2, o - 1, o - cols - 1, o - cols - 1, o - 1, o);
      }
    });
  };
  // hladina přesahuje pod břeh, čáru vody tak kreslí sám terén
  const ends = (p, q) => { const l = Math.hypot(p.x - q.x, p.z - q.z), k = (p.half + 0.2) / l; return { ...p, x: p.x + (p.x - q.x) * k, z: p.z + (p.z - q.z) * k }; };
  const course = [ends(BROOK[0], BROOK[1]), ...BROOK.flatMap((p, i) => {
    const q = BROOK[i + 1]; if (!q) return [p];
    const x = (p.x + q.x) / 2, z = (p.z + q.z) / 2;
    return [p, { ...nearBrook(x, z), x, z }];
  }), ends(BROOK[BROOK.length - 1], BROOK[BROOK.length - 2])];
  ribbon(course, 10, 0.2, (x, z, p) => {
    let foam = 0;
    for (const s of STEPS) foam = Math.max(foam, smooth(-0.3, 0.1, p.run - s.run) * smooth(1.5, 0.2, p.run - s.run));
    for (const r of rocks) if (r.y + r.r * r.flat > p.y) foam = Math.max(foam, 0.75 * smooth(r.r + 0.3, r.r, Math.hypot(x - r.x, z - r.z)));
    return [p.y - heightAt(x, z), foam];
  });
  const { x0, z0, x1, z1, x2, z2, y0, y1 } = FLUME;
  const flume = (pts, half) => ribbon(pts.map((p) => ({ ...p, half })), 2, 0, (x, z, p) => [0.3, p.foam ?? 0.1]);
  flume([{ x: x0, y: y0 + 0.005, z: z0 }, { x: x1, y: y1 + 0.02, z: z1 }], 0.4);
  flume([{ x: x1, y: y1 + 0.02, z: z1 - 0.38 }, { x: x2, y: y1, z: z2, foam: 0.4 }, { x: x2, y: y1 - 0.5, z: z2 + 0.45, foam: 0.8 }, { x: x2, y: y1 - 1.7, z: z2 + 0.8, foam: 1 }], 0.36);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 2)); g.setIndex(index); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x24504a, roughness: 0.12, envMapIntensity: 1.3, side: THREE.DoubleSide, transparent: true });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'attribute vec2 aLook; varying vec2 vFlow; varying vec2 vLook;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv; vLook = aLook;');
    s.fragmentShader = `uniform float uTime; varying vec2 vFlow; varying vec2 vLook;
      float bh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float bn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }
      float ripple(vec2 p){ return bn(vec2(p.x*3.6, p.y*1.7 - uTime*1.9)) + 0.5*bn(vec2(p.x*8.0 + 3.0, p.y*4.2 - uTime*3.6)); }
      ` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float deep = smoothstep(0.04, 0.4, vLook.x);
        diffuseColor.rgb = mix(vec3(0.13,0.13,0.085), diffuseColor.rgb, deep);
        float froth = bn(vec2(vFlow.x*9.0, vFlow.y*5.0 - uTime*4.5))*0.6 + bn(vec2(vFlow.x*19.0 + 5.0, vFlow.y*12.0 - uTime*8.0))*0.4;
        float foam = smoothstep(1.02, 1.28, froth + vLook.y*0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72,0.78,0.78), foam);
        diffuseColor.a = max(mix(0.16, 0.62, deep), foam*0.85);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, foam);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float r0 = ripple(vFlow), rx = ripple(vFlow + vec2(0.04,0.0)) - r0, ry = ripple(vFlow + vec2(0.0,0.04)) - r0;
        normal = normalize(normal + mat3(viewMatrix)*vec3(ry, 0.0, rx)*0.9/(1.0 + length(vViewPosition)*0.06));`);
  };
  const water = new THREE.Mesh(g, mat); water.receiveShadow = true; water.renderOrder = 2; scene.add(water);

  const stone = new THREE.IcosahedronGeometry(1, 0);
  for (const r of rocks) b.at(r.x, r.y, r.z, r.rot).add(stone.clone().scale(r.r * 1.25, r.r * r.flat, r.r), (bankDist(r.x, r.z) < 0.12 ? WET : STONE)[r.tint]);
  buildSpring(b);
  // oblázky na dně a při kraji
  const pebble = new THREE.OctahedronGeometry(1, 0), reach = 1.6;
  for (let i = 0; i < 520; i++) {
    const p = BROOK[Math.floor(rand() * BROOK.length)], x = p.x + (rand() - 0.5) * 2 * reach, z = p.z + (rand() - 0.5) * 2 * reach, r = 0.03 + rand() ** 2 * 0.07;
    if (bankDist(x, z) > 0.3) continue;
    b.at(x, heightAt(x, z), z, rand() * 6.28).add(pebble.clone().scale(r * 1.3, r * 0.6, r), [0x8d8577, 0x6f675b, 0xa89c86, 0x7d6a55][i % 4]);
  }
  // blatouchy v mokrém břehu
  const leaf = new THREE.CircleGeometry(0.07, 6).rotateX(-Math.PI / 2), petals = new THREE.ConeGeometry(0.042, 0.035, 5).rotateX(Math.PI);
  for (let i = 0; i < 260; i++) {
    const p = BROOK[8 + Math.floor(rand() * (BROOK.length - 14))], x = p.x + (rand() - 0.5) * 3, z = p.z + (rand() - 0.5) * 3, s = bankDist(x, z);
    if (s < 0.05 || s > 0.4 || Math.sin(p.run * 0.9 + 2) < 0) continue;
    b.at(x, heightAt(x, z), z, rand() * 6.28);
    for (let k = 0; k < 4; k++) { const a = k * 1.7, r = 0.05 + rand() * 0.07; b.add(leaf, k % 2 ? 0x3f6e24 : 0x4d7f2c, Math.cos(a) * r, 0.05 + k * 0.012, Math.sin(a) * r, 0.25).add(petals, 0xf2b90c, Math.cos(a + 0.8) * r, 0.12 + rand() * 0.05, Math.sin(a + 0.8) * r); }
  }
  bankTufts(scene, uTime);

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

/** Trsy ostřice na hraně břehu, stébla se převěšují nad vodu. */
function bankTufts(scene, uTime) {
  const rand = rng(79), pos = [], col = [], base = [];
  for (let i = 0; i < 2600; i++) {
    const p = BROOK[5 + Math.floor(rand() * (BROOK.length - 9))], a = rand() * 6.28, d = p.half + 0.25 + rand() * 0.45, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = bankDist(x, z);
    if (s < 0.22 || s > 0.6 || Math.sin(p.run * 1.3) + Math.sin(p.run * 0.47 + a) < -0.9) continue;
    // směr k vodě
    const e = 0.2, gx = bankDist(x - e, z) - bankDist(x + e, z), gz = bankDist(x, z - e) - bankDist(x, z + e), l = Math.hypot(gx, gz) || 1, y = heightAt(x, z) - 0.03, tint = 0.8 + rand() * 0.45;
    for (let k = 0; k < 7; k++) {
      const t = rand() * 6.28, h = 0.3 + rand() * 0.28, bend = 0.16 + rand() * 0.26, dx = gx / l * bend + Math.cos(t) * 0.12, dz = gz / l * bend + Math.sin(t) * 0.12, w = 0.014, wx = Math.cos(t) * w, wz = Math.sin(t) * w, ox = x + Math.cos(t * 3) * 0.07, oz = z + Math.sin(t * 3) * 0.07;
      const v = (f, up, side) => { pos.push(ox + dx * f + wx * side, y + h * up, oz + dz * f + wz * side); base.push(f); const c = [0.05 + 0.33 * f, 0.085 + 0.33 * f, 0.02 + 0.07 * f]; col.push(...c.map((q) => q * tint)); };
      v(0, 0, -1); v(0, 0, 1); v(0.4, 0.75, -0.8); v(0, 0, 1); v(0.4, 0.75, 0.8); v(0.4, 0.75, -0.8); v(0.4, 0.75, -0.8); v(0.4, 0.75, 0.8); v(1.25, 0.82, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(base, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'uniform float uTime; attribute float aTip;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += vec2(0.05, 0.03)*sin(uTime*1.8 + position.x*1.3 + position.z)*aTip*aTip;');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('gl_FrontFacing', 'true'));
  };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh);
}

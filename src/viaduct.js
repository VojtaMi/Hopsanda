// Kamenný železniční viadukt. Zblízka i zdálky stejné zdivo, drobnosti a pražce jen poblízku.
import * as THREE from 'three';
import { rng, clamp } from './utils.js';
import { VIADUCT as V, heightAt } from './terrain.js';
import { addSolid } from './solids.js';
import { Builder } from './builder.js';
import { createNearby, uPixel } from './lod.js';

const SPAN = 16, SPRING = V.y - 9.4, R = 6, RING = 6.85; // rozteč pilířů, pata oblouku, jeho poloměr a vnější okraj klenáků
const STONE = 0xa08c76, PIER = 0x97836d, TRIM = 0xb09c84, BALLAST = 0x77706a;
const f = (v) => v.toFixed(3);

/** Kvádry, klenáky, zašlost a mech kreslí shader podle polohy, tvar tak zůstává jednoduchý. */
function masonry() {
  const uDetail = { value: 1 }, mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.12, 1.12, 1.12) }); // matný kámen, odlesky by na slabé grafice stály zbytečně moc
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPixel = uPixel; s.uniforms.uDetail = uDetail;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFoot; varying float vFoot; varying vec3 vP, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFoot = aFoot; vP = position; vN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uPixel, uDetail; varying float vFoot; varying vec3 vP, vN;
      float sh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float sn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(sh(i),sh(i+vec2(1,0)),f.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float d = length(vViewPosition), px = uPixel*d;
        vec3 n = abs(vN);
        vec2 q = vec2(mod(vP.z - ${f(V.z0)}, ${f(SPAN)}) - ${f(SPAN / 2)}, vP.y - ${f(SPRING)});
        float r = length(q), along = n.x > 0.5 ? vP.z : vP.x;
        if (n.y > 0.7 && vP.y > ${f(V.y - 0.05)} && abs(vP.x - ${f(V.x)}) < 1.92) { // štěrk mezi kolejemi
          float near = 1.0 - smoothstep(12.0, 45.0, d);
          if (near > 0.0) { // kamínky ve dvou vrstvách, vrchní zakrývá mřížku spodní
            vec2 g = vP.xz*8.0, h = mat2(0.8, 0.6, -0.6, 0.8)*vP.xz*6.5, gi = floor(g), hi = floor(h);
            vec2 gj = vec2(sh(gi), sh(gi + 5.1)), hj = vec2(sh(hi + 9.2), sh(hi + 2.6));
            float low = 1.0 - smoothstep(0.25, 0.6, length(fract(g) - 0.35 - 0.3*gj)), top = 1.0 - smoothstep(0.3, 0.42, length(fract(h) - 0.4 - 0.2*hj));
            diffuseColor.rgb *= mix(1.0, mix(0.55 + low*(0.25 + 0.4*gj.x), 0.8 + 0.5*hj.x, top), near);
          }
        } else {
          float fade = 1.0 - smoothstep(70.0, 170.0, d);
          if (fade > 0.0) {
            vec2 p, size, id; // místo na zdi v metrech, velikost kamene, který to je
            bool arch = q.y > 0.0 && r < ${f(RING)} && vP.y < ${f(V.y - 1.6)};
            if (arch) {
              float a = atan(q.y, q.x)*${f(23 / Math.PI)};
              if (n.x > 0.5) { size = vec2(r*${f(Math.PI / 23)}, ${f(RING - R + 0.1)}); p = vec2(a*size.x, r - ${f(R - 0.1)}); }
              else { size = vec2(1.25, ${f(R * Math.PI / 23)}); p = vec2(vP.x, a*size.y); }
            } else { size = vec2(1.3, 0.58); p = vec2(along, n.y > 0.7 ? vP.z : vP.y); }
            float row = floor(p.y/size.y);
            if (!(arch && n.x > 0.5)) p.x += size.x*(0.5*mod(row, 2.0) + 0.3*sh(vec2(row, 7.0)));
            id = vec2(floor(p.x/size.x), row);
            vec2 at = p - id*size, e = min(at, size - at);
            float tone = sh(id + 3.7), joint = (1.0 - smoothstep(0.012, 0.045 + px, min(e.x, e.y)))*0.05/(0.05 + px);
            vec3 tint = mix(vec3(0.84, 0.86, 0.9), vec3(1.16, 1.1, 1.0), tone);
            if (sh(id + 11.3) > 0.88) tint *= vec3(0.8, 0.72, 0.68);
            if (arch) tint = mix(tint, vec3(1.12, 1.09, 1.04), 0.45);
            diffuseColor.rgb *= mix(vec3(1.0), tint*(1.0 - 0.5*joint), fade);
            if (uDetail > 0.5 && d < 45.0) { // hrubý povrch a světlá horní hrana kamene
              float close = 1.0 - smoothstep(20.0, 45.0, d);
              diffuseColor.rgb *= 1.0 + close*((sn((n.x > 0.5 ? vP.zy : p)*7.0) - 0.5)*0.34 + 0.16*(1.0 - joint)*smoothstep(size.y - 0.13, size.y - 0.05, at.y));
            }
          }
          float blot = uDetail > 0.5 ? sn(vec2(along*0.35, vP.y*0.3)) : 0.5;
          float drip = uDetail > 0.5 ? sn(vec2(along*1.7, vP.y*0.12)) : 0.5;
          float damp = 1.0 - smoothstep(0.0, 5.0, vFoot + (blot - 0.5)*4.0);
          float soot = smoothstep(${f(V.y - 5)}, ${f(V.y - 0.6)}, vP.y)*(1.0 - step(${f(V.y - 0.4)}, vP.y))*smoothstep(0.3, 0.8, drip);
          diffuseColor.rgb *= (0.84 + 0.3*blot)*(1.0 - 0.32*damp)*(1.0 - 0.42*soot);
          float moss = clamp(damp*smoothstep(0.45, 0.75, drip*0.5 + blot*0.6)*0.75 + step(0.7, vN.y)*0.3*blot, 0.0, 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.13, 0.035), moss);
        }
      }`);
  };
  return { mat, uDetail };
}

/** Chomáč trávy ze tří širokých stébel. */
function tuft() {
  const p = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, c = Math.cos(a), s = Math.sin(a);
    p.push(-c * 0.09, 0, -s * 0.09, c * 0.09, 0, s * 0.09, s * 0.16, 0.42 - i * 0.07, -c * 0.16);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
}

/** Vrací { update(camera), simple(on) }, simple = levnější povrch pro úsporný režim. */
export function createViaduct(scene, near = scene) {
  const rand = rng(83), b = new Builder(), fine = new Builder(), track = new Builder();
  const s = new THREE.Shape(); s.moveTo(-8, 9); s.lineTo(8, 9); s.lineTo(8, 0); s.lineTo(R, 0); s.absarc(0, 0, R, 0, Math.PI, false); s.lineTo(-8, 0); s.closePath();
  const extrude = (shape, w) => new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  const body = extrude(s, 5);
  const c = new THREE.Shape(); c.absarc(0, 0, RING, 0, Math.PI, false); c.absarc(0, 0, R - 0.03, Math.PI, 0, true); c.closePath();
  const ring = extrude(c, 5.3), grass = tuft();

  for (let i = 0; V.z0 + i * SPAN < V.z1; i++) {
    const z = V.z0 + (i + 0.5) * SPAN, pz = z + SPAN / 2;
    b.at(V.x, SPRING, z).add(body, STONE).add(ring, TRIM);
    // římsa, mostovka, zábradlí s krycí deskou, štěrk a koleje
    b.at(V.x, V.y, z).box(5.7, 0.3, SPAN, TRIM, 0, -0.65, 0).box(6.4, 0.5, SPAN, TRIM, 0, -0.25, 0).box(3.8, 0.1, SPAN, BALLAST, 0, -0.03, 0);
    for (const side of [-1, 1]) b.box(0.36, 0.7, SPAN, STONE, side * 3, 0.35, 0).box(0.5, 0.12, SPAN, TRIM, side * 3, 0.74, 0);
    track.at(V.x, V.y, z);
    for (let k = 0; k < 10; k++) track.box(2.5, 0.08, 0.35, 0x4a3524, 0, 0.05, (k - 4.5) * 1.6, 0, (rand() - 0.5) * 0.05, 0);
    b.at(V.x, V.y, z);
    for (const o of [-0.75, 0.75]) b.box(0.1, 0.14, SPAN, 0x4c4643, o, 0.13, 0);

    // krakorce pod římsou, chrliče a tráva
    fine.at(V.x, V.y, z);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 12; k++) fine.box(0.32, 0.3, 0.42, PIER, side * 2.64, -0.95, (k - 5.5) * SPAN / 12);
      fine.box(0.7, 0.16, 0.24, 0x6f6253, side * 2.8, -1.55, SPAN / 2 - 1.9);
      for (let k = 0; k < 4; k++) fine.add(grass, rand() < 0.5 ? 0x5f7a30 : 0x80853a, side * (2.55 + rand() * 0.15), 0, (rand() - 0.5) * SPAN, 0, rand() * 6);
    }
    if (pz > V.z1 - 1) continue;

    const strong = i % 4 === 3, w = strong ? 6 : 5, g = heightAt(V.x, pz);
    const corners = [-1, 1].flatMap((x) => [-1, 1].map((k) => heightAt(V.x + x * (w / 2 + 0.3), pz + k * 2.4))), low = Math.min(g, ...corners), high = Math.max(g, ...corners);
    b.at(V.x, 0, pz);
    if (SPRING - low + 3 > 0) {
      const h = SPRING - low + 3;
      b.box(5, h, 4, PIER, 0, SPRING - h / 2, 0).box(5.8, 0.6, 4.7, TRIM, 0, SPRING, 0);
      if (SPRING - high > 3) { // patka se zkoseným vrškem
        const top = high + 1.1, foot = top - low + 1.5;
        b.box(w + 0.7, foot, 4.8, PIER, 0, top - foot / 2, 0).box(w + 0.35, 0.35, 4.4, TRIM, 0, top + 0.17, 0);
        addSolid({ x: V.x, z: pz, hw: w / 2 + 0.35, hd: 2.4, top });
        fine.at(V.x, top, pz);
        for (let k = 0; k < 6; k++) fine.add(grass, 0x5f7a30, (k % 2 ? 1 : -1) * (w / 2 + 0.27), 0, (rand() - 0.5) * 4.4, 0, rand() * 6);
      }
    }
    if (strong) { // silnější pilíř má lizénu až pod římsu
      const top = V.y - 0.5, h = Math.max(6, top - low + 1);
      b.at(V.x, 0, pz).box(6, h, 2.6, PIER, 0, top - h / 2, 0).box(6.5, 0.6, 3.1, TRIM, 0, SPRING, 0);
      for (const side of [-1, 1]) b.box(0.62, 1.05, 1.5, TRIM, side * 3, V.y + 0.5, 0);
      addSolid({ x: V.x, z: pz, hw: 3, hd: 1.3, top });
    }
    addSolid({ x: V.x, z: pz, hw: 2.6, hd: 2.1, top: V.y - 9 });
  }
  addSolid({ x: V.x, z: (V.z0 + V.z1) / 2, hw: 3.2, hd: (V.z1 - V.z0) / 2, top: V.y, bottom: V.y - 3 });

  const { mat, uDetail } = masonry(), group = b.tiles(mat, 64);
  for (const { geometry } of group.children) {
    const p = geometry.attributes.position, foot = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) foot[i] = clamp(p.getY(i) - heightAt(p.getX(i), p.getZ(i)), -5, 40);
    geometry.setAttribute('aFoot', new THREE.BufferAttribute(foot, 1));
  }
  scene.add(group);
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const parts = [createNearby(near, fine, plain, 62), createNearby(near, track, plain, 90)];
  return { group, update(camera) { for (const p of parts) p.update(camera); }, simple(on) { uDetail.value = on ? 0 : 1; } };
}

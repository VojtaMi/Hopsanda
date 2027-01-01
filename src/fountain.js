// Kašna na náměstí: osmiboká nádrž s dnem, mísa se čtyřmi chrliči a kamenná šiška.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addSolid } from './solids.js';
import { FOUNTAIN as F, octagon } from './water.js';

const STONE = 0xa79c8e, LIGHT = 0xb8ad9c, DARK = 0x8d8377, CONE = 0xb3a896, BRONZE = 0x5d5a44;
const EDGE = 1 / Math.cos(Math.PI / 8); // z kolmé vzdálenosti stěny na vzdálenost rohu
const BOWL = { r: 1.7, y: 3.15 }, SPOUT = { r: 2.02, y: 3.02 }, FALL = 2.5; // FALL: jak daleko od středu dopadá voda
const STREAMS = 60, REACH = 170; // dál nejsou vidět pramínky, pak ani hladina

const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 10, 7).scale(sx, sy, sz);
const turned = (points, n) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), n);
/** Osmiboký tvar s rovnými stěnami, body jsou [vzdálenost stěny, výška]. */
function faceted(points) {
  const g = new THREE.LatheGeometry(points.map(([a, y]) => new THREE.Vector2(a * EDGE, y)), 8, Math.PI / 8).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
/** Zužující se válec mezi dvěma body. */
function limb(from, to, r0, r1, n = 7) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), l = d.length();
  return cyl(r1, r0, l, n).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
}
/** b: kámen viditelný i zdálky, fine: drobnosti jen zblízka. */
export function fountain(b, fine) {
  const { x, y, z } = F;
  b.at(x, y, z); fine.at(x, y, z);
  b.add(faceted([[4.2, -0.2], [4.2, F.step - 0.04], [4.16, F.step], [3.4, F.step]]), DARK);
  b.add(faceted([[3.62, F.step], [3.62, 0.36], [3.5, 0.43], [3.5, 0.98]]), STONE);
  b.add(faceted([[3.5, 0.98], [F.outer, 1.05], [F.outer, 1.15], [3.6, F.rim], [3.13, F.rim], [F.inner, 1.14], [F.inner, 0.9]]), LIGHT);
  b.add(faceted([[F.inner, 0.9], [F.inner, F.floor]]), 0x7c8a84).add(faceted([[F.inner, F.floor], [0, F.floor]]), 0x5f8a90);
  // sloup, mísa a podstavec šišky
  b.add(turned([[0.82, 0.4], [0.82, 0.62], [0.74, 0.7], [0.58, 0.82], [0.43, 1.25], [0.42, 1.6], [0.5, 1.95], [0.6, 2.12], [0.56, 2.24], [0.38, 2.34], [0.42, 2.5]], 14), STONE);
  b.add(turned([[0.42, 2.5], [0.8, 2.58], [1.3, 2.75], [1.66, 2.98], [1.76, 3.06]], 24), STONE);
  b.add(turned([[1.76, 3.06], [1.86, 3.1], [1.88, 3.18], [1.82, 3.24], [1.74, 3.24], [1.68, 3.17], [1.5, 3.04], [0.3, 3]], 24), LIGHT);
  b.add(faceted([[0.44, 3], [0.44, 3.34], [0.35, 3.44], [0.35, 3.84], [0.48, 3.96], [0.48, 4.08], [0, 4.08]]), STONE);
  const petal = new THREE.IcosahedronGeometry(0.065, 0).scale(1, 1, 0.5);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4, r = 3.5 * EDGE - 0.05, c = i * Math.PI / 4;
    b.box(0.36, 0.72, 0.24, LIGHT, Math.sin(a) * r, 0.66, Math.cos(a) * r, 0, a); // pilířky v rozích
    // kamenná výplň stěny s růžicí
    fine.box(1.96, 0.44, 0.06, LIGHT, Math.sin(c) * 3.5, 0.7, Math.cos(c) * 3.5, 0, c).box(1.72, 0.3, 0.06, STONE, Math.sin(c) * 3.52, 0.7, Math.cos(c) * 3.52, 0, c);
    fine.add(ball(0.115, 1, 1, 0.5).rotateY(c), LIGHT, Math.sin(c) * 3.55, 0.7, Math.cos(c) * 3.55);
    for (let k = 0; k < 6; k++) fine.add(petal.clone().translate(Math.cos(k * 1.047) * 0.12, Math.sin(k * 1.047) * 0.12, 0).rotateY(c), LIGHT, Math.sin(c) * 3.55, 0.7, Math.cos(c) * 3.55);
  }
  for (let i = 0; i < 4; i++) { // chrliče: hlava na okraji mísy a bronzová trubka
    const a = (i + 0.5) * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
    fine.add(ball(0.17, 1, 1.05, 0.9).rotateY(a), LIGHT, s * 1.8, 3.08, c * 1.8);
    fine.add(limb([s * 1.85, 3.05, c * 1.85], [s * 2.04, SPOUT.y, c * 2.04], 0.065, 0.075), BRONZE);
  }
  b.add(turned([[0.2, 4.06], [0.32, 4.1], [0.32, 4.17], [0.2, 4.2]], 8), LIGHT).add(pinecone(), CONE, 0, 4.08, 0);

  // Dno je níž než okraj, vylézt jde krokem.
  addSolid({ x, z, r: 4.35, top: y + F.step });
  addSolid({ x, z, r: F.outer, top: (d, dx = 9, dz = 9) => y + (octagon(dx, dz) < F.inner ? F.floor : F.rim) });
  addSolid({ x, z, r: 0.8, top: y + 5.2, noStand: true });
}

/** Kamenná šiška z kosočtverců, každý má střed trochu vystouplý. */
function pinecone() {
  const rings = [0.28, 0.4, 0.42, 0.38, 0.3, 0.18, 0], n = 8, pos = [];
  const point = (k, i, out = 1, up = 0) => { const a = i * Math.PI * 2 / n, r = rings[k] * out; return [Math.sin(a) * r, 0.08 + (k + up) * 0.175, Math.cos(a) * r]; };
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < n; j++) {
    const i = j + (k % 2) / 2, left = point(k, i - 0.5), right = point(k, i + 0.5), mid = point(k, i, 1.13, 0.15), top = point(k + 1, i);
    pos.push(...mid, ...right, ...top, ...mid, ...top, ...left);
    if (k) { const low = point(k - 1, i); pos.push(...mid, ...left, ...low, ...mid, ...low, ...right); }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Hladiny jsou v geometrii první, pramínky za nimi, ať jdou zdálky vynechat. aKind: 0 nádrž, 1 mísa, 2 pramínek. */
function waterGeometry() {
  const kind = (g, k) => { g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(k), 1)); return g; };
  const basin = kind(new THREE.CircleGeometry((F.inner + 0.02) * EDGE, 8, Math.PI / 8).rotateX(-Math.PI / 2).translate(0, F.level, 0), 0);
  const bowl = kind(new THREE.CircleGeometry(BOWL.r, 24).rotateX(-Math.PI / 2).translate(0, BOWL.y, 0), 1);
  const streams = [];
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI / 2, n = 10, g = new THREE.CylinderGeometry(1, 1, 1, 7, n, true), p = g.attributes.position, uv = g.attributes.uv;
    for (let j = 0; j < p.count; j++) {
      const t = 1 - uv.getY(j), w = 0.045 + 0.035 * t, ox = p.getX(j) * w, oz = p.getZ(j) * w; // oblouk: dopředu stejně, dolů čím dál rychleji
      const r = SPOUT.r + (FALL - SPOUT.r) * t + oz, h = SPOUT.y - (SPOUT.y - F.level + 0.03) * t * t + oz * (1 - t) * 0.8;
      p.setXYZ(j, Math.sin(a) * r + Math.cos(a) * ox, h, Math.cos(a) * r - Math.sin(a) * ox);
      uv.setXY(j, uv.getX(j), t);
    }
    g.computeVertexNormals();
    streams.push(kind(g, 2));
  }
  const g = mergeGeometries([basin, bowl, ...streams]);
  g.userData.still = basin.index.count + bowl.index.count;
  return g;
}

/** Tekoucí voda, jedno vykreslení. */
export function createFountainWater(scene, uTime) {
  const g = waterGeometry(), { still } = g.userData;
  const mat = new THREE.MeshStandardMaterial({ color: 0x2f6a76, roughness: 0.14, metalness: 0, envMapIntensity: 1.1, transparent: true });
  const at = (FALL * Math.SQRT1_2).toFixed(3);
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'attribute float aKind; varying float vKind; varying vec2 vP; varying vec2 vFlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vP = position.xz; vFlow = uv;');
    s.fragmentShader = 'uniform float uTime; varying float vKind; varying vec2 vP; varying vec2 vFlow;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 fq = abs(vP) - ${at}; // pramínky dopadají souměrně, stačí jeden
        float fd = length(fq), basin = 1.0 - step(0.5, vKind), ring = basin*exp(-fd*1.9);
        if (vKind > 1.5) { // pruhy padají po oblouku čím dál rychleji
          float run = sqrt(vFlow.y + 0.02)*9.0 - uTime*7.0, strip = 0.5 + 0.25*sin(run + vFlow.x*12.6) + 0.25*sin(run*2.3 - vFlow.x*25.1);
          diffuseColor = vec4(mix(vec3(0.42,0.62,0.68), vec3(0.88,0.95,0.97), strip), 0.62 + 0.3*strip);
        } else {
          float foam = basin*smoothstep(0.34, 0.05, fd + 0.05*sin(atan(fq.y, fq.x)*5.0 + uTime*6.0));
          float crest = ring*smoothstep(0.55, 1.0, sin(fd*17.0 - uTime*7.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85,0.93,0.95), clamp(foam*0.8 + crest*0.4, 0.0, 1.0));
          diffuseColor.a = 0.66 + 0.3*foam;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vKind < 1.5) {
          float wf = 1.0/(1.0 + length(vViewPosition)*0.06);
          vec2 wv = 0.05*vec2(cos(vP.x*3.1 + vP.y*1.3 + uTime*1.7), cos(vP.y*3.7 - vP.x*1.1 + uTime*1.4));
          wv += sign(vP)*fq/max(fd, 0.05)*ring*0.3*cos(fd*17.0 - uTime*7.5);
          normal = normalize(normal + mat3(viewMatrix)*vec3(wv.x, 0.0, wv.y)*wf);
        }`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.set(F.x, F.y, F.z); mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, update({ position: p }) {
    const d = Math.hypot(p.x - F.x, p.y - F.y, p.z - F.z);
    mesh.visible = d < REACH;
    g.setDrawRange(0, d < STREAMS ? Infinity : still);
  } };
}

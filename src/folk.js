// Model člověka: jedna geometrie pro všechny. Oblečení a doplňky se u každého zapínají maskou, klouby ohýbá shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';

export const HIP = 0.9;
/** Dětské proporce proti dospělému: hlava, délka nohou a rukou, šířka těla. Celkovou výšku určuje velikost postavy. */
export const KID = { head: 1.36, leg: 0.8, arm: 0.88, wide: 0.9 };
const KNEE = 0.48, SHOULDER = 1.37, ELBOW = 1.1, NECK = 1.46;
/** Doplňky, každý má v masce svůj bit. */
export const GEAR = { sukne: 1, zastera: 2, klobouk: 4, satek: 8, batoh: 16, ksiltovka: 32, vlasy: 64, culik: 128, vousy: 256, jablko: 512, kratasy: 1024, konev: 2048, kbelik: 4096 };
// Barevné sloty: 0 pevná barva, 1 vršek, 2 spodek, 3 vlasy, 4 nohavice nebo punčochy, 5 kůže, 6 doplněk
const FIXED = 0, TOP = 1, BOTTOM = 2, HAIR = 3, LEGS = 4, SKIN = 5, EXTRA = 6;
// Části: 0 tělo, 1 hlava, 2 a 3 levé stehno a lýtko, 4 a 5 pravé, 6 a 7 levá paže a předloktí, 8 a 9 pravá, 10 sukně
const ball = (r, x = 1, y = 1, z = 1, detail = 2) => new THREE.IcosahedronGeometry(r, detail).scale(x, y, z);
const tube = (a, b, h, n = 9) => new THREE.CylinderGeometry(a, b, h, n);

function model() {
  const parts = [];
  const add = (part, slot, gear, geo, shade, ...at) => {
    const g = new Builder().add(geo, shade, ...at).geometry(), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([part, gear ? Math.log2(GEAR[gear]) + 1 : 0, slot], i * 3);
    g.setAttribute('aRig', new THREE.BufferAttribute(a, 3)); parts.push(g);
  };
  const W = 0xffffff, SH = 0xc8c8c8, BOOT = 0x3a2a20;
  add(0, TOP, '', tube(0.175, 0.15, 0.46, 11).scale(1.08, 1, 0.72), W, 0, 1.15, 0);
  add(0, TOP, '', ball(0.17, 1.15, 0.5, 0.74), W, 0, 1.38, 0);
  add(0, BOTTOM, '', ball(0.165, 1.05, 0.8, 0.8), W, 0, 0.93, 0);
  add(0, FIXED, '', tube(0.176, 0.178, 0.055, 11).scale(1.03, 1, 0.8), 0x4a3324, 0, 0.98, 0);
  add(0, SKIN, '', tube(0.05, 0.06, 0.12, 8), SH, 0, 1.46, 0);
  // hlava
  add(1, SKIN, '', ball(0.12, 0.9, 1.12, 0.98), W, 0, 1.59, 0.01);
  add(1, SKIN, '', ball(0.024, 0.8, 1, 1.2, 1), SH, 0, 1.575, 0.132);
  for (const s of [-1, 1]) {
    add(1, FIXED, '', ball(0.0145, 1, 1.2, 0.6, 1), 0x1a1412, s * 0.041, 1.612, 0.118);
    add(1, HAIR, '', new THREE.BoxGeometry(0.038, 0.009, 0.012), W, s * 0.042, 1.645, 0.12, 0, 0, -s * 0.05);
    add(1, SKIN, '', ball(0.024, 0.5, 1, 0.8, 1), SH, s * 0.108, 1.59, 0);
  }
  add(1, FIXED, '', new THREE.TorusGeometry(0.032, 0.0055, 4, 7, 2).rotateZ(-Math.PI / 2 - 1), 0x9a4a40, 0, 1.555, 0.117); // úsměv
  add(1, HAIR, '', ball(0.128, 0.95, 0.85, 1), W, 0, 1.643, -0.022);
  add(1, HAIR, 'vlasy', ball(0.12, 1.02, 1.35, 0.62), W, 0, 1.55, -0.066);
  add(1, HAIR, 'culik', ball(0.055), W, 0, 1.7, -0.13);
  add(1, HAIR, 'vousy', ball(0.075, 1.05, 0.95, 0.7), W, 0, 1.505, 0.075);
  add(1, EXTRA, 'klobouk', tube(0.215, 0.22, 0.018, 16), W, 0, 1.685, -0.01, -0.06);
  add(1, EXTRA, 'klobouk', tube(0.1, 0.13, 0.13, 14), W, 0, 1.75, -0.015, -0.06);
  add(1, FIXED, 'klobouk', tube(0.129, 0.133, 0.03, 14), 0x3a2c22, 0, 1.707, -0.012, -0.06);
  add(1, EXTRA, 'satek', ball(0.14, 0.98, 1.1, 0.95), W, 0, 1.612, -0.034);
  add(1, EXTRA, 'satek', new THREE.ConeGeometry(0.1, 0.17, 5).scale(1, 1, 0.5), SH, 0, 1.47, -0.1, 0.3);
  add(1, EXTRA, 'ksiltovka', new THREE.SphereGeometry(0.133, 12, 6, 0, 6.2832, 0, Math.PI / 2).scale(0.96, 0.85, 1.02), W, 0, 1.655, -0.014);
  add(1, EXTRA, 'ksiltovka', tube(0.095, 0.095, 0.02, 12).scale(1, 1, 1.25), SH, 0, 1.672, 0.135, 0.2);
  // nohy a ruce
  for (const [k, s] of [[0, 1], [1, -1]]) {
    const x = s * 0.092, u = s * 0.222;
    add(2 + k * 2, LEGS, '', tube(0.08, 0.062, HIP - KNEE + 0.05), W, x, (HIP + KNEE) / 2, 0);
    add(2 + k * 2, BOTTOM, 'kratasy', tube(0.09, 0.092, 0.34), W, x, 0.75, 0);
    add(3 + k * 2, LEGS, '', ball(0.063, 1, 1, 1, 1), W, x, KNEE, 0);
    add(3 + k * 2, LEGS, '', tube(0.06, 0.047, KNEE - 0.08), W, x, KNEE / 2 + 0.04, 0);
    add(3 + k * 2, FIXED, '', tube(0.058, 0.055, 0.13), BOOT, x, 0.125, 0);
    add(3 + k * 2, FIXED, '', ball(0.075, 0.78, 0.62, 1.75, 1), BOOT, x, 0.046, 0.05);
    add(6 + k * 2, TOP, '', ball(0.068, 1, 1, 1, 1), W, u, SHOULDER, 0);
    add(6 + k * 2, TOP, '', tube(0.058, 0.047, SHOULDER - ELBOW), W, u, (SHOULDER + ELBOW) / 2, 0);
    add(7 + k * 2, TOP, '', ball(0.047, 1, 1, 1, 1), W, u, ELBOW, 0);
    add(7 + k * 2, TOP, '', tube(0.046, 0.039, 0.2), W, u, ELBOW - 0.1, 0);
    add(7 + k * 2, SKIN, '', ball(0.043, 0.75, 1.25, 1, 1), W, u, 0.86, 0.005);
    add(0, EXTRA, 'batoh', new THREE.BoxGeometry(0.05, 0.42, 0.02), SH, s * 0.12, 1.22, 0.128, 0.06);
  }
  add(10, BOTTOM, 'sukne', tube(0.16, 0.29, 0.56, 14).scale(1, 1, 0.86), W, 0, 0.66, 0);
  add(0, EXTRA, 'zastera', new THREE.BoxGeometry(0.25, 0.32, 0.02), W, 0, 1.15, 0.128, 0.03);
  add(10, EXTRA, 'zastera', new THREE.BoxGeometry(0.32, 0.46, 0.02), W, 0, 0.72, 0.205, -0.2);
  add(0, EXTRA, 'batoh', new THREE.BoxGeometry(0.31, 0.42, 0.18), W, 0, 1.2, -0.215);
  add(0, EXTRA, 'batoh', new THREE.BoxGeometry(0.24, 0.18, 0.07), SH, 0, 1.1, -0.33);
  add(0, FIXED, 'batoh', tube(0.065, 0.065, 0.34, 9), 0x59644a, 0, 1.46, -0.22, 0, 0, Math.PI / 2);
  add(9, FIXED, 'jablko', ball(0.062, 1, 0.92, 1, 1), 0xc8301f, -0.222, 0.8, 0.035);
  // konev je v ruce rovně, když je předloktí skoro vodorovně, a při nižší ruce se nakloní a lije
  const can = (geo, y, z, rx = 0) => add(9, FIXED, 'konev', geo.rotateX(rx).translate(0, y, z).rotateX(1), 0x5f7f78, -0.222, 0.86, 0);
  can(tube(0.1, 0.11, 0.2, 9), -0.16, 0.02); can(tube(0.018, 0.026, 0.3, 5), -0.1, 0.23, 0.9); can(new THREE.TorusGeometry(0.09, 0.012, 4, 8, Math.PI).rotateY(Math.PI / 2), -0.07, 0.02);
  add(9, FIXED, 'kbelik', new THREE.CylinderGeometry(0.15, 0.115, 0.26, 10, 1), 0x8a6a48, -0.24, 0.58, 0);
  add(9, FIXED, 'kbelik', tube(0.153, 0.15, 0.025, 10), 0x4a4a4c, -0.24, 0.69, 0);
  add(9, FIXED, 'kbelik', new THREE.TorusGeometry(0.14, 0.009, 4, 8, Math.PI), 0x4a4a4c, -0.24, 0.7, 0);
  return mergeGeometries(parts);
}

const HEAD = `attribute vec3 aRig; attribute vec4 aLegs; attribute vec4 aArms; attribute vec4 aMore; attribute vec4 aKit; attribute vec4 aTint;
const vec4 KID = vec4(${[KID.head, KID.leg, KID.arm, KID.wide].map((v) => v.toFixed(3)).join(', ')});
vec2 bend(vec2 yz, float pivot, float a) { float c = cos(a), s = sin(a), y = yz.x - pivot; return vec2(pivot + y*c + yz.y*s, yz.y*c - y*s); }
vec3 unpack(float v) { return pow(vec3(floor(v/65536.0), mod(floor(v/256.0), 256.0), mod(v, 256.0))/255.0, vec3(2.2)); }
`;
// kladný úhel u nohou a rukou je dopředu; aMore: hlava do strany, hlava dolů, předklon, pravá ruka do strany
const POSE = `#include <begin_vertex>
{
  float part = floor(aRig.x + 0.5);
  vec4 kid = mix(vec4(1.0), KID, aKit.w); // aKit.w: 1 dítě, 0 dospělý
  if (part == 1.0) transformed = vec3(0.0, ${NECK.toFixed(2)}, 0.0) + (transformed - vec3(0.0, ${NECK.toFixed(2)}, 0.0))*kid.x;
  else if ((part > 1.5 && part < 5.5) || part > 9.5) transformed = vec3(transformed.x*kid.w, ${HIP.toFixed(2)} + (transformed.y - ${HIP.toFixed(2)})*kid.y, transformed.z);
  else if (part > 5.5) transformed.y = ${SHOULDER.toFixed(2)} + (transformed.y - ${SHOULDER.toFixed(2)})*kid.z;
  else transformed.x *= kid.w;
  if (part > 1.5 && part < 5.5) {
    bool right = part > 3.5; vec2 a = right ? aLegs.zw : aLegs.xy;
    if (part == 3.0 || part == 5.0) transformed.yz = bend(transformed.yz, ${HIP.toFixed(2)} - ${(HIP - KNEE).toFixed(2)}*kid.y, -a.y);
    transformed.yz = bend(transformed.yz, ${HIP.toFixed(2)}, a.x);
  } else if (part > 9.5) {
    float a = 0.5*(aLegs.x + aLegs.z);
    transformed.z *= 1.0 - 0.45*clamp(a, 0.0, 1.0);
    transformed.yz = bend(transformed.yz, ${HIP.toFixed(2)}, a);
  } else {
    if (part == 1.0) {
      transformed.yz = bend(transformed.yz, ${NECK.toFixed(2)}, -aMore.y);
      float c = cos(aMore.x), s = sin(aMore.x); transformed.xz = vec2(transformed.x*c + transformed.z*s, transformed.z*c - transformed.x*s);
    } else if (part > 5.5) {
      bool right = part > 7.5; vec2 a = right ? aArms.zw : aArms.xy; float side = right ? -1.0 : 1.0, out_ = right ? aMore.w : 0.09;
      if (part == 7.0 || part == 9.0) transformed.yz = bend(transformed.yz, ${SHOULDER.toFixed(2)} - ${(SHOULDER - ELBOW).toFixed(2)}*kid.z, a.y);
      transformed.yz = bend(transformed.yz, ${SHOULDER.toFixed(2)}, a.x);
      vec2 p = transformed.xy - vec2(side*0.222, ${SHOULDER.toFixed(2)}); float c = cos(out_), s = sin(out_)*side;
      transformed.xy = vec2(side*0.222*kid.w, ${SHOULDER.toFixed(2)}) + vec2(p.x*c - p.y*s, p.y*c + p.x*s);
    }
    transformed.yz = bend(transformed.yz, ${HIP.toFixed(2)}, -aMore.z);
  }
  // co na sobě nemá, se schová do jednoho bodu
  if (aRig.y > 0.5 && mod(floor(aKit.x/exp2(floor(aRig.y - 0.5)) + 0.001), 2.0) < 0.5) transformed = vec3(0.0, 1.0, 0.0);
}`;
const TINT = `#include <color_vertex>
{
  float slot = floor(aRig.z + 0.5);
  if (slot > 0.5) vColor.rgb *= unpack(slot < 1.5 ? aTint.x : slot < 2.5 ? aTint.y : slot < 3.5 ? aTint.z : slot < 4.5 ? aTint.w : slot < 5.5 ? aKit.y : aKit.z);
}`;

/** Vykreslí až max lidí najednou. set(i, matice, člověk) nastaví jednoho, show(n) odešle prvních n. */
export function createFolk(scene, max) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.55, flatShading: true });
  mat.onBeforeCompile = (s) => { s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', POSE).replace('#include <color_vertex>', TINT); };
  const depth = new THREE.MeshDepthMaterial(); // stín musí sedět i u sedícího
  depth.onBeforeCompile = (s) => { s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', POSE); };
  const mesh = new THREE.InstancedMesh(model(), mat, max), attr = {};
  for (const [name, size] of [['aLegs', 4], ['aArms', 4], ['aMore', 4], ['aKit', 4], ['aTint', 4]]) {
    attr[name] = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute(name, attr[name]);
  }
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.customDepthMaterial = depth; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0;
  scene.add(mesh);
  return {
    mesh,
    set(i, matrix, { look, pose, kid }) {
      mesh.setMatrixAt(i, matrix);
      attr.aLegs.setXYZW(i, pose.thighL, pose.kneeL, pose.thighR, pose.kneeR); attr.aArms.setXYZW(i, pose.armL, pose.elbowL, pose.armR, pose.elbowR);
      attr.aMore.setXYZW(i, pose.turn, pose.nod, pose.lean, pose.side); attr.aKit.setXYZW(i, look.gear, look.skin, look.extra, kid ? 1 : 0); attr.aTint.setXYZW(i, look.top, look.bottom, look.hair, look.legs);
    },
    show(n) {
      mesh.count = n; mesh.visible = n > 0;
      if (n) { mesh.instanceMatrix.needsUpdate = true; for (const a of Object.values(attr)) a.needsUpdate = true; }
    },
  };
}

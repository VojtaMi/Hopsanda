// Postavy z jednoduchých tvarů. Až budou modely z Tripa, stačí vrátit stejné rozhraní:
// { root, update(state, dt) } – zbytek hry o podobě postavy nic neví.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from './utils.js';


export const CHARACTERS = {
  kobylka: {
    name: 'Kobylka', vehicle: 'boty', perk: 'Vysoký skok a plachtění', air: 'Drž ve vzduchu: plachtění',
    color: '#9fd63f', speed: 9.5, sprint: 14, accel: 5, jumpMin: 8, jumpMax: 17,
  },
  vcela: {
    name: 'Včela', vehicle: 'jednokolka', perk: 'Nejrychlejší, na cestě se dobíjí', air: 'Malý přeskok',
    color: '#ffc53d', speed: 16, sprint: 25, accel: 1.7, jumpMin: 8.5, jumpMax: 8.5,
  },
  tesarik: {
    name: 'Tesařík', vehicle: 'boty', perk: 'Těžký dopad prorazí klády', air: 'Drž ve vzduchu: střemhlavý dopad',
    color: '#ff5340', speed: 8.5, sprint: 12.5, accel: 4, jumpMin: 7.5, jumpMax: 14.5,
  },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, metalness = 0, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const mesh = (g, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; };
const sph = new THREE.SphereGeometry(1, 20, 14);
const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
const tube = (pts, r, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 7);

export function createCharacter(id) {
  const wheel = id === 'vcela', green = id === 'kobylka';
  const suit = std(0x15171a, 0.1, 0.75);
  const armor = green ? std(0x3f7420, 0.6, 0.36) : wheel ? std(0xe9e6df, 0.15, 0.4) : std(0x34363c, 0.75, 0.38);
  const trim = green ? std(0xb9d948, 0.7, 0.3) : wheel ? std(0xffb516, 0.2, 0.4, { emissive: 0xff9a00, emissiveIntensity: 0.9 }) : std(0xff2a1c, 0.2, 0.4, { emissive: 0xff1408, emissiveIntensity: 1.6 });
  const dark = std(0x1c1d20, 0.6, 0.4), visor = std(0x060708, 0.9, 0.08), leather = std(0x54301c, 0, 0.7);
  const bulk = id === 'tesarik' ? 1.14 : wheel ? 0.94 : 1;

  const root = new THREE.Group(), lean = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  root.add(lean); lean.add(hips); hips.add(torso); torso.add(head);
  head.position.y = 0.66;

  // trup
  hips.add(mesh(sph, suit, 0, 0, 0, 0.17 * bulk, 0.14, 0.13), mesh(new THREE.CylinderGeometry(0.17 * bulk, 0.18 * bulk, 0.07, 16), leather, 0, 0.07, 0, 1, 1, 0.8));
  hips.add(mesh(new THREE.BoxGeometry(0.07, 0.06, 0.02), trim, 0, 0.07, 0.145));
  torso.add(mesh(caps(0.145 * bulk, 0.26), suit, 0, 0.27, 0, 1, 1, 0.78), mesh(sph, armor, 0, 0.4, 0.045, 0.19 * bulk, 0.17, 0.125), mesh(sph, armor, 0, 0.36, -0.05, 0.17 * bulk, 0.2, 0.11));
  torso.add(mesh(sph, trim, 0, 0.4, 0.165, 0.022, 0.09, 0.012));
  for (const s of [-1, 1]) {
    torso.add(mesh(sph, armor, s * 0.235 * bulk, 0.5, 0, 0.115 * bulk, 0.085, 0.125));
    torso.add(mesh(new THREE.TorusGeometry(0.1 * bulk, 0.013, 6, 18), trim, s * 0.245 * bulk, 0.47, 0).rotateX(Math.PI / 2));
    const plate = mesh(sph, armor, s * 0.13, -0.09, 0.02, 0.075, 0.15, 0.12); plate.rotation.z = s * 0.25; hips.add(plate);
  }

  // hlava
  head.add(mesh(sph, armor, 0, 0.1, 0, 0.135, 0.16, 0.15), mesh(sph, visor, 0, 0.115, 0.045, 0.127, 0.085, 0.128), mesh(sph, armor, 0, 0.015, 0.06, 0.085, 0.06, 0.09));
  const antennae = [];
  const antenna = (s, pts, mat, r) => { const g = new THREE.Group(); g.add(mesh(tube(pts.map(([x, y, z]) => V(s * x, y, z)), r), mat)); head.add(g); antennae.push(g); return g; };
  if (green) {
    const hat = std(0x14161a, 0, 0.8);
    head.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.02, 28), hat, 0, 0.21, 0), mesh(new THREE.CylinderGeometry(0.16, 0.135, 0.22, 24), hat, 0, 0.32, 0), mesh(new THREE.CylinderGeometry(0.143, 0.141, 0.055, 24), trim, 0, 0.245, 0));
    for (let i = 0; i < 5; i++) { const f = mesh(sph, i % 2 ? trim : std(0x6f7f38), -0.17, 0.33 + i * 0.012, -0.05 - i * 0.02, 0.012, 0.13, 0.03); f.rotation.set(-0.5 - i * 0.13, 0, 0.5 + i * 0.1); head.add(f); }
    for (const s of [-1, 1]) antenna(s, [[0.05, 0.22, 0.13], [0.08, 0.48, 0.16], [0.13, 0.72, 0.08], [0.2, 0.84, -0.1], [0.24, 0.8, -0.24]], std(0x8fb52f, 0.3, 0.5), 0.011);
  } else if (wheel) {
    for (const s of [-1, 1]) {
      const a = antenna(s, [[0.06, 0.22, 0.02], [0.11, 0.38, 0.03], [0.2, 0.47, -0.03], [0.3, 0.46, -0.1]], dark, 0.012);
      a.add(mesh(caps(0.017, 0.09), trim, s * 0.33, 0.45, -0.12).rotateZ(s * 1.3));
      head.add(mesh(new THREE.TorusGeometry(0.052, 0.014, 8, 20), trim, s * 0.142, 0.09, -0.01).rotateY(Math.PI / 2));
      for (let i = 0; i < 3; i++) { const f = mesh(sph, armor, s * 0.15, 0.17 + i * 0.03, -0.1 - i * 0.02, 0.012, 0.03, 0.11); f.rotation.x = 0.35 + i * 0.22; head.add(f); }
      const eye = mesh(sph, trim, s * 0.05, 0.125, 0.155, 0.026, 0.007, 0.012); eye.rotation.z = s * 0.35; head.add(eye);
    }
    torso.add(mesh(new THREE.TorusGeometry(0.105, 0.048, 8, 20), std(0xd99a1c, 0, 0.9), 0, 0.59, 0.01).rotateX(Math.PI / 2 + 0.15));
  } else {
    const white = std(0xefe8da, 0, 0.8);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * 0.06, 0.24, 0.02); g.rotation.set(-0.12, 0, -s * 0.2);
      for (let i = 0; i < 11; i++) g.add(mesh(sph, i % 2 ? white : dark, 0, i * 0.075, -i * i * 0.0012, i < 4 ? 0.04 - i * 0.004 : 0.026 - i * 0.0018, 0.046, 0.016));
      head.add(g); antennae.push(g);
      const sp = mesh(new THREE.ConeGeometry(0.1, 0.24, 5), armor, s * 0.36, 0.53, 0, 1, 1, 1.2); sp.rotation.z = -s * 1.75; torso.add(sp);
      const edge = mesh(new THREE.BoxGeometry(0.2, 0.018, 0.17), trim, s * 0.32, 0.475, 0); edge.rotation.z = -s * 0.15; torso.add(edge);
    }
    for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12 - 0.5) * 2.7, d = mesh(caps(0.017, 0.26), std(0x0d0c0c, 0, 0.9), Math.sin(a) * 0.135, 0.05, Math.cos(a) * 0.14); d.rotation.set(-Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25); head.add(d); }
  }

  // ruce
  const arms = [-1, 1].map((s) => {
    const sh = new THREE.Group(), el = new THREE.Group();
    sh.position.set(s * 0.225 * bulk, 0.47, 0); el.position.y = -0.27; sh.add(el); torso.add(sh);
    sh.add(mesh(caps(0.05 * bulk, 0.2), suit, 0, -0.13, 0));
    el.add(mesh(caps(0.043 * bulk, 0.18), suit, 0, -0.11, 0), mesh(sph, armor, s * 0.012, -0.12, -0.008, 0.06 * bulk, 0.125, 0.062), mesh(sph, dark, 0, -0.29, 0.01, 0.042, 0.062, 0.05));
    return { s, sh, el };
  });

  // nohy: spodní díl sahá u bot až k patce pružiny
  const A = 0.45, SHIN = 0.45, B = wheel ? SHIN : 0.97;
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(s * 0.1 * bulk, -0.03, 0); knee.position.y = -A; hip.add(knee); hips.add(hip);
    hip.add(mesh(caps(0.075 * bulk, 0.3), suit, 0, -0.2, 0), mesh(sph, armor, s * 0.015, -0.2, 0.025, 0.08 * bulk, 0.17, 0.075));
    knee.add(mesh(sph, armor, 0, 0, 0.045, 0.065, 0.085, 0.055), mesh(caps(0.055 * bulk, 0.28), suit, 0, -0.2, 0), mesh(sph, armor, 0, -0.2, 0.025, 0.056, 0.15, 0.05));
    const foot = new THREE.Group(); foot.position.y = -SHIN; knee.add(foot);
    foot.add(mesh(caps(0.05, 0.13), dark, 0, -0.03, 0.055).rotateX(Math.PI / 2), mesh(new THREE.BoxGeometry(0.11, 0.03, 0.29), wheel ? armor : dark, 0, -0.085, 0.05));
    let spring = null;
    if (!wheel) {
      spring = new THREE.Group(); knee.add(spring);
      const bow = [V(0, 0.02, -0.07), V(0, -0.14, -0.23), V(0, -0.4, -0.33), V(0, -0.68, -0.25), V(0, -0.92, 0)];
      const edge = green ? trim : dark;
      const main = mesh(tube(bow, 0.024, 26), dark, 0, 0, 0, 1.5, 1, 1);
      if (green) spring.add(mesh(tube([V(0,-0.28,-0.338), V(0,-0.4,-0.35), V(0,-0.52,-0.331)], 0.014), new THREE.MeshBasicMaterial({ color: 0xc3ff50 })));
      spring.add(main, mesh(tube(bow.map((p) => V(p.x, p.y, p.z + 0.03)), 0.017, 26), dark, 0, 0, 0, 1.3, 1, 1));
      spring.add(mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.055, 14), dark, 0, -0.95, 0.005));
      spring.add(mesh(tube([V(0, -0.54, 0.2), V(0, -0.68, 0.17), V(0, -0.76, 0.02), V(0, -0.9, -0.01)], 0.015), edge));
      const toe = mesh(new THREE.ConeGeometry(0.06, 0.24, 5), green ? armor : dark, 0, -0.42, 0.24, 0.8, 1, 0.55); toe.rotation.x = 0.35; spring.add(toe);
      knee.add(mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 16), dark, 0, -0.03, 0).rotateX(Math.PI / 2));
    }
    return { s, hip, knee, foot, spring };
  });

  // doplňky
  const wings = []; let cape = null, uni = null;
  if (green) {
    const wm = new THREE.MeshStandardMaterial({ color: 0xc6e36a, transparent: true, opacity: 0.5, side: THREE.DoubleSide, roughness: 0.25, emissive: 0x6c8a1c, emissiveIntensity: 0.35, depthWrite: false });
    const vein = std(0x97a53d, 0.4, 0.5, { emissive: 0x735815, emissiveIntensity: 0.55 });
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const L = k ? 0.78 : 1.02, w = k ? 0.12 : 0.14, sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.bezierCurveTo(w, -L * 0.25, w * 1.5, -L * 0.75, 0.02, -L); sh.bezierCurveTo(-w * 0.9, -L * 0.8, -w * 0.5, -L * 0.3, 0, 0);
      const g = new THREE.Group(); g.position.set(s * 0.06, 0.52, -0.15);
      const wing = new THREE.Mesh(new THREE.ShapeGeometry(sh, 16), wm); wing.scale.x = s; wing.castShadow = true; g.add(wing);
      for (const e of [-0.4, 0.15, 0.75]) g.add(mesh(tube([V(0, 0, 0), V(s * w * e, -L * 0.4, 0), V(s * w * e * 1.1, -L * 0.75, 0), V(0.02 * s, -L * 0.97, 0)], 0.0045, 12), vein));
      for (let j = 1; j <= 4; j++) {
        const y = -L * (0.19 + j * 0.125);
        g.add(mesh(tube([V(-s*w*0.36, y, 0), V(s*w*0.15, y-0.045, 0), V(s*w*0.76, y-0.12, 0)], 0.002, 4), vein));
      }
      torso.add(g); wings.push({ g, s, k });
    }
    const bag = new THREE.Group(); bag.position.set(-0.2, -0.05, -0.03); hips.add(bag);
    bag.add(mesh(new THREE.BoxGeometry(0.09, 0.2, 0.25), leather, 0, -0.06, 0), mesh(new THREE.BoxGeometry(0.1, 0.11, 0.26), std(0x6a3d23, 0, 0.7), -0.006, -0.005, 0), mesh(new THREE.BoxGeometry(0.01, 0.05, 0.04), trim, -0.06, -0.05, 0));
    torso.add(mesh(tube([V(-0.2, 0, 0.06), V(-0.02, 0.27, 0.175), V(0.15, 0.55, 0.05), V(0, 0.32, -0.17), V(-0.2, 0.02, -0.1)], 0.011, 28), leather));
    torso.add(mesh(sph, std(0x7cc23a, 0, 0.8), 0, 0.55, 0.11, 0.07, 0.05, 0.04));
  }
  if (wheel) {
    const g = new THREE.PlaneGeometry(0.62, 0.95, 8, 10).translate(0, -0.475, 0);
    cape = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffb92e, transparent: true, opacity: 0.72, side: THREE.DoubleSide, emissive: 0xff9200, emissiveIntensity: 0.3, roughness: 0.6 }));
    cape.position.set(0, 0.55, -0.13); cape.castShadow = true; cape.userData.base = g.attributes.position.clone(); torso.add(cape);
    hips.add(mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.24, 14, 1, true, 0.6, 5.1), std(0x1a1b1f, 0, 0.8, { side: THREE.DoubleSide }), 0, -0.1, 0), mesh(new THREE.TorusGeometry(0.265, 0.01, 6, 28), trim, 0, -0.215, 0).rotateX(Math.PI / 2));
    uni = new THREE.Group(); lean.add(uni); uni.position.y = 0.3;
    const spin = new THREE.Group(); uni.add(spin); uni.userData.spin = spin;
    spin.add(mesh(new THREE.TorusGeometry(0.235, 0.068, 12, 32), std(0x111214, 0, 0.9)).rotateY(Math.PI / 2));
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; const t = mesh(new THREE.BoxGeometry(0.12, 0.016, 0.03), dark, 0, Math.cos(a) * 0.298, Math.sin(a) * 0.298); t.rotation.x = a; spin.add(t); }
    uni.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.13, 26), dark).rotateZ(Math.PI / 2), mesh(new THREE.BoxGeometry(0.17, 0.2, 0.4), dark, 0, 0.25, 0), mesh(sph, dark, 0, 0.35, 0, 0.085, 0.05, 0.2));
    for (const s of [-1, 1]) uni.add(mesh(new THREE.TorusGeometry(0.17, 0.011, 8, 32, 5), trim, s * 0.072, 0, 0).rotateY(Math.PI / 2), mesh(new THREE.BoxGeometry(0.13, 0.025, 0.25), dark, s * 0.15, -0.06, 0.02));
    uni.add(mesh(sph, std(0xfff2d0, 0, 0.3, { emissive: 0xfff0c0, emissiveIntensity: 3 }), 0, 0.26, 0.2, 0.04, 0.03, 0.015));
  }

  const ik = (leg, f, d, len) => {
    const c = clamp(Math.hypot(f, d), Math.abs(len - A) + 0.02, A + len - 0.004);
    const bend = Math.PI - Math.acos(clamp((A * A + len * len - c * c) / (2 * A * len), -1, 1));
    const hipA = Math.atan2(f, d) + Math.acos(clamp((A * A + c * c - len * len) / (2 * A * c), -1, 1));
    leg.hip.rotation.x = -hipA; leg.knee.rotation.x = bend;
  };

  const st = { phase: 0, pace: 0, run: 0, air: 0, glide: 0, squash: 0, lag: 0, lagSpeed: 0, bounce: 0, dive: 0, spin: 0 };
  return {
    root, id,
    /** s: speed, grounded, charge, vy, gliding, diving, turn, impact, sprinting, time */
    update(s, dt) {
      const k = clamp(s.speed / 14);
      st.run = damp(st.run, s.grounded ? clamp(s.speed / 5) : 0, 10, dt);
      st.air = damp(st.air, s.grounded ? 0 : s.bouncing && !s.gliding ? 0.4 : 1, 12, dt);
      st.glide = damp(st.glide, s.gliding ? 1 : 0, 9, dt);
      st.dive = damp(st.dive, s.diving ? 1 : 0, 12, dt);
      st.squash = damp(st.squash, s.grounded ? Math.max(s.charge, s.impact) : 0, 16, dt);
      const swing = Math.sin(s.time * 2.2) * 0.02;
      lean.rotation.z = damp(lean.rotation.z, -s.turn * (wheel ? 0.55 : 0.28), 7, dt);

      let footfall = 0;
      if (wheel) {
        st.spin += (s.speed * dt) / 0.3; uni.userData.spin.rotation.x = st.spin;
        const crouch = 0.05 + k * 0.1 + st.squash * 0.18 + st.air * 0.12, hh = 0.33 + 0.86 - crouch;
        hips.position.set(0, hh, -0.03 - crouch * 0.25);
        lean.rotation.x = damp(lean.rotation.x, 0.03 + k * 0.17, 5, dt);
        for (const l of legs) { ik(l, 0.02 + crouch * 0.25, hh - 0.03 - 0.345, B); l.hip.rotation.z = l.s * 0.09; l.foot.rotation.x = -(l.hip.rotation.x + l.knee.rotation.x); }
        torso.rotation.set(0.1 + k * 0.3 + st.squash * 0.3, 0, 0);
        for (const a of arms) { a.sh.rotation.set(0.15 + k * 0.55 + swing * 3, 0, a.s * (0.28 + st.air * 0.8 + Math.abs(s.turn) * 0.4)); a.el.rotation.x = -0.35 - k * 0.2; }
        const p = cape.geometry.attributes.position, b0 = cape.userData.base;
        for (let i = 0; i < p.count; i++) {
          const x = b0.getX(i), d = -b0.getY(i), lift = clamp(0.12 + k * 1.15 + st.air * 0.2, 0, 1.25);
          const wave = Math.sin(d * 7 - s.time * (5 + k * 9) + x * 4) * 0.05 * d * (0.4 + k * 1.6);
          p.setXYZ(i, x * (1 + d * 0.5), -d * Math.cos(lift) + wave * 0.5, -d * Math.sin(lift) - wave - 0.02);
        }
        p.needsUpdate = true; cape.geometry.computeVertexNormals();
      } else {
        // Půl otáčky odpovídá jednomu došlapu. Kamera sleduje kořen modelu.
        st.pace = damp(st.pace, s.speed, 6, dt);
        const bound = smooth(2, 8, st.pace);
        const sprint = smooth(10, 14, st.pace);
        const cadence = 1.65 + bound * 0.65 + sprint * 0.32;
        const previous = st.phase;
        const rate = s.grounded ? cadence * clamp(st.pace / 2) * Math.PI : 0;
        st.phase = (previous + dt * rate) % (2 * Math.PI);
        const step = (st.phase / Math.PI) % 1;
        const motion = st.run * (1 - st.squash) * (1 - st.air);

        // Krátké zatížení boty a delší let, se spojitou rychlostí v krajních polohách.
        const wave = Math.sin(st.phase) ** 2;
        const arc = wave * (1 + 0.42 * (1 - wave));
        const contact = (1 - wave) ** 3;
        const rise = 0.025 + 0.12 * bound + 0.055 * sprint;
        const bounce = motion * lerp(-0.035 - 0.06 * bound, rise, arc);
        const footLift = motion * wave * (rise + 0.08 * bound);
        if (step < (previous / Math.PI) % 1 && s.speed > 1 && !s.impact) footfall = motion * (0.4 + 0.6 * k);

        // Tykadla dobíhají pohyb těla jako tlumená pružina.
        st.bounce = bounce;
        st.lagSpeed += ((st.bounce - st.lag) * 170 - st.lagSpeed * 16) * dt;
        st.lag += st.lagSpeed * dt;
        const hh = 1.31 - st.squash * 0.36 + bounce + swing * (1 - st.run);
        hips.position.set(0.018 * Math.cos(st.phase) * motion, hh, -st.squash * 0.08);
        lean.rotation.x = damp(lean.rotation.x, st.glide * 0.75 - st.dive * 0.15, 8, dt);
        for (const l of legs) {
          const ph = st.phase + (l.s > 0 ? Math.PI : 0);
          const reach = Math.sin(ph), support = Math.cos(ph);
          const comp = 0.2 * st.squash + Math.max(0, support) * contact * motion * (0.03 + 0.075 * bound);
          const stride = -Math.tanh(reach * (1 + 0.52 * bound)) * (0.31 + 0.35 * bound + 0.11 * sprint);
          const lift = Math.max(0, -support) ** 2 * (0.17 + 0.29 * bound);
          const len = B - comp;
          let f = stride * st.run + (1 - st.run) * l.s * 0.05;
          let d = hh - 0.03 - lift * st.run - footLift;
          const tuck = st.air * (1 - st.dive);
          f = lerp(f, l.s * 0.24 - 0.1 - st.glide * 0.25, tuck); d = lerp(d, 1.02 + l.s * 0.1 + (s.vy < 0 ? 0.13 : 0) + st.glide * 0.12, tuck);
          ik(l, f, d, len); l.hip.rotation.z = l.s * (0.05 + st.air * 0.05);
          l.spring.scale.set(1, 1 - comp / 0.97, 1 + comp * 2.6);
        }
        const pitch = (0.22 * k + 0.07 * sprint + 0.045 * arc) * motion;
        torso.rotation.set(0.08 + pitch + st.squash * 0.45 - st.air * 0.05, Math.sin(st.phase) * 0.075 * st.run, 0);
        const armSwing = 0.22 + k * 0.42;
        for (const a of arms) {
          const run = -Math.sin(st.phase + (a.s > 0 ? 0 : Math.PI)) * armSwing * st.run;
          a.sh.rotation.x = lerp(run + st.squash * 0.9, -0.5 - st.dive * 2, st.air); a.sh.rotation.z = a.s * (0.14 + st.air * 0.75 + st.glide * 0.45);
          a.el.rotation.x = -0.3 - st.run * 0.75 - st.squash * 0.4 + st.glide * 0.9;
        }
        const sway = (bounce - st.lag) * 0.21;
        for (const w of wings) {
          const flap = Math.sin(s.time * 34 + w.k) * 0.1 * st.glide + sway;
          w.g.rotation.set(0.42 + w.k * 0.2 + k * 0.25 * st.run - st.glide * 0.35, w.s * 0.35 * (1 - st.glide), w.s * (0.13 + w.k * 0.14 + st.air * 0.25 + st.glide * (1.05 - w.k * 0.5) + flap));
        }
      }
      head.position.y = 0.66 - (green ? st.bounce * 0.14 : 0);
      head.rotation.x = -torso.rotation.x * (green ? 0.96 : 0.8) - lean.rotation.x * 0.7; head.rotation.y = s.turn * 0.25;
      antennae.forEach((a, i) => { a.rotation.x = (i > 1 ? 0 : (id === 'tesarik' ? -0.12 : 0)) - k * 0.22 + Math.sin(s.time * 6 + i) * (0.02 + k * 0.05) + clamp(s.vy * 0.012, -0.2, 0.2) + (st.lag - st.bounce) * (green ? 0.22 : 0.5); });
      return footfall;
    },
  };
}

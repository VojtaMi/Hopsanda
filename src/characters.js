// Postavy z jednoduchých tvarů. Až budou modely z Tripa, stačí vrátit stejné rozhraní:
// { root, update(state, dt) } – zbytek hry o podobě postavy nic neví.
import * as THREE from 'three';
import { createBee } from './bee.js';
import { createGrasshopper } from './grasshopper.js';
import { clamp, damp, legIK, lerp, smooth } from './utils.js';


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

function createBeetle() {
  const suit = std(0x15171a, 0.1, 0.75);
  const armor = std(0x34363c, 0.75, 0.38);
  const trim = std(0xff2a1c, 0.2, 0.4, { emissive: 0xff1408, emissiveIntensity: 1.6 });
  const dark = std(0x1c1d20, 0.6, 0.4), visor = std(0x060708, 0.9, 0.08), leather = std(0x54301c, 0, 0.7);
  const bulk = 1.14;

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
  const white = std(0xefe8da, 0, 0.8);
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 0.06, 0.24, 0.02); g.rotation.set(-0.12, 0, -s * 0.2);
    for (let i = 0; i < 11; i++) g.add(mesh(sph, i % 2 ? white : dark, 0, i * 0.075, -i * i * 0.0012, i < 4 ? 0.04 - i * 0.004 : 0.026 - i * 0.0018, 0.046, 0.016));
    head.add(g); antennae.push(g);
    const sp = mesh(new THREE.ConeGeometry(0.1, 0.24, 5), armor, s * 0.36, 0.53, 0, 1, 1, 1.2); sp.rotation.z = -s * 1.75; torso.add(sp);
    const edge = mesh(new THREE.BoxGeometry(0.2, 0.018, 0.17), trim, s * 0.32, 0.475, 0); edge.rotation.z = -s * 0.15; torso.add(edge);
  }
  for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12 - 0.5) * 2.7, d = mesh(caps(0.017, 0.26), std(0x0d0c0c, 0, 0.9), Math.sin(a) * 0.135, 0.05, Math.cos(a) * 0.14); d.rotation.set(-Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25); head.add(d); }

  // ruce
  const arms = [-1, 1].map((s) => {
    const sh = new THREE.Group(), el = new THREE.Group();
    sh.position.set(s * 0.225 * bulk, 0.47, 0); el.position.y = -0.27; sh.add(el); torso.add(sh);
    sh.add(mesh(caps(0.05 * bulk, 0.2), suit, 0, -0.13, 0));
    el.add(mesh(caps(0.043 * bulk, 0.18), suit, 0, -0.11, 0), mesh(sph, armor, s * 0.012, -0.12, -0.008, 0.06 * bulk, 0.125, 0.062), mesh(sph, dark, 0, -0.29, 0.01, 0.042, 0.062, 0.05));
    return { s, sh, el };
  });

  // nohy: spodní díl sahá u bot až k patce pružiny
  const A = 0.45, SHIN = 0.45;
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(s * 0.1 * bulk, -0.03, 0); knee.position.y = -A; hip.add(knee); hips.add(hip);
    hip.add(mesh(caps(0.075 * bulk, 0.3), suit, 0, -0.2, 0), mesh(sph, armor, s * 0.015, -0.2, 0.025, 0.08 * bulk, 0.17, 0.075));
    knee.add(mesh(sph, armor, 0, 0, 0.045, 0.065, 0.085, 0.055), mesh(caps(0.055 * bulk, 0.28), suit, 0, -0.2, 0), mesh(sph, armor, 0, -0.2, 0.025, 0.056, 0.15, 0.05));
    const foot = new THREE.Group(); foot.position.y = -SHIN; knee.add(foot);
    foot.add(mesh(caps(0.05, 0.13), dark, 0, -0.03, 0.055).rotateX(Math.PI / 2), mesh(new THREE.BoxGeometry(0.11, 0.03, 0.29), dark, 0, -0.085, 0.05));
    const spring = new THREE.Group(); knee.add(spring);
    const bow = [V(0, 0.02, -0.07), V(0, -0.14, -0.23), V(0, -0.4, -0.33), V(0, -0.68, -0.25), V(0, -0.92, 0)];
    const main = mesh(tube(bow, 0.024, 26), dark, 0, 0, 0, 1.5, 1, 1);
    spring.add(main, mesh(tube(bow.map((p) => V(p.x, p.y, p.z + 0.03)), 0.017, 26), dark, 0, 0, 0, 1.3, 1, 1));
    spring.add(mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.055, 14), dark, 0, -0.95, 0.005));
    spring.add(mesh(tube([V(0, -0.54, 0.2), V(0, -0.68, 0.17), V(0, -0.76, 0.02), V(0, -0.9, -0.01)], 0.015), dark));
    const toe = mesh(new THREE.ConeGeometry(0.06, 0.24, 5), dark, 0, -0.42, 0.24, 0.8, 1, 0.55); toe.rotation.x = 0.35; spring.add(toe);
    knee.add(mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 16), dark, 0, -0.03, 0).rotateX(Math.PI / 2));
    return { s, hip, knee, foot, spring };
  });

  return { root, lean, hips, torso, head, antennae, arms, legs, wings: [] };
}

// Chůze: podíl cyklu, po který chodidlo stojí na zemi.
const STANCE = 0.56;
/** Poloha chodidla při chůzi vůči bokům. Na zemi couvá přesně tak rychle, jak jde tělo dopředu. */
function walkStep(ph, step, slope) {
  const a = Math.atan2(Math.sin(ph), Math.cos(ph)) / Math.PI, reach = step * STANCE, centre = slope * 0.3;
  if (Math.abs(a) <= STANCE) return { f: centre - a * step, lift: 0 };
  const u = ((a + 2) % 2 - STANCE) / (2 - 2 * STANCE), steep = Math.min(1, Math.abs(slope));
  return { f: centre + reach * (2 * u * u * (3 - 2 * u) - 1), lift: Math.sin(Math.PI * u) * (0.13 + 0.12 * steep) };
}

export function createCharacter(id) {
  if (id === 'vcela') return createBee();
  const green = id === 'kobylka';
  // Obě postavy na skákacích botách mají stejnou kostru i pohyb, liší se jen tvary.
  const { root, lean, hips, torso, head, antennae, arms, legs, wings, follow } = green ? createGrasshopper() : createBeetle();
  const A = 0.45, B = 0.97;
  const st = { phase: 0, pace: 0, run: 0, air: 0, glide: 0, squash: 0, lag: 0, lagSpeed: 0, bounce: 0, dive: 0, slope: 0, side: 0 };
  return {
    root, id,
    /** s: speed, grounded, charge, vy, gliding, diving, turn, impact, sprinting, time, slope (dopředu), side (doleva, místní +x) */
    update(s, dt) {
      const k = clamp(s.speed / 14);
      st.run = damp(st.run, s.grounded ? clamp(s.speed / 5) : 0, 10, dt);
      st.air = damp(st.air, s.grounded ? 0 : s.bouncing && !s.gliding ? 0.4 : 1, 12, dt);
      st.glide = damp(st.glide, s.gliding ? 1 : 0, 9, dt);
      st.dive = damp(st.dive, s.diving ? 1 : 0, 12, dt);
      st.squash = damp(st.squash, s.grounded ? Math.max(s.charge, s.impact) : 0, 16, dt);
      const swing = Math.sin(s.time * 2.2) * 0.02;
      st.slope = damp(st.slope, s.grounded ? clamp(s.slope ?? 0, -1, 1) : 0, 10, dt);
      st.side = damp(st.side, s.grounded ? clamp(s.side ?? 0, -1, 1) : 0, 10, dt);
      const steep = Math.min(1, Math.hypot(st.slope, st.side)), shift = clamp(st.slope, -0.4, 0.8) * 0.13;
      lean.rotation.z = damp(lean.rotation.z, -s.turn * 0.28, 7, dt);

      let footfall = 0;
      // Půl otáčky odpovídá jednomu došlapu. Kamera sleduje kořen modelu.
      st.pace = damp(st.pace, s.speed, 6, dt);
      const bound = smooth(2, 8, st.pace);
      const sprint = smooth(10, 14, st.pace);
      const cadence = 1.65 + bound * 0.65 + sprint * 0.32;
      const previous = st.phase;
      // Pomalý pohyb je chůze s pevným došlapem, od 12 do 20 km/h přejde v pružný běh.
      const walk = 1 - smooth(3.3, 5.5, Math.max(st.pace, s.speed)), going = walk * clamp(s.speed / 0.8);
      const stepLength = clamp(0.5 + 0.1 * s.speed, 0.5, 0.85);
      const rate = s.grounded ? lerp(cadence * clamp(st.pace / 2), s.speed / stepLength, walk) * Math.PI : 0;
      st.phase = (previous + dt * rate) % (2 * Math.PI);
      const land = walk > 0.5 ? STANCE : 1; // chůze došlapuje před tělem, běh pod ním
      const beat = (phase) => (phase / Math.PI + land) % 1;
      const active = (1 - st.squash) * (1 - st.air), motion = st.run * active * (1 - walk);

      // Krátké zatížení boty a delší let, se spojitou rychlostí v krajních polohách.
      const wave = Math.sin(st.phase) ** 2;
      const arc = wave * (1 + 0.42 * (1 - wave));
      const contact = (1 - wave) ** 3;
      const rise = 0.025 + 0.12 * bound + 0.055 * sprint;
      const bounce = motion * lerp(-0.035 - 0.06 * bound, rise, arc);
      const footLift = motion * wave * (rise + 0.08 * bound);
      if (s.grounded && beat(st.phase) < beat(previous) && s.speed > 1 && !s.impact) footfall = motion * (0.4 + 0.6 * k) + going * active * 0.32;

      // Tykadla dobíhají pohyb těla jako tlumená pružina.
      st.bounce = bounce;
      st.lagSpeed += ((st.bounce - st.lag) * 170 - st.lagSpeed * 16) * dt;
      st.lag += st.lagSpeed * dt;
      const hh = 1.31 - st.squash * 0.36 + bounce + swing * (1 - st.run) - steep * (0.05 + 0.08 * Math.max(st.run, going)) + 0.014 * Math.cos(2 * st.phase) * going * active;
      hips.position.set(0.018 * Math.cos(st.phase) * motion, hh, -st.squash * 0.08 + shift);
      lean.rotation.x = damp(lean.rotation.x, st.glide * 0.75 - st.dive * 0.15, 8, dt);
      for (const l of legs) {
        const ph = st.phase + (l.s > 0 ? Math.PI : 0);
        const reach = Math.sin(ph), support = Math.cos(ph);
        const comp = 0.2 * st.squash + Math.max(0, support) * contact * motion * (0.03 + 0.075 * bound);
        const stride = -Math.tanh(reach * (1 + 0.52 * bound)) * (0.31 + 0.35 * bound + 0.11 * sprint) * (1 - 0.4 * steep);
        const lift = Math.max(0, -support) ** 2 * (0.17 + 0.29 * bound);
        const len = B - comp;
        const w = walkStep(ph, stepLength, st.slope), rest = l.s * 0.05, on = clamp(s.speed / 0.8);
        let f = lerp(lerp(rest, stride, st.run), lerp(rest, w.f, on), walk);
        let d = hh - 0.03 - lerp(lift * st.run, w.lift * on, walk) - footLift;
        // Každá noha hledá svou výšku svahu. Boky jsou posunuté do kopce, chodidla ne.
        d -= st.slope * f + st.side * l.s * 0.14; f -= shift;
        const tuck = st.air * (1 - st.dive);
        f = lerp(f, l.s * 0.24 - 0.1 - st.glide * 0.25, tuck); d = lerp(d, 1.02 + l.s * 0.1 + (s.vy < 0 ? 0.13 : 0) + st.glide * 0.12, tuck);
        legIK(l, f, d, A, len); l.hip.rotation.z = l.s * (0.05 + st.air * 0.05);
        l.pad?.rotation.set(-Math.atan(st.slope), 0, Math.atan(st.side));
        l.spring.scale.set(1, 1 - comp / 0.97, 1 + comp * 2.6);
      }
      const pitch = (0.22 * k + 0.07 * sprint + 0.045 * arc) * motion;
      torso.rotation.set(0.08 + clamp(st.slope, -0.4, 0.8) * 0.4 + pitch + st.squash * 0.45 - st.air * 0.05, Math.sin(st.phase) * 0.075 * st.run, 0);
      const armSwing = 0.22 + k * 0.42, armRun = Math.max(st.run, going * 0.8);
      for (const a of arms) {
        const run = -Math.sin(st.phase + (a.s > 0 ? 0 : Math.PI)) * armSwing * armRun;
        a.sh.rotation.x = lerp(run + st.squash * 0.9, -0.5 - st.dive * 2, st.air); a.sh.rotation.z = a.s * (0.14 + st.air * 0.75 + st.glide * 0.45);
        a.el.rotation.x = -0.3 - st.run * 0.75 - st.squash * 0.4 + st.glide * 0.9;
      }
      const sway = (bounce - st.lag) * 0.21;
      for (const w of wings) {
        const flap = Math.sin(s.time * 34 + w.k) * 0.1 * st.glide + sway;
        w.g.rotation.set(0.42 + w.k * 0.2 + k * 0.25 * st.run - st.glide * 0.35, w.s * 0.35 * (1 - st.glide), w.s * (0.13 + w.k * 0.14 + st.air * 0.25 + st.glide * (1.05 - w.k * 0.5) + flap));
      }
      head.position.y = 0.66 - (green ? st.bounce * 0.14 : 0);
      head.rotation.x = -torso.rotation.x * (green ? 0.96 : 0.8) - lean.rotation.x * 0.7; head.rotation.y = s.turn * 0.25;
      antennae.forEach((a, i) => { a.rotation.x = (i > 1 ? 0 : (id === 'tesarik' ? -0.12 : 0)) - k * 0.22 + Math.sin(s.time * 6 + i) * (0.02 + k * 0.05) + clamp(s.vy * 0.012, -0.2, 0.2) + (st.lag - st.bounce) * (green ? 0.22 : 0.5); });
      follow?.(s, dt, st);
      return footfall;
    },
  };
}

// Postavy z jednoduchých tvarů. Až budou modely z Tripa, stačí vrátit stejné rozhraní:
// { root, update(state, dt) } – zbytek hry o podobě postavy nic neví.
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
};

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
  const { root, lean, hips, torso, head, antennae, arms, legs, wings, follow } = createGrasshopper();
  const A = 0.45, B = 0.97;
  const st = { phase: 0, pace: 0, run: 0, air: 0, glide: 0, squash: 0, lag: 0, lagSpeed: 0, bounce: 0, dive: 0, slope: 0, side: 0 };
  return {
    root, head, hips, lean, id,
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
      head.position.y = 0.66 - st.bounce * 0.14;
      head.rotation.x = -torso.rotation.x * 0.96 - lean.rotation.x * 0.7; head.rotation.y = s.turn * 0.25;
      antennae.forEach((a, i) => { a.rotation.x = -k * 0.22 + Math.sin(s.time * 6 + i) * (0.02 + k * 0.05) + clamp(s.vy * 0.012, -0.2, 0.2) + (st.lag - st.bounce) * 0.22; });
      follow?.(s, dt, st);
      return footfall;
    },
  };
}

// Zvuky počítané za běhu, bez zvukových souborů. Ladění: klidné, tiché, bez ostrých hran.
let ctx, master, air, room, noiseBuf, loops, muted = false;
const VOLUME = 2.2;
const next = { cricket: 5, bell: 14, cuckoo: 25 };
const between = (a, b) => a + Math.random() * (b - a);

export function startAudio(context) {
  if (ctx) return ctx.resume();
  ctx = context || new AudioContext();
  master = ctx.createGain(); master.gain.value = muted ? 0 : VOLUME;
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -16; limit.ratio.value = 5;
  master.connect(limit).connect(ctx.destination);

  const sr = ctx.sampleRate;
  noiseBuf = ctx.createBuffer(1, sr * 4, sr);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // měkký prostor pro přírodu a cinknutí
  const ir = ctx.createBuffer(2, sr * 2.2, sr);
  for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < q.length; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.3; q[i] = lp * (1 - i / q.length) ** 3; } }
  room = ctx.createConvolver(); room.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.5; room.connect(wet).connect(master);
  air = ctx.createGain(); air.connect(master); air.connect(room);

  const loop = (type, freq, q, offset, sided) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    const p = sided && ctx.createStereoPanner();
    s.connect(f).connect(g); (p ? g.connect(p) : g).connect(master); s.start(0, offset);
    return { f: f.frequency, g: g.gain, pan: p?.pan };
  };
  loops = { wind: loop('lowpass', 260, 0.2, 0), leaves: loop('bandpass', 1500, 0.35, 1.3), tyre: loop('lowpass', 240, 0.3, 2.6), train: loop('lowpass', 190, 0.5, 3.1, true) };
}
export function suspendAudio(off) { if (ctx) off ? ctx.suspend() : ctx.resume(); }
export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.08);
  return muted;
}

/** Jeden měkký tón. bend = kam se výška posune. */
function tone(f, bend, dur, vol, { delay = 0, attack = 0.02, out = master, type = 'sine' } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(bend, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.03);
}
function thump(vol, freq, dur, delay = 0, out = master) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + dur + 0.03);
}
/** Náhodné místo v okolí: směr a vzdálenost (tišší a tlumenější). */
function place(level) {
  const p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), g = ctx.createGain(), far = Math.random();
  p.pan.value = between(-0.8, 0.8); f.type = 'lowpass'; f.frequency.value = 6500 - far * 3500; g.gain.value = level * (1 - far * 0.65);
  f.connect(g).connect(p).connect(air); setTimeout(() => p.disconnect(), 12000);
  return f;
}

const songs = {
  kos(out) { // pár flétnových tónů
    const base = between(1500, 2000), scale = [1, 1.125, 1.25, 1.5, 1.335]; let t = 0;
    for (let i = 0, n = 3 + Math.floor(Math.random() * 4); i < n; i++) { const f = base * scale[Math.floor(Math.random() * 5)], l = between(0.13, 0.3); tone(f, f * between(0.92, 1.1), l, 1, { delay: t, attack: 0.04, out }); t += l + between(0.02, 0.09); }
  },
  sykora(out) { // dva střídavé tóny
    const f = between(3000, 3500);
    for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++) { tone(f, f * 0.98, 0.11, 0.55, { delay: i * 0.3, out }); tone(f * 0.78, f * 0.77, 0.12, 0.5, { delay: i * 0.3 + 0.14, out }); }
  },
  penkava(out) { // klesající trylek
    const f = between(3300, 3900);
    for (let i = 0; i < 9; i++) tone(f * (1 - i * 0.045), f * (0.93 - i * 0.045), 0.07, 0.45, { delay: i * 0.095, out });
  },
};
const nature = {
  cricket() {
    const out = place(0.013), f = between(3900, 4400);
    for (let c = 0, n = 5 + Math.floor(Math.random() * 6); c < n; c++) for (let i = 0; i < 3; i++) tone(f, f, 0.035, 1, { delay: c * 0.42 + i * 0.045, attack: 0.012, out });
  },
  cuckoo() { const out = place(0.045); for (let i = 0; i < 3; i++) { tone(700, 690, 0.22, 1, { delay: i * 1.25, attack: 0.05, out }); tone(565, 555, 0.34, 0.9, { delay: i * 1.25 + 0.36, attack: 0.06, out }); } },
  bell(near) { for (let k = 0; k < 3; k++) [[1, 1], [2.0, 0.45], [2.4, 0.3], [3.0, 0.16]].forEach(([m, v]) => tone(262 * m, 261 * m, 3.2 / Math.sqrt(m), 0.05 * v * near, { delay: k * 1.9, attack: 0.015, out: air })); },
};

/** s: { speed, wheel, grounded, gliding, forest 0–1, town 0–1 (blízkost) } */
export function ambience(s, dt) {
  if (!ctx) return;
  const t = ctx.currentTime, set = (p, v, k = 0.4) => p.setTargetAtTime(v, t, k), gust = 0.75 + 0.25 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1);
  set(loops.wind.g, 0.035 * gust + Math.min(s.speed, 25) * 0.0016 + (s.gliding ? 0.05 : 0)); set(loops.wind.f, 240 + s.speed * 9);
  set(loops.leaves.g, (0.004 + 0.016 * s.forest) * gust * (1 - s.town * 0.6), 0.9);
  // elektrická jednokolka: jen pneumatika po cestě, ve vzduchu ticho
  const roll = s.wheel && s.grounded ? Math.min(1, s.speed / 20) : 0;
  set(loops.tyre.g, roll * 0.055, 0.12); set(loops.tyre.f, 170 + roll * 190, 0.2);

  const due = (k, a, b) => { if ((next[k] -= dt) > 0) return false; next[k] = between(a, b); return true; };
  if (due('cricket', 7, 16) && s.forest < 0.5 && s.town < 0.8) nature.cricket();
  if (due('cuckoo', 50, 110) && s.town < 0.5) nature.cuckoo();
  if (due('bell', 70, 120) && s.town > 0.05) nature.bell(0.3 + 0.7 * s.town);
}

/**
 * Houkačky: tóny [začátek, délka, výška, síla]. rich je kolik mají vyšších harmonických, bright jak jasně znějí zblízka.
 */
const HORNS = {
  motoracek: { rich: 0.4, bright: 2100, notes: [[0, 0.3, 311, 1], [0, 0.3, 370, 0.85], [0.52, 1.9, 311, 1], [0.52, 1.9, 370, 0.85]] },
  lokomotiva: { level: 0.72, rich: 0.7, bright: 1700, notes: [[0, 2.7, 185, 1], [0.03, 2.67, 233, 0.8], [0.06, 2.64, 277, 0.7], [0, 2.7, 92.5, 0.45]] },
  trubka: { rich: 0.35, bright: 2500, notes: [[0, 0.24, 392, 1], [0, 0.24, 494, 0.55], [0.42, 1.25, 392, 1], [0.42, 1.25, 494, 0.55]] },
};
/** Držený tón houkačky: rychle se rozezní, drží a měkce dozní. Dva mírně rozladěné hlasy mu dají tělo. */
function blow(f, delay, dur, vol, rich, out, bend) {
  const t = ctx.currentTime + delay, end = t + dur, g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.07); g.gain.setValueAtTime(vol, end); g.gain.setTargetAtTime(0, end, 0.11);
  g.connect(out);
  return [['triangle', 1 - rich * 0.5, -4], ['sawtooth', rich * 0.6, 5]].map(([type, level, detune]) => {
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type; o.detune.value = detune + bend; v.gain.value = level;
    o.frequency.setValueAtTime(f * 0.965, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12); // náběh tlaku vzduchu
    o.frequency.setValueAtTime(f, end); o.frequency.exponentialRampToValueAtTime(f * 0.975, end + 0.4);
    o.connect(v).connect(g); o.start(t); o.stop(end + 0.7);
    return { param: o.detune, detune };
  });
}
const sounding = new Set(); // houkačky, které právě znějí
let bent = 0;
/** Síla a jasnost houkačky. Zdálky je tlumená, ale slyšet, a teprve na konci dosahu se ztratí úplně. */
const hornAt = (h, near) => [(h.level ?? 1) * (0.03 + 0.17 * near * near) * Math.min(1, near * 6), 500 + h.bright * near];
/** Znějící houkačky jedou s vlakem. bend je posun tónu v centech: k posluchači výš, od něj níž. */
export function tuneHorns(pan, near, bend) {
  bent = bend;
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const s of sounding) {
    const [level, freq] = hornAt(s.h, near);
    s.g.setTargetAtTime(level, t, 0.06); s.f.setTargetAtTime(freq, t, 0.06); s.pan.setTargetAtTime(pan, t, 0.06);
    for (const { param, detune } of s.voices) param.setTargetAtTime(detune + bend, t, 0.06);
  }
}
const HUMS = { diesel: [0.16, 190, 0.34, 0.3], electric: [0.09, 420, 0.17, 0.08], heavy: [0.2, 130, 0.46, 0.3] }; // hlasitost hučení, jeho výška, síla klapání, kolik hučí vstoje
/** Jedoucí vlak: hučení a klapání kol na spojích kolejí. near 0–1 je blízkost, run ujeté metry. */
let joint = 0;
export function trainSound(pan, near, speed, run, hum = 'diesel') {
  if (!ctx) return;
  const [level, pitch, clack, idle] = HUMS[hum], now = ctx.currentTime;
  loops.train.pan.setTargetAtTime(pan, now, 0.08); // rozdělení do stran ubere uprostřed třetinu síly, 1.4 ji vrátí
  loops.train.g.setTargetAtTime(1.4 * level * near * near * Math.min(1, idle + speed / 9), now, 0.12); loops.train.f.setTargetAtTime(pitch * (0.7 + speed / 40), now, 0.4);
  const k = Math.floor(run / 12.5);
  if (k === joint) return;
  joint = k;
  if (near < 0.15 || speed < 1) return;
  const out = from(pan, clack * near * near, 700 + 2200 * near), gap = 1.9 / speed;
  for (const d of [0, gap, gap * 4.2, gap * 5.2]) thump(0.5, 520, 0.07, d, out);
}

/** Zvuk ze známého směru: pan −1 vlevo až 1 vpravo. */
function from(pan, level, freq) {
  const p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  p.pan.value = pan; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = level;
  f.connect(g).connect(p).connect(air); setTimeout(() => p.disconnect(), 8000);
  return f;
}

export const sfx = {
  /** Houkačka vlaku, kind je klíč z HORNS. Dokud zní, posouvá ji tuneHorns. */
  horn(kind, pan, near) {
    if (!ctx || near <= 0) return;
    const h = HORNS[kind], f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), [level, freq] = hornAt(h, near);
    f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = level; p.pan.value = pan;
    f.connect(g).connect(p).connect(air);
    const horn = { h, f: f.frequency, g: g.gain, pan: p.pan, voices: h.notes.flatMap(([delay, l, tune, v]) => blow(tune, delay, l, v, h.rich, f, bent)) };
    sounding.add(horn); setTimeout(() => { sounding.delete(horn); p.disconnect(); }, 6000);
  },
  /** Zpěv konkrétního ptáka na stromě: kos, sykora nebo penkava. */
  song(kind, pan, near) { if (ctx && near > 0) songs[kind](from(pan, 0.055 * near, 2500 + 5000 * near)); },
  /** Datel: jedenáct úderů po 55 ms, hlava v songbirds.js buší stejně. */
  drum(pan, near) { if (!ctx || near <= 0) return; const out = from(pan, 0.26 * near, 6000); for (let i = 0; i < 11; i++) thump(0.8 - i * 0.05, 1100, 0.04, i * 0.055, out); },
  /** Čáp klape zobákem, zrychluje a slábne. */
  clatter(pan, near) { if (!ctx || near <= 0) return; const out = from(pan, 0.3 * near, 5000); for (let i = 0, t = 0; i < 30; i++, t += 0.115 - i * 0.0014) { thump(0.5 * Math.sin((i + 3) / 34 * Math.PI), 2300, 0.035, t, out); tone(900, 760, 0.03, 0.05, { delay: t, attack: 0.004, out }); } },
  /** Poštolka: rychlé „ki-ki-ki“. */
  kestrel(pan, near) { if (!ctx || near <= 0) return; const out = from(pan, 0.035 * near, 6500), f = between(2700, 3000); for (let i = 0; i < 7; i++) tone(f * 0.88, f, 0.1, 0.8, { delay: i * 0.16, attack: 0.02, out }); },
  /** Volání káněte: táhlé klesající „hiééé“, občas dvakrát. */
  mew(pan, near) {
    if (!ctx || near <= 0) return;
    const out = from(pan, 0.05 * near, 3200 + 2500 * near), f = between(2250, 2500);
    for (let i = 0, n = Math.random() < 0.4 ? 2 : 1; i < n; i++) {
      tone(f * 0.86, f, 0.13, 0.5, { delay: i * 1.5, attack: 0.05, out });
      tone(f, f * 0.62, 0.85, 1, { delay: i * 1.5 + 0.09, attack: 0.06, out }); tone(f * 2, f * 1.24, 0.6, 0.18, { delay: i * 1.5 + 0.09, attack: 0.06, out });
    }
  },
  /** Křídla při vzletu: volavka pár těžkých záběrů, kachny rychlé pleskání. */
  wings(pan, near, big) {
    if (!ctx || near <= 0) return;
    const out = from(pan, near, 2600);
    for (let i = 0, n = big ? 7 : 16; i < n; i++) thump((big ? 0.2 : 0.1) * (1 - i / n), big ? 520 : 1300, big ? 0.24 : 0.07, i * (big ? 0.46 : 0.1) + Math.random() * 0.02, out);
  },
  step(strength) {
    thump(0.055 * strength, 300, 0.13);
    tone(145, 202, 0.13, 0.004 * strength, { delay: 0.028, attack: 0.008 });
  },
  /** Zašustění listí, jehličí je tlumenější a kratší. */
  rustle(leaf, needle, strength) {
    if (!ctx || leaf + needle < 0.1) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const dry = leaf / (leaf + needle), vol = (0.012 + 0.03 * strength) * (leaf + needle * 0.55), dur = between(0.14, 0.22) + 0.12 * dry + 0.15 * strength;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = (1700 + 1500 * dry) * between(0.85, 1.15); f.Q.value = 0.6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.linearRampToValueAtTime(vol * 0.35, t + dur * 0.4); g.gain.linearRampToValueAtTime(vol * 0.6, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3); s.stop(t + dur + 0.03);
  },
  jump(combo, power) { tone(125 + combo * 8, 200 + power * 5 + combo * 14, 0.2, 0.085, { attack: 0.03 }); thump(0.07, 420, 0.13); },
  // série stoupá po pentatonice, takže zní jako melodie
  perfect(combo) { const f = 523.25 * [1, 1.125, 1.25, 1.5, 1.6667][Math.min(4, combo - 1)]; tone(f, f, 0.7, 0.05, { out: air }); tone(f * 2, f * 2, 0.4, 0.012, { out: air }); },
  springLand(force) {
    // Měkký kontakt patky se zemí a krátká rezonance kovového oblouku.
    const strength = Math.min(1, force / 22);
    const pitch = between(0.96, 1.04);
    thump(0.04 + 0.26 * strength, 255 + 145 * strength, 0.19);
    tone(116 * pitch, 59 * pitch, 0.17, 0.041 * strength, { attack: 0.008 });
    tone(376 * pitch, 320 * pitch, 0.21, 0.013 * strength, { delay: 0.018, attack: 0.006 });
    tone(877 * pitch, 818 * pitch, 0.12, 0.005 * strength, { delay: 0.021, attack: 0.004 });
  },
  wheelLand(force) {
    // Kulaté žuchnutí pneumatiky, po něm tichý zdvih tlumiče a lehké ťuknutí krytu.
    const strength = Math.min(1, force / 20), pitch = between(0.95, 1.05);
    thump(0.04 + 0.24 * strength, 170 + 110 * strength, 0.2);
    tone(98 * pitch, 50 * pitch, 0.2, 0.008 + 0.058 * strength, { attack: 0.01 });
    thump(0.05 * strength, 620, 0.16, 0.07);
    tone(150 * pitch, 205 * pitch, 0.15, 0.022 * strength, { delay: 0.08, attack: 0.04 });
    tone(430 * pitch, 390 * pitch, 0.06, 0.008 * strength, { delay: 0.03, attack: 0.006 });
  },
  smash() { thump(0.4, 700, 0.35); [0.05, 0.13, 0.22].forEach((d) => thump(0.14, 950, 0.09, d)); },
  /** Skok do vody vždy třikrát zabublá, bez šumu a bez rány. Z větší výšky hlasitěji. */
  splash(force) {
    const vol = 0.012 + 0.01 * Math.min(1, force / 22);
    [0.02, 0.14, 0.3].forEach((d, i) => tone(300 + i * 90, 620 + i * 120, 0.09, vol, { delay: d, attack: 0.01 }));
  },
  pickup() { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, f, 0.7, 0.045, { delay: i * 0.09, out: air })); },
  done() { [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, f, 1.5, 0.05, { delay: i * 0.17, attack: 0.03, out: air })); },
};

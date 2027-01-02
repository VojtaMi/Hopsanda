import * as THREE from 'three';
import { clamp, damp, angleDiff } from './utils.js';
import { installFog, createSky, bakeSky, SUN_DIR, FOG_DENSITY } from './sky.js';
import { createTerrain, heightAt, pathPoints, forestAt, TOWN } from './terrain.js';
import { createVegetation } from './vegetation.js';
import { createBuildings } from './buildings.js';
import { createTrails } from './trails.js';
import { createRuin } from './ruin.js';
import { createScree } from './scree.js';
import { createBunkers } from './bunkers.js';
import { createCrags } from './crags.js';
import { createTheatre } from './theatre.js';
import { createTowers } from './towers.js';
import { createLizards } from './lizard.js';
import { createPond } from './pond.js';
import { createFountainWater } from './fountain.js';
import { waterAt } from './water.js';
import { createBrook } from './brook.js';
import { createAnimals } from './animals.js';
import { createBirds } from './birds.js';
import { createPeople } from './people.js';
import { createTrain } from './train.js';
import { earshot } from './earshot.js';
import { BOARD, timetable } from './station.js';
import { createWindmill } from './windmill.js';
import { createFields } from './fields.js';
import { Player } from './player.js';
import { Boom } from './boom.js';
import { Litter } from './litter.js';
import { Eyes } from './eyes.js';
import { FreeCam, formatView, heading, parseView, viewOf } from './freecam.js';
import { Hud } from './hud.js';
import { uPixel } from './lod.js';
import { MIN_SCALE, Quality, SAVER_SCALE, TOUCH_SCALE } from './quality.js';
import { Missions } from './missions.js';
import { distantTwins, lighten } from './simplify.js';
import { TOUCH, Touch } from './touch.js';
import { Diagnostics } from './diagnostics.js';
import { startAudio, suspendAudio, toggleMute, isMuted, ambience, sfx, trainSound, tuneHorns } from './audio.js';

const $ = (s) => document.querySelector(s);
/** Ukáže, co se právě připravuje, a nechá prohlížeč překreslit. Karta na pozadí nekreslí, proto časovač. */
async function stage(text, done) {
  performance.mark(text);
  const bar = $('#loading i');
  // Výpočet mezitím zdržel stránku a prohlížeč by posun začal ze staré polohy, proužek by skočil zpátky. Proto se předchozí posun nejdřív dokončí.
  for (const move of bar.getAnimations()) move.finish();
  $('#loading span').textContent = text; bar.style.transform = `scaleX(${done})`;
  await new Promise((resolve) => { const t = setTimeout(resolve, 60); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); resolve(); })); });
}
document.body.classList.toggle('touch', TOUCH);
const diagnostics = new URLSearchParams(location.search).has('diagnostika') ? new Diagnostics($('#diagnostics')) : null;
installFog();
function adapterName(gl) {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'Neznámá grafika';
}

// MSAA lze zvolit jen při vytvoření kontextu. Na Intel HD/UHD stojí víc než stíny.
function createRenderer() {
  const options = { antialias: true, powerPreference: 'high-performance' };
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', options);
  if (!context) return new THREE.WebGLRenderer(options);
  if (/Intel.*\bU?HD Graphics/i.test(adapterName(context))) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return new THREE.WebGLRenderer({ ...options, antialias: false });
  }
  return new THREE.WebGLRenderer({ ...options, canvas, context });
}
const renderer = createRenderer();
const adapter = adapterName(renderer.getContext());
const integrated = /Intel.*\bU?HD Graphics/i.test(adapter);
const shadowSize = integrated || TOUCH ? 1024 : 2048;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;
canvas.addEventListener('webglcontextlost', () => { $('#lost').hidden = false; suspendAudio(true); });
$('#lost button').addEventListener('click', () => location.reload());

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 5000), uTime = { value: 0 };
scene.fog = new THREE.FogExp2(new THREE.Color(0.42, 0.33, 0.42), FOG_DENSITY);
const sky = createSky(uTime);
{ // odlesky z oblohy
  const s = new THREE.Scene(); s.add(sky);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0.02).texture; scene.environmentIntensity = 0.55; pm.dispose();
}
scene.add(sky);
if (TOUCH) bakeSky(renderer, sky);
const sun = new THREE.DirectionalLight(0xffb16a, 5.2);
sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12;
Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 420 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0xb6bfe5, 0x967559, 1.8));

await stage('Barvím louky a cesty…', 0.2);
const terrain = createTerrain(scene, TOUCH ? 90 : 150), { dataTex } = terrain;
await stage('Sázím lesy…', 0.35);
const veg = createVegetation(scene, dataTex, uTime);
await stage('Stavím město a hrad…', 0.6);
const world = new THREE.Group(); scene.add(world); // pevné stavby
const buildings = createBuildings(world, scene), { barricades } = buildings;
createTrails(scene, veg);
createRuin(world);
const scree = createScree(scene, uTime), crags = createCrags(scene), theatre = createTheatre(scene), towers = createTowers(scene), bunkers = createBunkers(scene, uTime, terrain.mat);
const lizards = createLizards(scene);
const pond = createPond(scene, uTime), fountain = createFountainWater(scene, uTime);
createBrook(scene, uTime);
const windmill = createWindmill(scene);
await stage('Osévám pole…', 0.75);
const fields = createFields(scene, uTime);
/** Odkud je pták slyšet: strana podle pohledu a síla podle vzdálenosti. */
const heard = (at, reach) => { const { pos, yaw } = viewer(), dx = at.x - pos.x, dz = at.z - pos.z, d = Math.hypot(dx, dz, at.y - pos.y); return [clamp((dz * Math.sin(yaw) - dx * Math.cos(yaw)) / Math.max(d, 4), -0.85, 0.85), clamp(1 - d / reach)]; };
const calls = {
  cry(at) { if (playing) sfx.mew(...heard(at, 260)); },
  wings(at, big) { if (playing) sfx.wings(...heard(at, 60), big); },
  splash(at) { puff(at, 7, 1.1, 1); },
  song(kind, at) { if (playing) sfx.song(kind, ...heard(at, 75)); },
  drum(at) { if (playing) sfx.drum(...heard(at, 85)); },
  clatter(at) { if (playing) sfx.clatter(...heard(at, 110)); },
  kestrel(at) { if (playing) sfx.kestrel(...heard(at, 120)); },
};

/** Hučení a houkání vlaku: za kopcem a v lese zanikne. Výhled se zjišťuje čtyřikrát za sekundu a mezi tím se plynule dorovná. */
const din = { open: 0, want: 0, wait: 0 };
const train = createTrain(scene, { horn(kind, at) { if (!playing) return; din.open = din.want = earshot(viewer().pos, at); const [pan, near] = heard(at, 650); sfx.horn(kind, pan, near * din.open); } });

// --- prach a třísky ---
const DUST = 220, dust = { p: new Float32Array(DUST * 3).fill(-999), v: new Float32Array(DUST * 3), life: new Float32Array(DUST), wet: new Float32Array(DUST), i: 0 };
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dustGeo.setAttribute('life', new THREE.BufferAttribute(dust.life, 1)); dustGeo.setAttribute('wet', new THREE.BufferAttribute(dust.wet, 1));
const dustMesh = new THREE.Points(dustGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
  vertexShader: 'attribute float life, wet; varying float l, w; void main(){ l=life; w=wet; vec4 m=modelViewMatrix*vec4(position,1.0); gl_PointSize=mix((1.6-life)*420.0, 110.0, wet)/max(1.0,-m.z); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying float l, w; void main(){ float d=length(gl_PointCoord-0.5); if(l<=0.0||d>0.5) discard; gl_FragColor=mix(vec4(0.78,0.58,0.42,(0.5-d)*0.75*l), vec4(0.86,0.94,0.97,min(1.0,(0.5-d)*4.0)*min(1.0,l*2.0)), w); }' }));
dustMesh.frustumCulled = false; scene.add(dustMesh);
/** wet 1 místo prachu rozstříkne kapky, které padají zpátky. */
function puff(p, n, spread, wet = 0) {
  for (let k = 0; k < n; k++) {
    const i = dust.i = (dust.i + 1) % DUST, a = Math.random() * 6.28, s = spread * (0.3 + Math.random());
    dust.p.set([p.x, p.y + 0.12, p.z], i * 3); dust.v.set([Math.cos(a) * s, (0.4 + Math.random() * spread * 0.4) * (1 + wet * 1.5), Math.sin(a) * s], i * 3); dust.life[i] = 1; dust.wet[i] = wet;
  }
}

const litter = new Litter(scene);
/** Zašustí a zvedne listí nebo jehličí, na louce při dopadu pár stébel. Vrací, jak moc je země pokrytá. */
function scuff(n, strength, options) {
  const g = litter.ground(player.pos);
  litter.kick(player.pos, player.vel, n, options); sfx.rustle(g.leaf, g.needle, strength);
  return g.leaf + g.needle;
}
let rustle = 0;

const hud = new Hud();
let shake = 0;
const pieces = [], pieceGeo = new THREE.BoxGeometry(0.2, 0.2, 1.1), pieceMat = new THREE.MeshStandardMaterial({ color: 0x8a6340, roughness: 0.9 });
function smash(b) {
  if (b.solid.off) return;
  b.solid.off = true; b.mesh.visible = false; shake = 0.5; sfx.smash(); hud.toast('Proraženo', '', 1.2);
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(pieceGeo, pieceMat); m.castShadow = true;
    m.position.set(b.x + (Math.random() - 0.5) * 4, b.mesh.position.y + 0.5 + Math.random() * 1.4, b.z + (Math.random() - 0.5) * 2);
    scene.add(m); pieces.push({ m, v: new THREE.Vector3(player.vel.x * 0.7 + (Math.random() - 0.5) * 9, 4 + Math.random() * 7, player.vel.z * 0.7 + (Math.random() - 0.5) * 9), t: 3 });
  }
  puff(b.mesh.position, 26, 4);
}
const player = new Player(scene, {
  step(strength) { sfx.step(strength); scuff(Math.round(player.speed * 0.9), clamp(player.speed / 16)); },
  jump(perfect, combo, power) { sfx.jump(combo, power); puff(player.pos, perfect ? 14 : 6, perfect ? 3 : 1.6); if (perfect) { sfx.perfect(combo); hud.combo(combo); } },
  land(force, dive) {
    if (force > 3) {
      // pod hladinou je slyšet jen šplouchnutí, náraz na dno ne
      const wet = waterAt(player.pos.x, player.pos.z, player.pos.y);
      if (wet) { /* ticho */ }
      else if (player.id === 'kobylka') sfx.springLand(force);
      else sfx.wheelLand(force);
      const cover = scuff(Math.min(42, force * 2.4), clamp(force / 20), { ring: 1.2 + force * 0.14, blades: true });
      if (!wet) puff(player.pos, Math.min(24, force) * (1 - cover * 0.7), 0.6 + force * 0.08);
    }
    if (dive && force > 16) { shake = 0.35; if (!player.wet) puff(player.pos, 30, 5); for (const b of barricades) if (Math.hypot(b.x - player.pos.x, b.z - player.pos.z) < 6) smash(b); }
  },
  splash(force, at) { const big = force > 7; puff(at, big ? 34 : 14, big ? 4 : 2, 1); if (force > 0) sfx.splash(force); },
  smash(solid) { smash(barricades.find((b) => b.solid === solid)); },
}, { pace: TOUCH ? 0.75 : 1 });
if (TOUCH) for (const id of ['vcela', 'kobylka']) { player.setCharacter(id); lighten(player.model.root, 0.011, (m) => !m.frustumCulled || m.material.transparent); }
const updateTwins = distantTwins(world, TOUCH ? {} : { cell: 0.35, swap: 300 }); // na velké obrazovce by hrubší nebo bližší výměna byla vidět
const missions = new Missions(scene, hud);

// --- ovládání ---
/** Kamera za zády: odstup, o kolik couvne na 1 m/s a o kolik stupňů se při rychlosti rozšíří záběr. Na malém displeji zůstává blíž. */
const CHASE = TOUCH ? { dist: 4, back: 0.02, widen: 7 } : { dist: 4.35, back: 0.07, widen: 17 };
const keys = new Set(); let mouseJump = false, playing = false, paused = false;
const cam = { yaw: -Math.PI / 2 + 0.11, pitch: 0.14, dist: CHASE.dist, idle: 9, target: player.pos.clone(), eyes: false }, boom = new Boom(), eyes = new Eyes(), free = new FreeCam();
/** Kdo se právě dívá: volná kamera, nebo postava s kamerou za zády. */
const viewer = () => free.on ? free : { pos: player.pos, yaw: cam.yaw };
const head = new THREE.Vector3(), soon = new THREE.Vector3();
/** Pohled z očí postavy a zpět za záda. */
function toggleEyes() { cam.eyes = !cam.eyes; eyes.id = null; cam.pitch = cam.eyes ? 0 : 0.14; boom.arm.v = 0.3; boom.arm.vel = 0; }
/** Volná kamera se odpojí od postavy a zase se k ní vrátí. */
function toggleFree(view = viewOf(camera)) {
  releaseKeys();
  if (free.on) { free.on = false; hud.toast('Zpět u postavy', '', 1.2); return; }
  free.start(view);
  hud.toast('Volná kamera', 'Enter sem přenese postavu, F se k ní vrátí', 4);
}
/** Přenese postavu na zem pod volnou kamerou. */
function landHere() {
  const { pos, yaw } = free;
  toggleFree();
  player.pos.set(pos.x, pos.y, pos.z); player.settle(); player.yaw = cam.yaw = yaw;
  cam.target.copy(player.pos);
}
/** Zkopíruje adresu, která otevře hru se stejným pohledem. */
async function copyView() {
  const url = new URL(location.href); url.searchParams.delete('pohled');
  const link = url.href.replace(/#.*$/, '') + (url.search ? '&' : '?') + 'pohled=' + formatView(viewOf(camera));
  try { await navigator.clipboard.writeText(link); hud.toast('Odkaz na pohled zkopírován', '', 2); }
  catch { hud.toast('Odkaz nejde zkopírovat', link, 12); }
}
function choose(id) { player.setCharacter(id); hud.character(id); }
/** Výměna postavy přímo ve hře. */
function swap(id) { if (id === player.id) return; choose(id); puff(player.pos, 20, 2.4); }
function lock() { if (TOUCH) return; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* bez zámku myši jde kamera ovládat tažením */ } }
function play() { playing = true; paused = false; document.body.classList.add('playing'); $('#menu').hidden = true; startAudio(); lock(); checkTurn(); }
/** Telefon: celá obrazovka na šířku. iPhone to neumí, tam hráče vyzve #turn. */
async function fillScreen() {
  if (document.fullscreenElement) return;
  const root = document.documentElement, note = (text) => { if (diagnostics) diagnostics.screen = text; };
  if (!root.requestFullscreen) { note('prohlížeč ji neumí'); return; }
  try {
    await root.requestFullscreen({ navigationUI: 'hide' });
    if (!screen.orientation?.lock) { note('ano, otočit obraz ale prohlížeč neumí'); return; }
    await screen.orientation.lock('landscape'); note('ano, na šířku');
  } catch (e) { note(`nepovolena (${e.name}: ${e.message})`); } // hra běží i v okně
}
const upright = matchMedia('(orientation: portrait) and (max-width: 600px)');
let turned = false;
/** Na výšku se na telefonu hrát nedá, hra počká na otočení. */
function checkTurn() {
  const now = TOUCH && playing && upright.matches;
  document.body.classList.toggle('upright', now);
  if (now === turned) return;
  turned = now; releaseKeys(); suspendAudio(turned || paused || !playing); resetStats();
}
upright.addEventListener('change', checkTurn);
if (diagnostics) diagnostics.read = () => [
  `Hra: ${!playing ? 'menu' : turned ? 'čeká na otočení' : paused ? 'pozastavená' : 'běží'}, dotyk: ${TOUCH ? 'ano' : 'ne'}`,
  `Grafika: ${$('#lost').hidden ? 'v pořádku' : 'spadla'}, ${adapter}`,
];
/** Zpět do hlavního menu. Postup zůstává, hra čeká na pokračování. */
function openMenu() {
  if (!playing) return;
  playing = false;
  releaseKeys(); player.settle(); shake = 0;
  document.body.classList.remove('playing');
  $('#bigmap').hidden = true; $('#menu').hidden = false; $('#play').textContent = 'Pokračovat';
  suspendAudio(true);
  if (document.pointerLockElement) document.exitPointerLock();
  checkTurn(); showOptions();
}
/** Velká mapa uvolní myš, aby na ni šlo kliknout. Hra běží dál. */
function toggleMap(open) {
  $('#bigmap').hidden = !open;
  touch?.reset(); player.setJump(false);
  if (!open) lock();
  else if (document.pointerLockElement) document.exitPointerLock();
}
function teleport(x, z) {
  if (free.on) { free.start({ ...free, x, y: heightAt(x, z) + Math.max(2, free.pos.y - heightAt(free.pos.x, free.pos.z)), z }); toggleMap(false); return; }
  player.respawn(x, z);
  cam.target.copy(player.pos);
  toggleMap(false);
}
/** Vrátí postavu na nejbližší cestu. */
function toPath() {
  let best = null, bd = 1e9;
  for (const pts of pathPoints) for (const p of pts) { const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d < bd) { bd = d; best = p; } }
  player.respawn(best.x, best.z);
}
function releaseKeys() {
  keys.clear(); mouseJump = false; touch?.reset();
  player.held = false; player.charge = 0; player.sinceRelease = 9;
}
// Se zamknutou myší si první Esc nechá prohlížeč a jen zruší zámek, keydown nepřijde.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) { if (!playing || !$('#bigmap').hidden) document.exitPointerLock(); }
  else if (document.hasFocus() && $('#bigmap').hidden) openMenu();
});
document.querySelectorAll('#cards [data-char]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.char)));
$('#play').addEventListener('click', play);
addEventListener('keydown', (e) => {
  if (!playing) { if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') play(); return; }
  if (e.code === 'Escape') { if ($('#bigmap').hidden) openMenu(); else toggleMap(false); return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'KeyF' && !TOUCH) toggleFree();
  if (e.code === 'KeyK') copyView();
  if (free.on) {
    if (e.code === 'Enter' && $('#bigmap').hidden) landHere();
    if (e.code === 'KeyX') hud.toast(free.dive() ? 'Let i pod terénem' : 'Let jen nad terénem', '', 1.5);
  } else playerKey(e);
  if (e.code === 'KeyP') showStats(stats.hidden);
  if (e.code === 'KeyG') toggleGraphics();
  if (e.code === 'KeyH') $('#hints').classList.toggle('expanded');
  if (e.code === 'KeyM') toggleMap($('#bigmap').hidden);
  if (e.code === 'KeyN') hud.toast(toggleMute() ? 'Zvuk vypnutý' : 'Zvuk zapnutý', '', 1.2);
});
/** Klávesy, které ovládají postavu. S volnou kamerou neplatí. */
function playerKey(e) {
  if (e.code === 'Space') player.setJump(true, e.timeStamp / 1000);
  const id = { Digit1: 'kobylka', Digit2: 'vcela' }[e.code];
  if (id) swap(id);
  if (e.code === 'KeyV') toggleEyes();
  if (e.code === 'KeyR') toPath();
}
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space' && !mouseJump) player.setJump(false, e.timeStamp / 1000);
});
addEventListener('blur', releaseKeys);
canvas.addEventListener('mousedown', (e) => {
  if (!playing) return;
  if (document.pointerLockElement !== canvas) { startAudio(); lock(); } // po otevření z odkazu smí zvuk začít až po kliknutí
  else if (e.button === 0 && !free.on) {
    mouseJump = true;
    player.setJump(true, e.timeStamp / 1000);
  }
});
$('#bigmap canvas').addEventListener('click', (e) => {
  const { x, z } = hud.mapPoint(e);
  teleport(x, z);
});
addEventListener('mouseup', (e) => {
  if (!mouseJump || e.button !== 0) return;
  mouseJump = false;
  if (!keys.has('Space')) player.setJump(false, e.timeStamp / 1000);
});
addEventListener('mousemove', (e) => {
  if (!playing || !$('#bigmap').hidden || (document.pointerLockElement !== canvas && !e.buttons)) return;
  turnCamera(e.movementX * 0.0024, e.movementY * 0.002);
});
addEventListener('wheel', (e) => {
  if (!playing || !free.on || !e.deltaY || !$('#bigmap').hidden) return;
  free.wheel(e.deltaY); hud.toast('Rychlost ' + (free.pace < 10 ? free.pace.toFixed(1).replace('.', ',') : Math.round(free.pace)) + ' m/s', '', 1);
}, { passive: true });
function turnCamera(yaw, pitch) { if (free.on) { free.turn(yaw, pitch); return; } cam.yaw -= yaw; cam.pitch = clamp(cam.pitch + pitch, cam.eyes ? -1.3 : -0.5, cam.eyes ? 1.3 : 1.2); cam.idle = 0; }

// --- dotyk ---
const touch = TOUCH ? new Touch($('#touch'), {
  look: (dx, dy) => turnCamera(dx * 0.0056, dy * 0.0042),
  jump: (held, time) => player.setJump(held, time),
  press: (act) => ({ menu: openMenu, map: () => toggleMap(true), swap: () => swap(player.id === 'vcela' ? 'kobylka' : 'vcela'), eyes: toggleEyes })[act](),
}) : null;
if (TOUCH) {
  $('#bigmap p').textContent = 'Ťukni na místo, kam se chceš přenést';
  $('#menu').addEventListener('click', fillScreen); // celou obrazovku prohlížeč dovolí až po ťuknutí
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari: přiblížení dvěma prsty
}
$('#closemap').addEventListener('click', () => toggleMap(false));
/** Nastavení pod ozubeným kolem v menu na telefonu, kde nejsou klávesy G, N a P. */
function showOptions() {
  const on = { graphics: !!normal, sound: !isMuted(), fps: !stats.hidden };
  for (const id in on) $(`[data-option="${id}"]`).setAttribute('aria-checked', on[id]);
}
function toggleOptions(open) { $('#options').hidden = !open; $('#gear').setAttribute('aria-expanded', open); }
$('#gear').addEventListener('click', () => { showOptions(); toggleOptions($('#options').hidden); });
$('#menu').addEventListener('click', (e) => { if (!e.target.closest('#gear, #options')) toggleOptions(false); });
$('#options').addEventListener('click', (e) => {
  const option = e.target.dataset.option;
  if (option === 'graphics') { manualGraphics = true; setSaver(!normal); }
  if (option === 'sound') toggleMute();
  if (option === 'fps') showStats(stats.hidden);
  showOptions();
});
document.addEventListener('visibilitychange', () => { paused = document.hidden; suspendAudio(paused || turned || !playing); resetStats(); });

const look = new THREE.Vector3(), want = new THREE.Vector3();
function updateCamera(dt, t) {
  if (!playing) { // představení postavy v menu
    player.model.root.visible = true;
    const a = player.yaw + Math.PI - 0.48 + Math.sin(t * 0.15) * 0.095;
    look.copy(player.pos); look.y += 1.52;
    camera.position.set(look.x + Math.sin(a) * 4.2, look.y + 0.68, look.z + Math.cos(a) * 4.2);
    camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.5);
    camera.fov = 50; camera.setViewOffset(innerWidth, innerHeight, -innerWidth * (innerWidth > 640 ? 0.19 : 0), 0, innerWidth, innerHeight);
    camera.lookAt(look); camera.updateProjectionMatrix(); return;
  }
  if (camera.view?.enabled) camera.clearViewOffset();
  if (free.on) {
    player.model.root.visible = true;
    const { pos, yaw, pitch } = free, cp = Math.cos(pitch);
    camera.position.copy(pos);
    camera.lookAt(look.set(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp).add(camera.position));
    camera.fov = 54; camera.updateProjectionMatrix(); return;
  }
  cam.idle += dt;
  cam.target.x = damp(cam.target.x, player.pos.x, 18, dt); cam.target.z = damp(cam.target.z, player.pos.z, 18, dt); cam.target.y = damp(cam.target.y, player.pos.y, 9, dt);
  if (cam.eyes) {
    if (cam.idle > 1.4 && player.speed > 3) {
      const diff = angleDiff(cam.yaw, player.yaw);
      if (Math.abs(diff) < 2.4) cam.yaw += diff * (1 - Math.exp(-1.5 * dt));
    }
    player.model.root.visible = false;
    const cp = Math.cos(cam.pitch);
    cam.target.y = damp(cam.target.y, player.pos.y, 14, dt);
    eyes.update(player.model, dt);
    camera.position.set(player.pos.x + Math.cos(player.yaw) * eyes.side, cam.target.y + eyes.height, player.pos.z - Math.sin(player.yaw) * eyes.side);
    look.set(Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), Math.cos(cam.yaw) * cp).add(camera.position);
    camera.lookAt(look); camera.rotateZ(eyes.roll * Math.cos(cam.yaw - player.yaw));
    camera.fov = damp(camera.fov, 66 + clamp(player.speed / 22) * 8, 4, dt); camera.updateProjectionMatrix();
    return;
  }
  look.copy(cam.target); look.y += 1.65; head.copy(look);
  const back = cam.dist + player.speed * CHASE.back;
  cam.yaw += boom.follow({ head, yaw: cam.yaw, heading: player.yaw, pitch: cam.pitch, dist: back, speed: player.speed, idle: cam.idle }, dt);
  // Před zdí kamera uhne na volnou stranu, řízení i myš zůstanou podle cam.yaw.
  const view = cam.yaw + boom.swing({ head, soon: soon.copy(head).addScaledVector(player.vel, 0.25), yaw: cam.yaw, pitch: cam.pitch, dist: back }, dt);
  // Kamera přes rameno, při sprintu se vrací blíž k ose pohybu.
  const shoulder = clamp(camera.aspect - 0.7) * (0.95 - clamp(player.speed / 18) * 0.65);
  const sx = -Math.cos(view), sz = Math.sin(view), aside = boom.shoulder(head, sx, sz, shoulder, dt, cam.pitch, back);
  look.x += sx * aside; look.z += sz * aside;
  const d = back, cp = Math.cos(cam.pitch);
  want.set(look.x - Math.sin(view) * cp * d, look.y + Math.sin(cam.pitch) * d, look.z - Math.cos(view) * cp * d);
  want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.45);
  // Úplně zblízka postava zmizí, aby nezakryla výhled.
  const reach = look.distanceTo(want);
  want.lerpVectors(look, want, boom.reach(look, want, dt) / reach);
  player.model.root.visible = want.distanceTo(head) > 0.95;
  shake = Math.max(0, shake - dt);
  camera.position.copy(want).add({ x: (Math.random() - 0.5) * shake * 0.5, y: (Math.random() - 0.5) * shake * 0.5, z: 0 });
  camera.lookAt(look);
  camera.fov = damp(camera.fov, 54 + clamp(player.speed / 22) * CHASE.widen, 4, dt); camera.updateProjectionMatrix();
}

const input = { x: 0, z: 0, sprint: false, jump: false };
const flight = { forward: 0, right: 0, up: 0, sprint: false };
function readFlight() {
  const has = (...c) => c.some((k) => keys.has(k));
  flight.forward = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'); flight.right = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
  flight.up = has('Space') - has('KeyC'); flight.sprint = has('ShiftLeft', 'ShiftRight');
  Object.assign(input, { x: 0, z: 0, sprint: false, jump: false, now: performance.now() / 1000 }); // postava stojí
}
function readInput() {
  const has = (...c) => c.some((k) => keys.has(k));
  let f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), r = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
  if (touch?.active) { f = -touch.move.y; r = touch.move.x; }
  const l = Math.max(1, Math.hypot(f, r));
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  input.x = (s * f - c * r) / l; input.z = (c * f + s * r) / l;
  input.now = performance.now() / 1000;
  input.sprint = has('ShiftLeft', 'ShiftRight') || !!touch?.move.sprint; input.jump = has('Space') || mouseJump || !!touch?.jump;
}

// --- rozlišení se přizpůsobí výkonu ---
// Telefon má malé, ale husté body: rozhoduje celkový počet pixelů.
const maxScale = () => TOUCH ? Math.min(devicePixelRatio, 1.5, Math.sqrt(9e5 / (innerWidth * innerHeight))) : Math.min(devicePixelRatio, 1.25);
const initialScale = () => integrated ? Math.min(maxScale(), Math.max(0.6, 1280 / innerWidth)) : maxScale();
const saverScale = () => TOUCH ? maxScale() : Math.min(maxScale(), SAVER_SCALE, 1280 / innerWidth);
const minScale = () => TOUCH ? Math.min(TOUCH_SCALE, maxScale()) : MIN_SCALE;
const quality = new Quality();
let scale = initialScale(), manualGraphics = false;
function resize() { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', () => { scale = TOUCH ? Math.min(scale, maxScale()) : normal ? saverScale() : initialScale(); resize(); }); resize();
const stats = $('#performance');
const samples = [];
let report = '', elapsed = 0, warmup = 0, normal = null, busy = 0, hudWait = 0;
function resetStats() {
  samples.length = 0;
  elapsed = busy = 0;
  warmup = 0.6;
  report = 'Měřím výkon…'; showPlace();
}
/** Pod výkon dopíše, kde stojí postava nebo volná kamera a kam se kouká, ať jde místo na snímku najít v kódu. */
function showPlace() {
  const { pos, yaw } = viewer(), angle = Math.round(heading(yaw)) % 360, tilt = Math.round(-(free.on ? free : cam).pitch * 180 / Math.PI) || 0;
  const text = report + '\n' + (free.on ? 'Kamera  ' : '') + 'x ' + Math.round(pos.x) + '  ·  y ' + Math.round(pos.y) + '  ·  z ' + Math.round(pos.z) + '  ·  pohled ' + angle + '° ' + ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'][Math.round(angle / 45) % 8] + '  ·  sklon ' + tilt + '°';
  if (text !== stats.textContent) stats.textContent = text;
}
function showStats(enabled) {
  stats.hidden = !enabled;
  if (!enabled) return;
  resetStats();
}
function measure(dt) {
  if (stats.hidden || dt <= 0) return;
  showPlace();
  if (warmup > 0) { warmup -= dt; return; }
  elapsed += dt;
  samples.push(dt * 1000);
  if (elapsed < 2) return;
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
  report = [
    Math.round(samples.length / elapsed) + ' FPS  ·  95 % snímků do ' + Math.ceil(p95) + ' ms',
    (normal ? 'Úsporná' : 'Automatická') + '  ·  ' + canvas.width + ' × ' + canvas.height + (TOUCH ? '' : '  ·  G přepnout'),
    TOUCH ? 'Procesor ' + Math.round(busy / samples.length) + ' ms na snímek' : adapter,
  ].join('\n');
  elapsed = busy = 0;
  samples.length = 0;
}
/** Úsporný režim: bez stínů a květin, řidší tráva, hrubší dálka. */
function setSaver(on) {
  const grass = veg.grass;
  if (!on) {
    scale = normal.scale;
    grass.limit = normal.grass;
    normal = null;
  } else {
    normal = { scale, grass: grass.limit };
    scale = saverScale();
    grass.limit = 9500;
  }
  sun.castShadow = !normal;
  veg.flowers.visible = !normal;
  buildings.simple(!!normal);
  quality.reset();
  resize();
}
function toggleGraphics() {
  manualGraphics = true;
  setSaver(!normal);
  showStats(true);
}
function adapt(dt) {
  // Na telefonu se i v úsporném režimu ladí rozlišení, režim si hráč volí v menu.
  const act = quality.next(dt, TOUCH ? { scale, max: maxScale(), saver: false, manual: true, grass: false, floor: minScale() } : { scale, max: maxScale(), saver: !!normal, manual: manualGraphics, grass: veg.grass.limit > 19000 });
  if (act === 'saver') { setSaver(true); hud.toast('Úsporná grafika', 'Klávesou G ji vypneš', 3); }
  else if (act === 'grass') veg.grass.limit -= 8500;
  else if (act) {
    scale = act === 'lower' ? Math.max(minScale(), scale - 0.12) : Math.min(maxScale(), scale + 0.08);
    resize();
  }
}
/** Přeloží shadery předem, aby se nepřekládaly až za jízdy. Nic nekreslí: celý svět naráz slabá grafika nezvládne. */
function warmUp() { renderer.compile(scene, camera); }
/** Přeloží shadery pro what se stíny nebo bez nich. Nezdržuje snímky, počká, až je grafika hotová. */
function prepare(what, shadows) {
  const now = sun.castShadow;
  sun.castShadow = shadows; const ready = renderer.compileAsync(what, camera, scene); sun.castShadow = now;
  return ready;
}
/** Slabá grafika nejspíš přejde do úsporného režimu. Připraví se za běhu, po jednom materiálu, ať se na něj při spouštění nečeká. */
async function prepareSaver() {
  if (!integrated || TOUCH) return;
  const done = new Set(), meshes = [];
  scene.traverse((o) => {
    const key = o.material && [].concat(o.material).map((m) => m.uuid).join() + !!o.isInstancedMesh + !!o.instanceColor;
    if (key && !done.has(key)) { done.add(key); meshes.push(o); }
  });
  for (const mesh of meshes) { await prepare(mesh, !sun.castShadow); await pause(); }
}

// --- zvířata, lidé a ptáci ---
/** Ožijí, až když je vidět menu, ať se na ně při spouštění nečeká. */
const life = { fauna: null, people: null, birds: null };
const pause = () => new Promise((resolve) => { setTimeout(resolve, 30); });
async function awaken() {
  for (const [name, create] of [
    ['fauna', (group) => createAnimals(group, veg)],
    ['people', (group) => createPeople(group, { barricades })],
    ['birds', (group) => createBirds(group, veg, calls)],
  ]) {
    await pause();
    const group = new THREE.Group(), made = create(group);
    await pause();
    await prepare(group, sun.castShadow);
    scene.add(group); life[name] = made; performance.mark(name); // do scény až s hotovými shadery, jinak by hra cukla
  }
}

let reading = false;
const snap = new THREE.Vector3();
/** Místo d metrů před postavou ve směru pohledu. */
const ahead = (d) => ({ x: player.pos.x + Math.sin(cam.yaw) * d, z: player.pos.z + Math.cos(cam.yaw) * d });
function step(dt) {
  uTime.value += dt;
  if (playing) {
    if (free.on) { readFlight(); if ($('#bigmap').hidden) free.update(dt, flight); } else readInput();
    const n = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < n; i++) {
      train.update(dt / n, player); player.update(input, dt / n); train.board(player);
      cam.target.x += train.shift.x; cam.target.z += train.shift.z; cam.yaw += train.shift.yaw; // kamera jede s vlakem
    }
    {
      const { body, bend } = train.hear(viewer().pos, dt), [pan, near] = heard(body, 230), [side, far] = heard(train.pos, 650);
      if ((din.wait -= dt) <= 0) { din.wait = 0.25; din.want = train.out() ? earshot(viewer().pos, body) : 0; }
      din.open = damp(din.open, din.want, 2.5, dt);
      trainSound(pan, train.out() ? near * din.open : 0, train.v, train.run, train.def.hum); tuneHorns(side, far * din.open, bend);
    }
    missions.update(player, dt);
    { // jízdní řád v zastávce se ukáže, když k němu hráč přijde
      const d = Math.hypot(player.pos.x - BOARD.x, player.pos.z - BOARD.z);
      if (d < 2.2 && !reading) { reading = true; hud.toast(...timetable(train.next()), 4); } else if (d > 4) reading = false;
    }
    if (player.grounded && player.speed > 2) {
      const g = litter.ground(player.pos), cover = g.leaf + g.needle;
      if (player.speed > 9 && Math.random() < dt * 16 * (1 - cover * 0.8)) puff(player.pos, 1, 0.7, player.wet ? 1 : 0);
      if (player.id === 'vcela') {
        litter.roll(player.pos, player.vel, player.turn, dt);
        if ((rustle -= dt) < 0) { rustle = 0.12 + Math.random() * 0.1; sfx.rustle(g.leaf, g.needle, clamp(player.speed / 22) * 0.6); }
      }
    }
    const ear = viewer().pos;
    ambience({ speed: player.speed, wheel: player.id === 'vcela', grounded: player.grounded, gliding: player.gliding, forest: forestAt(ear.x, ear.z), town: clamp(1 - (Math.hypot(ear.x - TOWN.x, ear.z - TOWN.z) - 45) / 260) }, dt);
  } else { player.time += dt; player.animate(dt); }
  for (let i = 0; i < DUST; i++) if (dust.life[i] > 0) { dust.life[i] -= dt * 1.5; if (dust.wet[i]) dust.v[i * 3 + 1] -= 11 * dt; for (let a = 0; a < 3; a++) dust.p[i * 3 + a] += dust.v[i * 3 + a] * dt; }
  dustGeo.attributes.position.needsUpdate = dustGeo.attributes.life.needsUpdate = dustGeo.attributes.wet.needsUpdate = true;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const q = pieces[i]; q.v.y -= 20 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 7; q.m.rotation.z += dt * 5;
    const g = heightAt(q.m.position.x, q.m.position.z) + 0.1; if (q.m.position.y < g) { q.m.position.y = g; q.v.multiplyScalar(0.3); q.v.y = Math.abs(q.v.y); }
    if ((q.t -= dt) < 0) { scene.remove(q.m); pieces.splice(i, 1); }
  }
  litter.update(dt);
  updateCamera(dt, uTime.value);
  uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.height;
  pond.update(dt, camera); fountain.update(camera); windmill.update(dt);
  const away = playing && free.on, lawn = away ? free.focus(20) : ahead(20);
  veg.update(camera, lawn.x, lawn.z, normal ? 65 : 110);
  terrain.update(camera, normal ? 150 : 250);
  updateTwins(camera); buildings.update(camera);
  scree.update(camera); crags.update(camera); theatre.update(camera); towers.update(camera); bunkers.update(camera);
  const view = playing ? { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) } : null; // zvířata a ptáci zůstávají u postavy i s volnou kamerou
  lizards.update(dt, player.pos, view); fields.update(camera);
  life.birds?.update(dt, player.pos, view); life.fauna?.update(dt, player.pos); life.people?.update(dt, player, train);
  const q = 124 / shadowSize * 8; // stín se posouvá po krocích, aby neblikal
  const shade = away ? free.focus(28) : ahead(28);
  snap.set(Math.round(shade.x / q) * q, away ? heightAt(shade.x, shade.z) : player.pos.y, Math.round(shade.z / q) * q);
  sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(SUN_DIR, 220);
  // Na telefonu stačí mapu a kompas překreslit asi dvacetkrát za sekundu.
  hudWait += dt;
  if (playing && (!TOUCH || hudWait > 0.045)) { hud.draw(player, viewer().yaw, missions.markers(), hudWait, free.on ? free : player); hudWait = 0; }
  if (!playing) hudWait = 0;
  renderer.render(scene, camera);
}
const timer = new THREE.Timer();
choose('kobylka');
await stage('Ladím světla…', 0.93);
if (TOUCH) setSaver(true);
showOptions();
warmUp();
let manual = false;
// Odkaz na pohled přeskočí menu a otevře volnou kameru na daném místě.
const linked = TOUCH ? null : parseView(new URLSearchParams(location.search).get('pohled'));
if (linked) { await awaken(); play(); toggleFree(linked); }
if (import.meta.env.DEV) { // zkoušení: ?vlak pošle vlak hned, ?vlak=bemu vybraný druh, &smer=sever opačně
  const q = new URLSearchParams(location.search), id = q.get('vlak');
  if (id !== null) { train.dir = q.get('smer') === 'sever' ? -1 : 1; train.go(train.sets.some((s) => s.def.id === id) ? id : undefined); }
}
renderer.setAnimationLoop((t) => {
  timer.update(t); const raw = timer.getDelta();
  if (paused || turned || manual) return;
  if (diagnostics) diagnostics.frames++;
  measure(raw);
  adapt(Math.min(raw, 0.1)); const from = performance.now(); step(Math.min(raw, 0.1)); hud.paint(playing ? 5 : 10); if (warmup <= 0) busy += performance.now() - from;
});
$('#loading').remove(); document.body.classList.remove('loading'); performance.mark('hotovo');
if (import.meta.env.DEV) window.__game = { train, life, get fauna() { return life.fauna; }, get birds() { return life.birds; }, get people() { return life.people; }, hud, player, cam, boom, eyes, free, litter, touch, missions, renderer, keys, camera, barricades, play, choose, step, scale: () => scale, saver: () => !!normal, manual: (v) => { manual = v; } };
if (!linked) {
  // první snímky trvají nejdéle, oživování by je ještě zdrželo
  for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  await awaken();
}
await prepareSaver();
performance.mark('ožilo');

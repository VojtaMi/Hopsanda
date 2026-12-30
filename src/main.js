import * as THREE from 'three';
import { clamp, damp, angleDiff } from './utils.js';
import { installFog, createSky, bakeSky, SUN_DIR, FOG_DENSITY } from './sky.js';
import { createTerrain, heightAt, pathPoints, forestAt, waterDepth, POND, TOWN } from './terrain.js';
import { createVegetation } from './vegetation.js';
import { createBuildings } from './buildings.js';
import { createTrails } from './trails.js';
import { createRuin } from './ruin.js';
import { createScree } from './scree.js';
import { createLizards } from './lizard.js';
import { createPond } from './pond.js';
import { createBrook } from './brook.js';
import { createAnimals } from './animals.js';
import { createBirds } from './birds.js';
import { createPeople } from './people.js';
import { createWindmill } from './windmill.js';
import { createFields } from './fields.js';
import { Player } from './player.js';
import { Boom } from './boom.js';
import { Litter } from './litter.js';
import { Eyes } from './eyes.js';
import { Hud } from './hud.js';
import { uPixel } from './lod.js';
import { MIN_SCALE, Quality, SAVER_SCALE, TOUCH_SCALE } from './quality.js';
import { Missions } from './missions.js';
import { distantTwins, lighten } from './simplify.js';
import { TOUCH, Touch } from './touch.js';
import { startAudio, suspendAudio, toggleMute, isMuted, ambience, sfx } from './audio.js';

// Chromium 87 does not support top-level await; keep asynchronous startup inside a function.
async function startGame() {
const $ = (s) => document.querySelector(s);
/** Ukáže, co se právě připravuje, a nechá prohlížeč překreslit. Karta na pozadí nekreslí, proto časovač. */
async function stage(text, done) {
  performance.mark(text);
  window.__hopsandaDiagnostics?.stage(text, done);
  $('#loading span').textContent = text; $('#loading i').style.transform = `scaleX(${done})`;
  await new Promise((resolve) => { const t = setTimeout(resolve, 60); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); resolve(); })); });
}
document.body.classList.toggle('touch', TOUCH);
await stage('Spouštím hru…', 0.04);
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

await stage('Modeluji krajinu…', 0.2);
const terrain = createTerrain(scene, TOUCH ? 90 : 150), { dataTex } = terrain;
await stage('Sázím lesy…', 0.35);
const veg = createVegetation(scene, dataTex, uTime);
await stage('Stavím město…', 0.48);
const world = new THREE.Group(); scene.add(world); // pevné stavby
const barricades = createBuildings(world);
await stage('Vyznačuji cesty…', 0.55);
createTrails(scene, veg);
await stage('Připravuji zajímavá místa…', 0.62);
createRuin(world);
const scree = createScree(scene, uTime);
const lizards = createLizards(scene);
await stage('Doplňuji vodu a mlýn…', 0.68);
const pond = createPond(scene, uTime);
createBrook(scene, uTime);
const windmill = createWindmill(scene);
await stage('Osévám pole…', 0.75);
const fields = createFields(scene, uTime);
await stage('Osazuji zvířata…', 0.81);
const fauna = createAnimals(scene, veg);
await stage('Rozmisťuji obyvatele…', 0.86);
const people = createPeople(scene, { barricades });
/** Odkud je pták slyšet: strana podle pohledu a síla podle vzdálenosti. */
const heard = (at, reach) => { const dx = at.x - player.pos.x, dz = at.z - player.pos.z, d = Math.hypot(dx, dz, at.y - player.pos.y); return [clamp((dz * Math.sin(cam.yaw) - dx * Math.cos(cam.yaw)) / Math.max(d, 4), -0.85, 0.85), clamp(1 - d / reach)]; };
const birds = createBirds(scene, veg, {
  cry(at) { if (playing) sfx.mew(...heard(at, 260)); },
  wings(at, big) { if (playing) sfx.wings(...heard(at, 60), big); },
  splash(at) { puff(at, 7, 1.1); },
  song(kind, at) { if (playing) sfx.song(kind, ...heard(at, 75)); },
  drum(at) { if (playing) sfx.drum(...heard(at, 85)); },
  clatter(at) { if (playing) sfx.clatter(...heard(at, 110)); },
  kestrel(at) { if (playing) sfx.kestrel(...heard(at, 120)); },
});
await stage('Připravuji ovládání…', 0.90);

// --- prach a třísky ---
const DUST = 220, dust = { p: new Float32Array(DUST * 3).fill(-999), v: new Float32Array(DUST * 3), life: new Float32Array(DUST), i: 0 };
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dustGeo.setAttribute('life', new THREE.BufferAttribute(dust.life, 1));
const dustMesh = new THREE.Points(dustGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
  vertexShader: 'attribute float life; varying float l; void main(){ l=life; vec4 m=modelViewMatrix*vec4(position,1.0); gl_PointSize=(1.6-life)*420.0/max(1.0,-m.z); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying float l; void main(){ float d=length(gl_PointCoord-0.5); if(l<=0.0||d>0.5) discard; gl_FragColor=vec4(0.78,0.58,0.42,(0.5-d)*0.75*l); }' }));
dustMesh.frustumCulled = false; scene.add(dustMesh);
function puff(p, n, spread) {
  for (let k = 0; k < n; k++) {
    const i = dust.i = (dust.i + 1) % DUST, a = Math.random() * 6.28, s = spread * (0.3 + Math.random());
    dust.p.set([p.x, p.y + 0.12, p.z], i * 3); dust.v.set([Math.cos(a) * s, 0.4 + Math.random() * spread * 0.4, Math.sin(a) * s], i * 3); dust.life[i] = 1;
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
      if (player.pos.y < POND.level && waterDepth(player.pos.x, player.pos.z) > 0) { /* ticho */ }
      else if (player.id === 'kobylka') sfx.springLand(force);
      else sfx.wheelLand(force);
      const cover = scuff(Math.min(42, force * 2.4), clamp(force / 20), { ring: 1.2 + force * 0.14, blades: true });
      puff(player.pos, Math.min(24, force) * (1 - cover * 0.7), 0.6 + force * 0.08);
    }
    if (dive && force > 16) { shake = 0.35; puff(player.pos, 30, 5); for (const b of barricades) if (Math.hypot(b.x - player.pos.x, b.z - player.pos.z) < 6) smash(b); }
  },
  splash(force, at) { const big = force > 7; puff(at, big ? 34 : 14, big ? 4 : 2); if (force > 0) sfx.splash(force); },
  smash(solid) { smash(barricades.find((b) => b.solid === solid)); },
}, { pace: TOUCH ? 0.75 : 1 });
if (TOUCH) for (const id of ['vcela', 'kobylka']) { player.setCharacter(id); lighten(player.model.root, 0.011, (m) => !m.frustumCulled || m.material.transparent); }
let updateTwins = TOUCH ? distantTwins(world) : null;
const missions = new Missions(scene, hud);

// --- ovládání ---
/** Kamera za zády: odstup, o kolik couvne na 1 m/s a o kolik stupňů se při rychlosti rozšíří záběr. Na malém displeji zůstává blíž. */
const CHASE = TOUCH ? { dist: 4, back: 0.02, widen: 7 } : { dist: 4.35, back: 0.07, widen: 17 };
const keys = new Set(); let mouseJump = false, playing = false, paused = false;
const cam = { yaw: -Math.PI / 2 + 0.11, pitch: 0.14, dist: CHASE.dist, idle: 9, target: player.pos.clone(), eyes: false }, boom = new Boom(), eyes = new Eyes();
const head = new THREE.Vector3(), soon = new THREE.Vector3();
/** Pohled z očí postavy a zpět za záda. */
function toggleEyes() { cam.eyes = !cam.eyes; eyes.id = null; cam.pitch = cam.eyes ? 0 : 0.14; boom.arm.v = 0.3; boom.arm.vel = 0; }
function choose(id) { player.setCharacter(id); hud.character(id); }
function lock() { if (TOUCH) return; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* bez zámku myši jde kamera ovládat tažením */ } }
function play() { playing = true; paused = false; document.body.classList.add('playing'); $('#menu').hidden = true; startAudio(); lock(); if (TOUCH) fillScreen(); checkTurn(); }
/** Telefon: celá obrazovka na šířku. iPhone to neumí, tam hráče vyzve #turn. */
async function fillScreen() {
  try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* hra běží i v okně */ }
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
/** Zpět do hlavního menu. Postup zůstává, hra čeká na pokračování. */
function openMenu() {
  if (!playing) return;
  playing = false;
  releaseKeys(); player.settle(); shake = 0;
  document.body.classList.remove('playing');
  $('#bigmap').hidden = true; $('#menu').hidden = false; $('#play').textContent = 'Pokračovat';
  suspendAudio(true);
  if (document.pointerLockElement) document.exitPointerLock();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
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
  if (e.code === 'Space') player.setJump(true, e.timeStamp / 1000);
  const id = { Digit1: 'kobylka', Digit2: 'vcela' }[e.code];
  if (id && id !== player.id) { choose(id); puff(player.pos, 20, 2.4); }
  if (e.code === 'KeyP') showStats(stats.hidden);
  if (e.code === 'KeyG') toggleGraphics();
  if (e.code === 'KeyH') $('#hints').classList.toggle('expanded');
  if (e.code === 'KeyM') toggleMap($('#bigmap').hidden);
  if (e.code === 'KeyV') toggleEyes();
  if (e.code === 'KeyN') hud.toast(toggleMute() ? 'Zvuk vypnutý' : 'Zvuk zapnutý', '', 1.2);
  if (e.code === 'KeyR') toPath();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'Space' && !mouseJump) player.setJump(false, e.timeStamp / 1000);
});
addEventListener('blur', releaseKeys);
canvas.addEventListener('mousedown', (e) => {
  if (!playing) return;
  if (document.pointerLockElement !== canvas) lock();
  else if (e.button === 0) {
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
function turnCamera(yaw, pitch) { cam.yaw -= yaw; cam.pitch = clamp(cam.pitch + pitch, cam.eyes ? -1.3 : -0.5, cam.eyes ? 1.3 : 1.2); cam.idle = 0; }

// --- dotyk ---
const touch = TOUCH ? new Touch($('#touch'), {
  look: (dx, dy) => turnCamera(dx * 0.0056, dy * 0.0042),
  jump: (held, time) => player.setJump(held, time),
  press: (act) => ({ menu: openMenu, map: () => toggleMap(true), path: toPath, eyes: toggleEyes })[act](),
}) : null;
if (TOUCH) {
  $('#bigmap p').textContent = 'Ťukni na místo, kam se chceš přenést';
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari: přiblížení dvěma prsty
}
$('#closemap').addEventListener('click', () => toggleMap(false));
/** Volby v menu na telefonu, kde nejsou klávesy G, N a P. */
function showOptions() {
  $('[data-option="graphics"]').textContent = normal ? 'Grafika: úsporná' : 'Grafika: plná';
  $('[data-option="sound"]').textContent = isMuted() ? 'Zvuk: vypnutý' : 'Zvuk: zapnutý';
  $('[data-option="fps"]').textContent = stats.hidden ? 'FPS: skryté' : 'FPS: zobrazené';
}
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
let elapsed = 0, warmup = 0, normal = null, busy = 0, hudWait = 0, saverSlow = 0;
function resetStats() {
  samples.length = 0;
  elapsed = busy = 0;
  warmup = 0.6;
  stats.textContent = 'Měřím výkon…';
}
function showStats(enabled) {
  stats.hidden = !enabled;
  if (!enabled) return;
  resetStats();
}
function measure(dt) {
  if (stats.hidden || dt <= 0) return;
  if (warmup > 0) { warmup -= dt; return; }
  elapsed += dt;
  samples.push(dt * 1000);
  if (elapsed < 2) return;
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
  stats.textContent = [
    Math.round(samples.length / elapsed) + ' FPS  ·  95 % snímků do ' + Math.ceil(p95) + ' ms',
    (normal ? 'Úsporná' : 'Automatická') + '  ·  ' + canvas.width + ' × ' + canvas.height + (TOUCH ? '' : '  ·  G přepnout'),
    'CPU ' + Math.round(busy / samples.length) + ' ms  ·  ' + renderer.info.render.calls + ' volání  ·  ' + Math.round(renderer.info.render.triangles / 1000) + ' tis. trojúhelníků',
    adapter,
  ].join('\n');
  elapsed = busy = 0;
  samples.length = 0;
}
/** Úsporný režim: bez stínů a květin, řidší tráva, hrubší dálka. */
function setSaver(on) {
  const grass = veg.grass;
  saverSlow = 0;
  if (on && !updateTwins) updateTwins = distantTwins(world);
  sky.material.uniforms.uLite.value = on ? 1 : 0;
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
  quality.reset();
  resize();
}
function toggleGraphics() {
  manualGraphics = true;
  setSaver(!normal);
  showStats(true);
}
function adapt(dt) {
  // Úsporný režim může na slabém GPU potřebovat ještě menší obraz a méně trávy.
  if (normal && !TOUCH) {
    saverSlow = dt > 1 / 24 ? saverSlow + dt : Math.max(0, saverSlow - dt * 2);
    if (saverSlow > 0.9) {
      const nextScale = Math.max(0.36, scale - 0.1);
      const nextGrass = Math.max(2500, veg.grass.limit - 1700);
      if (nextScale !== scale || nextGrass !== veg.grass.limit) {
        scale = nextScale;
        veg.grass.limit = nextGrass;
        resize();
      }
      saverSlow = 0;
    }
    return;
  }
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
function warmUp() {
  // Slabá grafika nejspíš přejde do úsporného režimu, ať je připravený i ten.
  for (const shadows of TOUCH ? [false] : integrated ? [false, true] : [true]) { sun.castShadow = shadows; renderer.compile(scene, camera); }
}

const snap = new THREE.Vector3();
function step(dt) {
  uTime.value += dt;
  if (playing) {
    readInput();
    const n = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < n; i++) player.update(input, dt / n);
    missions.update(player, dt);
    if (player.grounded && player.speed > 2) {
      const g = litter.ground(player.pos), cover = g.leaf + g.needle;
      if (player.speed > 9 && Math.random() < dt * 16 * (1 - cover * 0.8)) puff(player.pos, 1, 0.7);
      if (player.id === 'vcela') {
        litter.roll(player.pos, player.vel, player.turn, dt);
        if ((rustle -= dt) < 0) { rustle = 0.12 + Math.random() * 0.1; sfx.rustle(g.leaf, g.needle, clamp(player.speed / 22) * 0.6); }
      }
    }
    ambience({ speed: player.speed, wheel: player.id === 'vcela', grounded: player.grounded, gliding: player.gliding, forest: forestAt(player.pos.x, player.pos.z), town: clamp(1 - (Math.hypot(player.pos.x - TOWN.x, player.pos.z - TOWN.z) - 45) / 260) }, dt);
  } else { player.time += dt; player.animate(dt); }
  for (let i = 0; i < DUST; i++) if (dust.life[i] > 0) { dust.life[i] -= dt * 1.5; for (let a = 0; a < 3; a++) dust.p[i * 3 + a] += dust.v[i * 3 + a] * dt; }
  dustGeo.attributes.position.needsUpdate = dustGeo.attributes.life.needsUpdate = true;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const q = pieces[i]; q.v.y -= 20 * dt; q.m.position.addScaledVector(q.v, dt); q.m.rotation.x += dt * 7; q.m.rotation.z += dt * 5;
    const g = heightAt(q.m.position.x, q.m.position.z) + 0.1; if (q.m.position.y < g) { q.m.position.y = g; q.v.multiplyScalar(0.3); q.v.y = Math.abs(q.v.y); }
    if ((q.t -= dt) < 0) { scene.remove(q.m); pieces.splice(i, 1); }
  }
  litter.update(dt);
  updateCamera(dt, uTime.value);
  uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.height;
  pond.update(dt, camera); windmill.update(dt);
  veg.update(camera, player.pos.x + Math.sin(cam.yaw) * 20, player.pos.z + Math.cos(cam.yaw) * 20, normal ? 65 : 110);
  terrain.update(camera, normal ? 150 : Infinity);
  updateTwins?.(camera);
  scree.update(camera);
  const view = playing ? { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) } : null;
  lizards.update(dt, player.pos, view); birds.update(dt, player.pos, view); fields.update(camera); fauna.update(dt, player.pos); people.update(dt, player);
  const q = 124 / shadowSize * 8; // stín se posouvá po krocích, aby neblikal
  snap.set(Math.round((player.pos.x + Math.sin(cam.yaw) * 28) / q) * q, player.pos.y, Math.round((player.pos.z + Math.cos(cam.yaw) * 28) / q) * q);
  sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(SUN_DIR, 220);
  // Na telefonu stačí mapu a kompas překreslit asi dvacetkrát za sekundu.
  hudWait += dt;
  if (playing && (!TOUCH || hudWait > 0.045)) { hud.draw(player, cam.yaw, missions.markers(), hudWait); hudWait = 0; }
  if (!playing) hudWait = 0;
  renderer.render(scene, camera);
}
const timer = new THREE.Timer();
choose('kobylka');
await stage('Připravuji shadery…', 0.93);
if (TOUCH) setSaver(true);
showOptions();
warmUp();
let manual = false;
renderer.setAnimationLoop((t) => {
  timer.update(t); const raw = timer.getDelta();
  if (paused || turned || manual) return;
  measure(raw);
  adapt(Math.min(raw, 0.1)); const from = performance.now(); step(Math.min(raw, 0.1)); if (warmup <= 0) busy += performance.now() - from;
});
window.__hopsandaDiagnostics?.finish();
$('#loading').remove(); document.body.classList.remove('loading'); performance.mark('hotovo');
if (import.meta.env.DEV) window.__game = { fauna, birds, people, player, cam, boom, eyes, litter, touch, missions, renderer, keys, camera, barricades, play, choose, step, scale: () => scale, manual: (v) => { manual = v; } };
}

startGame().catch((error) => {
  if (window.__hopsandaDiagnostics) window.__hopsandaDiagnostics.fail(error);
  else throw error;
});

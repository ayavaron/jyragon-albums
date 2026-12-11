// "Stairs to the Ceiling" visualizer: plays the album and drives the stage from the audio clock.
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { createSharedUniforms } from '../shaders/material.js';
import { SHADERS } from '../shaders/index.js';
import { Looks } from './looks.js';
import { Beat } from './beat.js';
import { Lyrics } from './lyrics.js';
import { Stage, CamRig } from './stage.js';
import { Cast, CAST_FONTS, CHARACTERS } from './cast.js';
import { Music } from './music.js';
import { Post, POST_DEFAULT } from './post.js';
import * as kit from './kit.js';
import * as util from './util.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const [album, sets, moments, fontJson] = await Promise.all(
  ['data/album.json', 'data/sets.json', 'data/moments.json', 'fonts/archivo-black.typeface.json'].map(u => fetch(u).then(r => r.json())));
const font = new FontLoader().parse(fontJson);
const SONGS = album.songs;

// ---------- renderer and world ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.autoClear = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0c0c10');
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 600);
const shared = createSharedUniforms();
shared.uDistFog = { value: new THREE.Vector4(0, 0, 0, 0) };       // rgb + density (see looks.js); the player keeps rgb at the backdrop colour
const post = new Post(renderer);
const looks = new Looks(renderer, shared, SHADERS, sets);
const root = new THREE.Group(); root.name = 'scenes'; scene.add(root);
const cam = new CamRig(camera);

const ctx = {
  THREE, scene, root, looks, kit, util, cam, camera, album, SHADERS,
  light: new THREE.Vector3(), lyricStyle: null, bg: null, quiet: 0, almost: 0, beat: null, music: null, song: null, songIndex: 0,
  fog: 0,               // distance fog density this frame (0 = off; about 0.01 to 0.05); fades to the backdrop colour
  textLock: 0,          // 0..1: carry the lyrics and the cast with the camera (set 1 when a scene flies the camera during singing)
  post: POST_DEFAULT(), // the lens and the tape (src/post.js); reset every frame
  voices: {},           // who is singing right now: {lead: 0..1, hollis: 0..1, ...}
  modules: [],          // every song's scene module (song 12 may gather their motifs)
  CHARACTERS,
  // seconds for a moment: {beat: n}, {bar: n}, {t: s} or {line: 'text prefix'} (the lead line's first word)
  resolve(a) {
    if (a == null) return null;
    if (typeof a === 'number') return a;
    if (a.t !== undefined) return a.t;
    if (a.beat !== undefined) return ctx.beat.time(a.beat);
    if (a.bar !== undefined) return ctx.beat.barTime(a.bar);
    if (a.line !== undefined) return ctx.song.lines.find(l => l.text.toLowerCase().startsWith(a.line.toLowerCase()))?.t;
    return null;
  },
  // put the single point light at a place relative to the camera (right, up, forward), for scenes that fly the camera
  lightAtCamera(right = 2, up = 3, forward = 4) {
    const e = camera.matrixWorld.elements;
    ctx.light.set(camera.position.x + e[0] * right + e[4] * up - e[8] * forward, camera.position.y + e[1] * right + e[5] * up - e[9] * forward, camera.position.z + e[2] * right + e[6] * up - e[10] * forward);
  },
};
const lyrics = new Lyrics({ scene, looks, font });
lyrics.almostId = sets.almost || 'sky-chrome';
const fonts = new Map();
const cast = new Cast({ scene, looks, fonts });
const stage = new Stage(ctx);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.getDrawingBufferSize(shared.uResolution.value);
  shared.uDpr.value = renderer.getPixelRatio();
  lyrics.aspect = w / h; cast.aspect = w / h;
  post.resize();
}
addEventListener('resize', resize); resize();

// ---------- scene modules ----------
const generic = (await import('./scenes/generic.js')).default;
for (let i = 0; i < SONGS.length; i++) {
  try { ctx.modules[i] = (await import(`./scenes/song${i + 1}.js`)).default; }
  catch (err) { if (!/Failed to fetch|404|Importing a module script failed/.test(String(err))) console.error(`song${i + 1}.js`, err); ctx.modules[i] = generic; }
}

const songData = new Map();
async function getSong(i) {
  if (!songData.has(i)) songData.set(i, await fetch(SONGS[i].file).then(r => r.json()));
  return songData.get(i);
}
async function needFonts(song) {
  const ids = [...new Set(song.voices.slice(1).map(v => CHARACTERS[v.who]?.font).filter(Boolean))].filter(id => !fonts.has(id));
  await Promise.all(ids.map(async id => fonts.set(id, new FontLoader().parse(await fetch(`fonts/${id}.typeface.json`).then(r => r.json())))));
}

// ---------- audio ----------
const audio = new Audio();
audio.preload = 'none';
let actx = null, analyser = null, abuf = null;
function ensureAudioGraph() {
  if (actx) return;
  actx = new AudioContext();
  const src = actx.createMediaElementSource(audio);
  analyser = actx.createAnalyser(); analyser.fftSize = 1024;
  src.connect(analyser); analyser.connect(actx.destination);
  abuf = new Float32Array(analyser.fftSize);
}
const tapeNow = { wow: 0, lofi: 0, hiss: 0 };
const audioUrl = i => `audio/${String(i + 1).padStart(2, '0')}.opus`;

let cur = -1, loading = null, still = params.has('still'), stillT = 0;
let lastA = -1, lastPerf = 0;
async function loadSong(i) {
  if (i === cur && !loading) return;
  if (loading && loading.i === i) return loading.p;
  const p = (async () => {
    const song = await getSong(i), mod = ctx.modules[i];
    await needFonts(song);
    const spec = { ...sets.songs[i], ...(mod.shaders || {}) };
    looks.signature = spec.signature || spec.set[0];
    const castLooks = { ...(mod.cast || {}) };
    spec.extra = [...(spec.extra || []), lyrics.almostId, ...song.voices.slice(1).map(v => ({ ...CHARACTERS[v.who], ...(castLooks[v.who] || {}) }).shader).filter(Boolean).map(x => x === '@signature' ? looks.signature : x)];
    await looks.load(spec, camera);
    const beat = new Beat(song);
    ctx.song = song; ctx.songIndex = i; ctx.beat = beat; ctx.music = new Music(song); ctx.module = mod;
    const mom = { ...(moments.songs[i] || {}), ...(mod.moments || {}) };
    const tr = mom.turn ? [ctx.resolve(mom.turn.from), ctx.resolve(mom.turn.to)] : null;
    ctx.turn = tr && tr.every(x => typeof x === 'number') ? tr : null;
    ctx.moments = mom;
    lyrics.setSong(song, mom, i, ctx.turn);
    cast.setSong(song, castLooks);
    stage.setSong(song, mod, ctx.turn, ctx.resolve);
    cur = i;
    cam.cut();
    renderTrackList();
  })();
  loading = { i, p };
  try { await p; } finally { loading = null; }
}
audio.addEventListener('ended', () => { if (cur + 1 < SONGS.length) playSong(cur + 1, 0); });
const cs = () => songData.get(cur);      // the loaded song's full data

async function playSong(i, t = 0) {
  still = false;
  ensureAudioGraph();
  if (actx.state === 'suspended') await actx.resume();
  await loadSong(i);
  // audio is only fetched when it plays (scrub/still tabs must not hold the browser's few connections per host)
  if (audio.dataset.i !== String(i)) { audio.src = audioUrl(i); audio.dataset.i = String(i); }
  audio.currentTime = t;
  await audio.play();
  cam.cut();
}

function now() {
  if (still) return stillT;
  const a = audio.currentTime;
  if (a !== lastA) { lastA = a; lastPerf = performance.now(); }
  return audio.paused ? a : a + Math.min(0.1, (performance.now() - lastPerf) / 1000);
}

// ---------- the frame ----------
const bgNow = new THREE.Color('#0c0c10'), bgWant = new THREE.Color();
const lockM = new THREE.Matrix4(), lockP = new THREE.Vector3(), lockQ = new THREE.Quaternion(), lockS = new THREE.Vector3();
const DEFAULT_STYLE = () => ({ ripple: null, timeScale: 1, jitter: 0, offset: new THREE.Vector3(), size: 1, shaderOverride: null, hidden: false, castHidden: false });
let lastFrame = performance.now(), frameMs = 0;

function frame(t, dt) {
  if (cur < 0 || loading) return;
  const beat = ctx.beat;
  if (analyser && !still) {
    analyser.getFloatTimeDomainData(abuf);
    let s = 0; for (let k = 0; k < abuf.length; k++) s += abuf[k] * abuf[k];
    const rms = Math.sqrt(s / abuf.length);
    beat.level += (Math.min(1, rms * 3) - beat.level) * 0.3;
    beat.silent = !audio.paused && rms < 0.004;
  } else { beat.level = 0.3; beat.silent = false; }
  // defaults: the lyric camera, an orbiting light, no scene background
  // the lyric camera differs by mode: verse still, build leaning in, chorus pumping, turn orbiting, small close and still
  const kick = beat.env('kick', t, 0.14), snare = beat.env('snare', t, 0.1);
  const q = ctx.quiet, m = lyrics.mode;
  const camByMode = {
    verse: [Math.sin(t * 0.05) * 0.6, 0.2, 12.5, 0, -0.6],
    pre: [Math.sin(t * 0.1) * 0.8, -0.6, 10.8, 0, 0.4],
    hook: [Math.sin(t * 0.13) * 2.2 + snare * 0.25 * Math.sign(Math.sin(t * 7)), 0.6 + snare * 0.15, 12.5 - kick * 0.7, 0, 0.2],
    turn: [Math.sin(t * 0.16) * 4.5, 1.2 + Math.sin(t * 0.11), 11 + Math.cos(t * 0.16) * 1.5, 0, 0],
    small: [0, 0, 11.5, 0, -0.2],
  }[m] || [0, 0.4, 12, 0, 0];
  const lyricCam = [new THREE.Vector3(camByMode[0], camByMode[1], camByMode[2] - lyrics.held * 0.8), new THREE.Vector3(camByMode[3], camByMode[4], 0), 40, m === 'hook' ? 5 : 2];
  cam.want(...lyricCam);
  ctx.light.set(Math.cos(t * 0.3) * 7, 5 + kick * 1.2, Math.sin(t * 0.3) * 7 + 4);
  ctx.bg = null;
  ctx.lyricStyle = DEFAULT_STYLE();
  shared.uTime.value = t;
  // everything a scene may set is reset here, so each frame is a pure function of t
  looks.resetParams();
  ctx.fog = 0; ctx.textLock = 0; cam.up.set(0, 1, 0);
  Object.assign(ctx.post, POST_DEFAULT());
  const tape = ctx.music.tape(t);
  ctx.tape = tape;
  ctx.voices = { lead: ctx.music.voice('lead', t), ...cast.levels };
  if (ctx.module.shade) { try { ctx.module.shade(t, ctx); } catch (err) { console.error('shade', err); } }
  stage.update(t);
  if (stage.handingBack) cam.want(lyricCam[0], lyricCam[1], 40, 5);
  lyrics.update(t, ctx.lyricStyle, beat);
  cast.update(t, beat, ctx.lyricStyle);
  ctx.quiet = lyrics.quiet; ctx.almost = lyrics.almost;
  // the song's own master tape shows on the lens by itself
  ctx.post.wow = Math.max(ctx.post.wow, tape.wow + tape.flutter * 0.5 + (1 - Math.min(1, tape.speed)) * 0.6);
  ctx.post.lofi = Math.max(ctx.post.lofi, tape.lofi * 0.8);
  ctx.post.grain = Math.max(ctx.post.grain, tape.hiss * 0.8);
  ctx.post.dim = Math.max(ctx.post.dim, tape.stop * 0.5);
  shared.uLightPos.value.copy(lyrics.lightOverride || ctx.light);
  shared.uLightColor.value.setScalar(lyrics.dim * (1 - 0.4 * lyrics.quiet));
  // backdrop: the scene's choice, else the current word's shader backdrop, darkened when quiet or dim
  if (ctx.bg) bgWant.copy(typeof ctx.bg === 'string' ? looks.bg(ctx.bg) : ctx.bg);
  else bgWant.copy(looks.bg(lyrics.bgId || looks.signature)).multiplyScalar(lyrics.mode === 'hook' ? 0.55 : 0.38);   // the shader's own backdrop, dimmed so the stage stays dark
  bgWant.multiplyScalar((1 - 0.8 * lyrics.quiet) * (0.35 + 0.65 * lyrics.dim));
  bgNow.lerp(bgWant, 1 - Math.exp(-4 * dt));
  scene.background.copy(bgNow);
  shared.uDistFog.value.set(bgNow.r, bgNow.g, bgNow.b, ctx.fog);
  cam.update(dt);
  // the text frame: in the world at the origin, or carried with the camera (ctx.textLock); the cast is always carried
  // while a stretch scene owns the stage, so shouts and announcements stay readable whatever the camera does
  camera.updateMatrixWorld();
  // (12 units straight ahead, scaled by the lens so a long or wide lens leaves the text the same size on screen)
  lockQ.copy(camera.quaternion); lockP.set(0, 0, -12).applyQuaternion(lockQ).add(camera.position);
  lockS.setScalar(Math.tan(camera.fov * Math.PI / 360) / Math.tan(Math.PI / 9));
  const lk = util.clamp(ctx.textLock), ck = Math.max(lk, stage.frontK || 0);
  lyrics.root.position.copy(lockP).multiplyScalar(lk); lyrics.root.quaternion.identity().slerp(lockQ, lk); lyrics.root.scale.setScalar(1 + (lockS.x - 1) * lk);
  cast.root.position.copy(lockP).multiplyScalar(ck); cast.root.quaternion.identity().slerp(lockQ, ck); cast.root.scale.setScalar(1 + (lockS.x - 1) * ck);
  // the words are always drawn over the world with a fresh depth buffer, so a floor, a wall or a prop can never cut
  // through them (the scrim only applies while the words are carried with the camera)
  if (lk <= 0.5) ctx.post.scrim = 0;
  post.render(scene, camera, ctx.post, t, [lyrics.root, cast.root]);
}

function loop() {
  requestAnimationFrame(loop);
  const p = performance.now(), dt = Math.min(0.1, (p - lastFrame) / 1000);
  lastFrame = p;
  const t0 = performance.now();
  frame(now(), dt);
  frameMs += (performance.now() - t0 - frameMs) * 0.05;
  updateUi();
}

// ---------- UI ----------
function fmt(s) { s = Math.max(0, s); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
function renderTrackList() {
  $('tracks').innerHTML = '';
  SONGS.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = `${i + 1}  ${s.title}`;
    b.className = i === cur ? 'on' : '';
    b.onclick = () => playSong(i, 0);
    $('tracks').appendChild(b);
  });
}
let idleAt = performance.now();
addEventListener('pointermove', () => { idleAt = performance.now(); document.body.classList.remove('idle'); });
function updateUi() {
  if (cur < 0) return;
  const s = SONGS[cur], t = now(), d = cs();
  $('title').textContent = `${cur + 1}. ${s.title}`;
  $('time').textContent = `${fmt(t)} / ${fmt(s.duration)}`;
  $('fill').style.width = (t / s.duration * 100) + '%';
  $('play').textContent = audio.paused || still ? 'Play' : 'Pause';
  if (labelsOn) {
    const st = stage.current(t);
    const scenes = [...stage.live.values()].map(e => e.span.name).join(' + ');
    $('label').textContent = `${lyrics.mode}${lyrics.quiet > 0.5 ? ' (small)' : ''} · word: ${lyrics.word >= 0 ? d.words[lyrics.word].text : '-'} in ${lyrics.bgId || '-'}`
      + ` · scene: ${scenes || '-'}${st ? ` (stretch ${st.index})` : ''} · beat ${ctx.beat.beat(t).toFixed(1)} · ${Object.entries(ctx.voices).filter(e => e[1] > 0.3).map(e => e[0]).join('+') || '-'} · ${frameMs.toFixed(1)} ms`;
  }
  if (performance.now() - idleAt > 2500 && !audio.paused) document.body.classList.add('idle');
}
let labelsOn = params.has('labels');
$('label').hidden = !labelsOn;
$('bar').onclick = e => { const r = $('bar').getBoundingClientRect(); seek(cur, (e.clientX - r.left) / r.width * SONGS[cur].duration); };
$('play').onclick = () => togglePlay();
$('prev').onclick = () => playSong(Math.max(0, cur - 1), 0);
$('next').onclick = () => playSong(Math.min(SONGS.length - 1, cur + 1), 0);
$('fs').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$('start').onclick = () => { $('splash').hidden = true; playSong(cur < 0 ? 0 : cur, still ? stillT : 0); };
function togglePlay() {
  if (still || audio.paused) playSong(cur < 0 ? 0 : cur, still ? stillT : audio.currentTime);
  else audio.pause();
}
async function seek(i, t) {
  if (!still && !audio.paused && audio.dataset.i !== String(i)) return playSong(i, t);
  await loadSong(i);
  if (still) stillT = t; else audio.currentTime = t;
  cam.cut();
}
addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); $('splash').hidden = true; togglePlay(); }
  else if (e.code === 'ArrowRight') playSong(Math.min(SONGS.length - 1, cur + 1), 0);
  else if (e.code === 'ArrowLeft') playSong(Math.max(0, cur - 1), 0);
  else if (e.code === 'KeyF') $('fs').onclick();
  else if (e.code === 'KeyN') { labelsOn = !labelsOn; $('label').hidden = !labelsOn; }
  else if (e.code === 'Period') seek(cur, now() + 5);
  else if (e.code === 'Comma') seek(cur, now() - 5);
});

// ---------- debug / scrub API (used by dev tools and screenshots) ----------
window.viz = {
  SONGS, stage, lyrics, cast, looks, ctx, post, song: () => cs(),
  // render song i at time t without audio (paused), settling the camera first; returns a summary
  async at(i, t, settle = 1.2) {
    still = true; audio.pause();
    await loadSong(i - 1);
    // run frames up to t so the eased camera and backdrop arrive as they would in playback
    const steps = Math.ceil(settle / (1 / 30));
    cam.cut();
    for (let k = steps; k >= 0; k--) frame(Math.max(0, t - k / 30), 1 / 30);
    stillT = t;
    return this.state();
  },
  state() {
    const t = now(), s = cs();
    return { song: cur + 1, title: s?.title, t: +t.toFixed(3), beat: +ctx.beat.beat(t).toFixed(2), mode: lyrics.mode, word: lyrics.word, wordText: s?.words[lyrics.word]?.text,
      voices: Object.fromEntries(Object.entries(ctx.voices).filter(e => e[1] > 0.05).map(e => [e[0], +e[1].toFixed(2)])), almost: +lyrics.almost.toFixed(2),
      line: lyrics.line, quiet: +lyrics.quiet.toFixed(2), scenes: [...stage.live.values()].map(e => e.span.name), ms: +frameMs.toFixed(2), turn: ctx.turn };
  },
  play: (i, t) => playSong(i - 1, t || 0),
  pause: () => audio.pause(),
  seek: (i, t) => seek(i - 1, t),
  // render song i at t and save a PNG via the dev server (data/bake/shot_<name>.json; dev/shots.py unpacks them)
  async shot(i, t, name) {
    const st = await this.at(i, t);
    const png = renderer.domElement.toDataURL('image/jpeg', 0.85);
    await fetch(`/save?name=shot_${name}.json`, { method: 'POST', body: JSON.stringify({ png, state: st }) });
    return st;
  },
  // average CPU ms per frame over n frames at time t (still), for cost checks
  bench(n = 120) { const t = now(), p = performance.now(); for (let k = 0; k < n; k++) frame(t + k / 60, 1 / 60); return +((performance.now() - p) / n).toFixed(2); },
};

// ---------- start ----------
const startSong = Math.max(0, Math.min(SONGS.length - 1, (+params.get('song') || 1) - 1));
stillT = +params.get('t') || 0;
await loadSong(startSong);
if (still) { $('splash').hidden = true; await window.viz.at(startSong + 1, stillT); }
loop();

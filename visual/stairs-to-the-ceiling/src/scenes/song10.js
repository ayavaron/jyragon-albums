// 10. Stairs to the Ceiling (feat. Hollis Carrow & the carpenters): one continuous walk through the house that is never
// finished. The seeker's lantern (Hollis came "with a question tied up in my scarf"; he "gave me a lantern") follows his
// top hat through a mansion that is hammered into existence step by step on the kicks and the hammers, while the four
// morphing leads hop up stairs in other gravities. Verses are first person inside the rooms the lyric names; choruses
// are the far Escher print; the Turn is an endless square staircase that climbs for ever and never leaves its place.
//
// Section map (beats, 150 bpm, 0.4 s a beat; from gen.py's TB):
//   intro 0 · v1 32 · c1 96 · brk 160 · v2 192 · c2 256 · waltz 320 · wdrop 374 · hit 398 · bridge 400 · turn 432
//   r1 440 · r2 464 · r3 492 (STAIRS 508) · last 516 · c3 540 (slam 572) · drop3 604 · tag 636 · outro 652 · end 684
import * as THREE from 'three';
import { makeMansion } from '../mansion.js';
import { geo } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeInOut, backOut, hash } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TB = { intro: 0, v1: 32, c1: 96, brk: 160, v2: 192, c2: 256, waltz: 320, wdrop: 374, hit: 398, bridge: 400, turn: 432,
  r1: 440, r2: 464, r3: 492, stairs: 508, last: 516, c3: 540, slam: 572, drop3: 604, tag: 636, outro: 652, end: 684 };
const SECTIONS = [['intro', 0, 'intro'], ['v1', 32, 'verse'], ['c1', 96, 'chorus'], ['brk', 160, 'drop'], ['v2', 192, 'verse'],
  ['c2', 256, 'chorus'], ['waltz', 320, 'waltz'], ['wdrop', 374, 'drop'], ['hit', 398, 'hit'], ['bridge', 400, 'bridge'],
  ['turn', 432, 'turn'], ['r1', 440, 'turn'], ['r2', 464, 'turn'], ['r3', 492, 'turn'], ['last', 516, 'last'],
  ['c3', 540, 'ground'], ['slam', 572, 'chorus'], ['drop3', 604, 'drop'], ['tag', 636, 'chorus'], ['outro', 652, 'outro'], ['end', 684, 'outro']];
const secAt = b => { let s = SECTIONS[0]; for (const x of SECTIONS) if (b >= x[1]) s = x; return { name: s[0], b0: s[1], kind: s[2] }; };
const LOOK = { step: 'marquetry#step', wall: 'reverse-rooms#wall', wall2: 'lattice-beyond#wall2', trim: 'impossible-weave#trim',
  column: 'bottomless-wells#col', roof: 'varini-anamorph#roof', door: 'six-face-room#door', tub: 'blue-willow#tub', glow: '#ffd9a0' };

// ---------------------------------------------------------------- the walk, planned so the house lands on the music
const OPS = [], SPECS = [];
const go = (spec, beats, kTo = 1) => { SPECS.push(typeof spec === 'string' ? { type: spec } : spec); OPS.push({ n: SPECS.length - 1, beats, kTo }); };
const cont = (beats, kTo) => OPS.push({ n: SPECS.length - 1, beats, kTo, cont: true });
const hold = beats => OPS.push({ hold: true, beats });
const hall = (room, o = {}) => ({ type: 'hall', room, ...o });
// intro 0-32: the doorstep, then the entrance
hold(8); go(hall('arch', { turn: false }), 12); go(hall('chandelier'), 12);
// verse 1 32-96: the rooms of the tour
go({ type: 'flight', steps: 13, turn: false }, 10);               // 32 thirteen steps up
go(hall('sky', { side: 1 }), 6);                                  // 42 to a sky made of plaster
go(hall('down', { side: 1, turn: false }), 10);                   // 48 a stair where you climb to come down
go({ type: 'flight', turn: false }, 6);                           // 58
go(hall('swap', { side: -1, turn: false }), 16);                  // 64 the pantry and the parlour trade places
go(hall('bath', { side: 1 }), 2.5, 0.38); hold(6); cont(1.5, 1);  // 80 the chandelier takes a bath (we stop and look)
go('twist', 6);                                                   // 90 the corridor rolls into the chorus
// chorus 1 96-160: flights
go('flight', 8); go({ type: 'flight', turn: true }, 8); go(hall('window'), 6); go('flight', 8); go('twist', 6);
go('flight', 8); go({ type: 'flight', turn: true }, 8); go('flight', 6); go(hall('ceiling'), 6);
// drop 1 160-192: the gallop
go('flight', 5); go(hall('drop'), 4); go('flight', 5); go('twist', 4); go('flight', 5); go(hall('arch'), 4); go('flight', 5);
// verse 2 192-256: the promise, the chase, the cloister, the painted door
go('flight', 10); go(hall('window'), 6); go('flight', 10); go(hall('empty'), 6);
go(hall('loop', { turn: false }), 2, 0.5); hold(12); cont(2, 1);      // 224 three times round the hallway (226-238)
go(hall('painted', { side: 1, turn: false }), 12); go('twist', 4); // 240 a door that I'd painted
// chorus 2 256-320
go('flight', 8); go({ type: 'flight', turn: true }, 8); go(hall('chandelier'), 6); go('flight', 8); go(hall('nodoor'), 6);
go('flight', 8); go({ type: 'flight', turn: true }, 8); go(hall('ceiling', { turn: false }), 11, 0.9); hold(1);   // the tape stops
// waltz 320-374: lost in the east wing
go(hall('ballroom', { turn: false }), 13.5); go(hall('window', { turn: false }), 13.5); go(hall('ballroom', { turn: false }), 13.5); go(hall('chandelier'), 13.5);
// waltz drop 374-398
go('flight', 6); go({ type: 'flight', turn: true }, 6); go('twist', 6); go('flight', 6);
// the hit, the landing (where he sleeps), the Turn on the same spot, and back on the ground floor
go(hall('landing', { side: 1, turn: false }), 2, 0.55); hold(140); cont(6, 1);
// chorus 3 546-604: the ground floor, then the slam
go(hall('arch'), 10); go(hall('window'), 8); go(hall('arch'), 8);
go('flight', 8); go({ type: 'flight', turn: true }, 8); go('twist', 4); go('flight', 6); go('flight', 6);
// drop 3 604-636
go('flight', 8); go(hall('arch'), 4); go('flight', 4); go('flight', 4); go({ type: 'flight', turn: true }, 4); go('twist', 4); go('flight', 4);
// tag 636-652
go({ type: 'flight', turn: false }, 10); go(hall('ceiling'), 6);
// outro: home
go(hall('arch', { turn: false }), 6); go(hall('home', { turn: false }), 10, 0.55); hold(60);
const N_LOOP = OPS.find(o => SPECS[o.n]?.room === 'loop').n;
const N_PAINT = SPECS.findIndex(s => s.room === 'painted');
const N_LAND = SPECS.findIndex(s => s.room === 'landing');
const N_HOME = SPECS.findIndex(s => s.room === 'home');

// the camera, shot by shot (cut = a hard cut when the shot begins)
const SHOTS = [[0, 'intro'], [32, 'walk', 1], [96, 'craneA', 1], [128.5, 'craneB', 1], [143, 'climb'], [152, 'rise'],
  [160, 'gallop', 1], [192, 'chase', 1], [224, 'well', 1], [240, 'door', 1], [256, 'tilt', 1], [288.5, 'tiltB', 1], [303, 'climb'],
  [320, 'waltz', 1], [374, 'three', 1], [398, 'hit', 1], [400, 'landing', 1], [432, 'up'], [440, 'pen'], [508, 'reveal', 1],
  [516, 'pen', 1], [540, 'ground', 1], [572, 'slam', 1], [604, 'down', 1], [620, 'dbl', 1], [636, 'climb', 1], [646, 'rise'],
  [652, 'home', 1], [684, 'away']];
const shotAt = b => { let s = SHOTS[0]; for (const x of SHOTS) if (b >= x[0]) s = x; return s; };
const FAR = new Set(['intro', 'craneA', 'craneB', 'rise', 'tilt', 'tiltB', 'three', 'hit', 'slam', 'dbl', 'away', 'home']);

let DIR = null;
const PCOMP = [0, 0.5, 0.5, 0];   // the compensation rides two sides, so the other two visibly climb (a Penrose loop)    // the director: made by the bed, read by the section layers in the same frame

// ---------------------------------------------------------------- small helpers
const hits = (arr, t0, t1) => (arr || []).filter(x => x >= t0 - 1e-3 && x < t1);
function lastIdx(a, x) { let lo = 0, hi = a.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] <= x) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) { const x = i / 16; gr.addColorStop(x, `rgba(255,255,255,${Math.exp(-x * x * 9).toFixed(4)})`); }
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}
function lantern(looks) {
  const g = new THREE.Group();
  const frame = looks.basic('#2a1a10');
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(geo.box(0.035, 0.42, 0.035), frame); p.position.set(x * 0.13, 0, z * 0.13); g.add(p); }
  const top = new THREE.Mesh(geo.cone(0.22, 0.16, 4), frame); top.position.y = 0.29; top.rotation.y = Math.PI / 4; g.add(top);
  const base = new THREE.Mesh(geo.box(0.32, 0.04, 0.32), frame); base.position.y = -0.21; g.add(base);
  const ring = new THREE.Mesh(geo.torus(0.07, 0.015, 16, 6), frame); ring.position.y = 0.42; g.add(ring);
  const flame = new THREE.Mesh(geo.sphere(0.1, 12), looks.basic('#ffd27a')); flame.scale.set(1, 1.5, 1); g.add(flame);
  const pane = new THREE.Mesh(geo.box(0.25, 0.36, 0.25), looks.basic('#ffb347', { transparent: true, opacity: 0.35, depthWrite: false })); g.add(pane);
  g.userData.flame = flame;
  return g;
}
function topHat(looks) {
  const g = new THREE.Group();
  const crown = looks.mesh(geo.cyl(0.25, 0.27, 0.5, 24), 'kinetic-shells#hat'); crown.position.y = 0.3; g.add(crown);
  const brim = looks.mesh(geo.cyl(0.46, 0.46, 0.035, 32), 'kinetic-shells#hat'); brim.position.y = 0.05; g.add(brim);
  const band = new THREE.Mesh(geo.cyl(0.275, 0.275, 0.1, 24, true), looks.basic('#e0342c')); band.position.y = 0.12; g.add(band);
  return g;
}

// ---------------------------------------------------------------- the bed: the house, the walk, the camera
function house(ctx) {
  const { looks, beat, music } = ctx;
  const spb = beat.spb;
  const g = new THREE.Group();
  const m = makeMansion(ctx, { seed: 10, looks: LOOK, plan: n => SPECS[n] });
  g.add(m.group);
  // keyframes: beat -> distance along the path
  const KF = [[0, 0]];
  { let b = 0, d = 0; for (const o of OPS) { b += o.beats; if (!o.hold) d = m.dOf(o.n, o.kTo); KF.push([b, d]); } }
  const D = bt => { if (bt <= KF[0][0]) return KF[0][1]; for (let i = 1; i < KF.length; i++) if (bt < KF[i][0]) { const [b0, d0] = KF[i - 1], [b1, d1] = KF[i]; return lerp(d0, d1, (bt - b0) / (b1 - b0)); } const [bl, dl] = KF[KF.length - 1]; return dl + (bt - bl) * 0.25; };
  const Dt = t => D(beat.beat(t));
  const speed = t => (Dt(t + 0.2) - Dt(t - 0.2)) / 0.4;
  // the construction front: on every kick and hammer the path is built up to where the walker will be 3 beats later
  const HITS = [...(beat.ev.kick || []), ...(beat.ev.rim || [])].sort((a, b) => a - b);
  const F = i => (i < 0 ? Dt(0) + 0.5 : Dt(HITS[i] + 4 * spb) + 3.5);
  const front = t => { const i = lastIdx(HITS, t); if (i < 0) return F(-1); return lerp(F(i - 1), F(i), easeOut((t - HITS[i]) / 0.22)); };
  // the endless staircase, anchored on the landing where he sleeps
  const land = m.frame(m.dOf(N_LAND, 0.55));
  const mkPen = o => m.penrose({ origin: o, r: land.fwd, u: land.up, f: land.right.clone().negate(), view: land.fwd.clone().multiplyScalar(-0.95).add(land.up.clone().multiplyScalar(0.85)).add(land.right.clone().multiplyScalar(0.95)), n: 7, rise: 0.42, run: 0.78, w: 2.4, comp: PCOMP });
  let pen = mkPen(land.foot);
  pen = mkPen(land.foot.clone().sub(pen.slot(0).sub(land.foot)));
  const SHEP = (ctx.song.inst.shepard || []).map(r => r[0]).filter(x => x < beat.time(TB.last) - 0.01);
  const penJ = t => {                                   // a step per Shepard note; then one a beat in the last room
    const b = beat.beat(t);
    if (b < TB.turn) return 0;
    const i = lastIdx(SHEP, t);
    if (b < TB.last) { if (i < 0) return 0; const dur = (i + 1 < SHEP.length ? SHEP[i + 1] : beat.time(TB.last)) - SHEP[i]; return i + easeOut(clamp((t - SHEP[i]) / Math.min(0.22, dur))); }
    return SHEP.length + (b - TB.last) * 0.75;
  };
  const roll = b => {                                   // a quarter turn of gravity on each key change, home again at the end
    let r = 0;
    for (const [k, to] of [[TB.r1, 1], [TB.r2, 2], [TB.r3, 3], [TB.c3 - 4, 4]]) r = Math.max(r, b >= k ? (to - 1) + easeInOut((b - k) / (k === TB.c3 - 4 ? 4 : 1.2)) : 0);
    return r * Math.PI / 2;
  };

  // the walker (the seeker's lantern) and the hat (him), at time t
  const loopU = b => clamp((b - 226) / 12);
  function walker(t) {
    const b = beat.beat(t);
    if (b >= TB.turn && b < TB.c3) { const a = pen.at(penJ(t)); a.eye = a.foot.clone().addScaledVector(a.up, 1.7); a.pen = true; return a; }
    const d = Dt(t), f = m.frame(d);
    if (b >= 224 && b < 240 && f.n === N_LOOP) {        // three times round the hallway
      const s = m.seg(N_LOOP), th = loopU(b) * Math.PI * 2 * 3 + (b < 226 ? 0 : 0), R = 1.7;
      const lp = (a, out) => out.copy(s.A).addScaledVector(s.rv, Math.sin(a) * R).addScaledVector(s.fv, m.C / 2 - Math.cos(a) * R);
      if (b >= 226 && b < 238) { f.foot = lp(th, V3()); f.fwd = lp(th + 0.2, V3()).sub(f.foot).normalize(); f.right = V3().crossVectors(f.up, f.fwd); f.eye = f.foot.clone().addScaledVector(f.up, 1.7); }
      f.loop = { center: s.A.clone().addScaledVector(s.fv, m.C / 2), th, lp };
    }
    f.d = d;
    return f;
  }

  // ---- props
  const lamp = lantern(looks); g.add(lamp);
  const hat = topHat(looks); g.add(hat);
  const tex = glowTex();
  const dragon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ff9a4a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
  g.add(dragon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffcf80', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }));
  g.add(halo);
  // the four leads, each hopping up a stair in its own gravity: chip/pluck (under the flights, upside down),
  // talker (the sideways stair on a hall's wall), screamer (the next flight, upright)
  const HOP = [
    { inst: 'morphbass2', which: 'under', make: () => new THREE.Mesh(geo.box(0.42, 0.42, 0.42), looks.basic('#ff4f9a')), alt: () => new THREE.Mesh(geo.sphere(0.25, 16), looks.basic('#fff0a8')) },
    { inst: 'morphbass3', which: 'wall', make: () => new THREE.Mesh(geo.cyl(0.24, 0.24, 0.36, 18), looks.basic('#34e0c2')) },
    { inst: 'morphbass4', which: 'main', make: () => new THREE.Mesh(geo.cone(0.26, 0.55, 18), looks.basic('#ffa21f')) },
  ];
  for (const h of HOP) { h.mesh = h.make(); g.add(h.mesh); if (h.alt) { h.mesh2 = h.alt(); g.add(h.mesh2); } }
  function hopper(h, t, f, fr, vis) {
    h.mesh.visible = false; if (h.mesh2) h.mesh2.visible = false;
    if (vis <= 0.01 || f.pen) return;
    const last = music.last(h.inst, t);
    if (!last || t - last.t > 6) return;
    // which stair: the nearest of its kind around the walker, built already
    let n = -1;
    const want = h.which === 'wall' ? 'hall' : 'flight';
    const order = h.which === 'main' ? [1, 2, 3, 4] : [0, 1, -1, 2, -2, 3];
    for (const o of order) { const s = m.seg(Math.max(0, f.n + o)); if (s.type === want && s.d0 + 2 < fr && (h.which !== 'wall' || (s.room !== 'home' && s.room !== 'landing' && s.room !== 'loop'))) { n = s.n; break; } }
    if (n < 0) return;
    const r = music.range(h.inst), stepOf = midi => (midi - r.lo) / Math.max(1, r.hi - r.lo);
    const prev = music.last(h.inst, last.t - 1e-3);
    const a0 = m.stepAt(n, h.which, 0); if (!a0) return;
    const cnt = a0.count;
    const i1 = Math.round(stepOf(last.midi) * (cnt - 1)), i0 = prev ? Math.round(stepOf(prev.midi) * (cnt - 1)) : i1;
    const p0 = m.stepAt(n, h.which, i0), p1 = m.stepAt(n, h.which, i1);
    const k = clamp((t - last.t) / 0.13), arc = Math.sin(k * Math.PI) * (0.45 + 0.12 * Math.abs(i1 - i0));
    const squash = 1 + 0.35 * Math.exp(-(t - last.t - 0.13) / 0.06) * (k >= 1 ? 1 : 0);
    const mesh = h.mesh2 && last.patch === 'pluck' ? h.mesh2 : h.mesh;
    mesh.visible = true;
    mesh.position.copy(p0.pos).lerp(p1.pos, easeInOut(k)).addScaledVector(p1.up, 0.27 + arc);
    mesh.quaternion.setFromUnitVectors(V3(0, 1, 0), p1.up);
    mesh.scale.set(squash, vis / squash, squash).multiplyScalar(HOPS);
  }

  let HOPS = 1.25;
  const sparks = ctx.kit.inst(geo.box(0.06, 0.06, 0.06), looks.basic('#ffe2a0'), 24); g.add(sparks);
  const RIMS = beat.ev.rim || [];
  let lastShot = '';
  const tmp = V3(), tmp2 = V3();

  const api = {
    m, pen, walker, Dt, front, speed, penJ, roll,
    group: g,
    update(t) {
      const b = beat.beat(t), sec = secAt(b), [sb, shot0, cut] = shotAt(b);
      let WELL = 0;
      const kick = beat.env('kick', t, 0.12), snare = beat.env('snare', t, 0.12);
      const w = walker(t), inPen = !!w.pen;
      const fr = front(t);
      // ---------------- the camera
      let shot = shot0, cam = null, rate = 4, scrim = 0.3, sight = false, reach = 3, fog = 0.026, density = 1;
      const R = (mode, o) => {
        const r = m.rig(w.d, mode, o);
        if (mode === 'crane') {                          // the walker sits in the right third, clear of the stacked chorus words
          const fw = r.target.clone().sub(r.pos), rt = V3().crossVectors(fw, r.up).normalize(), h = fw.length() * Math.tan(r.fov * Math.PI / 360);
          r.target.addScaledVector(rt, -h * 0.95 * (o?.flip ? -1 : 1)).addScaledVector(r.up, h * 0.15);
        }
        return r;
      };
      const far = FAR.has(shot);
      if (inPen) {
        const j = penJ(t), V = pen.view, U = land.up, ax = pen.axis(j).addScaledVector(U, 1.5);
        const rl = roll(b), up = U.clone().applyAxisAngle(V, rl);
        const echo = sec.name === 'r2' ? 1 : 0;
        if (shot === 'reveal') {                         // STAIRS: the whole endless stair at once
          const S = V3().crossVectors(V, U).normalize(), k = easeOut((b - TB.stairs) / 8);
          cam = { pos: ax.clone().addScaledVector(S, lerp(70, 95, k)).addScaledVector(V, -pen.lift * 1.6).addScaledVector(U, 6), target: ax.clone().addScaledVector(V, -pen.lift * 1.9), up: U, fov: 30 };
          rate = 3;
        } else if (shot === 'up') {                     // "Up we go!": rising from the landing to the axis of the stair
          const k = easeInOut((b - TB.turn) / 8);
          const p0 = land.foot.clone().addScaledVector(land.right, -6).addScaledVector(land.up, 2.4).addScaledVector(land.fwd, -3);
          const p1 = ax.clone().addScaledVector(V, 80);
          cam = { pos: p0.lerp(p1, k), target: land.foot.clone().addScaledVector(land.up, 1).lerp(ax, k), up: U, fov: lerp(50, 9, k) };
          rate = 2.5;
        } else {
          const dist = echo ? lerp(80, 46, smooth(TB.r2, TB.r2 + 6, b)) * (1 - 0 * b) : sec.name === 'last' ? 95 : 80;
          cam = { pos: ax.clone().addScaledVector(V, dist), target: ax, up, fov: 2 * Math.atan(6.8 / dist) * 180 / Math.PI };
          rate = 6;
        }
        scrim = 0.25; fog = sec.name === 'last' ? 0.006 : 0.0055;
        if (shot === 'up') fog = lerp(0.02, 0.0055, smooth(TB.turn, TB.turn + 8, b));
        if (shot === 'reveal') fog = 0.006;
      } else if (shot === 'intro') {
        const k = clamp(b / 32);
        cam = R('crane', { dist: lerp(78, 44, easeOut(k)), fov: 18, orbit: lerp(-0.9, 0.1, k), y: lerp(1.3, 0.8, k) }); rate = 3; reach = 4; sight = true; fog = 0.011;
      } else if (shot === 'ground' && b < TB.slam - 4) {   // the ground floor: looking up from the boards at a house grown bigger
        const k = clamp((b - TB.c3) / 28);
        cam = { pos: w.foot.clone().addScaledVector(w.fwd, -6.5 + 2 * k).addScaledVector(w.up, 0.5 + 0.08 * kick).addScaledVector(w.right, 2.2), target: w.foot.clone().addScaledVector(w.up, 5 + 2 * k).addScaledVector(w.fwd, 5), up: w.up, fov: 74 };
        rate = 4; sight = true; reach = 4; fog = 0.016; scrim = 0.3;
      } else if (shot === 'walk' || shot === 'ground') {
        const s = w.seg, k = w.k;
        let gl = 0, pitch = shot === 'ground' ? 0.9 + 0.6 * beat.env('clap', t, 0.2) : -0.15;
        if (s.type === 'hall' && ['sky', 'down', 'swap', 'bath', 'window', 'painted', 'chandelier', 'drop', 'ceiling'].includes(s.room)) {
          const g0 = Math.sin(clamp(k * 1.4 + 0.12) * Math.PI);
          if (s.room === 'sky') pitch += 2.6 * g0; else gl = s.side * g0 * (s.room === 'swap' || s.room === 'down' || s.room === 'bath' ? 6.5 : 4.5);
          if (s.room === 'swap' || s.room === 'bath') pitch -= 0.8 * g0;
        }
        let tubK = 0;
        if (s.type === 'hall' && s.room === 'bath') {   // stop and look at the bath for the whole line
          tubK = smooth(80, 81.5, b) * (1 - smooth(88.5, 90, b));
          gl *= 1 - tubK; pitch = lerp(pitch, 0, tubK);
        }
        const bob = 0.05 * Math.abs(Math.sin(Math.PI * b)) * clamp(speed(t) / 2), shake = shot === 'ground' ? 0.06 * kick : 0;
        cam = { pos: w.eye.clone().addScaledVector(w.up, bob + shake), target: w.eye.clone().addScaledVector(w.fwd, 6).addScaledVector(w.right, gl).addScaledVector(w.up, pitch), up: w.up, fov: shot === 'ground' ? 72 : 64 };
        if (tubK > 0) {
          const s2 = w.seg, tub = s2.A.clone().addScaledVector(s2.rv, s2.side * (m.W / 2 + 1.95)).addScaledVector(s2.fv, m.C / 2).addScaledVector(s2.uv, 1.1);
          cam.pos.addScaledVector(w.fwd, -0.7 * tubK).addScaledVector(w.right, -s2.side * 1.3 * tubK).addScaledVector(w.up, 0.45 * tubK);
          cam.target.lerp(tub.addScaledVector(s2.uv, -0.35), tubK); cam.fov = lerp(64, 52, tubK);
        }
        rate = 7; scrim = 0.28; fog = shot === 'ground' ? 0.02 : 0.03; reach = shot === 'ground' ? 4 : 3;
      } else if (shot === 'craneA' || shot === 'craneB') {
        cam = R('crane', { dist: 48, fov: 19, orbit: (shot === 'craneB' ? Math.PI / 2 : 0) + (b - 96) * 0.006 }); rate = 3; reach = 4; sight = true; fog = 0.011; scrim = 0.36;
      } else if (shot === 'tilt' || shot === 'tiltB') {
        cam = R('crane', { dist: 46, fov: 20, worldUp: false, orbit: (shot === 'tiltB' ? Math.PI : 0) + (b - 256) * 0.012, y: shot === 'tiltB' ? 1.5 : 0.82 }); rate = 3; reach = 4; sight = true; fog = 0.011; scrim = 0.36;
      } else if (shot === 'climb') {
        cam = R('follow', { back: 4.5, height: 0.6, side: 0.9, fov: 60 });
        cam.target.addScaledVector(w.up, 2.2); rate = 4; fog = 0.022; scrim = 0.3; sight = true;
      } else if (shot === 'rise') {
        const k = easeOut((b - sb) / 8);
        cam = R('crane', { dist: lerp(26, 62, k), fov: 20, orbit: 0.6 + k * 0.4, y: lerp(0.5, 1.1, k) }); rate = 2.5; reach = 4; sight = true; fog = 0.011;
      } else if (shot === 'gallop' || shot === 'dbl' && false) {
        const lc = music.last('morphbass2', t), lt = music.last('morphbass3', t), sgn = (lc?.t ?? 0) >= (lt?.t ?? 0) ? 1 : -1;
        shot = 'gallop' + sgn;
        cam = { pos: w.foot.clone().addScaledVector(w.right, sgn * 12).addScaledVector(w.up, 2.2 - sgn * 0.6), target: w.foot.clone().addScaledVector(w.up, sgn > 0 ? 1.2 : -0.6).addScaledVector(w.fwd, 2), up: w.up, fov: 44 };
        rate = 9; sight = true; fog = 0.018;
      } else if (shot === 'chase') {
        cam = R('follow', { back: 6, height: 2.4, side: 1.5, fov: 56 }); rate = 4; fog = 0.026; sight = true;
      } else if (shot === 'well') {
        const c = w.loop ? w.loop.center : w.foot, s = m.seg(N_LOOP);
        cam = { pos: c.clone().addScaledVector(s.uv, 22).addScaledVector(s.fv, -0.01), target: c.clone(), up: s.fv, fov: 30 }; rate = 6; fog = 0.03; sight = true; density = 0; reach = 2; scrim = 0.42;
        WELL = 1;
        if (b >= 226 && b < 238.5) ctx.post.trail = 0.86;
      } else if (shot === 'door') {
        const s = m.seg(N_PAINT), door = s.A.clone().addScaledVector(s.fv, m.C / 2).addScaledVector(s.rv, s.side * (m.W / 2 + 0.3)).addScaledVector(s.uv, 1.3);
        const k = smooth(240, 250, b);                  // first person again, turning to the painted door he slipped through
        cam = { pos: w.eye.clone().addScaledVector(s.rv, -s.side * 0.6), target: w.eye.clone().addScaledVector(s.fv, 6 * (1 - k)).lerp(door.clone().addScaledVector(s.uv, 0.3), k * 0.9 + 0.1), up: s.uv, fov: 60 };
        rate = 3; fog = 0.022; sight = true;
      } else if (shot === 'waltz') {
        const bar = (b - TB.waltz) / 3, sway = Math.sin(bar * Math.PI * 2) * 0.22, orbit = (b - TB.waltz) * 0.02;
        const dir = w.right.clone().multiplyScalar(Math.cos(orbit + sway)).addScaledVector(w.fwd, Math.sin(orbit + sway));
        cam = { pos: w.foot.clone().addScaledVector(dir, 8).addScaledVector(w.up, 6.5 + Math.sin(bar * Math.PI) * 0.4), target: w.foot.clone().addScaledVector(w.up, 0.6), up: w.up.clone().applyAxisAngle(w.fwd, sway * 0.25), fov: 48 };
        rate = 3; fog = 0.04; scrim = 0.25; sight = true;
      } else if (shot === 'three' || shot === 'hit') {
        const bar = Math.floor((b - TB.wdrop) / 3);
        shot = 'three' + bar;
        cam = R('crane', { dist: 40, fov: 22, orbit: bar * Math.PI * 2 / 3, y: 0.7 + 0.4 * (bar % 2) }); rate = 3; reach = 4; sight = true; fog = 0.012;
        if (b >= TB.hit) { shot = 'hit'; cam = R('crane', { dist: 40, fov: 22, orbit: 0.4 }); }
      } else if (shot === 'landing') {
        const sd = m.side(N_LAND);
        cam = { pos: w.foot.clone().addScaledVector(w.right, -sd * 2.2).addScaledVector(w.up, 3.4).addScaledVector(w.fwd, -2.6), target: w.foot.clone().addScaledVector(w.right, sd * 0.7).addScaledVector(w.up, 0.2).addScaledVector(w.fwd, 1.0), up: w.up, fov: 44 };
        rate = 2; fog = 0.05; scrim = 0;
      } else if (shot === 'slam') {
        cam = R('crane', { dist: 58, fov: 22, orbit: -0.5 + (b - TB.slam) * 0.03, y: 0.95 }); rate = 3; reach = 4; sight = true; fog = 0.01; scrim = 0.38;
      } else if (shot === 'down') {
        cam = R('well', { height: 15, fov: 58 }); cam.pos.addScaledVector(w.fwd, -4); rate = 5; fog = 0.02; scrim = 0.35; sight = true; density = 0.6;
      } else if (shot === 'dbl') {
        const bar = Math.floor((b - 620) / 4), md = bar % 4;
        shot = 'dbl' + bar;
        cam = md === 0 ? R('crane', { dist: 40, fov: 22, orbit: bar }) : md === 1 ? R('side', { dist: 10, height: 2 }) : md === 2 ? R('crane', { dist: 44, fov: 20, worldUp: false, orbit: bar + 2 }) : R('follow', { back: 5, height: 1.5 });
        rate = 9; sight = md === 0 || md === 2; reach = sight ? 4 : 3; fog = sight ? 0.012 : 0.024; scrim = 0.38;
      } else if (shot === 'home' || shot === 'away') {
        const s = m.seg(N_HOME), c = s.A.clone().addScaledVector(s.fv, m.C / 2).addScaledVector(s.uv, 1.5);
        const k = easeInOut(clamp((b - TB.outro) / 58)), dist = lerp(6.5, 70, k * k);
        const dir = s.fv.clone().multiplyScalar(1).addScaledVector(s.uv, lerp(0.15, 0.9, k)).addScaledVector(s.rv, lerp(0.1, 0.9, k)).normalize();
        cam = { pos: c.clone().addScaledVector(dir, dist), target: c, up: s.uv, fov: lerp(40, 24, k) };
        rate = 2.2; sight = true; reach = 4; fog = lerp(0.03, 0.009, k); scrim = 0.2;
      }
      if (!cam) cam = R('walk');
      if (shot !== lastShot) { if (cut || shot.startsWith('gallop') || shot.startsWith('three') || shot.startsWith('dbl') || shot === 'hit') ctx.cam.cut(); lastShot = shot; }
      ctx.cam.want(cam.pos, cam.target, cam.fov, rate, cam.up);
      // ---------------- the house
      const quiet = ctx.quiet || 0, almost = ctx.almost || 0;
      let decor = 1;
      if (sec.name === 'intro') decor = smooth(0, 26, b);
      if (sec.kind === 'bridge' || sec.name === 'hit') decor = 1 - smooth(400, 404, b);
      if (sec.name === 'c3') decor = smooth(540, 541.5, b);
      const fullFr = sec.kind === 'outro' ? Math.max(fr, m.dOf(N_HOME, 1) + 2) : fr;
      const tintK = sec.name === 'waltz' ? callTint(t) : 0;
      const breath = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / 7.2);
      const dPos = inPen ? pen.slot(penJ(t) + 16).addScaledVector(land.up, 4) : m.frame(fullFr + 26).foot.addScaledVector(w.up, 3);
      const common = { doors: 0.25 + 0.6 * beat.env('snare', t, 0.25), glow: (0.8 + 0.35 * music.env('banjo', t, 0.15)) * (1 - 0.6 * quiet), bulbs: 0, chase: music.index('banjo', t) / 2,
        tint: tintK < 0 ? '#8fc8ff' : '#ff9a52', tintK: Math.abs(tintK), hot: dPos, hotK: (sec.name === 'r3' ? 0.9 : 0.35) * (0.6 + 0.4 * breath), hotR: 16,
        swing: sec.name === 'waltz' ? Math.sin((b - TB.waltz) / 3 * Math.PI * 2) * 0.32 : Math.sin(t * 1.3) * 0.05,
        swap: swapPhase(t), splash: splashK(t), nails: nails(t), lamp: smooth(660, 668, b) };
      const bulbsOn = b >= 224 && b < 240 ? 1 : ({ intro: smooth(6, 9, b), chorus: 1, drop: 1, ground: 0, outro: 0 }[sec.kind] ?? 0);
      common.bulbs = bulbsOn * (1 - quiet);
      if (inPen) {
        pen.update(penJ(t), { ...common, back: sec.name === 'r2' ? 3.2 : shot === 'reveal' ? 6 : 1.6, ahead: 9, bulbs: sec.name === 'last' ? 0 : 0.6,
          props: { window: smooth(TB.r1, TB.r1 + 2, b) * (1 - smooth(TB.r2, TB.r2 + 2, b)), echo: smooth(TB.r2, TB.r2 + 2, b) * (1 - smooth(TB.r3, TB.r3 + 2, b)), unbuilt: smooth(TB.r3, TB.r3 + 3, b) } });
      } else {
        m.update(w.d, { ...common, front: sec.kind === 'outro' ? fullFr : fr, decor, reach, escher: (b >= 236 && b < 256) || sec.kind === 'waltz' || sec.kind === 'bridge' || sec.name === 'hit' ? 0 : sec.kind === 'verse' ? 0.55 : 1,
          sight: sight ? cam.pos : null, cut: far ? 2.5 : undefined, density: Math.min(density, far ? 0.5 : sight ? 0.8 : 1) });
      }
      // ---------------- the lantern, the hat, the leads
      const walkCam = shot === 'walk' || shot === 'door' || (shot === 'ground' && b >= TB.slam - 4);
      const lp = w.foot.clone().addScaledVector(w.up, walkCam ? 1.02 : 1.05).addScaledVector(w.right, walkCam ? 0.72 : 0.32).addScaledVector(w.fwd, walkCam ? 1.25 : 0.25);
      const setDown = sec.kind === 'bridge' || sec.name === 'hit' ? smooth(399, 402, b) : 0;
      lp.lerp(w.foot.clone().addScaledVector(w.right, m.side(N_LAND) * 1.15).addScaledVector(w.fwd, 1.4).addScaledVector(w.up, 0.22), setDown);
      const sw = (Math.sin(b * Math.PI) * 0.18 * clamp(speed(t) / 2) + (sec.name === 'waltz' ? Math.sin((b - 320) / 3 * Math.PI * 2) * 0.25 : 0)) * (1 - setDown);
      lamp.position.copy(lp); lamp.quaternion.setFromUnitVectors(V3(0, 1, 0), w.up);
      lamp.rotateOnAxis(V3(0, 0, 1), sw);
      lamp.scale.setScalar(walkCam ? 0.55 : 1.15);
      lamp.userData.flame.scale.set(1, 1.5 + 0.2 * Math.sin(t * 19) + 0.3 * kick, 1);
      halo.position.copy(lp); halo.scale.setScalar((walkCam ? 0.9 : WELL ? 7 : 4.5) * (1 + 0.15 * Math.sin(t * 7))); halo.material.opacity = walkCam ? 0.07 : WELL ? 0.3 : 0.16;
      // the hat: always a few steps ahead, hopping on the beat (him, slipping away)
      let hv = 1, hp = null, hup = w.up;
      if (inPen) { const a = pen.at(penJ(t) + 5.5); hp = a.foot; hup = a.up; hv = sec.name === 'last' ? 1 - smooth(TB.last, TB.last + 4, b) : 1; }
      else if (w.loop && b >= 226 && b < 238) hp = w.loop.lp(w.loop.th + 1.9, V3());
      else if (sec.kind === 'bridge' || sec.name === 'hit') { hp = w.foot.clone().addScaledVector(w.right, m.side(N_LAND) * 1.7).addScaledVector(w.fwd, 2.3).addScaledVector(w.up, 0.2); hv = smooth(398, 401, b); }
      else {
        const gap = sec.name === 'v2' ? 3.2 : walkCam ? 5 : 3.6, dh = Math.min(w.d + gap, fr - 0.8);
        const f2 = m.frame(dh); hp = f2.foot; hup = f2.up;
        if (b >= 240 && b < 256) {                      // through the painted door, too late
          const s = m.seg(N_PAINT), door = s.A.clone().addScaledVector(s.fv, m.C / 2).addScaledVector(s.rv, s.side * (m.W / 2 + 0.4));
          const k = smooth(242.5, 244, b); hp.lerp(door, k); hv = 1 - smooth(244, 244.6, b) + smooth(258, 260, b) * 0;
          if (b >= 252) hv = 0;
        }
      }
      const hop = Math.abs(Math.sin(Math.PI * b)) * (sec.kind === 'bridge' ? 0 : 0.45) * (1 - (ctx.quiet || 0));
      hat.visible = hv > 0.02 && !(walkCam && w.d < 1) && !(shot === 'landing' && b > 403 && false);
      hat.position.copy(hp).addScaledVector(hup, (sec.kind === 'bridge' ? 0 : 0.12) + hop);
      hat.quaternion.setFromUnitVectors(V3(0, 1, 0), hup);
      if (sec.kind === 'bridge') hat.rotateOnAxis(V3(1, 0, 0), 1.45);                // set down on its side, beside the coat
      hat.scale.setScalar(hv * (walkCam ? 0.75 : sec.kind === 'bridge' ? 0.7 : 1.25) * (1 + 0.15 * beat.env('kick', t, 0.08)));
      const hopVis = ({ intro: smooth(8, 10, b), chorus: 1, drop: 1, waltz: 0.7, ground: 0, verse: 0, outro: 0 }[sec.kind] ?? 0) * (1 - quiet);
      HOPS = far || shot.startsWith('three') ? 2.1 : 1.3;
      for (const h of HOP) hopper(h, t, w, fr, hopVis);
      // the dragon: the unbuilt room ahead, always ahead; felt as a breath of warmth through the fog
      const dv = sec.kind === 'bridge' ? 0.15 : sec.name === 'r3' ? 1 : sec.kind === 'outro' ? 0.8 : 0.55;
      dragon.position.copy(dPos);
      dragon.scale.setScalar((inPen ? 20 : 15) * (0.8 + 0.35 * breath));
      dragon.material.opacity = dv * (0.06 + 0.1 * breath) * (1 - 0.7 * almost);
      // sparks where the hammers land
      const ri = lastIdx(RIMS, t);
      const sk = ri >= 0 ? clamp((t - RIMS[ri]) / 0.4) : 1;
      if (sk < 1 && !inPen && sec.kind !== 'bridge' && sec.kind !== 'outro') {
        const sp = m.frame(fr - 0.6).foot;
        for (let i = 0; i < 24; i++) {
          const a = hash(ri * 31 + i) * Math.PI * 2, el = hash(ri * 17 + i * 3) * 1.2, v = 1.5 + hash(i * 7 + ri) * 2;
          tmp.set(Math.cos(a) * Math.cos(el), Math.sin(el) + 0.3, Math.sin(a) * Math.cos(el)).multiplyScalar(v * sk);
          sparks.put(i, sp.x + tmp.x, sp.y + tmp.y - 2.5 * sk * sk + 0.3, sp.z + tmp.z, i, i * 2, 0, (1 - sk) * 1.5);
        }
      } else for (let i = 0; i < 24; i++) sparks.hide(i);
      sparks.done();
      // ---------------- light, backdrop, words
      ctx.textLock = 1;
      ctx.post.scrim = scrim * (1 - 0.6 * quiet);
      if (walkCam) ctx.light.copy(lp).addScaledVector(w.up, 0.6).addScaledVector(w.fwd, -0.4);
      else if (shot === 'landing') ctx.light.copy(lp).addScaledVector(w.up, 1.2).addScaledVector(w.right, -m.side(N_LAND) * 1.5);
      else { ctx.light.copy(cam.pos).lerp(lp, 0.62).addScaledVector(cam.up || w.up, 5); }
      ctx.fog = fog;
      const BG = { intro: '#0f0c14', verse: '#120d0b', chorus: '#0b0d1c', drop: '#08070f', waltz: '#150e18', hit: '#000000', bridge: '#040406', turn: '#0a0f24', last: '#04060e', ground: '#0e0b0a', outro: '#0d0a10' };
      const bgc = new THREE.Color(BG[sec.kind] || '#0c0c10');
      bgc.lerp(new THREE.Color('#2a1206'), 0.12 * dv * breath);
      ctx.bg = bgc;
      DIR = api; api.w = w; api.lp = lp; api.cam = cam; api.shot = shot; api.sec = sec; api.fr = fr;
    },
    dispose() { m.dispose(); tex.dispose(); dragon.material.dispose(); halo.material.dispose(); DIR = null; },
  };
  // pure helpers that read the music
  const SWAPS = [75, 76, 77, 78, 79].map(x => beat.time(x));
  function swapPhase(t) { let s = 0; for (const x of SWAPS) s += easeInOut((t - x) / 0.32); return s; }
  function splashK(t) { const x = beat.time(80 + 4.5); return t >= x ? Math.max(0, 1 - (t - x) / 1.2) : 0; }
  const NAILT = [...hits(RIMS, beat.time(400), beat.time(432)), ...(ctx.music.notes('glock').map(r => r[0]).filter(x => x >= beat.time(426) && x < beat.time(432)))].sort((a, b) => a - b);
  function nails(t) { let s = 0; for (const x of NAILT) s += clamp((t - x) / 0.15); return s; }
  const CALLS = [[336, 1], [348, -1], [360, 1]].map(([bb, s]) => [beat.time(bb), s]);
  function callTint(t) { let v = 0; for (const [x, s] of CALLS) if (t >= x - 0.1) v = s * clamp((t - x + 0.1) / 0.5) * (1 - smooth(x + 4.4, x + 4.8, t) * 0.5); return v * 0.7; }
  return api;
}

// ---------------------------------------------------------------- section layers (props of each section, behind the words)
// intro: the ringmaster's spotlight on the doorstep while the house assembles
function ringmaster(ctx) {
  const g = new THREE.Group();
  // (a light cone read as a solid grey shape through the linear->display pass: the ring and the halo carry the spotlight)
  const ring = new THREE.Mesh(geo.ring(2.6, 3.2, 64), ctx.looks.basic('#ffe2a8', { transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
  g.add(ring);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const w = DIR.w, b = ctx.beat.beat(t), fade = (1 - smooth(26, 32, b)) * info.in;
    ring.position.copy(w.foot).addScaledVector(w.up, 0.04); ring.quaternion.setFromUnitVectors(V3(0, 0, 1), w.up);
    ring.material.opacity = 0.12 * fade;
    ctx.post.flash = Math.max(ctx.post.flash, 0.35 * Math.exp(-(t - ctx.beat.time(8)) / 0.15) * (t >= ctx.beat.time(8) ? 1 : 0));
    if (b >= 31 && b < 32) ctx.post.dim = Math.max(ctx.post.dim, 0.6 * smooth(31, 31.5, b));   // one beat of silence before the verse
  } };
}
// verse 1: the house tour, first person: dust in the lantern light, the leads answering each line
function tour(ctx) {
  const N = 90, g = new THREE.Group();
  const motes = ctx.kit.inst(geo.sphere(0.012, 6), ctx.looks.basic('#ffe3b0'), N); g.add(motes);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const w = DIR.w, lp = DIR.lp;
    for (let i = 0; i < N; i++) {
      const a = hash(i) * 6.283, r = 0.3 + hash(i * 3.1) * 2.2, y = (hash(i * 7.3) - 0.3) * 2.4 + Math.sin(t * 0.3 + i) * 0.2;
      const p = lp.clone().addScaledVector(w.right, Math.cos(a + t * 0.05) * r).addScaledVector(w.fwd, Math.sin(a + t * 0.05) * r + 1).addScaledVector(w.up, y);
      motes.put(i, p.x, p.y, p.z, 0, 0, 0, info.in * (1 - info.out) * (0.6 + hash(i * 5) * 0.8));
    }
    motes.done();
  } };
}
// choruses: confetti falling in three gravities at once (bread and games, and the Escher print)
function confetti(ctx, span) {
  const N = 100, g = new THREE.Group();
  const cols = ['#ff4f6a', '#ffd24f', '#4fc8ff', '#ffffff', '#8cff7a'];
  const parts = cols.map(c => { const m = ctx.kit.inst(geo.box(0.16, 0.02, 0.1), ctx.looks.basic(c, { side: THREE.DoubleSide }), N / cols.length); g.add(m); return m; });
  const AXES = [V3(0, -1, 0), V3(-1, 0, 0), V3(0, 0, -1)];
  return { group: g, update(t, info) {
    if (!DIR) return;
    const c = DIR.w.foot, k = info.in * (1 - info.out), kick = ctx.beat.env('kick', t, 0.2);
    for (let i = 0; i < N; i++) {
      const m = parts[i % cols.length], idx = Math.floor(i / cols.length), ax = AXES[i % 3];
      const life = 5, ph = (t / life + hash(i * 1.7)) % 1;
      const o = V3((hash(i * 2.3) - 0.5) * 22, (hash(i * 4.1) - 0.5) * 22, (hash(i * 6.7) - 0.5) * 22);
      o.addScaledVector(ax, -o.dot(ax)).addScaledVector(ax, (ph - 0.5) * -22);
      const x = c.x + o.x, y = c.y + o.y, z = c.z + o.z;
      m.put(idx, x, y, z, t * 3 + i, t * 2.1 + i * 0.7, 0, k * (1 + 0.5 * kick) * 1.4);
    }
    parts.forEach(p => p.done());
  } };
}
// drops: the duel, as speed in the lens
function gallop(ctx) {
  return { group: new THREE.Group(), update(t, info) {
    const kick = ctx.beat.env('kick', t, 0.1);
    ctx.post.zoom = Math.max(ctx.post.zoom, 0.35 * kick * info.in * (1 - info.out));
    ctx.post.aberration = Math.max(ctx.post.aberration, 0.25 * kick);
  } };
}
// verse 2: the promise, folded small, hanging under the lantern; the chase
function promise(ctx) {
  const g = new THREE.Group();
  const note = new THREE.Mesh(geo.box(0.22, 0.015, 0.16), ctx.looks.basic('#f4ecd8')); g.add(note);
  const fold = new THREE.Mesh(geo.box(0.22, 0.015, 0.16), ctx.looks.basic('#e6dcc4')); g.add(fold);
  const str = new THREE.Mesh(geo.box(0.008, 0.3, 0.008), ctx.looks.basic('#3a2a20')); g.add(str);
  const NT = 90, trail = ctx.kit.inst(geo.sphere(0.16, 10), ctx.looks.basic('#ffc66a'), NT); g.add(trail);
  const htrail = ctx.kit.inst(geo.sphere(0.13, 8), ctx.looks.basic('#ff4a3a'), NT); g.add(htrail);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const b = ctx.beat.beat(t), w = DIR.w, lp = DIR.lp;
    const show = smooth(193, 195, b) * (1 - smooth(243.5, 244.5, b));       // gone with him through the painted door
    g.visible = show > 0.01;
    const sw = Math.sin(t * 3) * 0.3;
    str.position.copy(lp).addScaledVector(w.up, -0.38); str.quaternion.setFromUnitVectors(V3(0, 1, 0), w.up);
    note.position.copy(lp).addScaledVector(w.up, -0.56).addScaledVector(w.fwd, Math.sin(sw) * 0.08);
    note.quaternion.setFromUnitVectors(V3(0, 1, 0), w.fwd); note.rotateZ(sw);
    fold.position.copy(note.position).addScaledVector(w.up, -0.01); fold.quaternion.copy(note.quaternion); fold.rotateX(0.5 + 0.2 * Math.sin(t * 2));
    for (const o of [note, fold, str]) o.scale.setScalar(show);
    // three times round the hallway: the laps drawn in light (the lantern gold, the hat red, just ahead of it)
    const lapK = smooth(226, 227, b) * (1 - smooth(238, 240, b));
    for (let i = 0; i < NT; i++) {
      const tt = t - i * 0.03, ww = DIR.walker(tt), lp2 = ww.loop && ctx.beat.beat(tt) >= 226 && ctx.beat.beat(tt) < 238;
      const f = lapK * (1 - i / NT) * (lp2 ? 1 : 0);
      if (f <= 0.01) { trail.hide(i); htrail.hide(i); continue; }
      const p = ww.foot.clone().addScaledVector(ww.up, 1.05), hp = ww.loop.lp(ww.loop.th + 1.9, V3()).addScaledVector(ww.up, 0.4);
      trail.put(i, p.x, p.y, p.z, 0, 0, 0, f * 1.4); htrail.put(i, hp.x, hp.y, hp.z, 0, 0, 0, f * 1.2);
    }
    trail.done(); htrail.done();
    if (b >= 251.5 && b < 253) ctx.post.aberration = Math.max(ctx.post.aberration, 0.6 * Math.exp(-(b - 251.5) * 2));   // too late!
  } };
}
// the waltz: Hollis's scarf, the question tied in it, trailing behind the lantern
function scarf(ctx) {
  const N = 22, g = new THREE.Group();
  const bits = ctx.kit.inst(geo.box(0.1, 0.02, 0.16), ctx.looks.mat('egg-tempera'), N); g.add(bits);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const k = info.in * (1 - info.out);
    for (let i = 0; i < N; i++) {
      const tt = t - i * 0.05, w = DIR.walker(tt);
      const p = DIR.lp.clone().sub(DIR.w.foot).add(w.foot).addScaledVector(w.up, -0.15 - i * 0.02 + Math.sin(tt * 4 + i * 0.4) * 0.08).addScaledVector(w.fwd, -0.1 - i * 0.07);
      bits.put(i, p.x, p.y, p.z, Math.sin(tt * 3 + i), i * 0.3, 0, k * (1 - i / N * 0.4));
    }
    bits.done();
  } };
}
// the landing: the house goes still and nearly empty; the stop-time hits breathe once a bar
function landing(ctx) {
  return { group: new THREE.Group(), update(t, info) {
    const b = ctx.beat.beat(t), bar = ctx.beat.env('kick', t, 0.5);
    ctx.post.vignette = 0.55; ctx.post.sat = 0.85;
    ctx.post.dim = Math.max(ctx.post.dim, 0.15 * (1 - bar) * smooth(400, 404, b));
    if (b < 400.2) ctx.post.flash = Math.max(ctx.post.flash, 0);
  } };
}
// the hit: "Hup!", one chord, then silence
function hup(ctx) {
  return { group: new THREE.Group(), update(t) {
    const b = ctx.beat.beat(t);
    ctx.post.flash = Math.max(ctx.post.flash, 0.6 * Math.exp(-(b - 398) * 3));
    ctx.post.dim = Math.max(ctx.post.dim, 0.7 * smooth(398.6, 399.8, b));
  } };
}
// the Turn: a hammer with no one holding it, building toward me (a step per Shepard note); the echoes answer
function endless(ctx) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(geo.box(0.42, 0.2, 0.2), ctx.looks.basic('#d8d4cc')); const handle = new THREE.Mesh(geo.box(0.07, 0.7, 0.07), ctx.looks.basic('#8a5a32'));
  const hammer = new THREE.Group(); head.position.y = 0.72; handle.position.y = 0.36; hammer.add(head, handle); g.add(hammer);
  const echoes = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#bfe2ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); g.add(s); return s; });
  const SH = (ctx.song.inst.shepard || []).map(r => r[0]);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const b = ctx.beat.beat(t), pen = DIR.pen, j = DIR.penJ(t);
    const a = pen.at(j + 9.2), i = lastIdx(SH, t), k = i >= 0 ? clamp((t - SH[i]) / 0.18) : 1;
    hammer.visible = b >= 440 && b < 516;
    hammer.position.copy(a.foot).addScaledVector(a.up, 0.2).addScaledVector(a.right, 0.4);
    hammer.quaternion.setFromUnitVectors(V3(0, 1, 0), a.up);
    hammer.rotateOnAxis(V3(1, 0, 0), -1.2 + 1.2 * Math.sin(k * Math.PI * 0.5) * 1.0 + (k >= 1 ? -0.3 * Math.sin((t - SH[Math.max(0, i)]) * 8) * 0 : 0));
    hammer.scale.setScalar(1.6);
    // "it's still hollering back": the turns below light up one after another
    const e0 = ctx.beat.time(TB.r2 + 18);
    echoes.forEach((s, q) => {
      const tt = t - e0 - q * 0.45;
      s.position.copy(pen.at(j - pen.per * (q + 1)).foot).addScaledVector(a.up, 1.5);
      s.scale.setScalar(5 - q);
      s.material.opacity = b >= TB.r2 && b < TB.r3 ? 0.6 * (tt > 0 ? Math.exp(-tt * 1.4) : 0) + 0.25 * Math.exp(-(((t - ctx.beat.time(TB.r2 + 2 + q * 0.5)) / 0.4) ** 2)) : 0;
    });
    // STAIRS: the whole band on one note, a flash; the last room: everything holds its breath
    ctx.post.flash = Math.max(ctx.post.flash, 0.5 * Math.exp(-Math.max(0, b - TB.stairs) * 2.5) * (b >= TB.stairs ? 1 : 0));
    if (b >= TB.last && b < TB.c3) { ctx.post.sat = 0.55 + 0.4 * (ctx.almost || 0); ctx.post.vignette = 0.5; }
  } };
}
// chorus 3 a cappella: the ground floor stomps; dust rises off the boards on every stomp
function ground(ctx) {
  const N = 40, g = new THREE.Group();
  const dust = ctx.kit.inst(geo.sphere(0.05, 6), ctx.looks.basic('#d9c8a8', { transparent: true, opacity: 0.5, depthWrite: false }), N); g.add(dust);
  const K = (ctx.beat.ev.kick || []);
  return { group: g, update(t, info) {
    if (!DIR) return;
    const w = DIR.w, i = lastIdx(K, t), k = i >= 0 ? clamp((t - K[i]) / 0.7) : 1;
    for (let n = 0; n < N; n++) {
      const a = hash(n + i * 13) * 6.283, r = 0.6 + hash(n * 3 + i) * 2.5;
      const p = w.foot.clone().addScaledVector(w.fwd, 3 + Math.sin(a) * r).addScaledVector(w.right, Math.cos(a) * r).addScaledVector(w.up, k * (0.4 + hash(n) * 0.8));
      dust.put(n, p.x, p.y, p.z, 0, 0, 0, (1 - k) * info.in * (1 - info.out) * 1.5);
    }
    dust.done();
  } };
}
// the outro: the lamp is lit in one finished room; the words "home" huge; the house keeps going without us
function home(ctx) {
  return { group: new THREE.Group(), update(t, info) {
    const b = ctx.beat.beat(t);
    ctx.post.vignette = 0.4;
    ctx.post.dim = Math.max(ctx.post.dim, smooth(700, 710, b));
  } };
}

// ---------------------------------------------------------------- the shader score
function shadeScore(t, ctx) {
  const L = ctx.looks, bt = ctx.beat, mu = ctx.music, b = bt.beat(t), sec = secAt(b);
  const kick = bt.env('kick', t, 0.12), snare = bt.env('snare', t, 0.12), hat = bt.env('hat', t, 0.06);
  const chorus = sec.kind === 'chorus' || sec.kind === 'drop' || sec.kind === 'intro';
  const room = sec.name === 'r1' ? 1 : sec.name === 'r2' ? 2 : sec.name === 'r3' ? 3 : 0;
  const quiet = ctx.quiet || 0;
  const both = (id, fn) => { fn(L.P(id), 1); const v = LOOK_VARIANT[id]; if (v) fn(L.P(v), 1.3); };
  // marquetry (the stairs): coarse matte boards in the verses, fine glossy pumping veneer in the choruses;
  // in the Turn the veneers rotate a whole wood per key, and in the last room they keep cycling like the Shepard
  both('marquetry', (P, a) => {
    if (sec.kind === 'verse' || sec.kind === 'ground') P.set('uSize', 2.0).set('uGloss', 0.55).set('uRings', 4);
    else if (chorus) P.set('uSize', 4.6).set('uGloss', Math.min(1.6, (1.0 + 0.6 * kick) * a)).set('uRings', 6);
    else if (sec.kind === 'waltz') P.set('uSize', 3.0).set('uRings', 11).set('uShift', 0.5).set('uGloss', 0.9);
    else if (sec.kind === 'bridge') P.set('uSize', 1.6).set('uGloss', 0.25).set('uGrain', 1.4);
    else if (sec.kind === 'turn') P.set('uShift', (room * 0.25 + (b - 432) * 0.0) % 1).set('uSize', 3 + room * 0.6).set('uGloss', 1.2);
    else if (sec.kind === 'last') P.set('uShift', ((b - TB.last) / 24) % 1).set('uGloss', 0.35).set('uSize', 5);
    else if (sec.kind === 'outro') P.set('uSize', 2.4).set('uGloss', 1.1);
  });
  // reverse-rooms (the walls): lamp-lit rooms; in the choruses the perspective turns the wrong way and the lamps
  // pump on the hats; the waltz plays warmer and colder; the landing's rooms go dark; each key has more rooms
  both('reverse-rooms', P => {
    if (chorus) P.set('uReverse', -1).set('uLit', 0.45 + 0.5 * hat).set('uRooms', 3);
    else if (sec.kind === 'verse') P.set('uReverse', 1).set('uLit', 0.85).set('uRooms', 2);
    else if (sec.kind === 'waltz') P.set('uLit', 0.9).set('uHue', 0.08 + 0.12 * Math.max(0, -warmCold(t, ctx)));
    else if (sec.kind === 'bridge') P.set('uLit', 0.08);
    else if (sec.kind === 'turn') P.set('uRooms', 2 + room).set('uLit', 0.8);
    else if (sec.kind === 'ground') P.set('uRooms', 5).set('uLit', 0.6 + 0.4 * bt.env('clap', t, 0.2));
  });
  // lattice-beyond (the second walls): the endless scaffold drifts with the walk; coarse in verses, fine in choruses
  both('lattice-beyond', P => {
    const sp = DIR ? DIR.speed(t) : 0;
    P.set('uDrift', clamp(sp * 0.08, -1, 1));
    P.set('uCell', chorus ? 0.55 : sec.kind === 'turn' ? 0.8 + room * 0.25 : 1.4);
    P.set('uLamp', sec.kind === 'drop' ? 1 + 1.6 * kick : sec.kind === 'bridge' ? 0.2 : 1);
    if (sec.kind === 'last') P.set('uFrost', 0.7);
  });
  // impossible-weave (the rails): the straps slide on the snare in the choruses, still and coarse in the verses
  both('impossible-weave', P => {
    if (chorus) P.set('uScale', 4).set('uSlide', 0.3 * snare);
    else P.set('uScale', 1.9).set('uSlide', 0);
    if (sec.kind === 'waltz') P.set('uSlide', 0.2 * Math.sin((b - 320) / 3 * Math.PI * 2));
  });
  // bottomless-wells (the columns): the light at the bottom pulses with the sub (the bass is the house's own voice);
  // in the dragon's room it burns warm
  both('bottomless-wells', P => {
    P.set('uPulse', 0.4 + 3 * mu.env('morphbass', t, 0.25));
    if (sec.name === 'r3' || sec.kind === 'outro') P.color('uGlow', '#ff8a3a', 0.85);
    if (sec.kind === 'bridge') P.set('uPulse', 0.1).set('uFog', 0.8);
  });
  // varini-anamorph (the roofs): in the choruses the scattered paint snaps into rings from the crane's viewpoint
  both('varini-anamorph', P => {
    P.set('uFlat', chorus ? 1 : 0.35);
    if (chorus) P.set('uSize', 0.85 + 0.3 * kick);
  });
  // six-face-room (the doors): the room in the enamel turns on the snare in the choruses, idles in the verses
  both('six-face-room', P => { P.set('uSpeed', chorus ? 0.6 + 2.4 * snare : 0.3); P.set('uLitWall', chorus ? 0.7 : 0.3); });
  // kinetic-shells (his hat, and the letters in it): the globes spin with the screamer
  both('kinetic-shells', P => { P.set('uSpin', 0.3 + 2.4 * mu.env('morphbass4', t, 0.3)); P.set('uDots', chorus ? 0.3 : 0.17); });
  // the house's own colours, darker than the letters' so the words stay on top
  L.P('reverse-rooms#wall').color('uPlaster', '#6e5848', 0.75);
  L.P('lattice-beyond#wall2').set('uCell', chorus ? 1.2 : 2.2).set('uBeam', 0.035).color('uFrame', '#8a7660', 0.6);
  L.P('bottomless-wells#col').color('uStone', '#9a8a76', 0.6);
  L.P('six-face-room#door').color('uBody', '#c9a27a', 0.5);
  const hatP = L.P('kinetic-shells#hat'); hatP.set('uSpin', 0.4 + 2.5 * mu.env('morphbass4', t, 0.3));
  // the lens
  if (sec.kind === 'drop') ctx.post.aberration = Math.max(ctx.post.aberration, 0.3 * kick);
  if (sec.kind === 'turn') ctx.post.sat = 1 + 0.08 * room;
  ctx.post.grain = Math.max(ctx.post.grain, quiet * 0.1);
}
const LOOK_VARIANT = { 'marquetry': 'marquetry#step', 'reverse-rooms': 'reverse-rooms#wall', 'lattice-beyond': 'lattice-beyond#wall2', 'impossible-weave': 'impossible-weave#trim',
  'bottomless-wells': 'bottomless-wells#col', 'varini-anamorph': 'varini-anamorph#roof', 'six-face-room': 'six-face-room#door', 'kinetic-shells': null };
function warmCold(t, ctx) { const b = ctx.beat.beat(t); return b >= 360 ? 1 : b >= 348 ? -1 : b >= 336 ? 1 : 0; }

export default {
  shaders: { signature: 'marquetry', set: ['marquetry', 'impossible-weave', 'six-face-room', 'reverse-rooms', 'lattice-beyond', 'bottomless-wells', 'varini-anamorph', 'kinetic-shells'],
    extra: [...Object.values(LOOK).filter(x => !x.startsWith('#')), 'kinetic-shells#hat', 'egg-tempera'] },
  moments: {
    turn: { from: { beat: 432 }, to: { beat: 540 } },
    small: ['Some nights I sleep', 'the one part of the house'],
    almost: ['If I ever finish it'],
    hero: ['home'], dragon: ['dragon', 'lair'],
  },
  stretches: [null, null, null, null, null, null, null, null],
  bed: 'house',
  turn: 'endless',
  score: [
    { scene: 'ringmaster', from: { beat: 0 }, to: { beat: 32 } },
    { scene: 'tour', from: { beat: 32 }, to: { beat: 96 } },
    { scene: 'confetti', from: { beat: 96 }, to: { beat: 160 } },
    { scene: 'gallop', from: { beat: 160 }, to: { beat: 192 } },
    { scene: 'promise', from: { beat: 192 }, to: { beat: 256 } },
    { scene: 'confetti', from: { beat: 256 }, to: { beat: 319 } },
    { scene: 'scarf', from: { beat: 320 }, to: { beat: 374 } },
    { scene: 'gallop', from: { beat: 374 }, to: { beat: 398 } },
    { scene: 'hup', from: { beat: 398 }, to: { beat: 400 } },
    { scene: 'landing', from: { beat: 400 }, to: { beat: 432 } },
    { scene: 'ground', from: { beat: 540 }, to: { beat: 572 } },
    { scene: 'confetti', from: { beat: 572 }, to: { beat: 604 } },
    { scene: 'gallop', from: { beat: 604 }, to: { beat: 636 } },
    { scene: 'confetti', from: { beat: 636 }, to: { beat: 652 } },
    { scene: 'home', from: { beat: 652 }, to: { beat: 712 } },
  ],
  shade: shadeScore,
  scenes: { house, ringmaster, tour, confetti, gallop, promise, scarf, landing, hup, endless, ground, home },
  // the motif: a little flight of stairs that ends at a ceiling, with a lantern on the top step
  motif(ctx) {
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) { const s = ctx.looks.mesh(geo.box(0.6, 0.16, 0.22), 'marquetry'); s.position.set(0, 0.08 + i * 0.16, -i * 0.2); g.add(s); }
    const ceil = ctx.looks.mesh(geo.box(1.0, 0.06, 0.9), 'reverse-rooms'); ceil.position.set(0, 1.25, -0.9); g.add(ceil);
    const l = lantern(ctx.looks); l.scale.setScalar(0.6); l.position.set(0.12, 1.0, -1.0); g.add(l);
    g.position.y = -0.6;
    return g;
  },
};

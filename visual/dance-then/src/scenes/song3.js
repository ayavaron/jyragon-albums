// 3. Your Favorite Song: the throwaway against track seven; the song as weather over a crowd.
// Stretches: 0 intro (the afternoon window, the jiggling kettle, the breathing curtain) · 1 drop 1 (a crowd lifts its faces into smoke rings)
//            · 2 drop 2 (the house of windows unfolds, all but one) · 3 the gap in the Turn (the window, empty; the smoke unspools out)
//            · 4 outro (each figure snaps round to its own light).  Turn: one drone cylinder, its harmonics conveyed along it at 1/n.
// Bed: phone lights that fall like rain, freeze into a window, and pulse there in the chorus.
import * as THREE from 'three';
import { geo, inst, windowFrame } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, pulse, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };
const S = x => Math.max(0.001, x);
const spring = (x, w = 18, d = 7) => x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(w * x);
const ringOut = (x, w = 16, d = 5) => x <= 0 ? 0 : Math.exp(-d * x) * Math.sin(w * x);
const lastOf = (a, t) => { const i = lastIndex(a, t); return i < 0 ? -1e9 : a[i]; };
const Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), P = new THREE.Vector3(), SC = new THREE.Vector3();
// put an instance with a YXZ rotation (yaw, then pitch) and a non-uniform scale
function putYX(m, i, x, y, z, yaw, pitch, sx, sy = sx, sz = sx) {
  E.set(pitch, yaw, 0, 'YXZ'); Q.setFromEuler(E); P.set(x, y, z); SC.set(sx, sy, sz);
  M.compose(P, Q, SC); m.setMatrixAt(i, M);
}
// short-lived instanced sparks for a list of events {t, x, y, z, spd, up, s}; active ones packed into 0..count (pure in t)
function sparks(geom, mat, events, per, life, grav = 6, seed = 99) {
  const m = inst(geom, mat, Math.max(1, events.length * per));
  const R = rng(seed);
  const dirs = events.map(() => Array.from({ length: per }, () => { const a = R() * 6.283, e = R() * 1.3 - 0.25; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), 0.5 + R() * 0.9]; }));
  const times = events.map(e => e.t);
  m.update = (t, scale = 1) => {
    let k = 0;
    for (let i = lastIndex(times, t); i >= 0 && t - times[i] < life; i--) {
      const e = events[i], a = t - e.t, f = a / life, sp = e.spd ?? 3;
      for (const d of dirs[i]) m.put(k++, e.x + d[0] * sp * d[3] * a, e.y + d[1] * sp * d[3] * a + (e.up ?? 0) * a - 0.5 * grav * a * a, e.z + d[2] * sp * d[3] * a, a * 9, a * 7, 0, S((e.s ?? 1) * (1 - f) * scale));
    }
    m.count = k; m.done();
  };
  return m;
}
function bedRoom(ctx, t) {
  let v = 1;
  const spans = ctx.song.stretches.map(s => [s.t0, s.t1]);
  if (ctx.turn) spans.push(ctx.turn);
  for (const [a, b] of spans) if (t > a - 0.3 && t < b + 1.2) v = Math.min(v, Math.max(clamp((a - t) / 0.3), clamp((t - b - 0.8) / 0.4)));
  return v;
}

// ---------------------------------------------------------------- the afternoon room (intro, gap)
const WIN = { x: 0, y: 1.9, z: -2.5, w: 2.2, h: 2.5 };
function room(looks, { kettle = true, dusk = false } = {}) {
  const g = new THREE.Group();
  const frameId = looks.signature;
  const { x, y, z, w, h } = WIN, T = 0.25;
  const wallMat = looks.basic('#1c1620');
  const wall = (cx, cy, sw, sh) => { const m = new THREE.Mesh(geo.box(sw, sh, T), wallMat); m.position.set(cx, cy, z); g.add(m); };
  wall(-(w / 2 + 4), 3, 8, 8); wall(w / 2 + 4, 3, 8, 8);
  wall(0, (y - h / 2) / 2 - 1, w, y - h / 2 + 2); wall(0, (y + h / 2 + 7) / 2, w, 7 - y - h / 2);
  const fr = windowFrame(looks, frameId, w, h, 0.1); fr.position.set(x, y, z + 0.1); g.add(fr);
  const skyMat = new THREE.MeshBasicMaterial({ color: dusk ? '#3e2c40' : '#f6c47c' });
  const sky = new THREE.Mesh(geo.plane(30, 18), skyMat); sky.position.set(0, 3, -12); g.add(sky);
  const sun = new THREE.Mesh(geo.sphere(1.1, 24), looks.basic(dusk ? '#c98a6a' : '#fff1cf')); sun.position.set(1.8, dusk ? 0.9 : 3.6, -11); g.add(sun);
  const floor = new THREE.Mesh(geo.box(16, 0.2, 10), looks.floor(looks.at(3))); floor.position.set(0, -0.1, 2.5); g.add(floor);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4.5), new THREE.MeshBasicMaterial({ color: '#ffd59a', transparent: true, opacity: dusk ? 0.015 : 0.04, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.set(0.4, y - 0.7, z + 2.2); beam.rotation.x = 0.32; g.add(beam);
  const table = looks.mesh(geo.rbox(2.8, 0.12, 1.1, 0.04), looks.at(1)); table.position.set(0.2, 0.92, z + 0.75); g.add(table);
  for (const [lx, lz] of [[-1.1, -0.4], [1.5, -0.4], [-1.1, 0.4], [1.5, 0.4]]) { const l = looks.mesh(geo.box(0.08, 0.9, 0.08), looks.at(1)); l.position.set(lx, 0.45, z + 0.75 + lz); g.add(l); }
  let pot = null;
  if (kettle) {
    pot = new THREE.Group(); pot.position.set(0.75, 0.98, z + 0.75); g.add(pot);        // pivot at its base, so it squashes onto the table
    const body = looks.mesh(geo.teapot(0.32), looks.at(3)); body.position.y = 0.25; body.rotation.y = -0.4; pot.add(body);
  }
  const cg = new THREE.PlaneGeometry(1.5, 2.9, 14, 22);
  const rest = Float32Array.from(cg.attributes.position.array);
  const curtain = new THREE.Mesh(cg, looks.mat(looks.at(5)));
  curtain.position.set(x - w / 2 + 0.55, y - 0.1, z + 0.22); g.add(curtain);
  const rod = looks.mesh(geo.cyl(0.04, 0.04, w + 1.2, 12), frameId); rod.rotation.z = Math.PI / 2; rod.position.set(0, y + h / 2 + 0.25, z + 0.25); g.add(rod);
  // b: how far the curtain is drawn in; sway: a sideways swing that runs down to the hem
  const breathe = (b, t, sway = 0) => {
    const p = cg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const cx = rest[i * 3], cy = rest[i * 3 + 1];
      const down = clamp((1.45 - cy) / 2.9);
      p.array[i * 3 + 2] = down * down * (0.15 + 0.9 * b) + 0.08 * Math.sin(cx * 9 + t * 0.7) * (0.4 + down);
      p.array[i * 3] = cx + down * down * (0.25 * b + sway);
    }
    p.needsUpdate = true; cg.computeVertexNormals();
  };
  return { group: g, pot, curtain, breathe, beam, sky, skyMat, dispose() { cg.dispose(); beam.geometry.dispose(); beam.material.dispose(); skyMat.dispose(); } };
}

// ---------------------------------------------------------------- 0. intro: the afternoon window, the kettle, the breathing curtain
// Pairs: rigid frame / swelling curtain, still room / jiggling kettle and its steam, inside / outside.
function afternoon(ctx, span) {
  // motion: simmer and pop (the kettle shivers faster as each kick nears, then pops up and wobbles down)
  const { looks, beat } = ctx;
  const r = room(looks); const g = r.group;
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const bar0 = Math.round(beat.bar(span.t0));
  const big = k => { const b = Math.floor(beat.bar(k)) - bar0; return b % 4 === 3 || k > span.t1 - beat.spb * 4; };   // every 4th bar, and the last: the whistle
  const PUFF = 7, NP = kicks.length * PUFF;
  const steam = inst(geo.sphere(0.12, 12), looks.mat(looks.at(5)), Math.max(1, NP)); g.add(steam);
  const spout = V(0.75 + 0.42, 1.48, WIN.z + 0.95);
  const drops = sparks(geo.sphere(0.035, 6), looks.basic('#e8f4ff'), kicks.filter(big).map(k => ({ t: k, x: spout.x, y: spout.y, z: spout.z, spd: 1.8, up: 1.5, s: 1 })), 6, 0.6, 7);
  g.add(drops);
  const BR = beat.spb * 8;
  return {
    group: g,
    update(t, info) {
      const f = ((t - span.t0) / BR) % 1;
      const b = f < 0.45 ? easeInOut(f / 0.45) : f < 0.6 ? 1 : 1 - easeInOut((f - 0.6) / 0.4);
      // the curtain swings on each snare and keeps swinging after (follow-through)
      const sn = lastOf(snares, t);
      r.breathe(b, t, 0.22 * ringOut(t - sn, 6, 1.8) * (passed(snares, t) % 2 ? 1 : -1));
      // the kettle: crouch before the kick, hop on it, wobble down
      const k = lastOf(kicks, t), nk = kicks[passed(kicks, t)] ?? 1e9;
      const crouch = smooth(nk - 0.1, nk, t);
      const a = t - k, hop = a < 0.3 ? Math.sin(Math.PI * a / 0.3) * (big(k) ? 0.22 : 0.08) : 0;
      const sq = 1 - 0.18 * crouch + 0.22 * ringOut(a, 24, 7);
      const shiver = 0.012 * smooth(nk - 0.45, nk, t) * Math.sin(t * (60 + 80 * crouch));     // the simmer builds toward the kick
      r.pot.position.x = 0.75 + shiver;
      r.pot.position.y = 0.98 + hop;
      r.pot.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      r.pot.rotation.z = 0.12 * ringOut(a - 0.25, 20, 6) * (passed(kicks, t) % 2 ? 1 : -1);
      for (let i = 0; i < kicks.length; i++) {
        const age = t - kicks[i], whistle = big(kicks[i]) ? 1.8 : 1;
        for (let j = 0; j < PUFF; j++) {
          const n = i * PUFF + j, aa = age - j * 0.05;
          if (aa < 0 || aa > 2.6) { steam.hide(n); continue; }
          const kk = aa / 2.6;
          const sx = spout.x + 0.25 * aa * whistle + 0.18 * Math.sin(aa * 3 + i), sy = spout.y + 1.1 * aa * whistle - 0.12 * aa * aa, sz = spout.z + 0.1 * Math.cos(aa * 2.5 + i);
          const s = (0.5 + 2.2 * kk) * (1 - easeIn(kk)) * (1 + 0.15 * Math.sin(aa * 9 + j)) * (1 + 0.6 * Math.exp(-aa * 8));
          steam.put(n, sx, sy, sz, 0, 0, 0, s, s * 0.8, s);
        }
      }
      steam.done();
      drops.update(t);
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      const kick = beat.env('kick', t, 0.15);
      r.skyMat.color.set('#f6c47c').multiplyScalar(1 + 0.12 * kick);         // the afternoon flickers with the beat
      ctx.light.set(1.2 + 0.3 * Math.sin(t), 3.2, WIN.z + 1.6);
      ctx.bg = new THREE.Color('#120d0a');
      const u = info.u, wh = big(k) ? Math.exp(-a / 0.3) : 0;
      ctx.cam.want(V(lerp(2.6, 1.4, u), lerp(1.9, 1.7, u), lerp(5.2, 3.6, u) - 0.35 * wh), V(0.1, 1.55, WIN.z), 44 - 2 * wh, 4);
      if (info.k < 0.05) ctx.cam.cut();
    },
    dispose() { r.dispose(); },
  };
}

// ---------------------------------------------------------------- the crowd
function crowdLayout(n, seed, cols = 22, gx = 0.82, gz = 0.95) {
  const R = rng(seed), out = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, rr = Math.floor(i / cols);
    out.push({ x: (c - (cols - 1) / 2) * gx + (R() - 0.5) * 0.35 + (rr % 2) * gx / 2, z: 2 - rr * gz + (R() - 0.5) * 0.3,
      h: 0.88 + R() * 0.25, ph: R() * 6.28, r: R(), yaw: (R() - 0.5) * 0.5, c, row: rr });
  }
  return out;
}
const FIG = 240;

// ---------------------------------------------------------------- 1. drop 1: faces tilt up into the weather of smoke rings
// Pairs: one huge ring / hundreds of small faces, order (the rows) / scatter (the drifting rings), upright bodies / wobbling rings.
function crowd(ctx, span) {
  // motion: stadium wave (on each kick the lift travels across the room as a wave, alternating direction bar by bar)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const people = crowdLayout(FIG, 5);
  const bodies = inst(geo.capsule(0.2, 0.55), looks.mat(looks.at(4)), FIG); g.add(bodies);
  const heads = inst(geo.sphere(0.2, 16), looks.mat(looks.at(1)), FIG); g.add(heads);
  const faces = inst(geo.cyl(0.13, 0.13, 0.04, 16), looks.basic('#ffe9c2'), FIG); g.add(faces);
  const RN = 7, rings = [];
  for (let i = 0; i < RN; i++) {
    const bigR = i === 0;
    const m = looks.mesh(geo.torus(bigR ? 4.2 : 1.1, bigR ? 0.55 : 0.2, 64, 16), looks.at(5)); g.add(m); rings.push(m);
  }
  const R = rng(9), rp = rings.map(() => ({ x0: (R() - 0.5) * 16, z: -2 - R() * 6, y: 4 + R() * 1.6, sp: 0.35 + R() * 0.4, ph: R() * 6.28 }));
  rp[0] = { x0: -3, z: -3, y: 5.6, sp: 0.18, ph: 0 };
  const floor = new THREE.Mesh(geo.box(30, 0.2, 18), looks.floor(looks.at(3))); floor.position.set(0, -0.1, -2); g.add(floor);
  // a shockwave across the floor on every kick
  const waveMat = new THREE.MeshBasicMaterial({ color: '#ffe0b0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const wave = new THREE.Mesh(geo.torus(1, 0.05, 96, 6), waveMat); wave.rotation.x = Math.PI / 2; wave.position.set(0, 0.05, -3); g.add(wave);
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const bar0 = Math.round(beat.bar(span.t0)), lastBarT = span.t1 - beat.spb * 4;
  const SWEEP = 0.38;
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.22), snare = beat.env('snare', t, 0.12);
      const k = lastOf(kicks, t), bar = Math.floor(beat.bar(t)) - bar0;
      // sweep direction: left to right, right to left, and every 4th bar from the middle outwards
      const order = p => bar % 4 === 3 ? Math.abs(p.c - 10.5) / 11 : (bar % 2 ? p.c / 21 : 1 - p.c / 21);
      const jump = t > lastBarT;
      people.forEach((p, i) => {
        const a = t - k - order(p) * SWEEP;
        const lift = a > 0 ? spring(a, 16, 5) * Math.exp(-Math.max(0, a - 0.25) * 3) : 0;
        const pitch = -(0.15 + 0.85 * lift);
        const sway = 0.06 * Math.sin(t * 2 + p.ph);
        const hopY = jump && a > 0 ? Math.max(0, Math.sin(Math.min(Math.PI, a / 0.3 * Math.PI))) * 0.35 : 0;   // the last bar: everyone jumps
        const by = 0.55 * p.h + hopY;
        const stretch = 1 + 0.12 * lift;
        putYX(bodies, i, p.x + sway, by, p.z, p.yaw, 0, 1 / Math.sqrt(stretch), p.h * stretch, 1 / Math.sqrt(stretch));
        const hy = 0.55 * p.h * 2 * stretch + 0.25 + hopY;
        putYX(heads, i, p.x + sway, hy, p.z, p.yaw, pitch, 1);
        const dx = Math.sin(p.yaw) * Math.cos(pitch), dy = -Math.sin(pitch), dz = Math.cos(p.yaw) * Math.cos(pitch);
        putYX(faces, i, p.x + sway + dx * 0.18, hy + dy * 0.18, p.z + dz * 0.18, p.yaw, pitch + Math.PI / 2, 1 + 0.3 * lift);
      });
      bodies.done(); heads.done(); faces.done();
      const wa = clamp((t - k) / 0.7);
      wave.scale.setScalar(S(0.5 + 11 * easeOut(wa))); waveMat.opacity = 0.5 * (1 - wa);
      const sn = lastOf(snares, t);
      rings.forEach((m, i) => {
        const q = rp[i], kk = t - span.t0;
        let x = q.x0 + q.sp * kk * (i % 2 ? -1 : 1); x = ((x + 12) % 24 + 24) % 24 - 12;
        if (i === 0) x = q.x0 + q.sp * kk;
        m.position.set(x, q.y + 0.3 * Math.sin(kk * 0.5 + q.ph), q.z);
        m.rotation.set(Math.PI / 2 - 0.35 + 0.1 * Math.sin(kk + q.ph), 0, 0.2 * Math.sin(kk * 0.7 + q.ph));
        // squash on each snare and wobble back
        const wob = ringOut(t - sn, 14, 4) * 0.25;
        const swell = 1 + 0.08 * Math.sin(kk * 1.3 + q.ph);
        m.scale.set(swell * (1 + wob), swell * (1 - wob), swell * 0.8 * (1 - wob));
      });
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      ctx.light.set(0, 7 + kick, 1);
      const drop = Math.exp(-info.k / 0.35);
      ctx.bg = new THREE.Color('#0a0812').lerp(new THREE.Color('#6a4a70'), Math.min(1, drop + 0.15 * kick));
      const u = info.u, sh = 0.05 * snare;
      ctx.cam.want(V(lerp(-1.5, 1.5, u) + sh * Math.sin(t * 93), lerp(5.6, 6.6, u) - 0.3 * kick, 10 - 0.5 * kick), V(0, 1.6, -3), 46 + 3 * drop, 5);
      if (info.k < 0.05) ctx.cam.cut();
    },
    dispose() { waveMat.dispose(); },
  };
}

// ---------------------------------------------------------------- 2. drop 2: every light is on in the house I built, but one
// Pairs: one dark window / every lit one, plain square / busy lit grid, huge house / tiny phone lights, pointed gable / square grid.
function houseOfWindows(ctx, span) {
  // motion: origami unfold (each window's pane flips open on its hinge, one per sixteenth, with a snap past flat)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const house = new THREE.Group(); g.add(house);
  const COLS = 9, ROWS = 6, NW = COLS * ROWS, PW = 0.8, PH = 1.05, GX = 1.2, GY = 1.45;
  const HW = COLS * GX + 0.6, HH = ROWS * GY + 0.6, HZ = -5;
  const face = new THREE.Mesh(geo.box(HW, HH, 0.6), looks.basic('#17131d')); face.position.set(0, HH / 2, HZ); house.add(face);
  const tri = new THREE.Shape(); tri.moveTo(-HW / 2 - 0.4, 0); tri.lineTo(0, 3.2); tri.lineTo(HW / 2 + 0.4, 0); tri.lineTo(-HW / 2 - 0.4, 0);
  const gableG = new THREE.ExtrudeGeometry(tri, { depth: 0.6, bevelEnabled: false });
  const gable = looks.mesh(gableG, looks.at(2)); gable.position.set(0, HH, HZ - 0.3); house.add(gable);
  for (const [x, y, w, h] of [[-HW / 2, HH / 2, 0.14, HH], [HW / 2, HH / 2, 0.14, HH], [0, 0.07, HW, 0.14]]) {
    const e = looks.mesh(geo.box(w, h, 0.7), looks.at(0)); e.position.set(x, y, HZ); house.add(e);
  }
  const DARK = 2 * COLS + 6;                                         // track seven
  const paneMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const panes = inst(geo.plane(PW, PH), paneMat, NW); house.add(panes);
  const backs = inst(geo.plane(PW, PH), looks.basic('#0d0d16'), NW); house.add(backs);
  const bars = inst(geo.box(1, 1, 1), looks.mat(looks.at(0)), NW * 2); house.add(bars);
  const wpos = i => [(i % COLS - (COLS - 1) / 2) * GX, 0.3 + (Math.floor(i / COLS) + 0.5) * GY, HZ + 0.31];
  for (let i = 0; i < NW; i++) {
    const [x, y, z] = wpos(i);
    backs.put(i, x, y, z + 0.005);
    bars.put(i * 2, x, y, z + 0.04, 0, 0, 0, PW, 0.06, 0.05);
    bars.put(i * 2 + 1, x, y, z + 0.04, 0, 0, 0, 0.06, PH, 0.05);
  }
  backs.done(); bars.done();
  const R = rng(3), order = [...Array(NW).keys()].filter(i => i !== DARK).sort(() => R() - 0.5);
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const start = kicks[0] ?? span.t0, s16 = beat.spb / 4;
  const onAt = new Array(NW).fill(Infinity);
  order.forEach((w, k) => { onAt[w] = start + k * s16; });
  const hues = ['#ffd27a', '#ff8fb1', '#8fe3ff', '#ffe9b0', '#c3a2ff', '#ffb36b'];
  const hueOf = Array.from({ length: NW }, () => Math.floor(R() * hues.length));
  const col = new THREE.Color();
  // a puff of light out of each window as it opens
  const ev = order.map(w => { const [x, y, z] = wpos(w); return { t: onAt[w], x, y, z: z + 0.1, spd: 1.2, up: 0, s: 0.8 }; });
  const puffs = sparks(geo.ico(0.05, 0), looks.basic('#fff4dc'), ev, 4, 0.4, 0); house.add(puffs);
  const VN = 520, voices = inst(geo.sphere(0.04, 6), looks.basic('#fff4dc'), VN); g.add(voices);
  const vp = Array.from({ length: VN }, () => [(R() - 0.5) * 22, 0.9 + R() * 0.8, -1 + R() * 9, R() * 6.28]);
  const floor = new THREE.Mesh(geo.box(40, 0.2, 30), looks.basic('#0c0a12')); floor.position.set(0, -0.1, 0); g.add(floor);
  const lastBarT = beat.barTime(Math.floor(beat.bar(span.t1 - 0.05)));
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.15), snare = beat.env('snare', t, 0.1), hat = beat.index('hat', t), bar = Math.floor(beat.bar(t));
      const white = t > lastBarT ? Math.exp(-(t - lastBarT) / 0.5) : 0;
      for (let i = 0; i < NW; i++) {
        const [x, y, z] = wpos(i);
        const a = t - onAt[i];
        if (!(a >= 0)) { panes.hide(i); continue; }
        // unfold: the pane swings out of the wall on its top hinge, past flat, and settles
        const open = spring(a, 26, 8);
        const ang = (1 - open) * Math.PI * 0.5;
        panes.put(i, x, y + (PH / 2) * (1 - Math.cos(ang)), z + 0.02 + Math.sin(ang) * PH / 2, ang, 0, 0, 1);   // hinged along its top edge
        const flash = Math.exp(-a / 0.15);
        const h = (hueOf[i] + bar) % hues.length;
        col.set(hues[h]).multiplyScalar(0.75 + 0.25 * kick + 0.15 * ((i + hat) % 5 === 0 ? 1 : 0) + 0.8 * flash).lerp(new THREE.Color('#ffffff'), white);
        panes.setColorAt(i, col);
      }
      panes.done();
      puffs.update(t);
      // the house bounces on the kick: squash down, stretch up
      const kb = ringOut(t - lastOf(kicks, t), 22, 7);
      house.scale.set(1 - 0.02 * kb, 1 + 0.035 * kb, 1);
      for (let i = 0; i < VN; i++) {
        const v = vp[i], up = t > start + (i / VN) * s16 * 48;
        if (!up) { voices.hide(i); continue; }
        voices.put(i, v[0] + 0.05 * Math.sin(t * 2 + v[3]), v[1] + 0.25 * kick * (0.5 + 0.5 * Math.sin(v[3])), v[2], 0, 0, 0, 1 + 0.5 * kick);
      }
      voices.done();
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      const [dx, dy, dz] = wpos(DARK);
      const push = smooth(span.t1 - beat.spb * 8, span.t1, t);
      const sh = 0.05 * snare * (1 - push);
      ctx.cam.want(V(lerp(0, dx * 0.8, push) + sh * Math.sin(t * 91), lerp(3, dy, push) + sh * Math.cos(t * 79), lerp(12, dz + 4.2, push) - 0.5 * kick * (1 - push)), V(lerp(0, dx, push), lerp(4.5, dy, push), HZ), lerp(52, 40, push), 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3 + kick, 4);
      ctx.bg = new THREE.Color('#07060d').lerp(new THREE.Color('#3a3046'), Math.min(1, Math.exp(-info.k / 0.35) + 0.5 * white));
    },
    dispose() { paneMat.dispose(); },
  };
}

// ---------------------------------------------------------------- 3. the drumless gap: the window, empty; the smoke unspools out
// Pairs: still room / one moving wisp, inside / outside (it goes out and does not come back), rigid frame / curling smoke.
function emptyWindow(ctx, span) {
  // motion: unspooling (the wisp pays out of the room like thread off a reel, its tail following it out)
  const { looks } = ctx;
  const r = room(looks, { kettle: false, dusk: true }); const g = r.group;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const k = i / 40;
    pts.push(V(lerp(0.55, 0.9, k) + 0.25 * Math.sin(k * 9), lerp(1.3, 3.2, k) + 0.25 * Math.sin(k * 6 + 1), lerp(WIN.z + 0.8, -11, k * k)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const tg = new THREE.TubeGeometry(curve, 220, 0.09, 8, false);
  const wisp = new THREE.Mesh(tg, looks.basic('#f4f0ff', { transparent: true, opacity: 0.9, depthWrite: false }));
  g.add(wisp);
  const tip = new THREE.Mesh(geo.sphere(0.16, 12), looks.basic('#ffffff', { transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(tip);
  const total = tg.index.count, per = 8 * 6;
  return {
    group: g,
    update(t, info) {
      // the held breath: the curtain draws in for the first second, then lets go as the smoke leaves
      const k = info.u, held = smooth(0, 0.25, k) * (1 - smooth(0.25, 0.45, k));
      r.breathe(0.15 + 0.6 * held, t, -0.1 * held);
      const head = easeInOut(clamp((k - 0.12) * 1.25)), tail = easeIn(clamp((k - 0.3) / 0.7));
      const a = Math.floor(tail * 220) * per, b = Math.floor(head * 220) * per;
      wisp.geometry.setDrawRange(Math.min(a, total), Math.max(0, Math.min(b, total) - Math.min(a, total)));
      tip.visible = head > 0.01 && head < 0.999;
      tip.position.copy(curve.getPointAt(Math.min(0.999, head)));
      g.scale.setScalar(S(easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)))));
      ctx.light.set(0.6, 3, WIN.z + 1.4 - 2 * head);
      ctx.bg = new THREE.Color('#0c0a0a');
      ctx.cam.want(V(lerp(0.6, 0.2, k), 1.7, lerp(4.8, 3.4, k)), V(0.3, 1.9, WIN.z - 2), 44 - 3 * held, 1.2);
      if (info.k < 0.05) ctx.cam.cut();
    },
    dispose() { r.dispose(); },
  };
}

// ---------------------------------------------------------------- Turn: one drone, the melody in its harmonics
// Pairs: one long plain cylinder / its crowd of rings, rigid drone / springing sung ring, size (the fundamental) / size (the high partials).
function drone(ctx, span) {
  // motion: beads on a wire (the overtone rings glide along the drone at L/n spacings, bunching toward its end)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -2.2, -7);
  const L = 26, X0 = -L / 2;
  const cyl = looks.mesh(geo.cyl(0.32, 0.32, L, 32), looks.at(0)); cyl.rotation.z = Math.PI / 2; g.add(cyl);
  const NR = 14, rings = [];
  for (let i = 0; i < NR; i++) { const m = looks.mesh(geo.torus(1, 0.07, 48, 8), looks.at(3)); m.rotation.y = Math.PI / 2; g.add(m); rings.push(m); }
  // a puff ring thrown off the sung harmonic on each new word
  const puffMat = new THREE.MeshBasicMaterial({ color: '#d9c8ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const puff = new THREE.Mesh(geo.torus(1, 0.03, 48, 6), puffMat); puff.rotation.y = Math.PI / 2; g.add(puff);
  const glint = new THREE.Mesh(geo.sphere(0.4, 12), looks.basic('#fff4ff', { transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(glint);
  const words = song.words.map(w => w.t);
  const gapEnd = span.t0 + 4.2;
  return {
    group: g,
    update(t, info) {
      const f = ((t - span.t0) / (beat.spb * 8)) % 1;
      const wi = lastIndex(words, t), sung = wi >= 0 ? 2 + (wi % 7) : -1, wa = wi >= 0 ? t - words[wi] : 9;
      const q = ctx.quiet;
      const appear = easeOut(clamp((t - gapEnd + 0.6) / 1.5)), leave = 1 - easeOut(clamp(info.out * 2.5));
      const vis = appear * leave;
      let sx = 0, sr = 1;
      rings.forEach((m, i) => {
        const n = i + 1 + f;
        // the conveyor steps: each partial glides to the next spacing with a little overshoot
        const x = X0 + L / n;
        const isSung = (i + 1) === sung;
        const lit = isSung ? spring(wa, 18, 5) * Math.exp(-Math.max(0, wa - 0.4) * 1.5) : 0;
        const r = 0.5 + 1.6 / Math.sqrt(n);
        const fade = smooth(NR + 1, NR - 2, n) * smooth(1, 1.6, n + 0.6);
        m.position.set(x, 0, 0);
        m.scale.set(S(r * (1 + 0.6 * lit) * fade * vis * (1 - 0.6 * q)), S(r * (1 - 0.2 * lit) * fade * vis * (1 - 0.6 * q)), S(r * fade * vis));
        looks.setShader(m, lit > 0.2 ? looks.at(5) : looks.at(3));
        if (isSung) { sx = x; sr = r; }
      });
      const pa = clamp(wa / 0.8);
      puff.visible = sung > 0 && pa < 1 && vis > 0.05;
      puff.position.set(sx, 0, 0); puff.scale.setScalar(S(sr * (1 + 1.5 * easeOut(pa)) * vis * (1 - 0.6 * q))); puffMat.opacity = 0.6 * (1 - pa);
      glint.position.set(sx, 0.3, 0.3); glint.scale.setScalar(S(vis * (1 - q) * (0.6 + 0.6 * Math.exp(-wa / 0.3))));
      g.position.y = -2.2 - 2.3 * easeInOut(q);                 // small lines: the drone sinks well below the words
      const hum = 1 + 0.04 * Math.sin(t * 55);
      cyl.scale.set(S(vis * hum * (1 - 0.5 * q)), S(vis), S(vis * hum * (1 - 0.5 * q)));
      ctx.bg = new THREE.Color('#06050c');
    },
    dispose() { puffMat.dispose(); },
  };
}

// ---------------------------------------------------------------- 4. outro: no hand comes down; each snaps round to its own light
// Pairs: order (one grey crowd facing up) / scatter (each face its own way), one column of light / a small light for everyone,
// one shared grey / each in its own shader.
function ownLight(ctx, span) {
  // motion: compass needles (each figure swings round to its own lamp like a needle finding north, overshooting and settling)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 60;
  const people = crowdLayout(N, 12, 10, 1.45, 1.6).map(p => ({ ...p, z: p.z - 0.5 }));
  const set = [0, 1, 2, 3, 4, 5].map(k => looks.at(k));
  const grey = new THREE.MeshBasicMaterial({ color: '#3a3646' }), greyHead = new THREE.MeshBasicMaterial({ color: '#57526a' });
  const mk = (gm, mat) => { const m = inst(gm, mat, N); g.add(m); return m; };
  const bodies = [mk(geo.capsule(0.2, 0.55), grey), ...set.map(id => mk(geo.capsule(0.2, 0.55), looks.mat(id)))];
  const heads = [mk(geo.sphere(0.2, 16), greyHead), ...set.map(id => mk(geo.sphere(0.2, 16), looks.mat(id)))];
  const faces = inst(geo.cyl(0.13, 0.13, 0.04, 16), looks.basic('#ffe9c2'), N); g.add(faces);
  const lampCols = ['#ffd27a', '#ff8fb1', '#8fe3ff', '#c3ff9a', '#c3a2ff', '#ffb36b'];
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending });
  const lamps = inst(geo.sphere(0.13, 12), lampMat, N); g.add(lamps);
  const glows = inst(geo.sphere(0.45, 12), glowMat, N); g.add(glows);
  const R = rng(41);
  people.forEach((p, i) => {
    p.own = Math.floor(R() * 6);
    p.lyaw = (R() - 0.5) * Math.PI * 1.6;
    lamps.setColorAt(i, new THREE.Color(lampCols[p.own])); glows.setColorAt(i, new THREE.Color(lampCols[p.own]));
  });
  const colMat = new THREE.MeshBasicMaterial({ color: '#cfd8ff', transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.2, 14, 32, 1, true), colMat);
  col.position.set(0, 7, -3); g.add(col);
  const floor = new THREE.Mesh(geo.box(30, 0.2, 18), looks.basic('#0b0a10')); floor.position.set(0, -0.1, -2); g.add(floor);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  // turning order: alternate halves of the room bar by bar, so the change spreads from both sides
  const rank = people.map((_, i) => i).sort((a, b) => people[a].r - people[b].r);
  const T0 = span.t0 + beat.spb * 8, T1 = span.t0 + (span.t1 - span.t0) * 0.75;
  const turnAt = new Array(N);
  rank.forEach((pi, k) => {
    const want = lerp(T0, T1, Math.pow(k / N, 0.85));
    const side = people[pi].x < 0 ? 0 : 1;
    let j = Math.max(0, lastIndex(kicks, want) + 1);
    while (j < kicks.length - 1 && (Math.floor(beat.bar(kicks[j])) % 2) !== side) j++;
    turnAt[pi] = kicks.length ? Math.max(want, kicks[Math.min(j, kicks.length - 1)]) : want;
  });
  const ev = people.map((p, i) => ({ t: turnAt[i], x: p.x + Math.sin(p.lyaw) * 0.55, y: 0.55 * p.h * 2 + 0.2, z: p.z + Math.cos(p.lyaw) * 0.55, spd: 1.3, up: 0.6, s: 0.8 })).sort((a, b) => a.t - b.t);
  const pops = sparks(geo.ico(0.04, 0), looks.basic('#fff4dc'), ev, 5, 0.5, 3); g.add(pops);
  const cnt = new Array(7);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.22);
      cnt.fill(0);
      let nl = 0;
      people.forEach((p, i) => {
        const a = t - turnAt[i];
        const snap = spring(a, 20, 6);                                    // past its light and back: the click
        const kk = beat.env('kick', t, 0.25) * (1 - clamp(snap));
        const yaw = lerp(p.yaw, p.lyaw, snap), pitch = lerp(-(0.5 + 0.35 * kk), 0.12, clamp(snap));
        const by = 0.55 * p.h, hy = by * 2 + 0.25;
        const k = snap > 0.5 ? 1 + p.own : 0;
        const jolt = 1 + 0.12 * ringOut(a, 30, 8);
        putYX(bodies[k], cnt[k], p.x, by, p.z, yaw, 0, 1 / jolt, p.h * jolt, 1 / jolt);
        putYX(heads[k], cnt[k], p.x, hy, p.z, yaw, pitch, 1);
        cnt[k]++;
        const dx = Math.sin(yaw) * Math.cos(pitch), dy = -Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
        putYX(faces, i, p.x + dx * 0.18, hy + dy * 0.18, p.z + dz * 0.18, yaw, pitch + Math.PI / 2, 1);
        const lp = spring(a + 0.1, 16, 5);
        const lx = p.x + Math.sin(p.lyaw) * 0.55, lz = p.z + Math.cos(p.lyaw) * 0.55;
        lamps.put(i, lx, hy - 0.05, lz, 0, 0, 0, S(lp * (1 + 0.2 * kick)));
        glows.put(i, lx, hy - 0.05, lz, 0, 0, 0, S(lp * (1 + 0.4 * kick)));
        if (a > 0) nl++;
      });
      for (let k = 0; k < 7; k++) { bodies[k].count = cnt[k]; heads[k].count = cnt[k]; bodies[k].done(); heads[k].done(); }
      faces.done(); lamps.done(); glows.done();
      pops.update(t);
      // the light from above thins and lifts away as the small lights come on
      const empty = nl / N;
      colMat.opacity = 0.09 * (1 - empty);
      col.visible = empty < 0.99;
      col.position.y = 7 + 6 * empty * empty;
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      const u = smooth(0, 1, info.u);
      ctx.light.set(lerp(0, 3, empty), lerp(8, 3, empty), lerp(-3, 4, empty));
      ctx.bg = new THREE.Color('#08070f');
      ctx.cam.want(V(lerp(0, 4, u), lerp(9, 6.5, u), lerp(11, 12, u)), V(0, lerp(2.5, 0.6, u), -4), 44, 0.8);
      if (info.k < 0.05) ctx.cam.cut();
    },
    dispose() { col.geometry.dispose(); colMat.dispose(); lampMat.dispose(); glowMat.dispose(); grey.dispose(); greyHead.dispose(); },
  };
}

// ---------------------------------------------------------------- Bed: phone lights behind the singing
// Pairs: scatter (verse drift) / order (the window they swarm into), many tiny lights / one big shape.
// verse: a few lights fall, sparse and slow · build-up: the fall slows and they gather into a window, tightening through the line
// · chorus: locked into the window, pulsing on kicks, blown apart a little on each snare and snapping back.
function phoneSwarm(ctx, span) {
  // motion: freezing rain (the lights fall slowly like rain in the verse; in the build the fall slows and freezes into a window)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.3, -12);
  const N = 150, R = rng(77);
  const dots = inst(geo.sphere(0.07, 8), looks.basic('#ffe6c0'), N); g.add(dots);
  const halo = inst(geo.sphere(0.22, 8), looks.basic('#ff9fd0', { transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending }), N); g.add(halo);
  const W = 9, H = 6.5;
  // home points on a window outline (frame + cross bar)
  const home = Array.from({ length: N }, (_, i) => {
    const u = i / N * 6, seg = Math.floor(u), f = u - seg;
    const pts = [[-W / 2 + f * W, H / 2], [W / 2, H / 2 - f * H], [W / 2 - f * W, -H / 2], [-W / 2, -H / 2 + f * H], [-W / 2 + f * W, 0], [0, H / 2 - f * H]];
    return pts[seg];
  });
  const wild = Array.from({ length: N }, () => [(R() - 0.5) * 26, (R() - 0.5) * 12, R() * 6.28, 0.2 + R() * 0.4, R()]);
  const snares = (beat.ev.snare || []);
  const lineT = song.lines.map(l => l.t);
  const modeOf = new Map();
  const WM = { verse: [0, 0], pre: [1, 0], hook: [0, 1] };
  return {
    group: g,
    update(t) {
      const st = ctx.lyricState || {};
      const li = st.line ?? -1;
      if (li >= 0 && st.mode) modeOf.set(li, st.mode);
      const cur = WM[st.mode] || [0, 0], prev = WM[modeOf.get(li - 1)] || cur;
      const blend = li >= 0 ? smooth(lineT[li], lineT[li] + 0.8, t) : 1;
      const pre = lerp(prev[0], cur[0], blend), hook = lerp(prev[1], cur[1], blend);
      const lineU = li >= 0 ? clamp((t - lineT[li]) / Math.max(0.5, (lineT[li + 1] ?? lineT[li] + 4) - lineT[li])) : 0;
      const room = bedRoom(ctx, t) * (1 - ctx.quiet) * (st.mode ? 1 : 0.6);
      g.visible = room > 0.01;
      if (!g.visible) return;
      const kick = beat.env('kick', t, 0.18), hat = beat.env('hat', t, 0.07);
      const sn = lastOf(snares, t), blow = hook * ringOut(t - sn, 9, 4) * 0.6;
      // how strongly the dots are held to the window
      const pull = clamp(pre * easeInOut(lineU) * 0.9 + hook);
      const verseOn = 1 - pre - hook;
      for (let i = 0; i < N; i++) {
        const w = wild[i], [hx, hy] = home[i];
        // falling: each light drifts down and wraps to the top; the fall slows as the build pulls it in
        const fallY = (((w[1] + 6 - t * w[3] * 1.6) % 12) + 12) % 12 - 6;
        const wx = w[0] + Math.sin(t * w[3] + w[2]) * 0.5, wy = fallY;
        // swarming: each dot lags a little behind the pull, by its own amount
        const pk = clamp(pull * (1.1 - 0.4 * w[4]));
        const x = lerp(wx, hx * (1 + 0.08 * kick * hook), pk) + blow * (hx * 0.3 + Math.sin(i) * 0.8);
        const y = lerp(wy, hy * (1 + 0.08 * kick * hook), pk) + blow * (hy * 0.3 + Math.cos(i) * 0.8);
        const show = verseOn > 0.5 ? (w[4] < 0.35 ? 1 : 0.25) : 1;      // the verse shows only a sparse few
        const sz = room * show * (0.7 + 0.5 * hook * kick + 0.3 * pre * hat);
        dots.put(i, x, y, 0, 0, 0, 0, S(sz));
        halo.put(i, x, y, -0.1, 0, 0, 0, S(sz * (1 + hook * kick)));
      }
      dots.done(); halo.done();
    },
  };
}

export default {
  stretches: ['afternoon', 'crowd', 'houseOfWindows', 'emptyWindow', 'ownLight'],
  turn: 'drone',
  bed: 'phoneSwarm',
  scenes: { afternoon, crowd, houseOfWindows, emptyWindow, drone, ownLight, phoneSwarm },
  motif: ctx => {
    const g = new THREE.Group();
    const f = windowFrame(ctx.looks, ctx.looks.signature, 1.1, 1.3, 0.08); g.add(f);
    const pane = new THREE.Mesh(geo.plane(1.1, 1.3), ctx.looks.basic('#f6c47c')); pane.position.z = -0.05; g.add(pane);
    return g;
  },
};

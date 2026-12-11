// 8. Radio Edit: the programmer's scissors, the middles he cut, the stair with one step gone, and the end he stayed for.
// Stretches: 0 intro (the timecode 3:10, the tape, the stair) · 1 the scissors (the middle cut out of the tape and the room)
//            · 2 the scales (the cut middles along an unseen curve under the tower lights) · 3 the whole stair (a step per snare)
//            · 4 outro (the page refuses the fade: up every step to the door, the clock running past 3:10).
// Turn: the splice (the stage stutters into shorter and shorter slices), then the uncut (one slow climb up a stair with no step gone).
import * as THREE from 'three';
import { geo, inst, door } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => lastIndex(times, t + 1e-9) + 1;
const out1 = info => Math.max(0.001, 1 - easeOut(clamp(info.out * 2.5)));
// the snares that land on a beat (the main hits; the ghost notes between beats are left out)
const backbeats = (beat, t0, t1) => hits(beat, 'snare', t0, t1).filter(x => {
  const b = beat.beat(x);
  return Math.abs(b - Math.round(b)) < 0.12;
});

// ---------------------------------------------------------------- the seven-segment timecode (m:ss)
const SEGS = { a: [0, 1, 1], b: [0.5, 0.5, 0], c: [0.5, -0.5, 0], d: [0, -1, 1], e: [-0.5, -0.5, 0], f: [-0.5, 0.5, 0], g: [0, 0, 1] };
const DIGITS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
function timecode(looks, id) {
  const g = new THREE.Group();
  const cells = [];                                    // {digit slot, seg, lit, dark}
  const slots = [-1.93, -0.1, 1.35];                   // m : s s
  const dark = looks.basic('#121218');
  slots.forEach((x, slot) => {
    for (const [name, [sx, sy, hor]] of Object.entries(SEGS)) {
      const gm = hor ? geo.rbox(0.72, 0.17, 0.18, 0.05) : geo.rbox(0.17, 0.78, 0.18, 0.05);
      const d = new THREE.Mesh(gm, dark); d.position.set(x + sx, sy, -0.12); d.scale.set(0.8, 0.8, 0.5); g.add(d);
      const l = looks.mesh(gm, id); l.position.set(x + sx, sy, 0); g.add(l);
      cells.push({ slot, name, lit: l });
    }
  });
  const dots = [0.42, -0.42].map(y => { const m = looks.mesh(geo.rbox(0.2, 0.2, 0.18, 0.05), id); m.position.set(-1.0, y, 0); g.add(m); return m; });
  g.position.x = 0.29;
  // show 'm:ss'; only the first k segments (in build order) are lit
  const show = (m, ss, k = Infinity, colon = true, pop = null) => {
    const ds = [m % 10, Math.floor(ss / 10) % 10, ss % 10];
    let n = 0;
    for (const c of cells) {
      const on = DIGITS[ds[c.slot]].includes(c.name);
      c.lit.visible = on && n < k;
      if (on) { c.lit.scale.setScalar(pop ? Math.max(0.001, pop(n)) : 1); n++; }
    }
    dots.forEach(d => { d.visible = colon && n < k + 2; });
  };
  return { group: g, show, cells, dots };
}

// ---------------------------------------------------------------- scissors: two blades on a pivot, pointing down
function scissors(looks, id, idHandle) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.13, 0.15); s.lineTo(0.15, 0.15);
  s.quadraticCurveTo(0.2, -1.7, 0.015, -3.3);
  s.quadraticCurveTo(-0.07, -1.6, -0.13, 0.15);
  const bladeG = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
  const mk = (sx, z) => {
    const p = new THREE.Group(); p.position.z = z; g.add(p);
    const b = looks.mesh(bladeG, id); b.scale.x = sx; p.add(b);
    const shank = looks.mesh(geo.box(0.12, 0.7, 0.06), idHandle); shank.position.set(-0.05 * sx, 0.5, 0.02); p.add(shank);
    const ring = looks.mesh(geo.torus(0.32, 0.075, 40, 10), idHandle); ring.position.set(-0.22 * sx, 1.15, 0.02); p.add(ring);
    return p;
  };
  const L = mk(1, 0), R = mk(-1, 0.08);
  const screw = looks.mesh(geo.cyl(0.08, 0.08, 0.3, 16), idHandle); screw.rotation.x = Math.PI / 2; screw.position.z = 0.04; g.add(screw);
  // a: 0 closed .. ~0.4 open
  const set = a => { L.rotation.z = a; R.rotation.z = -a; };
  return { group: g, set };
}

// two instanced strips sharing one put(): slices alternate between two shaders in runs of `run`
function strip(looks, gm, idA, idB, n, run = 3) {
  const a = inst(gm, looks.mat(idA), n), b = inst(gm, looks.mat(idB), n);
  const which = i => (Math.floor(i / run) % 2 ? b : a);
  return {
    meshes: [a, b],
    put: (i, ...args) => { which(i).put(i, ...args); (which(i) === a ? b : a).hide(i); },
    hide: i => { a.hide(i); b.hide(i); },
    done: () => { a.done(); b.done(); },
  };
}

// ---------------------------------------------------------------- juice: bursts, shock rings, springs (all pure functions of t)
// sparks: events [{t, x, y, z, s}] sorted by t; each event throws n pieces that arc and shrink over `life`
function sparks(events, mat, { gm = geo.box(1, 1, 1), n = 10, life = 0.6, speed = 4, grav = -9, up = 0.4, size = 0.08, flat = false, K = 6 } = {}) {
  const m = inst(gm, mat, n * K);
  const times = events.map(e => e.t);
  m.update = t => {
    let slot = 0;
    for (let e = passed(times, t) - 1; e >= 0 && slot < K; e--) {
      const ev = events[e], a = t - ev.t;
      if (a > life) break;
      const s = ev.s ?? 1, f = 1 - a / life;
      for (let j = 0; j < n; j++) {
        const h1 = hash(e * 17.3 + j * 1.31), h2 = hash(e * 5.7 + j * 7.9), h3 = hash(e * 3.1 + j * 13.7);
        const th = h1 * Math.PI * 2, ph = flat ? 0 : (h2 - 0.3) * 1.6, sp = speed * (0.4 + h3) * s;
        const vx = Math.cos(th) * Math.cos(ph) * sp, vz = Math.sin(th) * Math.cos(ph) * sp, vy = Math.sin(ph) * sp + up * speed;
        m.put(slot * n + j, ev.x + vx * a, ev.y + vy * a + 0.5 * grav * a * a, ev.z + vz * a, a * 9 * h1, a * 7 * h2, 0, Math.max(0.0001, size * s * f));
      }
      slot++;
    }
    for (; slot < K; slot++) for (let j = 0; j < n; j++) m.hide(slot * n + j);
    m.done();
  };
  return m;
}
// rings: expanding shockwaves, flat on the ground ('up') or facing the camera ('front')
function rings(events, hex, { life = 0.6, r1 = 4, K = 4, opacity = 0.7, face = 'up' } = {}) {
  const g = new THREE.Group(), pool = [];
  for (let i = 0; i < K; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo.ring(0.86, 1, 64), mat);
    if (face === 'up') m.rotation.x = -Math.PI / 2;
    m.visible = false; g.add(m); pool.push(m);
  }
  const times = events.map(e => e.t);
  g.update = t => {
    let slot = 0;
    for (let e = passed(times, t) - 1; e >= 0 && slot < K; e--) {
      const ev = events[e], a = t - ev.t;
      if (a > life) break;
      const m = pool[slot++], k = a / life;
      m.visible = true; m.position.set(ev.x, ev.y, ev.z);
      m.scale.setScalar(Math.max(0.001, easeOut(k) * r1 * (ev.s ?? 1)));
      m.material.opacity = opacity * (1 - k);
    }
    for (; slot < K; slot++) pool[slot].visible = false;
  };
  g.free = () => pool.forEach(m => m.material.dispose());
  return g;
}
// a damped spring from 0 to 1 that overshoots and settles; x in seconds since the hit
const spring = (x, f = 2.2, d = 7) => (x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(f * Math.PI * 2 * x));
// a wobble that rings out after a hit
const wobble = (x, f = 9, d = 9) => (x <= 0 ? 0 : Math.exp(-d * x) * Math.sin(f * Math.PI * 2 * x));
// 1 inside the song's stretches or Turn, easing to 0 within `fade` seconds of them (for the bed to step aside)
function aside(ctx, t, fade = 0.35) {
  let d = Infinity;
  const spans = ctx.song.stretches.map(s => [s.t0, s.t1]);
  if (ctx.turn) spans.push(ctx.turn);
  for (const [a, b] of spans) { if (t >= a && t <= b) return 1; d = Math.min(d, t < a ? a - t : t - b); }
  return 1 - smooth(0, fade, d);
}

// ---------------------------------------------------------------- 0. intro: 3:10, the tape running under it, the stair behind
function timecodeIntro(ctx, span) {
  // motion: escapement tick (the tape is let through one notch per hat and recoils, like a clock escapement; the segments tick in on the snares)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const NS = 12, steps = [];
  for (let i = 0; i < NS; i++) {
    const h = 0.4 * (i + 1);
    const m = looks.mesh(geo.box(0.55, h, 1.6), looks.at(1));
    m.position.set(-9.6 + i * 0.55, h / 2, -3.5); g.add(m); steps.push({ m, h });
  }
  const tc = timecode(looks, looks.at(5));
  tc.group.position.set(1.4, 2.4, 0); g.add(tc.group);
  const NT = 52, TW = 0.36;
  const tape = strip(looks, geo.box(TW * 0.9, 0.55, 0.04), looks.at(4), looks.at(3), NT, 4);
  tape.meshes.forEach(m => g.add(m));
  const head = new THREE.Mesh(geo.box(0.05, 1.1, 0.05), looks.basic('#ffe9b8')); head.position.set(0, 0.55, 0.95); g.add(head);
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const stepAt = steps.map((_, i) => kicks[Math.min(kicks.length - 1, i + 1)] ?? span.t0 + i * 0.6);
  const hats = hits(beat, 'hat', span.t0, span.t1);
  const lastBar = span.t1 - beat.spb * 4;
  const jamN = passed(hats, lastBar);
  // where each segment of 3:10 sits, in the order it lights, for its spark
  const segPos = [];
  [3, 1, 0].forEach((d, slot) => tc.cells.forEach(c => { if (c.slot === slot && DIGITS[d].includes(c.name)) segPos.push(V(1.69 + c.lit.position.x, 2.4 + c.lit.position.y, 0.2)); }));
  const segEv = snares.slice(0, segPos.length).map((x, i) => ({ t: x, x: segPos[i].x, y: segPos[i].y, z: segPos[i].z, s: 0.8 }));
  const sp = sparks(segEv, looks.basic('#ffe2a6'), { n: 9, life: 0.45, speed: 3.2, grav: -7, size: 0.07 }); g.add(sp);
  const dust = rings(stepAt.map((x, i) => ({ t: x + 0.12, x: -9.6 + i * 0.55, y: 0.02, z: -3.5, s: 0.5 + i * 0.04 })), '#9fb4ff', { life: 0.5, r1: 2, K: 3, opacity: 0.5 }); g.add(dust);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.12), snare = beat.env('snare', t, 0.08), out = out1(info);
      steps.forEach(({ m, h }, i) => {
        const a = t - stepAt[i];
        m.visible = a > 0;
        // each step shoots up, overshoots, and settles; it squashes on the way down
        const sp2 = spring(a, 1.8, 6);
        m.position.y = h / 2 - (1 - sp2) * h;
        m.scale.set(1 + 0.25 * wobble(a, 3, 6), 1, 1);
      });
      // the timecode assembles segment by segment on the snares (each segment pops in on a spring), then its colon ticks the beat
      const lit = passed(snares, t);
      const colon = lit < 15 || beat.phase(t) < 0.5;
      tc.show(3, 10, lit, colon, n => spring(t - (snares[n] ?? -9), 2.4, 7));
      const jam = smooth(lastBar, lastBar + 0.1, t);
      tc.group.scale.setScalar(1 + 0.035 * kick + 0.06 * jam + 0.04 * jam * Math.sin(t * 60));
      sp.update(t); dust.update(t);
      // the tape: one notch per hat, a click with overshoot; in the last bar it jams and shudders
      const nh = Math.min(passed(hats, t), jamN);
      const lastH = nh > 0 ? hats[nh - 1] : span.t0;
      const click = nh > 0 ? backOut(clamp((t - lastH) / 0.08), 3) : 0;
      const run = (Math.max(0, nh - 1) + click) * TW * 1.4 + jam * Math.sin(t * 70) * 0.05;
      head.rotation.z = wobble(t - lastH, 6, 10) * 0.35;
      for (let i = 0; i < NT; i++) {
        const x = ((i * TW + run) % (NT * TW)) - NT * TW / 2;
        const y = 0.55 + Math.sin(x * 0.45 + t * 1.7) * 0.22;
        const curl = Math.sin(x * 0.7 - t * 2.3);
        tape.put(i, x, y, 0.9 + curl * 0.25, curl * 0.9, 0, Math.cos(x * 0.45 + t * 1.7) * 0.1, 1, 1 + 0.25 * Math.abs(curl), 1);
      }
      tape.done();
      g.scale.setScalar(out);
      const k = info.u;
      const tgt = V(-0.8, 2.0, -1), sn = passed(snares, t);
      const pos = V(lerp(1.2, 0.2, k) + (hash(sn * 3.1) - 0.5) * 0.12 * snare, lerp(2.0, 2.4, k) + (hash(sn * 7.7) - 0.5) * 0.08 * snare, lerp(12.5, 10.5, k)).lerp(tgt, 0.05 * kick + 0.08 * jam);
      ctx.cam.want(pos, tgt, 46, 6);
      if (info.k < 0.05) ctx.cam.cut();
      // every fourth bar's downbeat flashes the room
      const bar = Math.floor(beat.bar(t)), bt = beat.barTime(bar), flash = bar % 4 === 0 ? Math.exp(-(t - bt) / 0.18) : 0;
      ctx.light.set(-3 + jam * 4, 7 + 3 * flash, 6);
      ctx.bg = new THREE.Color('#0b0c11').lerp(new THREE.Color('#2a2638'), flash * 0.7);
    },
    dispose() { dust.free(); },
  };
}

// ---------------------------------------------------------------- 1. the scissors cut the middle out of the tape and the room
function radioCut(ctx, span) {
  // motion: magnetic snap (each cut, the two halves slam together, overshoot and rebound)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const snaps = backbeats(beat, span.t0, span.t1).slice(0, 16);
  // the room I built to breathe, in vertical slices
  const NR = 22, SW = 0.42, RH = 3, RD = 3;
  const winSlice = i => (i >= 3 && i <= 5) || (i >= 16 && i <= 18);
  const warm = looks.basic('#ffd49a');
  const slices = [];
  for (let i = 0; i < NR; i++) {
    const s = new THREE.Group(); g.add(s);
    const fl = looks.mesh(geo.box(SW * 0.97, 0.16, RD), looks.at(1)); fl.position.set(0, 0.08, 0); s.add(fl);
    if (winSlice(i)) {
      const lo = looks.mesh(geo.box(SW * 0.97, 1.0, 0.16), looks.at(2)); lo.position.set(0, 0.66, -RD / 2); s.add(lo);
      const hi = looks.mesh(geo.box(SW * 0.97, 0.8, 0.16), looks.at(2)); hi.position.set(0, 2.6, -RD / 2); s.add(hi);
      const pane = new THREE.Mesh(geo.box(SW, 1.04, 0.04), warm); pane.position.set(0, 1.68, -RD / 2 - 0.12); s.add(pane);
    } else {
      const w = looks.mesh(geo.box(SW * 0.97, RH, 0.16), looks.at(2)); w.position.set(0, RH / 2 + 0.08, -RD / 2); s.add(w);
    }
    if (i === 0 || i === NR - 1) {
      const e = looks.mesh(geo.box(0.16, RH, RD), looks.at(2)); e.position.set((i ? 1 : -1) * SW / 2, RH / 2 + 0.08, 0); s.add(e);
    }
    slices.push(s);
  }
  // the tape running through the front of the room
  const NT = 46, TW = 0.3;
  const tape = strip(looks, geo.rbox(TW * 0.92, 0.42, 0.08, 0.035), looks.at(4), looks.at(3), NT, 3);
  tape.meshes.forEach(m => g.add(m));
  // each cut takes the middle; the halves close the gap
  const plan = (n, per) => {
    const rem = [...Array(n).keys()], cutAt = new Array(n).fill(Infinity), layouts = [];
    const lay = () => { const a = new Float32Array(n).fill(NaN); rem.forEach((id, j) => { a[id] = j - (rem.length - 1) / 2; }); return a; };
    layouts.push(lay());
    snaps.forEach((_, c) => {
      for (let k = 0; k < per; k++) if (rem.length > 4) { const j = Math.floor(rem.length / 2) - (c % 2); cutAt[rem[j]] = c; rem.splice(j, 1); }
      layouts.push(lay());
    });
    return { cutAt, layouts };
  };
  const room = plan(NR, 1), tp = plan(NT, 2);
  const sc = scissors(looks, looks.signature, looks.at(5));
  g.add(sc.group);
  const flash = new THREE.Mesh(geo.box(0.06, 6, 0.06), looks.basic('#fff4dc')); flash.position.set(0, 2, 1); g.add(flash);
  // shards off every cut (the last cut throws the most), and a ring where the blades met
  const cutEv = snaps.map((x, c) => ({ t: x + 0.03, x: 0, y: 1.3 + (c % 3) * 0.3, z: 1.9, s: c === snaps.length - 1 ? 1.9 : 0.9 + c * 0.03 }));
  const shards = sparks(cutEv, looks.mat(looks.signature), { gm: geo.cone(0.5, 1.6, 3), n: 12, life: 0.7, speed: 4.5, grav: -10, up: 0.3, size: 0.16, K: 3 }); g.add(shards);
  const ring = rings(cutEv, '#ffe9c4', { life: 0.45, r1: 3.2, K: 2, opacity: 0.8, face: 'front' }); g.add(ring);
  const R = rng(81), spin = Array.from({ length: NT + NR }, () => [R() - 0.5, R() - 0.5, R() - 0.5]);
  // where a piece is: sliding together after a cut, or falling away after its own
  const place = (pl, i, t, c, p) => {
    const r = pl.cutAt[i];
    if (r < c) {
      const fp = (t - snaps[r]) / 1.3;
      if (fp >= 1) return null;
      return { x: pl.layouts[r][i], fall: fp };
    }
    const a = c > 0 ? pl.layouts[c - 1][i] : pl.layouts[0][i], b = pl.layouts[c][i];
    return { x: lerp(a, b, p), fall: -1 };
  };
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.12), out = out1(info);
      const c = passed(snaps, t);
      const since = c > 0 ? t - snaps[c - 1] : 9;
      // the halves slam together past their mark and spring back
      const p = c > 0 ? backOut(clamp((since - 0.02) / 0.2), 3.2) : 1;
      const impact = c > 0 ? Math.exp(-since / 0.12) : 0;
      const next = c < snaps.length ? snaps[c] : Infinity;
      const pre = easeIn(clamp(1 - (next - t) / 0.25));               // the wind-up before each snap
      shards.update(t); ring.update(t);
      slices.forEach((s, i) => {
        const q = place(room, i, t, c, p);
        s.visible = !!q;
        if (!q) return;
        s.position.set(q.x * SW, 0, 0);
        s.rotation.set(0, 0, 0);
        if (q.fall >= 0) {
          const f = q.fall, w = spin[NT + i];
          s.position.y = -7 * f * f; s.position.z = -1.5 * f;
          s.rotation.set(w[0] * 4 * f, w[1] * 2 * f, w[2] * 5 * f);
        }
      });
      for (let i = 0; i < NT; i++) {
        const q = place(tp, i, t, c, p);
        if (!q) { tape.hide(i); continue; }
        const curl = Math.sin(q.x * 0.5 - t * 2.6);
        let x = q.x * TW, y = 1.25 + Math.sin(q.x * 0.35 + t * 2) * 0.16, z = 2.1 + curl * 0.2, rx = curl * 0.8, rz = 0;
        if (q.fall >= 0) { const f = q.fall, w = spin[i]; y -= 6 * f * f; z -= 1.2 * f; rx = w[0] * 6 * f; rz = w[2] * 6 * f; }
        tape.put(i, x, y, z, rx, 0, rz, 1, 1, 1);
      }
      tape.done();
      // the blades: drop in, then plunge and snap shut on every backbeat
      const close = since < 0.05 ? 1 - since / 0.05 : easeOut((since - 0.05) / 0.3);
      sc.set(0.42 * (c > 0 ? close : 1) + 0.22 * pre);
      // each plunge goes a little deeper; the blades tilt to alternate sides and wobble after the snap
      const plunge = since < 0.05 ? since / 0.05 : 1 - easeInOut((since - 0.05) / 0.4);
      sc.group.position.set(0, 5.6 + 0.7 * pre - (2.3 + 0.07 * c) * (c > 0 ? plunge : 0) + (1 - easeOut(info.in)) * 6, 1.3);
      sc.group.rotation.z = (c % 2 ? 1 : -1) * 0.1 * pre + wobble(since, 4, 7) * 0.12;
      flash.visible = since < 0.12;
      flash.scale.set(1 + 2 * (1 - since / 0.12), 1, 1);
      g.scale.set(out * (1 + 0.05 * impact), out * (1 - 0.07 * impact), out);
      const tgt = V(0, 3.0, 0);
      const pos = V(0.3 + Math.sin(t * 0.4) * 0.6 + (hash(c * 3.1) - 0.5) * 0.3 * impact, 3.0 + kick * 0.08 + (hash(c * 7.7) - 0.5) * 0.22 * impact, 13.2 - info.u * 1.4).lerp(tgt, 0.07 * impact - 0.03 * pre);
      ctx.cam.want(pos, tgt, 50, 7);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(lerp(2.5, 0, impact), lerp(7.5, 3.5, impact), lerp(6, 3, impact));
      ctx.bg = new THREE.Color('#0c0b11').lerp(new THREE.Color('#3a3026'), impact * 0.6);
    },
    dispose() { ring.free(); },
  };
}

// ---------------------------------------------------------------- 2. the cut middles become scales on a curve nobody draws
function scales(ctx, span) {
  // motion: homing swoop (each cut piece swings wide on its own side, homes onto its place on the curve and lands with a squash)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(160, 160), looks.basic('#08090f')); ground.rotation.x = -Math.PI / 2; g.add(ground);
  // the towers and their lights
  const red = looks.basic('#ff3b2a'), halo = looks.basic('#ff3b2a', { transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  const towers = [];
  const TP = [[-11, -7, 10], [-5.5, -6.2, 11.5], [0, -6.8, 9.5], [5.5, -6, 12], [11, -7.4, 10.5], [-16, -17, 13], [-2, -19, 14], [10, -18, 13.5], [18, -12, 11]];
  TP.forEach(([x, z, H], i) => {
    const tw = new THREE.Group(); tw.position.set(x, 0, z); g.add(tw);
    const mast = looks.mesh(geo.cyl(0.05, 0.42, H, 4), looks.at(1)); mast.position.y = H / 2; tw.add(mast);
    for (let k = 1; k <= 3; k++) { const pl = looks.mesh(geo.box(0.9 - k * 0.2, 0.06, 0.9 - k * 0.2), looks.at(1)); pl.position.y = H * k / 4; tw.add(pl); }
    const lights = [H + 0.1, H * 0.66].map(y => {
      const l = new THREE.Mesh(geo.sphere(0.13, 12), red); l.position.y = y; tw.add(l);
      const h = new THREE.Mesh(geo.sphere(0.6, 12), halo); h.position.y = y; tw.add(h);
      return h;
    });
    towers.push({ lights, i });
  });
  // the unseen curve: it winds between the towers, below their lights
  const curve = new THREE.CatmullRomCurve3([
    V(-19, 1.6, -3), V(-13.5, 2.6, -10), V(-8.2, 3.3, -2.5), V(-3, 2.5, -9.5), V(2.6, 3.4, -2.2),
    V(8, 2.7, -9.6), V(12.5, 3.6, -3.4), V(17, 3.1, -10.5), V(22, 4.2, -6),
  ], false, 'centripetal');
  const ALONG = 56, ROWS = [-0.95, 0, 0.95], N = ALONG * ROWS.length;
  const gm = geo.sphere(0.5, 16);
  const sideA = inst(gm, looks.mat(looks.signature), N), spine = inst(gm, looks.mat(looks.at(4)), N);
  g.add(sideA, spine);
  const hats = hits(beat, 'hat', span.t0, span.t1), kicks = hits(beat, 'kick', span.t0, span.t1);
  const dur = span.t1 - span.t0;
  const R = rng(808);
  const items = [];
  for (let j = 0; j < ALONG; j++) ROWS.forEach((a, r) => {
    const s = (j + (r === 1 ? 0.5 : 0)) / ALONG;
    let tl = span.t0 + 0.5 + s * dur * 0.72 + r * 0.04;
    const h = hats.find(x => x >= tl); if (h !== undefined && h < span.t1 - 1) tl = h;
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6));
    items.push({ s, a, r, tl, q0, from: V((R() - 0.5) * 7, -4.5, 7 + R() * 2), sw: (R() - 0.5) * 7, mesh: r === 1 ? spine : sideA });
  });
  const P = V(0, 0, 0), T = V(0, 0, 0), up = V(0, 1, 0), U = V(0, 0, 0), S = V(0, 0, 0), Nn = V(0, 0, 0), Z = V(0, 0, 0);
  const basis = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), qq = new THREE.Quaternion();
  const M = new THREE.Matrix4(), pos = V(0, 0, 0), scl = V(1, 1, 1), hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const zAx = V(0, 0, 1);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.16), out = out1(info);
      // the ripple from each kick runs tail to head, and every fourth bar head to tail
      const lk = beat.last('kick', t), flip = lk ? Math.floor(beat.bar(lk.t) / 4) % 2 : 0;
      const wave = lk ? (flip ? 1 - (t - lk.t) * 0.9 : (t - lk.t) * 0.9) : 9;
      const inhale = smooth(span.t1 - beat.spb * 4, span.t1 - 0.2, t);   // the last bar: it breathes in and holds
      for (let k = 0; k < items.length; k++) {
        const it = items[k];
        const fp = (t - it.tl) / 0.8;
        if (fp <= 0) { it.mesh.setMatrixAt(k, hide); continue; }
        const e = easeInOut(clamp(fp));
        curve.getPointAt(it.s, P); curve.getTangentAt(it.s, T);
        U.copy(up).addScaledVector(T, -T.dot(up)).normalize();
        S.crossVectors(T, U).normalize();
        const taper = 0.45 + 0.55 * Math.pow(Math.sin(Math.PI * clamp(it.s * 1.05)), 0.6);
        const rad = 0.85 * taper;
        Nn.copy(U).multiplyScalar(Math.cos(it.a)).addScaledVector(S, Math.sin(it.a));
        // it breathes: a slow swell along its length, and a ripple from the tail on every kick
        const swell = Math.sin(it.s * 15 - t * 1.3) * 0.22;
        const rip = Math.exp(-Math.pow((it.s - wave) / 0.05, 2));
        P.addScaledVector(Nn, rad * (1 + 0.25 * inhale) + rip * 0.12).addScaledVector(up, swell + inhale * 0.6);
        Z.crossVectors(T, Nn);
        basis.makeBasis(T, Nn, Z);
        q.setFromRotationMatrix(basis);
        tilt.setFromAxisAngle(zAx, 0.32 + rip * 0.5);
        q.multiply(tilt);
        pos.copy(it.from).lerp(P, e);
        // a school's curve: each piece swings wide on its own side before it settles
        pos.y += Math.sin(Math.PI * e) * 2.2;
        pos.x += Math.sin(Math.PI * e) * it.sw;
        pos.z += Math.sin(Math.PI * 2 * e) * it.sw * 0.35;
        qq.copy(it.q0).slerp(q, e);
        const s = taper * (0.75 + 0.25 * e) * out * 1.25;
        const land = wobble(t - it.tl - 0.8, 3, 7);                     // the landing: a squash that rings out
        scl.set(s * (1 - 0.3 * land), s * 0.16 * (1 + rip + 1.5 * land), s * 0.85);
        M.compose(pos, qq, scl);
        it.mesh.setMatrixAt(k, M);
        (it.mesh === spine ? sideA : spine).setMatrixAt(k, hide);
      }
      sideA.instanceMatrix.needsUpdate = true; spine.instanceMatrix.needsUpdate = true;
      // the tower lights blink in turn on the kicks; the near ones go dark when the body passes in front
      const ki = passed(kicks, t);
      const snare = beat.env('snare', t, 0.1);
      towers.forEach(({ lights, i }) => {
        const on = (ki + i) % 2 === 0 || inhale > 0.5;
        lights.forEach(h => h.scale.setScalar(Math.max(0.001, (on ? 1 + kick * 0.9 + inhale : 0.55 + 0.3 * snare) * out)));
      });
      g.scale.setScalar(out);
      const u = info.u;
      const tgt = V(lerp(-3.5, 3.5, u), 3.2 + inhale, -6);
      ctx.cam.want(V(lerp(-5, 4.5, u), 7.5 + kick * 0.05, 13).lerp(tgt, 0.04 * kick + 0.1 * inhale), tgt, 54, 2.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(lerp(-8, 8, u), 9, 2);
      ctx.bg = new THREE.Color('#05070d');
    },
  };
}

// ---------------------------------------------------------------- 3. the whole stair: a step for every snare of the build
function wholeStair(ctx, span) {
  // motion: stacking (each step drops out of the scatter, lands with a squash and stacks on the last)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const NS = Math.max(12, snares.length), RISE = 0.3, RUN = 0.5;
  const steps = [];
  for (let i = 0; i < NS; i++) {
    const h = RISE * (i + 1);
    const m = looks.mesh(geo.box(2.6, 1, RUN), looks.at(i % 2 ? 1 : 3));
    g.add(m); steps.push({ m, h, at: snares[i] ?? span.t0 + i * 0.2 });
  }
  const topY = RISE * NS, depth = RUN * NS;
  const R = rng(1683);
  const from = steps.map(() => ({ p: V((R() - 0.5) * 14, 4 + R() * 8, -4 - R() * 10), r: [R() * 6, R() * 6, R() * 6] }));
  const landEv = steps.map((st, i) => ({ t: st.at + 0.22, x: 0, y: st.h + 0.02, z: -i * RUN, s: 0.6 + i * 0.02 }));
  const dust = rings(landEv, '#c9d6ff', { life: 0.4, r1: 2.4, K: 4, opacity: 0.55 }); g.add(dust);
  const lastAt = snares.length ? snares[snares.length - 1] + 0.22 : span.t1;
  const crown = sparks([{ t: lastAt, x: 0, y: RISE * NS + 0.3, z: -(NS - 1) * RUN, s: 2 }], looks.basic('#ffeccc'), { n: 40, life: 1.0, speed: 5, grav: -7, size: 0.1, K: 1 }); g.add(crown);
  const crownRing = rings([{ t: lastAt, x: 0, y: RISE * NS + 0.05, z: -(NS - 1) * RUN, s: 1 }], '#ffeccc', { life: 0.8, r1: 7, K: 1 }); g.add(crownRing);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.14), out = out1(info);
      const n = passed(snares, t);
      const done = n >= snares.length && snares.length > 0;
      const fin = done ? clamp((t - snares[snares.length - 1]) / 0.3) : 0;
      steps.forEach(({ m, h, at }, i) => {
        const p = clamp((t - at) / 0.22);
        m.visible = p > 0;
        const e = easeOut(p), w = from[i];
        const land = clamp((t - at - 0.22) / 0.35);
        const sq = land > 0 && land < 1 ? Math.sin(land * Math.PI) * 0.35 * (1 - land) : 0;
        m.scale.set(1 + sq, h * (1 - sq), 1 + sq);
        m.position.set(lerp(w.p.x, 0, e), lerp(w.p.y, h / 2, e), lerp(w.p.z, -i * RUN, e));
        m.rotation.set(w.r[0] * (1 - e), w.r[1] * (1 - e), w.r[2] * (1 - e));
        looks.setShader(m, done ? (i % 2 ? looks.signature : looks.at(1)) : looks.at(i % 2 ? 1 : 3));
      });
      g.scale.setScalar(out * (1 + 0.04 * fin * (1 - fin) * 4));
      dust.update(t); crown.update(t); crownRing.update(t);
      const top = clamp(n / NS);
      const ty = lerp(0.6, topY * 0.55, top), tz = -lerp(0.5, depth * 0.55, top);
      // the roll tightens the frame and shakes it harder as it climbs; the completion hits like a drop
      const snare = beat.env('snare', t, 0.06), done1 = done ? Math.exp(-(t - lastAt) / 0.25) : 0;
      const shake = snare * (0.04 + 0.12 * top);
      const tgt = V(0, ty, tz);
      const pos = V(lerp(6.5, 10.5, top) + (hash(n * 1.7) - 0.5) * shake, lerp(2.2, topY * 0.7, top) + kick * 0.06 + (hash(n * 5.3) - 0.5) * shake, lerp(5.5, 6.5, top)).lerp(tgt, 0.1 * done1);
      ctx.cam.want(pos, tgt, lerp(52, 42, top) + 6 * done1, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(5 * Math.cos(n * 0.9), topY + 3, 4 + 3 * Math.sin(n * 0.9));
      ctx.bg = new THREE.Color('#0c0c12').lerp(new THREE.Color('#3a3346'), done1);
    },
    dispose() { dust.free(); crownRing.free(); },
  };
}

// ---------------------------------------------------------------- 4. outro: up every step to the door; the clock runs past 3:10
function upToTheDoor(ctx, span) {
  // motion: footfall (the climb has weight: lift, land, settle, one step every two beats)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const NS = 34, RISE = 0.3, RUN = 0.55, W = 2.4;
  const steps = [];
  for (let i = 0; i < NS; i++) {
    const h = RISE * (i + 1);
    const m = looks.mesh(geo.box(W, h, RUN), looks.at(i % 2 ? 1 : 2));
    m.position.set(0, h / 2, -i * RUN); g.add(m); steps.push(m);
  }
  const topY = RISE * NS, topZ = -(NS - 0.5) * RUN;
  const landing = looks.mesh(geo.box(W, topY, 2.6), looks.at(2)); landing.position.set(0, topY / 2, topZ - 1.3); g.add(landing);
  // the side walls that hold the stair, and a rail on each side
  const ang = Math.atan2(RISE, RUN), len = Math.hypot(NS * RISE, NS * RUN);
  for (const sx of [-1, 1]) {
    const rail = looks.mesh(geo.box(0.07, 0.07, len + 0.4), looks.at(0));
    rail.position.set(sx * (W / 2 - 0.1), NS * RISE / 2 + 1.0, -NS * RUN / 2 + RUN / 2);
    rail.rotation.x = ang; g.add(rail);
    const wall = new THREE.Mesh(geo.box(0.2, 30, 60), looks.basic('#0a090d'));
    wall.position.set(sx * (W / 2 + 0.6), 6, -12); g.add(wall);
  }
  // the door at the top, open on a warm room; a wall around it, the clock over it
  const doorZ = topZ - 2.5;
  const d = door(looks, looks.signature, 1.3, 2.4, 0.14, true);
  d.group.position.set(0, topY, doorZ); g.add(d.group);
  const glow = new THREE.Mesh(geo.box(1.2, 2.36, 0.04), looks.basic('#fff0d2')); glow.position.set(0, topY + 1.18, doorZ - 0.25); g.add(glow);
  const wallM = looks.basic('#121117');
  for (const [x, y, w, h] of [[-2.6, 3, 3.9, 6], [2.6, 3, 3.9, 6], [0, 4.6, 1.3, 2.8]]) {
    const m = new THREE.Mesh(geo.box(w, h, 0.2), wallM); m.position.set(x, topY + y - 0.6 + (h === 6 ? -2.4 : 0), doorZ - 0.12); g.add(m);
  }
  const tc = timecode(looks, looks.at(5));
  tc.group.scale.setScalar(0.32); tc.group.position.set(0, topY + 3.2, doorZ + 0.05); g.add(tc.group);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const lastKick = kicks.length ? kicks[kicks.length - 1] : span.t1 - 6;
  const stepDur = beat.spb * 2;
  const walk0 = span.t0 + 0.5;
  const arrive = walk0 + NS * stepDur;                       // top of the stair
  const shutStart = Math.max(arrive + 2.5, lastKick - 1.1);  // the door swings shut and lands on the last kick
  const feet = Array.from({ length: NS }, (_, j) => ({ t: walk0 + (j + 0.6) * stepDur, x: 0, y: RISE * (j + 1) + 0.01, z: -j * RUN, s: 0.5 }));
  const puffs = rings(feet, '#b8c4ff', { life: 0.5, r1: 1.6, K: 2, opacity: 0.35 }); g.add(puffs);
  const slamEv = [{ t: lastKick, x: 0, y: topY + 1.2, z: doorZ + 0.1, s: 1 }];
  const slamRing = rings(slamEv, '#fff0d2', { life: 0.9, r1: 5, K: 1, opacity: 0.8, face: 'front' }); g.add(slamRing);
  const slamDust = sparks(slamEv, looks.basic('#cfc3aa'), { n: 30, life: 1.4, speed: 2.2, grav: -2.5, up: 0.1, size: 0.05, K: 1 }); g.add(slamDust);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.14);
      // one step every two beats; each step a lift and a settle
      const k = (t - walk0) / stepDur;
      const j = Math.floor(k), f = k - j;
      const P = clamp(j + easeInOut(clamp(f / 0.6)), 0, NS) + smooth(arrive, arrive + 2.2, t) * 0.3;
      const onStair = Math.min(P, NS);
      // lift, then a landing dip that settles
      const bob = (j >= 0 && j < NS) ? Math.sin(clamp(f / 0.6) * Math.PI) * 0.12 - 0.07 * wobble((f - 0.6) * stepDur, 2.5, 9) - 0.05 * Math.exp(-Math.max(0, f - 0.6) * stepDur / 0.08) * (f > 0.6 ? 1 : 0) : 0;
      puffs.update(t); slamRing.update(t); slamDust.update(t);
      const slam = t >= lastKick ? Math.exp(-(t - lastKick) / 0.2) : 0;
      steps.forEach((m, i) => looks.setShader(m, i < onStair - 0.5 ? (i % 2 ? looks.signature : looks.at(1)) : looks.at(i % 2 ? 1 : 2)));
      const ey = RISE * onStair + 1.55 + bob, ez = -P * RUN + 1.1;
      const near = smooth(arrive - 4, arrive + 2.2, t);
      // the slam knocks the frame back a little, then it holds
      ctx.cam.want(V(0.25 + wobble(t - lastKick, 5, 6) * 0.05, ey, ez + 0.3 * slam), V(0, lerp(ey + 0.5, topY + 1.9, near), lerp(ez - 6, doorZ, near)), lerp(62, 68, near) + 3 * slam, 6);
      if (info.k < 0.05) ctx.cam.cut();
      // the door: open the whole climb, shut on the last kick, and then nothing moves
      const sp = easeIn(clamp((t - shutStart) / (lastKick - shutStart)));
      d.panel.rotation.y = lerp(1.75, 0, sp);
      // the clock reads the true time: 3:10 when the radio would have faded, and on past it
      const sec = Math.min(Math.floor(t), Math.floor(span.t1));
      tc.show(Math.floor(sec / 60), sec % 60, Infinity, t < lastKick ? beat.phase(t) < 0.5 : true);
      ctx.light.set(0, topY + 2.2, lerp(doorZ + 3, doorZ + 1.5, sp));
      ctx.bg = new THREE.Color('#0b0a0e').lerp(new THREE.Color('#40382c'), slam * 0.8);
      g.scale.setScalar(easeOut(info.in) * 0.999 + 0.001);
    },
    dispose() { puffs.free(); slamRing.free(); },
  };
}

// ---------------------------------------------------------------- Turn: the splice, then the uncut
function splice(ctx, span) {
  // motion: jump cut, then glide (held frames hard-cut on each glitch syllable; then one unbroken escalator climb)
  const { looks, song } = ctx;
  const g = new THREE.Group();
  const uncut = song.lines.find(l => /^the last thing i wrote/i.test(l.text))?.t ?? span.t0 + 5.6;
  const syl = song.words.filter(w => w.t >= span.t0 - 0.05 && w.t < uncut - 0.05).map(w => w.t);
  // the tape, low and far behind the words
  const NT = 46, TW = 0.66;
  const tape = [];
  for (let i = 0; i < NT; i++) { const m = looks.mesh(geo.box(TW * 0.92, 0.9, 0.08), looks.at(i)); g.add(m); tape.push(m); }
  // the stair in profile: columns rising left to right
  const NC = 40, CW = 0.82, RISE = 0.41, BASE = -9, LINE = -3.6;
  const cols = [];
  for (let j = 0; j < NC; j++) { const m = looks.mesh(geo.box(1, 1, 1), looks.at(j % 2 ? 1 : 2)); g.add(m); cols.push(m); }
  const rail = looks.mesh(geo.cyl(0.05, 0.05, 1, 8), looks.smallId); g.add(rail);
  const slope = RISE / CW, railAng = Math.atan(slope);
  const FRAG = [NT, 24, 12, 8, 5, 3, 2, 1, 1], STEP = [12, 12, 8, 6, 4, 3, 2, 1, 1];
  // composed frames, one per slice: straight on, low and symmetric, left third, right third, high and symmetric, close, wide
  const CAMS = [[V(0, 0.4, 12), V(0, 0, 0), 40], [V(0, -3.2, 11), V(0, -0.2, 0), 42], [V(-3.8, 0.4, 11.4), V(-1.2, 0, 0), 40],
    [V(3.8, 0.4, 11.4), V(1.2, 0, 0), 40], [V(0, 4.2, 11), V(0, 0.2, 0), 42], [V(0, 0.3, 9.4), V(0, 0, 0), 44], [V(0, 0.6, 14.5), V(0, -0.6, 0), 40]];
  const BGS = ['#120f16', '#06080d', '#171018', '#0a0c12', '#140d10', '#080a0f', '#110f15', '#07070b', '#100d13'];
  const glint = new THREE.Mesh(geo.box(0.7, 0.06, 1.9), looks.basic('#fff3d8')); g.add(glint);
  return {
    group: g,
    update(t, info) {
      const leave = info.out, keepCam = t < span.t1;
      const live = Math.max(0.001, easeOut(info.in) * (1 - easeOut(clamp(leave * 3))));
      const q = ctx.quiet;
      if (t < uncut) {
        // ---- the splice: every glitch syllable is a hard cut to a shorter slice
        const k = passed(syl, t), last = k > 0 ? syl[k - 1] : span.t0;
        const L = FRAG[Math.min(k, FRAG.length - 1)], M = STEP[Math.min(k, STEP.length - 1)];
        const shove = k > 0 ? (hash(k * 3.7) - 0.5) * 4 : 0;
        for (let i = 0; i < NT; i++) {
          const src = i % L;
          const m = tape[i];
          m.position.set((i - NT / 2) * TW + shove, -4.6, -9);
          const sq = k > 0 ? 0.35 + hash(src * 1.3 + k) * 1.1 : 1;
          m.scale.set(sq, live * (2 - sq * 0.8), live);
          m.rotation.set(0, 0, k > 0 ? (hash(src + k * 9) - 0.5) * 0.7 : 0);
          looks.setShader(m, looks.at(Math.floor(src / 3) + k));
        }
        cols.forEach((m, j) => {
          const h = ((j % M) + 1) * RISE + 2;
          m.position.set((j - NC / 2) * CW - shove * 0.6, BASE + 1.5 + h / 2, -15);
          m.scale.set(CW * 0.98, h * live, 1.8 * live);
          m.rotation.set(0, 0, k > 0 ? (hash(j % M + k * 5) - 0.5) * 0.25 : 0);
          looks.setShader(m, looks.at((Math.floor(j / M) + k) % 2 ? 1 : 2));
        });
        // the sawtooth stair lifts as a whole so its broken steps stay in view
        
        rail.visible = false; glint.visible = false;
        // the letters stutter only on the cut itself, then hold still for the frame
        ctx.lyricStyle.jitter = k > 0 ? 0.32 * Math.exp(-(t - last) / 0.07) : 0;
        if (keepCam) {
          const [cp, ct, fov] = CAMS[k % CAMS.length];
          ctx.cam.want(cp, ct, fov, 30);
          if (t - last < 0.05 || info.k < 0.05) ctx.cam.cut();
          // a white splice frame on each cut, gone in a blink
          ctx.bg = new THREE.Color(BGS[k % BGS.length]).lerp(new THREE.Color('#d8d2c8'), k > 0 ? 0.55 * Math.exp(-(t - last) / 0.045) : 0);
        }
      } else {
        // ---- the uncut: one shader, no gaps, one slow climb that never stops
        const s = (t - uncut) * 0.85, fr = s - Math.floor(s), base = Math.floor(s);
        for (let i = 0; i < NT; i++) {
          const m = tape[i];
          m.position.set((i - NT / 2) * TW + ((t - uncut) * 0.5) % TW, -4.6 - q * 1.5, -9);
          m.scale.set(1.09, Math.max(0.001, live * (1 - q)), live);
          m.rotation.set(0, 0, 0);
          looks.setShader(m, looks.signature);
        }
        cols.forEach((m, j) => {
          const jj = j - fr;
          // one tread per step, floating on the diagonal: no step missing, none doubled
          const th = lerp(0.5, 0.22, q);
          m.position.set((jj - NC / 2) * CW, LINE + (jj - NC / 2) * RISE, -15);
          m.rotation.set(0, 0, 0);
          m.scale.set(CW * 1.0, Math.max(0.001, th * live), Math.max(0.001, lerp(1.8, 0.6, q) * live));
          looks.setShader(m, (j + base) % 2 ? looks.signature : looks.at(1));
        });
        // one light walks up the treads, a step at a time, the whole way
        const gj = ((t - uncut) * 1.3) % NC - fr;
        glint.visible = live > 0.05;
        glint.position.set((gj - NC / 2) * CW, LINE + (gj - NC / 2) * RISE + 0.3, -14.9);
        glint.scale.set(1, 1, lerp(1, 0.4, q));
        // the rail he held, along the line of the step noses
        const railLen = NC * CW * Math.hypot(1, slope);
        rail.visible = q > 0.02;
        rail.position.set(0, LINE + 0.9, -15.4);
        rail.rotation.set(0, 0, -(Math.PI / 2 - railAng));
        rail.scale.set(Math.max(0.001, q * live), railLen, Math.max(0.001, q * live));
        if (keepCam) {
          const e = smooth(uncut, span.t1, t);
          ctx.cam.want(V(0, lerp(-0.6, 1.9, e), 12.4), V(0, lerp(-0.35, 0.55, e), 0), 40, 1.4);
          if (t - uncut < 0.05) ctx.cam.cut();
          ctx.bg = new THREE.Color('#0c0b10');
        }
      }
    },
  };
}

// ---------------------------------------------------------------- bed: the tape belts behind the singing
function belts(ctx) {
  // motion: catenary sag and snap (two tapes hang slack and sway in the verse, are drawn taut into stair-steps in the build, and run taut, kick-popped and snipped in the chorus)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.z = -11;
  const N = 64, W = 0.55, SPAN = N * W;
  const gm = geo.rbox(W * 0.86, 1, 0.12, 0.04);
  const B = [strip(looks, gm, looks.at(3), looks.at(1), N, 4), strip(looks, gm, looks.at(4), looks.at(2), N, 3)];
  B.forEach(b => b.meshes.forEach(m => g.add(m)));
  const snares = (beat.ev.snare || []).filter(x => { const b = beat.beat(x); return Math.abs(b - Math.round(b)) < 0.12; });
  const snipEv = snares.map(x => ({ t: x, x: 0, y: -7.6, z: 0.3, s: 0.8 }));
  const snips = sparks(snipEv, looks.basic('#ffe9c4'), { gm: geo.cone(0.5, 1.6, 3), n: 8, life: 0.4, speed: 3, grav: -8, size: 0.1, K: 3 }); g.add(snips);
  return {
    group: g,
    update(t) {
      const st = ctx.lyricState || {}, mode = st.mode;
      const pres = (1 - aside(ctx, t)) * (1 - 0.9 * (ctx.quiet || 0));
      g.visible = pres > 0.01;
      if (!g.visible) return;
      const line = st.line >= 0 ? song.lines[st.line] : null;
      const enter = line ? smooth(line.t - 0.1, line.t + 0.6, t) : 0;
      const hook = mode === 'hook', pre = mode === 'pre';
      const kick = beat.env('kick', t, 0.14), snare = beat.env('snare', t, 0.1);
      const ls = beat.last('snare', t), snipA = hook && ls ? Math.exp(-(t - ls.t) / 0.12) : 0;
      const lk = beat.last('kick', t), kx = lk ? (t - lk.t) * 30 - SPAN / 2 : 99;   // a pop that runs along the belt
      for (let b = 0; b < 2; b++) {
        const dir = b ? -1 : 1;
        // kept out of the text band (belts at z -11 project at about 0.53x onto the words' plane): verse below -4 / above 1,
        // build clear of the whole stepped block, chorus framing the block above and below
        const y0 = hook ? (b ? 8.0 : -7.4) : pre ? (b ? 7.6 : -9.2) : (b ? 3.8 : -8.4);
        const off = hook ? t * 1.6 * dir : pre ? t * 0.5 * dir : 0;
        const sag = hook ? 0 : pre ? 1.1 * (1 - enter) : 1.1 + 0.25 * Math.sin(t * 0.7 + b);   // the slack, taken up by the build
        for (let i = 0; i < N; i++) {
          let x = (((i * W + off) % SPAN) + SPAN) % SPAN - SPAN / 2;
          let h = 0.3, show = true;
          if (!hook && !pre) show = i % 3 !== 1;                                  // verse: sparse and thin, hanging slack
          if (pre) h = 0.3 + Math.max(0, Math.floor((x + SPAN / 2) / 2.2)) * 0.11 * enter;   // build: stair-steps rising along the belt
          if (hook) {                                                             // chorus: kick-popped, and a snip at the centre on every snare
            h = 0.5 + 0.9 * Math.exp(-((x - kx) ** 2) / 3) * kick + 0.15 * kick;
            x += Math.sign(x) * 1.4 * snipA * Math.exp(-Math.abs(x) / 3);
          }
          if (!show) { B[b].hide(i); continue; }
          const sc = pres * (hook ? 1 : 0.8);
          const u = x / (SPAN / 2), hang = -sag * (1 - u * u) * (b ? -1 : 1) * (b ? 0.6 : 1) + Math.sin(t * 1.1 + u * 2) * 0.12 * sag;
          const slope = sag * 2 * u / (SPAN / 2) * (b ? -1 : 1);
          B[b].put(i, x, y0 + hang + (b ? 1 : -1) * h / 2, 0, 0, 0, (hook ? wobble(t - (lk ? lk.t : -9), 3, 8) * 0.15 * Math.sin(i) : 0) + slope * 1.5, sc, Math.max(0.001, h * sc), sc);
        }
        B[b].done();
      }
      if (hook) snips.update(t); else snips.visible = false;
      snips.visible = hook;
    },
  };
}

// ---------------------------------------------------------------- motif: the staircase
function motif(ctx) {
  const { looks } = ctx;
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const h = 0.25 * (i + 1);
    const m = looks.mesh(geo.box(0.8, h, 0.25), i % 2 ? looks.signature : looks.at(1));
    m.position.set(0, h / 2 - 0.75, 0.625 - i * 0.25); g.add(m);
  }
  return g;
}

export default {
  stretches: ['timecodeIntro', 'radioCut', 'scales', 'wholeStair', 'upToTheDoor'],
  turn: 'splice',
  bed: 'belts',
  scenes: { timecodeIntro, radioCut, scales, wholeStair, upToTheDoor, splice, belts },
  motif,
};

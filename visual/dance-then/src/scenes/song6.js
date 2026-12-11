// 6. Dead Air: silence made visible. The applause got quieter; a second of dead air longer every night, and he has to fill it.
// Stretches: 0 intro (a microphone in a spotlight; a ring of heads nodding on the beat) · 1 the clock of 60 seconds, frozen whenever
//            the music stops · 2 the room inhales and holds on every pause; spent applause falls as confetti
//            · 3 outro (the count becomes objects, one per bar, the gaps stretching; the microphone left alone, the light goes off).
// Turn: black, one tiny radio, faint floor rings for the drone; one held breath; then the hardest cut-in of the album.
// Bed: a great pendulum behind the singing: slow under the verse, quickening through the build, and on the chorus it swings
//      while he sings and stops dead in every pause ("say it then wait").
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };
const glow = (looks, hex, opacity, extra = {}) => looks.basic(hex, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, ...extra });
const SPOT = '#fff1d6';

// ---------------------------------------------------------------- juice kit (the same small helpers in songs 1, 4 and 6)
// a decaying wobble after a hit (a = seconds since it): springy overshoot and settle
const spring = (a, f = 16, d = 7) => (a < 0 ? 0 : Math.exp(-a * d) * Math.sin(a * f));
// seconds since the last of the given times (9 if none yet)
const since = (times, t) => { const i = lastIndex(times, t); return i < 0 ? 9 : t - times[i]; };
const _col = new THREE.Color();
// impact bursts: `per` bits thrown from origin(h) at each hit h, a pure function of the time since the hit
function burst(mesh, times, t, { life = 0.6, per = 10, origin, speed = 4, grav = 8, size = 1, up = 0.7, plane = 'xz', seed = 0, floor = -Infinity }) {
  let k = 0;
  for (let h = lastIndex(times, t); h >= 0 && k < mesh.count; h--) {
    const age = t - times[h];
    if (age > life) break;
    const p = origin(h);
    if (!p) continue;
    const f = age / life;
    for (let j = 0; j < per && k < mesh.count; j++, k++) {
      const a = hash(h * 13.1 + j * 7.7 + seed) * Math.PI * 2, sp = speed * (0.45 + 0.55 * hash(h * 5.3 + j * 3.1 + seed));
      let x, y, z;
      if (plane === 'xy') {
        x = p.x + Math.cos(a) * sp * age; y = p.y + Math.sin(a) * sp * age - 0.5 * grav * age * age; z = p.z + (hash(j + h * 9) - 0.5) * sp * age * 0.4;
      } else {
        const e = up * (0.25 + 0.75 * hash(h * 3.3 + j * 1.9 + seed));
        x = p.x + Math.cos(a) * Math.cos(e) * sp * age; z = p.z + Math.sin(a) * Math.cos(e) * sp * age;
        y = Math.max(floor, p.y + Math.sin(e) * sp * age - 0.5 * grav * age * age);
      }
      mesh.put(k, x, y, z, age * 9 + j, age * 6 + h, 0, Math.max(0.001, size * (1 - f * f)));
    }
  }
  for (; k < mesh.count; k++) mesh.hide(k);
  mesh.done();
}
// shockwave rings (additive, fading by colour) from origin(h) at each hit
function ringMesh(looks, n, opacity = 0.6) {
  const m = inst(geo.ring(0.9, 1, 64), looks.basic('#ffffff', { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), n);
  for (let i = 0; i < n; i++) m.setColorAt(i, _col.set('#ffffff'));
  return m;
}
function shock(mesh, times, t, { life = 0.7, origin, r0 = 0.3, r1 = 4, hex = '#ffffff', k = 1, flat = true }) {
  let n = 0;
  for (let h = lastIndex(times, t); h >= 0 && n < mesh.count; h--) {
    const age = t - times[h];
    if (age > life) break;
    const p = origin(h);
    if (!p) continue;
    const f = age / life, r = r0 + (r1 - r0) * easeOut(f);
    mesh.put(n, p.x, p.y, p.z, flat ? -Math.PI / 2 : 0, 0, 0, r, r, r);
    mesh.setColorAt(n, _col.set(hex).multiplyScalar(k * (1 - f)));
    n++;
  }
  for (; n < mesh.count; n++) mesh.hide(n);
  mesh.done();
}
// the lyric stage's sections as smooth weights over time (verse, build-up, chorus), worked out once from the song
// (same rules as lyrics.js; ctx.lyricState.mode says the same thing frame by frame, this also lets the bed ease between them)
function lyricModes(ctx) {
  const { song } = ctx, L = song.lines, turn = ctx.turn;
  const norm = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
  const cnt = new Map();
  for (const l of L) cnt.set(norm(l.text), (cnt.get(norm(l.text)) || 0) + 1);
  const m = L.map(l => (turn && l.t >= turn[0] - 0.01 && l.t < turn[1]) ? 'turn' : cnt.get(norm(l.text)) > 1 ? 'hook' : 'verse');
  for (let i = 1; i < L.length; i++) {
    if (m[i] !== 'hook' || m[i - 1] === 'hook') continue;
    for (const P of [i - 1, i - 2]) if (P >= 0 && m[P] === 'verse' && !song.stretches.some(s => s.before === P + 1)) m[P] = 'pre'; else break;
  }
  const runs = [];
  L.forEach((l, i) => {
    const brk = song.stretches.some(s => s.before === i);
    if (!runs.length || runs[runs.length - 1].mode !== m[i] || brk) runs.push({ mode: m[i], t0: l.t - 0.2, last: i });
    runs[runs.length - 1].last = i;
  });
  for (const r of runs) {
    const st = song.stretches.find(s => s.before === r.last + 1), nx = L[r.last + 1];
    r.t1 = st ? st.t0 : nx ? nx.t - 0.2 : L[r.last].end + 1.5;
  }
  return t => {
    const w = { verse: 0, pre: 0, hook: 0, turn: 0, preU: 0, hookT0: -9, run: null };
    for (const r of runs) {
      const k = smooth(r.t0 - 0.35, r.t0 + 0.15, t) * (1 - smooth(r.t1 - 0.1, r.t1 + 0.45, t));
      if (k > w[r.mode]) {
        w[r.mode] = k;
        if (r.mode === 'pre') w.preU = clamp((t - r.t0) / (r.t1 - r.t0));
        if (r.mode === 'hook') w.hookT0 = r.t0 + 0.2;
      }
    }
    return w;
  };
}
// 1 while a stretch or the Turn has the stage (the bed steps aside quickly, and comes back after the hand-off)
function stepAside(ctx, t) {
  let p = ctx.inStretch ? 1 : 0;
  const spans = ctx.song.stretches.map(s => [s.t0, s.t1]);
  if (ctx.turn) spans.push(ctx.turn);
  for (const [a, b] of spans) p = Math.max(p, smooth(a - 0.25, a + 0.1, t) * (1 - smooth(b + 0.4, b + 1.1, t)));
  return p;
}

// ---------------------------------------------------------------- dead air, from the song's own data
// The song is silent where no drum is sounding and no word is being sung. Returns sorted [a, b] windows.
// (ctx.beat.silent only works while the audio plays; this also works paused and scrubbing.)
const SIL = new WeakMap();
function silences(song) {
  if (SIL.has(song)) return SIL.get(song);
  const ev = [];
  for (const k of Object.keys(song.drums)) for (const x of song.drums[k]) ev.push([x, x + 0.12]);
  for (const w of song.words) ev.push([w.t, Math.max(w.end, w.t + 0.1)]);
  ev.sort((a, b) => a[0] - b[0]);
  const out = [];
  let end = 0;
  for (const [a, b] of ev) {
    if (a - end > 0.3) out.push([end + 0.04, a]);
    end = Math.max(end, b);
  }
  if (song.duration - end > 0.3) out.push([end + 0.04, song.duration + 10]);
  SIL.set(song, out);
  return out;
}
// the silence window containing t, or null
function silentAt(song, t) {
  const S = silences(song);
  let lo = 0, hi = S.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (S[m][1] <= t) lo = m + 1; else if (S[m][0] > t) hi = m - 1; else return S[m]; }
  return null;
}
// the frozen clock: during a silence, time stops at the moment the sound stopped
function frozen(ctx, t) {
  const w = silentAt(ctx.song, t);
  if (w) return w[0];
  return t;
}

// ---------------------------------------------------------------- props
// a microphone on a stand, about 2.9 tall; the head (soft) at the top of the rigid pole
function microphone(looks, body, head) {
  const g = new THREE.Group();
  const base = looks.mesh(geo.cyl(0.42, 0.48, 0.07, 32), body); base.position.y = 0.035; g.add(base);
  const pole = looks.mesh(geo.cyl(0.035, 0.035, 2.5, 12), body); pole.position.y = 1.3; g.add(pole);
  const clip = looks.mesh(geo.cyl(0.05, 0.05, 0.16, 12), body); clip.position.y = 2.58; g.add(clip);
  const mic = new THREE.Group(); mic.position.y = 2.62; mic.rotation.x = 0.45; g.add(mic);
  const handle = looks.mesh(geo.cyl(0.07, 0.045, 0.42, 16), body); handle.position.y = 0.16; mic.add(handle);
  const grille = looks.mesh(geo.sphere(0.13, 24), head); grille.position.y = 0.44; mic.add(grille);
  g.userData.head = grille;
  return g;
}

// the 60 tick-blocks of the clock (and of the count at the end)
const BLOCK = () => geo.rbox(0.42, 0.95, 0.3, 0.07);

function spotlight(looks, height = 9, radius = 1.7) {
  const g = new THREE.Group();
  const coneG = new THREE.ConeGeometry(radius, height, 48, 1, true); coneG.translate(0, height / 2, 0);
  const cone = new THREE.Mesh(coneG, glow(looks, SPOT, 0.07, { side: THREE.DoubleSide })); g.add(cone);
  const pool = new THREE.Mesh(geo.cyl(radius, radius, 0.01, 64), glow(looks, SPOT, 0.16)); pool.position.y = 0.01; g.add(pool);
  return g;
}

// ---------------------------------------------------------------- 0. intro: the thing said, and the nods
function nods(ctx, span) {
  // motion: nod chain (each kick passes a nod head to head round the ring; it changes direction every bar, and every 4th bar they all nod at once)
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.z = -2;
  const floor = new THREE.Mesh(geo.cyl(30, 30, 0.1, 96), looks.floor(looks.at(1))); floor.position.y = -0.05; g.add(floor);
  const mic = microphone(looks, looks.at(1), looks.signature); g.add(mic);
  const spot = spotlight(looks); g.add(spot);
  // a ring of heads around the front, three rows, in the dark outside the light
  const H = [];
  for (const [r, n] of [[3.6, 19], [4.8, 25], [6.0, 31]]) for (let i = 0; i < n; i++) {
    const a = lerp(-1.25, 1.25, i / (n - 1)) + (H.length % 2) * 0.03;
    H.push({ x: Math.sin(a) * r, z: Math.cos(a) * r, r, a, s: hash(H.length * 3.7) });
  }
  const heads = inst(geo.sphere(0.11, 12), looks.basic('#d8cfbf'), H.length); g.add(heads);   // the audience as points
  const bodies = inst(geo.capsule(0.2, 0.45), looks.basic('#0c0b10'), H.length); g.add(bodies);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const bars = kicks.filter(k => Math.abs(beat.bar(k) - Math.round(beat.bar(k))) < 0.02);
  const motes = inst(geo.sphere(0.02, 6), looks.basic(SPOT), 50); g.add(motes);
  const MR = rng(6), M = Array.from({ length: 50 }, () => ({ a: MR() * 6.28, r: MR() * 1.4, y: MR() * 8, w: 0.1 + MR() * 0.2 }));
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5)), grow = easeOut(clamp((t - span.t0 - 0.2) / 1.2)) * out;
      const ki = passed(kicks, t);
      const bar = Math.floor(beat.bar(t)), dir = bar % 2 ? 1 : -1, unison = bar % 4 === 3;
      // the nods: down on the kick, back up over the beat. As the intro goes on, more heads stop nodding.
      const tired = smooth(span.t0 + 4, span.t1, t) * 0.45;
      H.forEach((h, i) => {
        const miss = hash(i * 7.1 + ki * 1.3) < tired;
        // the wave: each head nods a little after its neighbour; the nod overshoots back up and settles
        const delay = unison ? 0 : (h.a * dir + 1.25) / 2.5 * beat.spb * 0.6;
        const a = since(kicks, t - delay);
        const nod = miss ? 0 : Math.exp(-a / 0.14) * Math.min(1, a / 0.03) * (unison ? 1.4 : 1) - spring(a - 0.18, 18, 6) * 0.35;
        const lean = h.r - 0.18 * nod;
        const y = 0.75 + (h.r - 3.6) * 0.18;                       // the back rows sit higher (raked)
        bodies.put(i, Math.sin(h.a) * h.r, y * grow, Math.cos(h.a) * h.r, 0, h.a, 0, Math.max(0.001, grow));
        heads.put(i, Math.sin(h.a) * lean, (y + 0.68 - 0.14 * nod) * grow, Math.cos(h.a) * lean, 0, 0, 0, Math.max(0.001, grow * (0.95 + 0.1 * h.s)));
      });
      heads.done(); bodies.done();
      // dust turning slowly in the cone of light
      for (let i = 0; i < M.length; i++) {
        const m = M[i], y = (m.y + t * m.w) % 8, rr = m.r * (y / 9 + 0.15) / 1.05;
        motes.put(i, Math.cos(m.a + t * 0.2) * rr, y, Math.sin(m.a + t * 0.2) * rr, 0, 0, 0, grow);
      }
      motes.done();
      mic.scale.setScalar(Math.max(0.001, backOut(clamp((t - span.t0 - 0.1) / 0.6)) * out));
      // the spotlight flares on each bar line, the pool of light pulses on the kicks
      const sb = since(bars, t), kp = Math.exp(-since(kicks, t) / 0.12);
      spot.scale.set(Math.max(0.001, out * (1 + 0.15 * Math.exp(-sb / 0.15))), 1, Math.max(0.001, out * (1 + 0.15 * Math.exp(-sb / 0.15))));
      spot.children[1].scale.set(1 + 0.12 * kp, 1, 1 + 0.12 * kp);
      const u = info.u, push = Math.exp(-sb / 0.2);
      ctx.cam.want(V(lerp(2.4, 0.8, u), lerp(6.2, 4.6, u) - push * 0.2, lerp(9.5, 7.6, u) - push * 0.35), V(0, 1.3, -2.2), 38, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 8 + 2 * Math.exp(-sb / 0.15), -1.2);
      ctx.bg = new THREE.Color('#07070a');
    },
  };
}

// ---------------------------------------------------------------- 1. the clock of 60 seconds; dead air freezes it
function deadClock(ctx, span) {
  // motion: converge and lock (scattered blocks fly in and lock into the dial on the first kick; dead air freezes them in flight)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.3, -1.5);
  const N = 60, R = 4.3;
  const blocks = [], rnd = rng(60);
  for (let i = 0; i < N; i++) {
    const m = looks.mesh(BLOCK(), looks.at(2)); g.add(m);
    const a = Math.PI / 2 - i / N * Math.PI * 2;
    const from = V((rnd() - 0.5) * 30, (rnd() - 0.5) * 18, 4 + rnd() * 8);
    blocks.push({ m, a, from, spin: V(rnd() * 6, rnd() * 6, rnd() * 6) });
  }
  const hand = new THREE.Group(); g.add(hand);
  const handM = looks.mesh(geo.box(0.09, R - 0.9, 0.08), looks.signature); handM.position.y = (R - 0.9) / 2; hand.add(handM);
  const tip = looks.mesh(geo.cone(0.18, 0.5, 4), looks.signature); tip.position.y = R - 0.75; hand.add(tip);
  const hub = looks.mesh(geo.sphere(0.32, 24), looks.at(3)); g.add(hub);
  // a small microphone at the centre of the clock: inside the hard ring
  const mic = microphone(looks, looks.at(1), looks.signature); mic.scale.setScalar(0.42); mic.position.set(0, -1.25, 0.6); g.add(mic);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const land = kicks[0] ?? span.t0 + 2;                       // every block lands on the first kick
  const starts = blocks.map((_, i) => span.t0 + 0.25 + hash(i * 1.7) * Math.max(0.2, (land - span.t0) * 0.45));
  const sparks = inst(geo.box(0.06, 0.06, 0.06), looks.basic('#fff4d8'), 60 * 3 + 3 * 8); g.add(sparks);
  const sparkB = inst(geo.box(0.05, 0.05, 0.05), looks.basic('#bfe0ff'), 2 * 8); g.add(sparkB);
  const rings = ringMesh(looks, 2, 0.6); g.add(rings);
  const slot = i => { const a = Math.PI / 2 - i / N * Math.PI * 2; return V(Math.cos(a) * R, Math.sin(a) * R, 0.2); };
  const landT = blocks.map(() => land);
  const fours = kicks.filter((_, i) => i % 16 === 15);
  return {
    group: g,
    update(t, info) {
      // dead air: the whole frame stops on the moment the sound stopped
      const te = frozen(ctx, t);
      const still = te !== t;
      const out = 1 - easeOut(clamp(info.out * 2.5));
      const lit = passed(kicks, te), kick = beat.env('kick', te, 0.15);
      blocks.forEach((b, i) => {
        const k = easeIn(clamp((te - starts[i]) / Math.max(0.05, land - starts[i])));
        const home = V(Math.cos(b.a) * R, Math.sin(b.a) * R, 0);
        b.m.position.lerpVectors(b.from, home, k);
        b.m.rotation.set(b.spin.x * (1 - k), b.spin.y * (1 - k), b.a - Math.PI / 2 + b.spin.z * (1 - k));
        b.m.visible = te > starts[i] - 0.05;
        const on = i < lit, fresh = on && i === lit - 1;
        looks.setShader(b.m, on ? looks.at(i % 2 ? 0 : 2) : looks.at(1));
        const sq = fresh ? 1 + 0.35 * kick : 1;
        b.m.scale.set(Math.max(0.001, out / Math.sqrt(sq)), Math.max(0.001, out * sq), Math.max(0.001, out));
      });
      // the hand ticks to the newest lit block, overshooting a little
      // the slam: every block throws sparks as it lands, a ring goes round the dial; each new second spits a few
      burst(sparks, landT, te, { life: 0.6, per: 3, origin: h => slot(h), speed: 4, grav: 6, size: out, plane: 'xy' });
      burst(sparkB, kicks, te, { life: 0.4, per: 8, origin: h => (h > 0 ? slot(h) : null), speed: 2.5, grav: 6, size: out, plane: 'xy', seed: 2 });
      shock(rings, [land, ...fours], te, { life: 0.7, origin: () => V(0, 0, 0), r0: R * 0.9, r1: R * 1.8, hex: '#fff4d8', k: out, flat: false });
      const s4 = since(fours, te);
      g.rotation.z = spring(s4, 22, 6) * 0.05;                           // every 4th bar the whole dial shudders
      const prev = Math.max(0, lit - 1), last = lit > 0 ? kicks[lit - 1] : span.t0;
      const step = backOut(clamp((te - last) / 0.18), 2.4);
      hand.rotation.z = -((Math.max(0, prev - 1) + step) / N) * Math.PI * 2;
      hand.visible = te >= land - 0.01;
      hand.scale.setScalar(Math.max(0.001, out));
      hub.scale.setScalar(Math.max(0.001, out * (1 + 0.2 * kick + spring(te - last, 30, 9) * 0.25)));
      mic.scale.setScalar(Math.max(0.001, 0.42 * out));
      const u = (te - span.t0) / (span.t1 - span.t0);
      const slam = Math.exp(-Math.max(0, te - land) / 0.15) * (te >= land ? 1 : 0);
      ctx.cam.want(V(Math.sin(u * 2.2) * 1.8, 0.6 + u * 0.6 + slam * 0.3, 15 - u * 1.5 - slam * 1.5), V(0, 0.3, -1.5), 42 + slam * 4, still ? 30 : 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(Math.sin(te * 0.9) * 5, 4, 6);
      ctx.bg = new THREE.Color(still ? '#0a0a0c' : '#0d0c12').lerp(new THREE.Color('#d8d2c4'), slam * 0.5);
    },
  };
}

// ---------------------------------------------------------------- 2. the pause is a dragon holding its breath: the room inhales and holds
function breath(ctx, span) {
  // motion: held breath (the room's walls draw in and swell on every pause, hold, and let go with a wobble)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group();
  const W = 7, D = 13, HT = 8, back = -10;
  const floor = looks.mesh(geo.rbox(W * 2 + 2, 0.3, D + 2, 0.1), looks.at(1)); floor.position.set(0, -0.15, back + D / 2); g.add(floor);
  const wallMat = looks.at(5);
  const left = looks.mesh(geo.rbox(0.6, HT, D, 0.28), wallMat); g.add(left);
  const right = looks.mesh(geo.rbox(0.6, HT, D, 0.28), wallMat); g.add(right);
  const rear = looks.mesh(geo.rbox(W * 2, HT, 0.6, 0.28), wallMat); g.add(rear);
  const ceil = looks.mesh(geo.rbox(W * 2, 0.6, D, 0.28), wallMat); g.add(ceil);
  const mic = microphone(looks, looks.at(1), looks.signature); mic.position.set(0, 0, -2.5); g.add(mic);
  const spot = spotlight(looks, HT - 0.6, 1.4); spot.position.set(0, 0, -2.5); g.add(spot);
  // the pauses inside this stretch, from the song data
  const pauses = silences(song).filter(([a, b]) => b > span.t0 && a < span.t1 + 0.5 && b - a > 0.45);
  const inhale = t => {
    let v = 0.12 * (0.5 - 0.5 * Math.cos(((t - span.t0) / (beat.spb * 8)) * Math.PI * 2));   // the room breathing slowly, every two bars
    for (const [a, b] of pauses) {
      const pre = Math.max(span.t0, a - 0.55);
      const k = smooth(pre, a, t) * (1 - easeOut(clamp((t - b) / 0.45)));
      v = Math.max(v, k);
    }
    return v;
  };
  // confetti: spent applause, released on the snares (the claps), falling, piling on the floor
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const PER = 16, C = Math.max(1, snares.length * PER), R = rng(66);
  const bits = [];
  for (let s = 0; s < snares.length; s++) for (let j = 0; j < PER; j++)
    bits.push({ t: snares[s] + R() * 0.12, x: (R() - 0.5) * (W * 2 - 2), z: back + 1 + R() * (D - 2), v: 0.9 + R() * 0.8, ph: R() * 6.28, sw: 0.3 + R() * 0.6, r: R() });
  const conf = inst(new THREE.CircleGeometry(0.15, 3), looks.mat(looks.at(4)), C); g.add(conf);
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5)), appear = easeOut(clamp((t - span.t0 - 0.2) / 0.8));
      const te = frozen(ctx, t);                         // the held pause stops the confetti in the air
      // the exhale after each pause: the walls overshoot outward and wobble back
      const ends = pauses.map(p => p[1]), ex = spring(since(ends, t), 11, 4) * 0.35;
      const b = inhale(t) - ex, sc = Math.max(0.001, appear * out);
      // walls pulled in and swelling (soft, distorted) on the inhale; the microphone stays rigid
      const w = W - 1.6 * b, top = HT - 1.3 * b, sw = 1 + 2.2 * b;
      left.position.set(-w * sc, top / 2, back + D / 2); left.scale.set(sw, top / HT, 1 - 0.05 * b);
      right.position.set(w * sc, top / 2, back + D / 2); right.scale.set(sw, top / HT, 1 - 0.05 * b);
      rear.position.set(0, top / 2, back + 1.6 * b); rear.scale.set(w / W, top / HT, sw);
      ceil.position.set(0, top * sc + 0.3, back + D / 2); ceil.scale.set(w / W, sw, 1);
      for (const m of [left, right, rear, ceil]) m.visible = appear > 0.01;
      floor.scale.setScalar(sc);
      mic.scale.setScalar(sc); spot.scale.set(sc, 1, sc);
      const ceilY = top - 0.3;
      for (let i = 0; i < bits.length; i++) {
        const p = bits[i], age = te - p.t;
        if (age < 0 || out < 0.01) { conf.hide(i); continue; }
        const y = ceilY - age * p.v;
        const x = p.x * (w / W) + Math.sin(age * 2.2 + p.ph) * p.sw;
        // each clap throws its handful up and out first (a puff), then it flutters down
        const puff = (1 - Math.exp(-age * 5)) * 1.1;
        const px = x + Math.cos(p.ph) * puff * 0.9, pz = p.z + Math.sin(p.ph) * puff * 0.5, py = y + puff * 0.8;
        if (py <= 0.03) conf.put(i, p.x * (w / W) + Math.cos(p.ph) * 1.0, 0.03 + p.r * 0.02, p.z + Math.sin(p.ph) * 0.55, -Math.PI / 2, 0, p.ph, out);
        else conf.put(i, px, py, pz, age * 3 + p.ph, age * 2.1, age * 1.3, out);
      }
      conf.done();
      ctx.cam.want(V(0.6 + ex * 0.4, 2.4, 6.8 - b * 1.4), V(0, 2.6, -5), 50 - b * 4, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, top - 1 - Math.max(0, b) * 2, -2.5);
      ctx.bg = new THREE.Color('#08070b');
    },
  };
}

// ---------------------------------------------------------------- Turn: black; one tiny radio; the drone on the floor; one held breath; the cut
function radio(ctx, span) {
  // motion: suspension, then shatter (everything hangs on one breath; the cut-in blows it apart)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -2.6, -10);
  const set = new THREE.Group(); g.add(set);
  const body = looks.mesh(geo.rbox(0.9, 0.55, 0.32, 0.08), looks.at(2)); body.position.y = 0.28; set.add(body);
  const grille = looks.mesh(geo.cyl(0.17, 0.17, 0.04, 24), looks.at(5)); grille.rotation.x = Math.PI / 2; grille.position.set(-0.2, 0.3, 0.17); set.add(grille);
  const dial = new THREE.Mesh(geo.box(0.26, 0.08, 0.02), looks.basic('#ffb45a')); dial.position.set(0.2, 0.36, 0.17); set.add(dial);
  const ant = looks.mesh(geo.box(0.02, 1.0, 0.02), looks.at(2)); ant.position.set(0.3, 0.98, 0); ant.rotation.z = -0.35; set.add(ant);
  // the drone you feel more than hear: faint rings crossing the floor, slowly
  const NR = 7, rings = [];
  for (let i = 0; i < NR; i++) { const r = new THREE.Mesh(geo.ring(0.985, 1, 128), glow(looks, '#8fa0c0', 0.16)); r.rotation.x = -Math.PI / 2; g.add(r); rings.push(r); }
  // the cut-in: a burst of shards, pointy against the soft rings
  const NS = 48, R = rng(157);
  const shards = Array.from({ length: NS }, (_, i) => {
    const m = looks.mesh(geo.cone(0.18, 0.9, 4), looks.at(i)); m.visible = false; g.add(m);
    const a = R() * Math.PI * 2, e = (R() - 0.3) * 1.2;
    return { m, d: V(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.3, Math.sin(a) * Math.cos(e) * 0.3 - 0.1).normalize(), sp: 9 + R() * 12, rot: V(R() * 9, R() * 9, R() * 9) };
  });
  // a wall of full saturation far behind everything, for the frames the backdrop needs to catch up
  const flash = new THREE.Mesh(geo.plane(160, 90), looks.basic('#ff1840')); flash.position.set(0, 2.6, -25); flash.visible = false; g.add(flash);
  const lineAt = txt => (song.lines.find(l => l.text.startsWith(txt)) || {}).t;
  const quietAt = (song.lines.find(l => l.text.startsWith('When I was small')) || {});
  const goesQuiet = quietAt.t !== undefined ? song.words.filter(w => w.line === song.lines.indexOf(quietAt)).slice(-1)[0]?.end ?? quietAt.t + 3 : span.t0 + 4;
  void lineAt;
  return {
    group: g,
    update(t, info) {
      const q = ctx.quiet, appear = easeOut(info.in);
      const te = Math.min(frozen(ctx, t), span.t1);
      const after = t - span.t1;                       // > 0 once the music cuts back in
      // one held breath: everything slowly fills, then hangs
      const br = smooth(span.t0, span.t0 + (span.t1 - span.t0) * 0.6, te);
      set.scale.set(1 + 0.08 * br, 1 + 0.16 * br, 1 + 0.08 * br);
      set.scale.multiplyScalar(Math.max(0.001, appear * (1 - 0.3 * q) * (after > 0 ? 1 + 0.6 * Math.exp(-after / 0.15) : 1)));
      set.rotation.y = -0.35 + Math.sin(te * 0.15) * 0.05;
      // the radio goes quiet, and comes back on the cut
      const on = te < goesQuiet ? 1 : after > 0 ? 1 : 0;
      dial.visible = on > 0 || hash(Math.floor(t * 20)) > 0.97;
      // rings: 34 Hz drawn as a slow crawl outward, frozen in the dead air before the cut
      rings.forEach((r, i) => {
        const f = ((te - span.t0) / 4.5 + i / NR) % 1;
        const rad = 0.6 + f * 16;
        r.scale.set(rad, rad, 1);
        r.visible = after < 0.05 && appear > 0.01;
        r.material.opacity = 0.16;
      });
      // the shards, once, on the cut
      shards.forEach((s, i) => {
        s.m.visible = after > 0 && after < 1.0;
        if (!s.m.visible) return;
        const k = 1 - Math.exp(-after * 3);
        s.m.position.copy(s.d).multiplyScalar(s.sp * k * 0.6).add(V(0, 0.4, 0));
        s.m.rotation.set(s.rot.x * k, s.rot.y * k, s.rot.z * k);
        s.m.scale.setScalar(Math.max(0.001, (1 - easeIn(after)) * 1.4));
        looks.setShader(s.m, looks.at(i + Math.floor(after * 8)));
      });
      flash.visible = after > 0 && after < 0.3;
      // stretched ticks: the words arrive slower while the breath is held
      ctx.lyricStyle.timeScale = after > 0 ? 1 : 1 + 0.7 * br;
      if (after > 0 && after < 0.05) ctx.cam.cut();
      ant.rotation.z = -0.35 + spring(after, 24, 5) * 0.5;
      if (after > 0) {
        const f = Math.exp(-after / 0.35);
        ctx.bg = new THREE.Color('#ff1840').multiplyScalar(f).add(new THREE.Color('#0b0a10').multiplyScalar(1 - f));
        ctx.light.set(0, 3, 9);
        ctx.cam.want(V(0, 0.4, 12 - 1.2 * Math.exp(-after / 0.2)), V(0, 0, 0), 40 + 6 * Math.exp(-after / 0.2), 8);
      } else {
        ctx.bg = new THREE.Color('#000000');
        ctx.cam.want(V(0, 0.4, lerp(12, 11, br)), V(0, 0, 0), 40, 0.6);
      }
      void beat;
    },
  };
}

// ---------------------------------------------------------------- 3. outro: one two three four five; the microphone alone, the light off
function count(ctx, span) {
  // motion: metronome placement (one block set down per bar, further away each time; at the end they leave, last first)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(40, 40, 0.1, 96), looks.floor(looks.at(1))); floor.position.y = -0.05; g.add(floor);
  const M = V(-4, 0, 0);
  const mic = microphone(looks, looks.at(1), looks.signature); mic.position.copy(M); g.add(mic);
  const spot = spotlight(looks, 9, 1.6); spot.position.copy(M); g.add(spot);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const firstBar = Math.ceil(beat.bar((kicks[0] ?? span.t0) - 0.05));
  const S = silences(song), end = S[S.length - 1][0];             // the last sound of the album's centre
  const lastKick = Math.min(kicks[kicks.length - 1] ?? span.t1 - 10, end - 8);   // the count stops where the beat starts to break up
  const place = [];
  for (let b = firstBar; beat.barTime(b) <= lastKick + 0.05; b++) place.push(beat.barTime(b));
  const n = place.length;
  // the gaps between them stretch: each a little longer than the one before
  const pos = []; let x = M.x + 1.6;
  for (let i = 0; i < n; i++) { pos.push(V(x, 0, -0.35 * i)); x += 0.45 * Math.pow(1.11, i); }
  const blocks = place.map((_, i) => { const m = looks.mesh(BLOCK(), looks.at(i % 2 ? 0 : 5)); g.add(m); return m; });
  // after the last kick they leave again, last first, until the microphone is alone
  const leave = place.map((_, i) => lerp(lastKick + 0.4, end - 0.6, (n - 1 - i) / Math.max(1, n - 1)));
  const offAt = end + 0.25;
  const dust = inst(geo.box(0.05, 0.05, 0.05), looks.basic('#d8c8a8'), 2 * 10); g.add(dust);
  const rings = ringMesh(looks, 2, 0.5); g.add(rings);
  const shadowMat = looks.basic('#000000', { transparent: true, opacity: 0.5, depthWrite: false });
  const shadows = place.map((_, i) => { const m = new THREE.Mesh(geo.cyl(0.35, 0.35, 0.01, 20), shadowMat); m.position.set(pos[i].x, 0.012, pos[i].z); g.add(m); return m; });
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.14);
      blocks.forEach((m, i) => {
        // it falls into its place on the downbeat, squashes, springs back; leaving, it hops once and sinks
        const a = t - place[i], p = clamp((a + 0.2) / 0.2), l = (t - leave[i]) / 0.5;
        m.visible = p > 0 && l < 1;
        const hop = l > -0.3 && l < 0 ? Math.sin((l + 0.3) / 0.3 * Math.PI) * 0.35 : 0;
        m.position.set(pos[i].x, 0.48 + (1 - easeIn(p)) * 3.5 + hop - easeIn(clamp(l)) * 1.2, pos[i].z);
        const sq = a > 0 ? Math.exp(-a / 0.07) * 0.4 - spring(a - 0.1, 20, 7) * 0.12 : 0;
        const beatSq = i === passed(place, t) - 1 ? 0.25 * kick : 0;
        m.scale.set(1 + sq * 0.6, Math.max(0.001, (1 - sq + beatSq) * (1 - easeIn(clamp(l)))), 1 + sq * 0.6);
        m.rotation.set(0, -0.25 + spring(a, 16, 6) * 0.1, 0);
        const sp = clamp((a + 0.5) / 0.5);
        shadows[i].visible = sp > 0 && l < 0.5 && t < offAt;
        shadows[i].scale.setScalar(Math.max(0.001, lerp(0.3, 1, sp) * (1 - clamp(l * 2))));
      });
      const pAt = h => V(pos[h].x, 0.05, pos[h].z);
      burst(dust, place, t, { life: 0.5, per: 10, origin: pAt, speed: 2, grav: 7, size: 1, up: 0.6, floor: 0.03 });
      shock(rings, place, t, { life: 0.6, origin: pAt, r0: 0.3, r1: 1.6, hex: '#fff1d6', k: 0.8 });
      const dark = t >= offAt;
      const sp0 = since(place, t);
      mic.userData.head.scale.setScalar(1 + 0.4 * Math.exp(-sp0 / 0.1));      // the mic head glints on every count
      spot.visible = !dark;
      // the camera: close on the microphone, back along the stretching line, then back to the microphone alone
      const placed = passed(place, t), far = placed > 0 ? pos[placed - 1].x : M.x;
      const home = smooth(lastKick, end - 1, t);
      const cx = lerp((M.x + far) / 2, M.x + 0.8, home), wide = lerp(Math.max(5, (far - M.x) * 0.9 + 4), 4.5, home);
      const nudge = Math.exp(-sp0 / 0.15) * (1 - home);
      ctx.cam.want(V(cx + 0.8, lerp(2.4, 2.1, home) - nudge * 0.15, wide + 2.5 - nudge * 0.3), V(cx, 1.3, -0.4), 42, 2);
      if (info.k < 0.05) ctx.cam.cut();
      if (dark) { ctx.light.set(0, -40, 0); ctx.bg = new THREE.Color('#000000'); g.visible = t < offAt + 0.9; }
      else { ctx.light.set(M.x + 0.6, 7, 1.5); ctx.bg = new THREE.Color('#08080b'); g.visible = true; }
    },
  };
}

// ---------------------------------------------------------------- bed: the pendulum behind the singing
function pendulum(ctx) {
  // motion: escapement (a great swing that quickens through the build and, on the chorus, stops dead in every pause between words)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, 9.5, -16);
  const L = 13;
  const arm = new THREE.Group(); g.add(arm);
  const rod = looks.mesh(geo.box(0.12, L, 0.12), looks.at(1)); rod.position.y = -L / 2; arm.add(rod);         // rigid rod
  const bob = looks.mesh(geo.sphere(1.3, 32), looks.at(2)); bob.position.y = -L; arm.add(bob);                 // soft weight
  const pivot = looks.mesh(geo.cyl(0.3, 0.3, 0.4, 16), looks.at(1)); pivot.rotation.x = Math.PI / 2; g.add(pivot);
  // the tick marks it swings over: a row of blocks along the bottom of its arc
  const NT = 13, ticks = [];
  for (let i = 0; i < NT; i++) {
    const a = lerp(-0.7, 0.7, i / (NT - 1));
    const m = looks.mesh(BLOCK(), looks.at(5)); m.position.set(Math.sin(a) * (L + 2), -Math.cos(a) * (L + 2), -0.5); m.rotation.z = a; g.add(m); ticks.push({ m, a });
  }
  const sparks = inst(geo.box(0.07, 0.07, 0.07), looks.basic('#fff1d6'), 2 * 12); g.add(sparks);
  // the pauses between sung words (more than 0.3 s), where the chorus pendulum waits
  const W = song.words, gaps = [];
  for (let i = 0; i + 1 < W.length; i++) if (W[i + 1].t - W[i].end > 0.3) gaps.push([W[i].end, W[i + 1].t]);
  const gapStarts = gaps.map(x => x[0]);
  const modes = lyricModes(ctx);
  const angleAt = (t, w) => {
    const speed = 1 + w.pre * w.preU * 1.2;
    const amp = 0.18 * w.verse + (0.25 + 0.2 * w.preU) * w.pre + 0.62 * w.hook;
    return amp * Math.sin(beat.beat(t) * Math.PI * 0.5 * speed);      // one side per 2 beats
  };
  return {
    group: g,
    update(t) {
      const w = modes(t), mode = ctx.lyricState?.mode;
      const live = (1 - stepAside(ctx, t)) * (1 - 0.85 * ctx.quiet) * (mode === 'turn' ? 0 : 1);
      g.visible = live > 0.01;
      if (!g.visible) return;
      // "say it then wait": in the chorus, time stops for the pendulum in every gap between words
      const gi = lastIndex(gapStarts, t), inGap = gi >= 0 && t < gaps[gi][1];
      const te = w.hook > 0.5 && inGap ? gaps[gi][0] : t;
      const held = te !== t ? t - te : 0;
      const ang = angleAt(te, w) + (held > 0 ? spring(held, 30, 9) * 0.03 : 0);   // it jolts to the stop
      arm.rotation.z = ang;
      bob.scale.set(1 + 0.1 * Math.abs(Math.cos(beat.beat(te) * Math.PI * 0.5)), 1 - 0.08 * Math.abs(Math.cos(beat.beat(te) * Math.PI * 0.5)), 1);
      // the tick it is passing over lights up
      ticks.forEach(k => {
        const near = Math.exp(-((k.a - ang) ** 2) / 0.004);
        k.m.scale.set(1, 1 + near * 0.6, 1);
        looks.setShader(k.m, near > 0.5 ? looks.at(0) : looks.at(5));
      });
      const stops = w.hook > 0.5 ? gapStarts : [];
      burst(sparks, stops, t, { life: 0.5, per: 12, origin: () => V(Math.sin(ang) * L, -Math.cos(ang) * L, 0.8), speed: 3, grav: 5, size: live, plane: 'xy' });
      g.scale.setScalar(Math.max(0.001, live * (0.6 + 0.4 * Math.max(w.verse, w.pre, w.hook))));
    },
  };
}

export default {
  stretches: ['nods', 'deadClock', 'breath', 'count'],
  turn: 'radio',
  bed: 'pendulum',
  scenes: { nods, deadClock, breath, radio, count, pendulum },
  motif: ctx => { const m = microphone(ctx.looks, ctx.looks.at(1), ctx.looks.signature); const g = new THREE.Group(); m.scale.setScalar(0.52); m.position.y = -0.75; g.add(m); return g; },
};

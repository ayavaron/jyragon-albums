// 5. Guest List: the club door against the folk escape; the claw under each glove; Lark's world in the Turn.
// Stretches: 0 intro (the list under the doorman's finger) · 1 the velvet rope on the 2-step · 2 the morning train and the string
//            · 3 rows of gloves, claws in their shadows · 4 the birthday table (ten places, two came) · 5 the merge: rope and track climb together
//            · 6 one dances, one stands at the door · 7 the bottles and the back door closing · 8 dawn, blue hills, a fife · 9 outro: the door on the latch.
// Turn: Lark's world (balloons, a chocolate sine wave, a bell, the blue hills) while he only holds the coat.
// Bed: the door line behind the singing (the list scrolls under the verse, the rope tightens in the build, everything snaps on the 2-step in the chorus).
// Two motion grammars: the garage (2-step) scenes move in syncopated snaps and swings; the folk (12/8 reel) scenes roll, float and lilt.
import * as THREE from 'three';
import { geo, inst, chair, door } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// how far a scene has left during the hand-off: fast, so the returning lyrics get the centre at once
const gone = o => easeOut(clamp(o * 2.5));
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => lastIndex(times, t) + 1;
// drop the fast notes of a roll: keep a hit only if the one before it is at least `gap` earlier
const spaced = (times, gap = 0.2) => times.filter((x, i) => i === 0 || x - times[i - 1] > gap);
// 1 on a hit of the given list, decaying
const envOf = (times, t, decay) => { const i = lastIndex(times, t); return i < 0 ? 0 : Math.exp(-(t - times[i]) / decay); };
// a damped swing kicked by each hit, alternate hits pushing the other way (pure: sums the last few responses)
function swing(times, t, period, tau, n = 6) {
  const i = lastIndex(times, t), w = Math.PI * 2 / period;
  let s = 0;
  for (let j = i; j >= 0 && j > i - n; j--) { const d = t - times[j]; s += Math.sin(w * d) * Math.exp(-d / tau) * (j % 2 ? 1 : -1); }
  return s;
}
// points of a hanging cord from a to b, sagging by `sag`
function cord(a, b, sag, n = 24) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const k = i / n; pts.push(new THREE.Vector3().lerpVectors(a, b, k).add(V(0, -sag * 4 * k * (1 - k), 0))); }
  return pts;
}
// draw only the first fraction f of a mesh's geometry, and of its outline hull too
function drawFrac(m, f) {
  for (const o of [m, ...m.children.filter(c => c.userData.hull)]) {
    const gm = o.geometry, n = gm.index ? gm.index.count : gm.attributes.position.count;
    gm.setDrawRange(0, Math.floor(n * clamp(f) / 3) * 3);
  }
}
const tubeOf = (pts, r, segs = 64, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, rs, false);

// ---------- juice: springs, wind-ups, bursts, shockwaves, shake (all pure in t) ----------
// a damped spring struck at d = 0: overshoots and settles
const spring = (d, w = 20, k = 7) => (d >= 0 && d < 6) ? Math.exp(-k * d) * Math.sin(w * d) : 0;
// seconds since the last of `times` (99 before the first)
const since = (times, t) => { const i = lastIndex(times, t); return i < 0 ? 99 : t - times[i]; };
// the wind-up: 0..1 rising over `lead` seconds before the next hit
const windUp = (times, t, lead) => { const i = lastIndex(times, t) + 1; if (i >= times.length) return 0; const d = times[i] - t; return d < lead ? easeIn(1 - d / lead) : 0; };
// bar-line times inside [t0, t1)
const barTimes = (beat, t0, t1) => { const o = []; for (let b = Math.ceil(beat.bar(t0) - 1e-3); beat.barTime(b) < t1; b++) o.push(beat.barTime(b)); return o; };
// a small screen shake
const shakeV = (t, a) => V((hash(Math.floor(t * 50)) - 0.5) * a, (hash(Math.floor(t * 50) + 3.3) - 0.5) * a, 0);
// sparks / shards flung from each of the last `keep` hits: m.burst(t, times, (j, out) => origin, opts)
function burst(geometry, material, per = 8, keep = 3) {
  const m = inst(geometry, material, per * keep), O = V();
  m.burst = (t, times, origin, o = {}) => {
    const life = o.life ?? 0.5, speed = o.speed ?? 3, grav = o.grav ?? 5, size = o.size ?? 1, up = o.up ?? 0.7, flat = o.flat ?? false;
    const i0 = lastIndex(times, t);
    for (let b = 0; b < keep; b++) {
      const j = i0 - b, age = j >= 0 ? t - times[j] : 99;
      for (let p = 0; p < per; p++) {
        const n = b * per + p;
        if (age >= life) { m.hide(n); continue; }
        origin(j, O);
        const a = hash(j * 13.1 + p * 3.7) * Math.PI * 2, e = flat ? 0.12 : up * (0.3 + hash(j * 7.3 + p * 1.9)), v = speed * (0.5 + hash(j * 2.9 + p * 5.1));
        const f = age / life;
        m.put(n, O.x + Math.cos(a) * v * age, O.y + e * v * age - grav * age * age, O.z + Math.sin(a) * v * age, a, age * 8, p, Math.max(0.001, size * (1 - f * f)));
      }
    }
    m.done();
  };
  return m;
}
// flat shockwave rings growing from each of the last `keep` hits: m.shock(t, times, origin, {life, r, rx})
function shock(material, keep = 3) {
  const m = inst(geo.ring(0.84, 1, 64), material, keep), O = V();
  m.shock = (t, times, origin, o = {}) => {
    const life = o.life ?? 0.6, r = o.r ?? 3;
    const i0 = lastIndex(times, t);
    for (let b = 0; b < keep; b++) {
      const j = i0 - b, age = j >= 0 ? t - times[j] : 99;
      if (age >= life) { m.hide(b); continue; }
      origin(j, O);
      const s = Math.max(0.001, (0.15 + 0.85 * easeOut(age / life)) * r);
      m.put(b, O.x, O.y, O.z, o.rx ?? -Math.PI / 2, 0, 0, s, s, s);
    }
    m.done();
  };
  return m;
}
const glowMat = (looks, hex, op = 0.5) => looks.basic(hex, { transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });

// a ridge line for a range of hills
const ridgeFn = (seed, amp, f, off) => x => off + amp * (0.55 * Math.sin(x * f + seed) + 0.3 * Math.sin(x * f * 2.3 + seed * 2.1) + 0.15 * Math.sin(x * f * 5.1 + seed * 0.7));
// the same ridge, smoothed (a rail line can ride it)
const railOf = ridge => x => { let s = 0; for (let j = -4; j <= 4; j++) s += ridge(x + j * 0.6); return s / 9; };
// a flat hill silhouette under a ridge function, in the xy plane
function hillGeo(w, base, ridge, n = 120) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, base);
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n; s.lineTo(x, ridge(x)); }
  s.lineTo(w / 2, base);
  return new THREE.ShapeGeometry(s);
}
// layered blue hills, far ones paler (morning haze). Returns {group, layers:[{mesh, ridge, z}]}
function blueHills(looks, specs) {
  const g = new THREE.Group(), layers = [];
  for (const sp of specs) {
    const ridge = ridgeFn(sp.seed, sp.amp, sp.f, sp.off);
    const m = new THREE.Mesh(hillGeo(sp.w || 90, sp.base ?? -6, ridge), looks.basic(sp.color));
    m.position.z = sp.z; g.add(m); layers.push({ mesh: m, ridge, z: sp.z });
  }
  return { group: g, layers };
}
const HILLS = [
  { z: -42, seed: 1.3, amp: 3.2, f: 0.09, off: 3.2, color: '#5b78b4' },
  { z: -30, seed: 4.1, amp: 2.6, f: 0.13, off: 1.6, color: '#3e5a96' },
  { z: -20, seed: 2.7, amp: 2.0, f: 0.17, off: 0.4, color: '#2b4278' },
  { z: -12, seed: 0.4, amp: 1.4, f: 0.22, off: -0.6, color: '#1c2d58' },
];

// a person of simple parts; `mk(geometry)` makes each mesh. Arms hang from shoulder pivots.
function person(mk) {
  const g = new THREE.Group();
  const body = mk(geo.capsule(0.24, 0.62)); body.position.y = 1.0; g.add(body);
  const head = mk(geo.sphere(0.2, 24)); head.position.y = 1.72; g.add(head);
  const arms = [-1, 1].map(s => {
    const p = new THREE.Group(); p.position.set(s * 0.3, 1.38, 0); g.add(p);
    const a = mk(geo.capsule(0.07, 0.5)); a.position.y = -0.3; p.add(a);
    return p;
  });
  const legs = [-1, 1].map(s => { const l = mk(geo.capsule(0.09, 0.55)); l.position.set(s * 0.12, 0.36, 0); g.add(l); return l; });
  return { group: g, body, head, arms, legs };
}

// the doorman's clipboard: board, clip, `rows` names each with the thing it wants
const THINGS = [() => geo.ico(0.15, 0), () => geo.cyl(0.14, 0.14, 0.05, 24), () => geo.torus(0.11, 0.04, 32, 8), () => geo.cone(0.12, 0.28, 16), () => geo.sphere(0.13, 16), () => geo.rbox(0.2, 0.2, 0.2, 0.04)];
function clipboard(looks, rows = 12) {
  const g = new THREE.Group();
  const board = looks.mesh(geo.rbox(4.2, 0.12, 5.6, 0.05), looks.at(4)); g.add(board);
  const paper = new THREE.Mesh(geo.box(3.8, 0.02, 5.0), looks.basic('#cfc6b4')); paper.position.set(0, 0.07, 0.2); g.add(paper);
  const clip = looks.mesh(geo.rbox(1.6, 0.26, 0.6, 0.08), looks.at(5)); clip.position.set(0, 0.16, -2.6); g.add(clip);
  const R = rng(55), list = [];
  for (let i = 0; i < rows; i++) {
    const z = -1.85 + i * (4.1 / (rows - 1)), w = 0.9 + R() * 1.1;
    const ink = new THREE.Mesh(geo.box(1, 0.02, 0.1), looks.basic('#3a3340')); ink.scale.x = w; ink.position.set(-1.55 + w / 2, 0.09, z); g.add(ink);
    const lit = looks.mesh(geo.box(1, 0.05, 0.13), looks.at(0)); lit.scale.x = w; lit.position.set(-1.55 + w / 2, 0.1, z); lit.visible = false; g.add(lit);
    const dots = new THREE.Mesh(geo.box(0.5, 0.015, 0.03), looks.basic('#8a8070')); dots.position.set(0.75, 0.085, z); g.add(dots);
    const th = looks.mesh(THINGS[i % THINGS.length](), looks.at(i % 2 ? 6 : 5)); th.position.set(1.4, 0.24, z); g.add(th);
    list.push({ z, ink, lit, th, w });
  }
  return { group: g, rows: list, clip };
}

// ---------------------------------------------------------------- 0. intro: the doorman's finger runs down the list
function list(ctx, span) {
  // motion: tap-and-skip (the finger winds back, jabs and skips row to row with an overshoot, one row per hat)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const cb = clipboard(looks, 12); g.add(cb.group);
  const glow = new THREE.Mesh(geo.box(3.7, 0.01, 0.3), looks.basic('#ffd98a', { transparent: true, opacity: 0.4, depthWrite: false }));
  glow.position.y = 0.09; cb.group.add(glow);
  // the gloved hand: palm, curled fingers, the index pointing along the names (+x)
  const hand = new THREE.Group(); cb.group.add(hand);
  const palm = looks.mesh(geo.rbox(0.62, 0.22, 0.52, 0.1), looks.at(1)); palm.position.set(-0.55, 0.22, 0.12); hand.add(palm);
  const idx = looks.mesh(geo.capsule(0.075, 0.5), looks.at(1)); idx.rotation.z = Math.PI / 2; idx.position.set(-0.05, 0.16, 0); hand.add(idx);
  for (let k = 0; k < 3; k++) { const c = looks.mesh(geo.sphere(0.1, 12), looks.at(1)); c.position.set(-0.26, 0.17, 0.12 + k * 0.13); hand.add(c); }
  const cuff = looks.mesh(geo.cyl(0.22, 0.24, 0.35, 20), looks.at(0)); cuff.rotation.z = Math.PI / 2; cuff.position.set(-1.0, 0.22, 0.12); hand.add(cuff);
  const arm = new THREE.Mesh(geo.box(3, 0.36, 0.42), looks.basic('#0b0a0e')); arm.position.set(-2.6, 0.24, 0.12); hand.add(arm);
  // gem chips thrown off each "thing" as the finger reaches it; a ring under the fingertip on every kick
  const chips = burst(geo.ico(0.05, 0), looks.mat(looks.at(5)), 7, 3); cb.group.add(chips);
  const rings = shock(glowMat(looks, '#ffd98a', 0.45), 3); cb.group.add(rings);
  const hats = hits(beat, 'hat', span.t0, span.t1), kicks = hits(beat, 'kick', span.t0, span.t1);
  const bars = barTimes(beat, span.t0, span.t1);
  const N = cb.rows.length;
  const tiltOf = b => (Math.floor(Math.max(0, b) / 4) % 2 ? 0.14 : -0.12);   // the board turns the other way every 4 bars
  return {
    group: g,
    update(t, info) {
      const h = passed(hats, t), row = h % N, pass = Math.floor(h / N);
      const prev = h > 0 ? hats[h - 1] : span.t0, dt = t - prev;
      const skip = backOut(clamp(dt / 0.13), 3.2);                       // overshoots the row and settles back
      const fromZ = cb.rows[(row + N - 1) % N].z, toZ = cb.rows[row].z;
      const z = row === 0 ? toZ : lerp(fromZ, toZ, skip);
      const enter = easeOut(clamp((t - span.t0 - 0.3) / 1.2));
      const wind = windUp(hats, t, 0.1);
      hand.position.set(-1.6 - (1 - enter) * 3 - wind * 0.22 + Math.max(0, spring(dt, 34, 11)) * 0.12, -0.05 * Math.exp(-dt / 0.06) + wind * 0.05, z);
      hand.rotation.z = wind * 0.12 - Math.exp(-dt / 0.07) * 0.1;
      glow.position.z = z;
      glow.scale.set(1, 1, 0.6 + 0.6 * (1 - clamp(dt / 0.14)));
      cb.rows.forEach((r, i) => {
        const on = h > 0 && i <= row;
        r.lit.visible = pass % 2 === 0 ? on : !on;
        r.ink.visible = !r.lit.visible;
        const cur = i === row && h > 0;
        const sp = cur ? spring(dt, 26, 8) : 0;
        r.lit.scale.set(r.w * (1 + 0.08 * sp), 1 + (cur ? 3 * Math.exp(-dt / 0.08) : 0), 1 - 0.3 * sp);
        const pop = cur ? Math.exp(-dt / 0.18) : 0;
        r.th.scale.set(1 + pop * 0.9 - sp * 0.3, 1 + pop * 0.9 + sp * 0.4, 1 + pop * 0.9 - sp * 0.3);
        r.th.position.y = 0.24 + pop * 0.35;
        r.th.rotation.set(0.4, t * 0.8 + i + pop * 4, 0);
      });
      chips.burst(t, hats, (j, O) => O.set(1.4, 0.3, cb.rows[(j + 1) % N].z), { life: 0.45, speed: 1.4, grav: 3, size: 1 });
      rings.shock(t, kicks, (j, O) => O.set(-1.75, 0.1, cb.rows[passed(hats, kicks[j]) % N].z), { life: 0.35, r: 0.6 });
      // the board takes each kick: dips, overshoots back
      const kd = since(kicks, t);
      cb.group.position.y = -0.06 * Math.exp(-kd / 0.05) + 0.04 * spring(kd, 22, 9);
      const bi = passed(bars, t) - 1, bd = bi >= 0 ? t - bars[bi] : 99;
      cb.group.rotation.y = lerp(tiltOf(bi - 1), tiltOf(bi), backOut(clamp(bd / 0.45), 2));
      // the last bar: the clip snaps
      const lastBar = bars.length ? bars[bars.length - 1] : span.t1;
      const ld = t - lastBar;
      cb.clip.scale.set(1, 1 + (ld > 0 ? 0.8 * spring(ld, 30, 6) : 0), 1);
      const grow = backOut(clamp(info.k / 0.6), 1.6) * (1 - gone(info.out));
      g.scale.setScalar(Math.max(0.001, grow));
      const k = info.u, bp = envOf(bars, t, 0.22);
      const tgt = V(-0.1, 0, lerp(0.1, z * 0.3, k));
      const pos = V(lerp(0.9, 0.3, k), lerp(7.2, 6.0, k), lerp(5.2, 4.4, k)).lerp(tgt, bp * 0.07);
      ctx.cam.want(pos, tgt, 46, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-1.2 + bp, 4.5 + bp * 2, 2.5 + envOf(kicks, t, 0.12));
      ctx.bg = new THREE.Color('#120e14').lerp(new THREE.Color('#2a1a22'), bp * 0.5);
    },
  };
}

// ---------------------------------------------------------------- 1. the velvet rope swinging on the 2-step
function rope(ctx, span) {
  // motion: pendulum (ropes kicked side to side on the 2-step, a wave travelling down the queue)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(40, 0.1, 40), looks.basic('#0c0a0d')); floor.position.y = -0.05; g.add(floor);
  const carpet = looks.mesh(geo.box(2.2, 0.06, 26), looks.at(1)); carpet.position.set(0.3, 0.0, -9); g.add(carpet);
  const N = 7, gap = 2.3, X = -1.1, H = 1.05;
  const posts = [], ropes = [];
  const ropeG = tubeOf(cord(V(0, 0, 0), V(0, 0, -gap), 0.42, 24), 0.065, 48, 10);
  for (let i = 0; i < N; i++) {
    const p = new THREE.Group(); p.position.set(X, 0, 1.5 - i * gap); g.add(p);
    const base = looks.mesh(geo.cyl(0.24, 0.3, 0.08, 28), looks.at(5)); base.position.y = 0.04; p.add(base);
    const pole = looks.mesh(geo.cyl(0.06, 0.06, H, 16), looks.at(5)); pole.position.y = H / 2; p.add(pole);
    const ball = looks.mesh(geo.sphere(0.12, 20), looks.at(5)); ball.position.y = H + 0.06; p.add(ball);
    posts.push({ g: p, ball });
    if (i < N - 1) {
      const r = new THREE.Group(); r.position.set(X, H - 0.04, 1.5 - i * gap); g.add(r);
      r.add(looks.mesh(ropeG, looks.at(1)));
      ropes.push(r);
    }
  }
  // the door at the end of the queue, light behind it
  const d = door(looks, looks.at(4), 1.6, 2.8, 0.16, false); d.group.position.set(0.3, 0, -15); g.add(d.group);
  const lightIn = new THREE.Mesh(geo.box(1.44, 2.7, 0.05), looks.basic('#ffcf8a')); lightIn.position.set(0.3, 1.36, -15.1); g.add(lightIn);
  // dust kicked up at the post feet; brass glints off the balls on the snare
  const dust = burst(geo.sphere(0.06, 6), glowMat(looks, '#6a5560', 0.6), 6, 3); g.add(dust);
  const glints = burst(geo.ico(0.045, 0), looks.basic('#fff1c0'), 6, 2); g.add(glints);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const snares = spaced(hits(beat, 'snare', span.t0, span.t1));
  const bars = barTimes(beat, span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      const bi = Math.max(0, passed(bars, t) - 1), lastBar = bars.length && t >= bars[bars.length - 1];
      const amp = 0.4 + 0.08 * (bi % 4) + (lastBar ? 0.25 : 0);            // swings grow through each 4 bars
      const nk = lastIndex(kicks, t) + 1, sideNext = nk % 2 ? -1 : 1;
      const wind = windUp(kicks, t, 0.09);
      ropes.forEach((r, i) => {
        const a = swing(kicks, t - i * 0.07, beat.spb * 2, 0.9) * amp - wind * 0.12 * sideNext;   // pulled back before the kick
        r.rotation.z = a;
        const s = Math.max(0.001, out * easeOut(clamp((info.k - 0.35 - i * 0.05) / 0.4)));
        r.scale.set(s, s * (1 + 0.35 * Math.abs(a)), s);                   // the rope sags deeper at the top of its swing
      });
      const sn = envOf(snares, t, 0.16), sd = since(snares, t);
      posts.forEach((p, i) => {
        const up = backOut(clamp((info.k - 0.3 - i * 0.05) / 0.45), 2);
        const hop = lastBar ? Math.max(0, Math.sin((t - bars[bars.length - 1]) * 9 - i * 0.6)) * 0.25 : 0;
        p.g.position.y = hop;
        p.g.scale.set(Math.max(0.001, out), Math.max(0.001, up * out), Math.max(0.001, out));
        p.ball.scale.setScalar(1 + sn * 0.5 + 0.25 * spring(sd - i * 0.03, 28, 8));
      });
      dust.burst(t, kicks, (j, O) => O.set(X, 0.05, 1.5 - (j % N) * gap), { life: 0.5, speed: 1.2, grav: 0.5, flat: true, size: 1.4 });
      glints.burst(t, snares, (j, O) => O.set(X, H + 0.1, 1.5 - ((j * 3) % N) * gap), { life: 0.3, speed: 2.5, grav: 2, size: 1 });
      g.scale.setScalar(Math.max(0.001, out));
      const kick = envOf(kicks, t, 0.1);
      const sw = swing(kicks, t, beat.spb * 2, 0.9);
      const pos = V(1.9 + sw * 0.18, 1.25 - kick * 0.08, 3.6 - kick * 0.15).add(shakeV(t, 0.04 * sn));
      ctx.cam.want(pos, V(-0.6 + sw * 0.1, 0.75, -6), 44, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(1.5 + sw, 3.2 + sn * 1.5, 2.2);
      lightIn.scale.set(1, 1 + kick * 0.05, 1);
      ctx.bg = new THREE.Color('#130b10').lerp(new THREE.Color('#2b1220'), sn * 0.5);
    },
  };
}

// ---------------------------------------------------------------- 2. the morning train over blue hills, a string tied over a gap
function train(ctx, span) {
  // motion: rolling reel (wheels turn, hills scroll past in layers, the carriages rock on the dotted 12/8)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const hills = blueHills(looks, HILLS); g.add(hills.group);
  const sun = new THREE.Mesh(geo.sphere(3.2, 32), looks.basic('#f3dcb0')); sun.position.set(6, 2.5, -48); g.add(sun);
  // the near hills: two, with a gap between them
  const nearRidge = x => -2.6 + 2.6 * Math.exp(-((x + 4.2) ** 2) / 6) + 2.3 * Math.exp(-((x - 4.0) ** 2) / 5) + 0.2 * Math.sin(x * 1.3);
  const near = new THREE.Mesh(hillGeo(40, -8, nearRidge, 160), looks.basic('#121c3a')); near.position.z = -4; g.add(near);
  // the train runs along the third range
  const lay0 = hills.layers[2];
  const rail = railOf(lay0.ridge);
  const lay = { z: lay0.z, ridge: x => rail(x) + 0.15 };
  const cars = [], wheels = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Group(); g.add(c);
    const body = looks.mesh(geo.rbox(i === 0 ? 1.0 : 1.15, 0.5, 0.5, 0.1), looks.at(i === 0 ? 4 : 0)); body.position.y = 0.3; c.add(body);
    if (i === 0) { const ch = looks.mesh(geo.cyl(0.08, 0.1, 0.35, 12), looks.at(4)); ch.position.set(0.3, 0.7, 0); c.add(ch); }
    const win = new THREE.Mesh(geo.box(0.8, 0.14, 0.52), looks.basic('#ffe7b0')); win.position.y = 0.38; if (i > 0) c.add(win);
    for (const x of [-0.32, 0.32]) {
      const w = new THREE.Group(); w.position.set(x, 0.06, 0.27); c.add(w);
      const tyre = looks.mesh(geo.torus(0.1, 0.03, 16, 6), looks.at(4)); w.add(tyre);
      const spoke = looks.mesh(geo.box(0.18, 0.025, 0.02), looks.at(4)); w.add(spoke);
      wheels.push(w);
    }
    cars.push({ c, body });
  }
  // smoke: one puff from the chimney on each hat, where the engine was then
  const NP = 8;
  const puffs = inst(geo.sphere(0.25, 12), glowMat(looks, '#d6dcea', 0.55), NP); g.add(puffs);
  // the string over the gap, stake to stake
  const A = V(-4.2, nearRidge(-4.2) + 0.5, -3.9), B = V(4.0, nearRidge(4.0) + 0.5, -3.9);
  const stakes = [A, B].map(p => { const s = looks.mesh(geo.cyl(0.05, 0.05, 0.7, 10), looks.at(4)); s.position.set(p.x, p.y - 0.25, p.z); g.add(s); return s; });
  const strG = tubeOf(cord(A, B, 0.9, 40), 0.03, 160, 6);
  const str = looks.mesh(strG, looks.at(3)); g.add(str);
  const knot = looks.mesh(geo.torus(0.1, 0.045, 24, 8), looks.at(3)); knot.position.copy(B); g.add(knot);
  const hats = hits(beat, 'hat', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const headAt = tt => lerp(-20, 16, clamp((tt - span.t0) / (span.t1 - span.t0)));
  const tieT = span.t0 + 0.76 * (span.t1 - span.t0);
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out), k = info.u;
      // 12/8: cars rock on the dotted beat, each a little after the one ahead (follow-through)
      const b = beat.beat(t) * 1.5;
      const head = headAt(t);
      cars.forEach(({ c, body }, i) => {
        const x = head - i * 0.9;
        const y = lay.ridge(x), slope = (lay.ridge(x + 0.1) - lay.ridge(x - 0.1)) / 0.2;
        const rock = Math.sin(Math.PI * b - i * 0.7);
        c.position.set(x, y + 0.06 * Math.abs(rock), lay.z + 0.3);
        c.rotation.z = Math.atan(slope) + rock * 0.05;
        body.scale.set(1, 1 - 0.06 * Math.abs(rock), 1);
        c.scale.setScalar(Math.max(0.001, out * 0.72));
      });
      wheels.forEach(w => { w.rotation.z = -head / 0.1; });
      // the hills scroll past at their own speeds: the far ones barely move
      hills.layers.forEach((L, i) => { if (i !== 2) L.mesh.position.x = -(head + 20) * [0.06, 0.12, 0, 0.45][i]; });
      near.position.x = -(head + 20) * 0.08;
      const hi = lastIndex(hats, t);
      for (let p = 0; p < NP; p++) {
        const j = hi - p, age = j >= 0 ? t - hats[j] : 99;
        if (age > 2.4) { puffs.hide(p); continue; }
        const hx = headAt(hats[j]);
        puffs.put(p, hx + 0.2 - age * 0.9, lay.ridge(hx) + 0.65 + age * 1.1 + Math.sin(age * 5) * 0.08, lay.z + 0.3, 0, 0, 0, Math.max(0.001, backOut(clamp(age / 0.25), 2.5) * (0.5 + age * 0.9) * (1 - age / 2.4) * out));
      }
      puffs.done();
      // the string is paid out across the gap, then knotted with a twang that rings on
      drawFrac(str, smooth(0.1, 0.7, k));
      const tie = clamp((t - tieT) / 0.12);
      knot.scale.setScalar(Math.max(0.001, backOut(tie, 3) * out));
      knot.rotation.set(t, 0.5, 0);
      const twang = 0.12 * spring(t - tieT, 30, 3) + 0.05 * spring(since(snares, t), 34, 6);
      str.scale.set(1, 1 + twang, 1);
      str.position.y = -twang * 0.5;
      stakes.forEach(s => s.scale.setScalar(Math.max(0.001, out)));
      sun.scale.setScalar(1 + 0.06 * envOf(snares, t, 0.3));
      g.position.y = -(1 - easeOut(info.in)) * 3 - gone(info.out) * 6;
      ctx.cam.want(V(head * 0.12, 1.0 + 0.06 * Math.sin(Math.PI * b / 3), 9), V(head * 0.18, 0.2, -10), 44, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(head, 5, 4);
      ctx.bg = new THREE.Color('#8aa2cf').lerp(new THREE.Color('#e9cfa6'), 0.25 * k).multiplyScalar(0.55);
    },
  };
}

// ---------------------------------------------------------------- 3. rows of gloves; on the snare their shadows have claws
function gloves(ctx, span) {
  // motion: spring jiggle (every glove a damped spring, struck on the kick in a wave along the row)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const wallM = new THREE.MeshBasicMaterial({ color: '#2a2230' });
  const wall = new THREE.Mesh(geo.box(40, 14, 0.2), wallM); wall.position.set(0, 3, -3.2); g.add(wall);
  const ROWS = 3, COLS = 7, NG = ROWS * COLS;
  const gl = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const R = hash(r * 31 + c * 7);
    gl.push({ r, c, x: (c - (COLS - 1) / 2) * 1.2 + (r % 2) * 0.6, y: 0.7 + r * 0.6 + R * 0.2, z: -r * 0.8, tilt: (R - 0.5) * 0.5 });
  }
  // glove parts in the glove's frame: palm, four fingers, thumb, cuff
  const M = (x, y, z, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), V(sx, sy, sz));
  const fingerM = [-0.17, -0.06, 0.06, 0.17].map((x, i) => M(x, 0.62 + (i === 1 || i === 2 ? 0.05 : 0), 0, -x * 0.3));
  const thumbM = M(0.3, 0.08, 0.02, -0.6), cuffM = M(0, -0.38, 0);
  const palmI = inst(geo.rbox(0.5, 0.5, 0.16, 0.07), looks.mat(looks.at(1)), NG);
  const fingI = inst(geo.capsule(0.065, 0.28), looks.mat(looks.at(1)), NG * 4);
  const thumbI = inst(geo.capsule(0.07, 0.2), looks.mat(looks.at(1)), NG);
  const cuffI = inst(geo.cyl(0.2, 0.22, 0.26, 20), looks.mat(looks.at(0)), NG);
  // the shadows on the wall: palm, fingers, and the claws that come out of them
  const sh = looks.basic('#050307');
  const sPalm = inst(geo.box(0.5, 0.5, 0.02), sh, NG), sFing = inst(geo.box(0.12, 0.42, 0.02), sh, NG * 5), sClaw = inst(geo.cone(0.06, 0.5, 8), sh, NG * 5);
  // the snare scratches: dark splinters off the wall
  const scratch = burst(geo.cone(0.03, 0.22, 4), sh, 10, 2);
  g.add(palmI, fingI, thumbI, cuffI, sPalm, sFing, sClaw, scratch);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const snares = spaced(hits(beat, 'snare', span.t0, span.t1), 0.25);
  const bars = barTimes(beat, span.t0, span.t1);
  const lastBar = bars.length ? bars[bars.length - 1] : span.t1;
  const G = new THREE.Matrix4(), T = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const tips = [[-0.17, 0.85], [-0.06, 0.9], [0.06, 0.9], [0.17, 0.85], [0.4, 0.3]];
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      // the claws snap out with an overshoot, hold a beat, then draw back in; held out through the last bar
      const sd = since(snares, t);
      let claw = sd < 0.7 ? clamp(sd / 0.04) * (1 + 0.35 * spring(sd, 32, 9)) * (1 - smooth(0.25, 0.7, sd)) : 0;
      if (t >= lastBar) claw = Math.max(claw, 0.85 + 0.1 * spring(t - lastBar, 20, 3));
      const reach = windUp(snares, t, 0.12);                               // the shadows stretch up before the snare
      const ki = passed(kicks, t), bi = Math.max(0, passed(bars, t) - 1);
      const handsUp = bi % 4 === 3 ? backOut(clamp((t - bars[bi]) / 0.3), 2) : 0;   // every 4th bar the back row reaches up
      gl.forEach((o, i) => {
        const kd = since(kicks, t) - o.c * 0.035 - o.r * 0.05;
        const sp = spring(kd, 24, 7);
        const pop = backOut(clamp((info.k - 0.3 - (o.r * COLS + o.c) * 0.012) / 0.35), 2) * out;
        const s = Math.max(0.001, pop);
        const sway = Math.sin(t * 2.2 + o.c * 0.8 + o.r) * 0.08 + ((ki + o.c + o.r) % 2 ? 1 : -1) * sp * 0.12;
        e.set(0, 0, o.tilt + sway); q.setFromEuler(e);
        const lift = (o.r === ROWS - 1 ? handsUp * 0.45 : 0) + Math.max(0, sp) * 0.1;
        G.compose(V(o.x, o.y + lift, o.z), q, V(s * (1 - 0.12 * sp), s * (1 + 0.2 * sp), s));
        cuffI.setMatrixAt(i, T.multiplyMatrices(G, cuffM));
        palmI.setMatrixAt(i, G);
        fingerM.forEach((fm, f) => fingI.setMatrixAt(i * 4 + f, T.multiplyMatrices(G, fm)));
        thumbI.setMatrixAt(i, T.multiplyMatrices(G, thumbM));
        // the shadow: thrown up and enlarged on the wall by a low light in front
        const ss = s * 1.3, sx = o.x * 1.3, sy = o.y * 1.9 + 1.0 + lift * 1.6;
        G.compose(V(sx, sy, -3.08), q, V(ss, ss * (1 + 0.15 * reach), 1));
        sPalm.setMatrixAt(i, G);
        tips.forEach(([fx, fy], f) => {
          const len = f === 4 ? 0.7 : 1;
          sFing.setMatrixAt(i * 5 + f, T.multiplyMatrices(G, M(fx, fy - 0.2 * len, 0, f === 4 ? -0.9 : -fx * 0.3, 1, len, 1)));
          const c = claw * (0.85 + 0.3 * hash(i * 5 + f));
          const a = f === 4 ? -0.9 : -fx * 0.3;
          sClaw.setMatrixAt(i * 5 + f, T.multiplyMatrices(G, M(fx - Math.sin(a) * 0.05 + (f === 4 ? 0.12 : 0), fy + 0.05 + c * 0.22, 0, a - 0.25 * c, 1, Math.max(0.001, c), 1)));
        });
      });
      for (const m of [palmI, fingI, thumbI, cuffI, sPalm, sFing, sClaw]) m.instanceMatrix.needsUpdate = true;
      scratch.burst(t, snares, (j, O) => O.set(gl[(j * 5) % NG].x * 1.3, gl[(j * 5) % NG].y * 1.9 + 2.0, -3.0), { life: 0.4, speed: 2.2, grav: 4, size: 1 });
      const sn = envOf(snares, t, 0.14);
      const pos = V(0, 1.3, 8.2 - info.u * 0.8 - sn * 0.25).add(shakeV(t, 0.08 * sn));
      ctx.cam.want(pos, V(0, 2.7, -1.5), 50, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(Math.sin(t * 0.7) * 0.5, 0.2 + reach * 0.4, 5 + claw * 2);
      ctx.bg = new THREE.Color('#100c12');
      wallM.color.set('#2a2230').lerp(new THREE.Color('#4a3048'), claw * 0.6);
      g.scale.setScalar(Math.max(0.001, out));
    },
    dispose() { wallM.dispose(); },
  };
}

// ---------------------------------------------------------------- 4. a child's birthday table: ten places, two came
function party(ctx, span) {
  // motion: domino cascade (the ten places land one after another round the table, each bounce setting off the next)
  const { looks } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(7, 7, 0.1, 48), looks.basic('#151118')); floor.position.y = -0.05; g.add(floor);
  const table = looks.mesh(geo.cyl(2.0, 2.0, 0.1, 64), looks.at(4)); table.position.y = 0.72; g.add(table);
  const leg = looks.mesh(geo.cyl(0.2, 0.35, 0.7, 20), looks.at(4)); leg.position.y = 0.35; g.add(leg);
  const cake = new THREE.Group(); cake.position.y = 0.77; g.add(cake);
  const t1 = looks.mesh(geo.cyl(0.5, 0.5, 0.32, 40), looks.at(0)); t1.position.y = 0.16; cake.add(t1);
  const t2 = looks.mesh(geo.cyl(0.32, 0.32, 0.24, 40), looks.at(0)); t2.position.y = 0.44; cake.add(t2);
  const candles = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2;
    const c = looks.mesh(geo.cyl(0.025, 0.025, 0.2, 8), looks.at(4)); c.position.set(Math.cos(a) * 0.2, 0.66, Math.sin(a) * 0.2); cake.add(c);
    const f = new THREE.Mesh(geo.sphere(0.04, 8), looks.basic('#ffd27a')); f.position.set(Math.cos(a) * 0.2, 0.8, Math.sin(a) * 0.2); cake.add(f);
    candles.push(f);
  }
  const places = [];
  const filled = new Set([2, 3]);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + 0.3;
    const p = new THREE.Group(); g.add(p);
    const plate = new THREE.Mesh(geo.cyl(0.24, 0.2, 0.03, 24), looks.basic('#d8d0c0')); plate.position.set(Math.cos(a) * 1.55, 0.78, Math.sin(a) * 1.55); p.add(plate);
    const ch = filled.has(i) ? chair(looks, looks.at(1)) : chair({ mesh: gm => new THREE.Mesh(gm, looks.basic('#2a2430')) }); ch.scale.setScalar(0.85); ch.position.set(Math.cos(a) * 2.45, 0, Math.sin(a) * 2.45);
    ch.rotation.y = -a - Math.PI / 2; p.add(ch);
    let hat = null;
    if (filled.has(i)) {
      const kid = person(gm => looks.mesh(gm, looks.at(0)));
      kid.group.scale.setScalar(0.62); kid.group.position.set(Math.cos(a) * 2.4, 0.15, Math.sin(a) * 2.4); kid.group.rotation.y = -a - Math.PI / 2;
      kid.arms.forEach(ar => { ar.rotation.x = -1.1; });
      hat = looks.mesh(geo.cone(0.2, 0.5, 16), looks.at(6)); hat.position.y = 2.1; kid.group.add(hat);
      p.add(kid.group);
    }
    places.push({ p, a, plate, hat });
  }
  // the dust ring each place sets down
  const dust = shock(glowMat(looks, '#8a7a70', 0.35), 4); g.add(dust);
  const land = places.map((_, i) => span.t0 + 0.55 + i * 0.16);
  const allIn = land[land.length - 1] + 0.3;
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out), q = ctx.quiet;
      places.forEach((o, i) => {
        const d = t - land[i];
        // falls in, bounces twice, squashes on each landing
        let y;
        if (d < 0) y = Math.max(0, -d) * 9;
        else y = Math.abs(Math.sin(d * 10)) * 0.4 * Math.exp(-d * 6);
        o.p.position.y = Math.min(4, y);
        const sq = d >= 0 ? Math.exp(-d / 0.07) : 0;
        const s = Math.max(0.001, out * (1 - 0.5 * q));
        o.p.scale.set(s * (1 + 0.15 * sq), s * (1 - 0.2 * sq), s * (1 + 0.15 * sq));
        if (o.hat) o.hat.rotation.z = 0.5 * spring(d - 0.05, 16, 4);   // the party hats wobble after
      });
      dust.shock(t, land, (j, O) => O.set(Math.cos(places[j].a) * 2.4, 0.03, Math.sin(places[j].a) * 2.4), { life: 0.5, r: 0.9 });
      const flare = t > allIn ? Math.exp(-(t - allIn) / 0.4) : 0;               // when all ten are set, the candles flare once
      candles.forEach((f, i) => f.scale.set(1 + flare, 1 + 0.4 * Math.sin(t * 13 + i * 2) + flare * 2.5, 1 + flare));
      const cd = info.k - 0.2;
      cake.scale.set(Math.max(0.001, backOut(clamp(cd / 0.5), 2) * out), Math.max(0.001, (backOut(clamp(cd / 0.5), 2) - 0.15 * spring(cd - 0.5, 18, 6)) * out), Math.max(0.001, backOut(clamp(cd / 0.5), 2) * out));
      g.scale.setScalar(Math.max(0.001, out));
      const k = info.u;
      ctx.cam.want(V(lerp(4.6, 3.2, k), lerp(5.4, 3.8, k), lerp(5.8, 4.3, k)), V(0, 0.7, 0), lerp(44, 40, k), 1.2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(Math.sin(t * 9) * 0.05, 1.9 + flare, 0.3);                  // the candles light the table
      ctx.bg = new THREE.Color('#0f0c11');
    },
  };
}

// ---------------------------------------------------------------- 5. the merge: the rope and the train track wind round each other and climb
function merge(ctx, span) {
  // motion: double-helix screw climb (the two strands wind up a step per bar, the camera orbiting up with them)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const NP = 46, dA = 0.5, dY = 0.34, R = 3.0, H = 1.0;
  const helix = (i, off = 0, r = R) => V(Math.cos(i * dA + off) * r, i * dY, Math.sin(i * dA + off) * r);
  // club helix: brass posts, velvet rope between them (one rope shape, placed by matrix)
  const postI = inst(geo.cyl(0.06, 0.06, H, 12), looks.mat(looks.at(5)), NP);
  const ballI = inst(geo.sphere(0.12, 16), looks.mat(looks.at(5)), NP);
  const a0 = helix(0).add(V(0, H, 0)), a1 = helix(1).add(V(0, H, 0)), L = a0.distanceTo(a1);
  const ropeLocal = tubeOf(cord(V(0, 0, 0), V(L, 0, 0), 0.32, 16), 0.06, 24, 8);
  const ropeI = inst(ropeLocal, looks.mat(looks.at(1)), NP - 1);
  // escape helix: two rails and sleepers, half a turn round
  const NS = NP * 2;
  const railPts = (r) => Array.from({ length: NP * 4 + 1 }, (_, j) => helix(j / 4, Math.PI, r).add(V(0, 0.2, 0)));
  const rails = [R - 0.32, R + 0.32].map(r => { const m = looks.mesh(tubeOf(railPts(r), 0.045, NP * 12, 6), looks.at(4)); g.add(m); return m; });
  const sleeperI = inst(geo.box(0.95, 0.06, 0.2), looks.mat(looks.at(4)), NS);
  // the hills ring round, low and blue; we climb above them
  const ring = new THREE.Group(); g.add(ring);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(hillGeo(26, -10, ridgeFn(i * 1.7, 2.4, 0.25, 0)), looks.basic(['#2b4278', '#3e5a96', '#1c2d58'][i % 3]));
    const a = i / 9 * Math.PI * 2;
    m.position.set(Math.cos(a) * 30, 0, Math.sin(a) * 30); m.lookAt(0, 0, 0); ring.add(m);
  }
  // the list pages: lit name bars ride up the rope helix, one per post
  const nameI = inst(geo.box(0.7, 0.05, 0.12), looks.mat(looks.at(0)), NP);
  // the slam: a shockwave round the helix at the build height, and brass sparks off the top post
  const wave = shock(glowMat(looks, '#ffd0e0', 0.4), 3);
  const sparks = burst(geo.ico(0.06, 0), looks.basic('#ffe6a0'), 10, 3);
  g.add(postI, ballI, ropeI, sleeperI, nameI, wave, sparks);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const slams = spaced(kicks, beat.spb * 1.5);
  const bars = barTimes(beat, span.t0, span.t1);
  const up = V(0, 1, 0), X = V(), Y = V(), Z = V(), Mx = new THREE.Matrix4();
  const barT0 = beat.bar(span.t0);
  const topAt = tt => { const bars = beat.bar(tt) - barT0, f = bars - Math.floor(bars); return 2 + (Math.floor(bars) + backOut(clamp(f / 0.25), 2.2)) * 1.25; };
  const ang0 = (tt) => 0.6 + (tt - span.t0) * 0.32 + Math.pow(Math.max(0, tt - span.t0) / (span.t1 - span.t0), 2) * 2.5;   // the orbit speeds up
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      const top = topAt(t);
      const slam = envOf(slams, t, 0.22), kick = envOf(kicks, t, 0.12), sd = since(slams, t);
      const bi = Math.max(0, passed(bars, t) - 1), call = bi % 2 === 0;   // call (folk, the track) and answer (garage, the rope), bar by bar
      const grow = j => clamp((top - j * dY) / 1.2);
      for (let i = 0; i < NP; i++) {
        const p = helix(i), s = Math.max(0.001, easeOut(grow(i)) * out);
        const near = Math.exp(-Math.abs(p.y + H - top) / 1.2);
        const sq = 1 - 0.3 * slam * near + 0.15 * spring(sd, 22, 7) * near;
        postI.put(i, p.x, p.y + H / 2 * s * sq, p.z, 0, 0, 0, s, s * sq, s);
        ballI.put(i, p.x, p.y + H * s * sq, p.z, 0, 0, 0, s * (1 + (call ? 0.15 : 0.5) * kick));
        const n = helix(i, -0.35, R + 0.7);
        nameI.put(i, n.x, n.y + 0.4, n.z, 0, -i * dA - 0.35, 0, s * (i % 3 === Math.floor(t * 2) % 3 ? 1.3 : 1), s, s);
        if (i < NP - 1) {
          const b0 = helix(i).add(V(0, H, 0)), b1 = helix(i + 1).add(V(0, H, 0));
          X.subVectors(b1, b0).normalize(); Z.crossVectors(X, up).normalize(); Y.crossVectors(Z, X);
          const sr = Math.max(0.001, easeOut(grow(i + 1)) * out);
          Mx.makeBasis(X, Y, Z).scale(V(sr, sr * (1 + 0.6 * slam * near + 0.3 * Math.sin(t * 6 + i)), sr)).setPosition(b0.x, b0.y - 0.3 * slam * near * H, b0.z);
          ropeI.setMatrixAt(i, Mx);
        }
      }
      for (let j = 0; j < NS; j++) {
        const f = j / 2, p = helix(f, Math.PI).add(V(0, 0.16, 0)), s = Math.max(0.001, easeOut(clamp((top - f * dY + 0.6) / 1.2)) * out);
        const ripple = call ? Math.max(0, Math.sin((t - bars[bi]) * 10 - f * 0.6)) * 0.12 * Math.exp(-(t - bars[bi]) * 2) : 0;   // on the folk bars a ripple runs up the track
        sleeperI.put(j, p.x, p.y + ripple, p.z, 0, -(f * dA + Math.PI), 0, s);
      }
      for (const m of [postI, ballI, ropeI, sleeperI, nameI]) m.instanceMatrix.needsUpdate = true;
      const railK = clamp(top / (NP * dY));
      rails.forEach(m => { drawFrac(m, railK); m.scale.setScalar(Math.max(0.001, out)); });
      wave.shock(t, slams, (j, O) => O.set(0, topAt(slams[j]) + 0.3, 0), { life: 0.55, r: 6.5 });
      sparks.burst(t, slams, (j, O) => { const i = Math.max(0, Math.floor((topAt(slams[j]) - H) / dY)); const p = helix(Math.min(NP - 1, i)); O.set(p.x, p.y + H, p.z); }, { life: 0.5, speed: 4, grav: 6, size: 1.2 });
      ring.position.y = top * 0.35 - 1 - gone(info.out) * 20;
      // camera orbits outside the helix, climbing; it pulls back before each slam and is punched in on it
      const ang = ang0(t), cy = top - 0.4 - slam * 0.5;
      const wind = windUp(slams, t, 0.15);
      const rad = 10.5 + wind * 0.8 - slam * 1.2;
      ctx.cam.want(V(Math.cos(ang) * rad, cy + 2.2, Math.sin(ang) * rad).add(shakeV(t, 0.12 * slam)), V(0, cy - 0.6, 0), 52 + wind * 3, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(Math.cos(ang) * 6, cy + 3 + slam * 3, Math.sin(ang) * 6);
      const lastFlash = bars.length && t >= bars[bars.length - 1] ? Math.exp(-(t - bars[bars.length - 1]) / 0.5) : 0;
      ctx.bg = new THREE.Color('#140d1b').lerp(new THREE.Color('#1a2b55'), clamp(info.u) * 0.6).lerp(new THREE.Color('#5a3a7a'), Math.max(slam * 0.35, lastFlash * 0.7));
    },
  };
}

// ---------------------------------------------------------------- 6. "After this one!": one keeps dancing, one stands at the door
function stay(ctx, span) {
  // motion: elastic squash-and-stretch with afterimages (Lark) against a statue (him)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(30, 0.1, 14), looks.basic('#0d0a10')); floor.position.y = -0.05; g.add(floor);
  const pool = new THREE.Mesh(geo.cyl(1.4, 1.4, 0.02, 48), looks.basic('#5a3a6a')); pool.position.set(-2.4, 0.01, 0); g.add(pool);
  const lark = person(gm => looks.mesh(gm, looks.at(0)));
  lark.group.position.set(-2.4, 0, 0); g.add(lark.group);
  // Lark's afterimages: body and head, lagging
  const NG = 3, ghosts = [];
  for (let i = 0; i < NG; i++) {
    const gg = new THREE.Group(); g.add(gg);
    const m = glowMat(looks, ['#e07ab0', '#b05ab0', '#7a4ab0'][i], 0.35 - i * 0.08);
    const b = new THREE.Mesh(geo.capsule(0.24, 0.62), m); b.position.y = 1.0; gg.add(b);
    const h = new THREE.Mesh(geo.sphere(0.2, 16), m); h.position.y = 1.72; gg.add(h);
    ghosts.push(gg);
  }
  const dd = door(looks, looks.at(4), 1.3, 2.6, 0.14, false); dd.group.position.set(3.4, 0, -0.4); g.add(dd.group);
  const glow = new THREE.Mesh(geo.box(1.18, 2.52, 0.04), looks.basic('#f3e2c2')); glow.position.set(3.4, 1.27, -0.45); g.add(glow);
  const him = person(gm => new THREE.Mesh(gm, looks.basic('#07060a')));
  him.group.position.set(3.4, 0, -0.2); him.group.rotation.y = -0.5; g.add(him.group);
  const spill = new THREE.Mesh(geo.box(1.2, 0.01, 2.2), looks.basic('#f3e2c2', { transparent: true, opacity: 0.25, depthWrite: false })); spill.position.set(3.4, 0.01, 0.8); g.add(spill);
  const rings = shock(glowMat(looks, '#e090d0', 0.5), 3); g.add(rings);
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const bars = barTimes(beat, span.t0, span.t1);
  const lastBar = bars.length ? bars[bars.length - 1] : span.t1 + 9;
  // Lark's pose at any time (so the afterimages can sample the past)
  const pose = tt => {
    const kd = since(kicks, tt), n = passed(kicks, tt), side = n % 2 ? 1 : -1;
    const bi = Math.max(0, passed(bars, tt) - 1), dir = bi % 2 ? -1 : 1;
    const crouch = windUp(kicks, tt, 0.1);
    const jump = tt > lastBar ? Math.max(0, Math.sin(Math.min(Math.PI, (tt - lastBar) * 4))) * 0.9 : 0;
    return { y: Math.max(0, spring(kd, 16, 5)) * 0.35 + jump, ry: Math.sin(tt * 2.2) * 0.9 * dir + jump * 3, sx: 1 + 0.18 * Math.exp(-kd / 0.08) + 0.1 * crouch, sy: 1 - 0.22 * Math.exp(-kd / 0.08) - 0.12 * crouch + 0.12 * Math.max(0, spring(kd - 0.05, 16, 5)), lean: side * Math.exp(-kd / 0.2) * 0.3 };
  };
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      const P = pose(t), kk = envOf(kicks, t, 0.18);
      lark.group.position.y = P.y;
      lark.group.rotation.y = P.ry;
      lark.body.rotation.z = P.lean;
      lark.arms[0].rotation.z = -2.5 + Math.sin(t * 4.4) * 0.4 + P.lean;
      lark.arms[1].rotation.z = 2.5 + Math.sin(t * 4.4 + 1) * 0.4 + P.lean;
      lark.head.rotation.z = P.lean;
      const ls = Math.max(0.001, out * backOut(clamp((info.k - 0.3) / 0.4), 2));
      lark.group.scale.set(ls * P.sx, ls * P.sy, ls * P.sx);
      ghosts.forEach((gg, i) => {
        const Q = pose(t - (i + 1) * 0.06);
        gg.position.set(-2.4, Q.y, 0); gg.rotation.set(0, Q.ry, Q.lean);
        gg.scale.set(ls * Q.sx, ls * Q.sy, ls * Q.sx);
      });
      rings.shock(t, kicks, (j, O) => O.set(-2.4, 0.03, 0), { life: 0.45, r: 2.2 });
      // him: still. Once he looks back
      him.head.rotation.y = smooth(0.35, 0.55, info.u) * (1 - smooth(0.75, 0.95, info.u)) * 0.8;
      him.group.scale.setScalar(Math.max(0.001, out));
      glow.scale.set(1, 1, 1 + envOf(snares, t, 0.1));
      pool.scale.set(1 + kk * 0.25, 1, 1 + kk * 0.25);
      g.scale.setScalar(Math.max(0.001, out));
      const k = info.u;
      const pos = V(lerp(0.4, 1.4, k), 1.8 - kk * 0.05, lerp(7.5, 6.2, k));   // drifting toward the door
      ctx.cam.want(pos, V(lerp(0.3, 1.4, k), 1.1, 0), 42, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-2.4 + Math.sin(t * 3) * 0.6, 3.5 + kk, 2.5);
      ctx.bg = new THREE.Color('#110c16').lerp(new THREE.Color('#2a1630'), kk * 0.4);
    },
  };
}

// ---------------------------------------------------------------- 7. the bottles and the back door; the crack of club light narrows as the music muffles
const bottleGeo = () => new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.18, 0.05], [0.18, 0.62], [0.12, 0.74], [0.06, 0.82], [0.06, 1.05], [0.07, 1.08], [0, 1.08]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
function backdoor(ctx, span) {
  // motion: notched closing (the door ratchets shut a notch per bar; the bottles clink in a chain after each kick)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const W = 1.3, DH = 2.5;
  const wallM = looks.basic('#2a2131');
  for (const [x, y, w, h] of [[-(W / 2 + 4), 3, 8, 6], [W / 2 + 4, 3, 8, 6], [0, DH + (6 - DH) / 2, W, 6 - DH]]) {
    const m = new THREE.Mesh(geo.box(w, h, 0.25), wallM); m.position.set(x, y, 0); g.add(m);
  }
  const floor = new THREE.Mesh(geo.box(20, 0.1, 12), looks.basic('#0c090e')); floor.position.set(0, -0.05, 0); g.add(floor);
  const frame = door(looks, looks.at(4), W, DH, 0.1, false); frame.group.position.z = 0.1; g.add(frame.group);
  // the panel, hinged on the right, opening away from us
  const hinge = new THREE.Group(); hinge.position.set(W / 2 - 0.05, 0, -0.05); g.add(hinge);
  const panel = looks.mesh(geo.box(W - 0.1, DH - 0.05, 0.07), looks.at(4)); panel.position.set(-(W - 0.1) / 2, DH / 2, 0); hinge.add(panel);
  const bar = looks.mesh(geo.box(0.7, 0.07, 0.08), looks.at(5)); bar.position.set(-(W - 0.1) / 2, 1.1, 0.07); hinge.add(bar);
  // the club beyond: a glow and its lights, seen only through the crack
  const club = new THREE.Group(); club.position.z = -1.2; g.add(club);
  const backM = new THREE.MeshBasicMaterial({ color: '#ff9a5a' });
  const back = new THREE.Mesh(geo.plane(14, 8), backM); back.position.set(0, 2, -5); club.add(back);
  const clubFloor = new THREE.Mesh(geo.plane(8, 6), backM); clubFloor.rotation.x = -Math.PI / 2; clubFloor.position.set(0, 0.02, -2.2); club.add(clubFloor);
  const lights = [];
  for (let i = 0; i < 14; i++) { const m = looks.mesh(geo.sphere(0.18, 12), looks.at(5 + (i % 2))); club.add(m); lights.push(m); }
  const spill = new THREE.Mesh(geo.plane(1, 1), looks.basic('#ffb878', { transparent: true, opacity: 0.4, depthWrite: false }));
  spill.rotation.x = -Math.PI / 2; g.add(spill);
  // the bottles, a row on a crate in the corridor
  const crate = looks.mesh(geo.rbox(3.2, 0.5, 0.6, 0.04), looks.at(4)); crate.position.set(2.9, 0.25, 0.8); g.add(crate);
  const bg = bottleGeo();
  const bottles = [];
  for (let i = 0; i < 9; i++) { const b = looks.mesh(bg, looks.at(i % 2 ? 6 : 5)); b.position.set(1.55 + i * 0.33, 0.5, 0.8 + (i % 2) * 0.08); g.add(b); bottles.push(b); }
  const glints = burst(geo.ico(0.03, 0), looks.basic('#fff6e0'), 5, 2); g.add(glints);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const bars = barTimes(beat, span.t0, span.t1);
  const colors = ['#ff9a5a', '#ff5a8a', '#b07aff', '#5ac8ff'].map(c => new THREE.Color(c));
  const nb = Math.max(1, bars.length);
  // the door's angle after bar b: shuts a notch each bar from a third of the way in
  const angAt = b => { const k = clamp((b + 1) / nb); return lerp(1.15, 0.04, smooth(0.3, 1, k)); };
  return {
    group: g,
    update(t, info) {
      const k = info.u, out = 1 - gone(info.out);
      g.scale.setScalar(Math.max(0.001, out));
      const muffle = smooth(0.3, 1, k);
      const bi = passed(bars, t) - 1, bd = bi >= 0 ? t - bars[bi] : 99;
      const ang = lerp(angAt(bi - 1), angAt(bi), backOut(clamp(bd / 0.18), 3)) + 0.04 * spring(bd - 0.18, 30, 10);
      hinge.rotation.y = -ang;
      const edgeX = W / 2 - 0.05 - (W - 0.1) * Math.cos(ang), gapW = Math.max(0.0, edgeX + W / 2 - 0.05);
      const kk = envOf(kicks, t, 0.14) * (1 - 0.8 * muffle);
      back.material.color.copy(colors[Math.max(0, bi) % 4]).multiplyScalar(0.7 + 0.6 * kk);
      lights.forEach((m, i) => {
        const a = t * (0.8 + hash(i) * 0.6) + i;
        m.position.set(Math.sin(a) * 2.2, 1 + Math.abs(Math.sin(a * 1.7)) * 2 + kk * 0.4, -1 - hash(i + 9) * 3);
      });
      spill.scale.set(Math.max(0.001, gapW * (1.3 + 0.6 * kk)), 4.2 + kk, 1);
      spill.position.set(-W / 2 + gapW / 2 + 0.05, 0.01, 2.15);
      // clinks: each kick sets the bottles going one after the next along the crate
      const kd = since(kicks, t);
      bottles.forEach((b, i) => {
        const w = spring(kd - i * 0.035, 34, 6) * (1 - 0.8 * muffle);
        b.rotation.z = w * 0.12;
        b.position.y = 0.5 + Math.max(0, w) * 0.03;
        b.scale.setScalar(Math.max(0.001, 0.8 * backOut(clamp((info.k - 0.3 - i * 0.04) / 0.35), 2)));
      });
      glints.burst(t, kicks, (j, O) => O.set(1.55 + (j % 9) * 0.33, 1.4, 0.85), { life: 0.25, speed: 1.5, grav: 1, size: 1 - 0.8 * muffle });
      g.position.y = -gone(info.out) * 4;
      const notch = bd < 0.4 ? Math.exp(-bd / 0.08) : 0;
      const pos = V(lerp(2.4, 0.9, k), lerp(1.7, 1.45, k), lerp(7.8, 5.0, k)).add(shakeV(t, 0.03 * kk + 0.05 * notch * (k > 0.3 ? 1 : 0)));
      ctx.cam.want(pos, V(lerp(0.6, -0.45, k), 1.1, 0), 44, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-W / 2 + gapW / 2, 1.4, lerp(1.6, 0.6, muffle) + kk);
      ctx.bg = new THREE.Color('#0b080d');
    },
    dispose() { bg.dispose(); backM.dispose(); },
  };
}

// ---------------------------------------------------------------- 8. outside at dawn: blue hills and a fife
function dawn(ctx, span) {
  // motion: buoyant bubbling (notes pop from the fife's holes on the dotted beat and float up, wobbling)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const hills = blueHills(looks, HILLS); g.add(hills.group);
  const sun = new THREE.Mesh(geo.sphere(2.4, 32), looks.basic('#f6d9a8')); sun.position.set(-7, -1.4, -40); g.add(sun);
  const fife = new THREE.Group(); fife.position.set(0, 0.1, 3); fife.rotation.set(0.25, 0, 1.45); g.add(fife);
  fife.add(looks.mesh(geo.cyl(0.09, 0.09, 4.2, 24), looks.at(4)));
  for (const y of [1.2, 1.7]) { const r = looks.mesh(geo.cyl(0.11, 0.11, 0.18, 24), looks.at(5)); r.position.y = y; fife.add(r); }
  const holes = [];
  for (let i = 0; i < 6; i++) { const h = new THREE.Mesh(geo.sphere(0.04, 8), looks.basic('#140f0a')); h.position.set(0, -1.2 + i * 0.34, 0.08); fife.add(h); holes.push(h); }
  // notes: one born on each dotted beat (the reel's pulse), from a hole
  const NN = 10;
  const notes = [];
  for (let i = 0; i < NN; i++) { const n = looks.mesh(geo.torus(0.12, 0.03, 24, 8), looks.at(i % 2 ? 3 : 4)); g.add(n); notes.push(n); }
  const pulses = [];
  for (let b = Math.floor(beat.beat(span.t0 - 3) / 1.5); beat.time(b * 1.5) < span.t1 + 1; b++) pulses.push(beat.time(b * 1.5));
  fife.updateMatrixWorld(true);
  const holeW = holes.map(h => h.getWorldPosition(V()));
  return {
    group: g,
    update(t, info) {
      const k = info.u, out = 1 - gone(info.out);
      const pd = since(pulses, t);
      fife.position.y = 0.1 + 0.05 * Math.sin(t * 2.4) - 0.04 * Math.exp(-pd / 0.1);
      fife.scale.setScalar(Math.max(0.001, 0.75 * out * easeOut(clamp((info.k - 0.2) / 0.5))));
      const i0 = lastIndex(pulses, t);
      notes.forEach((n, i) => {
        const j = i0 - i, age = j >= 0 ? t - pulses[j] : 99;
        if (age > 3.2) { n.visible = false; return; }
        n.visible = true;
        const h = holeW[(j * 5 + 1) % 6].clone().multiplyScalar(0.75); h.z = 3;
        n.position.set(h.x + Math.sin(age * 3 + j) * 0.4 * age, h.y + 0.1 + age * 1.1 + Math.sin(age * 9) * 0.05, h.z - age * 1.2);
        n.rotation.set(t + j, 0.5 + Math.sin(age * 4) * 0.4, 0);
        const pop = backOut(clamp(age / 0.2), 3), wob = spring(age, 18, 4) * 0.25;
        const s = Math.max(0.001, pop * (1 - smooth(2.2, 3.2, age)) * out * clamp(info.k / 0.4));
        n.scale.set(s * (1 + wob), s * (1 - wob), s);
      });
      holes.forEach((h, i) => h.scale.setScalar(1 + 0.8 * Math.exp(-pd / 0.15) * (i === (passed(pulses, t) * 5 + 1) % 6 ? 1 : 0)));
      sun.position.y = lerp(3.2, 4.6, k);
      sun.scale.setScalar(1 + 0.03 * Math.sin(t * 3));
      hills.layers.forEach((L, i) => { L.mesh.position.y = 0.06 * Math.sin(t * 1.2 + i); });
      hills.group.position.y = -gone(info.out) * 6;
      g.scale.setScalar(Math.max(0.001, out));
      ctx.cam.want(V(0.6 - k * 0.6, 1.6 + k * 0.4, 9), V(0, 1.0 + k * 0.4, -8), 44, 1.2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-6, 3, 6);
      ctx.bg = new THREE.Color('#2a3a62').lerp(new THREE.Color('#6a7fb0'), k * 0.7).multiplyScalar(0.8);
    },
  };
}

// ---------------------------------------------------------------- 9. outro: a door left on the latch, its light narrowing to nothing
function latch(ctx, span) {
  // motion: closing slit (the strip of light narrows to nothing; dust hangs in it and goes out with it)
  const { looks } = ctx;
  const g = new THREE.Group();
  const W = 1.4, DH = 2.7;
  const wallM = looks.basic('#1d1722');
  for (const [x, y, w, h] of [[-(W / 2 + 5), 3.5, 10, 7], [W / 2 + 5, 3.5, 10, 7], [0, DH + (7 - DH) / 2, W, 7 - DH]]) {
    const m = new THREE.Mesh(geo.box(w, h, 0.2), wallM); m.position.set(x, y, 0); g.add(m);
  }
  const floor = new THREE.Mesh(geo.box(24, 0.1, 12), looks.basic('#09070b')); floor.position.set(0, -0.05, 2); g.add(floor);
  const frame = door(looks, looks.signature, W, DH, 0.1, false); frame.group.position.z = 0.08; g.add(frame.group);
  // the panel hinged on the left, opening toward us by the width of a latch
  const hinge = new THREE.Group(); hinge.position.set(-W / 2 + 0.05, 0, 0.05); g.add(hinge);
  const panel = looks.mesh(geo.box(W - 0.1, DH - 0.05, 0.07), looks.at(4)); panel.position.set((W - 0.1) / 2, DH / 2, 0); hinge.add(panel);
  const bolt = looks.mesh(geo.box(0.14, 0.05, 0.05), looks.at(5)); bolt.position.set(W - 0.1 - 0.02, 1.1, 0.05); hinge.add(bolt);
  const knob = looks.mesh(geo.sphere(0.06, 12), looks.at(5)); knob.position.set(W - 0.25, 1.1, 0.08); hinge.add(knob);
  const strip = new THREE.Mesh(geo.box(1, DH - 0.06, 0.02), looks.basic('#ffe2b0')); strip.position.set(W / 2 - 0.05, DH / 2, -0.06); g.add(strip);
  const spill = new THREE.Mesh(geo.plane(1, 1), looks.basic('#ffd9a0', { transparent: true, opacity: 0.35, depthWrite: false })); spill.rotation.x = -Math.PI / 2; g.add(spill);
  // dust in the light
  const ND = 40;
  const motes = inst(geo.sphere(0.012, 6), looks.basic('#fff0d0'), ND); g.add(motes);
  const clickT = span.t0 + 0.97 * (span.t1 - span.t0);
  return {
    group: g,
    update(t, info) {
      const k = info.u;
      const w = 0.18 * Math.pow(1 - smooth(0.05, 1, k), 1.4);
      const cd = t - clickT;
      const ang = -Math.asin(clamp(w / (W - 0.1))) + (cd > 0 ? 0.01 * spring(cd, 40, 8) : 0);
      hinge.rotation.y = ang;
      bolt.position.x = W - 0.1 - 0.02 + (cd > 0 ? 0.03 * Math.exp(-cd / 0.05) : 0);
      strip.scale.set(Math.max(0.001, w + 0.002), 1, 1);
      strip.position.x = W / 2 - 0.05 - w / 2 + 0.01;
      spill.scale.set(Math.max(0.001, w * 1.6), 3.5 * (0.3 + 0.7 * (w / 0.18)), 1);
      spill.position.set(W / 2 - 0.05 - w / 2, 0.01, 1.85);
      for (let i = 0; i < ND; i++) {
        const y = ((hash(i * 3.1) * DH + t * (0.05 + hash(i) * 0.08)) % DH);
        const x = W / 2 - 0.05 - w / 2 + (hash(i * 5.7) - 0.5) * w + Math.sin(t * 0.7 + i) * 0.01;
        const z = 0.1 + hash(i * 1.3) * 0.8;
        const s = w > 0.01 ? (0.6 + hash(i * 9.1)) * (0.5 + 0.5 * Math.sin(t * 2 + i)) : 0.001;
        motes.put(i, x, y, z, 0, 0, 0, Math.max(0.001, s));
      }
      motes.done();
      g.scale.setScalar(Math.max(0.001, 1 - gone(info.out)));
      g.position.y = -gone(info.out) * 3;
      ctx.cam.want(V(0.3, 1.5, lerp(4.8, 7.5, k)).add(cd > 0 ? V(0, 0, -0.06 * Math.exp(-cd / 0.1)) : V()), V(0.25, 1.3, 0), 42, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(W / 2, 1.4, 0.6 + w * 8);
      ctx.bg = new THREE.Color('#0b090d').multiplyScalar(1 - 0.6 * k);
    },
  };
}

// ---------------------------------------------------------------- Turn: Lark's world, and him holding the coat
function lark(ctx, span) {
  // motion: bouncing roll (balloons roll and bounce down the road, the bell rings with its clapper lagging) against his stillness
  const { looks, beat, song } = ctx;
  const g = new THREE.Group();
  const lineT = s => song.lines.find(l => l.text.startsWith(s))?.t ?? span.t0;
  const T = { balloons: lineT('You\'d roll'), choc: lineT('Melt a sine'), bell: lineT('Hang a bell'), coat: lineT('And I\'d watch'), train: lineT('On the train'), still: lineT('your head on') };
  const Y = -3.6;
  const hills = blueHills(looks, [
    { z: -62, seed: 2.2, amp: 4, f: 0.06, off: 1.5, color: '#4a5f96', w: 160, base: -12 },
    { z: -48, seed: 5.1, amp: 3, f: 0.09, off: -0.5, color: '#33487c', w: 160, base: -12 },
  ]);
  g.add(hills.group);
  const trainRail = railOf(hills.layers[1].ridge);
  const ground = new THREE.Mesh(geo.box(80, 0.1, 50), looks.basic('#141a2a')); ground.position.set(0, Y - 0.05, -30); g.add(ground);
  const road = new THREE.Mesh(geo.box(4.6, 0.04, 50), looks.basic('#23232e')); road.position.set(0, Y, -30); g.add(road);
  // the chocolate sine wave melting down the road toward us
  const wave = []; for (let i = 0; i <= 200; i++) { const z = -55 + i * 0.24; wave.push(V(Math.sin(z * 0.7) * 1.4, Y + 0.08, z)); }
  const waveG = tubeOf(wave, 0.12, 400, 8);
  const choc = looks.mesh(waveG, looks.at(1)); g.add(choc);
  const balloons = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group(); g.add(b);
    const ball = new THREE.Group(); b.add(ball);
    ball.add(new THREE.Mesh(geo.sphere(0.55, 24), looks.basic('#c8282e')));
    const hl = new THREE.Mesh(geo.sphere(0.14, 12), looks.basic('#ff9a90')); hl.position.set(-0.2, 0.22, 0.4); ball.add(hl);
    balloons.push({ b, ball });
  }
  // the bell in the park, swinging for the wind, the clapper swinging after it; rings of sound at each end of the swing
  const park = new THREE.Group(); park.position.set(-11, Y, -20); g.add(park);
  for (const x of [-1, 1]) { const p = looks.mesh(geo.cyl(0.1, 0.1, 3.4, 12), looks.at(4)); p.position.set(x, 1.7, 0); park.add(p); }
  const beam = looks.mesh(geo.box(2.4, 0.16, 0.16), looks.at(4)); beam.position.y = 3.4; park.add(beam);
  const bellP = new THREE.Group(); bellP.position.y = 3.3; park.add(bellP);
  const bellG = new THREE.LatheGeometry([[0, 0.05], [0.65, -1.2], [0.7, -1.3], [0.62, -1.3], [0.4, -0.7], [0.2, -0.15], [0, -0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const bell = looks.mesh(bellG, looks.at(5)); bellP.add(bell);
  const clapP = new THREE.Group(); clapP.position.y = -0.2; bellP.add(clapP);
  const clap = looks.mesh(geo.sphere(0.14, 12), looks.at(4)); clap.position.y = -1.05; clapP.add(clap);
  const rod = looks.mesh(geo.cyl(0.03, 0.03, 0.9, 6), looks.at(4)); rod.position.y = -0.55; clapP.add(rod);
  const tolls = [];
  for (let n = 0; ; n++) { const tt = T.bell + 0.65 + n * Math.PI / 2.4; if (tt > T.still) break; tolls.push(tt); }
  const sound = shock(glowMat(looks, '#ffe0a0', 0.35), 3); park.add(sound);
  // the train on the far hills
  const tr = new THREE.Group(); g.add(tr);
  for (let i = 0; i < 5; i++) { const c = looks.mesh(geo.rbox(2.2, 0.9, 0.9, 0.15), looks.at(i ? 0 : 4)); c.position.x = -i * 2.4; tr.add(c); }
  // him: dark, at the road's edge, a coat over his arm
  const him = person(gm => new THREE.Mesh(gm, looks.basic('#07060b')));
  him.group.position.set(7.5, Y, -11); him.group.rotation.y = -0.6; him.group.scale.setScalar(1.6); g.add(him.group);
  him.arms[1].rotation.x = -1.2;
  const coat = looks.mesh(geo.rbox(0.5, 1.1, 0.16, 0.08), looks.at(1)); coat.position.set(0.32, 0.95, 0.45); him.group.add(coat);
  const appear = (t0, t) => easeOut(clamp((t - t0 + 0.4) / 0.9));
  return {
    group: g,
    update(t, info) {
      // after "I don't move", everything she set going slows to a stop
      const tt = t < T.still ? t : T.still + (1 - Math.exp(-(t - T.still) * 1.2)) / 1.2;
      const q = ctx.quiet;
      g.position.y = -(1 - easeOut(info.in)) * 4 - gone(info.out) * 6;
      g.scale.setScalar(Math.max(0.001, 1 - 0.3 * q));
      const bb = beat.beat(tt);
      balloons.forEach(({ b, ball }, i) => {
        const age = tt - T.balloons - i * 1.6;
        const z = -44 + Math.max(0, age) * 3.0;
        b.visible = age > 0 && z < -6;
        // a bounce per beat, squashing flat on each landing, stretching on the way up
        const ph = (bb + i * 0.37) % 1, hop = Math.sin(Math.PI * ph);
        const squash = Math.exp(-Math.min(ph, 1 - ph) / 0.06) * 0.3;
        b.position.set(Math.sin(i * 2.1) * 1.4 + Math.sin(z * 0.3 + i) * 0.4, Y + 0.55 * (1 - squash) + hop * 0.7, z);
        ball.rotation.set(z / 0.55, 0, 0);
        b.scale.set(1 + squash * 0.8, 1 - squash + 0.12 * hop, 1 + squash * 0.8);
      });
      drawFrac(choc, smooth(T.choc - 0.3, T.choc + 4, tt));
      choc.position.y = 0.03 * Math.sin(tt * 3);
      park.scale.setScalar(Math.max(0.001, appear(T.bell, t)));
      const amp = 0.45 * smooth(T.bell, T.bell + 1.5, tt);
      const a = Math.sin(tt * 2.4) * amp;
      bellP.rotation.z = a;
      clapP.rotation.z = Math.sin(tt * 2.4 - 0.7) * amp * 0.9 - a;            // the clapper lags the bell and strikes the rim
      sound.shock(t, tolls, (j, O) => O.set(Math.sign(Math.sin((tolls[j] - 0.0) * 2.4)) * 0.8, 2.6, 0), { life: 1.0, r: 3, rx: 0 });
      him.group.scale.setScalar(Math.max(0.001, 1.6 * appear(T.coat, t)));
      const blue = smooth(T.train - 0.5, T.train + 2, t);
      hills.layers[0].mesh.material = looks.basic(blue > 0.5 ? '#5a78c8' : '#4a5f96');
      hills.layers[1].mesh.material = looks.basic(blue > 0.5 ? '#3a5aa8' : '#33487c');
      tr.visible = t > T.train - 0.5;
      const tx = -30 + (tt - T.train) * 4.5;
      const ry = x => trainRail(x) + 0.35;
      tr.position.set(tx, ry(tx - 4.8) + 0.05 * Math.abs(Math.sin(bb * Math.PI)), -48 + 1);
      tr.rotation.z = Math.atan((ry(tx) - ry(tx - 9.6)) / 9.6);
      ctx.light.set(0, 4, 2);
      ctx.bg = new THREE.Color('#121628').lerp(new THREE.Color('#1c2a52'), blue);
      ctx.lyricStyle.offset.set(0, 1.0, 0);
    },
    dispose() { waveG.dispose(); bellG.dispose(); },
  };
}

// ---------------------------------------------------------------- Bed: the door line, behind the singing
// The mode of each sung line (a repeated line is the chorus; up to two verse lines before a chorus are the build), as lyrics.js decides it.
function lineModes(song, turn) {
  const norm = s => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
  const count = new Map();
  for (const ln of song.lines) count.set(norm(ln.text), (count.get(norm(ln.text)) || 0) + 1);
  const modes = song.lines.map(ln => (turn && ln.t >= turn[0] - 0.01 && ln.t < turn[1]) ? 'turn' : count.get(norm(ln.text)) > 1 ? 'hook' : 'verse');
  for (let L = 1; L < modes.length; L++) {
    if (modes[L] !== 'hook' || modes[L - 1] === 'hook') continue;
    for (const P of [L - 1, L - 2]) if (P >= 0 && modes[P] === 'verse' && !song.stretches.some(s => s.before === P + 1)) modes[P] = 'pre'; else break;
  }
  return modes;
}
// weights of verse / pre / hook at t, blurred over half a second, and how much the bed must stand aside (stretch or Turn)
function bedState(ctx, modes) {
  const song = ctx.song, lines = song.lines;
  const lt = lines.map(l => l.t);
  return t => {
    const w = { verse: 0, pre: 0, hook: 0 };
    let aside = 0;
    for (let k = 0; k < 6; k++) {
      const tt = t - k * 0.08;
      const L = lastIndex(lt, tt), m = L < 0 ? null : modes[L];
      if (m in w) w[m] += 1 / 6;
      const inSt = song.stretches.some(s => tt >= s.t0 - 0.15 && tt < s.t1 + 0.2);
      const inTurn = ctx.turn && tt >= ctx.turn[0] - 0.3 && tt < ctx.turn[1] + 0.6;
      if (inSt || inTurn || m === null || m === 'turn') aside += 1 / 6;
    }
    return { w, aside: smooth(0, 1, aside), line: lastIndex(lt, t) };
  };
}
function doorline(ctx, span) {
  // motion: conveyor (verse: the list scrolls by) → tightening (build: the rope draws taut and rises) → side-snap (chorus: everything snaps side to side on the 2-step)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, -9);
  const state = bedState(ctx, lineModes(song, ctx.turn));
  // the list: name slips far back, in two columns
  const NS = 28;
  const slipM = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const slips = inst(geo.box(1, 0.07, 0.05), slipM, NS);
  const widths = Array.from({ length: NS }, (_, i) => 0.8 + hash(i * 3.3) * 1.2);
  const inkC = new THREE.Color('#3a2f3a'), litC = new THREE.Color('#c89a5a'), cc = new THREE.Color();
  // the rope: two posts low and wide under the words, a rope between that tightens
  const posts = [-1, 1].map(s => { const p = looks.mesh(geo.cyl(0.08, 0.08, 1.6, 12), looks.at(5)); p.position.set(s * 7, -4, 2); g.add(p); return p; });
  const balls = posts.map(p => { const b = looks.mesh(geo.sphere(0.16, 16), looks.at(5)); g.add(b); return b; });
  const ropeG = tubeOf(cord(V(-7, 0, 0), V(7, 0, 0), 1, 40), 0.07, 80, 8);
  const ropeP = new THREE.Group(); ropeP.position.set(0, -3.2, 2); g.add(ropeP);
  ropeP.add(looks.mesh(ropeG, looks.at(1)));
  const rings = shock(glowMat(looks, '#d080b0', 0.35), 3); g.add(rings);
  g.add(slips);
  const kicks = ctx.beat.ev.kick || [], snares = spaced(ctx.beat.ev.snare || [], 0.2);
  return {
    group: g,
    update(t) {
      const S = state(t), { verse: wv, pre: wp, hook: wh } = S.w;
      const show = Math.max(0.001, (1 - S.aside) * (1 - 0.85 * ctx.quiet));
      g.visible = show > 0.002;
      if (!g.visible) return;
      const kd = since(kicks, t), side = (lastIndex(kicks, t) % 2) ? 1 : -1;
      const ln = song.lines[Math.max(0, S.line)], lineK = ln ? clamp((t - ln.t) / Math.max(0.5, (ln.end ?? ln.t + 3) - ln.t)) : 0;
      // the slips: a slow conveyor in the verse, drawn in tight in the build, snapping sideways on the kick in the chorus
      for (let i = 0; i < NS; i++) {
        const col = i % 2 ? 1 : -1, row = Math.floor(i / 2);
        const y = ((row * 0.9 + t * 0.35) % 12.6) - 6.3;
        const xV = col * 6.5;
        const xP = col * lerp(6.5, 3.2, lineK);
        const snap = col * (5.5 + side * 0.9 * Math.exp(-kd / 0.12) * (row % 2 ? 1 : -1)) + 0.25 * spring(kd, 26, 8) * col;
        const x = xV * wv + xP * wp + snap * wh;
        const lit = (S.line + row) % 7 === 0;
        const sy = 1 + wh * (2.5 * Math.exp(-kd / 0.1)) + (lit ? 0.6 : 0);
        slips.setColorAt(i, cc.copy(inkC).lerp(litC, (lit ? 0.8 : 0) + wh * 0.4 * Math.exp(-kd / 0.15)));
        slips.put(i, x, y, 0, 0, 0, (wh * side * Math.exp(-kd / 0.2) * 0.2), Math.max(0.001, widths[i] * show * (0.6 + 0.4 * wv + wp * 0.4 + wh * 0.5)), Math.max(0.001, sy * show), show);
      }
      slips.done();
      // the rope: hidden under the verse, rising and drawing taut through the build, swinging on the 2-step in the chorus
      const ropeOn = Math.max(wp, wh);
      const sag = wp * lerp(1, 0.15, lineK) + wh * 0.6 + wv;
      posts.forEach((p, i) => { p.position.y = -4 - (1 - ropeOn) * 3 + wp * lineK * 0.6; balls[i].position.set(p.position.x, p.position.y + 0.85 + 0.1 * Math.max(0, spring(kd, 24, 8)) * wh, 2); balls[i].scale.setScalar(Math.max(0.001, ropeOn * show)); p.scale.setScalar(Math.max(0.001, ropeOn * show)); });
      ropeP.position.y = posts[0].position.y + 0.75;
      ropeP.scale.set(Math.max(0.001, ropeOn * show), Math.max(0.001, sag * ropeOn * show), Math.max(0.001, ropeOn * show));
      ropeP.rotation.x = wh * swing(kicks, t, beat.spb * 2, 0.9, 4) * 0.6;
      rings.visible = wh > 0.3;
      if (rings.visible) rings.shock(t, snares, (j, O) => O.set(0, -3.6, 2), { life: 0.5, r: 7 * show });
    },
    dispose() { ropeG.dispose(); slipM.dispose(); },
  };
}

// the album finale's object: the doorman's clipboard
function motif(ctx) {
  const cb = clipboard(ctx.looks, 8);
  const g = new THREE.Group(); g.add(cb.group);
  cb.group.scale.setScalar(0.27); cb.group.rotation.x = Math.PI / 2 - 0.2;
  cb.rows.forEach((r, i) => { if (i % 3 === 0) { r.lit.visible = true; r.ink.visible = false; } });
  return g;
}

export default {
  stretches: ['list', 'rope', 'train', 'gloves', 'party', 'merge', 'stay', 'backdoor', 'dawn', 'latch'],
  turn: 'lark',
  bed: 'doorline',
  scenes: { list, rope, train, gloves, party, merge, stay, backdoor, dawn, latch, lark, doorline },
  motif,
};

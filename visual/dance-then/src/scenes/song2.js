// 2. Ten Years From Now: light that arrives late; the box set on the shelf; the dragon asleep on the hoard.
// Stretches: 0 intro (the gold-leaf box ratchets shut on ten candles) · 1 drop 1 (each light slingshots down ten years of gates)
//            · 2 drop 2 (a coin per hat on the breathing hoard) · 3 outro (the candles spiral in as stars; the box opens).
// Turn: the coat, a soft panel of fabric rippling at the dotted quarter (2/3 speed, then slower).
// Bed: ten far candle-lights on a precessing ring behind the singing.
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, pulse, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };
const S = x => Math.max(0.001, x);
// a damped spring answering a step at x = 0 (seconds): 0 -> 1 with overshoot
const spring = (x, w = 18, d = 7) => x <= 0 ? 0 : 1 - Math.exp(-d * x) * Math.cos(w * x);
// a knock that rings out: 0 at x = 0, swings, settles back to 0
const ringOut = (x, w = 16, d = 5) => x <= 0 ? 0 : Math.exp(-d * x) * Math.sin(w * x);
const lastOf = (a, t) => { const i = lastIndex(a, t); return i < 0 ? -1e9 : a[i]; };
// short-lived instanced sparks for a list of events {t, x, y, z, spd, up, s}; pure in t (active sparks are packed into 0..count)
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
// how far the bed may show: 0 inside any stretch or the Turn (with quick fades either side)
function bedRoom(ctx, t) {
  let v = 1;
  const spans = ctx.song.stretches.map(s => [s.t0, s.t1]);
  if (ctx.turn) spans.push(ctx.turn);
  for (const [a, b] of spans) if (t > a - 0.3 && t < b + 1.2) v = Math.min(v, Math.max(clamp((a - t) / 0.3), clamp((t - b - 0.8) / 0.4)));
  return v;
}

// ---------------------------------------------------------------- the gold-leaf box (intro, outro, motif)
// W x H x D box, gold leaf outside, satin inside, a cake with ten candles on a ring. Lid hinged at the back.
const BOX = { W: 3, H: 1.3, D: 2.4, T: 0.1 };
function goldBox(looks, { cake = true } = {}) {
  const { W, H, D, T } = BOX;
  const gold = looks.at(2), satin = looks.signature;     // egg-tempera gold leaf, moire-silk satin
  const g = new THREE.Group();
  const add = (geom, id, x, y, z) => { const m = looks.mesh(geom, id); m.position.set(x, y, z); g.add(m); return m; };
  add(geo.box(W, T, D), gold, 0, T / 2, 0);
  add(geo.box(W, H, T), gold, 0, H / 2, -D / 2 + T / 2);
  add(geo.box(W, H, T), gold, 0, H / 2, D / 2 - T / 2);
  add(geo.box(T, H, D), gold, -W / 2 + T / 2, H / 2, 0);
  add(geo.box(T, H, D), gold, W / 2 - T / 2, H / 2, 0);
  add(geo.rbox(W - 2 * T - 0.02, 0.1, D - 2 * T - 0.02, 0.04), satin, 0, T + 0.05, 0);            // satin bed
  for (const s of [-1, 1]) add(geo.box(W - 2 * T - 0.04, H * 0.7, 0.04), satin, 0, H * 0.45, s * (D / 2 - T - 0.03));
  const hinge = new THREE.Group(); hinge.position.set(0, H, -D / 2); g.add(hinge);
  const lid = looks.mesh(geo.rbox(W + 0.14, 0.14, D + 0.14, 0.04), gold); lid.position.set(0, 0.07, D / 2); hinge.add(lid);
  const lining = looks.mesh(geo.box(W - 0.2, 0.03, D - 0.2), satin); lining.position.set(0, -0.01, D / 2); hinge.add(lining);
  const band = looks.mesh(geo.box(0.32, 0.16, D + 0.16), satin); band.position.set(0, 0.07, D / 2); hinge.add(band);
  const candles = [], flames = [];
  if (cake) {
    const ck = looks.mesh(geo.cyl(0.95, 0.95, 0.42, 48), looks.at(1)); ck.position.set(0, T + 0.1 + 0.21, 0); g.add(ck);
    const icing = looks.mesh(geo.torus(0.95, 0.05, 48, 8), looks.at(1)); icing.rotation.x = Math.PI / 2; icing.position.set(0, T + 0.1 + 0.42, 0); g.add(icing);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + Math.PI / 2;
      const c = looks.mesh(geo.cyl(0.045, 0.045, 0.36, 12), looks.at(3));
      c.position.set(Math.cos(a) * 0.68, T + 0.1 + 0.42 + 0.18, Math.sin(a) * 0.68); g.add(c); candles.push(c);
      const f = new THREE.Mesh(geo.cone(0.06, 0.2, 12), looks.basic('#ffd27a'));   // pointy flames over the soft round cake
      f.position.set(c.position.x, c.position.y + 0.26, c.position.z); g.add(f);
      const halo = new THREE.Mesh(geo.sphere(0.16, 12), looks.basic('#ff9a3c', { transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
      f.add(halo);
      flames.push(f);
    }
  }
  return { group: g, hinge, candles, flames };
}

// ---------------------------------------------------------------- 0. intro: the box ratchets shut over the bars on ten candles
// Pairs: rigid box / flickering flames, pointy flames / soft cake, inside / outside, one box / ten candles.
function giftBox(ctx, span) {
  // motion: music-box wind-down (the candle ring turns like a music box running down, jolting and slowing at every bar as the lid lowers)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(9, 9, 0.2, 64), looks.floor(looks.at(4))); floor.position.y = -0.1; g.add(floor);
  const box = goldBox(looks); g.add(box.group);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const lit = box.flames.map((_, i) => kicks[Math.min(kicks.length - 1, 1 + i * 2)] ?? span.t0 + i);
  const bar0 = beat.bar(span.t0), bars = Math.max(1, Math.round(beat.bar(span.t1) - bar0));
  const steps = Array.from({ length: bars }, (_, k) => beat.barTime(Math.round(bar0) + k + 1)).filter(x => x < span.t1 + 0.1);
  const OPEN = -1.95, wind = beat.spb * 0.5;
  // gold dust kicked off the lid edge at each click, more with every bar
  const R = rng(4);
  const ev = [];
  steps.forEach((ts, k) => { const n = 2 + k; for (let j = 0; j < n; j++) ev.push({ t: ts + j * 0.004, x: (R() - 0.5) * 2.8, y: BOX.H + 0.1, z: BOX.D / 2 * (1 - (k + 1) / bars) + 0.2, spd: 1.6 + k * 0.25, up: 1.2, s: 0.9 }); });
  ev.sort((a, b) => a.t - b.t);
  const dust = sparks(geo.ico(0.05, 0), looks.basic('#ffd88a'), ev, 4, 0.9, 5); box.group.add(dust);
  return {
    group: g,
    update(t, info) {
      const n = passed(steps, t), last = n ? steps[n - 1] : -1e9, next = steps[n] ?? 1e9;
      const at = k => clamp(k / steps.length);
      // the click: spring from the previous notch to this one; the wind-up: lift a little before the next click
      const click = spring(t - last, 22, 9);
      const windUp = smooth(next - wind, next - 0.02, t) * (n < steps.length ? 1 : 0);
      const shut = n ? lerp(at(n - 1), at(n), click) : 0;
      box.hinge.rotation.x = OPEN * (1 - shut) - 0.16 * windUp;
      const slam = Math.exp(-(t - last) / 0.12), lastBar = n === steps.length;
      // the box squashes under each click, harder on the last one
      const sq = (lastBar ? 0.12 : 0.06) * ringOut(t - last, 26, 8);
      box.group.scale.set(1 + sq * 0.6, 1 - sq, 1 + sq * 0.6);
      const hat = beat.env('hat', t, 0.08), kick = beat.env('kick', t, 0.15);
      // the music box runs down: the candle ring turns, slower each bar, with a jolt on each click
      const kk = Math.max(0, t - span.t0), tau = (span.t1 - span.t0) * 0.45;
      const turn = 2.6 * tau * (1 - Math.exp(-kk / tau)) * 0.5 + 0.12 * spring(t - last, 14, 5) * n;
      box.candles.forEach((c, i) => {
        const a = i / 10 * Math.PI * 2 + Math.PI / 2 + turn;
        c.position.x = Math.cos(a) * 0.68; c.position.z = Math.sin(a) * 0.68;
        box.flames[i].position.x = c.position.x; box.flames[i].position.z = c.position.z;
      });
      box.flames.forEach((f, i) => {
        const p = clamp((t - lit[i]) / 0.25);
        const flick = 1 + 0.18 * Math.sin(t * 23 + i * 2.1) + 0.2 * hat;
        f.visible = p > 0 && shut < 0.985;
        // the flames lean away from the falling lid and swing back (follow-through)
        f.rotation.x = 0.7 * ringOut(t - last, 11, 3.5) - 0.25 * windUp;
        f.scale.set(S(p * (1 - 0.3 * slam)), S(p * flick * (1 + 0.5 * slam)), S(p * (1 - 0.3 * slam)));
      });
      dust.update(t);
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      g.rotation.y = -0.35 + info.u * 0.25 + 0.03 * (n % 2 ? 1 : -1) * slam;      // alternate nudge, bar to bar
      const litN = passed(lit, t);
      ctx.light.set(0.3, lerp(2.4, 1.0, shut), lerp(0.6, 1.8, shut));
      ctx.bg = new THREE.Color('#1a1008').multiplyScalar((0.35 + 0.065 * litN) * (1 - 0.6 * shut) * (1 + 0.15 * kick + (lastBar ? 1.2 : 0.4) * slam));
      const punch = slam * (lastBar ? 0.9 : 0.35) - windUp * 0.15;
      ctx.cam.want(V(lerp(2.4, 1.6, info.u), lerp(5.4, 4.0, info.u) - punch * 0.4, lerp(5.6, 5.0, info.u) - punch), V(0, 0.45, 0), 40 - punch * 3, 6);
      if (info.k < 0.05) ctx.cam.cut();
    },
  };
}

// ---------------------------------------------------------------- 1. drop 1: each kick slingshots a light down ten years of gates
// Pairs: huge gates / tiny lights, order (gates in a row) / scatter (dust), one camera / many lights that it never catches.
function lateLight(ctx, span) {
  // motion: slingshot (each light is drawn back toward the camera, then flung down the corridor on its kick)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const GAP = 6.5, NG = 10, C = 3.2, VL = 10, PULL = 0.16;
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const gates = [], glows = [], mats = [];
  for (let i = 0; i < NG; i++) {
    const m = looks.mesh(geo.torus(2.4, 0.11, 64, 10), looks.at(i % 2 ? 4 : 0)); g.add(m); gates.push(m);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0c8'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    mats.push(mat);
    const gl = new THREE.Mesh(geo.torus(2.4, 0.07, 64, 8), mat); g.add(gl); glows.push(gl);
  }
  const beadN = NG * (NG + 1) / 2;
  const beads = inst(geo.sphere(0.13, 12), looks.mat(looks.at(2)), beadN); g.add(beads);
  const beadOf = [];
  for (let i = 0; i < NG; i++) for (let j = 0; j <= i; j++) beadOf.push([i, Math.PI / 2 + (j - i / 2) * 0.22]);
  const NL = Math.max(1, kicks.length), TR = 5;
  const cores = inst(geo.sphere(0.16, 16), looks.basic('#fff6dc'), NL); g.add(cores);
  const halos = inst(geo.sphere(0.5, 16), looks.basic('#ffb64a', { transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), NL); g.add(halos);
  const trail = inst(geo.sphere(0.12, 10), looks.basic('#ff9a3c', { transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), NL * TR); g.add(trail);
  const R = rng(22), DN = 260;
  const dust = inst(geo.sphere(0.035, 6), looks.basic('#b9a7d8'), DN); g.add(dust);
  const dp = Array.from({ length: DN }, () => { const a = R() * Math.PI * 2, r = 4 + R() * 12; return [Math.cos(a) * r, Math.sin(a) * r * 0.7, -R() * 110]; });
  const lx = i => Math.sin(i * 1.7) * 0.5 * (i % 2 ? 1 : -1), ly = i => Math.cos(i * 2.3) * 0.35;
  // z of light i at time t (camera frame): pulled back during PULL before its kick, then flung
  const lz = (i, t) => { const a = t - kicks[i]; return a < 0 ? -1.5 + 1.1 * easeIn(clamp(1 + a / PULL)) : -1.5 + 1.1 * Math.exp(-a * 30) - (VL - C) * a; };
  // when light i crosses gate gi
  const cross = (i, gi) => (GAP * (gi + 1) + C * span.t0 + 0.5 + (VL - C) * kicks[i]) / VL;
  const passT = Array.from({ length: NG }, (_, gi) => kicks.map((_, i) => cross(i, gi)).sort((a, b) => a - b));
  const lastBar = beat.barTime(Math.floor(beat.bar(span.t1 - 0.05)));
  return {
    group: g,
    update(t, info) {
      const k = Math.max(0, t - span.t0);
      const travel = C * k;
      const kick = beat.env('kick', t, 0.15), snare = beat.env('snare', t, 0.1);
      let lead = null, tk = 0;
      for (let i = 0; i < NL; i++) {
        const age = t - kicks[i];
        if (age < -PULL) { cores.hide(i); halos.hide(i); for (let j = 0; j < TR; j++) trail.hide(i * TR + j); continue; }
        const z = lz(i, t);
        const far = clamp(1 + z / 160);
        if (far <= 0) { cores.hide(i); halos.hide(i); for (let j = 0; j < TR; j++) trail.hide(i * TR + j); continue; }
        const pull = age < 0 ? clamp(1 + age / PULL) : 0;
        const born = age < 0 ? easeOut(pull) * 0.8 : 1;
        // squash while drawn back, stretch when flung
        const st = age < 0 ? 0.6 : 1 + 3 * Math.exp(-age * 2);
        const wide = age < 0 ? 1.4 : 1;
        cores.put(i, lx(i), ly(i), z, 0, 0, 0, born * far * wide, born * far * wide, born * far * st);
        halos.put(i, lx(i), ly(i), z, 0, 0, 0, born * far * (1 + 0.8 * pulse(age, 0.12)));
        for (let j = 0; j < TR; j++) {                                // afterimages at t - k*dt
          const tz = lz(i, t - (j + 1) * 0.035);
          if (age < 0.035 * (j + 1)) { trail.hide(i * TR + j); continue; }
          trail.put(i * TR + j, lx(i), ly(i), tz, 0, 0, 0, far * (1 - j / TR) * 1.1);
        }
        if (age >= 0) { lead = [lx(i), ly(i), z]; tk = i; }
      }
      cores.done(); halos.done(); trail.done();
      const allFlare = t > lastBar ? Math.exp(-(t - lastBar) / 0.5) : 0;
      gates.forEach((m, i) => {
        const z = -GAP * (i + 1) + travel - 2;
        m.position.set(0, 0, z); glows[i].position.set(0, 0, z);
        // a shockwave ring off each gate as a light passes through it
        const a = t - lastOf(passT[i], t), w = clamp(a / 0.55);
        const sh = Math.max(a < 0.55 ? 1 - w : 0, allFlare);
        mats[i].opacity = 0.75 * sh;
        glows[i].scale.setScalar(1 + 0.7 * easeOut(w) * (a < 0.55 ? 1 : 0) + 0.2 * allFlare);
        glows[i].visible = sh > 0.01;
        m.scale.setScalar(1 + 0.08 * ringOut(a, 20, 6));
        // every bar the gates turn a little, odd ones against even ones
        const bar = Math.floor(beat.bar(t));
        m.rotation.z = i * 0.3 + (i % 2 ? 1 : -1) * (bar * 0.25 + 0.25 * spring(t - beat.barTime(bar), 14, 6));
      });
      beadOf.forEach(([gi, a], j) => {
        const z = -GAP * (gi + 1) + travel - 2, rz = gates[gi].rotation.z;
        beads.put(j, Math.cos(a + rz) * 2.4, Math.sin(a + rz) * 2.4, z, 0, 0, 0, 1);
      });
      beads.done();
      for (let i = 0; i < DN; i++) {
        let z = dp[i][2] + travel; z = ((z + 110) % 120) - 110;
        dust.put(i, dp[i][0], dp[i][1], z, 0, 0, 0, 1, 1, 3 + 4 * kick);
      }
      dust.done();
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      // camera: punches forward on every kick, shakes on snares, flashes on the drop's downbeat
      const shake = snare * 0.06;
      ctx.cam.want(V(Math.sin(t * 0.4) * 0.5 + shake * Math.sin(t * 97), 0.35 + Math.cos(t * 0.3) * 0.2 + shake * Math.cos(t * 83), 5 - kick * 0.6), V(0, 0, -30), 52 + kick * 5, 8);
      if (info.k < 0.05) ctx.cam.cut();
      if (lead) ctx.light.set(lead[0], lead[1] + 1.2, Math.max(-40, lead[2]) + 2); else ctx.light.set(0, 2, 2);
      const drop = Math.exp(-k / 0.4);
      ctx.bg = new THREE.Color('#07060d').lerp(new THREE.Color('#5a4630'), Math.min(1, drop + 0.5 * allFlare + 0.08 * kick));
      void tk;
    },
    dispose() { mats.forEach(m => m.dispose()); },
  };
}

// ---------------------------------------------------------------- 2. drop 2: a coin per hat on the hoard that breathes
// Pairs: one huge soft breathing heap / many tiny rigid coins, still / moving, rounded mound / sharp glint.
function hoard(ctx, span) {
  // motion: slumber heave (the whole hoard heaves as one mass: rise, hold at the top, sink, over two bars)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(16, 16, 0.2, 64), looks.floor(looks.at(4))); floor.position.y = -0.1; g.add(floor);
  const heap = new THREE.Group(); g.add(heap);
  const RH = 3.3, H0 = 2.0, H1 = 2.8;
  const hats = hits(beat, 'hat', span.t0, span.t1);
  const hAt = n => lerp(H0, H1, n / Math.max(1, hats.length));
  const mound = new THREE.Mesh(geo.sphere(1, 48), looks.basic('#3a260c')); heap.add(mound);
  const surf = (r, h) => h * Math.sqrt(Math.max(0, 1 - (r / RH) * (r / RH)));
  const R = rng(7), coinG = geo.cyl(0.27, 0.27, 0.05, 20);
  const BASE = 300, NF = Math.max(1, hats.length);
  const coins = inst(coinG, looks.mat(looks.at(2)), BASE); heap.add(coins);
  const goldMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const coins2 = inst(coinG, goldMat, 520); heap.add(coins2);
  const gold = new THREE.Color('#e2b445'), tint = new THREE.Color();
  for (let i = 0; i < 520; i++) coins2.setColorAt(i, tint.copy(gold).multiplyScalar(0.45 + R() * 0.75));
  const base = Array.from({ length: BASE + 520 }, () => ({ a: R() * Math.PI * 2, r: RH * Math.sqrt(R()) * 1.02, rx: (R() - 0.5) * 1.2, rz: (R() - 0.5) * 1.2, ry: R() * 6 }));
  const falling = inst(coinG, goldMat, NF); heap.add(falling);
  for (let i = 0; i < NF; i++) falling.setColorAt(i, tint.copy(gold).multiplyScalar(0.8 + R() * 0.45));
  // each bar the coins rain on the other side of the heap
  const fall = hats.map(h => { const side = Math.floor(beat.bar(h)) % 2 ? 1 : -1; return { a: Math.PI / 2 + side * (0.3 + R() * 1.6), r: RH * 0.85 * Math.sqrt(R()), spin: 6 + R() * 8, rx: (R() - 0.5) * 0.9, rz: (R() - 0.5) * 0.9 }; });
  const landY = i => surf(fall[i].r, hAt(i + 1)) + 0.03;
  // a spark where each coin lands
  const ev = hats.map((h, i) => ({ t: h, x: Math.cos(fall[i].a) * fall[i].r, y: landY(i), z: Math.sin(fall[i].a) * fall[i].r, spd: 1.4, up: 1.4, s: 0.8 }));
  const chips = sparks(geo.ico(0.04, 0), looks.basic('#fff1b8'), ev, 3, 0.45, 7); heap.add(chips);
  const scaleG = new THREE.SphereGeometry(0.6, 24, 12);
  const NS = 5, scales = [];
  for (let i = 0; i < NS; i++) { const m = looks.mesh(scaleG, looks.at(5)); m.rotation.order = 'YXZ'; g.add(m); scales.push(m); }
  const glint = new THREE.Group(); g.add(glint);
  const gm = looks.basic('#fff4d0', { transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  glint.add(new THREE.Mesh(geo.box(0.7, 0.025, 0.025), gm), new THREE.Mesh(geo.box(0.025, 0.7, 0.025), gm));
  const BREATH = beat.spb * 8;
  const lastT = span.t1 - beat.spb * 4;
  // inhale (40%), hold (25%), let go (35%); the last bar holds its breath
  const breath = t => { if (t > lastT) return 1; const f = ((t - span.t0) / BREATH) % 1; return f < 0.4 ? easeInOut(f / 0.4) : f < 0.65 ? 1 : 1 - easeInOut((f - 0.65) / 0.35); };
  const scalePos = (i, b) => {
    const a = 0.35 + i * 0.13, r = RH + 0.05 + 0.08 * Math.sin(i * 0.9);
    return [Math.sin(a) * r, -0.06 + 0.1 * b + 0.05 * Math.sin(i * 1.3), Math.cos(a) * r, a];
  };
  return {
    group: g,
    update(t, info) {
      const b = breath(t), hold = t > lastT ? smooth(lastT, span.t1, t) : 0;
      const n = passed(hats, t), H = hAt(n);
      const quake = 0.01 * hold * Math.sin(t * 60);
      heap.scale.set(1 + 0.025 * b + quake, 1 + 0.07 * b + 0.03 * hold, 1 + 0.025 * b - quake);
      mound.scale.set(RH, H, RH); mound.position.y = -0.05;
      for (let i = 0; i < base.length; i++) {
        const c = base[i], x = Math.cos(c.a) * c.r, z = Math.sin(c.a) * c.r, y = surf(c.r, H);
        (i < BASE ? coins : coins2).put(i < BASE ? i : i - BASE, x, y, z, c.rx, c.ry, c.rz, 1);
      }
      coins.done(); coins2.done();
      for (let i = 0; i < hats.length; i++) {
        const age = t - hats[i] + 0.42;
        if (age < 0) { falling.hide(i); continue; }
        const c = fall[i], x = Math.cos(c.a) * c.r, z = Math.sin(c.a) * c.r, yl = landY(i);
        const p = clamp(age / 0.42), a2 = age - 0.42;
        const bounce = a2 > 0 ? 0.14 * Math.exp(-a2 * 12) * Math.abs(Math.sin(a2 * 22)) : 0;
        const y = lerp(7, yl, p * p) + bounce;
        const sp = p < 1 ? c.spin * age : 0;
        // squash flat on landing, then settle
        const sq = a2 > 0 ? 1 - 0.5 * ringOut(a2, 30, 9) : 1;
        falling.put(i, x, y, z, c.rx + sp, sp * 0.3, c.rz, 1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      }
      falling.done();
      chips.update(t);
      scales.forEach((m, i) => {
        const [x, y, z, a] = scalePos(i, b);
        m.position.set(x, y, z);
        m.rotation.set(0.55 + 0.12 * b, a, 0.04 * Math.sin(i));
        m.scale.set(0.8 + 0.04 * b, 0.14, 0.65);
      });
      const f = ((t - span.t0) / BREATH) % 1, gp = clamp((f - 0.36) / 0.3);
      glint.visible = gp > 0 && gp < 1;
      const si = Math.min(NS - 1, Math.floor(gp * NS)), [gx, gy, gz] = scalePos(si + (gp * NS % 1), b);
      glint.position.set(gx, gy + 0.08, gz + 0.05);
      glint.rotation.z = t * 2;
      glint.scale.setScalar(S(Math.sin(gp * Math.PI) * 1.2));
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      const snare = beat.env('snare', t, 0.09), kick = beat.env('kick', t, 0.15);
      const a = 0.55 + info.u * 0.45;
      const sh = 0.05 * snare;
      ctx.cam.want(V(Math.sin(a) * (10.5 - 0.5 * kick) + sh * Math.sin(t * 91), 4.2 + 0.25 * b + sh * Math.cos(t * 77), Math.cos(a) * (10.5 - 0.5 * kick)), V(0, 1.4, 0), 42 - 4 * hold, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(2.5, 7 - 1.2 * b, 5);
      ctx.bg = new THREE.Color('#120a06').multiplyScalar((0.7 + 0.5 * b) * (1 - 0.5 * hold) * (1 + 0.6 * Math.exp(-info.k / 0.3)));
    },
    dispose() { scaleG.dispose(); goldMat.dispose(); },
  };
}

// ---------------------------------------------------------------- Turn: the coat, rippling at the dotted quarter, then slower
// Pairs: rigid (the square name label) / distorted (swelling cloth), one label / many stitches, still / moving.
function coat(ctx, span) {
  // motion: billow (a fold sweeps across the cloth once per dotted quarter, back and forth; the buttons swing after it)
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.2, -7);
  const W = 30, H = 17, NX = 40, NY = 22;
  const pg = new THREE.PlaneGeometry(W, H, NX, NY);
  const pos = pg.attributes.position, rest = Float32Array.from(pos.array);
  const cloth = new THREE.Mesh(pg, looks.mat(looks.at(3)));
  g.add(cloth);
  // a dark veil in front of the cloth: the coat stays a deep, quiet red behind the words
  const veil = new THREE.Mesh(geo.plane(1, 1), looks.basic('#07040a', { transparent: true, opacity: 0.62, depthWrite: false }));
  veil.position.z = 1.9; veil.scale.set(W, H, 1); g.add(veil);
  const label = new THREE.Group(); g.add(label);
  label.add(looks.mesh(geo.rbox(1.9, 0.8, 0.05, 0.03), looks.at(1)));
  const ink = looks.basic('#2a1a14');
  for (const [w, y] of [[1.3, 0.12], [0.8, -0.12]]) { const l = new THREE.Mesh(geo.box(w, 0.05, 0.02), ink); l.position.set(-0.15 + (1.3 - w) * -0.25, y, 0.04); label.add(l); }
  const stitchMat = looks.basic('#d9b58a');
  for (let i = 0; i < 14; i++) {
    const top = i < 7, k = i % 7;
    const st = new THREE.Mesh(geo.box(0.14, 0.03, 0.02), stitchMat); st.position.set(-0.8 + k * 0.27, top ? 0.34 : -0.34, 0.035); label.add(st);
  }
  const buttons = [];
  for (let i = 0; i < 4; i++) {
    const piv = new THREE.Group(); g.add(piv);
    const m = looks.mesh(geo.cyl(0.3, 0.3, 0.12, 24), looks.at(4)); m.rotation.x = Math.PI / 2; m.position.y = -0.25; piv.add(m);
    buttons.push(piv);
  }
  const seam = []; for (let i = 0; i < 16; i++) { const st = new THREE.Mesh(geo.box(0.05, 0.3, 0.03), stitchMat); g.add(st); seam.push(st); }
  const spd = beat.spb * 1.5;                                  // the dotted quarter is the new beat
  const slowAt = span.t0 + (span.t1 - span.t0) * 0.55;
  const pb = t => (Math.min(t, slowAt) - span.t0) / spd + Math.max(0, t - slowAt) / (spd * 1.4);
  const disp = (x, y, ph, sw) => 0.5 * Math.cos(x * 1.05 + 0.5 * Math.sin(y * 0.35))
    + 0.8 * Math.sin(x * 0.35 - ph * Math.PI * 2 / 4 + y * 0.12) * (0.6 + 0.4 * sw)
    + 0.18 * Math.sin(y * 0.9 + ph * 0.7);
  // the fold front: one travelling bump per pulse, sweeping left to right (and back on odd pulses)
  const front = (x, ph) => { const k = Math.floor(ph), f = ph - k, fx = (k % 2 ? 1 : -1) * lerp(-W / 2, W / 2, easeInOut(f)); return 0.9 * pulse(x - fx, 2.2) * (1 - f * 0.6); };
  return {
    group: g,
    update(t, info) {
      ctx.lyricStyle.timeScale = 1.75;
      const ph = pb(t), f = ph - Math.floor(ph);
      const sw = Math.exp(-f * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        pos.array[i * 3 + 2] = (disp(x, y, ph, sw) + front(x, ph)) * (0.5 + 0.5 * clamp((y + H / 2) / H + 0.3));
      }
      pos.needsUpdate = true; pg.computeVertexNormals();
      const z = (x, y) => disp(x, y, ph, sw) + front(x, ph);
      const lx = 5.2, ly = 2.6;
      label.position.set(lx, ly, z(lx, ly) + 0.06);
      label.rotation.set(0, 0, 0);
      // buttons hang from their threads and swing after the fold passes (follow-through)
      const kp = Math.floor(ph), fx = (kp % 2 ? 1 : -1) * lerp(-W / 2, W / 2, 0.5);
      buttons.forEach((m, i) => {
        const x = -5.2, y = 3.2 - i * 2.1;
        m.position.set(x, y + 0.25, z(x, y) + 0.1);
        const since = (f - clamp((x - fx) / W + 0.5)) * spd;
        m.rotation.z = 0.35 * ringOut(Math.max(0, since + 0.2), 7, 1.6) * (kp % 2 ? 1 : -1);
      });
      seam.forEach((m, i) => { const x = -4.4, y = 6 - i * 0.75; m.position.set(x, y, z(x, y) + 0.05); m.visible = cloth.scale.x > 0.2; });
      const q = ctx.quiet;
      const appear = easeOut(clamp(info.k / 2.5)), leave = 1 - easeOut(clamp(info.out * 2.5));
      const vis = S(appear * leave * (1 - q));
      cloth.scale.set(vis, vis, 1); veil.scale.set(W * vis, H * vis, 1);
      buttons.forEach(m => m.scale.setScalar(vis));
      label.scale.setScalar(S(appear * leave * (1 - 0.55 * q)));
      g.position.y = 0.2 - 0.4 * q;
      // the light rides the fold front across the cloth
      ctx.light.set(lerp(-8, 8, (kp % 2 ? 1 - f : f)), 3, -2);
      ctx.bg = new THREE.Color('#0d070a').multiplyScalar(1 - 0.5 * q);
    },
  };
}

// ---------------------------------------------------------------- 3. outro: the candles spiral in as far stars; the box opens
// Pairs: huge box / tiny stars, inside (the box) / outside (the sky), order (the ring) / scatter (the far field).
function farStars(ctx, span) {
  // motion: spiralling in (each star winds in from deep space along a shrinking spiral and lands on its bar)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(12, 12, 0.2, 64), looks.floor(looks.at(4))); floor.position.y = -0.1; g.add(floor);
  const box = goldBox(looks); g.add(box.group);
  box.flames.forEach(f => { f.visible = false; });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(geo.box(BOX.W - 0.3, 0.02, BOX.D - 0.3), glowMat); glow.position.y = BOX.H - 0.05; g.add(glow);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.0, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  beam.position.y = BOX.H + 4.5; g.add(beam);
  const SC = V(0, 7.5, -22), SR = 5.5;
  const stars = [], flares = [], home = [], waves = [], waveMats = [];
  const fm = looks.basic('#fff2cf', { transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + Math.PI / 2;
    const p = V(SC.x + Math.cos(a) * SR, SC.y + Math.sin(a) * SR * 0.55, SC.z + Math.sin(a) * 2); home.push(p);
    const s = new THREE.Group(); g.add(s);
    s.add(new THREE.Mesh(geo.sphere(0.16, 12), looks.basic('#fff8e6')));
    s.add(new THREE.Mesh(geo.sphere(0.45, 12), looks.basic('#ffc46a', { transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending })));
    const fl = new THREE.Group(); s.add(fl);
    fl.add(new THREE.Mesh(geo.box(2.4, 0.04, 0.02), fm), new THREE.Mesh(geo.box(0.04, 2.4, 0.02), fm));
    stars.push(s); flares.push(fl);
    const wm = new THREE.MeshBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const w = new THREE.Mesh(geo.torus(1, 0.04, 48, 6), wm); w.position.copy(p); g.add(w); waves.push(w); waveMats.push(wm);
  }
  const TR = 6;
  const trail = inst(geo.sphere(0.2, 8), looks.basic('#ffd9a0', { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), 10 * TR); g.add(trail);
  const links = [];
  const lm = looks.basic('#8f7a5a', { transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 10; i++) { const l = new THREE.Mesh(geo.cyl(0.025, 0.025, 1, 6), lm); g.add(l); links.push(l); }
  const R = rng(31), FN = 160;
  const field = inst(geo.sphere(0.05, 6), looks.basic('#8c84a8'), FN); g.add(field);
  const fp = Array.from({ length: FN }, () => [(R() - 0.5) * 70, 2 + R() * 26, -30 - R() * 20]);
  for (let i = 0; i < FN; i++) field.put(i, ...fp[i], 0, 0, 0, 0.6 + R()); field.done();
  const b0 = Math.ceil(beat.bar(span.t0)) + 1;
  const arrive = stars.map((_, i) => beat.barTime(b0 + i));
  const openAt = beat.barTime(b0 + 12), openEnd = beat.barTime(b0 + 16);
  const allAt = beat.barTime(b0 + 18);
  const IN = beat.spb * 3;                                       // each spiral takes three beats
  const tmp = new THREE.Vector3(), up = V(0, 1, 0), P = new THREE.Vector3();
  const spiralAt = (i, t) => {
    const a = clamp((t - arrive[i] + IN) / IN), r = (1 - easeOut(a));
    const ang = (i % 2 ? 1 : -1) * r * Math.PI * 5 + i;
    return P.set(home[i].x + Math.cos(ang) * r * 9, home[i].y + Math.sin(ang) * r * 6, home[i].z - r * 50);
  };
  return {
    group: g,
    update(t, info) {
      const hat = beat.env('hat', t, 0.1), kick = beat.env('kick', t, 0.15);
      let landed = 0;
      const together = t > allAt ? 0.5 + 0.5 * Math.cos((t - allAt) / beat.spb * Math.PI) : 0;
      stars.forEach((s, i) => {
        const age = t - arrive[i];
        s.visible = age > -IN;
        s.position.copy(spiralAt(i, t));
        const flash = age > 0 ? Math.exp(-age / 0.6) : 0;
        s.scale.setScalar(S((age < 0 ? 1.3 : spring(age, 20, 6)) * (1 + 0.12 * hat * ((i + Math.floor(t * 8)) % 3 === 0 ? 1 : 0) + 0.3 * together)));
        flares[i].scale.setScalar(S(flash * 1.3 + 0.12 + 0.2 * together));
        flares[i].rotation.z = 0.3 + age * 0.15;
        for (let j = 0; j < TR; j++) {
          const ta = t - (j + 1) * 0.05;
          if (age < 0 && age > -IN && ta > arrive[i] - IN) { const q = spiralAt(i, ta); trail.put(i * TR + j, q.x, q.y, q.z, 0, 0, 0, 1 - j / TR); } else trail.hide(i * TR + j);
        }
        // a shockwave ring off each star as it lands
        const wa = clamp(age / 0.8);
        waves[i].visible = age > 0 && wa < 1;
        waves[i].scale.setScalar(S(0.3 + 2.4 * easeOut(wa)));
        waveMats[i].opacity = 0.8 * (1 - wa);
        if (age > 0) landed = Math.max(landed, flash);
      });
      trail.done();
      links.forEach((l, i) => {
        const a = home[i], b = home[(i + 1) % 10];
        const p = backOut(clamp((t - arrive[(i + 1) % 10]) / (beat.spb * 2)), 2.5);   // elastic snap into place
        l.visible = t > arrive[i] && t > arrive[(i + 1) % 10];
        tmp.copy(b).sub(a);
        const len = tmp.length();
        l.position.copy(a).addScaledVector(tmp, 0.5 * Math.min(1, p));
        l.quaternion.setFromUnitVectors(up, tmp.normalize());
        l.scale.set(1, S(len * Math.min(1.08, p)), 1);
      });
      // the box opens on a spring ("you'll call it new"), wobbling as it settles
      const op = clamp((t - openAt) / (openEnd - openAt));
      const opS = op <= 0 ? 0 : easeInOut(Math.min(1, op / 0.8)) + (op >= 0.8 ? 0.06 * ringOut((op - 0.8) * (openEnd - openAt), 9, 2.5) : 0);
      box.hinge.rotation.x = -1.95 * opS;
      glowMat.opacity = 0.8 * op;
      beam.material.opacity = 0.09 * op * (1 + 0.4 * kick);
      beam.visible = op > 0.01;
      beam.scale.set(1 + 0.15 * kick * op, 1, 1 + 0.15 * kick * op);
      const s = easeOut(info.in) * (1 - easeOut(clamp(info.out * 2.5)));
      g.scale.setScalar(S(s));
      const look = smooth(openAt - beat.spb * 8, openEnd, t);
      ctx.cam.want(V(lerp(0.4, 1.6, look), lerp(1.4, 3.0, look), lerp(10, 9.5, look) - 0.25 * landed), V(0, lerp(4.8, 2.6, look), lerp(-10, -4, look)), lerp(55, 52, look) - 2 * landed, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(lerp(1.5, 0.3, op), lerp(7, 2.6, op), lerp(4, 0.8, op));
      ctx.bg = new THREE.Color('#080812').multiplyScalar(1 + 0.6 * op + 0.8 * landed);
    },
    dispose() { glowMat.dispose(); beam.material.dispose(); beam.geometry.dispose(); waveMats.forEach(m => m.dispose()); },
  };
}

// ---------------------------------------------------------------- Bed: ten far candle-lights on a precessing ring behind the singing
// Pairs: one big faint ring / ten small hard lights, order (the ring) / scatter (the sparks it throws in the chorus).
// verse: slow, sparse, dim · build-up: the ring tightens, rises and spins up · chorus: full precession, kick pulses, spoke bursts.
function candleRing(ctx, span) {
  // motion: gyroscope precession (ten lights circle a ring whose axis wobbles like a spinning top)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, -11);
  const tilt = new THREE.Group(); g.add(tilt);
  const ring = new THREE.Mesh(geo.torus(1, 0.012, 96, 4), looks.basic('#6b5638'));
  tilt.add(ring);
  const N = 10;
  const lamps = inst(geo.sphere(0.13, 12), looks.basic('#ffe2a0'), N); tilt.add(lamps);
  const halos = inst(geo.sphere(0.26, 12), looks.basic('#ffb45c', { transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }), N); tilt.add(halos);
  const spokes = inst(geo.box(0.03, 1, 0.03), looks.basic('#fff0c8', { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }), N); tilt.add(spokes);
  const lineT = song.lines.map(l => l.t);
  const modeOf = new Map();                                     // the mode seen for each line (memo of a fact, for blends)
  const W = { verse: [0, 0, 0], pre: [1, 0, 0], hook: [0, 1, 0], turn: [0, 0, 0], small: [0, 0, 1] };
  return {
    group: g,
    update(t) {
      const st = ctx.lyricState || {};
      const li = st.line ?? -1;
      if (li >= 0 && st.mode) modeOf.set(li, st.mode);
      const cur = W[st.mode] || [0, 0, 0], prev = W[modeOf.get(li - 1)] || cur;
      const blend = li >= 0 ? smooth(lineT[li], lineT[li] + 0.8, t) : 1;
      const pre = lerp(prev[0], cur[0], blend), hook = lerp(prev[1], cur[1], blend);
      const lineU = li >= 0 ? clamp((t - lineT[li]) / Math.max(0.5, (lineT[li + 1] ?? lineT[li] + 4) - lineT[li])) : 0;
      const room = bedRoom(ctx, t) * (1 - ctx.quiet) * (st.mode ? 1 : 0.6);
      g.visible = room > 0.01;
      if (!g.visible) return;
      const kick = beat.env('kick', t, 0.16), snare = beat.env('snare', t, 0.1), hat = beat.env('hat', t, 0.07);
      // radius tightens through the build-up, opens wide for the chorus
      const r = lerp(lerp(7.5, 7.5 - 3 * lineU, pre), 8.5 + 0.6 * kick, hook);
      const spin = t * lerp(0.08, 0.3, pre) + hook * t * 0.45;
      const prec = lerp(0.12, 0.2, pre) + hook * (0.35 + 0.1 * snare);
      tilt.rotation.set(1.15 + Math.sin(t * 0.4) * prec, Math.cos(t * 0.4) * prec, 0);
      g.position.y = lerp(-1.5, -0.5 + 1.2 * lineU, pre) + hook * 0.4 - 0.6 * (1 - pre - hook);
      ring.scale.set(r, r, r * (1 + 2 * snare * hook));
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2 + spin;
        const on = 1 - (1 - pre - hook) * (i % 3 ? 0.75 : 0);      // the verse lights only every third lamp brightly
        const sz = (0.5 + 0.5 * on) * (1 + hook * 0.9 * kick + pre * 0.4 * hat);
        lamps.put(i, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 0, S(sz * room));
        halos.put(i, Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 0, S(sz * room * (1 + 0.5 * hook * kick)));
        const sl = hook * kick * r;                                    // spokes burst from the centre on chorus kicks
        spokes.put(i, Math.cos(a) * sl / 2, Math.sin(a) * sl / 2, 0, 0, 0, a - Math.PI / 2, 1, S(sl), 1);
      }
      lamps.done(); halos.done(); spokes.done();
      g.scale.setScalar(S(easeOut(room)));
    },
  };
}

export default {
  stretches: ['giftBox', 'lateLight', 'hoard', 'farStars'],
  turn: 'coat',
  bed: 'candleRing',
  scenes: { giftBox, lateLight, hoard, coat, farStars, candleRing },
  motif: ctx => {
    const b = goldBox(ctx.looks, { cake: false });
    b.hinge.rotation.x = -0.35;
    b.group.scale.setScalar(0.5);
    const o = new THREE.Group(); b.group.position.y = -0.33; o.add(b.group);
    return o;
  },
};

// 9. Nobody's Coming: the gate and the held-out hands; the cavalry that never arrives; the lifeboat of small lights;
// every song's motif set free; the wyrm turning under the town; and at the end one small thing pulsing, and one light.
// Stretches: 0 intro (the gate, the hands, the empty horizon) · 1 the cavalry (dust that swells and never comes; ladders into air)
//            · 2 the lifeboat (small lights in rows become a boat, and the boat comes apart)
//            · 3 the finale (the motifs gather in orbit, then each goes its own way under its own light; dark shapes pass high)
//            · 4 outro (the pulse alone; on the chime, one light).
// Turn: the harmonic series (a ladder with rungs at 1/n, the ground swelling as something turns, a bicycle for one riding off).
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => lastIndex(times, t + 1e-9) + 1;
const out1 = info => Math.max(0.001, 1 - easeOut(clamp(info.out * 2.5)));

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

// ---------------------------------------------------------------- hands: forearm, mitten palm and thumb, as three instanced parts
function handCrowd(looks, n, mat) {
  const arm = inst(geo.cyl(0.07, 0.085, 1.0, 10), mat, n);
  const palm = inst(geo.sphere(0.5, 16), mat, n);
  const thumb = inst(geo.capsule(0.045, 0.13), mat, n);
  const rig = new THREE.Object3D();
  const a = new THREE.Object3D(); a.position.y = 0.5; rig.add(a);
  const p = new THREE.Object3D(); p.position.y = 1.2; p.scale.set(0.3, 0.42, 0.1); rig.add(p);
  const th = new THREE.Object3D(); th.position.set(0.17, 1.1, 0.02); th.rotation.z = -0.7; rig.add(th);
  return {
    meshes: [arm, palm, thumb],
    put(i, x, y, z, rx, ry, rz, s, open = 1) {
      rig.position.set(x, y, z); rig.rotation.set(rx, ry, rz); rig.scale.setScalar(Math.max(0.0001, s));
      th.rotation.z = -0.25 - 0.6 * open;
      const shut = 1 - clamp(open);                                     // a closing mitten: shorter, rounder, curled forward
      p.scale.set(0.3, 0.42 * (1 - 0.35 * shut), 0.1 * (1 + 1.2 * shut)); p.rotation.x = -0.6 * shut;
      rig.updateMatrixWorld(true);
      arm.setMatrixAt(i, a.matrixWorld); palm.setMatrixAt(i, p.matrixWorld); thumb.setMatrixAt(i, th.matrixWorld);
    },
    done() { arm.instanceMatrix.needsUpdate = true; palm.instanceMatrix.needsUpdate = true; thumb.instanceMatrix.needsUpdate = true; },
  };
}

// ---------------------------------------------------------------- the gate: two square posts, an arch, bars
function gate(looks, id, idBars, w = 4.8, h = 5) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const p = looks.mesh(geo.rbox(0.6, h, 0.6, 0.05), id); p.position.set(sx * w / 2, h / 2, 0); g.add(p);
    const cap = looks.mesh(geo.cone(0.42, 0.7, 4), id); cap.position.set(sx * w / 2, h + 0.35, 0); cap.rotation.y = Math.PI / 4; g.add(cap);
  }
  const arch = looks.mesh(geo.torus(w / 2, 0.12, 48, 10, Math.PI), idBars); arch.position.y = h - 0.6; g.add(arch);
  const NB = 9;
  for (let i = 0; i < NB; i++) {
    const x = (i - (NB - 1) / 2) * (w / (NB + 1));
    const top = h - 0.6 + Math.sqrt(Math.max(0, (w / 2) ** 2 - x * x));
    const b = looks.mesh(geo.cyl(0.045, 0.045, top - 0.1, 8), idBars); b.position.set(x, (top - 0.1) / 2 + 0.1, 0); g.add(b);
    const spike = looks.mesh(geo.cone(0.09, 0.3, 6), idBars); spike.position.set(x, top + 0.05, 0); g.add(spike);
  }
  for (const y of [0.5, 2.6]) { const r = looks.mesh(geo.box(w, 0.1, 0.1), idBars); r.position.y = y; g.add(r); }
  return g;
}

// a ladder of the given height: two rails and rungs (rungs as one instanced mesh); returns {group, rails, rungs}
function ladder(looks, id, H, n, mat) {
  const g = new THREE.Group();
  const rails = [-0.45, 0.45].map(x => { const r = looks.mesh(geo.box(0.09, 1, 0.09), id); r.position.x = x; g.add(r); return r; });
  const rungs = inst(geo.cyl(0.04, 0.04, 0.9, 8), mat, n); g.add(rungs);
  return { group: g, rails, rungs };
}

// a bicycle for one: two wheels, a frame, a saddle, a lamp; faces +x
function bicycle(looks, id, idFrame) {
  const g = new THREE.Group();
  const wheels = [-0.55, 0.55].map(x => {
    const w = new THREE.Group(); w.position.set(x, 0.35, 0); g.add(w);
    w.add(looks.mesh(geo.torus(0.33, 0.035, 32, 8), id));
    for (let k = 0; k < 3; k++) { const s = looks.mesh(geo.box(0.02, 0.64, 0.02), idFrame); s.rotation.z = k * Math.PI / 3; w.add(s); }
    return w;
  });
  const bar = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const m = looks.mesh(geo.cyl(0.03, 0.03, 1, 8), idFrame);
    m.scale.y = len; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.rotation.z = Math.atan2(x0 - x1, y1 - y0); g.add(m);
  };
  bar(-0.55, 0.35, -0.05, 0.4); bar(-0.05, 0.4, 0.45, 0.82); bar(-0.55, 0.35, -0.15, 0.85); bar(-0.15, 0.85, 0.45, 0.82);
  bar(-0.05, 0.4, -0.15, 0.85); bar(0.55, 0.35, 0.45, 0.95);
  const seat = looks.mesh(geo.capsule(0.05, 0.14), idFrame); seat.rotation.z = Math.PI / 2; seat.position.set(-0.17, 0.92, 0); g.add(seat);
  const hb = looks.mesh(geo.cyl(0.025, 0.025, 0.4, 8), idFrame); hb.rotation.x = Math.PI / 2; hb.position.set(0.45, 0.97, 0); g.add(hb);
  const lamp = new THREE.Mesh(geo.sphere(0.06, 10), looks.basic('#fff2c4')); lamp.position.set(0.55, 0.85, 0); g.add(lamp);
  const beam = new THREE.Mesh(geo.sphere(0.22, 12), looks.basic('#fff2c4', { transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.copy(lamp.position); g.add(beam);
  return { group: g, wheels };
}

// ---------------------------------------------------------------- 0. intro: the gate, rows of hands held out, an empty horizon
function gateIntro(ctx, span) {
  // motion: clutching canon (each row of hands opens and closes on the beat, a beat behind the row in front of it; it grips harder each bar)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(400, 400), looks.basic('#15161f')); ground.rotation.x = -Math.PI / 2; g.add(ground);
  const horizon = new THREE.Mesh(geo.box(500, 0.25, 0.2), looks.basic('#f1d6a8')); horizon.position.set(0, 0.1, -150); g.add(horizon);
  const gt = gate(looks, looks.at(2), looks.signature);
  gt.position.z = -5; g.add(gt);
  const ROWS = 7, PER = 13, N = ROWS * PER;
  const hands = handCrowd(looks, N, looks.mat(looks.at(2)));
  hands.meshes.forEach(m => g.add(m));
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const R = rng(91);
  const hs = Array.from({ length: N }, (_, i) => {
    const r = Math.floor(i / PER), c = i % PER;
    return { r, x: (c - (PER - 1) / 2) * 0.8 + (R() - 0.5) * 0.3 + (r % 2) * 0.4, z: 4.2 - r * 0.95 + (R() - 0.5) * 0.3, s: 0.8 + R() * 0.3, ph: R() * 6, lean: (R() - 0.5) * 0.3 };
  });
  const rowAt = r => kicks[Math.min(kicks.length - 1, 2 + (ROWS - 1 - r) * 2)] ?? span.t0 + r;   // the front row last, nearest us
  const rowDust = rings(Array.from({ length: ROWS }, (_, r) => ({ t: rowAt(r) + 0.1, x: 0, y: 0.02, z: 4.2 - r * 0.95, s: 1 })).sort((a, b) => a.t - b.t), '#b9c8ff', { life: 0.6, r1: 6, K: 2, opacity: 0.35 });
  g.add(rowDust);
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const lastBar = span.t1 - beat.spb * 4;
  const glint = sparks([{ t: lastBar + beat.spb * 3, x: 0, y: 5.6, z: -4.8, s: 1.4 }], looks.basic('#fff3d0'), { n: 24, life: 0.9, speed: 3, grav: -2, size: 0.07, K: 1 }); g.add(glint);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.2), out = out1(info);
      const barF = beat.bar(t) - beat.bar(span.t0);
      const amp = 0.05 + 0.025 * Math.min(4, Math.floor(barF));            // the swing widens bar by bar
      const reach = smooth(lastBar, lastBar + beat.spb * 2, t);             // last bar: every arm reaches and holds
      hs.forEach((h, i) => {
        const a = t - rowAt(h.r), p = clamp(a / 0.6);
        const e = spring(a, 1.4, 5);                                         // up with an overshoot that settles
        // the clutch: each row closes its hands on a beat, one beat behind the row in front, and opens again
        const bph = beat.beat(t) - (ROWS - 1 - h.r);
        const grip = Math.exp(-(((bph % 1) + 1) % 1) * beat.spb / 0.12) * (amp * 8) * (1 - reach);
        const sway = Math.sin(t * 1.3 + h.ph) * 0.04;
        hands.put(i, h.x, -1.3 + e * 1.0 + kick * 0.05 * p + grip * 0.06, h.z, -0.55 * e - 0.35 * reach + sway - grip * 0.12, 0, h.lean + sway, h.s * Math.max(0.001, Math.min(1.1, e)) * out, p * (1 - Math.min(1, grip)) + reach);
      });
      hands.done();
      rowDust.update(t); glint.update(t);
      // the gate shudders on the snares and holds still otherwise
      const ls = beat.last('snare', t), shud = ls && ls.t >= span.t0 ? wobble(t - ls.t, 7, 10) : 0;
      gt.scale.setScalar(out);
      gt.rotation.z = shud * 0.012;
      const u = info.u;
      const tgt = V(0, 2.0, -20);
      ctx.cam.want(V(0.4, lerp(1.2, 1.6, u), lerp(9.5, 8.3, u) - 0.25 * reach).lerp(tgt, 0.012 * kick), tgt, 50, 3);
      if (info.k < 0.05) ctx.cam.cut();
      const bar = Math.floor(beat.bar(t)), flash = bar % 4 === 0 ? Math.exp(-(t - beat.barTime(bar)) / 0.25) : 0;
      ctx.light.set(Math.sin(t * 0.5) * 4, 6 + 3 * flash, -30);
      ctx.bg = new THREE.Color('#121522').lerp(new THREE.Color('#2c3150'), flash * 0.6 + reach * 0.2);
      horizon.scale.y = 1 + kick * 0.9 + reach * 2;
    },
    dispose() { rowDust.free(); },
  };
}

// ---------------------------------------------------------------- 1. the cavalry: dust on the horizon, ladders into air
function cavalry(ctx, span) {
  // motion: convection roll (each kick rolls up through the dust cloud puff by puff, surging every fourth bar; it never comes nearer)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(400, 400), looks.basic('#15161f')); ground.rotation.x = -Math.PI / 2; g.add(ground);
  // the dust cloud: soft and huge, it swells on every kick and never gets any nearer
  const NP = 70, R = rng(51);
  // billowing cumulus in dust colours (gallery Cloud surfaces), sunlit tops, the dark base kicked up off the road
  const dustCloud = looks.tuned('cumulus-billow', { uSun: '#a88a74', uShade: '#3d3139', uSky: '#1a1620', uScale: 0.5, uCover: 1.0, uDepth: 0.4, uLining: 1.4, uDrift: 1.6 });
  const puffs = inst(geo.sphere(1, 24), dustCloud, NP); g.add(puffs);
  const pf = Array.from({ length: NP }, () => ({ x: (R() - 0.5) * 34, y: Math.pow(R(), 1.6) * 8, z: (R() - 0.5) * 8, s: 2 + R() * 3.4, ph: R() * 6 }));
  const CLOUD = V(3, 0.5, -70);
  // ladders: thin, rigid, still, each ending in air
  const LS = [[-5.2, -6, 16], [-1.4, -13, 22], [2.8, -5, 13], [6.5, -16, 24], [-8.5, -17, 19]];
  const rungMat = looks.mat(looks.at(1));
  const lads = LS.map(([x, z, n], i) => {
    const l = ladder(looks, looks.at(1), 0, n, rungMat);
    l.group.position.set(x, 0, z); l.group.rotation.y = (i - 2) * 0.12; g.add(l.group);
    return { ...l, n, i };
  });
  const hands = handCrowd(looks, 15, looks.basic('#07080c'));
  hands.meshes.forEach(m => g.add(m));
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = hits(beat, 'snare', span.t0, span.t1);
  const GAP = 0.42;
  // a spark where each new rung snaps on (the nearest ladder only, so it reads)
  const rungEv = snares.map((x, k) => { const l = lads[k % 3 === 0 ? 0 : 2]; const have = Math.min(l.n, Math.floor((k + 1) * 0.9) + 3 + l.i); return { t: x, x: l.group.position.x, y: 0.3 + (have - 1) * GAP, z: l.group.position.z + 0.2, s: 0.6 }; });
  const rungSp = sparks(rungEv, looks.basic('#e8eeff'), { n: 6, life: 0.35, speed: 2, grav: -6, size: 0.05, K: 3 }); g.add(rungSp);
  // dust kicked up at the cloud's foot on every kick
  const kickEv = kicks.map((x, k) => ({ t: x, x: CLOUD.x + (hash(k * 3.3) - 0.5) * 20, y: 0.5, z: CLOUD.z + 4, s: 2.5 }));
  const kickDust = sparks(kickEv, looks.mat(looks.at(4)), { gm: geo.sphere(1, 8), n: 6, life: 0.9, speed: 3, grav: -3, up: 0.6, size: 0.9, K: 3 }); g.add(kickDust);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.25), out = out1(info);
      const grow = 0.75 + 0.25 * smooth(span.t0, span.t1, t);
      const bar = Math.floor(beat.bar(t)), surge = bar % 4 === 3 ? smooth(beat.barTime(bar), beat.barTime(bar + 1), t) : 0;
      const lastBar = smooth(span.t1 - beat.spb * 4, span.t1, t);
      const breath = 1 + 0.32 * kick + 0.35 * surge + 0.5 * lastBar;
      rungSp.update(t); kickDust.update(t);
      for (let i = 0; i < NP; i++) {
        const p = pf[i];
        const a = t * 0.15 + p.ph, ch = Math.sin(t * 0.7 + p.ph);
        // each puff inflates a beat behind the one below it, so the swell rolls up through the cloud
        const lag = beat.env('kick', t - p.y * 0.03, 0.3);
        const s = p.s * grow * (breath + 0.2 * lag) * (1 + 0.1 * ch) * out * easeOut(info.in);
        puffs.put(i, CLOUD.x + p.x * (1 + 0.1 * surge) + Math.cos(a) * 0.6, CLOUD.y + p.y * (1 + 0.15 * kick + 0.2 * surge), CLOUD.z + p.z + Math.sin(a) * 0.6, 0, 0, 0, s * 1.3, s * (0.8 + 0.25 * lag), s);
      }
      puffs.done();
      // a rung for every snare, climbing; the rails stop just above the last rung, in air
      const sn = passed(snares, t);
      lads.forEach(l => {
        const have = Math.min(l.n, Math.floor(sn * 0.9) + 3 + l.i);
        const newest = have - 1, lsn = sn > 0 ? snares[sn - 1] : -9;
        for (let k = 0; k < l.n; k++) {
          // the newest rung snaps on: stretched wide, then springs to size
          const sk = k === newest ? lerp(1.6, 1, spring(t - lsn, 2.5, 9)) : 1;
          if (k < have) l.rungs.put(k, 0, 0.3 + k * GAP, 0, 0, 0, Math.PI / 2, 1, sk, 1); else l.rungs.hide(k);
        }
        l.rungs.done();
        const top = 0.3 + (have - 1) * GAP + 0.25;
        l.rails.forEach(r => { r.scale.y = top; r.position.y = top / 2; });
        l.group.scale.setScalar(out);
      });
      for (let i = 0; i < 15; i++) {
        const x = (i - 7) * 0.9 + (hash(i) - 0.5) * 0.3;
        // they lean toward the cloud on each surge and sway back after it
        hands.put(i, x, -0.55 + Math.sin(t * 1.1 + i) * 0.04, 5.2 + hash(i * 3) * 0.4, -0.45 - 0.25 * surge - 0.3 * lastBar, 0, (hash(i * 7) - 0.5) * 0.3 + wobble(t - (beat.last('kick', t)?.t ?? -9), 1.5, 3) * 0.06, 0.95 * out, 1);
      }
      hands.done();
      const u = info.u;
      const tgt = V(0, lerp(3.4, 4.4, u), -30);
      ctx.cam.want(V(lerp(-0.5, 0.5, u), 1.0, lerp(10, 9, u)).lerp(tgt, 0.01 * kick + 0.03 * lastBar), tgt, 54 - 4 * lastBar, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-6 + 8 * surge, 8, -40);
      ctx.bg = new THREE.Color('#1a1620');
    },
  };
}

// ---------------------------------------------------------------- 2. small lights in rows become a lifeboat, and the boat comes apart
function lifeboat(ctx, span) {
  // motion: murmuration (the small lights wheel together as one flock into a hull, then scatter)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const sea = new THREE.Mesh(geo.plane(300, 300), looks.basic('#0a0f1e')); sea.rotation.x = -Math.PI / 2; g.add(sea);
  const ROWS = 9, PER = 20, N = ROWS * PER;
  const dots = inst(geo.sphere(0.06, 10), looks.basic('#ffe2a8'), N);
  const halos = inst(geo.sphere(0.17, 10), looks.basic('#ffb85c', { transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }), N);
  const ghosts = inst(geo.sphere(0.045, 6), looks.basic('#ffcf8a', { transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }), N * 2);
  g.add(dots, halos, ghosts);
  // the boat they make: a hull of points, pointed at both ends
  const BOAT = V(0, 1.1, -5), L = 7, W = 1.5, D = 1.1;
  const R = rng(33);
  const pts = [];
  for (let i = 0; i < N; i++) {
    const along = (i % PER) / (PER - 1), ring = Math.floor(i / PER) / (ROWS - 1);
    const x = (along - 0.5) * L;
    const w = W * Math.pow(Math.max(0, 1 - Math.pow(2 * along - 1, 2)), 0.6);
    const th = ring * Math.PI;
    pts.push({
      boat: V(x, -D * Math.sin(th) * (0.3 + 0.7 * w / W) + Math.pow(Math.abs(2 * along - 1), 3) * 0.6, Math.cos(th) * w),
      row: V((along - 0.5) * 13 + (Math.floor(i / PER) % 2) * 0.3, 0.55, -0.5 - ring * (ROWS - 1) * 1.1),
      gather: hash(i * 1.7), wheel: (hash(i * 9.1) - 0.5) * 2, drift: V((R() - 0.5) * 2, 1 + R() * 2, (R() - 0.5) * 2).normalize(), ph: R() * 6,
    });
  }
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const bar = beat.spb * 4;
  const rowOn = r => kicks[Math.min(kicks.length - 1, r)] ?? span.t0 + r * 0.5;
  const g0 = span.t0 + bar * 2.6, g1 = span.t0 + bar * 5.0, d0 = span.t0 + bar * 6.0;
  const P = V(0, 0, 0), Q = V(0, 0, 0);
  const splash = rings(kicks.map((x, k) => ({ t: x, x: (hash(k * 2.3) - 0.5) * 12, y: 0.03, z: -1 - hash(k * 4.1) * 9, s: 0.6 })), '#ffd9a0', { life: 0.7, r1: 1.8, K: 4, opacity: 0.4 });
  const gone = sparks([{ t: d0, x: BOAT.x, y: BOAT.y, z: BOAT.z, s: 2 }], looks.basic('#ffe6b8'), { n: 30, life: 1.4, speed: 3, grav: 0.5, up: 0.3, size: 0.06, K: 1 });
  g.add(splash, gone);
  // one light's place at time t (used for the light and its trail)
  const where = (i, t, out) => {
    const p = pts[i], r = Math.floor(i / PER);
    const kick = beat.env('kick', t, 0.2);
    const lk = beat.last('kick', t), rock = lk ? wobble(t - lk.t, 1.2, 2.5) : 0;
    const roll = Math.sin(t * 1.4) * 0.08 + rock * 0.1, heave = kick * 0.08;
    const on = easeOut(clamp((t - rowOn(r)) / 0.4));
    P.copy(p.row); P.y += Math.sin(t * 2 + p.ph) * 0.08 + 0.35 * wobble(t - rowOn(r), 1.5, 5);   // each row pops up as it lights
    Q.copy(p.boat);
    const y = Q.y * Math.cos(roll) - Q.z * Math.sin(roll), z = Q.y * Math.sin(roll) + Q.z * Math.cos(roll);
    Q.set(Q.x + BOAT.x, y + BOAT.y + heave, z + BOAT.z);
    const ts = lerp(g0, g1 - 1.6, p.gather);
    const gk = easeInOut(clamp((t - ts) / 1.6));
    P.lerp(Q, gk);
    // the wheel: on the way in, every light loops wide around the flock's centre
    const w = Math.sin(Math.PI * gk);
    P.x += Math.cos(gk * Math.PI * 2 + p.wheel) * w * 2.2 * p.wheel;
    P.y += w * (1.2 + Math.sin(gk * Math.PI * 4 + p.wheel) * 0.6);
    P.z += Math.sin(gk * Math.PI * 2 + p.wheel) * w * 1.6;
    const ds = d0 + p.gather * bar * 1.6;
    const dk = clamp((t - ds) / 2.8);
    P.addScaledVector(p.drift, easeIn(dk) * 5);
    return on * (1 - easeIn(dk)) * out;
  };
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.2), out = out1(info);
      splash.update(t); gone.update(t);
      for (let i = 0; i < N; i++) {
        // the trail: two fainter copies of each light where it was a moment ago
        for (let k = 1; k <= 2; k++) {
          const sk = where(i, t - k * 0.07, out);
          if (sk > 0.002) ghosts.put(i * 2 + k - 1, P.x, P.y, P.z, 0, 0, 0, sk * (1 - k * 0.3)); else ghosts.hide(i * 2 + k - 1);
        }
        const s0 = where(i, t, out) * (1 + 0.4 * kick);
        if (s0 <= 0.002) { dots.hide(i); halos.hide(i); continue; }
        dots.put(i, P.x, P.y, P.z, 0, 0, 0, s0);
        halos.put(i, P.x, P.y, P.z, 0, 0, 0, s0 * (1 + 0.5 * kick));
      }
      ghosts.done();
      dots.done(); halos.done();
      const u = info.u;
      ctx.cam.want(V(lerp(5, 3.5, u), lerp(5.2, 3.6, u), lerp(8, 6.5, u)), V(0, 0.6, -5.2), 48, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-4, 7, 2);
      ctx.bg = new THREE.Color('#0a0d18');
    },
  };
}

// ---------------------------------------------------------------- the finale's helpers
// a fallback motif for a song whose module has none: a small light in a ring (built once, at scene creation)
function fallbackMotif(looks, i) {
  const g = new THREE.Group();
  const ring = looks.mesh(geo.torus(0.6, 0.09, 48, 10), looks.at(i)); g.add(ring);
  const core = looks.mesh(geo.ico(0.36, 0), looks.at(i + 3)); g.add(core);
  const pin = looks.mesh(geo.cone(0.12, 0.5, 6), looks.at(i)); pin.position.y = 0.75; g.add(pin);
  return g;
}
// centre an object and scale it to about `size` units; returns a holder group
function fit(obj, size = 1.5) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const holder = new THREE.Group();
  if (box.isEmpty()) { holder.add(obj); return holder; }
  const s = box.getSize(V(0, 0, 0)), c = box.getCenter(V(0, 0, 0));
  obj.position.sub(c);
  holder.add(obj);
  holder.scale.setScalar(size / (Math.max(s.x, s.y, s.z) || 1));
  return holder;
}
// a long dark shape: smooth, thicker in the middle, tapering both ways; it occludes, it is never a creature
function darkBand(len = 60, thick = 6) {
  const s = new THREE.Shape();
  const n = 32;
  for (let i = 0; i <= n; i++) { const u = i / n, x = (u - 0.5) * len, y = Math.sin(u * Math.PI) ** 0.8 * thick / 2 + Math.sin(u * 7) * 0.4; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const u = i / n, x = (u - 0.5) * len, y = -(Math.sin(u * Math.PI) ** 1.2) * thick / 2; s.lineTo(x, y); }
  return new THREE.ShapeGeometry(s, 4);
}

// ---------------------------------------------------------------- 3. the finale: every motif in orbit, then each set free
function release(ctx, span) {
  // motion: assembly and dispersal (nine different entrances into one ring, nine different exits; the ring's tilt steps round every four bars)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const bar = beat.spb * 4;
  const B = t => (t - span.t0) / bar;
  // stars: a still field of many tiny lights
  const NS = 520, R = rng(909);
  const stars = inst(geo.sphere(0.1, 6), looks.basic('#ffffff'), NS);
  const col = new THREE.Color();
  for (let i = 0; i < NS; i++) {
    const a = R() * Math.PI * 2, e = -0.7 + R() * 2.2, r = 80 + R() * 30;
    const s = 0.6 + R() * 1.8;
    stars.put(i, Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r - 6, Math.sin(a) * Math.cos(e) * r, 0, 0, 0, s);
    stars.setColorAt(i, col.setHSL(0.58 + R() * 0.12, 0.4, 0.75 + R() * 0.25));
  }
  stars.done();
  const sky = new THREE.Group(); sky.add(stars); g.add(sky);
  // the motifs: every song's own object, or a fallback built here, once
  const mods = ctx.modules || [];
  const motifs = [];
  for (let i = 0; i < 9; i++) {
    let obj = null;
    try { obj = mods[i]?.motif?.(ctx) || null; } catch (err) { console.warn('motif', i + 1, err); obj = null; }
    if (!obj) obj = fallbackMotif(looks, i);
    const slot = new THREE.Group(); slot.add(fit(obj, 1.5)); g.add(slot);
    motifs.push(slot);
  }
  const n = motifs.length;
  // each one's own light: a beam from above and a halo, in its own colour
  const HUES = ['#ffd9a0', '#a8d8ff', '#ffb3c8', '#c8ffb0', '#ffe680', '#b8b0ff', '#80fff0', '#ffa070', '#fff4e0'];
  const beams = motifs.map((_, i) => {
    const m = new THREE.Mesh(geo.cyl(0.25, 1.4, 7, 24, true), looks.basic(HUES[i % HUES.length], { transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    g.add(m); return m;
  });
  const halos = motifs.map((_, i) => {
    const m = new THREE.Mesh(geo.sphere(1.2, 16), looks.basic(HUES[i % HUES.length], { transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(m); return m;
  });
  // the orbit itself, a thin ring of light while they keep it
  const path = new THREE.Mesh(geo.torus(4.6, 0.025, 128, 6), looks.basic('#cfe0ff', { transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  path.rotation.x = Math.PI / 2 - Math.atan2(0.9, 4.6); path.position.y = 1.8; g.add(path);
  // the seed left at the end: one small sphere, pulsing on the kick alone
  const seed = looks.mesh(geo.sphere(0.3, 32), looks.signature); g.add(seed);
  // the dark shapes that pass high, at the edges, and never come down
  const bandG = darkBand(110, 16);
  const black = looks.basic('#020205', { side: THREE.DoubleSide });
  const PASSES = [{ b0: 11, b1: 19, y: 30, z: -60, dir: 1, rz: 0.12 }, { b0: 21, b1: 28, y: 34, z: -70, dir: -1, rz: -0.08 }, { b0: 28.5, b1: 34, y: 27, z: -55, dir: 1, rz: 0.2 }];
  const bands = PASSES.map(() => { const m = new THREE.Mesh(bandG, black); g.add(m); return m; });
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const lastKick = kicks.length ? kicks[kicks.length - 1] : span.t1;
  // kick-alone: the last run of kicks with nothing else under them
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const hats = hits(beat, 'hat', span.t0, span.t1);
  const lastOther = Math.max(snares.length ? snares[snares.length - 1] : 0, hats.length ? hats[hats.length - 1] : 0);
  const alone = lastOther > span.t0 ? lastOther + 0.3 : span.t0 + bar * 33;
  const ARRIVE = i => i * 1.0, LEAVE = i => 18 + i * 1.0;
  const UP = V(0, 1, 0), FLAT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  // the ring's tilt: its axis turns a step every four bars (precession), easing between steps
  const tiltQ = (t, q = new THREE.Quaternion()) => {
    const b = B(t), phi = 0.55 * (Math.floor(b / 4) + smooth(3.3, 4, ((b % 4) + 4) % 4));
    return q.setFromAxisAngle(V(Math.cos(phi), 0, Math.sin(phi)), 0.22);
  };
  const ORBIT = (i, t) => {
    const th = i / n * Math.PI * 2 + (t - span.t0) * 0.32;
    return V(Math.cos(th) * 4.6, 0, Math.sin(th) * 4.6).applyQuaternion(tiltQ(t)).add(V(0, 1.8, 0));
  };
  const dirs = motifs.map((_, i) => {
    const a = i / n * Math.PI * 2 + 0.6;
    return V(Math.cos(a), 0.55 + hash(i * 5.1) * 0.6, Math.sin(a) - 0.6).normalize();
  });
  const sides = dirs.map(d => V(-d.z, 0, d.x).normalize());
  const bounce = x => { const n1 = 7.5625, d1 = 2.75; x = clamp(x); if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75; if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375; return n1 * (x -= 2.625 / d1) * x + 0.984375; };
  // each motif's own arrival (a: 0..1 over the bar it comes in) as an offset from its slot, a scale and a spin
  const arrive = (i, a, sec) => {
    const e = clamp(a), d = dirs[i], o = V(0, 0, 0);
    let sc = easeOut(clamp(a * 4)), spin = 0;
    switch (i % 9) {
      case 0: { const r = 14 * (1 - easeOut(e)), an = e * Math.PI * 4; o.set(Math.cos(an) * r, (1 - e) * 4, Math.sin(an) * r); spin = (1 - e) * 8; break; }   // spiral in
      case 1: o.set(0, 12 * (1 - bounce(e)), 0); break;                                                                                                   // drop and bounce
      case 2: o.copy(d).multiplyScalar(-30 * (1 - backOut(e, 3.5))); break;                                                                               // slingshot past, and back
      case 3: sc = e >= 1 ? 1 : Math.max(0, 1 - Math.exp(-6 * e) * Math.cos(e * 14)); spin = (1 - e) * Math.PI * 3; break;                              // unfold on a spring
      case 4: o.copy(d).multiplyScalar(-25 * (1 - easeOut(e))); spin = (1 - e) * 14; break;                                                              // tumble in
      case 5: o.set(-34 * (1 - easeIn(e)) * (e < 1 ? 1 : 0), 0, 0); break;                                                                               // zip, fast at the end
      case 6: o.set(0, -10 * (1 - easeOut(e)) + wobble(sec, 2, 4) * 0.5, 0); break;                                                                      // rise from below
      case 7: { const an = (1 - easeOut(e)) * Math.PI * 1.5; o.set(Math.sin(an) * 10, 2 * Math.sin(an), (1 - Math.cos(an)) * 7); break; }                // boomerang round
      default: sc = e >= 1 ? 1 : (hash(Math.floor(sec * 18)) > 0.45 ? e : 0.15 * e);                                                                    // flicker into being
    }
    return { o, sc, spin };
  };
  // each motif's own way out (s: seconds since it let go), from where it let go
  const leave = (i, s, p0) => {
    const d = dirs[i], sd = sides[i], p = p0.clone();
    switch (i % 9) {
      case 0: { const r = Math.hypot(p0.x, p0.z) + s * s * 0.9, an = Math.atan2(p0.z, p0.x) + s * 1.3; p.set(Math.cos(an) * r, p0.y + s * 1.6, Math.sin(an) * r); break; } // spiral out
      case 1: p.addScaledVector(d, s * 7).addScaledVector(UP, s * 6 - 0.35 * s * s); break;                                                                       // a long arc
      case 2: p.addScaledVector(d, s * 1.2).addScaledVector(UP, s * 0.8).addScaledVector(sd, Math.sin(s * 0.9) * 1.5); break;                                     // drift
      case 3: p.addScaledVector(UP, 2 * s * s); break;                                                                                                            // fall upward
      case 4: p.addScaledVector(d, 5 * s * s); break;                                                                                                             // rocket
      case 5: p.addScaledVector(d, s * 5).addScaledVector(sd, (Math.abs(((s * 1.4) % 2) - 1) * 2 - 1) * 2.5).addScaledVector(UP, s * 2); break;               // zigzag
      case 6: p.addScaledVector(UP, s * 3).add(V(Math.cos(s * 5) * 1.6 * Math.min(1, s), 0, Math.sin(s * 5) * 1.6 * Math.min(1, s))); break;                  // corkscrew
      case 7: p.addScaledVector(sd, Math.sin(s * 3.5) * 2.4 * Math.min(1, s) * (s < 1.8 ? 1 : 0)).addScaledVector(d, s > 1.8 ? (s - 1.8) * (s - 1.8) * 9 : 0); break; // swing, then fling
      default: { const th = Math.min(s, 2.2) * 2.86; p.addScaledVector(d, Math.sin(th) * 3 + Math.max(0, s - 2.2) * 9).addScaledVector(UP, (1 - Math.cos(th)) * 3 + Math.max(0, s - 2.2) * 4); } // loop, then away
    }
    return p;
  };
  // where motif i is at time t: position, scale, spin, visibility
  const state = (i, t) => {
    const b = B(t), a0 = ARRIVE(i), l0 = LEAVE(i), tl = span.t0 + l0 * bar;
    if (b < l0) {
      const a = b - a0, home = ORBIT(i, t);
      if (a <= 0) return { vis: false, pos: home, sc: 0, spin: 0, pre: clamp(a + 1) };
      const ar = arrive(i, a, a * bar);
      // the half bar before letting go: a crouch toward the centre
      const crouch = smooth(l0 - 0.5, l0, b);
      return { vis: true, pos: home.add(ar.o).multiplyScalar(1 - 0.12 * crouch), sc: ar.sc, spin: ar.spin, crouch, pre: 0 };
    }
    const s2 = t - tl, pos = leave(i, s2, ORBIT(i, tl));
    return { vis: s2 < bar * 7 && pos.length() < 140, pos, sc: 1, spin: s2 * (1 + (i % 3)), crouch: 0, pre: 0, gone: s2 };
  };
  // arrivals and releases as events, for the rings, sparks and camera
  const arrEv = motifs.map((_, i) => { const ta = span.t0 + (ARRIVE(i) + (i % 9 === 1 ? 0.37 : 1)) * bar; const p = ORBIT(i, ta); return { t: ta, x: p.x, y: p.y, z: p.z, s: 1 }; }).sort((a, b) => a.t - b.t);
  const relEv = motifs.map((_, i) => { const tl = span.t0 + LEAVE(i) * bar; const p = ORBIT(i, tl); return { t: tl, x: p.x, y: p.y, z: p.z, s: 1.2 }; });
  const allEv = [...arrEv, ...relEv].sort((a, b) => a.t - b.t);
  const evT = allEv.map(e => e.t);
  const shock = rings(allEv, '#dfe8ff', { life: 0.7, r1: 4.5, K: 3, opacity: 0.7, face: 'front' }); g.add(shock);
  const flare = sparks(allEv, looks.basic('#fff4dc'), { gm: geo.cone(0.5, 1.6, 3), n: 14, life: 0.8, speed: 5, grav: -2, up: 0.1, size: 0.12, K: 3 }); g.add(flare);
  const dropRing = rings([{ t: span.t0 + 0.02, x: 0, y: 1.8, z: 0, s: 1 }], '#ffffff', { life: 1.2, r1: 22, K: 1, opacity: 0.9 }); g.add(dropRing);
  // the anticipation: a star brightens where each one will come from, over the beat before
  const omens = motifs.map(() => { const m = new THREE.Mesh(geo.sphere(0.25, 12), looks.basic('#ffffff')); g.add(m); return m; });
  // trails: three fading copies on each motif's path
  const ghosts = motifs.map((_, i) => [0, 1, 2].map(k => { const m = new THREE.Mesh(geo.sphere(0.45 - k * 0.1, 12), looks.basic(HUES[i % HUES.length], { transparent: true, opacity: 0.32 - k * 0.08, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(m); return m; }));
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.16), out = out1(info);
      const b = B(t);
      sky.rotation.y = t * 0.004;
      shock.update(t); flare.update(t); dropRing.update(t);
      const ringOn = smooth(1, 4, b) * (1 - smooth(17.5, 22, b));
      path.visible = ringOn > 0.01;
      path.quaternion.copy(tiltQ(t)).multiply(FLAT);
      path.scale.setScalar(Math.max(0.001, ringOn * (1 + 0.03 * kick)));
      motifs.forEach((m, i) => {
        const st = state(i, t);
        m.visible = st.vis;
        m.position.copy(st.pos);
        m.rotation.set(Math.sin(t * 0.5 + i) * 0.3 + (i % 2 ? st.spin : 0), t * 0.6 + i + (i % 2 ? 0 : st.spin), 0);
        const sq = st.crouch || 0;
        const sc = Math.max(0.001, st.sc * (1 + 0.14 * kick));
        m.scale.set(sc * (1 + 0.2 * sq), sc * (1 - 0.3 * sq), sc * (1 + 0.2 * sq));
        // the omen: a star where it will enter, swelling over the beat before
        const om = omens[i], pre = st.pre || 0;
        om.visible = pre > 0 && pre < 1;
        if (om.visible) { const ar = arrive(i, 0.001, 0); om.position.copy(ORBIT(i, t)).add(ar.o); om.scale.setScalar(Math.max(0.001, easeIn(pre) * 1.4 * (0.8 + 0.2 * Math.sin(t * 40)))); }
        // the light it leaves with
        const l0 = LEAVE(i);
        const lit = smooth(l0 - 0.6, l0 + 0.2, b) * (b < l0 + 9 ? 1 : 0);
        const bm = beams[i], hl = halos[i];
        bm.visible = lit > 0.01 && m.visible; hl.visible = m.visible && st.sc > 0.01;
        bm.position.copy(st.pos).add(V(0, 3.6, 0)); bm.scale.setScalar(Math.max(0.001, lit));
        hl.position.copy(st.pos); hl.scale.setScalar(Math.max(0.001, Math.min(1, st.sc) * (0.45 + 0.6 * lit) * (1 + 0.25 * kick)));
        // trails while it is moving fast (arriving, or leaving)
        const moving = (b > ARRIVE(i) && b < ARRIVE(i) + 1) || b > l0;
        ghosts[i].forEach((gm, k) => {
          const gs = moving ? state(i, t - (k + 1) * 0.09) : null;
          gm.visible = !!gs && gs.vis && m.visible;
          if (gm.visible) { gm.position.copy(gs.pos); gm.scale.setScalar(Math.max(0.001, Math.min(1, gs.sc))); }
        });
      });
      // the seed: when everything has gone, one small thing on the kick alone
      const sp = smooth(alone - 1.2, alone + 0.6, t);
      seed.visible = sp > 0.01;
      const lk = beat.last('kick', t);
      seed.scale.setScalar(Math.max(0.001, sp * (1 + 0.55 * beat.env('kick', t, 0.12) - 0.25 * wobble(lk ? t - lk.t : 9, 2.5, 6)) * out));
      seed.position.set(0, 1.0, 0);
      // camera: wide on the gathering, circling the orbit on the drop, tilting up as they leave, down to the seed
      const circ = smooth(8, 11, b), up = smooth(18.5, 22, b), down = smooth(alone - 2.5, alone + 1.5, t);
      const ang = (t - span.t0) * 0.09 * circ;
      const base = V(Math.sin(ang) * 13.5, lerp(3, 6.5, circ) + kick * 0.08 * circ, Math.cos(ang) * 13.5);
      const pos = base.clone().lerp(V(0, 0.6, 17), up).lerp(V(0, 1.4, 5.5), down);
      const tgt = V(0, 1.6, 0).lerp(V(0, 12, -20), up).lerp(V(0, 1.0, 0), down);
      // punch in on every arrival and release, and on the drop's downbeat
      const le = lastIndex(evT, t), hit = le >= 0 ? Math.exp(-(t - evT[le]) / 0.18) : 0;
      const drop = Math.exp(-Math.max(0, t - span.t0) / 0.35);
      pos.lerp(tgt, 0.07 * hit + 0.12 * drop);
      pos.x += (hash(le * 3.3) - 0.5) * 0.25 * hit; pos.y += (hash(le * 5.9) - 0.5) * 0.18 * hit;
      const fov = lerp(lerp(46, 62, up), 38, down) + 6 * drop;
      ctx.cam.want(pos, tgt, fov, 4);
      // the dark shapes pass high across the top of the view, slowly, blotting out the stars; they do not come down
      const dir = tgt.clone().sub(pos).normalize(), right = V(0, 0, 0).crossVectors(dir, V(0, 1, 0)).normalize(), upv = V(0, 0, 0).crossVectors(right, dir);
      const D = 70, halfH = Math.tan(fov / 2 * Math.PI / 180) * D, halfW = halfH * 16 / 9;
      PASSES.forEach((p, k) => {
        const u = (b - p.b0) / (p.b1 - p.b0);
        const m = bands[k];
        m.visible = u > 0 && u < 1;
        m.position.copy(pos).addScaledVector(dir, D).addScaledVector(upv, halfH * (0.95 + 0.1 * Math.sin(u * 3 + k)))
          .addScaledVector(right, p.dir * lerp(-halfW - 40, halfW + 40, u));
        m.lookAt(pos);
        m.rotateZ(p.rz + Math.sin(u * 6) * 0.04);
        m.scale.set(p.dir, 1, 1);
      });
      if (info.k < 0.05) ctx.cam.cut();
      // the light swings to whoever just arrived or left
      const who = le >= 0 ? allEv[le] : { x: 0, y: 8, z: 6 };
      ctx.light.set(lerp(Math.sin(t * 0.4) * 6, who.x, 0.5 * hit), 9 + kick * 2, lerp(6, who.z + 3, 0.5 * hit));
      ctx.bg = new THREE.Color('#04050b').lerp(new THREE.Color('#2a3050'), 0.35 * hit + 0.8 * drop);
      g.scale.setScalar(out);
      void lastKick;
    },
    dispose() { bandG.dispose(); shock.free(); dropRing.free(); },
  };
}

// ---------------------------------------------------------------- 4. outro: the pulse alone, and on the chime one light
function oneLight(ctx, span) {
  // motion: heartbeat (a lub-dub on every beat, softening into stillness; the lamp stutters twice before it holds)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.cyl(5, 5, 0.1, 64), looks.basic('#0d0e16')); ground.position.y = -0.05; g.add(ground);
  const seed = looks.mesh(geo.sphere(0.3, 32), looks.signature); seed.position.set(0, 1.0, 0); g.add(seed);
  const lamp = new THREE.Mesh(geo.sphere(0.07, 16), looks.basic('#fff1c9')); lamp.position.set(0, 3.4, -1.2); g.add(lamp);
  const glow = new THREE.Mesh(geo.sphere(0.45, 24), looks.basic('#ffd98a', { transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(lamp.position); g.add(glow);
  // the chime rings at 273.6 s (a bell partial at E5 over the last word's tail); the light comes on with it and stays
  const chime = clamp(273.62, span.t0 + 0.2, span.t1 - 1);
  const still = chime + 8.5;                     // the bell has died away: nothing moves after this
  // a ripple on the ground for every heartbeat, smaller each time
  const beats = [];
  for (let k = Math.ceil(beat.beat(span.t0)); beat.time(k) < still; k++) beats.push({ t: beat.time(k), x: 0, y: 0.01, z: 0, s: 1 - (beat.time(k) - span.t0) / (still - span.t0) });
  const ripple = rings(beats, '#8fa6ff', { life: 0.9, r1: 3.5, K: 2, opacity: 0.35 }); g.add(ripple);
  const lampOn = rings([{ t: chime + 0.25, x: 0, y: 3.4, z: -1.2, s: 1 }], '#ffe2a0', { life: 1.6, r1: 3, K: 1, opacity: 0.5, face: 'front' }); g.add(lampOn);
  return {
    group: g,
    update(t, info) {
      // the kick's beat, carried on alone and softening into stillness
      const tt = Math.min(t, still);
      const ph = beat.phase(tt);
      const amp = 0.35 * (1 - smooth(span.t0, still, tt));
      // lub (on the beat) and dub (a quarter-beat later, softer)
      const x = ph * beat.spb;
      const pulse = (Math.exp(-x / 0.1) + 0.55 * Math.exp(-Math.max(0, x - beat.spb * 0.28) / 0.1) * (x > beat.spb * 0.28 ? 1 : 0)) * amp;
      seed.scale.set(Math.max(0.001, easeOut(info.in) * (1 + pulse)), Math.max(0.001, easeOut(info.in) * (1 + pulse * 0.7)), Math.max(0.001, easeOut(info.in) * (1 + pulse)));
      ripple.update(Math.min(t, still + 1)); lampOn.update(t);
      // the lamp: two tentative flickers, then on, and it stays
      const fl = t - chime;
      const flick = fl < 0 ? 0 : fl < 0.06 ? 1 : fl < 0.12 ? 0 : fl < 0.17 ? 0.7 : fl < 0.25 ? 0 : 1;
      const on = Math.min(flick, smooth(chime + 0.2, chime + 0.7, t) + (fl < 0.25 ? flick : 0));
      lamp.visible = on > 0.01; lamp.scale.setScalar(Math.max(0.001, on));
      const ring = smooth(chime, chime + 6, Math.min(t, still));
      glow.visible = on > 0.01; glow.scale.setScalar(Math.max(0.001, on * (0.7 + 0.6 * ring)));
      ctx.light.set(0, lerp(-6, 3.4, on), lerp(-8, -1.2, on));
      ctx.cam.want(V(0, 1.5, lerp(7.5, 6.2, smooth(span.t0, still, tt))), V(0, 1.6, 0), 40, 0.8);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.bg = new THREE.Color('#06070c');
    },
    dispose() { ripple.free(); lampOn.free(); },
  };
}

// ---------------------------------------------------------------- Turn: the harmonic series under a town that something turns beneath
function overtones(ctx, span) {
  // motion: ground swell (a slow wave rolls under the town as something turns beneath it; rungs snap on as the bass climbs)
  const { looks, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -5.6, -16);
  // the ground: a disc that swells where the thing beneath it is
  const RAD = 9;
  const discG = new THREE.RingGeometry(0.01, RAD, 48, 14); discG.rotateX(-Math.PI / 2);
  const disc = new THREE.Mesh(discG, looks.floor(looks.at(6))); g.add(disc);
  const base = Float32Array.from(discG.attributes.position.array);
  // the town: rigid boxes with pointed roofs, and their windows
  const R = rng(4242);
  const houses = [];
  for (let k = 0; k < 160 && houses.length < 34; k++) {
    const x = (R() - 0.5) * 13, z = (R() - 0.5) * 11;
    if (Math.hypot(x, z) > 6.6 || houses.some(h => Math.hypot(h.x - x, h.z - z) < 1.25)) continue;
    const w = 0.7 + R() * 0.45, h = 0.7 + R() * 1.1;
    const grp = new THREE.Group(); g.add(grp);
    const body = looks.mesh(geo.box(w, h, w), looks.at(houses.length % 2 ? 2 : 0)); body.position.y = h / 2; grp.add(body);
    const roof = looks.mesh(geo.cone(w * 0.75, 0.55, 4), looks.at(3)); roof.position.y = h + 0.27; roof.rotation.y = Math.PI / 4; grp.add(roof);
    houses.push({ grp, x, z, w, h });
  }
  const NW = houses.length * 2;
  const wins = inst(geo.box(0.16, 0.2, 0.03), looks.basic('#ffffff'), NW); g.add(wins);
  const warm = new THREE.Color('#ffcf7a'), cold = new THREE.Color('#141420'), cc = new THREE.Color();
  const keep = houses.reduce((bi, h, i) => (Math.hypot(h.x, h.z - 2) < Math.hypot(houses[bi].x, houses[bi].z - 2) ? i : bi), 0);
  // the ladder at 1/n: rungs crowding toward the edge at its top
  const LH = 11, NR = 18;
  const lad = new THREE.Group(); lad.position.set(-8.2, 0, 1); g.add(lad);
  const rails = [-0.45, 0.45].map(x => { const r = looks.mesh(geo.box(0.08, 1, 0.08), looks.at(1)); r.position.x = x; lad.add(r); return r; });
  const rungs = inst(geo.cyl(0.035, 0.035, 0.9, 8), looks.mat(looks.at(1)), NR); lad.add(rungs);
  const edge = new THREE.Mesh(geo.box(2.4, 0.03, 0.03), looks.basic('#fff0c8')); edge.position.y = LH; lad.add(edge);
  // the bicycle for one
  const bike = bicycle(looks, looks.at(2), looks.signature);
  bike.group.scale.setScalar(0.75); g.add(bike.group);
  const t0 = span.t0, dur = span.t1 - span.t0;
  const dimLine = song.lines.find(l => /^it turns and all the windows dim/i.test(l.text));
  const dim0 = dimLine ? dimLine.t : t0 + 7.7, dim1 = dimLine ? dimLine.end + 0.6 : t0 + 11;
  const breathOf = t => 0.5 - 0.5 * Math.cos((t - t0) / (ctx.beat.spb * 8) * Math.PI * 2);   // one breath every two bars
  const center = t => { const a = (t - t0) * 0.32 + 0.5; return [Math.cos(a) * 3.4, Math.sin(a) * 3.0]; };
  const height = (x, z, c, A) => A * Math.exp(-((x - c[0]) ** 2 + (z - c[1]) ** 2) / 9);
  const climbAt = n => t0 + 0.4 + (n - 1) / NR * dur * 0.7;     // when rung n arrives
  const glints = sparks(Array.from({ length: NR }, (_, k) => ({ t: climbAt(k + 1), x: -8.2, y: LH * (1 - 1 / (k + 1)), z: 1.2, s: 0.5 + k * 0.03 })), looks.basic('#fff0c8'), { n: 6, life: 0.5, speed: 1.8, grav: -2, size: 0.06, K: 3 });
  g.add(glints);
  const bikeAt = t => {
    const k = clamp((t - (t0 + 1.0)) / (dur * 0.75));
    const e = easeIn(k) * 0.35 + k * 0.65;
    return { x: lerp(-1.5, 13, e), z: lerp(3.2, -5, e), k };
  };
  return {
    group: g,
    update(t, info) {
      const q = ctx.quiet, leave = info.out;
      const live = Math.max(0.001, easeOut(info.in) * (1 - easeOut(clamp(leave * 2.5))));
      const br = breathOf(t), c = center(t), A = (0.8 + 1.3 * br) * live;
      // the ground swells: rigid town, distorted earth
      const pa = discG.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2];
        pa.setY(i, height(x, z, c, A) * (1 - smooth(RAD - 2, RAD, Math.hypot(x, z)) * 0.7));
      }
      pa.needsUpdate = true; discG.computeVertexNormals();
      disc.scale.setScalar(live);
      const dimAll = smooth(dim0, dim1, t);
      houses.forEach((h, i) => {
        const y = height(h.x, h.z, c, A), e = 0.25;
        const gx = (height(h.x + e, h.z, c, A) - height(h.x - e, h.z, c, A)) / (2 * e);
        const gz = (height(h.x, h.z + e, c, A) - height(h.x, h.z - e, c, A)) / (2 * e);
        const sink = i === keep ? 1 : 1 - 0.85 * q;
        h.grp.position.set(h.x * live, y, h.z * live);
        h.grp.rotation.set(gz * 0.6, 0, -gx * 0.6);
        // as the swell passes under a house it squashes, then jiggles back to rigid
        const lift = clamp(y / Math.max(0.01, A));
        h.grp.scale.set(live * (1 + 0.12 * lift), Math.max(0.001, live * sink * (1 - 0.18 * lift)), live * (1 + 0.12 * lift));
        // the windows: lit, dimming where the ground lifts, all dim on the line; one stays lit through the small lines
        const under = clamp(y / 1.2);
        // while they dim, the windows stutter like failing bulbs
        const stut = dimAll > 0 && dimAll < 1 && hash(i * 3.3 + Math.floor(t * 14)) > 0.7 ? 0.4 : 1;
        const lvl = i === keep ? Math.max(1 - dimAll * 0.85 * (1 - q), q) : (1 - 0.6 * under) * (1 - dimAll * 0.85) * (1 - q) * stut;
        cc.copy(cold).lerp(warm, lvl);
        for (let k = 0; k < 2; k++) {
          const wi = i * 2 + k;
          const lx = (k ? 0.18 : -0.18) * h.w;
          const p = V(lx, h.h * 0.55 * sink, h.w / 2 + 0.02).applyEuler(h.grp.rotation).multiply(h.grp.scale).add(h.grp.position);
          wins.put(wi, p.x, p.y, p.z, h.grp.rotation.x, 0, h.grp.rotation.z, live);
          wins.setColorAt(wi, cc);
        }
      });
      wins.done();
      // the overtone ladder: rung n at height LH (1 - 1/n), each one arriving as the bass climbs
      const climb = (t - t0 - 0.4) / (dur * 0.7) * NR;
      let top = 0;
      for (let n = 1; n <= NR; n++) {
        const y = LH * (1 - 1 / n);
        const p = clamp(climb - (n - 1));
        // each rung snaps on: it shoots out long, overshoots, and settles to the ladder's width
        const sk = spring(t - climbAt(n), 2.2, 7);
        if (p > 0) { rungs.put(n - 1, 0, y, 0, 0, 0, Math.PI / 2, 1, Math.max(0.001, sk), 1); top = Math.max(top, y); } else rungs.hide(n - 1);
      }
      rungs.done();
      const rt = Math.max(0.3, top + 0.3);
      rails.forEach(r => { r.scale.y = rt; r.position.y = rt / 2; });
      const lastRung = climbAt(Math.max(1, Math.min(NR, Math.floor(climb) + 1)));
      edge.scale.set(Math.max(0.001, smooth(NR * 0.6, NR, climb)), 1 + 4 * Math.exp(-Math.max(0, t - lastRung) / 0.15) * (climb > 1 ? 1 : 0), 1);
      glints.update(t);
      lad.scale.setScalar(live);
      // the bicycle rides out over the swell, past the rim, toward the edge and away
      const bp = bikeAt(t), bpe = bikeAt(t + 0.05);
      const onDisc = Math.hypot(bp.x, bp.z) < RAD;
      const by = onDisc ? height(bp.x, bp.z, c, A) : 0;
      bike.group.position.set(bp.x, by, bp.z);
      bike.group.rotation.y = Math.atan2(-(bpe.z - bp.z), bpe.x - bp.x);
      // it leans into the swell and rocks after each crest
      const byA = onDisc ? height(bpe.x, bpe.z, c, A) : 0;
      bike.group.rotation.z = Math.atan2(byA - by, 0.05 * 14) * 0.6 + Math.sin(t * 7) * 0.03 * (onDisc ? 1 : 0);
      const dist = Math.hypot(bp.x + 1.5, bp.z - 3.2);
      bike.wheels.forEach(w => { w.rotation.z = -dist / 0.33; });
      bike.group.visible = bp.k > 0 && bp.k < 1;
      bike.group.scale.setScalar(1.1 * live * (1 - 0.5 * smooth(0.7, 1, bp.k)));
      if (t < span.t1) ctx.bg = new THREE.Color('#07080f').multiplyScalar(1 - 0.3 * br);
    },
  };
}

// ---------------------------------------------------------------- bed: small lights behind the singing
function lanterns(ctx) {
  // motion: lantern rungs (verse: a few lights drift low; build: they stack into columns rung by rung; chorus: rows held up, a crest running along them on each snare)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.z = -12;
  const N = 120;
  const dots = inst(geo.sphere(0.07, 8), looks.basic('#ffe0a6'), N);
  const halos = inst(geo.sphere(0.24, 8), looks.basic('#ffb45a', { transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), N);
  g.add(dots, halos);
  const R = rng(77);
  const seeds = Array.from({ length: N }, () => ({ x: (R() - 0.5) * 32, y: -5.4 + R() * 1.6, ph: R() * 6, sp: 0.15 + R() * 0.3 }));
  return {
    group: g,
    update(t) {
      const st = ctx.lyricState || {}, mode = st.mode;
      const pres = (1 - aside(ctx, t)) * (1 - 0.95 * (ctx.quiet || 0));
      g.visible = pres > 0.01;
      if (!g.visible) return;
      const line = st.line >= 0 ? song.lines[st.line] : null;
      const since = line ? Math.max(0, t - line.t) : 0;
      const hook = mode === 'hook', pre = mode === 'pre';
      const kick = beat.env('kick', t, 0.16);
      const ls = beat.last('snare', t), waveX = ls ? -17 + (t - ls.t) * 26 : 99;
      const rise = since / beat.spb * 1.5;                                   // build: a level and a half per beat
      const tight = easeInOut(clamp(since / (beat.spb * 8)));
      for (let i = 0; i < N; i++) {
        const sd = seeds[i];
        let x, y, sc = pres, show = true;
        if (hook) {
          const row = i % 4, col = Math.floor(i / 4);
          x = (col - 14.5) * 1.05 + Math.sin(t * 2 + row) * 0.15;
          y = -4.9 + row * 0.5 + 0.7 * Math.exp(-((x - waveX) ** 2) / 2.5);
          sc *= 1 + 0.9 * kick;
        } else if (pre) {
          const col = i % 6, lvl = Math.floor(i / 6);
          x = lerp((col - 2.5) * 5.4, (col - 2.5) * 3.4, tight);
          y = -5.2 + lvl * 0.45;
          show = lvl < Math.min(rise, 11);
          sc *= Math.max(0.001, spring(since - lvl / 1.5 * beat.spb, 2.5, 7));
        } else {
          show = i % 5 === 0;
          x = ((((sd.x + t * sd.sp) % 32) + 48) % 32) - 16;
          y = sd.y + Math.sin(t * 0.8 + sd.ph) * 0.2;
          sc *= 0.8;
        }
        if (!show) { dots.hide(i); halos.hide(i); continue; }
        dots.put(i, x, y, 0, 0, 0, 0, sc);
        halos.put(i, x, y, 0, 0, 0, 0, sc * (hook ? 1 + 0.6 * kick : 1));
      }
      dots.done(); halos.done();
    },
  };
}

// ---------------------------------------------------------------- motif: the gate
function motif(ctx) {
  const g = gate(ctx.looks, ctx.looks.at(2), ctx.looks.signature, 1.6, 1.5);
  return g;
}

export default {
  stretches: ['gateIntro', 'cavalry', 'lifeboat', 'release', 'oneLight'],
  turn: 'overtones',
  bed: 'lanterns',
  scenes: { gateIntro, cavalry, lifeboat, release, oneLight, overtones, lanterns },
  motif,
};

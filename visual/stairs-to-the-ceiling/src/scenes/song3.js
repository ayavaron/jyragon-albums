// 3. Into the Kiln (feat. Hollis Carrow). A potter's wisdom: put the songs you love in the fire.
// 96 bpm (beat 0.625 s, bar 2.5 s). Section map in beats (gen.py, work_r3/song_3):
//   0 intro (music-box hook) · 16 verse 1 (up the cinder path; the maw) · 48 pre 1 (raw clay in the rain)
//   64 chorus 1 · 96 tag ("Hollis, come on up!") · 104 HOLLIS: 104 coal seam / 120 wolf note / 136 creek stone /
//   144 quilt / 152 THE PEAK (Kindling to the fire) / 160 stop-time punchline / 164 the thanks / 182 yodel
//   184 chorus 2 · 216 tag 2 · 224 THE TURN (double-time breakdown: fiddle 224, mandolin 240, banjo 248,
//   morphbass scream 256, acid 272, everyone 280) · 288 the slam (almost-seeing) · 312 verse 3 (the thumb; the sermon)
//   344 final chorus (Hollis with him) · 376 shout · 392 last chorus · 432 outro (Hollis hums)
// Stretches: 0 intro (the wheel, slow) · 1 tag (the porch swing waits) · 2 tag 2 + the Turn (the wheel at double time)
//            · 3 after the last title (sparks become stars) · 4 outro (the kiln opened: one mended pot).
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SPB = 60 / 96;
const TB = b => b * SPB;                               // beat -> seconds (offset 0)
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };
const fade = info => easeOut(info.in) * (1 - clamp(info.out * 2.5));
const bare = s => s.toLowerCase().replace(/[^a-z']/g, '');
// a sung word (lead or a cast voice) at or after `after` seconds
function word(ctx, who, text, after = 0) {
  const ws = who === 'lead' ? ctx.song.words : (ctx.music.voices[who]?.words || []);
  return ws.find(w => w.t >= after - 0.01 && bare(w.text) === text) || null;
}
const notesIn = (ctx, name, t0, t1) => ctx.music.notes(name).filter(r => r[0] >= t0 - 0.01 && r[0] < t1);

// ---------------------------------------------------------------- shared geometry (kept between scenes)
const GEO = new Map();
const keep = (key, make) => { if (!GEO.has(key)) { const g = make(); g.userData.keep = true; GEO.set(key, g); } return GEO.get(key); };
const PROFILES = {
  jar:  [[0, 0], [0.32, 0], [0.43, 0.14], [0.5, 0.42], [0.45, 0.72], [0.28, 0.9], [0.24, 1.0], [0.3, 1.06], [0.27, 1.08]],
  bowl: [[0, 0], [0.24, 0], [0.42, 0.1], [0.58, 0.28], [0.66, 0.44], [0.63, 0.46]],
  vase: [[0, 0], [0.2, 0], [0.34, 0.18], [0.38, 0.42], [0.22, 0.72], [0.14, 0.92], [0.2, 1.12], [0.25, 1.18], [0.22, 1.19]],
  jug:  [[0, 0], [0.3, 0], [0.45, 0.28], [0.43, 0.55], [0.3, 0.72], [0.17, 0.82], [0.16, 0.96], [0.22, 1.02], [0.2, 1.03]],
  cup:  [[0, 0], [0.26, 0], [0.3, 0.1], [0.34, 0.5], [0.36, 0.62], [0.33, 0.63]],
};
const POT_KINDS = Object.keys(PROFILES);
const potGeo = (kind, seg = 28, half = 0) => keep(`pot${kind}${seg}${half}`, () => new THREE.LatheGeometry(
  PROFILES[kind].map(([r, y]) => new THREE.Vector2(r, y)), seg, half ? (half > 0 ? 0 : Math.PI) : 0, half ? Math.PI : Math.PI * 2));
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const glow = (ctx, hex) => ctx.looks.basic(hex, ADD);

// sparks: n additive motes born at a spot and rising; a pure function of t
function sparks(ctx, n, hex = '#ffb04a') {
  const m = inst(geo.ico(1, 0), glow(ctx, hex), n);
  m.run = (t, o) => {
    const amount = o.amount ?? 1;
    for (let i = 0; i < n; i++) {
      if (i >= n * amount) { m.hide(i); continue; }
      const h1 = hash(i * 1.37 + (o.seed || 0)), h2 = hash(i * 2.11 + 3), h3 = hash(i * 5.3 + 7), h4 = hash(i * 9.1 + 1);
      const life = (o.life || 2) * (0.6 + 0.8 * h3);
      const ph = (((t + (o.shift || 0)) / life + h1) % 1 + 1) % 1, age = ph * life;
      const x = o.x + (h2 - 0.5) * (o.sx || 1) + (h3 - 0.5) * (o.vx || 0.6) * age + Math.sin(t * 2.3 + i) * (o.wob || 0.15) * age;
      const y = o.y + (o.vy || 2) * age * (0.6 + 0.6 * h4) - 0.5 * (o.g || 0) * age * age;
      const z = o.z + (h4 - 0.5) * (o.sz || 1);
      m.put(i, x, y, z, 0, 0, 0, Math.max(0.001, (o.size || 0.05) * (1 - ph) * (0.5 + h1)));
    }
    m.done();
  };
  return m;
}

// flames: instanced cones (a tongue of fire is a soft cone that flickers)
function flames(ctx, n, hex = '#ff7a1c') {
  const m = inst(geo.cone(0.5, 1, 10), glow(ctx, hex), n);
  m.flame = (i, t, x, y, z, h, w) => {
    const q = Math.floor(t * 14 + i * 3.1);
    const f = 0.75 + 0.5 * hash(q * 1.7 + i);
    if (h * f < 0.01) { m.hide(i); return; }
    m.put(i, x + (hash(q + i * 7) - 0.5) * 0.1 * w, y + h * f / 2, z, 0, 0, (hash(q * 2.3 + i) - 0.5) * 0.25, w, h * f, w);
  };
  return m;
}

// rings: flat circles that open out from an event and vanish
function rings(ctx, n, hex = '#ffd27a', thick = 0.06) {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < n; i++) { const r = new THREE.Mesh(geo.ring(1 - thick, 1, 48), glow(ctx, hex)); r.visible = false; g.add(r); list.push(r); }
  g.show = (events, t, place, life = 1.2, size = 2.5) => {      // events: [{t, ...}] sorted; place(ring, ev, k)
    let k = 0;
    for (let e = passed(events.map(x => x.t), t) - 1; e >= 0 && k < n; e--) {
      const a = (t - events[e].t) / life;
      if (a > 1) break;
      const r = list[k++]; r.visible = true;
      place(r, events[e], a);
      r.scale.setScalar(Math.max(0.001, easeOut(a) * size * (events[e].s || 1)));
    }
    for (; k < n; k++) list[k].visible = false;
  };
  return g;
}

// the beehive kiln: a dome of brick, a glowing arched door, a chimney
function kiln(ctx, opts = {}) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const dome = looks.mesh(keep('dome', () => new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)), opts.brick || 'tenebrism');
  dome.scale.set(2.2, 1.9, 2.2); g.add(dome);
  const base = looks.mesh(geo.cyl(2.3, 2.4, 0.5, 40), opts.brick || 'tenebrism'); base.position.y = -0.2; g.add(base);
  const chim = looks.mesh(geo.cyl(0.35, 0.45, 3.2, 20), opts.brick || 'tenebrism'); chim.position.set(0.9, 2.2, -0.9); g.add(chim);
  // the door: a pointed arch of firebricks around a glowing mouth
  const mouthShape = new THREE.Shape();
  mouthShape.moveTo(-0.6, 0); mouthShape.lineTo(-0.6, 0.7); mouthShape.quadraticCurveTo(-0.6, 1.35, 0, 1.45);
  mouthShape.quadraticCurveTo(0.6, 1.35, 0.6, 0.7); mouthShape.lineTo(0.6, 0); mouthShape.lineTo(-0.6, 0);
  const mouthG = keep('mouth', () => new THREE.ShapeGeometry(mouthShape, 16));
  const mouth = new THREE.Mesh(mouthG, looks.basic('#ff8a2a')); mouth.position.set(0, 0.05, 2.12); g.add(mouth);
  const inner = new THREE.Mesh(mouthG, looks.basic('#fff1c0')); inner.scale.set(0.55, 0.6, 1); inner.position.set(0, 0.06, 2.13); g.add(inner);
  const bricks = inst(geo.rbox(0.26, 0.18, 0.3, 0.03), looks.mat(opts.brick || 'tenebrism'), 15);
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (i / 14);
    const x = -Math.cos(a) * 0.72, y = i === 0 || i === 14 ? 0.1 : 0.7 + Math.sin(a) * 0.82;
    bricks.put(i, x, y, 2.1, 0, 0, -Math.cos(a) * 0.9 + (i % 2 ? 0.08 : -0.08));
  }
  bricks.done(); g.add(bricks);
  const halo = new THREE.Mesh(geo.sphere(1, 24), glow(ctx, '#3a1004')); halo.scale.set(1.4, 1.2, 0.2); halo.position.set(0, 0.6, 2.2); g.add(halo);
  return { group: g, mouth, inner, halo, chim, dome };
}

// ---------------------------------------------------------------- 0. intro (stretch): the wheel turns slowly; the music box marks the clay
function wheelIntro(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const head = new THREE.Mesh(geo.cyl(2.2, 2.2, 0.18, 64), looks.floor('fresco-plaster')); g.add(head);
  const stand = looks.mesh(geo.cyl(0.35, 0.8, 2.4, 24), 'tenebrism'); stand.position.y = -1.3; g.add(stand);
  const pot = looks.mesh(potGeo('jar', 40), 'fresco-plaster#clay'); pot.scale.set(1.6, 1.5, 1.6); pot.position.y = 0.09; g.add(pot);
  // each music-box note presses a fine ring into the turning clay, at the height of its pitch
  const cel = notesIn(ctx, 'celesta', span.t0, span.t1 + 1);
  const grooves = inst(geo.torus(1, 0.025, 48, 6), glow(ctx, '#ffe0a0'), Math.max(1, cel.length));
  g.add(grooves);
  const r = music.range('celesta');
  const fire = new THREE.Mesh(geo.sphere(1, 32), glow(ctx, '#4a1204')); fire.position.set(0, 0.5, -14); g.add(fire);
  const shout = word(ctx, 'kilncrowd', 'fire', 0)?.t ?? 8.75;
  const spk = sparks(ctx, 70); g.add(spk);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      head.rotation.y = t * 1.2; pot.rotation.y = t * 1.2;
      const lift = smooth(shout - 0.4, shout + 0.6, t);
      g.scale.setScalar(Math.max(0.001, k));
      for (let i = 0; i < cel.length; i++) {
        const a = (t - cel[i][0]);
        if (a < 0) { grooves.hide(i); continue; }
        const y = 0.2 + 1.4 * (cel[i][2] - r.lo) / Math.max(1, r.hi - r.lo);
        const prof = PROFILES.jar, yy = y / 1.5;
        let rr = 0.4; for (let j = 1; j < prof.length; j++) if (prof[j][1] >= yy) { const p0 = prof[j - 1], p1 = prof[j]; rr = lerp(p0[0], p1[0], (yy - p0[1]) / Math.max(0.001, p1[1] - p0[1])); break; }
        const s = rr * 1.6 + 0.01 + 0.25 * Math.exp(-a * 4);
        grooves.put(i, 0, 0.09 + y, 0, Math.PI / 2, 0, 0, s, s, 1 + 2 * Math.exp(-a * 4));
      }
      grooves.done();
      fire.scale.setScalar(Math.max(0.001, 2 + 7 * lift + 0.6 * ctx.beat.env('kick', t, 0.3)));
      spk.run(t, { x: 0, y: -2, z: -10, sx: 12, sz: 4, vy: 1.6, life: 3, size: 0.07, amount: 0.15 + 0.85 * lift });
      ctx.cam.want(V(Math.sin(t * 0.15) * 1.5, lerp(4.2, 3.0, info.u), lerp(7.5, 6.2, info.u)), V(0, 1.0, 0), 42, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(2.5, 5, 4 - lift * 6);
      ctx.bg = new THREE.Color('#0d0806').lerp(new THREE.Color('#3a1206'), lift);
      ctx.fog = 0.02;
    },
  };
}

// ---------------------------------------------------------------- verse 1: up the cinder path to the glowing door; the maw; feeding her slow
function cinderPath(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const hill = new THREE.Mesh(geo.sphere(1, 48), looks.basic('#060408')); hill.scale.set(26, 15, 16); hill.position.set(4, -15.5, -34); g.add(hill);
  const K = kiln(ctx); K.group.position.set(5.5, -1.0, -27); K.group.rotation.y = -0.25; K.group.scale.setScalar(1.5); g.add(K.group);
  // the path of cinders: dark specks that catch on each kick, one footstep after another, up to the door
  const N = 64;
  const curve = new THREE.CatmullRomCurve3([V(-9, -6.5, -6), V(-6, -4.6, -10), V(-1, -3.6, -14), V(2.8, -2.6, -19), V(1.8, -1.7, -23), V(4.8, -1.0, -24.5)]);
  const pts = Array.from({ length: N }, (_, i) => curve.getPointAt(i / (N - 1)));
  const dark = inst(geo.ico(0.1, 0), looks.basic('#2b1a12'), N), lit = inst(geo.ico(0.1, 0), glow(ctx, '#ff6a18'), N);
  const R = (i, k) => hash(i * 3.3 + k);
  for (let i = 0; i < N; i++) dark.put(i, pts[i].x + (R(i, 1) - 0.5) * 0.9, pts[i].y, pts[i].z + (R(i, 2) - 0.5) * 0.6, R(i, 3) * 3, R(i, 4) * 3, 0, 1 + R(i, 5));
  dark.done(); g.add(dark, lit);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const litAt = pts.map((_, i) => kicks[Math.floor(i / 2)] ?? Infinity);
  const dragonW = word(ctx, 'lead', 'dragon', span.t0), maw = word(ctx, 'lead', 'maw', span.t0), feed = word(ctx, 'lead', 'feed', span.t0);
  const dT = dragonW?.t ?? span.t0 + 10, fT = feed?.t ?? span.t0 + 15;
  // the shadow that crosses the door light (she moves inside; never seen)
  const shade = new THREE.Mesh(geo.sphere(1, 20), looks.basic('#050302')); shade.scale.set(0.9, 0.5, 0.1); K.group.add(shade);
  const pot = looks.mesh(potGeo('jug'), 'fresco-plaster#clay'); pot.scale.setScalar(0.5); K.group.add(pot);
  const inward = sparks(ctx, 50, '#ffcf7a'); g.add(inward);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      g.scale.setScalar(1);
      for (let i = 0; i < N; i++) {
        const a = t - litAt[i];
        if (a < 0) { lit.hide(i); continue; }
        const e = 0.35 + 1.6 * Math.exp(-a / 0.5);
        lit.put(i, pts[i].x + (R(i, 1) - 0.5) * 0.9, pts[i].y + 0.03, pts[i].z + (R(i, 2) - 0.5) * 0.6, 0, 0, 0, e * k);
      }
      lit.done();
      // the door: closed glow, then (dragon, maw) a breathing mouth
      const open = smooth(dT - 0.3, (maw?.t ?? dT + 1.5) + 0.5, t);
      const breath = 0.5 + 0.5 * Math.sin((t - dT) * Math.PI * 2 / (SPB * 8));
      K.mouth.scale.set(1 + 0.25 * open, 1 + 0.3 * open + 0.12 * open * breath, 1);
      K.inner.scale.set((0.55 + 0.2 * open) * (0.9 + 0.2 * breath * open), (0.6 + 0.25 * open), 1);
      K.halo.scale.set(1.4 + 1.6 * open * (0.7 + 0.5 * breath), 1.2 + 1.2 * open, 0.2);
      const cross = clamp((t - dT) / 1.6);
      shade.visible = cross > 0 && cross < 1;
      shade.position.set(lerp(-1.2, 1.2, cross), 0.6, 2.14);
      // feed her slow: a pot goes in over four bars
      const fk = clamp((t - fT) / (SPB * 14));
      pot.visible = t > fT - 0.5 && fk < 1;
      pot.position.set(0, 0.05, lerp(3.4, 1.8, easeInOut(fk)));
      pot.scale.setScalar(0.5 * (1 - easeIn(clamp((fk - 0.8) / 0.2))));
      inward.run(t, { x: 0, y: -1.5, z: -21, sx: 9, sz: 3, vy: 0.5, vx: 0, life: 2.5, size: 0.05, amount: open * 0.9 });
      // pull the motes toward the door by squashing them horizontally (a breath drawn in)
      inward.position.set(5.5 * (1 - open * 0.0), 0, 0); inward.scale.set(1 - 0.5 * open * breath, 1, 1);
      g.position.y = (1 - k) * -2;
      ctx.cam.want(V(Math.sin(t * 0.05) * 0.6 - 0.5, 0.6 + info.u * 0.6, 12.5), V(0.5, 0.2, -2), 40, 1.5);
      ctx.light.set(4, 2 + open * 2, -10 + open * 6);
      ctx.bg = new THREE.Color('#161226').lerp(new THREE.Color('#2a1410'), open * 0.6);
      ctx.fog = 0.018;
    },
  };
}

// ---------------------------------------------------------------- pre 1: raw clay slumps in the rain; fired clay holds it (and the rain stops in the air)
function rainPots(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const raw = looks.mesh(potGeo('vase', 40), 'fresco-plaster#clay'); raw.position.set(-5.6, -1.4, -9); g.add(raw);
  const fired = looks.mesh(potGeo('vase', 40), 'blue-willow'); fired.position.set(5.6, -1.4, -9); g.add(fired);
  for (const x of [-5.2, 5.2]) { const p = looks.mesh(geo.cyl(1.3, 1.4, 0.4, 32), 'tenebrism'); p.position.set(x * 1.077, -1.65, -9); g.add(p); }
  const N = 260, drops = inst(geo.box(0.02, 0.5, 0.02), looks.basic('#8fa3c8', { transparent: true, opacity: 0.55, depthWrite: false }), N);
  g.add(drops);
  const ring = rings(ctx, 10, '#cfe6ff', 0.12); g.add(ring);
  const line2 = ctx.song.lines.find(l => l.t > span.t0 + 2 && l.t < span.t1)?.t ?? span.t0 + 5;
  const years = word(ctx, 'lead', 'years', span.t0);
  const freeze = years ? years.t + 0.3 : span.t1;
  // drops that strike the fired pot ring it (one ring per eighth while the line is on)
  const ev = [];
  for (let x = line2; x < span.t1; x += SPB / 2) ev.push({ t: x, s: 0.5 + hash(x) * 0.5 });
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const tt = Math.min(t, freeze), still = smooth(freeze, freeze + 0.8, t);
      for (let i = 0; i < N; i++) {
        const h1 = hash(i * 1.7), h2 = hash(i * 3.1 + 2), h3 = hash(i * 7.7 + 5);
        const ph = ((tt * (0.9 + 0.4 * h3) + h1) % 1);
        drops.put(i, (h2 - 0.5) * 26, 8 - ph * 14, -5 - h3 * 10, 0, 0, 0.06, 1, 1 - 0.7 * still, 1);
      }
      drops.done();
      // the raw pot slumps: it squats, spreads and leans, softer every bar
      const s = smooth(span.t0, line2 + 1, t);
      const wob = Math.sin(t * 2.1) * 0.05 * s;
      raw.scale.set(1.9 * (1 + 0.45 * s), 2.3 * (1 - 0.48 * s), 1.9 * (1 + 0.45 * s));
      raw.rotation.z = 0.22 * s + wob;
      fired.scale.set(1.9, 2.3, 1.9);
      fired.rotation.y = t * 0.2;
      ring.show(ev, Math.min(t, freeze + 1.2), (r, e, a) => { r.position.set(5.6 + (hash(e.t * 3) - 0.5) * 0.8, -1.4 + 2.3 * (0.2 + 0.8 * hash(e.t * 7)), -8.0); }, 0.9, 1.2);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(lerp(-6, 6, smooth(span.t0, line2 + 2, t)), 6, -2);
      ctx.bg = new THREE.Color('#0a0d14');
      ctx.fog = 0.012;
    },
  };
}

// ---------------------------------------------------------------- choruses 1 and 3: inside the kiln; shelves of pots heating up; the title turns them white
function shelves(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.z = -13;
  const ROWS = [-3.6, -0.4, 2.8], COLS = 9;
  const potsI = POT_KINDS.slice(0, 4).map(kind => inst(potGeo(kind, 20), looks.mat('thermal-cam#kiln'), ROWS.length * COLS));
  potsI.forEach(m => g.add(m));
  for (const y of ROWS) { const s = looks.mesh(geo.box(20, 0.25, 1.6), 'tenebrism'); s.position.set(0, y - 0.15, 0); g.add(s); }
  // the vault of the kiln: an arch of brick behind
  const arch = new THREE.Mesh(geo.torus(11, 0.9, 64, 10, Math.PI), looks.mat('tenebrism')); arch.position.set(0, -4, -3); g.add(arch);
  const F = 3 * 12, fl = flames(ctx, F); g.add(fl);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const title = word(ctx, 'lead', 'kiln', span.t0)?.t ?? span.t1 - 3;
  const name = word(ctx, 'lead', 'name', span.t0)?.t ?? span.t0 + 6;
  const ring = rings(ctx, 6, '#ffe7a8', 0.04); g.add(ring);
  const titleEv = [0, 1, 2, 3].map(i => ({ t: title + i * SPB, s: 1 + i * 0.3 }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.18);
      const heat = smooth(span.t0, title, t), white = smooth(title - 0.1, title + 0.5, t) * (1 - smooth(title + 2.6, title + 3.4, t));
      const n = passed(kicks, t);
      let c = 0;
      for (let r = 0; r < ROWS.length; r++) for (let j = 0; j < COLS; j++) {
        const kind = (r * 3 + j) % 4, id = Math.floor((r * COLS + j) / 1);
        const x = (j - (COLS - 1) / 2) * 2.1, hop = (n % COLS) === j ? kick * 0.18 : 0;
        const s = (0.95 + 0.25 * hash(id)) * (j === 4 && r === 1 ? 1.35 : 1);
        potsI.forEach((m, mi) => { if (mi === kind) m.put(id, x, ROWS[r] + hop, 0, 0, t * 0.1 + id, 0, s * 1.2); else m.hide(id); });
        c++;
      }
      potsI.forEach(m => m.done());
      // the flames under each shelf: low before, roaring on the title
      for (let i = 0; i < F; i++) {
        const r = Math.floor(i / 12), j = i % 12;
        const h = (0.35 + 0.7 * heat + 1.0 * kick * (j % 2 ? 0.6 : 1)) * (1 + 1.2 * white) * (0.6 + 0.6 * hash(i));
        fl.flame(i, t, (j - 5.5) * 1.75, ROWS[r] - 1.6, 0.7, Math.min(2.4, h), 0.45);
      }
      fl.done();
      ring.show(titleEv, t, r => r.position.set(0, -0.4, 1.2), 1.4, 9);
      g.scale.setScalar(Math.max(0.001, k));
      looks.P('thermal-cam#kiln').set('uBias', lerp(-0.15, 0.3, heat) + 0.25 * white).set('uGain', 0.8 + 0.4 * heat + 0.6 * white + 0.15 * kick)
        .set('uBodySpeed', 0.2 + 0.3 * heat);
      // the pot with your name pressed in: centre shelf, a little bigger, and it rings first
      ctx.light.set(Math.sin(t * 0.5) * 6, 4 + 2 * kick, 2);
      ctx.bg = new THREE.Color('#140604').lerp(new THREE.Color('#4a1a06'), heat * 0.5 + white * 0.5);
      ctx.post.aberration = 0.15 * kick;
      ctx.post.flash = 0.25 * white * Math.exp(-(t - title) * 2) * (t > title ? 1 : 0);
      void name;
    },
  };
}

// ---------------------------------------------------------------- stretch 1 (tag): the porch swing waits for her under a lamp
function swing(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const seat = new THREE.Group(); g.add(seat);
  const plank = looks.mesh(geo.rbox(3.2, 0.14, 0.9, 0.04), 'tenebrism'); plank.position.y = -3.6; seat.add(plank);
  const back = looks.mesh(geo.rbox(3.2, 0.9, 0.1, 0.04), 'tenebrism'); back.position.set(0, -3.1, -0.42); seat.add(back);
  for (const x of [-1.5, 1.5]) { const ch = new THREE.Mesh(geo.cyl(0.025, 0.025, 7, 6), looks.basic('#a08a60')); ch.position.set(x, 0, 0); seat.add(ch); }
  seat.position.y = 3.5;
  const bulb = new THREE.Mesh(geo.sphere(0.18, 16), looks.basic('#fff0c8')); bulb.position.set(0, 3.0, 1.4); g.add(bulb);
  const halo = new THREE.Group();
  const motes = sparks(ctx, 40, '#ffe3a0'); g.add(motes);
  // the fiddle hook: each note a firefly lighting where the pitch is
  const fid = notesIn(ctx, 'fiddle', span.t0 - 1, span.t1);
  const flies = inst(geo.sphere(0.07, 8), glow(ctx, '#ffd27a'), Math.max(1, fid.length)); g.add(flies);
  const rr = music.range('fiddle');
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      seat.rotation.x = Math.sin(t * 1.9) * 0.18 * (0.5 + 0.5 * k);
      bulb.scale.setScalar(1 + 0.4 * music.env('fiddle', t, 0.4));
      fid.forEach((n, i) => {
        const a = t - n[0];
        if (a < 0 || a > 3) { flies.hide(i); return; }
        const h = (n[2] - rr.lo) / Math.max(1, rr.hi - rr.lo);
        flies.put(i, -6 + 12 * hash(i * 1.3), -2.5 + 6 * h + a * 0.3, -2 - 3 * hash(i * 2.9), 0, 0, 0, (1 - a / 3) * (1 + 2 * Math.exp(-a * 6)));
      });
      flies.done();
      motes.run(t, { x: 0, y: -4, z: -2, sx: 14, sz: 6, vy: 0.4, life: 6, size: 0.04, amount: 0.8 });
      g.scale.setScalar(Math.max(0.001, k));
      ctx.cam.want(V(0, 0.2, 11), V(0, 0.2, 0), 42, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3, 3);
      ctx.bg = new THREE.Color('#0b0a10');
    },
  };
}

// ---------------------------------------------------------------- Hollis A: coal in a seam nobody mined, till he came up the holler with a light
function seam(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.z = -14;
  const layers = [[-7.5, 3.2, 'tenebrism'], [-4.6, 2.4, 'encaustic-wax#wall'], [-2.5, 1.6, 'tenebrism'], [2.2, 1.8, 'encaustic-wax#wall'], [4.4, 2.6, 'tenebrism'], [7.2, 3, 'encaustic-wax#wall']];
  const tones = ['#1a120e', '#2a1d15', '#120d0a', '#261a13', '#17100c', '#2e2017'];
  for (const [y, h, id] of layers) { const m = new THREE.Mesh(geo.box(44, h, 2), looks.basic(tones[layers.findIndex(l => l[0] === y)])); void id; m.position.set(0, y, -0.5); m.rotation.z = 0.03; g.add(m); }
  const coal = looks.mesh(geo.box(44, 2.2, 2), 'kintsugi#pot'); coal.position.set(0, -0.1, -0.5); coal.rotation.z = 0.03; g.add(coal);
  const N = 90, emb = inst(geo.ico(0.12, 0), glow(ctx, '#ffb03a'), N); g.add(emb);
  const lamp = new THREE.Mesh(geo.sphere(0.22, 16), looks.basic('#fff2c8')); g.add(lamp);
  const lampHalo = new THREE.Mesh(geo.sphere(1, 20), glow(ctx, '#ffb24a')); g.add(lampHalo);
  const trail = inst(geo.ico(0.06, 0), glow(ctx, '#ffd27a'), 40); g.add(trail);
  const path = new THREE.CatmullRomCurve3([V(-16, -9, 2), V(-11, -6, 1.6), V(-13, -3.5, 1.4), V(-8, -2.2, 1.3), V(-5, -0.2, 1.2)]);
  const till = word(ctx, 'hollis', 'till', span.t0)?.t ?? span.t0 + 7;
  const find = word(ctx, 'hollis', 'find', span.t0);
  const arrive = find ? find.end : till + 4;
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const climb = smooth(till - 0.3, arrive, t);
      const p = path.getPointAt(Math.min(1, climb));
      lamp.position.copy(p); lampHalo.position.copy(p);
      lampHalo.scale.setScalar(1.3 + 0.2 * Math.sin(t * 5));
      lamp.visible = lampHalo.visible = t > till - 0.6;
      for (let i = 0; i < 40; i++) {
        const q = climb - i * 0.02;
        if (q <= 0 || !lamp.visible) { trail.hide(i); continue; }
        const pp = path.getPointAt(q); trail.put(i, pp.x, pp.y, pp.z, 0, 0, 0, (1 - i / 40) * 0.8);
      }
      trail.done();
      // the seam catches from where the lamp touched it, outward
      const lit = smooth(arrive - 0.2, arrive + 6, t);
      for (let i = 0; i < N; i++) {
        const x = -21 + 42 * hash(i * 1.9), y = -0.1 + 0.03 * x + (hash(i * 4.1) - 0.5) * 1.8;
        const d = Math.abs(x - p.x) / 22;
        const on = clamp((lit - d) * 3);
        const tw = 0.4 + 0.6 * hash(Math.floor(t * 6) + i * 3);
        const s = (0.15 + on * 1.1) * tw * (t < till ? 0.25 : 1);
        emb.put(i, x, y, 0.65, 0, 0, 0, Math.max(0.001, s));
      }
      emb.done();
      looks.P('kintsugi#pot').set('uWidth', lerp(0.008, 0.06, lit)).set('uGlint', 0.3 + 1.5 * lit).set('uBranch', 0.4 + lit);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(p.x, p.y + 1, -10);
      ctx.post.vignette = 0.45;
      ctx.bg = new THREE.Color('#07060a');
      ctx.fog = 0.015;
    },
  };
}

// ---------------------------------------------------------------- Hollis B: her fiddle's wolf note; "lean on it" and the wolf runs at her side
function fiddleShape() {
  const W = y => {                                   // half width of the body at height y (y in -3..3)
    const tbl = [[-3, 0.0], [-2.85, 1.0], [-2.3, 1.75], [-1.4, 1.95], [-0.5, 1.5], [0.2, 1.12], [0.8, 1.25], [1.6, 1.55], [2.4, 1.35], [2.85, 0.85], [3, 0.0]];
    for (let i = 1; i < tbl.length; i++) if (y <= tbl[i][0]) { const [y0, w0] = tbl[i - 1], [y1, w1] = tbl[i]; const k = (y - y0) / (y1 - y0); return lerp(w0, w1, (1 - Math.cos(k * Math.PI)) / 2); }
    return 0;
  };
  const s = new THREE.Shape(), n = 48;
  for (let i = 0; i <= n; i++) { const y = -3 + 6 * i / n; i ? s.lineTo(W(y), y) : s.moveTo(W(y), y); }
  for (let i = n; i >= 0; i--) { const y = -3 + 6 * i / n; s.lineTo(-W(y), y); }
  return s;
}
function wolf(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group(); g.position.set(0, -0.6, -12); g.rotation.z = -0.32;
  const body = looks.mesh(keep('fiddle', () => new THREE.ExtrudeGeometry(fiddleShape(), { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 8 })), 'encaustic-wax#wall');
  body.scale.setScalar(1.25); body.position.z = -0.6; g.add(body);
  const neck = looks.mesh(geo.box(0.7, 6, 0.4), 'tenebrism'); neck.position.set(0, 6.6, 0); g.add(neck);
  const scroll = looks.mesh(geo.torus(0.45, 0.18, 24, 8), 'tenebrism'); scroll.position.set(0, 9.9, 0); g.add(scroll);
  const holes = [-1, 1].map(sx => { const h = new THREE.Mesh(geo.capsule(0.09, 1.3), looks.basic('#120604')); h.position.set(sx * 0.85, -0.4, 0.06); h.rotation.z = sx * 0.12; g.add(h); return h; });
  // four strings, each a row of beads so it can swing: G D A E
  const S = 4, SEG = 46, L0 = -3.2, L1 = 9.4;
  const beads = inst(geo.box(0.07, (L1 - L0) / SEG * 1.1, 0.07), looks.basic('#e8d6a8'), S * SEG); g.add(beads);
  const wolfLine = inst(geo.sphere(0.12, 8), glow(ctx, '#ffcf6a'), 120); g.add(wolfLine);
  const howl = word(ctx, 'hollis', 'howl', span.t0), lean = word(ctx, 'hollis', 'lean', span.t0), side = word(ctx, 'hollis', 'side', span.t0);
  const hT = howl?.t ?? span.t0 + 2.5, lT = lean?.t ?? span.t0 + 5.5, sT = side?.t ?? span.t1 - 1;
  const fid = ctx.music.notes('fiddle');
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const pitch = music.pitch('fiddle', t), fe = music.env('fiddle', t, 0.35);
      const str = pitch == null ? -1 : clamp(Math.floor((pitch - 55) / 7), 0, 3);
      const howling = smooth(hT - 0.1, hT + 0.3, t) * (1 - smooth(lT - 0.2, lT + 0.4, t));
      const tame = smooth(lT, lT + 1.2, t);
      for (let s = 0; s < S; s++) {
        const x = (s - 1.5) * 0.17;
        let amp = (s === str ? 0.12 * fe : 0.01) + (s === 0 ? 0.55 * howling : 0);
        for (let i = 0; i < SEG; i++) {
          const u = (i + 0.5) / SEG, y = lerp(L0, L1, u);
          const env = Math.sin(Math.PI * u);
          const jag = s === 0 && howling > 0 ? (hash(Math.floor(t * 30) + i * 1.3) - 0.5) * 1.6 * howling : 0;
          const dx = env * (amp * Math.sin(t * 60 + u * 3 + s) + jag * 0.4);
          beads.put(s * SEG + i, x + dx, y, 0.45, 0, 0, 0);
        }
      }
      beads.done();
      holes.forEach(h => h.material = howling > 0.2 ? looks.basic('#ff3a10') : looks.basic('#120604'));
      // after "lean on it": the howl becomes a long gold wave that runs beside her
      for (let i = 0; i < 120; i++) {
        if (tame <= 0) { wolfLine.hide(i); continue; }
        const u = i / 119, run = clamp(tame * 1.3 - u * 0.3);
        if (run <= 0) { wolfLine.hide(i); continue; }
        const x = lerp(-3, 13, u), y = Math.sin(u * 9 - t * 3) * 1.1 * (0.6 + 0.4 * Math.sin(t * 0.7)) + 2 + u * 2;
        wolfLine.put(i, x, y, 0.8, 0, 0, 0, run * (0.6 + 0.6 * (0.5 + 0.5 * Math.sin(u * 30 - t * 6))));
      }
      wolfLine.done();
      void fid; void sT;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(-4, 5, -4 + howling * 3);
      ctx.bg = new THREE.Color('#0a0706').lerp(new THREE.Color('#2a0806'), howling * 0.8);
      ctx.post.aberration = 0.4 * howling;
      ctx.post.wow = 0.5 * howling;
      ctx.fog = 0.012;
    },
  };
}

// ---------------------------------------------------------------- Hollis C1: he's the creek, she's the stone: six skips
function creek(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const water = new THREE.Mesh(geo.plane(80, 60), looks.basic('#0b1a2c')); water.rotation.x = -Math.PI / 2; water.position.set(0, -3, -20); g.add(water);
  const S = 120, streaks = inst(geo.box(1, 0.02, 0.05), looks.basic('#2f5a80'), S); g.add(streaks);
  const stone = looks.mesh(geo.sphere(0.5, 24), 'fresco-plaster#clay'); stone.scale.set(1.6, 0.6, 1.3); g.add(stone);
  const ring = rings(ctx, 8, '#bfe2ff', 0.05); g.add(ring);
  const st = word(ctx, 'hollis', 'stone', span.t0), tm = word(ctx, 'hollis', 'times', span.t0);
  const a0 = st ? st.end : span.t0 + 2, a1 = tm ? tm.t + 0.05 : span.t0 + 4.5;
  // six touches: each hop a little shorter in time and height
  const w = [1, 0.85, 0.72, 0.6, 0.5, 0.42], tot = w.reduce((a, b) => a + b, 0);
  const touch = []; let acc = a0;
  for (let i = 0; i < 6; i++) { acc += (a1 - a0) * w[i] / tot; touch.push(acc); }
  const X = i => lerp(-10, 8, (i + 1) / 6), Z = i => lerp(-6, -16, (i + 1) / 6);
  const ev = touch.map((t, i) => ({ t, i, s: 1 - i * 0.1 }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      for (let i = 0; i < S; i++) {
        const h1 = hash(i * 1.3), h2 = hash(i * 2.7), sp = 1.5 + h2;
        const x = ((h1 * 60 + t * sp) % 60) - 30;
        streaks.put(i, x, -2.98, -4 - h2 * 30, 0, 0, 0, 0.5 + 2 * hash(i * 5.1), 1, 1);
      }
      streaks.done();
      let n = passed(touch, t);
      let pos;
      if (t < a0) pos = V(-14, 2, -4);
      else if (n >= 6) { const a = t - touch[5]; pos = V(X(5) + a * 0.8, -3 - Math.min(1, a) * 1.5, Z(5)); }
      else {
        const ta = n === 0 ? a0 : touch[n - 1], tb = touch[n], u = (t - ta) / (tb - ta);
        const xa = n === 0 ? -14 : X(n - 1), za = n === 0 ? -4 : Z(n - 1), ya = n === 0 ? 2 : -2.9;
        pos = V(lerp(xa, X(n), u), lerp(ya, -2.9, u) + Math.sin(u * Math.PI) * (2.2 - n * 0.3), lerp(za, Z(n), u));
      }
      stone.position.copy(pos); stone.rotation.y = t * 9;
      ring.show(ev, t, (r, e) => { r.position.set(X(e.i), -2.95, Z(e.i)); r.rotation.x = -Math.PI / 2; }, 1.6, 2.4);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(pos.x, 3, pos.z + 6);
      ctx.bg = new THREE.Color('#06101a');
      ctx.fog = 0.02;
    },
  };
}

// ---------------------------------------------------------------- Hollis C2 + THE PEAK: the quilt of songs yanked off the bed, and fed to the fire
function quilt(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.4, -10);
  const C = 9, R = 5, ids = ['blue-willow', 'encaustic-wax#wall', 'fresco-plaster#clay', 'kintsugi#pot'];
  const sq = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const m = looks.mesh(geo.rbox(1.55, 1.55, 0.12, 0.05), ids[(r * 2 + c * 3 + (r * c) % 3) % 4]);
    g.add(m); sq.push({ m, r, c, h: hash(r * 31 + c * 7) });
  }
  const F = 34, fl = flames(ctx, F, '#ff6a14'), core = flames(ctx, 12, '#ffd27a'); g.add(fl, core);
  const yank = word(ctx, 'hollis', 'yanked', span.t0)?.t ?? span.t0 + 2.5;
  const fed = word(ctx, 'hollis', 'fed', span.t0)?.t ?? span.t0 + 4.7;
  const fire = word(ctx, 'hollis', 'fire', span.t0);
  const fT = fire?.t ?? fed + 2.5, fEnd = fire?.end ?? span.t1;
  const spk = sparks(ctx, 90, '#ffc060'); g.add(spk);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      for (const s of sq) {
        const home = V((s.c - (C - 1) / 2) * 1.65, (s.r - (R - 1) / 2) * 1.65, 0);
        const y1 = clamp((t - yank - s.c * 0.025) / 0.9), y2 = clamp((t - fed - s.h * 1.6) / 1.1);
        const high = V(home.x * 1.5 + (s.h - 0.5) * 6, 5 + s.h * 4, 2 + s.h * 3);
        const pit = V((s.h - 0.5) * 3, -6.5, 1);
        const p = home.clone().lerp(high, easeOut(y1)).lerp(pit, easeIn(y2));
        s.m.position.copy(p);
        s.m.rotation.set(y1 * (s.h - 0.5) * 5 + y2 * 3, y1 * (s.h - 0.3) * 4, y1 * (s.h - 0.5) * 3 + Math.sin(t * 2 + s.h * 6) * 0.1 * y1);
        const sc = 1 - easeIn(clamp((y2 - 0.75) / 0.25));
        s.m.scale.setScalar(Math.max(0.001, sc));
        s.m.visible = sc > 0.002;
      }
      // the fire below: a bed of coals, then a blaze climbing with her held note
      const blaze = smooth(fed, fT + 0.3, t), hold = smooth(fT, fEnd, t), kick = beat.env('kick', t, 0.2);
      for (let i = 0; i < F; i++) {
        const x = (i - (F - 1) / 2) * 0.5, c = 1 - Math.abs(x) / 9;
        fl.flame(i, t, x, -7.2, 1 + hash(i) * 0.5, (0.5 + blaze * 3.5 * c + hold * 4 * c * c + kick * 0.4) * (0.7 + 0.5 * hash(i * 3)), 0.6);
      }
      for (let i = 0; i < 12; i++) core.flame(i, t, (i - 5.5) * 0.35, -7.2, 1.6, (0.3 + blaze * 2.5 + hold * 3) * (1 - Math.abs(i - 5.5) / 7), 0.4);
      fl.done(); core.done();
      spk.run(t, { x: 0, y: -6, z: 1, sx: 8, sz: 2, vy: 3 + 3 * hold, life: 2.2, size: 0.08, amount: 0.2 + 0.8 * blaze });
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, -3 + 8 * blaze, 4);
      ctx.bg = new THREE.Color('#0b0708').lerp(new THREE.Color('#5a1804'), blaze * 0.5 + hold * 0.4);
      ctx.post.flash = 0.12 * hold;
      ctx.post.aberration = 0.25 * hold;
    },
  };
}

// ---------------------------------------------------------------- the stop-time punchline: everything out but one coal
function punch(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const coal = new THREE.Mesh(geo.ico(0.35, 1), glow(ctx, '#ff6a14')); coal.position.set(0, -3.6, -6); g.add(coal);
  const core = new THREE.Mesh(geo.ico(0.18, 1), looks.basic('#ffd9a0')); core.position.copy(coal.position); g.add(core);
  return {
    group: g,
    update(t, info) {
      const k = 1 - clamp(info.out * 4);
      const b = 0.8 + 0.4 * Math.sin(t * 3);
      coal.scale.setScalar(Math.max(0.001, b * k)); core.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, -2, 6);
      ctx.bg = new THREE.Color('#050304');
      ctx.post.vignette = 0.7;
    },
  };
}

// ---------------------------------------------------------------- Hollis thanks: the kindling catches; gospel light; "ee-hoo!"
function kindling(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -4.6, -11);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2, st = looks.mesh(geo.cyl(0.06, 0.1, 3.4, 6), i % 2 ? 'tenebrism' : 'encaustic-wax#wall');
    st.position.set(Math.cos(a) * 0.65, 1.4, Math.sin(a) * 0.65); st.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); g.add(st);
  }
  const F = 18, fl = flames(ctx, F, '#ff7a1c'), core = flames(ctx, 8, '#ffe0a0'); g.add(fl, core);
  const rays = new THREE.Group(); rays.position.set(0, 3, -6); g.add(rays);
  for (let i = 0; i < 14; i++) { const r = new THREE.Mesh(geo.box(0.5, 30, 0.01), looks.basic('#ffb85a', { ...ADD, opacity: 0.08 })); r.rotation.z = i / 14 * Math.PI; rays.add(r); }
  const spk = sparks(ctx, 140, '#ffc76a'); g.add(spk);
  const ring = rings(ctx, 5, '#fff0c0', 0.05); g.add(ring);
  const hoo = word(ctx, 'hollis', 'eehoo', span.t0);
  const ev = [];
  if (hoo) ev.push({ t: hoo.t, s: 1 }, { t: hoo.t + 0.3, s: 1.5 });
  const crowd = (ctx.music.voices.kilncrowd?.words || []).filter(w => w.t >= span.t0 && w.t < span.t1 && bare(w.text) === 'fire').map(w => ({ t: w.t, s: 0.7 }));
  const allEv = [...ev, ...crowd].sort((a, b) => a.t - b.t);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.2), catchK = smooth(span.t0, span.t0 + 3, t);
      for (let i = 0; i < F; i++) { const a = i / F * Math.PI * 2; fl.flame(i, t, Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5, (1.2 + 2.2 * catchK + kick * 1.2) * (0.7 + 0.5 * hash(i)), 0.7); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; core.flame(i, t, Math.cos(a) * 0.25, 0.2, Math.sin(a) * 0.25, (0.8 + 1.6 * catchK + kick) * 0.8, 0.45); }
      fl.done(); core.done();
      rays.rotation.z = t * 0.08; rays.scale.setScalar(0.6 + 0.4 * catchK + 0.08 * kick);
      spk.run(t, { x: 0, y: 2, z: 0, sx: 1.5, sz: 1.5, vy: 4, vx: 3, life: 2.4, size: 0.07, amount: 0.3 + 0.7 * catchK, g: 0.8 });
      ring.show(allEv, t, r => r.position.set(0, 3, 0.5), 1.2, 7);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 1, -2 + 4 * kick);
      ctx.bg = new THREE.Color('#1a0b05').lerp(new THREE.Color('#3a1a08'), catchK);
      ctx.fog = 0.01;
    },
  };
}

// ---------------------------------------------------------------- chorus 2: outside, at night: the chimney roars and the crowd's torches jump
function chimney(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const KX = -15, KY = -7, KZ = -26;
  const K = kiln(ctx); K.group.position.set(KX, KY, KZ); K.group.rotation.y = 0.5; K.group.scale.setScalar(3.2); g.add(K.group);
  const COL = 26, col = flames(ctx, COL, '#ff6a14'), colCore = flames(ctx, 10, '#ffe2a0'); g.add(col, colCore);
  const T = 15, torches = flames(ctx, T, '#ffa040'); g.add(torches);
  const stars = inst(geo.ico(0.06, 0), looks.basic('#d8d0ff'), 120); g.add(stars);
  for (let i = 0; i < 120; i++) stars.put(i, (hash(i * 1.1) - 0.5) * 90, 4 + hash(i * 2.3) * 30, -40 - hash(i * 3.7) * 10, 0, 0, 0, 0.5 + hash(i * 5.1)); stars.done();
  const spk = sparks(ctx, 120, '#ffbe5a'); g.add(spk);
  const ring = rings(ctx, 4, '#fff0c0', 0.05); g.add(ring);
  const crowd = (ctx.music.voices.kilncrowd?.words || []).filter(w => w.t >= span.t0 && w.t < span.t1 + 1).map(w => w.t);
  const hoo = word(ctx, 'hollis', 'eehoo', span.t0);
  const ev = hoo ? [{ t: hoo.t, s: 1 }] : [];
  // chimney top in world space
  const top = new THREE.Vector3(0.9, 3.8, -0.9).applyAxisAngle(V(0, 1, 0), 0.5).multiplyScalar(3.2).add(V(KX, KY, KZ));
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.22);
      const lastShout = crowd.length ? crowd[Math.max(0, passed(crowd, t) - 1)] : -9;
      const shout = passed(crowd, t) ? Math.exp(-(t - lastShout) / 0.5) : 0;
      for (let i = 0; i < COL; i++) { const u = i / COL; col.flame(i, t, top.x + Math.sin(t * 3 + u * 9) * 0.4 * u, top.y + u * (5 + 4 * kick + 5 * shout), top.z, (2 + 1.5 * kick) * (1 - u * 0.5), 1.6 * (1 - u * 0.6)); }
      for (let i = 0; i < 10; i++) colCore.flame(i, t, top.x, top.y + i * 0.6, top.z + 0.3, 1.2 + kick, 0.7 * (1 - i / 12));
      col.done(); colCore.done();
      for (let i = 0; i < T; i++) torches.flame(i, t, (i < T / 2 ? -1 : 1) * (11 + (i % 8) * 1.9), -6.2 + (i % 2) * 0.5, -12 - (i % 3) * 1.5, (0.7 + 1.4 * shout + 0.3 * kick) * (0.8 + 0.4 * hash(i)), 0.5);
      torches.done();
      spk.run(t, { x: top.x, y: top.y + 3, z: top.z, sx: 2, sz: 2, vy: 6, vx: 4, life: 2.5, size: 0.12, amount: 0.4 + 0.6 * Math.max(kick, shout) });
      ring.show(ev, t, r => r.position.set(top.x, top.y + 6, top.z + 1), 1.5, 9);
      K.halo.scale.set(1.6 + kick, 1.4 + kick, 0.2);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(top.x, top.y + 4, -8);
      ctx.bg = new THREE.Color('#070814');
      ctx.fog = 0.008;
      ctx.post.aberration = 0.12 * kick;
    },
  };
}

// ---------------------------------------------------------------- stretch 2: tag 2, then THE TURN on the potter's wheel at double time.
// Each soloist owns the wheel in turn: the fiddle draws long arcs, the mandolin a hail of dots, the banjo rolls of three,
// the morphbass pulls the clay up from the middle (its scream lifts the pot, its acid notes spike the rim).
function wheel(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group();
  const T0 = TB(224), T1 = TB(288);
  const head = new THREE.Mesh(geo.cyl(7, 7, 0.3, 96), looks.floor('tenebrism')); head.position.y = -0.15; g.add(head);
  const rim = new THREE.Mesh(geo.torus(7.05, 0.12, 96, 8), looks.mat('kintsugi')); rim.rotation.x = Math.PI / 2; g.add(rim);
  const spokes = inst(geo.box(0.06, 0.02, 6.8), looks.basic('#3a2418'), 12); g.add(spokes);
  const pot = looks.mesh(potGeo('vase', 48), 'fresco-plaster#clay'); g.add(pot);
  const W = Math.PI * 2 / (2 * SPB);                         // one turn every two beats during the Turn
  const ang = t => t < T0 ? (t - T0) * W * 0.18 : (t - T0) * W;   // slow before, double time after (continuous at T0)
  const lane = (name, life, maxN) => {
    const ns = notesIn(ctx, name, T0 - 0.01, T1 + 0.2), r = music.range(name);
    return { name, ns, r, life, m: null, maxN: Math.min(maxN, ns.length) };
  };
  const L = {
    fiddle: lane('fiddle', 2.6, 220), mandolin: lane('mandolin', 1.6, 420), banjo: lane('banjo', 1.8, 220),
    bass: lane('morphbass3', 2.5, 120),
  };
  const mk = (geom, hex, n) => { const m = inst(geom, glow(ctx, hex), Math.max(1, n)); g.add(m); return m; };
  L.fiddle.m = mk(keep('capZ', () => new THREE.CapsuleGeometry(0.09, 1, 4, 8).rotateX(Math.PI / 2)), '#ffcf6a', 140);
  L.mandolin.m = mk(geo.ico(0.15, 0), '#9fe0ff', 200);
  L.banjo.m = mk(geo.sphere(0.18, 8), '#ff8ad0', 160);
  L.bass.m = mk(geo.box(0.2, 0.2, 1.6), '#ff4a20', 80);
  const pens = { fiddle: 0, mandolin: Math.PI / 2, banjo: Math.PI, bass: -Math.PI / 2 };
  // who owns the wheel (from the arrangement: fiddle, mandolin, banjo, the bass scream, acid, then everyone)
  const owner = t => t < T0 ? null : t < TB(240) ? 'fiddle' : t < TB(248) ? 'mandolin' : t < TB(256) ? 'banjo' : t < TB(280) ? 'bass' : 'all';
  const penLamp = new THREE.Mesh(geo.sphere(0.3, 16), looks.basic('#ffffff')); g.add(penLamp);
  const penHalo = new THREE.Mesh(geo.sphere(1, 20), glow(ctx, '#ffd27a')); g.add(penHalo);
  const kickT = hits(beat, 'kick', span.t0, span.t1);
  const scream = notesIn(ctx, 'morphbass3', T0, T1).filter(r => r[4] === 'scream' || r[4] === 'growl');
  const slam = TB(288);
  const crowd = (ctx.music.voices.kilncrowd?.words || []).filter(w => w.t >= span.t0 - 0.1 && w.t < span.t1).map(w => ({ t: w.t, s: 1 }));
  const ring = rings(ctx, 6, '#ffe7b0', 0.03); g.add(ring);
  const sideCol = { fiddle: '#ffcf6a', mandolin: '#9fe0ff', banjo: '#ff8ad0', bass: '#ff4a20' };
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const A = ang(Math.min(t, slam));
      head.rotation.y = -A;
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI - A; spokes.put(i, 0, 0.02, 0, 0, a, 0); }
      spokes.done();
      const own = owner(t);
      const place = (ln, key) => {
        const m = ln.m, cap = m.count;
        let c = 0;
        const i1 = passed(ln.ns.map(n => n[0]), t);
        const big = own === key || own === 'all';
        for (let i = i1 - 1; i >= 0 && c < cap; i--) {
          const n = ln.ns[i], age = t - n[0];
          if (age > ln.life) break;
          const h = (n[2] - ln.r.lo) / Math.max(1, ln.r.hi - ln.r.lo);
          const th = pens[key] - W * Math.min(age, Math.max(0, slam - n[0]));
          const fadeK = 1 - age / ln.life, s = (big ? 1.25 : 0.55) * fadeK;
          if (key === 'fiddle') {
            const r = 2.2 + 4.4 * h, len = Math.max(0.3, W * r * Math.min(n[1], 0.3));
            m.put(c++, Math.cos(th) * r, 0.1, Math.sin(th) * r, 0, -th, 0, s, s, s * len);
          } else if (key === 'mandolin') {
            const r = 2 + 4.6 * h;
            m.put(c++, Math.cos(th) * r, 0.1 + 0.3 * Math.exp(-age * 8), Math.sin(th) * r, 0, 0, 0, s * (1 + 1.5 * Math.exp(-age * 10)));
          } else if (key === 'banjo') {
            for (let j = 0; j < 3 && c < cap; j++) { const r = 2.4 + 3.8 * h + j * 0.35; m.put(c++, Math.cos(th + j * 0.08) * r, 0.1, Math.sin(th + j * 0.08) * r, 0, 0, 0, s * (1 - j * 0.2)); }
          } else {
            const r = 1.6 + 0.9 * h;
            m.put(c++, Math.cos(th) * r, 0.5, Math.sin(th) * r, 0, -th + Math.PI / 2, 0, s, s, s * (1 + 2 * h));
          }
        }
        for (; c < cap; c++) m.hide(c);
        m.done();
      };
      place(L.fiddle, 'fiddle'); place(L.mandolin, 'mandolin'); place(L.banjo, 'banjo'); place(L.bass, 'bass');
      // the clay: a lump before, then the bass throws it up; the scream stretches it, the slam sets it
      let lift = 0;
      for (const n of scream) { if (t >= n[0]) lift = Math.max(lift, clamp((Math.min(t, n[0] + n[1]) - n[0]) / n[1])); }
      const grown = smooth(TB(256), TB(286), t), sEnv = music.env('morphbass3', t, 0.4);
      const wob = (1 - smooth(slam - 0.1, slam + 0.2, t)) * sEnv * 0.15;
      pot.scale.set(2.8 + 0.9 * (1 - grown) + wob, 0.9 + 4.6 * grown + 0.8 * lift * (1 - grown), 2.8 + 0.9 * (1 - grown) - wob);
      pot.rotation.y = -A * 1;
      // the pen of the owner, a bright point where the marks are made
      const pk = own && own !== 'all' ? own : null;
      penLamp.visible = penHalo.visible = !!pk;
      if (pk) {
        const h = music.height(L[pk].name, t), r = pk === 'bass' ? 2 : pk === 'fiddle' ? 2.2 + 4.4 * h : pk === 'banjo' ? 2.4 + 3.8 * h : 2 + 4.6 * h;
        penLamp.position.set(Math.cos(pens[pk]) * r, 0.5, Math.sin(pens[pk]) * r);
        penHalo.position.copy(penLamp.position);
        penHalo.scale.setScalar(0.4 + 0.6 * music.env(L[pk].name, t, 0.12));
        penHalo.material = glow(ctx, sideCol[pk]);
      }
      ring.show(crowd, t, r => { r.position.set(0, 0.2, 0); r.rotation.x = -Math.PI / 2; }, 0.9, 8);
      // camera: tag 2 at a slant, a crane to straight down on the tom fill, and a slow roll while the wheel spins
      const crane = smooth(T0 - 1.25, T0, t);
      const roll = (t - T0) * 0.25 * crane;
      const own2 = pk ? pens[pk] : 0;
      // (a high three-quarter view, slowly orbiting, so the pot the bass pulls up stands tall in the middle of the marks)
      const orb = roll * 0.6 + own2 * 0.15;
      ctx.cam.want(V(lerp(0, Math.sin(orb) * 9.5, crane), lerp(6, 13, crane), lerp(11, Math.cos(orb) * 9.5, crane)), V(0, lerp(0, 1.4, crane), 0), lerp(42, 52, crane), crane > 0.5 ? 2 : 3);
      if (info.k < 0.05) ctx.cam.cut();
      if (pk) ctx.light.set(penLamp.position.x, 6, penLamp.position.z); else ctx.light.set(3, 8, 4);
      g.scale.setScalar(Math.max(0.001, k));
      const turn = t >= T0 && t < slam;
      ctx.bg = new THREE.Color(turn ? '#120a08' : '#0c0808');
      ctx.post.zoom = turn ? 0.12 + 0.25 * beat.env('kick', t, 0.15) : 0;
      ctx.post.flash = t >= slam ? 0.6 * Math.exp(-(t - slam) * 3) : 0;
      void kickT;
    },
  };
}

// ---------------------------------------------------------------- the slam / almost-seeing line: one pot breaks open and is mended in gold; then the rain rings it
function mended(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, -4.3, -7);
  const halves = [1, -1].map(sx => { const m = looks.mesh(potGeo('jar', 40, sx), 'kintsugi#pot'); m.scale.set(3, 3.4, 3); g.add(m); return m; });
  const seam = new THREE.Mesh(geo.box(0.08, 3.7, 0.08), glow(ctx, '#ffcf4a')); seam.position.set(0, 1.85, 1.5); g.add(seam);
  const brk = word(ctx, 'lead', 'break', span.t0), did = word(ctx, 'lead', 'did', span.t0), rain = word(ctx, 'lead', 'rain', span.t0 + 3);
  const bT = brk?.t ?? span.t0 + 1, dT = did?.t ?? span.t0 + 5, rT = rain?.t ?? span.t0 + 8.5;
  const N = 160, drops = inst(geo.box(0.02, 0.45, 0.02), looks.basic('#9ab0d8', { transparent: true, opacity: 0.5, depthWrite: false }), N); g.add(drops);
  const ring = rings(ctx, 8, '#ffe2a0', 0.04); g.add(ring);
  const bells = [...notesIn(ctx, 'bells', span.t0, span.t1 + 2), ...notesIn(ctx, 'celesta', span.t0, span.t1 + 2)].sort((a, b) => a[0] - b[0]).map(n => ({ t: n[0], s: 0.6 + (n[2] % 12) / 20 }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const open = smooth(bT, bT + 0.35, t) * (1 - smooth(dT, dT + 1.6, t));
      halves[0].position.x = 1.2 * open; halves[1].position.x = -1.2 * open;
      halves[0].rotation.z = -0.15 * open; halves[1].rotation.z = 0.15 * open;
      const gold = smooth(dT + 0.6, dT + 2, t);
      seam.visible = gold > 0.01; seam.scale.set(1 + gold, Math.max(0.001, gold), 1);
      looks.P('kintsugi#pot').set('uWidth', lerp(0.006, 0.09, gold)).set('uGlint', 0.2 + 1.6 * gold).set('uBranch', 0.2 + 1.2 * gold);
      const rk = smooth(rT - 0.5, rT + 1, t);
      for (let i = 0; i < N; i++) {
        const h1 = hash(i * 1.7), h2 = hash(i * 3.1 + 2), h3 = hash(i * 7.7 + 5);
        if (rk <= h3) { drops.hide(i); continue; }
        const ph = ((t * (0.8 + 0.3 * h3) + h1) % 1);
        drops.put(i, (h2 - 0.5) * 18, 12 - ph * 13, -2 - h3 * 6, 0, 0, 0.05);
      }
      drops.done();
      ring.show(bells.filter(b => b.t >= rT - 0.1), t, (r, e) => r.position.set(0, 1.5 + 0.5 * hash(e.t), 0.6), 2.2, 4);
      const a = ctx.almost;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(lerp(-3, 3, gold), 4, 9 - 2 * a);
      ctx.bg = new THREE.Color('#0a0808').multiplyScalar(1 - 0.6 * a);
      ctx.post.vignette = 0.25 + 0.4 * a;
    },
  };
}

// ---------------------------------------------------------------- verse 3, the small lines: a thumbprint whose whorls stop at a slick white place
function thumb(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(3.2, 1.2, -9);
  const segs = [];
  const scar = (x, y) => ((x - 0.55) ** 2) / 0.35 + ((y + 0.35) ** 2) / 0.2 < 1;
  for (let i = 1; i <= 16; i++) {
    const rx = 0.18 * i, ry = 0.24 * i;
    let prev = null;
    for (let j = 0; j <= 90; j++) {
      const a = j / 90 * Math.PI * 2;
      const x = Math.cos(a) * rx + Math.sin(a * 3 + i) * 0.02, y = Math.sin(a) * ry * (a > Math.PI ? 0.75 : 1) - 0.2 * (a > Math.PI ? 1 : 0) * (i / 16);
      const p = scar(x, y) ? null : [x, y];
      if (p && prev) segs.push(prev[0], prev[1], 0, p[0], p[1], 0);
      prev = p;
    }
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  const print = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color('#6a5444'), transparent: true, opacity: 0.6 }));
  g.add(print);
  const pale = new THREE.Mesh(geo.sphere(1, 24), looks.basic('#c9b8a6', { transparent: true, opacity: 0.18, depthWrite: false })); pale.scale.set(0.55, 0.42, 0.01); pale.position.set(0.55, -0.35, 0); g.add(pale);
  const ember = new THREE.Mesh(geo.ico(0.08, 1), glow(ctx, '#ff8a3a')); ember.position.set(-6, -4.5, 2); g.add(ember);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      print.material.opacity = 0.55 * k; pale.material.opacity = 0.2 * k;
      g.rotation.z = -0.25 + Math.sin(t * 0.2) * 0.03;
      ember.scale.setScalar(0.8 + 0.3 * Math.sin(t * 2));
      ctx.light.set(-2, 2, 8);
      ctx.bg = new THREE.Color('#0a0808');
    },
    dispose() { print.material.dispose(); pale.material.dispose(); },
  };
}

// ---------------------------------------------------------------- the sermon: the kiln opens and every true shape comes out, all different; the door shuts behind them
function shapes(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.2, -14);
  const K = kiln(ctx); K.group.scale.setScalar(2.6); K.group.position.set(0, 0, -6); g.add(K.group);
  const ground = new THREE.Mesh(geo.plane(60, 30), looks.floor('tenebrism')); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.4; g.add(ground);
  const ids = ['kintsugi', 'blue-willow', 'encaustic-wax', 'gem-fire', 'thermal-cam', 'fresco-plaster', 'tenebrism', 'kintsugi#pot', 'blue-willow'];
  const pots = ids.map((id, i) => { const m = looks.mesh(potGeo(POT_KINDS[i % 5], 32), id); g.add(m); return m; });
  const nobody = word(ctx, 'lead', 'nobody', span.t0 + 4)?.t ?? span.t0 + 5;
  const back = word(ctx, 'lead', 'back', span.t0 + 4)?.t ?? span.t1 - 1;
  const snares = hits(beat, 'snare', span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      pots.forEach((m, i) => {
        const out = snares[i] ?? span.t0 + i * 0.6;
        const p = easeOut(clamp((t - out) / 1.2));
        const x = (i - (pots.length - 1) / 2) * 2.3;
        m.position.set(lerp(0, x, p), 0, lerp(-4.5, 2.5 + Math.abs(i - 4) * -0.3, p));
        m.scale.setScalar(Math.max(0.001, (0.3 + 0.9 * p) * (1.2 + 0.4 * hash(i))));
        m.rotation.y = t * 0.3 + i;
      });
      const shut = smooth(nobody, back + 0.5, t);
      K.mouth.scale.set(1, Math.max(0.001, 1 - shut), 1); K.inner.scale.set(0.55, Math.max(0.001, 0.6 * (1 - shut)), 1); K.halo.scale.set(1.4 * (1 - shut) + 0.01, 1.2 * (1 - shut) + 0.01, 0.2);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 3, -6 + 10 * smooth(span.t0, span.t0 + 4, t));
      ctx.bg = new THREE.Color('#120a08');
      ctx.fog = 0.01;
    },
  };
}

// ---------------------------------------------------------------- final chorus (with Hollis): a wall of finished, glazed pots; two lights, his and hers, sweep them
function glazeWall(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.z = -16;
  const ROWS = 5, COLS = 13, n = ROWS * COLS;
  const ids = ['kintsugi', 'blue-willow', 'gem-fire'];
  const I = ids.map((id, j) => inst(potGeo(POT_KINDS[j + 1], 20), looks.mat(id), n));
  I.forEach(m => g.add(m));
  for (let r = 0; r < ROWS; r++) { const s = looks.mesh(geo.box(30, 0.2, 1.4), 'tenebrism'); s.position.set(0, -6 + r * 3 - 0.12, 0); g.add(s); }
  const his = new THREE.Mesh(geo.sphere(1, 20), glow(ctx, '#3a2c0c')), hers = new THREE.Mesh(geo.sphere(1, 20), glow(ctx, '#3a1424'));
  his.scale.set(2.5, 12, 0.5); hers.scale.set(2.5, 12, 0.5); g.add(his, hers);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const title = word(ctx, 'lead', 'kiln', span.t0)?.t ?? span.t1 - 3;
  const ring = rings(ctx, 6, '#fff0c0', 0.03); g.add(ring);
  const ev = [0, 1, 2, 3, 4].map(i => ({ t: title + i * SPB * 0.5, s: 1 + 0.3 * i }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.2);
      const nk = passed(kicks, t);
      const hx = Math.sin(t * 0.6) * 12, sx = Math.sin(t * 0.6 + Math.PI * 0.85) * 12;
      his.position.set(hx, 0, 1); hers.position.set(sx, 0, 1.2);
      const white = smooth(title, title + 0.4, t) * (1 - smooth(title + 2.5, title + 3.5, t));
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const id = r * COLS + c, kind = (r + c) % 3, x = (c - (COLS - 1) / 2) * 2.2, y = -6 + r * 3;
        const wave = (c + r + nk) % 6 === 0 ? kick * 0.3 : 0;
        const s = 1.15 + 0.3 * hash(id) + white * 0.25 * Math.sin(t * 20 + id);
        I.forEach((m, mi) => mi === kind ? m.put(id, x, y + wave, 0, 0, id + t * 0.15, 0, s) : m.hide(id));
      }
      I.forEach(m => m.done());
      ring.show(ev, t, r => r.position.set(0, 0, 1.5), 1.6, 12);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(hx * 0.5, 4, 2 + kick * 2);
      ctx.bg = new THREE.Color('#0e0806').lerp(new THREE.Color('#3a2010'), white);
      ctx.post.aberration = 0.12 * kick;
    },
  };
}

// ---------------------------------------------------------------- the shout: "I'll carry it myself!" — one pot lifted up through a column of fire
function shout(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -1, -12);
  const pot = looks.mesh(potGeo('jar', 40), 'kintsugi'); pot.scale.setScalar(1.8); g.add(pot);
  const F = 30, fl = flames(ctx, F, '#ff6a14'); g.add(fl);
  const spk = sparks(ctx, 120, '#ffcf7a'); g.add(spk);
  const ring = rings(ctx, 6, '#fff0c0', 0.04); g.add(ring);
  const my = word(ctx, 'hollis', 'myself', span.t0)?.t ?? span.t0 + 2;
  const glazed = word(ctx, 'lead', 'glazed', span.t0)?.t ?? span.t0 + 6;
  const crowd = (ctx.music.voices.kilncrowd?.words || []).filter(w => w.t >= span.t0 && w.t < span.t1 && bare(w.text) === 'fire').map(w => ({ t: w.t, s: 1 }));
  const ev = [{ t: my, s: 1 }, { t: glazed, s: 1.4 }, ...crowd].sort((a, b) => a.t - b.t);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.2), up = easeInOut(smooth(span.t0, my + 0.3, t));
      pot.position.y = -5 + 6.5 * up; pot.rotation.y = t * 0.8;
      for (let i = 0; i < F; i++) { const a = i / F * Math.PI * 2, r = 1.4 + 0.4 * hash(i); fl.flame(i, t, Math.cos(a) * r, -7, Math.sin(a) * r, (2 + 3 * kick + 2 * up) * (0.6 + 0.5 * hash(i * 3)), 0.6); }
      fl.done();
      spk.run(t, { x: 0, y: -4, z: 0, sx: 4, sz: 3, vy: 6, vx: 4, life: 2, size: 0.09, amount: 0.5 + 0.5 * kick });
      ring.show(ev, t, r => r.position.set(0, pot.position.y + 1.5, 1), 1.2, 7);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 2, 4);
      ctx.bg = new THREE.Color('#1a0904');
      ctx.post.aberration = 0.2 * kick;
    },
  };
}

// ---------------------------------------------------------------- last chorus: the kiln's mouth fills the sky; it breathes in on every crowd shout; he feeds it gently
function maw(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -2, -24);
  const NB = 34, bricks = inst(geo.rbox(1.6, 1.1, 2.2, 0.12), looks.mat('tenebrism'), NB * 2); g.add(bricks);
  const arch = (u, r) => { const a = Math.PI * u; return V(-Math.cos(a) * r, Math.sin(a) * r * 1.15 - 4, 0); };
  for (let i = 0; i < NB; i++) for (let j = 0; j < 2; j++) {
    const u = i / (NB - 1), p = arch(u, 13 + j * 1.25), a = Math.PI * u;
    bricks.put(i * 2 + j, p.x, p.y, -j * 0.4, 0, 0, a - Math.PI / 2 + (j ? 0.04 : -0.04));
  }
  bricks.done();
  const inner = new THREE.Mesh(geo.sphere(1, 40), glow(ctx, '#4a1204')); inner.scale.set(11, 13, 0.5); inner.position.set(0, -4, -3); g.add(inner);
  const core = new THREE.Mesh(geo.sphere(1, 40), glow(ctx, '#6a3010')); core.scale.set(5, 6, 0.5); core.position.set(0, -4, -2.5); g.add(core);
  const spk = sparks(ctx, 220, '#ffc26a'); g.add(spk);
  const pots = POT_KINDS.map((kind, i) => { const m = looks.mesh(potGeo(kind, 24), 'fresco-plaster#clay'); m.scale.setScalar(1.6); g.add(m); return m; });
  const crowd = (ctx.music.voices.kilncrowd?.words || []).filter(w => w.t >= span.t0 && w.t < span.t1 && bare(w.text) === 'fire').map(w => w.t);
  const title = word(ctx, 'lead', 'kiln', span.t0)?.t ?? span.t1 - 4;
  const ring = rings(ctx, 6, '#fff0c0', 0.025); g.add(ring);
  const ev = [0, 1, 2, 3, 4, 5].map(i => ({ t: title + i * SPB, s: 1 + 0.25 * i }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.25);
      const n = passed(crowd, t), last = n ? crowd[n - 1] : -9, inhale = Math.exp(-(t - last) / 0.9) * (n ? 1 : 0);
      const white = smooth(title, title + 0.6, t);
      inner.scale.set(11 * (1 + 0.08 * kick - 0.1 * inhale), 13 * (1 + 0.06 * kick), 0.5);
      core.scale.set(4 + 3 * white + 1.2 * kick, 5 + 3 * white, 0.5);
      // the breath: sparks flow out on the kick, are drawn in after each shout
      spk.run(t, { x: 0, y: -8, z: 3, sx: 22, sz: 6, vy: 3 - 6 * inhale, vx: 1, life: 2.6, size: 0.12, amount: 0.6 + 0.4 * white });
      // the pots go in, one per shout, gently
      pots.forEach((m, i) => {
        const at = crowd[i * 2] ?? Infinity, p = clamp((t - at) / (SPB * 6));
        m.visible = p > 0 && p < 1;
        m.position.set((i - 2) * 3.2 * (1 - easeIn(p)), -10 + 4 * Math.sin(p * Math.PI) * 0.4, lerp(8, -2, easeInOut(p)));
      });
      ring.show(ev, t, r => r.position.set(0, -2, 2), 1.6, 14);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 0, -10 + 6 * kick);
      ctx.bg = new THREE.Color('#140604').lerp(new THREE.Color('#4a1404'), white * 0.6);
      ctx.post.flash = white * 0.3 * Math.exp(-Math.max(0, t - title) * 1.5);
      ctx.post.aberration = 0.15 * kick + 0.3 * white;
    },
  };
}

// ---------------------------------------------------------------- stretch 3: the last firing: sparks go up out of the chimney and stay, as stars
function stars(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const K = kiln(ctx); K.group.scale.setScalar(2.2); K.group.position.set(0, -6, -10); g.add(K.group);
  const N = 260, st = inst(geo.ico(0.07, 0), glow(ctx, '#ffd890'), N); g.add(st);
  const top = V(0.9 * 2.2, -6 + 3.8 * 2.2, -10 - 0.9 * 2.2);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), u = (t - span.t0);
      for (let i = 0; i < N; i++) {
        const born = hash(i * 1.3) * (span.t1 - span.t0) * 0.8, a = u - born;
        if (a < 0) { st.hide(i); continue; }
        const goal = V((hash(i * 2.1) - 0.5) * 40, 4 + hash(i * 3.3) * 18, -24 - hash(i * 4.4) * 10);
        const p = easeOut(clamp(a / 2.2));
        const x = lerp(top.x, goal.x, p) + Math.sin(a * 3 + i) * 0.3 * (1 - p), y = lerp(top.y, goal.y, p), z = lerp(top.z, goal.z, p);
        const tw = p >= 1 ? 0.6 + 0.4 * Math.sin(t * 3 + i) : 1.4 - 0.6 * p;
        st.put(i, x, y, z, 0, 0, 0, tw);
      }
      st.done();
      g.scale.setScalar(Math.max(0.001, k));
      ctx.cam.want(V(0, lerp(-1, 3, info.u), 12), V(0, lerp(2, 6, info.u), -10), 50, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 2, 0);
      ctx.bg = new THREE.Color('#05060f');
      ctx.fog = 0.008;
    },
  };
}

// ---------------------------------------------------------------- outro score: dawn while Hollis hums; the kiln cools to a dark dome
function dawn(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const K = kiln(ctx); K.group.scale.setScalar(2.4); K.group.position.set(-6, -6, -18); g.add(K.group);
  const hill = new THREE.Mesh(geo.sphere(1, 40), looks.floor('tenebrism')); hill.scale.set(40, 10, 14); hill.position.set(0, -16, -24); g.add(hill);
  const sun = new THREE.Mesh(geo.sphere(1, 32), glow(ctx, '#ffb070')); sun.position.set(8, -6, -40); g.add(sun);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), u = info.u;
      const cool = smooth(span.t0, span.t1, t);
      K.halo.scale.set(1.4 * (1 - cool) + 0.01, 1.2 * (1 - cool) + 0.01, 0.2);
      K.mouth.material = cool > 0.6 ? looks.basic('#3a1a10') : looks.basic('#ff8a2a');
      sun.scale.setScalar(3 + 4 * u); sun.position.y = -8 + 6 * u;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(8, -2 + 6 * u, -10);
      ctx.bg = new THREE.Color('#0a0c1c').lerp(new THREE.Color('#5a3a3a'), u * 0.7);
      ctx.fog = 0.012;
    },
  };
}

// ---------------------------------------------------------------- stretch 4 (outro): the door opens on one mended pot; it rings once; dark
function cooled(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const pot = looks.mesh(potGeo('jar', 48), 'kintsugi'); pot.scale.setScalar(2.4); pot.position.set(0, -2.4, -2); g.add(pot);
  const floorM = new THREE.Mesh(geo.cyl(5, 5, 0.2, 48), looks.floor('tenebrism')); floorM.position.set(0, -2.6, -2); g.add(floorM);
  const ring = rings(ctx, 6, '#ffe7b0', 0.03); g.add(ring);
  const bells = [...notesIn(ctx, 'bells', span.t0, span.t1), ...notesIn(ctx, 'celesta', span.t0, span.t1)].sort((a, b) => a[0] - b[0]).map(n => ({ t: n[0], s: 0.8 }));
  return {
    group: g,
    update(t, info) {
      const k = fade(info), end = smooth(span.t1 - 3, span.t1, t);
      pot.rotation.y = t * 0.15;
      ring.show(bells, t, r => r.position.set(0, 0.2, -1), 2.4, 5);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.cam.want(V(0, 1.2, lerp(9, 7, info.u)), V(0, -0.6, -2), 40, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-3, 4, 4);
      looks.P('kintsugi').set('uGlint', 1.8).set('uWidth', 0.06);
      ctx.bg = new THREE.Color('#0c0908');
      ctx.post.dim = end;
      void music;
    },
  };
}

// ---------------------------------------------------------------- the shader score
const SECTIONS = [[0, 'intro'], [16, 'verse'], [48, 'pre'], [64, 'chorus'], [92, 'tag'], [104, 'hollis'], [152, 'peak'], [160, 'stop'],
  [164, 'thanks'], [184, 'chorus'], [212, 'tag'], [224, 'turn'], [288, 'slam'], [312, 'small'], [328, 'sermon'], [344, 'chorus'],
  [376, 'shout'], [392, 'chorus'], [424, 'end'], [432, 'outro']];
const sectionAt = b => { let s = SECTIONS[0][1]; for (const [b0, n] of SECTIONS) if (b >= b0) s = n; return s; };

function shade(t, ctx) {
  const L = ctx.looks, B = ctx.beat, M = ctx.music, b = B.beat(t), sec = sectionAt(b);
  const kick = B.env('kick', t, 0.14), clap = B.env('clap', t, 0.12);
  const heat = clamp(b / 440);                                   // the kiln heats across the whole song
  const kin = L.P('kintsugi'), wil = L.P('blue-willow'), wax = L.P('encaustic-wax'), gem = L.P('gem-fire'), th = L.P('thermal-cam'), fr = L.P('fresco-plaster'), ten = L.P('tenebrism');
  const hollisHeld = (() => { const w = M.word('hollis', t); return w && w.end - w.t > 0.8 ? clamp((t - w.t) / (w.end - w.t)) : 0; })();
  if (sec === 'verse' || sec === 'pre' || sec === 'intro' || sec === 'small') {
    // telling: raw clay; matte, coarse, cool, thin cracks
    kin.set('uWidth', 0.012).set('uGlint', 0.4);
    wil.set('uGloss', 0.35).set('uPool', 0.2);
    wax.set('uGlow', 0.4).set('uSheen', 0.5);
    gem.set('uFlash', 0.9).set('uTwinkle', 0.2);
    th.set('uBias', -0.15 + 0.15 * heat).set('uGain', 0.7);
    fr.set('uFlaking', sec === 'pre' ? 0.5 + 0.5 * smooth(TB(48), TB(56), t) : 0.3).set('uCracks', 1.2);
    ten.set('uBeam', 0.35);
  } else if (sec === 'chorus' || sec === 'shout' || sec === 'tag') {
    // firing: glossy, gold, hot; pumping on the stomp
    kin.set('uWidth', 0.05 + 0.04 * kick).set('uGlint', 1.4 + 0.6 * kick).set('uBranch', 1.3);
    wil.set('uGloss', 1.5).mul('uPool', 1 + clap).set('uCrackle', 0.3);
    wax.set('uGlow', 1.4 + 0.6 * kick).set('uSheen', 1.6);
    gem.set('uFlash', 1.4 + 0.6 * clap).set('uTwinkle', 1.2).set('uFire', 1.6);
    th.set('uBias', 0.15 + 0.2 * heat + 0.1 * kick).set('uGain', 1.2 + 0.3 * kick);
    fr.set('uFlaking', 0.1).set('uBloom', 0.9);
    ten.set('uBeam', 0.9 + 0.3 * kick);
  } else if (sec === 'hollis' || sec === 'peak' || sec === 'thanks') {
    // her verse: warm and growing; held notes widen the gold; the peak burns white
    const up = sec === 'peak' ? 1 : smooth(TB(104), TB(152), t);
    kin.set('uWidth', 0.02 + 0.05 * hollisHeld + 0.03 * up).set('uGlint', 0.8 + up).set('uBranch', 0.6 + 0.8 * up);
    wil.set('uGloss', 0.8 + 0.6 * up);
    wax.set('uGlow', 0.8 + 0.8 * up + 0.6 * hollisHeld).set('uDepth', 1.5);
    gem.set('uTwinkle', 0.4 + 0.8 * up).set('uFlash', 0.8 + 0.6 * clap);
    th.set('uBias', -0.05 + 0.3 * up + (sec === 'peak' ? 0.15 * hollisHeld : 0)).set('uGain', 0.9 + 0.5 * up);
    ten.set('uBeam', 0.5 + 0.5 * up);
  } else if (sec === 'stop') {
    kin.set('uGlint', 0).set('uWidth', 0.008); gem.set('uFlash', 0).set('uTwinkle', 0); wax.set('uGlow', 0.1); th.set('uGain', 0.4); ten.set('uBeam', 0.18);
  } else if (sec === 'turn') {
    // THE TURN: each soloist plays one material, note by note; nowhere else do the letters answer single instruments
    const f = M.env('fiddle', t, 0.1), m = M.env('mandolin', t, 0.08), bj = M.env('banjo', t, 0.1), mb = M.env('morphbass3', t, 0.2);
    gem.set('uFlash', 0.4 + 1.6 * f).set('uFacets', 2 + 6 * M.height('fiddle', t)).set('uTwinkle', 2 * f);
    wil.set('uCrackle', 0.3 + 1.2 * m).set('uGloss', 1.6).set('uScale', 1.5 + 3 * M.height('mandolin', t));
    kin.set('uGlint', 0.6 + 1.4 * bj).set('uBranch', 1.5).set('uScale', 1 + 2 * bj).set('uWidth', 0.03 + 0.06 * mb);
    th.set('uGain', 0.8 + 0.8 * mb).set('uBias', 0.1 + 0.3 * mb).set('uBands', 30).set('uScan', 0.5);
    wax.set('uBrush', 2.4).set('uGlow', 0.6 + 1.4 * Math.max(f, m, bj));
    fr.set('uCracks', 2).set('uFlaking', 1);
    ten.set('uBeam', 0.4 + 1.0 * Math.max(f, m, bj, mb));
  } else if (sec === 'slam') {
    // the mend: cracks open on "break", then fill with gold
    const brk = TB(292), did = TB(299);
    kin.set('uWidth', lerp(0.008, 0.12, smooth(brk, did + 2, t))).set('uGlint', 0.2 + 1.5 * smooth(did, did + 2, t)).set('uBranch', 1.5);
    wil.set('uGloss', 0.6).set('uCrackle', 1.4);
    gem.set('uFlash', 0.2).set('uTwinkle', 0.2);
    ten.set('uBeam', 0.25);
  } else if (sec === 'sermon') {
    kin.set('uWidth', 0.04).set('uGlint', 1.4); wil.set('uGloss', 1.3); wax.set('uGlow', 1.2); gem.set('uFlash', 1); ten.set('uBeam', 0.8);
  } else {
    kin.set('uGlint', 1.2); wax.set('uGlow', 0.6); th.set('uBias', 0.1 * (1 - smooth(TB(432), TB(452), t)));
  }
  ctx.post.aberration = Math.max(ctx.post.aberration, sec === 'chorus' ? 0.08 * kick : 0);
  ctx.post.grain = sec === 'turn' ? 0.08 : 0.04;
}

export default {
  shaders: {
    signature: 'kintsugi',
    set: ['kintsugi', 'blue-willow', 'encaustic-wax', 'gem-fire', 'thermal-cam', 'fresco-plaster', 'tenebrism'],
    extra: ['kintsugi#pot', 'fresco-plaster#clay', 'encaustic-wax#wall', 'thermal-cam#kiln', 'floor:fresco-plaster', 'floor:tenebrism'],
  },
  moments: {
    turn: { from: { beat: 224 }, to: { beat: 288 } },
    small: ['See the slick white place', "I didn't have to touch"],
    almost: ['Nobody had to break me', 'They did, so they had to'],
    hero: ['true'], dragon: ['dragon', "dragon's", 'maw'],
  },
  stretches: ['wheelIntro', 'swing', 'wheel', 'stars', 'cooled'],
  score: [
    { scene: 'cinderPath', from: { beat: 16 }, to: { beat: 48 } },
    { scene: 'rainPots', from: { beat: 48 }, to: { beat: 64 } },
    { scene: 'shelves', from: { beat: 64 }, to: { beat: 92 } },
    { scene: 'seam', from: { beat: 100 }, to: { beat: 120 } },
    { scene: 'wolf', from: { beat: 120 }, to: { beat: 136 } },
    { scene: 'creek', from: { beat: 136 }, to: { beat: 144 } },
    { scene: 'quilt', from: { beat: 144 }, to: { beat: 160 } },
    { scene: 'punch', from: { beat: 160 }, to: { beat: 164 } },
    { scene: 'kindling', from: { beat: 164 }, to: { beat: 184 } },
    { scene: 'chimney', from: { beat: 184 }, to: { beat: 212 } },
    { scene: 'mended', from: { beat: 290 }, to: { beat: 312 } },
    { scene: 'thumb', from: { beat: 312 }, to: { beat: 328 } },
    { scene: 'shapes', from: { beat: 328 }, to: { beat: 344 } },
    { scene: 'glazeWall', from: { beat: 344 }, to: { beat: 376 } },
    { scene: 'shout', from: { beat: 376 }, to: { beat: 392 } },
    { scene: 'maw', from: { beat: 392 }, to: { beat: 422 } },
    { scene: 'dawn', from: { beat: 430 }, to: { beat: 454 } },
  ],
  shade,
  scenes: { wheelIntro, cinderPath, rainPots, shelves, swing, seam, wolf, creek, quilt, punch, kindling, chimney, wheel, mended, thumb, shapes, glazeWall, shout, maw, stars, dawn, cooled },
  motif: ctx => { const m = ctx.looks.mesh(potGeo('jar', 40), 'kintsugi'); m.scale.setScalar(1.3); m.position.y = -0.7; return m; },
};

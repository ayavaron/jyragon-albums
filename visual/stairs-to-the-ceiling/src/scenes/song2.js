// 2. Emperor of Getting Up (feat. Deacon Ray Mobley): the square, the statue, the decree, the stamp, the coin.
// Everything lands on the One. The statue is pulled down and is up again by the next downbeat; the pardons are
// stamped with his face; the Turn is the One alone: a dark hall where each counted "One." lights one pillar further
// away than the last, a tape loop of "get up" slows into a breath the whole room takes, and the band crashes back in A.
//
// Section map (beats, 112 bpm, a bar = 4 beats, the One = every beat divisible by 4): count-in 0 · intro 8 · verse 1 32
// · pre 1 64 · chorus 1 80 · post 112 · verse 2 (Deacon) 128 · pre 2 160 · chorus 2 176 · preach 208 · sermon 240
// · build 256 · Turn 264 (counts 268/272/276.5/282/289, red line 292, tape 268-312, pardon me 312, Nobody 322.5)
// · bridge (A) 328 · final chorus 360 (A4 at 388) · outro 392 · last hit 440.
import * as THREE from 'three';
import { geo, inst, chair } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);
const TAU = Math.PI * 2;
const frac = x => x - Math.floor(x);
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };

const SECS = [['count', 0], ['intro', 8], ['verse', 32], ['pre', 64], ['chorus', 80], ['post', 112], ['verse2', 128], ['pre', 160],
  ['chorus', 176], ['preach', 208], ['sermon', 240], ['build', 256], ['turn', 264], ['bridge', 328], ['chorus', 360], ['outro', 392], ['hit', 440], ['end', 460]];
function sec(b) {
  let i = 0; while (i + 1 < SECS.length && b >= SECS[i + 1][1]) i++;
  const [kind, from] = SECS[i], to = SECS[i + 1] ? SECS[i + 1][1] : from + 16;
  return { kind, from, to, i, u: clamp((b - from) / (to - from)) };
}
// the One: 1 on the downbeat, decaying over d beats
const one = (b, d = 0.5) => Math.exp(-frac(b / 4) * 4 / d);

function matBag() {
  const list = [];
  const mk = (hex, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: C(hex), ...o }); list.push(m); return m; };
  mk.dispose = () => list.forEach(m => m.dispose());
  return mk;
}
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

// palette: night square, crimson velvet, gold, paper, stamp red
const INK = '#120c10', STONE_A = '#221a1e', STONE_B = '#2e242a', RED = '#d8282e', GOLD = '#f0c24a', PAPER = '#efe4cb';

// ------------------------------------------------------------------ props
// the statue: pivot at its feet, about 4.4 tall, one arm raised
function makeStatue(looks, id) {
  const g = new THREE.Group();
  const legs = looks.mesh(geo.rbox(0.9, 1.5, 0.55, 0.1), id); legs.position.y = 0.75; g.add(legs);
  const coat = looks.mesh(geo.cone(0.95, 2.4, 24), id); coat.position.y = 1.9; g.add(coat);
  const chest = looks.mesh(geo.cyl(0.42, 0.55, 1.2, 24), id); chest.position.y = 2.85; g.add(chest);
  const head = looks.mesh(geo.sphere(0.4, 24), id); head.position.y = 3.8; g.add(head);
  const arm = looks.mesh(geo.capsule(0.14, 1.2), id); arm.position.set(0.62, 3.75, 0); arm.rotation.z = -0.45; g.add(arm);
  const arm2 = looks.mesh(geo.capsule(0.13, 1.0), id); arm2.position.set(-0.6, 2.5, 0); arm2.rotation.z = -0.25; g.add(arm2);
  return g;
}
// a little man (one of the eleven), about 1 tall
function makeMan(mk, hex = '#0a0608') {
  const g = new THREE.Group();
  const b = new THREE.Mesh(geo.capsule(0.17, 0.5), mk(hex)); b.position.y = 0.42; g.add(b);
  const h = new THREE.Mesh(geo.sphere(0.15, 12), mk(hex)); h.position.y = 0.96; g.add(h);
  return g;
}
// the coin with his face: gold disc, a profile in relief
function makeCoin(looks, id = 'klimt-gold', face = 'copperplate') {
  const g = new THREE.Group();
  const disc = looks.mesh(geo.cyl(1, 1, 0.16, 48), id); disc.rotation.x = Math.PI / 2; g.add(disc);
  const rim = looks.mesh(geo.torus(0.95, 0.06, 48, 8), id); rim.position.z = 0.08; g.add(rim);
  const head = looks.mesh(geo.sphere(0.32, 24), face); head.scale.set(1, 1.1, 0.35); head.position.set(0.05, 0.2, 0.09); g.add(head);
  const nose = looks.mesh(geo.cone(0.08, 0.2, 12), face); nose.rotation.z = Math.PI / 2; nose.scale.set(1, 1, 0.5); nose.position.set(0.4, 0.2, 0.1); g.add(nose);
  const neck = looks.mesh(geo.rbox(0.3, 0.35, 0.08, 0.04), face); neck.position.set(-0.02, -0.25, 0.09); g.add(neck);
  return g;
}
// a marble square: a checker of instanced tiles; knock(i) offsets for the One
function makeFloor(g, mk, { n = 18, size = 2.2, y = -4, z = -12, ca = STONE_A, cb = STONE_B } = {}) {
  const N = n * n;
  const m = inst(geo.box(1, 1, 1), mk('#ffffff'), N);
  const c = new THREE.Color(), gold = C(GOLD);
  const tiles = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = (i - (n - 1) / 2) * size, zz = z + (k - (n - 1) / 2) * size;
    tiles.push({ x, z: zz, d: Math.hypot(x, zz - z) });
    m.setColorAt(tiles.length - 1, c.set((i + k) % 2 ? ca : cb)); tiles[tiles.length - 1].c = (i + k) % 2 ? ca : cb;
  }
  g.add(m);
  // wave(d) -> lift for a tile at distance d; tint(d) -> 0..1 extra light
  m.set = (wave, glow = null, centre = null) => {
    tiles.forEach((tl, i) => {
      const d = centre ? Math.hypot(tl.x - centre.x, tl.z - centre.z) : tl.d;
      const w = wave(d, tl);
      m.put(i, tl.x, y + w - 0.25, tl.z, 0, 0, 0, size * 0.97, 0.5, size * 0.97);
      if (glow) m.setColorAt(i, c.set(tl.c).lerp(gold, clamp(glow(d, tl))));
    });
    m.done();
  };
  m.tiles = tiles;
  return m;
}
// a light cone (spotlight beam), apex at its top
function beamMesh(mk, hex = '#fff0c8', r = 2, h = 14, op = 0.12) {
  const gm = new THREE.ConeGeometry(r, h, 32, 1, true); gm.translate(0, -h / 2, 0);
  const m = new THREE.Mesh(gm, mk(hex, { ...ADD, opacity: op, side: THREE.DoubleSide }));
  return m;
}

// ================================================================== 0-32: the square at night; the count; the statue rises on Deacon's calls
function square(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 16, size: 2.4, y: -4, z: -14 });
  const plinth = looks.mesh(geo.rbox(2.6, 1.6, 2.6, 0.08), 'linocut'); plinth.position.set(0, -3.2, -16); g.add(plinth);
  const statue = makeStatue(looks, 'copperplate'); statue.position.set(0, -2.4, -16); statue.scale.setScalar(1.25); g.add(statue);
  const spot = beamMesh(mk, '#fff0c8', 2.6, 20, 0.14); spot.position.set(0, 16, -16); g.add(spot);
  // the lamps around the square: they come on with the band's first One
  const LAMPS = 10, lamps = inst(geo.sphere(0.28, 12), mk('#ffe2a0'), LAMPS), posts = inst(geo.cyl(0.06, 0.08, 4, 8), mk('#0a0608'), LAMPS);
  for (let i = 0; i < LAMPS; i++) { const a = Math.PI + (i / (LAMPS - 1)) * Math.PI, x = Math.cos(a) * 14, z = -16 + Math.sin(a) * 9; posts.put(i, x, -2, z); lamps.put(i, x, 0.1, z); }
  posts.done(); g.add(posts); g.add(lamps);
  const T = b => beat.time(b);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), O = b >= 8 ? one(b, 0.6) : 0;
      const spotOn = smooth(0.8, 1.1, b);
      const band = smooth(7.9, 8.05, b);
      // the statue grows out of the plinth on "Get up!" and is all there by "Here he comes!"
      const rise = easeOut(smooth(14.5, 23, b));
      statue.scale.set(1.25, Math.max(0.001, 1.25 * rise), 1.25);
      statue.visible = rise > 0.01;
      const hail = smooth(28.5, 29.2, b) * (1 - smooth(30, 32, b));
      looks.P('copperplate').set('uContrast', 1.2 + 1.5 * hail);
      floor.set(d => O * 0.35 * Math.exp(-Math.pow((d - frac(b / 4) * 4 * 6), 2) / 3), d => 0.2 * band * O * Math.exp(-d / 8));
      spot.material.opacity = 0.14 * spotOn;
      lamps.visible = band > 0.5;
      ctx.post.dim = Math.max(ctx.post.dim, 0.7 * (1 - spotOn));
      ctx.post.flash = Math.max(ctx.post.flash, 0.25 * (b >= 8 && b < 9 ? Math.exp(-(b - 8) * 6) : 0));
      ctx.cam.want(V(0, lerp(4.5, 1.2, smooth(4, 32, b)), lerp(10, 12, smooth(4, 32, b))), V(0, lerp(-2, 0, smooth(4, 32, b)), -6), 40, 1.5);
      ctx.light.set(0, 10, -12);
      ctx.bg = C('#0c080c');
      ctx.fog = 0.02;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== verse 1: the coup (glove, eleven men and a pen, the loading dock, the tip)
function coup(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 16, size: 2.4, y: -4, z: -10 });
  const plinth = looks.mesh(geo.rbox(2.6, 1.6, 2.6, 0.08), 'linocut'); plinth.position.set(0, -3.2, -11); g.add(plinth);
  const rig = new THREE.Group(); rig.position.set(0, -2.4, -11); g.add(rig);
  const statue = makeStatue(looks, 'copperplate'); statue.scale.setScalar(1.5); rig.add(statue);
  const circlet = looks.mesh(geo.torus(0.42, 0.08, 32, 8), 'klimt-gold'); circlet.rotation.x = Math.PI / 2; g.add(circlet);
  // the velvet glove: palm and fingers, soft and huge
  const glove = new THREE.Group(); glove.scale.setScalar(1.7); g.add(glove);
  const palm = looks.mesh(geo.rbox(1.8, 0.6, 1.6, 0.28), 'velvet-sheen'); glove.add(palm);
  for (let i = 0; i < 4; i++) { const f = looks.mesh(geo.capsule(0.22, 0.9), 'velvet-sheen'); f.position.set(-0.66 + i * 0.44, -0.6, 0.6); f.rotation.x = 0.5; glove.add(f); }
  const thumb = looks.mesh(geo.capsule(0.24, 0.7), 'velvet-sheen'); thumb.position.set(1.0, -0.3, 0); thumb.rotation.z = 0.9; glove.add(thumb);
  const cuff = looks.mesh(geo.cyl(0.95, 0.95, 0.8, 32), 'velvet-sheen'); cuff.position.y = 0.6; glove.add(cuff);
  // eleven men and a fountain pen
  const men = Array.from({ length: 11 }, () => { const m = makeMan(mk); m.scale.setScalar(1.3); g.add(m); return m; });
  const pen = new THREE.Group(); g.add(pen);
  const barrel = looks.mesh(geo.cyl(0.32, 0.32, 4.4, 24), 'brushed-anodized'); barrel.position.y = 2.6; pen.add(barrel);
  const nib = looks.mesh(geo.cone(0.32, 0.9, 24), 'klimt-gold'); nib.rotation.x = Math.PI; nib.position.y = 0.45; pen.add(nib);
  const inkLine = new THREE.Mesh(geo.box(1, 0.04, 0.16), mk('#05030a')); g.add(inkLine);
  // the loading dock: a lit doorway at the left
  const dock = new THREE.Mesh(geo.box(4, 5, 0.1), mk('#ffcf8a')); dock.position.set(-14, -1.5, -14.5); g.add(dock);
  const truck = looks.mesh(geo.rbox(1.6, 0.12, 1.2, 0.04), 'brushed-anodized'); g.add(truck);
  const coins = Array.from({ length: 3 }, () => { const c = makeCoin(looks); c.scale.setScalar(0.7); g.add(c); return c; });
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), O = one(b, 0.5), kick = beat.env('kick', t, 0.12);
      floor.set(d => O * 0.18 * Math.exp(-d / 6));
      // line 1: the glove comes down over the head and lifts the circlet away (soft against rigid)
      const gIn = smooth(33, 36, b), gOut = smooth(37, 40, b);
      glove.position.set(lerp(3, 0.2, gIn) + gOut * 6, lerp(12, 5.6, gIn) + gOut * 7, -11);
      glove.rotation.set(0.25, 0, -0.2 + 0.25 * gIn);
      glove.visible = b < 41;
      circlet.position.set(glove.position.x * (gOut > 0 ? 1 : 0), 0, -11);
      circlet.position.y = gOut > 0 ? glove.position.y - 1.3 : 3.75;
      if (gOut <= 0) circlet.position.x = 0;
      circlet.visible = b < 41;
      // line 2: eleven men step in one per beat; the pen writes a line across the square
      men.forEach((m, i) => {
        const p = clamp((b - (40.5 + i * 0.5)) / 0.3);
        m.visible = p > 0 && b < 58;
        m.position.set(-11 + i * 2.2, -3.75 + (1 - backOut(p)) * 2, -6);
      });
      const w = smooth(44, 48, b);
      pen.position.set(lerp(-11, 11, w), -3.8 + (b > 48 ? (b - 48) * 3 : 0), -5); pen.rotation.z = 0.35;
      pen.visible = b > 43 && b < 50;
      inkLine.visible = b > 44 && b < 58;
      inkLine.scale.x = Math.max(0.001, 22 * w); inkLine.position.set(-11 + 11 * w, -3.73, -5);
      // line 3: the statue is tipped onto a hand truck and wheeled off to the dock
      const tip = smooth(48.5, 50, b), roll = smooth(50.5, 56, b);
      rig.position.set(lerp(0, -14, easeInOut(roll)), -2.4, -11 + lerp(0, -3, roll));
      rig.rotation.z = 0.32 * tip;
      truck.position.set(rig.position.x, -1.65, rig.position.z + 0.3); truck.visible = tip > 0;
      statue.visible = roll < 0.98;
      // line 4: he tips the movers: three coins flip up on the beats, then everything is still on "Then"
      coins.forEach((c, i) => {
        const st = 57 + i, p = clamp((b - st) / 1.4);
        c.visible = p > 0 && b < 62;
        c.position.set(-11 + i * 1.6, -2.5 + Math.sin(p * Math.PI) * 4, -13);
        c.rotation.set(p * TAU * 3, 0.3, 0);
      });
      looks.P('velvet-sheen').set('uSheenAmt', 1 + kick);
      ctx.light.set(2, 8, -6);
      ctx.bg = C('#0c080c');
      ctx.fog = 0.02;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== pre 1: cheek on the courtyard floor; the marble knocks on the One (stop-time)
function marble(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 22, size: 3, y: -3.5, z: -26, ca: '#6a5a60', cb: '#3e3238' });
  const rings = inst(geo.ring(0.92, 1, 64), mk('#ffe2a0', ADD), 4); g.add(rings);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const lastOne = Math.floor(b / 4) * 4, k = b - lastOne;
      const knock = Math.exp(-k * 5);
      floor.set((d, tl) => {
        const front = k * 9;                                      // a shock running out across the stone
        return 0.5 * Math.exp(-Math.pow(d - front, 2) / 4) * Math.exp(-k * 1.2) + 0.25 * knock * Math.exp(-d / 6);
      }, d => 0.6 * Math.exp(-Math.pow(d - k * 9, 2) / 3) * Math.exp(-k * 1.5), V(0, 0, -6));
      for (let i = 0; i < 4; i++) {
        const age = k + i * 4;
        if (age > 3.5) { rings.hide(i); continue; }
        rings.put(i, 0, -3.2, -6, -Math.PI / 2, 0, 0, 0.5 + age * 9);
      }
      rings.material.opacity = 0.5 * Math.exp(-k * 1.2);
      rings.done();
      // the cheek's-eye view: lying on the stone; at "GET UP!" the camera stands
      const up = smooth(78.5, 80, b);
      ctx.cam.want(V(0, lerp(-2.6, 0.4, up), 12), V(0, lerp(-2.8, 0, up), -6), 40, 6);
      ctx.textLock = 1;
      ctx.post.scrim = 0.15;
      ctx.lightAtCamera(2, 3, 6);
      ctx.post.flash = Math.max(ctx.post.flash, 0.1 * knock);
      ctx.bg = C('#0a0608');
      ctx.fog = 0.025;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== chorus 1: two statues flanking the words, pulled down on 2-3-4, up again on the One
function topple(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 16, size: 2.6, y: -5, z: -12 });
  const sts = [-1, 1].map(s => {
    const piv = new THREE.Group(); piv.position.set(s * 7.2, -4.8, -8); g.add(piv);
    const st = makeStatue(looks, 'copperplate'); st.scale.setScalar(1.6); if (s < 0) st.scale.x *= -1; piv.add(st);
    const rope = new THREE.Mesh(geo.box(1, 0.06, 0.06), mk('#c8a060')); g.add(rope);
    const base = looks.mesh(geo.rbox(2.6, 0.6, 2.6, 0.06), 'linocut'); base.position.set(s * 7.2, -4.9, -8); g.add(base);
    return { s, piv, rope };
  });
  const head = new THREE.Vector3();
  const b0 = beat.beat(span.t0);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), k = frac(b / 4) * 4;                    // beats since the One
      const title = smooth(b0 + 26.8, b0 + 27.2, b);                  // "UP!": both stand, huge
      const pull = title > 0 ? 0 : easeIn(smooth(0.6, 3.8, k));
      const snap = Math.exp(-k * 7) * Math.sin(k * 30) * 0.12;        // the snap upright on the One
      sts.forEach(o => {
        o.piv.rotation.z = o.s * (pull * 1.25 + snap);
        o.piv.scale.setScalar(1 + 0.35 * title);
        head.set(0, 6.6, 0).applyMatrix4(o.piv.matrixWorld);
        o.piv.updateMatrixWorld();
        head.set(0, 6.4 * (1 + 0.35 * title), 0); o.piv.localToWorld(head);
        const end = V(o.s * 18, -4.8, -4);
        o.rope.position.copy(head).add(end).multiplyScalar(0.5);
        o.rope.scale.x = head.distanceTo(end);
        o.rope.rotation.set(0, Math.atan2(-(end.z - head.z), end.x - head.x), Math.atan2(end.y - head.y, Math.hypot(end.x - head.x, end.z - head.z)));
        o.rope.visible = title === 0;
      });
      floor.set(d => one(b, 0.4) * 0.25 * Math.exp(-d / 5), d => 0.25 * one(b, 0.5) * Math.exp(-d / 6) + 0.6 * title * Math.exp(-d / 10));
      ctx.post.flash = Math.max(ctx.post.flash, 0.2 * title * (1 - smooth(b0 + 27.2, b0 + 29, b)));
      ctx.light.set(0, 9, 4);
      ctx.bg = C('#120a0e');
      ctx.fog = 0.015;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== post 1: "Horns!": a fanfare of bells thrust up on every brass stab
function horns(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const N = 14, bells = [];
  for (let i = 0; i < N; i++) {
    const h = new THREE.Group();
    const tube = looks.mesh(geo.cyl(0.12, 0.12, 6, 12), 'brushed-anodized'); tube.position.y = -3; h.add(tube);
    const bell = looks.mesh(geo.cone(1.0, 1.6, 32), 'pop-halftone'); bell.rotation.x = Math.PI; bell.position.y = 0.8; h.add(bell);
    g.add(h); bells.push(h);
  }
  const notes = (ctx.song.inst.brass || []).map(r => r[0]).filter(x => x >= span.t0 - 0.05 && x < span.t1);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), n = passed(notes, t);
      bells.forEach((h, i) => {
        const a = (i / (N - 1) - 0.5) * 2.4;
        // bell i jumps on every stab whose index lands on it; they fan up from below the frame
        const last = n - 1 - ((n - 1 - i) % N + N) % N;
        const age = last >= 0 && last < notes.length ? t - notes[last] : 9;
        const jump = Math.exp(-age * 5);
        const reach = 10 + 3 * jump;
        h.position.set(Math.sin(a) * reach, -14 + Math.cos(a) * reach, -12 - Math.abs(a) * 2);
        h.rotation.z = -a;
        h.scale.setScalar(Math.max(0.001, easeOut(info.in * 1.5) * (1 + 0.3 * jump)));
      });
      looks.P('pop-halftone').set('uDotSize', 14).color('uBase', GOLD, 0.8).color('uRim', RED, 0.7);
      ctx.light.set(0, 6, 4);
      ctx.bg = C('#140a10');
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== verse 2 (Deacon's praise): winter, spring, the decree folded into a balcony, the stamp
function seasons(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 16, size: 2.6, y: -5, z: -14 });
  const piv = new THREE.Group(); piv.position.set(-8, -4.8, -14); g.add(piv);
  const statue = makeStatue(looks, 'copperplate'); statue.scale.setScalar(1.3); piv.add(statue);
  // snow, then blossom
  const FL = 260, flakes = inst(geo.sphere(0.06, 6), mk('#ffffff'), FL), petals = inst(geo.plane(0.22, 0.14), mk('#ff9ab8', { side: THREE.DoubleSide }), 120);
  g.add(flakes); g.add(petals);
  const R = rng(4), fl = Array.from({ length: FL }, () => [R() * 36 - 18, R() * 20, R() * -18 - 4, R()]);
  // the decree: a sheet on the wall at the right that folds into a balcony
  // (staged low at the left, close to the camera, under Deacon's centre-stage lettering)
  const sheet = new THREE.Group(); sheet.position.set(-6.4, -3.6, -3.5); sheet.scale.setScalar(0.62); sheet.rotation.y = 0.3; g.add(sheet);
  const top = looks.mesh(geo.box(4, 2.6, 0.05), 'copperplate#decree'); top.position.y = 1.3; sheet.add(top);
  const floorHinge = new THREE.Group(); sheet.add(floorHinge);
  const slab = looks.mesh(geo.box(4, 1.6, 0.05), 'copperplate#decree'); slab.position.y = -0.8; floorHinge.add(slab);
  const railHinge = new THREE.Group(); railHinge.position.y = -1.6; floorHinge.add(railHinge);
  const rail = looks.mesh(geo.box(4, 1.2, 0.05), 'copperplate#decree'); rail.position.y = -0.6; railHinge.add(rail);
  // the stamp and the stamped pardons
  // the desk along the bottom edge, tilted toward us, under the lettering
  const desk = new THREE.Group(); desk.position.set(0, -3.95, -3.5); desk.rotation.x = 0.85; g.add(desk);
  const stamp = new THREE.Group(); stamp.scale.setScalar(1.2); desk.add(stamp);
  const head = looks.mesh(geo.rbox(1.4, 0.5, 1.4, 0.08), 'velvet-sheen'); stamp.add(head);
  const handle = looks.mesh(geo.cyl(0.18, 0.24, 1.4, 16), 'brushed-anodized'); handle.position.y = 0.9; stamp.add(handle);
  const knob = looks.mesh(geo.sphere(0.32, 16), 'brushed-anodized'); knob.position.y = 1.7; stamp.add(knob);
  const SH = 8;
  const sheets = inst(geo.box(1.6, 0.03, 2.1), looks.mat('copperplate#decree'), SH), seals = inst(geo.cyl(0.42, 0.42, 0.04, 32), mk(RED), SH), faces = inst(geo.sphere(0.16, 12), mk('#5a0a0e'), SH);
  desk.add(sheets); desk.add(seals); desk.add(faces);
  const hits = []; for (let x = 152; x < 160; x += 1) hits.push(beat.time(x));
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const winter = 1 - smooth(135, 138, b), spring = smooth(136, 139, b) * (1 - smooth(150, 154, b));
      piv.rotation.z = lerp(1.45, 0, easeOut(smooth(136.5, 138.5, b)));         // dragged down in the winter, on his feet by the spring
      fl.forEach((f, i) => {
        if (winter <= 0.01) { flakes.hide(i); return; }
        const y = 12 - frac(f[1] / 20 + (t * (0.18 + 0.1 * f[3]))) * 20;
        flakes.put(i, f[0] + Math.sin(t + i) * 0.3, y - 4, f[2], 0, 0, 0, winter);
      });
      flakes.done();
      for (let i = 0; i < 120; i++) {
        if (spring <= 0.01) { petals.hide(i); continue; }
        const f = fl[i], y = -5 + frac(f[1] / 20 + t * 0.12 * (0.6 + f[3])) * 18;
        petals.put(i, f[0] + Math.sin(t * 0.7 + i) * 1.2, y, f[2], t * (1 + f[3]), i, t * 0.6, spring);
      }
      petals.done();
      // the fold: the bottom of the sheet swings out to a floor, its last strip folds up to a railing
      const f1 = easeInOut(smooth(145, 148, b)), f2 = easeInOut(smooth(148, 150.5, b));
      floorHinge.rotation.x = f1 * Math.PI / 2;
      railHinge.rotation.x = -f2 * Math.PI / 2;
      sheet.visible = b > 143 && b < 152.5;
      // stamps on every beat of the last line; each pardon slides out to the left with his face on it
      const n = passed(hits, t);
      for (let i = 0; i < SH; i++) {
        if (i >= n) { sheets.hide(i); seals.hide(i); faces.hide(i); continue; }
        const age = t - hits[i], slide = smooth(0.25, 0.5, age) * 0;
        const x = 6 - (n - 1 - i) * 1.9;
        sheets.put(i, x, 0, 0, 0, 0.05, 0); seals.put(i, x, 0.03, -0.1); faces.put(i, x + 0.05, 0.06, -0.1, 0, 0, 0, 1, 0.3, 1);
      }
      sheets.done(); seals.done(); faces.done();
      const lastHit = n ? hits[n - 1] : -9, nextHit = n < hits.length ? hits[n] : -9;
      const sp = n ? clamp((t - lastHit) / (beat.spb * 0.9)) : 1;
      const lift = b < 152 ? 1 : Math.sin(Math.min(1, sp) * Math.PI / 2);
      stamp.position.set(6, 0.3 + 1.8 * lift, -0.1);
      stamp.visible = b > 150.5;
      looks.P('copperplate#decree').set('uDensity', 30).color('uPaper', '#f3e3c0', 1);
      ctx.light.set(4, 8, 2);
      ctx.bg = C(winter > 0.5 ? '#0e1018' : '#140c10');
      ctx.fog = 0.02;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== pre 2: the table laid, chairs for eleven, his up on the One
function table(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const top = looks.mesh(geo.rbox(3, 0.2, 22, 0.06), 'velvet-sheen'); top.position.set(0, -2.2, -18); g.add(top);
  const legs = inst(geo.box(0.2, 2, 0.2), mk('#1a0e10'), 4); [[-1.3, -8], [1.3, -8], [-1.3, -28], [1.3, -28]].forEach(([x, z], i) => legs.put(i, x, -3.3, z)); legs.done(); g.add(legs);
  const plates = inst(geo.cyl(0.4, 0.4, 0.05, 24), looks.mat('klimt-gold'), 11); g.add(plates);
  const chairs = [];
  for (let i = 0; i < 11; i++) { const c = chair(looks, 'linocut'); c.scale.setScalar(1.4); g.add(c); chairs.push(c); }
  const head = chair(looks, 'klimt-gold'); head.scale.setScalar(2.4); head.position.set(0, -4.3, -30.2); g.add(head);
  const seat = i => { const side = i % 2 ? 1 : -1, row = Math.floor(i / 2); return { side, x: side * 2.4, z: -9.5 - row * 3.4 }; };
  const floor = new THREE.Mesh(geo.box(40, 0.1, 60), mk('#140c0e')); floor.position.set(0, -4.35, -20); g.add(floor);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      for (let i = 0; i < 11; i++) {
        const s = seat(i), pp = clamp((b - (161 + i * 0.5)) / 0.3);
        if (pp <= 0) plates.hide(i); else plates.put(i, s.side * 0.8, -2.07, s.z, 0, 0, 0, backOut(pp));
        const cp = clamp((b - (168.5 + i * 0.5)) / 0.35), c = chairs[i];
        c.visible = cp > 0;
        c.position.set(s.x, -4.3 + (1 - easeOut(cp)) * 3, s.z);
        c.rotation.y = -s.side * Math.PI / 2;
      }
      plates.done();
      // his chair at the head is lying down until the One at 172, then up
      const up = backOut(clamp((b - 172) / 0.4), 2);
      head.rotation.x = lerp(-Math.PI / 2, 0, up);
      const dark = smooth(174.5, 175.8, b);
      ctx.post.dim = Math.max(ctx.post.dim, 0.5 * dark);
      ctx.light.set(0, 6, -10);
      ctx.bg = C('#100a0c');
      ctx.fog = 0.02;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== chorus 2: a square full of statues, toppling in a wave, all up on the One
function manyStatues(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 20, size: 2.4, y: -5, z: -18 });
  const COLS = 11, ROWS = 6, N = COLS * ROWS;
  const bodies = inst(geo.cone(0.5, 2.2, 16), looks.mat('copperplate#crowd'), N), heads = inst(geo.sphere(0.3, 16), looks.mat('copperplate#crowd'), N), arms = inst(geo.capsule(0.09, 0.8), looks.mat('copperplate#crowd'), N);
  g.add(bodies); g.add(heads); g.add(arms);
  const cells = [];
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) cells.push({ x: (k - (COLS - 1) / 2) * 3, z: -10 - r * 3.2, k, r });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), loc = new THREE.Vector3();
  const b0 = beat.beat(span.t0);
  const place = (mesh, i, base, rot, lx, ly, lz, rz = 0, sc = 1) => {
    loc.set(lx, ly, lz).applyEuler(rot); p.copy(base).add(loc);
    e.set(rot.x, rot.y, rot.z + rz); q.setFromEuler(e); s.setScalar(sc); m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
  };
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), k = frac(b / 4) * 4;
      const title = smooth(b0 + 22.8, b0 + 23.2, b);
      cells.forEach((c, i) => {
        // a domino wave from left to right across beats 2-4; on the One they are all up at once
        const fall = title > 0 ? 0 : easeIn(clamp((k - 0.8 - c.k * 0.2) / 0.5));
        const rot = new THREE.Euler(0, 0, -fall * 1.35);
        const base = V(c.x, -4.75, c.z);
        place(bodies, i, base, rot, 0, 1.1, 0);
        place(heads, i, base, rot, 0, 2.5, 0);
        place(arms, i, base, rot, 0.45, 2.3, 0, -0.5);
      });
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
      looks.P('copperplate#crowd').set('uDensity', 50).set('uContrast', 1.2 + 1.2 * one(b, 0.4)).color('uPaper', GOLD, 0.35 + 0.5 * title);
      floor.set(d => one(b, 0.4) * 0.2 * Math.exp(-d / 6), d => 0.3 * title * Math.exp(-d / 10));
      ctx.post.flash = Math.max(ctx.post.flash, 0.18 * title * (1 - smooth(b0 + 23.2, b0 + 25, b)));
      ctx.light.set(0, 10, 2);
      ctx.bg = C('#120a0e');
      ctx.fog = 0.016;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== preach: the parade of pardons (208-224); the warm gold in a talon (224-240)
function pardons(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const N = 40;
  const sheets = inst(geo.box(1.3, 1.7, 0.03), looks.mat('copperplate#decree'), N), seals = inst(geo.cyl(0.34, 0.34, 0.04, 32), mk(RED), N);
  g.add(sheets); g.add(seals);
  const born = []; for (let x = 208; x < 226; x += 0.5) born.push(x);
  const ring = looks.mesh(geo.torus(1.6, 0.26, 64, 16), 'klimt-gold'); ring.position.set(0, 2.6, -14); g.add(ring);
  const glow = new THREE.Mesh(geo.sphere(1, 32), mk('#ff7a20', { ...ADD, opacity: 0.25 })); glow.position.copy(ring.position); g.add(glow);
  // three talon shadows closing round it, and scales sliding along an unseen curve behind
  const talons = [0, 1, 2].map(i => { const m = new THREE.Mesh(geo.cone(0.35, 3.2, 16), mk('#050203')); g.add(m); return m; });
  const SC = 60, scales = inst(geo.ico(0.22, 0), looks.mat('klimt-gold#scale'), SC); g.add(scales);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const second = smooth(223.5, 225, b);
      // the pardons: a sheet every half beat, carried along an arc; stamped red as it passes the middle
      for (let i = 0; i < N; i++) {
        if (i >= born.length) { sheets.hide(i); seals.hide(i); continue; }
        const age = b - born[i];
        if (age < 0 || age > 10 || second > 0.99) { sheets.hide(i); seals.hide(i); continue; }
        const u = age / 10, x = lerp(16, -16, u), y = 6.5 - Math.pow((u - 0.5) * 2, 2) * 3.5 + Math.sin(age * 2 + i) * 0.15;
        sheets.put(i, x, y, -10, 0.1, 0, Math.sin(age * 1.4 + i) * 0.2, 1 - second);
        if (u > 0.5) seals.put(i, x, y - 0.25, -9.96, Math.PI / 2, 0, 0, (1 - second) * easeOut(clamp((u - 0.5) * 20))); else seals.hide(i);
      }
      sheets.done(); seals.done();
      // the gold warmed in a talon
      const heat = smooth(226, 238, b), grip = easeInOut(smooth(232.5, 235, b));
      ring.visible = glow.visible = second > 0;
      ring.scale.setScalar(Math.max(0.001, easeOut(second)));
      ring.rotation.set(0.35, t * 0.3, 0);
      glow.scale.setScalar(2.4 + 1.2 * heat + 0.2 * Math.sin(t * 2)); glow.material.opacity = 0.08 + 0.3 * heat;
      talons.forEach((m, i) => {
        const a = -Math.PI / 2 + (i - 1) * 0.7, r = lerp(6, 2.2, grip);
        m.visible = second > 0 && grip > 0.01;
        m.position.set(ring.position.x + Math.cos(a) * r, ring.position.y + Math.sin(a) * r, -13.6);
        m.rotation.z = a + Math.PI / 2 + 0.3 * (i - 1);
      });
      for (let i = 0; i < SC; i++) {
        const u = frac(i / SC + t * 0.04), a = lerp(-0.4, Math.PI + 0.4, u);
        const sh = Math.pow(0.5 + 0.5 * Math.sin(t * 3 + i * 1.3), 4);
        if (second <= 0) { scales.hide(i); continue; }
        scales.put(i, Math.cos(a) * 11, 2.4 + Math.sin(a) * 6, -18, t + i, i, 0, Math.max(0.001, sh * second));
      }
      scales.done();
      looks.P('klimt-gold').color('uGold', '#ff6a1a', 0.7 * heat).set('uShine', 1 + heat);
      ctx.light.set(0, 3, -8);
      ctx.bg = C(second > 0.5 ? '#0c0606' : '#120a0e');
      ctx.fog = 0.015;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== sermon: the empty hall from the stage, one small warm light in the back row
function backRow(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const ROWS = 14, PER = 16, N = ROWS * PER;
  const seats = inst(geo.rbox(0.8, 0.9, 0.7, 0.1), looks.mat('velvet-sheen#seats'), N); g.add(seats);
  let i = 0;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < PER; k++, i++) seats.put(i, (k - (PER - 1) / 2) * 1.05, -4.4 + r * 0.42, -8 - r * 1.3);
  seats.done();
  const lamp = new THREE.Mesh(geo.sphere(0.13, 16), mk('#ffd08a')); lamp.position.set(3.2, -4 + 13 * 0.42 + 0.5, -8 - 13 * 1.3); g.add(lamp);
  const halo = new THREE.Mesh(geo.sphere(1, 24), mk('#ff9a4a', { ...ADD, opacity: 0.15 })); halo.position.copy(lamp.position); g.add(halo);
  return {
    group: g,
    update(t, info) {
      const v = music.gate('morphbass2', t) * 0.6 + music.env('morphbass2', t, 0.6) * 0.4;   // the bass sings under him: the little light breathes with it
      halo.scale.setScalar(0.6 + 0.6 * v + 0.1 * Math.sin(t * 2));
      halo.material.opacity = 0.12 + 0.18 * v;
      looks.P('velvet-sheen#seats').set('uSheenAmt', 0.5).color('uColor', '#3a0816', 0.6).set('uGlitter', 0.2);
      ctx.light.set(3.2, 2, -24);
      ctx.bg = C('#06040a');
      ctx.fog = 0.03;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== build: "Brothers! take him down to the one!": the spotlights converge
function converge(ctx, span) {
  const { beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const beams = Array.from({ length: 8 }, (_, i) => { const m = beamMesh(mk, i % 2 ? '#ffe0a0' : '#ff8a6a', 1.6, 30, 0.12); g.add(m); return m; });
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), u = clamp((b - 256) / 8);
      beams.forEach((m, i) => {
        const x = (i - 3.5) * 5;
        m.position.set(x, 14, -14);
        m.rotation.z = Math.atan2(x, 18) * (1 - easeIn(u)) + Math.sin(t * 2 + i) * 0.1 * (1 - u);
        m.material.opacity = 0.08 + 0.2 * u;
      });
      ctx.post.zoom = 0.6 * u * u;
      ctx.bg = C('#0c060a');
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== THE TURN: the One, alone
function oneAlone(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  // the hall: a dark floor running away; each counted One lights one pillar, further away each time
  const floor = new THREE.Mesh(geo.box(60, 0.1, 140), looks.mat('copperplate#hall')); floor.position.set(0, -4.6, -60); g.add(floor);
  const counts = [268, 272, 276.5, 282, 289];
  const zs = [-8, -14, -22, -34, -52];
  const xs = [-3, 3.5, -4.5, 5, -1];
  const pillars = counts.map((c, i) => {
    const m = new THREE.Mesh(geo.cyl(0.5, 0.5, 30, 24, true), mk('#ffe8c0', { ...ADD, opacity: 0, side: THREE.DoubleSide })); m.position.set(xs[i], 10, zs[i]); g.add(m);
    const pool = new THREE.Mesh(geo.ring(0.1, 2.2, 48), mk('#ffd8a0', { ...ADD, opacity: 0 })); pool.rotation.x = -Math.PI / 2; pool.position.set(xs[i], -4.5, zs[i]); g.add(pool);
    return { m, pool, b: c };
  });
  // the tape loop: a reel high in the dark, its mark slowing with the tape
  const reel = new THREE.Group(); reel.position.set(0, 6.5, -20); g.add(reel);
  const loopRing = new THREE.Mesh(geo.torus(3, 0.05, 96, 8), mk('#7a5a50')); reel.add(loopRing);
  const mark = new THREE.Mesh(geo.sphere(0.28, 16), mk('#ffcf80')); reel.add(mark);
  const ghost = inst(geo.sphere(0.2, 12), mk('#ff9a60', ADD), 12); reel.add(ghost);
  // the breath: a vast warm glow at the far end that swells and sinks, and dust carried on it
  const breath = new THREE.Mesh(geo.sphere(1, 40), mk('#ff5a20', { ...ADD, opacity: 0 })); breath.position.set(0, -2, -70); g.add(breath);
  const DUST = 160, dust = inst(geo.sphere(0.05, 6), mk('#ffb080', ADD), DUST); g.add(dust);
  const R = rng(8), dd = Array.from({ length: DUST }, () => [R() * 30 - 15, R() * 12 - 4, R()]);
  // the red line (small): one thin line, nothing else
  const red = new THREE.Mesh(geo.box(1, 1, 1), mk('#d8282e')); red.position.set(0, -2.2, -6); g.add(red);
  // the fanfare after "Nobody!": every pillar at once, climbing
  const tapes = (ctx.song.tape || []).filter(x => x.loop);
  const phaseAt = t => {                                  // revolutions of the loop since it was caught (integral of speed / loop length)
    let rev = 0;
    for (const it of tapes) {
      const s = Array.isArray(it.speed) ? it.speed : [it.speed ?? 1, it.speed ?? 1], D = it.t1 - it.t0;
      const u = clamp((t - it.t0) / D);
      rev += D * (s[0] * u + (s[1] - s[0]) * u * u / 2) / it.loop[1];
    }
    return rev;
  };
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), q = ctx.quiet, al = ctx.almost, tp = ctx.tape;
      const stop = 1 - smooth(264, 265.2, b);                              // the band hits the One and stops dead
      const fan = smooth(323, 327.5, b);
      const crash = smooth(327.9, 328, b);
      pillars.forEach((p, i) => {
        const age = b - p.b;
        const on = age >= 0 ? Math.exp(-age * 0.9) * 0.9 + 0.12 : 0;        // a flash, then an afterglow that stays
        const f = Math.max(on, fan * clamp((b - 323 - i * 0.7) * 2));
        p.m.material.opacity = f * 0.35 * (1 - 0.85 * q);
        p.pool.material.opacity = f * 0.6 * (1 - 0.85 * q);
      });
      // the reel: one revolution per loop; the mark leaves ghosts that stretch as it slows
      const rev = phaseAt(t), spd = tp.loop ? tp.loop.speed : 0, live = tp.loop ? 1 : 0;
      const a = rev * TAU;
      mark.position.set(Math.cos(a) * 3, Math.sin(a) * 3, 0);
      mark.visible = live > 0;
      loopRing.visible = b > 267 && b < 314;
      for (let i = 0; i < 12; i++) {
        const aa = a - (i + 1) * 0.05 * (0.4 + spd);
        if (!live) ghost.hide(i); else ghost.put(i, Math.cos(aa) * 3, Math.sin(aa) * 3, 0, 0, 0, 0, (1 - i / 12) * (1 - 0.8 * q));
      }
      ghost.done();
      reel.scale.setScalar(1 + 0.6 * smooth(296, 312, b));
      // the breath: from 300 the whole room breathes (four beats in, four out), the dust drifts toward us on each exhale
      const br = smooth(298, 302, b) * (1 - smooth(316, 322, b));
      const ph = 0.5 - 0.5 * Math.cos((b - 300) * Math.PI / 4);
      breath.scale.setScalar(18 + 14 * ph);
      breath.material.opacity = br * (0.05 + 0.12 * ph) * (1 - 0.7 * q);
      dd.forEach((d, i) => {
        if (br <= 0.01) { dust.hide(i); return; }
        const z = -40 + frac(d[2] + (b - 300) / 16) * 46 + ph * 2;
        dust.put(i, d[0] * (1 + ph * 0.2), d[1], z, 0, 0, 0, br);
      });
      dust.done();
      // the red line: during the small line, almost nothing else
      const rl = smooth(291.5, 292.5, b) * (1 - smooth(306, 309, b));
      red.visible = rl > 0.01;
      red.scale.set(Math.max(0.001, 3.6 * rl), 0.05, 0.02);
      looks.P('copperplate#hall').set('uDensity', lerp(30, 90, br)).set('uAngle', 0.3 + (b - 264) * 0.02).set('uWobble', 0.15 + 0.45 * br * ph).set('uContrast', 0.6)
        .color('uPaper', '#2a2022', 0.9).color('uInk', '#ffcf9a', 0.25 * br);
      ctx.post.dim = Math.max(ctx.post.dim, 0.25 * al + 0.2 * q);
      ctx.post.wow = Math.max(ctx.post.wow, live * (1 - spd) * 0.6);
      ctx.post.grain = Math.max(ctx.post.grain, 0.12);
      ctx.post.flash = Math.max(ctx.post.flash, 0.5 * (b >= 264 && b < 265 ? Math.exp(-(b - 264) * 6) : 0) + 0.4 * crash * (1 - smooth(328, 329, b)));
      ctx.light.set(0, 6, -20 + 30 * (1 - stop));
      ctx.bg = C('#050304');
      ctx.fog = 0.02;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== bridge (A): "bring me ...": the procession of what he pardons, one per line
function bringMe(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const coin = makeCoin(looks); coin.scale.setScalar(3); g.add(coin);
  const halo = new THREE.Mesh(geo.sphere(1, 32), mk('#ffb040', { ...ADD, opacity: 0.18 })); g.add(halo);
  // the balcony folded from the decree
  const balc = new THREE.Group(); g.add(balc);
  const bfloor = looks.mesh(geo.box(4, 0.06, 1.8), 'copperplate#decree'); balc.add(bfloor);
  const brail = looks.mesh(geo.box(4, 1.3, 0.06), 'copperplate#decree'); brail.position.set(0, 0.65, 0.9); balc.add(brail);
  const bwall = looks.mesh(geo.box(4, 2.8, 0.06), 'copperplate#decree'); bwall.position.set(0, 1.4, -0.9); balc.add(bwall);
  // eleven men in a room of glass
  const glass = new THREE.Group(); g.add(glass);
  const box = new THREE.Mesh(geo.box(6, 2.4, 2.4), mk('#9ad8ff', { transparent: true, opacity: 0.12, depthWrite: false })); box.position.y = 1.2; glass.add(box);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(6, 2.4, 2.4)), new THREE.LineBasicMaterial({ color: '#cfeaff' })); edges.position.y = 1.2; glass.add(edges);
  const men = Array.from({ length: 11 }, (_, i) => { const m = makeMan(mk, '#140a0c'); m.position.set(-2.6 + (i % 6) * 1.04, 0, i < 6 ? -0.5 : 0.5); m.position.x += i >= 6 ? 0.5 : 0; glass.add(m); return m; });
  // eleven glasses raised, one by one
  const glasses = Array.from({ length: 11 }, () => { const m = looks.mesh(geo.cyl(0.22, 0.14, 0.7, 16), 'brushed-anodized'); g.add(m); return m; });
  const spark = inst(geo.ico(0.12, 0), mk('#fff0b0', ADD), 11); g.add(spark);
  const items = [coin, balc, glass];
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), O = one(b, 0.4), kick = beat.env('kick', t, 0.12);
      const line = clamp(Math.floor((b - 328) / 8), 0, 3);
      // each thing is brought in from the right on its line's One, then moves left into the procession at the back
      items.forEach((it, i) => {
        const st = 328 + i * 8, arr = easeOut(clamp((b - st) / 1.4)), go = easeInOut(clamp((b - st - 7) / 1.5));
        it.visible = b >= st - 0.1;
        const front = V(lerp(16, 4.5, arr), i === 0 ? 3.4 : i === 1 ? 1.4 : 0.4, -8);
        const back = V(-9 + i * 3.2, 4.4, -18);
        it.position.copy(front).lerp(back, go);
        it.scale.setScalar((i === 0 ? 3 : 1.2) * lerp(1, 0.55, go) * (1 + 0.05 * O));
      });
      coin.rotation.y = t * 1.6;
      halo.position.copy(coin.position); halo.scale.setScalar(coin.scale.x * 1.4 * (1 + 0.1 * kick));
      balc.rotation.y = -0.5; glass.rotation.y = 0.3;
      men.forEach((m, i) => { m.position.y = Math.abs(Math.sin(b * Math.PI / 2 + i)) * 0.1; });
      // the toast: a glass rises on every beat from 352.5
      glasses.forEach((m, i) => {
        const st = 352.5 + i * 0.5, p = clamp((b - st) / 0.3);
        m.visible = b > 351;
        m.position.set(-8 + i * 1.6, -4.2 + 1.4 * backOut(p), -7);
        m.rotation.z = (i % 2 ? 1 : -1) * 0.2 * p;
        if (p > 0) spark.put(i, m.position.x + (i % 2 ? -0.3 : 0.3), m.position.y + 0.5, -6.9, t * 3, i, 0, Math.exp(-(b - st) * 2) * 2); else spark.hide(i);
      });
      spark.done();
      ctx.post.flash = Math.max(ctx.post.flash, 0.35 * (b >= 328 && b < 329 ? Math.exp(-(b - 328) * 5) : 0));
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(4, 8, 4);
      ctx.bg = C('#1c0e10');
      ctx.fog = 0.012;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== final chorus (A): no more falling; a plinth under him on every One
function ascend(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 20, size: 2.6, y: -5, z: -16 });
  const N = 8, steps = inst(geo.rbox(1, 1, 1, 0.04), looks.mat('linocut#steps'), N); g.add(steps);
  const statue = makeStatue(looks, 'klimt-gold'); statue.scale.setScalar(1.2); g.add(statue);
  const RAYS = 16, rays = inst(geo.box(1, 1, 1), mk('#ffd870', ADD), RAYS); g.add(rays);
  const c = new THREE.Color();
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const n = clamp(Math.floor((b - 360) / 4) + 1, 0, N);           // one more plinth on every One
      const land = backOut(clamp((frac((b - 360) / 4) * 4) / 0.35), 2);
      let h = -5;
      for (let i = 0; i < N; i++) {
        if (i >= n) { steps.hide(i); continue; }
        const w = 3.4 - i * 0.28, hh = 0.9, rise = i === n - 1 ? land : 1;
        steps.put(i, 7.5, h + hh / 2 * rise, -14, 0, 0, 0, w, Math.max(0.001, hh * rise), w);
        h += hh * rise;
      }
      steps.done();
      statue.position.set(7.5, h, -14);
      const peak = smooth(387.8, 388.4, b);
      for (let i = 0; i < RAYS; i++) {
        const a = i / RAYS * TAU + t * 0.1, L = 40 * peak;
        rays.put(i, 7.5 + Math.cos(a) * L / 2, h + 3 + Math.sin(a) * L / 2, -15, 0, 0, a, Math.max(0.001, L), 0.4, 0.02);
        rays.setColorAt(i, c.setScalar(0.25 * peak * (1 - smooth(390, 392, b))));
      }
      rays.done();
      looks.P('klimt-gold').set('uShine', 1 + one(b, 0.4) + peak).set('uPattern', 7);
      floor.set(d => one(b, 0.35) * 0.2 * Math.exp(-d / 6), d => 0.4 * peak * Math.exp(-d / 9));
      // the camera lifts with him, slowly
      const lift = clamp((h + 5) / 8);
      ctx.cam.want(V(0, 0.4 + lift * 2.5, 12), V(0, lift * 2.5, 0), 40, 2);
      ctx.post.flash = Math.max(ctx.post.flash, 0.3 * peak * (1 - smooth(388.4, 390, b)));
      ctx.light.set(3, h + 8, -6);
      ctx.bg = C('#1a0c0e');
      ctx.fog = 0.014;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== outro: how many times? every time: a tower of coins with his face, one per call
function coinTower(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 20, size: 2.6, y: -5, z: -16 });
  // two towers at the edges of the frame, clear of the shouted words: Deacon's calls stack on the left, his answers on
  // the right; the Ones alternate between them, so the call-and-response is the picture
  const N = 20, TH = 0.42;
  const sides = [-1, 1].map(sd => {
    const coins = inst(geo.cyl(1.5, 1.5, TH, 48), looks.mat('klimt-gold'), N); g.add(coins);
    const top = makeCoin(looks); top.scale.setScalar(1.5); g.add(top);
    return { sd, coins, top, drops: [] };
  });
  const L = sides[0].drops, R = sides[1].drops;
  for (let x = 392, k = 0; x < 440; x += 4, k++) (k % 2 ? R : L).push(x);
  L.push(392.5, 396.5, 420.5, 430); R.push(394.5, 398.5, 417, 424, 428);
  sides.forEach(o => o.drops.sort((a, b) => a - b));
  const counts = [424, 428, 430];
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      for (const o of sides) {
        const n = passed(o.drops, b), X = o.sd * 10.2, Z = -11;
        let h = -4.75;
        for (let i = 0; i < N; i++) {
          if (i >= n) { o.coins.hide(i); continue; }
          const p = clamp((b - o.drops[i]) / 0.25), y = h + TH / 2 + (1 - easeIn(p)) * 7;
          o.coins.put(i, X + Math.sin(i * 2.3) * 0.15, y, Z, 0, i * 0.7, 0);
          h += TH + 0.02;
        }
        o.coins.done();
        const land = n ? Math.exp(-(b - o.drops[n - 1]) * 4) : 0;
        o.top.position.set(X, h + 1.7 + 0.4 * land, Z); o.top.rotation.y = -o.sd * 0.5 + Math.sin(t * 0.8) * 0.3;
      }
      const lastCount = counts.filter(x => b >= x).pop();
      const slam = lastCount ? Math.exp(-(b - lastCount) * 3) : 0;
      ctx.post.flash = Math.max(ctx.post.flash, 0.2 * slam);
      looks.P('klimt-gold').set('uShine', 1 + one(b, 0.4));
      floor.set(d => one(b, 0.35) * 0.2 * Math.exp(-d / 6));
      ctx.light.set(0, 6, -2);
      ctx.bg = C('#1a0c0e');
      ctx.fog = 0.014;
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== the last hit (outro stretch): the square again, the statue alone, lamps out one by one
function lastHit(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const floor = makeFloor(g, mk, { n: 16, size: 2.4, y: -4, z: -14 });
  const plinth = looks.mesh(geo.rbox(2.6, 1.6, 2.6, 0.08), 'linocut'); plinth.position.set(0, -3.2, -16); g.add(plinth);
  const statue = makeStatue(looks, 'copperplate'); statue.position.set(0, -2.4, -16); statue.scale.setScalar(1.25); g.add(statue);
  const spot = beamMesh(mk, '#fff0c8', 2.6, 20, 0.14); spot.position.set(0, 16, -16); g.add(spot);
  const LAMPS = 10, lamps = inst(geo.sphere(0.28, 12), mk('#ffe2a0'), LAMPS), posts = inst(geo.cyl(0.06, 0.08, 4, 8), mk('#0a0608'), LAMPS);
  const lp = [];
  for (let i = 0; i < LAMPS; i++) { const a = Math.PI + (i / (LAMPS - 1)) * Math.PI, x = Math.cos(a) * 14, z = -16 + Math.sin(a) * 9; posts.put(i, x, -2, z); lp.push([x, z]); }
  posts.done(); g.add(posts); g.add(lamps);
  const end = ctx.song.duration;
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const hit = b >= 440 && b < 441 ? Math.exp(-(b - 440) * 5) : 0;
      for (let i = 0; i < LAMPS; i++) { if (b > 442 + i * 0.9) lamps.hide(i); else lamps.put(i, lp[i][0], 0.1, lp[i][1]); }
      lamps.done();
      spot.material.opacity = 0.14 * (1 - smooth(end - 2.5, end - 1, t));
      ctx.post.flash = Math.max(ctx.post.flash, 0.4 * hit);
      ctx.post.dim = Math.max(ctx.post.dim, smooth(end - 1.6, end - 0.1, t));
      floor.set(() => 0);
      ctx.cam.want(V(0, 2.5, 10), V(0, -1, -10), 40, 0.6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 10, -12);
      ctx.bg = C('#0c080c');
      ctx.fog = 0.02;
    },
    dispose() { mk.dispose(); },
  };
}

// ------------------------------------------------------------------ module
export default {
  shaders: {
    signature: 'copperplate',
    set: ['copperplate', 'screenprint-pop', 'pop-halftone', 'linocut', 'brushed-anodized', 'velvet-sheen', 'klimt-gold'],
    extra: ['copperplate#decree', 'copperplate#crowd', 'copperplate#hall', 'klimt-gold#scale', 'velvet-sheen#seats', 'linocut#steps'],
  },
  moments: {
    turn: { from: { beat: 264 }, to: { beat: 328 } },
    small: ['At night I press', "just to know it's still"],
    almost: ['I pardon everybody', "Who's left to pardon"],
    hero: ['proud'],
    dragon: ['dragon', 'dragon!', 'talon'],
  },
  stretches: [null, 'lastHit'],
  score: [
    { scene: 'square', from: { beat: 0 }, to: { beat: 32 } },
    { scene: 'coup', from: { beat: 32 }, to: { beat: 64 } },
    { scene: 'marble', from: { beat: 64 }, to: { beat: 80 } },
    { scene: 'topple', from: { beat: 80 }, to: { beat: 112 } },
    { scene: 'horns', from: { beat: 112 }, to: { beat: 128 } },
    { scene: 'seasons', from: { beat: 128 }, to: { beat: 160 } },
    { scene: 'table', from: { beat: 160 }, to: { beat: 176 } },
    { scene: 'manyStatues', from: { beat: 176 }, to: { beat: 208 } },
    { scene: 'pardons', from: { beat: 208 }, to: { beat: 240 } },
    { scene: 'backRow', from: { beat: 240 }, to: { beat: 256 } },
    { scene: 'converge', from: { beat: 256 }, to: { beat: 264 } },
    { scene: 'bringMe', from: { beat: 328 }, to: { beat: 360 } },
    { scene: 'ascend', from: { beat: 360 }, to: { beat: 392 } },
    { scene: 'coinTower', from: { beat: 392 }, to: { beat: 440 } },
  ],
  turn: 'oneAlone',

  shade(t, ctx) {
    const L = ctx.looks, B = ctx.beat, b = B.beat(t), s = sec(b), M = ctx.music;
    const O = one(b, 0.45), snare = B.env('snare', t, 0.1), kick = B.env('kick', t, 0.12);
    const bar = Math.floor(b / 4);
    const cp = L.P('copperplate'), sp = L.P('screenprint-pop'), ph = L.P('pop-halftone'), li = L.P('linocut'),
      ba = L.P('brushed-anodized'), vs = L.P('velvet-sheen'), kg = L.P('klimt-gold');
    const k = s.kind;
    if (k === 'count' || k === 'intro' || k === 'verse' || k === 'verse2') {
      // the telling: coarse engraving, still registration, matte; only the One hits the ink
      cp.set('uDensity', 16).set('uCross', 0.3).set('uContrast', 1.1 + 0.6 * O);
      sp.set('uOffset', 3).set('uScheme', 1).set('uRegionScale', 0.5);
      ph.set('uDotSize', 16).set('uShadeStep', 0.1);
      li.set('uSpacing', 18).set('uGouge', 0.4);
      ba.set('uFade', 0.2).set('uTight', 30);
      vs.set('uSheenAmt', 0.6).set('uCrush', 0.6);
      kg.set('uPattern', 2.5).set('uShine', 0.7);
    } else if (k === 'pre' || k === 'build') {
      // stop-time: the same coarse look, but every One slams registration and contrast, nothing between
      cp.set('uDensity', lerp(16, 40, s.u)).set('uContrast', 1 + 2 * O);
      sp.set('uOffset', 2 + 26 * O).set('uScheme', 2);
      ph.set('uDotSize', lerp(16, 8, s.u));
      li.set('uSpacing', lerp(18, 8, s.u));
      ba.set('uFade', lerp(-1, 2, O));
      kg.set('uShine', 0.7 + 1.3 * O);
    } else if (k === 'chorus' || k === 'bridge' || k === 'post') {
      // the shout: fine engraving, the colour scheme changes on every One, the dye band dips on the One, velvet pumps on the kick
      const inA = b >= 328;
      cp.set('uDensity', 55).set('uCross', 0.85).set('uAngle', bar % 2 ? 0.8 : -0.8).set('uContrast', 1.4 + 1.2 * O);
      if (inA) cp.color('uPaper', '#ffe08a', 0.6);
      sp.set('uScheme', bar % 6).set('uOffset', 6 + 16 * O).set('uRegionScale', 1.4);
      ph.set('uDotSize', 5).set('uShadeStep', -0.2 + 0.3 * snare);
      li.set('uSpacing', 5).set('uGouge', 0.85);
      ba.set('uFade', lerp(1.8, -0.8, O)).set('uTight', 160);
      vs.set('uSheenAmt', 1 + 1 * kick).set('uCrush', 1.6);
      kg.set('uPattern', 8).set('uShine', 1.2 + 0.8 * O);
    } else if (k === 'preach') {
      // the rap-preach: speak mode; the pardons are inked line by line (the angle follows the bar), the gold warms toward the talon
      const heat = smooth(224, 238, b);
      cp.set('uDensity', 30).set('uAngle', -1 + (b - 208) / 32 * 2).set('uContrast', 1.2 + 0.5 * snare);
      kg.color('uGold', '#ff6a1a', 0.7 * heat).set('uShine', 1 + heat);
      sp.set('uScheme', 3).set('uOffset', 4 + 8 * snare);
      vs.set('uSheenAmt', 0.8).color('uColor', '#c01a1a', heat * 0.5);
    } else if (k === 'sermon') {
      // exposed: everything matte and still; the only motion is the singing bass in the velvet's sheen
      const v = M.gate('morphbass2', t);
      cp.set('uDensity', 12).set('uWobble', 0).set('uContrast', 0.9);
      vs.set('uSheenAmt', 0.3 + 1.2 * v).set('uGlitter', 0);
      kg.set('uShine', 0.5 + 0.8 * v);
      sp.set('uOffset', 0).set('uFade', 0.4);
      ph.set('uDotSize', 20);
    } else if (k === 'turn') {
      // THE TURN: the band has stopped, so the One is gone from the shaders too. Only the tape drives them: as the
      // loop slows the engraving rotates and wobbles, the print fades, the halftone dots swell with the breath.
      const tp = ctx.tape, spd = tp.loop ? tp.loop.speed : 1;
      const br = smooth(298, 302, b) * (1 - smooth(316, 322, b)), ph4 = 0.5 - 0.5 * Math.cos((b - 300) * Math.PI / 4);
      cp.set('uAngle', -1.2 + (1 - spd) * 2.4).set('uWobble', 0.15 + 0.45 * (1 - spd)).set('uDensity', 20 + 60 * br * ph4).set('uContrast', 0.8);
      sp.set('uFade', 1).set('uOffset', 30 * (1 - spd));
      ph.set('uDotSize', 6 + 18 * br * ph4);
      li.set('uSpacing', 2 + 20 * (1 - spd)).set('uRough', 2);
      ba.set('uFade', -1.5).set('uSheen', 0.3);
      kg.set('uShine', 0.3).set('uCrinkle', 2);
      vs.set('uSheenAmt', 0.2);
      if (b >= 322.5) { const f = smooth(322.5, 328, b); cp.set('uContrast', lerp(0.8, 2.6, f)); kg.set('uShine', lerp(0.3, 2, f)); }
    } else if (k === 'outro' || k === 'hit' || k === 'end') {
      cp.set('uDensity', 40).set('uContrast', 1.3 + 1.2 * O);
      sp.set('uScheme', (bar * 2) % 6).set('uOffset', 4 + 14 * O);
      kg.set('uShine', 1 + O);
      ba.set('uFade', lerp(1.8, -0.8, O));
    }
  },

  scenes: { square, coup, marble, topple, horns, seasons, table, manyStatues, pardons, backRow, converge, oneAlone, bringMe, ascend, coinTower, lastHit },

  // the coin with his face, about 1.5 units
  motif(ctx) { const c = makeCoin(ctx.looks); c.scale.setScalar(0.75); return c; },
};

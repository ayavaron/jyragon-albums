// 1. Dance, Then: the boardroom against the dance floor; the dragon at the end of the table; the 9-against-16 Turn.
// Stretches: 0 intro (twelve chairs) · 1 drop 1 (the cathedral pressed into a floor) · 2 drop 2 (the pen that signs by itself)
//            · 3 outro (the tile where I stopped, and the door).  Turn: two rings phasing 9 against 16.
// Bed: the dance floor behind the singing, which stomps on the chorus and leaves one tile lit and empty: the dare.
import * as THREE from 'three';
import { geo, inst, chair, door } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// event times of a kind inside [t0, t1)
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
// how many of the given times have passed at t
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };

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

// The wing's shadow: a flat dark shape with a scalloped trailing edge. Never the creature, only what it does to the light.
function wingShadow(span = 14) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(span * 0.15, span * 0.32, span * 0.55, span * 0.42, span, span * 0.3);   // leading edge
  const sc = 4;
  for (let i = 0; i < sc; i++) {                                                          // scalloped trailing edge
    const x0 = span * (1 - i / sc), x1 = span * (1 - (i + 1) / sc);
    const y0 = span * 0.3 * (1 - i / sc), y1 = span * 0.3 * (1 - (i + 1) / sc);
    s.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - span * 0.09, x1, y1);
  }
  const g = new THREE.ShapeGeometry(s, 24);
  g.rotateX(-Math.PI / 2);
  g.translate(-span / 2, 0, span * 0.15);
  return g;
}

// ---------------------------------------------------------------- 0. intro: twelve chairs, the one at the end
function boardroom(ctx, span) {
  // motion: landing (each chair is dropped onto a kick, squashes, bounces twice and settles)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.cyl(16, 16, 0.2, 64), looks.floor(looks.at(4))); floor.position.y = -0.1; g.add(floor);
  const table = new THREE.Group(); g.add(table);
  const top = looks.mesh(geo.rbox(2.2, 0.14, 9, 0.05), looks.at(0)); top.position.y = 0.92; table.add(top);
  for (const [x, z] of [[-0.9, -4], [0.9, -4], [-0.9, 4], [0.9, 4]]) { const l = looks.mesh(geo.box(0.14, 0.9, 0.14), looks.at(0)); l.position.set(x, 0.45, z); table.add(l); }
  const jug = looks.mesh(geo.cyl(0.18, 0.22, 0.5, 24), looks.at(2)); jug.position.set(0.3, 1.24, 1.5); table.add(jug);
  const memo = looks.mesh(geo.box(0.5, 0.02, 0.7), looks.at(5)); memo.position.set(-0.2, 1.0, -3.2); memo.rotation.y = 0.3; table.add(memo);
  // the chair at the end: there first, dark, never lit
  const endChair = chair({ mesh: gm => new THREE.Mesh(gm, looks.basic('#07060a')) });
  endChair.scale.setScalar(2.6); endChair.position.set(0, 0, -6.4);   // one huge dark chair against twelve small bright ones
  // a tall bright noon window behind it, so the chair reads as a silhouette (outside light against the inside)
  const noon = new THREE.Mesh(geo.box(5.5, 6.5, 0.1), looks.basic('#f3e6c4')); noon.position.set(0, 3.6, -9.5); g.add(noon);
  for (const x of [-0.9, 0.9]) { const bar = new THREE.Mesh(geo.box(0.12, 6.5, 0.15), looks.basic('#1a1611')); bar.position.set(x, 3.6, -9.4); g.add(bar); }
  const sill = new THREE.Mesh(geo.box(5.5, 0.12, 0.15), looks.basic('#1a1611')); sill.position.set(0, 3.0, -9.4); g.add(sill); g.add(endChair);
  // twelve chairs, one per kick, each with the shadow that grows under it before it lands
  const chairs = [], shadows = [];
  const shadowMat = looks.basic('#000000', { transparent: true, opacity: 0.45, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const c = chair(looks, looks.at(2));          // the label's chairs, all alike
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    c.position.set(side * 1.7, 0, 3.2 - row * 1.35);
    c.rotation.y = side * -Math.PI / 2;
    g.add(c); chairs.push(c);
    const sh = new THREE.Mesh(geo.cyl(0.45, 0.45, 0.01, 24), shadowMat); sh.position.set(c.position.x, 0.012, c.position.z); g.add(sh); shadows.push(sh);
  }
  const wing = new THREE.Mesh(wingShadow(16), looks.basic('#000000', { transparent: true, opacity: 0.72, depthWrite: false }));
  wing.position.y = 1.0; g.add(wing);
  const dust = inst(geo.box(0.07, 0.07, 0.07), looks.mat(looks.at(4)), 12 * 2); g.add(dust);
  const rings = ringMesh(looks, 3, 0.5); g.add(rings);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const step = Math.max(1, Math.floor(kicks.length / 14));
  const arrive = chairs.map((_, i) => kicks[Math.min(kicks.length - 1, (i + 1) * step)] ?? span.t0 + i);
  const FALL = 0.2;
  return {
    group: g,
    update(t, info) {
      const out = Math.max(0.001, 1 - easeOut(clamp(info.out * 2.5)));
      chairs.forEach((c, i) => {
        // the fall lands exactly on the kick; every fourth chair comes from higher and tumbles
        const a = t - arrive[i], big = i % 4 === 3 || i === 11;
        const pre = clamp((a + FALL) / FALL);
        c.visible = pre > 0;
        const h = big ? 6 : 4;
        let y = (1 - easeIn(pre)) * h;
        if (a > 0) y = Math.abs(Math.sin(a * Math.PI / 0.24)) * 0.55 * Math.exp(-a * 7);   // two bounces
        c.position.y = y;
        const sq = a > 0 ? Math.exp(-a / 0.07) * 0.38 : 0;                                    // squash on landing
        c.scale.set(out * (1 + sq * 0.6), out * (1 - sq), out * (1 + sq * 0.6));
        c.rotation.z = big ? (1 - pre) * 2.4 * (i % 2 ? 1 : -1) + spring(a, 22, 6) * 0.25 : spring(a, 22, 6) * 0.12;
        // the shadow arrives first, darkening as the chair drops into it
        const sp = clamp((a + 0.45) / 0.45);
        shadows[i].visible = sp > 0;
        shadows[i].scale.setScalar(Math.max(0.001, out * lerp(0.3, 1, sp)));
      });
      const at = h => { const c = chairs[h]; return h < 12 ? V(c.position.x, 0.05, c.position.z) : null; };
      burst(dust, arrive, t, { life: 0.5, per: 8, origin: at, speed: 2.4, grav: 7, size: 1.2 * out, up: 0.5, floor: 0.03 });
      shock(rings, arrive, t, { life: 0.45, origin: at, r0: 0.3, r1: 1.4, hex: '#f3e6c4', k: 0.8 * out });
      // the jug and the table shudder after every landing (follow-through)
      const s = since(arrive, t);
      jug.scale.set(1 - spring(s, 30, 9) * 0.12, 1 + spring(s, 30, 9) * 0.2, 1 - spring(s, 30, 9) * 0.12);
      top.position.y = 0.92 + spring(s, 40, 12) * 0.02;
      // the shadow crosses in the last two bars: noon goes dark beneath it
      const w = smooth(span.t1 - beat.spb * 8, span.t1 + 0.6, t);
      wing.visible = w > 0 && w < 1;
      wing.position.z = lerp(-14, 16, w);
      wing.position.x = lerp(-3, 2, w);
      wing.rotation.y = 0.25 + Math.sin(w * Math.PI) * 0.12;
      const shade = Math.max(0, 1 - Math.abs(w - 0.5) * 2.5);
      g.scale.setScalar(out);
      const lastBig = arrive.filter((_, i) => i % 4 === 3 || i === 11), sb = since(lastBig, t);
      ctx.light.set(0.5 + Math.sin(t * 0.7) * 0.6, 11 - shade * 6 - Math.exp(-sb / 0.12) * 2, 1.5);   // noon, straight down; it dips on the big landings
      ctx.bg = new THREE.Color('#1a1611').multiplyScalar(1 - 0.6 * shade + 0.25 * Math.exp(-sb / 0.15));
      const k = info.u, punch = Math.exp(-s / 0.09) * (s < 1 ? 1 : 0);
      ctx.cam.want(V(lerp(3.0, 1.2, k), lerp(2.8, 2.2, k) - punch * 0.12 - Math.exp(-sb / 0.1) * 0.25, lerp(10, 8, k)), V(0, 2.0 - punch * 0.06, -5.5), 46, 9);
      if (info.k < 0.05) ctx.cam.cut();
    },
  };
}

// ---------------------------------------------------------------- 1. drop 1: the cathedral pressed into a floor
function cathedral(ctx, span) {
  // motion: crush (columns strain under an unseen weight, then are pressed flat into the floor)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 6, gapZ = 2.4, halfW = 2.4;
  const cols = [], arches = [], tiles = [];
  for (let r = 0; r < N; r++) for (const side of [-1, 1]) {
    const c = looks.mesh(geo.cyl(0.32, 0.38, 7, 24), looks.at(r));
    c.position.set(side * halfW, 3.5, -r * gapZ); g.add(c); cols.push({ m: c, r, side });
  }
  for (let r = 0; r < N; r++) {
    const a = looks.mesh(geo.arch(halfW * 2, 0.16), looks.at(r + 2)); a.position.set(0, 7, -r * gapZ); g.add(a); arches.push(a);
  }
  const rose = new THREE.Group(); rose.position.set(0, 6.5, -N * gapZ - 0.5); g.add(rose);
  rose.add(looks.mesh(geo.torus(1.6, 0.12, 64, 12), looks.at(1)));
  for (let i = 0; i < 12; i++) { const sp = looks.mesh(geo.box(0.08, 3.2, 0.08), looks.at(1)); sp.rotation.z = i / 12 * Math.PI; rose.add(sp); }
  // the floor that replaces it: 6 x 6 tiles
  const TN = 6;
  for (let x = 0; x < TN; x++) for (let z = 0; z < TN; z++) {
    const m = looks.mesh(geo.rbox(1.5, 0.18, 1.5, 0.04), looks.at(x + z));
    m.position.set((x - (TN - 1) / 2) * 1.62, 0.09, -z * 1.62 + 1.5); g.add(m); tiles.push({ m, x, z });
  }
  const dust = inst(geo.box(0.12, 0.12, 0.12), looks.mat(looks.at(4)), 3 * 2 * 12); g.add(dust);
  const rings = ringMesh(looks, 4, 0.5); g.add(rings);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  // one pair of columns (far end first) pressed flat every three kicks; the rest of the drop is the floor dancing
  const press = Array.from({ length: N }, (_, r) => kicks[Math.min(kicks.length - 1, 2 + (N - 1 - r) * 3)] ?? span.t0 + r);
  const pressT = press.slice().sort((a, b) => a - b);
  const roseGo = kicks[Math.min(kicks.length - 1, 1)] ?? span.t0;
  const floorOn = press[0] + 0.2;
  const bar0 = Math.floor(beat.bar(span.t0));
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5));
      for (const c of cols) {
        const p = clamp((t - press[c.r]) / 0.16);
        const sq = 1 - easeIn(p);
        // the stone strains before it gives: a bulge and a shiver in the beats before the press (rigid -> distorted -> flat)
        const strain = smooth(press[c.r] - beat.spb * 2, press[c.r], t) * (1 - p);
        const wob = Math.sin(t * 30 + c.r) * 0.05 * strain;
        c.m.scale.set(1 + 0.8 * p + 0.45 * strain, Math.max(0.001, sq * (1 - 0.12 * strain)), 1 + 0.8 * p + 0.45 * strain);
        c.m.rotation.z = c.side * 0.12 * strain + wob;
        c.m.position.y = 3.5 * sq;
        c.m.visible = p < 1;
        c.m.position.x = c.side * (halfW + p * 0.4);
      }
      arches.forEach((a, r) => {
        const p = clamp((t - press[r] + 0.04) / 0.2);
        a.position.y = 7 * (1 - easeIn(p));
        a.scale.y = Math.max(0.001, 1 - p);
        a.visible = p < 1;
      });
      const rp = clamp((t - roseGo) / 0.3);
      rose.visible = rp < 1; rose.scale.setScalar(Math.max(0.001, 1 - easeIn(rp))); rose.rotation.z = t * 0.3 + rp * 4;
      // stone dust and a shockwave from both bases of each pair as it goes flat
      const rowOf = h => N - 1 - h;
      const pairAt = h => V(0, 0.1, -rowOf(h) * gapZ);
      burst(dust, pressT, t, { life: 0.8, per: 24, origin: h => { const z = -rowOf(h) * gapZ; return V((h % 2 ? 1 : -1) * halfW * 0.6, 0.3, z); }, speed: 5, grav: 9, size: out, up: 0.9, floor: 0.06 });
      shock(rings, pressT, t, { life: 0.6, origin: pairAt, r0: 0.5, r1: 5.5, hex: '#ffe9b0', k: out });
      // the floor: tiles pop up row by row as the nave falls (overshooting), then stomp on the hats in a pattern that changes every 4 bars
      const bar = Math.floor(beat.bar(t)), kick = beat.env('kick', t, 0.13), hat = beat.index('hat', t);
      const pat = Math.floor((bar - bar0) / 4) % 3, lastBar = bar === Math.floor(beat.bar(span.t1 - 0.01));
      for (const tl of tiles) {
        const rr = Math.min(N - 1, Math.floor(tl.z / TN * N));
        const a = t - press[N - 1 - rr] - 0.1;
        const p = a < 0 ? 0 : backOut(clamp(a / 0.3), 2.6);
        tl.m.visible = a > 0;
        const key = pat === 0 ? tl.x + tl.z : pat === 1 ? tl.z * 2 : tl.x * 3 + tl.z;
        const lit = t > floorOn + beat.spb * 8 && (lastBar || (key + hat) % 4 === 0);
        const j = lit ? kick : 0;
        tl.m.position.y = 0.09 + j * 0.45;
        tl.m.scale.set(Math.max(0.001, p * out * (1 - 0.2 * j)), Math.max(0.001, p * out * (1 + 1.4 * j)), Math.max(0.001, p * out * (1 - 0.2 * j)));
        looks.setShader(tl.m, looks.forBar(bar, tl.x + tl.z + (lit ? 3 : 0)));
      }
      // camera: inside the nave looking up its length (punched by every press), then lifting to look down on the floor
      const lift = smooth(floorOn, floorOn + beat.spb * 6, t), sp = since(pressT, t), pk = Math.exp(-sp / 0.08);
      ctx.cam.want(V(lerp(0.6, 0.5, lift) + spring(sp, 40, 10) * 0.2, lerp(1.8, 11, lift) - pk * 0.35, lerp(9, 6.5, lift) - pk * 0.5), V(0, lerp(3.2, 0, lift) - pk * 0.3, lerp(-6, -2.5, lift)), lerp(55, 45, lift) + pk * 3, 8);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(Math.sin(t * 0.8) * 4, 9 - pk * 3, 4 + kick * 2);
      const flash = Math.exp(-(t - span.t0) / 0.25) + 0.35 * pk;            // the drop's downbeat, and each press
      ctx.bg = new THREE.Color('#0e0c14').lerp(new THREE.Color('#f5e3b0'), clamp(flash * 0.6));
      g.scale.setScalar(Math.max(0.001, out));
    },
  };
}

// ---------------------------------------------------------------- 2. drop 2: the pen signs by itself, again and again
function signature(ctx, span) {
  // motion: tracing (the pen rides the loop it writes, leaning into the curves, trailing afterimages)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const paper = looks.mesh(geo.box(14, 0.08, 9), looks.at(4)); paper.position.y = -0.04; g.add(paper);
  // one looping signature: a scribble that ends where it began, so it can be copied forever
  const pts = [];
  for (let i = 0; i < 80; i++) {
    const a = i / 80 * Math.PI * 2;
    pts.push(V(Math.sin(a) * 4.2 + Math.sin(a * 5) * 0.7, 0, Math.sin(a * 2) * 1.5 + Math.cos(a * 3) * 0.5));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const tubeG = new THREE.TubeGeometry(curve, 400, 0.09, 8, true);
  const live = new THREE.Mesh(tubeG.clone(), looks.mat(looks.at(0))); g.add(live);   // the copy being written (no outline hull: it would show the whole loop ahead of the pen)
  const STACK = 4, stack = [];                                                // the finished copies under it
  for (let i = 0; i < STACK; i++) { const m = looks.mesh(tubeG, looks.at(i + 1)); g.add(m); stack.push(m); }
  const pen = new THREE.Group(); pen.scale.setScalar(1.7); g.add(pen);   // one huge rigid pen against the soft loop and the many small seals
  const body = looks.mesh(geo.cyl(0.18, 0.18, 3.2, 24), looks.at(0)); body.position.y = 1.9; pen.add(body);
  const nib = looks.mesh(geo.cone(0.18, 0.5, 24), looks.at(1)); nib.rotation.x = Math.PI; nib.position.y = 0.25; pen.add(nib);
  const cap = looks.mesh(geo.sphere(0.2), looks.at(0)); cap.position.y = 3.5; pen.add(cap);
  // afterimages of the pen, a few frames behind it
  const ghosts = [0.012, 0.024, 0.036].map((d, i) => {
    const m = new THREE.Mesh(geo.cyl(0.3, 0.03, 6.1, 12), looks.basic('#ffe7a8', { transparent: true, opacity: 0.22 - i * 0.06, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(m); return { m, d };
  });
  // seals stamped on the snares, piling up in rows along the bottom edge of the page
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const seals = inst(geo.cyl(0.32, 0.32, 0.08, 24), looks.mat(looks.at(5)), Math.max(1, snares.length));
  g.add(seals);
  const stamp = looks.mesh(geo.rbox(0.9, 0.9, 0.9, 0.12), looks.at(3)); g.add(stamp);
  const ink = inst(geo.sphere(0.06, 8), looks.mat(looks.at(5)), 3 * 10); g.add(ink);
  const rings = ringMesh(looks, 3, 0.55); g.add(rings);
  const loop = beat.spb * 8;                     // one signature every two bars
  const loops = Array.from({ length: Math.ceil((span.t1 - span.t0) / loop) + 1 }, (_, n) => span.t0 + n * loop);
  const total = tubeG.index.count;
  const sealPos = i => V(-6 + (i % 18) * 0.7, 0.04, 3.6 - Math.floor(i / 18) * 0.7);
  return {
    group: g,
    update(t, info) {
      const k = Math.max(0, t - span.t0), n = Math.floor(k / loop), f = (k % loop) / loop;
      // the copy being written, and the finished ones stacked under it like photocopies (they slide down a place, overshooting, on each new loop)
      live.material = looks.mat(looks.at(n));
      live.geometry.setDrawRange(0, Math.floor(total * f / 3) * 3);
      live.position.set(0, 0.1, 0);
      const sl = since(loops, t), slide = backOut(clamp(sl / 0.4), 2.2);
      stack.forEach((m, i) => {
        const age = i + 1, from = age - 1;
        m.visible = n >= age;
        looks.setShader(m, looks.at(n - age));
        const a = lerp(from, age, slide);
        m.position.set(a * 0.35, 0.1 - a * 0.02, -a * 0.5);
      });
      // the pen sits on the end of the line being drawn, leaning into the curve as nobody holds it
      const p = curve.getPointAt(f), tan = curve.getTangentAt(f), tb = curve.getTangentAt((f + 0.985) % 1);
      const turn = clamp((tan.x * tb.z - tan.z * tb.x) * 2.5, -0.3, 0.3);                        // how hard the line is bending here
      pen.position.copy(p);
      pen.rotation.set(tan.z * 0.5 + turn, 0, -tan.x * 0.5 - 0.25 - turn);
      ghosts.forEach(({ m, d }) => {
        const q = curve.getPointAt((f - d + 1) % 1);
        m.position.set(q.x, 3.1, q.z);
        m.rotation.copy(pen.rotation);
        m.visible = n > 0 || f > d;
      });
      // stamps on the snares: a wind-up before, a squash and an ink splash on the hit
      const sn = passed(snares, t);
      for (let i = 0; i < snares.length; i++) {
        if (i < sn) { const q = sealPos(i), a = t - snares[i]; seals.put(i, q.x, q.y, q.z, 0, 0, 0, 1 + spring(a, 26, 9) * 0.4, 1, 1 + spring(a, 26, 9) * 0.4); } else seals.hide(i);
      }
      seals.done();
      const last = sn > 0 ? snares[sn - 1] : -9, nextS = sn < snares.length ? snares[sn] : Infinity;
      const after = t - last, before = nextS - t;
      const target = sealPos(Math.max(0, sn - 1)), nextT = sealPos(sn);
      const up = after < 0.12 ? 0 : clamp((after - 0.12) / 0.15);
      const at = up < 1 ? target : nextT;
      const windup = before < 0.18 ? easeOut(1 - before / 0.18) : 0;         // lifts high, then slams down on the snare
      stamp.position.set(at.x, 0.5 + 1.4 * easeOut(up) * (1 - windup) + windup * 2.2 - (before < 0.05 ? (1 - before / 0.05) * 2.2 : 0), at.z);
      const sq = Math.exp(-after / 0.06);
      stamp.scale.set(1 + 0.35 * sq, 1 - 0.45 * sq, 1 + 0.35 * sq);
      stamp.rotation.y = spring(after, 20, 6) * 0.3;
      const sat = h => sealPos(h);
      burst(ink, snares, t, { life: 0.4, per: 10, origin: sat, speed: 3.5, grav: 14, size: 1, up: 0.6, floor: 0.04 });
      shock(rings, snares, t, { life: 0.35, origin: h => { const q = sealPos(h); return V(q.x, 0.06, q.z); }, r0: 0.3, r1: 1.2, hex: '#ffd27a', k: 1 });
      const kick = beat.env('kick', t, 0.12), shake = Math.exp(-after / 0.08);
      ctx.cam.want(V(p.x * 0.4 + 1 + Math.sin(t * 90) * 0.06 * shake, 9 - kick * 0.3, 7.5), V(p.x * 0.35, 0, 0.3), 45, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(p.x + 2, 6 + Math.exp(-sl / 0.2) * 3, p.z + 3);
      ctx.bg = new THREE.Color('#141016').lerp(new THREE.Color('#3a2a10'), Math.exp(-sl / 0.25) * 0.7 + Math.exp(-(t - span.t0) / 0.25));
      g.scale.setScalar(Math.max(0.001, 1 - easeOut(clamp(info.out * 2.5))));
    },
    dispose() { tubeG.dispose(); live.geometry.dispose(); },
  };
}

// ---------------------------------------------------------------- Turn: 9 against 16, realigning on the final chorus
function phase(ctx, span) {
  // motion: polyrhythmic phasing (16 cones and 9 spheres step round in sixteenths, drifting apart and back into line)
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, -5);
  const A = 16, B = 9, RA = 5.8, RB = 4.0;
  const ringA = [], ringB = [];
  for (let i = 0; i < A; i++) { const m = looks.mesh(geo.cone(0.32, 1.1, 4), looks.at(0)); g.add(m); ringA.push(m); }      // sixteen sharp points (the label's loop)
  for (let i = 0; i < B; i++) { const m = looks.mesh(geo.sphere(0.5), looks.at(3)); g.add(m); ringB.push(m); }          // nine soft spheres (his guitar)
  const trails = inst(geo.cone(0.32, 1.1, 4), looks.basic('#ffe9c0', { transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }), A * 3); g.add(trails);
  const rayG = geo.box(0.08, RA - RB + 1.2, 0.08);
  const ray = new THREE.Mesh(rayG, looks.basic('#fff6d8')); ray.position.y = (RA + RB) / 2; g.add(ray);
  const sparks = inst(geo.ico(0.07, 0), looks.basic('#fff1c0'), 2 * 24); g.add(sparks);
  const s16 = beat.spb / 4;
  const glide = k => Math.floor(k) + easeOut(clamp((k - Math.floor(k)) / 0.35));
  const angs = s => [glide(s) / A * Math.PI * 2, glide(s) / B * Math.PI * 2];
  // the steps where the two rings come closest to agreeing: sparks fly along the ray there
  const meet = [];
  for (let st = Math.ceil((span.t0 - span.t1) / s16); st <= 0; st++) {
    const d = c => Math.cos(c / A * Math.PI * 2 - c / B * Math.PI * 2);
    if (d(st) > 0.97 && d(st) >= d(st - 1) && d(st) >= d(st + 1)) meet.push(span.t1 + st * s16);
  }
  return {
    group: g,
    update(t, info) {
      // sixteenth steps counted back from the end of the Turn, so both rings stand at 12 o'clock exactly then
      const s = (t - span.t1) / s16;
      const [angA, angB] = angs(s);
      const q = ctx.quiet, kick = beat.env('kick', t, 0.15), sk = since(beat.ev.kick || [], t);
      const appear = easeOut(info.in), leave = info.out;
      const vis = Math.max(0.001, appear * (1 - 0.75 * q));
      ringA.forEach((m, i) => {
        const a = Math.PI / 2 + i / A * Math.PI * 2 - angA;
        const r = RA + leave * 20;
        m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        m.rotation.set(0, 0, a + Math.PI / 2);                 // each cone points in at the words
        m.scale.setScalar(Math.max(0.001, vis * (0.85 + 0.3 * kick)));
        looks.setShader(m, looks.at(i % 2 ? 0 : 4));
        // afterimages at the last three sixteenth positions
        for (let k = 1; k <= 3; k++) {
          const [pa] = angs(s - k * 0.33), b = Math.PI / 2 + i / A * Math.PI * 2 - pa;
          trails.put(i * 3 + k - 1, Math.cos(b) * r, Math.sin(b) * r, -0.1 * k, 0, 0, b + Math.PI / 2, vis * (1 - k * 0.2));
        }
      });
      trails.done();
      ringB.forEach((m, i) => {
        const a = Math.PI / 2 + i / B * Math.PI * 2 - angB;
        const r = RB + leave * 14;
        m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.4);
        // soft and breathing: they squash on each kick and wobble back, the cones never do
        const br = Math.sin(t * 2.2 + i * 0.7) * 0.18 + spring(sk - i * 0.012, 24, 8) * 0.3;
        m.rotation.set(0, 0, a);
        m.scale.set(1 + br, 1 - br, 1 + br);
        m.scale.multiplyScalar(Math.max(0.001, vis * (0.8 + 0.3 * kick)));
        looks.setShader(m, looks.at(3 + (i % 2)));
      });
      // the two rings' downbeats meet only when they agree: a ray between them, brightest at the realignment
      const agree = Math.cos(angA - angB);
      const near = smooth(0.92, 1, agree);
      ray.visible = near > 0.02 && leave < 0.5;
      ray.scale.set(1 + near * 3, Math.max(0.001, near), 1);
      ray.rotation.z = 0;
      const rayAt = () => V(0, (RA + RB) / 2, 0.2);
      burst(sparks, meet, t, { life: 0.7, per: 24, origin: rayAt, speed: 5, grav: 3, size: vis * 1.4, plane: 'xy' });
      ctx.bg = new THREE.Color('#100d12').multiplyScalar(1 + near * 0.6 + Math.exp(-since(meet, t) / 0.2) * 1.5);
    },
  };
}

// ---------------------------------------------------------------- 3. outro: the floor empties to one tile and a door
function lastTile(ctx, span) {
  // motion: trapdoor tumble (each tile hinges open on one edge on a kick, then drops spinning into the dark)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const TN = 8, tiles = [];
  const R = rng(17);
  const keep = 3 * TN + 4;                              // the tile where I stopped (near the middle)
  for (let x = 0; x < TN; x++) for (let z = 0; z < TN; z++) {
    const m = looks.mesh(geo.rbox(1.3, 0.16, 1.3, 0.04), looks.at(x * 3 + z));
    const hinge = new THREE.Group(); hinge.position.set((x - (TN - 1) / 2) * 1.4, 0.08, (z - (TN - 1) / 2) * 1.4); g.add(hinge);
    hinge.add(m);
    tiles.push({ m, hinge, x, z, i: x * TN + z, r: R(), dir: Math.floor(R() * 4) });
  }
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const order = tiles.filter(tl => tl.i !== keep).sort((a, b) => a.r - b.r);
  const fallAt = new Map();
  const bars = Math.max(1, Math.floor((span.t1 - span.t0) / (beat.spb * 4)) - 5);
  order.forEach((tl, k) => {
    const want = span.t0 + beat.spb * 4 * (1 + k / order.length * bars);
    const i = lastIndex(kicks, want) + 1;                             // on the next kick
    fallAt.set(tl.i, kicks[i] ?? want);
  });
  const falls = [...fallAt.values()].sort((a, b) => a - b);
  const dust = inst(geo.box(0.06, 0.06, 0.06), looks.mat(looks.at(2)), 4 * 6); g.add(dust);
  const d = door(looks, looks.signature, 1.6, 3.2, 0.16, false);
  d.group.position.set(0, 0, -7.5); g.add(d.group);
  const glow = new THREE.Mesh(geo.box(1.44, 3.1, 0.05), looks.basic('#fff3d6')); glow.position.set(0, 1.55, -7.5); g.add(glow);
  const doorAt = span.t0 + beat.spb * 4 * (bars * 0.7);
  const doorUp = doorAt + 1.2;
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.14), bar = Math.floor(beat.bar(t));
      for (const tl of tiles) {
        const f = tl.i === keep ? Infinity : fallAt.get(tl.i);
        const a = t - f;
        // anticipation: a shiver in the beat before; then the hinge swings down (0.18 s) and the tile drops away tumbling
        const shiver = a > -beat.spb && a < 0 ? Math.sin(t * 60 + tl.i) * 0.03 * (1 + a / beat.spb) : 0;
        const sw = clamp(a / 0.18), dr = clamp((a - 0.18) / 1.2);
        tl.m.visible = dr < 1;
        const ax = tl.dir % 2 ? 'x' : 'z', sgn = tl.dir < 2 ? 1 : -1;
        // swing about the tile's edge: offset the tile so the pivot sits on that edge
        tl.m.position.set(ax === 'z' ? -0.65 * sgn : 0, 0, ax === 'x' ? -0.65 * sgn : 0);
        tl.hinge.position.y = 0.08 - easeIn(dr) * 9 + (tl.i === keep ? kick * 0.12 : 0);
        tl.hinge.position.x = (tl.x - (TN - 1) / 2) * 1.4 + (ax === 'z' ? 0.65 * sgn : 0);
        tl.hinge.position.z = (tl.z - (TN - 1) / 2) * 1.4 + (ax === 'x' ? 0.65 * sgn : 0);
        const ang = easeIn(sw) * Math.PI / 2 * sgn + dr * (tl.r - 0.5) * 6;
        tl.hinge.rotation.set(ax === 'x' ? -ang : shiver, 0, ax === 'z' ? ang : shiver);
        const warp = Math.sin(dr * Math.PI) * 0.6;                          // the falling ones bend; the kept one never does
        const base = Math.max(0.001, easeOut(info.in) * (1 + (tl.i === keep ? 0.1 * kick : 0)));
        tl.m.scale.set(base * (1 + warp), base * (1 - warp * 0.5), base * (1 - warp * 0.6));
        looks.setShader(tl.m, tl.i === keep ? looks.signature : looks.forBar(bar, tl.x + tl.z));
      }
      const fi = h => { const tl = order.find(o => fallAt.get(o.i) === falls[h]); return tl ? V((tl.x - (TN - 1) / 2) * 1.4, 0.15, (tl.z - (TN - 1) / 2) * 1.4) : null; };
      burst(dust, falls, t, { life: 0.5, per: 6, origin: fi, speed: 1.6, grav: 5, size: 1, up: 0.9 });
      // the door rises with an overshoot, and light floods through it on the bar it lands
      const dp = backOut(clamp((t - doorAt) / 1.2), 1.6);
      d.group.position.y = (1 - dp) * -3.4;
      glow.position.y = 1.55 + (1 - dp) * -3.4;
      const flood = t > doorUp ? Math.exp(-(t - doorUp) / 0.5) : 0;
      glow.scale.set(1 + flood * 0.3, 1 + flood * 0.1, 1);
      const k = info.u;
      ctx.cam.want(V(lerp(9, 1.5, smooth(0.3, 1, k)), lerp(11, 2.6, smooth(0.3, 1, k)), lerp(9, 6.5, smooth(0.3, 1, k))), V(0, 0.4, lerp(0, -3, k)), 45 - flood * 3, 0.8);
      if (info.k < 0.05) ctx.cam.cut();
      const dl = clamp(dp);
      ctx.light.set(0, 2.2 + dl * 1.2, lerp(3, -6.5, dl));            // the light ends up coming through the door
      ctx.bg = new THREE.Color('#0d0b10').multiplyScalar(1 - 0.5 * dl).lerp(new THREE.Color('#fff3d6'), flood * 0.25);
    },
  };
}

// ---------------------------------------------------------------- bed: the dance floor under the singing
function floorBed(ctx) {
  // motion: stomp grid (floor tiles jump on the beat; verse sparse, build rising row by row, chorus all stomping, one tile left empty: the dare)
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.6, -11);
  const NX = 14, NZ = 6, S = 1.9;
  const cells = [];
  for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) cells.push({ x: (x - (NX - 1) / 2) * S, z: -z * S, cx: x, cz: z, r: hash(x * 7 + z * 13) });
  const dare = cells.findIndex(c => c.cx === NX / 2 && c.cz === 0);
  const A = inst(geo.rbox(S * 0.86, 0.3, S * 0.86, 0.06), looks.mat(looks.at(0)), cells.length); g.add(A);
  const B = inst(geo.rbox(S * 0.86, 0.3, S * 0.86, 0.06), looks.mat(looks.at(3)), cells.length); g.add(B);
  const dareTile = new THREE.Mesh(geo.rbox(S * 0.86, 0.3, S * 0.86, 0.06), looks.basic('#fff1c8')); g.add(dareTile);
  const coneG = new THREE.ConeGeometry(1.3, 9, 32, 1, true); coneG.translate(0, 4.5, 0);
  const beam = new THREE.Mesh(coneG, looks.basic('#fff1c8', { transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); g.add(beam);
  const modes = lyricModes(ctx);
  const kicks = beat.ev.kick || [], snares = beat.ev.snare || [];
  return {
    group: g,
    update(t) {
      const w = modes(t), mode = ctx.lyricState?.mode;
      const live = (1 - stepAside(ctx, t)) * (1 - 0.85 * ctx.quiet) * (mode === 'turn' ? 0 : 1);
      g.visible = live > 0.01;
      if (!g.visible) return;
      // keep out of the text band: under the verse and the build the floor sinks to a low, shallow strip below the words
      // (projected below y -4 at z 0); on the chorus it comes back up but stays deep (z < -10), where it reads as distant
      const wv = clamp(w.verse + w.pre);
      g.position.y = lerp(-3.6, -9.6, wv);
      g.scale.set(1, 1, lerp(1, 0.3, wv));
      const sk = since(kicks, t), ss = since(snares, t), bi = Math.floor(beat.beat(t));
      const kickUp = Math.exp(-sk / 0.12) * Math.min(1, sk / 0.025);
      const swap = lastIndex(snares, t) % 2;
      cells.forEach((c, i) => {
        // verse: one tile in four lifts gently, a different set each beat
        const v = w.verse * (hash(i * 3.1 + bi * 1.7) > 0.8 ? 0.35 * Math.exp(-sk / 0.3) : 0);
        // build: a wave runs from the back row to the front, faster and higher as the build goes on
        const wave = Math.sin((t * (2 + 6 * w.preU)) - c.cz * 0.9) * 0.5 + 0.5;
        const p = w.pre * (0.15 + 0.9 * w.preU) * wave;
        // chorus: every tile stomps on the kick, squashing on the way down
        const h = w.hook * (kickUp * (0.9 + 0.4 * c.r));
        const y = (v + p + h) * 1.1;
        const sq = 1 + 1.6 * h - 0.3 * w.hook * Math.exp(-sk / 0.05);
        const sc = Math.max(0.001, live * (0.55 + 0.45 * Math.max(w.verse * 0.6, w.pre, w.hook)));
        const odd = (c.cx + c.cz + swap) % 2 === 1;
        if (i === dare) { A.hide(i); B.hide(i); return; }
        (odd ? A : B).put(i, c.x, y * 0.6, c.z, 0, 0, 0, sc, sc * sq, sc);
        (odd ? B : A).hide(i);
      });
      A.done(); B.done();
      // the dare: one empty tile in the middle, lit from above, never stomped on
      const d = cells[dare], dk = Math.max(w.hook, w.pre * w.preU);
      dareTile.position.set(d.x, 0.15 * Math.sin(t * 3) * dk, d.z);
      dareTile.scale.setScalar(Math.max(0.001, live * (0.4 + 0.6 * dk) * (1 + 0.08 * Math.exp(-ss / 0.1) * w.hook)));
      beam.position.set(d.x, 0, d.z);
      beam.scale.set(Math.max(0.001, live * dk), Math.max(0.001, 1 - wv), Math.max(0.001, live * dk));
      beam.visible = dk > 0.02;
    },
  };
}

export default {
  stretches: ['boardroom', 'cathedral', 'signature', 'lastTile'],
  turn: 'phase',
  bed: 'floorBed',
  scenes: { boardroom, cathedral, signature, phase, lastTile, floorBed },
  motif: ctx => chair(ctx.looks, ctx.looks.at(0)),
};

// 1. Sunset, Improved: the skywriter's sunset. Six little engines comb the west into stripes; the sun goes down in
// bars of pink over orange; the drops are moire (two gratings beating against each other); the Turn is the moire in
// sound made visible: two stripe gratings, 12 against 11, drift, interfere, dissolve like skywriting and close into
// one held line. Dragons are only weight on the lines and glints along a curve nobody draws.
//
// Section map (beats, 122 bpm): intro 0 · verse 1 32 · pre 1 64 · chorus 1 80 (title 108) · drop 1 112 · verse 2 144
// (Lark 144, dragons 160) · pre 2 176 · chorus 2 192 · drop 2 224 · Turn 256 (roof 256, moire 256-288, dissolve 288-304,
// one tone + sermon 304-320) · build 320 · final chorus 336 (down) and 368 (up, A4 at 393) · final drop 400
// (circle 416-432) · look up 432 · outro 448 · end 480.
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);
const TAU = Math.PI * 2;
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };
const frac = x => x - Math.floor(x);

// ------------------------------------------------------------------ sections
const SECS = [['intro', 0], ['verse', 32], ['pre', 64], ['chorus', 80], ['drop', 112], ['verse', 144], ['pre', 176], ['chorus', 192],
  ['drop', 224], ['turn', 256], ['build', 320], ['chorus', 336], ['rise', 368], ['drop', 400], ['lookup', 432], ['outro', 448], ['end', 480]];
function sec(b) {
  let i = 0; while (i + 1 < SECS.length && b >= SECS[i + 1][1]) i++;
  const [kind, from] = SECS[i], to = SECS[i + 1] ? SECS[i + 1][1] : from + 32;
  return { kind, from, to, i, u: clamp((b - from) / (to - from)) };
}

// ------------------------------------------------------------------ shared pieces
// local materials, disposed with the scene
function matBag() {
  const list = [];
  const mk = (hex, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: C(hex), ...o }); list.push(m); return m; };
  mk.dispose = () => list.forEach(m => m.dispose());
  return mk;
}
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

// a gradient sky: stops [[v 0..1 bottom->top, '#hex'], ...]
function sampleStops(stops, v, out) {
  let i = 0; while (i + 1 < stops.length && v > stops[i + 1][0]) i++;
  const a = stops[i], b = stops[Math.min(stops.length - 1, i + 1)];
  const k = b[0] > a[0] ? clamp((v - a[0]) / (b[0] - a[0])) : 0;
  return out.copy(a[2] || (a[2] = C(a[1]))).lerp(b[2] || (b[2] = C(b[1])), k);
}
function makeSky(g, mk, { z = -45, w = 130, h = 70, y = 6, stops }) {
  const geom = new THREE.PlaneGeometry(w, h, 1, 32);
  const pos = geom.attributes.position, col = new Float32Array(pos.count * 3), tmp = new THREE.Color();
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = mk('#ffffff', { vertexColors: true, depthWrite: false, transparent: true });
  const mesh = new THREE.Mesh(geom, mat); mesh.position.set(0, y, z); mesh.renderOrder = -10; g.add(mesh);
  const paint = (sa, sb = null, k = 0) => {
    const t2 = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const v = pos.getY(i) / h + 0.5;
      sampleStops(sa, v, tmp); if (sb && k > 0) tmp.lerp(sampleStops(sb, v, t2), k);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geom.attributes.color.needsUpdate = true;
  };
  paint(stops);
  return { mesh, mat, paint, geom };
}

// the sun as horizontal bars: gaps open toward the bottom (the retro striped sun); clipped at the horizon
function makeSun(g, mk, n = 26, additive = false) {
  const mat = mk('#ffffff', additive ? ADD : { transparent: true, depthWrite: false });
  const m = inst(geo.box(1, 1, 1), mat, n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) m.setColorAt(i, c.set('#ffffff'));
  m.renderOrder = -8; g.add(m);
  const ca = new THREE.Color(), cb = new THREE.Color();
  // o: {x, y, z, r, gap 0..1, horizon, colA, colB, grad (0 = alternate, 1 = gradient top->bottom), shift (bar phase), bright}
  m.set = o => {
    ca.set(o.colA); cb.set(o.colB);
    const h = 2 * o.r / n;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5 + (o.shift || 0)) / n;               // 0 top .. 1 bottom
      if (f > 1) { m.hide(i); continue; }
      const yy = o.r * (1 - 2 * f);
      const gap = clamp((o.gap || 0) * Math.pow(f, 1.4) * 1.3);
      let top = o.y + yy + h * 0.5 * (1 - gap), bot = o.y + yy - h * 0.5 * (1 - gap);
      if (o.horizon !== undefined) bot = Math.max(bot, o.horizon);
      const half = Math.sqrt(Math.max(0, o.r * o.r - yy * yy));
      if (top <= bot + 0.005 || half < 0.02) { m.hide(i); continue; }
      m.put(i, o.x || 0, (top + bot) / 2, o.z, 0, 0, 0, half * 2, top - bot, 0.05);
      if (o.grad) c.copy(ca).lerp(cb, f); else c.copy(i % 2 ? cb : ca);
      c.multiplyScalar(o.bright ?? 1);
      m.setColorAt(i, c);
    }
    m.done();
  };
  return m;
}

// a city skyline: dark blocks along the horizon, windows on their faces
function makeSkyline(g, mk, { z = -30, base = -5, x0 = -48, x1 = 48, seed = 3, hMin = 1, hMax = 7, color = '#120a18', winCol = 4, winRow = 6 }) {
  const R = rng(seed), blocks = [];
  for (let x = x0; x < x1;) { const w = 1.4 + R() * 3.2, h = hMin + Math.pow(R(), 1.6) * (hMax - hMin); blocks.push({ x: x + w / 2, w, h, zz: z - R() * 2 }); x += w + R() * 0.25; }
  const body = inst(geo.box(1, 1, 1), mk(color), blocks.length);
  blocks.forEach((b, i) => body.put(i, b.x, base + b.h / 2 - 6, b.zz, 0, 0, 0, b.w, b.h + 12, 1.5));
  body.done(); g.add(body);
  const wins = [];
  blocks.forEach((b, bi) => {
    const cols = Math.max(1, Math.floor(b.w / 0.7)), rows = Math.max(1, Math.floor(b.h / 0.8));
    for (let r = 0; r < Math.min(rows, winRow); r++) for (let k = 0; k < Math.min(cols, winCol); k++) {
      if (R() < 0.35) continue;
      wins.push({ x: b.x + (k - (Math.min(cols, winCol) - 1) / 2) * 0.62, y: base + b.h - 0.6 - r * 0.8, z: b.zz + 0.77, bi, r: R(), d: Math.abs(b.x) / 48 });
    }
  });
  const win = inst(geo.plane(0.32, 0.42), mk('#ffffff', { transparent: true, depthWrite: false }), Math.max(1, wins.length));
  const c = new THREE.Color();
  wins.forEach((w, i) => { win.put(i, w.x, w.y, w.z); win.setColorAt(i, c.set('#000000')); });
  win.done(); g.add(win);
  // lit(i, w) -> 0..1, colour hex
  win.paint = (lit, hex) => {
    const on = C(hex), off = C('#1a1020');
    wins.forEach((w, i) => { win.setColorAt(i, c.copy(off).lerp(on, clamp(lit(w, i)))); });
    win.done();
  };
  return { body, win, blocks, wins };
}

// one of the six little engines (nose toward -x)
function makePlane(looks, id) {
  const p = new THREE.Group();
  const body = looks.mesh(geo.capsule(0.13, 0.75), id); body.rotation.z = Math.PI / 2; p.add(body);
  const wing = looks.mesh(geo.rbox(0.34, 0.05, 1.5, 0.02), id); wing.position.set(-0.05, 0.02, 0); p.add(wing);
  const tail = looks.mesh(geo.rbox(0.22, 0.34, 0.05, 0.02), id); tail.position.set(0.48, 0.18, 0); p.add(tail);
  const stab = looks.mesh(geo.rbox(0.18, 0.04, 0.55, 0.02), id); stab.position.set(0.48, 0.03, 0); p.add(stab);
  return p;
}

// a grating: n bars (instanced), centred; transform the mesh to move or turn it
function makeGrating(g, mat, { n = 70, spacing = 0.55, thick = 0.22, len = 80 }) {
  const m = inst(geo.box(1, 1, 1), mat, n);
  for (let i = 0; i < n; i++) m.put(i, 0, (i - (n - 1) / 2) * spacing, 0, 0, 0, 0, len, thick, 0.02);
  m.done(); g.add(m);
  m.layout = (sp, th, ln = len) => { for (let i = 0; i < n; i++) m.put(i, 0, (i - (n - 1) / 2) * sp, 0, 0, 0, 0, ln, th, 0.02); m.done(); };
  return m;
}

// concentric rings merged into one geometry (for the zone-plate moire)
function ringSet(n, step, width) {
  const parts = [];
  for (let i = 1; i <= n; i++) parts.push(new THREE.RingGeometry(i * step, i * step + width, 72));
  const pos = [], idx = []; let off = 0;
  for (const p of parts) { const a = p.attributes.position.array; for (let k = 0; k < a.length; k++) pos.push(a[k]); for (const i of p.index.array) idx.push(i + off); off += a.length / 3; p.dispose(); }
  const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setIndex(idx);
  return gm;
}

// palettes
const DUSK = [[0, '#ff8a3a'], [0.16, '#f0506a'], [0.4, '#7a2c7a'], [0.7, '#2a1440'], [1, '#100a22']];
const PLAIN = [[0, '#f2a06a'], [0.2, '#b86a7e'], [0.5, '#4a3a6a'], [1, '#141a34']];
const HOT = [[0, '#ff7a20'], [0.18, '#ff3d6a'], [0.45, '#8a1a6a'], [0.8, '#2a0c36'], [1, '#12061c']];
const NIGHT = [[0, '#b44a68'], [0.15, '#5a2650'], [0.45, '#1c1236'], [1, '#07061a']];
const GOLD = [[0, '#ffd66a'], [0.2, '#f0a0b0'], [0.5, '#9a7ad0'], [0.85, '#3a2c6a'], [1, '#1c1640']];
const DAWN = [[0, '#ffc6a0'], [0.22, '#e6a0b8'], [0.5, '#8a86c0'], [1, '#22305a']];
const PINK = '#ff5fa2', ORANGE = '#ffa63a', GOLDC = '#ffcc4a', LILAC = '#c4a0ff';

// ================================================================== 0-64: the west sky (intro: the plain sunset; verse 1: six engines comb it into stripes)
function westSky(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: DUSK, z: -46 });
  const sun = makeSun(g, mk, 28);
  const city = makeSkyline(g, mk, { z: -30, base: -5.4, seed: 11, hMax: 4 });
  // six engines and their trails
  const planes = [], trails = [];
  const trailMat = [mk(PINK, { transparent: true, depthWrite: false }), mk(ORANGE, { transparent: true, depthWrite: false })];
  for (let i = 0; i < 6; i++) {
    const p = makePlane(looks, 'risograph'); p.scale.setScalar(3.4); g.add(p); planes.push(p);
    const tr = new THREE.Mesh(geo.box(1, 1, 1), trailMat[i % 2]); tr.renderOrder = -6; g.add(tr); trails.push(tr);
  }
  const spark = inst(geo.sphere(0.12, 12), mk('#fff3d0', ADD), 6); g.add(spark);
  const B = b => beat.time(b);
  const arrive = [8, 12, 16, 20, 24, 28].map(B);               // the intro: they report for work, one per bar
  const depart = [34, 38, 42, 46, 50, 54].map(B);              // verse 1: they comb the west, one per bar
  const fly = beat.spb * 6;
  const rowY = i => 5.3 - i * 0.85;
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.12), glock = ctx.music.env('glock', t, 0.25);
      const out = 1 - info.out, q = ctx.quiet;
      const sunY = lerp(5.5, 1.5, smooth(0, 64, b));
      // the plain sun first, a disc in one warm gradient; the stripes it gets are the planes' trails, not gaps
      sun.set({ x: 0, y: sunY, z: -44, r: 10, gap: 0, colA: '#ffe7a0', colB: '#ff7a3a', grad: 1, horizon: -4.6, bright: 1 });
      city.win.paint(w => smooth(40 + w.r * 20, 44 + w.r * 20, b) * 0.6, '#ffb070');
      planes.forEach((p, i) => {
        const a = clamp((t - arrive[i]) / 1.2), d = clamp((t - depart[i]) / fly);
        // parked in a loose echelon over the city, then away across the west laying a stripe
        const px = d > 0 ? lerp(20, -30, easeInOut(d)) : lerp(26, 4.5 + i * 2.1, easeOut(a));
        const py = d > 0 ? rowY(i) : 5.4 - i * 0.35 + Math.sin(t * 1.3 + i) * 0.08;
        p.position.set(px, py, -13);
        p.rotation.set(0.25, 0, Math.sin(t * 2 + i) * 0.05 + (d > 0 && d < 1 ? 0.06 : 0));
        p.visible = a > 0 && d < 1;
        const tr = trails[i];
        const x1 = 26, x0 = d > 0 ? Math.min(x1, px + 0.6) : x1;
        tr.visible = d > 0;
        const shimmer = 0.8 + 0.2 * Math.sin(t * 3 + i * 1.7);
        tr.material.opacity = 0.85 * out * (1 - 0.6 * q);
        // the stripe lays from where the engine started to where it is, then holds the whole width
        const left = d >= 1 ? -40 : x0, right = 40;
        tr.position.set((left + right) / 2, rowY(i), -13.6);
        tr.scale.set(Math.max(0.001, right - left), 0.5 * shimmer, 0.05);
        if (d > 0 && d < 1) spark.put(i, px + 1.9, py, -12.8, 0, 0, 0, 2 + 4 * glock); else spark.hide(i);
      });
      spark.done();
      sky.mat.opacity = 1;
      // the intro is a still picture coming up out of the dark; the camera breathes in toward the default
      const intro = 1 - smooth(24, 32, b);
      ctx.post.dim = Math.max(ctx.post.dim, 1 - smooth(0, 3, b)) ;
      if (b < 32) ctx.cam.want(V(0, 0.6 + intro * 1.2, lerp(12.5, 16, intro)), V(0, lerp(0, 2.5, intro), 0), 40, 1.2);
      ctx.light.set(0, sunY + 4, -10);
      ctx.bg = C('#1a0f22');
      ctx.fog = 0.006;
      g.visible = out > 0.02;
      sky.mat.opacity = out;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== 64-80: pre 1, the avenue (every window opens, every face turns the colour I chose)
function avenue(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: DUSK, z: -120, w: 260, h: 140, y: 10 });
  const sun = makeSun(g, mk, 20);
  const R = rng(5), blocks = [];
  for (const side of [-1, 1]) for (let z = -5; z > -110;) { const d = 4 + R() * 5, h = 7 + R() * 14, w = 3 + R() * 3; blocks.push({ side, z: z - d / 2, d, h, w }); z -= d + 0.4; }
  const body = inst(geo.box(1, 1, 1), looks.mat('crepuscular-dust#avenue'), blocks.length);
  blocks.forEach((b, i) => body.put(i, b.side * (4.6 + b.w / 2), -4 + b.h / 2, b.z, 0, 0, 0, b.w, b.h, b.d));
  body.done(); g.add(body);
  const wins = [];
  blocks.forEach(b => {
    const cols = Math.floor(b.d / 1.1), rows = Math.floor((b.h - 1) / 1.4);
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) wins.push({ x: b.side * 4.58, y: -2.6 + r * 1.4, z: b.z + (k - (cols - 1) / 2) * 1.1, side: b.side, r: R() });
  });
  const win = inst(geo.plane(0.55, 0.8), mk('#ffffff'), wins.length);
  wins.forEach((w, i) => win.put(i, w.x, w.y, w.z, 0, -w.side * Math.PI / 2, 0));
  g.add(win);
  const floor = new THREE.Mesh(geo.box(9.2, 0.1, 220), mk('#120a18')); floor.position.set(0, -4.05, -100); g.add(floor);
  const c = new THREE.Color(), off = C('#24182e'), on = C(PINK), warm = C('#ffc890');
  // each window opens on a hat, near ones first
  const hats = (beat.ev.hat || []).filter(x => x >= span.t0 - 0.05 && x < span.t1);
  const order = wins.map((w, i) => i).sort((a, b) => (wins[b].z - wins[a].z) + (wins[a].r - wins[b].r) * 12);
  const openAt = new Array(wins.length);
  order.forEach((wi, k) => { const h = hats[Math.min(hats.length - 1, Math.floor(k / order.length * hats.length * 0.55))]; openAt[wi] = h ?? span.t0; });
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), u = clamp((b - 64) / 16);
      const tint = smooth(72, 76, b);                    // every face turns the colour he chose
      const dark = smooth(78, 79.6, b);                  // the last bar empties before the chorus
      wins.forEach((w, i) => {
        const o = clamp((t - openAt[i]) / 0.12) * (1 - dark * clamp((b - 78 - (w.z + 110) / 110 * 1.4) * 3));
        c.copy(off).lerp(warm, o).lerp(on, o * tint);
        win.setColorAt(i, c);
      });
      win.done();
      looks.P('crepuscular-dust#avenue').color('uBody', C('#2a1d3a').lerp(C('#a0306a'), tint), 0.88).set('uHaze', 0.15).set('uCover', 0.45).color('uBeam', '#ff9ad0', 0.3 + 0.7 * tint).set('uShafts', lerp(3, 12, u)).set('uSoft', lerp(0.2, 0.02, u));
      sun.set({ x: 0, y: 1.6, z: -116, r: 9, gap: lerp(0.2, 0.6, u), colA: PINK, colB: ORANGE, horizon: -4, bright: 1 - 0.3 * dark });
      sky.mat.opacity = easeOut(info.in) * (1 - info.out);
      g.visible = info.out < 1;
      ctx.post.dim = Math.max(ctx.post.dim, 0.45 * dark);
      ctx.light.set(0, 4, -40);
      ctx.bg = C('#2a1530');
      ctx.fog = 0.012;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== chorus: the sun goes down in stripes (80-112; and 336-368 over the sea)
function stripedSun(ctx, span, sea = false) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const b0 = beat.beat(span.t0), b1 = beat.beat(span.t1);
  const sky = makeSky(g, mk, { stops: HOT, z: -46 + (sea ? 0.6 : 0.3) });
  const sun = makeSun(g, mk, 30), sun2 = sea ? makeSun(g, mk, 33, true) : null;
  const city = sea ? null : makeSkyline(g, mk, { z: -30, base: -5, seed: 4, hMax: 6, winRow: 5 });
  // the six trails, now across the whole sky
  const lines = inst(geo.box(1, 1, 1), mk('#ffffff', { transparent: true, depthWrite: false }), 6); g.add(lines);
  const c = new THREE.Color();
  // the sea: the sun's bars broken into a rippling column on the water
  let refl = null, water = null;
  if (sea) {
    water = new THREE.Mesh(geo.box(200, 0.1, 80), mk('#140818')); water.position.set(0, -4.6, -40); g.add(water);
    refl = inst(geo.box(1, 1, 1), mk('#ffffff', ADD), 40); g.add(refl);
    for (let i = 0; i < 40; i++) refl.setColorAt(i, c.set('#000'));
  }
  const crash = (beat.ev.crash || []).filter(x => x >= span.t0 - 0.05 && x < span.t1 + 0.1);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), u = clamp((b - b0) / (b1 - b0)), kick = beat.env('kick', t, 0.13), snare = beat.env('snare', t, 0.1);
      const out = info.out > 0 ? 0 : 1;                                       // a hard cut into the drop
      g.visible = out > 0;
      // the title arrival (the last 8 beats): the stripes snap even and burn brighter
      const title = smooth(b1 - 4.5, b1 - 3.5, b) ;
      const hor = sea ? -4.5 : -5;
      const sunY = lerp(5, -2.5, easeInOut(u));
      const gap = lerp(0.45, 0.8, u) * (1 - 0.6 * title) + 0.22 * kick * (1 - title);
      sun.set({ x: 0, y: sunY, z: -44, r: 11, gap, colA: PINK, colB: ORANGE, horizon: hor, bright: 1 + 0.35 * title });
      if (sun2) {
        // over the sea the sun is two gratings out of step: 30 bars against 33, drifting (the Turn has changed the hook)
        sun2.set({ x: 0, y: sunY, z: -43.8, r: 11, gap: 0.55, colA: '#ff8ac0', colB: '#ffd070', horizon: hor, shift: frac(b / 8) - 0.5, bright: 0.4 });
        let k = 0;
        for (let i = 0; i < 40; i++) {
          const d = i / 40, y = hor - 0.12 - Math.pow(d, 1.4) * 9;
          const w = (9 - 6 * d) * (0.6 + 0.4 * Math.sin(i * 2.1 + t * 2.4 + Math.sin(t * 0.7 + i))) * clamp((sunY + 11 - hor) / 6);
          const x = Math.sin(i * 1.3 + t * 1.8) * 0.4 * d;
          refl.put(k, x, y, -42 + d * 30, 0, 0, 0, Math.max(0.01, w), 0.12 + d * 0.2, 0.05);
          refl.setColorAt(k, c.set(i % 2 ? ORANGE : PINK).multiplyScalar((0.45 - 0.3 * d) * (1 + 0.6 * kick))); k++;
        }
        refl.done();
      }
      if (city) city.win.paint(w => smooth(96 + w.d * 5, 97 + w.d * 5, b) + kick * 0.3 * (w.r > 0.7 ? 1 : 0), '#ffd2a0');
      for (let i = 0; i < 6; i++) {
        const y = 12.5 - i * 1.3 + (sea ? 1 : 0);
        lines.put(i, 0, y, -40, 0, 0, 0, 140, 0.32 * (1 + 0.35 * kick) * (0.85 + 0.15 * Math.sin(t * 2.5 + i)), 0.05);
        lines.setColorAt(i, c.set(i % 2 ? ORANGE : PINK).multiplyScalar(0.75));
      }
      lines.done();
      sky.mat.opacity = 1;
      const nc = crash.length ? clamp(1 - (t - crash[Math.max(0, passed(crash, t) - 1)]) / 0.5) : 0;
      ctx.post.flash = Math.max(ctx.post.flash, 0.12 * nc * (passed(crash, t) > 0 ? 1 : 0));
      ctx.light.set(0, sunY + 6, -6);
      ctx.bg = C('#24081e');
      ctx.fog = 0.006;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== drop 1 (stretch): two gratings over the sun, the moire pumps
function moireDrop(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: HOT, z: -48 });
  const disc = new THREE.Mesh(geo.sphere(1, 48), looks.mat('moire-silk#sun')); disc.scale.set(9, 9, 0.6); disc.position.set(0, 1, -36); g.add(disc);
  const ink = mk('#1a0620');
  const A = makeGrating(g, ink, { n: 84, spacing: 0.5, thick: 0.21, len: 90 }); A.position.z = -14;
  const B2 = makeGrating(g, mk('#1a0620'), { n: 84, spacing: 0.5, thick: 0.21, len: 90 }); B2.position.z = -13.7;
  const kicks = (beat.ev.kick || []).filter(x => x >= span.t0 - 0.05 && x < span.t1);
  const bar0 = Math.floor(beat.bar(span.t0));
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), bar = Math.floor(beat.bar(t)), kick = beat.env('kick', t, 0.16);
      const burst = backOut(clamp((t - span.t0 - 0.35) / 0.5), 1.6);
      const leave = easeIn(clamp(info.out * 2.5));
      // the falling string hook: each bar the top grating steps to the other side; the Juno pump breathes it on the kick
      const side = (bar - bar0) % 2 ? 1 : -1, step = 0.045 + 0.012 * ((bar - bar0) % 4);
      const ang = side * step * (0.7 + 0.3 * kick);
      B2.rotation.z = ang;
      // bars 5-8: the bass sings the hook; its pitch changes the spacing (the fringes swell with the melody)
      const vox = music.patch('morphbass3', t) ? music.height('morphbass3', t) : 0.5;
      const sing = b >= 128 ? 1 : 0;
      const sp = 0.5 * (1 + 0.035 * kick + sing * 0.07 * (vox - 0.5));
      B2.layout(sp, 0.21);
      A.scale.set(1, Math.max(0.001, burst), 1); B2.scale.set(1, Math.max(0.001, burst), 1);
      A.position.y = leave * 30; B2.position.y = -leave * 30;
      looks.P('moire-silk#sun').set('uRibs', 80 + 120 * kick).set('uLines', 6 + 6 * sing * vox).color('uSilk', '#ff5a2a', 0.8).color('uSheen', '#ffe0a0', 0.6).set('uSheenAmt', 1.6);
      sky.mat.opacity = 1;
      ctx.post.tilt = 0.05 * Math.sin(b * Math.PI / 8);
      ctx.post.aberration = 0.25 * kick;
      ctx.cam.want(V(0, 0.4, 12 - 0.4 * kick), V(0, 0.6, 0), 40, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 4, 6);
      ctx.bg = C('#24081e');
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== verse 2: the glass of water (144-160), then the dragons roost in the lines (160-176)
function roost(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: PLAIN, z: -45.8 });
  const sun = makeSun(g, mk, 24);
  // the ledge and the glass: plain, clear, still
  const ledge = looks.mesh(geo.rbox(14, 0.35, 2.2, 0.06), 'sky-scatter'); ledge.position.set(9, -1.1, -5); g.add(ledge);
  const glass = new THREE.Group(); glass.position.set(5.4, -0.92, -4.6); g.add(glass);
  const cup = looks.mesh(geo.cyl(0.62, 0.5, 1.7, 40, true), 'photoelastic'); cup.position.y = 0.85; glass.add(cup);
  const water = looks.mesh(geo.cyl(0.57, 0.48, 1.05, 40), 'photoelastic#water'); water.position.y = 0.55; glass.add(water);
  const base = looks.mesh(geo.cyl(0.5, 0.5, 0.08, 40), 'photoelastic'); base.position.y = 0.04; glass.add(base);
  // six stripes, each 90 short segments (so they can sag where something heavy lands on them)
  const SEG = 90, LN = 6, X0 = -42, X1 = 42;
  const segs = inst(geo.box(1, 1, 1), mk('#ffffff', { transparent: true, depthWrite: false }), SEG * LN); g.add(segs);
  const R = rng(21);
  // the roosts: one lands every two beats from 160.5, on a random line at a random place; the line takes the weight
  const roosts = [];
  for (let k = 0; k < 9; k++) roosts.push({ b: 160.5 + k * 1.75, line: Math.floor(R() * LN), x: lerp(-26, 26, R()), w: 3 + R() * 3, depth: 0.9 + R() * 0.9 });
  // scales along an unseen curve: glints that only show near the dips
  const GL = 70;
  const glints = inst(geo.ico(0.3, 0), looks.mat('moire-silk#scale'), GL); g.add(glints);
  const halos = inst(geo.sphere(0.5, 12), mk('#ffd0ec', ADD), GL); g.add(halos);
  const glintCol = mk('#ffffff', ADD);
  const c = new THREE.Color(), cA = C(PINK), cB = C(ORANGE);
  const lineY = i => 10.5 - i * 1.25;
  const sag = (i, x, b) => {
    let y = 0;
    for (const r of roosts) {
      if (r.line !== i || b < r.b) continue;
      const a = b - r.b, land = 1 - Math.exp(-a * 3) * Math.cos(a * 9);          // lands, bounces, settles
      const d = (x - r.x) / r.w;
      y -= r.depth * land * Math.exp(-d * d);
    }
    return y;
  };
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.12);
      const lines = smooth(158, 161, b);                     // the plain half has no stripes at all
      const fade = easeOut(info.in) * (1 - info.out);
      const shimmerAll = smooth(168, 170, b);
      sun.set({ x: 0, y: lerp(-0.5, -3.5, smooth(144, 176, b)), z: -44, r: 8, gap: 0, colA: '#ffe2b0', colB: '#f08a5a', grad: 1, horizon: -5, bright: 0.95 });
      for (let i = 0; i < LN; i++) for (let s = 0; s < SEG; s++) {
        const k = i * SEG + s;
        if (lines <= 0.001) { segs.hide(k); continue; }
        const xa = lerp(X0, X1, s / SEG), xb = lerp(X0, X1, (s + 1) / SEG);
        const ya = lineY(i) + sag(i, xa, b), yb = lineY(i) + sag(i, xb, b);
        const ang = Math.atan2(yb - ya, xb - xa), len = Math.hypot(xb - xa, yb - ya);
        segs.put(k, (xa + xb) / 2, (ya + yb) / 2, -34, 0, 0, ang, len * 1.04, 0.36 * lines, 0.05);
        const sh = 0.75 + 0.25 * Math.sin(s * 0.7 - t * 5 + i) * (0.3 + 0.7 * shimmerAll) + 0.4 * Math.max(0, -sag(i, xa, b)) * Math.sin(t * 9 + s);
        segs.setColorAt(k, c.copy(i % 2 ? cB : cA).multiplyScalar(clamp(sh, 0.2, 1.4) * fade));
      }
      segs.done();
      // glints: an arc above each settled roost, as if a long body lay along the line; they wink with the glockenspiel
      const gl = music.env('glock', t, 0.35);
      let n = 0;
      for (const r of roosts) {
        if (b < r.b + 0.4) continue;
        for (let j = 0; j < 7 && n < GL; j++, n++) {
          const x = r.x + (j - 3) * r.w * 0.32, y = lineY(r.line) + sag(r.line, x, b) + 0.25 + Math.sin(j / 6 * Math.PI) * 0.7;
          const tw = (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 4 + j * 1.9 + r.x), 3)) * (0.7 + 0.6 * gl);
          glints.put(n, x, y, -33.5, t + j, j, 0, Math.max(0.001, tw * 1.6 * fade));
          halos.put(n, x, y, -33.6, 0, 0, 0, Math.max(0.001, tw * 1.3 * fade));
        }
      }
      for (; n < GL; n++) { glints.hide(n); halos.hide(n); }
      glints.done(); halos.done();
      halos.material.opacity = 0.35;
      // the glass: plain; its water trembles only on the kick, a little
      looks.P('photoelastic#water').set('uLoad', 0.4 + 0.6 * kick).color('uTint', '#bfe6ff', 0.8);
      looks.P('photoelastic').set('uLoad', 0.6).set('uTurn', frac(b / 16));
      looks.P('moire-silk#scale').set('uSheenAmt', 2).color('uSilk', '#ffb0d8', 0.5);
      glass.visible = ledge.visible = true;
      g.visible = info.out < 1;
      sky.mat.opacity = fade;
      ctx.light.set(-4, 3, 4);
      ctx.bg = C('#1c1a30');
      ctx.fog = 0.008;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== pre 2: every roof holds a stranger, every stranger holds their breath
function roofs(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: DUSK, z: -95, w: 220, h: 120, y: 8 });
  const sun = makeSun(g, mk, 24);
  const R = rng(9), cells = [];
  const COLS = 15, ROWS = 11;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
    const x = (k - (COLS - 1) / 2) * 4.2 + (R() - 0.5) * 0.8, z = -9 - r * 5.2, top = -7.6 + R() * 2.6 - r * 0.05;
    cells.push({ x, z, top, w: 2.6 + R() * 1.1, d: 3 + R() * 1.4, r: R(), row: r });
  }
  const roofsM = inst(geo.box(1, 1, 1), looks.mat('crepuscular-dust'), cells.length);
  cells.forEach((c, i) => roofsM.put(i, c.x, c.top - 6, c.z, 0, 0, 0, c.w, 12, c.d));
  roofsM.done(); g.add(roofsM);
  const folk = inst(geo.capsule(0.16, 0.42), mk('#0a0610'), cells.length); g.add(folk);
  const heads = inst(geo.sphere(0.15, 10), mk('#0a0610'), cells.length); g.add(heads);
  const claps = [...(beat.ev.hat || [])].filter(x => x >= span.t0 - 0.05 && x < beat.time(184));
  const order = cells.map((_, i) => i).sort((a, b) => cells[a].row - cells[b].row + (cells[a].r - cells[b].r) * 2);
  const at = new Array(cells.length);
  order.forEach((ci, k) => { at[ci] = claps[Math.min(claps.length - 1, Math.floor(k / order.length * claps.length))] ?? span.t0; });
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const held = smooth(184.3, 185.2, b);                  // everyone stops moving at once
      const dark = smooth(186, 191.6, b);
      cells.forEach((c, i) => {
        const p = clamp((t - at[i]) / 0.2);
        if (p <= 0) { folk.hide(i); heads.hide(i); return; }
        const bob = (1 - held) * Math.abs(Math.sin(t * 3 + c.r * 9)) * 0.08;
        const lean = held * 0.35;                            // every head tilts up to the sky
        folk.put(i, c.x, c.top + 0.4 * p + bob, c.z, -lean * 0.3, 0, 0, p);
        heads.put(i, c.x, c.top + 0.86 * p + bob + 0.02, c.z - lean * 0.12, 0, 0, 0, p);
      });
      folk.done(); heads.done();
      sun.set({ x: 0, y: -1, z: -92, r: 14, gap: 0.65, colA: PINK, colB: ORANGE, horizon: -8.2, bright: 1 });
      looks.P('crepuscular-dust').set('uShafts', lerp(6, 14, smooth(176, 184, b))).set('uMotes', 1.6 * (1 - held)).set('uDrift', 0.3 * (1 - held));
      sky.mat.opacity = easeOut(info.in);
      g.visible = info.out < 1 && !(info.out > 0);
      ctx.post.dim = Math.max(ctx.post.dim, 0.55 * dark);
      ctx.light.set(0, 3, -60);
      ctx.bg = C('#2a1530');
      ctx.fog = 0.014;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== chorus 2: looking straight up between the towers at a striped sky
function upTowers(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const R = rng(31);
  const towers = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + R() * 0.3, r = 7 + R() * 3.5;
    towers.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, w: 3 + R() * 2.5, d: 3 + R() * 2.5, h: 50 + R() * 25, ry: R() * 0.6 });
  }
  const tw = inst(geo.box(1, 1, 1), mk('#0e0814'), towers.length);
  towers.forEach((o, i) => tw.put(i, o.x, o.h / 2 - 8, o.z, 0, o.ry, 0, o.w, o.h, o.d));
  tw.done(); g.add(tw);
  // windows on the faces that look inward
  const wins = [];
  towers.forEach((o, i) => {
    const toward = Math.atan2(-o.x, -o.z);
    for (let r = 0; r < 26; r++) for (let k = 0; k < 3; k++) {
      const yy = -4 + r * 2.1, side = (k - 1) * 0.9;
      wins.push({ x: o.x + Math.sin(toward) * (o.w * 0.5 + 0.03) + Math.cos(toward) * side, y: yy, z: o.z + Math.cos(toward) * (o.d * 0.5 + 0.03) - Math.sin(toward) * side, ry: toward, r: R() });
    }
  });
  const win = inst(geo.plane(0.5, 0.9), mk('#ffffff'), wins.length);
  wins.forEach((w, i) => win.put(i, w.x, w.y, w.z, 0, w.ry, 0));
  g.add(win);
  // the ceiling of sky: a gradient lid and stripes across it
  const lid = makeSky(g, mk, { stops: HOT, z: 0, w: 120, h: 120, y: 0 });
  lid.mesh.rotation.x = Math.PI / 2; lid.mesh.position.set(0, 70, 0);
  const STR = 30;
  const stripes = inst(geo.box(1, 1, 1), mk('#ffffff', { transparent: true, depthWrite: false }), STR); g.add(stripes);
  const c = new THREE.Color();
  const eg = ctx.music.notes('eguitar');
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.13), u = info.u;
      const title = smooth(b0(span) + 27.5, b0(span) + 28.5, b);
      const gi = music.index('eguitar', t);
      for (let i = 0; i < wins.length; i++) {
        const w = wins[i], flick = hash(i * 3.1 + Math.floor(gi / 2) * 0.37) > 0.72 ? 1 : 0;
        win.setColorAt(i, c.set('#2a1a30').lerp(C(w.r > 0.5 ? '#ffd0a0' : PINK), clamp(0.15 + 0.85 * flick + title)));
      }
      win.done();
      const rot = b * 0.012;
      for (let i = 0; i < STR; i++) {
        const y = 68, zz = (i - (STR - 1) / 2) * 3.4;
        stripes.put(i, Math.sin(rot) * zz, y, Math.cos(rot) * zz, 0, rot, 0, 200, 0.05, 1.3 * (1 + 0.45 * kick));
        stripes.setColorAt(i, c.set(i % 2 ? ORANGE : PINK).multiplyScalar(1 + 0.4 * title));
      }
      stripes.done();
      // the camera lies on its back in the street; the words ride with it
      const a = b * 0.02;
      const up = V(Math.sin(a), 0, -Math.cos(a));
      ctx.cam.want(V(0, -6, 0), V(Math.sin(a) * 0.5, 40, -Math.cos(a) * 0.5), 62, 4, up);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1;
      ctx.post.scrim = 0.45;
      ctx.lightAtCamera(2, 3, 6);
      ctx.bg = C('#1a0818');
      ctx.fog = 0.006;
      ctx.post.flash = Math.max(ctx.post.flash, 0.15 * title * (1 - smooth(b0(span) + 28.5, b0(span) + 30, b)));
      g.visible = info.out <= 0;
    },
    dispose() { mk.dispose(); },
  };
}
const b0 = span => span.b0;

// ================================================================== drop 2 (stretch): two zone plates of rings, their centres pulled apart by the scream
function ringDrop(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: HOT, z: -48 });
  const sun = new THREE.Mesh(geo.sphere(1, 48), looks.mat('moire-silk#sun')); sun.scale.set(8, 8, 0.5); sun.position.set(0, 1, -36); g.add(sun);
  const gm = ringSet(46, 0.42, 0.19);
  const A = new THREE.Mesh(gm, mk('#1a0620', { side: THREE.DoubleSide })); A.position.z = -13; g.add(A);
  const B2 = new THREE.Mesh(gm, mk('#1a0620', { side: THREE.DoubleSide })); B2.position.z = -12.8; g.add(B2);
  const Cc = new THREE.Mesh(gm, mk(PINK, { side: THREE.DoubleSide, transparent: true })); Cc.position.z = -12.6; g.add(Cc);
  const brass = (ctx.song.inst.brass || []).map(r => r[0]).filter(x => x >= span.t0 && x < span.t1);
  const bMid = beat.beat(span.t0) + 17;
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.15), scream = music.env('morphbass3', t, 0.4);
      const burst = backOut(clamp((t - span.t0 - 0.35) / 0.5), 1.4), leave = easeIn(clamp(info.out * 2.5));
      const ang = b * Math.PI / 8;
      A.position.set(-1.2 * Math.cos(ang) - 1.2 * scream, -0.6 * Math.sin(ang), -13);
      B2.position.set(1.2 * Math.cos(ang) + 1.2 * scream, 0.6 * Math.sin(ang), -12.8);
      const s = Math.max(0.001, burst * (1 + leave * 3));
      A.scale.setScalar(s); B2.scale.setScalar(s * (1 + 0.03 * kick));
      const third = smooth(bMid - 0.5, bMid, b);                // escalation: a third plate in pink from the second half
      Cc.visible = third > 0; Cc.material.opacity = 0.75 * third;
      Cc.position.set(Math.sin(ang * 1.5) * 2.4, Math.cos(ang * 1.5) * 2.4 + 1, -12.6); Cc.scale.setScalar(s * 0.92);
      const bi = passed(brass, t), bs = bi ? clamp(1 - (t - brass[bi - 1]) / 0.25) : 0;
      ctx.post.flash = Math.max(ctx.post.flash, 0.1 * bs);
      ctx.post.aberration = 0.3 * kick + 0.4 * bs;
      ctx.post.tilt = 0.06 * Math.sin(b * Math.PI / 16);
      looks.P('moire-silk#sun').set('uRibs', 60 + 150 * scream).set('uLines', 12).color('uSilk', '#ff3a5a', 0.8).color('uSheen', '#ffe0a0', 0.6);
      sky.mat.opacity = 1;
      ctx.cam.want(V(Math.sin(b * 0.1) * 1.2, 0.4, 12 - 0.5 * kick), V(0, 0.5, 0), 40, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.bg = C('#24081e');
      ctx.light.set(0, 4, 6);
    },
    dispose() { mk.dispose(); gm.dispose(); },
  };
}

// ================================================================== THE TURN: the roof, cold tea, the moire in sound, and one held tone
function turnRoof(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: NIGHT, z: -46.5, w: 220, h: 120, y: 10 });
  // the roof: a dark parapet and the flat roof in front of it; one plain cup on the parapet
  const roof = new THREE.Mesh(geo.box(120, 0.2, 40), mk('#0c0a16')); roof.position.set(0, -5.6, -4); g.add(roof);
  const wall = new THREE.Mesh(geo.box(120, 1.2, 0.6), mk('#141022')); wall.position.set(0, -5, -8); g.add(wall);
  const cap = new THREE.Mesh(geo.box(120, 0.08, 0.7), mk('#5a3a5a')); cap.position.set(0, -4.38, -8); g.add(cap);
  const cup = new THREE.Group(); cup.position.set(-4.6, -4.34, -7.9); cup.scale.setScalar(1.25); g.add(cup);
  const body = looks.mesh(geo.cyl(0.36, 0.28, 0.6, 32), 'gouache-flat'); body.position.y = 0.3; cup.add(body);
  const handle = looks.mesh(geo.torus(0.17, 0.045, 24, 8), 'gouache-flat'); handle.position.set(0.4, 0.33, 0); cup.add(handle);
  const tea = new THREE.Mesh(geo.cyl(0.32, 0.32, 0.02, 32), mk('#4a3020')); tea.position.y = 0.55; cup.add(tea);
  // the two gratings: A repeats its figure every 12 sixteenths, B every 11. As dashes, so they can come undone.
  const pA = 1.0, pB = pA * 11 / 12, NB = 23, DASH = 26, X0 = -48, X1 = 48;
  const dl = (X1 - X0) / DASH;
  const mA = inst(geo.box(1, 1, 1), mk(PINK, ADD), NB * DASH), mB = inst(geo.box(1, 1, 1), mk(ORANGE, ADD), NB * DASH);
  g.add(mA); g.add(mB);
  const R = rng(77), jit = Array.from({ length: NB * DASH * 2 }, () => [R(), R(), R()]);
  const c = new THREE.Color();
  const T = x => beat.time(x);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), q = ctx.quiet, al = ctx.almost;
      const fade = easeOut(info.in) * (1 - easeIn(info.out));
      // drift: B gains a whole bar-figure on A every 33 beats; the moire bands slide down one full period
      const drift = clamp(b - 256, 0, 33) / 33;
      const hold = al;                                                       // the almost line: hold the breath, freeze the slide
      const dis = smooth(288, 302, b);                                       // the stripes come undone like skywriting
      const one = smooth(302, 308, b);                                       // into one held tone
      const close = smooth(306, 319, b);                                     // the detune closing to unison
      const eA = music.env('morphbass', t, 0.3), eB = music.env('morphbass2', t, 0.3);
      const horizon = 1.2;
      const lit = 0.6 * (1 - 0.85 * q) * (1 - 0.35 * hold) * fade;
      for (const [m, p, ph, e, side, off] of [[mA, pA, 0, eA, 1, 0], [mB, pB, drift * pB, eB, -1, NB * DASH]]) {
        for (let i = 0; i < NB; i++) for (let d = 0; d < DASH; d++) {
          const k = i * DASH + d, j = jit[off + k];
          let y = -1.5 + i * p - ph, x = X0 + (d + 0.5) * dl, len = dl * 1.02, th = 0.5 * p;
          // dissolving: dashes shrink, wander, drop
          x += (j[0] - 0.5) * 3.5 * dis; y -= j[1] * 1.4 * dis; len *= 1 - 0.75 * dis * (0.5 + j[2]);
          // one tone: every dash gathers on the horizon, A just above, B just below, closing to one line
          const yy = horizon + side * 0.45 * (1 - close);
          y = lerp(y, yy, one); x = lerp(x, X0 + (d + 0.5) * dl, one); len = lerp(len, dl * 1.02, one); th = lerp(th, 0.07, one);
          const vis = lerp(1 - dis * (0.4 + 0.6 * j[2] * dis), 1, one);
          m.put(k, x, y, -30, 0, 0, 0, Math.max(0.001, len), th, 0.04);
          m.setColorAt(k, c.setScalar(lit * vis * (0.55 + 0.45 * e * (1 - one)) * (1 + 0.6 * one)));
        }
        m.done();
      }
      // the cup: there all along, plain; it is the only thing left when he sings the small line
      cup.visible = fade > 0.01;
      sky.mat.opacity = fade;
      ctx.post.trail = Math.max(ctx.post.trail, 0.82 * dis * (1 - one));
      ctx.post.vignette = 0.25 + 0.3 * one;
      ctx.light.set(-6, 2, 3);
      ctx.bg = C('#07061a');
      ctx.fog = 0.006;
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== build (stretch): the one line splits back into six and the engines pull them up
function climb(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: NIGHT, z: -46.4 });
  const sun = makeSun(g, mk, 24);
  const planes = [], trails = [];
  for (let i = 0; i < 6; i++) {
    const p = makePlane(looks, 'risograph'); p.scale.setScalar(3); g.add(p); planes.push(p);
    const tr = new THREE.Mesh(geo.box(1, 1, 1), mk(i % 2 ? ORANGE : PINK, ADD)); g.add(tr); trails.push(tr);
  }
  const line = new THREE.Mesh(geo.box(1, 1, 1), mk('#ffe2d0', ADD)); g.add(line);
  const b0s = beat.beat(span.t0);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), u = clamp((b - b0s) / 12), kick = beat.env('kick', t, 0.12), snare = beat.env('snare', t, 0.08);
      const gap = smooth(334.6, 335, b) * (1 - smooth(335.9, 336, b));       // the gap: black, then the impact
      const horizon = 1.2;
      line.position.set(0, horizon, -30); line.scale.set(80, 0.07 * (1 - u), 0.04); line.visible = u < 1;
      planes.forEach((p, i) => {
        const a = clamp(u * 1.4 - i * 0.07);
        const x = lerp(-12 + i * 4.8, -18 + i * 7.2, easeIn(a)), y = horizon + easeIn(a) * (8 + i * 1.2);
        p.position.set(x, y, -22); p.rotation.set(0.3, 0, Math.PI / 2 - 0.35 + i * 0.12);
        p.visible = a > 0.01;
        const tr = trails[i];
        tr.position.set((x + (-12 + i * 4.8)) / 2, (y + horizon) / 2, -28);
        const dx = x - (-12 + i * 4.8), dy = y - horizon;
        tr.scale.set(Math.max(0.001, Math.hypot(dx, dy)), 0.45, 0.04); tr.rotation.z = Math.atan2(dy, dx);
        tr.visible = a > 0.01;
      });
      sun.set({ x: 0, y: lerp(-14, -3, easeOut(u)), z: -44, r: 11, gap: 0.5 + 0.2 * snare, colA: PINK, colB: ORANGE, horizon: horizon - 6, bright: 0.9 });
      ctx.post.zoom = 0.5 * u * u;
      ctx.post.dim = Math.max(ctx.post.dim, gap * 0.97);
      ctx.cam.want(V(0, lerp(0.4, -1.5, u), lerp(12, 10, u)), V(0, lerp(1, 5, u), 0), 40, 2);
      if (info.k < 0.05) ctx.cam.cut();
      sky.mat.opacity = 1 - info.out;
      ctx.light.set(0, 6, 4);
      ctx.bg = C('#07061a');
      g.visible = info.out <= 0.001;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== final chorus, second half: coming up in stripes, gold over lilac
function sunrise(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: GOLD, z: -45.2 });
  const sun = makeSun(g, mk, 30);
  const city = makeSkyline(g, mk, { z: -30, base: -5, seed: 8, hMax: 7, color: '#1c1430' });
  const folk = inst(geo.capsule(0.13, 0.3), mk('#100a1c'), city.blocks.length); g.add(folk);
  const RAYS = 18;
  const rays = inst(geo.box(1, 1, 1), mk('#ffe9a8', ADD), RAYS); g.add(rays);
  const c = new THREE.Color();
  const sb = beat.beat(span.t0);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), u = clamp((b - sb) / 32), kick = beat.env('kick', t, 0.13);
      const climb = smooth(sb + 16, sb + 24, b);                 // all of the city climbs to the roofs
      const peak = smooth(sb + 24.6, sb + 25.4, b);              // the A4: the sun clears the horizon
      const sunY = lerp(-9, 3.5, easeInOut(clamp(u * 1.15)));
      sun.set({ x: 0, y: sunY, z: -44, r: 11, gap: lerp(0.8, 0.25, u) + 0.15 * kick * (1 - peak), colA: GOLDC, colB: LILAC, horizon: -5, bright: 1 + 0.3 * peak });
      city.win.paint(w => smooth(sb + 14 + w.r * 8, sb + 15 + w.r * 8, b), '#ffe0a0');
      city.blocks.forEach((bl, i) => {
        const p = clamp((b - (sb + 16) - hash(i * 3.3) * 7) / 0.6);
        if (p <= 0 || bl.h < 1.5) folk.hide(i); else folk.put(i, bl.x, -5 + bl.h + 0.3 * backOut(p) - 0.15, bl.zz + 0.2, 0, 0, 0, 1);
      });
      folk.done();
      for (let i = 0; i < RAYS; i++) {
        const a = (i / (RAYS - 1) - 0.5) * 2.6 + Math.PI / 2, L = 60 * (0.35 + 0.65 * peak) * clamp(u * 2);
        rays.put(i, Math.cos(a) * L / 2, sunY + Math.sin(a) * L / 2, -43, 0, 0, a, L, 0.35 + 0.6 * peak, 0.02);
        rays.setColorAt(i, c.setScalar((0.08 + 0.25 * peak) * (i % 2 ? 1 : 0.6) * (1 + 0.5 * kick)));
      }
      rays.done();
      ctx.post.flash = Math.max(ctx.post.flash, 0.22 * peak * (1 - smooth(sb + 25.4, sb + 27, b)));
      sky.mat.opacity = 1;
      g.visible = info.out <= 0;
      ctx.light.set(0, sunY + 4, -4);
      ctx.bg = C('#1c1640');
      ctx.fog = 0.006;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== final drop (stretch): three gratings, three basses; the last four bars run the whole circle
function finalDrop(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: GOLD, z: -48 });
  const disc = new THREE.Mesh(geo.sphere(1, 48), looks.mat('moire-silk#sun')); disc.scale.set(9, 9, 0.6); disc.position.set(0, 1, -36); g.add(disc);
  const rig = new THREE.Group(); rig.position.set(0, 0.8, -14); g.add(rig);
  const inks = ['#2a1060', '#6a0a40', '#0a2050'];
  const gr = inks.map((h, i) => { const m = makeGrating(rig, mk(h, { transparent: true }), { n: 60, spacing: 0.72, thick: 0.3, len: 90 }); m.position.z = i * 0.2; m.rotation.z = i * TAU / 3; return m; });
  const names = ['morphbass', 'morphbass2', 'morphbass3'];
  const brass = (ctx.song.inst.brass || []).map(r => r[0]).filter(x => x >= span.t0 && x < span.t1);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.15);
      const burst = backOut(clamp((t - span.t0 - 0.35) / 0.5), 1.5), leave = easeIn(clamp(info.out * 2.5));
      // the circle: from beat 416 the whole rig turns 45 degrees on every chord (every two beats)
      const circ = b >= 416 ? Math.floor((b - 416) / 2) + easeOut(clamp(frac((b - 416) / 2) * 3)) : 0;
      rig.rotation.z = -circ * Math.PI / 4;
      gr.forEach((m, i) => {
        const e = music.env(names[i], t, 0.3);
        m.rotation.z = i * TAU / 3 + 0.05 * Math.sin(b * Math.PI / 4 + i * 2) + 0.04 * e;
        m.material.opacity = 0.55 + 0.45 * e;
        m.scale.set(1, Math.max(0.001, burst * (1 + leave * 2)), 1);
      });
      const bi = passed(brass, t), bs = bi ? clamp(1 - (t - brass[bi - 1]) / 0.25) : 0;
      ctx.post.flash = Math.max(ctx.post.flash, 0.08 * bs);
      ctx.post.aberration = 0.25 * kick + 0.3 * bs;
      looks.P('moire-silk#sun').set('uRibs', 100 + 100 * kick).set('uLines', 14).color('uSilk', GOLDC, 0.8).color('uSheen', '#ffffff', 0.5);
      sky.mat.opacity = 1;
      ctx.cam.want(V(0, 0.4, 12 - 0.5 * kick), V(0, 0.6, 0), 40, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.bg = C('#1c1640');
      ctx.light.set(0, 4, 6);
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== look up: the striped zenith (432-452)
function lookUp(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: GOLD, z: -46 });
  const N = 36;
  const spokes = inst(geo.box(1, 1, 1), mk('#ffffff', { transparent: true, depthWrite: false }), N); g.add(spokes);
  const dome = makeSky(g, mk, { stops: [[0, '#ffcf70'], [0.5, '#c070c0'], [1, '#2a1a50']], z: 0, w: 160, h: 160, y: 0 });
  dome.mesh.rotation.x = Math.PI / 2; dome.mesh.position.set(0, 40, -10);
  const c = new THREE.Color();
  const city = makeSkyline(g, mk, { z: -30, base: -5, seed: 8, hMax: 7, color: '#1c1430' });
  city.win.paint(() => 1, '#ffe0a0');
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.13);
      const up = easeInOut(smooth(432, 437, b)) * (1 - easeInOut(smooth(445.5, 450.5, b)));   // back down before the morning line
      const spin = b * 0.03;
      for (let i = 0; i < N; i++) {
        const a = i / N * TAU + spin;
        spokes.put(i, Math.cos(a) * 40, 39.5, -10 + Math.sin(a) * 40, 0, -a, 0, 80, 0.05, 2.4 * (1 + 0.5 * kick) * (0.7 + 0.3 * Math.sin(i * 1.7)));
        spokes.setColorAt(i, c.set(i % 2 ? GOLDC : PINK));
      }
      spokes.done();
      const look = V(Math.sin(spin) * 2 * up, lerp(0.5, 40, up), lerp(0, -10, up));
      ctx.cam.want(V(0, lerp(0.4, -2, up), lerp(12, 4, up)), look, lerp(40, 70, up), 3, up > 0.5 ? V(0, 0, -1) : null);
      ctx.textLock = 1;
      ctx.post.scrim = 0.25;
      ctx.lightAtCamera();
      sky.mat.opacity = 1;
      ctx.bg = C('#1c1640');
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ================================================================== outro: morning in the east, the same six engines, more of the pink
function dawnEast(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(), mk = matBag();
  const sky = makeSky(g, mk, { stops: DAWN, z: -45 });
  const glow = makeSun(g, mk, 20);
  const city = makeSkyline(g, mk, { z: -30, base: -5.6, seed: 17, hMax: 3, color: '#262040' });
  city.win.paint(() => 0, '#000000');
  const planes = [], trails = [];
  for (let i = 0; i < 6; i++) {
    const p = makePlane(looks, 'risograph'); p.scale.setScalar(2.6); g.add(p); planes.push(p);
    const tr = new THREE.Mesh(geo.box(1, 1, 1), mk(i % 2 ? '#ff9ac8' : PINK, { transparent: true, depthWrite: false })); g.add(tr); trails.push(tr);
  }
  const end = ctx.song.duration;
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t);
      const tEnd = beat.time(480);
      planes.forEach((p, i) => {
        const st = beat.time(454 + i * 2.5), d = clamp((t - st) / (beat.spb * 10));
        const x = lerp(-34, 34, easeInOut(d)), y = 8 - i * 1.0;
        p.position.set(x, y, -20); p.rotation.set(0.25, Math.PI, 0); p.visible = d > 0 && d < 1;
        const tr = trails[i];
        const left = -40, right = d >= 1 ? 40 : x - 0.6;
        tr.visible = d > 0;
        // the last two stripes keep beating against each other into silence; the rest have gone
        const last = i >= 4 ? 1 : 1 - smooth(470, 476, b);
        const beatK = i >= 4 ? 0.5 + 0.5 * Math.cos((b - 470) * Math.PI / (2 + Math.max(0, b - 470) * 0.35) + (i === 5 ? Math.PI : 0)) : 1;
        const fin = 1 - smooth(482, (end - 1) / beat.spb, b);
        tr.material.opacity = 0.85 * last * lerp(1, beatK, smooth(470, 472, b)) * fin;
        tr.position.set((left + right) / 2, y, -20.6); tr.scale.set(Math.max(0.001, right - left), 0.55 * (1 + 0.6 * smooth(465, 468, b)), 0.05);
      });
      glow.set({ x: 0, y: lerp(-9, -6.5, smooth(452, 492, b)), z: -44, r: 7, gap: 0, colA: '#fff2d0', colB: '#ffb0a0', grad: 1, horizon: -5, bright: 1 });
      sky.mat.opacity = easeOut(info.in);
      ctx.post.dim = Math.max(ctx.post.dim, smooth(end - 4, end - 0.2, t));
      ctx.light.set(4, 4, 4);
      ctx.bg = C('#22305a');
      g.visible = info.out < 1;
    },
    dispose() { mk.dispose(); },
  };
}

// ------------------------------------------------------------------ the module
const SCENES = {
  westSky, avenue, roost, roofs, ringDrop, moireDrop, turnRoof, climb, sunrise, finalDrop, lookUp, dawnEast,
  sunDown: (ctx, span) => stripedSun(ctx, span, false),
  sunSea: (ctx, span) => stripedSun(ctx, span, true),
  upTowers: (ctx, span) => upTowers(ctx, Object.assign(span, { b0: ctx.beat.beat(span.t0) })),
};

export default {
  shaders: {
    signature: 'moire-silk',
    set: ['moire-silk', 'sky-scatter', 'op-art-lines', 'aurora-veil', 'photoelastic', 'crepuscular-dust', 'risograph'],
    extra: ['moire-silk#sun', 'moire-silk#scale', 'crepuscular-dust#avenue', 'photoelastic#water'],
  },
  moments: {
    turn: { from: { beat: 256 }, to: { beat: 323 } },
    small: ['Up on the roof'],
    almost: ['I could have let it set', "I couldn't stand to be"],
    hero: ['become'],
    dragon: ['dragon', 'dragons', 'roost'],
  },
  stretches: [null, 'moireDrop', 'ringDrop', 'climb', 'finalDrop', null, null],
  score: [
    { scene: 'westSky', from: { beat: 0 }, to: { beat: 64 } },
    { scene: 'avenue', from: { beat: 64 }, to: { beat: 80 } },
    { scene: 'sunDown', from: { beat: 80 }, to: { beat: 112 } },
    { scene: 'roost', from: { beat: 144 }, to: { beat: 176 } },
    { scene: 'roofs', from: { beat: 176 }, to: { beat: 192 } },
    { scene: 'upTowers', from: { beat: 192 }, to: { beat: 224 } },
    { scene: 'sunSea', from: { beat: 336 }, to: { beat: 368 } },
    { scene: 'sunrise', from: { beat: 368 }, to: { beat: 400 } },
    { scene: 'lookUp', from: { beat: 432 }, to: { beat: 452 } },
    { scene: 'dawnEast', from: { beat: 452 }, to: { t: 241.866 } },
  ],
  turn: 'turnRoof',

  // the shader score
  shade(t, ctx) {
    const L = ctx.looks, B = ctx.beat, b = B.beat(t), s = sec(b), M = ctx.music;
    const kick = B.env('kick', t, 0.12), snare = B.env('snare', t, 0.1);
    const bass = M.env('morphbass', t, 0.25), bass2 = M.env('morphbass2', t, 0.25);
    const bar = Math.floor(b / 4);
    const silk = L.P('moire-silk'), op = L.P('op-art-lines'), sky = L.P('sky-scatter'), aur = L.P('aurora-veil'),
      ph = L.P('photoelastic'), dust = L.P('crepuscular-dust'), riso = L.P('risograph');
    const k = s.kind;
    if (k === 'intro' || k === 'verse' || k === 'outro' || k === 'end') {
      // telling: coarse, slow, horizontal (skywriting), matte
      silk.set('uRibs', 28).set('uLines', 2.5).set('uDrift', 0.02).set('uSheenAmt', 0.7);
      op.set('uPeriod', 24).set('uAngle', 0).set('uBulge', 0.8);
      sky.set('uTwilight', 0.7).set('uMie', 0.5);
      aur.set('uFlow', 0.12).set('uSharp', 1.6).set('uGlow', 0.8);
      ph.set('uLoad', 0.6 + 1.6 * bass).set('uTurn', frac(b / 32));
      dust.set('uShafts', 3).set('uSoft', 0.14);
      riso.set('uMisreg', 1.2).set('uDensity', 0.8);
      if (k === 'outro' || k === 'end') { silk.color('uSilk', '#ff8ac0', 0.6); sky.color('uSun', '#ffd0e0', 0.6); }
    } else if (k === 'pre' || k === 'build') {
      // building: everything tightens and turns as the line climbs
      const u = s.u;
      silk.set('uRibs', lerp(30, 140, u)).set('uLines', lerp(3, 10, u)).set('uSheenAmt', lerp(0.8, 1.6, u));
      op.set('uPeriod', lerp(24, 10, u)).set('uAngle', lerp(0, 35, u));
      dust.set('uShafts', lerp(3, 12, u)).set('uSoft', lerp(0.14, 0.02, u));
      riso.set('uMisreg', lerp(1.2, 7, u));
      ph.set('uLoad', lerp(1, 4, u) + snare);
      sky.set('uTwilight', lerp(0.7, 0.2, u));
    } else if (k === 'chorus' || k === 'rise') {
      // shouting: fine, glossy, pumping on the kick; the stripes flip side each bar
      const gold = k === 'rise';
      silk.set('uRibs', 170).set('uLines', 12).set('uSheenAmt', 1.1 + 0.9 * kick).set('uDrift', 0.08)
        .color('uSilk', gold ? '#d9a520' : (bar % 2 ? '#ff4a8a' : '#ff7a2a'), 0.6).color('uSheen', gold ? '#e8d0ff' : '#ffe0b0', 0.5);
      op.set('uPeriod', 9).set('uAngle', bar % 2 ? 35 : 145).set('uBulge', 2.2);
      if (gold) op.color('uLineA', '#ffb020', 0.8).color('uLineB', '#8a5ad0', 0.8);
      sky.set('uTwilight', 0.18).set('uMie', 0.8 + 1.0 * kick);
      aur.set('uSharp', 7).set('uGlow', 1.4 + 0.8 * kick).set('uFlow', 0.5);
      ph.set('uLoad', 2.5 + 2.5 * kick);
      dust.set('uShafts', 14).set('uSoft', 0.01);
      riso.set('uMisreg', 6 + 6 * snare);
    } else if (k === 'drop' || k === 'lookup') {
      // the moire drops: the bass drives the ribs; registration slips on the snare
      const vox = M.height('morphbass3', t, 0.5);
      silk.set('uRibs', 60 + 160 * bass).set('uLines', 6 + 8 * vox).set('uSheenAmt', 1.5);
      op.set('uPeriod', 6 + 16 * (1 - bass)).set('uAngle', 90);
      ph.set('uLoad', 5 * bass).set('uTurn', frac(b / 8));
      riso.set('uMisreg', 12 * snare);
      sky.set('uMie', 2 * kick);
    } else if (k === 'turn') {
      // THE TURN: the only place the shaders beat against themselves. The two basses' drift (12 against 11 sixteenths,
      // realigning every 33 beats) drives the ribs, the risograph's registration and the op-art period together;
      // the silk's watermark lines thin from many to one as the stripes close into one held tone.
      const d = clamp(b - 256, 0, 33) / 33, beatK = Math.abs(Math.sin(Math.PI * d * 3));
      const one = smooth(302, 316, b), dis = smooth(288, 302, b);
      silk.set('uRibs', lerp(40 + 150 * beatK, 20, one)).set('uLines', lerp(9, 0.5, one)).set('uDrift', 0.4 * (1 - one)).set('uWater', lerp(1, 0.3, dis))
        .color('uSilk', '#40306a', 0.4);
      op.set('uConcentric', 1).set('uPeriod', lerp(10 + 22 * beatK, 40, one)).set('uContrast', lerp(1, 0.5, dis));
      riso.set('uMisreg', lerp(12 * beatK, 0, one));
      sky.set('uStars', 2).set('uDensity', 0.4).set('uTwilight', 0.5);
      aur.set('uFlow', 1.2).set('uHeight1', 6).set('uGlow', 1 + 0.6 * (bass + bass2));
      ph.set('uTurn', d).set('uLoad', 1 + 2 * Math.abs(bass - bass2));
      dust.set('uMotes', 2).set('uShafts', 2);
    }
    // the lens: the drops slip, everywhere else holds still
    if (k === 'drop') ctx.post.aberration = Math.max(ctx.post.aberration, 0.25 * kick);
  },

  scenes: SCENES,

  // the striped sun, about 1.5 units
  motif(ctx) {
    const g = new THREE.Group();
    const n = 9, r = 0.75;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, yy = r * (1 - 2 * f), gap = 0.6 * Math.pow(f, 1.4);
      const h = 2 * r / n * (1 - gap), w = 2 * Math.sqrt(Math.max(0, r * r - yy * yy));
      const m = ctx.looks.mesh(geo.rbox(Math.max(0.05, w), h, 0.12, 0.02), i % 2 ? 'moire-silk' : 'sky-scatter');
      m.position.y = yy; g.add(m);
    }
    return g;
  },
};

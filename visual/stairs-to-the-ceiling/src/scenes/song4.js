// 4. Ribbon Across the Airport. A present for the whole city: a red ribbon over every runway; nobody can leave.
// 92 bpm (beat 0.652 s, bar 2.61 s). Section map in beats (gen.py, work_r2/song_4):
//   0 intro (mellotron, piano) · 16 verse 1 (tying it, 4 a.m.) · 48 pre 1 (wake up) · 64 chorus 1 · 96 gate (announcers)
//   104 verse 2 (the stakes: lilies, the board says Here) · 136 Teo (questions, riddles) · 168 pre 2 (THE SERMON: free)
//   184 chorus 2 · 216 trumpet solo (+ announcers) · 232 bridge (the dragon on the bow; 248 the boarding pass)
//   264 THE TURN: the orchestral rise · 328 silence · 332 THE CHORD · 340 the cut (one string) · 344 after (noon, the shears,
//   Teo's flight, 368 the almost-seeing line, 380 the curtain call) · 392 final chorus · 424 tag · 432 outro (announcers)
// Stretches: 0 intro (the airfield lights come on) · 1 gate (the departures board: DELAYED) · 2 solo (the board plays the
//            trumpet) · 3 (left to the Turn layer: silence, the chord, the cut) · 4 outro (the board: ARRIVED, lights out).
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SPB = 60 / 92;
const TB = b => b * SPB;
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };
const fade = info => easeOut(info.in) * (1 - clamp(info.out * 2.5));
const bare = s => s.toLowerCase().replace(/[^a-z']/g, '');
function word(ctx, who, text, after = 0) {
  const ws = who === 'lead' ? ctx.song.words : (ctx.music.voices[who]?.words || []);
  return ws.find(w => w.t >= after - 0.01 && bare(w.text) === text) || null;
}
const notesIn = (ctx, name, t0, t1) => ctx.music.notes(name).filter(r => r[0] >= t0 - 0.01 && r[0] < t1);
const lineT = (ctx, who, prefix, after = 0) => {
  const ls = who === 'lead' ? ctx.song.lines : (ctx.song.voices.find(v => v.who === who)?.lines || []);
  return ls.find(l => l.t >= after - 0.01 && l.text.toLowerCase().startsWith(prefix.toLowerCase())) || null;
};
const GEO = new Map();
const keep = (key, make) => { if (!GEO.has(key)) { const g = make(); g.userData.keep = true; GEO.set(key, g); } return GEO.get(key); };
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
const glow = (ctx, hex) => ctx.looks.basic(hex, ADD);
const RIB = 'holo-foil#ribbon';

// ---------------------------------------------------------------- the departures board: split-flap cells from a glyph atlas
const CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-?\'';
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const C = 8, R = 6, cw = 64, ch = 88, cv = document.createElement('canvas');
  cv.width = C * cw; cv.height = R * ch;
  const x = cv.getContext('2d');
  x.fillStyle = '#16161b'; x.fillRect(0, 0, cv.width, cv.height);
  x.font = 'bold 62px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  [...CHARS].forEach((c, i) => {
    const cx = (i % C) * cw, cy = Math.floor(i / C) * ch;
    x.fillStyle = '#1e1e25'; x.fillRect(cx + 3, cy + 3, cw - 6, ch - 6);
    x.fillStyle = '#f2e3a8'; x.fillText(c, cx + cw / 2, cy + ch / 2 + 3);
    x.fillStyle = '#08080a'; x.fillRect(cx + 3, cy + ch / 2 - 1, cw - 6, 2);
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  ATLAS = { tex, C, R, mat: new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }) };
  return ATLAS;
}
// schedule: [{t, rows: ['ROW TEXT', ...]}] sorted by t. Each change ripples left to right and flips through letters.
function board(ctx, cols, rows, w = 0.5, h = 0.7) {
  const A = atlas();
  const n = cols * rows, g = new THREE.Group();
  const pos = new Float32Array(n * 12 * 3), uv = new Float32Array(n * 12 * 2), idx = [];
  for (let i = 0; i < n * 3; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); bg.setIndex(idx);
  const mesh = new THREE.Mesh(bg, A.mat); mesh.frustumCulled = false; g.add(mesh);
  const back = new THREE.Mesh(geo.box(cols * w + 0.6, rows * h * 1.15 + 0.6, 0.2), ctx.looks.basic('#0b0b0f')); back.position.z = -0.15; g.add(back);
  const cell = c => { const i = Math.max(0, CHARS.indexOf(c)); return [(i % A.C) / A.C, 1 - Math.floor(i / A.C) / A.R]; };
  const quad = (q, P, U) => { for (let k = 0; k < 4; k++) { pos.set(P.slice(k * 3, k * 3 + 3), (q * 4 + k) * 3); uv.set(U.slice(k * 2, k * 2 + 2), (q * 4 + k) * 2); } };
  const gw = 1 / A.C, gh = 1 / A.R;
  const halfUV = (c, top) => { const [u0, v1] = cell(c), v0 = v1 - gh, vm = v1 - gh / 2; return top ? [[u0, v1], [u0 + gw, v1], [u0, vm], [u0 + gw, vm]] : [[u0, vm], [u0 + gw, vm], [u0, v0], [u0 + gw, v0]]; };
  const STEP = 0.05;
  g.update = (t, sched, stagger = 0.03) => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, delay = c * stagger + r * 0.06;
      let e = -1; for (let k = 0; k < sched.length; k++) if (sched[k].t + delay <= t) e = k;
      const chAt = k => (k < 0 ? ' ' : ((sched[k].rows[r] || '').toUpperCase().padEnd(cols).charAt(c)) || ' ');
      const now = chAt(e), prev = chAt(e - 1);
      let shown = now, next = now, f = 1;
      if (e >= 0 && prev !== now) {
        const a = CHARS.indexOf(prev), b = CHARS.indexOf(now), N = CHARS.length, dist = ((b - a) % N + N) % N, steps = Math.min(dist, 8);
        const k = (t - sched[e].t - delay) / STEP;
        if (k < steps) { const j = Math.floor(k); shown = CHARS[(a + Math.round(j * dist / steps)) % N]; next = CHARS[(a + Math.round((j + 1) * dist / steps)) % N]; f = k - j; }
      }
      const x = (c - (cols - 1) / 2) * w, y = ((rows - 1) / 2 - r) * h * 1.15, hw = w * 0.45, hh = h * 0.5, gap = 0.012;
      quad(i * 3, [x - hw, y + hh, 0, x + hw, y + hh, 0, x - hw, y + gap, 0, x + hw, y + gap, 0], halfUV(next, true).flat());
      quad(i * 3 + 1, [x - hw, y - gap, 0, x + hw, y - gap, 0, x - hw, y - hh, 0, x + hw, y - hh, 0], halfUV(f < 1 ? shown : next, false).flat());
      if (f < 1) {
        const a = f * Math.PI, ey = y + hh * Math.cos(a), ez = hh * Math.sin(a) + 0.01;
        if (a < Math.PI / 2) { const U = halfUV(shown, true); quad(i * 3 + 2, [x - hw, ey, ez, x + hw, ey, ez, x - hw, y, 0.01, x + hw, y, 0.01], U.flat()); }
        else { const U = halfUV(next, false); quad(i * 3 + 2, [x - hw, y, 0.01, x + hw, y, 0.01, x - hw, ey, ez, x + hw, ey, ez], U.flat()); }
      } else quad(i * 3 + 2, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]);
    }
    bg.attributes.position.needsUpdate = true; bg.attributes.uv.needsUpdate = true;
  };
  g.dispose = () => bg.dispose();
  return g;
}
// a small canvas card (gift tag, boarding pass)
function card(draw, W = 256, H = 128) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  draw(cv.getContext('2d'), W, H);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true });
}

// ---------------------------------------------------------------- shared props
function runwayLights(ctx, n = 40, hex = '#ffd890') {
  const m = inst(geo.sphere(0.09, 8), glow(ctx, hex), n * 2);
  m.lay = (t, on, x0 = 2.4, y = -2.5, z0 = -2, dz = 2.2) => {
    for (let i = 0; i < n; i++) for (const s of [0, 1]) {
      const k = clamp((on - i / n) * 6), tw = 0.7 + 0.3 * Math.sin(t * 3 + i);
      if (k <= 0) m.hide(i * 2 + s); else m.put(i * 2 + s, s ? x0 : -x0, y, z0 - i * dz, 0, 0, 0, k * tw * (1 + 0.6 * Math.exp(-((on * n - i) ** 2))));
    }
    m.done();
  };
  return m;
}
// the bow: two loops, a knot, two tails (in the ribbon foil)
function makeBow(ctx, id = RIB, s = 1) {
  const g = new THREE.Group();
  const loopG = keep('bowLoop', () => {
    const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; pts.push(V((1 - Math.cos(a)) * 1.6, Math.sin(a) * (1 - Math.cos(a)) * 0.55, Math.sin(a * 2) * 0.1)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.2, 6, true);
  });
  const tailG = keep('bowTail', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.5, -1, 0.1), V(0.3, -2, -0.1), V(0.9, -3.1, 0.1)]), 40, 0.2, 6, false));
  const L = ctx.looks.mesh(loopG, id), R = ctx.looks.mesh(loopG, id); R.rotation.y = Math.PI;
  const knot = ctx.looks.mesh(geo.sphere(0.45, 20), id); knot.scale.set(1, 1.1, 0.7);
  const t1 = ctx.looks.mesh(tailG, id), t2 = ctx.looks.mesh(tailG, id); t2.scale.x = -1;
  g.add(L, R, knot, t1, t2); g.scale.setScalar(s);
  g.loops = [L, R]; g.tails = [t1, t2];
  return g;
}
function plane(ctx, id = 'tech-illustration') {
  const g = new THREE.Group();
  const body = ctx.looks.mesh(geo.capsule(0.22, 2.2), id); body.rotation.z = Math.PI / 2; g.add(body);
  const wing = ctx.looks.mesh(geo.box(0.5, 0.06, 2.8), id); g.add(wing);
  const tail = ctx.looks.mesh(geo.box(0.35, 0.6, 0.06), id); tail.position.set(-1.2, 0.3, 0); g.add(tail);
  const stab = ctx.looks.mesh(geo.box(0.3, 0.05, 1), id); stab.position.set(-1.2, 0.05, 0); g.add(stab);
  return g;
}

// ---------------------------------------------------------------- 0. intro: 4 a.m., the airfield's lights come on to the flute; a spool waits
function night(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(120, 120), looks.basic('#07080d')); ground.rotation.x = -Math.PI / 2; ground.position.y = -2.6; g.add(ground);
  const strip = new THREE.Mesh(geo.plane(4.4, 100), looks.basic('#121520')); strip.rotation.x = -Math.PI / 2; strip.position.set(0, -2.59, -50); g.add(strip);
  const lights = runwayLights(ctx, 40); g.add(lights);
  const spool = new THREE.Group(); spool.position.set(0, -1.6, -3);
  const drum = looks.mesh(geo.cyl(0.9, 0.9, 1.4, 40), RIB); drum.rotation.z = Math.PI / 2; spool.add(drum);
  for (const x of [-0.75, 0.75]) { const fl = looks.mesh(geo.cyl(1.2, 1.2, 0.08, 40), 'tech-illustration'); fl.rotation.z = Math.PI / 2; fl.position.x = x; spool.add(fl); }
  g.add(spool);
  const mel = [...notesIn(ctx, 'mellotron', span.t0, span.t1), ...notesIn(ctx, 'piano', span.t0, span.t1)].map(n => n[0]).sort((a, b) => a - b);
  const beacon = new THREE.Mesh(geo.sphere(0.3, 12), glow(ctx, '#ff3040')); beacon.position.set(-9, 4, -30); g.add(beacon);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      lights.lay(t, passed(mel, t) / Math.max(1, mel.length));
      beacon.scale.setScalar(Math.max(0.001, Math.pow(0.5 + 0.5 * Math.sin(t * 3), 6) * 3));
      spool.rotation.x = 0;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.cam.want(V(lerp(3, 1, info.u), lerp(1.2, 0.2, info.u), 6), V(0, -1.4, -20), 45, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(2, 3, 2);
      ctx.bg = new THREE.Color('#05060c');
      ctx.fog = 0.02;
      void music;
    },
  };
}

// ---------------------------------------------------------------- verse 1: the ribbon walked down the runway, round the windsock, knotted, pulled till it hums
function runway(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(140, 140), looks.basic('#080910')); ground.rotation.x = -Math.PI / 2; ground.position.y = -3; g.add(ground);
  const strip = new THREE.Mesh(geo.plane(5, 110), looks.basic('#141826')); strip.rotation.x = -Math.PI / 2; strip.position.set(3, -2.99, -60); g.add(strip);
  const lights = runwayLights(ctx, 46); lights.position.x = 3; g.add(lights);
  const sock = new THREE.Group(); sock.position.set(-6, -3, -26); g.add(sock);
  const pole = looks.mesh(geo.cyl(0.06, 0.08, 4, 8), 'tech-illustration'); pole.position.y = 2; sock.add(pole);
  const cone = looks.mesh(geo.cone(0.4, 1.8, 16), 'paper-layers'); cone.rotation.z = -Math.PI / 2; cone.position.set(0.9, 3.8, 0); sock.add(cone);
  const pts = [V(3, -2.9, 6), V(3, -2.9, -10), V(3.2, -2.9, -22), V(-4, -2.9, -24), V(-6, 0.6, -25.6), V(-6.6, 0.8, -26.4), V(-5.4, 0.4, -26.4), V(-3, -2.9, -32), V(4, -2.8, -40), V(10, -2.8, -44), V(14, 0.5, -46)];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tg = new THREE.TubeGeometry(curve, 400, 0.16, 6, false);
  const rib = looks.mesh(tg, RIB); g.add(rib);
  const total = tg.index.count;
  const bow = makeBow(ctx, RIB, 0.9); bow.position.set(14, 1.6, -46); g.add(bow);
  const hum = word(ctx, 'lead', 'hummed', span.t0)?.t ?? span.t1 - 4;
  const dawnT = word(ctx, 'lead', 'dawn', span.t0)?.t ?? span.t1 - 2;
  const L = ctx.song.lines.filter(l => l.t >= span.t0 - 0.1 && l.t < span.t1).map(l => l.t);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const u = clamp((t - span.t0) / (hum - span.t0));
      rib.geometry.setDrawRange(0, Math.floor(total * u / 3) * 3);
      lights.lay(t, smooth(L[1] ?? span.t0, (L[1] ?? span.t0) + 4, t), 2.5, -2.95, 4, 2.4);
      cone.rotation.x = Math.sin(t * 1.3) * 0.2;
      const hm = smooth(hum, hum + 0.4, t);
      bow.visible = hm > 0.01; bow.scale.setScalar(Math.max(0.001, 0.9 * backOut(hm)));
      rib.scale.set(1, 1 + 0.4 * hm * Math.sin(t * 70), 1);
      const dawn = smooth(hum, dawnT + 3, t);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.cam.want(V(Math.sin(t * 0.05) * 0.6, 0.6, 12.5), V(0, -0.4, -6), 40, 1.5);
      ctx.light.set(6, 6, -12 + dawn * 6);
      ctx.bg = new THREE.Color('#06070e').lerp(new THREE.Color('#3a2030'), dawn * 0.7);
      ctx.fog = 0.018;
    },
    dispose() { tg.dispose(); },
  };
}

// ---------------------------------------------------------------- pre 1: wake up! the city's windows come on, and everything is tied up in red
function windows(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.z = -14;
  const C = 22, R = 9, n = C * R;
  const dark = inst(geo.box(1.0, 1.2, 0.1), looks.basic('#121420'), n), lit = inst(geo.box(1.0, 1.2, 0.1), looks.basic('#ffd690'), n);
  g.add(dark, lit);
  for (let i = 0; i < n; i++) { const c = i % C, r = Math.floor(i / C); dark.put(i, (c - (C - 1) / 2) * 1.5, (r - (R - 1) / 2) * 1.8, 0); }
  dark.done();
  const beats = []; for (let x = span.t0; x < span.t1; x += SPB) beats.push(x);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => hash(a * 3.7) - hash(b * 3.7));
  const onAt = new Array(n); order.forEach((i, k) => { onAt[i] = beats[Math.floor(k / n * beats.length * 0.85)] ?? span.t0; });
  const red = word(ctx, 'lead', 'red', span.t0)?.t ?? span.t1 - 3;
  const tied = word(ctx, 'lead', 'tied', span.t0)?.t ?? red - 1;
  const bands = [0, 1, 2].map(i => { const b = looks.mesh(geo.box(48, 0.8, 0.3), RIB); b.rotation.z = [-0.35, 0.3, 0][i]; b.position.set(0, [-2, 3, -5.5][i], 0.4); g.add(b); return b; });
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      for (let i = 0; i < n; i++) { const a = t - onAt[i]; if (a < 0) { lit.hide(i); continue; } const c = i % C, r = Math.floor(i / C); lit.put(i, (c - (C - 1) / 2) * 1.5, (r - (R - 1) / 2) * 1.8, 0.06, 0, 0, 0, 1, Math.min(1, a * 5), 1); }
      lit.done();
      bands.forEach((b, i) => { const p = easeOut(clamp((t - tied - i * 0.3) / 0.8)); b.scale.set(Math.max(0.001, p), 1, 1); b.visible = p > 0; });
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 4, 6 + beat.env('snare', t, 0.2) * 2);
      ctx.bg = new THREE.Color('#0a0b14');
    },
  };
}

// ---------------------------------------------------------------- chorus 1: the bow over the airport, seen from far; it pumps; planes sit still beneath it
function bigBow(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(160, 160), looks.floor('tech-illustration')); ground.rotation.x = -Math.PI / 2; ground.position.y = -6; g.add(ground);
  const bow = makeBow(ctx, RIB, 3.4); bow.position.set(0, 2.2, -26); g.add(bow);
  const bands = [-1, 1].map(s => { const b = looks.mesh(geo.box(1.1, 0.2, 90), RIB); b.position.set(s * 0.01, -5.85, -26); b.rotation.y = s > 0 ? Math.PI / 2 : 0; g.add(b); return b; });
  const planes = [];
  for (let i = 0; i < 6; i++) { const p = plane(ctx); p.scale.setScalar(1.6); p.position.set(-18 + i * 7.2, -5.5, -18 - (i % 2) * 8); p.rotation.y = 0.4 * (i % 2 ? 1 : -1); g.add(p); planes.push(p); }
  const spk = inst(geo.ico(0.12, 0), glow(ctx, '#ffe7c0'), 120); g.add(spk);
  const air = word(ctx, 'lead', 'airport', span.t0)?.t ?? span.t1 - 4;
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.22);
      bow.loops.forEach((l, i) => l.scale.set(1 + 0.08 * kick, 1 + 0.12 * kick, 1));
      bow.tails.forEach((tl, i) => tl.rotation.z = Math.sin(t * 1.4 + i) * 0.12);
      bow.rotation.y = Math.sin(t * 0.3) * 0.25;
      const sp = smooth(air, air + 0.4, t);
      for (let i = 0; i < 120; i++) {
        if (sp <= 0) { spk.hide(i); continue; }
        const a = t - air, h1 = hash(i * 1.3), h2 = hash(i * 2.7), h3 = hash(i * 4.1);
        spk.put(i, (h1 - 0.5) * 30 + Math.sin(t + i) * 0.3, 10 - ((a * (0.8 + h2) + h3 * 14) % 16), -22 - h2 * 8, 0, 0, 0, 0.6 + 0.8 * Math.abs(Math.sin(t * 6 + i)));
      }
      spk.done();
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(Math.sin(t * 0.4) * 10, 10, -12);
      ctx.bg = new THREE.Color('#2a1c2c');
      ctx.fog = 0.012;
      ctx.post.aberration = 0.1 * kick;
    },
  };
}

// ---------------------------------------------------------------- the board scenes (gate stretch, verse 2, solo stretch, outro stretch)
const ROWSTXT = ['DESTINATION   GATE  STATUS', 'HOME          9     ON TIME', 'THE COAST     4     ON TIME', 'NORTH         12    ON TIME', 'THE ISLANDS   2     ON TIME', 'UPSTATE       7     ON TIME'];
const withStatus = (s, rows = ROWSTXT) => rows.map((r, i) => i ? r.slice(0, 20) + s : r);
const BCOLS = 27;
function boardScene(ctx, span, sched, opts = {}) {
  const g = new THREE.Group();
  const B = board(ctx, opts.cols || BCOLS, 6, 0.5, 0.72); g.add(B);
  B.position.set(opts.x ?? 0, opts.y ?? -0.6, opts.z ?? -6); B.scale.setScalar(opts.s ?? 1);
  return { g, B };
}
function gate(ctx, span) {
  const sched = [{ t: span.t0 - 5, rows: ROWSTXT }, { t: (word(ctx, 'announcerF', 'delayed', span.t0 - 2)?.t ?? span.t0 + 1), rows: withStatus('DELAYED') },
    { t: (word(ctx, 'announcerM', 'gate', span.t0)?.t ?? span.t0 + 3.5), rows: withStatus('AT GATE') }];
  const { g, B } = boardScene(ctx, span, sched, { y: -0.9, z: -4, s: 1.05 });
  return {
    group: g,
    update(t, info) {
      B.update(t, sched);
      g.scale.setScalar(Math.max(0.001, fade(info))); B.visible = info.out <= 0.02;
      ctx.cam.want(V(0, 0.2, 11), V(0, -0.2, 0), 40, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3, 6);
      ctx.bg = new THREE.Color('#07070a');
    },
    dispose() { B.dispose(); },
  };
}
// verse 2: the stakes; the board flips all its cities, and every one says HERE; lilies; coffee in the air
function terminal(ctx, span) {
  const { looks } = ctx;
  const here = word(ctx, 'lead', 'board', span.t0)?.t ?? span.t0 + 10;
  const sched = [{ t: span.t0 - 5, rows: withStatus('DELAYED') }, { t: here + 0.3, rows: ROWSTXT.map((r, i) => i ? 'HERE          ' + r.slice(14, 20) + 'HERE' : r) }];
  const { g, B } = boardScene(ctx, span, sched, { y: 2.4, z: -9, s: 1.0 });
  const lil = word(ctx, 'lead', 'lilies', span.t0)?.t ?? span.t0 + 5;
  const lilies = new THREE.Group(); lilies.position.set(-7.5, -2.8, -5); g.add(lilies);
  for (let i = 0; i < 7; i++) {
    const st = new THREE.Mesh(geo.cyl(0.02, 0.02, 2, 5), looks.basic('#3a5a30')); const a = (i - 3) * 0.18; st.position.set(Math.sin(a) * 1, 1, 0); st.rotation.z = -a; lilies.add(st);
    const fl = looks.mesh(geo.cone(0.25, 0.55, 6), 'impressionist-light'); fl.position.set(Math.sin(a) * 2, 2.05, 0); fl.rotation.z = Math.PI - a; lilies.add(fl);
  }
  const coffee = word(ctx, 'lead', 'coffee', span.t0)?.t ?? span.t1 - 3;
  const steam = inst(geo.sphere(0.2, 8), looks.basic('#a8a4b8', { transparent: true, opacity: 0.18, depthWrite: false }), 60); g.add(steam);
  return {
    group: g,
    update(t, info) {
      B.update(t, sched);
      const lk = easeOut(clamp((t - lil + 0.3) / 0.8));
      lilies.scale.setScalar(Math.max(0.001, lk)); lilies.rotation.z = Math.sin(t * 0.8) * 0.03;
      const sk = smooth(coffee - 0.3, coffee + 1, t);
      for (let i = 0; i < 60; i++) {
        if (i >= sk * 60) { steam.hide(i); continue; }
        const ph = (t * 0.25 + hash(i)) % 1;
        steam.put(i, 7 + Math.sin(ph * 6 + i) * 0.5 * ph, -3 + ph * 7, -6, 0, 0, 0, 0.6 + ph * 2);
      }
      steam.done();
      g.scale.setScalar(Math.max(0.001, fade(info)));
      ctx.light.set(-4, 5, 4);
      ctx.bg = new THREE.Color('#0b0c12');
    },
    dispose() { B.dispose(); },
  };
}
// stretch 2: the trumpet solo plays the board: every note flips a row; flight 940 cancelled; lilies to the desk
function boardSolo(ctx, span) {
  const tp = notesIn(ctx, 'trumpet', span.t0, span.t1);
  const r = ctx.music.range('trumpet');
  const c940 = word(ctx, 'announcerM', 'cancelled', span.t0 - 1)?.t ?? span.t0 + 1;
  const lilyT = word(ctx, 'announcerF', 'lilies', span.t0)?.t ?? span.t0 + 4;
  const base = ['FLIGHT   TO          STATUS', '940      HOME        ON TIME', '212      THE COAST   DELAYED', '77       NORTH       DELAYED', '508      UPSTATE     DELAYED', '9        LILIES      WAITING'];
  const sched = [{ t: span.t0 - 5, rows: base }];
  const words = ['SOON', 'STAY', 'HERE', 'HOLD', 'WAIT', 'STILL', 'PLEASE'];
  tp.forEach((n, i) => {
    const row = 1 + Math.round(clamp((n[2] - r.lo) / Math.max(1, r.hi - r.lo)) * 4);
    const prev = sched[sched.length - 1].rows.slice();
    prev[row] = prev[row].slice(0, 20) + words[i % words.length];
    sched.push({ t: n[0], rows: prev });
  });
  const fix = (tt, row, s) => { for (const e of sched) if (e.t >= tt) { e.rows = e.rows.slice(); e.rows[row] = s; } const last = sched.filter(e => e.t < tt).pop(); sched.push({ t: tt, rows: (last ? last.rows : base).slice().map((x, i) => i === row ? s : x) }); sched.sort((a, b) => a.t - b.t); };
  fix(c940, 1, '940      HOME        CANCELLED');
  fix(lilyT, 5, '9        LILIES      TO DESK');
  const { g, B } = boardScene(ctx, span, sched, { y: -1.3, z: -4, s: 0.95, cols: 30 });
  return {
    group: g,
    update(t, info) {
      B.update(t, sched, 0.015);
      g.scale.setScalar(Math.max(0.001, fade(info))); B.visible = info.out <= 0.02;
      const tk = ctx.music.env('trumpet', t, 0.3);
      ctx.cam.want(V(Math.sin(t * 0.3) * 1.2, 0.3 + tk * 0.1, 10.5), V(0, -0.4, 0), 40, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3, 6);
      ctx.bg = new THREE.Color('#08080c');
    },
    dispose() { B.dispose(); },
  };
}
// stretch 4 (outro): now boarding all passengers who have already arrived; every row ARRIVED; then the board goes dark row by row
function arrivals(ctx, span) {
  const sched = [{ t: span.t0 - 5, rows: withStatus('DELAYED') }, { t: span.t0 + 1.2, rows: ROWSTXT.map((r, i) => i ? r.slice(0, 20) + 'ARRIVED' : r) },
    { t: span.t1 - 6, rows: ROWSTXT.map((r, i) => i ? r.slice(0, 20) + 'ARRIVED' : '') }];
  const { g, B } = boardScene(ctx, span, sched, { y: -0.6, z: -3 });
  const cover = new THREE.Mesh(geo.box(16, 6.5, 0.1), ctx.looks.basic('#000000', { transparent: true, opacity: 1 }));
  return {
    group: g,
    update(t, info) {
      B.update(t, sched);
      const end = smooth(span.t1 - 6, span.t1 - 0.5, t);
      g.scale.setScalar(Math.max(0.001, fade(info)));
      ctx.cam.want(V(0, 0.2, lerp(11, 13, info.u)), V(0, -0.4, 0), 40, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3, 6);
      ctx.bg = new THREE.Color('#07070a');
      ctx.post.dim = end * 0.95;
      void cover;
    },
    dispose() { B.dispose(); },
  };
}

// ---------------------------------------------------------------- Teo: the spool that never runs out; his questions rise as gift tags, unanswered
function spool(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(140, 140), looks.basic('#151018')); ground.rotation.x = -Math.PI / 2; ground.position.y = -3.4; g.add(ground);
  const yaw = new THREE.Group(); yaw.position.set(6.5, 0, -10); yaw.rotation.y = -1.05; g.add(yaw);
  const sp = new THREE.Group(); yaw.add(sp);
  const drum = looks.mesh(geo.cyl(2.6, 2.6, 3.2, 48), RIB); drum.rotation.x = Math.PI / 2; sp.add(drum);
  for (const z of [-1.7, 1.7]) { const f = looks.mesh(geo.cyl(3.4, 3.4, 0.16, 48), 'paper-layers'); f.rotation.x = Math.PI / 2; f.position.z = z; sp.add(f); }
  for (const z of [-1.8, 1.8]) {
    for (const r of [1.3, 2.3, 3.3]) { const ring = looks.mesh(geo.torus(r, 0.09, 64, 6), RIB); ring.position.z = z; sp.add(ring); }
    for (let i = 0; i < 6; i++) { const spoke = looks.mesh(geo.box(0.2, 3.3, 0.06), RIB); const a = i / 6 * Math.PI * 2; spoke.position.set(Math.cos(a) * 1.75, Math.sin(a) * 1.75, z); spoke.rotation.z = a - Math.PI / 2; sp.add(spoke); }
  }
  const hub = new THREE.Mesh(geo.cyl(0.5, 0.5, 3.6, 24), looks.basic('#050406')); hub.rotation.x = Math.PI / 2; sp.add(hub);   // what it's wound around: never lit
  const stripe = inst(geo.box(0.3, 0.02, 2.6), looks.basic('#5a0a14'), 24); sp.add(stripe);
  const runG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(4, -2.6, -10), V(0, -3.3, -12), V(-8, -3.3, -20), V(-20, -3.3, -40), V(-40, -3.3, -80)]), 120, 0.12, 4, false);
  const run = looks.mesh(runG, RIB); run.scale.set(1, 1, 1); g.add(run);
  const tagMat = card((x, W, H) => {
    x.fillStyle = '#f2ead8'; x.beginPath(); x.moveTo(30, 0); x.lineTo(W, 0); x.lineTo(W, H); x.lineTo(30, H); x.lineTo(0, H / 2); x.closePath(); x.fill();
    x.fillStyle = '#5a0a14'; x.beginPath(); x.arc(26, H / 2, 8, 0, 7); x.fill();
    x.fillStyle = '#2a3a6a'; x.font = 'italic 92px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', W * 0.6, H / 2 + 4);
  }, 256, 128);
  const qs = (ctx.song.voices.find(v => v.who === 'teo')?.lines || []).filter(l => l.t >= span.t0 - 0.2 && l.t < span.t1).map(l => l.t);
  const tags = qs.map(() => { const m = new THREE.Mesh(geo.plane(1.6, 0.8), tagMat); g.add(m); return m; });
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      sp.rotation.z = t * 0.6;
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; stripe.put(i, Math.cos(a) * 2.62, Math.sin(a) * 2.62, 0, 0, 0, a); }
      stripe.done();
      tags.forEach((m, i) => {
        const a = t - qs[i];
        m.visible = a > 0;
        const p = easeOut(clamp(a / 3));
        m.position.set(lerp(-3.5, -7 + i * 2.2, p), lerp(-1.5, 3.5 + i * 0.6, p) + Math.sin(t * 1.2 + i) * 0.15, -7 - i * 0.5);
        m.rotation.set(0, Math.sin(t * 0.9 + i) * 0.5, Math.sin(t * 1.3 + i) * 0.2);
        m.scale.setScalar(Math.max(0.001, p * 1.2));
      });
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(2, 6, 2);
      ctx.bg = new THREE.Color('#1c1420');
      ctx.fog = 0.016;
    },
    dispose() { runG.dispose(); tagMat.map.dispose(); tagMat.dispose(); },
  };
}

// ---------------------------------------------------------------- pre 2, THE SERMON: free to go: a corridor of gates swinging open one by one, light behind each
function gatesOpen(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 8, doors = [];
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const z = -6 - i * 4.5, x = s * 4.2;
    const hinge = new THREE.Group(); hinge.position.set(x, -3, z); g.add(hinge);
    const panel = looks.mesh(geo.box(0.12, 5, 2.6), 'paper-layers'); panel.position.set(0, 2.5, s * -1.3); hinge.add(panel);
    const light = new THREE.Mesh(geo.plane(2.5, 4.9), looks.basic('#fff0c8')); light.position.set(x + s * 0.1, -0.5, z - 1.3); light.rotation.y = -s * Math.PI / 2; g.add(light);
    doors.push({ hinge, light, i, s });
  }
  const beats = []; for (let x = span.t0; x < span.t1; x += SPB) beats.push(x);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      doors.forEach(d => {
        const at = beats[d.i * 2 + (d.s > 0 ? 1 : 0)] ?? span.t0, p = easeOut(clamp((t - at) / 0.9));
        d.hinge.rotation.y = d.s * -p * 1.6;
        d.light.scale.setScalar(Math.max(0.001, p));
      });
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 3, -10);
      ctx.bg = new THREE.Color('#14100c').lerp(new THREE.Color('#3a3020'), smooth(span.t0, span.t1, t) * 0.6);
      ctx.fog = 0.02;
      void beat;
    },
  };
}

// ---------------------------------------------------------------- chorus 2: every streetlight in a bow; the lamps breathe on the kick
function streetlights(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(60, 200), looks.basic('#0c0b12')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -3.5, -60); g.add(ground);
  const N = 12, lamps = inst(geo.sphere(0.35, 12), looks.basic('#ffe0a0'), N * 2), halos = inst(geo.sphere(1, 16), glow(ctx, '#3a2a10'), N * 2);
  const poles = inst(geo.cyl(0.08, 0.1, 7, 8), looks.mat('tech-illustration'), N * 2);
  const bowsI = []; g.add(lamps, halos, poles);
  for (let i = 0; i < N * 2; i++) { const b = makeBow(ctx, RIB, 0.32); g.add(b); bowsI.push(b); }
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const tome = word(ctx, 'teo', 'me', span.t0)?.t ?? Infinity;
  return {
    group: g,
    update(t, info) {
      const k = fade(info), nk = passed(kicks, t), kick = beat.env('kick', t, 0.25);
      for (let i = 0; i < N; i++) for (const s of [0, 1]) {
        const j = i * 2 + s, x = s ? 5 : -5, z = -4 - i * 6;
        poles.put(j, x, 0, z); lamps.put(j, x - (s ? 0.6 : -0.6), 3.4, z);
        const on = (nk + i) % 4 === 0 ? kick : 0;
        halos.put(j, x - (s ? 0.6 : -0.6), 3.4, z, 0, 0, 0, 1 + 1.5 * on);
        bowsI[j].position.set(x, 1.2, z + 0.1); bowsI[j].rotation.z = Math.sin(t * 2 + j) * 0.08;
      }
      poles.done(); lamps.done(); halos.done();
      const tm = Math.exp(-Math.max(0, t - tome) * 1.2) * (t > tome ? 1 : 0);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 5, 2 + 3 * tm);
      ctx.bg = new THREE.Color('#0e0a1a').lerp(new THREE.Color('#2a1630'), tm);
      ctx.fog = 0.022;
      ctx.post.aberration = 0.1 * kick;
    },
  };
}

// ---------------------------------------------------------------- bridge 1: the dragon on the bow: the ribbon dips under a weight nobody sees, and its shadow falls
function wire(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(140, 80), looks.basic('#3a2e3e')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -6, -20); g.add(ground);
  const N = 120, seg = inst(geo.box(0.5, 0.14, 0.14), looks.mat(RIB), N); g.add(seg);
  const shadow = new THREE.Mesh(geo.sphere(1, 24), looks.basic('#0a060c')); shadow.scale.set(2.6, 0.02, 0.9);
  const wireShadow = inst(geo.box(0.5, 0.02, 0.12), looks.basic('#1a1220'), 120); g.add(wireShadow); g.add(shadow);
  const wing = word(ctx, 'lead', 'wingspan', span.t0)?.t ?? span.t0 + 5;
  const one = word(ctx, 'lead', 'one', span.t0)?.t ?? span.t0 + 3;
  const scales = inst(geo.ico(0.16, 0), glow(ctx, '#d8e4ff'), 22); g.add(scales);
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const land = smooth(one - 0.5, one + 0.6, t), sx = 3.5 + Math.sin(t * 0.3) * 0.4;
      const dip = 3.6 * land, sway = Math.sin(t * 1.1) * 0.2 * land;
      const P = x => 4.6 - 0.008 * x * x - dip * Math.exp(-((x - sx) ** 2) / 10) - dip * 0.35 * Math.exp(-Math.abs(x - sx) / 1.2) + sway * Math.exp(-((x - sx) ** 2) / 30);
      for (let i = 0; i < N; i++) {
        const x = -30 + 60 * i / (N - 1), y = P(x), y2 = P(x + 0.5);
        seg.put(i, x, y, -12, 0, 0, Math.atan2(y2 - y, 0.5), 1.1, 1, 1);
        wireShadow.put(i, x + 1 + (y + 6) * 0.12, -5.97, -10 + (y + 6) * 0.25, 0, Math.atan2(y2 - y, 0.5) * 0.3, 0, 1.1, 1, 1);
      }
      seg.done(); wireShadow.done();
      shadow.position.set(sx + 1.6, -5.96, -8.6); shadow.scale.set(Math.max(0.001, 3.8 * land * (1 + 0.5 * smooth(wing, wing + 1, t))), 0.02, Math.max(0.001, 1.5 * land));
      // glints along an unseen curve just above the dip: scales catching the dawn, nothing more
      for (let i = 0; i < 22; i++) { const a = i / 21, x = sx - 1.8 + a * 3.6; scales.put(i, x, P(sx) + 0.5 + Math.sin(a * Math.PI) * 1.4, -12.3 + Math.sin(a * 6) * 0.2, 0, 0, 0, land * (0.55 + 0.9 * Math.pow(Math.max(0, Math.sin(t * 2.2 - i * 0.7)), 6))); }
      scales.done();
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(sx, 8, -6);
      ctx.bg = new THREE.Color('#2a2030').lerp(new THREE.Color('#161222'), land);
      ctx.fog = 0.012;
    },
  };
}

// ---------------------------------------------------------------- bridge 2 (small lines): the boarding pass, unfolded alone in a little light
function pass(ctx, span) {
  const g = new THREE.Group(); g.position.set(4.2, 2.7, -6);
  const mk = (left) => card((x, W, H) => {
    x.fillStyle = '#efe6d2'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#b8ab92'; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(left ? W - 2 : 2, 0); x.lineTo(left ? W - 2 : 2, H); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#5a0a14'; x.fillRect(0, 0, W, 30);
    x.fillStyle = '#f2e6d0'; x.font = 'bold 18px "Courier New", monospace'; x.fillText(left ? 'BOARDING PASS' : 'GATE 9   SEAT 1A', 12, 21);
    x.fillStyle = '#2a2a30'; x.font = 'bold 26px "Courier New", monospace';
    if (left) { x.fillText('JYRAGON', 14, 76); x.font = '16px "Courier New", monospace'; x.fillText('FLIGHT 940', 14, 104); x.fillText('NOT BOARDED', 14, 126); }
    else { x.font = '16px "Courier New", monospace'; x.fillText('DEPARTED', 14, 70); x.fillText('ONE WAY', 14, 96); }
  }, 256, 144);
  const mL = mk(true), mR = mk(false);
  const left = new THREE.Group(), right = new THREE.Group(); g.add(left, right);
  const pL = new THREE.Mesh(geo.plane(1.8, 1.0), mL); pL.position.x = -0.9; left.add(pL);
  const pR = new THREE.Mesh(geo.plane(1.8, 1.0), mR); pR.position.x = 0.9; right.add(pR);
  const unf = lineT(ctx, 'lead', 'I unfold', span.t0)?.t ?? span.t0 + 5;
  return {
    group: g,
    update(t, info) {
      const k = fade(info), o = easeInOut(smooth(unf, unf + 1.4, t));
      left.rotation.y = (1 - o) * 2.9;
      g.rotation.set(-0.15, -0.25 + Math.sin(t * 0.3) * 0.04, 0.05);
      g.scale.setScalar(Math.max(0.001, k * 0.9));
      ctx.light.set(2, 3, 4);
      ctx.bg = new THREE.Color('#0a090c');
    },
    dispose() { for (const m of [mL, mR]) { m.map.dispose(); m.dispose(); } },
  };
}

// ---------------------------------------------------------------- THE TURN: the orchestral rise; every instrument a ribbon climbing at its own pace;
// then silence; then one enormous chord (the whole bow, white); then the cut: a single string, plucked, that parts
function rise(ctx, span) {
  const { looks, music, beat } = ctx;
  const g = new THREE.Group();
  const R0 = TB(264), SIL = TB(328), CHORD = TB(332), CUT = TB(340), AFTER = TB(344);
  const names = ['cello', 'morphbass', 'piano', 'guitar', 'horn', 'mellotron', 'violin', 'sweetstrings', 'trumpet', 'glock', 'sparkle'].filter(n => music.has(n));
  const lanes = names.map((n, i) => {
    const ns = notesIn(ctx, n, R0 - 2, SIL);
    let lo = 127, hi = 0; for (const r of ns) { lo = Math.min(lo, r[2]); hi = Math.max(hi, r[2]); }
    const col = looks.mesh(geo.box(0.55, 1, 0.2), RIB);
    const head = new THREE.Mesh(geo.sphere(0.4, 12), glow(ctx, ['#ffd27a', '#ff8a6a', '#ffe7c0', '#ffb04a', '#ff6a8a', '#c0d8ff'][i % 6]));
    g.add(col, head);
    return { n, ns, lo, hi: Math.max(hi, lo + 1), col, head, x: (i - (names.length - 1) / 2) * 1.9 };
  });
  const bow = makeBow(ctx, RIB, 5); bow.position.set(0, 1, -16); g.add(bow);
  const str = inst(geo.box(0.42, 0.05, 0.05), looks.basic('#ff3a3a'), 80); g.add(str);
  const pluckG = new THREE.Mesh(geo.sphere(1, 16), glow(ctx, '#4a0a10')); g.add(pluckG);
  return {
    group: g,
    update(t, info) {
      const u = clamp((t - R0) / (SIL - R0)), sil = t >= SIL && t < CHORD, chord = t >= CHORD && t < CUT, cut = t >= CUT;
      const out = 1 - clamp(info.out * 2.5);
      // the rise
      for (const L of lanes) {
        const on = t < SIL;
        L.col.visible = L.head.visible = on;
        if (!on) continue;
        const last = music.last(L.n, t);
        const h = last && last.t >= R0 - 2 ? (last.midi - L.lo) / (L.hi - L.lo) : 0;
        const top = -4 + 11 * h;
        L.col.scale.set(1, Math.max(0.01, top + 6), 1); L.col.position.set(L.x, (top - 6) / 2 + 0.0 - 1, -12 + Math.sin(L.x) * 0.5);
        L.head.position.set(L.x, top - 1, -11.8);
        L.head.scale.setScalar(0.5 + 1.4 * music.env(L.n, t, 0.25));
      }
      // the chord: the whole bow, enormous and white; then only the string remains
      bow.visible = chord;
      if (chord) { const c = (t - CHORD); bow.scale.setScalar(5 + 1.5 * easeOut(clamp(c / 0.4))); bow.rotation.z = Math.sin(c) * 0.02; }
      const showStr = t >= CHORD + 2.5 && t < AFTER + 1;
      for (let i = 0; i < 80; i++) {
        if (!showStr) { str.hide(i); continue; }
        const x = -16 + 32 * i / 79, a = Math.max(0, t - CUT), s = (x + 16) / 32;
        let y = 0.4 * Math.sin(Math.PI * s) * Math.exp(-a * 1.5) * Math.sin(a * 55) * (cut ? 1 : 0);
        let xx = x, rz = 0;
        if (a > 1.2) { const f = easeIn(clamp((a - 1.2) / 1.6)), side = x < 0 ? -1 : 1, d = Math.abs(x) / 16; y -= f * 9 * (1 - d * 0.7); xx += side * f * 2 * (1 - d); rz = side * f * 1.2 * (1 - d); }
        str.put(i, xx, y + 0.4, -3, 0, 0, rz);
      }
      str.done();
      pluckG.visible = cut && t < CUT + 1.5; pluckG.position.set(0, 0.4, -3.1); pluckG.scale.setScalar(Math.max(0.001, 6 * Math.exp(-(t - CUT) * 2)));
      g.scale.setScalar(Math.max(0.001, easeOut(info.in) * out));
      // the lens: dread climbing, a dead stop, a blow
      ctx.light.set(0, -4 + 12 * u, 4);
      ctx.bg = sil ? new THREE.Color('#000000') : chord ? new THREE.Color('#2a0a0e') : cut ? new THREE.Color('#050406') : new THREE.Color('#0c0810').lerp(new THREE.Color('#3a0c14'), u);
      ctx.post.aberration = t < SIL ? 0.6 * u * u : 0;
      ctx.post.zoom = t < SIL ? 0.5 * u * u : 0;
      ctx.post.wow = t < SIL ? 0.3 * u : 0;
      ctx.post.vignette = 0.25 + (t < SIL ? 0.4 * u : 0);
      if (sil) { ctx.post.dim = 0.92; ctx.lyricStyle.castHidden = true; }
      ctx.post.flash = chord ? Math.exp(-(t - CHORD) * 2.2) : 0;
      if (t < SIL) { const sh = 0.18 * u * u; ctx.cam.want(V(Math.sin(t * 37) * sh, 0.4 + Math.cos(t * 41) * sh, 12 - 3 * u), V(0, 0.5 + u, 0), 40 + 10 * u, 4); }
      void beat;
    },
  };
}

// ---------------------------------------------------------------- after the cut, noon: the ribbon lies in two pieces on the runway; the shears; the lilies at gate nine
function noon(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.plane(140, 140), looks.floor('impressionist-light')); ground.rotation.x = -Math.PI / 2; ground.position.y = -3.2; g.add(ground);
  const mk = (pts) => { const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.16, 5, false); const m = looks.mesh(tg, RIB); g.add(m); return tg; };
  const a = mk([V(-30, -3.1, -30), V(-12, -3.1, -18), V(-4, -3.1, -12), V(-1.2, -3.0, -10), V(-0.8, -2.6, -9.6)]);
  const b = mk([V(0.8, -2.8, -9.8), V(1.6, -3.1, -10.5), V(6, -3.1, -14), V(14, -3.1, -24), V(30, -3.1, -38)]);
  const shears = new THREE.Group(); shears.position.set(0, -1.2, -9); g.add(shears);
  const blades = [1, -1].map(s => { const bl = new THREE.Group(); const m = looks.mesh(geo.box(2.4, 0.12, 0.06), 'tech-illustration'); m.position.x = 1.2; bl.add(m); const r = looks.mesh(geo.torus(0.35, 0.07, 20, 6), 'tech-illustration'); r.position.x = -0.4; bl.add(r); shears.add(bl); return bl; });
  const snip = word(ctx, 'lead', 'shears', span.t0)?.t ?? span.t0 + 4;
  return {
    group: g,
    update(t, info) {
      const k = fade(info);
      const o = Math.sin(clamp((t - snip + 0.6) / 1.2) * Math.PI);
      blades[0].rotation.z = 0.05 + 0.4 * o; blades[1].rotation.z = -0.05 - 0.4 * o;
      shears.rotation.y = 0.5; shears.position.y = -1.2 + Math.sin(t) * 0.05;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(1, 14, 2);
      ctx.bg = new THREE.Color('#5a6a7a');
      ctx.fog = 0.008;
    },
    dispose() { a.dispose(); b.dispose(); },
  };
}
// Teo: "my flight went on without me": one plane climbs away, small, and is gone
function leaving(ctx, span) {
  const g = new THREE.Group();
  const p = plane(ctx); p.scale.setScalar(0.9); g.add(p);
  const trail = inst(geo.sphere(0.08, 6), ctx.looks.basic('#e8eef8', { transparent: true, opacity: 0.5, depthWrite: false }), 60); g.add(trail);
  const pos = s => V(lerp(-2, 22, s), lerp(-1.5, 9, s * s), lerp(-10, -40, s));
  return {
    group: g,
    update(t, info) {
      const s = clamp((t - span.t0) / (span.t1 - span.t0 + 2));
      p.position.copy(pos(s)); p.rotation.set(0, -0.4, 0.25);
      for (let i = 0; i < 60; i++) { const q = s - i * 0.006; if (q < 0) { trail.hide(i); continue; } const pp = pos(q); trail.put(i, pp.x, pp.y, pp.z, 0, 0, 0, 1 - i / 60); }
      trail.done();
      g.scale.setScalar(Math.max(0.001, fade(info)));
      ctx.light.set(4, 10, 4);
      ctx.bg = new THREE.Color('#4a5a6e');
      ctx.fog = 0.01;
    },
  };
}
// the almost-seeing line: everything holds its breath; one strand of red hangs and turns slowly in the dark
function strand(ctx, span) {
  const g = new THREE.Group();
  const s = ctx.looks.mesh(geo.box(0.18, 12, 0.02), RIB); s.position.set(-5.5, 1, -8); g.add(s);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), a = ctx.almost;
      s.rotation.y = t * 0.4; s.rotation.z = Math.sin(t * 0.5) * 0.05;
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(-2, 4, 6);
      ctx.bg = new THREE.Color('#0a080c').multiplyScalar(1 - 0.5 * a);
      ctx.post.vignette = 0.25 + 0.4 * a;
    },
  };
}
// "Look at it falling, red as a curtain call": the ribbon comes down as a stage curtain, folds and glitter
function curtain(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.z = -10;
  const N = 18, folds = [];
  for (let i = 0; i < N; i++) { const f = looks.mesh(geo.cyl(0.75, 0.75, 16, 16, true), RIB); f.position.x = (i - (N - 1) / 2) * 1.35; g.add(f); folds.push(f); }
  const gl = inst(geo.ico(0.06, 0), glow(ctx, '#ffe2b0'), 160); g.add(gl);
  return {
    group: g,
    update(t, info) {
      const k = fade(info), p = easeOut(clamp((t - span.t0) / 4));
      folds.forEach((f, i) => { f.position.y = lerp(18, 2, p) + Math.sin(i * 1.7) * 0.4; f.rotation.y = t * 0.2 + i; f.scale.x = 1 + 0.15 * Math.sin(t * 1.5 + i); });
      for (let i = 0; i < 160; i++) { const h1 = hash(i * 1.3), h2 = hash(i * 2.9); gl.put(i, (h1 - 0.5) * 26, 10 - ((t * (0.6 + h2) + h1 * 20) % 20), 2 + h2 * 2, 0, 0, 0, 0.7 + 0.7 * Math.abs(Math.sin(t * 5 + i))); }
      gl.done();
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(0, 6, 8);
      ctx.bg = new THREE.Color('#12060a');
      void beat;
    },
  };
}

// ---------------------------------------------------------------- final chorus: the whole city as a wrapped present; departures resume through the bow
function cityBox(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -6, -30);
  const C = 14, n = C * C;
  const bld = inst(geo.box(1, 1, 1), looks.mat('led-matrix'), n); g.add(bld);
  for (let i = 0; i < n; i++) { const x = i % C, z = Math.floor(i / C), h = 1 + hash(i * 1.7) * 5 * (1 - Math.hypot(x - 6.5, z - 6.5) / 12); bld.put(i, (x - 6.5) * 1.6, h / 2, (z - 6.5) * 1.6, 0, 0, 0, 1.2, h, 1.2); }
  bld.done();
  const bands = [0, 1].map(i => { const b = looks.mesh(geo.box(23, 7.2, 1.4), RIB); b.position.y = 3.4; b.rotation.y = i * Math.PI / 2; b.scale.z = 1; g.add(b); return b; });
  const bow = makeBow(ctx, RIB, 2.6); bow.position.set(0, 9.4, 0); g.add(bow);
  const planes = [0, 1, 2, 3].map(i => { const p = plane(ctx); p.scale.setScalar(0.8); g.add(p); return p; });
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const air = word(ctx, 'lead', 'airport', span.t0)?.t ?? span.t1 - 6;
  return {
    group: g,
    update(t, info) {
      const k = fade(info), kick = beat.env('kick', t, 0.22);
      g.rotation.y = t * 0.08;
      bow.loops.forEach(l => l.scale.set(1 + 0.1 * kick, 1 + 0.12 * kick, 1));
      planes.forEach((p, i) => {
        const t0 = span.t0 + 6 + i * 5, s = clamp((t - t0) / 8);
        p.visible = s > 0 && s < 1;
        p.position.set(lerp(-14, 18, s), 2 + s * s * 14, -6 + i * 4); p.rotation.set(0, 0, 0.2);
      });
      const fin = smooth(air, air + 0.5, t);
      g.scale.setScalar(Math.max(0.001, k));
      ctx.light.set(Math.sin(t * 0.3) * 12, 14, 6);
      ctx.bg = new THREE.Color('#0a0a1a').lerp(new THREE.Color('#2a1030'), fin * 0.6);
      ctx.post.aberration = 0.1 * kick + 0.25 * fin * Math.exp(-Math.max(0, t - air));
      void kicks;
    },
  };
}

// ---------------------------------------------------------------- the shader score
const SECTIONS = [[0, 'intro'], [16, 'verse'], [48, 'pre'], [64, 'chorus'], [96, 'gate'], [104, 'verse'], [136, 'teo'], [168, 'sermon'],
  [184, 'chorus'], [216, 'solo'], [232, 'bridge'], [248, 'small'], [264, 'rise'], [328, 'silence'], [332, 'chord'], [340, 'cut'],
  [344, 'after'], [368, 'almost'], [380, 'curtain'], [392, 'chorus'], [424, 'tag'], [432, 'outro']];
const sectionAt = b => { let s = SECTIONS[0][1]; for (const [b0, n] of SECTIONS) if (b >= b0) s = n; return s; };
// the hour of the day the song is at (dawn-ceramic: 0 dawn, .25 noon, .5 dusk, .75 night)
const HOURS = [[0, 0.82], [40, 0.98], [64, 0.05], [168, 0.12], [232, 0.18], [344, 0.25], [392, 0.6], [440, 0.78]];
const hourAt = b => { for (let i = 1; i < HOURS.length; i++) if (b < HOURS[i][0]) { const [b0, h0] = HOURS[i - 1], [b1, h1] = HOURS[i]; let d = h1 - h0; if (d < -0.5) d += 1; return (h0 + d * (b - b0) / (b1 - b0) + 1) % 1; } return HOURS[HOURS.length - 1][1]; };

function shade(t, ctx) {
  const L = ctx.looks, B = ctx.beat, M = ctx.music, b = B.beat(t), sec = sectionAt(b);
  const kick = B.env('kick', t, 0.16), snare = B.env('snare', t, 0.12);
  const foil = L.P('holo-foil'), rib = L.P(RIB), pap = L.P('paper-layers'), led = L.P('led-matrix'), tech = L.P('tech-illustration'), imp = L.P('impressionist-light'), chalk = L.P('pastel-chalk'), dawn = L.P('dawn-ceramic');
  // the ribbon: always red foil; it shines more in the choruses
  rib.color('uBase', '#d0182a', 1).set('uRainbow', 0.35).set('uSpread', 0.5).set('uGlint', 0.8);
  dawn.set('uDayLen', 300).set('uHour', ((hourAt(b) - t / 300) % 1 + 1) % 1);
  const ann = Math.max(ctx.voices.announcerF || 0, ctx.voices.announcerM || 0);
  const teo = ctx.voices.teo || 0;
  if (sec === 'chorus' || sec === 'tag') {
    // the gift: red foil, glinting on the kick, coarse rainbow; paper pumping
    foil.color('uBase', '#e04050', 0.55).set('uRainbow', 1.4).set('uGlint', 1.2 + 1.3 * kick).set('uScale', 9);
    rib.set('uGlint', 1.6 + 1.4 * kick).set('uRainbow', 0.7);
    pap.set('uLayers', 14 + 6 * kick).set('uShadow', 1.4);
    led.set('uBright', 1.3 + 0.3 * kick).set('uPitch', 7);
    imp.set('uDabs', 16).set('uHaze', 0.05);
    tech.set('uLine', 2.2).set('uHatch', 0.2);
  } else if (sec === 'verse' || sec === 'pre' || sec === 'intro') {
    // telling: silver foil, fine and still; paper thin; the haze of 4 a.m.
    foil.set('uRainbow', 0.4).set('uGlint', 0.5).set('uScale', 26);
    pap.set('uLayers', 6).set('uWobble', 0.2);
    led.set('uPitch', 11).set('uBright', 0.9);
    imp.set('uHaze', 0.6).set('uDabs', 7);
    tech.set('uLine', 1.2).set('uHatch', 0.8);
    if (sec === 'pre') pap.set('uLayers', 6 + 10 * smooth(TB(48), TB(64), t));
  } else if (sec === 'teo' || sec === 'sermon') {
    // Teo writes: chalk pressure follows his voice; the paper wobbles with his questions
    chalk.set('uPressure', 0.6 + 0.9 * teo).set('uTooth', 2 - teo);
    pap.set('uWobble', 0.4 + 0.6 * teo).set('uLayers', 10);
    foil.set('uRainbow', sec === 'sermon' ? 1.2 : 0.6).set('uGlint', sec === 'sermon' ? 1.5 : 0.7);
    imp.set('uHaze', 0.2).set('uDabs', 12);
  } else if (sec === 'gate' || sec === 'solo') {
    led.set('uBright', 1.5).set('uHalo', 1.4).set('uPitch', 6 + 4 * M.env('trumpet', t, 0.3));
    foil.set('uGlint', 0.3).set('uRainbow', 0.2);
  } else if (sec === 'bridge' || sec === 'small') {
    foil.set('uRainbow', 0.3).set('uGlint', 0.3 + 0.6 * Math.pow(Math.max(0, Math.sin(t * 2)), 8));
    imp.set('uHaze', 0.8); pap.set('uLayers', 4);
  } else if (sec === 'rise') {
    // THE TURN: every material climbs with the orchestra, nowhere else at once: finer, brighter, more rainbow, until it hurts
    const u = clamp((t - TB(264)) / (TB(328) - TB(264)));
    foil.set('uScale', lerp(8, 40, u)).set('uSpread', lerp(0.4, 3, u)).set('uRainbow', lerp(0.5, 2, u)).set('uGlint', lerp(0.5, 2.5, u));
    rib.set('uSpread', lerp(0.4, 2.5, u)).set('uGlint', lerp(0.6, 2.5, u));
    pap.set('uLayers', lerp(4, 24, u)).set('uWobble', u);
    led.set('uPitch', lerp(14, 4, u)).set('uLevels', lerp(3, 10, u));
    imp.set('uDabs', lerp(6, 34, u)).set('uLength', lerp(1, 5, u));
    tech.set('uLine', lerp(0.8, 4, u)).set('uCrease', 2 * u);
    chalk.set('uStrokeScale', lerp(8, 50, u));
  } else if (sec === 'silence') {
    foil.set('uRainbow', 0).set('uGlint', 0); rib.set('uGlint', 0).set('uRainbow', 0); led.set('uBright', 0.4).set('uOff', 0);
  } else if (sec === 'chord') {
    const c = Math.exp(-(t - TB(332)) * 0.8);
    foil.set('uRainbow', 2).set('uGlint', 2.5 * c).set('uSpread', 3); rib.set('uGlint', 2.5 * c).set('uRainbow', 1.5 * c).set('uBump', 0.15);
  } else if (sec === 'after' || sec === 'almost' || sec === 'curtain' || sec === 'cut') {
    // after the cut: plain noon; matte, everything says only what it is
    foil.set('uRainbow', 0.2).set('uGlint', 0.2).set('uScale', 20);
    imp.set('uHaze', 0.05).set('uDabs', 10);
    pap.set('uLayers', 3).set('uShadow', 0.5);
    if (sec === 'curtain') rib.set('uGlint', 1.2 + snare).set('uRainbow', 0.5);
  } else {
    foil.set('uGlint', 0.6); led.set('uBright', 1.2 - 0.6 * smooth(TB(440), TB(456), t));
  }
  // announcements: the PA hush: every LED word brightens and the foil calms while they speak
  if (ann > 0.1) { led.mul('uBright', 1 + 0.4 * ann).set('uHalo', 1.2); foil.mul('uGlint', 1 - 0.5 * ann); }
}

export default {
  shaders: {
    signature: 'holo-foil',
    set: ['holo-foil', 'paper-layers', 'led-matrix', 'tech-illustration', 'impressionist-light', 'pastel-chalk', 'dawn-ceramic'],
    extra: [RIB, 'floor:tech-illustration', 'floor:impressionist-light'],
  },
  moments: {
    turn: { from: { beat: 264 }, to: { beat: 344 } },
    small: ['I kept the boarding pass', 'I unfold it when I wake'],
    almost: ['I only wanted to give you'],
    hero: ['free'], dragon: ['dragon', 'dragons', 'wingspan'],
  },
  stretches: ['night', 'gate', 'boardSolo', null, 'arrivals'],
  score: [
    { scene: 'runway', from: { beat: 16 }, to: { beat: 48 } },
    { scene: 'windows', from: { beat: 48 }, to: { beat: 64 } },
    { scene: 'bigBow', from: { beat: 64 }, to: { beat: 95 } },
    { scene: 'terminal', from: { beat: 104 }, to: { beat: 136 } },
    { scene: 'spool', from: { beat: 136 }, to: { beat: 168 } },
    { scene: 'gatesOpen', from: { beat: 168 }, to: { beat: 184 } },
    { scene: 'streetlights', from: { beat: 184 }, to: { beat: 215 } },
    { scene: 'wire', from: { beat: 232 }, to: { beat: 248 } },
    { scene: 'pass', from: { beat: 248 }, to: { beat: 264 } },
    { scene: 'noon', from: { beat: 344 }, to: { beat: 360 } },
    { scene: 'leaving', from: { beat: 360 }, to: { beat: 368 } },
    { scene: 'strand', from: { beat: 368 }, to: { beat: 380 } },
    { scene: 'curtain', from: { beat: 380 }, to: { beat: 392 } },
    { scene: 'cityBox', from: { beat: 392 }, to: { beat: 432 } },
  ],
  turn: 'rise',
  shade,
  scenes: { night, runway, windows, bigBow, gate, terminal, spool, gatesOpen, streetlights, boardSolo, wire, pass, rise, noon, leaving, strand, curtain, cityBox, arrivals },
  motif: ctx => makeBow(ctx, RIB, 0.45),
};

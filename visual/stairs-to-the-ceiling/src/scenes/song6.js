// 6. Apprentice (feat. Bree): the quietest song. A wizard in a tower who knows everything and will not tell; one small
// light (her phone, her lullaby, her) against the tower. He takes her lullaby; a parable sweeps it away; on tape her
// voice sinks into his. Restraint: a few things on screen, the scale of the tower against one light.
//
// Section map (beats, 92 bpm, a bar = 2.61 s):
//   intro 0-16 · v1 16-48 (the van) · c1 48-88 · v2 88-120 (the arena) · parable 120-152 · c2 152-192
//   Bree 192-220 · TURN 220-272 (the tape loop) · bridge 272-296 · c3 296-336 (in D) · outro 336-370
// Stretches: 0 intro (the tower and the phone) · 1 inside the Turn (null: the loop owns it) · 2 outro (the stars go out)
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, elastic, hash } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);

const SEC = [
  ['intro', 0, 16, 'intro'], ['v1', 16, 48, 'verse'], ['c1', 48, 88, 'chorus'], ['v2', 88, 120, 'arena'],
  ['par', 120, 152, 'parable'], ['c2', 152, 192, 'chorus'], ['bree', 192, 220, 'bree'], ['turn', 220, 272, 'turn'],
  ['bridge', 272, 296, 'bridge'], ['c3', 296, 336, 'final'], ['outro', 336, 380, 'outro'],
].map(([name, b0, b1, kind]) => ({ name, b0, b1, kind }));
const secAt = bt => SEC.find(s => bt >= s.b0 && bt < s.b1) || SEC[SEC.length - 1];

// ---------------------------------------------------------------- helpers
const GC = new Map();
const keep = (key, make) => { if (!GC.has(key)) { const g = make(); g.userData.keep = true; GC.set(key, g); } return GC.get(key); };
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };
const notesIn = (ctx, name, t0, t1) => ctx.music.notes(name).filter(r => r[0] >= t0 - 0.01 && r[0] < t1).map(r => ({ t: r[0], dur: r[1], midi: r[2], vel: r[3] }));
const leadLines = (ctx, t0, t1) => ctx.song.lines.filter(l => l.t >= t0 - 0.05 && l.t < t1);
const voice = (ctx, who) => ctx.song.voices.find(v => v.who === who) || { words: [], lines: [] };
const voiceLines = (ctx, who, t0, t1) => voice(ctx, who).lines.filter(l => l.t >= t0 - 0.05 && l.t < t1);
const wordAt = (ctx, text, t0, t1, who = 'lead') => (who === 'lead' ? ctx.song.words : voice(ctx, who).words).find(w => w.t >= t0 && w.t < t1 && w.text.toLowerCase().replace(/[^a-z]/g, '') === text);
const glow = (ctx, hex, o = 1) => ctx.looks.basic(hex, o < 1 ? { transparent: true, opacity: o, depthWrite: false } : {});
const fio = info => easeOut(info.in) * (1 - easeIn(info.out));
const lineK = (l, t, a = 0.2) => l ? smooth(l.t - 0.1, l.t + a, t) : 0;
const circleGeo = () => keep('s6circle', () => new THREE.CircleGeometry(1, 32));

// the two typefaces of the Turn (her round bubbles, his block letters), loaded quietly in the background
const FONTS = {};
for (const id of ['comfortaa', 'archivo-black']) fetch(`fonts/${id}.typeface.json`).then(r => r.json()).then(j => { FONTS[id] = new FontLoader().parse(j); }).catch(() => {});
function glyph(font, ch) {
  return keep('s6g' + font + ch, () => {
    const f = FONTS[font], d = f.data.glyphs[ch] || f.data.glyphs['?'];
    const adv = d.ha / f.data.resolution;
    const g = ch.trim() ? new TextGeometry(ch, { font: f, size: 1, depth: 0.3, curveSegments: 4, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.015, bevelSegments: 1 }) : new THREE.BufferGeometry();
    if (ch.trim()) { g.translate(-adv / 2, -0.36, -0.15); g.computeVertexNormals(); }
    g.userData.adv = adv;
    return g;
  });
}

// a sky of small stars (instanced), returned with a setter
function starField(ctx, n, seed, box) {
  const m = inst(geo.sphere(0.08, 6), ctx.looks.basic('#dfe6ff'), n);
  const S = Array.from({ length: n }, (_, i) => ({ x: lerp(box[0], box[1], hash(i * 1.7 + seed)), y: lerp(box[2], box[3], hash(i * 2.3 + seed)), z: box[4] + hash(i * 3.1 + seed) * 6, s: 0.5 + 1.6 * hash(i * 4.7 + seed) ** 3 }));
  return { mesh: m, S, put(i, k, tw = 1) { const p = S[i]; if (k <= 0.01) m.hide(i); else m.put(i, p.x, p.y, p.z, 0, 0, 0, p.s * k * tw); }, done() { m.done(); } };
}

// the tower: a tall dark cylinder, a cone roof, one lit window
function tower(ctx, h = 26) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const body = looks.mesh(geo.cyl(1.6, 2.1, h, 28), 'velvet-sheen#tower'); body.position.y = h / 2; g.add(body);
  const roof = looks.mesh(geo.cone(2.4, 4.5, 28), 'velvet-sheen#tower'); roof.position.y = h + 2.25; g.add(roof);
  const ledge = new THREE.Mesh(geo.torus(1.75, 0.12, 40, 6), looks.basic('#0b0a14')); ledge.rotation.x = Math.PI / 2; ledge.position.y = h - 0.2; g.add(ledge);
  const win = new THREE.Mesh(geo.plane(0.55, 0.9), looks.basic('#ffd890')); win.position.set(0, h - 1.6, 1.66); g.add(win);
  const halo = new THREE.Mesh(circleGeo(), glow(ctx, '#ffc070', 0.12)); halo.scale.setScalar(1.3); halo.position.set(0, h - 1.6, 1.7); g.add(halo);
  return { group: g, win, halo, h };
}

// a phone: a dark slab with a lit screen; four little lines on it (her song)
function phone(ctx) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const slab = new THREE.Mesh(geo.rbox(0.8, 1.6, 0.08, 0.06), looks.basic('#0b0c12')); g.add(slab);
  const screen = new THREE.Mesh(geo.plane(0.7, 1.45), looks.basic('#bcd4ff')); screen.position.z = 0.045; g.add(screen);
  const glowM = new THREE.Mesh(circleGeo(), glow(ctx, '#9fc0ff', 0.07)); glowM.scale.setScalar(0.75); glowM.position.z = 0.03; g.add(glowM);
  const bars = [0, 1, 2, 3].map(i => { const b = new THREE.Mesh(geo.box(0.5, 0.045, 0.01), looks.basic('#2a3350')); b.position.set(-0.04, 0.42 - i * 0.14, 0.05); g.add(b); return b; });
  const moon = new THREE.Mesh(circleGeo(), looks.basic('#ffe7a8')); moon.scale.setScalar(0.07); moon.position.set(0.0, -0.4, 0.05); g.add(moon);
  return { group: g, screen, glowM, bars, moon };
}

// four lines of a song as bars; the fourth has the name in it (a warm segment)
function fourLines(ctx, w = 1) {
  const g = new THREE.Group();
  const widths = [0.95, 0.85, 1.0, 0.9];
  const bars = widths.map((wd, i) => { const b = new THREE.Mesh(geo.box(1, 0.09, 0.02), ctx.looks.basic('#d9e3ff')); b.position.set(0, -i * 0.26, 0); b.userData.w = wd * w; g.add(b); return b; });
  const name = new THREE.Mesh(geo.box(1, 0.11, 0.03), ctx.looks.basic('#ffb86a')); name.position.set(0.18 * w, -0.78, 0.01); name.userData.w = 0.28 * w; g.add(name);
  return { group: g, bars, name, show(k) { bars.forEach((b, i) => { const s = clamp(k * 4 - i); b.visible = s > 0.01; b.scale.x = Math.max(0.001, b.userData.w * easeOut(s)); b.position.x = -b.userData.w / 2 * (1 - easeOut(s)); }); name.visible = k > 0.75; name.scale.x = name.userData.w; } };
}

// the carved sparrow (pine)
function sparrow(ctx) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const wood = 'marquetry#sparrow';
  const body = looks.mesh(geo.sphere(0.45, 20), wood); body.scale.set(1.3, 0.85, 0.85); g.add(body);
  const head = looks.mesh(geo.sphere(0.28, 18), wood); head.position.set(0.55, 0.3, 0); g.add(head);
  const beak = looks.mesh(geo.cone(0.08, 0.25, 10), wood); beak.rotation.z = -Math.PI / 2; beak.position.set(0.88, 0.28, 0); g.add(beak);
  const tail = looks.mesh(geo.box(0.6, 0.06, 0.3), wood); tail.position.set(-0.75, 0.12, 0); tail.rotation.z = 0.35; g.add(tail);
  const eye = new THREE.Mesh(geo.sphere(0.04, 8), looks.basic('#120c08')); eye.position.set(0.68, 0.38, 0.2); g.add(eye);
  return g;
}

// ================================================================ scenes

// ---- stretch 0 · intro: the tower on the horizon, one window lit; in front, one small light (her phone)
function towerNight(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const T = tower(ctx); T.group.scale.setScalar(0.55); T.group.position.set(-7, -3, -46); g.add(T.group);
  const hill = new THREE.Mesh(geo.sphere(40, 40), looks.basic('#05060c')); hill.position.set(0, -42, -40); g.add(hill);
  const ph = phone(ctx); ph.group.scale.setScalar(0.6); ph.group.position.set(2.2, -0.3, 5); ph.group.rotation.set(-1.1, 0, 0.3); g.add(ph.group);
  const notes = notesIn(ctx, 'celesta', span.t0, span.t1 + 0.5);
  const sky = starField(ctx, Math.max(1, notes.length), 3, [-16, 16, 2, 12, -45]); g.add(sky.mesh);
  return {
    group: g,
    update(t, info) {
      notes.forEach((n, i) => sky.put(i, easeOut(clamp((t - n.t) / 0.4)), 1 + 0.6 * Math.exp(-(t - n.t) / 0.4) * (t > n.t ? 1 : 0)));
      sky.done();
      const k = smooth(span.t0, span.t1, t);
      ctx.cam.want(V(0, lerp(5, 1.2, k), lerp(14, 11, k)), V(-1, lerp(4, 0.5, k), -20), 40, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ph.glowM.scale.setScalar(0.75 + 0.3 * ctx.music.env('celesta', t, 0.4));
      ctx.light.set(1.6, 0, 4);
      ctx.bg = COL('#04050b');
      ctx.fog = 0.006;
    },
  };
}

// ---- v1: the back of the van; she holds out her phone; four little lines; the road lights pass in the back window
function van(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const frame = new THREE.Group(); frame.position.set(-1, 2.2, -10); g.add(frame);
  for (const [x, y, w, h] of [[0, 2.2, 9.4, 0.4], [0, -2.2, 9.4, 0.4], [-4.5, 0, 0.4, 4.8], [4.5, 0, 0.4, 4.8]]) { const b = new THREE.Mesh(geo.rbox(w, h, 0.3, 0.1), looks.basic('#0c0d14')); b.position.set(x, y, 0); frame.add(b); }
  const NL = 30, lights = inst(geo.sphere(0.07, 8), looks.basic('#ffb468'), NL); frame.add(lights);
  const ph = phone(ctx); ph.group.scale.setScalar(1.9); ph.group.position.set(3.6, 1.9, -4.2); ph.group.rotation.set(0.1, -0.35, 0.12); g.add(ph.group);
  const lines = leadLines(ctx, span.t0, span.t1);
  const nl = wordAt(ctx, 'nightlight', span.t0, span.t1) || { t: span.t1 - 3 };
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      for (let i = 0; i < NL; i++) { const s = hash(i * 1.9), x = 4.4 - ((t * (1.2 + s * 2.5) + s * 9) % 8.8); lights.put(i, x, -1.2 + s * 1.2 + (i % 3) * 0.12, -0.3, 0, 0, 0, 0.6 + 1.6 * (1 - s), 0.6 + 0.4 * (1 - s), 1); }
      lights.done();
      ph.bars.forEach((b, i) => { const k = lineK(lines[i], t, 0.6); b.visible = k > 0.01; b.scale.x = Math.max(0.001, k); b.material = k > 0.5 && i === passed(lines.map(l => l.t), t) - 1 ? looks.basic('#4a5a90') : looks.basic('#2a3350'); });
      const m = smooth(nl.t, nl.t + 0.6, t);
      ph.moon.visible = m > 0.01; ph.moon.scale.setScalar(0.07 * (0.3 + m));
      ph.group.position.y = 1.9 + Math.sin(t * 1.7) * 0.04 + beat.env('snare', t, 0.2) * 0.015;
      g.visible = f > 0.01; g.position.z = (1 - f) * -2;
      ctx.light.set(3, 2.5, -2);
      ctx.bg = COL('#05060a');
    },
  };
}

// ---- c1 (and c3 from outside): the whole road from the tower, the way it bends; one small light on it
function roadCurve() {
  const pts = [];
  for (let i = 0; i <= 40; i++) { const k = i / 40; pts.push(V(Math.sin(k * 7.5) * (2 + k * 9) + k * 6, 0.05, 2 - k * 70)); }
  return new THREE.CatmullRomCurve3(pts);
}
function roadBelow(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const curve = roadCurve();
  const rg = new THREE.TubeGeometry(curve, 300, 0.12, 6, false);
  const road = new THREE.Mesh(rg, looks.basic('#55689c')); road.scale.set(1, 0.2, 1); g.add(road);
  const ground = new THREE.Mesh(geo.plane(200, 200), looks.basic('#05060b')); ground.rotation.x = -Math.PI / 2; ground.position.z = -40; g.add(ground);
  const sky = starField(ctx, 160, 7, [-60, 60, 12, 40, -90]); g.add(sky.mesh);
  for (let i = 0; i < 160; i++) sky.put(i, 1); sky.done();
  // the parapet at our feet: we are at the top of the tower
  const NM = 14, merlons = inst(geo.box(0.7, 0.8, 0.5), looks.mat('velvet-sheen#tower'), NM); g.add(merlons);
  for (let i = 0; i < NM; i++) { const a = -0.7 + i * 0.108; merlons.put(i, Math.sin(a) * 7, 10.9 + (i % 2) * 0.12, 7.6 - Math.cos(a) * 1.6, 0, a, 0); }
  merlons.done(); merlons.visible = false;
  const her = new THREE.Mesh(geo.sphere(0.3, 16), looks.basic('#ffe2a6')); g.add(her);
  const herGlow = new THREE.Mesh(geo.sphere(0.6, 16), glow(ctx, '#ffc070', 0.2)); g.add(herGlow);
  const ring = new THREE.Mesh(geo.ring(0.9, 1, 48), glow(ctx, '#ffd9a0', 0.5)); ring.rotation.x = -Math.PI / 2; g.add(ring);
  const go = wordAt(ctx, 'apprentice', span.t0, span.t1) || { t: span.t1 - 6 };
  const teach = voiceLines(ctx, 'bree', span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const walk = 0.1 + 0.16 * easeInOut(clamp((t - go.t) / 7));
      const p = curve.getPointAt(walk);
      let tk = 0; for (const l of teach) tk = Math.max(tk, smooth(l.t - 0.05, l.t + 0.15, t) * (1 - smooth(l.end, l.end + 0.8, t)));
      her.position.set(p.x, 0.25 + tk * 0.5, p.z); herGlow.position.copy(her.position); herGlow.scale.setScalar(1 + tk * 0.8);
      const rk = clamp((t - (teach.filter(l => l.t <= t).pop()?.t ?? -9)) / 1.4);
      ring.visible = rk < 1; ring.position.set(p.x, 0.1, p.z); ring.scale.setScalar(0.3 + rk * 4);
      ctx.cam.want(V(0, 15, 9), V(2, 0, -14), 50, 1.2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.15;
      ctx.lightAtCamera(1.5, 3, 3);
      ctx.bg = COL('#04050c'); ctx.fog = 0.012;
      g.visible = info.out <= 0 && f > 0;
      void music;
    },
    dispose() { rg.dispose(); },
  };
}

// ---- v2: the arena: twenty thousand lights, a piano in one spot, and her four lines on the big screen as his
function arena(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.8, -18);
  const N = 1400, crowd = inst(geo.sphere(0.06, 6), looks.basic('#cfdcff'), N); g.add(crowd);
  const C = [];
  for (let i = 0; i < N; i++) { const ring = Math.floor(hash(i * 1.3) * 14), a = Math.PI * (0.05 + 0.9 * hash(i * 2.9)), r = 7 + ring * 1.1; C.push({ x: Math.cos(a) * r * 1.5, y: ring * 0.55 + 0.2, z: -Math.sin(a) * r * 0.25 + 3, s: hash(i * 5.3) }); }
  const piano = new THREE.Mesh(geo.rbox(2.2, 0.9, 1.2, 0.08), looks.basic('#07070b')); piano.position.set(0, 0.45, 4); g.add(piano);
  const lid = new THREE.Mesh(geo.box(2.1, 0.05, 1.1), looks.basic('#141420')); lid.position.set(0, 1.4, 3.7); lid.rotation.x = -0.6; g.add(lid);
  const spot = new THREE.Mesh(geo.cone(2.2, 14, 32, true), glow(ctx, '#ffe9c0', 0.05)); spot.position.set(0, 7, 4); g.add(spot);
  const pool = new THREE.Mesh(circleGeo(), glow(ctx, '#ffe2b0', 0.14)); pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(2.3); pool.position.set(0, 0.02, 4); g.add(pool);
  const screen = new THREE.Mesh(geo.rbox(10, 4.4, 0.2, 0.1), looks.basic('#0a0d18')); screen.position.set(0, 11.6, -2); g.add(screen);
  const fl = fourLines(ctx, 7.5); fl.group.position.set(0, 12.8, -1.85); g.add(fl.group);
  const lines = leadLines(ctx, span.t0, span.t1);
  const lo = wordAt(ctx, 'little', span.t0, span.t1) || { t: span.t1 - 3 };
  const along = voiceLines(ctx, 'bree', span.t0, span.t1)[0];
  const mine = 211;   // her light in the crowd
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const drop = smooth(lo.t - 0.2, lo.t + 0.3, t) * (1 - smooth(lo.t + 2.5, lo.t + 4, t));
      const sw = smooth(span.t0, span.t0 + 2, t);
      const her = along ? smooth(along.t - 0.2, along.t + 0.4, t) : 0;
      for (let i = 0; i < N; i++) {
        const c = C[i], sway = Math.sin(t * 1.6 + c.x * 0.3) * 0.25;
        const s = (i === mine ? 1 + 2.2 * her : 0.6 + 0.6 * c.s) * sw * (1 - 0.6 * drop);
        crowd.put(i, c.x + sway, c.y + Math.abs(sway) * 0.2, c.z, 0, 0, 0, Math.max(0.001, s));
      }
      crowd.done();
      fl.show(clamp((lineK(lines[0], t) + lineK(lines[1], t) + lineK(lines[2], t) + lineK(lines[3], t)) / 4));
      const swap = smooth(lo.t - 0.1, lo.t + 0.3, t);
      fl.name.material = swap > 0.5 ? looks.basic('#6a78b8') : looks.basic('#ffb86a');
      fl.name.scale.y = 1 + 0.6 * Math.sin(swap * Math.PI);
      spot.scale.set(1 - 0.5 * drop, 1, 1 - 0.5 * drop);
      g.visible = f > 0.01;
      ctx.light.set(0, 4, -10);
      ctx.bg = COL('#04040a');
      void beat;
    },
  };
}

// ---- parable: the girl carved a sparrow out of pine; kept it in her pocket; he threw it at the sky; the dragon caught it
function parable(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const sp = sparrow(ctx); g.add(sp);
  const pocket = looks.mesh(geo.rbox(2.6, 2.2, 0.5, 0.4), 'velvet-sheen'); pocket.position.set(-5.5, 1.2, -6); g.add(pocket);
  const flap = looks.mesh(geo.rbox(2.7, 0.5, 0.55, 0.2), 'velvet-sheen'); flap.position.set(-5.5, 2.35, -5.9); g.add(flap);
  const sky = starField(ctx, 220, 11, [-30, 30, -2, 22, -40]); g.add(sky.mesh);
  // the shadow that catches it: never the creature, only what it does to the stars
  const shG = keep('s6shadow', () => { const s = new THREE.Shape(); s.moveTo(-12, 0); s.bezierCurveTo(-6, 6, 4, 7, 14, 2); s.quadraticCurveTo(10, 0.5, 8, -1.5); s.quadraticCurveTo(5, -0.2, 2, -2.6); s.quadraticCurveTo(-1, -0.8, -4, -2.8); s.quadraticCurveTo(-7, -0.6, -12, 0); return new THREE.ShapeGeometry(s, 16); });
  const shadow = new THREE.Mesh(shG, looks.basic('#020206')); g.add(shadow);
  const song = inst(geo.ring(0.92, 1, 48), glow(ctx, '#ffe6b0', 0.5), 12); g.add(song);
  const spark = new THREE.Mesh(geo.sphere(0.12, 12), looks.basic('#fff0c8')); g.add(spark);
  const lines = leadLines(ctx, span.t0, span.t1);
  const L = i => lines[i]?.t ?? span.t0 + i * 5.2;
  const caught = wordAt(ctx, 'caught', span.t0, span.t1) || { t: L(3) + 2 };
  const notes = notesIn(ctx, 'celesta', caught.t, span.t1 + 2).concat(notesIn(ctx, 'glock', caught.t, span.t1 + 2)).sort((a, b) => a.t - b.t);
  const throwA = wordAt(ctx, 'threw', span.t0, span.t1)?.t ?? L(2) + 2;
  const P0 = V(-5.5, 2, -6), P1 = V(2.5, 5, -22);
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const carve = smooth(L(0) + 0.4, L(0) + 3.5, t);
      const inPocket = smooth(L(1) + 1.5, L(1) + 3.2, t);
      const fly = clamp((t - throwA) / 2.4);
      const sh = smooth(caught.t - 1.6, caught.t + 0.8, t);
      let p;
      if (fly <= 0) p = V(lerp(1.5, -5.5, inPocket), lerp(2.2, 1.9, inPocket) + Math.sin(t * 1.3) * 0.08, -6);
      else { const e = easeOut(fly); p = P0.clone().lerp(P1, e); p.y += Math.sin(e * Math.PI) * 3; }
      sp.position.copy(p); sp.scale.setScalar(Math.max(0.001, 1.5 * (0.3 + 0.9 * carve) * (1 - 0.7 * fly) * (1 - sh)));
      sp.rotation.set(0, fly > 0 ? -0.4 : 0.3, fly * 6);
      sp.visible = sh < 0.99 && (inPocket < 0.95 || fly > 0);
      pocket.visible = flap.visible = f > 0.01 && t < throwA + 3;
      // the shadow crosses the stars and takes it
      shadow.position.set(lerp(-40, 2, sh) + (t - caught.t) * 1.5 * (sh >= 1 ? 1 : 0), 4, -24);
      shadow.visible = sh > 0.01;
      const sx = shadow.position.x;
      sky.S.forEach((s, i) => { const lx = s.x - sx; const under = sh > 0.01 && lx > -11 && lx < 13 && Math.abs(s.y - 4 - 2) < 4.5 - Math.abs(lx) * 0.25; sky.put(i, under ? 0 : 1); });
      sky.done();
      // where it was caught, something sings: a ring for every bell
      const sk = smooth(caught.t + 0.6, caught.t + 1.6, t);
      spark.visible = sk > 0.01; spark.position.copy(P1); spark.scale.setScalar(sk);
      let r = 0;
      for (let i = passed(notes.map(n => n.t), t) - 1; i >= 0 && r < 12; i--) { const a = t - notes[i].t; if (a > 2.5) break; song.put(r++, P1.x, P1.y, P1.z, 0, 0, 0, 0.3 + a * 1.4); }
      for (; r < 12; r++) song.hide(r);
      song.done();
      g.visible = f > 0.01;
      ctx.light.set(p.x + 2, p.y + 3, p.z + 5);
      ctx.bg = COL('#05050c');
      void music;
    },
  };
}

// ---- c2: looking up from the tower's foot: the sparrow-light flying where he says it's flying
function flight(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const T = tower(ctx, 40); T.group.position.set(-11, -14, -14); T.group.rotation.set(0.12, 0, -0.08); g.add(T.group);
  const sky = starField(ctx, 200, 21, [-30, 30, -4, 20, -40]); g.add(sky.mesh);
  for (let i = 0; i < 200; i++) sky.put(i, 1); sky.done();
  const SEG = 160, rib = new THREE.BufferGeometry(), rp = new Float32Array((SEG + 1) * 6);
  rib.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const idx = []; for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } rib.setIndex(idx);
  const trail = new THREE.Mesh(rib, glow(ctx, '#ffd9a0', 0.45)); trail.material.side = THREE.DoubleSide; trail.frustumCulled = false; g.add(trail);
  const bird = new THREE.Mesh(geo.sphere(0.16, 12), looks.basic('#fff1cc')); g.add(bird);
  const path = tau => { const k = (tau - span.t0) / (span.t1 - span.t0); return V(-14 + k * 30 + Math.sin(k * 9) * 3, 3 + Math.sin(k * 5.3) * 4 + k * 4, -24 + Math.cos(k * 7) * 3); };
  const ah = voiceLines(ctx, 'bree', span.t0, span.t1).find(l => /^ah/.test(l.text));
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      for (let i = 0; i <= SEG; i++) {
        const tau = Math.max(span.t0, t - (SEG - i) * 0.05), p = path(tau);
        const h = music.height('sweetstrings', tau, 0.5), th = (0.02 + 0.09 * (i / SEG)) * (0.6 + h);
        rp.set([p.x, p.y - th, p.z, p.x, p.y + th, p.z], i * 6);
      }
      rib.attributes.position.needsUpdate = true;
      const p = path(t); bird.position.copy(p);
      const a = ah ? smooth(ah.t, ah.t + 0.4, t) * (1 - smooth(ah.end, ah.end + 0.8, t)) : 0;
      bird.scale.setScalar(1 + 1.5 * ctx.voices.bree + a);
      T.win.scale.setScalar(1 + 0.4 * music.env('bells', t, 1));
      g.visible = f > 0.01;
      ctx.light.set(p.x, p.y, p.z + 6);
      ctx.bg = COL('#060714');
    },
    dispose() { rib.dispose(); },
  };
}

// ---- Bree: in every picture she takes, a shadow over his shoulder. Laid side by side, it is one long curve.
function photos(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, 2.4, -8);
  const lines = voiceLines(ctx, 'bree', span.t0, span.t1).slice(0, 5);
  const N = 5, PW = 2.3, gap = 2.7;
  const curveY = x => 0.35 + Math.sin(x * 0.55 + 0.6) * 0.45;   // one curve through all five
  const P = [];
  for (let i = 0; i < N; i++) {
    const x = (i - 2) * gap, p = new THREE.Group(); p.position.set(x, 0, 0); g.add(p);
    const frame = new THREE.Mesh(geo.box(PW, PW * 1.2, 0.03), looks.basic('#efeae0')); frame.position.y = -0.15; p.add(frame);
    const pic = looks.mesh(geo.plane(PW * 0.88, PW * 0.88), 'ghost-shadows#photo'); pic.position.z = 0.02; p.add(pic);
    const sh = new THREE.Mesh(geo.rbox(1.0, 0.7, 0.01, 0.3), looks.basic('#141622')); sh.position.set(0.12 * (i % 2 ? -1 : 1), -0.75, 0.03); p.add(sh);
    const hd = new THREE.Mesh(circleGeo(), looks.basic('#141622')); hd.scale.setScalar(0.27); hd.position.set(sh.position.x, -0.15, 0.035); p.add(hd);
    // the piece of the curve inside this photo
    const pts = []; for (let k = 0; k <= 16; k++) { const lx = -PW * 0.42 + k / 16 * PW * 0.84; pts.push(V(lx, curveY(x + lx), 0.045)); }
    const cg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.07, 6, false);
    const cv = new THREE.Mesh(cg, glow(ctx, '#20253a', 0.85)); p.add(cv);
    const NS = 7, sc = inst(geo.cone(0.07, 0.18, 4), looks.basic('#2c3350'), NS); p.add(sc);
    for (let k = 0; k < NS; k++) { const lx = -PW * 0.38 + k / (NS - 1) * PW * 0.76; sc.put(k, lx, curveY(x + lx) + 0.1, 0.05); } sc.done();
    P.push({ group: p, cv, sc, cg, at: lines[i]?.t ?? span.t0 + i * 2.6 });
  }
  const glint = new THREE.Mesh(geo.sphere(0.12, 12), looks.basic('#ffeccc')); g.add(glint);
  const shadowLine = lines[4] || { t: span.t0 + 10, end: span.t0 + 16 };
  const fam = wordAt(ctx, 'familiar', span.t0, span.t1 + 2) || { t: span.t1 - 2.5, end: span.t1 - 1.5 };
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const cvk = smooth(shadowLine.t + 2.5, shadowLine.end, t);
      P.forEach((p, i) => {
        const k = clamp((t - p.at + 0.1) / 0.9);
        p.group.visible = k > 0;
        p.group.scale.setScalar(Math.max(0.001, elastic(k * 0.8)));
        p.group.rotation.z = (i % 2 ? 1 : -1) * 0.05 * (1 - cvk);
        p.group.position.y = (i % 2 ? 0.2 : -0.1) * (1 - cvk);
        p.cv.visible = p.sc.visible = cvk > 0.01;
        p.cv.scale.y = Math.max(0.001, cvk);
      });
      const gk = smooth(fam.t - 0.2, fam.end + 1.5, t);
      glint.visible = gk > 0.01 && gk < 0.99;
      const gx = lerp(-2 * gap - PW * 0.4, 2 * gap + PW * 0.4, gk);
      glint.position.set(gx, curveY(gx) + 0.05, 0.1);
      g.visible = f > 0.01;
      ctx.light.set(2, 4, -2);
      ctx.bg = COL('#05050b').multiplyScalar(1 - 0.5 * smooth(fam.t - 0.3, fam.t + 0.3, t));
    },
    dispose() { P.forEach(p => p.cg.dispose()); },
  };
}

// ---- the Turn: her lullaby on a loop of tape: a ring of her round letters turning past the head; it slows,
// sinks, and every letter that passes the head the second time comes back as his. "Milo" comes back as "little one".
function tapeLoop(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.6, -8);
  const reel = new THREE.Group(); g.add(reel);
  const inner = new THREE.Group(); g.add(inner);
  const head = new THREE.Mesh(geo.rbox(0.9, 0.5, 0.6, 0.1), looks.basic('#1a1d28')); g.add(head);
  const gap = new THREE.Mesh(geo.box(0.06, 0.5, 0.62), looks.basic('#ffd6a0')); head.add(gap);
  const tapes = [voice(ctx, 'bree').words.filter(w => w.t >= span.t0 - 0.1 && w.t < span.t0 + 5)];
  const herWords = tapes[0];
  const loops = (ctx.song.tape || []).filter(x => x.who === 'bree' && x.loop);
  const L0 = loops[0] || { t0: span.t0 + 3, t1: span.t0 + 11.6, speed: [1, 0.5], loop: [span.t0, 3.1] };
  const L1 = loops[1] || { t0: L0.t1, t1: L0.t1 + 6, speed: 0.5 };
  const len = L0.loop[1];
  // tape position (seconds of tape) at t: speed falls linearly over L0, then holds over L1, then stops
  const s0 = Array.isArray(L0.speed) ? L0.speed[0] : 1, s1 = Array.isArray(L0.speed) ? L0.speed[1] : 0.5, s2 = typeof L1.speed === 'number' ? L1.speed : 0.5;
  const tapePos = t => {
    const a = clamp(t - L0.t0, 0, L0.t1 - L0.t0), D = L0.t1 - L0.t0;
    let p = s0 * a + (s1 - s0) * a * a / (2 * D);
    p += s2 * clamp(t - L1.t0, 0, L1.t1 - L1.t0);
    return p;
  };
  const hear = leadLines(ctx, span.t0, span.t1).find(l => /^i hear myself/i.test(l.text));
  let built = null;
  const build = () => {
    const R = 4.2, her = ['hush', 'now,', 'milo,', 'the', "nightlight's", 'on.'], his = ['hush', 'now,', 'little one,', 'the', "nightlight's", 'on.'];
    const mk = (words, font, sizeK) => {
      const out = []; const text = words.join(' ') + '  ';
      let total = 0; const chars = [...text].map(c => { const gg = glyph(font, c); total += gg.userData.adv; return { c, gg }; });
      let a = 0; const scale = (2 * Math.PI * R * 0.92) / total;
      let wi = 0;
      chars.forEach(({ c, gg }) => {
        const mid = (a + gg.userData.adv / 2) / total;
        if (c === ' ') wi++;
        if (c.trim()) out.push({ geom: gg, th: -mid * Math.PI * 2, wi: Math.min(wi, 5), s: scale * sizeK });
        a += gg.userData.adv;
      });
      return out;
    };
    const herL = mk(her, 'comfortaa', 0.8).map(l => { const m = looks.mesh(l.geom, 'opal-cel#ring'); reel.add(m); return { ...l, m }; });
    const hisL = mk(his, 'archivo-black', 0.85).map(l => { const m = looks.mesh(l.geom, 'velvet-sheen#his'); reel.add(m); return { ...l, m }; });
    const echo = mk(her, 'comfortaa', 0.55).map(l => { const m = looks.mesh(l.geom, 'opal-cel#ring'); inner.add(m); return { ...l, m }; });
    built = { R, herL, hisL, echo };
  };
  return {
    group: g,
    update(t, info) {
      if (!built && FONTS.comfortaa && FONTS['archivo-black']) build();
      const f = fio(info);
      g.visible = f > 0.01;
      ctx.bg = COL('#05050b').lerp(COL('#0b0816'), smooth(L0.t0, L1.t0, t));
      ctx.light.set(0, 3, -1);
      if (!built) return;
      const { R, herL, hisL, echo } = built;
      const pos = tapePos(t), spin = pos / len * Math.PI * 2;       // one turn per pass of the loop
      const sink = smooth(L0.t0, L0.t1, t);
      const al = ctx.almost;
      reel.position.y = lerp(0.8, -1.1, sink);
      reel.rotation.z = spin;
      head.position.set(0, reel.position.y - R - 0.75, 0.2);
      // a letter is his once the playhead has passed it for the second time
      const conv = l => { const passes = (spin + l.th + Math.PI / 2 + 4 * Math.PI) / (2 * Math.PI) - 2; return clamp((passes - 0.95) / 0.12); };
      const r = R * lerp(1, 1.12, sink);
      herL.forEach((l, i) => {
        const w = herWords[l.wi];
        const arrive = w ? smooth(w.t - 0.1, w.t + 0.35, t) : smooth(span.t0, span.t0 + 2, t);
        const c = Math.max(0, ...hisL.filter(h => Math.abs(h.th - l.th) < 0.6).map(conv), conv(l));
        const k = arrive * (1 - c);
        l.m.visible = k > 0.01;
        l.m.position.set(Math.cos(l.th + Math.PI / 2) * r, Math.sin(l.th + Math.PI / 2) * r, 0);
        l.m.rotation.set(0, 0, l.th);
        l.m.scale.setScalar(Math.max(0.001, l.s * elastic(clamp(k)) ));
      });
      hisL.forEach(l => {
        const c = conv(l);
        l.m.visible = c > 0.01;
        l.m.position.set(Math.cos(l.th + Math.PI / 2) * (r - 0.1), Math.sin(l.th + Math.PI / 2) * (r - 0.1), 0);
        l.m.rotation.set(0, 0, l.th);
        l.m.scale.set(l.s * easeOut(c), l.s * easeOut(c), l.s * easeOut(c) * 1.5);
      });
      // "I hear myself in you, like a bell inside a bell": her ring comes back small inside his, still turning
      const hk = hear ? smooth(hear.t - 0.2, hear.t + 1.5, t) : 0;
      inner.position.copy(reel.position);
      inner.rotation.z = -spin * 0.5 + t * 0.15 * (1 - al);
      echo.forEach(l => {
        l.m.visible = hk > 0.01;
        const rr = R * 0.55;
        l.m.position.set(Math.cos(l.th + Math.PI / 2) * rr, Math.sin(l.th + Math.PI / 2) * rr, 0.3);
        l.m.rotation.set(0, 0, l.th);
        l.m.scale.setScalar(Math.max(0.001, l.s * hk));
      });
      g.scale.setScalar(Math.max(0.001, f) * (1 - 0.25 * al));
      g.position.z = -8 - 3 * al;
    },
  };
}

// ---- bridge: "a candle nobody blows out": one flame, perfectly still, in a room too big for it; the door is lit
function candle(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.2, -9);
  const body = new THREE.Mesh(geo.cyl(0.18, 0.18, 1.1, 16), looks.basic('#e9e2cf')); body.position.y = 0.55; g.add(body);
  const flame = new THREE.Mesh(geo.cone(0.11, 0.42, 14), looks.basic('#ffd27a')); flame.position.y = 1.35; g.add(flame);
  const halo = new THREE.Mesh(geo.sphere(0.5, 16), glow(ctx, '#ffb850', 0.16)); halo.position.y = 1.35; g.add(halo);
  const roomG = keep('s6room', () => new THREE.EdgesGeometry(new THREE.BoxGeometry(26, 15, 22)));
  const room = new THREE.LineSegments(roomG, new THREE.LineBasicMaterial({ color: '#4a4f70', transparent: true, opacity: 0.6 })); room.position.set(0, 7.5, -4); g.add(room);
  const doorG = keep('s6door', () => new THREE.EdgesGeometry(new THREE.BoxGeometry(2.4, 4.6, 0.01)));
  const doorL = new THREE.LineSegments(doorG, new THREE.LineBasicMaterial({ color: '#ffd9a0' })); doorL.position.set(0, 2.3, -15); g.add(doorL);
  const doorLight = new THREE.Mesh(geo.plane(2.4, 4.6), glow(ctx, '#ffd9a0', 0.25)); doorLight.position.set(0, 2.3, -15.02); g.add(doorLight);
  const ND = 90, dust = inst(geo.sphere(0.03, 6), glow(ctx, '#c8cce8', 0.7), ND); g.add(dust);
  const lines = leadLines(ctx, span.t0, span.t1);
  const enough = wordAt(ctx, 'enough', span.t0, span.t1) || { t: span.t1 - 4, end: span.t1 - 3 };
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      for (let i = 0; i < ND; i++) { const s = hash(i * 1.3), a = t * (0.1 + s * 0.2) + s * 40; dust.put(i, Math.sin(a) * (2 + s * 8), 1 + ((t * 0.15 + s * 9) % 9), Math.cos(a * 1.3) * (2 + s * 6) - 3); }
      dust.done();
      const rk = lineK(lines[1], t, 2.5);
      room.visible = rk > 0.01; room.scale.setScalar(Math.max(0.001, lerp(0.1, 1, easeOut(rk))));
      const dk = lineK(lines[2], t, 1.2);
      doorL.visible = doorLight.visible = dk > 0.01; doorLight.material.opacity = 0.25 * dk;
      const h = smooth(enough.t - 0.1, enough.t + 0.2, t) * (1 - smooth(enough.end + 0.3, enough.end + 1.5, t));
      halo.scale.setScalar(1 + 2.5 * h);
      g.visible = f > 0.01;
      ctx.light.set(0, -1.2, -8);
      ctx.bg = COL('#040409');
    },
  };
}

// ---- c3 (in D): the tower from outside, and the road; she goes; the lanterns come on as she passes
function leaving(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const T = tower(ctx, 30); T.group.position.set(-17, -4, -20); g.add(T.group);
  const curve = roadCurve();
  const rg = new THREE.TubeGeometry(curve, 300, 0.14, 6, false);
  const road = new THREE.Mesh(rg, looks.basic('#2c3654')); road.scale.y = 0.2; road.position.set(-8, -3.95, -12); g.add(road);
  const ground = new THREE.Mesh(geo.plane(300, 300), looks.basic('#04050a')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -4, -60); g.add(ground);
  const sky = starField(ctx, 260, 31, [-60, 60, 2, 40, -110]); g.add(sky.mesh);
  for (let i = 0; i < 260; i++) sky.put(i, 1); sky.done();
  const NL = 40, lan = inst(geo.sphere(0.12, 8), looks.basic('#ffcf80'), NL); g.add(lan);
  const her = new THREE.Mesh(geo.sphere(0.2, 16), looks.basic('#fff0cc')); g.add(her);
  const herGlow = new THREE.Mesh(geo.sphere(0.8, 16), glow(ctx, '#ffc070', 0.18)); g.add(herGlow);
  const go = voiceLines(ctx, 'bree', span.t0, span.t1 + 2).find(l => /go/.test(l.text)) || { t: span.t1 - 3 };
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const k = 0.03 + 0.92 * easeInOut(clamp((t - span.t0 - 3) / (go.t + 1 - span.t0 - 3)));
      const p = curve.getPointAt(k).add(road.position);
      her.position.set(p.x, -3.6, p.z); herGlow.position.copy(her.position);
      for (let i = 0; i < NL; i++) {
        const u = (i + 0.5) / NL, q = curve.getPointAt(u).add(road.position);
        const on = smooth(u, u - 0.02, k) * 0 + (k > u ? 1 : 0);
        if (!on) { lan.hide(i); continue; }
        lan.put(i, q.x + 0.5, -3.3, q.z, 0, 0, 0, 1 + 0.4 * Math.exp(-(k - u) * 40));
      }
      lan.done();
      T.win.scale.setScalar(1 + 0.5 * music.env('bells', t, 1.2));
      ctx.cam.want(V(4, 1.5, 12), V(-2, 2.5, -20), 50, 1.2);
      g.visible = f > 0.01;
      ctx.lightAtCamera(1, 3, 2);
      ctx.bg = COL('#060818').lerp(COL('#12122a'), smooth(span.t0, span.t1, t));
      ctx.fog = 0.01;
    },
    dispose() { rg.dispose(); },
  };
}

// ---- outro: she sleeps with her shoes on; he turns her phone face down; the only light goes out
function phoneDown(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3, -5);
  const ph = phone(ctx); ph.group.scale.setScalar(0.9); g.add(ph.group);
  const pool = new THREE.Mesh(circleGeo(), glow(ctx, '#9fbfff', 0.16)); pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(2.2); pool.position.y = 0.01; g.add(pool);
  const shoes = [-1, 1].map(s => { const sh = new THREE.Mesh(geo.rbox(0.55, 0.32, 1.1, 0.14), looks.basic('#11121a')); sh.position.set(-3 + s * 0.35, 0.16, -0.6 + s * 0.15); sh.rotation.y = 0.4 + s * 0.1; g.add(sh); return sh; });
  const down = wordAt(ctx, 'down', span.t0, span.t1 + 4) || { t: span.t1 - 3 };
  return {
    group: g,
    update(t, info) {
      const flip = easeInOut(clamp((t - down.t + 0.2) / 0.9));
      ph.group.position.set(0.8, 0.06 + Math.sin(flip * Math.PI) * 0.5, 0);
      ph.group.rotation.set(-Math.PI / 2 - flip * Math.PI, 0, 0.5);
      pool.material.opacity = 0.16 * (1 - flip);
      pool.visible = flip < 0.99;
      shoes.forEach(s => { s.visible = true; });
      g.visible = info.out < 1;
      ctx.light.set(0.8, -2.4 - flip * 2, -5);
      ctx.bg = COL('#04050a').multiplyScalar(1 - 0.7 * flip);
    },
  };
}

// ---- stretch 2 · outro: the music box winds down; one star goes out for every note; the tower's window last
function starsOut(ctx, span) {
  const g = new THREE.Group();
  const T = tower(ctx); T.group.scale.setScalar(0.55); T.group.position.set(-8, -3, -44); g.add(T.group);
  const hill = new THREE.Mesh(geo.sphere(40, 40), ctx.looks.basic('#04050a')); hill.position.set(0, -42, -40); g.add(hill);
  const notes = notesIn(ctx, 'celesta', span.t0, span.t1);
  const N = 120, sky = starField(ctx, N, 3, [-18, 18, 1, 12, -45]); g.add(sky.mesh);
  return {
    group: g,
    update(t, info) {
      const n = passed(notes.map(x => x.t), t), per = Math.ceil(N / Math.max(1, notes.length));
      for (let i = 0; i < N; i++) sky.put(i, i < n * per ? 0 : 1);
      sky.done();
      const w = 1 - smooth(span.t1 - 4, span.t1 - 1.5, t);
      T.win.scale.setScalar(Math.max(0.001, w)); T.halo.scale.setScalar(Math.max(0.001, 1.3 * w));
      const k = smooth(span.t0, span.t1, t);
      ctx.cam.want(V(0, lerp(1.5, 3, k), lerp(11, 16, k)), V(-2, lerp(1, 3, k), -20), 40, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 3, 4);
      ctx.bg = COL('#030409');
      ctx.post.dim = Math.max(ctx.post.dim, smooth(span.t1 - 2.5, span.t1, t));
    },
  };
}

// ================================================================ the shader score
function shade(t, ctx) {
  const L = ctx.looks, b = ctx.beat, m = ctx.music, bt = b.beat(t), s = secAt(bt), kind = s.kind;
  const u = clamp((bt - s.b0) / (s.b1 - s.b0));
  const brush = b.env('snare', t, 0.25), kick = b.env('kick', t, 0.2);
  const gtr = m.env('guitar', t, 0.3), box = m.env('celesta', t, 0.5), bell = m.env('bells', t, 1.2), harp = m.env('harp', t, 0.3);
  const bree = ctx.voices.bree || 0, tp = ctx.tape;
  const NG = L.P('nebula-glass'), PG = L.P('pocket-galaxy'), BI = L.P('bioluminescent'), VS = L.P('velvet-sheen'),
    PM = L.P('purkinje-moon'), OC = L.P('opal-cel'), GS = L.P('ghost-shadows');
  ctx.bg = COL('#05050b');
  switch (kind) {
    case 'intro':
    case 'verse':
    case 'arena':     // close and dim: slow swirl, few bands, the guitar's picking breathing in the veins
      NG.set('uSwirl', 0.03).set('uGlow', 0.8 + 0.4 * box).set('uLens', 0.3);
      PG.set('uSpin', 0.12).set('uGlow', 0.7);
      BI.set('uPulse', 0.4 + 0.6 * gtr).set('uWave', 0.8);
      VS.set('uSheenAmt', 0.6).set('uGlitter', 0.2);
      PM.set('uNight', kind === 'arena' ? 0.4 : 0.75).set('uSilver', 0.6);
      OC.set('uBands', 4).set('uFlow', 0.15);
      GS.set('uHover', 0.06).set('uBob', 0.1);
      break;
    case 'chorus':
    case 'final': {   // the tower's view: wide and bright, the galaxies turning, fine bands, the brushes in the sheen
      const d = kind === 'final' ? 1 : 0;
      NG.set('uSwirl', 0.18 + 0.1 * d).set('uGlow', 1.6 + 0.6 * bell).set('uLens', 0.7);
      PG.set('uSpin', 0.6 + 0.4 * d).set('uGlow', 1.4 + 0.5 * kick).set('uTwist', 4.5);
      BI.set('uPulse', 1.3).set('uGlow', 1.4 + 0.4 * brush);
      VS.set('uSheenAmt', 1.4 + 0.4 * brush).set('uGlitter', 1.3);
      PM.set('uNight', 0.2 - 0.15 * d).set('uHalo', 1.4);
      OC.set('uBands', 11).set('uFlow', 0.6).set('uIrid', 0.95);
      GS.set('uHover', 0.25).set('uBob', 0.6);
      break; }
    case 'parable':   // a fairy tale: the harp triplets glitter, the bands roll like a storybook
      NG.set('uSwirl', 0.1).set('uGlow', 1.0 + 0.5 * harp);
      PG.set('uSpin', 0.3).set('uTwist', 6);
      BI.set('uWave', 3).set('uPulse', 1.0 + harp);
      VS.set('uGlitter', 0.6 + 1.2 * harp).set('uCrush', 1.6);
      PM.set('uNight', 0.55);
      OC.set('uBands', 7).set('uSwirl', 2.2);
      GS.set('uHover', 0.4).set('uAmount', 1);
      break;
    case 'bree':      // her verse: everything follows her voice (rounder, warmer, iridescent)
      NG.set('uGlow', 1.0 + 0.6 * bree).set('uSwirl', 0.05);
      PG.set('uSpin', 0.2);
      BI.set('uPulse', 0.6 + 0.8 * bree);
      VS.set('uSheenAmt', 0.8 + 0.6 * bree);
      PM.set('uNight', 0.5 - 0.3 * bree);
      OC.set('uFlow', 0.3 + 0.9 * bree).set('uIrid', 0.75 + 0.25 * bree).set('uBands', 6);
      GS.set('uHover', 0.1 + 0.3 * bree).set('uBob', 0.5);
      break;
    case 'turn': {    // only here: every motion in the materials runs at the tape's speed, slowing to half, then stops
      const sp = clamp(tp.speed ?? 1), loop = tp.loop ? 1 : 0;
      const ls = loop ? (tp.loop.speed ?? sp) : 0.25;
      NG.set('uSwirl', 0.3 * ls).set('uGlow', 0.6 + 0.8 * ls);
      PG.set('uSpin', -0.8 * ls).set('uGlow', 0.5 + ls);
      BI.set('uWave', 0.3 + 2 * ls).set('uPulse', 2 * ls);
      VS.set('uSheenAmt', 0.4 + ls).set('uSheenPow', lerp(5, 1.5, ls));
      PM.set('uNight', lerp(1, 0.6, ls)).set('uSilver', 1.6);
      OC.set('uFlow', 1.6 * ls).set('uBands', Math.round(lerp(3, 12, ls)));
      GS.set('uBob', ls).set('uHover', 0.5 * ls);
      ctx.bg = COL('#06050c');
      break; }
    case 'bridge':    // the candle: everything still, one warm glow; the sermon word lifts it
      NG.set('uSwirl', 0).set('uGlow', 0.9);
      PG.set('uSpin', 0).set('uGlow', 0.8);
      BI.set('uPulse', 0.1).set('uWave', 0.3);
      VS.set('uSheenAmt', 0.5).color('uColor', '#b4581a', 0.6);
      PM.set('uNight', 0.3).set('uHalo', 2);
      OC.set('uFlow', 0).set('uBands', 3);
      GS.set('uBob', 0).set('uHover', 0.05);
      break;
    case 'outro':     // winding down to dark
      NG.set('uSwirl', 0.02).set('uGlow', lerp(0.9, 0.3, u));
      PG.set('uSpin', lerp(0.2, 0, u));
      BI.set('uPulse', 0.2);
      PM.set('uNight', lerp(0.7, 1, u));
      OC.set('uFlow', 0.05).set('uBands', 3);
      GS.set('uBob', 0);
      break;
  }
  // the variants the scenes wear
  L.P('velvet-sheen#tower').color('uColor', '#15142c', 1).color('uSheen', '#6a74c8', 1).set('uSheenAmt', kind === 'final' || kind === 'chorus' ? 1.4 : 0.7);
  L.P('velvet-sheen#his').color('uColor', '#2a2350', 0.6).set('uSheenAmt', 1.3).set('uGlitter', 0.4);
  L.P('opal-cel#ring').color('uBase', '#ffe2ec', 0.6).set('uFlow', kind === 'turn' ? 1.2 * (ctx.tape.loop?.speed ?? 0.3) : 0.3);
  L.P('opal-cel#bree').color('uBase', '#ffe6ef', 0.5).set('uIrid', 0.6 + 0.4 * bree).set('uFlow', 0.3 + 0.8 * bree);
  L.P('marquetry#sparrow').set('uSize', 1.2).set('uGloss', 0.7 + 0.6 * harp);
  L.P('ghost-shadows#photo').color('uPaper', '#8d9ab8', 0.7).set('uAmount', 0.8);
}

export default {
  shaders: {
    signature: 'nebula-glass',
    set: ['nebula-glass', 'pocket-galaxy', 'bioluminescent', 'velvet-sheen', 'purkinje-moon', 'opal-cel', 'ghost-shadows'],
    extra: ['velvet-sheen#tower', 'velvet-sheen#his', 'opal-cel#ring', 'opal-cel#bree', 'marquetry#sparrow', 'ghost-shadows#photo'],
  },
  cast: { bree: { shader: 'opal-cel#bree' } },
  moments: {
    turn: { from: { beat: 220 }, to: { beat: 272 } },
    small: ['You fall asleep', 'I turn your phone'],
    almost: ['You kneel when', 'I never asked you'],
    hero: ['enough'],
    dragon: ['dragon', 'familiar'],
  },
  stretches: ['towerNight', null, 'starsOut'],
  score: [
    { scene: 'van', from: { beat: 15.5 }, to: { beat: 47.5 } },
    { scene: 'roadBelow', from: { beat: 47.5 }, to: { beat: 87.5 } },
    { scene: 'arena', from: { beat: 87.5 }, to: { beat: 119.5 } },
    { scene: 'parable', from: { beat: 119.5 }, to: { beat: 151.5 } },
    { scene: 'flight', from: { beat: 151.5 }, to: { beat: 191.5 } },
    { scene: 'photos', from: { beat: 191.5 }, to: { beat: 219.5 } },
    { scene: 'candle', from: { beat: 271.5 }, to: { beat: 295.5 } },
    { scene: 'leaving', from: { beat: 295.5 }, to: { beat: 335.5 } },
    { scene: 'phoneDown', from: { beat: 335.5 }, to: { beat: 350.2 } },
  ],
  turn: 'tapeLoop',
  shade,
  scenes: { towerNight, van, roadBelow, arena, parable, flight, photos, tapeLoop, candle, leaving, phoneDown, starsOut },
  motif: ctx => { const g = new THREE.Group(); const p = phone(ctx); p.group.position.y = 0.8; g.add(p.group); return g; },
};

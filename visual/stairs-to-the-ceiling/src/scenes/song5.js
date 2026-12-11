// 5. Paper Saints (feat. Vera Lisitsyna): a church of glue and rain. At night he wheatpastes new saints over the city;
// each says "you are already holy as you are". The page is on his side: the posters are beautiful, and thin.
//
// Section map (beats, 120 bpm, 2 s a bar):
//   intro 0-32 · v1 32-64 · pre1 64-80 · c1 80-112 · ref1 112-144 · v2 (Vera) 144-176 · pre2 176-192 · c2 192-224
//   ref2 224-256 · solo 256-288 · TURN 288-352 (the wordless requiem) · v3 352-384 · pre3 384-400 · cf1 400-432
//   cf2 432-464 · ref3 464-496 · outro 496-572
// Stretches: 0 intro (the night wall, motorik) · 1 sax bars (null: the music box closes) · 2 solo (the wall at speed)
//            · 3 inside the Turn (null) · 4 the drop-out (the music box winds down) · 5 outro (the last glint)
import * as THREE from 'three';
import { geo, inst, door } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);

// ---------------------------------------------------------------- sections (beats)
const SEC = [
  ['intro', 0, 32, 'intro'], ['v1', 32, 64, 'verse'], ['pre1', 64, 80, 'pre'], ['c1', 80, 112, 'chorus'],
  ['ref1', 112, 144, 'refrain'], ['v2', 144, 176, 'vera'], ['pre2', 176, 192, 'pre'], ['c2', 192, 224, 'chorus'],
  ['ref2', 224, 256, 'refrain'], ['solo', 256, 288, 'solo'], ['turn', 288, 352, 'turn'], ['v3', 352, 384, 'small'],
  ['pre3', 384, 400, 'pre'], ['cf1', 400, 432, 'chorus'], ['cf2', 432, 464, 'final'], ['ref3', 464, 496, 'refrain'],
  ['outro', 496, 580, 'outro'],
].map(([name, b0, b1, kind]) => ({ name, b0, b1, kind }));
const secAt = bt => SEC.find(s => bt >= s.b0 && bt < s.b1) || SEC[SEC.length - 1];

// ---------------------------------------------------------------- small helpers
const GC = new Map();
const keep = (key, make) => { if (!GC.has(key)) { const g = make(); g.userData.keep = true; GC.set(key, g); } return GC.get(key); };
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };
const notesIn = (ctx, name, t0, t1) => ctx.music.notes(name).filter(r => r[0] >= t0 - 0.01 && r[0] < t1).map(r => ({ t: r[0], dur: r[1], midi: r[2], vel: r[3] }));
const drumsIn = (ctx, kind, t0, t1) => (ctx.beat.ev[kind] || []).filter(x => x >= t0 - 0.01 && x < t1);
const leadLines = (ctx, t0, t1) => ctx.song.lines.filter(l => l.t >= t0 - 0.05 && l.t < t1);
const voiceLines = (ctx, who, t0, t1) => (ctx.song.voices.find(v => v.who === who)?.lines || []).filter(l => l.t >= t0 - 0.05 && l.t < t1);
const wordAt = (ctx, text, t0, t1) => ctx.song.words.find(w => w.t >= t0 && w.t < t1 && w.text.toLowerCase().replace(/[^a-z]/g, '') === text);
const unique = a => [...new Set(a.map(x => Math.round(x * 100) / 100))];
const glow = (ctx, hex, o = 1) => ctx.looks.basic(hex, o < 1 ? { transparent: true, opacity: o, depthWrite: false } : {});
// fade a score scene in over its first moments and out over the hand-off second
const fio = info => easeOut(info.in) * (1 - easeIn(info.out));

// ---------------------------------------------------------------- the saint (a printed poster)
function robeGeo(kind) {
  return keep('s5robe' + kind, () => {
    const s = new THREE.Shape();
    if (kind === 'dress') {            // the borrowed dress: flared, a waist
      s.moveTo(-0.36, -0.55); s.lineTo(0.36, -0.55); s.quadraticCurveTo(0.1, -0.2, 0.08, 0.0); s.quadraticCurveTo(0.14, 0.1, 0.12, 0.16);
      s.quadraticCurveTo(0, 0.21, -0.12, 0.16); s.quadraticCurveTo(-0.14, 0.1, -0.08, 0.0); s.quadraticCurveTo(-0.1, -0.2, -0.36, -0.55);
    } else if (kind === 'open') {      // arms open
      s.moveTo(-0.2, -0.55); s.lineTo(0.2, -0.55); s.lineTo(0.13, 0.02); s.lineTo(0.38, 0.24); s.lineTo(0.36, 0.31); s.lineTo(0.1, 0.17);
      s.quadraticCurveTo(0, 0.21, -0.1, 0.17); s.lineTo(-0.36, 0.31); s.lineTo(-0.38, 0.24); s.lineTo(-0.13, 0.02); s.lineTo(-0.2, -0.55);
    } else if (kind === 'kid') {       // a child, shorter, a satchel strap
      s.moveTo(-0.17, -0.55); s.lineTo(0.17, -0.55); s.lineTo(0.15, -0.08); s.quadraticCurveTo(0, -0.02, -0.15, -0.08); s.lineTo(-0.17, -0.55);
    } else {                           // the robe, hands folded
      s.moveTo(-0.24, -0.55); s.lineTo(0.24, -0.55); s.quadraticCurveTo(0.21, 0.0, 0.12, 0.13); s.quadraticCurveTo(0, 0.2, -0.12, 0.13);
      s.quadraticCurveTo(-0.21, 0.0, -0.24, -0.55);
    }
    return new THREE.ShapeGeometry(s, 10);
  });
}
const circleGeo = () => keep('s5circle', () => new THREE.CircleGeometry(1, 32));
const headY = kind => kind === 'kid' ? 0.07 : 0.3;
const headR = kind => kind === 'kid' ? 0.085 : 0.1;

// A poster 1 wide, 1.5 tall, pivot at its top edge (so scale.y pastes it downward).
function makePoster(ctx, id, kind = 'robe', o = {}) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const body = new THREE.Group(); body.position.y = -0.75; g.add(body);
  const paper = looks.mesh(geo.box(1, 1.5, 0.03), id); body.add(paper);
  const ink = looks.basic(o.ink || '#17121b'), gold = looks.basic(o.gold || '#ffc45a');
  const fig = new THREE.Group(); fig.position.set(0, 0.02, 0.02); body.add(fig);
  const robe = new THREE.Mesh(robeGeo(kind), ink); fig.add(robe);
  const head = new THREE.Mesh(circleGeo(), ink); head.scale.setScalar(headR(kind)); head.position.y = headY(kind); fig.add(head);
  const halo = new THREE.Mesh(geo.ring(0.82, 1, 48), gold); halo.scale.setScalar(headR(kind) * 1.65); halo.position.set(0, headY(kind), -0.002); fig.add(halo);
  if (o.arch !== false) {
    const arch = new THREE.Mesh(geo.arch(0.74, 0.014), ink); arch.position.y = 0.06; fig.add(arch);
    for (const x of [-0.37, 0.37]) { const leg = new THREE.Mesh(geo.box(0.028, 0.6, 0.01), ink); leg.position.set(x, -0.24, 0); fig.add(leg); }
  }
  const psalm = [];
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(geo.box(i === 2 ? 0.36 : 0.62, 0.035, 0.01), ink); b.position.set(i === 2 ? -0.13 : 0, -0.6 - i * 0.05, 0); fig.add(b); psalm.push(b); }
  if (kind === 'kid' && o.tag !== false) {   // the name tag, wrong
    const tag = new THREE.Mesh(geo.box(0.16, 0.08, 0.01), looks.basic('#f3efe4')); tag.position.set(0.04, -0.2, 0.004); fig.add(tag);
    const slash = new THREE.Mesh(geo.box(0.2, 0.014, 0.01), looks.basic('#d23a2a')); slash.position.set(0.04, -0.2, 0.008); slash.rotation.z = 0.35; fig.add(slash);
  }
  return { group: g, body, paper, fig, halo, head, robe, psalm };
}

// ---------------------------------------------------------------- shared set pieces
// a brick wall, w wide and h tall, bottom centre at the origin, front face at z 0
function brickWall(ctx, id, w, h, seed = 1) {
  const g = new THREE.Group();
  const bw = 0.92, bh = 0.4, cols = Math.ceil(w / bw) + 2, rows = Math.ceil(h / bh);
  const m = inst(geo.box(bw - 0.05, bh - 0.05, 0.3), ctx.looks.mat(id), cols * rows);
  const R = rng(seed); let i = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c - 0.5) * bw + (r % 2 ? bw / 2 : 0);
    if (x < -w / 2 - bw * 0.3 || x > w / 2 + bw * 0.3) { m.hide(i++); continue; }
    m.put(i++, x, r * bh + bh / 2, -0.15 - R() * 0.04, 0, 0, (R() - 0.5) * 0.02);
  }
  m.done(); g.add(m);
  const mortar = new THREE.Mesh(geo.box(w + 1, h, 0.2), ctx.looks.basic('#0a090c')); mortar.position.set(0, h / 2, -0.3); g.add(mortar);
  return g;
}

// rain: n streaks in a box, falling; update(tEff, speed, slant, len)
function rainField(ctx, n, b, color = '#9fb3d8', opacity = 0.32) {
  const m = inst(geo.box(0.016, 1, 0.016), glow(ctx, color, opacity), n);
  const S = Array.from({ length: n }, (_, i) => [hash(i * 1.31 + 0.2), hash(i * 2.17 + 0.5), hash(i * 3.71 + 0.9), 0.75 + 0.5 * hash(i * 5.3)]);
  return {
    mesh: m,
    update(te, speed = 12, slant = 0, len = 0.5, count = n) {
      const H = b.y1 - b.y0, rz = Math.atan(slant);
      for (let i = 0; i < n; i++) {
        if (i >= count) { m.hide(i); continue; }
        const [a, c, ph, sp] = S[i];
        const d = ((te * speed * sp + ph * H) % H + H) % H;
        const y = b.y1 - d;
        m.put(i, lerp(b.x0, b.x1, a) + slant * d, y, lerp(b.z0, b.z1, c), 0, 0, rz, 1, len, 1);
      }
      m.done();
    },
  };
}

// the bucket of glue and its steam
function bucket(ctx, s = 1) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.scale.setScalar(s);
  const pail = looks.mesh(geo.cyl(0.34, 0.27, 0.6, 28, false), 'tenebrism#box'); pail.position.y = 0.3; g.add(pail);
  const rim = new THREE.Mesh(geo.torus(0.34, 0.025, 40, 8), looks.basic('#2a2620')); rim.rotation.x = Math.PI / 2; rim.position.y = 0.6; g.add(rim);
  const glue = new THREE.Mesh(geo.cyl(0.31, 0.31, 0.02, 28), looks.basic('#d8d0bb')); glue.position.y = 0.56; g.add(glue);
  const handle = new THREE.Mesh(geo.box(0.05, 1.1, 0.05), looks.basic('#3a2c1e')); handle.position.set(0.1, 0.95, 0); handle.rotation.z = -0.35; g.add(handle);
  const N = 36, steam = inst(geo.sphere(0.12, 10), glow(ctx, '#c9d3e8', 0.06), N); g.add(steam);
  return {
    group: g,
    update(t, amount = 1) {
      for (let j = 0; j < N; j++) {
        const ph = ((t * 0.32 + j / N) % 1 + 1) % 1;
        if (amount <= 0.01) { steam.hide(j); continue; }
        const sc = (0.6 + ph * 3.2) * amount;
        steam.put(j, Math.sin(j * 1.7 + t * 0.7) * 0.28 * ph + ph * 0.35, 0.6 + ph * 2.8 * (0.6 + 0.4 * amount), Math.cos(j * 2.3 + t * 0.5) * 0.2 * ph, 0, 0, 0, sc);
      }
      steam.done();
    },
  };
}

// a streetlamp: post and sodium head (the head's pool on the ground is a disc)
function lamp(ctx, h = 4.2, lit = '#ffc27a') {
  const g = new THREE.Group();
  const post = new THREE.Mesh(geo.cyl(0.05, 0.08, h, 10), ctx.looks.basic('#131419')); post.position.y = h / 2; g.add(post);
  const arm = new THREE.Mesh(geo.box(0.7, 0.05, 0.05), ctx.looks.basic('#131419')); arm.position.set(0.32, h, 0); g.add(arm);
  const head = new THREE.Mesh(geo.sphere(0.13, 16), ctx.looks.basic(lit)); head.position.set(0.62, h - 0.08, 0); g.add(head);
  const pool = new THREE.Mesh(circleGeo(), glow(ctx, '#ffb057', 0.12)); pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(2.3); pool.position.set(0.62, 0.02, 0); g.add(pool);
  return { group: g, head, pool };
}

// the music box: a brass cylinder with pins, a steel comb, a lid on a hinge
function musicBox(ctx) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const base = looks.mesh(geo.rbox(2.6, 0.7, 1.4, 0.06), 'tenebrism#box'); base.position.y = 0.35; g.add(base);
  const well = new THREE.Mesh(geo.box(2.4, 0.05, 1.2), looks.basic('#0c0806')); well.position.y = 0.71; g.add(well);
  const cylG = new THREE.Group(); cylG.position.set(0, 0.98, -0.22); g.add(cylG);
  const cyl = looks.mesh(geo.cyl(0.24, 0.24, 1.75, 40), 'tenebrism#brass'); cyl.rotation.z = Math.PI / 2; cylG.add(cyl);
  const NP = 120, pins = inst(geo.cyl(0.016, 0.016, 0.08, 6), looks.basic('#f6dc95'), NP); cylG.add(pins);
  for (let i = 0; i < NP; i++) { const a = hash(i * 7.31) * Math.PI * 2, x = -0.8 + (i % 18) * 0.094; pins.put(i, x, Math.cos(a) * 0.26, Math.sin(a) * 0.26, a, 0, 0); }
  pins.done();
  const teeth = [];
  for (let j = 0; j < 18; j++) {
    const p = new THREE.Group(); p.position.set(-0.8 + j * 0.094, 0.86, 0.12); g.add(p);
    const m = looks.mesh(geo.box(0.07, 0.03, 0.5 - j * 0.012), 'tenebrism#brass'); m.position.z = 0.25 - j * 0.006; p.add(m);
    teeth.push(p);
  }
  const lid = new THREE.Group(); lid.position.set(0, 0.72, -0.7); g.add(lid);
  const lidM = looks.mesh(geo.rbox(2.6, 0.09, 1.4, 0.04), 'tenebrism#box'); lidM.position.set(0, 0.045, 0.7); lid.add(lidM);
  const mirror = new THREE.Mesh(geo.box(2.2, 0.02, 1.1), looks.basic('#2a2230')); mirror.position.set(0, -0.005, 0.7); lid.add(mirror);
  const warm = new THREE.Mesh(geo.sphere(0.5, 20), glow(ctx, '#ffcf7a', 0.35)); warm.position.set(0, 0.95, 0); g.add(warm);
  const NS = 24, sparks = inst(geo.sphere(0.045, 8), looks.basic('#ffe6a6'), NS); g.add(sparks);
  return {
    group: g, cylG, teeth, lid, warm, sparks,
    // notes: [{t, midi}] sorted; angle: cylinder turn; open 0..1; light 0..1
    play(t, notes, angle, open, light, rise = 1.4) {
      cylG.rotation.x = angle;
      lid.rotation.x = -1.95 * easeInOut(open);
      warm.scale.setScalar(Math.max(0.001, 0.4 + 1.4 * light));
      warm.visible = light > 0.01;
      const n = passed(notes.map(x => x.t), t);
      const bend = new Array(18).fill(0);
      let s = 0;
      for (let i = n - 1; i >= 0 && t - notes[i].t < 3; i--) {
        const age = t - notes[i].t, j = ((notes[i].midi * 5) % 18 + 18) % 18;
        bend[j] = Math.max(bend[j], Math.exp(-age / 0.12) * Math.cos(age * 40));
        if (s < NS) { sparks.put(s++, -0.8 + j * 0.094 + Math.sin(i * 2.1 + age) * 0.2 * age, 1.0 + age * rise, 0.45 + age * 0.15, 0, 0, 0, Math.max(0.001, 1.4 - age * 0.45)); }
      }
      for (; s < NS; s++) sparks.hide(s);
      sparks.done();
      teeth.forEach((p, j) => { p.rotation.x = -0.25 * bend[j]; });
    },
  };
}

// the city from the river to the rail yard: rows of walls, a poster on every wall
function cityGrid(ctx, paperId = 'risograph#city') {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ROWS = 7, XS = [-18, -9, 0, 9, 18], PER = 5;
  const ground = new THREE.Mesh(geo.plane(160, 160), looks.basic('#07080c')); ground.rotation.x = -Math.PI / 2; ground.position.z = -30; g.add(ground);
  const walls = inst(geo.box(7.4, 3, 0.5), looks.mat('tenebrism#city'), ROWS * XS.length); g.add(walls);
  const P = [];
  let w = 0;
  for (let r = 0; r < ROWS; r++) for (const x of XS) {
    const z = -8 * r;
    walls.put(w++, x, 1.5, z);
    for (let k = 0; k < PER; k++) P.push({ x: x - 2.8 + k * 1.4, y: 2.45, z: z + 0.27, r, c: (x + 18) / 9, k, seed: hash(r * 31 + x * 7 + k * 3.3) });
  }
  walls.done();
  const posters = inst(geo.box(1, 1.4, 0.03), looks.mat(paperId), P.length); g.add(posters);
  const figs = inst(robeGeo('robe'), looks.basic('#17121b'), P.length); g.add(figs);
  const heads = inst(circleGeo(), looks.basic('#17121b'), P.length); g.add(heads);
  const halos = inst(geo.ring(0.82, 1, 32), looks.basic('#ffc45a'), P.length); g.add(halos);
  // river (front) and rail yard (back)
  const river = new THREE.Mesh(geo.plane(160, 9), looks.basic('#0a1526')); river.rotation.x = -Math.PI / 2; river.position.set(0, 0.02, 7.5); g.add(river);
  const NG = 60, glints = inst(geo.box(0.5, 0.01, 0.04), glow(ctx, '#8eb2e6', 0.7), NG); g.add(glints);
  for (const z of [-58, -58.8, -61, -61.8]) { const rail = new THREE.Mesh(geo.box(160, 0.08, 0.08), looks.basic('#4a4f5c')); rail.position.set(0, 0.06, z); g.add(rail); }
  const NSL = 80, sleepers = inst(geo.box(0.25, 0.05, 4.2), looks.basic('#15161c'), NSL); g.add(sleepers);
  for (let i = 0; i < NSL; i++) sleepers.put(i, -80 + i * 2, 0.03, -59.9);
  sleepers.done();
  const signal = new THREE.Mesh(geo.sphere(0.25, 12), looks.basic('#ff3a2a')); signal.position.set(6, 4, -63); g.add(signal);
  const NL = 28, lamps = inst(geo.sphere(0.16, 10), looks.basic('#ffb45c'), NL); g.add(lamps);
  for (let i = 0; i < NL; i++) lamps.put(i, (i % 4 - 1.5) * 9, 3.6, -8 * Math.floor(i / 4) + 3.2);
  lamps.done();
  return {
    group: g, P,
    // pose(i, paste 0..1, halo 0..1, flutter radians)
    pose(i, paste, halo, flutter = 0) {
      const p = P[i];
      if (paste <= 0.001) { posters.hide(i); figs.hide(i); heads.hide(i); halos.hide(i); return; }
      const top = p.y + 0.7, cy = top - 0.7 * paste;
      posters.put(i, p.x, cy, p.z, flutter, 0, 0, 1, paste, 1);
      figs.put(i, p.x, top - 0.73 * paste, p.z + 0.02, flutter, 0, 0, 1, paste, 1);
      heads.put(i, p.x, top - (0.75 - 0.32) * paste, p.z + 0.022, flutter, 0, 0, 0.1, 0.1 * paste, 0.1);
      if (halo > 0.01) halos.put(i, p.x, top - (0.75 - 0.32) * paste, p.z + 0.018, flutter, 0, 0, 0.17 * halo, 0.17 * halo * paste, 1); else halos.hide(i);
    },
    done(t) {
      posters.done(); figs.done(); heads.done(); halos.done();
      for (let i = 0; i < NG; i++) { const s = hash(i * 3.1); glints.put(i, ((s * 160 + t * (0.6 + s)) % 160) - 80, 0.04, 4 + hash(i * 1.7) * 7, 0, 0, 0, 0.5 + s, 1, 1); }
      glints.done();
    },
  };
}

// the station wall: tiles, and the dragon he pasted: overlapping posters along an unseen curve, and an eye
function stationWall(ctx) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const TW = 44, TH = 15, tiles = inst(geo.rbox(0.94, 0.62, 0.2, 0.04), looks.mat('tenebrism#tile'), TW * Math.ceil(TH / 0.66)); g.add(tiles);
  { let i = 0; for (let r = 0; r * 0.66 < TH; r++) for (let c = 0; c < TW; c++) tiles.put(i++, -TW / 2 + c + 0.5, -5.2 + r * 0.66, -10.15); tiles.done(); }
  const grout = new THREE.Mesh(geo.box(TW, TH, 0.1), looks.basic('#060608')); grout.position.set(0, 2, -10.3); g.add(grout);
  const plat = new THREE.Mesh(geo.box(44, 0.7, 5), looks.basic('#0b0b0f')); plat.position.set(0, -3.95, -7.5); g.add(plat);
  const edge = new THREE.Mesh(geo.box(44, 0.05, 0.25), looks.basic('#b89a3c')); edge.position.set(0, -3.58, -5.1); g.add(edge);
  const N = 30, S = [];
  for (let i = 0; i < N; i++) {
    const x = -17 + i * 0.86, y = 2.0 + 1.6 * Math.sin(i * 0.34 - 0.6), dy = 1.6 * 0.34 / 0.92 * Math.cos(i * 0.34 - 0.6);
    S.push({ x, y, rz: Math.atan(dy) - 0.55, s: 0.75 + 1.1 * Math.sin(Math.PI * (i + 1) / (N + 1)), z: -9.97 + i * 0.006 });
  }
  const scales = inst(geo.box(1, 1.4, 0.02), looks.mat('cmyk-rosette#scale'), N); g.add(scales);
  const edges = inst(geo.box(1.02, 0.05, 0.03), looks.basic('#e8d49a'), N); g.add(edges);
  const eye = new THREE.Group(); eye.position.set(9.6, 2.9, -9.9); g.add(eye);
  const R = 1.6, d = 1.0, half = Math.acos(d / R);
  const arcG = keep('s5arc', () => new THREE.TorusGeometry(R, 0.07, 8, 40, half * 2));
  const upper = new THREE.Mesh(arcG, looks.basic('#e8d49a')); upper.position.y = -d; upper.rotation.z = Math.PI / 2 - half; eye.add(upper);
  const lower = new THREE.Mesh(arcG, looks.basic('#e8d49a')); lower.position.y = d; lower.rotation.z = -Math.PI / 2 - half; eye.add(lower);
  const iris = new THREE.Mesh(geo.ring(0.46, 0.56, 40), looks.basic('#b8862e')); iris.position.z = 0.02; eye.add(iris);
  const pupil = new THREE.Mesh(geo.box(0.16, 1.05, 0.04), looks.basic('#ffd66b')); pupil.position.z = 0.03; eye.add(pupil);
  const lid = new THREE.Mesh(geo.box(2.7, 1.3, 0.05), looks.basic('#09090c')); lid.position.z = 0.06; eye.add(lid);
  const star = new THREE.Group(); star.position.set(0.05, 0.3, 0.1); eye.add(star);
  for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(geo.box(1.6, 0.05, 0.02), looks.basic('#fff6d6')); b.rotation.z = r + 0.3; star.add(b); }
  return {
    group: g, S, eye, star,
    // shown 0..1 per scale (left to right), blink 0..1 (closed), glint 0..1
    pose(t, shown, blink, glint) {
      S.forEach((p, i) => {
        const k = clamp(shown * N - i);
        if (k <= 0) { scales.hide(i); edges.hide(i); return; }
        const sc = p.s * easeOut(k);
        scales.put(i, p.x, p.y, p.z, 0, 0, p.rz, sc, sc, 1);
        edges.put(i, p.x - Math.sin(p.rz) * -0.7 * sc, p.y + Math.cos(p.rz) * 0.7 * sc, p.z + 0.012, 0, 0, p.rz, sc, 1, 1);
      });
      scales.done(); edges.done();
      const open = 1 - blink;
      lid.scale.y = Math.max(0.001, blink); lid.visible = blink > 0.01;
      upper.position.y = -d - (1 - open) * 0.6; lower.position.y = d + (1 - open) * 0.6;
      pupil.scale.y = Math.max(0.001, open); iris.scale.y = Math.max(0.001, open);
      star.visible = glint > 0.02; star.scale.setScalar(Math.max(0.001, glint * 1.4)); star.rotation.z = t * 0.4;
    },
  };
}

// a melting sheet: a plane whose lower edge runs down in lobes
function meltSheet(geom, top, H, lobes = 5, seed = 1) {
  const pos = geom.attributes.position, base = pos.array.slice();
  return (m, t) => {
    const a = pos.array;
    for (let i = 0; i < a.length; i += 3) {
      const x = base[i], y = base[i + 1];
      const down = Math.pow(clamp((top - y) / H), 1.6);
      const lobe = 0.55 + 0.45 * Math.sin(x * lobes + seed) * Math.sin(x * 2.3 + seed * 3.1);
      a[i] = x + Math.sin(y * 3 + t * 0.6 + seed) * 0.06 * m * down;
      a[i + 1] = y - m * down * (0.4 + 2.4 * lobe * lobe);
    }
    pos.needsUpdate = true;
  };
}

// ================================================================ the scenes

// ---- stretch 0 · intro: the long wall at night, at motorik speed, to the bucket under the lamp
function nightWall(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const wall = brickWall(ctx, 'tenebrism#brick', 54, 3.6, 11); wall.position.set(-20, 0, -3); g.add(wall);
  const mass = new THREE.Mesh(geo.box(54, 12, 1), looks.basic('#07080e')); mass.position.set(-20, 9.6, -5.5); g.add(mass);
  const ground = new THREE.Mesh(geo.plane(120, 40), looks.basic('#090a0f')); ground.rotation.x = -Math.PI / 2; g.add(ground);
  const lamps = [];
  for (let i = 0; i < 13; i++) { const l = lamp(ctx); l.group.position.set(-44 + i * 4, 0, -1.4); g.add(l.group); lamps.push(l); }
  const pail = bucket(ctx, 1.1); pail.group.position.set(-4.4, 0, -1.9); pail.group.rotation.y = 0.4; g.add(pail.group);
  const camX = t => { const k = clamp((t - span.t0) / (span.t1 - span.t0)); return -38 + 34.6 * (k < 0.82 ? k / 0.82 * 0.9 : 0.9 + 0.1 * easeOut((k - 0.82) / 0.18)); };
  // the music box's first figures light windows high in the dark, one per note
  const box = notesIn(ctx, 'celesta', span.t0, span.t1);
  const wins = inst(geo.plane(0.55, 0.8), looks.basic('#ffcf7a'), Math.max(1, box.length)); g.add(wins);
  const winPos = box.map((n, i) => V(camX(n.t) - 2.5 + (hash(i * 3.3) - 0.5) * 6, 5.2 + hash(i * 1.9) * 4.5, -4.98));
  return {
    group: g,
    update(t, info) {
      const x = camX(t), kick = beat.env('kick', t, 0.1);
      box.forEach((n, i) => {
        const p = clamp((t - n.t) / 0.25);
        if (p <= 0) { wins.hide(i); return; }
        const s = 1 + 0.5 * Math.exp(-(t - n.t) / 0.3);
        wins.put(i, winPos[i].x, winPos[i].y, winPos[i].z, 0, 0, 0, s * p, s * p, 1);
      });
      wins.done();
      pail.update(t, 1);
      lamps.forEach((l, i) => { l.head.scale.setScalar(1 + 0.15 * kick * (i % 2)); });
      ctx.cam.want(V(x + 1.6, 1.45, 5.2), V(x - 2.6, 1.5, -3), 44, 4);
      if (info.k < 0.05) ctx.cam.cut();
      const lx = 4 * Math.round((x - 3) / 4) + 0.62;
      ctx.light.set(lx, 4.1, -1.2);
      ctx.bg = COL('#05060b');
      ctx.fog = 0.03;
    },
  };
}

// ---- v1: the wall, four saints pasted one per line; the laundry line; the wrong name
function pasting(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const wall = brickWall(ctx, 'tenebrism#brick', 36, 10, 3); wall.position.set(0, -3.6, -8); g.add(wall);
  const ground = new THREE.Mesh(geo.plane(60, 20), looks.basic('#08090d')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -3.6, 0); g.add(ground);
  const l = lamp(ctx, 7.2); l.group.position.set(-11.5, -3.6, -6.4); g.add(l.group);
  const spots = [[-6.3, 4.4, 'open', 'risograph#poster'], [-2.1, 4.9, 'robe', 'cmyk-rosette#poster'], [2.1, 4.4, 'dress', 'risograph#poster'], [6.3, 4.9, 'kid', 'cmyk-rosette#poster']];
  const lines = leadLines(ctx, span.t0, span.t1).slice(0, 4);
  const P = spots.map(([x, y, kind, id], i) => {
    const p = makePoster(ctx, id, kind); p.group.scale.setScalar(2.5); p.group.position.set(x, y, -7.96); g.add(p.group);
    return { ...p, at: lines[i] ? lines[i].t : span.t0 + i * 4 };
  });
  const brush = new THREE.Group(); g.add(brush);
  const bristle = new THREE.Mesh(geo.box(2.7, 0.22, 0.16), looks.basic('#d9d0b6')); brush.add(bristle);
  const handle = new THREE.Mesh(geo.box(0.1, 1.6, 0.1), looks.basic('#3b2b1c')); handle.position.set(0.3, -0.85, 0.12); handle.rotation.z = 0.25; brush.add(handle);
  // the laundry line, high: three little dresses (the borrowed one is the middle)
  const laundry = new THREE.Group(); laundry.position.set(4.2, 7.1, -7.6); g.add(laundry);
  const cord = new THREE.Mesh(geo.box(9, 0.02, 0.02), looks.basic('#bdb6a6')); laundry.add(cord);
  const dresses = ['#d8d2c4', '#e0a35a', '#8fa6c8'].map((c, i) => { const d = new THREE.Mesh(robeGeo('dress'), looks.basic(c)); d.scale.setScalar(1.1); d.position.set(-3 + i * 3, -0.45, 0); laundry.add(d); return d; });
  const pail = bucket(ctx, 1.3); pail.group.position.set(9.6, -3.6, -6.2); g.add(pail.group);
  const celesta = notesIn(ctx, 'celesta', span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      let last = 0, brushOn = false;
      P.forEach((p, i) => {
        const k = (t - p.at) / 0.7;
        const e = k <= 0 ? 0 : Math.min(1.04, backOut(clamp(k), 1.4));
        p.group.visible = e > 0.001;
        p.group.scale.set(2.5, Math.max(0.001, 2.5 * e), 2.5);
        p.group.rotation.z = (1 - clamp(k)) * 0.06 * (i % 2 ? 1 : -1);
        if (k > 0) last = i;
        if (k > -0.05 && k < 1.15) {
          brushOn = true;
          brush.position.set(p.group.position.x, p.group.position.y - 3.75 * clamp(k), -7.6);
          brush.rotation.z = Math.sin(k * 9) * 0.05;
        }
      });
      brush.visible = brushOn && f > 0.5;
      const ce = music.env('celesta', t, 0.35);
      P[last].halo.scale.setScalar(headR(P[last].robe === P[last].robe ? 'x' : 'x') * 1.65 * (1 + 0.6 * ce));
      const lk = clamp((t - P[2].at) / 1.2);
      laundry.visible = lk > 0;
      laundry.scale.set(Math.max(0.001, easeOut(lk)), 1, 1);
      dresses.forEach((d, i) => { d.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.12; });
      pail.update(t, 1);
      g.scale.setScalar(1);
      g.position.y = -(1 - f) * 0.4;
      g.visible = f > 0.01;
      ctx.light.set(-9.5, 4.5, -3.5);
      ctx.bg = COL('#06070c');
      ctx.fog = 0.012;
    },
  };
}

// ---- pre1: the palm smooths every wrinkle flat; then the psalm is written under the face
function smoothing(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(2.2, 2.8, -10); g.rotation.set(0.05, -0.2, 0.03);
  const W = 6.4, H = 8.6;
  const pg = new THREE.PlaneGeometry(W, H, 36, 48);
  const paper = new THREE.Mesh(pg, looks.mat('risograph#poster')); g.add(paper);
  const pos = pg.attributes.position, base = pos.array.slice();
  const crease = []; for (let i = 0; i < pos.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; crease.push(Math.sin(x * 2.1 + y * 0.7) * 0.5 + Math.sin(x * -1.3 + y * 2.9 + 1.3) * 0.35 + Math.abs(Math.sin(x * 3.7 - y * 1.9)) * 0.45 + (hash(i * 0.37) - 0.5) * 0.15); }
  const ink = looks.basic('#17121b'), gold = looks.basic('#ffc45a');
  const fig = new THREE.Group(); fig.position.z = 0.05; g.add(fig); fig.scale.setScalar(H / 1.5);
  const robe = new THREE.Mesh(robeGeo('robe'), ink); fig.add(robe);
  const head = new THREE.Mesh(circleGeo(), ink); head.scale.setScalar(0.1); head.position.y = 0.3; fig.add(head);
  const halo = new THREE.Mesh(geo.ring(0.82, 1, 48), gold); halo.scale.setScalar(0.165); halo.position.set(0, 0.3, -0.002); fig.add(halo);
  const bars = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(geo.box(1, 0.026, 0.004), ink); b.position.set(0, -0.6 - (i % 3) * 0.042, 0.001); fig.add(b); bars.push({ m: b, w: i < 3 ? [0.62, 0.62, 0.4][i] : 0, x: 0 }); }
  // the palm (a hand: palm and four fingers and a thumb), warm, alive
  const hand = new THREE.Group(); g.add(hand);
  const palm = looks.mesh(geo.rbox(1.5, 1.6, 0.36, 0.25), 'tenebrism'); hand.add(palm);
  for (let i = 0; i < 4; i++) { const f = looks.mesh(geo.capsule(0.17, 0.75 + (i === 1 || i === 2 ? 0.2 : 0)), 'tenebrism'); f.position.set(-0.55 + i * 0.37, 1.25 + (i === 1 || i === 2 ? 0.1 : 0), 0); hand.add(f); }
  const thumb = looks.mesh(geo.capsule(0.18, 0.6), 'tenebrism'); thumb.position.set(0.95, 0.1, 0); thumb.rotation.z = -0.9; hand.add(thumb);
  const cuff = new THREE.Mesh(geo.cyl(0.85, 0.85, 1.4, 20), looks.basic('#1d2433')); cuff.position.y = -1.4; hand.add(cuff);
  const paste = inst(geo.box(0.3, 0.06, 0.02), looks.basic('#e4dccb'), 8); cuff.add(paste);
  for (let i = 0; i < 8; i++) paste.put(i, (hash(i) - 0.5) * 1.2, (hash(i * 2.2) - 0.5) * 1.1, 0.86, 0, 0, hash(i * 3) - 0.5, 1 + hash(i * 4), 1, 1);
  paste.done();
  const lines = leadLines(ctx, span.t0, span.t1);
  const a0 = lines[0]?.t ?? span.t0, a1 = lines[0]?.end ?? span.t0 + 3.5, w0 = lines[1]?.t ?? span.t0 + 4.2, w1 = lines[1]?.end ?? span.t0 + 7.7;
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const sweep = smooth(a0 - 0.3, a1 + 0.2, t);
      const palmY = lerp(H / 2 + 0.6, -H / 2 - 0.2, sweep);
      const a = pos.array, amp = 0.45 * (1 - smooth(w0, w0 + 0.6, t) * 0);
      for (let i = 0; i < pos.count; i++) {
        const y = base[i * 3 + 1];
        const flat = smooth(palmY - 0.4, palmY + 0.9, y);
        a[i * 3 + 2] = crease[i] * amp * (1 - flat);
        a[i * 3] = base[i * 3] * (1 - 0.04 * (1 - flat));
      }
      pos.needsUpdate = true; pg.computeVertexNormals();
      // the hand: presses and smooths in little side-to-side strokes on the way down; lifts away when done
      const done = smooth(a1, a1 + 0.8, t);
      hand.visible = t > a0 - 0.6 && done < 1;
      hand.position.set(Math.sin(t * 6.5) * 1.1 * (1 - done), palmY + 0.9 + done * 4, 0.55 + done * 3);
      hand.rotation.set(-0.15, 0, Math.sin(t * 6.5 + 1) * 0.12);
      // the face and the psalm arrive only on smooth paper
      const fk = smooth(a1 - 0.2, w0 + 0.3, t);
      fig.visible = fk > 0.01;
      robe.scale.setScalar(Math.max(0.001, fk)); head.scale.setScalar(0.1 * Math.max(0.001, fk)); halo.scale.setScalar(0.165 * Math.max(0.001, easeOut(fk)));
      const wk = clamp((t - w0) / (w1 - w0));
      bars.forEach((b, i) => {
        const row = i % 3, part = i < 3 ? 0 : 1;
        const k = clamp(wk * 3 - row) * (part ? 0 : 1);
        b.m.visible = k > 0.01 && !part;
        const wd = [0.62, 0.62, 0.4][row];
        b.m.scale.set(Math.max(0.001, wd * k), 1, 1); b.m.position.x = -wd / 2 + wd * k / 2 - (row === 2 ? 0.11 : 0);
      });
      g.scale.setScalar(Math.max(0.001, f));
      ctx.light.set(4, 7, 2);
      ctx.bg = COL('#07060a');
    },
    dispose() { pg.dispose(); },
  };
}

// ---- c1: the whole city, river to rail yard; the gospel pasted in one wave; holy an inch deep (edge-on)
function gospel(ctx, span) {
  const { beat } = ctx;
  const city = cityGrid(ctx);
  const g = city.group;
  const lines = leadLines(ctx, span.t0, span.t1);
  const L = i => lines[i]?.t ?? span.t0 + 4 * i;
  const holy = wordAt(ctx, 'holy', L(1), L(1) + 4)?.t ?? L(1) + 0.6;
  const saints = wordAt(ctx, 'saints', L(3), span.t1 + 2) || { t: L(3) + 1.5, end: L(3) + 3.5 };
  const keys = [   // [time, pos, target, fov]
    [span.t0, V(0, 15, 22), V(0, 0, -16), 48],
    [L(1) - 0.4, V(0, 17, 6), V(0, 0, -30), 52],
    [L(2) - 0.3, V(-24, 1.75, -7.2), V(16, 1.9, -8.3), 50],
    [L(3) - 0.3, V(-8, 13, 16), V(3, 1, -18), 50],
  ];
  return {
    group: g,
    update(t, info) {
      const front = lerp(4, -60, smooth(L(0) - 0.2, L(0) + 3.6, t));
      const halo = smooth(holy - 0.1, holy + 0.5, t);
      const snare = beat.env('snare', t, 0.15);
      const gust = smooth(saints.t, saints.t + 0.5, t) * (1 - smooth(saints.end, saints.end + 1.2, t));
      city.P.forEach((p, i) => {
        const paste = easeOut(clamp((front - p.z) / 3 + 0.2 - p.seed * 0.15));
        const fl = gust * (0.5 + 0.5 * Math.sin(t * 9 + p.seed * 20)) * 0.9;
        city.pose(i, paste, halo * (1 + 0.35 * snare), fl);
      });
      city.done(t);
      let k = 0; while (k < keys.length - 1 && t >= keys[k + 1][0]) k++;
      const [, pos, tgt, fov] = keys[k];
      ctx.cam.want(pos, tgt, fov, k === 2 ? 5 : 1.3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.3;
      ctx.lightAtCamera(2, 6, 2);
      ctx.bg = COL('#05060c'); ctx.fog = 0.016;
      g.visible = info.out <= 0;
    },
  };
}

// ---- ref1 (and ref3 big): the music box of his childhood; its pins drawn huge on the dark
function boxScene(big) {
  return (ctx, span) => {
    const { looks, beat } = ctx;
    const g = new THREE.Group();
    const mb = musicBox(ctx); g.add(mb.group);
    if (big) { mb.group.scale.setScalar(7); mb.group.position.set(0, -9.6, -15); mb.group.rotation.set(0.32, 0, 0); }
    else { mb.group.scale.setScalar(1.35); mb.group.position.set(0, -3.5, -3.2); mb.group.rotation.set(0.25, 0.35, 0); }
    // the echo: the cylinder's pins as a slow field of lights on the far dark
    const NE = 140, echo = inst(geo.sphere(0.07, 8), looks.basic(big ? '#ffe0a0' : '#5c4a6a'), NE); g.add(echo);
    const notes = notesIn(ctx, big ? 'glock' : 'celesta', span.t0 - 3, span.t1 + 8).concat(big ? notesIn(ctx, 'celesta', span.t0 - 3, span.t1 + 8) : []).sort((a, b) => a.t - b.t);
    const goods = ctx.song.words.filter(w => w.t >= span.t0 && w.t < span.t1 + 1 && /^good/i.test(w.text));
    const sax = big ? null : notesIn(ctx, 'sax', span.t0, span.t1 + 8);
    return {
      group: g,
      update(t, info) {
        const f = fio(info), bt = beat.beat(t);
        const waltz = Math.sin((bt - 112) / 6 * Math.PI * 2);
        let good = 0; for (const w of goods) good = Math.max(good, smooth(w.t - 0.05, w.t + 0.2, t) * (1 - smooth(w.end, w.end + 1.2, t)));
        const close = big ? 0 : smooth(span.t1 - 6, span.t1 - 0.5, t);
        const ang = (t - span.t0) * 0.55;
        mb.play(t, notes, ang, (1 - close) * easeOut(clamp((t - span.t0) / 1.5)), 0.25 + 0.9 * good, big ? 1.2 : 1.6);
        mb.group.rotation.z = waltz * 0.035;
        const R = 14, cx = 0, cy = big ? 4 : 3.5, z = -22;
        for (let i = 0; i < NE; i++) {
          const a = hash(i * 7.31) * Math.PI * 2 + ang, col = i % 18;
          const y = cy + Math.cos(a) * R * 0.45, d = Math.sin(a);
          if (d < -0.2) { echo.hide(i); continue; }
          const s = (big ? 2.2 : 1.6) * (0.5 + 0.5 * d) * f;
          echo.put(i, cx - 15 + col * 1.76, y, z - (1 - d) * 3, 0, 0, 0, s);
        }
        echo.done();
        g.visible = f > 0.01;
        ctx.light.set(2.5, 2 + 3 * good, big ? 2 : 1);
        ctx.bg = COL(big ? '#0a0709' : '#050406');
        if (sax) { const s = ctx.music.env('sax', t, 0.8); ctx.bg = COL('#050406').lerp(COL('#120c10'), s * 0.6); }
      },
    };
  };
}

// ---- v2 (Vera): blue hour. A girl with her hair cut short stands still before a saint with her own face.
// Everything else keeps moving: the train on the viaduct at motorik pace.
function blueHour(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group();
  const wall = brickWall(ctx, 'tenebrism#brick', 40, 9, 5); wall.position.set(0, -3.6, -12); g.add(wall);
  const ground = new THREE.Mesh(geo.plane(70, 24), looks.basic('#0c1424')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -3.6, -2); g.add(ground);
  const via = new THREE.Mesh(geo.box(80, 0.6, 1.2), looks.basic('#0a1120')); via.position.set(0, 7.2, -13); g.add(via);
  const NW = 36, wins = inst(geo.plane(0.7, 0.5), looks.basic('#ffd89a'), NW); g.add(wins);
  const cars = inst(geo.rbox(7.6, 1.4, 1, 0.2), looks.basic('#0d1426'), 3); g.add(cars);
  // the bakery: a shopfront whose windows come on one per line of hers
  const shop = new THREE.Mesh(geo.box(6, 3.4, 0.3), looks.basic('#0b0f1a')); shop.position.set(-11, -1.9, -11.7); g.add(shop);
  const panes = [0, 1, 2, 3].map(i => { const p = new THREE.Mesh(geo.plane(1.15, 1.6), looks.basic('#ffbf6a')); p.position.set(-12.9 + i * 1.3, -1.6, -11.5); g.add(p); return p; });
  // the saint with her face, and the girl
  const poster = makePoster(ctx, 'risograph#poster', 'robe', { arch: false }); poster.group.scale.setScalar(2.4); poster.group.position.set(5.2, 2.6, -11.94); g.add(poster.group);
  const hair = new THREE.Mesh(geo.sphere(1, 20), looks.basic('#17121b')); hair.scale.set(0.115, 0.07, 0.04); hair.position.set(0, 0.36, 0.005); poster.fig.add(hair);
  const girl = new THREE.Group(); girl.position.set(2.2, -3.6, -8.8); girl.scale.setScalar(1.35); g.add(girl);
  const sil = looks.basic('#070a14');
  const body = new THREE.Mesh(geo.capsule(0.3, 1.05), sil); body.position.y = 0.95; girl.add(body);
  const gh = new THREE.Mesh(geo.sphere(0.24, 20), sil); gh.position.y = 2.05; girl.add(gh);
  const cut = new THREE.Mesh(geo.sphere(0.27, 20), sil); cut.scale.set(1, 0.6, 1); cut.position.y = 2.16; girl.add(cut);
  const ghalo = new THREE.Mesh(geo.ring(0.34, 0.42, 48), looks.basic('#ffc45a')); ghalo.position.set(0, 2.08, -0.25); girl.add(ghalo);
  const lines = voiceLines(ctx, 'vera', span.t0, span.t1);
  const knew = (ctx.song.voices.find(v => v.who === 'vera')?.words || []).find(w => w.t >= span.t0 && w.t < span.t1 && /^knew/i.test(w.text));
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      // the train: three lit cars, window per eighth, at a constant motorik speed
      const tx = ((t - span.t0) * 9) % 90 - 45;
      for (let c = 0; c < 3; c++) cars.put(c, tx - c * 8, 7.9, -12.6);
      cars.done();
      for (let i = 0; i < NW; i++) { const c = Math.floor(i / 12), j = i % 12; wins.put(i, tx - c * 8 - 3.3 + j * 0.6, 8.0, -12.08); }
      wins.done();
      panes.forEach((p, i) => { const k = lines[i] ? smooth(lines[i].t, lines[i].t + 1.2, t) : 0; p.visible = k > 0.01; p.scale.set(1, Math.max(0.001, k), 1); });
      const hk = knew ? smooth(knew.t, knew.t + 1.0, t) : 0;
      ghalo.visible = hk > 0.01; ghalo.scale.setScalar(Math.max(0.001, easeOut(hk)));
      poster.halo.scale.setScalar(0.165 * (1 + 0.4 * hk + 0.25 * music.env('harp', t, 0.4)));
      g.visible = f > 0.01;
      g.position.y = -(1 - f) * 0.3;
      ctx.light.set(6, 6, -4);
      ctx.bg = COL('#0f1d38').lerp(COL('#16284a'), smooth(span.t0, span.t1, t));
      ctx.fog = 0.03;
    },
  };
}

// ---- pre2 (and the last stretch): the dragon he pasted on the station wall; it blinks; it glints
function stationScene(last) {
  return (ctx, span) => {
    const { looks, beat } = ctx;
    const st = stationWall(ctx);
    const g = st.group;
    const blinkW = last ? null : wordAt(ctx, 'blinks', span.t0, span.t1);
    const glintW = last ? null : wordAt(ctx, 'glint', span.t0, span.t1);
    const box = last ? notesIn(ctx, 'celesta', span.t0, span.t1) : [];
    const bells = last ? notesIn(ctx, 'bells', span.t0 - 0.5, span.t1) : [];
    const lastBlink = box.length ? box[box.length - 1].t : span.t0 + 5;
    return {
      group: g,
      update(t, info) {
        const f = fio(info);
        let blink = 0, glint = 0, shown;
        if (last) {
          shown = 1 - smooth(span.t0 + 2, span.t1 - 3, t) * 0.6;
          blink = Math.max(pulseW(t, lastBlink, 0.35), smooth(span.t1 - 3.5, span.t1 - 1.5, t));
          glint = Math.exp(-Math.max(0, t - lastBlink) / 0.6) * (t > lastBlink ? 1 : 0);
          const k = clamp((t - span.t0) / (span.t1 - span.t0));
          ctx.cam.want(V(lerp(9, 4, k), lerp(2.4, 1, k), lerp(1.5, 9, k)), V(lerp(13, 6, k), 2.4, -10), lerp(34, 50, k), 1.2);
          if (info.k < 0.05) ctx.cam.cut();
          let toll = 0; for (const b of bells) toll = Math.max(toll, Math.exp(-Math.max(0, t - b.t) / 0.9) * (t >= b.t ? 1 : 0));
          ctx.post.dim = Math.max(ctx.post.dim, smooth(span.t1 - 4, span.t1, t));
          ctx.light.set(12, 3 + toll, -6);
          ctx.bg = COL('#040406').lerp(COL('#140f0c'), toll * 0.5);
        } else {
          shown = smooth(span.t0, span.t0 + (span.t1 - span.t0) * 0.55, t);
          if (blinkW) blink = pulseW(t, blinkW.t + 0.1, 0.32);
          if (glintW) glint = smooth(glintW.t - 0.05, glintW.t + 0.1, t) * Math.exp(-Math.max(0, t - glintW.t - 0.1) / 0.9);
          glint = Math.max(glint, ctx.music.env('sparkle', t, 0.25) * 0.6);
          ctx.light.set(11, 4, -5);
          ctx.bg = COL('#050507');
        }
        st.pose(t, shown, blink, glint);
        g.visible = f > 0.01;
        g.position.z = (1 - f) * -3;
        ctx.fog = 0.02;
        void beat;
      },
    };
  };
}
const pulseW = (t, at, w) => { const x = (t - at) / w; return x < 0 || x > 1 ? 0 : Math.sin(x * Math.PI); };

// ---- c2: rain on a wall of saints. While Vera sings alone the rain stops in the air. Then the brick shows through.
function rainWash(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const wall = brickWall(ctx, 'tenebrism#brick', 34, 11, 7); wall.position.set(0, -3.6, -9); g.add(wall);
  const ground = new THREE.Mesh(geo.plane(60, 20), looks.basic('#080a10')); ground.rotation.x = -Math.PI / 2; ground.position.y = -3.6; g.add(ground);
  const kinds = ['open', 'robe', 'dress', 'kid', 'robe'];
  const P = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
    const p = makePoster(ctx, (r + c) % 2 ? 'cmyk-rosette#poster' : 'risograph#poster', kinds[(c + r * 2) % 5]);
    p.group.scale.setScalar(2.1); p.group.position.set(-8.6 + c * 4.3, r ? 1.4 : 5.6, -8.96); g.add(p.group);
    P.push({ ...p, seed: hash(r * 9 + c * 2.7) });
  }
  const streaks = inst(geo.box(0.05, 1, 0.01), looks.basic('#cfc6b0'), 30); g.add(streaks);
  const rain = rainField(ctx, 520, { x0: -15, x1: 15, y0: -3.6, y1: 9.5, z0: -8.6, z1: -3.2 });
  g.add(rain.mesh);
  const freeze = voiceLines(ctx, 'vera', span.t0, span.t1).filter(l => !l.duet && !leadLines(ctx, l.t - 0.3, l.t + 0.3).length).map(l => [l.t, l.end + 0.3]);
  const lines = leadLines(ctx, span.t0, span.t1);
  const washL = lines.find(l => /^one good rain/i.test(l.text)) || { t: span.t0 + 8, end: span.t0 + 11.5 };
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      let te = t, frozen = 0;
      for (const [a, b] of freeze) { te -= clamp(t - a, 0, b - a); frozen = Math.max(frozen, smooth(a - 0.15, a + 0.1, t) * (1 - smooth(b - 0.1, b + 0.2, t))); }
      const wash = smooth(washL.t + 0.4, washL.end + 1.8, t);
      rain.update(te, 15, 0.05, lerp(0.55, 0.1, frozen) * (1 + 0.3 * wash), Math.floor(lerp(260, 520, wash)));
      P.forEach((p, i) => {
        const w = clamp(wash * 1.6 - p.seed * 0.6);
        p.body.position.y = -0.75 - easeIn(w) * 1.6;
        p.body.scale.y = Math.max(0.001, 1 - easeIn(w));
        p.group.visible = w < 1;
        p.halo.position.y = headY('robe') - easeIn(w) * 0.8;
      });
      for (let i = 0; i < 30; i++) {
        const p = P[i % 10], k = clamp(wash * 1.4 - (i % 3) * 0.12);
        if (k < 0.05) { streaks.hide(i); continue; }
        streaks.put(i, p.group.position.x + (hash(i * 1.7) - 0.5) * 1.8, p.group.position.y - 1.6 - k * 1.4, -8.92, 0, 0, 0, 1, 0.4 + k * 2.6, 1);
      }
      streaks.done();
      g.visible = f > 0.01;
      const snare = beat.env('snare', t, 0.2) * (1 - frozen);
      ctx.light.set(-6, 8 + snare, -2);
      ctx.bg = COL('#06080e').lerp(COL('#0d1422'), frozen);
      ctx.fog = 0.02;
    },
  };
}

// ---- ref2: the paper church; three bells for three "so good"s
function bellGeo() {
  return keep('s5bell', () => {
    const p = [[0, 1.05], [0.18, 1.02], [0.32, 0.9], [0.4, 0.6], [0.46, 0.3], [0.6, 0.06], [0.66, 0], [0.62, -0.03], [0, -0.03]].map(([x, y]) => new THREE.Vector2(x, y - 1));
    return new THREE.LatheGeometry(p, 28);
  });
}
function bells(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.z = -13;
  const paper = 'tenebrism#city';
  const main = looks.mesh(geo.box(8.5, 10, 0.2), paper); main.position.set(0, 1.4, -0.3); g.add(main);
  const archM = new THREE.Mesh(geo.arch(8, 0.12), looks.basic('#d8ccb0')); archM.position.set(0, 6.4, 0); g.add(archM);
  const door = new THREE.Mesh(geo.arch(2.6, 0.08), looks.basic('#d8ccb0')); door.position.set(0, -1.2, 0.05); g.add(door);
  const rose = new THREE.Group(); rose.position.set(0, 3.6, 0.1); g.add(rose);
  rose.add(looks.mesh(geo.cyl(1.5, 1.5, 0.1, 40), 'stained-glass#rose').rotateX(Math.PI / 2));
  const towers = [-1, 1].map(s => {
    const tw = looks.mesh(geo.box(3.4, 14, 0.2), paper); tw.position.set(s * 7, 2.6, -0.5); g.add(tw);
    const sp = new THREE.Mesh(geo.cone(2.0, 3.2, 4), looks.basic('#d8ccb0')); sp.position.set(s * 7, 11.2, -0.5); sp.rotation.y = Math.PI / 4; g.add(sp);
    const opening = new THREE.Mesh(geo.arch(2.4, 0.07), looks.basic('#d8ccb0')); opening.position.set(s * 7, 6.2, -0.35); g.add(opening);
    const bg = new THREE.Group(); bg.position.set(s * 7, 8.0, -0.2); g.add(bg);
    const bell = looks.mesh(bellGeo(), 'tenebrism#brass'); bell.scale.setScalar(1.5); bg.add(bell);
    return bg;
  });
  const steeple = new THREE.Group(); steeple.position.set(0, 7.8, 0); g.add(steeple);
  const cbell = looks.mesh(bellGeo(), 'tenebrism#brass'); cbell.scale.setScalar(1.1); steeple.add(cbell);
  const strikes = notesIn(ctx, 'bells', span.t0 - 1, span.t1 + 1);
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      const sw = [0, 0, 0];
      strikes.forEach((n, i) => { if (t >= n.t) { const a = t - n.t; sw[i % 3] += Math.exp(-a / 1.6) * Math.sin(a * 3.6) * 0.45; } });
      towers[0].rotation.z = sw[0]; towers[1].rotation.z = sw[1]; steeple.rotation.z = sw[2];
      rose.rotation.z = t * 0.05;
      g.visible = f > 0.01;
      g.position.y = -(1 - f) * 1.5 - 1.2;
      ctx.light.set(0, 6, 4);
      ctx.bg = COL('#08070c');
      ctx.fog = 0.012;
    },
  };
}

// ---- stretch 2 · solo: the wall at speed, a poster every few steps, the feedback guitar drawn in one unbroken line
function heroesWall(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group();
  const NPN = 26, panels = inst(geo.box(3.96, 4.6, 0.4), looks.mat('tenebrism#brick'), NPN); g.add(panels);
  const NP = 70, posters = inst(geo.box(1, 1.4, 0.03), looks.mat('risograph#city'), NP); g.add(posters);
  const halos = inst(geo.ring(0.82, 1, 32), looks.basic('#ffc45a'), NP); g.add(halos);
  const figs = inst(robeGeo('open'), looks.basic('#17121b'), NP); g.add(figs);
  const NL = 14, lamps = inst(geo.sphere(0.18, 10), looks.basic('#ffc27a'), NL); g.add(lamps);
  const ground = new THREE.Mesh(geo.plane(40, 2000), looks.basic('#08090d')); ground.rotation.x = -Math.PI / 2; ground.rotation.z = Math.PI / 2; g.add(ground);
  const SEG = 140, rib = new THREE.BufferGeometry();
  const rp = new Float32Array((SEG + 1) * 2 * 3); rib.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const idx = []; for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } rib.setIndex(idx);
  const line = new THREE.Mesh(rib, looks.basic('#fff0c4', { side: THREE.DoubleSide })); line.frustumCulled = false; g.add(line);
  const screams = notesIn(ctx, 'morphbass4', span.t0, span.t1);
  const stopAt = beat.time(286);
  const speed = 9;
  const X = t => { const a = Math.max(0, t - span.t0), b = Math.max(0, t - stopAt); return -speed * a + speed * 0.5 * b * b / Math.max(0.2, span.t1 - stopAt) * 0 + (b > 0 ? speed * (b - Math.min(b, 1.5) ** 2 / 3) : 0); };
  const r = music.range('eguitar');
  return {
    group: g,
    update(t, info) {
      const x = X(t), k0 = Math.floor(-x / 4);
      for (let i = 0; i < NPN; i++) { const k = k0 - 6 + i; panels.put(i, -k * 4, 2.3, -2.2); }
      panels.done();
      let scr = 0; for (const n of screams) if (t >= n.t) scr = Math.max(scr, Math.exp(-(t - n.t) / 0.25));
      const p0 = Math.floor(-x / 1.45);
      for (let i = 0; i < NP; i++) {
        const k = p0 - 12 + i, h = hash(k * 1.37);
        if (h < 0.18) { posters.hide(i); halos.hide(i); figs.hide(i); continue; }
        const px = -k * 1.45, py = 2.3 + (hash(k * 2.9) - 0.5) * 1.6, rz = (hash(k * 5.1) - 0.5) * 0.12;
        const s = 1 + 0.35 * scr * (k % 3 === 0 ? 1 : 0);
        posters.put(i, px, py, -1.98, 0, 0, rz, s, s, 1);
        figs.put(i, px, py - 0.05 * s, -1.96, 0, 0, rz, s, s, 1);
        halos.put(i, px, py + 0.3 * s, -1.962, 0, 0, rz, 0.17 * s);
      }
      posters.done(); halos.done(); figs.done();
      for (let i = 0; i < NL; i++) { const k = Math.floor(-x / 7) - 3 + i; lamps.put(i, -k * 7, 5.2, -0.4); }
      lamps.done();
      // the feedback guitar: one unbroken line along the top of the wall, its height the pitch, drawn where we were
      for (let i = 0; i <= SEG; i++) {
        const tau = t - (SEG - i) * 0.04;
        const n = tau > span.t0 ? music.sounding('eguitar', tau)[0] : null;
        const lx = X(tau) - 9;
        const ly = n ? 4.9 + (n.midi - r.lo) / Math.max(1, r.hi - r.lo) * 2.2 : 4.9;
        const th = n ? 0.05 + 0.05 * Math.exp(-(tau - n.t) / 0.8) : 0;
        rp.set([lx, ly - th, -1.6, lx, ly + th, -1.6], i * 6);
      }
      rib.attributes.position.needsUpdate = true;
      const kick = beat.env('kick', t, 0.08);
      ctx.cam.want(V(x + 0.6, 1.5 + kick * 0.04, 3.4), V(x - 7, 2.6, -2.2), 54, 8);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.lightAtCamera(0.5, 3, 5);
      ctx.post.zoom = 0.25 * (1 - smooth(stopAt, span.t1, t));
      ctx.post.flash = scr * 0.08;
      ctx.bg = COL('#06060b'); ctx.fog = 0.04;
      const bOut = smooth(span.t1 - 1.2, span.t1 + 0.3, t);
      ctx.post.dim = Math.max(ctx.post.dim, bOut * 0.5);
    },
    dispose() { rib.dispose(); },
  };
}

// ---- the Turn: the wordless requiem. No beat. The big saint melts in the rain; a candle rises for every chord and stays.
function requiem(ctx, span) {
  const { looks, music } = ctx;
  const g = new THREE.Group(); g.position.set(0, 1.4, -10);
  const W = 7, H = 10;
  const pg = new THREE.PlaneGeometry(W, H, 30, 44);
  const meltP = meltSheet(pg, H / 2, H, 3.1, 1.3);
  const paper = new THREE.Mesh(pg, looks.mat('watercolor#saint')); g.add(paper);
  const rg = new THREE.ShapeGeometry(robeGeo('robe').parameters.shapes, 24); rg.scale(H / 1.5, H / 1.5, 1);
  const meltR = meltSheet(rg, 0.2 * H / 1.5, H * 0.5, 3.1, 1.3);
  const robe = new THREE.Mesh(rg, looks.basic('#1a1628')); robe.position.z = 0.03; g.add(robe);
  const head = new THREE.Mesh(circleGeo(), looks.basic('#1a1628')); head.scale.setScalar(0.1 * H / 1.5); head.position.set(0, 0.3 * H / 1.5, 0.03); g.add(head);
  const halo = looks.mesh(geo.torus(1.0, 0.09, 64, 10), 'stained-glass'); halo.position.set(0, 0.3 * H / 1.5, 0.05); g.add(halo);
  const ND = 70, drips = inst(geo.sphere(0.09, 8), glow(ctx, '#bdb4d6', 0.6), ND); g.add(drips);
  const rain = rainField(ctx, 300, { x0: -13, x1: 13, y0: -4, y1: 10, z0: -9, z1: -4 }, '#a9b6d6', 0.22); rain.mesh.position.y = 0; ctx.root && null;
  const outer = new THREE.Group(); outer.add(g); outer.add(rain.mesh);
  // candles: one per chord of the requiem, rising and then perfectly still
  const chords = unique(notesIn(ctx, 'mellotron', span.t0 - 0.1, span.t1).map(n => n.t));
  const NC = chords.length;
  const cbody = inst(geo.cyl(0.1, 0.1, 1, 12), looks.basic('#e9e1cc'), Math.max(1, NC)); outer.add(cbody);
  const flames = inst(geo.cone(0.07, 0.26, 10), looks.basic('#ffcf6e'), Math.max(1, NC)); outer.add(flames);
  const halosC = inst(geo.sphere(0.3, 12), glow(ctx, '#ffb84a', 0.18), Math.max(1, NC)); outer.add(halosC);
  const cx = i => (i - (NC - 1) / 2) * 1.55;
  return {
    group: outer,
    update(t, info) {
      const u = clamp((t - span.t0) / (span.t1 - span.t0));
      const tape = ctx.tape;
      const m = clamp(smooth(0.05, 1, u) * 1.1 + tape.lofi * 0.4) * 3.2 + (1 - Math.min(1, tape.speed)) * 2;
      meltP(m, t); meltR(m, t);
      pg.computeVertexNormals();
      head.position.y = 0.3 * H / 1.5 - m * 0.25; halo.position.y = head.position.y;
      halo.rotation.z = t * 0.1; halo.scale.set(1, Math.max(0.2, 1 - m * 0.06), 1);
      for (let i = 0; i < ND; i++) {
        const s = hash(i * 2.3), ph = ((t * (0.18 + 0.12 * s) + hash(i * 4.1)) % 1);
        if (m < 0.2 + s * 1.5) { drips.hide(i); continue; }
        const x = (s - 0.5) * W * 0.95;
        drips.put(i, x, -H / 2 - m * 1.2 - ph * 7, 0.05, 0, 0, 0, 0.7 + s, 1.6 + ph * 1.5, 0.7 + s);
      }
      drips.done();
      rain.update(t - span.t0, 2.2 + 1.5 * u, 0.02, 1.4, Math.floor(120 + 180 * u));
      chords.forEach((c, i) => {
        const k = easeOut(clamp((t - c) / 2.2));
        if (k <= 0) { cbody.hide(i); flames.hide(i); halosC.hide(i); return; }
        const h = 0.8 + hash(i * 3.3) * 1.4, y = -4 + h / 2 + (1 - k) * -1.2;
        cbody.put(i, cx(i), y - 1, -5.5, 0, 0, 0, 1, h * k, 1);
        flames.put(i, cx(i), y - 1 + h * k / 2 + 0.16, -5.5, 0, 0, 0, k);
        halosC.put(i, cx(i), y - 1 + h * k / 2 + 0.2, -5.5, 0, 0, 0, k * (1 + 0.3 * music.env('mellotron', t, 1.5)));
      });
      cbody.done(); flames.done(); halosC.done();
      const f = fio(info);
      outer.visible = f > 0.01;
      ctx.light.set(Math.sin(t * 0.2) * 4, 5, -2);
      ctx.bg = COL('#07070d').lerp(COL('#0e0c16'), u);
      ctx.fog = 0.018;
    },
    dispose() { pg.dispose(); rg.dispose(); },
  };
}

// ---- v3: paste on the sleeves, breath on the hands (almost nothing); then his own front door, the poster at eye height
function frontDoor(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 40, breath = inst(geo.sphere(0.3, 12), glow(ctx, '#cdd6ea', 0.05), N); g.add(breath);
  const ND = 6, drips = inst(geo.sphere(0.05, 8), looks.basic('#e6dfcc'), ND); g.add(drips);
  const house = new THREE.Group(); house.position.set(0, -3.6, -9); g.add(house);
  const facade = new THREE.Mesh(geo.box(14, 9, 0.3), looks.basic('#0c0c12')); facade.position.set(0, 4.5, -0.3); house.add(facade);
  const d = door(looks, 'tenebrism#box', 1.9, 3.8, 0.18, true); house.add(d.group);
  const step = new THREE.Mesh(geo.box(3, 0.25, 1.2), looks.basic('#15151b')); step.position.set(0, 0.12, 0.5); house.add(step);
  const bulb = new THREE.Mesh(geo.sphere(0.13, 12), looks.basic('#ffd38a')); bulb.position.set(0, 4.3, 0.3); house.add(bulb);
  const pool = new THREE.Mesh(circleGeo(), glow(ctx, '#ffb257', 0.1)); pool.rotation.x = -Math.PI / 2; pool.scale.setScalar(2.4); pool.position.set(0, 0.26, 0.9); house.add(pool);
  const poster = makePoster(ctx, 'cmyk-rosette#poster', 'open'); poster.group.scale.setScalar(0.9); poster.group.position.set(0, 2.6, 0.08); house.add(poster.group);
  const kicks = drumsIn(ctx, 'kick', span.t0, span.t1).filter((k, i, a) => i === 0 || k - a[i - 1] > 0.6);
  const blow = wordAt(ctx, 'blow', span.t0, span.t1);
  const lines = leadLines(ctx, span.t0, span.t1);
  const doorAt = lines[2]?.t ?? span.t0 + 8;
  return {
    group: g,
    update(t, info) {
      const f = fio(info), q = ctx.quiet, al = ctx.almost;
      // breath: a small puff on every heartbeat, a long one on "blow"
      let s = 0;
      const nk = passed(kicks, t);
      for (let i = Math.max(0, nk - 3); i < nk && s < N; i++) {
        const age = t - kicks[i];
        for (let j = 0; j < 6 && s < N; j++) breath.put(s++, -0.6 + Math.sin(j * 2 + i) * 0.15 + age * 0.25, -2.2 + age * 0.9 + j * 0.08, -2.2, 0, 0, 0, (0.4 + age * 1.3) * (1 - smooth(1.2, 2.2, age)));
      }
      if (blow && t > blow.t) { const age = t - blow.t; for (let j = 0; j < 14 && s < N; j++) breath.put(s++, -0.4 + j * 0.12 + age * 0.4, -2.0 + age * 0.6 + Math.sin(j) * 0.2, -2.4, 0, 0, 0, (0.6 + age * 1.6) * (1 - smooth(2, 3.5, age))); }
      for (; s < N; s++) breath.hide(s);
      breath.done();
      for (let i = 0; i < ND; i++) { const ph = ((t * 0.12 + hash(i * 3.3)) % 1); drips.put(i, -5 + i * 2 + hash(i) * 1.2, 4.5 - ph * 9, -4, 0, 0, 0, 1, 1.8, 1); }
      drips.done();
      breath.visible = f > 0.01; drips.visible = f > 0.01 && (1 - smooth(doorAt - 1, doorAt, t)) > 0.01;
      const dk = smooth(doorAt - 0.6, doorAt + 1.4, t) * (1 - q);
      house.visible = dk > 0.01;
      house.scale.setScalar(Math.max(0.001, dk));
      // the almost line: everything holds; only the poster on his own door is lit
      bulb.scale.setScalar(1 + 0.4 * al);
      d.panel.rotation.y = 0;
      poster.halo.scale.setScalar(0.165 * (1 + 0.5 * al));
      ctx.light.set(lerp(1.5, 0.3, al), lerp(2.5, 0.2, al), lerp(-5, -6.5, al));
      ctx.bg = COL('#050507').multiplyScalar(1 - 0.6 * al);
      void beat;
    },
  };
}

// ---- pre3: the walls nobody has blessed rise out of the dark; the bucket's still warm
function blankWalls(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 24, walls = inst(geo.box(4.4, 3.4, 0.4), looks.mat('tenebrism#city'), N); g.add(walls);
  const blanks = inst(geo.plane(1.2, 1.7), looks.basic('#26232e'), N); g.add(blanks);
  const ground = new THREE.Mesh(geo.plane(80, 40), looks.basic('#07080c')); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -3.6, -14); g.add(ground);
  const pail = bucket(ctx, 1.4); pail.group.position.set(8.4, -3.6, -5); g.add(pail.group);
  const W = Array.from({ length: N }, (_, i) => ({ x: ((i % 6) - 2.5) * 5.4 + (Math.floor(i / 6) % 2) * 2.7, z: -8 - Math.floor(i / 6) * 5.5, at: beat.time(384 + 16 * (i / N) ** 0.8 * 0.95), s: hash(i * 2.9) }));
  return {
    group: g,
    update(t, info) {
      const f = fio(info), snare = beat.env('snare', t, 0.12);
      W.forEach((w, i) => {
        const k = clamp((t - w.at) / 0.45);
        if (k <= 0) { walls.hide(i); blanks.hide(i); return; }
        const y = -3.6 + 1.7 - (1 - backOut(k, 1.5)) * 3.4;
        walls.put(i, w.x, y, w.z);
        blanks.put(i, w.x + (w.s - 0.5) * 1.4, y + 0.1, w.z + 0.21, 0, 0, 0, 1, 1 + 0.05 * snare, 1);
      });
      walls.done(); blanks.done();
      const build = clamp((t - span.t0) / (span.t1 - span.t0));
      pail.update(t, 0.6 + 1.4 * build);
      g.visible = f > 0.01;
      ctx.light.set(lerp(-8, 8, build), 5 + 3 * build, -2);
      ctx.bg = COL('#06060a');
      ctx.fog = 0.025;
    },
  };
}

// ---- cf1: we come off in strips. Every poster is six strips; each clap takes one; the third line takes them all.
function strips(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const wall = brickWall(ctx, 'tenebrism#brick', 34, 11, 9); wall.position.set(0, -3.6, -9); g.add(wall);
  const PX = [-7.5, -2.5, 2.5, 7.5], PY = [5.8, 1.4], SW = 2.3 / 6, PH = 3.3;
  const N = PX.length * PY.length * 6;
  const S = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) for (let j = 0; j < 6; j++) S.push({ x: PX[c] - 1.15 + SW * (j + 0.5), y: PY[r] - PH / 2, p: r * 4 + c, j, s: hash(S.length * 1.93 + 0.4) });
  const meshes = [inst(geo.box(SW - 0.01, PH, 0.02), looks.mat('risograph#poster'), N), inst(geo.box(SW - 0.01, PH, 0.02), looks.mat('cmyk-rosette#poster'), N)];
  meshes.forEach(m => g.add(m));
  const halos = inst(geo.ring(0.82, 1, 32), looks.basic('#ffc45a'), 8); g.add(halos);
  const rain = rainField(ctx, 380, { x0: -16, x1: 14, y0: -3.6, y1: 9.5, z0: -8.6, z1: -3.5 }, '#a8bbe0', 0.28); g.add(rain.mesh);
  // the order the strips come off: one per clap through lines 1-2, the rest during line 3 ("we come off in strips")
  const claps = drumsIn(ctx, 'clap', span.t0, span.t1);
  const lines = leadLines(ctx, span.t0, span.t1);
  const big = lines.find(l => /^we come off/i.test(l.text)) || { t: span.t0 + 8, end: span.t0 + 11.5 };
  const order = S.map((_, i) => i).sort((a, b) => S[a].s - S[b].s);
  const off = new Array(N).fill(Infinity);
  let ci = 0;
  order.forEach((i, k) => {
    if (k < 10 && ci < claps.length && claps[ci] < big.t) off[i] = claps[ci++];
    else off[i] = big.t + 0.2 + (k - 10) / Math.max(1, N - 10) * (big.end - big.t + 2.5);
  });
  return {
    group: g,
    update(t, info) {
      const f = fio(info);
      S.forEach((s, i) => {
        const a = t - off[i], m = meshes[s.p % 2], o = meshes[1 - s.p % 2];
        o.hide(i);
        if (a < 0) { m.put(i, s.x, s.y, -8.95); return; }
        const fly = a;
        const x = s.x + fly * (4 + 5 * s.s) + Math.sin(fly * 2 + s.s * 9) * 0.8;
        const y = s.y + fly * (2.5 + 2 * s.s) - fly * fly * 0.4;
        if (fly > 4.5) { m.hide(i); return; }
        m.put(i, x, y, -8.95 + fly * 1.2, fly * (2 + 3 * s.s), fly * (1 + s.s), fly * (3 * s.s - 1.5), 1, Math.max(0.001, 1 - fly * 0.08), 1);
      });
      meshes.forEach(m => m.done());
      for (let p = 0; p < 8; p++) {
        const r = Math.floor(p / 4), c = p % 4;
        let left = 0; for (let j = 0; j < 6; j++) if (t < off[(r * 4 + c) * 6 + j]) left++;
        if (left === 0) { halos.hide(p); continue; }
        halos.put(p, PX[c], PY[r] - 0.95, -8.9, 0, 0, 0, 0.42 * (0.4 + 0.6 * left / 6));
      }
      halos.done();
      rain.update(t, 16, -0.25, 0.55);
      g.visible = f > 0.01;
      const clap = beat.env('clap', t, 0.2);
      ctx.light.set(-7, 6 + 2 * clap, 0);
      ctx.bg = COL('#06070c');
      ctx.fog = 0.015;
    },
  };
}

// ---- cf2: one colossal saint, gold on the front; it turns, and the back is glue
function goldBack(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, 2.2, -17);
  const turn = new THREE.Group(); g.add(turn);
  const W = 9, H = 13;
  const front = looks.mesh(geo.box(W, H, 0.06), 'stained-glass#giant'); turn.add(front);
  const back = looks.mesh(geo.plane(W, H), 'paper-layers#glue'); back.rotation.y = Math.PI; back.position.z = -0.05; turn.add(back);
  const fig = new THREE.Group(); fig.scale.setScalar(H / 1.5); fig.position.z = 0.05; turn.add(fig);
  const ink = looks.basic('#140f18');
  fig.add(new THREE.Mesh(robeGeo('open'), ink));
  const head = new THREE.Mesh(circleGeo(), ink); head.scale.setScalar(0.1); head.position.y = 0.3; fig.add(head);
  const halo = new THREE.Mesh(geo.ring(0.82, 1, 64), looks.basic('#ffcf6a')); halo.scale.setScalar(0.17); halo.position.set(0, 0.3, -0.003); fig.add(halo);
  const smear = inst(geo.plane(1, 1), looks.basic('#8d8676'), 14); smear.rotation.y = Math.PI; smear.position.z = -0.07; turn.add(smear);
  for (let i = 0; i < 14; i++) smear.put(i, (hash(i) - 0.5) * W * 0.8, (hash(i * 2.1) - 0.5) * H * 0.85, 0, 0, 0, (hash(i * 3) - 0.5) * 0.6, 1.4 + hash(i * 4) * 2.5, 0.12 + hash(i * 5) * 0.3, 1);
  smear.done();
  const NR = 16, rays = inst(geo.box(0.12, 30, 0.02), glow(ctx, '#ffd890', 0.08), NR); rays.position.set(0, 2, -2); g.add(rays);
  const lines = leadLines(ctx, span.t0, span.t1);
  const glueL = lines.find(l => /^gold on the front/i.test(l.text)) || { t: span.t0 + 8 };
  const acc = wordAt(ctx, 'accepted', span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const spin = easeInOut(clamp((t - glueL.t - 1.2) / 2.6));
      turn.rotation.y = spin * Math.PI + Math.sin(t * 0.4) * 0.04 * (1 - spin);
      const hero = acc ? smooth(acc.t - 0.1, acc.t + 0.2, t) * (1 - smooth(acc.end + 0.3, acc.end + 1.2, t)) : 0;
      halo.scale.setScalar(0.17 * (1 + 0.5 * hero));
      for (let i = 0; i < NR; i++) { const a = i / NR * Math.PI * 2 + t * 0.03; rays.put(i, 0, 0, 0, 0, 0, a, 1 + hero, 1, 1); }
      rays.done();
      rays.visible = spin < 0.6;
      const f = 1 - easeIn(info.out);
      g.visible = f > 0.01;
      if (info.k < 0.05) { ctx.cam.cut(); ctx.post.flash = 0.35; }
      ctx.post.flash = Math.max(ctx.post.flash, 0.4 * Math.exp(-info.k / 0.12));
      ctx.light.set(lerp(2, 0, spin), lerp(7, 2, spin), lerp(6, -25, spin));
      ctx.bg = COL('#08060a').lerp(COL('#12100e'), hero * 0.6);
      void beat;
    },
  };
}

// ---- stretch 4 · the drop-out: the small box again, far off; it slows; the lid comes down on the last "good"
function windDown(ctx, span) {
  const g = new THREE.Group();
  const mb = musicBox(ctx); mb.group.scale.setScalar(1.15); mb.group.position.set(0, -0.6, -2); mb.group.rotation.set(0.2, -0.5, 0); g.add(mb.group);
  const notes = notesIn(ctx, 'celesta', span.t0 - 3, span.t1).concat(notesIn(ctx, 'glock', span.t0 - 3, span.t1)).sort((a, b) => a.t - b.t);
  const good = ctx.song.voices.find(v => v.who === 'double')?.words.find(w => w.t >= span.t0 && /^good/i.test(w.text));
  const D = span.t1 - span.t0;
  return {
    group: g,
    update(t, info) {
      const k = clamp((t - span.t0) / D);
      const ang = 0.55 * D * (k - k * k + k * k * k / 3);         // the cylinder slows to a stop
      const gl = good ? smooth(good.t, good.t + 0.3, t) * (1 - smooth(good.end, good.end + 1.5, t)) : 0;
      mb.play(t, notes, ang, 1 - smooth(span.t1 - 2.2, span.t1 - 0.2, t), 0.15 + 0.8 * gl, 1.2);
      ctx.cam.want(V(1.2, 1.3, 4.6), V(0, -0.1, -2), 40, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(2, 2.5, 1);
      ctx.bg = COL('#040305');
    },
  };
}

// ---- outro: dawn over the city of saints; a gospel in glue; one wall at a time catches the low sun
function dawn(ctx, span) {
  const { looks } = ctx;
  const city = cityGrid(ctx, 'risograph#city');
  const g = city.group;
  const sun = new THREE.Mesh(geo.sphere(6, 32), looks.basic('#ffc27a')); g.add(sun);
  const corona = new THREE.Mesh(geo.sphere(9, 24), glow(ctx, '#ff9a4a', 0.16)); g.add(corona);
  return {
    group: g,
    update(t, info) {
      const u = clamp((t - span.t0) / (span.t1 - span.t0));
      const sy = lerp(-5, 7, easeOut(u));
      sun.position.set(70, sy, -110); corona.position.copy(sun.position);
      const reach = lerp(40, -40, smooth(0.05, 0.85, u));          // the sunlight crosses the city from the east
      city.P.forEach((p, i) => {
        const lit = smooth(reach + 6, reach - 2, p.x * 0.8 - p.z * 0.6);
        city.pose(i, 1, 0.15 + 0.95 * lit);
      });
      city.done(t);
      ctx.cam.want(V(lerp(-22, -14, u), lerp(2.6, 6.5, u), lerp(12, 9, u)), V(lerp(10, 14, u), lerp(1.5, 2.5, u), -30), 46, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.28;
      ctx.light.set(36, 6 + sy, -30);
      ctx.bg = COL('#0b0d18').lerp(COL('#2a1a1c'), smooth(0.1, 0.9, u));
      ctx.fog = 0.012;
      g.visible = info.out <= 0;
    },
  };
}

// ================================================================ the shader score
function shade(t, ctx) {
  const L = ctx.looks, b = ctx.beat, m = ctx.music, bt = b.beat(t), s = secAt(bt), kind = s.kind;
  const u = clamp((bt - s.b0) / (s.b1 - s.b0));
  const kick = b.env('kick', t, 0.09), snare = b.env('snare', t, 0.16), clap = b.env('clap', t, 0.22);
  const bass = m.env('morphbass', t, 0.35), box = m.env('celesta', t, 0.4), harp = m.env('harp', t, 0.3);
  const scream = m.env('morphbass4', t, 0.25), choir = m.env('mellotron', t, 1.2), bell = m.env('bells', t, 1.0);
  const fb = m.gate('eguitar', t, 0.3);
  const tp = ctx.tape;
  const waltz = 0.5 - 0.5 * Math.cos((bt - s.b0) / 6 * Math.PI * 2);
  const SG = L.P('stained-glass'), RI = L.P('risograph'), CM = L.P('cmyk-rosette'), TE = L.P('tenebrism'),
    WA = L.P('watercolor'), NE = L.P('neon-tube'), PA = L.P('paper-layers'), MO = L.P('mosaic-tiles'), FD = L.P('frozen-depths');
  ctx.bg = COL('#07080d');
  switch (kind) {
    case 'intro':
    case 'verse':     // cold, coarse, matte; the reese pulse breathes in the lamp light
      SG.set('uCells', 1.5).set('uGlow', 0.5 + 0.35 * bass + 0.5 * box).set('uSaturation', 0.6);
      RI.set('uMisreg', 1).set('uDensity', 0.75);
      CM.set('uCell', 12).set('uGain', 0.5);
      TE.set('uBeam', 0.32 + 0.12 * bass).set('uBounce', 0.3);
      WA.set('uWetness', 0.04).set('uEdge', 2.2);
      NE.set('uHalo', 0.5).set('uFlicker', 0.15).set('uTubeDim', 0.7).set('uFreqA', 0.8);
      PA.set('uLayers', 3).set('uShadow', 1.3);
      MO.set('uSize', 4).set('uTilt', 0.08);
      break;
    case 'pre': {     // the paper tightens: finer, brighter, more out of register as the chorus nears
      const tr = u * u;
      SG.set('uCells', lerp(1.6, 4.2, u)).set('uGlow', lerp(0.6, 1.2, u));
      RI.set('uMisreg', lerp(1, 7, tr) + 2 * tr * Math.sin(t * 23));
      CM.set('uCell', lerp(12, 5, u));
      TE.set('uBeam', lerp(0.35, 1.1, u));
      NE.set('uFlicker', lerp(0.15, 0.85, u)).set('uHalo', lerp(0.5, 1.4, u));
      PA.set('uLayers', lerp(3, 14, u));
      MO.set('uSize', lerp(4, 11, u));
      WA.set('uWetness', 0.08);
      break; }
    case 'chorus':
    case 'final': {   // fine and bright, pumping on the snare; the final chorus turns gold
      const gold = kind === 'final' ? 1 : 0;
      SG.set('uCells', 4.6).set('uGlow', 1.25 + 1.2 * snare).set('uSaturation', 1.3).set('uHue', gold * 0.08);
      RI.set('uMisreg', 2 + 6 * snare).set('uDensity', 1.4);
      CM.set('uCell', 4.5).set('uGain', 0.9 + 0.5 * snare);
      TE.set('uBeam', 1.1 + 0.3 * snare).set('uBounce', 0.9);
      WA.set('uWetness', 0.2).set('uBleed', 0.8);
      NE.set('uHalo', 1.4 + 1.0 * clap).set('uFreqA', 2.6).set('uFlicker', 0.2);
      PA.set('uLayers', 16).set('uShadow', 0.7);
      MO.set('uSize', 12).set('uTilt', 0.3 + 0.4 * snare).set('uGold', 0.12 + 0.18 * gold);
      break; }
    case 'refrain':   // warm and soft; everything sways on the 6/4 lilt; the music box rings in the glass
      SG.set('uCells', 2.6).set('uGlow', 0.8 + 0.5 * waltz + 0.6 * box + 0.4 * bell).set('uHue', 0.06);
      RI.set('uMisreg', 0.3).set('uDensity', 1.0);
      CM.set('uPale', 0.5).set('uCell', 8);
      TE.set('uBeam', 0.7).set('uBounce', 1.2);
      WA.set('uWetness', 0.12 + 0.12 * waltz);
      NE.set('uTubeDim', 0.5).set('uHalo', 0.8 + 0.6 * box);
      PA.set('uLayers', 8).set('uWobble', 0.2 + 0.6 * waltz);
      MO.set('uGold', 0.3).set('uSize', 7);
      break;
    case 'vera':      // blue hour and stillness: everything in perfect register; only the harp touches the glass
      SG.set('uCells', 2.2).set('uGlow', 0.65 + 0.4 * harp).set('uHue', 0.55);
      RI.set('uMisreg', 0).set('uDensity', 0.9);
      CM.set('uPale', 0.7).set('uCell', 9);
      TE.set('uBeam', 0.25);
      WA.set('uWetness', 0.02);
      NE.set('uFlicker', 0).set('uTubeDim', 0.5).set('uHalo', 0.6);
      PA.set('uLayers', 6).set('uWobble', 0);
      MO.set('uTilt', 0).set('uSize', 6);
      ctx.bg = COL('#0e1a33');
      break;
    case 'solo':      // the wall at speed: hard neon, everything out of register, the scream bass flashes
      SG.set('uGlow', 1.6 + 1.5 * scream).set('uCells', 3.5);
      RI.set('uMisreg', 9 + 3 * kick).set('uDensity', 1.5);
      CM.set('uCell', 3.5).set('uGain', 1.2);
      TE.set('uBeam', 1.4);
      NE.set('uFlicker', 1).set('uHalo', 1.6 + 0.8 * fb).set('uFreqA', 4);
      PA.set('uLayers', 20);
      MO.set('uSize', 16).set('uTilt', 0.6);
      break;
    case 'turn': {    // the melt: only here does everything run wet with the tape; leads thin, neon dies, ice cracks
      const wet = clamp(tp.lofi * 1.3 + 0.25 * u);
      WA.set('uWetness', lerp(0.12, 0.6, wet)).set('uBleed', 1).set('uEdge', 0.3).set('uGranulation', 1.3);
      SG.set('uLeadWidth', lerp(0.05, 0.012, wet)).set('uStreaks', 1).set('uCells', lerp(2.6, 1.1, u)).set('uGlow', lerp(1.0, 0.45, u) + 0.6 * choir);
      RI.set('uMisreg', 3 + 9 * wet + 2 * Math.sin(t * 0.7)).set('uMottle', 2);
      CM.set('uGain', 1.5).set('uCell', 14);
      TE.set('uEdge', 0.8).set('uBeam', 0.45 + 0.3 * choir);
      NE.set('uTubeDim', lerp(1, 0.08, u)).set('uFlicker', 0.9);
      PA.set('uWobble', 1).set('uLayers', 5);
      MO.set('uFlow', 3).set('uTilt', 0.05);
      FD.set('uCracks', 1.5).set('uGloss', 1.5);
      ctx.bg = COL('#08080e');
      break; }
    case 'small':     // after the Turn: the heartbeat; dim and coarse; the lamp at his door
      SG.set('uGlow', 0.45 + 0.25 * kick).set('uCells', 1.4);
      RI.set('uDensity', 0.5).set('uMisreg', 0.5);
      CM.set('uCell', 14).set('uPale', 0.3);
      TE.set('uBeam', 0.22).set('uBounce', 0.2 + 0.3 * kick);
      WA.set('uWetness', 0.3).set('uBleed', 0.4);
      NE.set('uTubeDim', 0.3).set('uFlicker', 0.05);
      PA.set('uLayers', 2);
      MO.set('uSize', 3);
      ctx.bg = COL('#050507');
      break;
    case 'outro': {   // dawn: warm, the neon switched off, the lamp beam widening into daylight
      SG.set('uHue', 0.08).set('uGlow', lerp(0.8, 1.4, u) + 0.4 * bell).set('uCells', 3);
      RI.set('uDensity', 1.2).set('uMisreg', lerp(1, 4, tp.lofi));
      CM.set('uPale', lerp(0, 0.4, u));
      TE.set('uBeam', lerp(0.4, 1.3, u));
      WA.set('uWetness', 0.1 + 0.4 * tp.lofi);
      NE.set('uTubeDim', lerp(0.8, 0.1, u)).set('uFlicker', 0.6 * (1 - u));
      PA.set('uLayers', lerp(12, 4, u));
      MO.set('uGold', 0.3);
      break; }
  }
  // Vera's ice never moves with the band: it only answers her own held notes (and cracks in the Turn)
  const vw = m.word('vera', t);
  const FV = L.P('frozen-depths#vera').color('uShallow', '#d8f2ff', 0.75).color('uDeep', '#7fb0d8', 0.7).set('uCracks', kind === 'turn' ? 1.5 : 0.4);
  if (vw && vw.end - vw.t > 0.8) { FD.set('uGloss', 1.0 + 0.5 * smooth(vw.t, vw.end, t)); FV.set('uGloss', 1.0 + 0.5 * smooth(vw.t, vw.end, t)); }
  // the variants the scenes wear
  L.P('tenebrism#brick').set('uBeam', kind === 'chorus' || kind === 'final' ? 0.9 : 0.5).set('uCrackle', 1.2).color('uFlesh', '#9a6a52', 0.7);
  L.P('tenebrism#city').set('uBeam', 1.2).color('uFlesh', '#6c5a62', 0.6);
  L.P('tenebrism#box').color('uFlesh', '#8a5532', 0.6).set('uBeam', 0.9);
  L.P('tenebrism#brass').color('uFlesh', '#f0c25a', 0.9).set('uBeam', 1.3).set('uBounce', 1.2);
  L.P('risograph#poster').set('uMisreg', kind === 'vera' ? 0 : kind === 'turn' ? 10 : 2.2).set('uDensity', 1.1);
  L.P('cmyk-rosette#poster').set('uCell', kind === 'chorus' ? 5 : 8);
  L.P('risograph#city').set('uDensity', 1.3).set('uMisreg', 2 + 4 * snare);
  L.P('watercolor#saint').set('uWetness', lerp(0.1, 0.6, clamp(tp.lofi * 1.3))).set('uBleed', 1).color('uWash', '#7a5ad0', 0.4);
  L.P('stained-glass#giant').set('uCells', 3.2).set('uGlow', 1.4 + 1.2 * snare).set('uLeadWidth', 0.05);
  L.P('stained-glass#rose').set('uGlow', 1.0 + 1.2 * bell).set('uCells', 5);
  L.P('paper-layers#glue').color('uPaperA', '#8b8778', 1).color('uPaperB', '#6e6a5e', 1).color('uPaperC', '#4d4a42', 1).set('uLayers', 14);
  L.P('paper-layers#church').color('uPaperA', '#d9cfb8', 0.6).color('uPaperB', '#4e3d55', 0.7).color('uPaperC', '#1c2238', 0.6).set('uWobble', 0.3 + 0.4 * waltz);
  L.P('cmyk-rosette#scale').set('uCell', 6).set('uGain', 1.1).set('uPale', 0.1);
  L.P('tenebrism#tile').color('uFlesh', '#7d8c86', 1).set('uBeam', 0.8).set('uCrackle', 0.3);
  L.P('mosaic-tiles#station').color('uGrout', '#0c0c10', 1).set('uSize', 3).set('uSteps', 3).set('uTilt', 0.15).set('uGold', 0);
}

export default {
  shaders: {
    signature: 'stained-glass',
    set: ['stained-glass', 'risograph', 'cmyk-rosette', 'tenebrism', 'watercolor', 'neon-tube', 'paper-layers', 'mosaic-tiles'],
    extra: ['tenebrism#brick', 'tenebrism#city', 'tenebrism#box', 'tenebrism#brass', 'risograph#poster', 'risograph#city', 'cmyk-rosette#poster',
      'cmyk-rosette#scale', 'watercolor#saint', 'stained-glass#giant', 'stained-glass#rose', 'paper-layers#glue', 'paper-layers#church', 'mosaic-tiles#station', 'tenebrism#tile', 'frozen-depths', 'frozen-depths#vera'],
  },
  moments: {
    turn: { from: { beat: 288 }, to: { beat: 352 } },
    small: ['Paste on my sleeves', 'I blow on my hands'],
    almost: ['I pass it each morning'],
    hero: ['accepted', 'accept'],
    dragon: ['dragon', 'glint'],
  },
  cast: { vera: { shader: 'frozen-depths#vera' } },
  stretches: ['nightWall', null, 'heroesWall', null, 'windDown', 'lastGlint'],
  score: [
    { scene: 'pasting', from: { beat: 32 }, to: { beat: 64 } },
    { scene: 'smoothing', from: { beat: 64 }, to: { beat: 80 } },
    { scene: 'gospel', from: { beat: 80 }, to: { beat: 112 } },
    { scene: 'musicBox', from: { beat: 112 }, to: { beat: 144 } },
    { scene: 'blueHour', from: { beat: 144 }, to: { beat: 176 } },
    { scene: 'stationEye', from: { beat: 176 }, to: { beat: 192 } },
    { scene: 'rainWash', from: { beat: 192 }, to: { beat: 224 } },
    { scene: 'bells', from: { beat: 224 }, to: { beat: 244.5 } },
    { scene: 'frontDoor', from: { beat: 352 }, to: { beat: 384 } },
    { scene: 'blankWalls', from: { beat: 384 }, to: { beat: 400 } },
    { scene: 'strips', from: { beat: 400 }, to: { beat: 432 } },
    { scene: 'goldBack', from: { beat: 432 }, to: { beat: 464 } },
    { scene: 'musicBoxBig', from: { beat: 464 }, to: { beat: 484.75 } },
    { scene: 'dawn', from: { beat: 497 }, to: { beat: 544 } },
  ],
  turn: 'requiem',
  shade,
  scenes: {
    nightWall, pasting, smoothing, gospel, musicBox: boxScene(false), blueHour, stationEye: stationScene(false), rainWash, bells,
    heroesWall, requiem, frontDoor, blankWalls, strips, goldBack, musicBoxBig: boxScene(true), windDown, dawn, lastGlint: stationScene(true),
  },
  motif: ctx => { const p = makePoster(ctx, ctx.looks.signature, 'open'); const g = new THREE.Group(); p.group.position.y = 1.1; p.group.scale.setScalar(1.45); g.add(p.group); return g; },
};

// 12. Rise Again: the ouroboros. The finale, in five worlds:
//   M1 Berlin   the edge of the oldest map, a cold ring standing in the sea (motorik: the camera glides, the wheel ratchets)
//   M2 folk     a ring of people around a fire on bare ground; the ring of scales is the dance floor; the cast arrives
//   M3 the fall the ring folds its wings at the top of the sky and falls through cliffs, then through forty floors
//   M4 dissolve the tape slows everything into one frozen, colourless frame, then a breath in the dark
//   Turn        the ring up close (the mouth on the tail), let go: a ring becomes a line (a man), a drawer of notes,
//               a chair too tall, footprints that only appear once you've stepped out, which walk a circle: there it is
//   M5 climb    the ring opened into a helix that rises forever (Shepard): the album's motifs arrive and ride it
//   hold        the twelve motifs ride one ring, turning, in tape hiss; it never arrives
// The dragon is never a creature: a ring of scales with no head and no tail, always turning (the seam is only a glint).
// Stretches: 0 intro (mapEdge) · 1 fiddle break (hoedown) · 2..7 the two drops (left to the score layers, which fly
// the camera with the words carried) · 8 the stop and the breath (breath) · 9 the held chord (gathering).
import * as THREE from 'three';
import { geo, chair } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);
const XAX = V(1, 0, 0), YAX = V(0, 1, 0), ZAX = V(0, 0, 1);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- the section map (beats at 140; seconds = beats x 3/7)
const SEC = [
  ['intro', 0, 'm1'], ['v1', 48, 'm1'], ['pre1', 96, 'm1'], ['ch1', 120, 'm1'], ['inter', 168, 'm1'], ['v2', 192, 'm1'], ['pre2', 240, 'm1'], ['link', 264, 'm1'],
  ['stomp', 276, 'm2'], ['v3', 292, 'm2'], ['ch2', 324, 'm2'], ['roll', 356, 'm2'], ['rnd', 388, 'm2'], ['brk', 442, 'm2'], ['ch3', 474, 'm2'], ['post', 506, 'm2'],
  ['build', 522, 'm3'], ['drop', 554, 'm3'], ['gap', 618, 'm3'], ['drop2', 634, 'm3'],
  ['diss', 698, 'm4'], ['turn', 734, 'm4'],
  ['A', 974, 'm5'], ['B', 1038, 'm5'], ['C', 1102, 'm5'], ['D', 1166, 'm5'], ['hold', 1222, 'm5'], ['end', 99999, 'm5'],
];
function sectionAt(bt) {
  let i = 0;
  while (i < SEC.length - 2 && bt >= SEC[i + 1][1]) i++;
  const [name, b0, mv] = SEC[i], b1 = SEC[i + 1][1];
  return { name, mv, b0, b1, u: clamp((bt - b0) / Math.max(1, Math.min(b1, 1290) - b0)) };
}

// ---------------------------------------------------------------- small helpers (all pure)
const hitsIn = (arr, t0, t1) => (arr || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => lastIndex(times, t) + 1;
// a step counter that glides: n events passed, the last one eased in over dur seconds
function stepPhase(times, t, dur, ease = easeOut) {
  const n = passed(times, t);
  if (!n) return 0;
  return n - 1 + ease(clamp((t - times[n - 1]) / dur));
}
const env = (times, t, decay) => { const n = passed(times, t); return n ? Math.exp(-(t - times[n - 1]) / decay) : 0; };
const wordsOf = (ctx, who, t0, t1) => (ctx.music.voices[who]?.words || []).filter(w => w.t >= t0 - 0.05 && w.t < t1);
const lineAt = (ctx, prefix) => ctx.song.lines.find(l => l.text.toLowerCase().startsWith(prefix.toLowerCase()));
const add = hex => ({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: COL(hex) });
const dummy = new THREE.Object3D();
function put(mesh, i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
}
function putQ(mesh, i, p, q, sx, sy = sx, sz = sx) { dummy.position.copy(p); dummy.quaternion.copy(q); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); }
function instanced(g, mat, n) {
  const m = new THREE.InstancedMesh(g, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0;
  return m;
}
function stars(n, R, seed, color = '#cfdcff', size = 0.12, upOnly = true) {
  const r = rng(seed), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, y = upOnly ? 0.05 + r() * 0.95 : r() * 2 - 1, s = Math.sqrt(1 - y * y);
    p.set([Math.cos(a) * s * R, y * R, Math.sin(a) * s * R], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: COL(color), size, sizeAttenuation: true, transparent: true, depthWrite: false }));
}

// ---------------------------------------------------------------- THE RING: scales along a path, no head, no tail
let SCALE_G = null;
function scaleGeo() {
  if (SCALE_G) return SCALE_G;
  const s = new THREE.Shape();
  s.moveTo(0.5, 0);
  s.quadraticCurveTo(0.12, 0.46, -0.3, 0.36);
  s.quadraticCurveTo(-0.62, 0, -0.3, -0.36);
  s.quadraticCurveTo(0.12, -0.46, 0.5, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -0.07); g.rotateX(-Math.PI / 2); g.computeVertexNormals();
  g.userData.keep = true;
  SCALE_G = g;
  return g;
}
const _p = V(), _q = V(), _o = V(), _T = V(), _B = V(), _N = V(), _out = V(), _x = V(), _y = V(), _z = V(), _M = new THREE.Matrix4();
// lay scales along path(s, out) for s in 0..1. o: {r tube radius, flow (rows), lift (scale tip angle), len, wid, thick,
// taper(s) 0..1, ref (axis the body bends around), swell(s, row)}
function layBody(mesh, rows, m, path, o = {}) {
  const r = o.r ?? 0.5, ref = o.ref || ZAX, flow = o.flow || 0, lift = o.lift ?? 0.35, len = o.len ?? 1, wid = o.wid ?? 1, thick = o.thick ?? 0.4;
  const e = 0.35 / rows, cl = Math.cos(lift), sl = Math.sin(lift);
  let k = 0;
  for (let a = 0; a < rows; a++) {
    let s = (a + flow) / rows; s -= Math.floor(s);
    let tp = o.vis ?? 1;
    if (o.taper) tp *= o.taper(s);
    if (tp < 0.03) continue;
    path(s, _p); path(Math.min(1, s + e), _q); path(Math.max(0, s - e), _o);
    _T.subVectors(_q, _o); if (_T.lengthSq() < 1e-12) continue; _T.normalize();
    _B.crossVectors(_T, ref); if (_B.lengthSq() < 1e-6) _B.crossVectors(_T, XAX); _B.normalize();
    _N.crossVectors(_B, _T);
    const sw = o.swell ? o.swell(s, a) : 1;
    for (let j = 0; j < m; j++) {
      const v = (j + (a & 1) * 0.5) / m * TAU + (o.twist || 0);
      _out.copy(_B).multiplyScalar(Math.cos(v)).addScaledVector(_N, Math.sin(v));
      _x.copy(_T).multiplyScalar(-cl).addScaledVector(_out, sl);
      _y.copy(_out).multiplyScalar(cl).addScaledVector(_T, sl);
      _z.crossVectors(_x, _y);
      _M.makeBasis(_x.multiplyScalar(len * tp * sw), _y.multiplyScalar(thick * Math.max(0.3, tp)), _z.multiplyScalar(wid * tp * sw));
      _M.setPosition(_p.x + _out.x * r * Math.sqrt(tp) * sw, _p.y + _out.y * r * Math.sqrt(tp) * sw, _p.z + _out.z * r * Math.sqrt(tp) * sw);
      mesh.setMatrixAt(k++, _M);
    }
  }
  mesh.count = k;
  mesh.instanceMatrix.needsUpdate = true;
}
function body(ctx, shader, rows, m) {
  const mesh = instanced(scaleGeo(), ctx.looks.mat(shader), rows * m);
  return { mesh, rows, m, lay(path, o) { layBody(mesh, rows, m, path, o); } };
}
// the ring in the XY plane (facing the camera), the seam (mouth on tail) at the top. gap 0..1 opens it from the seam;
// straight 0..1 pulls it into a vertical line of height L (a man)
function ringPath(R, gap = 0, straight = 0, L = 2) {
  const a0 = Math.PI / 2 + gap * Math.PI, span = TAU * (1 - gap);
  return (s, out) => {
    const a = a0 + s * span;
    out.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    if (straight > 0) { out.x *= 1 - straight; out.y = lerp(out.y, (0.5 - s) * L, straight); }
    return out;
  };
}
// a ring lying flat (XZ), with an optional standing wave (the yodel)
function flatRing(R, wave = 0, k = 3, ph = 0) {
  return (s, out) => { const a = s * TAU; return out.set(Math.cos(a) * R, Math.sin(a * k + ph) * wave, Math.sin(a) * R); };
}
const ringSize = (R, r, rows, m) => ({ len: TAU * R / rows * 1.75, wid: TAU * r / m * 1.45, r });
const openTaper = gap => s => lerp(1, smooth(0, 0.12, s) * smooth(1, 0.88, s), clamp(gap * 25));

// ---------------------------------------------------------------- motifs (song 12 gathers the album)
function fitMotif(o, size = 1.5) {
  const w = new THREE.Group();
  try {
    o.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o), s = box.getSize(V()), c = box.getCenter(V());
    const k = size / Math.max(1e-3, Math.sqrt(s.x * s.y), 0.75 * Math.max(s.x, s.y, s.z));   // similar visual size, flat or deep
    if (isFinite(k) && k < 1e4) { o.position.sub(c); w.scale.setScalar(k); }
  } catch (e) { /* keep as is */ }
  w.add(o);
  return w;
}
const FALLBACK = [() => geo.ring(0.35, 0.75, 48), () => geo.cyl(0.5, 0.5, 0.25, 6), () => geo.cone(0.6, 1.2, 24), () => geo.torus(0.55, 0.12),
  () => geo.rbox(0.8, 1.1, 0.1, 0.05), () => geo.cone(0.5, 1.3, 4), () => geo.rbox(1, 1, 1, 0.15), () => geo.knot(0.45, 0.14),
  () => geo.sphere(0.6), () => geo.box(0.5, 1.4, 0.5), () => geo.ico(0.6, 1), () => geo.torus(0.55, 0.16)];
function getMotif(ctx, i) {
  let o = null;
  try { const f = ctx.modules?.[i]?.motif; if (typeof f === 'function') o = f(ctx); } catch (e) { o = null; }
  if (!o || !o.isObject3D) {
    let id = 'portal-vortex';
    try { id = ctx.looks.sets.songs[i].signature; } catch (e) { /* default */ }
    o = ctx.looks.mesh(FALLBACK[i % FALLBACK.length](), id);
    if (i === 0) o.rotation.x = -0.3;
  }
  return fitMotif(o, 1.5);
}
function motifSet(ctx) {
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < 12; i++) { const m = getMotif(ctx, i); g.add(m); list.push(m); }
  try { const r = ctx.looks.renderer; if (r.compileAsync) r.compileAsync(g, ctx.camera).catch(() => {}); } catch (e) { /* first sight compiles */ }
  return { group: g, list };
}

// ================================================================ M1 BERLIN: the edge of the oldest map
function coldSea(ctx, seaY = -3.5) {
  const g = new THREE.Group();
  const sea = new THREE.Mesh(geo.plane(700, 700), new THREE.MeshBasicMaterial({ color: COL('#07101c'), side: THREE.DoubleSide }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = seaY; g.add(sea);
  const horizon = new THREE.Mesh(geo.plane(700, 1.2), ctx.looks.basic('#2d4f7a', { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  horizon.position.set(0, seaY + 0.3, -300); g.add(horizon);
  const sky = stars(700, 260, 12, '#bcd0ff', 0.9); sky.position.y = seaY; g.add(sky);
  // glints on the water (on the hats)
  const glints = instanced(geo.plane(1, 1), ctx.looks.basic('#9cc4ff', { transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), 260);
  g.add(glints);
  const R = rng(4), gl = Array.from({ length: 260 }, () => ({ x: (R() - 0.5) * 2, z: R(), s: R() }));
  return {
    group: g, sea, horizon, sky,
    glints(t, cx, cz, w, d, amt, hatN) {
      let k = 0;
      for (let i = 0; i < gl.length; i++) {
        const q = gl[i], on = hash(i * 7.1 + hatN * 3.3) < 0.35 ? 1 : 0.25;
        const sz = amt * on * (0.15 + 0.35 * q.s);
        if (sz < 0.02) continue;
        put(glints, k++, cx + q.x * w, seaY + 0.02, cz - q.z * d, -Math.PI / 2, 0, 0, sz * 3, sz * 0.35, 1);
      }
      glints.count = k; glints.instanceMatrix.needsUpdate = true;
    },
  };
}

// 0. intro (stretch): the camera glides over an engraved chart to where the paper stops; beyond, the ring in the sea
function mapEdge(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const world = coldSea(ctx, -0.8); g.add(world.group);
  // the chart: torn along its far edge
  const sh = new THREE.Shape(); sh.moveTo(-40, -60); sh.lineTo(40, -60); sh.lineTo(40, 0);
  for (let i = 0; i <= 80; i++) { const x = 40 - i; sh.lineTo(x, -(hash(i * 3.1) * 0.9 + hash(i * 0.37) * 0.6)); }
  sh.lineTo(-40, -60);
  const mapG = new THREE.ShapeGeometry(sh); mapG.rotateX(-Math.PI / 2);
  const map = new THREE.Mesh(mapG, looks.floor('copperplate')); g.add(map);
  const lip = new THREE.Mesh(geo.box(80, 0.8, 0.12), looks.basic('#2a2016')); lip.position.set(0, -0.4, -0.2); g.add(lip);
  // rhumb lines from a compass point: they flash in turn on the motorik kick
  const rose = V(-6, 0.02, 30), rays = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(geo.box(0.07, 0.01, 70), looks.basic('#3b2b1c')); m.position.copy(rose); m.rotation.y = i / 16 * Math.PI;
    g.add(m); rays.push(m);
  }
  const roseRing = new THREE.Mesh(geo.ring(2.2, 2.35, 64), looks.basic('#3b2b1c')); roseRing.rotation.x = -Math.PI / 2; roseRing.position.copy(rose); g.add(roseRing);
  const ring = body(ctx, 'labradorite', 96, 8); ring.mesh.position.set(0, -0.8, -95); g.add(ring.mesh);
  const R = 22, rr = 2.3, sz = ringSize(R, rr, 96, 8);
  const kicks = hitsIn(beat.ev.kick, span.t0, span.t1 + 2);
  return {
    group: g,
    update(t, info) {
      const k = (t - span.t0) / (span.t1 - span.t0 + 1);
      const kick = beat.env('kick', t, 0.18), kn = passed(kicks, t);
      rays.forEach((m, i) => { const on = (kn % 16) === i ? kick : 0; m.scale.set(1 + on * 6, 1, 1); });
      ring.lay(ringPath(R), { ...sz, flow: t * 0.6, lift: 0.4, thick: 0.5 });
      world.glints(t, 0, -40, 40, 50, 0.6 + ctx.music.env('glock', t, 0.3), beat.index('hat', t));
      world.horizon.material.opacity = 0.35 + 0.5 * ctx.music.gate('eguitar', t, 0.4);
      const fade = easeOut(clamp(k * 3));
      ctx.cam.want(V(Math.sin(t * 0.05) * 1.2, lerp(10, 3.2, k), lerp(38, 4, k)), V(0, lerp(1, 5, k), -60), 42, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 16, -30);
      ctx.bg = COL('#04070e');
      ctx.fog = 0.006;
      ctx.post.dim = 1 - fade;
      ctx.post.vignette = 0.45;
    },
    dispose() { mapG.dispose(); },
  };
}

// 1. verse 1: the ring standing in the sea at the edge of the map, the whole sea inside it
function ringSea(ctx, span) {
  const { beat } = ctx;
  const g = new THREE.Group();
  const world = coldSea(ctx, -3.5); g.add(world.group);
  const ring = body(ctx, 'labradorite', 96, 8); ring.mesh.position.set(0, -3.5, -48); g.add(ring.mesh);
  const R = 15, sz = ringSize(R, 1.6, 96, 8);
  const kicks = hitsIn(beat.ev.kick, span.t0 - 1, span.t1 + 1);
  const seaIn = lineAt(ctx, 'with his teeth')?.t ?? span.t0 + 10;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      // motorik: the ring moves one scale on every kick, the glide eased (rigid steps, soft body)
      const flow = stepPhase(kicks, t, 0.22) * 0.5;
      ring.lay(ringPath(R), { ...sz, flow, lift: 0.42, thick: 0.5 });
      const inside = smooth(seaIn, seaIn + 2, t);
      world.glints(t, 0, -36, R * 0.8, 20, 0.35 + 0.9 * inside, beat.index('hat', t));
      world.horizon.material.opacity = 0.3 + 0.4 * ctx.music.gate('eguitar', t, 0.4);
      ctx.light.set(0, 18, -30);
      ctx.bg = COL('#04070e');
      ctx.fog = 0.005;
      ctx.post.vignette = 0.4;
    },
  };
}

// 2 / 6. pre-choruses: under (the camera goes under with him) and surface (comes round: up out of the water)
function waterline(dir) {
  return (ctx, span) => {
    const g = new THREE.Group();
    const world = coldSea(ctx, -3.5); g.add(world.group);
    const ring = body(ctx, 'labradorite', 96, 8); ring.mesh.position.set(0, -3.5, -40); g.add(ring.mesh);
    const R = 13, sz = ringSize(R, 1.4, 96, 8);
    const bub = instanced(geo.sphere(0.5, 10), ctx.looks.basic('#9cc8ff', { transparent: true, opacity: 0.5, depthWrite: false }), 90);
    g.add(bub);
    const rb = rng(9), bs = Array.from({ length: 90 }, () => [(rb() - 0.5) * 30, rb() * 20, -rb() * 40, 0.04 + rb() * 0.1, 0.6 + rb()]);
    const down = lineAt(ctx, dir > 0 ? 'so I went under' : 'If you never')?.t ?? span.t0 + 5;
    return {
      group: g,
      update(t, info) {
        if (info.out > 0) { g.visible = false; return; }
        g.visible = true;
        const k = info.k / Math.max(1, span.t1 - span.t0);
        // under: above, then through the surface, then all the way down; surface: the reverse, and the ring comes up
        const depth = dir > 0 ? easeInOut(clamp(k * 1.25)) + 0.6 * smooth(down, span.t1, t) : 1 - easeInOut(clamp(k * 1.15));
        const camY = lerp(1.5, -9, clamp(depth));
        const rise = dir < 0 ? easeOut(clamp(k * 1.3)) * 3 : 0;
        ring.mesh.position.y = -3.5 + rise - (dir > 0 ? 1.5 * depth : 3 * (1 - k));
        ring.lay(ringPath(R), { ...sz, flow: t * (dir > 0 ? -0.8 : 1.2), lift: 0.42, thick: 0.5 });
        const under = camY < -3.5;
        bs.forEach((b, i) => {
          const y = -22 + ((b[1] + t * b[4]) % 20);
          put(bub, i, b[0], y, b[2] - 6, 0, 0, 0, under ? b[3] * 2 : 0.0001);
        });
        bub.count = 90; bub.instanceMatrix.needsUpdate = true;
        world.sea.material.color.set(under ? '#1d4a6e' : '#07101c');
        world.sky.visible = !under;
        ctx.cam.want(V(0, camY, 12), V(0, camY * 0.6 - 1, -40), 44, 2.5);
        if (info.k < 0.05) ctx.cam.cut();
        ctx.textLock = 1; ctx.lightAtCamera(2, 4, 6);
        ctx.light.set(0, under ? -1 : 16, -20);
        ctx.bg = COL(under ? '#031422' : '#04070e');
        ctx.fog = under ? 0.016 : 0.004;
        ctx.post.wow = under ? 0.25 : 0;
        ctx.post.scrim = under ? 0.15 : 0;
      },
    };
  };
}

// 3. chorus 1 (cold): the wheel. One huge ring frames the hook and ratchets round one notch per bar; ticks like a clock
function wheel(ctx, span) {
  const { beat, music } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.4, -12);
  const ring = body(ctx, 'labradorite', 84, 8); g.add(ring.mesh);
  const R = 7.4, sz = ringSize(R, 0.85, 84, 8);
  const ticks = instanced(geo.box(0.12, 1.1, 0.12), ctx.looks.basic('#9fb8e0'), 12); g.add(ticks);
  const sky = stars(500, 120, 33, '#9fb4ff', 0.5); sky.position.z = 0; g.add(sky);
  const bar = 6 * beat.spb, bars = []; for (let x = span.t0; x < span.t1 + 1; x += bar) bars.push(x);
  const rise = lineAt(ctx, 'Rise again')?.t ?? span.t1 - 4;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const ph = stepPhase(bars, t, 0.4, k => backOut(k, 2.5));
      const bell = music.env('bells', t, 0.6);
      ring.mesh.rotation.z = -ph * TAU / 12;
      ring.lay(ringPath(R), { ...sz, flow: 0, lift: 0.38 + 0.15 * bell, thick: 0.5 });
      const lit = Math.floor(ph) % 12;
      for (let i = 0; i < 12; i++) { const a = Math.PI / 2 - i / 12 * TAU; const on = i === lit ? 1 + bell : 0.4; put(ticks, i, Math.cos(a) * (R + 1.6), Math.sin(a) * (R + 1.6), 0, 0, 0, a - Math.PI / 2, 1, on, 1); }
      ticks.count = 12; ticks.instanceMatrix.needsUpdate = true;
      const up = easeOut(smooth(rise, rise + 1.2, t));
      g.position.y = 0.4 + up * 1.2;
      g.scale.setScalar(1 + up * 0.08);
      ctx.light.set(Math.sin(t * 0.4) * 6, 7, -2);
      ctx.bg = COL('#05080f').lerp(COL('#16213a'), up * 0.6);
      ctx.post.vignette = 0.45;
    },
  };
}

// 4. interlude: Vera's wordless ah. The ring lies still as ice; the feedback guitar is one held line of light; candles
function iceHalo(ctx, span) {
  const { music } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.2, -14);
  const ring = body(ctx, 'star-sapphire', 84, 7); ring.mesh.rotation.x = -Math.PI / 2 + 0.28; g.add(ring.mesh);
  const R = 8, sz = ringSize(R, 0.7, 84, 7);
  ring.lay(ringPath(R), { ...sz, lift: 0.3, thick: 0.45 });
  const line = new THREE.Mesh(geo.box(1, 0.05, 0.05), ctx.looks.basic('#d9ecff', add('#d9ecff'))); line.position.set(0, 9, -4); g.add(line);
  const candles = instanced(geo.cyl(0.05, 0.05, 1, 8), ctx.looks.basic('#e8f2ff', add('#e8f2ff')), 9); g.add(candles);
  const sky = stars(400, 120, 51, '#c7d6ff', 0.45); g.add(sky);
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const gate = music.gate('eguitar', t, 0.5), p = music.pitch('eguitar', t);
      line.scale.set(Math.max(0.01, 60 * gate), 1 + gate, 1);
      line.position.y = 9 + (p ? (p - 64) * 0.08 : 0);
      const u = info.u;
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + 0.3, h = 0.2 + 4.5 * easeInOut(clamp(u * 1.4 - i * 0.05));
        put(candles, i, Math.cos(a) * R, h / 2, Math.sin(a) * R * 0.98, 0, 0, 0, 1, h, 1);
      }
      candles.count = 9; candles.instanceMatrix.needsUpdate = true;
      ctx.light.set(0, 12, -6);
      ctx.bg = COL('#060a12');
      ctx.post.vignette = 0.5; ctx.post.sat = 0.75;
    },
  };
}

// 5. verse 2: down like a bell, ringing, to a gold bottom that has a mouth (his), and up again singing
function bell(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, -11);
  const prof = [[0, 1.7], [0.28, 1.66], [0.48, 1.42], [0.58, 0.9], [0.66, 0.35], [0.86, 0.02], [1.02, -0.06], [1.0, -0.12], [0.8, -0.04]].map(([x, y]) => new THREE.Vector2(x, y));
  const bellG = new THREE.LatheGeometry(prof, 40);
  const bellPivot = new THREE.Group(); g.add(bellPivot);
  const b = looks.mesh(bellG, 'brushed-anodized'); b.position.y = -1.7; b.scale.setScalar(1.4); bellPivot.add(b);
  const clapper = looks.mesh(geo.sphere(0.2), 'brushed-anodized'); clapper.position.y = -2.0; bellPivot.add(clapper);
  // the water: rings of light that pass up as he sinks
  const rings = instanced(geo.torus(1, 0.012, 64, 4), looks.basic('#6f9ccc', add('#6f9ccc')), 10); g.add(rings);
  // the gold bottom, and its mouth (the ring) opening in it
  const disc = looks.mesh(geo.cyl(4.2, 4.2, 0.3, 64), 'kintsugi'); disc.position.y = -6.2; g.add(disc);
  const mouth = body(ctx, 'kintsugi', 60, 6); mouth.mesh.position.y = -6; g.add(mouth.mesh);
  const T = n => lineAt(ctx, n)?.t;
  const tGold = T('ringing all') ?? span.t0 + 5, tMouth = T('and the gold had') ?? span.t0 + 10, tUp = T('and I came up') ?? span.t0 + 15;
  const swings = [...hitsIn(beat.ev.snare, span.t0, span.t1), ...hitsIn(music.notes('bells').map(r => r[0]), span.t0, span.t1)].sort((a, c) => a - c);
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const down = easeInOut(clamp((t - span.t0) / (tGold + 2 - span.t0))), up = easeInOut(smooth(tUp, span.t1, t));
      const y = lerp(6.5, -3.4, down) + up * 8;
      bellPivot.position.y = y + 1.7;
      const n = passed(swings, t), ago = n ? t - swings[n - 1] : 9;
      bellPivot.rotation.z = Math.sin(ago * 7) * Math.exp(-ago * 1.6) * 0.22 * (n % 2 ? 1 : -1);
      for (let i = 0; i < 10; i++) {
        const yy = ((i * 2.2 - y * 1.0) % 22 + 22) % 22 - 11;
        put(rings, i, 0, yy, 0, Math.PI / 2, 0, 0, 3.5 + Math.abs(yy) * 0.25);
      }
      rings.count = down > 0.98 && up < 0.02 ? 0 : 10; rings.instanceMatrix.needsUpdate = true;
      const gold = smooth(tGold - 1, tGold + 1, t), open = easeOut(smooth(tMouth, tMouth + 3, t));
      disc.visible = gold > 0.01;
      disc.scale.set(Math.max(0.001, gold * (1 - open)), 1, Math.max(0.001, gold * (1 - open)));
      mouth.mesh.visible = open > 0.01;
      const R = lerp(0.5, 3.8, open);
      mouth.lay(flatRing(R), { ...ringSize(R, 0.45, 60, 6), ref: YAX, flow: t * 1.5, lift: 0.45, thick: 0.5, vis: open });
      ctx.light.set(2, y + 3, 4);
      ctx.bg = COL('#04070e').lerp(COL('#1a1408'), gold * 0.8);
    },
    dispose() { bellG.dispose(); },
  };
}

// 7. link: Deacon counts the new tempo in; each count slams a warm light on and takes a piece of the cold away
function countIn(ctx, span) {
  const g = new THREE.Group(); g.position.set(0, 0, -12);
  const ring = body(ctx, 'labradorite', 84, 8); g.add(ring.mesh);
  const R = 7.4, sz = ringSize(R, 0.85, 84, 8);
  const counts = wordsOf(ctx, 'deacon', span.t0 - 0.5, span.t1 + 0.5).filter(w => /one|two|three|four|ready/i.test(w.text)).map(w => w.t);
  const beams = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(geo.cone(2.2, 14, 32), ctx.looks.basic('#ffb257', { ...add('#ffb257'), opacity: 0.22 }));
    m.position.set((i - 2.5) * 3.4, 3, 2); g.add(m); beams.push(m);
  }
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const n = passed(counts, t), last = n ? t - counts[n - 1] : 9;
      const gone = clamp(n / Math.max(1, counts.length));
      ring.lay(ringPath(R), { ...sz, flow: 0, lift: 0.4, thick: 0.5, taper: s => (hash(Math.floor(s * 84) * 1.37) > gone ? 1 : 0) });
      beams.forEach((m, i) => { m.visible = i < n; const s = i === n - 1 ? 1 + 0.4 * Math.exp(-last * 8) : 1; m.scale.set(s, 1, s); });
      ctx.light.set(0, 6, 4);
      ctx.bg = COL('#05080f').lerp(COL('#1a0e06'), gone);
      ctx.post.flash = n ? 0.25 * Math.exp(-last * 10) : 0;
    },
  };
}

// ================================================================ M2 FOLK: a ring of people around a fire
// rings: [{n, R, dir}]; the dance floor is the ring of scales; sparks fly on given times
function folkWorld(ctx, { rings = [{ n: 20, R: 5.5, dir: 1 }], sparks = [], floorR = 5.5 } = {}) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.cyl(40, 40, 0.2, 64), looks.basic('#1b120b')); ground.position.y = -0.1; g.add(ground);
  const glow = new THREE.Mesh(geo.ring(0.01, 9, 64), looks.basic('#ff8a2a', { ...add('#ff8a2a'), opacity: 0.09 })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02; g.add(glow);
  const floor = body(ctx, 'kintsugi', 90, 5); g.add(floor.mesh);
  const N = rings.reduce((a, r) => a + r.n, 0);
  const bodies = instanced(geo.capsule(0.27, 0.75), looks.mat('encaustic-wax'), N); g.add(bodies);
  const heads = instanced(geo.sphere(0.24, 16), looks.mat('encaustic-wax'), N); g.add(heads);
  const arms = instanced(geo.cyl(0.055, 0.055, 1, 6), looks.mat('encaustic-wax'), N); g.add(arms);
  const fire = new THREE.Group(); g.add(fire);
  const flames = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(geo.cone(0.5, 2, 12), looks.basic(i % 2 ? '#ffb347' : '#ff6a1f', add(i % 2 ? '#ffb347' : '#ff6a1f')));
    fire.add(m); flames.push(m);
  }
  const SP = 160, sp = instanced(geo.box(0.06, 0.06, 0.06), looks.basic('#ffc070', add('#ffc070')), SP); g.add(sp);
  const sparkT = sparks.slice().sort((a, b) => a - b);
  const q = new THREE.Quaternion(), pA = V(), pB = V(), mid = V(), dir = V();
  const people = [];
  rings.forEach((r, ri) => { for (let i = 0; i < r.n; i++) people.push({ ri, i, n: r.n, R: r.R, dir: r.dir, seed: hash(ri * 31 + i * 7.7) }); });
  return {
    group: g, floor, people,
    // p: {spin (radians), joined (people count), walk(i) 0..1, arms 0..1, bob, fire 0..1, floorFlow, floorWave, floorLift, big: {i: scale}}
    update(t, p) {
      const beatN = ctx.beat.beat(t);
      let k = 0;
      const pos = [];
      people.forEach((o, idx) => {
        const vis = idx < (p.joined ?? people.length);
        const walk = p.walk ? p.walk(idx) : 1;
        const a = o.i / o.n * TAU + (p.spin || 0) * o.dir + o.ri * 0.3;
        const R = lerp(o.R + 14, o.R, walk);
        const hop = (p.bob || 0) * Math.abs(Math.sin((beatN + o.seed * 0.3) * Math.PI)) * 0.35;
        const big = p.big?.(idx) ?? 1;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        pos.push(vis ? V(x, 1.35 * big + hop, z) : null);
        if (!vis || walk <= 0) { pos[pos.length - 1] = null; return; }
        put(bodies, k, x, 0.95 * big + hop, z, 0, -a, Math.sin(beatN * Math.PI + o.seed * 6) * 0.08 * (p.bob || 0), big);
        put(heads, k, x, 1.9 * big + hop, z, 0, 0, 0, big);
        k++;
      });
      bodies.count = heads.count = k;
      // arms: each to the next in the same ring
      let ka = 0;
      if ((p.arms || 0) > 0.01) {
        people.forEach((o, idx) => {
          const nxt = idx - o.i + ((o.i + 1) % o.n);
          if (!pos[idx] || !pos[nxt]) return;
          pA.copy(pos[idx]); pB.copy(pos[nxt]);
          mid.addVectors(pA, pB).multiplyScalar(0.5); mid.y -= 0.15;
          dir.subVectors(pB, pA); const L = dir.length() * p.arms; dir.normalize();
          q.setFromUnitVectors(YAX, dir);
          putQ(arms, ka++, mid, q, 1, Math.max(0.001, L), 1);
        });
      }
      arms.count = ka;
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
      // the floor: the ring of scales under their feet
      const fr = floorR;
      floor.mesh.position.y = (p.floorLift || 0) + 0.12;
      floor.lay(flatRing(fr, p.floorWave || 0, 3, t * 2), { ...ringSize(fr, 0.32, 90, 5), ref: YAX, flow: p.floorFlow || 0, lift: 0.5, thick: 0.5, vis: p.floorVis ?? 1, swell: p.floorSwell });
      // the fire
      const f = p.fire ?? 1;
      fire.visible = f > 0.01;
      flames.forEach((m, i) => {
        const a = i / 7 * TAU, fl = 0.75 + 0.5 * hash(Math.floor(t * 14) + i * 3.1);
        m.position.set(Math.cos(a) * 0.35 * (i ? 1 : 0), f * fl, Math.sin(a) * 0.35 * (i ? 1 : 0));
        m.scale.set(f * (i ? 0.8 : 1.3), Math.max(0.001, f * fl * (i ? 1 : 1.6)), f * (i ? 0.8 : 1.3));
      });
      glow.scale.setScalar(Math.min(0.75, 0.3 + f * 0.35) + 0.03 * Math.sin(t * 9));
      // sparks: each event throws eight up out of the fire
      let ks = 0;
      const n = passed(sparkT, t);
      for (let e = n - 1; e >= 0 && ks < SP - 8; e--) {
        const age = t - sparkT[e];
        if (age > 2.4) break;
        for (let j = 0; j < 8; j++) {
          const hseed = hash(e * 13.1 + j * 3.7), a = hseed * TAU, v = 1.5 + hash(e * 5.3 + j) * 2.5;
          put(sp, ks++, Math.cos(a) * age * 0.9 * hash(j + e), 1.4 + age * v - age * age * 0.4, Math.sin(a) * age * 0.9 * hash(j * 2 + e), age * 3, age * 2, 0, Math.max(0.001, (1 - age / 2.4) * 1.6));
        }
      }
      sp.count = ks; sp.instanceMatrix.needsUpdate = true;
      ctx.light.set(0, 2.6 + 0.3 * hash(Math.floor(t * 12)), 0);
      ctx.bg = COL('#110905');
    },
  };
}

// 8. stomp: the fire catches on the downbeat; every stomp sends a pulse round the floor; the first hands arrive on "Hey!"
function stomp(ctx, span) {
  const { beat } = ctx;
  const w = folkWorld(ctx, { sparks: hitsIn(beat.ev.crash, span.t0 - 0.1, span.t1) });
  const kicks = hitsIn(beat.ev.kick, span.t0 - 0.1, span.t1);
  const heys = wordsOf(ctx, 'vera', span.t0, span.t1).map(x => x.t);
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const kick = beat.env('kick', t, 0.12), kn = passed(kicks, t), hn = passed(heys, t);
      w.update(t, { spin: 0, joined: hn * 4, walk: i => easeOut(clamp((t - (heys[Math.floor(i / 4)] ?? 1e9)) / 0.5)), arms: 0, bob: 0, fire: easeOut(clamp(info.k / 0.6)),
        floorFlow: kn * 3, floorSwell: (s, a) => 1 + 0.5 * kick * (Math.abs(((a / 90 - (kn % 8) / 8) + 1.5) % 1 - 0.5) < 0.07 ? 1 : 0) });
      ctx.cam.want(V(Math.sin(info.k * 0.2) * 3, 1.2 + kick * 0.25, 11), V(0, 1.4, 0), 46, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.2;
      ctx.fog = 0.02;
    },
  };
}

// 9. verse 3: "bring me everybody who ever hit the ground": they walk in from the dark; on "take a hand" they link arms
function arrivals(ctx, span) {
  const { beat } = ctx;
  const w = folkWorld(ctx, {});
  const tHand = lineAt(ctx, 'come stand')?.t ?? span.t0 + 7;
  const n = w.people.length, dt = (tHand - span.t0) / n;
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      w.update(t, { spin: beat.beat(t) * 0.01, walk: i => easeOut(clamp((t - span.t0 - (i * 7 % n) * dt) / 2.2)), arms: easeOut(smooth(tHand + 0.4, tHand + 2, t)), bob: 0.3, fire: 1, floorFlow: t * 2 });
      const a = 0.6 + info.k * 0.05;
      ctx.cam.want(V(Math.sin(a) * 15, 7.5, Math.cos(a) * 15), V(0, 0.6, 0), 42, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.3; ctx.lightAtCamera(0, 3, 3); ctx.light.set(0, 3, 0);
      ctx.fog = 0.02;
    },
  };
}

// 10. chorus 2: the circle dance; the camera low outside the ring, dancers passing as silhouettes against the fire
function bonfire(ctx, span) {
  const { beat } = ctx;
  const w = folkWorld(ctx, { sparks: hitsIn(beat.ev.snare, span.t0, span.t1) });
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const bt = beat.beat(t), kick = beat.env('kick', t, 0.14);
      w.update(t, { spin: bt * 0.06, arms: 1, bob: 1, fire: 1.3 + 0.2 * kick, floorFlow: bt * 0.5 });
      ctx.cam.want(V(Math.sin(bt * 0.02) * 2, 2.0, 10.5 - kick * 0.3), V(0, 2.2, 0), 50, 4);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.35;
      ctx.fog = 0.025;
    },
  };
}

// 11. the roll call: the ring turns a quarter on each "Rise again!"; the guest at the back is lit, giant, in their own look
const GUESTS = [['deacon', 'screenprint-pop'], ['hollis', 'egg-tempera'], ['vera', 'frozen-depths'], ['lionel', 'retro-beads']];
function rollCall(ctx, span) {
  const { beat, looks } = ctx;
  const w = folkWorld(ctx, {}); w.group.position.set(0, -3.4, -15);
  const answers = (ctx.song.lines.filter(l => l.t >= span.t0 - 0.1 && l.t < span.t1 && /^rise again/i.test(l.text))).map(l => l.t);
  // the four guests, each a figure in their own shader, under a spotlight
  const guests = GUESTS.map(([who, sh]) => {
    const f = new THREE.Group();
    const b = looks.mesh(geo.capsule(0.27, 0.75), sh); b.position.y = 0.95; f.add(b);
    const h = looks.mesh(geo.sphere(0.24, 24), sh); h.position.y = 1.9; f.add(h);
    w.group.add(f);
    const starts = (ctx.music.voices[who]?.words || []).filter(x => x.t >= span.t0 - 0.2 && x.t < span.t1);
    const solo = starts.find(x => !/^rise|^again/i.test(x.text));
    return { f, who, t: solo ? solo.t : span.t1 };
  });
  const beam = new THREE.Mesh(geo.cone(2.4, 9, 32, true), looks.basic('#fff1cf', { ...add('#fff1cf'), opacity: 0.16 })); w.group.add(beam);
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const turn = stepPhase(answers, t, 0.5, k => backOut(k, 1.6));
      const spin = -turn * TAU / 4 - Math.PI / 2;
      // which guest is up: the last whose solo began
      let cur = -1; guests.forEach((g, i) => { if (t >= g.t - 0.3) cur = i; });
      w.update(t, { spin, arms: 1, bob: 0.4, fire: 1, floorFlow: t, big: () => 1 });
      guests.forEach((g, i) => {
        const a = Math.PI * 1.5 + 0.0;            // the back of the ring, facing the camera
        const on = i === cur ? easeOut(clamp((t - g.t + 0.3) / 0.5)) : 0;
        g.f.visible = on > 0.01;
        g.f.position.set(Math.cos(a) * 5.5, 0, Math.sin(a) * 5.5 - on * 1.5);
        g.f.scale.setScalar(1 + on * 1.8);
      });
      beam.visible = cur >= 0;
      beam.position.set(0, 4.5, -7);
      ctx.light.set(0, 6, -3);
    },
  };
}

// 12. the Round: five rings, one per voice, entering a bar apart, each lilting its own way; "all of us get up!" lifts all
function canon(ctx, span) {
  const { beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.cyl(30, 30, 0.2, 64), ctx.looks.basic('#160d07')); ground.position.y = -0.3; g.add(ground);
  const VOICES = [['lead', 'kintsugi'], ['hollis', 'egg-tempera'], ['deacon', 'screenprint-pop'], ['vera', 'frozen-depths'], ['lionel', 'retro-beads']];
  const rings = VOICES.map(([who, sh], i) => {
    const b = body(ctx, sh, 40 + i * 14, 5); g.add(b.mesh);
    const ws = (who === 'lead' ? ctx.song.words : ctx.music.voices[who]?.words || []).filter(x => x.t >= span.t0 - 0.2 && x.t < span.t1);
    return { b, who, R: 2.2 + i * 1.65, t0: ws.length ? ws[0].t : span.t0 + i * 2.6 };
  });
  const getUp = (ctx.beat.ev.impact || []).find(x => x > span.t0 && x < span.t1 + 1) ?? span.t1 - 2.5;
  const pulse = 1.5 * beat.spb;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const up = easeOut(smooth(getUp, getUp + 0.6, t)), lilt = (t - span.t0) / pulse;
      rings.forEach((r, i) => {
        const on = easeOut(clamp((t - r.t0 + 0.2) / 0.6));
        const sing = r.who === 'lead' ? ctx.voices.lead : ctx.voices[r.who] || 0;
        const step = Math.floor(lilt) + easeOut(clamp((lilt % 1) / 0.4));
        r.b.mesh.position.y = up * (1.5 + i * 0.4) + 0.1;
        r.b.mesh.rotation.y = (i % 2 ? -1 : 1) * step * TAU / 48 + i;
        r.b.lay(flatRing(r.R), { ...ringSize(r.R, 0.32 + 0.1 * sing, r.b.rows, 5), ref: YAX, lift: 0.4 + 0.3 * sing, thick: 0.5, vis: on });
      });
      const a = info.k * 0.05;
      ctx.cam.want(V(Math.sin(a) * 3, 17 - up * 2, Math.cos(a) * 3 + 6), V(0, 0, 0), 44, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.3;
      ctx.light.set(0, 6, 0);
      ctx.bg = COL('#110905');
      ctx.post.flash = 0.35 * Math.exp(-Math.max(0, t - getUp) * 5) * (t > getUp ? 1 : 0);
    },
  };
}

// stretch 1: the fiddle break. Double time: the ring of dancers whirls, a spark on every fiddle note, the floor
// swells on every note of the bass (the fourth soloist)
function hoedown(ctx, span) {
  const { beat, music } = ctx;
  const fid = music.notes('fiddle').map(r => r[0]).filter(x => x >= span.t0 - 1 && x < span.t1 + 1);
  const w = folkWorld(ctx, { sparks: fid });
  const bass = music.notes('upright').map(r => r[0]);
  return {
    group: w.group,
    update(t, info) {
      const bt = beat.beat(t), up = music.env('upright', t, 0.25);
      w.update(t, { spin: bt * 0.16, arms: 1, bob: 1.4, fire: 1.4, floorFlow: -bt * 2, floorSwell: (s, a) => 1 + 0.6 * up * Math.max(0, Math.cos((s - passed(bass, t) * 0.13) * TAU * 3)) });
      const a = bt * 0.05;
      ctx.cam.want(V(Math.sin(a) * 9, 2.6 + Math.sin(bt * 0.25) * 0.8, Math.cos(a) * 9), V(0, 1.2, 0), 52, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.post.trail = 0.45;
      ctx.fog = 0.02;
      w.group.scale.setScalar(Math.max(0.001, 1 - easeOut(clamp(info.out * 2.5))));
    },
  };
}

// 14. the yodels: the floor ring rises into a standing wave that leaps with the yodel's notes
function yodel(ctx, span) {
  const { music } = ctx;
  const w = folkWorld(ctx, {}); w.group.position.set(0, -3.6, -13);
  const lead = music.voices.lead.words;
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const hw = music.word('hollis', t), lw = music.word('lead', t);
      const wd = hw || lw, lvl = Math.max(ctx.voices.hollis || 0, ctx.voices.lead || 0);
      const midi = wd ? wd.midi : 60;
      w.update(t, { spin: ctx.beat.beat(t) * 0.04, arms: 1, bob: 0.6, fire: 1, floorLift: 0.4 + lvl * clamp((midi - 50) / 22) * 3, floorWave: lvl * 1.2, floorFlow: t * 3 });
      w.floor.mesh.rotation.y = hw ? 0 : Math.PI / 3;
      ctx.light.set(0, 5, -9);
    },
  };
}

// 15. chorus 3: everyone. From above: three rings of people turning against each other, the fire tallest
function bigRing(ctx, span) {
  const { beat } = ctx;
  const w = folkWorld(ctx, { rings: [{ n: 16, R: 4.2, dir: 1 }, { n: 26, R: 6.6, dir: -1 }, { n: 36, R: 9, dir: 1 }], sparks: hitsIn(beat.ev.snare, span.t0, span.t1), floorR: 5.4 });
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const bt = beat.beat(t), kick = beat.env('kick', t, 0.14);
      w.update(t, { spin: bt * 0.05, arms: 1, bob: 1, fire: 1.7 + 0.3 * kick, floorFlow: bt });
      const a = bt * 0.012 + 1;
      ctx.cam.want(V(Math.sin(a) * 6, 20 - info.u * 4, Math.cos(a) * 6), V(0, 0, 0), 48, 2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.35;
      ctx.fog = 0.012;
    },
  };
}

// 16. post: the ring of scales lifts off the ground into the night, the camera tilting up after it
function liftoff(ctx, span) {
  const w = folkWorld(ctx, {});
  const sky = stars(600, 160, 77, '#ffe2bd', 0.5); w.group.add(sky);
  const fall = lineAt(ctx, 'And now watch')?.t ?? span.t1 - 3;
  return {
    group: w.group,
    update(t, info) {
      if (info.out > 0) { w.group.visible = false; return; }
      w.group.visible = true;
      const k = easeInOut(clamp(info.k / (fall - span.t0 + 1)));
      w.update(t, { spin: ctx.beat.beat(t) * 0.03 * (1 - k), arms: 1, bob: 0.6 * (1 - k), fire: 1.2 - k * 0.6, floorLift: k * 22, floorFlow: t * 2 });
      ctx.cam.want(V(0, 3 + k * 6, 14), V(0, 2 + k * 24, -2), 50, 2.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.25;
      ctx.bg = COL('#110905').lerp(COL('#06050c'), k);
    },
  };
}

// ================================================================ M3 THE FALL
// 17. build: the top of the sky. The ring folds its wings (the scales lie down), the stars go out one by one;
// each shouted "Fall!" knocks it further over
function summit(ctx, span) {
  const { beat } = ctx;
  const g = new THREE.Group();
  const ring = body(ctx, 'kintsugi', 80, 7); g.add(ring.mesh);
  const R = 4.2, sz = ringSize(R, 0.55, 80, 7);
  const sky = stars(900, 120, 91, '#ffffff', 0.35, false); g.add(sky);
  const cloud = new THREE.Mesh(geo.plane(400, 400), ctx.looks.basic('#160f1c')); cloud.rotation.x = -Math.PI / 2; cloud.position.y = -40; g.add(cloud);
  const falls = wordsOf(ctx, 'lead', span.t0, span.t1 + 0.5).filter(w => /^fall/i.test(w.text)).map(w => w.t);
  const fold = lineAt(ctx, 'I fold my wings')?.t ?? span.t0 + 4;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const f = easeInOut(smooth(fold, fold + 3, t));
      const n = passed(falls, t), last = n ? t - falls[n - 1] : 9;
      const tip = n * 0.18 + (n ? 0.12 * Math.exp(-last * 6) : 0);
      ring.mesh.rotation.set(-Math.PI / 2 + 0.5 + tip, 0, tip * 0.6);
      ring.lay(ringPath(R), { ...sz, flow: t * 0.4 * (1 - f), lift: lerp(0.75, 0.02, f), thick: 0.5 });
      sky.material.opacity = 1 - clamp(info.u * 1.1);
      const shake = n ? Math.exp(-last * 8) * 0.25 : 0;
      ctx.cam.want(V(Math.sin(t * 0.1) * 1.5 + (hash(Math.floor(t * 30)) - 0.5) * shake, 3 + (hash(Math.floor(t * 30) + 3) - 0.5) * shake, 10), V(0, 0, 0), 46, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.lightAtCamera(1, 4, 2); ctx.light.set(0, 8 - n, 2);
      ctx.bg = COL('#07050d').multiplyScalar(1 - 0.6 * info.u);
      ctx.post.flash = n ? 0.2 * Math.exp(-last * 12) : 0;
      ctx.post.vignette = 0.5 + 0.3 * info.u;
    },
  };
}

// 18. drop 1: the dragon falls. Cliffs rush up past; the ring tumbles in the middle of the shaft; the kick shakes the world
function plunge(ctx, span) {
  const { beat, looks } = ctx;
  const g = new THREE.Group();
  const ring = body(ctx, 'thermal-cam', 72, 7); g.add(ring.mesh);
  const R = 3.2, sz = ringSize(R, 0.5, 72, 7);
  const NS = 220, slabs = instanced(geo.box(1, 1, 1), looks.mat('thermal-cam'), NS); g.add(slabs);
  const NS2 = 90, slabs2 = instanced(geo.box(1, 1, 1), looks.mat('brushed-anodized'), NS2); g.add(slabs2);
  const r = rng(5), S = Array.from({ length: NS + NS2 }, () => ({ a: r() * TAU, d: 8 + r() * 9, y: r() * 120, w: 1 + r() * 3, h: 2 + r() * 9, s: r() }));
  const sheet = new THREE.Mesh(geo.plane(60, 60), looks.basic('#ffd9a8', { ...add('#ffd9a8'), opacity: 0.5, side: THREE.DoubleSide })); sheet.rotation.x = -Math.PI / 2; g.add(sheet);
  const mid = (beat.ev.impact || []).find(x => x > span.t0 + 1 && x < span.t1) ?? span.t0 + 13.7;
  const kicks = hitsIn(beat.ev.kick, span.t0 - 0.05, span.t1);
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const k = t - span.t0, kick = beat.env('kick', t, 0.13), snare = beat.env('snare', t, 0.1);
      const fallen = 14 * k + 3 * k * k * 0.1 + stepPhase(kicks, t, 0.1) * 2.5;   // accelerating, lurching on the kicks
      const put2 = (mesh, list, off) => {
        list.forEach((o, i) => {
          const y = ((o.y + fallen) % 120) - 70;
          put(mesh, i, Math.cos(o.a) * o.d, y, Math.sin(o.a) * o.d, 0, -o.a, 0, o.w, o.h, o.w * 0.8);
        });
        mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true;
      };
      put2(slabs, S.slice(0, NS)); put2(slabs2, S.slice(NS));
      ring.mesh.rotation.set(k * 1.7 + kick * 0.3, k * 0.9, k * 1.1);
      ring.lay(ringPath(R), { ...sz, flow: -k * 6, lift: 0.1 + 0.6 * kick, thick: 0.5 });
      // halfway: it breaks through a lit ceiling (the impact)
      const since = t - mid;
      sheet.visible = since > -1.2 && since < 0.4;
      sheet.position.y = -since * 22;
      const second = t > mid;
      const roll = second ? (t - mid) * 0.35 : 0;
      ctx.cam.want(V((hash(Math.floor(t * 40)) - 0.5) * kick * 0.6, 7 + (hash(Math.floor(t * 40) + 9) - 0.5) * kick * 0.6, 6.5), V(0, -2, 0), second ? 62 : 54, 9, V(Math.sin(roll), Math.cos(roll), 0));
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.35; ctx.lightAtCamera(2, 3, 2);
      ctx.light.set(0, 4 + 3 * snare, 3);
      ctx.bg = COL('#100406');
      ctx.fog = 0.03;
      ctx.post.zoom = 0.35 + 0.5 * kick;
      ctx.post.aberration = 0.25 * kick + (since > 0 && since < 1 ? 0.8 * (1 - since) : 0);
      ctx.post.flash = since > 0 && since < 0.5 ? 0.7 * (1 - since * 2) : 0;
    },
  };
}

// the forty floors: square slabs, each eight pieces round a square hole, each a little turned (a tunnel of holes)
function floorStack(ctx, n, D, shader) {
  const m = instanced(geo.box(1, 1, 1), ctx.looks.mat(shader), n * 8);
  const lights = instanced(geo.torus(1, 0.03, 4, 4), ctx.looks.basic('#ffe0a8', add('#ffe0a8')), n);
  const P = [];
  for (let i = 0; i < n; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) P.push({ i, a, b, s: hash(i * 9.1 + a * 3 + b * 7) });
  return {
    m, lights, P,
    lay(fn) {     // fn(piece, floorIndex) -> {x,y,z, rx, ry, rz, s} or null
      let k = 0;
      for (const p of P) {
        const o = fn(p);
        if (!o) continue;
        put(m, k++, o.x, o.y, o.z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz);
      }
      m.count = k; m.instanceMatrix.needsUpdate = true;
    },
  };
}
const FL = 2.4;   // slab piece size
function floorPiece(p, y, twist) {
  const c = Math.cos(twist), s = Math.sin(twist), x = p.a * FL, z = p.b * FL;
  return { x: x * c - z * s, y, z: x * s + z * c, rx: 0, ry: -twist, rz: 0, sx: FL * 0.98, sy: 0.4, sz: FL * 0.98 };
}

// 19. the gap: stillness; straight down a shaft of forty floors with holes in them, the music box lighting one at a time
function holes(ctx, span) {
  const { music } = ctx;
  const g = new THREE.Group();
  const N = 40, D = 2.6, st = floorStack(ctx, N, D, 'star-sapphire'); g.add(st.m); g.add(st.lights);
  const glow = new THREE.Mesh(geo.sphere(1.2, 16), ctx.looks.basic('#ffe7b0', add('#ffe7b0'))); glow.position.y = -N * D - 2; g.add(glow);
  st.lay(p => floorPiece(p, -p.i * D, p.i * 0.07));
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const gi = music.index('glock', t), e = music.env('glock', t, 0.5);
      let k = 0;
      for (let i = 0; i < N; i++) {
        const lit = gi > 0 && (gi - 1) % N === i;
        const b = lit ? 0.6 + e : (i < gi ? 0.25 : 0);
        if (b < 0.01) continue;
        put(st.lights, k++, 0, -i * D + 0.25, 0, Math.PI / 2, 0, Math.PI / 4 + i * 0.07, FL * 0.72, FL * 0.72, b * 3);
      }
      st.lights.count = k; st.lights.instanceMatrix.needsUpdate = true;
      ctx.cam.want(V(0.01, 13, 0), V(0, -30, 0), 40, 3, V(0, 0, -1));
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.2; ctx.light.set(0, 3, 0.5);
      ctx.bg = COL('#040305');
      ctx.fog = 0.012;
    },
  };
}

// 20. drop 2: the ring smashes down through the floors, one per kick, the pieces thrown out; church bells under it;
// the big impacts throw the camera; at the end it hits the bottom
function floors(ctx, span) {
  const { beat, music } = ctx;
  const g = new THREE.Group();
  const kicks = hitsIn(beat.ev.kick, span.t0 - 0.05, span.t1 - 0.3);
  const N = Math.min(70, kicks.length + 2), D = 4.2;
  const st = floorStack(ctx, N, D, 'thermal-cam'); g.add(st.m);
  const ring = body(ctx, 'kintsugi', 72, 7); g.add(ring.mesh);
  const R = 2.6, sz = ringSize(R, 0.5, 72, 7);
  const ground = new THREE.Mesh(geo.cyl(30, 30, 0.4, 48), ctx.looks.mat('brushed-anodized')); ground.position.y = -N * D - 0.2; g.add(ground);
  const dust = new THREE.Mesh(geo.ring(0.8, 1.0, 64), ctx.looks.basic('#ffd8b0', { ...add('#ffd8b0'), opacity: 0.6, side: THREE.DoubleSide })); dust.rotation.x = -Math.PI / 2; g.add(dust);
  const impacts = hitsIn(beat.ev.impact, span.t0 + 0.5, span.t1 + 1);
  const bottom = span.t1 - 0.25;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const n = passed(kicks, t), ph = stepPhase(kicks, t, 0.11, easeIn);
      const land = smooth(bottom - 0.4, bottom, t);
      const y = lerp(-(ph) * D + 1.4, -N * D + 1, land);
      st.lay(p => {
        const tb = kicks[p.i];
        const age = tb !== undefined ? t - tb : -1;
        if (p.i < n - 6 || p.i > n + 8) return null;
        const o = floorPiece(p, -p.i * D, p.i * 0.11);
        if (age > 0) {       // shattered: thrown outward and down, tumbling
          const big = impacts.some(x => Math.abs(x - tb) < 0.08) ? 2.2 : 1;
          const v = (5 + p.s * 6) * big;
          o.x += p.a * v * age; o.z += p.b * v * age; o.y += 3 * age - 14 * age * age;
          o.rx = age * (3 + p.s * 5) * p.b; o.rz = age * (2 + p.s * 4) * p.a;
          if (age > 2) return null;
        }
        return o;
      });
      ring.mesh.position.y = y;
      ring.mesh.rotation.set(-Math.PI / 2 + 0.3 * Math.sin(t * 2), t * 0.7, 0);
      const kick = beat.env('kick', t, 0.12), imp = env(impacts, t, 0.35);
      ring.lay(ringPath(R), { ...sz, flow: t * 4, lift: 0.15 + 0.5 * kick, thick: 0.5 });
      const hit = t > bottom ? t - bottom : -1;
      dust.visible = hit > 0;
      dust.position.y = -N * D + 0.1; dust.scale.setScalar(1 + Math.max(0, hit) * 14);
      const sh = (kick * 0.5 + imp * 1.6) * (1 - land);
      ctx.cam.want(V(6 + (hash(Math.floor(t * 40)) - 0.5) * sh, y + 7 + (hash(Math.floor(t * 40) + 5) - 0.5) * sh, 8), V(0, y - 3, 0), 52 + imp * 10, 10);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = 0.35; ctx.lightAtCamera(2, 3, 2);
      ctx.light.set(2, y + 5 + 2 * music.env('bells', t, 0.6), 3);
      ctx.bg = COL('#0d0306');
      ctx.fog = 0.03;
      ctx.post.aberration = 0.3 * kick + 0.9 * imp;
      ctx.post.flash = 0.45 * imp + (hit > 0 ? 0.8 * Math.exp(-hit * 6) : 0);
      ctx.post.zoom = 0.2 * kick + 0.6 * imp;
    },
  };
}

// ================================================================ M4 THE DISSOLVE: the tape slows the world to one frame
// tape time: seconds of motion the slowing tape lets through (speed 1 -> 0.45 over 299.1..310.3, then a stop to 312.9)
function tapeTime(t) {
  const a = 299.143, b = 310.286, c = 312.857;
  if (t < a) return t;
  if (t < b) { const d = t - a; return a + d - 0.55 * d * d / (2 * (b - a)); }
  const tb = a + (b - a) - 0.55 * (b - a) / 2;
  if (t < c) { const d = t - b, D = c - b; return tb + 0.45 * (d - d * d / (2 * D)); }
  return tb + 0.45 * (c - b) / 2;
}
function dissolve(ctx, span) {
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.cyl(40, 40, 0.3, 48), ctx.looks.basic('#1a1412')); ground.position.y = -3.2; g.add(ground);
  // the ring lies broken in arcs; shards float up in slow motion
  const arcs = [];
  for (let i = 0; i < 6; i++) { const b = body(ctx, 'kintsugi', 14, 6); g.add(b.mesh); arcs.push(b); }
  const NS = 140, sh = instanced(geo.box(1, 1, 1), ctx.looks.mat('thermal-cam'), NS); g.add(sh);
  const r = rng(3), S = Array.from({ length: NS }, () => [(r() - 0.5) * 22, r() * 2, -r() * 16, 0.2 + r() * 0.9, r() * 6, 0.3 + r()]);
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const tau = tapeTime(t) - span.t0;
      arcs.forEach((a, i) => {
        const a0 = i / 6 * TAU + 0.2 * hash(i);
        a.mesh.position.set(Math.cos(a0) * 1.2 + hash(i * 3) - 0.5, -2.6 + tau * 0.03 * (i % 3), -6 + Math.sin(a0) * 1.2);
        a.mesh.rotation.set(-Math.PI / 2 + (hash(i * 5) - 0.5) * 0.8 + tau * 0.01 * i, a0 + tau * 0.02, 0);
        a.lay((x, out) => out.set(Math.cos(a0 + x * 0.85) * 3.2, Math.sin(a0 + x * 0.85) * 3.2, 0), { ...ringSize(3.2, 0.45, 84, 6), lift: 0.3, thick: 0.5, taper: s => smooth(0, 0.15, s) * smooth(1, 0.85, s) });
      });
      S.forEach((s, i) => put(sh, i, s[0], -3 + s[1] + tau * s[5] * 0.25, s[2] - 4, tau * 0.1 * s[4], tau * 0.07, s[4], s[3] * 0.5));
      sh.count = NS; sh.instanceMatrix.needsUpdate = true;
      ctx.cam.want(V(0, 1.2, 12), V(0, -1.5, -6), 40, 2);
      if (info.k < 0.05) ctx.cam.cut();
      const stop = smooth(310.3, 312.9, t), gone = smooth(312.9, span.t1 + 0.5, t);
      ctx.light.set(-3, 6, 2);
      ctx.bg = COL('#0b0807');
      ctx.post.sat = lerp(1, 0.08, clamp(info.u * 1.15));
      ctx.post.trail = 0.75 * (1 - stop) * clamp(info.u * 3);
      ctx.post.dim = 0.15 * stop + 0.8 * gone;
      ctx.post.vignette = 0.5;
    },
  };
}

// stretch 8: the breath. After the stop: black and hiss; one faint circle breathes once; then (the Turn begins on the
// guitar) the ring of scales comes back close, slow, warm
function breath(ctx, span) {
  const g = new THREE.Group();
  const circle = new THREE.Mesh(geo.torus(3.2, 0.012, 160, 4), ctx.looks.basic('#e6dccb', { transparent: true, opacity: 0, depthWrite: false })); g.add(circle);
  const ring = body(ctx, 'hollow-rind', 80, 7); g.add(ring.mesh);
  const tTurn = ctx.resolve({ beat: 734 });
  return {
    group: g,
    update(t, info) {
      const k = t - span.t0;
      const br = Math.sin(clamp((t - span.t0 - 3) / 9) * Math.PI);
      circle.material.opacity = 0.35 * br * (1 - smooth(tTurn + 1, tTurn + 4, t));
      circle.scale.setScalar(1 + 0.12 * br);
      const on = easeInOut(smooth(tTurn, tTurn + 5, t));
      ring.mesh.visible = on > 0.01;
      ring.lay(ringPath(3.2), { ...ringSize(3.2, 0.42, 80, 7), flow: (t - tTurn) * 0.5, lift: 0.3, thick: 0.5, vis: on });
      ctx.cam.want(V(0, 0.3, 10), V(0, 0.2, 0), 40, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(1.5, 3, 6);
      ctx.bg = COL('#000000').lerp(COL('#0c0a08'), on);
      ctx.post.grain = 0.35; ctx.post.vignette = 0.6;
      g.scale.setScalar(1 - 0.2 * easeIn(info.out));
    },
  };
}

// ================================================================ THE TURN (70)
// the seam of the ring: a glint where the mouth meets the tail, never the mouth. The scales flow into it; while he asks
// "what am I eating?" the ring holds its breath (stops)
function almostRing(ctx, span) {
  const g = new THREE.Group(); g.position.set(0, 0.2, -4);
  const ring = body(ctx, 'hollow-rind', 80, 7); g.add(ring.mesh);
  const R = 3.2, sz = ringSize(R, 0.42, 80, 7);
  const glint = new THREE.Mesh(geo.sphere(0.16, 16), ctx.looks.basic('#fff4dc', add('#fff4dc'))); glint.position.set(0, R, 0.3); g.add(glint);
  const halo = new THREE.Mesh(geo.torus(4.3, 0.01, 160, 4), ctx.looks.basic('#cfd8ff', { transparent: true, opacity: 0, depthWrite: false })); g.add(halo);
  const al = lineAt(ctx, "If I'm the dragon"), held = al ? [al.t, al.end] : [0, 0];
  const end = lineAt(ctx, 'The end')?.t ?? span.t0 + 7;
  const rate = 0.5, tTurn = ctx.resolve({ beat: 734 });
  const flowAt = t => (t - tTurn - clamp(t - held[0], 0, held[1] - held[0])) * rate;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      ring.lay(ringPath(R), { ...sz, flow: flowAt(t), lift: 0.3 - 0.2 * ctx.almost, thick: 0.5 });
      const e = Math.exp(-Math.max(0, t - end) * 1.5) * (t > end ? 1 : 0);
      glint.scale.setScalar(0.6 + 0.4 * Math.sin(t * 2) + 3 * e - 0.5 * ctx.almost);
      halo.material.opacity = 0.3 * Math.max(ctx.voices.hollis || 0, ctx.voices.vera || 0);
      halo.scale.setScalar(1 + 0.05 * Math.sin(t));
      ctx.light.set(1.5, 3.5 - 2 * ctx.almost, 5);
      ctx.bg = COL('#0c0a08').multiplyScalar(1 - 0.6 * ctx.almost);
    },
  };
}

// let go: the ring opens at the seam, straightens into one upright line (only a man); then a drawer of folded notes
function letGo(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0.2, -4);
  const ring = body(ctx, 'hollow-rind', 80, 7); g.add(ring.mesh);
  const R = 3.2;
  const tGo = lineAt(ctx, 'And if I let go')?.t ?? span.t0, tMan = ctx.resolve({ beat: 810 });
  const tDrawer = lineAt(ctx, "It's a drawer")?.t ?? span.t0 + 10, tRead = lineAt(ctx, 'in a hand')?.t ?? span.t0 + 14;
  const drawer = new THREE.Group(); drawer.position.set(0, -2.6, 1.5); g.add(drawer);
  const box = (w, h, d, x, y, z) => { const m = looks.mesh(geo.box(w, h, d), 'encaustic-wax'); m.position.set(x, y, z); drawer.add(m); };
  box(3.4, 0.08, 2, 0, 0, 0); box(3.4, 0.5, 0.08, 0, 0.25, 1); box(3.4, 0.5, 0.08, 0, 0.25, -1); box(0.08, 0.5, 2, 1.7, 0.25, 0); box(0.08, 0.5, 2, -1.7, 0.25, 0);
  const NN = 36, notes = instanced(geo.box(1, 1, 1), looks.basic('#e9dfc8'), NN); drawer.add(notes);
  const ink = instanced(geo.box(1, 1, 1), looks.basic('#5a4a3c'), NN * 3); drawer.add(ink);
  const r = rng(21), N = Array.from({ length: NN }, () => [(r() - 0.5) * 3, (r() - 0.5) * 1.7, r() * TAU, r(), r()]);
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const gap = easeInOut(smooth(tGo + 1, tMan - 1, t)), str = easeInOut(smooth(tMan - 2.5, tMan + 1, t));
      const small = lerp(1, 0.62, str);
      ring.mesh.scale.setScalar(small);
      ring.mesh.position.y = str * 0.6;
      ring.lay(ringPath(R, gap * 0.45, str, 3.6), { ...ringSize(R, 0.42, 80, 7), r: lerp(0.42, 0.22, str), len: lerp(0.45, 0.22, str), flow: 0, lift: 0.3, thick: 0.5, taper: openTaper(gap) });
      const d = easeOut(smooth(tDrawer, tDrawer + 2.5, t)), read = smooth(tRead, tRead + 3, t);
      drawer.visible = d > 0.01;
      drawer.position.z = lerp(-3, 1.6, d); drawer.position.y = -2.6;
      let ki = 0;
      N.forEach((n, i) => {
        const lift = read * (0.3 + n[3] * 1.8), spin = read * (n[4] - 0.5) * 2;
        const fold = 0.4 + 0.5 * read * n[4];
        put(notes, i, n[0], 0.15 + i * 0.012 + lift, n[1], -Math.PI / 2 + fold * 0.6 + spin, 0, n[2], 0.55, 0.38, 0.012);
        for (let j = 0; j < 3; j++) if (read > 0.2) put(ink, ki++, n[0] + (j - 1) * 0.02, 0.165 + i * 0.012 + lift, n[1] + (j - 1) * 0.09, -Math.PI / 2 + fold * 0.6 + spin, 0, n[2] + hash(i + j) * 0.6, 0.4 * hash(i * 3 + j), 0.025, 0.014);
      });
      notes.count = NN; ink.count = ki; notes.instanceMatrix.needsUpdate = ink.instanceMatrix.needsUpdate = true;
      ctx.light.set(0, 4.5, 4 - 2 * str);
      ctx.bg = COL('#0c0a08');
    },
  };
}

// the child: good and still. One chair too tall, two small feet that don't touch the floor, one pool of light
function child(ctx, span) {
  const g = new THREE.Group(); g.position.set(2.6, -2.4, -5);
  const c = chair(ctx.looks, 'gouache-flat'); c.scale.setScalar(2.2); g.add(c);
  const feet = [];
  for (const x of [-0.18, 0.18]) { const f = ctx.looks.mesh(geo.capsule(0.07, 0.55), 'gouache-flat'); f.position.set(x, 0.62, 0.7); g.add(f); feet.push(f); }
  const pool = new THREE.Mesh(geo.ring(0.01, 2.4, 64), ctx.looks.basic('#f3dcb2', { ...add('#f3dcb2'), opacity: 0.12 })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.01; g.add(pool);
  const good = lineAt(ctx, 'I was so good')?.t ?? span.t1 - 8;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      const k = easeOut(clamp(info.k / 2));
      g.scale.setScalar(Math.max(0.001, k));
      const warm = smooth(good, good + 3, t);
      pool.material.opacity = 0.1 + 0.12 * warm;
      pool.scale.setScalar(1 + 0.4 * warm);
      feet.forEach((f, i) => { f.rotation.x = Math.PI / 2 - 0.25 + 0.04 * Math.sin(t * 0.7 + i); });
      ctx.light.set(2.6, 3, 0);
      ctx.bg = COL('#070605');
    },
  };
}

// the footprint: prints appear only once the walker has stepped out of them; they walk a circle; look back:
// there it is, the ring again, made of footprints. "Get up": they lift into the climb
function prints(ctx, span) {
  const g = new THREE.Group(); g.position.set(0, -2.6, -7);
  const floor = new THREE.Mesh(geo.cyl(30, 30, 0.2, 48), ctx.looks.basic('#0d0b09')); floor.position.y = -0.1; g.add(floor);
  const NS = 22, pr = instanced(geo.sphere(0.5, 14), ctx.looks.basic('#f4c873'), NS); g.add(pr);
  const step = 2 * ctx.beat.spb, tW = span.t0 + 0.2, R = 3.6;
  const tLook = lineAt(ctx, 'So I go round')?.t ?? span.t0 + 14, tThere = lineAt(ctx, 'and there it is')?.t ?? tLook + 3;
  const tGood = lineAt(ctx, 'I was good')?.t ?? tThere + 2.5;
  const tUp = (ctx.music.voices.deacon?.words || []).find(w => w.t > span.t0 + 10 && /get/i.test(w.text))?.t ?? span.t1 - 3;
  return {
    group: g,
    update(t, info) {
      if (info.out > 0) { g.visible = false; return; }
      g.visible = true;
      let k = 0;
      const lift = easeInOut(smooth(tUp, span.t1 + 1, t)), glow = smooth(tThere, tThere + 1.5, t);
      for (let i = 0; i < NS; i++) {
        const tf = tW + i * step, seen = clamp((t - tf - step * 1.2) / 0.6);      // appears only after the next step
        if (seen <= 0) continue;
        const a = -Math.PI / 2 + i / NS * TAU, side = i % 2 ? 0.22 : -0.22;
        const x = Math.cos(a) * (R + side), z = Math.sin(a) * (R + side);
        put(pr, k++, x, 0.02 + lift * (3 + i * 0.12), z, 0, -a, 0, 0.45 * seen * (1 + 0.25 * glow), 0.05 + 0.08 * glow, 1.0 * seen * (1 + 0.25 * glow));
      }
      pr.count = k; pr.instanceMatrix.needsUpdate = true;
      const look = easeInOut(smooth(tLook, tLook + 3.5, t));
      if (look > 0) {
        ctx.cam.want(V(0, lerp(1, 13, look), lerp(12, 4, look)), V(0, -2.6, -7 + look * 0.5), 42, 2);
        ctx.textLock = look; ctx.post.scrim = 0.2 * look;
      }
      ctx.light.set(0, 3 + 3 * glow, -7);
      ctx.bg = COL('#080706');
      ctx.post.sat = 0.75 + 0.35 * smooth(tGood, tGood + 2, t);
    },
  };
}

// ================================================================ M5 THE CLIMB: the ring opened into a helix that rises
// forever (one turn per Shepard cycle at first, faster each section); the album's motifs arrive and ride it
const SHEP0 = 403.714, SHEPC = 13.714;
// rise (in turns) as a pure function of t: piecewise constant rates, summed
const RATES = [[417.43, 0.6], [444.86, 1], [472.29, 1.6], [499.71, 2.2], [523.71, 0.5]];
function riseAt(t) {
  let acc = 0;
  for (let i = 0; i < RATES.length; i++) {
    const [a, r] = RATES[i], b = i + 1 < RATES.length ? RATES[i + 1][0] : Infinity;
    if (t <= a) break;
    acc += (Math.min(t, b) - a) * r / SHEPC;
  }
  return acc;
}
// the montage lines bring the motifs (song index per line)
const MONTAGE = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9], [10], [11]];
function helixWorld(ctx) {
  const g = new THREE.Group();
  const H = 3.4, TURNS = 11, ROWS = 40;
  const hel = body(ctx, 'labradorite', ROWS * TURNS, 6); g.add(hel.mesh);
  const R = 4.6;
  const path = (s, out) => { const a = s * TURNS * TAU; return out.set(Math.cos(a) * R, s * TURNS * H - 5 * H, Math.sin(a) * R); };
  hel.lay(path, { ...ringSize(R, 0.5, ROWS, 6), ref: YAX, lift: 0.4, thick: 0.5 });
  // the stairs round the outside: a step for every sixteenth of a turn
  const NSt = 16 * TURNS, steps = instanced(geo.box(1, 1, 1), ctx.looks.mat('brushed-anodized'), NSt); g.add(steps);
  for (let i = 0; i < NSt; i++) { const a = i / 16 * TAU + 0.4; put(steps, i, Math.cos(a) * 7.4, i / 16 * H - 5 * H - 0.6, Math.sin(a) * 7.4, 0, -a, 0, 1.0, 0.22, 2.6); }
  steps.count = NSt; steps.instanceMatrix.needsUpdate = true;
  const top = new THREE.Mesh(geo.sphere(2.5, 24), ctx.looks.basic('#fff3da', add('#fff3da'))); top.position.y = 6 * H + 10; g.add(top);
  return { group: g, H, R, inner: [hel.mesh, steps] };
}
function climb(ctx, span) {
  const { beat, music } = ctx;
  const root = new THREE.Group();
  const w = helixWorld(ctx); root.add(w.group);
  const ms = motifSet(ctx); root.add(ms.group);
  const lines = ctx.song.lines.filter(l => l.t >= ctx.resolve({ beat: 1037 }) && l.t < ctx.resolve({ beat: 1101 }));
  const arrive = new Array(12).fill(Infinity);
  MONTAGE.forEach((ids, li) => ids.forEach(i => { arrive[i] = lines[li]?.t ?? ctx.resolve({ beat: 1038 + li * 8 }); }));
  const T = s => ctx.resolve({ beat: s });
  const tB = T(1038), tC = T(1102), tD = T(1166);
  const rises = wordsOf(ctx, 'lead', tD, T(1222)).filter(x => /^rise/i.test(x.text)).map(x => x.t);
  const top = (ctx.song.lines.find(l => l.t >= tD && /and i rise/i.test(l.text)) || {}).end ?? T(1206);
  return {
    group: root,
    update(t, info) {
      if (info.out > 0) { root.visible = false; return; }
      root.visible = true;
      const S = sectionAt(beat.beat(t)).name;
      const rise = riseAt(t) + (S === 'D' ? stepPhase(rises, t, 0.6, k => backOut(k, 1.4)) * 0.35 : 0);
      // the world sinks one turn per turn of rise; seamless because the helix repeats every turn
      const f = rise - Math.floor(rise);
      w.group.position.y = -f * w.H;
      w.group.rotation.y = 0;
      // motifs ride the helix: they rise with us, circling it
      const spin = t * 0.25;
      ms.list.forEach((m, i) => {
        const on = easeOut(clamp((t - arrive[i]) / 1.2));
        m.visible = on > 0.01;
        const a = i / 12 * TAU + spin, yy = ((i * 0.37) % 1) * 3 + 2;
        m.position.set(Math.cos(a) * (w.R + 1.4), yy + (1 - on) * -6, Math.sin(a) * (w.R + 1.4));
        m.rotation.y = -a + t * 0.3;
        m.scale.setScalar(Math.max(0.001, on * 1.6 * (1 + 0.15 * beat.env('kick', t, 0.15))));
      });
      // cameras: A inside looking up the spiral; B outside, the motifs going round; C wide; D inside again
      const kick = beat.env('kick', t, 0.14);
      if (S === 'A' || S === 'D') {
        const sw = S === 'D' ? smooth(top - 0.3, top + 0.8, t) : 0;
        ctx.cam.want(V(0.6, -1, 0.6), V(0, 30, 0.5), 70 + 8 * sw, 3, V(0, 0, -1));
      } else if (S === 'B') {
        ctx.cam.want(V(Math.sin(t * 0.08) * 15, 3, Math.cos(t * 0.08) * 15), V(0, 4, 0), 46, 2);
      } else {
        ctx.cam.want(V(Math.sin(t * 0.12) * 18, -2 + kick * 0.3, Math.cos(t * 0.12) * 18), V(0, 6, 0), 54, 3);
      }
      if (info.k < 0.05 || Math.abs(t - tB) < 0.04 || Math.abs(t - tC) < 0.04 || Math.abs(t - tD) < 0.04) ctx.cam.cut();
      ctx.textLock = 1; ctx.post.scrim = S === 'B' ? 0.2 : 0.3;
      ctx.lightAtCamera(2, 3, 3); ctx.light.set(0, 12, 2);
      ctx.bg = COL('#0a0718').lerp(COL('#1f1830'), 0.5 + 0.5 * Math.sin(f * TAU));
      ctx.fog = 0.022;
      const flare = S === 'D' ? Math.exp(-Math.max(0, t - top) * 1.5) * (t > top ? 1 : 0) : 0;
      ctx.post.flash = 0.5 * flare + 0.12 * env(hitsIn(beat.ev.crash, span.t0, span.t1), t, 0.3);
      ctx.post.sat = 1.15;
    },
  };
}

// stretch 9: the held chord. The helix closes into one ring again; the twelve motifs ride it, turning; it keeps rising
// (the stairs still sink past) and never arrives; the tape hiss takes it
function gathering(ctx, span) {
  const { beat } = ctx;
  const root = new THREE.Group();
  const w = helixWorld(ctx); root.add(w.group);
  w.inner[0].visible = false;
  const ring = body(ctx, 'labradorite', 120, 7); root.add(ring.mesh);
  const R = 5.2, sz = ringSize(R, 0.5, 120, 7);
  const ms = motifSet(ctx); root.add(ms.group);
  const line = new THREE.Mesh(geo.box(1, 0.04, 0.04), ctx.looks.basic('#d9ecff', add('#d9ecff'))); line.position.set(0, 7, -6); root.add(line);
  return {
    group: root,
    update(t, info) {
      const end = span.t1;
      const rise = riseAt(t), f = rise - Math.floor(rise);
      w.group.position.y = -f * w.H;
      const turn = t * 0.12;
      ring.mesh.rotation.set(-Math.PI / 2 + 0.38, 0, 0);
      ring.lay(ringPath(R), { ...sz, flow: t * 0.9, lift: 0.4, thick: 0.5 });
      ms.list.forEach((m, i) => {
        const a = i / 12 * TAU + turn;
        // on the ring (tilted like the ring)
        const x = Math.cos(a) * R, yr = Math.sin(a) * R;
        m.visible = true;
        m.position.set(x, yr * Math.sin(0.38) + 0.9, -yr * Math.cos(0.38));
        m.rotation.y = -a + t * 0.2;
        m.scale.setScalar(1.5 + 0.1 * Math.sin(t + i));
      });
      const g = ctx.music.gate('eguitar', t, 0.6);
      line.scale.set(Math.max(0.01, 50 * g), 1, 1);
      const out = smooth(end - 6, end, t);
      ctx.cam.want(V(Math.sin(t * 0.05) * 1.5, 5.5 + info.u * 1.5, 6.8), V(0, -0.2 + info.u, -0.5), 58, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 8, 4);
      ctx.bg = COL('#0a0718').multiplyScalar(1 - out);
      ctx.fog = 0.02;
      ctx.post.grain = 0.2 + 0.4 * info.u;
      ctx.post.dim = 0.92 * out;
      ctx.post.vignette = 0.5;
    },
  };
}

// ================================================================ the shader score
function shade(t, ctx) {
  const L = ctx.looks, b = ctx.beat, bt = b.beat(t), S = sectionAt(bt), mv = S.mv, m = ctx.music;
  const kick = b.env('kick', t, 0.12), snare = b.env('snare', t, 0.1), bells = m.env('bells', t, 0.8);
  const pv = L.P('portal-vortex'), lab = L.P('labradorite'), ano = L.P('brushed-anodized'), kin = L.P('kintsugi');
  const wax = L.P('encaustic-wax'), th = L.P('thermal-cam'), rind = L.P('hollow-rind'), pr = L.P('prism-dispersion'), sap = L.P('star-sapphire');
  const P = ctx.post, tape = ctx.tape;
  if (mv === 'm1') {
    // Berlin: cold, slow, matte; the chorus wakes the metal on the motorik kick and the bells flash the stone
    const ch = S.name === 'ch1' ? 1 : 0;
    pv.set('uTwist', 0.4 + 0.8 * ch).set('uSpeed', 0.08).color('uBandA', '#6f94c8', 0.8).color('uBandB', '#c9d8ee', 0.7);
    lab.set('uFlashAmt', 0.7 + 1.2 * bells + 0.5 * ch * kick).set('uWindow', 0.7).color('uFlashC', '#9fd0ff', 0.8);
    ano.set('uSheen', 0.5 + 1.2 * kick).color('uDyeA', '#5b7fb5', 0.8).set('uFade', Math.sin(bt / 6 * Math.PI) * 0.8);
    kin.set('uWidth', 0.012).color('uGold', '#b9c8e0', 0.7);
    wax.set('uGlow', 0.3).color('uWax', '#9fb3c8', 0.6);
    th.set('uGain', 0.35).set('uBias', -0.1);
    sap.set('uStarAmt', 0.6 + 1.2 * bells).set('uReach', 0.4 + 0.3 * ch);
    pr.set('uDisp', 0.02);
    P.sat = Math.min(P.sat, 0.82);
  } else if (mv === 'm2') {
    // folk: warm, glossy, pumping; the gold cracks open on the snare, the wax glows with the fire
    pv.set('uTwist', 1.4 + 0.9 * kick).set('uSpeed', 0.6);
    lab.set('uFlashAmt', 0.8 + 0.8 * kick).color('uFlashA', '#ff8a2e', 0.6);
    ano.color('uDyeB', '#e0a030', 0.7).set('uSheen', 1 + 0.6 * snare);
    kin.set('uWidth', 0.04 + 0.04 * snare).set('uGlint', 1.4).set('uBranch', 1.2);
    wax.set('uGlow', 1.5 + 0.5 * kick).set('uDepth', 1.6);
    th.set('uGain', 0.9);
    sap.color('uBody', '#8f3a14', 0.6).set('uStarAmt', 1.2);
    pr.set('uDisp', 0.08);
    P.sat = Math.max(P.sat, 1.12);
  } else if (mv === 'm3') {
    const drop = S.name === 'drop' || S.name === 'drop2', build = S.name === 'build';
    if (build) {        // take everything away before the drop: still, slow, closing
      pv.set('uTwist', lerp(1.2, 0.1, S.u)).set('uSpeed', lerp(0.4, 0, S.u));
      kin.set('uWidth', 0.03 + 0.1 * S.u * S.u);
      lab.set('uFlashAmt', 0.2);
      th.set('uGain', lerp(0.9, 0.5, S.u));
    } else if (drop) {  // the fall: hot, fractured, the whirlpool runs downward and hard on the kick
      pv.set('uTwist', 3.2 + kick).set('uSpeed', -1.8);
      kin.set('uWidth', 0.12 + 0.02 * kick).set('uGlint', 2);
      lab.set('uFlashAmt', 0.6 + 1.4 * kick).set('uWindow', 1);
      th.set('uGain', 1.3 + 0.3 * kick).set('uBands', 26 + 12 * kick).set('uBias', 0.15);
      ano.set('uSheen', 2 * snare).set('uBrush', 2);
      pr.set('uDisp', 0.12 + 0.18 * kick);
    } else {            // the gap: frozen, cold, precise
      pv.set('uTwist', 0).set('uSpeed', 0);
      kin.set('uWidth', 0.1).set('uGlint', 0.6 + m.env('glock', t, 0.4));
      th.set('uGain', 0.5).set('uBands', 0);
      lab.set('uFlashAmt', m.env('glock', t, 0.4) * 1.5);
    }
  } else if (mv === 'm4') {
    // the dissolve and the Turn: what happens nowhere else. Every moving material slows with the tape and then turns
    // backwards (looking back); the stone goes dull, the gold cracks close, the rind unwinds
    const sp = S.name === 'diss' ? tape.speed : -0.35;
    pv.set('uTwist', S.name === 'diss' ? 1.2 * tape.speed : 0.2).set('uSpeed', 0.6 * sp);
    rind.set('uSpin', 0.4 * sp).set('uWidth', S.name === 'turn' ? lerp(0.56, 0.22, S.u) : 0.56).set('uTurns', 2.4);
    lab.set('uFlashAmt', 0);
    kin.set('uWidth', S.name === 'turn' ? 0.008 : 0.05);
    th.set('uGain', 0.45).set('uBands', 0);
    sap.set('uStarAmt', 0.3);
    wax.set('uGlow', 0.6);
    ano.set('uSheen', 0.25);
    pr.set('uDisp', 0);
  } else {
    // the climb: everything rises in sawtooth cycles with the Shepard tone (a cycle per 13.7 s) and never resolves
    const sh = ((t - SHEP0) / SHEPC) % 1, up = clamp((bt - 974) / 248);
    pv.set('uTwist', 0.8 + 2.2 * up + 0.6 * kick).set('uSpeed', 0.3 + 0.9 * up);
    lab.set('uFlashAmt', 0.4 + 1.2 * sh + 0.5 * bells).set('uWindow', 0.5 + 0.5 * sh);
    ano.set('uFade', lerp(-1.5, 2.5, sh)).set('uSheen', 1.2);
    pr.set('uDisp', 0.05 + 0.2 * up).set('uCore', 1 + sh);
    sap.set('uStarAmt', 0.6 + 1.2 * sh).set('uReach', 0.3 + 0.6 * sh);
    kin.set('uWidth', lerp(0.03, 0.008, up)).set('uGlint', 1 + bells);
    rind.set('uSpin', 0.3).set('uTurns', 3 + 3 * sh);
    wax.set('uGlow', 1.2);
    th.set('uGain', 1.0);
    if (S.name === 'hold') { lab.set('uFlashAmt', 0.6 + 0.6 * sh); pv.set('uSpeed', 0.15); }
  }
}

// ================================================================ motif: the ouroboros, small
function motif(ctx) {
  const b = body(ctx, 'labradorite', 30, 5);
  b.lay(ringPath(0.62), { ...ringSize(0.62, 0.13, 30, 5), lift: 0.4, thick: 0.5 });
  const g = new THREE.Group(); g.add(b.mesh);
  return g;
}

export default {
  shaders: {
    signature: 'portal-vortex',
    set: ['portal-vortex', 'labradorite', 'brushed-anodized', 'kintsugi', 'encaustic-wax', 'thermal-cam', 'hollow-rind', 'prism-dispersion', 'star-sapphire'],
    extra: ['floor:copperplate', 'gouache-flat', 'egg-tempera', 'screenprint-pop', 'frozen-depths', 'retro-beads',
      // every material the twelve motifs use (so the climb never stalls on a first compile)
      'moire-silk', 'copperplate', 'marquetry', 'sky-scatter', 'klimt-gold', 'holo-foil#ribbon', 'voxel-relief#house', 'brushed-anodized#roof',
      'cloisonne#teal', 'retro-beads#brass', 'reverse-rooms', 'purkinje-moon'],
  },
  moments: {
    turn: { from: { beat: 698 }, to: { beat: 1102 } },
    small: ['Good and still', "Feet don't touch", 'waiting for someone', 'I was so good'],
    almost: ["If I'm the dragon", 'I never feel it while'],
    hero: ['forgive'],
    dragon: ['dragon', 'dragons', 'ouroboros'],
  },
  cast: {
    hollis: { zone: [0, 0.41, -1.2], measure: 0.34, size: 0.5, stage: [0, -0.35, 0], stageSize: 0.7, stageMeasure: 0.6 },
    deacon: { zone: [-0.48, 0.3, 0.5], measure: 0.24, size: 0.62 },
    double: { zone: [0.46, 0.3, -1.5], measure: 0.28, size: 0.44 },
    vera: { zone: [-0.27, -0.41, -0.5], measure: 0.3, size: 0.42, stage: [0, 0.38, -0.5], stageSize: 0.5, stageMeasure: 0.36 },
    lionel: { zone: [0.27, -0.41, 0], measure: 0.32, size: 0.56, stage: [0, -0.35, 0], stageSize: 0.62, stageMeasure: 0.5 },
  },
  stretches: ['mapEdge', 'hoedown', null, null, null, null, null, null, 'breath', 'gathering'],
  score: [
    { scene: 'ringSea', from: { beat: 48 }, to: { beat: 96 } },
    { scene: 'under', from: { beat: 96 }, to: { beat: 120 } },
    { scene: 'wheel', from: { beat: 120 }, to: { beat: 168 } },
    { scene: 'iceHalo', from: { beat: 168 }, to: { beat: 192 } },
    { scene: 'bell', from: { beat: 192 }, to: { beat: 240 } },
    { scene: 'surface', from: { beat: 240 }, to: { beat: 264 } },
    { scene: 'countIn', from: { beat: 264 }, to: { beat: 276 } },
    { scene: 'stomp', from: { beat: 276 }, to: { beat: 292 } },
    { scene: 'arrivals', from: { beat: 292 }, to: { beat: 324 } },
    { scene: 'bonfire', from: { beat: 324 }, to: { beat: 356 } },
    { scene: 'rollCall', from: { beat: 356 }, to: { beat: 388 } },
    { scene: 'canon', from: { beat: 388 }, to: { beat: 442 } },
    { scene: 'yodel', from: { beat: 442 }, to: { beat: 474 } },
    { scene: 'bigRing', from: { beat: 474 }, to: { beat: 506 } },
    { scene: 'liftoff', from: { beat: 506 }, to: { beat: 522 } },
    { scene: 'summit', from: { beat: 522 }, to: { beat: 554 } },
    { scene: 'plunge', from: { beat: 554 }, to: { beat: 618 } },
    { scene: 'holes', from: { beat: 618 }, to: { beat: 634 } },
    { scene: 'floors', from: { beat: 634 }, to: { beat: 698 } },
    { scene: 'dissolve', from: { beat: 698 }, to: { beat: 734 } },
    { scene: 'almostRing', from: { beat: 750 }, to: { beat: 798 } },
    { scene: 'letGo', from: { beat: 798 }, to: { beat: 846 } },
    { scene: 'child', from: { beat: 846 }, to: { beat: 910 } },
    { scene: 'prints', from: { beat: 910 }, to: { beat: 974 } },
    { scene: 'climb', from: { beat: 974 }, to: { beat: 1222 } },
  ],
  shade,
  scenes: { mapEdge, ringSea, under: waterline(1), surface: waterline(-1), wheel, iceHalo, bell, countIn, stomp, arrivals, bonfire, rollCall, canon, hoedown, yodel,
    bigRing, liftoff, summit, plunge, holes, floors, dissolve, breath, almostRing, letGo, child, prints, climb, gathering },
  motif,
};

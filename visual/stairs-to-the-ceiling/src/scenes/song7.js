// 7. No Keys (feat. the Night Shift Choir): a factory that builds whole societies on an assembly line.
// The night shift against the day shift (the Inspector), the huge press against the small soft house, the hall
// against the one tiny music-box town (the Turn, in 7/8), rain falling against smoke rising.
//
// Section map (beats, 150 bpm, 0.4 s a beat; from work_r2/song_7/gen.py):
//    0 intro (stretch 0: the hall wakes)        32 verse 1 (a town lowered onto the line)     96 pre 1 (the press)
//  112 chorus 1 (out into the rain)            140 drop 1 (stretch 1: the stamping line)     176 verse 2 (the Inspector)
//  240 pre 2 (run it past him)                 256 chorus 2 (deeds in the furnace)           288 drop 2 (the answers)
//  336 verse 3: stop-time (a fence comes back) 352 the dragons cough up coins                368 the keys melted down
//  384 the drawing (the chair where you'll sit)
//  400 the line stops (stretch 2)              408 THE TURN: the music box in 7/8 (turn layer 404..520)
//  485 stretch 3: the whole factory takes up the 7/8 (drop from 492)
//  520 final chorus (the city in the rain)     564 final drop (stretch 4: every line at once)  632 outro (dawn, the door left open)
import * as THREE from 'three';
import { geo, inst, chair, door, tube } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);
const SPB = 0.4;
const T = b => b * SPB;                                        // beat -> seconds (offset 0, constant tempo)
const between = (arr, t0, t1) => (arr || []).filter(x => x >= t0 - 0.02 && x < t1);
const lastOf = (times, t) => { const i = lastIndex(times, t); return i < 0 ? -1e9 : times[i]; };
const nextOf = (times, t) => { const i = lastIndex(times, t) + 1; return i < times.length ? times[i] : 1e9; };
const Z = 1e-4;

// every bass onset (all morphbass voices) inside [t0, t1): [{t, midi, h, patch, who}]
function bassHits(ctx, t0, t1, names = ['morphbass2', 'morphbass3']) {
  const out = [];
  for (const n of names) {
    if (!ctx.music.has(n)) continue;
    const r = ctx.music.range(n);
    for (const row of ctx.music.notes(n)) if (row[0] >= t0 - 0.02 && row[0] < t1) out.push({ t: row[0], midi: row[2], h: r.hi > r.lo ? (row[2] - r.lo) / (r.hi - r.lo) : 0.5, patch: row[4] || null, who: n });
  }
  out.sort((a, b) => a.t - b.t);
  // merge onsets closer than a 16th
  const m = [];
  for (const e of out) if (!m.length || e.t - m[m.length - 1].t > 0.09) m.push(e);
  return m;
}
const noteTimes = (ctx, name, t0, t1) => ctx.music.has(name) ? ctx.music.notes(name).filter(r => r[0] >= t0 - 0.02 && r[0] < t1).map(r => ({ t: r[0], midi: r[2], dur: r[1] })) : [];

// the ram of a press: 0 up, 1 down; it falls in the 0.12 s before the hit and lifts over 0.4 s after
function slamK(dt) {
  if (dt < -0.12) return 0;
  if (dt < 0) return easeIn((dt + 0.12) / 0.12);
  if (dt < 0.06) return 1;
  return 1 - easeOut((dt - 0.06) / 0.45);
}
function slamAt(times, t) { return Math.max(slamK(t - lastOf(times, t)), slamK(t - nextOf(times, t))); }

// ---------------------------------------------------------------- matrices for instanced parts
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function mat(x, y, z, rx, ry, rz, sx, sy = sx, sz = sx, out = new THREE.Matrix4()) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return out.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
function putM(mesh, i, H, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) { mat(x, y, z, rx, ry, rz, sx, sy, sz, _l); _m.multiplyMatrices(H, _l); mesh.setMatrixAt(i, _m); }

// ---------------------------------------------------------------- shared geometry (kept)
const G = {};
const keepG = g => { g.userData.keep = true; return g; };
function roofGeo() {
  if (!G.roof) {
    const s = new THREE.Shape(); s.moveTo(-0.62, 0); s.lineTo(0.62, 0); s.lineTo(0, 0.5); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); G.roof = keepG(g);
  }
  return G.roof;
}
function starGeo() {
  if (!G.star) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i / 10 * Math.PI * 2, r = i % 2 ? 0.42 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); g.translate(0, 0, -0.09); G.star = keepG(g);
  }
  return G.star;
}
function springGeo() {
  if (!G.spring) {
    const pts = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2 * 6; pts.push(V(Math.cos(a) * 0.16, i / 120 * 0.7 - 0.35, Math.sin(a) * 0.16)); }
    G.spring = keepG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.025, 6, false));
  }
  return G.spring;
}

// ---------------------------------------------------------------- props
// a whole little house (single meshes): body, gable roof, a door with no keyhole, lit windows. ~1 unit.
function houseMesh(ctx, bodyId, roofId, glow = '#ffc46b') {
  const L = ctx.looks, g = new THREE.Group();
  const body = L.mesh(geo.box(1, 0.75, 1), bodyId); body.position.y = 0.375; g.add(body);
  const roof = L.mesh(roofGeo(), roofId); roof.position.y = 0.75; roof.scale.z = 1.06; g.add(roof);
  const lit = [];
  for (const [x, y, z, w, h, d] of [[0, 0.22, 0.505, 0.26, 0.44, 0.02], [0, 0.93, 0.535, 0.2, 0.2, 0.02], [0.505, 0.42, 0, 0.02, 0.22, 0.32]]) {
    const m = new THREE.Mesh(geo.box(w, h, d), L.basic(glow)); m.position.set(x, y, z); g.add(m); lit.push(m);
  }
  const hinge = new THREE.Group(); hinge.position.set(-0.13, 0.22, 0.525); g.add(hinge);
  const panel = L.mesh(geo.box(0.26, 0.44, 0.03), roofId); panel.position.x = 0.13; hinge.add(panel);
  return { group: g, body, roof, hinge, lit, setOpen(k) { hinge.rotation.y = -k * 1.9; }, setLit(k) { for (const m of lit) m.visible = k > 0.02; } };
}

// many houses at once (instanced): put(i, x, y, z, ry, scale, doorOpen, lit, squash)
function makeTown(ctx, n, ids = {}) {
  const L = ctx.looks, g = new THREE.Group();
  const body = inst(geo.box(1, 0.75, 1), L.mat(ids.body || 'voxel-relief#house'), n);
  const roof = inst(roofGeo(), L.mat(ids.roof || 'brushed-anodized#roof'), n);
  const dr = inst(geo.box(0.26, 0.44, 0.03), L.mat(ids.roof || 'brushed-anodized#roof'), n);
  const glow = inst(geo.box(1, 1, 1), L.basic(ids.glow || '#ffc46b'), n * 3);
  g.add(body, roof, dr, glow);
  const H = new THREE.Matrix4();
  return {
    group: g, n,
    put(i, x, y, z, ry = 0, s = 1, open = 1, lit = 1, sy = 1) {
      mat(x, y, z, 0, ry, 0, s, s * sy, s, H);
      putM(body, i, H, 0, 0.375, 0, 0, 0, 0, 1);
      putM(roof, i, H, 0, 0.75, 0, 0, 0, 0, 1, 1, 1.06);
      const a = -open * 1.9;
      putM(dr, i, H, -0.13 + Math.cos(a) * 0.13, 0.22, 0.525 - Math.sin(a) * 0.13, 0, a, 0, 1);
      const l = lit > 0.02 ? lit : Z;
      putM(glow, i * 3, H, 0, 0.22, 0.505, 0, 0, 0, 0.24 * l, 0.42 * l, 0.02);
      putM(glow, i * 3 + 1, H, 0, 0.93, 0.535, 0, 0, 0, 0.2 * l, 0.2 * l, 0.02);
      putM(glow, i * 3 + 2, H, 0.505, 0.42, 0, 0, 0, 0, 0.02, 0.22 * l, 0.32 * l);
    },
    hide(i) { body.hide(i); roof.hide(i); dr.hide(i); glow.hide(i * 3); glow.hide(i * 3 + 1); glow.hide(i * 3 + 2); },
    done() { body.done(); roof.done(); dr.done(); glow.done(); },
  };
}

// a stamping press: two columns, a crown, a bed and the ram. set(k): 0 up, 1 down.
function makePress(ctx, frameId, ramId, w = 3, h = 6, d = 1.6) {
  const L = ctx.looks, g = new THREE.Group();
  for (const sx of [-1, 1]) { const c = L.mesh(geo.box(0.5, h, d), frameId); c.position.set(sx * (w / 2 + 0.25), h / 2, 0); g.add(c); }
  const crown = L.mesh(geo.box(w + 1.2, 1.0, d + 0.2), frameId); crown.position.y = h + 0.5; g.add(crown);
  const bed = L.mesh(geo.box(w + 1.2, 0.4, d + 0.2), frameId); bed.position.y = 0.2; g.add(bed);
  const ram = L.mesh(geo.box(w - 0.2, 1.0, d - 0.2), ramId); g.add(ram);
  const lamp = new THREE.Mesh(geo.sphere(0.22, 16), L.basic('#ffd27a')); lamp.position.set(0, h + 1.15, 0); g.add(lamp);
  const up = h - 0.6, down = 0.4 + 0.5 + 0.55;
  const set = k => { ram.position.y = lerp(up, down, k); };
  set(0);
  return { group: g, ram, lamp, set, h, w };
}

// sparks: ballistic bursts from events, a pure function of t. ev = {t, x, y, z, n, up, spread, life, g}
function makeSparks(ctx, cap, hex = '#ffb347', size = 0.07) {
  const m = inst(geo.box(size, size, size * 2.6), ctx.looks.basic(hex), cap);
  return {
    mesh: m,
    update(t, evs, scale = 1) {
      let k = 0;
      for (const ev of evs) {
        const dt = t - ev.t, life = ev.life || 0.9;
        if (dt < 0 || dt > life) continue;
        for (let j = 0; j < (ev.n || 12) && k < cap; j++, k++) {
          const s = ev.t * 13.17 + j * 7.31 + (ev.seed || 0);
          const a = hash(s) * Math.PI * 2, sp = (ev.spread ?? 3) * (0.3 + hash(s + 1)), vy = (ev.up ?? 3) * (0.4 + hash(s + 2));
          const vx = Math.cos(a) * sp, vz = Math.sin(a) * sp * (ev.flat ? 0.2 : 1), gr = ev.g ?? 9;
          const x = ev.x + vx * dt, y = ev.y + vy * dt - 0.5 * gr * dt * dt, z = ev.z + vz * dt;
          const f = Math.max(Z, (1 - dt / life) * scale);
          m.put(k, x, y, z, 0, Math.atan2(vx, vz), Math.atan2(vy - gr * dt, Math.hypot(vx, vz)) - Math.PI / 2, f);
        }
      }
      for (; k < cap; k++) m.hide(k);
      m.done();
    },
  };
}
// the events of a list of times that are still alive at t
function liveEvents(times, t, life, make) {
  const out = [];
  for (let i = lastIndex(times, t); i >= 0 && t - times[i] < life; i--) out.push(make(times[i], i));
  return out;
}

// rain: thin streaks inside a box, falling forever (pure)
function makeRain(ctx, n, box, speed = 18, hex = '#9fc4ff', opacity = 0.55, len = 0.7) {
  const m = inst(geo.box(0.025, len, 0.025), ctx.looks.basic(hex, { transparent: true, opacity, depthWrite: false }), n);
  const H = box.y1 - box.y0;
  return {
    mesh: m,
    update(t, k = 1, tilt = 0.08) {
      for (let i = 0; i < n; i++) {
        if (k <= 0.01) { m.hide(i); continue; }
        const x = lerp(box.x0, box.x1, hash(i * 1.37)), z = lerp(box.z0, box.z1, hash(i * 2.11));
        const y = box.y1 - ((t * speed + hash(i * 3.7) * H) % H);
        m.put(i, x + (box.y1 - y) * tilt, y, z, 0, 0, tilt, 1, k, 1);
      }
      m.done();
    },
  };
}

// a conveyor along x: base, side rails and moving slats; set(offset)
function makeBelt(ctx, len, width, id = 'brushed-anodized#steel', slatId = 'brushed-anodized#steel') {
  const L = ctx.looks, g = new THREE.Group();
  const base = L.mesh(geo.box(len, 0.36, width), id); base.position.y = -0.2; g.add(base);
  for (const sz of [-1, 1]) { const r = L.mesh(geo.box(len, 0.16, 0.12), id); r.position.set(0, 0.05, sz * (width / 2 + 0.04)); g.add(r); }
  const N = Math.ceil(len / 0.55);
  const sl = inst(geo.box(0.16, 0.05, width * 0.94), L.mat(slatId), N); g.add(sl);
  return {
    group: g,
    set(off) { for (let i = 0; i < N; i++) { const x = ((i * 0.55 + off) % len + len) % len - len / 2; sl.put(i, x, 0.02, 0); } sl.done(); },
  };
}

// a key: bow, shaft and bit (for the Inspector's ring, the melting, the music box)
function keyMesh(ctx, id, s = 1) {
  const L = ctx.looks, g = new THREE.Group();
  const bow = L.mesh(geo.torus(0.12, 0.035, 24, 8), id); bow.position.y = 0.12; g.add(bow);
  const shaft = L.mesh(geo.box(0.045, 0.36, 0.045), id); shaft.position.y = -0.16; g.add(shaft);
  const bit = L.mesh(geo.box(0.1, 0.08, 0.04), id); bit.position.set(0.06, -0.3, 0); g.add(bit);
  g.scale.setScalar(s);
  return g;
}
function lockMesh(ctx, id, s = 1) {
  const L = ctx.looks, g = new THREE.Group();
  const b = L.mesh(geo.rbox(0.5, 0.42, 0.2, 0.05), id); g.add(b);
  const sh = L.mesh(geo.torus(0.17, 0.045, 24, 8, Math.PI), id); sh.position.y = 0.2; g.add(sh);
  g.scale.setScalar(s);
  return g;
}
// a factory hall's rafters: trusses across x
function rafters(ctx, id, z0, z1, y, n, w = 40) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const z = lerp(z0, z1, n > 1 ? i / (n - 1) : 0);
    const b = ctx.looks.mesh(geo.box(w, 0.35, 0.35), id); b.position.set(0, y, z); g.add(b);
    const b2 = ctx.looks.mesh(geo.box(w, 0.18, 0.18), id); b2.position.set(0, y + 1.4, z); g.add(b2);
    for (let k = -5; k <= 5; k++) { const d = ctx.looks.mesh(geo.box(0.12, 1.9, 0.12), id); d.position.set(k * w / 11, y + 0.7, z); d.rotation.z = (k % 2 ? 1 : -1) * 0.75; g.add(d); }
  }
  return g;
}
const fadeOut = info => 1 - easeOut(clamp(info.out * 1.6));

// ================================================================ 0. intro (stretch): the hall wakes up
function wakeup(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(40, 0.2, 90), looks.basic('#0d0c0e')); floor.position.set(0, -0.1, -30); g.add(floor);
  const presses = [];
  for (let r = 0; r < 6; r++) for (const sx of [-1, 1]) {
    const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.6, 6.5, 1.8);
    p.group.position.set(sx * 6.2, 0, -4 - r * 7); p.group.rotation.y = sx * -Math.PI / 2; g.add(p.group);
    presses.push({ p, r, sx });
  }
  const belt = makeBelt(ctx, 80, 2.2); belt.group.rotation.y = Math.PI / 2; belt.group.position.set(0, 0.6, -30); g.add(belt.group);
  g.add(rafters(ctx, 'brushed-anodized#steel', -2, -40, 10, 6));
  const cones = [];
  for (let r = 0; r < 6; r++) {   // a pool of light under each lamp pair
    const c = new THREE.Mesh(geo.cyl(0.4, 3.2, 9.5, 32, true), looks.basic('#ffb45a', { transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
    c.position.set(0, 5.2, -4 - r * 7); g.add(c); cones.push(c);
  }
  const sparks = makeSparks(ctx, 260); g.add(sparks.mesh);
  // a bank of lamps comes on per taiko/tom hit, far end first; each press slams on its hit
  const hitsT = [...between(beat.ev.taiko, span.t0, span.t1), ...between(beat.ev.tom, span.t0, span.t1)].sort((a, b) => a - b);
  const onAt = Array.from({ length: 6 }, (_, i) => hitsT[Math.min(hitsT.length - 1, Math.floor((i + 1) * hitsT.length / 8))] ?? span.t0 + i);
  const rollAt = 9.6;
  const slams = presses.map(({ r, sx }) => hitsT.filter((x, i) => i % 12 === (5 - r) * 2 + (sx > 0 ? 1 : 0)));
  return {
    group: g,
    update(t, info) {
      const out = fadeOut(info);
      presses.forEach(({ p, r }, i) => {
        const on = smooth(onAt[5 - r] - 0.05, onAt[5 - r] + 0.15, t);
        p.lamp.visible = on > 0.05;
        p.lamp.scale.setScalar(0.4 + on * 0.8);
        p.set(slamAt(slams[i], t));
      });
      cones.forEach((c, r) => { const on = smooth(onAt[5 - r], onAt[5 - r] + 0.3, t); c.visible = on > 0.02; c.material.opacity = 0.06; });
      belt.set(Math.max(0, t - rollAt) * 3);
      const evs = [];
      presses.forEach(({ p, r, sx }, i) => { for (const e of liveEvents(slams[i], t, 1, x => ({ t: x, x: sx * 5.4, y: 1.3, z: -4 - r * 7, n: 22, up: 4, spread: 3.5 }))) evs.push(e); });
      sparks.update(t, evs);
      const k = info.u;
      ctx.cam.want(V(0.8, lerp(1.6, 2.6, k), lerp(9, 3, k)), V(0, lerp(3.2, 2.6, k), -30), 48, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      const lit = smooth(onAt[0], onAt[5] + 0.5, t);
      ctx.light.set(0, 7, lerp(-30, 2, lit));
      ctx.bg = COL('#0a0909');
      ctx.fog = 0.03;
      g.scale.setScalar(Math.max(Z, out));
    },
  };
}

// ================================================================ verse 1: a town lowered onto the line by its shoulders
function line(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -1.4, -9);
  const belt = makeBelt(ctx, 52, 2.4); g.add(belt.group);
  const N = 12, town = makeTown(ctx, N); g.add(town.group);
  g.add(rafters(ctx, 'brushed-anodized#steel', -3, -3, 8.2, 1, 52));
  // the crane: a beam on the rafters, a trolley and two cables that hold the house by its eaves
  const CX = -7.5;
  const beam = looks.mesh(geo.box(3, 0.4, 0.5), 'brushed-anodized#steel'); beam.position.set(CX, 8.6, 0); g.add(beam);
  const cables = [-1, 1].map(sx => { const c = new THREE.Mesh(geo.cyl(0.025, 0.025, 1, 6), looks.basic('#5a5d63')); g.add(c); return { c, sx }; });
  const hook = looks.mesh(geo.box(1.9, 0.14, 0.24), 'brushed-anodized#steel'); g.add(hook);
  // the welder over the line
  const WX = -2.2;
  const arm = looks.mesh(geo.cyl(0.12, 0.12, 6, 12), 'brushed-anodized#steel'); arm.position.set(WX, 6.2, 0.3); g.add(arm);
  const tip = looks.mesh(geo.cone(0.22, 0.5, 12), 'thermal-cam'); tip.rotation.x = Math.PI; tip.position.set(WX, 3.0, 0.3); g.add(tip);
  const flare = new THREE.Mesh(geo.sphere(0.25, 16), looks.basic('#fff2c8')); flare.position.set(WX, 2.35, 0.4); g.add(flare);
  const sparks = makeSparks(ctx, 420); g.add(sparks.mesh);
  const SPEED = 6 / (8 * SPB), PER = 8 * SPB, S = 1.55, T0 = span.t0 - 2 * PER;
  const welds = [...between(beat.ev.snare, span.t0, span.t1), ...between(beat.ev.kick, span.t0, span.t1)].sort((a, b) => a - b);
  const drizzle = between(beat.ev.hat, span.t0 - 2, span.t1);
  const half = T(64);
  return {
    group: g,
    update(t, info) {
      const out = fadeOut(info), k0 = Math.floor((t - T0) / PER);
      belt.set((t - T0) * SPEED);
      let n = 0;
      for (let k = k0 - 7; k <= k0 + 1; k++) {
        const tp = T0 + k * PER;
        let x = CX + (t - tp) * SPEED, y = 0.1;
        if (t < tp) { const d = (tp - t) / PER; if (d > 0.5) continue; y += easeIn(d * 2) * 9; x = CX; }
        if (x > 26) continue;
        const open = smooth(0.5, 3, x), lit = smooth(WX - 0.4, WX + 0.6, x) * (0.75 + 0.25 * beat.env('kick', t, 0.2));
        // second half: the finished houses leave lit brighter ("somebody's mother will sleep here by Thursday")
        town.put(n++, x, y, 0, 0, S * out, open, lit * (t > half ? 1.25 : 1));
      }
      for (; n < N; n++) town.hide(n);
      town.done();
      // the hook: down with the next house, up empty after the release
      const kk = Math.floor((t - T0) / PER), tp = T0 + (kk + 1) * PER, u = (t - (T0 + kk * PER)) / PER;
      const hy = u < 0.5 ? lerp(0.1 + 1.3 * S, 9.5, easeOut(u * 2)) : 0.1 + 1.3 * S + easeIn((1 - u) * 2) * 9;
      hook.position.set(CX, Math.min(8.4, hy), 0);
      for (const { c, sx } of cables) { const top = 8.6, bot = Math.min(8.4, hy); c.position.set(CX + sx * 0.85, (top + bot) / 2, 0); c.scale.set(1, Math.max(Z, top - bot), 1); }
      const wk = beat.env('snare', t, 0.12);
      flare.scale.setScalar(0.5 + 1.6 * wk); flare.visible = t < tp + 99;
      const evs = liveEvents(welds, t, 0.9, x => ({ t: x, x: WX, y: 2.35, z: 0.4, n: 16, up: 3, spread: 3.2, life: 0.9 }));
      for (const e of liveEvents(drizzle, t, 2.2, (x, i) => ({ t: x, x: (hash(i * 3.3) - 0.5) * 30, y: 8, z: (hash(i * 5.1) - 0.5) * 4, n: 3, up: 0.3, spread: 0.6, life: 2.2, g: 4.5, seed: i }))) evs.push(e);
      sparks.update(t, evs, out);
      g.scale.setScalar(Math.max(Z, out));
      ctx.light.set(-2.2, 1.5 + 2 * wk, -6.5);
      ctx.bg = COL('#0b0a0b');
      ctx.fog = 0.018;
    },
  };
}

// ================================================================ pre 1: bring the press down
function pressDown(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -1.4, -9);
  const belt = makeBelt(ctx, 52, 2.4); g.add(belt.group);
  const house = houseMesh(ctx, 'voxel-relief#house', 'brushed-anodized#roof'); house.group.scale.setScalar(1.6); g.add(house.group);
  const ram = looks.mesh(geo.box(14, 3, 3.4), 'brushed-anodized#steel'); g.add(ram);
  const face = looks.mesh(geo.box(13.6, 0.25, 3.0), 'thermal-cam'); g.add(face);
  for (const sx of [-1, 1]) { const c = looks.mesh(geo.box(1.2, 20, 3.6), 'brushed-anodized#steel'); c.position.set(sx * 7.8, 8, 0); g.add(c); }
  const sparks = makeSparks(ctx, 360, '#ffcf7a'); g.add(sparks.mesh);
  const down = T(99), up = T(103), out = T(108);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      // the ram: lowered on "bring the press down", slammed on "Down!", lifted on "Up!", trembling down to the last "OUT!"
      let y = lerp(14, 9, smooth(span.t0, down - 0.2, t));
      y = lerp(y, 4.3, slamK(t - down) * (t < up ? 1 : 0) + (t > down + 0.5 && t < up ? 0.55 : 0));
      if (t >= up) y = lerp(7, 4.4, smooth(up, out - 0.15, t)) + Math.sin(t * 70) * 0.06 * smooth(up, out, t);
      if (t >= out - 0.12) y = lerp(y, 2.9, slamK(t - out) > 0.5 || t > out ? 1 : 0);
      ram.position.set(0, y + 1.5, 0); face.position.set(0, y + 0.02, 0);
      const crushed = t > out;
      house.group.scale.set(1.6, crushed ? 0.18 : 1.6, 1.6); house.group.position.y = 0.1;
      house.setOpen(smooth(span.t0, down, t)); house.setLit(1);
      belt.set(Math.max(0, down - t) * 2);
      const evs = [];
      if (t > up) evs.push({ t: up, x: 0, y: 1.6, z: 0.6, n: 180, up: 9, spread: 2.4, life: 1.6, g: 6 });
      evs.push(...liveEvents([down, out], t, 1.2, x => ({ t: x, x: 0, y: 0.6, z: 0.8, n: 90, up: 2, spread: 7, life: 1.2, flat: true })));
      sparks.update(t, evs, f);
      g.scale.setScalar(Math.max(Z, f));
      // take things away before the chorus: dark after the last slam
      const dark = smooth(out + 0.2, out + 1.2, t);
      ctx.light.set(0, lerp(5, 1.5, smooth(span.t0, out, t)), -4);
      ctx.bg = COL('#0b0a0b').multiplyScalar(1 - 0.8 * dark);
      ctx.post.flash = Math.max(slamK(t - down) * 0.18 * (t > down ? 1 : 0), t > out ? 0.5 * Math.exp(-(t - out) * 5) : 0);
      ctx.post.dim = Math.max(ctx.post.dim, 0.55 * dark);
      ctx.fog = 0.015;
    },
  };
}

// ================================================================ chorus 1: into the rain with the windows lit
function rainOut(ctx, span, opts = {}) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.box(120, 0.1, 80), looks.basic('#0b1018')); ground.position.set(0, -2.65, -30); g.add(ground);
  // the factory: a dark block with rows of small lit windows and the open gate the line comes out of
  const fac = new THREE.Mesh(geo.box(22, 14, 12), looks.basic('#101217')); fac.position.set(-17, 4.4, -30); g.add(fac);
  const winI = inst(geo.box(0.5, 0.7, 0.05), looks.basic('#ffb45a'), 60); g.add(winI);
  for (let i = 0; i < 60; i++) winI.put(i, -26 + (i % 15) * 1.3, 0.5 + Math.floor(i / 15) * 2.4 + 2, -23.95, 0, 0, 0, hash(i * 9.1) > 0.25 ? 1 : Z);
  winI.done();
  const gate = new THREE.Mesh(geo.box(4.2, 4.6, 0.1), looks.basic('#ff9a3a')); gate.position.set(-8.4, -0.35, -26); gate.rotation.y = Math.PI / 2; g.add(gate);
  const chims = [];
  for (const x of [-22, -17, -12]) { const c = looks.mesh(geo.cyl(0.9, 1.1, 10, 16), 'brushed-anodized#steel'); c.position.set(x, 16, -32); g.add(c); chims.push(c); }
  const N = 16, town = makeTown(ctx, N); g.add(town.group);
  const refl = inst(geo.box(1, 0.02, 1), looks.basic('#ffb45a', { transparent: true, opacity: 0.28, depthWrite: false }), N); g.add(refl);
  const belt = makeBelt(ctx, 44, 2.4); g.add(belt.group);
  const A = V(-8, -2.45, -26), B = V(14, -2.45, -4);
  const dir = B.clone().sub(A), LEN = dir.length(); dir.normalize();
  belt.group.position.copy(A).addScaledVector(dir, LEN / 2).setY(-2.3); belt.group.rotation.y = -Math.atan2(dir.z, dir.x);
  const rain = makeRain(ctx, 520, { x0: -30, x1: 26, y0: -2.6, y1: 14, z0: -34, z1: 2 }, 16); g.add(rain.mesh);
  const SPEED = 2.2, GAP = 3.4;
  const shout = opts.shout ?? T(136);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), kick = beat.env('kick', t, 0.16);
      belt.set(t * SPEED);
      const off = (t * SPEED) % GAP;
      const fling = smooth(shout - 0.05, shout + 0.1, t) * (1 - smooth(shout + 1.4, shout + 2.4, t));
      for (let i = 0; i < N; i++) {
        const s = off + i * GAP;
        if (s > LEN + 1) { town.hide(i); refl.hide(i); continue; }
        const x = A.x + dir.x * s, z = A.z + dir.z * s;
        const emerge = smooth(0, 2.5, s);
        const lit = (0.8 + 0.35 * kick) * (1 + fling);
        town.put(i, x, -2.2, z, -Math.atan2(dir.z, dir.x) + Math.PI / 2 - 0.9, 1.5 * emerge * f, 0.55 + 0.45 * fling, lit);
        refl.put(i, x + 0.6, -2.59, z + 1.2, 0, 0.4, 0, 0.5 * emerge, 1, 2.2 * lit * emerge);
      }
      town.done(); refl.done();
      rain.update(t, f);
      gate.material.color.set('#ff9a3a').multiplyScalar(0.8 + 0.4 * kick);
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(4, 6 + 1.5 * kick, 2);
      ctx.bg = COL('#0b1220');
      ctx.fog = 0.022;
    },
  };
}

// ================================================================ drop 1 (stretch): the stamping line
function stampLine(ctx, span, opts = {}) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(60, 0.2, 30), looks.basic('#0e0d10')); floor.position.y = -0.1; g.add(floor);
  const P = [];
  for (let i = 0; i < 5; i++) { const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.6, 6, 1.8); p.group.position.set(-8 + i * 4, 0, 0); g.add(p.group); P.push(p); }
  const belt = makeBelt(ctx, 44, 1.6); belt.group.position.set(0, 0.72, 0); g.add(belt.group);
  g.add(rafters(ctx, 'brushed-anodized#steel', -6, -6, 10.5, 1, 44));
  const N = 40, town = makeTown(ctx, N); g.add(town.group);
  const sparks = makeSparks(ctx, 700); g.add(sparks.mesh);
  const white = makeSparks(ctx, 200, '#cfe6ff', 0.06); g.add(white.mesh);
  const drop = opts.drop ?? T(144);
  const hits = bassHits(ctx, drop - 0.05, span.t1 + 1).map(e => ({ ...e, p: Math.min(4, Math.floor(e.h * 5)) }));
  const per = [0, 1, 2, 3, 4].map(i => hits.filter(e => e.p === i).map(e => e.t));
  const glock = noteTimes(ctx, 'glock', drop, span.t1 + 1);
  const choirNo = [T(140), T(158), T(174)];
  const cams = [
    [V(0, 3.4, 17), V(0, 3.2, 0), 46],
    [V(-12, 0.9, 6.5), V(1, 3.8, -1), 52],
    [V(11, 11, 11), V(-1, 2, 0), 42],
    [V(3, 2.2, 7.5), V(-6, 2.5, 0), 55],
  ];
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), on = t >= drop;
      P.forEach((p, i) => {
        p.set(on ? slamAt(per[i], t) : 0);
        const gl = glock.length ? (() => { let v = 0; for (let j = lastIndex(glock.map(x => x.t), t); j >= 0 && t - glock[j].t < 0.4; j--) if (glock[j].midi % 5 === i) v = Math.max(v, Math.exp(-(t - glock[j].t) / 0.15)); return v; })() : 0;
        p.lamp.scale.setScalar(on ? 0.5 + 1.4 * gl : 0.25);
        p.lamp.visible = true;
      });
      const BS = 3.2;
      belt.set(-t * BS);
      // every slam stamps out a house, which rides away to the left
      let n = 0;
      for (let i = lastIndex(hits.map(e => e.t), t); i >= 0 && n < N; i--) {
        const e = hits[i], x = -8 + e.p * 4 - (t - e.t) * BS;
        if (x < -22) break;
        const age = t - e.t, sq = age < 0.06 ? 0.15 : lerp(0.15, 1, backOut(clamp((age - 0.06) / 0.3), 3));
        town.put(n++, x, 0.75, 0, 0, 1.05 * f, smooth(0.3, 1, age), 0.9, sq);
      }
      for (; n < N; n++) town.hide(n);
      town.done();
      const patch = music.patch('morphbass2', t) || '';
      const evs = [], wev = [];
      for (const e of liveEvents(hits.map(x => x.t), t, 0.9, (x, i) => ({ t: x, x: -8 + hits[i].p * 4, y: 1.05, z: 0.9, n: 26, up: 3.2, spread: 4.2 }))) (hits.find(h => h.t === e.t)?.patch === 'growl' ? evs : evs).push(e);
      if (/scream|screech|neuro/.test(patch)) for (const e of liveEvents(hits.map(x => x.t), t, 0.6, (x, i) => ({ t: x, x: -8 + hits[i].p * 4, y: 1.2, z: 0.9, n: 20, up: 6, spread: 1.5, life: 0.6 }))) wev.push(e);
      sparks.update(t, on ? evs : [], f); white.update(t, on ? wev : [], f);
      // the pre-drop is dark: lamp points only; the drop is a hard cut into light
      const c = cams[Math.floor(Math.max(0, t - drop) / (8 * SPB)) % cams.length];
      const drift = ((t - drop) % (8 * SPB)) / (8 * SPB);
      if (!on) { ctx.cam.want(V(0, 2.6, 22), V(0, 3, 0), 40, 1); ctx.bg = COL('#040405'); ctx.post.dim = 0.35; }
      else { ctx.cam.want(c[0].clone().add(V(drift * 1.5, 0, 0)), c[1], c[2], 8); ctx.bg = COL('#0d0b0e'); }
      if (info.k < 0.05 || Math.abs(t - drop) < 0.04 || (on && (t - drop) % (8 * SPB) < 0.04)) ctx.cam.cut();
      const k = beat.env('kick', t, 0.12);
      ctx.light.set(Math.sin(t * 0.9) * 6, 9 + k, 6);
      ctx.post.aberration = on ? 0.35 * k : 0;
      ctx.fog = 0.012;
      g.scale.setScalar(Math.max(Z, f));
    },
  };
}

// ================================================================ verse 2: the Inspector (day shift)
function inspector(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(80, 0.1, 60), looks.basic('#2a2e35')); floor.position.set(0, -2.7, -20); g.add(floor);
  // high daylight windows
  const winI = inst(geo.box(2.2, 4.2, 0.05), looks.basic('#c9d6e6'), 10); g.add(winI);
  for (let i = 0; i < 10; i++) winI.put(i, -27 + i * 6, 6.5, -34); winI.done();
  const belt = makeBelt(ctx, 50, 2.4); g.add(belt.group);
  const A = V(-22, -2.5, -26), B = V(10, -2.5, -7);
  const dir = B.clone().sub(A), LEN = dir.length(); dir.normalize();
  const ang = -Math.atan2(dir.z, dir.x);
  belt.group.position.copy(A).addScaledVector(dir, LEN / 2).setY(-2.3); belt.group.rotation.y = ang;
  const N = 12, town = makeTown(ctx, N); g.add(town.group);
  const locks = Array.from({ length: N }, () => { const l = lockMesh(ctx, 'klimt-gold#key', 0.95); g.add(l); return l; });
  const pick = inst(geo.box(0.09, 0.7, 0.06), looks.mat('brushed-anodized#steel'), N * 9); g.add(pick);
  // the Inspector: a grey silhouette against the daylight, forty brass keys at his belt, a clipboard
  const man = new THREE.Group(); man.position.set(6.3, -2.65, -4.2); g.add(man);
  const sil = looks.basic('#1c1f25');
  const coat = new THREE.Mesh(geo.rbox(1.15, 2.7, 0.62, 0.2), sil); coat.position.y = 1.85; man.add(coat);
  for (const sx of [-1, 1]) { const leg = new THREE.Mesh(geo.box(0.32, 0.9, 0.36), sil); leg.position.set(sx * 0.25, 0.45, 0); man.add(leg); }
  const head = new THREE.Mesh(geo.sphere(0.32, 24), sil); head.position.y = 3.55; man.add(head);
  const brim = new THREE.Mesh(geo.cyl(0.6, 0.6, 0.05, 32), sil); brim.position.y = 3.78; man.add(brim);
  const crown = new THREE.Mesh(geo.cyl(0.33, 0.37, 0.42, 24), sil); crown.position.y = 4.0; man.add(crown);
  const board = new THREE.Group(); board.position.set(-0.55, 2.35, 0.45); board.rotation.set(-0.3, 0.3, 0.12); man.add(board);
  const back = new THREE.Mesh(geo.box(0.62, 0.84, 0.04), looks.basic('#3a3226')); board.add(back);
  const page = new THREE.Mesh(geo.box(0.56, 0.74, 0.01), looks.basic('#e4e1d6')); page.position.z = 0.03; board.add(page);
  const ring = new THREE.Group(); ring.position.set(0.62, 1.55, 0.2); man.add(ring);
  ring.add(looks.mesh(geo.torus(0.26, 0.03, 32, 8), 'klimt-gold#key'));
  const keys = []; for (let i = 0; i < 40; i++) { const k = keyMesh(ctx, 'klimt-gold#key', 0.55); ring.add(k); keys.push(k); }
  const tamb = between(beat.ev.tamb, span.t0, span.t1);
  const lockFrom = T(192.6), fenceFrom = T(194.5), runAt = T(232.6), bookAt = T(224.6);
  const off = t => 1.3 * (t - span.t0) + 6 * Math.max(0, t - runAt) ** 1.4;
  const GAP = 4.6;
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), tk = beat.env('tamb', t, 0.25);
      belt.set(off(t));
      const o = off(t) % GAP, base = Math.floor(off(t) / GAP);
      let pn = 0;
      for (let i = 0; i < N; i++) {
        const s = o + i * GAP, id = base - i;          // id: which house this is (stable along the belt)
        if (s > LEN) { town.hide(i); locks[i].visible = false; continue; }
        const x = A.x + dir.x * s, z = A.z + dir.z * s, e = smooth(0, 2, s);
        const enter = span.t0 + (id * GAP) / 1.3;
        const lockOn = Math.max(lockFrom + 0.45 * ((i * 7) % N), enter);
        const locked = smooth(lockOn, lockOn + 0.25, t), pop = clamp((t - runAt - 0.08 * i) / 0.9);
        town.put(i, x, -2.2, z, ang + Math.PI / 2 - 0.85, 1.5 * e * f, (1 - locked) * 0.9, 0.18);
        // the padlock on the door; it pops off and flies when the line runs past
        const L = locks[i];
        L.visible = locked > 0.02 && pop < 1;
        L.position.set(x + 0.4 + pop * 3, -1.7 + easeOut(pop) * 6 - pop * pop * 2, z + 1.0);
        L.rotation.set(pop * 7, pop * 4, pop * 3);
        L.scale.setScalar(0.95 * locked * e);
        // the fence: nine pickets around the yard, flat on the ground once he is passed
        const fen = smooth(Math.max(fenceFrom, enter) + 0.3, Math.max(fenceFrom, enter) + 1.0, t), fall = smooth(runAt + 0.1 * i, runAt + 0.1 * i + 0.5, t);
        for (let j = 0; j < 9; j++) {
          const a = -0.9 + j / 8 * 1.8 + 0.6, r = 1.75;
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
          if (fen < 0.02 || e < 0.2) pick.hide(pn); else pick.put(pn, px, -2.6 + 0.35 * fen * (1 - fall), pz, fall * 1.5, -a, 0, 1, Math.max(Z, fen), 1);
          pn++;
        }
      }
      for (; pn < N * 9; pn++) pick.hide(pn);
      town.done(); pick.done();
      keys.forEach((k, i) => {
        const a = i / 40 * Math.PI * 2;
        const sw = Math.sin(t * 9 + i) * 0.5 * tk;
        k.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26 - 0.18, 0.05 * Math.sin(i));
        k.rotation.set(sw, i * 0.4, a - Math.PI / 2 + sw * 0.6 + Math.sin(i * 7.7) * 0.2);
      });
      ring.rotation.z = Math.sin(t * 4) * 0.15 * tk;
      // the little grey book: the page flips on each beat while he writes me up
      page.rotation.x = t > bookAt && t < runAt ? Math.sin((t - bookAt) / SPB * Math.PI) * 0.5 : 0;
      // and then we run past him: he slides out of the frame
      const pass = easeIn(clamp((t - runAt) / 2.2));
      man.position.x = 6.3 - pass * 18; man.scale.setScalar(Math.max(Z, f));
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(-8, 14, 6);
      ctx.bg = COL('#262b33');
      ctx.fog = 0.016;
    },
  };
}

// ================================================================ pre 2: run it past him, past his clipboard
function runPast(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const lines = inst(geo.box(6, 0.05, 0.05), looks.basic('#c9d6ff', { transparent: true, opacity: 0.5, depthWrite: false }), 90); g.add(lines);
  const N = 10, town = makeTown(ctx, N); g.add(town.group);
  const belt = makeBelt(ctx, 60, 2.4); belt.group.position.set(0, -1.9, -9); g.add(belt.group);
  const pages = Array.from({ length: 14 }, () => { const p = new THREE.Mesh(geo.box(0.56, 0.74, 0.01), looks.basic('#e4e1d6')); g.add(p); return p; });
  const sil = new THREE.Mesh(geo.rbox(1.15, 4.0, 0.6, 0.2), looks.basic('#1c1f25')); g.add(sil);
  const go = [T(243), T(247)];
  const dark = T(252.3);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), k = t - span.t0, sp = 10 + 14 * smooth(span.t0, dark, t);
      for (let i = 0; i < 90; i++) {
        const y = (hash(i * 1.1) - 0.5) * 16, z = -4 - hash(i * 2.3) * 24;
        if (Math.abs(y) < 2.4 && z > -12) { lines.hide(i); continue; }
        const x = 30 - ((k * sp * 2.2 + hash(i * 3.9) * 60) % 60);
        lines.put(i, x, y, z, 0, 0, 0, 1 + sp * 0.05, 1, 1);
      }
      lines.done();
      belt.set(-k * sp);
      for (let i = 0; i < N; i++) { const x = 30 - ((k * sp + i * 6) % 60); town.put(i, x, -1.85, -9, 0, 1.5 * f, 1, 1, 1); }
      town.done();
      // the clipboard's pages blown off behind us
      pages.forEach((p, i) => {
        const t0 = span.t0 + 0.1 * i, u = Math.max(0, t - t0);
        p.position.set(4 - u * (5 + hash(i) * 6), 1.5 + Math.sin(u * 2 + i) * 1.2 + u * (hash(i * 3) - 0.3) * 2, -5 - u * 2.5);
        p.rotation.set(u * (2 + hash(i * 5) * 4), u * 3, u * (hash(i * 7) - 0.5) * 6);
        p.visible = u > 0 && u < 5;
      });
      sil.position.set(6 - easeIn(clamp(k / 1.4)) * 22, -0.6, -5); sil.visible = k < 1.6;
      const go1 = Math.max(...go.map(x => t >= x ? Math.exp(-(t - x) / 0.2) : 0));
      ctx.post.zoom = 0.25 + 0.5 * go1;
      const dk = smooth(dark, dark + 0.4, t);
      ctx.post.dim = Math.max(ctx.post.dim, dk * 0.7);
      g.scale.setScalar(Math.max(Z, f * (1 - dk * 0.8)));
      ctx.light.set(0, 6, 4);
      ctx.bg = COL('#14171d').multiplyScalar(1 - dk);
      ctx.fog = 0.02;
    },
  };
}

// ================================================================ chorus 2: deeds in the furnace, smoke that smells like bread
function furnace(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.box(120, 0.1, 80), looks.basic('#140c08')); ground.position.set(0, -2.7, -30); g.add(ground);
  const body = looks.mesh(geo.box(9, 6, 5), 'brushed-anodized#steel'); body.position.set(0, 0.3, -16); g.add(body);
  const mouth = looks.mesh(geo.box(4.4, 2.4, 0.3), 'thermal-cam#hot'); mouth.position.set(0, -0.6, -13.4); g.add(mouth);
  const chims = [-3, 0, 3].map((x, i) => { const c = looks.mesh(geo.cyl(0.55, 0.7, 9, 16), 'brushed-anodized#steel'); c.position.set(x, 7.5, -16.5 - (i % 2)); g.add(c); return c; });
  const NP = 120, puffs = inst(geo.sphere(0.5, 18), looks.mat('dawn-ceramic#smoke'), NP); g.add(puffs);
  const ND = 26, deeds = inst(geo.box(0.6, 0.02, 0.8), looks.mat('blueprint#deed'), ND); g.add(deeds);
  const seals = inst(geo.cyl(0.1, 0.1, 0.03, 16), looks.basic('#b8282f'), ND); g.add(seals);
  const NT = 18, town = makeTown(ctx, NT); g.add(town.group);
  const kicks = between(beat.ev.kick, span.t0, span.t1);
  const glow = new THREE.Mesh(geo.sphere(1, 24), looks.basic('#ff8a2a', { transparent: true, opacity: 0.25, depthWrite: false })); glow.position.set(0, -0.6, -13); g.add(glow);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), kick = beat.env('kick', t, 0.18);
      // deeds thrown on the kicks, arcing into the mouth
      let d = 0;
      for (let i = lastIndex(kicks, t); i >= 0 && d < ND; i--) {
        const u = (t - kicks[i]) / 1.1; if (u > 1) break;
        const side = i % 2 ? 1 : -1, sx = side * (7 + hash(i) * 3), sy = -2.2, sz = -6 - hash(i * 2) * 3;
        const x = lerp(sx, 0, u), y = lerp(sy, -0.6, u) + Math.sin(u * Math.PI) * 4.5, z = lerp(sz, -13.4, u);
        deeds.put(d, x, y, z, u * 7 + i, u * 3, u * 5, 1.4 * f * (1 - smooth(0.85, 1, u)));
        seals.put(d, x, y + 0.03, z, u * 7 + i, u * 3, u * 5, 1.4 * f * (1 - smooth(0.85, 1, u)));
        d++;
      }
      for (; d < ND; d++) { deeds.hide(d); seals.hide(d); }
      deeds.done(); seals.done();
      // soft round smoke rising from three chimneys (against the rain of the first chorus)
      for (let i = 0; i < NP; i++) {
        const c = i % 3, life = 7, ph = hash(i * 4.4) * life, u = ((t - span.t0 + ph) % life) / life;
        const x = chims[c].position.x + Math.sin(u * 5 + i) * 0.6 * u + u * 3, y = 12 + u * 14, z = chims[c].position.z + Math.cos(i) * 0.5;
        const s = (0.8 + u * 3.6) * smooth(0, 0.08, u) * f * (t - span.t0 + ph > life * u ? 1 : 1);
        puffs.put(i, x, y, z, i, i * 0.3, 0, s);
      }
      puffs.done();
      for (let i = 0; i < NT; i++) { const sd = i < NT / 2 ? -1 : 1, j = i % (NT / 2); town.put(i, sd * (6.5 + j * 2.1), -2.65, -12 - j * 1.6, sd * -0.4, 1.4 * f, 1, 0.9 + 0.3 * kick); }
      town.done();
      glow.scale.setScalar(2.4 + 1.6 * kick);
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(0, 1.5, -9);
      ctx.bg = COL('#1b100b');
      ctx.fog = 0.016;
    },
  };
}

// ================================================================ drop 2: the questions and the answers
function answers(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, -7);
  const O = 'hollow-cast#rule';
  const mk = [];
  { const o = lockMesh(ctx, O, 3.4); mk.push(o); }                                                       // lock on the door?
  { const o = new THREE.Group(); for (let i = 0; i < 6; i++) { const p = looks.mesh(geo.box(0.32, 2.6, 0.16), O); p.position.set(-2.5 + i, 0, 0); o.add(p); const tip = looks.mesh(geo.cone(0.23, 0.4, 4), O); tip.position.set(-2.5 + i, 1.5, 0); tip.rotation.y = Math.PI / 4; o.add(tip); } for (const y of [-0.6, 0.6]) { const r = looks.mesh(geo.box(6, 0.2, 0.12), O); r.position.set(0, y, 0.12); o.add(r); } mk.push(o); }   // fence round the yard?
  { const o = new THREE.Group(); const p = looks.mesh(geo.box(2.8, 3.6, 0.08), O); o.add(p); const s = looks.mesh(geo.cyl(0.45, 0.45, 0.1, 24), O); s.rotation.x = Math.PI / 2; s.position.set(0.8, -1.1, 0.1); o.add(s); mk.push(o); }   // name on the deed?
  { const o = new THREE.Group(); const s = looks.mesh(starGeo(), O); s.scale.setScalar(1.6); o.add(s); mk.push(o); }                       // badge at the gate?
  { const o = new THREE.Group(); for (const sy of [-1, 1]) { const c = looks.mesh(geo.cone(1.1, 1.6, 24), O); c.position.y = sy * 0.8; c.rotation.x = sy > 0 ? Math.PI : 0; o.add(c); } mk.push(o); }   // wait for the others? (an hourglass)
  { const o = new THREE.Group(); o.add(looks.mesh(geo.ico(1.5, 1), O)); mk.push(o); }                                                      // dance where they dance? (a mirror ball)
  for (const o of mk) { o.userData.s = o.scale.x; g.add(o); }
  mk[1].userData.s = 1.2; mk[2].userData.s = 1.1; mk[3].userData.s = 1.1; mk[4].userData.s = 1.2; mk[5].userData.s = 1.15;
  const Q = [291.6, 299.6, 307.6, 315.6, 323.6, 331.6].map(T), A = [294, 302, 310, 318, 326, 334].map(T);
  const ram = looks.mesh(geo.box(8, 3, 3), 'brushed-anodized#steel'); g.add(ram);
  const face = looks.mesh(geo.box(7.6, 0.25, 2.6), 'thermal-cam'); g.add(face);
  const bed = looks.mesh(geo.box(10, 0.6, 3.4), 'brushed-anodized#steel'); bed.position.y = -2.5; g.add(bed);
  const sparks = makeSparks(ctx, 500); g.add(sparks.mesh);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      let ram01 = 0;
      mk.forEach((o, i) => {
        const q = Q[i], a = A[i], nq = Q[i + 1] ?? span.t1 + 2;
        const shown = t >= q - 0.15 && t < nq - 0.1;
        o.visible = shown;
        if (!shown) return;
        const pin = backOut(clamp((t - q + 0.15) / 0.4), 2);
        o.position.set(0, 0.4, 0); o.rotation.set(0.15, Math.sin(t * 1.3) * 0.5, 0);
        const bs = o.userData.s; o.scale.setScalar(Math.max(Z, pin * bs));
        if (i < 4) {   // NO KEYS: crushed flat by the ram
          const crush = t >= a ? 1 : 0;
          if (crush) { o.scale.set(pin * bs * 1.25, 0.06, pin * bs * 1.25); o.position.y = -2.1; o.rotation.set(0, 0.3, 0); }
          ram01 = Math.max(ram01, slamK(t - a));
        } else {       // ROLL IT OUT: shoved off along the line
          const r = easeIn(clamp((t - a) / 0.45));
          o.position.x = -r * 18; o.rotation.z = r * 3;
        }
      });
      ram.position.y = lerp(7.5, -0.4, ram01) + 1.5; face.position.y = lerp(7.5, -0.4, ram01);
      const crushes = A.slice(0, 4);
      sparks.update(t, liveEvents(crushes, t, 1.1, x => ({ t: x, x: 0, y: -1.8, z: 1.6, n: 120, up: 3, spread: 9, life: 1.1, flat: true })), f);
      const hit = Math.max(...crushes.map(x => t >= x ? Math.exp(-(t - x) / 0.12) : 0));
      ctx.post.flash = Math.max(ctx.post.flash, 0.35 * hit);
      ctx.post.aberration = 0.6 * hit;
      g.scale.setScalar(Math.max(Z, f));
      ctx.light.set(3, 6, 2);
      ctx.bg = COL('#0f0d10');
      ctx.fog = 0.01;
    },
  };
}

// ================================================================ verse 3a (stop-time): one comes back with a fence
function stoptime(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const belt = makeBelt(ctx, 52, 2.4); belt.group.position.set(0, -1.6, -9); g.add(belt.group);
  const house = houseMesh(ctx, 'voxel-relief#house', 'brushed-anodized#roof'); house.group.scale.setScalar(1.7); g.add(house.group);
  const fence = new THREE.Group(); house.group.add(fence);
  for (let j = 0; j < 11; j++) { const a = j / 10 * Math.PI * 2; const p = looks.mesh(geo.box(0.07, 0.45, 0.05), 'brushed-anodized#steel'); p.position.set(Math.cos(a) * 0.95, 0.22, Math.sin(a) * 0.95); p.rotation.y = -a; fence.add(p); }
  // the Inspector's ring of keys, hanging huge over the line
  const ring = new THREE.Group(); ring.position.set(4.6, 3.4, -5); g.add(ring);
  ring.add(looks.mesh(geo.torus(0.9, 0.08, 48, 10), 'klimt-gold#key'));
  const keys = []; for (let i = 0; i < 40; i++) { const k = keyMesh(ctx, 'klimt-gold#key', 1.6); ring.add(k); keys.push(k); }
  const cord = new THREE.Mesh(geo.cyl(0.03, 0.03, 8, 6), looks.basic('#4a4d55')); cord.position.set(4.6, 8.3, -5); g.add(cord);
  const hitsT = between(beat.ev.kick, span.t0, span.t1);
  const him = T(344.6);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), n = lastIndex(hitsT, t) + 1, last = lastOf(hitsT, t);
      const snap = easeOut(clamp((t - last) / 0.07));
      const x = 11 - (n - 1 + snap) * 0.95;
      house.group.position.set(Math.max(-1, x), -1.55, -9); house.group.rotation.y = 0.35;
      house.setOpen(0); house.setLit(1);
      belt.set(-(n - 1 + snap) * 0.95);
      const hit = Math.exp(-(t - last) / 0.18), sw = t > him ? Math.exp(-(t - him) / 1.2) : 0;
      ring.rotation.z = Math.sin((t - last) * 10) * 0.12 * hit + Math.sin((t - him) * 5) * 0.6 * sw;
      keys.forEach((k, i) => { const a = i / 40 * Math.PI * 2; k.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9 - 0.55, 0.1 * Math.sin(i * 3)); k.rotation.set(Math.sin(i * 1.7) * 0.4 + hit * 0.4 * Math.sin(i), i * 0.5, a - Math.PI / 2); });
      g.scale.setScalar(Math.max(Z, f));
      // stop-time light: a hard white flash on every hit, dark between
      ctx.light.set(1, 4, 2 + 3 * hit);
      ctx.bg = COL('#08080a').multiplyScalar(1 + 2.5 * hit);
      ctx.post.dim = Math.max(ctx.post.dim, 0.35 * (1 - hit));
      ctx.fog = 0.02;
    },
  };
}

// ================================================================ verse 3b: the dragons cough up coins at the gate
function hoard(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const NC = 210, coins = inst(geo.cyl(0.24, 0.24, 0.05, 20), looks.mat('klimt-gold#coin'), NC); g.add(coins);
  const ground = new THREE.Mesh(geo.box(60, 0.1, 40), looks.basic('#0b0907')); ground.position.set(0, -2.7, -15); g.add(ground);
  const gate = new THREE.Group(); gate.position.set(0, -2.65, -6.5); g.add(gate);
  for (const sx of [-1, 1]) {
    const post = looks.mesh(geo.box(0.4, 4.2, 0.4), 'brushed-anodized#steel'); post.position.set(sx * 2.1, 2.1, 0); gate.add(post);
    const cap = looks.mesh(geo.sphere(0.3, 16), 'brushed-anodized#steel'); cap.position.set(sx * 2.1, 4.35, 0); gate.add(cap);
    const leaf = new THREE.Group(); leaf.position.set(sx * 1.9, 0, 0); leaf.rotation.y = sx * -1.25; gate.add(leaf);       // open: no lock on it
    for (let i = 0; i < 6; i++) { const b = looks.mesh(geo.box(0.07, 2.6, 0.07), 'brushed-anodized#steel'); b.position.set(-sx * (0.15 + i * 0.32), 1.5, 0); leaf.add(b); }
    for (const y of [0.4, 2.6]) { const r = looks.mesh(geo.box(1.9, 0.1, 0.08), 'brushed-anodized#steel'); r.position.set(-sx * 0.95, y, 0); leaf.add(r); }
  }
  const t0 = span.t0, cough = T(352.6), sick = T(360.6);
  const snares = between(beat.ev.snare, cough, span.t1);
  // the unseen body: scales along a long S-curve sliding past in the dark
  const curve = (s, t, out) => {
    const k = (t - t0) * 0.08;
    out.set(lerp(18, -18, s) + 7 - k * 22, 2.2 + 2.2 * Math.sin(s * 6.5 + t * 0.6), -13 + 3 * Math.cos(s * 4.2 + t * 0.3));
    return out;
  };
  const P = V(0, 0, 0), Pn = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      for (let i = 0; i < NC; i++) {
        const row = i % 3, s = Math.floor(i / 3) / (NC / 3);
        const j = Math.floor(hash(i * 7.3) * 40);
        const dt = j < snares.length ? t - snares[j] : -1;
        curve(s, t, P); curve(s + 0.004, t, Pn);
        const ax = Math.atan2(Pn.y - P.y, Pn.x - P.x);
        const ox = -Math.sin(ax) * (row - 1) * 0.36, oy = Math.cos(ax) * (row - 1) * 0.36;
        let x = P.x + ox, y = P.y + oy, z = P.z + row * 0.05, rx = Math.PI / 2 - 0.5, ry = 0, rz = ax + (row - 1) * 0.3, sc = 1.4;
        if (dt >= 0) {   // coughed loose: it tumbles to the pile at the gate
          const st = j < snares.length ? snares[j] : t;
          curve(s, st, P);
          const u = clamp(dt / 0.9);
          const px = (hash(i * 1.9) - 0.5) * 4.5, pz = -6 + (hash(i * 4.1) - 0.5) * 3, py = -2.62 + hash(i * 2.9) * 0.4;
          x = lerp(P.x, px, u); z = lerp(P.z, pz, u); y = lerp(P.y, py, easeIn(u)) + Math.sin(u * Math.PI) * 2;
          rx = u * 11 + i; rz = u * 7; if (u >= 1) { rx = (hash(i) - 0.5) * 0.5; rz = 0; }
        }
        coins.put(i, x, y, z, rx, ry, rz, sc * f);
      }
      coins.done();
      // sick: the gold goes green
      const sk = smooth(sick, sick + 2.2, t);
      looks.P('klimt-gold#coin').color('uGold', '#8aa653', sk).set('uShine', lerp(1.6, 0.35, sk));
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      // the light comes from behind the curve, occluded by it
      ctx.light.set(-2 + Math.sin(t * 0.5) * 3, 6, -4);
      ctx.bg = COL('#0b0806');
      ctx.fog = 0.02;
    },
  };
}

// ================================================================ verse 3c: his keys melted down for doorknobs
function melt(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -1.0, -6.5);
  const pot = looks.mesh(geo.cyl(1.3, 0.95, 1.6, 32, true), 'brushed-anodized#steel'); pot.position.set(-1.5, -0.6, 0); g.add(pot);
  const potIn = new THREE.Mesh(geo.cyl(1.22, 1.22, 0.08, 32), looks.mat('thermal-cam#hot')); potIn.position.set(-1.5, 0.05, 0); g.add(potIn);
  const heat = new THREE.Mesh(geo.sphere(1, 24), looks.basic('#ff7a1a', { transparent: true, opacity: 0.1, depthWrite: false })); heat.position.set(-1.5, 0.1, 0); g.add(heat);
  const shelf = looks.mesh(geo.box(9, 0.14, 1.2), 'brushed-anodized#steel'); shelf.position.set(4.2, -0.9, 0); g.add(shelf);
  const beats = []; for (let b = 368; b < 384; b += 1) beats.push(T(b));
  const items = beats.map((tb, k) => {
    const kind = tb < T(376.4) ? 0 : tb < T(380.4) ? 1 : 2;
    const inp = kind === 0 ? keyMesh(ctx, 'klimt-gold#key', 2.2) : kind === 1 ? (() => { const s = looks.mesh(starGeo(), 'klimt-gold#key'); s.scale.setScalar(0.45); return s; })() : looks.mesh(geo.box(0.12, 1.3, 0.08), 'brushed-anodized#steel');
    const out = kind === 0 ? looks.mesh(geo.sphere(0.2, 20), 'klimt-gold#key') : kind === 1 ? (() => { const b = looks.mesh(geo.cyl(0.2, 0.2, 0.06, 20), 'klimt-gold#key'); b.rotation.x = Math.PI / 2; const w = new THREE.Group(); w.add(b); return w; })() : looks.mesh(springGeo(), 'brushed-anodized#steel');
    g.add(inp, out);
    return { tb, kind, inp, out, k };
  });
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      let hot = 0;
      for (const it of items) {
        const u = (t - it.tb + 0.6) / 0.6;                         // falling in over the 0.6 s before its beat
        it.inp.visible = u > 0 && u < 1.25;
        it.inp.position.set(-1.5, lerp(6.5, -0.2, easeIn(clamp(u))), 0);
        it.inp.rotation.set(0, u * 3, it.kind === 2 ? 0 : 0.3);
        if (u > 1) it.inp.scale.y = Math.max(Z, (1.25 - u) * 4) * (it.kind === 0 ? 2.2 : it.kind === 1 ? 0.45 : 1);
        else it.inp.scale.setScalar(it.kind === 0 ? 2.2 : it.kind === 1 ? 0.45 : 1);
        if (u > 0.95 && u < 1.6) hot = Math.max(hot, 1 - Math.abs(u - 1.1) * 2);
        // what comes out: it hops over to the shelf and stays
        const v = (t - it.tb - 0.25) / 0.5;
        it.out.visible = v > 0;
        const sx = 1.0 + (it.k % 15) * 0.55, sy = -0.6 + (it.kind === 2 ? 0.25 : 0.1);
        it.out.position.set(lerp(-1.5, sx, easeOut(clamp(v))), lerp(0.3, sy, clamp(v)) + Math.sin(clamp(v) * Math.PI) * 1.6, 0);
        it.out.scale.setScalar(Math.max(Z, backOut(clamp(v * 1.4), 2)) * (it.kind === 2 ? 1 : 1.1) * f);
      }
      potIn.scale.setScalar(1 + 0.04 * hot);
      heat.scale.setScalar(0.9 + 1.1 * hot);
      g.scale.setScalar(Math.max(Z, f));
      ctx.light.set(-1.5, 1.2 + hot, -4);
      ctx.bg = COL('#120a07');
      ctx.fog = 0.012;
    },
  };
}

// ================================================================ verse 3d: I drew every hinge, every neighbour, the chair where you'll sit
function drawn(ctx, span) {
  const { looks, beat } = ctx;
  const D = 'blueprint#draw';
  const g = new THREE.Group(); g.position.set(0.6, -1.0, -4.2); g.rotation.x = 0.34;
  const sheet = looks.mesh(geo.box(18, 0.05, 9), 'blueprint#sheet'); sheet.position.y = -0.03; g.add(sheet);
  const parts = [];                                                // [object, beat it is drawn on]
  const add = (o, b) => { g.add(o); parts.push({ o, t: T(b), s: o.scale.clone() }); };
  // hinges and a door
  const dr = door(looks, D, 1.1, 2.1, 0.1, true); dr.group.position.set(-6.4, 0, 0.5); dr.panel.rotation.y = -0.9; add(dr.group, 384.6);
  for (let i = 0; i < 3; i++) { const h = looks.mesh(geo.cyl(0.07, 0.07, 0.24, 12), D); h.position.set(-6.95, 0.3 + i * 0.75, 0.55); add(h, 385.6 + i); }
  // the neighbours
  for (let i = 0; i < 6; i++) { const hm = houseMesh(ctx, D, D, '#e6f3ff'); hm.group.position.set(-4 + i * 1.9, 0, -3.2); hm.setOpen(0.6); hm.setLit(0); add(hm.group, 388.6 + i * 0.6); }
  // the table and the chairs; the one pulled out for you
  const top = looks.mesh(geo.box(3.4, 0.12, 1.6), D); top.position.set(1.8, 1.0, 0.7); add(top, 392.6);
  for (const [x, z] of [[0.3, 0.05], [3.3, 0.05], [0.3, 1.35], [3.3, 1.35]]) { const l = looks.mesh(geo.box(0.1, 1.0, 0.1), D); l.position.set(x, 0.5, z); add(l, 393); }
  const chairs = [];
  for (let i = 0; i < 5; i++) { const c = chair(looks, D); const side = i < 2 ? -1 : 1; c.position.set(i < 2 ? 1.0 + i * 1.6 : i === 4 ? 4.2 : 1.0 + (i - 2) * 1.6, 0, i < 2 ? -0.5 : i === 4 ? 0.7 : 1.9); c.rotation.y = i < 2 ? 0 : i === 4 ? -Math.PI / 2 : Math.PI; add(c, 393.4 + i * 0.3); chairs.push(c); }
  const yours = chair(looks, 'dawn-ceramic#chair'); yours.position.set(-0.5, 0, 0.7); yours.rotation.y = Math.PI / 2; add(yours, 395.4);
  const glow = new THREE.Mesh(geo.cyl(1.0, 1.0, 0.02, 32), looks.basic('#ffd9a0', { transparent: true, opacity: 0.35, depthWrite: false })); glow.position.set(-0.9, 0.03, 1.2); g.add(glow);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      for (const p of parts) { const k = backOut(clamp((t - p.t) / 0.3), 2.2); p.o.visible = k > 0.001; p.o.scale.copy(p.s).multiplyScalar(Math.max(Z, k * f)); }
      // the chair is pulled out and turned toward you
      const pull = smooth(T(396), T(398), t);
      yours.position.set(-0.5 - pull * 0.9, 0, 0.7 + pull * 0.6); yours.rotation.y = Math.PI / 2 + pull * 0.6;
      glow.visible = pull > 0.01; glow.scale.setScalar(Math.max(Z, pull));
      ctx.light.set(-2 + 2 * pull, 5, 3);
      ctx.bg = COL('#0b1e3c');
      ctx.fog = 0.0;
      g.scale.setScalar(Math.max(Z, f));
    },
  };
}

// ================================================================ the line stops (stretch): tape stop, banks of light going out
function lineStops(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(60, 0.2, 60), looks.basic('#0c0b0d')); floor.position.y = -0.1; g.add(floor);
  const P = [];
  for (let i = 0; i < 5; i++) { const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.6, 6, 1.8); p.group.position.set(-8 + i * 4, 0, 0); g.add(p.group); P.push(p); }
  const belt = makeBelt(ctx, 44, 1.6); belt.group.position.set(0, 0.72, 0); g.add(belt.group);
  const N = 20, town = makeTown(ctx, N); g.add(town.group);
  const sparks = makeSparks(ctx, 300); g.add(sparks.mesh);
  const S0 = 160.0, S1 = 161.6;
  // the tape stop: the factory's own clock slows to nothing
  const tau = t => t < S0 ? t : t < S1 ? S0 + 1.6 * ((t - S0) / 1.6 - 0.5 * ((t - S0) / 1.6) ** 2) : S0 + 0.8;
  const pre = bassHits(ctx, span.t0 - 3, S0 + 0.8).map(e => ({ ...e, p: Math.min(4, Math.floor(e.h * 5)) }));
  const per = [0, 1, 2, 3, 4].map(i => pre.filter(e => e.p === i).map(e => e.t));
  const outAt = i => S1 + 0.1 + i * 0.32;                       // lamps die far to near
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), tt = tau(t);
      P.forEach((p, i) => { p.set(slamAt(per[i], tt) * (t < S1 ? 1 : 0.6)); const on = 1 - smooth(outAt(4 - i), outAt(4 - i) + 0.1, t); p.lamp.visible = on > 0.05; });
      belt.set(-tt * 3.2);
      let n = 0;
      for (let i = pre.length - 1; i >= 0 && n < N; i--) { const e = pre[i]; if (e.t > tt) continue; const x = -8 + e.p * 4 - (tt - e.t) * 3.2; if (x < -22) break; town.put(n++, x, 0.75, 0, 0, 1.05, 1, 1 - smooth(S1, S1 + 1.5, t)); }
      for (; n < N; n++) town.hide(n);
      town.done();
      sparks.update(tt, liveEvents(pre.map(e => e.t), tt, 0.9, (x, i) => ({ t: x, x: -8 + pre[i].p * 4, y: 1.05, z: 0.9, n: 20, up: 3, spread: 4 })), 1 - smooth(S1, S1 + 0.6, t));
      const dark = smooth(S1, outAt(4) + 0.3, t);
      ctx.post.dim = Math.max(ctx.post.dim, dark * 0.96 * (1 - smooth(T(407.6), T(408.6), t)));
      // silence, then far off a single point of light: the first one I made
      const k = clamp((t - S0) / 6);
      ctx.cam.want(V(lerp(0, 0, k), lerp(3.4, 6, k), lerp(17, 24, k)), V(0, lerp(3.2, 1, k), 0), 46, 1.2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0, 9, 6);
      ctx.bg = COL('#0d0b0e').multiplyScalar(1 - dark);
      ctx.fog = 0.012;
      g.scale.setScalar(dark > 0.995 || t > T(407.6) ? Z : Math.max(Z, f));
    },
  };
}

// ================================================================ THE TURN: the first one I made fits in my hand (7/8 music box)
const BOX = V(0, -2.7, -1.2);
function musicBox(ctx, span) {
  const { looks, beat, music } = ctx;
  const g = new THREE.Group(); g.position.copy(BOX);
  const W = 'dawn-ceramic#box', TW = 'dawn-ceramic';
  const base = looks.mesh(geo.rbox(2.6, 0.55, 1.5, 0.08), W); base.position.y = 0.27; g.add(base);
  const drum = looks.mesh(geo.cyl(0.26, 0.26, 1.7, 32), 'brushed-anodized#steel'); drum.rotation.z = Math.PI / 2; drum.position.set(0, 0.85, -0.52); g.add(drum);
  const pins = inst(geo.cyl(0.025, 0.025, 0.08, 6), looks.mat('brushed-anodized#steel'), 36); g.add(pins);
  const teeth = [], NT = 14;
  for (let i = 0; i < NT; i++) { const tth = looks.mesh(geo.box(0.07, 0.03, 0.5), 'brushed-anodized#steel'); tth.position.set(-0.72 + i * 0.11, 1.18, -0.6); g.add(tth); teeth.push(tth); }
  const sparkI = inst(geo.sphere(0.04, 8), looks.basic('#fff2cf'), NT); g.add(sparkI);
  const table = looks.mesh(geo.cyl(0.82, 0.82, 0.08, 48), W); table.position.set(0, 0.6, 0.22); g.add(table);
  const ring = new THREE.Group(); ring.position.set(0, 0.64, 0.22); g.add(ring);
  const houses = [];
  for (let i = 0; i < 7; i++) { const h = houseMesh(ctx, TW, 'brushed-anodized#roof', '#ffd48a'); const a = i / 7 * Math.PI * 2; h.group.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56); h.group.rotation.y = -a + Math.PI / 2; h.group.scale.setScalar(0.3); ring.add(h.group); houses.push(h); }
  // the one key he keeps: the wind-up key in the side of the box
  const wind = new THREE.Group(); wind.position.set(1.45, 0.3, 0); g.add(wind);
  const shaft = looks.mesh(geo.cyl(0.04, 0.04, 0.3, 12), 'klimt-gold#key'); shaft.rotation.z = Math.PI / 2; shaft.position.x = -0.1; wind.add(shaft);
  const bow = new THREE.Group(); bow.position.x = 0.1; wind.add(bow);
  for (const sy of [-1, 1]) { const w = looks.mesh(geo.torus(0.13, 0.035, 20, 8), 'klimt-gold#key'); w.rotation.y = Math.PI / 2; w.position.y = sy * 0.14; bow.add(w); }
  const pool = new THREE.Mesh(geo.cyl(2.6, 2.6, 0.02, 48), looks.basic('#ffd9a0', { transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending })); pool.position.y = 0.01; g.add(pool);
  // the giant factory around it, in the dark: the same presses, a hundred times its size
  const giants = new THREE.Group(); giants.position.set(-BOX.x, -BOX.y, -BOX.z); g.add(giants);
  for (let i = 0; i < 5; i++) { const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.6, 6, 1.8); p.group.scale.setScalar(3.2); p.group.position.set(-44 + i * 22, -6, -62); p.lamp.visible = false; giants.add(p.group); }
  const T0 = T(408), BAR = 3.5 * SPB;
  const notes = [...noteTimes(ctx, 'harp', T0 - 1, T(492)), ...noteTimes(ctx, 'pizz', T0 - 1, T(492))].sort((a, b) => a.t - b.t);
  const nt = notes.map(n => n.t);
  const open = T(422.5), almost0 = T(436.5), hero = T(478.5);
  return {
    group: g,
    update(t, info) {
      const q = ctx.quiet, al = ctx.almost;
      const appear = smooth(T0 - 0.2, T0 + 1.2, t);
      // the turntable steps in 7/8: 2 + 2 + 3 eighths, a quarter turn every four bars
      const bt = (t - T0) / SPB, bar = Math.floor(bt / 3.5), inBar = bt - bar * 3.5;
      const gi = inBar < 1 ? 0 : inBar < 2 ? 1 : 2, gs = [0, 1, 2][gi], gl = [1, 1, 1.5][gi];
      const stepK = easeOut(clamp((inBar - gs) / 0.35));
      const steps = bar * 3.5 + gs + gl * stepK;
      ring.rotation.y = t > T0 ? -steps / 14 * Math.PI / 2 * 2 : 0;
      drum.rotation.x = (t - T0) * 0.9;
      for (let i = 0; i < 36; i++) { const a = i * 2.39 + (t - T0) * 0.9, x = -0.78 + (i % 13) * 0.12; pins.put(i, x, 0.85 + Math.cos(a) * 0.28, -0.52 + Math.sin(a) * 0.28, a, 0, Math.PI / 2, 1); }
      pins.done();
      // the comb: each harp or pizz note plucks a tooth and a pin-spark
      for (let i = 0; i < NT; i++) { teeth[i].rotation.x = 0; sparkI.hide(i); }
      for (let j = lastIndex(nt, t); j >= 0 && t - nt[j] < 0.5; j--) {
        const i = notes[j].midi % NT, e = Math.exp(-(t - nt[j]) / 0.12);
        teeth[i].rotation.x = Math.max(teeth[i].rotation.x, e * 0.35);
        sparkI.put(i, -0.72 + i * 0.11, 1.25 + e * 0.2, -0.45, 0, 0, 0, Math.max(Z, e * 1.4));
      }
      sparkI.done();
      // the little doors: shut until the key is wound, then open, each one breathing with the notes
      houses.forEach((h, i) => {
        let o = smooth(open, open + 1.2, t);
        for (let j = lastIndex(nt, t); j >= 0 && t - nt[j] < 0.7; j--) if (notes[j].midi % 7 === i) o = Math.max(o, Math.exp(-(t - nt[j]) / 0.35));
        const keep = i === 0;
        h.setOpen(keep ? o * (1 - q) : Math.max(o, smooth(hero, hero + 0.6, t)));
        h.setLit(1);
        h.group.scale.setScalar(Math.max(Z, 0.38 * (keep ? 1 : 1 - q)));
      });
      wind.rotation.x = -(t - T0) * 0.6;
      bow.scale.setScalar(1 + 0.35 * al);
      pool.material.opacity = 0.012 + 0.02 * smooth(hero, hero + 1, t);   // linear light: tiny values already read (the lens converts to display)
      const sc = Math.max(Z, appear * (1 - easeOut(clamp(info.out * 2))));
      [base, drum, pins, table, ...teeth].forEach(m => { m.scale.setScalar ? null : 0; });
      g.scale.setScalar(sc * 1.5);
      giants.visible = appear > 0.3;
      g.children.forEach(c => { if (c !== ring && c !== wind && c !== pool && c !== giants && c !== table) c.visible = q < 0.9; });
      // camera: close and low over the tiny town, the hall huge behind it
      if (t > T(415.5)) ctx.cam.want(V(Math.sin(t * 0.12) * 2.2, lerp(0.6, 0, q), lerp(10, 8, q + 0.5 * al)), V(0, -0.9, -1), 40, 1);
      ctx.light.set(al > 0.1 ? BOX.x + 2.5 : Math.sin(t * 0.4) * 2, BOX.y + 3.2, BOX.z + 2.4);
      ctx.bg = COL('#08080b');
      ctx.fog = 0.013;
    },
  };
}

// ================================================================ the 7/8 drop (stretch): the whole factory plays the music box
function factory78(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const DZ = -16;
  const drum = looks.mesh(geo.cyl(4.2, 4.2, 30, 64), 'brushed-anodized#steel'); drum.rotation.z = Math.PI / 2; drum.position.set(0, 0, DZ); g.add(drum);
  const NP = 70, pins = inst(geo.cyl(0.35, 0.35, 1.4, 12), looks.mat('hollow-cast'), NP); g.add(pins);
  const P = [];
  for (let i = 0; i < 7; i++) { const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.8, 7, 2); p.group.position.set(-12.6 + i * 4.2, 3.6, DZ + 1); g.add(p.group); P.push(p); }
  const sparks = makeSparks(ctx, 600); g.add(sparks.mesh);
  const floor = new THREE.Mesh(geo.box(80, 0.2, 60), looks.basic('#0b0a0c')); floor.position.set(0, -4.4, -10); g.add(floor);
  const D78 = T(492), BAR = 3.5 * SPB;
  const hitsB = bassHits(ctx, D78 - 0.05, span.t1 + 1, ['morphbass2', 'morphbass4']);
  const ks = between(beat.ev.kick, D78 - 0.05, span.t1 + 1);
  const hitsAll = [...hitsB.map(e => e.t), ...ks].sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.09);
  const pressOf = i => [0, 2, 4, 6, 1, 3, 5][i % 7];
  const per = Array.from({ length: 7 }, (_, p) => hitsAll.filter((x, i) => pressOf(i) === p));
  const cams = [[V(0, 0.5, 9), V(0, 3, -12), 52], [V(-9, -2.6, 4), V(2, 4, DZ), 58], [V(13, 9, 8), V(-2, 1, DZ), 44]];
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), on = t >= D78;
      const lightsOn = smooth(span.t0 + 1, D78, t);
      drum.rotation.x = on ? (t - D78) / BAR * Math.PI * 2 / 7 * 2 : 0;
      for (let i = 0; i < NP; i++) {
        const a = drum.rotation.x + (i % 10) / 10 * Math.PI * 2 + Math.floor(i / 10) * 0.37, x = -12.6 + Math.floor(i / 10) * 4.2;
        pins.put(i, x, Math.cos(a) * 4.6, DZ + Math.sin(a) * 4.6, a, 0, 0, Math.max(Z, lightsOn));
      }
      pins.done();
      P.forEach((p, i) => { p.set(on ? slamAt(per[i], t) : 0); p.lamp.visible = smooth(span.t0 + 1 + i * 0.6, span.t0 + 1.2 + i * 0.6, t) > 0.5; p.group.scale.setScalar(Math.max(Z, lightsOn)); });
      sparks.update(t, on ? liveEvents(hitsAll, t, 0.9, (x, i) => ({ t: x, x: -12.6 + pressOf(i) * 4.2, y: 4.4, z: DZ + 2, n: 32, up: 3.4, spread: 5 })) : [], f);
      // the drop cuts on every two bars of seven
      if (!on) { const k = clamp((t - span.t0) / (D78 - span.t0)); ctx.cam.want(V(0, lerp(-0.6, 1.0, k), lerp(6, 12, k)), V(0, lerp(-1.8, 2, k), lerp(-1, -12, k)), 46, 1.2); }
      else { const c = cams[Math.floor((t - D78) / (2 * BAR)) % cams.length]; ctx.cam.want(c[0], c[1], c[2], 6); if ((t - D78) % (2 * BAR) < 0.04) ctx.cam.cut(); }
      if (info.k < 0.05 || Math.abs(t - D78) < 0.04) ctx.cam.cut();
      const kick = beat.env('kick', t, 0.12);
      ctx.light.set(0, 10 + kick, 4);
      ctx.bg = COL('#0c0a0d').multiplyScalar(lightsOn);
      ctx.post.aberration = on ? 0.4 * kick : 0;
      ctx.fog = 0.014;
      g.scale.setScalar(Math.max(Z, f));
    },
  };
}

// ================================================================ final chorus: the city in the rain
function city(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const plane = new THREE.Group(); plane.position.set(0, -5.5, -20); plane.rotation.x = 0.5; g.add(plane);
  const ground = new THREE.Mesh(geo.box(80, 0.1, 50), looks.basic('#0b111c')); ground.position.set(0, -0.06, -8); plane.add(ground);
  const fac = looks.mesh(geo.box(10, 5, 5), 'brushed-anodized#steel'); fac.position.set(0, 2.5, -30); plane.add(fac);
  const road = new THREE.Mesh(geo.box(0.5, 0.05, 40), looks.basic('#ffb45a', { transparent: true, opacity: 0.18, depthWrite: false })); road.position.set(0, 0.02, -10);
  const CX = 13, CZ = 12, N = CX * CZ, town = makeTown(ctx, N); plane.add(town.group);
  const rain = makeRain(ctx, 600, { x0: -30, x1: 30, y0: -6, y1: 14, z0: -40, z1: 0 }, 20); g.add(rain.mesh);
  const t0 = span.t0, slam = T(544);
  const bells = noteTimes(ctx, 'bells', t0, span.t1).map(n => n.t);
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), kick = beat.env('kick', t, 0.18), bell = Math.max(0, ...bells.map(b => t >= b ? Math.exp(-(t - b) / 0.6) : 0));
      let n = 0;
      for (let i = 0; i < CX; i++) for (let j = 0; j < CZ; j++) {
        const x = (i - (CX - 1) / 2) * 2.4 + (j % 2) * 0.6, z = -27 + j * 2.6;
        if (Math.abs(x) < 1.4) { town.hide(n++); continue; }
        // they spread out from the factory: nearest first, dropping into place
        const d = Math.hypot(x, z + 30), at = t0 + d * 0.22 - 1;
        const k = backOut(clamp((t - at) / 0.5), 2);
        if (k <= 0.001) { town.hide(n++); continue; }
        town.put(n++, x, (1 - clamp((t - at) / 0.5)) * 4, z, Math.floor(hash(i * 3 + j) * 4) * Math.PI / 2 * 0.25, 1.15 * k * f, smooth(slam - 0.1, slam + 0.2, t) * 0.6 + 0.3, 0.8 + 0.4 * kick + bell);
      }
      for (; n < N; n++) town.hide(n);
      town.done();
      rain.update(t, f);
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(0, 10, 4);
      ctx.bg = COL('#0b1322');
      ctx.fog = 0.016;
    },
  };
}

// ================================================================ final drop (stretch): every line at once
function everyLine(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(90, 0.2, 140), looks.basic('#0d0c0f')); floor.position.set(0, -0.1, -40); g.add(floor);
  const LX = [-12, -6, 0, 6, 12], RZ = [-8, -22, -36];
  const P = [];
  for (let l = 0; l < 5; l++) for (let r = 0; r < 3; r++) {
    const p = makePress(ctx, 'brushed-anodized#steel', 'brushed-anodized#ram', 2.2, 5.5, 1.6); p.group.position.set(LX[l], 0, RZ[r]); p.group.rotation.y = Math.PI / 2; g.add(p.group); P.push({ p, l, r });
  }
  const belts = LX.map(x => { const b = makeBelt(ctx, 110, 1.4); b.group.rotation.y = Math.PI / 2; b.group.position.set(x, 0.72, -40); g.add(b.group); return b; });
  const N = 90, town = makeTown(ctx, N); g.add(town.group);
  const sparks = makeSparks(ctx, 900); g.add(sparks.mesh);
  g.add(rafters(ctx, 'brushed-anodized#steel', -4, -80, 11, 6, 50));
  const drop = T(568);
  const hits = bassHits(ctx, span.t0 - 0.05, span.t1 + 1, ['morphbass2', 'morphbass3', 'morphbass5']);
  const ht = hits.map(e => e.t);
  const pick = (i, h) => { const l = Math.min(4, Math.floor(h * 5)), r = i % 3; return l * 3 + r; };
  const per = P.map((_, k) => hits.filter((e, i) => pick(i, e.h) === k).map(e => e.t));
  const climb = T(600);
  const cams = [
    t => [V(0, 13, 14 - t * 0.8), V(0, 0, -20 - t), 50],
    t => [V(-3, 1.6, 6 - t * 1.4), V(-3, 2.2, -30), 60],
    t => [V(26, 8, -14), V(0, 2, -22), 42],
    t => [V(-20 + t * 1.5, 18, -10), V(0, 0, -22), 46],
  ];
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), on = t >= drop;
      P.forEach(({ p }, k) => { p.set(on ? slamAt(per[k], t) : 0); p.lamp.visible = true; });
      const BS = 4.5;
      belts.forEach(b => b.set(t * BS));
      // houses stream toward the camera down every line, stamped out at the presses
      let n = 0;
      for (let i = lastIndex(ht, t); i >= 0 && n < N; i--) {
        const k = pick(i, hits[i].h), { l, r } = P[k], age = t - ht[i], z = RZ[r] + age * BS;
        if (z > 14) break;
        const sq = age < 0.06 ? 0.15 : lerp(0.15, 1, backOut(clamp((age - 0.06) / 0.3), 3));
        town.put(n++, LX[l], 0.75, z, Math.PI / 2, 0.95 * f, smooth(0.2, 0.8, age), 1, sq);
      }
      for (; n < N; n++) town.hide(n);
      town.done();
      sparks.update(t, liveEvents(ht, t, 0.8, (x, i) => { const { l, r } = P[pick(i, hits[i].h)]; return { t: x, x: LX[l], y: 1.1, z: RZ[r] + 0.9, n: 22, up: 3.4, spread: 4 }; }), f);
      // camera: cut every four bars; on the climb it rises until the whole factory is a pattern
      const seg = Math.floor(Math.max(0, t - drop) / (16 * SPB)), u = ((t - drop) % (16 * SPB));
      if (t < climb) { const c = cams[seg % cams.length](u); ctx.cam.want(c[0], c[1], c[2], 6); if (u < 0.04 && on) ctx.cam.cut(); }
      else { const k = smooth(climb, T(632), t); ctx.cam.want(V(Math.sin(t * 0.1) * 6, lerp(12, 46, k), lerp(10, 2, k)), V(0, 0, -24), lerp(50, 40, k), 2); if (Math.abs(t - climb) < 0.04) ctx.cam.cut(); }
      if (!on) ctx.cam.want(V(0, 4, 16), V(0, 2, -20), 44, 2);
      if (info.k < 0.05 || Math.abs(t - drop) < 0.04) ctx.cam.cut();
      const kick = beat.env('kick', t, 0.12);
      ctx.light.set(Math.sin(t * 0.7) * 10, 12 + kick * 2, -10);
      ctx.bg = COL('#0d0b0f');
      ctx.post.aberration = on ? 0.45 * kick : 0;
      ctx.post.zoom = on ? 0.15 * beat.env('snare', t, 0.1) : 0;
      ctx.fog = 0.011;
      g.scale.setScalar(Math.max(Z, f));
    },
  };
}

// ================================================================ outro: dawn; the last one out leaves it open
function dawn(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const floor = new THREE.Mesh(geo.box(60, 0.1, 60), looks.basic('#14110f')); floor.position.set(0, -2.7, -20); g.add(floor);
  const wall = new THREE.Group(); wall.position.set(0, -2.7, -24); g.add(wall);
  for (const [x, w] of [[-12, 16], [12, 16]]) { const b = new THREE.Mesh(geo.box(w, 16, 0.6), looks.basic('#0e0c0b')); b.position.set(x, 8, 0); wall.add(b); }
  const lintel = new THREE.Mesh(geo.box(8, 6, 0.6), looks.basic('#0e0c0b')); lintel.position.set(0, 13, 0); wall.add(lintel);
  const sky = new THREE.Mesh(geo.box(8.2, 10.2, 0.1), looks.basic('#ffe3bf')); sky.position.set(0, 5, -1.2); wall.add(sky);
  // the great door, swung wide
  const leaf = new THREE.Group(); leaf.position.set(4, 0, 0.4); wall.add(leaf);
  const panel = looks.mesh(geo.box(4, 10, 0.25), 'brushed-anodized#steel'); panel.position.set(-2, 5, 0); leaf.add(panel);
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(8, 24), looks.basic('#ffd9a8', { transparent: true, opacity: 0.18, depthWrite: false })); beam.rotation.x = -Math.PI / 2; beam.position.set(0, -2.64, -12); g.add(beam);
  const belt = makeBelt(ctx, 30, 2); belt.group.rotation.y = Math.PI / 2; belt.group.position.set(0, -2.3, -10); g.add(belt.group);
  const box = houseMesh(ctx, 'dawn-ceramic', 'brushed-anodized#roof', '#ffd48a'); g.add(box.group);
  return {
    group: g,
    update(t, info) {
      const u = info.u, f = fadeOut(info);
      leaf.rotation.y = lerp(-0.2, 1.35, smooth(span.t0, span.t0 + 6, t));
      // the last house rolls out through the open door, slowly
      const z = lerp(2, -24, smooth(span.t0 + 2, span.t1 - 2, t));
      belt.set(-z);
      box.group.position.set(0, -2.15, z); box.group.scale.setScalar(1.3); box.setOpen(1); box.setLit(1 - smooth(0.6, 1, u));
      sky.material.color.set('#ffe3bf').multiplyScalar(0.6 + 0.4 * smooth(0, 0.6, u));
      ctx.light.set(0, 6, -20);
      ctx.bg = COL('#191412').multiplyScalar(0.8 + 0.4 * u);
      ctx.fog = 0.018;
      g.scale.setScalar(Math.max(Z, 0.001 + f));
    },
  };
}

// ================================================================ the shader score
const SEC = [[0, 'intro'], [32, 'verse'], [96, 'pre'], [112, 'chorus'], [140, 'drop'], [176, 'verse2'], [240, 'pre'], [256, 'chorus2'], [288, 'drop2'],
  [336, 'stop'], [352, 'hoard'], [368, 'verse3'], [384, 'drawn'], [400, 'halt'], [408, 'turn'], [492, 'drop78'], [520, 'final'], [568, 'drop3'], [632, 'outro']];
const secAt = b => { let s = SEC[0]; for (const e of SEC) if (b >= e[0]) s = e; return s[1]; };

function shade(t, ctx) {
  const L = ctx.looks, b = ctx.beat, m = ctx.music, bt = b.beat(t), sec = secAt(bt);
  const kick = b.env('kick', t, 0.12), snare = b.env('snare', t, 0.1);
  const bass = m.env('morphbass2', t, 0.18), bh = m.height('morphbass2', t);
  const drop = /drop/.test(sec), chorus = /chorus|final/.test(sec), verse = /verse|stop|hoard|drawn|intro/.test(sec);
  const turn = sec === 'turn' || sec === 'halt';
  const q = ctx.quiet;
  // scene materials (variants): fixed colours, a little life
  L.P('brushed-anodized#steel').color('uDyeA', '#80868f', 1).color('uDyeB', '#2a2e36', 1).set('uSheen', 0.55 + 0.5 * kick).set('uTight', 30);
  L.P('brushed-anodized#ram').color('uDyeA', '#ff6a1a', 1).color('uDyeB', '#7a1810', 1).set('uSheen', 1.2 + 0.8 * m.env('morphbass2', t, 0.2)).set('uTight', 80);
  L.P('brushed-anodized#roof').color('uDyeA', '#c2402f', 1).color('uDyeB', '#5a1d22', 1).set('uSheen', 0.8);
  L.P('voxel-relief#house').color('uBlock', '#e8d6ad', 1).color('uBlock2', '#cf7a4a', 1).set('uVox', 9).set('uChurn', 0.05);
  L.P('thermal-cam#hot').set('uGain', 1.5 + 0.3 * kick).set('uBias', 0.3);
  L.P('klimt-gold#key').set('uShine', 1.4 + 0.6 * snare);
  L.P('dawn-ceramic#smoke').color('uGlaze', '#f6e2c0', 1).set('uAmbient', 1.4).set('uDayLen', 300).set('uHour', 0.3);
  L.P('dawn-ceramic#box').color('uGlaze', '#f3dbe4', 1).set('uDayLen', 300).set('uHour', turn ? 0.82 : 0.15);
  L.P('dawn-ceramic#chair').color('uGlaze', '#ffd9a6', 1).set('uAmbient', 1.3).set('uDayLen', 300).set('uHour', 0.3);
  L.P('blueprint#sheet').set('uContours', 0).set('uHatch', 0).set('uConstr', 0.3).set('uGridSize', 24);
  L.P('blueprint#draw').set('uConstr', 1.6 + 0.4 * snare).set('uGridSize', 30);
  L.P('blueprint#deed').color('uPaper', '#e9e2cf', 1).color('uLine', '#5a4b38', 1).set('uGridSize', 40);
  L.P('hollow-cast#rule').color('uInner', '#b9bcc4', 1).color('uBounce', '#8a96aa', 1).set('uInvert', 1);
  // the night shift's stencil: hi-vis orange anodise, stamped on the snare
  L.P('brushed-anodized#crew').color('uDyeA', '#ff7a1a', 1).color('uDyeB', '#ffd23a', 1).set('uFade', -0.2 + 0.9 * snare).set('uSheen', 1.2 + 0.8 * snare).set('uTight', 120);

  // --- the song's own set: what the lead's letters are made of
  const ba = L.P('brushed-anodized'), bp = L.P('blueprint'), th = L.P('thermal-cam'), hc = L.P('hollow-cast'), vx = L.P('voxel-relief'), crt = L.P('crt-phosphor'), kg = L.P('klimt-gold'), dc = L.P('dawn-ceramic');
  // the shift clock: the ceramic's sky goes night -> the day shift -> night -> the music box's dusk -> dawn
  const hour = { intro: 0.9, verse: 0.92, pre: 0.95, chorus: 0.88, drop: 0.97, verse2: 0.45, chorus2: 0.86, drop2: 0.96, stop: 0.93, hoard: 0.98, verse3: 0.9, drawn: 0.62, halt: 0.99, turn: 0.78, drop78: 0.95, final: 0.9, drop3: 0.97, outro: 0.1 }[sec];
  dc.set('uDayLen', 300).set('uHour', hour + (t % 300) / 300 * -0.0 - (t / 300)).set('uAmbient', turn ? 1.0 : 0.6);
  if (turn) {
    // the Turn: nothing pumps; steel turns to a fine polished mirror in pastel; the moulds slowly breathe in and out with the harp
    const harp = m.env('harp', t, 0.6);
    ba.set('uBrush', 0).set('uGrain', 250).set('uSheen', 1.6 + 0.3 * harp).set('uTight', 260).color('uDyeA', '#ffc9d6', 0.8).color('uDyeB', '#bfe0ff', 0.8).set('uFade', 0.5 + 0.4 * Math.sin(t * 0.5));
    hc.set('uInvert', 0.5 + 0.5 * Math.sin(t * 0.7)).set('uRings', 0.8).set('uRingCount', 20);
    th.set('uGain', 0.45).set('uBands', 0).set('uBodySpeed', 0.02);
    vx.set('uVox', 20).set('uChurn', 0);
    crt.set('uPixel', 3).set('uScan', 0.1).set('uBloom', 1.2);
    bp.set('uGridSize', 40).set('uContours', 2).set('uConstr', 0.2);
    kg.set('uPattern', 10).set('uShine', 0.6 + harp);
    ctx.post.sat = 0.7;
    ctx.post.trail = 0.45 * (1 - q);
  } else if (drop) {
    // drops: coarse, hot, slammed by the bass; the dye split jumps with the bass pitch; the moulds flip inside out on each hit
    ba.set('uBrush', 1.8).set('uGrain', 40).set('uSheen', 1.2 + 0.8 * bass).set('uTight', 30 + 150 * bass).set('uFade', -1 + 3 * bh);
    hc.set('uInvert', bass > 0.5 ? 0 : 1).set('uRings', 0.2 + 0.6 * bass);
    th.set('uGain', 1.1 + 0.5 * bass).set('uBias', 0.05 + 0.2 * kick).set('uBands', 30);
    vx.set('uVox', 3 + 3 * bass).set('uChurn', 1.2 * kick);
    crt.set('uPixel', 12 - 6 * bass).set('uLevels', 3).set('uBloom', 0.4 + 0.9 * bass);
    bp.set('uGridSize', 8).set('uContours', 14).set('uHatch', 1.5);
    kg.set('uPattern', 2).set('uShine', 1 + bass);
    ctx.post.aberration = Math.max(ctx.post.aberration, 0.25 * kick);
  } else if (chorus) {
    // choruses: glossy and pumping on the kick, the warm side of the dye
    ba.set('uBrush', 0.4).set('uGrain', 160).set('uSheen', 1.3 + 0.7 * kick).set('uTight', 150).set('uFade', 0.8 + 0.6 * Math.sin(b.bar(t) * Math.PI / 2));
    hc.set('uInvert', 0).set('uRings', 0.1);
    th.set('uGain', 0.95 + 0.3 * kick).set('uBands', 12);
    vx.set('uVox', 7 + 4 * kick).set('uChurn', 0.4);
    crt.set('uPixel', 6).set('uBloom', 0.8 + 0.5 * kick);
    bp.set('uGridSize', 20).set('uContours', 8 + 6 * kick);
    kg.set('uShine', 1.3 + 0.7 * kick);
  } else if (sec === 'pre') {
    // builds: everything tightening toward the drop
    const k = clamp((bt % 16) / 16);
    ba.set('uBrush', 1).set('uSheen', 0.6 + 1.2 * k).set('uTight', 20 + 200 * k).set('uFade', -1.2 + 2.6 * k);
    th.set('uGain', 0.6 + k).set('uBands', 40 * k);
    crt.set('uPixel', 14 - 10 * k).set('uScan', 1);
    vx.set('uVox', 2 + 14 * k);
    hc.set('uInvert', 1 - k);
  } else {
    // verses: matte and coarse; the day shift (verse 2) cold and flat; the stop-time strobing only on the hits
    const day = sec === 'verse2';
    ba.set('uBrush', 2).set('uGrain', 25).set('uSheen', day ? 0.25 : 0.45).set('uTight', 12).set('uFade', day ? 1.8 : -0.6);
    if (day) ba.color('uDyeA', '#9aa3ad', 0.7).color('uDyeB', '#4b5563', 0.6);
    hc.set('uInvert', 1).set('uRings', 0.5);
    th.set('uGain', day ? 0.4 : 0.6).set('uBias', -0.1).set('uBands', 4);
    vx.set('uVox', 4).set('uChurn', 0.05);
    crt.set('uPixel', 9).set('uScan', 0.9).set('uBloom', 0.3);
    bp.set('uGridSize', 10).set('uContours', 3).set('uHatch', 0.4);
    kg.set('uPattern', 5).set('uShine', sec === 'hoard' ? 1.6 : 0.8);
    if (sec === 'stop') { const h = b.env('kick', t, 0.1); ba.set('uSheen', 0.2 + 1.8 * h); crt.set('uBright', 0.6 + h); }
    if (sec === 'hoard') kg.color('uGold', '#8aa653', smooth(T(360.6), T(362.6), t));
    if (sec === 'drawn') bp.set('uConstr', 2).set('uGridSize', 30);
  }
  if (sec === 'outro') { ba.set('uSheen', 0.6).set('uBrush', 0.6).color('uDyeA', '#ffd7a8', 0.6); ctx.post.sat = 0.9; }
}

export default {
  shaders: {
    signature: 'brushed-anodized',
    set: ['brushed-anodized', 'blueprint', 'thermal-cam', 'hollow-cast', 'voxel-relief', 'crt-phosphor', 'klimt-gold', 'dawn-ceramic'],
    extra: ['brushed-anodized#steel', 'brushed-anodized#ram','brushed-anodized#roof', 'brushed-anodized#crew', 'voxel-relief#house', 'thermal-cam#hot', 'klimt-gold#key', 'klimt-gold#coin',
      'dawn-ceramic#smoke', 'dawn-ceramic#box', 'dawn-ceramic#chair', 'blueprint#sheet', 'blueprint#draw', 'blueprint#deed', 'hollow-cast#rule'],
  },
  moments: {
    turn: { from: { beat: 404 }, to: { beat: 520 } },
    small: ['At nine I locked my door', 'the key left its teeth'],
    almost: ['I made every single thing in it', 'and I only keep the key'],
    hero: ['belong'],
    dragon: ['dragons', 'dragon', 'hoarded'],
  },
  cast: { nightshift: { shader: 'brushed-anodized#crew' } },
  stretches: ['wakeup', 'stampLine', 'lineStops', 'factory78', 'everyLine', null, null],
  score: [
    { scene: 'line', from: { beat: 32.4 }, to: { beat: 96 } },
    { scene: 'pressDown', from: { beat: 96 }, to: { beat: 112 } },
    { scene: 'rainOut', from: { beat: 112 }, to: { beat: 140 } },
    { scene: 'inspector', from: { beat: 176.5 }, to: { beat: 240 } },
    { scene: 'runPast', from: { beat: 240 }, to: { beat: 256 } },
    { scene: 'furnace', from: { beat: 256 }, to: { beat: 288 } },
    { scene: 'answers', from: { beat: 288 }, to: { beat: 336 } },
    { scene: 'stoptime', from: { beat: 336 }, to: { beat: 352 } },
    { scene: 'hoard', from: { beat: 352 }, to: { beat: 368 } },
    { scene: 'melt', from: { beat: 368 }, to: { beat: 384 } },
    { scene: 'drawn', from: { beat: 384 }, to: { beat: 399.6 } },
    { scene: 'city', from: { beat: 520.5 }, to: { beat: 564 } },
    { scene: 'dawn', from: { beat: 636 }, to: { beat: 682 } },
  ],
  turn: 'musicBox',
  shade,
  scenes: { wakeup, line, pressDown, rainOut, stampLine, inspector, runPast, furnace, answers, stoptime, hoard, melt, drawn, lineStops, musicBox, factory78, city, everyLine, dawn },
  motif: ctx => { const h = houseMesh(ctx, 'voxel-relief#house', 'brushed-anodized#roof'); h.setOpen(1); h.group.scale.setScalar(1.3); return h.group; },
};

// 4. Phones Up: the raised phones are flares on the water, aimed at him as if he were the lighthouse. He is a boat taking water too.
// Stretches: 0 intro (a dark sea; one light, then ten) · 1 the lighthouse and a thousand flares aimed at it
//            · 2 the flares rise into one vast eye above the room, blinking on the snares · 3 the hall light left on
//            · 4 outro (the flares go out one per beat until one ember is left beside a small boat).
// Turn: hundreds of tiny lights on independent slow arcs, thinning to one; the lighthouse lowers into a boat among boats.
// Bed: phones behind the singing: a few under the verse, rising rows under the build, a whole swaying crowd under "phones up".
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => { let n = 0; while (n < times.length && times[n] <= t) n++; return n; };

const PHONE = '#a8c8ff', EMBER = '#ff9a3c', LID = '#ffe0b0', WARM = '#ffd9a0';
const LH = V(0, 0, -16);                 // where the lighthouse stands
const LANTERN_Y = 6.7;
const HS = 1.5;                          // the lighthouse's size on the open sea (huge against the tiny flares)

// put an instance with a quaternion (inst().put only takes Euler XYZ)
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
function putQ(mesh, i, p, q, sx, sy = sx, sz = sx) { _s.set(sx, sy, sz); mesh.setMatrixAt(i, _m.compose(p, q, _s)); }
const _c = new THREE.Color(), _c2 = new THREE.Color();
function tint(mesh, i, hex, k, hex2 = null, mix = 0) {
  _c.set(hex); if (hex2) _c.lerp(_c2.set(hex2), mix);
  mesh.setColorAt(i, _c.multiplyScalar(k));
}
const glow = (looks, hex, opacity) => looks.basic(hex, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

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

// ---------------------------------------------------------------- props
function lighthouse(looks, body, band, lampHex = '#fff3c8') {
  const g = new THREE.Group();
  const rock = looks.mesh(geo.ico(1.7, 1), body); rock.scale.set(1.2, 0.45, 1.1); rock.position.y = -0.2; g.add(rock);
  const tower = looks.mesh(geo.cyl(0.55, 0.95, 6, 28), body); tower.position.y = 3.2; g.add(tower);
  for (const y of [1.6, 3.4, 5.2]) { const b = looks.mesh(geo.cyl(0.84 - (y - 0.2) * 0.065, 0.88 - (y - 0.2) * 0.065, 0.55, 28), band); b.position.y = y; g.add(b); }
  const gallery = looks.mesh(geo.cyl(0.95, 0.95, 0.12, 28), band); gallery.position.y = 6.25; g.add(gallery);
  const lamp = new THREE.Mesh(geo.cyl(0.48, 0.48, 0.8, 20), looks.basic(lampHex)); lamp.position.y = LANTERN_Y; g.add(lamp);
  const roof = looks.mesh(geo.cone(0.72, 0.75, 20), band); roof.position.y = 7.45; g.add(roof);
  g.userData.lamp = lamp;
  return g;
}

// a small boat, about 2 long, deck at y 0.25, bow toward +x
let BOAT = null;
function boatHull() {
  if (BOAT) return BOAT;
  const s = new THREE.Shape();
  s.moveTo(-1, 0.3); s.lineTo(1.15, 0.36); s.quadraticCurveTo(0.8, -0.05, 0.45, -0.22); s.lineTo(-0.85, -0.22); s.lineTo(-1, 0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  g.translate(0, 0, -0.35); g.userData.keep = true;
  return (BOAT = g);
}
function boat(looks, id, lightHex = null) {
  const g = new THREE.Group();
  g.add(looks.mesh(boatHull(), id));
  const cab = looks.mesh(geo.rbox(0.5, 0.36, 0.48, 0.05), id); cab.position.set(-0.3, 0.52, 0); g.add(cab);
  const mast = looks.mesh(geo.box(0.05, 1.0, 0.05), id); mast.position.set(0.15, 0.8, 0); g.add(mast);
  if (lightHex) { const l = new THREE.Mesh(geo.sphere(0.07, 12), looks.basic(lightHex)); l.position.set(0.15, 1.33, 0); g.add(l); g.userData.light = l; }
  return g;
}

function sea(looks, id, r = 60) {
  const m = new THREE.Mesh(geo.cyl(r, r, 0.1, 96), looks.floor(id));
  m.position.y = -0.05;
  return m;
}

// the thousand flares on the water: the same positions in every scene that uses them
const NF = 1000;
function flarePositions() {
  const R = rng(404), out = [];
  while (out.length < NF) {
    const x = (R() - 0.5) * 44, z = -12 + R() * 26;
    if (Math.hypot(x - LH.x, z - LH.z) < 4.5) continue;
    out.push({ p: V(x, 0, z), r: R(), b: 0.55 + 0.45 * R(), a: Math.atan2(x - LH.x, z - LH.z) });
  }
  return out;
}

// phones (glowing upright cards), their reflections on the water, and optional rays to a target
function flareMeshes(looks, g, n, withRays) {
  const phones = inst(geo.rbox(0.2, 0.34, 0.04, 0.02), looks.basic('#ffffff'), n);
  const halo = inst(geo.sphere(0.34, 12), glow(looks, '#ffffff', 0.1), n);     // each flare's soft bloom
  const refl = inst(geo.plane(0.2, 2.4), glow(looks, '#ffffff', 0.3), n);
  let rays = null;
  if (withRays) {
    const rg = new THREE.BoxGeometry(0.02, 0.02, 1); rg.translate(0, 0, 0.5);
    rays = inst(rg, glow(looks, '#ffffff', 0.22), n); g.add(rays);
  }
  for (let i = 0; i < n; i++) { phones.setColorAt(i, _c.set(PHONE)); halo.setColorAt(i, _c.set(PHONE)); refl.setColorAt(i, _c.set(PHONE)); rays?.setColorAt(i, _c.set(PHONE)); }
  g.add(phones, halo, refl);
  return {
    phones, refl, rays, halo,
    done() {
      halo.instanceMatrix.array.set(phones.instanceMatrix.array); halo.instanceColor.array.set(phones.instanceColor.array);
      phones.done(); halo.done(); refl.done(); rays?.done();
    },
  };
}
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const ZUP = V(0, 0, 1);

// ---------------------------------------------------------------- 0. intro: the house lights go down; one small light, then ten
function darkSea(ctx, span) {
  // motion: swell ride (each light dips, pops up out of the water and rides the swell)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  g.add(sea(looks, looks.at(5)));
  const R = rng(41);
  const spots = [V(0.3, 0, -6)];
  while (spots.length < 11) {
    const x = (R() - 0.5) * 16, z = -12 + R() * 9;
    if (spots.every(s => Math.hypot(s.x - x, s.z - z) > 1.8)) spots.push(V(x, 0, z));
  }
  const F = flareMeshes(looks, g, spots.length, false);
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const hats = hits(beat, 'hat', span.t0, span.t1);
  // the first light on the downbeat of bar 3; the ten after it one per kick once the hats come in
  const first = kicks[8] ?? span.t0 + 4;
  const tenFrom = passed(kicks, (hats[0] ?? span.t0 + 8) - 0.05);
  const on = spots.map((_, i) => i === 0 ? first : (kicks[Math.min(kicks.length - 1, tenFrom + (i - 1) * 1)] ?? span.t0 + 8 + i * 0.5));
  const rings = ringMesh(looks, 6, 0.55); g.add(rings);
  const spray = inst(geo.ico(0.035, 0), looks.basic('#cfe0ff'), 4 * 8); g.add(spray);
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5)), kick = beat.env('kick', t, 0.2);
      spots.forEach((s, i) => {
        const a = t - on[i], p = clamp(a / 0.5);
        if (a < -0.15) { F.phones.hide(i); F.refl.hide(i); return; }
        // a dip under the surface just before (anticipation), then a pop up past its height, then the swell
        const dip = a < 0 ? Math.sin((a + 0.15) / 0.15 * Math.PI) * 0.12 : 0;
        const lift = a < 0 ? 0 : backOut(clamp(a / 0.35), 3), fl = 0.85 + 0.15 * Math.sin(t * 7 + i * 3);
        const swell = Math.sin(t * 1.6 + s.x * 0.45 + s.z * 0.3) * 0.12 * lift;
        _p.set(s.x, -0.3 + 0.75 * lift - dip + swell, s.z);
        _q.setFromEuler(new THREE.Euler(Math.cos(t * 1.6 + s.x * 0.45) * 0.12, Math.sin(i * 2.3) * 0.5, Math.sin(i * 1.7) * 0.15 + Math.sin(t * 1.3 + i) * 0.1));
        putQ(F.phones, i, _p, _q, out * (i === 0 ? 1.3 : 1));
        _p.set(s.x, 0.02, s.z + 1.3);
        putQ(F.refl, i, _p, FLAT, out * lift, out * lift * (0.6 + 0.4 * Math.sin(t * 2 + i)), 1);
        const glint = hats.length && hash(i * 5 + lastIndex(hats, t)) > 0.8 ? Math.exp(-since(hats, t) / 0.08) : 0;
        const k = ((0.35 + 0.65 * easeOut(p)) * fl * (i === 0 ? 1 + 0.4 * kick : 1) + glint * 1.2) * (a < 0 ? 0.3 : 1);
        tint(F.phones, i, PHONE, k); tint(F.refl, i, PHONE, k * 0.8);
      });
      F.done();
      const sAt = h => V(spots[h].x, 0.03, spots[h].z);
      shock(rings, on, t, { life: 1.1, origin: sAt, r0: 0.2, r1: 2.6, hex: PHONE, k: 0.9 });
      burst(spray, on, t, { life: 0.5, per: 8, origin: sAt, speed: 1.8, grav: 9, size: 1, up: 1.2, floor: 0 });
      const sf = t - first, push = sf > 0 ? Math.exp(-sf / 0.6) : 0;
      const u = info.u;
      ctx.cam.want(V(lerp(0.6, -0.4, u), lerp(1.4, 1.1, u) + Math.sin(t * 0.8) * 0.08, lerp(11, 8, u) - push * 0.8), V(0, 0.4, -8), 42 - push * 2, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      const lit = clamp((t - first) / 0.5);
      ctx.light.set(spots[0].x, 0.6 + lit * 0.6, spots[0].z + 1.5);
      ctx.bg = new THREE.Color('#05070d').multiplyScalar(1 - 0.5 * smooth(span.t0, span.t0 + 2, t));
      g.scale.setScalar(Math.max(0.001, out));
    },
  };
}

// ---------------------------------------------------------------- 1. the lighthouse, and a thousand flares aimed at it
function flares(ctx, span) {
  // motion: radar sweep (the beam sweeps the sea and each flare flashes as it passes; it reverses and speeds up every 4 bars)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  g.add(sea(looks, looks.at(5)));
  const house = lighthouse(looks, looks.signature, looks.at(2)); house.position.copy(LH); g.add(house);
  const beamG = new THREE.ConeGeometry(2.4, 34, 32, 1, true); beamG.rotateZ(Math.PI / 2); beamG.translate(17, 0, 0);
  const beam = new THREE.Group(); beam.position.set(LH.x, LANTERN_Y * HS, LH.z); g.add(beam);
  for (const a of [0, Math.PI]) { const b = new THREE.Mesh(beamG, glow(looks, '#fff1c4', 0.08)); b.rotation.y = a; beam.add(b); }
  const P = flarePositions();
  const F = flareMeshes(looks, g, NF, true);
  const lantern = V(LH.x, LANTERN_Y * HS, LH.z);
  const quats = P.map(f => new THREE.Quaternion().setFromUnitVectors(ZUP, lantern.clone().sub(V(f.p.x, 0.5, f.p.z)).normalize()));
  const dist = P.map(f => lantern.distanceTo(V(f.p.x, 0.5, f.p.z)));
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  // the crowd comes on a kick at a time over the first four bars, nearest the lighthouse last (it fills toward him)
  const on = P.map(f => kicks[Math.min(kicks.length - 1, Math.floor(Math.pow(f.r, 0.8) * 15))] ?? span.t0 + f.r * 8);
  const raysOn = kicks[16] ?? span.t0 + 8;
  const rev = beat.spb * 8, seg = beat.spb * 16;
  // the beam's angle: one turn per 2 bars, reversing and a quarter faster each 4 bars (a pure function of t)
  const angAt = t => {
    let a = 0, x = Math.max(0, t - span.t0), n = 0;
    while (x > 0) { const d = Math.min(seg, x); a += (n % 2 ? -1 : 1) * (1 + 0.25 * n) * d / rev * Math.PI * 2; x -= d; n++; }
    return a;
  };
  const bars = []; for (let b = Math.ceil(beat.bar(span.t0)); beat.barTime(b) < span.t1; b++) bars.push(beat.barTime(b));
  const lastBar = bars[bars.length - 1] ?? span.t1;
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const wave = ringMesh(looks, 2, 0.5); g.add(wave);
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5)), kick = beat.env('kick', t, 0.16), hat = beat.index('hat', t);
      const ang = angAt(t);
      beam.rotation.y = ang;
      const sb = since(bars, t), ss = since(snares, t), finale = t >= lastBar ? beat.env('hat', t, 0.1) : 0;
      const rays = smooth(raysOn - 0.1, raysOn + beat.spb * 2, t);
      for (let i = 0; i < NF; i++) {
        const f = P[i], pa = (t - on[i]) / 0.3, p = clamp(pa);
        if (p <= 0) { F.phones.hide(i); F.refl.hide(i); F.rays.hide(i); continue; }
        const pop = backOut(p, 3);
        // the sweeping beam lights each flare as it passes over it (the beam points along +x rotated by ang)
        const d = Math.cos(f.a - (ang + Math.PI / 2)), sweep = Math.pow(Math.abs(d), 40);
        const flick = (hash(i * 13 + hat) > 0.93) ? 0.55 : 1;
        const k = f.b * flick * (0.7 + 0.3 * kick) + sweep * 1.4 + finale * 1.5;
        _p.set(f.p.x, -0.3 + 0.8 * pop + sweep * 0.25, f.p.z);
        putQ(F.phones, i, _p, quats[i], out * (1 + sweep * 0.6) * Math.max(0.001, pop));
        tint(F.phones, i, PHONE, k, '#ffffff', sweep);
        _p.set(f.p.x, 0.02, f.p.z + 1.25);
        putQ(F.refl, i, _p, FLAT, out * easeOut(p), out * (0.5 + 0.5 * f.b), 1);
        tint(F.refl, i, PHONE, k * 0.55);
        if (rays > 0 && i % 3 === 0) {
          _p.set(f.p.x, 0.5, f.p.z);
          putQ(F.rays, i, _p, quats[i], out, out, dist[i] * rays);
          tint(F.rays, i, PHONE, (0.1 + 0.25 * kick + 0.6 * sweep) * f.b);
        } else F.rays.hide(i);
      }
      F.done();
      // the tower shudders on each downbeat and the lamp squashes on the kicks; a shockwave crosses the sea from its foot
      const hs = HS * backOut(clamp((t - span.t0 - 0.3) / 0.6)) * out, sh = spring(sb, 26, 8);
      house.scale.set(Math.max(0.001, hs * (1 - sh * 0.04)), Math.max(0.001, hs * (1 + sh * 0.06)), Math.max(0.001, hs * (1 - sh * 0.04)));
      house.rotation.z = sh * 0.02;
      house.userData.lamp.scale.set(1 + kick * 0.5, 1 - kick * 0.25, 1 + kick * 0.5);
      shock(wave, bars, t, { life: 1.3, origin: () => V(LH.x, 0.05, LH.z), r0: 2, r1: 32, hex: '#fff1c4', k: 0.7 * out });
      beam.scale.set(1, Math.max(0.001, out * (1 + kick * 0.25)), Math.max(0.001, out * (1 + kick * 0.25)));
      const u = info.u, punch = Math.exp(-sb / 0.12), shake = Math.exp(-ss / 0.07) * 0.08;
      ctx.cam.want(V(lerp(21, 15, u) - punch * 0.9 + Math.sin(t * 97) * shake, lerp(6.5, 4.5, u) + Math.cos(t * 83) * shake, lerp(17, 16, u) - punch * 0.9), V(lerp(-2, -0.5, u), 5, -9), 44 - punch * 2, 6);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(LH.x + 2 + Math.cos(ang) * 3, 0.6 + punch * 2, LH.z + 7);             // the tower is lit from underneath, by them
      ctx.bg = new THREE.Color('#04060c').lerp(new THREE.Color('#2a2a3a'), punch * 0.4 + Math.exp(-(t - span.t0) / 0.3) * 0.8);
      g.scale.setScalar(1);
    },
  };
}

// eye slots for the thousand flares: two lids, an iris with a slit pupil
function eyeSlots() {
  const W = 17, H = 6, RI = 4.9, R = rng(77), out = [];
  const lid = (x, s) => (s > 0 ? H : -0.72 * H) * (1 - (x / W) ** 2);
  for (let i = 0; i < 260; i++) { const x = -W + (i % 130) / 129 * 2 * W; out.push({ kind: 1, x: x + (R() - 0.5) * 0.25, y: lid(x, 1) + (i >= 130 ? 0.4 : 0) + (R() - 0.5) * 0.3, s: 1 }); }
  for (let i = 0; i < 200; i++) { const x = -W + (i % 100) / 99 * 2 * W; out.push({ kind: 1, x: x + (R() - 0.5) * 0.25, y: lid(x, -1) - (i >= 100 ? 0.4 : 0) + (R() - 0.5) * 0.3, s: -1 }); }
  while (out.length < NF) {
    const r = Math.sqrt(0.06 + 0.94 * R()) * RI, a = R() * Math.PI * 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (Math.abs(x) < 0.55 * Math.sqrt(Math.max(0, 1 - (y / RI) ** 2))) continue;   // the slit pupil stays dark
    out.push({ kind: 2, x, y, r: r / RI });
  }
  return { slots: out, lid, W, H };
}

// ---------------------------------------------------------------- 2. the dragon in the rafters: its eye is all of you
function eye(ctx, span) {
  // motion: lidded blink (the crowd's lights rise into one eye whose lids snap shut on the snares and spring open past wide)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  g.add(sea(looks, looks.at(5)));
  const house = lighthouse(looks, looks.signature, looks.at(2)); house.position.copy(LH); g.add(house);
  const P = flarePositions();
  const { slots, lid } = eyeSlots();
  // pair flares and slots left to right so each light rises more or less straight up
  const fi = P.map((_, i) => i).sort((a, b) => P[a].p.x - P[b].p.x);
  const si = slots.map((_, i) => i).sort((a, b) => slots[a].x - slots[b].x);
  const pair = new Array(NF); fi.forEach((f, k) => { pair[f] = si[k]; });
  const F = flareMeshes(looks, g, NF, false);
  const E = V(0, 16.5, -21);
  const rise0 = span.t0 + 0.3, riseLen = beat.spb * 8;
  const snares = hits(beat, 'snare', span.t0, span.t1);
  const Q = new THREE.Quaternion();
  const sparks = inst(geo.ico(0.06, 0), looks.basic(EMBER), 3 * 14); g.add(sparks);
  const lastBar = beat.barTime(Math.floor(beat.bar(span.t1 - 0.01)));
  const formed = rise0 + riseLen;
  const snaresF = snares.filter(x => x > formed);
  return {
    group: g,
    update(t, info) {
      const out = 1 - easeOut(clamp(info.out * 2.5)), kick = beat.env('kick', t, 0.14), sk = since(beat.ev.kick || [], t);
      // blink on the snares: a quick close, a slower open that overshoots wide and settles
      const ls = beat.last('snare', t), ss = ls && ls.t >= span.t0 ? t - ls.t : 9;
      const blink = ss < 0.06 ? ss / 0.06 : Math.exp(-(ss - 0.06) / 0.11);
      const wide = t > lastBar ? smooth(lastBar, lastBar + 0.3, t) * 0.18 : 0;          // the last bar: the eye opens wide
      const open = 1 - 0.92 * blink + spring(ss - 0.12, 18, 6) * 0.1 + wide;
      const gx = Math.sin((t - span.t0) * 0.45) * 1.6, gy = Math.sin((t - span.t0) * 0.31) * 0.5;   // the gaze moves over the room
      for (let i = 0; i < NF; i++) {
        const f = P[i], s = slots[pair[i]];
        const st = rise0 + (f.r * 0.55 + (f.p.z + 12) / 26 * 0.45) * riseLen * 0.6;
        const k = easeInOut(clamp((t - st) / (riseLen * 0.45)));
        let ex, ey, vis = 1;
        if (s.kind === 1) { ex = s.x; ey = lid(s.x, s.s) * open + (s.y - lid(s.x, s.s)); }
        else {
          ex = s.x + gx; ey = s.y + gy;
          const top = lid(ex, 1) * open, bot = lid(ex, -1) * open;
          if (ey > top - 0.15 || ey < bot + 0.15) vis = 0;
        }
        const tx = E.x + ex, ty = E.y + ey, tz = E.z + (s.kind === 2 ? 0.4 : 0);
        const arc = Math.sin(k * Math.PI) * 2.5;
        _p.set(lerp(f.p.x, tx, k), lerp(0.5, ty, easeIn(k) * 0.4 + k * 0.6) + arc * 0, lerp(f.p.z, tz, k) + arc);
        const sc = out * lerp(1, s.kind === 2 ? 1.25 + 0.45 * kick * (1 - s.r) + spring(sk, 20, 7) * 0.3 * (1 - s.r) : 1.15, k) * (k > 0.98 ? vis : 1);
        if (sc < 0.01) { F.phones.hide(i); F.refl.hide(i); continue; }
        Q.setFromEuler(new THREE.Euler(0, 0, k * (hash(i) - 0.5) * 3));
        putQ(F.phones, i, _p, Q, sc);
        const hue = s.kind === 2 ? EMBER : LID;
        tint(F.phones, i, PHONE, f.b * (1 - k) + k * (s.kind === 2 ? 0.75 + 0.6 * (1 - s.r) : 1.1), hue, k);
        if (k < 1) { _p.set(f.p.x, 0.02, f.p.z + 1.25); putQ(F.refl, i, _p, FLAT, out * (1 - k), out * (1 - k), 1); tint(F.refl, i, PHONE, 0.5 * (1 - k)); }
        else F.refl.hide(i);
      }
      F.done();
      // embers shed from the lower lid as it snaps shut
      burst(sparks, snaresF, t, { life: 0.9, per: 14, origin: h => V(E.x + (hash(h) - 0.5) * 18, E.y - 3.6, E.z + 0.5), speed: 2.5, grav: 7, size: out * 1.3, plane: 'xy', seed: 3 });
      house.scale.setScalar(Math.max(0.001, HS * out * backOut(clamp((t - span.t0 - 0.3) / 0.6))));
      const u = info.u, up = smooth(rise0, rise0 + riseLen, t), shake = Math.exp(-ss / 0.07) * 0.1 * up;
      ctx.cam.want(V(lerp(8, 0, up) + Math.sin(t * 91) * shake, lerp(4, 1.0, up) + Math.cos(t * 77) * shake, lerp(16, 15, up)), V(0, lerp(3, 10, up), -10), lerp(46, 62, up) - 4 * smooth(formed, span.t1, t), 5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(E.x + gx, E.y - blink * 6, E.z + 6);
      ctx.bg = new THREE.Color('#05040a').lerp(new THREE.Color('#120806'), up * (0.4 + 0.6 * open));
      void u;
    },
  };
}

// ---------------------------------------------------------------- 3. the hall light, left on till I was nine
function hallLight(ctx, span) {
  // motion: hinge swing (the door jolts, then swings open on its hinge with a soft overshoot; dust drifts in the light)
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.z = -4;
  const floor = new THREE.Mesh(geo.box(30, 0.1, 30), looks.basic('#07070a')); floor.position.y = -0.05; g.add(floor);
  const wall = new THREE.Mesh(geo.box(30, 12, 0.2), looks.basic('#0a0a0e')); wall.position.set(0, 6, -0.12); g.add(wall);
  const W = 1.3, H = 2.6;
  const light = new THREE.Mesh(geo.box(W, H, 0.04), looks.basic(WARM)); g.add(light);
  const frame = new THREE.Group(); g.add(frame);
  for (const [x, y, w, h] of [[-W / 2 - 0.07, H / 2, 0.14, H + 0.1], [W / 2 + 0.07, H / 2, 0.14, H + 0.1], [0, H + 0.07, W + 0.28, 0.14]]) {
    const m = new THREE.Mesh(geo.box(w, h, 0.16), looks.basic('#16121a')); m.position.set(x, y, 0.06); frame.add(m);
  }
  // the light spilling across the floor toward the bed
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W * 1.4, 7); s.lineTo(-W * 0.3, 7); s.lineTo(-W / 2, 0);
  const spillG = new THREE.ShapeGeometry(s); spillG.rotateX(-Math.PI / 2); spillG.scale(1, 1, -1);
  const spill = new THREE.Mesh(spillG, looks.basic(WARM, { transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); spill.position.y = 0.01; g.add(spill);
  const onAt = span.t0 + 0.9;
  // the door itself: a dark panel hinged on the left edge, swinging into the hall
  const hinge = new THREE.Group(); hinge.position.set(-W / 2, 0, 0.02); g.add(hinge);
  const panel = new THREE.Mesh(geo.box(W, H, 0.06), looks.basic('#121016')); panel.position.set(W / 2, H / 2, 0); hinge.add(panel);
  const motes = inst(geo.sphere(0.018, 6), looks.basic('#ffe6b8'), 60); g.add(motes);
  const MR = rng(13), M = Array.from({ length: 60 }, () => ({ x: MR() * 1.6 - 0.5, y: MR() * 2.4, z: MR() * 5, w: 0.2 + MR() * 0.4, ph: MR() * 6 }));
  return {
    group: g,
    update(t, info) {
      // the door opens a little at a time, and the light comes through
      // a small jolt first (it catches), then the swing, overshooting and settling
      const a = t - onAt;
      const jolt = a > -0.5 && a < 0 ? Math.sin((a + 0.5) / 0.5 * Math.PI) * 0.12 : 0;
      const o = a < 0 ? jolt : backOut(clamp(a / 1.3), 1.4) + spring(a - 1.3, 9, 3) * 0.03;
      hinge.rotation.y = -o * 1.45;
      const flick = a < 0.25 && a > 0 ? (hash(Math.floor(t * 30)) > 0.5 ? 1 : 0.3) : 1;
      const w = Math.max(0.001, clamp(o) * flick);
      for (let i = 0; i < M.length; i++) {
        const m = M[i], y = (m.y + t * 0.08 * m.w) % 2.4;
        motes.put(i, m.x + Math.sin(t * m.w + m.ph) * 0.2, y + 0.1, 0.3 + m.z, 0, 0, 0, w > 0.3 ? 1 : 0.001);
      }
      motes.done();
      light.scale.set(w, 1, 1); light.position.set(-W / 2 + W * w / 2, H / 2, 0);
      spill.scale.set(Math.max(0.001, w), 1, 1); spill.position.x = -W / 2 * (1 - w);
      // as the small line comes, the door draws back into the dark (it stays on)
      const back = easeInOut(info.out);
      g.position.set(0, 0, -4 - back * 7);
      ctx.cam.want(V(0.6, 0.7, 6.5), V(0, 1.0, -4), 40, 1.5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-0.2, 1.4, -3.4 - back * 7);
      ctx.bg = new THREE.Color('#040406');
    },
  };
}

// ---------------------------------------------------------------- Turn: a sea of lights coming on, thinning to one; the lighthouse becomes a boat
function boatAmongBoats(ctx, span) {
  // motion: independent arcs (hundreds of lights, each its own slow orbit, none in step: micropolyphony)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -4.6, -18);
  const water = new THREE.Mesh(geo.cyl(30, 30, 0.1, 64), looks.basic('#080b14')); water.position.z = -8; g.add(water);
  const N = 420, R = rng(19);
  const L = Array.from({ length: N }, (_, i) => ({
    c: V((R() - 0.5) * 34, 1.5 + R() * 9, -6 + R() * 6), r: 0.6 + R() * 3.2, w: (0.05 + R() * 0.22) * (R() < 0.5 ? -1 : 1),
    ph: R() * Math.PI * 2, tilt: (R() - 0.5) * 1.2, on: span.t0 + Math.pow(R(), 0.7) * beat.spb * 6, hue: R(),
    off: i === 0 ? Infinity : lerp(span.t0 + beat.spb * 8, span.t1 - beat.spb * 2, Math.pow(R(), 0.55)),
  }));
  const dots = inst(geo.ico(0.11, 1), looks.basic('#ffffff'), N); g.add(dots);
  for (let i = 0; i < N; i++) dots.setColorAt(i, _c.set(PHONE));
  const house = lighthouse(looks, looks.signature, looks.at(2)); house.position.set(7, 0, -4); house.scale.setScalar(0.8); g.add(house);
  const boats = [];
  for (let i = 0; i < 6; i++) {
    const b = boat(looks, i === 0 ? looks.signature : looks.at(i % 2 ? 5 : 2), i === 0 ? '#fff3c8' : PHONE);
    b.position.set(i === 0 ? 7 : -13 + i * 4.6 + (i > 2 ? 2 : 0), 0, i === 0 ? -4 : -6 + (i % 3) * 2.2); g.add(b); boats.push(b);
  }
  const lineAt = txt => (song.lines.find(l => l.text.startsWith(txt)) || {}).t;
  const lowerAt = lineAt("I'm not the lighthouse") ?? span.t0, boatAt = lineAt("I'm a boat like you") ?? span.t0 + 4;
  const hall = song.stretches[3] || { t0: Infinity, t1: Infinity };
  const lowEnd = boatAt + 0.4;
  const splashT = [lowerAt + (lowEnd - lowerAt) * 0.6, boatAt - 0.4, ...[1, 2, 3, 4, 5].map(i => boatAt + 0.3 + i * 0.35)];
  const splashAt = h => h === 0 ? V(7, 0.05, -4) : h === 1 ? V(7, 0.05, -4) : (() => { const b = boats[h - 1]; return V(b.position.x, 0.05, b.position.z); })();
  const rings = ringMesh(looks, 5, 0.5); g.add(rings);
  const spray = inst(geo.ico(0.06, 0), looks.basic('#cfe0ff'), 3 * 16); g.add(spray);
  const glintG = new THREE.Group(); g.add(glintG);
  for (const r of [0, Math.PI / 2]) { const m = new THREE.Mesh(geo.box(1.6, 0.03, 0.03), glow(looks, '#ffffff', 0.6)); m.rotation.z = r + Math.PI / 4; glintG.add(m); }
  return {
    group: g,
    update(t, info) {
      const u = info.u, q = ctx.quiet, out = 1 - easeOut(clamp(info.out * 2.5)), appear = easeOut(info.in);
      const hide = smooth(hall.t0 - 0.2, hall.t0 + 0.5, t) * (1 - smooth(hall.t1 + 0.4, hall.t1 + 1.6, t));
      const crowd = out * appear * (1 - 0.85 * hide) * (1 - 0.6 * q);
      for (let i = 0; i < N; i++) {
        const l = L[i];
        // each light winks on with a pop, and as it goes out it flares once before it is gone
        const ao = t - l.off, a = backOut(clamp((t - l.on) / 0.6), 2.5) * (ao < 0 ? 1 : ao < 0.15 ? 1 + ao / 0.15 : Math.max(0, 2 * (1 - (ao - 0.15) / 0.5)));
        if (a <= 0) { dots.hide(i); continue; }
        const th = l.ph + l.w * (t - span.t0);
        let x = l.c.x + Math.cos(th) * l.r, y = l.c.y + Math.sin(th) * l.r * 0.55, z = l.c.z + Math.sin(th + l.tilt) * l.r * 0.4;
        let s = a * (i === 0 ? 1 : crowd), k = 0.5 + 0.5 * l.hue;
        if (i === 0) {   // the last one: drifts in to centre and becomes a pure, still light
          const c = smooth(span.t1 - beat.spb * 10, span.t1 - beat.spb * 2, t);
          x = lerp(x, 0, c); y = lerp(y, 6, c); z = lerp(z, -2, c);
          s *= (1 + 1.6 * c) * out; k = 1 + c;
        }
        dots.put(i, x, y, z, 0, 0, 0, Math.max(0.001, s));
        tint(dots, i, PHONE, k, '#ffffff', i === 0 ? 1 : 0);
      }
      dots.done();
      // the lighthouse lowers to sea level; a boat comes up where it stood, one among boats
      const low = easeInOut(clamp((t - lowerAt) / (boatAt - lowerAt + 0.4)));
      house.position.y = -8.4 * low; house.visible = low < 0.999;
      house.scale.set(0.8, 0.8 * Math.max(0.001, 1 - 0.5 * low), 0.8);
      boats.forEach((b, i) => {
        const up = i === 0 ? easeOut(clamp((t - boatAt + 0.4) / 1.2)) : easeOut(clamp((t - boatAt - 0.3 - i * 0.35) / 1.0));
        b.visible = up > 0;
        const ua = t - (i === 0 ? boatAt - 0.4 : boatAt + 0.3 + i * 0.35);
        b.position.y = -1 + up + Math.sin(t * 1.3 + i * 1.7) * 0.12 + spring(ua - 0.8, 10, 3) * 0.25;
        b.rotation.set(Math.sin(t * 1.1 + i) * 0.06, i === 0 ? -0.5 : 0.4 + i, Math.sin(t * 0.9 + i * 2) * 0.08 + (i === 0 ? 0.05 : 0));
        b.scale.setScalar(Math.max(0.001, 1.4 * up * out * (1 - 0.9 * hide) * (1 - 0.5 * q)));
      });
      water.scale.setScalar(Math.max(0.001, appear * out));
      shock(rings, splashT, t, { life: 1.2, origin: splashAt, r0: 0.4, r1: 3.5, hex: PHONE, k: out * (1 - hide) });
      burst(spray, splashT, t, { life: 0.7, per: 16, origin: splashAt, speed: 3, grav: 9, size: out, up: 1.2, floor: 0 });
      // the last light gets a glint, turning slowly, as everything else is gone
      const c1 = smooth(span.t1 - beat.spb * 6, span.t1 - beat.spb, t);
      glintG.position.set(0, 6, -2);
      glintG.rotation.z = t * 0.4;
      glintG.scale.setScalar(Math.max(0.001, c1 * out * (1 + 0.15 * Math.sin(t * 3))));
      // micropolyphony on the words: every letter a hair out of step, settling to one as the cluster thins
      ctx.lyricStyle.jitter = 0.07 * (1 - smooth(0.3, 0.95, u)) * (1 - q);
      ctx.bg = new THREE.Color('#04050a');
      void beat;
    },
  };
}

// ---------------------------------------------------------------- 4. outro: they go out one per beat until one ember is left by a small boat
function ember(ctx, span) {
  // motion: burn-down (one light goes out per beat, farthest first, like battery bars)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const water = new THREE.Mesh(geo.cyl(60, 60, 0.1, 96), looks.basic('#070a13')); water.position.y = -0.05; g.add(water);
  const B = V(0, 0, -2);
  const me = boat(looks, looks.signature, null); me.position.copy(B); me.rotation.y = -0.35; me.scale.setScalar(1.3); g.add(me);
  const first = beat.time(Math.ceil(beat.beat(span.t0 + beat.spb * 4)));
  const lastDrum = Math.max(...['kick', 'snare', 'hat'].map(k => (beat.ev[k] || []).filter(x => x < span.t1).slice(-1)[0] || 0));
  const N = Math.max(8, Math.floor((lastDrum - first) / beat.spb)) + 1;   // one per beat goes out; the last one stays
  const R = rng(9), P = [];
  P.push({ p: V(B.x + 1.5, 0, B.z + 1.5), d: 0 });                       // the ember, beside the boat
  while (P.length < N) {
    const a = R() * Math.PI * 2, r = 3 + Math.pow(R(), 0.7) * 17;
    const p = V(B.x + Math.cos(a) * r * 1.3, 0, B.z + Math.sin(a) * r * 0.8 - 2);
    if (p.z > 7) continue;
    P.push({ p, d: r + R() });
  }
  P.sort((a, b) => b.d - a.d);                                          // farthest first, the ember last
  const off = P.map((_, i) => i === N - 1 ? Infinity : first + i * beat.spb);
  const F = flareMeshes(looks, g, N, false);
  const rings = inst(geo.ring(0.3, 0.38, 32), glow(looks, '#ffffff', 0.5), N); g.add(rings);
  const Q = new THREE.Quaternion();
  const offs = off.slice(0, N - 1);
  const smoke = inst(geo.sphere(0.12, 8), looks.basic('#3a4050', { transparent: true, opacity: 0.35, depthWrite: false }), 4 * 5); g.add(smoke);
  const lastOut = off[N - 2];
  const emberBeats = []; for (let x = lastOut + beat.spb; x < span.t1; x += beat.spb) emberBeats.push(x);
  const sparks = inst(geo.ico(0.03, 0), looks.basic(EMBER), 3 * 5); g.add(sparks);
  return {
    group: g,
    update(t, info) {
      const kick = beat.env('kick', t, 0.18), appear = easeOut(clamp((t - span.t0 - 0.3) / 0.8));
      const gone = passed(off, t), left = N - gone, cam = easeInOut(clamp(gone / (N - 1)));
      const emberK = smooth(off[N - 2] - beat.spb * 6, off[N - 2] + beat.spb * 2, t);
      for (let i = 0; i < N; i++) {
        const f = P[i], e = i === N - 1;
        const d = (t - off[i]) / 0.45;
        if (d >= 1) { F.phones.hide(i); F.refl.hide(i); } else {
          const big = i % 8 === 7, sink = easeIn(clamp(d)), fl = d > -0.25 && d < 0 ? (big ? 2.6 : 1.6) : 1;   // a last flare-up on its beat (bigger every 8th), then under
          _p.set(f.p.x, (e ? 0.25 : 0.5) - sink * 0.7 + (e ? Math.sin(t * 1.6) * 0.05 : 0), f.p.z);
          Q.setFromEuler(new THREE.Euler(0, Math.sin(i) * 0.6, Math.sin(i * 1.9) * 0.18 + (e ? 0.3 * emberK : 0)));
          const burn = e ? 1 - 0.35 * smooth(off[N - 2], span.t1, t) : 1;
          putQ(F.phones, i, _p, Q, Math.max(0.001, appear * (1 - sink) * burn * (e ? 1 + 0.3 * kick * emberK : 1)), Math.max(0.001, appear * (1 - sink) * burn * (e ? lerp(1, 0.5, emberK) : 1)));
          const k = (e ? 0.9 + 0.5 * emberK * (0.6 + 0.4 * Math.sin(t * 2.3)) : 0.85) * fl * (1 - sink);
          tint(F.phones, i, PHONE, k, EMBER, e ? emberK : 0);
          _p.set(f.p.x, 0.02, f.p.z + 1.2);
          putQ(F.refl, i, _p, FLAT, appear * (1 - sink), appear * (1 - sink) * (0.2 + 0.5 * cam) * (e ? 0.6 : 1), 1);
          tint(F.refl, i, PHONE, k * 0.6, EMBER, e ? emberK : 0);
        }
        const rp = (t - off[i]) / 1.4;
        if (rp > 0 && rp < 1) { _p.set(f.p.x, 0.03, f.p.z); putQ(rings, i, _p, FLAT, 0.4 + rp * 3); tint(rings, i, PHONE, 0.5 * (1 - rp)); }
        else rings.hide(i);
      }
      F.done(); rings.done();
      // a wisp of smoke from each one as it goes, and sparks rising from the ember on every beat once it is alone
      burst(smoke, offs, t, { life: 1.6, per: 5, origin: h => V(P[h].p.x, 0.4, P[h].p.z), speed: 0.4, grav: -0.9, size: 1.4, up: 1.4 });
      const E0 = P[N - 1].p;
      burst(sparks, emberBeats, t, { life: 1.2, per: 5, origin: () => V(E0.x, 0.45, E0.z), speed: 0.5, grav: -1.2, size: 1, up: 1.5, seed: 5 });
      const so = since(offs, t);
      me.position.y = B.y + Math.sin(t * 1.3) * 0.06 - 0.05 - spring(so, 14, 5) * 0.03;
      me.rotation.set(Math.sin(t * 1.1) * 0.05, -0.35, Math.sin(t * 0.8) * 0.06 + spring(so, 12, 5) * 0.03);
      // the camera comes down from over the crowd to the boat, at sea level, as they go out
      const c = easeInOut(clamp(gone / (N - 1)));
      ctx.cam.want(V(lerp(3, 0.6, c), lerp(13, 1.2, c), lerp(17, 5.4, c)), V(lerp(0, 0.6, c), lerp(0, 0.5, c), lerp(-6, -1.2, c)), lerp(48, 40, c), 0.9);
      if (info.k < 0.05) ctx.cam.cut();
      const E = P[N - 1].p;
      ctx.light.set(lerp(0, E.x, c), lerp(6, 0.8, c), lerp(2, E.z + 0.4, c));
      ctx.bg = new THREE.Color('#05060b').multiplyScalar(1 - 0.6 * c);
      void left;
    },
  };
}

// ---------------------------------------------------------------- bed: the crowd's phones behind the singing
function crowdBed(ctx) {
  // motion: crowd sway (the raised phones lean side to side together like one slow pendulum; they jump on the chorus kicks)
  const { looks, beat } = ctx;
  const g = new THREE.Group(); g.position.set(0, -4.4, -15);
  const N = 340, R = rng(44);
  const C = Array.from({ length: N }, () => { const z = -R() * 14; return { x: (R() - 0.5) * 50, z, r: R(), row: Math.floor(-z / 3.5), ph: R() * 6.28 }; });
  const ph = inst(geo.rbox(0.26, 0.44, 0.05, 0.03), looks.basic('#ffffff'), N); g.add(ph);
  const halo = inst(geo.sphere(0.4, 10), glow(looks, '#ffffff', 0.08), N); g.add(halo);
  for (let i = 0; i < N; i++) { ph.setColorAt(i, _c.set(PHONE)); halo.setColorAt(i, _c.set(PHONE)); }
  const modes = lyricModes(ctx);
  const kicks = beat.ev.kick || [], snares = beat.ev.snare || [];
  return {
    group: g,
    update(t) {
      const w = modes(t), mode = ctx.lyricState?.mode;
      const live = (1 - stepAside(ctx, t)) * (1 - 0.9 * ctx.quiet) * (mode === 'turn' ? 0 : 1);
      g.visible = live > 0.01;
      if (!g.visible) return;
      // keep out of the text band: under the verse and the build the phones are held up above the words (above y 0 on screen);
      // on the chorus they come down behind the block but stay deep (z < -15), where they read as a distant crowd
      // (the build's words fill most of the frame, so under the build they go higher still, into the top of the picture, in shallower rows)
      g.position.y = lerp(-4.4, 0.9, clamp(w.verse + w.pre)) + 6.5 * w.pre;
      g.scale.set(1, 1, lerp(1, 0.35, w.pre));
      const sk = since(kicks, t), ss = since(snares, t);
      const jump = Math.exp(-sk / 0.13) * Math.min(1, sk / 0.03);
      // one shared pendulum: a full swing every 4 beats, wider as the song lifts
      const swing = Math.sin(beat.beat(t) * Math.PI / 2);
      const amp = 0.12 * w.verse + (0.1 + 0.15 * w.preU) * w.pre + 0.42 * w.hook;
      const th = Math.max(w.verse * 0.1, w.pre * (0.12 + 0.55 * w.preU), w.hook * 1.01);
      for (let i = 0; i < N; i++) {
        const c = C[i];
        if (c.r >= th) { ph.hide(i); continue; }
        // the build lifts the rows one after another, back row first; the chorus holds them all up high
        const rise = w.pre * smooth(0.2 * (3 - c.row), 0.2 * (3 - c.row) + 0.35, w.preU) * 1.2;
        const y = 0.6 + w.verse * Math.sin(t * 0.8 + c.ph) * 0.15 + rise + w.hook * (1.6 + jump * (0.5 + 0.4 * c.r));
        const a = swing * amp * (1 - 0.15 * c.r) + Math.sin(t * 0.6 + c.ph) * 0.04;
        const arm = 1.4;
        const sq = 1 + 0.4 * jump * w.hook;
        ph.put(i, c.x + Math.sin(a) * arm, y + Math.cos(a) * arm - arm, c.z, 0, 0, -a, live / Math.sqrt(sq), live * sq, live);
        const k = (0.35 * w.verse + (0.4 + 0.4 * w.preU) * w.pre + (0.7 + 0.8 * Math.exp(-ss / 0.09) * (c.r < 0.5 ? 1 : 0.3)) * w.hook) * (0.6 + 0.4 * hash(i));
        tint(ph, i, PHONE, k);
      }
      halo.instanceMatrix.array.set(ph.instanceMatrix.array); halo.instanceColor.array.set(ph.instanceColor.array);
      ph.done(); halo.done();
    },
  };
}

export default {
  stretches: ['darkSea', 'flares', 'eye', 'hallLight', 'ember'],
  turn: 'boatAmongBoats',
  bed: 'crowdBed',
  scenes: { darkSea, flares, eye, hallLight, boatAmongBoats, ember, crowdBed },
  motif: ctx => { const h = lighthouse(ctx.looks, ctx.looks.signature, ctx.looks.at(2)); const g = new THREE.Group(); h.scale.setScalar(0.19); h.position.y = -0.7; g.add(h); return g; },
};

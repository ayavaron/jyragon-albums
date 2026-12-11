// 7. Front Row: the fan who bought the whole front row to sit in one chair. Sincere and unsettling, never comic.
// Stretches: 0 intro (empty rows, one seat already taken, the doors opening) · 1 ten thousand faces and the one lit point
//            · 2 the green room: the gifts, the cake with her name, the fan in the mirror stepping nearer each bar · 3 one column alone on the stage, the rows receding
//            · 4 outro: the flight on the dragon's back, and the fan's private jet holding formation off the wing.  Turn: three braided voices in the rain.
// Bed (lyricbed): a scene per passage of the singing: the rows, the mansion two streets over, the jet beating the bus, the
//      dancing crowd in every chorus, the backstage corridor, the cake with her name, the dragon's shadow coiled round the gifts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// how far a scene has left during the hand-off: fast, so the returning lyrics get the centre at once
const gone = o => easeOut(clamp(o * 2.5));
const hits = (beat, kind, t0, t1) => (beat.ev[kind] || []).filter(x => x >= t0 - 0.02 && x < t1);
const passed = (times, t) => lastIndex(times, t) + 1;
const envOf = (times, t, decay) => { const i = lastIndex(times, t); return i < 0 ? 0 : Math.exp(-(t - times[i]) / decay); };
const spaced = (times, gap = 0.2) => times.filter((x, i) => i === 0 || x - times[i - 1] > gap);

// ---------- juice: springs, wind-ups, bursts, shockwaves, shake (all pure in t) ----------
const spring = (d, w = 20, k = 7) => (d >= 0 && d < 6) ? Math.exp(-k * d) * Math.sin(w * d) : 0;
const since = (times, t) => { const i = lastIndex(times, t); return i < 0 ? 99 : t - times[i]; };
const windUp = (times, t, lead) => { const i = lastIndex(times, t) + 1; if (i >= times.length) return 0; const d = times[i] - t; return d < lead ? easeIn(1 - d / lead) : 0; };
const barTimes = (beat, t0, t1) => { const o = []; for (let b = Math.ceil(beat.bar(t0) - 1e-3); beat.barTime(b) < t1; b++) o.push(beat.barTime(b)); return o; };
const shakeV = (t, a) => V((hash(Math.floor(t * 50)) - 0.5) * a, (hash(Math.floor(t * 50) + 3.3) - 0.5) * a, 0);
function burst(geometry, material, per = 8, keep = 3) {
  const m = inst(geometry, material, per * keep), O = V();
  m.burst = (t, times, origin, o = {}) => {
    const life = o.life ?? 0.5, speed = o.speed ?? 3, grav = o.grav ?? 5, size = o.size ?? 1, up = o.up ?? 0.7, flat = o.flat ?? false;
    const i0 = lastIndex(times, t);
    for (let b = 0; b < keep; b++) {
      const j = i0 - b, age = j >= 0 ? t - times[j] : 99;
      for (let p = 0; p < per; p++) {
        const n = b * per + p;
        if (age >= life) { m.hide(n); continue; }
        origin(j, O);
        const a = hash(j * 13.1 + p * 3.7) * Math.PI * 2, e = flat ? 0.12 : up * (0.3 + hash(j * 7.3 + p * 1.9)), v = speed * (0.5 + hash(j * 2.9 + p * 5.1));
        const f = age / life;
        m.put(n, O.x + Math.cos(a) * v * age, O.y + e * v * age - grav * age * age, O.z + Math.sin(a) * v * age, a, age * 8, p, Math.max(0.001, size * (1 - f * f)));
      }
    }
    m.done();
  };
  return m;
}
function shock(material, keep = 3) {
  const m = inst(geo.ring(0.84, 1, 64), material, keep), O = V();
  m.shock = (t, times, origin, o = {}) => {
    const life = o.life ?? 0.6, r = o.r ?? 3;
    const i0 = lastIndex(times, t);
    for (let b = 0; b < keep; b++) {
      const j = i0 - b, age = j >= 0 ? t - times[j] : 99;
      if (age >= life) { m.hide(b); continue; }
      origin(j, O);
      const s = Math.max(0.001, (0.15 + 0.85 * easeOut(age / life)) * r);
      m.put(b, O.x, O.y, O.z, o.rx ?? -Math.PI / 2, 0, 0, s, s, s);
    }
    m.done();
  };
  return m;
}
const glowMat = (looks, hex, op = 0.5) => looks.basic(hex, { transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });

// a theatre seat as one geometry (cushion, back, two arms), facing +z, about 1 tall
function seatGeo() {
  const parts = [
    new THREE.BoxGeometry(0.5, 0.12, 0.46).translate(0, 0.42, 0.02),
    new THREE.BoxGeometry(0.5, 0.62, 0.08).translate(0, 0.78, -0.22),
    new THREE.BoxGeometry(0.06, 0.06, 0.46).translate(-0.29, 0.6, 0),
    new THREE.BoxGeometry(0.06, 0.06, 0.46).translate(0.29, 0.6, 0),
    new THREE.BoxGeometry(0.06, 0.6, 0.06).translate(-0.29, 0.3, 0.18),
    new THREE.BoxGeometry(0.06, 0.6, 0.06).translate(0.29, 0.3, 0.18),
  ];
  const g = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return g;
}
// the auditorium: rows from the stage (z = 0) back into +z, raked, with a centre aisle. seat k -> {r, c, x, y, z}
function hall(rows, perSide, z0 = 2) {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < perSide * 2; c++) {
    const side = c < perSide ? -1 : 1, j = c < perSide ? perSide - 1 - c : c - perSide;
    out.push({ r, c, side, j, x: side * (0.7 + j * 0.62), y: r * 0.3, z: z0 + r * 1.05 });
  }
  return out;
}
// turn direction `d` toward `to` so the angle between them is at most maxA (both unit vectors); keeps a point in frame
function keepInFrame(d, to, maxA) {
  const a = Math.acos(clamp(d.dot(to), -1, 1));
  if (a <= maxA) return d.clone();
  const axis = new THREE.Vector3().crossVectors(d, to);
  if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0);
  return d.clone().applyAxisAngle(axis.normalize(), a - maxA).normalize();
}
// a seated, still figure (no face; only a presence)
function sitter(mk) {
  const g = new THREE.Group();
  const body = mk(geo.capsule(0.2, 0.42)); body.position.set(0, 0.85, -0.05); g.add(body);
  const head = mk(geo.sphere(0.17, 24)); head.position.set(0, 1.38, -0.04); g.add(head);
  for (const s of [-1, 1]) { const th = mk(geo.capsule(0.08, 0.36)); th.rotation.x = Math.PI / 2; th.position.set(s * 0.1, 0.52, 0.16); g.add(th); }
  for (const s of [-1, 1]) { const sh = mk(geo.capsule(0.07, 0.34)); sh.position.set(s * 0.1, 0.25, 0.36); g.add(sh); }
  return g;
}

// her name piped in icing: a looping cursive line wrapped round a cake tier of radius R (unreadable; it's hers, not ours)
function makeNameGeo(R) {
  const pts = [], k = R / 0.2;
  for (let j = 0; j <= 360; j++) {
    const u = j / 360, th = u * Math.PI * 2 * 7;
    const x = (-0.26 + 0.52 * u + 0.024 * Math.cos(th + Math.PI)) * k, y = (0.035 * Math.sin(th) + 0.012 * Math.sin(u * 19)) * k;
    const a = x / R;
    pts.push(V(Math.sin(a) * R, y, Math.cos(a) * R));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 500, 0.007 * k, 6, false);
}

// the fan's private jet: black with gold seams, a lathed body, swept T-tail, a row of warm cabin windows (nose toward +z)
function makeJet(looks) {
  const jet = new THREE.Group();
  // one smooth lathed body: pointed nose, long cabin, tapering tail cone (nose toward +z)
  const fusGeo = (() => {
    const prof = [[0, -3.95], [0.16, -3.8], [0.36, -3.3], [0.52, -2.5], [0.63, -1.5], [0.66, -0.5], [0.66, 1.8], [0.62, 2.7], [0.52, 3.4], [0.36, 3.95], [0.17, 4.3], [0, 4.42]];
    const gm = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40); gm.rotateX(Math.PI / 2); return gm;
  })();
  const fus = looks.mesh(fusGeo, looks.signature); jet.add(fus);
  const screen = new THREE.Mesh(geo.sphere(0.4, 20), looks.basic('#0c0e15')); screen.scale.set(1.15, 0.42, 0.9); screen.position.set(0, 0.3, 3.35); jet.add(screen);
  const wingGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 1.4); s.lineTo(5.4, -0.9); s.lineTo(5.4, -1.6); s.lineTo(0, -1.4); s.closePath(); const gm = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }); gm.rotateX(Math.PI / 2); return gm; })();
  for (const sd of [-1, 1]) { const w = looks.mesh(wingGeo, looks.signature); w.scale.x = sd; w.position.set(sd * 0.4, -0.25, -0.2); jet.add(w); }
  // T-tail: the fin sweeps back from the tail cone, the tailplane sits on top of it
  const tailGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(2.1, 0); s.lineTo(2.55, 2.0); s.lineTo(1.75, 2.0); s.closePath(); const gm = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }); gm.rotateY(Math.PI / 2); return gm; })();
  const fin = looks.mesh(tailGeo, looks.signature); fin.position.set(-0.04, 0.4, -1.95); jet.add(fin);
  const stabGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0.55); s.lineTo(1.9, -0.35); s.lineTo(1.9, -0.8); s.lineTo(0, -0.7); s.closePath(); const gm = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); gm.rotateX(Math.PI / 2); return gm; })();
  for (const sd of [-1, 1]) { const st2 = looks.mesh(stabGeo, looks.signature); st2.scale.x = sd; st2.position.set(0, 2.42, -3.85); jet.add(st2); }
  for (const sd of [-1, 1]) {
    const eng = looks.mesh(geo.capsule(0.3, 1.1), looks.signature); eng.rotation.x = Math.PI / 2; eng.position.set(sd * 1.0, 0.3, -2.3); jet.add(eng);
    const pylon = looks.mesh(geo.box(0.4, 0.08, 0.6), looks.signature); pylon.position.set(sd * 0.72, 0.3, -2.3); jet.add(pylon);
    const ex = new THREE.Mesh(geo.sphere(0.2, 12), looks.basic('#ffb870')); ex.position.set(sd * 1.0, 0.3, -3.15); ex.scale.z = 0.4; jet.add(ex);
  }
  const NWin = 14, jwin = inst(geo.rbox(0.06, 0.3, 0.26, 0.04), looks.basic('#ffe2a8'), NWin); jet.add(jwin);
  for (let i = 0; i < NWin; i++) { const sd = i < NWin / 2 ? -1 : 1, j = i % (NWin / 2); jwin.put(i, sd * 0.645, 0.16, 1.9 - j * 0.55, 0, 0, 0, 1); }
  jwin.done();
  const navR = new THREE.Mesh(geo.sphere(0.12, 10), looks.basic('#ff3a3a')), navG = new THREE.Mesh(geo.sphere(0.12, 10), looks.basic('#3aff8a'));
  navR.position.set(-5.8, -0.25, -1.8); navG.position.set(5.8, -0.25, -1.8); jet.add(navR, navG);
  const strobe = new THREE.Mesh(geo.sphere(0.16, 10), looks.basic('#ffffff')); strobe.position.set(0, 2.5, -4.4); jet.add(strobe);
  const cabinGlow = new THREE.Mesh(geo.sphere(1, 16), looks.basic('#ffc880', { transparent: true, opacity: 0.1, depthWrite: false })); cabinGlow.scale.set(1.4, 1.0, 3.6); cabinGlow.position.z = 0.3; jet.add(cabinGlow);
  return { jet, navR, navG, strobe, cabinGlow, dispose() { [fusGeo, wingGeo, tailGeo, stabGeo].forEach(x => x.dispose()); } };
}

// ---------------------------------------------------------------- 0. intro: empty rows; one seat already taken; the doors open
function doors(ctx, span) {
  // motion: sweeping cloudburst (whole rows rain in from the back, sweeping across each row, bouncing twice; the fan never moves)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ROWS = 11, PS = 7;
  const seats = hall(ROWS, PS);
  const sg = seatGeo();
  const seatI = inst(sg, looks.mat(looks.at(5)), seats.length);
  g.add(seatI);
  const floor = new THREE.Mesh(geo.box(14, 0.1, 16), looks.basic('#0d0c10')); floor.rotation.x = -Math.atan(0.3 / 1.05); floor.position.set(0, 9 * 0.29 - 0.6, 9); g.add(floor);
  const stage = looks.mesh(geo.rbox(12, 0.9, 3.5, 0.05), looks.at(3)); stage.position.set(0, 0.0, -1.2); g.add(stage);
  // the taken seat: front row, just off the aisle; there before anyone, lit from straight above
  const taken = seats.find(s => s.r === 0 && s.side === 1 && s.j === 1);
  const mine = looks.mesh(sg, looks.signature); mine.rotation.y = Math.PI; mine.position.set(taken.x, taken.y, taken.z); g.add(mine);
  const fan = sitter(gm => new THREE.Mesh(gm, looks.basic('#050407')));
  fan.rotation.y = Math.PI; fan.position.set(taken.x, taken.y, taken.z); g.add(fan);
  // the whole front row, bought: gold-seamed seats, a reserved card on every one, a velvet rope on gold posts
  const frontI = inst(sg, looks.mat(looks.signature), PS * 2); g.add(frontI);
  const cards = inst(geo.box(0.22, 0.13, 0.012), looks.basic('#e9c56b'), PS * 2); g.add(cards);
  const goldM = looks.basic('#d9b45c'), velvetM = looks.basic('#6e0c1c');
  const POSTS = [-5.2, -3.0, -0.85, 0.85, 3.0, 5.2], RZ = 1.35;
  const posts = POSTS.map(x => {
    const p = new THREE.Group(); p.position.set(x, 0, RZ); g.add(p);
    const pole = new THREE.Mesh(geo.cyl(0.035, 0.035, 0.95, 12), goldM); pole.position.y = 0.475; p.add(pole);
    const foot = new THREE.Mesh(geo.cyl(0.16, 0.18, 0.05, 20), goldM); foot.position.y = 0.025; p.add(foot);
    const knob = new THREE.Mesh(geo.sphere(0.06, 12), goldM); knob.position.y = 0.98; p.add(knob);
    return p;
  });
  const ropes = [[0, 1], [1, 2], [3, 4], [4, 5]].map(([a, b]) => {
    const pts = []; for (let j = 0; j <= 24; j++) { const u = j / 24; pts.push(V(lerp(POSTS[a], POSTS[b], u), -0.32 * Math.sin(u * Math.PI), 0)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 8, false), velvetM); m.position.set(0, 0.9, RZ); g.add(m); return m;
  });
  const beam = new THREE.Mesh(geo.cyl(0.25, 0.9, 7, 32, true), looks.basic('#cfd6ff', { transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(taken.x, taken.y + 3.5, taken.z); g.add(beam);
  const poolM = new THREE.MeshBasicMaterial({ color: '#2c3048' });
  const pool = new THREE.Mesh(geo.cyl(0.85, 0.85, 0.01, 32), poolM); pool.position.set(taken.x, taken.y + 0.02, taken.z); g.add(pool);
  // aisle lights, one stepping back per kick
  const AL = ROWS;
  const aisle = [];
  for (let r = 0; r < AL; r++) { const m = new THREE.Mesh(geo.sphere(0.06, 8), looks.basic('#ffcf7a')); m.position.set(0, r * 0.3 + 0.05, 2 + r * 1.05); g.add(m); aisle.push(m); }
  // the doors at the back: two panels on outer hinges, light beyond
  const backZ = 2 + ROWS * 1.05 + 0.4, backY = ROWS * 0.3;
  const wall = new THREE.Mesh(geo.box(16, 6, 0.2), looks.basic('#121117')); wall.position.set(0, backY + 3, backZ + 0.2); g.add(wall);
  const light = new THREE.Mesh(geo.plane(2.4, 2.8), looks.basic('#fff0d0')); light.position.set(0, backY + 1.4, backZ + 0.05); light.rotation.y = Math.PI; g.add(light);
  const panels = [-1, 1].map(s => {
    const h = new THREE.Group(); h.position.set(s * 1.2, backY, backZ - 0.02); g.add(h);
    const p = looks.mesh(geo.box(1.2, 2.8, 0.08), looks.at(4)); p.position.set(-s * 0.6, 1.4, 0); h.add(p);
    return { h, s };
  });
  const wedge = new THREE.Mesh(geo.plane(1, 1), looks.basic('#fff0d0', { transparent: true, opacity: 0.18, depthWrite: false }));
  wedge.rotation.x = -Math.PI / 2 - Math.atan(0.3 / 1.05); g.add(wedge);
  // the dust each row throws up as it lands
  const dust = burst(geo.sphere(0.07, 6), glowMat(looks, '#5a5a70', 0.5), 12, 3); g.add(dust);
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = spaced(hits(beat, 'snare', span.t0, span.t1), 0.2);
  const openAt = beat.barTime(Math.floor(beat.bar(span.t1)) - 2);
  const rowLand = Array.from({ length: ROWS }, (_, r) => (kicks[Math.min(kicks.length - 1, (ROWS - 1 - r) * 2)] ?? span.t0) + 0.25);
  const landOrder = rowLand.map((x, r) => [x, r]).sort((a, b) => a[0] - b[0]);
  const landTimes = landOrder.map(x => x[0]), landRow = landOrder.map(x => x[1]);
  const bars = barTimes(beat, span.t0, span.t1);
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      const ki = passed(kicks, t), kk = envOf(kicks, t, 0.16);
      // each row falls from above (a quarter second), then bounces twice and squashes flat on landing
      seats.forEach((s, i) => {
        const d = t - rowLand[s.r] - s.j * 0.015;
        let y, sy = 1, sx = 1;
        const front = s.r === 0;
        if (front) seatI.hide(i);
        if (d < -0.25 || s === taken) { if (front) { frontI.hide(s.c); cards.hide(s.c); } else seatI.hide(i); return; }
        if (d < 0) y = (d / 0.25) * (d / 0.25) * 6;
        else { y = Math.abs(Math.sin(d * 12)) * 0.35 * Math.exp(-d * 7); const sq = Math.exp(-d / 0.06); sy = 1 - 0.3 * sq; sx = 1 + 0.15 * sq; }
        if (front) {
          frontI.put(s.c, s.x, s.y + y, s.z, 0, Math.PI, 0, Math.max(0.001, sx * out), Math.max(0.001, sy * out), Math.max(0.001, sx * out));
          cards.put(s.c, s.x, s.y + y + 0.55 * sy, s.z - 0.02, -0.3, Math.PI, 0, Math.max(0.001, out));
          return;
        }
        seatI.put(i, s.x, s.y + y, s.z, 0, Math.PI, 0, Math.max(0.001, sx * out), Math.max(0.001, sy * out), Math.max(0.001, sx * out));
      });
      seatI.done(); frontI.done(); cards.done();
      // the rope goes up with the front row and swings once as it lands
      const fl = t - rowLand[0];
      posts.forEach((p, i) => { const q = clamp((fl + 0.3 - i * 0.04) / 0.3); p.visible = q > 0; p.scale.set(1, Math.max(0.001, backOut(q, 2) * out), 1); });
      ropes.forEach(m => { const q = clamp((fl - 0.2) / 0.3); m.visible = q > 0; m.scale.set(1, Math.max(0.001, q * out), 1); m.rotation.x = 0.35 * spring(fl - 0.2, 9, 2.5); });
      dust.burst(t, landTimes, (j, O) => O.set((hash(j) - 0.5) * 6, landRow[j] * 0.3 + 0.1, 2 + landRow[j] * 1.05), { life: 0.6, speed: 2.4, grav: 0.6, flat: true, size: 1.6 });
      aisle.forEach((m, r) => m.scale.setScalar(ki > 0 && (ki - 1) % AL === AL - 1 - r ? 2.5 + kk * 2 : 1));
      // the spotlight on the fan flickers on the snare; the fan does not move
      const sn = envOf(snares, t, 0.08);
      beam.scale.set(1 + 0.15 * sn, 1, 1 + 0.15 * sn);
      poolM.color.set('#2c3048').lerp(new THREE.Color('#6a74a8'), sn);
      // the doors rattle before they go, then burst open past wide and settle back
      const rattle = smooth(openAt - beat.spb * 2, openAt, t) * (t < openAt ? 1 : 0);
      const od = t - openAt;
      const op = od < 0 ? 0 : clamp(backOut(clamp(od / 0.5), 2.4));
      panels.forEach(({ h, s }) => { h.rotation.y = -s * (op * 1.5 + rattle * 0.06 * Math.sin(t * 60 + s)); });
      light.scale.set(Math.max(0.001, Math.min(1, op + rattle * 0.05)), 1, 1);
      const wl = 2 + clamp(op) * 9;
      wedge.scale.set(Math.max(0.001, clamp(op) * 2.4), wl, 1);
      wedge.position.set(0, backY - wl / 2 * 0.286 + 0.06, backZ - wl / 2);
      g.scale.setScalar(Math.max(0.001, out));
      const k = info.u, flash = od > 0 ? Math.exp(-od / 0.35) : 0, bp = envOf(bars, t, 0.2);
      const tgt = V(lerp(0.4, 0.6, k), lerp(1.3, 1.6, k), 12);
      const pos = V(lerp(3.4, 2.6, k), lerp(2.5, 2.3, k), lerp(-5.6, -4.8, k) + (od > 0 ? easeOut(clamp(od / 1.5)) * 0.9 : 0)).lerp(tgt, bp * 0.02).add(shakeV(t, rattle * 0.05));
      ctx.cam.want(pos, tgt, 50, 3);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(taken.x, taken.y + 5 - sn, taken.z + 0.5);
      ctx.bg = new THREE.Color('#0b0a0e').lerp(new THREE.Color('#3a3630'), flash * 0.6);
    },
    dispose() { sg.dispose(); poolM.dispose(); ropes.forEach(m => m.geometry.dispose()); },
  };
}

// ---------------------------------------------------------------- 1. ten thousand faces in the dark, and one lit point that never leaves the frame
function faces(ctx, span) {
  // motion: tether whip (each bar the camera whips away into the crowd, overshoots, and is reeled back on a tether to the one face)
  // the crowd dances: every kick a jump rolls outward tier by tier, the bowl sways side to side every two beats, and every
  // fourth bar a wave runs round it. The one face never moves.
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const N = 10000, R = rng(7);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const crowd = inst(geo.sphere(0.2, 8), mat, N);
  const col = new THREE.Color();
  const seatsAt = [];
  const BX = new Float32Array(N), BY = new Float32Array(N), BZ = new Float32Array(N), BS = new Float32Array(N), BA = new Float32Array(N), BK = new Uint8Array(N), BC = new Float32Array(N * 3);
  let n = 0;
  for (let k = 0; n < N; k++) {
    const r = 9 + k * 0.7, m = Math.floor(Math.PI * 2 * r / 0.62);
    for (let i = 0; i < m && n < N; i++, n++) {
      const a = (i + (k % 2) * 0.5) / m * Math.PI * 2 + (R() - 0.5) * 0.004;
      const x = Math.cos(a) * r + (R() - 0.5) * 0.15, y = (r - 9) * 0.42 + 0.4 + (R() - 0.5) * 0.12, z = Math.sin(a) * r;
      const sc0 = 0.85 + R() * 0.3;
      crowd.put(n, x, y, z, 0, 0, 0, sc0);
      col.setHSL(0.68 + R() * 0.08, 0.18, Math.max(0.004, (0.007 + R() * 0.014) * (1 - k / 55)));
      crowd.setColorAt(n, col);
      BX[n] = x; BY[n] = y; BZ[n] = z; BS[n] = sc0; BA[n] = a; BK[n] = k; BC[n * 3] = col.r; BC[n * 3 + 1] = col.g; BC[n * 3 + 2] = col.b;
      if (n % 33 === 0) seatsAt.push([x, y + 0.25, z, a, r]);
    }
  }
  crowd.done();
  g.add(crowd);
  // phone lights: a scatter of tiny screens that wave on, every fourth bar, sweeping round the bowl
  const NPh = seatsAt.length;
  const phones = inst(geo.box(0.12, 0.2, 0.02), looks.basic('#bcd0ff'), NPh); g.add(phones);
  const stage = looks.mesh(geo.cyl(6, 6, 0.4, 64), looks.at(3)); stage.position.y = -0.2; g.add(stage);
  const rim = looks.mesh(geo.torus(6, 0.08, 96, 8), looks.signature); rim.rotation.x = Math.PI / 2; g.add(rim);
  // the one: a face in the eighth tier, lit
  const la = 0.7, lr = 9 + 8 * 0.7;
  const P = V(Math.cos(la) * lr, (lr - 9) * 0.42 + 0.4, Math.sin(la) * lr);
  const one = new THREE.Mesh(geo.sphere(0.22, 24), looks.basic('#fff3d2')); one.position.copy(P); g.add(one);
  const halo = new THREE.Mesh(geo.sphere(1, 24), looks.basic('#ffd88a', { transparent: true, opacity: 0.16, depthWrite: false })); halo.position.copy(P); g.add(halo);
  // room round the one face: heads right on it are taken out, the nearest ones move less, so nobody passes through it
  const CALM = new Float32Array(N);
  for (let i = 0; i < N; i++) { const d = Math.hypot(BX[i] - P.x, BY[i] - P.y, BZ[i] - P.z); CALM[i] = d < 0.5 ? -1 : smooth(0.5, 1.6, d); }
  const kicks = hits(beat, 'kick', span.t0, span.t1), snares = spaced(hits(beat, 'snare', span.t0, span.t1), 0.2);
  const bars = barTimes(beat, span.t0, span.t1);
  const lastBar = bars.length ? bars[bars.length - 1] : span.t1;
  const eye = V(0, 1.9, 0);
  const yaw = b0 => la + Math.PI + (hash(b0 * 3.7) - 0.5) * 5.5;
  const pitch = b0 => 0.05 + hash(b0 * 1.9) * 0.25;
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      const bf = beat.bar(t), b = Math.floor(bf), bd = (bf - b) * beat.spb * 4;
      // whip: overshoot the new bearing, then the pull back toward the face (keepInFrame) does the rest
      const f = backOut(clamp(bd / 0.3), 2.6);
      const yw = lerp(yaw(b - 1), yaw(b), f), pt = lerp(pitch(b - 1), pitch(b), clamp(f));
      const d = V(Math.cos(yw) * Math.cos(pt), Math.sin(pt), Math.sin(yw) * Math.cos(pt)).normalize();
      const to = P.clone().sub(eye).normalize();
      const pull = 0.55 - 0.25 * smooth(0.3, 1.2, bd);                      // the magnet tightens through the bar
      const look = keepInFrame(d, to, pull);
      const kk = envOf(kicks, t, 0.25), sn = envOf(snares, t, 0.1);
      ctx.cam.want(eye.clone().add(V(0, Math.sin(t * 0.5) * 0.2, 0)).add(shakeV(t, 0.05 * sn)), eye.clone().addScaledVector(look, 10), 56 - kk * 1.5, 8);
      if (info.k < 0.05) ctx.cam.cut();
      const bloom = t > lastBar ? smooth(lastBar, span.t1, t) : 0;
      halo.scale.setScalar(1.2 * (1 + bloom * 2.5));
      // the crowd moves with the music (written straight into the instance buffers: 10k heads a frame)
      const tiers = BK[N - 1] + 1, jump = new Float32Array(tiers);
      for (let k = 0; k < tiers; k++) { const dk = since(kicks, t - k * 0.016); jump[k] = dk < 0.34 ? Math.sin(Math.PI * dk / 0.34) : 0; }
      const sw = Math.sin(beat.beat(t) * Math.PI) * 0.08;
      const waveOn = b % 4 === 1 && t < lastBar, wa = la + (bd / (beat.spb * 4)) * Math.PI * 2;
      const sc = Math.max(0.001, easeOut(info.in) * out), arr = crowd.instanceMatrix.array, carr = crowd.instanceColor.array;
      for (let i = 0; i < N; i++) {
        const o = i * 16, cm = CALM[i];
        if (cm < 0) { arr[o] = arr[o + 5] = arr[o + 10] = 0; arr[o + 13] = -999; continue; }
        let h = jump[BK[i]] * 0.28;
        if (waveOn) { let da = Math.abs(((BA[i] - wa) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); if (da < 0.4) h += 0.5 * Math.cos(da / 0.4 * Math.PI / 2) ** 2; }
        h *= cm;
        const a = BA[i], s2 = BS[i] * sc, swi = sw * cm;
        arr[o] = s2; arr[o + 5] = s2 * (1 + h * 0.6); arr[o + 10] = s2;
        arr[o + 12] = BX[i] - Math.sin(a) * swi; arr[o + 13] = BY[i] + h; arr[o + 14] = BZ[i] + Math.cos(a) * swi;
        const lift = 1 + h * 9, c = i * 3;
        carr[c] = BC[c] * lift; carr[c + 1] = BC[c + 1] * lift; carr[c + 2] = BC[c + 2] * lift * 0.9;
      }
      crowd.instanceMatrix.needsUpdate = true; crowd.instanceColor.needsUpdate = true;
      // phones: on in every fourth bar, a sweep round the bowl, each phone flicking on with a pop
      const ph = (b % 4 === 3) || t > lastBar;
      for (let i = 0; i < NPh; i++) {
        const [x, y, z, a] = seatsAt[i];
        const lag = ((a - la + Math.PI * 4) % (Math.PI * 2)) / (Math.PI * 2) * 1.2;
        const on = ph ? clamp((bd - lag) / 0.1) : 0;
        if (on <= 0) { phones.hide(i); continue; }
        phones.put(i, x, y + 0.1 * spring(bd - lag, 30, 10), z, 0, -a + Math.PI / 2, 0, Math.max(0.001, backOut(on, 3) * out));
      }
      phones.done();
      g.scale.setScalar(Math.max(0.001, out));
      ctx.light.set(0, 4, 0);
      ctx.bg = new THREE.Color('#050508').lerp(new THREE.Color('#14100a'), kk * 0.3);
    },
    dispose() { mat.dispose(); },
  };
}

// ---------------------------------------------------------------- 2. the green room: the gifts, the cake with her name, and the one in the mirror
// The dressing room is built twice: the real room in front of the mirror, and its reflection behind it, seen
// through the mirror's frame. The fan stands only in the reflection: in the doorway first, then one step nearer
// on every bar, until they are right behind the empty chair. In the real room that spot stays empty.
// The camera dolly-zooms on the mirror the whole time (the mirror holds its size while the room behind it
// stretches away): as near as can be, and still out of reach.
// Pairs: real room / reflection, lavish gifts / one empty chair, bulbs blazing / bulbs dying, the beat / the
// drumless chant (the drums stop three bars from the end and the room holds its breath).
function greenroom(ctx, span) {
  // motion: dolly-zoom creep (the room stretches while the mirror holds still; the figure jump-cuts nearer on each bar line; bulbs die on the kicks)
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const W = 4, H = 3.2, DEEP = 7.2;                     // room: x -W..W, y 0..H, z 0 (mirror wall) .. DEEP (door wall)
  const MW = 2.5, MH = 1.5, MY = 0.85;                  // the mirror opening: width, height, bottom edge
  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const hats = hits(beat, 'hat', span.t0, span.t1);
  const snares = spaced(hits(beat, 'snare', span.t0, span.t1), 0.2);
  const bar0 = Math.round(beat.bar(span.t0));
  const B = n => beat.barTime(bar0 + n);                // the stretch's bar lines
  const hush = ctx.turn && ctx.turn[0] > span.t0 && ctx.turn[0] < span.t1 ? ctx.turn[0] : B(9);   // where the drums stop

  // own materials so the room can dim as the bulbs die (shared by the room and its reflection)
  const wallM = new THREE.MeshBasicMaterial({ color: '#2a1d22' });
  const floorM = new THREE.MeshBasicMaterial({ color: '#1a1214' });
  const ceilM = new THREE.MeshBasicMaterial({ color: '#140e10' });
  const hallM = new THREE.MeshBasicMaterial({ color: '#fff0d2' });
  const spillM = new THREE.MeshBasicMaterial({ color: '#ffe6b8', transparent: true, opacity: 0.0, depthWrite: false });
  const ribbonM = looks.basic('#e9c56b');
  const icingM = new THREE.MeshBasicMaterial({ color: '#fff3e6' });
  const flameM = looks.basic('#ffd27a');
  const roseM = looks.basic('#a3122a'), leafM = looks.basic('#1f3a26');
  const darkM = looks.basic('#040304');

  // the name piped on the cake: a looping cursive line round the top tier (unreadable; it's hers, not ours)
  const nameGeo = makeNameGeo(0.2);

  // the gifts: boxes of every size piling up on and around the table, one landing per kick
  const GIFTS = [
    [-1.3, 0.8, 0.32, 0.5, 0.3, 0.4], [-0.9, 0.8, 0.3, 0.34, 0.26, 0.3], [-1.15, 1.1, 0.3, 0.3, 0.2, 0.28], [-1.6, 0, 0.9, 0.7, 0.55, 0.6],
    [-1.55, 0.55, 0.85, 0.5, 0.36, 0.44], [-1.05, 0, 1.05, 0.5, 0.42, 0.5], [-1.62, 0.91, 0.88, 0.34, 0.26, 0.3], [-1.45, 1.3, 0.3, 0.2, 0.16, 0.2],
    [1.5, 0, 0.95, 0.6, 0.48, 0.55], [1.45, 0.48, 0.9, 0.38, 0.3, 0.36], [-2.2, 0, 1.4, 0.55, 0.4, 0.5], [-1.0, 0.42, 1.07, 0.32, 0.22, 0.3],
  ];
  const giftAt = GIFTS.map((_, i) => kicks[Math.min(kicks.length - 1, i)] ?? span.t0);
  // bulbs round the mirror: six on top, five down each side
  const BULBS = [];
  for (let i = 0; i < 6; i++) BULBS.push([-MW / 2 + 0.1 + i * (MW - 0.2) / 5, MY + MH + 0.14]);
  for (let i = 0; i < 5; i++) { const y = MY + MH - 0.05 - i * (MH - 0.1) / 4; BULBS.push([-MW / 2 - 0.14, y], [MW / 2 + 0.14, y]); }
  // they die one by one on the kicks between the second bar and the hush (an order that skips about the frame)
  const dieK = kicks.filter(x => x >= B(2) - 0.05 && x < hush - 0.1);
  const order = BULBS.map((_, i) => i).sort((a, b) => hash(a * 7.31) - hash(b * 7.31));
  const dieAt = new Array(BULBS.length);
  order.forEach((bi, n) => { dieAt[bi] = n === order.length - 1 ? hush : (dieK[Math.floor(n * dieK.length / (order.length - 1))] ?? hush); });
  // the fan's steps: in the doorway from bar 2, then one step nearer every bar until they stand behind the chair
  const STEPS = 7, P0 = V(3.3, 0, 6.85), P1 = V(0.3, 0, 2.05);
  const stepAt = Array.from({ length: STEPS + 1 }, (_, i) => B(2 + i));
  const doorAt = B(2) - beat.spb;

  function room(reflected) {
    const r = new THREE.Group();
    const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(geo.box(w, h, d), m); o.position.set(x, y, z); r.add(o); return o; };
    box(2 * W, 0.1, DEEP, floorM, 0, -0.05, DEEP / 2);
    box(2 * W, 0.1, DEEP, ceilM, 0, H + 0.05, DEEP / 2);
    box(0.1, H, DEEP, wallM, -W - 0.05, H / 2, DEEP / 2);
    box(0.1, H, DEEP, wallM, W + 0.05, H / 2, DEEP / 2);
    // the door wall with the door to the corridor, light beyond
    const DX = 3.3, DW = 0.95, DH = 2.15;
    box(DX - DW / 2 + W, H, 0.1, wallM, (-W + DX - DW / 2) / 2, H / 2, DEEP + 0.05);
    box(W - DX - DW / 2, H, 0.1, wallM, (W + DX + DW / 2) / 2, H / 2, DEEP + 0.05);
    box(DW, H - DH, 0.1, wallM, DX, (H + DH) / 2, DEEP + 0.05);
    const hallway = new THREE.Mesh(geo.plane(DW, DH), hallM); hallway.position.set(DX, DH / 2, DEEP + 0.4); hallway.rotation.y = Math.PI; r.add(hallway);
    const hinge = new THREE.Group(); hinge.position.set(DX - DW / 2, 0, DEEP); r.add(hinge);
    const door = looks.mesh(geo.box(DW, DH, 0.05), looks.at(3)); door.position.set(DW / 2, DH / 2, 0); hinge.add(door);
    const spill = new THREE.Mesh(geo.plane(1, 1), spillM); spill.rotation.x = -Math.PI / 2; r.add(spill);
    // the table under the mirror and what's on it
    const table = looks.mesh(geo.rbox(3.4, 0.08, 0.7, 0.02), looks.at(3)); table.position.set(0, 0.76, 0.36); r.add(table);
    for (const x of [-1.6, 1.6]) { const leg = looks.mesh(geo.box(0.08, 0.76, 0.6), looks.at(3)); leg.position.set(x, 0.38, 0.36); r.add(leg); }
    const cake = new THREE.Group(); cake.position.set(0.35, 0.8, 0.36); r.add(cake);
    const t1 = looks.mesh(geo.cyl(0.29, 0.29, 0.2, 40), looks.at(1)); t1.position.y = 0.1; cake.add(t1);
    const t2 = looks.mesh(geo.cyl(0.2, 0.2, 0.16, 40), looks.at(1)); t2.position.y = 0.28; cake.add(t2);
    const name = new THREE.Mesh(nameGeo, icingM); name.position.y = 0.28; name.rotation.y = -0.35; cake.add(name);
    const flames = [];
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + 0.3;
      const c = looks.mesh(geo.cyl(0.012, 0.012, 0.12, 8), looks.at(0)); c.position.set(Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12); cake.add(c);
      const f = new THREE.Mesh(geo.sphere(0.018, 8), flameM); f.position.set(Math.cos(a) * 0.12, 0.5, Math.sin(a) * 0.12); cake.add(f); flames.push(f);
    }
    // champagne on ice, a vase of roses
    const bucket = looks.mesh(geo.cyl(0.12, 0.09, 0.22, 24), looks.at(0)); bucket.position.set(1.0, 0.91, 0.42); r.add(bucket);
    const bottle = looks.mesh(geo.cyl(0.045, 0.045, 0.3, 16), looks.at(2)); bottle.position.set(1.02, 1.05, 0.42); bottle.rotation.z = 0.25; r.add(bottle);
    const neck = looks.mesh(geo.cyl(0.018, 0.04, 0.12, 12), looks.at(2)); neck.position.set(0.98, 1.24, 0.42); neck.rotation.z = 0.25; r.add(neck);
    const vase = looks.mesh(geo.cyl(0.07, 0.1, 0.3, 24), looks.at(4)); vase.position.set(1.45, 0.95, 0.3); r.add(vase);
    const roses = inst(geo.sphere(0.055, 10), roseM, 14); r.add(roses);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 0.04 + (i % 4) * 0.05; roses.put(i, 1.45 + Math.cos(a) * d, 1.18 + (i % 3) * 0.05 + hash(i) * 0.04, 0.3 + Math.sin(a) * d, 0, 0, 0, 1); }
    roses.done();
    // the chair, facing the mirror, empty; the stage jacket over its back
    const ch = new THREE.Group(); ch.position.set(0, 0, 1.55); r.add(ch);
    const seatM = looks.mesh(geo.rbox(0.5, 0.07, 0.48, 0.02), looks.at(3)); seatM.position.y = 0.48; ch.add(seatM);
    const back = looks.mesh(geo.rbox(0.5, 0.62, 0.06, 0.02), looks.at(3)); back.position.set(0, 0.82, 0.22); ch.add(back);
    for (const [x, z] of [[-0.21, -0.19], [0.21, -0.19], [-0.21, 0.2], [0.21, 0.2]]) { const l = looks.mesh(geo.box(0.04, 0.46, 0.04), looks.at(3)); l.position.set(x, 0.23, z); ch.add(l); }
    const jacket = looks.mesh(geo.rbox(0.56, 0.5, 0.12, 0.05), looks.signature); jacket.position.set(0, 0.86, 0.27); jacket.rotation.x = 0.08; ch.add(jacket);
    // gifts: box + ribbon cross + a bow
    const gifts = GIFTS.map(([x, y, z, w, h, d], i) => {
      const o = new THREE.Group(); r.add(o);
      const b = looks.mesh(geo.box(w, h, d), [looks.signature, looks.at(3), looks.at(1), looks.signature, looks.at(3)][i % 5]); b.position.y = h / 2; o.add(b);
      const r1 = new THREE.Mesh(geo.box(w + 0.01, h + 0.01, 0.05), ribbonM); r1.position.y = h / 2; o.add(r1);
      const r2 = new THREE.Mesh(geo.box(0.05, h + 0.01, d + 0.01), ribbonM); r2.position.y = h / 2; o.add(r2);
      const bow = new THREE.Mesh(geo.torus(0.05, 0.015, 16, 6), ribbonM); bow.position.y = h + 0.03; bow.rotation.y = 0.8; o.add(bow);
      o.position.set(x, y, z); o.rotation.y = (hash(i * 3.1) - 0.5) * 0.5;
      return { o, x, y, z, i };
    });
    // the fan: only in the reflection. Dark, still, holding roses
    let fan = null;
    if (reflected) {
      fan = new THREE.Group(); r.add(fan);
      const body = new THREE.Mesh(geo.capsule(0.21, 0.78), darkM); body.position.y = 1.12; fan.add(body);
      const head = new THREE.Mesh(geo.sphere(0.15, 20), darkM); head.position.y = 1.8; fan.add(head); fan.userData.head = head;
      for (const s of [-1, 1]) { const leg = new THREE.Mesh(geo.capsule(0.09, 0.62), darkM); leg.position.set(s * 0.1, 0.4, 0); fan.add(leg); }
      const bq = inst(geo.sphere(0.05, 10), roseM, 9); fan.add(bq);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, d = (i % 3) * 0.045; bq.put(i, Math.cos(a) * d, 1.28 + (i % 2) * 0.04, -0.26 + Math.sin(a) * d * 0.6, 0, 0, 0, 1); }
      bq.done();
      const stems = new THREE.Mesh(geo.cone(0.09, 0.32, 12), leafM); stems.rotation.x = Math.PI; stems.position.set(0, 1.08, -0.24); fan.add(stems);
    }
    if (reflected) r.scale.z = -1;
    g.add(r);
    return { r, hinge, spill, name, flames, gifts, fan };
  }
  const real = room(false), mirror = room(true);
  const rooms = [real, mirror];

  // the mirror wall (with the opening), the bulbs, the glass, the letter tucked in the frame: real side only
  const wallFace = (w, h, x, y) => { const o = new THREE.Mesh(geo.box(w, h, 0.12), wallM); o.position.set(x, y, -0.06); g.add(o); };
  wallFace(W - MW / 2 + 0.05, H, -(W + MW / 2) / 2, H / 2);
  wallFace(W - MW / 2 + 0.05, H, (W + MW / 2) / 2, H / 2);
  wallFace(MW, MY, 0, MY / 2);
  wallFace(MW, H - MY - MH, 0, MY + MH + (H - MY - MH) / 2);
  for (const [w, h, x, y] of [[MW + 0.12, 0.06, 0, MY - 0.03], [MW + 0.12, 0.06, 0, MY + MH + 0.03], [0.06, MH, -MW / 2 - 0.03, MY + MH / 2], [0.06, MH, MW / 2 + 0.03, MY + MH / 2]]) {
    const f = looks.mesh(geo.box(w, h, 0.05), looks.signature); f.position.set(x, y, 0.02); g.add(f);
  }
  const glass = new THREE.Mesh(geo.plane(MW, MH), looks.basic('#9fb2d0', { transparent: true, opacity: 0.05, depthWrite: false })); glass.position.set(0, MY + MH / 2, 0.005); g.add(glass);
  const streaks = inst(geo.plane(0.05, 1.1), looks.basic('#ffffff', { transparent: true, opacity: 0.05, depthWrite: false }), 3); g.add(streaks);
  [[-0.7, 0.5], [-0.55, 0.5], [0.8, 0.5]].forEach(([x, s], i) => streaks.put(i, x, MY + MH / 2, 0.01, 0, 0, 0.6, 1, s + i * 0.2, 1));
  streaks.done();
  const letter = new THREE.Mesh(geo.box(0.32, 0.22, 0.01), looks.basic('#efe4cf')); letter.position.set(-MW / 2 + 0.12, MY + MH - 0.1, 0.03); letter.rotation.z = -0.18; g.add(letter);
  const seal = new THREE.Mesh(geo.cyl(0.025, 0.025, 0.01, 16), roseM); seal.rotation.x = Math.PI / 2; seal.position.set(-MW / 2 + 0.13, MY + MH - 0.12, 0.04); g.add(seal);
  const bulbOn = looks.basic('#fff1c8'), bulbOff = looks.basic('#2a2220');
  const bulbs = BULBS.map(([x, y]) => { const b = new THREE.Mesh(geo.sphere(0.055, 14), bulbOn); b.position.set(x, y, 0.06); g.add(b); return b; });
  const glows = inst(geo.sphere(1, 16), looks.basic('#ffd9a0', { transparent: true, opacity: 0.12, depthWrite: false }), BULBS.length); g.add(glows);

  const M = V(0, MY + MH / 2, 0);
  const dir = V(-2.05, 0.12, 5.5).normalize();
  const FRAME_H = 2.9;                                   // the height held in frame at the mirror while the room stretches
  const col = new THREE.Color(), cw = new THREE.Color('#2a1d22'), cf = new THREE.Color('#1a1214'), cc = new THREE.Color('#140e10');
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      // bulbs: each flickers out on its kick (two stutters, then dark); lit ones dip on the snare
      const sn = envOf(snares, t, 0.09);
      let lit = 0;
      bulbs.forEach((b, i) => {
        const d = t - dieAt[i];
        const on = d < 0 ? 1 : d < 0.06 ? 0 : d < 0.1 ? 1 : d < 0.2 ? 0 : d < 0.23 ? 0.7 : 0;
        b.material = on > 0.5 ? bulbOn : bulbOff;
        lit += on;
        const s = on > 0.5 ? (1 - 0.35 * sn) * (0.9 + 0.1 * Math.sin(t * 40 + i)) : 0.001;
        glows.put(i, BULBS[i][0], BULBS[i][1], 0.07, 0, 0, 0, 0.2 * s);
      });
      glows.done();
      const L = lit / BULBS.length;                       // how much of the room the bulbs still light
      // the door opens a crack, then wider when the fan is there; its light spills along the floor
      const dp = smooth(doorAt, doorAt + 0.6, t) * 0.45 + smooth(stepAt[0], stepAt[0] + 1.2, t) * 0.5;
      const glowK = 0.25 + 0.75 * L;
      wallM.color.copy(cw).multiplyScalar(glowK * out); floorM.color.copy(cf).multiplyScalar((0.35 + 0.65 * L) * out); ceilM.color.copy(cc).multiplyScalar(glowK * out);
      spillM.opacity = 0.16 * dp * out;
      hallM.color.set('#fff0d2').multiplyScalar(out);
      const hd = since(kicks, t), kk = t < hush ? Math.exp(-hd / 0.12) : 0;
      for (const R of rooms) {
        R.hinge.rotation.y = -dp * 1.1;
        const sl = 1.4 + dp * 3.2;
        R.spill.scale.set(0.9 + dp * 0.6, sl, 1); R.spill.position.set(3.3 - dp * 0.3, 0.01, DEEP - sl / 2);
        // the name is piped in over two bars, a stroke at a time
        const np = clamp((t - B(3)) / (B(5) - B(3)));
        const n = R.name.geometry.index.count;
        R.name.geometry.setDrawRange(0, Math.floor(n * easeInOut(np) / 3) * 3);
        R.flames.forEach((f, i) => { const h = envOf(hats, t, 0.06); f.scale.set(1, 1 + 0.5 * Math.sin(t * 17 + i * 2) * (0.4 + h) - (t > hush ? 0.3 : 0), 1); });
        // gifts drop onto the pile, one per kick, bounce and settle
        R.gifts.forEach(({ o, x, y, z, i }) => {
          const d = t - giftAt[i];
          if (d < -0.22) { o.visible = false; return; }
          o.visible = true;
          let yy = y, sy = 1;
          if (d < 0) yy = y + (d / 0.22) * (d / 0.22) * 1.6;
          else { yy = y + Math.abs(Math.sin(d * 11)) * 0.12 * Math.exp(-d * 8); sy = 1 - 0.18 * Math.exp(-d / 0.05); }
          o.position.y = yy; o.scale.set(1 + (1 - sy) * 0.5, sy, 1 + (1 - sy) * 0.5);
        });
      }
      // the fan, in the mirror only: a jump-cut one step nearer at each bar line; still; the head tilts in the hush
      const F = mirror.fan;
      const st = lastIndex(stepAt, t);
      F.visible = st >= 0;
      if (st >= 0) {
        const k = easeOut(Math.min(STEPS, st) / STEPS);
        F.position.lerpVectors(P0, P1, k);
        const settle = spring(t - stepAt[Math.min(st, STEPS)], 30, 9) * 0.03;
        F.position.y = settle;
        F.rotation.y = lerp(0.45, 0.05, k);
        F.userData.head.rotation.z = 0.28 * smooth(hush, hush + 3, t);
        F.userData.head.position.x = -0.05 * smooth(hush, hush + 3, t);
      }
      // camera: a dolly zoom on the mirror, the push quickening in the hush; a heartbeat nudge on each kick
      const D = 6.6 - 1.5 * easeInOut(clamp((t - span.t0) / Math.max(1, hush - span.t0))) - 1.4 * easeIn(clamp((t - hush) / Math.max(1, span.t1 - hush))) - 0.04 * kk;
      const fov = 2 * Math.atan(FRAME_H / 2 / D) * 180 / Math.PI;
      const pos = M.clone().addScaledVector(dir, D);
      pos.y += 0.05 * Math.sin(t * 0.7);
      ctx.cam.want(pos, M.clone().add(V(0.05, -0.08, 0)), fov, 12);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(0.2, 2.4 + L * 0.4, 1.4 + (1 - L) * 3);
      ctx.bg = new THREE.Color('#050304');
      g.visible = out > 0.01;
    },
    dispose() { nameGeo.dispose(); [wallM, floorM, ceilM, hallM, spillM, icingM].forEach(m => m.dispose()); },
  };
}

// ---------------------------------------------------------------- 3. one column, alone on an empty stage; the rows recede
function column(ctx, span) {
  // motion: hoist and drop (each drum hangs on an unseen hoist through the beat before, then is let fall onto the column on the kick) while the rows topple away backward
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const stage = looks.mesh(geo.rbox(10, 0.6, 5, 0.04), looks.at(3)); stage.position.set(0, -0.3, -1); g.add(stage);
  const kicks = hits(beat, 'kick', span.t0 - 0.05, span.t1);
  const snares = hits(beat, 'snare', span.t0, span.t1);
  // the column: five drums, one set down per kick, then the capital
  const drums = [];
  for (let i = 0; i < 5; i++) { const d = looks.mesh(geo.cyl(0.52, 0.55, 0.72, 40), looks.signature); g.add(d); drums.push(d); }
  const cap = looks.mesh(geo.box(1.4, 0.24, 1.4), looks.signature); g.add(cap);
  const base = looks.mesh(geo.box(1.4, 0.2, 1.4), looks.signature); base.position.y = 0.1; g.add(base);
  const dust = burst(geo.sphere(0.08, 6), glowMat(looks, '#c9c0b0', 0.5), 12, 2); g.add(dust);
  // the rows: a whole hall, leaving one row per snare
  const ROWS = 12, PS = 8;
  const seats = hall(ROWS, PS, 3.2);
  const sg = seatGeo();
  const seatI = inst(sg, looks.mat(looks.at(5)), seats.length); g.add(seatI);
  const floor = new THREE.Mesh(geo.box(40, 0.1, 60), looks.basic('#09080c')); floor.position.set(0, -0.65, 28); g.add(floor);
  const drumAt = i => kicks[i] ?? span.t0 + i * 0.5;
  const capAt = drumAt(4) + 0.3;
  const land = [0, 1, 2, 3, 4].map(drumAt).concat([capAt]);
  return {
    group: g,
    update(t, info) {
      const out = 1 - gone(info.out);
      // each drum is lowered into view over the beat before (the wind-up), then drops and squashes
      drums.forEach((d, i) => {
        const at = drumAt(i), dt = t - at, lead = beat.spb * 0.9;
        d.visible = dt > -lead;
        const hover = dt < 0 ? 3.2 - 1.6 * easeOut(clamp((dt + lead) / lead)) : 0;
        const fall = dt >= 0 && dt < 0.12 ? (1 - dt / 0.12) * (1 - dt / 0.12) * 1.6 : 0;
        d.position.y = 0.2 + 0.36 + i * 0.72 + (dt < 0 ? hover : fall);
        const sq = dt >= 0.12 ? spring(dt - 0.12, 26, 7) : 0;
        d.scale.set(1 + 0.12 * Math.max(0, sq), 1 - 0.18 * sq, 1 + 0.12 * Math.max(0, sq));
      });
      const cp = clamp((t - capAt) / 0.25);
      cap.visible = cp > 0; cap.position.y = 0.2 + 5 * 0.72 + 0.12 + (1 - easeIn(cp)) * 3;
      cap.scale.set(1, 1 - 0.3 * spring(t - capAt - 0.25, 26, 7), 1);
      dust.burst(t, land, (j, O) => O.set(0, j < 5 ? 0.2 + j * 0.72 : 3.8, 0), { life: 0.5, speed: 2.2, grav: 1, flat: true, size: 1.4 });
      // the rows peel away: each one tips back as it goes, falling into the dark
      seats.forEach((s, i) => {
        const at = snares[Math.min(snares.length - 1, s.r * 2 - (s.r > 5 ? s.r - 5 : 0))] ?? span.t1;
        const p = easeIn(clamp((t - at) / 1.5));
        const sc = Math.max(0.001, (1 - p * 0.6) * out);
        seatI.put(i, s.x * (1 + p * 0.5), s.y - p * 6, s.z + p * (24 + s.r * 2), -p * 1.4, Math.PI, 0, sc);
      });
      seatI.done();
      g.scale.setScalar(Math.max(0.001, out));
      g.position.y = -gone(info.out) * 6;          // the column sinks through the stage as the chorus returns
      const k = info.u, kd = since(kicks, t), roll = smooth(snares[0] ?? span.t1, span.t1, t);
      const pos = V(lerp(6.5, 7.5, k), lerp(3.0, 3.6, k), lerp(-4.5, -5.5, k)).lerp(V(-0.8, 1.6, 4), 0.06 * Math.exp(-kd / 0.08)).add(shakeV(t, 0.07 * roll));
      ctx.cam.want(pos, V(-0.8, 1.6, 4), 46, 5);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(1.5, 6 + 2 * Math.exp(-kd / 0.1), -2.5);
      ctx.bg = new THREE.Color('#0b0a0f').lerp(new THREE.Color('#2a2520'), 0.4 * Math.exp(-kd / 0.12));
    },
    dispose() { sg.dispose(); },
  };
}

// ---------------------------------------------------------------- 4. outro: the flight. On the dragon's back, high and fast; and the fan's jet beside us the whole way
// "I could ride on the back of a dragon, and there you are, front row": the private jet overtakes the tour bus,
// then slides into formation off our wing and holds there, smooth and effortless, lit cabin windows, while we
// beat and bank. However we turn it keeps the same distance: never nearer, never gone.
// Pairs: effort (the wingbeat in the camera) / ease (the jet glides), the bus crawling below / the jet overhead,
// cold moonlit cloud tops / warm town glow on the bellies under them.
function flight(ctx, span) {
  // motion: wingbeat glide (a hard downstroke on every other beat and a slow lift; banking every 8 bars; speed lines streaming past) with the jet riding in formation
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.cyl(380, 380, 0.1, 64), looks.basic('#07080c')); ground.position.y = -0.1; g.add(ground);
  // the hall: rows of dark seats, open to the sky; the front-row seat still gold
  const seats = hall(10, 8);
  const sg = seatGeo();
  const seatI = inst(sg, looks.mat(looks.at(5)), seats.length); g.add(seatI);
  const front = seats.find(s => s.r === 0 && s.side === 1 && s.j === 1);
  seats.forEach((s, i) => seatI.put(i, s.x, s.y, s.z, 0, Math.PI, 0, s === front ? 0.001 : 1));
  seatI.done();
  const seat = looks.mesh(sg, looks.signature); seat.rotation.y = Math.PI; seat.position.set(front.x, front.y, front.z); g.add(seat);
  // towns below: tiny scattered lights
  const NT = 4000, R = rng(91);
  const tmat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const towns = inst(geo.box(0.5, 0.3, 0.5), tmat, NT);
  const col = new THREE.Color();
  const centres = Array.from({ length: 36 }, () => { const a = R() * Math.PI * 2, d = 30 + Math.sqrt(R()) * 230; return [Math.cos(a) * d, Math.sin(a) * d, 3 + R() * 9]; });
  for (let i = 0; i < NT; i++) {
    const [cx, cz, s] = centres[i % centres.length];
    const u = R(), v = R(), rr = s * Math.sqrt(-2 * Math.log(u + 1e-6)), aa = v * Math.PI * 2;
    towns.put(i, cx + Math.cos(aa) * rr, 0.15, cz + Math.sin(aa) * rr, 0, R() * 3, 0, 0.6 + R() * 0.8);
    col.setHSL(0.09 + R() * 0.05, 0.7, 0.35 + R() * 0.3); if (R() < 0.15) col.setHSL(0.6, 0.4, 0.5);
    towns.setColorAt(i, col);
  }
  towns.done(); g.add(towns);

  const kicks = hits(beat, 'kick', span.t0, span.t1);
  const bars = barTimes(beat, span.t0, span.t1);
  const bank = tt => { const b = beat.bar(tt) - beat.bar(span.t0); return 0.35 * Math.sin(Math.floor(b / 8) * 2.1) * smooth(0, 1, (b % 8) / 2); };
  const path = k => {
    const u = clamp(k / (span.t1 - span.t0));
    const d = 3 + 175 * Math.pow(smooth(0, 1, u), 1.3), y = 1.8 + 85 * smooth(0, 0.75, u);
    const a = 0.25 + u * 2.6 + bank(span.t0 + k);
    return V(front.x + Math.sin(a) * d, y, front.z + Math.cos(a) * d);
  };
  const frameAt = k => {
    const p = path(k), ahead = path(k + 0.4).sub(p);
    const fwd = ahead.lengthSq() > 1e-6 ? ahead.clone().normalize() : V(0, 0, -1);
    const right = V().crossVectors(fwd, V(0, 1, 0)).normalize();
    return { p, fwd, right, speed: ahead.length() / 0.4 };
  };

  // the road out of town and the tour bus on it, crawling
  const roadDir = frameAt(4).fwd.clone().setY(0).normalize(), roadSide = V(roadDir.z, 0, -roadDir.x);
  const roadO = V(front.x, 0, front.z).addScaledVector(roadSide, 9).addScaledVector(roadDir, -30);
  const road = new THREE.Mesh(geo.box(3.2, 0.05, 420), looks.basic('#121318')); road.position.copy(roadO).addScaledVector(roadDir, 210); road.position.y = 0.03;
  road.rotation.y = Math.atan2(roadDir.x, roadDir.z); g.add(road);
  const NDash = 140;
  const dashes = inst(geo.box(0.12, 0.06, 1.2), looks.basic('#6d6a5a'), NDash); g.add(dashes);
  for (let i = 0; i < NDash; i++) { const q = roadO.clone().addScaledVector(roadDir, i * 3); dashes.put(i, q.x, 0.06, q.z, 0, road.rotation.y, 0, 1); }
  dashes.done();
  const bus = new THREE.Group(); g.add(bus);
  const busBody = looks.mesh(geo.rbox(2.4, 2.6, 10, 0.25), looks.at(3)); busBody.position.y = 1.5; bus.add(busBody);
  const busWin = inst(geo.box(0.05, 0.5, 0.9), looks.basic('#8fa4c8'), 16); bus.add(busWin);
  for (let i = 0; i < 16; i++) { const s = i < 8 ? -1 : 1; busWin.put(i, s * 1.22, 2.1, -3.8 + (i % 8) * 1.1, 0, 0, 0, 1); }
  busWin.done();
  const heads = inst(geo.sphere(0.22, 10), looks.basic('#fff6d8'), 4); bus.add(heads);
  [[-0.8, 0.7, 5.02], [0.8, 0.7, 5.02], [-0.8, 0.7, -5.02], [0.8, 0.7, -5.02]].forEach(([x, y, z], i) => heads.put(i, x, y, z, 0, 0, 0, 1));
  heads.done();
  const beamM = looks.basic('#fff2c8', { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  const busBeam = new THREE.Mesh(geo.cone(2.2, 14, 20, true), beamM); busBeam.rotation.x = -Math.PI / 2; busBeam.position.set(0, 0.8, 12); bus.add(busBeam);
  bus.rotation.y = Math.atan2(roadDir.x, roadDir.z);
  const busAt = t => roadO.clone().addScaledVector(roadDir, 26 + (t - span.t0) * 7);

  // the jet: black and gold, long and low, a row of warm windows; nav lights blink on the beat
  const J0 = makeJet(looks), { jet, navR, navG, strobe, cabinGlow } = J0; g.add(jet);
  const enterT = beat.barTime(Math.ceil(beat.bar(span.t0)) + 2);
  const jetQ = new THREE.Quaternion(), jetM = new THREE.Matrix4();

  // clouds: moonlit cumulus heaps, and mammatus bellies lit from below by the towns (gallery Cloud surfaces)
  const cumulus = looks.tuned('cumulus-billow', { uSun: '#aebce0', uShade: '#3a4369', uSky: '#111828', uScale: 0.3, uCover: 1.0, uLining: 1.6, uDepth: 0.45, uDrift: 0.5 });
  const pouches = looks.tuned('mammatus-pouch', { uGlow: '#9a6a52', uShade: '#1c1830', uSky: '#101627', uScale: 0.14, uPlump: 0.6, uLining: 0.7, uDrift: 0.3 });
  // a heap: many small billows, piled higher in the middle, flat underneath
  const heapGeo = (seed, n) => {
    const r = rng(seed), parts = [], w = 4 + n * 0.9;
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * w * 2, z = (r() - 0.5) * w, mid = 1 - Math.min(1, Math.abs(x) / w);
      const rad = 1.6 + r() * 2.2 + mid * 2.2, sp = new THREE.SphereGeometry(rad, 24, 14);
      sp.translate(x, rad * 0.35 + mid * 2.5 + r() * 1.2, z);
      parts.push(sp);
    }
    const gm = mergeGeometries(parts); parts.forEach(p => p.dispose()); return gm;
  };
  // never fly through a cloud (it looks wrong up close): push each one sideways until the whole path, camera
  // and the jet beside it, keeps clear of it
  const pathPts = []; for (let k = 0; k <= span.t1 - span.t0; k += 0.25) { const f = frameAt(k); pathPts.push(f.p, f.p.clone().addScaledVector(f.right, 13)); }
  const keepClear = (m, rx, ry) => {
    for (let it = 0; it < 40; it++) {
      let worst = null, wd = 1;
      for (const q of pathPts) {
        if (Math.abs(q.y - m.position.y) > ry + 10) continue;
        const d = Math.hypot(q.x - m.position.x, q.z - m.position.z) / (rx + 14);
        if (d < wd) { wd = d; worst = q; }
      }
      if (!worst) return;
      const dx = m.position.x - worst.x, dz = m.position.z - worst.z, l = Math.hypot(dx, dz) || 1;
      m.position.x += dx / l * 8; m.position.z += dz / l * 8;
    }
  };
  const clouds = [];
  for (let c = 0; c < 18; c++) {
    const k = 4 + c * 2.5, f = frameAt(k), side = (c % 2 ? 1 : -1) * (42 + hash(c * 3.7) * 40);
    const m = new THREE.Mesh(heapGeo(31 + c, 12 + (c % 5) * 2), cumulus);
    m.position.copy(f.p).addScaledVector(f.right, side).add(V(0, (hash(c * 1.3) - 0.6) * 16, 0)).addScaledVector(f.fwd, 30 + hash(c * 5.1) * 25);
    m.rotation.y = hash(c * 9.1) * 6.28;
    m.geometry.computeBoundingSphere();
    keepClear(m, m.geometry.boundingSphere.radius, 9);
    g.add(m); clouds.push(m);
  }
  // the deck: one thin layer we punch up through; underneath, hanging pouches catch the towns' orange glow; on top, moonlit billows
  const deckTop = looks.tuned('cumulus-billow', { uSun: '#93a1c8', uShade: '#30385a', uSky: '#111828', uScale: 0.1, uCover: 1.0, uLining: 1.0, uDepth: 0.6, uDrift: 0.3 });
  for (let c = 0; c < 6; c++) {
    const sx = 70 + hash(c) * 40, sz = 50 + hash(c * 2.2) * 30, f = frameAt(10 + c * 7);
    const at = V(f.p.x + (hash(c * 4.4) - 0.5) * 60, 34 + (hash(c * 8.8) - 0.5) * 3, f.p.z + (hash(c * 6.6) - 0.5) * 60);
    const probe = { position: at }; keepClear(probe, Math.max(sx, sz), 5);
    for (const [top, mat] of [[true, deckTop], [false, pouches]]) {
      const gm = new THREE.SphereGeometry(1, 64, 16, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2); gm.scale(sx, top ? 2.5 : 4, sz);
      const m = new THREE.Mesh(gm, mat); m.position.copy(at); g.add(m); clouds.push(m);
    }
  }

  // speed lines: thin streaks around the camera, streaming back
  const NL = 50;
  const lines = inst(geo.box(0.03, 0.03, 1), glowMat(looks, '#c8d4ff', 0.35), NL); g.add(lines);
  const look = V(), Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), Z = V(0, 0, 1);
  return {
    group: g,
    update(t, info) {
      const k = info.k, out = 1 - gone(info.out);
      const F0 = frameAt(k), p = F0.p, fwd = F0.fwd, speed = F0.speed;
      const lookDir = fwd.clone(); lookDir.y -= 0.25; lookDir.normalize();
      // wingbeat: a stroke every two beats; down hard on the beat, a slow lift between
      const ph = (beat.beat(t) / 2) % 1;
      const stroke = ph < 0.3 ? -Math.sin(ph / 0.3 * Math.PI / 2) : -Math.cos((ph - 0.3) / 0.7 * Math.PI / 2);
      const amp = (0.2 + Math.min(2.2, p.distanceTo(V(front.x, 0, front.z)) * 0.014)) * smooth(span.t0, span.t0 + 3, t);
      const cam = p.clone(); cam.y += stroke * amp + amp * 0.5;
      // the jet: overtakes from behind and below, then holds formation off the right wing, smooth as glass
      const e = smooth(enterT - beat.spb * 6, enterT + beat.spb * 6, t);
      const ahead = lerp(-70, 6, e), lateral = lerp(4, 13, e), lift = lerp(-6, 2.2, e) + Math.sin(t * 0.6) * 0.5;
      const J = p.clone().addScaledVector(F0.right, lateral).addScaledVector(fwd, ahead).add(V(0, lift, 0));
      jet.visible = t > enterT - beat.spb * 8;
      jet.position.copy(J);
      jetM.lookAt(V(0, 0, 0), fwd.clone().multiplyScalar(-1), V(0, 1, 0)); jetQ.setFromRotationMatrix(jetM);
      jet.quaternion.copy(jetQ); jet.rotateZ(-bank(t) * 0.6 + (1 - e) * 0.5);
      const bb = beat.beat(t) % 1;
      navR.visible = navG.visible = bb < 0.5;
      strobe.visible = (beat.beat(t) % 2) < 0.08;
      jet.scale.setScalar(Math.max(0.001, out));
      const S = V(front.x, front.y + 0.6, front.z);
      const aim = S.clone().sub(cam).normalize().lerp(J.clone().sub(cam).normalize(), smooth(0.5, 0.9, e)).normalize();
      look.copy(keepInFrame(lookDir, aim, 0.45));
      const tgt = cam.clone().addScaledVector(look, 20); tgt.y += stroke * amp * 0.6;
      ctx.cam.want(cam, tgt, lerp(48, 58, clamp(info.u * 2)) + Math.min(6, speed * 0.4) * (ph < 0.3 ? 1 : 0.5), 9);
      if (info.k < 0.05) ctx.cam.cut();
      // the bus, far below, keeps crawling on
      bus.position.copy(busAt(t));
      // speed lines stream past, longer the faster we go
      Q.setFromUnitVectors(Z, fwd);
      const len = clamp(speed / 6, 0.2, 6);
      for (let i = 0; i < NL; i++) {
        const ph2 = (t * (1.5 + hash(i) * 1.5) + hash(i * 3.3)) % 1;
        const off = V((hash(i * 5.1) - 0.5) * 16, (hash(i * 7.7) - 0.5) * 9, 0).applyQuaternion(Q);
        const at = cam.clone().add(off).addScaledVector(fwd, 25 - ph2 * 40);
        Mx.compose(at, Q, V(1, 1, len * (speed > 2 ? 1 : 0.001)));
        lines.setMatrixAt(i, Mx);
      }
      lines.instanceMatrix.needsUpdate = true;
      const bp = envOf(bars.filter((_, i) => i % 8 === 0), t, 0.6);
      cabinGlow.scale.set(1.4, 1.0, 3.6).multiplyScalar(1 + 0.15 * bp);
      g.scale.setScalar(Math.max(0.001, out));
      ctx.light.set(cam.x - 40, cam.y + 60, cam.z + 20);
      ctx.bg = new THREE.Color('#07080d').lerp(new THREE.Color('#121a2e'), smooth(10, 80, cam.y)).lerp(new THREE.Color('#1e2236'), bp * 0.4);
    },
    dispose() { sg.dispose(); tmat.dispose(); J0.dispose(); clouds.forEach(m => m.geometry.dispose()); },
  };
}

// ---------------------------------------------------------------- Turn: three voices braided close, the crowd singing it back in the rain
function braid(ctx, span) {
  // motion: three-strand plait (the strands cross over and under as they slide; glints where they cross; the plait cinches every 4 bars)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -0.5, -7);
  // the stretch scene that overlaps the Turn's start keeps the stage until it ends
  const over = song.stretches.find(s => s.t0 <= span.t0 && s.t1 > span.t0);
  const start = over ? over.t1 : span.t0;
  const L = 64, F = 0.5, A = 1.0, B = 0.55;
  const strand = (i, x) => { const s = x * F + i / 3 * Math.PI * 2; return V(x, A * Math.sin(s), B * Math.sin(2 * s)); };
  const strands = [0, 1, 2].map(i => {
    const pts = [];
    for (let j = 0; j <= 400; j++) pts.push(strand(i, -L / 2 + j / 400 * L));
    const gm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.13, 10, false);
    const m = looks.mesh(gm, looks.at([0, 1, 4][i])); g.add(m);
    return m;
  });
  // where two strands cross (same height): every third of a period
  const period = Math.PI * 2 / F;
  const crossX = [];
  for (let x = -L / 2; x < L / 2; x += period / 6) crossX.push(x + period / 12);
  const glints = inst(geo.ico(0.09, 0), looks.basic('#fff0c8'), crossX.length); g.add(glints);
  const NR = 700;
  const rain = inst(geo.box(0.016, 0.6, 0.016), looks.basic('#8e9bba', { transparent: true, opacity: 0.5, depthWrite: false }), NR);
  const drops = Array.from({ length: NR }, (_, i) => ({ x: (hash(i * 1.7) - 0.5) * 34, z: -1 - hash(i * 3.1) * 9, o: hash(i * 5.3) * 14, v: 8 + hash(i * 2.2) * 4 }));
  g.add(rain);
  const drawFrac = (m, f) => { for (const o of [m, ...m.children.filter(c => c.userData.hull)]) { const gm = o.geometry, n = gm.index ? gm.index.count : gm.attributes.position.count; gm.setDrawRange(0, Math.floor(n * clamp(f) / 3) * 3); } };
  return {
    group: g,
    update(t, info) {
      const on = clamp((t - start) / 2.5), leave = gone(info.out), q = ctx.quiet;
      g.visible = t >= start;
      strands.forEach(m => drawFrac(m, easeOut(on)));
      const slide = -((t * 0.7) % period);
      const bf = beat.bar(t), bb = bf % 1, swell = 1 + 0.18 * Math.sin(bb * Math.PI);
      const cinch = Math.floor(bf) % 4 === 3 ? 1 - 0.3 * Math.sin(bb * Math.PI) : 1;     // every 4th bar the plait pulls tight
      const sY = Math.max(0.001, swell * cinch * (1 - 0.65 * q) * (1 - leave)), sZ = Math.max(0.001, cinch * (1 - 0.65 * q) * (1 - leave));
      strands.forEach(m => { m.position.x = slide; m.scale.set(1, sY, sZ); });
      // glints at the crossings, flaring on the beat, only where the plait is drawn
      const drawnTo = -L / 2 + L * easeOut(on);
      const bph = beat.beat(t) % 1;
      crossX.forEach((x, i) => {
        const wx = x + slide;
        if (x > drawnTo || Math.abs(wx) > 14) { glints.hide(i); return; }
        const ps = [0, 1, 2].map(j => strand(j, x));
        let best = [0, 1], bd = 9;
        for (const [a2, b2] of [[0, 1], [1, 2], [0, 2]]) { const dd = Math.abs(ps[a2].y - ps[b2].y); if (dd < bd) { bd = dd; best = [a2, b2]; } }
        const p = ps[best[0]].clone().add(ps[best[1]]).multiplyScalar(0.5), y = p.y;
        const fl = Math.exp(-bph / 0.15) * (i % 2 === Math.floor(beat.beat(t)) % 2 ? 1 : 0.3);
        glints.put(i, wx, y * sY, p.z * sZ, t * 2, t, 0, Math.max(0.001, (0.6 + 1.4 * fl) * (1 - 0.65 * q) * (1 - leave)));
      });
      glints.done();
      for (let i = 0; i < NR; i++) {
        const d = drops[i];
        if (!g.visible || i / NR > 1 - 0.75 * q) { rain.hide(i); continue; }
        rain.put(i, d.x, 7 - ((t * d.v + d.o) % 14), d.z, 0, 0, 0, 1);
      }
      rain.done();
      if (t >= start) {
        ctx.bg = new THREE.Color('#0d1018');
        ctx.light.set(Math.sin(t * 0.2) * 6, 4, 3);
        ctx.lyricStyle.ripple = true;          // the crowd sings each line back, letter after letter
      }
    },
  };
}

// ---------------------------------------------------------------- Bed: the rows of seats behind the singing
function lineModes(song, turn) {
  const norm = s => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
  const count = new Map();
  for (const ln of song.lines) count.set(norm(ln.text), (count.get(norm(ln.text)) || 0) + 1);
  const modes = song.lines.map(ln => (turn && ln.t >= turn[0] - 0.01 && ln.t < turn[1]) ? 'turn' : count.get(norm(ln.text)) > 1 ? 'hook' : 'verse');
  for (let L = 1; L < modes.length; L++) {
    if (modes[L] !== 'hook' || modes[L - 1] === 'hook') continue;
    for (const P of [L - 1, L - 2]) if (P >= 0 && modes[P] === 'verse' && !song.stretches.some(s => s.before === P + 1)) modes[P] = 'pre'; else break;
  }
  return modes;
}
function bedState(ctx, modes) {
  const song = ctx.song, lt = song.lines.map(l => l.t);
  return t => {
    const w = { verse: 0, pre: 0, hook: 0 };
    let aside = 0;
    for (let k = 0; k < 6; k++) {
      const tt = t - k * 0.08;
      const L = lastIndex(lt, tt), m = L < 0 ? null : modes[L];
      if (m in w) w[m] += 1 / 6;
      const inSt = song.stretches.some(s => tt >= s.t0 - 0.15 && tt < s.t1 + 0.2);
      const inTurn = ctx.turn && tt >= ctx.turn[0] - 0.3 && tt < ctx.turn[1] + 0.6;
      if (inSt || inTurn || m === null || m === 'turn') aside += 1 / 6;
    }
    return { w, aside: smooth(0, 1, aside), line: lastIndex(lt, t) };
  };
}
function tide(ctx, span, gate = null) {
  // motion: sea swell → staircase rise → ripple from the centre (verse: the rows rise and fall like a slow sea; build: they step up toward the lit seat word by word; chorus: each kick ripples out from the lit seat, rings going out)
  const { looks, beat, song } = ctx;
  const g = new THREE.Group(); g.position.set(0, -3.2, -11);
  const state = bedState(ctx, lineModes(song, ctx.turn));
  const ROWS = 5, PER = 16;
  const sg = seatGeo();
  const seatI = inst(sg, looks.mat(looks.at(5)), ROWS * PER); g.add(seatI);
  const lit = looks.mesh(sg, looks.signature); g.add(lit);
  const fanT = sitter(gm => new THREE.Mesh(gm, looks.basic('#050407'))); g.add(fanT);   // already sitting in it
  const halo = new THREE.Mesh(geo.sphere(1, 20), looks.basic('#ffd88a', { transparent: true, opacity: 0.18, depthWrite: false })); g.add(halo);
  const kicks = ctx.beat.ev.kick || [];
  return {
    group: g,
    update(t) {
      const S = state(t), { verse: wv, pre: wp, hook: wh } = S.w;
      const show = (1 - S.aside) * (1 - 0.85 * ctx.quiet) * (gate ? gate(t) : 1);
      g.visible = show > 0.002;
      if (!g.visible) return;
      const ln = song.lines[Math.max(0, S.line)];
      const lineK = ln ? clamp((t - ln.t) / Math.max(0.5, (ln.end ?? ln.t + 3) - ln.t)) : 0;
      const kd = since(kicks, t);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < PER; c++) {
        const i = r * PER + c, x0 = (c - (PER - 1) / 2) * 1.1, z = r * 1.3;
        const ySwell = 0.35 * Math.sin(x0 * 0.45 + t * 1.1 + r * 0.8);
        const yClimb = r * 0.55 * easeOut(lineK) + 0.1 * spring(t - (ln ? ln.t : 0) - c * 0.02, 20, 6);
        const dist = Math.hypot(x0, z);
        const yBeat = 0.4 * Math.max(0, spring(kd - dist * 0.03, 18, 6));
        const y = ySwell * wv + yClimb * wp + yBeat * wh + r * 0.6;
        const x = x0 * (1 - 0.25 * wp * lineK);
        const sparse = (c + r) % 2 ? wv : 0;                                // the verse leaves half the seats empty
        const s = Math.max(0.001, show * (1 - sparse) * (0.8 + 0.2 * (1 - wv)));
        seatI.put(i, x, y, -z, 0, 0, 0, s, s * (1 - 0.15 * wh * Math.exp(-kd / 0.08)), s);
      }
      seatI.done();
      const ls = Math.max(0.001, show * (0.3 + 0.7 * Math.max(wp * lineK, wh)));
      lit.position.set(0, 0.1 * Math.max(0, spring(kd, 18, 6)) * wh - 0.4, 1.4);
      lit.scale.set(ls, ls * (1 - 0.2 * wh * Math.exp(-kd / 0.08)), ls);
      fanT.position.copy(lit.position); fanT.scale.setScalar(ls);
      halo.position.set(0, 0.5, 1.4);
      halo.scale.setScalar(Math.max(0.001, ls * 0.9));
    },
    dispose() { sg.dispose(); },
  };
}

// ---------------------------------------------------------------- Bed: a scene for each passage of the singing
// Each passage of lines gets its own small scene behind the words, low and dark so the words stay on top:
//   L0-1  the rows, the bought front row, the fan already in it (the tide bed)
//   L2-3  the warehouse and the lit mansion two streets away; the route between them traces itself in
//   L4-5  the back door, then the jet roaring overhead past the tour bus to the next town
//   L6-9 / L16-19 / L24-27  the dancing crowd, the one still face; last time, every face lit but theirs
//   L10-11 the backstage corridor, its lamps coming on toward us word by word
//   L12-13 the cake, her name piped in before it's sung
//   L14-15 the gifts, and the dragon's shadow coiled round them, tightening; an eye-glint that never closes
// The Turn keeps its own layer (braid); stretches push all of this aside.
function lyricbed(ctx, span) {
  // motion: passage by passage (route tracing, fly-over, crowd jump-and-wave, conveyor approach, piping, coiling); each line range has its own
  const { looks, beat, song } = ctx;
  const g = new THREE.Group();
  const state = bedState(ctx, lineModes(song, ctx.turn));
  const L = song.lines, W = song.words;
  const win = (a, b) => [L[a].t, L[b].end ?? L[b].t + 3];
  const weightIn = ([a, b], t) => smooth(a - 0.45, a - 0.05, t) * (1 - smooth(b + 0.2, b + 0.7, t));
  const wordsSung = (line, t) => { let n = 0; for (let i = L[line].w0; i <= L[line].w1; i++) if (W[i].t <= t) n++; return n; };
  const lineK = (line, t) => clamp((t - L[line].t) / Math.max(0.5, (L[line].end ?? L[line].t + 3) - L[line].t));
  const kicks = beat.ev.kick || [], hats = beat.ev.hat || [], snares = beat.ev.snare || [];
  const parts = [];
  const part = (wins, build) => { const grp = new THREE.Group(); g.add(grp); const p = { wins, grp, ...build(grp) }; parts.push(p); return p; };
  const fade = (grp, w, base) => { grp.visible = w > 0.002; grp.scale.setScalar(Math.max(0.001, easeOut(w))); grp.position.copy(base).add(V(0, -(1 - w) * 1.5, 0)); };
  const darkM = looks.basic('#040304'), goldM = looks.basic('#e9c56b'), warmM = looks.basic('#ffdca0');

  // L0-1: the tide rows, gated to the first two lines
  const tideBed = tide(ctx, span, t => weightIn(win(0, 1), t));
  g.add(tideBed.group);

  // L2-3: map of the neighbourhood, tilted up toward us
  const house = part([win(2, 3)], grp => {
    const base = V(0, -5.2, -20); grp.rotation.x = 0.62;
    const ground = new THREE.Mesh(geo.box(44, 0.1, 26), looks.basic('#0a0a0e')); grp.add(ground);
    const streetM = looks.basic('#17161d');
    for (const z of [-7, 0, 7]) { const st = new THREE.Mesh(geo.box(44, 0.12, 1.6), streetM); st.position.z = z; grp.add(st); }
    for (const x of [-14, -5, 5, 14]) { const st = new THREE.Mesh(geo.box(1.6, 0.12, 26), streetM); st.position.x = x; grp.add(st); }
    const lamps = inst(geo.sphere(0.16, 8), warmM, 28); grp.add(lamps);
    for (let i = 0; i < 28; i++) { const z = [-7, 0, 7][i % 3], x = -20 + Math.floor(i / 3) * 4.6; lamps.put(i, x, 0.4, z + 1.1, 0, 0, 0, 1); }
    lamps.done();
    // the warehouse: long, dark, a sawtooth roof, one loading door lit
    const wh = new THREE.Group(); wh.position.set(-10, 0, -3.5); grp.add(wh);
    const whb = looks.mesh(geo.box(7, 2.4, 4.2), looks.at(3)); whb.position.y = 1.2; wh.add(whb);
    for (let i = 0; i < 4; i++) { const r = looks.mesh(new THREE.CylinderGeometry(0.01, 1.0, 4.2, 3, 1).rotateX(Math.PI / 2), looks.at(3)); r.position.set(-2.6 + i * 1.75, 2.75, 0); wh.add(r); }
    const dock = new THREE.Mesh(geo.plane(1.2, 1.4), looks.basic('#ffe9c0')); dock.position.set(1.8, 0.7, 2.11); wh.add(dock);
    // the house: two wings, columns, a pool, gold windows
    const hs = new THREE.Group(); hs.position.set(10, 0, 3.6); grp.add(hs);
    const main = looks.mesh(geo.rbox(5.4, 2.6, 3.2, 0.06), looks.signature); main.position.y = 1.3; hs.add(main);
    for (const sx of [-1, 1]) { const wing = looks.mesh(geo.rbox(2.4, 1.8, 2.6, 0.05), looks.signature); wing.position.set(sx * 3.7, 0.9, 0.3); hs.add(wing); }
    const roof = looks.mesh(new THREE.ConeGeometry(3.6, 1.3, 4).rotateY(Math.PI / 4), looks.at(1)); roof.scale.set(1, 1, 0.62); roof.position.y = 3.25; hs.add(roof);
    for (let i = 0; i < 4; i++) { const c = looks.mesh(geo.cyl(0.12, 0.12, 2.4, 12), looks.at(1)); c.position.set(-1.5 + i, 1.2, 1.75); hs.add(c); }
    const pool = new THREE.Mesh(geo.box(3.4, 0.05, 1.6), looks.basic('#3fd6d0')); pool.position.set(0, 0.1, -2.7); hs.add(pool);
    const NWH = 16, hwin = inst(geo.box(0.34, 0.42, 0.05), warmM, NWH); hs.add(hwin);
    const winAt = [];
    for (let i = 0; i < NWH; i++) { const row = Math.floor(i / 8), c = i % 8; winAt.push([-2.3 + c * 0.66, 0.75 + row * 1.0, 1.63]); }
    // the route from the warehouse door to the gate: along the street, two streets over, and up the drive
    const route = [V(-8.2, 0.2, -1.3), V(-8.2, 0.2, 0), V(5, 0.2, 0), V(5, 0.2, 7), V(10, 0.2, 7), V(10, 0.2, 5.4)];
    const rpts = []; for (let i = 0; i < route.length - 1; i++) for (let j = 0; j < 12; j++) rpts.push(route[i].clone().lerp(route[i + 1], j / 12));
    rpts.push(route[route.length - 1]);
    const rgeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rpts, false, 'catmullrom', 0.05), 300, 0.13, 8, false);
    const rline = new THREE.Mesh(rgeo, goldM); grp.add(rline);
    const head = new THREE.Mesh(geo.sphere(0.32, 16), warmM); grp.add(head);
    const curve = rgeo.parameters.path;
    return {
      base, dispose() { rgeo.dispose(); },
      update(t, w) {
        // gold windows: one more lit with each sung word of "I said go home. You said I'm home"; the rest flood on at "yours"
        const n2 = wordsSung(2, t), n3 = wordsSung(3, t), all = n3 >= (L[3].w1 - L[3].w0 + 1);
        const lit = all ? NWH : Math.min(NWH, n2 * 2);
        for (let i = 0; i < NWH; i++) { const on = i < lit; hwin.put(i, ...winAt[i], 0, 0, 0, on ? 1 : 0.001); }
        hwin.done();
        // the route traces itself over the second line, a lamp of light riding its head
        const k = easeInOut(lineK(3, t));
        const n = rgeo.index.count; rgeo.setDrawRange(0, Math.floor(n * k / 3) * 3);
        head.visible = k > 0.01 && k < 0.995; if (head.visible) head.position.copy(curve.getPointAt(k));
        head.scale.setScalar(1 + 0.4 * envOf(kicks, t, 0.12));
        main.position.y = 1.3 + 0.04 * envOf(kicks, t, 0.1);
      },
    };
  });

  // L4-5: the back door; then the jet overhead, past the bus, to the next town
  const getaway = part([win(4, 5)], grp => {
    const base = V(0, -2.6, -14);
    const ground = new THREE.Mesh(geo.box(80, 0.1, 160), looks.basic('#08080b')); ground.position.set(0, -0.6, -60); grp.add(ground);
    const road = new THREE.Mesh(geo.box(3.4, 0.12, 160), looks.basic('#141419')); road.position.set(3, -0.55, -60); grp.add(road);
    const dashes = inst(geo.box(0.12, 0.14, 1.2), looks.basic('#5c5a4c'), 40); grp.add(dashes);
    for (let i = 0; i < 40; i++) dashes.put(i, 3, -0.5, 6 - i * 4, 0, 0, 0, 1);
    dashes.done();
    const town = inst(geo.box(0.6, 0.4, 0.6), warmM, 60); grp.add(town);
    for (let i = 0; i < 60; i++) town.put(i, 3 + (hash(i) - 0.5) * 30, -0.3 + hash(i * 3.1) * 1.2, -140 - hash(i * 7.3) * 14, 0, 0, 0, 1 + hash(i * 2.2));
    town.done();
    const bus = new THREE.Group(); grp.add(bus);
    const bb = looks.mesh(geo.rbox(2.2, 2.3, 8, 0.25), looks.at(3)); bb.position.y = 0.65; bus.add(bb);
    const tl = inst(geo.box(0.3, 0.2, 0.05), looks.basic('#ff3b2f'), 2); bus.add(tl);
    tl.put(0, -0.8, 0.0, 4.03, 0, 0, 0, 1); tl.put(1, 0.8, 0.0, 4.03, 0, 0, 0, 1); tl.done();
    // the back door: a wall at the left, the door swings, a figure is led out between two bigger ones
    const wall = new THREE.Mesh(geo.box(9, 6, 0.3), looks.basic('#101015')); wall.position.set(-10.5, 2.4, -6); grp.add(wall);
    const doorLight = new THREE.Mesh(geo.plane(1.4, 2.4), looks.basic('#fff0d0')); doorLight.position.set(-9, 0.6, -5.84); grp.add(doorLight);
    const doorH = new THREE.Group(); doorH.position.set(-9.7, 0.6, -5.83); grp.add(doorH);
    const door = looks.mesh(geo.box(1.4, 2.4, 0.06), looks.at(3)); door.position.x = 0.7; doorH.add(door);
    const figs = [0.62, 0.48, 0.62].map((s, i) => { const f = new THREE.Group(); const b = new THREE.Mesh(geo.capsule(0.3 * s / 0.5, 1.0 * s / 0.5), darkM); b.position.y = 0.9 * s / 0.5; f.add(b); const h = new THREE.Mesh(geo.sphere(0.22 * s / 0.5, 14), darkM); h.position.y = 1.75 * s / 0.5; f.add(h); grp.add(f); return f; });
    const J0 = makeJet(looks); grp.add(J0.jet);
    return {
      base, dispose() { J0.dispose(); },
      update(t, w) {
        const [a4, b4] = win(4, 4), [a5, b5] = win(5, 5);
        // the door opens with the line, the three come out, and it shuts at its end
        const op = smooth(a4 - 0.2, a4 + 0.4, t) * (1 - smooth(b4 - 0.3, b4 + 0.3, t));
        doorH.rotation.y = -op * 1.6;
        doorLight.scale.set(Math.max(0.001, op), 1, 1);
        const walk = clamp((t - a4 - 0.3) / Math.max(1, b4 - a4));
        figs.forEach((f, i) => { f.visible = walk > 0; f.position.set(-9 + walk * 4 + (i - 1) * 0.8, -0.6, -5.4 + walk * 2.5); f.position.y = -0.6 + Math.abs(Math.sin((t - a4) * 6 + i)) * 0.05; });
        // the bus crawls toward the town; the jet comes in over our heads and beats it there
        bus.position.set(3, -0.55, -8 - (t - a4) * 2.2);
        const jk = clamp((t - a5 + 0.2) / Math.max(1.5, b5 - a5 + 0.4));
        const e = Math.pow(jk, 2.4);                          // it lingers big overhead, then is gone toward the town
        J0.jet.visible = jk > 0 && jk < 1;
        J0.jet.position.set(lerp(-2, 3, e), lerp(7.5, 3.5, e), lerp(16, -146, e));
        J0.jet.rotation.set(-0.05, Math.PI, 0.25 * Math.sin(e * Math.PI));
        J0.navR.visible = J0.navG.visible = (beat.beat(t) % 1) < 0.5;
        J0.strobe.visible = (beat.beat(t) % 2) < 0.08;
        // the town lights flare as the jet arrives; the bus is still on the road
        const arrive = smooth(0.85, 1, jk) * (1 - smooth(b5 + 0.2, b5 + 0.7, t));
        town.scale.setScalar(1 + arrive * 0.6);
      },
    };
  });

  // choruses: a raked field of heads behind the words, dancing; the one face still and lit
  const NC = 4200, ROWSC = 42, PERC = 100;
  const chor = [win(6, 9), win(16, 19), win(24, 27)];
  const crowd = part(chor, grp => {
    const base = V(0, 0, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const heads = inst(geo.sphere(0.24, 8), mat, NC); grp.add(heads);
    const BX = new Float32Array(NC), BY = new Float32Array(NC), BZ = new Float32Array(NC), BR = new Uint8Array(NC), BL = new Float32Array(NC);
    const R = rng(77), col = new THREE.Color();
    for (let i = 0; i < NC; i++) {
      const r = Math.floor(i / PERC), c = i % PERC;
      BX[i] = (c - PERC / 2 + (r % 2) * 0.5) * 0.62 + (R() - 0.5) * 0.2; BZ[i] = -9 - r * 1.1; BY[i] = -4.2 + r * 0.34 + (R() - 0.5) * 0.1; BR[i] = r; BL[i] = 0.5 + R() * 0.8;
      heads.put(i, BX[i], BY[i], BZ[i], 0, 0, 0, 1);
      heads.setColorAt(i, col.setRGB(0, 0, 0));
    }
    heads.done();
    const ONE = 6 * PERC + 61;                       // their place in the field: low, right of centre
    const P = V(BX[ONE], BY[ONE] + 0.1, BZ[ONE]);
    const one = new THREE.Mesh(geo.sphere(0.26, 20), looks.basic('#fff3d2')); one.position.copy(P); grp.add(one);
    const CALM = new Float32Array(NC);
    for (let i = 0; i < NC; i++) { const d = Math.hypot(BX[i] - P.x, BY[i] - P.y, BZ[i] - P.z); CALM[i] = i === ONE || d < 0.45 ? -1 : smooth(0.45, 1.6, d); }
    const halo = new THREE.Mesh(geo.sphere(1, 20), looks.basic('#ffd88a', { transparent: true, opacity: 0.16, depthWrite: false })); halo.position.copy(P); grp.add(halo);
    const phones = inst(geo.box(0.14, 0.24, 0.02), looks.basic('#bcd0ff'), 160); grp.add(phones);
    const ph = Array.from({ length: 160 }, (_, i) => Math.floor(hash(i * 5.7) * NC));
    // the wing's shadow sweeping over the crowd in the last chorus (dragon line): a dark band shaped like a wing edge
    const cold = new THREE.Color('#2a2c3a'), warm = new THREE.Color('#ffcf8a');
    return {
      base, dispose() { mat.dispose(); },
      update(t, w, which) {
        const last = which === 2, second = which === 1;
        const jump = new Float32Array(ROWSC);
        for (let r = 0; r < ROWSC; r++) { const dk = since(kicks, t - r * 0.02); jump[r] = dk < 0.34 ? Math.sin(Math.PI * dk / 0.34) : 0; }
        const bf = beat.bar(t), b = Math.floor(bf), bd = (bf - b) * beat.spb * 4;
        const waveOn = b % 4 === 1, wx = lerp(-34, 34, bd / (beat.spb * 4));
        const sw = Math.sin(beat.beat(t) * Math.PI) * 0.1;
        // last chorus: everyone lit warm but the one place, which is dark; at the dragon line a wing's shadow sweeps across
        const [a26] = win(26, 26), [a27] = win(27, 27);
        const shadowX = lerp(-50, 50, clamp((t - a26) / Math.max(1, a27 - a26 + 0.6)));
        const lastWarm = last ? smooth(chor[2][0] - 0.2, chor[2][0] + 1.0, t) : 0;
        const arr = heads.instanceMatrix.array, carr = heads.instanceColor.array, amp = last ? 0.36 : 0.26;
        for (let i = 0; i < NC; i++) {
          const o = i * 16, cm = CALM[i];
          if (cm < 0) { arr[o] = arr[o + 5] = arr[o + 10] = 0; arr[o + 13] = -999; continue; }
          let h = jump[BR[i]] * amp;
          if (waveOn) { const d = Math.abs(BX[i] - wx); if (d < 3) h += 0.55 * Math.cos(d / 3 * Math.PI / 2) ** 2; }
          h *= cm;
          const s2 = 1;
          arr[o] = s2; arr[o + 5] = s2 * (1 + h * 0.5); arr[o + 10] = s2;
          arr[o + 12] = BX[i] + sw * cm * (BR[i] % 2 ? 1 : -1); arr[o + 13] = BY[i] + h; arr[o + 14] = BZ[i];
          const depth = 1 - BR[i] / ROWSC * 0.75;
          let lum = (0.018 + h * 0.16) * BL[i] * depth;
          let cr = cold.r * lum * 2, cg = cold.g * lum * 2, cb = cold.b * lum * 2.2;
          if (lastWarm > 0) {
            let lw = lastWarm * (0.16 + h * 0.3) * BL[i] * depth;
            if (t > a26 - 0.2) { const d = BX[i] - shadowX + (BZ[i] + 9) * 0.35; if (d < 0 && d > -14) lw *= 0.15; }
            cr += warm.r * lw; cg += warm.g * lw; cb += warm.b * lw;
          }
          const c = i * 3; carr[c] = cr; carr[c + 1] = cg; carr[c + 2] = cb;
        }
        // their place: still, lit; in the last chorus dark ("every face but yours") until "front row!"
        const c = ONE * 3; carr[c] = carr[c + 1] = carr[c + 2] = 0;
        heads.instanceMatrix.needsUpdate = true; heads.instanceColor.needsUpdate = true;
        const back = last ? smooth(a27 + 0.6, a27 + 1.0, t) : 1;
        one.visible = halo.visible = back > 0.01;
        one.scale.setScalar(Math.max(0.001, back)); halo.scale.setScalar(Math.max(0.001, back * (1.3 + (last ? 1.2 * back : 0))));
        // second chorus: the phones come up at "every lock", a field of small screens all turned toward the one
        const pOn = second ? smooth(win(18, 18)[0] - 0.2, win(18, 18)[0] + 1.5, t) : 0;
        for (let i = 0; i < 160; i++) {
          const k = ph[i], on = clamp(pOn * 1.6 - hash(i * 1.1) * 0.6);
          if (on <= 0) { phones.hide(i); continue; }
          phones.put(i, BX[k], BY[k] + 0.55 + jump[BR[k]] * amp, BZ[k] + 0.2, 0, Math.atan2(P.x - BX[k], P.z - BZ[k]), 0, Math.max(0.001, backOut(on, 2.5)));
        }
        phones.done();
      },
    };
  });

  // L10-11: the backstage corridor; door frames slide toward us, the lamps coming on nearer word by word
  const corridor = part([win(10, 11)], grp => {
    const base = V(0, 0, -10);
    const FR = 14, SP = 3.2;
    const frames = []; for (let i = 0; i < FR; i++) {
      const f = new THREE.Group(); grp.add(f);
      for (const [w, h, x, y] of [[0.3, 6, -4.2, 0.6], [0.3, 6, 4.2, 0.6], [8.7, 0.3, 0, 3.6]]) { const m = looks.mesh(geo.box(w, h, 0.3), looks.at(3)); m.position.set(x, y, 0); f.add(m); }
      const lamp = new THREE.Mesh(geo.box(1.4, 0.08, 0.5), warmM); lamp.position.set(0, 3.4, 0); f.add(lamp); f.userData.lamp = lamp;
      const star = new THREE.Mesh(new THREE.CircleGeometry(0.22, 5), goldM); star.position.set(i % 2 ? -4.0 : 4.0, 1.3, 0.2); f.add(star);
      frames.push(f);
    }
    const floor = new THREE.Mesh(geo.box(8.4, 0.1, 60), looks.basic('#0f0d10')); floor.position.set(0, -2.45, -25); grp.add(floor);
    const end = new THREE.Mesh(geo.plane(2.2, 3.8), looks.basic('#fff0d0')); end.position.set(0, -0.55, -46); grp.add(end);
    return {
      base,
      update(t, w) {
        const n = wordsSung(10, t) + wordsSung(11, t), total = (L[11].w1 - L[10].w0 + 1);
        const slide = (t - L[10].t) * 1.2;
        frames.forEach((f, i) => {
          const z = -((i * SP - slide) % (FR * SP) + FR * SP) % (FR * SP);
          f.position.set(0, -2.4 + 2.4, z - 2);
          const rank = Math.floor(-z / SP);                    // 0 = nearest
          f.userData.lamp.visible = rank >= FR - 1 - Math.floor(n / total * FR);
          f.visible = z < -1;
        });
        end.scale.setScalar(1 + 0.3 * smooth(L[11].end - 1.2, L[11].end, t));
      },
    };
  });

  // L12-13: the cake; her name is piped in ahead of the words (she knew it before it was said); a candle per word
  const cake = part([win(12, 13)], grp => {
    const base = V(6.2, -6.4, -9); grp.rotation.x = 0.25;
    const c1 = looks.mesh(geo.cyl(2.2, 2.2, 1.4, 64), looks.at(1)); c1.position.y = 0.7; grp.add(c1);
    const c2 = looks.mesh(geo.cyl(1.5, 1.5, 1.1, 64), looks.at(1)); c2.position.y = 1.95; grp.add(c2);
    const ng = makeNameGeo(1.505); const name = new THREE.Mesh(ng, looks.basic('#fff3e6')); name.position.y = 1.95; name.rotation.y = -0.15; grp.add(name);
    const plate = looks.mesh(geo.cyl(2.8, 2.8, 0.1, 64), looks.at(0)); grp.add(plate);
    const NCan = 8, flames = [];
    for (let i = 0; i < NCan; i++) { const a = i / NCan * Math.PI * 2; const c = looks.mesh(geo.cyl(0.05, 0.05, 0.6, 8), looks.at(0)); c.position.set(Math.cos(a) * 0.95, 2.8, Math.sin(a) * 0.95); grp.add(c); const f = new THREE.Mesh(geo.sphere(0.09, 10), looks.basic('#ffd27a')); f.position.set(Math.cos(a) * 0.95, 3.2, Math.sin(a) * 0.95); grp.add(f); flames.push(f); }
    return {
      base, dispose() { ng.dispose(); },
      update(t, w) {
        const np = clamp((t - L[12].t + 0.3) / Math.max(1, (L[12].end - L[12].t) * 0.6));
        ng.setDrawRange(0, Math.floor(ng.index.count * easeInOut(np) / 3) * 3);
        const n = wordsSung(13, t);
        flames.forEach((f, i) => { const on = i < n; f.visible = on; const h = envOf(hats, t, 0.06); f.scale.set(1, 1 + 0.5 * Math.sin(t * 15 + i * 2) * (0.4 + h), 1); });
        grp.rotation.y = 0.15 * Math.sin(t * 0.3);
      },
    };
  });

  // L14-15: the things he gave, and the dragon's shadow coiled round them, tightening with the build; one glint that never closes
  const nest = part([win(14, 15)], grp => {
    const base = V(0, -4.6, -12); grp.rotation.x = 0.35;
    const floor = new THREE.Mesh(geo.cyl(12, 12, 0.1, 64), looks.basic('#2a2530')); floor.position.y = -0.05; grp.add(floor);
    const pool = new THREE.Mesh(geo.cyl(2.6, 2.6, 0.02, 48), looks.basic('#6a5e58')); pool.position.y = 0.01; grp.add(pool);
    const pile = new THREE.Group(); grp.add(pile);
    const R = rng(5);
    for (let i = 0; i < 16; i++) {
      const kind = i % 4, a = R() * 6.28, d = R() * 1.3;
      let m;
      if (kind === 0) m = looks.mesh(geo.box(0.9, 0.03, 0.6), looks.at(1));                       // letters
      else if (kind === 1) m = looks.mesh(geo.box(0.5, 0.5, 0.5), looks.signature);                 // gifts back
      else if (kind === 2) m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 3), goldM); // guitar picks
      else m = looks.mesh(geo.box(0.7, 0.02, 0.3), looks.at(4));                                     // tickets, setlists
      m.position.set(Math.cos(a) * d, 0.05 + (kind === 1 ? 0.25 : 0) + Math.floor(i / 4) * 0.08, Math.sin(a) * d); m.rotation.y = R() * 6.28;
      pile.add(m);
    }
    // the coil: dark scales laid round the pile on the floor, a slow turning spiral that closes in
    const NS = 90, scales = inst(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 3), looks.basic('#020203'), NS); grp.add(scales);
    const glint = new THREE.Mesh(geo.sphere(0.07, 10), looks.basic('#ffb347')); grp.add(glint);
    return {
      base,
      update(t, w) {
        const n = wordsSung(14, t) + wordsSung(15, t), total = L[15].w1 - L[14].w0 + 1;
        const tight = easeInOut(clamp(n / total));
        const turn = t * 0.12;
        for (let i = 0; i < NS; i++) {
          const u = i / NS, a = turn + u * Math.PI * 4.2, r = lerp(6.5, 3.2, tight) + u * lerp(2.5, 0.6, tight);
          const breath = 1 + 0.05 * Math.sin(t * 1.3 - u * 6);
          scales.put(i, Math.cos(a) * r * breath, 0.03, Math.sin(a) * r * breath, 0, -a, 0, lerp(1.4, 0.5, u), 1, lerp(1.4, 0.5, u));
        }
        scales.done();
        const ga = turn + Math.PI * 4.2, gr = lerp(9, 3.8, tight);
        glint.position.set(Math.cos(ga) * gr, 0.35, Math.sin(ga) * gr);
        pile.position.y = 0.04 * envOf(kicks, t, 0.1);
        pool.scale.setScalar(1 - 0.25 * tight);
      },
    };
  });

  return {
    group: g,
    update(t, info) {
      const S = state(t), show = (1 - S.aside) * (1 - 0.85 * ctx.quiet);
      tideBed.update(t, info);
      for (const p of parts) {
        let w = 0, which = -1;
        p.wins.forEach((wn, i) => { const x = weightIn(wn, t); if (x > w) { w = x; which = i; } });
        w *= show;
        fade(p.grp, w, p.base);
        if (w > 0.002) p.update(t, w, which);
      }
    },
    dispose() { tideBed.dispose?.(); parts.forEach(p => p.dispose?.()); },
  };
}

// the album finale's object: the front-row seat, gold-seamed, with its small light
function motif(ctx) {
  const g = new THREE.Group();
  const sg = seatGeo();
  const s = ctx.looks.mesh(sg, ctx.looks.signature); s.scale.setScalar(1.35); s.position.y = -0.7; g.add(s);
  const glow = new THREE.Mesh(geo.sphere(0.12, 16), ctx.looks.basic('#fff1c8')); glow.position.set(0, 0.35, 0.1); g.add(glow);
  return g;
}

export default {
  stretches: ['doors', 'faces', 'greenroom', 'column', 'flight'],
  turn: 'braid',
  bed: 'lyricbed',
  scenes: { doors, faces, greenroom, column, flight, braid, tide, lyricbed },
  motif,
};

// 11. Better Places. The comet that passed close to a planet once (Lark: never a figure, never a face: the planet, its moons,
// its calm). The plainest pictures on the album, set against the one violent one (verse 2: the gravity takes him down the
// interstate). The Turn is "See ya!": the goodbye, looped by tape, becomes the pulse (a lap of the orbit per repeat), then slows and stops.
// Section map (beats at 76; from gen.py, revision 2):
//   intro 0 · verse 16 (a comet in low; the porch light) · pre 48 (gravity in my teeth) · chorus 64 (other moons) · horn 96
//   verse 2 104 (THE STORM: branch, interstate, green signs, guardrail, corn; "nothing's ever held me half that hard")
//   pre 2 152 (a dragon used to perch on your shoulder) · chorus 2 168 (every one so busy being round)
//   THE TURN 200-247 (See ya!, the loop) · almost 248 (or I was the storm) · sermon 268 (be gentle) · final 284 (seventy-six years)
//   outro 316 (I still say see ya to the empty kitchen) · end 344
import * as THREE from 'three';
import { geo, inst, chair, windowFrame } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };
const _up = V(0, 1, 0);

const SECTIONS = [
  [0, 'intro'], [16, 'verse'], [48, 'pre'], [64, 'chorus'], [96, 'horn'], [104, 'storm'], [144.5, 'held'], [152, 'perch'], [168, 'chorus2'],
  [200, 'turn'], [247, 'almost'], [268, 'sermon'], [284, 'final'], [316, 'outro'],
];
function sectionAt(b) { let s = SECTIONS[0]; for (const x of SECTIONS) if (b >= x[0]) s = x; return s[1]; }

// ---------------------------------------------------------------- shared bits
let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.75)'); r.addColorStop(0.45, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  GLOW = new THREE.CanvasTexture(c); GLOW.colorSpace = THREE.SRGBColorSpace;
  return GLOW;
}
function glow(color, size, mats) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mats.push(m);
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.geometry.userData.keep = true;
  return s;
}
function pointsBuf(n, size, color, mats) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new THREE.PointsMaterial({ size, map: glowTex(), color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  mats.push(m);
  const p = new THREE.Points(g, m); p.frustumCulled = false;
  return p;
}
function starField(n, R, seed, size, color, mats) {
  const p = pointsBuf(n, size, color, mats), a = p.geometry.attributes.position.array, r = rng(seed);
  for (let i = 0; i < n; i++) {
    const y = r() * 2 - 1, th = r() * Math.PI * 2, rr = Math.sqrt(1 - y * y), d = R * (0.85 + 0.3 * r());
    a[i * 3] = Math.cos(th) * rr * d; a[i * 3 + 1] = y * d; a[i * 3 + 2] = Math.sin(th) * rr * d;
  }
  return p;
}
const disposeAll = mats => () => mats.forEach(m => m.dispose());

// the comet: a white-hot head and long hair (points along where it has just been)
function comet(mats, n = 70, color = '#bfe4ff') {
  const g = new THREE.Group();
  const tail = pointsBuf(n, 0.9, color, mats); g.add(tail);
  const halo = glow('#9fd0ff', 3, mats); g.add(halo);
  const head = glow('#ffffff', 1.1, mats); g.add(head);
  // path(t, out): where the comet is at time t (world, inside g's parent). lag: seconds of hair
  const set = (path, t, lag = 2.5, size = 1, spread = 0.25) => {
    const a = tail.geometry.attributes.position.array, p = V(0, 0, 0);
    path(t, p); head.position.copy(p); halo.position.copy(p);
    head.scale.setScalar(1.1 * size); halo.scale.setScalar(3 * size);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      path(t - k * lag, p);
      const w = spread * k * size;
      a[i * 3] = p.x + Math.sin(i * 12.9 + t * 3) * w; a[i * 3 + 1] = p.y + Math.cos(i * 7.7 + t * 2.3) * w; a[i * 3 + 2] = p.z;
    }
    tail.geometry.attributes.position.needsUpdate = true;
    tail.material.size = 0.9 * size;
  };
  const alpha = a => { tail.material.opacity = a; halo.material.opacity = a; head.material.opacity = a; };
  return { g, set, alpha, head };
}

// loop repeats of the tape (pure: computed once from song.tape): [{t, who}]
function loopEvents(song, who) {
  const out = [];
  for (const it of song.tape || []) {
    if (it.who !== who || !it.loop) continue;
    let x = it.t0, k = 0;
    while (x < it.t1 - 0.02 && k < 500) {
      const u = (x - it.t0) / (it.t1 - it.t0);
      const sp = Array.isArray(it.speed) ? lerp(it.speed[0], it.speed[1], u) : (it.speed ?? 1);
      out.push({ t: x, len: it.loop[1] / Math.max(0.2, sp), stop: !!it.stop });
      x += it.loop[1] / Math.max(0.2, sp); k++;
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
const LOOPS = new WeakMap();
function loops(song) {
  if (!LOOPS.has(song)) LOOPS.set(song, { lead: loopEvents(song, 'lead'), double: loopEvents(song, 'double') });
  return LOOPS.get(song);
}
// 1 on each loop repeat, decaying
function loopPulse(list, t, decay = 0.25) { const n = passed(list.map(e => e.t), t); return n ? Math.exp(-(t - list[n - 1].t) / decay) : 0; }

// ================================================================ BED: stars (dimmed for the storm and the kitchen)
function stars(ctx) {
  const mats = [], g = new THREE.Group();
  const far = starField(1300, 120, 3, 0.8, '#c9d8ff', mats); g.add(far);
  const near = starField(160, 90, 7, 1.5, '#fff2dc', mats); g.add(near);
  return {
    group: g,
    update(t) {
      const sec = sectionAt(ctx.beat.beat(t));
      const k = { storm: 0, held: 0.9, outro: 0.5, turn: 0.4, almost: 0.8 }[sec] ?? 0.7;
      far.material.opacity = k * (1 - 0.6 * ctx.quiet); near.material.opacity = k * (1 - 0.6 * ctx.quiet);
      g.rotation.y = t * 0.003;
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ intro: far off, a planet with its porch light; a comet streaks across
function farOff(ctx, span) {
  const { looks, music } = ctx, mats = [];
  const g = new THREE.Group();
  const planet = looks.mesh(geo.sphere(2.2, 64), 'sky-scatter'); planet.position.set(5, -1.2, -26); g.add(planet);
  const porch = glow('#ffcf80', 1.2, mats); g.add(porch);
  const c = comet(mats, 60); g.add(c.g);
  const spk = music.notes('sparkle').map(n => n[0]).filter(x => x < span.t1);
  const pianoT = music.notes('piano').map(n => n[0]).filter(x => x < span.t1 + 2);
  const blink = pointsBuf(24, 0.5, '#e8eeff', mats); g.add(blink);
  const R = rng(2), spots = Array.from({ length: 24 }, () => V((R() - 0.5) * 40, (R() - 0.3) * 20, -40));
  return {
    group: g,
    update(t, info) {
      const out = 1 - info.out;
      planet.rotation.y = t * 0.05;
      porch.position.set(5 - 1.4, -1.2 + 0.9, -26 + 1.6); porch.material.opacity = 0.9 * out;
      // each sparkle sends the comet across once, far off
      const n = passed(spk, t), s0 = n ? spk[n - 1] : -99;
      const path = (x, o) => { const k = (x - s0) / 5; return o.set(lerp(-26, 30, k), lerp(9, 3, k), -34); };
      c.set(path, t, 1.2, 0.8); c.alpha(n ? out * clamp(1 - (t - s0 - 4) / 1.5) : 0);
      const a = blink.geometry.attributes.position.array, np = passed(pianoT, t);
      for (let i = 0; i < 24; i++) { const on = (np + i * 5) % 24 < 3; a[i * 3] = spots[i].x; a[i * 3 + 1] = on ? spots[i].y : -999; a[i * 3 + 2] = spots[i].z; }
      blink.geometry.attributes.position.needsUpdate = true;
      ctx.cam.want(V(0, 0.4, 12), V(0, 0.6, 0), 40, 1);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.bg = new THREE.Color('#05060e');
      ctx.light.set(-20, 6, -10);
      g.scale.setScalar(Math.max(0.001, out));
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ verse 1: I came in low across your sky; the porch light
// The planet large in the lower right, its porch light on for the whole solar system. The comet crosses low over the top
// (long hair burning out behind; the piano sheds sparks off it). "for a minute I was in it": the porch light's halo takes it in.
function porch(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const planet = looks.mesh(geo.sphere(7, 96), 'sky-scatter'); planet.position.set(9, -7.5, -20); g.add(planet);
  const lightP = V(9 - 3.2, -7.5 + 5.6, -20 + 2.6);
  const porchL = glow('#ffcf80', 1.6, mats); porchL.position.copy(lightP); g.add(porchL);
  const halo = glow('#ffb860', 6, mats); halo.position.copy(lightP); g.add(halo);
  const c = comet(mats, 90); g.add(c.g);
  const inT = ctx.resolve({ line: 'and for a minute' }) ?? span.t1 - 6;
  const sparks = pointsBuf(40, 0.35, '#ffe9c4', mats); g.add(sparks);
  const pianoT = music.notes('piano').map(n => n[0]).filter(x => x >= span.t0 && x < span.t1);
  const path = (x, o) => {
    const k = clamp((x - span.t0) / (inT - span.t0));
    const a = V(-22, 6.5, -24), b = V(lightP.x - 1.2, lightP.y + 1.4, lightP.z + 0.5);
    o.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k) + Math.sin(k * Math.PI) * 1.2, lerp(a.z, b.z, k));
    if (x > inT) { const s = x - inT; o.x += Math.sin(s * 0.6) * 0.6; o.y += Math.cos(s * 0.6) * 0.3 - 0.05 * s; }
    return o;
  };
  const p = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      planet.rotation.y = t * 0.03;
      c.set(path, t, 4, 1.1, 0.4); c.alpha(show);
      const inK = smooth(inT - 1, inT + 2.5, t);
      halo.scale.setScalar(6 + 10 * inK); halo.material.opacity = show * (0.4 + 0.35 * inK);
      porchL.material.opacity = show;
      // sparks shed on piano notes: born at the comet, drifting down and out
      const a = sparks.geometry.attributes.position.array, np = passed(pianoT, t);
      for (let i = 0; i < 40; i++) {
        const j = np - 1 - i;
        if (j < 0) { a[i * 3 + 1] = -999; continue; }
        const tb = pianoT[j], age = t - tb;
        if (age > 2.5) { a[i * 3 + 1] = -999; continue; }
        path(tb, p);
        a[i * 3] = p.x + (hash(j) - 0.5) * age * 1.2; a[i * 3 + 1] = p.y - age * 0.8 - age * age * 0.2; a[i * 3 + 2] = p.z;
      }
      sparks.geometry.attributes.position.needsUpdate = true;
      sparks.material.opacity = show;
      ctx.bg = new THREE.Color('#070814');
      ctx.light.set(-12, 6, 4);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ pre 1: gravity; it took me by the hair and pulled me down
// Rings of gravity close round the planet like a drawstring; the comet's straight line bends hard toward it, its hair pulled
// taut behind; it shakes (in my teeth) on the bass.
function pull(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const planet = looks.mesh(geo.sphere(5, 96), 'sky-scatter'); planet.position.set(4, -4, -20); g.add(planet);
  const rings = [];
  for (let i = 0; i < 5; i++) { const r = looks.mesh(geo.torus(1, 0.012, 128, 6), 'purkinje-moon'); r.position.copy(planet.position); r.rotation.x = Math.PI / 2 - 0.35; g.add(r); rings.push(r); }
  const c = comet(mats, 90); g.add(c.g);
  const pullT = ctx.resolve({ line: 'it took me by the hair' }) ?? span.t0 + 6;
  const path = (x, o) => {
    const k = clamp((x - span.t0) / (span.t1 - span.t0));
    const bend = smooth(pullT - 1, span.t1, x);
    o.set(lerp(-18, 6, k), lerp(5, 3.5, k), -20);
    o.lerp(V(4 + Math.cos(k * 9) * 6.5 * (1 - bend * 0.5), -4 + Math.sin(k * 9) * 6.5 * (1 - bend * 0.5) * 0.4 + 2, -20 + Math.sin(k * 9) * 3), easeIn(bend));
    return o;
  };
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const sw = music.gate('sweetstrings', t), mb = music.env('morphbass', t, 0.4);
      const tight = smooth(span.t0, span.t1, t);
      rings.forEach((r, i) => { const k = ((i / 5 + t * 0.06) % 1); const R = lerp(16, 5.6, easeIn(k)) * lerp(1, 0.75, tight); r.scale.setScalar(R); r.visible = show > 0.01; });
      planet.rotation.y = t * 0.03;
      const shake = (x, o) => { path(x, o); o.x += (hash(Math.floor(x * 40)) - 0.5) * 0.25 * mb; o.y += (hash(Math.floor(x * 40) + 3) - 0.5) * 0.25 * mb; return o; };
      c.set(shake, t, 2.5 + 2 * tight, 1.2, 0.15 + 0.2 * sw); c.alpha(show);
      ctx.bg = new THREE.Color('#080814');
      ctx.light.set(-10, 8, 2);
      g.scale.setScalar(Math.max(0.001, show));
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ choruses: other moons, a sky so full of places
// v1: the planet calm in the middle distance, three moons on perfect circles, and the comet passing over its face as weather:
// a long soft shadow drifting across. v2: seen from above like an orrery: seven moons, every one so busy being round.
function moons(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const two = span.t0 > 120;
  const g = new THREE.Group(); g.position.set(two ? -8 : 8, two ? -1.5 : 1.8, -22);   // off to the side: the chorus lettering keeps the middle
  const planet = looks.mesh(geo.sphere(4.2, 96), 'sky-scatter'); g.add(planet);
  const lights = inst(geo.sphere(0.06, 6), new THREE.MeshBasicMaterial({ color: '#ffd28a' }), 60); mats.push(lights.material); g.add(lights);
  const R = rng(11), places = Array.from({ length: 60 }, () => { const y = R() * 2 - 1, a = R() * Math.PI * 2; return V(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)).multiplyScalar(4.22); });
  const NM = two ? 7 : 3;
  const ms = Array.from({ length: NM }, (_, i) => ({ r: 6.5 + i * (two ? 1.4 : 2.4), s: 0.35 + hash(i * 5) * 0.4, ph: hash(i * 3) * 6.28, sp: 0.5 / Math.pow(1 + i * 0.4, 1.5) }));
  const moonM = ms.map(m => { const x = looks.mesh(geo.sphere(m.s, 32), 'purkinje-moon'); g.add(x); return x; });
  const orbitMat = new THREE.LineBasicMaterial({ color: '#5d6f9e', transparent: true, opacity: 0.35 }); mats.push(orbitMat);
  const orbits = ms.map(m => { const pts = []; for (let k = 0; k <= 128; k++) { const a = k / 128 * Math.PI * 2; pts.push(V(Math.cos(a) * m.r, 0, Math.sin(a) * m.r)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), orbitMat); g.add(l); return l; });
  const tilt = new THREE.Euler(two ? 1.05 : 0.22, 0, two ? 0 : -0.12);
  orbits.forEach(o => o.rotation.copy(tilt));
  // the weather: a long soft dark veil sliding across the planet's face
  const veil = new THREE.Mesh(geo.plane(1, 1), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthWrite: false })); mats.push(veil.material); g.add(veil);
  const c = comet(mats, 80); g.add(c.g);
  const bells = music.notes('bells').map(n => n[0]);
  const weatherT = ctx.resolve({ line: two ? 'I was only weather' : 'I was only weather' }) ?? span.t0;
  const wT = ctx.song.lines.filter(l => l.text.startsWith('I was only weather')).map(l => l.t).find(x => x >= span.t0 - 1 && x < span.t1) ?? weatherT;
  const mp = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const bell = music.env('bells', t, 1.0), tam = beat.env('tamb', t, 0.12), kick = beat.env('kick', t, 0.2);
      planet.rotation.y = t * 0.04;
      for (let i = 0; i < 60; i++) { const p = places[i].clone().applyAxisAngle(_up, t * 0.04); const on = hash(i + Math.floor(t * 0.5 + i)) > 0.3 && p.z > -1; if (on) lights.put(i, p.x, p.y, p.z, 0, 0, 0, 1 + bell); else lights.hide(i); }
      lights.done();
      ms.forEach((m, i) => {
        const a = m.ph + t * m.sp;
        mp.set(Math.cos(a) * m.r, 0, Math.sin(a) * m.r).applyEuler(tilt);
        moonM[i].position.copy(mp);
        const hop = two ? (i % 2 ? tam : kick) * 0.12 : 0;
        moonM[i].scale.setScalar(show * (1 + 0.25 * bell * (i === passed(bells, t) % NM ? 1 : 0) + hop));
        moonM[i].rotation.y = t * (two ? 1.5 : 0.3);
      });
      orbitMat.opacity = 0.3 * show;
      // weather passing over (from the line on): the comet skims the face, a veil of shadow trailing
      const k = clamp((t - wT + 1) / 7);
      const path = (x, o) => { const q = (x - wT + 1) / 7; return o.set(lerp(-12, 12, q), 2.5 - q * 3, 5); };
      c.set(path, t, 3, 0.9, 0.5); c.alpha(show * (k > 0 && k < 1 ? 1 : 0));
      veil.visible = k > 0 && k < 1;
      veil.position.set(lerp(-12, 12, k) - 3, 2 - k * 3, 4.3); veil.scale.set(8, 2.2, 1); veil.rotation.z = -0.15;
      veil.material.opacity = 0.45 * Math.sin(k * Math.PI) * show;
      g.scale.setScalar(Math.max(0.001, show));
      ctx.bg = new THREE.Color(two ? '#0a0c1a' : '#090b18');
      ctx.light.set(-14, 8, -6);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ verse 2: THE STORM
// Taken seriously: we are the comet, dragged at night down the interstate in the rain. Picked up like a branch (lifted,
// tumbling); dragged (low, fast, lane lines streaming); the green signs (three overhead gantries, hit on the drums: a jolt,
// a flash, the board swinging); the guardrail (hugging it, sparks for a hundred miles); flung cartwheeling across the corn
// (the camera rolls over and over); then "nothing's ever held me half that hard": everything stops, face up in the corn.
function storm(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const tb = b => beat.time(b);
  const T = { lift: tb(104), drag: tb(112.5), signs: tb(119.5), rail: tb(128), corn: tb(136.5), held: tb(144.5), end: span.t1 };
  // speed profile -> distance (integrated once; pure lookups after)
  const speed = x => x < T.drag ? lerp(6, 22, smooth(T.lift, T.drag, x)) : x < T.corn ? 34 : x < T.held ? lerp(26, 0, smooth(T.corn + 4, T.held + 1.2, x)) : 0;
  const DT = 0.02, D = [0];
  for (let x = span.t0; x < span.t1 + 2; x += DT) D.push(D[D.length - 1] + speed(x) * DT);
  const dist = x => { const f = clamp((x - span.t0) / DT, 0, D.length - 1.001), i = Math.floor(f); return lerp(D[i], D[i + 1], f - i); };
  // the road
  const road = new THREE.Mesh(geo.plane(14, 600), new THREE.MeshBasicMaterial({ color: '#0d0f14' })); road.rotation.x = -Math.PI / 2; mats.push(road.material); g.add(road);
  const shoulder = new THREE.Mesh(geo.plane(400, 600), looks.mat('topo-map')); shoulder.rotation.x = -Math.PI / 2; shoulder.position.y = -0.05; g.add(shoulder);
  const ND = 60, dashes = inst(geo.box(0.18, 0.02, 2.4), new THREE.MeshBasicMaterial({ color: '#e8e2c8' }), ND * 2); mats.push(dashes.material); g.add(dashes);
  const NP = 80, posts = inst(geo.box(0.15, 0.8, 0.15), looks.mat('urushi-landscape'), NP); g.add(posts);
  const rail = new THREE.Mesh(geo.box(0.12, 0.35, 600), looks.mat('urushi-landscape')); g.add(rail);
  // the green signs: gantries hit on the drums
  const hits = [tb(119.5), tb(122), tb(127)];
  const SX = [0, -1.5, 1.2];
  const gantries = hits.map((h, i) => {
    const gg = new THREE.Group();
    const board = new THREE.Group(); board.position.y = 5.4; gg.add(board);
    const face = new THREE.Mesh(geo.box(6.5, 2.6, 0.15), new THREE.MeshBasicMaterial({ color: '#0f6b3c' })); board.add(face); mats.push(face.material);
    const edge = new THREE.Mesh(geo.box(6.7, 2.8, 0.1), new THREE.MeshBasicMaterial({ color: '#e9efe6' })); edge.position.z = -0.05; board.add(edge); mats.push(edge.material);
    for (let k = 0; k < 3; k++) { const bar = new THREE.Mesh(geo.box(k === 2 ? 2 : 4.6 - k, 0.32, 0.05), new THREE.MeshBasicMaterial({ color: '#f2f5ee' })); bar.position.set(-0.4 + k * 0.3, 0.75 - k * 0.7, 0.1); board.add(bar); mats.push(bar.material); }
    const arrow = new THREE.Mesh(geo.cone(0.4, 0.7, 3), new THREE.MeshBasicMaterial({ color: '#f2f5ee' })); arrow.position.set(2.5, -0.7, 0.1); arrow.rotation.z = Math.PI; board.add(arrow); mats.push(arrow.material);
    for (const x of [-7.5, 7.5]) { const leg = looks.mesh(geo.box(0.3, 7, 0.3), 'urushi-landscape'); leg.position.set(x, 3.5, 0); gg.add(leg); }
    const beam = looks.mesh(geo.box(15, 0.3, 0.3), 'urushi-landscape'); beam.position.y = 6.9; gg.add(beam);
    gg.position.set(SX[i], 0, 0); g.add(gg);
    return { gg, board, h };
  });
  // the corn
  const NC = 900, corn = inst(geo.cone(0.12, 2.6, 5), looks.mat('oil-impasto'), NC); g.add(corn);
  const CR = rng(4), cornP = Array.from({ length: NC }, () => [(CR() - 0.5) * 60, CR() * 60, 0.8 + CR() * 0.5, CR()]);
  // rain
  const NR = 360, rain = inst(geo.box(0.02, 0.9, 0.02), new THREE.MeshBasicMaterial({ color: '#8fa6c8', transparent: true, opacity: 0.55 }), NR); mats.push(rain.material); g.add(rain);
  const RR = rng(9), rainP = Array.from({ length: NR }, () => [(RR() - 0.5) * 24, RR() * 14, (RR() - 0.9) * 40, RR()]);
  // sparks off the guardrail
  const NS = 50, sparks = pointsBuf(NS, 0.25, '#ffcf6a', mats); g.add(sparks);
  // the planet: what holds him; seen only when it stops, overhead
  const planet = looks.mesh(geo.sphere(26, 96), 'sky-scatter'); g.add(planet);
  const camPos = (x, o) => {
    const d = dist(x);
    let y = 1.2, xx = 0;
    if (x < T.drag) { const k = smooth(T.lift, T.drag, x); y = 1 + Math.sin(k * Math.PI) * 6; xx = Math.sin(x * 0.9) * 2; }
    else if (x < T.signs) { y = 0.7; xx = Math.sin(x * 1.3) * 1.2; }
    else if (x < T.rail) { y = 1.3 + hits.reduce((a, h, i) => a + 4.2 * Math.exp(-Math.pow((x - h) / 0.55, 2)), 0); xx = 0; }
    else if (x < T.corn) { y = 0.6; xx = 5.4 + Math.sin(x * 2.1) * 0.15; }
    else { const k = (x - T.corn); y = 1.6 + Math.abs(Math.sin(k * 1.6)) * 3 * (1 - smooth(T.held - 1.5, T.held + 1, x)); xx = 7 + k * 2.2; }
    return o.set(xx, y, -d);
  };
  const p = V(0, 0, 0), q = V(0, 0, 0), up = V(0, 1, 0);
  return {
    group: g,
    update(t, info) {
      const show = info.out < 0.6 ? 1 : 0;
      camPos(t, p); camPos(t + 0.25, q);
      const d = dist(t), inCorn = smooth(T.corn - 0.5, T.corn + 1.5, t), held = smooth(T.held - 0.3, T.held + 1.8, t);
      // the road, recycled round the camera (pure)
      road.position.set(0, 0, -d - 250); shoulder.position.set(0, -0.05, -d - 250);
      road.visible = rail.visible = inCorn < 0.99;
      for (let i = 0; i < ND; i++) {
        const z = -d + 20 - ((i * 6 - (-d % 6) + 6000) % (ND * 6));
        if (inCorn > 0.99) { dashes.hide(i); dashes.hide(ND + i); continue; }
        dashes.put(i, -1.75, 0.01, z, 0, 0, 0, 1); dashes.put(ND + i, 1.75, 0.01, z, 0, 0, 0, 1);
      }
      dashes.done();
      for (let i = 0; i < NP; i++) { const z = -d + 20 - ((i * 4 - (-d % 4) + 4000) % (NP * 4)); posts.put(i, 6.2, 0.4, z, 0, 0, 0, 1); }
      posts.done(); rail.position.set(6.2, 0.75, -d - 250);
      // gantries swing when hit
      gantries.forEach(G => {
        G.gg.position.z = -dist(G.h) - 0.6;
        const a = t - G.h;
        G.board.rotation.x = a > 0 ? -Math.exp(-a * 1.8) * Math.sin(a * 9) * 0.7 - 0.35 * clamp(a / 0.2) : 0;
        G.board.rotation.z = a > 0 ? Math.exp(-a * 2) * Math.sin(a * 7) * 0.15 : 0;
        G.gg.visible = inCorn < 0.99;
      });
      // corn round the camera, flattened where he lands
      for (let i = 0; i < NC; i++) {
        const c = cornP[i];
        if (inCorn < 0.01) { corn.hide(i); continue; }
        const z = -d + 20 - ((c[1] * 3 - (-d % 3) + 3000) % 60);
        const x = p.x + c[0];
        const flat = held * clamp(1 - Math.hypot(c[0], z + d) / 6);
        corn.put(i, x, c[2] * 1.3 * inCorn, z, Math.sin(t * 2 + c[3] * 6) * 0.15 * (1 - held) + flat * 1.2, 0, Math.cos(t * 1.7 + c[3] * 5) * 0.12 * (1 - held), 1, c[2] * inCorn, 1);
      }
      corn.done();
      // rain, falling past the camera; stops when it's held
      const rk = 1 - held;
      for (let i = 0; i < NR; i++) {
        const r = rainP[i];
        if (rk < 0.02) { rain.hide(i); continue; }
        const y = 14 - ((t * 22 + r[3] * 14) % 14);
        rain.put(i, p.x + r[0], p.y - 4 + y, p.z + r[2], 0.25, 0, 0.1, 1, rk, 1);
      }
      rain.done();
      // sparks off the rail
      const sa = sparks.geometry.attributes.position.array, railK = t > T.rail && t < T.corn ? 1 : 0;
      for (let i = 0; i < NS; i++) {
        const n = Math.floor(t / 0.03) - i, tbirth = n * 0.03, age = t - tbirth;
        if (!railK || tbirth < T.rail) { sa[i * 3 + 1] = -999; continue; }
        camPos(tbirth, q);
        sa[i * 3] = 6.1 - age * (2 + hash(n) * 4); sa[i * 3 + 1] = 0.8 + age * (3 * hash(n * 3)) - age * age * 6; sa[i * 3 + 2] = q.z - 1.5 + age * 8;
      }
      sparks.geometry.attributes.position.needsUpdate = true;
      camPos(t, p);
      // the planet waits overhead; only seen when it all stops
      planet.position.set(p.x + 8, p.y + 70, p.z - 40);
      planet.visible = held > 0.01;
      // camera: tumbling in the lift, rolling over and over in the corn, face up at the end
      const lookAhead = V(p.x * 0.6, p.y * 0.6 + 0.6, p.z - 30);
      let roll = 0;
      if (t < T.drag) roll = Math.sin((t - T.lift) * 1.3) * 0.7;
      else if (t < T.signs) roll = Math.sin(t * 2.2) * 0.06;
      else if (t < T.corn) roll = hits.reduce((a, h) => a + (t > h ? Math.exp(-(t - h) * 3) * Math.sin((t - h) * 14) * 0.25 : 0), 0) + (t > T.rail ? -0.18 : 0);
      else roll = (t - T.corn) * 4.2 * (1 - held);
      if (t >= T.corn) roll = lerp(roll, Math.round(roll / (Math.PI * 2)) * Math.PI * 2, held);
      up.set(Math.sin(roll), Math.cos(roll), 0);
      const target = lookAhead.lerp(V(p.x + 8, p.y + 70, p.z - 40), held);
      ctx.cam.want(p, target, lerp(68, 50, held), 9, up);
      if (info.k < 0.05) ctx.cam.cut();
      const hitK = hits.reduce((a, h) => a + (t >= h ? Math.exp(-(t - h) / 0.12) : 0), 0);
      ctx.post.flash = Math.max(ctx.post.flash, 0.35 * hitK);
      ctx.post.aberration = Math.max(ctx.post.aberration, 0.6 * hitK + 0.15 * (1 - held));
      ctx.post.zoom = 0.35 * clamp(speed(t) / 34) * (1 - held);
      ctx.post.vignette = 0.45;
      ctx.textLock = 1; ctx.post.scrim = 0.35 * (1 - held); ctx.lightAtCamera(1.5, 2.5, 3);
      ctx.fog = 0.028 * (1 - held);
      ctx.bg = new THREE.Color('#0d1018').lerp(new THREE.Color('#05060e'), held);
      g.visible = show > 0;
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ pre 2: a dragon used to perch on your shoulder
// The planet, close and calm, rippling with light when it laughs (the glock). On its shoulder, over the curve of the limb, a
// still dark shape of folded wings holding on; the planet turns under it and it does not slip. Never more than a shadow.
function perch(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(8.5, -4.5, -18);
  const planet = looks.mesh(geo.sphere(6, 96), 'sky-scatter'); g.add(planet);
  const s = new THREE.Shape();
  s.moveTo(-2.4, 0); s.bezierCurveTo(-2.2, 1.4, -1, 2.6, 0.2, 2.2); s.bezierCurveTo(0.6, 2.9, 1.4, 3.1, 1.6, 2.6);
  s.bezierCurveTo(1.2, 2.2, 1.3, 1.6, 2.4, 1.0); s.quadraticCurveTo(1.6, 0.8, 1.9, 0.2); s.quadraticCurveTo(0.8, 0.6, 0.6, 0); s.lineTo(-2.4, 0);
  const shG = new THREE.ShapeGeometry(s, 20);
  const shadow = new THREE.Mesh(shG, new THREE.MeshBasicMaterial({ color: '#020205' })); mats.push(shadow.material);
  const hold = new THREE.Group(); g.add(hold); hold.add(shadow);
  shadow.position.set(-0.5 * 2.1, 4.9, 1.2); shadow.scale.setScalar(2.1);
  const eye = glow('#ffe7b0', 0.5, mats); hold.add(eye); eye.position.set(1.45 * 2.1 - 1.05, 4.9 + 2.45 * 2.1, 1.4);
  const ripples = [0, 1, 2].map(() => { const r = new THREE.Mesh(geo.torus(1, 0.03, 96, 6), new THREE.MeshBasicMaterial({ color: '#ffe6b8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); mats.push(r.material); g.add(r); return r; });
  const glk = music.notes('glock').map(n => n[0]);
  const laughT = ctx.resolve({ line: 'you never knew' }) ?? span.t0 + 6;
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      planet.rotation.y = t * 0.08;          // it turns; the shadow holds on
      hold.rotation.z = 0.5 + Math.sin(t * 0.3) * 0.01;
      const blink = Math.max(0, Math.sin(t * 0.7)) > 0.97 ? 0 : 1;
      eye.material.opacity = 0.7 * show * blink * (1 - ctx.quiet);
      const n = passed(glk, t);
      ripples.forEach((r, i) => {
        const j = n - 1 - i; if (j < 0) { r.visible = false; return; }
        const a = t - glk[j]; r.visible = a < 2.5 && show > 0.01;
        const R = 6.05; const ang = a * 1.4; r.scale.setScalar(R * Math.sin(Math.min(ang, Math.PI / 2)));
        r.position.set(0, 0, R * Math.cos(Math.min(ang, Math.PI / 2))); r.material.opacity = 0.7 * (1 - a / 2.5);
      });
      g.scale.setScalar(Math.max(0.001, show));
      ctx.bg = new THREE.Color('#0a0b18');
      ctx.light.set(-10, 6, 8);
    },
    dispose: () => { disposeAll(mats)(); shG.dispose(); },
  };
}

// ================================================================ THE TURN: See ya!
// The planet seen from above. The goodbye is looped by tape until it is the groove: the comet laps the planet once per repeat
// of the loop (the circle is the clock), each repeat sends a ring of light out from the planet; the double's 3+3+2 'see ya'
// answers in smaller blue rings. The horn sings over it, a line of light written across the sky. Then the loop slows (the laps
// stretch), and stops: everything freezes and goes out.
function seeya(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, -2, -8);
  const L = loops(ctx.song), lead = L.lead.filter(e => e.t < span.t1 + 5 && e.t > span.t0 - 1), dbl = L.double;
  const leadT = lead.map(e => e.t), dblT = dbl.map(e => e.t);
  const stopT = lead.find(e => e.stop)?.t ?? span.t1 - 3, endT = lead.filter(e => e.t < span.t1).reduce((a, e) => Math.max(a, e.t + e.len), stopT);
  const planet = looks.mesh(geo.sphere(2.2, 96), 'sky-scatter'); g.add(planet);
  const ORB = 6;
  const track = new THREE.Mesh(geo.torus(ORB, 0.02, 160, 6), new THREE.MeshBasicMaterial({ color: '#4c5a86' })); track.rotation.x = Math.PI / 2; mats.push(track.material); g.add(track);
  const NR = 10, rings = Array.from({ length: NR }, (_, i) => { const r = new THREE.Mesh(geo.torus(1, 0.012, 128, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffd9a0' : '#ffe6c4', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); r.rotation.x = Math.PI / 2; mats.push(r.material); g.add(r); return r; });
  const NB = 8, brings = Array.from({ length: NB }, () => { const r = new THREE.Mesh(geo.torus(1, 0.008, 96, 6), new THREE.MeshBasicMaterial({ color: '#8fc4ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); r.rotation.x = Math.PI / 2; mats.push(r.material); g.add(r); return r; });
  const c = comet(mats, 80); g.add(c.g);
  // the comet's angle: one lap per loop repeat (pure, from the repeat list); before the loop starts it swings in once
  const angle = x => {
    const n = passed(leadT, x);
    if (!n) return -Math.PI / 2 + (x - span.t0) * 0.6;
    const e = lead[n - 1];
    const f = x >= endT ? 1 : clamp((x - e.t) / e.len);
    return -Math.PI / 2 + (n - 1 + (x >= endT ? 0 : f)) * Math.PI * 2;
  };
  const path = (x, o) => { const a = angle(Math.min(x, endT)); const r = ORB * (x < (leadT[0] ?? 0) ? 1 + Math.max(0, (leadT[0] - x)) * 0.8 : 1); return o.set(Math.cos(a) * r, 0, Math.sin(a) * r); };
  // the horn: a line of light, written left to right, height by pitch
  const horn = music.notes('horn').filter(n => n[0] >= span.t0 && n[0] < span.t1);
  const NH = 160, hornP = pointsBuf(NH, 0.5, '#ffcf7a', mats); g.add(hornP);
  const hlo = Math.min(...horn.map(n => n[2]), 60), hhi = Math.max(...horn.map(n => n[2]), 70);
  const h0 = horn.length ? horn[0][0] : span.t0, h1 = horn.length ? horn[horn.length - 1][0] + horn[horn.length - 1][1] : span.t1;
  const hornAt = x => { let m = null; for (const n of horn) if (n[0] <= x) m = n; return m; };
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const frozen = t >= endT, dark = smooth(endT, endT + 1.2, t);
      const tt = Math.min(t, endT);
      planet.rotation.y = tt * 0.1;
      c.set(path, tt, 0.8 * (1 + 0.6 * smooth(stopT - 3, stopT, tt)), 0.9, 0.12); c.alpha(show * (1 - dark));
      // rings: one per repeat of the loop, spreading
      const n = passed(leadT, tt);
      rings.forEach((r, i) => {
        const j = n - 1 - i; if (j < 0 || frozen && i > 0) { r.visible = false; return; }
        const a = (tt - lead[j].t) / 2.2; r.visible = a < 1 && show > 0.01;
        r.scale.setScalar(2.3 + a * 12); r.material.opacity = (1 - a) * 0.9 * (1 - dark);
      });
      const nb = passed(dblT, tt);
      brings.forEach((r, i) => {
        const j = nb - 1 - i; if (j < 0) { r.visible = false; return; }
        const a = (tt - dbl[j].t) / 1.2; r.visible = a < 1 && show > 0.01;
        r.scale.setScalar(ORB + a * 3); r.material.opacity = (1 - a) * 0.7 * (1 - dark);
      });
      planet.scale.setScalar(1 + 0.06 * loopPulse(lead, tt, 0.2));
      track.material.color.set('#4c5a86').multiplyScalar(1 - dark);
      // the horn's line
      const a = hornP.geometry.attributes.position.array;
      for (let i = 0; i < NH; i++) {
        const x = lerp(h0, h1, i / (NH - 1));
        const m = x <= tt ? hornAt(x) : null;
        if (!m || x > m[0] + m[1] + 0.3) { a[i * 3 + 1] = -999; continue; }
        a[i * 3] = lerp(-13, 13, i / (NH - 1)); a[i * 3 + 1] = 5 + (m[2] - hlo) / Math.max(1, hhi - hlo) * 4; a[i * 3 + 2] = -10;
      }
      hornP.geometry.attributes.position.needsUpdate = true;
      hornP.material.opacity = show * (1 - dark) * 0.9;
      // camera: rising from the side to above, so the laps read as a clock face; still when it stops
      const k = smooth(span.t0, span.t0 + 10, t);
      ctx.cam.want(V(lerp(0, 2, k), lerp(1.5, 13, k), lerp(14, 7, k)), V(0, -2, -8), 46, 1.2);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-6, 8, 4);
      ctx.bg = new THREE.Color('#090a16').multiplyScalar(1 - 0.8 * dark);
      ctx.post.dim = 0.6 * dark * (1 - info.out);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ almost: or I was the storm, and I called it weather
// Turned round: looking up from the planet's ground at the sky. The comet is small; the storm clouds are its tail. While he nearly
// sees it, the clouds stop dead in the sky. "and look how the sky lit up": the sparkle lights them gold from inside.
function turnedRound(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const ground = new THREE.Mesh(geo.sphere(80, 64), new THREE.MeshBasicMaterial({ color: '#06070c' })); ground.position.set(0, -84, -20); mats.push(ground.material); g.add(ground);
  const NCl = 34, R = rng(17);
  const clouds = Array.from({ length: NCl }, (_, i) => { const m = looks.mesh(geo.sphere(1, 32), i % 3 ? 'sumi-e' : 'thunderhead'); g.add(m); return { m, k: i / NCl, s: 1.4 + R() * 1.8, o: (R() - 0.5) * 2 }; });
  const c = comet(mats, 40); g.add(c.g);
  const litT = ctx.resolve({ line: 'and look how the sky' }) ?? span.t1 - 4;
  const sparkle = music.notes('sparkle').map(n => n[0]).filter(x => x >= span.t0 && x < span.t1 + 4);
  const glowIn = clouds.map(() => { const s = glow('#ffcf7a', 6, mats); g.add(s); return s; });
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      // the storm moves only while he isn't nearly seeing it (time itself holds its breath): pure, from the almost curve
      const a = ctx.almost;
      const drift = t - span.t0 - 2.5 * smooth(0.2, 1, a);
      const head = V(lerp(12, -10, clamp(drift / 30)), 9, -30);
      c.set((x, o) => o.copy(head).add(V((t - x) * 2, -(t - x) * 0.2, 0)), t, 0.6, 0.8, 0.05); c.alpha(show);
      const lit = smooth(litT, litT + 1.5, t) + 1.2 * music.env('sparkle', t, 0.6);
      clouds.forEach((cl, i) => {
        const r = hash(i * 3.7), r2 = hash(i * 9.1);
        const x = head.x + 3 + cl.k * 22 + (r - 0.5) * 4, y = head.y - 0.5 - cl.k * 4 + (r2 - 0.5) * 3.5, z = -32 + (r - 0.5) * 6;
        cl.m.position.set(x, y + Math.sin(drift * 0.4 + i) * 0.3, z);
        const S = cl.s * (0.5 + cl.k * 1.1) * show;
        cl.m.scale.set(S * 1.2, S * 0.9, S);
        cl.m.rotation.set(0, 0, (r - 0.5) * 0.4 + drift * 0.02);
        glowIn[i].position.copy(cl.m.position).add(V(0, 0, 2)); glowIn[i].scale.setScalar(cl.s * 3 * (0.6 + cl.k));
        glowIn[i].material.opacity = clamp(lit) * show * 0.6;
      });
      ctx.cam.want(V(0, -1.5, 12), V(1, 4.5, -10), 50, 1.5);
      ctx.bg = new THREE.Color('#080a16').lerp(new THREE.Color('#2a1d1a'), clamp(lit) * 0.5);
      ctx.light.set(head.x, head.y + 3, head.z + 8);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ sermon: be gentle with the one in the mirror
// The plainest picture: a round still pond at night, one small comet above and its reflection below, a single small lamp left on
// at the edge (they stayed up every night with you). Nothing moves but the reflection breathing.
function mirror(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, -3.2, -12);
  const pond = new THREE.Mesh(geo.cyl(7, 7, 0.05, 96), looks.mat('purkinje-moon')); g.add(pond);
  const rim = new THREE.Mesh(geo.torus(7, 0.12, 128, 8), new THREE.MeshBasicMaterial({ color: '#1a1d2a' })); rim.rotation.x = Math.PI / 2; mats.push(rim.material); g.add(rim);
  const star = glow('#dbeeff', 1.6, mats); star.position.set(-2, 6.5, -4); g.add(star);
  const refl = glow('#9cc6ff', 1.3, mats); refl.position.set(-2, 0.05, 1.2); g.add(refl);
  const lamp = glow('#ffc070', 1.1, mats); lamp.position.set(5.2, 0.6, 4.6); g.add(lamp);
  const lampR = glow('#ff9a40', 0.8, mats); lampR.position.set(5.2, 0.04, 3.6); g.add(lampR);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const br = 1 + 0.1 * Math.sin(t * 1.4);
      refl.scale.set(1.3 * br, 0.5 * br, 1); refl.material.opacity = 0.8 * show;
      star.material.opacity = show; lamp.material.opacity = lampR.material.opacity = show * (0.8 + 0.2 * music.env('celesta', t, 0.8));
      g.scale.setScalar(Math.max(0.001, show));
      ctx.bg = new THREE.Color('#06070e');
      ctx.light.set(-2, 6, -6);
      ctx.post.sat = 0.85;
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ final chorus: I'll come round again in seventy-six years
// The whole long orbit at last: an enormous ellipse drawn across the sky as the chorus goes, the planet's little bright system at
// one end, the comet far out at the other, coming round. The bells pulse its moons; at the reserved high note the comet flares.
function longOrbit(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, 1.2, -26); g.rotation.set(0.95, 0, 0.18);
  const A = 22, B = 8, C = Math.sqrt(A * A - B * B);
  const N = 420, ell = pointsBuf(N, 0.35, '#9fb9ff', mats); g.add(ell);
  const ea = ell.geometry.attributes.position.array;
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; ea[i * 3] = Math.cos(a) * A; ea[i * 3 + 1] = 0; ea[i * 3 + 2] = Math.sin(a) * B; }
  ell.geometry.attributes.position.needsUpdate = true;
  const planet = looks.mesh(geo.sphere(1.1, 64), 'sky-scatter'); planet.position.set(C, 0, 0); g.add(planet);
  const ms = [0, 1, 2, 3].map(i => { const m = looks.mesh(geo.sphere(0.2, 16), 'purkinje-moon'); g.add(m); return m; });
  const c = comet(mats, 70); g.add(c.g);
  const topT = beat.time(308);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const drawn = smooth(span.t0, span.t0 + (span.t1 - span.t0) * 0.6, t);
      ell.geometry.setDrawRange(0, Math.floor(N * drawn));
      ell.material.opacity = show * 0.8;
      const bell = music.env('bells', t, 0.9);
      ms.forEach((m, i) => { const a = t * (0.6 - i * 0.1) + i * 1.7, r = 1.8 + i * 0.6; m.position.set(C + Math.cos(a) * r, 0, Math.sin(a) * r); m.scale.setScalar(1 + bell * (i === 0 ? 1 : 0.3)); });
      planet.rotation.y = t * 0.2;
      // the comet: far out, coming round toward the planet over the chorus (it never arrives here)
      const path = (x, o) => { const a = Math.PI * 0.95 - smooth(span.t0, span.t1 + 20, x) * 1.2; return o.set(Math.cos(a) * A, 0, Math.sin(a) * B); };
      const flare = 1 + 1.5 * Math.exp(-Math.max(0, t - topT) * 0.8) * (t >= topT ? 1 : 0) + 0.8 * music.env('sparkle', t, 0.5);
      c.set(path, t, 18, 1.3 * flare, 0.3); c.alpha(show);
      ctx.bg = new THREE.Color('#080a18');
      ctx.light.set(10, 8, -10);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ outro: I still say see ya to the empty kitchen
// An empty kitchen at night: a table, one chair pulled out, the window. Beyond the window the comet crosses slowly. When the
// small lines come, the room thins to the window and its light. The tape's last 'see ya' ripples the glass.
function kitchen(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0.6, -3.4, -2.5); g.scale.setScalar(1.7);
  const wallM = new THREE.MeshBasicMaterial({ color: '#0c0d14' }); mats.push(wallM);
  const W = 3.2, H = 2.4, wy = 3.4;
  for (const [x, y, w, h] of [[-(W / 2 + 15), wy, 30, 40], [W / 2 + 15, wy, 30, 40], [0, wy + H / 2 + 10, W, 20], [0, wy - H / 2 - 10, W, 20]]) { const m = new THREE.Mesh(geo.box(w, h, 0.2), wallM); m.position.set(x, y, -3); g.add(m); }
  const frame = windowFrame(looks, 'sumi-e', W, H, 0.1); frame.position.set(0, wy, -2.9); g.add(frame);
  const floor = new THREE.Mesh(geo.plane(30, 12), new THREE.MeshBasicMaterial({ color: '#0a0a10' })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.01, 2); mats.push(floor.material); g.add(floor);
  const table = new THREE.Group(); table.position.set(-1.6, 0, 0); g.add(table);
  const top = looks.mesh(geo.rbox(2.4, 0.1, 1.3, 0.03), 'oil-impasto'); top.position.y = 0.9; table.add(top);
  for (const [x, z] of [[-1.05, -0.5], [1.05, -0.5], [-1.05, 0.5], [1.05, 0.5]]) { const l = looks.mesh(geo.box(0.08, 0.9, 0.08), 'oil-impasto'); l.position.set(x, 0.45, z); table.add(l); }
  const cup = looks.mesh(geo.cyl(0.09, 0.08, 0.18, 16), 'sumi-e'); cup.position.set(0.5, 1.04, 0.2); table.add(cup);
  const ch = chair(looks, 'oil-impasto'); ch.position.set(0.2, 0, 0.9); ch.rotation.y = 2.5; g.add(ch);
  const moonlight = new THREE.Mesh(geo.plane(W * 1.1, 4), new THREE.MeshBasicMaterial({ color: '#6c84c8', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })); mats.push(moonlight.material);
  moonlight.rotation.x = -Math.PI / 2; moonlight.position.set(0.3, 0.01, -0.6); g.add(moonlight);
  const c = comet(mats, 50); g.add(c.g);
  const lastSee = (ctx.song.tape || []).filter(x => x.who === 'lead' && x.loop).map(x => x.t0).filter(x => x > span.t0)[0] ?? span.t1 - 7;
  const room = [table, ch, floor, moonlight];
  return {
    group: g,
    update(t, info) {
      const out = info.out;
      const q = ctx.quiet;
      const path = (x, o) => { const k = (x - span.t0) / (span.t1 + 6 - span.t0); return o.set(lerp(-4, 5, k), wy + 0.2 + Math.sin(k * 3) * 0.5, -14); };
      c.set(path, t, 3, 0.45, 0.1); c.alpha(1 - out);
      room.forEach(o => { o.visible = q < 0.85; });
      top.scale.setScalar(1);
      const rip = Math.exp(-Math.max(0, t - lastSee) * 2.5) * (t > lastSee ? 1 : 0);
      frame.scale.set(1 + 0.03 * rip * Math.sin((t - lastSee) * 30), 1, 1);
      moonlight.material.opacity = 0.12 * (1 - q * 0.5) + 0.2 * rip;
      const k = info.u;
      if (span.kind !== 'score') {
        ctx.cam.want(V(0, lerp(1.4, 2.2, k), lerp(9, 14, k)), V(0, 0.4, -8), 40, 0.6);
        ctx.post.dim = smooth(span.t1 - 3, span.t1 + 0.3, t);
      }
      ctx.bg = new THREE.Color('#04050a');
      ctx.light.set(0, 2.6, -9);
      ctx.post.sat = 0.8;
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ the module
export default {
  shaders: {
    signature: 'sky-scatter',
    set: ['sky-scatter', 'aerial-ridges', 'thunderhead', 'purkinje-moon', 'topo-map', 'urushi-landscape', 'sumi-e', 'oil-impasto'],
  },
  moments: {
    turn: { from: { beat: 200 }, to: { beat: 247 } },
    small: ['I still say see ya', 'just to hear how light'],
    almost: ['Or I was the storm'],
    hero: ['gentle'],
    dragon: ['dragon', 'perch'],
  },
  // stretches: intro · the horn interlude (the chorus picture holds) · the Turn (its own layer) · outro
  stretches: ['farOff', null, null, 'kitchen'],
  bed: 'stars',
  turn: 'seeya',
  score: [
    { scene: 'porch', from: { beat: 17 }, to: { beat: 48 } },
    { scene: 'pull', from: { beat: 48 }, to: { beat: 64 } },
    { scene: 'moons', from: { beat: 64 }, to: { beat: 104 } },
    { scene: 'storm', from: { beat: 104 }, to: { beat: 152 } },
    { scene: 'perch', from: { beat: 152 }, to: { beat: 168 } },
    { scene: 'moons', from: { beat: 168 }, to: { beat: 200 } },
    { scene: 'turnedRound', from: { beat: 247 }, to: { beat: 268 } },
    { scene: 'mirror', from: { beat: 268 }, to: { beat: 284 } },
    { scene: 'longOrbit', from: { beat: 284 }, to: { beat: 316 } },
    { scene: 'kitchen', from: { beat: 316 }, to: { beat: 334 } },
  ],

  // ---------------------------------------------------------------- the shader score
  shade(t, ctx) {
    const L = ctx.looks, b = ctx.beat, m = ctx.music, sec = sectionAt(b.beat(t));
    const kick = b.env('kick', t, 0.2), snare = b.env('snare', t, 0.15), bells = m.env('bells', t, 1.0), cel = m.env('celesta', t, 0.5);
    const loud = sec === 'chorus' || sec === 'chorus2' || sec === 'final';
    const storm = sec === 'storm', turn = sec === 'turn';
    const lp = loops(ctx.song), pulse = turn ? Math.max(loopPulse(lp.lead, t, 0.18), 0.6 * loopPulse(lp.double, t, 0.12)) : 0;
    const stopped = turn && (ctx.tape?.stop || 0) > 0 ? 1 : 0;
    // sky-scatter (the signature: the planet, and the hero word): calm twilight in the verses, a deep full atmosphere with
    // bells in the choruses, churned by clouds in the storm; in the Turn the twilight belt snaps on every repeat of the loop
    const ss = L.P('sky-scatter');
    ss.set('uClouds', 0.12).set('uCloudScale', 1.1);
    if (loud) ss.set('uDensity', 1.6 + 0.6 * bells).set('uTwilight', 0.5).set('uStars', 1.4);
    else if (storm) ss.set('uClouds', 0.95).set('uDrift', 0.35).set('uDensity', 2.4);
    else if (turn) ss.set('uTwilight', 0.1 + 0.6 * pulse * (1 - stopped)).set('uDrift', stopped ? 0 : 0.12).set('uStars', 2);
    else if (sec === 'almost' || sec === 'sermon') ss.set('uDensity', 0.6).set('uClouds', 0.1).set('uStars', 2);
    else ss.set('uDensity', 1).set('uTwilight', 0.3 + 0.2 * cel).set('uClouds', 0.3);
    // thunderhead: becalmed everywhere but the storm (lightning on every drum) and the almost line (still clouds, held)
    const th = L.P('thunderhead');
    if (storm) th.set('uFlashEvery', 2).set('uChurn', 1.4).set('uRain', 1);
    else if (sec === 'almost') th.set('uChurn', 0.05 + 0.6 * (1 - ctx.almost)).set('uFlashEvery', 20).set('uMoon', 1.4);
    else th.set('uChurn', 0.2).set('uFlashEvery', 16).set('uRain', 0.1);
    // purkinje-moon: the moons: bright cool in the choruses, deep night in the outro; the loop's pulse in the Turn
    const pm = L.P('purkinje-moon');
    if (loud) pm.set('uNight', 0.25 - 0.2 * bells).set('uHalo', 1.2 + bells);
    else if (turn) pm.set('uNight', 0.9 - 0.6 * pulse).set('uSilver', 0.8 + 1.2 * pulse);
    else if (sec === 'outro' || sec === 'sermon') pm.set('uNight', 1).set('uHalo', 0.4);
    else pm.set('uNight', 0.6);
    // topo-map: the ground: fine and flat in the verses, wild relief in the storm
    const tm = L.P('topo-map');
    if (storm) tm.set('uTerrain', 4).set('uInterval', 0.3).set('uRelief', 1.6);
    else tm.set('uTerrain', loud ? 1.2 : 0.4).set('uInterval', loud ? 0.1 : 0.06);
    // aerial-ridges: near haze in the verses, the ridges climbing in the storm, flat in the quiet
    const ar = L.P('aerial-ridges');
    if (storm) ar.set('uHeight', 1.4).set('uSpacing', 0.25).set('uHorizon', 0.6 * Math.sin(t * 3));
    else if (turn) ar.set('uHorizon', -0.6 + 0.8 * pulse).set('uHeight', 0.3);
    else ar.set('uHeight', loud ? 0.7 + 0.3 * kick : 0.35).set('uSpacing', 0.6);
    // urushi: the lacquered rail and gantries in the storm turn fast; elsewhere a slow pan
    L.P('urushi-landscape').set('uSpin', storm ? 0.25 : turn ? 0.05 + 0.2 * pulse : 0.02).set('uFleck', loud ? 0.9 : 0.4);
    // sumi-e: emptier toward the end (the kitchen is mostly empty paper)
    L.P('sumi-e').set('uEmpty', sec === 'outro' ? 0.8 : sec === 'sermon' ? 0.6 : 0.3).set('uBleed', storm ? 1.8 : 0.7);
    // oil-impasto: thick knife ridges in the storm's corn, smooth and quiet in the kitchen
    L.P('oil-impasto').set('uRelief', storm ? 2.2 : sec === 'outro' ? 0.4 : 1).set('uGloss', storm ? 1.3 : 0.5);
    // the lens: the storm owns the aberration; the Turn keeps time on the lens itself (a tiny zoom kick per repeat)
    if (turn) ctx.post.zoom = Math.max(ctx.post.zoom, 0.12 * pulse);
    if (loud) ctx.post.vignette = 0.3;
    if (sec === 'outro') ctx.post.grain = 0.08;
  },

  scenes: { stars, farOff, porch, pull, moons, storm, perch, seeya, turnedRound, mirror, longOrbit, kitchen },
  motif: ctx => {
    const g = new THREE.Group();
    const head = ctx.looks.mesh(geo.sphere(0.28, 32), 'sky-scatter'); g.add(head);
    const tail = ctx.looks.mesh(geo.cone(0.26, 1.3, 24), 'purkinje-moon'); tail.rotation.z = Math.PI / 2 + 0.4; tail.position.set(0.66, -0.26, 0); g.add(tail);
    return g;
  },
};

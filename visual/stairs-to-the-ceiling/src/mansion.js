// The house that is never finished: a procedural, infinite, Escher-style mansion.
//
// The world is a lattice of cubic cells (C units). One endless PATH winds through it: flights of stairs, halls
// and TWISTS (a corridor that rolls a quarter turn, so a wall becomes the floor). Gravity along the path is always
// one of the three positive axes, and the path only ever moves in positive directions, so it never crosses itself
// and never ends. Every other cell is filled, by a hash of its coordinates, with architecture built for gravities
// that point all six ways: stairs that end at a ceiling, doors that open onto a drop, arcades, windowed rooms,
// towers, bridges, chandeliers. Nothing is stored but a small cache: the house is a pure function of where you are.
//
//   const m = makeMansion(ctx, { seed: 10, looks: { step, wall, wall2, trim, column, roof, door, glow: '#ffd9a0' },
//                                plan: n => undefined | 'flight' | 'hall' | 'twist' | { type: 'hall', room: 'ceiling' } });
//   scene.group.add(m.group);
//   m.update(d, { front, doors, decor, glow, reach });   // every frame; d = distance walked along the path (units)
//   const f = m.frame(d);       // {foot, eye, fwd, up, right, n, k, type, room}: where the walker is and which way is up
//   const r = m.rig(d, 'walk'); // {pos, target, up, fov} for ctx.cam.want(r.pos, r.target, r.fov, rate, r.up)
//   m.seg(n)                    // segment n: {n, type, room, d0, d1, len, f, u}; m.segAt(d); m.dOf(n, k)
//
// update options (all optional; everything is a pure function of what you pass):
//   front   distance up to which the path is BUILT (default: far ahead). Steps beyond it do not exist yet; the last few
//           before it drop in one by one, as if hammered. Drive it from the music (a step per hammer hit).
//   doors   0..1: how far every door stands open (swing it on the snare)
//   decor   0..1: how much of the surrounding house exists (cells grow in from nothing, nearest first)
//   glow    0..1: brightness of the lit windows and candles (twinkle it on the banjo)
//   reach   how many cells around the walker are built (default 3; 4 is grander and slower)
//   sight   a Vector3 (the camera position, for far cameras like 'crane' and 'side'): the house between it and the
//           walker is left out, so the walker is never hidden
// plan(n) may force segment n's type (and a hall's room) so that turns of the house land on the music:
//   rooms: 'arch' (default), 'ceiling' (a stair that climbs to the ceiling), 'drop' (a door onto a drop),
//          'window' (a window into another room), 'painted' (a door painted on a wall), 'chandelier', 'empty'
// rig modes: 'walk' (first person), 'follow' (behind and above), 'side', 'well' (straight down gravity),
//            'crane' (far, narrow lens: the isometric Escher print)
//
// ADDED (song 10). Everything above works as before; these are extra:
//   plan(n) may also give: { type: 'flight', steps: 13 } (a flight of that many steps), { ..., turn: true|false }
//     (force or forbid a corner), { side: 1|-1 } (which side of a hall its room stands on), and more rooms:
//     'sky' (a low plaster sky with clouds), 'down' (a stair you climb to go down), 'swap' (the pantry and the parlour,
//     trading places), 'bath' (a chandelier in the bathtub), 'loop' (a cloister: a corridor that comes back to itself),
//     'landing' (the one finished part: balustrade, rug, a folded coat, nails), 'home' (a finished room with a roof,
//     a lamp, a chair), 'ballroom' (three chandeliers), 'nodoor' (a room with no door).
//   looks.tub (optional): the porcelain of the bathtub (default: the roof's look)
//   more update options:
//     escher  0..1 (default 1): every flight is also a stair for upside-down gravity underneath, and every hall carries
//             a stair for sideways gravity on its outer wall (Relativity)
//     bulbs   0..1 circus marquee bulbs on the handrails; chase: a number (bulb chase phase, e.g. the hat count)
//     swap    the rooms of 'swap' trade places once per unit (pure: pass a count, e.g. music.index(...) + easing)
//     swing   radians: chandeliers sway   ·   splash 0..1: the bath splashes   ·   nails: how many nails glint
//     lamp    0..1: the lamp of 'home'      ·   tint: a colour the lit windows lean toward ('#9fd0ff' colder)
//     tintK   0..1 how far   ·   hot: Vector3 and hotK 0..1: windows near that point burn warm (a dragon's warmth)
//     hide    true: build nothing (the group stays empty this frame)
//     density 0..1 (default 1): the share of the surrounding cells that are built
//     cut     with sight: a cutaway; cells nearer the camera than the walker by more than `cut` units are left out
//   m.stepAt(n, which, i)   step i of segment n's stair: which = 'main' (a flight's own), 'under' (the upside-down
//                           stair beneath a flight) or 'wall' (a hall's sideways stair): {pos, up, fwd, count} or null
//   m.side(n)               the side (+1/-1 along frame.right) on which hall n keeps its room
//   m.penrose(cfg)          the endless staircase (see below)
//
// THE ENDLESS STAIRCASE. const P = m.penrose({ origin, r, u, f, view, n: 7, rise: 0.42, run: 0.78, w: 2.4 })
//   A square stair of four flights and four landings around a well, in the frame (r, u, f) at origin. It climbs for
//   ever, but every turn it also comes toward `view` (a unit vector in world space, from the stair toward the camera)
//   exactly as far as it rose, so seen along `view` turn q+1 lies exactly on turn q: a Shepard tone in architecture.
//   P.at(j)              walker on step j (float; one turn = P.per steps): {foot, up, fwd}
//   P.axis(j)            the point on the stair's axis level with step j (aim the camera here, from axis + view * dist)
//   P.update(j, o)       build the stair around step j into the mansion's pools instead of the house:
//                        o = { back: turns kept below (1.5), ahead: steps built ahead (front), doors, glow, bulbs, chase,
//                              props: { window: 0..1, echo: 0..1, unbuilt: 0..1 } }
//   P.per, P.lift        steps per turn, distance travelled along `view` per turn
import * as THREE from 'three';
import { clamp, lerp, hash, backOut, easeOut } from './util.js';

const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const h3 = (x, y, z, k = 0) => hash(x * 12.9898 + y * 78.233 + z * 37.719 + k * 4.581);
const BULB = ['#ff5a4e', '#ffd257', '#62d5ff', '#fff4e0'].map(c => new THREE.Color(c));

// the lit windows, candles and bulbs: per-instance colour, a global gain, a lean toward a tint, warmth near a point,
// and the same distance fog the shaders use
const GLOW_VERT = /* glsl */ `
varying vec3 vCol; varying vec3 vWorldPos;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
#endif
  vCol = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  vCol = instanceColor;
#endif
  vec4 wp = m * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor, uTint, uWarm, uHot; uniform float uGain, uTintK, uHotK, uHotR; uniform vec4 uDistFog;
varying vec3 vCol; varying vec3 vWorldPos;
void main() {
  vec3 c = uColor * vCol;
  c = mix(c, uTint * max(max(vCol.r, vCol.g), vCol.b), uTintK);
  float hd = distance(vWorldPos, uHot) / uHotR;
  c = mix(c, uWarm * (1.4 + 0.6 * uHotK), uHotK * exp(-hd * hd));
  c *= uGain;
  float fd = distance(vWorldPos, cameraPosition) * uDistFog.a;
  gl_FragColor = vec4(mix(c, uDistFog.rgb, 1.0 - exp(-fd * fd)), 1.0);
}`;

export function makeMansion(ctx, opts = {}) {
  const C = opts.cell || 6, W = 2.4, seed = opts.seed || 1;
  const L = { step: 'marquetry', wall: 'paper-layers', wall2: 'fresco-plaster', trim: 'copperplate', column: 'terrazzo', roof: 'blue-willow', door: 'screenprint-pop', glow: '#ffd9a0', ...(opts.looks || {}) };
  const looks = ctx.looks;
  const group = new THREE.Group(); group.name = 'mansion';

  // ---------- geometry (unit sized, scaled per instance) ----------
  const own = [];
  const mk = g => { own.push(g); return g; };
  const gBox = mk(new THREE.BoxGeometry(1, 1, 1));
  const gCyl = mk(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
  const gCone = mk(new THREE.ConeGeometry(0.5, 1, 14));
  const gBall = mk(new THREE.SphereGeometry(0.5, 10, 8));
  const gPyr = mk(new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4, 1).rotateY(Math.PI / 4));   // a hip roof over a unit square
  // a wall panel 1 x 1 (origin at the bottom middle) with an arched opening
  const gArch = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 1); s.lineTo(-0.5, 1); s.lineTo(-0.5, 0);
    const hole = new THREE.Path();
    hole.moveTo(-0.3, 0); hole.lineTo(-0.3, 0.5); hole.absarc(0, 0.5, 0.3, Math.PI, 0, true); hole.lineTo(0.3, 0); hole.lineTo(-0.3, 0);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -0.5);
    return mk(g);
  })();

  // ---------- instance pools ----------
  const CAP = { step: 4400, wall: 3000, wall2: 2000, trim: 9000, column: 1300, roof: 320, roof4: 320, knob: 900, arch: 900, arch2: 500, door: 320, glow: 2600, tub: 120, tubc: 120 };
  const pools = {};
  const pool = (name, geom, mat) => {
    const mesh = new THREE.InstancedMesh(geom, mat, CAP[name]);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0;
    group.add(mesh);
    pools[name] = { mesh, n: 0, base: 0, name };
  };
  pool('step', gBox, looks.mat(L.step));
  pool('wall', gBox, looks.mat(L.wall));
  pool('wall2', gBox, looks.mat(L.wall2));
  pool('trim', gBox, looks.mat(L.trim));
  pool('column', gCyl, looks.mat(L.column));
  pool('roof', gCone, looks.mat(L.roof));
  pool('roof4', gPyr, looks.mat(L.roof));
  pool('knob', gBall, looks.mat(L.trim));
  pool('arch', gArch, looks.mat(L.wall));
  pool('arch2', gArch, looks.mat(L.wall2));
  pool('door', gBox, looks.mat(L.door));
  pool('tub', gBox, looks.mat(L.tub || L.roof));          // porcelain (looks.tub, else the roof's look)
  pool('tubc', gCyl, looks.mat(L.tub || L.roof));
  const glowBase = new THREE.Color(L.glow);
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG,
    uniforms: { uColor: { value: new THREE.Color(L.glow) }, uGain: { value: 1 }, uTint: { value: new THREE.Color('#9fd0ff') }, uTintK: { value: 0 },
      uWarm: { value: new THREE.Color('#ff8a3a') }, uHot: { value: new THREE.Vector3(0, -1e5, 0) }, uHotK: { value: 0 }, uHotR: { value: 14 },
      uDistFog: looks.shared?.uDistFog || { value: new THREE.Vector4() } },
  });
  pool('glow', gBall, glowMat);
  pools.glow.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP.glow * 3).fill(1), 3);
  pools.glow.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const POOLS = Object.keys(pools);

  // ---------- emitting instances ----------
  const mB = new THREE.Matrix4(), mL = new THREE.Matrix4(), mT = new THREE.Matrix4();
  const q = new THREE.Quaternion(), eu = new THREE.Euler(), vp = new THREE.Vector3(), vs = new THREE.Vector3();
  const WHITE = new THREE.Color(1, 1, 1);
  let sink = null;                            // where emit() writes: a pool-direct writer or a cell recorder
  let col = WHITE;                            // colour of the next glow instance
  // one element in the local frame of basis mB: position, euler rotation, scale
  function emit(name, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    vp.set(x, y, z); vs.set(sx, sy, sz); q.setFromEuler(eu.set(rx, ry, rz));
    mT.multiplyMatrices(mB, mL.compose(vp, q, vs));
    sink(name, mT, col);
  }
  function glowC(c, x, y, z, sx, sy = sx, sz = sx) { col = c; emit('glow', x, y, z, sx, sy, sz); col = WHITE; }
  const direct = (name, m, c) => {
    const p = pools[name];
    if (p.n >= CAP[name]) return;
    if (name === 'glow') p.mesh.setColorAt(p.n, c || WHITE);
    p.mesh.setMatrixAt(p.n++, m);
  };
  // basis with columns (right, up, forward) at origin o
  function basis(o, r, u, f) { mB.makeBasis(r, u, f).setPosition(o); }

  // ---------- the path ----------
  const segs = [];
  const st = { P: new THREE.Vector3(0, 0, 0), f: 2, u: 1, d: 0, lastTurn: 0 };
  function ensure(n) {
    while (segs.length <= n) {
      const i = segs.length;
      let want = opts.plan ? opts.plan(i) : undefined;
      if (typeof want === 'string') want = { type: want };
      let type = want?.type, room = want?.room;
      const h = h3(i, seed, 7), h2 = h3(i, seed, 13);
      if (!type) type = i < 2 ? 'flight' : h < 0.52 ? 'flight' : h < 0.84 ? 'hall' : 'twist';
      if (type === 'twist' && segs[i - 1]?.type === 'twist') type = 'hall';
      // corners: now and then the way turns onto the third axis (never twice in a row, never into a twist)
      let f = st.f;
      const third = 3 - st.f - st.u;
      if (want?.turn || (want?.turn !== false && i - st.lastTurn > 1 && type !== 'twist' && h2 < 0.38 && i > 1)) { f = third; st.lastTurn = i; }
      const u = st.u;
      const fv = AX[f], uv = AX[u], rv = new THREE.Vector3().crossVectors(uv, fv);
      const A = st.P.clone();
      const s = { n: i, type, room: room || (type === 'hall' ? ['arch', 'arch', 'ceiling', 'drop', 'window', 'painted', 'chandelier', 'empty'][Math.floor(h3(i, seed, 21) * 8)] : null),
        f, u, fv, uv, rv, A, d0: st.d, steps: type === 'flight' ? (want?.steps || NS) : 0,
        side: want?.side || (h3(i, seed, 31) < 0.5 ? -1 : 1) };
      if (type === 'flight') { s.len = Math.hypot(2 * C, C); st.P.addScaledVector(fv, 2 * C).addScaledVector(uv, C); }
      else { s.len = C; st.P.addScaledVector(fv, C); }
      if (type === 'twist') {
        const nu = 3 - f - u;                                   // gravity turns onto the third axis
        s.u2 = nu; s.uv2 = AX[nu];
        s.phi = rv.dot(AX[nu]) > 0 ? -Math.PI / 2 : Math.PI / 2;    // roll about forward that carries up onto it
        st.u = nu;
      }
      st.f = f;
      s.d1 = st.d = s.d0 + s.len;
      segs.push(s);
    }
    return segs[n];
  }
  function segAt(d) {
    d = Math.max(0, d);
    ensure(8);
    while (segs[segs.length - 1].d1 <= d) ensure(segs.length + 8);
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (segs[m].d1 <= d) lo = m + 1; else hi = m; }
    return segs[lo];
  }
  // foot point of segment s at k (0..1) into out; returns out
  function footOf(s, k, out) {
    out.copy(s.A);
    if (s.type === 'flight') out.addScaledVector(s.fv, k * 2 * C).addScaledVector(s.uv, C * clamp((k - 0.1) / 0.8));
    else out.addScaledVector(s.fv, k * C);
    return out;
  }
  function upOf(s, k, out) {
    if (s.type !== 'twist') return out.copy(s.uv);
    const a = clamp(k) * Math.PI / 2;
    return out.copy(s.uv).multiplyScalar(Math.cos(a)).addScaledVector(s.uv2, Math.sin(a)).normalize();
  }
  const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3();
  function frame(d) {
    d = Math.max(0, d);
    const s = segAt(d), k = (d - s.d0) / s.len;
    const foot = footOf(s, k, new THREE.Vector3());
    // up and forward are blended across a short window so corners and landings turn smoothly
    const up = new THREE.Vector3();
    for (const dd of [-1.2, 0, 1.2]) { const s2 = segAt(d + dd); up.add(upOf(s2, (Math.max(0, d + dd) - s2.d0) / s2.len, tA)); }
    up.normalize();
    const sa = segAt(d + 2.2), sb = segAt(Math.max(0, d - 0.6));
    footOf(sa, (d + 2.2 - sa.d0) / sa.len, tB); footOf(sb, (Math.max(0, d - 0.6) - sb.d0) / sb.len, tC);
    const fwd = tB.clone().sub(tC);
    fwd.addScaledVector(up, -fwd.dot(up) * 0.55).normalize();          // mostly level: look along the way, not up the slope
    const right = new THREE.Vector3().crossVectors(up, fwd).normalize();
    return { foot, eye: foot.clone().addScaledVector(up, 1.7), fwd, up, right, n: s.n, k, type: s.type, room: s.room, seg: s };
  }
  function rig(d, mode = 'walk', o = {}) {
    const f = frame(d);
    if (mode === 'follow') {
      const b = frame(Math.max(0, d - (o.back ?? 5)));
      return { pos: b.eye.clone().addScaledVector(b.up, o.height ?? 2.4).addScaledVector(b.right, o.side ?? 1.2), target: f.eye.clone().addScaledVector(f.fwd, 2), up: f.up, fov: o.fov ?? 52 };
    }
    if (mode === 'side') return { pos: f.foot.clone().addScaledVector(f.right, o.dist ?? 11).addScaledVector(f.up, o.height ?? 2.5), target: f.foot.clone().addScaledVector(f.up, 1.4), up: f.up, fov: o.fov ?? 42 };
    if (mode === 'well') return { pos: f.foot.clone().addScaledVector(f.up, o.height ?? 16).addScaledVector(f.fwd, -0.01), target: f.foot.clone(), up: f.fwd, fov: o.fov ?? 55 };
    if (mode === 'crane') {
      const dir = new THREE.Vector3(o.x ?? 1, o.y ?? 0.82, o.z ?? 1).normalize();
      if (o.orbit) dir.applyAxisAngle(AX[1], o.orbit);
      return { pos: f.foot.clone().addScaledVector(dir, o.dist ?? 46), target: f.foot.clone().addScaledVector(f.up, 1), up: o.worldUp === false ? f.up : AX[1], fov: o.fov ?? 20 };
    }
    return { pos: f.eye.clone().addScaledVector(f.up, o.height ?? 0), target: f.eye.clone().addScaledVector(f.fwd, 6).addScaledVector(f.up, o.pitch ?? -0.2), up: f.up, fov: o.fov ?? 62 };
  }

  // ---------- building the path's own architecture ----------
  const NS = 12;
  // how far "in" an element at path distance d is: 0 not built, 1 standing; the last few drop in
  let FRONT = Infinity, ESCHER = 1, BULBS = 0, CHASE = 0, SWAP = 0, SWING = 0, SPLASH = 0, NAILS = 0, LAMP = 0;
  const inK = d => FRONT === Infinity ? 1 : clamp((FRONT - d) / 2.2);
  const bulbCol = new THREE.Color();
  function bulb(i, x, y, z, s = 0.1) {
    if (BULBS <= 0) return;
    const on = ((i + Math.floor(CHASE)) % 3 + 3) % 3 === 0 ? 1 : 0.22;
    bulbCol.copy(BULB[((i % 4) + 4) % 4]).multiplyScalar(BULBS * on * 1.6);
    glowC(bulbCol, x, y, z, s);
  }
  // flight geometry (local, in the segment's basis)
  const flightDims = s => { const ns = s.steps || NS; return { ns, run: 0.8 * 2 * C / ns, rise: C / ns, T: 0.3 }; };
  function buildSeg(s) {
    basis(s.A, s.rv, s.uv, s.fv);
    const a = inK(s.d0);
    if (a > 0) emit('wall', 0, -0.15 - (1 - backOut(a)) * 3, 0, W + 0.9, 0.3, 2.4);                 // the landing every segment starts from
    if (s.type === 'flight') {
      const { ns, run, rise, T } = flightDims(s);
      const slope = Math.atan2(C, 0.8 * 2 * C), dPer = s.len / (ns + 2), hh = rise + ESCHER * (rise + T);
      for (let i = 0; i < ns; i++) {
        const k = inK(s.d0 + (i + 1.5) * dPer);
        if (k <= 0) continue;
        const e = backOut(k), drop = (1 - e) * 2.5, z = 0.1 * 2 * C + (i + 0.5) * run, y = (i + 1) * rise;
        const tilt = (1 - Math.min(1, e)) * (h3(s.n, i, 3) - 0.5) * 1.2;
        emit('step', 0, y - hh * 0.5 + drop, z, W * (0.6 + 0.4 * Math.min(1, e)), hh, run * 1.02, 0, 0, tilt);
        // balusters (every step), and upside-down ones beneath for the other gravity
        for (const sx of [-1, 1]) {
          emit('trim', sx * (W / 2 - 0.07), y + 0.5 + drop, z, 0.06, 1.0, 0.06);
          if (ESCHER > 0.05 && i % 2 === 1) emit('trim', sx * (W / 2 - 0.07), y - hh - 0.5 * ESCHER + drop, z, 0.06, 1.0 * ESCHER, 0.06);
          if (i % 2 === 0) bulb(i + (sx > 0 ? 2 : 0), sx * (W / 2 - 0.07), y + 1.08 + drop, z, 0.1);
        }
      }
      const r = inK(s.d1 - 1.5), len = Math.hypot(C, 0.8 * 2 * C);
      if (r > 0) for (const sx of [-1, 1]) {
        emit('trim', sx * (W / 2 - 0.07), C / 2 + 1.02, C, 0.12, 0.1, len * r, -slope, 0, 0);
        if (ESCHER > 0.05) emit('trim', sx * (W / 2 - 0.07), C / 2 - hh - ESCHER * 1.0 + rise * 0.5, C, 0.1, 0.08, len * r, -slope, 0, 0);
      }
      // newel posts with knobs at the foot and the head of the flight
      const n0 = inK(s.d0 + dPer), n1 = inK(s.d1 - dPer);
      for (const sx of [-1, 1]) {
        if (n0 > 0) { const e = backOut(n0); emit('column', sx * (W / 2 - 0.07), 0.65 * e, 0.1 * 2 * C - 0.1, 0.2, 1.3 * e, 0.2); emit('knob', sx * (W / 2 - 0.07), 1.38 * e, 0.1 * 2 * C - 0.1, 0.24, 0.24, 0.24); }
        if (n1 > 0) { const e = backOut(n1); emit('column', sx * (W / 2 - 0.07), C + 0.65 * e, 0.9 * 2 * C + 0.1, 0.2, 1.3 * e, 0.2); emit('knob', sx * (W / 2 - 0.07), C + 1.38 * e, 0.9 * 2 * C + 0.1, 0.24, 0.24, 0.24); }
      }
    } else if (s.type === 'hall') {
      const k = inK(s.d0 + s.len * 0.5);
      if (k > 0) {
        const e = backOut(k);
        emit('wall', 0, -0.15 - (1 - e) * 3, C / 2, W + 0.9, 0.3, C - 2.4);
        if (s.room !== 'loop' && s.room !== 'home' && s.room !== 'landing') emit('arch', 0, 0, 1.25, (W + 2.2) * e, 4.2 * e, 0.35);
        buildRoom(s, e);
        if (ESCHER > 0.05 && s.room !== 'home' && s.room !== 'landing' && s.room !== 'loop') wallStair(s, e);
      }
    } else {                                                             // twist: planks rolling a quarter turn
      const NP = 12;
      for (let j = 0; j < NP; j++) {
        const kk = (j + 0.5) / NP, k = inK(s.d0 + kk * s.len);
        if (k <= 0) continue;
        const e = backOut(k), a2 = kk * s.phi, z = 1.2 + kk * (C - 2.4) + 0.0;
        const cx = Math.sin(a2) * 0.125, cy = -Math.cos(a2) * 0.125;
        emit('step', cx, cy - (1 - e) * 2.5, z, W + 0.5, 0.25, (C - 2.4) / NP * 0.82, 0, 0, a2);
        if (j % 2 === 0) for (const sx of [-1, 1]) {
          const px = Math.cos(a2) * sx * (W / 2 + 0.2) - Math.sin(a2) * 0.5, py = Math.sin(a2) * sx * (W / 2 + 0.2) + Math.cos(a2) * 0.5;
          emit('trim', px, py, z, 0.09, 1.0, 0.09, 0, 0, a2);
          if (j % 4 === 0) bulb(j + (sx > 0 ? 1 : 0), px * 1.0 - Math.sin(a2) * 0.55, py + Math.cos(a2) * 0.55, z, 0.1);
        }
      }
    }
  }
  // the sideways stair on a hall's outer wall (gravity along -side * right): the wall is its floor
  const WS = { n: 8, rise: 0.32, run: 0.5 };
  function wallStairLocal(s, i, out) {           // local position of the top of step i, and the stair's up (local)
    const sd = -s.side, x = sd * (W / 2 + 0.95);
    out.set(x + sd * (i + 1) * WS.rise * ESCHER, 0.4 + (i + 0.5) * WS.run, C / 2);
    return out;
  }
  function wallStair(s, e) {
    const sd = -s.side, x = sd * (W / 2 + 0.85);
    emit('wall2', x, 2.1 * e, C / 2, 0.22, 4.2 * e, 2.6);                    // the wall: a floor for someone else
    for (let i = 0; i < WS.n; i++) {
      const out = ESCHER * (i + 1) * WS.rise;
      emit('step', x + sd * (0.11 + out / 2), (0.4 + (i + 0.5) * WS.run) * e, C / 2, out, WS.run * 1.02, 1.6);
      if (i % 2 === 0) emit('trim', x + sd * (0.11 + out + 0.5 * ESCHER), (0.4 + (i + 0.5) * WS.run) * e, C / 2 - 0.75, 1.0 * ESCHER, 0.05, 0.05);
    }
  }
  // what a hall holds: the rooms of the song
  function buildRoom(s, e) {
    const side = s.side, X = side * (W / 2 + 0.45);
    if (s.room !== 'loop' && s.room !== 'home' && s.room !== 'landing') {
      for (const sx of [-1, 1]) emit('column', sx * (W / 2 + 0.3), 2.1 * e, C - 1.25, 0.34, 4.2 * e, 0.34);
      emit('trim', 0, 4.3 * e, C - 1.25, W + 1.3, 0.22, 0.4);
    }
    if (s.room === 'ceiling') {                    // a stair that climbs to the ceiling
      for (let i = 0; i < 9; i++) emit('step', X + side * (0.6 + i * 0.36), (i + 0.5) * 0.48 * e, C / 2, 0.36, 0.48 * e, 1.5);
      emit('wall2', X + side * 2.2, 4.5 * e, C / 2, 4.2, 0.3, 3.4);
    } else if (s.room === 'drop') {                // a door that opens onto a drop
      doorAt(X + side * 0.1, 0, C / 2, Math.PI / 2 * side, e, s.n);
    } else if (s.room === 'window') {              // a window into another room
      windowWall('wall2', X, C / 2, side, e);
      emit('glow', X + side * 2.2, 1.9, C / 2, 0.5 * e, 0.5 * e, 0.5 * e);
      emit('wall', X + side * 2.4, -0.15, C / 2, 3.6, 0.3, 3.4);
    } else if (s.room === 'painted') {             // a door painted on a wall
      emit('wall2', X, 2 * e, C / 2, 0.2, 4 * e, 3.4);
      emit('door', X - side * 0.11, 1.3 * e, C / 2, 0.04, 2.6 * e, 1.3);
      for (const sz of [-1, 1]) emit('trim', X - side * 0.13, 1.3 * e, C / 2 + sz * 0.7, 0.03, 2.7 * e, 0.08);
      emit('trim', X - side * 0.13, 2.66 * e, C / 2, 0.03, 0.08, 1.48);
      emit('knob', X - side * 0.14, 1.25 * e, C / 2 + 0.45, 0.05, 0.12, 0.12);
    } else if (s.room === 'chandelier') {
      chandelier(0, 4.3, C / 2, e, SWING, 1);
    } else if (s.room === 'ballroom') {             // three chandeliers in a row, swaying in three
      for (let j = 0; j < 3; j++) chandelier(0, 4.6, 1.3 + j * 1.7, e * 0.8, SWING * (j % 2 ? -1 : 1), 0.8);
      for (const sx of [-1, 1]) for (let j = 0; j < 3; j++) emit('column', sx * (W / 2 + 0.5), 2.2 * e, 1.3 + j * 1.7, 0.3, 4.4 * e, 0.3);
    } else if (s.room === 'empty') {               // a room with nothing in it, for someone who hasn't come yet
      for (const sx of [-1, 1]) emit('wall2', sx * (W / 2 + 0.55), 2 * e, C / 2, 0.16, 4 * e, 3.2);
    } else if (s.room === 'nodoor') {              // a room with no door: four walls, a lit window high up
      const cx = X + side * 1.6;
      for (const sz of [-1, 1]) emit('wall', cx, 1.8 * e, C / 2 + sz * 1.4, 3.0, 3.6 * e, 0.2);
      for (const sx of [-1, 1]) emit('wall', cx + sx * 1.4, 1.8 * e, C / 2, 0.2, 3.6 * e, 2.8);
      emit('roof4', cx, 3.6 * e + 0.7, C / 2, 3.3, 1.4 * e, 3.3);
      emit('glow', cx - side * 1.45, 2.6 * e, C / 2, 0.06, 0.5 * e, 0.5 * e);
    } else if (s.room === 'sky') {                 // thirteen steps up to a sky made of plaster
      emit('wall2', 0, 4.6 * e + 0.15, C / 2, W + 3.2, 0.3, C - 0.6);
      const cl = new THREE.Color('#dfe9ff');
      for (let j = 0; j < 9; j++) {
        const cx = (h3(s.n, j, 1) - 0.5) * (W + 2.2), cz = 0.6 + h3(s.n, j, 2) * (C - 1.2), r = 0.35 + 0.35 * h3(s.n, j, 3);
        for (let b = 0; b < 3; b++) glowC(cl.clone().multiplyScalar(0.55), cx + (b - 1) * r * 0.8, 4.45 * e - r * 0.25, cz, r * (b === 1 ? 1.2 : 0.8), r * 0.55, r * 0.8);
      }
    } else if (s.room === 'down') {                // a stair you climb to come down
      const sx = X + side * 1.3;
      for (let i = 0; i < 4; i++) emit('step', sx, (i + 0.5) * 0.42 * e, 0.9 + i * 0.5, 1.4, (i + 1) * 0.42 * e, 0.5);
      for (let i = 0; i < 8; i++) { const y = (4 - i) * 0.42; emit('step', sx, (y - 1.2) * e, 2.9 + i * 0.36, 1.4, 2.4, 0.36); }
      emit('wall', sx, 4.2 * e, 4.2, 1.8, 0.2, 2.6);                              // a ceiling it never reaches
      for (const s2 of [-1, 1]) emit('trim', sx + s2 * 0.72, 1.6 * e, 2.7, 0.06, 1.0, 0.06);
    } else if (s.room === 'swap') {                // the pantry and the parlour trade places on Sundays
      const k = SWAP - Math.floor(SWAP), flip = Math.floor(SWAP) % 2, ease = k * k * (3 - 2 * k);
      for (let rm = 0; rm < 2; rm++) {
        const slot = (rm + flip) % 2, other = 1 - slot;
        const z0 = 1.4 + slot * 3.2, z1 = 1.4 + other * 3.2, z = lerp(z0, z1, ease);
        const out = Math.sin(ease * Math.PI) * (rm ? 1.6 : -0.0), lift = Math.sin(ease * Math.PI) * (rm ? 0.0 : 0.9);
        smallRoom(X + side * (1.4 + out), lift * e, z, side, e, rm);
      }
    } else if (s.room === 'bath') {                // the chandelier takes a bath in her gown
      const bx = X + side * 1.5, bz = C / 2, ex = e;
      // the floor: tiles and a bath mat
      emit('wall', bx, -0.02, bz, 2.4, 0.06, 3.6);
      emit('door', bx - side * 0.95, 0.03, bz, 0.6, 0.03, 1.0);
      // a clawfoot tub: four paws on short legs, a deep basin, a rolled rim, two taps and a spout
      for (const fx of [-1, 1]) for (const fz of [-1, 1]) {
        emit('tubc', bx + fx * 0.42, 0.2 * ex, bz + fz * 0.95, 0.09, 0.3 * ex, 0.09, fz * 0.25, 0, -fx * 0.25);
        emit('knob', bx + fx * 0.47, 0.07, bz + fz * 1.0, 0.2, 0.14, 0.24);
      }
      emit('tub', bx, 0.38 * ex, bz, 0.9, 0.14, 2.1);                               // the bottom
      for (const sx of [-1, 1]) emit('tub', bx + sx * 0.55, 0.7 * ex, bz, 0.1, 0.72 * ex, 2.4, 0, 0, sx * 0.14);
      emit('tub', bx, 0.7 * ex, bz - 1.2, 1.15, 0.72 * ex, 0.1, -0.12, 0, 0);       // the foot end
      emit('tub', bx, 0.78 * ex, bz + 1.18, 1.15, 0.9 * ex, 0.1, 0.38, 0, 0);       // the sloped back
      for (const sx of [-1, 1]) emit('tubc', bx + sx * 0.62, 1.07 * ex, bz, 0.17, 2.48, 0.17, Math.PI / 2, 0, 0);
      emit('tubc', bx, 1.07 * ex, bz - 1.25, 0.17, 1.36, 0.17, 0, 0, Math.PI / 2);
      emit('tubc', bx, 1.2 * ex, bz + 1.36, 0.17, 1.36, 0.17, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) emit('knob', bx + sx * 0.62, (sz > 0 ? 1.2 : 1.07) * ex, bz + sz * (sz > 0 ? 1.36 : 1.25), 0.2, 0.2, 0.2);
      for (const sx of [-1, 1]) { emit('tubc', bx + sx * 0.2, 1.42 * ex, bz + 1.4, 0.07, 0.42, 0.07); emit('knob', bx + sx * 0.2, 1.66 * ex, bz + 1.4, 0.2, 0.08, 0.2); }
      emit('tubc', bx, 1.5 * ex, bz + 1.22, 0.08, 0.36, 0.08, Math.PI / 2, 0, 0);    // the spout
      // the water (her bath) at the brim
      glowC(new THREE.Color('#5f9fd0').multiplyScalar(0.55), bx, 0.98 * ex, bz, 1.1, 0.03, 2.3);
      // the chandelier, hanging from the ceiling on its chain, lowered into the water up to its waist
      const sw = 0.06 * Math.sin(SWING * 3), cy = 1.05 * ex, top = 4.4;
      emit('knob', bx, top, bz, 0.5, 0.18, 0.5);                                   // the ceiling rose
      emit('trim', bx + Math.sin(sw) * (top - cy) / 2, (top + cy) / 2 + 0.4, bz, 0.04, top - cy - 0.8, 0.04, 0, 0, sw);
      const hx = bx + Math.sin(sw) * (top - cy);
      emit('knob', hx, cy + 0.45, bz, 0.26, 0.5, 0.26);                             // the hub
      emit('column', hx, cy + 0.18, bz, 1.45, 0.06, 1.45);                          // the ring
      const candle = new THREE.Color('#ffcf80'), crystal = new THREE.Color('#eef6ff');
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, ax = Math.cos(a), az = Math.sin(a);
        emit('trim', hx + ax * 0.36, cy + 0.32, bz + az * 0.36, 0.72, 0.035, 0.035, 0, -a, 0.35);    // an arm
        emit('trim', hx + ax * 0.7, cy + 0.4, bz + az * 0.7, 0.05, 0.22, 0.05);                       // a candle
        glowC(candle, hx + ax * 0.7, cy + 0.56, bz + az * 0.7, 0.07, 0.12, 0.07);
        for (let k = 0; k < 2; k++) glowC(crystal, hx + ax * 0.72, cy + 0.06 - k * 0.14, bz + az * 0.72, 0.05, 0.09, 0.05);
      }
      // her gown: strands of crystals draped from the ring over the rim and down the outside of the tub
      for (const sx of [-1, 1]) for (let st = 0; st < 3; st++) for (let k = 0; k < 7; k++) {
        const u = k / 6, z = bz - 0.6 + st * 0.6, x = lerp(hx + sx * 0.7, bx + sx * 0.78, Math.min(1, u * 1.6)), y = u < 0.6 ? lerp(cy + 0.16, 1.2, u / 0.6) : lerp(1.2, 0.45, (u - 0.6) / 0.4);
        glowC(crystal, x, y * ex, z, 0.05, 0.07, 0.05);
      }
      if (SPLASH > 0) for (let i = 0; i < 14; i++) {                               // a splash
        const a = h3(i, s.n, 3) * Math.PI * 2, sp = 0.6 + h3(i, 2, s.n) * 0.9, k = SPLASH;
        glowC(new THREE.Color('#bfe6ff'), bx + Math.cos(a) * sp * (1 - k) * 1.2, 1.1 + Math.sin((1 - k) * Math.PI) * sp * 1.4, bz + Math.sin(a) * sp * (1 - k) * 1.2, 0.07 * k + 0.02);
      }
    } else if (s.room === 'loop') {                // a corridor that comes back to itself: a cloister round a well
      emit('wall', 0, -0.16, C / 2, 5.6 * e, 0.3, 5.6 * e);
      emit('column', 0, 2.2 * e, C / 2, 1.1, 4.4 * e, 1.1);                        // the middle
      emit('knob', 0, 4.5 * e, C / 2, 1.2, 0.6, 1.2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) emit('column', sx * 2.5, 2.2 * e, C / 2 + sz * 2.5, 0.36, 4.4 * e, 0.36);
      for (let j = 0; j < 4; j++) {                                                 // arches on all four sides, facing in
        const a = j * Math.PI / 2;
        if (j === 0 || j === 2) continue;                                           // the way in and out stays open
        emit(j % 2 ? 'arch2' : 'arch', Math.sin(a) * 2.6, 0, C / 2 + Math.cos(a) * 2.6, 5.2 * e, 4.4 * e, 0.3, 0, a, 0);
      }
      for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; emit('trim', Math.sin(a) * 2.6, 4.5 * e, C / 2 + Math.cos(a) * 2.6, 5.4, 0.2, 0.3, 0, a, 0); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; bulb(i, Math.cos(a) * 1.75, 4.3 * e, C / 2 + Math.sin(a) * 1.75, 0.09); }
    } else if (s.room === 'landing') {             // the one part of the house that is done
      emit('wall2', 0, -0.05, C / 2, W + 2.4, 0.1, C - 1.0);                       // polished boards
      emit('door', 0, 0.03, C / 2, W - 0.2, 0.03, 2.6);                             // a rug
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 9; i++) emit('trim', sx * (W / 2 + 1.05), 0.5, 0.9 + i * 0.52, 0.07, 1.0, 0.07);
        emit('trim', sx * (W / 2 + 1.05), 1.04, C / 2, 0.14, 0.1, C - 1.6);
        for (const z of [0.6, C - 0.6]) { emit('column', sx * (W / 2 + 1.05), 0.65, z, 0.22, 1.3, 0.22); emit('knob', sx * (W / 2 + 1.05), 1.38, z, 0.26, 0.26, 0.26); }
      }
      // the coat, folded for a pillow
      const cx = side * 0.55, cz = C / 2 + 1.0;
      emit('door', cx, 0.1, cz, 1.2, 0.16, 0.7, 0, 0.18, 0);
      emit('door', cx + 0.03, 0.26, cz + 0.02, 1.1, 0.14, 0.62, 0, 0.22, 0.04);
      emit('knob', cx - 0.3, 0.27, cz + 0.12, 0.09, 0.09, 0.09);
      // nails in the boards, glinting one by one
      for (let i = 0; i < 12; i++) {
        const nx = (h3(i, s.n, 4) - 0.5) * (W + 1.6), nz = 0.8 + h3(i, s.n, 5) * (C - 1.6), lit = clamp(NAILS - i);
        if (lit > 0) glowC(new THREE.Color('#ffe7b8').multiplyScalar(lit), nx, 0.02, nz, 0.06, 0.03, 0.06);
      }
    } else if (s.room === 'home') {                // a finished room: walls, a roof, a lamp, a chair
      const hx = 0, hz = C / 2, R = 2.3, H = 3.2;
      emit('wall2', hx, -0.05, hz, 2 * R, 0.1, 2 * R);
      for (const sx of [-1, 1]) emit('wall', hx + sx * R, H / 2 * e, hz, 0.2, H * e, 2 * R);
      emit('wall', hx, H / 2 * e, hz + R, 2 * R, H * e, 0.2);                       // the far wall with a window
      emit('glow', hx, 1.9 * e, hz + R + 0.02, 1.1, 1.0, 0.05);
      emit('trim', hx, 1.9 * e, hz + R + 0.06, 0.08, 1.1, 0.08); emit('trim', hx, 1.9 * e, hz + R + 0.06, 1.2, 0.08, 0.08);
      for (const sx of [-1, 1]) emit('wall', hx + sx * (R * 0.65), H / 2 * e, hz - R, R * 0.7, H * e, 0.2);   // the front, with a doorway
      emit('wall', hx, (H - 0.35) * e, hz - R, R * 0.6, 0.7, 0.2);
      emit('roof4', hx, H * e + 0.9, hz, 2 * R + 0.6, 1.8 * e, 2 * R + 0.6);
      emit('trim', hx, H * e + 0.05, hz, 2 * R + 0.4, 0.14, 2 * R + 0.4);
      // the lamp and the chair
      const lamp = new THREE.Color('#ffcf8a').multiplyScalar(0.3 + 1.4 * LAMP);
      emit('column', hx + 1.2, 0.7, hz + 1.2, 0.06, 1.4, 0.06);
      emit('roof', hx + 1.2, 1.6, hz + 1.2, 0.6, 0.45, 0.6);
      glowC(lamp, hx + 1.2, 1.4, hz + 1.2, 0.3);
      emit('wall2', hx - 0.9, 0.45, hz + 1.0, 0.8, 0.12, 0.8); emit('wall2', hx - 0.9, 0.95, hz + 1.36, 0.8, 0.9, 0.1);
      for (const fx of [-1, 1]) for (const fz of [-1, 1]) emit('trim', hx - 0.9 + fx * 0.34, 0.22, hz + 1.0 + fz * 0.34, 0.06, 0.44, 0.06);
    }
  }
  // a chandelier hanging from (x, top, z), swaying by `sw` radians about the forward axis
  function chandelier(x, top, z, e, sw, sc) {
    const len = 1.4 * e * sc, cx = x + Math.sin(sw) * len, cy = top - Math.cos(sw) * len;
    emit('trim', (x + cx) / 2, (top + cy) / 2, z, 0.05, len, 0.05, 0, 0, sw);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; emit('glow', cx + Math.cos(a) * 0.7 * sc, cy + 0.1, z + Math.sin(a) * 0.7 * sc, 0.16 * e * sc, 0.22 * e * sc, 0.16 * e * sc); }
    emit('column', cx, cy, z, 1.5 * e * sc, 0.08, 1.5 * e * sc);
    emit('knob', cx, cy - 0.25 * sc, z, 0.3 * sc, 0.4 * sc, 0.3 * sc);
  }
  // a small open-fronted room facing the corridor: 0 = the pantry (shelves, jars), 1 = the parlour (armchair, lamp)
  function smallRoom(x, y, z, side, e, kind) {
    const wn = kind ? 'wall2' : 'wall';
    emit(wn, x, y - 0.1, z, 2.2, 0.2, 2.8);
    emit(wn, x + side * 1.1, y + 1.5 * e, z, 0.2, 3.0 * e, 2.8);
    for (const sz of [-1, 1]) emit(wn, x, y + 1.5 * e, z + sz * 1.4, 2.2, 3.0 * e, 0.2);
    emit('roof4', x, y + 3.0 * e + 0.5, z, 2.5, 1.0 * e, 3.0);
    if (kind === 0) {
      for (let j = 0; j < 3; j++) {
        emit('trim', x + side * 0.75, y + 0.7 + j * 0.75, z, 0.5, 0.06, 2.4);
        for (let i = 0; i < 5; i++) emit('column', x + side * 0.75, y + 0.93 + j * 0.75, z - 1.0 + i * 0.5, 0.26, 0.4 + 0.1 * ((i + j) % 2), 0.26);
      }
    } else {
      emit('wall2', x + side * 0.35, y + 0.4, z - 0.4, 0.9, 0.5, 0.9); emit('wall2', x + side * 0.75, y + 0.9, z - 0.4, 0.2, 1.0, 0.9);
      for (const sz of [-1, 1]) emit('wall2', x + side * 0.35, y + 0.7, z - 0.4 + sz * 0.45, 0.9, 0.4, 0.15);
      emit('column', x + side * 0.5, y + 0.75, z + 0.8, 0.05, 1.5, 0.05); emit('roof', x + side * 0.5, y + 1.6, z + 0.8, 0.5, 0.4, 0.5);
      glowC(new THREE.Color('#ffd9a0'), x + side * 0.5, y + 1.42, z + 0.8, 0.22);
      emit('door', x + side * 0.99, y + 1.8, z, 0.04, 0.8, 1.0);                   // a portrait
    }
  }
  let DOORS = 0.3;
  // a door frame with its panel, standing at local (x, y, z), facing angle ry
  function doorAt(x, y, z, ry, e, key) {
    const c = Math.cos(ry), sn = Math.sin(ry), w = 1.3, hgt = 2.7 * e;
    for (const sx of [-1, 1]) emit('trim', x + c * sx * w / 2, y + hgt / 2, z - sn * sx * w / 2, 0.14, hgt, 0.14, 0, ry, 0);
    emit('trim', x, y + hgt, z, w + 0.14, 0.14, 0.14, 0, ry, 0);
    const open = DOORS * (1.2 + 0.6 * h3(key, 5, 9)), a = ry + open;        // hinge on the -x jamb
    const hx = x - c * w / 2, hz = z + sn * w / 2;
    emit('door', hx + Math.cos(a) * w / 2, y + hgt / 2, hz - Math.sin(a) * w / 2, w - 0.1, hgt - 0.08, 0.07, 0, a, 0);
  }
  // a wall (normal along local x) with a window opening and cross bars
  function windowWall(name, x, z, side, e) {
    emit(name, x, 0.5 * e, z, 0.2, 1.0 * e, 3.4); emit(name, x, 3.4 * e, z, 0.2, 1.2 * e, 3.4);
    for (const sz of [-1, 1]) emit(name, x, 1.9 * e, z + sz * 1.3, 0.2, 1.8 * e, 0.8);
    emit('trim', x, 1.9 * e, z, 0.1, 1.8 * e, 0.07); emit('trim', x, 1.9 * e, z, 0.1, 0.07, 1.8);
  }

  // ---------- the rest of the house: one cell from a hash ----------
  const ORIENT = [];
  for (let ui = 0; ui < 6; ui++) for (let yi = 0; yi < 4; yi++) {
    const u = AX[ui >> 1].clone().multiplyScalar(ui & 1 ? -1 : 1);
    const a = AX[((ui >> 1) + 1) % 3], b = AX[((ui >> 1) + 2) % 3];
    const f = (yi & 1 ? b : a).clone().multiplyScalar(yi & 2 ? -1 : 1);
    ORIENT.push([new THREE.Vector3().crossVectors(u, f), u, f]);
  }
  const cellCache = new Map();
  const cOrigin = new THREE.Vector3();
  const WARM = new THREE.Color('#ffd9a0'), CANDLE = new THREE.Color('#ffc070');
  // a stair of n steps in the current basis, climbing +z from z0, with balusters, a rail and (escher) an underside
  function cellStair(n, w, rise, run, z0, wall) {
    emit(wall, 0, -0.15, z0 - 0.5, w, 0.3, 1.0);
    const hh = rise * 2 + 0.2;
    for (let i = 0; i < n; i++) {
      emit('step', 0, (i + 1) * rise - hh / 2, z0 + (i + 0.5) * run, w, hh, run * 1.02);
      if (i % 2 === 0) for (const sx of [-1, 1]) { emit('trim', sx * (w / 2 - 0.06), (i + 1) * rise + 0.5, z0 + (i + 0.5) * run, 0.06, 1.0, 0.06); emit('trim', sx * (w / 2 - 0.06), (i + 1) * rise - hh - 0.5, z0 + (i + 0.5) * run, 0.06, 1.0, 0.06); }
    }
    const len = Math.hypot(n * rise, n * run), sl = -Math.atan2(rise, run);
    for (const sx of [-1, 1]) {
      emit('trim', sx * (w / 2 - 0.06), n * rise / 2 + 1.02, z0 + n * run / 2, 0.1, 0.09, len, sl, 0, 0);
      emit('column', sx * (w / 2 - 0.06), 0.6, z0 - 0.05, 0.18, 1.2, 0.18); emit('knob', sx * (w / 2 - 0.06), 1.28, z0 - 0.05, 0.22, 0.22, 0.22);
    }
  }
  function buildCell(ix, iy, iz) {
    const key = ix + ',' + iy + ',' + iz;
    let rec = cellCache.get(key);
    if (rec) return rec;
    rec = [];
    const hk = h3(ix, iy, iz, seed);
    if (hk > 0.42) {
      // gravity comes in districts (3 x 3 x 3 cells share one, mostly), so arcades line up and rooms read as quarters
      const kind = Math.floor(h3(ix, iy, iz, seed + 2) * 100);
      const dx = Math.floor(ix / 3), dy = Math.floor(iy / 3), dz = Math.floor(iz / 3);
      const ui = h3(ix, iy, iz, seed + 5) < 0.72 ? Math.floor(h3(dx, dy, dz, seed + 6) * 6) : Math.floor(h3(ix, iy, iz, seed + 1) * 6);
      const yi = kind >= 30 && kind < 44 ? 0 : Math.floor(h3(ix, iy, iz, seed + 7) * 4);
      const [r, u, f] = ORIENT[ui * 4 + yi];
      cOrigin.set((ix + 0.5) * C, (iy + 0.5) * C, (iz + 0.5) * C).addScaledVector(u, -C / 2);        // the middle of the cell's floor
      basis(cOrigin, r, u, f);
      const prev = sink;
      sink = (name, m, c) => rec.push(name, m.clone(), name === 'glow' ? (c || WHITE).clone() : null);
      const wall = h3(ix, iy, iz, seed + 3) < 0.5 ? 'wall' : 'wall2', H = C / 2;
      if (kind < 30) {                                   // stairs; a third of them climb into a ceiling
        cellStair(9, W * 0.85, 0.6, 0.52, -H + 1.0, wall);
        if (kind < 11) emit(wall, 0, C - 0.5, 0, C - 0.4, 0.3, C - 0.4);
        else emit(wall, 0, 5.25, H - 0.35, W, 0.3, 0.7);
      } else if (kind < 44) {                            // an arcade (they line up into long arcades within a district)
        emit(wall, 0, -0.15, 0, C - 0.02, 0.3, C - 0.02);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) emit('column', sx * 2.1, 1.8, sz * 2.1, 0.44, 3.6, 0.44);
        emit(wall === 'wall' ? 'arch' : 'arch2', 0, 0, -2.1, 4.6, 4.6, 0.4);
        emit(wall === 'wall' ? 'arch' : 'arch2', -2.1, 0, 0, 4.6, 4.6, 0.4, 0, Math.PI / 2, 0);
        emit('trim', 0, 4.75, 0, 5.0, 0.3, 5.0);
        if (kind < 37) for (const sx of [-1, 1]) for (const sz of [-1, 1]) emit('knob', sx * 2.1, 5.05, sz * 2.1, 0.4, 0.4, 0.4);
      } else if (kind < 54) {                            // a door that opens onto a drop
        emit(wall, 0, -0.15, -H / 2, C - 1.2, 0.3, H);
        emit(wall, 0, 2.0, -H + 0.3, C - 1.2, 4.0, 0.2);
        doorAt(0, 0, -0.1, 0, 1, ix * 31 + iy * 17 + iz);
        col = CANDLE; emit('glow', 1.6, 2.6, -H + 0.5, 0.3, 0.42, 0.12); col = WHITE;
      } else if (kind < 66) {                            // a room with a window into another room, and a painted door
        emit(wall, 0, -0.15, 0, C - 0.8, 0.3, C - 0.8);
        basis(cOrigin, f, u, r.clone().negate());        // window wall along the back
        windowWall(wall, -H + 0.5, 0, 1, 1);
        basis(cOrigin, r, u, f);
        col = WARM; emit('glow', 0, 1.9, -H + 0.25, 1.3, 1.3, 0.1); col = WHITE;
        emit(wall, -H + 0.5, 2.0, 0, 0.2, 4.0, C - 0.8);
        emit('door', -H + 0.62, 1.35, 0.6, 0.04, 2.7, 1.3);
      } else if (kind < 74) {                            // a tower
        emit('column', 0, C * 0.42, 0, 2.6, C * 0.84, 2.6);
        emit('roof', 0, C * 0.84 + 1.0, 0, 3.3, 2.0, 3.3);
        col = WARM;
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + hk * 6; emit('glow', Math.cos(a) * 1.3, 1.4 + i * 1.2, Math.sin(a) * 1.3, 0.28, 0.44, 0.28); }
        col = WHITE;
      } else if (kind < 82) {                            // a little house with a hip roof and lit windows
        const hw = 2.0 + h3(ix, iy, iz, 11) * 0.8, ht = 2.4 + h3(ix, iy, iz, 12) * 1.2;
        emit(wall, 0, -0.15, 0, C - 0.4, 0.3, C - 0.4);
        emit(wall, 0, ht / 2, 0, hw * 2, ht, hw * 2);
        emit('roof4', 0, ht + 0.85, 0, hw * 2 + 0.5, 1.7, hw * 2 + 0.5);
        emit('trim', 0, ht + 0.02, 0, hw * 2 + 0.3, 0.12, hw * 2 + 0.3);
        col = WARM;
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; if (h3(ix, iy, iz, 20 + i) < 0.7) emit('glow', Math.sin(a) * (hw + 0.02), ht * 0.55, Math.cos(a) * (hw + 0.02), Math.abs(Math.cos(a)) * 0.6 + 0.05, 0.8, Math.abs(Math.sin(a)) * 0.6 + 0.05); }
        col = WHITE;
        emit('column', hw * 0.5, ht + 1.2, hw * 0.4, 0.3, 1.4, 0.3);              // a chimney
      } else if (kind < 87) {                            // a spiral stair round a post
        emit('column', 0, C * 0.45, 0, 0.5, C * 0.9, 0.5);
        for (let i = 0; i < 14; i++) { const a = i * 0.55, y = 0.3 + i * 0.36; emit('step', Math.cos(a) * 0.95, y, Math.sin(a) * 0.95, 1.5, 0.14, 0.62, 0, -a, 0); if (i % 2 === 0) emit('trim', Math.cos(a) * 1.65, y + 0.5, Math.sin(a) * 1.65, 0.05, 1.0, 0.05); }
        emit('knob', 0, C * 0.9 + 0.2, 0, 0.6, 0.6, 0.6);
      } else if (kind < 94) {                            // a bridge
        emit(wall, 0, 2.0, 0, 1.8, 0.3, C);
        for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) emit('trim', sx * 0.85, 2.6, -H + 0.6 + i * 1.2, 0.09, 0.9, 0.09);
        for (const sx of [-1, 1]) emit('trim', sx * 0.85, 3.08, 0, 0.11, 0.1, C);
      } else {                                           // a chandelier over nothing
        emit('trim', 0, C - 1.2, 0, 0.05, 2.4, 0.05);
        emit('column', 0, C - 2.5, 0, 1.9, 0.08, 1.9);
        col = CANDLE;
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; emit('glow', Math.cos(a) * 0.9, C - 2.3, Math.sin(a) * 0.9, 0.16, 0.26, 0.16); }
        col = WHITE;
      }
      sink = prev;
    }
    if (cellCache.size > 6000) cellCache.clear();
    cellCache.set(key, rec);
    return rec;
  }

  // ---------- update ----------
  const occupied = new Set();
  const tP = new THREE.Vector3(), tU = new THREE.Vector3(), mS = new THREE.Matrix4(), mC = new THREE.Matrix4(), mC2 = new THREE.Matrix4();
  let lastKey = '';
  const cellOf = v => [Math.floor(v.x / C), Math.floor(v.y / C), Math.floor(v.z / C)];
  function markPath(n0, n1) {
    occupied.clear();
    for (let n = Math.max(0, n0); n <= n1; n++) {
      const s = ensure(n), steps = Math.ceil(s.len / 1.5);
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        footOf(s, k, tP); upOf(s, k, tU);
        for (const h of [0.4, 2.6]) for (const w of [-1.5, 0, 1.5]) {
          const x = tP.x + tU.x * h + s.rv.x * w, y = tP.y + tU.y * h + s.rv.y * w, z = tP.z + tU.z * h + s.rv.z * w;
          occupied.add(Math.floor(x / C) + ',' + Math.floor(y / C) + ',' + Math.floor(z / C));
          if (s.type === 'twist') {                     // the twist sweeps its neighbours too
            const x2 = tP.x + s.uv2.x * w * 1.6 + tU.x * h, y2 = tP.y + s.uv2.y * w * 1.6 + tU.y * h, z2 = tP.z + s.uv2.z * w * 1.6 + tU.z * h;
            occupied.add(Math.floor(x2 / C) + ',' + Math.floor(y2 / C) + ',' + Math.floor(z2 / C));
          }
        }
        if (s.type === 'hall' && ESCHER > 0.05) {       // the sideways stair on the hall's wall, and wide rooms
          const x = tP.x - s.rv.x * s.side * 2.4 + tU.x * 2, y = tP.y - s.rv.y * s.side * 2.4 + tU.y * 2, z = tP.z - s.rv.z * s.side * 2.4 + tU.z * 2;
          occupied.add(Math.floor(x / C) + ',' + Math.floor(y / C) + ',' + Math.floor(z / C));
        }
        if (s.type === 'hall') {
          const x = tP.x + s.rv.x * s.side * 3.4 + tU.x * 1.5, y = tP.y + s.rv.y * s.side * 3.4 + tU.y * 1.5, z = tP.z + s.rv.z * s.side * 3.4 + tU.z * 1.5;
          occupied.add(Math.floor(x / C) + ',' + Math.floor(y / C) + ',' + Math.floor(z / C));
        }
      }
    }
  }
  function setGlow(o) {
    const u = glowMat.uniforms;
    u.uColor.value.copy(glowBase); u.uGain.value = o.glow ?? 1;
    if (o.tint) u.uTint.value.set(o.tint);
    u.uTintK.value = o.tintK ?? 0;
    if (o.hot) u.uHot.value.copy(o.hot); else u.uHot.value.set(0, -1e5, 0);
    u.uHotK.value = o.hotK ?? 0;
    if (o.hotR) u.uHotR.value = o.hotR;
  }
  function setAnim(o) {
    ESCHER = o.escher ?? 1; BULBS = o.bulbs ?? 0; CHASE = o.chase ?? 0; SWAP = o.swap ?? 0; SWING = o.swing ?? 0;
    SPLASH = o.splash ?? 0; NAILS = o.nails ?? 0; LAMP = o.lamp ?? 0; DOORS = o.doors ?? 0.3;
  }
  function finish() { for (const name of POOLS) { const p = pools[name]; p.mesh.count = p.n; p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } }
  function update(d, o = {}) {
    d = Math.max(0, d);
    const f = frame(d), s = f.seg;
    FRONT = o.front ?? Infinity;
    setAnim(o);
    setGlow(o);
    if (o.hide) { for (const name of POOLS) pools[name].n = 0; finish(); lastKey = ''; return f; }
    const reach = o.reach ?? 3, decor = o.decor ?? 1, density = o.density ?? 1;
    const [cx, cy, cz] = cellOf(f.eye);
    // --- the surrounding house: rebuilt only when the walker's cell (or how much of it exists) changes
    // sight: keep the line from a far camera to the walker clear of the house
    const sight = o.sight || null, sc = sight ? cellOf(sight) : null;
    if (sight) { tA.copy(f.foot).sub(sight); }
    const sightLen = sight ? tA.length() : 0;
    if (sight) tA.multiplyScalar(1 / Math.max(1e-6, sightLen));
    const key = cx + ',' + cy + ',' + cz + '|' + s.n + '|' + reach + '|' + (decor >= 1 ? 1 : decor.toFixed(3)) + (sc ? '|' + sc.join(',') : '') + '|' + (ESCHER > 0.05) + '|' + (o.cut ?? '') + '|' + density;
    if (key !== lastKey) {
      lastKey = key;
      markPath(s.n - 8, s.n + 34);
      for (const name of POOLS) pools[name].n = 0;
      const R2 = (reach + 0.5) * (reach + 0.5);
      for (let ix = cx - reach; ix <= cx + reach; ix++) for (let iy = cy - reach; iy <= cy + reach; iy++) for (let iz = cz - reach; iz <= cz + reach; iz++) {
        const dx = ix - cx, dy = iy - cy, dz = iz - cz, dd = dx * dx + dy * dy + dz * dz;
        if (dd > R2 || occupied.has(ix + ',' + iy + ',' + iz)) continue;
        if (density < 1 && h3(ix, iy, iz, seed + 77) > density) continue;              // a sparser house (far views read better)
        if (sight) {
          tB.set((ix + 0.5) * C, (iy + 0.5) * C, (iz + 0.5) * C).sub(sight);
          if (o.cut !== undefined && sightLen - tB.dot(tA) > o.cut) continue;     // cutaway: nothing nearer the camera than the walker (+ cut)
          const along = clamp(tB.dot(tA), 0, sightLen - C * 0.8);
          if (tB.addScaledVector(tA, -along).lengthSq() < C * C * 0.72) continue;
        }
        const rec = buildCell(ix, iy, iz);
        if (!rec.length) continue;
        // cells grow in from nothing, nearest first
        const g = decor >= 1 ? 1 : clamp(decor * (reach + 2) - Math.sqrt(dd) - h3(ix, iy, iz, 9) * 0.8);
        if (g <= 0) continue;
        if (g < 1) { const e = easeOut(g); mC.makeTranslation((ix + 0.5) * C, (iy + 0.5) * C, (iz + 0.5) * C); mS.makeScale(e, e, e); mC2.makeTranslation(-(ix + 0.5) * C, -(iy + 0.5) * C, -(iz + 0.5) * C); mC.multiply(mS).multiply(mC2); }
        for (let i = 0; i < rec.length; i += 3) {
          const p = pools[rec[i]];
          if (p.n >= CAP[rec[i]]) continue;
          if (rec[i + 2]) p.mesh.setColorAt(p.n, rec[i + 2]);
          if (g < 1) p.mesh.setMatrixAt(p.n++, mT.multiplyMatrices(mC, rec[i + 1])); else p.mesh.setMatrixAt(p.n++, rec[i + 1]);
        }
      }
      for (const name of POOLS) pools[name].base = pools[name].n;
    }
    // --- the path itself: rebuilt every frame (it is being built, and its doors swing)
    for (const name of POOLS) pools[name].n = pools[name].base;
    sink = direct;
    const n1 = FRONT === Infinity ? s.n + 14 : Math.min(s.n + 14, segAt(FRONT).n);
    for (let n = Math.max(0, s.n - 5); n <= n1; n++) buildSeg(ensure(n));
    finish();
    return f;
  }

  // ---------- where the steps are (for things that climb them) ----------
  const lv = new THREE.Vector3();
  function stepAt(n, which = 'main', i = 0) {
    const s = ensure(n);
    if (which === 'wall') {
      if (s.type !== 'hall') return null;
      i = clamp(Math.round(i), 0, WS.n - 1);
      wallStairLocal(s, i, lv);
      const pos = s.A.clone().addScaledVector(s.rv, lv.x).addScaledVector(s.uv, lv.y).addScaledVector(s.fv, lv.z);
      return { pos, up: s.rv.clone().multiplyScalar(-s.side), fwd: s.uv.clone(), count: WS.n };
    }
    if (s.type !== 'flight') return null;
    const { ns, run, rise, T } = flightDims(s);
    i = clamp(Math.round(i), 0, ns - 1);
    const z = 0.1 * 2 * C + (i + 0.5) * run, y = (i + 1) * rise;
    if (which === 'under') {
      const hh = rise + ESCHER * (rise + T);
      return { pos: s.A.clone().addScaledVector(s.uv, y - hh).addScaledVector(s.fv, z), up: s.uv.clone().negate(), fwd: s.fv.clone().negate(), count: ns };
    }
    return { pos: s.A.clone().addScaledVector(s.uv, y).addScaledVector(s.fv, z), up: s.uv.clone(), fwd: s.fv.clone(), count: ns };
  }

  // ---------- the endless staircase ----------
  function penrose(cfg) {
    const n = cfg.n || 7, rise = cfg.rise || 0.42, run = cfg.run || 0.78, w = cfg.w || 2.4;
    const O = cfg.origin.clone(), R = cfg.r.clone(), U = cfg.u.clone(), F = cfg.f.clone(), V = cfg.view.clone().normalize();
    const per = 4 * (n + 1);                              // each side: a landing slot, then n steps
    const H = 4 * n * rise, vu = V.dot(U);
    const lift = H / vu;                                  // per turn, the stair moves this far along V
    const comp = V.clone().addScaledVector(U, -vu).multiplyScalar(H / vu);   // horizontal shift per turn (toward V)
    const weights = cfg.comp || [0.25, 0.25, 0.25, 0.25];
    const dirs = [R, F, R.clone().negate(), F.clone().negate()];
    const side = w + n * run;                             // a side's length (landing + flight)
    // local footprint and height of slot j inside turn 0 (j in 0..per): slot centres
    const fp = (j, out) => {
      const sd = Math.min(3, Math.floor(j / (n + 1))), jj = j - sd * (n + 1);
      out.copy(O).addScaledVector(R, -side / 2 + w / 2).addScaledVector(F, -side / 2 + w / 2);
      for (let k = 0; k < sd; k++) out.addScaledVector(dirs[k], side).addScaledVector(comp, weights[k]);
      // landing at jj in [0, 1) (crossed at the same pace as a step); steps at jj in [1, n+1)
      const along = jj < 1 ? jj * (w / 2 + 0.5 * run) : w / 2 + (jj - 0.5) * run;
      out.addScaledVector(dirs[sd], along);
      out.addScaledVector(comp, weights[sd] * clamp(jj / (n + 1)));
      const steps = sd * n + clamp(jj, 0, n);
      out.addScaledVector(U, steps * rise);
      return { sd, jj };
    };
    const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    function slotPos(j, out) {                            // j any integer or float slot; returns side index
      const qn = Math.floor(j / per), jj = j - qn * per;
      const r0 = fp(jj, out);
      out.addScaledVector(V, qn * lift);
      return r0;
    }
    function at(j) {
      const foot = new THREE.Vector3(); const { sd } = slotPos(j, foot);
      slotPos(j + 0.5, tmp2); const fwd = tmp2.sub(foot); fwd.addScaledVector(U, -fwd.dot(U));
      if (fwd.lengthSq() < 1e-6) fwd.copy(dirs[sd]);
      fwd.normalize();
      return { foot, up: U.clone(), fwd, right: new THREE.Vector3().crossVectors(U, fwd), side: sd };
    }
    // the stair's axis at the height of slot j (turns slide along V: the axis is a line along V)
    const centre = O.clone();
    const axis = j => centre.clone().addScaledVector(V, (j / per) * lift);
    const bas = new THREE.Vector3();
    function update(j, o = {}) {
      FRONT = Infinity; setAnim(o); setGlow(o);
      for (const name of POOLS) pools[name].n = 0;
      sink = direct; lastKey = '';
      const back = Math.round((o.back ?? 1.5) * per), ahead = o.ahead ?? 10, jf = Math.floor(j);
      for (let s = jf - back; s <= jf + ahead; s++) {
        const k = clamp(o.ahead === undefined ? 1 : (j + ahead - s) / 1.5);   // the newest steps drop in
        if (k <= 0) continue;
        const e = backOut(k), drop = (1 - e) * 2.2;
        const { sd, jj } = slotPos(s, bas);
        const qn = Math.floor(s / per);
        const fade = s < jf - back + per * 0.5 ? clamp((s - (jf - back)) / (per * 0.5)) : 1;
        if (fade <= 0.02) continue;
        const d = dirs[sd], rr = new THREE.Vector3().crossVectors(U, d);
        basis(bas.addScaledVector(U, -drop), rr, U, d);
        const hh = rise * 2 + 0.25;
        if (jj < 1) {                                     // a corner landing (with a newel, and a room by key)
          emit('step', 0, -hh / 2, 0, w * fade, hh, w * fade);
          for (const sx of [-1, 1]) { emit('column', sx * (w / 2 - 0.1) * (sd % 2 ? 1 : 1), 0.65, -w / 2 + 0.1, 0.2, 1.3, 0.2); emit('knob', sx * (w / 2 - 0.1), 1.38, -w / 2 + 0.1, 0.24, 0.24, 0.24); }
          corner(sd, qn, o, w);
        } else {
          emit('step', 0, -hh / 2, 0, w * fade, hh, run * 1.02);
          emit('trim', w / 2 - 0.07, 0.5, 0, 0.06, 1.0, 0.06);          // balusters on the outer side
          emit('trim', -w / 2 + 0.07, -hh - 0.45, 0, 0.06, 0.9, 0.06);  // and hanging under, for the other gravity
          emit('trim', w / 2 - 0.07, 1.02, 0, 0.1, 0.09, run * 1.02 + 0.05, -Math.atan2(rise, run), 0, 0);
          bulb(s, w / 2 - 0.07, 1.12, 0, 0.09);
        }
      }
      finish();
    }
    // the rooms at the corners, by key: a window that looks in a window, a room of echoes, the unbuilt room
    function corner(sd, qn, o, w) {
      const P = o.props || {};
      if (P.window > 0 && sd === 1) {
        const e = P.window;
        emit('wall2', -w / 2 - 0.15, 1.9 * e, 0, 0.2, 1.6 * e, 0.3); emit('wall2', -w / 2 - 0.15, 1.9 * e, 0, 0.2, 0.2, 1.6 * e);
        emit('trim', -w / 2 - 0.15, 1.9 * e, 0.0, 0.24, 1.7 * e, 1.7 * e);
        glowC(WARM, -w / 2 - 0.3, 1.9 * e, 0, 0.05, 1.3 * e, 1.3 * e);
      }
      if (P.echo > 0 && sd === 2) {
        for (let k = 0; k < 3; k++) emit('arch2', 0, 0, -w / 2 - 0.2 - k * 0.5, (w + 0.8) * (1 - 0.18 * k) * P.echo, 3.4 * (1 - 0.18 * k) * P.echo, 0.18);
      }
      if (P.unbuilt > 0 && sd === 3) {
        const e = P.unbuilt;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) emit('trim', sx * 1.1, 1.7 * e, sz * 1.1, 0.08, 3.4 * e, 0.08);
        for (const sz of [-1, 1]) emit('trim', 0, 3.4 * e, sz * 1.1, 2.3, 0.08, 0.08);
      }
    }
    return { per, lift, view: V, at, axis, update, slot: j => { const v = new THREE.Vector3(); slotPos(j, v); return v; }, n, rise, run, w };
  }

  return {
    group, C, W, looks: L, pools,
    seg: n => ensure(n), segAt, frame, rig, update, stepAt, penrose,
    side: n => ensure(n).side,
    dOf: (n, k = 0) => { const s = ensure(n); return s.d0 + s.len * k; },
    dispose() { for (const g of own) g.dispose(); glowMat.dispose(); cellCache.clear(); },
  };
}

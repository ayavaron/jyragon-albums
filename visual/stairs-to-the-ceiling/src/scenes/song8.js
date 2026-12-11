// 8. Parade Route (feat. Lionel Duplessis): he designs the parade, every costume and colour, and the whole town marches
// in it. Grey town against his colours, ten thousand marchers against the one man at his window, the street against
// the corridors of his own house (the Turn, in 5/4, 7/8 and 11/8), the whole parade against one plain grey coat in a car.
//
// THE PARADE is one procession, a pure function of t: everything in it sits at a route position u and passes the
// camera at z = zHead(t) - u. Troupes (each with its own silhouette, plain two-colour uniform and way of marching)
// fill the route between eighteen floats and balloons, each placed so it passes centre stage on its lyric.
// Crowd rule: every repeated figure wears a quiet flat look (gouache-flat variants, one or two colours); the busy,
// patterned shaders belong to the single big things (floats and balloons).
//
// Section map (beats, 120 bpm, 0.5 s a beat; from work_r2/song_8/gen.py):
//    0 intro (Lionel clears the street)   32 verse 1 (dressing the town)        64 pre 1 (the red pen on the map)
//   80 chorus 1 (ten thousand)           112 drop 1 (stretches 116-128.5, 132-144 fly the camera)
//  144 verse 2 (nurses, schoolkids)      176 the raincloud at the window       192 pre 2 (the serpent float)
//  208 chorus 2 (streamers)              240 drop 2 (stretches 244-256.5, 260-268.5)
//  272 THE TURN: lost in his house (272 5/4, 292 the half-tempo room, 304 7/8, 318 11/8, 329 the fill)
//  333 bridge (one who never marches)    365 chorus 3 (even the rain)    397 final drop (every float; stretches 417-441.5, 445-453.5)
//  461 outro (the closed car, the window down an inch)
import * as THREE from 'three';
import { geo, inst, tube, chair } from '../kit.js';
import { makeMansion } from '../mansion.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, lastIndex } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);
const SPB = 0.5;
const T = b => b * SPB;
const Z = 1e-4;
const lastOf = (times, t) => { const i = lastIndex(times, t); return i < 0 ? -1e9 : times[i]; };
const envOf = (times, t, d) => { const x = lastOf(times, t); return t >= x ? Math.exp(-(t - x) / d) : 0; };
const noteRows = (ctx, name, t0, t1) => ctx.music.has(name) ? ctx.music.notes(name).filter(r => r[0] >= t0 - 0.02 && r[0] < t1) : [];
const fadeOut = info => 1 - easeOut(clamp(info.out * 1.6));
const GROUND = -2.65;
const SPEED = 2.4;                                  // marching pace, units a second
const HEAD0 = -30;
const zHead = t => HEAD0 + SPEED * t;                 // the front of the parade
// just before the camera the route turns the corner into a side street on the right, so what has passed leaves the shot
const turnX = z => z > 0 ? 0.3 * z * z : 0, turnYaw = z => z > 0 ? Math.atan(0.6 * z) : 0;
const ZF = -5;                                      // where a float stands when its moment comes

// ---------------------------------------------------------------- quiet looks (gouache-flat variants): [colour, shadow, light]
const LOOK = {
  band: ['#f2a516', '#9a4a10', '#ffd77a'], navy: ['#2b3d70', '#141c38', '#5a72b4'], brass: ['#e8b23a', '#8a5a12', '#fff0a0'],
  teal: ['#17a398', '#0b4f55', '#86e3d3'], red: ['#e2343c', '#6e1224', '#ff9484'], yellow: ['#ffd23a', '#b8780e', '#fff3a6'],
  white: ['#f3efe6', '#9d98b0', '#ffffff'], lilac: ['#b99cf0', '#5f469c', '#ece2ff'], pencil: ['#ffd21e', '#b06a0c', '#fff4a0'],
  pink: ['#f07aa0', '#8a2f55', '#ffc2d6'], green: ['#3bb273', '#17583a', '#a4ecc0'], crew: ['#6f8f7a', '#34463a', '#b2cdb9'],
  skin: ['#d39a70', '#7a4a35', '#f6cfa8'], skin2: ['#8e5a3c', '#3e2418', '#c48a62'],
  spec1: ['#8f8479', '#4a423c', '#c4b8a8'], spec2: ['#6f7c8c', '#343c48', '#a8b4c4'], spec3: ['#9c8c6c', '#4c4230', '#cfc09c'], spec4: ['#7c6f84', '#3a3040', '#b2a4ba'],
  facA: ['#a8a093', '#5a554e', '#d2cabc'], facB: ['#8f97a1', '#4a5058', '#c2c9d2'], facC: ['#b3a48d', '#5f5444', '#dccfb8'],
  paintA: ['#cf9f5a', '#7a5428', '#e8c690'], paintB: ['#c08a86', '#6a4446', '#dcb2aa'], paintC: ['#8aaea4', '#46625a', '#bcd4cc'],
  roof: ['#5a4c56', '#2a2228', '#8a7a86'], awnA: ['#efe6d2', '#9a917e', '#ffffff'], awnB: ['#d8564a', '#7a2620', '#ff9a8a'], awnC: ['#3f8f8a', '#1c4a48', '#86cfc8'],
  leaf: ['#4caa48', '#1e5a22', '#a4e09a'], wood: ['#b07a44', '#5a3a1c', '#e6b07a'], grey: ['#7b7f88', '#3c3f46', '#b8bcc4'], plain: ['#8a8f99', '#474b52', '#c0c4cc'],
};
const GF = k => 'gouache-flat#' + k;
// the floats' and balloons' own (patterned) materials
const FLOAT_IDS = ['cloisonne#synth', 'disco-facets', 'retro-beads#knob', 'velvet-sheen#peach', 'cloisonne#pine', 'blue-willow', 'blue-willow#tub', 'paper-layers#dry',
  'marquetry', 'fresco-plaster#brick', 'sky-chrome', 'impossible-weave', 'op-art-lines', 'droste-tunnel', 'pointillist#house', 'cloisonne#roofs',
  'knitwear#marigold', 'velvet-sheen#gown', 'opal-cel', 'opal-cel#moon', 'fauve-colour#sun', 'fauve-colour#cape', 'velvet-sheen#hat', 'cloisonne#gold',
  'cloisonne#lantern', 'ebru-marbling', 'knitwear#skirt', 'pointillist', 'ebru-marbling#house', 'paper-layers', 'fresco-plaster', 'pointillist#car', 'pointillist#grey', 'cloisonne#teal'];

// ---------------------------------------------------------------- shared geometry (kept)
const G = {};
const cg = (key, make) => { if (!G[key]) { const g = make(); g.userData.keep = true; G[key] = g; } return G[key]; };
const legGeo = () => cg('leg', () => new THREE.BoxGeometry(0.13, 0.5, 0.15).translate(0, -0.25, 0));
function starGeo() {
  return cg('star', () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i / 10 * Math.PI * 2, r = i % 2 ? 0.42 : 1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1);
  });
}
const prismGeo = () => cg('prism', () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 0.6); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); });

// ---------------------------------------------------------------- matrices for instanced parts
const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _c = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function mat(x, y, z, rx, ry, rz, sx, sy = sx, sz = sx, out = new THREE.Matrix4()) { _q.setFromEuler(_e.set(rx, ry, rz)); return out.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); }
function putM(mesh, i, H, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) { mat(x, y, z, rx, ry, rz, sx, sy, sz, _l); _m.multiplyMatrices(H, _l); mesh.setMatrixAt(i, _m); }

// ================================================================ the troupes
// pose: {y, rx, ry, rz, sw (sideways sway), legL, legR, arm (0..1 item raised), spin, cy (pivot height for whole-body turns)}
const LEGS = look => [
  { geo: legGeo, look, f: p => [-0.1, 0.52, 0, p.legL || 0, 0, 0, 1] },
  { geo: legGeo, look, f: p => [0.1, 0.52, 0, p.legR || 0, 0, 0, 1] },
];
const HEADS = (y = 1.42) => [
  { geo: () => geo.sphere(0.17, 14), look: 'skin', when: i => i % 2 === 0, f: () => [0, y, 0, 0, 0, 0, 1] },
  { geo: () => geo.sphere(0.17, 14), look: 'skin2', when: i => i % 2 === 1, f: () => [0, y, 0, 0, 0, 0, 1] },
];
const walk = (ph, amp) => { const s = Math.sin(Math.PI * ph); return { s, legL: -Math.max(0, s) * amp, legR: -Math.max(0, -s) * amp }; };
const KINDS = {
  // the brass band: tall shakos with plumes, long marigold coats, horns raised on the brass; a high-knee strut, rows on alternate feet
  band: {
    cols: 6, dx: 1.45, dz: 1.75, scale: 1.05,
    parts: [...LEGS('navy'),
      { geo: () => geo.capsule(0.21, 0.5), look: 'band', f: () => [0, 0.95, 0, 0, 0, 0, 1, 1.05, 1] },
      { geo: () => geo.box(0.44, 0.08, 0.3), look: 'white', f: () => [0, 1.0, 0.05, 0, 0, 0.5, 1] },
      ...HEADS(),
      { geo: () => geo.cyl(0.15, 0.17, 0.42, 12), look: 'navy', f: () => [0, 1.76, 0, 0, 0, 0, 1] },
      { geo: () => geo.cone(0.07, 0.3, 8), look: 'white', f: () => [0, 2.1, 0, 0, 0, 0, 1] },
      { geo: () => geo.cone(0.2, 0.5, 14, true), look: 'brass', f: p => [0.14, 1.25 + 0.2 * p.arm, 0.36, Math.PI / 2 - 0.8 * p.arm, 0, 0, 1] },
    ],
    motion(t, bt, r, c, i, e) { const w = walk(bt + (r % 2), 1.25); return { y: Math.abs(w.s) * 0.12, rx: -0.08, legL: w.legL, legR: w.legR, arm: e.brass }; },
  },
  // the sousaphones: short and stout, flat caps, big brass rings; a waddle, rocking side to side, bells pumping on the bass
  tubas: {
    cols: 4, dx: 2.0, dz: 2.1, scale: 1.05,
    parts: [...LEGS('navy'),
      { geo: () => geo.capsule(0.21, 0.4), look: 'teal', f: () => [0, 0.86, 0, 0, 0, 0, 1.4, 0.95, 1.3] },
      ...HEADS(1.36),
      { geo: () => geo.cyl(0.22, 0.22, 0.09, 14), look: 'navy', f: () => [0, 1.55, 0.02, 0, 0, 0, 1] },
      { geo: () => geo.torus(0.36, 0.09, 24, 8), look: 'brass', f: () => [0.18, 1.08, 0, 0, Math.PI / 2, 0, 1] },
      { geo: () => geo.cyl(0.42, 0.12, 0.36, 18, true), look: 'brass', f: p => [0.2, 1.75, -0.1, -0.35, 0, 0, 1 + 0.4 * p.arm] },
    ],
    motion(t, bt, r, c, i, e) { const s = Math.sin(Math.PI * (bt + c * 0.25)); return { rz: s * 0.14, y: Math.abs(s) * 0.05, legL: -Math.max(0, s) * 0.5, legR: -Math.max(0, -s) * 0.5, arm: e.tuba }; },
  },
  // the second line: scarlet coats, boaters, yellow umbrellas spinning, white handkerchiefs; a loose swung sway, each on their own
  umbrella: {
    cols: 5, dx: 1.7, dz: 1.9, scale: 1,
    parts: [...LEGS('navy'),
      { geo: () => geo.capsule(0.2, 0.42), look: 'red', f: () => [0, 0.92, 0, 0, 0, 0, 1] },
      ...HEADS(1.4),
      { geo: () => geo.cyl(0.27, 0.27, 0.04, 16), look: 'yellow', f: () => [0, 1.57, 0, 0, 0, 0, 1] },
      { geo: () => geo.cyl(0.14, 0.15, 0.14, 12), look: 'yellow', f: () => [0, 1.65, 0, 0, 0, 0, 1] },
      { geo: () => geo.cone(0.62, 0.3, 12), look: 'yellow', f: p => [0.32, 2.25 + 0.3 * p.arm, 0, 0, p.spin, 0.2, 1] },
      { geo: () => geo.cyl(0.015, 0.015, 0.95, 6), look: 'navy', f: p => [0.32, 1.78 + 0.3 * p.arm, 0, 0, 0, 0.2, 1] },
      { geo: () => geo.box(0.28, 0.28, 0.01), look: 'white', f: p => [-0.36, 1.35 + 0.3 * Math.abs(Math.sin(p.spin * 1.5)), 0.12, 0, 0, p.spin, 1] },
    ],
    motion(t, bt, r, c, i, e) { const h = hash(i * 1.7), sw = Math.sin(Math.PI * (bt * 0.5 + h * 2)); const w = walk(bt + h, 0.6); return { sw: sw * 0.3, rz: -sw * 0.12, y: Math.abs(Math.sin(Math.PI * (bt + 0.5))) * 0.08, legL: w.legL, legR: w.legR, spin: t * 1.6 + h * 6, arm: e.snare }; },
  },
  // the nurses: long lilac dresses, white caps and aprons, a gold star; a slow stately glide, bowing on the bar
  nurses: {
    cols: 5, dx: 1.5, dz: 1.8, scale: 1,
    parts: [
      { geo: () => geo.cone(0.42, 1.1, 18), look: 'lilac', f: () => [0, 0.55, 0, 0, 0, 0, 1] },
      { geo: () => geo.capsule(0.17, 0.3), look: 'lilac', f: () => [0, 1.12, 0, 0, 0, 0, 1] },
      { geo: () => geo.box(0.3, 0.55, 0.02), look: 'white', f: () => [0, 0.72, 0.3, -0.3, 0, 0, 1] },
      ...HEADS(1.45),
      { geo: () => geo.box(0.32, 0.12, 0.22), look: 'white', f: () => [0, 1.64, 0, 0, 0, 0, 1] },
      { geo: starGeo, look: 'brass', f: () => [0.09, 1.2, 0.18, 0, 0, 0, 0.07] },
    ],
    motion(t, bt, r, c, i, e) { const f = ((bt + (r % 2) * 2) % 4 + 4) % 4; return { rx: 0.22 * Math.exp(-f * 2.5), ry: Math.sin(bt * Math.PI / 4 + r) * 0.18, y: 0 }; },
  },
  // the schoolkids: small, round red caps, pencil-yellow jackets, giant pencils; quick little double-time steps
  kids: {
    cols: 7, dx: 1.1, dz: 1.35, scale: 0.68,
    parts: [...LEGS('navy'),
      { geo: () => geo.capsule(0.21, 0.35), look: 'pencil', f: () => [0, 0.86, 0, 0, 0, 0, 1] },
      ...HEADS(1.33),
      { geo: () => geo.sphere(0.19, 12), look: 'red', f: () => [0, 1.43, 0, 0, 0, 0, 1, 0.6, 1] },
      { geo: () => geo.cyl(0.09, 0.09, 1.5, 6), look: 'pencil', f: p => [0.34, 1.3 + 0.2 * p.arm, 0.1, 0, 0, 0.25 * Math.sin(p.spin), 1] },
      { geo: () => geo.cyl(0.09, 0.09, 0.18, 6), look: 'pink', f: p => [0.34 - 0.83 * Math.sin(0.25 * Math.sin(p.spin)), 2.14 + 0.2 * p.arm, 0.1, 0, 0, 0.25 * Math.sin(p.spin), 1] },
    ],
    motion(t, bt, r, c, i, e) { const h = hash(i * 2.3), s = Math.sin(2 * Math.PI * (bt + h)); return { y: Math.abs(s) * 0.15, rz: s * 0.06, legL: -Math.max(0, s) * 0.8, legR: -Math.max(0, -s) * 0.8, arm: e.snare, spin: t * 4 + h * 6 }; },
  },
  // the twirlers: white bodices, short scarlet skirts, tall scarlet hats, spinning batons; a full turn on each bar, a kick on the snare
  twirlers: {
    cols: 5, dx: 1.6, dz: 1.9, scale: 1.0,
    parts: [...LEGS('white'),
      { geo: () => geo.cone(0.36, 0.38, 14), look: 'red', f: () => [0, 0.66, 0, 0, 0, 0, 1] },
      { geo: () => geo.capsule(0.16, 0.3), look: 'white', f: () => [0, 1.0, 0, 0, 0, 0, 1] },
      ...HEADS(1.42),
      { geo: () => geo.cone(0.14, 0.6, 12), look: 'red', f: () => [0, 1.82, 0, 0, 0, 0, 1] },
      { geo: () => geo.cyl(0.025, 0.025, 1.1, 6), look: 'white', f: p => [0.4, 2.0, 0.15, 0, 0, p.spin, 1] },
    ],
    motion(t, bt, r, c, i, e) {
      const f = ((bt + (r % 2) * 2) % 4 + 4) % 4, kick = i % 2 ? e.snare : 0;
      return { ry: f < 1 ? easeInOut(f) * Math.PI * 2 : 0, legR: -1.3 * kick, legL: 0, y: 0.05 * Math.abs(Math.sin(Math.PI * bt)), spin: t * 9 + i };
    },
  },
  // the tumblers: green with a white sash, no hats; cartwheels down the route, each a third of a beat after the last
  tumblers: {
    cols: 4, dx: 2.0, dz: 2.2, scale: 0.95,
    parts: [...LEGS('green'),
      { geo: () => geo.capsule(0.22, 0.32), look: 'green', f: () => [0, 0.86, 0, 0, 0, 0, 1] },
      { geo: () => geo.cyl(0.235, 0.235, 0.12, 14), look: 'white', f: () => [0, 0.9, 0, 0, 0, 0.6, 1] },
      ...HEADS(1.32),
    ],
    motion(t, bt, r, c, i, e) { const f = (((bt + (c % 3) * 0.66 + r * 0.33) / 2) % 1 + 1) % 1; return { rz: f * Math.PI * 2, cy: 0.8, y: Math.sin(f * Math.PI) * 0.5, legL: -0.5, legR: 0.5 }; },
  },
  // the float crews and balloon handlers: grey-green with caps, leaning back on their lines
  crew: {
    cols: 1, dx: 1, dz: 1, scale: 1,
    parts: [...LEGS('navy'),
      { geo: () => geo.capsule(0.2, 0.45), look: 'crew', f: () => [0, 0.92, 0, 0, 0, 0, 1] },
      ...HEADS(1.4),
      { geo: () => geo.cyl(0.18, 0.19, 0.1, 12), look: 'crew', f: () => [0, 1.58, 0, 0, 0, 0, 1] },
      { geo: () => geo.capsule(0.06, 0.42), look: 'crew', f: () => [0.2, 1.42, 0.08, -2.6, 0, 0, 1] },
    ],
    motion(t, bt, r, c, i, e) { const w = walk(bt + i * 0.5, 0.45); return { rx: -0.14, legL: w.legL, legR: w.legR }; },
  },
  // spectators on the pavements: plain clothes in four muted colours; they bounce and sway when the crowd shouts
  spec: {
    cols: 1, dx: 1, dz: 1, scale: 0.95,
    parts: [...LEGS('navy'),
      ...['spec1', 'spec2', 'spec3', 'spec4'].map((k, j) => ({ geo: () => geo.capsule(0.21, 0.42), look: k, when: i => i % 4 === j, f: () => [0, 0.92, 0, 0, 0, 0, 1] })),
      ...HEADS(1.4),
    ],
    motion(t, bt, r, c, i, e) { const h = hash(i * 3.1); return { y: e.cheer * Math.abs(Math.sin(Math.PI * (bt + h))) * 0.25, rz: Math.sin(t * 1.3 + h * 6) * 0.05 * (1 + e.cheer) }; },
  },
};

function makeTroupe(ctx, kind, n) {
  const K = KINDS[kind], g = new THREE.Group();
  const ms = K.parts.map(pt => { const m = inst(pt.geo(), ctx.looks.mat(GF(pt.look)), n); g.add(m); return m; });
  const H = new THREE.Matrix4(), P = new THREE.Matrix4(), HID = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -999, 0);
  const pose = (i, p) => {
    for (let j = 0; j < ms.length; j++) {
      const pt = K.parts[j];
      if (pt.when && !pt.when(i)) { ms[j].setMatrixAt(i, HID); continue; }
      const a = pt.f(p, i);
      putM(ms[j], i, H, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7] ?? a[6], a[8] ?? a[6]);
    }
  };
  return {
    group: g, n, kind, K,
    // a figure standing at (x, y, z), facing ry (0 = toward the camera), in its troupe's step at t
    put(i, x, y, z, ry, s, t, bt, r, c, env) {
      const p = K.motion(t, bt, r, c, i, env), cy = (p.cy || 0) * s;
      mat(x + (p.sw || 0) * s, y + (p.y || 0) * s + cy, z, p.rx || 0, ry + (p.ry || 0), p.rz || 0, s, s, s, H);
      if (cy) H.multiply(_c.makeTranslation(0, -(p.cy || 0), 0));
      pose(i, p);
    },
    // the same, standing in a given base frame (the mansion's walls and ceilings)
    putFrame(i, M, s, t, bt, r, c, env) {
      const p = K.motion(t, bt, r, c, i, env);
      mat(p.sw || 0, (p.y || 0) + (p.cy || 0), 0, p.rx || 0, p.ry || 0, p.rz || 0, 1, 1, 1, P);
      if (p.cy) P.multiply(_c.makeTranslation(0, -p.cy, 0));
      H.copy(M).multiply(_c.makeScale(s, s, s)).multiply(P);
      pose(i, p);
    },
    hide(i) { for (const m of ms) m.setMatrixAt(i, HID); },
    done() { for (const m of ms) m.done(); },
    // draw only the first n (the rest cost nothing)
    use(k) { for (const m of ms) { m.count = Math.max(0, Math.min(n, k)); m.visible = k > 0; } },
  };
}

// merge every static mesh under root into one geometry per material (fewer draws); parts marked userData.anim stay live
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4();
  const buckets = new Map(), gone = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    for (let q = o; q && q !== root; q = q.parent) if (q.userData.anim) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    g.applyMatrix4(M.multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, list: [], hull: !!o.userData.hull });
    buckets.get(key).list.push(g); gone.push(o);
  });
  for (const o of gone) o.parent?.remove(o);
  for (const b of buckets.values()) {
    const merged = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false);
    if (b.list.length > 1) b.list.forEach(x => x.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat); m.userData.hull = b.hull; m.renderOrder = b.hull ? -1 : 0; root.add(m);
  }
}

// ================================================================ the floats and balloons (single big things: patterned shaders)
function floatBed(ctx, g, skin, w = 5.6, d = 3.0) {
  const L = ctx.looks;
  const top = L.mesh(geo.rbox(w, 0.35, d, 0.08), GF('wood')); top.position.y = 1.05; g.add(top);
  const sk = L.mesh(geo.box(w + 0.12, 0.72, d + 0.12), skin); sk.position.y = 0.55; g.add(sk);
  const fr = inst(geo.cone(0.12, 0.3, 4), ctx.looks.basic('#ffd23a'), 22); g.add(fr);
  for (let i = 0; i < 22; i++) { const u = i / 21; fr.put(i, -w / 2 + u * w, 0.05, d / 2 + 0.08, Math.PI, 0, 0, 1, 1, 0.3); } fr.done();
  const wi = inst(geo.cyl(0.34, 0.34, 0.2, 16), L.basic('#1c1c22'), 4); g.add(wi);
  const wheels = { roll(a) { let k = 0; for (const sx of [-1, 1]) for (const sz of [-1, 1]) wi.put(k++, sx * (w / 2 - 0.5), 0.34, sz * (d / 2 - 0.3), a, 0, Math.PI / 2); wi.done(); } };
  const rope = new THREE.Mesh(geo.box(0.05, 0.05, 3.4), L.basic('#e8dcc0')); rope.position.set(0, 1.1, d / 2 + 1.6); g.add(rope);
  return { wheels, top: 1.22, w };
}
const SKINS = ['ebru-marbling', 'knitwear#skirt', 'disco-facets', 'pointillist'];

const OBJ = {
  synth(ctx) {      // a keyboard synthesizer with knobs and patch cables; the keys go down with the piano
    const L = ctx.looks, g = new THREE.Group(), geos = [];
    const body = L.mesh(geo.rbox(4.4, 0.5, 1.7, 0.08), 'cloisonne#synth'); body.position.y = 0.25; g.add(body);
    const panel = L.mesh(geo.box(4.4, 0.9, 0.15), 'disco-facets'); panel.position.set(0, 0.85, -0.78); panel.rotation.x = -0.35; g.add(panel);
    const wk = inst(geo.box(0.19, 0.12, 0.75), L.basic('#f4f1e8'), 21); g.add(wk);
    const bk = inst(geo.box(0.11, 0.14, 0.45), L.basic('#18181e'), 21); g.add(bk);
    const knobs = [];
    for (let i = 0; i < 8; i++) { const k = L.mesh(geo.cyl(0.13, 0.15, 0.18, 16), 'retro-beads#knob'); k.position.set(-1.75 + i * 0.5, 0.95, -0.62); k.rotation.x = Math.PI / 2 - 0.35; k.userData.anim = true; g.add(k); knobs.push(k); }
    ['#ff4f6d', '#19b3a6', '#ffd23a', '#6a7cff'].forEach((c, i) => {
      const a = knobs[i * 2].position, b = knobs[(i * 2 + 3) % 8].position;
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a.clone().add(V(0, -0.05, 0.15)), V((a.x + b.x) / 2, 0.55 - i * 0.1, 0.35 + i * 0.1), b.clone().add(V(0, -0.05, 0.15))]), 24, 0.04, 6);
      geos.push(tg); g.add(new THREE.Mesh(tg, L.basic(c)));
    });
    g.scale.setScalar(1.3);
    return { group: g, geos, upd(t, e) {
      const down = new Set(ctx.music.sounding('piano', t).map(n => n.midi % 21));
      for (let i = 0; i < 21; i++) { const p = down.has(i); wk.put(i, -2.0 + i * 0.2, 0.55 - (p ? 0.06 : 0), 0.4, p ? 0.08 : 0, 0, 0, 1); if (i % 7 !== 2 && i % 7 !== 6 && i < 20) bk.put(i, -1.9 + i * 0.2, 0.62, 0.22, 0, 0, 0, 1); else bk.hide(i); }
      wk.done(); bk.done();
      knobs.forEach((k, i) => { k.rotation.y = e.tuba * (i % 2 ? 1 : -1) * 1.5 + i; });
    } };
  },
  peaches(ctx) {    // a pair of peaches, a cleft each, a leaf and a stem
    const L = ctx.looks, g = new THREE.Group();
    for (const sx of [-0.78, 0.78]) { const p = L.mesh(geo.sphere(1.15, 36), 'velvet-sheen#peach'); p.position.x = sx; p.scale.set(1, 1.05, 0.95); p.rotation.z = sx * 0.2; g.add(p);
      const cl = new THREE.Mesh(geo.torus(1.0, 0.03, 40, 6, Math.PI * 0.9), L.basic('#a5413a')); cl.position.set(sx, 0.05, 0.12); cl.rotation.set(0, Math.PI / 2 + sx * 0.25, Math.PI * 0.55); g.add(cl); }
    const leaf = L.mesh(geo.sphere(0.5, 16), GF('leaf')); leaf.position.set(0.35, 1.25, 0.2); leaf.scale.set(1.3, 0.22, 0.6); leaf.rotation.z = 0.5; g.add(leaf);
    const stem = L.mesh(geo.cyl(0.06, 0.09, 0.45, 8), GF('wood')); stem.position.set(0, 1.15, 0); g.add(stem);
    return { group: g, bottom: 1.2 };
  },
  pineapple(ctx) {  // a pineapple with its crown
    const L = ctx.looks, g = new THREE.Group();
    const b = L.mesh(geo.sphere(1, 36), 'cloisonne#pine'); b.scale.set(1, 1.45, 1); g.add(b);
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, k = i % 2 ? 0.75 : 1; const c = L.mesh(geo.cone(0.2, 1.3 * k, 8), GF('leaf')); c.position.set(Math.cos(a) * 0.22, 1.55 + 0.55 * k, Math.sin(a) * 0.22); c.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55); g.add(c); }
    const c0 = L.mesh(geo.cone(0.18, 1.6, 8), GF('leaf')); c0.position.y = 2.2; g.add(c0);
    return { group: g, bottom: 1.45 };
  },
  tea(ctx) {        // a teapot pouring into a cup, with steam
    const L = ctx.looks, g = new THREE.Group();
    const pot = L.mesh(geo.teapot(0.75), 'blue-willow'); pot.position.set(-1.0, 1.0, 0); pot.userData.anim = true; g.add(pot);
    const cup = L.mesh(geo.cyl(0.55, 0.4, 0.65, 24, true), 'blue-willow'); cup.position.set(1.35, 0.4, 0); g.add(cup);
    const bottom = L.mesh(geo.cyl(0.4, 0.4, 0.04, 24), 'blue-willow'); bottom.position.set(1.35, 0.09, 0); g.add(bottom);
    const tea = new THREE.Mesh(geo.cyl(0.5, 0.5, 0.02, 24), L.basic('#8a4a1c')); tea.position.set(1.35, 0.6, 0); g.add(tea);
    const handle = L.mesh(geo.torus(0.2, 0.05, 16, 8), 'blue-willow'); handle.position.set(1.95, 0.45, 0); g.add(handle);
    const saucer = L.mesh(geo.cyl(0.85, 0.7, 0.07, 28), 'blue-willow'); saucer.position.set(1.35, 0.04, 0); g.add(saucer);
    const stream = new THREE.Mesh(geo.cyl(0.045, 0.03, 1, 8), L.basic('#b8692a')); stream.userData.anim = true; g.add(stream);
    const steam = inst(geo.sphere(0.2, 10), L.basic('#f4f0e8', { transparent: true, opacity: 0.6, depthWrite: false }), 8); g.add(steam);
    g.scale.setScalar(1.15);
    return { group: g, upd(t, e, bt) {
      const tilt = 0.55 + 0.08 * Math.sin(Math.PI * bt / 2);
      pot.rotation.z = -tilt;
      const sp = V(-1.0 + 0.95 * Math.cos(tilt) + 0.2, 1.0 + 0.55 - 0.95 * Math.sin(tilt) * 0.4, 0), en = V(1.3, 0.6, 0);
      stream.position.copy(sp).add(en).multiplyScalar(0.5); stream.scale.set(1, sp.distanceTo(en), 1);
      stream.quaternion.setFromUnitVectors(V(0, 1, 0), en.clone().sub(sp).normalize());
      for (let i = 0; i < 8; i++) { const u = ((t * 0.5 + i / 8) % 1); steam.put(i, 1.35 + Math.sin(u * 6 + i) * 0.2, 0.8 + u * 2.2, 0, 0, 0, 0, 0.6 + u * 1.4); }
      steam.done();
    } };
  },
  drywall(ctx) {    // studs and sheets of drywall
    const L = ctx.looks, g = new THREE.Group();
    for (let i = 0; i < 6; i++) { const s = L.mesh(geo.box(0.12, 2.6, 0.28), 'marquetry'); s.position.set(-2 + i * 0.8, 1.3, -0.7); g.add(s); }
    for (const y of [0.06, 2.6]) { const p = L.mesh(geo.box(4.3, 0.12, 0.28), 'marquetry'); p.position.set(0, y, -0.7); g.add(p); }
    [[-1.1, -0.12], [0.6, -0.18]].forEach(([x, a]) => { const sh = L.mesh(geo.box(1.6, 2.5, 0.07), 'paper-layers#dry'); sh.position.set(x, 1.25, -0.35); sh.rotation.x = a; g.add(sh); });
    for (let i = 0; i < 5; i++) { const sh = L.mesh(geo.box(2.4, 0.07, 1.3), 'paper-layers#dry'); sh.position.set(1.0, 0.05 + i * 0.08, 0.6); sh.rotation.y = (i % 2 ? 0.05 : -0.04); g.add(sh); }
    return { group: g };
  },
  bricks(ctx) {     // a brick wall going up; the top course hops on the kick
    const L = ctx.looks, g = new THREE.Group();
    const N = 9 * 7, br = inst(geo.box(0.46, 0.22, 0.3), L.mat('fresco-plaster#brick'), N); g.add(br);
    const top = inst(geo.box(0.46, 0.22, 0.3), L.mat('fresco-plaster#brick'), 9); g.add(top);
    return { group: g, upd(t, e) {
      let k = 0; for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) br.put(k++, -2.0 + c * 0.5 + (r % 2) * 0.25, 0.13 + r * 0.25, 0, 0, 0, 0, 1); br.done();
      for (let c = 0; c < 9; c++) top.put(c, -2.0 + c * 0.5 + 0.25, 0.13 + 7 * 0.25 + e.kick * 0.25 * (c % 2 ? 1 : 0.6), 0, 0, 0, (c % 2 ? 1 : -1) * e.kick * 0.2, 1); top.done();
    } };
  },
  triangle(ctx) {   // a musical triangle with its beater; it rings on the glock and the bells
    const L = ctx.looks, g = new THREE.Group();
    const tri = new THREE.Group(); tri.userData.anim = true; g.add(tri);
    const s = 2.6, h = s * Math.sqrt(3) / 2, A = V(0, h / 2, 0), B = V(-s / 2, -h / 2, 0), C = V(s / 2, -h / 2, 0);
    for (const [p, q, k] of [[A, B, 1], [B, C, 1], [C, A, 0.86]]) { const d = q.clone().sub(p), m = L.mesh(geo.cyl(0.08, 0.08, d.length() * k, 12), 'sky-chrome'); m.position.copy(p).addScaledVector(d, k / 2); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); tri.add(m); }
    const string = new THREE.Mesh(geo.cyl(0.015, 0.015, 1.2, 6), L.basic('#e8dcc0')); string.position.set(0, h / 2 + 0.6, 0); g.add(string);
    const beater = new THREE.Group(); beater.position.set(1.4, 0.2, 0.5); beater.userData.anim = true; g.add(beater);
    const rod = L.mesh(geo.cyl(0.05, 0.05, 1.8, 8), 'sky-chrome'); rod.position.y = 0.9; rod.rotation.z = 0; beater.add(rod);
    return { group: g, bottom: h / 2 + 1.2, top: true, upd(t, e) { tri.scale.setScalar(1 + 0.05 * e.ring * Math.sin(t * 60)); tri.rotation.z = 0.06 * e.ring * Math.sin(t * 40); beater.rotation.z = 0.9 - 0.8 * e.ring; } };
  },
  illusions(ctx) {  // optical illusions: a Penrose triangle and two spinning discs, in the depth-illusion shaders
    const L = ctx.looks, g = new THREE.Group();
    const pen = new THREE.Group(); pen.position.set(-1.2, 1.7, 0); pen.userData.anim = true; g.add(pen);
    const s = 2.2;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 2; const b = L.mesh(geo.box(0.42, 0.42, s + 0.42), 'impossible-weave'); b.position.set(Math.cos(a + Math.PI / 3) * s * 0.29, Math.sin(a + Math.PI / 3) * s * 0.29, 0); b.rotation.set(0, Math.PI / 2, a + Math.PI / 3 + Math.PI / 2); b.rotation.order = 'ZYX'; pen.add(b); }
    const discs = ['op-art-lines', 'droste-tunnel'].map((id, i) => { const d = L.mesh(geo.cyl(0.95, 0.95, 0.12, 40), id); d.position.set(1.6, 1.1 + i * 1.6, -0.2 + i * 0.3); d.userData.anim = true; g.add(d); return d; });
    return { group: g, upd(t, e) { pen.rotation.y = Math.sin(t * 0.4) * 0.5; discs.forEach((d, i) => d.rotation.set(Math.PI / 2, (i ? -1 : 1) * t * 2.5, 0)); } };
  },
  housing(ctx) {    // free housing: a little row of houses, every door open and lit, and the banner over them
    const L = ctx.looks, g = new THREE.Group(), doors = [];
    for (let i = 0; i < 4; i++) {
      const x = -1.95 + i * 1.3;
      const b = L.mesh(geo.box(1.1, 0.9, 1.1), 'pointillist#house'); b.position.set(x, 0.45, 0); g.add(b);
      const r = L.mesh(prismGeo(), 'cloisonne#roofs'); r.position.set(x, 0.9, 0); r.scale.set(1.3, 1, 1.15); g.add(r);
      const gl = new THREE.Mesh(geo.box(0.3, 0.5, 0.02), L.basic('#ffd48a')); gl.position.set(x, 0.26, 0.56); gl.userData.anim = true; g.add(gl); doors.push(gl);
      const dp = new THREE.Mesh(geo.box(0.3, 0.5, 0.03), L.basic('#7a4a2a')); dp.position.set(x - 0.3, 0.26, 0.72); dp.rotation.y = -1.6; g.add(dp);
    }
    for (const sx of [-1, 1]) { const p = L.mesh(geo.cyl(0.05, 0.05, 2.8, 8), GF('wood')); p.position.set(sx * 2.7, 1.4, 0.4); g.add(p); }
    const ban = L.mesh(geo.box(5.2, 0.6, 0.06), 'knitwear#marigold'); ban.position.set(0, 2.5, 0.4); ban.userData.anim = true; g.add(ban);
    return { group: g, upd(t, e) { doors.forEach((d, i) => d.scale.setScalar(1 + 0.25 * e.brass)); ban.rotation.x = Math.sin(t * 2) * 0.1; } };
  },
  clothing(ctx) {   // extravagant clothing: a towering gown on a dress form, a ruff, a cape and a long train
    const L = ctx.looks, g = new THREE.Group();
    const skirt = L.mesh(geo.cone(1.7, 2.6, 36), 'velvet-sheen#gown'); skirt.position.y = 1.3; g.add(skirt);
    const torso = L.mesh(geo.capsule(0.42, 0.7), 'velvet-sheen#gown'); torso.position.y = 2.75; g.add(torso);
    const neck = L.mesh(geo.cyl(0.12, 0.14, 0.4, 12), GF('wood')); neck.position.y = 3.45; g.add(neck);
    const knob = L.mesh(geo.sphere(0.2, 14), GF('wood')); knob.position.y = 3.7; g.add(knob);
    const ruff = inst(geo.sphere(0.25, 12), L.mat('opal-cel'), 16); g.add(ruff);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ruff.put(i, Math.cos(a) * 0.55, 3.35, Math.sin(a) * 0.55, 0, -a, 0, 1.0, 0.45, 1.4); } ruff.done();
    for (const sx of [-1, 1]) { const sl = L.mesh(geo.sphere(0.42, 18), 'velvet-sheen#gown'); sl.position.set(sx * 0.6, 3.05, 0); g.add(sl); }
    const cape = L.mesh(new THREE.CylinderGeometry(1.25, 1.9, 3.1, 24, 1, true, Math.PI * 0.6, Math.PI * 0.8), 'knitwear#marigold'); cape.position.set(0, 1.75, -0.1); cape.userData.anim = true; g.add(cape);
    const train = L.mesh(geo.box(1.6, 0.06, 3.0), 'velvet-sheen#gown'); train.position.set(0, 0.2, -2.0); train.rotation.x = -0.12; g.add(train);
    return { group: g, upd(t, e, bt) { cape.rotation.y = Math.sin(Math.PI * bt / 2) * 0.12; } };
  },
  sun(ctx) {        // the sun
    const L = ctx.looks, g = new THREE.Group();
    g.add(L.mesh(geo.sphere(1.4, 36), 'fauve-colour#sun'));
    const rays = new THREE.Group(); rays.userData.anim = true; g.add(rays);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = L.mesh(geo.cone(0.3, 0.9, 10), 'fauve-colour#sun'); c.position.set(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0); c.rotation.z = a - Math.PI / 2; rays.add(c); }
    return { group: g, bottom: 2.3, upd(t) { rays.rotation.z = t * 0.3; } };
  },
  moon(ctx) {       // the moon, a crescent, and a star
    const L = ctx.looks, g = new THREE.Group();
    const c = L.mesh(geo.torus(1.25, 0.55, 48, 16, Math.PI * 1.15), 'opal-cel#moon'); c.rotation.z = Math.PI * 0.43; g.add(c);
    const st = L.mesh(starGeo(), 'cloisonne#gold'); st.scale.setScalar(0.35); st.position.set(0.7, 0.4, 0.2); g.add(st);
    return { group: g, bottom: 1.7 };
  },
  pickaxe(ctx) {    // a pickaxe
    const L = ctx.looks, g = new THREE.Group();
    const h = L.mesh(geo.cyl(0.13, 0.15, 3.4, 12), 'marquetry'); g.add(h);
    for (const sx of [-1, 1]) { const c = L.mesh(geo.cone(0.24, 1.6, 12), 'sky-chrome'); c.position.set(sx * 0.82, 1.62 - 0.1, 0); c.rotation.z = -sx * (Math.PI / 2 - 0.18); g.add(c); }
    const col = L.mesh(geo.box(0.45, 0.45, 0.45), 'sky-chrome'); col.position.y = 1.62; g.add(col);
    g.userData.rz0 = 0.5; g.scale.setScalar(1.4);
    return { group: g, bottom: 2.4 };
  },
  boltcutters(ctx) { // bolt cutters on a stand; the jaws bite on the snare
    const L = ctx.looks, g = new THREE.Group();
    g.scale.setScalar(1.3);
    const bc = new THREE.Group(); bc.position.set(0, 1.0, 0); bc.rotation.x = -1.05; g.add(bc);
    const arms = [-1, 1].map(sx => {
      const a = new THREE.Group(); a.position.set(0, 2.2, 0); a.userData.anim = true; bc.add(a);
      const h = L.mesh(geo.cyl(0.11, 0.11, 3.2, 10), 'sky-chrome'); h.position.y = -1.6; a.add(h);
      const grip = L.mesh(geo.cyl(0.17, 0.17, 1.1, 12), 'fauve-colour#cape'); grip.position.y = -2.7; a.add(grip);
      const jaw = L.mesh(geo.box(0.26, 0.75, 0.16), 'sky-chrome'); jaw.position.set(-sx * 0.08, 0.38, 0); a.add(jaw);
      return { a, sx };
    });
    const pin = L.mesh(geo.cyl(0.16, 0.16, 0.3, 14), 'cloisonne#gold'); pin.rotation.x = Math.PI / 2; pin.position.y = 2.2; bc.add(pin);
    const links = inst(geo.torus(0.22, 0.06, 16, 8), L.mat('sky-chrome'), 8); g.add(links);
    return { group: g, upd(t, e, bt, cut) {
      const open = 0.32 * (1 - e.snare);
      for (const { a, sx } of arms) a.rotation.z = sx * open;
      for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1, gap = cut * 0.6; links.put(i, (i - 3.5) * 0.36 + side * gap, 3.15 + (i % 2) * 0.02, 1.5, 0, i % 2 ? Math.PI / 2 : 0, 0, 1); }
      links.done();
    } };
  },
  tophat(ctx) {     // a top hat
    const L = ctx.looks, g = new THREE.Group();
    const cr = L.mesh(geo.cyl(1.0, 1.06, 1.9, 36), 'velvet-sheen#hat'); cr.position.y = 0.95; g.add(cr);
    const brim = L.mesh(geo.cyl(1.75, 1.75, 0.12, 40), 'velvet-sheen#hat'); g.add(brim);
    const band = L.mesh(geo.cyl(1.08, 1.1, 0.36, 36), 'knitwear#marigold'); band.position.y = 0.25; g.add(band);
    g.userData.rz0 = 0.15;
    return { group: g, bottom: 0.2 };
  },
  chair(ctx) {      // a chair, enormous
    const g = new THREE.Group(); const c = chair(ctx.looks, 'marquetry'); c.scale.setScalar(3.3); c.rotation.y = -1.25; c.position.z = 0.2; g.add(c);
    return { group: g };
  },
  bathtub(ctx) {    // a clawfoot bath tub full of bubbles
    const L = ctx.looks, g = new THREE.Group();
    g.scale.setScalar(1.25);
    const tub = L.mesh(geo.rbox(3.3, 1.05, 1.6, 0.48), 'blue-willow#tub'); tub.position.y = 1.0; g.add(tub);
    const rim = L.mesh(geo.torus(0.5, 0.09, 12, 32), 'blue-willow#tub'); rim.scale.set(3.2, 1.55, 1); rim.rotation.x = Math.PI / 2; rim.position.y = 1.52; g.add(rim);
    const water = new THREE.Mesh(geo.box(2.9, 0.05, 1.2), L.basic('#9fd6ff')); water.position.y = 1.5; g.add(water);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = L.mesh(geo.sphere(0.22, 14), 'cloisonne#gold'); f.position.set(sx * 1.25, 0.3, sz * 0.55); f.scale.set(1, 1.4, 1); g.add(f); }
    const tap = L.mesh(geo.cyl(0.07, 0.07, 0.7, 10), 'cloisonne#gold'); tap.position.set(-1.45, 1.8, 0); g.add(tap);
    const spout = L.mesh(geo.cyl(0.06, 0.06, 0.5, 10), 'cloisonne#gold'); spout.position.set(-1.25, 2.12, 0); spout.rotation.z = Math.PI / 2; g.add(spout);
    const NB = 30, bub = inst(geo.sphere(0.24, 14), L.basic('#eef8ff'), NB); g.add(bub);
    return { group: g, upd(t, e) {
      for (let i = 0; i < NB; i++) {
        if (i < 20) { const a = hash(i) * 6.28; bub.put(i, (hash(i * 2) - 0.5) * 2.6, 1.6 + hash(i * 3) * 0.35, (hash(i * 4) - 0.5) * 1.0, 0, 0, 0, 0.7 + hash(i * 5) * 0.8 + 0.15 * e.kick); }
        else { const u = (t * 0.35 + hash(i)) % 1; bub.put(i, (hash(i * 2) - 0.5) * 2 + Math.sin(u * 8 + i) * 0.3, 1.8 + u * 4, (hash(i * 4) - 0.5) * 0.8, 0, 0, 0, Math.max(Z, (1 - u) * 0.8)); }
      }
      bub.done();
    } };
  },
};
const BALLOONS = new Set(['peaches', 'pineapple', 'triangle', 'sun', 'moon', 'pickaxe', 'tophat']);

// the dragon: the lead float, only he can steer. Never drawn whole: lanterns along a long body, gold scale plates,
// poles carried by the crew, a head that is only a cluster of bigger lanterns and two streamers
function makeDragon(ctx, n = 36) {
  const L = ctx.looks, g = new THREE.Group();
  const lam = inst(geo.sphere(0.34, 16), L.basic('#ffcf6a'), n); g.add(lam);
  const caps = inst(geo.cyl(0.36, 0.36, 0.12, 16), L.basic('#a8231c'), n * 2); g.add(caps);
  const scales = inst(geo.rbox(0.55, 0.1, 0.42, 0.04), L.mat('cloisonne#lantern'), n * 2); g.add(scales);
  const hoops = inst(geo.torus(0.62, 0.07, 28, 8), L.mat('fauve-colour#cape'), n); g.add(hoops);
  const poles = inst(geo.cyl(0.045, 0.045, 1, 6), L.basic('#2a2220'), n); g.add(poles);
  const whisk = inst(geo.box(0.06, 0.06, 2.4), L.mat('fauve-colour#cape'), 2); g.add(whisk);
  const P = V(), Q = V();
  return {
    group: g, n,
    // path(s, out) for s in 0..1 from the head; returns the pole bases for the crew
    update(path, sc = 1, s0 = 1) {
      const bases = [];
      for (let i = 0; i < n; i++) {
        const s = i / (n - 1);
        if (s > s0) { lam.hide(i); caps.hide(i * 2); caps.hide(i * 2 + 1); scales.hide(i * 2); scales.hide(i * 2 + 1); poles.hide(i); hoops.hide(i); continue; }
        path(s, P); path(Math.min(1, s + 0.02), Q);
        const r = (i < 3 ? 1.9 - i * 0.3 : 1.15 - 0.5 * s) * sc, yaw = Math.atan2(Q.x - P.x, Q.z - P.z);
        lam.put(i, P.x, P.y, P.z, 0, 0, 0, r);
        caps.put(i * 2, P.x, P.y + 0.36 * r, P.z, 0, 0, 0, r); caps.put(i * 2 + 1, P.x, P.y - 0.36 * r, P.z, 0, 0, 0, r);
        if (i % 2 === 1 && i > 2) hoops.put(i, P.x, P.y, P.z, 0, yaw, 0, r); else hoops.hide(i);
        if (i >= 3) for (const sd of [-1, 1]) scales.put(i * 2 + (sd > 0 ? 1 : 0), P.x + sd * 0.25 * Math.cos(yaw) * r, P.y + 0.55 * r, P.z - sd * 0.25 * Math.sin(yaw) * r, 0, yaw, sd * 0.6, r);
        else { scales.hide(i * 2); scales.hide(i * 2 + 1); }
        const top = P.y - 0.4 * r, h = Math.max(0.01, top - GROUND);
        if (i % 3 === 1 || i === 0) { poles.put(i, P.x, GROUND + h / 2, P.z, 0, 0, 0, 1, h, 1); bases.push(P.clone()); } else poles.hide(i);
      }
      path(0, P);
      for (const sd of [-1, 1]) whisk.put(sd > 0 ? 1 : 0, P.x + sd * 0.9 * sc, P.y - 0.3, P.z + 1.2 * sc, 0.3, sd * 0.4, 0, sc);
      lam.done(); caps.done(); scales.done(); poles.done(); whisk.done(); hoops.done();
      return bases;
    },
  };
}

// ================================================================ the procession (one, for the whole song)
// where the floats and balloons stand centre stage: [key, beat]
const FEATURES = [
  ['sun', 22], ['synth', 32], ['tophat', 42], ['clothing', 54],
  ['peaches', 86], ['boltcutters', 97.3], ['pineapple', 106],
  ['bricks', 120], ['triangle', 131.5], ['drywall', 140],
  ['tea', 152], ['chair', 170],
  ['dragon', 200],
  ['bathtub', 222.5], ['moon', 230], ['illusions', 238],
  ['pickaxe', 248], ['housing', 262],
  ['sun', 346], ['peaches', 372], ['pineapple', 384], ['tophat', 394],
  ['dragon', 405], ['synth', 410], ['clothing', 414], ['boltcutters', 418], ['tea', 422], ['bricks', 426], ['triangle', 430], ['drywall', 434],
  ['illusions', 438], ['housing', 442], ['chair', 446], ['bathtub', 450], ['moon', 454], ['pickaxe', 458], ['sun', 462],
  ['tophat', 476], ['moon', 486],
];
// which troupes march between them, by the beat they pass centre stage
const ALL = ['band', 'tubas', 'umbrella', 'twirlers', 'kids', 'nurses', 'tumblers'];
const TROUPE_PLAN = [[0, ['band', 'umbrella']], [32, ['band', 'twirlers', 'umbrella', 'tubas']], [80, ALL], [112, ['band', 'tubas', 'band']], [144, ['nurses']], [160, ['kids', 'tumblers']],
  [176, ['umbrella']], [192, ['tubas', 'band']], [208, ['umbrella', 'twirlers', 'tumblers', 'band', 'kids']], [240, ['tubas', 'twirlers']], [272, ['band', 'tubas']],
  [333, ['umbrella', 'nurses', 'kids', 'band']], [365, ALL], [397, ALL], [461, ['band', 'umbrella', 'tubas']]];
const planAt = b => { let s = TROUPE_PLAN[0][1]; for (const [b0, l] of TROUPE_PLAN) if (b >= b0) s = l; return s; };
const ITEMS = (() => {
  const items = [], LEN = { float: 8.5, balloon: 6.5, dragon: 27 }, ROWS = 3;
  const uOf = b => zHead(T(b)) - ZF;
  const beatOfU = u => (u + ZF - HEAD0) / SPEED / SPB;
  let cursor = 0, bi = 0;
  const addBlocks = until => {
    for (;;) {
      const mid = beatOfU(cursor + 4), list = planAt(mid), kind = list[bi % list.length], K = KINDS[kind];
      const len = ROWS * K.dz + 1.6;
      if (cursor + len > until) break;
      items.push({ type: 'block', kind, u: cursor, rows: ROWS, len, bi });
      cursor += len; bi++;
    }
  };
  for (const [key, b] of FEATURES) {
    const type = key === 'dragon' ? 'dragon' : BALLOONS.has(key) ? 'balloon' : 'float', len = LEN[type];
    addBlocks(uOf(b) - len / 2);
    const u = Math.max(cursor, uOf(b) - len / 2);
    items.push({ type, key, u: u + len / 2, len, beat: b, idx: items.length });
    cursor = u + len;
  }
  addBlocks(zHead(260) + 200);
  return items;
})();

// a procession for one scene: builds only what passes during its span
function makeProcession(ctx, span, o = {}) {
  const { beat } = ctx;
  const g = new THREE.Group();
  const far = o.far ?? -96, near = o.near ?? 18;
  const uMin = zHead(span.t0) - near - 2, uMax = zHead(span.t1 + 1) - far + 30;
  const mine = ITEMS.filter(it => it.u + it.len > uMin && it.u - it.len < uMax);
  // pools: as many of each troupe as can be on screen at once
  const need = {};
  for (const it of mine) if (it.type === 'block') { const K = KINDS[it.kind]; need[it.kind] = (need[it.kind] || 0) + it.rows * K.cols; }
  const window = near - far;
  const pools = {};
  for (const [k, n] of Object.entries(need)) { pools[k] = makeTroupe(ctx, k, Math.max(1, Math.min(n, Math.ceil(window / 8) * KINDS[k].cols * 3, 170))); g.add(pools[k].group); }
  let crewN = 0;
  const things = mine.filter(it => it.type !== 'block').map((it, k) => {
    if (it.type === 'dragon') { const d = makeDragon(ctx); g.add(d.group); crewN += 14; return { it, d }; }
    const grp = new THREE.Group(); g.add(grp);
    const obj = OBJ[it.key](ctx);
    // small parts keep no ink outline (fewer draws); the big shapes keep theirs
    const strip = []; obj.group.traverse(o => { if (o.userData.hull) { const pg = o.parent.geometry; if (!pg.boundingSphere) pg.computeBoundingSphere(); if (pg.boundingSphere.radius * Math.max(o.parent.scale.x, o.parent.scale.y, o.parent.scale.z) < 0.6) strip.push(o); } });
    for (const o of strip) o.parent.remove(o);
    mergeStatic(obj.group);
    if (it.type === 'float') { const bed = floatBed(ctx, grp, SKINS[it.idx % SKINS.length]); obj.group.userData.anim = true; mergeStatic(grp); obj.group.position.y = bed.top; grp.add(obj.group); crewN += 4; return { it, grp, obj, bed }; }
    const lines = [0, 1, 2].map(() => { const m = new THREE.Mesh(geo.cyl(0.018, 0.018, 1, 5), ctx.looks.basic('#e8e0d0')); grp.add(m); return m; });
    obj.group.scale.multiplyScalar(1.3); grp.add(obj.group); crewN += 3;
    return { it, grp, obj, lines };
  });
  const crew = makeTroupe(ctx, 'crew', Math.max(1, crewN)); g.add(crew.group);
  const brassT = [...noteRows(ctx, 'brass', span.t0 - 1, span.t1 + 2), ...noteRows(ctx, 'trumpet', span.t0 - 1, span.t1 + 2)].map(r => r[0]).sort((a, b) => a - b);
  const ringT = [...noteRows(ctx, 'glock', span.t0 - 1, span.t1 + 2), ...noteRows(ctx, 'bells', span.t0 - 1, span.t1 + 2)].map(r => r[0]).sort((a, b) => a - b);
  const A = V(), B = V(), H1 = V(), DP = V();
  const env = { brass: 0, tuba: 0, snare: 0, kick: 0, ring: 0, cheer: 0 };
  const api = {
    group: g, env, feature: null,
    update(t) {
      const zh = zHead(t), bt = beat.beat(t);
      env.brass = envOf(brassT, t, 0.28); env.tuba = ctx.music.env('morphbass', t, 0.22); env.snare = beat.env('snare', t, 0.12); env.kick = beat.env('kick', t, 0.15); env.ring = envOf(ringT, t, 0.5);
      const cnt = {}; for (const k in pools) cnt[k] = 0;
      let cn = 0;
      const vis = z => z > far && z < near;
      for (const it of mine) {
        if (it.type !== 'block') continue;
        const P = pools[it.kind], K = KINDS[it.kind], z0 = zh - it.u;
        if (z0 - it.len < far || z0 > near + 2) continue;
        for (let r = 0; r < it.rows; r++) {
          const z = z0 - 0.8 - r * K.dz;
          if (!vis(z)) continue;
          for (let c = 0; c < K.cols; c++) {
            if (cnt[it.kind] >= P.n) break;
            const x = (c - (K.cols - 1) / 2) * K.dx + (hash(it.bi * 13 + r * 5 + c) - 0.5) * 0.2;
            const edge = smooth(far, far + 5, z);
            P.put(cnt[it.kind]++, x + turnX(z), GROUND, z, turnYaw(z), K.scale * Math.max(Z, edge), t, bt, r + it.bi, c, env);
          }
        }
      }
      for (const k in pools) { pools[k].done(); pools[k].use(cnt[k]); }
      for (const th of things) {
        const z = zh - th.it.u;
        if (th.it.type === 'dragon') {
          const on = z + 2 > far && z - 30 < near;
          th.d.group.visible = on;
          if (!on) continue;
          const turn = o.dragonTurn ? o.dragonTurn(t) : 0;
          const path = (s, out) => { out.set(Math.sin(s * 6.5 - t * 1.5) * 2.4 * (0.25 + s) + turn * Math.sin(s * 3) * 2 * (1 - s), GROUND + 5.0 + Math.sin(s * 7 - t * 2.1) * 0.6 + (1 - s) * turn * 1.5, z - s * 24 + turn * (1 - s) * 2.5); out.x += turnX(out.z); return out; };
          const bases = th.d.update(path, 1.15);
          for (const b of bases) if (cn < crew.n && vis(b.z)) crew.put(cn++, b.x + 0.25, GROUND, b.z + 0.1, turnYaw(b.z), 1, t, bt, 0, 0, env);
          continue;
        }
        const on = z + 4 > far && z - 4 < near;
        th.grp.visible = on;
        if (!on) continue;
        th.grp.position.set(turnX(z), GROUND, z); th.grp.rotation.y = turnYaw(z);
        th.obj.upd?.(t, env, bt, th.it.key === 'boltcutters' ? smooth(T(th.it.beat) - 0.1, T(th.it.beat) + 0.3, t) : 0);
        if (th.bed) {
          th.bed.wheels.roll(z / 0.34);
          th.obj.group.position.y = th.bed.top + 0.04 * Math.abs(Math.sin(Math.PI * bt));
          for (const [x, dz] of [[-1.1, 3.4], [1.1, 3.4], [-0.6, 4.6], [0.6, 4.6]]) if (cn < crew.n && vis(z + dz)) crew.put(cn++, x + turnX(z + dz), GROUND, z + dz, turnYaw(z + dz), 1, t, bt, 0, cn, env);
        } else {
          const bob = Math.sin(Math.PI * bt / 2 + th.it.idx) * 0.3 + 0.18 * env.kick;
          const hy = 3.8 + (o.balloonLift || 0) + (th.obj.bottom || 1.2) * 1.3 + bob;
          th.obj.group.position.set(0, hy, 0); th.obj.group.rotation.z = Math.sin(t * 0.7 + th.it.idx) * 0.08 + (th.obj.group.userData.rz0 ?? 0);
          A.set(0, hy - (th.obj.bottom || 1.2) * 1.3 + 0.2, 0);
          [[-1.7, 1.1], [1.7, 1.1], [0, -1.7]].forEach(([x, dz], j) => {
            B.set(x * 1.06, 1.55, dz);
            const ln = th.lines[j]; ln.position.copy(A).add(B).multiplyScalar(0.5); ln.scale.set(1, A.distanceTo(B), 1);
            ln.quaternion.setFromUnitVectors(V(0, 1, 0), DP.copy(B).sub(A).normalize());
            if (cn < crew.n && vis(z + dz)) crew.put(cn++, x + turnX(z + dz), GROUND, z + dz, turnYaw(z + dz), 1, t, bt, 0, j, env);
          });
        }
      }
      crew.done(); crew.use(cn);
      // the object whose moment it is (first appearances only): the scene's camera goes to it
      let best = null;
      if (!o.noFeature) for (const th of things) {
        const b = th.it.beat; if (b > 280) continue;
        const tb = T(b), dr = th.it.type === 'dragon', pre = dr ? 3.4 : 2.3, post = dr ? 4.6 : 2.3;
        const w = smooth(tb - pre, tb - pre + 0.6, t) * (1 - smooth(tb + post - 0.6, tb + post, t));
        if (w > 0.001 && (!best || w > best.w)) best = { th, w };
      }
      api.feature = null;
      if (best) { const th = best.th, z = zh - th.it.u; api.feature = { w: best.w, type: th.it.type, key: th.it.key, P: V(turnX(z), GROUND, z), hy: th.obj ? th.obj.group.position.y : 0 }; }
    },
    dispose() { for (const th of things) th.obj?.geos?.forEach(x => x.dispose()); },
  };
  return api;
}

// ================================================================ the city: a market street, a civic square, a residential row
// Calmer than the parade: plain plaster in three muted colours that turn to his colours (marigold, rose, mint) once
// the head of the parade has passed them; windows, awnings, balconies, lamps, bunting, crossings and spectators.
function makeCity(ctx, o = {}) {
  const L = ctx.looks, g = new THREE.Group();
  const RW = 6, PV = 3.2, FX = RW + PV, Z0 = 16, Z1 = o.z1 ?? -170;
  const len = Z0 - Z1, zc = (Z0 + Z1) / 2;
  const road = new THREE.Mesh(geo.box(RW * 2, 0.1, len), L.basic('#2c2b31')); road.position.set(0, GROUND - 0.05, zc); g.add(road);
  for (const sx of [-1, 1]) {
    const pav = new THREE.Mesh(geo.box(PV, 0.22, len), L.basic('#5a5650')); pav.position.set(sx * (RW + PV / 2), GROUND + 0.06, zc); g.add(pav);
    const kerb = new THREE.Mesh(geo.box(0.2, 0.26, len), L.basic('#8c867c')); kerb.position.set(sx * RW, GROUND + 0.08, zc); g.add(kerb);
  }
  // crossings
  const zeb = inst(geo.box(0.7, 0.02, 2.8), L.basic('#d8d2c4'), 32); g.add(zeb);
  [-22, -70, -118, -150].forEach((z, k) => { for (let i = 0; i < 8; i++) zeb.put(k * 8 + i, -5.2 + i * 1.5, GROUND + 0.01, z); }); zeb.done();
  // buildings
  const B = [];
  for (const side of [-1, 1]) {
    let z = Z0;
    while (z > Z1) {
      const w = 4.2 + hash(z * 1.3 + side * 7) * 3.2;
      const zc2 = z - w / 2, zone = zc2 > -32 ? 'res' : zc2 > -56 ? 'civic' : 'market';
      if (zone === 'civic' && side < 0) { z -= w; continue; }                       // the open square on the left
      if (side > 0 && zc2 > -5) { z -= w; continue; }                               // the side street the parade turns into
      const h = zone === 'market' ? 5.5 + hash(z * 2.1 + side) * 2.5 : zone === 'civic' ? 12 + hash(z) * 2 : 7 + Math.floor(hash(z * 3.3 + side) * 3) * 2.4;
      B.push({ side, z: zc2, w: w - 0.25, h, zone, v: Math.floor(hash(z * 5.7 + side * 3) * 3) });
      z -= w;
    }
  }
  const N = B.length;
  const plain = [0, 1, 2].map(v => { const m = inst(geo.box(1, 1, 1), L.mat(GF(['facA', 'facB', 'facC'][v])), N); g.add(m); return m; });
  const paint = [0, 1, 2].map(v => { const m = inst(geo.box(1, 1, 1), L.mat(GF(['paintA', 'paintB', 'paintC'][v])), N); g.add(m); return m; });
  const gable = inst(prismGeo(), L.mat(GF('roof')), N); g.add(gable);
  const cornice = inst(geo.box(1, 1, 1), L.mat(GF('roof')), N); g.add(cornice);
  const winL = inst(geo.box(0.06, 1.0, 0.7), L.basic('#ffe0a0'), N * 12); g.add(winL);
  const winD = inst(geo.box(0.06, 1.0, 0.7), L.basic('#33343d'), N * 12); g.add(winD);
  const heads = inst(geo.sphere(0.2, 10), L.mat(GF('skin')), 60); g.add(heads);
  const balc = inst(geo.box(0.8, 0.1, 1.6), L.mat(GF('roof')), N * 2); g.add(balc);
  const rail = inst(geo.box(0.05, 0.45, 1.6), L.basic('#2a2a30'), N * 2); g.add(rail);
  const awn = [0, 1, 2].map(k => { const m = inst(geo.box(1.6, 0.08, 1), L.mat(GF(['awnA', 'awnB', 'awnC'][k])), N); g.add(m); return m; });
  const BD = 6;
  let wi = 0, hi = 0, bi2 = 0, ai = [0, 0, 0];
  const H = new THREE.Matrix4();
  B.forEach((b, i) => {
    b.x = b.side * (FX + BD / 2);
    const face = b.side * FX;                         // the street face
    if (b.zone === 'res') gable.put(i, b.x, GROUND + b.h, b.z, 0, 0, 0, BD + 0.3, 1.5, b.w + 0.2); else gable.hide(i);
    if (b.zone !== 'res') cornice.put(i, b.x - b.side * 0.2, GROUND + b.h + 0.15, b.z, 0, 0, 0, BD + 0.6, 0.3, b.w + 0.3); else cornice.hide(i);
    const floors = Math.floor((b.h - 1.5) / 2.4), cols = Math.max(1, Math.floor(b.w / 1.5));
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      if (wi >= N * 12) break;
      const y = GROUND + 2.6 + f * 2.4, zz = b.z + (c - (cols - 1) / 2) * 1.5;
      if (b.zone === 'market' && f === 0) continue;
      const lit = hash(i * 17 + f * 5 + c) > 0.45;
      (lit ? winL : winD).put(wi, face - b.side * 0.01, y, zz); (lit ? winD : winL).hide(wi); wi++;
      if (lit && hi < 60 && hash(i * 3 + f + c * 7) > 0.7) heads.put(hi++, face - b.side * 0.25, y - 0.15, zz, 0, 0, 0, 1);
    }
    if (b.zone === 'res' && bi2 < N * 2) for (const f of [1, 2]) { if (f * 2.4 + 2 > b.h - 1) continue; balc.put(bi2, face - b.side * 0.4, GROUND + 1.4 + f * 2.4, b.z, 0, 0, 0, 1, 1, Math.min(1, b.w / 2)); rail.put(bi2, face - b.side * 0.78, GROUND + 1.65 + f * 2.4, b.z, 0, 0, 0, 1, 1, Math.min(1, b.w / 2)); bi2++; }
    if (b.zone === 'market') { const k = i % 3; awn[k].put(ai[k]++, face - b.side * 0.8, GROUND + 2.6, b.z, 0, 0, b.side * 0.32, 1, 1, b.w - 0.4); }
  });
  for (; wi < N * 12; wi++) { winL.hide(wi); winD.hide(wi); }
  for (; hi < 60; hi++) heads.hide(hi);
  for (; bi2 < N * 2; bi2++) { balc.hide(bi2); rail.hide(bi2); }
  awn.forEach((m, k) => { for (let i = ai[k]; i < N; i++) m.hide(i); m.done(); });
  [gable, cornice, winL, winD, heads, balc, rail, zeb].forEach(m => m.done());
  // the civic square: a clock tower, a fountain, a columned hall opposite
  const tower = L.mesh(geo.box(3.2, 17, 3.2), GF('facC')); tower.position.set(-19, GROUND + 8.5, -44); g.add(tower);
  const spire = L.mesh(geo.cone(2.6, 3.4, 4), GF('roof')); spire.position.set(-19, GROUND + 18.7, -44); spire.rotation.y = Math.PI / 4; g.add(spire);
  const clock = new THREE.Mesh(geo.cyl(1.0, 1.0, 0.1, 32), L.basic('#f3ecd8')); clock.rotation.z = Math.PI / 2; clock.position.set(-17.35, GROUND + 13.5, -44); g.add(clock);
  const hand = new THREE.Mesh(geo.box(0.05, 0.08, 0.8), L.basic('#1a1a1a')); hand.position.set(-17.28, GROUND + 13.5, -44); g.add(hand);
  const fount = L.mesh(geo.cyl(2.2, 2.4, 0.6, 32), GF('facA')); fount.position.set(-12.5, GROUND + 0.3, -40); g.add(fount);
  const water = new THREE.Mesh(geo.cyl(2.0, 2.0, 0.05, 32), L.basic('#6fb6c8')); water.position.set(-12.5, GROUND + 0.62, -40); g.add(water);
  const cols = inst(geo.cyl(0.32, 0.36, 8, 14), L.mat(GF('awnA')), 7); g.add(cols);
  for (let i = 0; i < 7; i++) cols.put(i, FX + 0.6, GROUND + 4, -36 - i * 2.8); cols.done();
  // lamps, bunting, banners (the banners and bunting are his: they appear once the parade has passed)
  const NL = Math.floor(len / 11) * 2;
  const pole = inst(geo.cyl(0.07, 0.09, 5.6, 8), L.basic('#2a2a30'), NL); g.add(pole);
  const lamp = inst(geo.sphere(0.24, 12), L.basic('#ffe3a6'), NL); g.add(lamp);
  const lamps = [];
  for (let i = 0; i < NL; i++) { const side = i % 2 ? 1 : -1, z = Z0 - 4 - Math.floor(i / 2) * 11; lamps.push({ side, z }); pole.put(i, side * (RW + 0.6), GROUND + 2.8, z); lamp.put(i, side * (RW + 0.6) - side * 0.35, GROUND + 5.6, z); }
  pole.done(); lamp.done();
  const ban = inst(geo.box(0.06, 1.7, 0.7), L.mat(GF('paintA')), NL); g.add(ban);
  const NBL = Math.floor(len / 14), FL = 17;
  const flagC = ['#ffb21e', '#19b3a6', '#ec6a8a'].map(c => { const m = inst(geo.cone(0.28, 0.55, 3), L.basic(c), NBL * 6); g.add(m); return m; });
  const string = inst(geo.box(12.6, 0.03, 0.03), L.basic('#d8d0c0'), NBL); g.add(string);
  // spectators on the pavements
  const SP = [];
  for (const side of [-1, 1]) for (let z = Z0 - 1; z > Math.max(Z1, -70); z -= 2.5) { const k = Math.floor(hash(z * 7.7 + side * 3) * 10); if (k < 2 || (side > 0 && z > -4)) continue; SP.push({ side, z: z + (hash(z * 3) - 0.5) * 0.4, row: k % 2 }); }
  const spec = makeTroupe(ctx, 'spec', SP.length); g.add(spec.group);
  const api = {
    group: g,
    update(t, front, cheer = 0) {
      const bt = ctx.beat.beat(t);
      const key = Math.round(front * 2);
      if (key !== lastKey) { lastKey = key; paintAll(front); }
      hand.rotation.x = -t * 0.2;
      const e = { cheer };
      SP.forEach((s, i) => spec.put(i, s.side * (RW + 1.4 + s.row * 0.9), GROUND + 0.17, s.z, -s.side * Math.PI / 2 + (hash(i) - 0.5) * 0.6, 0.95, t, bt, 0, 0, e));
      spec.done();
    },
  };
  function paintAll(front) {
      B.forEach((b, i) => {
        const painted = b.z > front - 1 ? 0 : 1;          // the head of the parade has passed it
        for (let v = 0; v < 3; v++) { plain[v].hide(i); paint[v].hide(i); }
        (painted ? paint : plain)[b.v].put(i, b.x, GROUND + b.h / 2, b.z, 0, 0, 0, BD, b.h, b.w);
      });
      plain.forEach(m => m.done()); paint.forEach(m => m.done());
      lamps.forEach((l, i) => { if (l.z > front) ban.hide(i); else ban.put(i, l.side * (RW + 0.6) - l.side * 0.08, GROUND + 4.2, l.z, 0, 0, (hash(i) - 0.5) * 0.08, 1, 1, 1); });
      ban.done();
      let fi = [0, 0, 0];
      for (let k = 0; k < NBL; k++) {
        const z = Z0 - 9 - k * 14;
        if (z > front) { string.hide(k); continue; }
        string.put(k, 0, GROUND + 6.4, z);
        for (let j = 0; j < FL && j < 17; j++) { const u = j / (FL - 1), x = -6 + u * 12, y = GROUND + 6.3 - Math.sin(u * Math.PI) * 0.9 - 0.3; const m = j % 3; if (fi[m] < NBL * 6) flagC[m].put(fi[m]++, x, y, z, 0, 0, Math.PI, 1, 1, 0.12); }
      }
      flagC.forEach((m, k) => { for (let i = fi[k]; i < NBL * 6; i++) m.hide(i); m.done(); });
      string.done();
  }
  let lastKey = null;
  return api;
}

// a street scene: the city, the procession, and the scene's own extras
function streetScene(ctx, span, o = {}) {
  const g = new THREE.Group();
  const frame = new THREE.Group(); g.add(frame);
  if (o.tilt) { frame.position.set(0, o.tilt.y ?? -6.5, o.tilt.z ?? -20); frame.rotation.x = o.tilt.rx ?? 0.55; }
  const city = makeCity(ctx, o.city || {}); frame.add(city.group);
  const pr = makeProcession(ctx, span, o.pr || {}); frame.add(pr.group);
  return {
    g, frame, pr,
    update(t, info) {
      pr.update(t);
      const cheer = clamp((ctx.voices.paradecrowd || 0) + (ctx.voices.lionel || 0) * 0.6 + pr.env.brass * 0.5);
      city.update(t, o.front ? o.front(t) : zHead(t), cheer);
    },
    // the camera goes to the object whose moment it is (and carries the words with it, scrimmed)
    cam(t) {
      const f = pr.feature;
      ctx._s8f = { t, on: !!f && f.w > 0.3 };
      if (!f || f.w < 0.05) return;
      const P = f.P; let cp, tp, fov = 42;
      if (f.type === 'float') { const sd = f.key === 'synth' ? 1 : -1; cp = V(P.x + sd * 4.4, GROUND + 3.9, P.z + 8.0); tp = V(P.x - sd * 2.0, GROUND + 2.3, P.z); }      // from the left: what has passed turns off to the right
      else if (f.type === 'balloon') { const y = GROUND + f.hy; cp = V(P.x - 4.0, GROUND + 2.8, P.z + 13); tp = V(P.x + 3.0, y - 0.9, P.z); fov = 50; }
      else { cp = V(P.x - 6.2, GROUND + 1.0, P.z + 7); tp = V(P.x + 1.6, GROUND + 5.2, P.z - 9); fov = 60; }
      frame.updateMatrixWorld(true); frame.localToWorld(cp); frame.localToWorld(tp);
      ctx.cam.want(cp, tp, fov, 3, V(0, 1, 0).applyQuaternion(frame.quaternion));
      ctx.textLock = f.w; ctx.post.scrim = Math.max(ctx.post.scrim, 0.3 * f.w);
      if (f.w > 0.5) ctx.lightAtCamera(2, 4, 2);
    },
    dispose() { pr.dispose(); },
  };
}

// confetti: four colours of paper falling and spinning (pure)
function makeConfetti(ctx, n, box) {
  const g = new THREE.Group(), cols = ['#ffb21e', '#19b3a6', '#c7a6ff', '#ff4f6d'];
  const ms = cols.map(c => { const m = inst(geo.box(0.16, 0.02, 0.1), ctx.looks.basic(c), n); g.add(m); return m; });
  const H = box.y1 - box.y0;
  return {
    group: g,
    update(t, k = 1, burst = 0) {
      ms.forEach((m, c) => {
        for (let i = 0; i < n; i++) {
          if (k < 0.01) { m.hide(i); continue; }
          const s = i * 4 + c, sp = 1.2 + hash(s * 1.7) * 1.4;
          const x = lerp(box.x0, box.x1, hash(s * 1.37)) + Math.sin(t * 1.3 + s) * 0.6, z = lerp(box.z0, box.z1, hash(s * 2.11));
          const y = box.y1 - ((t * sp + hash(s * 3.7) * H) % H);
          m.put(i, x, y, z, t * 3 + s, t * 2 + s * 0.3, t * 4, k * (1 + burst));
        }
        m.done();
      });
    },
  };
}

// ================================================================ the scenes on the street
// intro: Lionel clears the street, the parked cars go, the parade arrives on a marigold road
function clearStreet(ctx, span) {
  const { looks } = ctx;
  const S = streetScene(ctx, span);
  const paint = new THREE.Mesh(geo.box(11.8, 0.12, 1), looks.mat('knitwear#marigold')); S.frame.add(paint);
  const NC = 14, cars = inst(geo.rbox(1.6, 1.0, 3.2, 0.25), looks.mat('pointillist#car'), NC); S.frame.add(cars);
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      for (let i = 0; i < NC; i++) { const side = i % 2 ? 1 : -1, z = 4 - Math.floor(i / 2) * 8; const go = easeIn(clamp((t - 0.5 - 0.25 * Math.floor(i / 2)) / 1.2)); cars.put(i, side * (4.6 + go * 9), GROUND + 0.5, z, 0, 0, 0, go < 1 ? 1 : Z); }
      cars.done();
      const front = Math.min(14, zHead(t) + 2);
      paint.position.set(0, GROUND + 0.02, (front - 170) / 2); paint.scale.set(1, 1, Math.max(Z, front + 170));
      S.g.scale.setScalar(Math.max(Z, 0.001 + fadeOut(info)));
      ctx.light.set(3, 9, 6);
      ctx.bg = COL('#2a2c38').lerp(COL('#3b2a1e'), smooth(0, span.t1, t));
      ctx.fog = 0.02;
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}

// verse 1: the tailor's arch the parade walks through ("I fitted every jacket with a mouthful of pins")
function dressing(ctx, span) {
  const { looks } = ctx;
  const S = streetScene(ctx, span);
  const arch = new THREE.Group(); arch.position.set(0, GROUND, -16); S.frame.add(arch);
  for (const sx of [-1, 1]) { const p = looks.mesh(geo.box(0.5, 6.2, 0.5), 'cloisonne#gold'); p.position.set(sx * 5.7, 3.1, 0); arch.add(p); }
  const top = looks.mesh(geo.box(11.9, 0.5, 0.5), 'cloisonne#gold'); top.position.y = 6.2; arch.add(top);
  const pins = inst(geo.sphere(0.09, 8), looks.basic('#fff6d8'), 40); arch.add(pins);
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      for (let i = 0; i < 40; i++) { const tw = Math.max(0, Math.sin(t * 9 + i * 2.3)); pins.put(i, -5.6 + (i % 20) * 0.59, 6.0 + Math.floor(i / 20) * 0.42, 0.3, 0, 0, 0, 0.6 + tw); } pins.done();
      S.g.scale.setScalar(Math.max(Z, 0.001 + fadeOut(info)));
      ctx.light.set(4, 10, 4);
      ctx.bg = COL('#3a2c20');
      ctx.fog = 0.018;
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}

// pre 1: the red pen on the city map, straight through
function redPen(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group();
  const map = new THREE.Group(); map.position.set(0, -4.2, -14); map.rotation.x = 0.75; g.add(map);
  const paper = new THREE.Mesh(geo.box(40, 0.1, 26), looks.basic('#bfb197')); map.add(paper);
  const NB = 120, blocks = inst(geo.box(1, 1, 1), looks.mat(GF('facA')), NB); map.add(blocks);
  const roofs = inst(prismGeo(), looks.mat(GF('roof')), NB); map.add(roofs);
  const NC = 40, cars = inst(geo.rbox(0.5, 0.35, 1.0, 0.1), looks.mat('pointillist#car'), NC); map.add(cars);
  const B = [];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) B.push({ x: -16.5 + i * 3, z: -11 + j * 2.5, h: 0.4 + hash(i * 3 + j * 7) * 1.6 });
  const office = looks.mesh(geo.box(2.6, 3.4, 2), GF('grey')); office.position.set(0, 1.7, 11.5); map.add(office);
  const P0 = V(0, 0.12, -13), P1 = V(0, 0.12, 12);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 1), looks.basic('#e0262f')); map.add(line);
  const pen = new THREE.Group(); map.add(pen);
  const body = looks.mesh(geo.cyl(0.25, 0.25, 4, 16), 'fauve-colour#cape'); body.position.y = 2.4; pen.add(body);
  const tip = looks.mesh(geo.cone(0.25, 0.5, 16), 'fauve-colour#cape'); tip.rotation.x = Math.PI; tip.position.y = 0.25; pen.add(tip);
  const cars0 = Array.from({ length: NC }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (0.4 + hash(i) * 1.0), z: -12 + i * 0.62 }));
  const no = T(72.5) + 2.2;
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info);
      const k = smooth(span.t0 + 0.3, span.t1 - 1, t), z = lerp(P0.z, P1.z, k);
      line.position.set(0, 0.1, (P0.z + z) / 2); line.scale.z = Math.max(Z, z - P0.z);
      pen.position.set(0.15, 0.1, z); pen.rotation.set(0.35, 0, -0.25);
      B.forEach((b, i) => {
        const near = Math.abs(b.x) < 1.6, push = near ? easeOut(clamp((z - b.z + 1) / 1.2)) : 0;
        const x = b.x + Math.sign(b.x || 1) * push * 2.5;
        blocks.put(i, x, b.h / 2, b.z, 0, push * 0.4, 0, 1.8, b.h, 1.6);
        roofs.put(i, x, b.h, b.z, 0, push * 0.4, 0, 1.9, 0.6, 1.7);
      });
      blocks.done(); roofs.done();
      cars0.forEach((c, i) => { const hit = easeOut(clamp((z - c.z + 0.6) / 0.5)); cars.put(i, c.x + Math.sign(c.x) * hit * 4, 0.2 + Math.sin(hit * Math.PI) * 1.2, c.z, 0, hit * 4, hit * 3 * Math.sign(c.x), 1); });
      cars.done();
      const flat = easeIn(clamp((t - no) / 0.4));
      office.scale.set(1, Math.max(Z, 1 - 0.92 * flat), 1); office.position.y = 1.7 * (1 - 0.92 * flat);
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(-4, 10, 2);
      ctx.bg = COL('#2b2520');
      ctx.fog = 0;
    },
  };
}

// chorus 1 (and 3, and the final drop): ten thousand, seen from above; the tape across the route
function aerial(ctx, span, o = {}) {
  const { looks, beat } = ctx;
  const S = streetScene(ctx, span, { tilt: { rx: 0.55, y: -6.5, z: -20 }, pr: { far: o.far ?? -100, near: 14, balloonLift: 4 } });
  const conf = makeConfetti(ctx, 90, { x0: -12, x1: 12, y0: -6, y1: 9, z0: -16, z1: 2 }); S.g.add(conf.group);
  let tapeL = null, tapeR = null;
  if (o.cut) { tapeL = looks.mesh(geo.box(6, 0.5, 0.08), 'fauve-colour#cape'); tapeR = looks.mesh(geo.box(6, 0.5, 0.08), 'fauve-colour#cape'); S.frame.add(tapeL, tapeR); }
  return {
    S, group: S.g,
    update(t, info) {
      S.update(t, info);
      const f = fadeOut(info);
      if (tapeL) {
        const c = easeOut(clamp((t - o.cut) / 0.8)), zz = zHead(t) - ITEMS.find(it => it.key === 'boltcutters' && Math.abs(T(it.beat) - o.cut) < 1).u + 3.2;
        tapeL.position.set(-3 - c * 4, GROUND + 3.3 - c * 2.4, zz); tapeL.rotation.z = c * 0.9;
        tapeR.position.set(3 + c * 4, GROUND + 3.3 - c * 2.4, zz); tapeR.rotation.z = -c * 0.9;
      }
      conf.update(t, f, 0.6 * beat.env('crash', t, 0.5));
      S.g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(5, 12, 6);
      ctx.bg = COL(o.bg || '#3a2a1c');
      ctx.fog = 0.01;
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}
const tenThousand = (ctx, span) => aerial(ctx, span, { cut: T(97.3) });

// the drops and verse 2: the street at eye level (the stretches fly the camera through it)
function street(ctx, span, o = {}) {
  const S = streetScene(ctx, span);
  const conf = o.confetti ? makeConfetti(ctx, 60, { x0: -8, x1: 8, y0: GROUND, y1: 9, z0: -20, z1: 4 }) : null;
  if (conf) S.g.add(conf.group);
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      const f = fadeOut(info);
      if (conf) conf.update(t, f, ctx.beat.env('crash', t, 0.6));
      S.g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(-5, 11, 8);
      ctx.bg = COL(o.bg);
      ctx.fog = o.fog ?? 0.017;
      o.extra?.(t, info);
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}
const jackets = (ctx, span) => street(ctx, span, { bg: '#3a2617', confetti: true });
const parade2 = (ctx, span) => street(ctx, span, { bg: '#2e2638' });
const tubas = (ctx, span) => street(ctx, span, { bg: '#13282b', confetti: true });

// stretch scenes for the drops: no world of their own, only the camera at street level among the marchers
function streetCam(ctx, span, shots) {
  const g = new THREE.Group();
  return {
    group: g,
    update(t, info) {
      if (ctx._s8f && ctx._s8f.t === t && ctx._s8f.on) return;
      const seg = Math.floor(info.k / (8 * SPB)), u = (info.k % (8 * SPB)) / (8 * SPB);
      const s = shots[seg % shots.length](u, t);
      ctx.cam.want(s[0], s[1], s[2], 6);
      if (info.k < 0.05 || info.k % (8 * SPB) < 0.04) ctx.cam.cut();
      ctx.post.aberration = 0.25 * ctx.beat.env('kick', t, 0.12);
    },
  };
}
const STREET_SHOTS = [
  u => [V(-6.8, GROUND + 1.5, 6), V(0, GROUND + 2.2, -10), 50],              // from the kerb among the spectators
  u => [V(lerp(-4, -2, u), GROUND + 7, 9), V(0, GROUND + 2, -10), 48],
  u => [V(4.6, GROUND + 1.3, lerp(2, -3, u)), V(-1, GROUND + 2.4, -14), 52],
  u => [V(0, GROUND + 16, 6), V(0, GROUND, -12), 46],
];
const jacketsCam = (ctx, span) => streetCam(ctx, span, STREET_SHOTS);
const tubasCam = (ctx, span) => streetCam(ctx, span, [STREET_SHOTS[2], STREET_SHOTS[0], STREET_SHOTS[3], STREET_SHOTS[1]]);

// verse 2c: one man at his window, and the raincloud over it; the parade passes below and ignores him
function raincloud(ctx, span) {
  const { looks, beat } = ctx;
  const g = new THREE.Group();
  const wall = looks.mesh(geo.box(16, 12, 0.4), GF('facB')); wall.position.set(3, 2, -9); g.add(wall);
  const N = 12, wins = inst(geo.box(1.4, 1.8, 0.1), looks.basic('#ffe3a6'), N); g.add(wins);
  for (let i = 0; i < N; i++) { const x = -3 + (i % 4) * 3, y = 4.2 - Math.floor(i / 4) * 2.8; wins.put(i, x, y, -8.75, 0, 0, 0, i === 5 ? Z : 1); } wins.done();
  const W5 = V(3, 1.4, -8.7);
  const dark = new THREE.Mesh(geo.box(1.4, 1.8, 0.1), looks.basic('#3a3d44')); dark.position.copy(W5); g.add(dark);
  const sil = new THREE.Mesh(geo.sphere(0.32, 16), looks.basic('#15161a')); sil.position.copy(W5).add(V(0, 0.2, 0.1)); g.add(sil);
  const sh = new THREE.Mesh(geo.rbox(1.0, 0.6, 0.2, 0.15), looks.basic('#15161a')); sh.position.copy(W5).add(V(0, -0.55, 0.1)); g.add(sh);
  const cloud = new THREE.Group(); cloud.position.copy(W5).add(V(0, 2.0, 1.2)); g.add(cloud);
  for (let i = 0; i < 7; i++) { const c = looks.mesh(geo.sphere(0.45 + hash(i) * 0.3, 18), GF('grey')); c.position.set((i - 3) * 0.38, Math.sin(i * 1.7) * 0.2, (hash(i * 3) - 0.5) * 0.4); cloud.add(c); }
  const NR = 60, rain = inst(geo.box(0.02, 0.35, 0.02), looks.basic('#9aa6b8', { transparent: true, opacity: 0.7 }), NR); g.add(rain);
  const kinds = ['band', 'umbrella', 'tubas', 'twirlers'];
  const trs = kinds.map(k => { const tr = makeTroupe(ctx, k, 14); g.add(tr.group); return tr; });
  const boo = T(191), env = { brass: 0, tuba: 0, snare: 0, kick: 0, ring: 0 };
  return {
    group: g,
    update(t, info) {
      const f = fadeOut(info), bt = beat.beat(t);
      env.brass = ctx.music.env('brass', t, 0.25); env.tuba = ctx.music.env('morphbass', t, 0.2); env.snare = beat.env('snare', t, 0.12);
      for (let i = 0; i < NR; i++) { const x = (hash(i) - 0.5) * 2.2, y = 1.8 - ((t * 5 + hash(i * 2) * 2.4) % 2.4); rain.put(i, cloud.position.x + x, cloud.position.y + y - 0.4, cloud.position.z + (hash(i * 5) - 0.5) * 0.8, 0, 0, 0, 1); }
      rain.done();
      cloud.scale.setScalar(1 + 0.04 * Math.sin(t * 2) + 0.25 * (t > boo ? Math.exp(-(t - boo) / 0.3) : 0));
      // below, the parade passes left to right in full colour, troupe after troupe
      trs.forEach((tr, b) => {
        for (let i = 0; i < tr.n; i++) {
          const row = i % 2, col = Math.floor(i / 2);
          const x = -26 + ((t * SPEED + col * KINDS[kinds[b]].dz + b * 14) % 52);
          tr.put(i, x, GROUND, -5.2 + row * 1.5, Math.PI / 2, KINDS[kinds[b]].scale * 1.1 * f, t, bt, col, row, env);
        }
        tr.done();
      });
      g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(-3, 8, 4);
      ctx.bg = COL('#2a2520');
      ctx.fog = 0.01;
    },
  };
}

// pre 2: out in front, the serpent, lanterns in its teeth: the lead float at dusk; it turns for him
function serpent(ctx, span) {
  const turnAt = T(200.5);
  const S = streetScene(ctx, span, { pr: { dragonTurn: t => smooth(turnAt, turnAt + 1.6, t) } });
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      S.g.scale.setScalar(Math.max(Z, 0.001 + fadeOut(info)));
      ctx.light.set(0, 4, -6);
      ctx.bg = COL('#140f1c');
      ctx.fog = 0.016;
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}

// chorus 2: streamers across the street, confetti on the bells
function streamers(ctx, span) {
  const { looks, beat } = ctx;
  const S = streetScene(ctx, span);
  const ids = ['knitwear#marigold', 'cloisonne#teal', 'fauve-colour#cape', 'knitwear#skirt'], geos = [];
  for (let i = 0; i < 9; i++) {
    const z = 2 - i * 8, sag = 1.2 + hash(i) * 0.8;
    const pts = []; for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push(V(lerp(-8.6, 8.6, u), GROUND + 8.2 - Math.sin(u * Math.PI) * sag, z)); }
    const tg = tube(pts, 0.12, 40); geos.push(tg); S.frame.add(looks.mesh(tg, ids[i % 4]));
  }
  const conf = makeConfetti(ctx, 110, { x0: -7, x1: 7, y0: GROUND, y1: 8, z0: -40, z1: 4 }); S.g.add(conf.group);
  const bells = noteRows(ctx, 'bells', span.t0, span.t1).map(r => r[0]);
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      const f = fadeOut(info), bell = envOf(bells, t, 0.8);
      conf.update(t, f, bell + beat.env('crash', t, 0.6));
      S.g.scale.setScalar(Math.max(Z, 0.001 + f));
      ctx.light.set(0, 9 + 2 * bell, 2);
      ctx.bg = COL('#1d1530');
      ctx.fog = 0.018;
      S.cam(t);
    },
    dispose() { S.dispose(); geos.forEach(x => x.dispose()); },
  };
}

// ================================================================ THE TURN: the route goes in through his own front door
const TB = { A: 272, room: 292, B: 304, C: 318, fill: 329, out: 333 };
function lostInside(ctx, span) {
  const { looks, beat } = ctx;
  // distance walked: a step per beat, fast in the corridors, half tempo in the room, rushing in the fill;
  // the walk stops in the room (from beat 296) and holds until two bars after the rain gets its coat (305 + 8)
  const rate = b => b < TB.room ? 3.2 : b < 296 ? 1.0 : b < 313 ? 0 : b < TB.C ? 5.5 : b < TB.fill ? 4.6 : 6.5;
  const D = []; { let d = 0; for (let b = TB.A - 6; b <= TB.out + 4; b++) { D.push(d); d += rate(b) * SPB * 2; } }
  const dist = t => { const b = beat.beat(t) - (TB.A - 6), i = Math.floor(b), u = b - i; const a = D[clamp(i, 0, D.length - 1)], c = D[clamp(i + 1, 0, D.length - 1)]; return lerp(a, c, easeInOut(u)); };
  const dStop = D[296 - (TB.A - 6)];
  const SEQ = ['hall', 'twist', 'hall', 'flight', 'hall', 'hall', 'flight', 'twist', 'hall', 'twist', 'flight', 'hall', 'twist', 'hall', 'flight'];
  let acc = 0;
  const m = makeMansion(ctx, {
    seed: 8,
    looks: { step: 'ebru-marbling#house', wall: 'paper-layers', wall2: 'fresco-plaster', trim: 'cloisonne#gold', column: 'cloisonne#teal', roof: 'cloisonne#teal', door: 'disco-facets', glow: '#ffd9a0' },
    plan: n => {
      const type = n < 2 ? 'flight' : SEQ[(n - 2) % SEQ.length];
      const len0 = type === 'flight' ? Math.hypot(12, 6) : 6;
      let out = type;
      if (acc + len0 > dStop - 7 && acc < dStop + 9) out = { type: 'hall', room: 'empty', turn: false };
      acc += typeof out === 'object' ? 6 : len0;
      return out;
    },
  });
  const g = new THREE.Group(); g.add(m.group);
  const band = makeTroupe(ctx, 'band', 18); g.add(band.group);
  const tub = makeTroupe(ctx, 'tubas', 8); g.add(tub.group);
  const umb = makeTroupe(ctx, 'umbrella', 8); g.add(umb.group);
  // the rain he found inside, and the coat he gave it
  const cloud = new THREE.Group(); g.add(cloud);
  for (let i = 0; i < 6; i++) { const c = looks.mesh(geo.sphere(0.32 + hash(i) * 0.2, 16), GF('grey')); c.position.set((i - 2.5) * 0.3, Math.sin(i * 1.7) * 0.15, (hash(i * 3) - 0.5) * 0.3); cloud.add(c); }
  const coat = looks.mesh(geo.cone(0.75, 0.9, 20, true), 'knitwear#marigold'); coat.position.y = -0.45; cloud.add(coat);
  const NR = 30, rain = inst(geo.box(0.02, 0.3, 0.02), looks.basic('#9aa6b8'), NR); cloud.add(rain);
  const t0 = T(TB.A), tRoom = T(TB.room), tEnd = T(TB.out), coatAt = T(305);
  const MET = [[TB.A, 5], [TB.room, 4], [TB.B, 3.5], [TB.C, 5.5], [TB.fill, 4]];
  const Mx = new THREE.Matrix4(), env = { brass: 0, tuba: 0, snare: 0, kick: 0, ring: 0 };
  const frameM = (dd, side) => { const fr = m.frame(dd); return Mx.makeBasis(fr.right, fr.up, fr.fwd).setPosition(fr.foot.clone().addScaledVector(fr.right, side)); };
  return {
    group: g,
    update(t, info) {
      const d = dist(t), bt = beat.beat(t);
      m.update(d, { reach: 2, density: 0.45, escher: 0, doors: 0.3 + 0.7 * beat.env('snare', t, 0.25), glow: 0.8 + 0.4 * ctx.music.env('brass', t, 0.2), decor: smooth(t0 - 1, t0 + 2, t) });
      env.brass = ctx.music.env('brass', t, 0.25) + ctx.music.env('brass2', t, 0.25); env.tuba = ctx.music.env('morphbass', t, 0.2); env.snare = beat.env('snare', t, 0.12);
      // the parade ahead of us along the path, walking on whatever is the floor
      for (let i = 0; i < band.n; i++) band.putFrame(i, frameM(d + 3 + Math.floor(i / 2) * 1.6, i % 2 ? 0.6 : -0.6), 0.9, t, bt, Math.floor(i / 2), i % 2, env);
      band.done();
      for (let i = 0; i < umb.n; i++) umb.putFrame(i, frameM(d + 18 + Math.floor(i / 2) * 1.8, i % 2 ? 0.6 : -0.6), 0.9, t, bt, Math.floor(i / 2), i % 2, env);
      umb.done();
      for (let i = 0; i < tub.n; i++) tub.putFrame(i, frameM(d + 26 + i * 1.8, i % 2 ? 0.5 : -0.5), 0.9, t, bt, i, i % 2, env);
      tub.done();
      // the rain walks with us from the room until two bars after it gets its coat
      const hold = T(305) + 8 * SPB;
      const fr = m.frame(Math.min(d, dist(hold)) + 5.0);
      cloud.position.copy(fr.foot).addScaledVector(fr.up, 2.4).addScaledVector(fr.right, 0.2);
      cloud.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fr.right, fr.up, fr.fwd));
      const show = smooth(tRoom - 2, tRoom, t) * (1 - smooth(hold, hold + 1.5, t));
      cloud.scale.setScalar(Math.max(Z, show * 1.1));
      coat.scale.setScalar(Math.max(Z, backOut(clamp((t - coatAt) / 0.6), 2)));
      for (let i = 0; i < NR; i++) rain.put(i, (hash(i) - 0.5) * 1.4, -((t * 4 + hash(i * 2) * 2.6) % 2.6) - 0.3, (hash(i * 5) - 0.5) * 0.6);
      rain.done();
      const r = m.rig(d, 'walk', { height: 0.25, pitch: 0.1, fov: 62 });
      ctx.cam.want(r.pos, r.target, r.fov, 5, r.up);
      if (info.k < 0.05) ctx.cam.cut();
      ctx.textLock = 1;
      ctx.post.scrim = 0.55;
      ctx.lightAtCamera(1.5, 3, 3);
      ctx.fog = 0.05;
      ctx.bg = COL('#1a1420');
      let start = TB.A, len = 5;
      for (const [b0, l] of MET) if (bt >= b0) { start = b0; len = l; }
      const barU = ((bt - start) % len) / len;
      ctx.post.tilt = (bt < TB.out ? 1 : 0) * Math.sin(Math.floor((bt - start) / len) * 2.1 + start) * 0.06 * (1 - easeOut(clamp(barU * 3)));
      ctx.post.trail = bt >= TB.B && bt < TB.fill ? 0.55 : 0;
      ctx.post.flash = Math.max(ctx.post.flash, smooth(tEnd - 1.2, tEnd, t) * 0.6);
      g.visible = t < tEnd;
    },
    dispose() { m.dispose(); },
  };
}

// ================================================================ bridge: the street again; worthy if you never march at all
function curb(ctx, span) {
  const { looks } = ctx;
  const S = streetScene(ctx, span);
  const one = new THREE.Group(); one.position.set(-4.6, GROUND + 0.2, 1.5); one.rotation.y = 0.9; one.scale.setScalar(1.4); S.frame.add(one);
  const b = looks.mesh(geo.capsule(0.24, 0.5), GF('plain')); b.position.y = 0.55; b.rotation.x = -0.15; one.add(b);
  const h = looks.mesh(geo.sphere(0.2, 18), GF('skin')); h.position.set(0, 1.15, 0.05); one.add(h);
  for (const sx of [-1, 1]) { const l = looks.mesh(geo.capsule(0.09, 0.45), GF('navy')); l.position.set(sx * 0.14, 0.15, 0.32); l.rotation.x = Math.PI / 2; one.add(l); }
  const pool = new THREE.Mesh(geo.cyl(1.4, 1.4, 0.02, 40), looks.basic('#ffd9a0', { transparent: true, opacity: 0.08, depthWrite: false })); pool.position.set(-4.6, GROUND + 0.2, 1.5); S.frame.add(pool);
  const bells = noteRows(ctx, 'bells', span.t0, span.t1).map(r => r[0]);
  return {
    group: S.g,
    update(t, info) {
      S.update(t, info);
      pool.scale.setScalar(1 + 0.15 * envOf(bells, t, 1));
      S.g.scale.setScalar(Math.max(Z, 0.001 + fadeOut(info)));
      if (info.k < 0.05) ctx.cam.cut();
      ctx.light.set(-4.5, 2.6, 7);
      ctx.bg = COL('#3a2c22');
      ctx.fog = 0.02;
      S.cam(t);
    },
    dispose() { S.dispose(); },
  };
}

// chorus 3: even the rain is dancing in my clothes
function rainDances(ctx, span) {
  const inner = aerial(ctx, span, { bg: '#2e2a3c' });
  const { looks, beat } = ctx;
  const cloud = new THREE.Group(); inner.group.add(cloud);
  for (let i = 0; i < 9; i++) { const c = looks.mesh(geo.sphere(0.7 + hash(i) * 0.5, 18), GF('grey')); c.position.set((i - 4) * 0.6, Math.sin(i * 1.7) * 0.3, (hash(i * 3) - 0.5) * 0.6); cloud.add(c); }
  const coat = looks.mesh(geo.cone(1.9, 1.9, 24, true), 'knitwear#marigold'); coat.position.y = -1.0; cloud.add(coat);
  const drops = ['#ffb21e', '#19b3a6', '#c7a6ff', '#ffd21e'].map(c => { const m = inst(geo.box(0.05, 0.5, 0.05), looks.basic(c), 40); cloud.add(m); return m; });
  return {
    group: inner.group,
    update(t, info) {
      inner.update(t, info);
      const bt = beat.beat(t);
      cloud.position.set(Math.sin(bt * Math.PI / 2) * 3, 4.2 + Math.abs(Math.sin(bt * Math.PI)) * 0.5, -10);
      cloud.rotation.z = Math.sin(bt * Math.PI) * 0.2;
      drops.forEach((m, c) => { for (let i = 0; i < 40; i++) { const s = i * 4 + c; m.put(i, (hash(s) - 0.5) * 5, -1.5 - ((t * 6 + hash(s * 2) * 9) % 9), (hash(s * 3) - 0.5) * 2); } m.done(); });
    },
    dispose() { inner.dispose(); },
  };
}

// final drop: here come the floats, here come the dragon: every float at once, from above
function dragonFloat(ctx, span) {
  const inner = aerial(ctx, span, { bg: '#3b2a1e', far: -82 });
  const slam0 = T(429), slam1 = T(445);
  return {
    group: inner.group,
    update(t, info) {
      inner.update(t, info);
      const kick = ctx.beat.env('kick', t, 0.15);
      ctx.post.aberration = Math.max(ctx.post.aberration, 0.3 * (t > slam0 && t < slam1 ? kick : 0));
    },
    dispose() { inner.dispose(); },
  };
}
const floatsCam = (ctx, span) => streetCam(ctx, span, [
  u => [V(0, GROUND + 26, 16), V(0, GROUND, -30), 46],
  u => [V(-7, GROUND + 3, 8), V(0, GROUND + 6, -20), 56],
  u => [V(14, GROUND + 11, lerp(2, -8, u)), V(0, GROUND + 4, -26), 44],
  u => [V(0, GROUND + 1.6, 12), V(0, GROUND + 6, -30), 60],
]);

// ================================================================ outro: the closed car, the window down an inch
function closedCar(ctx, span) {
  const { looks } = ctx;
  const g = new THREE.Group(); g.position.set(0, 0, 2);
  const S = streetScene(ctx, span, { pr: { noFeature: true } }); S.g.position.set(0, 0, -16); g.add(S.g);
  const dark = looks.basic('#0b0b0d');
  const frame = new THREE.Group(); g.add(frame);
  for (const [x, y, w, h] of [[0, 5.2, 18, 4], [0, -4.6, 18, 4.4], [-8.2, 0, 4, 12], [8.2, 0, 4, 12]]) { const b = new THREE.Mesh(geo.box(w, h, 0.3), dark); b.position.set(x, y, 0); frame.add(b); }
  const post = new THREE.Mesh(geo.box(0.5, 8, 0.3), dark); post.position.set(1.8, 0.4, 0.05); post.rotation.z = -0.12; frame.add(post);
  const glass = new THREE.Mesh(geo.box(12.6, 6.4, 0.05), looks.basic('#4a5468', { transparent: true, opacity: 0.12, depthWrite: false })); glass.position.set(0, -0.15, -0.1); frame.add(glass);
  const gap = new THREE.Mesh(geo.box(12.4, 0.16, 0.06), looks.basic('#ffe9c2')); gap.position.set(0, 3.12, -0.05); frame.add(gap);
  const sill = new THREE.Mesh(geo.box(12.6, 0.12, 0.6), looks.basic('#2a2a30')); sill.position.set(0, -3.35, 0.2); frame.add(sill);
  return {
    group: g,
    update(t, info) {
      const q = ctx.quiet;
      S.update(t, info);
      S.g.visible = q < 0.98;
      S.g.scale.setScalar(Math.max(Z, 1 - 0.5 * q));
      gap.scale.y = 1 + 1.5 * ctx.music.env('brass', t, 0.4) + 0.6 * ctx.music.env('trumpet', t, 0.4);
      ctx.post.lofi = Math.max(ctx.post.lofi, 0.25);
      ctx.light.set(0, 3.2, 1);
      ctx.bg = COL('#262832').multiplyScalar(1 - 0.5 * q);
      ctx.fog = 0.035;
      g.scale.setScalar(Math.max(Z, 1 - easeOut(info.out)));
    },
    dispose() { S.dispose(); },
  };
}

// ================================================================ the shader score
const SEC = [[0, 'intro'], [32, 'verse'], [64, 'pre'], [80, 'chorus'], [112, 'drop'], [144, 'verse2'], [192, 'pre2'], [208, 'chorus'], [240, 'drop'],
  [272, 'turn'], [333, 'bridge'], [365, 'chorus3'], [397, 'final'], [461, 'outro']];
const secAt = b => { let s = SEC[0]; for (const e of SEC) if (b >= e[0]) s = e; return s[1]; };

function shade(t, ctx) {
  const L = ctx.looks, b = ctx.beat, m = ctx.music, bt = b.beat(t), sec = secAt(bt);
  const kick = b.env('kick', t, 0.12), snare = b.env('snare', t, 0.08), clap = b.env('clap', t, 0.12);
  const tuba = m.env('morphbass', t, 0.2), brass = m.env('brass', t, 0.2), glock = m.env('glock', t, 0.3);
  // the crowd: quiet, flat, one or two colours a figure, never animated
  for (const [k, c] of Object.entries(LOOK)) L.P(GF(k)).color('uColor', c[0], 1).color('uShadow', c[1], 1).color('uLight', c[2], 1).color('uBounce', c[1], 0.6).color('uUnder', c[2], 0.5).set('uBrush', 0.25).set('uScumble', 0.1).set('uSpeckle', 0);
  // the floats and balloons: the patterned shaders are played here
  L.P('knitwear#marigold').color('uYarn', '#ffb21e', 1).color('uYarn2', '#e2552a', 1).set('uSize', 8 + 4 * clap).set('uBand', 1.4);
  L.P('knitwear#skirt').color('uYarn', '#19b3a6', 1).color('uYarn2', '#ffd23a', 1).set('uSize', 10).set('uBand', 2.2 + snare);
  L.P('cloisonne#teal').color('uGold', '#e8d08a', 1).set('uPalette', 0.35).set('uScale', 2).set('uGloss', 1.4);
  L.P('cloisonne#gold').color('uGold', '#ffd45a', 1).set('uWire', 0.006).set('uGloss', 1.6);
  L.P('cloisonne#lantern').color('uGold', '#ffcf6a', 1).set('uPalette', 0.8).set('uWarp', 0.4 + 0.5 * tuba);
  L.P('cloisonne#synth').color('uGold', '#c9a24a', 1).set('uPalette', 0.6).set('uScale', 3);
  L.P('cloisonne#pine').color('uGold', '#7a5a1a', 1).set('uPalette', 0.12).set('uScale', 3.6).set('uWarp', 0.1 + 0.3 * kick);
  L.P('cloisonne#roofs').set('uPalette', 0.9).set('uScale', 1.4);
  L.P('fauve-colour#cape').color('uHot', '#ff2d3c', 1).color('uSun', '#ff6a4a', 1).color('uCool', '#c3162e', 1).set('uStrokes', 3);
  L.P('fauve-colour#sun').color('uHot', '#ff8a1e', 1).color('uSun', '#ffd640', 1).color('uCool', '#ffb21e', 1).color('uDeep', '#f0602a', 1).set('uStrokes', 3 + 3 * glock);
  L.P('retro-beads#knob').color('uFluoro', '#ff4f6d', 1).set('uReturn', 1 + 2 * tuba);
  L.P('velvet-sheen#peach').color('uColor', '#ff9a6a', 1).color('uSheen', '#ffd2b0', 1).set('uSheenAmt', 1.2 + 0.6 * kick);
  L.P('velvet-sheen#gown').color('uColor', '#a3125a', 1).color('uSheen', '#ff8ac8', 1).set('uSheenAmt', 1.0 + 0.8 * brass);
  L.P('velvet-sheen#hat').color('uColor', '#1c1426', 1).color('uSheen', '#8a7aa8', 1).set('uSheenAmt', 1.4);
  L.P('opal-cel#moon').color('uBase', '#f4f0dc', 1).set('uFlow', 0.1);
  L.P('blue-willow#tub').set('uScale', 1.6).set('uGloss', 1.4);
  L.P('paper-layers#dry').color('uPaperA', '#eeeae0', 1).color('uPaperB', '#d6d2c8', 1).color('uPaperC', '#b8b4aa', 1).set('uLayers', 4);
  L.P('fresco-plaster#brick').color('uPlaster', '#b8553a', 1).color('uPigment', '#8a3a24', 1).color('uLight', '#e88a68', 1).set('uCracks', 0.6);
  L.P('pointillist#house').color('uColor', '#f4d9a8', 0.8).color('uColor2', '#ffc07a', 0.6).set('uDots', 24);
  L.P('pointillist#car').color('uColor', '#6e7480', 0.8).color('uColor2', '#7c8088', 0.8).set('uDots', 26);
  L.P('pointillist#grey').color('uColor', '#7b7f88', 0.9).color('uColor2', '#8f939b', 0.9).set('uComplement', 0.1);
  L.P('ebru-marbling#house').set('uComb', 0.4).set('uBands', 6);
  L.P('op-art-lines').set('uAngle', (t * 20) % 180).set('uPeriod', 10 + 6 * kick);
  L.P('droste-tunnel').set('uSpeed', 0.6 + 1.2 * tuba).set('uTwist', 0.45 + 0.4 * Math.sin(t * 0.5));
  L.P('impossible-weave').set('uSlide', 0.2 * Math.sin(t * 0.8));
  L.P('disco-facets').set('uSpin', 0.3 + 0.4 * kick);
  L.P('sky-chrome').set('uSpin', 0.1);

  // --- the song's own set: what the lead's letters are made of
  const fv = L.P('fauve-colour'), kn = L.P('knitwear'), rb = L.P('retro-beads'), dsc = L.P('disco-facets'), eb = L.P('ebru-marbling'), cl = L.P('cloisonne'), pt = L.P('pointillist');
  if (sec === 'turn') {
    // the Turn: indoors. The club he swore off: the mirror facets spin with as many sectors as the metre has beats;
    // the costume colours drain to his house's paper and plaster; the marbling is combed straight
    let met = 5; if (bt >= 292) met = 4; if (bt >= 304) met = 7; if (bt >= 318) met = 11; if (bt >= 329) met = 4;
    dsc.set('uSectors', met).set('uSpin', bt >= 292 && bt < 304 ? 0.05 : 0.6).set('uTile', 16).set('uGlint', 1.6);
    fv.set('uStrokes', 12).set('uGap', 0.1).color('uHot', '#d8c7b0', 0.7).color('uSun', '#efe1c6', 0.7).color('uDeep', '#6a5a7a', 0.5);
    kn.set('uSize', 20).set('uFuzz', 0.2).set('uBand', 0);
    eb.set('uComb', 0).set('uSwirl', 0).set('uBands', 20);
    cl.set('uWarp', 0).set('uSat', 0.3);
    pt.set('uDots', 45).set('uComplement', 0);
    rb.set('uReturn', 0.4).set('uStripes', 4);
    ctx.post.sat = 0.75;
  } else if (sec === 'drop' || sec === 'final') {
    rb.set('uReturn', 1 + 2 * brass).set('uLobe', 4 + 40 * brass).set('uStripes', 2 + 3 * snare);
    eb.set('uComb', 0.4 + 2 * tuba).set('uSwirl', 0.6 + 1.8 * tuba).set('uBands', 6);
    dsc.set('uSpin', 0.3 + 0.6 * kick).set('uGlint', 1 + kick);
    fv.set('uStrokes', 2 + 3 * kick).set('uGap', 1.2);
    kn.set('uSize', 5 + 6 * kick).set('uFuzz', 1.2);
    cl.set('uWarp', 0.6 + 0.5 * tuba).set('uPalette', (bt / 8) % 1);
    pt.set('uDots', 10 + 10 * kick).set('uDotSize', 0.6);
    L.P('ebru-marbling').set('uComb', 0.4 + 2 * tuba);
    ctx.post.aberration = Math.max(ctx.post.aberration, 0.2 * kick);
  } else if (/chorus/.test(sec)) {
    fv.set('uStrokes', 6 + 4 * clap).set('uGap', 0.7);
    kn.set('uSize', 8 + 6 * clap).set('uBand', 2.5).set('uFuzz', 1);
    rb.set('uReturn', 1.6 + 1.2 * brass);
    eb.set('uComb', 1.2).set('uSwirl', 1.2 + 0.6 * kick);
    dsc.set('uTile', 9);
    cl.set('uSat', 1.4).set('uPalette', 0.2 + 0.2 * Math.sin(bt * 0.25));
    pt.set('uDots', 18).set('uDivision', 1);
    if (sec === 'chorus3') { fv.color('uCanvas', '#c7a6ff', 0.4); eb.color('uCol1', '#19b3a6', 0.6); }
  } else if (sec === 'outro') {
    fv.set('uStrokes', 1.5).set('uGap', 0).color('uHot', '#8a8f99', 0.6).color('uSun', '#c9ccd2', 0.5);
    kn.set('uSize', 22).set('uFuzz', 0.1).set('uBand', 0);
    pt.set('uDots', 45).set('uComplement', 0).set('uDivision', 0.2);
    eb.set('uComb', 0).set('uSwirl', 0.2);
    dsc.set('uSpin', 0).set('uGlint', 0.3);
    ctx.post.sat = 0.65;
  } else {
    const k = sec === 'pre' || sec === 'pre2' ? clamp((bt % 16) / 16) : 0;
    fv.set('uStrokes', 2 + 8 * k).set('uGap', 0.3);
    kn.set('uSize', 4 + 10 * k).set('uBand', 0.8).set('uFuzz', 0.6);
    rb.set('uReturn', 0.6 + 1.5 * k + 0.6 * brass).set('uStripes', 1);
    eb.set('uComb', 0.3 + k).set('uSwirl', 0.3 + k).set('uBands', 4);
    dsc.set('uTile', 4).set('uMirror', 0.6);
    cl.set('uWarp', 0.2).set('uSat', 0.8);
    pt.set('uDots', 8 + 20 * k).set('uDotSize', 0.6);
    if (sec === 'pre2') { fv.color('uHot', '#ffcf6a', 0.6).color('uDeep', '#140f1c', 0.5); }
    if (sec === 'bridge') { fv.set('uStrokes', 1).set('uGap', 0); pt.set('uComplement', 0.9); }
  }
}

export default {
  shaders: {
    signature: 'fauve-colour',
    set: ['fauve-colour', 'knitwear', 'retro-beads', 'disco-facets', 'ebru-marbling', 'cloisonne', 'pointillist'],
    extra: [...Object.keys(LOOK).map(GF), ...FLOAT_IDS, 'crayon-resist'],
  },
  moments: {
    turn: { from: { beat: 272 }, to: { beat: 333 } },
    small: ['I watch it from the car', 'with the window down', 'so I can hear the horns'],
    almost: ['I looked for one face', 'and only found the rain'],
    hero: ['worthy'],
    dragon: ['serpent', 'dragon'],
  },
  cast: { paradecrowd: { shader: 'crayon-resist' } },
  stretches: [null, 'jacketsCam', 'jacketsCam', 'tubasCam', 'tubasCam', null, 'floatsCam', 'floatsCam', null],
  score: [
    { scene: 'clearStreet', from: { beat: 0 }, to: { beat: 32 } },
    { scene: 'dressing', from: { beat: 32 }, to: { beat: 64 } },
    { scene: 'redPen', from: { beat: 64 }, to: { beat: 80 } },
    { scene: 'tenThousand', from: { beat: 80 }, to: { beat: 112 } },
    { scene: 'jackets', from: { beat: 112 }, to: { beat: 144 } },
    { scene: 'parade2', from: { beat: 144 }, to: { beat: 176 } },
    { scene: 'raincloud', from: { beat: 176 }, to: { beat: 192 } },
    { scene: 'serpent', from: { beat: 192 }, to: { beat: 208 } },
    { scene: 'streamers', from: { beat: 208 }, to: { beat: 240 } },
    { scene: 'tubas', from: { beat: 240 }, to: { beat: 272 } },
    { scene: 'curb', from: { beat: 333 }, to: { beat: 365 } },
    { scene: 'rainDances', from: { beat: 365 }, to: { beat: 397 } },
    { scene: 'dragonFloat', from: { beat: 397 }, to: { beat: 461 } },
    { scene: 'closedCar', from: { beat: 461 }, to: { beat: 506 } },
  ],
  turn: 'lostInside',
  shade,
  scenes: { clearStreet, dressing, redPen, tenThousand, jackets, jacketsCam, parade2, raincloud, serpent, streamers, tubas, tubasCam, lostInside, curb, rainDances, dragonFloat, floatsCam, closedCar },
  motif: ctx => { const o = OBJ.tophat(ctx); o.group.scale.setScalar(0.6); return o.group; },
  // for testing: where each float and balloon is centre stage
  _features: FEATURES, _items: ITEMS,
};

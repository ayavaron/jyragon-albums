// Shared shape kit for song scenes. Geometries from geo.* are cached and shared (never disposed by the runner).
// Build objects in a song's shader with looks.mesh(geometry, shaderId); plain lights with looks.basic('#hex').
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TeapotGeometry } from 'three/addons/geometries/TeapotGeometry.js';

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) { const g = make(); g.userData.keep = true; cache.set(key, g); }
  return cache.get(key);
}

// cached primitive geometries; pass sizes, get a shared geometry
export const geo = {
  box: (w = 1, h = 1, d = 1) => cached(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  rbox: (w = 1, h = 1, d = 1, r = 0.08) => cached(`rbox${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r)),
  sphere: (r = 0.5, seg = 32) => cached(`sph${r},${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1))),
  ico: (r = 0.5, detail = 0) => cached(`ico${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
  cyl: (rt = 0.5, rb = 0.5, h = 1, seg = 32, open = false) => cached(`cyl${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  cone: (r = 0.5, h = 1, seg = 32) => cached(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  torus: (R = 0.5, r = 0.15, seg = 64, rseg = 16, arc = Math.PI * 2) => cached(`tor${R},${r},${seg},${rseg},${arc}`, () => new THREE.TorusGeometry(R, r, rseg, seg, arc)),
  knot: (R = 0.5, r = 0.15, p = 2, q = 3) => cached(`knot${R},${r},${p},${q}`, () => new THREE.TorusKnotGeometry(R, r, 160, 20, p, q)),
  capsule: (r = 0.2, len = 0.6) => cached(`cap${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 16)),
  plane: (w = 1, h = 1) => cached(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  ring: (ri = 0.4, ro = 0.5, seg = 64) => cached(`ring${ri},${ro},${seg}`, () => new THREE.RingGeometry(ri, ro, seg)),
  teapot: (s = 0.5) => cached(`tea${s}`, () => new TeapotGeometry(s, 8)),
  // an equilateral pointed (gothic) arch of the given span, as a tube; springs at y 0
  arch: (span = 1, r = 0.08) => cached(`arch${span},${r}`, () => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI / 3; pts.push(new THREE.Vector3(span / 2 + Math.cos(a) * span, Math.sin(a) * span, 0)); }
    for (let i = 11; i >= 0; i--) { const a = Math.PI - i / 12 * Math.PI / 3; pts.push(new THREE.Vector3(-(span / 2 + Math.cos(a) * span), Math.sin(a) * span, 0)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 10, false);
  }),
};

// a tube along points (not cached: dispose with the scene)
export function tube(points, radius = 0.05, segs = 200, closed = false) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), segs, radius, 10, closed);
}

// InstancedMesh with a convenient setter. put(i, x,y,z, rx,ry,rz, s | sx,sy,sz)
const dummy = new THREE.Object3D();
export function inst(geometry, material, count) {
  const m = new THREE.InstancedMesh(geometry, material, count);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.put = (i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
    dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
  };
  m.hide = i => { dummy.scale.setScalar(0); dummy.position.set(0, -999, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };
  m.done = () => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; };
  return m;
}

// ---------- props (all built from looks.mesh so they wear the song's shaders) ----------

// a simple chair, about 1 tall, seat at y 0.5, facing +z
export function chair(looks, id) {
  const g = new THREE.Group();
  const seat = looks.mesh(geo.rbox(0.6, 0.08, 0.6, 0.03), id); seat.position.y = 0.5; g.add(seat);
  const back = looks.mesh(geo.rbox(0.6, 0.6, 0.07, 0.03), id); back.position.set(0, 0.84, -0.27); g.add(back);
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    const leg = looks.mesh(geo.box(0.06, 0.5, 0.06), id); leg.position.set(x, 0.25, z); g.add(leg);
  }
  return g;
}

// a door frame (w x h) with an optional panel; returns {group, panel}
export function door(looks, id, w = 1.2, h = 2.4, t = 0.12, withPanel = true) {
  const g = new THREE.Group();
  const l = looks.mesh(geo.box(t, h, t), id); l.position.set(-w / 2, h / 2, 0); g.add(l);
  const r = looks.mesh(geo.box(t, h, t), id); r.position.set(w / 2, h / 2, 0); g.add(r);
  const top = looks.mesh(geo.box(w + t, t, t), id); top.position.set(0, h, 0); g.add(top);
  let panel = null;
  if (withPanel) {
    panel = new THREE.Group(); panel.position.set(-w / 2 + t / 2, 0, 0); g.add(panel);   // hinge on the left
    const p = looks.mesh(geo.box(w - t, h - t / 2, 0.06), id); p.position.set((w - t) / 2, (h - t / 2) / 2, 0); panel.add(p);
  }
  return { group: g, panel };
}

// a window frame with a cross bar
export function windowFrame(looks, id, w = 1.4, h = 1.6, t = 0.08) {
  const g = new THREE.Group();
  for (const [x, y, sw, sh] of [[-w / 2, 0, t, h], [w / 2, 0, t, h], [0, h / 2, w + t, t], [0, -h / 2, w + t, t], [0, 0, t * 0.6, h], [0, 0, w, t * 0.6]]) {
    const m = looks.mesh(geo.box(sw, sh, t), id); m.position.set(x, y, 0); g.add(m);
  }
  return g;
}

// a staircase of n steps rising along +z then up; each step is a child (steps[i])
export function stairs(looks, id, n = 8, w = 2, rise = 0.3, run = 0.45) {
  const g = new THREE.Group(), steps = [];
  for (let i = 0; i < n; i++) {
    const s = looks.mesh(geo.box(w, rise, run), id);
    s.position.set(0, rise * (i + 0.5), -run * i);
    g.add(s); steps.push(s);
  }
  return { group: g, steps };
}

// n points evenly on a circle in the xz plane
export function ringPoints(n, r, y = 0, phase = 0) {
  return Array.from({ length: n }, (_, i) => { const a = phase + i / n * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
}

// mix two Vector3s into out
export function mix3(out, a, b, k) { return out.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); }

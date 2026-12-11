// 9. Not Everyone Can See Them (feat. Hollis Carrow). The astronomer and the light in the north that no chart has got.
// He is right and the page is on his side: the light is always there for us, warm, against a sky of cold small stars.
// Section map (beats at 140, felt at 70; from gen.py, revision 3):
//   intro 0 · verse 16 (the dome, the light; then the drake, the lamp) · pre 80 (the whole street came)
//   chorus 96 (the glass, black, the hairline crack, "I call it a sky") · tag 160 (Hollis: I see them too)
//   voices 176 (the rumours, looped by tape; the doctor's card, small) · approach 216 (the rigging truss; "Look up")
//   THE TURN 248-344 (the dragons arrive as three basses: shadows, scales, a cry) · sky 344 (the almost-seeing line)
//   sermon 376 ("you are seen") · final 424 (the invitation) · tag 488 · outro 504 (the dome closes; the light moves) · end 528
import * as THREE from 'three';
import { geo, inst } from '../kit.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, hash, rng, pulse } from '../util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const passed = (times, t) => { let lo = 0, hi = times.length; while (lo < hi) { const m = (lo + hi) >> 1; if (times[m] <= t) lo = m + 1; else hi = m; } return lo; };

// ---------------------------------------------------------------- sections (beats)
const SECTIONS = [
  [0, 'intro'], [18, 'verse'], [48, 'verse2'], [80, 'pre'], [96, 'chorus'], [160, 'tag'], [176, 'voices'], [184, 'card'],
  [216, 'approach'], [248, 'turn'], [344, 'sky'], [376, 'sermon'], [424, 'final'], [488, 'tag'], [504, 'outro'],
];
function sectionAt(b) { let s = SECTIONS[0]; for (const x of SECTIONS) if (b >= x[0]) s = x; return s[1]; }

// the light in the north (it moves when he's watching, and when he's not): one place for every scene
const NORTH = V(7, 9, -42);
function northAt(t, out = new THREE.Vector3()) {
  return out.set(NORTH.x + Math.sin(t * 0.11) * 1.6 + Math.sin(t * 0.37) * 0.4, NORTH.y + Math.cos(t * 0.13) * 0.9, NORTH.z);
}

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
let GRAD = null;
function gradTex() {      // a soft vertical band: bright at the bottom, gone at the top
  if (GRAD) return GRAD;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), r = g.createLinearGradient(0, 64, 0, 0);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 4, 64);
  GRAD = new THREE.CanvasTexture(c); GRAD.colorSpace = THREE.SRGBColorSpace;
  return GRAD;
}
function glow(color, size, mats) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  mats.push(m);
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.geometry.userData.keep = true;
  return s;
}
// n stars on a sphere shell, denser overhead
function starField(n, R, seed, size, color, mats, upper = 0.15) {
  const r = rng(seed), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = lerp(-upper, 1, Math.pow(r(), 0.8)), a = r() * Math.PI * 2, rr = Math.sqrt(1 - y * y), d = R * (0.85 + 0.3 * r());
    pos[i * 3] = Math.cos(a) * rr * d; pos[i * 3 + 1] = y * d; pos[i * 3 + 2] = Math.sin(a) * rr * d;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ size, map: glowTex(), color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  mats.push(m);
  return new THREE.Points(g, m);
}
function points(arr, size, color, mats) {
  const pos = new Float32Array(arr.length * 3);
  arr.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ size, map: glowTex(), color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  mats.push(m);
  return new THREE.Points(g, m);
}
const disposeAll = mats => () => mats.forEach(m => m.dispose());
// a hill: the top of a huge dark sphere
function hill(r, x, y, z, color = '#05060b') { const m = new THREE.Mesh(geo.sphere(r, 64), new THREE.MeshBasicMaterial({ color })); m.position.set(x, y - r, z); return m; }
// an observatory: drum, dome, slit (a dark arc), returns parts
function observatory(looks) {
  const g = new THREE.Group();
  const drum = looks.mesh(geo.cyl(1.6, 1.7, 1.5, 40), 'aurora-veil'); drum.position.y = 0.75; g.add(drum);
  const domeG = new THREE.SphereGeometry(1.62, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const dome = looks.mesh(domeG, 'nebula-glass#dome'); dome.position.y = 1.5; g.add(dome);
  const slit = new THREE.Mesh(geo.torus(1.63, 0.2, 48, 8, Math.PI), new THREE.MeshBasicMaterial({ color: '#020206' }));
  slit.position.y = 1.5; slit.rotation.set(0, Math.PI / 2 - 0.5, 0); g.add(slit);
  const scope = new THREE.Group(); scope.position.y = 1.6; g.add(scope);
  const tube = looks.mesh(geo.cyl(0.26, 0.34, 3.0, 28), 'star-sapphire#scope'); tube.position.y = 1.5; scope.add(tube);
  const ring = looks.mesh(geo.torus(0.3, 0.06, 28, 8), 'prism-dispersion'); ring.rotation.x = Math.PI / 2; ring.position.y = 3.0; scope.add(ring);
  return { g, dome, slit, scope, tube, domeG };
}
// a telescope on a tripod (about 1.5 tall), pointing up the +y of `aim`
function telescope(looks, id = 'star-sapphire#scope', s = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leg = looks.mesh(geo.cyl(0.03, 0.04, 1.0, 8), 'frozen-depths'); const a = i / 3 * Math.PI * 2;
    leg.position.set(Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22); leg.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); g.add(leg);
  }
  const aim = new THREE.Group(); aim.position.y = 0.95; g.add(aim);
  const tube = looks.mesh(geo.cyl(0.1, 0.13, 1.1, 20), id); tube.position.y = 0.3; aim.add(tube);
  const lens = looks.mesh(geo.torus(0.11, 0.025, 20, 6), 'prism-dispersion'); lens.rotation.x = Math.PI / 2; lens.position.y = 0.86; aim.add(lens);
  g.scale.setScalar(s);
  return { g, aim };
}
// point a group's +y at a world target (yaw/pitch only)
const _q = new THREE.Quaternion(), _up = V(0, 1, 0), _d = V(0, 0, 0), _w = V(0, 0, 0);
function aimAt(obj, target) {
  obj.updateWorldMatrix(true, false); obj.getWorldPosition(_w);
  _d.copy(target).sub(_w).normalize();
  _q.setFromUnitVectors(_up, _d);
  const pq = new THREE.Quaternion(); obj.parent.getWorldQuaternion(pq);
  obj.quaternion.copy(pq.invert().multiply(_q));
}
// a scale plate turned so its face (local +y, the stone's lamella direction) looks back at the camera: with the light near the
// camera the labradorite flash window is always met, so the plates catch colour whenever the basses play, whatever the angle
const _fq = new THREE.Quaternion(), _fs = new THREE.Quaternion(), _fe = new THREE.Euler(), _fd = new THREE.Vector3();
function faceCam(x, y, z, cam, spin) {
  _fd.set(cam.x - x, cam.y - y, cam.z - z).normalize();
  _fq.setFromUnitVectors(_up, _fd).multiply(_fs.setFromAxisAngle(_up, spin));
  return _fe.setFromQuaternion(_fq);
}
// a wing's shadow: a flat dark shape with a scalloped trailing edge (the reference's), in the xy plane
function wingShape(span = 14) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(span * 0.15, span * 0.32, span * 0.55, span * 0.42, span, span * 0.3);
  const sc = 5;
  for (let i = 0; i < sc; i++) {
    const x0 = span * (1 - i / sc), x1 = span * (1 - (i + 1) / sc), y0 = span * 0.3 * (1 - i / sc), y1 = span * 0.3 * (1 - (i + 1) / sc);
    s.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - span * 0.08, x1, y1);
  }
  const g = new THREE.ShapeGeometry(s, 24); g.translate(-span / 2, -span * 0.15, 0);
  return g;
}

// ================================================================ BED: the sky (the whole song)
function sky(ctx) {
  const { beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const far = starField(1500, 120, 9, 0.9, '#9fb8ff', mats); g.add(far);
  const near = starField(260, 95, 19, 1.7, '#dfe8ff', mats); g.add(near);
  const light = glow('#ffd38a', 7, mats); g.add(light);
  const core = glow('#fff6e0', 2.2, mats); g.add(core);
  const subNotes = music.notes('morphbass');
  const p = V(0, 0, 0);
  return {
    group: g,
    update(t) {
      const b = beat.beat(t), sec = sectionAt(b), q = ctx.quiet;
      // how full the sky is, by section (contrast: the rumours and the card nearly empty it; the final fills it)
      const full = { intro: 0.55, verse: 0.7, verse2: 0.6, pre: 0.55, chorus: 0.9, tag: 0.8, voices: 0.3, card: 0.15, approach: 0.45, turn: 0.75, sky: 0.25, sermon: 0.5, final: 1, outro: 0.6 }[sec] ?? 0.6;
      let breath = 0;
      if (sec === 'turn') {           // the whole sky breathes with the sub under the dragons
        const e = music.env('morphbass', t, 0.6), h = music.height('morphbass', t);
        breath = e * (0.5 + 0.5 * h);
      }
      const k = full * (1 - 0.8 * q) * (0.75 + 0.25 * Math.sin(t * 0.7));
      far.material.opacity = clamp(k * (0.9 + breath * 0.6)); near.material.opacity = clamp(k * (0.8 + breath));
      near.material.size = 1.7 * (1 + breath * 0.8);
      g.rotation.y = t * 0.004; g.rotation.z = Math.sin(t * 0.02) * 0.02;
      g.scale.setScalar(1 + breath * 0.04);
      // the north light: there in every section but the quiet ones, gently alive
      northAt(t, p); light.position.copy(p); core.position.copy(p);
      // (the verses and the chorus carry the light in their own pictures)
      const lk = (sec === 'verse' || sec === 'verse2' || sec === 'chorus' ? 0 : sec === 'card' ? 0.2 : sec === 'voices' ? 0.6 : 1) * (1 - 0.7 * q);
      light.visible = core.visible = lk > 0.01;
      const tw = 1 + 0.12 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.1);
      light.scale.setScalar(7 * tw * (sec === 'final' ? 1.6 : 1)); light.material.opacity = lk;
      core.scale.setScalar(2.2 * tw); core.material.opacity = lk;
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ intro / outro: the dome on the hill
// span 0..7.5 (intro): the slit opens on the music box, the telescope rises toward the light.
// outro (score 504-528 behind the words, then the last stretch): the scope comes down, the slit closes; the light keeps moving.
function dome(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const closing = span.t0 > 100, front = span.kind !== 'score';
  const g = new THREE.Group();
  const o = observatory(looks);
  g.add(hill(40, 0, -1.6, -8)); g.add(o.g);
  o.g.position.set(1.2, -1.6, -8);
  // the music box pricks a star for every note (intro) / puts them out (outro)
  const cel = music.notes('celesta').map(n => n[0]).filter(x => x >= span.t0 - 0.5 && x < span.t1 + 8);
  const R = rng(91), spots = cel.map(() => V(lerp(-14, 14, R()), lerp(3, 11, R()), lerp(-30, -22, R())));
  const pricks = spots.map(() => { const s = glow('#cfe0ff', 1.2, mats); g.add(s); return s; });
  const win = glow('#ffcf7a', 1.4, mats); g.add(win);
  const n = V(0, 0, 0);
  if (!front) g.position.set(5.5, -0.6, -6);   // behind the words: off to the right, small
  return {
    group: g,
    update(t, info) {
      northAt(t, n);
      const u = closing ? 1 - smooth(span.t0 + (front ? 0 : 6), span.t1 + (front ? 0 : 4), t) : smooth(span.t0 + 1.2, span.t1 - 0.4, t);
      o.slit.scale.set(1, 1, Math.max(0.05, easeInOut(u) * 1.6));
      o.slit.visible = u > 0.02;
      o.scope.visible = u > 0.05;
      o.scope.position.y = 1.6 - (1 - easeOut(u)) * 2.6;
      if (u > 0.05) aimAt(o.scope, n);
      // a warm window at the door (someone is up at a quarter to three)
      win.position.set(1.2 + 0.9, -1.6 + 0.55, -8 + 1.4); win.material.opacity = 0.7 + 0.2 * Math.sin(t * 3);
      const np = passed(cel, t);
      pricks.forEach((s, i) => {
        const on = closing ? i >= np : i < np;
        const a = closing ? 1 : easeOut(clamp((t - cel[i]) / 0.25));
        s.visible = on; s.position.copy(spots[i]);
        s.scale.setScalar(1.3 * (on ? a : 0) * (1 + 0.6 * Math.exp(-Math.max(0, t - cel[i]) * 4)));
      });
      if (front) {
        const k = info.u;
        if (closing) ctx.cam.want(V(lerp(-1.5, -3.5, k), lerp(0.4, 1.2, k), lerp(4, 9, k)), V(1.2, lerp(0.8, 2.5, k), -9), 44, 1.2);
        else ctx.cam.want(V(lerp(-3.2, -1.2, k), lerp(-0.6, 0.1, k), lerp(7.5, 4.2, k)), V(lerp(1.2, 3, k), lerp(0.8, 2.6, k), -9), 46, 1.5);
        if (info.k < 0.05) ctx.cam.cut();
        ctx.light.set(-3, 4, 0);
        ctx.bg = new THREE.Color('#070a16').multiplyScalar(closing ? 1 - 0.7 * info.u : 1);
        if (closing) ctx.post.dim = smooth(span.t1 - 2, span.t1 + 0.5, t);
      }
      g.scale.setScalar(front ? 1 : Math.max(0.001, 0.75 * easeOut(info.in) * (1 - info.out)));
    },
    dispose: () => { disposeAll(mats)(); o.domeG.dispose(); },
  };
}

// ================================================================ verse 1: the light that no chart has got
// A chart of the sky in fine rings and meridians; every charted star has its little cross. The north light has none:
// the chart's search circle lands on it and it slides out from under, every time (order against the one that won't be charted).
function chart(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, 1.5, -16);
  const lineMat = new THREE.LineBasicMaterial({ color: '#4a64a8', transparent: true, opacity: 0.5 }); mats.push(lineMat);
  const rings = new THREE.Group(); g.add(rings);
  for (let i = 1; i <= 5; i++) {
    const pts = []; for (let k = 0; k <= 96; k++) { const a = k / 96 * Math.PI * 2; pts.push(V(Math.cos(a) * i * 2.4, Math.sin(a) * i * 2.4, 0)); }
    rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI; rings.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(Math.cos(a) * 12, Math.sin(a) * 12, 0), V(-Math.cos(a) * 12, -Math.sin(a) * 12, 0)]), lineMat)); }
  // the charted stars, each with its cross
  const R = rng(5), charted = [];
  for (let i = 0; i < 42; i++) { const a = R() * Math.PI * 2, r = 1.5 + R() * 10.5; charted.push(V(Math.cos(a) * r, Math.sin(a) * r * 0.75, 0)); }
  const crossMat = new THREE.LineBasicMaterial({ color: '#8fa8e8', transparent: true, opacity: 0.8 }); mats.push(crossMat);
  const cp = []; for (const c of charted) { cp.push(V(c.x - 0.25, c.y, 0), V(c.x + 0.25, c.y, 0), V(c.x, c.y - 0.25, 0), V(c.x, c.y + 0.25, 0)); }
  const crosses = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cp), crossMat); g.add(crosses);
  const stars = points(charted, 0.7, '#cfdcff', mats); g.add(stars);
  // the search circle (rigid, ruled) and the light it can't hold (soft, warm)
  const seek = looks.mesh(geo.torus(0.9, 0.05, 48, 8), 'prism-dispersion'); g.add(seek);
  const lamp = glow('#ffd38a', 3.2, mats); g.add(lamp);
  const lampCore = glow('#fff8e8', 1, mats); g.add(lampCore);
  const piano = music.notes('piano').map(n => n[0]).filter(x => x >= span.t0 && x < span.t1);
  const kicks = (beat.ev.kick || []).filter(x => x >= span.t0 && x < span.t1);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out) * (1 - 0.8 * ctx.quiet);
      // the chart turns a notch on every piano note (the old order, ticking)
      const np = passed(piano, t);
      rings.rotation.z = np * 0.006 + Math.sin(t * 0.1) * 0.02;
      crosses.rotation.z = stars.rotation.z = rings.rotation.z;
      lineMat.opacity = 0.45 * show; crossMat.opacity = 0.8 * show; stars.material.opacity = show;
      // each kick the circle tries again: it lands where the light was; the light has moved on
      const nk = passed(kicks, t), last = nk ? kicks[nk - 1] : span.t0, a = nk * 2.39;
      const lx = 6.5 + Math.sin(t * 0.5) * 1.8 + Math.sin(nk * 1.7) * 1.2, ly = 4.2 + Math.cos(t * 0.37) * 1.2;
      const land = easeOut(clamp((t - last) / 0.35));
      const prevX = 6.5 + Math.sin(last * 0.5) * 1.8 + Math.sin((nk - 1) * 1.7) * 1.2, prevY = 4.2 + Math.cos(last * 0.37) * 1.2;
      seek.position.set(prevX, prevY, 0.2);
      seek.scale.setScalar(Math.max(0.001, show * (1.6 - 0.6 * land)));
      seek.rotation.z = a;
      lamp.position.set(lx, ly, 0.4); lampCore.position.set(lx, ly, 0.5);
      lamp.material.opacity = show; lampCore.material.opacity = show;
      lamp.scale.setScalar(3.2 * (1 + 0.1 * Math.sin(t * 3)));
      ctx.bg = new THREE.Color('#060a18');
      ctx.light.set(lx, ly + 1.5, -12);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ verse 2: it isn't a star, it's a drake turning slow
// The light comes nearer and turns out to sit in something: plates of scale catch it along a slow curve nobody can see whole,
// only where the lamp lights them. Below, the roofs it shines for: a long rigid row of small dark houses with lit windows.
function drake(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const N = 240;
  const scales = inst(geo.sphere(0.5, 16), looks.mat('dichroic-glass#scale'), N); g.add(scales);
  const lamp = glow('#ffc870', 5, mats); g.add(lamp);
  const lampCore = glow('#fffaf0', 1.4, mats); g.add(lampCore);
  // the roofs below: a row of little houses (rigid, many, still), black against a low warm glow
  const H = 30, BASE = -9.6, HZ = -13;
  const hz = new THREE.Mesh(geo.plane(60, 3), new THREE.MeshBasicMaterial({ map: gradTex(), color: '#6a4a3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  hz.position.set(0, BASE + 1.2, HZ - 2); g.add(hz); mats.push(hz.material);
  const houses = inst(geo.box(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#04040a' }), H * 2); g.add(houses); mats.push(houses.material);
  const wins = [];
  const R = rng(33);
  const hs = Array.from({ length: H }, (_, i) => ({ x: -26 + i * 1.75 + (R() - 0.5) * 0.4, w: 1.1 + R() * 0.4, h: 0.6 + R() * 0.6, lit: R() < 0.55 }));
  hs.forEach((h, i) => {
    houses.put(i, h.x, BASE + h.h / 2, HZ, 0, 0, 0, h.w, h.h, 1);
    houses.put(H + i, h.x, BASE + h.h, HZ, 0, 0, Math.PI / 4, h.w * 0.71, h.w * 0.71, 1);
    if (h.lit) { const s = glow('#ffcf7a', 0.6, mats); s.position.set(h.x + (R() - 0.5) * 0.4, BASE + h.h * 0.45, HZ + 0.6); g.add(s); wins.push(s); }
  });
  houses.done();
  const vox = music.notes('morphbass2').map(n => n[0]).filter(x => x >= span.t0 && x < span.t1);
  const lampLine = ctx.resolve({ line: 'a lamp in its throat' }) ?? span.t0 + 14;
  const curve = (s, t, out) => {   // an S-turning body, slowly rolling
    const a = s * Math.PI * 2.2 + t * 0.12;
    return out.set(Math.sin(a) * 9 + (s - 0.5) * 6, 5.2 + Math.cos(a * 0.7) * 2.4 + Math.sin(s * 9) * 0.4, -22 + Math.cos(a) * 6);
  };
  const p = V(0, 0, 0), p2 = V(0, 0, 0), lp = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out) * (1 - 0.8 * ctx.quiet);
      // the body turns a little further on each vox note (the bass singing it round)
      const nv = passed(vox, t), last = nv ? vox[nv - 1] : span.t0;
      const turn = t + nv * 0.6 + easeOut(clamp((t - last) / 0.6)) * 0.6;
      // the lamp sits at the head end, coming closer as the verse goes
      const near = smooth(span.t0, lampLine + 2, t);
      curve(0.06, turn, lp);
      lp.lerp(northAt(t, p2), 1 - near);
      lamp.position.copy(lp); lampCore.position.copy(lp);
      lamp.scale.setScalar(lerp(5, 7, near) * (1 + 0.08 * Math.sin(t * 2.6)));
      lamp.material.opacity = lampCore.material.opacity = show;
      // scales: visible only where the lamp can light them (a scale along an unseen curve, never the creature)
      for (let i = 0; i < N; i++) {
        const s = i / N;
        curve(s, turn, p);
        const d = p.distanceTo(lp), lit = clamp(1 - (d - 1.5) / (3 + 7 * near)) * (0.25 + 0.75 * near) * (hash(i * 7.3) < 0.35 ? 0 : 1);
        if (lit < 0.02 || show < 0.01) { scales.hide(i); continue; }
        curve(s + 0.004, turn, p2);
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        const sz = Math.sqrt(lit) * (0.8 + 0.3 * Math.sin(i * 1.3)) * show * 2.2;
        const e = faceCam(p.x, p.y, p.z, ctx.camera.position, ang + (i % 2) * 0.5);
        scales.put(i, p.x, p.y + (i % 2) * 0.35, p.z, e.x, e.y, e.z, sz * 1.25, sz * 0.25, sz * 0.8);
      }
      scales.done();
      // the roofs: lit by the lamp as it comes down
      wins.forEach((w, i) => { w.material.opacity = show * (0.4 + 0.6 * near) * (0.8 + 0.2 * Math.sin(t * 2 + i)); });
      houses.visible = show > 0.01;
      ctx.light.set(lp.x * 0.5, lp.y * 0.5 + 1, 9);     // the lamp's light, carried toward us so the plates flash back
      ctx.bg = new THREE.Color('#070818').lerp(new THREE.Color('#140d10'), near * 0.6);
      // the scales: two-hue coated glass (colour that never depends on a narrow light angle), glowing up on the vox bass
      const vb = music.env('morphbass2', t, 0.8);
      looks.P('dichroic-glass#scale').color('uColA', '#1f6bff', 0.9).color('uColB', '#22e0b0', 0.4 + 0.6 * vb).set('uGlow', 1 + 1.4 * vb).set('uBands', 3 + 4 * music.height('morphbass2', t)).set('uCalm', 0.7 + 0.3 * vb);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ pre: the whole street came up the hill
// One big cold dome at the top; a winding path of small warm lanterns climbing to it, one more on every kick.
function street(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, 0, -12);
  g.add(hill(28, 4, -0.5, -6, '#06070d'));
  const o = observatory(looks); o.g.position.set(5.5, -0.5, -6); o.g.scale.setScalar(1.25); g.add(o.g);
  o.slit.scale.z = 1.6;
  const path = new THREE.CatmullRomCurve3([V(-16, -7, 4), V(-9, -5.5, 2), V(-6, -3.8, -1), V(-1, -3, -2), V(1, -1.8, -4), V(4, -0.8, -5)]);
  const times = [...(beat.ev.kick || []), ...(beat.ev.snare || []), ...music.notes('celesta').map(n => n[0])].filter(x => x >= span.t0 - 3 && x < span.t1).sort((a, b) => a - b);
  const L = times.length;
  const lanterns = inst(geo.sphere(0.12, 10), new THREE.MeshBasicMaterial({ color: '#ffc46a' }), L); g.add(lanterns); mats.push(lanterns.material);
  const halos = times.map(() => { const s = glow('#ff9e3d', 0.9, mats); g.add(s); return s; });
  const R = rng(4), off = times.map(() => [(R() - 0.5) * 1.6, R() * 0.4, R()]);
  const p = V(0, 0, 0), n = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const np = passed(times, t);
      for (let i = 0; i < L; i++) {
        if (i >= np) { lanterns.hide(i); halos[i].visible = false; continue; }
        // each lantern climbs from the bottom of the path toward the dome, slowly, bobbing (people walking)
        const age = t - times[i], s = clamp(0.02 + age / 18 + off[i][2] * 0.05, 0, 0.98);
        path.getPointAt(s, p);
        p.x += off[i][0]; p.y += off[i][1] + Math.abs(Math.sin(age * 3.5 + i)) * 0.08; p.z += off[i][0] * 0.4;
        const pop = backOut(clamp(age / 0.3), 2.5) * show;
        lanterns.put(i, p.x, p.y, p.z, 0, 0, 0, pop);
        halos[i].visible = true; halos[i].position.copy(p); halos[i].scale.setScalar(0.9 * pop * (1 + 0.15 * Math.sin(age * 9 + i)));
      }
      lanterns.done();
      o.g.updateWorldMatrix(true, true);
      aimAt(o.scope, northAt(t, n));
      ctx.bg = new THREE.Color('#080a16');
      ctx.light.set(4, 6, -10);
      g.scale.setScalar(Math.max(0.001, show));
    },
    dispose: () => { disposeAll(mats)(); o.domeG.dispose(); },
  };
}

// ================================================================ chorus: the glass
// The great lens, black to them: heads pressed to it along the bottom (dark, many, small). A hairline crack draws itself across.
// "I call it a sky": the black is full of stars, and the crack is a seam of light. They still see black.
function glass(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, 0.6, -15);
  const RAD = 6.2;
  const black = new THREE.Mesh(geo.cyl(RAD, RAD, 0.2, 96), new THREE.MeshBasicMaterial({ color: '#010103' })); black.rotation.x = Math.PI / 2; g.add(black); mats.push(black.material);
  const rim = looks.mesh(geo.torus(RAD, 0.35, 128, 14), 'star-sapphire#rim'); g.add(rim);
  const rim2 = looks.mesh(geo.torus(RAD + 0.75, 0.12, 128, 8), 'prism-dispersion'); g.add(rim2);
  // the sky inside it
  const R = rng(77), inside = [];
  for (let i = 0; i < 520; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()) * (RAD - 0.4); inside.push(V(Math.cos(a) * r, Math.sin(a) * r, 0.2 + R() * 0.3)); }
  const sky = points(inside, 0.45, '#cfe0ff', mats); g.add(sky);
  const gal = looks.mesh(geo.sphere(1.6, 40), 'pocket-galaxy'); gal.scale.set(1, 1, 0.3); gal.position.set(2.4, 1.8, 0.4); g.add(gal);
  const lamp = glow('#ffd38a', 3.5, mats); lamp.position.set(-2.6, 2.6, 0.6); g.add(lamp);
  // the crack: a jagged hairline across the glass
  const cr = rng(12), cpts = [];
  for (let i = 0; i <= 14; i++) { const s = i / 14; cpts.push(V(lerp(-RAD * 0.9, RAD * 0.8, s), lerp(-RAD * 0.5, RAD * 0.55, s) + (cr() - 0.5) * 0.9, 0.3)); }
  const crackG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cpts, false, 'catmullrom', 0.1), 220, 0.035, 5, false);
  const crack = new THREE.Mesh(crackG, new THREE.MeshBasicMaterial({ color: '#cfe4ff' })); g.add(crack); mats.push(crack.material);
  const total = crackG.index.count;
  // heads pressed to the glass (the street), dark, along the bottom
  const HN = 17;
  const heads = inst(geo.sphere(0.5, 20), new THREE.MeshBasicMaterial({ color: '#020206' }), HN * 2); mats.push(heads.material);
  const hg = new THREE.Group(); hg.position.set(0, -4.6, 8.5); hg.add(heads); g.add(hg);
  const hs = Array.from({ length: HN }, (_, i) => ({ x: (i - (HN - 1) / 2) * 1.05 + (hash(i) - 0.5) * 0.3, s: 0.8 + hash(i * 3) * 0.35 }));
  const tCrack = ctx.resolve({ line: 'they said that the lens' }), tSky = ctx.resolve({ line: 'You call it a symptom' });
  const kicks = (beat.ev.kick || []);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const kick = beat.env('kick', t, 0.16), snare = beat.env('snare', t, 0.12);
      const crackK = smooth(tCrack + 1.2, tCrack + 4.5, t);
      crack.geometry.setDrawRange(0, Math.floor(total * crackK / 3) * 3);
      crack.visible = crackK > 0.001;
      const skyK = smooth(tSky + 0.3, tSky + 3.5, t);
      // before: black. after: a sky. The crack becomes a seam of warm light.
      crack.material.color.set('#cfe4ff').lerp(new THREE.Color('#ffd38a'), skyK);
      crack.scale.setScalar(1 + skyK * 0.02);
      sky.material.opacity = skyK * (0.8 + 0.2 * Math.sin(t * 1.3));
      gal.visible = skyK > 0.01; gal.scale.set(skyK, skyK, 0.3 * skyK);
      lamp.material.opacity = skyK; lamp.scale.setScalar(3.5 * (1 + 0.15 * kick));
      // the glass pumps on the kick; the rims ring on the snare
      const pump = 1 + 0.025 * kick;
      black.scale.set(pump, 1, pump); rim.scale.setScalar(pump); rim2.scale.setScalar(1 + 0.04 * snare);
      rim.rotation.z = t * 0.05; rim2.rotation.z = -t * 0.08;
      // heads lean in on each kick (they press closer, and still see black)
      for (let i = 0; i < HN; i++) {
        const h = hs[i], lean = kick * 0.15 * (i % 2 ? 1 : 0.6);
        heads.put(i, h.x, 0.55 * h.s + Math.sin(t * 0.8 + i) * 0.03, -lean, 0, 0, 0, h.s * 0.85, h.s, h.s * 0.85);
        heads.put(HN + i, h.x, -0.6 * h.s, -lean * 0.5, 0, 0, 0, h.s * 1.5, h.s * 1.1, h.s);
      }
      heads.done();
      g.scale.setScalar(Math.max(0.001, show));
      ctx.bg = new THREE.Color('#05060d');
      ctx.light.set(Math.sin(t * 0.4) * 5, 4, 2);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ tags: two telescopes, the same light
// Hers smaller and warm on the right, his on the left; each lays a thread of light up to the north light: hers first ("I see them
// too"), then his ("I know you do"). The second time, the whole hill of lanterns stands behind them.
function twoScopes(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const late = span.t0 > 150;
  const g = new THREE.Group();
  g.add(hill(30, 0, -3.2, -9, '#05060c'));
  const his = telescope(looks, 'star-sapphire#scope', 3); his.g.position.set(-5.6, -3.4, -7); g.add(his.g);
  const hers = telescope(looks, 'egg-tempera', 2.4); hers.g.position.set(5.4, -3.4, -6.5); g.add(hers.g);
  const lantern = glow('#ffb24a', 1.3, mats); lantern.position.set(4.3, -2.7, -6.2); g.add(lantern);
  const beamMat = c => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); mats.push(m); return m; };
  const beamH = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 1, true), beamMat('#ffbf66')); g.add(beamH);
  const beamJ = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 1, true), beamMat('#9fc4ff')); g.add(beamJ);
  let crowd = null, crowdN = 0;
  if (late) {
    const R = rng(8); crowdN = 90;
    crowd = inst(geo.sphere(0.09, 8), new THREE.MeshBasicMaterial({ color: '#ffc46a' }), crowdN); mats.push(crowd.material); g.add(crowd);
    for (let i = 0; i < crowdN; i++) { const x = lerp(-18, 18, R()), z = lerp(-16, -10, R()); crowd.put(i, x, -3.4 + (1 - Math.abs(x) / 30) * 1.4 + R() * 0.4 + (z + 16) * -0.1, z, 0, 0, 0, 1); }
    crowd.done();
  }
  const hT = ctx.music.voices.hollis?.words.find(w => w.t >= span.t0 - 0.1)?.t ?? span.t0;
  const jT = ctx.song.lines.find(l => l.t >= span.t0 + 1)?.t ?? span.t0 + 3;
  const n = V(0, 0, 0), a = V(0, 0, 0), mid = V(0, 0, 0);
  const lay = (beam, from, k) => {
    from.updateWorldMatrix(true, false); from.getWorldPosition(a); a.y += 1.1 * from.scale.y;
    mid.copy(n).sub(a); const len = mid.length() * k;
    beam.position.copy(a).addScaledVector(mid.normalize(), len / 2);
    beam.quaternion.setFromUnitVectors(_up, mid);
    beam.scale.set(1, Math.max(0.001, len), 1);
  };
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      northAt(t, n);
      aimAt(his.aim, n); aimAt(hers.aim, n);
      const kh = easeInOut(clamp((t - hT) / 2.2)), kj = easeInOut(clamp((t - jT) / 1.6));
      lay(beamH, hers.g, kh); lay(beamJ, his.g, kj);
      beamH.material.opacity = 0.6 * kh * show * (1 + 0.3 * ctx.voices.hollis);
      beamJ.material.opacity = 0.6 * kj * show;
      beamH.scale.x = beamH.scale.z = 1 + 2 * ctx.voices.hollis; beamJ.scale.x = beamJ.scale.z = 1 + 2 * ctx.voices.lead;
      lantern.material.opacity = 0.8 + 0.2 * Math.sin(t * 7);
      if (crowd) crowd.visible = show > 0.01;
      g.scale.setScalar(Math.max(0.001, show));
      ctx.bg = new THREE.Color('#070916');
      ctx.light.set(0, 3, 2);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ voices: the clippings, and the doctor's card
// The kind, worried voices are clippings pasted over the sky (their own paper: charcoal and dither). The tape loops them:
// every repeat of the loop pastes the same clipping again, a little off, faster and faster. Under the card lines everything
// thins away to one small worn card.
function clippings(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  // paste events: every rumour word, then every tape-loop repeat (computed from the tape, pure)
  const ev = [];
  for (const who of ['rumourF', 'rumourM']) {
    for (const w of music.voices[who]?.words || []) if (w.t >= span.t0 - 1 && w.t < span.t1) ev.push({ t: w.t, who, seed: w.t });
    for (const it of ctx.song.tape || []) {
      if (it.who !== who || !it.loop) continue;
      let x = it.t0, k = 0;
      while (x < it.t1 && k < 400) {
        const u = (x - it.t0) / (it.t1 - it.t0), sp = Array.isArray(it.speed) ? lerp(it.speed[0], it.speed[1], u) : (it.speed ?? 1);
        ev.push({ t: x, who, seed: it.loop[0] * 7 + (k % 3), loop: true });
        x += it.loop[1] / Math.max(0.2, sp); k++;
      }
    }
  }
  ev.sort((a, b) => a.t - b.t);
  const times = ev.map(e => e.t);
  const NF = ev.length;
  const make = (who, n) => { const m = inst(geo.box(1, 1, 0.02), looks.mat(who === 'rumourF' ? 'charcoal-smudge#clip' : 'ordered-dither#clip'), n); g.add(m); return m; };
  const paperF = make('rumourF', NF), paperM = make('rumourM', NF);
  const place = ev.map((e, i) => {
    const r = rng(Math.floor(e.seed * 100) + (e.loop ? 0 : 999)), j = rng(i + 3);
    const side = e.who === 'rumourF' ? -1 : 1;
    return { x: side * lerp(2, 11, r()) + (j() - 0.5) * (e.loop ? 1.2 : 0), y: lerp(-4, 5, r()) + (j() - 0.5) * (e.loop ? 0.8 : 0), z: -7 - r() * 5 - i * 0.004,
      w: lerp(1.4, 3.2, r()), h: lerp(0.8, 1.8, r()), rz: (r() - 0.5) * 0.5 + (j() - 0.5) * 0.15 };
  });
  // newsprint: three dark lines of type on every clipping
  const ink = inst(geo.box(1, 1, 0.01), new THREE.MeshBasicMaterial({ color: '#2a2622' }), NF * 3); mats.push(ink.material); g.add(ink);
  // the card in the coat pocket: a dark cloth edge, and the card, soft-cornered, cream (the same paper as the small words)
  const coat = new THREE.Mesh(geo.rbox(4.4, 2.2, 0.3, 0.25), new THREE.MeshBasicMaterial({ color: '#10121c' })); mats.push(coat.material); g.add(coat);
  const seam = new THREE.Mesh(geo.box(4.2, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: '#2a2e44' })); mats.push(seam.material); g.add(seam);
  const card = looks.mesh(geo.rbox(1.7, 1.0, 0.03, 0.16), 'gouache-flat'); g.add(card);
  const cardT = ctx.resolve({ line: "There's a doctor's card" });
  const _e = new THREE.Vector3();
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const q = ctx.quiet, gone = 1 - 0.95 * q;
      const np = passed(times, t);
      let iF = 0, iM = 0;
      for (let i = 0; i < NF; i++) {
        const e = ev[i], P = place[i], m = e.who === 'rumourF' ? paperF : paperM, idx = e.who === 'rumourF' ? iF++ : iM++;
        let fade = 0, slap = 1;
        if (i < np) { const age = t - e.t; slap = 1 + 0.25 * Math.exp(-age * 18); fade = clamp(1 - (age - 6) / 3) * show * gone; }
        if (fade < 0.01) { m.hide(idx); for (let k = 0; k < 3; k++) ink.hide(i * 3 + k); continue; }
        const w = P.w * slap * fade, h = P.h * slap * fade, c = Math.cos(P.rz), s = Math.sin(P.rz);
        m.put(idx, P.x, P.y, P.z, 0, 0, P.rz, w, h, 1);
        for (let k = 0; k < 3; k++) {
          const oy = h * (0.25 - k * 0.22), len = w * (k === 2 ? 0.55 : 0.8), ox = -(w * 0.8 - len) / 2;
          ink.put(i * 3 + k, P.x + c * ox - s * oy, P.y + s * ox + c * oy, P.z + 0.02, 0, 0, P.rz, len, h * (k === 0 ? 0.13 : 0.07), 1);
        }
      }
      for (let k = iF; k < NF; k++) paperF.hide(k);
      for (let k = iM; k < NF; k++) paperM.hide(k);
      paperF.done(); paperM.done(); ink.done();
      // the card: comes up out of the pocket with the small line, soft, turning a little in a thumb's hold
      const up = smooth(cardT - 1.5, cardT + 1.5, t) * show;
      card.visible = coat.visible = seam.visible = up > 0.01;
      coat.position.set(3.3, 0.2 - (1 - up) * 3, -5.2); coat.rotation.z = -0.1;
      seam.position.set(3.3, 1.25 - (1 - up) * 3, -5.0); seam.rotation.z = -0.1;
      card.position.set(3.1 + Math.sin(t * 0.4) * 0.05, 1.55 - (1 - up) * 2.5 + Math.sin(t * 0.6) * 0.04, -4.9);
      card.rotation.set(-0.15 + Math.sin(t * 0.5) * 0.06, -0.3, 0.12 + Math.sin(t * 0.33) * 0.05);
      card.scale.set(1.3 * up, 1.3 * up * (1 - 0.04 * Math.sin(t * 1.1)), up);
      ctx.bg = new THREE.Color('#0b0a10').multiplyScalar(1 - 0.5 * q);
      ctx.light.set(2, 2, 3);
      const P = looks.P('gouache-flat'); P.color('uColor', '#efe2c4', 0.95).color('uLight', '#fff7e8', 0.8).color('uShadow', '#3a3f55', 0.5);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ approach: the dragon in the rigging truss; "Look up."
// A stage truss across the top: rigid triangles, six lamps. Something curls round the lamps: they go dark one by one along a
// coil nobody draws, and a few scales flash where each lamp was. Then "Look up": the camera tips up the truss into the sky.
function truss(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, 3.6, -5);
  const LEN = 18, SEG = 24;
  const bars = inst(geo.cyl(0.035, 0.035, 1, 6), looks.mat('prism-dispersion'), SEG * 7 + 8); g.add(bars);
  let bi = 0;
  const bar = (a, b) => { const d = b.clone().sub(a), l = d.length(); const m = new THREE.Object3D(); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(_up, d.normalize()); bars.put(bi++, m.position.x, m.position.y, m.position.z, ...new THREE.Euler().setFromQuaternion(m.quaternion).toArray().slice(0, 3), 1, l, 1); };
  const corner = (i, c) => V(-LEN / 2 + i * LEN / SEG, c[0], c[1]);
  const C = [[0.3, 0.3], [0.3, -0.3], [-0.3, 0]];
  for (let i = 0; i < SEG; i++) {
    for (const c of C) bar(corner(i, c), corner(i + 1, c));
    for (let k = 0; k < 3; k++) bar(corner(i, C[k]), corner(i + 1, C[(k + 1) % 3]));
  }
  for (let k = bi; k < bars.count; k++) bars.hide(k);
  bars.done();
  const lamps = [], halos = [], beams = [];
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe3b0', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }); mats.push(beamMat);
  for (let i = 0; i < 6; i++) {
    const x = -7.5 + i * 3;
    const can = looks.mesh(geo.cyl(0.28, 0.36, 0.7, 20), 'frozen-depths'); can.position.set(x, -0.75, 0); g.add(can);
    const h = glow('#ffe0a8', 2, mats); h.position.set(x, -1.15, 0.2); g.add(h);
    const b = new THREE.Mesh(geo.cone(1.8, 9, 24), beamMat); b.rotation.x = 0; b.position.set(x, -5.6, 0); g.add(b);
    lamps.push(can); halos.push(h); beams.push(b);
  }
  // the coil: dark in a curling order (a curl crosses the truss), and the scales that glint as it passes
  const order = [2, 3, 4, 1, 5, 0];
  const NS = 60, sc = inst(geo.sphere(0.5, 12), looks.mat('labradorite'), NS); g.add(sc);
  const hollis = music.voices.hollis?.words.filter(w => w.t >= span.t0 && w.t < span.t1) || [];
  const curlT = hollis.length ? hollis[0].t : span.t0;
  const lookT = ctx.resolve({ line: 'Look up' }) ?? span.t1 - 3;
  const riser = (beat.ev.riser || []).find(x => x > span.t0 && x < span.t1) ?? lookT - 5;
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const coil = (t - curlT) / 6;            // 0..1 over the first of Hollis's lines; then it holds them
      order.forEach((li, k) => {
        const dk = clamp((coil * 6 - k) / 0.8);
        const dark = smooth(0, 1, dk) * (1 - 0.6 * smooth(lookT - 0.5, lookT + 0.5, t));
        halos[li].material.opacity = 1 - 0.95 * dark;
        beams[li].visible = dark < 0.9;
      });
      beamMat.opacity = 0.1 + 0.05 * beat.env('kick', t, 0.2);
      for (let i = 0; i < NS; i++) {
        const s = i / NS, a = s * Math.PI * 6 + t * 0.3;
        const x = -9 + s * 18, y = Math.sin(a) * 0.9 - 0.2, z = Math.cos(a) * 0.9;
        const near = Math.min(...[0, 1, 2, 3, 4, 5].map(k => Math.abs(x - (-7.5 + k * 3))));
        const k = order.indexOf(Math.round((x + 7.5) / 3)), lit = k >= 0 ? clamp((coil * 6 - k) / 0.8) * (1 - clamp((coil * 6 - k - 1.5) / 1.5)) : 0;
        const v = lit * clamp(1 - near / 1.2) * show;
        if (v < 0.03) { sc.hide(i); continue; }
        _w.set(x, y, z).multiply(g.scale).add(g.position);
        const e = faceCam(_w.x, _w.y, _w.z, ctx.camera.position, a);
        sc.put(i, x, y, z, e.x, e.y, e.z, v * 0.6, v * 0.14, v * 0.4);
      }
      sc.done();
      g.scale.setScalar(Math.max(0.001, show));
      // "Look up": from the riser, the camera tips up past the truss into the sky
      const look = smooth(riser, lookT + 1.2, t);
      if (look > 0) {
        ctx.cam.want(V(0, lerp(0.4, -1.5, look), lerp(12, 9, look)), V(0, lerp(0, 9, look), lerp(0, -10, look)), lerp(40, 58, look), 1.6);
        if (ctx.voices.lead > 0.05 || ctx.voices.hollis > 0.05) { ctx.textLock = look; ctx.lightAtCamera(); }
      }
      ctx.bg = new THREE.Color('#0a0810');
      ctx.light.set(0, 1, 3);
      looks.P('labradorite').set('uFlashAmt', 1.8).set('uWindow', 1).set('uTilt', 0.2);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ THE TURN: the dragons arrive
// The sky from the hill. The dragons are the three basses and only their influence shows:
//   the low growl (morphbass2): an enormous wing-shadow sweeping across the stars, pushed on note by note, rippling on the wobbles, sinking on the dives
//   the mid scream (morphbass3, scream): scales along a curve nobody sees whole, a run of them catching light on every note, higher with the pitch
//   the high cry (morphbass3, screech): an eye-glint across the top of the sky, short
//   the sub (morphbass): the whole sky breathes (the bed)
// Then they leave (beat 340): the shadow dives under the hill, the scales glide off the top, the cry rises away; the sky is quiet.
function dragons(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const T0 = span.t0, T1 = span.t1, B0 = beat.beat(T0);
  const tb = b => beat.time(b);
  g.add(hill(60, 0, -6, -10, '#030308'));
  const tiny = observatory(looks); tiny.g.position.set(-4, -6, -14); tiny.g.scale.setScalar(0.8); tiny.slit.scale.z = 1.6; g.add(tiny.g);
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide }); mats.push(shadowMat);
  const wingG = wingShape(30);
  const shadows = [0, 1].map(() => { const m = new THREE.Mesh(wingG, shadowMat); m.renderOrder = 2; g.add(m); return m; });
  const growl = music.notes('morphbass2').filter(n => n[0] >= T0 - 0.05 && n[0] < T1 + 2).map(n => ({ t: n[0], d: n[1], m: n[2], p: n[4] }));
  const scream = music.notes('morphbass3').filter(n => n[0] >= T0 - 0.05 && n[0] < T1 + 2 && n[4] !== 'screech').map(n => ({ t: n[0], d: n[1], m: n[2] }));
  const cry = music.notes('morphbass3').filter(n => n[0] >= T0 - 0.05 && n[0] < T1 + 2 && n[4] === 'screech').map(n => ({ t: n[0], d: n[1], m: n[2] }));
  const gT = growl.map(n => n.t), sT = scream.map(n => n.t), cT = cry.map(n => n.t);
  // scales along an unseen curve
  const NS = 220, scales = inst(geo.sphere(0.5, 14), looks.mat('dichroic-glass#sky'), NS); g.add(scales);
  const glints = [0, 1].map(() => { const s = glow('#fff1c8', 6, mats); g.add(s); return s; });
  const slit = new THREE.Mesh(geo.sphere(1, 24), new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); mats.push(slit.material); g.add(slit);
  const curve = (s, t, lift, out) => {
    const a = s * Math.PI * 1.6 + t * 0.15;
    return out.set(lerp(-34, 34, s), 8 + Math.sin(a) * 6 + lift, -34 + Math.cos(a * 1.3) * 8);
  };
  const leave = tb(340), impacts = (beat.ev.impact || []).filter(x => x >= T0 - 0.1 && x < T1);
  const p = V(0, 0, 0), p2 = V(0, 0, 0), n = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const b = beat.beat(t), kick = beat.env('kick', t, 0.12), snare = beat.env('snare', t, 0.12);
      const show = easeOut(info.in) * (1 - info.out);
      const gone = smooth(leave, leave + beat.spb * 6, t);
      // ---- the low growl: the shadow, pushed note by note along its crossing (one crossing per 8 beats; they alternate)
      const cyc = Math.floor((b - B0) / 8);
      shadows.forEach((m, j) => {
        const c = cyc - j;                      // shadow j is the crossing that started j cycles ago (the old one fading)
        const c0 = tb(B0 + c * 8), c1 = tb(B0 + c * 8 + 8);
        const notes = growl.filter(x => x.t >= c0 && x.t < c1);
        let k = (t - c0) / (c1 - c0);
        if (notes.length) {
          const np = passed(notes.map(x => x.t), t);
          const last = np ? notes[np - 1] : null;
          k = (np - 1 + (last ? easeOut(clamp((t - last.t) / 0.35)) : 0) + 0.3) / (notes.length + 0.6);
          if (last && (last.p === 'wob' || last.p === 'riddim')) m.scale.y = 1 + 0.12 * Math.sin((t - last.t) * 26);
          else m.scale.y = 1;
          var lastM = last ? last.m : 38, dive = last && t < last.t + last.d && (last === notes[notes.length - 1]) ? clamp((t - last.t) / last.d) : 0;
        } else { var lastM = 38, dive = 0; m.scale.y = 1; }
        const dir = c % 2 ? -1 : 1;
        const big = 2.1 + (42 - lastM) * 0.08;
        m.position.set(dir * lerp(-46, 46, k), 7 + Math.sin(k * Math.PI) * 4 - dive * 4 - gone * 25, -20 - (c % 3) * 3);
        m.rotation.set(0.25, dir > 0 ? 0 : Math.PI, dir * (0.15 - k * 0.3));
        m.scale.x = big; m.scale.multiplyScalar(1);
        m.visible = show > 0.01 && c >= 0 && k > -0.1 && k < 1.2 && (j === 0 || k < 1.2) && b >= B0;
      });
      // ---- the mid scream: a run of scales catches the light along the unseen curve, on every note
      const ns = passed(sT, t), sn = ns ? scream[ns - 1] : null;
      const lift = sn ? (sn.m - 60) * 0.5 : 0;
      const sAge = sn ? t - sn.t : 99, sGate = sn ? clamp(1 - (sAge - sn.d) / 0.5) : 0;
      const centre = ((ns * 0.17) % 1) + (sn ? clamp(sAge / Math.max(0.3, sn.d)) * 0.16 : 0);
      for (let i = 0; i < NS; i++) {
        const s = i / NS;
        let w = Math.max(0, 1 - Math.abs(s - centre) / 0.2) * sGate;
        w = Math.max(w, 0.25 * Math.max(0, 1 - Math.abs(s - centre + 0.2) / 0.25) * sGate);
        const v = w * show * (1 - gone);
        if (v < 0.03) { scales.hide(i); continue; }
        curve(s, t, lift + gone * 20, p); curve(s + 0.004, t, lift, p2);
        const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
        const e = faceCam(p.x, p.y, p.z, ctx.camera.position, ang + (i % 2) * 0.5);
        scales.put(i, p.x, p.y + (i % 3) * 0.9, p.z, e.x, e.y, e.z, v * 5, v * 0.6, v * 3.2);
      }
      scales.done();
      // ---- the high cry: a slit of light opening across the top of the sky, short (an eye made of light, never a face)
      const nc = passed(cT, t), cn = nc ? cry[nc - 1] : null;
      const cg = cn ? clamp(1 - (t - cn.t - cn.d) / 0.35) * clamp((t - cn.t) / 0.06) : 0;
      slit.visible = cg > 0.01 && show > 0.01;
      const cx = cn ? Math.sin(cn.t * 3.1) * 12 : 0, cy = 15 + (cn ? (cn.m - 72) * 0.35 : 0) + gone * 10;
      slit.position.set(cx, cy, -40); slit.scale.set(22 * cg, 0.9 * cg * (1 - 0.5 * clamp((t - (cn ? cn.t : 0)) / 0.3)), 1);
      slit.material.opacity = cg;
      glints.forEach((s, j) => { s.position.set(cx + (j ? 1 : -1) * 18 * cg, cy, -39.5); s.material.opacity = cg; s.scale.setScalar(12 * cg); });
      ctx.post.flash = Math.max(ctx.post.flash, 0.12 * cg * clamp(1 - (t - (cn ? cn.t : 0)) / 0.25));
      // ---- camera: three angles, cut on the impacts; the last third carries the voices
      const ph = b < B0 + 32 ? 0 : b < B0 + 64 ? 1 : 2;
      const shake = V((hash(Math.floor(t * 30)) - 0.5) * 0.18 * kick, (hash(Math.floor(t * 30) + 7) - 0.5) * 0.18 * kick, 0);
      if (ph === 0) ctx.cam.want(V(lerp(-2, 2, (b - B0) / 32), -2.6, 10).add(shake), V(0, 7, -24), 62, 2);
      else if (ph === 1) ctx.cam.want(V(-7 + Math.sin(t * 0.2) * 1.5, -3.8, 7).add(shake), V(5, 10, -26), 70, 2.5);
      else ctx.cam.want(V(Math.sin(t * 0.12) * 6, -1.2 + gone * 1.5, 10 - gone * 1.5).add(shake.multiplyScalar(0.5)), V(0, lerp(6, 3, gone), -24), 58, 1.5);
      if (impacts.some(x => t >= x && t < x + 0.05) || info.k < 0.05) ctx.cam.cut();
      if (ph === 2) { ctx.textLock = 1; ctx.post.scrim = 0.3 * (1 - gone); ctx.lightAtCamera(1.5, 2, 3); }
      else ctx.lightAtCamera(0, 3, 1);     // the light rides with us, so every scale the scream reaches flashes
      ctx.post.tilt = ph === 1 ? Math.sin(t * 0.4) * 0.05 : 0;
      ctx.post.aberration = Math.max(ctx.post.aberration, 0.6 * cg + 0.25 * kick * (1 - gone));
      ctx.bg = new THREE.Color('#05061a').lerp(new THREE.Color('#0c0610'), 0.5 * music.env('morphbass2', t, 0.5)).multiplyScalar(1 - 0.3 * gone);
      g.scale.setScalar(Math.max(0.001, show));
    },
    dispose: () => { disposeAll(mats)(); wingG.dispose(); tiny.domeG.dispose(); },
  };
}

// ================================================================ sky: the almost-seeing line
// After the densest picture, the plainest: a few stars, the hill line, one small scope. While he nearly says it, the stars round
// the north light drift into an eye made of stars, looking back down at him. Then they drift back to being stars.
function stillSky(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  g.add(hill(50, 0, -4.2, -10, '#030308'));
  const sc = telescope(looks, 'star-sapphire#scope', 1.4); sc.g.position.set(-6, -4.2, -9); g.add(sc.g);
  const N = 46, R = rng(61);
  const home = [], eye = [];
  for (let i = 0; i < N; i++) {
    home.push(V((R() - 0.5) * 30, 1 + R() * 10, -30 - R() * 6));
    // an almond of stars: two arcs, and a ring for the iris
    const k = i / N;
    if (i < 28) { const s = (i % 14) / 13, top = i < 14 ? 1 : -1; eye.push(V((s - 0.5) * 16, top * Math.sin(s * Math.PI) * 3.6, 0)); }
    else { const a = (i - 28) / 18 * Math.PI * 2; eye.push(V(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0)); }
  }
  const geom = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3); geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ size: 0.9, map: glowTex(), color: '#dfe8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); mats.push(m);
  const stars = new THREE.Points(geom, m); g.add(stars);
  const n = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      northAt(t, n);
      const a = smooth(0, 1, ctx.almost);
      for (let i = 0; i < N; i++) {
        const e = eye[i], h = home[i], w = 0.04 * Math.sin(t * 0.7 + i);
        pos[i * 3] = lerp(h.x, n.x + e.x, a) + w; pos[i * 3 + 1] = lerp(h.y, n.y + e.y, a) + w; pos[i * 3 + 2] = lerp(h.z, n.z + 4, a);
      }
      geom.attributes.position.needsUpdate = true;
      m.opacity = show * (0.6 + 0.4 * a); m.size = 0.9 + 0.5 * a;
      aimAt(sc.aim, n);
      ctx.bg = new THREE.Color('#04050c');
      ctx.light.set(-4, 3, 2);
      ctx.post.vignette = 0.25 + 0.3 * a;
      g.scale.setScalar(Math.max(0.001, show));
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ sermon: and you, in the back with your hood pulled low
// The eye holds a moment ("and it does"); then the telescope turns round, away from the sky, down to the people: rows of small
// hooded figures, dark. One beam finds the one in the back row ("you are seen"). Then, kick by kick, every lantern lights.
function seen(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group();
  const ROWS = 5, PER = 15, NF = ROWS * PER;
  const bodies = inst(geo.cone(0.42, 1.1, 12), looks.mat('frozen-depths'), NF); g.add(bodies);
  const heads = inst(geo.sphere(0.24, 14), looks.mat('frozen-depths'), NF); g.add(heads);
  const hoods = inst(geo.cone(0.32, 0.55, 12), new THREE.MeshBasicMaterial({ color: '#0b0d18' }), NF); mats.push(hoods.material); g.add(hoods);
  const R = rng(21), F = [];
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < PER; i++) F.push({ x: (i - (PER - 1) / 2) * 1.25 + (R() - 0.5) * 0.4 + (r % 2) * 0.6, z: -7 - r * 1.6, y: -4.2 + r * 0.45, s: 0.85 + R() * 0.25, ph: R() * 6 });
  const kid = F.findIndex((f, i) => i >= (ROWS - 1) * PER && i === (ROWS - 1) * PER + 10);
  const lights = F.map(() => { const s = glow('#ffc46a', 0.6, mats); g.add(s); s.visible = false; return s; });
  const scope = telescope(looks, 'star-sapphire#scope', 2.4); scope.g.position.set(-8.5, 2.8, -12); scope.g.rotation.z = Math.PI * 0.75; g.add(scope.g);
  const beamM = new THREE.MeshBasicMaterial({ color: '#ffe8bf', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); mats.push(beamM);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 1.1, 1, 24, 1, true), beamM); g.add(beam);
  const kidT = ctx.resolve({ line: 'And you, in the back' }), seenT = ctx.resolve({ line: 'you are seen' });
  const lightT = (beat.ev.kick || []).filter(x => x >= seenT + 2 && x < span.t1);
  const order = F.map((_, i) => i).filter(i => i !== kid).sort((a, b) => hash(a * 9.1) - hash(b * 9.1));
  const from = V(0, 0, 0), to = V(0, 0, 0), d = V(0, 0, 0);
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const kidK = smooth(kidT - 1, kidT + 2, t), seenK = smooth(seenT, seenT + 0.8, t);
      const nl = passed(lightT, t);
      F.forEach((f, i) => {
        const breathe = Math.sin(t * 1.2 + f.ph) * 0.02, s = f.s * show;
        bodies.put(i, f.x, f.y + 0.55 * s, f.z, 0, 0, 0, s);
        heads.put(i, f.x, f.y + 1.2 * s + breathe, f.z, 0, 0, 0, s);
        hoods.put(i, f.x, f.y + 1.36 * s + breathe, f.z - 0.03, -0.1, 0, 0, s * (i === kid ? 1.15 : 1), s * (i === kid ? 1.3 : 1), s);
        const lit = i === kid ? seenK : (order.indexOf(i) < nl ? 1 : 0);
        lights[i].visible = lit > 0.01 && show > 0.01;
        lights[i].position.set(f.x + 0.35 * s, f.y + 0.7 * s, f.z + 0.3);
        lights[i].scale.setScalar((i === kid ? 1.4 : 0.6) * lit * (1 + 0.1 * Math.sin(t * 6 + i)));
      });
      bodies.done(); heads.done(); hoods.done();
      // the scope swings from the sky down to the back row
      const swing = smooth(kidT - 2, kidT + 3, t);
      scope.aim.rotation.set(0, 0, lerp(-2.2, -0.35, swing));
      const k = F[kid];
      scope.aim.updateWorldMatrix(true, false); scope.aim.getWorldPosition(from);
      to.set(k.x, k.y + 1.0, k.z);
      d.copy(to).sub(from);
      const bk = kidK;
      beam.position.copy(from).addScaledVector(d, 0.5); beam.quaternion.setFromUnitVectors(_up, d.clone().negate().normalize());
      beam.scale.set(1 + seenK, d.length(), 1 + seenK);
      beamM.opacity = show * (0.1 * bk + 0.2 * seenK) * (1 + 0.2 * beat.env('kick', t, 0.3));
      ctx.bg = new THREE.Color('#06070f').lerp(new THREE.Color('#120d0c'), clamp(nl / 40) * 0.6);
      ctx.light.set(k.x, 2, k.z + 3);
    },
    dispose: disposeAll(mats),
  };
}

// ================================================================ final chorus: the invitation
// The same hill as the pre, but now the whole street has come with the cold in their hands and every little telescope points
// where he points: hundreds of lanterns pumping on the kick, the light in the north as big as it has ever been.
function invitation(ctx, span) {
  const { looks, beat, music } = ctx, mats = [];
  const g = new THREE.Group(); g.position.set(0, -0.5, -14);
  g.add(hill(40, 0, -2.6, -6, '#05060c'));
  const o = observatory(looks); o.g.position.set(15, -4.6, -10); o.g.scale.setScalar(1.3); o.slit.scale.z = 1.6; g.add(o.g);
  const N = 160, R = rng(55), P = [];
  for (let i = 0; i < N; i++) { const a = lerp(-1.3, 1.3, R()), r = lerp(6, 18, Math.sqrt(R())); P.push({ x: Math.sin(a) * r, z: -6 + Math.cos(a) * r * 0.45 - 2, ph: R() * 6, s: 0.7 + R() * 0.5 }); }
  P.forEach(p => { p.y = -2.6 + (1 - (p.x * p.x) / 1600) * 0 - (Math.abs(p.x) / 18) * 2.6 - (p.z + 8) * 0.12; });
  const lan = inst(geo.sphere(0.1, 8), new THREE.MeshBasicMaterial({ color: '#ffc46a' }), N); mats.push(lan.material); g.add(lan);
  const scopes = inst(geo.cyl(0.05, 0.07, 0.7, 8), looks.mat('star-sapphire#scope'), N); g.add(scopes);
  const halo = points(P.map(p => V(p.x + 0.2, p.y + 0.35, p.z)), 0.9, '#ff9e3d', mats); g.add(halo);
  const n = V(0, 0, 0), dir = V(0, 0, 0), q = new THREE.Quaternion(), e = new THREE.Euler();
  return {
    group: g,
    update(t, info) {
      const show = easeOut(info.in) * (1 - info.out);
      const kick = beat.env('kick', t, 0.16), snare = beat.env('snare', t, 0.15);
      northAt(t, n);
      const nl = n.clone().sub(g.position);
      P.forEach((p, i) => {
        dir.set(nl.x - p.x, nl.y - p.y, nl.z - p.z).normalize();
        q.setFromUnitVectors(_up, dir); e.setFromQuaternion(q);
        const nod = snare * 0.08 * (i % 2 ? 1 : -1);
        scopes.put(i, p.x, p.y + 0.55, p.z, e.x + nod, e.y, e.z, p.s * show);
        lan.put(i, p.x + 0.2, p.y + 0.35 + kick * 0.05, p.z, 0, 0, 0, p.s * show * (1 + 0.5 * kick));
      });
      scopes.done(); lan.done();
      halo.material.opacity = show * (0.6 + 0.4 * kick);
      o.g.updateWorldMatrix(true, true); aimAt(o.scope, n);
      ctx.bg = new THREE.Color('#0a0a1c');
      ctx.light.set(0, 5, -4);
    },
    dispose: () => { disposeAll(mats)(); o.domeG.dispose(); },
  };
}

// ================================================================ the module
export default {
  shaders: {
    signature: 'star-sapphire',
    set: ['star-sapphire', 'pocket-galaxy', 'aurora-veil', 'schlieren-plume', 'frozen-depths', 'labradorite', 'prism-dispersion', 'nebula-glass'],
    extra: ['nebula-glass#dome', 'labradorite#sky', 'dichroic-glass#scale', 'dichroic-glass#sky', 'star-sapphire#scope', 'star-sapphire#rim', 'charcoal-smudge#clip', 'ordered-dither#clip', 'egg-tempera', 'gouache-flat'],
  },
  moments: {
    turn: { from: { beat: 248 }, to: { beat: 344 } },
    small: ["There's a doctor's card", 'worn soft as a cloth'],
    almost: ['Maybe I see them', 'something up there to look back'],
    hero: ['seen'],
    dragon: ['dragon', 'dragons', 'drake'],
  },
  // stretches: intro · chorus tail · rumours enter · truss (between Hollis and "Look up") · the dragons (the turn layer has it) · final tail · outro
  stretches: ['dome', null, null, null, null, null, 'dome'],
  bed: 'sky',
  turn: 'dragons',
  score: [
    { scene: 'chart', from: { beat: 17.5 }, to: { beat: 48 } },
    { scene: 'drake', from: { beat: 48 }, to: { beat: 80 } },
    { scene: 'street', from: { beat: 80 }, to: { beat: 96 } },
    { scene: 'glass', from: { beat: 96 }, to: { beat: 160 } },
    { scene: 'twoScopes', from: { beat: 160 }, to: { beat: 176 } },
    { scene: 'clippings', from: { beat: 174 }, to: { beat: 216 } },
    { scene: 'truss', from: { beat: 216 }, to: { beat: 248 } },
    { scene: 'stillSky', from: { beat: 344 }, to: { beat: 378 } },
    { scene: 'seen', from: { beat: 378 }, to: { beat: 424 } },
    { scene: 'invitation', from: { beat: 424 }, to: { beat: 488 } },
    { scene: 'twoScopes', from: { beat: 488 }, to: { beat: 504 } },
    { scene: 'dome', from: { beat: 504 }, to: { beat: 526 } },
  ],

  // ---------------------------------------------------------------- the shader score
  shade(t, ctx) {
    const L = ctx.looks, b = ctx.beat, m = ctx.music, bb = b.beat(t), sec = sectionAt(bb);
    const kick = b.env('kick', t, 0.14), snare = b.env('snare', t, 0.12), q = ctx.quiet;
    const growl = m.env('morphbass2', t, 0.35), scr = m.env('morphbass3', t, 0.4), sub = m.env('morphbass', t, 0.5);
    const cel = m.env('celesta', t, 0.3), spk = m.env('sparkle', t, 0.4), bells = m.env('bells', t, 1.2);
    const loud = sec === 'chorus' || sec === 'final';
    const turn = sec === 'turn';
    // star-sapphire (the signature): verses soft and blurry, choruses a sharp bright star pumping on the kick, the Turn tilts the star with the sub
    const ss = L.P('star-sapphire');
    if (loud) ss.set('uSharp', 0.03).set('uStarAmt', 1.3 + 0.7 * kick).set('uReach', 0.85);
    else if (turn) ss.set('uSharp', 0.05).set('uStarAmt', 0.6 + 1.2 * scr).set('uTilt', Math.sin(t * 0.8) * 1.2 * (0.3 + sub));
    else if (sec === 'sky' || sec === 'card') ss.set('uSharp', 0.25).set('uStarAmt', 0.25).set('uZoning', 0.2);
    else ss.set('uSharp', 0.16).set('uStarAmt', 0.7 + 0.6 * cel + 0.6 * spk).set('uReach', 0.45);
    // pocket-galaxy: still in the quiet, spinning in the choruses, the Turn twists it with the scream
    const pg = L.P('pocket-galaxy');
    if (loud) pg.set('uSpin', 0.9).set('uGlow', 1.2 + 0.8 * kick).set('uTwist', 5);
    else if (turn) pg.set('uSpin', -1.4 * (0.4 + growl)).set('uTwist', 2 + 5 * m.height('morphbass3', t)).set('uGlow', 0.8 + scr);
    else pg.set('uSpin', sec === 'sky' ? 0 : 0.12).set('uTwist', 2.2).set('uGlow', 0.7 + 0.5 * cel);
    // aurora-veil: slow curtains in the verses, fast and bright in the choruses; in the Turn the wall (morphbass4) raises it
    const av = L.P('aurora-veil');
    if (loud) av.set('uFlow', 1.2).set('uGlow', 1.6 + 0.6 * kick).set('uSharp', 6);
    else if (turn) av.set('uFlow', 0.2 + growl).set('uGlow', 0.6 + 1.8 * m.gate('morphbass4', t)).set('uSharp', 2);
    else av.set('uFlow', 0.15).set('uGlow', 0.9).set('uSharp', 2.2);
    // schlieren-plume: the dragons' heat: flat calm until the bass dragons breathe
    const sp = L.P('schlieren-plume');
    if (turn) sp.set('uPlume', 0.6 + 1.9 * growl).set('uRise', 0.6 + 1.2 * sub).set('uKnife', 1.2);
    else if (sec === 'voices' || sec === 'card') sp.set('uPlume', 0.15).set('uRise', 0.05);
    else sp.set('uPlume', loud ? 1.1 + 0.6 * snare : 0.4).set('uRise', 0.2);
    // frozen-depths: clear in the verses; the chorus cracks it (the hairline crack); the sky after the Turn is clear again
    const fd = L.P('frozen-depths');
    const crack = sec === 'chorus' ? smooth(ctx.resolve({ line: 'they said that the lens' }), ctx.resolve({ line: 'they said that the lens' }) + 3, t) : 0;
    fd.set('uCracks', sec === 'chorus' ? 0.2 + 1.3 * crack : sec === 'sky' || sec === 'sermon' ? 0 : 0.4).set('uBubbles', loud ? 1 : 0.5 + 0.4 * cel);
    // labradorite: dull stone everywhere but where the dragons pass: it flashes with the scream (and the drake's vox in verse 2)
    for (const id of ['labradorite', 'labradorite#sky']) {
      const lb = L.P(id);
      if (turn) lb.set('uFlashAmt', 0.9 + 1.1 * Math.max(scr, growl)).set('uTwins', 2 + 6 * m.height('morphbass3', t)).set('uWindow', 1).set('uTilt', 0.1 + 0.4 * m.height('morphbass3', t));
      else lb.set('uFlashAmt', sec === 'verse2' ? 0.8 + 1.2 * m.env('morphbass2', t, 0.8) : 0.25).set('uTwins', 3);
    }
    // the Turn's scales: coated glass whose two hues are played by the scream (blue-green to gold up its range) and flare on every note
    const sh = m.height('morphbass3', t);
    L.P('dichroic-glass#sky').color('uColA', '#1f6bff', 0.9).color('uColB', sh > 0.5 ? '#ffb52e' : '#22e0b0', 0.9)
      .set('uGlow', turn ? 0.8 + 1.7 * scr : 1).set('uBands', 2 + 8 * sh).set('uCalm', turn ? 0.6 + 0.4 * Math.max(scr, growl) : 1).set('uFlipAt', 0.35 + 0.3 * sh);
    L.P('nebula-glass#dome').set('uGlow', 0.8 + 1.5 * cel).set('uSwirl', 0.03).set('uLens', 0.25);
    // prism-dispersion: the lens: barely split in the verses, split hard on the chorus kicks, smeared by the rumours' tape
    const pd = L.P('prism-dispersion');
    if (loud) pd.set('uDisp', 0.08 + 0.18 * kick).set('uCore', 1.4);
    else if (sec === 'voices' || sec === 'card') pd.set('uDisp', 0.12 + 0.15 * (ctx.tape?.loop ? 1 : 0)).set('uIor', 1.9);
    else if (turn) pd.set('uDisp', 0.25 * scr).set('uIor', 1.2 + 0.6 * growl);
    else pd.set('uDisp', 0.02).set('uCore', 0.8);
    // nebula-glass: a slow swirl; the sparkles (the star) and bells make it glow
    const nb = L.P('nebula-glass');
    nb.set('uSwirl', turn ? 0.3 + 0.2 * growl : loud ? 0.2 : 0.04).set('uGlow', 1 + 1.2 * spk + 0.6 * bells).set('uLens', sec === 'sky' ? 0.1 : 0.45 + 0.4 * kick * (loud ? 1 : 0));
    // the lens: the Turn alone gets the growl's aberration and a sub-pumped zoom; the voices get a little wow of their own
    if (turn) { ctx.post.aberration = Math.max(ctx.post.aberration, 0.3 * growl); ctx.post.zoom = 0.25 * sub; ctx.post.sat = 1.15; }
    if (loud) ctx.post.aberration = Math.max(ctx.post.aberration, 0.12 * kick);
    if (sec === 'sky') ctx.post.sat = 0.75;
    if (sec === 'voices') ctx.post.grain = 0.12;
  },

  scenes: { sky, dome, chart, drake, street, glass, twoScopes, clippings, truss, dragons, stillSky, seen, invitation },
  motif: ctx => { const s = telescope(ctx.looks, 'star-sapphire', 1); s.aim.rotation.z = -0.6; return s.g; },
};

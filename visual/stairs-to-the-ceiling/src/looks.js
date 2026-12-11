// The song's shader set as three.js materials, plus plain materials for lights and shadows.
// Gallery shaders are used unchanged except for (1) the vertex shader, which also handles InstancedMesh, and
// (2) a distance fog mixed in just before output (shared uniform uDistFog: rgb + density; density 0 = off).
//
// LIVE PARAMS. Every shader's params are uniforms, and they are meant to be played like instruments:
//   const P = looks.P('moire-silk');        // handle (also 'moire-silk#sky' variants and 'floor:moire-silk')
//   P.set('uLines', 3.5);                   // absolute value
//   P.k('uLines', 0.8);                     // 0..1 across the param's own [min..max]
//   P.mul('uSheenAmt', 1 + kick);           // relative to the shader's default
//   P.color('uSilk', '#ff5020', 0.6);       // mix the default colour toward another
// All params snap back to their defaults at the start of every frame (looks.resetParams()), so whatever a scene
// or a song's shade() sets is a pure function of t. See dev/SHADERS.md for every id and its params.
//
// VARIANTS. 'id#tag' is a separate material of shader id with its own uniforms, so two objects can wear the same
// shader with different (and differently animated) params: looks.mesh(geo, 'marquetry#stairs').
import * as THREE from 'three';
import { createMaterial, createOutlineMaterial, prepareOutlineGeometry } from '../shaders/material.js';
import { rng } from './util.js';

// NPR_VERTEX from shaders/common.js, extended for instancing (same varyings).
const NPR_VERTEX_INST = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjPos;
varying vec3 vObjNormal;
varying vec2 vUv;
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
#endif
  vec4 wp = m * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(transpose(inverse(mat3(m))) * normal);
  vObjPos = position;
  vObjNormal = normal;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HULLS = new WeakMap();
// welded-normal copy of a geometry for the ink-outline hull (cached per geometry)
export function hullGeometry(g) {
  if (!HULLS.has(g)) HULLS.set(g, prepareOutlineGeometry(g));
  return HULLS.get(g);
}

const FOG_HEAD = 'uniform vec4 uDistFog;\n';
const FOG_MIX = '{ float fd = distance(vWorldPos, cameraPosition) * uDistFog.a; gl_FragColor.rgb = mix(gl_FragColor.rgb, uDistFog.rgb, 1.0 - exp(-fd * fd)); }\n  ';
function withFog(frag) {
  const k = frag.lastIndexOf('#include <colorspace_fragment>');
  return k < 0 ? frag : FOG_HEAD + frag.slice(0, k) + FOG_MIX + frag.slice(k);
}

// a handle on one material's params (see the top comment)
class Params {
  constructor(entry) { this.e = entry; this.u = entry.mat.uniforms; this.p = entry.def.params; this.dirty = false; this._c = new THREE.Color(); }
  has(name) { return !!this.p[name]; }
  get(name) { return this.u[name]?.value; }
  base(name) { return this.e.base[name]; }
  set(name, v) { const u = this.u[name]; if (!u) return this; if (u.value?.isColor) u.value.set(v); else u.value = v; this.dirty = true; return this; }
  k(name, x) { const p = this.p[name]; if (!p || p.min === undefined) return this; return this.set(name, p.min + (p.max - p.min) * Math.min(1, Math.max(0, x))); }
  mul(name, f) { const b = this.e.base[name]; return typeof b === 'number' ? this.set(name, b * f) : this; }
  add(name, d) { const b = this.e.base[name]; return typeof b === 'number' ? this.set(name, b + d) : this; }
  // mix between two values (numbers) by k
  mix(name, a, b, k) { return this.set(name, a + (b - a) * k); }
  color(name, c, k = 1) { const u = this.u[name]; if (!u?.value?.isColor) return this; u.value.copy(this.e.base[name]).lerp(this._c.set(c), k); this.dirty = true; return this; }
  reset() {
    if (!this.dirty) return;
    for (const [name, b] of Object.entries(this.e.base)) { const u = this.u[name]; if (u.value?.isColor) u.value.copy(b); else u.value = b; }
    this.dirty = false;
  }
}

export class Looks {
  constructor(renderer, shared, defs, sets) {
    this.renderer = renderer;
    this.shared = shared;
    this.defs = defs;                     // id -> shader definition
    this.sets = sets;                     // data/sets.json
    this.mats = new Map();                // key -> {mat, hull, bg, def, base, params}
    this.basics = new Map();
    this.set = [];
    this.signature = null;
    this.smallId = sets.small;
    this.handles = [];
  }

  _make(key) {
    if (this.mats.has(key)) return this.mats.get(key);
    const floor = key.startsWith('floor:');
    const id = (floor ? key.slice(6) : key).split('#')[0];
    const def = this.defs[id];
    if (!def) throw new Error('unknown shader ' + id);
    const overrides = floor ? (def.floor || {}) : {};
    const mat = createMaterial({ ...def, vertexShader: NPR_VERTEX_INST, fragmentShader: withFog(def.fragmentShader) }, { shared: this.shared, overrides });
    mat.name = key;
    const hull = !floor && def.params.uOutlineWidth ? createOutlineMaterial(mat) : null;
    const base = {};
    for (const name of Object.keys(def.params)) { const v = mat.uniforms[name].value; base[name] = v?.isColor ? v.clone() : v; }
    const entry = { mat, hull, bg: new THREE.Color(def.background || '#101010'), def, base };
    entry.params = new Params(entry);
    this.handles.push(entry.params);
    this.mats.set(key, entry);
    return entry;
  }

  // Make every material of a song and compile them (plain and instanced) so the first flip doesn't stall.
  // spec = {signature, set: [ids], extra: [ids or variants]}
  async load(spec, camera) {
    this.set = spec.set.slice();
    this.signature = spec.signature || this.set[0];
    const ids = [...new Set([...this.set, this.smallId, ...(spec.extra || [])])];
    const scene = new THREE.Scene();
    const g = new THREE.BoxGeometry(1, 1, 1);
    for (const id of ids) {
      let e; try { e = this._make(id); } catch (err) { console.warn(err.message); continue; }
      scene.add(new THREE.Mesh(g, e.mat));
      scene.add(new THREE.InstancedMesh(g, e.mat, 1));
      if (e.hull) scene.add(new THREE.Mesh(g, e.hull));
    }
    // compileAsync polls with setTimeout, which background tabs throttle to a crawl: compile synchronously there
    try { if (document.hidden) this.renderer.compile(scene, camera); else await this.renderer.compileAsync(scene, camera); }
    catch (err) { console.warn('compile', err); }
    g.dispose();
  }

  // the live-params handle of a material ('id', 'id#tag' or 'floor:id')
  P(key) { return this._make(key).params; }
  // every param back to its default: called by the player at the start of each frame
  resetParams() { for (const h of this.handles) h.reset(); }

  mat(id) { return this._make(id).mat; }
  hull(id) { return this._make(id).hull; }
  bg(id) { return this._make(id).bg; }
  def(id) { return this._make(id).def; }
  // k-th shader of the song's set (wraps)
  at(k) { const n = this.set.length; return this.set[((k % n) + n) % n]; }
  // the shader for bar number `bar` (+ an offset per object): for objects that change look on bar lines
  forBar(bar, offset = 0) { return this.at(Math.floor(bar) + offset); }
  // A deterministic sequence of shader ids, never the same twice in a row (for per-word changes).
  sequence(n, seed) {
    const r = rng(seed), out = [];
    let order = [], prev = null;
    while (out.length < n) {
      if (!order.length) {
        order = this.set.slice();
        for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
        if (order[0] === prev && order.length > 1) order.push(order.shift());
      }
      prev = order.shift();
      out.push(prev);
    }
    return out;
  }
  // the shader as a big floor: the shader's own `floor` overrides (so it supports objects instead of overpowering them)
  floor(id) { return this._make('floor:' + id).mat; }
  // flat, unlit material in one colour (lights, glows, silhouettes); cached by colour
  basic(hex, opts = {}) {
    const key = hex + JSON.stringify(opts);
    if (!this.basics.has(key)) this.basics.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), ...opts }));
    return this.basics.get(key);
  }
  // a mesh in shader `id`, with its ink outline hull if the shader has one
  mesh(geometry, id) {
    const m = new THREE.Mesh(geometry, this.mat(id));
    const h = this.hull(id);
    if (h) { const hull = new THREE.Mesh(hullGeometry(geometry), h); hull.userData.hull = true; m.add(hull); }
    m.userData.shader = id;
    return m;
  }
  // change a mesh made by mesh() to another shader (keeps its hull in step)
  setShader(mesh, id) {
    if (mesh.userData.shader === id) return;
    mesh.material = this.mat(id);
    mesh.userData.shader = id;
    const h = this.hull(id);
    let hull = mesh.children.find(c => c.userData.hull);
    if (h && !hull) { hull = new THREE.Mesh(hullGeometry(mesh.geometry), h); hull.userData.hull = true; mesh.add(hull); }
    if (hull) { if (h) { hull.material = h; hull.visible = true; } else hull.visible = false; }
  }
}

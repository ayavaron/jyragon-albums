// The song's shader set as three.js materials, plus plain materials for lights and shadows.
// Gallery shaders are used unchanged except for the vertex shader, which also handles InstancedMesh.
import * as THREE from 'three';
import { createMaterial, createOutlineMaterial, prepareOutlineGeometry } from '../shaders/material.js';
import { rng } from './util.js';

// NPR_VERTEX from shaders/common.js, extended for instancing (same varyings).
// MODEL_VARYING: shaders that read modelMatrix in the fragment get the instance's full matrix instead (so relief
// and ray-into-object shaders stay right on InstancedMesh). INSTANCE_PATTERN: each instance samples its own part
// of the object-space pattern (the Cloud surfaces family, so a bank of puffs isn't one cloud repeated).
const vertexFor = (modelVarying, instancePattern) => /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vObjPos;
varying vec3 vObjNormal;
varying vec2 vUv;
${modelVarying ? 'varying mat4 vModelM;' : ''}
void main() {
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = modelMatrix * instanceMatrix;
#endif
  vec4 wp = m * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(transpose(inverse(mat3(m))) * normal);
  vObjPos = position;
${instancePattern ? `#ifdef USE_INSTANCING
  vObjPos += fract(instanceMatrix[3].xyz * 0.137) * 7.0;
#endif` : ''}
  vObjNormal = normal;
  vUv = uv;
${modelVarying ? '  vModelM = m;' : ''}
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const MODEL_UNIFORM = /uniform mat4 modelMatrix;.*/;
function instanced(def) {
  const mv = MODEL_UNIFORM.test(def.fragmentShader);
  return {
    ...def,
    vertexShader: vertexFor(mv, def.family === 'Cloud surfaces'),
    fragmentShader: mv ? def.fragmentShader.replace(MODEL_UNIFORM, 'varying mat4 vModelM;\n#define modelMatrix vModelM') : def.fragmentShader,
  };
}

const HULLS = new WeakMap();
// welded-normal copy of a geometry for the ink-outline hull (cached per geometry)
export function hullGeometry(g) {
  if (!HULLS.has(g)) HULLS.set(g, prepareOutlineGeometry(g));
  return HULLS.get(g);
}

export class Looks {
  constructor(renderer, shared, defs, sets) {
    this.renderer = renderer;
    this.shared = shared;
    this.defs = defs;                     // id -> shader definition
    this.sets = sets;                     // data/sets.json
    this.mats = new Map();                // id -> {mat, hull}
    this.basics = new Map();
    this.set = [];
    this.signature = null;
    this.smallId = sets.small;
  }

  _make(id) {
    if (this.mats.has(id)) return this.mats.get(id);
    const def = this.defs[id];
    if (!def) throw new Error('unknown shader ' + id);
    const mat = createMaterial(instanced(def), { shared: this.shared });
    const hull = def.params.uOutlineWidth ? createOutlineMaterial(mat) : null;
    const entry = { mat, hull, bg: new THREE.Color(def.background || '#101010'), def };
    this.mats.set(id, entry);
    return entry;
  }

  // Make every material of song i and compile them (plain and instanced) so the first flip doesn't stall.
  async load(i, camera) {
    const s = this.sets.songs[i];
    this.set = s.set.slice();
    this.signature = s.signature;
    const ids = [...new Set([...this.set, this.smallId, ...(s.extra || [])])];
    const scene = new THREE.Scene();
    const g = new THREE.BoxGeometry(1, 1, 1);
    for (const id of ids) {
      const e = this._make(id);
      scene.add(new THREE.Mesh(g, e.mat));
      scene.add(new THREE.InstancedMesh(g, e.mat, 1));
      if (e.hull) scene.add(new THREE.Mesh(g, e.hull));
    }
    // compileAsync polls with setTimeout, which background tabs throttle to a crawl: compile synchronously there
    try { if (document.hidden) this.renderer.compile(scene, camera); else await this.renderer.compileAsync(scene, camera); }
    catch (err) { console.warn('compile', err); }
    g.dispose();
  }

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
  floor(id) {
    const key = 'floor:' + id;
    if (!this.mats.has(key)) {
      const def = this.defs[id];
      this.mats.set(key, { mat: createMaterial(instanced(def), { shared: this.shared, overrides: def.floor || {} }) });
    }
    return this.mats.get(key).mat;
  }
  // shader `id` with some params overridden (e.g. a cloud's sky colour); same program, so no extra compile
  tuned(id, overrides) {
    const key = 'tuned:' + id + JSON.stringify(overrides);
    if (!this.mats.has(key)) this.mats.set(key, { mat: createMaterial(instanced(this.defs[id]), { shared: this.shared, overrides }) });
    return this.mats.get(key).mat;
  }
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

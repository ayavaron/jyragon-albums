// The lens and the tape: one full-screen pass after the scene. Every value resets each frame (ctx.post), so a
// scene or shade() sets what it wants as a pure function of t.
//
//   ctx.post.aberration  0..1   colour fringing toward the edges (a hit, a lens)
//   ctx.post.wow         0..1   slow tape wobble of the whole picture
//   ctx.post.lofi        0..1   worn tape: soft, banded, low colour depth
//   ctx.post.grain       0..1   film grain / tape hiss
//   ctx.post.vignette    0..1   dark corners (default 0.25)
//   ctx.post.trail       0..0.95 feedback: the last frames linger (ghost trails)
//   ctx.post.flash       0..1   white-out added on top (a hit)
//   ctx.post.dim         0..1   fade toward black
//   ctx.post.zoom        0..1   radial streak from the centre (speed, a drop)
//   ctx.post.tilt        radians: roll the whole picture
//   ctx.post.split       0..1   mirror the picture left-right about the centre (a kaleidoscope fold)
//   ctx.post.sat         0..2   saturation (1 = unchanged)
//   ctx.post.scrim       0..1   darken the WORLD behind camera-carried text (only while ctx.textLock is on), so words read over a busy scene
// The player adds the song's own master-tape wow / lofi / hiss on top (song.tape), so tape moments show by themselves.
import * as THREE from 'three';

const FRAG = /* glsl */ `
uniform sampler2D tScene, tPrev;
uniform vec2 uRes;
uniform float uTime, uAberr, uWow, uLofi, uGrain, uVig, uTrail, uFlash, uDim, uZoom, uTilt, uSplit, uSat;
varying vec2 vUv;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 samp(vec2 uv) { return pow(max(texture2D(tScene, clamp(uv, 0.0, 1.0)).rgb, 0.0), vec3(1.0 / 2.2)); }   // linear scene -> display
void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float asp = uRes.x / uRes.y;
  if (uTilt != 0.0) { vec2 q = vec2(c.x * asp, c.y); float s = sin(uTilt), co = cos(uTilt); q = vec2(co * q.x - s * q.y, s * q.x + co * q.y); c = vec2(q.x / asp, q.y); }
  if (uSplit > 0.0) c.x = mix(c.x, -abs(c.x), uSplit);
  // tape wow: slow sideways wobble, plus a faster flutter of scan lines when worn
  c.x += uWow * 0.012 * sin(c.y * 7.0 + uTime * 2.3) + uWow * 0.004 * sin(c.y * 31.0 - uTime * 5.1);
  c.y += uWow * 0.006 * sin(uTime * 1.7);
  c.x += uLofi * 0.003 * (h21(vec2(floor(uv.y * uRes.y / 3.0), floor(uTime * 24.0))) - 0.5);
  uv = c + 0.5;
  float r2 = dot(c, c);
  vec2 dir = c * (uAberr * 0.035 * (0.3 + r2 * 3.0));
  vec3 col;
  if (uZoom > 0.001) {
    col = vec3(0.0);
    for (int i = 0; i < 8; i++) { float f = 1.0 - uZoom * 0.09 * float(i) / 8.0; col += vec3(samp(c * f + 0.5 + dir).r, samp(c * f + 0.5).g, samp(c * f + 0.5 - dir).b); }
    col /= 8.0;
  } else {
    col = vec3(samp(uv + dir).r, samp(uv).g, samp(uv - dir).b);
  }
  if (uLofi > 0.001) {
    vec2 px = 1.5 / uRes * (1.0 + 3.0 * uLofi);
    vec3 blur = (samp(uv + vec2(px.x, 0.0)) + samp(uv - vec2(px.x, 0.0)) + samp(uv + vec2(0.0, px.y)) + samp(uv - vec2(0.0, px.y))) * 0.25;
    col = mix(col, blur, 0.7 * uLofi);
    float lv = mix(64.0, 7.0, uLofi);
    col = mix(col, floor(col * lv + 0.5) / lv, uLofi);
    col *= 1.0 - 0.12 * uLofi * step(0.5, fract(uv.y * uRes.y / 4.0));
    col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))) * vec3(1.06, 1.0, 0.9), 0.35 * uLofi);
  }
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  if (uTrail > 0.001) col = max(col, texture2D(tPrev, vUv).rgb * uTrail);
  col += (h21(uv * uRes + fract(uTime) * 91.7) - 0.5) * 0.22 * uGrain;
  col *= 1.0 - uVig * smoothstep(0.15, 0.85, r2 * 1.6);
  col = mix(col, vec3(1.0), uFlash);
  col *= 1.0 - uDim;
  gl_FragColor = vec4(col, 1.0);
}`;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const POST_DEFAULT = () => ({ aberration: 0, wow: 0, lofi: 0, grain: 0.04, vignette: 0.25, trail: 0, flash: 0, dim: 0, zoom: 0, tilt: 0, split: 0, sat: 1, scrim: 0 });

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    // the scene renders linear into a half-float target; this pass converts to display values itself and writes them
    // straight out (it includes no colour-space chunk), so the feedback buffers hold display values too
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
    this.rtA = new THREE.WebGLRenderTarget(4, 4);
    this.rtB = new THREE.WebGLRenderTarget(4, 4);
    this.u = { tScene: { value: this.rtScene.texture }, tPrev: { value: this.rtA.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
      uAberr: { value: 0 }, uWow: { value: 0 }, uLofi: { value: 0 }, uGrain: { value: 0 }, uVig: { value: 0 }, uTrail: { value: 0 }, uFlash: { value: 0 },
      uDim: { value: 0 }, uZoom: { value: 0 }, uTilt: { value: 0 }, uSplit: { value: 0 }, uSat: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }' });
    this.scrim = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.hadTrail = false;
  }
  resize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rtScene.setSize(s.x, s.y); this.rtA.setSize(s.x, s.y); this.rtB.setSize(s.x, s.y);
    this.u.uRes.value.copy(s);
  }
  render(scene, camera, p, time, overlay = null) {
    const r = this.renderer, u = this.u;
    r.setRenderTarget(this.rtScene);
    if (overlay && overlay.length) {
      // two layers: the world, then the text drawn over it with a fresh depth buffer (text carried with the camera
      // must never be hidden behind the world it is flying through)
      const vis = overlay.map(o => o.visible), others = scene.children.filter(c => !overlay.includes(c)), ov = others.map(o => o.visible);
      overlay.forEach(o => { o.visible = false; });
      r.render(scene, camera);
      overlay.forEach((o, i) => { o.visible = vis[i]; });
      others.forEach(o => { o.visible = false; });
      const bg = scene.background, ac = r.autoClear;
      scene.background = null; r.autoClear = false;
      if (p.scrim > 0.001) { this.scrim.opacity = Math.min(1, p.scrim); this.quad.material = this.scrim; r.render(this.qscene, this.qcam); }
      r.clearDepth();
      r.render(scene, camera);
      scene.background = bg; r.autoClear = ac;
      others.forEach((o, i) => { o.visible = ov[i]; });
    } else r.render(scene, camera);
    u.uTime.value = time; u.uAberr.value = p.aberration; u.uWow.value = p.wow; u.uLofi.value = p.lofi; u.uGrain.value = p.grain; u.uVig.value = p.vignette;
    u.uFlash.value = p.flash; u.uDim.value = p.dim; u.uZoom.value = p.zoom; u.uTilt.value = p.tilt; u.uSplit.value = p.split; u.uSat.value = p.sat;
    const trail = Math.min(0.97, Math.max(0, p.trail));
    u.uTrail.value = this.hadTrail ? trail : 0;
    this.quad.material = this.mat;
    if (trail > 0.001) {
      u.tPrev.value = this.rtA.texture;
      r.setRenderTarget(this.rtB); r.render(this.qscene, this.qcam);
      this.copy.uniforms.t.value = this.rtB.texture;
      this.quad.material = this.copy;
      r.setRenderTarget(null); r.render(this.qscene, this.qcam);
      [this.rtA, this.rtB] = [this.rtB, this.rtA];
      this.hadTrail = true;
    } else {
      r.setRenderTarget(null); r.render(this.qscene, this.qcam);
      this.hadTrail = false;
    }
  }
}

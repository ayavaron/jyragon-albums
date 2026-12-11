// Scene runner: which song scene is on at time t, plus the camera rig.
//
// A song module (src/scenes/songN.js) exports:
//   { stretches: ['nameForIntro', 'nameForGap1', ..., 'nameForOutro'],   // one per album stretch, in order
//                                                                          // (null = leave that stretch to the score layers)
//     score: [{scene: 'name', from: {beat: 32}, to: {beat: 96}}, ...],     // section layers: run BEHIND the lyrics over any range
//                                                                          // (from/to: {beat}, {bar}, {t: seconds} or {line: 'text prefix'}); may overlap
//     turn: 'name',            // optional: runs behind the lyrics during the song's Turn (moments.turn)
//     bed: 'name',             // optional: runs the whole song, behind everything
//     moments: {...},          // the song's Turn range, small / almost lines, hero and dragon words (see src/lyrics.js)
//     shaders: {signature, set: [...], extra: [...]},                      // the song's shader set (any id of dev/SHADERS.md)
//     shade(t, ctx) {},        // the shader score: animates shader params and the lens every frame (see src/looks.js, src/post.js)
//     motif: ctx => Object3D,  // the song's signature object (song 9 gathers them all)
//     scenes: { name: (ctx, span) => ({ group, update(t, info), dispose?() }) } }
// span = {t0, t1, kind, index}; kind is 'intro' | 'gap' | 'outro' (stretches, in front), 'score', 'turn' or 'bed' (behind the lyrics). info = {t, t0, t1, k: t - t0, u: 0..1 through the span,
//   in: 0..1 over the first 0.8 s, out: 0..1 over POST seconds after t1 (the hand-off back to the lyrics)}.
// update() must be a pure function of t (seeking jumps anywhere, backwards too).
import * as THREE from 'three';
import { clamp } from './util.js';

const BACK = new Set(['turn', 'bed', 'score']);
export const POST = 1.0;   // seconds a stretch scene keeps running after the lyrics return

export class CamRig {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 0.4, 12);
    this.target = new THREE.Vector3();
    this.fov = 40;
    this.rate = 3;
    this.look = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);      // which way is up for the camera (the mansion turns it); reset to +y every frame
    this.snap = true;
  }
  want(pos, target, fov = 40, rate = 3, up = null) { this.pos.copy(pos); this.target.copy(target); this.fov = fov; this.rate = rate; if (up) this.up.copy(up); }
  cut() { this.snap = true; }
  update(dt) {
    const c = this.camera;
    const k = this.snap ? 1 : 1 - Math.exp(-this.rate * dt);
    c.position.lerp(this.pos, k);
    this.look.lerp(this.target, k);
    c.fov += (this.fov - c.fov) * k;
    c.updateProjectionMatrix();
    c.up.lerp(this.up, k).normalize();
    c.lookAt(this.look);
    this.snap = false;
  }
}

export class Stage {
  constructor(ctx) {
    this.ctx = ctx;
    this.live = new Map();         // key -> {inst, span}
  }

  // resolve(a) turns a moment ({beat}, {bar}, {t}, {line}) into seconds
  setSong(song, module, turnRange, resolve) {
    this.clear();
    this.song = song;
    this.mod = module;
    this.spans = song.stretches.map((s, index) => ({ ...s, index, name: module.stretches ? module.stretches[index] : module.fallback }));
    if (module.stretches && module.stretches.length !== song.stretches.length)
      console.warn(`${song.title}: module has ${module.stretches.length} stretch scenes, album has ${song.stretches.length}`);
    this.turn = turnRange && module.turn ? { t0: turnRange[0], t1: turnRange[1], kind: 'turn', name: module.turn, index: -1 } : null;
    this.score = (module.score || []).map((e, index) => ({ t0: resolve(e.from), t1: resolve(e.to), kind: 'score', name: e.scene, index: 1000 + index }))
      .filter(e => { const ok = typeof e.t0 === 'number' && typeof e.t1 === 'number' && e.t1 > e.t0; if (!ok) console.warn(`${song.title}: bad score range for`, e.name); return ok; });
    this.bed = module.bed ? { t0: 0, t1: song.duration, kind: 'bed', name: module.bed, index: -2 } : null;
  }

  clear() {
    for (const key of [...this.live.keys()]) this.kill(key);
  }

  kill(key) {
    const e = this.live.get(key);
    if (!e) return;
    try { e.inst.dispose?.(); } catch (err) { console.error(err); }
    this.ctx.root.remove(e.inst.group);
    e.inst.group.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    this.live.delete(key);
  }

  // the spans that should be running at t
  activeSpans(t) {
    const out = [];
    if (this.bed) out.push(this.bed);
    for (const s of this.score) if (t >= s.t0 && t < s.t1 + POST) out.push(s);
    for (const s of this.spans) if (s.name && t >= s.t0 && t < s.t1 + POST) out.push(s);
    if (this.turn && t >= this.turn.t0 && t < this.turn.t1 + POST) out.push(this.turn);
    return out;
  }

  // the stretch (not turn/bed) running at t, for labels
  current(t) { return this.spans.find(s => t >= s.t0 && t < s.t1) || null; }

  update(t) {
    const want = this.activeSpans(t);
    // a stretch past its end is handing back to the lyrics: the player gives the camera back to them
    this.handingBack = want.some(s => !BACK.has(s.kind) && t >= s.t1);
    this.front = want.some(s => !BACK.has(s.kind) && t < s.t1);       // a stretch scene owns the stage right now
    this.frontK = 0;                                                    // the same, 0..1 with soft edges
    for (const s of want) if (!BACK.has(s.kind) && s.name) this.frontK = Math.max(this.frontK, clamp((t - s.t0) / 0.5) * (1 - clamp((t - s.t1) / 0.5)));
    const keys = new Set(want.map(s => s.kind + ':' + s.index));
    for (const key of [...this.live.keys()]) if (!keys.has(key)) this.kill(key);
    for (const s of want) {
      const key = s.kind + ':' + s.index;
      let e = this.live.get(key);
      if (!e) {
        const make = this.mod.scenes?.[s.name];
        if (!make) { console.warn('no scene', s.name); this.live.set(key, { inst: { group: new THREE.Group(), update() {} }, span: s }); continue; }
        const inst = make(this.ctx, s);
        this.ctx.root.add(inst.group);
        e = { inst, span: s };
        this.live.set(key, e);
      }
      const dur = Math.max(0.001, s.t1 - s.t0);
      const info = {
        t, t0: s.t0, t1: s.t1, k: t - s.t0, dur, u: clamp((t - s.t0) / dur),
        in: clamp((t - s.t0) / 0.8), out: clamp((t - s.t1) / POST), span: s,
      };
      try { e.inst.update(t, info); } catch (err) { console.error(s.name, err); }
      // safety net: whatever a stretch leaves behind (floors, seas, walls) is gone 0.4 s into the hand-off,
      // so it can never cover the returning lyrics. (Turn and bed layers run under the lyrics on purpose.)
      if (!BACK.has(s.kind)) e.inst.group.visible = info.out < 0.4;
    }
  }
}

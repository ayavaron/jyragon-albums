// The 3D lyric stage. Every frame is a pure function of song time t, so seeking works anywhere.
//
// Each line has a mode, and each mode looks and moves unmistakably differently:
//   verse  telling:    lower third, left-aligned, thin letters typed in place, one plain look per word, slides off left
//   pre    building:   the line before a chorus climbs like a staircase, each word higher and bigger, trembling more
//   hook   shouting:   centre, huge, thick blocky stacks; words slam in from behind the camera, ripple-flip, pump on kicks, blow out past you
//   turn   strange:    words scattered in depth, wide-tracked letters unfold slowly and drift on their own orbits
//   small  confessing: the vulnerable lines; lowercase, small, close, one plain material, no flips; the page goes quiet
// Held words (long notes) stay and keep changing while they sound: they grow, spread, wave, float forward and
// sweep through the song's shaders letter by letter on every half-beat; they linger after their line has gone.
// Hero words (the song's self-reliance word) take the centre, huge, in the signature shader.
// Dragon words dim the light while they are sung.
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { clamp, lerp, smooth, easeOut, easeIn, backOut, hash, rng } from './util.js';
import { geo, inst } from './kit.js';

const FLIP = 0.2;            // seconds for one card-turn
const RIPPLE_STEP = 0.022;   // seconds per letter of distance for the ripple
const EXIT = 1.0;            // longest time a line takes to leave (per mode: EXITS)
const EXITS = { verse: 0.5, pre: 0.4, hook: 0.35, turn: 1.0, small: 0.8 };
const HELD = 0.85;           // a word sung this long or longer is a held word
const CAM_DIST = 12, FOV = 40;

// per-mode look: base size, letter thickness (z scale), arrival time, stagger per letter
const MODE = {
  verse: { size: 0.82, depth: 0.45, arrive: 0.12, stagger: 0.018 },
  pre:   { size: 0.95, depth: 0.8, arrive: 0.25, stagger: 0.02 },
  hook:  { size: 1.7, depth: 1.6, arrive: 0.3, stagger: 0.012 },
  turn:  { size: 0.9, depth: 0.9, arrive: 0.75, stagger: 0.06 },
  small: { size: 0.56, depth: 0.6, arrive: 0.45, stagger: 0.045 },
};

const norm = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z' ]/g, '').replace(/\s+/g, ' ').trim();
const bare = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z']/g, '');

export class Lyrics {
  constructor({ scene, looks, font }) {
    this.scene = scene;
    this.looks = looks;
    this.font = font;
    this.glyphs = new Map();
    this.lines = new Map();
    this.root = new THREE.Group();
    this.root.name = 'lyrics';
    scene.add(this.root);
    this.aspect = 16 / 9;
    // outputs read by the player each frame
    this.bgId = null; this.quiet = 0; this.dim = 1; this.lightOverride = null; this.word = -1; this.line = -1; this.mode = 'verse'; this.held = 0;
  }

  glyph(ch) {
    if (this.glyphs.has(ch)) return this.glyphs.get(ch);
    const data = this.font.data.glyphs[ch] || this.font.data.glyphs['?'];
    const adv = data.ha / this.font.data.resolution;
    let geom = null;
    if (ch.trim()) {
      geom = new TextGeometry(ch, { font: this.font, size: 1, depth: 0.32, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.022, bevelSegments: 1 });
      geom.translate(-adv / 2, -0.36, -0.16);          // pivot at the letter's middle
      geom.computeVertexNormals();
    }
    const g = { geom, adv };
    this.glyphs.set(ch, g);
    return g;
  }

  visibleWidth() { return 2 * CAM_DIST * Math.tan(FOV / 2 * Math.PI / 180) * this.aspect; }
  visibleHeight() { return 2 * CAM_DIST * Math.tan(FOV / 2 * Math.PI / 180); }

  setSong(song, moment, songIndex, turn) {
    for (const k of [...this.lines.keys()]) this.drop(k);
    this.song = song;
    const words = song.words, lines = song.lines;
    const small = (moment.small || []).map(norm);
    const hero = new Set((moment.hero || []).map(bare));
    const dragon = new Set((moment.dragon || []).map(bare));
    const count = new Map();
    for (const ln of lines) count.set(norm(ln.text), (count.get(norm(ln.text)) || 0) + 1);
    const seq = this.looks.sequence(words.length, 1000 + songIndex * 77);
    this.wordInfo = words.map((w, i) => ({
      shader: seq[i], hero: hero.has(bare(w.text)), dragon: dragon.has(bare(w.text)),
      fast: (w.end - w.t) < 0.26, held: (w.end - w.t) >= HELD, sweep: Math.floor(hash(i * 3.7) * 97),
    }));
    for (const w of this.wordInfo) if (w.hero) w.shader = this.looks.signature;
    const modes = lines.map(ln => {
      const n = norm(ln.text);
      return small.some(p => n.startsWith(p)) ? 'small'
        : (turn && ln.t >= turn[0] - 0.01 && ln.t < turn[1]) ? 'turn'
          : count.get(n) > 1 ? 'hook' : 'verse';
    });
    // the (up to) two verse lines right before a chorus begins are the build
    for (let L = 1; L < lines.length; L++) {
      if (modes[L] !== 'hook' || modes[L - 1] === 'hook') continue;
      for (const P of [L - 1, L - 2]) if (P >= 0 && modes[P] === 'verse' && !song.stretches.some(s => s.before === P + 1)) modes[P] = 'pre'; else break;
    }
    this.lineInfo = lines.map((ln, L) => {
      const st = song.stretches.find(s => s.before === L + 1);
      const next = lines[L + 1];
      let te, burst = false;
      if (st) { te = st.t0 + 0.35; burst = true; }
      else if (next && next.t - ln.end < 3) te = next.t - 0.02;
      else te = ln.end + 1.5;
      // held words keep the line on screen until they finish
      let until = te;
      for (let w = ln.w0; w <= ln.w1; w++) if (this.wordInfo[w].held) until = Math.max(until, words[w].end + 0.15);
      return { mode: modes[L], te, burst, until };
    });
  }

  drop(L) {
    const o = this.lines.get(L);
    if (!o) return;
    this.root.remove(o.group);
    this.lines.delete(L);
  }

  build(L) {
    const ln = this.song.lines[L], info = this.lineInfo[L], mode = info.mode, M = MODE[mode];
    const group = new THREE.Group();
    const ws = [];
    for (let w = ln.w0; w <= ln.w1; w++) {
      const text = mode === 'small' ? this.song.words[w].text.toLowerCase() : mode === 'hook' ? this.song.words[w].text.toUpperCase() : this.song.words[w].text;
      const track = mode === 'turn' ? 1.3 : 1;
      const f = mode === 'pre' ? 1 + 0.5 * (w - ln.w0) / Math.max(1, ln.w1 - ln.w0) : 1;   // build: each word a size up (to 1.5x), with room made for it
      const chars = [...text].map(c => { const g = this.glyph(c); return { c, geom: g.geom, adv: g.adv * track * f }; });
      ws.push({ w, f, chars, width: chars.reduce((a, c) => a + c.adv, 0) });
    }
    const space = this.glyph(' ').adv * (mode === 'turn' ? 2 : 1);
    const rowWidth = r => r.reduce((a, x) => a + x.width, 0) + space * (r.length - 1);
    const VW = this.visibleWidth(), VH = this.visibleHeight();
    // rows: greedy wrap to the mode's measure
    const measure = mode === 'hook' ? VW * 0.6 : mode === 'small' ? VW * 0.7 : VW * 0.84;
    const wrap = maxU => {
      const rows = [[]];
      for (const wd of ws) { const r = rows[rows.length - 1]; if (r.length && rowWidth([...r, wd]) > maxU) rows.push([wd]); else r.push(wd); }
      return rows;
    };
    let S, rows;
    if (mode === 'hook') {
      S = M.size; rows = wrap(measure / S);
      S = Math.min(M.size, measure / Math.max(...rows.map(rowWidth)), VH * 0.8 / (rows.length * 1.15));
    } else if (mode === 'turn') {
      S = M.size; rows = [ws];
    } else {
      S = Math.min(M.size, measure / rowWidth(ws)); rows = [ws];
      if (S < M.size * 0.7 && ws.length >= 4) { rows = wrap(rowWidth(ws) / 2 + space); S = Math.min(M.size, measure / Math.max(...rows.map(rowWidth))); }
      if (mode === 'pre') { const n = Math.max(...rows.map(r => r.length)); S = Math.min(S, VH * 0.7 / (rows.length * (1.4 + 0.3 * (n - 1)))); }
    }
    group.scale.setScalar(S);
    const R = rng(L * 31 + 7);
    const letters = [];
    let li = 0, wi = 0;
    const nW = ws.length;
    const maxLen = Math.max(...rows.map(r => r.length));
    rows.forEach((row, r) => {
      const rw = rowWidth(row);
      let ri = 0;
      // verse is left-aligned in the lower third; everything else is centred
      let x = mode === 'verse' ? -measure / 2 / S : -rw / 2;
      const rowH = mode === 'hook' ? 1.15 : mode === 'pre' ? 1.4 + 0.3 * (maxLen - 1) : 1.24;
      const y = ((rows.length - 1) / 2 - r) * rowH;
      for (const wd of row) {
        const winfo = this.wordInfo[wd.w];
        const first = li;
        // the word's own centre (for held-word spreading and turn-mode orbits)
        const wx = x + wd.width / 2;
        // turn: every word gets its own place in depth
        const scatter = mode === 'turn'
          ? new THREE.Vector3((R() - 0.5) * VW * 0.55 / S - wx, (R() - 0.5) * VH * 0.5 / S, (R() - 0.7) * 6 / S)
          : new THREE.Vector3();
        // pre: a staircase, each word a step higher and bigger
        const step = mode === 'pre' ? ri - (row.length - 1) / 2 : 0;
        const boost = wd.f;
        const heroS = Math.min(3.0, VW * 0.6 / wd.width) / S;
        let hx = -wd.width / 2;
        for (const ch of wd.chars) {
          if (ch.geom) {
            const mesh = this.looks.mesh(ch.geom, winfo.shader);
            const home = new THREE.Vector3(x + ch.adv / 2, y + step * 0.3, 0).add(scatter);
            const heroHome = new THREE.Vector3((hx + ch.adv / 2) * heroS, -0.1 * heroS, 2.2 / S);
            letters.push({ mesh, adv: ch.adv, w: wd.w, li, first, wi, home, heroHome, heroS, boost, dx: x + ch.adv / 2 - wx, seed: hash(L * 131 + li * 17.3), j: li - first });
            group.add(mesh);
          }
          x += ch.adv; hx += ch.adv; li++;
        }
        x += space; li++; wi++; ri++;
      }
    });
    const firstLi = new Map();
    for (const l of letters) if (!firstLi.has(l.w)) firstLi.set(l.w, l.first);
    const o = { group, letters, firstLi, S, nW, VW };
    this.buildFx(o, L, mode);
    this.root.add(group);
    this.lines.set(L, o);
    return o;
  }

  // which shader a letter shows at t, and its card-turn angle (ripple flips in the chorus)
  letterLook(o, l, t, mode, style, cur) {
    const W = this.song.words, I = this.wordInfo;
    if (mode === 'small') return [this.looks.smallId, 0];
    if (I[l.w].hero) return [I[l.w].shader, 0];
    const ts = style.timeScale;
    let curId = I[l.w].shader, curR = W[l.w].t - 0.06, prevId = curId;
    const ripple = style.ripple ?? (mode === 'hook');
    if (ripple) {
      const ln = this.song.lines[W[l.w].line];
      for (let u = l.w + 1; u <= Math.min(cur, ln.w1); u++) {
        if (I[u].hero) continue;
        const d = Math.abs(l.li - o.firstLi.get(u));
        if (I[u].fast && d > 7) continue;
        const r = W[u].t + d * RIPPLE_STEP * ts;
        if (r <= t && r >= curR) { prevId = curId; curId = I[u].shader; curR = r; }
      }
    }
    const p = (t - curR) / (FLIP * ts);
    if (curId === prevId || p >= 1 || p < 0) return [curId, 0];
    return p < 0.5 ? [prevId, p * Math.PI] : [curId, -(1 - p) * Math.PI];
  }

  // a held word sweeps through the set letter by letter, once per half-beat: [id, turn] or null
  heldLook(l, t, beat) {
    const w = this.song.words[l.w], I = this.wordInfo[l.w];
    const half = beat.spb / 2;
    const x = (t - w.t - 0.12 - l.j * 0.035) / half;
    if (x < 1) return null;
    const n = Math.floor(x), since = (x - n) * half;
    const id = this.looks.at(I.sweep + n), prev = this.looks.at(I.sweep + n - 1);
    if (since >= FLIP) return [id, 0];
    const p = since / FLIP;
    return p < 0.5 ? [n === 1 ? I.shader : prev, p * Math.PI] : [id, -(1 - p) * Math.PI];
  }

  // ---------------------------------------------------------------- juice that belongs to a line
  // hook: sparks and a shockwave ring as each word lands; verse: a typewriter caret blinking on the beat;
  // pre: speed lines rushing faster as the chorus nears; held words: a breathing halo behind the word.
  buildFx(o, L, mode) {
    const ln = this.song.lines[L], fx = {};
    const words = new Map();
    for (const l of o.letters) {
      const e = words.get(l.w) || { w: l.w, x0: Infinity, x1: -Infinity, y: l.home.y, z: l.home.z };
      e.x0 = Math.min(e.x0, l.home.x - l.adv / 2); e.x1 = Math.max(e.x1, l.home.x + l.adv / 2);
      words.set(l.w, e);
    }
    fx.words = [...words.values()].map(e => ({ ...e, cx: (e.x0 + e.x1) / 2, width: e.x1 - e.x0 }));
    if (mode === 'hook') {
      fx.sparks = inst(geo.cone(0.12, 0.7, 4), this.looks.basic('#fff1c9'), fx.words.length * 12);
      fx.rings = inst(geo.torus(1, 0.025, 48, 6), this.looks.basic('#ffffff'), fx.words.length);
      o.group.add(fx.sparks, fx.rings);
    } else if (mode === 'verse') {
      fx.caret = new THREE.Mesh(geo.box(0.09, 0.95, 0.12), this.looks.basic('#f4f1ea'));
      o.group.add(fx.caret);
    } else if (mode === 'pre') {
      fx.speed = inst(geo.box(0.03, 1, 0.03), this.looks.basic('#e9e6ff'), 30);
      o.group.add(fx.speed);
    }
    const held = fx.words.filter(e => this.wordInfo[e.w].held && !this.wordInfo[e.w].hero && mode !== 'small');
    if (held.length) {
      fx.halos = held.map(e => { const m = new THREE.Mesh(geo.torus(1, 0.035, 64, 6), this.looks.basic('#fff8e6')); o.group.add(m); return { m, e }; });
    }
    o.fx = fx;
    void ln;
  }

  updateFx(o, L, t, mode, info, beat, ts, M, heroH) {
    const fx = o.fx, W = this.song.words;
    if (!fx) return;
    const gone = t > info.te || heroH > 0.3;
    if (fx.sparks) {
      fx.words.forEach((e, k) => {
        const d = t - (W[e.w].t - 0.06 + M.arrive * ts);
        const live = !gone && d >= 0 && d < 0.55;
        for (let i = 0; i < 12; i++) {
          const n = k * 12 + i;
          if (!live) { fx.sparks.hide(n); continue; }
          const a = i / 12 * Math.PI * 2 + hash(e.w * 1.7) * 6.28, r = (1 - Math.exp(-d * 7)) * (1.1 + e.width * 0.35) * (0.7 + 0.6 * hash(e.w + i * 3.3));
          const s = 1 - d / 0.55;
          fx.sparks.put(n, e.cx + Math.cos(a) * r * 1.15, e.y + Math.sin(a) * r * 0.75, e.z + 0.3, 0, 0, a - Math.PI / 2, s);
        }
        if (!live || d > 0.3) fx.rings.hide(k);
        else { const R = e.width * 0.5 + d * 3.2, s = 1 - Math.pow(d / 0.3, 2); fx.rings.put(k, e.cx, e.y, e.z - 0.2, 0, 0, 0, R, R * 0.5, Math.max(0.001, s)); }
      });
      fx.sparks.done(); fx.rings.done();
    }
    if (fx.caret) {
      // after the last letter that has landed; solid while typing, blinking on the half-beat while waiting
      let last = null, lastAt = -Infinity;
      for (const l of o.letters) {
        const at = W[l.w].t - 0.06 + l.j * M.stagger * ts;
        if (at <= t && (!last || l.li > last.li)) { last = l; lastAt = Math.max(lastAt, at); }
      }
      const typing = t - lastAt < 0.3, blink = Math.floor(beat.beat(t) * 2) % 2 === 0;
      fx.caret.visible = !!last && !gone && (typing || blink);
      if (last) fx.caret.position.set(last.home.x + last.adv / 2 + 0.12, last.home.y, 0.05);
    }
    if (fx.speed) {
      const ln = this.song.lines[L], k = clamp((t - ln.t) / Math.max(0.5, ln.end - ln.t));
      const xs = o.letters.map(l => l.home.x), x0 = Math.min(...xs) - 1.5, x1 = Math.max(...xs) + 1.5;
      const speed = 3 + 16 * k * k, len = 0.4 + 2.6 * k;
      for (let i = 0; i < 30; i++) {
        if (gone || t < ln.t - 0.1) { fx.speed.hide(i); continue; }
        const y = (((hash(i * 7.1) * 12 - t * speed) % 12) + 12) % 12 - 6;
        fx.speed.put(i, lerp(x0, x1, hash(i * 1.37)), y, -0.8 - hash(i * 2.9) * 2, 0, 0, 0, 1, len, 1);
      }
      fx.speed.done();
    }
    if (fx.halos) {
      for (const { m, e } of fx.halos) {
        const w = W[e.w];
        const h = smooth(w.t + 0.12, w.t + 0.4, t) * (1 - smooth(w.end, w.end + 0.35, t));
        const k = clamp((t - w.t) / (w.end - w.t));
        m.visible = h > 0.01;
        const R = (e.width * 0.62 + 0.4 * k) * (1 + 0.08 * beat.env('kick', t, 0.15));
        m.position.set(e.cx, e.y + (t > info.te ? (t - info.te) * 1.1 : 0), e.z - 0.5 + 1.6 * k * h);
        m.rotation.set(Math.sin(t * 1.3) * 0.35, Math.cos(t * 1.1) * 0.35, t * 1.2);
        m.scale.set(R * h, R * 0.55 * h, Math.max(0.001, h));
      }
    }
  }

  update(t, style, beat) {
    const song = this.song;
    if (!song) return;
    const W = song.words, LN = song.lines, I = this.wordInfo;
    let cur = -1;
    { let lo = 0, hi = W.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (W[m].t - 0.06 <= t) { cur = m; lo = m + 1; } else hi = m - 1; } }
    this.word = cur;
    this.line = cur >= 0 ? W[cur].line : -1;
    const want = new Set();
    for (let L = Math.max(0, this.line - 3); L <= Math.min(LN.length - 1, this.line + 1); L++) {
      if (t >= LN[L].t - 0.1 && t < this.lineInfo[L].until + EXIT) want.add(L);
    }
    for (const L of [...this.lines.keys()]) if (!want.has(L)) this.drop(L);
    this.quiet = 0; this.dim = 1; this.lightOverride = null; this.bgId = null; this.held = 0;
    this.mode = this.line >= 0 ? this.lineInfo[this.line].mode : 'verse';
    this.root.visible = !style.hidden;
    const ts = style.timeScale;
    const VH = this.visibleHeight();
    const kick = beat.env('kick', t, 0.12), hat = beat.env('hat', t, 0.08);
    for (const L of want) {
      const o = this.lines.get(L) || this.build(L);
      const info = this.lineInfo[L], mode = info.mode, M = MODE[mode];
      if (mode === 'small') this.quiet = Math.max(this.quiet, smooth(LN[L].t - 0.9, LN[L].t - 0.1, t) * (1 - smooth(info.te - 0.2, info.te + 0.5, t)));
      let heroH = 0;
      for (let w = LN[L].w0; w <= LN[L].w1; w++) {
        if (!I[w].hero) continue;
        const h = smooth(W[w].t - 0.14, W[w].t + 0.04, t) * (1 - smooth(W[w].end + 0.25, W[w].end + 0.6, t));
        if (h > heroH) heroH = h;
        if (h > 0.01) this.lightOverride = new THREE.Vector3(lerp(-9, 9, clamp((t - W[w].t) / (W[w].end - W[w].t + 0.5))), 3.5, 7);
      }
      // where each mode sits on screen
      const place = { verse: [0, -VH * 0.3, 0], pre: [0, -0.2, 0.5], hook: [0, 0.2, 0], turn: [0, 0.3, -1], small: [0, -0.25, 2.2] }[mode];
      o.group.position.set(style.offset.x + place[0], style.offset.y + place[1], style.offset.z + place[2]);
      o.group.scale.setScalar(o.S * style.size * (mode === 'hook' ? 1 + 0.05 * kick : 1));
      o.group.rotation.set(mode === 'hook' ? -0.08 : 0, mode === 'hook' ? (L % 2 ? 0.2 : -0.2) * (1 - heroH) : mode === 'pre' ? -0.12 : 0, 0);
      const lineK = clamp((t - LN[L].t) / Math.max(0.5, LN[L].end - LN[L].t));     // progress through the line
      for (const l of o.letters) {
        const w = W[l.w], m = l.mesh, wi = I[l.w];
        const a = w.t - 0.06 + l.j * M.stagger * ts;
        const p = (t - a) / (M.arrive * ts);
        // held words leave later than the rest of their line
        const leaveAt = wi.held ? Math.max(info.te, w.end + 0.15) : info.te;
        const exitK = clamp((t - leaveAt) / (info.burst ? 0.7 : EXITS[mode]));
        if (p <= 0 || exitK >= 1) { m.visible = false; continue; }
        m.visible = true;
        const sing = smooth(w.t - 0.03, w.t + 0.06, t) * (1 - smooth(w.end, w.end + 0.3, t));
        let sc = 1, sz = M.depth, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1;
        const landed = t - (a + M.arrive * ts);       // seconds since this letter landed (negative while in flight)
        m.position.copy(l.home);
        // ---- arrival and life, per mode
        if (mode === 'verse') {                       // typed: a quick drop into place, no turn
          const e = easeOut(p);
          sc = Math.max(0.001, Math.min(1, p * 3));
          m.position.y -= (1 - e) * 0.25;
          m.position.z += 0.15 * sing;
          if (landed > 0) { const im = Math.exp(-landed * 16); sy *= 1 - 0.2 * im; sx *= 1 + 0.14 * im; }   // a typed key lands
        } else if (mode === 'pre') {                  // rising from below, trembling more as the chorus nears
          const e = backOut(p, 1.2);
          sc = Math.min(e, 1.1) * l.boost * (1 + 0.08 * sing);
          m.position.y -= (1 - clamp(e)) * 1.4;
          const q = Math.floor(t * 22), amp = 0.02 + 0.09 * lineK * (l.wi + 1) / o.nW;
          m.position.x += (hash(q * 3.1 + l.li) - 0.5) * amp;
          m.position.y += (hash(q * 7.7 + l.li) - 0.5) * amp;
          if (landed > 0) { const im = Math.exp(-landed * 10) * Math.cos(landed * 24); sy *= 1 + 0.25 * im; sx *= 1 - 0.12 * im; }   // springs up off each step
        } else if (mode === 'hook') {                 // slammed in from behind the camera, pumping on the kick
          const e = easeOut(p);
          m.position.z += (1 - e) * 5.5 / o.S;           // from about halfway to the camera, never through it
          sc = lerp(1.5, 1, e) * (1 + 0.1 * sing);
          rz = (l.seed - 0.5) * 0.7 * (1 - e);
          m.position.y += hat * 0.06 * (l.li % 2 ? 1 : -1);
          sz = M.depth * (1 + 0.5 * kick);
          // juice: stretched long in flight, squashed flat on impact, springing back
          if (landed < 0) sz *= 1 + 1.6 * (1 - e);
          else { const im = Math.exp(-landed * 12) * Math.cos(landed * 30); sy *= 1 - 0.32 * im; sx *= 1 + 0.22 * im; }
        } else if (mode === 'turn') {                 // unfolding slowly, each word on its own orbit
          const e = easeOut(p);
          sc = 1;
          sz = M.depth;
          const spin = Math.sin(t * 0.35 * ts + l.wi * 1.9) * 0.8;
          m.position.x += l.dx * (Math.cos(spin) - 1);
          m.position.z += -l.dx * Math.sin(spin);
          m.position.y += Math.sin(t * 0.6 / ts + l.wi * 1.7) * 0.35;
          ry += spin;
          m.scale.set(1, 1, 1);
          sc = Math.max(0.001, e);
          rx = (1 - e) * Math.PI / 2;               // unfolds from lying flat
        } else {                                      // small: quiet, plain
          const e = easeOut(p);
          sc = e * (1 + 0.04 * sing);
          m.position.y -= (1 - e) * 0.3;
        }
        // ---- held words: grow, spread, wave, float forward, sweep through the set
        let held = 0;
        if (wi.held && !wi.hero) {
          held = smooth(w.t + 0.12, w.t + 0.4, t) * (1 - smooth(w.end, w.end + 0.35, t));
          const k = clamp((t - w.t) / (w.end - w.t));
          const g = mode === 'small' ? 0.3 : 1;
          sc *= 1 + 0.45 * k * held * g;
          m.position.x += l.dx * 0.25 * k * held * g;
          m.position.y += Math.sin(t * 5.5 - l.j * 0.8) * 0.2 * held * g;
          m.position.z += 1.6 * k * held * g;
          rz += Math.sin(t * 3 - l.j) * 0.12 * held * g;
          // lingering after its line has gone: drift up and out of the next line's way
          if (t > info.te) m.position.y += (t - info.te) * 1.1;
          if (held > 0.05) this.held = Math.max(this.held, held);
        }
        // ---- hero: the word takes the centre; the rest of the line gets out of the way
        if (wi.hero && heroH > 0) { m.position.lerp(l.heroHome, heroH); sc *= lerp(1, l.heroS, heroH); rx *= 1 - heroH; ry *= 1 - heroH; rz *= 1 - heroH; }
        else if (heroH > 0) sc *= 1 - heroH;
        if (style.jitter > 0) {
          const q = Math.floor(t * 14);
          m.position.x += (hash(q * 3.1 + l.li) - 0.5) * style.jitter;
          m.position.y += (hash(q * 7.7 + l.li) - 0.5) * style.jitter * 0.6;
        }
        // ---- look: held sweep, else ripple / own shader
        let look = held > 0.3 && mode !== 'small' ? this.heldLook(l, t, beat) : null;
        if (!look) look = this.letterLook(o, l, t, mode, style, cur);
        this.looks.setShader(m, style.shaderOverride || look[0]);
        ry += look[1];
        // ---- leaving, per mode
        if (exitK > 0) {
          if (info.burst) {
            const k = easeOut(exitK), d = l.seed * Math.PI * 2;
            m.position.x += Math.cos(d) * 9 * k; m.position.y += Math.sin(d) * 6 * k; m.position.z += (hash(l.seed * 9) - 0.3) * 8 * k;
            rx += k * 4 * (l.seed - 0.5); rz += k * 3 * (hash(l.seed * 3) - 0.5);
            sc *= 1 - easeIn(exitK);
          } else if (mode === 'verse') {              // slides off to the left, letter by letter
            const k = easeIn(clamp(exitK * 1.4 - l.li * 0.01));
            m.position.x -= k * o.VW / o.S;
            sc *= 1 - k * 0.6;
          } else if (mode === 'pre') {                // shoots upward into the chorus
            const k = easeIn(exitK);
            m.position.y += k * 9;
            sc *= 1 - k * 0.5;
          } else if (mode === 'hook') {               // blows out past the camera
            const k = easeIn(exitK);
            m.position.z += k * 13;
            m.position.x += (l.home.x) * k * 0.6;
            sc *= 1 + k;
          } else if (mode === 'turn') {               // drifts away into the dark
            const k = easeOut(exitK);
            m.position.z -= k * 12;
            m.position.y += k * 1.5;
            sc *= 1 - k * 0.7;
          } else {                                    // small: back and up, gently
            const k = easeOut(exitK);
            m.position.z -= k * 4; m.position.y += k * 1.5;
            sc *= 1 - k * 0.5;
          }
          if (exitK > 0.7) sc *= 1 - (exitK - 0.7) / 0.3;
        }
        m.rotation.set(rx, ry, rz);
        const s = Math.max(0.001, sc);
        m.scale.set(Math.max(0.001, s * sx), Math.max(0.001, s * sy), Math.max(0.001, s * sz));
      }
      this.updateFx(o, L, t, mode, info, beat, ts, M, heroH);
    }
    for (let w = Math.max(0, cur - 3); w <= cur; w++) {
      if (w < 0 || !I[w].dragon) continue;
      const env = smooth(W[w].t - 0.06, W[w].t + 0.18, t) * (1 - smooth(W[w].end, W[w].end + 0.7, t));
      this.dim = Math.min(this.dim, 1 - 0.68 * env);
    }
    if (cur >= 0 && t < this.lineInfo[W[cur].line].te + 0.3) this.bgId = this.lineInfo[W[cur].line].mode === 'small' ? this.looks.smallId : I[cur].shader;
  }
}

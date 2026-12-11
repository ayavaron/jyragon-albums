// The cast: every voice that is not Jyragon's lead gets its own typographic character.
// A character is a typeface, a place on the stage, one shader of its own and a way of moving. They are built to
// contrast with the lead (Archivo Black, a new shader on every word) and with each other:
//
//   double       Jyragon's own double: narrow italic echo, drifting past upper right in the song's signature shader
//   hollis       Hollis Carrow: warm bold-italic serif; words swing in like a porch swing; yodels flip; leaves as sparks
//   deacon       Deacon Ray Mobley: heavy condensed caps slammed in from the left, pumping on the one; falls off screaming
//   vera         Vera Lisitsyna: wide-tracked display capitals that rise like candles and then do not move at all
//   bree         Bree: small round lowercase bubbles close to his line; they pop; line ends shiver (her creak)
//   teo          Teo: handwriting on a rising baseline (every line a question), wobbling
//   lionel       Lionel Duplessis: brush script riding a marching wave, bouncing on the kick
//   band         song 2's band shouts: giant condensed caps flashing behind everything
//   kilncrowd    song 3's shout-along: tall hand-drawn caps along the bottom edge that jump and flicker like flames
//   nightshift   the Night Shift Choir: stencil caps stamped down, then carried left on a conveyor
//   paradecrowd  song 8's crowd: marker placards thrust up from the bottom edge, tilted, bobbing
//   carpenters   song 10's builders: slab wood type hammered in crooked; spoken ringmaster calls arc like a circus banner
//   announcerF/M the gate announcers: split-flap monospace rows, top left / top right, perfectly still once landed
//   rumourF/M    song 9's voices: small italic clippings pasted at the edges, askew
//
// Featured singers (hollis, deacon, vera, bree, teo, lionel) take the middle of the stage when they sing alone
// (`stage`), and their own corner when they sing with Jyragon (`zone`).
// Every frame is a pure function of song time t. Read by scenes: ctx.voices[who] = 0..1 (singing now).
import * as THREE from 'three';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { clamp, lerp, smooth, easeOut, easeIn, easeInOut, backOut, elastic, hash, rng } from './util.js';

const CAM_DIST = 12, FOV = 40;
const SOLO = new Set(['hollis', 'deacon', 'vera', 'bree', 'teo', 'lionel']);

// zone / stage: [x, y, z] with x, y as fractions of the visible width / height at the lyric plane, z in units
export const CHARACTERS = {
  double:      { font: 'archivo-narrow', kase: 'as', size: 0.5, depth: 0.35, track: 1.05, measure: 0.4, align: 'r', zone: [0.44, 0.33, -1.5], shader: '@signature', arrive: 0.5, stagger: 0.03, exit: 0.9, contour: 0.02 },
  hollis:      { font: 'vollkorn', kase: 'as', size: 0.5, depth: 0.5, track: 1, measure: 0.82, align: 'c', zone: [0, 0.43, -1.2], stage: [0, 0.02, 0], stageSize: 0.9, stageMeasure: 0.78, shader: 'egg-tempera', arrive: 0.55, stagger: 0.02, exit: 0.9, contour: 0.04 },
  deacon:      { font: 'oswald-heavy', kase: 'upper', size: 0.8, depth: 1.1, track: 1, measure: 0.42, align: 'l', zone: [-0.45, 0.3, 0.5], stage: [0, 0.05, 0], stageSize: 1.3, stageMeasure: 0.7, rot: [0, 0.18, 0.07], shader: 'screenprint-pop', arrive: 0.22, stagger: 0.012, exit: 0.6, contour: 0 },
  vera:        { font: 'libertine-display', kase: 'upper', size: 0.42, depth: 0.3, track: 1.55, measure: 0.86, align: 'c', zone: [0, 0.43, -0.5], stage: [0, 0.08, 0], stageSize: 0.74, stageMeasure: 0.8, shader: 'frozen-depths', arrive: 0.9, stagger: 0.05, exit: 1.3, contour: 0 },
  bree:        { font: 'comfortaa', kase: 'lower', size: 0.46, depth: 0.7, track: 1, measure: 0.34, align: 'c', zone: [0.27, 0.08, 1.5], stage: [0.1, -0.06, 1.5], stageSize: 0.6, stageMeasure: 0.6, rot: [0, -0.12, 0.04], shader: 'opal-cel', arrive: 0.4, stagger: 0.035, exit: 0.5, contour: 0.03 },
  teo:         { font: 'architects-daughter', kase: 'as', size: 0.56, depth: 0.3, track: 1, measure: 0.36, align: 'l', zone: [-0.44, 0.2, 1], stage: [-0.34, 0.0, 1], stageAlign: 'l', stageSize: 0.72, stageMeasure: 0.66, rot: [0, 0.14, 0], shader: 'pastel-chalk', arrive: 0.16, stagger: 0.03, exit: 0.7, contour: 0.02, rise: 0.5 },
  lionel:      { font: 'pacifico', kase: 'as', size: 0.62, depth: 0.5, track: 1, measure: 0.8, align: 'c', zone: [0, 0.42, 0], stage: [0, 0.1, 0], stageSize: 1.1, stageMeasure: 0.76, shader: 'retro-beads', arrive: 0.3, stagger: 0.02, exit: 0.7, contour: 0 },
  band:        { font: 'antonio', kase: 'upper', size: 2.6, depth: 0.4, track: 1, measure: 1.25, align: 'c', zone: [0, 0.1, -7], shader: 'pop-halftone', arrive: 0.12, stagger: 0, exit: 0.3, contour: 0 },
  kilncrowd:   { font: 'amatic', kase: 'upper', size: 2.2, depth: 0.5, track: 1.1, measure: 1.5, align: 'c', zone: [0, -0.4, -6], shader: 'encaustic-wax', arrive: 0.16, stagger: 0.01, exit: 0.5, contour: 0 },
  nightshift:  { font: 'oswald-stencil', kase: 'upper', size: 1.25, depth: 0.5, track: 1.12, measure: 1.3, align: 'c', zone: [0.1, 0.37, -3], shader: 'brushed-anodized', arrive: 0.09, stagger: 0, exit: 0.4, contour: 0 },
  paradecrowd: { font: 'permanent-marker', kase: 'upper', size: 1.15, depth: 0.25, track: 1, measure: 1.4, align: 'c', zone: [0, -0.4, -4], shader: 'fauve-colour', arrive: 0.25, stagger: 0.01, exit: 0.45, contour: 0 },
  carpenters:  { font: 'chunkfive', kase: 'upper', size: 0.6, depth: 0.9, track: 1.04, measure: 0.32, align: 'c', zone: [0.32, 0.4, -1], shader: 'marquetry', arrive: 0.14, stagger: 0.02, exit: 0.7, contour: 0 },
  announcerF:  { font: 'source-code', kase: 'upper', size: 0.42, depth: 0.4, track: 1.12, measure: 0.42, align: 'l', zone: [-0.46, 0.41, 0], shader: 'led-matrix', arrive: 0.5, stagger: 0.025, exit: 0.5, contour: 0 },
  announcerM:  { font: 'source-code', kase: 'upper', size: 0.42, depth: 0.4, track: 1.12, measure: 0.42, align: 'r', zone: [0.46, 0.41, 0], shader: 'led-matrix', arrive: 0.5, stagger: 0.025, exit: 0.5, contour: 0 },
  rumourF:     { font: 'source-serif-it', kase: 'lower', size: 0.4, depth: 0.2, track: 1, measure: 0.3, align: 'c', zone: [0, 0, -1], shader: 'charcoal-smudge', arrive: 0.3, stagger: 0.012, exit: 1.2, contour: 0, scatter: 1 },
  rumourM:     { font: 'source-serif-it', kase: 'lower', size: 0.4, depth: 0.2, track: 1, measure: 0.3, align: 'c', zone: [0, 0, -1], shader: 'ordered-dither', arrive: 0.3, stagger: 0.012, exit: 1.2, contour: 0, scatter: 2 },
};
export const CAST_FONTS = [...new Set(Object.values(CHARACTERS).map(c => c.font))];

export class Cast {
  constructor({ scene, looks, fonts }) {
    this.looks = looks;
    this.fonts = fonts;                 // Map font id -> THREE Font (loaded by the player before setSong)
    this.glyphs = new Map();
    this.lines = new Map();
    this.root = new THREE.Group(); this.root.name = 'cast';
    scene.add(this.root);
    this.aspect = 16 / 9;
    this.levels = {};
    this.voices = [];
  }

  glyph(fontId, ch) {
    const key = fontId + '|' + ch;
    if (this.glyphs.has(key)) return this.glyphs.get(key);
    const font = this.fonts.get(fontId);
    const data = font.data.glyphs[ch] || font.data.glyphs['?'] || { ha: font.data.resolution * 0.5 };
    const adv = data.ha / font.data.resolution;
    let geom = null;
    if (ch.trim() && font.data.glyphs[ch]) {
      geom = new TextGeometry(ch, { font, size: 1, depth: 0.32, curveSegments: 4, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.016, bevelSegments: 1 });
      geom.translate(-adv / 2, -0.36, -0.16);
      geom.computeVertexNormals();
      geom.userData.keep = true;
    }
    const g = { geom, adv };
    this.glyphs.set(key, g);
    return g;
  }

  visibleWidth() { return 2 * CAM_DIST * Math.tan(FOV / 2 * Math.PI / 180) * this.aspect; }
  visibleHeight() { return 2 * CAM_DIST * Math.tan(FOV / 2 * Math.PI / 180); }

  // the shader ids the cast of this song needs (for precompiling)
  static shadersFor(song, signature) {
    return [...new Set((song.voices || []).slice(1).map(v => CHARACTERS[v.who]?.shader).filter(Boolean).map(s => s === '@signature' ? signature : s))];
  }

  setSong(song, overrides = {}) {
    for (const k of [...this.lines.keys()]) this.drop(k);
    this.song = song;
    this.levels = {};
    // overrides: a song module may restyle a character for its song ({hollis: {shader: 'kintsugi'}})
    this.voices = (song.voices || []).map((v, vi) => {
      if (vi === 0 || !CHARACTERS[v.who]) return null;
      const ch = { ...CHARACTERS[v.who], ...(overrides[v.who] || {}) };
      const shader = ch.shader === '@signature' ? this.looks.signature : ch.shader;
      const earlier = (song.voices || []).slice(0, vi);
      // which words to draw: a word already drawn by the same character, or the double singing along with the lead, is not drawn twice
      const draw = v.words.map(w => w.dup === undefined || !(earlier[w.dup].who === v.who || (v.who === 'double' && w.dup === 0)));
      const starts = v.words.map(w => w.t);
      return { ...v, vi, ch, shader, draw, starts, starts2: v.lines.map(l => l.t) };
    }).filter(Boolean);
    for (const v of this.voices) this.levels[v.who] = 0;
  }

  drop(key) {
    const o = this.lines.get(key);
    if (!o) return;
    this.root.remove(o.group);
    this.lines.delete(key);
  }

  build(v, L) {
    const ln = v.lines[L], ch = v.ch;
    const solo = SOLO.has(v.who) && !ln.duet && ch.stage;
    const size = solo ? ch.stageSize : ch.size, zone = solo ? ch.stage : ch.zone;
    const VW = this.visibleWidth(), VH = this.visibleHeight();
    const measure = VW * (solo ? ch.stageMeasure : ch.measure);
    const group = new THREE.Group();
    const ws = [];
    let speak = 0;
    for (let w = ln.w0; w <= ln.w1; w++) {
      const word = v.words[w];
      if (!word || !word.text || !v.draw[w]) continue;
      if (word.fx?.m === 's') speak++;
      const text = ch.kase === 'upper' ? word.text.toUpperCase() : ch.kase === 'lower' ? word.text.toLowerCase() : word.text;
      const chars = [...text].map(c => { const g = this.glyph(ch.font, c); return { geom: g.geom, adv: g.adv * ch.track }; });
      ws.push({ w, chars, width: chars.reduce((a, c) => a + c.adv, 0) });
    }
    const o = { group, letters: [], v, L, solo, banner: v.who === 'carpenters' && speak > 0 };
    this.lines.set(v.vi + ':' + L, o);
    this.root.add(group);
    if (!ws.length) return o;
    const space = this.glyph(ch.font, ' ').adv * ch.track * (v.who === 'vera' ? 1.6 : 1);
    const rowWidth = r => r.reduce((a, x) => a + x.width, 0) + space * (r.length - 1);
    let S = o.banner ? 1.15 : size;
    const wrap = maxU => { const rows = [[]]; for (const wd of ws) { const r = rows[rows.length - 1]; if (r.length && rowWidth([...r, wd]) > maxU) rows.push([wd]); else r.push(wd); } return rows; };
    let rows = wrap((o.banner ? VW * 0.7 : measure) / S);
    if (rows.length > 3) { S *= 0.8; rows = wrap(measure / S); }
    const widest = Math.max(...rows.map(rowWidth));
    S = Math.min(S, (o.banner ? VW * 0.7 : measure) / widest);
    const R = rng(v.vi * 977 + L * 31 + 5);
    // where the line sits
    let zx = zone[0] * VW, zy = zone[1] * VH, zz = zone[2], tilt = 0;
    if (o.banner) { zx = 0; zy = 0.3 * VH; zz = -0.5; }
    if (ch.scatter) {              // rumours: pasted somewhere around the edge, never the middle
      const side = R() < 0.5 ? -1 : 1, edge = R();
      zx = side * VW * lerp(0.2, 0.38, R()); zy = VH * lerp(-0.34, 0.36, edge); tilt = (R() - 0.5) * 0.5;
      if (ch.scatter === 2) zx *= -1;
    }
    if (v.who === 'carpenters' && !o.banner) zx *= (L % 2 ? -1 : 1);
    o.pos = new THREE.Vector3(zx, zy, zz); o.S = S; o.tilt = tilt; o.VW = VW; o.VH = VH;
    const lineH = v.who === 'band' ? 0.95 : 1.2;
    let li = 0, wi = 0;
    const mean = ws.reduce((a, x) => a + v.words[x.w].midi, 0) / ws.length;
    rows.forEach((row, r) => {
      const rw = rowWidth(row);
      // rows grow away from the screen edge the character lives on
      let x = ch.align === 'l' ? 0 : ch.align === 'r' ? -rw : -rw / 2;
      if (o.solo || o.banner || ch.scatter) x = o.solo && ch.stageAlign === 'l' ? 0 : -rw / 2;
      const top = zone[1] > 0.2 && !o.solo;
      const bottom = zone[1] < -0.2 && !o.solo;        // a crowd along the bottom edge grows upward
      const y = top ? -r * lineH : bottom ? (rows.length - 1 - r) * lineH : ((rows.length - 1) / 2 - r) * lineH;
      for (const wd of row) {
        const first = li, wx = x + wd.width / 2;
        for (const c of wd.chars) {
          if (c.geom) {
            const mesh = this.looks.mesh(c.geom, v.shader);
            const cx = x + c.adv / 2;
            const xf = widest > 0 ? clamp((cx - ((o.solo ? ch.stageAlign === 'l' : ch.align === 'l') && !o.banner && !ch.scatter ? 0 : ch.align === 'r' && !o.solo && !o.banner && !ch.scatter ? -widest : -widest / 2)) / widest) : 0.5;   // 0..1 along the line
            const home = new THREE.Vector3(cx, y + (v.words[wd.w].midi - mean) * ch.contour, 0);
            if (ch.rise) home.y += (xf - 0.3) * ch.rise;
            let arc = 0;
            if (o.banner) { const a = xf - 0.5; home.y -= a * a * 2.4; arc = -a * 0.7; }
            o.letters.push({ mesh, w: wd.w, li, first, wi, j: li - first, n: wd.chars.length, home, dx: cx - wx, xf, arc, seed: hash(v.vi * 71 + L * 131 + li * 17.3) });
            group.add(mesh);
          }
          x += c.adv; li++;
        }
        x += space; li++; wi++;
      }
    });
    o.nW = wi;
    return o;
  }

  update(t, beat, style) {
    const song = this.song;
    if (!song) return;
    this.root.visible = !(style && style.castHidden);
    const kick = beat.env('kick', t, 0.12), snare = beat.env('snare', t, 0.1), hat = beat.env('hat', t, 0.07);
    const want = new Map();
    for (const v of this.voices) {
      // lines near t
      let lo = 0, hi = v.lines.length - 1, cur = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (v.lines[m].t - 0.15 <= t) { cur = m; lo = m + 1; } else hi = m - 1; }
      for (let L = Math.max(0, cur - 3); L <= cur; L++) {
        const ln = v.lines[L];
        if (t < this.leave(v, ln) + v.ch.exit + 0.05) want.set(v.vi + ':' + L, [v, L]);
      }
      // level: is this voice sounding
      let g = 0;
      { let a = 0, b = v.words.length - 1, c = -1; while (a <= b) { const m = (a + b) >> 1; if (v.words[m].t - 0.05 <= t) { c = m; a = m + 1; } else b = m - 1; }
        for (let k = Math.max(0, c - 2); k <= c; k++) { const w = v.words[k]; g = Math.max(g, smooth(w.t - 0.05, w.t + 0.04, t) * (1 - smooth(w.end, w.end + 0.25, t))); } }
      this.levels[v.who] = Math.max(g, 0);
    }
    for (const key of [...this.lines.keys()]) if (!want.has(key)) this.drop(key);
    for (const [key, [v, L]] of want) {
      const o = this.lines.get(key) || this.build(v, L);
      if (!o.letters.length) continue;
      this.animate(o, t, beat, kick, snare, hat);
    }
  }

  // when a line starts leaving: crowd shouts and announcements go soon after they end; singers stay until the next line
  leave(v, ln) {
    const who = v.who;
    if (who === 'band' || who === 'kilncrowd' || who === 'paradecrowd') return ln.end + 0.25;
    if (who === 'nightshift') return ln.end + 0.6;
    if (who === 'announcerF' || who === 'announcerM') return ln.end + 2.2;
    if (who === 'rumourF' || who === 'rumourM') return ln.end + 2.5;
    if (who === 'carpenters') return ln.end + 0.5;
    return Math.min(ln.te, ln.end + 2.5);
  }

  animate(o, t, beat, kick, snare, hat) {
    const v = o.v, ch = v.ch, who = v.who, ln = v.lines[o.L], W = v.words;
    const te = this.leave(v, ln);
    const g = o.group;
    g.position.copy(o.pos);
    g.scale.setScalar(o.S);
    const rot = ch.rot || [0, 0, 0];
    g.rotation.set(o.solo ? 0 : rot[0], o.solo ? 0 : rot[1], (o.solo ? 0 : rot[2]) + o.tilt);
    const lineAge = t - ln.t;
    if (who === 'nightshift') g.position.x -= lineAge * 1.1;                      // the conveyor
    if (who === 'double') g.position.x -= lineAge * 0.25;                         // the echo passes
    if (who === 'lionel') g.position.y += kick * 0.12;
    if (who === 'deacon') g.scale.setScalar(o.S * (1 + 0.06 * kick));
    for (const l of o.letters) {
      const w = W[l.w], m = l.mesh, fx = w.fx || {};
      const a = w.t - 0.05 + l.j * ch.stagger;
      const p = (t - a) / ch.arrive;
      const x = clamp((t - te - (who === 'vera' ? l.li * 0.02 : 0)) / ch.exit);
      if (p <= 0 || x >= 1) { m.visible = false; continue; }
      m.visible = true;
      const e = easeOut(p);
      const sing = smooth(w.t - 0.03, w.t + 0.06, t) * (1 - smooth(w.end, w.end + 0.3, t));
      const k = clamp((t - w.t) / Math.max(0.05, w.end - w.t));
      const held = (w.end - w.t) > 0.8 ? smooth(w.t + 0.12, w.t + 0.4, t) * (1 - smooth(w.end, w.end + 0.35, t)) : 0;
      const shout = w.text.endsWith('!');
      let px = l.home.x, py = l.home.y, pz = l.home.z, sx = 1, sy = 1, sz = ch.depth, rx = 0, ry = 0, rz = l.arc;
      switch (who) {
        case 'double': {                    // an echo: slides in from the right, long vowels stretch
          px += (1 - e) * 3; sx = sy = Math.min(1, p * 2);
          if (held) { sx *= 1 + 0.5 * k * held; px += l.dx * 0.5 * k * held; }
          py += Math.sin(t * 1.3 + l.li * 0.4) * 0.05;
          if (x > 0) { px -= easeIn(x) * 4; sx *= 1 - x; sy *= 1 - x; }
          break; }
        case 'hollis': {                    // a porch swing: each word swings in from above and settles
          const q = Math.max(0, p), sw = Math.exp(-q * 1.6) * Math.cos(q * 4.2) * 0.9;
          rz += sw * 0.5; px += sw * 1.1; py += (1 - Math.cos(sw)) * 1.3 + Math.sin(t * 1.1 + l.wi * 0.9) * 0.05;
          sx = sy = Math.min(1, p * 2.5);
          if (fx.y) { const h = Math.sin(k * Math.PI); py += h * 1.1 * sing; rx += k * Math.PI * 2 * (sing > 0.05 ? 1 : 0); }      // the yodel flips
          if (fx.c) rz -= 0.14 * sing * (l.j / Math.max(1, l.n - 1) - 0.3);
          if (held) { const s = 1 + 0.35 * k * held; sx *= s; sy *= s; pz += 1.2 * k * held; px += l.dx * 0.25 * k * held; py += Math.sin(t * 5 - l.j * 0.7) * 0.12 * held; }
          if (x > 0) { const u = easeIn(x); py += u * (2.5 + l.seed * 3); px += (l.seed - 0.5) * u * 2.5; rz += u * (l.seed - 0.5) * 3; sx *= 1 - u; sy *= 1 - u; }   // sparks off kindling
          break; }
        case 'deacon': {                    // slammed in from the left; pumps; the shouts are bigger
          const b = backOut(p, 2.2);
          px -= (1 - Math.min(b, 1.08)) * 14;
          const big = shout ? 1.35 : 1;
          sx = big * (1 + 0.45 * Math.exp(-Math.max(0, p - 1) * 5) * (p > 1 ? 1 : 0)); sy = big * (1 + 0.3 * kick + 0.2 * sing);
          if (shout) { px += (hash(Math.floor(t * 30) + l.li) - 0.5) * 0.08 * sing; py += 0.12; }
          if (fx.g > 0.2) py += (hash(Math.floor(t * 34) * 1.7 + l.li) - 0.5) * 0.1 * sing;
          sz = ch.depth * (1 + 0.6 * kick);
          if (x > 0) { const u = easeIn(x); py -= u * 9; rz -= u * (0.6 + l.seed); px += u * (l.seed - 0.3) * 2; }             // a scream-fall
          break; }
        case 'vera': {                      // candles: each letter grows straight up from its foot, then is still
          const q = easeInOut(p);
          sy = Math.max(0.001, q); py -= (1 - q) * 0.36;
          sz = ch.depth * (1 + 0.5 * sing);
          if (x > 0) { const u = easeInOut(x); sy *= Math.max(0.001, 1 - u); py -= u * 0.36; }
          break; }
        case 'bree': {                      // bubbles: they pop in, bob, and the ends of her lines shiver
          const q = elastic(p * 0.7);
          sx = sy = Math.max(0.001, q);
          py += Math.sin(t * 2.6 + l.li * 0.8) * 0.07;
          if (fx.k) { const c = smooth(0.45, 0.9, k) * sing; py += (hash(Math.floor(t * 40) + l.li * 3.3) - 0.5) * 0.14 * c - 0.1 * c; }
          if (held) { sx *= 1 + 0.2 * k * held; sy *= 1 + 0.2 * k * held; }
          if (x > 0) { const u = clamp(x * 1.6 - l.seed * 0.6); const s = u < 0.3 ? 1 + u : Math.max(0, 1.3 - (u - 0.3) * 3); sx *= s; sy *= s; }
          break; }
        case 'teo': {                       // written quickly, wobbling; question marks lean and grow
          sx = Math.max(0.001, Math.min(1, p * 1.2)); sy = 1;
          px -= (1 - sx) * 0.2;
          const q = Math.floor(t * 8);
          rz += (hash(q * 1.3 + l.li * 7.1) - 0.5) * 0.12; py += (hash(q * 2.9 + l.li * 3.7) - 0.5) * 0.05;
          if (w.text.endsWith('?') && l.j === l.n - 1) { const s = 1 + 0.9 * smooth(0, 0.5, t - w.t); sx *= s; sy *= s; rz -= 0.25; py += 0.12 * s; }
          if (x > 0) { const u = easeIn(x); py -= u * 0.8; px += u * 0.6; sx *= 1 - u; sy *= 1 - u; }
          break; }
        case 'lionel': {                    // a banner on a marching wave
          const b = backOut(p, 2.4);
          py -= (1 - Math.min(b, 1.1)) * 2.2;
          py += Math.sin(l.home.x * 1.1 - t * 5.2) * 0.2 + kick * 0.18 * (l.li % 2 ? 1 : 0.4);
          rz += Math.cos(l.home.x * 1.1 - t * 5.2) * 0.14;
          sx = sy = Math.min(1, p * 2) * (1 + 0.12 * sing);
          if (x > 0) { const u = easeIn(x); px += u * o.VW / o.S * 0.9; }                                                    // marches off
          break; }
        case 'band': {                      // one flash per shout
          const s = lerp(1.7, 1, clamp(e));
          sx = s; sy = s * (1 - 0.9 * smooth(w.end - 0.05, w.end + 0.3, t)); pz += (1 - e) * 4;
          if (x > 0) sy *= 1 - x;
          break; }
        case 'kilncrowd': {                 // flames: jump on the word, flicker, burn upward
          const q = Math.floor(t * 18);
          py += Math.sin(clamp(p * 0.5) * Math.PI) * 0.5 + (hash(q + l.li * 5.3) - 0.5) * 0.12;
          sy = (1 + 0.3 * sing + (hash(q * 1.7 + l.li) - 0.5) * 0.25) * Math.min(1, p * 3); sx = Math.min(1, p * 3);
          if (x > 0) { const u = easeIn(x); py += u * 2.5; sy *= 1 + u; sx *= 1 - u; }
          break; }
        case 'nightshift': {                // stamped: straight down from the camera side, a hard stop, one small recoil
          const q = clamp(p);
          pz += (1 - q) * 7; sx = sy = 1 + (1 - q) * 0.6;
          if (p > 1) { const r = Math.exp(-(p - 1) * 3) * Math.sin((p - 1) * 9); pz += r * 0.25; }
          sz = ch.depth * (1 + 0.8 * snare);
          if (x > 0) { sy *= 1 - x; }
          break; }
        case 'paradecrowd': {               // placards
          const ph = hash(l.w * 7.7 + v.vi) * 6.28;
          rz += (hash(l.w * 3.1 + v.vi * 5) - 0.5) * 0.36;
          py -= (1 - Math.min(backOut(p, 2), 1.1)) * 3;
          py += Math.abs(Math.sin(beat.beat(t) * Math.PI + ph)) * 0.22;
          sx = sy = 1 + 0.15 * sing;
          if (x > 0) py -= easeIn(x) * 4;
          break; }
        case 'carpenters': {                // hammered in, left crooked
          const q = clamp(p);
          const rest = (l.seed - 0.5) * 0.2;
          rz += lerp((l.seed - 0.5) * 1.6, rest, q) + snare * 0.05 * (l.li % 2 ? 1 : -1);
          py += (1 - q) * 0.7;
          sy = 1 - 0.35 * Math.exp(-Math.max(0, p - 1) * 6) * (p > 1 ? 1 : 0);
          sx = 1 + (1 - sy) * 0.5;
          if (o.banner) { py += Math.sin(t * 2 + l.xf * 4) * 0.06; }
          if (x > 0) { const u = easeIn(x); py -= u * u * 9; rz += u * (l.seed - 0.5) * 4; }
          break; }
        case 'announcerF': case 'announcerM': {   // split-flap
          const q = clamp(p);
          rx += (1 - easeOut(q)) * Math.PI * 3;
          sy = q < 1 ? 0.6 + 0.4 * Math.abs(Math.cos(rx)) : 1;
          if (x > 0) { rx += easeIn(x) * Math.PI / 2; sy *= 1 - x; }
          break; }
        default: {                          // rumours: pasted, drifting a little
          sx = sy = Math.min(1, p * 1.5);
          px += Math.sin(t * 0.4 + l.seed * 6) * 0.08;
          if (x > 0) { sx *= 1 - x; sy *= 1 - x; py -= x * 0.3; }
        }
      }
      if (x > 0.75) { const f = 1 - (x - 0.75) / 0.25; sx *= f; sy *= f; }
      m.position.set(px, py, pz);
      m.rotation.set(rx, ry, rz);
      m.scale.set(Math.max(0.001, sx), Math.max(0.001, sy), Math.max(0.001, sz * Math.min(sx, 1)));
    }
  }
}

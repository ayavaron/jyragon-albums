// What the band is doing: every instrument's notes, the voices, the tape. All queries take the song time t,
// so scenes stay pure functions of t.
//
//   music.names                      instrument names of this song (e.g. 'banjo', 'fiddle', 'morphbass', 'morphbass2', 'shepard')
//   music.has('banjo')
//   music.env('banjo', t, 0.2)       1 on each note onset, decaying (seconds)
//   music.index('banjo', t)          how many notes have started by t (a step counter)
//   music.last('banjo', t)           the latest note at or before t: {i, t, dur, midi, vel, patch} or null
//   music.next('banjo', t)
//   music.sounding('fiddle', t)      notes held at t: [{t, dur, midi, vel}]
//   music.pitch('fiddle', t)         midi of the latest note still sounding, else null
//   music.gate('organ', t)           0..1: is the instrument sounding (soft edges)
//   music.density('banjo', t, 2)     onsets per second over the last 2 s
//   music.range('fiddle')            {lo, hi} midi
//   music.patch('morphbass', t)      the bass patch name sounding ('reese', 'growl', 'scream', 'vox', ...) or null
//   music.voice('hollis', t)         0..1: is that singer singing right now (soft edges). who = 'lead', 'double', 'hollis', ...
//   music.word('hollis', t)          the word that singer is on: {text, t, end, midi, fx} or null
//   music.singing(t)                 [{who, level}] for everyone above 0
//   music.tape(t)                    the tape state now: {wow, flutter, lofi, hiss, sat, speed, stop, loop, who: [...]}
import { lastIndex, clamp, smooth } from './util.js';

export class Music {
  constructor(song) {
    this.song = song;
    this.inst = song.inst || {};
    this.names = Object.keys(this.inst);
    this.onsets = {};
    this.ranges = {};
    for (const n of this.names) {
      const rows = this.inst[n];
      this.onsets[n] = rows.map(r => r[0]);
      let lo = 127, hi = 0;
      for (const r of rows) { if (r[2] < lo) lo = r[2]; if (r[2] > hi) hi = r[2]; }
      this.ranges[n] = { lo, hi };
    }
    this.voices = {};
    for (const v of song.voices || []) {
      const e = this.voices[v.who] || (this.voices[v.who] = { words: [], starts: [] });
      e.words.push(...v.words);
    }
    for (const e of Object.values(this.voices)) { e.words.sort((a, b) => a.t - b.t); e.starts = e.words.map(w => w.t); }
    this.tapes = song.tape || [];
  }
  has(name) { return !!this.inst[name]; }
  notes(name) { return this.inst[name] || []; }
  range(name) { return this.ranges[name] || { lo: 48, hi: 72 }; }
  _row(name, i) { const r = this.inst[name][i]; return { i, t: r[0], dur: r[1], midi: r[2], vel: r[3], patch: r[4] || null }; }
  index(name, t) { return this.onsets[name] ? lastIndex(this.onsets[name], t) + 1 : 0; }
  last(name, t) { const a = this.onsets[name]; if (!a) return null; const i = lastIndex(a, t); return i < 0 ? null : this._row(name, i); }
  next(name, t) { const a = this.onsets[name]; if (!a) return null; const i = lastIndex(a, t) + 1; return i < a.length ? this._row(name, i) : null; }
  env(name, t, decay = 0.2) { const e = this.last(name, t); return e ? Math.exp(-(t - e.t) / decay) * (0.4 + 0.6 * e.vel) : 0; }
  sounding(name, t) {
    const a = this.onsets[name], out = [];
    if (!a) return out;
    for (let i = lastIndex(a, t); i >= 0 && a[i] > t - 12; i--) { const r = this.inst[name][i]; if (r[0] + r[1] > t) out.push({ t: r[0], dur: r[1], midi: r[2], vel: r[3], patch: r[4] || null }); }
    return out;
  }
  pitch(name, t) { const s = this.sounding(name, t); return s.length ? s[0].midi : null; }
  // pitch as 0..1 across the instrument's own range (latest note, held or not), or fallback
  height(name, t, fallback = 0.5) { const e = this.last(name, t); if (!e) return fallback; const r = this.range(name); return r.hi > r.lo ? (e.midi - r.lo) / (r.hi - r.lo) : 0.5; }
  gate(name, t, edge = 0.08) {
    let g = 0;
    for (const n of this.sounding(name, t)) g = Math.max(g, Math.min(1, (t - n.t) / edge, (n.t + n.dur - t) / edge));
    return clamp(g);
  }
  density(name, t, win = 2) { const a = this.onsets[name]; return a ? (lastIndex(a, t) - lastIndex(a, t - win)) / win : 0; }
  patch(name, t) { const s = this.sounding(name, t); return s.length ? s[0].patch : null; }
  // ---- voices
  word(who, t) {
    const e = this.voices[who]; if (!e) return null;
    const i = lastIndex(e.starts, t); if (i < 0) return null;
    for (let k = i; k >= 0 && k > i - 4; k--) if (e.words[k].end > t) return e.words[k];
    return null;
  }
  voice(who, t) {
    const e = this.voices[who]; if (!e) return 0;
    const i = lastIndex(e.starts, t + 0.05); let g = 0;
    for (let k = Math.max(0, i - 3); k <= i; k++) { const w = e.words[k]; if (w) g = Math.max(g, smooth(w.t - 0.05, w.t + 0.04, t) * (1 - smooth(w.end, w.end + 0.25, t))); }
    return g;
  }
  singing(t) { const out = []; for (const who of Object.keys(this.voices)) { const level = this.voice(who, t); if (level > 0.02) out.push({ who, level }); } return out; }
  // ---- tape
  tape(t) {
    const s = { wow: 0, flutter: 0, lofi: 0, hiss: 0, sat: 0, speed: 1, stop: 0, loop: null, who: [] };
    for (const it of this.tapes) {
      if (t < it.t0 || t >= it.t1) continue;
      const u = (t - it.t0) / (it.t1 - it.t0);
      s.who.push(it.who);
      if (it.who === 'master') {
        for (const k of ['wow', 'flutter', 'lofi', 'hiss', 'sat']) if (it[k]) s[k] = Math.max(s[k], it[k]);
        if (it.speed !== undefined) s.speed = Array.isArray(it.speed) ? it.speed[0] + (it.speed[1] - it.speed[0]) * u : it.speed;
        if (it.stop) { s.stop = u; s.speed *= 1 - u; }
      }
      if (it.loop) s.loop = { who: it.who, from: it.loop[0], len: it.loop[1], u, speed: Array.isArray(it.speed) ? it.speed[0] + (it.speed[1] - it.speed[0]) * u : (it.speed ?? 1), t0: it.t0, t1: it.t1 };
    }
    return s;
  }
}

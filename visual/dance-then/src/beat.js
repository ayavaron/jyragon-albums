// The song's clock: beats, bars, drum events and the live audio level.
// Every query takes the song time t (seconds), so scenes stay pure functions of t and scrub cleanly.
import { lastIndex } from './util.js';

export class Beat {
  constructor(song) {
    this.spb = 60 / song.bpm;
    this.bpm = song.bpm;
    this.offset = song.offset || 0;
    this.ev = song.drums;                 // {kick: [s], snare: [s], hat: [s]}
    this.level = 0;                       // smoothed audio level 0..1 (set by the player)
    this.silent = false;                  // true while the audio is (near) silent (set by the player)
  }
  beat(t) { return (t - this.offset) / this.spb; }          // float beats
  bar(t) { return this.beat(t) / 4; }                        // float bars
  time(beat) { return this.offset + beat * this.spb; }       // beat -> seconds
  barTime(bar) { return this.time(bar * 4); }
  phase(t) { const b = this.beat(t); return b - Math.floor(b); }   // 0..1 inside the beat
  // the last event of a kind at or before t: {i, t} or null
  last(kind, t) { const a = this.ev[kind] || [], i = lastIndex(a, t); return i < 0 ? null : { i, t: a[i] }; }
  next(kind, t) { const a = this.ev[kind] || [], i = lastIndex(a, t) + 1; return i < a.length ? { i, t: a[i] } : null; }
  since(kind, t) { const e = this.last(kind, t); return e ? t - e.t : Infinity; }
  // 1 on the hit, decaying exponentially (decay in seconds)
  env(kind, t, decay = 0.15) { return Math.exp(-this.since(kind, t) / decay); }
  count(kind, t0, t1) { const a = this.ev[kind] || []; return lastIndex(a, t1) - lastIndex(a, t0); }
  // number of events of a kind up to t (handy as a step counter: "one tile per kick")
  index(kind, t) { return lastIndex(this.ev[kind] || [], t) + 1; }
  // hits per beat of a kind over the window [t - win, t]
  density(kind, t, winBeats = 8) { return this.count(kind, t - winBeats * this.spb, t) / winBeats; }
}

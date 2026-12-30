'use strict';
/*
 * The White Hands' voices, made sample by sample the way a throat makes them: a glottis (uneven pulses, with breath through
 * it) or breath alone (a whisper), through a mouth's moving resonances; fingers and nails on stone, teeth, wet earth; and the
 * echo of a cave. Nearly people, never words. whVoice(name, o) returns { L, R, len } (Float32Arrays at WH_SR); whPlay plays
 * one into a Web Audio node (a few takes of each are made once and kept). Same names as js/audio.js's MURMUR_VOICES, and
 * the Harrow's own (harrow, harrowcry, harrowslam, harrowdown), so they drop into the same slots.
 */
const { whVoice, whTake, whPlay, whWarm, WH, WH_SR, WH_GAIN } = (() => { // (closed off: none of its helpers' names reach the game)
const WH_SR = 32000;
let _whS = 1;
function whSeed(s) { _whS = (s * 2654435761) >>> 0 || 1; }
function wr() { _whS ^= _whS << 13; _whS >>>= 0; _whS ^= _whS >>> 17; _whS ^= _whS << 5; _whS >>>= 0; return _whS / 4294967296; }
const wrr = (a, b) => a + (b - a) * wr();
/** A line through points [[seconds, value], ...] (smooth between), read at t. */
function wLine(P, t) { if (typeof P === 'number') return P; if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t < P[i][0]) { const u = (t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]), e = u * u * (3 - 2 * u); return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * e; } return P[P.length - 1][1]; }
/** Mouth shapes: the first four resonances of a grown throat (Hz). */
const VOWEL = { a: [730, 1090, 2440, 3400], o: [570, 840, 2410, 3300], u: [300, 870, 2240, 3200], i: [280, 2250, 2890, 3500], e: [530, 1840, 2480, 3450], uh: [600, 1170, 2390, 3350], er: [490, 1350, 1690, 3200], m: [250, 1000, 2100, 3000] };
/** A resonance whose pitch may move (Klatt's two-pole), one sample at a time. */
function reso() { let y1 = 0, y2 = 0, a = 0, b = 0, c = 0; return { set(f, bw) { const r = Math.exp(-Math.PI * bw / WH_SR); c = -r * r; b = 2 * r * Math.cos(2 * Math.PI * Math.min(f, WH_SR * 0.46) / WH_SR); a = 1 - b - c; }, run(x) { const y = a * x + b * y1 + c * y2; y2 = y1; y1 = y; return y; } }; }
/** A band of noise or anything else: a state-variable filter. */
function svf() { let l = 0, b = 0; return (x, f, q) => { const g = Math.tan(Math.PI * Math.min(f, WH_SR * 0.45) / WH_SR), k = 1 / q, a = 1 / (1 + g * (g + k)), h = (x - (g + k) * b - l) * a, B = g * h + b, L = g * B + l; b = g * h + B; l = g * B + L; return [L, B * k, h]; }; }
function buf(sec) { return new Float32Array(Math.ceil(sec * WH_SR)); }
/**
 * A throat: into out (from o.at s, for o.dur s). f0: its pitch (line; 0 all through: a whisper). mouth: [[t, vowel], ...];
 * size: the throat's length against a person's (big: deeper). env: its loudness (line). breath: how much air is in it;
 * rough: how uneven its pulses are (jitter, dropped beats: a rasp); tight: how sharply the cords close (bright,
 * strained); edge: more of that still (a scream).
 */
function throat(out, o) {
  const n0 = Math.floor((o.at || 0) * WH_SR), N = Math.floor(o.dur * WH_SR), R = [reso(), reso(), reso(), reso(), reso()], size = o.size || 1, rough = o.rough ?? 0.15, tight = o.tight ?? 0.5, breath = o.breath ?? 0.25;
  const seg = o.mouth.map(([t, v]) => [t, Array.isArray(v) ? v : VOWEL[v]]), drift = wr() * 9, bw = o.bw || [80, 100, 140, 220];
  const lp = svf(), edge = o.edge || 0; let px = 0, ph = 0, per = 0, amp = 1, lastG = 0, pn = 0, hp = 0, hx = 0, f0 = 0, sub = 1, nz = 0;
  for (let i = 0; i < N && n0 + i < out.length; i++) {
    const t = i / WH_SR;
    if (!(i & 31)) { // (the mouth moves, slowly enough to work out every millisecond)
      for (let k = 0; k < 4; k++) { const F = wLine(seg.map(([s, v]) => [s, v[k]]), t) / size * (1 + 0.012 * Math.sin(t * 5.1 + k + drift)); R[k].set(F, bw[k] * (o.f0 ? 1 : 1.5)); }
      R[4].set(4300 / size, 350);
      f0 = o.f0 ? wLine(o.f0, t) * (1 + 0.018 * Math.sin(t * 4.6 + drift) + 0.012 * Math.sin(t * 11.3 + drift * 2)) : 0;
    }
    let x = 0; const w = wr() * 2 - 1; pn = 0.82 * pn + w; // (air: noise, a little dark)
    if (f0) {
      ph += f0 / WH_SR * per || f0 / WH_SR;
      if (ph >= 1) { ph -= 1; per = 1 + (wr() - 0.5) * rough * 0.9; amp = (1 - rough * 0.8 * wr()) * (wr() < rough * 0.22 ? 0.15 : 1); sub = -sub; amp *= 1 + sub * rough * 0.45; }
      const op = 0.62 - 0.22 * tight; let g = 0; if (ph < op) { const u = ph / op; g = u * u * (3 - 2 * u) * (u > 0.72 ? Math.pow((1 - u) / 0.28, 0.8 - 0.4 * tight) : 1); }
      x = (g - lastG) * (9 + 14 * tight) * amp; lastG = g; x += (w * 0.5 + pn * 0.15) * breath * (0.25 + g) * 0.5;
    } else x = (w * 0.6 + pn * 0.28) * 0.55;
    const e = Math.max(0, wLine(o.env, t)); let y = x + edge * 4 * (x - px); px = x;
    if (o.f0) { for (const r of R) y = r.run(y); } // (the cords drive the whole tube, one resonance into the next)
    else { y = 0; const G = [0.35, 0.8, 0.75, 0.55, 0.35]; for (let k = 0; k < 5; k++) y += R[k].run(x) * G[k] * (k & 1 ? -1 : 1) * 3.2; y = lp(y, 5600 / Math.pow(size, 1.5), 0.6)[0]; } // (a whisper is thin at the bottom)
    hp = 0.985 * (hp + y - hx); hx = y; nz = hp;
    out[n0 + i] += nz * e * (o.vol ?? 1);
  }
}
/** Air alone: noise in a moving band. */
function air(out, o) { const n0 = Math.floor((o.at || 0) * WH_SR), N = Math.floor(o.dur * WH_SR), f = svf(); for (let i = 0; i < N && n0 + i < out.length; i++) { const t = i / WH_SR, y = f(wr() * 2 - 1, wLine(o.f, t), o.q || 1)[o.mode ?? 1]; out[n0 + i] += y * Math.max(0, wLine(o.env, t)) * (o.vol ?? 1); } }
/** A knock on something hard: a bone, a nail, a tooth. f: its pitches; d: how long it rings (s). */
function knock(out, at, f, d, vol) { const n0 = Math.floor(at * WH_SR), N = Math.floor(d * 7 * WH_SR); const P = f.map((q) => [q * wrr(0.96, 1.04), wr() * 6.28, d * wrr(0.6, 1.2)]); for (let i = 0; i < N && n0 + i < out.length; i++) { const t = i / WH_SR; let y = 0; P.forEach(([q, p, dd], k) => { y += Math.sin(6.2832 * q * t + p) * Math.exp(-t / dd) / (1 + k * 0.6); }); y += (wr() * 2 - 1) * Math.exp(-t / 0.0012) * 0.7; out[n0 + i] += y * vol * Math.min(1, i / 6); } }
/** Fingers pattering over stone: hands of four, each finger a hair after the last. */
function fingers(out, from, to, rate, vol, hard = 1) { for (let t = from; t < to; t += wrr(0.5, 1.5) / rate) { const b = wrr(0.85, 1.2); let q = t; for (let k = 0; k < 4; k++) { knock(out, q, [1500 * b * hard + k * 120, 2700 * b * hard, 4300 * hard], 0.0045, vol * wrr(0.35, 1) * (k === 3 ? 1.2 : 0.8)); q += wrr(0.009, 0.026); } if (wr() < 0.35) knock(out, t + 0.01, [210, 430], 0.012, vol * 0.8); } }
/** Nails dragged over stone or packed earth: a grainy scrape. */
function drag(out, at, dur, vol, f = 1400, grit = 1) { const n0 = Math.floor(at * WH_SR), N = Math.floor(dur * WH_SR), A = svf(), B = svf(); let g = 0, nx = 0; for (let i = 0; i < N && n0 + i < out.length; i++) { const u = i / N; if (i >= nx) { g = Math.pow(wr(), 2.2); nx = i + wrr(25, 190) / grit; } g *= 0.993; const w = wr() * 2 - 1, e = Math.sin(Math.PI * Math.pow(u, 0.7)); out[n0 + i] += (A(w, f * (1 - 0.35 * u), 2.2)[1] * 1.3 + B(w, f * 0.32, 1.2)[1]) * (0.18 + 1.2 * g) * e * vol; } }
/** Earth: a burst of clods. */
function clods(out, at, span, n, vol, f = 420) { for (let i = 0; i < n; i++) { const t = at + Math.pow(wr(), 1.6) * span, N = wrr(0.015, 0.07); air(out, { at: t, dur: N * 2.2, f: f * wrr(0.5, 2.2), q: 0.8, mode: 0, env: [[0, 0], [0.003, 1], [N * 2.2, 0]], vol: vol * wrr(0.3, 1) }); } }
/** A great weight coming down. */
function boom(out, at, f, dur, vol) { const n0 = Math.floor(at * WH_SR), N = Math.floor(dur * WH_SR); let p = 0; const A = svf(); for (let i = 0; i < N && n0 + i < out.length; i++) { const t = i / WH_SR, k = Math.exp(-t / (dur * 0.28)); p += 6.2832 * f * (0.55 + 0.75 * Math.exp(-t / 0.09)) / WH_SR; out[n0 + i] += (Math.sin(p) * k + A(wr() * 2 - 1, 260 * k + 60, 0.7)[0] * k * 0.8) * vol * Math.min(1, i / 40); } }
/** Something wet: a bubble, its pitch leaping up as it closes. */
function wet(out, at, f, d, vol) { const n0 = Math.floor(at * WH_SR), N = Math.floor(d * WH_SR); let p = 0; for (let i = 0; i < N && n0 + i < out.length; i++) { const u = i / N; p += 6.2832 * f * (1 + 1.6 * u * u) / WH_SR; out[n0 + i] += Math.sin(p) * Math.sin(Math.PI * Math.pow(u, 0.4)) * Math.pow(1 - u, 1.2) * vol; } }
/** Whispering: syllables one after another (a hiss or a catch, then a mouth shape), no word in any of it. */
function whisper(out, at, dur, o = {}) {
  let t = at; const V = ['a', 'uh', 'e', 'i', 'o', 'er', 'u'], size = o.size || 1, vol = o.vol ?? 1; let v = V[Math.floor(wr() * 7)];
  while (t < at + dur) {
    const d = wrr(0.09, 0.2) / (o.pace || 1), n = V[Math.floor(wr() * 7)], c = wr(), a = vol * wrr(0.5, 1);
    if (c < 0.42) { const s = wr() < 0.5; air(out, { at: t, dur: 0.1, f: [[0, (s ? 5200 : 2900) / size], [0.1, (s ? 4600 : 2500) / size]], q: s ? 2.2 : 1.8, env: [[0, 0], [0.035, 1], [0.1, 0]], vol: a * 0.4 }); t += 0.045; } else if (c < 0.68) { air(out, { at: t, dur: 0.02, f: 3000 / size, q: 1, env: [[0, 1], [0.02, 0]], vol: a * 0.7 }); t += 0.018; }
    throat(out, { at: t, dur: d * 1.25, f0: 0, size, mouth: [[0, v], [d * 0.6, n], [d * 1.25, n]], env: [[0, 0], [d * 0.25, a], [d * 0.7, a * 0.6], [d * 1.25, 0]] });
    v = n; t += d * (wr() < 0.16 ? 2.1 : 0.95);
  }
}
/** Smother it: under earth. */
function dull(x, f, q = 0.7) { const A = svf(), B = svf(); for (let i = 0; i < x.length; i++) x[i] = B(A(x[i], f, q)[0], f, q)[0]; }
/** The cave round it: early slaps, then a long soft tail, a little different in each ear. */
function cave(x, tail, wetK, dark = 2600) {
  const N = x.length + Math.floor(tail * WH_SR), out = [new Float32Array(N), new Float32Array(N)];
  out.forEach((y, ch) => {
    for (const [d, g] of [[0.011, 0.5], [0.023, 0.4], [0.041, 0.33], [0.067, 0.24]]) { const s = Math.floor((d + ch * 0.0031) * WH_SR); for (let i = 0; i < x.length && i + s < N; i++) y[i + s] += x[i] * g * 0.4; }
    const D = [0.0497, 0.0571, 0.0617, 0.0689, 0.0743, 0.0811].map((d) => Math.floor((d + ch * 0.0013) * WH_SR)), T = new Float32Array(N), kf = Math.exp(-2 * Math.PI * dark / WH_SR);
    for (const d of D) { const c = new Float32Array(d), g = Math.pow(10, -3 * d / WH_SR / Math.max(0.2, tail)); let p = 0, l = 0; for (let i = 0; i < N; i++) { const o = c[p]; l = o * (1 - kf) + l * kf; c[p] = (i < x.length ? x[i] : 0) + l * g; T[i] += o / 6; if (++p === d) p = 0; } }
    for (const [d, g] of [[0.0051, 0.7], [0.0017, 0.7]]) { const m = Math.floor(d * WH_SR), c = new Float32Array(m); let p = 0; for (let i = 0; i < N; i++) { const z = c[p], v = T[i] + g * z; T[i] = z - g * v; c[p] = v; if (++p === m) p = 0; } }
    for (let i = 0; i < N; i++) y[i] = (y[i] + T[i] * 1.6) * wetK + (i < x.length ? x[i] : 0);
  });
  return out;
}

const WH = {
  /** They run: fingers on stone, and whispering, one under another. n: how many. */
  scuttler(o) { const n = Math.max(1, o.n || 1), x = buf(0.75), k = Math.min(5, 1 + Math.floor(n / 2.5)); fingers(x, 0, 0.55, Math.min(26, 6 + 2 * n), 0.13); for (let i = 0; i < k; i++) if (n > 1 || wr() < 0.6) whisper(x, wrr(0, 0.12), 0.45, { size: wrr(0.86, 1.12), pace: 1.35, vol: 0.55 / Math.sqrt(k) * (n > 1 ? 1 : 0.7) }); return { x, tail: 0.5, wet: 0.35 }; },
  /** The same breath from every one of them at once, in the Uplink's rhythm. */
  answer(o) { const x = buf(1); for (const t of o.at || [0.16, 0.42]) for (let i = 0; i < 6; i++) throat(x, { at: t + wrr(0, 0.012), dur: 0.2, f0: 0, size: wrr(0.85, 1.15), mouth: [[0, 'uh'], [0.2, 'a']], env: [[0, 0], [0.03, 0.4], [0.2, 0]] }); return { x, tail: 1.1, wet: 0.6 }; },
  /** Teeth meeting, and a small sharp breath in. */
  bite() { const x = buf(0.4); knock(x, 0.0, [1250, 2300, 3900], 0.007, 0.5); knock(x, 0.055, [980, 1900], 0.006, 0.3); throat(x, { at: 0.07, dur: 0.22, f0: 0, mouth: [[0, 'i'], [0.22, 'e']], env: [[0, 0], [0.15, 0.55], [0.22, 0]] }); return { x, tail: 0.35, wet: 0.3 }; },
  /** A Brute: a person's groan from a chest four times the size, and the breath after it. */
  brute(o) { const x = buf(1.5), f = wrr(58, 70); if (o.thud) { boom(x, 0.28, 62, 0.8, 0.9); clods(x, 0.3, 0.45, 12, 0.35); } throat(x, { dur: 0.62, f0: [[0, f], [0.16, f * 1.35], [0.62, f * 0.72]], size: 1.38, rough: 0.55, tight: 0.8, edge: 0.4, breath: 0.6, mouth: [[0, 'u'], [0.16, 'a'], [0.62, 'o']], env: [[0, 0], [0.06, 0.8], [0.3, 1], [0.62, 0]] }); throat(x, { at: 0.72, dur: 0.6, f0: 0, size: 1.4, mouth: [[0, 'o'], [0.6, 'uh']], env: [[0, 0], [0.14, 0.3], [0.6, 0]] }); return { x, tail: 0.7, wet: 0.35 }; },
  /** A Brute coming: a rattle on the breath in, the jaw loose and knocking. */
  growl() { const x = buf(1.7), f = wrr(21, 27); throat(x, { dur: 1.55, f0: [[0, f], [0.9, f * 1.7], [1.55, f * 1.1]], size: 1.32, rough: 0.7, tight: 0.95, breath: 1.4, mouth: [[0, 'er'], [0.7, 'a'], [1.55, 'uh']], env: [[0, 0], [0.4, 0.75], [1.0, 1], [1.55, 0]] }); for (let t = 0.35; t < 1.5; t += wrr(0.09, 0.2)) knock(x, t, [720, 1500, 2600], 0.008, 0.16); return { x, tail: 0.8, wet: 0.4 }; },
  /** A Leech at the line: lips, a pull, and two swallows. */
  leech() { const x = buf(0.9); throat(x, { dur: 0.3, f0: 0, mouth: [[0, 'u'], [0.3, [380, 700, 2200, 3200]]], env: [[0, 0], [0.2, 0.7], [0.3, 0]] }); for (const t of [0.33, 0.6]) { wet(x, t, 190, 0.09, 0.5); wet(x, t + 0.05, 330, 0.06, 0.35); knock(x, t + 0.02, [300, 640], 0.008, 0.25); } return { x, tail: 0.35, wet: 0.28 }; },
  /** Letting go: a long breath out, satisfied, the charge still crackling in its mouth. */
  leechoff() { const x = buf(1); throat(x, { at: 0.05, dur: 0.85, f0: [[0, 128], [0.85, 88]], rough: 0.3, tight: 0.15, breath: 2.6, mouth: [[0, 'a'], [0.85, 'uh']], env: [[0, 0], [0.12, 0.5], [0.85, 0]] }); for (let i = 0; i < 16; i++) knock(x, Math.pow(wr(), 1.6) * 0.7, [wrr(2600, 5600)], 0.0016, 0.25 * wr()); return { x, tail: 0.6, wet: 0.35 }; },
  /** A Spitter: it gathers in the throat, then heaves. */
  spit() { const x = buf(0.75); throat(x, { dur: 0.28, f0: [[0, 34], [0.28, 58]], size: 1.05, rough: 0.8, tight: 0.9, breath: 2, mouth: [[0, 'er'], [0.28, 'uh']], env: [[0, 0], [0.2, 0.7], [0.28, 0]] }); for (let i = 0; i < 6; i++) wet(x, wrr(0.02, 0.26), wrr(240, 620), 0.035, 0.22); air(x, { at: 0.29, dur: 0.26, f: [[0, 3400], [0.26, 900]], q: 0.8, env: [[0, 0], [0.008, 1], [0.07, 0.6], [0.26, 0]], vol: 0.55 }); throat(x, { at: 0.29, dur: 0.24, f0: [[0, 190], [0.24, 95]], rough: 0.6, tight: 0.6, breath: 1.5, mouth: [[0, 'a'], [0.24, 'uh']], env: [[0, 0], [0.02, 0.7], [0.24, 0]] }); return { x, tail: 0.4, wet: 0.3 }; },
  /** It lands: a slap, then it eats in. */
  splat() { const x = buf(0.95); air(x, { dur: 0.09, f: [[0, 1400], [0.09, 500]], q: 0.8, env: [[0, 1], [0.09, 0]], vol: 0.6 }); for (let i = 0; i < 9; i++) wet(x, Math.pow(wr(), 1.5) * 0.6, wrr(350, 1100), wrr(0.02, 0.05), 0.2); air(x, { at: 0.03, dur: 0.85, f: [[0, 4200], [0.85, 2600]], q: 0.7, env: [[0, 0], [0.06, 0.35], [0.85, 0]], vol: 0.5 }); return { x, tail: 0.25, wet: 0.2 }; },
  /** A Sapper going down: both hands raking, its breath hard and quick. */
  dig() { const x = buf(1.45); for (let i = 0; i < 4; i++) { drag(x, i * 0.31, 0.3, 0.75, wrr(900, 1500)); clods(x, i * 0.31 + 0.16, 0.18, 6, 0.32); knock(x, i * 0.31 + 0.02, [260, 520, 1400], 0.01, 0.25); } for (let i = 0; i < 2; i++) throat(x, { at: 0.18 + i * 0.62, dur: 0.4, f0: 0, size: 1.12, mouth: [[0, i ? 'e' : 'o'], [0.4, 'uh']], env: [[0, 0], [0.12, 0.5], [0.4, 0]] }); return { x, tail: 0.45, wet: 0.3 }; },
  /** Under you: nails along the stone, and something being said. */
  under() { const x = buf(1.3); drag(x, 0.0, 0.5, 1.2, 700); drag(x, 0.55, 0.55, 1.1, 620); for (let i = 0; i < 3; i++) knock(x, wrr(0.1, 1), [170, 330], 0.02, 0.6); whisper(x, 0.15, 0.85, { size: 1.15, pace: 0.8, vol: 0.9 }); dull(x, 620); return { x, tail: 0.6, wet: 0.4 }; },
  /** Up: the ground opens, and it takes its first breath in a long time. */
  up() { const x = buf(1.5); boom(x, 0, 60, 0.7, 0.8); clods(x, 0, 0.7, 26, 0.5); throat(x, { at: 0.3, dur: 0.85, f0: [[0, 210], [0.85, 330]], size: 1.1, rough: 0.75, tight: 0.35, breath: 4.5, mouth: [[0, 'uh'], [0.4, 'a'], [0.85, 'i']], env: [[0, 0], [0.55, 0.62], [0.78, 0.7], [0.85, 0]] }); return { x, tail: 0.7, wet: 0.35 }; },
  /** One of them dying: the air going out of it, a voice in it at the last, then hands dragging it off. */
  death(o) { const k = o.big ? 1.36 : wrr(0.92, 1.08), f = (o.big ? 78 : wrr(150, 190)), x = buf(2.6); throat(x, { dur: 1.15, f0: [[0, f * 1.15], [0.2, f * 1.25], [1.15, f * 0.6]], size: k, rough: 0.5, tight: 0.35, edge: 0.35, breath: 2.4, mouth: [[0, 'e'], [0.25, 'a'], [1.15, 'uh']], env: [[0, 0], [0.08, 0.8], [0.45, 0.6], [1.15, 0]] }); for (let i = 0; i < 5; i++) knock(x, 0.75 + i * wrr(0.05, 0.09), [420, 900, 1700], 0.007, 0.14 * (1 - i * 0.15)); drag(x, 1.25, 0.5, 0.45, 800 / k); drag(x, 1.85, 0.55, 0.32, 700 / k); return { x, tail: 1.0, wet: 0.45 }; },
  /** It has seen you: one small breath in, and a click. */
  look() { const x = buf(0.6); throat(x, { dur: 0.36, f0: 0, mouth: [[0, 'u'], [0.36, 'i']], env: [[0, 0], [0.28, 0.45], [0.36, 0]] }); knock(x, 0.44, [1500, 2600], 0.006, 0.28); return { x, tail: 0.8, wet: 0.5 }; },
  /** The Harrow, not yet in sight: a great many throats breathing as one, in, and then out. */
  breath() { const x = buf(6); for (let i = 0; i < 7; i++) { const s = i < 4 ? wrr(1.6, 1.95) : wrr(0.9, 1.2), v = i < 4 ? 0.55 : 0.16, d = wrr(0, 0.2); throat(x, { at: d, dur: 2.3, f0: 0, size: s, mouth: [[0, 'u'], [2.3, 'uh']], env: [[0, 0], [1.8, v], [2.3, 0]] }); throat(x, { at: 2.6 + d, dur: 3, f0: i < 4 ? [[0, wrr(38, 46)], [3, 31]] : 0, size: s, rough: 0.75, tight: 0.3, breath: 5, mouth: [[0, 'a'], [3, 'o']], env: [[0, 0], [0.5, v], [3, 0]] }); } return { x, tail: 1.8, wet: 0.7, dark: 1500 }; },
  /** The Harrow comes up: the rock groans, and the voices in it start, one after another, until they're all of them at it. */
  harrow() { const x = buf(4); boom(x, 1.5, 48, 1.5, 0.75); clods(x, 1.4, 1.8, 60, 0.5, 300); air(x, { dur: 3.4, f: [[0, 60], [1.6, 170], [3.4, 80]], q: 0.8, mode: 0, env: [[0, 0], [1.5, 1.5], [3.4, 0]] }); choir(x, 0.25, 3.5, [[0, 1], [1.6, 1.25], [2.6, 1.7], [3.5, 1.5]], 10, 0.55); throat(x, { at: 1.5, dur: 2.2, f0: [[0, 40], [1, 62], [2.2, 36]], size: 1.9, rough: 0.7, tight: 0.85, edge: 0.5, breath: 1.6, mouth: [[0, 'o'], [0.9, 'a'], [2.2, 'o']], env: [[0, 0], [0.7, 1], [2.2, 0]], vol: 1.1 }); return { x, tail: 2, wet: 0.55, dark: 2200 }; },
  /** Up on its back legs, its head thrown back: the scream, the big throat and all the small ones on it. Cut off by the slam. */
  harrowcry() { const x = buf(1.25); throat(x, { dur: 1.2, f0: [[0, 74], [0.45, 190], [0.95, 255], [1.2, 230]], size: 1.5, rough: 0.6, tight: 0.95, edge: 1, breath: 1.6, mouth: [[0, 'o'], [0.4, 'a'], [1.2, 'e']], env: [[0, 0], [0.35, 0.6], [0.9, 1], [1.15, 1], [1.2, 0]] }); choir(x, 0.2, 1, [[0, 1.2], [0.7, 2.1], [1, 2.2]], 8, 0.55); return { x, tail: 1.4, wet: 0.5, dark: 3000 }; },
  /** Both hands come down. */
  harrowslam() { const x = buf(1.6); boom(x, 0, 46, 1.4, 1.25); clods(x, 0, 0.9, 40, 0.6, 380); for (let i = 0; i < 14; i++) knock(x, wrr(0, 0.05), [wrr(300, 900), wrr(1000, 2200)], 0.012, 0.3); throat(x, { at: 0.02, dur: 0.7, f0: [[0, 70], [0.7, 38]], size: 1.8, rough: 0.7, tight: 0.7, breath: 2, mouth: [[0, 'a'], [0.7, 'o']], env: [[0, 0.8], [0.7, 0]] }); return { x, tail: 1.4, wet: 0.45, dark: 1800 }; },
  /** It falls: the long groan down, the voices going out one at a time, the weight of it landing, and one last breath out. */
  harrowdown(o) { const T = o.T || { shatter: 0.9, thud: 1.9, burst: 2.8 }, x = buf(T.burst + 2.6), n = 9; throat(x, { dur: T.thud, f0: [[0, 150], [0.35, 170], [T.thud, 42]], size: 1.75, rough: 0.65, tight: 0.8, edge: 0.5, breath: 1.6, mouth: [[0, 'e'], [0.4, 'a'], [T.thud, 'o']], env: [[0, 0], [0.12, 1], [T.shatter, 0.75], [T.thud, 0]] }); for (let i = 0; i < n; i++) { const d = T.shatter + (T.burst + 0.6 - T.shatter) * (i + 1) / n; voice1(x, 0.05 + i * 0.03, d, wrr(130, 330), [[0, 1.3], [d, 0.8]], wrr(0.85, 1.15), 0.24); } boom(x, T.thud, 44, 1.6, 1.2); clods(x, T.thud, 0.9, 40, 0.55, 340); for (let i = 0; i < 12; i++) knock(x, T.thud + wrr(0, 0.12), [wrr(260, 700), wrr(900, 1700)], 0.014, 0.3); throat(x, { at: T.burst + 0.1, dur: 2.2, f0: 0, size: 1.7, mouth: [[0, 'a'], [2.2, 'u']], env: [[0, 0], [0.35, 0.5], [2.2, 0]] }); return { x, tail: 2.2, wet: 0.6, dark: 2000 }; },
  /** The Lantern, coming over: a long thin call from high up, answered by two or three more inside it. */
  lantern() { const x = buf(2.6); throat(x, { dur: 2.3, f0: [[0, 176], [0.7, 262], [1.3, 247], [2.3, 148]], size: 1.12, rough: 0.28, tight: 0.3, breath: 2.6, mouth: [[0, 'u'], [0.7, 'o'], [1.5, 'a'], [2.3, 'uh']], env: [[0, 0], [0.5, 0.6], [1.3, 0.75], [2.3, 0]] }); choir(x, 0.35, 2.1, [[0, 1.1], [0.8, 1.5], [2.1, 0.9]], 4, 0.3); return { x, tail: 1.8, wet: 0.7, dark: 1900 }; },
  /** One beat of its wings: skin filling with air, and a slow push. */
  lanternwing() { const x = buf(0.95), p = wrr(0.9, 1.12); air(x, { dur: 0.85, f: [[0, 120 * p], [0.3, 330 * p], [0.85, 90 * p]], q: 0.6, mode: 0, env: [[0, 0], [0.28, 1], [0.45, 0.5], [0.85, 0]] }); air(x, { at: 0.2, dur: 0.18, f: [[0, 900 * p], [0.18, 420 * p]], q: 0.7, env: [[0, 0], [0.03, 0.22], [0.18, 0]] }); return { x, tail: 0.4, wet: 0.25, dark: 1200 }; },
  /** Shot down: the call breaking, falling with it, the body landing, and the last air out of it. T: when it lands. */
  lanterndown(o) { const T = (o.T && o.T.thud) || 1.1, x = buf(T + 2.2); throat(x, { dur: T + 0.05, f0: [[0, 240], [0.18, 330], [T, 92]], size: 1.15, rough: 0.5, tight: 0.6, edge: 0.4, breath: 1.7, mouth: [[0, 'e'], [0.25, 'a'], [T, 'o']], env: [[0, 0], [0.06, 0.9], [T * 0.7, 0.7], [T + 0.05, 0]] }); choir(x, 0.05, T, [[0, 1.6], [T, 0.8]], 4, 0.35); boom(x, T, 58, 0.9, 0.9); clods(x, T, 0.6, 18, 0.35, 340); throat(x, { at: T + 0.35, dur: 1.5, f0: 0, size: 1.35, mouth: [[0, 'a'], [1.5, 'u']], env: [[0, 0], [0.25, 0.4], [1.5, 0]] }); return { x, tail: 1.5, wet: 0.5, dark: 2200 }; },
  /** The Leech drinking: a hum with the mouth shut, two or three of them on nearly the same note (loops; the game climbs it). */
  hum() { const d = 4, x = buf(d + 0.5); for (const [f, v] of [[98, 1], [99.3, 0.7], [147.6, 0.35]]) throat(x, { dur: d + 0.5, f0: f, size: 1.05, rough: 0.06, tight: 0.2, breath: 0.25, mouth: [[0, 'm']], bw: [60, 200, 300, 400], env: [[0, v], [d + 0.5, v]] }); const y = buf(d), m = Math.floor(0.5 * WH_SR); for (let i = 0; i < y.length; i++) y[i] = i < m ? x[i] * Math.sqrt(i / m) + x[y.length + i] * Math.sqrt(1 - i / m) : x[i]; return { x: y, tail: 0, wet: 0 }; },
};
function voice1(x, at, d, f, gl, size, v) { throat(x, { at, dur: d, f0: gl.map(([t, k]) => [t, f * k]), size, rough: 0.35, tight: 0.35, breath: 1.3, mouth: [[0, 'u'], [d * 0.4, wr() < 0.5 ? 'a' : 'o'], [d, 'e']], env: [[0, 0], [d * 0.3, v], [d * 0.85, v * 0.8], [d, 0]] }); }
/** Many throats: each on a note of its own, all sliding the same way. */
function choir(x, at, dur, glide, n, vol) { for (let i = 0; i < n; i++) { const d0 = i / n * dur * 0.45, d = dur - d0; voice1(x, at + d0, d, wrr(95, 240), glide.map(([t, k]) => [Math.max(0, t - d0), k * wrr(0.97, 1.03)]), wrr(0.85, 1.2), vol / Math.sqrt(n) * 1.5); } }

/** Loudness, each against the rest of the game's mix (whitehands/levels.js prints the old voices' own, to compare). */
const WH_GAIN = { scuttler: 0.1, answer: 0.12, bite: 0.13, brute: 0.26, growl: 0.22, leech: 0.12, leechoff: 0.12, spit: 0.14, splat: 0.09, dig: 0.13, under: 0.12, up: 0.32, breath: 0.32, death: 0.17, look: 0.08, harrow: 0.8, harrowcry: 0.75, harrowslam: 0.55, harrowdown: 0.8, hum: 0.07, lantern: 0.24, lanternwing: 0.075, lanterndown: 0.42 };
/** Make a voice: { L, R, len }. seed: which take. */
function whVoice(name, o = {}, seed = 1) {
  whSeed(seed * 7919 + name.length * 104729 + name.charCodeAt(0) * 31 + (o.n || 0) * 17);
  const v = WH[name](o); let pk = 0; for (const s of v.x) pk = Math.max(pk, Math.abs(s)); const g = 1 / (pk || 1); for (let i = 0; i < v.x.length; i++) v.x[i] *= g;
  const [L, R] = v.wet ? cave(v.x, v.tail, v.wet, v.dark) : [v.x, v.x]; let p2 = 0; for (const c of [L, R]) for (const s of c) p2 = Math.max(p2, Math.abs(s));
  const k = 0.9 / p2, F = Math.floor(0.02 * WH_SR); for (const c of new Set([L, R])) for (let i = 0; i < c.length; i++) c[i] = c[i] * k * (v.wet ? Math.min(1, (c.length - i) / F) : 1); // (even peaks; nothing cut off with a click)
  return { L, R, len: L.length / WH_SR };
}
/** Takes of each, made as they're first wanted (whWarm: one of each ahead of time, a few milliseconds here and there). */
const _whTakes = new Map();
function whTake(name, o = {}, take = 0) {
  const key = [name, o.n ? (o.n < 3 ? 1 : o.n < 8 ? 5 : 14) : '', o.thud ? 't' : '', o.big ? 'b' : '', o.at || '', o.T ? Object.values(o.T).map((v) => v.toFixed(2)) : '', take].join('|');
  if (!_whTakes.has(key)) { if (_whTakes.size > 90) _whTakes.delete(_whTakes.keys().next().value); _whTakes.set(key, whVoice(name, o, take + 1)); }
  return _whTakes.get(key);
}
/** Play a voice into node D of an audio context now: how long it lasts (s). */
function whPlay(ac, D, name, o = {}) {
  const v = whTake(name, o, Math.floor(Math.random() * (/^harrow/.test(name) ? 1 : 3)));
  if (!v.ab) { v.ab = ac.createBuffer(2, v.L.length, WH_SR); v.ab.getChannelData(0).set(v.L); v.ab.getChannelData(1).set(v.R); }
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = v.ab; s.playbackRate.value = /^harrow/.test(name) ? 1 : 0.94 + Math.random() * 0.12; g.gain.value = WH_GAIN[name] || 0.1; s.connect(g).connect(D); s.start();
  return v.len;
}
function whWarm() { const L = Object.keys(WH).filter((n) => n !== 'answer' && n !== 'harrowdown' && n !== 'lanterndown').map((n) => [n, {}]); L.push(['scuttler', { n: 5 }], ['scuttler', { n: 14 }], ['brute', { thud: 1 }], ['death', { big: 1 }]); const step = () => { const q = L.shift(); if (!q) return; whTake(q[0], q[1], 0); setTimeout(step, 90); }; setTimeout(step, 400); }
return { whVoice, whTake, whPlay, whWarm, WH, WH_SR, WH_GAIN };
})();
if (typeof module !== 'undefined') module.exports = { whVoice, WH, WH_SR, WH_GAIN };

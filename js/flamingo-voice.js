'use strict';
/*
 * The flamingos' voices (the owner's pick, Dec 26 2026: "clear honks"; js/salt-life-ui.js scares them up, `sfx('flamingos')` in js/audio.js plays
 * this). No recording: each call is worked out sample by sample, the way the bird makes it. Two membranes in its throat a little out of step (they
 * beat against each other), no two pulses quite alike, breath through them, a windpipe that rings, and a bill that opens. The pitch hardly moves
 * within a call; a pitch that slides is what makes a honk sound like a squeaky toy.
 *
 * A whole flock takes about a third of a second to work out, so it is done ahead, one call at a time between frames (flamingoReady, from
 * saltLifeWatch), and two are kept waiting. Sound only: it uses no numbers from the game and touches nothing in it.
 */
const FLAMINGO = {
  sr: 32000, secs: 4.6, birds: 7, calls: 3.5, // (samples and seconds a flock; how many call; seconds until the last call)
  seeds: [4, 6, 3, 52, 23, 64, 61, 33], // (the takeoffs, one after another: the first three are the ones the owner heard)
  keep: 2, wait: [], last: null, n: -1, busy: false,
  // Eight birds to pick from: their numbers in the order of `is`. b1..b3: what the bill and nose let through (Hz, sharpness q, loudness g), times
  // `op` once it is open. d1, gap, d2: the two parts of the honk (seconds), p1 and l1 the first one's pitch and loudness.
  // Don't round them: a pulse more or less in a call gives every sound after it other chances, and it is no longer the one that was picked.
  is: ['f0', 'right', 'tube', 'breath', 'rough', 'shim', 'jit', 'wall', 'hp', 'thru', 'drive', 'up', 'fall', 'att', 'rel', 'b1', 'op', 'q1', 'b2', 'q2', 'g2', 'b3', 'q3', 'g3', 'd1', 'gap', 'd2', 'p1', 'l1'],
  low: [
    [402.291288, 0.857821858, 0.3, 0.1, 0.357711892, 0.147791862, 0.0302407797, 0.213940271, 305.876765, 0.02, 2.16580066, 0.0449390884, 0.07, 0.0228076597, 0.0729299234, 913.07586, 1.11933997, 2.54354493, 1478.00829, 7.3750093, 1.21595262, 3445, 5.68231369, 0.0880400712, 0.0803623553, 0.00855070211, 0.218540848, 0.716442221, 0.587625473],
    [402.291288, 0.677921468, 0.330859021, 0.1, 0.341186687, 0.147791862, 0.0302407797, 0.213940271, 305.876765, 0.02, 1.73844769, 0.00986803596, 0.07, 0.0225564421, 0.0729299234, 913.07586, 1.10533635, 2.54354493, 1462.5003, 7.3750093, 1.26574444, 3575.99546, 5.68231369, 0.124921015, 0.0746927581, 0.00140713826, 0.234192207, 0.691693047, 0.534483568],
    [403.611096, 0.857821858, 0.3, 0.1, 0.39276064, 0.152264496, 0.030038399, 0.2, 305.876765, 0.02, 2.16580066, 0.0156470416, 0.07, 0.0211944451, 0.0729299234, 913.07586, 1.09964193, 3.29019159, 1478.00829, 6.88791953, 0.811200992, 3398.75876, 5.68231369, 0.0880400712, 0.0803623553, 0.00855070211, 0.218540848, 0.731192037, 0.687663782],
    [405.634513, 0.798104092, 0.327883568, 0.1, 0.323288115, 0.107484707, 0.0302407797, 0.21332972, 349.476353, 0.0380389741, 2.15921418, 0.0219591467, 0.07, 0.0222250918, 0.0729299234, 913.07586, 1.0737614, 2.07831518, 1478.00829, 7.3750093, 1.26574444, 3575.99546, 5.78722564, 0.05, 0.0808441202, 0.00720999843, 0.201642137, 0.691693047, 0.739813218],
  ],
  high: [
    [432.040186, 0.990544622, 0.3, 0.159982994, 0.377477268, 0.201932107, 0.004, 0.773129244, 535.927837, 0.101399915, 1.3513359, 0.1, 0.08, 0.0305438409, 0.0897947373, 1095.02129, 1.21644026, 2.83129721, 1300, 7.90397779, 1.08480021, 3301.36035, 5.42141936, 0.494175343, 0.05, 0, 0.164259197, 0.970689987, 0.3],
    [432.040186, 1, 0.3, 0.159982994, 0.377477268, 0.201932107, 0.004, 0.760235503, 524.228784, 0.101399915, 2.06970815, 0.1, 0.08, 0.0327276694, 0.092332934, 1100, 1.18105591, 2.59419516, 1355.61929, 7.90397779, 1.0675868, 3313.97396, 5.7909155, 0.467172765, 0.05, 0, 0.164259197, 0.980760002, 0.3],
    [432.040186, 0.977841225, 0.3, 0.283732036, 0.349326681, 0.193746544, 0.00403381603, 0.8, 498.390915, 0.0763798535, 2.2253261, 0.1, 0.08, 0.0320495906, 0.106978353, 1094.16517, 1.24023105, 2.06300175, 1359.01238, 7.90397779, 1.17582276, 3289.05068, 5.24138253, 0.465301037, 0.05, 0.0075789487, 0.191871237, 0.979149688, 0.370666076],
    [432.040186, 1, 0.3, 0.159982994, 0.377477268, 0.193746544, 0.004, 0.773623308, 462.240987, 0.0807790615, 2.2253261, 0.1, 0.08, 0.0328442852, 0.100765414, 1094.16517, 1.18105591, 2.06300175, 1359.01238, 8.57319156, 1.22412844, 3289.05068, 5.61739796, 0.424548845, 0.0524741304, 0, 0.199513814, 0.975199988, 0.3],
  ],
};

/** Numbers from 0 to 1, the same for the same seed. */
function flamingoRnd(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** One call of a bird with the numbers p, "ka-ha": a Float32Array, its loudest sample 1. */
function flamingoCall(p, seed) {
  const sr = FLAMINGO.sr, r = flamingoRnd(seed), n = Math.ceil((p.d1 + p.gap + p.d2 + 0.12) * sr), out = new Float32Array(n), W = 44100 / sr, PI = Math.PI;
  const parts = [[0, p.d1, p.p1, p.l1, 0, 0.4], [p.d1 + p.gap, p.d1 + p.gap + p.d2, 1, 1, 0.4, 1]]; // [from, to, pitch, loud, bill open from, to]
  const bill = [[p.b1, p.q1, 1], [p.b2, p.q2, p.g2], [p.b3, p.q3, p.g3]], ring = [[0, 0], [0, 0], [0, 0]];
  const D = Math.max(8, Math.round(2 * p.tube / 350 * sr)), pipe = new Float32Array(D), hp = Math.min(0.5, 6.283 * p.hp / sr);
  const side = [{ ph: r(), a: 1, w: 1, k: 0, d: 0 }, { ph: r(), a: 1, w: 1, k: 0, d: 0 }];
  let at = 0, l1 = 0, l2 = 0, air = 0, flow = 0, tilt = 0, dc = 0, dc2 = 0, env = 0, open = 0, top = 1e-6;
  for (let k = 0; k < n; k++) {
    const t = k / sr; let e = 0, pit = 1, op = open;
    for (const [a, b, pp, loud, o0, o1] of parts) {
      if (t < a || t >= b) continue;
      const u = (t - a) / (b - a);
      e = loud * Math.min(1, (t - a) / p.att) * Math.pow(Math.min(1, (b - t) / p.rel), 0.8) * (0.86 + 0.14 * Math.sin(PI * Math.min(1, u * 1.2)));
      pit = pp * (1 - p.up * Math.exp(-(t - a) / 0.012)) * (1 - p.fall * Math.pow(u, 4)); op = o0 + (o1 - o0) * Math.min(1, u * 2.2);
    }
    env += (e - env) * (e > env ? 0.02 : 0.004) * W; open += (op - open) * 0.004 * W;
    // The two membranes: each opens slowly and snaps shut, sooner the louder it is.
    const hard = Math.min(1, env), duty = 0.62 - 0.22 * hard; let src = 0, gate = 0;
    for (let q = 0; q < 2; q++) {
      const s = side[q]; s.d += (r() - 0.5) * 0.0016 - s.d * 0.0012;
      s.ph += p.f0 * pit * (q ? p.beat : 1) * (1 + s.d) * (0.94 + 0.06 * hard) * s.w / sr;
      if (s.ph >= 1) { s.ph -= 1; s.k++; s.a = (1 - (s.k & 1 ? p.rough : 0)) * (1 + (r() - 0.5) * 2 * p.shim); s.w = 1 + (r() - 0.5) * 2 * p.jit; }
      const u = s.ph / duty, g = u >= 1 ? 0 : u < 0.7 ? 0.5 - 0.5 * Math.cos(PI * u / 0.7) : Math.cos(PI / 2 * (u - 0.7) / 0.3);
      src += g * s.a * (q ? p.right : 1); gate = Math.max(gate, g);
    }
    air += (r() * 2 - 1 - air) * 0.6;
    tilt += (((src - flow) * 9 + air * p.breath * (0.25 + gate)) * env - tilt) * (0.18 + 0.5 * hard); flow = src; // (heard: how the flow changes)
    // The windpipe: a wave runs up it, and part comes back from the bill, turned over and duller.
    const back = pipe[at]; l1 += (back - l1) * 0.55; l2 += (l1 - l2) * 0.75;
    const y = tilt - l2 * p.wall; pipe[at] = Math.tanh(y * 0.8) / 0.8; at = (at + 1) % D;
    // The bill and the nose: three broad peaks that move up as it opens.
    const z = back * 0.35 + (y - back) * 0.1; let w = z * p.thru;
    for (let b = 0; b < 3; b++) {
      const [f, Q, G] = bill[b], s = ring[b], a = 2 * Math.sin(PI * Math.min(f * (1 + (p.op - 1) * open), sr / 6) / sr);
      s[1] += a * (z - s[0] - s[1] / Q); s[0] += a * s[1]; w += (b === 1 ? -1.4 : 1.4) * s[1] * G / Q;
    }
    w = Math.tanh(w * p.drive); dc += (w - dc) * hp; dc2 += (w - dc - dc2) * hp;
    out[k] = w - dc - dc2; top = Math.max(top, Math.abs(out[k]));
  }
  for (let k = 0; k < n; k++) out[k] /= top;
  return out;
}
/** One foot slapping the water: the slap, the hollow it leaves, a few drops. */
function flamingoFoot(r) {
  const sr = FLAMINGO.sr, o = new Float32Array(Math.round(0.16 * sr)), f0 = 1500 + r() * 900; let l = 0, b = 0, h = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, w = r() * 2 - 1, k = 2 * Math.sin(Math.PI * (f0 * Math.exp(-t / 0.045) + 380) / sr);
    b += k * (w - l - b * 0.9); l += k * b; h += (w - h) * 0.5;
    o[i] = b * 0.7 * Math.min(1, t / 0.0015) * Math.exp(-t / 0.028) + (w - h) * 0.1 * Math.min(1, t / 0.02) * Math.exp(-t / 0.05) + 0.25 * Math.sin(6.283 * (170 - 300 * t) * t) * Math.exp(-t / 0.02);
  }
  return o;
}
/** One beat of long wings: a soft push of air, and feathers rustling at its end. */
function flamingoWing(r) {
  const sr = FLAMINGO.sr, o = new Float32Array(Math.round(0.2 * sr)), m = 0.065 + r() * 0.02; let l1 = 0, l2 = 0, p = 0, dc = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / sr, w = r() * 2 - 1, e = Math.exp(-Math.pow((t - m) / 0.034, 2));
    l1 += (w - l1) * (0.05 + 0.09 * e); l2 += (l1 - l2) * 0.12; p += (w - p) * 0.3; dc += (l2 - dc) * 0.06;
    o[i] = (l2 - dc) * 5 * e + (p - l1) * 0.09 * Math.exp(-Math.pow((t - m - 0.03) / 0.016, 2));
  }
  return o;
}
/** Sound c into d at `at` seconds, g loud. far (0 to 1): its highs are lost in the air. The water sends some of it back. */
function flamingoAdd(d, c, at, g, far) {
  const sr = FLAMINGO.sr, i0 = Math.round(at * sr), a = 1 - Math.exp(-6.283 * (9000 - 6800 * far) / sr), e = Math.round((0.004 + 0.007 * far) * sr); let l = 0;
  for (let i = 0, k = i0; i < c.length && k < d.length; i++, k++) { l += (c[i] - l) * a; d[k] += l * g; if (k + e < d.length) d[k + e] += l * g * 0.28; }
}
/** A whole flock taking off: honks one over another and fading as it goes, feet over the water, then wings. It stops after each piece; its value is the sound. */
function* flamingoFlock(seed) {
  const F = FLAMINGO, sr = F.sr, T = F.calls, r = flamingoRnd(seed), d = new Float32Array(Math.round(F.secs * sr));
  for (let b = 0; b < F.birds; b++) {
    const far = b < 2 ? r() * 0.2 : 0.25 + r() * 0.75, g = (1 - 0.72 * far) * 0.55, set = b % 3 === 1 ? F.high : F.low, own = {};
    set[Math.floor(r() * set.length)].forEach((v, k) => { own[F.is[k]] = v; });
    own.f0 *= 0.92 + r() * 0.16; own.beat = 1.004 + r() * r() * 0.022; own.b1 *= 0.93 + r() * 0.14; own.b2 *= 0.95 + r() * 0.1; own.tube *= 0.92 + r() * 0.16;
    let at = b ? 0.12 + r() * 0.9 : 0.03, k = 0; const up = 0.35 + r() * 0.5; // (when it is in the air)
    while (at < T) {
      const u = at / T, len = 0.92 + r() * 0.2, one = r() < 0.25; // (one: a single honk)
      const c = flamingoCall({ ...own, f0: own.f0 * (0.97 + r() * 0.06), d1: own.d1 * len, d2: own.d2 * len * (one ? 0.8 : 1), l1: one ? 0.05 : own.l1 }, seed * 977 + b * 31 + k++);
      flamingoAdd(d, c, at, g * (0.75 + r() * 0.35) * Math.pow(1 - u, 0.55), Math.min(1, far + u * 0.45));
      at += c.length / sr + 0.42 * (0.3 + r()) + u * 0.5; yield null;
    }
    for (let j = 0, s = up - 0.25 + r() * 0.1, st = 0.15; j < 7 + r() * 3; j++, s += st, st *= 0.94) flamingoAdd(d, flamingoFoot(r), Math.max(0, s), g * (0.34 - j * 0.03) * (0.8 + r() * 0.4), far);
    yield null;
    const per = 0.2 + r() * 0.035;
    for (let s = up - 0.3; s < T; s += per * (1 + 0.02 * r())) if (s > 0) flamingoAdd(d, flamingoWing(r), s, g * 0.3 * Math.pow(1 - s / T, 0.8), far);
    yield null;
  }
  // The open air: a faint, short tail.
  const dry = d.slice();
  for (const [t, g] of [[0.031, 0.07], [0.053, 0.055], [0.079, 0.045], [0.117, 0.035], [0.163, 0.025], [0.223, 0.016]]) {
    for (let i = 0, k = Math.round(t * sr), l = 0; k < d.length; i++, k++) { l += (dry[i] - l) * 0.22; d[k] += l * g; }
    yield null;
  }
  for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * 1.25) * Math.min(1, (d.length - i) / (0.4 * sr));
  return d;
}
/** Works out the next takeoffs between frames, until `keep` are waiting. (Not with the sound off.) */
function flamingoReady() {
  const F = FLAMINGO; if (F.busy || F.wait.length >= F.keep || !AUDIO.on || !(AUDIO.fx > 0)) return;
  F.busy = true; F.n = (F.n + 1) % F.seeds.length; const work = flamingoFlock(F.seeds[F.n]);
  const step = () => { const s = work.next(); if (s.done) { F.wait.push(s.value); F.busy = false; } else setTimeout(step, 30); };
  setTimeout(step, 30);
}
/** The next takeoff; the last one again if no new one is ready; null in a game's first seconds. */
function flamingoTake() { const F = FLAMINGO; return (F.last = F.wait.shift() || F.last); }

'use strict';
/*
 * What is heard below ground: a Tunneler digging, a tunnel or a cave's roof falling in, the Warhead Hauler driving and its blast. Made live with
 * the synth of js/audio.js, which calls digSounds (updateBeds, while a game with caves is on) and caveSfx (its list of sounds).
 */
const CAVE_SND = { dig: 0, truck: 0, tick: 0 };

/** Every frame: the digs and Warhead Haulers in view, each on its own beat. */
function digSounds(dt) {
  const C = CAVE_SND; C.dig -= dt; C.truck -= dt; C.tick -= dt;
  if (!ugOn()) return;
  const near = (test) => { let best = null, bd = Infinity; for (const u of S.bots) { if (u.dead || !test(u) || !(isMe(u.owner) || UI.watch || brockHeard(u))) continue; const d = dist2(u.x, u.y, R.cam.x, R.cam.y); if (d < bd) { bd = d; best = u; } } return best; };
  if (C.dig <= 0) {
    C.dig = 0.62;
    const u = near((v) => BOTS[v.type].tunneler && v.tnF && v.task && v.task.type === 'bore' && v.working);
    if (u) sfx('bore', u.x, u.y);
  }
  if (S.brock && C.truck <= 0) {
    C.truck = 0.55;
    const u = near((v) => v.type === 'bombtruck');
    if (u) { if (u.vel > 0.05) sfx('btruck', u.x, u.y); if (C.tick <= 0) { C.tick = 0.9 + Math.random() * 1.6; sfx('geiger', u.x, u.y); } }
  }
}
/** Can you see robot u, someone else's, where it is? */
function brockHeard(u) { return !S.brock || brockSees(ME, botTile(u)); }

/** One of them (kind), into D; far 0 to 1. */
function caveSfx(kind, D, far) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  if (kind === 'bore') { // a big drum grinding into rock, stones breaking off it
    _noise(0.72, 0.05, { type: 'lowpass', freq: rnd(210, 260), to: 170, attack: 0.16, dest: D });
    _noise(0.6, 0.016, { type: 'bandpass', freq: rnd(620, 760), to: 540, q: 1.6, attack: 0.12, dest: D });
    _tone(rnd(44, 48), 0.66, 'sine', 0.05, 42, 0, D);
    if (Math.random() < 0.6) for (let k = 0; k < 3; k++) _noise(rnd(0.03, 0.07), 0.028, { type: 'bandpass', freq: rnd(700, 1700), q: 1.5, attack: 0.002, delay: rnd(0.05, 0.6), dest: D });
  } else if (kind === 'cavefall') { // the roof lets go: a crack, tons of rock coming down, then gravel running
    _noise(0.12, 0.14, { type: 'bandpass', freq: 1300, to: 500, q: 0.9, attack: 0.002, dest: D });
    _noise(2.1, 0.24, { type: 'lowpass', freq: 520, to: 60, attack: 0.05, delay: 0.06, dest: D });
    _tone(58, 1.3, 'sine', 0.2, 28, 0.08, D);
    for (let k = 0; k < 9; k++) { const at = 0.15 + k * 0.13 + rnd(0, 0.08); _noise(rnd(0.07, 0.15), 0.12 * (1 - k / 12), { type: 'bandpass', freq: rnd(220, 700), q: 1.1, attack: 0.002, delay: at, dest: D }); }
    for (let k = 0; k < 12; k++) _noise(rnd(0.02, 0.05), 0.03 * (1 - k / 16), { type: 'bandpass', freq: rnd(1200, 2600), q: 1.6, attack: 0.002, delay: 1.1 + k * 0.11 + rnd(0, 0.09), dest: D });
  } else if (kind === 'cavenuke') { // the blast with rock all round it: no wind, a hard thump, the roar going down the tunnels, then the roof
    blast(D, { size: 2.8, far: Math.min(far, 0.4), deep: true });
    _tone(30, 5, 'sine', 0.34, 20, 0.1, D);
    _noise(5.5, 0.2, { type: 'lowpass', freq: 420, to: 40, attack: 0.25, delay: 0.25, dest: D });
    for (const [at, k] of [[0.7, 1], [1.3, 0.6], [2.1, 0.35]]) _noise(0.8, 0.14 * k, { type: 'lowpass', freq: 300, to: 60, attack: 0.06, delay: at, dest: D });
    for (let k = 0; k < 16; k++) _noise(rnd(0.05, 0.14), 0.09 * (1 - k / 20), { type: 'bandpass', freq: rnd(200, 900), q: 1.2, attack: 0.002, delay: 1 + k * 0.17 + rnd(0, 0.12), dest: D });
    duckMusic(0.2, 5);
  } else if (kind === 'btruck') { // a heavy diesel at low revs
    _noise(0.62, 0.035, { type: 'lowpass', freq: 190, to: 160, attack: 0.12, dest: D });
    for (let k = 0; k < 5; k++) _tone(rnd(50, 54), 0.1, 'triangle', 0.04, 44, k * 0.115, D);
  } else if (kind === 'geiger') { // its load, counted
    const n = 2 + Math.floor(Math.random() * 5); let at = 0;
    for (let k = 0; k < n; k++) { _noise(0.012, 0.03, { type: 'bandpass', freq: 2600, q: 1.4, attack: 0.001, delay: at, dest: D }); at += rnd(0.03, 0.2); }
  }
}

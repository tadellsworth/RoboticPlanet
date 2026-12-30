'use strict';
/*
 * The White Hands' voices in the game (js/murmur-voices.js has how they're made): they take the places of MURMUR_VOICES
 * and the Harrow's own sounds, by the same names, so everything that plays them (murmurVoices, sfx) stays as it is.
 */
for (const n of ['scuttler', 'bite', 'brute', 'growl', 'leech', 'leechoff', 'spit', 'splat', 'dig', 'under', 'up', 'breath', 'death', 'look', 'harrowcry', 'lantern', 'lanternwing']) MURMUR_VOICES[n] = (D, o) => whPlay(AUDIO.ctx, D, n === 'scuttler' && o && o.at ? 'answer' : n, o || {});
/** The Harrow's own (sfx 'harrow', 'harrowslam', 'harrowdown'). */
function whSfx(name, D, o) { whPlay(AUDIO.ctx, D, name, o || {}); return true; }
/** The Leech drinking: they hum, and the note climbs as it fills (as the old mvHum: k 0..1, 0 stops it). */
mvHum = function (h, k, vol, pan, dest) {
  const ac = AUDIO.ctx, t = ac.currentTime;
  if (!k) { if (h) { h.g.gain.setTargetAtTime(0.0001, t, 0.15); setTimeout(() => { try { h.s.stop(); h.g.disconnect(); } catch (e) { /* gone */ } }, 900); } return null; }
  if (!h) {
    const v = whTake('hum'), s = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain(), pn = ac.createStereoPanner ? ac.createStereoPanner() : null, b = ac.createBuffer(1, v.L.length, WH_SR);
    b.getChannelData(0).set(v.L); s.buffer = b; s.loop = true; lp.type = 'lowpass'; g.gain.value = 0.0001; s.connect(lp).connect(g); (pn ? g.connect(pn) : g).connect(dest || AUDIO.fxBus); s.start(); h = { s, lp, g, pn };
  }
  h.s.playbackRate.setTargetAtTime(0.85 + 0.65 * k, t, 0.4); h.lp.frequency.setTargetAtTime(260 + 2200 * k * k, t, 0.3); h.g.gain.setTargetAtTime(WH_GAIN.hum * (0.4 + 0.8 * k) * vol, t, 0.2);
  if (h.pn) h.pn.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan || 0)), t, 0.2);
  return h;
};

// usage (from the repository's root): node renderer/whitehands/levels.js
// Prints how loud each of the game's present voices is (its loudest tenth of a second) and how loud the new one is with its
// WH_GAIN (voices.js), side by side.
const fs = require('fs'), http = require('http'), path = require('path'), { chromium } = require('playwright'), { whVoice, WH_SR, WH_GAIN } = require('./voices.js');
const ROOT = path.join(__dirname, '../..'), win = (x, sr) => { const w = Math.floor(sr * 0.1); let m = 0; for (let i = 0; i + w <= x.length; i += w >> 1) { let s = 0; for (let k = 0; k < w; k++) s += x[i + k] ** 2; m = Math.max(m, s / w); } return Math.sqrt(m); };
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.html') ? 'text/html' : 'text/javascript' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/tools/murmur-voices.html`);
  const old = await p.evaluate(async () => {
    const sr = 44100, out = {}, L = { scuttler: [0.9, { n: 6, dur: 0.55 }], bite: [0.5], brute: [1.6], growl: [1.7], leech: [0.7], leechoff: [1], spit: [0.7], splat: [1], dig: [1.4], under: [1.2], up: [1.3], breath: [6.2], death: [2.8], harrow: [4.5], harrowslam: [2], harrowdown: [5] };
    for (const [n, [len, o]] of Object.entries(L)) { const oc = new OfflineAudioContext(1, sr * len, sr), keep = Object.assign({}, AUDIO); AUDIO.ctx = oc; AUDIO.fx = 1; buildAudioGraph(oc); AUDIO.last = {}; Object.defineProperty(oc, 'state', { get: () => 'running' }); if (MURMUR_VOICES[n]) { const g = oc.createGain(); g.connect(oc.destination); MURMUR_VOICES[n](g, o || {}); } else sfx(n); const B = await oc.startRendering(); Object.assign(AUDIO, keep); const x = B.getChannelData(0), w = 4410; let m = 0; for (let i = 0; i + w <= x.length; i += 2205) { let s = 0; for (let k = 0; k < w; k++) s += x[i + k] ** 2; m = Math.max(m, s / w); } out[n] = Math.sqrt(m); }
    return out;
  });
  await b.close(); srv.close();
  for (const n in old) console.log(n.padEnd(12), 'was', old[n].toFixed(4), 'new', (win(whVoice(n, n === 'scuttler' ? { n: 6 } : {}, 1).L, WH_SR) * WH_GAIN[n]).toFixed(4));
})();

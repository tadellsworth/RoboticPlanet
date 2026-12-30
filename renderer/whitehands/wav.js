// usage: node whitehands/wav.js <out folder> [name ...]   the voices as WAV files, with how loud and how bright each is
const fs = require('fs'), path = require('path'), { whVoice, WH, WH_SR } = require('./voices.js');
const [out, ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const O = { scuttler: [{ n: 1 }, { n: 5 }, { n: 14 }], brute: [{}, { thud: 1 }], death: [{}, { big: 1 }] };
for (const n of only.length ? only : Object.keys(WH)) (O[n] || [{}]).forEach((o, q) => {
  const t0 = Date.now(), { L, R, len } = whVoice(n, o, 1), ms = Date.now() - t0, b = Buffer.alloc(44 + L.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(WH_SR, 24); b.writeUInt32LE(WH_SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
  let s = 0; L.forEach((v, i) => { b.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, 44 + i * 4); b.writeInt16LE(Math.max(-1, Math.min(1, R[i])) * 32767, 46 + i * 4); s += v * v; });
  fs.writeFileSync(path.join(out, `${n}${q ? '-' + (q + 1) : ''}.wav`), b); console.log(n.padEnd(12), JSON.stringify(o).padEnd(14), len.toFixed(2) + ' s', 'rms', Math.sqrt(s / L.length).toFixed(3), ms + ' ms', L.some(Number.isNaN) ? 'NaN!' : '');
});

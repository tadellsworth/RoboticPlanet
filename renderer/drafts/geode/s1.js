const f = (s) => new Function(s);
module.exports = { w: 1024, h: 1536, dpr: +(process.env.D || 1.125), v: process.env.V || 'a', b: 'desert', fq: 36, scenes: [
  { n: 'map-' + (process.env.V || 'a'), x: 24, y: 36, z: 21.3, wait: 2200 },
  { n: 'dark', x: 24, y: 36, z: 21.3, wait: 2200, set: f('GO.bare = true;') },
  { n: 'bright', x: 24, y: 36, z: 21.3, wait: 2200, set: f('GO.bare = true; GO.bright = true;') } ] };

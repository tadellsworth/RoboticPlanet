// The starts a player can pick on Ithaca I (WORLD_STARTS in js/worldmap.js), measured on made maps with the real game code, no browser:
// for each side the ground free to build on and the fields within 30 tiles on foot, the steps to the first masts to take, the territories
// it can walk to, how far the enemy is on foot (-1: over the sea), and when it is dark there. The averages of `seeds` planets.
// Checks that every start stands, that no base lands in the dark, and that neither side has much more ground, fields or nearer masts.
// Usage: node tools/world-starts.js [seeds] [json=FILE] [only=3,6] [try=id:x,y ...] (try: a Command Base's tile instead of the one written, to look for a better one)
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), args = process.argv.slice(2), opt = (k) => { const a = args.find((q) => q.startsWith(k + '=')); return a && a.slice(k.length + 1); };
const files = ['util', 'defs', 'contingency-atlas', 'worldmap', 'ocean', 'ocean-subs', 'ocean-squid', 'ocean-hide', 'ocean-ice', 'ocean-reef', 'ocean-ai', 'forest', 'forest-ai', 'geode', 'geode-ai', 'salt', 'salt-ai', 'caldera', 'stormhold', 'stormhold-ai', 'world', 'path', 'sim', 'ai', 'territories', 'skies', 'missions', 'orders', 'landmarks', 'city', 'walker', 'dam'];
const src = files.map((n) => fs.readFileSync(path.join(root, 'js', n + '.js'), 'utf8')).join('\n');
const seeds = +args[0] || 4, only = opt('only') ? opt('only').split(',').map(Number) : null;
const moved = args.filter((a) => a.startsWith('try=')).map((a) => { const [id, at] = a.slice(4).split(':'); return [id, ...at.split(',').map(Number)]; });
const run = new Function('sfx', 'seeds', 'only', 'moved', src + `
  for (const D of WORLD_STARTS) for (const s of [D.a, D.b]) for (const m of moved) if (m[0] === s[0]) { s[1] = m[1]; s[2] = m[2]; }
  const A = worldLayout(), KEYS = { ore: R_ORE, crystal: R_CRYSTAL, stone: R_BOULDER, stalks: R_STALK, oil: R_OIL }, out = [], R = 30;
  WORLD_STARTS.forEach((D, n) => {
    if (only && !only.includes(n + 1)) return;
    const sides = [D.a, D.b].map(([id]) => ({ id, name: A.list[A.idx.get(id)].name, at: null, land: 0, fields: {}, first: [], foot: 0, rival: 0, dark: [], seeds: 0 }));
    for (let seed = 1; seed <= seeds; seed++) {
      const landing = seed % 2 ? n + 1 : -(n + 1);
      newGame({ shape: SHAPE_PRESETS.findIndex((s) => s.world), seed, size: 5, rough: 2, rich: 2, players: 2, humans: [0, 1], mode: 'versus', difficulty: 'normal', murmur: 'off', victory: 'territories', supply: true, movingNight: true, localStorms: true, landing });
      const Z = walkZones(), bases = S.players.slice(0, 2).map((P) => getE(P.lander));
      if (!S.terr) throw new Error(D.name + ': no territories on planet ' + seed);
      bases.forEach((L, p) => {
        const q = sides[(landing < 0) !== (p === 1) ? 1 : 0], D2 = new Int32Array(S.W * S.H).fill(-1), Q = [];
        if (A.list.find((t) => t.k === S.world.home[p]).id !== q.id) throw new Error(D.name + ': colony ' + p + ' at the wrong end');
        q.seeds++; q.at = [L.x, L.y];
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const t = tIdx(L.x + u, L.y + v); if (walkable(t) && D2[t] < 0) { D2[t] = Math.abs(u) + Math.abs(v); Q.push(t); } }
        for (let h = 0; h < Q.length; h++) A.nb(Q[h], (u) => { if (D2[u] < 0 && walkable(u) && Z[u] === Z[Q[0]]) { D2[u] = D2[Q[h]] + 1; Q.push(u); } });
        for (let j = Math.max(1, L.y - R); j <= Math.min(S.H - 2, L.y + R); j++) for (let i = Math.max(1, L.x - R); i <= Math.min(S.W - 2, L.x + R); i++) {
          const t = tIdx(i, j);
          if (!A.land[t] || dist2(i, j, L.x, L.y) > R * R) continue;
          if (D2[t] >= 0 && S.terrain[t] === T_GROUND && !S.res[t] && !S.ramp[t]) q.land++;
          let near = D2[t] >= 0; A.nb(t, (u) => { if (D2[u] >= 0) near = true; });
          if (near) for (const k in KEYS) if (S.res[t] === KEYS[k]) q.fields[k] = (q.fields[k] || 0) + 1;
        }
        const steps = (x, y) => { let b = -1; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (inMap(x + u, y + v)) { const d = D2[tIdx(x + u, y + v)]; if (d >= 0 && (b < 0 || d < b)) b = d; } return b; };
        const l = S.terr.m.filter((m) => m.o !== p).map((m) => steps(m.x, m.y)).filter((d) => d >= 0).sort((a, b) => a - b);
        q.first.push(l.slice(0, 5)); q.foot += l.length + 1; q.rival += steps(bases[1 - p].x, bases[1 - p].y);
        if (seed <= 2) { const d = []; let was = false; for (let t = 0; t <= 1500; t += 3) { S.time = t; const k = darkAt(L.x, L.y); if (k !== was) d.push(Math.round(t / 6) / 10); was = k; } S.time = 0; q.dark = d.slice(0, 4); }
      });
    }
    for (const q of sides) { q.land = Math.round(q.land / q.seeds); for (const k in q.fields) q.fields[k] = Math.round(q.fields[k] / q.seeds); q.first = [0, 1, 2, 3, 4].map((i) => Math.round(q.first.reduce((s, l) => s + (l[i] ?? 99), 0) / q.seeds)); q.foot = Math.round(q.foot / q.seeds); q.rival = Math.round(q.rival / q.seeds); }
    out.push({ n: n + 1, id: D.id, name: D.name, sides });
  });
  return out;`);
const out = run(() => {}, seeds, only, moved);
let fails = 0;
const check = (name, ok) => { if (!ok) { fails++; console.log('  FAIL ' + name); } };
for (const o of out) {
  console.log(`${o.n}. ${o.name}`);
  for (const q of o.sides) console.log(`   ${q.name.padEnd(16)} ${String(q.at).padEnd(7)} land ${q.land}  fields ${Object.entries(q.fields).map(([k, v]) => k + ' ' + v).join(' ')}  first masts ${q.first.join(' ')}  walks to ${q.foot}  enemy ${q.rival}  dark ${q.dark.join(' ')}`);
  const [a, b] = o.sides, near = (x, y, k) => Math.min(x, y) >= Math.max(x, y) * k, sum = (q) => Object.values(q.fields).reduce((s, v) => s + v, 0), f3 = (q) => q.first[0] + q.first[1] + q.first[2];
  check('building land within a fifth', near(a.land, b.land, 0.8));
  check('fields within a fifth', near(sum(a), sum(b), 0.8));
  check('the first three masts within a third', near(f3(a), f3(b), 0.67));
  check('nobody lands in the dark', a.dark[0] > 0 && b.dark[0] > 0);
}
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out));
console.log(fails ? `world-starts: ${fails} uneven` : 'world-starts: all even');
process.exit(fails && !moved.length ? 1 : 0);

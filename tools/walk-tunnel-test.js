// Dug tunnels as floor on a map with caves (T.wk; js/caves.js: wkSync, wkStep, wkCaveIn, wkGone, wkWays; js/sim.js, the TUNNEL block).
//  1. A tunnel into a cave: floor behind the Tunneler, one portal above and none below; anyone walks through; saves carry it.
//  2. Pause and go on; Collapse puts it all back to rock, never with a robot inside.
//  3. Road and track by hand in it, road all the way through; a truck and a train get through.
//  4. Extra large: two tiles wide, two portals an end; an Ironback and a Harrow fit in it, not in a normal one.
//  5. A Grader's Cave in shuts it and kills foes there; it is dug out by a Grader and by a Tunneler.
//  6. Two tunnels meet; a tunnel branches off another; a portal shot down only shuts that end.
// Usage: node tools/walk-tunnel-test.js [part]   (about a minute; one part alone: a to f)
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const files = eval(/const files = (\[[^\]]*\])/.exec(fs.readFileSync(path.join(__dirname, 'tunnel-cancel-test.js'), 'utf8'))[1]).concat('juggernaut');
const script = new vm.Script(files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n'), { filename: 'terrafall.js' });
const mk = () => { const c = { console, sfx: () => {}, performance, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream }; vm.createContext(c); script.runInContext(c); return c; };
let fails = 0;
const only = process.argv[2] || '';
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };
const run = (code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, mk()));
const part = (k, f) => { if (!only || only === k) f(); };
// (the caves' own floor, with a flat surface over it; caves dug by hand: A at 20,20 and B at 50,20, 5 tiles across)
const FLAT = `
  newGame({ shape: 0, seed: 11, size: 3, rough: 0, rich: 2, players: 2, mode: 'versus', difficulty: 'normal', murmur: 'off', events: false, caves: true });
  for (const P of S.players) P.aiT = 1e9;
  const W = S.W, K = S.ug.k * W, L = getE(S.players[0].lander), F = getE(S.players[1].lander);
  for (let j = 1; j < S.H - 1; j++) for (let i = 1; i < W - 1; i++) { const t = tIdx(i, j); if (S.bAt[t]) { const b = getE(S.bAt[t]); if (b && b.type !== 'lander') destroyBuilding(b, false, true); } S.res[t] = 0; S.amt[t] = 0; S.road[t] = 0; S.terrain[t] = T_GROUND; S.elev[t] = 1; S.ramp[t] = 0; if (S.lava) S.lava[t] = 0; if (S.tidal) S.tidal[t] = 0; }
  S.tunnels = [];
  terrainChanged(); computeZones(); computeTerritory();
  Object.assign(L.stock, { fuel: 400, cement: 900, alloy: 500, stone: 100, chip: 100, asphalt: 200, fiber: 100 });
  const step = (secs, fn) => { for (let k = 0; k < Math.round(secs * 30); k++) { simStep(SIM_STEP); if (fn && fn()) return true; } return false; };
  const line = (a, b) => { const o = [a]; let x = ugFold(a) % W, y = (ugFold(a) / W) | 0; const f = ugFold(b), gx = f % W, gy = (f / W) | 0; while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); o.push(tIdx(x, y)); } o[o.length - 1] = b; return o; };
  const tun = () => (S.tunnels || []).filter((T) => !T.nat).pop(), ends = () => S.buildings.filter((b) => !b.dead && b.type === 'portal').length, said = (re) => S.msgs.some((m) => re.test(m.text));
  const cave = S.ug.c.filter((c) => !c.deep).sort((p, q) => dist2(p.x, p.y, L.x, L.y) - dist2(q.x, q.y, L.x, L.y))[0]; cave.kn[0] = 2;
  const mid = (cave.y + S.ug.k) * W + cave.x, inC = ugTiles(cave).filter((t) => S.terrain[t] === T_GROUND && !S.res[t] && !S.bAt[t]);
  // the entrance: 8 to 12 tiles from the cave's side, on open ground of ours or no one's
  const spots = []; for (let j = 3; j < S.H - 4; j++) for (let i = 3; i < W - 4; i++) { const t = tIdx(i, j), d = Math.sqrt(dist2(i, j, cave.x, cave.y)) - cave.r; if (d > 7 && d < 11 && !tunEndWhy(t) && !tunEndWhy(t + 1) && !tunEndWhy(t + W) && S.owner[t] <= 0 && S.owner[t + 1] <= 0 && dist2(i, j, L.x, L.y) > 16) spots.push([dist2(i, j, L.x, L.y), t]); }
  spots.sort((a, b) => a[0] - b[0]); const s = spots[0][1];
  const near = (t) => inC.slice().sort((a, b) => dist2(ugFold(a) % W, (ugFold(a) / W) | 0, t % W, (t / W) | 0) - dist2(ugFold(b) % W, (ugFold(b) / W) | 0, t % W, (t / W) | 0))[0];
  const e = near(s), route = line(s, e), digger = () => addBot(0, 'tunneler', (s % W) + 1.5, ((s / W) | 0) + 2.5);
  const at = (u) => tIdx(Math.floor(u.x), Math.floor(u.y)), send = (u, t) => { u.post = null; if (u.type !== 'tunneler') return !applyOrder(u.owner, 'command', [[u.id], { i: t % W, j: (t / W) | 0 }]).why; u.task = { type: 'park', i: t % W, j: (t / W) | 0 }; return true; };
  const bot = (p, k, t) => addBot(p, k, t % W, (t / W) | 0);
  const dig = (u, r, d, wide) => { const w = applyOrder(0, 'bore', [u.id, r, wide ? 1 : 0]).why; if (w) return w; const n = S.tunN; step(900, () => tun() && tun().id > n && (d ? tun().d >= d : tun().op)); return ''; };
  const save = () => { const v = serializeGame(); checkSave(JSON.parse(v)); return v; };
`;
part('a', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); o.why = dig(u, route, 4); const T = tun(); o.half = [T.d, T.op, ends(), S.cave[wkFloor(T, 1)], S.cave[wkFloor(T, 3)], S.cave[wkFloor(T, 5)], u.under || 0, u.tnF === T.id, S.tunnels.filter((q) => q.sh === T.id).length, u.y > S.H];
    const a = save(), h = hashState(); deserializeGame(a); o.same = hashState() === h; const T1 = tun(), C1 = S.ug.c[cave.id - 1]; step(900, () => T1.op); o.done = [T1.op, ends(), tunOpen(T1), S.cave[wkFloor(T1, T1.d - 2)], C1.kn[0], said(/tunnel is dug/), said(/broke into a cave/)];
    o.zone = S.zone[s] === S.zone[mid] && S.zone[s] >= 0;
    const w = bot(1, 'warbot', s + 3); o.go = send(w, mid); o.walk = step(200, () => dist2(w.x, w.y, mid % W, (mid / W) | 0) < 4); o.in = [w.y > S.H, dist2(w.x, w.y, mid % W, (mid / W) | 0) < 4]; o.saw = !!(T1.kn & 2); save(); o.heard = goodTotal(0, 'stone'); return o;`);
  check('a tunnel leaves floor behind it: one portal above, a way down, the Tunneler on the floor', o.why === '' && o.half[0] >= 4 && !o.half[1] && o.half[2] === 1 && o.half[3] === 3 && o.half[4] === 3 && o.half[5] === 2 && !o.half[6] && o.half[7] && o.half[8] === 1 && o.half[9], o);
  check('a save in the middle of a dig is the same game, and digs on through into the cave with no portal there', o.same && o.done[0] === 1 && o.done[1] === 1 && o.done[2] && o.done[3] === 3 && o.done[4] === 3 && o.done[5] && o.done[6], o);
  check('anyone walks through it into the cave, a foe too, who knows of it then', o.zone && o.go && o.in[0] && o.in[1] && o.saw, o);
});
part('b', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); dig(u, route, 5); const T = tun(), n0 = goodTotal(0, 'stone'); o.stop = applyOrder(0, 'boreStop', [u.id]); step(3); o.p = [tunPaused(T), T.d, u.tnF, T.u, S.cave[at(u)]]; step(20); o.still = T.d === o.p[1];
    send(u, tIdx(L.x + 2, L.y + 3)); step(90, () => !u.task); o.up = u.y < S.H; o.on = applyOrder(0, 'bore', [u.id, [route[0]]]).why; o.dug = step(200, () => T.d > o.p[1]);
    const w = bot(1, 'warbot', wkFloor(T, 2)); o.busy = tunCancel(0, T.id, 1); killBot(w); step(1);
    const fl = [...wkTiles(T)]; o.why = tunCancel(0, T.id, 1); o.gone = [S.tunnels.length, ends(), fl.filter((t) => S.cave[t] !== 2 || S.terrain[t] !== T_ROCK).length, u.dead || false, u.y < S.H, !!u.task]; step(5); save(); o.again = dig(u, route); o.op = tun().op; return o;`);
  check('Pause leaves the Tunneler and the floor where they are; it drives off, comes back and digs on', o.stop && o.p[0] && !o.p[2] && !o.p[3] && o.p[4] === 3 && o.still && o.up && o.on === '' && o.dug, o);
  check('Its entrance torn down: not with a robot inside; then all of it is rock, the portal gone, the Tunneler above', /inside/.test(o.busy) && o.why === '' && o.gone.join() === '0,0,0,false,true,false' && o.again === '' && o.op === 1, o);
});
part('b2', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); dig(u, route, 6); const T = tun(), id = T.id, n = T.d, fl = [...wkTiles(T)], open = () => fl.filter((t) => S.terrain[t] === T_GROUND).length; o.n = [n, fl.length]; const w = bot(0, 'warbot', wkFloor(T, 2));
    o.why = applyOrder(0, 'tunCancel', [id]).why; o.end = [!!u.task, u.tnF, u.dead || false, T.op, T.p.length === n, tunOpen(T), open() === fl.length, ends(), w.dead || false, tunShutOf(0).length, at(u) === wkFloor(T, n - 2)]; const a = save(), h = hashState(); deserializeGame(a); o.same = hashState() === h; const Q = tun(), v = getE(u.id), k = getE(w.id);
    step(30); o.stays = [tunById(id) === Q, open() === fl.length]; o.walk = send(k, wkFloor(Q, Q.p.length - 1)) && step(60, () => at(k) === wkFloor(Q, Q.p.length - 1)); send(v, tIdx(L.x + 2, L.y + 3)); send(k, tIdx(L.x + 3, L.y + 3)); step(90, () => v.y < S.H && k.y < S.H && !v.task); o.up = [v.y < S.H, k.y < S.H];
    o.again = applyOrder(0, 'tunCancel', [id]).why; tunCaveAt(0, wkFloor(Q, Q.p.length - 1)); o.cut = [Q.p.length, open() < fl.length, S.terrain[wkFloor(Q, Q.p.length - 1)] === T_GROUND, S.terrain[fl[fl.length - 1]] === T_ROCK, tunShutOf(0).length]; save();
    tunCaveAt(0, wkFloor(Q, 1)); step(1); o.gone = [!!tunById(id), open(), ends()]; save(); o.re = dig(v, route); o.op = tun().op; return o;`);
  check('Cancel dig: the Tunneler stops, what is dug stays open with robots in it, and a save keeps it', o.why === '' && o.end.join() === 'false,0,false,1,true,true,true,1,false,0,true' && o.same && o.stays[0] && o.stays[1] && o.walk && o.up[0] && o.up[1], o);
  check('a canceled dig is filled by a Grader only: its dead end first, and gone once all of it is rock', /Grader/.test(o.again) && o.cut[0] >= 2 && o.cut[1] && o.cut[2] && o.cut[3] && o.cut[4] === 0 && !o.gone[0] && o.gone[1] === 0 && o.gone[2] === 0 && o.re === '' && o.op === 1, o);
});
part('b3', () => {
  const o = run(`${FLAT} const o = {}, u = digger(), C = S.ug.c[cave.id - 1]; C.kn[0] = 1; o.why = dig(u, route); const T = tun(), k = wkFloor(T, T.p.length - 1); o.t = [T.op, tunOpen(T), S.cave[k], ugCaveAt(k) === C, T.p.every((t, n) => !n || S.terrain[wkFloor(T, n)] === T_GROUND)];
    const first = T.p.findIndex((t, n) => n && [1, -1, W, -W].some((d) => S.cave[wkFloor(T, n) + d] === 1 && S.terrain[wkFloor(T, n) + d] === T_GROUND)); o.rest = T.p.slice(first + 1).filter((t, n) => S.cave[wkFloor(T, first + 1 + n)] !== 1).length; return o;`);
  check('a dig is done as soon as its way is open to the cave, with no rock left to cut', o.why === '' && o.t[0] === 1 && o.t[1] && o.t[2] === 1 && o.t[3] && o.t[4] && o.rest === 0, o);
});
part('c', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); dig(u, route); const T = tun(), P = S.players[0]; for (let k = 0; k < 6; k++) addBot(0, 'worker', L.x + 1.5, L.y + 2.5);
    o.none = [tunRoad(T), S.tunnels.filter((q) => q.sh === T.id).map(tunRoad)]; o.lay = tunLayOrder(0, T, 'road'); o.plans = wkLine(T).every((t) => S.road[t] || planBy(t, 0)); o.again = tunLayOrder(0, T, 'road'); const st = P.stats.tunRoads || 0;
    for (const t of line(tIdx(L.x + 1, L.y + 1), s).slice(1, -1)) setRoad(t % W, (t / W) | 0, true, 0);
    o.laid = step(600, () => T.rd === 1); o.stat = (P.stats.tunRoads || 0) - st; const h = roadNet(0); o.net = h.compT[s] >= 0 && h.compT[s] === h.compT[wkFloor(T, 4)]; o.rail = tunLayOrder(0, T, 'rail'); o.rl = step(600, () => T.rl === 1); o.pair = tunRailLink(s) === wkFloor(T, 0); save();
    applyOrder(0, 'paths', [{ mode: 'x' }]); return o;`);
  check('Lay road plans ordinary road on its floor; Workers pave it, and it joins the road network', !o.none[0] && !o.none[1][0] && o.lay === '' && o.plans && o.again === '' && o.laid && o.stat === 1 && o.net, o);
  check('track goes in beside or over it the same way', o.rail === '' && o.rl && o.pair, o);
});
part('d', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); o.why = dig(u, route, 0, 1); const T = tun(); o.t = [T.op, T.wide, ends(), S.tunnels.filter((q) => q.sh === T.id).length, S.cave[wkFloor(T, 2)], S.cave[wkFloor(T, 2) + 1], S.cave[wkFloor(T, 2) + W]]; save();
    const j = bot(0, 'juggernaut', s + 4), okW = [...wkTiles(T)].every((t) => S.terrain[t] === T_GROUND); o.okW = okW; o.path = !!findPath(at(j) % W, (at(j) / W) | 0, cave.x, cave.y + S.ug.k, undefined, routeOpts(j)); o.har = harrowPath(at(j) % W, (at(j) / W) | 0, cave.x, cave.y + S.ug.k) !== null;
    o.lane = [wkLane(T).length, wkLane(T).filter((t) => wkLine(T).includes(t)).length]; o.road = tunLayOrder(0, T, 'road'); o.rail = tunLayOrder(0, T, 'rail'); for (const t of wkToLay(T, 'road', true)) setRoad(t % W, (t / W) | 0, true, 0); for (const t of wkToLay(T, 'rail', true)) setRail(t, true, 0); step(2); o.both = [T.rd, T.rl]; save();
    o.no = applyOrder(0, 'tunCancel', [T.id]).why; o.c = tunCancel(0, T.id, 1); step(2); o.left = [ends(), S.tunnels.length]; u.task = null; u.path = null; u.x = (route[0] % W) + 0.5; u.y = ((route[0] / W) | 0) + 0.5; /* (it waited down in the cave: put back above) */ o.why2 = dig(u, route); o.path2 = !!findPath(at(j) % W, (at(j) / W) | 0, cave.x, cave.y + S.ug.k, undefined, routeOpts(j)); o.har2 = harrowPath(at(j) % W, (at(j) / W) | 0, cave.x, cave.y + S.ug.k) !== null; return o;`);
  check('an extra large tunnel is two tiles wide with two portals side by side', o.why === '' && o.t.join() === '1,1,2,2,4,4,4' && o.okW, o);
  check('an Ironback and a Harrow go down it', o.path && o.har, o);
  check('road and track run through it side by side', o.road === '' && o.rail === '' && o.both.join() === '1,1' && o.lane[1] <= 3, o);
  check('a normal tunnel is too small for both', /Grader/.test(o.no) && o.c === '' && o.left.join() === '0,0' && o.why2 === '' && !o.path2 && !o.har2, o);
});
part('e', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); dig(u, route); const T = tun(), m = wkFloor(T, 4), n = T.p.length; send(u, tIdx(L.x + 2, L.y + 3)); step(90, () => !u.task);
    const w = bot(1, 'warbot', m), mine = bot(0, 'worker', m), g = bot(0, 'grader', s + 2 + W); g.bat = 100; setRoad(m % W, (m / W) | 0, true, 0);
    const J = tfJob(0, 'cave', m); o.job = J.k || J.why; o.r = applyOrder(0, 'terraform', ['cave', [m], 0]).placed; o.done = step(200, () => { w.x = (m % W) + 0.5; w.y = ((m / W) | 0) + 0.5; w.hp = w.maxHp; w.path = null; if (!mine.dead) { mine.x = w.x; mine.y = w.y; mine.path = null; mine.hp = mine.maxHp; } return T.cv; }); o.st = [w.dead || false, mine.dead || false, S.terrain[m], S.cave[m], S.road[m], tunOpen(T), T.cv]; save();
    const r = [wkFloor(T, T.cv[0][0] - 1), wkFloor(T, T.cv[0][1] + 1)].find((t) => S.zone[t] === botZone(g)), J2 = tfJob(0, 'cave', r); o.job2 = J2.k || J2.why; o.r2 = applyOrder(0, 'terraform', ['cave', [r], 0]).placed; o.open = step(200, () => tunOpen(T)); o.g = [g.dead || false, g.task, Math.round(g.bat), g.type, g.hp, S.buildings.filter((b) => b.tf).map((b) => [b.tf, b.x, b.y, b.stuck || 0]), [g.x, g.y], [r % W, (r / W) | 0], S.zone[r], botZone(g)]; o.back = S.cave[m];
    tunCaveIn(T, 4, 1, 'a Cave in'); o.shut = !tunOpen(T); o.bore = applyOrder(0, 'bore', [u.id, [route[0]]]).why; o.open2 = step(300, () => tunOpen(T)); step(2); o.free = !u.task && !u.tnF; save(); return o;`);
  check('a Cave in on its floor turns it to rock, road and all: the foe there is lost, our own robot gets out', o.job === 'cave' && o.r === 1 && o.done && o.st[0] === true && o.st[1] === false && o.st[3] === 2 && !o.st[4] && !o.st[5], o);
  check('a Grader digs it out from beside the rubble', o.job2 === 'uncave' && o.r2 === 1 && o.open && o.back === 3, o);
  check('a Tunneler clears it too', o.shut && o.bore === '' && o.open2 && o.free, o);
});
part('f', () => {
  const o = run(`${FLAT} const o = {}, u = digger(); dig(u, route); const T = tun(), b0 = wkFloor(T, 3), x = b0 % W, y = (b0 / W) | 0, dx = Math.abs((route[4] % W) - (route[2] % W)) ? 0 : 1, dy = dx ? 0 : 1;
    const br = []; for (let k = 0; k <= 7; k++) br.push(ugFold(b0) + (dx ? k : k * W)); br[0] = b0; o.why = dig(u, br); const Q = tun(); o.br = [Q !== T, Q.op, ends(), Q.p[7] < S.H * W, S.zone[Q.p[7]] === S.zone[b0], tunOpen(Q)]; save();
    const e1 = getE(T.a); destroyBuilding(e1, false); step(1); o.lost = [S.cave[b0], tunOpen(T), S.tunnels.filter((q) => q.sh === T.id).length, S.zone[b0] === S.zone[Q.p[7]], tunLost(T).join()]; o.fix = applyOrder(0, 'bore', [u.id, [b0]]).why; o.up = step(200, () => tunOpen(T)); step(1); save(); return o;`);
  check('a tunnel branches off another one and comes up on the surface', o.why === '' && o.br.slice(0, 2).join() === 'true,1' && o.br[2] === 2 && o.br[3] && o.br[4] && o.br[5], o);
  check('a portal shot down shuts only that end; the Tunneler puts it up again', o.lost[0] === 3 && !o.lost[1] && o.lost[2] === 0 && o.lost[3] && o.lost[4] === '0' && o.fix === '' && o.up, o);
});
console.log(fails ? `\n${fails} check(s) failed` : '\nAll walkable tunnel checks passed');
process.exit(fails ? 1 : 0);

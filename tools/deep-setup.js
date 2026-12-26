'use strict';
/*
 * For the browser tools only (tools/deep-scene.js, tools/deep-e2e.js; never the game): a way to the great cavern without playing an hour for it. Everything is done by the
 * rules of js/deep.js themselves: the Survey, the dig, the ground it opens on. Loaded into a page with the game up (addScriptTag).
 *
 *   UCSET.cave()          the cave nearest your Command Base: open, and known to you
 *   UCSET.mouth(c, p)     a tunnel of colony p's (yours) from beside its Command Base down into cave c (UCSET.cave()), open, with road all through it
 *   UCSET.open(tun)       Tunneler tun (its id; without, your first) hears the cavern and digs down to it, at once: { ms: what the two steps that open it took, ... }
 *   UCSET.at()            where it lies: { x0, y0, from, end } (the layout's corner; the way down's two ends, as grid tiles)
 *   UCSET.post(n)         a first post there: road from the way in to the nearest Crystal, n Crystal Taps on it with Workers, an Outpost, a Fuel Station, warbots
 *   UCSET.phase(ph, o)    one moment of the hum, for a picture: 'calm', 'loud', 'hush', 'rest'; o: { stir, left, root, rocks: [[x, y, seconds]] in layout tiles }
 */
window.UCSET = {
  cave() {
    const L = getE(S.players[ME].lander), c = S.ug.c.filter((q) => !q.deep).sort((a, b) => dist2(a.x, a.y, L.x, L.y) - dist2(b.x, b.y, L.x, L.y))[0];
    c.kn[ME] = 3; c.op = 1; return c;
  },
  mouth(c, p = ME) {
    const W = S.W, L = getE(S.players[p].lander), at = (t) => [t % W, (t / W) | 0], z = S.zone[tIdx(L.x + 1, L.y + 2)], near = (x, y) => (a, b) => dist2(...at(a), x, y) - dist2(...at(b), x, y) || a - b;
    const u = ugTiles(c).filter((t) => !tunEndWhy(t) && !ucDigAt(t) && !ugNatAt(t)).sort((a, b) => near(L.x, L.y)(ugFold(a), ugFold(b)) || a - b)[0], f = ugFold(u), l = [];
    for (let t = 0; t < W * S.H; t++) if (!tunEndWhy(t) && S.zone[t] === z && !S.bAt[t] && dist2(...at(t), ...at(f)) > 9) l.push(t);
    const s = l.sort(near(...at(f)))[0], way = [s], [gx, gy] = at(f); let [x, y] = at(s); while (x !== gx || y !== gy) { x += Math.sign(gx - x); y += Math.sign(gy - y); way.push(y * W + x); } way[way.length - 1] = u;
    const a = addBuilding(p, 'portal', ...at(s), true), b = addBuilding(p, 'portal', ...at(u), true), T = { id: S.tunN = (S.tunN || 0) + 1, o: p, p: way, d: way.length, acc: 0, fu: 0, a: a.id, b: b.id, op: 1, rd: way.length - 2, rl: 0, cv: null, u: 0, sp: 0, h: {} };
    a.tun = b.tun = T.id; a.end = 0; b.end = 1; S.tunnels = (S.tunnels || []).concat([T]); c.op = 1; ugLearn(p, c); computeTerritory(); tunChanged(); return T.id;
  },
  at() { const T = S.tunnels.find((t) => t.deep && t.by === ME) || S.tunnels.find((t) => t.deep); return { x0: S.uc.x0, y0: S.uc.y0, from: T.p[0], end: T.p[1] }; },
  open(tun) {
    const u = getE(tun) || S.bots.find((b) => !b.dead && b.owner === ME && BOTS[b.type].tunneler), was = S.ug.rows;
    if (!S.uc || !S.uc.heard[ME]) ucHeard(u);
    const why = ucDigBy(ME) && ucDigBy(ME).u ? '' : ucDigOrder(ME, u.id); if (why) throw new Error('dig: ' + why);
    const d = ucDigBy(ME); d.w = UC.digSecs; d.pd = UC.digSecs / UC.digStep;
    const t0 = performance.now(); ucTick(); const t1 = performance.now(); ucTick(); const t2 = performance.now(), c = ucCave(), L = ucLay();
    { const s = ucAside(d.f); if (s >= 0) { u.x = (s % S.W) + 0.5; u.y = ((s / S.W) | 0) + 0.5; } u.task = null; S.fx = []; } // (it has driven off the hole, and the dust has settled)
    return { ms: [t1 - t0, t2 - t1].map(Math.round), W: S.W, H: S.H, rows: [was, S.ug.rows], w: L.w, h: L.h, floor: c.n, ...UCSET.at() };
  },
  post(n) {
    const W = S.W, { from, end } = UCSET.at(), prev = new Map([[end, -1]]), q = [end], put = [];
    const road = (t) => { S.res[t] = 0; S.amt[t] = 0; S.road[t] = 1; S.pave[t] = 1; S.wown[t] = ME; S.dirtyTiles.push(t); };
    let goal = -1;
    for (let h = 0; h < q.length && goal < 0; h++) for (const d of [1, -1, W, -W]) { const t = q[h] + d; if (prev.has(t) || !ucAt(t) || S.terrain[t] !== T_GROUND) continue; prev.set(t, q[h]); if (S.res[t] === R_CRYSTAL) { goal = t; break; } q.push(t); }
    const way = []; for (let t = goal; t >= 0; t = prev.get(t)) way.unshift(t); // (from the way in to the first Crystal)
    road(from); way.slice(0, -1).forEach(road);
    const free = (t) => ucAt(t) && S.terrain[t] === T_GROUND && !S.road[t] && !S.bAt[t];
    const add = (type, near, ok) => { for (let r = 0; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const t = near + b * W + a; if (!free(t) || !ok(t)) continue; const e = addBuilding(ME, type, t % W, (t / W) | 0, true); e.staff = 2; e.bat = 100; for (const g of ['fuel', 'ammo']) e.stock[g] = 6; put.push(e.id); return e; } return null; };
    for (let k = 0; k < (n || 2); k++) add('tap', goal, (t) => S.res[t] === R_CRYSTAL);
    const N = way.length; add('outpost', way[N >> 1], (t) => !S.res[t]); add('charger', way[Math.floor(N * 0.7)], (t) => !S.res[t]);
    way.forEach((t, k) => { if (k % 5 === 2) { const u = addBot(ME, 'hauler', (t % W) + 0.5, ((t / W) | 0) + 0.5); u.hold = 1; } });
    const room = q.filter(free); for (let k = 0; k < 8 && room.length; k++) { const t = room[Math.min(room.length - 1, 50 + k * 19)], u = addBot(ME, 'warbot', (t % W) + 0.5, ((t / W) | 0) + 0.5); u.hold = 1; u.face = u.rface = k; }
    S.roadVer = (S.roadVer || 0) + 1; computeZones(); computeTerritory();
    const m = way[N >> 1], A = UCSET.at(); return { way: N, put, mid: [(m % W) - A.x0, ((m / W) | 0) - A.y0], tap: [(goal % W) - A.x0, ((goal / W) | 0) - A.y0] };
  },
  phase(ph, o) {
    o = o || {}; const q = S.uc; q.ph = ph; q.stir = o.stir ?? { calm: 22, loud: 82, hush: 100, rest: 0 }[ph]; q.phT = ph === 'hush' || ph === 'rest' ? S.time + (o.left ?? { hush: 21, rest: 150 }[ph]) : 0;
    q.root = ph === 'hush' && wildOn() ? o.root ?? ucRootFor(ME) : -1; q.foe = ph === 'hush' ? ME : -1; q.rocks = (o.rocks || []).map(([x, y, s]) => ({ x: Math.round(q.x0 + x), y: Math.round(q.y0 + y), at: S.time + s })); UI.ucQ = null;
  },
};

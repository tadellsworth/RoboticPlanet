'use strict';
/*
 * For the tools only (tools/deep-scene.js, tools/deep-e2e.js, never the game): a deep cavern to look at without playing an hour for it.
 *
 *   DEEP_STUB.layout = <tools/deep-layout.json>     first
 *   DEEP_STUB.open({ cave })      in a running game with caves: the cavern has just been dug down to: the grid grows, the hand-drawn layout is carved under the
 *                                 caves, the way down joins it to an ordinary cave (one is made by its edge if `cave` is given: false to leave the map's own)
 *   DEEP_STUB.foothold()          a colony's first post in it: road, buildings, robots
 *   DEEP_STUB.state(ph, o)        the state of the game for one moment: 'calm', 'loud', 'hush', 'wake', 'rest'; o: { stir, drills, root, rocks, off }
 *   DEEP_STUB.heard() / dig(f)    before that: a Survey has heard it; a Tunneler is f of the way down
 *
 * Where js/deep.js (the rules) is not loaded, this also gives the names it would: UC, the reading functions with plain answers worked out from S.uc, and the
 * orders, which only write down what they were asked (DEEP_STUB.asked) and set S.uc as the rules would. Where it is loaded, they are left alone.
 */
(() => {
  const real = typeof ucView === 'function', G = window, ST = (G.DEEP_STUB = { layout: null, asked: [], real, off: 0 });
  const need = { '~': T_WATER, x: T_CHASM, o: T_ROCK, M: T_ROCK };

  if (!real) {
    G.UC = { name: 'The Underway', digSecs: 720, digStep: 30, fuel: 2, cement: 1, len: 24, crystal: 8, uranium: 5, add: 1.5, fall: 3, loud: 75, hush: 25, last: 180, rest: 180, groan: 20, waves: [[1800, 12, 2, 0], [3600, 24, 6, 2], [5400, 40, 14, 5]] };
    G.ucLayout = () => ST.layout; G.ucLay = () => (S && S.uc && S.uc.open ? ST.layout : null); G.ucCave = () => (S && S.uc && S.uc.open ? S.ug.c[S.uc.cid - 1] : null);
    G.ucAt = (t) => { const c = ucCave(); return !!c && ugCaveAt(t) === c; };
    const inCave = (u) => { const c = u && !u.dead && ugRow(u.y) ? ugCaveAt(tIdx(Math.floor(u.x), Math.floor(u.y))) : null; return c && !c.deep ? c : null; };
    G.ucDigPlan = (p, uid) => {
      const u = getE(uid), o = { why: '', fix: '', cost: { fuel: UC.digSecs / UC.digStep * UC.fuel, cement: UC.digSecs / UC.digStep * UC.cement }, short: {}, secs: UC.digSecs, from: -1 };
      for (const g in o.cost) { const have = ST.stock ? ST.stock[g] : spendable(p)[g] || 0; if (have < o.cost[g]) o.short[g] = o.cost[g] - have; }
      if (!S.uc || !S.uc.heard[p]) o.why = 'Survey first, down in a cave.'; else if ((S.tunnels || []).some((T) => T.deep && T.by === p)) o.why = 'You have a way down already.'; else if (!inCave(u)) { o.why = 'Too deep from here: dig down from a cave.'; o.fix = 'Drive it into a cave of yours'; } else o.from = tIdx(Math.floor(u.x), Math.floor(u.y));
      return o;
    };
    G.ucDigOf = (p) => { const d = S.uc && S.uc.digs.find((q) => q.o === p); return d ? { pct: Math.floor((100 * d.w) / UC.digSecs), left: Math.max(0, UC.digSecs - d.w), st: d.st, why: d.why || '' } : null; };
    G.ucView = (p) => {
      const q = S.uc, c = ucCave(); if (!q || !c || ugKnows(p, c) < 2) return { known: 0 };
      const n = ST.drills ?? S.buildings.filter((b) => !b.dead && b.built && !b.paused && /^(mine|quarry|tap)$/.test(b.type) && ucAt(tIdx(b.x, b.y))).length, per = n * UC.add - UC.fall;
      const dir = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']; let d = ''; const v = q.root >= 0 && ST.layout.veins[q.root]; if (v) { const m = ST.layout.mound, a = Math.atan2(v.p[0][1] - m.cy, v.p[0][0] - m.cx); d = dir[(Math.round(a / (Math.PI / 4)) + 8) % 8]; }
      return { known: 1, off: ST.off, stir: q.stir, drills: n, mine: S.buildings.filter((b) => !b.dead && b.owner === p && ucAt(tIdx(b.x, b.y)) && /^(mine|quarry|tap)$/.test(b.type)).length || n, free: 2, eta: per > 0 && (q.ph === 'calm' || q.ph === 'loud') ? ((100 - q.stir) / per) * 60 : -1, stopped: !!(q.stopped && q.stopped[p]), ph: q.ph, left: Math.max(0, q.phT - S.time), root: q.root, dir: d, foe: q.foe ?? -1, ways: (S.tunnels || []).filter((T) => T.deep).length };
    };
    G.ucHum = () => (!S.uc || !S.uc.open || S.uc.ph === 'hush' || S.uc.ph === 'wake' ? 0 : 0.15 + 0.85 * (S.uc.stir / 100));
    const ask = (k, f) => { ORDERS[k] = (...a) => { ST.asked.push([k, ...a]); return f(...a); }; }, sv = ORDERS.survey;
    ask('ucDig', (p, uid) => { const P = ucDigPlan(p, uid); if (P.why) return { why: P.why }; S.uc.digs = S.uc.digs.filter((d) => d.o !== p); S.uc.digs.push({ id: 1, o: p, u: uid, f: P.from, w: 0, st: 'dig', why: '' }); return { why: '' }; });
    ask('ucHush', (p, on) => { if (!S.uc || !S.uc.open) return { why: 'Not open.' }; S.uc.stopped = S.uc.stopped || []; S.uc.stopped[p] = on ? 1 : 0; for (const b of S.buildings) if (b.owner === p && ucAt(tIdx(b.x, b.y)) && /^(mine|quarry|tap)$/.test(b.type)) b.paused = !!on; return { why: '' }; });
    ask('survey', (p, uid) => { const u = getE(uid); if (u && ugRow(u.y)) { ST.heard(p); return ''; } return sv(p, uid); });
    const bs = ORDERS.boreStop; ask('boreStop', (p, uid) => { const d = S.uc && S.uc.digs.find((q) => q.o === p); if (d) { d.st = 'stop'; const u = getE(d.u); if (u) u.task = null; d.u = 0; return ''; } return bs ? bs(p, uid) : ''; });
    const fold = ugFold; G.ugFold = (t) => { const T = S.ug ? S.ug.k * S.W + S.H * S.W : 1e9; return t >= T ? (S.H - 1) * S.W + (t % S.W) : fold(t); };
  }

  const base = () => real ? (S.uc || ucMake(), S.uc) : (S.uc = S.uc || { v: 1, heard: S.players.map(() => 0), digs: [], open: 0, cid: 0, x0: 0, y0: 0, n: 0, stir: 0, by: S.players.map(() => 0), ph: 'calm', phT: 0, root: -1, foe: -1, wakes: 0, rocks: [] });
  ST.heard = (p) => { base().heard[p || 0] = 1; };
  ST.dig = (f, uid, st, why) => { const q = base(), u = getE(uid); q.heard[0] = 1; q.digs = [{ id: 1, o: 0, u: uid, f: u ? tIdx(Math.floor(u.x), Math.floor(u.y)) : -1, w: Math.round(f * UC.digSecs), st: st || 'dig', why: why || '', pd: 0 }]; if (u) u.task = { type: 'ucdig', id: 1 }; };
  ST.state = (ph, o) => {
    o = o || {}; const q = base(); q.ph = ph; q.stir = o.stir ?? { calm: 22, loud: 82, hush: 100, wake: 60, rest: 0 }[ph]; q.phT = S.time + (o.left ?? { hush: 21, wake: 170, rest: 150 }[ph] ?? 0); q.root = ph === 'hush' || ph === 'wake' ? o.root ?? (real ? ucRootFor(0) : 5) : -1; q.foe = q.root >= 0 ? 0 : -1;
    q.rocks = (o.rocks || []).map(([x, y, s]) => ({ x: q.x0 + x, y: q.y0 + y, at: S.time + s })); ST.off = o.off ? 1 : 0; ST.drills = o.drills;
  };
  /** An ordinary cave's floor round (cx, cy) of the surface, r across. */
  ST.cave = (cx, cy, r, seed) => {
    const W = S.W, k = S.ug.k, id = S.ug.c.length + 1, rich = (g) => clamp(Math.round(RES[g].amount * UG.rich), 1, 255);
    const l = ugBlob(cx, cy, r, makeRng(seed || 77), (x, y) => x > 2 && x < W - 3 && y > 6 && y < S.H - 7 && S.cave[(y + k) * W + x] !== 1);
    for (const [x, y] of l) { const t = (y + k) * W + x; S.terrain[t] = T_GROUND; S.cave[t] = 1; S.res[t] = S.amt[t] = 0; }
    for (const [x, y] of l) if (y < cy - r * 0.62) { const t = (y + k) * W + x, g = x < cx ? R_ORE : R_CRYSTAL; S.res[t] = g; S.amt[t] = rich(g); }
    S.ug.c.push({ id, x: cx, y: cy, r: Math.ceil(r * 1.6), n: l.length, g: id, op: 1, nat: 0, kn: S.players.map((P) => (P.id ? 0 : 3)) }); _ugMap = { of: null, at: null, nat: null };
    return S.ug.c[id - 1];
  };
  ST.open = (o) => {
    o = o || {}; if (real) return ST.openReal(o);
    const L = ST.layout, W = S.W, q = base(), k = S.ug.k, was = S.ug.rows, x0 = o.x0 ?? Math.max(1, Math.min(W - L.w - 1, Math.floor((W - L.w) / 2))), y0 = was + 4, rows = was + L.h + 8, idx = (x, y) => (y + y0) * W + x + x0;
    ugGrow(W * was, W * rows); S.ug.rows = rows;
    for (let t = W * was; t < W * rows; t++) S.cave[t] = 2;
    const id = S.ug.c.length + 1, mx = Math.floor(L.w / 2), c = { id, x: x0 + mx, y: y0 - k, r: 1, n: 0, g: id, op: 1, nat: 1, deep: 1, kn: S.players.map((P) => (P.id ? 0 : 3)) };
    L.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') return; const t = idx(x, y); S.cave[t] = 1; S.terrain[t] = need[ch] ?? T_GROUND; c.n++; if (ch === 'C' || ch === 'U') { const g = ch === 'C' ? R_CRYSTAL : R_URANIUM; S.res[t] = g; S.amt[t] = clamp(Math.round(RES[g].amount * (ch === 'C' ? UC.crystal : UC.uranium)), 1, 255); } }));
    // (its middle: a floor tile that all the rest is counted from)
    let best = 1e9; L.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && ch !== '^') return; const d = (x - L.w / 2) ** 2 + (y - L.h / 2 - 9) ** 2; if (d < best) { best = d; c.x = x0 + x; c.y = y0 + y - k; } }));
    L.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '#') c.r = Math.max(c.r, Math.ceil(Math.hypot(x0 + x - c.x, y0 + y - k - c.y))); }));
    S.ug.c.push(c); Object.assign(q, { open: 1, cid: id, x0, y0, n: c.n, digs: [] }); q.heard[0] = 1; _ugMap = { of: null, at: null, nat: null };
    // the way down
    const e = L.colony.tunnel, end = idx(e.x, e.y), from = o.from ?? S.ug.c.filter((v) => !v.deep && ugKnows(0, v) >= 3).map((v) => (v.y + k) * W + v.x)[0];
    S.tunnels = S.tunnels || []; S.tunN = (S.tunN || 0) + 1; S.tunnels = [...S.tunnels, { id: S.tunN, o: -1, nat: 1, deep: 1, by: 0, len: UC.len, p: [from, end], d: 2, acc: 0, fu: 0, a: 0, b: 0, op: 1, rd: 0, rl: 0, cv: null, u: 0, sp: 0, h: {} }];
    ST.AT = { x0, y0, from, end }; ST.settle();
    return { W, H: S.H, rows, was, x0, y0, n: c.n, r: c.r, from: [from % W, (from / W) | 0], end: [end % W, (end / W) | 0] };
  };
  /** With the rules in: a Tunneler's dig, done at once, by the rules' own hand. `tun`: its id. */
  ST.openReal = (o) => {
    const u = getE(o.tun) || S.bots.find((b) => !b.dead && b.owner === 0 && BOTS[b.type].tunneler), was = S.ug.rows; if (!S.uc || !S.uc.heard[0]) ucHeard(u);
    const r = S.uc.digs.length ? '' : ucDigOrder(0, u.id); if (r) throw new Error('dig: ' + r); S.uc.digs[0].w = UC.digSecs; S.uc.digs[0].st = 'dig'; S.uc.digs[0].u = u.id; if (!u.task) u.task = { type: 'ucdig', id: S.uc.digs[0].id };
    const T0 = performance.now(); ucTick(); const T1 = performance.now(); ucTick(); const c = ucCave(); c.kn[0] = 3; if (UC.free) S.uc.stir = 0;
    const L = (ST.layout = ucLay()), W = S.W, T = S.tunnels.find((t) => t.deep), [from, end] = T.p; ST.AT = { x0: S.uc.x0, y0: S.uc.y0, from, end }; ST.settle();
    return { real: 1, ms: [T1 - T0, performance.now() - T1].map(Math.round), W, H: S.H, rows: S.ug.rows, was, x0: S.uc.x0, y0: S.uc.y0, w: L.w, h: L.h, n: c.n, r: c.r, from: [from % W, (from / W) | 0], end: [end % W, (end / W) | 0] };
  };
  /** A first post anywhere: a road from the way in to the nearest Crystal, two drills on it, an Outpost, a Fuel Station, a few robots. */
  ST.post = () => {
    const W = S.W, { from, end } = ST.AT, prev = new Map([[end, -1]]), q = [end], road = (t) => { S.res[t] = 0; S.amt[t] = 0; S.road[t] = 1; S.pave[t] = 1; if (S.wayO) S.wayO[t] = 0; }; let goal = -1;
    for (let h = 0; h < q.length && goal < 0; h++) for (const d of [1, -1, W, -W]) { const t = q[h] + d; if (prev.has(t) || !ucAt(t) || S.terrain[t] !== T_GROUND) continue; prev.set(t, q[h]); if (S.res[t] === R_CRYSTAL) { goal = t; break; } q.push(t); }
    const way = []; for (let t = goal; t >= 0; t = prev.get(t)) way.unshift(t); road(from); way.forEach(road);
    const put = (type, near) => { for (let r = 1; r < 5; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const t = near + b * W + a; if (ucAt(t) && S.terrain[t] === T_GROUND && !S.road[t] && !S.bAt[t] && (type === 'tap' || !S.res[t])) { S.res[t] = S.amt[t] = 0; const e = addBuilding(0, type, t % W, (t / W) | 0, true); e.staff = 2; for (const g of ['fuel', 'ammo']) e.stock[g] = 6; return e; } } };
    const n = way.length; put('tap', goal); put('tap', way[Math.max(0, n - 3)]); put('outpost', way[n >> 1]); put('charger', way[Math.floor(n * 0.7)]); way.forEach((t, k) => { if (k % 5 === 2) { const u = addBot(0, 'hauler', (t % W) + 0.5, ((t / W) | 0) + 0.5); u.hold = 1; } });
    const m = way[n >> 1]; for (let k = 0; k < 8; k++) { const t = q[Math.min(q.length - 1, 60 + k * 23)]; const u = addBot(0, 'warbot', (t % W) + 0.5, ((t / W) | 0) + 0.5); u.hold = 1; u.face = u.rface = k; }
    ST.settle(); return { way: n, mid: [(m % W) - ST.AT.x0, ((m / W) | 0) - ST.AT.y0] };
  };
  ST.settle = () => { S.roadVer = (S.roadVer || 0) + 1; computeZones(); computeTerritory(); S.dirtyTiles.length = 0; R.ugS = null; };
  ST.foothold = () => {
    if (!ST.layout.colony) return ST.post();
    const C = ST.layout.colony, W = S.W, { x0, y0, from, end } = ST.AT, idx = (x, y) => (y + y0) * W + x + x0, road = (t) => { S.res[t] = 0; S.amt[t] = 0; S.road[t] = 1; S.pave[t] = 1; if (S.wayO) S.wayO[t] = 0; };
    road(end); road(from); for (const [x, y] of C.road) road(idx(x, y));
    for (const q of C.buildings) { const t = idx(q.x, q.y); S.res[t] = 0; const e = addBuilding(0, q.type, q.x + x0, q.y + y0, true); e.staff = 2; for (const g of ['crystal', 'fuel', 'ammo', 'cement']) e.stock[g] = q.type === 'mine' ? (g === 'crystal' ? 6 : 0) : 6; }
    for (const q of C.robots) { const u = addBot(0, q.type, q.x + x0 - 0.5, q.y + y0 - 0.5); u.face = u.rface = q.face; u.hold = 1; if (q.type === 'hauler') { u.carry = 'crystal'; u.carryN = 4; } }
    ST.settle();
  };
})();

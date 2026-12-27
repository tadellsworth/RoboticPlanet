// Contingency with several people on one globe (js/contingency.js: run.mp; CONTINGENCY.md, Multiplayer).
//  rules:  any seat can be a person: campaigns for two to four people, alone, in teams and against the computer, played to
//          their end; each person's report in their own words; a person away holds their ground and spends nothing; the
//          same seed the same campaign; saves come back; broken ones are refused; solo runs carry none of it. Short campaigns:
//          eleven turns to T+31, everything that goes by the date on its date, and their own words.
//  room:   the shared year (js/contingency-mp.js), several devices side by side on a stand-in for the relay: whole campaigns
//          with every device's copy the same after each step; nobody's orders sent before everyone's ready; the year the
//          same whoever is host; the clock; a person dropped, back, gone; a page reloaded; everyone gone; a copy that differs.
//  back:   brought back in another room, whoever has it: who's there and who isn't, a vanguard given up, one taken over; battles
//          that were under way.
//  deals:  truces and alliances between people, breaking one, the Truce Broker; allies ordered onto the same ground.
//  play:   battles played: who may play what, one a year each, allies beside each other, how they come out, everyone in one gone.
// Run: node tools/contingency-mp-test.js [rules|room|play|back|deals]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
let bad = 0;
const ok = (c, what, more) => { console.log((c ? 'ok   ' : 'FAIL ') + what + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)))); if (!c) bad++; };
const only = process.argv[2], want = (k) => !only || only === k;
const mk = (files, more) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {}, ok, ...more };
  vm.createContext(c);
  vm.runInContext(files.map(read).join('\n'), c, { filename: 'terrafall.js' });
  return c;
};
const RULES = ['util', 'defs', 'contingency-atlas', 'contingency-orders', 'contingency'];

if (want('rules')) {
  const c = mk(RULES);
  vm.runInContext(`(() => {
    // person s plays a year as the computer would, picks its orders, and takes the deals offered
    const plays = (run, s, pick) => {
      for (const t of contWaiting(run, s)) contKeepOrder(run, s, CONT_FACTIONS[run.sides[s].cs].orders[t][pick & 1]);
      contAiPlan(run, s);
      for (let i = run.offers.length - 1; i >= 0; i--) if (run.offers[i].to === s) contAnswer(run, i, true);
    };
    const game = (k, teams, each, more) => {
      const n = teams ? teams.length : 2 + k % 3;
      const run = contNewRun({ seed: k * 31 + 7, people: [...Array(n)].map((_, i) => ({ cs: (i + k) % 4, name: 'P' + i, ...(teams ? { team: teams[i] } : {}) })), ...more });
      let g = 0;
      if (each) each(run);
      while (run.phase !== 'over' && g++ < 60) { for (const s of contPeople(run)) if (contHere(run, s)) plays(run, s, k); contAutoTurn(run); if (each) each(run); }
      return run;
    };
    // campaigns of every kind come to an end, and every year of them saves and loads
    const how = {}; let invalid = 0, over = 0, n = 0, years = 0, foreign = 0, own = 0, us = 0;
    for (let k = 0; k < 60; k++) {
      const teams = [null, [1, 1, 2, 2], null, [1, 1], null, [1, 1, 1]][k % 6];
      const run = game(k, teams, (r) => {
        years++;
        if (!contValid(r) || JSON.stringify(contLoad(contSave(r))) !== JSON.stringify(r)) invalid++;
        const R = r.reports[r.reports.length - 1];
        if (!R || !R.by) return;
        for (const s of contPeople(r)) {
          const L = contReportOf(R, s), a = L.indexOf('§ Our side'), z = L.findIndex((x, i) => i > a && x[0] === '§');
          if (a >= 0) { own++; if (L.slice(a, z).some((x) => x.startsWith(contSideName(r, s) + ':') )) us++; }
          const f = L.indexOf('§ Other sides');
          if (f >= 0 && L.slice(f + 1, L.findIndex((x, i) => i > f && x[0] === '§')).some((x) => /^(Our |We |Your )/.test(x))) foreign++;
        }
      });
      n++; if (run.phase === 'over') over++;
      const w = run.over ? run.over.winner : -2, key = (teams ? 'teams' : 'each') + (w < 0 ? ' lost' : run.sides[w].human ? ' people' : ' computer');
      how[key] = (how[key] || 0) + 1;
      if (teams && w >= 0 && run.sides[w].human) { const T = teams.map((t, s) => [t, s]).filter(([t]) => t === teams[w]).map(([, s]) => s); if (!T.every((s) => contWon(run, s)) || contPeople(run).some((s) => !T.includes(s) && contWon(run, s))) how.wrong = (how.wrong || 0) + 1; }
    }
    ok(over === n, 'sixty campaigns for two to four people each come to an end', { over, n });
    ok(!invalid, years + ' years of them save and load word for word', invalid);
    ok(['each people', 'each computer', 'teams people', 'teams computer'].every((x) => how[x]) && !how.wrong, 'people and computers both win, alone and in teams, and a team wins together', how);
    ok(own > 100 && !us && !foreign, 'each person\\'s report says "ours" of their own ground only', { own, us, foreign });
    // the same seed, the same campaign
    ok(JSON.stringify(game(9)) === JSON.stringify(game(9)), 'the same seed and plans: the same campaign');
    // which seat you sit in is only the screens' business
    { const a = game(4), b = contLoad(contSave(a)); a.mp.me = 1; ok(contMe(a) === 1 && contMe(b) === 0 && contValid(a), 'the seat this device plays is the screens\\' business (run.mp.me)'); }
    // somebody away: the computer holds their ground, attacks nobody, picks and spends nothing
    { let moved = 0, spent = 0, picked = 0, had = 0;
      for (let k = 0; k < 8; k++) {
        const run = contNewRun({ seed: k + 50, people: [{ cs: 0, name: 'A' }, { cs: 2, name: 'B' }] });
        run.sides[1].away = true;
        for (let y = 0; y < 14 && run.phase !== 'over' && run.sides[1].alive; y++) {
          const at = contGroups(run, 1).map((g) => g.id + ':' + g.at).join(), res = run.sides[1].reserve, cards = run.sides[1].cards.length;
          plays(run, 0, k);
          for (let i = 0; i < 40 && run.phase !== 'plan' && run.phase !== 'over'; i++) contEndTurn(run);
          contEndTurn(run);
          if (contGroups(run, 1).some((g) => (run.moved || []).includes(g.id))) moved++;
          while (run.phase !== 'plan' && run.phase !== 'over') { for (const b of run.battles.slice()) if (!b.result) contAutoResolve(run, b); if (run.battles.every((b) => b.result)) contAdvance(run); }
          if (run.phase === 'over' || !run.sides[1].alive) break;
          if (run.sides[1].reserve < res && !contReportOf(run.reports[run.reports.length - 1], 1).some((x) => /Home territory lost/.test(x))) spent++;
          if (run.sides[1].cards.length < cards) spent++;
          if (contFile(run, 1).p.some(Boolean)) picked++;
          had++;
        }
      }
      ok(had > 60 && !moved && !spent && !picked, 'somebody away: their ground is held, nothing moves, nothing is spent, no sealed order picked', { had, moved, spent, picked }); }
    // a truce between two people lasts, and costs its breaker as ever
    { const run = contNewRun({ seed: 3, people: [{ cs: 0, name: 'A' }, { cs: 1, name: 'B' }] });
      ok(!contTruce(run, 0, 1) && !contAllies(run, 0).length, 'two people start with no deal between them'); }
    { const run = contNewRun({ seed: 3, people: [{ cs: 0, name: 'A', team: 1 }, { cs: 1, name: 'B', team: 1 }] }), L = CONT_MAP.links.findIndex((x, i) => run.t[i].owner === 0);
      ok(contFriends(run, 0, 1) && contAllies(run, 1).includes(0) && L >= 0 && contTeam(run, 0).length === 2, 'a team stands together from the landing'); }
    // short campaigns: three years a turn
    { let off = 0, late = 0, invalid = 0, over = 0, long = 0, words = 0; const ends = {}, opened = new Set();
      for (let k = 0; k < 40; k++) {
        let turns = 0;
        const run = game(k, k % 5 === 4 ? [1, 1, 2, 2] : null, (r) => {
          turns++;
          if (r.turn > 31 || (r.turn - 1) % 3) off++;
          if (!contValid(r) || JSON.stringify(contLoad(contSave(r))) !== JSON.stringify(r)) invalid++;
          for (let s = 0; s < 4; s++) contFile(r, s).p.forEach((p, i) => { if (p && contFile(r, s).early !== i && !(contFile(r, s).at[i] >= CONT_ORDER_AT[i])) late++; else if (p && contFile(r, s).early !== i) opened.add(i + ':' + contFile(r, s).at[i]); });
          const R = r.reports[r.reports.length - 1];
          if (R) for (const s of contPeople(r)) if (contReportOf(R, s).some((x) => /Year \\d+ of|[Tt]ransmitting: year|pays? double this year|ends next year/.test(x))) words++;
        }, { short: true });
        if (run.phase === 'over') over++; if (turns > 12) long++;
        ends[run.over ? run.over.how : 'none'] = (ends[run.over ? run.over.how : 'none'] || 0) + 1;
      }
      ok(over === 40 && !off && !long && !invalid, 'forty short campaigns end by T+31, in eleven turns at most, three years a turn, and save and load', { over, off, long, invalid });
      ok(!late && opened.has('0:7') && opened.has('1:13') && opened.has('2:19'), 'their sealed orders open on the first turn from their dates: T+7, T+13, T+19', [late, ...opened]);
      ok(ends.window && ends.uplinks && !words, 'they end by the window and by the Uplinks, and their reports count turns, not years', { ends, words }); }
    { const run = contNewRun({ seed: 9, people: [{ cs: 3, name: 'A' }, { cs: 1, name: 'B' }], short: true }), full = contNewRun({ seed: 9, people: [{ cs: 3, name: 'A' }, { cs: 1, name: 'B' }] });
      contAgree(run, { kind: 'truce', from: 1, to: 0 }); const left = run.truces[0].left; contAutoTurn(run);
      ok(left === 6 && run.turn === 4 && run.truces[0].left === 3 && !('short' in full.opts), 'a truce in one lasts six years, two turns', { left, turn: run.turn, now: run.truces });
      contFile(run, 0).p[1] = 'codes'; const three = contUplinkYears(run, 0), mine = run.t.map((T, i) => i).filter((i) => run.t[i].uplink); mine.slice(0, 4).forEach((i) => { run.t[i].owner = 0; });
      ok(contUplinkYears(run, 1) === 2 && three === 2 && contUplinkYears(run, 0) === 1 && contUplinkYears(full, 1) === 3, 'the Uplinks are held two turns to win; Pathfinder Codes make it one with four of them', [three, contUplinkYears(run, 0)]);
      ok(contOrderDesc(run, 'regrowth').includes('One territory a turn') && contOrderDesc(full, 'regrowth').includes('One territory a year') && Object.keys(CONT_ORDERS).every((k) => !/(\\ba|each|this) year\\b/.test(contOrderDesc(run, k))) && contByTurn(run, 'A year. This year, each year; five years') === 'A turn. This turn, each turn; five years', 'an order says what it does by the turn there', contOrderDesc(run, 'regrowth')); }
    // the save check
    { const run = contNewRun({ seed: 3, people: [{ cs: 0, name: 'A' }, { cs: 1, name: 'B' }] }), break1 = (f) => { const r = JSON.parse(JSON.stringify(run)); f(r); return !contValid(r); };
      ok(contValid(JSON.parse(JSON.stringify(run))), 'a fresh one is sound');
      ok(break1((r) => { r.mp.names = 'x'; }) && break1((r) => { r.mp.names[0] = 7; }) && break1((r) => { r.pacts = 3; }) && break1((r) => { r.mp.me = 9; }), 'broken ones are refused'); }
    { const r = contNewRun({ seed: 5, cs: 2 }); ok(!r.mp && !r.pacts && !r.carry && contMe(r) === 0 && !('away' in r.sides[0]), 'a solo campaign carries none of it'); }
  })()`, c);
}

for (const part of ['room', 'play', 'back', 'deals'].filter(want)) {
  const c = mk([...RULES, 'contingency-battle', 'contingency-units', 'contingency-mp'], { part });
  vm.runInContext(`(() => {
    // The room: every message numbered and handed to every device in that order, the sender's too, as text (as it travels).
    const room = (n, o = {}) => {
      const R = { t: 0, seq: 0, line: [], log: [], dev: [], n };
      const people = [...Array(n)].map((_, i) => ({ cs: (i + (o.k || 0)) % 4, name: 'P' + i, ...(o.teams ? { team: o.teams[i] } : {}) }));
      R.start = () => contNewRun({ seed: o.seed || 11, people, short: !!o.short });
      R.say = (p) => (m) => { R.line.push(JSON.stringify({ t: 'cg', ...m, p })); };
      R.join = (p, x = {}) => { const ev = []; const G = cgmDevice({ me: p, gid: 'g', cfg: { clock: o.clock || 0, each: o.each || 'one' }, send: R.say(p), now: () => R.t, on: (w, y) => ev.push(w === 'battle' ? 'battle' + y.b : w), ...x }); G.ev = ev; R.dev[p] = { G, on: true, got: R.seq }; return G; };
      R.deliver = () => { let k = 0; while (R.line.length && k++ < 5000) { const m = JSON.parse(R.line.shift()); m.seq = ++R.seq; const text = JSON.stringify(m); R.log.push(text); for (const d of R.dev) if (d && d.on) { d.got = m.seq; cgmIn(d.G, JSON.parse(text)); } } };
      R.tick = (secs, dt = 1) => { for (let k = 0; k < secs / dt; k++) { R.t += dt; for (const d of R.dev) if (d && d.on) cgmTick(d.G); R.deliver(); } };
      R.see = () => { for (const d of R.dev) if (d && d.on) cgmPresence(d.G, R.dev.map((x) => !!x && x.on)); };
      R.drop = (p) => { R.dev[p].on = false; R.see(); };                                  // (the connection only)
      R.link = (p) => { const d = R.dev[p]; d.on = true; R.see(); for (const x of R.log.slice(d.got)) cgmIn(d.G, JSON.parse(x)); d.got = R.seq; R.deliver(); };
      R.live = () => R.dev.filter((d) => d && d.on && !d.G.held).map((d) => d.G);
      R.same = () => { const L = R.live(); return new Set(L.map((G) => cgmSum(G.base) + JSON.stringify(G.C))).size === 1; };
      if (!o.empty) for (let p = 0; p < n; p++) R.join(p, { run: R.start() });
      R.see();
      return R;
    };
    // A person's year, picked by dice: spending, sealed orders, moves, deals, weapons, all through the acts.
    const dice = (seed) => { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    const did = {}, act1 = (x) => { if (x) did.aim = (did.aim || 0) + 1; return x; };
    const contTargetsNear = (run, h) => { for (const a of CONT_MAP.links[h]) for (const b of CONT_MAP.links[a.to]) if (b.to !== h && !contIsArgos(b.to) && run.t[b.to].owner < 0 && !CONT_MAP.links[h].some((L) => L.to === b.to)) return b.to; return -1; };
    const plan = (G, r) => {
      const s = G.me, pick = (L) => L[Math.floor(r() * L.length)], act = (k, ...v) => { const x = cgmAct(G, k, ...v), y = k === 'truce' ? x && x.yes : x; if (y) did[k] = (did[k] || 0) + 1; return x; };
      if (!cgmPlanning(G)) return;
      const run = () => G.run;
      for (const t of contWaiting(run(), s)) act('keep', pick(CONT_FACTIONS[run().sides[s].cs].orders[t]));
      for (const O of run().offers.filter((x) => x.to === s)) act('answer', O.from, O.kind, r() < 0.7);
      for (let k = 0; k < 3; k++) {
        const held = contHeld(run(), s); if (!held.length) break;
        const w = r();
        if (w < 0.3) act('group', pick(held)); else if (w < 0.45) act('fort', pick(held)); else if (w < 0.55) act('refit', pick(Object.keys(CONT_REFITS)), 'tools'); else if (w < 0.8) act('card', pick(contCardsFor(run(), s)));
        else act('truce', pick([0, 1, 2, 3].filter((x) => x !== s)), 6);
      }
      for (const k of [...run().sides[s].cards]) if (CONT_CARDS[k].globe) { const g = contGroups(run(), s); act('use', k, k === 'silent' ? (g.length ? pick(g).id : 0) : k === 'reseed' ? pick(contHeld(run(), s)) : k === 'ringfall' ? pick(run().t.map((T, i) => i).filter((i) => run().t[i].owner !== s)) : undefined); }
      for (const k of contOrdersOf(run(), s)) if (CONT_ORDERS[k].use && r() < 0.5 && !contOrderWhy(run(), s, k)) act('call', k, pick(contOrderTargets(run(), s, k)));
      if (r() < 0.05 && run().truces.some((x) => x.a === s || x.b === s)) { const x = run().truces.find((y) => y.a === s || y.b === s); act('break', x.a === s ? x.b : x.a); }
      run().t.forEach((T, t) => { if (T.owner === s && contWeaponReady(run(), t) && r() < 0.5) { const a = pick(contWeaponTargets(run(), t)); if (a) act('aim', t, a.to, a.mode); } });
      for (const g of contGroups(run(), s)) { const ways = [...contRoutes(run(), g.id)].filter(([to]) => contMayEnter(run(), s, to)); if (ways.length && r() < 0.75) { const good = ways.filter(([to]) => run().t[to].owner !== s), w = pick(good.length ? good : ways); act('order', g.id, w[1].path); } }
    };
    // A battle's choices: now and then a card or a crew, then auto-resolve.
    const fight = (G, r) => {
      if (G.held || G.C.stage !== 'battles' || !contHere(G.base, G.me)) return;
      for (const b of cgmOpen(G.base)) if (b.sides.includes(G.me) && !cgmMyWord(G, b.id)) {
        const k = G.base.sides[G.me].cards.find((x) => CONT_CARDS[x].battle);
        if (k && !b.cards[G.me] && r() < 0.6) { cgmCard(G, b.id, k); did.bcard = (did.bcard || 0) + 1; }
        if (r() < 0.3) { cgmCrew(G, b.id); did.crew = (did.crew || 0) + 1; }
        cgmWord(G, b.id, 'auto');
      }
    };
    const year = (R, r, each) => {
      const y = R.live()[0].base.turn;
      for (let guard = 0; guard < 60 && R.live()[0].base.turn === y && R.live()[0].base.phase !== 'over'; guard++) {
        for (const G of R.live()) { if (cgmPlanning(G)) { plan(G, r); if (each) each(G); cgmReady(G, true); } fight(G, r); }
        R.deliver(); R.tick(1);
      }
    };

    if (part === 'room') {
    // 1. whole campaigns: every device's the same after every year; nobody's plan is sent before the reveal
    { let years = 0, off = 0, over = 0, early = 0, spoke = 0, undone = 0, most = 0;
      for (let k = 0; k < 14; k++) {
        const n = 2 + k % 3, R = room(n, { k, seed: 100 + k * 7, teams: k % 5 === 4 ? [1, 1, 2, 2].slice(0, n) : null, short: k % 3 === 2 }), r = dice(k * 977 + 3);
        for (let y = 0; y < 45 && R.live()[0].base.phase !== 'over'; y++) {
          const at = R.log.length, mine = [];
          year(R, r, (G) => { mine[G.me] = [G.run.sides[G.me].reserve, G.run.sides[G.me].cards.length, G.mine.length]; most = Math.max(most, G.mine.length); });
          years++; if (!R.same()) off++;
          // (acts only once every ready is in)
          let ready = new Set(), need = null;
          for (const x of R.log.slice(at).map((t) => JSON.parse(t))) { if (x.k === 'ready') x.on ? ready.add(x.p) : ready.delete(x.p); if (x.k === 'acts') { spoke++; need = need || ready.size; if (ready.size < need || ready.size < 1) early++; } if (JSON.stringify(x).includes('"acts"') && x.k !== 'acts' && x.k !== 'state') early++; }
        }
        if (R.live().every((G) => G.base.phase === 'over')) over++;
      }
      ok(over === 14 && !off, years + ' shared years of fourteen campaigns (two to four people, four of them short), every device the same after each', { over, off });
      ok(spoke > 300 && !early, 'nobody\\'s orders leave their device before everyone is ready', { spoke, early });
    }

    // 2. what the reveal does is what the person saw: with nobody else in the way, their copy and the campaign agree
    { let diff = 0, seen = 0;
      for (let k = 0; k < 40; k++) {
        const R = room(2, { seed: 500 + k }), r = dice(k + 1), A = R.dev[0].G;
        for (let y = 0; y < 6 && A.base.phase === 'plan'; y++) {
          plan(A, r); const want = cgmCopy(A.run), base = cgmCopy(A.base);
          cgmReplay(base, 0, JSON.parse(JSON.stringify(A.mine)));
          seen++; if (cgmSum(base) !== cgmSum(want)) diff++;
          cgmReady(A, true); cgmReady(R.dev[1].G, true); R.deliver();
          for (let g = 0; g < 9 && A.C.stage === 'battles'; g++) { for (const G of R.live()) for (const b of cgmOpen(G.base)) if (b.sides.includes(G.me)) cgmWord(G, b.id, 'auto'); R.deliver(); }
        }
      }
      ok(seen > 150 && !diff, 'a year done again from its list is the year the person planned (' + seen + ' years)', diff); }
    // two people readying groups in one year, and ordering them at once
    { const R = room(2, { seed: 77 }), [A, B] = R.live();
      for (const G of [A, B]) { G.base.sides[0].reserve = G.base.sides[1].reserve = 60; for (const s of [0, 1]) { let n = 0; G.base.t.forEach((T) => { if (T.owner < 0 && n < 6 && !T.uplink) { T.owner = s; T.murmur = 0; n++; } }); } cgmView(G); }
      const buy = (G) => { const g = cgmAct(G, 'group', G.base.sides[G.me].home), w = [...contRoutes(G.run, g.id)][0]; return g && cgmAct(G, 'order', g.id, w[1].path) ? [g.id, w[1].path[w[1].path.length - 1]] : null; };
      const a = buy(A), b = buy(B), n0 = A.base.nextGroup; cgmReady(A, true); cgmReady(B, true); R.deliver();
      const mv = A.base.mp.moves, went = (s, to) => mv.some((m) => m[0] === s && m[m.length - 1] === to);
      ok(a && b && a[0] === b[0] && A.base.nextGroup >= n0 + 2 && went(0, a[1]) && went(1, b[1]) && R.same(), 'two people ready a group each in one year and send it off: each goes its own way', { a, b, mv }); }

    // a weapon aimed
    { const R = room(2, { seed: 78 }), [A, B] = R.live();
      let t = -1; for (const G of [A, B]) { const h = G.base.sides[0].home, a = contTargetsNear(G.base, h); G.base.t[h].mega = 'lance'; G.base.t[h].megaAt = -2; G.base.t[a].owner = 1; G.base.t[a].fort = 3; t = a; cgmView(G); }
      const h = A.base.sides[0].home, w = contWeaponTargets(A.run, h).find((x) => x.to === t), done = w && act1(cgmAct(A, 'aim', h, w.to, w.mode)); cgmReady(A, true); cgmReady(B, true); R.deliver();
      ok(done && R.same() && contReportOf(A.base.reports[A.base.reports.length - 1], 0).some((x) => /Lance/.test(x)), 'a weapon aimed at the reveal fires', { h, t, w }); }

    // 3. Ready taken back; a plan can't change once Ready; the last to be ready turns the year
    { const R = room(3, { seed: 5 }), [A, B, C3] = R.live();
      cgmReady(A, true); R.deliver();
      ok(cgmStatus(B, 0).text === 'Ready' && cgmStatus(B, 1).text === 'Planning' && !cgmAct(A, 'fort', A.base.sides[0].home), 'Ready is seen by all, and shuts your plan');
      cgmReady(A, false); R.deliver();
      ok(cgmStatus(B, 0).text === 'Planning' && cgmPlanning(A), 'and can be taken back');
      cgmReady(B, true); cgmReady(C3, true); R.deliver(); const y = A.base.turn; ok(A.C.stage === 'plan', 'the year waits for the last');
      cgmReady(A, true); R.deliver(); ok(A.C.stage !== 'plan' || A.base.turn === y + 1, 'and turns when they are ready'); }

    // 4. the clock
    { const R = room(2, { seed: 8, clock: 120 }), [A, B] = R.live(); cgmReady(A, true); R.deliver(); R.tick(110);
      const before = A.base.turn, left = cgmLeft(A); R.tick(14);
      ok(before === 1 && left > 5 && left < 15 && (A.base.turn === 2 || A.C.stage === 'battles') && R.same(), 'the clock out: whoever is still planning is ready with what they have', { before, left, turn: A.base.turn });
      // someone's page is stuck: the host calls time a little later, and their year is what they had sent (nothing)
      const R2 = room(2, { seed: 8, clock: 120 }), G2 = R2.dev[1].G; R2.dev[1].on = false; cgmReady(R2.dev[0].G, true); R2.deliver(); R2.t = 121; let t = 0;
      while (R2.dev[0].G.base.turn === 1 && R2.dev[0].G.C.stage !== 'battles' && t++ < 60) R2.tick(1);
      ok(t > 7 && t < 35, 'someone whose page is stuck past the clock is called: the year turns ' + t + ' s later', t); }

    // 5. a dropped connection: caught up from the relay's log; out for a minute, the computer holds; back, it's theirs again
    { const R = room(3, { seed: 21 }), r = dice(4), A = R.dev[0].G; year(R, r);
      R.drop(2); ok(cgmStatus(A, 2).text === 'Reconnecting', 'a dropped connection shows');
      R.tick(20); R.link(2); ok(R.same() && !A.base.sides[2].away, 'back within the minute: nothing lost');
      const y = A.base.turn; R.drop(2); for (const p of [0, 1]) cgmReady(R.dev[p].G, true); R.deliver(); R.tick(50); const waited = A.base.turn === y && A.C.stage === 'plan';
      R.tick(20); ok(waited && A.base.sides[2].away === 1 && (A.base.turn > y || A.C.stage === 'battles'), 'out for a minute: the computer holds their ground and the year goes on without them', { waited, away: A.base.sides[2].away, y, turn: A.base.turn });
      year(R, r); year(R, r); ok(R.same() && cgmStatus(A, 2).text === 'Away: computer plays', 'for as long as it takes');
      R.link(2); R.tick(3); ok(R.same() && !A.base.sides[2].away && R.dev[2].G.base.turn === A.base.turn, 'and hands it back the moment they are here', { same: R.same(), a: A.base.sides[2].away }); 
      cgmBye(R.dev[1].G); R.deliver(); R.drop(1); ok(A.base.sides[1].away === 1, 'somebody leaving is covered at once');
      year(R, r); ok(R.same(), 'and the others play on'); }

    // 6. the host goes: the next device does its jobs, and the year is the same
    { const R = room(3, { seed: 31 }), r = dice(6); year(R, r); ok(cgmHost(R.dev[0].G) && !cgmHost(R.dev[1].G), 'the first connected device is the host');
      R.drop(0); ok(cgmHost(R.dev[1].G), 'it goes: the next one is'); R.tick(70); for (let y = 0; y < 3; y++) year(R, r); ok(R.same() && R.dev[1].G.base.sides[0].away === 1, 'three years on, the others still agree');
      R.link(0); R.tick(8); ok(R.same() && !R.dev[1].G.base.sides[0].away && cgmHost(R.dev[0].G), 'the first host back: theirs again'); }

    // 7. a reloaded page asks for the campaign, mid-year and in the battles; what it had planned is done again
    { const R = room(3, { seed: 41 }), r = dice(9); year(R, r);
      const B = R.dev[1].G; plan(B, r); const mine = JSON.parse(JSON.stringify(B.mine)), plan0 = cgmSum(B.run);
      R.drop(1); const N = R.join(1); R.see(); R.deliver(); const got = !N.held; cgmRedo(N, mine);
      ok(got && R.same() && N.ev.includes('joined'), 'a reloaded page has the campaign back from the others');
      ok(cgmSum(N.run) === plan0 && N.mine.length === mine.length, 'with the year it was planning');
      cgmReady(R.dev[0].G, true); R.deliver(); R.drop(0); const H = R.join(0); R.see(); R.deliver(); ok(!H.held && R.same() && H.C.ready.includes(0), 'the host\\'s page too, and it was ready still');
      for (let k = 0; k < 12; k++) { const p = k % 3; year(R, r); R.drop(p); R.join(p); R.see(); R.deliver(); R.tick(1); if (!R.same()) { ok(false, 'reload ' + k + ' in step'); break; } if (R.live()[0].base.phase === 'over') break; }
      ok(R.same(), 'a page reloaded every year, a dozen years, in step'); }

    // 8. everyone gone: whoever has the copy that is the furthest on brings it back
    { const R = room(3, { seed: 51 }), r = dice(12); year(R, r); const old = cgmCopy(R.dev[0].G.base); year(R, r); const now = cgmCopy(R.dev[2].G.base);
      const Q = room(3, { seed: 51, empty: true }); Q.join(0, { keep: old }); Q.join(1); Q.join(2, { keep: now }); Q.see(); Q.deliver(); Q.tick(25);
      ok(Q.live().length === 3 && Q.same() && Q.dev[0].G.base.turn === now.turn && now.turn > old.turn, 'three empty pages: the copy that is the furthest on is everyone\\'s', { live: Q.live().length, turn: Q.dev[0].G.base && Q.dev[0].G.base.turn, now: now.turn });
      year(Q, r); ok(Q.same(), 'and the campaign goes on'); }

    // 9. a copy that differs is put right
    { const R = room(2, { seed: 61 }), r = dice(15); year(R, r); R.dev[1].G.base.sides[2].reserve += 3; cgmView(R.dev[1].G); const off = !R.same(); year(R, r); R.tick(2);
      ok(off && R.same(), 'a device whose campaign differs asks for the host\\'s, and has it'); }

    // 10. rubbish in: nothing breaks, and every device makes the same of it
    { const R = room(2, { seed: 71 }), r = dice(20), bad = [['order', 99, [1]], ['order', -9, [3]], ['order', 1], ['refit', 'constructor'], ['refit', '__proto__'], ['card', 'toString'], ['use', 'silent', 99], ['fort', -1], ['fort', 'x'], ['group', 999], ['truce', 1, -50, 1], ['truce', 9, 1], ['aim'], ['call', 'broker', 0], ['answer', 1, 'alliance', true], ['__proto__'], 7, null, ['order', 3, [1, 2, 3, 4, 5]]];
      for (let y = 0; y < 5; y++) { year(R, r, (G) => { if (G.me === 1) G.mine = G.mine.concat(bad); }); for (const m of [{ k: 'word', b: 1, w: 'x' }, { k: 'card', b: 'a', c: 'constructor' }, { k: 'late', y: 99 }, { k: 'gone', s: 9 }, { k: 'gone' }, { k: 'acts', y: 1, acts: 3 }, { k: 'zzz' }, {}]) R.say(1)(m); R.deliver(); }
      const S = R.dev[0].G.base.sides; ok(R.same() && contValid(cgmCopy(R.dev[0].G.base)) && S.every((x) => Number.isInteger(x.reserve) && x.reserve >= 0), 'rubbish from a device: passed over, the same on every device', S.map((x) => x.reserve)); }

    // 11. two devices' battle: resolved only when both have said so
    { let both = 0, early = 0;
      for (let k = 0; k < 60 && both < 5; k++) {
        const R = room(2, { seed: 900 + k }), r = dice(k + 40), A = R.dev[0].G, B = R.dev[1].G;
        for (let y = 0; y < 12 && A.base.phase !== 'over'; y++) {
          for (const G of [A, B]) if (cgmPlanning(G)) { plan(G, r); cgmReady(G, true); } R.deliver();
          for (let g = 0; g < 20 && A.C.stage === 'battles'; g++) {
            const b = cgmOpen(A.base).find((x) => x.sides.includes(0) && x.sides.includes(1));
            if (b) { const n = A.base.mp.n; both++; cgmWord(A, b.id, 'auto'); R.deliver(); if (A.base.mp.n !== n || cgmStatus(A, 0).text === undefined || cgmStatus(B, 1).text !== 'Choosing') early++; cgmWord(B, b.id, 'auto'); R.deliver(); if (A.base.mp.n === n) early++; }
            for (const G of [A, B]) fight(G, r); R.deliver();
          }
        }
      }
      ok(both >= 5 && !early, 'a battle between two people is auto-resolved only when both say so (' + both + ')', { both, early }); }
    { const all = Object.keys(CGM_ACTS).filter((k) => !did[k]); ok(!all.length && did.bcard && did.crew, 'every kind of thing a person can do was done somewhere above', { missing: all, did }); }
    ok(JSON.stringify(cgmCopy(room(2, { seed: 5 }).live()[0].base)).length < 60000, 'a campaign is small enough to send');
    }

    if (part === 'deals') {
    // 18. a truce, offered and taken while everyone plans
    const free = (run) => { for (let t = 0; t < CONT_MAP.n; t++) if (run.t[t].owner < 0 && !contIsArgos(t) && t !== CONT_MAP.hollow) { const N = CONT_MAP.links[t].filter((x) => x.kind !== 'orbit' && x.kind !== 'below' && !contIsArgos(x.to) && run.t[x.to].owner < 0 && x.to !== CONT_MAP.hollow).map((x) => x.to); if (N.length >= 3) return [t, ...N]; } return null; };
    const both = (R, f) => { for (const d of R.dev) { f(d.G.base); if (d.G.run !== d.G.base) f(d.G.run); } };
    { const R = room(3, { seed: 6000 }), [A, B, C] = R.dev.map((d) => d.G), F = free(A.base);
      both(R, (run) => { run.t[F[0]].owner = 1; run.t[F[0]].fort = 0; const g = contGroups(run, 0)[0]; run.t[F[1]].owner = 0; g.at = F[1]; });
      const g = contGroups(A.run, 0)[0];
      ok(cgmAct(A, 'order', g.id, [F[0]]) && A.run.orders[g.id], 'an order into their ground');
      cgmOffer(B, 0, 'alliance', true); R.deliver(); ok(!A.C.asks.length, 'no alliance before a truce', A.C.asks);
      cgmOffer(A, 1, 'truce', true); R.deliver();
      ok(R.same() && B.C.asks.length === 1 && !contTruce(B.base, 0, 1), 'offered: everyone has it, nothing is in force', B.C.asks);
      const L = R.join(2); R.log.forEach((x) => cgmIn(L, JSON.parse(x))); R.tick(12); ok(!L.held && L.C.asks.length === 1, 'a page reloaded still has the offer', L.C && L.C.asks);
      cgmOffer(A, 1, 'truce', false); R.deliver(); ok(!B.C.asks.length && R.same(), 'taken back');
      cgmOffer(A, 1, 'truce', true); R.deliver(); cgmAnswerTo(B, 0, 'truce', false); R.deliver(); ok(!A.C.asks.length && !contTruce(A.base, 0, 1), 'declined');
      cgmAnswerTo(L, 0, 'truce', true); cgmAnswerTo(B, 2, 'truce', true); R.deliver(); ok(!A.base.truces.length, 'nobody can say yes to what they were not offered');
      cgmOffer(A, 1, 'truce', true); cgmOffer(B, 0, 'truce', true); R.deliver();
      ok(R.same() && A.base.truces.length === 1 && contTruce(A.run, 0, 1).left === CONT.truceTurns && !A.C.asks.length, 'both offered at once: it is a deal', A.base.truces);
      ok(!A.run.orders[g.id] && !contMayEnter(A.run, 0, F[0]) && A.mine.some((a) => a[0] === 'order'), 'the order into their ground is off, on the plan at once', A.run.orders);
      for (const G of [A, B, L]) cgmReady(G, true); R.deliver(); R.tick(2);
      ok(A.base.t[F[0]].owner !== 0 && contGroup(A.base, g.id).at === F[1], 'and at the reveal', [A.base.t[F[0]], A.base.year, A.base.phase, A.base.battles.map((b) => [b.at, b.sides]), F]);
      const rep = A.base.reports[A.base.reports.length - 1]; if (A.base.phase === 'plan') ok(contReportOf(rep, 0).concat(contReportOf(rep, 1)).filter((x) => /Truce with/.test(x)).length === 2 && !contReportOf(rep, 2).some((x) => /Truce with/.test(x)), 'the report of the two says so, and nobody else\\'s', [0, 1, 2].map((s) => contReportOf(rep, s)));
    }
    // 19. five years kept: in the last one an alliance; only one at a time; its Uplinks count together
    { const R = room(3, { seed: 6001 }), r = dice(9), [A, B, C] = R.dev.map((d) => d.G);
      const quiet = () => { const y = A.base.turn; for (let k = 0; k < 40 && A.base.turn === y; k++) { for (const G of [A, B, C]) { cgmReady(G, true); fight(G, r); } R.deliver(); R.tick(1); } };
      cgmOffer(A, 1, 'truce', true); R.deliver(); cgmAnswerTo(B, 0, 'truce', true); R.deliver();
      let early = 0; for (let k = 0; k < 4; k++) { if (!cgmDealWhy(A.base, 0, 1, 'alliance')) early++; quiet(); }
      ok(!early && contTruce(A.base, 0, 1).left === 1 && !cgmDealWhy(A.base, 1, 0, 'alliance') && cgmDealWhy(A.base, 0, 1, 'truce') === 'friends', 'an alliance can be offered in the truce\\'s last year', [early, A.base.truces]);
      cgmOffer(B, 0, 'alliance', true); R.deliver(); cgmAnswerTo(A, 1, 'alliance', true); R.deliver();
      ok(R.same() && contAllies(A.base, 0).join() === '1' && contAllies(B.run, 1).join() === '0' && !contTruce(A.base, 0, 1) && cgmDealWhy(A.base, 0, 2, 'alliance') === 'no', 'allied: the truce is over, and it is one alliance at a time', A.base.pacts);
      quiet(); quiet(); ok(R.same() && contAllies(A.base, 1).join() === '0' && contValid(cgmCopy(A.base)), 'and it lasts'); }
    // 19b. near an Uplink win: no new truce, and no alliance out of one under notice
    { const R = room(3, { seed: 6001 }), [A, B] = R.dev.map((d) => d.G);
      cgmOffer(A, 1, 'truce', true); R.deliver(); cgmAnswerTo(B, 0, 'truce', true); R.deliver();
      both(R, (run) => { run.sides[0].streak = 1; const T = contTruce(run, 0, 1); T.left = 1; T.notice = true; });
      ok(cgmDealWhy(A.base, 0, 1, 'alliance') === 'win' && cgmDealWhy(B.base, 1, 0, 'alliance') === 'win' && cgmDealWhy(A.base, 0, 2, 'truce') === 'win' && !cgmDealWhy(A.base, 1, 2, 'truce'), 'with one of them transmitting, two people make no deals');
      cgmOffer(B, 0, 'alliance', true); R.deliver(); ok(!A.C.asks.length && R.same(), 'and an offer of one goes nowhere', A.C.asks); }
    // 20. a truce broken costs a star each, and opens the way; the Truce Broker's can't be, nor refused
    { const R = room(2, { seed: 6002, k: 0 }), [A, B] = R.dev.map((d) => d.G), F = free(A.base);
      both(R, (run) => { run.t[F[0]].owner = 1; run.t[F[0]].fort = 0; const g = contGroups(run, 0)[0]; run.t[F[1]].owner = 0; g.at = F[1]; g.stars = 3; run.t[F[2]].owner = 1; contGroups(run, 1)[0].at = F[2]; });
      cgmOffer(A, 1, 'truce', true); R.deliver(); cgmAnswerTo(B, 0, 'truce', true); R.deliver();
      const g = contGroups(A.run, 0)[0];
      ok(!cgmAct(A, 'order', g.id, [F[0]]) && cgmAct(A, 'break', 1) && contGroup(A.run, g.id).stars === 2 && cgmAct(A, 'order', g.id, [F[0]]), 'broken: a star, and the way is open', A.run.orders);
      ok(!cgmDealWhy(B.base, 1, 0, 'truce') === false && !!contTruce(B.base, 0, 1), 'nobody else knows yet');
      for (const G of [A, B]) cgmReady(G, true); R.deliver(); R.tick(1);
      ok(R.same() && A.base.t[F[0]].owner === 0 && A.base.sides[0].broke === 1, 'the year turns: it is broken and the ground taken', A.base.t[F[0]]); }
    { const cs = Object.keys(CONT_FACTIONS).find((k) => Object.values(CONT_FACTIONS[k].orders).some((x) => x.includes('broker'))) | 0, R = room(2, { seed: 6003, k: cs }), [A, B] = R.dev.map((d) => d.G), F = free(A.base);
      both(R, (run) => { run.t[F[0]].owner = 0; run.t[F[0]].fort = 1; run.t[F[1]].owner = 1; contGroups(run, 1)[0].at = F[1]; contFile(run, 0).p[2] = 'broker'; });
      const has = contHas(A.run, 0, 'broker'), g = contGroups(B.run, 1)[0];
      ok(has && cgmAct(B, 'order', g.id, [F[0]]) && cgmAct(A, 'call', 'broker', 1), 'the Truce Broker, on a person', [has, contOrderWhy(A.run, 0, 'broker')]);
      for (const G of [A, B]) cgmReady(G, true); R.deliver(); R.tick(1);
      const T = contTruce(A.base, 0, 1); ok(R.same() && T && T.firm && contGroup(A.base, g.id).at === F[1] && !contBreakTruce(cgmCopy(A.base), 1, 0), 'they can\\'t refuse it, their orders are off, and it can\\'t be broken', T); }
    // 21. allies ordered onto the same ground: the stronger goes in, the other stops next door and fights beside it
    { const run = (o) => { const x = contNewRun({ seed: 6100, people: [0, 1, 2].map((i) => ({ cs: i, name: 'P' + i, team: o.team[i] })) }), F = free(x); [0, 1].forEach((s) => { const g = contGroups(x, s)[0]; x.t[F[1 + s]].owner = s; g.at = F[1 + s]; g.stars = o.stars[s]; contOrder(x, g.id, [F[0]]); }); x.t[F[0]].murmur = o.murmur || 0; if (o.foe) { x.t[F[0]].owner = 2; x.t[F[0]].fort = 2; } return [x, F, [0, 1].map((s) => contGroups(x, s)[0])]; };
      const [x, F, g] = run({ team: [1, 1, 2], stars: [2, 4] }); contMoves(x);
      ok(x.t[F[0]].owner === 1 && !x.battles.length && g[0].at === F[1] && g[0].stars === 2 && g[1].at === F[0], 'empty ground: the stronger has it, the other is next door, no star lost', [x.t[F[0]], g, x.battles]);
      const [y, E, h] = run({ team: [1, 1, 2], stars: [4, 2], foe: 1 }); contMoves(y); const b = y.battles.find((z) => z.at === E[0]);
      ok(b && b.sides.join() === '2,0' && contHelpers(y, b, 0).some((z) => z.id === h[1].id), 'against someone: one of them goes in, the other beside it', b);
      const [z, , ] = run({ team: [1, 2, 2], stars: [2, 4] }); contMoves(z); ok(z.battles.some((q) => q.sides.join() === '0,1'), 'not allied: they fight for it', z.battles);
      const [w, W] = run({ team: [1, 1, 2], stars: [3, 3], murmur: 2 }); contMoves(w); ok(w.battles.length === 1 && w.battles[0].kind === 'murmur' && w.battles[0].sides.length === 2 && contHelpers(w, w.battles[0], w.battles[0].sides[0]).length >= 1, 'against the Murmur: together', [w.groups, W]);
    }
    // 22. whole campaigns with offers going back and forth: the same on every device, and no allies fight each other
    { const seen = { truce: 0, alliance: 0, side: 0 }, bad = [];
      for (let k = 0; k < 8; k++) {
        const n = 2 + k % 3, R = room(n, { k, seed: 6200 + k * 3, teams: k % 4 === 3 ? [1, 1, 2, 2].slice(0, n) : null }), r = dice(k + 40), A = R.dev[0].G;
        for (let y = 0; y < 13 && A.base.phase !== 'over'; y++) {
          for (const { G } of R.dev) for (let t = 0; t < n; t++) if (t !== G.me && r() < 0.8) { const kind = ['alliance', 'truce'].find((x) => !cgmDealWhy(G.base, G.me, t, x)); if (kind) cgmOffer(G, t, kind, true); }
          R.deliver(); for (const { G } of R.dev) for (const D of G.C.asks.filter((x) => x.to === G.me)) cgmAnswerTo(G, D.from, D.kind, r() < 0.8); R.deliver();
          seen.truce += A.base.truces.filter((x) => x.since === A.base.turn && A.base.sides[x.a].human && A.base.sides[x.b].human).length; seen.alliance += A.base.pacts.filter((x) => x.since === A.base.turn && A.base.sides[x.a].human && A.base.sides[x.b].human).length;
          year(R, r, () => {}); for (const { G } of R.dev) if (G.base.battles.some((b) => b.sides.some((s) => s !== CONT_MURMUR && contAllies(G.base, s).some((a) => b.sides.includes(a))))) bad.push([k, y, 'allies fight']);
          if (!R.same()) { bad.push([k, y, 'differ']); break; }
        }
        if (!contValid(cgmCopy(A.base))) bad.push([k, 'invalid']);
      }
      ok(!bad.length && seen.truce > 5 && seen.alliance > 0, 'campaigns with offers going back and forth ' + JSON.stringify(seen), bad); }
    }

    if (part === 'back') {
    // 15. another evening: a new room, the copies everyone kept, the one that's the furthest on goes on
    const again = (n, o, keeps, seats, sat = 's1') => { const Q = room(n, { ...o, empty: true }); keeps.forEach((k, p) => { if (typeof seats[p] === 'string') Q.join(p, { keep: k ? cgmCopy(k) : null, seats, sat }); }); Q.see(); for (const d of Q.dev) if (d) for (let s = 0; s < 4; s++) if (!Q.dev[s]) d.G.up[s] = false; Q.deliver(); Q.tick(1); return Q; };
    let steps = 0, off = [];
    for (let k = 0; k < 8; k++) {
      const n = 2 + k % 3, o = { k, seed: 5000 + k * 7, teams: k % 4 === 1 ? [1, 1, 1] : k % 4 === 2 ? [1, 1, 2, 2] : null }, R = room(n, o), r = dice(k + 70);
      for (let y = 0; y < 1 + k % 4; y++) year(R, r);
      const old = R.live().map((G) => cgmCopy(G.base)); year(R, r); const now = R.live().map((G) => cgmCopy(G.base)); if (now[0].phase === 'over') continue;
      // the last person isn't there; the first has an older copy
      const seats = [0, 1, 2, 3].map((s) => (s < n - 1 || n === 2 && s < 2 ? 'P' + s : null)), Q = again(n, o, now.map((c, p) => (p ? c : old[p])), seats), A = Q.live()[0];
      if (Q.live().length !== seats.filter(Boolean).length || !Q.same() || A.base.turn !== now[0].turn) { off.push(['back', k, Q.live().length, A && A.base.turn, now[0].turn]); continue; }
      if (n > 2 && (A.base.sides[n - 1].away !== 1 || cgmStatus(A, n - 1).text !== (A.base.sides[n - 1].alive ? 'Away: computer plays' : 'Out of the campaign'))) off.push(['held', k, A.base.sides[n - 1].away, A.base.sides[n - 1].alive, cgmStatus(A, n - 1).text]);
      for (let y = 0; y < 2; y++) year(Q, r);
      if (!Q.same()) off.push(['on', k]);
      if (n > 2 && A.base.phase !== 'over') { // the missing one comes, by the code: the whole log, and their own old copy
        const G = Q.join(n - 1, { keep: now[n - 1], seats, sat: 's1' }); for (const x of Q.log) cgmIn(G, JSON.parse(x)); Q.see(); Q.deliver(); Q.tick(3);
        if (!Q.same() || G.held || G.base.sides[n - 1].away) off.push(['late', k, !!G.held, Q.same()]);
        year(Q, r); if (!Q.same()) off.push(['late on', k]);
      }
      // someone gives theirs up: the computer plays it, in a doctrine of its own, still on its team
      if (A.base.phase === 'over') continue;
      const T = JSON.stringify(A.base.mp.teams || null); Q.dev[1].G.send({ k: 'quit' }); Q.deliver(); Q.drop(1);
      const S = A.base.sides[1]; steps++;
      if (S.human || !CONT_DOCTRINES.includes(S.doctrine) || S.away || !Q.same() || JSON.stringify(A.base.mp.teams || null) !== T || contPeople(A.base).includes(1) || A.base.sides.some((x, s) => s !== 1 && !x.human && x.doctrine === S.doctrine)) off.push(['quit', k, S.human, S.doctrine]);
      for (let y = 0; y < 3; y++) year(Q, r);
      if (!Q.same() || !contValid(cgmCopy(A.base))) off.push(['quit on', k]);
      if (A.base.phase === 'over') continue;
      // yet another evening: someone new takes that vanguard, and the host gives the third to the computer
      const c = cgmCopy(A.base), seats2 = [0, 1, 2, 3].map((s) => (s < 2 ? ['P0', 'Nia'][s] : s < n ? ['ai'] : null)), Z = again(2, { ...o, teams: o.teams }, [c, null], seats2, 's2'), B = Z.live()[1];
      if (!B || !Z.same() || B.base.mp.names[1] !== 'Nia' || !contHere(B.base, 1) || B.base.sides[1].doctrine !== null || (n > 2 && B.base.sides[2].human)) off.push(['new', k, Z.live().length]);
      for (let y = 0; y < 2; y++) year(Z, r);
      if (!Z.same() || !contValid(cgmCopy(Z.live()[0].base))) off.push(['new on', k]);
    }
    ok(!off.length && steps >= 5, 'brought back in a new room: the copy that is the furthest on, the missing covered and back late, one given up, one taken over (' + steps + ')', off);
    // everyone's page reloaded in that same room: nobody is seated again (someone who gave theirs up since stays gone)
    { const R = room(3, { seed: 5100 }), r = dice(3); year(R, r); const c = R.live().map((G) => cgmCopy(G.base)), seats = ['P0', 'P1', 'P2', null], Q = again(3, { seed: 5100 }, c, seats);
      Q.dev[2].G.send({ k: 'quit' }); Q.deliver(); Q.drop(2); year(Q, r); const k = [0, 1].map((p) => cgmCopy(Q.dev[p].G.base)); Q.drop(0); Q.drop(1);
      Q.join(0, { keep: k[0], seats, sat: 's1' }); Q.join(1, { keep: k[1], seats, sat: 's1' }); Q.see(); Q.deliver(); Q.tick(25);
      ok(Q.same() && Q.live().length === 2 && !Q.dev[0].G.base.sides[2].human, 'everyone reloaded: whoever had given theirs up stays gone', Q.live().length); }
    // a battle under way as everyone stopped: it's chosen again, and it's still theirs to play
    { let seen = 0;
      for (let k = 0; k < 40 && !seen; k++) {
        const R = room(2, { seed: 4000 + k }), r = dice(k + 3), A = R.dev[0].G;
        for (let y = 0; y < 8 && !Object.keys(A.C.play).length && A.base.phase !== 'over'; y++) for (let g = 0; g < 30 && !Object.keys(A.C.play).length; g++) {
          for (const { G } of R.dev) { if (cgmPlanning(G)) { plan(G, r); cgmReady(G, true); } if (G.C.stage === 'battles') for (const b of cgmOpen(G.base)) if (cgmIn1(G.base, b).includes(G.me)) cgmWord(G, b.id, cgmWhyNotPlay(G, b, G.me) ? 'auto' : 'play'); } R.deliver();
        }
        const id = +Object.keys(A.C.play)[0]; if (!id) continue;
        const Q = again(2, { seed: 4000 + k }, R.dev.map((d) => cgmCopy(d.G.base)), ['P0', 'P1', null, null]), G = Q.live()[0], b = G && G.base.battles.find((x) => x.id === id), s = A.C.play[id].who[0];
        seen++;
        ok(Q.same() && G.C.stage === 'battles' && b && !b.result && !b.order && !cgmHad(G.base).includes(s) && Q.dev[s].G && !cgmSpent(Q.dev[s].G, s, id), 'a battle under way as everyone stopped is theirs to play when they are back', { b, used: G && G.base.mp.used });
      }
      ok(seen === 1, 'seen', seen); }
    }

    if (part === 'play') {
    // 12. battles played: campaigns where people play what they may. A battle "played" here is a made-up outcome, each
    //     device of those in it sending its own: the first to arrive counts for everyone
    const outOf = (b, r) => { const W = b.sides[Math.floor(r() * b.sides.length)], n = b.order.length; return { winner: W, survivors: { [W]: Math.floor(r() * 20) }, mega: null, forts: Math.floor(r() * 3), keepMega: false, withdrew: false, razed: { [W]: 5 }, logs: [], hands: b.order.map(() => []), used: b.order.map(() => []), pre: b.order.map(() => -1) }; };
    const T = { begun: 0, people: 0, beside: 0, over: 0, twice: 0, first: 0, split: 0, off: 0, busy: 0, reload: 0, taken: 0 };
    const words = (G, r) => {
      if (G.held || G.C.stage !== 'battles' || !contHere(G.base, G.me)) return;
      for (const b of cgmOpen(G.base)) {
        if (G.C.play[b.id] || cgmMyWord(G, b.id)) { if (!G.C.play[b.id] && cgmMyWord(G, b.id) === 'play' && r() < 0.3) cgmWord(G, b.id, 'go'); continue; }
        if (cgmIn1(G.base, b).includes(G.me)) {
          const no = cgmWhyNotPlay(G, b, G.me); if (no && no.k === 'first') T.first++;
          cgmWord(G, b.id, no || r() < 0.3 ? 'auto' : 'play');
        } else if (cgmMates(G, b)[G.me] !== undefined && r() < 0.8) cgmWord(G, b.id, r() < 0.7 && !cgmSpent(G, G.me, b.id) ? 'join' : 'no');
      }
    };
    const yearOf = (R, r) => {
      const y = R.live()[0].base.turn, had = {};
      for (let g = 0; g < 400 && R.live()[0].base.turn === y && R.live()[0].base.phase !== 'over'; g++) {
        for (const G of R.live()) { if (cgmPlanning(G)) { plan(G, r); cgmReady(G, true); } words(G, r); R.deliver(); }
        const A = R.live()[0], run = A.base;
        if (!R.same()) { T.off++; return; }
        const inIt = Object.values(A.C.play).flatMap((P) => P.who); if (new Set(inIt).size !== inIt.length) T.busy++;
        for (const id of Object.keys(A.C.play)) {
          const b = run.battles.find((x) => x.id === +id), P = A.C.play[id];
          if (!had[id]) { had[id] = P.who.slice(); T.begun++; if (b.order.filter((s) => P.who.includes(s)).length > 1) T.people++; if (b.with) T.beside++;
            if (contBattleSetup(run, b).seat.some((X, p) => X.side !== b.order[p])) T.split++; }
          if (r() < 0.15 && R.dev.length > 2) { const p = P.who[0]; R.drop(p); R.join(p); R.see(); R.deliver(); R.tick(1); T.reload++; if (!R.dev[p].G.C || !R.dev[p].G.C.play[id]) T.off++; }
          if (r() < 0.4) { for (const s of P.who) if (R.dev[s].G.C.play[id]) cgmResult(R.dev[s].G, +id, P.e, outOf(b, r)); R.deliver(); const N = R.live()[0], c2 = N.base.battles.find((x) => x.id === +id); if (N.C.play[id] || (N.base.turn === y && c2 && !c2.result)) T.taken++; T.over++; }
        }
        if (!R.o.all) { const n = {}; for (const w of Object.values(had)) for (const s of w) n[s] = (n[s] || 0) + 1; if (Object.values(n).some((x) => x > 1)) T.twice++; }
        R.tick(1);
      }
      if (R.live()[0].base.turn === y && R.live()[0].base.phase !== 'over') T.stuck = (T.stuck || 0) + 1;
    };
    for (let k = 0; k < 12; k++) {
      const n = 2 + k % 3, all = k % 4 === 3, R = room(n, { k, seed: 3000 + k * 13, each: all ? 'all' : 'one', teams: [null, [1, 1, 1], [1, 1, 2, 2]][n === 3 ? 1 : n === 4 ? 2 : 0] }), r = dice(k * 91 + 5); R.o = { all };
      for (let y = 0; y < 31 && R.live()[0].base.phase !== 'over'; y++) yearOf(R, r);
      if (!R.same() || !contValid(cgmCopy(R.live()[0].base))) T.off++;
    }
    ok(T.begun > 60 && T.people > 5 && T.beside > 5 && T.over === T.begun && !T.off && !T.stuck && !T.taken, 'a dozen campaigns with their battles played: the same on every device', T);
    ok(!T.twice && !T.busy, 'one battle a year each (or every one, if the host set it), one at a time', T);
    ok(T.first > 0, 'a battle against a person comes first', T);
    ok(!T.split && T.reload > 5, 'the seats stay as they were when it began, and a page reloaded in it is still in it', T);

    // 13. a battle everyone in it has left: called off, and auto-resolved; one nobody has the game of any more: again
    { let done = 0;
      for (let k = 0; k < 40 && done < 2; k++) {
        const R = room(2, { seed: 4000 + k }), r = dice(k + 3), A = R.dev[0].G, B = R.dev[1].G;
        for (let y = 0; y < 8 && !Object.keys(A.C.play).length && A.base.phase !== 'over'; y++) for (let g = 0; g < 30; g++) {
          for (const G of [A, B]) { if (cgmPlanning(G)) { plan(G, r); cgmReady(G, true); } if (G.C.stage === 'battles') for (const b of cgmOpen(G.base)) if (cgmIn1(G.base, b).includes(G.me)) cgmWord(G, b.id, G.me === 1 && !cgmWhyNotPlay(G, b, 1) ? 'play' : 'auto'); } R.deliver();
          if (Object.keys(A.C.play).length || A.C.stage === 'over') break;
        }
        const id = +Object.keys(A.C.play)[0], P = id && A.C.play[id]; if (!P || P.who.length !== 1 || P.who[0] !== 1) continue;
        const n = A.base.mp.n, b = A.base.battles.find((x) => x.id === id);
        if (done === 0) {
          B.send({ k: 'again', b: id, e: 0 }); B.send({ k: 'again', b: id, e: 0 }); R.deliver();
          const once = A.C.play[id].e === 1; cgmResult(B, id, 0, outOf(b, r)); R.deliver();
          ok(once && A.C.play[id] && R.same() && B.ev.filter((x) => x === 'battle' + id).length === 2, 'a battle whose game is lost begins again, once; the old one no longer counts', { e: A.C.play[id] });
          R.drop(1); R.tick(120); const held = A.base.sides[1].away === 1 && !b.result && cgmLeft(A) === null; R.tick(CGM.hold + 10);
          ok(held && b.result && !b.result.played, 'everyone in it away: it waits for them a while, then it is auto-resolved', { held, r: b.result });
        } else { cgmBye(B); R.deliver(); ok(b.result && !b.result.played && R.same(), 'and at once when they leave the room', b.result); }
        done++;
      }
      ok(done === 2, 'both seen', done); }
    // 14. an outcome that couldn't be
    { const b = { sides: [0, 1], order: [0, 1] }, good = outOf(b, dice(1));
      ok(!!cgmOutcome(b, good) && [null, 5, {}, { winner: 2 }, { winner: '0' }].every((x) => cgmOutcome(b, x) === null) && cgmOutcome(b, { winner: 1, hands: [['toString'], []], used: [[], []], pre: [0, 0], survivors: { 1: -5 }, mega: 'constructor', forts: 77 }).hands === null && !('forts' in cgmOutcome(b, { winner: 1, forts: 77 })), 'an outcome that could not be is refused, or cut to what can'); }
    }
  })()`, c);
}

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);

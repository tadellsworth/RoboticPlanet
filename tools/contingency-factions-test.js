// Contingency's factions and sealed orders (js/contingency-orders.js, js/contingency-battle.js; CONTINGENCY.md, Factions).
//  rules:   the table, the dates orders open, picking, each milestone, what every strength, weakness and order does on the
//           globe, campaigns saved before the factions (tools/fixtures), broken files refused, the same seed the same campaign.
//  reacts:  what the rivals make of the orders the others open (CONT_ANSWER): only what they have heard, their picks and the
//           report's line, truce terms, the Warden's walls, Contract Crews, the ground that pays; and truces near a win.
//  battle:  what each lands or changes in a battle, the prices paid and given back, crews and convoys, a battle saved and
//           loaded, one saved before the factions (tools/fixtures), and nothing of it in any other game.
//  Balance: whole campaigns with the computer on every side and its picks at random: each callsign wins its share, and
//           neither order of a pair leaves the other behind (CONT_ODDS is tuned on this). `picks`: the same with the picks
//           the rivals really make, answers and all.
// Run: node tools/contingency-factions-test.js [rules | reacts | battle | balance | picks]   (all of them: about a minute; they can run side by side)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { gunzipSync } = require('zlib');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
const old = (f) => gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures', f + '.json.gz'))).toString('utf8');
let bad = 0;
const ok = (c, what, more) => { console.log((c ? 'ok   ' : 'FAIL ') + what + (c || more === undefined ? '' : ': ' + (typeof more === 'string' ? more : JSON.stringify(more)))); if (!c) bad++; };
const only = process.argv[2], want = (k) => !only || only === k;
const mk = (files) => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Uint16Array, Float32Array, Float64Array, sfx: () => {}, ok, old };
  vm.createContext(c);
  vm.runInContext(files.map(read).join('\n'), c, { filename: 'terrafall.js' });
  return c;
};
const RULES = ['util', 'defs', 'contingency-atlas', 'contingency-orders', 'contingency'];
const GAME = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'territories', 'missions', 'orders', 'landmarks', 'contingency-atlas', 'contingency-orders', 'contingency', 'contingency-battle', 'contingency-units'];
const icons = new Set([...read('contingency-orders-ui').matchAll(/^ {2}(\w+): '</gm)].map((m) => m[1]));

function rules() {
  const ix = CONT_MAP.ix, X = CONT_FX;
  // a campaign with you as callsign cs, no one's groups, only your home held; `own`: more territories of yours
  const camp = (cs, turn = 7, own = []) => {
    const run = contNewRun({ seed: 11, callsign: cs, difficulty: 'normal', events: false });
    run.turn = turn; run.groups = []; run.meter = 0;
    run.t.forEach((T, t) => { T.murmur = 0; T.fort = 0; if (T.owner === 0 && t !== run.sides[0].home) T.owner = -1; });
    for (const t of own) run.t[t].owner = 0;
    run.sides[0].reserve = 30;
    return run;
  };
  const give = (run, s, ...ks) => { const F = contFile(run, s); for (const k of ks) { F.p[CONT_ORDERS[k].tier] = k; F.at[CONT_ORDERS[k].tier] = run.turn; } return run; };
  const extra = (run, name) => (contOrderIncome(run, 0).find((x) => x[0] === name) || [0, 0])[1];
  const near = (t, kind = 'land') => CONT_MAP.links[t].filter((L) => L.kind === kind).map((L) => L.to);
  const spread = (from, n, sea) => { const out = [from]; for (const a of out) for (const L of CONT_MAP.links[a]) if (out.length < n && (L.kind === 'land' || (sea && L.kind === 'sea')) && !out.includes(L.to) && !contIsArgos(L.to)) out.push(L.to); return out; };
  const group = (run, side, at, stars = 2) => { const g = { id: run.groups.reduce((a, x) => Math.max(a, x.id), 0) + 1, side, at, stars, xp: 0 }; run.groups.push(g); return g; };
  const fight = (run, at, a, d, won, played) => { const b = contNewBattle(run, at, 'assault', [a, d], d, { [a]: contGroupAt(run, at, a).map((g) => g.id), [d]: contGroupAt(run, at, d).map((g) => g.id) }, {}); contResolve(run, b, { winner: won, ...(played || {}) }); return b; };

  // the table
  const all = Object.values(CONT_ORDERS);
  ok(CONT_FACTIONS.length === 4 && CONT_FACTIONS.every((F) => F.orders.length === 3 && F.orders.every((o) => o.length === 2 && o.every((k) => CONT_ORDERS[k]))) && all.length === 24, 'four callsigns, three orders each, one of two');
  ok(new Set(all.map((O) => O.name)).size === 24 && all.every((O) => O.desc.endsWith('.') && Number.isInteger(O.cs) && Number.isInteger(O.tier)), 'every order has a name of its own and says what it does');
  ok(all.every((O) => ICONS.has(O.icon)) && ICONS.has('lock'), 'every order has its icon', all.filter((O) => !ICONS.has(O.icon)).map((O) => O.icon));
  ok(CONT_ORDER_AT.join() === '6,12,18', 'they open at T+6, T+12 and T+18');

  // opening and picking
  let run = camp(0, 5);
  ok(!contWaiting(run, 0).length && !contPickOrder(run, 0, 'seawall') && contNextTier(run, 0) === 0, 'nothing to pick before T+6');
  run.turn = 6;
  ok(contWaiting(run, 0).join() === '0' && !contPickOrder(run, 0, 'foundries') && !contPickOrder(run, 0, 'supply') && !contPickOrder(run, 0, 'nope'), 'at T+6 the first is open, and only one of its two');
  run.phase = 'battles'; ok(!contPickOrder(run, 0, 'seawall'), 'not while battles are fought'); run.phase = 'plan';
  ok(contKeepOrder(run, 0, 'interstate') && contHas(run, 0, 'interstate') && !contPickOrder(run, 0, 'seawall') && !contWaiting(run, 0).length, 'one is kept, the other struck');

  // milestones: each opens the next order at once, once a campaign
  const mile = (cs, name, go) => {
    const r = camp(cs, 3); contFile(r, 0); r.reports = [{ turn: 3, lines: ['§ Standing'] }];
    contOrdersTurn(r); const before = contWaiting(r, 0).length;
    go(r); contOrdersTurn(r);
    const F = contFile(r, 0), got = contWaiting(r, 0).join() === '0' && F.mile === 3 && F.early === 0, said = r.reports[0].lines[1];
    r.turn = 4; r.sides[0].human = true; contOrdersTurn(r);
    ok(!before && got && contWaiting(r, 0).length === 1 && /Milestone reached/.test(said || ''), `milestone, ${name}: opens the next order early, once`, [before, got, said]);
  };
  mile(0, '6 territories linked to home, by land or sea', (r) => { for (const t of spread(r.sides[0].home, 7, true)) r.t[t].owner = 0; });
  mile(1, '4 battles won', (r) => { for (let k = 0; k < 4; k++) contCount(r, 0, 1); });
  mile(2, 'the Murmur cleared from 2 territories', (r) => { for (const t of spread(r.sides[0].home, 3).slice(1)) { r.t[t].owner = 0; r.t[t].murmur = 1; contQuell(r, t, 0); } });
  mile(3, '40 Reserve banked', (r) => { r.sides[0].reserve = 40; });
  mile(3, 'or both Trade Posts', (r) => { r.sides[0].reserve = 0; r.t.forEach((T) => { if (T.special === 'trade') T.owner = 0; }); });

  // COBALT
  run = camp(0);
  ok(contFortCost(run, 0) === 7 && contFortCost(run, 1) === 5 && contFortify(run, 0, run.sides[0].home) && run.sides[0].reserve === 23, 'COBALT: a fortification level costs 7, everyone else 5');
  const home = run.sides[0].home, beyond = (h) => { for (const a of near(h)) for (const b of near(a)) if (b !== h && !near(h).includes(b) && !near(h, 'sea').includes(b) && !contIsArgos(b)) return [a, b]; }, [b1, b2] = beyond(home);
  run.t[b1].owner = run.t[b2].owner = 0;
  let g = group(run, 0, home);
  ok(contRoutes(run, g.id).get(b2).by === 'road' && contOrder(run, g.id, [b1, b2]), 'COBALT, Through Road: two borders through its own land');
  run.t[b2].owner = 1;
  ok(!contRoutes(run, g.id).has(b2) && !contOrder(run, g.id, [b1, b2]), 'but an attack still crosses one');
  const v = camp(1); { const h = v.sides[0].home, [p, q] = beyond(h); v.t[p].owner = v.t[q].owner = 0; ok(!contOrder(v, group(v, 0, h).id, [p, q]), 'no one else has it'); }
  give(run, 0, 'trunk');
  const g2 = group(run, 0, home);
  ok(contOrder(run, g.id, [b1, b2]) && !contRoutes(run, g2.id).has(b2) && !contOrder(run, g2.id, [b1, b2]), 'The Grand Trunk: one group a year attacks from the end of its linked land');
  run = give(camp(0, 7, spread(home, 12, true)), 0, 'seawall');
  ok(extra(run, 'Seawall Standard') === Math.min(5, contHeld(run, 0).filter((t) => CONT_MAP.coastal[t]).length) && extra(run, 'Seawall Standard') > 0, 'Seawall Standard: +1 for each coastal territory, up to +5');
  run = give(camp(0, 12, spread(home, 8)), 0, 'supply');
  ok(extra(run, 'Supply Lines') === 3, 'Supply Lines: 7 territories linked by land pay +3', extra(run, 'Supply Lines'));
  ok(contIncome(run, 0) === contHeld(run, 0).reduce((a, t) => a + contIncomeOf(run, t), 0) + 3, 'and it is in the income');
  run = give(camp(0, 18), 0, 'engineers'); { const t = near(home)[0]; run.t[t].owner = 1; run.t[t].fort = 1; group(run, 0, t); fight(run, t, 0, 1, 0, { forts: 0 }); ok(run.t[t].owner === 0 && run.t[t].fort === 2, 'Accord Engineers: a territory taken keeps its fortifications and gains a level', run.t[t].fort); }

  // RUBICON
  run = camp(1); { const h = run.sides[0].home, t = near(h)[0]; run.t[t].owner = 2; run.t[t].fort = 1; const A = group(run, 0, t, 3), b = contNewBattle(run, t, 'assault', [0, 2], 2, { 0: [A.id], 2: [] }, { [A.id]: h }); contResolve(run, b, { winner: 2 }); ok(A.stars === 3 && A.at === h, 'RUBICON, Iron Ranks: a beaten group keeps its stars', A); }
  run = camp(0); { const h = run.sides[0].home, t = near(h)[0]; run.t[t].owner = 2; run.t[t].fort = 1; const A = group(run, 0, t, 3), b = contNewBattle(run, t, 'assault', [0, 2], 2, { 0: [A.id], 2: [] }, { [A.id]: h }); contResolve(run, b, { winner: 2 }); ok(A.stars === 2, 'everyone else\'s loses one'); }
  run = give(camp(1, 7), 0, 'shafts'); { const res = run.t.map((T, t) => t).filter((t) => run.t[t].res).slice(0, 4); for (const t of res) run.t[t].owner = 0; const n = contHeld(run, 0).filter((t) => run.t[t].res).length; ok(extra(run, 'Deep Shafts') === Math.min(5, n) && n >= 4, 'Deep Shafts: +1 for each resource territory, up to +5'); }
  run = give(camp(1, 12), 0, 'salvage'); { const h = run.sides[0].home, t = near(h)[0]; const pay = (razed) => { run.t[t].owner = 1; group(run, 0, t); const at = run.sides[0].reserve; fight(run, t, 0, 1, 0, razed === null ? null : { razed: { 0: razed } }); return run.sides[0].reserve - at; }; ok(pay(7) === 3 && pay(40) === 8, 'Salvage Rights: 1 Reserve for every 2 buildings, up to 8'); run.t[t].owner = 1; const b = contNewBattle(run, t, 'assault', [0, 1], 1, { 0: [group(run, 0, t).id], 1: [] }, {}); b.odds = [1, 0]; const at = run.sides[0].reserve; contResolve(run, b); ok(run.sides[0].reserve - at === 3, 'and 3 for an auto-resolved win'); }
  run = give(camp(1, 18), 0, 'works'); ok(contGroupCost(run, 0) === 7 && contGroupCost(run, 1) === 14, 'Mountain Works: a Command Group costs 7, not 14');
  run = give(camp(1, 18), 0, 'siege'); { const h = run.sides[0].home, t = near(h)[0]; run.t[t].owner = 1; run.t[t].fort = 2; const A = group(run, 0, t), b = contNewBattle(run, t, 'assault', [0, 1], 1, { 0: [A.id], 1: [] }, {}); ok(contFortIn(run, b) === 1, 'Siege Doctrine: their fortifications count a level lower when you attack'); const d = contNewBattle(run, t, 'assault', [1, 0], 0, { 1: [], 0: [A.id] }, {}); ok(contFortIn(run, d) === 2, 'not when they do'); }

  // VIRIDIAN
  run = camp(2, 7, spread(camp(2).sides[0].home, 7)); for (const t of contHeld(run, 0)) run.t[t].since = 3;
  ok(!extra(run, 'Old Growth'), 'VIRIDIAN, Old Growth: nothing yet after 4 years'); run.turn = 8; ok(extra(run, 'Old Growth') === 4, 'after 5 it pays, up to +4');
  give(run, 0, 'greenbelt'); run.turn = 6; ok(extra(run, 'Old Growth') === 7, 'Green Belt: after 3 years, up to +8', extra(run, 'Old Growth'));
  run = camp(2); { const at = run.sides[0].reserve; run.sides[0].refits = ['torch']; contPickOrder(run, 0, 'firebreak'); ok(run.sides[0].reserve === at + CONT_REFITS.torch.cost, 'Firebreak: Torch Doctrine comes free (already fitted: its price back)'); ok(contFireproof(run, run.sides[0].home) && !contFireproof(run, run.sides[1].home), 'and the Murmur can\'t spread into its land'); }
  { // over many years, with the Murmur all round
    let hit = 0, other = 0;
    for (let k = 0; k < 40; k++) { const r = camp(2, 7); r.rng = (r.rng + k * 7919) >>> 0; if (k % 2) give(r, 0, 'firebreak'); r.t.forEach((T, t) => { if (t !== r.sides[0].home && !contIsArgos(t)) { T.owner = -1; T.murmur = 3; } }); for (let y = 0; y < 4; y++) contMurmurSpread(r); if (k % 2) hit += r.t[r.sides[0].home].murmur; else other += r.t[r.sides[0].home].murmur; }
    ok(hit === 0 && other > 0, 'Firebreak holds with the Murmur on every side', [hit, other]);
  }
  run = give(camp(2, 12), 0, 'regrowth'); contRegrow(run); ok(run.t[run.sides[0].home].fort === 1, 'Regrowth: a fortification level a year');
  run = give(camp(2, 18), 0, 'garden'); ok(contMeterFall(run) === 3 && contMeterFall(camp(2, 18)) === CONT.meterDecay, 'The Garden Holds: the Murmur meter falls 3 a year');
  ok(contOrderUse(run, 0, 'garden', run.sides[0].home) && run.t[run.sides[0].home].mega === 'atmos' && run.sides[0].reserve === 10 && contOrderWhy(run, 0, 'garden'), 'and raises an Atmosphere Engine, once, for 20 Reserve');
  run = give(camp(2, 18), 0, 'harvest'); { const n = contHarvest(run, 0), at = run.sides[0].reserve; ok(n > 0 && contOrderUse(run, 0, 'harvest') && run.sides[0].reserve === at + n && !contOrderUse(run, 0, 'harvest'), 'Last Harvest: every territory pays again, once'); }

  // TYRIAN
  run = camp(3); { const c = contCardsFor(run, 0).find((k) => CONT_CARDS[k].cost >= 4), first = contCardCost(run, 0, c), full = contCardCost(run, 1, c); contBuyCard(run, 0, c); ok(first === full - 2 && contCardCost(run, 0, c) === full, 'TYRIAN: its first card of a year costs 2 less', [first, full]); }
  run = camp(3); { const A = group(run, 0, run.sides[0].home), B = group(run, 1, run.sides[1].home); ok(contWarbots(run, A) === contWarbots(run, B) - 1, 'and its Command Groups land a warbot fewer'); }
  { const T = run.t.findIndex((x) => x.special === 'trade'); run.t[T].owner = 1; const n = contIncomeOf(run, T); run.t[T].owner = 0; const m = contIncomeOf(run, T); give(run, 0, 'keepers'); ok(m === n + 1 && contIncomeOf(run, T) === 8, 'The Ledger: a Trade Post pays +1; Ledger Keepers: 8', [n, m, contIncomeOf(run, T)]); }
  run = give(camp(3), 0, 'station'); ok(contLaunch(run, run.sides[0].home) && !contLaunch(run, run.sides[1].home) && contCardCost(run, 0, 'drop') < contCardCost(run, 1, 'drop'), 'Station Keepers: Argos from any territory, and cheaper Orbital Drops');
  run = give(camp(3, 12), 0, 'codes'); ok(contUplinkYears(run, 0) === 2 && contUplinkYears(run, 1) === 3, 'Pathfinder Codes: 2 years of Uplinks win');
  run = give(camp(3, 18), 0, 'broker'); ok(contOrderUse(run, 0, 'broker', 1) && contTruce(run, 0, 1).left === 5 && !contBreakTruce(run, 0, 1) && !contBreakTruce(run, 1, 0) && !!contTruce(run, 0, 1) && !contOrderUse(run, 0, 'broker', 2), 'Truce Broker: five years no one can break, once');
  run = give(camp(3, 18), 0, 'strike'); { const t = run.sides[1].home; run.t[t].fort = 2; const A = group(run, 1, t, 3); ok(contOrderUse(run, 0, 'strike', t) && run.t[t].fort === 1 && A.stars === 2, 'Orbital Strike: a fortification level and a star'); run.turn = 20; const early = contOrderUse(run, 0, 'strike', t); run.turn = 21; ok(!early && contOrderUse(run, 0, 'strike', t), 'again after three years'); }
  run = give(camp(3, 12), 0, 'crews'); { const t = near(run.sides[0].home)[0]; run.t[t].owner = 1; const b = contNewBattle(run, t, 'assault', [0, 1], 1, { 0: [group(run, 0, t).id], 1: [group(run, 1, t).id] }, {}), o = b.odds[0]; ok(contHireCrew(run, b, 0) && b.odds[0] > o && contHireCrew(run, b, 0) && !contHireCrew(run, b, 0) && run.sides[0].reserve === 18, 'Contract Crews: two a battle, 6 Reserve each, and better odds'); }

  // campaigns from before the factions, and broken files
  const was = old('contingency-campaign-before-factions'), O = contLoad(was);
  ok(/VERMILION/.test(was) && O && !/VERMILION/.test(JSON.stringify(O)) && /RUBICON/.test(JSON.stringify(O.reports)), 'a campaign from before the red callsign was RUBICON reads RUBICON in its reports');
  ok(!!O && !O.sides[0].file, 'a campaign saved before the factions loads');
  ok(contWaiting(O, 0).join() === '0,1', 'at T+14 its first two orders are open to pick', contWaiting(O, 0));
  contKeepOrder(O, 0, 'foundries'); contEndTurn(O);
  ok(O.sides.slice(1).every((S) => !S.alive || S.file.p[1]) && contHas(O, 0, 'foundries'), 'its rivals open theirs as the year ends');
  for (let k = 0; k < 40 && O.phase !== 'over'; k++) contAutoTurn(O);
  ok(O.phase === 'over', 'and it plays to its end');
  const breakIt = (f) => { const r = contLoad(contSave(give(camp(0), 0, 'seawall'))); f(r.sides[0].file, r); return contLoad(contSave(r)); };
  ok(!!breakIt(() => {}) && !breakIt((F) => { F.p[0] = 'foundries'; }) && !breakIt((F) => { F.p[1] = 'seawall'; }) && !breakIt((F) => { F.p[0] = '__proto__'; }) && !breakIt((F) => { F.at = 3; }) && !breakIt((F) => { F.u = { nope: 1 }; }) && !breakIt((F) => { F.n = 'x'; }) && !breakIt((F, r) => { r.t[0].since = 'x'; }), 'a file that makes no sense is refused');

  // the same seed, the same campaign, saved and loaded on the way too
  const play = (stop) => { let r = contNewRun({ seed: 77, callsign: 3, watch: true, youDoctrine: 'balanced', difficulty: 'normal' }); for (let k = 0; k < 40 && r.phase !== 'over'; k++) { if (k === stop) r = contLoad(contSave(r)); contAutoTurn(r); } return JSON.stringify(r); };
  const whole = play(-1);
  ok(play(-1) === whole && play(9) === whole, 'the same seed plays the same campaign, saved and loaded or not');
  ok(JSON.parse(whole).reports.some((R) => R.lines.includes('§ Sealed orders')) || JSON.parse(whole).reports.length < 8, 'the year report says what the others opened');
}

function reacts() {
  // a campaign with you as callsign cs, everyone on their home alone, every rival with doctrine d (or as { side: doctrine })
  const camp = (cs, d, turn = 13) => {
    const run = contNewRun({ seed: 11, callsign: cs, difficulty: 'normal', events: false });
    run.turn = turn; run.groups = []; run.meter = 0;
    run.t.forEach((T, t) => { T.murmur = 0; T.fort = 0; T.owner = run.sides.findIndex((S) => S.home === t); });
    run.sides.forEach((S, s) => { S.reserve = 40; if (s) S.doctrine = typeof d === 'string' ? d : d[s] || 'balanced'; contFile(run, s); });
    return run;
  };
  const side = (run, cs) => run.sides.findIndex((S) => S.cs === cs), near = (t) => CONT_MAP.links[t].filter((L) => L.kind === 'land').map((L) => L.to);
  const give = (run, s, k, at = run.turn - 1) => { const F = contFile(run, s), i = CONT_ORDERS[k].tier; F.p[i] = k; F.at[i] = at; return run; };
  const group = (run, s, at, stars = 2) => { const g = { id: run.groups.reduce((a, x) => Math.max(a, x.id), 0) + 1, side: s, at, stars, xp: 0 }; run.groups.push(g); return g; };

  // the table
  const X = CONT_ANSWER, has = (k) => !!CONT_ORDERS[k];
  ok(Object.entries(X.picks).every(([k, l]) => has(k) && l.length && l.every((x) => has(x) && CONT_ORDERS[x].cs !== CONT_ORDERS[k].cs)) && X.hits.every(has) && X.pays.every(has), 'every answer is to another callsign\'s order');
  ok(['rusher', 'balanced', 'turtle', 'tycoon', 'raider'].every((d) => X.ear[d] >= 0) && X.ear.rusher === 0, 'every doctrine has an ear, and the Herald\'s is shut');

  // heard: only once the year it was opened in is over
  let run = give(camp(1, 'balanced'), 0, 'foundries', 13);
  ok(contHas(run, 0, 'foundries') && !contHeard(run, 0, 'foundries'), 'an order opened this year is a secret');
  run.turn = 14; ok(contHeard(run, 0, 'foundries') && !contHeard(run, 0, 'patterns'), 'the next year everyone has heard of it');

  // the picks: VIRIDIAN's second order (Regrowth or Biofuel), the same rolls with and without your War Foundries
  const N = 60, picks = (o) => {
    let n = 0; const rng = [], why = [];
    for (let k = 0; k < N; k++) {
      const r = camp(1, o.d || 'raider'), s = side(r, 2); r.rng = (r.rng + k * 7919) >>> 0;
      give(r, s, 'firebreak', 6); if (o.k) give(r, 0, o.k, o.at); if (o.go) o.go(r, s);
      const w = {}; if (contAiPicks(r, s, w).includes('regrowth')) n++; rng.push(r.rng); why.push(w.regrowth);
    }
    return { n, rng: rng.join(), why };
  };
  const deaf = picks({}), knows = picks({ k: 'foundries' });
  ok(knows.n > deaf.n + 5, `Regrowth answers War Foundries: ${deaf.n} of ${N} picks without it, ${knows.n} with it`);
  ok(knows.rng === deaf.rng, 'with no more of the run\'s chance than before');
  ok(knows.why.some((w) => w && w[0].s === 0 && w[0].k === 'foundries') && !deaf.why.some(Boolean), 'and it says what it answers');
  ok(picks({ k: 'foundries', at: 13 }).n === deaf.n, 'an order opened this year changes nobody\'s pick');
  ok(picks({ k: 'foundries', go: (r, s) => { r.alliance = { a: 0, b: s, since: 1, ending: 0 }; } }).n === deaf.n, 'nor does an ally\'s');
  ok(picks({ d: 'rusher' }).n === picks({ d: 'rusher', k: 'foundries' }).n, 'nor anyone\'s, for the Herald');
  { // TYRIAN on an Uplink: never away from Pathfinder Codes
    let same = true, moved = 0;
    for (let k = 0; k < N; k++) {
      const one = (o, up) => { const r = camp(0, 'balanced'), s = side(r, 3); r.rng = (r.rng + k * 7919) >>> 0; give(r, s, 'station', 6); if (o) give(r, 0, 'interstate', 6); if (up) r.t.find((T) => T.uplink && T.owner < 0).owner = s; return contAiPicks(r, s)[0]; };
      if (one(0, 1) === 'codes' && one(1, 1) !== 'codes') same = false;
      if (one(0, 0) === 'codes' && one(1, 0) === 'crews') moved++;
    }
    ok(same && moved > 3, 'TYRIAN takes Contract Crews against Interstate, but never away from Pathfinder Codes with an Uplink held', moved);
  }

  // the report: whose order it was, as each reads it
  run = camp(1, 'raider'); { const s = side(run, 2); give(run, 0, 'foundries', 6); give(run, s, 'firebreak', 6); run.reports = [{ turn: 13, lines: ['§ Standing'] }]; for (const r of [1, 2, 3]) if (r !== s) contFile(run, r).p = contFile(run, r).p.map((x, i) => x || CONT_FACTIONS[run.sides[r].cs].orders[i][0]);
    let l; for (let k = 0; k < 40 && !/Regrowth/.test(l || ''); k++) { run.sides[s].file = undefined; contFile(run, s); give(run, s, 'firebreak', 6); run.reports[0].lines = ['§ Standing']; contOrdersTurn(run); l = run.reports[0].lines.find((x) => x.startsWith('VIRIDIAN opened')); }
    ok(l === `VIRIDIAN opened Regrowth, in response to our War Foundries. ${contOrderDesc(run, 'regrowth')}`, 'the report says a rival opened its order having heard ours', l); }
  ok(contWhose(run, contCite([{ s: 0, k: 'trunk' }]), 0) === 'our Grand Trunk' && contWhose(run, `X: ${contCite([{ s: 0, k: 'foundries' }])}`, 0, true) === 'X: RUBICON\'s War Foundries' && contWhose(run, contCite([{ s: 0, k: 'foundries' }]), 2) === 'RUBICON\'s War Foundries' && contWhose(run, contCite([{ s: 1, k: 'crews' }, { s: 0, k: 'foundries' }]), 0) === 'our War Foundries' && contWhose(run, contCite([{ s: 0, k: 'foundries' }, { s: 1, k: 'crews' }]), 1) === 'our Contract Crews' && contWhose(run, 'T+3 {x}', 0) === 'T+3 {x}', 'another person reads whose it was, and your own comes first');

  // truces: the terms, and none near a win
  run = camp(1, 'tycoon'); ok(contTruceAnswer(run, 1, 0, 0).price === 6 && contTruceAnswer(give(run, 0, 'shafts', 13), 1, 0, 0).price === 6, 'the Architect asks 6 Reserve'); run.turn = 14;
  { const at = run.sides[0].reserve, A = contOfferTruce(run, 0, 1, 4); ok(A.yes && A.price === 4 && run.sides[0].reserve === at - 4 && /Deep Shafts/.test(A.line), 'and 4 of a side with Deep Shafts', A); }
  run = camp(2, 'balanced'); group(run, 1, run.sides[1].home, 4); run.meter = 35; ok(!contTruceAnswer(run, 1, 0, 0).yes && contTruceAnswer(give(run, 0, 'firebreak', 6), 1, 0, 0).yes, 'the Steward agrees sooner with a side that keeps the Murmur out');
  run = camp(1, 'turtle'); { const h = run.sides[1].home, two = CONT_MAP.links[h].flatMap((L) => CONT_MAP.links[L.to].map((M) => M.to)).find((t) => t !== h && run.t[t].owner < 0 && !CONT_MAP.links[t].some((L) => L.to === h) && !contIsArgos(t));
    run.t[two].owner = 0; const before = contTruceAnswer(run, 1, 0, 0).yes, after = contTruceAnswer(give(run, 0, 'siege', 6), 1, 0, 0); ok(before && !after.yes && /Siege Doctrine/.test(after.line), 'the Warden refuses Siege Doctrine within two borders of its home', [before, after]); }
  run = camp(1, 'turtle'); run.sides[0].streak = 1; { const mine = contTruceAnswer(run, 1, 0, 0).yes; run.sides[0].streak = 0; run.sides[1].streak = 1; ok(!mine && !contTruceAnswer(run, 1, 0, 0).yes, 'no rival signs with either side transmitting'); }

  // a truce near an Uplink win: a year's notice, or at once where the next year wins it; the Broker's stands
  const truce = (r, o = {}) => { const T = { a: 0, b: 1, left: 5, fickle: false, since: r.turn, ...o }; r.truces.push(T); return T; };
  const uplinks = (r, s, n) => { let k = 0; r.t.forEach((T) => { if (T.uplink && !(T.owner >= 0) && k < n) { T.owner = s; k++; } }); };
  const year = (r) => { contYearEnd(r); r.turn++; return r.reports[r.reports.length - 1].lines; };
  run = camp(1, 'balanced'); uplinks(run, 1, 3); truce(run); { const l = year(run).find((x) => /ends next year: an Uplink win/.test(x)), kept = !!contTruce(run, 0, 1), l2 = year(run); ok(l && kept && !contTruce(run, 0, 1) && !run.over && run.sides[1].streak === 2, 'a truce ends a year after a side starts transmitting', [l, kept, l2]); ok(!run.pendingAlliance && !run.carryOffer, 'and no alliance comes of it'); }
  run = camp(1, 'balanced'); uplinks(run, 1, 3); give(run, 1, 'codes'); run.sides[1].cs = 3; truce(run); { const l = year(run).find((x) => /ended: an Uplink win could/.test(x)); ok(l && !contTruce(run, 0, 1), 'at once with Pathfinder Codes, a year from the win', l); }
  run = camp(1, 'balanced'); uplinks(run, 1, 3); truce(run, { firm: true }); year(run); year(run); ok(!!contTruce(run, 0, 1), 'the Truce Broker\'s stands');
  run = camp(1, 'balanced'); group(run, 0, run.sides[0].home); uplinks(run, 0, 3); truce(run); { const l = year(run).find((x) => /ends next year: an Uplink win/.test(x)), T = contTruce(run, 0, 1), left = T && T.left; year(run); ok(l && left === 1 && !contTruce(run, 0, 1) && !run.over && run.sides[0].streak === 2, 'and yours, when you are the one transmitting', [l, left]); }
  run = camp(3, 'balanced'); group(run, 0, run.sides[0].home); uplinks(run, 0, 3); truce(run); year(run); ok(!contTruce(run, 0, 1), 'at once for TYRIAN with its second order still to open: it could be Pathfinder Codes');
  run = camp(3, 'balanced'); give(run, 0, 'crews'); group(run, 0, run.sides[0].home); uplinks(run, 0, 3); truce(run); year(run); ok(!!contTruce(run, 0, 1), 'with Contract Crews it has its year');
  run = contNewRun({ seed: 11, callsign: 1, difficulty: 'normal', events: false, short: true }); run.turn = 13; run.t.forEach((T) => { T.owner = T.uplink ? -1 : T.owner; T.murmur = 0; }); uplinks(run, 0, 3); truce(run, { left: 6 }); { const l = year(run).find((x) => /could be a turn away/.test(x)); ok(l && !contTruce(run, 0, 1), 'and in a short campaign, where two turns win', l); }
  for (const [s, what] of [[0, 'you start'], [1, 'it starts']]) { run = camp(1, 'balanced'); group(run, 0, run.sides[0].home); uplinks(run, s, 3); truce(run, { left: 1 }); const l = year(run).some((x) => /lapsed/.test(x)); ok(l && !run.pendingAlliance && !run.carryOffer, `a truce that runs out the year ${what} transmitting lapses, with no alliance offered`); }
  { run = camp(1, 'balanced'); group(run, 0, run.sides[0].home); truce(run, { left: 1 }); year(run); ok(!!run.carryOffer, 'and with nobody transmitting a kept truce still can become one'); }
  { const offers = (up) => { const r = camp(1, 'balanced'); r.meter = 80; r.sides[0].streak = up; contBeginTurn(r); return r.offers.length; }; ok(offers(0) > 0 && !offers(1), 'the Steward offers none with you transmitting', [offers(0), offers(1)]); }
  { const two = (c) => { const r = contNewRun({ seed: 11, difficulty: 'normal', events: false, people: [{ cs: 0, name: 'a', team: 0 }, { cs: 3, name: 'b', team: 0 }] }); r.turn = 13; r.groups = []; r.t.forEach((T, t) => { T.murmur = 0; T.owner = r.sides.findIndex((S) => S.home === t); }); for (const s of [0, 1]) { r.sides[s].reserve = 40; give(r, s, s ? c : 'supply'); r.sides[s].streak = 1; } truce(r, { a: 0, b: 2 }); contTruceNotice(r); return !!contTruce(r, 0, 2); }; ok(!two('codes') && two('crews'), 'in a team, a teammate\'s Pathfinder Codes count', [two('codes'), two('crews')]); }
  { const r = camp(1, 'balanced'); uplinks(r, 1, 3); truce(r); year(r); r.phase = 'plan'; const b = contLoad(contSave(r)); ok(b && b.truces[0].notice === true, 'a campaign with a notice served saves and loads'); }

  { const r = contSave(camp(1, 'balanced')), bad = (T) => { const o = camp(1, 'balanced'); o.truces = T; return !contLoad(contSave(o)); }; ok(!!contLoad(r) && bad('x') && bad([{ a: 0, b: 7, left: 2 }]) && bad([{ a: 'x', b: 1, left: 2 }]) && bad([null]), 'truces that make no sense are refused'); }

  // the Warden's walls: one level more on the ground that faces you, once it has heard
  const walls = (k, at) => { const r = camp(1, 'turtle'), h = r.sides[1].home, t = near(h).find((x) => near(x).some((y) => r.t[y].owner < 0 && y !== h)), y = near(t).find((q) => q !== h && r.t[q].owner < 0); r.t[t].owner = 1; r.t[y].owner = 0; group(r, 0, y); r.t[h].fort = 3; r.t[t].fort = 2; if (k) give(r, 0, k, at); contAiPlan(r, 1); return [r.t[t].fort, r.log.find((L) => /Fortification raised/.test(L.line))]; };
  { const a = walls(), b = walls('foundries', 6), c = walls('shafts', 6), d = walls('foundries', 13); ok(a[0] === 2 && b[0] === 3 && c[0] === 2 && d[0] === 2 && /^Fortification raised at .*, in response to \{0:foundries\}\.$/.test(b[1].line), 'the Warden builds a level higher where it faces an order that hits hard', [a, b, c, d]); }

  { // two such neighbours: once the newest is walled off, the other; at most two levels a year; never against a side under truce
    const r = camp(1, 'turtle'), h = r.sides[1].home, own = [h]; for (const a of own) for (const b of near(a)) if (own.length < 4 && !own.includes(b) && r.t[b].owner < 0 && !contIsArgos(b)) own.push(b);
    for (const t of own) { r.t[t].owner = 1; r.t[t].fort = 2; } r.t[h].fort = 3; const edge = [...new Set(own.slice(1).flatMap((t) => near(t)).filter((t) => !own.includes(t) && r.t[t].owner < 0))];
    edge.forEach((t, i) => { r.t[t].owner = i % 2 ? 2 : 0; group(r, i % 2 ? 2 : 0, t); }); give(r, 0, 'foundries', 6); give(r, 2, 'crews', 11);
    const forts = () => own.reduce((n, t) => n + r.t[t].fort, 0), J = JSON.stringify(r), years = []; for (let k = 0; k < 6; k++) { const was = forts(); r.sides[1].reserve = 12; r.log = []; contWardenWalls(r, 1, (t) => (t === h ? 3 : 2), 3); const L = r.log.find((x) => /Fortification raised/.test(x.line)); years.push([forts() - was, L ? /\{(\d)/.exec(L.line)[1] : '-']); }
    ok(years.every(([n]) => n <= 2) && years[0][0] > 0 && years.some((y) => y[1] === '0') && years.some((y) => y[1] === '2') && years[years.length - 1][0] === 0, 'one neighbour after the other, two levels a year at most', years);
    const w = JSON.parse(J); w.t.forEach((T, t) => { if (T.owner !== 0 || !near(t).length) { T.owner = 1; T.fort = 2; } }); w.log = []; const all = () => w.t.reduce((n, T) => n + T.fort, 0), was = all(), faces = w.t.filter((T, t) => T.owner === 1 && CONT_MAP.links[t].some((L) => L.kind !== 'below' && w.t[L.to].owner === 0)).length; contWardenWalls(w, 1, () => 2, 3); ok(faces > 2 && all() - was === 2, 'two a year, however long the border', [faces, all() - was]);
    const q = JSON.parse(J); q.truces = [{ a: 1, b: 0, left: 5 }, { a: 1, b: 2, left: 5 }]; q.log = []; contWardenWalls(q, 1, (t) => (t === h ? 3 : 2), 3); ok(!q.log.length, 'and none against a side it has a truce with'); }

  // Contract Crews: a rival counts on them, a person's own odds don't change
  run = camp(3, 'raider'); { const h = run.sides[0].home, g = group(run, 1, near(h)[0]), t = near(h)[1]; run.t[t].owner = 0; run.t[h].fort = run.t[t].fort = 1; const plain = (x) => contOddsAgainst(run, 1, g, x), wary = (x) => contOddsAgainst(run, 1, g, x, null, true), a = [plain(t), wary(t), plain(h), wary(h)];
    give(run, 0, 'crews', 6); const b = [plain(t), wary(t), plain(h), wary(h)]; run.sides[0].reserve = 0; const poor = wary(h); ok(a[0] === a[1] && a[2] === a[3] && b[0] === a[0] && b[1] < b[0] && b[3] < b[2] && poor === b[3], 'a rival counts on the Contract Crews it has heard of, whatever your Reserve', [a, b, poor]); }

  // the ground that pays
  run = camp(0, 'raider'); { const c = CONT_MAP.coastal.findIndex((x, t) => x && run.t[t].owner < 0), was = JSON.stringify(run.t); run.t[c].owner = 0; const none = contOrderLoss(run, 1, c).n; give(run, 0, 'seawall', 6); const L = contOrderLoss(run, 1, c); run.t[c].owner = -1; ok(!none && L.n === 1 && L.k === 'seawall' && JSON.stringify(run.t) === was, 'the Salvager knows what the loss of a coast costs a Seawall Standard side', [none, L]); }
  run = camp(3, 'raider'); { const t = run.t.findIndex((T) => T.special === 'trade'); run.t[t].owner = 0; give(run, 0, 'keepers', 6); const L = contOrderLoss(run, 1, t); ok(L.n === CONT_FX.post - CONT.income.trade && L.k === 'keepers', 'and a Trade Post, Ledger Keepers', L); }

  { const L = (() => { run.sides[0].alive = false; const t = run.t.findIndex((T) => T.special === 'trade'), n = contOrderLoss(run, 1, t).n; run.sides[0].alive = true; return n; })(); ok(L === 0, 'nothing of a side whose carrier is dark'); }

  // two people: each reads whose order it was by name
  { let sealed = 0, walls = 0, wrong = 0;
    for (let k = 0; k < 30; k++) {
      const r = contNewRun({ seed: k * 7919 + 13, difficulty: 'normal', people: [{ cs: k % 4, name: 'a' }, { cs: (k + 1) % 4, name: 'b' }] });
      for (let y = 0; y < 25 && r.phase !== 'over'; y++) { for (const me of [0, 1]) for (const i of contWaiting(r, me)) contKeepOrder(r, me, CONT_FACTIONS[r.sides[me].cs].orders[i][(k + i) % 2]); contAutoTurn(r); const R = r.reports[r.reports.length - 1]; for (const me of [0, 1]) for (const l of contReportOf(R, me)) { const mine = [].concat(contOrdersOf(r, me)).map((x) => CONT_ORDERS[x].name.replace(/^The /, '')), m = /opened .*, in response to our (.*?)\. /.exec(l), w = /^(\w+): Fortification raised at .*, in response to (\w+)'s /.exec(l); if (m) { sealed++; if (!mine.includes(m[1])) wrong++; } if (w) { walls++; if (w[1] === w[2]) wrong++; } } }
    }
    ok(sealed > 3 && walls > 3 && !wrong, `two people: "our" is always the reader's own order (${sealed} picks, ${walls} walls)`, wrong); }

  // whole campaigns: every kind of answer is reported, and nothing of the log's own marks is left in a report
  const said = {}; const marks = []; let camps = 0;
  for (let k = 0; k < 60; k++) {
    const r = contNewRun({ seed: k * 7919 + 13, callsign: k % 4, watch: true, youDoctrine: CONT_DOCTRINES[k % 5], difficulty: 'normal', short: k % 3 === 0 });
    for (let y = 0; y < 60 && r.phase !== 'over'; y++) { contAutoTurn(r); for (const l of r.reports[r.reports.length - 1].lines) { if (/[{}]|undefined|NaN|(our|'s) The |^\w+: .*\bour (?!l)/.test(l.replace(/“.*?”/g, ''))) marks.push(l); for (const [n, re] of [['picks', /opened .*, in response to/], ['walls', /Fortification raised at/], ['ground', /a source of income for/], ['crews', /Contract Crews are expected/], ['truces', /^(\w+: )?Truce with .*an Uplink win/]]) if (re.test(l)) said[n] = (said[n] || 0) + 1; } }
    if (r.phase === 'over') camps++;
  }
  ok(camps === 60 && !marks.length && ['picks', 'walls', 'ground', 'crews', 'truces'].every((n) => said[n]), `60 campaigns: ${Object.entries(said).map(([n, v]) => `${n} ${v}`).join(', ')}`, marks);
}

function battle() {
  const X = CONT_FX, near = (n, m) => Math.abs(n - m) < 1e-9;
  // a battle where side 0 (callsign cs, with these orders) attacks side 1 (callsign 0 or 1) at a territory
  const go = (cs, orders, at = 'redwash', o = {}) => {
    const run = contNewRun({ seed: o.seed || 77, callsign: cs, difficulty: 'normal' }), F = contFile(run, 0), t = CONT_MAP.ix[at];
    for (const k of orders) { F.p[CONT_ORDERS[k].tier] = k; F.at[CONT_ORDERS[k].tier] = 1; }
    run.sides[0].reserve = 30; run.groups = [{ id: 1, side: 0, at: t, stars: 2, xp: 0 }, { id: 2, side: 1, at: t, stars: 2, xp: 0 }];
    Object.assign(run.t[t], { owner: 1, fort: o.fort || 0, murmur: 0, res: o.res || null });
    for (const L of CONT_MAP.links[t]) if (!contIsArgos(L.to) && t !== CONT_MAP.hollow) run.t[L.to].owner = o.alone ? 1 : 0;
    const b = contNewBattle(run, t, 'assault', [0, 1], 1, { 0: [1], 1: [2] }, {});
    if (o.before) o.before(run, b);
    newGame({ ...contBattleOptions(run, b) });
    if (o.ai) for (const P of S.players) P.ai = true;
    return { run, b, L: getE(S.players[0].lander) };
  };
  const bots = (p, k) => S.bots.filter((u) => !u.dead && u.owner === p && u.type === k).length, has = (p, k) => S.buildings.some((b) => !b.dead && b.built && b.owner === p && b.type === k);
  const play = (sec) => { for (let k = 0; k < sec / SIM_STEP && S.winner < 0; k++) simStep(SIM_STEP); };

  const kit = () => bots(0, 'warbot') + S.contingency.waves[0]; // (landed, and to come in waves)
  const plain = go(0, []), goods = { ...plain.L.stock }, wb = kit(); let G;
  // founding strengths and weaknesses
  ok(contFx('road', 0) === 0.75 && contFx('cross', 0) === 0.75 && contFx('pave', 0) === 1.25 && contFx('road', 1) === 1, 'COBALT: roads and bridges 25% cheaper, laid 25% faster');
  { const c = roadCost(0).cement; ok(near(c, roadCost(1).cement * 0.75) && near(roadCost().cement, roadCost(1).cement), 'its road price is its own', c); }
  { // what's paid for a tile is what comes back
    const { L } = plain, bank = () => (L.stock.cement || 0) + roadCredit(0, 'cement'); let t = -1;
    for (let r = 2; r < 9 && t < 0; r++) for (let i = L.x - r; i <= L.x + r; i++) { const u = tIdx(i, L.y + r); if (!S.road[u] && !S.bAt[u] && canRoad(0, i, L.y + r) && !roadClears(u)) { t = u; break; } }
    const c0 = bank(); buildRoad(0, t % S.W, (t / S.W) | 0); const paid = c0 - bank(); cancelPlan(t, 0);
    ok(near(paid, roadCost(0).cement) && near(bank(), c0), 'a tile called off gives back what it cost', [paid, c0 - bank()]);
  }
  go(1, []); { const mine = { type: 'mine', owner: 0 }, other = { type: 'mine', owner: 1 }; ok(contFx('work', 0, mine) === X.mine && contFx('work', 0, { type: 'smelter', owner: 0 }) === X.mine && contFx('work', 1, other) === 1 && contFx('farm', 0) === X.farmSlow, 'RUBICON: mines and smelters 15% faster, farms 20% slower'); }
  go(2, []); { const f = { type: 'foundry', owner: 0 }, v0 = contFx('work', 0, f), t0 = S.time; S.time = X.slowFor + 1; ok(contFx('farm', 0) === X.farm && v0 === X.slowFoundry && contFx('work', 0, f) === 1, 'VIRIDIAN: farms 20% faster, foundries 25% slower for 5 minutes', [v0, contFx('work', 0, f)]); S.time = t0; }
  go(3, []); ok(contFx('trade', 0) === X.trade && contFx('trade', 1) === 1 && kit() === wb - 1, 'TYRIAN: 20% better trades, a warbot fewer', [kit(), wb]);

  // the orders
  go(0, ['seawall'], 'palmkeys'); ok(navalMap() && has(0, 'port') && !has(1, 'port'), 'Seawall Standard: a Port, in a sea battle');
  go(0, ['seawall']); ok(!has(0, 'port'), 'and none on dry land');
  go(0, ['interstate']); ok(S.players[0].tech.motors && !(S.players[1].tech || {}).motors && near(roadCredit(0, 'cement'), 40 * roadCost(0).cement), 'Interstate: Turbo Motors, and 40 road tiles', roadCredit(0, 'cement'));
  go(0, ['engineers']); ok(contFx('cross', 0) === 0.5 && contFx('via', 0) === 0.5, 'Accord Engineers: bridges, tunnels and viaducts at half');
  go(1, ['foundries']); ok(contFx('work', 0, { type: 'foundry', owner: 0 }) === X.foundry, 'War Foundries: 30% faster');
  { const a = go(1, [], 'redwash', { res: 'ore' }).L.stock.ore || 0, b = go(1, ['shafts'], 'redwash', { res: 'ore' }).L.stock.ore || 0; ok(b > a, 'Deep Shafts: more of the land\'s goods', [a, b]); }
  go(1, ['patterns']); ok(S.players[0].refits.warbot && S.players[0].refits.bulwark && bots(0, 'bulwark') === 1 && !bots(1, 'bulwark'), 'Heavy Patterns: Mk II, and a Bulwark');
  go(1, ['works']); ok(has(0, 'keep') && !has(1, 'keep'), 'Mountain Works: a Keep');
  { const n = (o) => { go(1, o, 'redwash', { fort: 3 }); return S.buildings.filter((b) => b.owner === 1).length; }; ok(n(['siege']) < n([]), 'Siege Doctrine: they dig in a level lower'); }
  go(2, ['regrowth']); ok(S.players[0].tech.nanites, 'Regrowth: Nanite Repair');
  { G = go(2, ['biofuel']); ok(has(0, 'generator') && (G.L.stock.fuel || 0) === (goods.fuel || 0) + X.biofuel, 'Biofuel: a Generator and 40 Fuel', G.L.stock.fuel); }

  // crews: hired before, or in the battle; on the account afterwards
  G = go(3, ['crews'], 'redwash', { before: (run, b) => contHireCrew(run, b, 0) });
  ok(bots(0, 'warbot') === CONT_WAVES.first + X.crewBots && kit() === wb - 1 + X.crewBots && S.contingency.hands[0].filter((k) => k === 'crew').length === 1, 'Contract Crews: one hired before lands with the base, one more to call', [bots(0, 'warbot'), kit(), S.contingency.hands[0]]);
  { const n = bots(0, 'warbot'), i = S.contingency.hands[0].indexOf('crew'), done = contPlayCard(0, i), again = contPlayCard(0, i); ok(done && !again && bots(0, 'warbot') === n + X.crewBots, 'and it lands 4 warbots by the base, once'); }

  // the convoy: at three minutes, next to your land only
  go(0, ['convoys'], 'redwash', { ai: true }); play(X.convoyAt - 5); { const none = !bots(0, 'carrier'); play(10); const c = S.bots.find((u) => u.type === 'carrier' && u.owner === 0); ok(none && S.contingency.convoy[0] && !!c && ferryAboard(c).length === X.convoyBots, 'Relay Convoys: a Troop Carrier with 4 warbots at 3 minutes', c && ferryAboard(c).length); play(50); ok(!c || !ferryAboard(c).length, 'it drives in and lets them off'); }
  go(0, ['convoys'], 'redwash', { alone: true }); S.time = X.convoyAt + 1; contBattleCheck(); ok(!bots(0, 'carrier'), 'none with no land of yours next door');

  // saved and loaded: the same game; and one saved before the factions
  go(3, ['station', 'crews', 'broker'], 'redwash', { ai: true }); play(20); contPlayCard(0, S.contingency.hands[0].indexOf('crew'));
  { const json = serializeGame(), h = hashState(); deserializeGame(json); const h2 = hashState(); play(20); const a = hashState(); deserializeGame(json); play(20); ok(h === h2 && a === hashState() && S.contingency.ord[0].join() === 'station,crews,broker' && S.contingency.used[0].length === 1, 'a battle saved and loaded is the same battle'); }
  { const json = old('contingency-battle-before-factions'); let e = ''; try { deserializeGame(json); } catch (x) { e = String(x); } ok(!e && S.contingency && !S.contingency.cs && contFx('road', 0) === 1 && contFx('work', 0, { type: 'mine', owner: 0 }) === 1, 'a battle saved before the factions loads, as it was', e); play(20); ok(S.time > 120, 'and plays on'); }
  { go(0, ['seawall']); const J = JSON.parse(serializeGame()), bad = (f) => { const o = JSON.parse(JSON.stringify(J)); f(o.contingency); try { deserializeGame(JSON.stringify(o)); return false; } catch (e) { return true; } }; ok(bad((c) => { c.cs = [9, 0]; }) && bad((c) => { c.ord = [['No such!'], []]; }) && bad((c) => { c.convoy = 'x'; }), 'a battle with a file that makes no sense is refused'); }

  // nowhere else
  newGame({ mode: 'standard', seed: 5, rivals: 1 });
  ok(!S.contingency && ['road', 'cross', 'via', 'pave', 'farm', 'trade'].every((k) => contFx(k, 0) === 1) && contFx('work', 0, { type: 'mine', owner: 0 }) === 1, 'nothing of it in any other game');
}

function balance() {
  // the picks at random, so that every order is tried as often as its other (REAL: as the rivals make them)
  if (!REAL) contAiPicks = (run, s) => contWaiting(run, s).map((tier) => CONT_FACTIONS[run.sides[s].cs].orders[tier][contRand(run) < 0.5 ? 0 : 1]).filter((k) => contPickOrder(run, s, k));
  for (const short of [false, true]) {
  const N = 1200, wins = [0, 0, 0, 0], by = {}, ends = [];
  for (let k = 0; k < N; k++) {
    const run = contNewRun({ seed: k * 7919 + 13, callsign: k % 4, watch: true, youDoctrine: CONT_DOCTRINES[(k >> 2) % 5], difficulty: 'normal', short });
    for (let y = 0; y < 140 && run.phase !== 'over'; y++) contAutoTurn(run);
    ends.push(run.over ? run.over.turn : 999);
    run.sides.forEach((S, s) => { const won = run.over && run.over.winner === s; if (won) wins[S.cs]++; for (const o of S.file.p) if (o) { const B = by[o] = by[o] || [0, 0]; B[0]++; if (won) B[1]++; } });
  }
  const pct = (a, b) => 100 * a / b, rate = (k) => pct(by[k][1], by[k][0]);
  ok(ends.every((e) => e <= CONT.lastTurn), `${N} ${short ? 'short ' : ''}campaigns run to their end`);
  console.log('     wins: ' + CONT_CS_NAMES.map((n, i) => `${n} ${pct(wins[i], N).toFixed(1)}%`).join(', '));
  ok(wins.every((w) => pct(w, N) > 20 && pct(w, N) < 30), 'each callsign wins between 20% and 30% of them');
  if (!REAL) for (const F of CONT_FACTIONS) for (const [a, b] of F.orders) {
    const n = Math.min(by[a][0], by[b][0]), far = Math.abs(rate(a) - rate(b)), noise = 200 * Math.sqrt(0.3 * 0.7 / n);
    ok(far < 6 + noise, `${CONT_ORDERS[a].name} ${rate(a).toFixed(0)}%, ${CONT_ORDERS[b].name} ${rate(b).toFixed(0)}%: neither leaves the other behind`);
  }
  }
}

const start = Date.now();
const go = (k, files, fn) => { if (!want(k)) return; console.log(`-- ${k}`); const c = mk(files); c.ICONS = icons; c.REAL = k === 'picks'; vm.runInContext(`(${fn.toString()})()`, c, { filename: k + '.js' }); };
go('rules', RULES, rules);
go('reacts', RULES, reacts);
go('battle', GAME, battle);
go('balance', RULES, balance);
go('picks', RULES, balance);
console.log(`${bad ? bad + ' failed' : 'all passed'} (${((Date.now() - start) / 1000).toFixed(0)} s)`);
process.exit(bad ? 1 : 0);

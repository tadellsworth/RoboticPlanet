// Contingency with several people on one globe (js/contingency.js: run.mp; CONTINGENCY.md, Multiplayer).
//  rules:  any seat can be a person: campaigns for two to four people, alone, in teams and against the computer, played to
//          their end; each person's report in their own words; a person away holds their ground and spends nothing; the
//          same seed the same campaign; saves come back; broken ones are refused; solo runs carry none of it.
// Run: node tools/contingency-mp-test.js [rules]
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
    const game = (k, teams, each) => {
      const n = teams ? teams.length : 2 + k % 3;
      const run = contNewRun({ seed: k * 31 + 7, people: [...Array(n)].map((_, i) => ({ cs: (i + k) % 4, name: 'P' + i, ...(teams ? { team: teams[i] } : {}) })) });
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
          const L = contReportOf(R, s), a = L.indexOf('§ Our lines'), z = L.findIndex((x, i) => i > a && x[0] === '§');
          if (a >= 0) { own++; if (L.slice(a, z).some((x) => x.startsWith(contSideName(r, s) + ':') )) us++; }
          const f = L.indexOf('§ Long-range listening');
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
          if (run.sides[1].reserve < res && !contReportOf(run.reports[run.reports.length - 1], 1).some((x) => /abandoned/.test(x))) spent++;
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
    // the save check
    { const run = contNewRun({ seed: 3, people: [{ cs: 0, name: 'A' }, { cs: 1, name: 'B' }] }), break1 = (f) => { const r = JSON.parse(JSON.stringify(run)); f(r); return !contValid(r); };
      ok(contValid(JSON.parse(JSON.stringify(run))), 'a fresh one is sound');
      ok(break1((r) => { r.mp.names = 'x'; }) && break1((r) => { r.mp.names[0] = 7; }) && break1((r) => { r.pacts = 3; }) && break1((r) => { r.mp.me = 9; }), 'broken ones are refused'); }
    { const r = contNewRun({ seed: 5, cs: 2 }); ok(!r.mp && !r.pacts && !r.carry && contMe(r) === 0 && !('away' in r.sides[0]), 'a solo campaign carries none of it'); }
  })()`, c);
}

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);

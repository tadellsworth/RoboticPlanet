// Headless check (the owner's ask, Dec 10 2026): an Airship deploys a Mooring Mast, as a Cargo Plane drops an Outpost.
// A Drop Outpost stands 60 tiles out (no road); an Airship waiting in the Airfield's hangar is ordered (ORDERS.airdrop,
// kind 'mast') to put a Mast beside it: the Mast's cost comes out of storage at once, the Airship flies out, the Mast
// goes up finished as it moors, it is linked to the free Mast at home, the Airship serves the line, and a site beside
// the Outpost is no longer "No road to storage": it is supplied by air and built. Refusals (rival ground, no free Mast,
// too close to it, not enough goods, a Cargo Plane, twice), Call off (goods back), a lost Airship's kit (back if it
// hadn't set out); a second drop from the line to a new free Mast at home; same game twice: same hash; a save made
// with the Airship on its way loads to the same game.
// Run: node tools/mast-drop-test.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((f) => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
const mk = () => {
  const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Int8Array, Int32Array, Uint32Array, Float32Array, Float64Array, Uint16Array, sfx: () => {} };
  vm.createContext(c); vm.runInContext(source, c); return c;
};
const run = (c, code) => JSON.parse(vm.runInContext(`JSON.stringify((() => { ${code} })())`, c));
let fails = 0;
const check = (name, ok, x) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(x))); if (!ok) fails++; };

const HELP = `
  globalThis.step = (sec, until) => { const n = Math.round(sec / SIM_STEP); for (let k = 0; k < n; k++) { simStep(SIM_STEP); if (until && k % 10 === 0 && until()) return true; } return !until; };
  globalThis.Bs = (t) => S.buildings.filter((b) => !b.dead && b.owner === 0 && b.type === t);
  globalThis.have = (g) => S.buildings.filter((b) => !b.dead && b.owner === 0 && BDEFS[b.type].store).reduce((a, b) => a + (b.stock[g] || 0), 0) + roadCredit(0, g);`;
const SETUP = `${HELP}
  newGame({ seed: 5, mode: 'colony', size: 4, rough: 0, events: false, murmur: 'off' });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[0].lander), lx = Math.floor(L.x), ly = Math.floor(L.y);
  for (let j = 0; j < S.H; j++) for (let i = 0; i < S.W; i++) { const t = tIdx(i, j); if (S.bAt[t]) continue; S.terrain[t] = T_GROUND; S.elev[t] = 0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; }
  computeZones();
  for (const g of ['cement', 'alloy', 'chip', 'fuel', 'stone', 'fiber']) L.stock[g] = (L.stock[g] || 0) + 200;
  const AF = preBuild(0, 'airfield', lx + 4, ly - 22, { road: true }); AF.stock.fuel = 30;
  const HM = preBuild(0, 'mast', lx, ly + 5, { road: true }); HM.stock.fuel = 8;
  const SH = addBot(0, 'airship', AF.x + 0.5, AF.y + 0.5); enterBuilding(SH, AF); SH.bat = 100;
  for (const u of S.bots) if (u.owner === 0) u.bat = 100;
  const FX = lx, FY = ly - 60;
  const DO = addBuilding(0, 'dropost', FX, FY, true); DO.airSupply = true; computeTerritory(); computeZones();
  globalThis.W = { L, AF, HM, SH, DO, FX, FY };`;

const c1 = mk();
const r1 = run(c1, `${SETUP}
  const T = {};
  // Refusals first.
  const rt = tIdx(DO.x + 3, DO.y + 3), ro = S.owner[rt]; S.owner[rt] = 1; T.rival = ORDERS.airdrop(0, SH.id, 'mast', DO.x + 3, DO.y + 3); S.owner[rt] = ro;
  T.close = ORDERS.airdrop(0, SH.id, 'mast', HM.x + 3, HM.y);
  const kept = S.buildings.map((b) => b.stock.alloy); for (const b of S.buildings) b.stock.alloy = 0;
  T.poor = ORDERS.airdrop(0, SH.id, 'mast', DO.x + 2, DO.y);
  S.buildings.forEach((b, k) => { b.stock.alloy = kept[k]; });
  T.onDO = ORDERS.airdrop(0, SH.id, 'mast', DO.x, DO.y);
  const PL = addBot(0, 'cargoplane', AF.x, AF.y); PL.home = AF.id; enterBuilding(PL, AF);
  T.plane = ORDERS.airdrop(0, PL.id, 'mast', DO.x + 2, DO.y);
  killBot(PL, true);
  // A site beside the Outpost, with Supply by air off (on the Outpost too): before the Mast, "No road to storage".
  DO.airSupply = false; const G = placeSite(0, 'generator', DO.x - 2, DO.y + 2, null, false).building; G.airSupply = false;
  step(3); T.before = !!G.unlinked;
  // The order: paid now.
  const c0 = have('cement'), a0 = have('alloy');
  T.why = ORDERS.airdrop(0, SH.id, 'mast', DO.x + 2, DO.y);
  T.paid = [c0 - have('cement'), a0 - have('alloy')];
  T.twice = ORDERS.airdrop(0, SH.id, 'mast', DO.x + 2, DO.y + 2);
  T.link = SH.mastDrop && SH.mastDrop.link === HM.id;
  const t0 = S.time;
  step(5); T.out = !!(SH.flight && SH.flight.drop);
  T.off = ORDERS.mastDropOff(0, SH.id);
  step(300, () => Bs('mast').length === 2 && SH.inside);
  const M = Bs('mast').find((b) => b !== HM);
  T.t = Math.round(S.time - t0);
  T.mast = !!M && M.built && M.x === DO.x + 2 && M.y === DO.y;
  T.line = !!M && mastPartner(M) === HM;
  T.home = !!M && SH.home === M.id && SH.inside === M.id;
  T.served = !!M && airLines().has(M.id) && airLines().has(HM.id);
  T.msg = (S.msgs || S.players[0].msgs || []).length;
  // Now it is supplied through the Mast: not cut off.
  step(3); T.linked = !G.unlinked && !G.airSupply;
  W.M = M; W.G = G;
  return T;`);
check(`refused on a rival's ground ("${r1.rival}")`, /rival/.test(r1.rival), r1);
check(`refused too close to the free Mast ("${r1.close}")`, /apart/.test(r1.close), r1);
check(`refused without the goods ("${r1.poor}")`, /costs/.test(r1.poor), r1);
check(`refused on the Drop Outpost's own tile ("${r1.onDO}")`, !!r1.onDO, r1);
check(`a Cargo Plane can't ("${r1.plane}")`, !!r1.plane, r1);
check(`ordered beside the Drop Outpost, paid from storage now (${r1.paid})`, r1.why === '' && r1.paid[0] === 6 && r1.paid[1] === 3, r1);
check(`ordered twice: refused ("${r1.twice}")`, !!r1.twice, r1);
check('it will be linked to the free Mast at home', r1.link, r1);
check(`it sets out at once; Call off in the air is refused ("${r1.off}")`, r1.out && !!r1.off, r1);
check(`the Mast is up, finished, beside the Outpost (${r1.t} s after the order)`, r1.mast && r1.t < 200, r1);
check('linked to the home Mast; the Airship moors there and serves the line', r1.line && r1.home && r1.served, r1);
check('a site beside the Outpost (Supply by air off) is "No road to storage" before the Mast, and supplied through it after', r1.before && r1.linked, r1);
const r2 = run(c1, `
  const { G, M, HM, SH } = W, t0 = S.time;
  step(600, () => G.built);
  const T = { built: G.built ? Math.round(S.time - t0) : -1, got: M.shipGot || 0 };
  // Every Mast on a line now: refused.
  T.noFree = ORDERS.airdrop(0, SH.id, 'mast', W.DO.x + 2, W.DO.y + 12);
  // A second free Mast at home: the Airship (on its line) takes a Mast out to a second Outpost, linked to it.
  const H2 = preBuild(0, 'mast', W.HM.x + 3, W.HM.y + 2, { road: true }); H2.stock.fuel = 8;
  const DO2 = addBuilding(0, 'dropost', W.FX + 30, W.FY + 10, true); DO2.airSupply = true; computeTerritory(); computeZones();
  step(20, () => SH.inside);
  T.why2 = ORDERS.airdrop(0, SH.id, 'mast', DO2.x, DO2.y - 2);
  T.link2 = SH.mastDrop && SH.mastDrop.link === H2.id;
  // Call off before it sets out: the goods come back.
  const c0 = have('cement');
  T.off = ORDERS.mastDropOff(0, SH.id); T.back = have('cement') - c0; T.gone = !SH.mastDrop;
  T.why3 = ORDERS.airdrop(0, SH.id, 'mast', DO2.x, DO2.y - 2);
  step(300, () => Bs('mast').length === 4 && SH.inside && !SH.flight);
  const M2 = Bs('mast').find((b) => b.x === DO2.x && b.y === DO2.y - 2);
  T.m2 = !!M2 && mastPartner(M2) === H2 && SH.home === M2.id;
  T.old = mastPartner(M) === HM;
  W.H2 = H2; W.M2 = M2;
  return T;`);
check(`the site out there is built from what the Airship brings (${r2.built} s; ${r2.got} goods landed)`, r2.built >= 0 && r2.got > 0, r2);
check(`with every Mast on a line: refused ("${r2.noFree}")`, /on a line/.test(r2.noFree), r2);
check('from its line, a second drop is linked to the new free Mast at home', r2.why2 === '' && r2.link2, r2);
check(`Call off before it sets out: the goods come back (${r2.back} Cement)`, r2.off === '' && r2.gone && r2.back === 6, r2);
check('ordered again: the second Mast is up, linked, served; the first line stays', r2.why3 === '' && r2.m2 && r2.old, r2);
// A lost Airship: the kit comes back if it hadn't set out.
const r3 = run(mk(), `${SETUP}
  const c0 = have('cement'); ORDERS.airdrop(0, W.SH.id, 'mast', W.DO.x + 2, W.DO.y); killBot(W.SH, true);
  return { back: have('cement') - c0 };`);
check(`an Airship lost before it set out: the kit's goods come back (${r3.back})`, r3.back === 0, r3);
// Same game twice: same hash; a save made on the way loads to the same game.
const PLAY = `ORDERS.airdrop(0, W.SH.id, 'mast', W.DO.x + 2, W.DO.y); let save = null; for (let k = 0; k < 200 && !save; k++) { step(1); if (W.SH.flight && W.SH.flight.drop && W.SH.mastDrop.px !== undefined) save = serializeGame(); } step(200); return { h: hashState(), save };`;
const a = run(mk(), `${SETUP} ${PLAY}`), b = run(mk(), `${SETUP} ${PLAY}`);
check('same game twice: same hash', a.h === b.h, { a: a.h, b: b.h });
check('a save was made with the Airship on its way', !!a.save);
if (a.save) {
  const h = run(mk(), `${HELP} newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)}); step(200); return hashState();`);
  check('the save loads and plays on to the same hash', h === a.h, { h, a: a.h });
  const ok = run(mk(), `try { checkSave(JSON.parse(${JSON.stringify(a.save)})); return true; } catch (e) { return String(e); }`);
  check('checkSave takes it', ok === true, ok);
  const bad = run(mk(), `const o = JSON.parse(${JSON.stringify(a.save)}); const u = o.bots.find((v) => v.mastDrop); u.mastDrop.x = 'x'; try { checkSave(o); return false; } catch (e) { return true; }`);
  check('checkSave refuses a broken Mast drop', bad === true, bad);
  const h1 = run(mk(), `${HELP} newGame({ seed: 1, mode: 'colony', size: 0 }); deserializeGame(${JSON.stringify(a.save)}); const h0 = hashState(); S.bots.find((v) => v.mastDrop).mastDrop.x++; return h0 !== hashState();`);
  check('the Mast drop is in the fingerprint', h1 === true, h1);
}
// Two devices in lockstep (as tools/research-lockstep-test.js): a Versus game, the people on colonies 0 and 1; colony 0
// orders the Mast drop (and calls one off) over the relay. Every whole second the fingerprints match.
{
  const lsrc = source + '\n' + fs.readFileSync(path.join(__dirname, '..', 'js', 'lockstep.js'), 'utf8');
  const device = (send) => {
    const c = { console, Math, JSON, Map, Set, Array, Object, Number, String, Infinity, Uint8Array, Uint16Array, Int8Array, Int16Array, Int32Array, Uint32Array, Float32Array, Float64Array, performance, sfx: () => {} };
    vm.createContext(c); vm.runInContext(lsrc, c); c.__send = send; return c;
  };
  const pre = device(() => {});
  const snap = run(pre, `${SETUP.replace("mode: 'colony'", "mode: 'versus'")} step(2); return serializeGame();`);
  const log = [], devs = [];
  const send = (msg) => log.push(JSON.parse(JSON.stringify(msg)));
  const deliver = () => { while (log.length) { const m = log.shift(); for (const d of devs) vm.runInContext(`mpIn(${JSON.stringify(m)})`, d); } };
  for (const k of [0, 1]) { const d = device(send); vm.runInContext(`deserializeGame(${JSON.stringify(snap)}); mpStart({ me: ${k}, humans: [0, 1], send: (m) => __send(m) });`, d); devs.push(d); }
  const prints = [new Map(), new Map()];
  const sh = run(devs[0], `const u = S.bots.find((v) => v.type === 'airship' && v.owner === 0); const d = S.buildings.find((b) => b.type === 'dropost' && b.owner === 0); return [u.id, d.x, d.y];`);
  for (let n = 0; n < 30 * 150; n++) {
    for (const d of devs) vm.runInContext('mpFrame(1 / 30 / 0.85)', d);
    deliver();
    if (n === 60) vm.runInContext(`MP.order('airdrop', [${sh[0]}, 'mast', ${sh[1] + 3}, ${sh[2] + 1}])`, devs[0]);
    if (n === 75) vm.runInContext(`MP.order('mastDropOff', [${sh[0]}])`, devs[0]);
    if (n === 120) vm.runInContext(`MP.order('airdrop', [${sh[0]}, 'mast', ${sh[1] + 2}, ${sh[2]}])`, devs[0]);
    for (let k = 0; k < 2; k++) { const t = run(devs[k], 'return S.tick;'); if (t % 30 === 0 && !prints[k].has(t)) prints[k].set(t, run(devs[k], 'return hashState();')); }
  }
  let same = 0, diff = 0;
  for (const [t, h] of prints[1]) if (prints[0].has(t)) { if (prints[0].get(t) === h) same++; else diff++; }
  const out = devs.map((d) => run(d, `const M = S.buildings.find((b) => b.type === 'mast' && b.owner === 0 && b.x === ${sh[1] + 2} && b.y === ${sh[2]}); return { mast: !!M && !!mastPartner(M), desync: MP.desyncs };`));
  check(`lockstep: fingerprints compared ${same + diff}, differing ${diff}; no device saw a mismatch`, diff === 0 && same > 60 && out.every((o) => o.desync === 0), { same, diff, out });
  check('lockstep: the Mast is up and linked on both devices', out.every((o) => o.mast), out);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

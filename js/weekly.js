'use strict';
/*
 * The Weekly Planet: one harder planet a week, the same for everyone, from Monday 00:00 UTC to the next. Interface only,
 * as the Daily Planet (js/polish3.js) it stands under on the main menu's rail: it starts an ordinary game from settings
 * Custom Game has too, and nothing here is read by js/sim.js. The best time, the wins and the tries are kept by week on
 * this device (WEEKLY_KEY) and synced with an account as the Daily's are (ACCT_MERGE in js/account.js).
 *
 * What decides a week's planet: its Monday's date, and the plan in force that week (WEEKLY_PLANS). Nothing else, so it
 * is the same on every device and stays the same all week, whatever is added to the game meanwhile.
 *
 * NEVER EDIT, once its first week has begun: a plan's `v`, `from` and `weeks` (their order too), and the lines that read
 * them (weeklySetup, dailyHash in js/polish3.js). A week under way would turn into another planet, and the times people
 * have on it would be for the old one. To change what comes: ADD a plan at the end of WEEKLY_PLANS, with the next `v` and
 * a `from` that is a Monday still to come. tools/weekly-test.js holds the planets of the weeks that have begun, and fails
 * if one is different.
 * - Map types are their numbers in SHAPE_PRESETS (saves hold the same numbers, so they never move), biomes, doctrines and
 *   challenge modifiers their keys. A new map type or biome changes nothing here until a new plan names it.
 * - A map type taken out of the game plays as the one named in its `now` (liveShape), as an old save does.
 * - Every setting is written out in weeklySetup, not left to newGame's defaults: a default changed later changes no week.
 * - What this can't hold still: changes to how maps are made or how the rival plays, in js/world.js, sim.js and ai.js.
 */

const WEEKLY_KEY = 'terrafall.weekly', WEEKLY_KEEP = 60, WEEK_MS = 7 * 864e5;

/*
 * The plans. `weeks` is played from the top, a line a week, and starts again at the end (with other ground, biome and
 * doctrines, so no two weeks are the same). Each line: `map` (SHAPE_PRESETS), `size` (2 Large, 3 Huge, 4 Immense: the
 * Daily's is 1, Medium), `n` colonies with yours, `biomes` it may be on, and its twists, one or two:
 *   n: 3, 4          two or three rivals, each for itself (on Long haul, map 1, two allied against you)
 *   level            'sovereign' in place of a Warlord: the level that is given bonuses (three weeks in thirty)
 *   night, storms    Moving night, Local storms          rich   resources: 1 Sparse, 0 Scarce (2, Normal, unless set)
 *   victory          'territories', 'uplinks'            events Planetary events
 *   mods             challenge modifiers (MODS)
 */
const WEEKLY_PLANS = [
  { v: 1, from: '2026-12-21', weeks: [
    { map: 4, size: 3, n: 3, biomes: ['autumn', 'desert'], night: 1 },                        // Crater
    { map: 34, size: 3, n: 2, biomes: ['desert', 'autumn'], victory: 'territories', storms: 1 }, // The Spine
    { map: 1, size: 3, n: 3, biomes: ['savanna', 'desert', 'jungle'] },                       // Long haul, 1 vs 2
    { map: 14, size: 3, n: 2, biomes: ['volcanic'], storms: 1, rich: 1 },                     // Volcano
    { map: 10, size: 2, n: 4, biomes: ['jungle', 'springs'] },                                // Crossroads
    { map: 23, size: 3, n: 2, biomes: ['alien'], rich: 1 },                                   // The Hollow
    { map: 12, size: 3, n: 2, biomes: ['tropical', 'swamp'], night: 1, mods: ['crystal'] },   // Tidal flats
    { map: 17, size: 3, n: 3, biomes: ['savanna', 'alien'], mods: ['noturret'] },             // The Wheel
    { map: 7, size: 3, n: 2, biomes: ['volcanic', 'lunar'], level: 'sovereign' },             // Rift
    { map: 25, size: 3, n: 3, biomes: ['jungle', 'autumn'], rich: 1 },                        // Passenger Town
    { map: 36, size: 3, n: 2, biomes: ['polar'], storms: 1, mods: ['head'] },                 // The Hard Crossing
    { map: 37, size: 3, n: 3, biomes: ['autumn', 'desert'], victory: 'uplinks' },             // High Relay
    { map: 24, size: 3, n: 2, biomes: ['desert', 'springs'], night: 1, mods: ['fuel'] },      // Grand Canyon
    { map: 3, size: 3, n: 3, biomes: ['tropical', 'jungle'], storms: 1 },                     // Islands
    { map: 9, size: 3, n: 2, biomes: ['desert'], rich: 1, mods: ['dust'] },                   // Oases
    { map: 35, size: 2, n: 4, biomes: ['jungle', 'savanna'] },                                // The Redoubt
    { map: 30, size: 3, n: 2, biomes: ['lunar'], mods: ['head'] },                            // Orbital platforms
    { map: 8, size: 4, n: 2, biomes: ['swamp', 'savanna'], victory: 'territories', night: 1 }, // Ring valley
    { map: 18, size: 3, n: 3, biomes: ['autumn', 'desert'], mods: ['crystal'] },              // Three Mesas
    { map: 2, size: 3, n: 2, biomes: ['polar', 'autumn'], level: 'sovereign' },               // The Narrows
    { map: 26, size: 3, n: 3, biomes: ['alien'], events: 1 },                                 // The Walking Factory
    { map: 13, size: 3, n: 2, biomes: ['jungle', 'swamp'], victory: 'territories', mods: ['head'] }, // River delta
    { map: 27, size: 3, n: 2, biomes: ['springs', 'jungle'], events: 1, mods: ['fuel'] },     // The Dam
    { map: 33, size: 3, n: 2, biomes: ['tropical', 'savanna'], storms: 1, mods: ['head'] },   // Long Haul: Seas
    { map: 5, size: 3, n: 3, biomes: ['polar'], storms: 1 },                                  // Plateaus
    { map: 29, size: 3, n: 2, biomes: ['jungle', 'desert'], rich: 1, mods: ['head'] },        // Hollowgate
    { map: 0, size: 3, n: 4, biomes: ['savanna', 'desert'], night: 1 },                       // Standard, a colony in each corner
    { map: 11, size: 3, n: 2, biomes: ['swamp', 'springs'], night: 1, mods: ['noturret'] },   // Lakes
    { map: 32, size: 3, n: 2, biomes: ['lunar'], mods: ['head'] },                            // The Void Fleet
    { map: 0, size: 4, n: 2, biomes: ['alien', 'desert'], level: 'sovereign', night: 1 },     // Standard
  ] },
];

/* ------------------------------------------------------------------ the week, and its planet */

/** The week the moment `ms` (now) is in, by its Monday (UTC): '2026-12-21'. */
function weekOf(ms) {
  const d = Math.floor((ms === undefined ? Date.now() : ms) / 864e5); // (days since Thursday, January 1 1970)
  return new Date((d - ((d + 3) % 7)) * 864e5).toISOString().slice(0, 10);
}
/** Is `w` a week as weekOf writes one (a save's word for it is not trusted)? */
function weekOk(w) { return typeof w === 'string' && /^20\d\d-\d\d-\d\d$/.test(w) && !isNaN(Date.parse(w)) && weekOf(Date.parse(w)) === w; }
/** The plan week `w` is played by: the last one whose first week has come. */
function weeklyPlan(w) { return WEEKLY_PLANS.filter((p) => p.from <= w).pop() || WEEKLY_PLANS[0]; }

/** Week w's game: the options startNewGame takes, all from the week's date and its plan (see the top of this file). */
function weeklySetup(w) {
  const plan = weeklyPlan(w), n = Math.max(0, Math.round((Date.parse(w) - Date.parse(plan.from)) / WEEK_MS));
  const W = plan.weeks[n % plan.weeks.length], sh = SHAPE_PRESETS[W.map];
  const r = (k, m) => dailyHash(`weekly ${plan.v}|${w}|${k}`) % m;
  const docs = ['balanced', 'turtle', 'raider', 'rusher', 'tycoon']; // (written out: a doctrine added later changes no week)
  const styles = docs.slice().sort((x, y) => dailyHash(`weekly ${plan.v}|${w}|doc|${x}`) - dailyHash(`weekly ${plan.v}|${w}|doc|${y}`)).slice(0, 3);
  const biome = W.biomes[r('biome', W.biomes.length)];
  return {
    weekly: w, seed: 1 + r('seed', 999998), difficulty: W.level || 'warlord', mode: 'versus', size: W.size,
    rough: Math.max((sh.minLevels || 1) - 1, 1 + r('rough', 3)), rich: W.rich === undefined ? 2 : W.rich, shape: W.map, nuke: true, mega: true, upWin: false,
    biome, biome2: null, players: W.n, style: styles[0], styles,
    events: !!W.events, bloomTide: true, carrierDrop: true, eclipse: true, floodSeason: true, movingNight: !!W.night, localStorms: !!W.storms,
    murmur: 'active', unlimited: false, upgrades: 'off', victory: W.victory || 'capture', supply: W.victory === 'territories', teams: false,
    mods: W.mods ? W.mods.slice() : [], greenWin: false, scars: scarsPref(),
  };
}

/** Who stands against you, in words: "Warlord", "Two allied Warlords", "Sovereign (+bonuses)". */
function weeklyRivals(o) {
  const D = DIFFICULTY[o.difficulty], n = o.players - 1, more = D.boon ? ' (+bonuses)' : '';
  if (n < 2) return D.label + more;
  return `${n > 2 ? 'Three' : 'Two'} ${vs12Map({ shape: o.shape, players: o.players }) ? 'allied ' : ''}${D.label}s${more}`;
}
/** What else is different about it, a few words each: ['Moving night', 'Scarce Crystal']. */
function weeklyTwists(o) {
  const out = [];
  if (o.victory !== 'capture') out.push(VICTORY[o.victory].name);
  if (o.movingNight) out.push('Moving night');
  if (o.localStorms) out.push('Local storms');
  if (o.events) out.push('Planetary events');
  if (o.rich < 2) out.push(`${RESOURCE_PRESETS[o.rich].name} resources`);
  for (const k of o.mods) out.push(MODS[k].name);
  return out;
}
const weeklyMap = (o) => SHAPE_PRESETS[liveShape(o.shape)].name;
/** Its days for people: "December 21 to 27" (as this device writes dates). */
function weeklyNice(w) {
  const t = Date.parse(w), f = (ms, o) => new Date(ms).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
  try { return `${f(t, { month: 'long', day: 'numeric' })} to ${f(t + WEEK_MS - 1, { month: 'long', day: 'numeric' })}`; } catch (e) { return w; }
}
/** How long week w has left: "4 days left", "18 hours left" (`short`, the card's: "18 h left"). */
function weeklyLeft(w, short, ms) {
  const m = Math.max(0, Date.parse(w) + WEEK_MS - (ms === undefined ? Date.now() : ms)) / 6e4;
  if (m <= 0) return 'over';
  const of = (n, one, abbr) => (short && abbr ? `${n} ${abbr} left` : `${n} ${one}${n === 1 ? '' : 's'} left`);
  return m >= 1440 ? of(Math.floor(m / 1440), 'day') : m >= 60 ? of(Math.floor(m / 60), 'hour', 'h') : of(Math.max(1, Math.floor(m)), 'minute', 'min');
}

/* ------------------------------------------------------------------ results, kept by week */

function weeklyRecords() {
  try { const o = JSON.parse(localStorage.getItem(WEEKLY_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}
function weeklySave(all) {
  const o = {};
  for (const k of Object.keys(all).filter(weekOk).sort().slice(-WEEKLY_KEEP)) o[k] = all[k];
  try { localStorage.setItem(WEEKLY_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked or full: kept for this session only */ }
}

/** The main menu's Weekly Planet, the lower half of the planets' card: how long it has left, the planet, your best. */
function syncWeekly() {
  const card = $('m-weekly');
  if (!card) return;
  const w = weekOf(), o = weeklySetup(w), rec = weeklyRecords()[w], tries = rec && rec.tries ? `${rec.tries} ${rec.tries > 1 ? 'tries' : 'try'}` : '';
  card.dataset.week = w;
  const put = (id, html) => { const e = $(id); if (e.innerHTML !== html) e.innerHTML = html; };
  put('m-weekly-left', esc(weeklyLeft(w, true)));
  put('m-weekly-line', `${esc(weeklyMap(o))} · <b>${esc(weeklyRivals(o))}</b>${weeklyTwists(o).map((t) => ' · ' + esc(t)).join('')}`);
  put('m-weekly-best', rec && rec.best != null ? `Best ${fmtTime(rec.best)} · ${tries}` : tries ? `Not won yet · ${tries}` : '');
  const biome = planetBiome(o);
  card.title = `${weeklyNice(w)}: ${weeklyMap(o)}${biome ? `, ${BIOMES[biome].name}` : ''}, ${SIZE_PRESETS[o.size].name}. The same planet and rivals for everyone until Monday, midnight UTC (${weeklyLeft(w)}). Harder than the Daily.`;
}

function startWeekly() {
  audioUnlock();
  sfx('click');
  startNewGame(weeklySetup(weekOf()));
}

/** The briefing's word on it (startNewGame, before the briefing opens): which week, who and what is against you. */
function weeklyBriefing(o) {
  const t = weeklyTwists(o), biome = planetBiome(o), sov = DIFFICULTY[o.difficulty].boon;
  postMsg(ME, `The Weekly Planet, ${weeklyNice(o.weekly)}: ${weeklyMap(o)}${biome ? `, ${BIOMES[biome].name}` : ''}. Against you: ${weeklyRivals(o).replace(/^T/, 't')}.${t.length ? ` This week's special rule${t.length > 1 ? 's' : ''}: ${t.join(', ')}.` : ''} ` +
    (sov ? 'Sovereign is the one level that is given bonuses: more income, more robots, a tougher army. ' : '') +
    'The same planet for everyone this week. Win as fast as you can: your best time is kept on this device. You can save it and come back.', 0, 0, 'warn');
  S.msgs.unshift(S.msgs.pop()); // (ahead of the rules: the briefing puts it right after who landed)
}

/**
 * The end screen of a week's game: count the try, and the time if it's a win and the best. A game knows its week by
 * S.weekly (from startNewGame; Rematch gives it again, and the save holds it, so a game continued another day counts
 * too), and counts once, for the week it was started in.
 */
function weeklyOver(won) {
  const w = S.weekly;
  if (!w || !weekOk(w) || MP.on) return;
  delete S.weekly; // (counted: playing on past the win counts nothing more)
  const all = weeklyRecords(), rec = all[w] || { tries: 0, wins: 0, best: null }, now = w === weekOf(), level = weeklySetup(w).difficulty;
  const name = now ? 'Weekly Planet' : `Weekly Planet of ${weeklyNice(w)}`, left = now ? ` ${weeklyLeft(w)[0].toUpperCase()}${weeklyLeft(w).slice(1)}.` : '';
  const again = UI.lastGame && UI.lastGame.s === S ? 'Rematch plays it again.' : now ? 'Its card on the main menu starts it again.' : '';
  let line;
  if (typeof metaAssisted === 'function' && metaAssisted()) line = `${name}: Boosts or Unlimited resources were used, so this game isn't counted.`;
  else if (DIFF_ORDER.indexOf(S.diffLow || S.difficulty) < DIFF_ORDER.indexOf(level)) line = `${name}: the rivals were set to the lower level ${DIFFICULTY[S.diffLow || S.difficulty].label}, so this game isn't counted.`;
  else {
    rec.tries++;
    if (won) {
      const t = Math.floor(S.time), was = rec.best;
      rec.wins = (rec.wins || 0) + 1;
      if (was == null || t < was) rec.best = t;
      line = (was == null ? `${name} won in ${fmtTime(t)}: your time ${now ? 'this' : 'that'} week.` : t < was ? `${name}: a new best, ${fmtTime(t)} (was ${fmtTime(was)}).` : `${name} won in ${fmtTime(t)}; your best is ${fmtTime(was)}.`) + left;
    } else line = `${name} lost (${rec.tries} ${rec.tries > 1 ? 'tries' : 'try'}). ${again}${left}`.trim();
    rec.at = Date.now();
    all[w] = rec;
    weeklySave(all);
  }
  const box = $('o-meta'); // (first in its list, ahead of records and achievements)
  if (box) { box.insertAdjacentHTML('afterbegin', `<div class="om-rec"><i aria-hidden="true">★</i><span>${esc(line)}</span></div>`); box.hidden = false; }
}

'use strict';
/*
 * Terrafall: Contingency's Sealed orders panel (CONTINGENCY.md, Factions), the foot bar's third panel. It docks on the
 * left like Spend and the year report (js/contingency-ui.js, cgSheet 'file'), and shows your three orders in turn:
 * opened (what it does, and its button if it's one you call), open now (keep one of the two), or sealed (its date and
 * your milestone); then what the rivals have opened, and what your callsign was founded on. The rules are in
 * js/contingency-orders.js. ART_GUIDE.md, "Command Deck interface", has the look.
 */

/** The orders' icons, by CONT_ORDERS' `icon`: strokes on a 24 by 24 field. */
const CG_ICONS = {
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 13a7 7 0 0 0 14 0M8.5 10.5h7"/>',
  speed: '<path d="M3 12h15M13 6l6 6-6 6M3 7h6M3 17h6"/>',
  net: '<circle cx="5" cy="18" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6 16.2 11 7.8M13 7.8l5 8.4M7 18h10"/>',
  truck: '<path d="M2.5 7H14v9H2.5zM14 10.5h4l3.5 3V16H14z"/><circle cx="7" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/>',
  trunk: '<circle cx="4" cy="16" r="2"/><circle cx="20" cy="16" r="2"/><path d="M5 14C7 5 17 5 19 14M15.5 12.5 19 14l1.5-3.5"/>',
  bridge: '<path d="M2 16h20M4 16v4M20 16v4M4 16a8 8 0 0 1 16 0M12 8v8M8 9.2V16M16 9.2V16"/>',
  factory: '<path d="M3 20V10l6 4v-4l6 4V4h5v16z"/>',
  drill: '<path d="M8 3h8v6H8zM9 9l3 12 3-12M10 13.5h4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v8M8.5 12h7"/>',
  wrench: '<path d="M4 20l7.5-7.5M20 7.5a5 5 0 0 1-7 6L10.5 11a5 5 0 0 1 6-7L14 6.5l3.5 3.5z"/>',
  keep: '<path d="M2 20 8 10l3 4M22 20l-5-8M11 20V7h1.5v1.5H14V7h2v1.5h1.5V7H19v5M2 20h20"/>',
  siege: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  flame: '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1.5 1.5 2.5 1 3-4z"/>',
  belt: '<circle cx="12" cy="12" r="4"/><path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M16.5 4.2 12 3l1.5-1.5M7.5 19.8 12 21l-1.5 1.5"/>',
  sprout: '<path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 15c0-4 3-6 7-6 0 4-3 6-7 6z"/>',
  fuel: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M13 10l-2.5 4h3L11 18"/>',
  dome: '<path d="M3 19a9 9 0 0 1 18 0zM12 19v-5M12 14c0-2 1.5-3 3.5-3M12 6V3"/>',
  wheat: '<path d="M12 21V8M12 8c-2-1-2-4 0-5 2 1 2 4 0 5zM12 13c-3 0-4-2-4-4 2 0 4 1 4 4zM12 13c3 0 4-2 4-4-2 0-4 1-4 4zM12 18c-3 0-4-2-4-4 2 0 4 1 4 4zM12 18c3 0 4-2 4-4-2 0-4 1-4 4z"/>',
  sat: '<path d="M9 9l6 6M3 8l5-5 4 4-5 5zM12 17l5-5 4 4-5 5zM5 15a4 4 0 0 0 4 4"/>',
  ledger: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6"/>',
  codes: '<path d="M12 12v9M8 21h8M8.5 13a4.5 4.5 0 1 1 7 0M5.5 16a8.5 8.5 0 1 1 13 0"/>',
  crew: '<path d="M6 10h12v9H6zM12 10V6M9.5 14v1M14.5 14v1M3 13v4M21 13v4"/><circle cx="12" cy="4.5" r="1.5"/>',
  scales: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-3 6.5h6zM19 7l-3 6.5h6z"/>',
  strike: '<path d="M12 2v12M8 10l4 4 4-4M5 17c0 2 3 4 7 4s7-2 7-4"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
};
/** Icon k, px wide, in the colour of the text round it (or `color`). */
function cgIcon(k, px = 24, color = '') { return `<svg class="cgo-ic" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true"${color ? ` style="color:${color}"` : ''}><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${CG_ICONS[k] || ''}</g></svg>`; }

/** Which of the two you have marked in each open order (nothing is kept until you say so), by order number. */
const CGF = { mark: {}, shown: '' };
/** The order marked in tier (0 to 2): the first of the two until you mark one. */
function cgMarked(run, tier) { const pair = CONT_FACTIONS[run.sides[contMe(run)].cs].orders[tier]; return pair.includes(CGF.mark[tier]) ? CGF.mark[tier] : pair[0]; }
/** The panel's button in the foot: how many orders wait for your pick. */
function cgFileBadge() {
  const run = CG.run, n = run ? contWaiting(run, contMe(run)).length : 0, el = $('cg-file-n');
  el.hidden = !n; el.textContent = n || '';
  $('cg-file').setAttribute('aria-label', n ? `Sealed orders: ${n} to pick` : 'Sealed orders');
  $('cg-file').setAttribute('aria-pressed', CG.sheet === 'file' ? 'true' : 'false');
}
/** Should the panel open by itself: an order waits for your pick, and it hasn't been shown this year? */
function cgFileDue() {
  const run = CG.run;
  return !!run && cgPlans(run) && contWaiting(run, contMe(run)).length > 0 && CGF.shown !== `${run.seed}:${run.turn}`;
}

/** The Sealed orders panel. */
function cgFile() {
  const run = CG.run, me = contMe(run), F = contFile(run, me), wait = contWaiting(run, me), next = contNextTier(run, me);
  CGF.shown = `${run.seed}:${run.turn}`;
  let h = `<header class="cg-sh-head"><div><p class="cg-lbl">Contingency file</p><h2>Sealed orders</h2></div><button type="button" class="btn small primary${wait.length ? '' : ' cg-focus'}" data-x="close">Done</button></header>`;
  for (let k = 0; k < 3; k++) h += F.p[k] ? cgFileKept(run, k) : wait.includes(k) ? cgFileOpen(run, k, k === wait[0]) : k === next && !wait.length ? cgFileNext(run, k) : cgFileSealed(run, k);
  h += cgFileOthers(run) + cgFileFounding(run);
  if (CG.note) h += `<p class="cg-note" role="status">${esc(CG.note)}</p>`;
  return h;
}
/** An order you have kept: what it does, what it pays now, and its button if it's one you call. */
function cgFileKept(run, tier) {
  const me = contMe(run), F = contFile(run, me), k = F.p[tier], O = CONT_ORDERS[k], pays = contOrderIncome(run, me).find((x) => x[0] === (k === 'greenbelt' ? CONT_FACTIONS[2].globe[0] : O.name));
  return `<div class="cgo cgo-kept"><span class="cgo-tile">${cgIcon(O.icon)}</span><div class="cgo-what"><p class="cgo-top"><span class="cg-lbl">Order ${CONT_ORDER_N[tier]} · opened</span><small>T+${F.at[tier]}</small></p><h3>${esc(O.name)}</h3><p>${esc(contOrderDesc(run, k))}</p>${pays ? `<p class="cgo-pays">+${pays[1]} Reserve a ${contTurnWord(run)} now</p>` : ''}${O.use ? cgFileCall(run, k) : ''}</div></div>`;
}
/** The button of an order you call yourself, with what to call it on; or why it can't be called now. */
function cgFileCall(run, k) {
  const me = contMe(run), why = contOrderWhy(run, me, k);
  if (why && !(k === 'garden' && /^Costs/.test(why))) return `<p class="cgo-why">${esc(why)}</p>`;
  const list = contOrderTargets(run, me, k), name = (t) => k === 'broker' ? contSideName(run, t) : `${contName(t)}${k === 'strike' ? ` (${contSideName(run, run.t[t].owner)}${run.t[t].fort ? `, level ${run.t[t].fort}` : ''})` : ''}`;
  const sel = k === 'harvest' ? '' : `<select id="cg-call-${k}" aria-label="${k === 'broker' ? 'With which rival' : 'Which territory'}">${list.map((t) => `<option value="${t}"${t === CG.sel && k !== 'broker' ? ' selected' : ''}>${esc(name(t))}</option>`).join('')}</select>`;
  const btn = { harvest: `Call the harvest <span class="cg-cost">+${contHarvest(run, me)}</span>`, garden: `Raise it <span class="cg-cost">${CONT_FX.garden}</span>`, broker: 'Seal the truce', strike: 'Strike' }[k];
  return `<div class="cg-buyrow">${sel}<button type="button" class="btn small" data-x="o-call" data-k="${k}"${why ? ' disabled' : ''}>${btn}</button></div>`;
}
/** An order open now: keep one of the two. */
function cgFileOpen(run, tier, first) {
  const me = contMe(run), F = contFile(run, me), pair = CONT_FACTIONS[run.sides[me].cs].orders[tier], at = contOrderDate(run, tier), mark = cgMarked(run, tier), early = F.early === tier, by = at - F.mile, plan = cgPlans(run);
  const why = early && by > 0 ? `${contMile(run, me).done ? esc(contMileLine(run, me)) : 'Milestone reached'}: opened ${by} year${by === 1 ? '' : 's'} early. ` : '';
  let h = `<div class="cgo cgo-open"><p class="cgo-top"><b>Order ${CONT_ORDER_N[tier]} · open now</b><small>T+${run.turn}${run.turn < at ? `, due T+${at}` : ''}</small></p><p>${why}Keep one order. The other is struck from the file.</p><div role="radiogroup" aria-label="Order ${CONT_ORDER_N[tier]}: keep one">`;
  for (const k of pair) {
    const O = CONT_ORDERS[k], on = k === mark;
    h += `<button type="button" role="radio" aria-checked="${on}" class="cgo-opt${on && first ? ' cg-focus' : ''}" data-x="o-mark" data-k="${k}"><span class="cgo-tile">${cgIcon(O.icon)}</span><span class="cgo-what"><span class="cgo-name">${esc(O.name)}<i class="cgo-dot" aria-hidden="true"></i></span><span>${esc(contOrderDesc(run, k))}</span></span></button>`;
  }
  h += `</div><button type="button" class="btn big primary cgo-keep" data-x="o-keep" data-k="${mark}"${plan ? '' : ' disabled'}>Keep ${esc(CONT_ORDERS[mark].name)}</button>`;
  return `${h}${plan ? '' : '<p class="cgo-why">You can pick once the battles are settled.</p>'}</div>`;
}
/** The next order to open: its date, your milestone (it opens it at once) and the two it holds. */
function cgFileNext(run, tier) {
  const me = contMe(run), F = contFile(run, me), C = CONT_FACTIONS[run.sides[me].cs], M = contMile(run, me), at = contOrderDate(run, tier), left = at - run.turn;
  let h = `<div class="cgo cgo-next"><p class="cgo-top"><b>${cgIcon('lock', 18)} Order ${CONT_ORDER_N[tier]} · next</b><strong>T+${at} <small>in ${left} year${left === 1 ? '' : 's'}</small></strong></p>`;
  if (F.mile) h += `<p class="cgo-dim">Milestone reached at T+${F.mile}. It opens one order early, once a campaign.</p>`;
  else {
    const n = Math.min(M.have, M.need), segs = M.need <= 10 ? M.need : 20, lit = Math.floor(n / M.need * segs);
    h += `<div class="cgo-mile"><p class="cgo-top"><span class="cg-lbl">Milestone: opens it now</span><strong>${n} of ${M.need}</strong></p><p>${esc(C.mile)}</p><div class="cgo-bar" role="img" aria-label="${n} of ${M.need} ${esc(C.unit)}">${'<i class="on"></i>'.repeat(lit)}${'<i></i>'.repeat(segs - lit)}</div>${M.posts !== undefined ? `<p class="cgo-dim">Trade Posts held: ${M.posts} of 2</p>` : ''}</div>`;
  }
  for (const k of C.orders[tier]) h += `<p class="cgo-small">${cgIcon(CONT_ORDERS[k].icon, 20)}<span><b>${esc(CONT_ORDERS[k].name)}.</b> ${esc(contOrderDesc(run, k))}</span></p>`;
  return h + '</div>';
}
/** An order further off: its date and the two it holds, by name (what each does, on hovering). */
function cgFileSealed(run, tier) {
  const pair = CONT_FACTIONS[run.sides[contMe(run)].cs].orders[tier];
  return `<div class="cgo cgo-sealed"><span class="cgo-tile">${cgIcon('lock')}</span><div class="cgo-what"><p class="cg-lbl">Order ${CONT_ORDER_N[tier]} · sealed</p><p>${pair.map((k) => `<span title="${esc(contOrderDesc(run, k))}">${esc(CONT_ORDERS[k].name)}</span>`).join(', or ')}</p></div><strong>T+${contOrderDate(run, tier)}</strong></div>`;
}
/** What the rivals have opened, the oldest first. */
function cgFileOthers(run) {
  const rows = [];
  for (let s = 0; s < 4; s++) { const F = run.sides[s].file; if (F && s !== contMe(run)) F.p.forEach((k, i) => { if (k) rows.push({ s, k, at: F.at[i] }); }); }
  rows.sort((a, b) => a.at - b.at || a.s - b.s);
  return `<div class="cgo cgo-others"><h3>Opened by the others</h3>${rows.length ? `<ul>${rows.map((r) => `<li title="${esc(contOrderDesc(run, r.k))}">${cgIcon(CONT_ORDERS[r.k].icon, 18, cgColor(r.s))}<b style="color:${cgColor(r.s)}">${contSideName(run, r.s)}</b><span>${esc(CONT_ORDERS[r.k].name)}<small class="vh">. ${esc(contOrderDesc(run, r.k))}</small></span><small>T+${r.at}</small></li>`).join('')}</ul>` : '<p class="cgo-dim">Nothing yet.</p>'}</div>`;
}
/** What your callsign was founded on: its strengths, its weakness, its card and its unit, folded away. */
function cgFileFounding(run) {
  const cs = run.sides[contMe(run)].cs, F = CONT_FACTIONS[cs], card = CONT_CARDS[CONT_CALLSIGNS[cs].card];
  const row = (l, n, t, bad) => `<div><dt class="cg-lbl">${l}</dt><dd>${n ? `<b>${esc(n)}.</b> ` : ''}${esc(t)}</dd></div>`.replace('<div>', bad ? '<div class="bad">' : '<div>');
  return `<details class="cg-adv cgo-found"><summary>${CONT_CS_NAMES[cs]} <small>strengths and weakness</small></summary><dl>${row('In every battle', F.battle[0], F.battle[1])}${row('On the globe', F.globe[0], contByTurn(run, F.globe[1]))}${row('Your own card', card.name, `${card.desc}.`)}${row('Your own unit', BOTS[contUnitKey(cs)].name, `${CONT_UNIT_LINE[contUnitKey(cs)]} Built at a Bot Foundry, up to ${CONT_UNIT.most} a battle.`.replace(/^./, (c) => c.toUpperCase()))}${row('Weakness', '', F.weak, true)}</dl></details>`;
}

/** A press in the panel: mark one of the two, keep it, or call an order. */
function cgFileAct(x, d) {
  const run = CG.run, box = $('cg-sheet-box'), top = box.scrollTop, open = box.querySelector('.cgo-found') && box.querySelector('.cgo-found').open;
  if (x === 'o-mark') CGF.mark[CONT_ORDERS[d.k].tier] = d.k;
  if (x === 'o-keep' && cgDo('keep', d.k)) { CGF.mark = {}; CG.note = `${CONT_ORDERS[d.k].name} is yours for the campaign.`; }
  if (x === 'o-call') cgCallOrder(d.k, $(`cg-call-${d.k}`) ? +$(`cg-call-${d.k}`).value : undefined);
  if (x !== 'o-mark') cgSave();
  cgSheet('file');
  box.scrollTop = top;
  if (open) box.querySelector('.cgo-found').open = true;
  const again = box.querySelector(`[data-x="${x}"][data-k="${d.k}"]`);
  if (again) again.focus({ preventScroll: true });
}
/** Call order k on `target`, and say what came of it. */
function cgCallOrder(k, target) {
  const run = CG.run, me = contMe(run), n = k === 'harvest' ? contHarvest(run, me) : 0, why = contOrderWhy(run, me, k);
  if (!cgDo('call', k, target)) { CG.note = why || 'That order can\'t be called there.'; return false; }
  CG.note = { harvest: `Last Harvest: Reserve +${n}.`, garden: `The Atmosphere Engine rises at ${k === 'garden' ? contName(target) : ''}.`, broker: `A truce with ${k === 'broker' ? contSideName(run, target) : ''}, for ${contPace(run).truce} years. Neither side can break it.`, strike: `A ringfall on ${k === 'strike' ? contName(target) : ''}. Fortification and rank reduced.` }[k];
  return true;
}

/* ------------------------------------------------------------------ what your orders add to the other panels */

/** On territory t's card: The Garden Holds and Orbital Strike, when they can be called on it. */
function cgFileCard(run, t) {
  const me = contMe(run);
  return ['garden', 'strike'].filter((k) => !contOrderWhy(run, me, k) && contOrderTargets(run, me, k).includes(t)).map((k) =>
    `<p class="cgo-card"><button type="button" class="btn small" data-act="call-${k}">${cgIcon(CONT_ORDERS[k].icon, 18)} ${k === 'garden' ? `Raise an Atmosphere Engine <span class="cg-cost">${CONT_FX.garden}</span>` : 'Orbital Strike'}</button></p>`).join('');
}
/** The territories past its neighbours that the picked group can reach (Through Road, The Grand Trunk), a list each. */
function cgFarLinks(run, id) {
  const me = contMe(run);
  let h = '';
  for (const [by, name] of [['road', CONT_FACTIONS[0].globe[0]], ['trunk', CONT_ORDERS.trunk.name]]) {
    const to = [...contRoutes(run, id)].filter(([, R]) => R.by === by).map(([t]) => t).sort((a, b) => (run.t[a].owner === me) - (run.t[b].owner === me));
    if (!to.length) continue;
    h += `<h4>By ${name}</h4><ul class="cg-links">${to.map((t) => {
      const o = run.t[t].owner, c = o >= 0 ? cgColor(o) : '#6b7480', p = contOddsAgainst(run, me, contGroup(run, id), t);
      return `<li><button type="button" class="cg-link go" data-act="to" data-t="${t}"><span class="cg-dot" style="background:${c};color:${o >= 0 ? c : 'transparent'}"></span>${esc(contName(t))} <span class="cg-odds">${cgOddsWord(run, t, p)}</span></button></li>`;
    }).join('')}</ul>`;
  }
  return h;
}
/** The chance p of taking territory t, in words: yours already, nobody in the way, or the odds. */
function cgOddsWord(run, t, p) { return run.t[t].owner === contMe(run) ? 'yours' : p >= 1 ? 'walk in' : `${Math.round(p * 100)}%`; }
/** An order's way in words: every stop of a short one, only the ends of a long one. */
function cgWay(path) { return (path.length > 3 ? [path[0], -1, path[path.length - 1]] : path).map((t) => (t < 0 ? '…' : esc(contName(t)))).join(' → '); }
/** Where your Reserve comes from this year, in words (over the Reserve in the top bar). */
function cgIncomeWords(run) {
  const me = contMe(run), land = contHeld(run, me).reduce((v, t) => v + contIncomeOf(run, t), 0);
  return [`Territories ${land >= 0 ? '+' : ''}${land}`, ...contOrderIncome(run, me).map(([n, v]) => `${n} +${v}`)].join(', ');
}
/** The orders of side s that work in battle b, by name. */
function cgBattleOrders(run, b, s) {
  const on = { seawall: () => CONT_MAP.coastal[b.at], interstate: () => 1, convoys: () => contBeside(run, b, s), engineers: () => 1, foundries: () => 1, shafts: () => 1, patterns: () => 1, works: () => 1, siege: () => b.defender !== s && b.defender !== undefined && b.defender !== CONT_MURMUR && contFortOf(run, b.at) > 0, regrowth: () => 1, biofuel: () => 1 };
  return contOrdersOf(run, s).filter((k) => on[k] && on[k]()).map((k) => CONT_ORDERS[k].name);
}
/** The battle card's Contract Crews row: hire a crew into the kit before it starts. */
function cgCrewRow(run, b) {
  const me = contMe(run);
  if (!contHas(run, me, 'crews') || !b.sides.includes(me)) return '';
  const n = (b.crew && b.crew[me]) || 0, X = CONT_FX, full = n >= X.crewMax;
  return `<div class="cg-buyrow"><span class="cg-lbl">Crews</span><span class="cgo-crew">${full ? `${n} crews hired: ${n * X.crewBots} more warbots.` : `${X.crewBots} more warbots each${n ? `, ${n} hired` : ''}. Up to ${X.crewMax} a battle, now or while you play it.`}</span><button type="button" class="btn small ghost" data-x="crew"${full || run.sides[me].reserve < X.crewCost ? ' disabled' : ''}>Hire a crew <span class="cg-cost">${X.crewCost}</span></button></div>`;
}

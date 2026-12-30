'use strict';
/*
 * Terrafall — space expansion phase 1: its panels and the orders given from them (the rules in js/sim.js, the look in
 * js/space.js). Every change goes through an order (js/orders.js: tow, squad, gunships, craftHome, yard, command).
 *   - A Launch Pad's panel: its spacecraft and what each is doing, with Show and their own buttons; its yard (renderYard).
 *   - A spacecraft's panel: its job, tank and hull, and its orders: a Shuttle tows an asteroid (tap one), a Dropship lands
 *     a squad (up to 6 Warbots from your garrisons, up to 6 idle Workers, or the robots you have selected: then tap where), a Gunship
 *     attacks (tap an enemy, open space or ground to hold it, its pad to come home) or comes home.
 *   - With a mouse: select craft and robots (a box, Shift-click) and right-click, as for warbots (ORDERS.command:
 *     spaceCommand): Gunships attack or hold; a Dropship picked with robots lands them where you click.
 *   - A tap on a drifting asteroid or a derelict module out in the void opens its panel.
 *   - The Army panel's Space tab (the Air tab's place out in space): every pad and craft.
 */

/** Your built Launch Pads. */
function myPads() { return S.buildings.filter((b) => !b.dead && b.owner === ME && b.built && BDEFS[b.type].pad); }

/** What craft u is doing, in words (lower case first). */
function craftStatus(u) {
  if (BOTS[u.type].capital) return capStatus(u); // (a capital ship: js/fleet.js)
  if (BOTS[u.type].sub) return subStatus(u); // (a submarine: js/ocean-subs-ui.js)
  if (evacAway(u)) return 'keeping clear of the nuclear blast, then back to its orders';
  const M = u.mission, F = u.sf, t = u.task;
  if (BOTS[u.type].gunship) {
    const g = typeof gunshipGoal === 'function' ? gunshipGoal(u) : null, what = g ? (g.ent === 'b' ? `the enemy ${BDEFS[g.type].name}` : `an enemy ${BOTS[g.type].name}`) : '';
    if (!F) return t ? 'taking off' : u.bat < SPACE.low + 20 || u.hp < u.maxHp * (SPACE.hurt + 0.3) ? 'on its pad, refueling and repairing' : 'on guard on its pad: it attacks enemy craft and warbots that come near';
    if (F.ph === 'ground') return 'landed away from a pad: it flies to a Launch Pad once one has room';
    if (t && (t.type === 'attack' || t.type === 'hunt') && g) return t.guard ? `attacking ${what} near its pad` : `attacking ${what}`;
    if (t && t.type === 'hold') return 'holding its spot in the air, firing at anything in reach';
    return 'flying home';
  }
  if (F && F.ph === 'ground' && F.wait) return 'landed away from a pad: it flies to a Launch Pad once one has room';
  if (!M) return F ? 'flying home' : u.inside ? 'parked on its pad' : 'flying to a Launch Pad';
  const n = ferryAboard(u).length;
  if (M.kind === 'supply') return M.phase === 'load' ? 'loading supplies' : F && F.ph === 'ground' ? 'unloading' : M.phase === 'back' ? 'flying home' : 'flying supplies out';
  const what = (rockById(M.rock) || {}).k === 'salvage' ? 'a piece of salvage' : 'an asteroid';
  if (M.kind === 'tow') return M.phase === 'load' ? `leaving to tow ${what}` : M.phase === 'tow' ? `towing ${what} to its pad` : `flying out to ${what}`;
  if (M.kind === 'outpost') return M.phase === 'load' ? 'loading a Drop Outpost kit' : F && F.ph === 'ground' ? 'landed: setting up the Drop Outpost' : M.done ? 'flying home' : 'flying a Drop Outpost out';
  if (M.phase === 'load') return `boarding: ${n} of ${M.n} aboard`;
  if (F && F.ph === 'ground') return u.ramp < 1 ? 'landed: lowering its ramp' : `letting its squad out (${n} still aboard)`;
  return `flying ${n} robot${n === 1 ? '' : 's'} out`;
}

/** The extra rows on a craft's panel (its tank, what it seats or carries). */
function craftRows(u) {
  if (BOTS[u.type].capital) return capRows(u);
  if (BOTS[u.type].sub) return subRows(u);
  const P = craftPad(u), wf = u.wing ? wingOf(u) : null;
  return `<div class="kv"><span>Fuel</span><span>refuels on its Launch Pad: each Fuel fills ${SPACE.fill}% of the tank. It uses ${SPACE.burn}% a second in flight</span></div>` +
    (u.type === 'dropship' ? `<div class="kv"><span>Seats</span><span>${ferryAboard(u).length} of ${BOTS.dropship.seats} taken</span></div>` : '') +
    (u.type === 'shuttle' ? `<div class="kv"><span>Hold</span><span>${u.cargo ? sumValues(u.cargo) : 0} of ${BOTS.shuttle.carry} goods${dockHeld(u.owner) ? '; a Docking Ring of yours makes it faster' : ''}</span></div>` : '') +
    (BOTS[u.type].gunship ? `<div class="kv"><span>Lasers</span><span>a shot every ${GUNSHIP.reload} s out to ${GUNSHIP.range} tiles. Damage: ${GUNSHIP.craft} to a craft, ${GUNSHIP.bot} to a robot, ${GUNSHIP.bld} to a building</span></div>` : '') +
    `<div class="kv"><span>Base</span><span>${wf ? 'your Flagship: it flies in its wing, and is repaired and refueled beside it' : P ? 'the Launch Pad ' + dirText(getE(S.players[u.owner].lander) || P, P) + ' from the Command Base' : 'no Launch Pad'}</span></div>`;
}

/** A craft's buttons on its panel (yours). */
function craftButtons(u) {
  if (BOTS[u.type].capital) return capButtons(u);
  if (BOTS[u.type].sub) return subButtons(u);
  if (u.type === 'shuttle') return `<div class="actions"><button class="btn primary" id="sh-sp-tow">${S.grave ? 'Tow salvage' : 'Tow an asteroid'}</button><button class="btn" id="sh-sp-post">Land a Drop Outpost</button></div><button class="btn" id="sh-sp-home">Call off</button><p class="hint">${S.grave ? '<b>Tow salvage</b>: tap a piece of drifting salvage. The Shuttle tows it to its pad, where it is broken down for ' + costText(DRIFT.salvage) + '.' : '<b>Tow an asteroid</b>: tap a drifting Ore or Crystal asteroid. The Shuttle tows it to its pad and breaks it up into a field beside the pad that you can mine.'} <b>Land a Drop Outpost</b> (${costText(BDEFS.dropost.cost)}): tap open ground on a deck or hulk nobody holds. The Shuttle sets the outpost up there, and it claims the land around it. To send supplies, switch on <b>Supply by air</b> in a Depot\'s or Outpost\'s panel. The Shuttle then keeps that place stocked by itself.</p>`;
  if (u.type === 'dropship') { const sel = fetchSel(); return `<div class="actions"><button class="btn primary" id="sh-sp-sq-w">Land ${squadSays(u, 'warbot')}</button><button class="btn" id="sh-sp-sq-k">Land ${squadSays(u, 'worker')}</button></div><button class="btn" id="sh-sp-fetch"${sel.length ? '' : ' disabled'}>Fetch the selected${sel.length ? ` (${Math.min(sel.length, BOTS.dropship.seats)})` : ''}</button><button class="btn" id="sh-sp-home">Call off</button><p class="hint">Then tap where: any flat, free ground, even a deck behind a raised drawbridge or an asteroid no bridge reaches. The robots board at its pad (Warbots from your garrisons, idle Workers), and it flies them straight there. With a mouse, select robots and the Dropship together and right-click where to land them. <b>Fetch the selected</b> picks up selected warbots that can't walk to its pad, for example on a distant hulk. Then tap where to land them, or tap its Launch Pad to bring them back.</p>`; }
  if (BOTS[u.type].gunship) {
    const F = flagshipOf(u.owner), inWing = !!(u.wing && wingOf(u)), room = F ? CAPITAL.flagship.wing - wingCraft(F).length : 0;
    const wing = !F ? '' : inWing ? '<button class="btn" id="sh-sp-unwing">Leave the wing</button>'
      : `<button class="btn" id="sh-sp-wing"${room > 0 ? '' : ' disabled'}>Join the Flagship's wing${room > 0 ? '' : ' (full)'}</button>`;
    return `<div class="actions"><button class="btn primary" id="sh-sp-gun">Attack: tap a target</button><button class="btn" id="sh-sp-home">Come home</button></div>${wing}<p class="hint">Tap an enemy building, robot or craft to attack it, open space or ground to hold there, or ${inWing ? 'your Flagship' : 'its Launch Pad'} to come home. With a mouse, select it and right-click, as for warbots. It returns by itself to refuel and repair.${F ? ` <b>Join the Flagship's wing</b> (or right-click your Flagship with Gunships selected): it guards the Flagship and is repaired and refueled beside it (${CAPITAL.flagship.wing} at most). New Gunships from your Launch Pads join the wing by themselves while it has room, unless an Army Group is set to Reinforce.` : ''}</p>`;
  }
  return '';
}

/** Your selected army robots a Dropship could fetch (out in the field, not aboard anything): Fetch the selected. */
function fetchSel() { return fetchable(ME, UI.sel || []).map((v) => v.id); }

/**
 * How many robots of `kind` ('warbot' or 'worker') would board Dropship (or Troop Sub) u now, its seats at most: the ones orderSquad
 * (js/sim.js) takes. A garrison keeps its Keep, and robots in an Army Group stay with it. None while it is boarding or away.
 */
function squadReady(u, kind) {
  const b = craftPad(u), seats = BOTS[u.type].seats;
  if (!b || u.inside !== b.id || u.mission) return 0;
  const z = S.zone[tIdx(b.x, b.y)];
  let n = 0;
  if (kind === 'warbot') for (const g of rallySources(ME, b.x, b.y, false, true)) n += Math.min(spareFrom(g, false, true), g.garrison.filter((id) => { const v = getE(id); return v && botArmed(v) && !v.grp; }).length);
  else for (const v of S.bots) if (!v.dead && v.owner === ME && v.type === 'worker' && !v.carry && !v.ferryWait && (!v.task || v.task.type === 'home') && botZone(v) === z) n++;
  return Math.min(seats, n);
}
/** ...in words, for a button: '3 Warbots', or 'Warbots' while none can. */
function squadSays(u, kind) { const n = squadReady(u, kind); return `${n ? n + ' ' : ''}${n === 1 ? BOTS[kind].name : BOTS[kind].plural}`; }
/** Dropship (or Troop Sub) u's panel: its two Land buttons say how many can go as things are now (refreshSheet). */
function refreshSquadButtons(u) {
  for (const [id, kind] of [['sh-sp-sq-w', 'warbot'], ['sh-sp-sq-k', 'worker']]) { const el = $(id), t = `Land ${squadSays(u, kind)}`; if (el && el.textContent !== t) el.textContent = t; }
}
/** The same in the banner while you pick where they land (uiTick). */
function refreshSquadPick() {
  const A = R.mode === 'space' && UI.spaceAct, u = A && A.kind === 'squad' && A.sub && getE(A.uid), el = u && !u.dead && BOTS[u.type] && $('sp-sq-n'), t = el && squadSays(u, A.sub);
  if (el && el.textContent !== t) el.textContent = t;
}
/** Land a squad: pick where. With nobody to go, or the craft away, it says so at once. */
function startSquad(u, kind) {
  const b = craftPad(u);
  if (!b || u.inside !== b.id || u.mission) { sfx('error'); toast(squadBlocked(ME, u, -1, -1), 'warn'); return; }
  if (!squadReady(u, kind)) { sfx('error'); toast(kind === 'warbot' ? 'No free armed warbots can reach its Launch Pad.' : 'No idle Workers can reach its Launch Pad.', 'warn'); return; }
  sfx('click'); startSpaceMode('squad', u.id, { sub: kind });
}
/** What a right-click does with nothing but spacecraft selected (refreshSelection); '' for any other selection. */
function spaceSelHint(ids) {
  const us = ids.map(getE), all = (...ks) => us.every((u) => ks.includes(u.type)), F = flagshipOf(ME);
  if (!us.length || !us.every((u) => u && BOTS[u.type].craft)) return '';
  const fight = (who) => `Right-click an enemy building, robot or craft and ${who} attack it. Right-click open space or ground and they hold there.`;
  // (a Gunship of the Flagship's wing has no pad to go home to: called home, it goes back to the Flagship: craftHome)
  return (all('gunship') ? `${fight('Gunships')} Right-click a Launch Pad of yours to ${us.every((u) => wingOf(u)) ? 'call them back to your Flagship: they fly in its wing' : `send them home${F && wingCraft(F).length < CAPITAL.flagship.wing ? ', or your Flagship to join its wing' : ''}`}.`
    : all('line') ? `${fight('Line Ships')}${F ? ' Right-click your Flagship to escort it.' : ''}`
    : all('flagship') ? 'Right-click open space or ground and your Flagship goes there: anywhere, over space or a deck.'
    : all('shuttle') ? `Shuttles work by themselves, between your Launch Pads and the places on Supply by air. To ${S.space ? `tow ${S.grave ? 'salvage' : 'an asteroid'} or ` : ''}land a Drop Outpost, open one's panel.`
    : all('dropship', 'shuttle') ? 'Shift-click the robots to carry as well (or Shift-drag a box around them), then right-click where to land them.'
    : `${fight('Gunships and Line Ships')}${us.some((u) => u.type === 'flagship') ? ' Your Flagship flies to the spot or building you click: leave it out of the selection if it should stay.' : ''}`) + ' Esc clears.';
}
/** What a Drop Outpost is out in space, on its panel: a Shuttle lands it, for nothing flies on wings there (openBuildingSheet; the ocean floor's words are SEA_DESC's). */
const SPACE_DROPOST = 'A small outpost a Shuttle lands on open ground nobody holds. Use it to claim land across space or far from your base. It claims a little land, holds two warbots, stores goods and charges two bots from the Fuel stored in it. Your Shuttles keep it supplied (Supply by air) until a road reaches it.';

/** Wire a craft's buttons. */
function bindCraftButtons(u) {
  if (BOTS[u.type].capital) { bindCapButtons(u); return; }
  if (BOTS[u.type].sub) bindSubButtons(u); // (its Engines button; the rest are wired below, as a spacecraft's)
  if ($('sh-sp-tow')) $('sh-sp-tow').onclick = () => { sfx('click'); startSpaceMode('tow', u.id); };
  if ($('sh-sp-post')) $('sh-sp-post').onclick = () => { sfx('click'); startSpaceMode('post', u.id); };
  if ($('sh-sp-sq-w')) $('sh-sp-sq-w').onclick = () => startSquad(u, 'warbot');
  if ($('sh-sp-sq-k')) $('sh-sp-sq-k').onclick = () => startSquad(u, 'worker');
  if ($('sh-sp-fetch')) $('sh-sp-fetch').onclick = () => { const ids = fetchSel(); if (!ids.length) { sfx('error'); return; } sfx('click'); startSpaceMode('squad', u.id, { ids }); };
  if ($('sh-sp-gun')) $('sh-sp-gun').onclick = () => { sfx('click'); startSpaceMode('gun', u.id); };
  if ($('sh-sp-wing')) $('sh-sp-wing').onclick = () => { const F = flagshipOf(ME); if (F) act('wing', [[u.id], F.id], (n) => { sfx(n ? 'order' : 'error'); toast(n ? 'The Gunship flies to join your Flagship\'s wing.' : `The wing is full: ${CAPITAL.flagship.wing} Gunships at most.`, n ? 'info' : 'warn'); refreshSheet(); }); };
  if ($('sh-sp-unwing')) $('sh-sp-unwing').onclick = () => act('wing', [[u.id], 0], (n) => { sfx(n ? 'order' : 'error'); toast(n ? 'The Gunship leaves the wing for a Launch Pad.' : 'It is not in the wing.', n ? 'info' : 'warn'); refreshSheet(); });
  if ($('sh-sp-home')) $('sh-sp-home').onclick = () => act('craftHome', [u.id], (ok) => { sfx(ok ? 'order' : 'error'); toast(ok ? `The ${BOTS[u.type].name} is called back.` : 'Nothing to call off: it is already on its way.', ok ? 'info' : 'warn'); refreshSheet(); });
}

/** A Launch Pad's own section on its panel: its craft. */
function padSection(b) {
  if (S.ocean || S.stilt) return subPenSection(); // (a Sub Pen: js/ocean-subs-ui.js)
  return '<div class="section-label">Spacecraft <span class="label-note">' + SPACE.holds + ' to a pad</span></div><div id="sh-pad"></div>' +
    `<p class="hint">Order craft in its yard below. Craft parked here are repaired, and refueled from the pad's Fuel (it stores ${SPACE.padFuel}: Tankers bring it). Shuttles fly goods to the places you switch to <b>Supply by air</b>; Dropships land squads; Gunships fight. Tap a craft's row to open its panel.</p>`;
}
function renderPad(b) {
  const el = $('sh-pad');
  if (!el) return;
  const cs = padCraft(b), sig = cs.map((u) => u.id + craftStatus(u)).join('|');
  if (el.dataset.sig === sig || pressIn(el)) return;
  el.dataset.sig = sig;
  el.innerHTML = cs.length ? cs.map((u) => `<div class="kv army-row"><span>${BOTS[u.type].sub ? subPicture(u.type, u.owner) : ''}<b>${BOTS[u.type].name}</b>: ${craftStatus(u)}</span><span><button class="btn small" data-bot="${u.id}">Open</button></span></div>`).join('') : '<p class="hint">None yet.</p>';
  for (const btn of el.querySelectorAll('button[data-bot]')) btn.onclick = () => { const u = getE(+btn.dataset.bot); if (u && !u.dead) { sfx('click'); openBotSheet(u); } };
}

/* -- picking on the map (mode 'space': UI.spaceAct = { kind: 'tow' | 'squad' | 'gun', uid, sub, ids }) */

function startSpaceMode(kind, uid, extra) {
  closeSheet();
  setMode('space');
  UI.spaceAct = { kind, uid, ...(extra || {}) };
  R.spaceAt = null;
  showSpaceBanner();
}
function showSpaceBanner(problem) {
  const A = UI.spaceAct, u = A && getE(A.uid);
  if (A && A.kind === 'gem') { gemBanner(problem ? `<span class="err">${problem}</span> ` : ''); return; } // (Turn Crystal, Shoot Crystal: js/geode-orders-ui.js)
  if (A && A.kind === 'storm') { stormBanner(problem ? `<span class="err">${problem}</span> ` : ''); return; } // (decks, Shoot Legs: js/stormhold-orders-ui.js)
  if (A && A.kind === 'salt') { saltBanner(problem ? `<span class="err">${problem}</span> ` : ''); return; } // (Spread Out, Follow Trail, Break the Crust: js/salt-orders-ui.js)
  if (!u || u.dead) { setMode('normal'); return; }
  const err = problem ? `<span class="err">${problem}</span> ` : '';
  if (A.kind === 'reef') { coralBanner(err); return; } // (Break the Reef: js/ocean-reef-ui.js)
  if (A.kind === 'ice') { iceBanner(err); return; } // (Shoot the Ice: js/ocean-ice-ui.js)
  if (A.kind === 'wood') { woodBanner(err); return; } // (Cut Tree, Burn Tree: js/forest-orders-ui.js)
  if (capBanner(A, err)) return; // (a capital ship's pick: js/fleet.js)
  if (A.kind === 'tow') { showBanner(err + (S.grave ? 'Tap drifting <b>salvage</b>. The Shuttle tows it to its pad, where it is broken down for Alloy and Chips.' : 'Tap a drifting <b>Ore or Crystal asteroid</b>. The Shuttle tows it to its pad.'), null, 'Cancel'); return; }
  if (A.kind === 'post') { showBanner(err + (R.spaceAt ? 'Land the Drop Outpost here?' : `Tap where the Shuttle lands a <b>Drop Outpost</b> (${costText(BDEFS.dropost.cost)}): open ground on a deck or hulk nobody holds.`), R.spaceAt ? 'Land' : null, 'Cancel'); return; }
  if (A.kind === 'gun') { showBanner(err + 'Tap an <b>enemy</b> to attack, <b>open space or ground</b> to hold there, or its <b>Launch Pad</b> to come home.', null, 'Cancel'); return; }
  const what = A.ids ? `${A.ids.length} robot${A.ids.length === 1 ? '' : 's'}` : `<span id="sp-sq-n">${squadSays(u, A.sub)}</span>`; // (kept up to date: refreshSquadPick)
  showBanner(err + (R.spaceAt ? `Land ${what} here?` : `Tap where the Dropship lands ${what}: flat, free ground anywhere.`), R.spaceAt ? 'Land' : null, 'Cancel');
}
/** Is a landing spot being picked (a Drop Outpost's or a squad's)? */
function spaceLands() { return !!UI.spaceAct && (UI.spaceAct.kind === 'post' || UI.spaceAct.kind === 'squad' || UI.spaceAct.kind === 'ice' || UI.spaceAct.kind === 'reef'); }
/** The landing spot under the pointer, and the one picked: a ring on the tile the outpost, or the craft, will really come down on (render.js). */
function drawSpaceSpot(ctx, ox, oy, z) {
  const A = UI.spaceAct, u = A && spaceLands() ? getE(A.uid) : null;
  if (!u || u.dead || A.kind === 'ice' || A.kind === 'reef') return; // (the ice: iceAimDraw)
  for (const [s, picked] of [[R.aimHover, false], [R.spaceAt, true]]) {
    if (!s || (!picked && R.spaceAt && s.i === R.spaceAt.i && s.j === R.spaceAt.j)) continue;
    const ok = !(A.kind === 'post' ? shuttleOutpostBlocked(ME, u, s.i, s.j) : squadBlocked(ME, u, s.i, s.j)), t = !ok ? -1 : A.kind === 'post' ? shuttleOutpostSpot(ME, s.i, s.j) : craftLandSpot(u, s.i, s.j, 3);
    const i = t < 0 ? s.i : t % S.W, j = t < 0 ? s.j : (t / S.W) | 0, x = ox + (i + 0.5) * z, y = oy + (j + 0.5) * z;
    ctx.strokeStyle = !ok ? 'rgba(255,107,107,0.9)' : picked ? '#9dffb8' : 'rgba(157,255,184,0.6)'; ctx.lineWidth = picked ? Math.max(2.5, z * 0.08) : 2;
    if (ok && A.kind === 'post') { ctx.setLineDash([z * 0.3, z * 0.2]); ctx.beginPath(); ctx.arc(x, y, (BDEFS.dropost.terr + 0.5) * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); } // (the land it will claim)
    ctx.beginPath(); ctx.arc(x, y, z * 0.62, 0, Math.PI * 2); if (picked && ok) { ctx.fillStyle = 'rgba(157,255,184,0.2)'; ctx.fill(); } ctx.stroke();
    if (!ok) { ctx.beginPath(); ctx.moveTo(x - z * 0.3, y - z * 0.3); ctx.lineTo(x + z * 0.3, y + z * 0.3); ctx.moveTo(x + z * 0.3, y - z * 0.3); ctx.lineTo(x - z * 0.3, y + z * 0.3); ctx.stroke(); }
  }
}
/** An enemy robot or craft near (wx, wy), the nearest (craft in the air a little higher up the screen). */
function spaceFoeAt(wx, wy) {
  let best = null, bd = 0.7 * 0.7;
  for (const v of S.bots) {
    if (v.dead || v.inside || !foes(v.owner, ME) || v.owner < 0 || (v.kh === 1 && seaUnseen(v))) continue;
    if (BOTS[v.type].capital) { const e = capAtTap(v, wx, wy); if (e >= 0 && e * 0.2 < bd) { bd = e * 0.2; best = v; } continue; } // (anywhere on a capital ship's hull)
    const d = dist2(v.x, v.y - (v.alt || 0) * 0.35, wx, wy);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
/** The drifting asteroid under (wx, wy), or null. */
function rockAtTap(wx, wy) {
  if (!S.space) return null;
  for (const r of S.space.rocks) { if (r.gone) continue; const p = rockPos(r); if (dist2(p.x, p.y, wx, wy) <= sq(DRIFT.r[r.k] + 0.4)) return r; }
  return null;
}
/** The derelict module under (wx, wy), or null. */
function modAtTap(wx, wy) {
  if (!S.space) return null;
  for (const m of S.space.mods) if (Math.abs(wx - (m.x + 1)) <= 1.3 && Math.abs(wy - (m.y + 1)) <= 1.0) return m;
  return null;
}
function spaceTap(i, j, wx, wy) {
  const A = UI.spaceAct, u = A && getE(A.uid);
  if (A && A.kind === 'gem') { gemAimTap(A, i, j, wx, wy); return; }
  if (A && A.kind === 'salt') { saltAimTap(A, i, j, wx, wy); return; }
  if (A && A.kind === 'storm') { stormAimTap(A, i, j, wx, wy); return; }
  if (!u || u.dead) { setMode('normal'); return; }
  if (A.kind === 'ice') { iceAimTap(A, i, j); return; }
  if (A.kind === 'reef') { coralAimTap(A, i, j); return; }
  if (A.kind === 'wood') { woodAimTap(A, i, j, wx, wy); return; }
  if (capSpaceTap(A, u, i, j, wx, wy)) return; // (a capital ship's pick: js/fleet.js)
  if (A.kind === 'tow') {
    const r = rockAtTap(wx, wy);
    if (!r) { sfx('error'); showSpaceBanner('No asteroid there.'); return; }
    act('tow', [u.id, r.id], (why) => {
      if (why) { sfx('error'); showSpaceBanner(why); return; }
      sfx('order'); setMode('normal'); toast('The Shuttle is on its way to tow it in.', 'info');
    });
    return;
  }
  if (A.kind === 'gun') {
    const b = buildingAtTap(i, j, wx, wy) || seaGlassTap(i, j), foe = !b || !foes(b.owner, ME) ? spaceFoeAt(wx, wy) : null;
    const args = b && b.owner >= 0 && foes(b.owner, ME) ? ['attack', b.id, 0, 0] : foe ? ['hunt', foe.id, 0, 0] : b && b.owner === ME && BDEFS[b.type].pad ? ['home', 0, 0, 0] : inMap(i, j) ? ['hold', 0, i, j] : null;
    if (!args) { sfx('error'); showSpaceBanner('Outside the map.'); return; }
    const no = S.ocean && (args[0] === 'attack' ? torpWhy(b) : args[0] === 'hunt' ? torpWhy(foe) : '');
    if (no) { sfx('error'); showSpaceBanner(no); return; } // (nothing a torpedo can hurt)
    act('gunships', [[u.id], ...args], (n) => {
      if (!n) { sfx('error'); showSpaceBanner('It can\'t take that order.'); return; }
      sfx('order'); setMode('normal'); addFx('ring', (b ? b.x + 0.5 : foe ? foe.x : i + 0.5), (b ? b.y + 0.5 : foe ? foe.y : j + 0.5), { color: args[0] === 'attack' || args[0] === 'hunt' ? '#ff5a6e' : '#7dffa0' });
      toast(args[0] === 'attack' ? `The Gunship is attacking the ${BDEFS[b.type].name}.` : args[0] === 'hunt' ? `The Gunship is attacking the ${BOTS[foe.type].name}.` : args[0] === 'home' ? 'The Gunship is coming home.' : 'The Gunship holds that spot.', 'info');
    });
    return;
  }
  // a squad's (or a Drop Outpost's) landing spot: a second tap there (or Land) sends it
  const why = A.kind === 'post' ? shuttleOutpostBlocked(ME, u, i, j) : squadBlocked(ME, u, i, j);
  if (why) { sfx('error'); R.spaceAt = null; showSpaceBanner(why); return; }
  if (R.spaceAt && R.spaceAt.i === i && R.spaceAt.j === j) { spaceConfirm(); return; }
  R.spaceAt = { i, j };
  sfx('click');
  showSpaceBanner();
}
function spaceConfirm() {
  const A = UI.spaceAct, u = A && getE(A.uid), at = R.spaceAt;
  if (u && at && A.kind === 'post') {
    act('outpost', [u.id, at.i, at.j], (why) => {
      if (why) { sfx('error'); R.spaceAt = null; showSpaceBanner(why); return; }
      sfx('order'); addFx('ring', at.i + 0.5, at.j + 0.5, { color: '#d9c8ff' }); setMode('normal');
      toast('The Shuttle is loading the Drop Outpost kit. It will set it up there.', 'info');
    });
    return;
  }
  if (!u || !at || A.kind !== 'squad') return;
  act('squad', [u.id, at.i, at.j, A.ids || null, A.sub || null, BOTS.dropship.seats], (why) => {
    if (why) { sfx('error'); R.spaceAt = null; showSpaceBanner(why); return; }
    sfx('order'); addFx('ring', at.i + 0.5, at.j + 0.5, { color: '#d9c8ff' }); setMode('normal');
    const pad = craftPad(u), fetch = pad && A.ids && fetchable(ME, A.ids).length && (S.ocean ? subFar(pad, fetchable(ME, A.ids)) : fetchable(ME, A.ids).every((v) => botZone(v) !== S.zone[tIdx(pad.x, pad.y)])); // (out on ground no walk from its pad reaches: orderFetch)
    toast(fetch ? 'The Dropship flies out to fetch them: once they are aboard it brings them here.' : 'The squad is boarding the Dropship at its pad: it lifts off once they are aboard.', 'info');
  });
}

/** A tap on the map out in the void: a drifting asteroid's or a derelict module's panel. True if it took the tap. */
function spaceTapped(wx, wy) {
  const r = rockAtTap(wx, wy);
  if (r) { sfx('click'); openRockSheet(r); return true; }
  const m = modAtTap(wx, wy);
  if (m) { sfx('click'); openModSheet(m); return true; }
  return false;
}
const ROCK_NAMES = { plain: 'Drifting asteroid', ore: 'Ore-bearing asteroid', crystal: 'Crystal-bearing asteroid', salvage: 'Drifting salvage', junk: 'Debris lane' };
function openRockSheet(r) {
  if (r.k === 'salvage' || r.k === 'junk') { openSalvageSheet(r); return; }
  const good = r.k === 'plain' ? '' : r.k === 'ore' ? 'Ore' : 'Crystal';
  const sh = S.bots.find((u) => !u.dead && u.owner === ME && u.type === 'shuttle' && !u.mission && craftPad(u) && u.inside === craftPad(u).id);
  openSheet('space', r.id, `<div class="sheet-title"><div><h3>${ROCK_NAMES[r.k]}</h3><div class="owner">drifting in space</div></div></div>
    <p class="desc">${r.k === 'plain' ? 'A slowly drifting asteroid with nothing to mine. A craft that hits one takes a little damage.' : `A slowly drifting asteroid with ${good} in it. A ${r.k === 'ore' ? 'Mine' : 'Crystal Tap'} within ${DRIFT.reach} tiles of its path mines it as it passes. A Shuttle can also tow it to its Launch Pad, where it is broken up into a field you can mine. After it is towed away or mined out, another one arrives ${Math.round(DRIFT.respawn / 60)} minutes later.`}</p>
    ${r.k !== 'plain' ? `<div class="kv"><span>${good}</span><span>${Math.floor(r.amt)} left</span></div>` : ''}
    ${r.k !== 'plain' && sh ? '<button class="btn primary big" id="sh-rock-tow">Tow it home</button>' : ''}`);
  if ($('sh-rock-tow')) $('sh-rock-tow').onclick = () => act('tow', [sh.id, r.id], (why) => { if (why) { sfx('error'); toast(why, 'warn'); } else { sfx('order'); toast('A Shuttle is on its way to tow it in.', 'info'); closeSheet(); } });
}
/** The Graveyard: a salvage wreck's or a debris lane's panel. */
function openSalvageSheet(r) {
  const sh = r.k === 'salvage' && S.bots.find((u) => !u.dead && u.owner === ME && u.type === 'shuttle' && !u.mission && craftPad(u) && u.inside === craftPad(u).id);
  openSheet('space', r.id, `<div class="sheet-title"><div><h3>${ROCK_NAMES[r.k]}</h3><div class="owner">drifting in space</div></div></div>
    <p class="desc">${r.k === 'salvage' ? `Wreckage of an old ship. A Shuttle can tow it to its Launch Pad, where it is broken down for ${costText(DRIFT.salvage)}. After it is towed away, another piece arrives ${Math.round(DRIFT.salvageBack / 60 * 10) / 10} minutes later.` : `Small pieces of wreckage drifting along a lane. They can't be towed. A craft that flies through them takes ${SPACE.bump} damage, once every ${SPACE.bumpGap} s. Fly around the lane to avoid it.`}</p>
    ${sh ? '<button class="btn primary big" id="sh-rock-tow">Tow it home</button>' : ''}`);
  if ($('sh-rock-tow')) $('sh-rock-tow').onclick = () => act('tow', [sh.id, r.id], (why) => { if (why) { sfx('error'); toast(why, 'warn'); } else { sfx('order'); toast('A Shuttle is on its way to tow it in.', 'info'); closeSheet(); } });
}
const MOD_TEXT = {
  solar: () => `A solar wing from an Accord station. It powers its holder's buildings within ${DERELICT.solar.reach} tiles like a Generator, with no Fuel: factories, Bot Foundries, Oil Pumps and Refineries there work a third faster, and a Maglev Terminal or Mass Driver there has power.`,
  dock: () => `A docking ring from an old station. Its holder's Shuttles fly ${Math.round((SPACE.dock - 1) * 100)}% faster.`,
  hulk: () => `The hull of an Accord transport. The first colony to hold it salvages it, once: ${costText(DERELICT.hulk.haul)}, delivered to its Command Base.`,
};
function openModSheet(m) {
  const held = modHolder(m), who = held >= 0 ? (held === ME ? 'yours' : playerName(held)) : m.jam ? 'jammed: no one holds it' : 'derelict: no one holds it';
  openSheet('space', 1000 + m.id, `<div class="sheet-title"><div><h3>${MOD_NAMES[m.k]}</h3><div class="owner">${held >= 0 ? `<span class="dot" style="background:${PLAYER_COLORS[held]}"></span> ` : ''}${who}</div></div></div>
    <p class="desc">${MOD_TEXT[m.k]()}${m.k === 'hulk' && m.done ? ` Stripped: ${m.by === ME ? 'you' : playerName(m.by)} salvaged it.` : ''}</p>
    <p class="hint">A colony holds a derelict module, like an Uplink, while its land covers it: build an Outpost on the deck beside it. If another colony's armed robots stand within ${DERELICT.jam} tiles of it, they jam it and no one holds it.</p>`);
}

/* -- the Army panel's Space tab */

function refreshSpaceTab() {
  if (S.ocean) { refreshSubTab(); return; } // (the Subs tab: js/ocean-subs-ui.js)
  const pads = myPads(), craft = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].craft);
  const sig = JSON.stringify([pads.map((b) => [b.id, b.yard]), craft.map((u) => [u.id, craftStatus(u), BOTS[u.type].capital ? [Math.round(u.cs || 0), Math.round(u.hp)] : BOTS[u.type].lands ? [squadReady(u, 'warbot'), squadReady(u, 'worker')] : 0])]);
  if (sig === UI.armySig) return;
  UI.armySig = sig;
  const L = getE(S.players[ME].lander);
  let h = '<div class="section-label">Launch Pads</div>';
  for (const b of pads) {
    const ord = b.yard ? Object.keys(b.yard).filter((k) => b.yard[k] > 0).map((k) => `${b.yard[k]} ${b.yard[k] === 1 ? BOTS[k].name : BOTS[k].plural}`) : [];
    h += `<div class="kv army-row"><span>${L ? `${dirText(L, b)} from the Command Base` : 'Launch Pad'}: ${padCraft(b).length} of ${SPACE.holds} craft${ord.length ? `; ordered ${ord.join(', ')}` : ''}</span><span>${BDEFS.launchpad.yard.filter((k) => warOn() || !BOTS[k].war).map((k) => `<button class="btn small" data-act="yard" data-id="${b.id}" data-k="${k}">+ ${BOTS[k].name}</button>`).join('')}<button class="btn small ghost" data-act="showbld" data-id="${b.id}">Open</button></span></div>`;
  }
  const row = (u, btns) => `<div class="kv army-row"><span><b>${BOTS[u.type].name}</b>: ${craftStatus(u)}</span><span>${btns}<button class="btn small ghost" data-act="showbot" data-id="${u.id}">Show</button></span></div>`;
  const parked = (u) => u.inside && craftPad(u) && u.inside === craftPad(u).id && !u.mission;
  const guns = craft.filter((u) => BOTS[u.type].gunship);
  if (warOn()) h += capArmyRows(); // (The Void Fleet's capital ships, and Line Ships anywhere: js/fleet.js)
  if (warOn()) {
    h += '<div class="section-label">Gunships <span class="label-note">purple lasers</span></div>';
    h += guns.length ? guns.map((u) => row(u, `<button class="btn small" data-act="spgun" data-id="${u.id}">Attack</button><button class="btn small" data-act="sphome" data-id="${u.id}">Home</button>`)).join('') + `<div class="army-cmds"><button class="btn ghost" data-act="spselgun">Select all Gunships</button></div>`
      : '<p class="hint">None yet: order one at a Launch Pad (+ Gunship above). It hovers and shoots purple lasers at enemy robots, buildings and craft. Point-Defense Turrets shoot it down.</p>';
  }
  const drops = craft.filter((u) => u.type === 'dropship');
  h += '<div class="section-label">Dropships <span class="label-note">land squads anywhere</span></div>';
  h += drops.length ? drops.map((u) => row(u, parked(u) ? `${warOn() ? `<button class="btn small" data-act="spsquad" data-k="warbot" data-id="${u.id}">${squadSays(u, 'warbot')}</button>` : ''}<button class="btn small" data-act="spsquad" data-k="worker" data-id="${u.id}">${squadSays(u, 'worker')}</button>` : '')).join('')
    : `<p class="hint">None yet: order one at a Launch Pad (+ Dropship above). It lands up to ${BOTS.dropship.seats} robots on any flat, free ground, even past a raised drawbridge or on an asteroid no bridge reaches.</p>`;
  const shs = craft.filter((u) => u.type === 'shuttle');
  h += '<div class="section-label">Shuttles <span class="label-note">goods and towing</span></div>';
  h += shs.length ? shs.map((u) => row(u, parked(u) ? `<button class="btn small" data-act="sptow" data-id="${u.id}">Tow</button><button class="btn small" data-act="sppost" data-id="${u.id}">Drop Outpost</button>` : '')).join('')
    : `<p class="hint">None yet: order one at a Launch Pad (+ Shuttle above). It keeps the places you switch to Supply by air stocked, ${BOTS.shuttle.carry} goods a flight, and tows in drifting Ore and Crystal asteroids.</p>`;
  $('ar-body').innerHTML = h;
}
/** A Space tab button (from armyButton). True if it was one. */
function spaceArmyButton(btn, what, e) {
  if (capArmyButton(btn, what, e)) return true;
  switch (what) {
    case 'spgun': if (e) startSpaceMode('gun', e.id); return true;
    case 'sphome': if (e) act('craftHome', [e.id], () => { UI.armySig = ''; }); return true;
    case 'spsquad': if (e) startSquad(e, btn.dataset.k); return true;
    case 'sptow': if (e) startSpaceMode('tow', e.id); return true;
    case 'subquiet': if (e) subQuietAct([e.id], !e.quiet); UI.armySig = ''; return true; // (a submarine: js/ocean-subs-ui.js)
    case 'sppost': if (e) startSpaceMode('post', e.id); return true;
    case 'spselgun': { const ids = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].gunship).map((u) => u.id); closeSheet(); selectBots(ids, false); if (UI.sel.length) toast(`${UI.sel.length} Gunship${UI.sel.length > 1 ? 's' : ''} selected: ${onTouch() ? 'tap' : 'right-click'} an enemy to attack, open space to hold there.`, 'info'); return true; }
  }
  return false;
}

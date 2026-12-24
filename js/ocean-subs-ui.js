'use strict';
/*
 * The Grey Sound's submarines on screen (their rules: js/ocean-subs.js): how the subs, their pen, the Torpedo Turret and
 * torpedoes look, and their panels. The orders are the spacecraft's own (js/space-ui.js: the same pick-a-spot mode and the
 * same buttons), with the sea's words; Engines off is theirs alone (ORDERS.subQuiet).
 * Looks and panels only: nothing here is part of the simulation. Everything is drawn in code until its art is in.
 */

const SUB_LOOK = {
  len: { cargosub: 1.25, troopsub: 1.5, pike: 1.45 }, wide: { cargosub: 0.5, troopsub: 0.62, pike: 0.27 }, // (tiles)
  hull: { cargosub: '#8a7a52', troopsub: '#65717a', pike: '#46545e' }, bubble: 'rgba(206,238,245,', lamp: '255,236,190',
};

/** A submarine at (sx, sy) on screen (the floor under it), tile size s: nose along its heading, higher up the screen the further off the floor it is. */
function drawSub(ctx, u, sx, sy, s) {
  const K = SUB_LOOK, alt = u.alt || 0, f = u.rface ?? u.face ?? 0, L = s * K.len[u.type] * (1 + 0.05 * alt), W = s * K.wide[u.type] * (1 + 0.05 * alt), still = !!u.quiet;
  const bob = alt > 0.05 ? Math.sin((R.time || 0) * 1.3 + u.id) * 0.03 * s * alt : 0, y = sy - alt * s * 0.35 + bob, col = PLAYER_COLORS[u.owner] || '#fff';
  ctx.save(); // its shadow on the floor
  ctx.globalAlpha *= 0.4 - 0.18 * alt; ctx.fillStyle = '#02080b'; ctx.translate(sx + s * 0.35 * alt, sy + s * (0.06 + 0.5 * alt)); ctx.rotate(f);
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.5, W * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(sx, y); ctx.rotate(f);
  if (alt > 0.5 && !still && (u.vel || 0) > 0.2) { // its wake: bubbles from the screw
    for (let q = 0; q < 6; q++) {
      const k = ((R.time || 0) * 1.1 + q / 6) % 1;
      ctx.fillStyle = `${K.bubble}${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(-L * (0.52 + 0.55 * k), Math.sin(q * 2.4 + (R.time || 0) * 3) * W * 0.3 * (0.4 + k), s * (0.025 + 0.03 * k), 0, Math.PI * 2); ctx.fill();
    }
  }
  const pt = Math.max(1, s * 0.035);
  // fins and screw, then the hull
  ctx.fillStyle = '#2b3339'; ctx.fillRect(-L * 0.5, -W * 0.72, L * 0.13, W * 1.44);
  if (u.type === 'pike') ctx.fillRect(L * 0.12, -W * 0.85, L * 0.08, W * 1.7);
  ctx.fillStyle = K.hull[u.type]; ctx.strokeStyle = '#12191d'; ctx.lineWidth = pt;
  ctx.beginPath();
  if (u.type === 'pike') { ctx.moveTo(L * 0.5, 0); ctx.quadraticCurveTo(L * 0.4, -W * 0.5, L * 0.15, -W * 0.5); ctx.lineTo(-L * 0.25, -W * 0.45); ctx.quadraticCurveTo(-L * 0.45, -W * 0.25, -L * 0.52, 0); ctx.quadraticCurveTo(-L * 0.45, W * 0.25, -L * 0.25, W * 0.45); ctx.lineTo(L * 0.15, W * 0.5); ctx.quadraticCurveTo(L * 0.4, W * 0.5, L * 0.5, 0); }
  else ctx.ellipse(0, 0, L * 0.5, W * 0.5, 0, 0, Math.PI * 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // the light on its back, its team's stripe
  ctx.strokeStyle = 'rgba(226,244,248,0.28)'; ctx.lineWidth = Math.max(1, W * 0.12); ctx.beginPath(); ctx.moveTo(-L * 0.32, -W * 0.2); ctx.lineTo(L * 0.26, -W * 0.2); ctx.stroke();
  ctx.fillStyle = col; ctx.fillRect(-L * 0.3, -W * 0.44, L * 0.07, W * 0.88);
  if (u.type === 'cargosub') { ctx.fillStyle = '#4c4534'; ctx.fillRect(-L * 0.16, -W * 0.3, L * 0.3, W * 0.6); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = pt; ctx.strokeRect(-L * 0.16, -W * 0.3, L * 0.3, W * 0.6); if (u.cargo) { ctx.fillStyle = '#c9a25a'; ctx.fillRect(-L * 0.12, -W * 0.2, L * 0.1, W * 0.4); ctx.fillRect(L * 0.01, -W * 0.2, L * 0.09, W * 0.4); } }
  if (u.type === 'troopsub') { // hatches down its back, and its ramp when it is down
    ctx.fillStyle = '#39434a'; for (let q = 0; q < 3; q++) { ctx.beginPath(); ctx.arc(L * (0.14 - q * 0.16), 0, W * 0.15, 0, Math.PI * 2); ctx.fill(); }
    if ((u.ramp || 0) > 0.05) { ctx.fillStyle = '#7d8a93'; ctx.fillRect(-L * (0.5 + 0.24 * u.ramp), -W * 0.26, L * 0.24 * u.ramp, W * 0.52); }
  }
  ctx.fillStyle = '#232b30'; ctx.beginPath(); ctx.ellipse(L * 0.06, 0, L * 0.11, W * 0.2, 0, 0, Math.PI * 2); ctx.fill(); // its tower
  ctx.fillStyle = still ? '#3f4a50' : `rgb(${K.lamp})`; ctx.beginPath(); ctx.arc(L * (u.type === 'pike' ? 0.36 : 0.4), 0, Math.max(1, s * 0.045), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (R.clean) return;
  const bh = Math.max(2, s * 0.05), ext = L * 0.36;
  if (u.hp < u.maxHp) hpBar(ctx, u.id, u.hp / u.maxHp, sx - s * 0.4, y - ext - bh - 2, s * 0.8, bh);
  if (u.owner === ME && u.bat !== undefined && alt > 0.05) { // its tank and its torpedoes, yours only
    const w = s * 0.8, gy = y + ext + 2, k = clamp(u.bat, 0, 100) / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - w / 2 - 1, gy - 1, w + 2, bh + 2);
    ctx.fillStyle = k < 0.3 ? '#ff8a3c' : GOOD.fuel.color; ctx.fillRect(sx - w / 2, gy, w * k, bh);
    if (u.type === 'pike') for (let q = 0; q < SUB.pike.tubes; q++) { ctx.fillStyle = q < (u.torp ?? SUB.pike.tubes) ? '#e8f4f7' : 'rgba(0,0,0,0.5)'; ctx.fillRect(sx - w / 2 + (w * (q + 0.1)) / SUB.pike.tubes, gy + bh + 2, (w * 0.8) / SUB.pike.tubes, bh); }
  }
  if (still && subWrite(s)) { ctx.fillStyle = 'rgba(190,226,236,0.9)'; ctx.font = `700 ${Math.max(8, s * 0.24)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('engines off', sx, y - ext - bh - 5); }
  if (typeof UI !== 'undefined' && ((UI.sel && UI.sel.includes(u.id)) || UI.selBot === u.id)) {
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.beginPath(); ctx.ellipse(sx, y, L * 0.6, L * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
  }
}
/** Is a tile big enough on screen (s pixels) to write by it? */
function subWrite(s) { return s >= 26; }

/** Everything of the submarines over the map (drawAirLayer): the subs under way or set down, the torpedoes on their way, and their hits. */
function seaDrawAir(ctx, ox, oy, z, inView) {
  drawSquids(ctx, ox, oy, z, inView, false); refreshSquidAlarm(); // (js/ocean-squid-ui.js)
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].sub || u.inside || !inView(u.x, u.y, 3)) continue;
    const want = u.face || 0, turn = 4 * Math.min(0.1, R.dt || 0) * ((typeof UI !== 'undefined' && UI.speed) || 1);
    u.rface = u.rface === undefined ? want : u.rface + clamp(wrapAngle(want - u.rface), -turn, turn);
    drawSub(ctx, u, ox + u.x * z, oy + u.y * z, z);
  }
  drawSquids(ctx, ox, oy, z, inView, true);
  for (const m of S.sea ? S.sea.tp : []) {
    const k = clamp(m.t / m.dur, 0, 1), x = m.x0 + (m.x1 - m.x0) * k, y = m.y0 + (m.y1 - m.y0) * k;
    if (!inView(x, y, 2)) continue;
    const e = getE(m.tgt), up = 0.35 * ((m.k === 1 ? 1 - k : 0) + (e && subUp(e) ? k : 0)), sx = ox + x * z, sy = oy + (y - up) * z;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(m.y1 - m.y0, m.x1 - m.x0));
    for (let q = 0; q < 8; q++) { ctx.fillStyle = `${SUB_LOOK.bubble}${0.6 * (1 - q / 8)})`; ctx.beginPath(); ctx.arc(-z * (0.24 + q * 0.13), Math.sin(q * 1.9 + (R.time || 0) * 9) * z * 0.035, z * (0.035 + q * 0.004), 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#cfdadf'; ctx.strokeStyle = '#141b1f'; ctx.lineWidth = Math.max(0.7, z * 0.02);
    ctx.beginPath(); ctx.ellipse(0, 0, z * 0.2, z * 0.055, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PLAYER_COLORS[m.o] || '#fff'; ctx.fillRect(-z * 0.1, -z * 0.055, z * 0.05, z * 0.11);
    ctx.restore();
  }
  for (const f of S.fx) if (f.type === 'torphit' && f.t >= 0 && inView(f.x, f.y, 2)) { // a hit: a white burst, then its bubbles going up
    const k = clamp(f.t / f.life, 0, 1), x = ox + f.x * z, y = oy + f.y * z;
    ctx.save();
    if (k < 0.45) { const r = z * (0.25 + 1.1 * k), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - k / 0.45)})`); g.addColorStop(0.5, `rgba(190,232,242,${0.6 * (1 - k / 0.45)})`); g.addColorStop(1, 'rgba(150,210,226,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = `rgba(222,244,249,${0.8 * (1 - k)})`; ctx.lineWidth = Math.max(0.8, z * 0.03);
    for (let q = 0; q < 9; q++) { const a = hash2(q, Math.round((f.seed || 0) * 999), 4351) * 6.28, d = z * (0.15 + 0.7 * k) * (0.5 + hash2(q, 3, 4352)); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6 - k * z * 0.6, z * (0.03 + 0.05 * hash2(q, 5, 4353)), 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
}

/** A Sub Pen (with the subs in it) or a Torpedo Turret, from above. False: drawn the usual way. */
function seaDrawBuilding(ctx, type, cx, cy, s, owner, b) {
  const col = PLAYER_COLORS[owner] || '#fff';
  if (type === 'torpturret') {
    const aim = b && b.aim !== undefined ? b.aim : -Math.PI / 4;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx + s * 0.06, cy + s * 0.1, s * 0.42, s * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4b5358'; ctx.beginPath(); for (let q = 0; q < 6; q++) ctx.lineTo(cx + Math.cos(q * 1.0472) * s * 0.42, cy + Math.sin(q * 1.0472) * s * 0.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, s * 0.05); ctx.stroke();
    ctx.translate(cx, cy - s * 0.05); ctx.rotate(aim);
    for (const v of [-0.13, 0.13]) { ctx.fillStyle = '#7f8b91'; ctx.strokeStyle = '#1a2125'; ctx.lineWidth = Math.max(0.8, s * 0.025); roundRect(ctx, -s * 0.24, s * (v - 0.085), s * 0.66, s * 0.17, s * 0.06); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#11171a'; ctx.beginPath(); ctx.arc(s * 0.39, s * v, s * 0.055, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2d363b'; ctx.beginPath(); ctx.arc(-s * 0.05, 0, s * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-s * 0.05, 0, s * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return true;
  }
  if (type !== 'subpen') return false;
  const w = s * 1.84, h = s * 1.84, x0 = cx - w / 2, y0 = cy - h / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, x0 + s * 0.07, y0 + s * 0.1, w, h, s * 0.16); ctx.fill();
  ctx.fillStyle = '#4d565b'; roundRect(ctx, x0, y0, w, h, s * 0.16); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.stroke();
  for (const v of [-0.42, 0.42]) { // its two berths, open to the east
    ctx.fillStyle = '#152327'; roundRect(ctx, x0 + s * 0.14, cy + s * (v - 0.33), w - s * 0.14, s * 0.66, s * 0.1); ctx.fill();
    ctx.strokeStyle = 'rgba(214,184,92,0.75)'; ctx.lineWidth = Math.max(1, s * 0.035); ctx.setLineDash([s * 0.12, s * 0.09]); ctx.beginPath(); ctx.moveTo(x0 + s * 0.2, cy + s * (v - 0.29)); ctx.lineTo(x0 + w - s * 0.06, cy + s * (v - 0.29)); ctx.moveTo(x0 + s * 0.2, cy + s * (v + 0.29)); ctx.lineTo(x0 + w - s * 0.06, cy + s * (v + 0.29)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = '#6d787e'; ctx.fillRect(x0 + s * 0.1, cy - s * 0.07, w - s * 0.2, s * 0.14);
  ctx.restore();
  if (b && b.id && b.built) { // the subs in it (inside: the robots' own pass leaves them out)
    padCraft(b).filter((u) => u.inside === b.id).sort((a, c) => a.id - c.id).forEach((u, k) => { u.rface = 0; drawSub(ctx, u, cx + s * 0.04, cy + s * (k ? 0.42 : -0.42), s); });
  }
  return true;
}

/* ------------------------------------------------------------------ panels */

/** What a submarine is doing, in words (lower case first): craftStatus. */
function subStatus(u) {
  const M = u.mission, F = u.sf, t = u.task, sq = squidStatus(u); // (js/ocean-squid-ui.js)
  if (sq) return sq;
  if (u.quiet) return S.time - u.quiet <= SUB.hush ? 'engines off: hanging still, guns lose it in a moment' : seaCurrent(u.x) ? 'engines off: going with the current, and guns can\'t hear it' : 'engines off: hanging still, and guns can\'t hear it';
  if (u.type === 'pike') {
    const g = gunshipGoal(u), what = g ? (g.ent === 'b' ? `the enemy ${BDEFS[g.type].name}` : `an enemy ${BOTS[g.type].name}`) : '', n = u.torp ?? SUB.pike.tubes;
    if (!F) return n < SUB.pike.tubes ? `in its pen, loading torpedoes (${n} of ${SUB.pike.tubes})${t ? ', then off' : ''}` : u.bat < SPACE.low + 20 || u.hp < u.maxHp * (SPACE.hurt + 0.3) ? 'in its pen, refuelling and mending' : t ? 'casting off' : 'on guard in its pen: it goes out after enemy submarines near it';
    if (u.rl) return t ? 'heading home to load, then off again' : `heading home to ${n <= 0 ? 'load torpedoes' : 'refuel and mend'}`;
    if (t && (t.type === 'attack' || t.type === 'hunt') && g) return t.guard ? `out after ${what} near its pen` : `attacking ${what}`;
    if (t && t.type === 'hold') return 'holding its spot, firing at enemies in reach';
    return 'heading home';
  }
  if (F && F.ph === 'ground' && F.wait) return 'down on the floor: it heads for a Sub Pen with room once there is one';
  if (!M) return F ? 'heading home' : u.inside ? 'in its pen' : 'heading for a Sub Pen';
  const n = ferryAboard(u).length;
  if (M.kind === 'supply') return M.phase === 'load' ? 'loading supplies' : F && F.ph === 'ground' ? 'unloading' : M.phase === 'back' ? 'heading home' : 'taking supplies out';
  if (M.kind === 'outpost') return M.phase === 'load' ? 'loading a Drop Outpost kit' : F && F.ph === 'ground' ? 'down: unfolding the Drop Outpost' : M.done ? 'heading home' : 'taking a Drop Outpost out';
  if (M.kind === 'fetch') return M.phase === 'back' ? `bringing ${n} home` : F && F.ph === 'ground' ? `down beside them: ${n} aboard` : 'on its way to fetch them';
  if (M.phase === 'load') return `boarding: ${n} of ${M.n} aboard`;
  if (F && F.ph === 'ground') return u.ramp < 1 ? 'down: lowering its ramp' : `letting its squad out (${n} still aboard)`;
  return `taking ${n} robot${n === 1 ? '' : 's'} out`;
}

/** The extra rows on a submarine's panel: craftRows. */
function subRows(u) {
  const P = craftPad(u), K = SUB.pike;
  return `<div class="kv"><span>Fuel</span><span>fills up in its pen, one Fuel ${SPACE.fill}% of the tank; it burns ${SUB.burn}% a second under way, nothing with its engines off</span></div>` +
    (u.type === 'troopsub' ? `<div class="kv"><span>Seats</span><span>${ferryAboard(u).length} of ${BOTS.troopsub.seats} taken</span></div>` : '') +
    (u.type === 'cargosub' ? `<div class="kv"><span>Hold</span><span>${u.cargo ? sumValues(u.cargo) : 0} of ${BOTS.cargosub.carry} goods</span></div>` : '') +
    (u.type === 'pike' ? `<div class="kv"><span>Torpedoes</span><span class="${u.torp > 0 || u.torp === undefined ? 'ok' : 'bad'}">${u.torp ?? K.tubes} of ${K.tubes}</span></div><div class="kv"><span>Each does</span><span>${K.dome} to a dome's glass, ${K.sub} to a submarine or a building, ${K.bot} to a robot; one every ${K.reload} s, out to ${K.range} tiles</span></div>` : '') +
    `<div class="kv"><span>Base</span><span>${P ? 'the Sub Pen ' + dirText(getE(S.players[u.owner].lander) || P, P) + ' from the Command Base' : 'no Sub Pen'}</span></div>`;
}

/** Can sub u's engines be turned off now (it is under way), or on again? */
function subQuietable(u) { return !!(u.sf && (u.quiet || u.sf.ph === 'go' || u.sf.ph === 'hold')); }
/** A submarine's buttons on its panel (yours): craftButtons. bindCraftButtons wires those a spacecraft has too, bindSubButtons the rest. */
function subButtons(u) {
  const q = `<button class="btn" id="sh-sub-quiet"${subQuietable(u) ? '' : ' disabled'}>${u.quiet ? 'Engines on' : 'Engines off'}</button>`;
  const qHint = `<b>Engines off</b>: under way, it hangs still and burns no Fuel, and after ${SUB.hush} seconds guns and enemy submarines lose it unless they are within ${SUB.near} tiles. It can't fire till they are on again; any order starts them.`;
  if (u.type === 'cargosub') return `<div class="actions"><button class="btn primary" id="sh-sp-post">Set down a Drop Outpost</button>${q}</div><button class="btn" id="sh-sp-home">Call off</button><p class="hint"><b>Set down a Drop Outpost</b> (${costText(BDEFS.dropost.cost)}): tap open floor nobody holds. It also keeps places you switch to <b>Supply by sub</b> stocked by itself. ${qHint}</p>`;
  if (u.type === 'troopsub') { const n = fetchSel().length, seats = BOTS.troopsub.seats; return `<div class="actions"><button class="btn primary" id="sh-sp-sq-w">Land ${seats} Warbots</button><button class="btn" id="sh-sp-sq-k">Land ${seats} Workers</button></div><div class="actions"><button class="btn" id="sh-sp-fetch"${n ? '' : ' disabled'}>Fetch the selected${n ? ` (${Math.min(n, seats)})` : ''}</button>${q}</div><button class="btn" id="sh-sp-home">Call off</button><p class="hint">Then tap where: open floor, never in a sea cave or under a dome. With a mouse, select robots with this Troop Sub and right-click there. ${qHint}</p>`; }
  return `<div class="actions"><button class="btn primary" id="sh-sp-gun">Attack: tap a target</button><button class="btn" id="sh-sp-home">Come home</button></div>${q}<p class="hint">Tap an enemy building, dome or submarine: it fires at nothing else. Tap open floor to hold there, or its Sub Pen to come home. With a mouse, select it and right-click, as for warbots. It heads home by itself to load, refuel and mend. ${qHint}</p>`;
}
/** Turn the engines of your subs `ids` off, or on (`off` false), and say so. */
function subQuietAct(ids, off) {
  act('subQuiet', [ids, off], (n) => {
    sfx(n ? 'order' : 'error');
    toast(!n ? 'Only a submarine under way can turn its engines off.' : off ? `Engines off: ${n === 1 ? 'it hangs' : `${n} hang`} still, and guns lose ${n === 1 ? 'it' : 'them'} in ${SUB.hush} seconds.` : 'Engines on.', n ? 'info' : 'warn');
    if (UI.sheetFor) refreshSheet();
    refreshSelection();
  });
}
function bindSubButtons(u) { if ($('sh-sub-quiet')) $('sh-sub-quiet').onclick = () => { const v = getE(u.id); if (v) subQuietAct([v.id], !v.quiet); }; }
/** The panel's Engines button as the sub is now (refreshSheet). */
function refreshSubButton(u) { const el = $('sh-sub-quiet'); if (!el) return; el.disabled = !subQuietable(u); const t = u.quiet ? 'Engines on' : 'Engines off'; if (el.textContent !== t) el.textContent = t; }
/** The selection bar's Engines button: shown with submarines of yours under way in the selection. */
function refreshSubSel() {
  const el = $('sel-quiet'), us = S.ocean && UI.sel.length ? UI.sel.map(getE).filter((u) => u && !u.dead && u.owner === ME && BOTS[u.type].sub && subQuietable(u)) : [];
  if (!el) return;
  el.hidden = !us.length || !!UI.watch;
  if (!us.length) return;
  const off = us.some((u) => !u.quiet);
  el.textContent = off ? 'Engines off' : 'Engines on'; el.title = off ? `They hang still, burn no Fuel and can't fire; after ${SUB.hush} seconds guns lose them` : 'Under way again';
  el.onclick = () => subQuietAct(us.map((u) => u.id), off);
}

/** A Sub Pen's own section on its panel: its subs (renderPad fills them in). */
function subPenSection() {
  return `<div class="section-label">Submarines <span class="label-note">${SPACE.holds} to a pen</span></div><div id="sh-pad"></div>` +
    `<p class="hint">Order them in its yard below. In here they refuel (it keeps ${SPACE.padFuel} Fuel: Tankers bring it), load torpedoes (an Ammo each: Haulers bring it) and mend. Cargo Subs take goods to the places you switch to <b>Supply by sub</b>; Troop Subs land squads; Pikes attack. Tap one's row to open its panel.</p>`;
}
function subYardText(def) { return `Submarines are built here, a round of parts every ${YARD.work} s (1 Alloy and 1 Chip; a Pike's 2 and 2): ${def.yard.map((k) => `${BOTS[k].plural} ${BOTS[k].parts}`).join(', ')} rounds. Haulers bring the parts. Each one is based in this pen, ${SPACE.holds} to a pen; orders past that wait until there is room.`; }
/** The Supply by sub switch's hint: airSupplyHint. */
function subSupplyHint(b, base) {
  const c = BOTS.cargosub.carry;
  if (!b.airSupply) return `On: a Cargo Sub from your nearest Sub Pen keeps this place stocked (its supply orders, Ammo for its warbots), ${c} goods a run: for a place no road reaches. It switches off by itself once a road from home reaches it.`;
  return !base ? 'Waiting for a Cargo Sub: none is based at a Sub Pen yet (order one in a pen\'s yard).' : `Supplied by Cargo Sub from the Sub Pen ${dirText(b, base)}, ${c} goods a run.` + (S.bots.some((u) => !u.dead && u.owner === b.owner && u.mission && u.mission.to === b.id) ? ' One is on its way.' : '');
}

/** The Army panel's Subs tab (refreshSpaceTab): every pen, and every submarine with its orders. */
function refreshSubTab() {
  const pens = myPads(), subs = S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].sub);
  const sig = JSON.stringify([pens.map((b) => [b.id, b.yard]), subs.map((u) => [u.id, subStatus(u), u.torp, subQuietable(u)])]);
  if (sig === UI.armySig) return;
  UI.armySig = sig;
  const L = getE(S.players[ME].lander), at = (u) => u.inside && craftPad(u) && u.inside === craftPad(u).id && !u.mission;
  let h = '<div class="section-label">Sub Pens</div>';
  for (const b of pens) {
    const ord = b.yard ? Object.keys(b.yard).filter((k) => b.yard[k] > 0).map((k) => `${b.yard[k]} ${b.yard[k] === 1 ? BOTS[k].name : BOTS[k].plural}`) : [];
    h += `<div class="kv army-row"><span>${L ? `${dirText(L, b)} from the Command Base` : 'Sub Pen'}: ${padCraft(b).length} of ${SPACE.holds}${ord.length ? `; ordered ${ord.join(', ')}` : ''}</span><span>${BDEFS.subpen.yard.filter((k) => warOn() || !BOTS[k].war).map((k) => `<button class="btn small" data-act="yard" data-id="${b.id}" data-k="${k}">+ ${BOTS[k].name}</button>`).join('')}<button class="btn small ghost" data-act="showbld" data-id="${b.id}">Open</button></span></div>`;
  }
  const row = (u, btns) => `<div class="kv army-row"><span><b>${BOTS[u.type].name}</b>: ${subStatus(u)}</span><span>${btns}${subQuietable(u) ? `<button class="btn small" data-act="subquiet" data-id="${u.id}">${u.quiet ? 'Engines on' : 'Engines off'}</button>` : ''}<button class="btn small ghost" data-act="showbot" data-id="${u.id}">Show</button></span></div>`;
  const of = (k) => subs.filter((u) => u.type === k), seats = BOTS.troopsub.seats, none = (s) => `<p class="hint">${s}</p>`;
  if (warOn()) {
    const P = of('pike');
    h += `<div class="section-label">Pikes <span class="label-note">${SUB.pike.tubes} torpedoes each</span></div>` + (P.length ? P.map((u) => row(u, `<button class="btn small" data-act="spgun" data-id="${u.id}">Attack</button><button class="btn small" data-act="sphome" data-id="${u.id}">Home</button>`)).join('') + '<div class="army-cmds"><button class="btn ghost" data-act="spselgun">Select all Pikes</button></div>'
      : none('None yet: order one at a Sub Pen (+ Pike above). Its torpedoes crack domes and sink submarines; Torpedo Turrets counter it.'));
  }
  const T = of('troopsub'), C = of('cargosub');
  h += '<div class="section-label">Troop Subs <span class="label-note">squads over the trenches</span></div>' + (T.length ? T.map((u) => row(u, at(u) ? `${warOn() ? `<button class="btn small" data-act="spsquad" data-k="warbot" data-id="${u.id}">${seats} Warbots</button>` : ''}<button class="btn small" data-act="spsquad" data-k="worker" data-id="${u.id}">${seats} Workers</button>` : '')).join('') : none(`None yet: order one at a Sub Pen (+ Troop Sub above). It lands up to ${seats} robots on open floor anywhere.`));
  h += '<div class="section-label">Cargo Subs <span class="label-note">goods and Drop Outposts</span></div>' + (C.length ? C.map((u) => row(u, at(u) ? `<button class="btn small" data-act="sppost" data-id="${u.id}">Drop Outpost</button>` : '')).join('') : none(`None yet: order one at a Sub Pen (+ Cargo Sub above). It keeps the places you switch to Supply by sub stocked, ${BOTS.cargosub.carry} goods a run.`));
  $('ar-body').innerHTML = h;
}

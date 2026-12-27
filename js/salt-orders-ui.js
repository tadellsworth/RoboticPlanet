'use strict';
/*
 * The Salt Mirror, what the player gives orders with (the rules: js/salt.js; how it looks: js/salt-ui.js): Spread Out and
 * Follow Trail for army robots, Break the Crust for robots with guns and Mortar Pits; what the pointer says about the salt;
 * and what a robot's panel says there. All of it goes through the orders in js/orders.js.
 */

/** The pick under way: { kind: 'salt', act: 'spread' | 'follow' | 'break', ids }, or null. */
function saltAim() { const A = S && S.salt && R.mode === 'space' ? UI.spaceAct : null; return A && A.kind === 'salt' ? A : null; }
function startSaltAim(act, ids) { sfx('click'); startSpaceMode('salt', ids[0] || 0, { act, ids: ids.slice() }); }
function saltBanner(err) {
  const A = UI.spaceAct;
  showBanner(err + (A.act === 'spread' ? 'Tap where they go. Each takes a different way, so the salt holds.' : A.act === 'follow' ? 'Tap an <b>enemy trail</b>: they are marked red.'
    : `Tap the <b>salt</b> to break. Robots on that spot are stuck for ${SALT.stuck} seconds.`), null, 'Cancel');
}
function saltAimTap(A, i, j, wx, wy) {
  const no = (why) => { sfx('error'); showSpaceBanner(why); }, done = () => setMode('normal');
  A.at = [wx, wy];
  if (A.act === 'follow') { const k = saltTrailAt(ME, wx, wy); if (k < 0) { no('No enemy trail there.'); return; } saltFollowSend(A.ids, S.salt.tr[k][0], done, no); return; }
  if (!inMap(i, j)) { no('That is outside the map.'); return; }
  if (A.act === 'break') saltBreakSend(A.ids, tIdx(i, j), done, no); else saltSpreadSend(A.ids, i, j, done, no);
}
/** Send the order `name`; `says(n)` is what to tell the player when n robots take it, no(why) when none can. */
function saltSend(name, args, x, y, says, done, no) {
  act(name, args, (r) => {
    if (!r || !r.n) { const why = (r && r.why) || 'They are gone.'; if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    sfx('order'); addFx('ring', x, y, { color: '#bfe8ff' }); toast(says(r.n), 'good');
    if (done) done(); if (UI.sheetFor) refreshSheet();
  });
}
const saltMany = (n) => `${n} robot${n === 1 ? '' : 's'}`;
function saltSpreadSend(ids, i, j, done, no) { saltSend('saltSpread', [ids, i, j], i + 0.5, j + 0.5, (n) => `${saltMany(n)} spread out on the way there.`, done, no); }
function saltFollowSend(ids, t, done, no) { const i = t % S.W, j = (t / S.W) | 0; saltSend('saltFollow', [ids, i, j], i + 0.5, j + 0.5, (n) => `${saltMany(n)} follow${n === 1 ? 's' : ''} the trail.`, done, no); }
function saltBreakSend(ids, t, done, no) { saltSend('saltBreak', [ids, t], (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, () => { const [has, need] = saltShots(ids, t); return has < need ? `Shooting at the salt. It takes ${need} shots, and they have Ammo for ${has}: send more robots.` : `Shooting at the salt. It breaks at ${SALT.hold} weight, and each shot adds ${SALT.shot}.`; }, done, no); }
/** The shots the robots among `ids` have Ammo for (no end of them with a Mortar Pit among them), and how many the salt on tile t still takes. */
function saltShots(ids, t) { return [ids.map(getE).filter((e) => e && !e.dead).reduce((n, e) => n + (e.ent === 'b' ? Infinity : saltGun(e) ? e.ammo ?? botMag(e.type, e.owner) : 0), 0), Math.ceil((SALT.hold - saltLoad(t)) / SALT.shot)]; }

/** The robots of an enemy's that player ME can see on tile t. */
function saltFoesOn(t) { return S.bots.filter((v) => !v.dead && !v.saltT && foes(v.owner, ME) && saltWalks(v) && tIdx(Math.floor(v.x), Math.floor(v.y)) === t && !(v.kh === 1 && seaUnseen(v))).length; }

/** Over everything on the ground: the enemy trails while one is being picked, the spot a shot would break, and how near the ones being shot at are to breaking. */
function saltAimDraw(ctx, ox, oy, z) {
  const A = saltAim(), X = (x) => ox + x * z, Y = (y) => oy + y * z, T = natStill() ? 0 : R.time, W = S.W, P = A ? gemPointer(A) : null;
  const text = (s, x, y, col) => { ctx.font = `700 ${Math.max(12, Math.min(17, z * 0.4))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,16,28,0.88)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); };
  const ring = (x, y, r, col, fill) => { ctx.beginPath(); ctx.arc(X(x), Y(y), r * z, 0, 6.283); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.setLineDash([z * 0.3, z * 0.18]); ctx.lineDashOffset = -T * z * 0.3; ctx.strokeStyle = 'rgba(6,16,28,0.6)'; ctx.lineWidth = Math.max(4, z * 0.11); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * 0.06); ctx.stroke(); ctx.setLineDash([]); };
  const trails = (list, w, col) => { ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, w * z); ctx.beginPath(); for (const q of list) { ctx.moveTo(X(q[3] / 32), Y(q[4] / 32)); ctx.lineTo(X(q[5] / 32), Y(q[6] / 32)); } ctx.stroke(); };
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round';
  // (The mission The Salt Mirror marks what its next goal wants: S.mission.saltMark, a tile and its name.)
  const M = S.mission, mark = M && M.saltMark && !(A && P && dist2(P[0], P[1], (M.saltMark[0] % W) + 0.5, ((M.saltMark[0] / W) | 0) + 0.5) < 9) ? M.saltMark : null; // (not under the pointer's own ring and words)
  if (mark) { const x = (mark[0] % W) + 0.5, y = ((mark[0] / W) | 0) + 0.5; ring(x, y, 0.9, '#38d4ff'); text(mark[1], X(x), Y(y - 1.4), '#c4f2ff'); }
  if (A && A.act === 'follow') {
    const all = S.salt.tr.filter((q) => foes(q[2], ME) && saltOpen(q[0])), k = P ? saltTrailAt(ME, P[0], P[1]) : -1;
    trails(all, 0.5, 'rgba(255,60,60,0.35)'); trails(all, 0.12, 'rgba(255,90,80,0.9)');
    if (k >= 0) { const q = S.salt.tr[k], x = (q[3] + q[5]) / 64, y = (q[4] + q[6]) / 64; ring(x, y, 0.8, '#ffffff'); text(`Made ${saltAgo(q[7])}`, X(x), Y(y - 1.3), '#ffd2cc'); } else if (!all.length) text('No enemy trails now', R.w / 2, R.h * 0.4, '#ffd2cc');
  } else if (A && P && inMap(Math.floor(P[0]), Math.floor(P[1]))) {
    const t = tIdx(Math.floor(P[0]), Math.floor(P[1])), x = (t % W) + 0.5, y = ((t / W) | 0) + 0.5;
    if (A.act === 'spread') { const bad = !walkable(t); ring(x, y, 0.75, bad ? '#ff6b6b' : '#7dffa0', bad ? '' : 'rgba(125,255,160,0.16)'); if (bad) text('They can\'t stand there', X(x), Y(y - 1.2), '#ff9a9a'); } else {
      const pit = getE(A.ids[0]), why = saltBreakWhy(t) || (pit && pit.ent === 'b' ? saltPitWhy(pit, t) : ''), n = why ? 0 : saltFoesOn(t);
      ring(x, y, 0.75, why ? '#ff6b6b' : '#ffb46a', why ? '' : 'rgba(255,170,90,0.2)');
      text(why ? why.replace(/\.$/, '') : n ? `${n} enemy robot${n === 1 ? '' : 's'} on it` : 'Break it here', X(x), Y(y - 1.2), why ? '#ff9a9a' : '#ffe3c0');
    }
  }
  // How near the spots your robots and Mortar Pits shoot at are to breaking.
  const aims = new Set(); for (const u of S.bots) if (!u.dead && u.task && u.task.type === 'tideburn' && u.task.salt !== undefined && u.owner === ME) aims.add(u.task.salt);
  for (const b of S.buildings) if (!b.dead && b.owner === ME && b.iceT !== undefined) aims.add(b.iceT);
  for (const t of aims) if (!saltBreakWhy(t)) { const w = 1.3 * z, h = Math.max(5, z * 0.13), u = X((t % W) + 0.5) - w / 2, v = Y(((t / W) | 0) + 1.15); ctx.fillStyle = 'rgba(232,244,250,0.8)'; ctx.fillRect(u - 2, v - 2, w + 4, h + 4); ctx.fillStyle = 'rgb(8,18,30)'; ctx.fillRect(u - 1, v - 1, w + 2, h + 2); ctx.fillStyle = '#ffb46a'; ctx.fillRect(u, v, w * clamp(saltLoad(t) / SALT.hold, 0, 1), h); }
  const pit = R.selected ? getE(R.selected) : null;
  if (pit && !pit.dead && pit.ent === 'b' && pit.owner === ME && pit.iceT !== undefined) { const m = bCentre(pit); ctx.strokeStyle = 'rgba(255,180,106,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(X(m.x), Y(m.y)); ctx.lineTo(X((pit.iceT % W) + 0.5), Y(((pit.iceT / W) | 0) + 0.5)); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
/** How long ago the game's time t was, in words. */
function saltAgo(t) { const s = Math.max(1, Math.round(S.time - t)); return s < 60 ? `${s} second${s === 1 ? '' : 's'} ago` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ago`; }

/* ------------------------------------------------------------------ the selection */

/** Your robots among `ids` that Spread Out and Follow Trail are for (army robots that walk), and those that can break the crust. */
function saltArmy(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.ent !== 'b' && isArmy(u) && saltWalks(u); }); }
function saltGuns(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.ent !== 'b' && saltGun(u); }); }
/** The selection bar's Spread Out, Follow Trail and Break the Crust. */
function refreshSaltSel() {
  const spread = $('sel-spread'), follow = $('sel-trail'), crust = $('sel-crust'); if (!spread || !follow || !crust) return;
  const on = S.salt && !UI.watch, a = on ? saltArmy(UI.sel) : [], b = on ? saltGuns(UI.sel) : [];
  spread.hidden = follow.hidden = !a.length; crust.hidden = !b.length; if (!on) return;
  const w = a.reduce((n, id) => n + saltWeight(getE(id)), 0);
  spread.title = `Each takes a different way there. One spot holds ${SALT.hold} weight; these robots weigh ${w}`; follow.title = 'They follow an enemy trail to the robot that made it'; crust.title = `They shoot the salt until it breaks: robots on it are stuck for ${SALT.stuck} seconds`;
  spread.onclick = () => startSaltAim('spread', a); follow.onclick = () => startSaltAim('follow', a); crust.onclick = () => startSaltAim('break', b);
}
/** What robot u is doing on the salt, for its panel and the mouse's card ('' if nothing special). */
function saltActivity(u, t) {
  if (u.saltT) return `Stuck in the broken salt: ${Math.max(1, Math.ceil(u.saltT - S.time))} seconds`;
  if (!t || u.owner !== ME) return '';
  if (t.type === 'tideburn' && t.salt !== undefined) return 'Breaking the crust';
  if (t.rally && S.salt.hunts.some((h) => h.r === t.rally)) return 'Following a trail';
  return u.wide && u.wide === saltErrand(u) && u.moved ? 'Spreading out' : '';
}

/* ------------------------------------------------------------------ panels */

/** The Salt part of a robot's panel. */
function saltBotSection(u) {
  if (!saltWalks(u) && !u.inside) return '';
  const a = isArmy(u), b = saltGun(u);
  return `<div class="section-label">Salt</div>${a || b ? `<div class="btn-row">${a ? '<button class="btn" id="sh-spread">Spread Out</button><button class="btn" id="sh-trail">Follow Trail</button>' : ''}${b ? '<button class="btn" id="sh-crust">Break the Crust</button>' : ''}</div>` : ''}`
    + `<div class="kv"><span>Weight</span><span>${saltWeight(u)} (one spot holds ${SALT.hold})</span></div><div class="kv"><span>Hidden from enemies</span><span id="sh-salt-hid"></span></div>`;
}
function bindSaltBot(u) {
  const ids = (f) => { const l = f(UI.sel); return l.includes(u.id) ? l : [u.id]; }, on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('sh-spread', () => startSaltAim('spread', ids(saltArmy))); on('sh-trail', () => startSaltAim('follow', ids(saltArmy))); on('sh-crust', () => startSaltAim('break', ids(saltGuns)));
}
function refreshSaltBot(u) { const el = $('sh-salt-hid'); if (!el) return; const says = u.inside ? 'Yes: it is inside' : u.kh === 1 ? `Yes: none within ${SALT.sight} tiles` : `No: one is within ${SALT.sight} tiles`; if (el.textContent !== says) el.textContent = says; }
/** The Salt part of a Mortar Pit's panel. */
function saltPitSection() { return '<div class="section-label">Salt</div><div class="btn-row"><button class="btn" id="sh-crust">Break the Crust</button><button class="btn ghost" id="sh-crust-stop">Stop</button></div><p class="hint" id="sh-crust-hint"></p>'; }
function bindSaltPit(b) {
  if (!$('sh-crust-stop')) return;
  $('sh-crust').onclick = () => startSaltAim('break', [b.id]);
  $('sh-crust-stop').onclick = () => act('focus', [[b.id], 0], () => { sfx('click'); refreshSheet(); });
}
function refreshSaltPit(b) {
  const el = $('sh-crust-hint'); if (!el) return;
  const on = b.iceT !== undefined, says = on ? 'Shooting at the salt: it fires at nothing else until that breaks.' : `Two shells break a spot. Reach ${BDEFS.mortar.minRange} to ${Math.round((BDEFS.mortar.range + auraRange(b)) * 10) / 10} tiles.`;
  $('sh-crust-stop').disabled = !on; if (el.textContent !== says) el.textContent = says;
}

/** What the pointer rests on, for the hover text: [key, name, a few words], or null. */
function saltTip(i, j, wx, wy) {
  const t = tIdx(i, j), G = S.salt;
  if (G.hole[t] !== undefined) { const s = Math.max(1, Math.ceil(G.hole[t] - S.time)); return ['hole' + t, 'Broken salt', `Robots go around it. It closes in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]; }
  if (G.firm[t] === 2) return ['brine', 'Deep brine', 'Robots can\'t cross it, and nothing can be built on it'];
  if (!saltOpen(t)) return null;
  let q = null, bd = 0.3; for (const v of G.tr) { const d = dist2((v[3] + v[5]) / 64, (v[4] + v[6]) / 64, wx, wy); if (d < bd && saltOpen(v[0])) { bd = d; q = v; } }
  if (q) return ['trail' + q[2], q[2] === ME ? 'Your trail' : foes(q[2], ME) ? 'Enemy trail' : 'Ally\'s trail', `Made ${saltAgo(q[7])}`];
  if (!saltThin(t)) return ['thick', 'Thick salt', 'It never breaks'];
  const has = Math.round(saltLoad(t)); return saltCracked(t) ? ['crack' + t, 'Cracked salt', `It breaks under ${Math.max(1, Math.ceil(SALT.hold - saltLoad(t)))} more weight`] : ['crust', 'Salt crust', `One spot holds ${SALT.hold} weight${has ? `. On this one: ${has}` : ''}`];
}

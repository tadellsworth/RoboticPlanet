'use strict';
/*
 * The Geode, what the player gives orders with (the rules: js/geode.js; how it looks: js/geode-ui.js): Turn Crystal for
 * Workers and Warbots, with a ring of eight arrows and a dashed line that shows where the light will go; Shoot Crystal for
 * robots with guns and Mortar Pits; and the panel of a big crystal and of an orange heap. All of it goes through the
 * orders in js/orders.js.
 */

/** The pick under way: { kind: 'gem', act: 'turn' | 'shoot', ids, k (the crystal to turn, once picked) }, or null. */
function gemAim() { const A = S && S.geode && R.mode === 'space' ? UI.spaceAct : null; return A && A.kind === 'gem' ? A : null; }
/** Pick a crystal for those robots or Mortar Pits; no ids to turn one: the nearest free Worker goes. (k: that one is picked already.) */
function startGemAim(act, ids, k) { sfx('click'); startSpaceMode('gem', ids[0] || 0, { act, ids: ids.slice(), k }); }
function gemBanner(err) {
  const A = UI.spaceAct;
  showBanner(err + (A.act === 'shoot' ? 'Tap the <b>crystal</b> or <b>orange heap</b> to blow up.' : A.k === undefined ? 'Tap the <b>big crystal</b> to turn.'
    : `Tap one of the <b>arrows</b>. The dashed line shows where the light will go.${gemHeart(A.k) ? ' The Heart\'s light burns everything in it, yours too.' : ''}`), null, 'Cancel');
}
function gemHeart(k) { return !!S.geode.gems[k] && S.geode.gems[k][3] === 'heart'; }
/** The big crystal (c < 100) or orange heap (c = h + 100) at (wx, wy), or -1. */
function gemNear(wx, wy, more = 0.35) {
  const G = S.geode; let best = -1, bd = Infinity;
  const at = (c, x, y, r, up) => { const d = Math.min(dist2(wx, wy, x, y), dist2(wx, wy, x, y - up)); if (d < bd && d < sq(r + more)) { bd = d; best = c; } };
  G.gems.forEach(([x, y, , kind], k) => at(k, x, y, GEODE.foot[kind], kind === 'heart' ? 1.4 : 0.5));
  G.burst.forEach(([x, y], h) => { if (!G.open[h]) at(h + 100, x, y, GEODE.foot.heap, 0.6); });
  return best;
}
function gemPointer(A) { if (R.mouse) { const w = screenToWorld(R.mouse.x, R.mouse.y); return [w.x, w.y]; } return A && A.at ? A.at : null; }
/** The way from crystal k toward (x, y), an eighth of a turn (0 right, then clockwise); -1: the Heart upright, or too close to say. */
function gemWay(k, x, y) { const [u, v] = S.geode.gems[k], d = dist2(x, y, u, v); return d < sq(gemHeart(k) ? 1.1 : 0.55) ? -1 : ((Math.round(Math.atan2(y - v, x - u) * 4 / Math.PI) % 8) + 8) % 8; }

function gemAimTap(A, i, j, wx, wy) {
  const no = (why) => { sfx('error'); showSpaceBanner(why); };
  A.at = [wx, wy];
  if (A.act === 'shoot') {
    const c = gemNear(wx, wy);
    if (c < 0) { no('No crystal there.'); return; }
    gemShootSend(A.ids, c, () => setMode('normal'), no);
    return;
  }
  if (A.k === undefined) {
    const c = gemNear(wx, wy), why = c < 0 ? 'No big crystal there.' : c >= 100 ? 'An orange heap can\'t be turned. Shoot it to blow it up.' : gemTurnWhy(c, S.geode.a[c] === 0 ? 1 : 0);
    if (why) { no(why); return; }
    sfx('click'); A.k = c; showSpaceBanner();
    return;
  }
  const a = gemWay(A.k, wx, wy);
  if (a < 0 && !(gemHeart(A.k) && S.geode.a[A.k] >= 0)) { no('Tap one of the arrows.'); return; }
  gemTurnSend(A.ids, A.k, a, () => setMode('normal'), no);
}
/** Robots `ids` (none: a free Worker) turn crystal k the way a. */
function gemTurnSend(ids, k, a, done, no) {
  act('gemTurn', [ids, k, a], (r) => {
    if (!r || !r.n) { const why = (r && r.why) || 'They are gone.'; if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    sfx('order'); addFx('ring', S.geode.gems[k][0], S.geode.gems[k][1], { color: '#ffd678' });
    toast(`A ${ids.length && ids.map(getE).some((u) => u && u.type === 'warbot') ? 'Warbot' : 'Worker'} goes to turn ${gemHeart(k) ? 'the Heart' : 'the crystal'}: ${gemHeart(k) ? GEODE.heart : GEODE.turn} seconds.`, 'good');
    if (done) done(); if (UI.sheetFor) refreshSheet();
  });
}
/** Robots with guns and Mortar Pits `ids` blow up c. */
function gemShootSend(ids, c, done, no) {
  act('gemShoot', [ids, c], (r) => {
    if (!r || !r.n) { const why = (r && r.why) || 'They are gone.'; if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    const [x, y] = gemPlace(c); sfx('order'); addFx('ring', x, y, { color: '#ff8a5a' });
    toast(`Shooting the ${c >= 100 ? 'orange heap' : 'crystal'}. Its blast reaches ${GEODE.reach} tiles.`, 'good'); if (done) done(); if (UI.sheetFor) refreshSheet();
  });
}

/** Over the light: the ring of arrows and the dashed line while a crystal is being turned, what a shot would blow up, and how far your robots have got. */
function gemAimDraw(ctx, ox, oy, z) {
  const G = S.geode, A = gemAim(), T = natStill() ? 0 : R.time, X = (x) => ox + x * z, Y = (y) => oy + y * z;
  const text = (s, x, y, col) => { ctx.font = `700 ${Math.max(12, Math.min(17, z * 0.4))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(12,6,18,0.88)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); };
  const ring = (x, y, r, col, fill) => { ctx.beginPath(); ctx.arc(X(x), Y(y), r * z, 0, 6.283); if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * 0.06); ctx.setLineDash([z * 0.3, z * 0.18]); ctx.lineDashOffset = -T * z * 0.3; ctx.stroke(); ctx.setLineDash([]); };
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round';
  // (The mission The Geode marks what its next goal wants: S.mission.gemMark.)
  const M = S.mission, mark = M && M.gemMark !== undefined && !A ? M.gemMark : -1;
  if (mark >= 0 && (mark < 100 ? !G.gone[mark] : !G.open[mark - 100])) { const [x, y, r] = gemPlace(mark); ring(x, y - 0.3, r + 0.5, '#38d4ff'); text(mark < 100 ? 'Marked crystal' : 'Marked heap', X(x), Y(y - r - 1.3), '#c4f2ff'); }
  if (A) {
    const P = gemPointer(A);
    if (A.act === 'turn' && A.k !== undefined && G.gems[A.k] && !G.gone[A.k]) gemRing(ctx, A.k, P ? gemWay(A.k, P[0], P[1]) : -2, X, Y, z, T, text);
    else {
      if (A.act === 'turn') G.gems.forEach(([x, y, , kind], k) => { if ((kind === 'turn' || kind === 'heart') && !G.gone[k]) ring(x, y - 0.2, GEODE.foot[kind] + 0.35, 'rgba(255,214,120,0.8)'); });
      const c = P ? gemNear(P[0], P[1]) : -1;
      if (c >= 0) {
        const [x, y, r] = gemPlace(c), pit = A.act === 'shoot' ? getE(A.ids[0]) : null, why = A.act === 'turn' ? (c >= 100 ? 'It can\'t be turned' : gemTurnWhy(c, G.a[c] === 0 ? 1 : 0)) : !gemBreaks(c) ? (gemHeart(c) ? 'The Heart can\'t be broken' : 'It can\'t be broken') : pit && pit.ent === 'b' ? gemPitWhy(pit, c) : '';
        ring(x, y, A.act === 'shoot' && !why ? GEODE.reach + r : r + 0.4, why ? '#ff6b6b' : A.act === 'shoot' ? '#ff8a5a' : '#ffd678', why ? '' : A.act === 'shoot' ? 'rgba(255,120,60,0.14)' : 'rgba(255,214,120,0.12)');
        text(why || (A.act === 'shoot' ? `Blast: ${GEODE.hurt} damage in the ring` : gemHeart(c) ? 'The Heart' : 'Turn this one'), X(x), Y(y - r - 0.9), why ? '#ff9a9a' : '#fff0c8');
      }
    }
  }
  // How far your robots have got with a crystal, how long one takes to grow back, and what a picked Mortar Pit shoots at.
  const bar = (x, y, k, col) => { const w = 1.7 * z, h = Math.max(5, z * 0.13), u = X(x) - w / 2, v = Y(y); ctx.fillStyle = 'rgba(232,222,246,0.75)'; ctx.fillRect(u - 2, v - 2, w + 4, h + 4); ctx.fillStyle = 'rgb(18,10,26)'; ctx.fillRect(u - 1, v - 1, w + 2, h + 2); ctx.fillStyle = col; ctx.fillRect(u, v, w * clamp(k, 0, 1), h); };
  for (const u of S.bots) { const q = u.task; if (u.dead || !q || q.type !== 'tideburn' || q.gem !== 'turn' || !q.on || !(u.owner === ME || UI.watch || (gemHeart(q.k) || gemHome(q.k) === ME))) continue; const [x, y, , kind] = G.gems[q.k]; bar(x, y + GEODE.foot[kind] + 0.35, q.prog / (kind === 'heart' ? GEODE.heart : GEODE.turn), foes(u.owner, ME) ? '#ff6b5a' : '#ffd678'); }
  if (z >= 18) G.gems.forEach(([x, y], k) => { if (!G.gone[k] && G.hp[k] < GEODE.gemhp) bar(x, y + 1.4, G.hp[k] / GEODE.gemhp, '#ff8a5a'); });
  if (z >= 18) G.burst.forEach(([x, y], h) => { if (!G.open[h] && G.hhp[h] < GEODE.heaphp) bar(x, y + 1.25, G.hhp[h] / GEODE.heaphp, '#ff8a5a'); });
  const pit = R.selected ? getE(R.selected) : null, c = pit && !pit.dead && pit.owner === ME && pit.ent === 'b' ? pit.iceT : undefined;
  if (c !== undefined && gemBreaks(c)) { const m = bCentre(pit), [x, y] = gemPlace(c); ctx.strokeStyle = 'rgba(255,150,90,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(X(m.x), Y(m.y)); ctx.lineTo(X(x), Y(y)); ctx.stroke(); ctx.setLineDash([]); }
  ctx.restore();
}
/** The light there would be with crystal k pointing the way a: its beams (L) and how many cracks' light each tile would have (num); kept till something changes. */
const GEM_WOULD = { key: '' };
function gemWould(k, a) {
  const key = [k, a, S.geode.n, gem().rv].join(); if (GEM_WOULD.key === key && GEM_WOULD.of === S.geode) return GEM_WOULD;
  GEM_WOULD.L = gemLight(k, a); GEM_WOULD.num = gemSpread(GEM_WOULD.L).map(gemCount); GEM_WOULD.of = S.geode; GEM_WOULD.key = key; return GEM_WOULD;
}
/** The ring round crystal k: eight arrows, the one picked bright (a; -1: upright, the Heart's), and the dashed line its light would take from there on. */
function gemRing(ctx, k, a, X, Y, z, T, text) {
  const [x, y, , kind] = S.geode.gems[k], heart = kind === 'heart', r = heart ? 3.7 : 2.15, now = S.geode.a[k], sel = a === now || (a === -1 && !heart) ? -2 : a;
  if (sel >= 0) {
    // (All the light there would be, turned that way: what would burn in red, and the line from this crystal on.)
    const { L, num } = gemWould(k, sel), from = new Set([k]); let more = true;
    ctx.fillStyle = 'rgba(255,72,40,0.34)'; for (let t = 0; t < num.length; t++) if (num[t] > 1) ctx.fillRect(X(t % S.W), Y((t / S.W) | 0), z + 0.5, z + 0.5);
    while (more) { more = false; for (const b of L) if (from.has(b.from) && b.to >= 0 && !from.has(b.to)) { from.add(b.to); more = true; } }
    const mine = L.filter((b) => from.has(b.from) && !(b.from !== k && S.geode.gems[b.from][3] === 'src'));
    if (!mine.length) { const [c, s] = GEM_WAY[sel]; mine.push({ x, y, x1: x + c * 3, y1: y + s * 3, on: 0, dark: 1 }); }
    for (const [w, col] of [[0.2, 'rgba(30,14,8,0.7)'], [0.1, '#ffd678']]) { ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * w); ctx.setLineDash([z * 0.34, z * 0.26]); ctx.lineDashOffset = -T * z * 0.8; for (const b of mine) { ctx.beginPath(); ctx.moveTo(X(b.x), Y(b.y - 0.2)); ctx.lineTo(X(b.x1), Y(b.y1 - 0.2)); ctx.stroke(); } }
    ctx.setLineDash([]);
    if (mine[0].dark) text('No light reaches this crystal now', X(x), Y(y - r - 1), '#ffb0a0');
    else { const own = S.buildings.filter((b) => !b.dead && b.owner === ME && b.type !== 'lander' && gemTilesOf(b).some((t) => num[t] > 1)).length; if (own) text(`Burns ${own} building${own === 1 ? '' : 's'} of yours`, X(x), Y(y - r - 1), '#ff9a8a'); }
  }
  for (let n = 0; n < 8; n++) {
    const w = n * 0.7853982, on = n === sel, was = n === now, s = (on ? 0.42 : was ? 0.2 : 0.29) * z; ctx.save(); ctx.translate(X(x + Math.cos(w) * r), Y(y - 0.2 + Math.sin(w) * r)); ctx.rotate(w);
    ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.8); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(-s * 0.7, s * 0.8); ctx.closePath(); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(20,10,28,0.85)'; ctx.lineWidth = Math.max(3, z * 0.1); ctx.stroke(); ctx.fillStyle = on ? '#ffd678' : was ? 'rgba(255,214,120,0.6)' : 'rgba(255,255,255,0.92)'; ctx.fill(); ctx.restore();
  }
  if (heart && now >= 0) { ctx.beginPath(); ctx.arc(X(x), Y(y), 0.7 * z, 0, 6.283); ctx.fillStyle = sel === -1 ? 'rgba(255,214,120,0.95)' : 'rgba(255,255,255,0.8)'; ctx.fill(); ctx.strokeStyle = 'rgba(20,10,28,0.85)'; ctx.lineWidth = 3; ctx.stroke(); text('Roof', X(x), Y(y), '#fff'); }
}

/** The tiles building b stands on. */
function gemTilesOf(b) { const F = BDEFS[b.type].foot || 1, out = []; for (let j = b.y - F; j <= b.y + F; j++) for (let i = b.x - F; i <= b.x + F; i++) if (inMap(i, j) && S.bAt[tIdx(i, j)] === b.id) out.push(tIdx(i, j)); return out; }

/* ------------------------------------------------------------------ the selection, and right-clicks */

/** Your robots among `ids` that can turn a crystal (Workers, Warbots), and those that can shoot one. */
function gemTurners(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.ent !== 'b' && gemHands(u); }); }
function gemShooters(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.ent !== 'b' && gemGun(u); }); }
/** The selection bar's Turn Crystal and Shoot Crystal. */
function refreshGemSel() {
  const turn = $('sel-turn'), shoot = $('sel-shoot'); if (!turn || !shoot) return;
  const on = S.geode && !UI.watch, a = on ? gemTurners(UI.sel) : [], b = on ? gemShooters(UI.sel) : [];
  turn.hidden = !a.length; shoot.hidden = !b.length;
  turn.onclick = () => startGemAim('turn', a); shoot.onclick = () => startGemAim('shoot', b);
}
/** A right-click on a crystal with robots `ids`: on a heap those with guns shoot it, on one that turns the arrows come up for its Workers or Warbots. True when the click was for that. */
function gemCommand(ids, i, j, wx, wy, done) {
  if (!inMap(i, j)) return false;
  const c = gemNear(wx, wy, 0); if (c < 0) return false;
  if (c >= 100) { const g = gemShooters(ids); if (!g.length) { sfx('error'); toast('Only robots with guns can blow up the orange heap.', 'warn'); return true; } gemShootSend(g, c, done); return true; }
  const why = gemTurnWhy(c, S.geode.a[c] === 0 ? 1 : 0); if (why) { sfx('error'); toast(why, 'warn'); return true; }
  const h = gemTurners(ids); if (!h.length) { sfx('error'); toast('Only Workers and Warbots can turn a crystal.', 'warn'); return true; }
  startGemAim('turn', h, c);
  return true;
}
/** What robot u is doing with the crystals, for its panel and the mouse's card ('' if nothing). */
function gemActivity(u, t) {
  if (!t) return '';
  if (t.type === 'tideburn' && t.gem === 'turn') { const n = gemHeart(t.k) ? 'the Heart' : 'a crystal'; return t.on ? `Turning ${n}: ${Math.max(1, Math.ceil((gemHeart(t.k) ? GEODE.heart : GEODE.turn) - t.prog))} seconds` : `Going to turn ${n}`; }
  if (t.type === 'tideburn' && t.gem === 'shoot') return t.c >= 100 ? 'Shooting an orange heap' : 'Shooting a crystal';
  if (t.type === 'flee' && t.gem) return 'Getting out of burning light';
  return '';
}

/* ------------------------------------------------------------------ panels */

/** The Crystals part of a robot's panel: Turn Crystal, Shoot Crystal. */
function gemBotSection(u) {
  const a = gemHands(u), b = gemGun(u); if (!a && !b) return '';
  return `<div class="section-label">Crystals</div><div class="btn-row">${a ? '<button class="btn" id="sh-turn">Turn Crystal</button>' : ''}${b ? '<button class="btn" id="sh-gem">Shoot Crystal</button>' : ''}</div>`
    + (a ? `<p class="hint">Turning takes ${GEODE.turn} seconds, the Heart ${GEODE.heart}.</p>` : '');
}
function bindGemBot(u) {
  const ids = (f) => { const l = f(UI.sel); return l.includes(u.id) ? l : [u.id]; };
  if ($('sh-turn')) $('sh-turn').onclick = () => startGemAim('turn', ids(gemTurners));
  if ($('sh-gem')) $('sh-gem').onclick = () => startGemAim('shoot', ids(gemShooters));
}
/** The Crystals part of a Mortar Pit's panel. */
function gemPitSection() { return '<div class="section-label">Crystals</div><div class="btn-row"><button class="btn" id="sh-gem">Shoot Crystal</button><button class="btn ghost" id="sh-gem-stop">Stop</button></div><p class="hint" id="sh-gem-hint"></p>'; }
function bindGemPit(b) {
  if (!$('sh-gem')) return;
  $('sh-gem').onclick = () => startGemAim('shoot', [b.id]);
  $('sh-gem-stop').onclick = () => act('focus', [[b.id], 0], () => { sfx('click'); refreshSheet(); });
}
function refreshGemPit(b) {
  const el = $('sh-gem-hint'); if (!el) return;
  const on = b.iceT !== undefined, says = on ? 'Shooting a crystal. It fires at nothing else until the crystal blows up.' : `Reach ${BDEFS.mortar.minRange} to ${Math.round((BDEFS.mortar.range + auraRange(b)) * 10) / 10} tiles.`;
  $('sh-gem-stop').disabled = !on; if (el.textContent !== says) el.textContent = says;
}
/** What a building's panel says about the light on it ('' if none): [text, 'good' | 'bad']. */
function gemLitText(b) {
  if (b.dead || b.type === 'lander') return null;
  const n = gemOn(b); return n > 1 ? [`Two beams burn it: ${GEODE.burn} damage a second`, 'bad'] : n && gemUses(b.type) ? [BDEFS[b.type].turret || BDEFS[b.type].mortar ? `In a beam: shoots ${GEODE.speed} times as fast` : `In a beam: works ${GEODE.speed} times as fast`, 'good'] : null;
}
/** Does a beam do building `type` any good? */
function gemUses(type) { return gemWorks(type) || !!(BDEFS[type].turret || BDEFS[type].mortar || BDEFS[type].range); }

/** What a click on open ground at (wx, wy) finds: a big crystal or an orange heap. True if a panel opened. */
function gemTapped(i, j, wx, wy) {
  if (!inMap(i, j)) return false;
  const c = gemNear(wx, wy, 0); if (c < 0) return false;
  sfx('click'); openGemSheet(c);
  return true;
}
/** The panel of c (crystal k, or heap h + 100). */
function openGemSheet(c) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0;
  const G = S.geode, kind = c >= 100 ? 'heap' : G.gems[c][3], turns = kind === 'turn' || kind === 'heart';
  openSheet('gem', c + 1, `<div class="sheet-title"><div><h3>${{ heap: 'Orange heap', turn: 'Big crystal', heart: 'The Heart', src: 'Roof crystal', wall: 'Wall crystal' }[kind]}</h3></div></div>
    <p class="desc">${{ heap: `Shoot it and it blows up: ${GEODE.hurt} damage within ${GEODE.reach} tiles. It leaves a gap that robots and light can pass.`,
    turn: 'It sends the light where it points. A Worker or a Warbot of any side can turn it.',
    heart: 'Two beams reach it, so whatever it points at burns. Any Worker or Warbot can turn it. It can\'t be broken.',
    src: 'Daylight falls on it from the roof, and it sends out a beam. It can\'t be turned or broken.', wall: 'It sends the light on. It can\'t be turned or broken.' }[kind]}</p>
    <div class="status" id="sh-status"></div><div id="sh-dyn"></div>
    <div class="actions">${turns ? '<button class="btn" id="gm-turn">Turn Crystal</button>' : ''}${kind === 'heart' ? '<button class="btn" id="gm-roof">Point at the Roof</button>' : ''}${kind === 'turn' || kind === 'heap' ? '<button class="btn" id="gm-shoot">Shoot Crystal</button>' : ''}</div><p class="hint" id="gm-hint"></p>`);
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('gm-turn', () => startGemAim('turn', gemTurners(UI.sel), c)); on('gm-roof', () => gemTurnSend(gemTurners(UI.sel), c, -1)); on('gm-shoot', () => gemShootSend(gemGuns(c), c));
  refreshSheet();
}
/** What the panel of c sends to shoot it: the robots with guns selected, else your Mortar Pits that reach it, else the nearest robots with guns, as many as its health takes with the Ammo they carry (eight at most). */
function gemGuns(c) {
  const sel = gemShooters(UI.sel); if (sel.length) return sel;
  const pits = S.buildings.filter((b) => !b.dead && b.owner === ME && b.built && BDEFS[b.type].mortar && !gemPitWhy(b, c)).map((b) => b.id); if (pits.length) return pits;
  const [x, y] = gemPlace(c), all = orderable(ME, S.bots.filter((u) => !u.dead && u.owner === ME && gemGun(u)).map((u) => u.id)).sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y) || a.id - b.id), out = [];
  for (let left = c >= 100 ? S.geode.hhp[c - 100] : S.geode.hp[c]; left > 0 && out.length < 8 && out.length < all.length;) { const u = all[out.length]; out.push(u.id); left -= WARBOT_HIT.building * gunBld(u) * (botTank(u.type, ME) ? 10 : u.ammo || 0); }
  return out;
}
function refreshGemSheet(id) {
  const G = S.geode, c = id - 1; if (!G) { closeSheet(); return; }
  const row = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, off = (q, v) => { if ($(q)) $(q).disabled = v; }, hint = (s) => { if ($('gm-hint').textContent !== s) $('gm-hint').textContent = s; };
  if (c >= 100) { if (G.open[c - 100]) { closeSheet(); return; } }
  const kind = c >= 100 ? 'heap' : G.gems[c][3], gone = c < 100 && G.gone[c], none = !gemGuns(c).length, at = S.bots.find((u) => !u.dead && u.task && u.task.type === 'tideburn' && u.task.gem === 'turn' && u.task.k === c && u.task.on);
  $('sh-status').textContent = gone ? `Growing back: ${Math.max(1, Math.ceil(GEODE.grow - (S.time - gone)))} seconds` : at ? `${at.owner === ME ? 'Your' : foes(at.owner, ME) ? 'An enemy' : 'An ally\'s'} ${BOTS[at.type].name} is turning it: ${Math.max(1, Math.ceil((kind === 'heart' ? GEODE.heart : GEODE.turn) - at.task.prog))} seconds` : '';
  const D = gem(), lit = c < 100 ? D.beams.filter((b) => b.from === c || b.to === c).reduce((n, b) => Math.max(n, gemCount(b.on)), 0) : 0;
  liveHtml($('sh-dyn'), (kind === 'heap' ? row('Health', `${Math.ceil(G.hhp[c - 100])} / ${GEODE.heaphp}`) : kind === 'turn' && !gone ? row('Health', `${Math.ceil(G.hp[c])} / ${GEODE.gemhp}`) : '')
    + (c < 100 && !gone ? row('Light', kind === 'heart' ? (lit ? (G.a[c] < 0 ? 'Points at the roof' : 'Burns what it points at') : 'None') : lit > 1 ? 'Two beams: it burns' : lit ? 'One beam' : 'None') : '') + (kind === 'turn' || kind === 'heart' ? row('Turning it', `${kind === 'heart' ? GEODE.heart : GEODE.turn} seconds`) : ''));
  off('gm-turn', !!gone); off('gm-roof', G.a[c] < 0); off('gm-shoot', !!gone || none);
  hint(($('gm-turn') && !gone && !gemTurners(UI.sel).length ? 'The nearest free Worker goes.' : '') + ($('gm-shoot') && none && !gone ? ' You have no Warbot or Mortar Pit to shoot it.' : ''));
}
/** What the pointer rests on, for the hover text: [key, name, a few words], or null. */
function gemTip(i, j, wx, wy) {
  const G = S.geode, c = gemNear(wx, wy, 0), n = gem().num[tIdx(i, j)];
  if (c >= 100) return ['heap' + c, 'Orange heap', 'Shoot it and it blows up'];
  if (c >= 0) { const k = G.gems[c][3]; return G.gone[c] ? ['gem' + c, 'Broken crystal', `Grows back in ${Math.max(1, Math.ceil(GEODE.grow - (S.time - G.gone[c])))} seconds`] : ['gem' + c, { turn: 'Big crystal', heart: 'The Heart', src: 'Roof crystal', wall: 'Wall crystal' }[k], k === 'turn' || k === 'heart' ? 'A Worker or Warbot can turn it' : 'It can\'t be turned']; }
  if (S.terrain[tIdx(i, j)] === T_ROCK) return null;
  return n > 1 ? ['burn', 'Two beams', `Everything here takes ${GEODE.burn} damage a second`] : n ? ['beam', 'Beam of light', `Buildings here work ${GEODE.speed} times as fast, and robots recharge`] : null;
}

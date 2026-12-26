'use strict';
/*
 * The Giant Forest, what the player gives orders with (the rules: js/forest.js; how it looks: js/forest-ui.js): Cut Tree
 * and Burn Tree for Torches, Shoot a Tree Down for Mortar Pits, the panel of a tree and of a fallen trunk, and the marked
 * strip that shows where a tree will fall while its way is being picked. All of it goes through the orders in js/orders.js.
 */

/** The pick under way: { kind: 'wood', act: 'cut' | 'burn' | 'shoot', ids, k (the tree, once picked) }, or null. */
function woodAim() { const A = S && S.forest && R.mode === 'space' ? UI.spaceAct : null; return A && A.kind === 'wood' ? A : null; }
/** Pick a tree for those robots or Mortar Pits (k: that one is picked already). */
function startWoodAim(act, ids, k) {
  if (!ids.length) return;
  sfx('click');
  startSpaceMode('wood', ids[0], { act, ids: ids.slice(), k });
}
function woodBanner(err) {
  const A = UI.spaceAct;
  showBanner(err + (A.act === 'cut' ? (A.k === undefined ? 'Tap the <b>tree</b> to cut down, or a <b>fallen trunk</b> to cut a gap in it.' : 'Point the way the tree <b>falls</b>, then tap. It crushes what is in the marked strip.')
    : A.act === 'burn' ? 'Tap the <b>tree</b> to set on fire. The fire spreads to every tree that touches it.' : 'Tap the <b>tree</b> to shoot down. It falls away from the Mortar Pit.'), null, 'Cancel');
}
/** The tree whose trunk or treetop is at (wx, wy), standing ones only: the nearest trunk; -1 if none. */
function woodTreeAt(wx, wy, far = 0.8) {
  const F = S.forest; let best = -1, bd = Infinity;
  F.trees.forEach(([x, y, r], k) => { if (F.st[k] === 2) return; const d = Math.min(dist2(wx, wy, x, y), dist2(wx, wy, x, y - WOOD_UI.up)); if (d < bd && d < sq(r * far)) { bd = d; best = k; } });
  return best;
}
/** Where the pointer is on the map: [x, y] in tiles, or the middle of the tile last tapped. */
function woodPointer(A) { if (R.mouse) { const w = screenToWorld(R.mouse.x, R.mouse.y); return [w.x, w.y]; } return A && A.at ? A.at : null; }
/** The way tree k would fall toward (x, y), in 64ths of a turn (as the order takes it); -1 too close to its trunk to say. */
function woodWay(k, x, y) { const [tx, ty] = S.forest.trees[k]; return dist2(x, y, tx, ty) < 1 ? -1 : ((Math.round(Math.atan2(y - ty, x - tx) * 32 / Math.PI) % 64) + 64) % 64; }

function woodAimTap(A, i, j, wx, wy) {
  const F = S.forest, t = inMap(i, j) ? tIdx(i, j) : -1, no = (why) => { sfx('error'); showSpaceBanner(why); };
  A.at = [wx, wy];
  const sent = (r, text) => { if (!r || !r.n) { no((r && r.why) || 'They are gone.'); return; } sfx('order'); setMode('normal'); toast(text(r.n), 'good'); };
  if (A.act === 'cut' && A.k === undefined) {
    if (t >= 0 && woodLog(t) >= 0) { woodGapSend(A.ids, t, () => setMode('normal'), no); return; }
    const k = woodTreeAt(wx, wy), why = k < 0 ? 'No tree there.' : woodWhy(k);
    if (why) { no(why); return; }
    sfx('click'); A.k = k; showSpaceBanner();
    return;
  }
  if (A.act === 'cut') {
    const a = woodWay(A.k, wx, wy);
    if (a < 0) { no('Tap farther from the trunk.'); return; }
    const k = A.k, bare = F.bare[k];
    act('treeCut', [A.ids, k, a], (r) => sent(r, (n) => `${n === 1 ? 'The Torch goes' : `${n} Torches go`} to cut the tree down: ${woodSecs(k, n)} of cutting, then it falls.${bare ? ' It has burned, so it cuts faster.' : ''}`));
    return;
  }
  const k = woodTreeAt(wx, wy), why = k < 0 ? 'No tree there.' : woodWhy(k, A.act === 'burn');
  if (why) { no(why); return; }
  if (A.act === 'burn') act('treeBurn', [A.ids, k], (r) => sent(r, (n) => `${n === 1 ? 'The Torch goes' : `${n} Torches go`} to set the tree on fire.`));
  else act('treeShoot', [A.ids, k], (r) => { sent(r, () => 'Shooting the tree down.'); if (UI.sheetFor) refreshSheet(); });
}
function woodSecs(k, n) { const F = S.forest, s = Math.ceil(Math.max(0, FOREST.cut * (F.bare[k] ? 0.5 : 1) - (F.cut[k] || 0)) / Math.max(1, n)); return `${s} second${s === 1 ? '' : 's'}`; }
/** Torches `ids` cut a gap in the fallen trunk on tile t. */
function woodGapSend(ids, t, done, no) {
  act('trunkCut', [ids, t], (r) => {
    if (!r || !r.n) { const why = (r && r.why) || 'They are gone.'; if (no) no(why); else { sfx('error'); toast(why, 'warn'); } return; }
    sfx('order'); addFx('ring', (t % S.W) + 0.5, ((t / S.W) | 0) + 0.5, { color: '#ffb45a' });
    toast(`${r.n === 1 ? 'The Torch goes' : `${r.n} Torches go`} to cut a gap in the trunk.`, 'good'); if (done) done();
  });
}
/** What tree k crushes if it falls the way a: words for the marked strip, of what this side can see. { foe, own, bridge } */
function woodCrush(k, a) {
  const say = (n) => Object.entries(n).map(([w, c]) => `${c} ${c === 1 ? w : w + 's'}`).join(', '), own = {}, foe = {}, D = wood();
  const put = (o, name) => { const l = o === ME ? own : foes(o, ME) ? foe : null; if (l) l[name] = (l[name] || 0) + 1; };
  for (const u of S.bots) if (!u.dead && !u.inside && !u.under && u.owner >= 0 && !(BOTS[u.type].air && u.flight) && !seaUnseen(u) && woodUnder(k, a, u.x, u.y)) put(u.owner, BOTS[u.type].name);
  for (const id of woodOn(k, a)) { const b = getE(id); if (!seaUnseen(b)) put(b.owner, BDEFS[b.type].name); }
  const line = woodLine(k, a), first = line.findIndex((t) => D.ch[t]), last = line.length - 1 - line.slice().reverse().findIndex((t) => D.ch[t]);
  return { foe: say(foe), own: say(own), bridge: first >= 0 && last < line.length - 1 && !D.ch[line[last + 1]] && first > 0 };
}
/** The treetops over what is being aimed at open up (woodFrame). */
function woodAimSee(see) {
  const A = woodAim(); if (!A) return;
  if (A.k !== undefined && S.forest.trees[A.k]) { const P = woodPointer(A), [x, y] = S.forest.trees[A.k], a = P ? woodWay(A.k, P[0], P[1]) : -1; if (a >= 0) for (let d = 1; d <= FOREST.long; d += 1) see(x + Math.cos(a * Math.PI / 32) * d, y + Math.sin(a * Math.PI / 32) * d, 1); }
}
/** The tree under the pointer ringed, the strip where the picked one will fall with what is in it, and how far a tree or trunk your robots are at has got. */
function woodAimDraw(ctx, ox, oy, z) {
  const F = S.forest, A = woodAim(), T = natStill() ? 0 : R.time;
  const text = (s, x, y, col, big = 1) => { ctx.font = `700 ${Math.max(12, Math.min(17, z * 0.4)) * big}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,14,10,0.88)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); };
  const ring = (k, col) => { const [x, y, r] = F.trees[k]; ctx.beginPath(); ctx.arc(ox + x * z, oy + (y - WOOD_UI.up) * z, r * z, 0, 6.283); ctx.fillStyle = col + '1c'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, z * 0.06); ctx.setLineDash([z * 0.4, z * 0.22]); ctx.lineDashOffset = -T * z * 0.4; ctx.stroke(); ctx.setLineDash([]); };
  ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // (The mission The Giant Forest marks the tree its next goal wants down: S.mission.gap, S.mission.fell.)
  const M = S.mission, mark = M && M.gap !== undefined ? (F.st[M.gap] === 0 && !M.fire ? M.gap : F.st[M.fell] === 0 && S.players[0].stats.treeBridges ? M.fell : -1) : -1;
  if (mark >= 0 && !(A && A.k !== undefined)) { ring(mark, '#38d4ff'); text('Marked tree', ox + F.trees[mark][0] * z, oy + (F.trees[mark][1] - WOOD_UI.up) * z, '#c4f2ff'); }
  if (A) {
    const P = woodPointer(A);
    if (A.k !== undefined && F.st[A.k] === 0) {
      const [x, y] = F.trees[A.k], a = P ? woodWay(A.k, P[0], P[1]) : -1;
      ctx.beginPath(); ctx.arc(ox + x * z, oy + y * z, 1.15 * z, 0, 6.283); ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = Math.max(2, z * 0.07); ctx.stroke();
      if (a >= 0) {
        const an = a * Math.PI / 32, c = woodCrush(A.k, an); ctx.save(); ctx.translate(ox + x * z, oy + y * z); ctx.rotate(an); woodStripShape(ctx, z, 1, c.own ? '255,92,92' : '255,180,90', T); ctx.restore();
        const X = ox + (x + Math.cos(an) * 5.4) * z, Y = oy + (y + Math.sin(an) * 5.4) * z, says = [[c.foe && 'Crushes ' + c.foe, '#ffe0b0'], [c.own && 'Yours: ' + c.own, '#ff9a9a'], [c.bridge && 'Bridges the ravine', '#a8f0c8']].filter((q) => q[0]);
        says.forEach(([s, col], n) => text(s, X, Y + (n - (says.length - 1) / 2) * Math.max(16, Math.min(22, z * 0.5)), col));
      }
    } else if (P && inMap(Math.floor(P[0]), Math.floor(P[1]))) {
      const t = tIdx(Math.floor(P[0]), Math.floor(P[1]));
      if (A.act === 'cut' && woodLog(t) >= 0) { ctx.strokeStyle = '#ffb45a'; ctx.lineWidth = Math.max(2, z * 0.07); ctx.beginPath(); ctx.arc(ox + ((t % S.W) + 0.5) * z, oy + (((t / S.W) | 0) + 0.5) * z, 0.95 * z, 0, 6.283); ctx.stroke(); }
      else {
        const k = woodTreeAt(P[0], P[1]);
        if (k >= 0) {
          const b = A.act === 'shoot' ? getE(A.ids[0]) : null, no = woodWhy(k, A.act === 'burn') || (b && woodMortarWhy(b, F.trees[k][0], F.trees[k][1])); ring(k, no ? '#ff6b6b' : A.act === 'burn' ? '#ff8a3a' : '#ffb45a');
          if (no) text(no, ox + F.trees[k][0] * z, oy + (F.trees[k][1] - WOOD_UI.up) * z, '#ff9a9a', 0.9);
        }
      }
    }
  }
  // How far your robots have got with a tree or a trunk, and what a picked Mortar Pit shoots at.
  const at = new Map(), bar = (x, y, k, col) => { const w = 1.7 * z, h = Math.max(5, z * 0.13), X = ox + x * z - w / 2, Y = oy + y * z; ctx.fillStyle = 'rgba(214,236,222,0.75)'; ctx.fillRect(X - 2, Y - 2, w + 4, h + 4); ctx.fillStyle = 'rgba(8,18,14,1)'; ctx.fillRect(X - 1, Y - 1, w + 2, h + 2); ctx.fillStyle = col; ctx.fillRect(X, Y, w * clamp(k, 0, 1), h); };
  for (const u of S.bots) if (!u.dead && u.owner === ME && u.task) { const q = u.task; if (q.type === 'tideburn' && q.wood && q.wood !== 'burn' && q.on) at.set(q.wood === 'gap' ? 't' + q.t : 'k' + q.k, q); else if (q.type === 'logclear' && q.prog > 0) at.set('c' + q.t, q); }
  for (const q of at.values()) {
    if (q.type === 'logclear') bar((q.t % S.W) + 0.5, ((q.t / S.W) | 0) + 0.1, q.prog / FOREST.clearT, '#9be28a');
    else if (q.wood === 'gap') bar((q.t % S.W) + 0.5, ((q.t / S.W) | 0) + 0.1, (F.lcut[q.t] || 0) / FOREST.gapT, '#ffb45a');
    else if (F.st[q.k] === 0) bar(F.trees[q.k][0], F.trees[q.k][1] - 0.1, (F.cut[q.k] || 0) / (FOREST.cut * (F.bare[q.k] ? 0.5 : 1)), '#ffb45a');
  }
  const pit = R.selected ? getE(R.selected) : null, k = pit && !pit.dead && pit.owner === ME && pit.ent === 'b' ? pit.iceT : undefined;
  if (k !== undefined && F.trees[k] && F.st[k] === 0) { const c = bCentre(pit), [x, y] = F.trees[k]; ctx.strokeStyle = 'rgba(255,180,90,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(ox + c.x * z, oy + c.y * z); ctx.lineTo(ox + x * z, oy + y * z); ctx.stroke(); ctx.setLineDash([]); bar(x, y - 0.1, F.hp[k] / FOREST.hp, '#ff8a5a'); }
  ctx.restore();
}

/* ------------------------------------------------------------------ the selection, and right-clicks */

/** The Torches of yours among robots `ids`. */
function woodTorches(ids) { return ids.filter((id) => { const u = getE(id); return u && !u.dead && u.owner === ME && u.ent !== 'b' && BOTS[u.type].flame; }); }
/** The selection bar's Cut Tree and Burn Tree: shown with Torches of yours in the selection. */
function refreshWoodSel() {
  const cut = $('sel-cut'), burn = $('sel-burn'); if (!cut || !burn) return;
  const ids = S.forest && !UI.watch ? woodTorches(UI.sel) : [];
  cut.hidden = burn.hidden = !ids.length;
  if (ids.length) { cut.onclick = () => startWoodAim('cut', ids); burn.onclick = () => startWoodAim('burn', ids); }
}
/** A right-click on a trunk: Torches of the robots `ids` cut that tree down (the way it falls is picked next) or cut a gap in the fallen one, and are taken off the list. True when nothing is left to order. */
function woodCommand(ids, i, j, done) {
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j), k = woodTrunk(t), log = woodLog(t) >= 0 && !walkable(t), T = woodTorches(ids);
  if (!log && !(k >= 0 && S.forest.st[k] === 0)) return false;
  if (!T.length) { sfx('error'); toast(log ? 'A fallen trunk blocks the way: a Torch cuts a gap in it, or a Worker clears it (click the trunk).' : 'A giant tree: only Torches cut it down.', 'warn'); return true; }
  if (log) woodGapSend(T, t, done); else startWoodAim('cut', T, k);
  ids.splice(0, ids.length, ...ids.filter((id) => !T.includes(id)));
  return !ids.length || !log;
}
/** What robot u is doing with the trees, for its panel and the mouse's card ('' if nothing). */
function woodActivity(u, t) {
  if (!t) return '';
  if (t.type === 'tideburn' && t.wood) return t.wood === 'gap' ? (t.on ? 'Cutting a gap in a fallen trunk' : 'Going to cut a gap in a fallen trunk') : t.wood === 'burn' ? (t.on ? 'Setting a tree on fire' : 'Going to set a tree on fire') : t.on ? 'Cutting a tree down' : 'Going to cut a tree down';
  if (t.type === 'logclear') return t.prog > 0 ? 'Clearing a fallen trunk' : 'Going to clear a fallen trunk';
  if (t.type === 'flee' && t.wood) return 'Getting out from under the trees';
  return '';
}

/* ------------------------------------------------------------------ panels */

/** The Trees part of a Torch's panel. */
function woodTorchSection() { return '<div class="section-label">Trees</div><div class="btn-row"><button class="btn" id="sh-cut">Cut Tree</button><button class="btn" id="sh-burn">Burn Tree</button></div>' + `<p class="hint">Cutting takes one Torch ${FOREST.cut} seconds, two ${FOREST.cut / 2}. You choose which way the tree falls.</p>`; }
function bindWoodTorch(u) {
  const ids = () => { const l = woodTorches(UI.sel); return l.includes(u.id) ? l : [u.id]; };
  if ($('sh-cut')) $('sh-cut').onclick = () => startWoodAim('cut', ids());
  if ($('sh-burn')) $('sh-burn').onclick = () => startWoodAim('burn', ids());
}
/** The Trees part of a Mortar Pit's panel. */
function woodMortarSection() { return '<div class="section-label">Trees</div><div class="btn-row"><button class="btn" id="sh-tree">Shoot a Tree Down</button><button class="btn ghost" id="sh-tree-stop">Stop</button></div><p class="hint" id="sh-tree-hint"></p>'; }
function bindWoodMortar(b) {
  if (!$('sh-tree')) return;
  $('sh-tree').onclick = () => startWoodAim('shoot', [b.id]);
  $('sh-tree-stop').onclick = () => act('focus', [[b.id], 0], () => { sfx('click'); refreshSheet(); });
}
function refreshWoodMortar(b) {
  const el = $('sh-tree-hint'); if (!el) return;
  const on = b.iceT !== undefined, says = on ? 'Shooting a tree down. It fires at nothing else until the tree falls.' : `The tree falls away from this Mortar Pit. Reach ${BDEFS.mortar.minRange} to ${Math.round((BDEFS.mortar.range + auraRange(b)) * 10) / 10} tiles.`;
  $('sh-tree-stop').disabled = !on; if (el.textContent !== says) el.textContent = says;
}

/** What a click on open ground at (wx, wy) finds: a fallen trunk on that tile or the trunk of a standing tree. True if a panel opened. */
function woodTapped(i, j, wx, wy) {
  if (!inMap(i, j)) return false;
  const t = tIdx(i, j), k = woodLog(t) >= 0 ? -1 : woodTreeAt(wx, wy, 0.36);
  if (woodLog(t) < 0 && k < 0) return false;
  sfx('click'); openWoodSheet(k, t);
  return true;
}
/** The panel of standing tree k, or (k -1) of the fallen trunk on tile t. */
function openWoodSheet(k, t) {
  R.selected = 0; R.selTile = k < 0 ? t : -1; UI.selBot = 0;
  const F = S.forest, span = k < 0 && woodSpan(t);
  openSheet('wood', k < 0 ? -1 - t : k, `<div class="sheet-title"><div><h3>${k < 0 ? (span ? 'Trunk bridge' : 'Fallen trunk') : F.bare[k] ? 'Burned tree' : 'Giant tree'}</h3></div></div>
    <p class="desc">${k < 0 ? (span ? 'Robots cross the ravine on it. Trucks and roads can\'t.' : `It blocks robots and roads. A Torch cuts a gap in it, and a Worker clears it away for ${FOREST.stalk} Stalks.`)
    : F.bare[k] ? 'It hides nothing. Torches cut it down in half the time.' : `Its treetop hides robots and buildings from enemies more than ${FOREST.sight} tiles away. Planes and Mortar Pits can't aim at what is under it. Bio Farms and Stalks grow at half speed in its shade.`}</p>
    <div class="status" id="sh-status"></div><div id="sh-dyn"></div>
    <div class="actions">${k < 0 ? `<button class="btn" id="wd-gap">Cut a Gap</button><button class="btn" id="wd-clear">Clear the Trunk</button>` : `<button class="btn" id="wd-cut">Cut Tree</button><button class="btn" id="wd-burn">Burn Tree</button><button class="btn" id="wd-shoot">Shoot It Down</button>`}</div><p class="hint" id="wd-hint"></p>`);
  const on = (id, f) => { if ($(id)) $(id).onclick = f; }, at = () => (k < 0 ? [(t % S.W) + 0.5, ((t / S.W) | 0) + 0.5] : F.trees[k]);
  on('wd-cut', () => startWoodAim('cut', woodHands(at()), k));
  on('wd-burn', () => act('treeBurn', [woodHands(at()), k], (r) => woodSaid(r, (n) => `${n === 1 ? 'The Torch goes' : `${n} Torches go`} to set the tree on fire.`)));
  on('wd-shoot', () => act('treeShoot', [woodPits(k), k], (r) => woodSaid(r, (n) => `${n === 1 ? 'The Mortar Pit shoots' : `${n} Mortar Pits shoot`} the tree down.`)));
  on('wd-gap', () => woodGapSend(woodHands(at()), t, refreshSheet));
  on('wd-clear', () => act('trunkClear', [t], (r) => woodSaid(r, () => 'A Worker goes to clear the trunk.')));
  refreshSheet();
}
function woodSaid(r, text) { if (!r || !r.n) { sfx('error'); toast((r && r.why) || 'That can\'t be done now.', 'warn'); return; } sfx('order'); toast(text(r.n), 'good'); refreshSheet(); }
/** The Torches a tree's panel sends: those selected, or the nearest one out on the map. */
function woodHands([x, y]) {
  const sel = woodTorches(UI.sel); if (sel.length) return sel;
  const all = orderable(ME, S.bots.filter((u) => !u.dead && u.owner === ME && BOTS[u.type].flame).map((u) => u.id)).filter((u) => !(u.task && u.task.type === 'tideburn'));
  return all.sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y) || a.id - b.id).slice(0, 1).map((u) => u.id);
}
/** Your Mortar Pits that reach tree k. */
function woodPits(k) { const T = S.forest.trees[k]; return S.buildings.filter((b) => !b.dead && b.owner === ME && b.built && BDEFS[b.type].mortar && !woodMortarWhy(b, T[0], T[1])).map((b) => b.id); }
function refreshWoodSheet(id) {
  const F = S.forest; if (!F) { closeSheet(); return; }
  const row = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, off = (q, v) => { if ($(q)) $(q).disabled = v; }, hint = (s) => { if ($('wd-hint').textContent !== s) $('wd-hint').textContent = s; };
  if (id < 0) {
    const t = -1 - id; if (woodLog(t) < 0) { closeSheet(); return; }
    const none = !woodHands([0, 0]).length; off('wd-gap', none); liveHtml($('sh-dyn'), row('Cutting a gap', `${FOREST.gapT} seconds for a Torch`) + row('Clearing it', `${FOREST.clearT} seconds for a Worker`));
    $('sh-status').textContent = S.bots.some((u) => !u.dead && u.owner === ME && u.task && u.task.type === 'logclear' && u.task.k === woodLog(t)) ? 'A Worker is clearing it' : '';
    hint(none ? 'No free Torch: order one at the Bot Foundry.' : ''); return;
  }
  if (F.st[id] === 2) { closeSheet(); return; }
  const fall = F.st[id] === 1, fire = F.fire[id], none = !woodHands(F.trees[id]).length, pits = woodPits(id).length;
  $('sh-status').textContent = fall ? 'About to fall' : fire ? `On fire: ${Math.max(1, Math.ceil(FOREST.burn - (S.time - fire)))} seconds left` : F.cut[id] > 0 ? `Cut ${Math.round(100 * F.cut[id] / (FOREST.cut * (F.bare[id] ? 0.5 : 1)))}% through` : '';
  liveHtml($('sh-dyn'), row('Health', `${Math.ceil(F.hp[id])} / ${FOREST.hp}`) + row('Cutting it down', `${woodSecs(id, 1)} for a Torch, half that for two`));
  off('wd-cut', fall || none); off('wd-burn', fall || none || !!fire || !!F.bare[id]); off('wd-shoot', fall || !pits);
  hint((none ? 'No free Torch: order one at the Bot Foundry. ' : '') + (pits ? '' : 'No Mortar Pit of yours reaches it.'));
}
/** What the pointer rests on, for the hover text: [key, name, a few words], or null. */
function woodTip(i, j, wx, wy) {
  const F = S.forest, t = tIdx(i, j);
  if (woodLog(t) >= 0) return woodSpan(t) ? ['span' + t, 'Trunk bridge', 'Robots cross the ravine here'] : ['log' + t, 'Fallen trunk', 'It blocks robots. Click it to clear it'];
  const k = woodTreeAt(wx, wy, 0.36);
  if (k < 0) return null;
  if (F.st[k] === 1) return ['tree' + k, 'Tree about to fall', 'Keep out of the marked strip'];
  if (F.fire[k]) return ['tree' + k, 'Tree on fire', `${Math.max(1, Math.ceil(FOREST.burn - (S.time - F.fire[k])))} seconds left. It damages robots under it`];
  return ['tree' + k, F.bare[k] ? 'Burned tree' : 'Giant tree', F.bare[k] ? 'It hides nothing' : F.hp[k] < FOREST.hp ? `Health ${Math.ceil(F.hp[k])}/${FOREST.hp}` : `Hides what is under it from more than ${FOREST.sight} tiles`];
}

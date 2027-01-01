'use strict';
/*
 * The Earthshaker on the screen, with the Harrow's core it is made from and the Core Works (rules: the end of js/deep.js; art:
 * renderer/blend/earthshaker_game.py, ART_GUIDE "The Earthshaker"). drawShaker draws one: seen from above at its own heading, walking on
 * its knuckles (eight pictures a full step), and its fists going up and coming down as it slams. shkGround: the fallen and the slams'
 * broken ground, and the cores lying about. A core has a name tag: a click on it, or on the core, opens its panel (coreSheet), and a
 * right-click with a Freight Truck selected sends that one (coreClick). Everything here only reads the game.
 */
const SHK_LOOK = { wide: 4.8, at: 0.12, step: 0.96, core: 1.7, load: 0.95 }; // (tiles: the machine's picture, its middle ahead of the machine's, the ground covered in one full step; the core's picture, on the ground and on a truck)

function drawShaker(ctx, u, x, y, z) {
  const K = SHK_LOOK, L = SHAKER.slam, j = u.j || { h: u.face || 0, s1: 0 }, T = artTeam(u.owner), c = Math.cos(j.h), s = Math.sin(j.h);
  const slam = j.s1 > 0 ? (j.s2 ? 2 : j.s1 > L.rear * 0.45 ? 1 : 0) : -1, since = S.time - (j.gt || -99);
  const key = slam >= 0 ? `slam@${T}-f${slam}` : since < 0.28 ? `slam@${T}-f2` : `walk@${T}-f${Math.floor((((u.odo || 0) / K.step) % 1) * 8)}`, a = jugArt('earthshaker-' + key, u.owner, 11);
  if (!a) { jugPlain(ctx, u, x, y, z * 1.2, j.h, j.h); shkBars(ctx, u, x, y, z); return; }
  const up = slam === 1 ? 1.12 : slam === 0 ? 1.05 : 1, size = z * K.wide * up, px = x + c * z * K.at, py = y + s * z * K.at, night = TOD.active ? TOD.state.headlights : 0;
  jugShadow(ctx, a, px, py, z * K.wide, j.h, z * (slam === 1 ? 0.55 : 0.36), 1.3);
  if (night > 0.02) spLamps(ctx, px, py, size, j.h, { front: 0.29, wide: 0.062 }, night);
  drawArt(ctx, a, px, py, size, j.h);
  botWorkLights(ctx, u, a, px, py, size, j.h);
  const beat = 0.75 + 0.25 * Math.sin(R.time * 3 + u.id), glow = (0.22 + 0.4 * night) * beat + (slam === 1 ? 0.35 : 0);
  fxGlow(ctx, x - c * z * 0.45, y - s * z * 0.45, z * 0.95, '#8426ff', Math.min(0.9, glow)); // (the core in its back)
  if (night > 0.02) fxGround(ctx, px, py, z * 2.6, '#7a3cff', 0.3 * night * beat);
  shkBars(ctx, u, x, y, z);
}
function shkBars(ctx, u, x, y, z) {
  const w = z * 1.7, top = y - z * 1.65;
  hpBar(ctx, u.id, u.hp / u.maxHp, x - w / 2, top, w, Math.max(3, z * 0.07));
  if (u.vet) vetChevrons(ctx, u.vet, x - w / 2 - 2, top + 1.5, z);
}

/** Under the robots: the fallen, the ground a slam broke, the cores, and what a selected one's slam reaches (jugGround). */
function shkGround(ctx, ox, oy, z, inView) {
  for (const f of S.fx) {
    if (f.t < 0 || (f.type !== 'shkwreck' && f.type !== 'shkcrack') || !inView(f.x, f.y, 4)) continue;
    const x = ox + f.x * z, y = oy + f.y * z;
    if (f.type === 'shkcrack') { shkCrack(ctx, f, x, y, z); continue; }
    const a = ART['earthshaker-wreck'], size = z * SHK_LOOK.wide; if (!a) continue;
    ctx.save(); ctx.globalAlpha *= clamp((f.life - f.t) / 8, 0, 1); jugShadow(ctx, a, x, y, size, f.a || 0, z * 0.16, 1.2); drawArt(ctx, a, x, y, size, f.a || 0);
    if (f.t < 25) { const b = (1 - f.t / 25) * (0.75 + 0.25 * Math.sin(R.time * 7 + f.x)); fxGround(ctx, x, y, z * 2, '#8426ff', 0.5 * b); fxGlow(ctx, x - Math.cos(f.a || 0) * z * 0.45, y - Math.sin(f.a || 0) * z * 0.45, z * 0.6, '#a06bff', 0.6 * b); }
    ctx.restore();
  }
  for (const c of coresSeen()) if (!c.on && inView(c.x, c.y, 2)) drawCore(ctx, ox + c.x * z, oy + c.y * z, z, SHK_LOOK.core, c.id);
  if (R.clean) return;
  for (const u of S.bots) {
    if (u.dead || !BOTS[u.type].shaker || !(UI.selSet && UI.selSet.has(u.id)) || !inView(u.x, u.y, 6)) continue;
    const h = u.j ? u.j.h : u.face || 0, L = SHAKER.slam;
    ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = PLAYER_COLORS[u.owner]; ctx.lineWidth = Math.max(1, z * 0.03); ctx.setLineDash([z * 0.22, z * 0.16]);
    ctx.beginPath(); ctx.arc(ox + (u.x + Math.cos(h) * L.ahead) * z, oy + (u.y + Math.sin(h) * L.ahead) * z, L.r * z, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
}
/** The ground a slam broke: cracks running out from the fists, violet at first, then dark, then gone. */
function shkCrack(ctx, f, x, y, z) {
  const k = clamp(f.t / 0.12, 0, 1), dark = clamp((f.life - f.t) / 10, 0, 1) * 0.6, lit = clamp(1 - f.t / 4, 0, 1), seed = Math.round(f.x * 13 + f.y * 7);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let q = 0; q < 11; q++) {
    let a = q * 0.571 + hash2(seed, q, 1) * 0.4, r = 0.35; const end = SHAKER.slam.r * (0.55 + 0.45 * hash2(seed, q, 2)) * k, P = [[x + Math.cos(a) * r * z, y + Math.sin(a) * r * z]];
    for (let n = 0; r < end; n++) { r += 0.3 + 0.25 * hash2(seed, q, 3 + n); a += (hash2(seed, q, 20 + n) - 0.5) * 0.5; P.push([x + Math.cos(a) * r * z, y + Math.sin(a) * r * z]); }
    for (const [col, al, w] of [['#0c0806', dark, 0.085], ['#a06bff', lit * 0.9, 0.035]]) {
      if (al <= 0.01) continue;
      ctx.strokeStyle = col; ctx.globalAlpha = al;
      for (let n = 1; n < P.length; n++) { ctx.lineWidth = Math.max(0.7, z * w * (1 - (n - 1) / P.length)); ctx.beginPath(); ctx.moveTo(P[n - 1][0], P[n - 1][1]); ctx.lineTo(P[n][0], P[n][1]); ctx.stroke(); }
    }
  }
  ctx.restore();
}

/* ---- the core ---- */

/** The cores this player knows of: on the ground where they can see, and any their own trucks are at. */
function coresSeen() {
  if (!S || !S.uc || !S.uc.cores) return [];
  return S.uc.cores.filter((c) => {
    if (typeof watchingOnly === 'function' && watchingOnly()) return true;
    const u = c.u ? getE(c.u) : null; if (c.o === ME || (u && u.owner === ME)) return true;
    return ugRow(c.y) ? ugKnownAt(c.x | 0, c.y | 0) : !S.fog || fogSeen(ME, tIdx(c.x | 0, c.y | 0));
  });
}
function drawCore(ctx, x, y, z, wide, seed) {
  const a = ART['earthshaker-core'], b = 0.7 + 0.3 * Math.sin(R.time * 2.4 + seed);
  fxGround(ctx, x, y, z * wide * 0.8, '#8426ff', 0.45 * b);
  if (a) { jugShadow(ctx, a, x, y, z * wide, 0, z * 0.1, 1.2); drawArt(ctx, a, x, y, z * wide); } else { ctx.fillStyle = '#8426ff'; ctx.beginPath(); ctx.arc(x, y, z * wide * 0.22, 0, 7); ctx.fill(); }
  fxGlow(ctx, x, y, z * wide * 0.42, '#a06bff', 0.5 * b);
}
/** On the truck that carries it (after the truck is drawn). */
function coreAboard(ctx, u, x, y, z) { const f = u.rface ?? u.face ?? 0; drawCore(ctx, x - Math.cos(f) * z * 0.1, y - Math.sin(f) * z * 0.1 - z * 0.06, z, SHK_LOOK.load, u.id); }
/** The cores' names over the map (linkTags). */
function coreTags(ctx, z, v0, v1) {
  if (!S.uc || !(S.uc.open || S.uc.cores)) return;
  if (warOn()) ensureAdvArt(); // (its pictures come with Titanium's, or once a way down is open)
  if (!S.uc.cores || z < 9) return;
  for (const c of coresSeen()) {
    if (c.on || c.x < v0.x - 2 || c.x > v1.x + 2 || c.y < v0.y - 2 || c.y > v1.y + 2) continue;
    const p = worldToScreen(c.x, c.y), f = clamp(z * 0.3, 10, 13);
    linkPill(ctx, { core: c.id, name: 'Harrow\'s core' }, p.x, p.y - z * 0.75 - f, f, '', '', UI.sheetKind === 'core' && UI.sheetFor === c.id);
  }
}
/** The core at world point (wx, wy), or whose tag is there; null. */
function coreAt(wx, wy) {
  if (!S || !S.uc || !S.uc.cores || !S.uc.cores.length) return null;
  const h = linkHitAt(wx, wy); if (h && h.core) return coreById(h.core);
  let best = null, bd = 0.55; for (const c of coresSeen()) { const d = Math.hypot(c.x - wx, c.y - wy); if (d < bd) { bd = d; best = c; } }
  return best;
}
function coreSend(id, uid) {
  act('coreFetch', [id, uid || 0], (r) => {
    if (!r || r.why) { sfx('error'); toast((r && r.why) || 'That core is gone.', 'warn'); return; }
    const c = coreById(id); sfx('order'); if (c) addFx('ring', c.x, c.y, { color: '#a06bff' });
    toast('A Freight Truck is going for the core. Send warbots along to guard it.', 'info'); refreshSheet();
  });
}
/** A right-click at (wx, wy) with these selected: on a core, a Freight Truck among them goes for it. True if it did. */
function coreClick(wx, wy, ids) {
  const c = coreAt(wx, wy); if (!c || (c.on && c.o === ME)) return false;
  const u = ids.map(getE).find((v) => v && !v.dead && v.owner === ME && v.type === 'truck'); if (!u) return false;
  coreSend(c.id, u.id); return true;
}
/** Its panel. */
function coreSheet(c) {
  R.selected = 0; R.selTile = -1; UI.selBot = 0;
  openSheet('core', c.id, `<div class="sheet-title"><div class="lk-tt"><h3>Harrow's core</h3><div class="sub">For a Core Works, which makes it into an Earthshaker</div></div></div>
    <div id="sh-core"></div><p class="hint">Only a Freight Truck can carry it. The truck needs no road, but it is slower with the core aboard. If the truck is destroyed the core drops there, and a rival can take it.</p>`);
  refreshSheet();
}
function coreRefresh() {
  const c = coreById(UI.sheetFor), el = $('sh-core'); if (!c || !el) { closeSheet(); return; }
  const u = coreTruck(c), kv = (a, b) => `<div class="kv"><span>${a}</span><span>${b}</span></div>`, mine = u && u.owner === ME, works = S.buildings.filter((b) => !b.dead && b.owner === ME && b.type === 'coreworks');
  let h = kv('State', u ? (c.on ? `on ${mine ? 'your' : `${esc(playerName(u.owner))}'s`} truck` : mine ? 'your truck is on its way' : `${esc(playerName(u.owner))}'s truck is on its way`) : 'on the ground');
  h += kv('Your Core Works', !works.length ? 'none yet: build one (Defend tab)' : works.some((b) => b.built && !b.core) ? 'ready for it' : works.some((b) => !b.built) ? 'being built' : 'has a core already');
  if (!watchingOnly()) h += `<div class="btn-row">${mine ? `<button class="btn small" data-coretruck="${u.id}">Show the truck</button>` : `<button class="btn primary" data-corego="1">Send a Freight Truck</button>`}</div>`;
  if (!liveHtml(el, h)) return;
  for (const b of el.querySelectorAll('[data-corego]')) b.onclick = () => coreSend(c.id, 0);
  for (const b of el.querySelectorAll('[data-coretruck]')) b.onclick = () => { const v = getE(+b.dataset.coretruck); if (v && !v.dead) { sfx('click'); centerOn(v.x, v.y); } };
}

/** The Core Works' rows on its panel. */
function coreWorksRows(b) {
  const kv = (a, c) => `<div class="kv"><span>${a}</span><span>${c}</span></div>`;
  let h = kv('Harrow\'s core', b.core ? '<b>in the cradle</b>' : 'none yet');
  if (b.core) h += `<div class="goodlist">${Object.keys(SHAKER.parts).map((g) => goodTag(g, `${Math.min(b.stock[g] || 0, SHAKER.parts[g])}/${SHAKER.parts[g]}`, (b.stock[g] || 0) < SHAKER.parts[g])).join(' ')}</div>`;
  if (b.core && b.timer > 0) h += `<div class="bar"><div style="width:${Math.round((b.timer / SHAKER.secs) * 100)}%"></div></div>`;
  if (!b.core) {
    const c = coresSeen(), u = c.map(coreTruck).find((v) => v && v.owner === b.owner);
    h += `<p class="hint">${u ? 'A truck of yours is bringing one.' : c.length ? 'There is a core to be had. Click it, or press the button below, to send a Freight Truck.' : 'Kill the Harrow in the Underway to get one. It comes when a colony drills too much down there and the Murmur wakes.'}</p>`;
    if (!u && c.length && b.owner === ME) h += `<button class="btn primary" data-corefetch="${c[0].id}">Send a Freight Truck for the core</button>`;
  }
  return h;
}
function coreWorksBind(b) { const el = $('sh-dyn').querySelector('[data-corefetch]'); if (el) el.onclick = () => coreSend(+el.dataset.corefetch, 0); }

/** What it's doing, for its panel (jugDoing). */
function shkDoing(u) {
  const j = u.j; if (!j) return '';
  if (j.s1 > 0) return 'Slamming the ground';
  if (j.m) return 'Being repaired at the Repair Station';
  if (S.time - (j.gt || -99) < 3 && j.f) { const e = getE(j.f); if (e && !e.dead) return `Smashing ${e.ent === 'u' ? `a ${BOTS[e.type].name}` : `the rival ${BDEFS[e.type].name}`}`; }
  if (!u.task && !u.fight) return 'Standing guard at the Command Base';
  return '';
}
/** Its rows on its panel. */
function shkRows(u) { const j = u.j || {}; return `<div class="kv"><span>Ground slam</span><span>${j.s0 > 0 ? `ready in ${Math.ceil(j.s0)} s` : 'ready: needs two enemy robots close by'}</span></div>`; }

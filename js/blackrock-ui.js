'use strict';
/*
 * Blackrock on screen (S.brock, js/blackrock.js): its mushroom groves, the Listening Post and what it hears, the Blast Door and
 * its two halves sliding, the breaching charge's button, the Warhead Hauler. The caves themselves are drawn by js/caves-ui.js (the look 'vein').
 * Art: art/blackrock (renderer/blend/blackrock.py), loaded for a game on this map only. In the one-file build it's a bundle
 * beside the page (blackrock-art.js).
 */
const BROCK_ART = { // the pictures' size on the map: tiles across, and where the tile's middle is in the picture (0 to 1)
  dir: 'art/blackrock/', grove: { w: 1.9, x: 0.5, y: 0.5 + 0.3 / 1.9 }, earpost: { w: 2, x: 0.5, y: 0.5 + 0.36 / 2 }, worklight: { w: 1.3, x: 0.5, y: 0.5 + 0.26 / 1.3 }, seismic: { w: 1.3, x: 0.5, y: 0.5 + 0.1 / 1.3 }, blastdoor: { w: 2, x: 0.5, y: 0.5 + 0.3 / 2 }, truck: { w: 0.98, x: 0.5, y: 0.5 }, nukesilo: { w: 1.6, x: 0.5, y: 0.54 },
};
const _brockArt = { img: new Map(), tint: new Map(), icon: new Map(), door: new Map(), state: '' };

/** Picture `name` ({ img }), or null till it's in. */
function brockPic(name) {
  let e = _brockArt.img.get(name);
  if (!e) {
    if (typeof document === 'undefined') return null;
    if (window.BLACKROCK_BUNDLE && !window.BLACKROCK_ART) {
      if (!_brockArt.state) { _brockArt.state = 'loading'; const s = document.createElement('script'); s.src = 'blackrock-art.js'; document.head.appendChild(s); }
      return null;
    }
    e = { img: null, key: 'brock-' + name }; _brockArt.img.set(name, e);
    const d = window.BLACKROCK_ART;
    loadImg(d && d[name] ? d[name] : `${BROCK_ART.dir}${name}.webp`, (img) => {
      e.img = img;
      if (/^grove/.test(name) && S && S.brock) for (const t of S.brock.grove) markDirty(t % S.W, (t / S.W) | 0); // (the caves were painted without it)
    }, () => { e.lost = true; }, true);
  }
  return e.img ? e : null;
}
/** `name` in the colors of player `owner` ('%' stands for the side): both sides are painted, the others are made from them. */
function brockTeamPic(name, owner) {
  const t = artTeam(owner || 0), at = (k) => brockPic(name.replace('%', k));
  if (t < 2) return at(t);
  const key = name + '|' + t; let e = _brockArt.tint.get(key);
  if (!e) { const a = at(1), b = at(0); if (!a || !b) return null; e = recolorArt(a, b, t) || a; _brockArt.tint.set(key, e); }
  return e;
}
/** Draw picture e, whose kind is K, with its tile's middle at (cx, cy), a tile being s wide; k: its size against the usual. */
function brockPut(ctx, e, K, cx, cy, s, k = 1) {
  const w = K.w * s * k, im = artMip(e, w * (ctx.hdScale || R.dpr || 1));
  ctx.drawImage(im, cx - K.x * w, cy - K.y * w, w, (w * im.height) / im.width);
}

/* ------------------------------------------------------------------ mushroom groves */

/** Which cluster stands on tile (i, j), nudged how far, how big at its growth now. */
function brockShroom(i, j) {
  const t = j * S.W + i, st = reedState(S.grow[t], S.amt[t]);
  return { name: 'grove-' + (1 + Math.floor(hash2(i, j, 7101) * 4)), dx: (hash2(i, j, 7102) - 0.5) * 0.22, dy: (hash2(i, j, 7103) - 0.5) * 0.18, k: (0.94 + hash2(i, j, 7104) * 0.2) * [0.36, 0.56, 0.8, 1][st.s] * [1, 0.88, 0.74][st.c], lit: [0.3, 0.5, 0.75, 1][st.s] };
}
/** The cluster of tile (i, j), painted on the cave's floor (drawStalks). */
function brockDrawShroom(ctx, i, j, faint) {
  const P = brockShroom(i, j), e = brockPic(P.name); if (!e) return;
  if (faint) ctx.globalAlpha = 0.4;
  brockPut(ctx, e, BROCK_ART.grove, (i + 0.5 + P.dx) * TP, (j + 0.5 + P.dy) * TP, TP, P.k);
  ctx.globalAlpha = 1;
}
/** The groves' own light over the dark: each cluster added to itself, swelling slowly, each in its own time (drawReedLights). */
function brockGlow(ctx, ox, oy, z, v0, v1) {
  if (typeof gfxStep === 'function' && gfxStep() === 'saver') return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let j = Math.max(S.H, Math.floor(v0.y) - 1); j <= Math.min(mapRows() - 1, Math.ceil(v1.y) + 2); j++) for (let i = Math.max(0, Math.floor(v0.x) - 1); i <= Math.min(S.W - 1, Math.ceil(v1.x) + 1); i++) {
    if (S.res[j * S.W + i] !== R_STALK || reedUnder(j * S.W + i) || !ugKnownAt(i, j)) continue;
    const P = brockShroom(i, j), e = brockPic(P.name); if (!e) continue;
    ctx.globalAlpha = P.lit * (0.42 + 0.16 * Math.sin(S.time * 0.8 + hash2(i, j, 7105) * 6.283));
    brockPut(ctx, e, BROCK_ART.grove, ox + (i + 0.5 + P.dx) * z, oy + (j + 0.5 + P.dy) * z, z, P.k);
  }
  ctx.restore();
}
/** The light a cluster throws on the floor and walls round it (ugLamps). */
function brockGroveLamp(i, j) { const P = brockShroom(i, j); return { x: i + 0.5 + P.dx, y: j + 0.4 + P.dy, r: 1.5 + 1.5 * P.k, c: [0.3, 1, 0.76], k: 0.62 * P.lit, s: 1 }; }

/* ------------------------------------------------------------------ the Listening Post, the Blast Door */

/** The way the tunnel runs through Blast Door b: 'ew' or 'ns'. */
function brockDoorWay(b) {
  if (!b || !b.id || !S || !S.tunnels) return 'ns';
  const W = S.W, t = tIdx(b.x, b.y);
  for (const T of wkAt(t)) for (let k = 1; k < Math.min(T.d, T.p.length); k++) {
    const f = wkFloor(T, k), i = b.x - (f % W), j = b.y - ((f / W) | 0), n = T.wide ? 1 : 0;
    if (i < 0 || i > n || j < 0 || j > n) continue;
    const a = wkFloor(T, k - 1), c = k + 1 < T.p.length ? wkFloor(T, k + 1) : f;
    return Math.abs((c % W) - (a % W)) >= Math.abs(((c / W) | 0) - ((a / W) | 0)) ? 'ew' : 'ns';
  }
  return 'ns';
}
/** How far open Blast Door b stands (0 to 1): it slides as its owner's robots come and go. And a Warhead Bunker's shutter: up while a Warhead Hauler is being built in it. */
function brockDoorOpen(b) {
  if (!b || !b.id || !b.built) return 0;
  const garage = b.type === 'nukesilo';
  const now = S.time, D = _brockArt.door; let e = D.get(b.id);
  if (!e || now < e.t) D.set(b.id, e = { k: 0, t: now });
  if (now > e.t) { const to = (garage ? b.timer > 0 : gateOpen(b)) ? 1 : 0, d = (now - e.t) / (garage ? 1.4 : 0.45); e.k = to > e.k ? Math.min(to, e.k + d) : Math.max(to, e.k - d); e.t = now; }
  return e.k;
}
/** drawBuilding: a Blast Door, a Listening Post or the Warhead Bunker (the Nuclear Silo here), with its tile's middle at (cx, cy). False till its picture is in. */
function brockDrawBuilding(ctx, type, cx, cy, s, owner, b) {
  const door = type === 'blastdoor', e = brockTeamPic(type === 'worklight' ? `light-${brockLightColor(owner)}@%` : type === 'nukesilo' ? `garage@%-f${b && b.id ? Math.round(brockDoorOpen(b) * 2) : 2}` : door ? `door-${brockDoorWay(b)}@%-f${Math.round(brockDoorOpen(b) * 3)}` : type === 'seismic' ? 'charge@%' : 'post@%', owner);
  if (!e) return false;
  brockPut(ctx, e, BROCK_ART[type], cx, cy, s);
  return true;
}
/** Their pictures for the build menu ('' till they're in). */
function brockIcon(type, owner) {
  const key = type + '@' + artTeam(owner || 0) + (type === 'worklight' ? brockLightColor(owner) : ''); if (_brockArt.icon.has(key)) return _brockArt.icon.get(key);
  const e = brockTeamPic(type === 'blastdoor' ? 'door-ns@%-f0' : type === 'nukesilo' ? 'garage@%-f2' : type === 'worklight' ? `light-${brockLightColor(owner)}@%` : type === 'seismic' ? 'charge@%' : 'post@%', owner); if (!e) return '';
  const n = 192, c = document.createElement('canvas'), g = c.getContext('2d'), W = e.img.width, H = e.img.height; c.width = c.height = n; g.imageSmoothingQuality = 'high';
  const k = type === 'blastdoor' ? 0.62 : type === 'nukesilo' ? 0.72 : type === 'worklight' ? 0.86 : type === 'seismic' ? 0.9 : 0.56; g.drawImage(e.img, W * (0.5 - k / 2), H * (0.55 - k / 2), W * k, H * k, 0, 0, n, n);
  const u = c.toDataURL('image/png'); _brockArt.icon.set(key, u); return u;
}

/** What your Listening Posts hear marching: waves going out from the post toward it, and an arrow. */
function brockEars(ctx, ox, oy, z) {
  for (const e of S.brock.ear || []) {
    const age = S.time - e.t, b = e.p === ME ? getE(e.b) : null; if (!b || b.dead || age < 0 || age > 3) continue;
    const a = (e.a * Math.PI) / 4, x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.2) * z, on = 1 - Math.max(0, age - 1.5) / 1.5, r = Math.max(22, z * 1.1);
    ctx.save(); ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const ph = ((R.time || 0) * 0.45 + k / 3) % 1; ctx.beginPath(); ctx.arc(x, y, r * (0.75 + ph * 1.15), a - 0.42, a + 0.42);
      ctx.strokeStyle = `rgba(20,8,0,${0.5 * (1 - ph) * on})`; ctx.lineWidth = Math.max(4, z * 0.13); ctx.stroke(); ctx.strokeStyle = `rgba(255,170,70,${0.95 * (1 - ph) * on})`; ctx.lineWidth = Math.max(2, z * 0.07); ctx.stroke();
    }
    const h = Math.max(8, z * 0.3); ctx.translate(x + Math.cos(a) * r * 2.15, y + Math.sin(a) * r * 2.15); ctx.rotate(a); ctx.globalAlpha = on;
    ctx.beginPath(); ctx.moveTo(h, 0); ctx.lineTo(-h * 0.7, h * 0.8); ctx.lineTo(-h * 0.35, 0); ctx.lineTo(-h * 0.7, -h * 0.8); ctx.closePath(); ctx.fillStyle = '#ffaa46'; ctx.strokeStyle = 'rgba(20,8,0,0.8)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fill();
    ctx.restore();
    if (z >= 18) { ctx.save(); ctx.font = `700 ${Math.max(11, Math.min(15, z * 0.3))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.fillStyle = `rgba(255,205,140,${on})`; const s = `Marching, ${e.n} tiles`; ctx.strokeText(s, x, y - z * 1.05); ctx.fillText(s, x, y - z * 1.05); ctx.restore(); }
  }
}

/* ------------------------------------------------------------------ the Seismic Charge */

/** How near a dig has to come to one at (x, y), while it is placed or selected (drawRanges): through rock too. */
function brockMineRange(ctx, x, y, ox, oy, z) {
  ctx.save(); ctx.beginPath(); ctx.arc(ox + (x + 0.5) * z, oy + (y + 0.5) * z, BDEFS.seismic.trig * z, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,90,60,0.08)'; ctx.fill();
  ctx.setLineDash([z * 0.35, z * 0.22]); ctx.strokeStyle = 'rgba(255,120,80,0.9)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
}
/** Its panel. */
function brockMinePanel(b) {
  return `<div class="kv"><span>Goes off</span><span>When an enemy digs within ${BDEFS[b.type].trig} tiles</span></div><div class="kv"><span>Collapses</span><span>The last ${BROCK.mine.falls} tiles of that tunnel</span></div><div class="kv"><span>Uses</span><span>One</span></div>`;
}
/** One going off: two soft waves of shaken dust running out over the floor to the end of its reach. */
function brockShock(ctx, f, x, y, z, k) {
  ctx.save();
  for (const lag of [0, 0.22]) {
    const q = clamp((k - lag) / (1 - lag), 0, 1); if (!q || q >= 1) continue;
    const r = f.r * z * (1 - (1 - q) * (1 - q)), back = Math.max(0, 1 - (1.5 * z) / r), g = ctx.createRadialGradient(x, y, 0, x, y, r), a = (lag ? 0.22 : 0.34) * (1 - q);
    g.addColorStop(0, 'rgba(206,196,178,0)'); g.addColorStop(back, 'rgba(206,196,178,0)'); g.addColorStop(back + (1 - back) * 0.72, `rgba(206,196,178,${a})`); g.addColorStop(1, 'rgba(206,196,178,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ Work Lights */

/** The color of player p's Work Lights: a key of LAMP_COLORS. */
function brockLightColor(p) { const P = S && S.players && S.players[p || 0]; return P && P.lamp && LAMP_COLORS[P.lamp] ? P.lamp : 'warm'; }
/** Its light on the cave's floor and walls (ugLamps). */
function brockLightLamp(b) { return { x: b.x + 0.5, y: b.y + 0.5, r: BDEFS.worklight.light + 1.2, c: LAMP_COLORS[brockLightColor(b.owner)][2], k: 1, s: 1, wl: 1 }; }
/** The glare round each one, in its color (ugOpenLight, added to what is there). */
function brockLightGlows(ctx, ox, oy, z, v0, v1) {
  for (const b of S.buildings) {
    if (!BDEFS[b.type].light || b.dead || !b.built || b.x < v0.x - 4 || b.x > v1.x + 4 || b.y < v0.y - 4 || b.y > v1.y + 4 || !ugKnownAt(b.x, b.y)) continue;
    const x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.1) * z, r = 2.6 * z, c = LAMP_COLORS[brockLightColor(b.owner)][2].map((v) => Math.round(v * 255)).join(','), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},0.34)`); g.addColorStop(0.3, `rgba(${c},0.13)`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
/** What one at (x, y) lights, while it is placed or selected (drawRanges): up to the rock. */
function brockLightRange(ctx, x, y, ox, oy, z, owner) {
  const c = LAMP_COLORS[brockLightColor(owner)][2].map((v) => Math.round(v * 255)).join(','), r = (BDEFS.worklight.light + 0.5) * z;
  ctx.save(); ctx.fillStyle = `rgba(${c},0.09)`;
  brockShine(x + 0.5, y + 0.5, BDEFS.worklight.light, (t) => { if (S.terrain[t] !== T_ROCK) ctx.fillRect(ox + (t % S.W) * z, oy + ((t / S.W) | 0) * z, z + 0.5, z + 0.5); });
  ctx.strokeStyle = `rgba(${c},0.85)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox + (x + 0.5) * z, oy + (y + 0.5) * z, r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
}
/** Its panel: what it lights, and the color of all of yours. */
function brockLightPanel(b, mine) {
  const on = brockLightColor(b.owner);
  return `<div class="kv"><span>Lights</span><span>${BDEFS[b.type].light} tiles around it</span></div>` + (!mine ? '' : `<div class="kv"><span>Color of all your Work Lights</span><span id="sh-lampname">${LAMP_COLORS[on][0]}</span></div>
    <div class="lamp-colors" id="sh-lamps" role="group" aria-label="Color of all your Work Lights">${Object.entries(LAMP_COLORS).map(([k, c]) => `<button data-k="${k}" class="${k === on ? 'on' : ''}" aria-pressed="${k === on}" title="${c[0]}" aria-label="${c[0]}" style="--lamp:${c[1]}"></button>`).join('')}</div>`);
}
/** (the panel's rows are written anew every moment, so the click is caught on the page) */
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('click', (ev) => {
  const btn = ev.target && ev.target.closest ? ev.target.closest('#sh-lamps button[data-k]') : null; if (!btn || !S || !S.brock) return;
  act('lampColor', [btn.dataset.k], (ok) => { if (!ok) return; sfx('click'); const b = getE(UI.sheetFor); if (b && !b.dead && BDEFS[b.type]) openBuildingSheet(b); });
});

/* ------------------------------------------------------------------ the breaching charge's button */

/** On a Tunneler's panel: the button (tunBotButtons), kept true while it is open (tunBotSync), and what it does (tunBotBind). */
function brockBreachBtn() { return S.brock ? `<button class="btn" id="sh-breach" hidden>Breach (${costText(BROCK.charge.cost)})</button>` : ''; }
function brockBreachSync(u, digging) {
  const b = $('sh-breach'); if (!b) return;
  const why = digging ? brockBreachWhy(u.owner, u) : '-';
  b.hidden = !digging; b.disabled = !!why; b.title = why && why !== '-' ? why : `Blows open the last ${BROCK.charge.tiles} tiles at once, after ${BROCK.charge.fuse} s.`;
}
function brockBreachBind(u) {
  const b = $('sh-breach'); if (!b) return;
  b.onclick = () => act('breach', [u.id], (r) => {
    if (r && r.why) { sfx('error'); toast(r.why, 'warn'); return; }
    sfx('order'); toast(`Breaching charge set: ${BROCK.charge.fuse} s.`, 'info'); refreshSheet();
  });
}

/* ------------------------------------------------------------------ the Warhead Hauler (js/bombtruck.js) */

/** It, at (sx, sy), a tile being s wide: its headlights, the canisters' green lamps blinking, and its reach while it is picked. */
function drawBombtruck(ctx, u, sx, sy, s) {
  const e = brockTeamPic('truck@%', u.owner), a = u.face || 0, w = BROCK_ART.truck.w * s;
  drawBotShadow(ctx, u, sx, sy, w * 0.44, w * 0.17);
  if (!e) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); ctx.fillStyle = '#8e9396'; ctx.fillRect(-w * 0.43, -w * 0.14, w * 0.86, w * 0.28); ctx.restore(); return; }
  const n = botDark(); if (n > 0.02) spLamps(ctx, sx, sy, w, a, { front: 0.42, wide: 0.1 }, n); // (js/contingency-units-ui.js)
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(a);
  ctx.drawImage(artMip(e, w * (R.dpr || 1)), -w / 2, -w / 2, w, w);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(150,255,60,${0.25 + 0.25 * Math.sin((R.time || 0) * 5 + u.id)})`;
  for (const x of [-0.325, -0.15, 0.02]) { ctx.beginPath(); ctx.rect((x - 0.018) * w, -0.012 * w, 0.036 * w, 0.024 * w); ctx.fill(); }
  ctx.restore();
}
/** The blast of a picked Warhead Hauler of yours, as a ring on the ground. */
function btruckRing(ctx, ox, oy, z) {
  for (const u of S.bots) {
    if (u.dead || u.type !== 'bombtruck' || u.owner !== ME || !((UI.selSet && UI.selSet.has(u.id)) || (UI.sheetKind === 'bot' && UI.sheetFor === u.id))) continue;
    ctx.save(); ctx.beginPath(); ctx.arc(ox + u.x * z, oy + u.y * z, BTRUCK.radius * z, 0, 6.283); ctx.fillStyle = 'rgba(157,255,58,0.10)'; ctx.fill(); ctx.setLineDash([z * 0.3, z * 0.2]); ctx.strokeStyle = 'rgba(157,255,58,0.9)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
}
/** What it is doing (its panel), its buttons there, and what they do: Detonate asks once more. */
function btruckActivity(u) { return u.task && u.task.type === 'park' ? 'Driving where you sent it' : 'Waiting: right-click ground to drive it'; }
function btruckButtons() {
  return `<div class="actions"><button class="btn primary danger-glow" id="sh-boom">Detonate</button></div><p class="hint">The green ring shows the blast: ${BTRUCK.radius} tiles, your own side too. Right-click to drive it. It fits only through tunnels two tiles wide, and goes off if it is destroyed.</p>`;
}
function btruckBind(u) {
  const b = $('sh-boom'); if (!b) return;
  b.onclick = () => {
    if (!(UI.boomArm === u.id && performance.now() - UI.boomAt <= 4000)) { UI.boomArm = u.id; UI.boomAt = performance.now(); b.textContent = 'Sure?'; sfx('click'); setTimeout(() => { const q = $('sh-boom'); if (q) q.textContent = 'Detonate'; }, 4000); return; }
    UI.boomArm = 0; act('detonate', [u.id], (r) => { if (r && r.why) { sfx('error'); toast(r.why, 'warn'); } else closeSheet(); });
  };
}
/** A Warhead Bunker's rows. */
function btruckSiloRows(b) {
  const P = BTRUCK.parts, out = btruckOf(b.owner);
  return `<div class="section-label">Warhead Hauler parts</div><div class="goodlist">${Object.keys(P).map((g) => goodTag(g, `${Math.min(b.stock[g] || 0, P[g])}/${P[g]}`, (b.stock[g] || 0) < P[g])).join(' ')}</div>`
    + (b.timer > 0 ? `<div class="bar"><div style="width:${Math.min(100, Math.round((b.timer / BTRUCK.secs) * 100))}%"></div></div>` : '')
    + `<div class="kv"><span>Your Warhead Hauler</span><span>${out ? '<b>Ready</b>' : 'Not built yet'}</span></div><div class="kv"><span>Blast</span><span>${BTRUCK.radius} tiles</span></div>`;
}

/* ------------------------------------------------------------------ the menus' pictures */

/** The black rock at (x, y), in stones about one unit wide: [how near the seam between two stones, 0 to 1; the stone's height, 0 to 1; white quartz in the seam, 0 to 1]. The same every time. */
function brockStone(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, ai = 0, aj = 0, ax = 0, ay = 0, bi = 0, bj = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const u = i + p, v = j + q, dx = u + 0.5 + (hash2(u, v, 7211) - 0.5) * 0.86 - x, dy = v + 0.5 + (hash2(u, v, 7212) - 0.5) * 0.86 - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < a) { b = a; bi = ai; bj = aj; a = d; ai = u; aj = v; ax = dx; ay = dy; } else if (d < b) { b = d; bi = u; bj = v; }
  }
  const pair = hash2(ai + bi, aj + bj, 7213), tilt = ax * (hash2(ai, aj, 7214) - 0.5) + ay * (hash2(ai, aj, 7215) - 0.5); // (a seam is the same seen from either stone)
  return [clamp(1 - (b - a) * 5, 0, 1), clamp(hash2(ai, aj, 7216) * 0.7 + 0.15 + tilt * 0.9, 0, 1), pair > 0.42 ? (pair - 0.42) / 0.58 : 0];
}
/** Black rock with veins of white quartz over the box (x, y, w, h), its stones k wide; only: a yes or no for each place (u, v: shares of the box). */
function brockRock(ctx, x, y, w, h, k, only) {
  const W = Math.max(1, Math.min(600, Math.round(w * 2))), H = Math.max(1, Math.min(600, Math.round(h * 2))), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const u = (a + 0.5) / W, v = (b + 0.5) / H; if (only && !only(u, v)) continue;
    const [e, z, q] = brockStone(u * w / k, v * h / k), t = slabEase(0.72, 0.95, e) * q, o = (b * W + a) * 4, f = (26 + 30 * z) * (1 - 0.45 * e) * (0.92 + 0.16 * hash2(a, b, 7217));
    d[o] = f * (1 - t) + 214 * t; d[o + 1] = f * 1.02 * (1 - t) + 216 * t; d[o + 2] = f * 1.12 * (1 - t) + 218 * t; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); ctx.drawImage(c, x, y, w, h);
}
/**
 * Map m (generateMap's: solid rock) with its caves laid as a game with this seed and these settings lays them (brockStart), for the setup screen's picture.
 * Only the home caverns are shown: the others are for the player to find.
 */
function brockLaid(m, p) {
  const was = S, W = m.W, H = m.H, N = W * H, L = { ...m, res: new Uint8Array(N), terrain: new Uint8Array(N).fill(T_ROCK), fert: null, brock: { ...m.brock, laid: true } };
  try {
    S = { W, H, seed: p.seed >>> 0, settings: { rich: p.st.rich, nuke: !!p.st.nuke }, players: Array.from({ length: p.st.players }, (_, id) => ({ id })), terrain: new Uint8Array(N).fill(T_ROCK), res: new Uint8Array(N), amt: new Uint8Array(N) };
    brockStart(m.brock);
    const go = S.brock.homes.map((id) => S.ug.c[id - 1].y * W + S.ug.c[id - 1].x), up = S.ug.k * W; // (each home's floor, from its middle out to its walls)
    while (go.length) { const t = go.pop(); if (t < 0 || t >= N || L.terrain[t] !== T_ROCK || S.cave[t + up] !== 1) continue; L.terrain[t] = S.terrain[t + up]; L.res[t] = S.res[t + up]; go.push(t + 1, t - 1, t + W, t - W); }
    L.bases = m.bases.map((b) => ({ ...b, y: b.y >= H ? b.y - S.ug.k : b.y }));
  } finally { S = was; }
  return L;
}
/** The map's sketch (drawShapeThumb): four home caverns, the caves between them, some dug tunnels, the middle. */
function brockThumb({ ctx, x0, y0, mw, mh, X, Y }) {
  const L = BROCK.big, at = (x, y) => brockTurns(x, y, L.W, L.H, true), U = Math.min(mw, mh), dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X((x + 0.5) / L.W), Y((y + 0.5) / L.H), Math.max(1, (U * r) / L.W), 0, 7); ctx.fill(); };
  brockRock(ctx, x0, y0, mw, mh, U / 6);
  const way = (a, b) => { const p = at(...a), q = at(...b); p.forEach((u, n) => { ctx.strokeStyle = '#8d9096'; ctx.lineWidth = Math.max(1.4, U * 0.022); ctx.beginPath(); ctx.moveTo(X(u[0] / L.W), Y(u[1] / L.H)); ctx.lineTo(X(q[n][0] / L.W), Y(q[n][1] / L.H)); ctx.stroke(); }); };
  way(L.home, L.near[2]); way(L.near[2], L.far[2]); way(L.far[2], L.mid);
  for (const [x, y, r] of [...L.near, ...L.far]) for (const [a, b] of at(x, y)) dot(a, b, r, '#6f7278');
  dot(L.mid[0] - 0.5, L.mid[1] - 0.5, L.mid[2] + 1, '#a3a6ac');
  at(L.home[0], L.home[1]).forEach(([a, b], n) => { dot(a, b, L.home[2], '#b9bcc2'); dot(a, b, 3.6, PLAYER_COLORS[n] || '#fff'); });
}
/** The rest of the flat picture (flatPreview): the black rock. */
function brockPreview(g, m, s) { brockRock(g, 0, 0, m.W * s, m.H * s, 5 * s, (u, v) => m.terrain[((v * m.H) | 0) * m.W + ((u * m.W) | 0)] === T_ROCK); }
/** The Biome row's swatch: gray grit below a wall of black rock, a mushroom's light. */
function brockSwatch(ctx, w, h) {
  const g = ctx.createLinearGradient(0, h * 0.4, 0, h); g.addColorStop(0, '#5b5d63'); g.addColorStop(1, '#a5a8ad'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let q = 0; q < 90; q++) { ctx.fillStyle = q % 2 ? 'rgba(40,42,48,0.35)' : 'rgba(236,236,230,0.35)'; ctx.fillRect(hash2(q, 1, 7204) * w, h * (0.42 + 0.58 * hash2(q, 2, 7204)), Math.max(1, w * 0.012), Math.max(1, w * 0.01)); }
  const edge = (u) => 0.4 + 0.14 * slabNoise(u * 6, 1, 7204); brockRock(ctx, 0, 0, w, h, w / 3.2, (u, v) => v < edge(u));
  const e = brockPic('grove-1'); if (e) { const k = h * 0.62; ctx.drawImage(e.img, w * 0.66 - k / 2, h * 0.66 - k / 2, k, k); }
}

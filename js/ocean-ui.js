'use strict';
/*
 * The Grey Sound's screen (display and orders only; the rules are in js/ocean.js): the glass of the domes over their
 * buildings (whole, cracked from half its strength, broken), the water standing round a flooded factory, the ring a
 * Pressure Dome would put up while you choose its place, and what a dome's or a flooded factory's panel offers.
 */

const SEA_LOOK = {
  k: 0.55,         // how high a dome stands on screen, in radii of its foot (the camera looks down at it)
  glass: '150,214,226', rim: '206,240,244', warn: '255,176,84',
  over: 0.4,       // the glass stands this much (tiles) outside the last tile it covers
};

/** The glass of a dome in triangles, a geodesic ball cut at its foot: its edges as [[x, y, z], [x, y, z], n], in radii. Made once. */
function seaStruts() {
  if (R.seaStruts) return R.seaStruts;
  // rings of points from the crown down to the foot, each joined to its neighbours and to the ring under it
  const rings = [[[0, 0, 1]]], N = 5, out = [];
  for (let k = 1; k <= N; k++) {
    const a = (k / N) * Math.PI / 2, n = k * 5, row = [];
    for (let q = 0; q < n; q++) { const b = (q / n) * Math.PI * 2 + (k % 2 ? 0 : Math.PI / n); row.push([Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]); }
    rings.push(row);
  }
  const near = (p, row, n) => row.map((q) => [q, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, n).map((e) => e[0]);
  for (let k = 1; k <= N; k++) {
    const row = rings[k];
    row.forEach((p, q) => { out.push([p, row[(q + 1) % row.length]]); for (const o of near(p, rings[k - 1], k === 1 ? 1 : 2)) out.push([p, o]); });
  }
  out.forEach((e, q) => e.push(hash2(q, 7, 4311)));
  return (R.seaStruts = out);
}

/** The cracks of a dome, by its building: broken lines over the glass from where it was hit, [[u, v] ...] in radii, the first ones first. */
function seaCracks(id) {
  const M = R.seaCracks && R.seaCracks.of === S ? R.seaCracks.m : (R.seaCracks = { of: S, m: new Map() }).m;
  if (M.has(id)) return M.get(id);
  const out = [];
  for (let c = 0; c < 9; c++) {
    let a = hash2(id, c, 4321) * Math.PI * 2, u = Math.cos(a) * 0.95, v = Math.sin(a) * 0.95, h = a + Math.PI + (hash2(id, c, 4322) - 0.5) * 1.2;
    const line = [[u, v]];
    for (let k = 0; k < 6; k++) {
      h += (hash2(id * 9 + c, k, 4323) - 0.5) * 1.5;
      const l = 0.07 + 0.1 * hash2(id * 9 + c, k, 4324);
      u += Math.cos(h) * l; v += Math.sin(h) * l;
      if (u * u + v * v > 0.94) break;
      line.push([u, v]);
    }
    out.push(line);
  }
  M.set(id, out);
  return out;
}

/** A point of a dome's glass on screen: (u, v, w) in radii from the middle of its foot, w up. */
function seaPt(cx, cy, P, u, v, w) { return [cx + u * P, cy + (v - w * SEA_LOOK.k) * P]; }

/** Every dome, over what stands under it: its glass and struts, its cracks, or the stubs of a broken one; and the shards of one that just broke. */
function drawSeaDomes(ctx, ox, oy, z, inView) {
  if (!S.ocean) return;
  for (const b of S.buildings) {
    if (b.dead || !b.gl) continue;
    const K = seaRing(b), P = (K.r + SEA_LOOK.over) * z;
    if (!inView(b.x, b.y, K.r + 2)) continue;
    const cx = ox + (b.x + 0.5) * z, cy = oy + (b.y + 0.5) * z, L = SEA_LOOK;
    ctx.save();
    if (b.gl.up) seaGlassArt(ctx, b, cx, cy, P, z, b.gl.hp / K.hp);
    else {
      // the foot it stood on, broken: stubs of its struts round the ring
      ctx.strokeStyle = `rgba(${L.glass},0.4)`; ctx.lineWidth = Math.max(1, z * 0.06);
      ctx.setLineDash([z * 0.5, z * 0.35]); ctx.beginPath(); ctx.arc(cx, cy, P, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${L.rim},0.5)`; ctx.beginPath();
      for (let q = 0; q < 25; q++) {
        const a = (q / 25) * Math.PI * 2, h = 0.05 + 0.16 * hash2(b.id, q, 4331), k = 1 - h * 0.25, p = seaPt(cx, cy, P, Math.cos(a), Math.sin(a), 0), t = seaPt(cx, cy, P, Math.cos(a) * k, Math.sin(a) * k, h);
        ctx.moveTo(p[0], p[1]); ctx.lineTo(t[0], t[1]);
      }
      ctx.stroke();
      // being raised again: the glass filling in from the foot
      const pend = seaPend(b), full = OCEAN.dome.raise.secs * FIX_RATE;
      if (pend > 0 && R.clean < 2) {
        const k = clamp(1 - pend / full, 0, 1), w = z * 2.4;
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - w / 2 - 1, cy + P + z * 0.1, w + 2, Math.max(4, z * 0.14) + 2);
        ctx.fillStyle = seaFoeIn(b) ? `rgb(${L.warn})` : `rgb(${L.glass})`; ctx.fillRect(cx - w / 2, cy + P + z * 0.1 + 1, w * k, Math.max(4, z * 0.14));
      }
    }
    ctx.restore();
  }
  for (const f of S.fx) if (f.type === 'seabreak' && f.t >= 0) seaBreakFx(ctx, f, ox + f.x * z, oy + f.y * z, z);
}

/** The whole glass of dome b over (cx, cy), P pixels in radius, at `k` of its strength. */
function seaGlassArt(ctx, b, cx, cy, P, z, k) {
  const L = SEA_LOOK, top = P * Math.sqrt(1 + L.k * L.k), hit = b.gl.hit > 0 ? clamp(1 - (S.time - b.gl.hit) / 0.5, 0, 1) : 0, weak = k <= 0.5;
  const col = weak ? L.warn : L.rim;
  const shell = () => { ctx.beginPath(); ctx.ellipse(cx, cy, P, top, 0, Math.PI, Math.PI * 2); ctx.ellipse(cx, cy, P, P, 0, 0, Math.PI); ctx.closePath(); };
  shell();
  const g = ctx.createRadialGradient(cx, cy - P * 0.3, P * 0.2, cx, cy - P * 0.15, P * 1.2);
  g.addColorStop(0, `rgba(${L.glass},${0.03 + 0.1 * hit})`); g.addColorStop(0.75, `rgba(${L.glass},${0.09 + 0.1 * hit})`); g.addColorStop(1, `rgba(${L.glass},${0.24 + 0.1 * hit})`);
  ctx.fillStyle = g; ctx.fill();
  // the struts: those of the far side faint, seen through the glass
  if (z >= 5) {
    const back = [], front = [];
    for (const e of seaStruts()) ((e[0][1] + e[1][1]) / 2 < -0.15 ? back : front).push(e);
    for (const [set, a] of [[back, 0.2], [front, 0.38]]) {
      ctx.strokeStyle = `rgba(${L.rim},${a})`; ctx.lineWidth = Math.max(0.6, z * 0.045); ctx.beginPath();
      for (const e of set) { const p = seaPt(cx, cy, P, ...e[0]), q = seaPt(cx, cy, P, ...e[1]); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
      ctx.stroke();
    }
  }
  // the cracks, from half its strength: more of them the weaker it gets
  if (weak) {
    const all = seaCracks(b.id), n = Math.max(2, Math.ceil(all.length * (1 - k * 2)));
    for (const [w, c] of [[z * 0.11, 'rgba(10,30,36,0.45)'], [z * 0.05, 'rgba(240,253,255,0.9)']]) {
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(0.8, w); ctx.beginPath();
      for (const line of all.slice(0, n)) line.forEach(([u, v], q) => { const p = seaPt(cx, cy, P, u, v, Math.sqrt(Math.max(0, 1 - u * u - v * v))); if (q) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.stroke();
    }
  }
  // the rim of the shell and its foot, in its team's color, amber when it is cracked; a sheen on the side toward the light
  shell(); ctx.strokeStyle = `rgba(${col},0.55)`; ctx.lineWidth = Math.max(1, z * 0.06); ctx.stroke();
  ctx.strokeStyle = weak ? `rgba(${L.warn},0.9)` : PLAYER_COLORS[b.owner] || '#fff'; ctx.globalAlpha *= 0.75; ctx.lineWidth = Math.max(1.5, z * 0.1);
  ctx.beginPath(); ctx.arc(cx, cy, P, 0, Math.PI); ctx.stroke(); ctx.globalAlpha /= 0.75;
  ctx.strokeStyle = 'rgba(240,252,255,0.3)'; ctx.lineWidth = Math.max(1, z * 0.14); ctx.beginPath(); ctx.ellipse(cx, cy, P * 0.92, top * 0.92, 0, Math.PI * 1.1, Math.PI * 1.42); ctx.stroke();
  if (b.gl.hp < seaRing(b).hp - 0.5 && R.clean < 2) { // (its strength, under its foot)
    const w = z * 2.4, h = Math.max(4, z * 0.14), y = cy + P + z * 0.1;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(cx - w / 2 - 1, y, w + 2, h + 2);
    ctx.fillStyle = `rgb(${weak ? L.warn : L.glass})`; ctx.fillRect(cx - w / 2, y + 1, w * k, h);
  }
}

/** A dome breaking: its glass falling in, and a ring of white water closing over the floor. */
function seaBreakFx(ctx, f, x, y, z) {
  const k = clamp(f.t / f.life, 0, 1), P = (f.r + SEA_LOOK.over) * z;
  ctx.save();
  ctx.fillStyle = `rgba(200,236,242,${0.55 * (1 - k)})`;
  for (const [a, b, n] of seaStruts()) {
    if (n < k * 0.7) continue;
    const w = Math.max(0, (a[2] + b[2]) / 2 - k * k * 1.3), u = (a[0] + b[0]) / 2, v = (a[1] + b[1]) / 2, p = seaPt(x, y, P, u, v, w), s = P * 0.065 * (0.5 + n), t = n * 9 + k * 5;
    ctx.beginPath(); ctx.moveTo(p[0] + Math.cos(t) * s, p[1] + Math.sin(t) * s * 0.7); ctx.lineTo(p[0] + Math.cos(t + 2.2) * s, p[1] + Math.sin(t + 2.2) * s * 0.7); ctx.lineTo(p[0] + Math.cos(t + 4) * s * 0.8, p[1] + Math.sin(t + 4) * s * 0.5); ctx.closePath(); ctx.fill();
  }
  const r = P * (1 - 0.85 * Math.min(1, k * 1.3));
  ctx.strokeStyle = `rgba(232,250,252,${0.7 * (1 - k)})`; ctx.lineWidth = Math.max(2, P * 0.16 * (1 - k)); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = `rgba(120,176,188,${0.3 * (1 - k)})`; ctx.beginPath(); ctx.arc(x, y, P, 0, Math.PI * 2); ctx.arc(x, y, r, 0, Math.PI * 2, true); ctx.fill();
  ctx.restore();
}

/** Flooded factory b: dark water standing in it, bubbles rising from it, and a drop where a paused one shows its bars. */
function drawSunk(ctx, b, cx, cy, z) {
  ctx.save();
  ctx.fillStyle = 'rgba(16,58,72,0.5)'; roundRect(ctx, cx - z * 0.48, cy - z * 0.46, z * 0.96, z * 0.94, z * 0.12); ctx.fill();
  ctx.strokeStyle = 'rgba(190,230,238,0.65)'; ctx.lineWidth = Math.max(0.7, z * 0.025);
  for (let q = 0; q < 5; q++) {
    const n = hash2(b.id, q, 4341), k = (R.time * (0.35 + 0.25 * n) + n * 7) % 1, x = cx + (hash2(b.id, q, 4342) - 0.5) * z * 0.7 + Math.sin(R.time * 2 + q) * z * 0.03;
    ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(x, cy + z * 0.3 - k * z * 0.95, z * (0.03 + 0.035 * n), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (R.clean >= 2) { ctx.restore(); return; } // (photo mode: no badge)
  const x = cx + z * 0.3, y = cy - z * 0.3, r = z * 0.16;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = b.fixLeft > 0 ? '#7ee08a' : '#8fdcf0'; ctx.beginPath(); ctx.moveTo(x, y - r * 0.68); ctx.quadraticCurveTo(x + r * 0.95, y + r * 0.35, x, y + r * 0.62); ctx.quadraticCurveTo(x - r * 0.95, y + r * 0.35, x, y - r * 0.68); ctx.fill();
  ctx.restore();
}

/** An Airlock, from above (until its art is in): a round lock with its hatch, in its team's color. */
function drawAirlock(ctx, cx, cy, s, owner) {
  ctx.save();
  ctx.fillStyle = '#4b5359'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.44, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PLAYER_COLORS[owner] || '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.beginPath(); ctx.arc(cx, cy, s * 0.37, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#8b979d'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#30373b'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath();
  for (let q = 0; q < 3; q++) { const a = (q / 3) * Math.PI; ctx.moveTo(cx - Math.cos(a) * s * 0.2, cy - Math.sin(a) * s * 0.2); ctx.lineTo(cx + Math.cos(a) * s * 0.2, cy + Math.sin(a) * s * 0.2); }
  ctx.stroke();
  ctx.fillStyle = '#c49a2c'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** The ring a dome of `type` puts up about (x, y), where you mean to build it or have picked it (drawRanges). */
function seaRanges(ctx, type, x, y, ox, oy, z) {
  const K = seaRing({ type }), cx = ox + (x + 0.5) * z, cy = oy + (y + 0.5) * z;
  ctx.fillStyle = `rgba(${SEA_LOOK.glass},0.1)`; ctx.strokeStyle = `rgba(${SEA_LOOK.rim},0.85)`; ctx.lineWidth = 2; ctx.setLineDash([z * 0.4, z * 0.25]);
  ctx.beginPath(); ctx.arc(cx, cy, (K.r + SEA_LOOK.over) * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
}

/* ------------------------------------------------------------------ panels */

/** Placing a `type` with no spot free: why, on this map ('' if the usual words say it). (enterPlaceMode) */
function seaNoSpot(type) {
  const n = aOrAn(BDEFS[type].name);
  if (BDEFS[type].glass) return canPay(ME, BDEFS[type].cost) ? '' : `A Pressure Dome is paid for when you place it: ${costText(BDEFS[type].cost)}.`;
  return SEA_DRY.has(type) ? `There is no room for ${n} under whole glass or in a sea cave of yours: raise a broken dome again, or build a Pressure Dome.` : '';
}

/** What a panel says of the glass over building b, and its buttons: { key, html }, for #sh-sea (refreshSea). `mine`: it's yours to order. */
function seaPanel(b, mine) {
  const rows = [], red = (yes) => (yes ? '' : 'disabled');
  if (b.gl) {
    const K = seaRing(b), G = b.gl, left = seaPend(b), w = left > 0 ? getE(b.fixer) : null, at = !!(w && w.task && w.task.phase === 'work');
    rows.push(`<div class="kv"><span>${b.type === 'lander' ? 'Dome' : 'Glass'}</span><span class="${G.up ? (G.hp <= K.hp / 2 ? 'warn' : 'ok') : 'bad'}">${G.up ? `${G.hp <= K.hp / 2 ? 'Cracked' : G.hp < K.hp - 0.5 ? 'Chipped' : 'Whole'}: ${Math.ceil(G.hp)} of ${K.hp}` : 'Broken'}</span></div>`);
    if (mine && G.up) {
      const n = seaMendCost(b);
      if (left > 0) rows.push(`<p class="hint">${at ? 'A Worker is mending the glass.' : w ? 'A Worker is on the way to mend the glass.' : 'Waiting for a free Worker to mend the glass.'}</p>`);
      const pay = n && canPay(ME, { cement: n });
      if (n) rows.push(`<button class="btn primary big" id="sh-seaglass" ${red(pay)}>Mend the glass: ${n} Cement</button><p class="hint">${pay ? 'A free Worker mends it from inside. Once it breaks, it has to be raised again.' : `Not enough Cement: mending it takes ${n}.`}</p>`);
      const f = seaFlooded(b), wait = f.filter((e) => !(e.fixLeft > 0)).length;
      if (f.length) rows.push(wait ? `<button class="btn primary big" id="sh-seadry">Mend the factories (${wait})</button><p class="hint">Free. A Worker spends about ${OCEAN.dome.dry} seconds on each flooded factory under this dome, then it runs again.</p>` : `<p class="hint">Workers are mending the ${f.length === 1 ? 'last flooded factory' : `${f.length} flooded factories`} under it.</p>`);
    } else if (mine) {
      const cost = OCEAN.dome.raise.cost, foe = seaFoeIn(b), can = canPay(ME, cost), n = seaFlooded(b).length;
      if (left > 0) rows.push(`<p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: the glass can\'t go up until they are gone.' : at ? 'A Worker is raising the glass.' : w ? 'A Worker is on the way to raise the glass.' : 'Waiting for a free Worker to raise the glass.'}</p>`);
      else rows.push(`<button class="btn primary big" id="sh-searaise" ${red(can && !foe)}>Raise the dome: ${costText(cost)}</button><p class="hint">${foe ? 'Enemy robots or buildings stand inside its ring: clear them out first.' : can ? `A Worker raises it in ${OCEAN.dome.raise.secs} seconds, as strong as before.` : `Not enough: raising it takes ${costText(cost)}.`}</p>`);
      if (n) rows.push(`<p class="hint">${n === 1 ? 'One factory under it is flooded' : `${n} factories under it are flooded`}. With the dome up again, Workers mend ${n === 1 ? 'it' : 'them'} free.</p>`);
    }
  } else if (b.sunk) {
    const d = seaDome(tIdx(b.x, b.y)), up = !!seaOver(b), w = b.fixLeft > 0 ? getE(b.fixer) : null;
    rows.push(`<div class="kv"><span>Flooded</span><span class="bad">${!mine ? 'It has stopped' : b.fixLeft > 0 ? (w && w.task && w.task.phase === 'work' ? 'A Worker is mending it' : w ? 'A Worker is on the way' : 'Waiting for a free Worker') : up ? 'Ready to be mended' : !d ? 'No dome over it' : d.built ? 'The dome over it is broken' : 'Its new dome is going up'}</span></div>`);
    if (mine && up && !(b.fixLeft > 0)) rows.push(`<button class="btn primary big" id="sh-seafix">Mend this factory</button><p class="hint">Free. It gets its armor back, and runs as it did.</p>`);
    if (mine && !up) rows.push(`<p class="hint">The sea came in when the glass broke. ${!d ? 'Build a Pressure Dome over it' : d.built ? 'Raise the dome over it again' : 'Once the new dome over it is up'}${d && !d.built ? '' : ', then'} a Worker mends it free. What was inside it is still there.</p>`);
  } else if (mine && b.built && SEA_DRY.has(b.type)) {
    const d = seaOver(b);
    if (d && d.gl.hp <= seaRing(d).hp / 2) rows.push('<p class="hint warn">The glass over it is cracked. If it breaks, this factory floods and stops: mend the dome with Cement.</p>');
  }
  const html = rows.join('');
  return { key: html, html };
}

/** The open panel's part about building b's dome or flood (refreshSheet, ten times a second): made again only when it changed, so no click is lost. */
function refreshSea(b) {
  const el = $('sh-sea');
  if (!el || !S.ocean) return;
  const P = seaPanel(b, b.owner === ME && !UI.watch);
  if (el._k === P.key || pressIn(el)) return;
  el._k = P.key; el.innerHTML = P.html;
  if (typeof markSheetKeys === 'function') markSheetKeys();
  const done = (say) => (why) => { if (typeof why === 'string' && why) { sfx('error'); toast(why, 'warn'); } else { sfx('click'); toast(typeof say === 'function' ? say(why) : say, 'info'); } el._k = null; refreshSheet(); };
  const on = (id, name, args, say) => { if ($(id)) $(id).onclick = () => act(name, args, done(say)); };
  on('sh-seaglass', 'seaGlass', [b.id, false], 'A Worker is coming to mend the glass.');
  on('sh-searaise', 'seaGlass', [b.id, true], 'A Worker is coming to raise the dome again.');
  on('sh-seadry', 'seaMendAll', [b.id], (n) => (n === 1 ? 'A Worker is coming to mend the flooded factory.' : `Workers are coming to mend the ${n} flooded factories, free.`));
  on('sh-seafix', 'repair', [b.id], 'A Worker is coming to mend it.');
}

/** What dismantling dome b would do, for its button's second tap ('' for anything else). */
function seaTearSay(b) {
  if (!b.gl || b.type === 'lander') return '';
  const n = b.gl.up ? S.buildings.filter((e) => !e.dead && e.built && !e.sunk && SEA_DRY.has(e.type) && seaOver(e) === b).length : 0;
  return `Tap again: ${n ? `the sea floods ${n === 1 ? 'the factory' : `the ${n} factories`} under it, and ` : ''}nothing is given back`;
}

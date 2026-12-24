'use strict';
/*
 * The Grey Sound's currents and giant squid on screen (their rules: js/ocean-squid.js), and the squid's alarm: a card with
 * what is happening to the submarine, the seconds left, and the one button that helps. Looks and orders only: nothing here
 * is part of the simulation. The squid is drawn in code until its art is in.
 */

const SQUID_LOOK = { skin: '#a53a30', dark: '#5d1c1b', lit: '#e07a62', eye: '#f7e9b8', len: 2.6, wide: 1.05, streak: '168,214,226' };

/** The currents down both sides of the map: streaks of silt running with the water, on the floor (under everything). v0, v1: the tiles in view (renderWorld). */
function drawSeaCurrents(ctx, ox, oy, z, v0, v1) {
  if (!S.ocean || z < 7) return;
  const W = OCEAN.current.w, i0 = Math.floor(v0.x), i1 = Math.floor(v1.x), j0 = Math.max(0, v0.y - 2), j1 = Math.min(S.H - 1, v1.y + 2), T = R.time || 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, z * 0.045);
  for (const [a, dir] of [[0, -1], [S.W - W, 1]]) {
    if (a + W - 1 < i0 || a > i1) continue;
    for (let q = 0; q < W * 2; q++) {
      const x = a + (q + 0.5) / 2 + (hash2(q, a, 4401) - 0.5) * 0.3, edge = q === (a ? 0 : W * 2 - 1) ? 0.45 : 1, gap = 3.2;
      for (let n = Math.floor(j0 / gap) - 1; n * gap < j1 + gap; n++) {
        const h = hash2(q, n, 4402), run = (T * OCEAN.current.run + h * gap) % gap, y = n * gap + (dir > 0 ? run : gap - run), l = 0.5 + 0.9 * hash2(n, q, 4403), k = Math.sin((run / gap) * Math.PI);
        if (y < 0 || y > S.H) continue;
        const at = (v) => ox + (x + Math.sin(v * 1.9 + q * 2.1 + T * 0.4) * 0.16) * z; // (it winds: water, not rain)
        ctx.strokeStyle = `rgba(${SQUID_LOOK.streak},${0.22 * k * edge})`;
        ctx.beginPath(); ctx.moveTo(at(y), oy + y * z);
        for (let e = 1; e <= 5; e++) { const v = y - (dir * l * 1.5 * e) / 5; ctx.lineTo(at(v), oy + v * z); }
        ctx.stroke();
        if (z > 18) { ctx.fillStyle = `rgba(${SQUID_LOOK.streak},${0.5 * k * edge})`; ctx.beginPath(); ctx.arc(at(y), oy + y * z, z * 0.04, 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
  ctx.restore();
}

/** The squid, `over` false what is under the submarines (its body coming up out of the trench), true what is over the one it has (its arms). */
function drawSquids(ctx, ox, oy, z, inView, over) {
  const Q = S.sea && S.sea.sq;
  if (!Q) return;
  for (const q of Q) {
    if (!q.ph || !inView(q.x, q.y, 5)) continue;
    const L = SQUID_LOOK, T = R.time || 0, up = q.ph === 'rise' ? clamp(q.t / SQUID.warn, 0, 1) : q.ph === 'hold' ? 1 : clamp(1 - q.t / SQUID.sink, 0, 1);
    if (over && q.ph !== 'hold') continue;
    const s = z * (0.55 + 0.45 * up), len = L.len * s, w = L.wide * s, shake = q.ph === 'hold' ? Math.sin(T * 9) * 0.03 * z : 0;
    ctx.save();
    ctx.translate(ox + q.x * z + shake, oy + (q.y + (1 - up) * 0.6) * z);
    ctx.globalAlpha *= over ? 1 : 0.15 + 0.85 * up * up;
    const deep = 1 - up, mix = (a) => (deep > 0.5 ? L.dark : a);
    if (!over) {
      // the mantle behind the sub, its fins at the tip, then the head with its eyes
      ctx.fillStyle = `rgba(0,0,0,${0.35 * up})`; ctx.beginPath(); ctx.ellipse(s * 0.3, len * 0.66, w * 0.75, len * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mix(L.dark); ctx.beginPath(); ctx.moveTo(0, len * 1.12); ctx.quadraticCurveTo(-w * 1.25, len * 0.95, -w * 0.35, len * 0.72); ctx.lineTo(w * 0.35, len * 0.72); ctx.quadraticCurveTo(w * 1.25, len * 0.95, 0, len * 1.12); ctx.fill();
      const g = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0); g.addColorStop(0, mix(L.dark)); g.addColorStop(0.45, mix(L.skin)); g.addColorStop(0.62, mix(L.lit)); g.addColorStop(1, mix(L.dark));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, len * 1.1); ctx.bezierCurveTo(-w * 0.62, len * 0.85, -w * 0.62, len * 0.35, -w * 0.32, len * 0.24); ctx.lineTo(w * 0.32, len * 0.24); ctx.bezierCurveTo(w * 0.62, len * 0.35, w * 0.62, len * 0.85, 0, len * 1.1); ctx.fill();
      ctx.fillStyle = mix(L.skin); ctx.beginPath(); ctx.ellipse(0, len * 0.2, w * 0.36, len * 0.1, 0, 0, Math.PI * 2); ctx.fill();
      for (const v of [-1, 1]) { ctx.fillStyle = L.eye; ctx.beginPath(); ctx.arc(v * w * 0.3, len * 0.19, w * 0.11, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#0c0a0a'; ctx.beginPath(); ctx.arc(v * w * 0.3, len * 0.19, w * 0.055, 0, Math.PI * 2); ctx.fill(); }
    }
    // the arms: behind the sub on the way up, over it once they have it
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let a = 0; a < 8; a++) {
      if ((a % 2 === 0) !== over && q.ph === 'hold') continue;
      const v = (a - 3.5) / 3.5, sway = Math.sin(T * 1.7 + a * 1.3) * 0.12, grip = q.ph === 'hold' ? 1 : up * 0.35;
      const x1 = v * w * 0.9 + sway * s, y1 = -len * 0.08, x2 = v * w * (1.25 - 1.5 * grip) + sway * s, y2 = -len * (0.3 - 0.06 * grip), x3 = -v * w * 0.5 * grip + v * w * 1.3 * (1 - grip) + sway * s * 2, y3 = -len * (0.42 - 0.2 * grip);
      ctx.strokeStyle = L.dark; ctx.lineWidth = s * 0.17; ctx.beginPath(); ctx.moveTo(v * w * 0.24, len * 0.14); ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3); ctx.stroke();
      ctx.strokeStyle = mix(L.skin); ctx.lineWidth = s * 0.11; ctx.stroke();
      if (up > 0.5) { ctx.strokeStyle = L.lit; ctx.lineWidth = s * 0.03; ctx.stroke(); }
    }
    ctx.restore();
    if (over && !R.clean) { // how much it still takes to drive it off
      const bw = z * 1.3, bh = Math.max(3, z * 0.09), x = ox + q.x * z - bw / 2, y = oy + (q.y - 1.35) * z;
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y - 1, bw + 2, bh + 2);
      ctx.fillStyle = L.lit; ctx.fillRect(x, y, bw * clamp(q.hp / SQUID.hp, 0, 1), bh);
    }
  }
}

/** What a squid is doing to submarine u, in words, or '' (subStatus). */
function squidStatus(u) {
  const q = squidOn(u);
  if (!q) return '';
  return q.ph === 'rise' ? 'a giant squid is rising under it: turn its engines off, or turn back' : `in the arms of a giant squid: ${Math.max(1, Math.ceil(u.hp))} s left`;
}

/** The alarm's card (#sea-alarm): your submarine a squid is after or has, the one with the least time first. Asked for with each frame, changed only when it says something else. */
function refreshSquidAlarm() {
  const el = $('sea-alarm');
  if (!el) return;
  const Q = UI.inGame && S && S.ocean && S.sea && S.sea.sq && !UI.watch && !R.clean && S.winner < 0 ? S.sea.sq : [];
  let q = null, u = null;
  for (const o of Q) {
    const v = o.ph === 'rise' || o.ph === 'hold' ? getE(o.tgt) : null;
    if (v && !v.dead && v.owner === ME && (!q || (o.ph === 'rise' && q.ph !== 'rise'))) { q = o; u = v; }
  }
  const left = !q ? 0 : Math.max(1, Math.ceil(q.ph === 'rise' ? SQUID.warn - q.t : u.hp)), sig = q ? `${q.ph}${u.id}:${left}:${Math.ceil(q.hp)}` : '';
  if (el._sig === sig) return;
  const fresh = !el._sig || el._sig.split(':')[0] !== sig.split(':')[0];
  el._sig = sig;
  el.hidden = !q;
  if (!q) return;
  const name = BOTS[u.type].name;
  $('sea-alarm-text').innerHTML = q.ph === 'rise' ? `<b>A giant squid is rising under your ${name}.</b> Engines off, or turn back: <b>${left} s</b>`
    : `<b>The giant squid has your ${name}: ${left} s left.</b> ${Math.ceil(Math.max(0, q.hp) / SUB.pike.sub)} torpedoes drive it off: Pikes sent there, or a Torpedo Turret in reach.`;
  if (!fresh) return;
  $('sea-alarm-off').hidden = q.ph !== 'rise';
  $('sea-alarm-off').onclick = () => subQuietAct([u.id], true);
  $('sea-alarm-show').onclick = () => { const v = getE(u.id); if (v) { sfx('click'); goToAlert(Math.floor(v.x), Math.floor(v.y)); } };
}

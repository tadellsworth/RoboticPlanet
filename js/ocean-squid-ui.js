'use strict';
/*
 * The Grey Sound's currents and giant squid on screen (their rules: js/ocean-squid.js), and the squid's alarm: a card with
 * what is happening to the submarine, the seconds left, and the one button that helps. Looks and orders only: nothing here
 * is part of the simulation. The squid's pictures (art/sea, squid-…: renderer/tools/render_squid.sh) are three moves that run into
 * each other: swimming, the strike (out of the swimming: its arms flung open, then shut round the sub) and the squeeze.
 */

const SQUID_LOOK = {
  units: 10,                          // the pictures' units to a tile: about 5.6 tiles from the tip of its fins to its feeding arms
  frames: { swim: 24, strike: 16, hold: 16 },
  beat: 2.5, snap: 1.25, squeeze: 2,  // seconds: one stroke of its arms, the strike, one squeeze
  let: 1,                             // and for its arms to come off what it had
  lit: '#e07a62', deep: '5,15,28', streak: '168,214,226',
};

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

/** Where squid q is in its moves: [which, frame (with its fraction)], by how long it has been at what it does (`t`). st: what it was at before. */
function squidPose(q, st, t) {
  const L = SQUID_LOOK, F = L.frames, w0 = SQUID.warn - L.snap;
  if (q.ph === 'rise') {
    if (t < w0) return ['swim', (((t - w0) / L.beat) * F.swim) % F.swim + F.swim];
    // flung open, held open a moment, then shut at once
    const k = clamp((t - w0) / L.snap, 0, 1), o = Math.min(1, k / 0.5), e = 1 - (1 - o) * (1 - o), c = clamp((k - 0.68) / 0.32, 0, 1);
    return ['strike', F.strike * (0.5 * e + 0.06 * clamp((k - 0.5) / 0.18, 0, 1) + 0.44 * c * c)];
  }
  if (q.ph === 'hold') return ['hold', (t / L.squeeze) * F.hold];
  // going down again: its arms off the sub the way they came, then away
  const k = st.from - (t / L.let) * F.strike;
  return k > 0 ? ['strike', k] : ['swim', ((t - (Math.max(0, st.from) / F.strike) * L.let) / L.beat) * F.swim + st.stroke];
}

/** Its picture for `pose`, on a canvas of its own of `n` pixels a side: two frames, one fading into the next. pre: 'squid-', or 'over-' for the arms that lie over the sub. */
function squidPicture(c, pose, pre, n) {
  const [move, at] = pose, N = SQUID_LOOK.frames[move], a = Math.floor(at), m = at - a, g = c.getContext('2d'), u = n / 60;
  if (c.width !== n) c.width = c.height = n; else { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, n, n); }
  g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'lighter';
  const name = (k) => { // (the strike's end is the squeeze's start, and the swimming comes round)
    if (move === 'strike' && k >= N) return `${pre}hold00`;
    return `${pre}${move}${String(((k % N) + N) % N).padStart(2, '0')}`;
  };
  let ok = false;
  for (const [k, w] of [[a, 1 - m], [a + 1, m]]) {
    const f = name(k), img = w > 0.004 && window.SEA_ART && window.SEA_ART[f] ? seaImg(f) : null;
    if (!img) continue;
    const b = window.SEA_ART[f];
    g.globalAlpha = w; g.drawImage(img, (b[0] + 33) * u, (b[1] + 30) * u, (b[2] - b[0]) * u, (b[3] - b[1]) * u); ok = true;
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  return ok;
}

/** The squid, `over` false what is under the submarines (it, coming up out of the trench), true what is over the one it has (the arms round its hull). */
function drawSquids(ctx, ox, oy, z, inView, over) {
  const Q = S.sea && S.sea.sq;
  if (!Q) return;
  const L = SQUID_LOOK, M = R.squid && R.squid.of === S ? R.squid.m : (R.squid = { of: S, m: [] }).m, speed = (typeof UI !== 'undefined' && UI.speed) || 1;
  if (!over && S.time > SQUID.first - 60 && !R.squid.asked && window.SEA_ART) { R.squid.asked = true; for (const n in window.SEA_ART) if (/^(squid|over)-/.test(n)) seaImg(n); } // (its frames, in good time)
  Q.forEach((q, n) => {
    const st = M[n] || (M[n] = { ph: '', t: 0, from: 0, stroke: 0, a: 0, pose: ['swim', 0], hit: -9, hp: 0, x: 0, y: 0, dx: 0, dy: 0, c: [document.createElement('canvas'), document.createElement('canvas')] });
    if (!q.ph) { st.ph = ''; return; }
    const u = q.ph === 'sink' ? null : getE(q.tgt);
    if (!over) { // (once a frame)
      if (st.ph !== q.ph) {
        if (q.ph === 'sink') { st.up0 = st.ph === 'rise' ? clamp(st.t / (SQUID.warn - 0.6), 0, 1) : 1; const [m, k] = st.pose; st.from = m === 'hold' ? L.frames.strike : m === 'strike' ? k : 0; st.stroke = m === 'swim' ? k : 0; }
        if (!st.ph && u) st.a = (u.face || 0) + (u.id & 1 ? 1 : -1) * Math.PI / 2;
        if (st.ph) { st.dx = st.x - q.x; st.dy = st.y - q.y; } // (it meant to be where the sub is: it slides there)
        st.ph = q.ph; st.t = q.t; st.hp = q.hp;
      }
      st.t = clamp(st.t + (R.dt || 0) * speed, q.t, q.t + 0.12); // (between the ticks)
      if (u) { // across the hull it means to take: from whichever side it is on already
        const h = u.rface ?? u.face ?? 0, d1 = wrapAngle(h + Math.PI / 2 - st.a), d2 = wrapAngle(h - Math.PI / 2 - st.a), d = Math.abs(d1) < Math.abs(d2) ? d1 : d2;
        st.a += clamp(d, -2.5 * (R.dt || 0) * speed, 2.5 * (R.dt || 0) * speed);
      }
      if (q.hp < st.hp - 0.01) { st.hit = R.time; } st.hp = q.hp;
      const f = Math.exp(-7 * (R.dt || 0) * speed); st.dx *= f; st.dy *= f; st.x = q.x + st.dx; st.y = q.y + st.dy;
      st.pose = squidPose(q, st, st.t);
    }
    if (!inView(q.x, q.y, 6) || (over && st.pose[0] === 'swim')) return;
    const T = R.time || 0, t = st.t, up = q.ph === 'rise' ? clamp(t / (SQUID.warn - 0.6), 0, 1) : q.ph === 'hold' ? 1 : (st.up0 ?? 1) * clamp(1 - (t - (st.from / L.frames.strike) * L.let * 0.6) / (SQUID.sink - (st.from / L.frames.strike) * L.let * 0.6), 0, 1), e = up * up * (3 - 2 * up);
    const hurt = clamp(1 - (T - st.hit) / 0.35, 0, 1), size = 6 * z * (0.62 + 0.38 * e), px = clamp(Math.ceil((size * R.dpr) / 32) * 32, 96, 640), c = st.c[over ? 1 : 0];
    if (!squidPicture(c, st.pose, over ? 'over-' : 'squid-', px)) return;
    if (e < 0.995 || hurt > 0) { // the dark it comes up through; a torpedo's flash on it
      const g = c.getContext('2d'); g.globalCompositeOperation = 'source-atop';
      if (e < 0.995) { g.fillStyle = `rgba(${L.deep},${0.88 * (1 - e)})`; g.fillRect(0, 0, px, px); }
      if (hurt > 0) { g.fillStyle = `rgba(255,232,206,${0.5 * hurt * hurt})`; g.fillRect(0, 0, px, px); }
      g.globalCompositeOperation = 'source-over';
    }
    const grip = q.ph === 'hold' ? 1 : 0, jolt = hurt * 0.07 * Math.sin(T * 60), back = (1 - e) * 1.5; // (it comes at the sub from behind its own arms, and sinks back)
    const sway = grip ? Math.sin(st.t * 2.1) * 0.03 : 0, x = ox + (st.x + jolt - Math.cos(st.a) * back) * z, y = oy + (st.y - 0.35 * (u && q.ph === 'hold' ? u.alt || 0 : e) - Math.sin(st.a) * back) * z;
    ctx.save();
    ctx.globalAlpha *= clamp(e * 2.4, 0, 1);
    ctx.translate(x, y); ctx.rotate(st.a + sway);
    if (over) { ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = z * 0.1 * R.dpr; ctx.shadowOffsetY = z * 0.05 * R.dpr; } // (its arms' shadow on the hull)
    ctx.drawImage(c, -size * 0.55, -size * 0.5, size, size);
    ctx.restore();
    if (over && grip) { // air squeezed out of the hull
      for (let k = 0; k < 9; k++) { const f = (st.t * 0.7 + k * 0.37) % 1, h = hash2(k, Math.floor(st.t * 0.7 + k * 0.37), 77), g = hash2(k, 3, 78); ctx.fillStyle = `rgba(214,240,246,${0.55 * (1 - f)})`; ctx.beginPath(); ctx.arc(x + (h - 0.5) * z * 1.1 + Math.sin(f * 7 + k) * z * 0.06, y + (g - 0.5) * z * 0.6 - f * z * 1.1, z * (0.02 + 0.035 * h) * (0.6 + f), 0, Math.PI * 2); ctx.fill(); }
      if (!R.clean) { // how much it still takes to drive it off
        const bw = z * 1.3, bh = Math.max(3, z * 0.09), bx = ox + q.x * z - bw / 2, by = oy + (q.y - 1.5) * z;
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = L.lit; ctx.fillRect(bx, by, bw * clamp(q.hp / SQUID.hp, 0, 1), bh);
      }
    }
  });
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
    : `<b>The giant squid has your ${name}: ${left} s left.</b> ${q.hp > SUB.pike.sub ? Math.ceil(q.hp / SUB.pike.sub) + ' torpedoes from Pikes drive' : '1 torpedo from a Pike drives'} it off, or ${Math.max(1, Math.ceil(q.hp / SUB.turret.dmg))} from Torpedo Turrets in reach. One turret alone is too slow for a Pike or a Cargo Sub.`;
  if (!fresh) return;
  $('sea-alarm-off').hidden = q.ph !== 'rise';
  $('sea-alarm-off').onclick = () => subQuietAct([u.id], true);
  $('sea-alarm-home').hidden = q.ph !== 'rise';
  $('sea-alarm-home').onclick = () => act('craftHome', [u.id], (ok) => { sfx(ok ? 'order' : 'error'); toast(ok ? `The ${name} turns back for its Sub Pen.` : 'It is on its way home already.', ok ? 'info' : 'warn'); });
  $('sea-alarm-show').onclick = () => { const v = getE(u.id); if (v) { sfx('click'); goToAlert(Math.floor(v.x), Math.floor(v.y)); } };
}

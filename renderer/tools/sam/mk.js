// Browser side of mock.js: a desert stage with a row of defences (Pulse Turret, Flak Gun, the SAM Launcher's tile)
// and an enemy bomber overhead, and the hooks that draw an option's SAM art where the game would: its base as the
// building's art (the 'sam' type, a copy of the Flak Gun's numbers), its head turned to its aim with the rounds still
// in it, its launch flash on the firing tube, and a round in flight (sprite turned along its path; trail and exhaust
// glow in code, as the game's other missiles).
window.MK = (function () {
  const O = { spots: {}, ids: {}, A: {}, cfg: null, orig: null };
  const load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); ok(c); }; im.onerror = () => ok(null); im.src = src; });
  const keep = () => { if (!O.orig) O.orig = { drawBuilding, drawAirLayer }; };
  const restore = () => { keep(); window.drawBuilding = O.orig.drawBuilding; window.drawAirLayer = O.orig.drawAirLayer; };
  const SC = 1.3, AN = [0.5, 0.615];

  function newGame(o) {
    startNewGame(Object.assign({ seed: 11, difficulty: 'normal', mode: 'versus', size: 4, rough: 0, rich: 1, shape: 0, nuke: true, mega: true, biome: 'desert', players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'off' }, o));
    try { closeBriefing(); } catch (e) { /* */ }
    setTodMode('day');
    for (const P of S.players) P.aiT = 1e9;
  }
  O.stage = () => {
    if (!BDEFS.sam) BDEFS.sam = Object.assign({}, BDEFS.flak, { name: 'SAM Launcher' });
    newGame({});
    const L = getE(S.players[ME].lander), x0 = Math.floor(L.x) + 7, y0 = Math.floor(L.y) + 1, e0 = S.elev[tIdx(L.x | 0, L.y | 0)];
    for (let j = y0 - 6; j <= y0 + 4; j++) for (let i = x0 - 6; i <= x0 + 6; i++) {
      if (!inMap(i, j)) continue; const t = tIdx(i, j); if (S.bAt[t]) continue;
      S.terrain[t] = T_GROUND; S.elev[t] = e0; S.ramp[t] = 0; S.res[t] = 0; S.amt[t] = 0; S.owner[t] = ME; S.road[t] = 0; if (S.rail) S.rail[t] = 0; if (typeof clearDecor === 'function') clearDecor(t);
    }
    computeZones();
    const tur = addBuilding(ME, 'turret', x0 - 2, y0, true), flak = addBuilding(ME, 'flak', x0 + 2, y0, true), sam = addBuilding(ME, 'sam', x0, y0, true);
    // the enemy bomber, flying in from the top right over the row
    const u = addBot(1, 'bomber', x0 + 3.4, y0 - 3.6); u.flight = true; u.alt = 1; u.face = Math.PI * 0.8; u.rface = u.face; u.bat = 80;
    O.ids = { tur: tur.id, flak: flak.id, sam: sam.id, bomber: u.id };
    const aimAt = (b) => Math.atan2(u.y - (b.y + 0.5), u.x - (b.x + 0.5));
    tur.aim = aimAt(tur) + 2.2; flak.aim = aimAt(flak); sam.aim = aimAt(sam);
    bakeMap(); hdReset();
    O.spots = { row: [x0 + 0.5, y0 - 0.6], sam: [x0 + 0.5, y0 + 0.2] };
    return { x0, y0 };
  };
  O.view = (spot, z) => { const p = O.spots[spot]; R.cam.z = z; centerOn(p[0], p[1]); };

  // cfg: { v, cap, load, fire (0..1 progress of the round in flight; null: none), tube, flash (0..5: flash frame; null) }
  const cellSz = 256, NF = 6;
  const P = (geo, x0, y0, sz) => [x0 + geo[0] * sz, y0 + geo[1] * sz];
  // where the firing tube's mouth, a point one unit along it and its breech are on screen
  function tubeAt(b) {
    const c = O.cfg, q = O.at || worldToScreen(b.x + 0.5, b.y + 0.5), s = O.atS || R.cam.z, sz = s * SC, x0 = q.x - AN[0] * sz, y0 = q.y - AN[1] * sz;
    const dir = ((Math.round(b.aim / (Math.PI / 8)) % 16) + 16) % 16, M = O.muz;
    if (c.v === 'b') { const k = M.cells[c.tube]; return { m: P(k.cell, x0, y0, sz), f: P(k.up, x0, y0, sz), b: P(k.cell, x0, y0, sz), up: true }; }
    const t = M.head[dir][c.tube];
    return { m: P(t.muzzle, x0, y0, sz), f: P(t.fwd, x0, y0, sz), b: P(t.breech, x0, y0, sz) };
  }
  function sheetFrame(ctx, sheet, k, x, y, ang, size, comp) {
    if (!sheet) return;
    ctx.save(); if (comp) ctx.globalCompositeOperation = comp; ctx.translate(x, y); ctx.rotate(ang);
    ctx.drawImage(sheet.img, k * cellSz, 0, cellSz, cellSz, -size / 2, -size / 2, size, size); ctx.restore();
  }
  function hookAll() {
    window.drawBuilding = function (ctx, type, cx, cy, s, owner, b) {
      if (type !== 'sam') return O.orig.drawBuilding.apply(this, arguments);
      if (!O.cfg) return; // (today: nothing on the SAM's tile)
      O.at = { x: cx, y: cy }; O.atS = s;
      const base = (O.A[`sam@${owner}`]);
      if (base) drawArt(ctx, base, cx, cy, s);
      const dir = ((Math.round((b ? b.aim : 0) / (Math.PI / 8)) % 16) + 16) % 16;
      const head = O.cfg.v === 'b' ? O.A['sam-head-' + dir] : O.A[`sam-head-${dir}-${O.cfg.load}`];
      if (head) drawArt(ctx, head, cx, cy, s);
      if (b && O.cfg.flash !== null && O.cfg.flash !== undefined) {
        const t = tubeAt(b), ang = Math.atan2(t.f[1] - t.m[1], t.f[0] - t.m[0]), fs = s * 0.7 * 1.3;
        sheetFrame(ctx, O.A['sam-backblast'], O.cfg.flash, t.up ? t.m[0] : t.b[0], t.up ? t.m[1] : t.b[1], t.up ? -Math.PI / 2 : ang + Math.PI, fs);
        sheetFrame(ctx, O.A['sam-muzzle'], O.cfg.flash, t.m[0], t.m[1], t.up ? -Math.PI / 2 : ang, fs);
      }
    };
    window.drawAirLayer = function (ctx, ox, oy, z, inView) {
      O.orig.drawAirLayer.apply(this, arguments);
      const c = O.cfg, b = getE(O.ids.sam), u = getE(O.ids.bomber);
      if (!c || c.fire === null || c.fire === undefined || !b || !u) return;
      const t = tubeAt(b), tgt = worldToScreen(u.x, u.y), k = c.fire;
      // the path: out of the tube along it (B: straight up out of its cell), curving round onto the bomber
      const d = Math.hypot(t.f[0] - t.m[0], t.f[1] - t.m[1]) || 1, ux = (t.f[0] - t.m[0]) / d, uy = (t.f[1] - t.m[1]) / d;
      const reach = Math.hypot(tgt.x - t.m[0], tgt.y - t.m[1]);
      const c1 = t.up ? [t.m[0], t.m[1] - z * 3] : [t.m[0] + ux * reach * 0.45, t.m[1] + uy * reach * 0.45 - z * 0.8];
      const at = (q) => [(1 - q) * (1 - q) * t.m[0] + 2 * (1 - q) * q * c1[0] + q * q * tgt.x, (1 - q) * (1 - q) * t.m[1] + 2 * (1 - q) * q * c1[1] + q * q * tgt.y];
      // the smoke trail, thick and fading behind it
      ctx.save(); ctx.lineCap = 'round';
      const n = 28;
      for (let i = 0; i < n; i++) {
        const q0 = k * i / n, q1 = k * (i + 1) / n, a = at(q0), bq = at(q1), age = 1 - i / n;
        ctx.strokeStyle = `rgba(235,232,226,${0.55 * (1 - age * 0.7)})`; ctx.lineWidth = z * (0.06 + 0.14 * age);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(bq[0], bq[1]); ctx.stroke();
      }
      ctx.restore();
      const p = at(k), p2 = at(Math.min(1, k + 0.02)), ang = Math.atan2(p2[1] - p[1], p2[0] - p[0]);
      const fl = O.A['sam-missile-flame'], mis = O.A['sam-missile@' + b.owner];
      if (fl) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawArtRaw(ctx, fl, p[0], p[1], z * 0.75, ang); ctx.restore(); }
      { const g = ctx.createRadialGradient(p[0] - Math.cos(ang) * z * 0.3, p[1] - Math.sin(ang) * z * 0.3, 0, p[0] - Math.cos(ang) * z * 0.3, p[1] - Math.sin(ang) * z * 0.3, z * 0.45);
        g.addColorStop(0, 'rgba(255,220,150,0.55)'); g.addColorStop(1, 'rgba(255,160,60,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(p[0] - z, p[1] - z, 2 * z, 2 * z); ctx.restore(); }
      if (mis) drawArtRaw(ctx, mis, p[0], p[1], z * 0.75, ang);
    };
  }
  // art: { key: dataURL }, night: { key: dataURL } (the re-lit night versions), muz: the option's sam-muzzles.json
  O.apply = async (cfg, art, night, muz) => {
    restore();
    O.A = {}; O.cfg = cfg; O.muz = muz;
    for (const [k, src] of Object.entries(art || {})) {
      const c = await load(src); if (!c) continue;
      const sheet = /muzzle|backblast/.test(k), flat = /missile/.test(k);
      O.A[k] = { img: c, scale: sheet || flat ? 0 : SC, anchor: sheet || flat ? '' : AN, shadow: false, key: k };
    }
    for (const [k, src] of Object.entries(night || {})) {
      const c = await load(src); if (!c || !O.A[k]) continue;
      O.A[k].todv = { night: { img: c, scale: O.A[k].scale, anchor: O.A[k].anchor, key: k, relit: true } };
    }
    const b = getE(O.ids.sam); if (b && cfg) { b.aim = cfg.aim !== undefined ? cfg.aim : b.aim; }
    hookAll();
    bakeMap(); hdReset(); try { bakeGlow(); } catch (e) { /* */ }
    R.dirty = true;
  };
  return O;
})();

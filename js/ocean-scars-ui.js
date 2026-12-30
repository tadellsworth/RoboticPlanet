'use strict';
/*
 * The Gray Sound's War scars, as its sea life shows them (the owner's ask, Dec 25 2026; ART_GUIDE, The Gray Sound). Pictures
 * from the same models as the living (renderer/tools/render_scars.sh, art/sea/life-…-dead, sea-bones-…, kelp-…t and -…r).
 *
 * - The dead (seaDie, drawSeaDead): a small fish or one of the big ones caught in a blast is thrown by it, rolls belly up,
 *   sinks to the floor and lies there on its side a minute or so. Its shoal goes on without it, and fills up again in time.
 *   A shark only swims off (js/ocean-life-ui.js).
 * - Their bones (seaBones, drawSeaBones): the game's own, as on every other world (S.bones, scarFauna in js/sim.js: the same
 *   on every device, kept in saves, on the open floor only). Fish come down where they are going to be, and as they go the
 *   bones show.
 * - The kelp (kelpHurt, kelpShown): a clump a blast has reached (S.ash, S.crater) is torn, its lanterns out, then grows back
 *   as the ground heals (warHeal, js/warfx.js; a light scorch as the game fades it). Drawn by js/ocean-kelp-ui.js. The Fiber
 *   in it is never touched, and the hiding kelp never tears: it still hides robots.
 *
 * Looks only, as the animals are: read from S, never written to it. War scars Off (scarLevel): none of it.
 */

const SEA_DEAD = {
  kill: { torphit: 0.75, nuke: 9, collapse: 0.9 }, // how far off (tiles) what goes off kills them; a 'boom' by its size (boom times that)
  boom: 1.3, big: 0.8,  // (a big one is tougher: that share of it)
  most: 170,            // dead ones kept at once
  roll: 0.95, sink: [3.4, 6], lie: [45, 85], fade: 5, // seconds: to roll over, to sink, to lie there, and to go
  still: { silver: 4, lantern: 4, big: 9 }, n: { silver: 8, lantern: 8, big: 12 }, // which of its pictures is it on its side, and how many there are
  calm: 40, every: 5,   // seconds after its last loss that a shoal starts to fill up, and between one new fish and the next
  tone: [[0.3, 0.44, 0.49], [0.56, 0.7, 0.76], [0.92, 0.96, 0.98]], // the light they are in: lying in the dark, sinking, by a lamp
  list: [], of: null, bones: new WeakMap(), pics: new Map(),
};

/* ------------------------------------------------------------------ the bones */

/** What lies where the game says an animal died (e of S.bones): [{ x, y, a, pic, w (tiles across), kind }], always the same for the same e: a few of a shoal, or now and then a big one. */
function seaBones(e) {
  const X = Math.round(e.x * 100), Y = Math.round(e.y * 100), h = (k) => hash2(X, Y + k * 131, 851), a = (e.a / 64) * Math.PI * 2, out = [];
  if (e.k && h(1) < 0.3) return [{ x: e.x, y: e.y, a, pic: h(2) < 0.5 ? 'g1' : 'g2', w: LIFE.big.wide, kind: 'big' }];
  const kind = h(3) < 0.72 ? 'silver' : 'lantern', n = 2 + Math.floor(h(4) * (e.k ? 4 : 3));
  for (let k = 0; k < n; k++) {
    const b = a + k * 2.4 + h(k + 10), d = k ? 0.2 + 0.24 * h(k + 20) : 0.06;
    out.push({ x: e.x + Math.cos(b) * d, y: e.y + Math.sin(b) * d * 0.8, a: a + (h(k + 30) - 0.5) * 4.4, pic: kind === 'silver' ? 'a' + (1 + Math.floor(h(k + 40) * 4)) : 'b' + (1 + Math.floor(h(k + 40) * 2)), w: LIFE.kinds[kind].body * 1.2 * (0.92 + 0.22 * h(k + 50)), kind });
  }
  return out;
}

/** The bones in view, on the floor under everything (drawLife; on Saver too): each lot comes up out of the fish it was as that goes. */
function drawSeaBones(ctx, ox, oy, z, v0, v1) {
  const D = SEA_DEAD, L = S.bones;
  if (!L || !L.length || z < 10 || D.of !== S) return;
  ctx.save(); ctx.imageSmoothingEnabled = true; const al = ctx.globalAlpha * clamp((z - 10) / 8, 0, 1);
  for (const e of L) {
    if (e.x < v0.x - 1 || e.x > v1.x + 1 || e.y < v0.y - 1 || e.y > v1.y + 1) continue;
    const B = D.bones.get(e), t = tIdx(Math.floor(e.x), Math.floor(e.y)), k = !B ? 0 : B.at < 0 ? 1 : clamp((LIFE.t - B.at) / D.fade, 0, 1);
    if (k <= 0 || S.road[t] || S.bAt[t] || (S.rail && S.rail[t]) || seaDome(t)) continue;
    ctx.globalAlpha = al * k;
    for (const q of B.list) {
      const w = q.w * z, P = seaBonePic(q.pic, w * (R.dpr || 1), q.kind === 'big');
      if (!P) continue;
      ctx.save(); ctx.translate(ox + q.x * z, oy + q.y * z); ctx.rotate(q.a); ctx.drawImage(P, -w * 0.55, -w * 0.55, w * 1.1, w * 1.1); ctx.restore();
    }
  }
  ctx.restore();
}
/** Skeleton `pic` as it is seen down here, to draw `px` wide (kept at a few sizes, so it doesn't shimmer): in the sea's light, the silt dark about it. Null till the art is in. */
function seaBonePic(pic, px, big) {
  const D = SEA_DEAD, n = (big ? [96, 160, 256] : [24, 36, 52, 76, 112]).find((s, k, A) => s >= px || k === A.length - 1), key = pic + '/' + n; let c = D.pics.get(key);
  if (c) return c;
  const img = seaImg('sea-bones-' + pic);
  if (!img) return null;
  const m = Math.round(n * 0.05), W = n + 2 * m, o = document.createElement('canvas'), r = o.getContext('2d'); o.width = o.height = n; r.imageSmoothingQuality = 'high'; r.drawImage(img, 0, 0, n, n);
  r.globalCompositeOperation = 'source-atop'; r.fillStyle = 'rgba(58,92,98,0.4)'; r.fillRect(0, 0, n, n); // (pale, but in the water's own light)
  c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d');
  g.shadowColor = 'rgba(2,8,12,0.95)'; g.shadowBlur = n * 0.09; g.drawImage(o, m, m); g.shadowColor = 'transparent'; g.drawImage(o, m, m);
  D.pics.set(key, c);
  return c;
}

/** The game has left new bones since the last frame: fish come down there, the ones just killed near by if there are any, and the bones show once those are gone. (Those of a game just loaded are there already; `plain`: no animals on this Graphics step, so the bones show at once.) */
function seaBonesNew(plain) {
  const D = SEA_DEAD, L = S.bones || [];
  if (D.of !== S) { D.of = S; D.list = []; for (const e of L) D.bones.set(e, { at: -1, list: seaBones(e) }); return; }
  for (let k = L.length - 1; k >= 0 && !D.bones.has(L[k]); k--) {
    const e = L[k], list = seaBones(e), lie = lerp(D.lie[0], D.lie[1], lifeRnd()); let till = -1;
    if (!plain) for (const q of list) {
      let near = null, nd = 1.6;
      for (const o of D.list) { const d = Math.hypot(o.x1 - q.x, o.y1 - q.y); if (o.kind === q.kind && !o.bone && LIFE.t - o.t0 < 0.6 && d < nd) { nd = d; near = o; } }
      if (!near) { const a = lifeRnd() * 6.283; near = seaDeadNew(q.kind, q.x + Math.cos(a) * 0.4, q.y + Math.sin(a) * 0.4, q.a + (lifeRnd() - 0.5) * 2, q.x, q.y, true); }
      near.x1 = q.x; near.y1 = q.y; near.a1 = near.a0 + lifeTurn(q.a - near.a0); near.bone = true; near.rest = true; near.lie = lie; near.size = q.w / (q.kind === 'big' ? LIFE.big.wide : LIFE.kinds[q.kind].body * 1.2);
      till = Math.max(till, near.t0 + near.sink + lie);
    }
    D.bones.set(e, { at: till, list });
  }
}

/* ------------------------------------------------------------------ the kelp */

const KELP_HURT = { torn: 0.33, back: 0.8, fade: [0.16, 0.5, 7], glow: [1, 0, 0.3], bits: 12, secs: 2.2, of: null, m: new Map(), fly: [], view: null, asked: false }; // how far healed a clump is no longer torn, and is whole again; seconds a change takes (to torn, to battered, to a step further back); how much light it gives, whole, torn and growing back

/** How far tile t's scars have healed, 0 to 1 (1: none left, or none there). */
function kelpHealed(t) {
  const a = S.ash[t], c = S.crater[t];
  return !a && !c ? 1 : a >= SCARS.good || c ? warHeal(t) : Math.max(1 - a / SCARS.light, warHeal(t));
}
/** The clump on tile t: 0 whole, 1 torn by a blast, 2 growing back, or battered by one on the next tile. */
function kelpHurt(t) {
  if (!S.ash) return 0;
  const K = KELP_HURT, h = kelpHealed(t), i = t % S.W;
  if (h < K.back) return h < K.torn ? 1 : 2;
  return (i > 0 && kelpHealed(t - 1) < K.torn) || (i < S.W - 1 && kelpHealed(t + 1) < K.torn) || (t >= S.W && kelpHealed(t - S.W) < K.torn) || (t + S.W < S.ash.length && kelpHealed(t + S.W) < K.torn) ? 2 : 0;
}

/** A frame's look at the fields begins (drawKelp): the view it had, and their pictures sent for at the first blast. */
function kelpHurtTick(v0, v1) {
  const K = KELP_HURT;
  if (K.of !== S) { K.of = S; K.m.clear(); K.fly = []; K.view = null; K.asked = false; }
  if (!K.asked && S.scarN && window.SEA_ART) { K.asked = true; for (const n in window.SEA_ART) if (/^kelp-\d-\d[ab]?[tr]/.test(n)) seaImg(n); }
  K.was = K.view; K.view = [v0.x - 1, v0.y - 1, v1.x + 1, v1.y + 3];
}

/** What to draw for the clump on tile t, picture `name` when it's whole: { name, old (what it was, while it changes, or ''), m (how far through that, 0 to 1), glow (its light, 0 to 1) }. */
const _kelpNow = { name: '', old: '', m: 1, glow: 1 };
function kelpNow(t, name) {
  const K = KELP_HURT, W = _kelpNow, T = R.time; let e = K.m.get(t);
  W.name = name; W.old = ''; W.m = W.glow = 1;
  const k = kelpHurt(t);
  if (!k && !e) return W;
  const pic = (h) => { if (!h) return name; const st = name.slice(7), n = st === '1' || st === '0' ? name.slice(0, 7) + '0' : name + (h === 1 ? 't' : 'r'); return seaImg(n) ? n : name; };
  if (!e) K.m.set(t, (e = { k: 0, was: 0, at: -99 }));
  if (e.k !== k) {
    const i = t % S.W, j = (t / S.W) | 0, V = K.was, saw = V && i > V[0] && i < V[2] && j > V[1] && j < V[3];
    if (saw && k === 1 && e.k !== 1 && K.fly.length < 60) K.fly.push({ t, at: T });
    e.was = e.k; e.k = k; e.at = saw ? T : -99; // (one that comes into view is as it is already)
  }
  const m = clamp((T - e.at) / K.fade[e.k === 1 ? 0 : e.k === 2 && !e.was ? 1 : 2], 0, 1);
  W.name = pic(e.k); W.glow = lerp(K.glow[e.was], K.glow[e.k], m);
  if (m < 1) { W.old = pic(e.was); W.m = m; if (W.old === W.name) { W.old = ''; W.m = 1; } } else if (!e.k) K.m.delete(t);
  return W;
}

/** The shreds that fly off a clump as it's torn: thrown out, then sinking away down the current. */
function drawKelpBits(ctx, ox, oy, z) {
  const K = KELP_HURT, T = R.time;
  if (!K.fly.length) return;
  K.fly = K.fly.filter((f) => T - f.at < K.secs && T >= f.at);
  if (z < 14) return;
  for (const f of K.fly) {
    const i = f.t % S.W, j = (f.t / S.W) | 0, p = (T - f.at) / K.secs;
    for (let k = 0; k < K.bits; k++) {
      const h = (n) => hash2(f.t, k * 7 + n, 5561), a = h(0) * 6.283, d = (0.25 + 0.75 * h(1)) * (1 - Math.exp(-p * 5)), x = ox + (i + 0.6 + Math.cos(a) * d + 0.35 * p) * z, y = oy + (j + 0.25 + Math.sin(a) * d * 0.75 + 0.18 * p * p) * z, l = z * (0.05 + 0.08 * h(2)), w = l * 0.28;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + (h(3) - 0.5) * 9 * (1 - Math.exp(-p * 3))); ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p * 5 + k))); ctx.globalAlpha = Math.min(1, (1 - p) * 1.8);
      ctx.fillStyle = `rgb(${['86,104,50', '58,78,44', '112,102,52'][k % 3]})`; ctx.beginPath(); ctx.moveTo(-l, 0); ctx.quadraticCurveTo(-l * 0.2, -w * 1.6, l, w * 0.3); ctx.quadraticCurveTo(0, w * 1.5, -l, 0); ctx.fill(); ctx.restore();
    }
  }
}

/* ------------------------------------------------------------------ the dead */

/** A dead fish of `kind` at (x, y), its head to `a`, thrown the way of (fx, fy); `dim`: it comes out of the dark above. */
function seaDeadNew(kind, x, y, a, fx, fy, dim) {
  const D = SEA_DEAD, big = kind === 'big', q = { kind, x0: x, y0: y, a0: a, t0: LIFE.t, sink: lerp(D.sink[0], D.sink[1], lifeRnd()) * (big ? 1.5 : 1), lie: lerp(D.lie[0], D.lie[1], lifeRnd()), p: lifeRnd() * 6.283, size: 1, dim, bone: false };
  q.x1 = fx; q.y1 = fy; q.a1 = a + (lifeRnd() - 0.5) * (big ? 1 : 3.4); q.lift = big ? 0.24 : 0.07 + 0.09 * lifeRnd();
  const i = Math.floor(fx), j = Math.floor(fy), t = inMap(i, j) ? tIdx(i, j) : -1;
  q.rest = t >= 0 && S.terrain[t] === T_GROUND && !S.bAt[t] && !(S.cave && S.cave[t]) && lifeOpen(fx, fy, 0); // (over a trench, a building or rock it goes out of sight before it lies anywhere)
  D.list.push(q);
  if (D.list.length > D.most) D.list.splice(0, D.list.length - D.most);
  return q;
}

/** What went off (f of S.fx) kills the animals it catches: how far off, in tiles; 0: nothing does, or War scars are off. */
function seaKills(f) {
  if (!S.ash) return 0;
  return f.type === 'boom' ? (f.r || 0.6) * SEA_DEAD.boom : SEA_DEAD.kill[f.type] || 0;
}

/** Everyone within `r` of (x, y) dies (lifeHear, js/ocean-life-ui.js): the small fish where they are; of a shoal out of view only its number goes down. */
function seaDie(x, y, r) {
  const L = LIFE;
  for (const G of L.shoals) {
    if (G.K.reef) continue; // (the reef's fish dart off, all of them: js/ocean-reef-life-ui.js)
    if (Math.hypot(G.x - x, G.y - y) > r + G.span + 1.2) continue;
    if (!G.awake) { const c = Math.cos(G.a), s = Math.sin(G.a); for (const q of G.fish) { q.x = G.x + c * q.u - s * q.s; q.y = G.y + s * q.u + c * q.s; } }
    const left = G.fish.filter((q) => {
      const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy);
      if (d > r) return true;
      const k = (0.08 + 0.75 * lifeRnd()) * (1.15 - d / r), a = Math.atan2(dy, dx) + (lifeRnd() - 0.5) * 0.9;
      if (G.awake) seaDeadNew(G.kind, q.x, q.y, q.a, q.x + Math.cos(a) * k + 0.12, q.y + Math.sin(a) * k - 0.04).size = q.size;
      (G.lost || (G.lost = [])).push(q);
      return false;
    });
    if (left.length < G.fish.length) { G.fish = left; G.fill = L.t + SEA_DEAD.calm; }
  }
  L.bigs = L.bigs.filter((o) => {
    if (Math.hypot(o.x - x, o.y - y) > r * SEA_DEAD.big) return true;
    const a = Math.atan2(o.y - y, o.x - x); seaDeadNew('big', o.x, o.y, o.a, o.x + Math.cos(a) * 0.35, o.y + Math.sin(a) * 0.35); L.bigBack = L.t + SEA_DEAD.calm * 3;
    return false;
  });
}

/** Once a frame: shoals fill up again where it's quiet, each new fish swimming in from out of view; another big one comes in time; the dead long gone are forgotten. v0, v1: the tiles in view. */
function seaLifeBack(v0, v1) {
  const L = LIFE, D = SEA_DEAD, out = (x, y, m) => x < v0.x - m || x > v1.x + m || y < v0.y - m || y > v1.y + m;
  for (const G of L.shoals) {
    if (!G.lost || !G.lost.length || L.t < G.fill) continue;
    if (!G.awake) { G.fish.push(G.lost.pop()); G.fill = L.t + D.every * 0.5; continue; }
    const w = lifeRnd() * 8 - 4, far = (p) => Math.hypot(p[0] - G.x, p[1] - G.y), e = [[v0.x - 0.7, G.y + w], [v1.x + 0.7, G.y + w], [G.x + w, v0.y - 0.7], [G.x + w, v1.y + 0.7]].filter(([x, y]) => lifeOpen(x, y, 0.2)).sort((p, q) => far(p) - far(q))[0];
    if (!e || far(e) > 16) { G.fill = L.t + 1; continue; }
    const q = G.lost.pop(); q.x = e[0]; q.y = e[1]; q.a = Math.atan2(G.y - q.y, G.x - q.x); q.w = q.scare = q.wait = 0; q.v = G.v; G.fish.push(q); G.fill = L.t + D.every;
  }
  if (L.bigBack && L.t > L.bigBack) { const [x, y] = lifeSpot(null, 0.8); if (out(x, y, 1.5)) { L.bigs.push(lifeOneBig(x, y)); L.bigBack = L.bigs.length < L.bigN ? L.t + D.calm : 0; } }
  while (D.list.length && L.t - D.list[0].t0 > 160) D.list.shift();
}

/** Dead fish q now: { x, y, a, f (its picture, a fraction between two), h (how high off the floor), al (how solid) }; null: it's gone. */
function seaDeadAt(q) {
  const D = SEA_DEAD, t = LIFE.t - q.t0, big = q.kind === 'big', k = big ? 2.2 : 1, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  if (t < 0) return null;
  const down = clamp(t / q.sink, 0, 1), fall = sm(down), end = q.rest ? q.sink + q.lie : q.sink * 0.8, al = Math.min(q.dim ? sm(t / 1.2) : 1, 1 - sm((t - end) / (q.rest ? D.fade : q.sink * 0.2)));
  if (al <= 0) return null;
  const go = q.bone ? 0.55 * (1 - Math.exp(-t * 2.4 / k)) + 0.45 * fall : 0.75 * (1 - Math.exp(-t * 2.4 / k)) + 0.25 * fall; // (thrown, then drifting down)
  const sway = (1 - down) * Math.min(1, t) * (big ? 0.05 : 0.045) * Math.sin(t * 2.1 / Math.sqrt(k) + q.p), top = D.n[q.kind] - 1, still = D.still[q.kind];
  const over = sm(t / (D.roll * k)) * top, f = lerp(over, still, sm((down - 0.55) / 0.45)) + (down < 1 && t > D.roll * k ? 0.5 * (1 - down) * Math.sin(t * 1.7 + q.p) : 0); // (belly up, and onto its side as it touches the floor)
  return { x: lerp(q.x0, q.x1, go) + sway, y: lerp(q.y0, q.y1, go) + sway * 0.4, a: lerp(q.a0, q.a1, 0.5 * (1 - Math.exp(-t * 1.6 / k)) + 0.5 * fall) + sway * 2, f: clamp(f, 0, top), h: q.lift * (1 - fall) + 0.012, al, down };
}

/** The dead of `kind` at n pixels a picture: across, it rolling over; down, as bright as each of SEA_DEAD.tone, and its soft shadow. Null till the art is in. */
function seaDeadSheet(kind, n) {
  const D = SEA_DEAD, key = kind + n; let e = D.pics.get(key);
  if (e) return e;
  const img = seaImg(`life-${kind}-dead`), N = D.n[kind];
  if (!img) return null;
  const s = img.width / 4, c = document.createElement('canvas'), g = c.getContext('2d'), rows = D.tone.length + 1, fish = document.createElement('canvas'), q = fish.getContext('2d'), row = document.createElement('canvas'), r = row.getContext('2d');
  c.width = fish.width = row.width = N * n; c.height = n * rows; fish.height = row.height = n; q.imageSmoothingQuality = r.imageSmoothingQuality = g.imageSmoothingQuality = 'high';
  for (let k = 0; k < N; k++) q.drawImage(img, (k % 4) * s, ((k / 4) | 0) * s, s, s, k * n, 0, n, n);
  for (let y = 0; y < rows; y++) {
    r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, N * n, n); r.drawImage(fish, 0, 0);
    if (y === rows - 1) { // its shadow: made small and drawn large again, so its edge is soft
      const h = Math.max(4, Math.round(n / 5)), b = document.createElement('canvas'), o = b.getContext('2d'); b.width = h * N; b.height = h; o.imageSmoothingQuality = 'high';
      r.globalCompositeOperation = 'source-in'; r.fillStyle = 'rgb(2,8,12)'; r.fillRect(0, 0, N * n, n); o.drawImage(row, 0, 0, b.width, h); g.drawImage(b, 0, y * n, N * n, n); continue;
    }
    r.globalCompositeOperation = 'multiply'; r.fillStyle = `rgb(${D.tone[y].map((v) => Math.round(v * 255))})`; r.fillRect(0, 0, N * n, n);
    r.globalCompositeOperation = 'destination-in'; r.drawImage(fish, 0, 0); g.drawImage(row, 0, y * n);
  }
  e = { c, n }; D.pics.set(key, e);
  return e;
}

/** The dead: `over` false their shadows and those lying on the floor (under the robots), true those still sinking (over them). */
function drawSeaDead(ctx, ox, oy, z, v0, v1, over) {
  const D = SEA_DEAD, dpr = R.dpr || 1;
  if (z < 9 || !D.list.length) return;
  ctx.save(); ctx.imageSmoothingEnabled = true; const al = ctx.globalAlpha;
  for (const q of D.list) {
    if (q.x1 < v0.x - 1.5 || q.x1 > v1.x + 1.5 || q.y1 < v0.y - 1.5 || q.y1 > v1.y + 1.5) continue;
    const p = seaDeadAt(q), high = p && p.down < 0.8;
    if (!p || (over && !high)) continue;
    const big = q.kind === 'big', w = (big ? LIFE.big.wide : LIFE.kinds[q.kind].body * 1.2) * z * q.size, n = big ? LIFE.big.px : LIFE.sizes.find((s) => s >= w * dpr) || LIFE.sizes[LIFE.sizes.length - 1], P = seaDeadSheet(q.kind, n);
    if (!P) continue;
    const a = Math.floor(p.f), f = p.f - a, put = (row, k) => { // (a small one shows the nearest picture; the big one one fading into the next)
      if (!big) { ctx.globalAlpha = al * p.al * k; ctx.drawImage(P.c, Math.round(p.f) * n, row * n, n, n, -w / 2, -w / 2, w, w); return; }
      for (let m = 0; m < (f > 0.02 ? 2 : 1); m++) { ctx.globalAlpha = al * p.al * k * (m ? f : 1); ctx.drawImage(P.c, (a + m) * n, row * n, n, n, -w / 2, -w / 2, w, w); }
    };
    ctx.save(); ctx.translate(ox + p.x * z, oy + p.y * z);
    if (!over) {
      if (z >= 24) { ctx.save(); ctx.translate((p.h * 0.55 + 0.012) * z, (p.h + 0.012) * z); ctx.rotate(p.a); put(D.tone.length, 0.55); ctx.restore(); }
      if (high) { ctx.restore(); continue; }
    }
    ctx.rotate(p.a);
    const lamp = LIFE.things.some((o) => o.lamp && Math.hypot(o.x - p.x, o.y - p.y) < 0.95) ? 1 : 0; q.lit = (q.lit || 0) + (lamp - (q.lit || 0)) * Math.min(1, (R.dt || 0) * 5);
    const low = clamp((p.down - 0.5) * 2, 0, 1); put(1, 1); if (low > 0.02) put(0, low); if (q.lit > 0.03) put(2, q.lit); // (darker the deeper it gets, but for a lamp)
    ctx.restore();
  }
  ctx.restore();
}

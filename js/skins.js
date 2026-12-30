'use strict';
/*
 * Skins (the owner, Dec 29 2026): paint for your army robots and your Command Base, each earned with a medal (SKINS in
 * js/defs.js: id, name, medal). Looks only: nothing in the game asks about them.
 *
 * No pictures to load: the paint goes over the pictures there are, the first time one is asked for (skinPaint). Where the
 * first two teams' versions of a picture differ (@0 cyan, @1 red) are the team lights, and those are left as they are, so
 * whose a robot is stays plain on every skin; on the pale skins they're made deeper, with a dark line around them. Treads,
 * wheels and small colored parts keep their own look too. The time of day's re-lit pictures (js/daynight.js) are painted
 * from the day's, then lit as they are (skinTod).
 *
 * Which skin a colony wears is S.players[p].skin, set by an ordinary order (`wear` in js/orders.js), so everyone in a
 * multiplayer game, a recording and a save has it, with nothing for the relay to know. It isn't in hashState.
 *
 * The pick is `terrafall.skin` (saved with the account), made under Your account (skinShow). The pictures there:
 * art/skins/<id>.webp, made by tools/skin-cards.js with this same paint.
 */
const SKIN_KEY = 'terrafall.skin';
const SKIN_BOTS = new Set(['warbot', 'bulwark', 'torch', 'skirmisher', 'arccaster', 'railgunner', 'quartermaster', 'crucible', 'rainmaker', 'landbeacon', 'juggernaut', 'carrier', 'bomber', 'destroyer']);
const SKIN = { q: [], at: 0, game: null, sent: null };

/** Which skins this player has. */
function skinsMine() { const won = medalsEarned(); return Object.keys(SKINS).filter((k) => won.includes(SKINS[k].medal)); }
/** The one picked, '' for none (or one whose medal isn't there: signed out, or its progress forgotten). */
function skinMine() { const k = medalLS(SKIN_KEY) || ''; return ownKey(SKINS, k) && skinsMine().includes(k) ? k : ''; }
/** What a medal's text adds: the skin it unlocks. */
function skinFor(medal, won) { const k = Object.keys(SKINS).find((x) => SKINS[x].medal === medal); return k ? ` ${won ? 'It unlocked' : 'Unlocks'} the ${SKINS[k].name} skin.` : ''; }

/** Each second or so of a game: tell it what this player wears, once, and again when they pick another. */
function skinTick() {
  if (!S || !UI.inGame || RP.on || UI.watch || S.winner >= 0) return;
  const P = S.players[ME];
  if (!P || P.out) return;
  if (SKIN.game !== S.players) { SKIN.game = S.players; SKIN.sent = null; }
  const want = skinMine();
  if (SKIN.sent === want) return;
  const first = SKIN.sent === null;
  SKIN.sent = want;
  if ((P.skin || '') === want || (first && !want && typeof MP !== 'undefined' && MP.on)) return; // (two people on one colony: no skin doesn't take the other's off)
  act('wear', [want]);
}

/* ------------------------------------------------------------------ on the map */

/** Picture `art` of `owner`'s robot or base as their skin has it; itself until it is painted. `n`: how many frames it drives through. */
function skinArt(art, owner, n) {
  const P = art && owner >= 0 && S && S.players[owner], id = P && P.skin;
  if (!id || !ownKey(SKINS, id) || !art.key) return art;
  const got = art.skins && art.skins[id];
  if (got && got.all) return got;
  // (all its frames, then all at once: not a robot flickering between painted and plain)
  const m = n > 1 && /^(.*-f)\d+$/.exec(art.key), set = m ? Array.from({ length: n }, (_, k) => ART[m[1] + k]).filter(Boolean) : [art];
  if (set.every((a) => a.skins && a.skins[id])) { for (const a of set) a.skins[id].all = true; return art.skins[id]; }
  for (const a of set) if (!(a.skins && a.skins[id])) skinLater(a, id, () => { const v = skinDay(a, id); (a.skins || (a.skins = {}))[id] = v || a; });
  return art;
}
/** One picture painted at a time, with a rest between (skinWork). */
function skinLater(a, id, f) {
  const w = a.skinQ || (a.skinQ = {});
  if (w[id]) return;
  w[id] = true;
  SKIN.q.push(() => { delete w[id]; f(); });
}
/** Every frame: paint the next one. */
function skinWork() {
  const now = performance.now();
  if (now > SKIN.at + 1000) { SKIN.at = now; skinTick(); }
  if (!SKIN.q.length || now < (SKIN.rest || 0)) return;
  SKIN.q.shift()();
  SKIN.rest = performance.now() + (performance.now() - now) * 2;
}
function skinWrap(art, img, id, more) { return Object.assign({ img, scale: art.scale, anchor: art.anchor, shadow: art.shadow, frames: art.frames, cols: art.cols, key: art.key }, more); }
function skinDay(art, id) {
  const img = skinPaint(art, null, id);
  return img && skinWrap(art, img, id, { skin: id, of: art });
}
/** A painted picture at another time of day: the paint over the re-lit picture; until that is made (or where there is none), the day's, graded. */
function skinTod(art, name) {
  const C = art.todv || (art.todv = {});
  if (C[name]) return C[name];
  const v = todVariant(art.of, name);
  if (v && v.relit) skinLater(art, name, () => {
    const img = skinPaint(art.of, v.img, art.skin);
    C[name] = img ? skinWrap(art, img, art.skin, { relit: true }) : v;
    if (art.graded && art.graded[name]) { todFree(art.graded[name]); delete art.graded[name]; }
  });
  return todGraded(art, name);
}

/* ------------------------------------------------------------------ the paint */

const skinRGB = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const skinStep = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
function skinHash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
/** Smooth noise, 0 to 1. */
function skinNoise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const p = skinHash(i, j, s), q = skinHash(i + 1, j, s), r = skinHash(i, j + 1, s), t = skinHash(i + 1, j + 1, s);
  return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
}
const skinFb = (x, y, s) => 0.65 * skinNoise(x, y, s) + 0.35 * skinNoise(x * 2.3 + 7, y * 2.3 + 3, s + 9);
/** How far each pixel is from the nearest one where on[k] is `z`, about. */
function skinFar(on, w, h, z) {
  const d = new Float32Array(w * h), D = Math.SQRT2;
  for (let k = 0; k < d.length; k++) d[k] = on[k] === z ? 0 : 1e4;
  for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k++) {
    let v = d[k];
    if (x) v = Math.min(v, d[k - 1] + 1);
    if (y) { v = Math.min(v, d[k - w] + 1); if (x) v = Math.min(v, d[k - w - 1] + D); if (x < w - 1) v = Math.min(v, d[k - w + 1] + D); }
    d[k] = v;
  }
  for (let y = h - 1, k = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, k--) {
    let v = d[k];
    if (x < w - 1) v = Math.min(v, d[k + 1] + 1);
    if (y < h - 1) { v = Math.min(v, d[k + w] + 1); if (x < w - 1) v = Math.min(v, d[k + w + 1] + D); if (x) v = Math.min(v, d[k + w - 1] + D); }
    d[k] = v;
  }
  return d;
}

/**
 * Each skin's paint: (x, y) from the middle in units of a 256 px robot picture (u; a building's are finer), front to the
 * right; f 0 at its back to 1 at its front; e how far in from the hull's edge; bld: the Command Base. put(amount, color)
 * lays a coat over the last.
 */
const SKIN_PAINT = {
  camo(put, x, y) {
    put(1, '6b7040'); put(skinStep(0.56, 0.575, skinFb(x / 30, y / 30, 3)), '3f4a28');
    put(skinStep(0.6, 0.615, skinFb(x / 26, y / 26, 14)), 'a08a58'); put(skinStep(0.66, 0.675, skinFb(x / 22, y / 22, 31)), '2a2a22');
  },
  winter(put, x, y) {
    const r = skinHash(Math.floor((x * 0.8 + y * 0.6) / 19), Math.floor((x * 0.45 - y * 0.9) / 25), 5);
    put(1, 'dfe6ea'); if (r > 0.7) put(1, '8d9aa6'); else if (r < 0.13) put(1, '4c5965');
  },
  desert(put, x, y) {
    const q = (x * 0.55 + y) / 30 + 1.3 * (skinFb(x / 40, y / 40, 6) - 0.5) + 50, t = Math.abs(q - Math.floor(q) - 0.5) * 2;
    put(1, 'c9ae7c'); put(skinStep(0.66, 0.72, t), '7a5a35'); put(skinStep(0.9, 0.94, t), '3d2f22');
  },
  crimson(put, x, y, f) { const d = Math.abs(y); put(1, '7c1a1e'); if (d < 9) put(1, '1b1a1d'); if (Math.abs(d - 10.5) < 1.2) put(1, 'e8dfc8'); if (f < 0.13) put(1, '1b1a1d'); },
  parade(put, x, y) { put(1, '23272e'); put(1 - skinStep(3.4, 4.2, Math.abs(Math.abs(y) - 7)), 'e8e6de'); },
  gold(put, x, y, f, e, bld, hw) {
    put(1, '1b1a1c'); put(skinStep(0.4, 1.4, e) * (1 - skinStep(3.2, 4.4, e)), 'e0ac3c');
    if (Math.abs(y) < hw * 0.62) for (const o of [18, 3]) put(1 - skinStep(2.6, 3.4, Math.abs(o - x - Math.abs(y) * 0.9)), 'e0ac3c');
  },
  hazard(put, x, y, f, e, bld) {
    put(1, '26272a');
    if (bld ? e < 16 : f < 0.27 || (f > 0.5 && f < 0.66)) { const s = (x + 400 + Math.abs(y)) / 26; put(1, s - Math.floor(s) < 0.5 ? '17171a' : 'e6b422'); }
    put(skinStep(0.66, 0.74, skinFb(x / 8, y / 8, 8)) * 0.8, '55504a');
  },
  pathfinder(put, x, y, f) { put(1, 'e9edef'); if (f < 0.24 || Math.abs(f - 0.62) < 0.045) put(1, '2b7a78'); else if (Math.abs(f - 0.265) < 0.018) put(1, '2a2f36'); },
  ivory(put, x, y, f, e) {
    put(1, 'efe6d0'); put(skinStep(0.4, 1.4, e) * (1 - skinStep(3.2, 4.4, e)), 'c8922c');
    if (Math.abs(y) < 8) put(1, '5b1f2c'); if (Math.abs(Math.abs(y) - 9.4) < 1.6) put(1, 'd9a53a');
  },
  torn(put, x, y, f, e, bld) {
    const n = 0.5 * skinFb(x / 26, y / 26, 21) + 0.3 * skinNoise(x / 17, y / 7, 22) + 0.2 * skinNoise(x / 8, y / 2.6, 23);
    put(1, '6d6a64'); put(skinStep(0.45, 0.6, n), '7d4a2c'); put(skinStep(0.56, 0.7, n) * 0.9, 'a35a2b');
    put(skinStep(0.5, 0.68, 0.6 * skinFb(x / 34, y / 34, 40) + 0.4 * skinNoise(x / 6, y / 6, 41)) * 0.92, '141210'); put(skinStep(0.86, 0.93, skinNoise(x / 22, y / 1.6, 44)) * 0.7, 'b9b3a6');
    // (four strokes and one across: five colonies outlived)
    if (!bld && Math.abs(y) < 9) { const a = x + 34; for (let i = 0; i < 4; i++) if (Math.abs(a - i * 7) < 1.3 && Math.abs(y) < 8) put(1, 'e9e2d2'); if (Math.abs(y + (a - 10.5) * 0.55) < 1.3 && Math.abs(a - 10.5) < 16) put(1, 'e9e2d2'); }
  },
};
const SKIN_PALE = { winter: 1, ivory: 1, pathfinder: 1 };

/** Picture `art` painted with skin `id`, a canvas; `lit`: the same picture at another time of day, which the paint is lit like. null if it can't be. */
function skinPaint(art, lit, id) {
  const key = art.key, tm = /@\d(?!\d)/.exec(key), A = tm && ART[key.replace(tm[0], '@0')], B = tm && ART[key.replace(tm[0], '@1')], w = art.img.width, h = art.img.height;
  if (!A || !B || A.img.width !== w || B.img.width !== w || A.img.height !== h || B.img.height !== h || (lit && (lit.width !== w || lit.height !== h))) return null;
  const read = (img) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); return [c, x, x.getImageData(0, 0, w, h)]; };
  let a, b, o, L;
  try { a = read(A.img)[2].data; b = read(B.img)[2].data; o = read(art.img); L = lit ? read(lit) : null; } catch (e) { return null; }
  const N = w * h, d = o[2].data, out = L ? L[2].data : d, bld = key.startsWith('lander'), rolls = !bld && !/^(bomber|destroyer)/.test(key), u = (w / 256) * (bld ? 0.62 : 1);
  // what takes paint: the gray hull
  const mx = new Float32Array(N), m = new Float32Array(N), team = new Float32Array(N);
  let y0 = h, y1 = 0, x0 = w, x1 = 0;
  for (let k = 0, q = 0; k < N; k++, q += 4) {
    const al = a[q + 3];
    if (al < 8) continue;
    const r = a[q], g = a[q + 1], c = a[q + 2], v = Math.max(r, g, c), s = v ? (v - Math.min(r, g, c)) / v : 0;
    mx[k] = v;
    team[k] = skinStep(26, 60, Math.abs(r - b[q]) + Math.abs(g - b[q + 1]) + Math.abs(c - b[q + 2]));
    m[k] = skinStep(20, 36, v) * (1 - skinStep(0.34, 0.5, s)) * (1 - team[k]) * (1 - skinStep(200, 240, v)) * al / 255;
    if (al > 120) { const y = (k / w) | 0, x = k - y * w; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
  }
  // wheels and treads: many ribs across, out at the sides
  if (rolls) {
    const I = new Float64Array((w + 1) * (h + 1)), rx = Math.round(12 * u), ry = Math.round(6 * u);
    for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
      const k = y * w + x; row += x && x < w - 1 ? Math.abs(mx[k + 1] * a[k * 4 + 7] - mx[k - 1] * a[k * 4 - 1]) / 510 : 0;
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
    for (let y = 0; y < h; y++) {
      if (Math.abs(y - h / 2) <= h * 0.17) continue;
      const ya = Math.max(0, y - ry), yb = Math.min(h, y + ry + 1);
      for (let x = 0; x < w; x++) {
        const k = y * w + x; if (!m[k]) continue;
        const xa = Math.max(0, x - rx), xb = Math.min(w, x + rx + 1), g = (I[yb * (w + 1) + xb] - I[ya * (w + 1) + xb] - I[yb * (w + 1) + xa] + I[ya * (w + 1) + xa]) / ((2 * rx + 1) * (2 * ry + 1));
        m[k] *= 1 - skinStep(5.5, 8, g);
      }
    }
  }
  const hist = new Uint32Array(256); let n = 0;
  for (let k = 0; k < N; k++) if (m[k] > 0.6) { hist[mx[k] | 0]++; n++; }
  if (!n) return null;
  let med = 0; for (let s = 0; med < 255 && (s += hist[med]) < n / 2; med++);
  // the hull's edge, its small gaps closed
  let edge = null;
  if (id === 'gold' || id === 'ivory' || (id === 'hazard' && bld)) {
    const on = new Uint8Array(N); for (let k = 0; k < N; k++) on[k] = m[k] > 0.35 ? 1 : 0;
    const grown = skinFar(on, w, h, 1), g2 = new Uint8Array(N); for (let k = 0; k < N; k++) g2[k] = grown[k] <= 3 * u ? 1 : 0;
    edge = skinFar(g2, w, h, 0); for (let k = 0; k < N; k++) edge[k] = Math.max(0, edge[k] - 3 * u) / u;
  }
  let near = null;
  if (SKIN_PALE[id]) { const on = new Uint8Array(N); for (let k = 0; k < N; k++) on[k] = team[k] > 0.5 ? 1 : 0; near = skinFar(on, w, h, 1); }
  const paint = SKIN_PAINT[id], cy = (y0 + y1) / 2, cx = (x0 + x1) / 2, hw = (y1 - y0) / 2 / u, rgb = {}, gl = id === 'parade' ? 0.8 : 0.85;
  let R0, G0, B0;
  const put = (t, c) => { if (t <= 0) return; const p = rgb[c] || (rgb[c] = skinRGB(c)); R0 += (p[0] - R0) * t; G0 += (p[1] - G0) * t; B0 += (p[2] - B0) * t; };
  for (let k = 0, q = 0; k < N; k++, q += 4) {
    if (near && team[k] > 0) { // (the lights on a pale skin: deeper)
      const v = Math.max(out[q], out[q + 1], out[q + 2]) || 1, f = team[k];
      for (let i = 0; i < 3; i++) out[q + i] *= 1 - f + f * Math.pow(out[q + i] / v, 1.3);
    }
    const t = m[k];
    if (t < 0.01) continue;
    const y = (k / w) | 0, x = k - y * w;
    R0 = G0 = B0 = 0;
    paint(put, (x - cx) / u, (y - cy) / u, (x - x0) / (x1 - x0), edge ? edge[k] : 0, bld, hw);
    let s = 1 - gl + gl * Math.min(1.9, Math.max(0.25, mx[k] / med));
    if (near) s *= 0.4 + 0.6 * skinStep(1, 4.5, near[k] / u);
    let l0 = 1, l1 = 1, l2 = 1;
    if (L) { const e = 6; // (never darker than moonlight, or a night hides the paint)
      l0 = Math.max(0.3, Math.min(2.2, (out[q] + e) / (d[q] + e))); l1 = Math.max(0.34, Math.min(2.2, (out[q + 1] + e) / (d[q + 1] + e))); l2 = Math.max(0.44, Math.min(2.2, (out[q + 2] + e) / (d[q + 2] + e))); }
    out[q] += (Math.min(255, R0 * s) * l0 - out[q]) * t; out[q + 1] += (Math.min(255, G0 * s) * l1 - out[q + 1]) * t; out[q + 2] += (Math.min(255, B0 * s) * l2 - out[q + 2]) * t;
  }
  const T = L || o; T[1].putImageData(T[2], 0, 0);
  return T[0];
}

/* ------------------------------------------------------------------ Your account */

function skinShow() {
  const box = $('ac-skins');
  if (!box) return;
  const have = skinsMine(), on = skinMine(), at = document.activeElement && document.activeElement.dataset.skin, src = (k) => (window.SKIN_ART ? window.SKIN_ART[k] : `art/skins/${k}.webp`);
  const one = (k, name, sub, off) => `<button type="button" data-skin="${k}" class="${k === on ? 'on' : ''}${off ? ' off' : ''}" aria-pressed="${k === on}"><img src="${src(k || 'plain')}" alt="" draggable="false"><b>${name}</b><small>${sub}</small></button>`;
  box.innerHTML = one('', 'No skin', on ? 'Wear' : 'Worn', false) + Object.keys(SKINS).map((k) => one(k, SKINS[k].name, k === on ? 'Worn' : have.includes(k) ? 'Wear' : `Medal: ${MEDALS[SKINS[k].medal]}`, !have.includes(k))).join('');
  $('ac-sn').textContent = `${have.length} of ${Object.keys(SKINS).length} unlocked`;
  if (at !== undefined) { const b = [...box.children].find((x) => x.dataset.skin === at); if (b) b.focus(); }
}
function initSkins() {
  $('ac-skins').onclick = (e) => {
    const b = e.target.closest('[data-skin]');
    if (!b) return;
    const k = b.dataset.skin;
    sfx('click');
    if (k && !skinsMine().includes(k)) { medalSel = SKINS[k].medal; medalShow(); return; } // (not yet: its medal, and what earns it)
    medalLS(SKIN_KEY, k); skinShow();
  };
}

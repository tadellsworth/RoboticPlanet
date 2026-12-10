'use strict';
/*
 * Terrafall — the main menu's default backdrop, Colony at night: the core of a big colony round its Command Base, seen from
 * above after dark. Looks only.
 *
 * The colony itself is one picture made beforehand from the game's own art (art/menu/colony-night.webp, 3840×2160); over
 * it a light layer moves: cars and haulers on its real roads (turning at junctions now and then) and trains on its lines,
 * each with headlights and a trail, the beacons on its towers blinking, and an Airship crossing over every 70 s or so. The
 * view pushes slowly in and out and drifts round the core, never leaving it. The roads, lines and beacons are in
 * art/menu/colony-night.js (MENU_COLONY_MAP). 30 frames a second at most (15 on Graphics Saver), near-still with reduced
 * motion; stopped while the menu is hidden (a game running, a screen over it) or the tab is in the background. While it
 * shows, the demo game behind the menu isn't drawn (menuPlanetCovers: js/menuplanet.js, main.js).
 *
 * Only with the Menu background setting on Colony at night (menuBg / setMenuBg in js/menuplanet.js; the default). The
 * canvas and the picture are made the first time it's wanted. In the one-file build the picture comes in a bundle beside
 * the page (menu-colony.js: window.MENU_COLONY_PIC), fetched then.
 */

const MCO = { c: null, g: null, raf: 0, last: 0, t: 0, lt: 0, on: false, w: 0, h: 0, img: null, made: false, fade: 0, movers: [] };
const MCO_DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function mcoRnd(s) { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function mcoCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function mcoGlow(r, rgb) {
  const c = mcoCanvas(r * 2, r * 2), x = c.getContext('2d'), gr = x.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.25, `rgba(${rgb},0.45)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, r * 2, r * 2); return c;
}
function mcoOn(grid, i, j) { const B = window.MENU_COLONY_MAP; return i >= 0 && j >= 0 && i < B.RW && j < B.RH && grid[i + j * B.RW] === 1; }

/** The traffic and the sprites, made once: 38 cars on the roads, 7 trains on the lines, each set along its way. */
function mcoMake() {
  const B = window.MENU_COLONY_MAP, road = new Uint8Array(B.RW * B.RH), rail = new Uint8Array(B.RW * B.RH);
  for (const t of B.roads) road[t] = 1;
  for (const t of B.rails) rail[t] = 1;
  const movers = [];
  const spawn = (grid, list, kind, n, seed) => {
    for (let q = 0; q < n; q++) {
      for (let tries = 0; tries < 50; tries++) {
        const t = list[Math.floor(mcoRnd(seed + q * 17 + tries * 3) * list.length)], i = t % B.RW, j = (t / B.RW) | 0;
        const along = ([dx, dy]) => mcoOn(grid, i + dx, j + dy) && mcoOn(grid, i + 2 * dx, j + 2 * dy) && mcoOn(grid, i - dx, j - dy); // (along a line, not across a double track)
        const d = MCO_DIRS.findIndex((v, k) => (k + q) % 2 === 0 && along(v)), dd = d >= 0 ? d : MCO_DIRS.findIndex(along);
        if (dd < 0) continue;
        movers.push({ kind, grid, i, j, d: dd, f: mcoRnd(seed + q), v: kind === 'train' ? 2.6 + mcoRnd(q + seed) * 1.2 : 1.2 + mcoRnd(q * 3 + seed) * 1.3, big: mcoRnd(q * 7 + seed) < 0.35 });
        break;
      }
    }
  };
  spawn(rail, B.rails, 'train', 7, 11);
  spawn(road, B.roads, 'car', 38, 77);
  // a train: three lit cars and a nose, a faint cyan wake behind
  const train = mcoCanvas(240, 40), tx = train.getContext('2d'), tg = tx.createLinearGradient(0, 0, 60, 0);
  tg.addColorStop(0, 'rgba(120,220,255,0)'); tg.addColorStop(1, 'rgba(120,220,255,0.35)');
  tx.fillStyle = tg; tx.fillRect(0, 17, 60, 6);
  for (let c = 0; c < 3; c++) {
    const x = 60 + c * 58;
    tx.fillStyle = '#141a26'; tx.fillRect(x, 8, 54, 24); tx.fillStyle = '#2b3b55'; tx.fillRect(x + 2, 10, 50, 20);
    tx.fillStyle = 'rgba(255,214,150,0.95)';
    for (let w = 0; w < 6; w++) { tx.fillRect(x + 5 + w * 8, 11, 4, 3); tx.fillRect(x + 5 + w * 8, 26, 4, 3); }
  }
  tx.fillStyle = '#1b2433'; tx.beginPath(); tx.moveTo(234, 20); tx.lineTo(228, 8); tx.lineTo(234, 8); tx.lineTo(240, 20); tx.lineTo(234, 32); tx.lineTo(228, 32); tx.fill();
  tx.fillStyle = '#5fe0ff'; tx.fillRect(60, 31, 172, 1.5);
  // a car: a dark body, a red trail from its tail lights
  const car = mcoCanvas(60, 22), cx = car.getContext('2d'), cg = cx.createLinearGradient(0, 0, 36, 0);
  cg.addColorStop(0, 'rgba(255,60,50,0)'); cg.addColorStop(1, 'rgba(255,60,50,0.45)'); cx.fillStyle = cg; cx.fillRect(0, 8, 36, 6);
  cx.fillStyle = '#1a1f2a'; cx.fillRect(34, 4, 24, 14); cx.fillStyle = '#3a4660'; cx.fillRect(36, 6, 10, 10);
  cx.fillStyle = '#ff4a3a'; cx.fillRect(34, 5, 2, 3); cx.fillRect(34, 14, 2, 3);
  // the Airship and its shadow
  const ship = mcoCanvas(260, 120), sx = ship.getContext('2d');
  sx.fillStyle = 'rgba(0,0,0,0.35)'; sx.beginPath(); sx.ellipse(150, 90, 100, 26, 0, 0, 6.283); sx.fill();
  const sg = sx.createLinearGradient(0, 20, 0, 70); sg.addColorStop(0, '#5a6478'); sg.addColorStop(1, '#232a38');
  sx.fillStyle = sg; sx.beginPath(); sx.ellipse(120, 45, 100, 26, 0, 0, 6.283); sx.fill();
  sx.fillStyle = '#232a38'; sx.beginPath(); sx.moveTo(22, 45); sx.lineTo(2, 22); sx.lineTo(10, 45); sx.lineTo(2, 68); sx.fill();
  sx.fillStyle = 'rgba(255,214,150,0.9)';
  for (let w = 0; w < 8; w++) sx.fillRect(92 + w * 8, 43, 4, 4);
  Object.assign(MCO, { made: true, movers, train, car, ship, head: mcoGlow(40, '255,240,200'), flash: mcoGlow(24, '255,255,255') });
}

/** One step along the network: on to the next tile, keeping straight where it can (trains always), turning at junctions
 * now and then; a train off the end of its line comes back in from the other end, a car at a dead end turns round. */
function mcoStep(m) {
  const [dx, dy] = MCO_DIRS[m.d];
  m.i += dx; m.j += dy;
  const ok = (d) => mcoOn(m.grid, m.i + MCO_DIRS[d][0], m.j + MCO_DIRS[d][1]);
  const straight = ok(m.d), turns = [(m.d + 1) % 4, (m.d + 3) % 4].filter(ok);
  if (straight && (m.kind === 'train' || !turns.length || Math.random() < 0.7)) return;
  if (turns.length && m.kind === 'car') { m.d = turns[Math.floor(Math.random() * turns.length)]; return; }
  if (straight) return;
  if (m.kind === 'train') {
    let i = m.i, j = m.j;
    while (mcoOn(m.grid, i - dx, j - dy)) { i -= dx; j -= dy; }
    m.i = i - dx; m.j = j - dy; return;
  }
  m.d = (m.d + 2) % 4;
}

function mcoDraw(t, dt) {
  const B = window.MENU_COLONY_MAP, g = MCO.g, W = MCO.w, H = MCO.h, img = MCO.img;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H);
  if (!img) return;
  // the drift: a slow push in and out, the eye wandering a little round the core (never past the picture's edge)
  const a = t * 6.283 / 120, span = B.w * (0.7 - 0.16 * (0.5 - 0.5 * Math.cos(a * 1.5)));
  const k = Math.max(W / span, H / B.h, W / B.w), vw = W / k, vh = H / k;
  let fx = B.cx + Math.sin(a) * B.w * 0.07, fy = B.cy + Math.sin(a * 1.3 + 1) * B.h * 0.06;
  fx = Math.min(B.w - vw / 2, Math.max(vw / 2, fx)); fy = Math.min(B.h - vh / 2, Math.max(vh / 2, fy));
  const ox = W / 2 - fx * k, oy = H / 2 - fy * k, x0 = fx - vw / 2 - 80, x1 = fx + vw / 2 + 80, y0 = fy - vh / 2 - 80, y1 = fy + vh / 2 + 80;
  g.globalAlpha = MCO.fade;
  g.drawImage(img, fx - vw / 2, fy - vh / 2, vw, vh, 0, 0, W, H);
  const T = B.tile;
  for (const m of MCO.movers) {
    m.f += dt * m.v;
    while (m.f >= 1) { m.f -= 1; mcoStep(m); }
    const [dx, dy] = MCO_DIRS[m.d], lane = m.kind === 'car' ? 11 : 0; // (cars keep to the right)
    const x = B.ox + (m.i + dx * m.f) * T - dy * lane, y = B.oy + (m.j + dy * m.f) * T + dx * lane;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    g.setTransform(k * dx, k * dy, -k * dy, k * dx, ox + x * k, oy + y * k);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = MCO.fade;
    if (m.kind === 'train') { g.drawImage(MCO.train, -240, -20); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.85 * MCO.fade; g.drawImage(MCO.head, -10, -40, 120, 80); }
    else { const sc = m.big ? 1.25 : 1; g.drawImage(MCO.car, -60 * sc, -11 * sc, 60 * sc, 22 * sc); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 * MCO.fade; g.drawImage(MCO.head, -6, -18, 50, 36); }
  }
  g.setTransform(k, 0, 0, k, ox, oy); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < B.beacons.length; i++) {
    const [x, y, rgb] = B.beacons[i];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const ph = (t * (0.6 + (i % 5) * 0.17) + i * 0.29) % 1, al = ph < 0.14 ? 1 - ph / 0.14 : 0;
    if (al > 0) { g.globalAlpha = al * MCO.fade; g.drawImage(MCO.flash, x - 22, y - 22, 44, 44); }
    g.globalAlpha = (0.35 + 0.65 * al) * MCO.fade; g.fillStyle = `rgb(${rgb})`; g.fillRect(x - 2, y - 2, 4, 4);
  }
  // an Airship drifting over the core now and then
  const c = (t % 70) / 70;
  if (c < 0.8) {
    const q = c / 0.8, x = B.cx - 1600 + 3200 * q, y = B.cy + 700 - 1300 * q;
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.95 * MCO.fade;
    g.setTransform(k * 0.93, -k * 0.37, k * 0.37, k * 0.93, ox + x * k, oy + y * k);
    const real = mcoRealShip();
    if (real) g.drawImage(real, -real.width / 2, -real.height / 2); else g.drawImage(MCO.ship, -130, -45);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = ((t % 1.2) < 0.15 ? 1 : 0.2) * MCO.fade; g.fillStyle = '#ff5040'; g.fillRect(96, -3, 5, 5);
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

/**
 * The game's own Airship (its art, as drawn in play: drawArtRaw, with its shadow down-sun), made once into a small canvas
 * and tinted for night, for the menu's pass over the colony. Null until the art has loaded (the drawn one stands in).
 */
function mcoRealShip() {
  if (MCO.real !== undefined && MCO.real) return MCO.real;
  if (typeof ART === 'undefined' || typeof artFor !== 'function' || typeof drawArtRaw !== 'function') return null;
  const art = artFor('airship', 0), sh = ART['airship-shadow'];
  if (!art || !art.img || !(art.img.complete !== false && (art.img.width || art.img.naturalWidth))) return null;
  const F = 300, c = mcoCanvas(360, 260), x = c.getContext('2d');
  if (sh && sh.img && (sh.img.width || sh.img.naturalWidth)) { x.globalAlpha = 0.32; drawArtRaw(x, sh, 180 + 40, 130 + 56, F, 0); x.globalAlpha = 1; }
  const hull = mcoCanvas(360, 260), h = hull.getContext('2d');
  drawArtRaw(h, art, 180, 130, F, 0);
  h.globalCompositeOperation = 'source-atop'; h.fillStyle = 'rgba(8,14,30,0.5)'; h.fillRect(0, 0, 360, 260); // (night)
  x.drawImage(hull, 0, 0);
  MCO.real = c;
  return c;
}

function mcoFrame(now) {
  MCO.raf = 0;
  if (!MCO.on || document.hidden) return;
  MCO.raf = requestAnimationFrame(mcoFrame);
  const saver = typeof gfxStep === 'function' && gfxStep() === 'saver';
  if (now - MCO.last < 1000 / (saver ? 15 : 30) - 1) return;
  const still = typeof LESS_MOTION !== 'undefined' && LESS_MOTION && LESS_MOTION.matches;
  let dt = MCO.last ? Math.min(0.1, (now - MCO.last) / 1000) : 0;
  MCO.last = now;
  if (still) dt *= 0.03; // (reduced motion: near-still)
  MCO.t += dt;
  const c = MCO.c, w = Math.max(1, Math.round(c.clientWidth || window.innerWidth)), h = Math.max(1, Math.round(c.clientHeight || window.innerHeight));
  if (w !== MCO.w || h !== MCO.h) { MCO.w = c.width = w; MCO.h = c.height = h; }
  if (MCO.img) MCO.fade = Math.min(1, MCO.fade + (now - (MCO.fadeAt || now)) / 900);
  MCO.fadeAt = now;
  mcoDraw(MCO.t, dt);
}

/** The picture: from the page's folder, or in the one-file build from its bundle beside the page (menu-colony.js). */
function mcoLoad() {
  const go = () => {
    const img = new Image();
    img.onload = () => { MCO.img = img; };
    img.src = window.MENU_COLONY_PIC || 'art/menu/colony-night.webp';
  };
  if (window.MENU_COLONY_BUNDLE && !window.MENU_COLONY_PIC) {
    const s = document.createElement('script');
    s.src = 'menu-colony.js';
    s.onload = s.onerror = go;
    document.head.appendChild(s);
  } else go();
}

/** Start or stop it as the menu shows or hides, as the tab comes and goes, and with the Menu background setting (called
 * from mplWatch in js/menuplanet.js, which watches all three). */
function mcoWatch(menu) {
  const want = typeof menuBg === 'function' && menuBg() === 'colony' && !!window.MENU_COLONY_MAP;
  if (want && !MCO.c) {
    const c = document.createElement('canvas');
    c.id = 'menu-colony';
    c.setAttribute('aria-hidden', 'true');
    menu.insertBefore(c, menu.firstChild);
    MCO.c = c; MCO.g = c.getContext('2d', { alpha: false });
    mcoMake(); mcoLoad();
    MCO.t = 18; // (it opens with the push-in under way)
  }
  const on = want && !menu.hidden && !document.hidden;
  MCO.on = on;
  if (MCO.c) MCO.c.hidden = !want || menu.hidden;
  menu.classList.toggle('has-colony', want);
  if (!on && MCO.raf) { cancelAnimationFrame(MCO.raf); MCO.raf = 0; }
  if (on && !MCO.raf) { MCO.last = 0; MCO.raf = requestAnimationFrame(mcoFrame); }
}

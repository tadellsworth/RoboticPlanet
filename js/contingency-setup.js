'use strict';
/*
 * Terrafall: Contingency's setup screens (CONTINGENCY.md, Screens): New campaign, the Campaigns screen, Replace a
 * campaign, and the seal breaking as a run starts. The sheets' plumbing and what each button does are
 * js/contingency-ui.js (cgSheet, cgSheetAct); the planet is js/contingency-draw.js.
 *
 * The live globe is the picture: large, on the right, turning slowly, with a rim of light in the callsign's colour (the
 * whole screen wears it: --c on #screen-contingency). The controls stand in a deck on the left. A callsign's banner is
 * filled from data (CONT_CALLSIGNS in js/contingency.js and CGS_PLATES here), so more plates can join it later. On the
 * Campaigns screen the globe shows the war of the campaign you point at (CG.peek: read only, never saved).
 *
 * Everything here is looks and choices: the run itself is made by contNewRun from CGN, the same as ever, before the show
 * (cgShow) begins, and the show changes nothing in it.
 */

/** The setup screens (cgSheet kinds): the globe stands beside them, not behind them. */
const CGS_SETUP = { new: 1, slots: 1, replace: 1, room: 1 }; // (room: js/contingency-mp-ui.js)
/**
 * How each callsign's country looks from orbit: where the globe turns (degrees), and Argos in the frame (moon). It
 * suits who they are (LORE.md), and is never where you start: homes are dealt at random with the run.
 */
const CGS_VIEW = [
  { lon: 34, lat: 6, moon: 0 },     // COBALT: the Narrows and both its coasts
  { lon: -124, lat: 14, moon: 0 },  // RUBICON: the Rust and its mountains
  { lon: -11, lat: 16, moon: 0 },   // VIRIDIAN: the Long Grass
  { lon: 104, lat: 4, moon: 1 },    // TYRIAN: Spring Market's coast, Argos over it
];
/** The banner's plates, in order: what each is called and what it says of callsign k (null: no plate). */
const CGS_PLATES = [
  { key: 'perk', label: 'In every battle', of: (k) => ({ name: CONT_FACTIONS[k].battle[0], text: CONT_FACTIONS[k].battle[1] }) },
  { key: 'weak', label: 'Weakness', of: (k) => ({ text: CONT_FACTIONS[k].weak }) },
];
/** What the dossier adds to them (cgsDossier). */
const CGS_FILE = [
  { key: 'globe', label: 'On the globe', of: (k) => ({ name: CONT_FACTIONS[k].globe[0], text: CONT_FACTIONS[k].globe[1] }) },
  { key: 'card', label: 'Its own card', of: (k) => { const C = CONT_CARDS[CONT_CALLSIGNS[k].card]; return { name: C.name, text: `${C.desc[0].toUpperCase()}${C.desc.slice(1)}.` }; } },
];
/** What each difficulty means, in a line. */
const CGS_DIFF = { easy: 'Builds slowly, attacks late.', medium: 'Later, smaller attacks.', normal: 'A fair fight.', hard: 'Fast, attacks early and often.', warlord: 'Fastest, attacks all the time.' };
const CGS_TURN = 0.42 * Math.PI / 180; // the globe's slow turn, radians a second
const CGS_WIDE = { w: 1000, h: 560 };  // the deck beside the globe from this size; smaller, or taller than wide, it scrolls under it
/** The globe's moves: the turn asked for (yaw, pitch, moon) and how far it is there; fly: the start's one timed move. */
const CGA = { at: 0, drawn: 0, swing: false, yaw: 0, pitch: 0, moon: 0, vy: 0, vp: 0, vm: 0, ty: 0, tp: 0, tm: 0, fly: null, show: null, col: '', side: 0, peeks: {} };

function cgsOn() { return CG.on && !CG.run && !!CGS_SETUP[CG.sheet]; }
function cgsStill() { return typeof LESS_MOTION !== 'undefined' && !!LESS_MOTION && LESS_MOTION.matches; }
/** Does the globe turn by itself? Not when motion is to be kept down, on Graphics Saver, or shaded per pixel (too slow). */
function cgsTurns() { return !!CGS.gl && !cgsStill() && !(typeof gfxStep === 'function' && gfxStep() === 'saver'); }
/** A callsign's emblem (art/contingency/; s: the small one). */
function cgsEmblem(cs, s) { const src = `art/contingency/${(CONT_CS_NAMES[cs] || CONT_CS_NAMES[0]).toLowerCase()}${s ? '-s' : ''}.webp`; return (window.CONT_EMBLEMS && window.CONT_EMBLEMS[src]) || src; }
function cgsImg(cs, s) { return `<img src="${cgsEmblem(cs, s)}" alt="" draggable="false">`; }

/* ------------------------------------------------------------------ the globe beside the deck */

/** The size of everything on a setup screen (--u: one design px of 1600 x 900), and whether the deck stands beside the globe. */
function cgsFit(w, h) {
  const scr = $('screen-contingency'), on = cgsOn(), wide = w >= CGS_WIDE.w && h >= CGS_WIDE.h && w > h * 1.15;
  scr.classList.toggle('cg-setup', on);
  scr.classList.toggle('cgs-wide', on && wide);
  scr.classList.toggle('cgs-tall', on && !wide);
  if (!on) return null;
  const u = wide ? clamp(Math.min(w / 1600, h / 900), 0.68, 2.4) : Math.min(1, (w - 24) / 720);
  scr.style.setProperty('--u', `${u.toFixed(4)}px`);
  return { u, wide };
}
/** Where the globe goes on a setup screen: { cx, cy, r, moon } (cgResize asks). */
function cgsRoom(w, h, fit) {
  if (!fit.wide) { const r = Math.min(w * 0.39, h * 0.178); return { cx: w / 2, cy: r + 44, r }; }
  const box = $('cg-sheet-box').firstElementChild, left = box ? box.getBoundingClientRect().right : fit.u * 760, room = w - left;
  const r = Math.min(h * 0.44, room * 0.464);
  return { cx: left + room * 0.503, cy: h * 0.5, r };
}
/** Argos on a setup screen: out of the frame, or (m = 1) over the globe's shoulder. */
function cgsMoonAt(V, m) { const k = 1 - m; return { x: V.cx + V.r * (0.79 + 1.1 * k), y: V.cy - V.r * (0.79 + 0.75 * k), r: V.r * 0.17 }; }

/** Turn the globe to (lon, lat), Argos in the frame or not (moon), the short way round; at once with motion kept down. */
function cgsSwing(lon, lat, moon, now) {
  const y = lon * Math.PI / 180, two = Math.PI * 2;
  CGA.yaw = CG.yaw; CGA.pitch = CG.pitch;
  CGA.ty = CGA.yaw + ((((y - CGA.yaw) % two) + two + Math.PI) % two) - Math.PI;
  CGA.tp = clamp(lat * Math.PI / 180, -CGV.tilt, CGV.tilt); CGA.tm = moon ? 1 : 0;
  CGA.swing = true; CGS.calm = false; CGA.at = performance.now();
  if (now || cgsStill()) { CG.yaw = CGA.yaw = CGA.ty; CG.pitch = CGA.pitch = CGA.tp; CGA.moon = CGA.tm; CGA.vy = CGA.vp = CGA.vm = 0; CGA.swing = false; CG.dirty = true; }
}
/** One step of a spring that never overshoots: from x (moving at v) toward to, there in about 3 s0 seconds. */
function cgsDamp(x, v, to, s0, dt) {
  const o = 2 / s0, k = o * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), d = x - to, t = (v + o * d) * dt;
  return [to + (d + t) * e, (v - o * t) * e];
}
/** Each frame (cgLoop): the start's move, a swing on its way, else the slow turn, drawn again only as it has turned half a pixel. */
function cgsTick() {
  const now = performance.now(), dt = clamp((now - CGA.at) / 1000, 0, 0.25);
  CGA.at = now;
  if (CGA.fly) { cgsFlyStep(now); return; }
  if (!cgsOn() || CG.drag) return;
  const turn = cgsTurns() ? CGS_TURN * dt : 0;
  if (CGA.swing) {
    CGA.ty -= turn;
    [CGA.yaw, CGA.vy] = cgsDamp(CGA.yaw, CGA.vy, CGA.ty, 0.46, dt);
    [CGA.pitch, CGA.vp] = cgsDamp(CGA.pitch, CGA.vp, CGA.tp, 0.46, dt);
    [CGA.moon, CGA.vm] = cgsDamp(CGA.moon, CGA.vm, CGA.tm, 0.40, dt);
    if (Math.abs(CGA.yaw - CGA.ty) < 0.004 && Math.abs(CGA.pitch - CGA.tp) < 0.001 && Math.abs(CGA.moon - CGA.tm) < 0.002) { CGA.swing = false; CGA.moon = CGA.tm; CGA.vy = CGA.vp = CGA.vm = 0; CGS.calm = true; }
    CG.yaw = CGA.yaw; CG.pitch = CGA.pitch; CG.dirty = true; CGA.drawn = now;
  } else if (turn) {
    CGA.yaw -= turn;
    if (Math.abs(CGA.yaw - CG.yaw) * CG.v.r * CG.v.dpr >= CGL.cloudStep && now - CGA.drawn >= 60) { CGS.calm = true; CG.yaw = CGA.yaw; CG.dirty = true; CGA.drawn = now; }
  }
}
/** The globe turned by hand on a setup screen (cgMove): it stays where it's let go, and turns on from there. */
function cgsTurned() { CGA.swing = false; CGA.yaw = CG.yaw; CGA.pitch = CG.pitch; CGA.vy = CGA.vp = CGA.vm = 0; CGA.at = performance.now(); CGS.calm = false; }

/** The screen's colour: the accents (--c), and the light round the globe and behind it, the old one fading as the new comes. */
function cgsColour(col) {
  if (CGA.col === col) return;
  CGA.col = col; CGA.side ^= 1;
  $('screen-contingency').style.setProperty('--c', col);
  for (const id of ['cg-wash', 'cg-rim']) [...$(id).children].forEach((i, k) => { const on = k === CGA.side; if (on) i.style.setProperty('--c', col); i.classList.toggle('on', on); });
  CG.dirty = true;
}
/** Over the globe on a setup screen (cgDraw): its orbit ring in the screen's colour, and Argos when it's in the frame. */
function cgsOverlay(g) {
  const V = CG.v;
  cgBezel(g, CGA.col || '#38d4ff', true);
  if (CGA.moon > 0.01) { const m = cgsMoonAt(V, CGA.moon); g.drawImage(cglMoon(m.r, V.dpr), m.x - m.r, m.y - m.r, m.r * 2, m.r * 2); }
}

/* ------------------------------------------------------------------ New campaign */

/** What's picked for the next run: your callsign, the difficulty and the Advanced options. */
const CGN = { cs: 0, diff: 'normal', docs: ['random', 'random', 'random'], murmur: 'normal', events: true, cap: true, ironman: false, seed: '' };

function cgsHead(back, lbl, title, small) {
  return `<header class="cgs-head"><button type="button" class="btn small ghost cg-tap cgs-back" data-x="back"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>${back}</button>` +
    `<div><p class="cg-lbl">${lbl}</p><h2>${title}${small ? ` <small>${small}</small>` : ''}</h2></div></header>`;
}
/** Plates (CGS_PLATES, CGS_FILE) of callsign k. */
function cgsPlates(L, k) { return L.map((P) => { const v = P.of(k); return v ? `<div class="cgs-plate cgs-plate-${P.key}"><span class="cg-lbl">${P.label}</span>${v.name ? `<b>${v.name}</b>` : ''}<p>${v.text}</p></div>` : ''; }).join(''); }
/** Callsign k's banner: its emblem, its name, who they are, its plates, and the way into its dossier. */
function cgsBanner(k) {
  const C = CONT_CALLSIGNS[k];
  return `<img class="cgs-ghost" src="${cgsEmblem(k)}" alt=""><b class="cgs-name" aria-hidden="true">${CONT_CS_NAMES[k]}</b><span class="cgs-emblem">${cgsImg(k)}</span><p class="cgs-line">${C.who}</p><div class="cgs-plates">${cgsPlates(CGS_PLATES, k)}` +
    `<button type="button" class="cgs-file" data-x="dos" id="cgs-dosb" aria-expanded="false" aria-controls="cgs-dos"><b>${cgIcon('lock', 18)}Sealed orders</b><small>${CONT_ORDER_AT.map((y, i) => `T+${contOrderDate(cgsClock(), i)}`).join(' · ')}</small><i aria-hidden="true"></i></button></div>`;
}
/** The clock the campaign being set up goes by, as contPace reads it: a room can be set to a short one. */
function cgsClock() { const set = CG.sheet === 'room' ? cgmSet1() : null; return { opts: { short: !!set && (set.resume ? !!set.resume.short : set.len === 'short') } }; }
/** Callsign k's dossier, in its drawer: what it's good at on the globe, its own card, its three orders with the two each holds, its milestone and its own unit. */
function cgsDossier(k) {
  const F = CONT_FACTIONS[k];
  let h = `<header><h3>${CONT_CS_NAMES[k]} <small>${F.style}</small></h3><div class="cgs-minis" role="radiogroup" aria-label="Whose dossier">`;
  CONT_CS_NAMES.forEach((c, i) => { h += `<button type="button" ${cgsRadio(i === k)} class="cgs-mini${i === k ? ' on' : ''}" data-x="cs" data-k="${i}" style="--c:${CONT_CS_COLORS[i]}" aria-label="${c}" title="${c}">${cgsImg(i, true)}</button>`; });
  h += `</div><button type="button" class="btn small" data-x="dos" id="cgs-dosx">Done</button></header><div class="cgs-plates">${cgsPlates(CGS_FILE, k)}</div>`;
  h += '<p class="cgs-rule">Each order opens in its year and holds two upgrades. You keep one for the campaign.</p><ol class="cgs-orders">';
  F.orders.forEach((pair, tier) => {
    h += `<li><p class="cgs-when"><b>Order ${CONT_ORDER_N[tier]}</b><small>T+${contOrderDate(cgsClock(), tier)}</small></p>${pair.map((o) => { const O = CONT_ORDERS[o]; return `<div class="cgs-order"><b>${cgIcon(O.icon, 20)}${O.name}</b><p>${contOrderDesc(cgsClock(), o)}</p></div>`; }).join('<span class="cgs-or">or</span>')}</li>`;
  });
  return `${h}</ol><p class="cgs-mile"><b>Milestone</b> ${F.mile}, and your next order opens at once.<br><b>Own unit</b> ${BOTS[contUnitKey(k)].name}: ${CONT_UNIT_LINE[contUnitKey(k)]}</p>`;
}
/** What a screen reader hears of callsign k on its button: the banner in words. */
function cgsSpoken(k) { return `${CONT_CALLSIGNS[k].who} ${CGS_PLATES.map((P) => { const v = P.of(k); return v ? `${P.label}: ${v.name ? v.name + '. ' : ''}${v.text}` : ''; }).join(' ')}`; }
function cgsRadio(on) { return `role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}"`; }
/** How many Advanced options differ from the usual run's. */
function cgsAdvNote() {
  const n = CGN.docs.filter((d) => d !== 'random').length + (CGN.murmur !== 'normal') + !CGN.events + !CGN.cap + CGN.ironman + !!CGN.seed;
  return n ? `${n} changed` : 'As usual';
}
function cgNewRun() {
  const rep = CG.replace ? contSlots().list.find((x) => x.id === CG.replace) : null, diffs = DIFF_ORDER.filter((k) => !DIFFICULTY[k].boon);
  let h = '<div class="cgs-deck cgs-new" id="cgs-deck">' + cgsHead(contSlots().list.length ? 'Campaigns' : 'Back', 'Arrival clock T+1 to T+31 · One year a turn', 'New campaign');
  h += '<p class="cg-lede">The Accord is void, and every vanguard\'s sealed orders open: <i>secure Ithaca I for us.</i></p>';
  h += '<section class="cgs-who"><div class="cgs-picks" role="radiogroup" aria-label="Your callsign">';
  CONT_CS_NAMES.forEach((c, k) => { h += `<button type="button" ${cgsRadio(CGN.cs === k)} class="cgs-pick${CGN.cs === k ? ' on cg-focus' : ''}" data-x="cs" data-k="${k}" style="--c:${CONT_CS_COLORS[k]}">${cgsImg(k, true)}<b>${c}</b><span class="vh">. ${cgsSpoken(k)}</span></button>`; });
  h += `</div><div class="cgs-banner" id="cgs-banner">${cgsBanner(CGN.cs)}</div></section>`;
  h += '<section class="cgs-diff"><h3>Difficulty</h3><div class="cgs-steps" role="radiogroup" aria-label="Difficulty">';
  const at = diffs.indexOf(CGN.diff);
  diffs.forEach((d, n) => { h += `<button type="button" ${cgsRadio(CGN.diff === d)} class="cgs-step${n === at ? ' on' : ''}${n <= at ? ' lit' : ''}" data-x="diff" data-k="${d}" style="--n:${n}"><i aria-hidden="true"></i><b>${DIFFICULTY[d].label}</b><small>${CGS_DIFF[d]}</small></button>`; });
  h += `</div><p class="hint">It sets the rivals in battle, as in a normal match, and their income on the globe (<b id="cgs-inc">×${CONT.rivalIncome[CGN.diff]}</b>).</p></section>`;
  h += `<footer class="cgs-go"><button type="button" class="btn ghost cgs-advb" data-x="adv" id="cgs-advb" aria-expanded="false" aria-controls="cgs-adv"><span>Advanced</span><small id="cgs-advn">${cgsAdvNote()}</small></button>`;
  h += `<section class="cgs-adv" id="cgs-adv" role="group" aria-label="Advanced" hidden><header><h3>Advanced</h3><button type="button" class="btn small" data-x="adv" id="cgs-advx">Done</button></header><div class="cgs-advg"><fieldset><legend class="cg-lbl">The rivals' doctrines</legend>`;
  [0, 1, 2, 3].filter((c) => c !== CGN.cs).forEach((c, k) => {
    h += `<label class="cg-row"><span class="cgs-dn" style="--c:${CONT_CS_COLORS[c]}"><img src="${cgsEmblem(c, true)}" alt=""><span>${CONT_CS_NAMES[c]}</span></span><select data-doc="${k}" aria-label="${CONT_CS_NAMES[c]}'s doctrine"><option value="random">Random</option>${CONT_DOCTRINES.map((d) => `<option value="${d}" ${CGN.docs[k] === d ? 'selected' : ''}>${docLabel(d)}</option>`).join('')}</select></label>`;
  });
  h += '<p class="hint">How each rival builds and fights. Random: picked when the run starts.</p>';
  h += `</fieldset><fieldset><legend class="cg-lbl">The run</legend><div class="cg-row"><span>The Murmur</span><div class="seg" role="radiogroup" aria-label="The Murmur">${['off', 'normal', 'rampant'].map((m) => `<button type="button" ${cgsRadio(CGN.murmur === m)} class="${CGN.murmur === m ? 'on' : ''}" data-x="murmur" data-k="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div></div>`;
  h += `<label class="cg-row"><span>Events</span><input type="checkbox" id="cg-o-events" ${CGN.events ? 'checked' : ''}></label>`;
  h += `<label class="cg-row"><span>Turn cap <small>The run ends at T+31</small></span><input type="checkbox" id="cg-o-cap" ${CGN.cap ? 'checked' : ''}></label>`;
  h += `<label class="cg-row"><span>Ironman <small>One save, no reloading a lost battle</small></span><input type="checkbox" id="cg-o-iron" ${CGN.ironman ? 'checked' : ''}></label>`;
  h += `<label class="cg-row"><span>Run seed <small>Blank: a new one</small></span><input type="text" inputmode="numeric" id="cg-o-seed" value="${esc(CGN.seed)}" maxlength="10" size="10"></label>`;
  h += '</fieldset></div></section>';
  h += '<section class="cgs-adv cgs-dos" id="cgs-dos" role="group" aria-label="Sealed orders" hidden></section>';
  h += `<button type="button" class="cg-start" data-x="start"><span class="cgs-seal" id="cgs-seal">${cgsImg(CGN.cs)}</span><span class="cgs-startt"><small>${rep ? `Replaces ${CONT_CS_NAMES[rep.cs]}, T+${rep.turn}` : 'Open your orders'}</small><b>Start the run</b></span><span class="cgs-chev" aria-hidden="true"><i></i><i></i><i></i></span></button>`;
  return h + '</footer></div>';
}
function cgReadNew() {
  const box = $('cg-sheet-box');
  box.querySelectorAll('[data-doc]').forEach((s) => { CGN.docs[+s.dataset.doc] = s.value; });
  const ev = $('cg-o-events'); if (ev) { CGN.events = ev.checked; CGN.cap = $('cg-o-cap').checked; if ($('cg-o-iron')) CGN.ironman = $('cg-o-iron').checked; CGN.seed = $('cg-o-seed').value.replace(/\D/g, ''); }
}
/** The radio picked in its group: checked, lit, and the one Tab stops at. */
function cgsMark(sel, k) {
  $('cg-sheet-box').querySelectorAll(sel).forEach((b) => { const on = b.dataset.k === String(k); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
}
/** A callsign, a difficulty or a Murmur level picked (cgSheetAct): kept in CGN, and only what shows it changes. */
function cgsPick(x, k) {
  cgReadNew();
  if (x === 'cs') {
    k = +k;
    if (k === CGN.cs) return;
    CGN.cs = k; cgsMark('.cgs-pick', k); sfx('clank'); // (the emblem struck)
    const B = $('cgs-banner'); B.innerHTML = cgsBanner(k); cgWire(B);
    B.classList.remove('in'); void B.offsetWidth; B.classList.add('in');
    if (cgsDrawerOpen() === 'cgs-dos') { // (picked in the dossier: the next one's, the focus kept on its emblem)
      const D = $('cgs-dos'), f = D.contains(document.activeElement);
      D.innerHTML = cgsDossier(k); cgWire(D); $('cgs-dosb').setAttribute('aria-expanded', 'true');
      if (f) D.querySelector('.cgs-mini.on').focus({ preventScroll: true });
    }
    $('cgs-seal').innerHTML = cgsImg(k);
    [0, 1, 2, 3].filter((c) => c !== k).forEach((c, i) => { // (the rivals' rows are the other three, in order)
      const s = $('cg-sheet-box').querySelector(`[data-doc="${i}"]`), n = s.parentElement.querySelector('.cgs-dn');
      s.setAttribute('aria-label', `${CONT_CS_NAMES[c]}'s doctrine`); n.style.setProperty('--c', CONT_CS_COLORS[c]); n.innerHTML = `<img src="${cgsEmblem(c, true)}" alt=""><span>${CONT_CS_NAMES[c]}</span>`;
    });
    cgsLook();
  } else if (x === 'diff') {
    CGN.diff = k; cgsMark('.cgs-step', k);
    let lit = true; $('cg-sheet-box').querySelectorAll('.cgs-step').forEach((b) => { b.classList.toggle('lit', lit); if (b.dataset.k === k) lit = false; });
    $('cgs-inc').textContent = `×${CONT.rivalIncome[k]}`;
  } else { CGN.murmur = k; cgsMark('[data-x="murmur"]', k); }
  $('cgs-advn').textContent = cgsAdvNote();
}
/** The drawers up over the deck (the start stays in reach): Advanced, and the picked callsign's dossier. Their button, and where the focus goes. */
const CGS_DRAWERS = { 'cgs-adv': { btn: 'cgs-advb', focus: '#cgs-advx' }, 'cgs-dos': { btn: 'cgs-dosb', focus: '#cgs-dosx' } };
/** Open a drawer (the other goes), or put it away; with nothing said, whichever it isn't. */
function cgsDrawer(open, id = cgsDrawerOpen() || 'cgs-adv') {
  const D = $(id), was = cgsDrawerOpen(); if (!D) return;
  if (open === undefined) open = D.hidden;
  cgReadNew();
  if (open && id === 'cgs-dos') { D.innerHTML = cgsDossier(CGN.cs); cgWire(D); }
  for (const k in CGS_DRAWERS) if ($(k)) { const on = open && k === id; $(k).hidden = !on; $(CGS_DRAWERS[k].btn).setAttribute('aria-expanded', on ? 'true' : 'false'); }
  $('cgs-deck').classList.toggle('adv', open);
  if ($('cgs-advn')) $('cgs-advn').textContent = cgsAdvNote();
  for (const el of $('cgs-deck').querySelectorAll('.cgs-who, .cgs-diff, .cgm-rules')) el.inert = open; // (under the drawer)
  if (open) { D.scrollTop = 0; D.querySelector(CGS_DRAWERS[id].focus).focus({ preventScroll: true }); } else if (was) $(CGS_DRAWERS[was].btn).focus({ preventScroll: true });
}
/** The open drawer's id, or ''. */
function cgsDrawerOpen() { return CG.sheet === 'new' || CG.sheet === 'room' ? Object.keys(CGS_DRAWERS).find((k) => { const D = $(k); return !!D && !D.hidden; }) || '' : ''; }

/* ------------------------------------------------------------------ the Campaigns screen */

/** A campaign's line, for its card: difficulty, Ironman, a battle under way. */
function cgsTags(x) {
  const diff = DIFFICULTY[x.diff] ? DIFFICULTY[x.diff].label : x.diff;
  return `<span class="cgs-tags"><span>${esc(String(diff))}</span>${x.iron ? '<span class="iron">Ironman</span>' : ''}${x.playing ? '<span class="war">Battle under way</span>' : ''}${Array.isArray(x.mp) ? `<span class="mp">${x.mp.length ? `With ${esc(x.mp.join(', '))}` : 'With others'}</span>` : ''}</span>`;
}
/** The same in words, for the account's choice between two copies (js/account.js). */
function cgSlotLine(x) {
  const diff = DIFFICULTY[x.diff] ? DIFFICULTY[x.diff].label : x.diff;
  return `T+${x.turn} · ${x.held} ${x.held === 1 ? 'territory' : 'territories'} · ${esc(diff)}${x.iron ? ' · Ironman' : ''}${x.playing ? ' · a battle under way' : ''}${Array.isArray(x.mp) && x.mp.length ? ` · with ${esc(x.mp.join(', '))}` : ''}`;
}
function cgWhen(at) {
  if (!at) return '';
  const d = new Date(at), now = new Date(), pad = (n) => String(n).padStart(2, '0');
  const day = d.toDateString() === now.toDateString() ? 'today' : d.toDateString() === new Date(now - 864e5).toDateString() ? 'yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  return `${day}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** A round gauge: n of max as lit ticks, the number in the middle, what it's of under it. */
function cgsGauge(n, max, big, of, say) {
  const k = clamp(Math.round(n), 0, max), on = `${'0.66 0.34 '.repeat(k)}0 ${max}`;
  return `<span class="cgs-gauge" role="img" aria-label="${say}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="t" cx="32" cy="32" r="28" pathLength="${max}" stroke-dasharray="0.66 0.34"/>${k ? `<circle class="v" cx="32" cy="32" r="28" pathLength="${max}" stroke-dasharray="${on}"/>` : ''}</svg><b>${big}</b><small>${of}</small></span>`;
}
/** Campaign x's card: its emblem and colour, the year and the territories as gauges, and its buttons. */
function cgsCard(x, first, active, btns) {
  const name = CONT_CS_NAMES[x.cs] || '?', T = +x.turn || 0, held = +x.held || 0;
  return `<li class="cg-slot${first ? ' first' : ''}${active ? ' on' : ''}" data-id="${x.id}" style="--c:${CONT_CS_COLORS[x.cs] || '#8a8f99'}"><span class="cgs-em">${cgsImg(x.cs, !first)}</span>` +
    `<b class="cgs-nm">${name}</b><span class="cgs-id">${cgsTags(x)}<small>Last played ${esc(cgWhen(x.at))}</small></span>` +
    `<span class="cgs-gs">${cgsGauge(T, CONT.lastTurn, `T+${T}`, T > CONT.lastTurn ? `past T+${CONT.lastTurn}` : `of T+${CONT.lastTurn}`, `Year T+${T}, of T+${CONT.lastTurn}`)}${cgsGauge(held, CONT_MAP.n, held, `of ${CONT_MAP.n} held`, `${held} of ${CONT_MAP.n} territories held`)}</span>` +
    `<span class="cg-slot-btns">${btns}</span></li>`;
}
function cgsList() { return contSlots().list.slice().sort((a, b) => (b.at || 0) - (a.at || 0)); }
/** The Campaigns screen: every campaign on this device (Continue, Delete, Save to file), New campaign, Load from file. */
function cgSlotsSheet() {
  const ix = contSlots(), list = cgsList(), n = list.length;
  let h = `<div class="cgs-deck cgs-camps" id="cgs-deck" data-n="${n}">` + cgsHead('Main menu', 'Contingency · Ithaca I', 'Campaigns', `${n} of ${CONT.slots}`);
  // (news of a campaign deleted, loaded or not kept takes the lead's place, so five cards still fit)
  h += CG.note ? `<p class="cg-note cg-lede" role="status">${esc(CG.note)}</p>` : `<p class="cg-lede">Each campaign is separate and is saved after every step. Keep up to ${CONT.slots} on this device, and switch between them from the globe's <b>Campaigns</b> button.</p>`;
  h += '<ul class="cg-slots">';
  list.forEach((x, i) => {
    const name = CONT_CS_NAMES[x.cs] || '?', act = x.id === ix.active || (!list.some((y) => y.id === ix.active) && !i);
    h += cgsCard(x, !i, x.id === ix.active, CG.confirm === x.id
      ? `<span class="cg-slot-ask">Delete ${name}, T+${x.turn}? It can't be undone.</span><button type="button" class="btn danger cg-tap" data-x="del-yes" data-id="${x.id}">Delete</button><button type="button" class="btn ghost cg-tap cg-focus" data-x="del-no">Keep it</button>`
      : `<button type="button" class="btn primary cg-tap${act && !CG.confirm ? ' cg-focus' : ''}" data-x="slot-go" data-id="${x.id}" aria-label="Continue ${name}, T+${x.turn}">Continue</button>` +
        (x.iron ? '' : `<button type="button" class="btn ghost cg-tap" data-x="slot-file" data-id="${x.id}" aria-label="Save ${name} T+${x.turn} to a file">Save to file</button>`) +
        `<button type="button" class="btn ghost cg-tap" data-x="del" data-id="${x.id}" aria-label="Delete ${name} T+${x.turn}">Delete</button>`);
  });
  h += '</ul>';
  if (!n) h += '<div class="cgs-none"><b>No campaigns yet.</b><p>Pick one of four vanguards and conquer Ithaca I territory by territory, against the other three.</p></div>';
  h += `<footer class="cgs-go"><button type="button" class="btn big ${n ? '' : 'primary cg-focus'} cg-tap" data-x="new-camp">New campaign</button><button type="button" class="btn big ghost cg-tap" data-x="m-room">Play with others</button><button type="button" class="btn big ghost cg-tap" data-x="load-file">Load from file</button></footer>`;
  if (n >= CONT.slots) h += `<p class="hint">All ${CONT.slots} slots are taken: a new campaign replaces one, and you pick which.</p>`;
  return h + '</div>';
}
/** Every slot is taken: which campaign does the new one (or the one loaded from a file) replace? */
function cgReplace() {
  const list = cgsList();
  let h = `<div class="cgs-deck cgs-camps cgs-replace" id="cgs-deck" data-n="${list.length}">` + cgsHead('Cancel', 'Campaigns · every slot taken', 'Replace a campaign');
  h += `<p class="cg-lede">All ${CONT.slots} campaign slots are full. Which campaign should ${CG.pending ? 'the one from the file' : 'the new one'} replace? The one you pick is deleted${CG.pending ? '' : ' when the new run starts'}.</p><ul class="cg-slots">`;
  for (const x of list) h += cgsCard(x, false, false, `<button type="button" class="btn danger cg-tap" data-x="replace" data-id="${x.id}" aria-label="Replace ${CONT_CS_NAMES[x.cs] || '?'}, T+${x.turn}">Replace</button>`);
  return h + '</ul></div>';
}
/** Campaign id's war on the globe: its owners' tints and outlines, turned to its home, in its colour (0: none). */
function cgsPeek(id) {
  const x = contSlots().list.find((y) => y.id === id);
  if (CGA.peekId === id && CG.peek) return;
  let run = null;
  if (x) { const key = `${id}.${x.at}`; run = CGA.peeks[key]; if (run === undefined) run = CGA.peeks[key] = contSlotRun(id); }
  CGA.peekId = id; CG.peek = run; CG.dirty = true;
  $('cg-sheet-box').querySelectorAll('.cg-slot').forEach((li) => li.classList.toggle('peek', +li.dataset.id === id));
  cgsColour(x && CONT_CS_COLORS[x.cs] || '#38d4ff');
  const T = run && CONT_MAP.T[run.sides[contMe(run)].home];
  if (T && !contIsArgos(T.i)) cgsSwing(T.lon, T.lat, 0); else if (!x) cgsSwing(-60, 12, 0);
}

/* ------------------------------------------------------------------ opening one of them */

/** The new run's look: the callsign's colour, and the globe on its way to country that suits it. */
function cgsLook(now) { const v = CGS_VIEW[CGN.cs]; CG.peek = null; CGA.peekId = 0; cgsColour(CONT_CS_COLORS[CGN.cs]); cgsSwing(v.lon, v.lat, v.moon, now); }
/** A setup sheet is up (cgSheet, once its buttons are wired): its look, its radio groups' keys, what's pointed at. */
function cgsOpened(kind) {
  const box = $('cg-sheet-box'), deck = $('cgs-deck');
  // coming from the main menu, the globe turns in from the side
  if (CGA.fresh) { const v = CGS_VIEW[CGN.cs]; CGA.fresh = false; CG.yaw = (v.lon + 62) * Math.PI / 180; CG.pitch = 0.05; CGA.moon = 0; CGA.vy = CGA.vp = CGA.vm = 0; deck.classList.add('in'); }
  if (kind === 'new' || kind === 'room') cgsLook();
  else {
    const ix = contSlots(), list = cgsList(), at = (e) => { const li = e.target.closest && e.target.closest('.cg-slot'); if (li) cgsPeek(+li.dataset.id); };
    CGA.peekId = 0; CG.peek = null;
    cgsPeek(CG.confirm || (list.some((x) => x.id === ix.active) ? ix.active : list.length ? list[0].id : 0));
    deck.addEventListener('pointerover', at); deck.addEventListener('focusin', at);
  }
  cgsWired(deck);
}
/** A deck's fields and keys, once it's drawn: Advanced read as it changes, arrows in a radio group picking the next one, as everywhere. */
function cgsWired(deck) {
  const adv = $('cgs-adv'), read = () => { cgReadNew(); $('cgs-advn').textContent = cgsAdvNote(); if (CG.sheet === 'room') cgmSendSettings(); };
  if (adv) { adv.addEventListener('change', read); adv.addEventListener('input', read); }
  deck.querySelectorAll('select[data-o]').forEach((s) => { s.onchange = () => cgmSheetAct('m-set', { o: s.dataset.o, k: s.value }); });
  if ($('cgm-name')) $('cgm-name').onchange = (e) => cgmNamed(e.target.value);
  deck.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], g = d && e.target.closest('[role="radiogroup"]'); if (!g) return;
    e.preventDefault();
    const o = [...g.querySelectorAll('[role="radio"]')], b = o[(o.findIndex((r) => r.getAttribute('aria-checked') === 'true') + d + o.length) % o.length];
    b.click(); if (b.isConnected) b.focus({ preventScroll: true });
  });
}

/* ------------------------------------------------------------------ the start: the seal breaks */

/**
 * The start's show, over a run already made, saved and on the screen: the seal lifts off the button and breaks, the order
 * is read, the globe flies to its place and turns to your home, and the top bar and foot slide in. About two seconds;
 * any key or press ends it; none at all with motion kept down. from: where the globe was (cgsBefore). Only looks.
 */
const CGX = { ms: 2300, crack: 520, lock: 1780, fly: [360, 1720] };
/** What the show needs from the setup screen before it goes: the globe's place and turn, the deck and the seal. */
function cgsBefore() {
  const V = CG.v, s = $('cgs-seal'), d = $('cgs-deck');
  return { v: { cx: V.cx, cy: V.cy, r: V.r }, yaw: CG.yaw, pitch: CG.pitch, moon: cgsMoonAt(V, CGA.moon), deck: d && d.cloneNode(true), at: d && d.getBoundingClientRect(), seal: s && s.getBoundingClientRect(), cs: CGN.cs };
}
function cgShow(B) {
  if (cgsStill() || document.hidden || !B.seal || !CG.run) { cgsLines(1); return; }
  const scr = $('screen-contingency'), el = document.createElement('div'), V = CG.v, w = V.w, h = V.h;
  el.className = 'cg-show'; el.id = 'cg-show'; el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--c', CONT_CS_COLORS[B.cs]);
  const size = Math.min(w * 0.62, h * 0.42), sx = w / 2, sy = h * 0.42;
  el.style.setProperty('--sz', `${size}px`); el.style.setProperty('--sx', `${sx}px`); el.style.setProperty('--sy', `${sy}px`);
  el.style.setProperty('--fx', `${B.seal.left + B.seal.width / 2 - sx}px`); el.style.setProperty('--fy', `${B.seal.top + B.seal.height / 2 - sy}px`); el.style.setProperty('--fs', (B.seal.width / size).toFixed(4));
  el.style.setProperty('--hx', `${V.cx}px`); el.style.setProperty('--hy', `${V.cy}px`);
  const img = cgsImg(B.cs);
  el.innerHTML = `<div class="cgx-deck"></div><div class="cgx-dim"></div><div class="cgx-burst"></div><div class="cgx-seal"><span class="a">${img}</span><span class="b">${img}</span><svg viewBox="0 0 100 100"><path pathLength="1" d="M57 -4L46 21L58 38L41 57L54 76L45 104"/></svg></div>` +
    `<div class="cgx-shards">${'<i></i>'.repeat(10)}</div><div class="cgx-words"><small>${CONT_CS_NAMES[B.cs]} · sealed orders</small><b>Secure Ithaca I for us.</b></div><div class="cgx-lock"><i></i><i></i></div>`;
  if (B.deck) { // (the deck as it was, sliding away)
    B.deck.removeAttribute('id'); B.deck.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id')); B.deck.inert = true;
    el.firstElementChild.append(B.deck); Object.assign(el.firstElementChild.style, { left: `${B.at.left}px`, top: `${B.at.top}px`, width: `${B.at.width}px` });
    const s = B.deck.querySelector('.cgs-seal'); if (s) s.style.visibility = 'hidden';
  }
  scr.append(el); scr.classList.add('cg-starting');
  const to = { cx: V.cx, cy: V.cy, r: V.r, yaw: CG.yaw, pitch: CG.pitch, moon: V.moon };
  CGA.show = { el, timers: [setTimeout(() => sfx('shieldbreak'), CGX.crack), setTimeout(() => { sfx('countgo'); sfx('whoosh'); }, CGX.crack + 90), setTimeout(() => sfx('capture'), CGX.lock), setTimeout(cgShowEnd, CGX.ms)] };
  const two = Math.PI * 2, y0 = to.yaw + ((((B.yaw - to.yaw) % two) + two + Math.PI) % two) - Math.PI;
  CGA.fly = { t0: performance.now(), from: { ...B.v, yaw: y0, pitch: B.pitch, moon: B.moon }, to };
  cgsLines(0); cgsFlyStep(performance.now());
  sfx('press');
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); cgShowEnd(); });
  document.addEventListener('keydown', cgShowKey, true);
}
function cgShowKey(e) { if (!CGA.show || (e.target && e.target.id === 'cg-chatin')) return; e.preventDefault(); /* (a word to the others being typed goes on: js/polish3.js) */ e.stopImmediatePropagation(); cgShowEnd(); }
/** The show over, or skipped: everything where it belongs. */
function cgShowEnd() {
  const X = CGA.show;
  if (!X) return;
  CGA.show = null; X.timers.forEach(clearTimeout); X.el.remove();
  document.removeEventListener('keydown', cgShowKey, true);
  $('screen-contingency').classList.remove('cg-starting');
  cgsFlyEnd(); cgsLines(1);
  if (CG.on && !CG.sheet && document.activeElement !== $('cg-chatin')) $('screen-contingency').focus({ preventScroll: true });
}
/** How strongly the borders and markers show over the globe (0..1). */
function cgsLines(a) { CGA.lines = a; CG.dirty = true; }
/** The globe between the setup screen's place and the run's: its canvas moved and scaled, its turn drawn. */
function cgsFlyStep(now) {
  const F = CGA.fly, t = now - F.t0, e = clamp((t - CGX.fly[0]) / (CGX.fly[1] - CGX.fly[0]), 0, 1), k = e * e * e * (e * (e * 6 - 15) + 10), mix = (a, b) => a + (b - a) * k, A = F.from, B = F.to;
  CGA.lines = clamp((e - 0.55) / 0.4, 0, 1);
  const V = CG.v; V.cx = mix(A.cx, B.cx); V.cy = mix(A.cy, B.cy); V.r = mix(A.r, B.r);
  V.moon = { x: mix(A.moon.x, B.moon.x), y: mix(A.moon.y, B.moon.y), r: B.moon.r };
  CG.yaw = mix(A.yaw, B.yaw); CG.pitch = mix(A.pitch, B.pitch); CG.dirty = true;
  const s = V.r / B.r, tr = `translate(${(V.cx - B.cx).toFixed(2)}px,${(V.cy - B.cy).toFixed(2)}px) scale(${s.toFixed(5)})`;
  $('cg-gl').style.transform = $('cg-rim').style.transform = tr;
  if (e >= 1) cgsFlyEnd();
}
function cgsFlyEnd() {
  const F = CGA.fly;
  if (!F) return;
  CGA.fly = null; CGA.lines = 1;
  Object.assign(CG.v, { cx: F.to.cx, cy: F.to.cy, r: F.to.r, moon: F.to.moon }); CG.yaw = F.to.yaw; CG.pitch = F.to.pitch;
  $('cg-gl').style.transform = $('cg-rim').style.transform = '';
  CG.dirty = true;
}

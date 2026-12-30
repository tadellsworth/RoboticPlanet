'use strict';
/*
 * Colorblind colors (the owner, Dec 29 2026): Settings has a switch, off by default and kept on this device. With it on
 *  - the four colonies are blue, orange, yellow and violet instead of blue, red, green and purple (CB.sets: PLAYER_COLORS,
 *    their names, Contingency's sides, the charts, the minimap's warbots), and their art is recolored to match (CB.art);
 *  - what says good or bad by green or red says it by blue or orange (cbc on the map, the variables of body.colorblind in
 *    style.css), and a spot where a building can't stand has a cross through it;
 *  - a rival's robots each have a ring in their side's color under them (cbRing), so friend or foe doesn't hang on a color.
 * The usual set mixes up blue and green for people with tritanopia and red and green for those with deuteranopia; this one
 * stays apart for them and for protanopia (tools/colorblind-test.js measures both).
 * Only the look, on this device alone: the game itself never reads it, so players in one game can each have their own.
 * Loaded right after js/defs.js, before anything keeps a copy of the colors.
 */

const CB = {
  key: 'terrafall.colorblind', on: false,
  sets: [
    { colors: PLAYER_COLORS.slice(), names: RIVAL_NAMES.slice(), chart: ['#1d9fcc', '#e0475c', '#3fb854', '#9452e0'], bots: ['#bff2ff', '#ffc2ca', '#c6f4cc', '#e4cbff'] },
    { colors: ['#38d4ff', '#ff5a1f', '#ffe83d', '#a03cff'], names: ['Blue', 'Orange', 'Yellow', 'Purple'], chart: ['#38b4e8', '#e8561c', '#e6d03a', '#8c3ae0'], bots: ['#bff2ff', '#ffc4a8', '#fff6b8', '#dcb8ff'] },
  ],
  // Whose art a colony wears in place of its own ('<name>@<team>'): 5 is orange, 6 yellow, made from the red art as green and
  // purple are (recolorArt in js/render.js). An even one stands in with the blue art and an odd one with the red where there are only those two.
  art: [0, 5, 6, 3],
  // The map's green and red marks, and what they are instead.
  tones: {
    '#9dffb8': '#7fd0ff', '#7dffa0': '#5fc0ff', '#8ff0a0': '#7fd0ff', '#7bea6b': '#4fb4ff',
    '#ff6b6b': '#ff6a2a', '#ff5a6e': '#ff6a2a', '#ff5a5a': '#ff5a1f', '#ffd166': '#ffe14a', '#ffcf4a': '#ffe14a',
    'rgba(157,255,184,0.5)': 'rgba(127,208,255,0.5)', 'rgba(157,255,184,0.6)': 'rgba(127,208,255,0.7)', 'rgba(157,255,184,0.18)': 'rgba(127,208,255,0.22)',
    'rgba(255,107,107,0.5)': 'rgba(255,106,42,0.6)', 'rgba(255,107,107,0.9)': 'rgba(255,106,42,0.95)',
    'rgba(125, 255, 160, 0.3)': 'rgba(95, 192, 255, 0.35)', 'rgba(255, 107, 107, 0.4)': 'rgba(255, 106, 42, 0.45)',
  },
};
/** A mark's color on the map: itself, or its stand-in with colorblind colors on. */
function cbc(c) { return CB.on && CB.tones[c] || c; }

/** Under a rival's robot, a ring in its color with a dark edge: friend or foe at a glance, whatever its lights look like. */
function cbRing(ctx, u, sx, sy, s) {
  if (R.clean || u.owner < 0 || u.owner > 3 || isWild(u.owner) || !foes(ME, u.owner)) return;
  const r = s * (isArmy(u) ? 0.42 : 0.34), ga = ctx.globalAlpha;
  ctx.beginPath(); ctx.ellipse(sx, sy + s * 0.04, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.globalAlpha = ga * 0.55; ctx.strokeStyle = '#0b0e14'; ctx.lineWidth = Math.max(3, s * 0.075); ctx.stroke();
  ctx.globalAlpha = ga; ctx.strokeStyle = PLAYER_COLORS[u.owner]; ctx.lineWidth = Math.max(1.6, s * 0.04); ctx.stroke();
}

/** Put the colors of set CB.on in place, wherever they are kept. */
function cbApply() {
  const s = CB.sets[CB.on ? 1 : 0], put = (a, b) => { for (let k = 0; k < 4; k++) a[k] = b[k]; };
  if (typeof LOOK_BASE === 'undefined') { put(PLAYER_COLORS, s.colors); put(RIVAL_NAMES, s.names); } // (the page is loading: js/polish3.js copies these)
  else { put(LOOK_BASE.colors, s.colors); put(LOOK_BASE.names, s.names); const was = P3.look; P3.look = ''; applyLook(was); }
  if (typeof CONT_CS_COLORS !== 'undefined') put(CONT_CS_COLORS, s.colors);
  if (typeof CHART !== 'undefined') put(CHART.series, s.chart);
  if (typeof MM_WARBOT !== 'undefined') put(MM_WARBOT, s.bots);
  if (document.body) document.body.classList.toggle('colorblind', CB.on);
}
function setColorblind(on) {
  CB.on = !!on;
  try { localStorage.setItem(CB.key, on ? '1' : '0'); } catch (e) { /* storage unavailable: this session only */ }
  cbApply();
  if (typeof R !== 'undefined') gpuReset(); // (every picture kept with a colony's color in it is made again)
  const mp = $('screen-mp');
  if (mp) mp.dataset.bases = '';
}
try { CB.on = localStorage.getItem(CB.key) === '1'; } catch (e) { /* storage unavailable */ }
if (CB.on) cbApply();
/** At the end of loading: what came after this file, and the switch in Settings. */
function initColorblind() {
  if (CB.on) cbApply();
  const sw = () => pauseSwitch('p-colorblind', CB.on), prev = UI.syncSwitches;
  sw();
  $('p-colorblind').onclick = () => { setColorblind(!CB.on); sw(); sfx('click'); };
  UI.syncSwitches = () => { if (prev) prev(); sw(); };
}

'use strict';
/*
 * Terrafall: the lights of land robots, at night and below ground. Looks only.
 *
 * Every one has headlights: a soft beam from each lamp (drawHeadlights' pictures, or spLamps with the places of its own lamps).
 * Here are the rest: work lamps on its own hull, so that it doesn't sink into the dark, and two red tail lamps. The pool of
 * light it casts on a cave's floor is ugLamps' (js/caves-ui.js). On The Gray Sound their Dry Suits have their own lights.
 */
const BOT_LIT = {
  hull: 0.4,   // how much of its own picture is added over itself
  bright: { arccaster: 0.15, bulwark: 0.22, landbeacon: 0.12, crucible: 0.2, rainmaker: 0.25, tanker: 0.25 }, // (less on those with a bright lamp or a pale hull: they'd turn white)
  tail: 0.5,   // its brake lamps, dimmed, while it isn't braking
  least: 9,    // px: smaller than this on the screen, nothing is added
  // places of the lamps (shares of the picture's size) on robots whose headlights picture would sit wrong
  lamps: { bulwark: { front: 0.36, wide: 0.17 }, torch: { front: 0.2, wide: 0.15 }, skirmisher: { front: 0.29, wide: 0.11 }, arccaster: { front: 0.29, wide: 0.16 }, railgunner: { front: 0.16, wide: 0.16 } },
};
/** How dark it is for a robot's lights, 0 to 1. */
function botDark() { return !TOD.active || S.ocean ? 0 : TOD.state.headlights || 0; }
/** Robot u's work lamps and tail lamps over its picture `art`, just drawn at (x, y), `size` wide, way a. */
function botWorkLights(ctx, u, art, x, y, size, a) {
  const n = botDark(); if (n < 0.02 || !art || size < BOT_LIT.least) return;
  const tail = !(u.drive < 0) && ART[u.type + '-brake'];
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; const k = ctx.globalAlpha;
  ctx.globalAlpha = k * (BOT_LIT.bright[u.type] || BOT_LIT.hull) * n; drawArt(ctx, art, x, y, size, a);
  ctx.restore();
  if (tail) { ctx.save(); ctx.globalAlpha *= BOT_LIT.tail * n; drawArt(ctx, tail, x, y, size, a); ctx.restore(); }
}
/** Two beams from robot u's own lamps (BOT_LIT.lamps). */
function botBeams(ctx, u, x, y, size, a) { const K = BOT_LIT.lamps[u.type], n = botDark(); if (K && n > 0.02) spLamps(ctx, x, y, size, a, K, n); }

'use strict';
/*
 * Terrafall — grow lamps: plants underground (the owner, Dec 29 2026: "I want to be able to live totally underground").
 * Two buildings on the Terraform tab, for the caves under a map and the Underway alone (lampRoof: not the Hollow or
 * Hollowgate, maps built on what they lack); the numbers are LAMP and BDEFS.grovelamp / farmlamp in js/defs.js.
 *
 *  - The Grove Lamp (Q) is a Grove Planter with its own light: its Agribot plants stalks within LAMP.reach, and a
 *    Harvester cuts them for Fiber (the planting is js/sim.js's, as for a Grove Planter: BDEFS.plant).
 *  - The Farm Lamp (B) needs no robot: it turns the open ground within LAMP.reach into farm ground (S.fert), a tile every
 *    LAMP.every s, the nearest first, and Bio Farms work there as on fertile soil. When it goes, so does its farm ground
 *    (lampOut), unless another Farm Lamp reaches it. Crops that stand can still be cut.
 *
 * The rules are in js/world.js (lampRoof to lampOut, after caveBan; no state of their own: S.fert is saved and hashed).
 * This file is the interface and changes nothing. Rivals don't build them. Test: tools/lamps-test.js.
 */

const LAMP_TYPES = ['grovelamp', 'farmlamp'];
const LAMP_COL = { grovelamp: '198,91,255', farmlamp: '255,210,122' };
/** The lamps on the Terraform tab: none on a map with no caves. */
function lampTypes() { return S && lampMap() ? LAMP_TYPES : []; }
/** Their cards, after stage 4's (openBuildMenu binds them as it does every building card). */
function lampCards() {
  const have = playerGoods(ME), sites = siteCount(ME);
  return lampTypes().map((t) => {
    const k = BUILD_KEYS.terra[t].toUpperCase();
    return `<button class="bcard" data-t="${t}" data-g="terra" ${sites >= MAX_SITES ? 'disabled' : ''} title="${BDEFS[t].name}"><kbd data-tab="${BUILD_TAB_KEYS.terra}" data-key="${k}">${k}</kbd><img src="${iconFor(t)}" alt="">` +
      `<div class="bname">${BDEFS[t].name}</div><div class="bcost">${costHTML(BDEFS[t].cost, have)}</div><div class="bhave">${ownedText(t)}</div></button>`;
  }).join('');
}
/** Open ground a lamp at (i, j) would light. */
function lampRoom(i, j) {
  let n = 0; const zone = S.zone[tIdx(i, j)];
  lampEach(i, j, (t) => { if (S.fert[t] || lampSoilOk(t, ME, zone)) n++; });
  return n;
}
/** What the placing banner says about a lamp at (i, j). */
function lampPlaceText(type, i, j) {
  if (!lampRoof(tIdx(i, j))) return '';
  const n = lampRoom(i, j);
  return n ? ` <span class="ok">${n} open tiles in its light.</span>${type === 'grovelamp' ? ' It needs an Agribot, and a Harvester to cut the stalks.' : ' Build Bio Farms in it.'}` : ' <span class="err">No open ground in its light.</span>';
}
/** A Farm Lamp's panel rows (buildingSheet; a Grove Lamp has a Grove Planter's). */
function lampPanel(b) { return b.type === 'farmlamp' ? [`<div class="kv"><span>Farm ground</span><span>${lampSoil(b)[0]} tiles</span></div>`] : []; }
/** The ring of its light, while it is placed or selected (drawRanges). */
function lampRanges(ctx, type, x, y, ox, oy, z) {
  ctx.save(); ctx.fillStyle = `rgba(${LAMP_COL[type]},0.08)`; ctx.strokeStyle = `rgba(${LAMP_COL[type]},0.9)`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox + (x + 0.5) * z, oy + (y + 0.5) * z, (LAMP.reach + 0.5) * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
}
/** Its light on a cave's floor (ugLamps): colored, and as wide as its reach. */
function lampLight(b) { return { x: b.x + 0.5, y: b.y + 0.5, r: LAMP.reach + 1.6, c: b.type === 'grovelamp' ? [0.92, 0.66, 1] : [1, 0.9, 0.68], k: 1, s: 1 }; }
/** A tile of its farm ground (or the soft edge of the one beside it), drawn on the cave's floor. */
function lampPaint(ctx, i, j, x, y, t) { if (!paintFertile(ctx, i, j, x, y, t, null, 0) && S.fert[t]) drawFertile(ctx, i, j, x, y); }
/** The lamps' own glow over the cave's floor (ugOpenLight, added to what is there). */
function lampGlows(ctx, ox, oy, z, v0, v1) {
  for (const b of S.buildings) {
    if (!BDEFS[b.type].lamp || b.dead || !b.built || b.x < v0.x - 6 || b.x > v1.x + 6 || b.y < v0.y - 6 || b.y > v1.y + 6 || !ugKnownAt(b.x, b.y)) continue;
    const x = ox + (b.x + 0.5) * z, y = oy + (b.y + 0.5) * z, r = (LAMP.reach + 0.8) * z, g = ctx.createRadialGradient(x, y, 0, x, y, r), c = LAMP_COL[b.type];
    g.addColorStop(0, `rgba(${c},0.3)`); g.addColorStop(0.45, `rgba(${c},0.14)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

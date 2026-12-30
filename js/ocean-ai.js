'use strict';
/*
 * How a rival plays The Gray Sound (js/ai.js runs the rest of it, and asks here for what this map alone has; every line
 * that asks starts with S.ocean, so nothing changes on any other map):
 *   - Its domes come first (seaAi, every think). Broken glass is raised again as soon as no enemy stands inside the ring,
 *     then every flooded factory is mended; cracked glass is mended for Cement. From AI_SEA.keep.from s it keeps the
 *     Stone to raise one back, its Cement Works resting for it.
 *   - A Pressure Dome of its own (seaNewDome): over factories left flooded with no dome, when a factory it wants finds no
 *     room under glass, and, Pioneer and up, one from AI_SEA.dome.at s so that not all of them stand under one glass.
 *   - Torpedo Turrets round its domes (AI_SEA.turret) once an enemy has a Sub Pen or a Pike, spread out, the enemy's side first.
 *   - A Sub Pen and Pikes from Colonist up (AI_SEA.pikes): they gather off the target's least guarded side, out of its
 *     turrets' reach, and go in together (seaRaid). With two turrets covering every side of it, something else is raided.
 *   - When a squid rises under one of its submarines, that one's engines go off, and on again when it has sunk away.
 *   - The Sunlit Reef (AI_SEA.reef, js/ocean-reef.js): at low tide its Pikes raid only by a gap no turret watches, and else set out
 *     so as to be there when the water is up, on the side with the fewest turrets; they leave before it drops. Between raids two
 *     lie in its own gaps at low tide. From Commander up it breaks a way of its own through the coral when both gaps are guarded.
 *   - It doesn't know of robots hidden in the kelp: seaHid, asked where js/ai.js counts the enemies near a place.
 *   - An ambush of its own from Commander up (AI_SEA.hide, seaAmbush): now and then a few warbots lie in a kelp patch its
 *     enemies walk past, let a bigger band go by, and go for what they can beat; then they come home.
 *   - Under the Ice (AI_SEA.ice): it builds nothing under a plate that is well cracked, and its robots step out from under
 *     one about to fall (js/ocean-ice.js). From Commander up its Pikes bring the ice down on what they can't get at any
 *     other way, or what one fall does more to than their torpedoes would (seaIcePick), and it opens a way of its own
 *     through an ice wall where none of the enemy's guns reach (seaBreach).
 * It uses no sea cave.
 */
const AI_SEA = {
  keep: { from: 300, cement: 12 },  // (the Stone kept back: OCEAN.dome.raise.cost; its Cement Works rest for it with this much Cement in store)
  mend: 0.8,                        // glass under this share of its strength is mended
  dome: { at: 600, most: 3 },
  pen: { normal: 480, hard: 420, warlord: 330, sovereign: 300 }, pen2: 1080, // a Sub Pen from here on (s), and a second where it wants more Pikes than one is home to
  pikes: { easy: 0, medium: 0, normal: 2, hard: 3, warlord: 4, sovereign: 4 },
  turret: { most: 4, off: 1.7 },    // (`off`: how far outside the glass one stands)
  // Raids: the first at `from` s, `gap` s between them; they wait `ready` s for one another to load, and `gather` s to meet `back`
  // tiles further out than where they fire from. `army`: no Pike is ordered with fewer robots that fight. `clear`: tiles kept off a turret's reach. `until`: a raid is over by then.
  raid: { from: { normal: 900, hard: 780, warlord: 660, sovereign: 600 }, gap: { normal: 120, hard: 90, warlord: 60, sovereign: 60 }, ready: 60, gather: 25, army: 8, rest: 150, behind: 4, back: [6, 4, 2.5], clear: 0.6, until: 150 },
  // An ambush in the hiding kelp (seaAmbush), Commander and up: the first party from `from` s; `gap` s from one that sprang to the
  // next, `idle` s from one that no one came past; `look` s till it looks again when it had no one to send, or nowhere.
  hide: {
    from: { hard: 480, warlord: 420, sovereign: 360 }, gap: { hard: 240, warlord: 180, sovereign: 150 }, idle: 60, look: 10,
    // Who goes: none with fewer than `army` robots that fight, or `behind` fewer than the enemy; nor with `over` times the enemy's
    // and four more, when it goes for their Command Base instead (aiMarch). `share` of its army, `least` to `most`, of these kinds
    // (its Bulwarks, Torches and the rest lead its attacks), with this much charge and share of their strength.
    army: 10, behind: 5, over: 3, share: 0.2, least: 2, most: 5, kinds: ['warbot', 'skirmisher'], bat: 70, hp: 0.8,
    // Where. Enemies seen within `see` tiles of a patch (each think counts for `fade` of the next) are worth `seen` each, `seenMost`
    // at most; each building of theirs within `blds` 1, `bldsMost` at most; their way to its base within `way` `wayWorth`. Less:
    // `land` on their land, where the battery runs down; `last` where it lay last; `tile` for each tile from home. It goes for
    // `worth` at least, and never within `fort` of a garrison of theirs, which would come out, nor `deep` times as far from home
    // as from their Command Base: a party sent to the patch at their door was shot down on the way in.
    see: 4.5, fade: 0.99, seen: 0.25, seenMost: 6, blds: 7, bldsMost: 4, way: 5, wayWorth: 1.5, land: 3, last: 1.5, tile: 0.02, worth: 2, fort: 7.5, deep: 1.5,
    walk: 2.5, stay: 210, low: 40, short: 7, // s a tile to get there; s it lies there with no one coming; home with less charge than this, or an army this small
    // It springs on an enemy within `spring` tiles (as far as a robot on a flag goes for one by itself). One that goes faster than
    // `fast` tiles a second (as it comes nearer, or on its way off) it leaves be, a Hauler on a road above all, unless its way
    // takes it within `close`: it would be gone before they reach it. Nor with more of their army within `band` tiles, all of a
    // long column, than of its own within `reach`. Then home, with `more` more of theirs within `reach` than its own, `linger` s
    // after the last one, or `fight` s after it sprang.
    spring: 3.5, close: 2.2, fast: [1.3, 0.8], band: 11, reach: 6, more: 1, linger: 5, fight: 60,
    again: 300, // s before one lies in a patch again where one was seen
  },
  // Under the Ice. `keep`: how far gone a plate is before it builds nothing there. `most`: the most of what a building is worth
  // that a fall counts for when it lives through one; `bot`: each enemy robot under it. A way through a wall: the first from
  // `from` s, `gap` s between looks, for one that takes `gain` tiles off the way to the enemy (so its army goes that way, and not by the gaps the enemy watches), no more than `deep` tiles of ice,
  // with no enemy gun within its reach and `clear` tiles more; `army` and as many robots that fight as it needs to use it.
  ice: { from: { hard: 540, warlord: 420, sovereign: 360 }, keep: 0.3, bot: 0.4, gap: 60, gain: 3, deep: 5, clear: 2, army: 10, torches: 2, close: 2 },
  // The Sunlit Reef. `lead`: s it allows for the way beside the time it takes, when it sets out for a high tide; `leave`: s before the
  // reefs close that its raid ends; `risk`: the levels that sometimes forget to leave a reef in time, and attack from over one;
  // `guard`: how many Pikes lie in its gaps at low tide, `spare` s before the water rises they go home; `watch`: a gap with an enemy
  // gun or garrison this near is guarded.
  reef: { lead: 25, leave: 25, risk: ['easy', 'medium', 'normal'], guard: 2, spare: 25, watch: 7, pikes: 4 },
};
/** What a raid is worth on each kind of building outside a dome (the rest: 2). A dome: `dome`, and `dry` for each factory under it. */
const AI_SEA_VALUE = { dome: 6, dry: 2.5, subpen: 8, torpturret: 5, mine: 5, tap: 5, pump: 4, charger: 4, harvester: 4, farm: 4, quarry: 3, depot: 3, outpost: 3 };

/** Rival p's domes, submarines and Stone, every think. */
function seaAi(p, me, lander, lvl) {
  const P = S.players[p], O = OCEAN.dome, have = playerGoods(p), easy = S.difficulty === 'easy';
  let down = 0;
  for (const b of me) {
    if (!b.gl || b.dead || !b.built) continue;
    const G = b.gl;
    if (!G.up) { down++; if (seaPend(b) <= 0) seaGlassWork(p, b, true); continue; }
    seaMendAll(p, b);
    const n = G.hp < seaRing(b).hp * AI_SEA.mend && (!easy || S.time - G.hit > 6) ? seaMendCost(b) : 0;
    if (n && (have.cement || 0) >= n + (b.type === 'lander' ? 0 : 4)) seaGlassWork(p, b, false);
    // Robots breaking a dome near home bring the army back, as at the Command Base itself (torpedoes don't: no one could reach the subs).
    if (!easy && b !== lander && S.time - G.hit < 30 && b.lastHit !== b.torpHit && dist2(b.x, b.y, lander.x, lander.y) <= 400) P.homeCall = S.time + 20;
  }
  seaNewDome(p, me, lander, have);
  // The Stone to raise a dome: the Cement Works rest while there's less in store (and Cement enough, unless a dome is down).
  const want = (O.raise.cost.stone || 0) + (P.seaDome > S.time ? BDEFS.pdome.cost.stone : 0);
  const rest = S.time >= AI_SEA.keep.from && (have.stone || 0) < want && (down > 0 || (have.cement || 0) >= AI_SEA.keep.cement);
  for (const b of me) {
    if (b.type !== 'kiln' || !b.built || b.sunk) continue;
    if (rest) { if (!b.paused) { setPaused(b, true); b.seaRest = 1; } } else if (b.seaRest) { delete b.seaRest; if (b.paused) setPaused(b, false); }
  }
  seaSquidAi(p);
  if (AI_SEA.pikes[S.difficulty] && warOn()) seaRaid(p, me, lander);
  if (S.reef && AI_SEA.pikes[S.difficulty] && warOn()) reefGuard(p);
  if ((S.ice || S.reef) && AI_SEA.ice.from[S.difficulty] && warOn() && !P.passive) seaBreach(p, lander);
  if ((AI_SEA.hide.from[S.difficulty] || (P.seaHide && P.seaHide.on)) && warOn() && !P.passive) seaAmbush(p, lander);
}

/** Rival p's submarines and the squid: engines off while one rises under them, on again once it has sunk away. */
function seaSquidAi(p) {
  if (S.reef) return; // (none there)
  for (const u of S.bots) {
    if (u.dead || u.owner !== p || !BOTS[u.type].sub || !u.sf) continue;
    const q = squidOn(u);
    if (q && q.ph === 'rise') { if (!u.quiet) subQuiet(p, [u.id], true); } else if (!q && u.quiet) subQuiet(p, [u.id], false);
  }
}

/** Rival p's flooded factories that no dome of its stands over any more (the Airlock went with the glass). */
function seaLost(p) { return S.buildings.filter((b) => !b.dead && b.sunk && b.owner === p && !seaDome(tIdx(b.x, b.y))); }

/**
 * A Pressure Dome for rival p when one is due: over what lies flooded in the open, for a factory that found no room under
 * glass (P.noSpot: aiFindSpot), or the second dome. Paid straight from storage, it takes no place among its sites.
 */
function seaNewDome(p, me, lander, have) {
  const P = S.players[p], mine = me.filter((b) => BDEFS[b.type].glass && !b.dead), lost = seaLost(p).length > 0, tried = P.seaFor ? getE(P.seaFor) : null;
  if (lost && tried && !tried.dead && tried.gl && tried.gl.up) { for (const b of seaLost(p)) demolish(b); P.seaFor = 0; return; } // (a dome went up for them and doesn't reach them: they make way, and the plan builds new ones under glass)
  if (mine.length >= AI_SEA.dome.most || mine.some((b) => !b.built)) return;
  const full = Object.keys(P.noSpot || {}).some((t) => SEA_DRY.has(t) && S.time < P.noSpot[t].until);
  if (!lost && !full && (mine.length || S.difficulty === 'easy' || S.time < AI_SEA.dome.at)) return;
  P.seaDome = S.time + 10; // (Stone saved for it: seaAi)
  if ((have.stone || 0) < BDEFS.pdome.cost.stone + (lost || S.time < AI_SEA.keep.from ? 0 : OCEAN.dome.raise.cost.stone)) return;
  const q = aiFindSpot(p, 'pdome', lander), r = q && placeSite(p, 'pdome', q.x, q.y);
  if (r && r.ok) { r.building.prio = 'high'; r.building.sitePrio = 1; P.seaFor = lost ? r.building.id : 0; }
}

/** Rival p's build plan with what this map asks for put first (aiThink). */
function seaPlan(p, me, counts, plan) {
  const front = [], k = (t) => counts[t] || 0;
  if (warOn()) {
    // Torpedo Turrets, one for an enemy's first Pen or Pike and one more for each Pike after.
    let foe = 0, pen = 0;
    for (const u of S.bots) if (!u.dead && u.type === 'pike' && foes(u.owner, p)) foe++;
    for (const b of S.buildings) if (!b.dead && b.built && b.type === 'subpen' && foes(b.owner, p)) pen = 1;
    const tn = Math.min(S.mission ? 1 : AI_SEA.turret.most, Math.max(pen, foe)); // (a mission's rival: one, so the two Pikes its hint asks for stay enough)
    if (k('torpturret') < tn && k('smelter')) front.push(['torpturret', tn]);
    // A Sub Pen for its Pikes.
    const pikes = AI_SEA.pikes[S.difficulty] || 0;
    const pn = !pikes || S.time < AI_SEA.pen[S.difficulty] || !k('foundry') || !k('fab') ? 0 : pikes > SPACE.holds && S.time >= AI_SEA.pen2 ? 2 : 1;
    if (k('subpen') < pn) front.push(['subpen', pn]);
  }
  return front.length ? front.concat(plan) : plan;
}
/** May rival p start a `type` with its Alloy and Chips still to come (they go straight into its robots, and never lie in store)? */
function seaNow(p, type) { return (type === 'subpen' || type === 'torpturret') && aiAffordable(p, type, ['alloy', 'chip']); }

/** How good tile (i, j) is for this map's own buildings (aiSearchSpot): undefined for any other. (ex, ey): the enemy's Command Base. */
function seaSpot(p, type, i, j, dHome, ex, ey) {
  if (type === 'subpen') return -Math.abs(dHome - 9) * 0.7 + dist(i, j, ex, ey) * 0.1; // (behind the base, out of the way of its roads)
  if (type === 'torpturret' && S.reef) { // (The Sunlit Reef: every second one just inside one of its own gaps, the first by a dome)
    const own = S.buildings.filter((b) => !b.dead && b.owner === p && b.type === type), g = own.length % 2 ? S.ocean.reef.gaps.filter((q) => reefHome(p, q) && !own.some((b) => dist2(b.x, b.y, q.x, q.y) < 25)) : [];
    if (g.length) return 20 - Math.min(...g.map((q) => dist(i + 0.5, j + 0.5, q.x + q.dx * 3, q.y + q.dy * 3))) * 2;
  }
  if (type === 'torpturret') { // beside its domes: the enemy's side first, then well apart
    let near = 99, apart = 9;
    for (const b of S.buildings) {
      if (b.dead || b.owner !== p) continue;
      if (b.gl) near = Math.min(near, Math.abs(dist(i, j, b.x, b.y) - seaRing(b).r - AI_SEA.turret.off));
      if (b.type === type) apart = Math.min(apart, dist(i, j, b.x, b.y));
    }
    return -near * 2 + apart - dist(i, j, ex, ey) * 0.25;
  }
  if (type !== 'pdome') return undefined;
  let open = 0, taken = 0, sunk = 0;
  seaDisc(tIdx(i, j), OCEAN.dome.pdome.r, (t) => {
    const b = S.bAt[t] ? getE(S.bAt[t]) : null;
    if (b) { if (b.sunk && b.owner === p) sunk++; } else if (S.res[t] || S.fert[t]) taken++; else open++;
  });
  return sunk * 12 + open * 0.35 - taken * 0.5 - dHome * 0.45 + Math.min(dist(i, j, ex, ey), 60) * 0.1;
}

/* ------------------------------------------------------------------ its Pikes */

/** How many enemy Torpedo Turrets reach a submarine of p's at (x, y) (The Sunlit Reef: with the water up, `over`, or down). */
function seaGuns(p, x, y, over = !S.reef || reefOver()) {
  let n = 0;
  for (const b of S.buildings) {
    if (b.dead || !b.built || !BDEFS[b.type].torp || !foes(b.owner, p)) continue;
    const r = BDEFS[b.type].range + AI_SEA.raid.clear;
    if (dist2(b.x + 0.5, b.y + 0.5, x, y) <= r * r && (over || reefFree(b.x + 0.5, b.y + 0.5, x, y))) n++; // (The Sunlit Reef: no torpedo goes through coral at low tide)
  }
  return n;
}
/** The side to come at enemy building b from, for submarines of p's from (hx, hy): { a (the angle off it), n (turrets that reach there), x, y (where they gather) }. */
function seaSide(p, b, hx, hy, over = !S.reef || reefOver()) {
  const o = torpAim(b, hx, hy), keep = SUB.pike.hold + o.r, a0 = datan2(hy - o.cy, hx - o.cx), at = (a, r) => [o.cx + dcos(a) * r, o.cy + dsin(a) * r];
  const on = (q) => q[0] >= 1 && q[1] >= 1 && q[0] <= S.W - 1 && q[1] <= S.H - 1;
  let best = null;
  for (let k = 0; k < 12; k++) {
    const a = wrapAngle(a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6)), q = at(a, keep); // (the near side first, then round it either way)
    if (!on(q) || (S.reef && !reefSide(p, o, a, q, hx, hy, over))) continue;
    const n = seaGuns(p, q[0], q[1], over);
    if (best && n >= best.n) continue;
    let g = null;
    for (const r of AI_SEA.raid.back) { const w = at(a, keep + r); if (on(w) && !seaGuns(p, w[0], w[1]) && !(S.reef && reefAt(w[0], w[1]))) { g = w; break; } }
    best = { a, n, x: g ? g[0] : -1, y: g ? g[1] : -1 };
    if (!n && g) break;
  }
  return best;
}
/** What `n` Pikes of rival p's go for: { b, side }, or null: the richest dome or building none (or, for three of them, one) of the enemy's turrets covers. */
function seaRaidPick(p, L, n, over) {
  let best = null, bs = 0.5;
  const dry = new Map();
  for (const b of S.buildings) if (!b.dead && b.built && SEA_DRY.has(b.type) && !b.sunk) { const d = seaOver(b); if (d) dry.set(d.id, (dry.get(d.id) || 0) + 1); }
  for (const b of S.buildings) {
    if (b.dead || !b.built || b.owner < 0 || isWild(b.owner) || !foes(b.owner, p) || BDEFS[b.type].barrier || BDEFS[b.type].viaduct || (!(b.gl && b.gl.up) && (seaOver(b) || captureOnly(b) || BDEFS[b.type].glass)) || torpWhy(b)) continue;
    const v = b.gl && b.gl.up ? AI_SEA_VALUE.dome + AI_SEA_VALUE.dry * (dry.get(b.id) || 0) - Math.max(0, b.gl.hp / SUB.pike.dome - n * SUB.pike.tubes) * 0.4 : AI_SEA_VALUE[b.type] || 2;
    const most = v - dist(b.x, b.y, L.x, L.y) * 0.04;
    if (most <= bs) continue;
    const side = seaSide(p, b, L.x + 0.5, L.y + 0.5, over);
    if (!side || side.n > (n >= 3 ? 1 : 0)) continue;
    const s = most - side.n * 5;
    if (s > bs) { bs = s; best = { b, side, s }; }
  }
  return best;
}
/**
 * Under the Ice: what `n` Pikes of rival p's bring the ice down on: { b (the best thing under it), t (a tile to shoot at),
 * a, x, y (where they gather), s (its worth, on seaRaidPick's scale) }, or null. Nothing with a building of its own or an
 * ally's under it, nor more ice than their `shots` torpedoes bring down, with AI_SEA.ice.close cracks closed again on the way.
 */
function seaIcePick(p, L, n, shots = n * SUB.pike.tubes) {
  const I = S.ice, plate = S.ocean.ice.plate, on = new Map(), A = AI_SEA.ice, no = new Set(), worth = (k, v, b) => { const q = on.get(k) || { v: 0, b: null, bv: 0 }; q.v += v; if (b && v > q.bv) { q.b = b; q.bv = v; } on.set(k, q); };
  const dry = new Map();
  for (const b of S.buildings) if (!b.dead && b.built && SEA_DRY.has(b.type) && !b.sunk) { const d = seaOver(b); if (d) dry.set(d.id, (dry.get(d.id) || 0) + 1); }
  for (const b of S.buildings) {
    if (b.dead || b.owner < 0 || isWild(b.owner)) continue;
    const under = new Set();
    if (b.gl && b.gl.up) seaDisc(tIdx(b.x, b.y), seaRing(b).r, (t) => { if (seaGlass(t) === b) under.add(plate[t]); });
    else if (!seaOver(b) && !BDEFS[b.type].glass && !BDEFS[b.type].viaduct) { if (!S.cave[tIdx(b.x, b.y)]) under.add(plate[tIdx(b.x, b.y)]); } else continue;
    for (const k of under) {
      if (!k) continue;
      if (!foes(b.owner, p)) { no.add(k); continue; }
      if (!b.built || BDEFS[b.type].barrier) continue;
      if (b.gl && b.gl.up) worth(k, (AI_SEA_VALUE.dome + AI_SEA_VALUE.dry * (dry.get(b.id) || 0)) * Math.min(1, sq(ICE.glass / b.gl.hp)), b); // (one fall breaks it, or gets it part of the way)
      else worth(k, (AI_SEA_VALUE[b.type] || 2) * Math.min(1, ICE.hurt / Math.max(1, b.armor)), b);
    }
  }
  for (const u of S.bots) if (!u.dead && !u.inside && u.owner >= 0 && !isWild(u.owner) && foes(u.owner, p) && !BOTS[u.type].craft && !seaHid(u)) { const k = iceOver(u); if (on.has(k)) worth(k, A.bot); }
  let best = null, bs = 0.5;
  for (const [k, q] of on) {
    if (no.has(k) || !q.b || I.st[k] || Math.ceil((ICE.need[I.th[k]] - Math.max(0, I.cr[k] - A.close)) / ICE.aimed) > shots) continue;
    const c = iceMid(k), most = q.v - dist(c.x, c.y, L.x, L.y) * 0.04;
    if (most <= bs) continue;
    const H = iceHang(p, k, L.x + 0.5, L.y + 0.5);
    if (!H || H.n > (n >= 3 ? 1 : 0) || most - H.n * 5 <= bs) continue;
    bs = most - H.n * 5; best = { b: q.b, t: H.t, a: 0, x: H.x, y: H.y, s: bs };
  }
  return best;
}
/** Is tile t under ice too far gone to build there (aiSearchSpot)? */
function iceWeak(t) { const I = S.ice, k = S.ocean.ice.plate[t]; return !!k && !S.cave[t] && (I.st[k] === 1 || (!I.st[k] && I.cr[k] >= ICE.need[I.th[k]] * AI_SEA.ice.keep)); }
/**
 * Under the Ice, every think, from Commander up: a way of rival p's own through an ice wall, the one that takes the most off
 * its army's way to the enemy's Command Base (AI_SEA.ice), where no enemy gun reaches. Its Torches at home cut it, or two
 * Pikes lying loaded in their pens shoot it.
 */
function seaBreach(p, L) {
  const P = S.players[p], A = AI_SEA.ice;
  if (S.time < (P.iceNext ?? A.from[S.difficulty])) return;
  P.iceNext = S.time + A.gap;
  const foe = rivalOf(p), E = foe >= 0 ? getE(S.players[foe].lander) : null;
  if (!E || E.dead || aiArmyOf(p) < A.army || P.homeCall > S.time || S.bots.some((u) => !u.dead && u.owner === p && u.task && ((u.task.type === 'tideburn' && u.task.ice) || u.task.type === 'reef' || (u.task.type === 'tideburn' && u.task.reef) || (u.task.type === 'ice' && (u.task.line || iceWallAt(u.task.t)))))) return;
  if (S.reef && !reefGuarded(p)) return; // (The Sunlit Reef: a gap is quicker, while one is open)
  const walls = S.reef ? S.ocean.reef.wall : S.ocean.ice.wall, wallAt = S.reef ? reefWallAt : iceWallAt;
  const torches = S.bots.filter((u) => !u.dead && u.owner === p && BOTS[u.type].flame && (!u.task || u.inside) && (u.bat ?? 100) > 60 && u.hp > u.maxHp * 0.7).sort((a, b) => a.id - b.id).slice(0, A.torches);
  const pikes = torches.length || P.seaRaid ? [] : S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'pike' && !u.sf && !u.task && pikeReady(u, getE(u.home))).slice(0, S.reef ? AI_SEA.reef.pikes : 2);
  if (!torches.length && !pikes.length) return;
  const deep = S.reef && !torches.length ? Math.min(A.deep, Math.floor((pikes.length * SUB.pike.tubes) / REEF.need)) : A.deep;
  const open = (t) => S.terrain[t] !== T_ROCK && S.terrain[t] !== T_CHASM, W = S.W, N = W * S.H;
  const far = (from) => { const D = new Int32Array(N).fill(-1), q = [from]; D[from] = 0; for (let h = 0; h < q.length; h++) { const a = q[h], i = a % W, j = (a / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!inMap(i + dx, j + dy)) continue; const b = a + dx + dy * W; if (D[b] < 0 && open(b)) { D[b] = D[a] + 1; q.push(b); } } } return D; };
  const a = tIdx(L.x, L.y), b = tIdx(E.x, E.y), from = far(a), to = far(b), now = from[b] < 0 ? 999 : from[b];
  let best = null, bs = (S.reef ? -8 : A.gain) - 0.5; // (with both gaps guarded, a way that is a little longer is worth it too)
  for (const t of walls) {
    if (!wallAt(t)) continue;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      let i = t % W, j = (t / W) | 0, n = 0; const s = inMap(i - dx, j - dy) ? t - dx - dy * W : -1;
      if (s < 0 || !open(s)) continue; // (from its first tile only)
      while (inMap(i, j) && wallAt(tIdx(i, j))) { i += dx; j += dy; n++; }
      if (!inMap(i, j) || n > deep) continue;
      const e = tIdx(i, j); if (!open(e) || from[s] < 0 || from[e] < 0 || to[s] < 0 || to[e] < 0) continue;
      const back = from[e] + to[s] < from[s] + to[e], gain = now - (back ? from[e] + to[s] : from[s] + to[e]) - n - 1;
      if (gain <= bs || (S.reef && !reefRing(p, s, e))) continue;
      const near = back ? e : s, x = (near % W) + 0.5, y = ((near / W) | 0) + 0.5;
      if (S.buildings.some((g) => !g.dead && g.built && g.owner >= 0 && !isWild(g.owner) && foes(g.owner, p) && ((BDEFS[g.type].range && dist2(g.x + 0.5, g.y + 0.5, x, y) <= sq(BDEFS[g.type].range + A.clear)) || (g.garrison && g.garrison.length && dist2(g.x + 0.5, g.y + 0.5, x, y) <= sq(AI_SEA.hide.fort))))) continue;
      bs = gain; best = { t: back ? tIdx(i - dx, j - dy) : t };
    }
  }
  if (!best) return;
  if (S.reef) reefShot(p, (torches.length ? torches : pikes).map((u) => u.id), best.t % W, (best.t / W) | 0);
  else if (torches.length) iceCutOrder(p, torches.map((u) => u.id), best.t % W, (best.t / W) | 0);
  else iceShot(p, pikes.map((u) => u.id), best.t % W, (best.t / W) | 0);
}
/** Rival p's Pikes: ordered, loaded, and sent out together (P.seaRaid: { ids, tgt, a, ph: 'gather' | 'go', x, y, t, ice?: the tile of ice they shoot at }). */
function seaRaid(p, me, L) {
  const P = S.players[p], A = AI_SEA.raid, lv = S.difficulty, want = AI_SEA.pikes[lv];
  if (aiCraftCount(p, me, 'pike') < want && S.time - (P.seaPikeT ?? -999) >= 15 && aiArmyOf(p) >= A.army) { P.seaPikeT = S.time; aiOrderCraft(p, me, 'pike'); }
  for (const b of me) if (b.type === 'subpen' && b.built) { if (b.yard && b.yard.pike > 0) b.prio = 'high'; else if (b.prio === 'high') delete b.prio; } // (its Foundry takes every bit of Alloy first otherwise, and the first Pike took ten minutes)
  // While a Sub Pen, or the Pike in its yard, waits for Alloy or Chips, the Bot Foundry rests (P.navRest: aiThink): A.rest s at most
  // for each, and not while the enemy has the bigger army or is at the door.
  const pen = me.find((b) => b.type === 'subpen' && (!b.built || (b.yard && b.yard.pike > 0))), army = aiArmyOf(p);
  if (!pen) P.penRest = 0;
  else {
    const K = pen.built ? BOTS.pike.round || {} : BDEFS.subpen.cost, got = (g) => (pen.stock[g] || 0) - (pen.built ? pen.res[g] || 0 : 0) + (pen.inc[g] || 0);
    if (P.penOf !== pen.id * 2 + (pen.built ? 1 : 0)) { P.penOf = pen.id * 2 + (pen.built ? 1 : 0); P.penRest = 0; }
    if (['alloy', 'chip'].some((g) => got(g) < (K[g] || 0)) && (P.penRest || 0) < A.rest && army >= A.army && army >= aiArmyOf(rivalOf(p)) - A.behind && !(P.homeCall > S.time)) { P.navRest = S.time; P.penRest = (P.penRest || 0) + Math.min(5, S.time - (P.penAt ?? S.time)); }
    P.penAt = S.time;
  }
  const R = P.seaRaid;
  if (R) {
    const us = R.ids.map(getE).filter((u) => u && !u.dead && u.owner === p && !u.rl && u.sf), T = getE(R.tgt);
    if (!us.length || !T || T.dead || !foes(T.owner, p) || torpWhy(T) || S.time - R.t > A.until || (R.hi && R.ph === 'go' && reefTime() < (AI_SEA.reef.risk.includes(lv) ? 1 : AI_SEA.reef.leave))) {
      delete P.seaRaid;
      P.seaNext = S.time + A.gap[lv];
      orderGunships(p, us.filter((u) => !u.task || u.task.type === 'hold').map((u) => u.id), 'home');
      return;
    }
    if (R.ice !== undefined && R.ph === 'go' && !us.some((u) => u.task && u.task.type === 'ice')) { // (the ice is down, or about to be: what they have left goes into what it fell on, if no turret can stop them)
      const side = S.ice.st[S.ocean.ice.plate[R.ice]] === 2 && us.some((u) => (u.torp ?? 0) > 1) ? seaSide(p, T, us[0].x, us[0].y) : null;
      if (S.ice.st[S.ocean.ice.plate[R.ice]] === 1) return;
      delete R.ice;
      if (side && !side.n) { R.a = side.a; seaStrike(p, us, T, R.a); } else R.t = S.time - A.until - 1;
      return;
    }
    if (R.hi && R.ph === 'gather' && !reefOver()) return; // (The Sunlit Reef: they wait for the water)
    if (R.ph !== 'gather' || (S.time - R.t < A.gather + dist(R.x, R.y, L.x, L.y) / 2 && us.some((u) => dist2(u.x, u.y, R.x, R.y) > 4))) return;
    R.ph = 'go';
    if (R.ice !== undefined) iceShot(p, us.map((u) => u.id), R.ice % S.W, (R.ice / S.W) | 0); else seaStrike(p, us, T, R.a);
    return;
  }
  if (S.time < (A.from[lv] ?? 900) || S.time < (P.seaNext || 0)) return;
  const all = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'pike'), set = all.filter((u) => !u.sf && !u.task && pikeReady(u, getE(u.home)));
  if (!set.length) { P.seaWait = 0; return; }
  if (!P.seaWait) P.seaWait = S.time;
  if (set.length < Math.max(2, all.length) && (set.length < 2 || S.time - P.seaWait < A.ready)) return; // (together: they wait for one another to load)
  const hi = S.reef ? reefWhen(p, L, set) : undefined; // (The Sunlit Reef: at this tide, or for the next high one)
  if (hi === null) return;
  const G = seaRaidPick(p, L, set.length, hi), K = S.ice && AI_SEA.ice.from[lv] ? seaIcePick(p, L, set.length, set.reduce((n, u) => n + (u.torp || 0), 0)) : null;
  if (K && (!G || K.s > G.s)) {
    P.seaWait = 0;
    P.seaRaid = { ids: set.map((u) => u.id), tgt: K.b.id, a: 0, ph: 'go', x: K.x, y: K.y, t: S.time, ice: K.t };
    iceShot(p, P.seaRaid.ids, K.t % S.W, (K.t / S.W) | 0);
    return;
  }
  if (!G) { P.seaNext = S.time + 20; return; } // (with nothing to raid, they stay loaded)
  P.seaWait = 0;
  const ids = set.map((u) => u.id), sd = G.side;
  P.seaRaid = { ids, tgt: G.b.id, a: sd.a, ph: sd.x >= 0 ? 'gather' : 'go', x: sd.x, y: sd.y, t: S.time };
  if (hi) { P.seaRaid.hi = 1; if (!reefOver()) P.seaRaid.t += reefTide().left; }
  if (sd.x >= 0) orderGunships(p, ids, 'hold', 0, sd.x, sd.y); else seaStrike(p, set, G.b, sd.a);
}
/* ------------------------------------------------------------------ The Sunlit Reef */

/** May Pikes of rival p's attack from spot q, at angle a off target o (torpAim), with the water up (`over`) or down? Coming from (hx, hy). */
function reefSide(p, o, a, q, hx, hy, over) {
  if (reefAt(q[0], q[1])) return over && AI_SEA.reef.risk.includes(S.difficulty);
  return over || reefFree(q[0], q[1], o.cx + dcos(a) * o.r, o.cy + dsin(a) * o.r);
}
/** Does an enemy turret reach a submarine of p's anywhere on the way round the coral from (x, y) to (tx, ty) at low tide? */
function reefWayHot(p, x, y, tx, ty) {
  const P = reefPath(x, y, tx, ty) || [];
  return P.some((q, k) => k % 2 === 0 && dist2(q[0], q[1], tx, ty) > 9 && seaGuns(p, q[0], q[1], false) > 0);
}
/** The tide rival p's loaded Pikes `set` raid at: false (now, at low tide, by the gaps), true (the high tide: now, or in time for the next), or null (not yet). */
function reefWhen(p, L, set) {
  const A = AI_SEA.reef, T = reefTide(), foe = rivalOf(p), E = foe >= 0 ? getE(S.players[foe].lander) : null, far = E ? dist(L.x, L.y, E.x, E.y) : 50, need = (far * 1.3) / 1.8 + A.lead;
  if (T.ph === 'high' && T.left > need * 0.6) return true;
  if (T.ph === 'rise' || (T.ph === 'low' && T.left + REEF.turn <= need)) return true;
  if (T.ph !== 'low' || T.left < need + 40) return null; // (they wait for the next high tide)
  const G = seaRaidPick(p, L, set.length, false);
  if (!G || S.time < (S.players[p].reefLow || 0)) return null;
  const x = G.side.x >= 0 ? G.side.x : G.b.x, y = G.side.x >= 0 ? G.side.y : G.b.y;
  if (reefWayHot(p, L.x + 0.5, L.y + 0.5, x, y)) { S.players[p].reefLow = S.time + 30; return null; } // (looked at again in a while)
  return false;
}
/** Between raids, rival p's Pikes lie still in its own gaps at low tide, once an enemy has a Pike; they go home before the water rises. */
function reefGuard(p) {
  const A = AI_SEA.reef, T = reefTide(), us = S.bots.filter((u) => !u.dead && u.owner === p && u.type === 'pike' && u.gd), stay = T.ph === 'low' && T.left > A.spare;
  const raid = S.players[p].seaRaid;
  for (const u of us) {
    if (raid && raid.ids.includes(u.id)) { delete u.gd; continue; }
    if (!u.sf || !u.task) { delete u.gd; continue; }
    if (!stay || (u.torp || 0) < 1) { delete u.gd; if (u.quiet) subQuiet(p, [u.id], false); orderGunships(p, [u.id], 'home'); } else if (!u.quiet && u.sf.ph === 'hold') subQuiet(p, [u.id], true);
  }
  if (!stay || T.left < 90 || us.length >= A.guard || raid || AI_SEA.reef.risk.slice(0, 2).includes(S.difficulty) || !S.bots.some((u) => !u.dead && u.type === 'pike' && foes(u.owner, p))) return;
  const L = getE(S.players[p].lander), own = S.ocean.reef.gaps.filter((g) => reefHome(p, g));
  const g = own.find((q) => !us.some((u) => u.task && dist2(u.task.x, u.task.y, q.x + q.dx * 3, q.y + q.dy * 3) < 9)), u = g && S.bots.find((v) => !v.dead && v.owner === p && v.type === 'pike' && !v.sf && !v.task && pikeReady(v, getE(v.home)));
  if (!L || !u) return;
  const x = g.x + g.dx * 3, y = g.y + g.dy * 3;
  if (reefAt(x, y) || seaGuns(p, x, y)) return;
  orderGunships(p, [u.id], 'hold', 0, x, y); u.gd = 1;
}
/** Is gap g one of the two of player p's own reef? */
function reefHome(p, g) { const L = getE(S.players[p].lander), i = S.players[1 - p] ? getE(S.players[1 - p].lander) : null; return !!L && (!i || dist2(L.x, L.y, g.x, g.y) < dist2(i.x, i.y, g.x, g.y)); }
/** Are both gaps of rival p's enemy watched by a gun or a garrison? */
function reefGuarded(p) {
  const w = AI_SEA.reef.watch;
  return S.ocean.reef.gaps.filter((g) => !reefHome(p, g)).every((g) => S.buildings.some((b) => !b.dead && b.built && b.owner >= 0 && !isWild(b.owner) && foes(b.owner, p) && ((b.garrison && b.garrison.length) || (BDEFS[b.type].range && !BDEFS[b.type].torp)) && dist2(b.x + 0.5, b.y + 0.5, g.x, g.y) <= w * w));
}
/** Do tiles s and e lie on either side of the reef round the base of rival p's enemy (not of the ring in the middle, nor of its own reef)? */
function reefRing(p, s, e) {
  const E = getE(S.players[rivalOf(p)].lander), W = S.W, G = S.ocean.reef.gaps.filter((g) => !reefHome(p, g));
  if (!E) return false;
  const side = E.x < S.W / 2 ? 1 : -1, x = (t) => ((t % W) + 0.5 - G.reduce((n, g) => n + g.x, 0) / G.length) * side; // (how far out from the line through the gaps)
  return Math.abs((s % W) - (e % W)) > 1 && x(s) * x(e) < 9 && Math.abs(x(s)) < 9 && Math.abs(x(e)) < 9;
}
/** Pikes `us` of rival p's go in at enemy building b from angle a, fanned out a little. */
function seaStrike(p, us, b, a) {
  orderGunships(p, us.map((u) => u.id), 'attack', b.id);
  us.forEach((u, k) => { if (u.task) u.task.a = wrapAngle(a + (k - (us.length - 1) / 2) * 0.16); });
}

/* ------------------------------------------------------------------ its ambushes in the hiding kelp */

const LAIR = { of: null, at: null }; // the patches as places to lie in, made from S.ocean (which stands still, so once for each game)
/** The hiding patches: the tile a party's flag stands on (i, j; its middle x, y), the one with the most of the patch right round it, and `l`, its tiles. (The Giant Forest: the trees, js/forest-ai.js.) */
function seaLairs() {
  if (S.forest) return woodLairs();
  if (LAIR.of !== S.ocean) {
    LAIR.of = S.ocean;
    LAIR.at = S.ocean.hide.map((l) => {
      const on = new Set(l), W = S.W, cx = l.reduce((n, t) => n + t % W, 0) / l.length, cy = l.reduce((n, t) => n + ((t / W) | 0), 0) / l.length;
      let best = l[0], bs = -Infinity;
      for (const t of l) {
        const i = t % W, j = (t / W) | 0, s = RALLY_SPOTS.slice(0, 9).reduce((n, [x, y]) => n + (on.has((j + y) * W + i + x) ? 1 : 0), 0) - dist(i, j, cx, cy) * 0.1;
        if (s > bs) { bs = s; best = t; }
      }
      return { i: best % W, j: (best / W) | 0, x: best % W + 0.5, y: ((best / W) | 0) + 0.5, l };
    });
  }
  return LAIR.at;
}
/** The enemies' robots on the floor that rival p can see (none hidden in the kelp). */
function seaFoeBots(p) { return S.bots.filter((u) => !u.dead && !u.inside && !u.dropping && !u.under && u.owner >= 0 && foes(u.owner, p) && !BOTS[u.type].craft && !BOTS[u.type].air && !seaHid(u)); }

/**
 * Where rival p's next party lies: the patch most worth it, by the enemies it has seen walk past (H.seen), their buildings
 * near and their way to its base. Not under their guns, at their Command Base's door, by a garrison of theirs or where their
 * army stands now, nor where it was seen lately; and never where the way there runs through their guns.
 */
function seaLairPick(p, L, H, vs) {
  const A = AI_SEA.hide, hz = homeZone(p), E = getE(S.players[rivalOf(p)].lander);
  const way = E && !E.dead && foes(E.owner, p) ? findPath(E.x, E.y, L.x, L.y, undefined, { who: E.owner, breach: true, offMul: WARBOT_OFFROAD }) || [] : [];
  let best = null, bs = A.worth;
  seaLairs().forEach((q, k) => {
    const t = tIdx(q.i, q.j);
    if (S.time < H.no[k] || !walkable(t) || S.zone[t] !== hz || (S.forest && (!woodCov(t) || woodDue(t))) || q.l.some((c) => gunCovers(p, c))) return;
    if (E && !E.dead && dist(q.i, q.j, L.x, L.y) > A.deep * dist(q.i, q.j, E.x, E.y)) return;
    if (vs.some((u) => isArmy(u) && dist2(u.x, u.y, q.x, q.y) <= A.reach * A.reach) || S.rallies.some((r) => r.owner === p && dist2(r.x, r.y, q.x, q.y) <= 16)) return; // (or where its own have something else to do)
    let n = 0;
    for (const b of S.buildings) {
      if (b.dead || b.owner < 0 || !foes(b.owner, p)) continue;
      const d = dist2(b.x, b.y, q.i, q.j);
      if (b.built && BDEFS[b.type].mil && armedIn(b) && d <= A.fort * A.fort) return;
      if (d <= A.blds * A.blds) n++;
    }
    const s = Math.min(H.seen[k] * A.seen, A.seenMost) + Math.min(n, A.bldsMost) + (way.some((c) => dist2(c % S.W, (c / S.W) | 0, q.i, q.j) <= A.way * A.way) ? A.wayWorth : 0) - (k === H.last ? A.last : 0) - (S.owner[t] >= 0 && foes(S.owner[t], p) ? A.land : 0) - dist(q.i, q.j, L.x, L.y) * A.tile;
    if (s > bs && !aiRouteHot(p, q.i, q.j)) { bs = s; best = k; }
  });
  return best;
}
/** Is rival p storming a Command Base, or gathering for it (P.stormT: aiMarch gives that 240 s)? Then it wants everyone. */
function seaStorms(p) { const P = S.players[p]; return !!P.stormOn || aiMassing(p) || (P.stormT > 0 && S.time - P.stormT < 240); }
/** Up to n robots for it, out of the garrisons that can spare them (each keeps its own). */
function seaParty(p, i, j, n) {
  const A = AI_SEA.hide, out = [];
  for (const b of rallySources(p, i, j, false, false)) {
    let k = spareFrom(b, false, false);
    for (const id of b.garrison) {
      const u = getE(id);
      if (k <= 0 || out.length >= n) break;
      if (u && !u.grp && A.kinds.includes(u.type) && botArmed(u) && (u.bat ?? 100) >= A.bat && u.hp >= u.maxHp * A.hp) { out.push(id); k--; }
    }
  }
  return out;
}

/**
 * Rival p's ambushes, every think. P.seaHide: { seen, no (for each patch: enemies seen by it, and till when it is left
 * alone), next, last, on: the party out now, or null: { r (its flag), k (its patch), t (when it left), at (when it lay down, or 0), go (when it sprang, or 0), foe (when it last saw one near) } }.
 * The party is on an ordinary flag, as a player's robots sent there are: it hides, holds its fire, reloads and recharges
 * by the same rules, no other part of its plan counts it as free, and a storm that needs everyone takes it along (aiEvery).
 */
function seaAmbush(p, L) {
  const P = S.players[p], A = AI_SEA.hide, lv = S.difficulty, vs = seaFoeBots(p), Q = seaLairs();
  const H = P.seaHide || (P.seaHide = { seen: Q.map(() => 0), no: Q.map(() => 0), next: A.from[lv], last: -1, on: null });
  Q.forEach((q, k) => { let n = 0; for (const u of vs) if (dist2(u.x, u.y, q.x, q.y) <= A.see * A.see && !(S.ocean && seaIn(u))) n++; H.seen[k] = H.seen[k] * A.fade + n; });
  if (H.on && !A.from[lv]) { if (rallyById(H.on.r)) recallRally(H.on.r); H.on = null; H.next = S.time + A.idle; } // (its level was lowered to one that lays none: they go home)
  if (H.on) { seaLie(p, H, vs, Q[H.on.k]); return; }
  if (!A.from[lv]) return;
  if (S.time < H.next) return;
  H.next = S.time + A.look;
  const army = aiArmyOf(p), theirs = aiArmyOf(rivalOf(p));
  if (army < A.army || army < theirs - A.behind || army >= theirs * A.over + 4 || P.homeCall > S.time || P.homeFirst > S.time || seaStorms(p) || allyHeld(p)) return;
  const k = seaLairPick(p, L, H, vs);
  if (k === null) return;
  const { i, j } = Q[k], ids = seaParty(p, i, j, clamp(Math.floor(army * A.share), A.least, A.most));
  if (ids.length < A.least || !orderMove(p, ids, i, j)) return;
  const u = ids.map(getE).find((q) => q.task && q.task.type === 'hold');
  H.last = k;
  H.on = { r: u.task.rally, k, t: S.time, at: 0, go: 0, foe: 0 };
}
/** Can robot u, lying in wait, catch enemy v near it: a slow one, or one whose way (as it heads now) comes close by? */
function seaCatch(u, v) {
  const A = AI_SEA.hide, dx = u.x - v.x, dy = u.y - v.y, c = dcos(v.face || 0), s = dsin(v.face || 0), past = dx * c + dy * s <= 0;
  if (!((v.vel || 0) > A.fast[past ? 1 : 0])) return true;
  return (past ? dx * dx + dy * dy : sq(dx * s - dy * c)) <= A.close * A.close; // (how far off it is, once it has passed; how far off its way u lies)
}
/** Its party out now: lying still, springing on what it can beat, and home when it is done, needed or no use there. */
function seaLie(p, H, vs, q) {
  const P = S.players[p], A = AI_SEA.hide, O = H.on, r = rallyById(O.r), us = r ? rallyMembers(O.r) : [], home = (seen) => {
    if (r) recallRally(r.id);
    H.on = null; H.next = S.time + (O.go ? A.gap[S.difficulty] : A.idle);
    if (seen) H.no[O.k] = S.time + A.again;
  };
  // Another job took its flag over (a march, a hunt that began there), or everyone on it: theirs now.
  if (r && us.length && (r.follow || r.target || r.first || r.sweep || r.raid || r.id === P.march || (P.raid && P.raid.id === r.id) || aiFlagKept(p, r.id))) { H.on = null; H.next = S.time + A.gap[S.difficulty]; return; }
  if (!us.length) { home(O.at > 0); return; }
  const lie = us.filter((u) => u.khT !== undefined && botArmed(u)), near = (u, d = A.reach) => dist2(u.x, u.y, q.x, q.y) <= d * d; // (`lie`: those in the patch)
  if (!O.at && lie.length) O.at = S.time;
  // Who is near: their robots that fight, its own (the party, and any others of its army that fight beside it), and whether one is
  // close enough to spring on (none under whole glass, which no shot gets through).
  const open = vs.filter((v) => !(S.ocean && seaIn(v))), them = open.filter((v) => isArmy(v) && near(v)).length, ours = S.bots.filter((u) => !u.dead && !u.inside && u.owner === p && isArmy(u) && botArmed(u) && near(u)).length;
  const by = open.some((v) => (O.go ? us : lie).some((u) => dist2(u.x, u.y, v.x, v.y) <= A.spring * A.spring && (O.go || seaCatch(u, v)))), found = lie.some((u) => (S.forest ? u.kh === 0 && them > 0 : u.khS > S.time)); // (`found`: seen where they lie)
  if (P.homeCall > S.time || P.homeFirst > S.time || aiArmyOf(p) < A.short) { home(O.go > 0); return; }
  if (!O.go) {
    if (us.length < A.least || (!found && seaStorms(p))) { home(false); return; } // (one left alone is no ambush)
    if (!O.at ? S.time - O.t > 30 + A.walk * dist(q.i, q.j, getE(P.lander).x, getE(P.lander).y) : S.time - O.at > A.stay * (them ? 2 : 1) || (!them && lie.some((u) => (u.bat ?? 100) < A.low))) { home(false); return; } // (never got there; or no one came, or its batteries run down)
    if (!found && !(by && open.filter((v) => isArmy(v) && near(v, A.band)).length <= ours)) return; // (a bigger band walks on by, to the last of its column)
    O.go = O.foe = S.time;
  }
  // Sprung: those in the kelp fight too, as if they had been found, till no enemy is near.
  if (them || by) O.foe = S.time;
  if (them > ours + A.more || S.time - O.foe > A.linger || S.time - O.go > A.fight) { home(true); return; }
  if (S.ocean) for (const u of lie) u.khS = Math.max(u.khS || 0, S.time + HIDE.shot);
}

/** Its part of the multiplayer check (hashState), and of a save's (deserializeGame). */
function ambushHash(int, num) {
  for (const P of S.players) {
    const H = P.seaHide, O = H && H.on;
    if (!H) continue;
    int(-104); int(P.id); num(H.next); int(H.last);
    H.seen.forEach((v, k) => { num(v); num(H.no[k]); });
    if (O) { int(O.r); int(O.k); num(O.t); num(O.at); num(O.go); num(O.foe); }
  }
}
function ambushCheckSave(o, bad) {
  const n = o.ocean ? o.ocean.hide.length : o.forest.trees.length, num = (v) => Number.isFinite(v), list = (l) => Array.isArray(l) && l.length === n && l.every(num);
  for (const P of o.players) {
    const H = P && P.seaHide, O = H && H.on;
    if (H == null) continue;
    if (typeof H !== 'object' || !list(H.seen) || !list(H.no) || !num(H.next) || !Number.isInteger(H.last)) bad();
    if (O != null && (typeof O !== 'object' || !Number.isSafeInteger(O.r) || !Number.isInteger(O.k) || O.k < 0 || O.k >= n || !['t', 'at', 'go', 'foe'].every((k) => num(O[k])))) bad();
  }
}

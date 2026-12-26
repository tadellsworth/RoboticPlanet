'use strict';
/*
 * The Grey Sound's hiding kelp: part of the simulation (no DOM, no drawing). Four dark patches (S.ocean.hide, js/ocean.js)
 * that no one can cut. A robot standing still in one is hidden from its enemies: nothing picks it as a target, and their
 * screens don't show it (seaUnseen, js/ocean-hide-ui.js). What still lands there hurts it: a shell, a torch's flame, an arc.
 *
 * A robot's part: u.kh 1 while it is hidden, u.khT the time until which it shows (it moved, it fired, an enemy is right
 * beside it), u.khS the time until which it fights (it was found, or hit while it showed). None of them is on a robot
 * that isn't in a patch. Every robot and gun that picks a target asks seaMiss (js/ocean.js).
 */

const HIDE = {
  still: 0.5, // s it has to stand still
  shot: 3, // s it shows after it fires, and fights on after it was found
  near: 1.2, // tiles: an enemy robot this close finds it (one on the next tile)
};

/** Can robot u hide at all, where it is: on the floor, in a patch, out in the open? */
function hideOn(u) {
  if (u.dead || u.inside || u.dropping || u.under || u.owner < 0) return false;
  const B = BOTS[u.type], i = Math.floor(u.x), j = Math.floor(u.y);
  return !B.wild && !B.air && !B.craft && !B.sea && !B.rail && !B.magpod && inMap(i, j) && seaAt(tIdx(i, j)) === SEA_HIDE && !(S.ice && iceDay(tIdx(i, j))); // (Under the Ice: nor in the daylight of a hole)
}
/** Is robot u hidden from its enemies? */
function seaHid(u) { return u.kh === 1; }

/**
 * Does robot u, in a patch, hold its fire (r: the flag it is on, or null)? One that holds its ground or a flag there does,
 * from the moment it comes in, until an enemy finds it or shoots at it while it shows. Not one ordered to attack: a
 * building, a robot, or a flag planted for an attack; nor one that came in fighting.
 */
function seaLurk(u, r) { return u.khT !== undefined && !(u.khS > S.time) && (!u.task || u.task.type === 'hold' || u.task.type === 'stand') && !(r && (r.follow || r.target || r.first || r.sweep)); }

/** Is an enemy's robot close enough to find u? (One on the floor: a submarine passing over sees nothing.) */
function hideFound(u) {
  for (const v of S.bots) if (!v.dead && !v.inside && !v.dropping && !v.under && !BOTS[v.type].craft && v.owner >= 0 && foes(v.owner, u.owner) && dist2(v.x, v.y, u.x, u.y) <= HIDE.near * HIDE.near) return true;
  return false;
}

/** Every tick: who is hidden. (Before the robots and guns act: they go by how things stood at the end of the last tick.) */
function hideTick() {
  for (const u of S.bots) {
    if (!hideOn(u)) { if (u.khT !== undefined) { delete u.kh; delete u.khT; delete u.khS; } continue; }
    const first = u.khT === undefined;
    let t = first ? S.time + HIDE.still : u.khT;
    if (u.moved || (u.vel || 0) > 0.02) t = Math.max(t, S.time + HIDE.still);
    if ((u.fought && isArmy(u)) || u.rc) t = Math.max(t, S.time + HIDE.shot); // (rc: a Railgunner charging, which shows)
    const found = hideFound(u);
    if (found) t = Math.max(t, S.time + HIDE.still);
    // It fights back from when it is found, or hit while it shows (a shell that lands on one no one sees doesn't make it
    // give itself away), and one that comes in fighting goes on with it, for as long as there is an enemy to fight.
    if (found || (!u.kh && S.time - (u.hurtT ?? -99) < 0.2) || (u.fight && (first || u.khS > S.time))) u.khS = S.time + HIDE.shot;
    u.khT = t; u.kh = S.time >= t ? 1 : 0;
  }
}

/** Its part of the multiplayer check (hashState), and of a save's (deserializeGame). */
function hideHash(int, num) { for (const u of S.bots) if (!u.dead && u.khT !== undefined) { int(u.kh); num(u.khT); num(u.khS || 0); } }
function hideCheckSave(o, bad) {
  for (const u of o.bots) if (u && (u.kh !== undefined || u.khT !== undefined) && (!Number.isFinite(u.khT) || (u.kh !== 0 && u.kh !== 1) || (u.khS !== undefined && !Number.isFinite(u.khS)))) bad();
}

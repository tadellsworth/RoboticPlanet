'use strict';
/*
 * Titanium: the land's part of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned on).
 * Where it lies (tiPlace, once, as the map is made), how it is kept from being paved over, and its words. Numbers:
 * TITANIUM and RES[R_TITANIUM] in js/defs.js. Part of the simulation: the seeded random numbers only.
 *
 * What the game calls (from js/world.js and js/ui.js; each only with the switch on, but for tiCheckSave):
 *   tiPlace(seed)            in newGame, after everything that stands on the map (nests, masts, posts, wrecks), before the plants
 *   tiStep(dt)               each step, before the robots are given work (advStep)
 *   tiHash(int, num, str)    its state in the game's fingerprint. (Tiles and stocks are counted there already.)
 *   tiCheckSave(o, bad)      its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   tiText(t)                a deposit's panel (openResourceSheet): what it is and what digs it
 *   tiPanel(b, mine)         rows for a building's panel, the Ore Mine's say ([html], advPanel)
 */

/** Puts the Titanium on a new map: each side's own spot, and the middle ones (TITANIUM). */
function tiPlace(seed) {}

function tiStep(dt) {}

function tiHash(int, num, str) {}

function tiCheckSave(o, bad) {}

/** What the panel of the Titanium deposit at tile t says. */
function tiText(t) { return `Rare and light: a few rich spots on the whole planet. An Ore Mine within ${TITANIUM.mine} tiles digs it, slowly. A Plate Mill makes armor of it, a Machine Shop Machine Parts.`; }

function tiPanel(b, mine) { return []; }

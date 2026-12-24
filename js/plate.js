'use strict';
/*
 * Plate: the armor of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned on). A Plate
 * Mill makes it (BDEFS.platemill), Haulers carry it as any good, warbots put it on by themselves. Numbers: PLATE in
 * js/defs.js. Part of the simulation, but for the words at the end: they read the game and never change it.
 *
 * What the game calls (from js/world.js, js/ui.js and js/render.js; each only with the switch on, but for plateCheckSave):
 *   plateStep(dt)            each step, before the robots are given work (advStep)
 *   plateNeeds(b, out)       what a finished building wants brought for it: out.push(['plate', n]) (advNeeds, at the end of needsOf)
 *   plateHash(int, num, str) its state in the game's fingerprint: a robot's or building's new fields
 *   plateCheckSave(o, bad)   its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   platePanel(b, mine)      rows for a building's panel ([html], advPanel); plateButtons(b) html made once as it opens, plateBind(b) its clicks
 *   plateBotLine(u)          a row in a robot's panel (html)
 *   plateArmyLine(g)         a few words on an army's card (html)
 *   plateDraw(ctx, u, x, y, z)  on a robot on the map, over it, at screen point x, y, z px a tile
 */

function plateStep(dt) {}

function plateNeeds(b, out) {}

function plateHash(int, num, str) {}

function plateCheckSave(o, bad) {}

/* ------------------------------------------------------------------ what the player sees (reads only) */

function platePanel(b, mine) { return []; }
function plateButtons(b) { return ''; }
function plateBind(b) {}
function plateBotLine(u) { return ''; }
function plateArmyLine(g) { return ''; }
function plateDraw(ctx, u, x, y, z) {}

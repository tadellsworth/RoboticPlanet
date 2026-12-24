'use strict';
/*
 * Machine Parts: the automation of the Titanium switch (advOn in js/world.js; a game setting, off unless it was turned
 * on). A Machine Shop makes them (BDEFS.machineshop), Haulers carry them, and a mine or factory fitted with them runs
 * with no Worker. Numbers: PARTS in js/defs.js. In the code the good is 'mparts': "parts" is a robot's Alloy and Chips.
 * Part of the simulation, but for the words at the end: they read the game and never change it.
 *
 * What the game calls (from js/world.js, js/ui.js and js/render.js; each only with the switch on, but for partsCheckSave):
 *   partsStep(dt)            each step, before the robots are given work (advStep)
 *   partsNeeds(b, out)       what a finished building wants brought for it: out.push(['mparts', n]) (advNeeds, at the end of needsOf)
 *   partsHash(int, num, str) its state in the game's fingerprint: a building's or colony's new fields
 *   partsCheckSave(o, bad)   its fields in a save: bad() refuses it. Asked of every save, the switch on or off.
 *   partsPanel(b, mine)      rows for a building's panel ([html], advPanel); partsButtons(b) html made once as it opens, partsBind(b) its clicks
 *   partsDraw(ctx, b, x, y, z)  on a finished building on the map, over it, its middle at screen point x, y, z px a tile
 *   partsDrawOver(ctx, ox, oy, z, inView)  once a frame, over the robots and buildings (tile i, j is at ox + i * z, oy + j * z)
 * For a machine that digs, a Worker's own rules: digPick, digTime and digDone (js/sim.js).
 */

/** Does building b run on Machine Parts now, with no Worker? */
function selfRun(b) { return false; }

function partsStep(dt) {}

function partsNeeds(b, out) {}

function partsHash(int, num, str) {}

function partsCheckSave(o, bad) {}

/* ------------------------------------------------------------------ what the player sees (reads only) */

function partsPanel(b, mine) { return []; }
function partsButtons(b) { return ''; }
function partsBind(b) {}
function partsDraw(ctx, b, x, y, z) {}
function partsDrawOver(ctx, ox, oy, z, inView) {}

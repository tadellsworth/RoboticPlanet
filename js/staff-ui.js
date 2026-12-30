'use strict';
/*
 * The Missile, Air and Sea commanders on screen (the rules: STAFF in js/sim.js): a card under the armies (js/armies.js), a line
 * for each commander the colony has a use for (a Silo, a Vulcan Bomber, a Destroyer or Pike), with what it is doing and its
 * switch. A click on the line opens its menu: what it goes for, how much it leaves, or the ships' job. It only reads the game;
 * what the player sets goes through the orders staff, staffSea and staffNuke.
 */
const STF = {
  m: { name: 'Missile commander', c: '#ff8a5c', d: 'M12 2.4c2.6 2.4 3.6 5 3.6 8.2v5.2H8.4v-5.2c0-3.2 1-5.8 3.6-8.2zM8.4 12.4 5 16.2v3l3.4-1.6M15.6 12.4l3.4 3.8v3l-3.4-1.6M10.4 18.6 12 22l1.6-3.4' },
  a: { name: 'Air commander', c: '#7cc4ff', d: 'M12 2.6l1.8 5.6L21.6 15v2.2l-7.8-2.4-.4 4 2.4 1.9v1.1L12 20.9l-3.8.9v-1.1l2.4-1.9-.4-4-7.8 2.4V15l7.8-6.8z' },
  s: { name: 'Sea commander', c: '#5fe0c8', d: 'M12 6.6v14.2M12 2.4a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2M7.6 10h8.8M3.6 13.4c.4 4.6 3.6 7.4 8.4 7.4s8-2.8 8.4-7.4M2 15.6l1.6-2.2 2.2 1.6M22 15.6l-1.6-2.2-2.2 1.6' },
};
const STF_AIM = {
  mortar: ['Mortar Pits', ''], guns: ['Turrets and guns', ''], flak: ['Flak Guns', ''], big: ['Silos and superweapons', 'Always first'], make: ['Factories and power', ''],
  move: ['Transport', 'Bridges, rail, ports, airfields'], forts: ['Outposts and Barracks', ''], farm: ['Farms', 'With napalm'],
};
const STF_JOB = {
  guard: ['Guard home waters', 'Attacks enemy ships near your ports, pens and boats.'], escort: ['Escort', 'One warship stays with each of your boats under way.'], hunt: ['Hunt enemy ships', 'Goes after any it can see, if it can win.'],
  hold: ['Hold a place', 'Waits where you click, and attacks ships that come near.'], block: ['Blockade a port', 'Waits outside it, and sinks what comes and goes.'], shell: ['Attack a coast', 'Shells the buildings where you click.'],
};
const STF_SEA_ASK = { hold: 'Click where your ships should <b>wait</b>.', block: 'Click the enemy <b>port</b> to blockade.', shell: 'Click the <b>enemy buildings</b> to attack.' };

/** The commanders this colony has a use for: 'm', 'a', 's'. */
function staffKinds() {
  const F = S.players[ME] && S.players[ME].staff, out = [];
  if (S.buildings.some((b) => !b.dead && b.owner === ME && b.built && (BDEFS[b.type].missile || BDEFS[b.type].nukeSilo)) || (F && F.m.on)) out.push('m');
  if (S.bots.some((u) => !u.dead && u.owner === ME && BOTS[u.type].bomber) || (F && F.a.on)) out.push('a');
  if (staffShips(ME).length || (F && F.s.on)) out.push('s');
  return out;
}
/** Player ME's settings of commander k, or what they start as (nothing is made here: the screen only reads). */
function staffLook(k) {
  const P = S.players[ME];
  return (P.staff || { m: { on: 0, aims: STAFF_BIT.mortar | STAFF_BIT.big, keep: 1, back: 1, open: 1, say: '' }, a: { on: 0, aims: STAFF_BIT.move | STAFF_BIT.make, keep: 1, open: 1, say: '' }, s: { on: 0, goal: 'guard', x: -1, y: -1, open: 1, say: '' } })[k];
}
/** What commander k is doing, in a few words. */
function staffSays(k, F) {
  if (!F.on) return 'Off. Click to set it up.';
  const D = F.sb ? BDEFS[F.sb] || BOTS[F.sb] : null, at = D ? D.name : 'target', sub = S.ocean ? 'submarines' : 'ships';
  const T = {
    m: { none: 'No Missiles ready', keep: 'Keeping the reserve', reload: 'Silos reloading', wait: 'Waiting for your army', fire: `Fired at a ${at}`, back: `Hit back at a ${at}`, open: 'Clearing the way for your army', clear: `Clearing Flak for the bombers`, storm: 'Can\'t fire right now', far: 'Targets out of range', watch: 'Watching for targets' },
    a: { none: 'No Vulcan Bombers', keep: 'Low on Ammo or Fuel', reload: 'Bombers out or rearming', bomb: `Bombing a ${at}`, burn: 'Burning farmland', cut: 'Cutting a road', flak: 'Too much Flak', far: 'Targets out of reach', watch: 'Watching for targets' },
    s: { none: `No ${sub} yet`, port: 'All in port for repairs or supplies', guard: 'On guard', fight: 'Fighting', open: 'Helping your army', escort: 'Escorting', hunt: 'Hunting', watch: 'No enemy ships in sight', strong: 'Too many of them: waiting', gather: 'Gathering first', hold: 'Holding its place', block: 'Blockading', shell: 'Attacking the coast', done: 'Nothing left to attack there', noway: 'Can\'t reach it by water' },
  };
  return T[k][F.say] || 'Ready';
}
/** The card: a line for each. */
function staffCardHtml(L) {
  const row = (k) => {
    const F = staffLook(k), Q = STF[k], K = k === 'm' && F.nk, e = K ? getE(K.b) : null;
    return `<div class="st-row${F.on ? ' on' : ''}" style="--agc:${Q.c}"><button class="st-open" data-a="staff" data-k="${k}" title="${Q.name}: click to choose what it does"><svg class="cmd-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${Q.d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg><span><b>${Q.name}</b><i>${esc(staffSays(k, F))}</i></span></button>` +
      `<button class="st-sw" role="switch" data-a="staffon" data-k="${k}" aria-checked="${!!F.on}" aria-label="${Q.name}" title="${F.on ? 'Turn it off' : 'Turn it on'}"><i></i></button></div>` +
      (K ? `<div class="st-nuke"><span>Launch the <b>nuclear missile</b> at the enemy ${e ? esc(BDEFS[e.type].name) : 'base'}?</span><span class="cmd-ask-b"><button class="btn small" data-a="staffnk" data-v="1">Launch</button><button class="btn small" data-a="staffnk" data-v="0">Not now</button><button class="btn small" data-a="staffsee">Show</button></span></div>` : '');
  };
  return `<div class="stcard">${L.map(row).join('')}</div>`;
}
/** A click on the card's buttons (armyColumnAct). True if it was one. */
function staffAct(b) {
  const a = b.dataset.a, k = b.dataset.k;
  if (a === 'staff') { sfx('click'); if (CMDM && CMDM.staff === k) cmdMenuClose(); else staffMenu(k, b.closest('.stcard')); return true; }
  if (a === 'staffon') { const on = staffLook(k).on ? 0 : 1; sfx('order'); act('staff', [k, 'on', on], () => { refreshAgCards(); staffMenuRedraw(k); }); return true; }
  if (a === 'staffnk') { const v = b.dataset.v === '1'; sfx('order'); act('staffNuke', [v], (why) => { if (why) { sfx('error'); toast(why, 'warn'); } else if (v) toast('Nuclear missile launched.', 'warn'); refreshAgCards(); }); return true; }
  if (a === 'staffsee') { const K = staffLook('m').nk; sfx('click'); if (K) centerOn(K.x + 0.5, K.y + 0.5); return true; }
  return false;
}
/** Commander k's menu, beside its card (closed as a goal's menu is: cmdMenuClose). */
function staffMenu(k, from) {
  const at = from ? from.getBoundingClientRect() : { left: window.innerWidth - 260, top: 320 };
  cmdMenuClose();
  const m = document.createElement('div');
  m.id = 'cmdmenu'; m.className = 'cmdmenu stmenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', STF[k].name); m.style.setProperty('--agc', STF[k].c);
  m.innerHTML = staffMenuHtml(k);
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.round(clamp(at.left - w - 8, 8, Math.max(8, window.innerWidth - w - 8))) + 'px'; m.style.top = Math.round(clamp(at.top - 2, 8, Math.max(8, window.innerHeight - h - 8))) + 'px';
  CMDM = { el: m, key: 'staff' + k, staff: k, T: {}, x: at.left, y: at.top, ids: [] };
  m.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) staffMenuAct(k, b); });
  document.addEventListener('pointerdown', cmdMenuOutside, true);
  window.addEventListener('keydown', cmdMenuKey, true);
}
function staffMenuRedraw(k) {
  if (!CMDM || CMDM.staff !== k) return;
  const f = document.activeElement, id = f && CMDM.el.contains(f) ? f.id : '';
  CMDM.el.innerHTML = staffMenuHtml(k);
  if (id && $(id)) $(id).focus();
}
function staffMenuHtml(k) {
  const F = staffLook(k), Q = STF[k];
  const tick = (id, on, name, how, data) => `<button id="${id}" class="st-tick${on ? ' on' : ''}" role="checkbox" aria-checked="${!!on}" ${data}><i></i><span><b>${name}</b>${how ? `<em>${how}</em>` : ''}</span></button>`;
  const head = `<div class="cm-h"><span class="st-pic"><svg class="cmd-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${Q.d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="cm-t"><b>${Q.name}</b><span>${{ m: 'Fires your Missile Silos', a: 'Sends your Vulcan Bombers', s: S.ocean ? 'Leads your Pikes' : 'Leads your warships and submarines' }[k]}</span></span><button id="st-on" class="st-sw" role="switch" data-s="on" aria-checked="${!!F.on}" aria-label="On"><i></i></button><button class="cm-x" data-s="x" aria-label="Close">✕</button></div>`;
  const help = (how) => tick('st-open', F.open, 'Help my armies', how, 'data-s="open"');
  if (k === 's') return head + `<div class="cm-goals">${Object.keys(STAFF_SEA).map((g) => `<button id="st-g-${g}" data-s="goal" data-v="${g}" class="${F.on && F.goal === g ? 'now' : ''}"><span><b>${STF_JOB[g][0]}</b><i>${STF_JOB[g][1]}</i></span></button>`).join('')}</div><div class="st-list">${help('Shell the guns in front of an army that attacks near water.')}</div>` +
    (F.on && F.x >= 0 ? '<div class="cm-foot"><button class="cm-q" data-s="see">Show the place</button></div>' : '');
  const aims = Object.keys(STAFF_AIMS).filter((a) => STAFF_AIMS[a][k]);
  const keep = STAFF.keep[k].map((n, i) => `<button id="st-k-${i}" data-s="keep" data-v="${i}" class="${F.keep === i ? 'on' : ''}">${n || 'None'}</button>`).join('');
  return head + `<p class="st-l">Go for</p><div class="st-list two">${aims.map((a) => tick('st-a-' + a, F.aims & STAFF_BIT[a], STF_AIM[a][0], STF_AIM[a][1], `data-s="aim" data-v="${a}"`)).join('')}</div>` +
    `<div class="cm-foot"><span class="st-l">${k === 'm' ? 'Always keep Missiles' : 'Always keep Ammo and Fuel'}</span><span class="cm-st" role="group" aria-label="Keep">${keep}</span></div>` +
    `<div class="st-list">${k === 'm' ? tick('st-back', F.back, 'Hit back', 'Fire at any Mortar Pit or Silo that fires on you.', 'data-s="back"') : ''}${help(k === 'm' ? 'Save Missiles until an army with a commander is close, then hit the guns in front of it.' : 'Bomb the guns in front of an army with a commander, and cut the road behind them.')}</div>` +
    (k === 'm' ? '<p class="st-note">It never launches a nuclear missile without asking you.</p>' : '<p class="st-note">It stays away from Flak Guns. With the Missile commander on, Missiles clear them first.</p>');
}
function staffMenuAct(k, b) {
  const s = b.dataset.s, F = staffLook(k), v = b.dataset.v, set = (what, n) => { sfx('click'); act('staff', [k, what, n], () => { staffMenuRedraw(k); refreshAgCards(); }); };
  if (s === 'x') { sfx('click'); cmdMenuClose(); }
  else if (s === 'on') set('on', F.on ? 0 : 1);
  else if (s === 'aim') set('aims', F.aims ^ STAFF_BIT[v]);
  else if (s === 'keep') set('keep', +v);
  else if (s === 'open' || s === 'back') set(s, F[s] ? 0 : 1);
  else if (s === 'see') { sfx('click'); centerOn(F.x + 0.5, F.y + 0.5); }
  else if (s === 'goal') {
    cmdMenuClose();
    if (STAFF_SEA[v].at) { sfx('click'); closeSheet(); setMode('staffpick'); UI.staffPick = v; showBanner(STF_SEA_ASK[v], null, 'Cancel'); } else staffSend(v, -1, -1);
  }
}
function staffSend(goal, i, j) {
  act('staffSea', [goal, i, j], (why) => {
    if (why) { sfx('error'); showBanner(`<span class="err">${why}</span> ${STF_SEA_ASK[goal] || ''}`, null, 'Cancel'); return; }
    sfx('order'); haptic('order');
    if (R.mode === 'staffpick') setMode('normal');
    if (i >= 0) addFx('ring', i + 0.5, j + 0.5, { color: STF.s.c });
    toast(`Sea commander: ${STF_JOB[goal][0].toLowerCase()}.`, 'info'); refreshAgCards();
  });
}
/** A tap on the map while the Sea commander's place is picked (js/ui.js onMapTap): a building's own spot when one is tapped. */
function staffPickTap(i, j, wx, wy) {
  const g = UI.staffPick, b = buildingAtTap(i, j, wx, wy), no = (why) => { sfx('error'); showBanner(`<span class="err">${why}</span> ${STF_SEA_ASK[g]}`, null, 'Cancel'); };
  if (!g) { setMode('normal'); return; }
  if (!inMap(i, j)) return;
  if (g === 'block' && !(b && foes(b.owner, ME) && (BDEFS[b.type].port || BDEFS[b.type].pad))) { no('That is not an enemy port.'); return; }
  if (g === 'shell' && !S.buildings.some((q) => staffMark(ME, q) && dist2(q.x + 0.5, q.y + 0.5, i + 0.5, j + 0.5) <= STAFF.shell * STAFF.shell)) { no('No enemy buildings near there.'); return; }
  staffSend(g, b ? b.x : i, b ? b.y : j);
}

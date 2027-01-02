// Headless checks for the mission curriculum and its tutorial prompts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const files = ['util', 'defs', 'world', 'path', 'sim', 'ai', 'missions', 'orders'];
const source = files.map((file) => read(`js/${file}.js`)).join('\n');
const { missions, held, buildings, harbourSteps, airliftSteps, arterialRun } = vm.runInNewContext(source + `
  ({
    missions: MISSIONS,
    held: MISSIONS_HELD,
    buildings: BDEFS,
    harbourSteps() {
      const goal = MISSIONS.find((mission) => mission.id === 'harbour').goals[3];
      const home = { type: 'port', owner: 0, built: true, stock: {}, keep: {} };
      const far = { type: 'port', owner: 0, built: true, stock: {}, keep: {} };
      const state = { players: [{ madeBots: {} }], buildings: [home, far], bots: [] };
      const original = overseasPorts;
      overseasPorts = () => [far];
      try {
        const order = goal.focus(state);
        state.players[0].madeBots.cargoship = 1;
        const supply = goal.focus(state);
        home.keep.alloy = 10;
        home.stock.alloy = 7;
        const wait = goal.focus(state);
        home.stock.alloy = 8;
        const overseas = goal.focus(state);
        return { order, supply, wait, overseas, home, far };
      } finally {
        overseasPorts = original;
      }
    },
    arterialRun() {
      newGame(missionOptions(MISSIONS.findIndex((m) => m.id === 'arterial'), 3));
      const { x, north, south } = arterialRoute(getE(S.players[0].lander));
      const id = S.mission.arterialDepot;
      const express = [];
      for (let y = north; y <= south; y++) express.push([tIdx(x, y), 5], [tIdx(x - 1, y), 3]);
      applyOrder(0, 'keep', [id, 'cement', 5]);
      for (let tick = 0; tick < 30 * 60; tick++) simStep(1 / 30);
      const bypass = { cement: getE(id).stock.cement, runs: S.mission.arterialRuns };
      const marks = applyOrder(0, 'paths', [{ express }]).lanes;
      const ramps = applyOrder(0, 'paths', [{ add: [tIdx(x + 1, north), tIdx(x + 1, south)] }]).laid;
      for (let tick = 0; tick < 30 * 240 && !missionStates(S.mission)[2].done; tick++) simStep(1 / 30);
      applyOrder(0, 'keep', [id, 'cement', 30]);
      for (let tick = 0; tick < 30 * 240 && S.winner < 0; tick++) simStep(1 / 30);
      return { bypass, marks, ramps, result: S.mission.result, runs: S.mission.arterialRuns, time: S.time };
    },
    airliftSteps() {
      const goal = MISSIONS.find((mission) => mission.id === 'airlift').goals[0];
      const crawler = { type: 'crawler', owner: 0 };
      return { before: goal.focus({ bots: [] }), after: goal.focus({ bots: [crawler] }), crawler };
    },
  })
`, { sfx() {} });

const plain = (hint) => hint.replace(/<[^>]+>/g, '');
const byId = new Map(missions.map((mission) => [mission.id, mission]));
const chapters = [];
for (const mission of missions) {
  if (mission.chapter !== chapters.at(-1)) chapters.push(mission.chapter);
  for (const [index, goal] of mission.goals.entries()) {
    const name = `${mission.id} goal ${index + 1}`;
    assert.ok(plain(goal.hint).length <= 110, `${name} exceeds 110 visible characters`);
    if (goal.at !== undefined) {
      assert.ok(typeof goal.at === 'string' && Object.hasOwn(buildings, goal.at), `${name} must target a building type`);
    }
  }
}
assert.equal(chapters.length, new Set(chapters).size, 'each chapter must appear in one block');
assert.deepEqual(chapters, [
  'First Steps', 'Growing the Colony', 'Roads and Traffic', 'Industry and Trade', 'Sea and Sky', 'Into the Void', 'First Contact', 'War',
]);
const ids = 'touchdown groundwork recharge hotmetal assembly greenfuel frontier rain rushhour crossings blacktop arterial pipeline research longhaul railway maglev driver trade dryground harbour skyline airlift mooring earthworks greening deepground madeready underglass spacefall graveyard bughunt groundwar hollowground onthemove liesunder hollow forms seedvault underbloom livefire ruins dam border holdline keepstime harrowhunt lantern supply darkmap standing motorpool titanium juggernaut earthshaker convoy sealanes siege voidfleet greysound underice sunlitreef giantforest geode salt caldera stormhold blackrock chain lance landingzone overcast hill masts descent';
assert.equal(missions.map((mission) => mission.id).join(' '), ids, 'preserve the saved IDs and the curriculum order');
assert.equal(missions.at(-1).name, 'Final Descent');
// Missions built and not shown yet: in no list, but written as the others are, and with a place to go to.
for (const mission of held) {
  assert.ok(!byId.has(mission.id), `${mission.id} is held and shown`);
  assert.equal(byId.get(mission.after)?.chapter, mission.chapter, `${mission.id} goes after a mission of its own chapter`);
  for (const [index, goal] of mission.goals.entries()) {
    assert.ok(plain(goal.hint).length <= 110, `${mission.id} goal ${index + 1} exceeds 110 visible characters`);
    if (goal.at !== undefined) assert.ok(Object.hasOwn(buildings, goal.at), `${mission.id} goal ${index + 1} must target a building type`);
  }
}

const shipOrder = "#sh-yard .order-row[data-k='cargoship'] [data-d='1']";
const alloyOrder = "#sh-keep .keep-cell[data-g='alloy'] [data-d='5']";
const controls = [
  ['railway', 4, ['Add container yard', 'Y'], ['#sh-cyard']],
  ['arterial', 1, ['Express (Shift+E)', 'Build'], ["#banner-seg [data-v='express']", '#banner-ok']],
  ['arterial', 2, ['Roads (R)', 'Build'], ["#banner-seg [data-v='road']", '#banner-ok']],
  ['arterial', 3, ['Marked roads'], ["#sh-pmode [data-v='marked']"]],
  ['arterial', 4, ['Supply orders', 'Cement +5'], ["#sh-keep .keep-cell[data-g='cement'] [data-d='5']"]],
  ['harbour', 4, ['Shipyard', 'Container Ships +1', 'Supply orders', 'Alloy +5', '8 Alloy'], [shipOrder, alloyOrder]],
  ['airlift', 1, ['Order bots', 'Crawlers +1', 'Drive somewhere (G)', 'Deploy here (E)'], ["#sh-orders .order-row[data-k='crawler'] [data-d='1']", '#sh-crawl', '#sh-deploy']],
  ['airlift', 4, ['Supply by air', 'On', 'Supply orders', 'Cement +5'], ["#sh-airsup [data-v='1']", "#sh-keep .keep-cell[data-g='cement'] [data-d='5']"]],
  ['hotmetal', 2, ['Plan while paused', 'Shift+Space', 'Resume'], ['#p-plan']],
  ['holdline', 2, ['Walls (X)', 'Build'], ["#banner-seg [data-v='wall']", '#build-walls', '#banner-ok']],
  ['holdline', 4, ['Pulse Turret', 'Aim (T)', 'right-click'], ['#sh-focus']],
  ['siege', 6, ['Army (Q)', 'Attack (Q)'], ['#btn-attack', '#ar-attack']],
  ['hill', 2, ['Outpost (B 4 O)', 'Bunker (U)'], [".bcard[data-t='outpost']", ".bcard[data-t='bunker']"]],
  ['hill', 3, ['Army (Q)', 'Hold ground (G)'], ['#btn-attack', '#ar-hold', '#win-card']],
  ['masts', 1, ['Take it'], ['#sh-terr-send', '#win-card']],
  ['masts', 2, ['Build an Outpost here'], ['#win-card', '#sh-terr-post']],
  ['masts', 3, ['Assign a commander', 'Take and keep territory', 'Done'], ['#cmd-terr', '#banner-ok']],
  ['standing', 9, ['Raid (R)'], []],
  ['motorpool', 1, ['Barracks', 'Vehicle bay', 'Troop Carriers', '+1'], ["#sh-yard .yard-row[data-k='carrier'] [data-d='1']"]],
  ['motorpool', 3, ['Attack (Q)', 'Done'], ['#banner-ok']],
  ['motorpool', 4, ['Fill with warbots (Q)', 'Drive somewhere (G)'], ['#sh-tcarmy', '#sh-tcgo']],
  ['frontier', 2, ['FIND', 'Ore', 'Shift+X', 'Esc'], ['#mm-res']],
  ['earthworks', 1, ['Order bots', 'Graders +1'], ["#sh-orders .order-row[data-k='grader'] [data-d='1']"]],
  ['earthworks', 2, ['Terraform (6)', 'Flatten (F)', 'Terraform'], ["#build-tabs [data-g='terra']", ".bcard[data-tf='flatten']", '#banner-ok']],
  ['earthworks', 3, ['Fill shallows (H)', 'Terraform'], [".bcard[data-tf='fill']", '#banner-ok']],
  ['earthworks', 6, ['Clear road (J)', 'Terraform'], [".bcard[data-tf='unroad']", '#banner-ok']],
  ['earthworks', 7, ['Shift+J', 'right-click'], ['#sh-gnext', '#sh-gsel']],
  ['greening', 1, ['Terraform (6)', 'Composter (M)'], ["#build-tabs [data-g='terra']", ".bcard[data-t='composter']"]],
  ['greening', 3, ['Tree Nursery (N)'], [".bcard[data-t='nursery']"]],
  ['greening', 4, ['Water Pump (P)', 'Pipe'], [".bcard[data-t='wpump']"]],
  ['deepground', 1, ['Terraform (6)', 'Seam Drill (I)'], ["#build-tabs [data-g='terra']", ".bcard[data-t='seamdrill']"]],
  ['madeready', 1, ['Mega (5)', 'Reservoir (V)'], ["#build-tabs [data-g='mega']", ".bcard[data-t='reservoir']"]],
  ['madeready', 3, ['Leveler (G)', 'Level a hill (F)'], [".bcard[data-t='leveller']", '#sh-level']],
  ['deepground', 3, ['Seed Mast (G)', 'Crystal Tap'], [".bcard[data-t='seedmast']", ".bcard[data-t='tap']"]],
  ['deepground', 4, ['Thermal Plant (T)'], [".bcard[data-t='thermal']"]],
  ['standing', 10, ['Retreat when weak', '50%', 'Stance', 'Aggressive', 'Hold fire'], []],
  ['standing', 11, [';'], []],
  ['standing', 12, ['Rally'], ['#ag-reinf-1']],
  ['standing', 13, ['Rally', 'Order bots', '+1'], []],
  ['standing', 2, ['Assign a commander', 'Defend a front', 'Done'], ['#cmd-front', '#banner-ok']],
  ['standing', 3, ['Push to a line', 'Done'], ['#cmd-adv', '#banner-ok']],
  ['standing', 4, ['Harass', 'Send'], ['#cmd-harass']],
  ['standing', 5, ['Fall back to a line', 'Done'], ['#cmd-fall', '#banner-ok']],
  ['standing', 6, ['Escort', 'Done'], ['#cmd-escort', '#banner-ok']],
  ['standing', 7, ['Defend an area'], ['#cmd-area']],
  ['standing', 14, ['Build (B)', 'Defend (4)', 'Refit Works (E)'], ["#build-tabs [data-g='defend']", ".bcard[data-t='works']"]],
  ['standing', 15, ['Refit Works', 'Refit', 'Warbots → Mk II'], ["#sh-refit button[data-refit='warbot']"]],
  ['hollowground', 1, ['Survey (V)', 'Right-click'], ['#sh-survey']],
  ['hollowground', 2, ['Bore (B)', 'Enter'], ['#sh-bore', '#banner-ok']],
  ['hollowground', 3, ['portal', 'Lay road'], ['#sh-tlroad']],
  ['hollowground', 4, ['U', 'Build (B)', 'Ore Mine', 'Lay road'], [".bcard[data-t='mine']", '#sh-layroad', '#banner-ok']],
  ['onthemove', 1, ['Move the Command Base (M)'], ['#sh-mbase']],
  ['onthemove', 2, ['Place the Command Base (G)', 'U'], ['#sh-bgo']],
  ['onthemove', 3, ['Build (B)', 'Ore Mine', 'Lay road'], [".bcard[data-t='mine']", '#sh-layroad', '#banner-ok']],
  ['onthemove', 4, ['Terraform (6)', 'Farm Lamp (B)'], ["#build-tabs [data-g='terra']", ".bcard[data-t='farmlamp']"]],
  ['onthemove', 5, ['Gather (1)', 'Bio Farm (F)'], [".bcard[data-t='farm']"]],
  ['onthemove', 6, ['Terraform (6)', 'Cave in (V)'], [".bcard[data-tf='cave']"]],
  ['hollowground', 5, ['U', 'Link by rail (L)', 'Link (Enter)'], ['#sh-linkrail', '#banner-ok']],
  ['liesunder', 1, ['U', 'Survey (V)'], ['#sh-survey']],
  ['liesunder', 2, ['Dig on'], ['[data-ucdig]']],
  ['liesunder', 3, ['U', 'Outpost', 'Crystal Taps', 'Lay road'], [".bcard[data-t='outpost']", ".bcard[data-t='tap']", '#sh-layroad']],
  ['liesunder', 4, ['Build (B)', 'Pulse Turret', 'Army (Q)'], [".bcard[data-t='turret']"]],
  ['spacefall', 1, ['Move (3)', 'Launch Pad (L)', 'Lay road (R)'], [".bcard[data-t='launchpad']", '#sh-layroad']],
  ['spacefall', 2, ['Yard', 'Shuttles +1', 'Supply by air', 'On'], ["#sh-yard .order-row[data-k='shuttle'] [data-d='1']", "#sh-airsup [data-v='1']"]],
  ['spacefall', 3, ['Dropships +1', 'Land Workers'], ["#sh-yard .order-row[data-k='dropship'] [data-d='1']", '#sh-sp-sq-k']],
  ['spacefall', 4, ['Defend (4)', 'Outpost (O)'], [".bcard[data-t='outpost']"]],
  ['graveyard', 1, ['Yard', 'Shuttles +1', 'Tow salvage'], ["#sh-yard .order-row[data-k='shuttle'] [data-d='1']", '#sh-sp-tow']],
  ['graveyard', 2, ['Land a Drop Outpost', 'Land'], ['#sh-sp-post', '#banner-ok']],
  ['graveyard', 3, ['Defend 4', 'Outpost'], [".bcard[data-t='outpost']"]],
  ['mooring', 6, ['Deploy a Mooring Mast', 'T'], ['#sh-smast']],
  ['voidfleet', 1, ['Flagship', 'Deck', 'Line Ships', '+1'], ["[data-fy='line'][data-d='1']"]],
  ['voidfleet', 2, ['Deck', 'Gunships', '+1', "Join the Flagship's wing"], ["[data-fy='gunship'][data-d='1']", '#sh-sp-wing']],
  ['voidfleet', 3, ['Attack: tap a target'], ['#cap-atk']],
  ['voidfleet', 4, [], ['#cap-atk']],
  ['underglass', 1, ['Make (2)', 'Pressure Dome (P)'], ["#build-tabs [data-g='make']", ".bcard[data-t='pdome']"]],
  ['underglass', 2, ['Smelter (M)', 'Chip Fab (F)', 'Lay road (R)'], [".bcard[data-t='smelter']", ".bcard[data-t='fab']", '#sh-layroad']],
  ['underglass', 3, ['Move (3)', 'Sub Pen (L)', 'Lay road (R)'], ["#build-tabs [data-g='move']", ".bcard[data-t='subpen']", '#sh-layroad']],
  ['underglass', 4, ['Yard', 'Cargo Subs +1', 'Set down a Drop Outpost'], ["#sh-yard .order-row[data-k='cargosub'] [data-d='1']", '#sh-sp-post']],
  ['underglass', 5, ['Supply orders', 'Cement +5', 'Supply by sub On'], ["#sh-keep .keep-cell[data-g='cement'] [data-d='5']", "#sh-airsup [data-v='1']"]],
  ['greysound', 1, ['Raise the dome'], ['#sh-searaise']],
  ['greysound', 2, ['Repair factories'], ['#sh-seadry', '#sh-seafix']],
  ['greysound', 3, ['Army (Q)', 'Hold ground (G)'], ['#btn-attack', '#ar-hold']],
  ['greysound', 4, ['Yard', 'Pikes +1', 'Attack: tap a target'], ["#sh-yard .order-row[data-k='pike'] [data-d='1']", '#sh-sp-gun']],
  ['greysound', 5, ['Army (Q)', 'Select all warbots (F)', 'right-click'], ['#btn-attack', '#ar-select']],
  ['sunlitreef', 1, ['high tide', 'right-click', 'Sub Pen'], ['#storm-card']],
  ['sunlitreef', 2, ['Torches', 'right-click'], ['#btn-attack']],
  ['sunlitreef', 3, ['Pike', 'Attack: tap a target'], ['#sh-sp-gun']],
  ['sunlitreef', 4, ['Army (Q)', 'Select all warbots (F)', 'right-click'], ['#btn-attack', '#ar-select']],
  ['underice', 1, ['right-click'], ['#btn-attack']],
  ['underice', 2, ['Torches', 'right-click'], ['#btn-attack']],
  ['underice', 3, ['Pike', 'Shoot the Ice (I)'], ['#sh-ice']],
  ['underice', 4, ['Army (Q)', 'Select all warbots (F)', 'right-click'], ['#btn-attack', '#ar-select']],
  ['giantforest', 1, ['right-click'], ['#btn-attack']],
  ['giantforest', 2, ['Torches', 'Cut Tree'], ['#btn-attack', '#sel-cut']],
  ['giantforest', 3, ['Torches', 'Cut Tree'], ['#btn-attack', '#sel-cut']],
  ['giantforest', 4, ['Torches', 'Cut Tree'], ['#btn-attack', '#sel-cut']],
  ['geode', 1, ['Build (B)', 'Smelter', 'Cement Works', 'Bio Farm'], ['#btn-build']],
  ['geode', 2, ['Warbot', 'Turn Crystal'], ['#btn-attack', '#sel-turn']],
  ['geode', 3, ['Warbots', 'Shoot Crystal'], ['#btn-attack', '#sel-shoot']],
  ['geode', 4, ['Warbots', 'Turn Crystal'], ['#btn-attack', '#sel-turn']],
  ['salt', 1, ['Warbots', 'Follow Trail'], ['#btn-attack', '#sel-trail']],
  ['salt', 2, ['Warbots', 'Spread Out'], ['#btn-attack', '#sel-spread']],
  ['salt', 3, ['Paths (R)', 'Road'], ['#btn-road']],
  ['salt', 4, ['Warbots', 'Break the Crust'], ['#btn-attack', '#sel-crust']],
  ['caldera', 1, ['Warbots', 'right-click'], ['#btn-attack']],
  ['caldera', 2, ['Warbots', 'Lava surge coming'], ['#btn-attack', '#storm-card']],
  ['caldera', 3, ['Build (B)', 'Gather', 'Ore Mine', 'Outpost'], ["#build-tabs [data-g='gather']", ".bcard[data-t='mine']", ".bcard[data-t='outpost']"]],
  ['caldera', 4, ['Outpost', 'Terraform (6)', 'Thermal Plant (T)'], ["#build-tabs [data-g='terra']", ".bcard[data-t='thermal']"]],
  ['stormhold', 1, ['Build (B)', 'Decks (6)', 'Low Deck (L)'], ["#build-tabs [data-g='decks']", ".bcard[data-deck='low']"]],
  ['stormhold', 2, ['Build (B)', 'Defend (4)', 'Lightning Rod (L)', 'Lay road (R)'], ["#build-tabs [data-g='defend']", ".bcard[data-t='rod']", '#sh-layroad']],
  ['stormhold', 3, ['Giant wave', 'Take Cover'], ['#storm-cover']],
  ['stormhold', 4, ['Destroyers', 'Shoot Legs'], ['#sel-legs']],
  ['blackrock', 1, ['Tunneler', 'Survey (V)'], ['#sh-survey']],
  ['blackrock', 2, ['Build (B)', 'Defend (4)', 'Work Light (Q)'], ['#btn-build', "#build-tabs [data-g='defend']", ".bcard[data-t='worklight']"]],
  ['blackrock', 3, ['Tunneler', 'Bore (B)', 'Enter'], ['#sh-bore', '#banner-ok']],
  ['blackrock', 4, ['Build (B)', 'Terraform (6)', 'Cave in (V)'], ["#build-tabs [data-g='terra']", ".bcard[data-tf='cave']"]],
  ['blackrock', 5, ['Build (B)', 'Defend (4)', 'Seismic Charge (V)'], ['#btn-build', "#build-tabs [data-g='defend']", ".bcard[data-t='seismic']"]],
  ['blackrock', 6, ['Warhead Hauler', 'right-click', 'Detonate'], ['#sh-boom']],
];
const uiSource = read('js/ui.js') + read('index.html') + read('js/terraform5.js') + read('js/space-ui.js') + read('js/fleet.js') + read('js/fronts.js') + read('js/armies.js') + read('js/territories-ui.js') + read('js/tunnel.js') + read('js/hubs-ui.js') + read('js/ocean-ui.js') + read('js/ocean-subs-ui.js') + read('js/ocean-squid-ui.js') + read('js/ocean-hide-ui.js') + read('js/forest-orders-ui.js') + read('js/stormhold-orders-ui.js') + read('js/blackrock-ui.js') + read('js/bombtruck.js'); // (stage 5's panel buttons are made there; a spacecraft's, in js/space-ui.js)
// (Standing Orders' Raid and behaviour goals: the panel makes those buttons from lists, so their ids are checked here.)
for (const id of ['ag-order-raid', 'ag-ret-50', 'ag-st-agg', 'ag-st-hold']) assert.ok(/ag-order-\$\{k\}|ag-ret-\$\{v\}|ag-st-\$\{v\}/.test(uiSource), `the group panel makes ${id}`);
{
  const goals = byId.get('standing').goals, raid = goals.find((g) => g.kind === 'agraid'), beh = goals.find((g) => g.kind === 'agbeh');
  assert.equal(goals.indexOf(raid), 8); assert.equal(goals.indexOf(beh), 9);
  assert.deepEqual(raid.ui.split(',').map((q) => q.trim()), ['#agcards .agcard', '#ag-order-raid'], 'the Raid goal lights the card and the Raid button');
  assert.deepEqual(beh.ui.split(',').map((q) => q.trim()), ['#ag-ret-50', '#ag-st-agg', '#ag-st-hold'], 'the behaviour goal lights its buttons');
  const G = (k, b) => ({ agroups: [{ owner: 0, ord: { k }, beh: b }, { owner: 1, ord: { k: 'raid' }, beh: { ret: 50, rel: 1, st: 'agg' } }] });
  assert.equal(raid.count({}, G('hold')), 0, 'a rival\'s raid is not yours');
  assert.equal(raid.count({}, G('raid')), 1, 'a group of yours on Raid counts');
  assert.equal(beh.count({}, G('hold', { ret: 25, rel: 1, st: 'def' })), 0, 'the default behaviours do not count');
  assert.equal(beh.count({}, G('hold', { ret: 50, rel: 1, st: 'def' })), 1, 'Retreat at 50% counts');
  assert.equal(beh.count({}, G('hold', { ret: 25, rel: 1, st: 'hold' })), 1, 'Hold fire counts');
}
for (const [id, number, labels, selectors] of controls) {
  const goal = byId.get(id).goals[number - 1];
  const hint = plain(goal.hint);
  const actual = goal.ui.split(',').map((selector) => selector.trim());
  for (const label of labels) assert.ok(hint.includes(label), `${id} goal ${number} names ${label}`);
  for (const selector of selectors) {
    assert.ok(actual.includes(selector), `${id} goal ${number} highlights ${selector}`);
    const targetId = selector.match(/^#([\w-]+)/)?.[1];
    if (targetId) assert.ok(uiSource.includes(`id="${targetId}"`) || uiSource.includes(`id: '${targetId}'`), `missing UI element ${targetId}`); // (the commander's goals: a table, js/armies.js CMD_MENU)
  }
}

assert.equal(byId.get('harbour').goals[3].at, 'port');
assert.equal(byId.get('airlift').goals[0].at, 'foundry');
const { order, supply, wait, overseas, home, far } = harbourSteps();
assert.equal(order.e, home);
assert.equal(order.ui, shipOrder);
assert.equal(supply.e, home);
assert.equal(supply.ui, alloyOrder);
assert.equal(wait.e, home);
assert.equal(overseas.e, far);
assert.equal(overseas.ui, alloyOrder);
const { before, after, crawler } = airliftSteps();
assert.equal(before, null);
assert.equal(after.e, crawler);
assert.equal(after.ui, '#sh-crawl, #sh-deploy');
console.log('Mission hints, targets, tutorial selectors and chapter order passed.');

const arterial = arterialRun();
assert.equal(arterial.bypass.cement, 5);
assert.equal(arterial.bypass.runs, 0, 'an ordinary-road delivery does not qualify');
assert.equal(arterial.marks, 32);
assert.equal(arterial.ramps, 2);
assert.equal(arterial.result, 'won');
assert.equal(arterial.runs, 4);
assert.ok(arterial.time < 8 * 60, 'the Hard tutorial is short with the provided materials');

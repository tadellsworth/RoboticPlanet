// The hidden Boosts menu's "Rivals can't build: Tunnelers" (setBan, aiTunnel), headless: a rival's queued one is canceled, the one it
// has out boring comes up and never bores again, and allowed again it may. Run: node tools/tunneler-ban-test.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
const files = fs.readFileSync(path.join(__dirname, 'void-fleet-test.js'), 'utf8').match(/\[('util'[^\]]*)\]/);
const names = files[1].split(',').map((s) => s.trim().slice(1, -1));
const src = names.map((n) => fs.readFileSync(path.join(__dirname, '..', 'js', n + '.js'), 'utf8')).join('\n');
let bad = 0; const check = (what, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) bad++; };
const r = new Function('sfx', src + `
  newGame({ seed: 8, shape: 0, size: 2, rough: 2, rich: 2, players: 2, mode: 'versus', difficulty: 'warlord', murmur: 'off', events: false });
  for (const P of S.players) P.aiT = 1e9;
  const L = getE(S.players[1].lander), out = {}, go = (s, f) => { for (let k = Math.round(s / SIM_STEP); k-- && !(f && f());) { L.stock.fuel = 40; simStep(SIM_STEP); } };
  L.stock.fuel = 40;
  const u = addBot(1, 'tunneler', L.x + 1, L.y + 1), bore = () => {
    for (let d = 8; d < 26; d++) for (let q = 0; q < 16; q++) for (let s = 3; s < 7; s++) {
      const x = Math.round(L.x + dcos(q * 0.3927) * s), y = Math.round(L.y + dsin(q * 0.3927) * s), i = Math.round(L.x + dcos(q * 0.3927) * d), j = Math.round(L.y + dsin(q * 0.3927) * d);
      if (inMap(x, y) && inMap(i, j) && !orderBore(1, u, aiTunnelLine(tIdx(x, y), tIdx(i, j)))) return true;
    }
    return false;
  };
  out.ordered = bore(); go(120, () => u.tnF); out.under = !!u.tnF;
  aiTunnel(1, L); out.still = !!u.tnF;
  const F = addBuilding(1, 'foundry', L.x + 3, L.y, true); F.orders = { tunneler: 1 };
  setBan('tunneler', true); out.queue = !!(F.orders && F.orders.tunneler); out.me = botBanned(0, 'tunneler'); out.rival = botBanned(1, 'tunneler');
  out.up = !u.tnF && !u.task && !u.dead;
  S.time += 5000; for (let q = 0; q < 6; q++) { S.time += 200; aiTunnel(1, L); } out.idle = !u.task;
  setBan('tunneler', false); out.again = !botBanned(1, 'tunneler') && (bore() || (S.tunnels || []).length > 0);
  return out;`)(() => {});
check('a rival Tunneler is boring underground, and goes on while they are allowed', r.ordered && r.under && r.still, r);
check('barred: its queued one is canceled; you may still build them', !r.queue && r.rival && !r.me, r);
check('the one it has comes up and stops', r.up && r.idle, r);
check('allowed again', r.again, r);
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);

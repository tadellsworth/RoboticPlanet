// The Grey Sound's War scars as its sea life shows them (js/ocean-scars-ui.js), in a real browser: fish a blast catches die,
// sink and leave bones, their shoal fills up again; kelp is torn, then whole again; nothing of it with War scars Off, nor
// changes the game. Usage: node tools/sea-scars-e2e.js (needs Playwright and Chromium).
const { chromium } = require('playwright');
const path = require('path');
const page0 = 'file://' + path.join(__dirname, '..', 'index.html');
let bad = 0;
const check = (name, ok, more) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || more === undefined ? '' : ': ' + JSON.stringify(more)}`); if (!ok) bad++; };

/** A game on The Grey Sound with War scars at `level`, stopped, a shoal and a kelp field in view, and blasts let off in both. */
async function war(b, level) {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(), errs = [];
  p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(page0, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'));
  await p.evaluate((level) => { UI.menu.seed = 9; UI.menu.shape = SHAPE_PRESETS.findIndex((s) => s.ocean); UI.menu.size = 1; UI.menu.murmur = 'off'; const g = newGame; newGame = (o) => g({ ...o, scars: level }); }, level);
  await p.waitForTimeout(400); await p.click('#m-new');
  await p.waitForFunction(() => UI.inGame && S && S.ocean && seaArtIn() && LIFE.of === S && LIFE.shoals.length);
  const r = await p.evaluate(async () => {
    const g = document.getElementById('briefing'); if (g && !g.hidden) g.click();
    const wait = (s) => new Promise((q) => setTimeout(q, s * 1000));
    simStep = () => {}; // (the rules stand still: what changes is only looks)
    const fish = () => LIFE.shoals.reduce((n, G) => n + G.fish.length, 0), sum = () => [S.res, S.amt].map((A) => A.reduce((a, b) => a + b, 0)).join();
    const field = [...S.res.keys()].filter((t) => S.res[t] === R_STALK && kelpStage(t) !== '0' && kelpStage(t) !== '1').sort((a, b) => Math.abs(a % S.W - S.W / 2) - Math.abs(b % S.W - S.W / 2)), t = field[0], x = t % S.W + 0.5, y = ((t / S.W) | 0) + 0.5;
    R.cam.x = x; R.cam.y = y; R.cam.z = 50; clampCam();
    const G = LIFE.shoals.find((q) => q.kind === 'silver'); G.x = x - 3; G.y = y; G.to = null; for (const q of G.fish) { q.x = G.x; q.y = G.y; } await wait(0.7);
    const out = { level: scarLevel(), fish0: fish(), sum0: sum(), shoal0: G.fish.length, whole: kelpHurt(t) };
    const go = (a, b) => { scarBlast(a, b, 0.45); addFx('boom', a, b, { r: 0.8, life: 0.8 }); }; go(G.x, G.y); go(x, y); const h = hashState();
    await wait(1.2);
    Object.assign(out, { fish1: fish(), shoal1: G.fish.length, dead: SEA_DEAD.list.length, torn: kelpHurt(t), name: kelpNow(t, 'kelp-0-3').name, beside: field.some((u) => kelpHurt(u) === 2), sum1: sum() });
    out.sinking = SEA_DEAD.list.filter((q) => { const s = seaDeadAt(q); return s && s.down < 1; }).length;
    // the bones of one lot: the fish they were come down on them, and they show as those go
    const n0 = S.bones ? S.bones.length : 0, e = { x: x - 3, y: y + 2, k: 0, a: 5 };
    if (S.bones) { S.bones.push(e); await wait(0.3); const B = SEA_DEAD.bones.get(e); out.bones = B && B.list.length; out.later = B && B.at > LIFE.t + 40; out.onThem = SEA_DEAD.list.filter((q) => q.bone && Math.hypot(q.x1 - e.x, q.y1 - e.y) < 0.6).length; S.bones.length = n0; }
    for (const q of SEA_DEAD.list) q.t0 -= 7; await wait(0.2);
    out.lying = SEA_DEAD.list.filter((q) => { const s = seaDeadAt(q); return s && s.down === 1; }).length;
    for (let k = 0; k < 500 && G.lost && G.lost.length; k++) { G.fill = 0; await wait(0.04); } // (one a frame)
    out.back = G.fish.length;
    out.same = hashState() === h;
    const H = R.wfx && R.wfx.heal; if (H) H.lvl.fill(6); await wait(0.3); if (H) H.lvl.fill(6); out.healed = kelpHurt(t);
    return out;
  });
  await p.close();
  return { r, errs };
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const [full, off] = await Promise.all([war(b, 'full'), war(b, 'off')]);
  await b.close();
  const f = full.r, o = off.r;
  check('Full: the fish the blast catches die', f.level === 2 && f.dead > 5 && f.fish1 < f.fish0 && f.shoal1 < f.shoal0, f);
  check('Full: they sink, and lie on the floor', f.sinking > 5 && f.lying > 5, f);
  check('Full: bones have their fish come down on them, and show later', f.bones >= 1 && f.onThem >= f.bones && f.later, f);
  check('Full: the shoal fills up again', f.back === f.shoal0, f);
  check('Full: the kelp is torn there, battered beside it, and whole once the ground has healed', f.whole === 0 && f.torn === 1 && /t$/.test(f.name) && f.beside && f.healed === 0, f);
  check('Full: the Fiber in it and the game are untouched by it', f.sum0 === f.sum1 && f.same, f);
  check('Off: none die, no kelp is torn', o.level === 0 && o.dead === 0 && o.fish1 === o.fish0 && o.torn === 0 && o.name === 'kelp-0-3', o);
  check('no errors', !full.errs.length && !off.errs.length, [full.errs, off.errs]);
  console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message.slice(0, 600)); process.exit(1); });

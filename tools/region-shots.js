// The region pictures of the Lore guide and the menus' backdrops (art/lore/region-<biome>.webp; regionPic in js/ui.js), shot
// from the game as it is today: for each biome it tries a few planets, picks the patch of open country with the most to
// see (water or lava, plants, two or more kinds of deposit, a change of height; no colony), and photographs it at midday
// in photo mode. Run it again when the ground, the plants or the deposits are redrawn, then look at every picture.
// Usage: node tools/region-shots.js [outDir] [biome,biome...]    writes <outDir>/region-<biome>.png (960x540)
// then:  python3 -c "from PIL import Image; Image.open('x.png').convert('RGB').save('x.webp', quality=78, method=6)"
'use strict';
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const out = process.argv[2] || '.', only = process.argv[3] ? process.argv[3].split(',') : null;
const W = 960, H = 540, TW = 20, TH = 11, SEEDS = +process.env.SEEDS || 5;
const ALL = ['volcanic', 'jungle', 'polar', 'autumn', 'savanna', 'swamp', 'desert', 'lunar', 'alien'];
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  for (const biome of only || ALL) {
    const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
    p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
    await p.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => typeof S !== 'undefined' && document.getElementById('m-new'), null, { timeout: 90000 });
    await p.waitForTimeout(800);
    const got = await p.evaluate(({ biome, TW, TH, SEEDS, from }) => {
      const start = (seed) => { startNewGame({ seed, difficulty: 'easy', mode: 'versus', size: 2, rough: DEFAULT_ROUGH, rich: DEFAULT_RICH, shape: 0, nuke: false, mega: false, biome, players: 2, style: 'balanced', murmur: 'off', victory: 'capture', scars: 'off' }); if (UI.briefing) closeBriefing(); };
      let best = null;
      for (let seed = from; seed < from + SEEDS; seed++) {
        start(seed);
        for (let y = 4; y + TH < S.H - 4; y += 2) for (let x = 4; x + TW < S.W - 4; x += 2) {
          if ([...(S.posts || []), ...S.buildings].some((q) => q && !q.dead && q.x > x - 9 && q.x < x + TW + 9 && q.y > y - 9 && q.y < y + TH + 9)) continue; // (nobody's: no colony, no Trade Post with its ring)
          let water = 0, lava = 0, rock = 0, deps = 0, steps = 0, fur = 0, own = 0; const kinds = {};
          for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
            const t = tIdx(x + i, y + j);
            if (S.owner[t] >= 0 || S.bAt[t]) own++;
            if (S.terrain[t] === T_WATER) water++; else if (S.terrain[t] === T_ROCK) rock++;
            if (S.lava && S.lava[t]) lava++;
            if (S.res[t]) { deps++; kinds[S.res[t]] = 1; }
            if (S.elev && i && S.elev[t] !== S.elev[t - 1]) steps++;
          }
          if (own) continue;
          const n = TW * TH, wet = (water + lava) / n, k = Object.keys(kinds).length;
          const bell = (v, m, w) => Math.max(0, 1 - Math.abs(v - m) / w);
          const sc = 2.2 * bell(wet, biome === 'volcanic' ? 0.2 : 0.14, 0.13) + Math.min(k, 3) + bell(deps, 13, 12) + bell(rock / n, 0.06, 0.12) + bell(steps / n, 0.05, 0.08) + (biome === 'volcanic' && lava ? 1 : 0);
          if (!best || sc > best.sc) best = { sc, seed, x, y, water, lava, rock, deps, k, steps };
        }
      }
      start(best.seed);
      UI.paused = true; photoEnter(); $('photo-bar').hidden = true;
      TOD.over = photoDayLen() * 0.29;
      window.shotAt = best;
      return best;
    }, { biome, TW, TH, SEEDS, from: 1 + ALL.indexOf(biome) * 10 }); // (each region its own planets, so no two pictures share their ground)
    await p.addStyleTag({ content: '#photo-bar, #photo-msg, #toasts, .toast, #minimap { display: none !important; }' });
    const zoom = () => p.evaluate(({ W, TW, TH }) => { R.cam.z = W / TW / (typeof TILE === 'number' ? TILE : 1); centerOn(shotAt.x + TW / 2, shotAt.y + TH / 2); R.dirty = true; return [R.cam.z, minZoom()]; }, { W, TW, TH });
    const z = await zoom();
    await p.waitForTimeout(3500); await zoom(); await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(out, `region-${biome}.png`) });
    console.log(biome, JSON.stringify(got), z.join());
    await p.context().close();
  }
  await b.close();
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });

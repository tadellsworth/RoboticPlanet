/*
 * The skins' pictures under Your account (art/skins/<id>.webp, and plain.webp): a Warbot and a Bulwark painted by the game itself.
 *   node tools/skin-cards.js http://127.0.0.1:9917/index.html
 */
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.addInitScript(() => { window.BOTFALL_NO_SW = true; });
  await p.goto(process.argv[2] + '?relay=ws://127.0.0.1:1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof ART === 'object' && ['warbot', 'bulwark'].every((k) => ART[k + '@0-f0'] && ART[k + '@1-f0']), null, { timeout: 120000 });
  const L = await p.evaluate(() => ['plain', ...Object.keys(SKINS)].map((id) => {
    const c = document.createElement('canvas'); c.width = c.height = 236; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    for (const [k, X, Y, z] of [['bulwark', 88, 86, 176], ['warbot', 150, 160, 160]]) {
      const a = ART[k + '@0-f0'], im = id === 'plain' ? a.img : skinPaint(a, null, id);
      x.save(); x.translate(X, Y); x.rotate(-Math.PI / 5); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 10; x.shadowOffsetY = 5; x.drawImage(im, -z / 2, -z / 2, z, z); x.restore();
    }
    return [id, c.toDataURL('image/webp', 0.86).split(',')[1]];
  }));
  for (const [id, d] of L) fs.writeFileSync(path.join(__dirname, '../art/skins', id + '.webp'), Buffer.from(d, 'base64'));
  await b.close();
})();

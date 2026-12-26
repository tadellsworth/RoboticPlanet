// The cane of the Stalk groves and the energy crops, on the natural land look (js/land-cane.js): every picture of them, in one go.
//   node cane/run.js <outDir> cane|crop [only=v,s] [q=0.4 a quick rough look]        then: python3 post/land_cane.py <outDir>
// Serves renderer/, opens cane/index.html in headless Chromium and saves <kind>-<v>-<s>.day.png (straight alpha, its shadow in it)
// and .light.png (only what shines of it at night, on black), 512 px a tile.
const puppeteer = require('puppeteer-core');
const chromePath = require('../chrome.js');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), [outDir, kind = 'cane', ...more] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
server.listen(0, '127.0.0.1', async () => {
  const b = await puppeteer.launch({ executablePath: chromePath(), headless: 'new', protocolTimeout: 1800000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await b.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message)); page.on('console', (m) => { if (!m.text().includes('404')) console.log(m.text()); });
  await page.exposeFunction('save', (name, url) => fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(url.split(',')[1], 'base64')));
  await page.goto(`http://127.0.0.1:${server.address().port}/cane/index.html?c=${kind}&${more.join('&')}`);
  await page.waitForFunction(() => window.done, { timeout: 1800000 });
  await b.close(); server.close();
});

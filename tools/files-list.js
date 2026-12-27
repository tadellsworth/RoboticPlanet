#!/usr/bin/env node
/*
 * files.json: the fingerprint of every file the game loads (js, art and the files beside index.html), for the service worker (sw.js), which asks the
 * server only for those that changed. Written when the site is published (.github/workflows/pages.yml), after the build is stamped; never committed.
 *   node tools/files-list.js            writes files.json
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), ROOT = path.join(__dirname, '..');
function filesList(root = ROOT) {
  const out = {}, add = (f) => { out[f] = crypto.createHash('sha1').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 12); };
  const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const f = d + '/' + e.name; if (e.isDirectory()) walk(f); else if (e.isFile() && !/\.md$/.test(f)) add(f); } };
  for (const d of ['js', 'art', 'icons', 'fonts']) if (fs.existsSync(path.join(root, d))) walk(d);
  for (const f of fs.readdirSync(root)) if (/\.(css|webmanifest|png|svg|ico|webp|woff2?)$/.test(f)) add(f);
  return out;
}
module.exports = { filesList };
if (require.main === module) { const L = filesList(), s = JSON.stringify(L); fs.writeFileSync(path.join(ROOT, 'files.json'), s); console.log(`files.json: ${Object.keys(L).length} files, ${(s.length / 1024).toFixed(0)} KB`); }

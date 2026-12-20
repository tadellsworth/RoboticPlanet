// The battle leftovers (ART_GUIDE Batch 62: installed the owner's picks, scrap v=c, bones v=a, stumps v=c, by tools/render_leftovers.sh).
// Design options for the battle leftovers once drawn in code (js/render.js drawScrap, drawBones, drawStump; js/warfx.js
// paintScarHeal). Seen like the groves, plants and resources (orthographic, 70 degrees down, light from the upper left)
// on a transparent shadow catcher, so they lay over any ground; 10 world units are one tile; the anchor (the image's
// middle) is the ground point the game places them on. `W=` units across the frame, `size=` render px (halved after).
//   item=scrap  v=a Burnt hardware (pieces: p=bits|hull|wreck|rubble|cut), v=b Graveyard heaps (p=machine|rubble|cut, s=1..3),
//               v=c Fallen machines (the game's own robots, dead: p=bits|hull|wreck|rubble|cut)
//   item=bones  v=a Bleached skeleton, v=b Half-buried, v=c Scattered (k=0 small, 1 deer, 2 bison; n= variant)
//   item=stump  v=a Charcoal stumps, v=b Shattered snags, v=c Regrowth (g=1..3) (bio= the biome's tree family; p=1..3|log)
//   item=heal   v=a Tufts and flowers (p=tuft|flower), v=c Pioneer clumps (p=clump, n=1..3, g=1..3) (bio= biome)
// The colony's paint on scrap renders in the glow pass as white: that pass is the team mask (-team.png).
const P = new URLSearchParams(location.search);
export const config = { pad: false, size: +(P.get('size') || 512) };
const ITEM = P.get('item') || 'scrap', V = P.get('v') || 'a', PART = P.get('p') || 'bits', N = +(P.get('n') || 1), BIO = P.get('bio') || 'jungle';
const K = +(P.get('k') || 0), G = +(P.get('g') || 3), S = +(P.get('s') || 1), W = +(P.get('W') || 10);

// biome palettes: grass, flowers (from WFX_BLOOM), what grows back, and the trees' family for the stumps
const BIOMES = {
  jungle: { grass: ['#5f8a34', '#77a03e', '#4f7a2c'], flowers: ['#f2e9d0', '#f4c542', '#e86a8a'], form: 'grass', tree: 'temperate' },
  swamp: { grass: ['#5c6a2e', '#75823c', '#4a5626'], flowers: ['#e8e2c8', '#c9a7e8'], form: 'grass', tree: 'temperate' },
  autumn: { grass: ['#6c6c2c', '#9c8a3c', '#7a5a26'], flowers: ['#f0e4c0', '#e0a040', '#c8603a'], form: 'grass', tree: 'temperate' },
  savanna: { grass: ['#a8984e', '#c4ab5c', '#8e7c3e'], flowers: ['#f4d36a', '#f0ead8'], form: 'dry', tree: 'savanna' },
  tropical: { grass: ['#729053', '#94a75a', '#5f7d44'], flowers: ['#ff8fa8', '#ffe27a', '#ffffff'], form: 'grass', tree: 'palm' },
  springs: { grass: ['#8d9a5e', '#a9ac70', '#73804a'], flowers: ['#f2ecd6', '#d9b8e8'], form: 'grass', tree: 'temperate' },
  desert: { grass: ['#9a8a50', '#b49c5c', '#806e3e'], flowers: ['#f4d06a'], form: 'sand', tree: 'palm', sand: '#9a6a46' },
  volcanic: { grass: ['#5a6040', '#6f7448', '#4a5034'], flowers: [], form: 'moss', tree: 'temperate' },
  polar: { grass: ['#c8d2dc', '#b4c0cc', '#dfe6ee'], flowers: [], form: 'snow', tree: 'conifer', tuss: '#8a8a5a' },
  alien: { grass: ['#6a4c9a', '#8a62c8', '#5a3e88'], flowers: ['#cfa3ff', '#efe2ff'], form: 'alien', tree: 'alien' },
  hollow: { grass: ['#4f3c70', '#7a52b8', '#3e2f5a'], flowers: ['#c093ff'], form: 'alien', tree: 'alien' },
};

export default async function (L) {
  const { THREE, M, rnd } = L;
  L.seed(1000 + N * 97 + K * 13 + G * 7 + S * 3 + ITEM.length * 31 + V.charCodeAt(0) * 5 + PART.charCodeAt(0) + BIO.length * 11);
  const R = (a, b) => a + (b - a) * rnd(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const root = L.getRoot();
  // ---------- noise
  const hash3 = (x, y, z, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const noise3 = (x, y, z, s = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, sm = (t) => t * t * (3 - 2 * t), u = sm(xf), v = sm(yf), w = sm(zf);
    let r = 0; for (let k = 0; k < 8; k++) { const a = k & 1, b = (k >> 1) & 1, c = (k >> 2) & 1; r += hash3(xi + a, yi + b, zi + c, s) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); }
    return r * 2 - 1;
  };
  const SEED = Math.floor(R(1, 9999));
  // ---------- textures and materials
  const cv = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const blot = (g, n, k, r0, r1, col, a0, a1) => { for (let i = 0; i < k; i++) { const x = R(0, n), y = R(0, n), r = R(r0, r1), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${R(a0, a1)})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); } };
  const speck = (g, n, k, col, a) => { for (let i = 0; i < k; i++) { g.fillStyle = `rgba(${col},${R(0.2, 1) * a})`; g.fillRect(R(0, n), R(0, n), R(0.6, 2), R(0.6, 2)); } };
  const std = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)); m.envMapIntensity = o.env ?? 0.45; return m; };
  const cache = {};
  const MAT = {
    burnt(hex = '#3a3d41', rust = 0.4, soot = 0.6) { // charred metal: soot, heat-browning, rust
      const key = 'b' + hex + rust + soot; if (cache[key]) return cache[key];
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 40, 10, 50, '12,10,9', 0.3 * soot, 0.8 * soot); blot(g, n, 20, 8, 30, '90,60,40', 0.15, 0.35); blot(g, n, Math.round(30 * rust), 4, 22, '128,62,26', 0.3, 0.8); blot(g, n, 12, 6, 20, '70,80,110', 0.05, 0.18); speck(g, n, 3000, '0,0,0', 0.3); speck(g, n, 800, '200,190,170', 0.15); });
      return (cache[key] = std({ map, roughness: 0.84, metalness: 0.25, env: 0.3 }));
    },
    rust(hex = '#5e3a26') { const key = 'r' + hex; if (cache[key]) return cache[key];
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 50, 6, 40, '150,80,34', 0.2, 0.6); blot(g, n, 30, 6, 30, '40,24,14', 0.2, 0.6); blot(g, n, 10, 10, 40, '70,60,55', 0.2, 0.5); speck(g, n, 4000, '30,14,6', 0.4); speck(g, n, 1500, '200,120,60', 0.3); });
      return (cache[key] = std({ map, roughness: 0.9, metalness: 0.25 })); },
    bare(hex = '#8c9096') { const key = 'm' + hex; if (cache[key]) return cache[key]; // stripped, cut metal: paler, scratched
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '230,235,240' : '40,40,40'},${R(0.05, 0.2)})`; g.beginPath(); const x = R(0, n), y = R(0, n); g.moveTo(x, y); g.lineTo(x + R(-30, 30), y + R(-4, 4)); g.stroke(); } blot(g, n, 14, 6, 26, '120,60,26', 0.2, 0.5); });
      return (cache[key] = std({ map, roughness: 0.45, metalness: 0.75, env: 0.8 })); },
    paint(hex = '#5a5f65') { const key = 'p' + hex; if (cache[key]) return cache[key]; // the colony's paint: the team mask in the glow pass
      const map = cv(128, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 14, 4, 20, '20,18,16', 0.3, 0.7); speck(g, n, 600, '0,0,0', 0.4); });
      const m = std({ map, roughness: 0.6, metalness: 0.2 }); m.userData.glow = '#ffffff'; return (cache[key] = m); },
    concrete(hex = '#8f887c') { const key = 'c' + hex; if (cache[key]) return cache[key];
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 40, 6, 30, '60,54,48', 0.1, 0.35); blot(g, n, 20, 6, 30, '240,235,225', 0.05, 0.2); speck(g, n, 6000, '40,36,30', 0.35); blot(g, n, 10, 8, 30, '20,16,12', 0.3, 0.6); });
      return (cache[key] = std({ map, roughness: 0.95, metalness: 0 })); },
    char(hex = '#1c1916', lit = 0.5) { const key = 'h' + hex + lit; if (cache[key]) return cache[key]; // charcoal: alligator-cracked blocks, ashen edges
      const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
      g.fillStyle = hex; g.fillRect(0, 0, n, n);
      for (let y = 0; y < n; y += 14) for (let x = (y / 14) % 2 ? 7 : 0; x < n; x += R(10, 22)) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,112,104' : '0,0,0'},${R(0.08, 0.3) * lit})`; g.fillRect(x + 1, y + 1, R(8, 18), 11); }
      g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 1.5; for (let y = 0; y < n; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(n, y + R(-2, 2)); g.stroke(); }
      for (let i = 0; i < 260; i++) { const x = R(0, n), y = Math.floor(R(0, n / 14)) * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R(-2, 2), y + 14); g.stroke(); }
      blot(g, n, 16, 6, 24, '170,160,150', 0.08, 0.22 * lit); speck(g, n, 1500, '190,180,170', 0.2 * lit);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      return (cache[key] = std({ map: t, roughness: 0.95, metalness: 0, env: 0.25 })); },
    ashwood(hex = '#8e8780') { const key = 'w' + hex; if (cache[key]) return cache[key]; // bark burnt off: grey, weathered, grained wood
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); for (let i = 0; i < 220; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '40,36,32' : '220,214,205'},${R(0.08, 0.3)})`; g.lineWidth = R(0.6, 2); const x = R(0, n); g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + R(-6, 6), n * 0.3, x + R(-6, 6), n * 0.7, x + R(-4, 4), n); g.stroke(); } blot(g, n, 18, 8, 30, '20,18,16', 0.3, 0.7); });
      return (cache[key] = std({ map, roughness: 0.92, metalness: 0, env: 0.3 })); },
    bone(hex = '#e6dfcc') { const key = 'o' + hex; if (cache[key]) return cache[key];
      const map = cv(128, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 20, 4, 18, '150,130,96', 0.1, 0.35); speck(g, n, 400, '120,104,80', 0.3); for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(110,96,74,0.35)'; g.beginPath(); const x = R(0, n), y = R(0, n); g.moveTo(x, y); g.lineTo(x + R(-10, 10), y + R(-10, 10)); g.stroke(); } });
      return (cache[key] = std({ map, roughness: 0.62, metalness: 0, env: 0.6 })); },
    earth(hex = '#4a3a2a') { const key = 'e' + hex; if (cache[key]) return cache[key];
      const map = cv(256, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); blot(g, n, 50, 4, 30, '20,14,8', 0.15, 0.5); blot(g, n, 30, 4, 20, '140,110,80', 0.1, 0.3); speck(g, n, 7000, '20,14,8', 0.4); speck(g, n, 2000, '170,150,120', 0.25); });
      return (cache[key] = std({ map, roughness: 1, metalness: 0, env: 0.2 })); },
    plant(hex, rough = 0.75) { const key = 'l' + hex + rough; if (cache[key]) return cache[key]; const m = std({ color: hex, roughness: rough, metalness: 0, side: THREE.DoubleSide, vertexColors: false }); m.envMapIntensity = 0.5; return (cache[key] = m); },
    glowPlant(hex, k = 0.6) { const key = 'g' + hex + k; if (cache[key]) return cache[key]; const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: 0.5, side: THREE.DoubleSide }); m.userData.glow = hex; return (cache[key] = m); },
    snow() { if (cache.snow) return cache.snow; const map = cv(128, (g, n) => { g.fillStyle = '#b8c3cf'; g.fillRect(0, 0, n, n); blot(g, n, 20, 6, 24, '180,196,218', 0.1, 0.35); speck(g, n, 600, '255,255,255', 0.6); }); return (cache.snow = std({ map, roughness: 0.55, metalness: 0, env: 0.8 })); },
    sand(hex) { const key = 'd' + hex; if (cache[key]) return cache[key]; const map = cv(128, (g, n) => { g.fillStyle = hex; g.fillRect(0, 0, n, n); speck(g, n, 4000, '60,30,10', 0.3); speck(g, n, 2000, '250,220,170', 0.3); }); return (cache[key] = std({ map, roughness: 1, metalness: 0, env: 0.2 })); },
  };
  // ---------- geometry
  const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = o.cast ?? true; m.receiveShadow = true; if (o.pos) m.position.copy(o.pos); if (o.rot) m.rotation.set(...o.rot); (o.parent || root).add(m); return m; };
  const shade = (geo, o = {}) => { // vertex colours: darker low down (dirt), soot toward `soot` points
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); let k = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + (o.y0 || 0)) / (o.dh || 0.8))); if (o.k) k *= o.k; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
  };
  const crumple = (geo, amp, sc = 1.3, s = SEED) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + amp * noise3(x * sc, y * sc, z * sc, s), y + amp * noise3(x * sc, y * sc, z * sc, s + 1), z + amp * noise3(x * sc, y * sc, z * sc, s + 2)); } geo.computeVertexNormals(); return geo; };
  const boxG = (w, h, d, seg = 4) => new THREE.BoxGeometry(w, h, d, seg, Math.max(1, Math.round(seg / 2)), seg);
  // a bent, torn plate lying roughly flat
  const plate = (w, d, t, mat, x, z, yaw, o = {}) => { const g = boxG(w, t, d, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i); p.setY(i, p.getY(i) + (o.bend ?? 0.25) * w * (px / w) ** 2 * 2 + 0.15 * noise3(px * 1.5, 0, pz * 1.5, SEED + 5) * w); } crumple(g, o.crumple ?? 0.06 * w); shade(g); return add(g, mat, { pos: V3(x, (o.y ?? 0) + t / 2, z), rot: [o.rx || R(-0.15, 0.15), yaw, o.rz || R(-0.15, 0.15)] }); };
  // a smooth tube through points, radius r(t)
  const tube = (pts, rf, mat, o = {}) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => V3(...q))); const seg = o.seg || 24, rad = o.radial || 8; const g = new THREE.TubeGeometry(c, seg, 1, rad, false), pos = g.attributes.position, nrm = g.attributes.normal;
    for (let i = 0; i <= seg; i++) { const t = i / seg, q = c.getPointAt(t), rr = rf(t); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; pos.setXYZ(k, q.x + nrm.getX(k) * rr, q.y + nrm.getY(k) * rr, q.z + nrm.getZ(k) * rr); } }
    g.computeVertexNormals(); if (o.crumple) crumple(g, o.crumple, 3); shade(g, o.shade || {}); const m = add(g, mat, o); if (o.caps !== false) { for (const t of [0, 1]) { const q = c.getPointAt(t), r = rf(t); if (r > 0.02) add(shade(new THREE.SphereGeometry(r, 8, 6)), mat, { pos: q, parent: o.parent }); } } return m; };
  const lump = (r, mat, x, y, z, o = {}) => { // an irregular rock / clod / chunk
    const g = o.box ? boxG(r * 2, r * (o.h || 1.2), r * 1.6, 3) : new THREE.IcosahedronGeometry(r, o.detail ?? 2), pos = g.attributes.position, v = new THREE.Vector3();
    const bumps = Array.from({ length: 6 }, () => [V3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), R(-0.25, 0.25)]);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); const d = v.clone().normalize(); let k = 1; for (const [b, a] of bumps) k += a * Math.max(0, d.dot(b)) ** 3; v.multiplyScalar(k); if (!o.box) v.y *= o.flat ?? 0.6; pos.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); if (o.crumple) crumple(g, o.crumple, 2); shade(g, { dh: r * 1.2, y0: r });
    return add(g, mat, { pos: V3(x, y, z), rot: [R(-0.3, 0.3), R(0, 6.28), R(-0.3, 0.3)], parent: o.parent }); };
  const mound = (rx, rz, h, mat, x = 0, z = 0, o = {}) => { // a low mound with a smooth, ragged outline (a polar grid)
    const nr = 14, na = 72, pos = [], idx = [], uv = [], sd = SEED + Math.floor(rnd() * 100);
    const edge = (a) => 1 + 0.22 * noise3(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6, sd) + 0.08 * noise3(Math.cos(a) * 5, 1, Math.sin(a) * 5, sd + 1);
    pos.push(0, h + (o.y || 0), 0); uv.push(0, 0);
    for (let r = 1; r <= nr; r++) for (let k = 0; k < na; k++) {
      const a = (k / na) * Math.PI * 2, f = r / nr, e = edge(a), px = Math.cos(a) * f * e * rx, pz = Math.sin(a) * f * e * rz;
      const y = r === nr ? 0.003 : h * ((1 - f) ** (o.pow ?? 0.8)) * (1 + 0.25 * noise3(px * 1.5, 1, pz * 1.5, sd + 3)) + 0.003;
      pos.push(px, y + (o.y || 0), pz); uv.push(px / 4, pz / 4);
    }
    for (let k = 0; k < na; k++) idx.push(0, 1 + ((k + 1) % na), 1 + k);
    for (let r = 1; r < nr; r++) for (let k = 0; k < na; k++) { const a = 1 + (r - 1) * na + k, b = 1 + (r - 1) * na + ((k + 1) % na), c = a + na, d2 = b + na; idx.push(a, b, c, b, d2, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); shade(g, { dh: h, y0: 0.15 });
    return add(g, mat, { pos: V3(x, 0, z), cast: o.cast ?? true });
  };
  // ---------- the colony's robots, dead (for scrap C): build the game's own scene, then topple and char it
  async function deadRobot(name, o) {
    const before = new Set(root.children), lights = [];
    L.getScene().traverse((q) => { if (q.isLight) lights.push([q, q.intensity]); });
    const mod = await import('./' + name + '.js');
    mod.default(L);
    for (const [q, i] of lights) q.intensity = i; // (the robots' kit dims the sun for its straight-down view)
    const grp = new THREE.Group(); root.add(grp);
    for (const ch of [...root.children]) if (!before.has(ch) && ch !== grp) grp.add(ch);
    const charM = new Map();
    grp.traverse((q) => {
      if (!q.isMesh) return;
      const mats = Array.isArray(q.material) ? q.material : [q.material];
      const nm = mats.map((m) => {
        if (charM.has(m)) return charM.get(m);
        const c = (m.color || new THREE.Color('#444')).clone(), e = m.emissive ? m.emissive.clone() : null;
        const team = (e && e.r > 0.6 && e.b > 0.6 && e.g < 0.35) || (c.r > 0.6 && c.b > 0.6 && c.g < 0.35);
        let out;
        if (team) out = MAT.paint('#55595f');
        else {
          const l = Math.min(0.5, (c.r + c.g + c.b) / 3), k = o.char ?? 0.55, v = l * k * 0.75 + 0.03;
          out = rnd() < (o.rust ?? 0.15) && l > 0.15 ? MAT.rust() : MAT.burnt('#' + new THREE.Color(v * 1.04, v, v * 0.97).getHexString(), 0.5, 0.8);
        }
        charM.set(m, out); return out;
      });
      q.material = Array.isArray(q.material) ? nm : nm[0];
      q.castShadow = true;
    });
    // break it: crumple everything a little
    grp.traverse((q) => { if (q.isMesh && q.geometry.attributes.position.count < 20000) { q.geometry = q.geometry.clone(); crumple(q.geometry, o.crumple ?? 0.05, 2.2); } });
    grp.scale.setScalar(o.scale ?? 0.75);
    grp.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    grp.position.set(o.x || 0, o.y || 0, o.z || 0);
    return grp;
  }

  // ============================================================ SCRAP
  const tones = [['#3a3d41', 0.3], ['#2a2724', 0.2], ['#45362b', 0.9], ['#35383c', 0.6]];
  const T = (k) => tones[k % tones.length];
  function bits(cx, cz, s = 1, o = {}) { // twisted plates, a wheel, a cable, bolts, a chip of paint
    for (let q = 0; q < 4; q++) { const t = T(N + q); plate(R(1.0, 1.8) * s, R(0.7, 1.3) * s, 0.12 * s, q === 1 && !o.nopaint ? MAT.paint() : MAT.burnt(t[0], t[1] + (o.rust || 0)), cx + R(-1.4, 1.4) * s, cz + R(-1.1, 1.1) * s, R(0, 6.28), { bend: R(0.1, 0.5), y: R(0, 0.15) }); }
    // a wheel lying on its side, tyre and hub
    const tyre = new THREE.TorusGeometry(0.55 * s, 0.22 * s, 10, 24); tyre.rotateX(Math.PI / 2 + R(-0.25, 0.25)); crumple(tyre, 0.04 * s); shade(tyre);
    add(tyre, MAT.burnt('#1d1c1b', 0.05, 1), { pos: V3(cx + R(-1.4, 1.4) * s, 0.22 * s, cz + R(-1, 1) * s) });
    add(shade(new THREE.CylinderGeometry(0.33 * s, 0.33 * s, 0.25 * s, 12)), MAT.burnt('#4a4d52', 0.4), { pos: V3(cx + R(-1.4, 1.4) * s, 0.12 * s, cz + R(-1, 1) * s) });
    tube([[cx - 1.6 * s, 0.08, cz + 0.5 * s], [cx - 0.5 * s, 0.18, cz + R(-0.6, 0.6) * s], [cx + 0.4 * s, 0.09, cz + 1.2 * s], [cx + 1.5 * s, 0.12, cz + R(0, 1) * s]], () => 0.07 * s, MAT.burnt('#202020', 0, 1), { caps: false });
    for (let q = 0; q < 7; q++) lump(R(0.1, 0.22) * s, MAT.burnt('#3c3f44', 0.4), cx + R(-2, 2) * s, 0.04, cz + R(-1.6, 1.6) * s, { box: true, detail: 0 });
  }
  function hull(cx, cz, s = 1, o = {}) { // a warbot's torso broken in two, a leg strut, its head rolled off
    const t = T(N + 1), m1 = MAT.burnt(t[0], t[1] + (o.rust || 0)), m2 = MAT.burnt(T(N + 2)[0], 0.5 + (o.rust || 0));
    const half = (w, mat, x, yaw, roll) => { const g = boxG(w * s, 1.3 * s, 2.4 * s, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i); if (py > 0) { p.setX(i, px * 0.85); p.setZ(i, pz * 0.8); } if (px > w * s * 0.3) p.setX(i, px + 0.35 * s * noise3(0, py * 4, pz * 4, SEED + 7)); } crumple(g, 0.08 * s); shade(g, { dh: 1.3 * s, y0: 0.65 * s }); return add(g, mat, { pos: V3(cx + x * s, 0.55 * s, cz), rot: [roll, yaw, R(-0.12, 0.12)] }); };
    half(2.6, m1, -1.1, R(-0.2, 0.2), R(-0.1, 0.1)); half(2.2, m2, 1.5, Math.PI + R(0.3, 0.7), R(0.15, 0.35));
    plate(2.0 * s, 0.8 * s, 0.1 * s, o.nopaint ? m1 : MAT.paint(), cx - 1.2 * s, cz - 0.6 * s, 0.1, { y: 1.2 * s, bend: 0.05 });
    // burnt through: a black hole on top
    add(shade(new THREE.CircleGeometry(0.55 * s, 16).rotateX(-Math.PI / 2)), MAT.burnt('#0c0a09', 0, 1), { pos: V3(cx - 0.6 * s, 1.24 * s, cz + 0.1 * s), cast: false });
    tube([[cx - 2.2 * s, 0.2, cz + 1.0 * s], [cx - 3.0 * s, 0.25, cz + 2.0 * s], [cx - 3.8 * s, 0.2, cz + 1.8 * s]], () => 0.18 * s, MAT.burnt('#26282c', 0.3));
    const hx = cx + R(2.8, 3.4) * s, hz = cz + R(-1.6, 1.6) * s;
    add(crumple(shade(new THREE.SphereGeometry(0.6 * s, 16, 12)), 0.05 * s), MAT.burnt('#3f4247', 0.3), { pos: V3(hx, 0.45 * s, hz) });
    add(shade(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.1 * s, 12)), MAT.burnt('#080808', 0, 1), { pos: V3(hx + 0.25 * s, 0.85 * s, hz + 0.3 * s), rot: [0.6, 0, -0.4] });
    for (let q = 0; q < 6; q++) lump(R(0.12, 0.28) * s, MAT.burnt(q % 2 ? '#4a4d52' : '#2c2e31', 0.4), cx + R(-3.6, 3.6) * s, 0.04, cz + R(-2, 2) * s, { box: true, detail: 0 });
  }
  function wreckHeavy(cx, cz, s = 1, o = {}) { // a long burnt hull on its tracks, cab burnt out, torn plating, rust
    const Lh = 3.1 * s, Wd = 1.6 * s, trk = MAT.burnt('#1e1d1c', 0.2, 1);
    for (const sd of [-1, 1]) {
      const g = boxG(2 * Lh, 0.8 * s, 0.75 * s, 12); crumple(g, 0.04 * s); shade(g); add(g, trk, { pos: V3(cx, 0.4 * s, cz + sd * (Wd + 0.2 * s)), rot: [0, R(-0.04, 0.04), 0] });
      for (let q = -Lh + 0.2; q < Lh; q += 0.42 * s) add(shade(boxG(0.16 * s, 0.86 * s, 0.8 * s, 1)), MAT.burnt('#34302c', 0.5), { pos: V3(cx + q, 0.41 * s, cz + sd * (Wd + 0.2 * s)) });
    }
    if (rnd() < 0.5) { const g = boxG(2.2 * s, 0.12 * s, 0.75 * s, 6); crumple(g, 0.05); shade(g); add(g, trk, { pos: V3(cx - Lh - 0.6 * s, 0.06, cz + Wd + 0.6 * s), rot: [0, 0.5, 0] }); } // (a thrown track)
    const body = boxG(2 * Lh * 0.92, 1.0 * s, 2 * Wd, 10); crumple(body, 0.07 * s); shade(body, { dh: 1.6 * s, y0: 0 });
    add(body, MAT.burnt(T(N)[0], 0.8 + (o.rust || 0)), { pos: V3(cx, 0.95 * s, cz) });
    const cab = boxG(1.9 * s, 0.9 * s, 1.9 * s, 6); crumple(cab, 0.08 * s); shade(cab); add(cab, MAT.burnt('#45403b', 0.6 + (o.rust || 0)), { pos: V3(cx - 0.6 * s, 1.85 * s, cz) });
    add(new THREE.PlaneGeometry(1.2 * s, 1.2 * s).rotateX(-Math.PI / 2), MAT.burnt('#0a0908', 0, 1), { pos: V3(cx - 0.6 * s, 2.32 * s, cz), cast: false });
    plate(1.6 * s, 0.9 * s, 0.08 * s, MAT.burnt('#55504a', 0.5), cx + 2.2 * s, cz - Wd - 0.3 * s, 0.6, { y: 0.5 * s, rx: 0.5, bend: 0.4 });
    plate(1.2 * s, 0.5 * s, 0.08 * s, o.nopaint ? MAT.burnt('#3a3d41', 0.5) : MAT.paint(), cx + 1.6 * s, cz - 0.6 * s, 0, { y: 1.45 * s, bend: 0.05 });
    // a gun barrel, drooped
    tube([[cx - 0.4 * s, 1.9 * s, cz], [cx + 2.2 * s, 1.4 * s, cz + 0.3 * s], [cx + 3.8 * s, 0.4 * s, cz + 0.6 * s]], () => 0.16 * s, MAT.burnt('#2a2826', 0.3));
  }
  function rubble(cx, cz, s = 1, o = {}) { // broken concrete and twisted steel
    mound(3.4 * s, 2.6 * s, 0.35 * s, MAT.earth('#4b4036'), cx, cz);
    for (let q = 0; q < 14; q++) { const an = R(0, 6.28), rr = R(0, 2.8) * s; lump(R(0.35, 0.8) * s * (1 - rr / (4 * s)), MAT.concrete(['#625c53', '#57524a', '#6b645a', '#4c463f'][q % 4]), cx + Math.cos(an) * rr, R(0.1, 0.4) * s, cz + Math.sin(an) * rr * 0.8, { box: true, h: R(0.7, 1.3) }); }
    plate(2.2 * s, 1.4 * s, 0.25 * s, MAT.concrete('#6e675d'), cx + R(-0.5, 0.5) * s, cz + R(-0.5, 0.5) * s, R(0, 3), { y: 0.5 * s, rx: R(0.2, 0.5), bend: 0 });
    for (let q = 0; q < 5; q++) { const an = R(0, 6.28), x0 = cx + Math.cos(an) * R(0.3, 1.2) * s, z0 = cz + Math.sin(an) * R(0.3, 1.0) * s; tube([[x0, 0.4 * s, z0], [x0 + Math.cos(an) * 0.8 * s, R(0.9, 1.6) * s, z0 + Math.sin(an) * 0.5 * s], [x0 + Math.cos(an + R(-1, 1)) * 1.6 * s, R(0.6, 2) * s, z0 + Math.sin(an) * 1.0 * s]], () => 0.06 * s, MAT.rust('#5a3420'), { caps: false }); }
    if (!o.nogirder) { const a = R(0, 3); tube([[cx - Math.cos(a) * 2.5 * s, 0.3 * s, cz - Math.sin(a) * 1.5 * s], [cx + Math.cos(a) * 2.2 * s, 0.9 * s, cz + Math.sin(a) * 1.4 * s]], () => 0.16 * s, MAT.burnt('#3d3a36', 0.8), { radial: 4 }); }
  }
  function cutFrame(cx, cz, s = 1) { // what salvage leaves: a stripped, pale frame, its plates cut away
    const bm = MAT.bare();
    const rails = [[-1, -0.9], [-1, 0.9]];
    for (const [, z] of rails) tube([[cx - 3 * s, 0.2 * s, cz + z * s], [cx + 3 * s, 0.25 * s, cz + z * s + R(-0.2, 0.2)]], () => 0.13 * s, bm, { radial: 4, crumple: 0.03 });
    for (let x = -2.6; x <= 2.7; x += R(0.9, 1.3)) tube([[cx + x * s, 0.25 * s, cz - 0.9 * s], [cx + x * s + R(-0.2, 0.2), R(0.25, 0.9) * s, cz + 0.9 * s]], () => 0.09 * s, bm, { radial: 4 });
    for (let q = 0; q < 3; q++) { const x = cx + R(-2.4, 2.4) * s; tube([[x, 0.25 * s, cz], [x + R(-0.4, 0.4) * s, R(1.0, 1.6) * s, cz + R(-0.5, 0.5) * s]], () => 0.08 * s, bm, { radial: 4 }); }
    for (let q = 0; q < 8; q++) lump(R(0.08, 0.16) * s, MAT.bare('#a0a4a8'), cx + R(-3, 3) * s, 0.03, cz + R(-1.8, 1.8) * s, { box: true });
    plate(0.9 * s, 0.6 * s, 0.06 * s, MAT.burnt('#3a3d41', 0.6), cx + 2.4 * s, cz + 1.4 * s, 0.4, {});
  }

  // ============================================================ BONES (Earth's animals: a hare or fox, a deer, a bison)
  const BONE = MAT.bone(V === 'b' ? '#cfc5ad' : '#d9d1bc');
  function skull(x, y, z, yaw, sz, kind) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; root.add(g);
    // cranium and long snout
    const cr = new THREE.SphereGeometry(0.55 * sz, 16, 12); cr.scale(1, 0.75, 0.85); shade(cr, { dh: 0.6 * sz, y0: 0.3 * sz });
    add(cr, BONE, { parent: g, pos: V3(0, 0.3 * sz, 0) });
    const sn = new THREE.CylinderGeometry(0.18 * sz, 0.4 * sz, 1.3 * sz, 10); sn.rotateZ(Math.PI / 2); sn.scale(1, 0.7, 1); shade(sn, { dh: 0.4 * sz, y0: 0.2 * sz });
    add(sn, BONE, { parent: g, pos: V3(0.95 * sz, 0.22 * sz, 0) });
    for (const sd of [-1, 1]) add(new THREE.SphereGeometry(0.16 * sz, 8, 6), MAT.burnt('#1e1a14', 0, 0), { parent: g, pos: V3(0.35 * sz, 0.42 * sz, sd * 0.36 * sz), cast: false }); // eye sockets
    add(new THREE.SphereGeometry(0.1 * sz, 8, 6), MAT.burnt('#2a241c', 0, 0), { parent: g, pos: V3(1.58 * sz, 0.28 * sz, 0), cast: false });
    // the jaw, fallen a little apart
    tube([[0.1 * sz, 0.08 * sz, 0.25 * sz], [0.9 * sz, 0.05 * sz, 0.32 * sz], [1.5 * sz, 0.05 * sz, 0.2 * sz]], () => 0.08 * sz, BONE, { parent: g });
    if (kind === 'deer') for (const sd of [-1, 1]) { // antlers
      const b = [[-0.1 * sz, 0.6 * sz, sd * 0.25 * sz], [-0.5 * sz, 0.75 * sz, sd * 0.8 * sz], [-0.9 * sz, 0.55 * sz, sd * 1.4 * sz], [-1.5 * sz, 0.35 * sz, sd * 1.7 * sz]];
      tube(b, (t) => (0.1 - 0.05 * t) * sz, BONE, { parent: g });
      for (const k of [1, 2]) tube([b[k], [b[k][0] + 0.45 * sz, b[k][1] + 0.1 * sz, b[k][2] + sd * 0.35 * sz]], () => 0.05 * sz, BONE, { parent: g });
    }
    if (kind === 'bison') for (const sd of [-1, 1]) tube([[-0.1 * sz, 0.5 * sz, sd * 0.4 * sz], [-0.2 * sz, 0.65 * sz, sd * 0.85 * sz], [0.15 * sz, 0.9 * sz, sd * 1.05 * sz]], (t) => (0.15 - 0.11 * t) * sz, MAT.burnt('#2b2620', 0, 0.3), { parent: g });
    return g;
  }
  function skeleton(cx, cz, yaw, sz, kind, o = {}) {
    const g = new THREE.Group(); g.position.set(cx, o.sink ? -o.sink : 0, cz); g.rotation.y = yaw; root.add(g);
    const len = 3.6 * sz, curve = new THREE.CatmullRomCurve3([V3(-len / 2, 0.22 * sz, 0), V3(-len / 6, 0.3 * sz, -0.35 * sz), V3(len / 6, 0.3 * sz, -0.3 * sz), V3(len / 2, 0.22 * sz, 0.05 * sz)]);
    const nv = Math.round(14 + 4 * sz);
    for (let k = 0; k < nv; k++) { const t = k / (nv - 1), q = curve.getPointAt(t); add(shade(new THREE.SphereGeometry((0.16 - 0.06 * Math.abs(t - 0.5)) * sz, 8, 6)), BONE, { parent: g, pos: q }); } // vertebrae
    // ribs: lying on its side, the upper ribs arching over, the lower ones pressed flat
    const nr = o.ribs ?? 8;
    for (let r = 0; r < nr; r++) {
      const t = 0.42 + 0.4 * (r / (nr - 1)), q = curve.getPointAt(t), L0 = (1.15 - 0.5 * Math.abs(r / (nr - 1) - 0.4)) * sz;
      if (o.broken && rnd() < 0.3) continue;
      tube([[q.x, q.y, q.z], [q.x - 0.15 * sz, q.y + 0.55 * L0, q.z + 0.45 * L0], [q.x - 0.3 * sz, q.y + 0.3 * L0, q.z + 1.05 * L0], [q.x - 0.35 * sz, 0.06, q.z + 1.35 * L0]], () => 0.055 * sz, BONE, { parent: g, caps: false, seg: 16, radial: 5 });
      tube([[q.x, q.y * 0.6, q.z], [q.x - 0.2 * sz, 0.07, q.z - 0.8 * L0], [q.x - 0.4 * sz, 0.05, q.z - 1.15 * L0]], () => 0.05 * sz, BONE, { parent: g, caps: false, seg: 10, radial: 5 });
    }
    // pelvis and shoulder blade
    const pv = new THREE.SphereGeometry(0.42 * sz, 12, 8); pv.scale(1, 0.4, 1.3); shade(pv); add(pv, BONE, { parent: g, pos: V3(-len / 2 + 0.2 * sz, 0.2 * sz, 0) });
    const sb = new THREE.SphereGeometry(0.4 * sz, 10, 6); sb.scale(1.3, 0.2, 0.8); shade(sb); add(sb, BONE, { parent: g, pos: V3(len * 0.25, 0.3 * sz, 0.6 * sz), rot: [0, 0.4, 0] });
    // legs: long bones with knobbed ends, splayed out to one side
    const legs = o.legs ?? [[-len / 2 + 0.25 * sz, 0.35], [-len / 2 + 0.55 * sz, 0.6], [len * 0.26, 0.15], [len * 0.33, 0.45]];
    for (const [lx, a] of legs) { // upper bone down and back, the lower bone folded forward a little
      const x1 = lx - Math.sin(a) * 1.1 * sz, z1 = -0.35 * sz - Math.cos(a) * 1.2 * sz;
      tube([[lx, 0.15 * sz, -0.25 * sz], [x1, 0.1 * sz, z1]], () => 0.085 * sz, BONE, { parent: g });
      tube([[x1, 0.1 * sz, z1], [x1 + R(-0.3, 0.4) * sz, 0.07 * sz, z1 - 1.1 * sz]], () => 0.065 * sz, BONE, { parent: g });
    }
    const q = curve.getPointAt(1);
    const sk = skull(0, 0, 0, R(-0.5, 0.4), sz * 0.85, kind);
    g.add(sk); sk.position.set(q.x + 0.55 * sz, 0, q.z + 0.15 * sz);
    return g;
  }
  const kindOf = (k) => (k === 0 ? 'small' : k === 1 ? 'deer' : 'bison');
  const sizeOf = (k) => [0.42, 0.75, 1.05][k];

  // ============================================================ STUMPS
  const fam = (BIOMES[BIO] || BIOMES.jungle).tree;
  function stumpTrunk(cx, cz, o) { // a trunk cut by fire: a stake of charred wood, split and splintered at the top
    const r = o.r, h = o.h, seg = 14, hs = 10;
    const g = new THREE.CylinderGeometry(r * 0.82, r, h, seg, hs, false); g.translate(0, h / 2, 0);
    const p = g.attributes.position;
    const tops = Array.from({ length: seg + 1 }, (_, k) => (0.55 + 0.45 * Math.abs(noise3(k * 0.9, 0, 0, SEED + 11))) * (k % 5 === 0 ? 1 : R(0.6, 1)));
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x), k = Math.round(((a + Math.PI) / (Math.PI * 2)) * seg), f = y / h;
      if (y > h * 0.4) { y = h * 0.4 + (y - h * 0.4) * tops[k % seg]; }
      const flare = 1 + (o.flare ?? 0.35) * Math.max(0, 1 - f * 4) ** 2;
      const ridge = 1 + 0.08 * Math.sin(a * (o.ridges ?? 9));
      x *= flare * ridge; z *= flare * ridge;
      p.setXYZ(i, x + 0.06 * noise3(x * 4, y * 2, z * 4, SEED), y, z + 0.06 * noise3(x * 4, y * 2, z * 4, SEED + 1));
    }
    g.computeVertexNormals(); shade(g, { dh: h, y0: 0 });
    add(g, o.mat, { pos: V3(cx, 0, cz), rot: [o.lean ? R(-0.12, 0.12) : 0, R(0, 6.28), o.lean ? R(-0.12, 0.12) : 0] });
    // the split top: a few long splinters standing up
    for (let q = 0; q < (o.splinters ?? 3); q++) { const an = R(0, 6.28), sx = cx + Math.cos(an) * r * 0.5, sz = cz + Math.sin(an) * r * 0.5; tube([[sx, h * 0.5, sz], [sx + Math.cos(an) * 0.1, h * R(0.8, 1.15), sz + Math.sin(an) * 0.1]], (t) => (1 - t) * r * 0.28 + 0.02, o.splMat || o.mat, { caps: false, seg: 6, radial: 5 }); }
    // roots flaring out at the foot
    for (let q = 0; q < (o.roots ?? 4); q++) { const an = (q / (o.roots ?? 4)) * 6.28 + R(-0.3, 0.3); tube([[cx, 0.25 * h * 0.3, cz], [cx + Math.cos(an) * r * 1.4, 0.12, cz + Math.sin(an) * r * 1.4], [cx + Math.cos(an) * r * 2.2, 0.02, cz + Math.sin(an) * r * 2.2]], (t) => (1 - t * 0.8) * r * 0.35, o.mat, { caps: false, seg: 10, radial: 6 }); }
  }
  function ashRing(cx, cz, r) { // the ash it fell into: a pale grey heap at the foot
    mound(r, r * 0.85, 0.12, MAT.concrete('#4f4a45'), cx, cz, { pow: 1.6, cast: false });
  }
  function fallenLog(cx, cz, mat, o = {}) {
    const len = o.len ?? 6.2, r = o.r ?? 0.55, yaw = R(-0.5, 0.5);
    const g = new THREE.CylinderGeometry(r * 0.85, r, len, 14, 12); g.rotateZ(Math.PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); if (Math.abs(x) > len / 2 - 0.4) { p.setY(i, p.getY(i) * R(0.6, 1)); p.setX(i, x + R(-0.3, 0.3)); } }
    g.computeVertexNormals(); crumple(g, 0.05); shade(g, { dh: r * 2, y0: 0 }); add(g, mat, { pos: V3(cx, r * 0.85, cz), rot: [0, yaw, 0] });
    for (let q = 0; q < 2; q++) { const t = R(-0.3, 0.3) * len, an = yaw; tube([[cx + Math.cos(an) * t, r * 1.2, cz - Math.sin(an) * t], [cx + Math.cos(an) * t + R(-0.4, 0.4), r * 1.2 + R(0.4, 0.8), cz - Math.sin(an) * t + R(0.3, 0.7)]], (u) => (1 - u) * 0.18 + 0.03, mat, { caps: false, seg: 5, radial: 5 }); }
  }
  // the kinds of tree, as their burnt stumps
  function stumpOf(p, look) {
    const char = MAT.char(), ashW = MAT.ashwood();
    const big = { 1: 1, 2: 0.85, 3: 1.15 }[p] || 1;
    if (look === 'b') { // shattered snags: tall, bark burnt off, pale grey, a long splinter crown
      const tall = { temperate: 5.2, conifer: 6.2, palm: 5.6, savanna: 3.6, alien: 4.6 }[fam] * big * R(0.8, 1.15);
      const r = { temperate: 0.62, conifer: 0.5, palm: 0.42, savanna: 1.0, alien: 0.5 }[fam] * big;
      stumpTrunk(0, 0, { r, h: tall, mat: fam === 'alien' ? MAT.ashwood('#7c7086') : ashW, splMat: ashW, splinters: 5, roots: fam === 'palm' ? 0 : 3, flare: fam === 'savanna' ? 0.6 : 0.3, ridges: fam === 'palm' ? 18 : 9, lean: true });
      // the dark charred base, burnt deepest where the fire sat
      stumpTrunk(0, 0, { r: r * 1.03, h: tall * 0.28, mat: char, splinters: 0, roots: 0, flare: 0.35 });
      for (let q = 0; q < 3; q++) { const an = R(0, 6.28), d = R(0.9, 1.6); tube([[Math.cos(an) * d, 0.08, Math.sin(an) * d], [Math.cos(an) * (d + R(0.5, 1.0)), 0.08, Math.sin(an) * (d + R(0.4, 0.9))]], (t) => 0.1 * (1 - t) + 0.03, ashW, { caps: false, seg: 4, radial: 4 }); }
      ashRing(0, 0, r * 1.9);
      return;
    }
    const h = { temperate: 2.1, conifer: 2.5, palm: 2.6, savanna: 1.6, alien: 2.2 }[fam] * big * R(0.8, 1.2);
    const r = { temperate: 0.62, conifer: 0.5, palm: 0.42, savanna: 1.0, alien: 0.5 }[fam] * big;
    const mat = fam === 'alien' ? MAT.char('#241b2c') : char;
    stumpTrunk(0, 0, { r, h, mat, splinters: fam === 'palm' ? 6 : 3, roots: fam === 'palm' ? 0 : 4, flare: fam === 'savanna' ? 0.7 : 0.4, ridges: fam === 'palm' ? 18 : fam === 'alien' ? 5 : 9 });
    if (fam === 'palm') for (let q = 0; q < 4; q++) { const an = R(0, 6.28); tube([[Math.cos(an) * 0.3, h * 0.9, Math.sin(an) * 0.3], [Math.cos(an) * 1.4, h * 0.6, Math.sin(an) * 1.4], [Math.cos(an) * 2.2, 0.05, Math.sin(an) * 2.2]], (t) => 0.06 * (1 - t) + 0.02, char, { caps: false, seg: 8, radial: 4 }); } // (dead fronds hanging)
    if (fam === 'alien') for (let q = 0; q < 3; q++) { const y = h * (0.25 + 0.2 * q); const g = new THREE.TorusGeometry(r * 1.05, 0.08, 6, 18); g.rotateX(Math.PI / 2); shade(g); add(g, mat, { pos: V3(0, y, 0) }); }
    ashRing(0, 0, r * 1.8);
    if (look === 'c' && G >= 2) { // regrowth: suckers from the roots, then a leafy crown of shoots round the stump
      const B = BIOMES[BIO] || BIOMES.jungle, lv = MAT.plant(B.grass[0]), lv2 = MAT.plant(B.grass[1]);
      const n = G === 2 ? 5 : 11, tallS = G === 2 ? 0.7 : 1.4;
      for (let q = 0; q < n; q++) {
        const an = (q / n) * 6.28 + R(-0.3, 0.3), d = r * R(1.1, 1.8), x = Math.cos(an) * d, z = Math.sin(an) * d, ht = tallS * R(0.6, 1.2);
        const stemM = MAT.plant(fam === 'alien' ? '#5a3e88' : '#5a6a2a');
        tube([[x, 0, z], [x + Math.cos(an) * 0.2, ht, z + Math.sin(an) * 0.2]], () => 0.04, stemM, { caps: false, seg: 4, radial: 4 });
        const nl = fam === 'conifer' ? 0 : G === 2 ? 2 : 4;
        for (let l = 0; l < nl; l++) { const la = an + R(-1.4, 1.4), ly = ht * R(0.5, 1); const leaf = new THREE.SphereGeometry(1, 8, 6); leaf.scale(0.42 * (G === 3 ? 1.2 : 0.8), 0.06, 0.2 * (G === 3 ? 1.2 : 0.8)); const m = add(leaf, l % 2 ? lv : lv2, { pos: V3(x + Math.cos(la) * 0.3, ly, z + Math.sin(la) * 0.3), rot: [R(-0.4, 0.4), -la, R(-0.3, 0.3)] }); }
        if (fam === 'conifer') { const c = new THREE.ConeGeometry(0.28 * (G === 3 ? 1.5 : 1), ht, 7); c.translate(0, ht / 2, 0); add(c, MAT.plant('#3f5f3a'), { pos: V3(x, 0, z) }); }
        if (fam === 'palm' && G === 3) for (let l = 0; l < 3; l++) { const la = R(0, 6.28); tube([[x, ht * 0.6, z], [x + Math.cos(la) * 0.9, ht * 0.9, z + Math.sin(la) * 0.9], [x + Math.cos(la) * 1.4, ht * 0.5, z + Math.sin(la) * 1.4]], () => 0.09, lv, { caps: false, seg: 6, radial: 3 }); }
      }
      if (G === 3 && B.flowers.length) for (let q = 0; q < 3; q++) { const an = R(0, 6.28), d = r * R(1.6, 2.4); add(new THREE.SphereGeometry(0.15, 8, 6), MAT.plant(B.flowers[q % B.flowers.length], 0.6), { pos: V3(Math.cos(an) * d, 0.35, Math.sin(an) * d) }); }
    }
  }

  // ============================================================ HEALING GROUND
  const HB = BIOMES[BIO] || BIOMES.jungle;
  function blades(cx, cz, n, h, cols, o = {}) { // a tuft of grass blades fanning out from one root
    for (let q = 0; q < n; q++) {
      const an = R(0, 6.28), lean = R(0.15, 0.6) * (o.lean ?? 1), ht = h * R(0.6, 1.1);
      const x0 = cx + R(-0.12, 0.12) * (o.spread ?? 1), z0 = cz + R(-0.12, 0.12) * (o.spread ?? 1);
      const pts = [[x0, 0, z0], [x0 + Math.cos(an) * lean * ht * 0.4, ht * 0.6, z0 + Math.sin(an) * lean * ht * 0.4], [x0 + Math.cos(an) * lean * ht, ht * (1 - lean * 0.3), z0 + Math.sin(an) * lean * ht]];
      tube(pts, (t) => (o.w ?? 0.07) * (1 - t * 0.85), MAT.plant(cols[q % cols.length]), { caps: false, seg: 6, radial: 3 });
    }
  }
  function flowerHead(x, y, z, col, s = 1) {
    for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28; const pet = new THREE.SphereGeometry(1, 6, 4); pet.scale(0.13 * s, 0.03 * s, 0.08 * s); add(pet, MAT.plant(col, 0.6), { pos: V3(x + Math.cos(a) * 0.1 * s, y, z + Math.sin(a) * 0.1 * s), rot: [0, -a, 0] }); }
    add(new THREE.SphereGeometry(0.05 * s, 6, 4), MAT.plant('#f2c94a', 0.6), { pos: V3(x, y + 0.02, z) });
  }
  function moss(cx, cz, r, cols, k = 30) { // a cushion of moss: many small lumps
    for (let q = 0; q < k; q++) { const an = R(0, 6.28), d = r * Math.sqrt(rnd()); lump(R(0.06, 0.13) * (1.2 - d / r * 0.5) * (r > 0.6 ? 1.3 : 1), MAT.plant(cols[q % cols.length], 0.95), cx + Math.cos(an) * d, 0.02, cz + Math.sin(an) * d * 0.85, { flat: 0.7, detail: 1 }); }
  }
  function seedHeads(cx, cz, n, h, col) { for (let q = 0; q < n; q++) { const an = R(0, 6.28), l = R(0.1, 0.35), ht = h * R(0.8, 1.2), x = cx + Math.cos(an) * l, z = cz + Math.sin(an) * l; tube([[cx, 0, cz], [x, ht, z]], () => 0.018, MAT.plant('#9a8a50'), { caps: false, seg: 3, radial: 3 }); const sh = new THREE.SphereGeometry(1, 6, 4); sh.scale(0.05, 0.14, 0.05); add(sh, MAT.plant(col, 0.8), { pos: V3(x, ht, z) }); } }
  function tuftOf(kind, n) {
    const f = HB.form;
    if (kind === 'flower') {
      if (f === 'alien') { for (let q = 0; q < 4; q++) { const x = R(-0.5, 0.5), z = R(-0.5, 0.5), ht = R(0.5, 1.0); tube([[x, 0, z], [x + R(-0.15, 0.15), ht, z + R(-0.15, 0.15)]], () => 0.035, MAT.plant(HB.grass[1]), { caps: false, seg: 4, radial: 3 }); add(new THREE.SphereGeometry(0.13, 8, 6), MAT.glowPlant(HB.flowers[q % HB.flowers.length], 0.2), { pos: V3(x, ht, z) }); } return; }
      blades(0, 0, 5, 0.45, HB.grass, { w: 0.05 });
      for (let q = 0; q < 3 + (n % 2); q++) { const x = R(-0.45, 0.45), z = R(-0.45, 0.45), ht = R(0.2, 0.4); tube([[x * 0.3, 0, z * 0.3], [x, ht, z]], () => 0.025, MAT.plant('#4f6a2a'), { caps: false, seg: 4, radial: 3 }); flowerHead(x, ht, z, HB.flowers[(n + q) % HB.flowers.length], 1.3); }
      return;
    }
    // tufts
    if (f === 'snow') { // a lump of drifted snow, frosted grass tips through it
      mound(R(0.6, 0.9), R(0.45, 0.7), R(0.18, 0.3), MAT.snow(), 0, 0, { pow: 0.6 });
      blades(0, 0, 6, 0.6, [HB.tuss, '#a8a77a', '#d8dcd0'], { w: 0.04 });
      return;
    }
    if (f === 'sand') { // a little drift of sand and a dry tussock
      mound(R(0.8, 1.1), R(0.5, 0.7), R(0.12, 0.2), MAT.sand(HB.sand), R(-0.2, 0.2), 0.1, { pow: 0.7, cast: false });
      blades(0, 0, 9, 0.75, HB.grass, { w: 0.05, lean: 1.3 });
      return;
    }
    if (f === 'moss') { moss(0, 0, 0.5, HB.grass, 22); blades(0.1, 0, 3, 0.35, ['#6a7448'], { w: 0.035 }); return; }
    if (f === 'alien') { for (let q = 0; q < 7; q++) { const an = R(0, 6.28), ht = R(0.5, 0.9); tube([[0, 0, 0], [Math.cos(an) * 0.3, ht * 0.7, Math.sin(an) * 0.3], [Math.cos(an) * 0.55, ht * 0.8, Math.sin(an) * 0.55], [Math.cos(an) * 0.6, ht * 0.65, Math.sin(an) * 0.6]], (t) => 0.06 * (1 - t * 0.7), MAT.plant(HB.grass[q % 3]), { caps: false, seg: 10, radial: 4 }); } return; }
    blades(0, 0, f === 'dry' ? 14 : 10, f === 'dry' ? 0.85 : 0.7, HB.grass, { w: f === 'dry' ? 0.04 : 0.06, lean: f === 'dry' ? 1.2 : 1 }); if (f === 'dry' && n % 2) seedHeads(0, 0, 3, 0.9, '#c9b070');
  }
  function clumpOf(n, g) { // pioneer clumps: a cushion that grows over three stages
    const f = HB.form, s = [0, 0.45, 0.75, 1][g];
    if (f === 'snow') {
      mound(1.5 * s + 0.3, 1.1 * s + 0.25, 0.5 * s + 0.1, MAT.snow(), 0, 0, { pow: 0.55 });
      if (g >= 2) blades(R(-0.3, 0.3), R(-0.2, 0.2), 6 + 4 * g, 0.7 + 0.3 * g, [HB.tuss, '#9c9a68', '#c4c6b0'], { w: 0.05, spread: 2 });
      if (g === 3) blades(0.8, 0.4, 6, 0.8, [HB.tuss, '#c4c6b0'], { w: 0.05 });
      return;
    }
    if (f === 'sand') {
      mound(1.7 * s + 0.3, 1.0 * s + 0.2, 0.32 * s + 0.05, MAT.sand(HB.sand), 0, 0, { pow: 0.7, cast: false });
      blades(0, 0, 6 + 6 * g, 0.5 + 0.35 * g, HB.grass, { w: 0.05, lean: 1.3, spread: 1.5 });
      if (g === 3) for (let q = 0; q < 3; q++) { const x = R(-0.8, 0.8), z = R(-0.6, 0.6); flowerHead(x, 0.25, z, HB.flowers[0], 1.4); }
      return;
    }
    const cols = HB.grass;
    if (f === 'alien') {
      for (let q = 0; q < 2 + 3 * g; q++) { const x = R(-1, 1) * s, z = R(-0.8, 0.8) * s, ht = R(0.4, 1.1) * (0.5 + 0.5 * s); tube([[x, 0, z], [x, ht, z]], () => 0.07, MAT.plant(cols[0]), { caps: false, seg: 3, radial: 5 }); const cap = new THREE.SphereGeometry(R(0.25, 0.42) * (0.6 + 0.5 * s), 12, 8, 0, 6.28, 0, Math.PI / 2); cap.scale(1, 0.55, 1); add(cap, q % 3 ? MAT.plant(cols[1], 0.5) : MAT.glowPlant(HB.flowers[0], 0.15), { pos: V3(x, ht - 0.05, z) }); }
      for (let q = 0; q < 3 * g; q++) lump(R(0.12, 0.25), MAT.plant(cols[2], 0.9), R(-1.2, 1.2) * s, 0.03, R(-1, 1) * s, { flat: 0.4 });
      return;
    }
    // green, dry, moss
    if (f === 'dry') { // tussocks of dry grass, seed heads, a few yellow flowers when grown
      const nt = g === 1 ? 1 : g === 2 ? 2 : 3;
      for (let q = 0; q < nt; q++) { const x = q ? R(-0.9, 0.9) : 0, z = q ? R(-0.6, 0.6) : 0; blades(x, z, 10 + 6 * g, 0.5 + 0.3 * g, cols, { w: 0.04, lean: 1.2, spread: 1.5 }); if (g >= 2) seedHeads(x, z, 2 + g, 0.7 + 0.25 * g, '#d2b878'); }
      if (g === 3) for (let q = 0; q < 3; q++) flowerHead(R(-1, 1), 0.2, R(-0.7, 0.7), HB.flowers[q % HB.flowers.length], 1.3);
      return;
    }
    if (f === 'moss') { lump(0.35 + 0.2 * s, MAT.burnt('#3a3634', 0, 0.2), 0.2, 0.05, -0.1, { flat: 0.6 }); moss(0, 0, 0.5 + 0.9 * s, cols, 20 + 25 * g); if (g >= 2) for (let q = 0; q < 2 * g; q++) add(new THREE.CircleGeometry(R(0.08, 0.16), 10).rotateX(-Math.PI / 2), MAT.plant('#a9ae8e', 0.9), { pos: V3(R(-1, 1) * s, 0.12, R(-0.7, 0.7) * s), cast: false }); if (g === 3) blades(-0.4, 0.3, 6, 0.6, ['#6f7448', '#5a6040'], { w: 0.04 }); return; }
    moss(0, 0, 0.45 + 0.8 * s, cols, 16 + 22 * g);
    blades(0, 0, 5 + 5 * g, 0.4 + 0.3 * g, cols, { w: 0.055, spread: 3 * s });
    if (g >= 2) for (let q = 0; q < (g === 3 ? 3 : 1); q++) { // a fern or clover sprig
      const x = R(-0.9, 0.9) * s, z = R(-0.7, 0.7) * s; for (let k = 0; k < 5; k++) { const an = (k / 5) * 6.28 + R(-0.2, 0.2); tube([[x, 0.05, z], [x + Math.cos(an) * 0.4, 0.3, z + Math.sin(an) * 0.4], [x + Math.cos(an) * 0.75, 0.15, z + Math.sin(an) * 0.75]], (t) => 0.09 * (1 - t * 0.6), MAT.plant(cols[1]), { caps: false, seg: 6, radial: 3 }); }
    }
    if (g === 3 && HB.flowers.length) for (let q = 0; q < 4; q++) { const x = R(-1, 1) * s, z = R(-0.8, 0.8) * s, ht = R(0.2, 0.35); tube([[x, 0, z], [x, ht, z]], () => 0.025, MAT.plant('#4f6a2a'), { caps: false, seg: 3, radial: 3 }); flowerHead(x, ht, z, HB.flowers[q % HB.flowers.length], 1.4); }
  }

  // ============================================================ build
  if (ITEM === 'scrap') {
    if (V === 'a') {
      if (PART === 'bits') bits(0, 0, 1.0); else if (PART === 'hull') hull(0, 0, 0.95); else if (PART === 'wreck') wreckHeavy(0, 0, 1.05); else if (PART === 'rubble') rubble(0, 0, 1.05); else cutFrame(0, 0, 0.95);
    } else if (V === 'b') { // a heap: an earth mound with pieces half sunk in it, bigger with more robots fallen there
      const sc = S === 1 ? 1 : S === 2 ? 1.5 : 2; // frame W 10 / 15 / 20
      if (PART === 'cut') { mound(3.2, 2.4, 0.4, MAT.earth('#3f342a'), 0, 0); cutFrame(-0.3, -0.2, 0.85); cutFrame(0.9, 1.3, 0.6); }
      else if (PART === 'rubble') { rubble(0, 0, 0.9 * sc, { nogirder: S === 1 }); if (S >= 2) rubble(1.8 * sc, 1.2 * sc, 0.55 * sc); if (S === 3) hull(-2.2 * sc, 1.6 * sc, 0.55 * sc); }
      else {
        mound(3.4 * sc, 2.5 * sc, 0.55 * sc, MAT.earth('#3c3128'), 0, 0.2 * sc);
        const spots = S === 1 ? [[0, 0, 'hull', 0.85]] : S === 2 ? [[-1.4, -0.3, 'hull', 0.9], [1.8, 0.9, 'bits', 0.9], [0.9, -1.6, 'bits', 0.6]] : [[-0.6, -0.8, 'wreck', 0.95], [2.6, 1.6, 'hull', 0.85], [-3.2, 1.6, 'hull', 0.75], [1.2, 2.4, 'bits', 0.8], [-1.8, -3.0, 'bits', 0.6], [3.4, -1.8, 'bits', 0.6]];
        for (const [x, z, kd, s2] of spots) { const f = { hull, bits, wreck: wreckHeavy }[kd]; f(x, z, s2 * (S === 3 ? 1.1 : 1)); }
        // sunk: a lip of earth pushed up round the heap
        for (let q = 0; q < 10 * S; q++) { const an = R(0, 6.28), d = R(2.4, 3.2) * sc; lump(R(0.2, 0.45), MAT.earth('#4a3c2e'), Math.cos(an) * d, 0.05, Math.sin(an) * d * 0.75, { flat: 0.5 }); }
      }
    } else { // fallen machines: the colony's own robots, dead
      const yaw = R(-0.6, 0.6);
      if (PART === 'hull') { const r = ['rob_warbot', 'rob_skirmisher', 'rob_torch'][(N - 1) % 3]; await deadRobot(r, { scale: 0.72, rx: R(-0.15, 0.15), rz: R(0.1, 0.2) * (N % 2 ? 1 : -1), ry: yaw, y: -0.15, char: 0.5 }); add(new THREE.CircleGeometry(0.9, 16).rotateX(-Math.PI / 2), MAT.burnt('#0b0a09', 0, 1), { pos: V3(R(-0.5, 0.5), 1.25, R(-0.3, 0.3)), cast: false }); bits(2.6, 1.8, 0.4, { nopaint: true }); }
      else if (PART === 'bits') { const r = ['rob_worker', 'rob_hauler', 'rob_agribot'][(N - 1) % 3]; await deadRobot(r, { scale: 0.6, rx: R(-0.25, 0.25), rz: R(0.15, 0.3), ry: yaw, y: -0.1, char: 0.55, rust: 0.15, crumple: 0.08 }); bits(2.2, 2.0, 0.45, { nopaint: true }); }
      else if (PART === 'wreck') { const r = ['rob_bulwark', 'rob_railgunner'][(N - 1) % 2]; await deadRobot(r, { scale: 0.85, rx: R(0.12, 0.22), rz: R(-0.25, -0.1), ry: yaw, y: -0.25, char: 0.45, rust: 0.2, crumple: 0.07 }); mound(4, 2.4, 0.5, MAT.earth('#3c3128'), 2.5, 0, { pow: 0.9 }); }
      else if (PART === 'rubble') rubble(0, 0, 1.0);
      else cutFrame(0, 0, 0.95);
    }
  } else if (ITEM === 'bones') {
    const sz = sizeOf(K), kind = kindOf(K), yaw = R(0, 6.28);
    if (V === 'a') skeleton(0, 0, yaw, sz, kind);
    else if (V === 'b') { // half-buried: sunk in a low drift of earth, the ribs and skull showing
      skeleton(0, 0, yaw, sz, kind, { sink: 0.12 * sz, broken: true });
      mound(2.4 * sz + 0.6, 1.8 * sz + 0.5, 0.28 * sz, MAT.earth('#5a4836'), 0.2, 0.2, { pow: 1.2 });
      for (let q = 0; q < 8; q++) { const an = R(0, 6.28), d = R(1, 2.2) * sz; lump(R(0.08, 0.2) * sz + 0.05, MAT.earth('#6a5640'), Math.cos(an) * d, 0.02, Math.sin(an) * d, { flat: 0.5 }); }
    } else { // scattered: the skull, a few ribs and long bones spread by scavengers and blasts
      const sk = skull(R(-0.6, 0.6), 0, R(-0.5, 0.5), R(0, 6.28), sz * 1.05, kind);
      for (let q = 0; q < 3 + K; q++) { const an = R(0, 6.28), d = R(1.4, 3.2) * Math.sqrt(sz), x = Math.cos(an) * d, z = Math.sin(an) * d * 0.8, a2 = R(0, 6.28), l = R(0.8, 1.6) * sz; tube([[x, 0.08 * sz, z], [x + Math.cos(a2) * l, 0.08 * sz, z + Math.sin(a2) * l]], () => 0.08 * sz, BONE); }
      for (let q = 0; q < 4; q++) { const x = R(-2, 2) * sz, z = R(-1.6, 1.6) * sz, a2 = R(0, 6.28), l = 1.0 * sz; tube([[x, 0.05, z], [x + Math.cos(a2) * l * 0.5, 0.35 * sz, z + Math.sin(a2) * l * 0.5], [x + Math.cos(a2) * l, 0.05, z + Math.sin(a2) * l]], () => 0.05 * sz, BONE, { caps: false, seg: 10, radial: 5 }); }
      for (let q = 0; q < 5; q++) add(shade(new THREE.SphereGeometry(0.15 * sz, 8, 6)), BONE, { pos: V3(R(-2.5, 2.5) * sz, 0.08, R(-2, 2) * sz) });
    }
  } else if (ITEM === 'stump') {
    if (PART === 'log') { const char = V === 'b' ? MAT.ashwood() : fam === 'alien' ? MAT.char('#241b2c') : MAT.char(); fallenLog(0, 0, char, { r: fam === 'savanna' ? 0.7 : 0.5, len: fam === 'palm' ? 4.6 : 4.0 });
      if (V === 'c' && G >= 2) { const lv = MAT.plant(HB.grass[0]); for (let q = 0; q < (G === 2 ? 4 : 9); q++) blades(R(-3, 3), R(-0.9, 0.9), 4, 0.5 + 0.25 * G, HB.grass, { w: 0.05 }); }
      ashRing(0, 0, 2.2);
    } else stumpOf(+PART, V);
  } else if (ITEM === 'heal') {
    if (PART === 'clump') clumpOf(N, G); else tuftOf(PART, N);
  }

  // shadow catcher and camera
  const sg = new THREE.PlaneGeometry(80, 80); sg.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: ITEM === 'heal' ? 0.28 : 0.42 })); sh.receiveShadow = true; root.add(sh);
  const el = 70 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  L.getScene().traverse((o) => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -W; c.right = c.top = W; c.far = 90; c.updateProjectionMatrix(); } });
  L.useCamera(cam);
}

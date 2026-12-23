// Passenger Town, the atlas's landmark (js/landmarks.js, 'town'): the district the Pathfinder built for the first passengers,
// who never came (the owner's pick, Dec 23 2026: look B). Arrival City's concrete, windows and red letters (b/city.js), neutral
// (no team colour) and long empty: moss, ivy, long grass, street trees grown big, some windows still lit after dark. The
// buildings' 57 degree view at true scale (10 units a tile). (The town of the city map is b/town.js.)
//   ?c=welcome  the avenue's north side, west block (WELCOME on its roof), 3 x 1
//   ?c=home     the same, east block with its tower (HOME on its roof), 3 x 1
//   ?c=flats    a low L of flats south of the avenue, 2 x 2
//   ?c=school   the school, its yard and painted court, 2 x 2
//   ?c=stele    the clock stele on the square, 1 x 1
//   ?c=tram     the tram waiting at its stop, 2 x 1
//   ?c=ground   the ground, straight down, 11 x 11 tiles about the landmark's middle tile (by day: the game grades it with
//               the ground it lies on); c=ground-s the compact one's (its three rows: the avenue and the tram line)
//   ?c=shade-n  the shadows the avenue's north side throws on the ground, straight down, 13 x 13 tiles, for each time of day;
//               c=shade-s the rest's
const Q = new URLSearchParams(location.search);
const C = Q.get('c') || 'welcome', PI = Math.PI;
const SIZES = { welcome: 1024, home: 1024, flats: 768, school: 768, stele: 512, tram: 768, ground: 2048, 'ground-s': 2048, 'shade-n': 1024, 'shade-s': 1024 };
const FRAMES = { welcome: [15, 0.8, 0.72], home: [15, 0.8, 0.78], flats: [10, 0.7, 0.62], school: [10, 0.7, 0.62], stele: [5, 0.5, 0.7], tram: [10, 0.8, 0.6] };
const SEEDS = { welcome: 817, home: 778, flats: 791, school: 804, stele: 791, tram: 778, ground: 32, 'ground-s': 32, 'shade-n': 32, 'shade-s': 32 };
export const config = { pad: false, size: SIZES[C] };
const SQ = 0.839; // (a sprite's depth on the ground, seen at 57 degrees: the shadows start where the sprite's walls do)
const FLAT = /^(ground|shade)/.test(C);
// The sun of the morning and the evening stands low (lib.js): on the ground its shadows are kept to 0.85 of a building's height, so none runs off the picture.
const LOW = { morning: [14, 17.4, -5], evening: [-14, 17, -4] };

let L, THREE, M, box, cyl, mesh, group, R, RR, pick, NIGHT, root;
export default function (lib) {
  L = lib; ({ THREE, M, box, cyl, mesh, group } = L); root = L.getRoot();
  NIGHT = L.TOD === 'night' || L.TOD === 'evening';
  L.seed(SEEDS[C]);
  R = L.rnd; RR = (a, b) => a + (b - a) * R(); pick = (a) => a[Math.floor(R() * a.length)];
  const wide = FLAT ? 76 : 28;
  L.getScene().traverse((o) => {
    if (!o.isDirectionalLight || !o.castShadow) return;
    if (FLAT && LOW[L.TOD]) o.position.set(...LOW[L.TOD]);
    o.position.multiplyScalar(5);
    const c = o.shadow.camera; c.left = -wide; c.right = wide; c.top = wide; c.bottom = -wide; c.near = 1; c.far = 260; c.updateProjectionMatrix();
    o.shadow.bias = -0.0008; o.shadow.normalBias = 0.05;
  });
  mats();
  if (FLAT) { flat(); return; }
  L.frameCompoundOpts({ half: FRAMES[C][0], width: FRAMES[C][1], cy: FRAMES[C][2] });
  PIECES[C]();
  flush();
  if (L.TOD === 'night') L.pointLight('#8fa6ff', 3, 0, 24, 16, 46);
}

// ------------------------------------------------------------------ materials
let K, leafC;
const nc = { dirt: 0, cast: false };
function mats() {
  K = {
    conc: M.rough('#b9b4a6'), concD: M.rough('#9f9a8d'), concL: M.rough('#cbc6b8'), roof: M.plain('#5d5f5c', 0.95, 0), roofD: M.plain('#4a4c4e', 0.8, 0.2),
    paving: M.rough('#bcb6a4'), kerb: M.rough('#c9c4b6'), asphalt: M.plain('#47494a', 0.95, 0), line: M.plain('#c9c5b4', 0.8, 0),
    steel: M.steel, dark: M.dark, white: M.paint('#d9d6cb', { rivets: false, rough: 0.6 }), pale: M.plain('#ddd6c2', 0.7, 0),
    trunk: M.plain('#5b4a38', 0.9, 0), wood: M.wood, solar: M.plain('#26323d', 0.35, 0.4), red: M.paint('#96483a', { rivets: false, rough: 0.7 }),
    yellow: M.paint('#c9a04a', { rivets: false, rough: 0.7 }), teal: M.paint('#4f8483', { rivets: false, rough: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#a8c4c6', roughness: 0.2, transparent: true, opacity: 0.45, clearcoat: 0.5, envMapIntensity: 1.1 }),
    water: new THREE.MeshPhysicalMaterial({ color: '#3c5f4c', roughness: 0.12, metalness: 0.1, clearcoat: 0.7, envMapIntensity: 0.9 }),
    off: M.plain('#2a2c30', 0.5, 0.2),
  };
  leafC = ['#4d7a34', '#5b8a3c', '#416c2f', '#6b9444', '#567f38', '#7a9a48'];
}
/** A light: on in the evening and at night, off (dark, or `off`) by day. */
const E = (hex, k, off) => (NIGHT ? M.emit(hex, k) : off || K.off);
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w)); c.height = Math.max(4, Math.round(h)); return c; };
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
// value noise, 0..1, a few octaves
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
const fbm = (x, y) => (vn(x, y) * 0.5 + vn(x * 2.1 + 9, y * 2.1 + 3) * 0.28 + vn(x * 4.3 + 5, y * 4.3 + 7) * 0.15 + vn(x * 9 + 1, y * 9) * 0.07);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ growing things (instanced)
const IN = { blob: [], tuft: [] };
const _m = () => new THREE.Matrix4();
function blob(x, y, z, sx, sy, sz, col) { IN.blob.push([x, y, z, sx, sy, sz, R() * 6.3, col]); }
function tuft(x, y, z, s, col) { IN.tuft.push([x, y, z, s * RR(0.8, 1.3), s * RR(0.7, 1.3), s, R() * 6.3, col]); }
function flush(parent) {
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  const lm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }); lm.envMapIntensity = 0.3;
  const tm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }); tm.envMapIntensity = 0.3;
  const tg = new THREE.BufferGeometry(), pos = [], nor = [];
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3, ca = Math.cos(a), sa = Math.sin(a), l = 0.25 + 0.1 * (k % 3), h = 0.8 + 0.25 * ((k * 7) % 3) / 2; const A = [-sa * 0.09, 0, ca * 0.09], B = [sa * 0.09, 0, -ca * 0.09], T = [ca * l, h, sa * l]; pos.push(...A, ...B, ...T, ...B, ...A, ...T); for (let j = 0; j < 6; j++) nor.push(ca * 0.3, 0.95, sa * 0.3); } // (both sides, each lit from above)
  tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  for (const [list, g, m] of [[IN.blob, new THREE.IcosahedronGeometry(1, 0), lm], [IN.tuft, tg, tm]]) {
    if (!list.length) continue;
    const I = new THREE.InstancedMesh(g, m, list.length); I.castShadow = true; I.receiveShadow = true;
    list.forEach(([x, y, z, sx, sy, sz, a, col], n) => { q.setFromEuler(e.set(list === IN.blob ? Math.sin(a * 3) * 0.6 : 0, a, 0)); I.setMatrixAt(n, _m().compose(P.set(x, y, z), q, S.set(sx, sy, sz))); I.setColorAt(n, c.set(col)); });
    I.frustumCulled = false; (parent || root).add(I); list.length = 0;
  }
}
const mixC = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
const leaf = (dry = 0) => mixC(pick(leafC), pick(['#8a8a4a', '#9a8a48']), R() * (0.2 + dry));
/** A grown tree: a trunk and a crown of leafy lobes. s 1: about 4.5 units tall. */
function tree(x, y, z, s = 1, o = {}) {
  const base = o.col || leaf(0.1), h = (o.h || 2.2) * s;
  cyl(0.16 * s, h, K.trunk, x, y, z, { seg: 7, dirt: 0.2, rTop: 0.1 * s });
  const n = o.n || 6;
  for (let k = 0; k < n; k++) {
    const a = k / n * 6.3 + R(), r = k ? RR(0.5, 0.95) * s : 0, lx = x + Math.cos(a) * r, lz = z + Math.sin(a) * r, ly = y + h + RR(0, 0.9) * s + (k ? 0 : 0.7 * s), lr = RR(0.7, 1.05) * s;
    blob(lx, ly, lz, lr * 0.82, lr * 0.7, lr * 0.82, mixC(base, '#2c4a20', 0.45));
    const m = Math.round(26 * (o.d || 1));
    for (let j = 0; j < m; j++) { const u = R() * 2 - 0.75, t = R() * 6.3, q = Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2)), b = RR(0.16, 0.32) * Math.sqrt(s); blob(lx + Math.cos(t) * q * lr, ly + Math.min(1, u) * lr * 0.85, lz + Math.sin(t) * q * lr, b, b * 0.7, b, mixC(base, u > 0.2 ? '#9cbf5a' : '#3a5a28', R() * 0.45)); }
  }
}
function shrub(x, y, z, s = 0.6, col) { const base = col || leaf(0.1); for (let j = 0; j < 12; j++) { const a = R() * 6.3, r = R() * s, b = RR(0.18, 0.36) * s + 0.08; blob(x + Math.cos(a) * r, y + RR(0.1, 0.7) * s, z + Math.sin(a) * r, b, b * 0.8, b, mixC(base, '#a0bf60', R() * 0.4)); } }
/** Ivy on a wall: from (x, y0, z), along (ux, uz), out along (nx, nz), w wide, up to h tall; or hanging down from y0 (hang). */
function ivy(x, y0, z, ux, uz, nx, nz, w, h, o = {}) {
  const sd = R() * 90, n = Math.round(w * h * (o.d || 8)), base = o.col || leaf(0);
  for (let k = 0; k < n; k++) {
    const u = R(), edge = Math.sin(u * PI) ** 0.5, top = h * edge * (0.35 + 0.95 * vn(u * w * 0.8 + sd, 3)), v = R() ** 1.15 * h;
    if (v > top || vn(u * w * 1.1 + sd, v * 0.9) < 0.16 + 0.26 * (v / h)) continue;
    const b = RR(0.13, 0.27) * (o.s || 1), y = o.hang ? y0 - v : y0 + v, p = (u - 0.5) * w;
    blob(x + ux * p + nx * 0.1, y, z + uz * p + nz * 0.1, b * (Math.abs(nx) > 0.5 ? 0.55 : 1), b, b * (Math.abs(nz) > 0.5 ? 0.55 : 1), mixC(base, pick(['#8fae52', '#2f5224', '#6f9040']), R() * 0.6));
  }
}
/** Long grass over a rect (clumped), flowers here and there. */
function meadow(x0, x1, z0, z1, y, d = 3, o = {}) {
  const n = Math.round((x1 - x0) * (z1 - z0) * d), sd = R() * 50;
  for (let k = 0; k < n; k++) {
    const x = RR(x0, x1), z = RR(z0, z1), v = fbm(x * 0.35 + sd, z * 0.35);
    if (o.skip && o.skip(x, z)) continue;
    if (v < (o.t ?? 0.36)) continue;
    const s = (0.35 + v * 0.8) * (o.s || 1);
    tuft(x, y, z, s, mixC(pick(['#6f8f3c', '#7f9a44', '#5d8236', '#93a050']), '#b3a75e', R() * (o.dry ?? 0.45)));
    if (R() < 0.035) blob(x, y + s * 0.85, z, 0.13, 0.1, 0.13, pick(['#e8e2d0', '#d9b84a', '#c8667a', '#8a6ac0', '#e8e2d0']));
  }
}

// ------------------------------------------------------------------ the panel blocks (as b/city.js, weathered)
const FH = 2.7;
/** A face of prefab panels, a window in each; o.lit the share of windows lit after dark; o.moss how green (0..1). */
function facade(w, h, x, y, z, ry, floors, o = {}) {
  const ppu = 40, cw = Math.min(2048, Math.round(w * ppu)), ch = Math.round(h * ppu), cols = Math.max(1, Math.round(w / (o.pitch || 1.5)));
  const base = cv(cw, ch), emit = cv(cw, ch), g = base.getContext('2d'), e = emit.getContext('2d'), sd = R() * 100;
  g.fillStyle = '#b1ac9e'; g.fillRect(0, 0, cw, ch); e.fillStyle = '#000'; e.fillRect(0, 0, cw, ch);
  const fh = ch / floors, pw = cw / cols, stair = o.stairs || [], f0 = o.floor0 || 0, lit = o.lit ?? 0.12, moss = o.moss ?? 0.6;
  if (o.mural) mural(g, cw, ch);
  else for (let f = 0; f < floors; f++) {
    const y0 = (floors - 1 - f) * fh, ground = f + f0 === 0 && o.shops;
    for (let c = 0; c < cols; c++) {
      const x0 = c * pw, isStair = stair.includes(c), v = RR(-13, 13) + (o.tone || 0);
      if (o.tint && o.tint(f, c)) g.fillStyle = o.tint(f, c); else g.fillStyle = `rgb(${182 + v},${177 + v},${163 + v})`;
      g.fillRect(x0 + 1, y0 + 1, pw - 2, fh - 2);
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '80,72,60' : '255,250,240'},${RR(0.03, 0.08)})`; g.fillRect(x0 + R() * pw, y0 + R() * fh, RR(4, 16), RR(4, 14)); }
      g.fillStyle = 'rgba(60,55,44,0.2)'; g.fillRect(x0, y0 + fh * 0.7, pw, fh * 0.3);
      let wx, wy, ww, wh;
      if (isStair) { wx = x0 + pw * 0.38; ww = pw * 0.24; wy = y0 + fh * 0.1; wh = fh * 0.8; }
      else if (ground) { wx = x0 + pw * 0.08; ww = pw * 0.84; wy = y0 + fh * 0.12; wh = fh * 0.74; }
      else if (o.big) { wx = x0 + pw * 0.14; ww = pw * 0.72; wy = y0 + fh * 0.16; wh = fh * 0.6; }
      else if (o.ribbon) { wx = x0 + pw * 0.05; ww = pw * 0.9; wy = y0 + fh * 0.2; wh = fh * 0.55; }
      else { wx = x0 + pw * 0.18; ww = pw * 0.64; wy = y0 + fh * 0.22; wh = fh * 0.5; }
      g.fillStyle = '#403f3a'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gr.addColorStop(0, '#66796f'); gr.addColorStop(0.45, '#303a3e'); gr.addColorStop(1, '#232c30');
      g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      if (R() < 0.18 && !isStair && !ground) { g.fillStyle = 'rgba(190,182,160,0.55)'; g.fillRect(wx, wy, ww, wh * RR(0.25, 0.9)); } // (a blind left half down)
      if (!isStair) { g.fillStyle = 'rgba(30,26,22,0.65)'; g.fillRect(wx + ww * (ground ? 0.33 : 0.5) - 1, wy, 2, wh); if (ground) g.fillRect(wx + ww * 0.66 - 1, wy, 2, wh); }
      if (NIGHT && R() < (isStair ? Math.min(0.9, lit * 3) : ground ? lit * 1.6 : lit)) {
        e.fillStyle = isStair ? '#fff0d4' : `rgb(255,${206 + RR(-20, 14) | 0},${138 + RR(-26, 30) | 0})`; e.fillRect(wx, wy, ww, wh);
        if (!isStair) { e.fillStyle = 'rgba(0,0,0,0.7)'; e.fillRect(wx + ww * (ground ? 0.33 : 0.5) - 1, wy, 2, wh); }
      }
      // rust and damp under the sill
      if (R() < 0.5) { const l = fh * RR(0.2, 0.7), s = g.createLinearGradient(0, wy + wh, 0, wy + wh + l); s.addColorStop(0, 'rgba(66,54,36,0.4)'); s.addColorStop(1, 'rgba(66,54,36,0)'); g.fillStyle = s; g.fillRect(wx + RR(0, ww * 0.8), wy + wh, RR(3, 8), l); }
    }
    g.fillStyle = 'rgba(40,36,30,0.55)'; g.fillRect(0, y0 + fh - 2, cw, 2);
  }
  for (let c = 1; c < cols; c++) { g.fillStyle = 'rgba(40,36,30,0.45)'; g.fillRect(c * pw - 1, 0, 2, ch); }
  // moss: up from the foot, down from the parapet, in patches
  if (moss > 0) for (let py = 0; py < ch; py += 6) for (let px = 0; px < cw; px += 6) {
    const up = 1 - (ch - py) / (6.5 * ppu), dn = 1 - py / (3.2 * ppu), n = fbm(px / 60 + sd, py / 90);
    const a = sm(0.42, 0.75, n + Math.max(0, up) * 0.38 + Math.max(0, dn) * 0.22 - (1 - moss) * 0.3);
    if (a > 0.03) { g.fillStyle = `rgba(${74 + n * 40 | 0},${88 + n * 46 | 0},${42 + n * 22 | 0},${a * 0.6})`; g.fillRect(px, py, 6, 6); }
  }
  const mat = new THREE.MeshStandardMaterial({ map: tex(base), roughness: 0.92, metalness: 0, emissive: NIGHT ? '#ffffff' : '#000000', emissiveMap: NIGHT ? tex(emit) : null, emissiveIntensity: NIGHT ? 0.95 : 0 });
  mat.envMapIntensity = 0.35; if (NIGHT) mat.userData.glow = '#ffc988';
  const m = mesh(new THREE.PlaneGeometry(w, h), mat, x, y + h / 2, z, { ry, dirt: 0, cast: false }); m.userData.pad = true; // (no lamp of its own: the windows' light is in the picture)
  return m;
}
/** The old mosaic: the ringed planet over hills, its tiles dulled and a few fallen. */
function mural(g, cw, ch) {
  const t = Math.max(6, Math.round(cw / 26)), cx = cw * 0.5, cy = ch * 0.36, r = cw * 0.26;
  for (let y = 0; y < ch; y += t) for (let x = 0; x < cw; x += t) {
    const px = x + t / 2, py = y + t / 2, dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy), ring = Math.abs((dx * 0.96 + dy * 0.28) ** 2 / (r * 1.9) ** 2 + (dy * 0.96 - dx * 0.28) ** 2 / (r * 0.42) ** 2 - 1) < 0.22;
    let col;
    if (ring && !(d < r && dy * 0.96 - dx * 0.28 < 0)) col = [214, 184, 122]; else if (d < r) col = dy < -r * 0.2 ? [92, 142, 158] : [70, 114, 136];
    else if (py > ch * 0.74 + Math.sin(px / cw * 6.3) * ch * 0.04) col = py > ch * 0.86 ? [76, 106, 66] : [98, 134, 78];
    else col = [46 + py / ch * 30, 60 + py / ch * 40, 86 + py / ch * 28];
    if (R() < 0.06) col = [150, 144, 130];
    const v = RR(-14, 14); g.fillStyle = `rgb(${col[0] + v},${col[1] + v},${col[2] + v})`; g.fillRect(x + 1, y + 1, t - 2, t - 2);
  }
}
/** A flat roof gone green: gravel and moss, grass, a sapling or two; a plain parapet (no strip, no colour). */
function roof(x0, x1, z0, z1, y, o = {}) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sd = R() * 80, W = w * 14, H = d * 14, c = cv(W, H), g = c.getContext('2d'), k = o.green ?? 0.6;
  g.fillStyle = '#6d6c64'; g.fillRect(0, 0, W, H);
  for (let py = 0; py < H; py += 4) for (let px = 0; px < W; px += 4) { const n = fbm(px / 34 + sd, py / 34), a = sm(0.62 - k * 0.32, 0.78 - k * 0.3, n + (h2(px, py) - 0.5) * 0.12); g.fillStyle = `rgb(${lerp(108 + n * 26, 82 + n * 40, a) | 0},${lerp(106 + n * 24, 96 + n * 36, a) | 0},${lerp(96 + n * 22, 52 + n * 26, a) | 0})`; g.fillRect(px, py, 4, 4); }
  const top = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.97 }); top.envMapIntensity = 0.3;
  const pl = new THREE.PlaneGeometry(w, d); pl.rotateX(-PI / 2); mesh(pl, top, cx, y + 0.05, cz, nc);
  for (const [bw, bd, bx, bz] of [[w + 0.3, 0.3, cx, z1], [w + 0.3, 0.3, cx, z0], [0.3, d, x0, cz], [0.3, d, x1, cz]]) box(bw, 0.6, bd, K.concL, bx, y, bz, { dirt: 0.35 });
  const n = w * d;
  for (let i = 0; i < n * 1.6 * k; i++) { const x = RR(x0 + 0.4, x1 - 0.4), z = RR(z0 + 0.4, z1 - 0.4), v = fbm((x - x0) * 14 / 34 + sd, (z - z0) * 14 / 34); if (v > 0.62 - k * 0.3) tuft(x, y, z, RR(0.3, 0.7), mixC(pick(['#7f9a44', '#93a050', '#6f8f3c']), '#b3a75e', R() * 0.6)); }
  for (let i = 0; i < n / 26 * k; i++) shrub(RR(x0 + 0.9, x1 - 0.9), y, RR(z0 + 0.9, z1 - 0.9), RR(0.45, 0.85));
  for (let i = 0; i < (o.trees ?? n / 75); i++) tree(RR(x0 + 1.2, x1 - 1.2), y, RR(z0 + 1.1, z1 - 1.1), RR(0.5, 0.75), { h: 1.6, n: 4 });
}
const lerp = (a, b, t) => a + (b - a) * t;
function roofKit(x0, x1, z0, z1, y, o = {}) {
  const w = x1 - x0, d = z1 - z0, along = w > d, n = o.n ?? Math.max(1, Math.round((along ? w : d) / 8));
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, hx = along ? x0 + t * w : (x0 + x1) / 2, hz = along ? (z0 + z1) / 2 - d * 0.12 : z0 + t * d;
    box(along ? 1.9 : 1.4, 1.3, along ? 1.4 : 1.9, K.concL, hx, y, hz, { dirt: 0.4 }); box(along ? 2.1 : 1.6, 0.12, along ? 1.6 : 2.1, K.roofD, hx, y + 1.3, hz, nc);
    cyl(0.18, 0.5, K.steel, hx + (along ? 1.8 : 0.4), y, hz + (along ? 0.3 : 1.9), { seg: 10, dirt: 0.3 });
  }
  if (o.solar) for (const [sx, sz, sw, sd] of o.solar) for (let k = 0; k < sd; k += 0.9) { const p = box(sw, 0.06, 0.7, K.solar, sx, y + 0.35, sz + k, nc); p.rotation.x = -0.35; }
  if (o.dishes) for (const [dx, dz] of o.dishes) { cyl(0.05, 0.6, K.steel, dx, y, dz, { seg: 6 }); const m = mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, PI * 2, 0, PI / 3), K.white, dx, y + 0.9, dz, { dirt: 0.2 }); m.rotation.x = 2.2; }
}
function mast(x, y, z, h) { cyl(0.07, h, K.steel, x, y, z, { seg: 6, dirt: 0.2 }); for (let k = 1; k < 4; k++) box(0.9 - k * 0.18, 0.05, 0.05, K.steel, x, y + h * k / 4, z, nc); box(0.24, 0.24, 0.24, M.emit('#ff3a22', 2.6), x, y + h, z, nc); }
function block(x0, x1, z0, z1, floors, o = {}) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, H = floors * FH, y = o.y || 0;
  box(w, H, d, K.conc, cx, y, cz, { dirt: 0.4, dirtH: 3 });
  const st = (n) => { const s = []; for (let k = Math.floor(n / 6); k < n; k += 6) s.push(k); return s; }, cw = Math.round(w / 1.5), cd = Math.round(d / 1.5), fo = { lit: o.lit, moss: o.moss, tone: o.tone, tint: o.tint, ribbon: o.ribbon };
  facade(w, H, cx, y, z1 + 0.012, 0, floors, { ...fo, stairs: o.noStair ? [] : st(cw), shops: o.shops, mural: o.mural });
  facade(d, H, x1 + 0.012, y, cz, PI / 2, floors, { ...fo, stairs: st(cd) }); facade(d, H, x0 - 0.012, y, cz, -PI / 2, floors, { ...fo, stairs: st(cd) });
  if (!o.noRoof) roof(x0, x1, z0, z1, y + H, o.roof || {});
  return y + H;
}
function loggias(x0, x1, z, floors, every, y0 = 0) {
  const cols = Math.round((x1 - x0) / 1.5), pw = (x1 - x0) / cols;
  for (let c = 0; c < cols - 1; c++) { if (c % every !== 1) continue; for (let f = 1; f < floors; f++) { const bx = x0 + (c + 1) * pw, y = y0 + f * FH; box(pw * 1.9, 0.14, 0.7, K.concL, bx, y, z + 0.35, { dirt: 0.2 }); box(pw * 1.9, 0.75, 0.06, K.concD, bx, y + 0.14, z + 0.68, { dirt: 0.3 }); if (R() < 0.45) { shrub(bx + RR(-0.8, 0.8), y + 0.6, z + 0.5, 0.42); ivy(bx, y + 0.8, z + 0.7, 1, 0, 0, 1, pw * 1.8, RR(0.8, 2.2), { hang: true, d: 7 }); } } }
}
function entrance(x, z, ry = 0) {
  const g = group(x, 0, z, ry);
  box(1.4, 2.0, 0.05, E('#ffe6b8', 1.5, M.plain('#2a3440', 0.3, 0.2)), 0, 0, 0.03, { parent: g, ...nc }); box(2.2, 0.16, 1.4, K.concL, 0, 2.3, 0.7, { parent: g, dirt: 0.3 });
  for (const s of [-1, 1]) box(0.12, 2.3, 0.12, K.steel, s * 0.95, 0, 1.3, { parent: g, ...nc });
}
/** Letters on a steel lattice, faded red; lit after dark (the welcome signs still come on). */
function letters(words, SW, SH, cx, y, z) {
  const y0 = y + 0.55, n = Math.max(2, Math.round(SW / 3));
  for (let k = 0; k <= n; k++) { const x = cx - SW / 2 + k * SW / n; box(0.08, SH + 0.3, 0.08, K.steel, x, y, z - 0.25, nc); const b = box(0.06, 0.06, Math.hypot(SH, 0.8), K.steel, x, y + 0.1, z - 0.6, nc); b.rotation.x = 0.33; }
  box(SW + 0.4, 0.08, 0.08, K.steel, cx, y0 + SH * 0.5, z - 0.25, nc); box(SW + 0.4, 0.1, 0.1, K.steel, cx, y0, z - 0.2, nc);
  const glyph = (ch, em) => L.canvasTex(256, (g, m) => {
    g.clearRect(0, 0, m, m); if (em) { g.fillStyle = '#000'; g.fillRect(0, 0, m, m); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 240px sans-serif';
    const sx = Math.min(1.6, (m * 0.86) / g.measureText(ch).width); g.translate(m / 2, m * 0.54); g.scale(sx, 1);
    if (em) { g.fillStyle = '#ffffff'; g.fillText(ch, 0, 0); return; }
    g.lineWidth = 16; g.strokeStyle = '#2c201c'; g.strokeText(ch, 0, 0); g.fillStyle = '#a3281c'; g.fillText(ch, 0, 0);
    g.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${R() < 0.6 ? '204,130,104' : '80,40,30'},${RR(0.06, 0.2)})`; g.fillRect(RR(-128, 128), RR(-140, 120), RR(6, 40), RR(8, 60)); }
  });
  const step = SW / words.length;
  for (let k = 0; k < words.length; k++) {
    const ch = words[k]; if (ch === ' ') continue;
    const mt = new THREE.MeshStandardMaterial({ map: glyph(ch), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.7, emissive: NIGHT ? '#ff3418' : '#000000', emissiveMap: NIGHT ? glyph(ch, true) : null, emissiveIntensity: NIGHT ? 1.5 : 0 });
    if (NIGHT) mt.userData.glow = '#ff5a3a';
    mesh(new THREE.PlaneGeometry(step * 0.92, SH), mt, cx - SW / 2 + (k + 0.5) * step, y0 + SH / 2, z, nc);
  }
}
/** The clock stele with the Ring round its top (as Arrival City's), its foot in the weeds. */
function stele(x, z, k = 1) {
  const g = group(x, 0, z, 0); g.scale.setScalar(k); const o = { parent: g };
  box(3.0, 0.5, 1.8, K.concD, 0, 0, 0, { ...o, dirt: 0.4 }); box(1.0, 6.4, 0.7, K.concL, 0, 0.5, 0, { ...o, dirt: 0.4, dirtH: 3 });
  const face = (em) => L.canvasTex(256, (c, n) => { c.fillStyle = em ? '#000' : '#1b2022'; c.fillRect(0, 0, n, n); if (!em) { c.strokeStyle = '#6a6e6a'; c.lineWidth = 8; c.strokeRect(4, 4, n - 8, n - 8); } c.strokeStyle = em ? '#fff' : '#8a7a54'; c.lineWidth = 14; c.beginPath(); c.arc(n / 2, n / 2, n * 0.34, 0, 7); c.stroke(); c.beginPath(); c.moveTo(n / 2, n * 0.28); c.lineTo(n / 2, n / 2); c.lineTo(n * 0.66, n * 0.6); c.stroke(); });
  const cm = new THREE.MeshStandardMaterial({ map: face(), roughness: 0.5, emissive: NIGHT ? '#ffffff' : '#000000', emissiveMap: NIGHT ? face(true) : null, emissiveIntensity: NIGHT ? 1.6 : 0 }); if (NIGHT) cm.userData.glow = '#ffb347';
  mesh(new THREE.PlaneGeometry(1.0, 1.0), cm, 0, 5.2, 0.37, { ...o, ...nc });
  for (const [r, t, a] of [[2.0, 0.11, 1], [2.4, 0.05, 0]]) { const rg = new THREE.TorusGeometry(r, t, 8, 64); if (a) rg.scale(1, 1, 0.45); const m = mesh(rg, a ? E('#c4e4f4', 0.8, M.paint('#bfc2bf', { rivets: false, metal: 0.5 })) : K.steel, 0, 6.4, 0, { ...o, dirt: 0 }); m.rotation.set(PI / 2 - 0.25, 0, 0.18); }
  cyl(0.35, 0.5, K.concL, 0, 6.9, 0, { ...o, seg: 20, rTop: 0.05 });
  ivy(x - 0.1 * k, 0.4, z + 0.42 * k, 1, 0, 0, 1, 1.2 * k, 3.6 * k, { d: 12 });
}
function lamp(x, z, on = true, h = 2.7, dx = 0.4, dz = 0) {
  cyl(0.06, h, K.steel, x, 0, z, { seg: 8, dirt: 0.2 }); box(Math.abs(dx) + 0.1, 0.06, Math.abs(dz) + 0.1, K.steel, x + dx / 2, h - 0.05, z + dz / 2, nc);
  box(0.36, 0.12, 0.36, on ? E('#ffe2a8', 3) : K.off, x + dx, h - 0.12, z + dz, nc);
}
/** The tram: two cars, waiting, dusty, grass round its wheels. Its middle at (x, z), along x. */
function tram(x, z) {
  for (const s of [-1, 1]) {
    const len = 6, cx = x + s * 3.1;
    box(len, 1.5, 1.7, K.white, cx, 0.35, z, { dirt: 0.45, dirtH: 1.2 }); box(len + 0.02, 0.32, 1.72, K.red, cx, 0.4, z, nc);
    box(len - 0.6, 0.55, 1.73, E('#ffe2ac', 1.1, M.plain('#2b3638', 0.3, 0.2)), cx, 0.98, z, nc); box(len - 0.2, 0.12, 1.5, M.plain('#6b6f6a', 0.8, 0.2), cx, 1.85, z, nc); box(1.6, 0.25, 0.9, M.plain('#7d807a', 0.8, 0.2), cx + s * 0.8, 1.95, z, nc);
    for (const dx of [-len / 2 + 0.9, len / 2 - 0.9]) box(0.7, 0.35, 1.4, K.dark, cx + dx, 0.05, z, nc);
    for (let k = 0; k < 30; k++) tuft(cx + RR(-3.2, 3.2), 0, z + 0.9 + RR(-0.1, 0.35), RR(0.4, 0.8), mixC('#7f9a44', '#b3a75e', R() * 0.5));
    for (let k = 0; k < 16; k++) blob(cx + RR(-2.6, 2.6), 1.95, z + RR(-0.6, 0.6), RR(0.12, 0.3), 0.08, RR(0.12, 0.25), pick(['#6f7a40', '#8a8448', '#5f7038']));
  }
  const pg = box(0.06, 1.2, 0.06, K.steel, x - 0.4, 2.0, z, nc); pg.rotation.z = 0.5;
}
function stop(x, z) {
  box(6.0, 0.2, 1.5, K.kerb, x, 0, z, { dirt: 0.3, cast: false });
  for (const dx of [-2.6, 2.6]) box(0.12, 2.3, 0.12, K.steel, x + dx, 0.2, z - 0.5, nc);
  box(5.8, 0.12, 1.6, K.white, x, 2.5, z, { dirt: 0.4 }); box(5.2, 1.7, 0.05, K.glass, x, 0.35, z - 0.55, nc); box(5.0, 0.06, 0.14, E('#fff1d0', 2.2), x, 2.42, z, nc); box(3.6, 0.1, 0.4, K.wood, x, 0.65, z - 0.2, nc);
  for (let k = 0; k < 26; k++) blob(x + RR(-2.9, 1), 2.66, z + RR(-0.7, 0.7), RR(0.15, 0.35), 0.12, RR(0.15, 0.3), leaf(0.2));
  ivy(x - 2.0, 0.2, z - 0.5, 1, 0, 0, 1, 1.8, 2.4, { d: 9 });
}
function bench(x, z, ry) { const g = group(x, 0, z, ry); box(1.4, 0.08, 0.4, K.wood, 0, 0.45, 0, { parent: g, ...nc }); box(1.4, 0.35, 0.06, K.wood, 0, 0.5, -0.2, { parent: g, ...nc }); }

// ------------------------------------------------------------------ the pieces
/** Nothing below the ground is seen. */
function floorPlane() { const g = new THREE.PlaneGeometry(200, 200); g.rotateX(-PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false })); m.userData.decal = true; m.renderOrder = -1; root.add(m); }
function pieceWelcome() {
  floorPlane(); const lit = 0.26, Z0 = -4.2, Z1 = 2.2;
  const H = block(-14, 14, Z0, Z1, 6, { shops: true, lit, moss: 0.45, roof: { green: 0.55, trees: 2 } }); loggias(-14, 14, Z1, 6, 3); for (const x of [-9, 0, 9]) entrance(x, Z1);
  roofKit(-14, 14, Z0, Z1, H, { solar: [[-8, Z0 + 1, 6, 1.8]], dishes: [[9, Z0 + 1.2]] }); mast(-12.6, H, Z0 + 1.1, 4.4);
  letters('WELCOME', 20, 4.2, 1.5, H, Z1 - 0.8);
  ivy(-12, 0, Z1, 1, 0, 0, 1, 5, 14); ivy(4.6, 0, Z1, 1, 0, 0, 1, 4.6, 8); ivy(-3, H + 0.6, Z1 + 0.2, 1, 0, 0, 1, 5, 5, { hang: true });
  meadow(-14.6, 14.6, Z1 + 0.2, 4.6, 0, 3, { t: 0.42, skip: (x) => [-9, 0, 9].some((q) => Math.abs(x - q) < 1) });
  for (const x of [-12.5, -5.2, 4.2, 12.6]) tree(x, 0, 4.1, RR(0.95, 1.2)); for (const x of [-8.5, 0.4, 8.6]) lamp(x, 4.7, true, 3.2, 0, 0.6);
}
function pieceHome() {
  floorPlane(); const lit = 0.26, Z0 = -4.2, Z1 = 2.2;
  const H = block(-14, 5, Z0, Z1, 6, { shops: true, lit, moss: 0.45, tone: 3, roof: { green: 0.6, trees: 1 } }); loggias(-14, 5, Z1, 6, 3); for (const x of [-9, 0]) entrance(x, Z1);
  roofKit(-14, 5, Z0, Z1, H, { n: 2, dishes: [[-12.4, Z0 + 1.1]] }); letters('HOME', 11.6, 4.2, -5, H, Z1 - 0.8);
  // the tower: eleven storeys, its stair in teal panels
  const T = block(5, 14, Z0 - 0.4, Z1 + 0.4, 10, { lit: lit * 1.1, moss: 0.35, tone: -5, noStair: true, tint: (f, c) => (c === 0 || c === 5) && f > 0 ? `rgb(${84 + (f * 7) % 12},${128 + (f * 5) % 12},${126})` : null, roof: { green: 0.4, trees: 1 } });
  loggias(5, 14, Z1 + 0.4, 10, 3); entrance(9.5, Z1 + 0.4); box(3.6, 2.2, 3, K.concL, 9.5, T, -1.4, { dirt: 0.3 }); mast(11.8, T, -2.6, 6); mast(7.0, T, -2.6, 3.6);
  ivy(-12.4, 0, Z1, 1, 0, 0, 1, 4, 9); ivy(12.4, 0, Z1 + 0.4, 1, 0, 0, 1, 4, 15); ivy(3, H + 0.6, Z1 + 0.2, 1, 0, 0, 1, 4, 6, { hang: true });
  meadow(-14.6, 14.6, Z1 + 0.6, 4.6, 0, 3, { t: 0.42, skip: (x) => [-9, 0, 9.5].some((q) => Math.abs(x - q) < 1) });
  for (const x of [-12.5, -4.8, 4.2, 13]) tree(x, 0, 4.1, RR(0.95, 1.2)); for (const x of [-8.5, 1.2, 7]) lamp(x, 4.7, true, 3.2, 0, 0.6);
}
function pieceFlats() {
  floorPlane(); const lit = 0.24;
  const H = block(-9.2, 9.2, -8.6, -3.4, 3, { shops: false, lit, moss: 0.6, roof: { green: 0.8, trees: 2 } }); block(-9.2, -3.8, -3.4, 8.2, 3, { lit, moss: 0.6, tone: 4, mural: true, roof: { green: 0.75, trees: 1 } });
  roofKit(-3, 9.2, -8.6, -3.4, H, { n: 1 }); roofKit(-9.2, -3.8, -3.4, 8.2, H, { n: 1 }); loggias(-3.8, 9.2, -3.4, 3, 3); for (const x of [0, 6]) entrance(x, -3.4);
  ivy(-6.5, 0, 8.2, 1, 0, 0, 1, 3, 6); ivy(-3.8, 0, 3.4, 0, 1, 1, 0, 7, 8); ivy(8, 0, -3.4, 1, 0, 0, 1, 3, 7.5);
  meadow(-3.4, 9.4, -2.6, 8.8, 0, 6, { t: 0.24 }); for (const [x, z, s] of [[7.6, 6.6, 1.5], [1.0, 6.8, 1.1], [7.4, 0.4, 1.0], [-1.6, 1.6, 0.8]]) tree(x, 0, z, s); for (const [x, z] of [[4, 3], [2, 1], [5.5, 7.6]]) shrub(x, 0, z, 0.9);
  bench(4, -0.6, 0); lamp(-0.8, 4.4, true, 2.6, 0.4);
}
function pieceSchool() {
  floorPlane(); const lit = 0.3, band = (f, c) => (f === 1 && c % 3 === 1 ? '#c9a255' : f === 0 && c % 4 === 2 ? '#6d9691' : null);
  const H = block(-9.2, 9.2, -8.6, -3.0, 2, { lit, moss: 0.55, tint: band, ribbon: true, roof: { green: 0.6, trees: 1 } }); block(4.0, 9.2, -3.0, 8.0, 2, { lit, moss: 0.55, tint: band, ribbon: true, roof: { green: 0.6, trees: 1 } });
  roofKit(-9.2, 4, -8.6, -3, H, { n: 1, solar: [[-6, -7.4, 4, 2.7]] }); roofKit(4, 9.2, -3, 8, H, { n: 1 });
  box(18.6, 0.35, 0.12, K.yellow, 0, H - 0.1, -2.9, nc); box(3.6, 0.2, 2, K.yellow, -2.6, 2.5, -2.0, { dirt: 0.2 }); for (const s of [-1.6, 1.6]) box(0.14, 2.5, 0.14, K.steel, -2.6 + s, 0, -1.2, nc); box(2.4, 2.1, 0.06, E('#ffe6b8', 1.5, M.plain('#2a3440', 0.3, 0.2)), -2.6, 0, -2.95, nc);
  // the yard: a painted court gone pale, a swing, a climbing dome
  const yard = L.canvasTex(512, (g, n) => { g.fillStyle = '#a9785a'; g.fillRect(0, 0, n, n); for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '210,190,160' : '70,60,44'},0.12)`; g.fillRect(R() * n, R() * n, RR(6, 50), RR(6, 40)); } g.strokeStyle = 'rgba(236,230,210,0.75)'; g.lineWidth = 9; g.strokeRect(36, 36, n - 72, n - 72); g.beginPath(); g.moveTo(n / 2, 36); g.lineTo(n / 2, n - 36); g.stroke(); g.beginPath(); g.arc(n / 2, n / 2, 70, 0, 7); g.stroke(); for (let y = 0; y < n; y += 6) for (let x = 0; x < n; x += 6) { const e = Math.max(Math.abs(x / n - 0.5), Math.abs(y / n - 0.5)) * 2, a = sm(0.5, 0.75, fbm(x / 50 + 4, y / 50) + sm(0.75, 1, e) * 0.3); if (a > 0.03) { g.fillStyle = `rgba(98,122,56,${a * 0.9})`; g.fillRect(x, y, 6, 6); } } });
  const ym = new THREE.MeshStandardMaterial({ map: yard, roughness: 0.95 }), yg = new THREE.PlaneGeometry(9.6, 8.0); yg.rotateX(-PI / 2); mesh(yg, ym, -2.4, 0.03, 3.4, nc).userData.pad = true;
  for (const x of [-7.6, -5.2]) { box(0.1, 2.2, 0.1, K.red, x, 0, 6.2, nc); box(0.1, 2.2, 0.1, K.red, x, 0, 7.4, nc); } box(2.5, 0.1, 0.1, K.red, -6.4, 2.2, 6.8, nc); for (const x of [-7, -5.9]) { box(0.05, 1.5, 0.05, K.steel, x, 0.7, 6.8, nc); box(0.5, 0.06, 0.3, K.wood, x, 0.6, 6.8, nc); }
  { const g = new THREE.IcosahedronGeometry(1.5, 1), m = new THREE.MeshStandardMaterial({ color: '#c9a04a', wireframe: true }); mesh(g, m, 1.4, 0.1, 6.2, nc); }
  meadow(-9.4, 3.8, 6.4, 8.8, 0, 5, { t: 0.3 }); meadow(-9.4, -7, -2.6, 8.8, 0, 5, { t: 0.3 }); tree(-8.4, 0, 1.2, 1.4); tree(-8.2, 0, -1.4, 0.9); tree(2.6, 0, -1.4, 0.8); tree(3.0, 0, 8.4, 0.9);
  ivy(6.6, 0, 8.0, 1, 0, 0, 1, 4, 5); ivy(-8, 0, -3, 1, 0, 0, 1, 3, 5.4); ivy(4, 0, 2.5, 0, 1, -1, 0, 6, 5); lamp(-0.6, -0.6, true, 2.6, 0.4);
}
function pieceStele() { floorPlane(); const d = new THREE.CylinderGeometry(4.2, 4.4, 0.35, 40); d.translate(0, 0.17, 0); mesh(d, K.concL, 0, 0, 0, { dirt: 0.4, dirtH: 0.4 }); const e = new THREE.CylinderGeometry(3.3, 3.3, 0.3, 40); e.translate(0, 0.4, 0); mesh(e, M.plain('#64803a', 0.95, 0), 0, 0, 0, { dirt: 0, cast: false }); const g = group(0, 0.4, 0); inside(g, () => stele(0, -0.2, 1.05)); meadow(-3, 3, -3, 3, 0.5, 7, { t: 0.3, skip: (x, z) => x * x + z * z > 9.6 || (Math.abs(x) < 1.6 && Math.abs(z + 0.2) < 1) }); shrub(-2.2, 0.5, 1.2, 0.6); shrub(2.1, 0.5, 0.9, 0.7); for (const [x, z] of [[-3.8, 1.2], [3.8, 1.2]]) { cyl(0.06, 2.4, K.steel, x, 0.3, z, { seg: 8 }); cyl(0.26, 0.16, E('#ffe2a8', 3), x, 2.7, z, { seg: 12 }); } }
function pieceTram() { floorPlane(); stop(-1.6, -2.4); tram(0, 1.6); lamp(-7.6, -2.6, true, 3.2, 0.5); lamp(7.8, -2.6, true, 3.2, -0.5); meadow(-7.4, 7.4, 2.6, 3.4, 0, 4, { t: 0.36, s: 0.8 }); }
/** What fn builds, put in group g. */
function inside(g, fn) { const n = root.children.length; fn(); for (const o of root.children.slice(n)) if (o !== g) g.add(o); }

const PIECES = { welcome: pieceWelcome, home: pieceHome, flats: pieceFlats, school: pieceSchool, stele: pieceStele, tram: pieceTram };
/** Where each stands (its middle, from the landmark's middle tile's), in units. js/landmarks.js: LM_TOWN. */
const AT = { n: [['welcome', -20, -20], ['home', 20, -20]], s: [['flats', -25, 15], ['school', 25, 15], ['stele', 0, 10], ['tram', 15, 0]] };

// ------------------------------------------------------------------ the ground and the shadows on it, straight down
function flat() {
  const shade = C.startsWith('shade'), W = shade ? 130 : 110, h = W / 2, cam = new THREE.OrthographicCamera(-h, h, h, -h, 1, 400); cam.position.set(0, 150, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const plane = (m, y) => { const g = new THREE.PlaneGeometry(W, W); g.rotateX(-PI / 2); const o = new THREE.Mesh(g, m); o.position.y = y; root.add(o); return o; };
  if (!shade) {
    const n = 2048, k = n / W, c = cv(n, n), g = c.getContext('2d'), X = (v) => (v + h) * k;
    paint(g, n, k, X, C === 'ground-s');
    const pm = new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, roughness: 1, depthWrite: false }); pm.envMapIntensity = 0.3;
    plane(pm, 0); return;
  }
  // the buildings, there only for their shadows
  const hid = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const [k, x, z] of AT[C.slice(-1)]) { const g = group(x, 0, z); inside(g, () => { PIECES[k](); flush(); }); g.scale.z = SQ; g.traverse((o) => { if (o.isMesh) { if (o.material.transparent || o.userData.decal || o.userData.pad) { o.visible = false; return; } o.material = hid; } }); }
  plane(new THREE.ShadowMaterial({ opacity: { day: 0.42, morning: 0.36, evening: 0.36, night: 0.24 }[L.TOD], color: '#0a120a' }), 0.03).receiveShadow = true;
}
/** A layer with a mask: draw into its own canvas, then keep only where mask(x, z) says (0..1). */
function layer(g, n, k, draw, mask, q = 2) {
  const c = cv(n, n), l = c.getContext('2d'); draw(l); l.setTransform(1, 0, 0, 1, 0, 0);
  if (mask) { const m = cv(n / q, n / q), mg = m.getContext('2d'), im = mg.createImageData(m.width, m.height), D = im.data; for (let j = 0; j < m.height; j++) for (let i = 0; i < m.width; i++) D[(j * m.width + i) * 4 + 3] = 255 * Math.max(0, Math.min(1, mask((i * q) / k - n / k / 2, (j * q) / k - n / k / 2))); mg.putImageData(im, 0, 0); l.globalCompositeOperation = 'destination-in'; l.imageSmoothingEnabled = true; l.drawImage(m, 0, 0, n, n); }
  g.drawImage(c, 0, 0);
}
const rectD = (x, z, x0, x1, z0, z1) => Math.min(x - x0, x1 - x, z - z0, z1 - z); // (how far inside a rect)
/** Old lawns run wild: lighter, seeded grass with flowers, thinning into the land at its edge. */
function wild(g, n, k, X, inD, a = 0.55) {
  layer(g, n, k, (l) => {
    const im = l.createImageData(n / 2, n / 2), D = im.data, c = cv(n / 2, n / 2), cg = c.getContext('2d');
    for (let j = 0; j < n / 2; j++) for (let i = 0; i < n / 2; i++) { const v = fbm(i / 26, j / 26), w = fbm(i / 7 + 40, j / 9), f = h2(i, j), o = (j * (n / 2) + i) * 4; const y = sm(0.4, 0.62, v); D[o] = lerp(62, 100, y) + (w - 0.5) * 60 + (f - 0.5) * 26; D[o + 1] = lerp(96, 124, y) + (w - 0.5) * 60 + (f - 0.5) * 26; D[o + 2] = lerp(36, 50, y) + (w - 0.5) * 34 + (f - 0.5) * 16; D[o + 3] = 255; }
    cg.putImageData(im, 0, 0); l.drawImage(c, 0, 0, n, n);
    for (let q = 0; q < 9000; q++) { const x = R() * n, y = R() * n, s = RR(5, 13); l.strokeStyle = `rgba(${R() < 0.55 ? '150,164,84' : '46,72,28'},${RR(0.15, 0.4)})`; l.lineWidth = RR(1, 2); l.beginPath(); l.moveTo(x, y); l.lineTo(x + RR(-4, 4), y - s); l.stroke(); }
    for (let q = 0; q < 150; q++) { const x = R() * n, y = R() * n, col = pick(['#e8e2d0', '#d9b84a', '#c8667a', '#8f74c4', '#e8e2d0', '#d9b84a']); if (fbm(x / 160, y / 160) < 0.46) continue; for (let i = 0; i < 12; i++) { l.fillStyle = col; l.beginPath(); l.arc(x + RR(-22, 22), y + RR(-14, 14), RR(1.4, 2.6), 0, 7); l.fill(); } }
  }, (x, z) => a * sm(-3.5, 4.5, inD(x, z) + (fbm(x * 0.16 + 7, z * 0.16) - 0.5) * 12));
}
/** A street: old asphalt, its lines pale, cracked, the grass taking its edges and its ends. rects of [x0, x1, z0, z1]. */
function street(g, n, k, X, rects, inD, o = {}) {
  layer(g, n, k, (l) => {
    for (const [x0, x1, z0, z1] of rects) {
      l.fillStyle = o.col || '#4b5154'; l.fillRect(X(x0), X(z0), (x1 - x0) * k, (z1 - z0) * k);
      for (let q = 0; q < (x1 - x0) * (z1 - z0) * 1.6; q++) { const r = RR(3, 26); l.fillStyle = `rgba(${R() < 0.5 ? '30,30,26' : '170,166,148'},${RR(0.03, 0.12)})`; l.fillRect(X(RR(x0, x1)) - r / 2, X(RR(z0, z1)) - r / 2, r, r * RR(0.4, 1)); }
    }
    if (o.after) o.after(l);
    for (let q = 0; q < (o.cracks ?? 40); q++) { const r = pick(rects); let x = X(RR(r[0], r[1])), y = X(RR(r[2], r[3])), a = R() * 6.3; l.strokeStyle = R() < 0.6 ? 'rgba(84,110,46,0.75)' : 'rgba(24,24,20,0.5)'; l.lineWidth = RR(1.2, 3.4); l.beginPath(); l.moveTo(x, y); for (let s = 0; s < 9; s++) { a += RR(-0.7, 0.7); x += Math.cos(a) * 13; y += Math.sin(a) * 13; l.lineTo(x, y); } l.stroke(); }
  }, (x, z) => { let d = -99; for (const [x0, x1, z0, z1] of rects) d = Math.max(d, rectD(x, z, x0, x1, z0, z1)); const v = fbm(x * 0.5 + 3, z * 0.5), e = inD(x, z); return sm(-0.12, 0.28, d - (v - 0.28) * (o.bite ?? 1.5)) * sm(0.72, 0.58, v - sm(3, -3, e) * -0.5) * sm(-2.5, 3, e + (v - 0.5) * 6); }, 1);
}
/** Paving slabs with grass in the joints. */
function paving(g, n, k, X, rects, inD, o = {}) {
  layer(g, n, k, (l) => { for (const [x0, x1, z0, z1] of rects) { const s = o.s || 1.25; for (let z = z0; z < z1 - 0.05; z += s) for (let x = x0; x < x1 - 0.05; x += s) { const v = RR(-14, 14); l.fillStyle = `rgb(${168 + v},${162 + v},${142 + v})`; l.fillRect(X(x) + 1.2, X(z) + 1.2, Math.min(s, x1 - x) * k - 2.4, Math.min(s, z1 - z) * k - 2.4); } } }, (x, z) => { let d = -99; for (const [x0, x1, z0, z1] of rects) d = Math.max(d, rectD(x, z, x0, x1, z0, z1)); const v = fbm(x * 0.45 + 11, z * 0.45); return sm(-0.1, 0.2, d) * sm(0.66, 0.5, v) * sm(-2, 3, inD(x, z) + (v - 0.5) * 6); }, 1);
}
function rails(g, n, k, X, z0, x0, x1, inD, o = {}) {
  layer(g, n, k, (l) => { if (o.bed) { l.fillStyle = 'rgba(120,112,90,0.35)'; l.fillRect(X(x0), X(z0 - 1.1), (x1 - x0) * k, 2.2 * k); } l.fillStyle = 'rgba(92,82,64,0.55)'; for (let x = x0; x < x1; x += 1) l.fillRect(X(x), X(z0 - 0.95), 0.34 * k, 1.9 * k); for (const d of [-0.55, 0.55]) { l.fillStyle = '#4c443a'; l.fillRect(X(x0), X(z0 + d - 0.12), (x1 - x0) * k, 0.24 * k); l.fillStyle = 'rgba(190,168,136,0.75)'; l.fillRect(X(x0), X(z0 + d - 0.05), (x1 - x0) * k, 0.08 * k); } }, (x, z) => { const v = fbm(x * 0.4 + 21, z * 0.8); return sm(0.68, 0.5, v) * sm(-3, 4, inD(x, z) + (v - 0.5) * 7); }, 1);
}
/** The town's ground: old lawns run wild, the avenue and its side street, the tram line, the paved square. s: the compact one's three rows. */
function paint(g, n, k, X, s) {
  const inD = (x, z) => rectD(x, z, -44.5, 44.5, s ? -24.5 : -34, s ? 5.5 : 34);
  wild(g, n, k, X, inD);
  paving(g, n, k, X, [[-44, 44, -15.2, -12.6], [3.4, 5.2, -34, -15], [-5.2, -3.4, -34, -15], ...(s ? [] : [[-44, 44, 5.0, 7.0], [-15, 15, 7.0, 25], [-1.6, 1.6, 25, 34]])], inD);
  street(g, n, k, X, [[-44, 44, -12.6, -5.6], [-3.4, 3.4, -34, -12.6]], inD, { bite: 1.2, cracks: 70, after: (l) => { l.fillStyle = 'rgba(214,208,184,0.65)'; for (let x = -43; x < 43; x += 3.6) if (Math.abs(x + 0.9) > 5.5) l.fillRect(X(x), X(-9.25), 1.8 * k, 0.24 * k); for (let z = -33; z < -16; z += 3.6) l.fillRect(X(-0.12), X(z), 0.24 * k, 1.8 * k); for (let z = -12; z < -6; z += 1.2) { l.fillRect(X(-6.6), X(z), 1.9 * k, 0.6 * k); l.fillRect(X(4.7), X(z), 1.9 * k, 0.6 * k); } } });
  rails(g, n, k, X, 1.35, -44, 44, inD, { bed: true }); rails(g, n, k, X, -2.4, -44, 44, inD, { bed: true });
  if (s) return;
  // the square: a round of paving about the stele
  layer(g, n, k, (l) => { l.beginPath(); l.rect(X(-15), X(7), 30 * k, 18 * k); l.clip(); l.translate(X(0), X(10)); for (let r = 12.4; r > 4; r -= 1.5) { const v = RR(-10, 10); l.fillStyle = `rgb(${176 + v},${170 + v},${150 + v})`; l.beginPath(); l.ellipse(0, 0, r * k, r * k * 0.92, 0, 0, 7); l.fill(); l.strokeStyle = 'rgba(86,104,48,0.7)'; l.lineWidth = 3; l.stroke(); } for (let a = 0; a < 24; a++) { l.beginPath(); l.moveTo(Math.cos(a / 24 * 6.3) * 4 * k, Math.sin(a / 24 * 6.3) * 4 * k); l.lineTo(Math.cos(a / 24 * 6.3) * 12.4 * k, Math.sin(a / 24 * 6.3) * 11.4 * k); l.stroke(); } }, (x, z) => sm(0.68, 0.52, fbm(x * 0.4 + 31, z * 0.4)), 1);
}

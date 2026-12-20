// The rail track (ART_GUIDE Batch 66; the owner's pick c "Colony guideway", installed): a whole track tileset per look,
// folding the old code-drawn guideway (drawTrackPower) into the art. Straight down, 10 world units a tile, lit like the buildings (the sun from the top left).
//   ?v = a "Ballast & centre rail" | b "Slab track" | c "Colony guideway"
//   ?piece = straight | curve | tee | cross | end | level | diag     ?q = 0..3 quarter turns clockwise (rendered turned,
//   so the light stays top-left; the game picks rail-<piece>-<q> instead of rotating one image)
// The game's centre lines (railPowerSegs): straight W-E; curve W->S, centre at the SW corner, radius half a tile; tee =
// straight + that curve; cross; end from the W to 0.64 (rails to 0.86) with a buffer; level crossing W-E over a road N-S
// 56 % wide; diag = a staircase curve's straight from the W edge's middle to the S edge's middle (railStair).
// The power strip (the owner's colour in the game) is pale grey in the beauty pass and pure white in the glow pass; lamps
// glow warm. post/rail_fin.py makes rail-<piece>-<q>.png (beauty), -strip (white mask) and -glow (lamps); tools/render_rail.sh
// renders the pick, tools/install_rail.py installs it.
export const config = { pad: false, size: 512 };
const P = new URLSearchParams(location.search);
const V = P.get('v') || 'a', PIECE = P.get('piece') || 'straight', Q = +(P.get('q') || 0);
const G = 1.7, SL = 0.625;

export default function (L) {
  const { box, cyl, mesh, group, M, THREE, R } = L;
  L.seed(5150 + V.charCodeAt(0) * 7 + PIECE.length);
  const W = 10, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
  const root = L.getRoot();
  const nc = { parent: root, dirt: 0, cast: false };

  // ---------- materials
  const gravelTex = (base, cols) => L.canvasTex(512, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 5200; i++) {
      const x = R(0, n), y = R(0, n), rx = R(3.5, 8), ry = rx * R(0.6, 1), a = R(0, 3.14), c = cols[Math.floor(R(0, cols.length))];
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
        const X = x + ox, Y = y + oy; if (X < -20 || X > n + 20 || Y < -20 || Y > n + 20) continue;
        g.fillStyle = 'rgba(25,20,16,0.5)'; g.beginPath(); g.ellipse(X + 2, Y + 2, rx, ry, a, 0, 7); g.fill();
        g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, rx, ry, a, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,248,236,0.13)'; g.beginPath(); g.ellipse(X - rx * 0.3, Y - ry * 0.3, rx * 0.45, ry * 0.4, a, 0, 7); g.fill();
      }
    }
  });
  const ballast = new THREE.MeshStandardMaterial({ map: gravelTex('#4e463e', ['#6a6056', '#5a5148', '#756a5e', '#4a433b', '#64594c', '#6e6357', '#7d7265', '#433c35']), roughness: 0.95, vertexColors: true });
  const concTex = (base, k = 1) => L.canvasTex(512, (g, n) => {
    g.fillStyle = base; g.fillRect(0, 0, n, n); L.blotches(g, n, 140 * k, 8, 70, 0.06); L.blotches(g, n, 60 * k, 8, 50, 0.05, '255,250,240'); L.speckle(g, n, 26000, 0.16);
  });
  const slabMat = new THREE.MeshStandardMaterial({ map: concTex('#857d71'), roughness: 0.9, vertexColors: true });
  const sleeperMat = new THREE.MeshStandardMaterial({ map: concTex('#7a7268', 0.5), roughness: 0.85, vertexColors: true });
  const railBody = M.plain('#4e443d', 0.7, 0.5), railTop = M.plain('#d3d8dc', 0.25, 0.95), clip = M.plain('#26292c', 0.6, 0.6);
  const dark = M.plain('#1c1f22', 0.8, 0.2), rubber = M.ribbed('#55585b', { period: 10 });
  const stripMat = new THREE.MeshStandardMaterial({ color: '#b9c2c8', roughness: 0.35, metalness: 0.4 }); stripMat.userData.glow = '#ffffff';
  const lampMat = (hex) => { const m = new THREE.MeshStandardMaterial({ color: '#6b5a44', roughness: 0.5, emissive: hex, emissiveIntensity: 0.35 }); m.userData.glow = hex; return m; };
  const gravelPale = new THREE.MeshStandardMaterial({ map: gravelTex('#6e6860', ['#8a847a', '#7a746b', '#958f85', '#69635b', '#807a70']), roughness: 0.95, vertexColors: true });
  const graphite = M.paint('#6a737b', { rivets: false }), graphiteD = M.paint('#454d55', { rivets: false }), curbMat = M.paint('#9aa2a8', { rivets: false });

  // ---------- paths: t (0..1) -> {x, z, tx, tz}; normal = left of travel
  const straightPath = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0); return { len, at: (t) => ({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, tx: (x1 - x0) / len, tz: (z1 - z0) / len }) }; };
  const arcPath = (cx, cz, r, a0, a1) => ({ len: Math.abs(a1 - a0) * r, at: (t) => { const a = a0 + (a1 - a0) * t, s = Math.sign(a1 - a0); return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, tx: -Math.sin(a) * s, tz: Math.cos(a) * s }; } });
  const sub = (p, t0, t1) => ({ len: p.len * (t1 - t0), at: (t) => p.at(t0 + (t1 - t0) * t) });
  const nrm = (p) => ({ nx: p.tz, nz: -p.tx });
  function strip(path, profile, mat, o = {}) {
    const n = Math.max(2, Math.ceil(path.len / (o.step || 0.2)) + 1), Pn = profile.length, pos = [], uv = [], idx = [];
    for (let i = 0; i < n; i++) {
      const p = path.at(i / (n - 1)), { nx, nz } = nrm(p);
      for (const [d, y] of profile) { const x = p.x + nx * d, z = p.z + nz * d; pos.push(x, y, z); uv.push(x / (o.uvP || 5), -z / (o.uvP || 5)); }
    }
    const ok = (v) => !o.keep || o.keep(pos[v * 3], pos[v * 3 + 2]);
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < Pn - 1; j++) { const a = i * Pn + j, b = a + 1, c = a + Pn, d = c + 1; if (!(ok(a) && ok(b) && ok(c) && ok(d))) continue; idx.push(a, b, c, b, d, c); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return mesh(geo, mat, 0, o.dy || 0, 0, { parent: root, dirt: o.dirt ?? 0, cast: o.cast ?? true });
  }
  const flat = (path, d0, d1, y, mat, o = {}) => strip(path, [[Math.max(d0, d1), y], [Math.min(d0, d1), y]], mat, { cast: false, ...o });
  // items along a path every `sp`, centred (k + 0.5) / n so tiles join; fn(p, k)
  const along = (path, sp, fn, skip) => { const n = Math.max(1, Math.round(path.len / sp)); for (let k = 0; k < n; k++) { const p = path.at((k + 0.5) / n); if (skip && skip(p)) continue; fn(p, k); } };
  const at = (p, y, ry = 0) => group(p.x, y, p.z, -Math.atan2(p.tz, p.tx) + ry, root);

  // ---------- the pieces' centre lines
  const EW = straightPath(-5.3, 0, 5.3, 0), NS = straightPath(0, -5.3, 0, 5.3);
  const CURVE = arcPath(-5, 5, 5, -Math.PI / 2 - 0.06, 0.06);
  const DIAG = straightPath(-10.3, -5.3, 5.3, 10.3);       // W edge middle -> S edge middle, run on past the tile both ways
  const inTile = (p, m = 0) => Math.abs(p.x) < 5 + m && Math.abs(p.z) < 5 + m;

  // ---------- one look = bed, ties, rails, power, per route; plus its own switch, diamond, buffer and road crossing
  const LOOK = {
    a: { // Ballast & centre rail: grey ballast, concrete sleepers, steel rails, a centre conductor rail on insulators
      hw: 3.3, ry: 0.32 + 0.13 + 0.01,
      bed(p, o = {}) { strip(p, [[3.3, 0], [2.55, 0.29], [2.2, 0.32], [-2.2, 0.32], [-2.55, 0.29], [-3.3, 0]], ballast, { step: 0.2, dy: o.dy }); },
      ties(p, skip) { along(p, SL, (q) => { const g = at(q, 0.3); box(0.3, 0.14, 5.0, sleeperMat, 0, 0, 0, { parent: g, dirt: 0.15, tint: R(0.88, 1.06) }); for (const s of [-G, G]) box(0.36, 0.04, 0.3, clip, 0, 0.14, s, { parent: g, dirt: 0 }); }, skip); },
      power(p, skip) {
        const y = 0.46;
        along(p, SL * 2, (q) => { const g = at(q, y - 0.02); cyl(0.11, 0.14, M.plain('#8f6a4a', 0.4, 0), 0, 0, 0, { parent: g, seg: 10, dirt: 0 }); }, skip);
        strip(p, [[0.21, y + 0.1], [0.21, y + 0.17], [0.17, y + 0.2], [-0.17, y + 0.2], [-0.21, y + 0.17], [-0.21, y + 0.1]], M.plain('#3a3d40', 0.6, 0.3), { step: 0.12, uvP: 2 });
        flat(p, -0.15, 0.15, y + 0.205, stripMat, { step: 0.12 });
      },
    },
    b: { // Slab track: cast concrete slab in panels, direct-fixed rails, a recessed power channel, side drains
      hw: 3.0, ry: 0.5 + 0.06,
      bed(p, o = {}) {
        strip(p, [[3.05, 0], [3.05, 0.44], [2.92, 0.5], [-2.92, 0.5], [-3.05, 0.44], [-3.05, 0]], slabMat, { step: 0.2, dirt: 0.25, dy: o.dy });
        for (const s of [-1, 1]) { flat(p, s * 2.35, s * 2.7, 0.505, M.grille('#3a3e43'), { uvP: 1.2, keep: o.keep, dy: o.dy }); }
        flat(p, -0.36, 0.36, 0.503, dark, { step: 0.15, dy: o.dy, keep: o.keepC });
      },
      ties(p, skip) { along(p, SL, (q) => { const g = at(q, 0.5); for (const s of [-G, G]) { box(0.34, 0.05, 0.62, M.plain('#2b2e31', 0.7, 0.2), 0, 0, s, { parent: g, dirt: 0 }); box(0.12, 0.06, 0.5, clip, 0, 0.04, s, { parent: g, dirt: 0 }); } }, skip); },
      joints(p, keep) { const n = Math.max(1, Math.round(p.len / 2.5)); for (let k = 0; k <= n; k++) { const q = p.at(k / n); if (!inTile(q, 0.3) || (keep && !keep(q.x, q.z))) continue; const g = at(q, 0.505); box(0.05, 0.01, 5.8, dark, 0, 0, 0, { parent: g, dirt: 0, cast: false }); } },
      power(p) { strip(p, [[0.25, 0.49], [0.18, 0.53], [-0.18, 0.53], [-0.25, 0.49]], M.plain('#3a3d40', 0.5, 0.3), { step: 0.12 }); flat(p, -0.16, 0.16, 0.532, stripMat, { step: 0.12 }); },
    },
    c: { // Colony guideway: a low composite trough on a pale gravel shoulder, lit curbs, rails on a rubber strip, centre power rail
      hw: 3.35, ry: 0.42 + 0.06,
      bed(p, o = {}) {
        strip(p, [[3.4, 0], [3.1, 0.14], [-3.1, 0.14], [-3.4, 0]], gravelPale, { step: 0.2, dy: o.dy });
        strip(p, [[2.96, 0.1], [2.96, 0.42], [-2.96, 0.42], [-2.96, 0.1]], graphite, { step: 0.2, dirt: 0.15, dy: o.dy });
        for (const s of [-1, 1]) strip(p, [[2.95, 0.42], [2.95, 0.6], [2.8, 0.68], [2.5, 0.68], [2.42, 0.6], [2.42, 0.42]].map(([d, y]) => [s * d, y])[s > 0 ? 'slice' : 'reverse'](), graphite, { step: 0.2, dirt: 0.15, keep: o.keep, dy: o.dy });
        for (const s of [-1, 1]) flat(p, s * 2.58, s * 2.72, 0.685, stripMat, { step: 0.15, keep: o.keep, dy: o.dy });
        for (const s of [-G, G]) flat(p, s - 0.42, s + 0.42, 0.425, M.plain('#3a3e42', 0.9, 0), { step: 0.15, dy: o.dy, keep: o.keepC });
      },
      ties() {},
      joints(p, keep) { const n = Math.max(1, Math.round(p.len / 2.5)); for (let k = 0; k <= n; k++) { const q = p.at(k / n); if (!inTile(q, 0.3) || (keep && !keep(q.x, q.z))) continue; const g = at(q, 0.43); box(0.06, 0.01, 4.8, graphiteD, 0, 0, 0, { parent: g, dirt: 0, cast: false }); for (const s of [-2.68, 2.68]) box(0.08, 0.26, 0.3, graphiteD, 0, 0.43, s, { parent: g, dirt: 0, cast: false }); } },
      power(p) { strip(p, [[0.24, 0.42], [0.24, 0.47], [0.14, 0.52], [-0.14, 0.52], [-0.24, 0.47], [-0.24, 0.42]], M.plain('#33373b', 0.5, 0.4), { step: 0.12 }); flat(p, -0.13, 0.13, 0.522, stripMat, { step: 0.12 }); },
    },
  }[V];
  const RY = LOOK.ry;
  function rail(path, d, o = {}) {
    const w = o.w ?? 1, y0 = RY, H = 0.28;
    strip(path, [[d + 0.15, y0], [d + 0.15, y0 + 0.05], [d + 0.045, y0 + 0.06], [d + 0.045, y0 + H - 0.08], [d + 0.08, y0 + H - 0.07], [d + 0.08 * w, y0 + H],
                 [d - 0.08 * w, y0 + H], [d - 0.08, y0 + H - 0.07], [d - 0.045, y0 + H - 0.08], [d - 0.045, y0 + 0.06], [d - 0.15, y0 + 0.05], [d - 0.15, y0]], railBody, { step: 0.12, uvP: 2 });
    strip(path, [[d + 0.065 * w, y0 + H + 0.004], [d - 0.065 * w, y0 + H + 0.004]], railTop, { step: 0.12, uvP: 2, cast: false });
  }
  const rails = (p) => { rail(p, -G); rail(p, G); };
  const route = (p, o = {}) => { if (o.bed !== false) LOOK.bed(p); LOOK.ties(p, o.skip); if (LOOK.joints) LOOK.joints(p); if (o.rails !== false) rails(p); if (o.power !== false) LOOK.power(o.powerPath || p, o.skip); };

  // ---------- pieces
  if (PIECE === 'straight') route(EW);
  else if (PIECE === 'curve') route(CURVE);
  else if (PIECE === 'diag') route(DIAG);
  else if (PIECE === 'tee') {
    // the straight and the diverging curve, the curve's bed a hair lower; a turnout: points at the west, a point machine
    const outCurve = (x, z) => Math.abs(Math.hypot(x + 5, z - 5) - 5) > 2.97, outStraight = (x, z) => Math.abs(z) > 2.97;
    LOOK.bed(EW, { keep: outCurve }); LOOK.ties(EW, V === 'a' ? (p) => p.x < -1.0 : null); if (LOOK.joints) LOOK.joints(EW, outCurve);
    const lowered = CURVE, lo = { dy: -0.012, keep: outStraight, keepC: outStraight };
    if (V === 'a') {
      LOOK.bed(lowered, lo);
      for (let x = -4.69; x < -1.0; x += SL) { const zMax = Math.min(4.6, 5 - Math.sqrt(Math.max(0, 25 - (x + 5) ** 2)) + 2.5); box(0.3, 0.14, 2.5 + zMax, sleeperMat, x, 0.3, (zMax - 2.5) / 2, { parent: root, dirt: 0.15, tint: R(0.88, 1.06) }); }
      LOOK.ties(CURVE, (p) => p.x < -1.0 || (p.z < 2.6 && p.x < 1.5));
    } else { LOOK.bed(lowered, lo); if (LOOK.joints) LOOK.joints(CURVE, outStraight); LOOK.ties(CURVE, (p) => p.z < 1.0); }
    rail(sub(CURVE, 0.1, 1), -G); rail(sub(CURVE, 0.1, 1), G);
    rail(sub(CURVE, 0, 0.1), -G, { w: 0.55 }); rail(sub(CURVE, 0, 0.1), G, { w: 0.55 });
    rails(EW);
    LOOK.power(sub(CURVE, 0.12, 1)); LOOK.power(EW);
    // point machine beside the points (north side), its rodding to the blades
    const pm = V === 'c' ? graphiteD : M.paint('#5a6066', { rivets: false });
    box(0.8, 0.42, 0.55, pm, -3.9, RY - 0.12, -3.0, { parent: root, dirt: 0.3 });
    box(0.5, 0.05, 0.34, V === 'c' ? stripMat : M.hazard, -3.9, RY + 0.3, -3.0, { parent: root, dirt: 0 });
    for (const x of [-4.2, -3.6]) box(0.08, 0.06, 1.3, M.steel, x, RY - 0.02, -2.3, { parent: root, dirt: 0 });
  } else if (PIECE === 'cross') {
    LOOK.bed(EW, { keep: (x) => Math.abs(x) > 2.97 }); LOOK.bed(NS, { dy: -0.012, keep: (x, z) => Math.abs(z) > 2.97, keepC: (x, z) => Math.abs(z) > 2.97 });
    if (V === 'a') {
      LOOK.ties(EW, (p) => Math.abs(p.x) < 2.5); LOOK.ties(NS, (p) => Math.abs(p.z) < 2.5);
      for (let x = -2.2; x <= 2.21; x += 0.55) box(0.32, 0.14, 5.2, sleeperMat, x, 0.3, 0, { parent: root, dirt: 0.15, tint: R(0.88, 1.06) });
    } else {
      if (LOOK.joints) { LOOK.joints(EW, (x) => Math.abs(x) > 2.97); LOOK.joints(NS, (x, z) => Math.abs(z) > 2.97); }
      LOOK.ties(EW, (p) => Math.abs(p.x) < 2.3); LOOK.ties(NS, (p) => Math.abs(p.z) < 2.3);
      if (V === 'b') box(4.6, 0.01, 4.6, M.plain('#9b958a', 0.9, 0), 0, 0.5, 0, { parent: root, dirt: 0.3, cast: false });
      if (V === 'c') { box(4.84, 0.02, 4.84, M.plain('#2a2d30', 0.9, 0), 0, 0.425, 0, { parent: root, dirt: 0, cast: false }); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(0.5, 0.27, 0.5, graphite, sx * 2.69, 0.42, sz * 2.69, { parent: root, dirt: 0 }); }
    }
    const gap = 0.14;
    for (const d of [-G, G]) for (const [a, b] of [[-5.3, -G - gap], [-G + gap, G - gap], [G + gap, 5.3]]) { rail(straightPath(a, 0, b, 0), d); rail(straightPath(0, a, 0, b), -d); }
    LOOK.power(EW); LOOK.power(NS);
  } else if (PIECE === 'end') {
    const P0 = straightPath(-5.3, 0, 3.6, 0);
    LOOK.bed(straightPath(-5.3, 0, V === 'a' ? 4.4 : 4.6, 0));
    LOOK.ties(straightPath(-5.3, 0, 3.75, 0)); if (LOOK.joints) LOOK.joints(straightPath(-5.3, 0, 4.6, 0)); rails(P0);
    LOOK.power(straightPath(-5.3, 0, 1.4, 0));
    if (V === 'a') {
      box(0.9, 0.3, 4.2, ballast, 4.45, 0, 0, { parent: root, dirt: 0 });
      const stripe = new THREE.MeshStandardMaterial({ map: L.canvasTex(256, (g, n) => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e8e2d6' : '#b8282a'; g.fillRect(k * n / 8, 0, n / 8, n); } L.speckle(g, n, 800, 0.2); }), roughness: 0.6, metalness: 0.1, vertexColors: true });
      const fr = M.paint('#3f4449', { rivets: false });
      for (const s of [-G, G]) { L.beam([2.9, RY + 0.2, s], [3.9, RY + 0.95, s], 0.22, 0.22, fr); L.beam([4.2, 0.3, s], [3.9, RY + 0.95, s], 0.2, 0.2, fr); }
      mesh(new THREE.BoxGeometry(0.42, 0.5, 4.6), stripe, 3.75, RY + 0.95, 0, { parent: root, dirt: 0 });
      for (const s of [-G, G]) { L.hcyl(0.17, 0.4, M.steel, 3.45, RY + 0.95, s, { axis: 'x' }); }
      cyl(0.13, 0.12, lampMat('#ff4030'), 3.75, RY + 1.2, 0, { parent: root, seg: 12, dirt: 0, cast: false });
    } else if (V === 'b') {
      box(1.0, 1.0, 5.4, slabMat, 4.3, 0.5, 0, { parent: root, dirt: 0.4 });
      box(0.06, 0.6, 5.4, M.hazard, 3.78, 0.6, 0, { parent: root, dirt: 0 });
      for (const s of [-G, G]) { L.hcyl(0.22, 0.6, M.paint('#d2a326', { rivets: false }), 3.5, RY + 0.55, s, { axis: 'x' }); L.hcyl(0.3, 0.08, M.dark, 3.2, RY + 0.55, s, { axis: 'x' }); }
      for (const s of [-1.0, 1.0]) cyl(0.12, 0.1, lampMat('#ff4030'), 4.3, 1.5, s, { parent: root, seg: 12, dirt: 0, cast: false });
    } else {
      // the trough closes in a rounded end cap with a lit chevron panel
      const cap = new THREE.CylinderGeometry(2.95, 2.95, 0.68, 32, 1, false, 0, Math.PI); mesh(cap, graphite, 4.6, 0.34 + 0.1, 0, { parent: root, dirt: 0.15 }).rotation.y = 0;
      box(0.6, 0.3, 4.2, graphiteD, 4.2, 0.68, 0, { parent: root, dirt: 0 });
      for (const s of [-G, G]) { L.hcyl(0.2, 0.5, M.chrome || M.steel, 3.7, RY + 0.45, s, { axis: 'x' }); }
      for (let k = -2; k <= 2; k++) box(0.14, 0.03, 0.5, lampMat('#ffb050'), 4.25 + Math.abs(k) * 0.12, 0.84, k * 0.7, { parent: root, dirt: 0, cast: false, ry: k > 0 ? 0.5 : k < 0 ? -0.5 : 0 });
    }
  } else if (PIECE === 'level') {
    const RW = 2.8;
    LOOK.bed(straightPath(-5.3, 0, -RW, 0)); LOOK.bed(straightPath(RW, 0, 5.3, 0));
    const roadH = V === 'b' ? 0.5 : V === 'c' ? 0.45 : 0.42;
    box(RW * 2, roadH, 10.2, M.rough('#9a948a'), 0, 0, 0, { parent: root, dirt: 0 });
    for (const s of [-1, 1]) box(0.14, roadH + 0.02, 10.2, M.rough('#7c766c'), s * (RW - 0.07), 0, 0, { parent: root, dirt: 0 });
    LOOK.ties(EW, (p) => Math.abs(p.x) < RW);
    if (LOOK.joints) LOOK.joints(straightPath(-5.3, 0, -RW, 0)), LOOK.joints(straightPath(RW, 0, 5.3, 0));
    if (V === 'a') for (const [a, b] of [[-2.3, -G - 0.1], [-G + 0.1, G - 0.1], [G + 0.1, 2.3]]) box(RW * 2 - 0.2, 0.08, b - a, rubber, 0, roadH, (a + b) / 2, { parent: root, dirt: 0 });
    if (V === 'b') { box(RW * 2 - 0.2, 0.03, 4.6, M.plain('#8b8579', 0.85, 0), 0, roadH, 0, { parent: root, dirt: 0.3, cast: false }); for (const s of [-1, 1]) box(RW * 2 - 0.3, 0.02, 0.18, M.hazard, 0, roadH + 0.02, s * 2.35, nc); }
    if (V === 'c') { box(RW * 2 - 0.2, 0.04, 4.9, M.ribbed('#6d747a', { period: 14 }), 0, roadH, 0, { parent: root, dirt: 0.2, cast: false }); for (const s of [-1, 1]) box(RW * 2 - 0.3, 0.02, 0.12, stripMat, 0, roadH + 0.04, s * 2.5, nc); }
    rails(EW);
    LOOK.power(straightPath(-5.3, 0, -3.3, 0)); LOOK.power(straightPath(3.3, 0, 5.3, 0));
    const white = M.plain('#e8e6e0', 0.6, 0);
    for (const s of [-1, 1]) box(RW * 2 - 0.5, 0.02, 0.28, white, 0, roadH, s * 3.9, nc);
    for (let z = -4.6; z < 5; z += 1.6) if (Math.abs(z) > 2.6) box(0.14, 0.02, 0.7, M.plain('#d9b43a', 0.6, 0), 0, roadH, z + 0.35, nc);
  }
  root.rotation.y = -Q * Math.PI / 2;
}

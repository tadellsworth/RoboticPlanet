// Per-biome resource deposits: Boulder (Stone), Ore, Crystal, Uranium and Titanium, one look per biome (ART_GUIDE Batches 64, 70 and 71,
// installed: art/resources/ for the Desert, art/biomes/<b>/ for the rest; tools/render_deposits.sh, tools/install_deposits.py).
// Framed like the Energy crop and the Uranium deposit (b/nature.js): orthographic, 70° down, light from the top-left,
// on a transparent shadow catcher; one tile is 10 world units, the frame 10 units across (256 px after finishing with
// post/resource_post.py). The deposit's own shape is the same in every biome (same seed), so a player learns one
// silhouette per resource; the biome only dresses it: the rock's colour, what lies on it (snow, moss, ash, dust,
// leaves, sulfur) and what grows at its foot. Crystal keeps its violet prisms everywhere, Uranium its lime shards, Titanium its silver slabs; only their base changes.
//   ?c=boulder|ore|crystal|uranium|titanium  &bio=desert|jungle|polar|autumn|savanna|swamp|volcanic|lunar|alien|springs|tropical|hollow
//   Uranium also takes &n=4..1, how much is left (tools/render_uranium.sh, post/uranium_post.py),
//   and so does Titanium, in quarters (tools/render_titanium.sh, post/titanium_post.py); bio=lunar is its chunk for Argos and the space maps.
// The glow pass (ore veins, crystals, Uranium's shards, the Bloom's fungal caps) becomes a -glow image for the night glow map.
export const config = { pad: false, size: 512 };

export default async function (L) {
  const { THREE, mesh, rnd } = L;
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const { ConvexGeometry } = await import('three/addons/geometries/ConvexGeometry.js');
  const p = new URLSearchParams(location.search), C = p.get('c') || 'boulder', B = p.get('bio') || 'desert', W = +(p.get('W') || 9);
  const R = (a, b) => a + (b - a) * rnd();
  const col = (h) => new THREE.Color(h);

  // ---- the biomes' dressings ----
  // rock: the stone's colour; top: what settles on upward faces [colour, from normal.y, amount, thickness, patchiness];
  // foot: what banks up round the bottom [colour, height, amount]; ore/crys: the ore slab's and the crystal base's rock;
  // extra: scattered things (leaves, tufts, fronds, reeds, caps, cinders, shells, drifts); wet: shinier.
  const BIO = {
    desert:   { rock: '#c4bfb6', ore: '#3b3431', crys: '#3a3438', foot: ['#b8764e', 0.25, 0.35], extra: ['pebbles'] },
    jungle:   { rock: '#aeaea6', ore: '#363a32', crys: '#353a33', top: ['#5c8a32', 0.72, 0.5, 0.02, 1.0], foot: ['#4a5a2a', 0.2, 0.3], extra: ['fronds', 'vine'] },
    polar:    { rock: '#6c7584', ore: '#2e3038', crys: '#3a3c46', top: ['#f2f7fc', 0.5, 1, 0.1, 0.35], foot: ['#dfe8f3', 0.3, 0.6], extra: ['drifts'] },
    autumn:   { rock: '#a09a90', ore: '#3b3430', crys: '#3b3434', top: ['#7a7a3a', 0.55, 0.4, 0.02, 0.9], foot: ['#6b4a2a', 0.25, 0.4], extra: ['leaves'] },
    savanna:  { rock: '#d6ccb5', ore: '#302a27', crys: '#3d3634', top: ['#cf8f3e', 0.6, 0.4, 0.01, 1], foot: ['#b89a5c', 0.25, 0.4], extra: ['tufts'] },
    swamp:    { rock: '#9c9a8e', ore: '#2e2d28', crys: '#2f2f2b', top: ['#6a7a2c', 0.72, 0.45, 0.02, 1.0], foot: ['#3a2f22', 0.3, 0.6], extra: ['reeds'], wet: true },
    volcanic: { rock: '#8e8a88', ore: '#221e1c', crys: '#2b2628', top: ['#b7b2ae', 0.4, 0.75, 0.04, 0.5], foot: ['#4a4442', 0.35, 0.6], extra: ['cinders'] },
    lunar:    { rock: '#959aa2', ore: '#2c2c2e', crys: '#37373b', top: ['#c4c6c8', 0.35, 0.7, 0.03, 0.4], foot: ['#a9abae', 0.3, 0.6], extra: ['dust'] },
    alien:    { rock: '#b9b6bd', ore: '#352f3a', crys: '#332e38', top: ['#7c4aa6', 0.5, 0.6, 0.04, 1.0], foot: ['#4c2f63', 0.3, 0.5], extra: ['caps'] },
    hollow:   { rock: '#9a95a2', ore: '#2c2830', crys: '#2b2730', top: ['#5a3478', 0.5, 0.6, 0.04, 1.0], foot: ['#2a2033', 0.35, 0.6], extra: ['palecaps'], wet: true },
    springs:  { rock: '#97928a', ore: '#2e2a27', crys: '#383436', top: ['#dcc64a', 0.55, 0.4, 0.02, 1.0], foot: ['#c98843', 0.3, 0.6], extra: ['crust'] },
    tropical: { rock: '#99938a', ore: '#363230', crys: '#353234', top: ['#6c8f4c', 0.75, 0.25, 0.01, 0.9], foot: ['#e8dfc8', 0.3, 0.6], extra: ['shells'] },
  };
  const bio = BIO[B] || BIO.desert;

  // ---- noise ----
  const hsh = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
    const L2 = (a, b, t) => a + (b - a) * t;
    const c = (dx, dy, dz) => hsh(xi + dx, yi + dy, zi + dz);
    return L2(L2(L2(c(0, 0, 0), c(1, 0, 0), u), L2(c(0, 1, 0), c(1, 1, 0), u), v), L2(L2(c(0, 0, 1), c(1, 0, 1), u), L2(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  const fbm = (x, y, z) => 0.55 * vnoise(x, y, z) + 0.3 * vnoise(x * 2.1, y * 2.1, z * 2.1) + 0.15 * vnoise(x * 4.3, y * 4.3, z * 4.3);
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---- materials ----
  const stoneTex = L.canvasTex(512, (g, n) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, n, n);
    L.blotches(g, n, 160, 8, 70, 0.16); L.blotches(g, n, 60, 8, 50, 0.12, '255,255,255'); L.speckle(g, n, 22000, 0.3);
    for (let i = 0; i < 50; i++) { g.strokeStyle = `rgba(0,0,0,${R(0.05, 0.2)})`; g.lineWidth = R(0.6, 1.6); g.beginPath(); let x = R(0, n), y = R(0, n); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += R(-18, 18); y += R(-18, 18); g.lineTo(x, y); } g.stroke(); }
  });
  const stoneM = (o = {}) => { const m = new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneTex, bumpScale: o.bump ?? 3.5, vertexColors: true, roughness: o.rough ?? (bio.wet ? 0.55 : 0.9), metalness: o.metal ?? 0, flatShading: !!o.flat }); m.envMapIntensity = 0.4; return m; };
  const plainM = (hex, rough = 0.8, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0, flatShading: !!o.flat, side: o.side ?? THREE.FrontSide }); m.envMapIntensity = 0.45; return m; };
  const glowM = (hex, k, glow, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: o.rough ?? 0.35, metalness: 0, flatShading: !!o.flat }); m.envMapIntensity = o.env ?? 0.8; m.userData.glow = glow || hex; return m; };

  // Colour a geometry's vertices: the rock's colour, the biome's top dressing on upward faces and its foot dressing
  // low down, and push the dressed vertices out a little (displace=false for faceted shapes).
  function dress(geo, base, ox, oz, o = {}) {
    const pos = geo.attributes.position, nrm = geo.attributes.normal, n = pos.count, cl = new Float32Array(n * 3);
    const cb = col(base), top = bio.top && o.top !== false ? bio.top : null, foot = bio.foot && o.foot !== false ? bio.foot : null;
    const ct = top ? col(top[0]) : null, cf = foot ? col(foot[0]) : null, c = new THREE.Color();
    const push = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i) + ox, y = pos.getY(i) + (o.y0 || 0), z = pos.getZ(i) + oz, ny = nrm.getY(i);
      const nz = fbm(x * 0.9 + 3.1, y * 0.9, z * 0.9 - 1.7), nz2 = fbm(x * 2.7, y * 2.7 + 5, z * 2.7);
      c.copy(cb).multiplyScalar((0.82 + 0.36 * nz2) * (0.58 + 0.42 * sstep(-0.1, o.aoH ?? 1.3, y)));
      if (o.lightTop) c.lerp(col('#ffffff'), 0.08 * sstep(0.3, 1, ny));
      let a = 0;
      if (ct) {
        a = sstep(top[1], top[1] + 0.3, ny + (nz - 0.5) * 1.2 * top[4]) * top[2] * (o.topK ?? 1);
        // (uranium: patches of it, thickest at the back and the upper left, so the low rock stays dark)
        if (o.patch) a = Math.max(a, sstep(0.0, 0.05, nz - 0.62 + 0.055 * (-x - (z - 0.75) * 1.6)) * o.patch);
        c.lerp(ct.clone().multiplyScalar(0.9 + 0.2 * nz2), a);
        push[i] = a * top[3];
      }
      if (cf) {
        const f = sstep(foot[1] * (o.footH ?? 1) * (0.6 + 0.8 * nz), 0.0, y) * foot[2] * (o.footK ?? 1);
        c.lerp(cf.clone().multiplyScalar(0.9 + 0.2 * nz2), f);
      }
      cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b;
    }
    if (o.displace !== false) { for (let i = 0; i < n; i++) if (push[i] > 0) pos.setXYZ(i, pos.getX(i) + nrm.getX(i) * push[i], pos.getY(i) + nrm.getY(i) * push[i], pos.getZ(i) + nrm.getZ(i) * push[i]); geo.computeVertexNormals(); }
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  }

  // A lumpy, smooth boulder: an icosphere pushed about by a few dents and bumps, squashed, sat a little into the ground.
  function boulder(r, x, z, o = {}) {
    let g = new THREE.IcosahedronGeometry(r, 5); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
    const pos = g.attributes.position, v = new THREE.Vector3();
    const bumps = Array.from({ length: 9 }, () => [new THREE.Vector3(R(-1, 1), R(-0.6, 1), R(-1, 1)).normalize(), R(-0.2, 0.2)]);
    const facets = Array.from({ length: 5 }, () => [new THREE.Vector3(R(-1, 1), R(-0.2, 1), R(-1, 1)).normalize(), R(0.72, 0.88)]);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); const d = v.clone().normalize(); let k = 1;
      for (const [b, a] of bumps) k += a * Math.max(0, d.dot(b)) ** 3;
      k += 0.06 * (fbm(d.x * 2.2 + x, d.y * 2.2, d.z * 2.2 + z) - 0.5);
      for (const [f, h] of facets) { const t = d.dot(f) * k; if (t > h) k *= 1 - 0.55 * (t - h); } // a few flattened, broken faces
      v.copy(d).multiplyScalar(r * k); v.y *= o.flat ?? 0.66; v.z *= o.sz ?? 1; pos.setXYZ(i, v.x, v.y, v.z);
    }
    // spherical UVs for the stone texture
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); uv[i * 2] = (Math.atan2(v.z, v.x) / (2 * Math.PI) + 0.5) * 2; uv[i * 2 + 1] = (v.y * 0.5 + 0.5) * 1.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const y = o.y ?? -r * 0.14;
    dress(g, o.base || bio.rock, x, z, { y0: y, lightTop: true, ...o.dress });
    const m = mesh(g, o.mat || stoneM(), x, y, z, { dirt: 0 });
    surfaces.push(m);
    return m;
  }

  // ---- raycasting onto what's built, to lay cracks, veins, moss and leaves on it ----
  const surfaces = [];
  const rc = new THREE.Raycaster();
  function hit(x, z, list = surfaces) {
    L.getRoot().updateMatrixWorld(true);
    rc.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
    const h = rc.intersectObjects(list, false)[0];
    if (!h) return null;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    return { p: h.point, n };
  }
  // a line over the surfaces: a tube through the hits (skipping where it falls off the rock)
  function onSurface(pts2, r, mat, o = {}) {
    const step = o.step ?? 0.12, out = [];
    for (let k = 0; k < pts2.length - 1; k++) {
      const [x0, z0] = pts2[k], [x1, z1] = pts2[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
      for (let s = 0; s < n + (k === pts2.length - 2 ? 1 : 0); s++) {
        const t = s / n, h = hit(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, o.list);
        if (!h || h.n.y < (o.minNy ?? 0.25)) { if (out.length > 1) tubeThrough(out.splice(0), r, mat, o); else out.length = 0; continue; }
        out.push(h.p.clone().addScaledVector(h.n, o.lift ?? 0));
      }
    }
    if (out.length > 1) tubeThrough(out, r, mat, o);
  }
  function tubeThrough(pts, r, mat, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts), seg = Math.max(4, pts.length * 2);
    const g = new THREE.TubeGeometry(c, seg, r, o.radial ?? 6, false);
    if (o.taper) { // thinner at the ends
      const pos = g.attributes.position, rad = (o.radial ?? 6) + 1;
      for (let i = 0; i <= seg; i++) { const t = i / seg, q = c.getPointAt(t), k = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.5; for (let j = 0; j < rad; j++) { const id = i * rad + j; pos.setXYZ(id, q.x + (pos.getX(id) - q.x) * k, q.y + (pos.getY(id) - q.y) * k, q.z + (pos.getZ(id) - q.z) * k); } }
      g.computeVertexNormals();
    }
    return mesh(g, mat, 0, 0, 0, { dirt: 0, cast: o.cast ?? false });
  }
  function jag(x, z, a, len, n, wob = 0.5) {
    const pts = [[x, z]];
    for (let k = 0; k < n; k++) { a += R(-wob, wob); x += Math.cos(a) * len / n; z += Math.sin(a) * len / n; pts.push([x, z]); }
    return pts;
  }

  // ---- small things ----
  function leafAt(x, z, hex, s = 1) {
    const h = hit(x, z, surfaces.concat(groundL));
    const g = new THREE.CircleGeometry(0.26 * s, 7); g.scale(1, 0.55, 1);
    // a slight curl: lift the tips
    const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.06 * s * (pos.getX(i) / (0.26 * s)) ** 2);
    g.computeVertexNormals();
    const m = mesh(g, plainM(hex, 0.75, { side: THREE.DoubleSide }), 0, 0, 0, { dirt: 0, cast: false });
    const n = h ? h.n : new THREE.Vector3(0, 1, 0), pnt = h ? h.p : new THREE.Vector3(x, 0, z);
    m.position.copy(pnt).addScaledVector(n, 0.03);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); m.rotateZ(R(0, 6.28));
    return m;
  }
  function blade(x, z, len, a, lean, mat, w = 0.05) {
    const g = new THREE.ConeGeometry(w, len, 3, 1); g.translate(0, len / 2, 0);
    return mesh(g, mat, x, 0, z, { dirt: 0, rx: Math.sin(a) * lean, rz: -Math.cos(a) * lean, cast: true });
  }
  function tuft(x, z, n, len, mats, lean = 0.5) { for (let k = 0; k < n; k++) blade(x + R(-0.12, 0.12), z + R(-0.12, 0.12), len * R(0.6, 1.1), R(0, 6.28), R(0.15, lean), mats[k % mats.length]); }
  function frond(x, z, a, len, mat) {
    // a fern frond: a curved midrib with paired leaflets
    const pts = [], n = 8;
    for (let k = 0; k <= n; k++) { const t = k / n; pts.push(new THREE.Vector3(x + Math.cos(a) * len * t, 0.05 + 0.7 * len * t * (1 - t) * 1.2, z + Math.sin(a) * len * t)); }
    tubeThrough(pts, 0.03, mat, { radial: 4, cast: true });
    for (let k = 1; k < n; k++) {
      const t = k / n, q = pts[k], w = 0.42 * len * Math.sin(Math.PI * t) * 0.55;
      for (const sd of [-1, 1]) {
        const b = a + sd * 1.25, g = new THREE.CircleGeometry(1, 5); g.scale(w, 0.09, 1); g.rotateX(-Math.PI / 2);
        const m = mesh(g, mat, q.x + Math.cos(b) * w * 0.9, q.y - 0.02, q.z + Math.sin(b) * w * 0.9, { dirt: 0, cast: true });
        m.rotation.y = -b; m.material.side = THREE.DoubleSide;
      }
    }
  }
  function cap(x, z, s, capMat, stemMat) {
    const h = hit(x, z, surfaces.concat(groundL)); if (!h) return;
    const stem = new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.32 * s, 6); stem.translate(0, 0.16 * s, 0);
    const sm = mesh(stem, stemMat, 0, 0, 0, { dirt: 0, cast: false }); sm.position.copy(h.p); sm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), h.n.clone().lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize());
    const cg = new THREE.SphereGeometry(0.17 * s, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); cg.scale(1, 0.6, 1); cg.translate(0, 0.3 * s, 0);
    const cm = mesh(cg, capMat, 0, 0, 0, { dirt: 0, cast: false }); cm.position.copy(sm.position); cm.quaternion.copy(sm.quaternion);
  }
  function drift(x, z, rx, rz, hex, h = 0.3) {
    const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(rx, h, rz);
    return mesh(g, plainM(hex, 0.95), x, -0.02, z, { dirt: 0, cast: false, ry: R(0, 3) });
  }
  const groundL = [];
  { const gg = new THREE.PlaneGeometry(40, 40); gg.rotateX(-Math.PI / 2); const gm = new THREE.Mesh(gg, new THREE.MeshBasicMaterial()); gm.visible = false; L.getRoot().add(gm); groundL.push(gm); }

  // ---- the deposits (one seed per resource: the same shape in every biome) ----
  L.seed(C === 'boulder' ? 7101 : C === 'ore' ? 7202 : C === 'uranium' ? 7404 : C === 'titanium' ? 7505 : 7303);
  let foots = [];   // [x, z, r] of what stands on the ground, for the dressings round them
  if (C === 'boulder') {
    // as today: a cluster of three pale weathered boulders, big, medium and small, cracked, a few pebbles
    boulder(2.45, -1.05, -0.55); boulder(1.6, 2.25, 1.05); boulder(1.02, -3.0, 2.3);
    foots = [[-1.05, -0.55, 2.6], [2.25, 1.05, 1.7], [-3.0, 2.3, 1.1]];
    const crackM = plainM(B === 'polar' ? '#4a5260' : '#2b2724', 0.95);
    // cracks: a few jagged dark lines over their tops
    onSurface(jag(-1.6, -2.2, 1.35, 2.7, 6, 0.55), 0.075, crackM, { lift: -0.01, minNy: 0.3, taper: true });
    onSurface(jag(-1.2, -0.6, 0.2, 1.3, 4, 0.6), 0.06, crackM, { lift: -0.01, minNy: 0.3, taper: true });
    onSurface(jag(2.0, 0.1, 1.6, 1.6, 4, 0.5), 0.06, crackM, { lift: -0.01, minNy: 0.3, taper: true });
    onSurface(jag(-3.2, 1.8, 1.2, 0.8, 3, 0.5), 0.05, crackM, { lift: -0.01, minNy: 0.3, taper: true });
    L.seed(7111);
    for (const [x, z, r] of [[0.6, 3.1, 0.22], [1.1, 3.4, 0.14], [3.4, 3.0, 0.16], [-1.8, 3.2, 0.13]]) boulder(r, x, z, { flat: 0.5, dress: { topK: 0.5 } });
  } else if (C === 'ore') {
    // as today: a jagged slab of near-black rock seamed with glowing molten-orange veins, and two chips broken off it
    const slab = (r, h, x, z, sides, seed) => {
      L.seed(seed);
      let g = new THREE.CylinderGeometry(r, r * 1.1, h, sides, 2, false); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
      const pos = g.attributes.position, jit = Array.from({ length: sides }, () => R(0.86, 1.1)), tilt = [R(-0.12, 0.12), R(-0.12, 0.12)];
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i); const a = Math.atan2(vz, vx), rho = Math.hypot(vx, vz);
        const k = Math.round(((a + Math.PI) / (2 * Math.PI)) * sides) % sides, top = vy > h * 0.25;
        const s = rho > 1e-3 ? jit[k] * (top ? 0.97 : 1) : 1;
        vx *= s; vz *= s;
        if (top) vy += 0.16 * h * (1 - (rho / r) ** 2) + tilt[0] * vx + tilt[1] * vz + 0.05 * (fbm(vx + x, 0, vz + z) - 0.5);
        pos.setXYZ(i, vx, vy, vz);
      }
      const uv = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) * 0.25 + pos.getZ(i) * 0.05; uv[i * 2 + 1] = pos.getZ(i) * 0.25 + pos.getY(i) * 0.3; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const y = h / 2 - 0.25;
      dress(g, bio.ore, x, z, { y0: y, displace: false, topK: 0.22, footK: 0.4 });
      const m = mesh(g, stoneM({ flat: true, rough: bio.wet ? 0.5 : 0.75, metal: 0.25, bump: 3 }), x, y, z, { dirt: 0 });
      surfaces.push(m); return m;
    };
    slab(3.0, 1.25, -0.1, -0.35, 10, 7203);
    const c1 = slab(0.55, 0.6, -3.3, 2.75, 5, 7204), c2 = slab(0.6, 0.65, 3.3, 2.4, 5, 7205);
    foots = [[-0.1, -0.35, 3.2], [-3.3, 2.75, 0.6], [3.3, 2.4, 0.65]];
    // the veins: a dark groove with the molten seam in it; a branching net like today's
    const groove = plainM('#140f0d', 0.9), seam = glowM('#cc3004', 0.7, '#ff5a14', { rough: 0.5, env: 0.1 }), core = glowM('#f05a14', 0.6, '#ff8030', { rough: 0.5, env: 0.1 });
    L.seed(7210);
    const veins = [
      [[-2.6, -1.0], [-1.6, -0.9], [-0.9, -0.3], [-0.2, -0.15]],
      [[-1.4, -2.7], [-1.1, -1.7], [-0.9, -0.3]],
      [[0.3, -3.0], [0.5, -2.0], [0.9, -1.2], [-0.2, -0.15]],
      [[0.9, -1.2], [1.8, -1.1], [2.6, -0.4]],
      [[-0.2, -0.15], [0.3, 0.6], [0.6, 1.3], [0.3, 2.1]],
      [[0.3, 0.6], [1.3, 0.9], [2.2, 1.2]],
      [[-2.3, 1.0], [-1.4, 0.9], [-0.6, 1.4], [-0.3, 2.3]],
    ];
    for (const v of veins) {
      const pts = []; for (let k = 0; k < v.length - 1; k++) { const [x0, z0] = v[k], [x1, z1] = v[k + 1]; for (let s = 0; s < 3; s++) { const t = s / 3; pts.push([x0 + (x1 - x0) * t + (s ? R(-0.12, 0.12) : 0), z0 + (z1 - z0) * t + (s ? R(-0.12, 0.12) : 0)]); } }
      pts.push(v[v.length - 1]);
      onSurface(pts, 0.25, groove, { lift: -0.18, minNy: 0.5, list: [surfaces[0]], step: 0.06 });
      onSurface(pts, 0.18, seam, { lift: -0.04, minNy: 0.5, list: [surfaces[0]], step: 0.06 });
      onSurface(pts, 0.06, core, { lift: 0.06, minNy: 0.5, list: [surfaces[0]], step: 0.06 });
    }
    for (const [cx, cz, a] of [[-3.3, 2.75, 0.4], [3.3, 2.4, -0.5]]) {
      const pts = [[cx - Math.cos(a) * 0.35, cz - Math.sin(a) * 0.35], [cx + Math.cos(a) * 0.35, cz + Math.sin(a) * 0.35]];
      const list = [cx < 0 ? c1 : c2];
      onSurface(pts, 0.14, groove, { lift: -0.1, minNy: 0.4, list, step: 0.04 });
      onSurface(pts, 0.09, seam, { lift: -0.03, minNy: 0.4, list, step: 0.04 });
    }
  } else if (C === 'uranium') {
    // Uranium (ART_GUIDE Batch 70), after its drawing in code (drawResource, R_URANIUM), which the owner liked: a low dark
    // rock and a plain upright fan of bright lime shards, the two greens in turn, here cut in the Ore slab's finish. &n=4..1:
    // the Uranium left, one shard more than that; they go from the outside in, each leaving a stump. The green is the same
    // in every biome.
    const left = [2, 1, 3, 0, 4].slice(0, +(p.get('n') || 4) + 1);
    const LIME = '#7be22b', PALE = '#b8ff6a', dark = '#' + col('#2b2a26').lerp(col(bio.ore), 0.7).getHexString();
    const LEAN = 0.85, STEP = 0.52, SPREAD = 0.62, LEN = [2.7, 3.3, 3.9, 3.15, 2.55], WIDE = [0.82, 0.95, 1.1, 0.95, 0.8].map((k) => k * 0.66), TWIST = [0.25, -0.15, 0.1, 0.3, -0.2];
    // the rock: a wide-skirted slab with a domed top
    const sides = 11, H = 0.95, prof = [[1.08, 0], [1.0, 0.45], [0.78, 0.88], [0.4, 1.06], [0, 1.1]], ringN = prof.length - 1;
    const V = [], idx = [], jit = Array.from({ length: sides }, () => [R(0.92, 1.07), R(-0.1, 0.1)]);
    for (let r = 0; r < ringN; r++) for (let k = 0; k < sides; k++) {
      const a = ((k + jit[k][1] + (r % 2 ? 0.25 : 0)) / sides) * Math.PI * 2, q = prof[r][0] * (r < 2 ? jit[k][0] : R(0.97, 1.03)) * 2.95;
      V.push(Math.cos(a) * q, prof[r][1] * H * (r ? R(0.97, 1.03) : 1), Math.sin(a) * q * 0.76);
    }
    V.push(0, prof[ringN][1] * H, 0);
    for (let r = 0; r < ringN - 1; r++) for (let k = 0; k < sides; k++) { const a = r * sides + k, b = r * sides + (k + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d); }
    for (let k = 0; k < sides; k++) idx.push((ringN - 1) * sides + k, V.length / 3 - 1, (ringN - 1) * sides + (k + 1) % sides);
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(idx); g = g.toNonIndexed();
    for (let k = 0; k < 4; k++) { // cut finer (still flat faces), so what lies on it has its own outline
      const q = g.attributes.position.array, O = [], v = (i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]], mid = (a, b2) => a.map((e, j) => (e + b2[j]) / 2);
      for (let i = 0; i < q.length / 3; i += 3) { const a = v(i), b2 = v(i + 1), c = v(i + 2), ab = mid(a, b2), bc = mid(b2, c), ca = mid(c, a); O.push(...a, ...ab, ...ca, ...ab, ...b2, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(O, 3));
    }
    g.computeVertexNormals();
    const ps = g.attributes.position, uv = new Float32Array(ps.count * 2); for (let i = 0; i < ps.count; i++) { uv[i * 2] = ps.getX(i) * 0.25; uv[i * 2 + 1] = ps.getZ(i) * 0.25 + ps.getY(i) * 0.3; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    dress(g, dark, 0, 0.75, { y0: -0.05, displace: false, topK: 0.03, patch: 0.85, footK: 1.4, footH: 1.15 });
    const rock = mesh(g, stoneM({ flat: true, rough: bio.wet ? 0.5 : 0.75, metal: 0.1, bump: 1.4 }), 0, -0.05, 0.75, { dirt: 0 }); surfaces.push(rock);
    foots = [[0, 0.75, 2.75]];
    // the shards: a fan in one plane leaning back from the camera, each a four-sided spike widest just above its foot
    const mats = [glowM('#74d81e', 0.1, PALE, { flat: true, rough: 0.5, env: 0.25 }), glowM('#3aa00a', 0.1, LIME, { flat: true, rough: 0.5, env: 0.25 })];
    const nrmP = new THREE.Vector3(0, Math.sin(LEAN), Math.cos(LEAN)), rows = [[0, 0.8], [0.3, 1], [1, 0]];
    const shard = (x, z, phi, len, w, mat, twist) => {
      const h = hit(x, z, [rock]) || { p: new THREE.Vector3(x, 0.8, z) };
      const dir = new THREE.Vector3(Math.sin(phi), Math.cos(phi) * Math.cos(LEAN), -Math.cos(phi) * Math.sin(LEAN)).normalize();
      const X = new THREE.Vector3().crossVectors(dir, nrmP).normalize(), Z = new THREE.Vector3().crossVectors(X, dir).normalize();
      const pt = (r, k) => { const a = (k / 4) * Math.PI * 2 + twist, f = rows[r][1] * w; return [Math.cos(a) * f + (rows[r][1] === 0 ? 0.18 * w : 0), rows[r][0] * len, Math.sin(a) * f * 0.7]; };
      const T3 = [];
      for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < 4; k++) { const A = pt(r, k), B2 = pt(r, k + 1), C2 = pt(r + 1, k), D = pt(r + 1, k + 1); T3.push(A, C2, B2); if (rows[r + 1][1] > 0) T3.push(B2, C2, D); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(T3.flat(), 3)); sg.computeVertexNormals();
      const m = new THREE.Mesh(sg, mat); m.castShadow = m.receiveShadow = true; m.material.side = THREE.DoubleSide;
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, dir, Z)); m.position.copy(h.p).addScaledVector(dir, -0.3); L.getRoot().add(m);
    };
    const stump = plainM('#3f7a1c', 0.6, { flat: true });
    for (const k of [0, 4, 1, 3, 2]) {
      const q = k - 2, x = q * SPREAD, z = LEAN + Math.abs(q) * 0.16, w = WIDE[k];
      if (left.includes(k)) shard(x, z, q * STEP, LEN[k], w, mats[k % 2], TWIST[k]);
      else { const h = hit(x, z, [rock]); if (h) mesh(new THREE.CylinderGeometry(w * 0.55, w * 0.8, 0.3, 5), stump, h.p.x, h.p.y + 0.05, h.p.z, { dirt: 0, rz: -q * 0.35, rx: -0.3 }); }
    }
    // a collar of broken rock where they come through, and two chips broken off it, as the Ore's
    L.seed(7420);
    const cm = stoneM({ flat: true, rough: 0.8, metal: 0.15 });
    for (const [x, z, r] of [[-1.5, 1.45, 0.3], [-0.45, 1.6, 0.34], [0.7, 1.55, 0.3], [1.65, 1.35, 0.26]]) {
      const h = hit(x, z, [rock]); if (!h) continue;
      const cg = new THREE.DodecahedronGeometry(r, 0); cg.scale(1.2, 0.75, 1); dress(cg, dark, x, z, { y0: 1, displace: false, topK: 0.1, foot: false }); mesh(cg, cm, x, h.p.y + 0.02, z, { dirt: 0, ry: R(0, 6) });
    }
    for (const [x, z, r] of [[-3.15, 2.35, 0.36], [3.05, 2.65, 0.42]]) { const cg = new THREE.DodecahedronGeometry(r, 0); cg.scale(1.1, 0.7, 1); dress(cg, dark, x, z, { y0: 0.2, displace: false, topK: 0.12, footK: 0.8 }); mesh(cg, cm, x, 0.12, z, { dirt: 0, ry: R(0, 6) }); foots.push([x, z, r]); }
    L.pointLight('#8cff3a', left.length * 0.9, 0, 1.75, 2.9, 5); // (their light on the rock)
  } else if (C === 'titanium') {
    // Titanium (ART_GUIDE Batch 71, the owner's look B): bright silver slabs standing out of a low dark rock, all lying the same
    // way like the leaves of a book. &n=4..1: the quarters left; a slab that is dug out leaves its broken foot. The slabs are
    // the same in every biome; on ice and pale ground they are a shade deeper (PALE_GROUND), or the silver is lost in it.
    const left = +(p.get('n') || 4), space = B === 'lunar';
    const mix = (stops, t) => { t = Math.min(1, Math.max(0, t)) * (stops.length - 1); const k = Math.min(stops.length - 2, Math.floor(t)); return col(stops[k]).lerp(col(stops[k + 1]), t - k); };
    const subdivide = (g, n) => { for (let k = 0; k < n; k++) { const q = g.attributes.position.array, O = [], v = (i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]], mid = (a, b2) => a.map((e, j) => (e + b2[j]) / 2);
      for (let i = 0; i < q.length / 3; i += 3) { const a = v(i), b2 = v(i + 1), c = v(i + 2), ab = mid(a, b2), bc = mid(b2, c), ca = mid(c, a); O.push(...a, ...ab, ...ca, ...ab, ...b2, ...bc, ...ca, ...bc, ...c, ...ab, ...bc, ...ca); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(O, 3)); } g.computeVertexNormals(); return g; };
    const uvs = (g) => { const ps = g.attributes.position, nm = g.attributes.normal, uv = new Float32Array(ps.count * 2); for (let i = 0; i < ps.count; i++) { const ny = Math.abs(nm.getY(i)) > 0.6; uv[i * 2] = (ps.getX(i) + (ny ? 0 : ps.getZ(i) * 0.4)) * 0.22; uv[i * 2 + 1] = (ny ? ps.getZ(i) : ps.getY(i)) * 0.22; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); };
    // a flat-faced solid from its corner points: rock, dressed for the biome, or (with a tint) bare metal
    const rockM = stoneM({ flat: true, rough: bio.wet ? 0.5 : 0.8, metal: 0.05, bump: 1.6 });
    const metM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, flatShading: true, bumpMap: stoneTex, bumpScale: 0.5, side: THREE.DoubleSide }); metM.envMapIntensity = 1; metM.userData.glow = '#ffffff'; // (its glow pass is the mask of the bare metal: post/titanium_post.py lights it from the day's picture)
    const solid = (pts, o) => {
      const g0 = new ConvexGeometry(pts.map((q) => new THREE.Vector3(...q))), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(g0.attributes.position.array, 3));
      const g4 = subdivide(g, 4); uvs(g4);
      if (!o.tint) { dress(g4, dark, 0, 0, { displace: false, aoH: 1.0, topK: o.topK, footK: 1.1, footH: 1.1 }); surfaces.push(mesh(g4, rockM, 0, 0, 0, { dirt: 0 })); return; }
      const ps = g4.attributes.position, nm = g4.attributes.normal, cl = new Float32Array(ps.count * 3);
      for (let i = 0; i < ps.count; i++) { const P2 = [ps.getX(i), ps.getY(i), ps.getZ(i)], c = o.tint(P2, [nm.getX(i), nm.getY(i), nm.getZ(i)]); c.multiplyScalar(0.55 + 0.45 * sstep(-0.1, 0.9, P2[1])); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b; }
      g4.setAttribute('color', new THREE.BufferAttribute(cl, 3)); surfaces.push(mesh(g4, metM, 0, 0, 0, { dirt: 0 }));
    };
    const dark = '#' + col('#33343a').lerp(col(bio.ore), 0.5).getHexString();
    const PALE_GROUND = { polar: ['#c3d0e6', 0.08], tropical: ['#d3deee', 0.12], springs: ['#d9e2ef', 0.14], volcanic: ['#ffffff', 0.1], lunar: ['#ffffff', 0.05] }, [shade, topK] = PALE_GROUND[B] || ['#ffffff', 0.35]; // [the slabs' shade, how much of the biome lies on the rock: on ice it is blown clear, and little ash, or the rock is as grey as the ground]
    L.seed(7611);
    // the rock: broken dark blocks, two of them ledges the slabs come out between
    const pan = (cx, cz, rx, rz, h, n) => { const P4 = []; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + R(-0.2, 0.2), r = R(0.88, 1.1); P4.push([cx + Math.cos(a) * rx * r, -0.2, cz + Math.sin(a) * rz * r], [cx + Math.cos(a) * rx * 0.84 * r, h * R(0.75, 1.1), cz + Math.sin(a) * rz * 0.8 * r]); } solid(P4, { topK }); };
    pan(-0.1, 0.1, 3.2, 2.0, 0.7, 9); pan(-1.7, 1.15, 1.75, 1.35, 1.0, 7); pan(1.6, 1.3, 1.9, 1.3, 0.75, 7); pan(0.2, 2.0, 1.3, 0.9, 0.6, 6);
    const rocks = surfaces.slice();
    const tint = (P2, n, q) => { const nz = fbm(P2[0] * 0.5 + 4, P2[1] * 3, P2[2] * 0.5) - 0.5;
      if (q.edge) return n[0] > 0.2 || n[1] < 0 ? mix(['#7f93b4', '#5d7196'], nz + 0.5) : col('#ffffff');
      const t = q.v + (q.u - 0.5) * 0.35 + nz * 0.25; // (a band of sky in the bright metal, as in any polished sheet)
      return mix(['#3f5478', '#7288ad', '#c3d0e2', '#f4f7fb', '#ffffff', '#d3deec', '#a9bcd8', '#eff4fa', '#ffffff'], t); };
    // a flat slab with a snapped corner, its foot in the rock: [x, z, half width, height, lean to the side, the top's corners]
    const slab = (x, z, w, h, side, c, t = 0.16) => {
      const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.7, -0.5, -side, 'YXZ')), inv = e.clone().invert(), pts = [], v5 = new THREE.Vector3(), sh = col(shade);
      for (const [a, b2] of [[-w, -0.9], [w, -0.9], [w, h * c[0]], [w * c[1], h * R(0.99, 1.02)], [-w, h * c[2]]]) for (const s2 of [-t, t]) { const v = new THREE.Vector3(a, b2, s2).applyMatrix4(e); pts.push([v.x + x, v.y + 0.6, v.z + z]); }
      solid(pts, { tint: (P2, n) => { v5.set(P2[0] - x, P2[1] - 0.6, P2[2] - z).applyMatrix4(inv); return tint(P2, n, { u: v5.x / w * 0.5 + 0.5, v: v5.y / h, edge: Math.abs(v5.z) < t * 0.98 }).multiply(sh); } });
    };
    const keep = [null, [3], [2, 4], [1, 2, 4], [0, 1, 2, 3, 4]][left];
    [ // from the right back to the left front: leaning on one another, their faces to the sun
      [1.35, -0.35, 1.0, 2.4, 0.36, [0.94, 0.4, 0.8]], [0.2, -0.75, 1.2, 3.5, 0.32, [0.72, 0.35, 0.96]], [-1.15, -0.45, 1.2, 3.2, 0.3, [0.93, 0.3, 0.8]],
      [-2.45, 0.35, 1.0, 2.4, 0.24, [0.74, 0.3, 0.95]], [0.55, 1.05, 1.0, 1.8, 0.4, [0.94, 0.4, 0.78]],
    ].forEach(([x, z, w, h, side, c], i) => { L.seed(7620 + i * 7); if (keep.includes(i)) slab(x, z, w, h, side, c); else slab(x, z, w * 0.92, 0.7, side, [0.9, -0.2, 0.55]); });
    L.seed(7690);
    for (const [x, z, r] of [[-3.35, 2.75, 0.42], [3.3, 2.75, 0.5], [0.6, 3.35, 0.3]]) { const cg = new THREE.DodecahedronGeometry(r, 0); cg.scale(1.2, 0.7, 1); dress(cg, dark, x, z, { y0: 0.25, displace: false, topK: 0.15, footK: 0.6 }); mesh(cg, stoneM({ flat: true, rough: 0.8 }), x, r * 0.3, z, { dirt: 0, ry: R(0, 6) }); }
    if (space) { // Argos and the space maps: a chunk of dark rock with veins of the same silver running down it from the slabs
      const vein = new THREE.MeshStandardMaterial({ color: '#dbe4f0', roughness: 0.3, metalness: 0.5 }); vein.userData.glow = '#ffffff';
      L.seed(7640);
      for (const [x, z, a, len, r] of [[-1.5, 0.75, 1.35, 2.1, 0.075], [-1.32, 1.35, 2.3, 0.95, 0.045], [-1.22, 1.75, 0.55, 0.7, 0.04], [-2.35, 0.8, 1.95, 1.5, 0.06], [-2.5, 1.35, 1.0, 0.8, 0.038], [-0.45, 1.0, 1.2, 1.2, 0.05], [0.4, 1.9, 1.7, 1.1, 0.055], [1.55, 1.05, 1.15, 1.7, 0.07], [1.85, 1.65, 0.3, 1.0, 0.045], [2.35, 0.8, 0.8, 1.2, 0.05], [1.7, 1.4, 2.4, 0.7, 0.036]]) onSurface(jag(x, z, a, len, 7, 0.75), r, vein, { taper: true, list: rocks, minNy: -1, lift: 0.008 });
    }
    foots = [B === 'swamp' ? [0, 0.3, 2.8] : [0, 0.7, 3.2]]; // (the swamp's mud: under the rock, not a pool in front of it)
  } else {
    // as today: a fan of tall hexagonal violet crystals jutting from a low dark base; leaning back from the camera so
    // they read tall from above. The crystals are the same in every biome; the biome is in the base and round it.
    const base = boulder(2.0, 0, 0.35, { flat: 0.24, base: bio.crys, y: -0.1, dress: { topK: 0.85, footK: 0.4 } });
    foots = [[0, 0.35, 2.1]];
    L.seed(7310);
    const cA = glowM('#5228d6', 0.12, '#9a6cff', { flat: true, rough: 0.34, env: 0.4 });
    const cB = glowM('#6c40e6', 0.14, '#ad8cff', { flat: true, rough: 0.32, env: 0.45 });
    const cTip = glowM('#8a68ee', 0.16, '#c0a8ff', { flat: true, rough: 0.3, env: 0.45 });
    const prism = (r, len, x, z, lean, side, mat) => {
      const h = hit(x, z) || { p: new THREE.Vector3(x, 0.2, z) };
      const g = new THREE.Group(); g.position.copy(h.p).add(new THREE.Vector3(0, -0.35, 0)); L.getRoot().add(g);
      g.rotation.order = 'YXZ'; g.rotation.set(-lean, 0, side);
      const body = new THREE.CylinderGeometry(r, r * 1.04, len, 6, 1); body.translate(0, len / 2, 0);
      const tip = new THREE.ConeGeometry(r, r * 1.7, 6, 1); tip.translate(0, len + r * 0.85, 0);
      for (const [geo, m] of [[body, mat], [tip, cTip]]) { const ms = new THREE.Mesh(geo, m); ms.castShadow = true; ms.receiveShadow = true; ms.rotation.y = 0.3; g.add(ms); }
    };
    prism(0.8, 4.1, 0.0, 0.3, 0.6, 0.0, cA);
    prism(0.64, 3.0, -1.05, 0.6, 0.5, 0.5, cB);
    prism(0.64, 2.9, 1.1, 0.55, 0.55, -0.47, cA);
    prism(0.44, 1.7, -1.85, 1.3, 0.25, 0.95, cA);
    prism(0.43, 1.6, 1.9, 1.25, 0.2, -1.0, cB);
    prism(0.22, 0.8, 0.55, 1.75, 0.0, -0.4, cB);
    void base;
  }

  // ---- the biome's things round the deposit ----
  L.seed(8000 + B.length * 31 + C.length * 7);
  const ring = (n, d0 = 0.9, d1 = 1.35) => { // points round the foots, on open ground, outside every rock
    const out = []; let guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const f = foots[Math.floor(rnd() * foots.length)], a = R(0, 6.28), d = f[2] * R(d0, d1);
      const x = f[0] + Math.cos(a) * d, z = f[1] + Math.sin(a) * d;
      if (Math.abs(x) > 3.9 || z < -3.6 || z > 3.8) continue;
      if (foots.some((g) => Math.hypot(x - g[0], z - g[1]) < g[2] * 0.92)) continue;
      out.push([x, z]);
    }
    return out;
  };
  const tops = (n) => { const out = []; let guard = 0; while (out.length < n && guard++ < n * 60) { const f = foots[Math.floor(rnd() * Math.min(foots.length, C === 'boulder' ? 3 : 1))], a = R(0, 6.28), d = f[2] * Math.sqrt(rnd()) * 0.85; const h = hit(f[0] + Math.cos(a) * d, f[1] + Math.sin(a) * d); if (h && h.n.y > 0.45 && h.p.y > 0.25) out.push(h); } return out; };
  const ex = new Set(bio.extra || []);
  const big = C !== 'crystal'; // (round the crystal, keep it sparse: the prisms must stay clear)
  if (ex.has('pebbles')) for (const [x, z] of ring(5, 1.05, 1.5)) drift(x, z, R(0.1, 0.2), R(0.08, 0.16), '#a49c90', 0.12);
  if (ex.has('drifts')) { // snow banked against the windward (top-left) side, not a ring
    for (const f of foots) drift(f[0] - f[2] * 0.42, f[1] - f[2] * 0.2, f[2] * 0.75, f[2] * 0.55, '#e8eff7', 0.3);
    for (const [x, z] of ring(3, 1.05, 1.3)) drift(x, z, R(0.18, 0.32), R(0.14, 0.24), '#e9f0f8', 0.1);
  }
  if (ex.has('dust')) { for (const [x, z] of ring(6, 1.02, 1.45)) drift(x, z, R(0.08, 0.16), R(0.08, 0.14), '#7f8286', 0.12); }
  if (ex.has('crust')) {
    for (const [x, z] of ring(big ? 5 : 3, 0.95, 1.15)) drift(x, z, R(0.25, 0.45), R(0.18, 0.3), rnd() < 0.5 ? '#d9a45a' : '#eee6cf', 0.08);
    for (const h of tops(big ? 6 : 3)) { const m = drift(h.p.x, h.p.y - 0.12, 1, 1, '#dcc64a', 0.1); m.position.set(h.p.x, h.p.y - 0.06, h.p.z); m.scale.set(R(0.18, 0.32), 1, R(0.15, 0.26)); }
  }
  if (ex.has('shells')) {
    const shell = plainM('#e9b7a6', 0.6), shell2 = plainM('#f4eadc', 0.6);
    for (const [x, z] of ring(4, 1.1, 1.4)) { const g = new THREE.ConeGeometry(0.13, 0.32, 7); g.rotateZ(Math.PI / 2); mesh(g, rnd() < 0.5 ? shell : shell2, x, 0.08, z, { dirt: 0, ry: R(0, 6.28) }); }
    const alg = plainM('#5f8a4a', 0.6);
    for (const [x, z] of ring(5, 0.98, 1.12)) drift(x, z, R(0.12, 0.22), R(0.1, 0.16), '#5f8a4a', 0.06);
    void alg;
  }
  if (ex.has('leaves')) {
    const lc = ['#c2401e', '#d9661c', '#e0a12a', '#a8321c', '#c98a2a'];
    for (const h of tops(big ? 12 : 4)) leafAt(h.p.x, h.p.z, lc[Math.floor(rnd() * lc.length)], R(0.8, 1.2));
    for (const [x, z] of ring(big ? 16 : 10, 0.95, 1.45)) leafAt(x, z, lc[Math.floor(rnd() * lc.length)], R(0.8, 1.25));
  }
  if (ex.has('tufts')) {
    const gm = [plainM('#c9a24a', 0.85), plainM('#b38a3a', 0.85), plainM('#dbbd6a', 0.85)];
    for (const [x, z] of ring(big ? 6 : 4, 0.95, 1.2)) tuft(x, z, 9, R(0.7, 1.05), gm, 0.6);
  }
  if (ex.has('reeds')) {
    const gm = [plainM('#55602a', 0.7), plainM('#6b7434', 0.7), plainM('#3f4a20', 0.7)];
    for (const f of foots) drift(f[0] + f[2] * 0.1, f[1] + f[2] * 0.2, f[2] * 0.98, f[2] * 0.85, '#3a3024', 0.1);
    for (const [x, z] of ring(big ? 4 : 3, 0.98, 1.2)) tuft(x, z, 6, R(0.9, 1.4), gm, 0.25);
    const dw = plainM('#7f9a2e', 0.6);
    for (const [x, z] of ring(10, 1.0, 1.4)) { const g = new THREE.CircleGeometry(R(0.07, 0.13), 8); g.rotateX(-Math.PI / 2); mesh(g, dw, x, 0.02, z, { dirt: 0, cast: false }); }
  }
  if (ex.has('fronds')) {
    const fm = [plainM('#3f7a2a', 0.7), plainM('#4d8a32', 0.7)];
    for (const [x, z] of ring(big ? 4 : 3, 0.98, 1.15).filter(([x, z]) => Math.abs(x) < 2.9 && z < 3.0)) { const f = foots.reduce((a, b) => Math.hypot(x - a[0], z - a[1]) - a[2] < Math.hypot(x - b[0], z - b[1]) - b[2] ? a : b); const a0 = Math.atan2(z - f[1], x - f[0]); for (let k = 0; k < 3; k++) frond(x, z, a0 + R(-0.9, 0.9), R(0.75, 1.1), fm[k % 2]); }
  }
  if (ex.has('vine') && C !== 'crystal') {
    const vm = plainM('#3c5a22', 0.7), lm = '#4e8a2e';
    const f = foots[0];
    const pts = []; for (let k = 0; k <= 14; k++) { const t = k / 14, a = -2.2 + t * 2.6; pts.push([f[0] + Math.cos(a) * f[2] * (1.02 - 0.45 * Math.sin(Math.PI * t)), f[1] + Math.sin(a) * f[2] * (1.0 - 0.45 * Math.sin(Math.PI * t))]); }
    onSurface(pts, 0.05, vm, { lift: 0.03, minNy: -1, cast: true });
    for (let k = 1; k < 14; k += 1) { const [x, z] = pts[k]; leafAt(x + R(-0.15, 0.15), z + R(-0.15, 0.15), lm, 0.85); }
  }
  if (ex.has('cinders')) {
    const cm = plainM('#1d1a19', 0.9);
    for (const [x, z] of ring(big ? 7 : 5, 1.0, 1.4)) { const g = new THREE.DodecahedronGeometry(R(0.1, 0.2), 0); mesh(g, cm, x, 0.05, z, { dirt: 0, ry: R(0, 6) }); }
  }
  if (ex.has('caps') || ex.has('palecaps')) {
    const pale = ex.has('palecaps');
    const capM = pale ? glowM('#46c8b2', 0.22, '#6ff0d8', { env: 0.3 }) : glowM('#22b89a', 0.22, '#4ef0cc', { env: 0.3 });
    const stemM = plainM(pale ? '#cfc8dc' : '#6a4a8a', 0.7);
    if (C === 'boulder') for (const h of tops(4)) cap(h.p.x, h.p.z, R(1.0, 1.3), capM, stemM);
    for (const [x, z] of ring(C === 'boulder' ? 5 : 3, 0.95, 1.15)) cap(x, z, R(1.1, 1.5), capM, stemM);
  }

  // ---- the shadow catcher and the camera (as b/nature.js) ----
  const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.42 })); sh.receiveShadow = true; L.getRoot().add(sh);
  const el = 70 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, 0.6, 0); cam.updateProjectionMatrix();
  L.getScene().traverse(o => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; c.left = c.bottom = -12; c.right = c.top = 12; c.far = 90; c.updateProjectionMatrix(); } });
  L.useCamera(cam);
}

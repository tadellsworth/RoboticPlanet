// The land's Uranium and Titanium as real rock (js/landmetal.js draws them; tools/render_land_metals.sh), of one family with the
// new Stone, Ore and Crystal (b/land_deposits.js) and made with its tools (its noise, `add`, `rock`, `rubble`, `settle`, `strips`, `solid`
// and `bake` are written out here again, for that file keeps them to itself; what is said of them there holds here too).
//   Uranium: black pitchblende broken open, its cracks full of a yellow-green crust, and out of them sharp crystals of every size,
//   clear, with their light inside; splinters of them on scorched ground.
//   Titanium: heavy plates and blocks of pale silver metal, split along flat faces, leaning out of a dark rock with silver seams.
//   ?c=uranium|titanium  &bio=<one of BIO below>  &v=1..3 (three whole ones)  &n=4..1 how much is left, in quarters (3 to 1: v=1 as it is dug)
//   [&q=0.5 a quick rough look]
// Framed as b/land_deposits.js: from above at 70 degrees, sun at the upper left, one tile = the frame (W). One model for every biome:
// what changes with it is the rock's colour, what lies on it and what grows at its foot (BIO, `DRESS`).
// <name>.beauty is the day's picture; <name>.light (after) is what glows and what its light falls on; Titanium's is the metal under the moon.
const Q = new URLSearchParams(location.search), C = Q.get('c') || 'uranium', V = +(Q.get('v') || 1), LEFT = +(Q.get('n') || 4), B = Q.get('bio') || 'desert', QL = +(Q.get('q') || 1);
export const config = { pad: false, lights: false, size: 1024 };
const W = 8.35, SUN = [-7.2, 14, -5], EL = 70, U = C === 'uranium';
let snapLight = null;
export const after = () => snapLight && snapLight();

export default async function (L) {
  const { THREE, rnd } = L, { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const R = (a, b) => a + (b - a) * rnd(), PI = Math.PI, v3 = (x, y, z) => new THREE.Vector3(x, y, z), pick = (a) => a[Math.floor(rnd() * a.length)];
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // (three keeps its colours linear)
  const reseed = (k) => L.seed((U ? 7100 : 7600) + V * 131 + k * 977); // (each piece rolls its own dice: what is dug away leaves the rest as it was)
  reseed(0);

  // ------------------------------------------------------------------ noise
  const hsh = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const s3 = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => s3(cl((x - a) / (b - a)));
  const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s3(x - i), v = s3(y - j), w = s3(z - k); const c = (a, b, d) => hsh(i + a, j + b, k + d); return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w); };
  const fb = (x, y, z, o = 4) => { let a = 0, m = 0.5; for (let k = 0; k < o; k++) { a += m * (vn(x, y, z) * 2 - 1); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3; m *= 0.5; } return a; };
  // cells: the distance to the nearest grain's middle and to the next (their difference is 0 on a joint), and the grain's own number
  const cell = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9, id = 0; for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) for (let e = -1; e <= 1; e++) { const X = i + c, Y = j + d, Z = k + e, h = hsh(X, Y, Z), q = Math.hypot(X + h - x, Y + hsh(Y, Z, X) - y, Z + hsh(Z, X, Y) - z); if (q < a) { b = a; a = q; id = h; } else if (q < b) b = q; } return [a, b, id]; };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  // ------------------------------------------------------------------ the biomes
  // ground: the open ground's colour; bank, bankH, wide, wind: what is banked at the foot, how high, how far out, where it drifts; rock: the dark
  // rock of both [its colour, its deep parts, a stain]; dust: what is rubbed into it and lies in its hollows, how much; dress: DRESS below;
  // silver: how light the metal is (deeper where the ground is as pale as it is), steel: a tint of it; foot: the broken dark rock strewn round it, how much (else a pale dust); wet: how it shines
  const BIO = {
    desert: { ground: '#a07148', bank: ['#c39462', '#ab7a4f'], bankH: 0.5, wide: 0.9, wind: [0.5, 0.25], bounce: '#b06a38', rock: ['#2c2623', '#151211', '#4a3228'], dust: ['#b37d4e', 0.55], dress: 'sand', silver: 0.96 },
    jungle: { ground: '#537430', bank: ['#4a4426', '#51662c'], bankH: 0.26, wide: 0.7, wind: [0, 0.1], bounce: '#4d6a2a', rock: ['#2c2f2a', '#161816', '#45402f'], dust: ['#5d6640', 0.4], dress: 'moss', silver: 1 },
    polar: { ground: '#d8e4ee', bank: ['#e9f1f8', '#dbe7f2'], bankH: 0.42, wide: 1.0, wind: [0.45, 0.3], bounce: '#c9daea', rock: ['#262a34', '#12141a', '#3b3d48'], dust: ['#dfe8f2', 0.35], dress: 'snow', silver: 0.66, steel: [0.90, 0.985, 1.12], foot: ['#2b2f38', 0.78] },
    autumn: { ground: '#735b2d', bank: ['#5a4222', '#7a5a2c'], bankH: 0.26, wide: 0.75, wind: [0, 0.1], bounce: '#7a5526', rock: ['#2f2a26', '#171412', '#4c3a2a'], dust: ['#7a5c34', 0.45], dress: 'leaves', silver: 1 },
    savanna: { ground: '#aa8d57', bank: ['#c0a067', '#a58449'], bankH: 0.34, wide: 0.85, wind: [0.3, 0.2], bounce: '#a07c44', rock: ['#2e2722', '#161210', '#55392a'], dust: ['#b08f58', 0.5], dress: 'straw', silver: 0.95 },
    tropical: { ground: '#c8bb93', bank: ['#eadfbf', '#d8cba4'], bankH: 0.46, wide: 0.95, wind: [0.35, 0.3], bounce: '#cbb98a', rock: ['#2c2a28', '#141312', '#46403a'], dust: ['#d9cca6', 0.5], dress: 'coral', silver: 0.74, steel: [0.93, 0.99, 1.08], foot: ['#57514a', 0.62] },
    springs: { ground: '#b2a27e', bank: ['#d8ceb0', '#c29a52'], bankH: 0.36, wide: 0.9, wind: [0, 0.1], bounce: '#b59a62', rock: ['#2e2a26', '#161412', '#574126'], dust: ['#c7a85e', 0.45], dress: 'crust', silver: 0.9 },
    swamp: { ground: '#4b5631', bank: ['#2e2619', '#3a3a20'], bankH: 0.32, wide: 0.85, wind: [0, 0.1], bounce: '#3c4526', rock: ['#282922', '#121310', '#3d3a24'], dust: ['#40381f', 0.6], dress: 'slime', silver: 0.96, wet: 1 },
    volcanic: { ground: '#524d48', bank: ['#6d6761', '#4b4642'], bankH: 0.4, wide: 0.95, wind: [0.4, 0.2], bounce: '#4d3a30', rock: ['#241f1e', '#100d0d', '#472a20'], dust: ['#8b857e', 0.4], dress: 'ash', silver: 1 },
    lunar: { ground: '#78797e', bank: ['#8f9095', '#76777c'], bankH: 0.4, wide: 0.9, wind: [0, 0], bounce: '#77787d', rock: ['#2a2928', '#131313', '#403a36'], dust: ['#85868b', 0.22], dress: 'none', silver: 1.06 },
    alien: { ground: '#604982', bank: ['#4a3468', '#6a4f90'], bankH: 0.28, wide: 0.75, wind: [0, 0.1], bounce: '#6a4a92', rock: ['#28232e', '#131018', '#43305a'], dust: ['#5c4380', 0.4], dress: 'bloom', silver: 1 },
    hollow: { ground: '#4f485a', bank: ['#3b3346', '#544a60'], bankH: 0.3, wide: 0.8, wind: [0, 0.1], bounce: '#45385a', rock: ['#26232b', '#121016', '#3a2c48'], dust: ['#4a4058', 0.35], dress: 'pale', silver: 0.96, wet: 1 },
  }[B];
  for (const k of ['ground', 'bounce']) BIO[k] = lin(BIO[k]);
  for (const k of ['rock', 'bank']) BIO[k] = BIO[k].map(lin);
  const dust = lin(BIO.dust[0]), dustK = BIO.dust[1], pale = 0.3 * BIO.ground[0] + 0.6 * BIO.ground[1] + 0.1 * BIO.ground[2] > 0.3; // (pale ground: snow, coral sand)

  // ------------------------------------------------------------------ meshes: position, normal, colour (linear), emit (day), glow (night), gloss
  const parts = [], root = L.getRoot();
  /** Keep geometry g (indexed or not, normals made here unless `flat` has them) with its colours. o: { col(i) -> [r,g,b], spec, gloss, name, emit, glow } */
  function add(g, col, o = {}) {
    if (!o.normals) g.computeVertexNormals();
    const n = g.attributes.position.count;
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aEmit', new THREE.BufferAttribute(o.emit || new Float32Array(n * 3), 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(o.glow || new Float32Array(n * 3), 3));
    g.setAttribute('aSpec', new THREE.BufferAttribute(o.specA || new Float32Array(n * 3).map((_, i) => [o.spec ?? 0.05, o.gloss ?? 14, 0][i % 3]), 3)); // (shine, how small its highlight is, how much of it is metal)
    const p = { g, n, o }; parts.push(p); return p;
  }

  // ------------------------------------------------------------------ looking at the scene from one side: depth, as a height or for shade
  const ren = L.getRenderer(), depthM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(gl_FragCoord.z,0.,0.,1.); }' });
  function depthFrom(list, dir, half, res, look = [0, 0.8, 0]) {
    const sc = new THREE.Scene(); for (const p of list) { if (!p.dm) { p.dm = new THREE.Mesh(p.g, depthM); p.dm.frustumCulled = false; } sc.add(p.dm); }
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 40), d = v3(...dir).normalize();
    cam.up.set(0, 0, -1); if (Math.abs(d.y) < 0.2) cam.up.set(0, 1, 0);
    cam.position.set(...look).addScaledVector(d, 20); cam.lookAt(...look); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const rt = depthFrom.rt && depthFrom.rt.width === res ? depthFrom.rt : (depthFrom.rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const cc = new THREE.Color(); ren.getClearColor(cc); const ca = ren.getClearAlpha();
    ren.setRenderTarget(rt); ren.setClearColor(0xffffff, 1); ren.clear(); ren.render(sc, cam);
    const px = depthFrom.px && depthFrom.px.length === res * res * 4 ? depthFrom.px : (depthFrom.px = new Float32Array(res * res * 4)); ren.readRenderTargetPixels(rt, 0, 0, res, res, px);
    ren.setRenderTarget(null); ren.setClearColor(cc, ca);
    return { px, m: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, far: 39.9 };
  }
  /** How high what is built stands over each point of the ground: { at(x, z), n(x, z) } (0: open ground). */
  const HR = 640, HW = 5.2;
  function heights(list = parts) {
    const { px } = depthFrom(list, [0, 1, 0], HW, HR, [0, 0, 0]), h = new Float32Array(HR * HR);
    for (let i = 0; i < HR * HR; i++) h[i] = Math.max(0, 20 - (0.1 + px[i * 4] * 39.9)); // (row 0 is the near side: z = +HW)
    return field(h);
  }
  function field(h) {
    const at = (x, z) => { const u = (x + HW) / (2 * HW) * HR - 0.5, v = (HW - z) / (2 * HW) * HR - 0.5, i = cl(Math.floor(u), 0, HR - 2), j = cl(Math.floor(v), 0, HR - 2), a = cl(u - i), b = cl(v - j), o = j * HR + i; return mix(mix(h[o], h[o + 1], a), mix(h[o + HR], h[o + HR + 1], a), b); };
    const n = (x, z, e = 0.05) => { const a = v3(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)); return a.normalize(); };
    return { h, at, n };
  }
  /** A field gone over with a soft brush of `r` units (three box passes). */
  function blur(h, r) {
    const n = HR, k = Math.max(1, Math.round(r / (2 * HW) * HR)); let a = Float32Array.from(h), b = new Float32Array(n * n);
    for (let pass = 0; pass < 3; pass++) for (const [s, t] of [[1, n], [n, 1]]) { for (let l = 0; l < n; l++) { let q = 0; const o = l * t; for (let i = -k; i <= k; i++) q += a[o + cl(i, 0, n - 1) * s]; for (let i = 0; i < n; i++) { b[o + i * s] = q / (2 * k + 1); q += a[o + Math.min(n - 1, i + k + 1) * s] - a[o + Math.max(0, i - k) * s]; } } [a, b] = [b, a]; }
    return a;
  }

  // ------------------------------------------------------------------ rock
  /** A ball of n x n corners a side, all one skin. */
  const balls = {};
  const ball = (d) => { if (!balls[d]) { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); balls[d] = mergeVertices(g); } return balls[d].clone(); };
  /**
   * A broken block: a ball with flat faces cut on it, its edges chipped, its skin roughened, its beds and cracks worn in.
   * o: x, y, z where its middle is; s [sx, sy, sz] half its size; rot; cuts (the faces: [normal, distance]) or blocky (0 lumpy to 1
   * squared); beds (how many a unit), bedK (how deep the joints), crack, rough, d (fineness), tone(q) -> colour.
   */
  function rock(o) {
    const g = ball(Math.max(5, Math.round((o.d ?? 70) * Math.sqrt(QL)))), p = g.attributes.position, N = p.count, s = o.seed ?? R(5, 90), [sx, sy, sz] = o.s, rot = o.rot ?? R(0, 6.28), ct = Math.cos(rot), st = Math.sin(rot);
    const tlt = o.tilt ?? 0.12, tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(R(-tlt, tlt), 0, R(-tlt, tlt)));
    let cuts = o.cuts;
    if (!cuts) { // sides all round, a top, and a few corners knocked off
      const k = o.sides ?? 5, a0 = R(0, 6.28); cuts = [[v3(R(-0.14, 0.14), 1, R(-0.14, 0.14)).normalize(), R(0.62, 0.74)]];
      for (let i = 0; i < k; i++) { const a = a0 + (i + R(-0.24, 0.24)) / k * 2 * PI; cuts.push([v3(Math.cos(a), R(-0.05, 0.34), Math.sin(a)).normalize(), R(0.66, 0.84)]); }
      for (let i = 0; i < (o.corners ?? 6); i++) { const a = R(0, 6.28); cuts.push([v3(Math.cos(a), R(0.35, 1.1), Math.sin(a)).normalize(), R(0.72, 0.9)]); }
    }
    const joints = Array.from({ length: Math.round((o.crack ?? 1) * 1.4 + (o.s[0] > 1.5 ? 1 : 0)) }, () => { const a = o.s[0] * 17 + R(-0.4, 0.4), e = R(-0.5, 0.5); return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), R(-0.45, 0.45) * sx, R(5, 90), R(0.5, 1)]; }); // (cracks run along planes through it, much the same way, wandering a little)
    const beds = o.beds ?? 0, bedK = o.bedK ?? 1, crack = o.crack ?? 1, rough = o.rough ?? 1, big = Math.max(sx, sy, sz), fit = Math.min(1, 0.25 + big * 0.42), n = v3(0, 0, 0), dents = new Float32Array(N), col = new Float32Array(N * 3), emit = o.emit ? new Float32Array(N * 3) : null, glow = o.emit ? new Float32Array(N * 3) : null, specA = o.specAt ? new Float32Array(N * 3) : null, info = new Array(o.emit ? N : 0);
    const P = v3(0, 0, 0), y0 = o.y ?? 0;
    for (let i = 0; i < N; i++) {
      n.fromBufferAttribute(p, i).normalize(); let q = 1, q2 = 1.3, fy = 0;
      for (const [f, h] of cuts) { const t = n.dot(f); if (t > 0.04) { const e = h / t; if (e < q) { q2 = q; q = e; fy = f.y; } else if (e < q2) q2 = e; } }
      if (n.y < 0) { const hl = Math.hypot(n.x, n.z) || 1e-3, hx = n.x / hl, hz = n.z / hl; q = 1; for (const [f, h] of cuts) { const t = hx * f.x + hz * f.z; if (t > 0.04) q = Math.min(q, h / t); } const w = q * Math.min(1, hl * 1.6) * (1 - 0.10 * n.y); P.set(hx * w * sx, n.y * sy, hz * w * sz); q2 = q + 1; } // (below its middle it goes straight down into the ground: no block hangs over)
      else P.set(n.x * q * sx, n.y * q * sy, n.z * q * sz);
      const X = P.x + s, Y = P.y, Z = P.z + s * 0.7, a = fb(X * 0.8, Y * 0.9, Z * 0.8, 3), b = fb(X * 2.7, Y * 3.1, Z * 2.7, 4), c = fb(X * 9, Y * 9, Z * 9, 3);
      const edge = sm(0.09, 0, q2 - q), chip = edge * sm(-0.05, 0.3, fb(X * 2.1 + 5, Y * 2.1, Z * 2.1, 3)); // (its edges knocked off here and there)
      // beds: each stands out or back a little, with a joint worn in between
      let bed = 0, out = 0, bid = 0;
      if (beds) { const by = Y * beds + 0.55 * a + 0.22 * b + s, bi = Math.floor(by), bf = by - bi; bid = hsh(bi, 7, Math.floor(s)); bed = Math.max(sm(0.11, 0, bf), sm(0.89, 1, bf)) * (0.35 + 0.65 * hsh(Math.round(by), 3, 1)) * sm(0.93, 0.6, fy); out = (bid - 0.5) * sm(0.9, 0.55, fy); } // (its beds show on its sides, not on its top)
      let ck = 0; for (const [jx, jy, jz, jd, js, jk] of joints) { const dj = Math.abs(P.x * jx + P.y * jy + P.z * jz - jd + 0.34 * fb(X * 0.7 + js, Y * 0.7, Z * 0.7, 2) + 0.07 * fb(X * 3 + js, Y * 3, Z * 3, 2)); if (dj < 0.05) ck = Math.max(ck, sm(0.045, 0.004, dj) * jk * sm(-0.3, 0.05, fb(X * 0.6 + js, Y * 0.6, Z * 0.6 + js, 2))); }
      const ck2 = 0;
      let dq = fit * (rough * (0.10 * a + 0.055 * b + 0.022 * c) - 0.10 * chip - (0.10 * bed * bedK) + 0.10 * out * bedK - 0.16 * ck - 0.07 * ck2);
      let m = null; if (o.shape) { m = o.shape(P.x, P.y, P.z, s); dq += m.push; }
      const k = 1 + dq / (0.35 * big + 0.65 * P.length() + 0.05) * Math.min(1, big);
      dents[i] = cl(0.72 + b * 0.35 + c * 0.55 - ck * 0.75 - ck2 * 0.4 - bed * 0.4 * bedK + 0.34 * edge * (1 - chip), 0, 1.3);
      P.multiplyScalar(k).applyQuaternion(tilt); const x = P.x * ct - P.z * st + o.x, z = P.x * st + P.z * ct + o.z; p.setXYZ(i, x, P.y + y0, z);
      if (info.length) info[i] = m; if (beds) col[i * 3] = bid, col[i * 3 + 1] = bed; // (kept for the tone below)
    }
    g.computeVertexNormals(); const nr = g.attributes.normal;
    for (let i = 0; i < N; i++) {
      const q = { x: p.getX(i), y: p.getY(i), z: p.getZ(i), ny: nr.getY(i), nx: nr.getX(i), nz: nr.getZ(i), d: dents[i], s, bid: col[i * 3], bed: col[i * 3 + 1], m: info[i] }, c = o.tone(q);
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      if (emit && q.m) { const [e, gl] = o.emit(q); emit.set(e, i * 3); glow.set(gl, i * 3); }
      if (specA) specA.set(o.specAt(q), i * 3);
    }
    return add(g, col, { normals: true, spec: o.spec, gloss: o.gloss, emit, glow, specA, name: 'rock' });
  }
  /** Rubble round the foot: n bits between d0 and d1 of the way out to the tile's edge, smaller the farther. */
  function rubble(n, tone, r0, r1, o = {}) {
    const H = heights();
    for (let k = 0, t = 0; k < n && t < n * 30; t++) {
      const a = R(0, 2 * PI), d = R(o.d0 ?? 1.6, o.d1 ?? 3.95), x = Math.cos(a) * d * 1.0, z = Math.sin(a) * d * 0.95 + (o.z ?? 0.45), y = H.at(x, z);
      if (y > 0.12 || Math.abs(x) > 3.95 || z > 3.8 || z < -3.6) continue;
      let near = 9; for (let b = 0; b < 8; b++) for (const e of [0.25, 0.6, 1.1]) if (H.at(x + Math.cos(b * 0.785) * e, z + Math.sin(b * 0.785) * e) > 0.3) near = Math.min(near, e);
      if (near > 5 && rnd() < 0.86) continue; // (most of it lies where it fell, against the rock)
      const r = mix(r0, r1, rnd() ** 2.2) * (near > 1 ? 0.6 : 1); k++;
      rock({ x, z, y: r * 0.12, s: [r * R(0.9, 1.3), r * R(0.55, 0.85), r * R(0.8, 1.1)], d: r > 0.2 ? 20 : 11, sides: 4, corners: 4, crack: 0, rough: 0.5 * r / 0.25, tilt: 0.4, tone });
    }
  }

  // ------------------------------------------------------------------ what settles: a skin laid over the rock from above
  /**
   * thick(x, z, h, n, under, lee) -> how deep it lies there (0 or less: none): h the height, n the way it faces, under how far below the
   * rock round it (a crack), lee how far below what stands near (at the foot of a step). It is laid as it falls: over the small cracks (the rock's height
   * smoothed by `over` units), thinning to nothing at a steep edge, so its rim is where it would really end.
   */
  function settle(thick, colour, o = {}) {
    const H0 = heights(o.on || parts), Hs = field(blur(H0.h, o.over ?? 0.05)), Hw = field(blur(H0.h, o.wide ?? 0.12)), Hq = field(blur(H0.h, 0.42)), step = (o.step ?? 0.034) / Math.sqrt(QL), n = Math.ceil(8.8 / step), P = new Float32Array((n + 1) * (n + 1) * 3), T = new Float32Array((n + 1) * (n + 1)), col = new Float32Array(P.length), idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = -4.4 + i * step, z = -4.4 + j * step, k = j * (n + 1) + i, h = H0.at(x, z), hs = Hs.at(x, z), nn = Hw.n(x, z, 0.07); let t = -1;
      if (h > (o.min ?? 0.12)) { const under = hs - h; t = thick(x, z, h, nn, under, Hq.at(x, z) - h); if (h - hs > 0.12 || Math.abs(under) > 0.4) t = -1; }
      T[k] = t; P[k * 3] = x; P[k * 3 + 1] = t > 0 ? Math.max(h, mix(h, hs, 0.8)) + t : h - 0.03; P[k * 3 + 2] = z;
      const c = colour(x, z, t, nn); col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1, hi = Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1], P[d * 3 + 1]), lo = Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1], P[d * 3 + 1]); if ((T[a] > 0) + (T[b] > 0) + (T[c] > 0) + (T[d] > 0) < 1 || hi - lo > (o.drop ?? 0.3)) continue; idx.push(a, c, b, b, c, d); }
    if (!idx.length) return null;
    // (only the corners that are used)
    const map = new Map(), Q3 = [], C3 = []; const ix = idx.map((k) => { let m = map.get(k); if (m === undefined) { m = map.size; map.set(k, m); Q3.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); C3.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); } return m; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q3, 3)); g.setIndex(ix);
    return add(g, new Float32Array(C3), { spec: o.spec ?? 0.02, gloss: o.gloss ?? 8, name: 'settled' });
  }

  // ------------------------------------------------------------------ small plants
  function strips(list, colour, o = {}) { // each: a run of points with half widths; two faces wide, folded a little down its middle
    const P = [], K = [], I = [];
    for (const { pts, w, c, fold = 0.25 } of list) { const b = P.length / 3; pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(0, i - 1)], d = v3(q[0] - r[0], q[1] - r[1], q[2] - r[2]).normalize(), sd = v3(0, 1, 0).cross(d); if (sd.length() < 0.05) sd.set(1, 0, 0); sd.normalize(); const u = sd.clone().cross(d).multiplyScalar(-1); if (u.y < 0) u.multiplyScalar(-1);
        for (const e of [-1, 0, 1]) { P.push(p[0] + sd.x * e * w[i] + u.x * -Math.abs(e) * fold * w[i], p[1] + sd.y * e * w[i] + u.y * -Math.abs(e) * fold * w[i], p[2] + sd.z * e * w[i] + u.z * -Math.abs(e) * fold * w[i]); const f = colour(c, i / (pts.length - 1), e); K.push(...f); } });
      for (let i = 0; i < pts.length - 1; i++) for (const e of [0, 1]) { const a = b + i * 3 + e; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    return add(g, new Float32Array(K), { normals: true, spec: o.spec ?? 0.02, gloss: 14, name: 'leaf' });
  }
  /** A fern: a rosette of arching fronds, each with its pairs of leaflets. a0, a1: the way it is open to (against a rock it only grows out). */
  function fern(x, y, z, r, n, a0 = 0, a1 = 6.283) {
    const L1 = [], L2 = [];
    for (let k = 0; k < n; k++) {
      const a = mix(a0, a1, (k + R(0.15, 0.85)) / n), len = r * R(0.75, 1.1), rise = R(0.32, 0.6) * r, pts = [], w = [], tone = R(0.75, 1.2), bend = R(-0.25, 0.25);
      for (let i = 0; i <= 9; i++) { const t = i / 9, aa = a + bend * t; pts.push([x + Math.cos(aa) * len * t, y + rise * Math.sin(t * 2.5) * (1 - 0.35 * t) + 0.02, z + Math.sin(aa) * len * t]); w.push(0.018 * (1 - 0.7 * t)); }
      L1.push({ pts, w, c: tone * 0.8 });
      for (let i = 1; i <= 17; i++) { const t = i / 18, q = t * 9, i0 = Math.min(8, Math.floor(q)), f = q - i0, p = [0, 1, 2].map((e) => mix(pts[i0][e], pts[i0 + 1][e], f)), pl = len * 0.33 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) ** 0.8 * (1 - 0.35 * t); if (pl < 0.02) continue; const aa = a + bend * t;
        for (const sd of [-1, 1]) { const b = aa + sd * 1.12, pw = Math.max(0.02, len * 0.034); L2.push({ pts: [p, [p[0] + Math.cos(b) * pl * 0.5, p[1] + 0.01, p[2] + Math.sin(b) * pl * 0.5], [p[0] + Math.cos(b) * pl, p[1] - pl * 0.22, p[2] + Math.sin(b) * pl]], w: [pw, pw * 0.95, 0.006], c: tone * R(0.88, 1.1), fold: 0.3 }); } }
    }
    const ga = lin('#25521a'), gb = lin('#4f8a2c'); strips(L1, (c) => mul3(ga, c)); strips(L2, (c, t) => mul3(mix3(ga, gb, 0.3 + 0.5 * t), c));
  }
  /** Tufts of grass: n blades out of each of `spots`. */
  function grass(spots, n, r, ca, cb) {
    const L1 = []; for (const [x, y, z] of spots) for (let k = 0; k < n; k++) { const a = R(0, 6.28), l = r * R(0.5, 1.1), b = [x + R(-0.1, 0.1), y, z + R(-0.1, 0.1)], h = l * R(0.6, 1.0), o2 = l * R(0.4, 0.8); L1.push({ pts: [0, 0.4, 0.75, 1].map((t) => [b[0] + Math.cos(a) * o2 * t * t, b[1] + h * t * (1 - 0.3 * t), b[2] + Math.sin(a) * o2 * t * t]), w: [0.022, 0.024, 0.016, 0.004], c: R(0.75, 1.25) }); }
    strips(L1, (c, t) => mul3(mix3(ca, cb, t), c));
  }
  /** Points at the rocks' feet, `n` of them, the way out from the rock known: [x, z, angle]. keep(x, z): only there. */
  function feet(n, keep = () => true) {
    const H = heights(), F = field(blur(H.h.map((h) => (h > 0.25 ? 1 : 0)), 0.22)), out = [];
    for (let t = 0; t < 6000 && out.length < n; t++) { const x = R(-3.6, 3.6), z = R(-3.2, 3.6), f = F.at(x, z); if (H.at(x, z) > 0.1 || f < 0.12 || f > 0.4 || !keep(x, z)) continue; if (out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.75)) continue; const e = 0.12, gx = F.at(x - e, z) - F.at(x + e, z), gz = F.at(x, z - e) - F.at(x, z + e); out.push([x, z, Math.atan2(gz, gx)]); }
    return out;
  }

  // ------------------------------------------------------------------ solids with true flat faces (crystals): cut out of a box by planes
  /** The faces of the solid inside all `planes` ([nx, ny, nz, d]: n.p <= d): [{ n, pts }]. */
  function solid(planes, big = 12) {
    let F = []; const c = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const n of c) { const a = v3(...n), u = Math.abs(n[1]) ? v3(1, 0, 0) : v3(0, 1, 0), w = a.clone().cross(u), o = a.clone().multiplyScalar(big); F.push({ n: a, id: -1, pts: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => o.clone().addScaledVector(u, i * big).addScaledVector(w, j * big)) }); }
    planes.forEach((q, id) => {
      const n = v3(q[0], q[1], q[2]), k = n.length(); n.divideScalar(k); const d = q[3] / k, G = [], rim = [];
      for (const f of F) { const o = []; for (let i = 0; i < f.pts.length; i++) { const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length], da = n.dot(a) - d, db = n.dot(b) - d; if (da <= 1e-7) o.push(a); if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) { const m = a.clone().lerp(b, da / (da - db)); o.push(m); rim.push(m); } else if (Math.abs(da) <= 1e-7) rim.push(a); } if (o.length > 2) G.push({ ...f, pts: o }); }
      if (rim.length > 2 && G.length !== 0) { const m = rim.reduce((a, b) => a.add(b), v3(0, 0, 0)).divideScalar(rim.length), u = (Math.abs(n.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)).cross(n).normalize(), w = n.clone().cross(u); const a = rim.map((p) => { const e = p.clone().sub(m); return [Math.atan2(e.dot(w), e.dot(u)), p]; }).sort((p, r) => p[0] - r[0]), o = []; for (const [, p] of a) if (!o.length || o[o.length - 1].distanceTo(p) > 1e-5) o.push(p); if (o.length > 2) G.push({ n, id, pts: o }); }
      F = G;
    });
    return F.filter((f) => f.id >= 0);
  }
  /** Cut a face's triangles down to `e` units a side. */
  function fine(pts, e, out) {
    const go = (a, b, c, dep) => { const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a), m = Math.max(ab, bc, ca); if (m < e || dep > 13) { out.push(a, b, c); return; } if (m === ab) { const q = a.clone().lerp(b, 0.5); go(a, q, c, dep + 1); go(q, b, c, dep + 1); } else if (m === bc) { const q = b.clone().lerp(c, 0.5); go(a, b, q, dep + 1); go(a, q, c, dep + 1); } else { const q = c.clone().lerp(a, 0.5); go(a, b, q, dep + 1); go(q, b, c, dep + 1); } };
    for (let i = 1; i < pts.length - 1; i++) go(pts[0], pts[i], pts[i + 1], 0);
  }
  // ------------------------------------------------------------------ the dark rock both stand in
  const [K0, K1, K2] = BIO.rock;
  const lie = (q, k = 1) => sm(0.55, 0.92, q.ny) * sm(-0.15, 0.3, fb(q.x * 1.1 + 3, 1, q.z * 1.1 + 9, 3)) * k;                 // (dust in the hollows of what faces up)
  const low = (q, h) => sm(h * (0.5 + 0.9 * (0.5 + fb(q.x * 1.6, 2, q.z * 1.6, 3))), 0, q.y);                                   // (and rubbed up from the ground)
  const darkTone = (q) => { const f = fb(q.x * 0.8 + q.s, q.y, q.z * 0.8, 4), g = fb(q.x * 2.6 + 9, q.y * 2.6 + q.s, q.z * 2.6, 4); let c = mix3(K0, K1, cl(0.35 + g * 1.3)); c = mix3(c, K2, sm(0.05, 0.35, f + 0.3 * g) * 0.6); c = mul3(c, 0.45 + 0.8 * q.d); c = mix3(c, dust, dustK * 0.7 * lie(q)); return mix3(c, dust, dustK * low(q, 0.4)); };
  const wetS = BIO.wet ? 0.13 : 0;

  // =================================================================== Uranium
  const lamps = []; // what throws the green light: [x, y, z, how much]
  if (U) {
    // the outcrop: blocks broken apart round a hollow; the cracks between them (lines on the ground plan) are where it all grows
    const plan = [
      { blocks: [[-1.55, 1.25, [1.45, 0.72, 0.95], 0.3], [1.45, 1.35, [1.5, 0.66, 0.9], 2.7], [-2.25, -0.45, [1.15, 0.85, 1.1], 1.2], [2.25, -0.35, [1.2, 0.92, 1.15], 0.6], [0.1, -1.35, [1.7, 0.72, 0.9], 0.1], [0, 0.25, [1.5, 0.55, 1.0], 0.9]],
        cracks: [[-3.0, 0.45, -1.2, 0.35], [-1.2, 0.35, 0.1, 0.15], [0.1, 0.15, 1.3, 0.5], [1.3, 0.5, 3.0, 0.6], [0.1, 0.15, -0.1, 2.0], [-1.2, 0.35, -1.3, -1.5], [1.3, 0.5, 1.2, -1.4]],
        fans: [[0.0, 0.2, 7, 3.75, 0.52, 74, 0]] },
      { blocks: [[-1.1, 1.3, [1.5, 0.7, 0.9], 1.9], [1.7, 1.45, [1.25, 0.6, 0.8], 0.4], [-2.5, -0.1, [1.0, 0.8, 1.05], 0.2], [0.95, -1.0, [1.35, 0.95, 1.05], 2.2], [2.75, 0.1, [0.95, 0.75, 0.95], 1.0], [-0.9, -1.4, [1.4, 0.75, 0.85], 0.4], [-0.6, 0.15, [1.3, 0.5, 0.85], 0.7], [1.7, 0.5, [0.9, 0.42, 0.6], 0.2]],
        cracks: [[-3.0, 0.85, -1.6, 0.35], [-1.6, 0.35, -0.6, 0.1], [-0.6, 0.1, 0.4, 0.6], [0.4, 0.6, 1.8, 0.55], [1.8, 0.55, 3.2, 1.1], [0.4, 0.6, 0.5, 2.1], [-0.6, 0.1, 0.1, -1.6]],
        fans: [[-0.75, 0.15, 6, 3.45, 0.49, 64, -9], [1.85, 0.5, 4, 2.15, 0.35, 58, 14]] },
      { blocks: [[1.25, 1.35, [1.55, 0.7, 0.9], 1.2], [-1.75, 1.4, [1.2, 0.62, 0.85], 2.5], [2.45, -0.4, [1.1, 0.88, 1.1], 0.9], [-0.95, -1.05, [1.3, 0.9, 1.0], 0.3], [-2.75, 0.0, [0.95, 0.7, 0.95], 1.6], [1.0, -1.45, [1.35, 0.75, 0.85], 2.0], [0.6, 0.2, [1.35, 0.5, 0.9], 0.5], [-1.75, 0.5, [0.9, 0.4, 0.6], 0.2]],
        cracks: [[3.1, 0.7, 1.7, 0.4], [1.7, 0.4, 0.6, 0.1], [0.6, 0.1, -0.5, 0.6], [-0.5, 0.6, -1.8, 0.55], [-1.8, 0.55, -3.2, 1.0], [-0.5, 0.6, -0.3, 2.1], [0.6, 0.1, 0.0, -1.5]],
        fans: [[0.75, 0.15, 6, 3.6, 0.5, 66, 8], [-1.85, 0.5, 4, 2.3, 0.36, 60, -14]] },
    ][V - 1];
    const seam = (x, z) => { let d = 9; for (const [a, b, c, e] of plan.cracks) { const ux = c - a, uz = e - b, t = cl(((x - a) * ux + (z - b) * uz) / (ux * ux + uz * uz)); d = Math.min(d, Math.hypot(x - a - ux * t, z - b - uz * t)); } return d; };
    const S1 = 40 + V * 23, ya = lin('#cfd62e'), yb = lin('#86b41c'), yc = lin('#3f5c10'), yd = lin('#e2c445');
    // how thick the crust lies: fat along the cracks, in scabs farther out
    const crust = (x, y, z) => sm(0.62, 0.05, seam(x + 0.3 * fb(x * 1.3, y, z * 1.3 + S1, 2), z + 0.3 * fb(x * 1.3 + 9, y, z * 1.3 + S1, 2)) - 0.42 * fb(x * 1.7 + S1, y * 1.7, z * 1.7, 3)) - 0.35 * sm(0.3, 0.9, y) ;
    plan.blocks.forEach(([x, z, s, rot], i) => { reseed(10 + i); const y = -0.03, S2 = s.map((k) => k * 1.16), ct = Math.cos(rot), st = Math.sin(rot);
      rock({ x, z, y, s: S2, rot, tilt: 0.16, d: 26 + s[0] * 30, crack: 1.1, sides: 5, corners: 8, rough: 1.1,
        shape: (px, py, pz) => { const X = px * ct - pz * st + x, Z = px * st + pz * ct + z, k = crust(X, py, Z), on = sm(0.12, 0.45, k), g = cell(X * 5.2, py * 5.2 + S1, Z * 5.2), kid = 0.35 * fb(X * 2.2, py * 2.2 + 4, Z * 2.2, 3); return { k, on, g, push: on * (0.10 * (0.75 - g[0]) + 0.05 * (g[2] - 0.5)) + 0.10 * Math.max(0, kid) * (1 - on) }; }, // (the rock itself in kidneys, as pitchblende grows)
        tone: (q) => { const c0 = mul3(darkTone(q), 0.46), m = q.m, stain = sm(-0.25, 0.25, m.k) * (1 - m.on); let c = mix3(yb, ya, cl(0.35 + 1.4 * fb(q.x * 2.3, q.y * 2.3, q.z * 2.3 + 7, 3) + 0.5 * (m.g[2] - 0.5))); c = mix3(c, yd, sm(0.75, 0.95, m.g[2]) * 0.5); c = mix3(c, yc, sm(0.10, 0.0, m.g[1] - m.g[0]) * 0.75); c = mul3(c, 0.45 + 0.62 * q.d); return mix3(mix3(c0, yc, stain * 0.6), c, m.on * 0.92); },
        emit: (q) => { const e = q.m.on * (0.5 + 0.8 * sm(0.2, 0.0, seam(q.x, q.z))); return [mul3([0.30, 0.52, 0.03], e * 0.20), mul3([0.30, 0.62, 0.04], e * 0.42)]; },
        specAt: (q) => (q.m.on > 0.5 ? [0.10, 26, 0] : [0.07 + wetS * 0.6, 26, 0]) }); });
    reseed(40); rubble(9, darkTone, 0.09, 0.32);
    reseed(41); rubble(4, (q) => mul3(mix3(yb, yc, cl(0.3 + fb(q.x * 3, q.y * 3, q.z * 3, 3) * 1.5)), 0.5 + 0.6 * q.d), 0.08, 0.16, { d1: 3.2 });

    // ---- the crystals: each a sharp splinter of four to six unequal sides drawn out to a point, no two alike
    const H = heights(), P = [], NR = [], K = [], E = [], G = [], SP = [], sunD = v3(...SUN).normalize(), view = v3(0, -Math.sin(EL * PI / 180), -Math.cos(EL * PI / 180));
    const refr = (d, n, e) => { const c = -n.dot(d), k = 1 - e * e * (1 - c * c); return k < 0 ? null : d.clone().multiplyScalar(e).addScaledVector(n, e * c - Math.sqrt(k)); };
    function shard(x, z, r, len, dir, o = {}) {
      const h = o.y ?? H.at(x, z), sink = o.sink ?? 0.5, base = v3(x, h - sink * r - 0.05, z), up = dir.clone().normalize(), u = (Math.abs(up.y) < 0.95 ? v3(0, 1, 0) : v3(0, 0, 1)).cross(up).normalize(), w = up.clone().cross(u), total = len + sink * r, k = o.sides ?? pick([5, 6, 6, 6]), tw = R(0, 6.28), flat = R(0.68, 1), fa = R(0, 3.14), pl = [];
      const nw = (a, e) => u.clone().multiplyScalar(Math.cos(a) * Math.cos(e)).addScaledVector(w, Math.sin(a) * Math.cos(e)).addScaledVector(up, Math.sin(e)), side = [];
      const taper = R(0.0, 0.035), sharp = R(0.34, 0.6), cut = o.cut; // (it narrows all the way, then runs out in a long point; or it is broken off)
      for (let i = 0; i < k; i++) { const a = tw + (i + R(-0.16, 0.16)) * 2 * PI / k, rr = r * R(0.82, 1.05) * Math.hypot(Math.cos(a - fa), flat * Math.sin(a - fa)); side.push([nw(a, taper), rr * Math.cos(taper) + 0, a, rr]); }
      const all = side.map(([n, d]) => [n, d]), nSide = k;
      if (cut) { all.push([nw(R(0, 6.28), R(0.75, 1.1)), 0]); const n = all[all.length - 1][0]; all[all.length - 1][1] = up.dot(n) * total * cut; const m = nw(R(0, 6.28), R(0.9, 1.3)); all.push([m, up.dot(m) * total * cut * 1.05]); }
      else for (let i = 0; i < k; i++) { const [, , a] = side[i], e = sharp * R(0.8, 1.25), n = nw(a + R(-0.12, 0.12), e); all.push([n, up.dot(n) * total * (i % 2 ? R(0.86, 1.05) : R(0.97, 1.03))]); }
      const bev = r * 0.03; for (let i = 0; i < k; i++) { const a = side[i], b = side[(i + 1) % k], n = a[0].clone().add(b[0]), l = n.length(); all.push([n.divideScalar(l), (a[1] + b[1]) / l - bev]); } // (worn edges: narrow faces that catch the light)
      const bevel0 = all.length - k; for (const [n, d] of all) pl.push([n.x, n.y, n.z, d]); pl.push([-up.x, -up.y, -up.z, 0.02]);
      const F = solid(pl), nrm = pl.map((q) => v3(q[0], q[1], q[2])), dd = pl.map((q) => q[3]), last = pl.length - 1, sd = R(0, 90), eta = 1 / 1.58, facet = nrm.map((q) => R(0.62, 1.12) * (0.52 + 0.95 * Math.max(0, 0.5 + 0.5 * (-0.86 * q.x + 0.25 * q.y - 0.44 * q.z)) ** 1.5)), age = R(0.88, 1.1), clear = o.clear ?? R(0.45, 1), deep = o.deep ?? R(0, 1);
      for (const f of F) {
        if (f.id === last) continue;
        const n = f.n, bevel = f.id >= bevel0, snapd = cut && f.id >= nSide && !bevel, away = n.dot(view) > 0.02, tr = []; fine(f.pts, away ? 9 : (0.045 + 0.02 * r) / Math.sqrt(QL), tr);
        for (let t = 0; t < tr.length; t += 3) { const a = tr[t], b = tr[t + 1], c = tr[t + 2], flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0;
          for (const p of flip ? [a, c, b] : [a, b, c]) {
            const y = p.dot(up) / total, wp = p.clone().add(base), ang = f.id < nSide ? p.dot(up.clone().cross(n)) / r : 0, stri = f.id < nSide ? vn(ang * 7 + sd + f.id * 9, y * 1.2, 1) - 0.5 : 0; P.push(wp.x, wp.y, wp.z);
            const wob = snapd ? 0.55 : 0.05, nn = wob ? n.clone().add(v3(fb(wp.x * 6 + sd, wp.y * 6, wp.z * 6, 2), fb(wp.x * 6, wp.y * 6 + sd, wp.z * 6, 2), fb(wp.x * 6, wp.y * 6, wp.z * 6 + sd, 2)).multiplyScalar(wob)).normalize() : n; NR.push(nn.x, nn.y, nn.z);
            // through it, in by this face to the far side (b/land_deposits.js, prism): lit where the sun comes in at its back, deeper the farther the way
            const d = refr(view, n, eta) || view; let e1 = 1e9, e2 = 1e9, id = 0; for (let m = 0; m < nrm.length; m++) { const v = nrm[m].dot(d); if (v > 1e-6) { const s = (dd[m] - nrm[m].dot(p)) / v; if (s > 1e-5) { if (s < e1) { e2 = e1; e1 = s; id = m; } else if (s < e2) e2 = s; } } }
            const root0 = id === last, back = root0 ? 0.34 : 0.2 + 1.0 * Math.max(0, nrm[id].dot(sunD)) ** 1.2 * facet[id], thin = Math.exp(-e1 / (1.35 * r)), rib = root0 ? 0 : sm(0.15 * r, 0.0, e2 - e1) * 0.42, wave = 0.72 + 0.95 * fb((p.x + d.x * e1 * 0.5) * 2 / (r + 0.3) + sd, (p.y + d.y * e1 * 0.5) * 1.1, (p.z + d.z * e1 * 0.5) * 2 / (r + 0.3), 3), lum = cl((back * (0.45 + 0.75 * thin) + rib) * wave, 0, 1.3);
            const N1 = fb(wp.x * 2.6 + sd, wp.y * 2.6, wp.z * 2.6, 3), veil = sm(0.05, 0.0, Math.abs(fb(wp.x * 1.4 + sd, wp.y * 1.4 + 5, wp.z * 1.4, 3))) * 0.6, cloud = snapd ? 0.8 : cl(sm(0.5, 0.02, y + 0.2 * N1) * (1.1 - clear * 0.5) + veil * 0.55 * sm(0.95, 0.4, y));
            const tipK = sm(0.4, 1.0, y), body = mul3(mix3(mix3([0.16, 0.42, 0.015], [0.07, 0.33, 0.03], deep), [0.52, 0.92, 0.12], tipK * tipK * 0.8), age), milk = mul3([0.40, 0.62, 0.10], 0.8 + 0.7 * N1);
            const hue = mix3(mix3([0.13, 0.58, 0.0], [0.03, 0.46, 0.03], deep), [0.56, 1.12, 0.10], cl(thin * 0.85 + rib * 0.8 + tipK * 0.45)), k2 = (1 - cloud * 0.55) * (0.62 + 0.45 * clear + 0.45 * tipK), alb = mix3(body, milk, cloud * 0.85), ed = bevel ? 0.3 : 0.0;
            const heart = 0.55 * Math.exp(-((y - 0.16) ** 2) * 14); // (and by day too, a light low inside it)
            const fe = (0.36 + 0.80 * facet[f.id]) * (1 + 0.5 * stri); K.push(...mul3(mix3(alb, [0.86, 1.0, 0.52], ed), mix(0.5, 0.85, cloud) * fe)); const lk = lum ** 1.35 * k2 * 4.4 * fe; E.push(hue[0] * lk + 0.36 * heart * fe, hue[1] * lk + 0.75 * heart * fe, hue[2] * lk + 0.03 * heart); SP.push(bevel ? 0.5 : 0.28 - 0.16 * cloud, bevel ? 20 : 70, 0);
            // at night: brightest in the root, running up through it, held by the clouds, caught by the edges and the point
            const run = 1.0 * Math.exp(-((y - 0.12) ** 2) * 8) + 0.16 + 0.42 * tipK ** 3, gl = run * (0.24 + 1.0 * lum + 0.30 * cloud) * (0.8 + (facet[f.id] - 1) * 2.0 + (bevel ? 0.35 : 0)) * (0.6 + 0.6 * clear), gc = mix3([0.22, 0.72, 0.02], [0.72, 1.0, 0.12], cl(tipK * 0.6 + 0.5 * lum)); G.push(gc[0] * gl, gc[1] * gl, gc[2] * gl);
          } }
      }
      const g = r * r * len * (cut ? cut * 0.8 : 1); if (r > 0.12) { lamps.push([base.x + up.x * len * 0.25, base.y + up.y * len * 0.25 + 0.25, base.z + up.z * len * 0.25 + r, g * 0.6]); lamps.push([base.x + up.x * len * 0.7, base.y + up.y * len * 0.7 + 0.2, base.z + up.z * len * 0.7 + r, g * 0.4]); }
    }
    // the fans: long ones side by side, leaning back and out from one root; as it is dug they go from the outside in, each leaving its stump
    const DEG = PI / 180;
    plan.fans.forEach(([x, z, n, len, r, open, turn], f) => {
      const gone = LEFT >= 4 ? [] : [5, 4, 1, 0, 3, 6].slice(0, { 3: 2, 2: 4, 1: 6 }[LEFT]); // (which of v=1's seven are dug)
      for (let i = 0; i < n; i++) { reseed(100 + f * 40 + i); const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, a = (t * open + turn + R(-13, 13)) * DEG, mid = 1 - Math.abs(t), l = len * (0.5 + 0.5 * mid ** 0.8) * R(0.72, 1.08), rr = r * (0.62 + 0.38 * mid) * R(0.62, 1.18), up = R(0.6, 1.05), cut = gone.includes(i) ? R(0.12, 0.2) : 0;
        shard(x + Math.sin(a) * 0.62 * (0.7 + 0.5 * Math.abs(t)) + t * 0.35, z - 0.28 * Math.cos(a) + R(-0.12, 0.2), rr, l, v3(Math.sin(a), up, -Math.cos(a) * 0.95), { cut, clear: R(0.6, 1), deep: i % 2 ? R(0.55, 1) : R(0, 0.35) }); }
      // a second rank before them, shorter, leaning out toward the camera and to the sides
      const m = Math.round(n * 1.4); for (let i = 0; i < m; i++) { reseed(200 + f * 40 + i); const t = (i + 0.5) / m * 2 - 1, a = (t * (open + 34) + turn + R(-10, 10)) * DEG, l = len * R(0.24, 0.5), rr = r * R(0.34, 0.62), cut = LEFT < 4 && hsh(i, f, 5) > { 3: 0.72, 2: 0.42, 1: 0.12 }[LEFT] ? R(0.2, 0.3) : 0; shard(x + Math.sin(a) * 0.95 + R(-0.15, 0.15), z + 0.42 - 0.3 * Math.cos(a) + R(-0.1, 0.2), rr, l, v3(Math.sin(a) * 1.05, R(0.6, 1.1), 0.25 - Math.cos(a) * 0.55), { cut }); }
    });
    // small ones along every crack, thick where it is widest
    reseed(300); for (const [a, b, c, e] of plan.cracks) { const len = Math.hypot(c - a, e - b), n = Math.round(len * 7); for (let i = 0; i < n; i++) { const t = rnd(), x = mix(a, c, t) + R(-0.24, 0.24), z = mix(b, e, t) + R(-0.24, 0.24), rr = mix(0.045, 0.19, rnd() ** 1.8), l = rr * R(3, 6.5), an = R(0, 6.28), keep = rnd() < { 4: 1, 3: 0.8, 2: 0.55, 1: 0.3 }[LEFT], h = H.at(x, z); const s0 = [R(0, 1)]; if (!keep || h < 0.06 || h > 0.95) continue; shard(x, z, rr, l, v3(Math.cos(an) * R(0.2, 0.9), 1, Math.sin(an) * 0.6 - 0.35), { sides: pick([4, 5]) }); } }
    // and splinters fallen on the ground round it
    reseed(400); for (let k = 0, t = 0; k < 13 && t < 400; t++) { const an = R(0, 6.28), d = R(2.0, 3.5), x = Math.cos(an) * d, z = Math.sin(an) * d * 0.85 + 0.55; if (H.at(x, z) > 0.05 || Math.abs(x) > 3.6 || z > 3.35 || z < -2.7) continue; k++; const rr = R(0.05, 0.13), b = R(0, 6.28); shard(x, z, rr, rr * R(2.6, 4.8), v3(Math.cos(b), R(0.05, 0.3), Math.sin(b)), { y: 0.05, sink: 0, sides: pick([4, 5]) }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3));
    add(g, new Float32Array(K), { normals: true, emit: new Float32Array(E), glow: new Float32Array(G), specA: new Float32Array(SP), name: 'crystal' });
  }

  // =================================================================== Titanium
  /**
   * A plate or block of the metal: a ball with flat faces cut on it all round, split along its flat (`leaf`: plates of it lifted off, with straight
   * edges), its rim chipped. o: at [x, y, z], s [half its length, half its thickness, half its width], dip (how far it leans to the left, degrees),
   * back (and to the back), yaw; or `along`: the way its length and its face lie; slab: long, with nearly even sides; d (fineness).
   */
  function plate(o) {
    const g = ball(Math.max(8, Math.round(o.d * Math.sqrt(QL)))), p = g.attributes.position, N = p.count, [sx, sy, sz] = o.s, s = R(5, 90), D = PI / 180, n = v3(0, 0, 0), P = v3(0, 0, 0), F = v3(0, 0, 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-(o.back || 0) * D, 0, (o.dip || 0) * D, 'ZXY')).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), (o.yaw || 0) * D)); if (o.along) { const [X, Y] = o.along; q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))); }
    const cuts = [[v3(R(-0.03, 0.03), 1, R(-0.03, 0.03)).normalize(), 0.56], [v3(R(-0.04, 0.04), -1, R(-0.04, 0.04)).normalize(), 0.56]], k = o.sides ?? pick([4, 5, 5, 6]), a0 = R(0, 6.28);
    // (a long slab: two sides nearly along it, its far end broken off at a slant, a corner or two gone)
    if (o.slab) { const e = R(0.08, 0.30) * (rnd() < 0.6 ? -1 : 1); for (const [a, h] of [[e, R(0.66, 0.72)], [-Math.sign(e) * R(0.35, 0.75), R(0.74, 0.82)], [PI + R(-0.2, 0.2), 0.68], [PI / 2 + R(-0.07, 0.07), R(0.68, 0.74)], [-PI / 2 + R(-0.07, 0.07), R(0.68, 0.74)]]) cuts.push([v3(Math.cos(a), R(-0.10, 0.10), Math.sin(a)).normalize(), h]); }
    else for (let i = 0; i < k; i++) { const a = a0 + (i + R(-0.34, 0.34)) / k * 2 * PI; cuts.push([v3(Math.cos(a), R(-0.14, 0.14), Math.sin(a)).normalize(), R(0.52, 0.82)]); }
    for (let i = 0; i < 3; i++) { const a = R(0, 6.28); cuts.push([v3(Math.cos(a), R(0.5, 0.9), Math.sin(a)).normalize(), R(0.74, 0.82)]); }
    const big = Math.max(sx, sz), info = new Float32Array(N * 3), P0 = new Float32Array(N * 3), leafy = o.leaf ?? 1, la = R(0, 6.28), lx = Math.cos(la), lz = Math.sin(la);
    for (let i = 0; i < N; i++) {
      n.fromBufferAttribute(p, i).normalize(); let e = 9, e2 = 9, f = cuts[0][0]; for (const [c, h] of cuts) { const t = n.dot(c); if (t > 0.03) { const v = h / t; if (v < e) { e2 = e; e = v; f = c; } else if (v < e2) e2 = v; } }
      const nearE = sm(0.0, 0.07, e2 - e); { const w = 0.045, h = cl(0.5 + 0.5 * (e2 - e) / w); e = mix(e2, e, h) - w * h * (1 - h); } // (its edges a little round, so they catch the light along their length)
      P.set(n.x * e * sx, n.y * e * sy, n.z * e * sz); F.set(f.x / sx, f.y / sy, f.z / sz).normalize();
      const X = P.x + s, Y = P.y, Z = P.z + s * 0.7, flat = Math.abs(f.y) > 0.85 ? 1 : 0, edge = 1 - sm(0, 0.10, e2 - e + 0.012);
      // split along its flat: straight-edged leaves of it gone, one a little deeper than the next
      const l1 = cell((P.x * lx + P.z * lz) * 0.45 + s, 1.5, (P.z * lx - P.x * lz) * 0.7 + s), l2 = cell((P.x * lx + P.z * lz) * 1.2 + s, 4.5, (P.z * lx - P.x * lz) * 2.4 + s), rim = sm(0.55, 0.95, Math.max(Math.abs(P.x) / sx, Math.abs(P.z) / sz) / 0.75);
      const drop = flat * leafy * (0.012 * Math.round(l1[2] * 2.4) / 2.4 * sm(0, 0.10, l1[1] - l1[0]) + 0.045 * (l2[2] > 0.66 ? sm(0, 0.10, l2[1] - l2[0]) : 0) * rim), joint = flat * leafy * Math.max(sm(0.035, 0.0, l1[1] - l1[0]), 0.5 * sm(0.03, 0.0, l2[1] - l2[0]) * rim);
      // its broken edges: ribbed along the leaves (thin lines all round it), chipped here and there
      const lay = (1 - flat) * (0.045 * fb(Y * 13 + s, X * 0.5, Z * 0.5, 2) + 0.03 * fb(X * 2.5, Y * 2.5, Z * 2.5, 3)), chip = edge * sm(-0.02, 0.3, fb(X * 2.4, Y * 2.4, Z * 2.4, 3));
      const dq = (lay * 1.5 - drop) * nearE - 0.075 * chip * Math.min(1, sy * 2.2) + 0.008 * fb(X * 5, Y * 5, Z * 5, 3);
      P0[i * 3] = P.x; P0[i * 3 + 2] = P.z; P.addScaledVector(F, dq).applyQuaternion(q); p.setXYZ(i, P.x + o.at[0], P.y + o.at[1], P.z + o.at[2]); info[i * 3] = flat; info[i * 3 + 1] = edge * (1 - chip); info[i * 3 + 2] = joint + 10 * Math.floor(l1[2] * 9) + (l2[2] > 0.62 ? 0 : 0);
    }
    g.computeVertexNormals(); const nr = g.attributes.normal, col = new Float32Array(N * 3), sp = new Float32Array(N * 3), seams = Array.from({ length: big > 1 ? 3 : big > 0.5 ? 1 : 0 }, () => { const a = R(0, 6.28); return [Math.cos(a), Math.sin(a), R(-0.6, 0.6) * big, R(0.012, 0.045)]; }), tint = R(0.93, 1.05), ax = v3(1, 0, 0).applyQuaternion(q);
    const tone3 = BIO.steel || [0.97, 1, 1.03], ma = [0.76 * tone3[0], 0.80 * tone3[1], 0.87 * tone3[2]], mb = [0.50 * tone3[0], 0.545 * tone3[1], 0.62 * tone3[2]], mv = mix3(K0, [0.20, 0.21, 0.24], 0.6);
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = nr.getY(i), flat = info[i * 3], edge = info[i * 3 + 1], leaf = Math.floor(info[i * 3 + 2] / 10), joint = info[i * 3 + 2] - leaf * 10, f = fb(x * 1.1 + s, y * 1.1, z * 1.1, 4), h = fb(x * 4.2, y * 4.2 + s, z * 4.2, 4);
      let vein = 0; for (const [i0, k0, d0, w0] of seams) { const a = Math.abs(P0[i * 3] * i0 + P0[i * 3 + 2] * k0 - d0 + 0.10 * f + 0.05 * h); if (a < w0) vein = Math.max(vein, sm(w0, w0 * 0.3, a)); }
      const up1 = o.slab ? cl(0.5 + 0.5 * P0[i * 3] / (0.7 * sx)) : 0.75, scab = sm(0.26, 0.42, f + 0.6 * h + 0.10 * info[i * 3 + 1] + 0.16 * (0.5 - up1)) * 0.8; // (seams and scabs of the dark rock still in it)
      let c = mul3(mix3(ma, mb, cl(0.25 + 1.0 * f + 0.5 * h + 0.22 * ((leaf % 4) / 1.5 - 1))), tint * BIO.silver * mix(0.70, 1.04, sm(0.1, 0.8, up1))), m = 1; const dirt = cl(Math.max(vein * 0.85, scab * 0.75) + (1 - flat) * 0.75 * sm(0.0, 0.22, fb(y * 9 + s, x * 0.8, z * 0.8, 2) + 0.25 * h)); c = mix3(c, mv, dirt); m -= dirt * 0.85; // (dark rock between the leaves of its broken sides)
      // the lattice of a metal that cooled slowly: fine straight blades in three directions, a little lighter or darker as each lies
      const pu = P0[i * 3], pw = P0[i * 3 + 2], cg = cell(pu * 0.9 + s, 2.5, pw * 0.9 + s)[2], an = (Math.floor(cg * 3) * 60 + 17) * PI / 180, bl = vn((pu * Math.cos(an) + pw * Math.sin(an)) * 9 + s, (pw * Math.cos(an) - pu * Math.sin(an)) * 0.9, 3) - 0.5; c = mul3(c, 1 + 0.42 * bl * flat * m);
      const du = dustK * (0.5 * sm(0.8, 0.97, ny) * sm(0.02, 0.3, fb(x * 1.3 + 3, 1, z * 1.3 + 9, 3)) * (pale ? 0.3 : 0.8) + 0.8 * sm(0.45 * (1 + fb(x * 1.6, 2, z * 1.6, 3)), 0, y)); c = mix3(c, dust, du); m *= 1 - du;
      c = mix3(c, [0.95, 0.97, 1.0], 0.5 * edge * m); // (worn bright along its edges)
      const w1 = 0.40 * fb(x * 0.6 + s, y * 0.6, z * 0.6 + 7, 2) * m, w2 = 0.40 * fb(x * 0.6 + 31, y * 0.6 + s, z * 0.6, 2) * m, br = 0.07 * fb((x * ax.z - z * ax.x) * 11 + s, y * 11, 0.7 * (x * ax.x + z * ax.z), 2) * m; nr.setXYZ(i, nr.getX(i) + br * ax.z + w1, nr.getY(i), nr.getZ(i) - br * ax.x + w2); // (a fine grain along it and a slow wave in its faces, seen in the sheen)
      const k3 = 0.86 + 0.14 * cl(1 - joint); col[i * 3] = c[0] * k3; col[i * 3 + 1] = c[1] * k3; col[i * 3 + 2] = c[2] * k3; sp[i * 3] = 0.10 + 0.1 * m; sp[i * 3 + 1] = 34; sp[i * 3 + 2] = cl(m);
    }
    return add(g, col, { normals: true, specA: sp, name: 'metal' });
  }
  if (!U) {
    // host: the dark rock it stands in [x, z, half sizes, turn]; slabs: long plates of it standing out of the rock, one beside the next, all leaning much the
    // same way [x, z of its root, length, half its width, half its thickness, lean to the right (degrees), how steeply it rises, a turn about its length, gone once
    // this many quarters are left]; flats: plates fallen flat [x, y, z, half sizes, dip, back, yaw, gone]
    const plan = [
      { host: [[-1.45, 1.0, [1.75, 0.8, 1.05], 0.3], [1.35, 1.1, [1.8, 0.74, 1.0], 2.5], [0.1, -0.3, [2.3, 0.75, 1.15], 0.1]],
        slabs: [[-2.35, 0.55, 2.7, 0.64, 0.27, 2, 0.75, 6, 1], [-1.2, 0.3, 3.7, 0.80, 0.33, 12, 0.8, -6, 0], [0.2, 0.25, 4.3, 0.88, 0.36, 20, 0.85, 3, 1], [1.5, 0.5, 3.4, 0.74, 0.30, 29, 0.7, -8, 2], [2.45, 0.95, 2.3, 0.56, 0.25, 40, 0.6, 10, 3], [-0.45, 1.25, 1.7, 0.50, 0.24, -4, 0.85, 12, 3], [0.95, 1.45, 1.6, 0.52, 0.22, 34, 0.6, -14, 2]],
        flats: [[-2.6, 0.14, 2.15, [0.78, 0.19, 0.5], 5, -6, 60, 3], [2.5, 0.13, 2.25, [0.7, 0.17, 0.46], -7, 4, 20, 2]] },
      { host: [[-1.2, 1.1, [1.85, 0.74, 1.0], 1.9], [1.75, 0.95, [1.6, 0.8, 1.05], 0.6], [-0.2, -0.35, [2.35, 0.75, 1.1], 3.0]],
        slabs: [[-1.75, 0.35, 3.9, 0.92, 0.36, 10, 0.8, 2, 0], [-0.3, 0.2, 3.5, 0.70, 0.30, 17, 0.9, -8, 0], [1.55, 0.3, 3.9, 0.84, 0.34, 24, 0.8, 4, 0], [2.55, 0.75, 2.3, 0.6, 0.26, 33, 0.65, -6, 0], [-2.75, 0.95, 1.8, 0.52, 0.24, -8, 0.75, 8, 0], [0.45, 1.2, 1.9, 0.58, 0.25, 22, 0.75, 14, 0]],
        flats: [[-0.95, 0.14, 2.35, [0.85, 0.18, 0.52], 3, -5, 75, 0], [1.6, 0.13, 2.4, [0.66, 0.16, 0.44], 6, 4, 10, 0]] },
      { host: [[1.3, 1.0, [1.8, 0.78, 1.05], 1.1], [-1.55, 1.05, [1.6, 0.76, 1.0], 2.2], [0.2, -0.35, [2.3, 0.78, 1.15], 0.7]],
        slabs: [[-2.05, 0.55, 3.0, 0.70, 0.29, 5, 0.75, -4, 0], [-0.8, 0.3, 3.9, 0.86, 0.36, 16, 0.85, 4, 0], [0.75, 0.4, 3.0, 0.92, 0.42, 22, 0.75, -5, 0], [1.95, 0.55, 3.2, 0.68, 0.29, 29, 0.75, 9, 0], [-1.35, 1.35, 1.6, 0.52, 0.23, -2, 0.8, 14, 0], [2.55, 1.4, 1.6, 0.48, 0.22, 44, 0.55, -4, 0]],
        flats: [[0.55, 0.14, 2.35, [0.9, 0.19, 0.54], -5, -6, 5, 0], [-2.55, 0.13, 2.35, [0.6, 0.15, 0.42], 6, 4, 50, 0]] },
    ][V - 1];
    const sv = 60 + V * 31, runs = Array.from({ length: 7 }, (_, k) => { const a = (k % 2 ? 0.5 : -0.9) + R(-0.3, 0.3); return [Math.cos(a), R(-0.5, 0.5), Math.sin(a), (k - 3) * 0.8 + R(-0.3, 0.3), R(5, 90), R(0.02, 0.06)]; });
    const seamT = (x, y, z) => { let b = 0; for (const [i, j, k, d, s, w] of runs) { const a = Math.abs(x * i + y * j + z * k - d + 0.30 * fb(x * 0.6 + s, y * 0.6, z * 0.6, 2) + 0.05 * fb(x * 4 + s, y * 4, z * 4, 2)); if (a < w) b = Math.max(b, sm(w, w * 0.4, a) * sm(-0.12, 0.05, fb(x * 0.8 + s, y * 0.8, z * 0.8 + s, 2))); } return b; }; // (its silver seams, along the cracks)
    plan.host.forEach(([x, z, s, rot], i) => { reseed(10 + i); const ct = Math.cos(rot), st = Math.sin(rot); rock({ x, z, y: -0.03, s: s.map((k) => k * 1.14), rot, tilt: 0.1, d: 26 + s[0] * 28, crack: 1.3, sides: 5, corners: 8, beds: 1.8, bedK: 0.6, rough: 1.1,
      shape: (px, py, pz) => { const k = seamT(px * ct - pz * st + x, py, px * st + pz * ct + z); return { k, push: 0.015 * k }; }, emit: () => [[0, 0, 0], [0, 0, 0]],
      tone: (q) => mix3(darkTone(q), mul3([0.66, 0.70, 0.77], BIO.silver * (0.6 + 0.5 * q.d)), q.m.k * 0.9), specAt: (q) => [0.08 + wetS * 0.7, 18, q.m.k * 0.8] }); });
    plan.slabs.forEach(([x0, z0, len0, w0, t0, lean, rise, turn, gone], i) => { reseed(50 + i); const D = PI / 180, x = x0 * 0.93 - 0.12, z = z0 * 0.93 + 0.3, len = len0 * 0.88, w = w0 * 0.93, t = t0 * 0.93, dir = v3(Math.sin(lean * D), rise, -Math.cos(lean * D)).normalize(), face = v3(-0.45, 0.85, 0.30); face.addScaledVector(dir, -face.dot(dir)).normalize().applyAxisAngle(dir, (turn + R(-4, 4)) * D);
      const dug = LEFT <= gone, l = dug ? len * R(0.22, 0.3) : len, sink = 0.55, mid = v3(x, 0.25, z).addScaledVector(dir, l * 0.5 - sink * (dug ? 0.5 : 1)); // (dug: a broken stump of it left in the rock)
      plate({ at: [mid.x, mid.y, mid.z], s: [l * 0.72, t * 1.75, w * 1.36], along: [dir, face], d: dug ? 26 : 34 + len * 15, slab: true, dug }); });
    plan.flats.forEach(([x, y, z, s, dip, back, yaw, gone], i) => { reseed(80 + i); if (LEFT > gone) plate({ at: [x, y, z], s: s.map((k) => k * 1.2), dip, back, yaw, d: 44, leaf: 0.4 }); });
    reseed(40); rubble(8, darkTone, 0.09, 0.3);
    // chips of it on the ground
    const H = heights(); reseed(41); for (let k = 0, t = 0; k < 9 + 3 * (4 - LEFT) && t < 500; t++) { const an = R(0, 6.28), d = R(2.0, 3.6), x = Math.cos(an) * d, z = Math.sin(an) * d * 0.85 + 0.5, h = H.at(x, z); if (h > 0.05 || Math.abs(x) > 3.7 || z > 3.4 || z < -2.9) continue; k++; const r = mix(0.08, 0.26, rnd() ** 2); plate({ at: [x, r * 0.25, z], s: [r * R(1, 1.5), r * 0.36, r], dip: R(-14, 24), back: R(-14, 14), yaw: R(0, 180), d: 12, leaf: 0, sides: pick([4, 5]) }); }
  }

  // =================================================================== what the biome lays on it (on the dark rock only: what a player looks for stays bare)
  const rocks = parts.filter((p) => p.o.name === 'rock'), bare = K0, thin = 0.03, kSet = U ? -0.30 : 0.0;
  /** Moss, slime or growth in the cracks, hollows and up from the ground: colours [thin, thick, tips], how much more or less of it. */
  const growth = (ma, mb, mc, k, o = {}) => settle((x, z, h, n, under) => { const p = fb(x * 0.62 + 20 * V, 5, z * 0.62, 4), c = cell(x * 5, 1, z * 5), wet = cl(under * 14, 0, 1), foot = sm(0.9, 0.1, h), sit = sm(0.25, 0.75, n.y); return sit * (0.17 * (1.25 * p - 0.30 + 0.42 * wet + 0.55 * foot + k) + 0.03 * (0.5 - c[0]) + 0.05 * fb(x * 8, 7, z * 8, 2)) - 0.02 * (1 - sit); },
    (x, z, t) => { const g = fb(x * 6, 3, z * 6, 3), c = cell(x * 5, 1, z * 5); return mix3(mul3(bare, 0.8), mul3(mix3(mix3(mb, ma, sm(0, 0.12, t)), mc, cl(g * 1.2 + 0.25 * (c[2] - 0.5))), 0.72 + 0.5 * (1 - c[0]) * 0.8), sm(-0.002, thin * 0.6, t + 0.3 * thin * g)); }, { on: rocks, over: 0.04, wide: 0.1, step: 0.03, ...o });
  /** A dusting that falls: snow, ash. Deep in the lee and the cracks, thin at its edge. */
  const fall = (ca, cb, k, deep = 1, o = {}) => settle((x, z, h, n, under, lee) => { const p = fb(x * 0.7 + 20 * V, 5, z * 0.7, 3), fl = sm(0.72, 0.93, n.y + 0.08 * p); return deep * fl * (0.30 * (1.0 * p - 0.11 + k + 1.25 * cl(lee, -0.12, 0.5) + 0.25 * sm(0.9, 0.2, h)) + Math.max(0, under) * 0.6 + 3 * Math.min(0, under + 0.03) + 0.02 * fb(x * 7, 3, z * 7, 2)) - 0.03 * (1 - fl); },
    (x, z, t) => mix3(bare, mix3(ca, cb, cl(0.5 + fb(x * 2, 3, z * 2, 3))), sm(-0.004, thin, t + 0.35 * thin * fb(x * 11, 6, z * 11, 2))), { on: rocks, over: 0.09, wide: 0.16, spec: 0.03, drop: 0.15, min: 0.2, ...o });
  /** Leaves lying about: n of them, on the ground at its foot and a few on the low rock. */
  const leaves = (n, cols, size = 0.2) => { const H = heights(), list = []; for (let k = 0, t = 0; k < n && t < 4000; t++) { const a = R(0, 6.28), d = R(1.6, 3.7), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9 + 0.5, h = H.at(x, z); if (h > 0.75 || Math.abs(x) > 3.75 || z > 3.5 || z < -3.1 || (h > 0.06 && (H.n(x, z).y < 0.75 || rnd() < 0.5))) continue; k++; const b = R(0, 6.28), l = size * R(0.7, 1.3), c = lin(pick(cols)), cu = R(0.05, 0.25) * l; list.push({ pts: [-1, -0.5, 0, 0.5, 1].map((s) => [x + Math.cos(b) * s * l, h + 0.05 + cu * s * s, z + Math.sin(b) * s * l]), w: [0.005, l * 0.42, l * 0.55, l * 0.34, 0.004], c: mul3(c, R(0.8, 1.15)), fold: R(0.1, 0.4) }); } strips(list, (c, t, e) => mul3(c, e ? 1 : 0.78)); };
  /** Small round caps on stalks, lit from inside (the Bloom's, the Hollow's). */
  const caps = (n, ca, cg, r0, r1) => { for (const [x, z] of feet(n)) { const k = 3 + Math.floor(rnd() * 5), ln = R(0, 6.28); for (let i = 0; i < k; i++) { const r = mix(r0, r1, rnd() ** 2) * (i ? 0.8 : 1.15), X = x + Math.cos(ln) * R(-0.32, 0.32) + R(-0.07, 0.07), Z = z + Math.sin(ln) * R(-0.32, 0.32) + R(-0.07, 0.07), h = r * R(0.8, 1.8), g = ball(12), p = g.attributes.position, col = new Float32Array(p.count * 3), em = new Float32Array(p.count * 3), gl = new Float32Array(p.count * 3); for (let j = 0; j < p.count; j++) { const px = p.getX(j), py = p.getY(j), pz = p.getZ(j), rim = sm(0.9, 0.2, py); p.setXYZ(j, X + px * r, h + (py > 0 ? py * 0.62 : py * 0.12) * r, Z + pz * r); const c = mul3(ca, 0.8 + 0.4 * py); col.set(c, j * 3); em.set(mul3(cg, 0.10 + 0.16 * rim), j * 3); gl.set(mul3(cg, 0.35 + 0.65 * rim), j * 3); } add(g, col, { emit: em, glow: gl, spec: 0.12, gloss: 26, name: 'cap' }); } } };
  const south = (x, z) => z > -1.5 && Math.abs(x) < 3.1 && z < 2.9;
  const DRESS = {
    sand() {},
    moss() { growth(lin('#5f7424'), lin('#33481a'), lin('#8c9636'), kSet - 0.06); reseed(500); feet(2, south).slice(0, 1).forEach(([x, z, a]) => fern(x, 0.05, z, 0.95, 7, a - 1.7, a + 1.7)); reseed(501); grass(feet(8).map(([x, z]) => [x, 0, z]), 9, 0.4, lin('#3f5a1e'), lin('#86a544')); },
    snow() { fall(lin('#f3f8fc'), lin('#dfeaf4'), U ? -0.10 : -0.22); },
    leaves() { growth(lin('#6d6a2a'), lin('#3f3d1a'), lin('#94833c'), kSet - 0.22); reseed(502); leaves(U ? 26 : 30, ['#b8481c', '#d0761f', '#d9a02c', '#9c3417', '#7a4a20', '#c98a2a'], 0.19); grass(feet(4).map(([x, z]) => [x, 0, z]), 7, 0.36, lin('#5a5226'), lin('#a08a42')); },
    straw() { reseed(503); const f = feet(9).map(([x, z]) => [x, 0, z]); grass(f, 13, 0.52, lin('#7a5f2c'), lin('#dfc37c')); },
    coral() { reseed(504); rubble(12, (q) => mul3(mix3(lin('#f6efdc'), lin('#e6b9a0'), cl(hsh(q.s * 99, 1, 2) * 1.6 - 0.8)), 0.6 + 0.45 * q.d), 0.06, 0.13); grass(feet(3).map(([x, z]) => [x, 0, z]), 8, 0.38, lin('#4f6b34'), lin('#a3b765')); },
    crust() { growth(lin('#d9b437'), lin('#b3742a'), lin('#efe3b4'), kSet - 0.12, { spec: 0.06 }); },
    slime() { growth(lin('#5d6b1e'), lin('#2f3812'), lin('#8a8f3a'), kSet - 0.04, { spec: 0.16, gloss: 30 }); reseed(505); grass(feet(5).map(([x, z]) => [x, 0, z]), 7, 0.75, lin('#39401c'), lin('#8a8c46')); },
    ash() { fall(lin('#a49d96'), lin('#7f7973'), U ? -0.02 : 0.0, 0.8); reseed(506); rubble(12, (q) => mul3(mix3(lin('#2a2322'), lin('#5a2e20'), cl(hsh(q.s * 99, 1, 2) * 1.5 - 0.7)), 0.55 + 0.6 * q.d), 0.05, 0.12); },
    none() {},
    bloom() { growth(lin('#8a4fb4'), lin('#4b2a6c'), lin('#c06fc0'), kSet - 0.05); reseed(507); caps(6, lin('#4fbdb4'), [0.12, 0.95, 0.80], 0.045, 0.125); },
    pale() { growth(lin('#5b4580'), lin('#2e2444'), lin('#86709c'), kSet - 0.08, { spec: 0.12, gloss: 28 }); reseed(508); caps(6, lin('#86bdb4'), [0.30, 0.95, 0.80], 0.045, 0.12); },
  };
  reseed(490); DRESS[BIO.dress]();

  // =================================================================== the ground round it: what is banked at the foot, and the shadow
  const HF = heights(), foot = HF.h.map((h) => (h > 0.1 ? 0.25 + 0.75 * Math.min(1, h / 1.5) : 0)), near = field(blur(foot, BIO.wide * 0.34)), far = field(blur(foot, BIO.wide * 0.9));
  const bankAt = (x, z) => { const [wx, wz] = BIO.wind, a = near.at(x, z), b = far.at(x - wx, z - wz); const b2 = BIO.bankH * (0.62 * a + 0.55 * b) * (0.85 + 1.1 * fb(x * 0.9 + V * 9, 4, z * 0.9, 3)); return Math.min(b2, 0.02 + 0.5 * Math.max(a, b) * 1.6); };
  const stands = HF.h.map((h) => (h > 0.14 ? 1 : 0)), by = field(blur(stands, 0.34)), round = field(blur(stands, 0.95)); // (how close the rock is: for the scorched ground, the metal dust)
  const RIP = { sand: 0.02, coral: 0.015 }[BIO.dress] || 0, SOFT = { snow: 0.25, none: 0.6, coral: 0.6 }[BIO.dress] ?? 1, CLOD = { moss: 0.05, slime: 0.04, leaves: 0.05, bloom: 0.05 }[BIO.dress] || 0.02, OPEN = { moss: 0.85, leaves: 0.8, bloom: 0.8, straw: 0.85 }[BIO.dress] ?? 1;
  const burnt = mix3(mul3(BIO.ground, 0.16), [0.014, 0.011, 0.009], 0.6), sick = lin('#8f9a2a'), grey = lin(BIO.foot ? BIO.foot[0] : pale ? '#8d949c' : '#a9aeb4');
  { const st = 0.032 / Math.sqrt(QL), n = Math.ceil(2 * 4.62 / st), P = new Float32Array((n + 1) ** 2 * 3), K = new Float32Array(P.length), A = new Float32Array((n + 1) ** 2), idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -4.62 + i * st, z = -4.62 + j * st, k = j * (n + 1) + i, b = bankAt(x, z), rip = RIP ? RIP * Math.sin(x * 9 + z * 4 + 3 * fb(x * 0.8, 1, z * 0.8, 3)) * sm(0.03, 0.2, b) : CLOD * fb(x * 5, 2, z * 5, 3) * sm(0.02, 0.1, b);
      P[k * 3] = x; P[k * 3 + 1] = Math.max(0, b - 0.03) + (b > 0.03 ? rip : 0); P[k * 3 + 2] = z; let a = sm(0.03, 0.16, b + 0.08 * fb(x * 3.2, 7, z * 3.2, 4)) * OPEN;
      let c = mul3(mix3(BIO.bank[0], BIO.bank[1], cl(0.5 + 1.2 * fb(x * 1.7, 2, z * 1.7, 4) + (CLOD > 0.03 ? 0.75 - 4 * b : 0))), 0.94 + 0.5 * fb(x * 9, 6, z * 9, 3) * SOFT);
      const nr2 = by.at(x, z), fr = round.at(x, z), g = fb(x * 1.5 + 30, 8, z * 1.5 + V, 4), h = fb(x * 6 + 5, 9, z * 6, 3);
      if (U) { const sc = sm(0.18, 0.50, 0.6 * nr2 + 0.9 * fr + 0.65 * g + 0.25 * h + (OPEN < 1 ? 0.10 : 0)) * (OPEN < 1 ? 0.93 : 0.86) * sm(0.03, 0.2, fr); c = mix3(c, mul3(burnt, 1 + 0.8 * h), sc); c = mix3(c, sick, sc * sm(0.05, 0.5, fb(x * 9, 3, z * 9, 4) + 0.35 * g + 0.25 * (nr2 - 0.3)) * 0.38); a = Math.max(a, sc * 0.95); } // (scorched: black at the foot, in tongues farther out, sown with yellow-green)
      else { const sc = sm(0.2, 0.7, 0.6 * nr2 + 0.6 * fr + 0.7 * g + 0.25 * h) * (BIO.foot ? BIO.foot[1] : 0.5); c = mix3(c, mul3(grey, 0.8 + 0.7 * h), sc); a = Math.max(a, sc * 0.9); }                                                                               // (a pale metal dust)
      A[k] = a; K.set(c, k * 3); if (i < n && j < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); const p = add(g, K, { spec: 0, name: 'ground' }); g.setAttribute('aBank', new THREE.BufferAttribute(A, 1)); p.ground = true; }

  // =================================================================== sun and sky to every corner
  function bake() {
    const res = QL < 1 ? 640 : 1024, half = 6.6, nSky = QL < 1 ? 40 : 110, nSun = QL < 1 ? 8 : 20, dirs = [], S0 = v3(...SUN).normalize(), a = v3(0, 1, 0).cross(S0).normalize(), b = S0.clone().cross(a);
    for (let k = 0; k < nSky; k++) { const y = (k + 0.5) / nSky, r = Math.sqrt(1 - y * y), t = k * 2.39996; dirs.push([v3(Math.cos(t) * r, y, Math.sin(t) * r), 0]); }
    for (let k = 0; k < nSun; k++) { const r = Math.sqrt((k + 0.5) / nSun) * 0.075, t = k * 2.39996; dirs.push([S0.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).normalize(), 1]); }
    for (const p of parts) { p.sky = new Float32Array(p.n); p.sun = new Float32Array(p.n); p.w = new Float32Array(p.n); }
    for (const [d, kind] of dirs) {
      const { px, m, far } = depthFrom(parts, [d.x, d.y, d.z], half, res), bias = (kind ? 0.03 : 0.045) / far;
      for (const p of parts) { const P = p.g.attributes.position.array, N = p.g.attributes.normal.array, leaf = p.o.name === 'leaf';
        for (let i = 0; i < p.n; i++) { const o = i * 3; let c = N[o] * d.x + N[o + 1] * d.y + N[o + 2] * d.z; if (leaf) c = Math.abs(c); if (c <= 0.001) { continue; } if (!kind) p.w[i] += c;
          const e = 0.035, x = P[o] + N[o] * e, y = P[o + 1] + N[o + 1] * e, z = P[o + 2] + N[o + 2] * e, u = m[0] * x + m[4] * y + m[8] * z + m[12], v = m[1] * x + m[5] * y + m[9] * z + m[13], w = (m[2] * x + m[6] * y + m[10] * z + m[14]) * 0.5 + 0.5;
          const ix = ((u * 0.5 + 0.5) * res) | 0, iy = ((v * 0.5 + 0.5) * res) | 0, open = ix < 0 || iy < 0 || ix >= res || iy >= res || px[(iy * res + ix) * 4] > w - bias; if (open) { if (kind) p.sun[i] += 1 / nSun; else p.sky[i] += c; } } }
    }
    const full = nSky / 2; for (const p of parts) { const A = new Float32Array(p.n * 2); for (let i = 0; i < p.n; i++) { A[i * 2] = p.sun[i]; A[i * 2 + 1] = p.sky[i] / full; } p.g.setAttribute('aLight', new THREE.BufferAttribute(A, 2)); }
  }  // the green light of the crystals on what is round them
  function spill() {
    if (!lamps.length) return; const t = lamps.reduce((a, h) => a + h[3], 0), pow = (0.55 + 0.4 * Math.min(1, t / 3)) / t, colr = [0.42, 1.0, 0.06];
    for (const p of parts) { if (p.o.name === 'crystal') continue; const G = p.g.attributes.aGlow.array, P = p.g.attributes.position.array, N = p.g.attributes.normal.array, K = p.g.attributes.aCol.array;
      for (let i = 0; i < p.n; i++) { const o = i * 3; let e = 0; for (const s of lamps) { const x = s[0] - P[o], y = s[1] - P[o + 1], z = s[2] - P[o + 2], q = x * x + y * y + z * z; if (q > 9) continue; const c = (x * N[o] + y * N[o + 1] + z * N[o + 2]) / Math.sqrt(q + 1e-4); e += s[3] * pow * Math.max(0, 0.25 + 0.75 * c) / (q + 0.3) * (1 - q / 9); } if (e > 0.002) for (let k = 0; k < 3; k++) G[o + k] += Math.min(1.2, e) * colr[k] * (0.22 + 1.4 * K[o + k]); } }
  }
  spill(); bake();

  // =================================================================== drawing it
  const UN = { sunD: { value: v3(...SUN).normalize() }, bounce: { value: v3(...BIO.bounce) }, eye: { value: v3(0, Math.sin(EL * PI / 180), Math.cos(EL * PI / 180)) } };
  const vs = 'attribute vec3 aCol,aEmit,aGlow,aSpec; attribute vec2 aLight; attribute float aBank; varying vec3 vC,vE,vG,vN,vP,vS; varying vec2 vL; varying float vB; void main(){ vC=aCol; vE=aEmit; vG=aGlow; vL=aLight; vS=aSpec; vB=aBank; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  const fs = `varying vec3 vC,vE,vG,vN,vP,vS; varying vec2 vL; varying float vB; uniform vec3 sunD,bounce,eye; uniform float mode,ground;
    vec3 enc(vec3 c){ return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055, c*12.92, step(c,vec3(.0031308))); }
    vec3 soft(vec3 c){ vec3 k=max(c-.62,0.); return min(c,.62)+.38*(1.-exp(-k/.38)); }
    vec3 sky(vec3 d){ float u=max(d.y,0.); return mix(vec3(.55,.62,.72),vec3(.72,.84,1.05),u)*(.35+.65*smoothstep(-.1,.35,d.y)); }
    // what the bare metal mirrors: a sky bright toward the sun and dark away from it, the sun itself broad on its grain, the light low on the left that stands on upright faces, and the ground
    vec3 mirror(vec3 d){ float s=max(dot(d,sunD),0.); vec3 k=mix(vec3(.50,.555,.64),vec3(.14,.18,.25),smoothstep(.05,.98,d.y)); k*=mix(.30,1.1,smoothstep(-.75,.75,dot(d,normalize(vec3(-.80,.15,-.58))))); k+=vec3(1.04,1.,.94)*(.34*pow(s,6.)+1.45*pow(s,30.)); float w=max(dot(d,normalize(vec3(-.82,.34,.46))),0.); k+=vec3(.95,.98,1.03)*(.26*pow(w,8.)+.62*pow(w,50.)); vec3 g=mix(bounce,vec3(dot(bounce,vec3(.3,.6,.1))),.65); return mix(g*.45+.03,k,smoothstep(-.15,.12,d.y)); }
    void main(){
      vec3 n=normalize(vN); if (dot(n,eye)<0. && ground<.5) n=-n;
      if (vP.y<0. && ground<.5) discard;
      if (mode>.5) { vec3 g=vG; if (vS.z>.02) { vec3 r=reflect(-eye,n); g+=vS.z*vC*mirror(r)*(.2+.8*vL.y)*vec3(.62,.76,1.)*.55; } gl_FragColor=vec4(enc(soft(g)),1.); return; }
      float nl=max(dot(n,sunD),0.)/sunD.y, sun=vL.x, ao=vL.y;
      vec3 lit = nl*sun*.66*vec3(1.04,1.,.93) + ao*.34*mix(vec3(.95,.97,1.02),vec3(.90,.98,1.13),1.-sun) + .20*ao*max(dot(n,normalize(vec3(.35,.35,.87))),0.)*(1.-n.y) + bounce*.34*(.5-.5*n.y)*(.35+.65*ao);
      vec3 h=normalize(sunD+eye); float sp=pow(max(dot(n,h),0.),vS.y)*sun*(1.5+vS.y*.02), fr=.08+.92*pow(1.-max(dot(n,eye),0.),5.);
      vec3 r=reflect(-eye,n), c=vC*lit + vE*(.55+.45*ao) + vS.x*sp*vec3(1.,.95,.86) + vS.x*(.06+fr)*.42*sky(r)*ao + vG*.12*(1.-step(.001,vE.g));
      if (vS.z>.002) { vec3 m=vC*(.20*lit + mirror(r)*(.18+.82*ao)*mix(.60,1.,sun)) + vS.x*sp*.5*vec3(1.,.97,.92); c=mix(c,m,vS.z); }
      if (ground>.5) { vec3 g=vC*(nl*sun*.70+ao*.30)+vG*.10; float s=.50*(1.-sun)+.62*(1.-ao); s=clamp(s,0.,.80); vec3 dk=vec3(.012,.012,.02); vec3 o=mix(vec3(0.),enc(soft(g)),vB)+enc(dk)*s*(1.-vB); gl_FragColor=vec4(o, vB+(1.-vB)*s); return; }
      gl_FragColor=vec4(enc(soft(c)),1.);
    }`;
  const meshes = [];
  for (const p of parts) {
    if (!p.g.attributes.aBank) p.g.setAttribute('aBank', new THREE.BufferAttribute(new Float32Array(p.n), 1));
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, uniforms: { ...UN, ground: { value: p.ground ? 1 : 0 }, mode: { value: 0 } } });
    if (p.ground) { m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
    const o = new THREE.Mesh(p.g, m); o.frustumCulled = false; if (p.ground) o.renderOrder = 5; root.add(o); meshes.push([o, m, p]);
  }
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400), el = EL * PI / 180, cy = U ? 0.75 : 0.6;
  cam.position.set(0, cy + Math.sin(el) * 120, 0.15 + Math.cos(el) * 120); cam.lookAt(0, cy, 0.15); cam.updateProjectionMatrix(); L.useCamera(cam);
  snapLight = () => { for (const [o, m] of meshes) { o.visible = true; o.material = m; m.uniforms.mode.value = 1; m.transparent = false; m.blending = THREE.NoBlending; m.needsUpdate = true; } L.snap('light'); };
  console.log('corners', parts.reduce((a, p) => a + p.n, 0));
}

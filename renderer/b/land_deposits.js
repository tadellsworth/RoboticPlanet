// The land's Stone, Ore and Crystal as real rock (js/landres.js draws them; tools/render_land_deposits.sh): three of each for
// each biome, so a field never shows the same one side by side. Built the way the Gray Sound's are (b/sea_deposits.js): blocks
// broken along flat faces, bedding, cracks, rubble; but in the land's daylight, and with what the biome lays on them grown or
// settled there: sand banked at the foot, moss in the cracks, snow lying on the ledges.
//   ?c=boulder|ore|crystal  &bio=desert|jungle|polar|autumn|savanna|tropical|springs|swamp|volcanic|lunar|alien|hollow  &v=1..3
//   [&q=0.5 a quick rough look]   (each biome's rock, ground and colours: BIO; what lies or grows on it: "what the biome lays on it")
// Framed like the other deposits (b/deposits.js): from above at 70 degrees, sun at the upper left, one tile = the frame (W).
//
// How the light is made. Every surface is cut fine (a corner or more to each pixel of the finished picture) and each corner is asked
// how much of the sun (a small disc, so shadows have soft edges) and how much of the sky it sees, by looking at the scene from
// some hundred directions (`bake`). So the shade in a crack, under a ledge and along the foot is what it would be, and the
// ground's shadow comes from the same sum. `light` in the shader puts that together; a flat piece of open ground comes out in
// exactly the colour it was given, so the banked sand and snow meet the game's own ground without a seam.
// <name>.beauty is the day's picture; <name>.light (after) is only what glows, and what its light falls on; <name>.rich only the
// glints of a rich Ore or Crystal, at the places the sun strikes and the camera sees.
const Q = new URLSearchParams(location.search), C = Q.get('c') || 'boulder', V = +(Q.get('v') || 1), B = Q.get('bio') || 'desert', QL = +(Q.get('q') || 1);
export const config = { pad: false, lights: false, size: 1024 };
const W = { crystal: 8.1, ore: 8.1 }[Q.get('c')] || 8.35, SUN = [-7.2, 14, -5], EL = 70;
let shaders = null, snapLight = null;
export const after = () => snapLight && snapLight();

export default async function (L) {
  const { THREE, rnd } = L, { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const R = (a, b) => a + (b - a) * rnd(), PI = Math.PI, v3 = (x, y, z) => new THREE.Vector3(x, y, z), pick = (a) => a[Math.floor(rnd() * a.length)];
  const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // (three keeps its colours linear)
  const BN = ['desert', 'jungle', 'polar', 'autumn', 'savanna', 'tropical', 'springs', 'swamp', 'volcanic', 'lunar', 'alien', 'hollow'].indexOf(B), OLD = BN < 3; // (the first three: their Stone is as it was)
  L.seed({ boulder: 5100, ore: 5200, crystal: 5300 }[C] + BN * 1000 + V * 17 + (C === 'crystal' && B === 'desert' && V === 3 ? 5 : 0)); // (that one: a throw that stays inside its tile)

  // ------------------------------------------------------------------ noise
  const hsh = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const s3 = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => s3(cl((x - a) / (b - a)));
  const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s3(x - i), v = s3(y - j), w = s3(z - k); const c = (a, b, d) => hsh(i + a, j + b, k + d); return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w); };
  const fb = (x, y, z, o = 4) => { let a = 0, m = 0.5; for (let k = 0; k < o; k++) { a += m * (vn(x, y, z) * 2 - 1); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3; m *= 0.5; } return a; };
  // cells: the distance to the nearest grain's middle and to the next (their difference is 0 on a joint), and the grain's own number
  const cell = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = 9, b = 9, id = 0; for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) for (let e = -1; e <= 1; e++) { const X = i + c, Y = j + d, Z = k + e, h = hsh(X, Y, Z), q = Math.hypot(X + h - x, Y + hsh(Y, Z, X) - y, Z + hsh(Z, X, Y) - z); if (q < a) { b = a; a = q; id = h; } else if (q < b) b = q; } return [a, b, id]; };
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  // ------------------------------------------------------------------ the biomes
  const BIO = {
    desert: { ground: '#a4744a', bank: ['#c39462', '#ab7a4f'], bankH: 0.62, wide: 0.95, wind: [0.5, 0.25], bounce: '#b06a38',
      stone: ['#e2d9c6', '#cbb18f', '#f1eadb', '#a26b42'], dust: '#b37d4e', ore: ['#2b2523', '#171414', '#4a3026'], host: ['#5b4740', '#33292a'] },
    jungle: { ground: '#536f2f', bank: ['#4a4426', '#51662c'], bankH: 0.26, wide: 0.7, wind: [0, 0.1], bounce: '#4d6a2a',
      stone: ['#b9bbb0', '#8b8f84', '#d3d3c8', '#6d6a55'], dust: '#6b6f4c', ore: ['#2f302c', '#191b19', '#4a3a2c'], host: ['#4a4d47', '#282b29'] },
    polar: { ground: '#d8e4ef', bank: ['#e9f1f8', '#dbe7f2'], bankH: 0.5, wide: 1.05, wind: [0.45, 0.3], bounce: '#c9daea',
      stone: ['#978f84', '#6c645b', '#b5ada1', '#4b443e'], dust: '#dfe8f2', ore: ['#2c2f38', '#181a21', '#4a3c38'], host: ['#4b5263', '#2b303c'] },
    autumn: { ground: '#6a4f28', bank: ['#54391c', '#6f4722'], bankH: 0.24, wide: 0.75, wind: [0, 0.1], bounce: '#8a5a2a',
      stone: ['#b9bab8', '#8b8d8b', '#d6d5cf', '#77684f'], dust: '#76572f', ore: ['#292624', '#161413', '#4a3020'], host: ['#4b4a46', '#2a2a28'] },
    savanna: { ground: '#a2854f', bank: ['#c2a468', '#a88449'], bankH: 0.32, wide: 0.8, wind: [0.3, 0.2], bounce: '#b88a48',
      stone: ['#f4d9ae', '#d49d60', '#fdeed0', '#a46233'], dust: '#c4a672', ore: ['#29221f', '#161312', '#4c2e1e'], host: ['#5a473a', '#33281f'] },
    tropical: { ground: '#d8ccb0', bank: ['#efe7d2', '#dfd3b6'], bankH: 0.62, wide: 1.0, wind: [0.45, 0.25], bounce: '#d8c9a4',
      stone: ['#9ea09c', '#6f7371', '#c6c8c2', '#464a49'], dust: '#d9d0bb', foot: ['#6f685a', 0.55, 1.35], ore: ['#2b2929', '#171616', '#4b352a'], host: ['#5a5852', '#333230'] },
    springs: { ground: '#b8a684', bank: ['#d8ab48', '#e8e0c8'], bankH: 0.2, wide: 0.7, wind: [0, 0.12], bounce: '#c08a48',
      stone: ['#8e8f8f', '#6b6d6e', '#b8b9b6', '#424344'], dust: '#d9b566', foot: ['#4b4640', 0.80, 1.5], ore: ['#2c2724', '#181513', '#54341f'], host: ['#5e5142', '#352d25'] },
    swamp: { ground: '#4a5430', bank: ['#2b2316', '#3c3320'], bankH: 0.36, wide: 0.85, wind: [0, 0.12], bounce: '#4b5a2e',
      stone: ['#99a29c', '#6b746f', '#bcc4bb', '#4a4735'], dust: '#40382a', foot: ['#221c12', 0.75, 1.25], ore: ['#252622', '#131412', '#41301f'], host: ['#454a42', '#252924'] },
    volcanic: { ground: '#544d49', bank: ['#766d67', '#928a82'], bankH: 0.4, wide: 0.9, wind: [0.4, 0.25], bounce: '#5c4640',
      stone: ['#4b4644', '#2c2929', '#6a6460', '#71402f'], dust: '#cbc2b6', ore: ['#1d1919', '#0e0c0c', '#43261c'], host: ['#4a4442', '#262222'] },
    lunar: { ground: '#77797e', bank: ['#8d8e92', '#7b7c81'], bankH: 0.24, wide: 0.7, wind: [0, 0], bounce: '#8a8788',
      stone: ['#ddceb4', '#c3a47e', '#efe6d2', '#93694a'], dust: '#96918b', ore: ['#2a2422', '#161313', '#4a3026'], host: ['#5b4b42', '#332a28'] },
    alien: { ground: '#614982', bank: ['#533873', '#6f4794'], bankH: 0.26, wide: 0.75, wind: [0, 0.1], bounce: '#8a5ab0',
      stone: ['#b8abbb', '#8d7f98', '#d8cdd8', '#5f4d74'], dust: '#7a5a98', ore: ['#292230', '#15111a', '#4a2c2a'], host: ['#564a62', '#2f2838'] },
    hollow: { ground: '#3a3540', bank: ['#2c2734', '#3b3146'], bankH: 0.26, wide: 0.75, wind: [0, 0.1], bounce: '#4a4058',
      stone: ['#a3969f', '#766a79', '#c0b5bd', '#4c4156'], dust: '#55485f', ore: ['#272128', '#131015', '#46291f'], host: ['#4d4552', '#2a2430'] },
  }[B];
  // (foot: only under the Stone: what darkens the ground there, how much, and how much firmer the shadow is; so it stands off ground of near its own colour)
  for (const k of ['ground', 'bounce', 'dust']) BIO[k] = lin(BIO[k]);
  const FOOT = C === 'boulder' && BIO.foot ? [lin(BIO.foot[0]), BIO.foot[1], BIO.foot[2]] : null;
  for (const k of ['stone', 'ore', 'host', 'bank']) BIO[k] = BIO[k].map(lin);

  // ------------------------------------------------------------------ meshes: position, normal, colour (linear), emit (day), glow (night), gloss
  const parts = [], root = L.getRoot();
  /** Keep geometry g (indexed or not, normals made here unless `flat` has them) with its colours. o: { col(i) -> [r,g,b], spec, gloss, name, emit, glow } */
  function add(g, col, o = {}) {
    if (!o.normals) g.computeVertexNormals();
    const n = g.attributes.position.count;
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aEmit', new THREE.BufferAttribute(o.emit || new Float32Array(n * 3), 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(o.glow || new Float32Array(n * 3), 3));
    g.setAttribute('aSpec', new THREE.BufferAttribute(o.specA || new Float32Array(n * 2).map((_, i) => (i % 2 ? o.gloss ?? 14 : o.spec ?? 0.05)), 2));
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
    const beds = o.beds ?? 0, bedK = o.bedK ?? 1, crack = o.crack ?? 1, rough = o.rough ?? 1, big = Math.max(sx, sy, sz), fit = Math.min(1, 0.25 + big * 0.42), n = v3(0, 0, 0), dents = new Float32Array(N), col = new Float32Array(N * 3), emit = o.emit ? new Float32Array(N * 3) : null, glow = o.emit ? new Float32Array(N * 3) : null, specA = o.specAt ? new Float32Array(N * 2) : null, info = new Array(o.emit || o.shape ? N : 0), soft = o.soft || 0, ridge = new Float32Array(N);
    const P = v3(0, 0, 0), y0 = o.y ?? 0;
    for (let i = 0; i < N; i++) {
      n.fromBufferAttribute(p, i).normalize(); let q = 1, q2 = 1.3, fy = 0;
      let pn = 0; for (const [f, h] of cuts) { const t = n.dot(f); if (t > 0.04) { const e = h / t; if (soft) pn += e ** -soft; if (e < q) { q2 = q; q = e; fy = f.y; } else if (e < q2) q2 = e; } }
      if (soft) q = Math.min(1, pn ** (-1 / soft) * 1.06); // (corners worn round: the smaller `soft`, the rounder)
      if (n.y < 0) { const hl = Math.hypot(n.x, n.z) || 1e-3, hx = n.x / hl, hz = n.z / hl; q = 1; pn = 0; for (const [f, h] of cuts) { const t = hx * f.x + hz * f.z; if (t > 0.04) { q = Math.min(q, h / t); if (soft) pn += (h / t) ** -soft; } } if (soft) q = Math.min(1, pn ** (-1 / soft) * 1.06); const w = q * Math.min(1, hl * 1.6) * (1 - 0.10 * n.y); P.set(hx * w * sx, n.y * sy, hz * w * sz); q2 = q + 1; } // (below its middle it goes straight down into the ground: no block hangs over)
      else P.set(n.x * q * sx, n.y * q * sy, n.z * q * sz);
      const X = P.x + s, Y = P.y, Z = P.z + s * 0.7, a = fb(X * 0.8, Y * 0.9, Z * 0.8, 3), b = fb(X * 2.7, Y * 3.1, Z * 2.7, 4), c = fb(X * 9, Y * 9, Z * 9, 3);
      ridge[i] = n.y > 0 ? sm(0.07, 0.01, q2 - q) : 0; const edge = soft ? 0 : sm(0.09, 0, q2 - q), chip = edge * sm(-0.05, 0.3, fb(X * 2.1 + 5, Y * 2.1, Z * 2.1, 3)); // (its edges knocked off here and there)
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
      if (specA) specA.set(o.specAt(q), i * 2);
    }
    return add(g, col, { normals: true, spec: o.spec, gloss: o.gloss, emit, glow, specA, ridge, name: 'rock' });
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
    const H0 = heights(o.on || parts), Hs = field(blur(H0.h, o.over ?? 0.05)), Hw = field(blur(H0.h, o.wide ?? 0.12)), Hq = field(blur(H0.h, 0.42)), step = (o.step ?? 0.034) / Math.sqrt(QL), n = Math.ceil(8.8 / step), P = new Float32Array((n + 1) * (n + 1) * 3), T = new Float32Array((n + 1) * (n + 1)), col = new Float32Array(P.length), idx = [], thin = o.thin ?? 0.05;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = -4.4 + i * step, z = -4.4 + j * step, k = j * (n + 1) + i, h = H0.at(x, z), hs = Hs.at(x, z), nn = Hw.n(x, z, 0.07); let t = -1;
      if (h > (o.min ?? 0.12)) { const under = hs - h; t = thick(x, z, h, nn, under, Hq.at(x, z) - h); if (h - hs > 0.12 || Math.abs(under) > 0.4) t = -1; }
      T[k] = t; P[k * 3] = x; P[k * 3 + 1] = t > 0 ? Math.max(h, mix(h, hs, 0.8)) + t : h - 0.03; P[k * 3 + 2] = z;
      const c = colour(x, z, t, nn); col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1, hi = Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1], P[d * 3 + 1]), lo = Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1], P[d * 3 + 1]); if ((T[a] > 0) + (T[b] > 0) + (T[c] > 0) + (T[d] > 0) < 1 || hi - lo > (o.drop ?? 0.3)) continue; idx.push(a, c, b, b, c, d); }
    if (!idx.length) return null;
    // (only the corners that are used)
    const map = new Map(), Q3 = [], C3 = [], CV = [], GL = []; const ix = idx.map((k) => { let m = map.get(k); if (m === undefined) { m = map.size; map.set(k, m); const x = P[k * 3], z = P[k * 3 + 2]; Q3.push(x, P[k * 3 + 1], z); C3.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); CV.push(sm(-0.1 * thin, thin, T[k] + 0.6 * thin * fb(x * 9, 6, z * 9, 3))); GL.push(...(o.light ? o.light(x, z, T[k]) : [0, 0, 0])); } return m; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q3, 3)); g.setIndex(ix);
    g.setAttribute('aBank', new THREE.Float32BufferAttribute(CV, 1)); // (how much of it lies at each point: its thin rim is grains with the rock between them, not a cut edge)
    return add(g, new Float32Array(C3), { spec: o.spec ?? 0.02, gloss: o.gloss ?? 8, glow: new Float32Array(GL), name: 'settled' });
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
  /** Fallen leaves, n of them: blown together in the cracks and hollows and along the foot, a few on the tops. kinds: colours. */
  function leaves(n, kinds, r0, r1) {
    const H = heights(), Hs = field(blur(H.h, 0.16)), F = field(blur(H.h.map((h) => (h > 0.25 ? 1 : 0)), 0.3)), P = [], K = [], I = [];
    const star = [1, 0.5, 0.86, 0.42, 0.62, 0.36, 0.3, 0.36, 0.62, 0.42, 0.86, 0.5], oval = [1, 0.72, 0.5, 0.42, 0.4, 0.5, 0.72, 0.5, 0.4, 0.42, 0.5, 0.72]; // (a maple's five points; a birch's plain leaf)
    for (let t = 0, k = 0; t < n * 400 && k < n; t++) {
      const x = R(-3.75, 3.75), z = R(-3.5, 3.75), h = H.at(x, z), f = F.at(x, z), nn = Hs.n(x, z, 0.1), un = Hs.at(x, z) - h; let y;
      if (h > 0.2) { if (nn.y < 0.72 || (un < 0.02 && rnd() > 0.02)) continue; y = Math.max(h, Hs.at(x, z)) + R(0.04, 0.09); }
      else { if (f < 0.03 || rnd() > f * 1.6) continue; y = h + R(0.05, 0.2) * Math.min(1, f * 3); }
      const r = R(r0, r1) * (h > 0.2 ? 1.1 : 1), sh = rnd() < 0.62 ? star : oval, c = mul3(pick(kinds), R(0.75, 1.2)), up = nn.clone().add(v3(R(-0.35, 0.35), 0, R(-0.35, 0.35))).normalize(), u = v3(Math.cos(t), 0, Math.sin(t)).cross(up).normalize(), w = up.clone().cross(u), b = P.length / 3, curl = R(-0.1, 0.45), m = sh.length; k++;
      P.push(x, y + 0.01, z); K.push(...mul3(c, 1.12));
      for (let i = 0; i < m; i++) { const a = i / m * 2 * PI, q = r * sh[i], du = Math.cos(a) * q, dw = Math.sin(a) * q, l = curl * (du * du + dw * dw) / r; P.push(x + u.x * du + w.x * dw + up.x * l, y + u.y * du + w.y * dw + up.y * l, z + u.z * du + w.z * dw + up.z * l); K.push(...mul3(c, i % 2 ? 0.72 : 0.95)); I.push(b, b + 1 + i, b + 1 + (i + 1) % m); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    add(g, new Float32Array(K), { normals: true, spec: 0.03, gloss: 14, name: 'leaf' });
  }
  /** The Bloom's caps: little domes that shine by themselves, in twos and fives where something can hold on. Kept in `lamps` for their light on what is round them. */
  const lamps = [];
  function caps(n, colour, o = {}) { // (o.few: small clusters)
    const H = heights(), Hs = field(blur(H.h, 0.16)), F = field(blur(H.h.map((h) => (h > 0.25 ? 1 : 0)), 0.22)), seats = [];
    for (let t = 0; t < 9000 && seats.length < n; t++) {
      const x = R(-3.3, 3.3), z = R(-2.8, 3.3), h = H.at(x, z), f = F.at(x, z), un = Hs.at(x, z) - h; if (h > 0.2 ? un < 0.05 || un > 0.5 || rnd() > 0.5 : f < 0.12 || f > 0.4) continue; if (seats.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.3)) continue; seats.push([x, z]); }
    for (const [x, z] of seats) for (let k = 0, m = 3 + Math.floor(rnd() * (o.few ? 2 : 6)); k < m; k++) {
      const a = R(0, 6.28), d = k ? R(0.14, 0.5) : 0, r = (k ? mix(0.05, 0.12, rnd() ** 2) : R(0.12, 0.17)) * (o.r ?? 1), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, y = Math.max(0, H.at(X, Z)) + r * R(0.4, 1.2);
      const g = new THREE.SphereGeometry(r, 22, 16); g.deleteAttribute('uv'); g.scale(1, 0.62, 1); g.translate(X, y, Z); const p = g.attributes.position, N = p.count, c = new Float32Array(N * 3), e = new Float32Array(N * 3), l = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { const t = sm(0.12, 0.62, (p.getY(i) - y) / r + 0.10), sp = sm(0.1, 0.3, fb(p.getX(i) * 14, p.getY(i) * 14, p.getZ(i) * 14, 2)); c.set(mul3(mix3(mul3(colour, 0.35), mix3(colour, [1, 1, 1], 0.35), t), (1 - 0.35 * sp) * 0.8), i * 3); e.set(mul3(colour, 0.03 + 0.12 * t), i * 3); l.set(mul3(mix3(colour, [1, 1, 1], 0.25 * t), (0.45 + 0.75 * t) * (1 - 0.3 * sp)), i * 3); }
      add(g, c, { emit: e, glow: l, spec: 0.3, gloss: 40, name: 'cap' }); lamps.push([X, y + r, Z, r * r]);
    }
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

  // =================================================================== Stone: pale rock in broken blocks, the big ones and what they lost
  const [T0, T1, T2, T3] = BIO.stone, dust = BIO.dust;
  const lie = (q, k = 1) => sm(0.55, 0.92, q.ny) * sm(-0.15, 0.3, fb(q.x * 1.1 + 3, 1, q.z * 1.1 + 9, 3)) * k;                 // (dust in the hollows of what faces up)
  const low = (q, h) => sm(h * (0.5 + 0.9 * (0.5 + fb(q.x * 1.6, 2, q.z * 1.6, 3))), 0, q.y);                                   // (and rubbed up from the ground)
  /** What the place does to any rock in it: rubbed up from the ground, washed down from the top. k: 0 Stone, 1 Ore, 2 under the Crystal. */
  const worn = (c, q, k) => {
    const e = [1, 0.55, 0.9][k];
    if (B === 'autumn') { c = mix3(c, dust, 0.6 * e * low(q, 0.6)); if (!k) { const li = sm(0.16, 0.26, fb(q.x * 2.1 + 90, q.y * 2.1, q.z * 2.1, 3)); c = mix3(c, lin('#a5ab86'), li * 0.5); const lo = sm(0.27, 0.33, fb(q.x * 2.9 + 40, q.y * 2.9, q.z * 2.9, 3)); c = mix3(c, lin('#c98a35'), lo * 0.6); } }
    if (B === 'savanna') { c = mix3(c, dust, 0.55 * e * low(q, 0.5)); if (!k) { const st = sm(0.05, 0.34, fb(q.x * 1.5 + 9, q.y * 0.35, q.z * 1.5, 4)) * sm(1.0, 0.55, q.ny); c = mix3(c, lin('#7d3f1f'), st * 0.6); c = mix3(c, lin('#f7e6c4'), 0.5 * sm(0.12, 0.3, fb(q.x * 0.9 + 30, q.y, q.z * 0.9, 3)) * sm(0.6, 0.9, q.ny)); } }
    if (B === 'tropical') { c = mix3(c, dust, (k ? 0.12 : 0.3) * lie(q)); c = mix3(c, dust, 0.65 * e * low(q, 0.45)); if (!k) c = mix3(c, lin('#7f8a66'), 0.28 * sm(0.0, 0.3, fb(q.x * 1.1 + 70, q.y, q.z * 1.1, 3)) * sm(1.6, 0.3, q.y)); }
    if (B === 'springs') { c = mix3(c, k ? lin('#d9a13c') : lin('#4a4742'), 0.6 * e * low(q, 0.42)); if (k) c = mix3(c, lin('#e9dfc4'), (k === 1 ? 0.18 : 0.4) * lie(q)); }
    if (B === 'swamp') { c = mul3(c, 1 - 0.45 * e * sm(1.5, 0.2, q.y + 0.5 * fb(q.x * 1.3, 3, q.z * 1.3, 3))); c = mix3(c, dust, 0.75 * e * low(q, 0.55)); if (!k) { const wet = sm(0.0, 0.35, fb(q.x * 1.0 + 50, q.y * 0.35, q.z * 1.0, 3)) * sm(0.95, 0.6, q.ny); c = mul3(c, (1 - 0.35 * wet) * (1 + 0.16 * sm(0.55, 0.9, q.ny))); } }
    if (B === 'volcanic') c = mix3(c, dust, (k === 1 ? 0.12 : 0.42) * lie(q) + 0.35 * e * low(q, 0.4));
    if (B === 'lunar') { c = mix3(c, dust, (k === 1 ? 0.06 : 0.16) * lie(q)); c = mix3(c, dust, 0.6 * e * low(q, 0.34)); }
    if (B === 'alien' || B === 'hollow') { const g = lin(B === 'alien' ? '#6d3c96' : '#43335c'); c = mix3(c, g, 0.65 * e * low(q, 0.7)); c = mix3(c, g, 0.6 * e * sm(0.5, 0.15, q.d)); if (!k && B === 'hollow') { const fl = sm(0.08, 0.3, fb(q.x * 2.2 + 9, q.y * 0.3, q.z * 2.2, 3)); c = mix3(c, lin('#d8d0cf'), 0.4 * fl); } }
    return c;
  };
  const stoneTone = (q) => {
    const f = fb(q.x * 0.7 + q.s, q.y * 1.5, q.z * 0.7, 4), g = fb(q.x * 3.1, q.y * 3.1 + q.s, q.z * 3.1, 4);
    let c = mix3(T0, T1, cl(0.32 + f * 1.1 + (q.bid - 0.5) * (B === 'desert' ? 0.9 : 0.25)) * 0.9); c = mix3(c, T2, cl(g * 1.5 - 0.1) * 0.6); c = mix3(c, T3, cl(q.bed * (B === 'desert' ? 0.5 : 0.35) + sm(0.16, 0.42, f + 0.3 * g) * 0.4));
    c = mul3(c, (0.4 + 0.66 * q.d) * (0.96 + 0.2 * g));
    if (B === 'desert') { c = mix3(c, dust, 0.55 * lie(q)); c = mix3(c, dust, 0.6 * low(q, 0.55)); }
    if (B === 'jungle') { const wet = sm(0.1, 0.4, fb(q.x * 0.8 + 50, q.y * 0.35, q.z * 0.8, 3)); c = mul3(c, 1 - 0.35 * wet); c = mix3(c, lin('#4f5a2c'), 0.6 * low(q, 0.8)); const li = sm(0.2, 0.3, fb(q.x * 2.2 + 90, q.y * 2.2, q.z * 2.2, 3)); c = mix3(c, lin('#9fae7d'), li * 0.45); }
    if (B === 'polar') { c = mix3(c, dust, 0.5 * lie(q)); c = mix3(c, lin('#c3d3e4'), 0.3 * sm(0.05, 0.3, g) + 0.35 * low(q, 0.5)); }
    if (q.m && q.m.pit) c = mul3(c, 1 - (B === 'volcanic' ? 0.75 : 0.6) * q.m.pit);
    if (!OLD) c = worn(c, q, 0);
    return c;
  };
  /** Travertine, the grey kind: hot water laid it down in thin sheets, light and dark, with hollow layers between; broken into blocks, the sheets run through them aslant and show on their tops too, where a crust of chalk lies. (Grey, as the ground there is cream and honey: in the ground's own colours it was lost.) */
  function banded(x, z, s, rot, tilt) {
    const dip = R(0.42, 0.62), da = R(0.9, 2.2), dx = Math.cos(da) * dip, dz = Math.sin(da) * dip, S9 = R(5, 90), per = 1.5, at = (px, py, pz) => py * 1.0 + px * dx + pz * dz + 0.16 * fb(px * 0.9 + S9, py * 0.9, pz * 0.9, 3) + 0.03 * fb(px * 4 + S9, py * 4, pz * 4, 2);
    const layer = (h) => { const u = h * per * 2.1 + S9, i = Math.floor(u), f = u - i; return { id: hsh(i, 3, 8), f, joint: hsh(i, 9, 8) > 0.45 ? sm(0.22, 0.05, Math.abs(f - 0.12)) : 0 }; };
    rock({ x, z, y: -0.04 * s[1], s: s.map((k) => k * 1.24), rot, tilt, d: 26 + s[0] * 30, sides: 5, corners: 6, crack: 0.8, rough: 0.9, spec: 0.07, gloss: 18,
      shape: (px, py, pz) => { const h = at(px, py, pz), l = layer(h), po = sm(0.12, 0.3, fb(px * 5 + S9, py * 9, pz * 5, 3)) * l.joint; return { h, l, po, push: 0.10 * (l.id - 0.5) - 0.13 * l.joint * (0.5 + po) }; },
      tone: (q) => { const { h, l, po } = q.m, g = fb(q.x * 3, q.y * 3 + q.s, q.z * 3, 3), fine = hsh(Math.floor(h * 31 + S9), 5, 8), crust = sm(0.05, 0.3, fb(q.x * 0.9 + 60, q.y, q.z * 0.9, 3)) * sm(0.6, 0.9, q.ny);
        let c = l.id < 0.30 ? mix3(T1, T3, 0.15 + 0.5 * l.id / 0.3) : l.id < 0.55 ? mix3(T1, T0, (l.id - 0.3) * 2.6) : mix3(T0, T2, (l.id - 0.55) * 2.2); c = mix3(c, fine > 0.6 ? T2 : T3, fine > 0.6 ? 0.22 : fine < 0.22 ? 0.25 : 0);
        c = mul3(c, (0.42 + 0.64 * q.d) * (1 - 0.40 * l.joint - 0.35 * po) * (0.96 + 0.25 * g)); c = mix3(c, mul3(lin('#f1eee4'), 0.55 + 0.5 * q.d), 0.85 * crust * (1 - 0.6 * l.joint)); return worn(c, q, 0); } });
  }
  if (C === 'boulder') {
    // each: [x, z, half sizes, turn, tilt]; a big block and what broke off it, a split slab, a stack of beds
    const beds = { desert: 3.4, jungle: 1.6, polar: 2.3, autumn: 1.2, tropical: 1.4, swamp: 1.7, alien: 2.0, hollow: 1.6 }[B] || 0, bk = { desert: 1, jungle: 0.6, polar: 0.8, autumn: 0.5, tropical: 0.5, swamp: 0.7, alien: 0.7, hollow: 0.6 }[B] || 0;
    // how each place's rock breaks and wears: soft: round cornered (kopje boulders, coral rock), pits: holes, of the sea's and of gas
    const make = { savanna: { soft: 9, corners: 5, crack: 0.9, rough: 0.9 }, tropical: { soft: 9, rough: 1.5, crack: 0.5, pits: [1.9, 4.2, 0.15] }, swamp: { soft: 16, rough: 1.1, crack: 1.3, specAt: (q) => { const w = sm(0.0, 0.3, fb(q.x * 1.0 + 50, q.y * 0.35, q.z * 1.0, 3)); return [0.04 + 0.13 * w, 12 + 26 * w]; } },
      volcanic: { rough: 1.3, crack: 0.8, corners: 8, pits: [2.6, 5.4, 0.12] }, lunar: { sides: 4, corners: 9, crack: 1.5, rough: 0.55, spec: 0.07 }, autumn: { corners: 8 }, alien: { rough: 1.1 }, hollow: { soft: 14, crack: 1.1, rough: 1.1, specAt: (q) => { const w = sm(0.08, 0.3, fb(q.x * 2.2 + 9, q.y * 0.3, q.z * 2.2, 3)); return [0.04 + 0.12 * w, 14 + 20 * w]; } } }[B] || {};
    const holes = (sz) => (px, py, pz, s) => { const [f1, f2, dp] = make.pits, w = 0.35 * fb(px * 1.3 + s, py * 1.3, pz * 1.3, 2), [a, , ia] = cell(px * f1 + s + w, py * f1 + w, pz * f1), [b, , ib] = cell(px * f2 + s * 2, py * f2 + w, pz * f2), gate = sm(-0.35, 0.15, fb(px * 0.7 + s, py * 0.7, pz * 0.7 + 4, 2)), p1 = ia > 0.42 ? sm(0.46, 0.16, a) : 0, p2 = ib > 0.3 ? sm(0.45, 0.2, b) : 0; return { pit: cl(p1 + p2 * 0.8) * gate, push: -dp * gate * (p1 + 0.45 * p2) * Math.min(1, sz * 0.7) }; };
    const lay = [
      [[-0.75, -0.75, [2.35, 2.0, 1.95], 0.35, 0.1], [2.15, 0.75, [1.3, 1.15, 1.15], 1.1, 0.2], [-2.35, 1.75, [0.98, 0.75, 0.85], 2.2, 0.3], [0.35, 2.05, [0.75, 0.6, 0.62], 0.7, 0.4]],
      [[1.05, -0.95, [2.0, 2.15, 1.8], 1.9, 0.08], [-1.55, -0.1, [1.6, 1.45, 1.5], 0.5, 0.16], [2.35, 1.6, [1.0, 0.7, 0.9], 0.2, 0.3], [-0.2, 1.95, [1.1, 0.75, 0.8], 1.4, 0.25], [-2.85, 1.85, [0.6, 0.5, 0.5], 2.6, 0.4]],
      [[-1.3, -1.0, [1.85, 1.75, 1.7], 0.9, 0.12], [1.35, -0.45, [1.95, 1.4, 1.75], 2.4, 0.1], [-0.35, 1.5, [1.45, 0.95, 1.1], 0.15, 0.2], [2.55, 1.85, [0.8, 0.6, 0.7], 1.2, 0.35], [-2.75, 1.45, [0.72, 0.62, 0.6], 0.4, 0.4]],
    ][V - 1];
    if (B === 'springs') for (const [x, z, s, rot, tilt] of lay) banded(x * 1.04, z * 1.04, s, rot + 0.6, tilt * 1.5);
    else for (const [x, z, s, rot, tilt] of lay) rock({ x: x * 1.04, z: z * 1.04, y: -0.04 * s[1], s: s.map((k) => k * 1.24), rot, tilt, beds, bedK: bk, d: 26 + s[0] * 28, sides: pick([4, 5, 5]), tone: stoneTone, spec: B === 'jungle' ? 0.1 : 0.04, gloss: 12, ...make, shape: make.pits ? holes(s[0]) : undefined });
    rubble(15, stoneTone, 0.09, 0.4);
  }

  // =================================================================== Ore: a dark outcrop, broken open on ragged bodies of ore with fire still in them
  const [O0, O1, O2] = BIO.ore;
  const oreTone0 = (q) => { const f = fb(q.x * 0.8 + q.s, q.y, q.z * 0.8, 4), g = fb(q.x * 2.6 + 9, q.y * 2.6 + q.s, q.z * 2.6, 4); let c = mix3(O0, O1, cl(0.4 + g * 1.2)); c = mix3(c, O2, sm(0.05, 0.35, f + 0.3 * g) * 0.65); c = mul3(c, 0.32 + 0.62 * q.d); if (B === 'desert') { c = mix3(c, dust, 0.10 * lie(q)); c = mix3(c, dust, 0.4 * low(q, 0.3)); } if (B === 'jungle') c = mix3(c, lin('#3d4a22'), 0.4 * low(q, 0.5)); if (B === 'polar') { c = mix3(c, dust, 0.14 * lie(q)); c = mix3(c, lin('#aebfd2'), 0.3 * low(q, 0.4)); } return OLD ? c : worn(c, q, 1); };
  if (C === 'ore') {
    const lay = [
      [[-0.6, -0.65, [2.5, 1.75, 2.4], 0.5, 0.1], [2.0, 0.45, [1.55, 1.2, 1.6], 1.3, 0.2], [-1.95, 1.75, [1.3, 0.85, 1.05], 2.0, 0.25], [0.6, 1.95, [1.2, 0.8, 0.95], 0.3, 0.3]],
      [[0.75, -0.75, [2.4, 1.85, 2.3], 2.1, 0.1], [-1.8, 0.05, [1.7, 1.3, 1.8], 0.8, 0.16], [1.85, 1.65, [1.35, 0.85, 1.05], 0.1, 0.25], [-0.45, 2.0, [1.15, 0.75, 0.9], 1.4, 0.3]],
      [[-0.85, -0.95, [2.15, 1.85, 1.85], 1.1, 0.12], [1.6, 0.35, [1.6, 1.2, 1.45], 2.6, 0.14], [-2.35, 1.55, [1.1, 0.8, 0.95], 0.2, 0.2], [0.35, 2.15, [0.8, 0.55, 0.6], 1.2, 0.3], [2.75, 2.25, [0.5, 0.42, 0.45], 0.5, 0.35]], // (not a square: its corner at the back is empty, a lump sticks out in front)
    ][V - 1];
    // where the ore runs: sheets through the whole outcrop (one noise in the world, so a seam goes on from block to block), fat here, pinched out there
    // (few and broad, in the body of the rock with dark rock all round them: that is what still reads as Ore from far out, where fine ones turn to brown)
    const S1 = 300 + V * 37, bands = [ // [a point it passes, its way, half its width, 1: only onward from there]
      [[-0.75, -0.5, 0.62, 0.33, 0], [-0.2, -0.05, 2.35, 0.21, 1], [2.05, 0.55, 2.1, 0.24, 0], [-2.0, 1.75, 0.3, 0.20, 0]],
      [[0.85, -0.8, 2.45, 0.34, 0], [1.0, -0.9, 0.35, 0.21, 1], [-1.75, 0.1, 0.7, 0.24, 0], [1.9, 1.6, 0.1, 0.20, 0]],
      [[-0.9, -0.95, 0.95, 0.33, 0], [1.6, 0.3, 0.55, 0.29, 0], [0.4, -0.2, 2.4, 0.18, 1], [-2.35, 1.5, 0.3, 0.21, 0]],
    ][V - 1].map((b, k) => [b[0], b[1], b[2] + 0.5 * (hsh(BN, k, 77 + V) - 0.5), b[3] * (0.88 + 0.24 * hsh(BN, k, 177 + V)), b[4]]); // (not the same way in every biome)
    const sheet = (x, y, z) => { let k = -9; const wa = 0.75 * fb(x * 0.75 + S1, y * 0.6 + 3, z * 0.75, 3) + 0.30 * fb(x * 2.6, y * 2.6 + S1, z * 2.6, 3), wd = 0.62 + 0.95 * sm(-0.3, 0.35, fb(x * 0.8 + 9, y * 0.6, z * 0.8 + S1, 2)); for (const [px, pz, an, w, on] of bands) { const dx = x - px, dz = z - pz, l = dx * Math.cos(an) + dz * Math.sin(an), a = -dx * Math.sin(an) + dz * Math.cos(an) - 0.25 * y + wa; if (Math.abs(l) > 3.4 || (on && l < 0)) continue; k = Math.max(k, 1 - Math.abs(a) / (w * wd)); } return Math.max(-1, k); };
    const runs = Array.from({ length: 5 }, (_, k) => { const a = [0.35, 0.05, -0.3][V - 1] + R(-0.22, 0.22), e = R(-0.35, 0.35); return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), (k - 2) * 1.25 + R(-0.3, 0.3), R(5, 90)]; });
    const thread = (x, y, z) => { let b = 0; for (const [i, j, k, d, s] of runs) { const a = Math.abs(x * i + y * j + (z - 0.4) * k - d + 0.85 * fb(x * 0.55 + s, y * 0.55, z * 0.55, 3) + 0.10 * fb(x * 3.4 + s, y * 3.4, z * 3.4, 2)); if (a < 0.07) b = Math.max(b, sm(0.065, 0.012, a) * sm(-0.1, 0.12, fb(x * 0.7 + s, y * 0.7, z * 0.7 + s, 2))); } return b; };   // (thin seams, molten still, where the rock cracked)
    const gold = lin('#ffb23e'), cop = lin('#ff7212'), rustC = lin('#cf4d10'), deep = lin('#4a1c0e'), hot = lin('#ff5a12'), white = lin('#ffc062');
    for (const [x, z, s, rot, tilt] of lay) {
      const y = -0.03 * s[1], S2 = s.map((k) => k * 1.3), ct = Math.cos(rot), st = Math.sin(rot);
      rock({ x, z, y, s: S2, rot, tilt, d: 28 + s[0] * 30, crack: 1.3, sides: 5, corners: 8, beds: 1.5, bedK: 0.7, rough: 1.15, tone: (q) => {
        const c0 = oreTone0(q), m = q.m; if (m.k <= 0) return mix3(m.k > -0.5 ? mix3(c0, rustC, (0.5 + m.k) * 0.45) : c0, deep, m.th); // (a rusty stain round each body)
        let c = mix3(cop, gold, cl(m.id * 1.6 - 0.75)); c = mix3(c, rustC, cl((0.3 - m.id) * 4) * 0.7); c = mix3(c, deep, sm(0.10, 0.01, m.j) * 0.8); return mul3(c, (0.72 + 0.6 * q.d) * (0.95 + 0.4 * fb(q.x * 7, q.y * 7, q.z * 7, 2))); },
      shape: (px, py, pz) => { const X = px * ct - pz * st + x, Z = px * st + pz * ct + z, Y = py + y, k = sheet(X, Y, Z), wa = 0.9 * fb(X * 0.9, Y * 0.9 + S1, Z * 0.9, 2), wb = 0.9 * fb(X * 0.9 + 40, Y * 0.9 + S1, Z * 0.9, 2), cs = 3.3, [a, b, id] = cell(X * cs + S1 + wa * 2, Y * cs * 0.8 + wb, Z * cs + wb * 2); const on = sm(0, 0.3, k), th = k > 0 ? 0 : thread(X, Y, Z); return { k, id, j: b - a, a, th, push: -0.10 * th + on * (0.085 * sm(0.0, 0.14, b - a) * (0.3 + id) - 0.02 + 0.05 * (hsh(id * 999, 1, 2) - 0.5) * a) - 0.05 * sm(-0.35, 0, k) * (1 - on) - 0.16 * sm(0.72, 0.95, k) * sm(0.02, 0.2, fb(X * 0.8, Y * 0.8, Z * 0.8 + S1, 2)), X, Y, Z }; },
      emit: (q) => { // the embers: in the heart of the fat bodies, in the joints between the grains
        const m = q.m; if (m.th > 0.02) { const t = m.th, c = mix3(hot, white, t * t * 0.55); return [mul3(c, t * 1.25), mul3(c, t * 1.2)]; } const w = sm(-0.02, 0.2, fb(m.X * 0.8, m.Y * 0.8, m.Z * 0.8 + S1, 2)), h = sm(0.45, 0.95, m.k) * w, e = h * (0.34 + 0.95 * sm(0.14, 0.0, m.j)), t = cl(e), c = mix3(hot, white, t * t * 0.7); return [mul3(c, e * 1.0 + 0.16 * sm(0, 0.4, m.k)), mul3(c, e * 1.2 + 0.20 * sm(0, 0.5, m.k))]; },
      specAt: (q) => (q.m.k > 0 ? [0.16 * (0.3 + q.m.id), 22] : [0.045, 14]) });
    }
    rubble(V === 3 ? 15 : 9, oreTone0, 0.09, V === 3 ? 0.36 : 0.32);
    rubble(5, (q) => mul3(mix3(cop, rustC, cl(0.4 + fb(q.x * 3, q.y * 3, q.z * 3, 3) * 1.5)), 0.5 + 0.6 * q.d), 0.09, 0.2, { d1: 3.4 });
  }

  // =================================================================== Crystals
  const [H0c, H1c] = BIO.host;
  const hostTone = (q) => { const g = fb(q.x * 1.9 + 9, q.y * 1.9 + q.s, q.z * 1.9, 4); let c = mul3(mix3(H0c, H1c, cl(0.45 + g * 1.3)), 0.5 + 0.7 * q.d); if (B === 'desert') { c = mix3(c, dust, 0.25 * lie(q)); c = mix3(c, dust, 0.55 * low(q, 0.3)); } if (B === 'jungle') c = mix3(c, lin('#46552a'), 0.6 * low(q, 0.6)); if (B === 'polar') { c = mix3(c, dust, 0.45 * lie(q)); c = mix3(c, lin('#c3d3e4'), 0.4 * low(q, 0.4)); } return OLD ? c : worn(c, q, 2); };
  const hearts = [];
  if (C === 'crystal') {
    const lay = [
      [[-0.1, 0.55, [2.15, 0.85, 1.75]], [-2.2, 1.45, [1.15, 0.6, 0.95]], [2.15, 1.4, [1.2, 0.6, 1.0]]],
      [[-0.65, 0.4, [2.0, 0.85, 1.65]], [1.85, 0.75, [1.5, 0.7, 1.25]], [-2.6, 1.75, [0.9, 0.5, 0.75]], [0.7, 2.1, [0.9, 0.5, 0.7]]],
      [[0.65, 0.45, [2.0, 0.85, 1.7]], [-1.7, 0.85, [1.55, 0.7, 1.25]], [2.75, 1.65, [0.85, 0.5, 0.7]], [-0.35, 2.15, [0.95, 0.5, 0.7]]],
    ][V - 1];
    for (const [x, z, s] of lay) rock({ x, z, y: -0.05, s: s.map((k) => k * 1.15), rot: R(0, 3), d: 24 + s[0] * 22, rough: 1.2, corners: 8, crack: 1.2, tone: hostTone, spec: 0.06 });
    rubble(10, hostTone, 0.09, 0.3);
    const H = heights(), P = [], NR = [], K = [], E = [], G = [], SP = [], sunD = v3(...SUN).normalize(), view = v3(0, -Math.sin(EL * PI / 180), -Math.cos(EL * PI / 180));
    /** One crystal: six sides, a point of six faces that don't quite meet, its edges worn; clear, with clouds at the root and veils in it. */
    function prism(x, z, r, len, dir, clear, sink = 0.35) {
      const h = H.at(x, z), base = v3(x, h - sink * r - 0.12, z), up = dir.clone().normalize(), u = (Math.abs(up.y) < 0.95 ? v3(0, 1, 0) : v3(0, 0, 1)).cross(up).normalize(), w = up.clone().cross(u), tw = R(0, 1), pl = [], total = len + sink * r;
      const nw = (a, e) => u.clone().multiplyScalar(Math.cos(a) * Math.cos(e)).addScaledVector(w, Math.sin(a) * Math.cos(e)).addScaledVector(up, Math.sin(e)), wide = Array.from({ length: 6 }, () => r * R(0.72, 1.02));
      const side = [], tip = []; const tz = total + r * 0.2, off = [R(-0.25, 0.25) * r, R(-0.25, 0.25) * r];
      for (let k = 0; k < 6; k++) { const a = tw + k * PI / 3, n = nw(a, 0); side.push([n, wide[k]]); }
      for (let k = 0; k < 6; k++) { const a = tw + k * PI / 3, n = nw(a, 0.66), drop = r * (k % 2 ? R(0.0, 0.5) : R(-0.1, 0.12)); tip.push([n, (tz + r * 0.9) * Math.sin(0.66) + (Math.cos(a) * off[0] + Math.sin(a) * off[1]) * Math.cos(0.66) - drop * 0.6]); }
      const all = [...side, ...tip]; const bev = r * 0.026, more = [];
      for (let k = 0; k < 6; k++) { const a = side[k], b = side[(k + 1) % 6], n = a[0].clone().add(b[0]); const l = n.length(); more.push([n.divideScalar(l), (a[1] + b[1]) / l - bev]); }       // (worn edges: narrow faces that catch the light)
      for (const [n, d] of [...all, ...more]) pl.push([n.x, n.y, n.z, d]); pl.push([-up.x, -up.y, -up.z, 0.02]);
      const F = solid(pl), nrm = pl.map((q) => v3(q[0], q[1], q[2])), dd = pl.map((q) => q[3]), last = pl.length - 1, sd = R(0, 90), eta = 1 / 1.54;
      const refr = (d, n, e) => { const c = -n.dot(d), k = 1 - e * e * (1 - c * c); return k < 0 ? null : d.clone().multiplyScalar(e).addScaledVector(n, e * c - Math.sqrt(k)); };
      const facet = nrm.map(() => R(0.72, 1.2)), age = R(0.85, 1.1);
      for (const f of F) {
        if (f.id === last) continue;
        const tr = []; fine(f.pts, (0.05 + 0.02 * r) / Math.sqrt(QL), tr); const n = f.n, bevel = f.id >= 12;
        for (let t = 0; t < tr.length; t += 3) { const a = tr[t], b = tr[t + 1], c = tr[t + 2], flip = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0;
          for (const p of flip ? [a, c, b] : [a, b, c]) {
            const y = p.dot(up) / (total + r), wp = p.clone().add(base); P.push(wp.x, wp.y, wp.z); NR.push(n.x, n.y, n.z);
            // through it: in by this face to the far side. The sun stands behind, so where it comes in at the back the crystal is lit through;
            // the farther the way, the deeper the violet; and the far edges show through as pale lines
            const d = refr(view, n, eta) || view; let e1 = 1e9, e2 = 1e9, id = 0; for (let m = 0; m < nrm.length; m++) { const v = nrm[m].dot(d); if (v > 1e-6) { const s = (dd[m] - nrm[m].dot(p)) / v; if (s > 1e-5) { if (s < e1) { e2 = e1; e1 = s; id = m; } else if (s < e2) e2 = s; } } }
            const root0 = id === last, back = root0 ? 0.30 : 0.16 + 1.05 * Math.max(0, nrm[id].dot(sunD)) ** 1.2 * facet[id], thin = Math.exp(-e1 / (1.5 * r)), rib = root0 ? 0 : sm(0.13 * r, 0.0, e2 - e1) * 0.4, wave = 0.75 + 0.9 * fb((p.x + d.x * e1 * 0.5) * 2 / (r + 0.3) + sd, (p.y + d.y * e1 * 0.5) * 1.1, (p.z + d.z * e1 * 0.5) * 2 / (r + 0.3), 3), lum = cl((back * (0.45 + 0.75 * thin) + rib) * wave, 0, 1.3);
            // clouds at the root and along old breaks inside, clear and bright toward the point
            const N1 = fb(wp.x * 2.6 + sd, wp.y * 2.6, wp.z * 2.6, 3), veil = sm(0.05, 0.0, Math.abs(fb(wp.x * 1.4 + sd, wp.y * 1.4 + 5, wp.z * 1.4, 3))) * 0.55, cloud = cl(sm(0.62, 0.06, y + 0.22 * N1) * (1.15 - clear * 0.45) + veil * 0.5 * sm(0.95, 0.4, y));
            const tipK = sm(0.45, 1.0, y), body = mul3(mix3([0.27, 0.10, 1.05], [0.85, 0.62, 1.35], tipK * tipK), age), milk = mul3([0.44, 0.34, 0.95], 0.85 + 0.6 * N1);
            const hue = mix3([0.20, 0.045, 0.88], [0.66, 0.44, 1.12], cl(thin * 0.75 + rib * 0.6 + tipK * 0.3)), tv = mul3(hue, lum), k = (1 - cloud * 0.7) * (0.62 + 0.5 * clear + 0.45 * tipK);
            const alb = mix3(body, milk, cloud * 0.85), ed = bevel ? 0.22 : 0.0; const c2 = mul3(mix3(alb, [0.85, 0.72, 1], ed), mix(0.5, 0.85, cloud) * (0.4 + 0.6 * facet[f.id])), pl = B === 'alien' ? 1 : 0; K.push(...(pl ? mix3(c2, mul3([0.62, 0.42, 1.1], 0.55 + 0.45 * facet[f.id]), 0.30) : c2)); // (violet ground: a paler, brighter violet there, or it is lost far out)
            E.push(tv[0] * k * (2.25 + 0.95 * pl) + 0.045 * pl * k, tv[1] * k * (2.35 + 1.3 * pl) + 0.02 * pl * k, tv[2] * k * (2.25 + 1.1 * pl) + 0.13 * pl * k); SP.push(bevel ? 0.55 : 0.30 - 0.18 * cloud, bevel ? 20 : 70);
            // at night: a light in the root that runs up the crystal, seen through its faces; the clouds hold it, the edges and points catch it
            const run = 0.80 * Math.exp(-((y - 0.14) ** 2) * 7) + 0.34 + 0.50 * tipK ** 3, fc = 0.62 + 0.5 * Math.max(0, n.dot(sunD)) + (facet[f.id] - 1) * 2.0, gl = run * (0.34 + 1.05 * lum + 0.30 * cloud) * (fc + (bevel ? 0.45 : 0)) * (0.7 + 0.6 * clear) * 1.25; const gc = mix3([0.30, 0.10, 1.0], [0.86, 0.64, 1.06], cl(tipK * 0.6 + 0.60 * lum + (bevel ? 0.30 : 0) - 0.05)); G.push(gc[0] * gl, gc[1] * gl, gc[2] * gl);
          } }
      }
      hearts.push([base.x + up.x * len * 0.4, base.y + up.y * len * 0.4 + 0.2, base.z + up.z * len * 0.4 + r, r * r * len]);
    }
    // each clump: one tall one off its middle, the rest leaning out from it every way, small ones crowding the foot; no two the same
    const back = 0.42; // (from so high up an upright crystal is only its point: the whole clump leans a little from the camera)
    const clump = (x, z, r, len, n, small) => {
      const lean = (a, k) => v3(Math.cos(a) * k, 1, Math.sin(a) * k * 0.8 - back);
      prism(x, z, r, len, lean(R(0, 6.28), 0.1), 0.95);
      const a0 = R(0, 6.28); for (let k = 0; k < n; k++) { const a = a0 + (k + R(-0.3, 0.3)) / n * 2 * PI, front = Math.max(0, Math.sin(a)), d = r * R(1.15, 1.9), rr = r * R(0.26, 0.72); prism(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.75, rr, len * R(0.42, 0.86) * (1 - 0.5 * front) * (0.6 + 0.55 * rr / r), lean(a, R(0.35, 0.85)), R(0.4, 0.95)); }
      for (let k = 0; k < small; k++) { const a = R(0, 6.28), d = r * R(1.6, 3.1), rr = r * R(0.12, 0.3), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d * 0.8; if (H.at(X, Z) < 0.15) continue; prism(X, Z, rr, rr * R(2.4, 6), lean(a, R(0.35, 1.2)), R(0.3, 0.9)); }
    };
    const plan = [[[-0.05, 0.1, 0.58, 3.6, 11, 18], [-2.15, 1.25, 0.33, 1.6, 7, 8], [2.1, 1.15, 0.35, 1.8, 7, 8]], [[-0.75, 0.0, 0.54, 3.2, 10, 15], [1.75, 0.45, 0.44, 2.6, 8, 10], [-2.6, 1.65, 0.22, 1.0, 5, 4], [0.7, 2.0, 0.2, 0.9, 5, 5]], [[0.62, 0.05, 0.56, 3.4, 11, 16], [-1.65, 0.55, 0.42, 2.4, 8, 10], [2.7, 1.55, 0.22, 1.05, 5, 4], [-0.35, 2.05, 0.2, 0.9, 5, 5]]][V - 1];
    for (const [x, z, r, len, n, m] of plan) clump(x, z, r * 1.2, len * 1.06, n, m);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3));
    add(g, new Float32Array(K), { normals: true, emit: new Float32Array(E), glow: new Float32Array(G), specA: new Float32Array(SP), name: 'crystal' });
  }

  // =================================================================== what the biome lays on it
  const rocks = parts.filter((p) => p.o.name === 'rock');
  if (B === 'polar') { // snow, where it is flat enough to hold it, deep in the middle, thinning to grains at the edge (settle)
    // (in the lee of a step, in the cracks, in patches on the tops: the wind keeps the rest bare, so the stone and the ore are what you see)
    const k = { boulder: 0.02, ore: -0.10, crystal: 0.0 }[C];
    settle((x, z, h, n, under, lee) => { const p = fb(x * 0.7 + 20 * V, 5, z * 0.7, 3), fl = sm(0.72, 0.93, n.y + 0.08 * p); return fl * (0.30 * (1.0 * p - 0.11 + k + 1.25 * cl(lee, -0.12, 0.5) + 0.25 * sm(0.9, 0.2, h)) + Math.max(0, under) * 0.6 + 3 * Math.min(0, under + 0.03) + 0.02 * fb(x * 7, 3, z * 7, 2)) - 0.03 * (1 - fl); }, (x, z) => mix3(lin('#f3f8fc'), lin('#dfeaf4'), 0.5 + fb(x * 2, 3, z * 2, 3)), { on: rocks, over: 0.09, wide: 0.16, spec: 0.03, drop: 0.15, min: 0.24, thin: C === 'ore' ? 0.09 : 0.06 });
  }
  if (B === 'jungle') { // moss: cushions on the tops and in every crack and hollow, thickest where water stands
    const ma = lin('#5f7424'), mb = lin('#33481a'), mc = lin('#8c9636'), k = { boulder: 1, ore: 0.8, crystal: 0.95 }[C];
    // (never over a whole face: the bare stone has to be what you see; patches run out from the cracks and up from the ground)
    settle((x, z, h, n, under) => { const p = fb(x * 0.62 + 20 * V, 5, z * 0.62, 4), c = cell(x * 5, 1, z * 5), wet = cl(under * 14, 0, 1), foot = sm(1.0, 0.15, h), sit = sm(0.25, 0.75, n.y); return sit * (0.17 * (1.25 * p - 0.30 + 0.42 * wet + 0.50 * foot + (k - 1)) + 0.03 * (0.5 - c[0]) + 0.05 * fb(x * 8, 7, z * 8, 2)) - 0.02 * (1 - sit); },
      (x, z, t) => { const g = fb(x * 6, 3, z * 6, 3), c = cell(x * 5, 1, z * 5); return mul3(mix3(mix3(mb, ma, sm(0, 0.12, t)), mc, cl(g * 1.2 + 0.25 * (c[2] - 0.5))), 0.72 + 0.5 * (1 - c[0]) * 0.8); }, { on: rocks, over: 0.04, wide: 0.1, step: 0.03 });
    const F = feet(C === 'crystal' ? 2 : 3, (x, z) => z > -1.5 && Math.abs(x) < 3.1 && z < 2.9);
    F.slice(0, C === 'boulder' ? 2 : 1).forEach(([x, z, a], i) => fern(x, 0.05, z, i ? 0.8 : 1.15, i ? 6 : 8, a - 1.7, a + 1.7));
    grass(feet(9).map(([x, z]) => [x, 0, z]), 9, 0.42, lin('#3f5a1e'), lin('#86a544'));
  }

  const sand = (cols, k, deep, o = {}) => settle((x, z, h, n, under, lee) => { const p = fb(x * 0.7 + 20 * V, 5, z * 0.7, 3), fl = sm(0.70, 0.92, n.y + 0.08 * p); return fl * (deep * (1.0 * p - 0.11 + k + 1.25 * cl(lee, -0.12, 0.5) + 0.25 * sm(0.9, 0.2, h)) + Math.max(0, under) * 0.6 + 3 * Math.min(0, under + 0.03) + 0.02 * fb(x * 7, 3, z * 7, 2)) - 0.03 * (1 - fl); }, (x, z) => mix3(cols[0], cols[1], cl(0.5 + 1.3 * fb(x * 3, 3, z * 3, 4))), { on: rocks, over: 0.09, wide: 0.16, spec: 0.02, drop: 0.15, min: 0.24, ...o });
  // (cushions that grow out from the cracks and up from the ground: moss, slime, the Bloom)
  const growth = ([ma, mb, mc], k, o = {}) => settle((x, z, h, n, under) => { const p = fb(x * 0.62 + 20 * V, 5, z * 0.62, 4), c = cell(x * 5, 1, z * 5), wet = cl(under * 14, 0, 1), foot = sm(1.0, 0.15, h), sit = sm(0.25, 0.75, n.y); return sit * (0.17 * (1.25 * p - 0.30 + 0.42 * wet + 0.50 * foot + (k - 1)) - 0.5 * sm(o.top ?? 98, (o.top ?? 98) + 0.7, h) + 0.03 * (0.5 - c[0]) + 0.05 * fb(x * 8, 7, z * 8, 2) + 0.035 * (0.5 - cell(x * 13, 2, z * 13)[0])) - 0.02 * (1 - sit); },
    (x, z, t) => { const g = fb(x * 6, 3, z * 6, 3), c = cell(x * 5, 1, z * 5); const e = cell(x * 13, 2, z * 13); return mul3(mix3(mix3(mb, ma, sm(0, 0.12, t)), mc, cl(g * 1.3 + 0.35 * (e[2] - 0.5))), (0.72 + 0.4 * (1 - c[0])) * (1.18 - 0.55 * e[0])); }, { on: rocks, over: 0.04, wide: 0.1, step: 0.03, ...o });
  const stone = C === 'boulder', few = stone ? 1 : 0.6;
  if (B === 'autumn') {
    growth(['#6e7030', '#3f431f', '#95893a'].map(lin), stone ? 0.72 : 0.6);
    leaves(Math.round((stone ? 120 : C === 'ore' ? 56 : 48)), ['#c8431a', '#a92c14', '#e0761c', '#e9a52a', '#d98f2c', '#8c4a1e', '#b85a1c'].map(lin), 0.13, 0.25);
  }
  if (B === 'savanna') {
    sand(['#c9ab6e', '#b28d4c'].map(lin), stone ? -0.1 : -0.16, 0.2);
    grass(feet(stone ? 12 : 8).map(([x, z]) => [x, 0, z]), stone ? 15 : 12, stone ? 0.72 : 0.6, lin('#7d5f24'), lin('#e6c878'));
  }
  if (B === 'tropical') {
    sand(['#f3ecda', '#e2d6ba'].map(lin), stone ? -0.04 : -0.12, 0.26);
    const coral = [lin('#f0e6d6'), lin('#e2a58c'), lin('#d9c3a2')]; rubble(stone ? 7 : 4, (q) => mul3(coral[Math.floor(hsh(Math.floor(q.s * 9), 1, 1) * 3)], 0.5 + 0.6 * q.d), 0.08, 0.17, { d1: 3.6 });
    grass(feet(stone ? 3 : 2, (x, z) => z < 1.2).map(([x, z]) => [x, 0, z]), 11, 0.62, lin('#5d7a34'), lin('#b9c06a'));
  }
  if (B === 'springs') { // a crust of sulphur and silica that the steam left
    if (!stone) growth(['#e3b93f', '#c98a2c', '#f6efd8'].map(lin), C === 'ore' ? 0.62 : 0.8, { spec: 0.06 });
    rubble(8, (q) => mul3(q.s % 1 > 0.5 ? lin('#f3ead2') : lin(stone ? '#7b8186' : '#dfae44'), 0.55 + 0.55 * q.d), 0.07, 0.15, { d1: 3.6 });
  }
  if (B === 'swamp') {
    growth(['#4c6324', '#263714', '#6f8636'].map(lin), stone ? 1.16 : C === 'ore' ? 0.80 : 0.98, { spec: 0.05, gloss: 16, top: stone ? 0.65 : undefined }); // (on the Stone only at its foot: its bare tops are what shows from far out)
    grass(feet(stone ? 5 : 3, (x, z) => z < 1.8).map(([x, z]) => [x, 0, z]), 7, 1.05, lin('#33451b'), lin('#7f9440'));
  }
  if (B === 'volcanic') { sand((stone ? ['#e0d3c2', '#b9ac9d'] : ['#c4bbb0', '#a2988e']).map(lin), stone ? 0.53 : -0.15, stone ? 0.3 : 0.2, { thin: stone ? 0.16 : 0.07 }); rubble(stone ? 10 : 5, (q) => mul3(q.s % 1 > 0.6 ? lin('#6e3524') : lin('#2b2727'), 0.5 + 0.6 * q.d), 0.06, 0.15, { d1: 3.7 }); }
  if (B === 'lunar') sand(['#98989a', '#86878b'].map(lin), stone ? -0.17 : -0.22, 0.16);
  if (B === 'alien' || B === 'hollow') { // the Bloom: violet growth in the cracks and up from the ground, faintly alight where it is young, and caps that shine
    const bl = B === 'alien', cols = (bl ? ['#6f3c92', '#38205a', '#a65ab4'] : ['#4f3b74', '#271e3e', '#77589a']).map(lin);
    growth(cols, stone ? 1.04 : C === 'ore' ? 0.74 : 0.92, { light: (x, z, t) => { const g = sm(0.05, 0.4, fb(x * 2.2 + 7, 3, z * 2.2, 3)); return mul3(cols[2], (0.05 + 0.5 * g) * (stone ? 1 : 0.5)); } });
    caps(stone ? 4 : 3, lin(bl ? '#7df2ea' : '#a5f4ea'), { r: stone ? 1 : 0.85, few: stone });
  }

  // =================================================================== the ground round it: what is banked at the foot, and the shadow
  const HF = heights(), foot = HF.h.map((h) => (h > 0.1 ? 0.25 + 0.75 * Math.min(1, h / 1.5) : 0)), near = field(blur(foot, BIO.wide * 0.34)), far = field(blur(foot, BIO.wide * 0.9));
  const bankAt = (x, z) => { const [wx, wz] = BIO.wind, a = near.at(x, z), b = far.at(x - wx, z - wz); const b2 = BIO.bankH * (0.62 * a + 0.55 * b) * (0.85 + 1.1 * fb(x * 0.9 + V * 9, 4, z * 0.9, 3)); return Math.min(b2, 0.02 + 0.5 * Math.max(a, b) * 1.6); };
  { const st = 0.032 / Math.sqrt(QL), n = Math.ceil(2 * 4.62 / st), P = new Float32Array((n + 1) ** 2 * 3), K = new Float32Array(P.length), A = new Float32Array((n + 1) ** 2), idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = -4.62 + i * st, z = -4.62 + j * st, k = j * (n + 1) + i, b = bankAt(x, z), rip = B === 'desert' || B === 'tropical' ? 0.02 * Math.sin(x * 9 + z * 4 + 3 * fb(x * 0.8, 1, z * 0.8, 3)) * sm(0.03, 0.2, b) : B !== 'polar' ? 0.05 * fb(x * 5, 2, z * 5, 3) * sm(0.02, 0.1, b) : 0.02 * fb(x * 3, 2, z * 3, 3);
      P[k * 3] = x; P[k * 3 + 1] = Math.max(0, b - 0.03) + (b > 0.03 ? rip : 0); P[k * 3 + 2] = z; A[k] = sm(0.03, 0.16, b + 0.08 * fb(x * 3.2, 7, z * 3.2, 4)) * ({ jungle: 0.85, autumn: 0.8, savanna: 0.85, springs: 0.8, swamp: 0.95, volcanic: 0.9, lunar: 0.8, alien: 0.8, hollow: 0.85 }[B] || 1);
      let c = mul3(mix3(BIO.bank[0], BIO.bank[1], cl(0.5 + 1.2 * fb(x * 1.7, 2, z * 1.7, 4) + (B === 'jungle' ? 0.75 - 4 * b : 0))), 0.94 + 0.5 * fb(x * 9, 6, z * 9, 3) * (B === 'polar' ? 0.25 : 1));
      if (C === 'ore') { const g = sm(0.10, 0.36, near.at(x, z) + 0.30 * fb(x * 2.3, 9, z * 2.3, 4)), s2 = 0.62 + 0.9 * fb(x * 8, 11, z * 8, 2); c = mix3(c, mul3(BIO.ore[0], 1.1 * s2), g * 0.9); A[k] = Math.max(A[k], g * 0.94); } // (dark grit off the rock, all round its foot)
      if (FOOT) { const g = sm(0.08, 0.40, near.at(x, z) + 0.26 * fb(x * 2.3, 9, z * 2.3, 4)), s2 = 0.8 + 0.7 * fb(x * 8, 11, z * 8, 2); c = mix3(c, mul3(FOOT[0], s2), g * FOOT[1]); A[k] = Math.max(A[k], g * FOOT[1]); } // (damp, dark ground under it)
      A[k] *= 1 - sm(0.70, 0.97, Math.pow(Math.pow(Math.abs(x) / 4.12, 3) + Math.pow(Math.abs(z) / 4.12, 3), 1 / 3) + 0.24 * fb(x * 1.1 + 5 * V, 12, z * 1.1, 3)); // (raggedly gone before the edge of the tile, so that a field of them isn't a floor of squares)
      K.set(c, k * 3); if (i < n && j < n) idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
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
  }
  // the light of what glows, on what is round it: from the embers, or from the hearts of the crystals
  function spill() {
    const src = []; let colr = [1, 0.32, 0.06], pow = 0.05, reach = 0.05;
    if (C === 'ore') { for (const p of parts) { const G = p.g.attributes.aGlow.array, P = p.g.attributes.position.array, N = p.g.attributes.normal.array; for (let i = 0; i < p.n; i += 7) { const e = G[i * 3]; if (e > 0.5) src.push([P[i * 3] + N[i * 3] * 0.12, P[i * 3 + 1] + N[i * 3 + 1] * 0.12 + 0.05, P[i * 3 + 2] + N[i * 3 + 2] * 0.12, e]); } } const n = 260, k = Math.max(1, src.length / n); const s2 = []; for (let i = 0; i < src.length; i += k) s2.push(src[Math.floor(i)]); src.length = 0; src.push(...s2); pow = 0.9 / Math.max(80, src.length); reach = 0.03; }
    if (C === 'crystal') { colr = [0.42, 0.16, 1]; src.push(...hearts); const t = hearts.reduce((a, h) => a + h[3], 0); pow = 0.95 / t; reach = 0.35; }
    if (stone && lamps.length) { colr = [0.18, 0.85, 0.8]; src.push(...lamps); pow = 1.1; reach = 0.05; }
    if (!src.length) return;
    for (const p of parts) { if (p.o.name === 'crystal' || p.o.name === 'cap') continue; const G = p.g.attributes.aGlow.array, P = p.g.attributes.position.array, N = p.g.attributes.normal.array, K = p.g.attributes.aCol.array;
      for (let i = 0; i < p.n; i++) { const o = i * 3; let e = 0; for (const s of src) { const x = s[0] - P[o], y = s[1] - P[o + 1], z = s[2] - P[o + 2], q = x * x + y * y + z * z; if (q > 9) continue; const c = (x * N[o] + y * N[o + 1] + z * N[o + 2]) / Math.sqrt(q + 1e-4); e += s[3] * pow * Math.max(0, 0.25 + 0.75 * c) / (q + reach) * (1 - q / 9); } if (e > 0.002) for (let k = 0; k < 3; k++) G[o + k] += Math.min(1.2, e) * colr[k] * (0.25 + 1.3 * K[o + k]); } }
  }
  /**
   * Stone gives no light, and a player looks for it all the time: so its night picture is the moonlight on it, from above, by how much
   * of the sky each place sees, and a thin line of it along its upper edges. That shows it as blocks of rock, in its own colour; far
   * weaker than the Crystal. (How strong a biome's is: post/land_deposits.py, MOON. Dark stone is given as much as pale: it is found as easily.)
   * The Hollow's and the Bloom's is greyer than their rock, and the Bloom's weaker: with only its caps alight it was a scatter of blue dots.
   */
  function moon() {
    if (!stone) return; const lit = B === 'hollow' || B === 'alien', W0 = B === 'alien' ? 0.80 : 1, W1 = B === 'alien' ? 0.18 : lit ? 0.42 : 0.30, D = v3(-0.42, 0.86, -0.28).normalize(), M = lit ? [0.84, 0.93, 1.08] : [0.98, 0.98, 1.0];
    const lum3 = (c) => 0.35 * c[0] + 0.45 * c[1] + 0.20 * c[2], own = lit ? 0.3 : 0.75, even = lit ? 1 : 0.33 / (0.6 * lum3(BIO.stone[0]) + 0.4 * lum3(BIO.stone[1]));
    for (const p of parts) { const r = p.o.name === 'rock'; if (p.ground || (!r && p.o.name !== 'settled')) continue; const G = p.g.attributes.aGlow.array, N = p.g.attributes.normal.array, K = p.g.attributes.aCol.array, A = p.g.attributes.aLight.array;
      for (let i = 0; i < p.n; i++) { const o = i * 3, ao = A[i * 2 + 1], l = Math.max(0, N[o] * D.x + N[o + 1] * D.y + N[o + 2] * D.z), rim = r ? p.o.ridge[i] * sm(0.2, 0.7, N[o + 1]) * sm(0.45, 0.85, ao) : 0, e = ((0.02 + 0.30 * l ** 3) * ao ** 1.8 + W1 * rim) * W0, lum = lum3([K[o], K[o + 1], K[o + 2]]); // (the grey of the rock, some of its colour)
        for (let k = 0; k < 3; k++) G[o + k] += e * M[k] * (0.02 + even * mix(lum, K[o + k], own)) * (r ? 1 : 0.5); } p.g.attributes.aGlow.needsUpdate = true; }
  }
  spill(); bake(); moon();

  // =================================================================== drawing it
  const U = { sunD: { value: v3(...SUN).normalize() }, bounce: { value: v3(...BIO.bounce) }, eye: { value: v3(0, Math.sin(EL * PI / 180), Math.cos(EL * PI / 180)) }, mode: { value: 0 }, ground: { value: 0 }, firm: { value: FOOT ? FOOT[2] : 1 } };
  const vs = 'attribute vec3 aCol,aEmit,aGlow; attribute vec2 aLight,aSpec; attribute float aBank; varying vec3 vC,vE,vG,vN,vP; varying vec2 vL,vS; varying float vB; void main(){ vC=aCol; vE=aEmit; vG=aGlow; vL=aLight; vS=aSpec; vB=aBank; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
  const fs = `varying vec3 vC,vE,vG,vN,vP; varying vec2 vL,vS; varying float vB; uniform vec3 sunD,bounce,eye; uniform float mode,ground,grain,firm;
    vec3 enc(vec3 c){ return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055, c*12.92, step(c,vec3(.0031308))); }
    vec3 soft(vec3 c){ vec3 k=max(c-.62,0.); return min(c,.62)+.38*(1.-exp(-k/.38)); }
    vec3 sky(vec3 d){ float u=max(d.y,0.); return mix(vec3(.55,.62,.72),vec3(.72,.84,1.05),u)*(.35+.65*smoothstep(-.1,.35,d.y)); }
    void main(){
      if (grain>.5 && vB<.996 && vB<fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))) discard;
      if (mode>.5) { if (vP.y<0. && ground<.5) discard; float a=1.; gl_FragColor=vec4(enc(soft(vG)),a); return; }
      if (vP.y<0. && ground<.5) discard;
      vec3 n=normalize(vN); if (dot(n,eye)<0. && ground<.5) n=-n;
      float nl=max(dot(n,sunD),0.)/sunD.y, sun=vL.x, ao=vL.y;
      vec3 lit = nl*sun*.66*vec3(1.04,1.,.93) + ao*.34*mix(vec3(.95,.97,1.02),vec3(.90,.98,1.13),1.-sun) + .20*ao*max(dot(n,normalize(vec3(.35,.35,.87))),0.)*(1.-n.y) + bounce*.34*(.5-.5*n.y)*(.35+.65*ao);
      vec3 h=normalize(sunD+eye); float sp=pow(max(dot(n,h),0.),vS.y)*sun*(1.5+vS.y*.02), fr=.08+.92*pow(1.-max(dot(n,eye),0.),5.);
      vec3 c=vC*lit + vE*(.55+.45*ao) + vS.x*sp*vec3(1.,.95,.86) + vS.x*(.06+fr)*.42*sky(reflect(-eye,n))*ao;
      if (ground>.5) { vec3 g=vC*(nl*sun*.70+ao*.30); float s=.50*(1.-sun)+.62*(1.-ao); s=clamp(s*firm,0.,.80+.12*(firm-1.)); vec3 dk=vec3(.012,.012,.02); vec3 o=mix(vec3(0.),enc(soft(g)),vB)+enc(dk)*s*(1.-vB); gl_FragColor=vec4(o, vB+(1.-vB)*s); return; }
      gl_FragColor=vec4(enc(soft(c)),1.);
    }`;
  const scene = L.getScene(), meshes = [];
  for (const p of parts) {
    if (!p.g.attributes.aBank) p.g.setAttribute('aBank', new THREE.BufferAttribute(new Float32Array(p.n), 1));
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, uniforms: { ...U, grain: { value: p.o.name === 'settled' ? 1 : 0 }, ground: { value: p.ground ? 1 : 0 }, mode: { value: 0 } } });
    if (p.ground) { m.transparent = true; m.depthWrite = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
    const o = new THREE.Mesh(p.g, m); o.frustumCulled = false; if (p.ground) o.renderOrder = 5; root.add(o); meshes.push([o, m, p]);
  }
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400), el = EL * PI / 180;
  const cy = { boulder: 0.55, ore: 0.45, crystal: 0.8 }[C];
  cam.position.set(0, cy + Math.sin(el) * 120, 0.15 + Math.cos(el) * 120); cam.lookAt(0, cy, 0.15); cam.updateProjectionMatrix(); L.useCamera(cam);
  snapLight = () => { for (const [o, m] of meshes) { o.visible = true; o.material = m; m.uniforms.mode.value = 1; m.transparent = false; m.blending = THREE.NoBlending; m.needsUpdate = true; } L.snap('light'); glints(); };
  /**
   * What a rich one has more of: true glints, where the sun would strike one off its faces (<name>.rich): on the ore's grains, the
   * crystals' edges and points, the quartz in the stone. A few bright, more of them small. Only these, on black.
   */
  function glints() {
    const S0 = v3(...SUN).normalize(), E = v3(0, Math.sin(el), Math.cos(el)), hv = S0.clone().add(E).normalize(), seen = depthFrom(parts.filter((p) => !p.ground), [E.x, E.y, E.z], 5.2, 1024), m = seen.m, put = [], cand = [];
    for (const p of parts) {
      if (p.ground || p.o.name === 'leaf' || p.o.name === 'cap' || p.o.name === 'settled') continue; const P = p.g.attributes.position.array, N = p.g.attributes.normal.array, L0 = p.g.attributes.aLight.array, E0 = p.g.attributes.aEmit.array, SP = p.g.attributes.aSpec.array, K = p.g.attributes.aCol.array;
      for (let i = 0; i < p.n; i += C === 'crystal' ? 1 : 3) {
        const o = i * 3, y = P[o + 1]; if (L0[i * 2] < 0.6 || y < 0.15 || N[o + 1] < 0.1) continue; let w = Math.max(0, N[o] * hv.x + N[o + 1] * hv.y + N[o + 2] * hv.z);
        if (C === 'crystal') { if (p.o.name !== 'crystal' || SP[i * 2] < 0.5) continue; w = 0.4 + 0.3 * Math.min(2, y); } else if (C === 'ore') { if (E0[o] < 0.05 && K[o] < 0.35) continue; w = w ** 3; } else w = w ** 6 * (0.3 + 0.7 * Math.min(1, y));
        const x1 = P[o], z1 = P[o + 2], sz = (m[2] * x1 + m[6] * y + m[10] * z1 + m[14]) * 0.5 + 0.5, ix = (((m[0] * x1 + m[4] * y + m[8] * z1 + m[12]) * 0.5 + 0.5) * 1024) | 0, iy = (((m[1] * x1 + m[5] * y + m[9] * z1 + m[13]) * 0.5 + 0.5) * 1024) | 0;
        if (seen.px[(iy * 1024 + ix) * 4] < sz - 0.004) continue; cand.push([w * (0.15 + 0.85 * hsh(i, p.n, 5)), x1, y, z1]); }
    }
    cand.sort((a, b) => b[0] - a[0]); const R2 = [];
    for (const [k, gap, r] of C === 'boulder' ? [] : [[4, 1.5, 0.85], [9, 0.8, 0.42]]) { let n = 0; for (const c of cand) { if (n >= k) break; if (put.some((q) => Math.hypot(q[0] - c[1], (q[1] - c[2]) * 0.4, q[2] - c[3]) < gap)) continue; put.push([c[1], c[2], c[3]]); R2.push(r * (0.75 + 0.5 * hsh(n, 7, V + k))); n++; } }
    for (const [o] of meshes) o.visible = false;
    const tint = { boulder: 'vec3(1.,.97,.88)', ore: 'vec3(1.,.84,.50)', crystal: 'vec3(.93,.88,1.)' }[C];
    put.forEach(([x, y, z], i) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ transparent: true, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: R2[i] } }, vertexShader: 'varying vec2 u; void main(){ u=(uv-.5)*1.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; uniform float k; void main(){ float r=length(u)/k; float c=1.5*exp(-pow(r/.075,2.))+.40*exp(-pow(r/.18,2.))+.10*exp(-pow(r/.38,2.)); gl_FragColor=vec4(${tint}*c,1.); }` })); q.position.set(x, y, z); q.quaternion.copy(cam.quaternion); q.renderOrder = 9; root.add(q); });
    L.snap('rich');
  }
  console.log('corners', parts.reduce((a, p) => a + p.n, 0));
}

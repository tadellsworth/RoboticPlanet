// The Stalks' cane and the energy crops as real plants, seen as the game sees the land: from high up, the sun at the upper left.
//   ?c=cane  five clumps (v 0..4), each in six states (s): 0 mostly cut, shooting again; 1 half grown; 2 three quarters; 3 ripe;
//            4 ripe with a third of its canes cut; 5 with two thirds cut. The same canes stand in the same places in all six.
//   ?c=crop  three plantings (v 0..2) in four states: 0 seedlings, 1 leaves, 2 nearly ripe, 3 ripe, its pods swollen.
// Units: 1 is a tile. A cane's picture is 2 x 2 tiles, its foot at (1, 1.2); a crop's 1 x 1, its middle at (0.5, 0.5).
//
// The light is added up from many directions, each with a shadow of its own: the sky (a dome of them) and the sun (a small disc), so
// the shade inside a clump, under its leaves and on the ground is what it would be. Leaves let some of the sun through.
import * as THREE from 'three';
const Q = new URLSearchParams(location.search), KIND = Q.get('c') || 'cane', QL = +(Q.get('q') || 1), ONLY = Q.get('only');
const CROP = KIND === 'crop', PX = 512, SIDE = CROP ? 1 : 2, FOOT = CROP ? 0.5 : 1.2, EL = (CROP ? 66 : 56) * Math.PI / 180;
const SUN = new THREE.Vector3(-7.2, 14, -5).normalize(), PI = Math.PI;
const N = SIDE * PX, ren = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
ren.setPixelRatio(1); ren.setSize(N, N); ren.setClearColor(0, 0); ren.autoClear = false; document.body.appendChild(ren.domElement);

// ------------------------------------------------------------------ chance and colour
let _s = 1; const seed = (n) => { _s = n >>> 0; }, rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + (b - a) * rnd(), cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ one growing heap of triangles: place, way it faces, colour, how much sun it lets through and how it shines, its light at night
let P, NR, K, T, G, IX;
const start = () => { P = []; NR = []; K = []; T = []; G = []; IX = []; };
const BIG = CROP ? 1 : 0.80; // (a clump, as wide as is written below, is drawn this much of it)
const vert = (p, n, c, thru = 0, gloss = 0.1, glow = [0, 0, 0]) => { P.push(p.x * BIG, p.y * BIG, p.z * BIG); NR.push(n.x, n.y, n.z); K.push(...c); T.push(thru, gloss); G.push(...glow); return P.length / 3 - 1; };

/** A round stem along points pts, r(t) thick, coloured col(t, a) (t along it, a round it), what of it shines at night lit(t); its end cut off flat if `cap` (its colour). */
function stem(pts, r, col, o = {}) {
  const n = pts.length - 1, m = o.sides || 9, c0 = P.length / 3; let u = v3(1, 0, 0.2).normalize();
  for (let i = 0; i <= n; i++) {
    const d = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), w = d.clone().cross(u).normalize(); u = w.clone().cross(d).normalize(); const t = i / n, rr = r(t);
    for (let k = 0; k <= m; k++) { const a = k / m * 2 * PI, q = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); vert(pts[i].clone().addScaledVector(q, rr), q, col(t, a), 0, o.gloss ?? 0.35, o.lit ? o.lit(t) : undefined); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = c0 + i * (m + 1) + k, b = a + m + 1; IX.push(a, b, a + 1, a + 1, b, b + 1); }
  if (o.cap) { const d = pts[n].clone().sub(pts[n - 1]).normalize(), rr = r(1), mid = vert(pts[n].clone().addScaledVector(d, -rr * 0.25), d, mul(o.cap, 0.72), 0, 0.05), e = P.length / 3; for (let k = 0; k <= m; k++) { const j = (c0 + n * (m + 1) + k) * 3; vert(v3(P[j], P[j + 1], P[j + 2]).divideScalar(BIG), d, o.cap, 0, 0.05); } for (let k = 0; k < m; k++) IX.push(mid, e + k, e + k + 1); }
}
/**
 * A leaf from p, setting out along d, L long and w wide at most, bending down by `droop` along its length (and to the side by `turn`),
 * folded along its rib. col(t, s): t along it, s across it (-1 .. 1).
 */
function leaf(p, d, L, w, droop, turn, col, o = {}) {
  const n = o.n || 12, m = 4, c0 = P.length / 3; let q = p.clone(), dir = d.clone().normalize(); const up = v3(0, 1, 0), fold = o.fold ?? 0.35, shape = o.shape || ((t) => Math.pow(Math.sin(PI * Math.pow(cl(t * 0.985 + 0.015), 0.62)), 0.8));
  for (let i = 0; i <= n; i++) {
    const t = i / n; let side = dir.clone().cross(up); if (side.lengthSq() < 1e-4) side = v3(1, 0, 0); side.normalize(); const top = side.clone().cross(dir).normalize(), ww = w * 0.5 * (i === n ? 0.02 : Math.max(0.05, shape(t)));
    for (let k = 0; k <= m; k++) { const s = k / m * 2 - 1, f = fold * (1 - 0.5 * t); const x = q.clone().addScaledVector(side, s * ww).addScaledVector(top, Math.abs(s) * ww * f), nn = top.clone().addScaledVector(side, -Math.sign(s) * f * (Math.abs(s) > 0.1 ? 1 : 0)).normalize(); vert(x, nn, col(t, s), o.thru ?? 0.42, o.gloss ?? 0.22, o.lit ? o.lit(t, s) : undefined); }
    const st = L / n; q = q.clone().addScaledVector(dir, st); dir.y -= droop * st / L * (0.4 + 1.2 * t); dir.addScaledVector(side, turn * st / L); dir.normalize(); if (q.y < 0.012) { q.y = 0.012; dir.y = Math.max(dir.y, 0.02); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = c0 + i * (m + 1) + k, b = a + m + 1; IX.push(a, a + 1, b, a + 1, b + 1, b); }
}
/** A pod or a berry: a slightly lumpy ball. */
function ball(p, r, col, o = {}) {
  const n = 12, m = 14, c0 = P.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const a = i / n * PI, b = k / m * 2 * PI, q = v3(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); vert(p.clone().addScaledVector(q, r).add(v3(0, q.y * r * ((o.tall || 1) - 1), 0)), q, col(q), o.thru ?? 0.25, o.gloss ?? 0.8, o.lit ? o.lit(q) : undefined); }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = c0 + i * (m + 1) + k, b = a + m + 1; IX.push(a, a + 1, b, a + 1, b + 1, b); }
}

// ------------------------------------------------------------------ the cane
/**
 * A clump: `n` canes over an ellipse, taller toward the middle, each leaning out and bowing at the top. Blue-green, jointed every hand's
 * breadth: a dark seam at the joint, a pale waxy band under it. Long narrow leaves come off the joints, and a spray of them at the tip.
 */
const CLUMPS = [
  { n: 17, rx: 0.27, rz: 0.17, h: 1.38, lean: [0.05, 0] }, { n: 14, rx: 0.23, rz: 0.19, h: 1.50, lean: [-0.09, 0.02] }, { n: 20, rx: 0.31, rz: 0.15, h: 1.22, lean: [0.0, 0.04] },
  { n: 15, rx: 0.25, rz: 0.18, h: 1.42, lean: [0.12, -0.02], gap: 1 }, { n: 18, rx: 0.29, rz: 0.20, h: 1.30, lean: [-0.05, 0.03], gap: -1 }];
const STEMS = [['#a4dccb', '#63ad9f'], ['#96d2cd', '#579f9e'], ['#b2dfc2', '#70b094'], ['#8ccaca', '#529799']].map((p) => p.map(lin));
const LEAF = [['#3f9484', '#9ad8bd'], ['#38877f', '#83cbb8'], ['#4a9a7c', '#a9dcae'], ['#2f7a78', '#73bdb2']].map((p) => p.map(lin));
const WAX = lin('#d3efe2'), SEAM = lin('#23443f'), DRY = lin('#a99a6b'), FRESH = lin('#eadfa8'), OLDCUT = lin('#a89a76'), MINT = [0.42, 1.0, 0.72];
function cane(v, s) {
  const C = CLUMPS[v]; seed(8800 + v * 131); start();
  const grow = [0.27, 0.54, 0.78, 1, 1, 1][s], stumps = [0.72, 0.30, 0.10, 0, 0, 0][s], cut = [0, 0, 0, 0, 0.36, 0.70][s], list = [];
  for (let k = 0; k < C.n; k++) { // (their places: spread out, none on another)
    let x = 0, z = 0, best = -1; for (let q = 0; q < 14; q++) { const a = R(0, 2 * PI), r = Math.sqrt(R(0.02, 1)); let X = Math.cos(a) * r * C.rx, Z = Math.sin(a) * r * C.rz; if (C.gap) X += C.gap * 0.07 * Math.sign(X); const d = Math.min(9, ...list.map((c) => Math.hypot(c.x - X, (c.z - Z) * 1.4))); if (d > best) { best = d; x = X; z = Z; } }
    list.push({ x, z, k, h: C.h * R(0.62, 1.06) * (1 - 0.22 * Math.hypot(x / C.rx, z / C.rz)), rad: R(0.021, 0.031), bow: R(0.05, 0.22), bd: R(-0.6, 0.6), out: R(0.10, 0.26), pal: Math.floor(R(0, 4)), g: R(0, 1), c: R(0, 1), j: R(0.125, 0.165), one: Math.floor(R(1, 1e6)) });
  }
  const rank = (f) => list.slice().sort((a, b) => a[f] - b[f]).forEach((c, i) => { c[f + 'r'] = i / list.length; }); rank('g'); rank('c');
  for (const c of list) {
    seed(c.one); const isCut = c.cr < cut, stump = isCut || c.gr < stumps, [hi, lo] = STEMS[c.pal], th = Math.atan2(c.z / C.rz, c.x / C.rx) + c.bd, foot = v3(c.x, -0.01, c.z);
    const way = v3(Math.cos(th) * c.out + C.lean[0], 1, Math.sin(th) * c.out * 0.8 + C.lean[1]).normalize();
    if (stump) { // cut through above a joint: a pale fresh face, or an old grey one; a growing clump's shoot again from the foot
      const h = isCut ? R(0.07, 0.14) : R(0.035, 0.075), top = foot.clone().addScaledVector(way, h + 0.01).add(v3(0, 0, 0)), base = mix3(lo, DRY, isCut ? 0.12 : 0.45);
      stem([foot, foot.clone().lerp(top, 0.5), foot.clone().lerp(top, 0.52), top], (t) => c.rad * (t < 0.4 ? 1.12 : 1.02), (t) => mul(base, 0.85 + 0.45 * t), { cap: isCut ? FRESH : OLDCUT, gloss: 0.1 });
      if (!isCut && s < 3) for (let q = 0, m = s === 0 ? 2 : 1; q < m; q++) { const a = R(0, 2 * PI), L = R(0.16, 0.30) * (s === 0 ? 1 : 0.8); leaf(foot.clone().add(v3(Math.cos(a) * 0.02, 0.02, Math.sin(a) * 0.02)), v3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5), L, 0.026, 0.9, R(-0.4, 0.4), paint(LEAF[c.pal], 0.9, c.one + q), { lit: s === 0 ? (t) => mul(MINT, 0.10 * sm(0.5, 1, t)) : undefined }); }
      if (isCut) continue; if (s) continue; if (c.k % 3) continue;
    }
    const H = (stump ? 0.24 : c.h * grow * (s < 3 ? R(0.88, 1.08) : 1)), nj = Math.max(1, Math.round(H / c.j)), per = 7, pts = []; let q = foot.clone(), d = way.clone();
    for (let i = 0; i <= nj * per; i++) { pts.push(q.clone()); const t = i / (nj * per); q = q.clone().addScaledVector(d, H / (nj * per)); d.add(v3(Math.cos(th) * c.bow * 2.2 * t * t / (nj * per), -0.10 * t / (nj * per), Math.sin(th) * c.bow * 1.8 * t * t / (nj * per))).normalize(); }
    const J = (t) => { const f = t * nj, k = Math.round(f); return k >= 1 && k < nj ? (f - k) * H / nj : 9; }; // (how far from the nearest joint, tiles; below it negative)
    const ripe = s >= 3, r = (t) => { const j = J(t), a = Math.abs(j); return c.rad * (1 - 0.42 * t) * (1 + 0.24 * Math.exp(-((a / 0.012) ** 2))) * (t > 0.97 ? 0.45 : 1); };
    stem(pts, r, (t, a) => { const j = J(t), k = Math.floor(t * nj); let col = mix3(lo, hi, 0.45 + 0.4 * hash(k + 3, c.one) + 0.12 * Math.sin(a * 3 + c.one)); col = mix3(col, DRY, 0.42 * sm(0.22, 0, t) * hash(c.one, 5)); col = mul(col, 0.80 + 0.30 * sm(0, 0.35, t)); if (j < 9) { if (j < 0) col = mix3(col, WAX, (ripe ? 0.72 : 0.42) * Math.exp(-(((j + 0.022) / 0.014) ** 2))); col = mix3(col, SEAM, 0.85 * Math.exp(-(((j - 0.002) / 0.0065) ** 2))); } return col; },
      { sides: 10, gloss: 0.42, lit: (t) => { const j = J(t); return mul(MINT, (j < 9 ? Math.exp(-(((j + 0.012) / 0.014) ** 2)) * (ripe ? 1 : 0.7) : 0) + (t > 0.95 ? 0.35 : 0)); } });
    // leaves: off the upper joints, one side and then the other; a spray at the tip
    const at = (t) => pts[Math.round(cl(t) * (pts.length - 1))], first = Math.max(1, Math.floor(nj * (s < 2 ? 0.40 : 0.56)));
    for (let k = first; k < nj; k++) { if (hash(k, c.one) < 0.24) continue; const a = th + (k % 2 ? 1 : -1) * R(0.7, 1.5) + PI * (hash(k, c.one + 9) < 0.25 ? 1 : 0), L = R(0.30, 0.52) * (0.55 + 0.45 * grow), b = at(k / nj), dead = k === first && c.k % 4 === 0;
      leaf(b, v3(Math.cos(a), R(0.7, 1.25), Math.sin(a)), L, R(0.026, 0.040), R(1.3, 2.3), R(-0.7, 0.7), dead ? paint([DRY, mul(DRY, 1.4)], 0.8, c.one) : paint(LEAF[c.pal], 1, c.one + k), {}); }
    for (let k = 0, m = stump ? 3 : 4 + (c.k % 3); k < m; k++) { const a = th + k * 2.4 + R(-0.4, 0.4), L = R(0.24, 0.44) * (0.6 + 0.4 * grow); leaf(at(1), v3(Math.cos(a) * R(0.5, 0.95), 1, Math.sin(a) * R(0.5, 0.95)), L, R(0.024, 0.036), R(1.2, 2.2), R(-0.5, 0.5), paint(LEAF[c.pal], 1.06, c.one + 50 + k), {}); }
  }
  seed(4000 + v * 7 + s); // what has dropped round its foot
  for (let k = 0; k < (s >= 4 ? 16 : 7); k++) { const a = R(0, 2 * PI), r = R(0.35, 1.25); leaf(v3(Math.cos(a) * r * C.rx, 0.012, Math.sin(a) * r * C.rz * 1.1), v3(R(-1, 1), 0.05, R(-1, 1)), R(0.08, 0.20), R(0.014, 0.024), 0.2, R(-0.5, 0.5), paint(s >= 4 && k % 2 ? LEAF[k % 4] : [mul(DRY, 0.7), DRY], 0.85, k), {}); }
}
/** A leaf's colours: dark at the foot, lighter to the tip and the rim, a pale rib, streaks along it. */
function paint([lo, hi], k, one) { const w = 0.75 + 0.5 * hash(one, 71); return (t, s) => { let c = mix3(lo, hi, cl(0.15 + 0.55 * t * w + 0.18 * Math.abs(s))); if (Math.abs(s) < 0.1) c = mix3(c, hi, 0.55); return mul(c, k * (0.92 + 0.16 * hash(Math.round(s * 2) + 9, one)) * (0.75 + 0.25 * sm(0, 0.2, t))); }; }

// ------------------------------------------------------------------ the energy crops
/** Six plants in two rows: a rosette of broad leaves close to the ground, and over it, ripe, a head of swollen rose-red pods full of oil. */
const GREENS = [['#2f5f34', '#86a862'], ['#3a672f', '#9cb268'], ['#2a573a', '#74a068']].map((p) => p.map(lin)), POD = [lin('#661a38'), lin('#ec5f88'), lin('#ffd0d4')], UNRIPE = [lin('#6d7a3e'), lin('#b9b070'), lin('#e2d79c')];
function crop(v, s) {
  seed(9900 + v * 977); start(); const size = [0.42, 0.74, 0.94, 1][s];
  for (let k = 0; k < 6; k++) {
    const x = -0.305 + (k % 3) * 0.305 + R(-0.045, 0.045), z = (k < 3 ? -0.245 : 0.235) + R(-0.035, 0.035), one = Math.floor(R(1, 1e6)), big = R(0.86, 1.12), a0 = R(0, 2 * PI); seed(one); const pal = GREENS[(k + v) % 3], S = size * big * 1.16;
    const n = [4, 8, 12, 14][s], foot = v3(x, 0, z), h = [0.02, 0.05, 0.10, 0.13][s] * big;
    if (s) stem([foot, v3(x + 0.004, h * 0.5, z), v3(x + 0.008, h, z)], (t) => 0.013 * (1 - 0.3 * t), () => mul(pal[0], 0.8), { sides: 7 });
    for (let q = 0; q < n; q++) { const ring = q / n, a = a0 + q * 2.39996 + R(-0.2, 0.2), L = 0.190 * S * mix(1.0, 0.50, ring) * R(0.80, 1.14), y = h * (0.15 + 0.75 * ring);
      leaf(v3(x, y + 0.006, z), v3(Math.cos(a), mix(0.45, 1.5, ring), Math.sin(a)), L, L * R(0.27, 0.38), mix(0.9, 1.5, ring), R(-0.35, 0.35), paint(pal, mix(0.86, 1.12, ring), one + q), { fold: 0.45, thru: 0.38, gloss: 0.35, shape: (t) => Math.pow(Math.sin(PI * Math.pow(cl(t * 0.97 + 0.03), 0.8)), 0.7) }); }
    if (s >= 2) { const m = s === 3 ? 17 : 6, rr = s === 3 ? 0.034 : 0.0165, C = s === 3 ? POD : UNRIPE; for (let q = 0; q < m; q++) { const a = a0 + q * 2.39996, f = Math.sqrt(q / m), e = f * rr * (s === 3 ? 2.35 : 2.0), p = v3(x + 0.008 + Math.cos(a) * e, h + rr * (0.55 + 1.75 * (1 - f * f)), z + Math.sin(a) * e), r = rr * R(0.72, 1.12) * big, w = hash(q, one);
      ball(p, r, (n0) => mix3(mix3(C[0], C[1], sm(-0.6, 0.7, n0.y) * (0.75 + 0.5 * w)), C[2], 0.28 * sm(0.75, 1, n0.y)), { gloss: 0.9, thru: 0.35, tall: 1.12, lit: s === 3 ? () => [1.0, 0.36, 0.56] : () => [0.62, 0.32, 0.26] }); } }
  }
}

// ------------------------------------------------------------------ the light
const cam = new THREE.OrthographicCamera(-SIDE / 2, SIDE / 2, FOOT, FOOT - SIDE, 0.1, 40); cam.position.set(0, Math.sin(EL) * 12, Math.cos(EL) * 12); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
const SH = QL < 1 ? 1024 : 1536, HALF = CROP ? 0.85 : 1.75, depth = new THREE.WebGLRenderTarget(SH, SH, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const sumA = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType }), sumB = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType });
const lamp = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 12), eye = v3(0, Math.sin(EL), Math.cos(EL));
const depthM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); d=-p.z; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float d; void main(){ gl_FragColor=vec4(d,0.,0.,1.); }' });
const U = { L: { value: v3() }, lm: { value: new THREE.Matrix4() }, lv: { value: new THREE.Matrix4() }, D: { value: depth.texture }, col: { value: v3() }, eye: { value: eye }, res: { value: SH }, isSun: { value: 0 } };
const seen = `uniform sampler2D D; uniform mat4 lm,lv; uniform float res; varying vec3 vP;
  float open(vec3 p, float b){ vec4 q=lm*vec4(p,1.); vec2 u=q.xy*.5+.5; float d=-(lv*vec4(p,1.)).z-b, s=0.; for(int i=0;i<2;i++) for(int j=0;j<2;j++){ vec2 o=(vec2(float(i),float(j))-.5)*1.4/res; s+=step(d,texture2D(D,u+o).r+step(texture2D(D,u+o).r,0.)*99.); } return s*.25; }`;
const plantM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, blending: THREE.NoBlending,
  vertexShader: 'attribute vec3 aC; attribute vec2 aT; varying vec3 vP,vN,vC; varying vec2 vT; void main(){ vP=position; vN=normal; vC=aC; vT=aT; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `${seen} varying vec3 vN,vC; varying vec2 vT; uniform vec3 L,col,eye; uniform float isSun; void main(){ vec3 n=normalize(vN); if(dot(n,eye)<-.12*step(.0001,.01-vT.x)) n=-n; float c=dot(n,L), o=open(vP+n*.004+L*.004,.006); vec3 r=vec3(0.);
    if(c>0.) r+=vC*c; else r+=vC*vec3(1.05,1.12,.62)*(-c)*vT.x*1.5; if(isSun>.5&&c>0.){ vec3 h=normalize(L+eye); r+=vec3(1.,.97,.9)*vT.y*(.10*pow(max(dot(n,h),0.),18.)+.22*pow(max(dot(n,h),0.),90.)); }
    r*=o*col; if(isSun<.5){ vec3 m=vec3(L.x,-L.y,L.z); float g=dot(n,m); if(g>0.) r+=vC*vec3(.62,.50,.38)*g*col*(.35+.65*o)*smoothstep(-.1,.5,vP.y+.25); } // (the lit ground's light, from below)
    gl_FragColor=vec4(r,1.); }` });
const groundM = new THREE.ShaderMaterial({ uniforms: U, blending: THREE.NoBlending, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `${seen} uniform vec3 L; uniform float isSun; void main(){ float o=open(vP,.004)*L.y; gl_FragColor=isSun>.5?vec4(o,0.,0.,1.):vec4(0.,o,0.,1.); }` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), fc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; flat.add(quad);
const fsv = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', one = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const addM = new THREE.ShaderMaterial({ vertexShader: fsv, uniforms: { t: { value: one.texture }, k: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 u; void main(){ gl_FragColor=texture2D(t,u)*k; }' });
const outM = new THREE.ShaderMaterial({ vertexShader: fsv, uniforms: { a: { value: sumA.texture }, b: { value: sumB.texture }, w: { value: v3() }, px: { value: new THREE.Vector2(1 / N, 1 / N) } }, depthTest: false, blending: THREE.NoBlending, fragmentShader: `uniform sampler2D a,b; uniform vec3 w; varying vec2 u;
  vec3 enc(vec3 c){ return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055, c*12.92, step(c,vec3(.0031308))); } vec3 soft(vec3 c){ vec3 k=max(c-.62,0.); return min(c,.62)+.38*(1.-exp(-k/.38)); }
  uniform vec2 px; void main(){ vec4 p=texture2D(a,u); vec2 g=vec2(0.); float t=0., t2=0.; for(int i=-6;i<=6;i++) for(int j=-6;j<=6;j++){ vec2 o=vec2(float(i),float(j)); float q=exp(-dot(o,o)/16.); g.y+=texture2D(b,u+o*px*4.5).g*q; t+=q; if(abs(o.x)<3.5&&abs(o.y)<3.5){ float q2=exp(-dot(o,o)/5.); g.x+=texture2D(b,u+o*px*1.6).r*q2; t2+=q2; } } g.y/=t; g.x/=t2; float al=p.a; if(al>.5){ gl_FragColor=vec4(enc(soft(p.rgb)),1.); return; }
    float sun=clamp(g.r/w.x,0.,1.), ao=clamp(g.g/w.y,0.,1.), s=clamp(.52*(1.-sun)+.60*(1.-ao),0.,.80); gl_FragColor=vec4(enc(vec3(.012,.012,.02)),s); }` });
const lightM = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute vec3 aG; varying vec3 vG; void main(){ vG=aG; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vG; void main(){ gl_FragColor=vec4(vG,1.); }', blending: THREE.NoBlending });

async function shoot(name) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NR, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 3)); g.setIndex(IX);
  const sc = new THREE.Scene(), plant = new THREE.Mesh(g, plantM), floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-PI / 2), groundM); plant.frustumCulled = floor.frustumCulled = false; sc.add(plant, floor);
  for (const t of [sumA, sumB]) { ren.setRenderTarget(t); ren.setClearColor(0, 0); ren.clear(); }
  const nSky = QL < 1 ? 26 : 84, nSun = QL < 1 ? 6 : 16, dirs = [], a = v3(0, 1, 0).cross(SUN).normalize(), b = SUN.clone().cross(a); let ws = 0, wk = 0;
  for (let k = 0; k < nSky; k++) { const y = (k + 0.5) / nSky, r = Math.sqrt(1 - y * y), t = k * 2.39996; dirs.push([v3(Math.cos(t) * r, y, Math.sin(t) * r), 0]); wk += y; }
  for (let k = 0; k < nSun; k++) { const r = Math.sqrt((k + 0.5) / nSun) * 0.05, t = k * 2.39996, d = SUN.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r).normalize(); dirs.push([d, 1]); ws += d.y; }
  for (const [d, sun] of dirs) {
    lamp.position.copy(d).multiplyScalar(6).add(v3(0, 0.35, 0)); lamp.up.set(0, Math.abs(d.y) > 0.99 ? 0 : 1, Math.abs(d.y) > 0.99 ? 1 : 0); lamp.lookAt(0, 0.35, 0); lamp.updateMatrixWorld();
    U.L.value.copy(d); U.lv.value.copy(lamp.matrixWorldInverse); U.lm.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse); U.isSun.value = sun;
    // (flat open ground comes out at its own colour: sun .68, sky .32)
    if (sun) U.col.value.set(1.05, 1.0, 0.92).multiplyScalar(0.80 / ws * 1.12); else U.col.value.set(0.86, 0.97, 1.14).multiplyScalar(0.40 / wk);
    floor.visible = false; plant.visible = true; plant.material = depthM; ren.setRenderTarget(depth); ren.setClearColor(0, 0); ren.clear(); ren.render(sc, lamp);
    plant.material = plantM; ren.setRenderTarget(one); ren.setClearColor(0, 0); ren.clear(); ren.render(sc, cam); quad.material = addM; addM.uniforms.k.value = 1; ren.setRenderTarget(sumA); ren.render(flat, fc);
    floor.visible = true; plant.visible = false; ren.setRenderTarget(one); ren.clear(); ren.render(sc, cam); ren.setRenderTarget(sumB); ren.render(flat, fc);
  }
  // (sumA's alpha counts the directions: any at all, and a plant is there)
  outM.uniforms.w.value.set(ws, wk, 0); quad.material = outM; ren.setRenderTarget(null); ren.setClearColor(0, 0); ren.clear(); ren.render(flat, fc); await window.save(name + '.day', ren.domElement.toDataURL('image/png'));
  floor.visible = false; plant.visible = true; plant.material = lightM; ren.setClearColor(0, 1); ren.clear(); ren.render(sc, cam); await window.save(name + '.light', ren.domElement.toDataURL('image/png'));
  g.dispose();
}
(async () => {
  try {
    for (let v = 0; v < (CROP ? 3 : CLUMPS.length); v++) for (let s = 0; s < (CROP ? 4 : 6); s++) { if (ONLY && !ONLY.split(';').includes(`${v},${s}`)) continue; const t0 = performance.now(); (CROP ? crop : cane)(v, s); await shoot(`${KIND}-${v}-${s}`); console.log(KIND, v, s, IX.length / 3, 'triangles', Math.round(performance.now() - t0), 'ms'); }
  } catch (e) { console.log('ERROR', e.stack); }
  window.done = true;
})();

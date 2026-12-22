// The roads (ART_GUIDE Batch 67; the owner's pick a "Kerb & blacktop", installed by tools/render_roads.sh and
// install_roads.py): a whole road tileset per look, every join of every tier, the Express lane's pieces (with the lane
// that stops with nothing beyond it, and the junctions of two lanes) and its sign gantry, drawn by the game in place of
// the code-drawn roads (drawRoad / drawExpress / drawGantry, which stay as the fallback while the art is not in).
// Straight down, 10 world units a tile, lit like the buildings (the sun from the top left); each rotation its own render.
//   ?v = a "Kerb & blacktop" | b "Track, blacktop, concrete" | c "Colony grid" (matches rail C, the Colony guideway)
//   ?tier = road | asphalt | xl        ?piece = (see PIECES)        ?q = 0..3 quarter turns clockwise
//   ?piece=gantry&dir=ew|ns&s=a|b: the sign gantry over an Express pair (a: the boards' sides [-1, +1], b: [+1, -1])
// The surface is one heightfield, shaped from the piece's centre lines (a smooth union, so junctions get fillets), and
// coloured per pixel from where each point lies along and across its line. Besides the render, the scene hands back
// (L.extra) masks at the render's own size: `mask` (surface and kerb: what the piece covers), `strip` (the owner-colour
// line, tinted by the game), `verge` (the packed dust either side, tinted per biome by the game) and `glow` (cat's-eyes
// and studs, for the night glow map). tools: split_road.py turns them into road-<tier>-<piece>-<q>{,-strip,-verge,-glow}.
const P = new URLSearchParams(location.search);
const V = P.get('v') || 'a', TIER = P.get('tier') || 'road', PIECE = P.get('piece') || 'straight', Q = +(P.get('q') || 0);
const GANTRY = PIECE === 'gantry', GDIR = P.get('dir') || 'ew', GS = P.get('s') || 'a';
export const config = GANTRY ? { pad: false, w: GDIR === 'ew' ? 576 : 1152, h: GDIR === 'ew' ? 1152 : 576 } : { pad: false, size: 512 };

// ------------------------------------------------------------------ small maths
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const hsh = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hsh(xi, yi, s), b = hsh(xi + 1, yi, s), c = hsh(xi, yi + 1, s), d = hsh(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, y, s) => vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// what the light and the tone mapping make of a colour (b/roadset.js?piece=calib, per channel): the canvas takes the
// inverse, so a look's colours come out as written
const CAL = [[0, 17, 34, 51, 68, 85, 102, 119, 136, 153, 170, 187, 204, 221, 238, 255],
  [22, 29, 42, 60, 82, 106, 130, 152, 171, 187, 200, 210, 218, 224, 229, 233], [18, 25, 36, 53, 73, 95, 118, 140, 160, 177, 190, 202, 211, 218, 224, 229], [14, 20, 30, 45, 63, 84, 106, 127, 147, 164, 179, 192, 202, 211, 218, 223]];
function inv(v, ch) { const o = CAL[ch + 1]; if (v <= o[0]) return 0; for (let k = 1; k < 16; k++) if (v <= o[k]) return CAL[0][k - 1] + (CAL[0][k] - CAL[0][k - 1]) * (v - o[k - 1]) / (o[k] - o[k - 1]); return 255; }
const pre = (c) => [inv(c[0], 0), inv(c[1], 1), inv(c[2], 2)];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ------------------------------------------------------------------ centre lines
// A line runs (x0, z0) -> (x1, z1); an arc about (cx, cz) from angle a0 to a1; a point is a round pad. `o` across is
// + to the right of travel (south of an eastbound line); `s` along from the start, `len` its length inside the tile.
const LINE = (x0, z0, x1, z1, o = {}) => ({ k: 'l', x0, z0, x1, z1, ...o });
const ARC = (cx, cz, r, a0, a1, o = {}) => ({ k: 'a', cx, cz, r, a0, a1, ...o });
const PT = (x, z, o = {}) => ({ k: 'p', x, z, ...o });
function turn(p, q) { // quarter turns clockwise on screen: (x, z) -> (-z, x)
  const r = (x, z) => { for (let k = 0; k < q; k++) [x, z] = [-z, x]; return [x, z]; };
  if (p.k === 'l') { const [a, b] = r(p.x0, p.z0), [c, d] = r(p.x1, p.z1); return { ...p, x0: a, z0: b, x1: c, z1: d }; }
  if (p.k === 'a') { const [a, b] = r(p.cx, p.cz); return { ...p, cx: a, cz: b, a0: p.a0 + q * Math.PI / 2, a1: p.a1 + q * Math.PI / 2 }; }
  const [a, b] = r(p.x, p.z); return { ...p, x: a, z: b };
}
/**
 * How wide a diagonal is at (s along it, o across) beside its full width: at the edge where it meets a straight road or a
 * round bend (`ease` 'a': where it comes in, 'b': where it goes out) it's narrowed so its kerbs meet theirs (a strip laid
 * at 45 degrees is wider along the tile's edge by the square root of 2), easing out to the full width within an eighth of a tile.
 */
function easeW(p, s, o) {
  const u = ((p.ease === 'a' ? s : p.len - s) - o) / Math.SQRT2; // (how far in from that edge)
  // (outside the turn the kerb runs straight on till it meets the diagonal's; inside it must be there before the tile ends)
  return Math.SQRT1_2 + (1 - Math.SQRT1_2) * (o > 0 ? sstep(-0.5, 1.35, u) - sstep(-0.5, 1.35, 0) * (1 - clamp(u / 1.35, 0, 1)) : clamp(u / 1.04, 0, 1));
}
/** Where (x, z) lies on path p: d from its centre line (round past the ends unless `open`), o across, s along. */
function onPath(p, x, z) {
  if (p.k === 'l') {
    const dx = p.x1 - p.x0, dz = p.z1 - p.z0, L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
    const s = (x - p.x0) * tx + (z - p.z0) * tz, o = -(x - p.x0) * tz + (z - p.z0) * tx;
    const sc = clamp(s, 0, L), d = p.flat0 && s < 0 ? Math.abs(o) : Math.hypot(x - (p.x0 + tx * sc), z - (p.z0 + tz * sc));
    const w = p.ease ? easeW(p, s - (p.sIn || 0), o) : 1;
    return { d: d / w, o: o / w, s: s - (p.sIn || 0), len: p.len || L, back: p.flat0 && s < 0 ? -s : 0 };
  }
  if (p.k === 'a') {
    const ax = x - p.cx, az = z - p.cz, r = Math.hypot(ax, az); let a = Math.atan2(az, ax);
    const cw = p.a1 > p.a0, lo = Math.min(p.a0, p.a1), hi = Math.max(p.a0, p.a1);
    while (a < lo - Math.PI) a += 2 * Math.PI; while (a > hi + Math.PI) a -= 2 * Math.PI;
    const ac = clamp(a, lo, hi), d = ac === a ? Math.abs(r - p.r) : Math.hypot(x - (p.cx + Math.cos(ac) * p.r), z - (p.cz + Math.sin(ac) * p.r));
    const s = (cw ? a - p.a0 : p.a0 - a) * p.r;
    return { d, o: cw ? p.r - r : r - p.r, s: s - (p.sIn || 0), len: p.len || Math.abs(p.a1 - p.a0) * p.r };
  }
  const d = Math.hypot(x - p.x, z - p.z); return { d, o: 0, s: 0, len: 1 };
}

// ------------------------------------------------------------------ the looks
const LOOKS = {
  a: { name: 'Kerb & blacktop',
    road: { surf: '#a3a6a9', kerb: '#85888d', kw: 0.5, kh: 0.2, sh: 0.05, joint: [70, 72, 78], tyre: 0.07, grain: 0.07 },
    asphalt: { surf: '#2d3036', kerb: '#6e7177', kw: 0.5, kh: 0.2, sh: 0.05, centre: '#e2c47a', edge: '#d9d9d2', tyre: 0.18, grain: 0.09 },
    xl: { surf: '#23262d', shoulder: '#2f333a', median: '#393d44', barrier: '#a0a6ad', kerb: '#6e7177', amber: '#ffd166', white: '#e6e8e2', red: '#ff463c', cat: '#fafaf0', apronA: '#e8b228', apronB: '#1c1c20' },
    stripDay: 0, verge: 0.5 },
  b: { name: 'Track, blacktop & concrete',
    road: { surf: '#9c927f', kerb: '#8b8477', kw: 0.32, kh: 0.08, sh: 0.03, rut: [96, 84, 66], tyre: 0.12, grain: 0.12, setts: true },
    asphalt: { surf: '#222428', kerb: '#bdbab2', kw: 0.5, kh: 0.2, sh: 0.05, centre: '#f0b93a', edge: '#f2f2ec', tyre: 0.15, grain: 0.08 },
    xl: { surf: '#aaa69c', shoulder: '#2a2c30', median: '#5f584c', barrier: '#c4c8cc', kerb: '#bdbab2', amber: '#f0b93a', white: '#f4f4ee', red: '#ff463c', cat: '#fafaf0', apronA: '#f0b93a', apronB: '#2a2c30', concrete: true },
    stripDay: 0, verge: 0.42 },
  c: { name: 'Colony grid',
    road: { surf: '#a6abb0', kerb: '#5d656d', kw: 0.5, kh: 0.22, sh: 0.05, seam: [58, 64, 70], tyre: 0.06, grain: 0.05, panels: true },
    asphalt: { surf: '#3b424b', kerb: '#6a737b', kw: 0.5, kh: 0.22, sh: 0.05, centre: '#cfe6f2', edge: '#cfe6f2', tyre: 0.14, grain: 0.06, seams: true },
    xl: { surf: '#243246', shoulder: '#2c3644', median: '#2c333b', barrier: '#5d656d', kerb: '#6a737b', amber: '#ffc35a', white: '#cfe6f2', red: '#ff5a4a', cat: '#e8f6ff', apronA: '#ffb347', apronB: '#262d36', led: true },
    stripDay: 0.6, verge: 0.36 },
};
const LK = LOOKS[V];

// ------------------------------------------------------------------ the pieces
const HW = 2.0, LW = 4.375, E = 0.6; // road half-width (surface 0.4 tile), Express lane half-width (0.875 tile)
const W = (x0, z0, x1, z1, o) => LINE(x0, z0, x1, z1, o);
const ROAD = {
  straight: () => [W(-5 - E, 0, 5 + E, 0, { sIn: E, len: 10 })],
  curve: () => [ARC(-5, 5, 5, -Math.PI / 2 - E / 5, E / 5, { sIn: E, len: 2.5 * Math.PI })],
  tee: () => [W(-5 - E, 0, 5 + E, 0, { sIn: E, len: 10 }), W(0, 0, 0, 5 + E, { stem: true, len: 5, flat0: true })],
  cross: () => [W(-5 - E, 0, 5 + E, 0, { sIn: E, len: 10 }), W(0, -5 - E, 0, 5 + E, { sIn: E, len: 10 })],
  end: () => [W(-5 - E, 0, 0.6, 0, { sIn: E, len: 10 }), PT(0.6, 0, { hw: 2.45, bulb: true })],
  dot: () => [PT(0, 0, { hw: 2.45, bulb: true })],
  diag: () => [W(-5 - 5.6, -5.6, 5.6, 5 + 5.6, { sIn: Math.hypot(5.6, 5.6), len: Math.hypot(5, 5) })],
  'diag-a': () => [W(-5 - 5.6, -5.6, 5.6, 5 + 5.6, { sIn: Math.hypot(5.6, 5.6), len: Math.hypot(5, 5), ease: 'a' })],
  'diag-b': () => [W(-5 - 5.6, -5.6, 5.6, 5 + 5.6, { sIn: Math.hypot(5.6, 5.6), len: Math.hypot(5, 5), ease: 'b' })],
};
// Express pieces, the lane along W-E: `m` the median's side (-1 left/north, +1 right/south, 0 none: a lone lane)
const LANE = (o = {}) => W(-5 - E, 0, 5 + E, 0, { lane: true, sIn: E, len: 10, ...o });
const ARM_S = () => W(0, 0, 0, 5 + E, { ramp: true, len: 5, flat0: true });
const ARM_N = () => W(0, 0, 0, -5 - E, { ramp: true, len: 5, flat0: true });
const STEM = () => W(0, 0, 0, 5 + E, { lane: true, stem: true, sIn: -5, len: 10, m: 0, flat0: true });
const STOP = 7.6, STOP_R = 1.5; // (where a stopping lane's surface ends, along it: 10 a tile; its corners' radius)
const taper = (s) => { const x = s - 5; return x < 0 ? LW : x > 2.8 ? HW : LW + (HW - LW) * sstep(0, 2.8, x); };
const XL = {
  pair: () => [LANE({ m: -1 })],
  lone: () => [LANE({ m: 0 })],
  'pair-ramp': () => [LANE({ m: -1 }), ARM_S()],
  'lone-ramp': () => [LANE({ m: 0 }), ARM_S()],
  'lone-cross': () => [LANE({ m: 0 }), ARM_S(), ARM_N()],
  'lone-end': () => [LANE({ m: 0, taper: true })],
  'pair-end': () => [LANE({ m: -1, taper: true })],
  'pair-endm': () => [LANE({ m: 1, taper: true })],
  // (bend-in: the inner lane of a pair's corner, its median round the outside along the N and E edges; bend-out: the
  // outer lane, its median the quarter disc in the corner the bend turns about)
  bend: () => [ARC(-5, 5, 5, -Math.PI / 2 - E / 5, E / 5, { lane: true, sIn: E, len: 2.5 * Math.PI, m: 0 })],
  'bend-out': () => [ARC(-5, 5, 5, -Math.PI / 2 - E / 5, E / 5, { lane: true, sIn: E, len: 2.5 * Math.PI, m: 1 })],
  'bend-in': () => [ARC(-5, 5, 5, -Math.PI / 2 - E / 5, E / 5, { lane: true, sIn: E, len: 2.5 * Math.PI, m: -1, seams: [0, 1] })],
  // (Batch 67) a lane that stops with nothing beyond it (to the east): the carriageway ends in a rounded kerb short of
  // the tile's edge, hatched ahead of a stop line and a row of red studs; a pair's barrier ends in a cushioned nose
  'lone-stop': () => [LANE({ m: 0, stop: true })],
  'pair-stop': () => [LANE({ m: -1, stop: true })],
  'pair-stopm': () => [LANE({ m: 1, stop: true })],
  // two lanes meeting: a lane joining from the south (tee; a pair's median to the north) and four lanes crossing
  // (junction: a yellow box hatched across the middle)
  'lone-tee': () => [LANE({ m: 0 }), STEM()],
  'pair-tee': () => [LANE({ m: -1 }), STEM()],
  junction: () => [LANE({ m: 0 }), W(0, -5 - E, 0, 5 + E, { lane: true, sIn: E, len: 10, m: 0 })],
};
const ONEWAY = PIECE.endsWith('-1w'), BASE = ONEWAY ? PIECE.slice(0, -3) : PIECE;

export default function (L) {
  const { THREE } = L;
  L.seed(777);
  if (GANTRY) return gantry(L);
  if (PIECE === 'calib') { // 16 flat grey patches, to measure what the light and tone mapping make of a colour
    const cc = document.createElement('canvas'); cc.width = cc.height = 512; const g = cc.getContext('2d');
    for (let k = 0; k < 16; k++) { const v = Math.round(k * 17); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((k % 4) * 128, ((k / 4) | 0) * 128, 128, 128); }
    const tx = new THREE.CanvasTexture(cc); tx.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(10, 10); geo.rotateX(-Math.PI / 2);
    const cm = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.88, metalness: 0.02 }); cm.envMapIntensity = 0.35; L.getRoot().add(new THREE.Mesh(geo, cm));
    const cam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100); cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    return;
  }
  const tc = TIER === 'xl' ? LK.xl : LK[TIER];
  const paths = (TIER === 'xl' ? XL : ROAD)[BASE]().map((p) => turn(p, Q));
  const SEED = 31 + V.charCodeAt(0) * 3 + BASE.length * 17 + Q * 101;

  // ---------- the field: where a point lies relative to the piece
  function field(x, z) {
    let sd = 1e9, best = -1, bestV = 1e9, inside = 0; const ps = [];
    for (let k = 0; k < paths.length; k++) {
      const p = paths[k], f = onPath(p, x, z), hw = p.hw || (p.taper ? taper(f.s) : p.lane ? LW : HW);
      if (p.stop && f.s > STOP - STOP_R) { // (a rounded end: the surface stops at STOP)
        const a = Math.abs(f.o) - (hw - STOP_R), b = f.s - (STOP - STOP_R);
        f.d = hw + (a > 0 ? Math.hypot(a, b) : b) - STOP_R;
      }
      const e = f.back ? Math.max(f.d - hw, f.back) : f.d - hw;
      f.hw = hw; f.e = e; ps.push(f);
      sd = k === 0 ? e : smin(sd, e, 1.1);
      // the owner of the markings: the through road before a stem or a ramp
      const v = e + (p.stem || p.ramp ? 0.35 : 0) + (p.k === 'p' && !p.bulb ? 0 : 0);
      if (v < bestV) { bestV = v; best = k; }
      if (e < 0.2) inside++;
    }
    return { sd, best, ps, core: inside >= 2, at: { x, z } };
  }

  // ---------- heights (y) and the colour of a point
  const T = tc, kw = T.kw || 0.5, kh = T.kh || 0.2, sh = T.sh || 0.05;
  const isXL = TIER === 'xl';
  /** Is this point on the median (the barrier's half on this side of the tile's edge)? An ending lane's barrier stops in a nose. */
  function onMedian(F) {
    const li = laneInfo(F); if (!li || !li.m || li.side !== li.m) return false;
    const u = li.f.d - li.f.hw; if (u <= 0) return false;
    if (li.p.taper && li.f.s > 6.1) return false;
    if (li.p.stop && li.f.s > STOP - 0.3) return false;
    return F.ps.every((ff, k) => paths[k].lane || ff.e > 0.3);
  }
  /** How far across the median's half this point is (0 at the lane's edge, 0.625 on the seam with the partner lane). */
  function medU(li) {
    const u = li.f.d - li.f.hw, sm = li.p.seams; if (!sm) return u;
    let de = 1e9; for (const k of sm) { const e = (k + Q) % 4; de = Math.min(de, e === 0 ? li.x.z + 5 : e === 1 ? 5 - li.x.x : e === 2 ? 5 - li.x.z : li.x.x + 5); }
    return 0.625 - de;
  }
  function laneInfo(F) {
    // the Express lane this point belongs to (the first lane path) and its median side
    // (where two lanes meet, the through lane before a stem, else the lane the point is nearest the inside of)
    let k = -1, bv = 1e9;
    for (let q = 0; q < paths.length; q++) if (paths[q].lane) { const v = F.ps[q].e + (paths[q].stem ? 0.35 : 0); if (v < bv) { bv = v; k = q; } }
    if (k < 0) return null;
    const p = paths[k], f = F.ps[k]; return { p, f, m: p.m || 0, side: Math.sign(f.o) || 1, x: F.at };
  }
  function height(x, z) {
    const F = field(x, z), sd = F.sd;
    if (isXL) {
      const li = laneInfo(F), u = li.f.d - li.f.hw;
      // the median: the barrier along the side a lane running the other way lies beside (to the tile's edge and on)
      if (onMedian(F)) {
        const u = medU(li), along = li.f.s, nose = li.p.taper ? clamp((6.1 - along) / 0.8, 0, 1) : li.p.stop ? clamp((STOP - 0.3 - along) / 0.8, 0, 1) : 1; // (an ending lane's barrier ends in a nose)
        if (V === 'b') { // a double steel guardrail on posts over a gravel median
          const post = Math.abs(((li.f.s + 100) % 1.25) - 0.62) < 0.09 && Math.abs(u - 0.5) < 0.09;
          const rail = Math.abs(u - 0.42) < 0.08;
          return sh * 0.5 + (post ? 0.5 : rail ? 0.42 : 0) * nose;
        }
        const prof = u < 0.14 ? sh : sstep(0.14, 0.42, u) * 0.5 + 0.02; // (a jersey barrier: its crest on the tile's edge)
        return sh + (prof - sh) * nose;
      }
    }
    if (sd < 0) {
      if (V === 'b' && TIER === 'road') { const p = paths[F.best], f = F.ps[F.best]; const rut = p.k !== 'p' && !F.core ? Math.max(0, 1 - Math.abs(Math.abs(f.o) - 1.0) / 0.45) : 0; return sh - rut * 0.025; }
      return sh;
    }
    if (sd < kw) {
      const u = sd / kw;
      if (T.setts) { const f = F.ps[F.best]; const gap = Math.abs(((f.s * 2.2 + 100) % 1) - 0.5) > 0.42; return (gap ? 0.5 : 1) * kh * sstep(0, 0.2, u) * (1 - sstep(0.8, 1, u)); }
      return sh + (kh - sh) * sstep(0, 0.14, u) - kh * sstep(0.82, 1, u);
    }
    return 0;
  }

  const SURF = hex(T.surf), KERB = hex(T.kerb);
  if (P.get('dbg')) { const [dx, dz] = P.get('dbg').split(',').map(Number); const F = field(dx, dz); console.error('DBG', JSON.stringify(F), JSON.stringify(paths)); }
  function colour(x, z) {
    const F = field(x, z), sd = F.sd;
    if (sd >= kw && !(isXL && onMedian(F))) return Object.assign([128, 128, 128], { ground: true });
    const n1 = fbm(x * 1.7, z * 1.7, SEED), g = hsh(Math.floor(x * 60), Math.floor(z * 60), SEED);
    if (isXL) return xlColour(F, x, z, n1, g);
    if (sd >= 0) { // the kerb (or B's edging setts), its top a touch lighter
      let c = mul(KERB, 0.92 + n1 * 0.16 + (g - 0.5) * 0.08);
      if (T.setts) { const f = F.ps[F.best], b = Math.floor(f.s * 2.2 + 100); c = mul(c, 0.85 + hsh(b, 3, SEED) * 0.3); }
      return c;
    }
    const p = paths[F.best], f = F.ps[F.best], o = f.o, s = f.s * 10 / f.len, mark = p.k !== 'p' && !F.core;
    let c = mul(SURF, 0.94 + n1 * 0.12);
    const grain = T.grain || 0.08; c = mul(c, 1 + (g - 0.5) * 2 * grain);
    if (g > 0.985) c = mix(c, [235, 230, 220], 0.35); else if (g < 0.012) c = mul(c, 0.7);
    if (TIER === 'road') {
      if (V === 'a') {
        if (mark) { const slab = Math.floor((s + 100) / 5); c = mul(c, 0.96 + hsh(slab, F.best, SEED) * 0.08); }
        for (const t of [-1.28, -0.52, 0.52, 1.28]) if (mark || p.k === 'p') { const w = Math.abs(o - t); if (w < 0.3) c = mul(c, 1 - T.tyre * (1 - w / 0.3)); }
        if (mark) {
          const js = Math.abs(((s + 100) % 5) - 0) , jd = Math.min(js, 5 - js);
          if (jd < 0.05) c = mix(c, T.joint, 0.55);                // the slabs' joints across
          if (Math.abs(o) < 0.035) c = mix(c, T.joint, 0.35);      // and down the middle
        }
        if (fbm(x * 0.6 + 9, z * 0.6, SEED + 5) > 0.72) c = mix(c, [120, 108, 90], 0.12); // a stain
      } else if (V === 'b') {
        // a soil-cement track: two dusty ruts, gravel worked into it, paler crown down the middle
        if (p.k !== 'p') { const r = Math.max(0, 1 - Math.abs(Math.abs(o) - 1.0) / 0.55); c = mix(c, T.rut, r * 0.45 * (F.core ? 0.5 : 1)); if (Math.abs(o) < 0.4 && !F.core) c = mul(c, 1.04); }
        if (g > 0.93) c = mix(c, hsh(Math.floor(x * 60) + 1, Math.floor(z * 60), 3) > 0.5 ? [196, 186, 168] : [92, 84, 72], 0.6);
      } else {
        // composite pavers: panels 2.5 along by 2 across, graphite seams, each panel its own shade
        const ps = Math.floor((s + 100) / 2.5), po = Math.floor((o + 100) / 1.0);
        if (mark) c = mul(c, 0.95 + hsh(ps, po, SEED) * 0.1);
        const js = ((s + 100) % 2.5), jo = ((o + 100) % 1.0);
        const seam = mark ? Math.min(js, 2.5 - js) < 0.05 || (Math.abs(o) < 1.9 && Math.min(jo, 1 - jo) < 0.04 && Math.abs(Math.abs(o) - 1) > 0.5) : false;
        if (seam || (!mark && (Math.min((x + 100) % 2.5, 2.5 - (x + 100) % 2.5) < 0.05 || Math.min((z + 100) % 2.5, 2.5 - (z + 100) % 2.5) < 0.05))) c = mix(c, T.seam, 0.6);
        for (const t of [-1.28, 1.28]) if (mark) { const w = Math.abs(o - t); if (w < 0.35) c = mul(c, 1 - T.tyre * (1 - w / 0.35)); }
      }
      return c;
    }
    // asphalt: tyre polish, oil down each lane, a white edge line, the centre dashes (two-way), give-way at a stem
    for (const t of [-1.28, -0.52, 0.52, 1.28]) if (mark) { const w = Math.abs(o - t); if (w < 0.32) c = mul(c, 1 - T.tyre * 0.6 * (1 - w / 0.32)); }
    for (const t of [-0.9, 0.9]) if (mark && !ONEWAY) { const w = Math.abs(o - t); if (w < 0.25) c = mul(c, 1 - 0.14 * (1 - w / 0.25)); }
    if (ONEWAY && mark && Math.abs(o) < 0.3) c = mul(c, 0.88);
    if (T.seams && mark) { const js = ((s + 100) % 5); if (Math.min(js, 5 - js) < 0.04) c = mix(c, [16, 18, 22], 0.5); }
    // edge lines: along each road edge, everywhere but across a junction's mouth (the union's edge, inset)
    const inset = -sd; if (inset > 0.22 && inset < 0.36 && (mark || p.k === 'p')) c = mix(c, hex(T.edge), 0.85 * (0.75 + 0.25 * g));
    if (mark && !ONEWAY) { const ds = ((s + 100) % 5), dd = Math.min(ds, 5 - ds); if (dd < 1.25 && Math.abs(o) < 0.13) c = mix(c, hex(T.centre), 0.88 * (0.8 + 0.2 * g)); }
    if (p.stem) { const f0 = F.ps[0], e0 = f0.d - HW; if (e0 > 0.3 && e0 < 0.5 && Math.abs(o) < HW - 0.35 && ((Math.abs(o) + 100) % 0.5) < 0.3) c = mix(c, [236, 236, 230], 0.8); }
    return c;
  }

  // the Express lane: shoulders, the median's hard standing, lines, cat's-eyes, tyre polish; aprons where a road joins
  function xlColour(F, x, z, n1, g) {
    const T = LK.xl, li = laneInfo(F), f = li.f, u = medU(li);
    // the median: barrier (or B's gravel median with its guardrail), to the tile's edge
    if (onMedian(F)) {
      const along = f.s;
      if (li.p.stop && along > STOP - 1.1 && along < STOP - 0.3) return mix(hex(T.apronA), hex(T.apronB), ((Math.floor((along + u) * 4)) & 1) ? 1 : 0);
      if (li.p.taper && along > 5.3 && along < 6.1) return mix(hex(T.apronA), hex(T.apronB), ((Math.floor((along + u) * 4)) & 1) ? 1 : 0); // the nose's crash cushion
      if (V === 'b') { const rail = Math.abs(u - 0.42) < 0.08, post = Math.abs(((f.s + 100) % 1.25) - 0.62) < 0.09 && Math.abs(u - 0.5) < 0.09;
        if (post) return [70, 72, 76]; if (rail) return mul(hex(T.barrier), 0.9 + 0.2 * g);
        const gr = g > 0.6 ? 1.15 : g < 0.25 ? 0.8 : 1; return mul(hex(T.median), gr * (0.9 + n1 * 0.2)); }
      if (u < 0.14) return mul(hex(T.median), 0.95 + n1 * 0.1);
      let c = mul(hex(T.barrier), 0.9 + n1 * 0.1 + (g - 0.5) * 0.06);
      if (V === 'c' && u > 0.5) c = [200, 208, 214];               // the lit crest (the owner's colour in the game)
      return c;
    }
    if (F.sd >= 0) return mul(hex(T.kerb), 0.92 + n1 * 0.16);
    // which part: a joining road's arm outside the lane
    const rampK = paths.findIndex((p) => p.ramp);
    if (u > -0.02 && paths.some((p, k) => p.ramp && F.ps[k].e < 0)) {
      // the road joining over the shoulder: the road's own asphalt
      let c = mul(hex(LK.asphalt.surf), 0.95 + n1 * 0.1);
      if (V === 'c' && Math.abs(F.ps[rampK].o) < 0.1) c = mix(c, hex(LK.asphalt.centre), 0.7);
      return c;
    }
    const hw = f.hw, o = f.o * (li.p.k === 'a' ? 1 : 1), s = (f.s * 10 / f.len), lo = li.m === -1, hi = li.m === 1;
    const e0 = -hw, e1 = hw, sc = hw / LW;
    const in0 = e0 + (lo ? 1.4 : 1.09) * sc, in1 = e1 - (hi ? 1.4 : 1.09) * sc, mid = (in0 + in1) / 2;
    let c = mul(hex(T.surf), 0.94 + n1 * 0.12);
    // (Batch 67) where two lanes cross, a yellow box hatched across the middle; where one joins from the side (a stem),
    // the through lane's shoulder on that side opens into the joining lane, its edge line broken
    const lanesIn = paths.filter((p, k) => p.lane && F.ps[k].e < 0).length;
    if (lanesIn >= 2 && !paths.some((p) => p.stem)) {
      c = mul(c, 1 + (g - 0.5) * 0.18);
      const bx = Math.max(Math.abs(x), Math.abs(z)), hd = (v) => { const r = ((v + 100) % 1.6); return r < 0.16; };
      if (Math.abs(bx - (LW - 1.0)) < 0.17 || (bx < LW - 1.0 && (hd(x + z) || hd(x - z)))) c = mix(c, hex(T.amber), 0.85);
      for (const fr of [0.22, 0.78]) for (const ax of [x, z]) { const w = Math.abs(ax - (-LW + 2 * LW * fr)) / 0.4; if (w < 1) c = mul(c, 1 - 0.06 * (1 - w * w)); }
      return c;
    }
    const stemK = paths.findIndex((p) => p.stem), sf = stemK >= 0 && !li.p.stem ? F.ps[stemK] : null;
    const mouth = sf && Math.abs(sf.o) < sf.hw - 0.25 && o > in1 - 0.25; // (the stem joins on the + side: south, at q 0)
    if (mouth) {
      c = mul(c, 1 + (g - 0.5) * 0.18);
      if (Math.abs(o - in1) < 0.17 && ((s + 100) % 1.25) < 0.62) c = mix(c, hex(T.white), 0.85);
      return c;
    }
    // (a stopping lane: hatched in amber ahead of the end, a white stop line across, a row of red studs at the kerb)
    const stopping = li.p.stop && s > STOP - 3.6;
    if (T.concrete && o > in0 + 0.2 && o < in1 - 0.2) { // B: a concrete carriageway between asphalt shoulders, cast in bays
      const bay = Math.floor((s + 100) / 2.5); c = mul(c, 0.96 + hsh(bay, o > mid ? 1 : 0, SEED) * 0.08);
      const js = ((s + 100) % 2.5); if (Math.min(js, 2.5 - js) < 0.05 || Math.abs(o - mid) < 0.04) c = mix(c, [80, 80, 82], 0.55);
    } else if (o < in0 || o > in1) c = mul(hex(T.shoulder), 0.94 + n1 * 0.12);
    else if (T.concrete) c = mul(hex(T.shoulder), 0.94 + n1 * 0.12);
    c = mul(c, 1 + (g - 0.5) * 0.18); if (g > 0.985) c = mix(c, [220, 220, 225], 0.3);
    if (V === 'c') { const js = ((s + 100) % 2.5); if (Math.min(js, 2.5 - js) < 0.04) c = mix(c, [10, 12, 16], 0.5); }
    // tyre polish and oil (darker on asphalt, grey on B's concrete)
    for (const fr of [0.22, 0.38, 0.62, 0.78]) { const pp = in0 + (in1 - in0) * fr, w = Math.abs(o - pp) / 0.4; if (w < 1) c = mul(c, 1 - (T.concrete ? 0.1 : 0.09) * (1 - w * w)); }
    for (const fr of [0.3, 0.7]) { const pp = in0 + (in1 - in0) * fr, w = Math.abs(o - pp) / 0.45; if (w < 1) c = mul(c, 1 - 0.06 * (1 - w * w) * (0.6 + 0.8 * vnoise(s * 0.8, pp, SEED))); }
    // aprons across the shoulder where a road joins (its side)
    if (rampK >= 0) {
      const sides = paths.filter((p) => p.ramp).map((p) => Math.sign(onPath(li.p, p.x1, p.z1).o));
      const rf = F.ps[paths.findIndex((p, k) => p.ramp && Math.abs(F.ps[k].o) < HW)] || F.ps[rampK];
      const inBand = (sides.includes(1) && o > in1 + 0.05 && o < e1) || (sides.includes(-1) && o < in0 - 0.05 && o > e0);
      if (inBand && Math.abs(rf.o) < HW) {
        if (V === 'c') { c = mix(c, hex(T.apronA), ((Math.floor((rf.o + 10) * 1.6 + Math.abs(o) * 1.6)) & 1) ? 0.0 : 0.75); }
        else c = ((Math.floor((rf.o + 10) * 1.6 + Math.abs(o) * 1.6)) & 1) ? hex(T.apronB) : hex(T.apronA);
        return c;
      }
    }
    // edge lines (amber by the median, white by a shoulder) and the dashed lane line; B: yellow both sides
    const edge0 = lo ? T.amber : V === 'b' ? T.amber : T.white, edge1 = hi ? T.amber : V === 'b' ? T.amber : T.white;
    if (Math.abs(o - in0) < 0.19) c = mix(c, hex(edge0), 0.88);
    if (Math.abs(o - in1) < 0.19) c = mix(c, hex(edge1), 0.88);
    if (stopping) {
      if (o > in0 + 0.2 && o < in1 - 0.2 && s < STOP - 1.5 && (((s + Math.abs(o - mid)) * 1.3 + 100) % 1) < 0.42) c = mix(c, hex(T.amber), 0.82);
      if (Math.abs(s - (STOP - 1.25)) < 0.16 && o > in0 - 0.1 && o < in1 + 0.1) c = mix(c, hex(T.white), 0.9);
      for (const oo of [-2.6, -1.3, 0, 1.3, 2.6]) if (Math.hypot(s - (STOP - 0.62), o - oo) < 0.19) c = hex(T.red);
      return c;
    }
    if (hw > 3.6) { const ds = ((s + 100) % 2.5), dd = Math.abs(ds - 1.25); if (dd < 0.7 && Math.abs(o - mid) < 0.16) c = mix(c, hex(T.white), 0.9); }
    // the cat's-eyes themselves (lit at night from the glow map): white on the lane line, amber by the median, red by the shoulder
    if (hw > 3.6) {
      const at = (oo) => Math.hypot(((s + 100) % 5) - 2.5, o - oo) < 0.17;
      if (at(mid)) c = [236, 236, 226]; else if (at(in0 - 0.42)) c = lo ? hex(T.amber) : hex(T.red); else if (at(in1 + 0.42)) c = hi ? hex(T.amber) : hex(T.red);
    }
    return c;
  }

  // ---------- the masks (at the render's size, in the image's own coordinates)
  const N = 512, px = (k) => -5 + 10 * (k + 0.5) / N;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cMask = mk(), cStrip = mk(), cVerge = mk(), cGlow = mk();
  const dM = cMask.getContext('2d').createImageData(N, N), dS = cStrip.getContext('2d').createImageData(N, N), dV = cVerge.getContext('2d').createImageData(N, N), dG = cGlow.getContext('2d').createImageData(N, N);
  const set = (d, k, r, g, b, a) => { d.data[k] = r; d.data[k + 1] = g; d.data[k + 2] = b; d.data[k + 3] = a; };
  for (let py = 0; py < N; py++) for (let qx = 0; qx < N; qx++) {
    const x = px(qx), z = px(py), F = field(x, z), k = (py * N + qx) * 4, sd = F.sd;
    let cover = sd < kw ? 1 : 0, strip = 0, verge = 0;
    if (isXL) {
      const li = laneInfo(F), u = li.f.d - li.f.hw;
      const med = onMedian(F);
      if (med) { cover = 1; if (medU(li) > 0.5 && medU(li) < 0.64 && !(li.p.taper && li.f.s > 5.3) && !(li.p.stop && li.f.s > STOP - 1.1)) strip = 1; }
      else if (sd >= kw) verge = Math.max(0, 1 - (sd - kw) / 1.3) ** 1.6;
      else if (sd > kw * 0.35 && sd < kw * 0.65 && !li.m) strip = V === 'c' ? 1 : 0;
      // cat's-eyes and studs: white on the lane line, amber by the median, red by the shoulder, at a quarter and three quarters
      const inLanes = paths.filter((p, q) => p.lane && F.ps[q].e < 0).length, st = paths.findIndex((p) => p.stem);
      const mth = st >= 0 && !li.p.stem && Math.abs(F.ps[st].o) < F.ps[st].hw - 0.25 && li.f.o > 0; // (the mouth a lane joins through: no studs)
      if (sd < 0 && li.p.stop && li.f.s > STOP - 3.6) { // (a stopping lane: its row of red studs across the end)
        for (const oo of [-2.6, -1.3, 0, 1.3, 2.6]) if (Math.hypot(li.f.s - (STOP - 0.62), li.f.o - oo) < 0.2) set(dG, k, 255, 70, 60, 255);
      } else if (sd < 0 && li.f.hw > 3.6 && !(inLanes >= 2 && st < 0) && !mth) {
        const s = li.f.s * 10 / li.f.len, o = li.f.o, lo = li.m === -1, hi = li.m === 1, in0 = -li.f.hw + (lo ? 1.4 : 1.09), in1 = li.f.hw - (hi ? 1.4 : 1.09), mid = (in0 + in1) / 2;
        const at = (ss, oo, r) => Math.hypot(((s + 100) % 5) - ss, o - oo) < r;
        const R = V === 'c' ? 0.16 : 0.2;
        for (const ss of [2.5]) {
          if (at(ss, mid, R)) set(dG, k, 250, 250, 240, 255);
          if (at(ss, in0 - 0.42, R)) set(dG, k, ...(lo ? [255, 209, 102] : [255, 70, 60]), 255);
          if (at(ss, in1 + 0.42, R)) set(dG, k, ...(hi ? [255, 209, 102] : [255, 70, 60]), 255);
        }
      }
    } else {
      if (sd >= kw) verge = Math.max(0, 1 - (sd - kw) / 1.3) ** 1.6;
      // the owner's line: along the kerb's top (C: a lit insert in it)
      const mid = kw * 0.5, w = V === 'c' ? 0.09 : 0.06;
      if (Math.abs(sd - mid) < w) strip = 1;
    }
    set(dM, k, 255, 255, 255, cover * 255);
    set(dS, k, 255, 255, 255, strip * 255);
    set(dV, k, 255, 255, 255, Math.round(verge * 255));
  }
  cMask.getContext('2d').putImageData(dM, 0, 0); cStrip.getContext('2d').putImageData(dS, 0, 0); cVerge.getContext('2d').putImageData(dV, 0, 0); cGlow.getContext('2d').putImageData(dG, 0, 0);
  L.extra.mask = cMask.toDataURL('image/png'); L.extra.strip = cStrip.toDataURL('image/png'); L.extra.verge = cVerge.toDataURL('image/png'); L.extra.glow2 = cGlow.toDataURL('image/png');

  // ---------- the heightfield, coloured from a canvas over it (11 units: the tile and a margin, so shading joins)
  const S = 11, CN = 2048, cc = document.createElement('canvas'); cc.width = cc.height = CN;
  const cg = cc.getContext('2d'), id = cg.createImageData(CN, CN);
  for (let py = 0; py < CN; py++) for (let qx = 0; qx < CN; qx++) {
    const x = -S / 2 + S * (qx + 0.5) / CN, z = -S / 2 + S * (py + 0.5) / CN, c0 = colour(x, z); if (P.get('dbg') && qx === 1024 && py === 1024) console.error('COL', JSON.stringify(c0), JSON.stringify(pre(c0))); const c = c0.ground ? c0 : pre(c0), k = (py * CN + qx) * 4;
    id.data[k] = clamp(c[0], 0, 255); id.data[k + 1] = clamp(c[1], 0, 255); id.data[k + 2] = clamp(c[2], 0, 255); id.data[k + 3] = 255;
  }
  cg.putImageData(id, 0, 0);
  // in C, the strip shows pale by day (the game paints the owner's colour on it)
  const tx = new THREE.CanvasTexture(cc); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const G = 440, geo = new THREE.PlaneGeometry(S, S, G, G); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let v = 0; v < pos.count; v++) pos.setY(v, height(pos.getX(v), pos.getZ(v)));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.88, metalness: 0.02 }); mat.envMapIntensity = 0.35;
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; L.getRoot().add(m);
  const cam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
}

// ------------------------------------------------------------------ the sign gantry
function gantry(L) {
  const { THREE, box, M } = L, root = L.getRoot();
  const ew = GDIR === 'ew', sides = GS === 'a' ? [-1, 1] : [1, -1];
  const A = 11.5, B = 5.75; // half across (z in the model), half along (x)
  const cam = ew ? new THREE.OrthographicCamera(-B, B, A, -A, 0.1, 100) : new THREE.OrthographicCamera(-A, A, B, -B, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
  const g = root; // (turned at the end, once the beams have been aimed in the unturned frame)
  const sg = ew ? sides : sides.map((s) => -s);  // (turned a quarter, the model's +x is the map's north)
  const o = { parent: g };
  const glowMat = (col, hexc, k = 0.6) => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: hexc, emissiveIntensity: k }); m.userData.glow = hexc; return m; };
  const H = 6.2; // the beam's height
  if (V === 'a') { // galvanised box truss, green boards with white rims and lamp hoods
    const steel = M.plain('#b4bac0', 0.45, 0.7), dk = M.plain('#5b6168', 0.6, 0.5);
    for (const zz of [-10.4, 10.4]) { box(0.7, H + 0.4, 0.7, steel, 0, 0, zz, o); box(1.4, 0.3, 1.4, M.concrete, 0, 0, zz, o); }
    for (const yy of [H - 0.5, H + 0.5]) for (const xx of [-0.5, 0.5]) box(0.14, 0.14, 21.2, steel, xx, yy, 0, o);
    for (let k = 0; k < 14; k++) { const z0 = -10.4 + k * 20.8 / 14; L.beam([-0.5, H + 0.5, z0], [0.5, H + 0.5, z0 + 20.8 / 28], 0.07, 0.07, dk, o); L.beam([0.5, H + 0.5, z0 + 20.8 / 28], [-0.5, H + 0.5, z0 + 20.8 / 14], 0.07, 0.07, dk, o); }
    [-5.2, 5.2].forEach((zc, k) => {
      const s = sg[k], bx = s * 2.1;
      box(1.0, 0.08, 8.4, M.grating, s * 0.75, H - 0.6, zc, o);
      const board = new THREE.Group(); board.position.set(bx, H, zc); board.rotation.z = s * 1.2; g.add(board);
      box(0.12, 2.7, 8.3, M.plain('#e9efe9', 0.6, 0.1), 0, 0, 0, { parent: board });
      box(0.06, 2.45, 8.0, glowMat('#1d6a3d', '#fff2cc', 0.0), s * 0.05, 0, 0, { parent: board });
      for (const q of [-2, 2]) { box(0.5, 0.3, 0.6, dk, s * 0.4, 1.5, q, { parent: board }); box(0.3, 0.12, 0.4, glowMat('#c9ccc4', '#fff6d8', 0.2), s * 0.62, 1.42, q, { parent: board }); }
    });
  } else if (V === 'b') { // one big round tube on two raking legs, blue boards
    const steel = M.plain('#c56d2e', 0.55, 0.4), dk = M.plain('#3f4246', 0.6, 0.5);
    for (const zz of [-10.4, 10.4]) { for (const xx of [-0.9, 0.9]) L.beam([xx, 0, zz], [0, H, zz], 0.4, 0.4, steel, o); box(2.4, 0.3, 1.2, M.concrete, 0, 0, zz, o); }
    L.hcyl(0.45, 21.4, steel, 0, H, 0, { axis: 'z', parent: g });
    [-5.2, 5.2].forEach((zc, k) => {
      const s = sg[k], bx = s * 1.9;
      for (const q of [-3, 3]) box(0.16, 0.16, 0.16, dk, s * 0.7, H, zc + q, o), L.beam([s * 0.4, H, zc + q], [bx, H, zc + q], 0.12, 0.12, dk, o);
      const board = new THREE.Group(); board.position.set(bx, H - 0.2, zc); board.rotation.z = s * 1.2; g.add(board);
      box(0.12, 2.6, 8.2, M.plain('#f2f2ec', 0.6, 0.1), 0, 0, 0, { parent: board });
      box(0.06, 2.36, 7.9, glowMat('#1f4f9a', '#fff2cc', 0.0), s * 0.05, 0, 0, { parent: board });
      box(0.4, 0.14, 7.6, glowMat('#9aa0a6', '#fff6d8', 0.15), s * 0.25, 1.38, 0, { parent: board });
    });
  } else { // C: a graphite composite portal, a lit owner strip along its top, dark LED boards
    const gr = M.paint('#6a737b', { rivets: false }), gd = M.paint('#454d55', { rivets: false });
    const strip = new THREE.MeshStandardMaterial({ color: '#c8d0d6', roughness: 0.35, metalness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.1 }); strip.userData.glow = '#ffffff';
    for (const zz of [-10.4, 10.4]) { box(1.1, H + 0.6, 0.9, gr, 0, 0, zz, o); box(1.6, 0.3, 1.4, gd, 0, 0, zz, o); }
    box(1.3, 0.9, 21.7, gr, 0, H, 0, o); box(0.24, 0.04, 21.7, strip, 0, H + 0.9, 0, o);
    [-5.2, 5.2].forEach((zc, k) => {
      const s = sg[k], bx = s * 2.0;
      const board = new THREE.Group(); board.position.set(bx, H, zc); board.rotation.z = s * 1.2; g.add(board);
      box(0.18, 2.6, 8.3, gd, 0, 0, 0, { parent: board });
      box(0.05, 2.3, 8.0, M.plain('#14181d', 0.4, 0.2), s * 0.09, 0, 0, { parent: board });
      for (const yy of [-0.6, 0.0, 0.6]) box(0.05, 0.16, 6.4 - Math.abs(yy) * 3, glowMat('#3a4a44', '#9fffd0', 0.25), s * 0.12, yy, -0.4 + yy, { parent: board });
      box(0.05, 0.12, 8.0, glowMat('#5a4a2a', '#ffc35a', 0.3), s * 0.12, 1.08, 0, { parent: board });
    });
  }
  if (!ew) root.rotation.y = Math.PI / 2;
}

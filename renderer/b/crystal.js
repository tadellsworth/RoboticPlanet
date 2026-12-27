// The crystals of The Geode (IDEAS.md): seen as the terrain is (straight down for the ground, heights shifted up the screen
// by cot 57 degrees). Each crystal is a six-sided prism with a pointed end, cut by planes, and the light in it is traced:
// bent as it goes in, bounced off the faces from inside, coloured by how far it goes.
//   ?v=a Amethyst   ?v=b Selenite   ?v=c Tourmaline
//   ?c=ridge&n=1..6   a heap of points, 5 x 6 tiles of picture (a wall is these laid over one another)
//   ?c=turn&n=0..7    one big crystal that points n eighths of a turn round (0: right, 2: down; between two of them while it
//             is turned: n=0.5), 5 x 5 tiles. grow=0..1: as it grows back, from its broken foot
//   ?c=heart&n=0..7   the Heart: the biggest, hanging just off the floor, 8 x 8 tiles
//             n=8 stands up, pointing at the roof; up=0..1: between lying as n says and that
//   ?c=facet&n=0..7   a crystal of the wall, cut flat: it can't be turned, 4 x 4 tiles
//   ?c=burst&n=1..3   a round heap that blows up, 4 x 4 tiles; grow=0: what is left of one
//   ?c=bits&n=1..4    small points on the floor, 2 x 2 tiles
//   ?c=shard&n=1..6   a splinter, broken at both ends, 1.2 x 1.2 tiles (hot=1: of a heap)
// Passes: col, mask, shade (its shadow on the floor), light (what it gives off when a beam goes through it).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', C = Q.get('c') || 'ridge', NO = +(Q.get('n') || 1), PPT = +(Q.get('ppt') || 128), SS = +(Q.get('ss') || 2), GROW = +(Q.get('grow') ?? 1), UP = +(Q.get('up') ?? 0), HOT = Q.get('hot') === '1';
const [TW, TH, LOW] = { ridge: [5, 6, 1.35], turn: [5, 5, 0.55], heart: [8, 8, 0.9], facet: [4, 4, 0.6], burst: [4, 4, 0.6], bits: [2, 2, 0.15], shard: [1.2, 1.2, 0.3] }[C];
export const config = { pad: false, lights: false, w: Math.round(TW * PPT), h: Math.round(TH * PPT) };
const GREEN = V === 'c' && ((C === 'ridge' && NO > 3) || (C === 'bits' && NO === 3));
const LOOK = {
  a: { root: [0.26, 0.40, 0.16], tip: [1.5, 3.5, 0.40], milk: 1.35, milkC: [0.93, 0.88, 0.99], skin: 0, ior: 1.54, ribs: 0.016, sheen: 0, flat: 0, stone: [0.30, 0.25, 0.30], slim: 1, warm: [1.0, 0.80, 0.52] },
  b: { root: [0.03, 0.06, 0.13], tip: [0.05, 0.11, 0.26], milk: 3.4, milkC: [1.0, 0.985, 0.95], skin: 0, ior: 1.52, ribs: 0.03, sheen: 1, flat: 1, stone: [0.62, 0.58, 0.54], slim: 0.62, warm: [1.0, 0.86, 0.62] },
  c: { root: [0.02, 1.30, 0.50], tip: [0.02, 1.30, 0.50], milk: 1.9, milkC: [1.0, 0.93, 0.95], skin: 1, ior: 1.62, ribs: 0.05, sheen: 0, flat: 0.8, stone: [0.20, 0.21, 0.22], slim: 0.85, warm: [1.0, 0.88, 0.70] },
}[V];

if (V === 'c') { LOOK.skin = GREEN ? 0 : C === 'turn' || C === 'heart' || C === 'facet' ? 1 : 0; LOOK.milk = 1.7; if (GREEN) { LOOK.root = [1.0, 0.10, 0.62]; LOOK.tip = [2.9, 0.42, 1.55]; LOOK.milkC = [0.93, 1.0, 0.95]; } else { LOOK.root = [0.08, 0.72, 0.34]; LOOK.tip = [0.16, 2.1, 1.02]; } if (LOOK.skin) LOOK.root = [0.06, 3.0, 1.35]; }

export default async function (L) {
  const THREE = L.THREE; L.seed(5200 + V.charCodeAt(0) * 97 + C.length * 31 + (C === 'turn' || C === 'heart' ? 0 : NO) * 13);
  const R = (a, b) => a + (b - a) * L.rnd(), X = [];
  /** One crystal: its foot at (x, y, z), `len` long, `r` half across, leaning by `tilt` from upright towards `yaw`. */
  const one = (x, y, z, len, r, tilt, yaw, o = {}) => {
    const st = Math.sin(tilt), ct = Math.cos(tilt), u = new THREE.Vector3(Math.cos(yaw) * st, ct, Math.sin(yaw) * st), h = Math.abs(u.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3().crossVectors(u, h).normalize(), b = new THREE.Vector3().crossVectors(a, u), P = [], tw = o.twist ?? R(0, 6.283), mid = len * 0.5, put = (v, d) => P.push([v.x, v.y, v.z, d]);
    const flatk = o.flat ?? LOOK.flat, wide = V === 'b' ? 1.5 : 1;
    for (let k = 0; k < 6; k++) { const q = tw + k * 1.0472 + R(-0.05, 0.05), n = new THREE.Vector3().addScaledVector(a, Math.cos(q)).addScaledVector(b, Math.sin(q)); put(n, r * R(0.84, 1.1) * (V === 'b' && k % 3 === 0 ? 0.6 : 1) * (V === 'b' ? wide * 0.85 : 1)); }
    for (let k = 0; k < 6; k++) { // (the point: three big faces and three small ones, as quartz has)
      const q = tw + k * 1.0472 + R(-0.05, 0.05), big = k % 2 ? 0 : 1, sl = (o.cut ? 1.40 : flatk ? 1.08 : 0.66) + R(-0.04, 0.04), n = new THREE.Vector3().addScaledVector(a, Math.cos(q)).addScaledVector(b, Math.sin(q)).multiplyScalar(Math.cos(sl)).addScaledVector(u, Math.sin(sl));
      put(n, Math.sin(sl) * (len - mid) + (big ? 0 : r * R(0.10, 0.3)) - (flatk && k === 0 && V === 'b' ? r * 0.5 : 0));
    }
    if (o.both) for (let k = 0; k < 6; k++) { const q = tw + k * 1.0472, sl = 0.62, n = new THREE.Vector3().addScaledVector(a, Math.cos(q)).addScaledVector(b, Math.sin(q)).multiplyScalar(Math.cos(sl)).addScaledVector(u, -Math.sin(sl)); put(n, Math.sin(sl) * mid * 0.96 + (k % 2 ? r * R(0.05, 0.25) : 0)); }
    else { put(u.clone().multiplyScalar(-1), mid + (o.deep ?? 0.12)); }
    while (P.length < 18) P.push([0, 1, 0, 99]);
    X.push({ c: [x + u.x * mid, y + u.y * mid, z + u.z * mid, Math.hypot(mid + 0.12, r * 1.35) * 1.03], u: [u.x, u.y, u.z, len], P, s: R(0, 50), r, k: o.k ?? 0 });
  };
  const crumbs = (n, rx, rz, r0, r1, l0, l1, ring = 0.8) => { for (let k = 0; k < n; k++) { const a = k * 2.39996 + R(-0.3, 0.3), d = ring + (1 - ring) * Math.sqrt((k + 0.5) / n) + R(-0.12, 0.12), r = R(r0, r1); one(Math.cos(a) * rx * d, 0, Math.sin(a) * rz * d, R(l0, l1), r, R(0.15, 0.95), a + R(-0.7, 0.7)); } };
  const S = LOOK.slim;
  if (C === 'ridge') {
    if (V === 'b') { for (let k = 0; k < 9; k++) { const a = k * 2.4 + NO * 1.3, d = 0.75 * Math.sqrt((k + 0.2) / 9); one(Math.cos(a) * d * 1.15, 0, Math.sin(a) * d * 0.8, R(1.5, 3.1) * (1.12 - 0.35 * d), R(0.16, 0.34), R(0.25, 0.95), a + R(-1.4, 1.4)); } crumbs(20, 1.45, 1.0, 0.05, 0.13, 0.3, 0.9, 0.55); }
    else { const n = 22; for (let k = 0; k < n; k++) { const a = k * 2.4 + NO * 1.1, d = 1.12 * Math.sqrt((k + 0.15) / n), far = d / 1.12, big = R(0, 1) ** 2.2; one(Math.cos(a) * d * 1.12, 0, Math.sin(a) * d * 0.8, (1.15 + 1.55 * big) * (1.25 - 0.62 * far), (0.20 + 0.25 * big) * S * (1.12 - 0.30 * far), 0.08 + 0.80 * far + R(-0.12, 0.16), a + R(-0.45, 0.45)); } crumbs(26, 1.5, 1.05, 0.05, 0.13, 0.2, 0.55, 0.72); }
  } else if (C === 'turn') { // (the small ones round it draw in their points as it swings over them)
    const yaw = NO * Math.PI / 4, ss = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); }, big = 0.10 + 0.90 * GROW;
    if (GROW > 0) one(-Math.cos(yaw) * 0.85, 0.42 * GROW, -Math.sin(yaw) * 0.85, 2.7 * big, 0.46 * (V === 'b' ? 0.9 : 1) * (0.35 + 0.65 * GROW), Math.PI / 2 - 0.36 - (1 - GROW) * 0.5, yaw, { twist: 0.52, flat: 0, k: 1, deep: 0.05 });
    else for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.42 * Math.sqrt(k / 9); one(Math.cos(a) * d, 0, Math.sin(a) * d, R(0.16, 0.42), R(0.13, 0.24), R(0.1, 0.8), a + R(-0.8, 0.8), { k: 1, cut: 1 }); }
    for (let k = 0; k < 13; k++) { const a = k / 13 * 6.283 + R(-0.15, 0.15), g = Math.cos(a - yaw), l = R(0.4, 0.85), r = R(0.11, 0.2), t = R(0.25, 0.75), w = a + R(-0.3, 0.3), duck = GROW > 0 ? ss(0.90, 0.62, g) : 1; if (duck > 0.12) one(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.62, l * duck * (0.85 + 0.40 * ss(-0.1, -0.5, g)) * (GROW < 0.05 ? 0.6 : 1), r * S * (0.55 + 0.45 * duck), t, w); }
    crumbs(18, 1.05, 0.85, 0.04, 0.09, 0.12, 0.34, 0.8);
  } else if (C === 'heart') {
    const yaw = NO * Math.PI / 4, k = NO === 8 ? 1 : UP, m = (a, b) => a + (b - a) * k;
    if (NO === 8) one(0.1, 0.5, 0, 4.6, 0.98, 0.10, 0.6, { twist: 0.3, flat: 0, k: 1, both: 1 });
    else { // (rising: what it leans to and which way its faces look go over to how it stands)
      const tl = m(Math.PI / 2 - 0.10, 0), u = [Math.cos(yaw) * Math.sin(tl) + k * Math.cos(0.6) * 0.0998, Math.cos(tl), Math.sin(yaw) * Math.sin(tl) + k * Math.sin(0.6) * 0.0998], l = Math.hypot(...u), tilt = Math.acos(u[1] / l), az = Math.atan2(u[2], u[0]);
      const full = (0.3 + az * 1) % 1.0472, turn = ((full - 0.52) % 1.0472 + 1.5708) % 1.0472 - 0.5236; one(m(-Math.cos(yaw) * 2.35, 0.1), m(0.95, 0.5), m(-Math.sin(yaw) * 2.35, 0), m(5.0, 4.6), 0.98, tilt, az, { twist: 0.52 + turn * k, flat: 0, k: 1, both: 1 });
    }
    for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283 + R(-0.1, 0.1), d = R(0.95, 1.1); one(Math.cos(a) * 2.35 * d, 0, Math.sin(a) * 1.95 * d, R(0.45, 1.15), R(0.12, 0.26) * S, R(0.2, 0.7), a + R(-0.4, 0.4)); }
    crumbs(34, 2.75, 2.25, 0.04, 0.11, 0.14, 0.42, 0.85);
  } else if (C === 'facet') {
    const yaw = NO * Math.PI / 4; one(-Math.cos(yaw) * 0.95, 0.35, -Math.sin(yaw) * 0.95, 1.75, 0.74, Math.PI / 2 - 0.42, yaw, { twist: 0.52, k: 1, cut: 1 });
    for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 + R(-0.15, 0.15), g = Math.cos(a - yaw); if (g > 0.6) continue; one(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.68, R(0.5, 1.15), R(0.14, 0.26) * S, R(0.2, 0.7), a + R(-0.3, 0.3)); }
    crumbs(12, 1.05, 0.85, 0.04, 0.09, 0.12, 0.34, 0.85);
  } else if (C === 'shard') { one(-0.30, 0.30, 0.02, R(0.62, 0.92), R(0.09, 0.19), Math.PI / 2 - R(0.05, 0.3), R(-0.3, 0.3), { both: 1, cut: NO % 2, k: HOT ? 2 : 0 }); if (NO > 3) one(0.05, 0.28, 0.06, R(0.3, 0.45), R(0.07, 0.12), 1.3, R(0.5, 1.4), { cut: 1, k: HOT ? 2 : 0 });
  } else if (C === 'burst' && !GROW) { for (let k = 0; k < 16; k++) { const a = k * 2.4 + NO, d = 0.9 * Math.sqrt((k + 0.5) / 16); one(Math.cos(a) * d, 0, Math.sin(a) * d * 0.8, R(0.08, 0.26), R(0.07, 0.17), R(0.2, 1.5), a + R(-1.5, 1.5), { k: 2, cut: 1 }); }
  } else if (C === 'burst') { for (let k = 0; k < 13; k++) { const a = k * 2.4 + NO, d = 0.62 * Math.sqrt((k + 0.1) / 13), far = d / 0.62; one(Math.cos(a) * d, 0, Math.sin(a) * d * 0.8, R(0.9, 1.35) * (1.2 - 0.6 * far), R(0.2, 0.3), 0.05 + 0.95 * far, a + R(-0.3, 0.3), { k: 2 }); } crumbs(14, 0.95, 0.75, 0.04, 0.1, 0.12, 0.36, 0.8); }
  else { for (let k = 0; k < 9; k++) { const a = k * 2.4 + NO, d = 0.5 * Math.sqrt((k + 0.2) / 9); one(Math.cos(a) * d, 0, Math.sin(a) * d, R(0.16, 0.5), R(0.05, 0.12), R(0.1, 0.9), a + R(-0.6, 0.6)); } }

  const NB = X.length, W = 20, data = new Float32Array(W * NB * 4), v = (a) => new THREE.Vector3(...a);
  X.forEach((q, i) => { const o = i * W * 4; data.set(q.c, o); data.set(q.u, o + 4); q.P.forEach((p, k) => data.set(p, o + 8 + k * 4)); });
  const tex = new THREE.DataTexture(data, W, NB, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const info = new Float32Array(NB * 4); X.forEach((q, i) => info.set([q.s, q.r, q.k, 0], i * 4)); const tex2 = new THREE.DataTexture(info, 1, NB, THREE.RGBAFormat, THREE.FloatType); tex2.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3,
    uniforms: { uX: { value: tex }, uI: { value: tex2 }, uMode: { value: 0 }, uSize: { value: new THREE.Vector2(TW, TH) }, uPx: { value: 1 / PPT }, sR: { value: v(LOOK.root) }, sT: { value: v(LOOK.tip) }, milk: { value: LOOK.milk }, milkC: { value: v(LOOK.milkC) }, skin: { value: LOOK.skin }, ior: { value: LOOK.ior }, ribs: { value: LOOK.ribs }, sheen: { value: LOOK.sheen }, stone: { value: v(LOOK.stone) }, warm: { value: v(LOOK.warm) } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uX, uI; uniform int uMode; uniform vec2 uSize; uniform float uPx, milk, skin, ior, ribs, sheen; uniform vec3 sR, sT, milkC, stone, warm;
const int NB = ${NB}; const float K = ${(1 / Math.tan(57 * Math.PI / 180)).toFixed(6)}; const vec3 LD = vec3(-.4915, .7884, -.3696);
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
vec4 D(int b, int k){ return texelFetch(uX, ivec2(k, b), 0); }
vec3 nOut; int fOut;
/** Where a ray goes into crystal b (or -1). */
float into(int b, vec3 ro, vec3 rd, float far){ vec4 c = D(b, 0); vec3 o = ro - c.xyz; float h = dot(o, rd), e = dot(o, o) - h * h; if (e > c.w * c.w) return -1.; float s = sqrt(c.w * c.w - e); if (s - h < 0. || -h - s > far) return -1.;
  float a = -1e9, z = 1e9; vec3 n = vec3(0.); int f = 0; for (int k = 0; k < 18; k++) { vec4 p = D(b, 2 + k); if (p.w > 50.) continue; float v = dot(p.xyz, rd), w = p.w - dot(p.xyz, o); if (v < -1e-6) { float t = w / v; if (t > a) { a = t; n = p.xyz; f = k; } } else if (v > 1e-6) z = min(z, w / v); else if (w < 0.) return -1.; if (a > z) return -1.; }
  if (a < 1e-4 || a > far) return -1.; nOut = n; fOut = f; return a; }
/** Where a ray inside crystal b comes out. */
float outOf(int b, vec3 ro, vec3 rd){ vec4 c = D(b, 0); vec3 o = ro - c.xyz; float z = 1e9; for (int k = 0; k < 18; k++) { vec4 p = D(b, 2 + k); if (p.w > 50.) continue; float v = dot(p.xyz, rd); if (v > 1e-6) { float t = (p.w - dot(p.xyz, o)) / v; if (t < z) { z = t; nOut = p.xyz; fOut = k; } } } return max(z, 0.); }
int who; vec3 nHit; int fHit;
float trace(vec3 ro, vec3 rd, float far, int not_){ float t = far; who = -1; for (int b = 0; b < NB; b++) { if (b == not_) continue; float a = into(b, ro, rd, t); if (a > 0.) { t = a; who = b; nHit = nOut; fHit = fOut; } } if (rd.y < 0.) { float g = -ro.y / rd.y; if (g > 1e-4 && g < t) { t = g; who = -2; nHit = vec3(0,1,0); } } return t; }
float shade(vec3 p, vec3 l, int not_){ for (int b = 0; b < NB; b++) { if (b == not_) continue; if (into(b, p, l, 9.) > 0.) return 0.; } return 1.; }
float box(vec3 d, vec3 c, float a, float b){ vec3 x = normalize(cross(c, vec3(.1,1.,.2))), y = cross(x, c); float f = dot(d, c); if (f <= 0.) return 0.; vec2 p = vec2(dot(d, x), dot(d, y)) / f; return smoothstep(a, a * .75, abs(p.x)) * smoothstep(b, b * .75, abs(p.y)); }
/** The cave round it: dark, with a few openings the daylight comes in by. */
vec3 env(vec3 d){ vec3 c = mix(vec3(.05,.045,.07), vec3(.20,.19,.28), smoothstep(-.2, 1., d.y)); c += vec3(1.,.93,.80) * 3.4 * box(d, LD, .34, .5); c += vec3(.78,.84,1.) * 1.7 * box(d, normalize(vec3(.75,.6,.15)), .22, .55); c += vec3(1.,.86,.70) * 1.3 * box(d, normalize(vec3(.1,.55,.85)), .5, .16); c += vec3(.6,.62,.9) * .9 * box(d, normalize(vec3(-.8,.3,.5)), .3, .5); return c; }
vec3 sig(int b, vec3 p){ vec4 c = D(b, 0), u = D(b, 1); float s = texelFetch(uI, ivec2(0, b), 0).x, r = texelFetch(uI, ivec2(0, b), 0).y, k = texelFetch(uI, ivec2(0, b), 0).z; vec3 o = p - c.xyz; float a = dot(o, u.xyz), h = a / u.w + .5; float sc = .30 / max(r, .06); vec3 e;
  if (skin > .5) { float d = length(o - u.xyz * a) / r; float g = smoothstep(.72, .84, d + .10 * (vn(vec3(p * 5. + s)) - .5)); e = mix(sR, vec3(2.3, .20, 1.15), g) * mix(1., 1.25, h); }
  else e = mix(sR, sT, smoothstep(.12, .80, h + .22 * (vn(p * 3. + s) - .5)));
  if (k > 1.5) e = vec3(.12, 1.0, 2.6); return e * min(sc, 2.6) * (k > .5 && k < 1.5 ? .8 : 1.); }
float dens(int b, vec3 p){ vec4 c = D(b, 0), u = D(b, 1); float s = texelFetch(uI, ivec2(0, b), 0).x; vec3 o = p - c.xyz; float h = dot(o, u.xyz) / u.w + .5; vec3 w = p + s; float veil = smoothstep(.035, .0, abs(fbm(w * vec3(2.6, 1.3, 2.6)) - .47)) * smoothstep(.45, .65, vn(w * 2.3)); float root = 1. - smoothstep(.0, .5, h); float r = texelFetch(uI, ivec2(0, b), 0).y; return (milk * (.13 + 1.3 * root * root * (sheen > .5 || skin > .5 ? .3 : 1.) + .45 * smoothstep(.45, .8, fbm(w * 2.2 / max(r * 2.2, .3)))) + veil * 1.3) * min(.32 / max(r, .06), 2.6); }
/** What a hit looks like from far off: for what is seen in or through another crystal. */
vec3 plain(int b, vec3 p, vec3 rd, vec3 n){ if (b < 0) return stone * (.35 + .5 * shade(p + n * .01, LD, -1)); vec3 a = exp(-sig(b, p - n * .1) * .55); float nl = max(dot(n, LD), 0.); return a * (.30 + .75 * nl) + env(reflect(rd, n)) * (.05 + .6 * pow(1. - max(dot(-rd, n), 0.), 5.)); }
vec3 outside(vec3 p, vec3 d, int b){ float t = trace(p, d, 7., b); if (who == -1) return env(d); int w = who; vec3 n = nHit; return plain(w, p + d * t, d, n); }
vec3 tint(vec3 n, vec3 u, vec3 p, float s, int f, float r){ if (f < 6 || sheen > .5) { float a = dot(p, u); n += u * (vn(vec3(a * 26. / max(r, .1) * .3 + s, s, float(f))) - .5) * ribs * 2.2 + u * (vn(vec3(a * 90. + s, s, float(f) + 9.)) - .5) * ribs; vec3 c = normalize(cross(n, u)); if (skin > .5 || sheen > .5) n += c * (vn(vec3(dot(p, c) * 34. / max(r, .1) * .3 + s, float(f), 3.)) - .5) * ribs * 5.; } return normalize(n + (vec3(vn(p*17.+s), vn(p*17.+s+9.), vn(p*17.+s+19.)) - .5) * .02); }
vec3 look(vec2 s, float jit){
  float y0 = 9.; vec3 rd = normalize(vec3(0., -1., -K)), ro = vec3(s.x, y0, s.y + y0 * K); float t = trace(ro, rd, 50., -1); int b = who; vec3 n0 = nHit; int f = fHit;
  if (uMode == 1) return vec3(b >= 0 ? 1. : 0.);
  if (uMode == 2) { if (b >= 0) return vec3(1.); vec3 g = vec3(s.x, .002, s.y); float o = 0.; for (int i = 0; i < 10; i++) { float a = 6.283 * (float(i) + jit) / 10., e = mix(.25, .92, fract(float(i) * .618 + jit)); vec3 d = vec3(cos(a) * sqrt(1. - e * e), e, sin(a) * sqrt(1. - e * e)); float h = trace(g, d, 3., -1); if (who >= 0) o += 1. - .6 * h / 3.; } return vec3(clamp(max(o / 10. * 1.1, .74 * (1. - shade(g, normalize(vec3(-.42, .85, -.24) + .10 * (vec3(jit, fract(jit * 7.), fract(jit * 13.)) - .5)), -1))), 0., 1.)); }
  if (b < 0) return stone * .3;
  vec4 u = D(b, 1), cc = D(b, 0); vec3 I = texelFetch(uI, ivec2(0, b), 0).xyz; vec3 p = ro + rd * t; vec3 n = tint(n0, u.xyz, p, I.x, f, I.y);
  // how near the edge of its face it is: a worn edge catches the light
  float ed = 9.; vec3 ne = n0; for (int k = 0; k < 18; k++) { if (k == f) continue; vec4 P = D(b, 2 + k); if (P.w > 50.) continue; float m = dot(P.xyz, n0); if (m > .999) continue; float d = (P.w - dot(P.xyz, p - cc.xyz)) / sqrt(1. - m * m); if (d < ed) { ed = d; ne = P.xyz; } }
  float bev = .012 + .02 * I.y, eb = 1. - smoothstep(bev * .4, bev, ed); vec3 nb = normalize(n0 + ne);
  vec3 ri = refract(rd, n, 1. / ior), a = p - n0 * 1e-3, tr = vec3(1.), acc = vec3(0.), glow = vec3(0.); bool isl = uMode == 3; vec3 hotp = cc.xyz - u.xyz * u.w * .18;
  for (int i = 0; i < 5; i++) {
    float len = outOf(b, a, ri); vec3 m = nOut; float st = len / 6.;
    for (int k = 0; k < 6; k++) { vec3 x = a + ri * (float(k) + fract(jit + float(k) * .37 + float(i) * .71)) * st; vec3 sg = sig(b, x); float dn = dens(b, x); float al = 1. - exp(-dn * st);
      if (isl) { float r2 = dot(x - hotp, x - hotp) / (I.y * I.y * 5. + .02 + u.w * u.w * .06); glow += tr * (1. - exp(-(dn + .7) * st)) * exp(-sg * .22) * warm * 1.7 / (1. + 3. * r2); }
      else { float lo = outOf(b, x, LD); vec3 li = exp(-sg * lo) * (1.55 * shade(x + LD * lo, LD, b)) + vec3(.36, .36, .44) * exp(-sg * .25); acc += tr * al * milkC * li; }
      tr *= (1. - al) * exp(-sg * st); }
    vec3 x = a + ri * len, rf = refract(ri, -m, ior); float cs = max(dot(ri, m), 0.);
    if (dot(rf, rf) < .01) { ri = reflect(ri, -m); a = x - m * 1e-3; continue; }
    float F = .046 + .954 * pow(1. - sqrt(max(0., 1. - ior * ior * (1. - cs * cs))), 5.); if (!isl) acc += tr * (1. - F) * outside(x + m * 1e-3, rf, b); tr *= F; ri = reflect(ri, -m); a = x - m * 1e-3; if (max(tr.r, max(tr.g, tr.b)) < .03) break;
  }
  if (isl) return glow + warm * eb * .55 * exp(-sig(b, p) * .1);
  float ao = 1.; { float o = 0.; for (int i = 0; i < 5; i++) { float an = 6.283 * (float(i) + jit) / 5.; vec3 t1 = normalize(cross(n0, vec3(.3, .2, .9))), t2 = cross(n0, t1), d = normalize(n0 * .7 + t1 * cos(an) * .7 + t2 * sin(an) * .7); float h = trace(p + n0 * .004, d, 1.2, b); if (who != -1) o += 1. - h / 1.2; } ao = 1. - .75 * o / 5.; }
  float F = .046 + .954 * pow(1. - max(dot(-rd, n), 0.), 5.); vec3 c = acc * (1. - F) * mix(.5, 1., ao);
  c += outside(p + n0 * 2e-3, reflect(rd, n), b) * F * (1.4) * mix(.4, 1., ao); float sh = shade(p + n0 * 2e-3, LD, b), nl = max(dot(n, LD), 0.); c += exp(-sig(b, p - n0 * .06) * .35) * milkC * nl * sh * .16;
  if (sheen > .5) { vec3 h = normalize(LD - rd); float th = dot(h, u.xyz); c += vec3(1., .96, .88) * pow(max(1. - th * th, 0.), 26.) * .34 * sh; }
  vec3 h = normalize(LD - rd); c += vec3(1., .96, .9) * pow(max(dot(n, h), 0.), 260.) * 1.6 * sh; c = mix(c, c * .75 + (env(reflect(rd, nb)) * .30 + .20 * exp(-sig(b, p) * .12)) * mix(.35, 1., ao), eb * .85);
  c *= mix(.42, 1., smoothstep(-.02, .5, p.y)); return c;
}
void main(){ vec3 c = vec3(0.); const int M = ${SS};
  for (int j = 0; j < M; j++) for (int i = 0; i < M; i++) { vec2 s = (q - .5) * uSize + (vec2(float(i), float(j)) + .5) / float(M) * uPx - .5 * uPx; s.y = -s.y; s.y -= ${LOW.toFixed(3)}; c += look(s, h1(vec3(gl_FragCoord.xy, float(i * 7 + j)))); }
  c /= float(M * M); if (uMode == 0 || uMode == 3) c = pow(c / (1. + c * .28), vec3(1. / 1.45)); outC = vec4(clamp(c, 0., 1.), 1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), n = 6, w = config.w, h = config.h; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask', 'shade', 'light'].forEach((name, k) => { // (a bit of the picture at a time, so that no one draw takes long)
    mat.uniforms.uMode.value = k; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { r.setScissor(Math.floor(i * w / n), Math.floor(j * h / n), Math.ceil(w / n) + 1, Math.ceil(h / n) + 1); r.render(L.getScene(), cam); r.getContext().finish(); }
    L.extra[name] = r.domElement.toDataURL('image/png');
  });
  quad.visible = false; r.setScissorTest(false);
}

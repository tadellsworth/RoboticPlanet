// What stands on The Salt Mirror (IDEAS.md), seen as the terrain is (straight down for the ground, heights shifted up the
// screen by cot 57 degrees). Ray marched, so what stands at the water's edge can be seen in it as well.
//   ?v=a Sky Mirror   ?v=b White Crust   ?v=c Rose Brine
//   ?c=cactus&n=1..4  giant cacti, 3 x 4 tiles of picture
//   ?c=rock&n=1..4    an outcrop, 4 x 4 tiles
//   ?c=hole&n=1..3    the broken plates round a hole in the crust, 4 x 4 tiles (r= how wide the hole is)
//   ?c=bits&n=1..3    salt lumps on the crust, 2 x 2 tiles
// Passes: col, mask, shade (its shadow and contact on the ground), mirror (what still water in front of it shows), mirmask.
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', C = Q.get('c') || 'cactus', NO = +(Q.get('n') || 1), PPT = +(Q.get('ppt') || 128), RAD = +(Q.get('r') || 0.95), K = 1 / Math.tan(57 * Math.PI / 180);
const [TW, TH, LOW] = { cactus: [3, 4.8, 0.1], rock: [4, 4.2, 0.25], hole: [4, 4, 0], bits: [2, 2, 0.1] }[C];
export const config = { pad: false, lights: false, w: Math.round(TW * PPT), h: Math.round(TH * PPT) };
const LOOK = {
  a: { rock: [0.56, 0.42, 0.27], dark: [0.30, 0.20, 0.13], flesh: [0.20, 0.33, 0.17], spine: [0.93, 0.80, 0.52], salt: [0.95, 0.97, 1.0], side: [0.62, 0.72, 0.80], sky: [0.55, 0.76, 0.95] },
  b: { rock: [0.36, 0.24, 0.19], dark: [0.17, 0.11, 0.09], flesh: [0.17, 0.30, 0.22], spine: [0.95, 0.88, 0.72], salt: [1.0, 0.99, 0.96], side: [0.70, 0.76, 0.84], sky: [0.62, 0.78, 0.95] },
  c: { rock: [0.47, 0.37, 0.29], dark: [0.25, 0.17, 0.14], flesh: [0.30, 0.31, 0.17], spine: [0.98, 0.84, 0.62], salt: [1.0, 0.95, 0.92], side: [0.86, 0.60, 0.58], sky: [0.90, 0.66, 0.62] },
}[V];
export default async function (L) {
  const THREE = L.THREE; L.seed(7700 + C.length * 31 + NO * 17); const R = (a, b) => a + (b - a) * L.rnd(), blocks = [], caps = [];
  const block = (x, y, z, h, yaw, pitch, roll, cuts = 5, kind = 0) => {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).elements, P = [], add = (a, b, c, d) => { const l = Math.hypot(a, b, c); P.push(new THREE.Vector4((e[0] * a + e[4] * b + e[8] * c) / l, (e[1] * a + e[5] * b + e[9] * c) / l, (e[2] * a + e[6] * b + e[10] * c) / l, d / l)); }, j = () => R(-0.16, 0.16);
    add(1, j(), j(), h[0]); add(-1, j(), j(), h[0]); add(j() * 0.4, 1, j() * 0.4, h[1]); add(j() * 0.4, -1, j() * 0.4, h[1]); add(j(), j(), 1, h[2]); add(j(), j(), -1, h[2]);
    for (let k = 0; k < cuts; k++) { const a = (k + R(0.1, 0.9)) / cuts * 6.283, c = Math.cos(a), s = Math.sin(a); add(c, R(-0.3, 0.4), s, (Math.abs(c) * h[0] + Math.abs(s) * h[2]) * R(0.72, 0.92)); }
    while (P.length < 11) P.push(new THREE.Vector4(0, 1, 0, 50));
    blocks.push({ c: new THREE.Vector4(x, y, z, Math.hypot(...h) * 1.02 + 0.05), P, s: R(0, 50) });
  };
  const cap = (a, b, r) => caps.push({ a: new THREE.Vector4(...a, r), b: new THREE.Vector4(...b, R(0, 6.28)) });
  const cactus = (x, z, h, r, arms, lean = 0) => { const lx = x + lean, top = [lx, h - r, z]; cap([x, -0.1, z], top, r);
    for (let k = 0; k < arms; k++) { const w = k * 2.3 + NO * 1.1 + R(-0.4, 0.4), y = h * R(0.34, 0.62), d = r * R(2.0, 2.7), ax = x + (lx - x) * y / h, ex = ax + Math.cos(w) * d, ez = z + Math.sin(w) * d * 0.9, up = Math.min(h * R(0.72, 1.0), y + h * R(0.25, 0.5)); cap([ax, y, z], [ex, y + r * 0.55, ez], r * 0.62); cap([ex, y + r * 0.55, ez], [ex + R(-0.04, 0.04), up, ez], r * 0.72); } };
  if (C === 'cactus') { const T = { 1: [[0, 0, 2.5, 0.20, 3], [0.62, 0.28, 1.35, 0.16, 1], [-0.55, 0.36, 0.8, 0.17, 0]], 2: [[-0.25, -0.1, 2.1, 0.19, 2], [0.5, 0.15, 1.75, 0.18, 2]], 3: [[0.1, 0, 2.9, 0.21, 4]], 4: [[-0.5, 0, 1.2, 0.17, 0], [0.1, -0.2, 1.6, 0.18, 1], [0.65, 0.15, 0.95, 0.18, 0], [-0.1, 0.42, 0.6, 0.18, 0]] }[NO]; for (const t of T) cactus(...t, R(-0.08, 0.08)); for (let k = 0; k < 5; k++) { const s = R(0.09, 0.2), a = k * 1.3 + NO; block(Math.cos(a) * R(0.35, 0.95), s * 0.4, Math.sin(a) * R(0.25, 0.6), [s, s * R(0.5, 0.8), s * R(0.7, 1)], R(0, 6), R(-0.4, 0.4), R(-0.4, 0.4)); } }
  else if (C === 'rock') { for (let k = 0; k < 8; k++) { const a = k * 2.4 + NO * 1.7, d = k ? 0.85 * Math.sqrt((k + 0.3) / 8) : 0, s = R(0.42, 0.72) * (1.15 - 0.45 * d); block(Math.cos(a) * d * 1.15, s * R(0.25, 0.6), Math.sin(a) * d * 0.8, [s * R(1, 1.35), s * R(0.55, 0.95), s * R(0.75, 1.1)], R(0, 6.3), R(-0.25, 0.25), R(-0.3, 0.3), 5); } for (let k = 0; k < 7; k++) { const s = R(0.08, 0.2), a = k * 0.95 + NO; block(Math.cos(a) * R(1.1, 1.5), s * 0.4, Math.sin(a) * R(0.8, 1.1), [s, s * R(0.5, 0.8), s * R(0.7, 1)], R(0, 6), R(-0.5, 0.5), R(-0.5, 0.5)); } if (NO % 2) cactus(0.75, 0.55, 1.05, 0.13, 1); }
  else if (C === 'hole') { // (thin jagged plates that have dropped at their inner edge, no two alike; a few float loose)
    const shard = (x, y, z, rx, rz, yaw, tip, th) => { const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(R(-0.10, 0.10), yaw, tip, 'YXZ')).elements, P = [], add = (a, b, c, d) => { const l = Math.hypot(a, b, c); P.push(new THREE.Vector4((e[0] * a + e[4] * b + e[8] * c) / l, (e[1] * a + e[5] * b + e[9] * c) / l, (e[2] * a + e[6] * b + e[10] * c) / l, d / l)); }; add(0, 1, 0, th); add(0, -1, 0, th); const m = 4 + Math.floor(L.rnd() * 3), a0 = R(0, 6.283); for (let k = 0; k < m; k++) { const a = a0 + (k + R(-0.26, 0.26)) / m * 6.283, c = Math.cos(a), q = Math.sin(a); add(c, R(-0.25, 0.25), q, Math.hypot(c * rx, q * rz) * R(0.62, 0.98)); } while (P.length < 11) P.push(new THREE.Vector4(0, 1, 0, 50)); blocks.push({ c: new THREE.Vector4(x, y, z, Math.max(rx, rz) * 1.6 + 0.05), P, s: R(0, 50) }); };
    const n = Math.round(8 + RAD * 5), off = R(0, 6.283); for (let k = 0; k < n; k++) { const a = off + (k + R(-0.32, 0.32)) / n * 6.283, big = R(0, 1) < 0.35 ? R(1.15, 1.6) : R(0.6, 1.05), w = RAD * 3.4 / n * big, l = R(0.17, 0.30) * (0.6 + 0.5 * RAD) * big, t = L.rnd() < 0.72 ? R(0.14, 0.55) : R(-0.5, -0.15), d = RAD * R(0.90, 1.12) - l * 0.2; shard(Math.cos(a) * d, t > 0 ? -l * 0.45 * Math.sin(t) + 0.01 + 0.012 * (k % 3) : 0.06, Math.sin(a) * d, l, w, -a + R(-0.4, 0.4), -t, R(0.022, 0.04)); }
    for (let k = 0; k < 4; k++) { const a = off + k * 1.7 + R(-0.4, 0.4), d = RAD * R(0.2, 0.55), q = R(0.08, 0.2) * (0.6 + 0.5 * RAD); shard(Math.cos(a) * d, -0.075, Math.sin(a) * d, q, q * R(0.5, 0.9), R(0, 6), R(-0.1, 0.1), 0.028); }
    for (let k = 0; k < 12; k++) { const a = k * 0.53 + NO * 2, q = R(0.025, 0.07), d = RAD * R(1.10, 1.5); shard(Math.cos(a) * d, q * 0.35, Math.sin(a) * d, q, q * 0.8, R(0, 6), 0.3, q * 0.4); } }
  else for (let k = 0; k < 6; k++) { const s = R(0.05, 0.14), a = k * 2.4 + NO; block(Math.cos(a) * R(0.1, 0.6), s * 0.4, Math.sin(a) * R(0.1, 0.5), [s, s * R(0.5, 0.9), s * R(0.7, 1)], R(0, 6), R(-0.4, 0.4), R(-0.4, 0.4)); }
  const NB = blocks.length, NC = Math.max(1, caps.length); if (!caps.length) cap([0, -50, 0], [0, -51, 0], 0.1);
  const v = (a) => new THREE.Vector3(...a), U = { uB: { value: blocks.map((b) => b.c) }, uP: { value: blocks.flatMap((b) => b.P) }, uS: { value: blocks.map((b) => b.s) }, uA: { value: caps.map((c) => c.a) }, uE: { value: caps.map((c) => c.b) }, uMode: { value: 0 }, uSize: { value: new THREE.Vector2(TW, TH) } }; for (const k in LOOK) U[k] = { value: v(LOOK[k]) };
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: U, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', fragmentShader: `
precision highp float; varying vec2 q; uniform vec4 uB[${NB}], uP[${NB * 11}], uA[${NC}], uE[${NC}]; uniform float uS[${NB}]; uniform int uMode; uniform vec2 uSize; uniform vec3 rock, dark, flesh, spine, salt, side, sky;
const float K = ${K.toFixed(6)}; const bool PLATE = ${C === 'hole'}, LUMP = ${C === 'bits'};
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
int near = 0; float rib = 0.; // (near: the block, or 100 + the piece of cactus; rib: 1 on a rib's crest, 0 between two)
float one(int b, vec3 p){ vec3 r = p - uB[b].xyz; float o = length(r) - uB[b].w; if (o > .25) return o; float d = -9., k = PLATE ? .010 : .045; for (int i = 0; i < 11; i++) { vec4 P = uP[b * 11 + i]; float e = dot(P.xyz, r) - P.w, h = max(k - abs(d - e), 0.) / k; d = max(d, e) + h * h * k * .25; } return d; }
float capd(int c, vec3 p, out float rb){ vec3 a = uA[c].xyz, b = uE[c].xyz, ba = b - a, pa = p - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.), r = uA[c].w; vec3 d = pa - ba * h; float l = length(d); rb = .5; if (l > r + .2) return l - r;
  vec3 w = normalize(ba), s = normalize(cross(w, abs(w.y) > .9 ? vec3(1,0,0) : vec3(0,1,0))), t = cross(w, s); float an = atan(dot(d, t), dot(d, s)); rb = .5 + .5 * cos(an * 11. + uE[c].w); float cr = 1. - smoothstep(.0, .9, length(pa - ba) / r - .35) * 0.; return l - r * (.90 + .13 * rb) * (1. + .05 * sin(dot(pa, w) * 9. + uE[c].w)); }
float shape(vec3 p){ float d = 9., rb; for (int b = 0; b < ${NB}; b++) { float e = one(b, p); if (e < d) { d = e; near = b; } } for (int c = 0; c < ${NC}; c++) { float e = capd(c, p, rb); float k = .05, h = near >= 100 ? max(k - abs(d - e), 0.) / k : 0.; if (e < d) { rib = rb; near = 100 + c; } d = min(d, e) - h * h * k * .25; } return d; }
float map(vec3 p){ float d = shape(p); if (d < .12 && near < 100) { vec3 w = p + uS[near]; d += PLATE ? .010 * (vn(w * 14.) - .5) + .008 * (vn(w * 31.) - .5) : .07 * (fbm(w * 3.4) - .5) + .035 * (abs(fract(w.y * 5.5 + vn(w * 2.) * .8) - .5) - .25); } return d; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
float shadow(vec3 p, vec3 l){ float t = .03, r = 1.; for (int i = 0; i < 40; i++) { float d = shape(p + l * t); r = min(r, 9. * d / t); t += clamp(d, .02, .2); if (r < .01 || t > 4.5) break; } return clamp(r, 0., 1.); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 6; i++) { float h = .06 * float(i); a += k * (h - shape(p + n * h)); k *= .72; } return clamp(1. - 1.7 * a, 0., 1.); }
vec3 paint(vec3 p, vec3 rd){ int who = near; float rb = rib; vec3 n = nrm(p, .004), ng = nrm(p, .02), L = normalize(vec3(-.52, .74, -.30)); float sh = shadow(p + ng * .02, L), ao = occ(p, ng), nl = max(dot(n, L), 0.); vec3 c; float gl = .05;
  if (who >= 100) { c = flesh * (.55 + .75 * rb) * (.8 + .4 * vn(p * 9.)); float sp = smoothstep(.72, .98, rb) * smoothstep(.35, .7, vn(p * vec3(6., 26., 6.) + 3.)); c = mix(c, spine, sp * .75); c = mix(c, spine * .9, .35 * pow(1. - abs(dot(n, rd)), 2.)); c = mix(c, vec3(.36, .26, .17), .7 * smoothstep(.55, .05, p.y) * smoothstep(.35, .7, vn(p * 5.))); }
  else { vec3 w = p + uS[who];
    if (PLATE || LUMP) { float up = smoothstep(.35, .8, ng.y); vec3 lay = mix(side, salt * .92, smoothstep(.3, .7, fract(p.y * 26. + vn(w * 6.)))); c = mix(lay * .82, salt * .93, up) * (.82 + .16 * vn(w * 30.) + .14 * fbm(w * 5.)); c = mix(c, side, .35 * up * smoothstep(.5, .75, fbm(w * 3.5 + 4.))); c = mix(c, side * .8, .35 * smoothstep(.0, -.10, p.y)); c *= .66; }
    else { float s1 = fbm(w * 2.2), st = smoothstep(.35, .65, vn(vec3(w.y * 11., w.x * .6, w.z * .6))); c = mix(rock, dark, .55 * s1 + .35 * st); c = mix(c, rock * 1.5, .4 * smoothstep(.55, .75, vn(w * 7.))); float wh = smoothstep(.30, .02, p.y + (vn(w * 6.) - .5) * .25); c = mix(c, salt, .88 * wh); c = mix(c, salt, .35 * smoothstep(.75, .95, ng.y) * smoothstep(.55, .7, fbm(w * 4. + 9.))); } }
  vec3 li = vec3(1.42, 1.34, 1.20) * nl * sh + mix(vec3(.24, .23, .24), sky * .62, .5 + .5 * n.y) * ao + vec3(.16) * ao * max(-n.y * .5 + .5, 0.); c *= li; return c; }
bool march(vec3 ro, vec3 rd, float end, out vec3 p){ float t = 0.; for (int i = 0; i < 150; i++) { p = ro + rd * t; float d = map(p); if (d < .0015) return true; t += d * .75; if (t > end) break; } return false; }
void main(){ vec2 s = (q - .5) * uSize; s.y = -s.y; s.y -= ${LOW.toFixed(3)}; float y0 = 3.4; vec3 rd = normalize(vec3(0., -1., -K)), ro = vec3(s.x, y0, s.y + y0 * K), p;
  if (uMode >= 3) { vec3 g = vec3(s.x, .0, s.y), up = vec3(rd.x, -rd.y, rd.z); bool h = march(g + up * .01, up, 4.6, p); if (h && p.y < 0.02) h = false; gl_FragColor = uMode == 4 ? vec4(vec3(h ? 1. : 0.), 1.) : vec4(h ? pow(clamp(paint(p, up), 0., 1.), vec3(1. / 1.5)) : sky, 1.); return; }
  bool hit = march(ro, rd, (y0 + ${C === 'hole' ? '.14' : '.0'}) / -rd.y, p);
  if (uMode == 1) { gl_FragColor = vec4(vec3(hit ? 1. : 0.), 1.); return; }
  if (uMode == 2) { vec3 g = vec3(s.x, .002, s.y); float a = 1. - shadow(g, normalize(vec3(-.52, .74, -.30))), c = 1. - occ(g, vec3(0,1,0)); gl_FragColor = vec4(vec3(hit ? 1. : clamp(max(a * .8, c), 0., 1.)), 1.); return; }
  gl_FragColor = vec4(hit ? pow(clamp(paint(p, rd), 0., 1.), vec3(1. / 1.5)) : rock, 1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), n = 6, W = TW * PPT, H = TH * PPT; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask', 'shade', ...(C === 'cactus' || C === 'rock' ? ['mirror', 'mirmask'] : [])].forEach((name, k) => { U.uMode.value = k; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { r.setScissor(Math.floor(i * W / n), Math.floor(j * H / n), Math.ceil(W / n) + 1, Math.ceil(H / n) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

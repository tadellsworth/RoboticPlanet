// WADING BIRDS of The Salt Mirror. They stand in the inch of water and fly up when a robot comes near, even a hidden one.
// Three looks for the owner to choose from; a is the pick, and in the game (js/salt-life-ui.js, tools/render_salt_life.sh):
//   ?v=a  Salt Flamingo   close to Earth: rose and coral, a long neck, a bent bill it feeds with upside down
//   ?v=b  Copper Avocet   white and black with a copper head and neck, a thin bill that turns up, blue legs
//   ?v=c  Mirror Crane    Ithaca's own: feathers like small mirrors that show the sky, a fan of clear violet quills, a sickle bill
//   ?pose=up|feed|rest    head up, feeding, or asleep on one leg       ?px=768  the picture's width (8 x 8 units; the water is 7.2 units down)
//   ?mir=1                what the water shows of it (the water is .8 units down)
//   ?do=...&f=...         look a, moving, a picture at a time: look 0..6 (its head from one side to the other, 3 straight on), down 1..8 (to feed),
//                         feed 0..7, walk 0..11, wade 0..11 (feeding as it goes), rest 1..7 (to sleep), turn 0..3 (to face us); and, 10.8 units
//                         across with its body in the middle, take 0..15 (running up into the air), land 0..11, fly 0..7 (?dir=-4..4: the way it goes on the
//                         screen, in 16ths of a turn down from the right) and shade 0..7 (straight down, going right)
// One distance field, ray marched, seen from its right side and a little above, facing right. Passes: col, mask.
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 768), POSE = Q.get('pose') || 'up', SS = +(Q.get('ss') || 2), MIR = Q.get('mir') === '1';
export const config = { pad: false, lights: false, w: PX, h: PX };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** n points along a smooth line through P. */
function line(P, n) { const o = [], m = P.length - 1; for (let k = 0; k <= n; k++) { const u = k / n * m, i = Math.min(m - 1, Math.floor(u)), t = u - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(m, i + 2)]; o.push(b.map((v, j) => .5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t * t * t))); } return o; }
const LOOK = {
  a: { hip: 3.05, body: [-.10, 3.62], neck: { up: [[.95, 3.72, 0], [1.62, 3.80, .02], [1.92, 4.30, .04], [1.62, 4.92, .02], [1.34, 5.50, 0], [1.52, 6.08, .02], [1.98, 6.20, .04]], feed: [[.95, 3.60, 0], [1.72, 3.72, .03], [2.20, 3.14, .10], [2.20, 2.28, .16], [2.00, 1.46, .20], [2.02, .86, .22], [2.34, .54, .24]], rest: [[.95, 3.72, 0], [1.60, 3.98, .05], [1.56, 4.58, .16], [1.00, 4.72, .30], [.50, 4.52, .40], [.10, 4.36, .44], [-.10, 4.34, .44]] },
    r: [.40, .165], head: .27, bill: [[.16, .02], [.44, .02], [.70, -.12], [.80, -.42]], br: [.17, .16, .13, .035], leg: [.085, .062], k: 1 },
  b: { hip: 2.55, body: [-.10, 3.15], neck: { up: [[.98, 3.35, 0], [1.42, 3.62, .01], [1.52, 4.10, .02], [1.42, 4.58, .02], [1.56, 4.98, .02], [1.90, 5.06, .03]], feed: [[.98, 3.10, 0], [1.56, 2.92, .04], [1.88, 2.36, .08], [1.90, 1.78, .12], [2.00, 1.28, .15], [2.26, 1.00, .17]], rest: [[.98, 3.35, 0], [1.46, 3.66, .06], [1.30, 4.14, .18], [.78, 4.16, .32], [.36, 3.98, .40], [.12, 3.92, .42]] },
    r: [.44, .20], head: .29, bill: [[.20, -.02], [.72, -.09], [1.24, -.06], [1.74, .12]], br: [.075, .058, .040, .014], leg: [.075, .055], k: .92 },
  c: { hip: 3.10, body: [-.10, 3.70], neck: { up: [[.95, 3.85, 0], [1.46, 4.12, .02], [1.56, 4.72, .03], [1.34, 5.30, .02], [1.40, 5.90, .02], [1.80, 6.10, .03]], feed: [[.95, 3.62, 0], [1.70, 3.56, .03], [2.10, 2.92, .10], [2.10, 2.16, .16], [2.02, 1.52, .20], [2.26, 1.14, .22]], rest: [[.95, 3.85, 0], [1.52, 4.16, .06], [1.42, 4.72, .18], [.88, 4.80, .32], [.42, 4.62, .42], [.10, 4.54, .44]] },
    r: [.42, .15], head: .25, bill: [[.18, 0], [.68, .02], [1.16, -.16], [1.52, -.56]], br: [.10, .080, .054, .014], leg: [.080, .055], k: 1 },
}[V];
/** What it does, picture f: the neck's points, the head's pitch and turn, each foot (from its hip), the wings if they are open, and how it is seen. */
function act(what, f) {
  const N = LOOK.neck, ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, sm = (a, b, t) => ease((t - a) / (b - a)), T = 6.28318;
  const lerp = (A, B, t) => A.map((p, i) => mix(p, B[i], t)), way = (A, M, B, t) => A.map((p, i) => p.map((v, j) => { const m = 2 * M[i][j] - .5 * (v + B[i][j]); return v * (1 - t) ** 2 + 2 * m * t * (1 - t) + B[i][j] * t * t; })); // (from A to B, by M)
  const P = { neck: N.up, tip: V === 'b' ? -.05 : -.12, yaw: .02, flip: 1, foot: [[.40, .02], [-.20, .02]], hip: [.34, -.26], dy: 0, wing: null, el: .40, ty: -.22, bt: .20, w: 8, mid: 0 };
  const ahead = [[.95, 3.66, 0], [1.66, 3.80, 0], [2.32, 3.92, .02], [2.95, 3.80, .04], [3.42, 3.42, .06], [3.66, 2.90, .08], [3.68, 2.45, .10]], over = [[.95, 3.72, 0], [1.62, 3.95, .03], [1.80, 4.55, .10], [1.45, 5.10, .22], [.95, 5.35, .35], [.50, 5.22, .45], [.14, 4.96, .48]];
  const out = [[.95, 3.70, 0], [1.72, 3.86, 0], [2.46, 3.90, 0], [3.12, 3.84, 0], [3.66, 3.78, 0], [4.10, 3.78, 0], [4.42, 3.80, 0]], up2 = [[.95, 3.70, 0], [1.68, 3.84, 0], [2.24, 4.18, 0], [2.60, 4.70, 0], [2.86, 5.18, 0], [3.18, 5.48, 0], [3.52, 5.52, 0]];
  const sweep = (A, x, y, z) => A.map((p, i) => add(p, [x, y, z], (i / 6) ** 1.6)); // (the head goes, and the neck with it)
  // A step: on the ground the foot goes back, then it's lifted and comes forward (u: where in it, r: how far to each side of the hip).
  const step = (u, r, hi, on = .62) => { u -= Math.floor(u); if (u < on) return [r - 2 * r * u / on, .02]; const v = (u - on) / (1 - on); return [-r + 2 * r * ease(v), .02 + hi * Math.sin(Math.PI * v) ** 1.2]; };
  const flap = (ph) => ({ up: .14 + .62 * Math.cos(ph), tip: .50 * Math.sin(ph), fold: .45 * Math.max(0, -Math.sin(ph)) ** .8, tw: .16 * Math.sin(ph), open: 1 });
  if (what === 'look') { const a = (f - 3) * .42; P.yaw = .02 + a; P.neck = sweep(N.up, -.10 * (1 - Math.cos(a)), .04 * Math.abs(a), .16 * Math.sin(a)); }
  if (what === 'down') { const t = ease(f / 8); P.neck = way(N.up, ahead, N.feed, t); P.tip = -.12 - 1.98 * t; }
  if (what === 'feed' || what === 'wade') { const u = f / (what === 'feed' ? 8 : 12) * T, k = what === 'feed' ? .15 : .24; P.neck = sweep(N.feed, .12 * (Math.cos(u) - 1), .03 * Math.sin(2 * u), k * Math.sin(u)); P.tip = -2.10 + .09 * Math.sin(u + .6); P.yaw = .02 + .35 * Math.sin(u); }
  if (what === 'walk') { const u = f / 12 * T; P.neck = sweep(N.up, .10 * Math.sin(2 * u + .8), .05 * Math.cos(2 * u), 0); }
  if (what === 'walk' || what === 'wade') { const u = f / 12, r = .60; P.hip = [.05, .02]; P.foot = [step(u, r, .55), step(u + .5, r, .55)]; P.dy = -.06 + .035 * Math.cos(2 * u * T); }
  if (what === 'rest') { const t = ease(f / 7); P.neck = way(N.up, over, N.rest, t); P.tip = -.12 + .21 * t + .25 * Math.sin(Math.PI * t); P.yaw = .02 + 3.03 * sm(.05, .95, f / 7); P.hip = [.34 - .32 * t, -.26 + .36 * t]; P.foot = [[.06, .02], [.06 + .10 * t, .02 + 2.08 * sm(.1, 1, f / 7)]]; }
  if (what === 'turn') P.ty = [.20, .68, 1.14, 1.5708][f];
  if (what === 'take') { const t = f / 15, go = sm(.05, .70, t), away = sm(.62, 1, t), W = flap(f / 8 * T), run = f / 7.4 + .30; Object.assign(P, { w: 10.8, mid: 1, wing: { ...W, open: .45 + .55 * sm(0, .28, t), fold: Math.max(W.fold, .85 * (1 - sm(0, .3, t))) }, neck: way(N.up, up2, out, go), tip: -.12 + .10 * Math.sin(Math.PI * go), bt: .20 - .18 * go, el: .40 + .40 * sm(.25, 1, t), ty: -.22 * (1 - sm(.4, 1, t)), hip: [.04, -.04], dy: -.10 * Math.sin(Math.PI * sm(0, .35, t)) });
    const k = .55 + .30 * go; P.foot = [step(run, k, .75, .5), step(run + .5, k, .75, .5)].map((p, i) => { const e = sm(i * .10, .9 + i * .10, away); return [p[0] + (-2.95 - p[0]) * e, p[1] + (2.62 - p[1]) * e ** 1.5]; }); }
  if (what === 'land') { const t = f / 11, dn = sm(0, .42, t), up = sm(.45, 1, t), W = flap(f / 8 * T + (t > .55 ? 0 : 0)), run = (f - 5) / 6.4, on = f >= 5; Object.assign(P, { w: 10.8, mid: 1, wing: f > 10 ? null : { ...W, up: W.up + .22 * dn, open: 1 - .55 * sm(.62, .95, t), fold: Math.max(W.fold, .95 * sm(.60, .92, t)) }, neck: way(out, up2, N.up, up), tip: -.12 - .16 * Math.sin(Math.PI * dn), bt: .02 + .18 * up + .26 * Math.sin(Math.PI * sm(0, .85, t)), el: .80 - .40 * sm(0, .75, t), ty: -.22 * sm(.2, .8, t), hip: [.04 + .30 * up, -.04 - .22 * up] });
    P.foot = [0, 1].map((i) => { const a = [-2.95 + 3.65 * dn, 2.62 - 2.60 * dn ** 1.4 + (i ? .18 * (1 - up) * (on ? 0 : 1) : 0)], b = step(run + i * .5, .62 * (1 - .75 * sm(.7, 1, t)), .6 * (1 - sm(.75, 1, t)), .55), c = [.06, .02], q = on ? sm(5 / 11, 6.5 / 11, t) : 0, e = sm(.82, 1, t); return mix(mix(a, b, q), c, e); }); }
  if (what === 'fly' || what === 'shade') { const u = f / 8 * T, a = +(Q.get('dir') || 0) * Math.PI / 8; Object.assign(P, { w: 10.8, mid: 1, wing: flap(u), neck: sweep(out, 0, .05 * Math.sin(u), 0), tip: -.12, bt: .02, el: what === 'shade' ? 1.5 : .80, dy: -.10 * Math.sin(u), hip: [.02, -.02], foot: [[-2.95, 2.62 + .05 * Math.sin(u)], [-2.90, 2.55 + .05 * Math.sin(u - .4)]] }); P.ty = what === 'shade' ? 0 : Math.atan2(Math.sin(a) / Math.sin(P.el), Math.cos(a)); }
  return P;
}
export default async function (L) {
  const THREE = L.THREE, C = [], cap = (a, ra, b, rb, k, u0 = 0, u1 = 1) => C.push([a, ra, b, rb, k, u0, u1]);
  const DO = Q.get('do'), P = act(DO || '', +(Q.get('f') || 0));
  if (!DO) { P.neck = LOOK.neck[POSE]; if (POSE === 'feed') { P.tip = V === 'a' ? -2.10 : -.88; P.flip = V === 'a' ? 1 : -1; } if (POSE === 'rest') { P.tip = .09; P.yaw = 3.05; P.hip = [.02, .10]; P.foot = [[.06, .02], [.16, V === 'b' ? 1.75 : 2.10]]; } }
  // The neck (2), the head (3), the bill (4): the bill turns with the head.
  const nk = line(P.neck, 30).map((p) => add(p, [0, P.dy, 0])), m = nk.length - 1;
  for (let i = 0; i < m; i++) { const w = (t) => LOOK.r[1] + (LOOK.r[0] - LOOK.r[1]) * Math.pow(1 - t, 2.6); cap(nk[i], w(i / m), nk[i + 1], w((i + 1) / m), 2, i / m, (i + 1) / m); }
  const hd = nk[m], c = Math.cos(P.tip), s = Math.sin(P.tip), cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), hz = LOOK.head, flip = P.flip;
  const at = (x, y, z = 0) => { const u = x * c - y * s; return [hd[0] + u * cy - z * sy, hd[1] + x * s + y * c, hd[2] + u * sy + z * cy]; };
  cap(at(-.06, .02), hz, at(.20, -.02 * flip), hz * .72, 3, 0, 1);
  const B = line(LOOK.bill.map(([x, y]) => at(x, y * flip)), 7), br = (t) => { const u = t * 3, i = Math.min(2, Math.floor(u)); return LOOK.br[i] + (LOOK.br[i + 1] - LOOK.br[i]) * (u - i); };
  for (let i = 0; i < 7; i++) cap(B[i], br(i / 7), B[i + 1], br((i + 1) / 7), 4, i / 7, (i + 1) / 7);
  cap(at(.07, .075 * flip, hz * .84), .050, at(.075, .075 * flip, hz * .86), .050, 6); cap(at(.07, .075 * flip, -hz * .84), .050, at(.075, .075 * flip, -hz * .86), .050, 6);
  // The legs (5): the joint halfway down is their ankle, and points back.
  [-1, 1].forEach((z, n) => {
    const [a, b] = LOOK.leg, h = [P.hip[n], LOOK.hip + .16 + P.dy, z * .34], L1 = LOOK.hip * .564, L2 = LOOK.hip * .512, f = [P.hip[n] + P.foot[n][0], P.foot[n][1], z * .32];
    const dx = f[0] - h[0], dy = f[1] - h[1], d = Math.min(L1 + L2 - .004, Math.hypot(dx, dy)), g = Math.atan2(dy, dx) - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), kn = [h[0] + Math.cos(g) * L1, h[1] + Math.sin(g) * L1, z * .32], e = Math.atan2(f[1] - kn[1], f[0] - kn[0]); f[0] = kn[0] + Math.cos(e) * L2; f[1] = kn[1] + Math.sin(e) * L2;
    cap(h, a * 2.0, mix(h, kn, .4), a * 1.05, 5, 0, .2); cap(mix(h, kn, .4), a * 1.05, kn, a, 5, .2, .48); const q = mix(kn, f, .06), p = mix(kn, h, .06); cap(p, a * 1.42, q, a * 1.36, 5, .47, .53); cap(kn, a, f, b, 5, .52, .95);
    const lift = Math.min(1, Math.max(0, (f[1] - .04) / .5)), t = lift * (e + .35); // (off the ground the toes hang)
    for (const [r, l] of [[-.50, .50], [0, .60], [.50, .50]]) { const w = r * (1 - .7 * lift), x = Math.cos(w) * l; cap(f, b, [f[0] + Math.cos(t) * x, Math.max(.01, f[1] - .01 + Math.sin(t) * x), f[2] + Math.sin(w) * l], .028, 5, .95, 1); }
  });
  // Quills: the crane's fan on its head and the two long ones off its tail; the avocet and the flamingo have none.
  if (V === 'c') { for (let i = 0; i < 7; i++) { const a = 1.72 + i * .235, l = 1.12 - .035 * Math.abs(i - 2.5) ** 2, z = (i - 3) * .05, P = line([at(-.08, .10), at(-.08 + Math.cos(a) * l * .55, .10 + Math.sin(a) * l * .55, z), at(-.08 + Math.cos(a + .16) * l, .10 + Math.sin(a + .16) * l, z * 1.6)], 8), w = [.020, .022, .034, .054, .078, .094, .090, .062, .010]; for (let k = 0; k < 8; k++) cap(P[k], w[k], P[k + 1], w[k + 1], 7, k / 8, (k + 1) / 8); }
    for (const z of [-1, 1]) { const T = line([[-1.5, 3.38, .10 * z], [-2.2, 3.30, .20 * z], [-2.85, 2.92, .34 * z], [-3.15, 2.30, .44 * z]], 18); for (let i = 0; i < 18; i++) cap(T[i], .075 - .0027 * i, T[i + 1], .0723 - .0027 * i, 7, i / 18, (i + 1) / 18); } }
  const W = P.wing || { up: 0, tip: 0, fold: 0, tw: 0, open: 0 }, G = (v) => v.toFixed(4);
  const N = C.length, D = new Float32Array(N * 3 * 4); C.forEach(([a, ra, b, rb, k, u0, u1], i) => { D.set([...a, ra], i * 12); D.set([...b, rb], i * 12 + 4); D.set([k, u0, u1, 0], i * 12 + 8); });
  const tex = new THREE.DataTexture(D, 3, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3, uniforms: { uT: { value: tex }, uMode: { value: 0 } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uT; uniform int uMode;
#define LOOK_${V.toUpperCase()}
const int NC = ${N}; const vec3 LD0 = vec3(-.4650, .8100, .3570); vec3 LD = LD0; const vec2 BO = vec2(${[LOOK.body[0], LOOK.body[1] + P.dy].map((v) => v.toFixed(3)).join(',')}); const float EL = ${P.el.toFixed(4)}, BT = ${P.bt.toFixed(4)};
const float UP = ${G(W.up)}, TIP = ${G(W.tip)}, FOLD = ${G(W.fold)}, TW = ${G(W.tw)}, OPEN = ${G(W.open)}; // (the open wings: raised at the shoulder, bent up toward the tip, the hand folded back, twisted, how far open)
float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 < .001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.) / k1; }
vec3 tilt(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.y, -s * p.x + c * p.y, p.z); }
int part; float seen; vec3 loc;
/** The body, breast and tail in one, tail down a little. */
float body(vec3 p){ vec3 b = tilt(p - vec3(BO, 0.), BT); float d = ell(b, vec3(1.22, .80, .72)); d = smin(d, ell(b - vec3(.62, -.02, 0.), vec3(.74, .74, .64)), .35); d = smin(d, ell(b - vec3(-1.22, .10, 0.), vec3(.86, .26, .34)), .42); return d; }
/** A folded wing against its side: broad at the shoulder, to a point over the tail. */
float wing(vec3 p, out vec3 l){ vec3 b = tilt(p - vec3(BO, 0.), .24); b.z = abs(b.z); b -= vec3(-.34, .20, .56); float cc = cos(.20), sc = sin(.20); b.xz = vec2(cc * b.x + sc * b.z, -sc * b.x + cc * b.z); float w = .60 * (1. - .62 * smoothstep(.1, -1.5, b.x)) ; l = b; return ell(vec3(b.x, (b.y + .12 * b.x * b.x * .3) * .60 / w, b.z), vec3(1.56, .60, .20)) * .82; }
/** Where in the hand (x, s) is, from its wrist: r out from it, a which way (0 back, 1 its front edge), and how far beyond its feathers. */
vec3 hand(vec2 v){ float am = 1.60 - 1.05 * FOLD, r = length(v), a = atan(v.y, -v.x), k = clamp(a / am, 0., .9999), u = fract(k * 10.), R = 1.22 + .92 * smoothstep(.10, .88, k) - .16 * smoothstep(.85, 1., k); R -= (.05 + .30 * smoothstep(.45, .95, k)) * pow(abs(u * 2. - 1.), 2.5); float lead = dot(v, vec2(sin(am), cos(am))) - mix(.50, .03, pow(clamp(r / 2.05, 0., 1.), .8)); return vec3(r, k, max(r - R, lead)); }
/** An open wing: a bent sheet out from the shoulder (l: x from the body's middle, how far out, how far above the sheet). */
float open(vec3 p, out vec3 l){ vec3 b = tilt(p - vec3(BO, 0.), BT); vec2 q = vec2(abs(b.z), b.y), o = vec2(.38, .34); float best = 99., s = 0., h = 0., seg = 3.45 * OPEN / 9.;
  for (int k = 0; k < 9; k++) { float m = (float(k) + .5) / 9. * 3.45, a = UP + TIP * smoothstep(.6, 2.7, m); vec2 e = vec2(cos(a), sin(a)), v = q - o; float t = dot(v, e), c = clamp(t, 0., seg), d = length(v - e * c); if (d < best) { best = d; s = (float(k) + c / seg) / 9. * 3.45 + (k == 8 ? max(t - seg, 0.) : 0.); h = dot(v, vec2(-e.y, e.x)); } o += e * seg; }
  float x = b.x, pl; if (s < 1.45) pl = max(x - .56 - .24 * smoothstep(.1, 1.45, s), -.87 - .09 * sin(s * 2.0 - .3) + .05 * pow(abs(fract(s / .18) * 2. - 1.), 2.) - x); else pl = hand(vec2(x - .35, s - 1.45)).z;
  h += TW * (x - .1) * s / 3.45 + .07 * (x - .1) * (x - .1); l = vec3(x, s, h); float th = mix(.024, .105, smoothstep(-.6, .5, x)) * (1. - .5 * min(s / 3.45, 1.)); vec2 w = vec2(pl, max(abs(h) - th, s >= 3.45 ? best - th : -9.)); return (min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .012) * .62; }
float map(vec3 p){ float d = 9.; part = 0; vec3 wl; float bb = length((p - vec3(BO - vec2(.35, 0.), 0.)) * vec3(.62, 1., 1.)) - 1.35;
  if (bb < .4) { d = body(p); if (OPEN == 0.) { float w = wing(p, wl); if (w < d) { d = smin(d, w, .04); part = 1; loc = wl; } } } else d = bb;
  if (OPEN > 0.) { float w = open(p, wl); if (w < d) { part = 8; loc = wl; } d = smin(d, w, .12); }
  float nk = 9., l = 9.; int lp = 5; for (int i = 0; i < NC; i++) { vec4 a = texelFetch(uT, ivec2(0, i), 0), b = texelFetch(uT, ivec2(1, i), 0); vec3 e = b.xyz - a.xyz, v = p - a.xyz; float t = clamp(dot(v, e) / max(dot(e, e), 1e-6), 0., 1.), k = length(v - e * t) - mix(a.w, b.w, t); if (k > .8) { l = min(l, k); continue; } vec4 c = texelFetch(uT, ivec2(2, i), 0); int w = int(c.x + .5);
    if (w == 2 || w == 3) { if (k < nk) { if (w == 2) seen = mix(c.y, c.z, t); else seen = 1.; } nk = w == 3 ? smin(nk, k, .16) : min(nk, k); } else if (k < l) { l = k; lp = w; if (l < nk) seen = mix(c.y, c.z, t); } }
  if (nk < 9.) { float j = smin(d, nk, .30); if (nk < d) part = 2; d = j; }
  if (l < d) { part = lp; d = part == 5 ? smin(d, l, .08) : l; } return d; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
float shadow(vec3 p){ float t = .06, r = 1.; for (int i = 0; i < 22; i++) { float d = map(p + LD * t); r = min(r, 6. * d / t); t += clamp(d, .06, .4); if (r < .01 || t > 5.) break; } return clamp(r, 0., 1.); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 5; i++) { float h = .13 * float(i); a += k * (h - map(p + n * h)); k *= .70; } return clamp(1. - .95 * a, 0., 1.); }
/** The sky it stands under and the salt it stands on. */
vec3 env(vec3 d){ float u = d.y; vec3 sky = mix(vec3(.80, .87, .95), vec3(.20, .42, .78), smoothstep(.0, .9, u)); float cl = fbm(d.xz / (abs(d.y) + .35) * 1.6 + 3.); sky = mix(sky, vec3(1., .98, .96), smoothstep(.50, .72, cl) * .8 * smoothstep(0., .25, abs(u))); vec3 low = mix(vec3(.84, .86, .90), vec3(.50, .62, .80), smoothstep(0., -.9, u)); vec3 c = mix(low, sky, smoothstep(-.06, .06, u)); float s = max(dot(d, LD), 0.); return c + vec3(1.,.95,.86) * (pow(s, 90.) * 3. + pow(s, 8.) * .3); }
/** Feathers, one row over the next, their tips to the back (a: how far back, b: across): x which one, y 0 at its tip and 1 where it comes out, z across it. */
vec3 feather(vec2 p, float len, float last){ for (int k = 0; k < 4; k++) { float r = floor(p.x) - 2. + float(k); if (r > last) break; float o = p.y + .5 * mod(r, 2.) + .16 * h1(r + 40.), c = floor(o), y = (o - c - .5) * 2.; float jag = .22 * (h2(vec2(r, c)) - .5), end = r + len + jag - (.62 * y * y * y * y + .30 * y * y); if (p.x < end) return vec3(h2(vec2(r, c) + 3.), clamp((end - p.x) / len, 0., 1.), y); } return last > 90. ? vec3(.5, .5, 0.) : vec3(-1.); }
vec4 pic(vec2 s){ float ce = cos(EL), se = sin(EL); vec3 rd = vec3(0., -se, -ce), up = vec3(0., ce, -se), ro = vec3(s.x, 0., 0.) + up * s.y - rd * 7., p = ro; ${MIR ? 'ro.y = -ro.y; rd.y = -rd.y;' : ''} float t = 0.; bool hit = false; // (a turn of the bird toward us)
  float ty = ${G(P.ty)}; mat2 R = mat2(cos(ty), -sin(ty), sin(ty), cos(ty)); ro.xz = R * ro.xz; rd.xz = R * rd.xz; LD = LD0; LD.xz = R * LD.xz; p = ro;
  for (int i = 0; i < 170; i++) { p = ro + rd * t; float d = map(p); if (d < .002) { hit = true; break; } t += d * .85; if (t > 14.) break; }
  if (!hit) return vec4(0.); float dd = map(p); int w = part; float sg = seen; vec3 wl = loc, n = nrm(p, .008), ng = nrm(p, .06); float ao = occ(p, ng), sh = shadow(p + ng * .04); vec3 alb = vec3(.5); float gl = .12, ro2 = 24., thin = 0., al = 1.; vec3 b = tilt(p - vec3(BO, 0.), BT), c;
  // which feather, and how it lies
  vec3 f = vec3(.5, .5, 0.); float an = atan(b.y, abs(b.z) + .15); vec2 back = vec2(-1., 0.);
  if (w == 0) f = feather(vec2(1.6 - b.x, an * 1.25) * vec2(5.2, 5.0), 1.75, 99.);
  if (w == 1) { float x = -wl.x; f = feather(vec2(x + 1.6 - .5 * wl.y, wl.y * .9) * vec2(5.4, 6.4), 1.9, 9.); }
  float rowEnd = 0., quill = 0.; bool flight = false;
  if (w == 1 && f.x < 0.) { // the long feathers, side by side, the lowest under the others: x which, y along, z across
    float x = -wl.x, fan = wl.y / (.34 + .30 * smoothstep(1.5, .2, x)) , i = floor((fan + 1.1) * 4.6), fr = fract((fan + 1.1) * 4.6); f = vec3(h1(i + 9.), clamp(1. - (x - .2) / 1.4, 0., 1.), fr * 2. - 1.); rowEnd = i; flight = true; quill = smoothstep(.10, .02, abs(fr - .60)); }
  if (w == 8) { float x = wl.x, o = wl.y; if (o < 1.45) { float i = floor(o / .18), fr = fract(o / .18); if (x < -.12) { f = vec3(h1(i + 9.), clamp((x + .95) / .83, 0., 1.), 1. - fr * 2.); flight = true; quill = smoothstep(.10, .02, abs(fr - .45)); } else f = feather(vec2(.80 - x, o) * vec2(5.0, 5.6), 1.8, 99.); }
    else { vec3 q = hand(vec2(x - .35, o - 1.45)); float i = floor(q.y * 10.), fr = fract(q.y * 10.); if (q.x > .50 + .34 * q.y) { f = vec3(h1(i + 31.), clamp((2.12 - q.x) / 1.4, 0., 1.), 1. - fr * 2.); flight = true; quill = smoothstep(.12, .02, abs(fr - .5)); } else f = feather(vec2(.80 - x, o) * vec2(5.0, 5.6), 1.8, 99.); } }
  float vane = flight ? .5 + .5 * sin((f.z * 3. + (-wl.x) * 9.) * 14.) : .5 + .5 * sin((abs(f.z) * 2.2 - f.y * 6.) * 9.);
  float tipl = flight ? smoothstep(.70, .98, f.z) : smoothstep(.16, .02, f.y), under = flight ? smoothstep(-.55, -1., f.z) : smoothstep(.52, .95, f.y);
  if (w == 0) { float k = smoothstep(1.35, .85, b.x); tipl *= k; under *= k; }
  if (w <= 1 || w == 8) { vec3 dir = vec3(-1., -.1, 0.); n = normalize(n + dir * (tipl * .34 - under * .10) + vec3(0., f.z * .22, f.z * .10) + (vane - .5) * .05); }
#ifdef LOOK_A
  vec3 pale = vec3(.84, .46, .43), rose = vec3(.80, .235, .22), coral = vec3(.74, .065, .045), ink = vec3(.030, .022, .030);
  if (w == 0) { alb = mix(rose, pale, smoothstep(-.5, .35, b.y * -1. + .25 * f.x) ); alb = mix(alb, vec3(.88, .58, .54), smoothstep(-.8, -1.7, b.x) * .5); }
  if (w == 1) { alb = mix(coral, rose, smoothstep(-.35, .55, wl.y + .30 * (f.x - .5) - .1) * .75); alb = mix(alb, pale, flight ? .55 * smoothstep(1., 5., rowEnd) : 0.); if (flight && rowEnd < 3.5) alb = mix(alb, ink, .94); }
  if (w == 8) { float x = wl.x - .12 * wl.y; alb = wl.z > 0. ? mix(coral, rose, clamp(.65 * smoothstep(.45, -.25, x) + .5 * (f.x - .5), 0., 1.)) : mix(rose, coral, .35 + .4 * (f.x - .5)); alb = mix(alb, pale, (wl.z > 0. ? .60 : .25) * smoothstep(.12, -.20, x)); if (flight) alb = ink; }
  if (w == 2) { alb = mix(rose, vec3(.84, .34, .31), smoothstep(.0, .5, sg)); alb = mix(alb, vec3(.78, .15, .13), smoothstep(.55, 1., sg) * .7); }
  if (w == 4) { alb = mix(vec3(.88, .56, .48), ink, smoothstep(.50, .60, sg)); gl = .5; ro2 = 60.; }
  if (w == 5) { alb = mix(vec3(.78, .20, .20), vec3(.66, .07, .10), smoothstep(.06, .0, abs(sg - .5))); alb = mix(alb, pale, smoothstep(.12, .0, sg)); gl = .3; }
  if (w == 6) { alb = vec3(.95, .74, .20); }
#endif
#ifdef LOOK_B
  vec3 snow = vec3(.80, .79, .77), ink = vec3(.028, .028, .036), cop = vec3(.56, .155, .035);
  if (w == 0) { alb = snow; alb = mix(alb, ink, smoothstep(.30, .20, abs(an - .92)) * smoothstep(.9, .5, b.x) * .93); alb = mix(alb, mix(cop, snow, .35), smoothstep(.55, 1.25, b.x + .25 * b.y + .15 * (f.x - .5))); }
  if (w == 1) { float y = wl.y + .06 * (f.x - .5); alb = snow; alb = mix(alb, ink, smoothstep(.04, -.02, abs(y + .02) - .13 + .10 * smoothstep(.4, 1.2, wl.x)) * (flight ? 0. : 1.)); if (flight) alb = mix(snow, ink, step(mod(rowEnd, 7.), 3.5)); if (!flight && y > .30) alb = mix(alb, ink, smoothstep(.30, .36, y)); }
  if (w == 2) { alb = mix(mix(cop, snow, .35), cop, smoothstep(.05, .5, sg)); alb = mix(alb, vec3(.72, .28, .10), smoothstep(.80, 1., sg) * .5); }
  if (w == 4) { alb = ink; gl = .6; ro2 = 60.; }
  if (w == 5) { alb = mix(vec3(.20, .31, .44), vec3(.12, .19, .30), smoothstep(.06, .0, abs(sg - .5))); alb = mix(alb, snow, smoothstep(.10, .0, sg)); gl = .3; }
  if (w == 6) { alb = vec3(.30, .05, .02); }
#endif
#ifdef LOOK_C
  vec3 sil = vec3(.42, .52, .66), dusk = vec3(.035, .05, .13), vio = vec3(.30, .14, .72);
  if (w == 0) { alb = mix(sil, dusk, smoothstep(.1, -.8, b.y) * .55); gl = 5.; }
  if (w == 1) { alb = flight ? mix(sil, dusk, .75) : sil; if (flight && rowEnd < 3.5) alb = mix(alb, vio * .5, .7); gl = 5.5; }
  if (w == 2) { alb = mix(sil, dusk, smoothstep(.2, .75, sg)); alb = mix(alb, vec3(.60, .68, .80), smoothstep(.93, 1., sg)); gl = 1.6; }
  if (w == 4) { alb = mix(vec3(.10, .10, .18), vio, smoothstep(.55, 1., sg) * .8); gl = 1.2; ro2 = 90.; }
  if (w == 5) { alb = mix(vec3(.16, .17, .28), vio * .7, smoothstep(.08, .0, abs(sg - .5))); gl = .8; }
  if (w == 6) { alb = vec3(.95, .55, .15); }
  if (w == 7) { alb = mix(vec3(.55, .60, .86), vio, smoothstep(.2, .9, sg)); gl = 1.6; thin = .8; al = .90; }
#endif
  if (w <= 1 || w == 8) { alb *= .90 + .20 * (f.x - .5); alb *= .95 + .08 * vane; alb = mix(alb, alb * .50, under * .60); alb = mix(alb, min(alb * 1.22 + .035, vec3(1.)), tipl * .60); if (quill > 0.) alb = mix(alb, alb * 1.25 + .03, quill * .4); }
  if (w == 2) { float d2 = vn(vec2(sg * 60., atan(n.z, n.x) * 9.)); alb *= .90 + .20 * d2; n = normalize(n + (d2 - .5) * .12); }
  float nl = max(dot(n, LD), 0.); vec3 hv = normalize(LD - rd), r = reflect(rd, n); float fr = pow(1. - max(dot(n, -rd), 0.), 4.);
  if (w == 6) { float e = length(p.xy - floor(p.xy)); c = alb * (.4 + .9 * nl); float pu = dot(n, normalize(vec3(.15, .10, sign(n.z)))); c = mix(c, vec3(.01), smoothstep(.72, .80, pu)); c += vec3(1.) * pow(max(dot(n, hv), 0.), 200.) * 2.; return vec4(c, 1.); }
  float wrap = max((dot(n, LD) + .25) / 1.25, 0.); // (light goes through the feathers a little)
  c = alb * (vec3(.27, .32, .41) * (.25 + .75 * ao) * (.62 + .38 * n.y) + vec3(.30, .32, .37) * max(-n.y * .6 + .25, 0.) * ao + vec3(1.18, 1.10, .98) * mix(nl, wrap, .45) * mix(.22, 1., sh));
  c += env(r) * (fr * .16 + .01) * gl * ao + vec3(1., .97, .92) * pow(max(dot(n, hv), 0.), ro2) * gl * .5 * sh;
#ifdef LOOK_C
  if (w <= 1) { vec3 fn = normalize(n + (vec3(h1(f.x * 91.), h1(f.x * 57.), h1(f.x * 33.)) - .5) * .34); vec3 m = env(reflect(rd, fn)); m = pow(m, vec3(1.9)) * vec3(.80, .86, .98); c = mix(c, m * mix(vec3(1.), alb * 1.6, .45) * (.30 + .70 * ao) * mix(.62, 1., sh), .84 * (1. - .65 * under)); c += vec3(.5, .35, .9) * pow(1. - max(dot(n, -rd), 0.), 2.) * .16; }
  if (w == 7) c = mix(c, env(-n) * vec3(.72, .62, 1.) , .35);
#endif
  return vec4(c * al, al); }
void main(){ vec4 A = vec4(0.); for (int i = 0; i < ${SS}; i++) for (int j = 0; j < ${SS}; j++) { vec2 s = (q - .5) * ${G(P.w)} + (vec2(i, j) - ${((SS - 1) / 2).toFixed(2)}) / ${SS}. * ${G(P.w)} / ${PX}.; s.y ${MIR ? '-' : '+'}= ${P.mid ? '3.4 * cos(EL)' : '3.2 * cos(EL) + .25'}; A += pic(s); } A /= ${SS * SS}.;
  if (uMode == 1) { outC = vec4(vec3(A.a), 1.); return; } vec3 c = A.a > .002 ? A.rgb / A.a : vec3(0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 12; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * PX / k), Math.ceil(PX / k) + 1, Math.ceil(PX / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

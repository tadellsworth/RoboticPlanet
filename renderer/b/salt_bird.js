// WADING BIRDS of The Salt Mirror (concepts for the owner to choose from; nothing here is installed yet). They stand in the
// inch of water and fly up when a robot comes near, even a hidden one. Three looks:
//   ?v=a  Salt Flamingo   close to Earth: rose and coral, a long neck, a bent bill it feeds with upside down
//   ?v=b  Copper Avocet   white and black with a copper head and neck, a thin bill that turns up, blue legs
//   ?v=c  Mirror Crane    Ithaca's own: feathers like small mirrors that show the sky, a fan of clear violet quills, a sickle bill
//   ?pose=up|feed|rest    head up, feeding, or asleep on one leg       ?px=768  the picture's width (8 x 8 units; the water is 7.2 units down)
//   ?mir=1                what the water shows of it (the water is .8 units down)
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
export default async function (L) {
  const THREE = L.THREE, C = [], cap = (a, ra, b, rb, k, u0 = 0, u1 = 1) => C.push([a, ra, b, rb, k, u0, u1]);
  // The neck (2), the head (3), the bill (4): the bill turns with the head.
  const N0 = LOOK.neck[POSE], nk = line(N0, 30), m = nk.length - 1;
  for (let i = 0; i < m; i++) { const w = (t) => LOOK.r[1] + (LOOK.r[0] - LOOK.r[1]) * Math.pow(1 - t, 2.6); cap(nk[i], w(i / m), nk[i + 1], w((i + 1) / m), 2, i / m, (i + 1) / m); }
  const hd = nk[m], tip = POSE === 'feed' ? (V === 'a' ? -2.10 : -.88) : POSE === 'rest' ? 3.05 : V === 'b' ? -.05 : -.12, side = POSE === 'rest' ? .30 : .06, c = Math.cos(tip), s = Math.sin(tip), hz = LOOK.head;
  const at = (x, y, z = 0) => [hd[0] + (x * c - y * s), hd[1] + (x * s + y * c), hd[2] + z + side * Math.abs(x) * .3], flip = POSE === 'feed' && V === 'a' ? 1 : POSE === 'rest' ? -1 : 1;
  cap(at(-.06, .02), hz, at(.20, -.02 * flip), hz * .72, 3, 0, 1);
  const B = line(LOOK.bill.map(([x, y]) => at(x, y * flip)), 7), br = (t) => { const u = t * 3, i = Math.min(2, Math.floor(u)); return LOOK.br[i] + (LOOK.br[i + 1] - LOOK.br[i]) * (u - i); };
  for (let i = 0; i < 7; i++) cap(B[i], br(i / 7), B[i + 1], br((i + 1) / 7), 4, i / 7, (i + 1) / 7);
  cap(at(.07, .075 * flip, hz * .84), .050, at(.075, .075 * flip, hz * .86), .050, 6); cap(at(.07, .075 * flip, -hz * .84), .050, at(.075, .075 * flip, -hz * .86), .050, 6);
  // The legs (5): the knee is their ankle and bends back.
  const leg = (z, x, bend, up) => { const h = [x, LOOK.hip + .16, z * .34], [a, b] = LOOK.leg; if (up) { const k = [x + .62, LOOK.hip - .52, z * .30], f = [x - .30, LOOK.hip - .30, z * .22]; cap(h, a * 1.9, k, a * 1.05, 5, 0, .5); cap(k, a * 1.25, f, b, 5, .5, .9); return; }
    const kn = [x - bend, LOOK.hip * .50, z * .32], f = [x + .06, .02, z * .32]; cap(h, a * 2.0, mix(h, kn, .4), a * 1.05, 5, 0, .2); cap(mix(h, kn, .4), a * 1.05, kn, a, 5, .2, .48); cap(add(kn, [0, .10, 0]), a * 1.42, add(kn, [0, -.10, 0]), a * 1.36, 5, .47, .53); cap(kn, a, f, b, 5, .52, .95);
    for (const [q, l] of [[-.50, .50], [0, .60], [.50, .50]]) cap(f, b, [f[0] + Math.cos(q) * l, .01, f[2] + Math.sin(q) * l], .028, 5, .95, 1); };
  if (POSE === 'rest') { leg(-1, .02, .05); leg(1, .10, 0, 1); } else { leg(-1, .34, .16); leg(1, -.26, .20); }
  // Quills: the crane's fan on its head and the two long ones off its tail; the avocet and the flamingo have none.
  if (V === 'c') { for (let i = 0; i < 7; i++) { const a = 1.72 + i * .235, l = 1.12 - .035 * Math.abs(i - 2.5) ** 2, z = (i - 3) * .05, P = line([at(-.08, .10), at(-.08 + Math.cos(a) * l * .55, .10 + Math.sin(a) * l * .55, z), at(-.08 + Math.cos(a + .16) * l, .10 + Math.sin(a + .16) * l, z * 1.6)], 8), w = [.020, .022, .034, .054, .078, .094, .090, .062, .010]; for (let k = 0; k < 8; k++) cap(P[k], w[k], P[k + 1], w[k + 1], 7, k / 8, (k + 1) / 8); }
    for (const z of [-1, 1]) { const T = line([[-1.5, 3.38, .10 * z], [-2.2, 3.30, .20 * z], [-2.85, 2.92, .34 * z], [-3.15, 2.30, .44 * z]], 18); for (let i = 0; i < 18; i++) cap(T[i], .075 - .0027 * i, T[i + 1], .0723 - .0027 * i, 7, i / 18, (i + 1) / 18); } }
  const N = C.length, D = new Float32Array(N * 3 * 4); C.forEach(([a, ra, b, rb, k, u0, u1], i) => { D.set([...a, ra], i * 12); D.set([...b, rb], i * 12 + 4); D.set([k, u0, u1, 0], i * 12 + 8); });
  const tex = new THREE.DataTexture(D, 3, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3, uniforms: { uT: { value: tex }, uMode: { value: 0 } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uT; uniform int uMode;
#define LOOK_${V.toUpperCase()}
const int NC = ${N}; const vec3 LD = vec3(-.4650, .8100, .3570); const vec2 BO = vec2(${LOOK.body.map((v) => v.toFixed(3)).join(',')}); const float EL = .40;
float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 < .001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.) / k1; }
vec3 tilt(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.y, -s * p.x + c * p.y, p.z); }
int part; float seen; vec3 loc;
/** The body, breast and tail in one, tail down a little. */
float body(vec3 p){ vec3 b = tilt(p - vec3(BO, 0.), .20); float d = ell(b, vec3(1.22, .80, .72)); d = smin(d, ell(b - vec3(.62, -.02, 0.), vec3(.74, .74, .64)), .35); d = smin(d, ell(b - vec3(-1.22, .10, 0.), vec3(.86, .26, .34)), .42); return d; }
/** A folded wing against its side: broad at the shoulder, to a point over the tail. */
float wing(vec3 p, out vec3 l){ vec3 b = tilt(p - vec3(BO, 0.), .24); b.z = abs(b.z); b -= vec3(-.34, .20, .56); float cc = cos(.20), sc = sin(.20); b.xz = vec2(cc * b.x + sc * b.z, -sc * b.x + cc * b.z); float w = .60 * (1. - .62 * smoothstep(.1, -1.5, b.x)) ; l = b; return ell(vec3(b.x, (b.y + .12 * b.x * b.x * .3) * .60 / w, b.z), vec3(1.56, .60, .20)) * .82; }
float map(vec3 p){ float d = 9.; part = 0; vec3 wl; float bb = length((p - vec3(BO - vec2(.35, 0.), 0.)) * vec3(.62, 1., 1.)) - 1.35;
  if (bb < .4) { d = body(p); float w = wing(p, wl); if (w < d) { d = smin(d, w, .04); part = 1; loc = wl; } } else d = bb;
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
  float ty = -.22; mat2 R = mat2(cos(ty), -sin(ty), sin(ty), cos(ty)); ro.xz = R * ro.xz; rd.xz = R * rd.xz; p = ro;
  for (int i = 0; i < 120; i++) { p = ro + rd * t; float d = map(p); if (d < .002) { hit = true; break; } t += d * .85; if (t > 14.) break; }
  if (!hit) return vec4(0.); float dd = map(p); int w = part; float sg = seen; vec3 wl = loc, n = nrm(p, .008), ng = nrm(p, .06); float ao = occ(p, ng), sh = shadow(p + ng * .04); vec3 alb = vec3(.5); float gl = .12, ro2 = 24., thin = 0., al = 1.; vec3 b = tilt(p - vec3(BO, 0.), .20), c;
  // which feather, and how it lies
  vec3 f = vec3(.5, .5, 0.); float an = atan(b.y, abs(b.z) + .15); vec2 back = vec2(-1., 0.);
  if (w == 0) f = feather(vec2(1.6 - b.x, an * 1.25) * vec2(5.2, 5.0), 1.75, 99.);
  if (w == 1) { float x = -wl.x; f = feather(vec2(x + 1.6 - .5 * wl.y, wl.y * .9) * vec2(5.4, 6.4), 1.9, 9.); }
  float rowEnd = 0., quill = 0.; bool flight = false;
  if (w == 1 && f.x < 0.) { // the long feathers, side by side, the lowest under the others: x which, y along, z across
    float x = -wl.x, fan = wl.y / (.34 + .30 * smoothstep(1.5, .2, x)) , i = floor((fan + 1.1) * 4.6), fr = fract((fan + 1.1) * 4.6); f = vec3(h1(i + 9.), clamp(1. - (x - .2) / 1.4, 0., 1.), fr * 2. - 1.); rowEnd = i; flight = true; quill = smoothstep(.10, .02, abs(fr - .60)); }
  float vane = flight ? .5 + .5 * sin((f.z * 3. + (-wl.x) * 9.) * 14.) : .5 + .5 * sin((abs(f.z) * 2.2 - f.y * 6.) * 9.);
  float tipl = flight ? smoothstep(.70, .98, f.z) : smoothstep(.16, .02, f.y), under = flight ? smoothstep(-.55, -1., f.z) : smoothstep(.52, .95, f.y);
  if (w == 0) { float k = smoothstep(1.35, .85, b.x); tipl *= k; under *= k; }
  if (w <= 1) { vec3 dir = vec3(-1., -.1, 0.); n = normalize(n + dir * (tipl * .34 - under * .10) + vec3(0., f.z * .22, f.z * .10) + (vane - .5) * .05); }
#ifdef LOOK_A
  vec3 pale = vec3(.84, .46, .43), rose = vec3(.80, .235, .22), coral = vec3(.74, .065, .045), ink = vec3(.030, .022, .030);
  if (w == 0) { alb = mix(rose, pale, smoothstep(-.5, .35, b.y * -1. + .25 * f.x) ); alb = mix(alb, vec3(.88, .58, .54), smoothstep(-.8, -1.7, b.x) * .5); }
  if (w == 1) { alb = mix(coral, rose, smoothstep(-.35, .55, wl.y + .30 * (f.x - .5) - .1) * .75); alb = mix(alb, pale, flight ? .55 * smoothstep(1., 5., rowEnd) : 0.); if (flight && rowEnd < 3.5) alb = mix(alb, ink, .94); }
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
  if (w <= 1) { alb *= .90 + .20 * (f.x - .5); alb *= .95 + .08 * vane; alb = mix(alb, alb * .50, under * .60); alb = mix(alb, min(alb * 1.22 + .035, vec3(1.)), tipl * .60); if (quill > 0.) alb = mix(alb, alb * 1.25 + .03, quill * .4); }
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
void main(){ vec4 A = vec4(0.); for (int i = 0; i < ${SS}; i++) for (int j = 0; j < ${SS}; j++) { vec2 s = (q - .5) * 8. + (vec2(i, j) - ${((SS - 1) / 2).toFixed(2)}) / ${SS}. * 8. / ${PX}.; s.y ${MIR ? '-' : '+'}= 3.2 * cos(EL) + .25; A += pic(s); } A /= ${SS * SS}.;
  if (uMode == 1) { outC = vec4(vec3(A.a), 1.); return; } vec3 c = A.a > .002 ? A.rgb / A.a : vec3(0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 12; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * PX / k), Math.ceil(PX / k) + 1, Math.ceil(PX / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

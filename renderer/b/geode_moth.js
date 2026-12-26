// MOTHS of The Geode (concepts for the owner to choose from; nothing here is installed yet). They gather in the beams of light.
// Only to look at. Three looks:
//   ?v=a  Silk Moth    close to Earth: white and furry, broad pale wings with violet eyespots, feathered feelers
//   ?v=b  Glasswing    clear wings with dark veins and a violet edge, a slim banded body
//   ?v=c  Prism Moth   Ithaca's own: four blades of thin crystal that split the light into colours, a jointed glass body
//   ?f=0..15           a wing beat, a loop      ?rest=1  at rest, its wings flat      ?px=768  the picture's width (8 x 8 units, straight down, head to the right)
// The wings are flat outlines on a hinge along the body, painted where they are seen from above; the body is a height field.
// Passes: col, mask (the glass is part clear).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 768), F = +(Q.get('f') || 0), REST = Q.get('rest') === '1';
export const config = { pad: false, lights: false, w: PX, h: PX };
// (x along the body, w out from it)
const WING = {
  a: { fore: [[.80, .02], [1.22, .85], [1.62, 1.8], [1.86, 2.85], [1.74, 3.50], [1.30, 3.52], [.92, 3.05], [.52, 2.45], [.10, 1.75], [-.10, .95], [-.05, .15]], hind: [[.18, .05], [.12, .85], [.02, 1.6], [-.35, 2.22], [-.95, 2.42], [-1.50, 2.12], [-1.86, 1.62], [-2.35, 1.36], [-3.02, 1.42], [-3.32, 1.16], [-2.95, .88], [-2.25, .78], [-1.55, .52], [-.80, .16]], smooth: 1, cf: [.95, 1.55], ch: [-.45, 1.0] },
  b: { fore: [[.72, .02], [1.06, 1.0], [1.34, 2.1], [1.52, 3.12], [1.36, 3.62], [.94, 3.44], [.62, 2.72], [.36, 1.75], [.10, .85], [.02, .15]], hind: [[.10, .05], [.06, .85], [-.12, 1.62], [-.62, 2.16], [-1.22, 2.06], [-1.52, 1.46], [-1.30, .78], [-.72, .16]], smooth: 1, cf: [.78, 1.70], ch: [-.42, .92] },
  c: { fore: [[.66, .02], [1.18, 1.05], [1.84, 2.62], [2.02, 3.62], [1.38, 3.12], [.62, 1.98], [.14, .92], [.10, .10]], hind: [[.02, .05], [-.16, .92], [-.78, 1.88], [-1.62, 2.72], [-1.86, 2.22], [-1.66, 1.40], [-1.02, .66], [-.40, .08]], smooth: 0, cf: [1.02, 1.95], ch: [-.86, 1.30] },
}[V];
const curve = (P, smooth) => { const n = P.length, o = []; for (let i = 0; i < n; i++) { const [a, b, c, d] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]]; for (let k = 0; k < (smooth ? 5 : 1); k++) { const t = k / 5, h = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); o.push(smooth ? [h(0), h(1)] : b); } } return o; };
export default async function (L) {
  const THREE = L.THREE, of = curve(WING.fore, WING.smooth), oh = curve(WING.hind, WING.smooth);
  // The veins: out of the root, round the cell in the middle of the wing, to the edge.
  const veins = (o, c, root, n) => { const S = []; for (let i = 0; i < n; i++) { const u = .14 + .66 * i / (n - 1), e = o[Math.round(u * o.length) % o.length], k = Math.abs(i / (n - 1) - .5) * 2, m = [root[0] + (c[0] - root[0]) * .8 + (e[0] - c[0]) * .22 * k, root[1] + (c[1] - root[1]) * .8 + (e[1] - c[1]) * .10 * k]; let q = root; for (let j = 1; j <= 5; j++) { const t = j / 5, p = [0, 1].map((a) => (1 - t) ** 2 * root[a] + 2 * t * (1 - t) * m[a] + t * t * e[a]); S.push([...q, ...p]); q = p; } } return S; };
  const vf = veins(of, WING.cf, [.40, .06], 9), vh = veins(oh, WING.ch, [-.10, .06], 7), rows = [of.map((p) => [...p, 0, 0]), oh.map((p) => [...p, 0, 0]), vf, vh], N = Math.max(...rows.map((r) => r.length)), D = new Float32Array(N * 4 * 4);
  rows.forEach((r, j) => r.forEach((p, i) => D.set(p, (j * N + i) * 4)));
  const tex = new THREE.DataTexture(D, N, 4, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const ph = F / 16 * 6.28318, beat = REST ? [.10, .06] : [.14 + .88 * Math.sin(ph), .10 + .72 * Math.sin(ph - .55)];
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3,
    uniforms: { uT: { value: tex }, uMode: { value: 0 }, uB: { value: new THREE.Vector2(...beat) }, uPh: { value: ph } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uT; uniform int uMode; uniform vec2 uB; uniform float uPh;
#define LOOK_${V.toUpperCase()}
const ivec4 CN = ivec4(${rows.map((r) => r.length).join(',')}); const vec3 LD = vec3(-.4915, .7884, -.3696);
float h2(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
/** How far p is from a wing's edge (inside: below 0). */
float edge(vec2 p, int w){ int n = CN[w]; float d = 1e9, s = 1.; for (int i = 0, j = n - 1; i < n; j = i, i++) { vec2 a = texelFetch(uT, ivec2(i, w), 0).xy, b = texelFetch(uT, ivec2(j, w), 0).xy, e = b - a, v = p - a, r = v - e * clamp(dot(v, e) / dot(e, e), 0., 1.); d = min(d, dot(r, r)); bvec3 c = bvec3(p.y >= a.y, p.y < b.y, e.x * v.y > e.y * v.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d); }
/** ...and from its nearest vein (x), along which way that runs (yz). */
vec3 vein(vec2 p, int w){ int n = CN[w + 2]; float d = 1e9; vec2 dir = vec2(1., 0.); for (int i = 0; i < n; i++) { vec4 s = texelFetch(uT, ivec2(i, w + 2), 0); vec2 e = s.zw - s.xy, v = p - s.xy, r = v - e * clamp(dot(v, e) / dot(e, e), 0., 1.); float k = dot(r, r); if (k < d) { d = k; dir = e; } } return vec3(sqrt(d), normalize(dir)); }
vec3 env(vec3 d){ float u = d.y * .5 + .5; vec3 c = mix(vec3(.10,.07,.15), vec3(.74,.70,.82), smoothstep(.3, 1., u)); float s = max(dot(d, LD), 0.); return c + vec3(1.,.95,.86) * (pow(s, 60.) * 2.4 + pow(s, 6.) * .4); }
vec4 over(vec4 a, vec3 c, float k){ k = clamp(k, 0., 1.); return vec4(mix(a.rgb, c, k), 1. - (1. - a.a) * (1. - k)); } // (a.rgb with its own cover in it)
vec4 lay(vec4 a, vec3 c, float k){ k = clamp(k, 0., 1.); return vec4(a.rgb * (1. - k) + c * k, a.a * (1. - k) + k); }
vec3 iris(float t){ return .55 + .45 * cos(6.28318 * (t + vec3(0., .33, .67))); }
/** One wing (0 fore, 1 hind) at the picture's point s: its colour and its cover. */
vec4 wing(vec2 s, int w){
  float sg = sign(s.y), th = w == 0 ? uB.x : uB.y, z = abs(s.y) - .10; if (z < -.1) return vec4(0.); float c = cos(th), si = sin(th);
  // (the far end lags the hinge: bent a little against the beat)
  float ww = z / max(c, .12); float lag = .10 * cos(uPh) * smoothstep(1., 3.6, ww); ww = z / max(cos(th - lag), .12); vec2 p = vec2(s.x - .10 * si * ww * .35, ww);
  float d = edge(p, w), aa = .012; if (d > .06) return vec4(0.);
  vec3 v = vein(p, w); vec2 perp = vec2(-v.z, v.y); float along = dot(p, v.yz), rib = exp(-v.x * v.x / .0011);
  vec3 n = normalize(vec3(0., c, -sg * si)); float u = clamp(ww / 3.5, 0., 1.);
  vec3 col; float al = 1.;
#ifdef LOOK_A
  { float scales = vn(vec2(along * 7., dot(p, perp) * 46.)) * .6 + vn(p * 60.) * .4, cloth = fbm(p * 2.2 + float(w) * 9.); n = normalize(n + vec3((cloth - .5) * .35 + (scales - .5) * .20, 0., (scales - .5) * .22) - vec3(perp.x, 0., perp.y * sg) * rib * .28);
    vec3 white = vec3(.80, .765, .74), lilac = vec3(.42, .335, .50), deep = vec3(.105, .045, .175), gold = vec3(.72, .47, .20);
    col = mix(white, vec3(.70, .62, .70), smoothstep(.45, .75, cloth)); float wob = .05 * sin(along * 9.) + .06 * (cloth - .5);
    float band = w == 0 ? smoothstep(.10, .0, abs(-d - .30 + wob) - .035) : smoothstep(.10, .0, abs(-d - .26 + wob) - .03); col = mix(col, lilac, band * .85); // a band inside the edge
    col = mix(col, lilac * 1.15, smoothstep(.12, .0, -d) * .75); if (w == 0) { float lead = smoothstep(.20, .02, -d) * smoothstep(-.05, .35, p.x - .25 - .32 * p.y + .1); col = mix(col, vec3(.36, .20, .40), lead * .9); }
    vec2 e = w == 0 ? vec2(1.02, 1.98) : vec2(-.72, 1.34); vec2 k = (p - e) * vec2(1., .86); float r = length(k) + .012 * (scales - .5); float R = w == 0 ? .30 : .27; // the eyespot
    col = mix(col, vec3(.90, .87, .84), smoothstep(R + .15, R + .06, r)); col = mix(col, gold, smoothstep(R + .02, R - .02, r)); col = mix(col, deep, smoothstep(R - .07, R - .11, r)); col = mix(col, vec3(.50, .32, .80), smoothstep(.10, .02, length(k - vec2(.05, -.05))) * .9); col = mix(col, vec3(.95), smoothstep(.045, .015, length(k - vec2(.09, -.09))));
    col *= .80 + .34 * scales; col = mix(col, col * vec3(.80, .74, .84), rib * .55); col = mix(col, white * 1.05, smoothstep(.75, .1, ww) * .75); // (furry at the root)
    d += .020 * (vn(vec2(along * 3., dot(p, perp) * 30.)) - .5); }
  float diff = max(dot(n, LD), 0.); col *= vec3(.34, .31, .40) + vec3(1.12, 1.06, .98) * diff + vec3(.16, .13, .18) * (1. - diff);
#endif
#ifdef LOOK_B
  { float wr = fbm(p * vec2(5., 5.) + 3.), ed = w == 0 ? .13 + .20 * smoothstep(2.4, 3.6, ww) : .15; float dark = max(smoothstep(ed + .03, ed - .03, -d + .05 * (wr - .5) + .02), smoothstep(.026, .012, v.x)); // the edge and the veins
    float cross = smoothstep(.022, .010, abs(length(p - (w == 0 ? vec2(.35, .0) : vec2(-.1, 0.))) - (w == 0 ? 1.95 : 1.05))) * step(.2, -d); dark = max(dark, cross * .8);
    n = normalize(n + vec3((wr - .5) * .7, 0., (vn(p * 3.1 + 5.) - .5) * .7) - vec3(perp.x, 0., perp.y * sg) * exp(-v.x * v.x / .006) * .30); vec3 r = reflect(vec3(0., -1., 0.), n); float f = .05 + .95 * pow(1. - max(n.y, 0.), 3.);
    vec3 film = iris(wr * 1.5 + ww * .30 + float(w) * .3), glass = env(r) * (.34 + f) + film * .30; float sp = pow(max(dot(normalize(LD + vec3(0., 1., 0.)), n), 0.), 90.); glass += vec3(1., .97, .92) * sp * 1.1;
    vec3 frame = mix(vec3(.040, .014, .070), vec3(.17, .055, .28), smoothstep(.55, .8, vn(p * 9.)) * .5 + .3 * smoothstep(.0, .06, -d) * smoothstep(.13, .05, -d)); frame *= .55 + 1.1 * max(dot(n, LD), 0.); float white = smoothstep(.09, .05, abs(-d - .055) ) * step(.62, vn(vec2(along * 4.5, 3.))) * smoothstep(.4, .7, u); frame = mix(frame, vec3(.92, .88, .95), white * .85);
    col = mix(glass, frame, dark); al = mix(.24 + .30 * f + .45 * sp + .12 * film.g, .97, dark); }
#endif
#ifdef LOOK_C
  { // cut flat: a ridge from the root to the tip, and a few faces across
    vec2 a = w == 0 ? vec2(.38, .05) : vec2(-.12, .05), b = w == 0 ? vec2(1.92, 3.45) : vec2(-1.62, 2.58), e = normalize(b - a), o = vec2(-e.y, e.x); float x = dot(p - a, e), y = dot(p - a, o), len = length(b - a); float side = sign(y);
    float cut = floor((x + side * y * 1.25 + .22 * side) / (len * .26)), hh = h2(vec2(cut + 3., side * 2. + float(w) * 5. + 9.)), h3 = h2(vec2(cut * 3.7 + 1., side + float(w) * 3.)); float f1 = fract((x + side * y * 1.25 + .22 * side) / (len * .26));
    vec3 t = vec3(o.x, 0., o.y * sg) * side * (.26 + .22 * hh) + vec3(e.x, 0., e.y * sg) * (h3 - .5) * .62; float bev = smoothstep(.10, .07, -d); vec2 gd = vec2(edge(p + vec2(.01, 0.), w) - d, edge(p + vec2(0., .01), w) - d) / .01; n = normalize(n + t * (1. - bev) + vec3(gd.x, 0., gd.y * sg) * .9 * bev);
    vec3 r = reflect(vec3(0., -1., 0.), n); float f = .06 + .94 * pow(1. - max(n.y, 0.), 2.6), nl = max(dot(n, LD), 0.); float seam = max(smoothstep(.022, .006, abs(y)), smoothstep(.05, .015, min(f1, 1. - f1) * len * .26)) * (1. - bev);
    vec3 rain = iris(hh * .55 + nl * .8 + x * .16 + float(w) * .25); vec3 body = mix(vec3(.60, .58, .86), rain * rain * 1.15, .66); col = body * (.26 + 1.05 * nl) + env(r) * (.18 + f); col += vec3(1., .97, .94) * (seam * .55 + bev * (.25 + .7 * nl)); col += pow(max(dot(normalize(LD + vec3(0., 1., 0.)), n), 0.), 60.) * vec3(1.2);
    col += rain * smoothstep(.35, .0, abs(x / len - .72)) * .10; al = .60 + .25 * f + .35 * seam + .35 * bev; al = mix(al, .95, smoothstep(.6, .1, ww)); }
#endif
  return vec4(col, al * smoothstep(aa, -aa, d)); }
/** The body's height at p (x along, y across), and what it is. */
int kind;
float smx(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float dome(vec2 p, vec2 c, vec2 r, float h){ vec2 e = (p - c) / r; float k = 1. - dot(e, e); return k > 0. ? h * sqrt(k) : -.6 * h * (sqrt(1. - k) - 1.) - .001; }
float bodyH(vec2 p){ kind = 0;
#ifdef LOOK_A
  float t = dome(p, vec2(.42, 0.), vec2(.66, .47), .50), a = dome(p, vec2(-.72, .03 * sin(uPh)), vec2(.98, .36), .36), h = dome(p, vec2(1.02, 0.), vec2(.27, .27), .30); float r = smx(smx(t, a, .10), h, .06); kind = p.x < -.10 ? 1 : p.x > .92 ? 2 : 0; return r;
#endif
#ifdef LOOK_B
  float t = dome(p, vec2(.40, 0.), vec2(.52, .27), .32), a = dome(p, vec2(-.86, .03 * sin(uPh)), vec2(1.20, .17), .19), h = dome(p, vec2(.98, 0.), vec2(.20, .19), .22); float r = smx(smx(t, a, .06), h, .04); kind = p.x < -.08 ? 1 : p.x > .86 ? 2 : 0; return r;
#endif
#ifdef LOOK_C
  float r = -1.; for (int i = 0; i < 7; i++) { float k = float(i), x = .52 - .315 * k, w = .25 - .022 * k + (i == 0 ? .05 : 0.); vec2 e = abs(p - vec2(x, .02 * k * .3 * sin(uPh))); float d = max(e.x * .95 + e.y * .62, e.y * 1.05) ; float hh = (w + .06 - d) * 1.05; if (hh > r) { r = hh; kind = i == 0 ? 0 : 1; } }
  { vec2 e = abs(p - vec2(.96, 0.)); float hh = .23 - max(e.x * .9 + e.y * .5, e.y); if (hh > r) { r = hh; kind = 2; } } return min(r, ${'.20'} + .3 * max(r - .2, 0.));
#endif
}
float seg(vec2 p, vec2 a, vec2 b, out float t){ vec2 e = b - a; t = clamp(dot(p - a, e) / dot(e, e), 0., 1.); return length(p - a - e * t); }
void feelers(vec2 s, inout vec4 A){ vec2 m = vec2(s.x, abs(s.y)); float sway = .05 * sin(uPh * 1. + 1.); vec2 a = vec2(1.14, .09), prev = a; float best = 9., bt = 0.; vec2 bd = vec2(1., 0.);
  vec2 c = ${{ a: 'vec2(1.72, .22)', b: 'vec2(1.75, .34)', c: 'vec2(1.75, .42)' }[V]}, e = ${{ a: 'vec2(1.98, 1.02 + sway)', b: 'vec2(2.32, 1.02 + sway)', c: 'vec2(2.36, .98 + sway)' }[V]};
  for (int i = 1; i <= 10; i++) { float t = float(i) / 10.; vec2 p = (1. - t) * (1. - t) * a + 2. * t * (1. - t) * c + t * t * e; float u, d = seg(m, prev, p, u); if (d < best) { best = d; bt = (float(i) - 1. + u) / 10.; bd = normalize(p - prev); } prev = p; }
#ifdef LOOK_A
  float w = .20 * sin(3.1416 * pow(bt, .7)) + .015, teeth = abs(fract(bt * 17. + best * 1.5) - .5) * 2.; float comb = smoothstep(.55, .25, teeth) * smoothstep(w + .015, w - .015, best) * step(.03, bt) * step(bt, .985); A = lay(A, vec3(.50, .40, .36) * (.8 + .4 * bt), comb * .9); A = lay(A, vec3(.62, .52, .46), smoothstep(.030, .014, best));
#endif
#ifdef LOOK_B
  A = lay(A, vec3(.09, .045, .12), smoothstep(.026, .012, best - .034 * smoothstep(.80, .95, bt))); A = lay(A, vec3(.80, .74, .88), smoothstep(.026, .012, best) * step(.5, fract(bt * 11.)) * .55);
#endif
#ifdef LOOK_C
  float w = .030 * (1. - .6 * bt); A = lay(A, mix(vec3(.55, .50, .80), vec3(.95, .93, 1.), smoothstep(w, 0., best)), smoothstep(w + .012, w - .004, best) * .92); float bead = length(m - e); A = lay(A, vec3(1., .90, .75), smoothstep(.062, .045, bead));
#endif
}
vec4 pic(vec2 s){
  vec4 A = vec4(0.), h = wing(s, 1), f = wing(s, 0); float ov = 1.;
  { vec2 o = s + vec2(.10, sign(s.y) * .02); vec4 g = wing(o, 0); ov = 1. - .42 * g.a; } A = lay(A, h.rgb * ov, h.a); A = lay(A, f.rgb, f.a); feelers(s, A);
  float hh = bodyH(s); int kd = kind;
#ifdef LOOK_A
  { float fr = vn(vec2(s.x * 6. + abs(s.y) * 5., s.y * 34.)) * .6 + vn(s * vec2(16., 60.)) * .4, a = smoothstep(-.02, .03, hh + (fr - .55) * .17); vec2 e = vec2(.012, 0.); float hx = bodyH(s + e.xy) - bodyH(s - e.xy), hy = bodyH(s + e.yx) - bodyH(s - e.yx); vec3 n = normalize(vec3(-hx / .024, 1., -hy / .024) + (vec3(fr, .5, vn(s * vec2(9., 44.) + 7.)) - .5) * vec3(1.1, 0., 1.5));
    vec3 c = vec3(.86, .82, .78); if (kd == 1) { float b = smoothstep(.35, .65, .5 + .5 * sin(s.x * 15.5 + 1.2 * abs(s.y))); c = mix(vec3(.84, .79, .76), vec3(.47, .35, .52), b * .75); } if (kd == 2) c = vec3(.78, .72, .70); c = mix(c, vec3(.52, .40, .58), smoothstep(.10, .0, abs(s.x - .80 + .25 * s.y * s.y)) * .6 * step(.2, s.x)); // (a collar)
    float nl = max(dot(n, LD), 0.); c *= (.62 + .62 * fr) * (vec3(.30, .27, .36) + vec3(1.15, 1.08, 1.) * nl); c *= .55 + .45 * smoothstep(-.05, .22, hh); A = lay(vec4(A.rgb * (1. - .35 * smoothstep(-.35, 0., hh)), A.a), c, a); // (its shadow on the wings)
    for (int i = -1; i <= 1; i += 2) { float d = length(s - vec2(1.10, .19 * float(i))); A = lay(A, vec3(.012, .008, .02) + vec3(.9) * smoothstep(.04, .015, length(s - vec2(1.08, .19 * float(i) - .03))), smoothstep(.092, .075, d)); } }
#endif
#ifdef LOOK_B
  { float fr = vn(vec2(s.x * 9., s.y * 50.)); float a = smoothstep(-.012, .012, hh + (fr - .5) * .03); vec2 e = vec2(.01, 0.); vec3 n = normalize(vec3(-(bodyH(s + e.xy) - bodyH(s - e.xy)) / .02, 1., -(bodyH(s + e.yx) - bodyH(s - e.yx)) / .02) + (vec3(fr, .5, vn(s * vec2(12., 40.))) - .5) * .5); vec3 c = vec3(.040, .016, .065); if (kd == 1) c = mix(c, vec3(.80, .75, .86), smoothstep(.30, .42, abs(fract(s.x * 3.6) - .5)) * .9); if (kd == 0) c = mix(c, vec3(.26, .10, .40), smoothstep(.09, .03, abs(abs(s.y) - .13)) * .8);
    float nl = max(dot(n, LD), 0.); c = c * (vec3(.35, .32, .42) + vec3(1.2, 1.12, 1.02) * nl) + env(reflect(vec3(0., -1., 0.), n)) * .06 + vec3(1.) * pow(max(dot(normalize(LD + vec3(0., 1., 0.)), n), 0.), 60.) * .45; A = lay(vec4(A.rgb * (1. - .3 * smoothstep(-.25, 0., hh)), A.a), c, a);
    for (int i = -1; i <= 1; i += 2) { float d = length(s - vec2(1.03, .15 * float(i))); A = lay(A, vec3(.16, .05, .07) + vec3(.9) * smoothstep(.035, .012, length(s - vec2(1.01, .15 * float(i) - .03))), smoothstep(.088, .072, d)); } }
#endif
#ifdef LOOK_C
  { float a = smoothstep(-.006, .010, hh); vec2 e = vec2(.008, 0.); vec3 n = normalize(vec3(-(bodyH(s + e.xy) - bodyH(s - e.xy)) / .016, .9, -(bodyH(s + e.yx) - bodyH(s - e.yx)) / .016)); float nl = max(dot(n, LD), 0.); vec3 r = reflect(vec3(0., -1., 0.), n); vec3 c = mix(vec3(.40, .33, .66), iris(s.x * .35 + nl * .5), .28) * (.25 + 1.0 * nl) + env(r) * .30 + vec3(1.1) * pow(max(dot(normalize(LD + vec3(0., 1., 0.)), n), 0.), 50.);
    float core = exp(-s.y * s.y / .006) * smoothstep(-2.0, -1.2, s.x) * smoothstep(.9, .5, s.x); c += vec3(1., .80, .50) * core * .75; A = lay(vec4(A.rgb * (1. - .25 * smoothstep(-.2, 0., hh)), A.a), c, a * .96);
    for (int i = -1; i <= 1; i += 2) { float d = length(s - vec2(1.04, .13 * float(i))); A = lay(A, vec3(.05, .02, .12) + vec3(.9) * smoothstep(.03, .012, length(s - vec2(1.03, .13 * float(i) - .02))), smoothstep(.060, .046, d)); } }
#endif
  return A; }
void main(){ vec4 A = vec4(0.); const int K = 3; for (int i = 0; i < K; i++) for (int j = 0; j < K; j++) { vec2 s = (q - .5) * 8. + (vec2(i, j) - float(K - 1) * .5) / float(K) * 8. / ${PX}.; s.y = -s.y; A += pic(s); } A /= float(K * K);
  if (uMode == 1) { outC = vec4(vec3(A.a), 1.); return; } vec3 c = A.a > .002 ? A.rgb / A.a : vec3(0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 8; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * PX / k), Math.ceil(PX / k) + 1, Math.ceil(PX / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

// SHELLED SHRIMP of The Salt Mirror (concepts for the owner to choose from; nothing here is installed yet). They swim in the
// brine: the deep pools and the holes in the crust. Only to look at. Three looks:
//   ?v=a  Shield Shrimp   close to Earth: a broad amber shield, a ringed tail and two long threads, a fringe of red legs
//   ?v=b  Clam Shrimp     two clear shells like a clam's, the red shrimp inside showing through
//   ?v=c  Salt Shrimp     Ithaca's own: cubes of salt grow on its back; its body is violet glass, lit from inside
//   ?f=0..15              swimming, a loop       ?px=768  the picture's width (8 x 8 units, straight down, head to the right)
// Two distance fields, ray marched one after the other: the shell (part clear), and the shrimp under it. Passes: col, mask.
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 768), F = +(Q.get('f') || 0), SS = +(Q.get('ss') || 2);
export const config = { pad: false, lights: false, w: PX, h: PX };
export default async function (L) {
  const THREE = L.THREE, ph = F / 16 * 6.28318, C = [], cap = (a, ra, b, rb, k, u0 = 0, u1 = 1) => C.push([a, ra, b, rb, k, u0, u1]);
  const thread = (P, r0, r1, n, k) => { const m = P.length - 1, at = (u) => { const i = Math.min(m - 1, Math.floor(u * m)), t = u * m - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(m, i + 2)]; return b.map((v, j) => .5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t * t * t)); };
    for (let i = 0; i < n; i++) cap(at(i / n), r0 + (r1 - r0) * i / n, at((i + 1) / n), r0 + (r1 - r0) * (i + 1) / n, k, i / n, (i + 1) / n); };
  const wag = (x) => .16 * Math.sin(ph + x * 1.1) * Math.min(1, Math.max(0, (.6 - x) / 2.4)); // (how far the tail is to a side, x along it)
  for (const s of [1, -1]) {
    if (V === 'a') { // whiskers, the fringe of legs, the two threads of the tail
      thread([[1.90, .20, .62 * s], [2.45, .16, 1.10 * s], [2.72, .12, 1.72 * s], [2.62, .08, 2.30 * s]], .045, .010, 16, 3); thread([[1.70, .20, .86 * s], [2.05, .16, 1.50 * s], [1.98, .12, 2.16 * s]], .040, .010, 14, 3); thread([[1.35, .20, 1.10 * s], [1.45, .16, 1.75 * s], [1.10, .12, 2.20 * s]], .035, .010, 12, 3);
      for (let i = 0; i < 11; i++) { const x = .80 - i * .19, z = 1.12 - .065 * i, b = Math.sin(ph * 2 - i * .55) * .13; cap([x, .12, .30 * s], .07, [x - .14 + b, .06, (.30 + z * .62) * s], .085, 2, 0, .6); cap([x - .14 + b, .06, (.30 + z * .62) * s], .085, [x - .30 + b * 1.6, .03, (.30 + z) * s], .020, 2, .6, 1); }
      const y = wag(-2.0); thread([[-2.02, .22, y + .10 * s], [-2.55, .20, wag(-2.5) + .28 * s], [-3.10, .18, wag(-3.1) + .40 * s + .10 * Math.sin(ph - 1)], [-3.72, .16, wag(-3.7) + .72 * s + .16 * Math.sin(ph - 1.6)]], .062, .012, 10, 3);
    }
    if (V === 'b') { // two branched feelers it rows with, the legs inside
      const b = .26 * Math.sin(ph); for (const [q, l] of [[.55, 1.35], [1.05, 1.15]]) { const e = [1.35, .52, .20 * s], P = [e, [e[0] + Math.cos(q - b) * l * .5 + .1, .50, e[2] + Math.sin(q - b) * l * .5 * s], [e[0] + Math.cos(q - b * 1.6) * l, .46, e[2] + Math.sin(q - b * 1.6) * l * s]]; thread(P, .052, .014, 6, 3); for (let k = 1; k < 6; k++) { const u = k / 6, c = P[1].map((v, j) => u < .5 ? P[0][j] + (v - P[0][j]) * u * 2 : v + (P[2][j] - v) * (u * 2 - 1)); cap(c, .016, [c[0] + .20, c[1], c[2] + (.16 + .06 * k / 6) * s * (q > 1 ? 1 : -.6)], .006, 3, .8, 1); } }
      for (let i = 0; i < 10; i++) { const x = .72 - i * .17, d = Math.sin(ph * 2 - i * .6) * .09; cap([x, .28, .12 * s], .06, [x - .12 + d, .22, (.46 - .018 * i) * s], .058, 2, 0, .7); cap([x - .12 + d, .22, (.46 - .018 * i) * s], .058, [x - .24 + d, .20, (.66 - .030 * i) * s], .014, 2, .7, 1); }
      thread([[-1.05, .26, .05 * s], [-1.42, .24, .10 * s], [-1.80, .22, .22 * s]], .05, .012, 4, 3);
    }
    if (V === 'c') { // long feelers, paddles down its sides, the fan of its tail
      thread([[2.05, .40, .14 * s], [2.70, .40, .42 * s + .06 * Math.sin(ph)], [3.10, .34, 1.12 * s + .10 * Math.sin(ph - .6)], [2.72, .28, 1.92 * s + .12 * Math.sin(ph - 1.2)]], .045, .010, 18, 3); thread([[2.05, .36, .10 * s], [2.72, .34, .20 * s], [3.42, .30, .40 * s + .05 * Math.sin(ph)]], .036, .010, 6, 3);
      for (let i = 0; i < 8; i++) { const x = 1.10 - i * .36, z = wag(x), r = .92 - .05 * i, b = Math.sin(ph * 2 - i * .7) * .20; cap([x, .22, z + .20 * s], .06, [x - .12 + b, .16, z + (.20 + r * .55) * s], .05, 2, 0, .5); cap([x - .12 + b, .16, z + (.20 + r * .55) * s], .06, [x - .34 + b * 1.7, .10, z + (.20 + r) * s], .115, 2, .5, 1); }
      const z = wag(-2.2); for (const a of [.18, .62]) cap([-2.25, .24, z + .06 * s], .06, [-2.25 - Math.cos(a) * .92, .20, z + Math.sin(a) * .92 * s], .155, 5, 0, 1);
    }
  }
  const N = C.length, D = new Float32Array(N * 3 * 4); C.forEach(([a, ra, b, rb, k, u0, u1], i) => { D.set([...a, ra], i * 12); D.set([...b, rb], i * 12 + 4); D.set([k, u0, u1, 0], i * 12 + 8); });
  const tex = new THREE.DataTexture(D, 3, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3, uniforms: { uT: { value: tex }, uMode: { value: 0 }, uPh: { value: ph } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uT; uniform int uMode; uniform float uPh;
#define LOOK_${V.toUpperCase()}
const int NC = ${N}; const vec3 LD = vec3(-.4915, .7884, -.3696);
float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 < .001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.) / k1; }
float wag(float x){ return .16 * sin(uPh + x * 1.1) * clamp((.6 - x) / 2.4, 0., 1.); }
int part; float seen, cube; vec3 loc;
/** The shell. */
float shell(vec3 p){
#ifdef LOOK_A
  vec3 b = p - vec3(.72, .20, 0.); float w = 1. - .20 * smoothstep(.2, 1.7, b.x) + .05 * smoothstep(0., -1.2, b.x); float d = ell(vec3(b.x, b.y, b.z / w), vec3(1.72, .66, 1.40)); d = smax(d, .02 - b.y, .06); // (open at the back, its horns to each side)
  d = smax(d, .86 - length(vec2((b.x + 1.86) * .92, b.z)), .10); float az = abs(b.z); d -= .045 * exp(-b.z * b.z / .004) * smoothstep(1.0, .4, b.x); d += .035 * exp(-pow((b.x - .74 + .42 * az * az) / .05, 2.)) + .028 * exp(-pow((b.x - .42 + .50 * az * az) / .05, 2.)) * smoothstep(1., .5, az); d -= .012 * (vn(b * 11.) - .5) ; return d;
#endif
#ifdef LOOK_B
  vec3 b = p - vec3(0., .42, 0.); float s = sign(b.z), a = .70 + .05 * sin(uPh); b.z = abs(b.z) - .02; float c = cos(a), n = sin(a); vec3 g = vec3(b.x, c * b.y + n * b.z, -n * b.y + c * b.z); g -= vec3(-.10, -.34, .50); float w = 1. + .16 * smoothstep(-1.4, .9, g.x); float d = ell(vec3(g.x, g.y / w, g.z / w), vec3(1.72, 1.12, .56)); float ring = length(vec2(g.x - .55, (g.y - .30) * 1.7)); loc = vec3(ring, g.x, g.y); d -= .012 * smoothstep(.35, 1., .5 + .5 * sin(ring * 26.)); return smax(d, -b.z, .04);
#endif
#ifdef LOOK_C
  float d = 9.; for (int i = 0; i < 10; i++) { float k = float(i); bool small = i > 5; float m = small ? k - 6. : k, x = small ? .72 - m * .62 : 1.08 - m * .54, big = small ? .115 + .05 * h1(k) : .235 + .085 * sin((m + .8) / 6. * 3.1416); float sd = small ? (mod(m, 2.) < .5 ? 1. : -1.) * (.34 + .06 * h1(k + 2.)) : (mod(m, 2.) < .5 ? .07 : -.07); vec3 c = vec3(x, small ? .40 : .50 + big * .35, wag(x) + sd); vec3 g = p - c; if (length(g) > big * 2.2 + .2) { d = min(d, length(g) - big * 1.8); continue; }
    float a = .10 + (h1(k + 21.) - .5) * .9, e = -.30 + (h1(k + 31.) - .5) * .34, o = sd * (small ? 1.6 : 3.4) + (h1(k + 51.) - .5) * .2; g.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * g.xz; g.xy = mat2(cos(e), -sin(e), sin(e), cos(e)) * g.xy; g.zy = mat2(cos(o), -sin(o), sin(o), cos(o)) * g.zy; vec3 v = abs(g) - vec3(big, big * .95, big * (.86 + .2 * h1(k + 41.))); float f = length(max(v, 0.)) + min(max(v.x, max(v.y, v.z)), 0.) - .012; if (f < d) { d = f; cube = k; loc = g / big; } } return d;
#endif
}
/** The shrimp itself. */
float map(vec3 p){ float d = 9.; part = 0; float z = p.z - wag(p.x);
#ifdef LOOK_A
  { float u = clamp((.9 - p.x) / 3.1, 0., 1.), r = mix(.46, .11, pow(u, .85)); vec3 b = vec3(p.x - clamp(p.x, -2.05, .9), p.y - .22, z); d = length(b) - r - .030 * abs(sin(p.x * 15.)) * smoothstep(.95, .5, p.x); }
  { float e = min(length(p - vec3(1.62, .86, .17)), length(p - vec3(1.62, .86, -.17))) - .10; if (e < d) { d = e; part = 6; } }
#endif
#ifdef LOOK_B
  d = ell(p - vec3(.02, .40, 0.), vec3(1.02, .26, .22)); d -= .022 * abs(sin(p.x * 17.)); d = smin(d, ell(p - vec3(1.12, .50, 0.), vec3(.42, .25, .24)), .2); d = smin(d, ell(p - vec3(1.55, .42, 0.), vec3(.26, .14, .12)), .1); { float e = length(p - vec3(1.24, .72, 0.)) - .105; if (e < d) { d = e; part = 6; } }
  { float e = 9.; for (int i = 0; i < 7; i++) { float k = float(i); e = min(e, length(p - vec3(-.10 - .17 * k, .56 - .02 * k, (h1(k + 5.) - .5) * .30)) - .10); } if (e < d) { d = e; part = 7; } }
#endif
#ifdef LOOK_C
  { float u = clamp((1.9 - p.x) / 4.1, 0., 1.), r = mix(.40, .16, u) * smoothstep(-.12, .22, u + .06); vec3 b = vec3(p.x - clamp(p.x, -2.2, 1.75), p.y - .30, z); d = length(b) - r - .028 * abs(sin(p.x * 8.7)); d = smin(d, ell(p - vec3(1.92, .34, 0.), vec3(.44, .22, .22)), .15); }
  { float e = min(length(p - vec3(1.88, .48, .24)), length(p - vec3(1.88, .48, -.24))) - .095; if (e < d) { d = e; part = 6; } }
#endif
  float l = 9.; int lp = 2; for (int i = 0; i < NC; i++) { vec4 a = texelFetch(uT, ivec2(0, i), 0), b = texelFetch(uT, ivec2(1, i), 0); vec3 e = b.xyz - a.xyz, v = p - a.xyz; float t = clamp(dot(v, e) / max(dot(e, e), 1e-6), 0., 1.), k = length((v - e * t) * vec3(1., 1.6, 1.)) - mix(a.w, b.w, t); if (k < l) { vec4 c = texelFetch(uT, ivec2(2, i), 0); l = k; lp = int(c.x + .5); seen = mix(c.y, c.z, t); } }
  if (l < d) { part = lp; return l * .62; } return min(d, l * .62); }
vec3 nS(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*shell(p+k.xyy*e) + k.yyx*shell(p+k.yyx*e) + k.yxy*shell(p+k.yxy*e) + k.xxx*shell(p+k.xxx*e)); }
vec3 nB(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 5; i++) { float h = .09 * float(i); a += k * (h - min(map(p + n * h), 9.)); k *= .72; } return clamp(1. - 1.2 * a, 0., 1.); }
float shade(vec3 p){ float t = .05, r = 1.; for (int i = 0; i < 16; i++) { float d = min(shell(p + LD * t), map(p + LD * t)); r = min(r, 7. * d / t); t += clamp(d, .05, .3); if (r < .01 || t > 2.4) break; } return clamp(r, 0., 1.); }
vec3 env(vec3 d){ float u = d.y * .5 + .5; vec3 c = mix(vec3(.06,.20,.26), vec3(.78,.88,.95), smoothstep(.3, 1., u)); float s = max(dot(d, LD), 0.); return c + vec3(1.,.96,.88) * (pow(s, 60.) * 2.4 + pow(s, 6.) * .4); }
vec4 pic(vec2 s){ vec3 rd = vec3(0., -1., 0.), ro = vec3(s.x, 1.9, s.y), p = ro, amb = vec3(.30, .38, .42), sun = vec3(1.30, 1.22, 1.08); vec4 A = vec4(0.);
  // the shrimp
  float t = 0.; bool hit = false; for (int i = 0; i < 130; i++) { p = ro + rd * t; float d = map(p); if (d < .002) { hit = true; break; } t += d * .85; if (t > 2.1) break; }
  if (hit) { map(p); int w = part; float g = seen; vec3 n = nB(p, .006), alb = vec3(.5); float ao = occ(p, n), nl = max(dot(n, LD), 0.), al = 1., gl = .5, lit = 0.; vec3 hv = normalize(LD - rd);
#ifdef LOOK_A
    if (w == 0) { float ring = abs(sin(p.x * 15.)); alb = mix(vec3(.16, .030, .012), vec3(.60, .20, .055), ring); alb = mix(alb, vec3(.68, .30, .10), smoothstep(.12, .0, abs(p.z - wag(p.x))) * .4); }
    if (w == 2) { alb = mix(vec3(.60, .045, .030), vec3(.80, .20, .12), g); al = .95 - .25 * g; } if (w == 3) alb = mix(vec3(.55, .16, .05), vec3(.80, .42, .18), g);
#endif
#ifdef LOOK_B
    if (w == 0) { alb = mix(vec3(.50, .035, .025), vec3(.82, .16, .08), abs(sin(p.x * 17.))); alb = mix(alb, vec3(.20, .05, .02), smoothstep(.05, .0, abs(p.z)) * .6 * smoothstep(1., .6, p.x)); } if (w == 2) { alb = mix(vec3(.80, .15, .08), vec3(.92, .48, .30), g); al = .9 - .3 * g; } if (w == 3) alb = mix(vec3(.62, .09, .05), vec3(.88, .36, .20), g); if (w == 7) { alb = vec3(.90, .50, .12); gl = 1.2; }
#endif
#ifdef LOOK_C
    if (w == 0) { float ring = abs(sin(p.x * 8.7)); alb = mix(vec3(.045, .020, .16), vec3(.24, .12, .52), ring); lit = .55 * smoothstep(.25, .0, abs(p.z - wag(p.x))) * ring; gl = 1.4; } if (w == 2) { alb = mix(vec3(.16, .08, .40), vec3(.40, .30, .80), g); al = .90 - .25 * g; lit = .10 + .22 * g; gl = 1.1; } if (w == 3) { alb = vec3(.30, .20, .62); lit = .2 * g; } if (w == 5) { alb = mix(vec3(.12, .06, .34), vec3(.44, .32, .84), g); al = .92 - .2 * g; lit = .28 * g; gl = 1.2; }
#endif
    if (w == 6) { alb = vec3(.008); gl = 3.; }
    vec3 c = alb * (amb * (.3 + .7 * ao) + sun * nl) + env(reflect(rd, n)) * (.03 + .4 * pow(1. - max(n.y, 0.), 4.)) * gl + vec3(1., .97, .92) * pow(max(dot(n, hv), 0.), 70.) * .5 * gl; c += vec3(.42, .22, 1.) * lit; A = vec4(c * al, al); }
  // the shell over it
  t = 0.; hit = false; for (int i = 0; i < 80; i++) { p = ro + rd * t; float d = shell(p); if (d < .002) { hit = true; break; } t += d * .8; if (t > 2.1) break; }
  if (hit) { shell(p); vec3 l = loc; float cu = cube; vec3 n = nS(p, .006), hv = normalize(LD - rd), r = reflect(rd, n); float nl = max(dot(n, LD), 0.), f = pow(1. - max(n.y, 0.), 3.), al = 1.; vec3 c = vec3(0.);
#ifdef LOOK_A
    vec3 b = p - vec3(.72, .20, 0.); float az = abs(b.z), edge = pow(1. - max(n.y, 0.), 1.2), m = fbm(b * 3.2 + 4.), veins = smoothstep(.10, .0, abs(fract(atan(az, b.x + 1.1) * 4.6 + .5 * m) - .5) - .02) * smoothstep(.35, .9, length(b.xz)); vec3 am = mix(vec3(.50, .155, .030), vec3(.23, .050, .012), smoothstep(.35, .70, m)); am = mix(am, vec3(.15, .026, .008), veins * .55); am = mix(am, vec3(.80, .42, .14), smoothstep(.10, .0, az) * .35 * smoothstep(1., .3, b.x));
    c = am * (amb * .9 + sun * nl) + vec3(.70, .34, .10) * edge * .22 + env(r) * (.035 + .5 * f); c += vec3(1., .97, .92) * pow(max(dot(n, hv), 0.), 60.) * .55; al = mix(.93, .62, smoothstep(.45, 1., edge)); float bb = smoothstep(.02, .10, az) * smoothstep(.36, .28, length(vec2(b.x - .90, az * .9))); c = mix(c, vec3(.75, .45, .20) * (.4 + nl), bb * .22); if (length(vec2(b.x - .90, az - .17)) < .115) al = .12; if (length(vec2(b.x - .62, b.z)) < .055) c = vec3(.75, .62, .40); // (its eyes, and the pale spot of a third)
#endif
#ifdef LOOK_B
    float ln = smoothstep(.55, 1., .5 + .5 * sin(l.x * 26. + .3)), edge = pow(1. - max(n.y, 0.), 1.4); vec3 pe = mix(vec3(.80, .74, .62), vec3(.70, .84, .84), .5 + .5 * sin(l.x * 3.)); c = pe * (amb * 1.1 + sun * nl * .8) + env(r) * (.10 + .75 * f); c = mix(c, vec3(.46, .20, .07) * (.4 + .9 * nl), ln * .62); c += vec3(1., .98, .95) * (pow(max(dot(n, hv), 0.), 130.) * 1.7 + pow(max(dot(n, hv), 0.), 14.) * .16); al = clamp(.09 + ln * .34 + edge * .55 + pow(max(dot(n, hv), 0.), 60.) * .8, 0., .95); float hinge = smoothstep(.07, .02, abs(p.z)) * smoothstep(1.55, 1.25, abs(p.x + .20)); c = mix(c, vec3(.52, .30, .13) * (.4 + .9 * nl), hinge * .8); al = max(al, hinge * .85);
#endif
#ifdef LOOK_C
    vec3 a = abs(l); float face = max(a.x, max(a.y, a.z)), k = a.x > a.y && a.x > a.z ? max(a.y, a.z) : a.y > a.z ? max(a.x, a.z) : max(a.x, a.y); float step1 = fract(k * 3.6), st = smoothstep(.10, .0, step1) + smoothstep(.90, 1., step1); vec3 base = mix(vec3(.40, .47, .58), vec3(.60, .58, .66), h1(cu + 7.)); float oc = 0., kk = 1.; for (int i = 1; i < 5; i++) { float h = .06 * float(i); oc += kk * (h - shell(p + n * h)); kk *= .75; } oc = clamp(1. - 2.2 * oc, 0., 1.); float sh = shade(p + n * .03); float fog = fbm(l * 2.6 + cu * 3.);
    c = base * (amb * (.35 + .65 * oc) + sun * nl * mix(.25, 1., sh)) * (.80 + .40 * fog); c = mix(c, c * .62, st * .70 * smoothstep(.98, .8, k)); c += vec3(.95) * smoothstep(.90, 1.0, k) * .20; c += vec3(.34, .20, .80) * (1. - fog) * .16 + env(r) * (.06 + .5 * f) + vec3(1.) * pow(max(dot(n, hv), 0.), 90.) * 1.3; al = .94;
#endif
    A = vec4(c * al, al) + A * (1. - al); }
  return A; }
void main(){ vec4 A = vec4(0.); for (int i = 0; i < ${SS}; i++) for (int j = 0; j < ${SS}; j++) { vec2 s = (q - .5) * 8. + (vec2(i, j) - ${((SS - 1) / 2).toFixed(2)}) / ${SS}. * 8. / ${PX}.; s.y = -s.y; A += pic(s); } A /= ${SS * SS}.;
  if (uMode == 1) { outC = vec4(vec3(A.a), 1.); return; } vec3 c = A.a > .002 ? A.rgb / A.a : vec3(0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 12; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * PX / k), Math.ceil(PX / k) + 1, Math.ceil(PX / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

// SEALS of Under the Ice (concepts for the owner to choose from; nothing here is installed yet). They swim under the ice and
// come up to breathe at the holes. Only to look at. Three looks:
//   ?v=a  Ringed Seal     close to Earth: round, silver grey, pale rings on a dark back
//   ?v=b  Lantern Seal    deep glow: sleek and nearly black, rows of small cold lights down its sides, pale eyes
//   ?v=c  Icebreaker      Ithaca's own: a hard pale plate down the back, two pairs of flippers, tusks for the ice, a broad tail
//   ?f=0..15              the swimming stroke, a loop (the hind end sweeps from side to side)      ?turn= a steady bend
//   ?px=1024              the picture's width (12 x 6 units, the seal about 10 long), straight down, head to the right
// One distance field, ray marched in its rest pose behind a bend along the spine. Passes: col, mask, light (its own lights).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 1024), F = +(Q.get('f') || 0), TURN = +(Q.get('turn') || 0);
export const config = { pad: false, lights: false, w: PX, h: PX / 2 };
// x, half width, height above its middle, middle: from the tail's root to the nose
const BODY = {
  a: [[-4.45, .12, .12, 0], [-3.95, .33, .28, 0], [-3.2, .70, .58, 0], [-2.0, 1.32, 1.08, .05], [-.6, 1.72, 1.40, .08], [.6, 1.70, 1.38, .08], [1.7, 1.36, 1.14, .06], [2.6, .98, .88, .05], [3.3, .82, .78, .06], [3.95, .80, .74, .05], [4.42, .63, .56, 0], [4.70, .46, .38, -.05], [4.80, .34, .28, -.06]],
  b: [[-4.75, .09, .09, 0], [-4.1, .25, .21, 0], [-3.2, .46, .40, 0], [-2.0, .78, .70, .04], [-.6, 1.04, .94, .06], [.7, 1.08, .96, .06], [1.8, .90, .80, .05], [2.7, .64, .60, .05], [3.4, .58, .56, .06], [4.05, .56, .52, .05], [4.6, .43, .38, 0], [4.88, .33, .28, -.05], [4.98, .24, .20, -.06]],
  c: [[-4.7, .20, .10, 0], [-4.0, .36, .26, 0], [-3.2, .60, .50, 0], [-2.0, 1.02, .90, .05], [-.6, 1.34, 1.16, .08], [.7, 1.42, 1.20, .08], [1.8, 1.24, 1.06, .08], [2.7, .98, .90, .08], [3.4, .88, .82, .08], [4.0, .78, .70, .05], [4.5, .62, .53, 0], [4.74, .48, .40, -.04], [4.84, .36, .30, -.06]],
}[V];
export default async function (L) {
  const THREE = L.THREE, n = BODY.length, N = 128, T = new Float32Array((N + 1) * 4), x0 = BODY[0][0], x1 = BODY[n - 1][0];
  const s = [0, 1, 2, 3].map((c) => BODY.slice(1).map((p, i) => (p[c] - BODY[i][c]) / (p[0] - BODY[i][0]))), sl = (c, i) => (i === 0 ? s[c][0] : i === n - 1 ? s[c][n - 2] : s[c][i - 1] * s[c][i] <= 0 ? 0 : 2 * s[c][i - 1] * s[c][i] / (s[c][i - 1] + s[c][i]));
  for (let k = 0; k <= N; k++) { const x = x0 + (x1 - x0) * k / N; let i = 0; while (i < n - 2 && x > BODY[i + 1][0]) i++; const h = BODY[i + 1][0] - BODY[i][0], t = (x - BODY[i][0]) / h; for (let c = 1; c < 4; c++) { const a = BODY[i][c], b = BODY[i + 1][c], A = sl(c, i) * h, B = sl(c, i + 1) * h; T[k * 4 + c - 1] = a + t * (A + t * (3 * (b - a) - 2 * A - B + t * (2 * (a - b) + A + B))); } }
  const tex = new THREE.DataTexture(T, N + 1, 1, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uT: { value: tex }, uMode: { value: 0 }, uJ: { value: new THREE.Vector2() }, uPh: { value: F / 16 * 6.28318 }, uTurn: { value: TURN } },
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; varying vec2 q; uniform sampler2D uT; uniform int uMode; uniform float uPh, uTurn; uniform vec2 uJ;
#define LOOK_${V.toUpperCase()}
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h3(vec3 p){ return vec3(h1(p), h1(p + 17.3), h1(p + 41.7)); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 5; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
vec3 cell(vec3 p){ vec3 i = floor(p), f = fract(p); float d = 9., e = 9., id = 0.; for (int a=-1;a<=1;a++) for (int b=-1;b<=1;b++) for (int c=-1;c<=1;c++) { vec3 o = vec3(a,b,c), r = o + .15 + .7 * h3(i + o) - f; float l = dot(r, r); if (l < d) { e = d; d = l; id = h1(i + o + 5.); } else e = min(e, l); } return vec3(sqrt(d), sqrt(e), id); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
vec3 row(float x){ float u = clamp((x - (${x0.toFixed(3)})) / ${(x1 - x0).toFixed(3)}, 0., 1.) * ${N}.; float i = floor(min(u, ${N - 1}.)); return mix(texture2D(uT, vec2((i + .5) / ${N + 1}., .5)).xyz, texture2D(uT, vec2((i + 1.5) / ${N + 1}., .5)).xyz, u - i); }
// the swimming: how far the spine lies to the side at x, more toward the tail
float bend(float x){ float u = clamp((3.2 - x) / 8.2, 0., 1.2); return ${V === 'c' ? '.34' : '.62'} * u * u * sin(uPh + 1.15 * (x + 5.) * .55) + .10 * sin(uPh + 2.6) * smoothstep(2.4, 5., x) + uTurn * (u * u * 1.6 - .1); }
float bodyD(vec3 p){ vec3 w = row(p.x); float y = p.y - w.z, h = y > 0. ? w.y : w.y * .82; vec2 e = vec2(p.z / w.x, y / h); float k = length(e); float r = k < .05 ? -min(w.x, h) : (k - 1.) / length(vec2(e.x / k / w.x, e.y / k / h)); float o = max(max(p.x - (${x1.toFixed(3)}), (${x0.toFixed(3)}) - p.x), 0.); return length(vec2(max(r, 0.), o)) + min(r, 0.); }
// a flipper: from a, along direction d (flat), \`l\` long, \`w\` half wide, fingers showing through toward its end
float leaf(vec3 p, vec3 a, float yaw, float dip, float roll, float l, float w, float th, float fingers, float fan){
  p -= a; float c = cos(yaw), s = sin(yaw); p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); c = cos(dip); s = sin(dip); p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); c = cos(roll); s = sin(roll); p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  float u = clamp(p.x / l, 0., 1.), ww = w * mix(.42, 1., smoothstep(0., .55, u)) * mix(1., fan, smoothstep(.3, 1., u)) * sqrt(max(1. - pow(max(u - .55, 0.) / .45, 3.), 0.) + .002);
  float t = th * mix(1.8, .5, u) * (1. + .55 * smoothstep(.1, .5, u) * cos(p.z / max(ww, .05) * 3.1416 * fingers)); vec3 r = vec3(p.x - clamp(p.x, 0., l), p.y, p.z); float dz = abs(r.z) - ww; vec2 g = vec2(max(dz, 0.), max(abs(r.y) - t * sqrt(max(1. - pow(clamp(abs(r.z) / max(ww, .01), 0., 1.), 4.), 0.)), 0.)); float o = length(vec3(r.x, g)); return o > 0. ? o - .012 : max(dz, abs(r.y) - t) - .012; }
int part = 0; // (0 body, 1 flipper, 2 eye, 3 plate, 4 tusk, 5 nose)
float map(vec3 p){
  float bz = bend(p.x); vec3 b = vec3(p.x, p.y, p.z - bz), m = vec3(b.x, b.y, abs(b.z)); float d = bodyD(b), fl = 9., sd = sign(b.z);
  float beat = .16 * sin(uPh + .7);
#ifdef LOOK_C
  fl = min(leaf(m, vec3(2.1, -.35, .95), 3.14159 - .80 - beat, .20, .25, 2.05, .50, .085, 4., 1.05), leaf(m, vec3(-.9, -.30, 1.0), 3.14159 - .62 + beat, .16, .25, 1.55, .40, .075, 4., 1.05));
  { vec3 t = b; t.x += 4.35; float u = clamp(-t.x / 1.35, 0., 1.), w = mix(.22, 1.18, smoothstep(0., .8, u)) * sqrt(max(1. - pow(max(u - .62, 0.) / .38, 2.6), 0.) + .002); w *= 1. - .22 * smoothstep(.5, 1., u) * (1. - smoothstep(0., .45, abs(t.z))); float th = mix(.10, .045, u) * (1. + .5 * smoothstep(.1, .5, u) * cos(atan(t.z, -t.x + .25) * 26.)); vec3 g = vec3(t.x - clamp(t.x, -1.35, .1), max(abs(t.y) - th, 0.), max(abs(t.z) - w, 0.)); fl = min(fl, length(g) - .02); }
#else
  fl = leaf(m, vec3(1.75, -.38, ${V === 'b' ? '.70' : '.92'}), 3.14159 - ${V === 'b' ? '.62' : '.78'} - beat, .22, .25, ${V === 'b' ? '2.0' : '1.75'}, ${V === 'b' ? '.40' : '.46'}, .085, 5., 1.0);
  fl = min(fl, leaf(m, vec3(-4.30, 0., .06), 3.14159 - ${V === 'b' ? '.26' : '.34'}, .0, .5 * sd * cos(uPh - 1.), ${V === 'b' ? '1.35' : '1.2'}, .24, .07, 4., 1.75));
#endif
  float e = smin(d, fl, .16); part = fl < d ? 1 : 0;
  // the head: eye sockets, the two pads the whiskers stand on, nostrils
  vec3 h = vec3(b.x, b.y, m.z); e = smax(e, -(length(h - EYE - vec3(.02, .05, .07)) - .17), .10); e = smin(e, length((vec3(b.xy, sqrt(b.z * b.z + .03)) - PAD) * vec3(1., 1.1, 1.)) - .24, .16);
  float hp = length(h - EAR) - .035; e = smax(e, -hp, .04); float no = length((h - NOSE) * vec3(.8, 1., 1.6)) - .035; e = smax(e, -no, .03);
  float ey = length(h - EYE) - EYR; if (ey < e) { e = ey; part = 2; }
#ifdef LOOK_C
  { vec3 w = row(b.x); float top = b.y - w.z, u = abs(b.z) / w.x; // the plates: a row down the back, each over the next
    float x = b.x + .25 * u * u, i = floor((x + 4.1) / .86), f = fract((x + 4.1) / .86), on = step(0., i) * step(i, 9.), lap = .085 * (1. - f) + .03; float edge = u - .66 - .10 * sin(f * 3.1416) + .20 * smoothstep(2., 3.6, b.x) + .16 * smoothstep(-2., -4., b.x);
    float pl = smax(d - lap, max(edge * w.x, -top + .12), .05); if (on > .5) { if (pl < e) part = 3; e = min(e, pl); } }
  { vec3 a = vec3(4.42, -.18, .26), c = vec3(5.30, -.10, .40), r = h - a, k = c - a; float t = clamp(dot(r, k) / dot(k, k), 0., 1.); float tu = length(r - k * t - vec3(0., .0, -.10 * sin(t * 3.1416))) - mix(.095, .018, t); if (tu < e) { e = tu; part = 4; } }
#endif
  return e; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
float shadow(vec3 p, vec3 l){ float t = .05, r = 1.; for (int i = 0; i < 22; i++) { float d = map(p + l * t); r = min(r, 7. * d / t); t += clamp(d, .04, .3); if (r < .01 || t > 4.) break; } return clamp(r, 0., 1.); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 6; i++) { float h = .09 * float(i); a += k * (h - map(p + n * h)); k *= .72; } return clamp(1. - 1.25 * a, 0., 1.); }
vec3 env(vec3 d){ float u = d.y * .5 + .5; vec3 c = mix(vec3(.04,.08,.11), vec3(.50,.66,.74), smoothstep(.3, 1., u)); float s = max(dot(d, normalize(vec3(-.5,.72,-.36))), 0.); return c + vec3(1.,.97,.9) * (pow(s, 60.) * 2.2 + pow(s, 7.) * .35); }
void main(){
  vec2 s = (q - .5 + uJ) * vec2(12., 6.); s.y = -s.y; vec3 ro = vec3(s.x, 2.2, s.y), rd = vec3(0., -1., 0.), p = ro; float t = 0.; bool hit = false; float near = 9.;
  for (int i = 0; i < 120; i++) { p = ro + rd * t; float d = map(p); near = min(near, d); if (d < .0015) { hit = true; break; } t += d * .62; if (t > 3.6) break; }
  // whiskers: fine pale hairs swept back from the pads
  float wh = 0.; { float zz = s.y - bend(s.x), sg = sign(zz); for (int k = 0; k < 7; k++) { float a = float(k) / 6., u = (PAD.x + .06 + .10 * a - s.x) / (.95 + .4 * a); if (u > 0. && u < 1.) { float z = PAD.z + .13 + (.62 - .34 * a) * pow(u, .7) * (1. - .25 * u); wh = max(wh, smoothstep(.013 * (1. - .6 * u), .003, abs(abs(zz) - z)) * (1. - u * u)); } } wh *= .6; }
  if (uMode == 1) { gl_FragColor = vec4(vec3(hit ? 1. : wh * step(.02, wh)), 1.); return; }
  if (!hit) { gl_FragColor = vec4(uMode == 2 ? vec3(0.) : vec3(.42, .46, .46), 1.); return; }
  int w = part; vec3 n = nrm(p, .006), ng = nrm(p, .05), b = vec3(p.x, p.y, p.z - bend(p.x)), Lk = normalize(vec3(-.40, .66, -.64)); vec3 rw = row(b.x); float side = abs(b.z) / max(rw.x, .05);
  float fur = vn(vec3(b.x * 9., b.y * 46., b.z * 46.)) * .6 + vn(vec3(b.x * 21., b.y * 90., b.z * 90.)) * .4; float patch1 = fbm(b * 1.1 + 3.); vec3 alb, lit = vec3(0.); float gl = .5, rough = 70.;
  if (w == 0 || w == 1) { float fw = 1.; n = normalize(n + (vec3(fur, vn(b * 60.), vn(vec3(b.x * 9., b.y * 46., b.z * 46.) + 9.)) - .5) * .11 * fw); }
#ifdef LOOK_A
  { vec3 c = cell(b * vec3(1.9, 2.15, 2.15) + (fbm(b * 2.2) - .5) * 1.1), c2 = cell(b * 3.3 + 9. + (fbm(b * 4.) - .5) * .8); float rag = vn(b * 9.) * .7 + .3 * fur, ring = smoothstep(.12, .02, abs(c.x - .30 - .10 * c.z)) * smoothstep(.15, .35, c.z) * smoothstep(.18, .62, rag + .12), dot1 = smoothstep(.34, .14, c.x) * step(.15, c.z), sp = smoothstep(.30, .10, c2.x) * step(.45, c2.z) * rag;
    float back = smoothstep(1.02, .35, side); vec3 dark = vec3(.016, .020, .024), mid = vec3(.066, .073, .076), pale = vec3(.33, .33, .30); alb = mix(pale, mix(mid, dark, .62 + .5 * (patch1 - .5)), back); alb = mix(alb, pale * .8, ring * (.35 + .65 * back) * .62); alb = mix(alb, dark, max(dot1 * .55, sp * .45) * (1. - .3 * back)); alb = mix(alb, mid * .8, smoothstep(3.2, 4.2, b.x) * .55); if (w == 1) alb = mix(dark * 1.3, mid * .8, .4 * fur); alb *= .72 + .5 * fur; gl = .7; }
#endif
#ifdef LOOK_B
  { float back = smoothstep(1.0, .3, side); alb = mix(vec3(.050, .068, .085), vec3(.010, .015, .022), back * .85 + .3 * (patch1 - .3)); alb *= .7 + .55 * fur; gl = 1.15; rough = 110.; if (w == 1) alb = vec3(.012, .018, .026) * (.7 + .6 * fur);
    // the lights: two rows a side, smaller toward the ends, and a few about the eyes
    vec3 cold = vec3(.22, .82, 1.); for (int r = 0; r < 2; r++) { float u = r == 0 ? .70 : .40, st = r == 0 ? .46 : .62, x = b.x + (r == 0 ? 0. : .2), i = floor(x / st + .5), xx = i * st - (r == 0 ? 0. : .2); if (xx > -3.9 && xx < 3.0) { vec3 ww = row(xx); float z = u * ww.x + .035 * sin(i * 2.3), sz = (r == 0 ? .072 : .045) * (.75 + .5 * h1(vec3(i, float(r), 3.))) * smoothstep(-4.4, -2., xx); float dd = length(vec2(b.x - xx, abs(b.z) - z)) ; lit += cold * (smoothstep(sz, sz * .45, dd) * 1.6 + .13 * exp(-dd * dd / (sz * sz * 7.))) * (.75 + .25 * sin(uPh + i * .6)); } }
    for (int k = 0; k < 5; k++) { vec2 c = vec2(EYE.x - .30 - .17 * float(k), EYE.z - .02 + .02 * float(k)); float dd = length(vec2(b.x, abs(b.z)) - c); lit += cold * (smoothstep(.032, .012, dd) * 1.4 + .16 * exp(-dd * dd / .006)); } if (w != 0) lit *= 0.; }
#endif
#ifdef LOOK_C
  { float back = smoothstep(1.05, .5, side); vec3 skin = mix(vec3(.205, .072, .058), vec3(.040, .058, .074), smoothstep(.95, .55, side) * .55 + .9 * (patch1 - .30)); vec3 c = cell(b * 4.2); skin *= .72 + .5 * smoothstep(.05, .25, c.y - c.x); alb = skin * (.75 + .5 * fur); if (w == 1) alb = mix(vec3(.165, .062, .052), vec3(.042, .050, .062), .30 + .5 * fur) * .9; gl = .75; }
  if (w == 3) { float f = fract((b.x + .25 * side * side + 4.1) / .86), gr = fbm(vec3(b.x * 2.4, b.y * 3., b.z * 9.)); alb = mix(vec3(.42, .385, .29), vec3(.17, .145, .105), smoothstep(.28, .62, gr) * .95); alb = mix(alb, vec3(.055, .045, .038), smoothstep(.30, .0, f) * .8 + smoothstep(.50, .68, side) * .45); alb = mix(alb, vec3(.07, .10, .085), smoothstep(.55, .72, fbm(b * 2.7 + 20.)) * .5); alb *= .85 + .3 * vn(b * 30.); gl = .55; rough = 40.; n = normalize(n + (vec3(vn(b * 26.), vn(b * 26. + 5.), vn(b * 26. + 11.)) - .5) * .22); }
  if (w == 4) { alb = mix(vec3(.50, .46, .35), vec3(.20, .14, .085), smoothstep(4.75, 4.4, b.x)); gl = 1.; }
#endif
  if (w == 2) { alb = EYC; gl = 2.6; rough = 260.; float pu = length((vec3(b.x, b.y, abs(b.z)) - EYE - vec3(.03, .12, .06)).xz * vec2(1., 1.9)); alb *= smoothstep(.028, .05, pu); }
  { float no = length(vec3(b.x, b.y, abs(b.z)) - NOSE); if (w == 0) { alb = mix(alb, vec3(.018), smoothstep(.13, .05, no)); vec3 pd = vec3(b.x, b.y, abs(b.z)) - PAD; alb = mix(alb, alb * 1.35 + .02, smoothstep(.24, .10, length(pd)) * .6); float es = length(vec3(b.x, b.y, abs(b.z)) - EYE); alb = mix(alb, alb * .35, smoothstep(.34, .16, es)); } }
  float ao = occ(p, ng), sh = shadow(p + ng * .03, Lk), nl = max(dot(n, Lk), 0.), wrap = clamp((dot(n, Lk) + .35) / 1.35, 0., 1.);
  float up = max(n.y, 0.); vec3 amb = mix(vec3(.05, .085, .11), vec3(.40, .50, .54), up * up); vec3 c = alb * (amb * (.25 + .75 * ao) + vec3(2.30, 2.20, 2.02) * (nl * .85 + wrap * .15) * mix(.16, 1., sh)); c *= .45 + .55 * smoothstep(.0, .55, n.y);
  float F = .025 + .55 * pow(1. - max(n.y, 0.), 4.); vec3 r = reflect(rd, n), hv = normalize(Lk - rd); c += env(r) * F * gl * (.3 + .7 * ao) * (.35 + .65 * step(1.5, gl)); c += vec3(1., .98, .94) * pow(max(dot(n, hv), 0.), rough) * .16 * gl * sh * (.5 + fur); c += vec3(1., .98, .94) * pow(max(dot(n, hv), 0.), rough * .16) * .022 * gl * sh * (.4 + 1.2 * fur);
  if (w == 1) c += vec3(.10, .07, .055) * alb.r * 1.5 * smoothstep(.2, .9, sh); // (light through the thin of a flipper)
  if (uMode == 2) { gl_FragColor = vec4(clamp(lit, 0., 1.), 1.); return; }
  c += lit * .9; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}`.replace(/\bEYE\b/g, { a: 'vec3(4.12, .30, .50)', b: 'vec3(4.22, .24, .40)', c: 'vec3(4.10, .32, .56)' }[V]).replace(/\bEYR\b/g, { a: '.155', b: '.165', c: '.12' }[V]).replace(/\bEYC\b/g, { a: 'vec3(.006, .007, .009)', b: 'vec3(.20, .34, .33)', c: 'vec3(.02, .012, .008)' }[V])
      .replace(/\bPAD\b/g, { a: 'vec3(4.72, -.06, .18)', b: 'vec3(4.88, -.06, .14)', c: 'vec3(4.74, -.08, .20)' }[V]).replace(/\bEAR\b/g, { a: 'vec3(3.55, .30, .62)', b: 'vec3(3.60, .26, .48)', c: 'vec3(3.4, .3, .8)' }[V]).replace(/\bNOSE\b/g, { a: 'vec3(4.93, .12, .07)', b: 'vec3(5.09, .10, .06)', c: 'vec3(4.94, .12, .08)' }[V]),
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 8, W = PX, H = PX / 2; r.autoClear = false; r.setScissorTest(true);
  const pr = r.getPixelRatio(); void pr;
  ['col', 'mask', 'light'].forEach((name, m) => { if (m === 2 && V !== 'b') return; mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * W / k), Math.floor(j * H / k), Math.ceil(W / k) + 1, Math.ceil(H / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

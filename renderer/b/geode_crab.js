// CRABS of The Geode (concepts for the owner to choose from; nothing here is installed yet). Small, glass shelled: they scrape up
// the dust of crystals. Only to look at. Three looks:
//   ?v=a  Glass Crab   close to Earth: a round clear shell, pale pink, what is inside it showing through
//   ?v=b  Geode Crab   carries half a geode for a shell: grey stone, banded at its rim, violet points inside
//   ?v=c  Amber Crab   Ithaca's own: a shell cut like a gem, orange as the heaps it feeds on, on long thin legs
//   ?f=0..15           a step to the side (the way its right hand is not: up the picture), a loop      ?do=eat  scraping up dust, a loop      ?rest=1  standing      ?px=768  the picture's width (8 x 8 units, straight down, head to the right)
// One distance field, ray marched; its glass is looked into with a second march inside the shell. Passes: col, mask.
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 768), F = +(Q.get('f') || 0), EAT = Q.get('do') === 'eat', REST = Q.get('rest') === '1', SS = +(Q.get('ss') || 2);
export const config = { pad: false, lights: false, w: PX, h: PX };
export default async function (L) {
  const THREE = L.THREE, ph = REST ? 0 : F / 16 * 6.28318, C = []; // capsules: [ax, ay, az, ra, bx, by, bz, rb], what each is
  const cap = (a, ra, b, rb, k) => C.push([a, ra, b, rb, k]);
  const K = { a: { hip: [.42, .40, 1.18], dx: .36, out: 2.05, knee: .95, up: .95, r: [.135, .115, .085, .018], yaw: [.74, .30, -.12, -.52], n: 4 }, b: { hip: [.62, .34, .92], dx: .34, out: 2.0, knee: .95, up: .80, r: [.17, .15, .11, .025], yaw: [.72, .24, -.30], n: 3 }, c: { hip: [.36, .55, .92], dx: .34, out: 2.75, knee: 1.30, up: 1.55, r: [.085, .075, .055, .012], yaw: [.74, .20, -.38], n: 3 } }[V];
  const STRIDE = .50; // (a foot goes so far out and in: the crab goes 4 x that in a loop)
  for (const s of [1, -1]) {
    for (let i = 0; i < K.n; i++) {
      const p = ph + i * 3.14159 * .9 + (s < 0 ? 1.2 : 0), still = REST || EAT, step = still ? 0 : STRIDE * Math.cos(p), lift = still ? 0 : .30 * Math.max(0, Math.sin(p)), y = K.yaw[i], d = [Math.sin(y), Math.cos(y)];
      const h = [K.hip[0] - K.dx * i, K.hip[1], (K.hip[2] - .06 * Math.abs(i - 1)) * s], at = (o, yy) => [h[0] + d[0] * o + (.16 - .20 * i) * Math.sin(o / K.out * 3.14159) * .9 - .34 * (o / K.out) ** 2.4, yy, h[2] + s * (d[1] * o) + step * (o / K.out)], len = 1 - .08 * Math.abs(i - 1.2);
      const kn = at(K.knee * len, h[1] + K.up * .55 + lift), an = at(K.knee * 1.62 * len, h[1] + K.up * .28 + lift), ft = at(K.out * len, .02 + lift * .8);
      cap(h, K.r[0], kn, K.r[1], 1); cap(kn, K.r[1] * 1.02, an, K.r[2], 1); cap(an, K.r[2], ft, K.r[3], 2);
    }
    // The claws: how far out each wrist is, and which way the claw points from it. Eating: one reaches to the floor while the other is at the mouth.
    const g = REST || EAT ? 0 : .10 * Math.sin(ph + (s > 0 ? 0 : 2)), big = V === 'b' ? (s > 0 ? 1.28 : .82) : V === 'c' ? .80 : 1, X = V === 'b' ? .30 : V === 'c' ? .12 : 0;
    const u = EAT ? .5 + .5 * Math.cos(ph + (s > 0 ? 0 : 3.14159)) : 0, k = u * u * (3 - 2 * u), pick = EAT ? .10 * Math.sin(ph * 2) : 0; // (k: 1 at the mouth)
    const w = (x, y, z) => [x + g * .4, y, z * s], e = w(1.32 + X, .52, 1.32), wr = [1.80 + X - .12 * k, .50 - (EAT ? .16 : 0) * (1 - k), 1.12 + .02 * k], an = -.38 - 1.42 * k, c = Math.cos(an), n = Math.sin(an);
    const at = (f, side, y) => w(wr[0] + (f * c - side * n), wr[1] + y, wr[2] + (f * n + side * c)); // (f along the claw, side away from the middle)
    cap(w(.80, .42, .88), .13 * big, e, .15 * big, 1); cap(e, .15 * big, at(0, 0, 0), .14 * big, 1);
    cap(at(.22, 0, .02), .24 * big, at(.53, .02, .02), .23 * big, 3); // the palm
    const o = .5 * g + pick;
    cap(at(.62, .15, .02), .135 * big, at(.84, .20 + o * .6, 0), .10 * big, 4); cap(at(.84, .20 + o * .6, 0), .10 * big, at(1.22, .13 + o, -.02), .025, 4);
    cap(at(.66, -.05, 0), .11 * big, at(.88, -.06, 0), .08 * big, 4); cap(at(.88, -.06, 0), .08 * big, at(1.17, -.02, -.02), .02, 4);
    if (V !== 'c') cap([1.02, .62, .30 * s], .05, [1.24, .82, .36 * s], .055, 5); else cap([.92, .82, .22 * s], .035, [1.16, 1.02, .30 * s], .04, 5);
  }
  const N = C.length, D = new Float32Array(N * 3 * 4); C.forEach(([a, ra, b, rb, k], i) => { D.set([...a, ra], i * 12); D.set([...b, rb], i * 12 + 4); D.set([k, 0, 0, 0], i * 12 + 8); });
  const tex = new THREE.DataTexture(D, 3, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3,
    uniforms: { uT: { value: tex }, uMode: { value: 0 } },
    vertexShader: 'out vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; precision highp sampler2D; in vec2 q; out vec4 outC; uniform sampler2D uT; uniform int uMode;
#define LOOK_${V.toUpperCase()}
const int NC = ${N}; const vec3 LD = vec3(-.4915, .7884, -.3696);
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r){ float k0 = length(p / r), k1 = length(p / (r * r)); return k0 < .001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.) / k1; }
int part; float seen;
/** Crystal points inside the geode: six sided, leaning in to its middle. */
float points(vec3 p){ float d = 9.; for (int i = 0; i < 24; i++) { float k = float(i), a = k * 2.39996, r = .90 * sqrt((k + .3) / 24.), hh = h1(vec3(k, 2., 5.)); vec3 c = vec3(cos(a) * r - .28, .42 + .42 * r * r, sin(a) * r * 1.02), u = normalize(vec3(-cos(a) * r * .55, 1., -sin(a) * r * .55)); vec3 v = p - c; float h = dot(v, u); vec3 w = v - u * h; float ln = .34 + .34 * hh, rr = .10 + .075 * h1(vec3(k, 7., 1.));
    vec3 e1 = normalize(cross(u, vec3(.3, .1, 1.))), e2 = cross(e1, u); vec2 z = vec2(dot(w, e1), dot(w, e2)); float ro = hh * 1.; z = mat2(cos(ro), -sin(ro), sin(ro), cos(ro)) * z; z = abs(z); float hx = max(z.x * .866 + z.y * .5, z.y); float s = max(max(hx - rr, (hx - rr) * .72 + (h - ln + rr * 1.1) * .69), -h - .3); d = min(d, s); } return d; }
/** The shell. */
float shell(vec3 p){
#ifdef LOOK_A
  vec3 b = p - vec3(0., .52, 0.); float w = 1. - .16 * smoothstep(.2, -1.1, b.x); float d = ell(vec3(b.x, b.y, b.z / w), vec3(1.16, .56, 1.46)); d = smax(d, -b.y - .30, .12); float az = abs(b.z); // (its front edge toothed, a groove each side of the middle)
  d -= .055 * smoothstep(.13, .0, abs(fract(az * 3.1 + .1) - .5) * .32) * smoothstep(.72, 1.0, b.x + .30 * az) * smoothstep(.25, .0, abs(b.y)); d += .030 * exp(-pow((az - .46 - .16 * b.x) / .07, 2.)) * smoothstep(.0, .3, b.y); d += .022 * exp(-pow((b.x + .12 - .2 * az * az) / .06, 2.)) * smoothstep(.1, .3, b.y); return d;
#endif
#ifdef LOOK_B
  vec3 b = p - vec3(-.28, .50, 0.); float d = ell(b, vec3(1.42, .86, 1.40)); d -= .10 * (fbm(b * 2.3 + 4.) - .5) * 2. + .03 * (vn(b * 9.) - .5); d = smax(d, -b.y - .35, .10);
  float cav = ell(b - vec3(.0, .78, 0.), vec3(1.08, .92, 1.06)) + .10 * (fbm(b * 3.1 + 9.) - .5); return smax(d, -cav, .05);
#endif
#ifdef LOOK_C
  vec3 b = p - vec3(-.02, .84, 0.); vec3 a = vec3(b.x, b.y, b.z * .86); float d = a.y - .34; float an = atan(a.z, a.x), r = length(a.xz); // cut like a gem: a flat top, two rows of faces, a row below
  float s8 = .7854, a1 = mod(an + s8 * .5, s8) - s8 * .5, a2 = mod(an, s8) - s8 * .5; float c1 = r * cos(a1), c2 = r * cos(a2); d = max(d, c1 * .52 + a.y * .854 - .74); d = max(d, c2 * .80 + a.y * .60 - .905); d = max(d, c1 - 1.045); d = max(d, c2 * .70 - a.y * .714 - .78); d = max(d, c2 * .60 - a.y * .80 - .56); return max(d, c1 * .72 - a.y * .694 - .70);
#endif
}
float map(vec3 p){ float d = 9.; part = 0;
  float bb = ${V === 'c' ? 'length(p - vec3(0., .8, 0.)) - 1.5' : 'length((p - vec3(-.1, .5, 0.)) * vec3(1., 1.2, 1.)) - 1.75'}; if (bb < .5) d = shell(p); else d = bb;
  float l = 9.; int lp = 1; for (int i = 0; i < NC; i++) { vec4 a = texelFetch(uT, ivec2(0, i), 0), b = texelFetch(uT, ivec2(1, i), 0); vec3 e = b.xyz - a.xyz, v = p - a.xyz; float t = clamp(dot(v, e) / dot(e, e), 0., 1.), k = length(v - e * t) - mix(a.w, b.w, t) - ${V === 'c' ? '.0' : '.012 * sin(t * 3.1416)'}; if (k < l) { l = k; lp = int(texelFetch(uT, ivec2(2, i), 0).x + .5); seen = t; } }
#ifdef LOOK_B
  if (bb < .3) { float c = points(p); if (c < d) { d = c; part = 6; } }
  { float fc = ell(p - vec3(.98, .42, 0.), vec3(.56, .30, .66)); if (fc < d) { d = fc; part = 7; } }
#endif
#ifdef LOOK_C
  { float bd = ell(p - vec3(.30, .52, 0.), vec3(.86, .26, .60)); if (bd < d) { d = bd; part = 7; } }
#endif
  if (l < d) { part = lp; } return ${V === 'c' ? 'min(d, l)' : 'part == 0 || part == 1 ? smin(d, l, .05) : min(d, l)'}; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
vec3 nsh(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*shell(p+k.xyy*e) + k.yyx*shell(p+k.yyx*e) + k.yxy*shell(p+k.yxy*e) + k.xxx*shell(p+k.xxx*e)); }
float shadow(vec3 p){ float t = .05, r = 1.; for (int i = 0; i < 18; i++) { float d = map(p + LD * t); r = min(r, 7. * d / t); t += clamp(d, .05, .3); if (r < .01 || t > 3.) break; } return clamp(r, 0., 1.); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 5; i++) { float h = .10 * float(i); a += k * (h - map(p + n * h)); k *= .72; } return clamp(1. - 1.2 * a, 0., 1.); }
vec3 env(vec3 d){ float u = d.y * .5 + .5; vec3 c = mix(vec3(.10,.07,.15), vec3(.72,.68,.80), smoothstep(.3, 1., u)); float s = max(dot(d, LD), 0.); return c + vec3(1.,.95,.86) * (pow(s, 60.) * 2.4 + pow(s, 6.) * .4); }
/** Grains of crystal dust: how bright the nearest is, and how far its edge. */
vec2 grain(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), k = i + o; vec3 v = o + .15 + .7 * vec3(h1(k), h1(k + 17.), h1(k + 31.)) - f; float d = dot(v, v); if (d < a) { b = a; a = d; id = h1(k + 5.); } else if (d < b) b = d; } return vec2(id, sqrt(b) - sqrt(a)); }
/** Looking into the glass shell from p along rd: how thick it is (w), and what is in it. */
vec4 inside(vec3 p, vec3 rd, vec3 n){ vec3 r = refract(rd, n, 1. / 1.42); vec3 o = p + r * .02; float t = 0.; vec3 c = vec3(0.); float a = 0.;
#ifdef LOOK_A
  for (int i = 0; i < 62; i++) { vec3 g = o + r * t; if (shell(g) > 0.) break; float az = abs(g.z);
    float dust = ell(g - vec3(-.18, .50, 0.), vec3(.46, .24, .40)), gill = max(ell(g - vec3(-.02, .46, 0.) - vec3(0., 0., sign(g.z) * .80), vec3(.62, .20, .34)), .0 - .045 + abs(fract(g.x * 5.5 + az * 1.6) - .5) * .16), hrt = ell(g - vec3(-.62, .62, 0.), vec3(.17, .11, .24)), brn = ell(g - vec3(.62, .60, 0.), vec3(.20, .12, .34));
    if (dust < .0) { vec2 gr = grain(vec3(g.x, dust * .6, g.z) * 13.); vec3 k = mix(vec3(.20, .06, .44), vec3(.86, .66, 1.), gr.x * gr.x) * (.55 + .45 * smoothstep(.02, .14, gr.y)) + vec3(.9, .8, 1.) * step(.90, gr.x) * .5; float w = .62 * smoothstep(.0, -.02, dust) * (1. - a); c += k * w; a += w; } if (gill < .01) { float w = .30 * smoothstep(.01, -.02, gill) * (1. - a); c += vec3(.90, .34, .42) * w; a += w; } if (hrt < 0.) { float w = .4 * (1. - a); c += vec3(.86, .20, .30) * w; a += w; } if (brn < 0.) { float w = .22 * (1. - a); c += vec3(.95, .80, .72) * w; a += w; } if (a > .97) break; t += .020; }
#endif
#ifdef LOOK_C
  for (int k = 0; k < 3; k++) { float s = .03; for (int i = 0; i < 40; i++) { float d = -shell(o + r * s); if (d < .002) break; s += max(d, .008); } t += s; vec3 g = o + r * s, m = -nsh(g, .01); float w = (k == 0 ? .52 : k == 1 ? .30 : .18); vec3 out1 = refract(r, m, 1.42); vec3 lit = dot(out1, out1) > .1 ? env(vec3(out1.x, abs(out1.y), out1.z)) * .85 + .10 : vec3(.0); c += (dot(out1, out1) > .1 ? lit : env(reflect(r, m)) * .9) * w; r = reflect(r, m); o = g + r * .02; }
  { vec3 g = p + refract(rd, n, 1. / 1.42) * .45; float core = exp(-dot((g - vec3(-.05, .62, 0.)) * vec3(1.2, 1., 1.5), (g - vec3(-.05, .62, 0.)) * vec3(1.2, 1., 1.5)) / .05); c += vec3(1., .72, .30) * core * .30; }
#endif
  return vec4(c, ${V === 'a' ? 'a' : 't'}); }
vec4 pic(vec2 s){ vec3 ro = vec3(s.x, 2.6, s.y), rd = vec3(0., -1., 0.), p = ro; float t = 0.; bool hit = false; for (int i = 0; i < 90; i++) { p = ro + rd * t; float d = map(p); if (d < .002) { hit = true; break; } t += d * .85; if (t > 2.7) break; }
  if (!hit) return vec4(0.); int w = part; float sg = seen; vec3 n = nrm(p, .006), ng = nrm(p, .04); float ao = occ(p, ng), sh = shadow(p + ng * .03), nl = max(dot(n, LD), 0.); vec3 hv = normalize(LD - rd), r = reflect(rd, n), alb = vec3(.5); float al = 1., gl = .6, ro2 = 90.; vec3 c = vec3(0.);
#ifdef LOOK_A
  float f = .04 + .96 * pow(1. - max(n.y, 0.), 3.2); float mot = fbm(p * 5. + 2.); vec3 rose = mix(vec3(.95, .70, .76), vec3(.78, .36, .54), smoothstep(.40, .70, mot) * .55);
  if (w == 0 || w == 7) { vec4 g = inside(p, rd, n); float edge = pow(1. - max(n.y, 0.), 1.3); vec3 glass = rose * (.42 + .75 * nl * mix(.4, 1., sh)) ; c = mix(glass * .92 + vec3(.07, .02, .035), g.rgb / max(g.w, .01) * (.45 + .60 * nl), g.w * .86); c = mix(c, vec3(.90, .42, .58) * (.28 + .85 * nl), edge * .70); c += vec3(.75, .45, .62) * smoothstep(.62, .75, vn(p * 13.)) * .10; al = .80 + .20 * max(edge, g.w); }
  else { float joint = smoothstep(.12, .02, min(sg, 1. - sg)); vec3 k = w == 2 ? mix(rose, vec3(.56, .24, .46), sg) : w == 4 ? mix(rose, vec3(.46, .18, .42), sg * .8) : rose; k = mix(k, vec3(.60, .28, .48), joint * .5); float rm = pow(1. - max(n.y, 0.), 1.2); c = mix(k, vec3(.72, .22, .42), rm * .75) * (.17 + .92 * nl * nl * mix(.25, 1., sh)) * (.45 + .55 * ao) + vec3(1., .85, .88) * .16 * pow(max(n.y, 0.), 14.); al = w == 2 ? .94 : .90; }
  if (w == 5) { c = sg > .55 ? vec3(.02, .01, .03) : rose * .6; al = 1.; } c += env(r) * f * .75 * (.4 + .6 * ao) + vec3(1., .97, .95) * (pow(max(dot(n, hv), 0.), 160.) * 1.7 * sh + pow(max(dot(n, hv), 0.), 18.) * .10);
#endif
#ifdef LOOK_B
  vec3 b = p - vec3(-.28, .50, 0.); float f = .03 + .5 * pow(1. - max(n.y, 0.), 4.);
  if (w == 0) { float cav = ell(b - vec3(.0, .78, 0.), vec3(1.08, .92, 1.06)) + .10 * (fbm(b * 3.1 + 9.) - .5), rough = fbm(b * 7.); alb = mix(vec3(.085, .075, .085), vec3(.30, .265, .275), smoothstep(.30, .70, rough)); alb = mix(alb, vec3(.40, .36, .34), smoothstep(.60, .75, fbm(b * 3. + 30.)) * .6); float k = cav + .03 * (vn(b * 8.) - .5);
    float band = smoothstep(.27, .22, k); vec3 ag = mix(vec3(.80, .77, .80), vec3(.38, .30, .46), smoothstep(.35, .65, .5 + .5 * sin(k * 62.))); ag = mix(ag, vec3(.62, .36, .22), smoothstep(.17, .20, k) * .75); ag = mix(ag, vec3(.42, .22, .72), smoothstep(.045, .01, k)); alb = mix(alb, ag, band); gl = .25 + band * .9; ro2 = 30. + band * 80.; n = normalize(n + (vec3(vn(p * 26.), .5, vn(p * 26. + 9.)) - .5) * .5 * (1. - band)); nl = max(dot(n, LD), 0.); }
  else if (w == 6) { float hgt = smoothstep(.35, 1.15, p.y); alb = mix(vec3(.070, .016, .21), vec3(.50, .27, .88), hgt * hgt); gl = 3.2; ro2 = 90.; }
  else if (w == 7) { alb = vec3(.20, .12, .22) * (.7 + .6 * fbm(p * 8.)); }
  else { float m = fbm(p * 6. + 3.); alb = mix(vec3(.245, .175, .275), vec3(.44, .36, .42), smoothstep(.4, .7, m)); alb = mix(alb, vec3(.68, .60, .66), smoothstep(.13, .03, min(sg, 1. - sg)) * .6); if (w == 2) alb = mix(alb, vec3(.13, .05, .22), sg * .9); if (w == 4) alb = mix(alb, vec3(.30, .13, .52), .35 + .5 * sg); if (w == 3) alb = mix(alb, vec3(.52, .44, .50), .35); alb *= .75 + .5 * vn(p * 24.); gl = .8; }
  if (w == 5) { alb = sg > .5 ? vec3(.015, .01, .02) : vec3(.35, .22, .40); gl = 2.; } c = alb * (vec3(.34, .30, .42) * (.25 + .75 * ao) + vec3(1.55, 1.46, 1.32) * nl * mix(.14, 1., sh)); c += env(r) * f * gl + vec3(1., .97, .94) * pow(max(dot(n, hv), 0.), ro2) * .45 * gl * sh;
  if (w == 6) c += vec3(.34, .14, .66) * (.06 + .30 * smoothstep(.55, 1.2, p.y));
#endif
#ifdef LOOK_C
  float f = .05 + .95 * pow(1. - max(n.y, 0.), 3.); vec3 amb = vec3(1., .56, .17);
  if (w == 0) { vec4 g = inside(p, rd, n); vec3 tint = exp(-vec3(.10, .62, 1.75) * (.55 + g.w * .55)); c = pow(g.rgb * tint * 1.55, vec3(1.25)) * (.42 + 1.05 * h1(floor(n * 5.3 + 20.))) + amb * .05; vec2 k = vec2(1., -1.) * .022; vec3 n2 = nsh(p + vec3(k.x, 0., 0.), .006), n3 = nsh(p + vec3(0., 0., k.x), .006); float ed = clamp(length(n2 - n) + length(n3 - n), 0., 1.); c += vec3(1., .80, .48) * ed * .30; c += env(r) * f * .9; al = .95; }
  else if (w == 7) { alb = vec3(.34, .13, .05); c = alb * (.3 + 1.1 * nl * mix(.2, 1., sh)) * (.4 + .6 * ao) + env(r) * f * .5; }
  else { vec3 k = mix(vec3(.93, .66, .40), vec3(.80, .26, .05), w == 2 ? sg : w == 4 ? .35 + .6 * sg : .25 + .3 * smoothstep(.15, .0, min(sg, 1. - sg))); if (w == 2) k = mix(k, vec3(.24, .06, .02), smoothstep(.55, 1., sg)); k *= vec3(1., .90, .78); float rm = pow(1. - max(n.y, 0.), 1.2); c = mix(k, vec3(.62, .20, .03), rm * .8) * (.15 + .95 * nl * nl * mix(.25, 1., sh)) * (.5 + .5 * ao) + env(r) * f * .5; al = .95; }
  if (w == 5) { c = sg > .5 ? vec3(.02, .008, .004) : vec3(.6, .28, .08); al = 1.; } c += vec3(1., .96, .90) * (pow(max(dot(n, hv), 0.), 110.) * 1.5 * sh);
#endif
  return vec4(c * al, al); }
void main(){ vec4 A = vec4(0.); for (int i = 0; i < ${SS}; i++) for (int j = 0; j < ${SS}; j++) { vec2 s = (q - .5) * 8. + (vec2(i, j) - ${((SS - 1) / 2).toFixed(2)}) / ${SS}. * 8. / ${PX}.; s.y = -s.y; A += pic(s); } A /= ${SS * SS}.;
  if (uMode == 1) { outC = vec4(vec3(A.a), 1.); return; } vec3 c = A.a > .002 ? A.rgb / A.a : vec3(0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); outC = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 12; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * PX / k), Math.ceil(PX / k) + 1, Math.ceil(PX / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

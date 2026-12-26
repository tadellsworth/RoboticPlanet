// The trunks of the Giant Forest's trees (see bigtree.js, whose looks a, b and c these are; look b is in the game).
// Ray marched, for the bark. Seen as the terrain is: heights shifted up the screen by cot 57 degrees. One unit is one tile.
//   ?c=base   6 x 7 tiles: the foot of a standing tree, its roots, the trunk fading out as it goes up out of the picture
//   ?c=stump  6 x 7 tiles: the same foot, burnt through at the height of a robot, its rings showing
//   ?c=log    14 x 7 tiles: a fallen one, its torn roots at the left, its broken boughs at the right (bigtree.js c=leaves lies over them)
// Passes: col, mask (the base's fades with height), shade (its shadow on the ground), light (look c's veins).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', C = Q.get('c') === 'stump' ? 'base' : Q.get('c') || 'base', STUMP = Q.get('c') === 'stump', PPT = +(Q.get('ppt') || 128), [TW, TH] = C === 'base' ? [6, 7] : [14, 7];
export const config = { pad: false, lights: false, w: TW * PPT, h: TH * PPT };
export const BOUGHS = [[0.6, 1, 1.5], [1.5, -1, 1.9], [2.3, 1, 2.1], [2.9, -1, 1.9], [3.4, 0.42, 2.4], [3.4, -0.4, 2.3], [3.5, 0.05, 2.2]]; // x of the foot, side, length
export default async function (L) {
  const THREE = L.THREE, w = TW * PPT, h = TH * PPT; L.seed(77 + V.charCodeAt(0)); const R = (a, b) => a + (b - a) * L.rnd(), f = (x) => (Number.isInteger(+x.toFixed(4)) ? x.toFixed(1) : x.toFixed(4)), v3 = (a) => `vec3(${a.map(f).join(',')})`;
  const lim = []; // tapered, bent limbs: a, bend, b, r0, r1
  if (C === 'base') for (let k = 0; k < 8; k++) { const a = (k + R(-0.25, 0.25)) / 8 * 6.283, l = R(1.75, 2.6), b = a + R(-0.45, 0.45), r = R(0.26, 0.42); lim.push([[Math.cos(a) * 0.72, 0.55, Math.sin(a) * 0.72], [Math.cos(a) * 1.35, 0.16, Math.sin(a) * 1.35], [Math.cos(b) * l, -0.10, Math.sin(b) * l], r, 0.05]); }
  else { for (let k = 0; k < 15; k++) { const a = -0.5 + (k + R(-0.3, 0.3)) / 15 * 4.2, d = R(0.5, 0.75), l = R(0.8, 1.6), y = Math.max(0.05, 0.85 + Math.sin(a) * d), z = Math.cos(a) * d; lim.push([[-5.1, y, z], [-5.55 - R(0, 0.25), Math.max(0.06, y + Math.sin(a) * l * 0.4), z + Math.cos(a) * l * 0.5], [-5.5 - R(0, 0.5), Math.max(0.0, y + Math.sin(a) * l * 0.7 - 0.15), z + Math.cos(a) * l * 1.05], R(0.13, 0.21), 0.02]); }
    for (const [x, s, l] of BOUGHS) { const one = Math.abs(s) === 1; lim.push([[x, 0.6, s * 0.25], [x + l * 0.45, 0.62, s * l * (one ? 0.42 : 0.8)], [x + l * (one ? 0.72 : 1), 0.25, s * l * (one ? 0.95 : 1.6)], 0.27, 0.06]); } }
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uMode: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }', fragmentShader: `
precision highp float; varying vec2 q; uniform int uMode;
#define LOOK_${V.toUpperCase()}
#define ${C.toUpperCase()}
const float K = .6494; const vec3 SUN = vec3(-.52, .76, -.40);
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec2 h2(vec2 p){ vec3 a = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ return vn(p)*.5 + vn(p*2.03+7.)*.26 + vn(p*4.1+3.)*.15 + vn(p*8.2)*.09; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h*h*h*k/6.; }
// a bent, tapered limb: distance, and in uv: round it, along it
float limb(vec3 p, vec3 a, vec3 m, vec3 b, float r0, float r1, out vec2 uv){ float best = 1e3; vec3 A = a; float t0 = 0.; uv = vec2(0.); for (int i = 1; i <= 5; i++) { float t = float(i) / 5.; vec3 B = mix(mix(a, m, t), mix(m, b, t), t); vec3 e = B - A, d = p - A; float h = clamp(dot(d, e) / dot(e, e), 0., 1.); vec3 o = d - e * h; float tt = mix(t0, t, h), r = mix(r0, r1, pow(tt, .8)), D = length(o) - r; if (D < best) { best = D; vec3 n = normalize(e), s = normalize(cross(n, vec3(.02, 1., .03))), u = cross(s, n); uv = vec2(atan(dot(o, s), dot(o, u)) * (r + .08), tt * length(b - a) * 1.1); } A = B; t0 = t; } return best; }
// bark: x how high it stands (0 the bottom of a furrow, 1 the top), y a plate's own number, z the light in a vein
vec3 bark(vec2 u, float seed){ u *= 1.45;
#ifdef LOOK_B
  float w = fb(vec3(u.x * 1.6, u.y * .55, seed)); float a = u.x * 5.2 + (w - .5) * 5.5; float r1 = abs(fract(a) - .5) * 2., r2 = abs(fract(a * 2.3 + .3 + (vn(vec3(u.x * 5., u.y * 1.3, seed + 4.)) - .5) * 2.2) - .5) * 2.; float f = smoothstep(.04, .62, r1) * (.62 + .38 * smoothstep(.0, .5, r2)); float fib = vn(vec3(u.x * 46., u.y * 3.2, seed)) * .6 + vn(vec3(u.x * 90., u.y * 7., seed)) * .4; return vec3(f * .82 + .18 * fib, h1(vec3(floor(a), 1., seed)), 0.);
#endif
#ifdef LOOK_A
  vec2 p = vec2(u.x * 4.6, u.y * 2.1); p += (vec2(vn(vec3(p * .9, seed)), vn(vec3(p * .9, seed + 9.))) - .5) * 1.5; vec2 i = floor(p), f = fract(p); float d1 = 9., d2 = 9.; vec2 id = vec2(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g + seed * 7.) * .85 + .07; vec2 r = g + o - f; r.y *= .8; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d; } float e = sqrt(d2) - sqrt(d1); float gr = vn(vec3(u.x * 38., u.y * 9., seed)) * .6 + vn(vec3(u.x * 70., u.y * 26., seed)) * .4; return vec3(smoothstep(.02, .34, e) * (.80 + .2 * gr) - .10 * gr, h1(vec3(id, seed)), 0.);
#endif
#ifdef LOOK_C
  float w = fb(vec3(u.x * 1.2, u.y * .7, seed)); float a = u.x * 2.7 + (w - .5) * 5.; float r1 = abs(fract(a) - .5) * 2.; float ring = sin(u.y * 26. + 5. * fb(vec3(u.x * 1.5, u.y * 2., seed + 2.))); float v = smoothstep(.12, .0, r1); return vec3(smoothstep(.0, .34, r1) * .8 + .1 * ring * smoothstep(.2, .6, r1) + .1 * vn(vec3(u * 24., seed)), h1(vec3(floor(a), 3., seed)), v * smoothstep(.35, .7, vn(vec3(u.x * 1.5, u.y * 1.1, seed + 5.))));
#endif
}
const float AMP = ${{ a: '.062', b: '.080', c: '.050' }[V]};
vec2 UV; float WHO; // the bark's own place on what is nearest
float shape(vec3 p){ float d; vec2 u; WHO = 0.;
#ifdef BASE
  { float a = atan(p.z, p.x), y = max(p.y, 0.); float fl = .55 * exp(-y * 1.6) + .10 * exp(-y * .5), r = .86 + fl * (.72 + .28 * sin(a * 8. + 1.3)) + .05 * (vn(vec3(cos(a) * 1.4, y * .7, sin(a) * 1.4)) - .5); d = (length(p.xz) - r) * .82; UV = vec2(a * .95, p.y); }
#else
  { float t = clamp((p.x + 5.2) / 9.2, 0., 1.), r = mix(.86, .42, t) + .20 * exp(-t * 14.); vec2 o = vec2(p.y - .80 + .30 * t, p.z - .05 * sin(p.x * .9)); d = length(o) - r; float brk = .22 * (vn(vec3(o * 7., 3.)) - .5); d = max(d, p.x - 3.9 + brk * 2.); float cap = -5.2 - p.x - .10 * vn(vec3(o * 5., 1.)) ; d = max(d, cap); UV = vec2(atan(o.y, o.x) * .74, p.x); if (cap > -.05) WHO = 50.; }
#endif
  float e; vec2 k;
${lim.map(([a, m, b, r0, r1], i) => `  e = limb(p, ${v3(a)}, ${v3(m)}, ${v3(b)}, ${f(r0)}, ${f(r1)}, k); if (e < d) { UV = k; WHO = ${i + 1}.; } d = smin(d, e, ${C === 'base' ? '.34' : '.16'});`).join('\n')}
${STUMP ? '  { float cut = (p.y - .82 - .16 * (vn(vec3(p.xz * 2.1, 5.)) - .5) - .16 * p.x) * .9; if (cut > d) { d = cut; WHO = 60.; } }\n' : ''}  return d; }
float map(vec3 p, bool fine){ float d = shape(p); if (d > .22) return d - AMP * .5; vec3 b = bark(UV, WHO * 1.7 + 1.); float soil = 0.;
${STUMP ? '  if (WHO > 59.) return d - .035 * (vn(vec3(p.xz * 9., 2.)) - .5) - .015 * vn(vec3(p.xz * 40., 2.));\n' : ''}#ifdef LOG
  if (WHO > 49.) return d - .12 * fb(p * 5.);
#endif
  return d - AMP * (WHO > .5 ? .62 : 1.) * (b.x - .5); }
void main(){ vec2 s = (q - .5) * vec2(${f(TW)}, ${f(TH)}); s.y = -s.y; ${C === 'base' ? 's.y -= 1.15;' : ''}
  vec3 rd = -normalize(vec3(0., 1., K)); float top = ${C === 'base' ? '4.6' : '2.4'}; vec3 ro = vec3(s.x, top, s.y + K * top); float t = 0.; bool hit = false; float tg = top / -rd.y;
  for (int i = 0; i < 170; i++) { vec3 p = ro + rd * t; float d = map(p, true); if (d < .0016) { hit = true; break; } t += d * .62; if (t > tg + .02) break; }
  vec3 g = ro + rd * tg;
  if (uMode == 2) { // the shadow on the ground
    float sh = 1., st = .03; vec3 p = g; for (int i = 0; i < 60; i++) { float d = shape(p + SUN * st); sh = min(sh, 9. * d / st); st += clamp(d, .02, .25); if (sh < .02 || st > ${C === 'base' ? '1.1' : '5.'}) break; } sh = clamp(sh, 0., 1.); float ao = clamp(shape(g + vec3(0., .02, 0.)) / .55, 0., 1.); gl_FragColor = vec4(vec3(1. - (.35 + .65 * sh) * mix(.45, 1., ao)), 1.); return; }
  if (!hit) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 p = ro + rd * t; float fade = ${C === 'base' ? '1. - smoothstep(1.5, 3.9, p.y)' : '1.'}; if (uMode == 1) { gl_FragColor = vec4(vec3(fade), 1.); return; }
  shape(p); vec2 U = UV; float W = WHO; vec3 b = bark(U, W * 1.7 + 1.); vec2 e = vec2(.0045, 0.); vec3 n = normalize(vec3(map(p + e.xyy, true) - map(p - e.xyy, true), map(p + e.yxy, true) - map(p - e.yxy, true), map(p + e.yyx, true) - map(p - e.yyx, true)));
  float fz = fb(p * 3.); vec3 alb;
#ifdef LOOK_A
  alb = mix(vec3(.028, .022, .017), mix(vec3(.125, .104, .080), vec3(.195, .170, .135), b.y), smoothstep(.05, .85, b.x)) * (.8 + .4 * vn(p * 22.)); vec3 ms = mix(vec3(.016, .030, .008), vec3(.070, .098, .024), vn(p * 34.) * .6 + .4 * vn(p * 9.)); float mk = .92 * smoothstep(.46, .64, fz + .20 * n.y - .11 + ${C === 'base' ? '.12 * exp(-p.y)' : '0.'}); vec3 li = vec3(0.);
#endif
#ifdef LOOK_B
  alb = mix(vec3(.040, .012, .006), mix(vec3(.24, .085, .040), vec3(.36, .150, .078), b.y), smoothstep(.05, .9, b.x)) * (.75 + .5 * vn(vec3(U.x * 30., U.y * 3., 2.))); vec3 ms = mix(vec3(.018, .030, .010), vec3(.060, .086, .026), vn(p * 30.)); float mk = smoothstep(.56, .70, fz + .16 * n.y - .06 + ${C === 'base' ? '.12 * exp(-p.y * 1.4)' : '0.'}) * .9; vec3 li = vec3(0.);
#endif
#ifdef LOOK_C
  alb = mix(vec3(.012, .016, .026), mix(vec3(.070, .062, .105), vec3(.115, .100, .150), b.y), smoothstep(.05, .9, b.x)) * (.8 + .4 * vn(p * 18.)); vec3 ms = mix(vec3(.018, .060, .060), vec3(.05, .16, .14), vn(p * 24.)); float mk = smoothstep(.56, .70, fz + .10 * n.y) * .8; vec3 li = vec3(.06, .95, .86) * b.z;
#endif
  float rough = 0.;
#ifdef LOG
  if (W > 49.) { alb = mix(vec3(.022, .014, .009), vec3(.085, .055, .034), fb(p * 7.)); mk = 0.; li *= 0.; }
  if (p.x > 3.72 && W < .5) { alb = vec3(.42, .27, .13) * (.6 + .6 * vn(vec3(p.x * 4., p.yz * 30.))); mk = 0.; }
#endif
  ${STUMP ? `if (W > 59.) { float q = length(p.xz + .10 * (vec2(vn(vec3(p.xz * 2., 1.)), vn(vec3(p.xz * 2., 8.))) - .5)), ring = .5 + .5 * sin(q * 74. + 5. * vn(vec3(p.xz * 3., 4.))); float crack = smoothstep(.05, .0, abs(fract(atan(p.z, p.x) * 1.27 + .3 * vn(vec3(p.xz * 4., 7.))) - .5) * q) * smoothstep(.15, .5, q);
    alb = mix(vec3(.22, .125, .058), vec3(.11, .052, .024), ring * .8) * (.75 + .5 * vn(vec3(p.xz * 26., 3.))); alb = mix(alb, vec3(.10, .05, .03), crack * .8); alb = mix(alb, vec3(.030, .022, .018), smoothstep(.50, .92, q + .30 * (fb(p * 5.) - .5))); mk = 0.; }` : ''}
  alb = mix(alb, ms, clamp(mk, 0., 1.)); if (uMode == 3) { gl_FragColor = vec4(li * (1. - mk) * fade, 1.); return; }
  float dif = max(dot(n, SUN), 0.), sh = 1., st = .025; if (dif > 0.) for (int i = 0; i < 46; i++) { float d = map(p + n * .01 + SUN * st, false); sh = min(sh, 11. * d / st); st += clamp(d, .018, .22); if (sh < .02 || st > 4.) break; } sh = clamp(sh, 0., 1.);
  float ao = 0., sc = 1.; for (int i = 1; i <= 5; i++) { float hh = .045 * float(i * i) * .5; ao += (hh - map(p + n * hh, false)) * sc; sc *= .72; } ao = clamp(1. - 1.9 * ao, .12, 1.) * mix(.45, 1., smoothstep(.0, .55, b.x)) * mix(.55, 1., smoothstep(-.02, .5, p.y));
  vec3 c = alb * (vec3(1., .93, .80) * 4.4 * dif * sh + (mix(vec3(.13, .16, .11), vec3(.62, .82, .95), n.y * .5 + .5)) * 1.05 * ao); float sp = pow(max(dot(n, normalize(SUN - rd)), 0.), 24.) * sh * ${V === 'c' ? '.30' : '.05'}; c += sp; c += li * .35;
  c = c / (1. + c * .28); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam); const r = L.getRenderer(), k = 8; r.autoClear = false; r.setScissorTest(true);
  for (const [name, m] of [['col', 0], ['mask', 1], ['shade', 2], ...(V === 'c' ? [['light', 3]] : [])]) { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * w / k), Math.floor(j * h / k), Math.ceil(w / k) + 1, Math.ceil(h / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); }
  quad.visible = false; r.setScissorTest(false);
}

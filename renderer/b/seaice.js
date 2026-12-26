// The ice of the second ocean map, Under the Ice (IDEAS.md): the heaps that wall the sea bed and the plates that fall from
// the ceiling, seen as the terrain is (straight down for the ground, heights shifted up the screen by cot 57 degrees). It is
// ray marched, because ice is its inside: how thick it is where the eye goes through gives its colour, and the bubbles,
// veins and cracks are in it, not on it. Plain light, as the ground's art is: the game's own sea light darkens it.
//   ?v=a  Blue Glacier   big worn blocks with scalloped sides, clear and deep blue
//   ?v=b  White Pack     thin sharp plates shoved up over one another, white with bubbles and snow
//   ?v=c  Bottle Green   old upright prisms, dark green with bands of silt
//   ?c=heap&n=1..6       a piece of a wall, 5 x 5 tiles of picture, itself about 2.6 across
//   ?c=slab&n=1..3       a plate that has come down and broken, 7 x 6 tiles of picture, itself about 4.6 across
//   ?c=bits&n=1..4       a few lumps, 2 x 2 tiles of picture
// Passes: col (opaque), mask (where it is), shade (its shadow and contact on the sea bed), core (the light inside it).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', C = Q.get('c') || 'heap', NO = +(Q.get('n') || 1);
const PPT = +(Q.get('ppt') || 192), K = 1 / Math.tan(57 * Math.PI / 180);
const [TW, TH] = { heap: [5, 5], slab: [7, 6], bits: [2, 2] }[C];
export const config = { pad: false, lights: false, w: TW * PPT, h: TH * PPT };
const LOOK = {
  a: { absorb: [1.45, 0.42, 0.20], scat: [0.50, 0.80, 0.95], dens: 0.6, frost: 0.62, round: 0.035, scallop: 0.075, chip: 0.022, bubbles: 0.5, veins: 0.9, silt: 0, body: [0.10, 0.42, 0.62], gloss: 1 },
  b: { absorb: [0.75, 0.30, 0.16], scat: [0.86, 0.95, 1.0], dens: 2.3, frost: 0.86, round: 0.02, scallop: 0, chip: 0.022, bubbles: 1, veins: 0.6, silt: 0, body: [0.46, 0.62, 0.72], gloss: 0.55 },
  c: { absorb: [1.75, 0.62, 0.95], scat: [0.42, 0.74, 0.60], dens: 0.6, frost: 0.34, round: 0.03, scallop: 0.03, chip: 0.02, bubbles: 0.3, veins: 0.6, silt: 1, body: [0.05, 0.27, 0.22], gloss: 1.0 },
}[V];

export default async function (L) {
  const THREE = L.THREE; L.seed(9100 + V.charCodeAt(0) * 131 + C.length * 17 + NO * 7);
  const R = (a, b) => a + (b - a) * L.rnd(), blocks = [];
  // One block: a box of half sizes `h`, turned by yaw, then tipped (pitch, roll), with corners cut off by a few planes.
  const block = (x, y, z, h, yaw, pitch, roll, cuts = 5) => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), e = m.elements, P = [];
    const add = (a, b, c, d) => { const l = Math.hypot(a, b, c); P.push(new THREE.Vector4((e[0] * a + e[4] * b + e[8] * c) / l, (e[1] * a + e[5] * b + e[9] * c) / l, (e[2] * a + e[6] * b + e[10] * c) / l, d / l)); };
    const j = () => R(-0.16, 0.16);
    add(1, j(), j(), h[0]); add(-1, j(), j(), h[0]); add(j() * 0.4, 1, j() * 0.4, h[1]); add(j() * 0.4, -1, j() * 0.4, h[1]); add(j(), j(), 1, h[2]); add(j(), j(), -1, h[2]);
    for (let k = 0; k < cuts; k++) { const a = (k + R(0.1, 0.9)) / cuts * 6.283, c = Math.cos(a), s = Math.sin(a), up = R(-0.35, 0.6); add(c, up, s, (Math.abs(c) * h[0] + Math.abs(s) * h[2]) * R(0.72, 0.92) + Math.abs(up) * h[1]); }
    while (P.length < 11) P.push(new THREE.Vector4(0, 1, 0, 50));
    blocks.push({ c: new THREE.Vector4(x, y, z, Math.hypot(...h) * 1.02 + 0.05), P, s: R(0, 50) });
  };
  if (C === 'heap') {
    const r = { a: 9, b: 10, c: 10 }[V];
    for (let k = 0; k < r; k++) {
      const a = k * 2.4 + R(-0.35, 0.35), d = k ? 0.95 * Math.sqrt((k + 0.4) / r) * R(0.85, 1.08) : 0.05, x = Math.cos(a) * d * 1.18, z = Math.sin(a) * d * 0.8, far = d / 1.0, big = 1.12 - 0.42 * far;
      if (V === 'a') { const s = R(0.4, 0.68) * big; block(x, s * R(0.35, 0.8), z, [s * R(0.95, 1.4), s * R(0.7, 1.25), s * R(0.75, 1.1)], R(0, 6.3), R(-0.5, 0.5), R(-0.5, 0.5), 5); }
      if (V === 'b') { const s = R(0.55, 0.92); block(x * 0.85, R(0.16, 0.66) * (1.3 - 0.7 * far), z * 0.85, [s, R(0.07, 0.14), s * R(0.55, 0.85)], R(0, 6.3), R(0.15, 0.95) * (L.rnd() < 0.5 ? -1 : 1), R(-0.5, 0.5), 5); }
      if (V === 'c') { const s = R(0.26, 0.46) * (1.1 - 0.2 * far); block(x * 0.8, R(0.35, 0.75) * big, z * 0.85, [s * R(0.9, 1.3), R(0.6, 1.1) * big, s * R(0.75, 1.1)], R(0, 6.3), R(-0.62, 0.62), R(-0.62, 0.62), 5); }
    }
    for (let k = 0; k < 4; k++) { const s = R(0.1, 0.2), a = k * 1.6 + R(0, 1.2); block(Math.cos(a) * R(1.15, 1.5), s * 0.5, Math.sin(a) * R(0.8, 1.05), [s, s * R(0.4, 0.9), s * R(0.7, 1)], R(0, 6.3), R(-0.5, 0.5), R(-0.5, 0.5), 5); } // (crumbs at its foot)
  } else if (C === 'slab') { // one plate in pieces that still nearly fit: cut along the lines half way between points, some tipped over others
    const n = 10, th = { a: 0.2, b: 0.12, c: 0.17 }[V], at = [[R(-0.2, 0.2), R(-0.2, 0.2)]];
    for (let k = 0; k < 3; k++) at.push([Math.cos(k * 2.09 + NO) * R(0.75, 1.05), Math.sin(k * 2.09 + NO) * R(0.6, 0.85)]);
    for (let k = 0; k < 6; k++) at.push([Math.cos(k * 1.047 + NO * 1.7) * R(1.6, 2.05), Math.sin(k * 1.047 + NO * 1.7) * R(1.15, 1.45)]);
    const ring = []; for (let k = 0; k < 13; k++) { const a = k * 0.4833 + NO; ring.push([Math.cos(a) * R(2.75, 3.25), Math.sin(a) * R(2.0, 2.5)]); }
    at.forEach(([x, z], i) => {
      const cut = [...at.filter((_, j) => j !== i), ...ring].map(([u, w]) => ({ dx: u - x, dz: w - z, l: Math.hypot(u - x, w - z) })).sort((p, q) => p.l - q.l).slice(0, 9);
      const d = Math.hypot(x, z), tip = d > 0.5 && L.rnd() < 0.4, m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tip ? R(-0.22, 0.22) : R(-0.03, 0.03), R(-0.12, 0.12), tip ? R(-0.26, 0.26) : R(-0.03, 0.03))), P = [], out = 1.08;
      const put = (nx, ny, nz, w) => { const v = new THREE.Vector3(nx, ny, nz).transformDirection(m); P.push(new THREE.Vector4(v.x, v.y, v.z, w)); };
      put(0, 1, 0, th * R(0.85, 1.15)); put(0, -1, 0, th); let far = 0; for (const c of cut) { put(c.dx / c.l, R(-0.14, 0.14), c.dz / c.l, c.l / 2 - R(0.02, 0.07)); far = Math.max(far, c.l); }
      blocks.push({ c: new THREE.Vector4(x * out + R(-0.05, 0.05), th * (tip ? 1.7 : 0.9), z * out + R(-0.05, 0.05), Math.min(1.45, far * 0.75)), P, s: R(0, 50) });
    });
    for (let k = 0; k < 4; k++) { const s = R(0.08, 0.18), a = k * 1.6 + R(0, 1.2); block(Math.cos(a) * R(2.4, 2.8), s * 0.5, Math.sin(a) * R(1.7, 2.1), [s, s * 0.6, s * R(0.7, 1)], R(0, 6.3), R(-0.5, 0.5), R(-0.5, 0.5), 5); }
  } else for (let k = 0; k < 4; k++) { const s = R(0.09, 0.2), a = k * 1.7 + NO; block(Math.cos(a) * R(0.15, 0.6), s * 0.6, Math.sin(a) * R(0.15, 0.5), [s, s * R(0.5, 0.9), s * R(0.7, 1)], R(0, 6.3), R(-0.5, 0.5), R(-0.5, 0.5), 5); }

  const NB = blocks.length, v = (a) => new THREE.Vector3(...a);
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uB: { value: blocks.map((b) => b.c) }, uP: { value: blocks.flatMap((b) => b.P) }, uS: { value: blocks.map((b) => b.s) }, uMode: { value: 0 }, uSize: { value: new THREE.Vector2(TW, TH) },
      absorb: { value: v(LOOK.absorb) }, scat: { value: v(LOOK.scat) }, body: { value: v(LOOK.body) }, dens: { value: LOOK.dens }, frost: { value: LOOK.frost }, rnd: { value: LOOK.round }, scallop: { value: LOOK.scallop },
      chip: { value: LOOK.chip }, bubbles: { value: LOOK.bubbles }, veins: { value: LOOK.veins }, silt: { value: LOOK.silt }, gloss: { value: LOOK.gloss } },
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; varying vec2 q; uniform vec4 uB[${NB}]; uniform vec4 uP[${NB * 11}]; uniform float uS[${NB}]; uniform int uMode; uniform vec2 uSize;
uniform vec3 absorb, scat, body; uniform float dens, frost, rnd, scallop, chip, bubbles, veins, silt, gloss;
const float K = ${K.toFixed(6)};
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h3(vec3 p){ return vec3(h1(p), h1(p + 17.3), h1(p + 41.7)); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * vn(p); p = p * 2.03 + 7.1; k *= .5; } return a; }
float cell(vec3 p){ vec3 i = floor(p), f = fract(p); float d = 9.; for (int a=-1;a<=1;a++) for (int b=-1;b<=1;b++) for (int c=-1;c<=1;c++) { vec3 o = vec3(a,b,c); vec3 r = o + h3(i + o) - f; d = min(d, dot(r, r)); } return sqrt(d); }
int near = 0;
float one(int b, vec3 p){ vec3 r = p - uB[b].xyz; float o = length(r) - uB[b].w; if (o > .25) return o; float d = -9., k = rnd + .004;
  for (int i = 0; i < 11; i++) { vec4 P = uP[b * 11 + i]; float e = dot(P.xyz, r) - P.w; float h = max(k - abs(d - e), 0.) / k; d = max(d, e) + h * h * k * .25; } return d; }
float shape(vec3 p){ float d = 9.; for (int b = 0; b < ${NB}; b++) { float e = one(b, p); if (e < d) { d = e; near = b; } } return d; }
float map(vec3 p){ float d = shape(p); if (d < .12) { float s = uS[near]; vec3 w = p + s; if (scallop > 0.) d += scallop * (.62 - min(cell(w * 3.1), 1.)) * .9; d += chip * (fbm(w * 7.) - .45) * 2.2; } return d; }
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e) + k.yyx*map(p+k.yyx*e) + k.yxy*map(p+k.yxy*e) + k.xxx*map(p+k.xxx*e)); }
float shadow(vec3 p, vec3 l){ float t = .03, r = 1.; for (int i = 0; i < 26; i++) { float d = shape(p + l * t); r = min(r, 9. * d / t); t += clamp(d, .03, .2); if (r < .01 || t > 4.) break; } return clamp(r, 0., 1.); }
float occ(vec3 p, vec3 n){ float a = 0., k = 1.; for (int i = 1; i < 6; i++) { float h = .07 * float(i); a += k * (h - shape(p + n * h)); k *= .72; } return clamp(1. - 1.6 * a, 0., 1.); }
vec3 env(vec3 d){ float u = d.y * .5 + .5; vec3 c = mix(vec3(.05,.10,.14), vec3(.62,.80,.90), smoothstep(.35, 1., u)); float s = max(dot(d, normalize(vec3(-.5,.72,-.32))), 0.); return c + vec3(1.,.97,.9) * (pow(s, 40.) * 1.6 + pow(s, 6.) * .28); }
void main(){
  vec2 s = (q - .5) * uSize; s.y = -s.y; s.y += ${C === 'heap' ? '-.35' : '0.'}; // (screen: x right, y down; a heap stands a little low in its picture)
  float y0 = 3.2; vec3 rd = normalize(vec3(0., -1., -K)), ro = vec3(s.x, y0, s.y + y0 * K), L = normalize(vec3(-.52, .74, -.30));
  float t = 0., end = y0 / -rd.y; bool hit = false; vec3 p;
  for (int i = 0; i < 110; i++) { p = ro + rd * t; float d = map(p); if (d < .0016) { hit = true; break; } t += d * .82; if (t > end) break; }
  if (uMode == 1) { gl_FragColor = vec4(vec3(hit ? 1. : 0.), 1.); return; }
  if (uMode == 2) { vec3 g = vec3(s.x, 0.002, s.y); float a = 1. - shadow(g, normalize(vec3(-.42, .85, -.24))), c = 1. - occ(g, vec3(0,1,0)); gl_FragColor = vec4(vec3(hit ? 1. : clamp(max(a * .72, c), 0., 1.)), 1.); return; }
  if (!hit) { gl_FragColor = vec4(body * .5, 1.); return; }
  int who = near; float sd = uS[who]; vec3 n = nrm(p, .0035), ng = nrm(p, .02);
  vec3 w = p + sd; n = normalize(n + (vec3(vn(w*23.), vn(w*23.+9.), vn(w*23.+19.)) - .5) * .10);
  // through it: bend the ray, go on till it comes out, and see what is on the way
  vec3 ri = refract(rd, n, 1. / 1.31); float len = 0.; vec3 e = p - ng * .02;
  for (int i = 0; i < 26; i++) { float d = -shape(e + ri * len); if (d < .004) break; len += max(d, .012); if (len > 2.6 || (e + ri * len).y < 0.) break; }
  vec3 x = e + ri * len; int out1 = near; vec3 tr = vec3(1.), acc = vec3(0.), core = vec3(0.); float st = len / 10.;
  for (int i = 0; i < 10; i++) {
    vec3 a = e + ri * (float(i) + h1(vec3(q * 911., float(i)))) * st, aw = a + sd; float up = 0.; for (int k = 1; k < 5; k++) up += step(shape(a + L * .16 * float(k)), 0.) * .16; // (how much ice lies between here and the light)
    float cl = fbm(aw * 2.1), bub = smoothstep(.62, .80, vn(aw * 15.)) * smoothstep(.45, .7, cl), ve = smoothstep(.035, .0, abs(fbm(aw * vec3(1.4, 2.6, 1.4) + 5.) - .47)) * smoothstep(.3, .6, vn(aw * 1.7));
    float D = dens * (.35 + 1.2 * cl) + bubbles * bub * 9. + veins * ve * 7.; vec3 li = exp(-absorb * up * 1.5) * mix(.55, 1.15, clamp(a.y * .8, 0., 1.));
    vec3 col = mix(scat, vec3(.95, .99, 1.), clamp((bubbles * bub + veins * ve) * .7, 0., 1.));
    if (silt > 0.) { float b = dot(aw, normalize(vec3(.22, 1., .13))) * 5.2 + vn(aw * 2.) * 1.3; float m = smoothstep(.62, .9, vn(vec3(b * 1.7, sd, 3.))) * silt; col = mix(col, vec3(.30, .24, .13), m); D += m * 3.4; }
    float al = 1. - exp(-D * st); acc += tr * al * col * li; core += tr * al * col * li * exp(-up * 1.2); tr *= (1. - al) * exp(-absorb * st);
  }
  vec3 n2 = nrm(x, .012), back = mix(env(reflect(ri, -n2)) * .8, vec3(.20, .27, .29), .45); back += .35 * pow(1. - abs(dot(ri, n2)), 2.);
  vec3 inside = acc + tr * back; float ao = occ(p, ng), sh = shadow(p + ng * .02, L), nl = max(dot(n, L), 0.);
  inside *= .55 + .45 * ao; inside *= .62 + .55 * sh * (.4 + .6 * nl);
  // its skin: frost and snow on what faces up and on worn edges, a wet shine, and a pale rim where it is seen edge on
  float edge = clamp(shape(p - ng * .07) / -.07, 0., 1.); edge = 1. - smoothstep(.45, .92, edge);
  float fr = frost * clamp(smoothstep(.25, .95, ng.y) * smoothstep(.25, .62, fbm(w * 3.3)) * 1.25 + edge * .75, 0., 1.);
  float gr = .86 + .28 * vn(w * 34.) * vn(w * 11.); vec3 snow = mix(vec3(.60, .74, .84), vec3(1.0, 1.0, .99), nl * sh * .75 + .25 * ao) * (.45 + .6 * (sh * nl) + .16 * ao) * gr;
  float F = .03 + .97 * pow(1. - max(dot(-rd, n), 0.), 5.); vec3 r = reflect(rd, n); vec3 c = mix(inside, snow, fr);
  c += env(r) * F * gloss * (1. - .75 * fr) * (.35 + .65 * ao); vec3 hv = normalize(L - rd); c += vec3(1., .98, .94) * pow(max(dot(n, hv), 0.), 160.) * 1.3 * sh * gloss * (1. - .6 * fr);
  c += scat * edge * .16 * (1. - fr); c *= .5 + .5 * smoothstep(-.05, .35, p.y + .18 * ao);
  if (uMode == 3) { c = core * (.4 + .6 * ao) * (1. - .55 * fr) + scat * edge * .22 + scat * pow(max(dot(n, hv), 0.), 60.) * .3 * sh; }
  gl_FragColor = vec4(pow(clamp(c, 0., 1.), vec3(1. / 1.12)), 1.);
}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), n = 6, W = TW * PPT, H = TH * PPT; r.autoClear = false; r.setScissorTest(true);
  ['col', 'mask', 'shade', 'core'].forEach((name, k) => { // (a bit of the picture at a time, so that no one draw takes long)
    mat.uniforms.uMode.value = k; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { r.setScissor(Math.floor(i * W / n), Math.floor(j * H / n), Math.ceil(W / n) + 1, Math.ceil(H / n) + 1); r.render(L.getScene(), cam); r.getContext().finish(); }
    L.extra[name] = r.domElement.toDataURL('image/png');
  });
  quad.visible = false; r.setScissorTest(false);
}

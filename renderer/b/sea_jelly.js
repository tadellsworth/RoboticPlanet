// GLOWING JELLYFISH of Under the Ice (concepts for the owner to choose from; nothing here is installed yet). They drift in
// the dark parts of the map and light the sea bed round them. Only to look at. Three looks:
//   ?v=a  Moon Lantern    close to Earth: a clear pale bell with four bright rings in it, frilled arms, a fringe of fine threads
//   ?v=b  Red Crown       deep glow: a dark red bell, grooved, with a ring of cold blue lights round its edge
//   ?v=c  Star Veil       Ithaca's own: a bell of six points, violet with a gold heart, a long ribbon from every point
//   ?f=0..15              one beat of the bell, a loop        ?px=1024  the width of the picture (9 x 6 units)
// Seen straight down, leaning to the right, the way it drifts, its threads behind it. It is all light through thin skins, so
// it is added up along each ray and not a surface. Pass: rgba (its colour over what is behind it), light (what it gives off).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', PX = +(Q.get('px') || 1024), F = +(Q.get('f') || 0), H = Math.round(PX * 2 / 3);
export const config = { pad: false, lights: false, w: PX, h: H };
export default async function (L) {
  const THREE = L.THREE, NT = { a: 40, b: 20, c: 6 }[V];
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uMode: { value: 0 }, uPh: { value: F / 16 * 6.28318 } },
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `
precision highp float; varying vec2 q; uniform int uMode; uniform float uPh;
#define LOOK_${V.toUpperCase()}
const float TAU = 6.2831853;
float h1(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float g(float x, float w){ x /= w; return exp(-x * x); }
vec3 emi, dye; float den; // what a point gives off, its colour, how thick it is there
void add(float d, vec3 c, vec3 e){ dye += c * d; den += d; emi += e * d; }
const float RB = ${{ a: '1.72', b: '1.62', c: '1.55' }[V]}, HB = ${{ a: '1.02', b: '1.12', c: '.92' }[V]};
float beat(float a){ return .5 + .5 * sin(uPh + a); }
// the bell's radius at height y (0 the edge, HB the top), at angle a
float rad(float y, float a){ float u = clamp(y / HB, 0., 1.), r = RB * sqrt(max(1. - u * u, 0.)); r *= 1. - .16 * beat(0.) * (1. - u) * (1. - u);
#ifdef LOOK_C
  r *= 1. + (.34 * pow(.5 + .5 * cos(a * 6.), 1.6) - .12) * (1. - u * .75);
#endif
#ifdef LOOK_B
  r *= 1. + .045 * cos(a * 20.) * smoothstep(.55, .0, u) - .10 * g(u - .46, .07);
#endif
  return r; }
void at(vec3 p){
  emi = vec3(0.); dye = vec3(0.); den = 0.; float a = atan(p.z, p.x), rr = length(p.xz), y = p.y;
  if (y > -.55 && y < HB + .25 && rr < RB * 1.5) {
    float R = rad(max(y, 0.), a), u = clamp(y / HB, 0., 1.), k = length(vec2(rr / max(rad(0., a), .1), max(y, 0.) / HB));
    float edge = ${{ a: '.05 * cos(a * 16.)', b: '.12 * abs(cos(a * 10.))', c: '.10 * cos(a * 6.) + .03 * cos(a * 36.)' }[V]}, cut = smoothstep(-.10 - edge, -.02 - edge, y);
    float s = (k - 1.) * mix(rad(0., a), HB, u * u); float skin = g(s, .050) * cut, inside = smoothstep(.02, -.10, s) * cut, un = g(s + .22 + .10 * (1. - u), .055) * cut; float rib;
#ifdef LOOK_A
    rib = pow(.5 + .5 * cos(a * 16. + .5 * sin(rr * 7.)), 14.); add(skin * 1.5, vec3(.62, .86, .98), vec3(.05, .13, .17)); add(inside * .16, vec3(.50, .78, .95), vec3(.05, .15, .20)); add(un * 1.1 * (.3 + rib), vec3(.75, .92, 1.), vec3(.12, .30, .36) * (.4 + rib * 1.6));
    { vec2 dq = vec2(abs(p.x), abs(p.z)) - .47; float an = atan(dq.y, dq.x), ring = length(dq) - .265 - .022 * sin(an * 5. + 1.); float tu = g(length(vec2(ring, (y - .46) * .9)), .070) * (.55 + .45 * smoothstep(-.9, .5, cos(an - .785))); add(tu * 8., vec3(.85, .97, 1.), vec3(.42, 1.10, 1.32)); add(g(length(vec2(max(ring, 0.), (y - .44))), .17) * .4, vec3(.6, .9, 1.), vec3(.08, .30, .40)); } // (four rings)
#endif
#ifdef LOOK_B
    rib = pow(.5 + .5 * cos(a * 20.), 4.); add(skin * 5.5, mix(vec3(.42, .035, .045), vec3(.20, .012, .03), u), vec3(.075, .008, .012) * (.5 + rib)); add(inside * 2.4 * (.5 + .9 * vn(p * 5.)), vec3(.34, .02, .03), vec3(.05, .004, .008)); add(un * 2.5 * (.4 + rib), vec3(.62, .07, .05), vec3(.16, .018, .012));
    add(g(length(vec2(rr, (y - .52) * .8)), .42) * 3., vec3(.55, .05, .03), vec3(.34, .05, .025)); add(g(u - .46, .05) * g(s + .02, .06) * 5., vec3(.12, .004, .012), vec3(0.));
    { float n = 20., i = floor(a / TAU * n + .5), b = i / n * TAU, R0 = rad(.10, b) - .02; vec3 c = vec3(cos(b) * R0, .10, sin(b) * R0); float d = length(p - c), run = .45 + .55 * pow(.5 + .5 * sin(uPh * 1. - b * 2.), 2.); add(g(d, .062) * 22., vec3(.6, .9, 1.), vec3(.20, .85, 1.7) * run); add(g(d, .19) * .9, vec3(.2, .5, .9), vec3(.05, .34, .80) * run); }
#endif
#ifdef LOOK_C
    rib = pow(.5 + .5 * cos(a * 6.), 26.) + .35 * pow(.5 + .5 * cos(a * 36.), 10.) * smoothstep(.2, .7, rr); add(skin * 2.2, mix(vec3(.40, .22, .85), vec3(.75, .45, .98), u), vec3(.08, .035, .20)); add(inside * .34, vec3(.36, .20, .80), vec3(.055, .022, .17)); add(un * 1.6 * (.25 + rib), vec3(.95, .65, .98), vec3(.34, .13, .46) * (.3 + rib * 1.5));
    add(g(length(vec2(rr, (y - .40) * 1.1)), .27) * 7., vec3(1., .80, .42), vec3(1.35, .78, .22)); add(g(length(vec2(rr, y - .40)), .60) * .45, vec3(1., .6, .5), vec3(.42, .17, .16));
    { float i = floor(a / TAU * 6. + .5), b = i / 6. * TAU, R0 = rad(.04, b) * .97; float d = length(p - vec3(cos(b) * R0, .03, sin(b) * R0)); add(g(d, .075) * 16., vec3(1., .85, .5), vec3(1.2, .72, .24)); add(g(d, .22) * .6, vec3(.8, .5, .7), vec3(.42, .18, .20)); }
#endif
  }
  float s = -y; if (s > -.1) { // behind it: the arms and the threads, swaying in the water it has come through
#ifndef LOOK_B
    float al = ${V === 'a' ? '3.0' : '1.9'}, u = clamp(s / al, 0., 1.); if (s < al) for (int i = 0; i < ${V === 'a' ? 4 : 3}; i++) { float b = float(i) * TAU / ${V === 'a' ? '4.' : '3.'} + .6, w = .20 + .16 * u; vec2 c = vec2(cos(b), sin(b)) * (.16 + .16 * u) + .22 * u * vec2(sin(s * 1.9 - uPh + b), cos(s * 1.6 - uPh * 1. + b * 2.)); vec2 dq = p.xz - c; float fr = .035 * sin(s * 17. + b * 3.) + .03 * sin(s * 29. + b), an = atan(dq.y, dq.x); float ruf = abs(length(dq) - w * (.55 + .30 * sin(an * 3. + s * 5. + b)) - fr); float f = (1. - u * u) * smoothstep(-.1, .2, s);
      add(g(ruf, .035) * 1.5 * f * (.5 + .8 * vn(p * 9.)), ${V === 'a' ? 'vec3(.80, .93, 1.), vec3(.10, .26, .31)' : 'vec3(.95, .62, .75), vec3(.30, .13, .20)'}); }
#endif
    for (int i = 0; i < ${NT}; i++) { float k = float(i), b = (k + .5 * float(${V === 'c' ? 0 : 1})) / ${NT}. * TAU, hh = h1(vec3(k, 3., 7.)), tl = ${{ a: '1.5 + 1.5 * hh', b: '(i == 7 ? 5.4 : 2.0 + 1.7 * hh)', c: '4.6 + .8 * hh' }[V]}; if (s > tl) continue; float t = clamp(s / tl, 0., 1.); float R0 = rad(0., b) * .97; vec2 dr = vec2(cos(b), sin(b)); vec2 c = dr * R0 * mix(1., ${{ a: '.74', b: '.60', c: '.50' }[V]}, t) + (.05 + .30 * t) * vec2(sin(s * (1.5 + .5 * hh) - uPh + hh * 6.), sin(s * (1.3 + .5 * hh) - uPh + hh * 11. + 2.)); vec2 dq = p.xz - c; float d = dot(dq, dq);
#ifdef LOOK_C
      if (d < .09) { float tw = s * 1.5 + hh * 6. - uPh; vec2 n = vec2(cos(tw), sin(tw)), e = vec2(dot(dq, n), dot(dq, vec2(-n.y, n.x))); float w = .135 * (1. - t * .75) + .02 * sin(s * 21.); float rb = g(e.x, .030) * smoothstep(w, w * .7, abs(e.y)); add(rb * 3.4 * (1. - t * t), vec3(.62, .36, .95), vec3(.17, .07, .36) + vec3(.62, .33, .12) * g(abs(e.y) - w * .8, .03) * 1.2); add(g(sqrt(d), .035) * pow(.5 + .5 * cos(s * 11. + hh * 9.), 12.) * 12. * (1. - t), vec3(1., .8, .5), vec3(1.0, .56, .20)); }
#else
      if (d < .02) { float w = ${V === 'a' ? '.021' : '(i == 7 ? .036 : .029)'} * (1. - .5 * t); add(g(sqrt(d), w) * ${V === 'a' ? '3.4' : '9.'} * (1. - t * t), ${V === 'a' ? 'vec3(.78, .93, 1.), vec3(.11, .30, .38) * (1. - .6 * t)' : 'vec3(.55, .07, .06), vec3(.13, .02, .02) + vec3(.02, .30, .75) * pow(.5 + .5 * cos(s * 5. - uPh * 1. + hh * 9.), 18.)'}); }
#endif
    }
  }
}
vec3 inJ(vec3 v){ const float T = ${{ a: '.98', b: '1.02', c: '.86' }[V]}; float c = cos(T), s = sin(T); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); } // (leaning: its top is up the picture's right)
void main(){
  vec2 s = (q - .5) * vec2(9., 6.); s.y = -s.y; s.x -= 2.35; vec3 ro = inJ(vec3(s.x, 0., s.y)), rd = inJ(vec3(0., -1., 0.)); const int N = 210; float len = ${V === 'b' ? '7.4' : '6.6'}, st = len / float(N), t = -2.0 + st * h1(vec3(q * 917., 1.)); vec3 col = vec3(0.), li = vec3(0.); float tr = 1.;
  vec3 up = normalize(inJ(vec3(-.4, .75, -.5)));
  for (int i = 0; i < N; i++) { vec3 p = ro + rd * t; t += st; if (length(p.xz) > RB * 1.6 || p.y > HB + .2) continue; at(p); if (den < .002) continue; vec3 c = dye / den; float a = 1. - exp(-den * st * 1.5);
    float shine = .30 + .55 * clamp(dot(normalize(p - vec3(0., -.3, 0.)), up), 0., 1.); col += tr * (c * shine * a + emi * st * 1.5); li += tr * emi * st * 1.5; tr *= 1. - a; if (tr < .01) break; }
  { // a wet shine on the bell's top
    vec3 p; float tt = -2.; bool h = false; for (int i = 0; i < 90; i++) { p = ro + rd * tt; float a = atan(p.z, p.x), k = length(vec2(length(p.xz) / max(rad(0., a), .1), max(p.y, 0.) / HB)); if (p.y > 0. && k < 1.) { h = true; break; } tt += .045; } if (h) { float a = atan(p.z, p.x), R0 = rad(0., a); vec3 n = normalize(vec3(p.x / R0 / R0, p.y / HB / HB, p.z / R0 / R0) + (vec3(vn(p * 3.), vn(p * 3. + 7.), vn(p * 3. + 15.)) - .5) * .25); float sp = pow(max(dot(n, normalize(up - normalize(rd))), 0.), 90.) * .55 + pow(max(dot(n, normalize(up - normalize(rd))), 0.), 14.) * .07; col += vec3(.85, .97, 1.) * sp; tr *= 1. - .6 * min(sp, 1.); } }
  if (uMode == 1) { gl_FragColor = vec4(pow(1. - exp(-li * 1.3), vec3(1. / 1.6)), 1.); return; }
  float al = 1. - tr; if (uMode == 2) { gl_FragColor = vec4(vec3(al), 1.); return; }
  vec3 c = 1. - exp(-col * 1.35); gl_FragColor = vec4(pow(c, vec3(1. / 1.7)), 1.);
}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; L.getRoot().add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); cam.position.z = 1; L.useCamera(cam);
  const r = L.getRenderer(), k = 8; r.autoClear = false; r.setScissorTest(true);
  ['col', 'light', 'mask'].forEach((name, m) => { mat.uniforms.uMode.value = m; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { r.setScissor(Math.floor(i * PX / k), Math.floor(j * H / k), Math.ceil(PX / k) + 1, Math.ceil(H / k) + 1); r.render(L.getScene(), cam); r.getContext().finish(); } L.extra[name] = r.domElement.toDataURL('image/png'); });
  quad.visible = false; r.setScissorTest(false);
}

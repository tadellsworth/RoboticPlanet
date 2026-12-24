// THE GIANT SQUID of the ocean floor map. Look a is the one in the game (tools/render_squid.sh); b and c were concepts to choose from.
// One or two on the whole map, living in the trench: the greatest animal in the game.
//   ?v=a  close to Earth: a true giant squid (Architeuthis), deep red over brass and pearl, small oval tail fins,
//         eight suckered arms, two long feeding tentacles with clubs, an eye as wide as a submarine
//   ?v=b  deep glow: near-black glass, broad fins the length of the mantle, living light running down its arms in
//         pearl and pale gold, an eye like a lamp
//   ?v=c  Ithaca's own: a mantle of bone plates stacked into a crown over glowing flesh, one great slit eye with a lesser
//         one on either side of it, arms that fork and carry hooks, ribbed coral sails
//   ?f=0..7             the swimming cycle: a wave runs down the arms, the fins ripple, the mantle fills and empties
//   ?view=top (default) straight down, orthographic, head to the RIGHT, 56 world units across (10 units = 1 tile),
//                       transparent, no ground, no shadow
//   ?view=grip&g=-1..1  the same view with a submarine in its arms (not drawn: it lies across at x = 11, along z, SUBR its
//                       radius): g=-1 swimming, 0 the arms flung open round it, 1 wrapped about its hull and squeezing (f)
//   ?view=hero          rising out of the trench at a Pike submarine (b/attacksub.js, v=b), 2560 x 2248
//   ?view=map           the game view's squid, lying over the trench's edge with its arms on the lit floor, 2560 x 1280
//   ?s= render scale  ?n= light samples  ?fast=1 a quick look (no skin)
// The scene writes linear light (extra passes hi/lo: 16 bits), what glows by itself (glo), depth and who is who (aux),
// and for the hero shot the lamp's own depth (lampd): post/ocean/squid_hero.py, squid_top.py and squid_map.py turn them into pictures.
// Body frame: +x forward (the arms), +y the back, +z its right; x = 0 is the mantle's front edge, the mantle 16.6 long.
import * as THREE from 'three';

const Q = new URLSearchParams(location.search), HREF = location.href;
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', VIEW = Q.get('view') || 'top', HERO = VIEW === 'hero', GRIP = VIEW === 'grip', MAP = VIEW === 'map', SC = num('s', 1), FAST = num('fast', 0) > 0;
const F = num('f', 0), PH = F / 8 * Math.PI * 2, NS = num('n', HERO ? 18 : 16);
const FINE = HERO ? num('fine', 1) : MAP ? 0.75 : 0.6;                          // how finely the skin is meshed
const TL = (Q.get('tile') || '0/1').split('/').map(Number);                    // tile=1/3: only the second of three strips, for large pictures
export const config = { pad: false, lights: false, ...(HERO ? { w: Math.round(2560 * SC), h: Math.round(2248 * SC / TL[1]) } : MAP ? { w: Math.round(2560 * SC), h: Math.round(1280 * SC / TL[1]) } : { size: Math.round(1024 * SC) }) };

const { abs, min, max, sqrt, hypot, sin, cos, PI, pow, atan2, exp, round, floor, sign } = Math, TAU = PI * 2, RAD = PI / 180;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let _s = 77; const rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);
const h3 = (x, y, z) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 - 17); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const q = (u, v, w) => h3(i + u, j + v, k + w); return lerp(lerp(lerp(q(0, 0, 0), q(1, 0, 0), a), lerp(q(0, 1, 0), q(1, 1, 0), a), b), lerp(lerp(q(0, 0, 1), q(1, 0, 1), a), lerp(q(0, 1, 1), q(1, 1, 1), a), b), c); };
const fbm = (x, y, z, o = 4) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += vn(x, y, z) * a; t += a; a *= 0.5; x = x * 2.03 + 3.1; y = y * 2.03 + 1.7; z = z * 2.03 + 5.3; } return v / t; };
// small vectors
const ad = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sb = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], ml = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ln = (a) => hypot(a[0], a[1], a[2]), nm = (a) => { const l = ln(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rotA = (v, k, a) => { const c = cos(a), s = sin(a), d = dt(k, v) * (1 - c), x = cr(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
// a smooth curve through keys [[q, value], ...]
function kf(K, q) { const n = K.length; if (q <= K[0][0]) return K[0][1]; if (q >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (q > K[i + 1][0]) i++; const [x0, y0] = K[i], [x1, y1] = K[i + 1], h = x1 - x0, t = (q - x0) / h;
  const m = (j) => (j <= 0 ? (K[1][1] - K[0][1]) / (K[1][0] - K[0][0]) : j >= n - 1 ? (K[n - 1][1] - K[n - 2][1]) / (K[n - 1][0] - K[n - 2][0]) : (K[j + 1][1] - K[j - 1][1]) / (K[j + 1][0] - K[j - 1][0])), m0 = m(i) * h, m1 = m(i + 1) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1; }

// ------------------------------------------------------------------------------------------------ meshes
// Every living surface carries: position, normal; aR its place on the animal at rest (the skin's pattern sits on that, so it
// does not swim about when an arm bends); aA = [along 0..1, paleness 0..1, radius, kind]; aB = [thinness, u, v, light].
// kinds: 0 mantle, 1 head, 2 arm, 3 sucker, 4 fin, 5 plate, 6 hook, 7 a light organ, 8 the flesh under the plates
class Part {
  constructor() { this.p = []; this.n = []; this.r = []; this.a = []; this.b = []; this.i = []; this.c = 0; }
  // a sheet of (nu+1) x (nv or nv+1) points; fn(u, v, o) fills o = [x,y,z, rx,ry,rz, a0..a3, b0..b3]; wrap: v closes on itself
  grid(nu, nv, fn, o = {}) {
    const W = o.wrap ? nv : nv + 1, H = nu + 1, D = new Float32Array(W * H * 14), t = new Float64Array(14), base = this.c;
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) { t.fill(0); fn(i / nu, j / nv, t, i, j); D.set(t, (i * W + j) * 14); }
    const P = (i, j) => (i * W + j) * 14, fl = o.flip ? -1 : 1;
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const a = P(min(H - 1, i + 1), j), b = P(max(0, i - 1), j), c = P(i, o.wrap ? (j + 1) % W : min(W - 1, j + 1)), d = P(i, o.wrap ? (j + W - 1) % W : max(0, j - 1));
      const ux = D[a] - D[b], uy = D[a + 1] - D[b + 1], uz = D[a + 2] - D[b + 2], vx = D[c] - D[d], vy = D[c + 1] - D[d + 1], vz = D[c + 2] - D[d + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hypot(nx, ny, nz) || 1; nx *= fl / l; ny *= fl / l; nz *= fl / l; const q = P(i, j);
      this.p.push(D[q], D[q + 1], D[q + 2]); this.n.push(nx, ny, nz); this.r.push(D[q + 3], D[q + 4], D[q + 5]); this.a.push(D[q + 6], D[q + 7], D[q + 8], D[q + 9]); this.b.push(D[q + 10], D[q + 11], D[q + 12], D[q + 13]);
    }
    const J = o.wrap ? W : W - 1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < J; j++) { const a = base + i * W + j, b = base + i * W + (j + 1) % W, c = a + W, d = b + W; if (o.flip) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d); }
    this.c += W * H;
  }
  raw(P, N, I, rf) { const base = this.c, n = P.length / 3; for (let k = 0; k < n; k++) { const p = [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], q = [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]], o = rf(p, q); const w = o.p || p; this.p.push(...w); this.n.push(...(o.n || q)); this.r.push(...(o.r || p)); this.a.push(...o.a); this.b.push(...(o.b || [0, 0, 0, 0])); } for (const k of I) this.i.push(base + k); this.c += n; }
  geo() { const g = new THREE.BufferGeometry(), A = (n, d, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), s)); A('position', this.p, 3); A('normal', this.n, 3); A('aR', this.r, 3); A('aA', this.a, 4); A('aB', this.b, 4); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); return g; }
}

// ---- distance fields, for the head: eyes, lids, funnel and the roots of the arms flow into each other
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const capR = (p, A, B, ra, rb) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], x = p[0] - A[0], y = p[1] - A[1], z = p[2] - A[2], t = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)); return hypot(x - bx * t, y - by * t, z - bz * t) - lerp(ra, rb, t); };
const ring = (p, C, ax, r, t) => { const d = sb(p, C), h = dt(d, ax), q = sqrt(max(0, dt(d, d) - h * h)) - r; return hypot(q, h) - t; };
// surface nets (as b/attacksub.js): the field's zero surface, each vertex pulled onto it, exact normals
function polygonize(sdf, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, B = 6, val = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i, p = [0, 0, 0], S = (x, y, z) => { p[0] = x; p[1] = y; p[2] = z; return sdf(p); };
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) { const d = S(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h), skip = abs(d) > B * h * 0.87 * 1.35;
    for (let k = k0; k < min(nz, k0 + B); k++) for (let j = j0; j < min(ny, j0 + B); j++) for (let i = i0; i < min(nx, i0 + B); i++) val[id(i, j, k)] = skip ? d : S(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let m = 0; for (let c = 0; c < 8; c++) { const v = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; c8[c] = v; if (v < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { const va = c8[a], vb = c8[b]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    vid[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h); }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = val[id(i, j, k)] < 0;
    if (v !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], v);
    if (v !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], v);
    if (v !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], v); }
  const n = P.length / 3, N = new Float32Array(n * 3), e = 0.02;
  for (let q = 0; q < n; q++) { let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], gx = 0, gy = 1, gz = 0; for (let it = 0; it < 3; it++) { gx = S(x + e, y, z) - S(x - e, y, z); gy = S(x, y + e, z) - S(x, y - e, z); gz = S(x, y, z + e) - S(x, y, z - e); const l = hypot(gx, gy, gz) || 1e-6; if (it < 2) { const d = clamp(S(x, y, z) / (l / (2 * e)), -h * 0.5, h * 0.5); x -= d * gx / l; y -= d * gy / l; z -= d * gz / l; } gx /= l; gy /= l; gz /= l; }
    P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; N[q * 3] = gx; N[q * 3 + 1] = gy; N[q * 3 + 2] = gz; }
  return [P, N, I];
}

// ------------------------------------------------------------------------------------------------ skin
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return (vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125)/.875;}
// colour cells: distance to the nearest of a jittered lattice, and that cell's own number
vec2 cel(vec3 p){vec3 i=floor(p-.5),f=p-.5-i;float d=9.,id=0.;for(int k=0;k<8;k++){vec3 g=vec3(k&1,(k>>1)&1,k>>2);vec3 h=h33(i+g);vec3 r=g+(h-.5)*.8-f;float q=dot(r,r);if(q<d){d=q;id=h.x;}}return vec2(sqrt(d),id);}
vec3 bmp(vec3 P,vec3 N,float h,float k,float fd){vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1)*fd;vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize((abs(det)+1e-9)*N-k*g);}
`;
// each look's skin: reads R (rest place), A, B, kind; writes col (linear), rgh, mtl, hgt (relief), em (its own light), trn (light let
// through), sss (the flesh's own colour round the edge of the light), film (how wet)
const SKIN = {
  a: `
    float s=A.x, pale=A.y, rad=A.z; float big=fb(R*.42+3.), mid=fb(R*vec3(.9,1.7,1.7)+9.), fin=vn(R*9.);
    vec3 red=vec3(.330,.026,.013), deep=vec3(.115,.0095,.0095), brass=vec3(.46,.185,.055), pearl=vec3(.66,.49,.38), rose=vec3(.55,.165,.105);
    // colour cells, in two sizes: open they run together into deep red, closed they are freckles on pearl
    float open=clamp(1.05-pale*.62+(mid-.5)*.9+(big-.5)*.7,0.,1.2);
    vec2 c1=cel(R*vec3(4.2,4.6,4.6)), c2=cel(R*vec3(9.,10.,10.)+4.);
    float d1=smoothstep(.62*open+.10,.62*open-.12,c1.x*(.8+.5*c1.y)), d2=smoothstep(.60*open+.12,.60*open-.10,c2.x*(.75+.6*c2.y));
    vec3 under=mix(mix(brass,rose,smoothstep(.40,.62,mid)),pearl,clamp(pale*.78+smoothstep(.60,.78,big)*.35,0.,1.));
    under=mix(under,red*1.25,(1.-pale)*(.42+.4*smoothstep(.35,.65,big))); col=mix(under,mix(red*1.35,red*.8,c2.y),d2*mix(.80,.55,pale)); col=mix(col,mix(deep,red,c1.y*.7+.1),d1*mix(.80,.45,pale));
    // rubbed places, where the red skin is gone and the silver shows
    vec3 wr=vec3(vn(R*1.3+7.),vn(R*1.3+17.),vn(R*1.3+27.))-.5; float rub=smoothstep(.625,.760,fb(R*vec3(.62,1.05,1.05)+wr*1.6+31.)+(fin-.5)*.16-(d1-.5)*.05)*(1.-pale)*.36; col=mix(col,mix(brass*1.35,pearl,.30+.3*mid),rub);
    float scr=smoothstep(.80,.86,vn(R*vec3(1.2,9.,9.)+77.)*(.7+.45*vn(R*.9+5.))); col=mix(col,pearl*.85,scr*.45*(1.-pale));
    col*=.72+.55*big; if(kind<.5){ float bs=exp(-pow(R.z/(.50+.25*mid),2.))*step(0.,R.y); col=mix(col,deep*1.1,bs*.62); float fl=smoothstep(.55,1.,abs(R.z)/max(rad,.3))*step(-.9,R.y); col=mix(col,mix(red*1.5,brass,.55),fl*.32*mid); } trn=mix(vec3(.55,.10,.045),vec3(.75,.42,.28),pale)*B.x; sss=mix(vec3(.50,.045,.02),vec3(.55,.25,.15),pale);
    irid=(1.-d1*.55)*(.35+.65*mid); mtl=.30*(1.-pale)*(1.-d1)*smoothstep(.35,.6,mid)+.35*rub; rgh=mix(.46,.36,pale); film=1.;
    hgt=(1.-d1)*.010+fin*.012+mid*.05-scr*.012;
    if(kind>1.5&&kind<2.5){ hgt+=.035*rad*sin(s*B.z*16.)*smoothstep(.2,.7,vn(vec3(s*B.z*1.3,B.y*2.,3.)))*(1.-pale*.6); }   // the skin creases across an arm
    if(kind>2.5&&kind<3.5){ // a sucker: a pearl cup, a toothed ring of horn, a dark throat
      col=mix(vec3(.48,.25,.18),vec3(.74,.60,.48),smoothstep(.12,.42,s)); col*=.75+.5*vn(R*6.); float hr=smoothstep(.44,.50,s)*smoothstep(.70,.63,s); float tth=.5+.5*sin(B.y*40.); col=mix(col,mix(vec3(.30,.15,.06),vec3(.60,.42,.22),tth),hr*.85); col=mix(col,vec3(.22,.055,.035),smoothstep(.66,.97,s)); col*=mix(.30,1.,smoothstep(.02,.36,s)); hgt=0.; rgh=.3; mtl=0.; irid=.2; trn=vec3(.3,.16,.1)*.3; }
    if(kind>3.5&&kind<4.5){ // a fin: thin flesh over fine muscle rays
      float ry=sin(B.y*150.+vn(R*vec3(2.,2.,1.))*3.); hgt+=ry*.010*(1.-.4*B.z); col*=1.+.16*ry; col=mix(col,mix(vec3(.52,.034,.018),vec3(.74,.066,.034),B.z),.88); col*=1.+.16*ry; col=mix(col,vec3(.86,.135,.07),smoothstep(.72,1.,B.z)*.6); trn=vec3(1.,.055,.022)*B.x; irid*=.10; mtl=0.; rgh=.42; ${HERO ? '' : 'col*=.50*(.80+.40*mid); trn*=.35;'} }`,
  b: `
    float s=A.x, pale=A.y, rad=A.z; float big=fb(R*.42+3.), mid=fb(R*vec3(.9,1.7,1.7)+9.), fin=vn(R*9.);
    vec3 ink=vec3(.0040,.0052,.0062), smoke=vec3(.014,.021,.022), glass=vec3(.032,.054,.050);
    vec2 c2=cel(R*vec3(7.,7.6,7.6)+4.); float d2=smoothstep(.5,.2,c2.x);
    col=mix(smoke,ink,smoothstep(.25,.6,mid+(1.-pale)*.25)); col=mix(col,ink*.8,d2*.6); col=mix(col,glass,pale*.55);
    trn=vec3(.026,.066,.058)*B.x; sss=vec3(.014,.042,.036); irid=.8*(.4+.6*mid); mtl=0.; rgh=.34; film=1.; hgt=d2*.006+fin*.007+mid*.035;
    vec3 prl=vec3(.86,.96,.86), gld=vec3(1.,.74,.36); vec3 lc=mix(prl,gld,smoothstep(.35,.95,s));
    if(kind>1.5&&kind<2.5){ hgt+=.03*rad*sin(s*B.z*16.)*smoothstep(.2,.7,vn(vec3(s*B.z*1.3,B.y*2.,3.)));
      // light running under the skin along the back of the arm, in slow pulses
      float th=B.y, ln=exp(-pow((abs(abs(th)-2.42))*rad/.040,2.)); float pls=.35+.65*pow(.5+.5*sin(s*B.z*.62-uPh+B.w*2.),2.); em=lc*(ln*1.1+exp(-pow((abs(abs(th)-2.42))*rad/.22,2.))*.09)*pls*smoothstep(.05,.14,s);
      float ed=exp(-pow((abs(th)-1.16)*rad/.032,2.)); em+=lc*ed*(.18+.82*smoothstep(.35,.55,fract(s*B.z*2.1)))*pls*.55*smoothstep(.04,.12,s)*smoothstep(.02,.10,rad); }
    if(kind>2.5&&kind<3.5){ col=mix(vec3(.05,.075,.072),vec3(.16,.21,.19),smoothstep(.1,.5,s)); col=mix(col,vec3(.006,.01,.01),smoothstep(.66,.94,s)); col*=mix(.25,1.,smoothstep(.02,.36,s)); em=lc*${HERO ? '.16' : '.62'}*B.w*smoothstep(.45,.52,s)*smoothstep(.69,.62,s); rgh=.22; hgt=0.; }
    if(kind>3.5&&kind<4.5){ float ry=sin(B.y*120.+vn(R*vec3(2.,2.,1.))*3.); hgt+=ry*.008; col=mix(col,glass,smoothstep(.2,1.,B.z)*.5); col*=1.+.25*ry; float pu=.4+.6*pow(.5+.5*sin(B.y*26.+uPh),2.); em=prl*(.42*exp(-pow((B.z-.975)/.012,2.))*(.35+.65*step(.5,fract(B.y*64.)))+.020*pow(.5+.5*ry,6.)*smoothstep(1.,.3,B.z))*pu; ${HERO ? 'float fr_=1.-.94*smoothstep(.66,.86,B.y); col*=fr_; trn*=fr_; irid*=fr_; film*=fr_; em*=fr_; rgh=mix(.8,rgh,fr_);' : ''} }
    if(kind>6.5&&kind<7.5){ // a light organ: a bead of bright flesh under a clear lens
      em=mix(prl,gld,B.w)*A.y*${HERO ? '(.8+2.6*pow(max(0.,1.-s),1.5))' : '(1.3+1.3*(1.-s))'}; col=vec3(.02); rgh=.12; hgt=0.; irid=0.; }`,
  c: `
    float s=A.x, pale=A.y, rad=A.z; float big=fb(R*.42+3.), mid=fb(R*vec3(.9,1.7,1.7)+9.), fin=vn(R*9.);
    vec3 coral=vec3(.50,.225,.165), blush=vec3(.64,.42,.325), pearl=vec3(.76,.655,.545), wine=vec3(.105,.030,.034), bone=vec3(.80,.70,.55), horn=vec3(.045,.024,.022), ivory=vec3(.90,.85,.75);
    vec2 c2=cel(R*vec3(5.,5.6,5.6)+4.), c3=cel(R*vec3(11.,12.,12.)+14.); float d2=smoothstep(.50,.22,c2.x*(.7+.6*c2.y)), d3=smoothstep(.36,.16,c3.x*(.7+.6*c3.y));
    float vA_=abs(fb(R*vec3(.9,1.5,1.5)+41.)*2.-1.), vein=1.-smoothstep(.0,.085,vA_);
    col=mix(mix(coral,blush,smoothstep(.35,.65,mid)),wine*1.5,smoothstep(.45,.72,big+(1.-pale)*.18)*.70); col=mix(col,coral*.55,d2*.5);
    { float ct=smoothstep(.30,.95,pale), bd=smoothstep(.30,.72,fb(R*vec3(1.3,2.0,2.0)+51.)); vec3 inn=mix(blush*.92,pearl,bd); inn=mix(inn,coral*.62,d2*.42*(1.-bd*.4)); inn=mix(inn,wine*1.6,d3*.55); inn=mix(inn,coral*.55,vein*.55); col=mix(col,inn,ct); }
    float wet=smoothstep(.35,.70,fb(R*vec3(.8,1.6,1.6)+71.));
    trn=vec3(.80,.32,.20)*B.x; sss=vec3(.40,.13,.075); irid=.10; mtl=0.; rgh=mix(.72,.40,wet); film=mix(.10,.50,wet); hgt=d2*.012+d3*.006+vein*.018+fin*.012+mid*.05;
    if(kind>1.5&&kind<2.5){ // bone scutes lie over the back of the arm like the plates of a glove
      float q=fract(s*B.z*1.55), arm=smoothstep(.10,.34,-cos(B.y))*smoothstep(1.,.90,s)*smoothstep(${HERO ? '.15,.25' : '.09,.17'},s+(mid-.5)*.05); vec3 sc=mix(bone,blush,.22*(1.-q)+.20*(mid-.3)); sc=mix(sc,ivory,smoothstep(.70,.97,q)*.7); sc*=.75+.5*mid; float pr=smoothstep(.30,.12,cel(R*7.+9.).x); sc=mix(sc,wine*1.6,pr*.40); sc=mix(sc,wine*.6,smoothstep(.10,.0,q));
      col=mix(col,sc,arm); col=mix(col,horn*2.,smoothstep(.86,1.,s)*.75); hgt=mix(hgt,.010*sin(q*22.)*q-pr*.016+fin*.008,arm); film=mix(film,.22,arm); rgh=mix(rgh,.56,arm); irid*=1.-arm; }
    if(kind>4.5&&kind<5.5){ // a plate of bone: thick, pored, ridged from root to tip, coral only where it grows
      float u=B.y, v=B.z, au=abs(u); float rb_=.5+.5*cos(u*15.+(mid-.5)*2.4), rdg=smoothstep(.25,1.,rb_)*(1.-smoothstep(.80,1.,v)); float g1=.5+.5*sin(v*15.+au*au*4.+(mid-.5)*3.);
      vec2 p1=cel(R*vec3(3.6,4.4,4.4)+9.), p2=cel(R*vec3(9.,10.,10.)+19.); float pit=smoothstep(.30,.13,p1.x)*step(.45,p1.y), pt2=smoothstep(.30,.12,p2.x)*step(.40,p2.y);
      col=mix(mix(coral,blush,.4),bone,smoothstep(.06,.42,v+(mid-.5)*.35)); col=mix(col,ivory,clamp(smoothstep(.60,1.,v)*.75+smoothstep(.82,1.,au)*.45+rdg*.18,0.,1.)); col*=.74+.52*big; col*=.94+.06*g1; col*=.86+.14*rdg;
      col=mix(col,wine*1.8,pit*.60+pt2*.38*(1.-.5*v)); col*=mix(.22,1.,smoothstep(.0,.26,v));
      hgt=rdg*.030+g1*.006-pit*.045-pt2*.016+fin*.008; rgh=.60+.16*(mid-.5); film=.16; irid=.06; trn=vec3(.6,.3,.18)*B.x; sss=vec3(.32,.17,.10);
      if(A.y>.5){ col=mix(coral*.6,bone*.55,smoothstep(.2,1.,v)); em=vec3(1.,.27,.07)*.34*exp(-v*2.6)*(.5+mid); } }
    if(kind>5.5&&kind<6.5){ col=mix(vec3(.80,.70,.52),vec3(.62,.36,.16),smoothstep(.15,.55,s)); col=mix(col,horn,smoothstep(.55,.92,s)); rgh=.38; hgt=0.; irid=0.; film=.30; trn=vec3(0.); }
    if(kind>3.5&&kind<4.5){ // a sail: a skin of coral between long rays of bone
      float rr=B.x; float k=abs(fract(B.y*B.w)-.5)*2.; float ray=smoothstep(.80,.93,k); vec3 mb=mix(wine*2.2,coral,smoothstep(.0,.6,B.z)); mb=mix(mb,blush,smoothstep(.75,1.,B.z)*.6); mb*=.7+.6*mid; mb=mix(mb,wine,smoothstep(.55,.75,vn(vec3(B.y*30.,B.z*9.,2.)))*.35);
      col=mix(mb,bone*.95,ray*(1.-.35*B.z)); hgt=ray*.05+sin(B.z*70.+vn(R*2.)*4.)*.004; trn=vec3(.95,.27,.15)*(1.-ray)*B.x; film=.7; }
    if(kind>7.5){ // under the plates: living flesh lit from within, brightest deep in the gaps, veined, dark red at its edges
      float a1=abs(fb(R*vec3(1.0,1.25,1.25)+5.)*2.-1.), a2=abs(fb(R*vec3(2.3,2.9,2.9)+15.)*2.-1.), w=pow(1.-smoothstep(0.,.20,a1),2.)+.55*pow(1.-smoothstep(0.,.17,a2),2.);
      col=mix(wine*1.6,vec3(.30,.05,.03),mid); em=(mix(vec3(1.,.24,.05),vec3(1.,.56,.20),clamp(w,0.,1.))*w*.80+vec3(.80,.10,.025)*(.10+.30*mid))*B.w; hgt=w*.05+mid*.06; film=.8; rgh=.4; float tl=smoothstep(-14.6,-15.8,R.x); col=mix(col,mix(bone,horn*2.,smoothstep(-15.8,-17.4,R.x)),tl); em*=1.-tl; }`,
};
function skinMat(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0, clearcoat: FAST ? 0 : 1, clearcoatRoughness: 0.16, side: o.side ?? THREE.FrontSide });
  m.envMapIntensity = o.env ?? 1; m.userData.live = { uEm: { value: 1 }, uPh: { value: PH } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.live);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; attribute vec4 aA,aB; varying vec3 vR; varying vec4 vA,vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vA=aA; vB=aB;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec4 vA,vB; uniform float uEm,uPh; vec3 kT=vec3(0.),kS=vec3(0.);' + NOISE)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        void RE_Skin(const in IncidentLight l,const in vec3 gp,const in vec3 N,const in vec3 V,const in vec3 Nc,const in PhysicalMaterial m,inout ReflectedLight r){
          RE_Direct_Physical(l,gp,N,V,Nc,m,r); float d=dot(N,l.direction),w=clamp((d+.42)/1.42,0.,1.);
          r.directDiffuse+=l.color*kS*RECIPROCAL_PI*max(0.,w*w-max(d,0.)*.92);                       // light creeping round the edge of flesh
          r.directDiffuse+=l.color*kT*RECIPROCAL_PI*(max(0.,-d*.75+.25)+.9*pow(max(0.,dot(V,-l.direction)),5.)); }     // light coming through thin flesh
        #undef RE_Direct
        #define RE_Direct RE_Skin`)
      .replace('#include <map_fragment>', `
        vec3 R=vR; vec4 A=vA,B=vB; float kind=vA.w; vec3 col=vec3(.4),em=vec3(0.),trn=vec3(0.),sss=vec3(0.); float rgh=.45,mtl=0.,hgt=0.,irid=0.,film=1.;
        ${FAST ? 'col=mix(vec3(.35,.08,.05),vec3(.7,.6,.5),A.y);' : SKIN[V]}
        kT=trn; kS=sss; diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mtl;')
      .replace('#include <normal_fragment_maps>', FAST ? '' : `normal=bmp(-vViewPosition,normal,hgt,${HERO ? '1.' : MAP ? '.7' : '.5'},faceDirection);
        { float fr=1.-abs(dot(normal,normalize(isOrthographic?vec3(0.,0.,1.):vViewPosition))); vec3 ir=mix(vec3(.95,.72,.35),vec3(.25,.75,.62),smoothstep(.15,.75,fr)); diffuseColor.rgb+=ir*irid*pow(fr,1.6)*${V === 'b' ? '.045' : V === 'a' ? '.12' : '.05'}; }`)
      .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>\n${FAST ? '' : 'clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.38));'}`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (FAST ? '' : '\nmaterial.clearcoat=film;'))
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=em*uEm;');
  };
  m.customProgramCacheKey = () => 'skin' + V + FAST + (o.side ?? 0); return m;
}
// the eye: a ball with a clear front; the iris lies behind it on a flat plane, seen through the bend of the cornea
function eyeMat(o) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }); m.envMapIntensity = 1; m.userData.live = { uEm: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.live);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE,vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=position; vW=isOrthographic?inverse(mat3(modelViewMatrix))*vec3(0.,0.,1.):(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vE,vW; uniform float uEm;' + NOISE)
      .replace('#include <map_fragment>', `
        vec3 N0=normalize(vE),W0=normalize(vW),rr=refract(-W0,N0,1./1.33); float zi=.56,t=(zi-N0.z)/min(rr.z,-.05); vec2 q=N0.xy+rr.xy*t; float in_=step(zi-.02,N0.z); float ro=length(q)/.83,an=atan(q.y,q.x); vec3 em=vec3(0.),col; float rgh=.35,mtl=0.;
        ${o.code}
        col=mix(${o.white},col,in_*smoothstep(1.02,.97,ro)); em*=in_*smoothstep(1.02,.97,ro); diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mtl;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=em*uEm;');
  };
  m.customProgramCacheKey = () => 'eye' + V; return m;
}
const FIB = 'float fb1=vn(vec3(an*9.,ro*1.6,3.)),fb2=vn(vec3(an*34.,ro*3.,9.)),fib=fb1*.45+fb2*.55;';
const EYE = {
  a: { white: 'vec3(.055,.022,.016)', code: `${FIB} float fb3=vn(vec3(an*70.,ro*5.,2.)); float p=.54+.010*sin(an*2.); float pu=smoothstep(p+.014,p-.014,ro);
      col=mix(vec3(.20,.10,.035),vec3(.80,.52,.20),smoothstep(.25,.80,fib*.7+fb3*.3)); col=mix(col,vec3(.85,.78,.60),smoothstep(p+.11,p+.01,ro)*.60); col*=1.-.88*smoothstep(.76,.98,ro); mtl=.55*(1.-pu); rgh=.30;
      col=mix(col,vec3(.0012,.002,.0025),pu); em=col*.22*(1.-pu); em+=vec3(.012,.060,.058)*pu*smoothstep(.62,.0,length(q-vec2(.12,-.16)))*.9;` },
  b: { white: 'vec3(.004,.006,.007)', code: `${FIB} float p=.40; float pu=smoothstep(p+.02,p-.02,ro); vec3 gld=vec3(1.,.72,.33),prl=vec3(.92,1.,.88);
      col=vec3(.02); float ir=smoothstep(1.,.62,ro); em=mix(vec3(1.,.52,.14)*.50,vec3(1.,.86,.55),smoothstep(.86,.42,ro))*(.10+1.15*fib*fib*1.5)*ir*.95; em*=1.-.55*smoothstep(.60,.70,ro)*smoothstep(.80,.72,ro); em*=1.-pu; em+=gld*.10*pu*smoothstep(.0,p,ro); rgh=.3;` },
  c: { white: 'vec3(.10,.028,.026)', code: `${FIB} vec2 qq=q/.83; float sx=qq.x*.94+qq.y*.34, sy=qq.y*.94-qq.x*.34; float sl=length(vec2(sx*.74,sy*(2.5+2.6*smoothstep(.10,.60,abs(sx))))); float lob=.50, pu=smoothstep(lob+.05,lob-.05,sl);
      col=mix(vec3(.36,.10,.03),vec3(1.,.66,.26),smoothstep(.2,.8,fib)); col=mix(col,vec3(.98,.90,.70),smoothstep(lob+.30,lob+.02,sl)*.7); col*=1.-.8*smoothstep(.82,1.,ro); mtl=.3*(1.-pu); col=mix(col,vec3(.002),pu); em=col*vec3(1.,.72,.4)*.30*(1.-pu)+vec3(.9,.42,.12)*.05*pu*smoothstep(lob-.3,lob,sl);` },
};

// ------------------------------------------------------------------------------------------------ the animal
// An arm is a centre line (N+1 places, each with its tangent T, the way its suckers face U, and across W) and radii along it.
function frames(P, n0, hint, k = 0.05) {                                          // carry U along the line, turning it toward the hint
  const n = P.length, T = P.map((p, i) => nm(sb(P[min(n - 1, i + 1)], P[max(0, i - 1)]))), U = [], W = []; let u = nm(ad(n0, T[0], -dt(n0, T[0])));
  for (let i = 0; i < n; i++) { u = ad(u, T[i], -dt(u, T[i])); u = nm(u); if (hint) { const h = typeof hint === 'function' ? hint(i / (n - 1)) : hint, w = ad(h, T[i], -dt(h, T[i])), l = ln(w); if (l > 0.15) u = nm(ad(ml(u, 1 - k * l), ml(w, 1 / l), k * l * (dt(u, w) < -0.98 * l ? 0.5 : 1))); u = nm(ad(u, T[i], -dt(u, T[i]))); } U.push(u); W.push(cr(T[i], u)); }
  return { P, T, U, W, n: n - 1 };
}
// by headings: yaw and pitch along it (degrees), as [[q, deg], ...]
function byKeys(b0, len, yaw, pitch, n0, N, hint, k) { const P = [b0], ds = len / N; let p = b0; for (let i = 0; i < N; i++) { const q = (i + 0.5) / N, y = (typeof yaw === 'function' ? yaw(q) : kf(yaw, q)) * RAD, a = (typeof pitch === 'function' ? pitch(q) : kf(pitch, q)) * RAD; p = ad(p, [cos(a) * cos(y), sin(a), cos(a) * sin(y)], ds); P.push(p); } return { ...frames(P, n0, hint, k), len }; }
// through places in space, then a curl: [turns (signed), length, axis]
function byPoints(pts, N, n0, hint, k, curl) {
  const C = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'); C.arcLengthDivisions = 600; const L0 = C.getLength(), L1 = curl ? curl[1] : 0, len = L0 + L1, n1 = max(4, round(N * L0 / len)), P = []; for (let i = 0; i <= n1; i++) { const v = C.getPointAt(i / n1); P.push([v.x, v.y, v.z]); }
  if (curl) { const n2 = N - n1, ds = L1 / n2, ax = nm(curl[2]); let p = P[n1], t = nm(sb(P[n1], P[n1 - 1])); const e = 1.15; for (let i = 0; i < n2; i++) { const q0 = i / n2, q1 = (i + 1) / n2, g = (q) => pow(q, e + 0.9); t = rotA(t, ax, curl[0] * TAU * (g(q1) - g(q0))); p = ad(p, t, ds); P.push(p); } }
  return { ...frames(P, n0, hint, k), len };
}
const at = (A, q) => { const x = clamp(q) * A.n, i = min(A.n - 1, floor(x)), t = x - i, m = (K) => ad(ml(A[K][i], 1 - t), A[K][i + 1], t); return { p: m('P'), t: nm(m('T')), u: nm(m('U')), w: nm(m('W')) }; };

function squid(X) {
  const { armsOf, gaze = null, eyeUp = 0.62, bendZ = 0, bendY = 0, twist = 0, breath = 0.05 * sin(PH) } = X, skin = new Part(), thin = new Part(), eyes = [], lights = [], beads = [];
  // the mantle bends: everything behind the head is laid along an arc
  const bz = bendZ + (HERO || MAP ? 0 : 0.030) * sin(PH), by = bendY;
  // (and turns on its own axis toward the tail: twist > 0 rolls the back toward -z)
  const twA = (x) => twist * sst(-0.4, -9, x), tw = (x, [a, y, z]) => { if (x >= 0 || !twist) return [a, y, z]; const q = twA(x), c = cos(q), s = sin(q); return [a, y * c + z * s, z * c - y * s]; };
  const D = (p) => { if (p[0] >= 0) return p; let [x, y, z] = tw(p[0], p); if (abs(bz) > 1e-5) { const a = bz * x * abs(x) / 16, r = x; z += 0; const c = cos(a), s = sin(a); x = r * (1 - a * a / 10) - z * s; z = z * c + r * a * 0.5; } if (abs(by) > 1e-5) { const a = by * p[0] * abs(p[0]) / 16, c = cos(a), s = sin(a); const x0 = x; x = x0 - y * s; y = y * c + p[0] * a * 0.5; } return [x, y, z]; };
  const put = (o, p, r = p) => { const d = D(p); o[0] = d[0]; o[1] = d[1]; o[2] = d[2]; o[3] = r[0]; o[4] = r[1]; o[5] = r[2]; };

  // ---- the mantle's outline: [x, radius] from the tail tip forward, then in under its front edge
  const prof = { a: [[-16.9, 0.03], [-16.3, 0.22], [-15, 0.66], [-13, 1.34], [-11, 1.98], [-8.5, 2.62], [-6, 3.0], [-3.6, 3.08], [-1.6, 2.92], [-0.35, 2.80], [0.0, 2.66], [-0.10, 2.48], [-0.7, 2.34], [-2.4, 2.1]],
    b: [[-16.6, 0.03], [-16.0, 0.34], [-14.6, 0.98], [-12.6, 1.78], [-10.4, 2.46], [-8, 2.96], [-5.6, 3.2], [-3.4, 3.16], [-1.6, 2.96], [-0.35, 2.82], [0.0, 2.68], [-0.10, 2.5], [-0.7, 2.36], [-2.4, 2.1]],
    c: [[-17.6, 0.02], [-16.4, 0.12], [-14.6, 0.40], [-12.6, 0.96], [-10.4, 1.56], [-8, 2.12], [-5.6, 2.5], [-3.4, 2.6], [-1.6, 2.54], [-0.35, 2.46], [0.0, 2.38], [-0.10, 2.26], [-0.7, 2.16], [-2.4, 2.0]] }[V];
  const kx = prof.map(([x], i) => [i, x]), kr = prof.map(([, r], i) => [i, r]), PN = prof.length - 1;
  const radAt = (x) => { for (let i = 0; i < 10; i++) if (x <= prof[i + 1][0]) return kf(prof.slice(0, 11), x); return prof[10][1]; };
  const swell = (x) => 1 + breath * sst(-15, -7, x) * sst(1.5, -4, x);
  const kindM = V === 'c' ? 8 : 0;
  skin.grid(round(230 * FINE), round(110 * FINE), (u, v, o) => {
    const w = pow(u, 0.92) * PN, x0 = kf(kx, w), r = max(0.02, kf(kr, w)) * swell(x0), a = v * TAU, c = cos(a), s = sin(a), front = sst(-2.2, 0, x0) * (w > 9.6 ? 1 : sst(7.5, 9.6, w));
    const lobe = V === 'c' ? 0 : 0.75 * pow(max(0, c), 5) - 0.35 * pow(max(0, -c), 3), x = x0 + lobe * front;
    const mv = 1 + (0.028 * sin(3 * a + 1.1) + 0.018 * sin(5 * a + 0.4)) * front + (fbm(x0 * 0.35 + 9, c * r * 0.5, s * r * 0.5 + 4, 3) - 0.5) * 0.085 * sst(-16, -12, x0), y = r * mv * c * (c < 0 ? 0.93 : 0.97), z = r * mv * s; put(o, [x, y, z]);
    const tuck = w > 10.2 ? 1 : 0; o[6] = (x0 + 17) / 17; o[7] = V === 'c' ? 0.2 : clamp(sst(-0.25, -0.95, c) * 0.85 + tuck * 0.7); o[8] = r; o[9] = kindM; o[13] = w > 10 ? 0 : V === 'c' ? sst(-0.10, -1.5, x0) : 1;
  }, { wrap: true, flip: true });

  // ---- fins
  const side = (sg) => (sg > 0 ? 0 : 1);
  function fin(sg, o) { // x0 (tail end) .. x1 (front), width W(q), wave; laid out from the mantle's flank
    const nu = round((o.nu ?? 150) * FINE), nv = round(64 * FINE) * 2;
    thin.grid(nu, nv, (u, v, t, i, j) => {
      const q = clamp(u, 0.0005, 0.9995), p = 1 - abs(v * 2 - 1), tp = v < 0.5 ? 1 : -1, x = lerp(o.x0, o.x1, q), w = o.W(q) * (1 + 0), rb = radAt(x) * swell(x), el = o.el ?? 0.12, ang = PI / 2 - el;
      const root = rb * 0.80, reach = root + p * (w * (1 + (o.scal ?? 0) * p * p * sin(q * 37 + 0.6)) + rb * 0.2), wave = (o.amp ?? 0.9) * pow(p, 1.35) * sin(PH - q * (o.k ?? 5.2) + (o.ph ?? 0) + (sg > 0 ? 0.35 : 0)) * (1 - (o.calm ?? 0) * sst(0.55, 0.95, q)) + (o.lift ?? 0.1) * p * w - (o.sag ?? 0) * p * p * w + (o.rip ?? 0) * pow(p, 3) * (sin(q * 31 - PH) + 0.5 * sin(q * 53 + 1.3 - PH));
      const sweep = (o.sweep ?? 0) * p * p * w, th = (o.th ?? 0.05) + 0.62 * rb * pow(max(0, 1 - p * (w + rb * 0.2) / (rb * 0.62 + 0.25)), 2.6) * 0.8 + 0.10 * (1 - p);
      const e = p > 0.97 ? sqrt(max(0, 1 - pow((p - 0.97) / 0.03, 2))) : 1; put(t, [x + sweep, rb * cos(ang) * 0.5 + wave + tp * th * e, sg * reach], [x, 0.4, sg * reach]);
      t[6] = (x + 17) / 17; t[7] = tp < 0 ? 0.55 : 0.12 * p; t[8] = w; t[9] = 4; t[10] = sst(0.12, 0.7, p); t[11] = q; t[12] = p; t[13] = o.rays ?? 0;
    }, { flip: sg > 0 });
  }
  if (V === 'a') for (const sg of [-1, 1]) fin(sg, { x0: -16.8, x1: -8.8, W: (q) => 3.7 * pow(sin(PI * pow(q, 0.80)), 0.74) * (1 - 0.10 * q), amp: 0.70, k: 4.2, sweep: -0.16, th: 0.045, rip: 0.10, scal: 0.018, nu: 220 });
  if (V === 'b') for (const sg of [-1, 1]) fin(sg, { x0: -16.5, x1: -3.4, W: (q) => 6.7 * pow(sin(PI * pow(q, 0.76)), 1.28), amp: 1.05, k: 5.4, sweep: -0.12, th: 0.045, nu: 260, rip: 0.09, scal: 0.010, calm: 0.9 });

  // ---- arms: where each one leaves the head, and its shape
  const DX = V === 'c' ? 1.55 : 0, HX = 2.2 + DX, RB = 1.30, arms = armsOf({ HX, RB });
  const TM = V === 'c' ? 0.022 : 0.035, taper = (q, e = 0.86) => pow(max(0, 1 - q), e) * (1 - TM) + TM;
  const radOf = (A, q) => A.stem ? A.r * lerp(1.06, 0.76, q) * sqrt(max(0.0004, 1 - pow(max(0, 1 - (1 - q) * A.len / (A.r * 0.8)), 2))) : A.r * (A.tent ? 1 : taper(q, A.e)) * (1 + 0.10 * sst(0.0, 0.13, q) * sst(0.4, 0.13, q));
  // the two half axes of the section: [across, through]
  const sec = (A, q) => { if (!A.tent) { const r = radOf(A, q); return [r, r]; } const st = A.r * lerp(1, 0.74, sst(0, 0.7, q)), c0 = A.club ?? 0.815, b = sst(c0 - 0.03, c0 + 0.045, q) * pow(max(0, 1 - pow(max(0, (q - c0) / (1 - c0)), 2.2)), 0.8); if (V === 'c') return [st * (1 + 0.3 * sst(0.9, 0.97, q)), st * (1 + 0.3 * sst(0.9, 0.97, q))]; const tip = q > c0 ? pow(max(0, 1 - (q - c0) / (1 - c0)), 0.7) * 0.9 + 0.1 : 1; return [st * tip + A.r * 1.95 * b, st * tip + A.r * 0.5 * b]; };
  const place = (A, q, th, k = 1) => { // a place on an arm's skin
    const f = at(A, q), [a, b] = sec(A, q), c = cos(th), s = sin(th), ax = abs(atan2(s, c)); const web = exp(-pow((ax - 1.10) / 0.17, 2)) * (A.tent ? (q > (A.club ?? 0.815) ? 0.30 : 0) : (V === 'c' ? 0.05 : 0.17) * sst(0.05, 0.2, q)) * (0.80 + 0.20 * sin(q * A.len * 9 + (s > 0 ? 0 : 1.5)));
    const keel = A.keel ? exp(-pow((PI - ax) / 0.30, 2)) * A.keel * sst(0.04, 0.3, q) * sst(1, 0.6, q) : 0; let g = 1 + keel; if (V === 'c' && !A.tent) { const z = q * A.len * 1.55, fr = z - floor(z); g *= 1 + 0.17 * sst(0.1, 0.4, -c) * (fr - 0.35) * (A.child ? 1 : (HERO ? sst(0.16, 0.30, q * (A.stem ? 0.53 : 1)) : sst(0.12, 0.26, q * (A.stem ? 0.53 : 1)))) * (A.child ? sst(1.0, 0.62, q) : 1); }
    const du = (c > 0 ? 0.66 : 1.0) * c * b * g * k, dw = (s * (1 + web) * a * g) * k; return { f, du, dw, p: ad(ad(f.p, f.u, du), f.w, dw), c, a, b };
  };
  const sk = [];                                                                // sucker, hook: built once, stamped many times
  const cup = (() => { const pr = [[1.30, -0.46], [0.94, -0.24], [0.76, -0.06], [0.84, 0.12], [0.98, 0.27], [1.0, 0.40], [0.91, 0.49], [0.76, 0.45], [0.61, 0.27], [0.40, 0.10], [0.05, 0.03]]; return pr; })();
  const stamp = (f, base, ax, r, A, q, glow) => { // a sucker: a cup on a short stalk
    const t1 = nm(ad(f.t, ax, -dt(f.t, ax))), t2 = cr(ax, t1), n = cup.length - 1, m = HERO ? (r > 0.12 ? 18 : 12) : MAP ? 12 : 9; skin.grid(n, m, (u, v, o) => { const [cr_, h] = cup[round(u * n)], a = v * TAU, k = r; const p = ad(ad(ad(base, t1, cos(a) * cr_ * k), t2, sin(a) * cr_ * k), ax, h * k); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[0]; o[4] = p[1]; o[5] = p[2]; o[6] = u; o[7] = 1; o[8] = r; o[9] = 3; o[11] = a; o[13] = glow; }, { wrap: true, flip: true }); };
  const claw = (f, base, ax, back, r, h) => { const m = HERO ? 10 : 7, n = HERO ? 12 : 7, bk = nm(ad(back, ax, -dt(back, ax))), w = cr(ax, bk); skin.grid(n, m, (u, v, o) => { const a = u * 1.95, c = ad(ad(base, ax, h * sin(a) * 0.95), bk, h * (1 - cos(a)) * 0.72), rr = r * pow(max(0.0, 1 - u), 0.75) + 0.004, d = nm(ad(ml(ax, cos(a)), bk, sin(a))), e = cr(w, d), g = v * TAU, p = ad(ad(c, w, cos(g) * rr * 0.72), e, sin(g) * rr); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = p[0]; o[4] = p[1]; o[5] = p[2]; o[6] = u; o[8] = rr; o[9] = 6; o[11] = g; }, { wrap: true }); };
  const LK = HERO ? 1 : 1.75, bead = (p, n, r, k, hue) => { r *= LK; const t1 = nm(cr(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t2 = cr(n, t1), m = HERO ? 10 : 7, nn = HERO ? 5 : 3; skin.grid(nn, m, (u, v, o) => { const a = 0.12 + u * 1.63, c = cos(a), s = sin(a), g = v * TAU, q = ad(ad(ad(p, n, (c * 0.72 - 0.12) * r), t1, s * cos(g) * r), t2, s * sin(g) * r); o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = q[0]; o[4] = q[1]; o[5] = q[2]; o[6] = u; o[7] = k; o[8] = r; o[9] = 7; o[13] = hue; }, { wrap: true }); beads.push([p, n, k, hue]); };
  const E0 = arms[0].b0;
  function armMesh(A) {
    const nS = round((A.tent ? 380 : 330) * FINE * clamp(A.len / 15, 0.35, 1.6)), nA = round(36 * max(0.7, FINE)), f0 = at(A, 0), rs = A.rest || { p: A.b0, t: f0.t, u: f0.u, w: f0.w };
    skin.grid(nS, nA, (u, v, o) => { const th = v * TAU, q = A.q0 ? lerp(A.q0, 1, u) : u, e = place(A, q, th), s = q * A.len, rr = ad(ad(ad(rs.p, rs.t, s + (A.s0 ?? 0)), rs.u, e.du), rs.w, e.dw); o[0] = e.p[0]; o[1] = e.p[1]; o[2] = e.p[2]; o[3] = rr[0]; o[4] = rr[1]; o[5] = rr[2]; const qq = A.qa ? lerp(A.qa[0], A.qa[1], q) : q; o[6] = qq; o[7] = sst(-0.12, 0.62, e.c) * (V === 'a' && A.tent ? 0.62 : 0.95); o[8] = max(e.a, 0.03); o[9] = 2; o[10] = sst(0.34, 0.06, e.a) * 0.7; o[11] = th > PI ? th - TAU : th; o[12] = A.len; o[13] = A.id * 0.37; }, { wrap: true, flip: true });
    // suckers in two rows on the arms, four on a club; hooks for Ithaca's own
    if (V !== 'c') {
      if (!A.tent) { let s = A.len * 0.085, k = 0; while (s < A.len * 0.975) { const q = s / A.len, r = radOf(A, q), rs_ = max(0.030, r * (0.34 + 0.08 * sst(0.0, 0.25, q) * sst(0.6, 0.3, q))), sg = k % 2 ? 1 : -1, th = sg * 0.50, e = place(A, q, th, 0.97), ax = nm(ad(e.f.u, e.f.w, sg * 0.30)); stamp(e.f, e.p, ax, rs_, A, q, 1); s += rs_ * (HERO ? 1.16 : 1.3); k++; } }
      else { const c0 = (A.club ?? 0.815) - 0.02; let s = A.len * c0, k = 0; while (s < A.len * 0.992) { const q = s / A.len, [a, b] = sec(A, q), cen = sst(c0, c0 + 0.05, q) * sst(1.0, 0.93, q), big = a * lerp(0.17, 0.40, cen), sg = k % 2 ? 1 : -1; for (const [off, sz] of [[0.42, big], [0.86, big * 0.52]]) { const f = at(A, q + (off > 0.6 ? 0.4 * big / A.len : 0)), p = ad(ad(f.p, f.u, 0.66 * b * sqrt(max(0, 1 - off * off * 0.8)) * 0.96), f.w, sg * off * a), ax = nm(ad(f.u, f.w, sg * (off > 0.6 ? 0.5 : 0.16))); stamp(f, p, ax, sz, A, q, 1); } s += max(0.05, big * 1.12); k++; }
        for (let q = 0.32; q < c0 - 0.01; q += 0.026) for (const sg of [-1, 1]) { const e = place(A, q + (sg > 0 ? 0.006 : 0), sg * 0.45, 0.96); stamp(e.f, e.p, nm(ad(e.f.u, e.f.w, sg * 0.3)), A.r * 0.20, A, q, 0.6); } }
    } else {
      let s = A.len * (A.q0 ? A.q0 + 0.01 : 0.12), k = 0; const end = A.stop ?? 0.97; while (s < A.len * end) { const q = s / A.len, r = A.tent ? A.r * 0.6 : radOf(A, q), sg = k % 2 ? 1 : -1, e = place(A, q, sg * 0.46, 0.94), ax = nm(ad(e.f.u, e.f.w, sg * 0.42)), hh = max(0.09, r * (A.tent ? 0.6 : 1.08)); if (!A.tent || q > 0.62) claw(e.f, e.p, ax, ml(e.f.t, -1), hh * 0.27, hh); s += hh * (HERO ? 0.98 : 1.1) * (A.tent ? 1.8 : 1) * (A.sparse ? 2 : 1); k++; }
      if (A.child) { const q = A.grab ? 0.93 : 0.955, f = at(A, q), rr = radOf(A, q) * 1.12; claw(f, ad(f.p, f.t, -rr * 0.3), f.t, f.u, rr, A.grab ? 1.5 : rr * 7 + 0.25); }
    }
    if (V === 'b') { // light organs down the back of the arm: large ones along the two lines, sparks between
      let s = A.len * (A.tent ? 0.10 : 0.10), k = 0; while (s < A.len * (A.tent ? 0.80 : 0.965)) { const q = s / A.len, [a] = sec(A, q); const pul = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(s * 0.62 - PH + A.id * 0.74), 2), hue = sst(0.35, 0.95, q); for (const sg of [-1, 1]) { const e = place(A, q, sg * (PI - 0.72), 0.985), n = nm(ad(ml(e.f.u, e.du), e.f.w, e.dw)); bead(e.p, n, max(0.030, a * (k % 4 === 0 ? 0.150 : 0.085) * (A.tent && !HERO ? 1.7 : 1)), (k % 4 === 0 ? 1.5 : 0.8) * (A.tent && !HERO ? 1.25 : 1) * pul, hue); } s += max(0.11, a * 0.42); k++; }
      if (!A.tent) { const f = at(A, 0.995); bead(f.p, f.t, 0.10, 2.4, 1); } // a lure at the tip
      else { const c0 = A.club ?? 0.815; for (let i = 0; i < 9; i++) { const q = c0 + 0.02 + i * 0.018, e = place(A, q, PI, 1), n = ml(e.f.u, -1); bead(e.p, n, 0.10 * (1 - i * 0.05), 1.7, 1); } } }
  }
  for (const A of arms) armMesh(A);

  // ---- the head
  const EYES = V === 'c' ? [{ c: [2.05, 1.34, 0], ax: nm([0.10, 1, 0]), r: 1.62 }, ...[-1, 1].map((sg) => ({ c: [2.62, 0.62, sg * 1.50], ax: nm([0.16, 0.92, sg * 0.66]), r: 0.90, small: true }))] : [-1, 1].map((sg) => { const ax = nm([0.10, eyeUp, sg]); return { c: [1.85, 0.30 + 0.35 * eyeUp, sg * 1.66], ax, r: { a: 1.50, b: 1.40 }[V] }; });
  for (const e of EYES) { const dn = V === 'c' ? nm([1, 0, 0]) : nm([0.25, -1, 0]); e.lid = nm(ad(e.ax, dn, HERO ? 0.17 : 0.0)); e.brow = nm(ad(e.ax, dn, HERO ? 0.42 : 0.0)); }
  const stubs = arms.filter((A) => !A.child).map((A) => { const n = 7, S = []; for (let i = 0; i <= n; i++) { const s = i / n * 3.3, q = s / A.len; S.push([at(A, q).p, (A.tent ? A.r : radOf(A, q)) * lerp(1.05, 0.72, sst(1.7, 3.3, s))]); } return S; });
  const lidH = V === 'c' ? 0.50 : 0.60, sdf = (p) => {
    let d = smin(capR(p, [-2.2, 0, 0], [0.9, 0.02, 0], 1.80, 1.95), capR(p, [1.0, 0.05, 0], [2.9 + DX, 0, 0], V === 'c' ? 1.80 : 2.0, 1.80), 0.5);
    for (const e of EYES) { const eyeR = e.r; d = smin(d, hypot(p[0] - e.c[0] + 0.05, p[1] - e.c[1] * 0.92, p[2] - e.c[2] * 0.90) - eyeR * 1.17, 0.75); }
    if (V !== 'c') { let fn = capR(p, [-1.0, -1.65, 0], [2.6, -2.75, 0], 1.0, 0.64); fn = smax(fn, -capR(p, [1.4, -2.38, 0], [3.8, -3.12, 0], 0.32, 0.56), 0.08); fn = smax(fn, p[0] - 2.85 - (p[1] + 2.75) * 0.3, 0.12); d = smin(d, fn, 0.35); }
    if (p[0] > 1.2 + DX) { let g = 9; for (const S of stubs) for (let i = 0; i < S.length - 1; i++) { const q = capR(p, S[i][0], S[i + 1][0], S[i][1], S[i + 1][1]); g = i ? smin(g, q, 0.16) : smin(g, q, 0.16); } d = smin(d, g, 0.55); d = smin(d, hypot(p[0] - 3.7 - DX, p[1], p[2]) - 0.95, 0.4); }
    for (const e of EYES) { const eyeR = e.r, q = sb(p, e.c), h = dt(q, e.lid), lr = eyeR * sqrt(1 - lidH * lidH); d = smin(d, ring(p, ad(e.c, e.lid, eyeR * lidH * 1.02), e.lid, lr * 1.07, eyeR * 0.165), 0.26); d = smin(d, ring(p, ad(e.c, e.lid, eyeR * lidH * 0.50), e.lid, lr * 1.46, eyeR * 0.11), 0.34); if (V !== 'c') d = smin(d, ring(p, ad(e.c, e.brow, eyeR * 0.50), e.brow, eyeR * 1.05, eyeR * 0.15), 0.30); d = smax(d, -(ln(q) - eyeR * 1.02), 0.05); if (h > 0) d = smax(d, -(sqrt(max(0, dt(q, q) - h * h)) - lr * 0.90), 0.10); }
    return d; };
  { const [P, N, I] = polygonize(sdf, [-2.6, -4.7, -5.0], [6.8 + DX, 4.7, 5.0], HERO ? num('h', 0.085) : MAP ? 0.11 : 0.13);
    skin.raw(P, N, I, (p, n) => { const rr = hypot(p[1], p[2]) || 1, nr = (n[1] * p[1] + n[2] * p[2]) / rr, inn = sst(0.15, -0.55, nr) * sst(3.0 + DX, 4.4 + DX, p[0]), bel = sst(-0.6, -2.4, p[1]) * 0.55 * sst(4.5 + DX, 2 + DX, p[0]); let lid = 0; for (const e of EYES) { const eyeR = e.r, q = ln(sb(p, ad(e.c, e.ax, eyeR * lidH))); lid = max(lid, sst(eyeR * 1.22, eyeR * 0.86, q)); } return { a: [0.02, clamp(max(inn, bel) + (V === 'a' ? lid * 0.25 : 0)), 1.5, V === 'c' ? 1 : 1], b: [0, 0, 0, 0] }; }); }
  for (const e of EYES) { let g = e.ax; if (gaze) { const w = nm(sb(gaze, e.c)); if (dt(w, e.ax) > 0.1) { g = nm(ad(ml(e.ax, 1), w, 0.65)); } } eyes.push({ ...e, look: g }); }
  { // the beak, deep in the crown of arms
    const hk = (sy, l, w) => skin.grid(10, 12, (u, v, o) => { const a = u * 1.3, g = v * TAU, r = w * pow(1 - u, 0.7) + 0.01, c = [3.9 + DX + l * sin(a), sy * (0.42 - 0.40 * (1 - cos(a)) * 1.2), 0], p = [c[0] - sin(g) * r * 0.2, c[1] + sin(g) * r * 0.7, c[2] + cos(g) * r]; o.set([...p, ...p, u, 0, r, V === 'c' ? 6 : 3, 0, g, 0, 0]); if (V !== 'c') o[6] = 0.9; }, { wrap: true, flip: true }); hk(1, 1.0, 0.5); hk(-1, 0.85, 0.45); }

  // ---- what each look adds to the mantle
  if (V === 'b') {
    // rows of light organs along the mantle, a ring round each eye, a constellation scattered over the back
    const onM = (x, a, k = 1) => { const r = radAt(x) * swell(x), p = D([x, r * cos(a) * (cos(a) < 0 ? 0.93 : 0.97), r * sin(a)]), dr = (radAt(x + 0.1) - radAt(x - 0.1)) / 0.2, n = tw(x, nm([-dr, cos(a), sin(a)])); return [p, n]; };
    for (const sg of [-1, 1]) for (const [a, st, sz, br] of (HERO ? [[0.34, 0.78, 0.150, 0.95], [1.02, 0.92, 0.140, 0.85], [2.0, 1.0, 0.085, 0.6]] : [[0.34, 0.52, 0.085, 1.15], [1.02, 0.74, 0.07, 0.8], [2.2, 0.8, 0.07, 0.7]])) { let k = 0; for (let x = -0.7; x > -15.4; x -= st) { const [p, n] = onM(x, sg * a * (1 - 0.0 * k)); bead(p, n, sz * (k % 3 ? 0.75 : 1.3), br * (k % 3 ? 0.6 : 1.5) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(x * 0.55 + PH), 2)), 0.12 * (k % 3 === 0 ? 1 : 0)); k++; } }
    _s = 91; for (let i = 0; i < (HERO ? 70 : 190); i++) { const x = -0.6 - 14.5 * pow(rnd(), 0.9), a = R(-1.7, 1.7), [p, n] = onM(x, a); bead(p, n, R(0.018, 0.040), R(0.15, 0.7), rnd() < 0.2 ? 0.8 : 0.05); }
    for (const e of EYES) { const t1 = nm(cr(e.ax, [0, 1, 0])), t2 = cr(e.ax, t1), eyeR = e.r, lr = eyeR * 1.40; for (let i = 0; i < 11; i++) { const g = i / 11 * TAU + 0.2, d = nm(ad(ml(t1, cos(g)), t2, sin(g))); let o = ad(ad(e.c, d, lr), e.ax, eyeR * 1.2), k = 0; while (k++ < 60) { const q = sdf(o); if (q < 0.01) break; o = ad(o, e.ax, -max(0.01, q * 0.7)); } bead(o, nm(ad(e.ax, d, 0.4)), 0.085, 1.2, 0.5); } }
  }
  if (V === 'c') {
    // the crown: rings of plates, seven to a ring, each ring's points lying over the roots of the ring ahead of it
    const rings = [[-15.4, 3.2, 3, 0.5, 0.35], [-13.5, 3.4, 5, 0, 0.45], [-11.5, 3.6, 5, 0.5, 0.55], [-9.4, 3.7, 7, 0, 0.70], [-7.2, 3.9, 7, 0.5, 0.95], [-5.0, 4.2, 7, 0, 1.35], [-2.9, 5.4, 7, 0.5, 3.3]];
    rings.forEach(([x0, len, n, off, fl], ri) => { for (let k = 0; k < n; k++) { const pc = (k + off) / n * TAU, hw = PI / n * 1.22, last = ri === rings.length - 1, L_ = len * (last ? (cos(pc) > 0.8 ? 0.80 : cos(pc) > -0.3 ? 1.16 : 0.80) : 1 + 0.10 * sin(k * 2.4 + ri)), open = 0.10 * sin(PH - ri * 0.55) + 0.06;
      const nu = round(74 * FINE), nv = round(48 * FINE) * 2;
      skin.grid(nu, nv, (u, v, o) => { const t = clamp(u, 0.002, 0.998), tp = v < 0.5 ? 1 : -1, w = 1 - abs(v * 2 - 1), uu = (v < 0.5 ? v * 4 - 1 : 3 - v * 4); const wd = pow(sin(PI * clamp(0.16 + t * 0.84, 0, 1)), 0.55) * (1 - 0.0 * t) * (t > 0.55 ? lerp(1, 0.80, sst(0.55, 1, t)) : 1); // a pointed leaf
        const point = t > 0.72 ? pow((1 - t) / 0.28, 0.62) : 1, half = hw * min(wd, 1) * point, a = pc + uu * half, x = x0 + t * L_ - 0.5 * (1 - 0) * uu * uu * t * L_ * 0.18, xb = min(x, -0.05);
        const rb = radAt(xb) * swell(xb), arch = (1 - uu * uu) * 0.20 * rb * 0.42 * sin(PI * min(1, t * 1.1)) + 0.10 * exp(-uu * uu * 60) * sst(0.05, 0.4, t), lift = 0.16 + (fl + open) * pow(t, 2.4) + 0.20 * sst(0, 0.3, t), tk = 0.17 * sqrt(max(0, 1 - pow(abs(uu), 9))) * sqrt(max(0, 1 - pow(t, 26))) * (0.55 + 0.45 * sst(1, 0.55, t)) + 0.003, r = rb + lift + arch + tp * tk;
        const pp = [x, r * cos(a), r * sin(a)]; put(o, pp, [x, rb * cos(a) * 1.1, rb * sin(a) * 1.1 + ri * 3]); o[6] = t; o[7] = tp < 0 ? 1 : 0; o[8] = 0.2; o[9] = 5; o[10] = 0.25; o[11] = uu; o[12] = t; o[13] = ri; }, { wrap: true, flip: true }); } });
    // sails: three pairs of ribbed fins standing out between the plates, the last pair the largest
    for (const sg of [-1, 1]) { fin(sg, { x0: -15.6, x1: -9.8, W: (q) => 5.0 * pow(sin(PI * pow(q, 0.62)), 0.8) * (1 - 0.35 * q), amp: 0.9, k: 3.6, sweep: -0.55, th: 0.03, rays: 11, lift: 0.18 }); fin(sg, { x0: -10.0, x1: -6.2, W: (q) => 3.7 * pow(sin(PI * pow(q, 0.62)), 0.8) * (1 - 0.3 * q), amp: 0.7, k: 3, sweep: -0.55, th: 0.03, rays: 8, ph: -1.6, lift: 0.2, nu: 90 }); fin(sg, { x0: -5.8, x1: -2.8, W: (q) => 2.9 * pow(sin(PI * pow(q, 0.62)), 0.8) * (1 - 0.3 * q), amp: 0.5, k: 3, sweep: -0.5, th: 0.03, rays: 6, ph: -3, lift: 0.22, nu: 80 }); }
  }
  return { skin, thin, eyes, arms, beads, at, D };
}

// the base of each arm round the head: its angle from the back (degrees), and the way it first points
const armRoot = (o, deg, r = 1) => { const a = deg * RAD, e = [0, cos(a), sin(a)]; return { b0: [o.HX, e[1] * o.RB * 0.96, e[2] * o.RB], n0: ml(e, -1), sp: [16 * e[2], 14 * e[1]] }; };

// ------------------------------------------------------------------------------------------------ poses
// each arm: [angle round the head, length, thickness, yaw keys, pitch keys, suckers' turn toward ...]
function swimPose(o) {
  const N = round(260 * max(0.6, FINE)), L_ = [], spec = [
    [22, 16.5, 1.00, [[0, 0], [0.28, 20], [0.54, -8], [0.76, -52], [0.90, -170], [1, -430]], [[0, 2], [0.4, 6], [1, -4]], 0.35],
    [-22, 18.0, 1.02, [[0, 0], [0.24, -26], [0.50, 6], [0.72, 30], [0.88, -20], [1, -210]], [[0, 4], [0.4, 10], [1, 0]], 0.3],
    [67, 18.5, 1.08, [[0, 4], [0.22, 46], [0.46, 44], [0.70, -6], [0.86, -30], [1, 150]], [[0, -4], [0.5, 4], [1, 2]], 0.5],
    [-67, 17.0, 1.08, [[0, -4], [0.22, -54], [0.46, -62], [0.70, -4], [0.86, 90], [1, 380]], [[0, -4], [0.5, 3], [1, 3]], 0.5],
    [112, 19.0, 1.14, [[0, 14], [0.18, 66], [0.38, 88], [0.62, 66], [0.80, 0], [0.92, -110], [1, -330]], [[0, 4], [0.5, 0], [1, 0]], 0.55],
    [-112, 20.0, 1.14, [[0, -14], [0.16, -62], [0.36, -96], [0.58, -92], [0.78, -40], [0.90, -20], [1, -190]], [[0, 4], [0.5, 0], [1, 0]], 0.55],
    [157, 16.0, 0.98, [[0, 2], [0.26, 30], [0.50, 12], [0.74, 34], [0.88, 100], [1, 340]], [[0, 8], [0.4, 2], [1, 0]], 0.35],
    [-157, 16.5, 0.98, [[0, -2], [0.26, -30], [0.50, -18], [0.74, -52], [0.88, -120], [1, -330]], [[0, 8], [0.4, 2], [1, 0]], 0.35],
  ];
  spec.forEach(([deg, len, r, y, p, up], i) => { const B = armRoot(o, deg), w = (q) => (15 * pow(q, 0.7) + 11 * q * q) * sin(PH - q * 5.2 + i * 1.7); const yaw = (q) => B.sp[0] * (1 - 0.4 * q) + kf(y, q) + w(q), pit = (q) => B.sp[1] * (1 - sst(0, 0.5, q)) + kf(p, q) + 5 * q * sin(PH - q * 4 + i * 2.3 + 1);
    if (V === 'c') { L_.push(...forked(B, len, r * 1.12, yaw, pit, N, i, up)); return; }
    r *= 1.12; L_.push({ ...byKeys(B.b0, len, yaw, pit, B.n0, N, [0, up, 0], 0.012 * up), b0: B.b0, r, id: i, keel: V === 'a' && abs(deg) === 112 ? 0.22 : 0 }); });
  [[134, 33.0, [[0, 0], [0.10, 16], [0.26, 6], [0.42, -26], [0.60, -4], [0.76, 26], [0.88, 0], [1, -74]]], [-134, 34.5, [[0, 0], [0.10, -24], [0.24, -30], [0.40, 24], [0.56, 16], [0.70, -30], [0.84, -34], [0.92, 10], [1, 110]]]].forEach(([deg, len, y], i) => { if (V === 'c') len -= 3.0; const B = armRoot(o, deg), yaw = (q) => B.sp[0] * 0.8 * (1 - sst(0, 0.4, q)) + kf(y, q) + (15 * q) * sin(PH - q * 6.5 + i * 2.2), pit = (q) => B.sp[1] * 0.7 * (1 - sst(0, 0.25, q)) + 4 * q * sin(PH - q * 5 + i);
    L_.push({ ...byKeys(B.b0, len, yaw, pit, B.n0, round(N * 1.6), [0, 1, 0], 0.02), b0: B.b0, r: V === 'b' ? 0.42 : 0.42, tent: true, id: 8 + i }); if (V === 'c') L_.push(...grapnel(L_[L_.length - 1], N)); });
  return L_;
}
// Ithaca's own: an arm that forks past its middle
function forked(B, len, r, yaw, pit, N, i, up, qf = 0.52) {
  const main = { ...byKeys(B.b0, len, yaw, pit, B.n0, N, [0, up, 0], 0.012 * up), b0: B.b0, r, id: i }, out = [], f = at(main, qf), full = main; const cut = floor(N * (qf + 0.035)), K = (a) => a.slice(0, cut + 1);
  const stem = { ...main, P: K(main.P), T: K(main.T), U: K(main.U), W: K(main.W), n: cut, len: len * cut / N, r, b0: B.b0, id: i, qa: [0, cut / N], stem: true, stop: 0.9 }; out.push(stem);
  const rf = r * 0.66, y0 = yaw(qf), p0 = pit(qf);
  for (const s of [-1, 1]) { const l2 = len * (1 - qf) * (s > 0 ? 1.0 : 0.82), P0 = ad(f.p, f.w, 0); const spr = (q) => s * 30 * sst(0, 0.22, q) * (1 - 0.3 * q); const A = byKeys(P0, l2, (q) => yaw(qf + q * (1 - qf) * (s > 0 ? 1 : 0.9)) + spr(q) + (s < 0 ? 60 * q * q * sign(yaw(1) - y0) * -1 : 0), (q) => pit(qf + q * (1 - qf)) + s * 7 * sst(0, 0.3, q), f.u, round(N * 0.6), [0, up, 0], 0.02 * up);
    out.push({ ...A, b0: P0, r: rf, id: i + s * 0.3, child: true, sparse: main.sparse, qa: [qf, 1], e: 0.94, s0: qf * len, rest: { p: B.b0, t: main.T[0], u: main.U[0], w: main.W[0] } }); }
  return out;
}
// the same from a finished line: two branches that part from it to either side
function forkedLine(main, B, r, i, N, spread, curl, qf = 0.5) {
  const f = at(main, qf), cut = floor(main.n * (qf + 0.03)), K = (a) => a.slice(0, cut + 1), out = [{ ...main, P: K(main.P), T: K(main.T), U: K(main.U), W: K(main.W), n: cut, len: main.len * cut / main.n, r, b0: B.b0, id: i, qa: [0, qf], stem: true, stop: 0.9 }];
  for (const s of [-1, 1]) { const pts = [f.p]; for (const q of [0.10, 0.28, 0.52, 0.78]) { const g = at(main, qf + (1 - qf) * q * (s > 0 ? 1 : 0.84)); const fl = main.flat; pts.push(fl ? ad(ad(g.p, nm(cr(g.t, fl)), s * spread * sst(-0.05, 0.75, q)), fl, (s > 0 ? 0.10 : 0.35) * q) : ad(ad(g.p, g.w, s * spread * sst(-0.05, 0.75, q)), g.u, s * spread * 0.25 * q)); } const A = byPoints(pts, round(N * 0.7), f.u, null, 0, [curl[0] * (s > 0 ? 1 : -0.8), curl[1], curl[2]]);
    out.push({ ...A, b0: f.p, r: r * 0.66, id: i + s * 0.3, child: true, sparse: main.sparse, qa: [qf, 1], e: 0.94, s0: qf * main.len, rest: { p: B.b0, t: main.T[0], u: main.U[0], w: main.W[0] } }); }
  return out;
}
// and its feeding tentacles end in a grapnel: three hooked fingers and a great claw between them
function grapnel(A, N) { const f = at(A, 0.985), out = []; for (let k = 0; k < 3; k++) { const g = k / 3 * TAU + PI / 2, d = nm(ad(ml(f.u, cos(g)), f.w, sin(g))), P = [f.p], len = 4.3, n = round(N * 0.35); let p = f.p, t = nm(ad(f.t, d, 0.25)); const ax = nm(cr(f.t, d)); for (let i = 0; i < n; i++) { const q = i / n; t = rotA(t, ax, (q < 0.30 ? 1.5 : -1.75) * len / n * 0.62); p = ad(p, t, len / n); P.push(p); } out.push({ ...frames(P, ml(d, -1), null), len, b0: f.p, r: 0.42, id: A.id + k * 0.2, child: true, grab: true, qa: [0.8, 1], e: 0.62, s0: 30 + k * 4, stop: 0.86, rest: { p: A.b0, t: A.T[0], u: A.U[0], w: A.W[0] } }); } return out; }

// ------------------------------------------------------------------------------------------------ the hero shot
// where everything stands in the picture: (across, down, distance). The squid rises out of the trench on the right; the Pike,
// upper left, has turned its lamp on it.
function heroPlan(U, FL, cs) {
  const z = [0, 0, 1], C = V === 'c';
  return {
    head: C ? U(0.655, 0.545, 32.5) : U(0.665, 0.575, 33), tail: { a: U(0.855, 1.00, 43.5), b: U(0.850, 1.02, 44), c: U(0.875, 1.02, 43) }[V], face: C ? [-0.30, 0.10, 0.95] : [-0.50, 0.12, 0.86], nearSide: C ? 0 : -1, twist: { a: 0.55, b: 0.80, c: 0 }[V], wd: 38, eyeUp: 0.10, gaze: C ? U(0.44, 0.50, 10) : U(0.24, 0.40, 24), scale: 1.18, bend: [0.05, 0.03],
    sub: U(0.268, 0.300, 26.5), subScale: 0.70, aim: U(0.650, 0.590, 31), roll: -0.10, ang: 0.52, lamp: { a: 31, b: 40, c: 17 }[V], lampFwd: 2.0, lampCol: '#ffe9c8',
    arms: C ? [ // [angle round the head, thickness, places, the way its suckers face (right, up, toward us), curl [turns, length, axis], fork, options]
      [22, 0.98, [U(0.70, 0.28, 36), U(0.745, 0.19, 37.5), U(0.780, 0.150, 38)], [-0.8, -0.2, -0.45], [-0.6, 5, z], 3.0, { sparse: true }],
      [-14, 1.00, [U(0.755, 0.34, 32), U(0.815, 0.265, 32), U(0.865, 0.245, 32)], [-0.2, -0.9, -0.2], [-0.7, 4, z], 2.0],
      [67, 1.00, [U(0.62, 0.26, 37), U(0.572, 0.175, 38), U(0.525, 0.145, 38)], [-0.8, -0.5, -0.45], [0.7, 5, z], 3.0, { sparse: true }],
      [-40, 1.02, [U(0.765, 0.420, 29.5), U(0.825, 0.400, 28), U(0.868, 0.455, 27.5), U(0.872, 0.545, 27)], [-0.9, -0.1, 0.35], [-0.7, 3.4, z], 1.5],
      [112, 1.04, [U(0.545, 0.36, 37), U(0.43, 0.235, 39.5), U(0.29, 0.185, 41), U(0.16, 0.27, 40)], [0, -0.8, -0.35], [0.7, 6, z], 3.0, { sparse: true }],
      [-137, 1.08, [U(0.525, 0.500, 28.5), U(0.435, 0.605, 26.5), U(0.335, 0.665, 25.5), U(0.235, 0.655, 25.5)], [0.1, 0.9, 0.25], [-0.6, 4.0, z], 2.5],
      [157, 0.98, [U(0.52, 0.475, 35.5), U(0.42, 0.60, 34.5), FL(0.35, 0.720, 1.7), FL(0.28, 0.745, 1.5)], [0, -1, 0.1], [-0.6, 4, [0, 1, 0]], 2.0, { flat: true, sparse: true }],
      [-174, 1.00, [U(0.545, 0.53, 35.5), U(0.515, 0.67, 34), FL(0.455, 0.795, 2.2), FL(0.375, 0.86, 1.6)], [0.3, -0.8, 0.3], [0.8, 5, [0, 1, 0]], 2.2, { flat: true, sparse: true }],
    ] : [
      [22, 0.98, [U(0.69, 0.27, 36), U(0.735, 0.13, 37), U(0.80, 0.055, 36.5)], [-0.7, -0.2, 0.5], [-0.95, 6.5, z]],
      [-22, 1.02, [U(0.735, 0.33, 31), U(0.83, 0.225, 30), U(0.915, 0.225, 29)], [-0.2, -0.9, 0.35], [-1.05, 5.5, z]],
      [67, 1.02, [U(0.62, 0.26, 37), U(0.565, 0.12, 37.5), U(0.49, 0.055, 36.5)], [-0.8, -0.5, 0.2], [0.95, 6.5, z]],
      [-67, 1.10, [U(0.715, 0.395, 29), U(0.825, 0.365, 25.5), U(0.915, 0.440, 23.5), U(0.935, 0.560, 22.5)], [-0.9, -0.1, 0.35], [-1.0, 5, z]],
      [112, 1.08, [U(0.545, 0.36, 37), U(0.43, 0.235, 39.5), U(0.29, 0.185, 41), U(0.13, 0.27, 40), U(0.055, 0.40, 37)], [0, -0.8, 0.4], [0.9, 7, z]],
      [-112, 1.14, [U(0.525, 0.50, 28.5), U(0.42, 0.605, 26), U(0.285, 0.655, 25), U(0.155, 0.620, 26), U(0.085, 0.52, 27)], [0.1, 0.9, 0.25], [-0.95, 6.5, z]],
      [157, 1.0, [U(0.52, 0.475, 35.5), U(0.42, 0.60, 34.5), FL(0.32, 0.715, 0.9), FL(0.19, 0.745, 0.8)], [0, -1, 0.1], [-0.6, 7, [0, 1, 0]]],
      [-157, 1.02, [U(0.545, 0.53, 35.5), U(0.525, 0.65, 34.5), FL(0.485, 0.742, 1.5), FL(0.425, 0.765, 1.0)], [0.3, -0.8, 0.3], [0.8, 5, [0, 1, 0]]],
    ],
    // the feeding tentacles: one comes over the top of the Pike and closes round its stern, the other lies ready in the foreground
    tents: C ? [
      [134, 0.50, [U(0.545, 0.38, 38), U(0.47, 0.17, 38), U(0.36, 0.075, 34), U(0.23, 0.040, 30.5), U(0.150, 0.048, 28.2), U(0.114, 0.090, 27)], [0.75, -0.6, 0.35], null],
      [-134, 0.50, [U(0.515, 0.56, 28.5), U(0.455, 0.75, 25), U(0.355, 0.870, 23), U(0.245, 0.885, 22), U(0.170, 0.835, 21.5)], [0.35, 0.75, 0.55], null],
    ] : [
      [134, 0.46, [U(0.545, 0.38, 38), U(0.47, 0.17, 38), U(0.36, 0.085, 34), U(0.24, 0.072, 30), U(0.13, 0.082, 27), U(0.058, 0.155, 25), U(0.046, 0.260, 24), U(0.066, 0.315, 23.6)], [0.6, -0.6, 0.65], null],
      [-134, 0.46, [U(0.515, 0.56, 28.5), U(0.455, 0.75, 24.5), U(0.345, 0.865, 21.5), U(0.190, 0.850, 19.5), U(0.085, 0.725, 19)], [0.35, 0.75, 0.55], [-0.35, 2.2, z]],
    ],
    light: { key: [V === 'b' ? '#cfe6e2' : '#f7e8d6', { a: 0.92, b: 0.62, c: 0.80 }[V], [-0.62, 0.50, 0.75]], dome: { a: 0.48, b: 0.40, c: 0.42 }[V], up: V === 'c' ? '#b9b6a8' : '#86aab2', side: V === 'c' ? '#62625c' : '#3c5a64', dn: '#0c1c22', rims: [['#7fe6ff', { a: 1.5, b: 2.4, c: 1.2 }[V], [0.75, 0.45, -0.7]], ['#4fb0d8', { a: 1.2, b: 1.4, c: 0.9 }[V], [-0.7, 0.25, -0.8]], ['#6fdcec', { a: 0.8, b: 3.2, c: 0.5 }[V], [-0.62, -0.62, -0.42]]], tgt: [2, 4, -32] },
  };
}
// the Pike as its own scene builds it, without its camera and lights
async function pike(L) {
  const g0 = new THREE.Group(), s0 = new THREE.Scene(); history.replaceState(null, '', location.pathname + '?v=b&view=top&n=1&h=0.06&accent=%2338d4ff');
  const M = await import('./attacksub.js?in=squid'), fake = { ...L, getScene: () => s0, getRoot: () => g0, getRenderer: () => ({ render() {}, domElement: {} }), useCamera() {}, mark() {}, extra: {} }; await M.default(fake); history.replaceState(null, '', HREF);
  const g = new THREE.Group(), take = []; g0.traverse((o) => { if (o.isMesh) take.push(o); }); for (const o of take) { o.userData.id = 150; g.add(o); } return { g };
}
// the sea floor and the trench that cuts it, running away from us: silt over rock, a broken lip, walls going down into the dark
function trench(C) {
  const gx = C.gx ?? -3.4, wd = C.wd ?? 24, MP = !!C.map, NX = 420, NZ = 460, P = new Float32Array((NX + 1) * (NZ + 1) * 3), I = [], lipL = (z) => gx + (fbm(z * 0.06 + 3, 1.7, 0.3) - 0.5) * (MP ? 7 : 9) + (fbm(z * 0.31, 7.7, 2) - 0.5) * 3.2, lipR = (z) => gx + wd + (fbm(z * 0.05 + 31, 5.7, 0.3) - 0.5) * (MP ? 7 : 10) + (fbm(z * 0.29, 17.7, 2) - 0.5) * 3.4;
  const dune = (x, z) => (MP ? 0.12 : 1) * (fbm(x * 0.045 + 9, z * 0.045, 1) - 0.5) * 3.4 + (vn(x * 0.3, z * 0.3, 4) - 0.5) * (MP ? 0.25 : 0.7) + sin((x * 0.42 + z) * 2.7 + vn(x * 0.3 + 3, z * 0.3, 0) * 9) * 0.07 * sst(0.25, 0.65, vn(x * 0.16 + 40, z * 0.16, 0)) + (vn(x * 2.2, z * 2.2, 1) - 0.5) * 0.10;
  for (let j = 0; j <= NZ; j++) { const v = j / NZ, z = MP ? 42 - 47 * v : 6 - 150 * pow(v, 1.6) - 6 * v; for (let i = 0; i <= NX; i++) { const t = i / NX, L_ = lipL(z), R_ = lipR(z); let x, y, k = (j * (NX + 1) + i) * 3, wall = 0;
    if (t < 0.40) { const q = 1 - t / 0.40; x = L_ - 62 * pow(q, 1.7); y = dune(x, z) - 1.6 * exp(-(L_ - x) / 1.6); wall = exp(-(L_ - x) / 1.2); }
    else if (t < 0.56) { const q = (t - 0.40) / 0.16; y = -1.6 - 50 * pow(q, 1.15); x = L_ + 5.5 * q + 1.2 * sst(0, 0.05, q); if (MP) { const e = q * 5 + (fbm(z * 0.12, 2.2, 5) - 0.5) * 2.2, k = floor(e), f = e - k, h = -2.2 - 4.6 * max(0, k + sst(0.55, 1, f)) * (1 + 0.25 * q); y = lerp(-0.8, h, sst(0, 0.10, q)); x = L_ + 7.2 * q; } wall = 1; y += dune(L_, z) * (1 - q); }
    else if (t < 0.60) { const q = (t - 0.56) / 0.04; y = -51.6; x = lerp(L_ + 6.7, R_ - 6.7, q); wall = 0.5; }
    else if (t < 0.76) { const q = 1 - (t - 0.60) / 0.16; y = -1.6 - 50 * pow(q, 1.15); x = R_ - 5.5 * q - 1.2 * sst(0, 0.05, q); if (MP) { const e = q * 5 + (fbm(z * 0.13 + 40, 2.2, 5) - 0.5) * 2.2, k = floor(e), f = e - k, h = -2.2 - 4.6 * max(0, k + sst(0.55, 1, f)) * (1 + 0.25 * q); y = lerp(-0.8, h, sst(0, 0.10, q)); x = R_ - 7.2 * q; } wall = 1; y += dune(R_, z) * (1 - q); }
    else { const q = (t - 0.76) / 0.24; x = R_ + 50 * pow(q, 1.7); y = dune(x, z) - 1.6 * exp(-(x - R_) / 1.6); wall = exp(-(x - R_) / 1.2); }
    if (wall > 0.02) { const s = t < 0.58 ? 1 : -1, st = fbm(x * 0.10, y * 0.55, z * 0.10 + 7, 4) - 0.5, ch = fbm(x * 0.32 + 5, y * 0.12, z * 0.34, 4) - 0.5, fi = fbm(x * 0.9, y * 1.1, z * 0.9, 3) - 0.5, led = pow(abs(fbm(y * 0.33 + z * 0.02, 3.3, z * 0.05) * 2 - 1), 0.6); x += s * wall * (MP ? st * 2.6 + ch * 2.0 + fi * 0.7 + 0.6 : st * 5.2 + ch * 5.0 + fi * 1.4 - led * 1.2 + 1.0); y += wall * (MP ? (fi * 1.6 + ch * 2.2 + st * 1.6) * sst(0.0, -3, y) : fi * 0.8 + ch * 1.2); }
    P[k] = x; P[k + 1] = y; P[k + 2] = z; } }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95 }); m.envMapIntensity = 0;
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ,vQn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position; vQn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ,vQn; float hh=0.;' + NOISE).replace('#include <map_fragment>', `vec3 p=vQ; float a=fb(p*.35),b=fb(p*1.7+5.),c=vn(p*7.),d=vn(p*17.); float sl=smoothstep(.62,.86,vQn.y+(b-.5)*.3);
      vec3 sand=${MP ? 'vec3(.5)*(.90+.2*c)' : 'mix(vec3(.20,.185,.150),vec3(.34,.31,.25),a*.6+b*.5)*(.72+.35*c+.25*d)'}; float st=.5+.5*sin(p.y*3.2+b*5.+a*4.); vec3 rock=mix(vec3(.060,.062,.062),vec3(.17,.155,.135),st*.5+b*.6)*(.6+.7*c); diffuseColor.rgb=mix(rock,sand,sl); hh=mix(b*.5+c*.12+d*.04,${MP ? 'c*.006' : 'c*.035+d*.022'},sl);`)
      .replace('#include <normal_fragment_maps>', 'normal=bmp(-vViewPosition,normal,hh,1.,faceDirection);'); }; m.customProgramCacheKey = () => 'trench';
  const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.id = 60; o.userData.floor = true; return o;
}

// the same trench from straight above, for the game view: a height at every place, built of split blocks (each cell of a
// jittered lattice sits at its own ledge, tipped a little), silt pouring over the lip here and there, fallen stones
function chasm(gx, wd) {
  const lipL = (z) => gx + (fbm(z * 0.055 + 3, 1.7, 0.3) - 0.5) * 6.5 + (vn(z * 0.45, 7.7, 2) - 0.5) * 1.4, lipR = (z) => gx + wd + (fbm(z * 0.05 + 31, 5.7, 0.3) - 0.5) * 7 + (vn(z * 0.41, 17.7, 2) - 0.5) * 1.6, DEP = [0, -2.3, -5.6, -10.5, -18, -46];
  const dune = (x, z) => 0.12 * (fbm(x * 0.045 + 9, z * 0.045, 1) - 0.5) * 3.4 + (vn(x * 0.3, z * 0.3, 4) - 0.5) * 0.25;
  const cell = (x0, z0, sx, sz, k) => { const x = x0 * 0.94 + z0 * 0.34, z = z0 * 0.94 - x0 * 0.34, u = x / sx, v = z / sz, i0 = floor(u), j0 = floor(v); let d1 = 9, d2 = 9, c = null; for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const a = i + 0.5 + (h3(i, j, k) - 0.5) * 0.86, b = j + 0.5 + (h3(i, j, k + 1) - 0.5) * 0.86, d = max(abs(u - a), abs(v - b)) * 0.80 + hypot(u - a, v - b) * 0.20 - h3(i, j, k + 5) * 0.28; if (d < d1) { d2 = d1; d1 = d; c = [a * sx * 0.94 - b * sz * 0.34, b * sz * 0.94 + a * sx * 0.34, h3(i, j, k + 2), h3(i, j, k + 3), h3(i, j, k + 4)]; } else if (d < d2) d2 = d; } return [c, (d2 - d1) * min(sx, sz)]; };
  const H = (x, z) => { const el = x - lipL(z), er = lipR(z) - x, e = min(el, er), sd = el < er ? 0 : 1; if (e < -7) return [dune(x, z), 1];
    const [c, ed] = cell(x + (fbm(x * 0.7, z * 0.7, 3, 3) - 0.5) * 1.1, z + (fbm(x * 0.7, z * 0.7, 8, 3) - 0.5) * 1.1, 2.1, 3.3, 11 + sd * 40), ec = min(c[0] - lipL(c[1]), lipR(c[1]) - c[0]) + (c[2] - 0.5) * 1.5, lv = ec < 0 ? 0 : min(5, 1 + floor(ec / 1.75)); const [q, eq] = cell(x, z, 0.62, 0.8, 71 + sd * 40);
    if (!lv) { const near = sst(-2.6, -0.2, e); return [dune(x, z) - near * near * (0.30 + 0.5 * (c[2] > 0.5 ? 1 : 0)) + near * ((x - c[0]) * (c[3] - 0.5) + (z - c[1]) * (c[4] - 0.5)) * 0.35 - near * 0.22 * exp(-ed / 0.05), 1 - near * 0.25]; }
    let y = DEP[lv] + (c[4] - 0.5) * 1.1 + ((x - c[0]) * (c[3] - 0.5) * 1.5 + (z - c[1]) * (c[4] - 0.5) * 0.9) - 0.40 * exp(-ed / 0.06) + (q[2] > 0.62 ? (q[2] - 0.62) * 1.5 * sst(0.02, 0.10, eq) : 0) + (fbm(x * 1.3, z * 1.3, lv, 4) - 0.5) * 0.95, sand = 0.30 * sst(0.45, 0.7, vn(x * 0.5, z * 0.5, 30 + lv)) * (lv < 4 ? 1 : 0);
    const t = sst(0.60, 0.72, vn(z * 0.13 + sd * 37, 3.3, 9)) * sst(5.6, 2.8, e); if (t > 0) { const ys = -0.4 - e * 1.75 - (vn(x * 0.5, z * 1.5, 6) - 0.5) * 0.5; if (ys > y - 0.6) { const k = t * sst(-0.6, 0.5, ys - y); y = lerp(y, max(y, ys), k); sand = lerp(sand, 1, k); } }
    return [y, sand]; };
  const X0 = gx - 9, X1 = gx + wd + 9, Z0 = -4, Z1 = 42, NX = round((X1 - X0) / 0.055), NZ = round((Z1 - Z0) / 0.06), P = new Float32Array((NX + 1) * (NZ + 1) * 3), A = new Float32Array((NX + 1) * (NZ + 1)), I = new Uint32Array(NX * NZ * 6); let m = 0;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = lerp(X0, X1, i / NX), z = lerp(Z0, Z1, j / NZ), k = j * (NX + 1) + i, [y, a] = H(x, z); P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; A[k] = a; }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; I[m++] = a; I[m++] = c; I[m++] = b; I[m++] = b; I[m++] = c; I[m++] = d; }
  const mat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.95 }); mat.envMapIntensity = 0;
  mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; varying vec3 vQ; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position; vS=aS;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ; varying float vS; float hh=0.;' + NOISE).replace('#include <map_fragment>', `vec3 p=vQ; float a=fb(p*.5),b=fb(p*2.1+5.),c=vn(p*7.),d=vn(p*17.); float st=.5+.5*sin(p.x*2.2+p.z*1.1+b*6.); vec3 rock=mix(vec3(.13,.128,.122),vec3(.36,.335,.30),a*.7+b*.5-.1)*(.70+.35*c+.20*d)*(.86+.14*st); vec3 sand=vec3(.5)*(.90+.2*c); float sl=smoothstep(.25,.75,vS+(b-.5)*.3); diffuseColor.rgb=mix(rock,sand,sl); hh=mix(b*.22+c*.09+d*.035,c*.006,sl);`)
      .replace('#include <normal_fragment_maps>', 'normal=bmp(-vViewPosition,normal,hh,1.,faceDirection);'); }; mat.customProgramCacheKey = () => 'chasm';
  const out = new THREE.Group(), mk = (P, A, I, id) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.id = id; out.add(o); };
  mk(P, A, I, 60);
  for (const [a, b] of [[-6, X0 + 0.05], [X1 - 0.05, 84]]) { const nx = 60, nz = 70, Q = new Float32Array((nx + 1) * (nz + 1) * 3), S = new Float32Array((nx + 1) * (nz + 1)).fill(1), J = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(a, b, i / nx), z = lerp(Z0, Z1, j / nz), k = j * (nx + 1) + i; Q[k * 3] = x; Q[k * 3 + 1] = dune(x, z); Q[k * 3 + 2] = z; if (i < nx && j < nz) J.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } mk(Q, S, new Uint32Array(J), 60); }
  _s = 4242; for (let n = 0; n < 46; n++) { // fallen stones, on the lip and on the ledges
    const z = R(-2, 40), sd = rnd() < 0.5, on = rnd(), e = on < 0.45 ? -R(0.3, 3.4) : R(0.4, 4.6), x = sd ? lipL(z) + e : lipR(z) - e, r = on < 0.45 ? R(0.14, 0.50) : R(0.25, 0.80), g = new THREE.IcosahedronGeometry(1, 5), q = g.attributes.position, sa = R(0, 99), y = H(x, z)[0]; const cut = []; for (let k = 0; k < 9; k++) cut.push([nm([R(-1, 1), R(-0.6, 1), R(-1, 1)]), R(0.55, 0.85)]);
    const S = new Float32Array(q.count); for (let k = 0; k < q.count; k++) { let v = [q.getX(k), q.getY(k), q.getZ(k)]; for (const [c, d] of cut) { const h = dt(v, c); if (h > d) v = ad(v, c, d - h); } const w = 1 + (fbm(v[0] * 2 + sa, v[1] * 2, v[2] * 2, 3) - 0.5) * 0.25; q.setXYZ(k, x + v[0] * r * 1.25 * w, y + r * 0.35 + v[1] * r * w, z + v[2] * r * w); S[k] = v[1] > 0.5 ? 0.35 : 0; } g.computeVertexNormals(); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.id = 62; out.add(o); }
  return out;
}

// arms laid through the places a plan gives them
const posed = (CMP, loc, dir_, cs, TURN, sc) => (o) => { const N = round((HERO ? 300 : 240) * max(0.5, FINE)), out = []; CMP.arms.forEach(([deg_, r, pts, hint, curl, spread, opt = {}], i) => { const deg = deg_ + TURN, B = armRoot(o, deg), a = deg * RAD, d0 = nm([1, cos(a) * 0.34, sin(a) * 0.34]), P = [B.b0, ad(B.b0, d0, 1.6), ad(B.b0, d0, 3.0), ...pts.map(loc)], cu = curl ? [curl[0], curl[1] / sc, dir_(cs(curl[2]))] : null, A = byPoints(P, N, B.n0, hint ? dir_(cs(hint)) : null, 0.035, cu); if (MAP) r *= 1.14;
        if (V === 'c') out.push(...forkedLine({ ...A, ...opt, flat: opt.flat || MAP ? dir_([0, 1, 0]) : null }, B, r, i, N, spread ?? 2.6, cu || [0.8, 3, dir_(cs([0, 0, 1]))])); else out.push({ ...A, b0: B.b0, r, id: i, keel: V === 'a' && abs(deg) === 112 ? 0.22 : 0 }); });
      CMP.tents.forEach(([deg_, r, pts, hint, curl], i) => { const deg = deg_ + TURN, B = armRoot(o, deg), a = deg * RAD, d0 = nm([1, cos(a) * 0.3, sin(a) * 0.3]), P = [B.b0, ad(B.b0, d0, 1.8), ad(B.b0, d0, 3.4), ...pts.map(loc)], A = byPoints(P, round(N * 1.5), B.n0, hint ? dir_(cs(hint)) : null, 0.02, curl ? [curl[0], curl[1] / sc, dir_(cs(curl[2]))] : null); const T_ = { ...A, b0: B.b0, r, tent: true, id: 8 + i, club: 1 - 7.4 / A.len }; out.push(T_); if (V === 'c') out.push(...grapnel(T_, N)); });
      return out; };
// ------------------------------------------------------------------------------------------------ the grip
// the arms round a submarine's hull, from places in the body's own frame. Four go over it and four under, each once round and its
// tip on; the feeding tentacles take it by both ends.
function gripPose(o) {
  const g0 = num('g', 1), g = max(0, g0), X = 11, N = round(260 * max(0.6, FINE)), out = [], SUBR = 2.35 * (1 - 0.03 * sin(PH)), e = g * g * (3 - 2 * g);
  const mix = (A, B) => A.map((p, i) => ad(ml(p, 1 - e), B[i], e));
  // [angle, thickness, where along the hull, over it (1) or under it (-1), how far round (degrees), how far it slides along it, where its tip goes when it lets the hull go]
  [[22, 1.0, 1.5, 1, 330, 1.6], [-22, 1.0, -2.2, 1, 300, -2.6], [67, 1.08, 4.6, 1, 345, 2.6], [-67, 1.08, -5.6, 1, 300, 1.8], [112, 1.1, 6.6, -1, 130, 1.2, [[17.2, 0.6, 9.4], [20.4, 1.2, 11.6]]], [-112, 1.1, -7.0, -1, 120, -0.6, [[18.4, 0.4, -7.0], [22.2, 1.2, -9.2]]], [157, 0.98, 3.0, -1, 320, -1.6], [-157, 0.98, -0.4, -1, 135, 0.8, [[17.8, 0.8, 0.4], [21.4, 1.4, -1.4]]]].forEach(([deg, r, z0, up, turn, slide, off], i) => {
    const B = armRoot(o, deg), a = deg * RAD, d0 = nm([1, cos(a) * 0.3, sin(a) * 0.3]), sq = PH + i * 1.7, z = z0 + 0.22 * sin(sq), sg = sign(z0), k = (n) => SUBR + r * n, w = [], n = 9, m = off ? 7 : 9, th0 = 125 * RAD, th1 = th0 - turn * RAD - 0.12 * sin(sq);
    // round the hull: from its near shoulder over (or under) it, down the far side and back beneath, drifting along it as it goes
    for (let q = 0; q <= m; q++) { const t = q / m, th = lerp(th0, th1, t), rr = k(lerp(1.12, off ? 1.0 : 0.62, t)); w.push([X + cos(th) * rr, up * sin(th) * rr, z + slide * t * t]); }
    if (off) off.forEach((p, h) => w.push([p[0], p[1], p[2] + (h + 1) * 0.35 * sin(sq + h)]));
    // flung open: out past it on every side, about to close
    const wide = [], az = z0 * 1.9 + sg * 3.0, ln_ = 15 - 0.45 * abs(z0); for (let q = 0; q <= n; q++) { const t = q / n; wide.push([5.5 + ln_ * t - 1.5 * sst(0.7, 1, t) * abs(z0) / 3, up * (1.6 + 4.6 * sin(t * PI * 0.85)), z0 * 0.7 + (az - z0 * 0.7) * pow(t, 1.15) + 0.7 * sin(sq - t * 4) * t]); }
    const A = byPoints([B.b0, ad(B.b0, d0, 1.5), ...mix(wide, w)], N, B.n0, null, 0, off ? [sg * 0.8, 4.5, [0, 1, 0]] : [up * -0.55, 3.2, mix([[0, sg * up * -1, 0]], [[0, 0, -1]])[0]]);
    out.push({ ...A, b0: B.b0, r: r * 1.06, id: i, keel: abs(deg) === 112 ? 0.22 : 0 });
  });
  [[134, 1], [-134, -1]].forEach(([deg, sg], i) => { const B = armRoot(o, deg), a = deg * RAD, d0 = nm([1, cos(a) * 0.3, sin(a) * 0.3]), sw = 0.3 * sin(PH + i * 2), T = SUBR + 0.5;
    const w = [[6.2, -0.8, sg * 4.6], [8.0, -0.6, sg * 8.6], [11.5, 0.4, sg * (10.9 + sw)], [14.6, 1.4, sg * (10.2 + sw)], [X + 2.2, T * 0.85, sg * 8.3], [X + 0.4, T + 0.15, sg * 6.6], [X - 1.4, T * 0.9, sg * 5.2]];
    const wide = [[6.2, -0.8, sg * 5.4], [9.5, 0.4, sg * 10.6], [14.5, 1.6, sg * (13.0 + sw)], [19.5, 2.2, sg * 11.8], [22.5, 2.6, sg * 8.4], [22.0, 2.8, sg * 4.6], [19.0, 2.8, sg * 2.6]];
    out.push({ ...byPoints([B.b0, ad(B.b0, d0, 1.8), ...mix(wide, w)], round(N * 1.6), B.n0, [0, -1, 0], 0.02), b0: B.b0, r: 0.42, tent: true, id: 8 + i }); });
  if (g0 >= 0) return out;
  // out of its swimming pose: every arm's line, place by place, on its way to where it is flung
  const k = sst(0, 1, 1 + g0), S = swimPose(o);
  return out.map((A, i) => { const Z = S[i], m = (a, b) => a.map((p, h) => ad(ml(p, 1 - k), b[h], k)), P = m(Z.P, A.P); return { ...A, ...frames(P, m([Z.U[0]], [A.U[0]])[0], null), U: m(Z.U, A.U).map((u, h) => { const t = nm(sb(P[min(P.length - 1, h + 1)], P[max(0, h - 1)])); return nm(ad(u, t, -dt(u, t))); }), r: lerp(Z.r, A.r, k), len: lerp(Z.len, A.len, k) }; }).map((A) => ({ ...A, W: A.T.map((t, h) => cr(t, A.U[h])) }));
}

// ------------------------------------------------------------------------------------------------ the game view
// straight down on the sea floor, 10 units a tile, 17 pixels a unit: the squid has come half out of the trench, facing left.
// Places are [across, down, height over the floor].
function mapPlan() {
  const p = (x, z, y = 0.9) => [x, y, z], up = [0, 1, 0], C = V === 'c';
  const arms = [
    [22, 1.00, [p(37.5, 13.6, 3), p(32.5, 12.6, 1.6), p(27.5, 15.2), p(23.6, 13.4)], [0, -0.5, 1], [0.85, 5.5, up], 2.6],
    [-22, 1.02, [p(36.5, 18.6, 3.4), p(31, 17.2, 2.4), p(26, 19.2, 1.2), p(20.5, 18.0)], [0, -0.3, -1], [-0.95, 6, up], 2.6],
    [67, 1.06, [p(39.5, 9.6, 2.4), p(37.6, 5.2, 1.3), p(33.2, 3.4)], [-0.6, -0.4, 0.7], [0.85, 6, up], 2.4],
    [-67, 1.10, [p(37.5, 23.6, 2.6), p(32, 26.0, 1.4), p(26.0, 25.0), p(20.6, 27.6)], [0, 0.35, -1], [-0.95, 6, up], 2.8],
    [112, 1.10, [p(44, 9.0, 1.6), p(46.2, 4.6, 0.9), p(51.5, 2.6, -0.5)], [0.3, -0.6, 0.6], [-0.75, 5.5, up], 2.4],
    [-112, 1.12, [p(42.5, 27.0, 2.0), p(42.2, 31.6, 1.0), p(46.5, 34.6, 0.2)], [0.6, -0.3, -0.6], [0.85, 6, up], 2.4],
    [157, 0.98, [p(37, 16.2, 1.4), p(31.5, 20.6, 0.9), p(28.6, 22.4), p(24.0, 21.6)], [0, -1, 0.3], [0.8, 4, up], 1.8],
    [-157, 1.00, [p(39, 25.5, 1.4), p(36.5, 30.2), p(31.5, 32.6), p(26.5, 32.0)], [0, 0.2, -1], [-0.9, 6, up], 2.4],
  ];
  const tents = [
    [-134, 0.46, [p(37, 21.4, 1.2), p(29.5, 23.2, 0.7), p(22.4, 22.6, 0.7), p(17.2, 20.0, 0.8), p(12.4, 18.9, 1.0)], [0, 1, 0.45], C ? null : [0.16, 2.2, up]],
    [134, 0.46, [p(43, 13.0, 1.2), p(48.5, 8.4, 0.6), p(55, 9.6, -1.5), p(58.5, 5.2, -2.5)], [0, 1, 0.2], C ? null : [-0.3, 3, up]],
  ];
  return { head: p(43.4, 18.4, 3.3), tail: p(61.5, 23.2, -1.8), scale: 1.0, twist: 0, nearSide: 1, arms, tents, bend: [-0.05, 0.02] };
}

// ------------------------------------------------------------------------------------------------ the scene
let RIG = null;
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), re = L.getRenderer(), draw = re.render.bind(re), W_ = config.w || config.size, H_ = config.h || config.size, info = {};
  root.clear();
  // what wet skin mirrors down there: dim water overhead, black below, two soft sheets of light
  { const es = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;void main(){float u=p.y*.5+.5;vec3 c=mix(vec3(.004,.012,.016),vec3(.10,.34,.42),pow(u,2.2));float a=atan(p.z,p.x);c+=vec3(.55,.95,1.)*exp(-pow((p.y-.62)/.16,2.))*(.35+.65*pow(.5+.5*sin(a*2.+.8),3.));c+=vec3(.25,.6,.7)*exp(-pow((p.y-.08)/.05,2.))*pow(.5+.5*cos(a-3.6),6.);gl_FragColor=vec4(c,1.);}` })); es.add(sky); const pm = new THREE.PMREMGenerator(re); scene.environment = pm.fromScene(es, 0.02).texture; }

  const G = new THREE.Group(); root.add(G); const live = [];
  const build = (X) => { const S = squid(X), sm = skinMat({ env: V === 'b' ? 0.5 : V === 'c' ? 0.35 : 0.5 }), tm = skinMat({ env: V === 'b' ? 0.5 : V === 'c' ? 0.35 : 0.5 }), em = eyeMat(EYE[V]); live.push(sm, tm, em);
    const m = new THREE.Mesh(S.skin.geo(), sm); m.castShadow = m.receiveShadow = true; m.userData.id = 200; G.add(m); if (S.thin.c) { const f = new THREE.Mesh(S.thin.geo(), tm); f.castShadow = false; f.receiveShadow = true; f.userData.id = 200; G.add(f); }
    for (const e of S.eyes) { const g = new THREE.SphereGeometry(1, 72, 48); const o = new THREE.Mesh(g, em); o.position.set(...e.c); o.scale.setScalar(e.r); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...(e.look || e.ax))); o.castShadow = false; o.receiveShadow = true; o.userData.id = 210; G.add(o); }
    return S; };

  const points = [], world = [], lamps = []; let cam, S;                                     // points: [x,y,z,colour,strength,reach]; lamps: spot lights with shadows
  if (VIEW === 'top' || GRIP) {
    S = build({ armsOf: GRIP ? gripPose : swimPose });
    const CX = 8.7, W = 56; cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 80); cam.position.set(CX, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(CX, 0, 0);
    for (const e of S.eyes) L.mark('eye' + S.eyes.indexOf(e), ...e.c, G);
    for (const A of S.arms.filter((a) => a.tent)) L.mark('club' + (A.id - 8), ...at(A, 0.93).p, G);
  }
  let sub = null;
  if (HERO) {
    // the camera hangs 14 units over the floor, looking a little down; places are given as they stand in the picture:
    // U(u, v, d) = the point at picture place (u, v), d away; FL(u, v, h) = where that line of sight comes to height h
    const PIT = -14 * RAD, HF = 26 * RAD, asp = config.w / (config.h * TL[1]), EY = [0, 14, 0], tx = Math.tan(HF), ty = tx / asp, fw = [0, sin(PIT), -cos(PIT)], upv = [0, cos(PIT), sin(PIT)];
    const U = (u, v, d) => ad(ad(ad(EY, fw, d), [1, 0, 0], (u - 0.5) * 2 * tx * d), upv, (0.5 - v) * 2 * ty * d), FL = (u, v, h = 0.6) => { const e = U(u, v, 1); return U(u, v, (h - EY[1]) / (e[1] - EY[1])); }, cs = (a) => [a[0], a[1] * upv[1] - a[2] * fw[1], a[1] * upv[2] - a[2] * fw[2]];   // cs: a direction given as right, up, toward us
    cam = new THREE.PerspectiveCamera(2 * Math.atan(ty) / RAD, asp, 1, 400); cam.position.set(...EY); cam.lookAt(...U(0.5, 0.5, 10));
    const CMP = heroPlan(U, FL, cs);
    const X0 = nm(sb(CMP.head, CMP.tail)), Zc = cs(CMP.face), F0 = nm(ad(Zc, X0, -dt(Zc, X0))), Z0 = CMP.nearSide ? ml(F0, CMP.nearSide) : cr(X0, F0), Y0 = cr(Z0, X0), TURN = CMP.nearSide ? 0 : 90, sc = CMP.scale, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...X0), new THREE.Vector3(...Y0), new THREE.Vector3(...Z0)); const org = ad(CMP.head, X0, -1.9 * sc); M.scale(new THREE.Vector3(sc, sc, sc)); M.setPosition(...org);
    const loc = (p) => { const d = sb(p, org); return [dt(d, X0) / sc, dt(d, Y0) / sc, dt(d, Z0) / sc]; }, dir_ = (d) => nm([dt(d, X0), dt(d, Y0), dt(d, Z0)]);
    const pose = posed(CMP, loc, dir_, cs, TURN, sc);
    G.matrixAutoUpdate = false; G.matrix.copy(M); G.updateMatrixWorld(true); S = build({ armsOf: pose, eyeUp: CMP.eyeUp, twist: CMP.twist, gaze: CMP.gaze ? loc(CMP.gaze) : null, bendZ: CMP.bend[0], bendY: CMP.bend[1] });
    // the Pike, from its own scene, turned to face the animal; its lamps are set again here
    if (!num('nosub', 0)) { sub = await pike(L); const g = sub.g, sx = nm(sb(CMP.aim, CMP.sub)), sz = nm(cr(sx, [CMP.roll, 1, 0])), sy = cr(sz, sx), k = CMP.subScale; const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...sx), new THREE.Vector3(...sy), new THREE.Vector3(...sz)); m.scale(new THREE.Vector3(k, k, k)); m.setPosition(...CMP.sub); g.matrixAutoUpdate = false; g.matrix.copy(m); root.add(g); g.updateMatrixWorld(true);
      const W = (p) => ad(ad(ad(CMP.sub, sx, p[0] * k), sy, p[1] * k), sz, p[2] * k), lg = W([6.9, -0.05, 0]), lp = ad(lg, cs([0, 0, 1]), CMP.lampFwd ?? 0); info.lamp = { p: W([6.4, 0, 0]), d: sx, ang: CMP.ang }; info.prop = { p: W([-6.6, 0, 0]), d: ml(sx, -1), r: 1.1 * k };
      const sl = new THREE.SpotLight(CMP.lampCol, CMP.lamp, 0, CMP.ang, 0.85, 0.85); sl.position.set(...lp); sl.target.position.set(...CMP.aim); sl.castShadow = true; sl.shadow.mapSize.set(2048, 2048); sl.shadow.camera.near = 1.5; sl.shadow.camera.far = 90; sl.shadow.bias = -0.0006; sl.shadow.normalBias = 0.05; sl.shadow.radius = 1.5; sl.visible = false; scene.add(sl, sl.target); sl.target.updateMatrixWorld(); lamps.push({ l: sl, p: lp, size: 0.28 });
      const lc = new THREE.PerspectiveCamera(CMP.ang * 2 / RAD, 1, 0.6, 160); lc.position.set(...lg); lc.lookAt(...CMP.aim); lc.updateMatrixWorld(); lc.updateProjectionMatrix(); info.lampCam_ = lc; info.lampCam = { pos: lg, view: lc.matrixWorldInverse.elements, proj: lc.projectionMatrix.elements };
      const bn = { a: '#e08a6a', b: '#cfd8b4', c: '#e2b498' }[V];
      for (const [q, c, i, d] of [[[-8.3, 0.3, 1.2], '#ffdcae', 7, 3.2], [[-7.6, -1.2, 0.4], '#ffc98c', 5, 3.2], [[-5.4, 3.2, -1.6], '#8fdcf5', 30, 8], [[-2.6, 3.3, -1.8], '#8fdcf5', 26, 7], [[0.4, 3.6, -1.8], '#8fdcf5', 26, 7], [[3.6, 3.1, -1.6], '#9fe2f5', 24, 7], [[-3.6, 1.6, 4.6], '#8fb6c2', 17, 11], [[2.4, 1.6, 4.6], '#a9c0c2', 15, 11], [[3.4, -3.2, 1.2], bn, 7, 8], [[-0.6, -3.4, 1.2], bn, 4, 8], [[7.7, 0.9, 0.8], '#fff0da', 16, 5]]) world.push([...W(q), c, i, d]); }
    root.add(trench(CMP)); info.floor = 0; info.rise = [[...U(0.80, 0.98, 36), 34, 26], [...FL(0.30, 0.78, 0.2), 16, 12], [...U(0.56, 0.62, 31), 12, 9]]; info.eye = S.eyes.map((e) => [...new THREE.Vector3(...e.c).applyMatrix4(M).toArray(), e.r * sc]);
    info.light = CMP.light; { const wp = (p) => new THREE.Vector3(...S.D(p)).applyMatrix4(M).toArray(); info.body = [[0, 0, 0], [-4, 0, 0], [-8, 0, 0], [-12, 0, 0], [-16, 0, 0]].map(wp); }
    if (V === 'c') { world.push([...U(0.70, 0.80, 27), '#d6dcd2', 44, 24], [...U(0.98, 0.66, 32), '#a8dbe6', 50, 20]); for (const [x, r_, n, k] of [[-0.9, 2.95, 6, 1.6], [-3.3, 3.0, 6, 0.9], [-5.6, 2.9, 5, 0.8], [-7.8, 2.6, 5, 0.7], [-10, 2.1, 4, 0.6]]) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; points.push([x, r_ * cos(a), r_ * sin(a), '#ff7a36', k, 3.2]); } }
    if (V === 'a') world.push([...U(0.66, 0.92, 27), '#dfd6cc', 17, 22], [...U(0.97, 0.80, 36), '#c9b9b0', 22, 14]);
  }
  if (MAP) {
    const CX = 37.65, CZ = 18.82; cam = new THREE.OrthographicCamera(-37.65, 37.65, 18.825, -18.825, 0.1, 150); cam.position.set(CX, 60, CZ); cam.up.set(0, 0, -1); cam.lookAt(CX, 0, CZ);
    const CMP = mapPlan(), X0 = nm(sb(CMP.head, CMP.tail)), Y0 = nm(ad([0, 1, 0], X0, -X0[1])), Z0 = cr(X0, Y0), sc = CMP.scale, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...X0), new THREE.Vector3(...Y0), new THREE.Vector3(...Z0)), org = ad(CMP.head, X0, -1.9 * sc); M.scale(new THREE.Vector3(sc, sc, sc)); M.setPosition(...org);
    const loc = (p) => { const d = sb(p, org); return [dt(d, X0) / sc, dt(d, Y0) / sc, dt(d, Z0) / sc]; }, dir_ = (d) => nm([dt(d, X0), dt(d, Y0), dt(d, Z0)]);
    G.matrixAutoUpdate = false; G.matrix.copy(M); G.updateMatrixWorld(true); S = build({ armsOf: posed(CMP, loc, dir_, (a) => a, 0, sc), twist: CMP.twist, bendZ: CMP.bend[0], bendY: CMP.bend[1] });
    root.add(chasm(45.4, 19.2));
    // the lamps of those who are looking: the Pike's, and the three warbots' at the left edge
    const lampAt = (p, to, col, k, ang, o = {}) => { const l = new THREE.SpotLight(col, k, 0, ang, o.pen ?? 0.7, 1.6); l.target.position.set(...to); l.position.set(...p); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.8; l.shadow.camera.far = 70; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05; l.shadow.radius = 1.5; l.visible = false; scene.add(l, l.target); l.target.updateMatrixWorld(); lamps.push({ l, p, size: 0.30 }); };
    const fan = ([x, z], a) => { const h = 7, pit_ = -49 * RAD, ang = 0.80, T = Math.tan(ang), n = 768, f = [cos(a) * cos(pit_), sin(pit_), sin(a) * cos(pit_)], rt = nm(cr(f, [0, 1, 0])), u = cr(rt, f), D8 = new Uint8Array(n * n * 4), G_ = 3.2;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = ad(ad(f, rt, ((i + 0.5) / n * 2 - 1) * T), u, ((j + 0.5) / n * 2 - 1) * T), k = (j * n + i) * 4; let v = 0; if (d[1] < -0.02) { const t = h / -d[1], X = d[0] * t, Z = d[2] * t, s = X * cos(a) + Z * sin(a), l = -X * sin(a) + Z * cos(a), w = 0.45 + max(0, s) * 0.27, ct = max(0.13, -d[1] / ln(d)); v = sst(-0.9, 0.8, s) * pow(clamp(1 - s / 30), 1.15) * (0.75 * exp(-pow(l / w, 2) * 1.5) + 0.35 * exp(-pow(l / w, 2) * 5)) / ct; } D8[k] = D8[k + 1] = D8[k + 2] = clamp(v / G_) * 255; D8[k + 3] = 255; }
      const tx = new THREE.DataTexture(D8, n, n); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true; const l = new THREE.SpotLight('#ffeed6', num('fan', 2.1) * G_, 0, ang, 0, 0); l.map = tx; l.position.set(x, h, z); l.target.position.set(...ad([x, h, z], f, 10)); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.8; l.shadow.camera.far = 140; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.05; l.shadow.radius = 2; l.visible = false; scene.add(l, l.target); l.target.updateMatrixWorld(); lamps.push({ l, p: [x, h, z], size: 0.25 }); };
    const SUB = [22.5, 6.6], SA = Math.atan2(18.2 - SUB[1], 41 - SUB[0]), nose = [SUB[0] + cos(SA) * 6.5, 6.2, SUB[1] + sin(SA) * 6.5]; info.sub = [...SUB, SA];
    lampAt(nose, [41, 1.5, 18.2], '#ffe9c8', 400, 0.42, { pen: 1 });
info.bots = [[3.7, 9.8, 0.24], [4.7, 19.3, 0.0], [3.5, 29.4, -0.14]]; for (const [x, z, a] of info.bots) fan([x + 3.3 * cos(a), z + 3.3 * sin(a)], a);
    info.light = { key: [{ a: '#c2cfcc', b: '#8fc6d4', c: '#d8d4c4' }[V], { a: 0.26, b: 0.20, c: 0.24 }[V], [-0.45, 0.80, -0.45]], dome: 0.17, up: V === 'c' ? '#84a4a6' : '#5f9fb0', side: V === 'c' ? '#2c4a50' : '#1f4a58', dn: '#06141a', rims: [['#7fe6ff', { a: 1.3, b: 1.6, c: 1.0 }[V], [0.7, 0.16, -0.7]], ['#58b4e0', 0.7, [0.5, 0.12, 0.9]], ['#5fd0e0', 0.3, [-1, 0.25, 0.1]]], tgt: [40, 0, 19] };
  }
  if (V === 'b' && !MAP) { const B = S.beads.filter((b) => b[2] > 1.2), n = 26; for (let i = 0; i < n; i++) { const b = B[floor((i + 0.5) / n * B.length)]; if (b) points.push([...ad(b[0], b[1], 0.7), b[3] > 0.5 ? '#ffdca4' : '#e6ffe8', HERO ? 0.9 : 0.5, HERO ? 3.2 : 4]); } }
  cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const FULL = cam.projectionMatrix.elements.slice(); if (TL[1] > 1) { cam.setViewOffset(config.w, config.h * TL[1], 0, config.h * TL[0], config.w, config.h); cam.updateProjectionMatrix(); } L.useCamera(cam); root.updateMatrixWorld(true);

  // ---- light: pass 1 the small lamps, reflections and what glows; then NS passes of the water's own dim light from all over
  // (soft shadows in every hollow), a soft key and cool rims, and the lamps, each jittered so that their shadows are soft
  const pl = points.map(([x, y, z, c, k, r]) => { const p = new THREE.PointLight(c, k, r, 1.6); p.position.set(x, y, z); G.add(p); return p; }).concat(world.map(([x, y, z, c, k, r]) => { const p = new THREE.PointLight(c, k, r, 1.8); p.position.set(x, y, z); scene.add(p); return p; }));
  const RAD_ = HERO ? 34 : MAP ? 44 : 30, dir = (c, i, n) => { const l = new THREE.DirectionalLight(c, i); l.visible = false; scene.add(l, l.target); if (n) { l.castShadow = true; l.shadow.mapSize.set(n, n); const q = l.shadow.camera; q.left = q.bottom = -RAD_; q.right = q.top = RAD_; q.near = 1; q.far = 160; l.shadow.bias = -0.0008; l.shadow.normalBias = 0.06; l.shadow.radius = 2; } return l; };
  const LT = { top: { key: [V === 'b' ? '#d6ecec' : '#f2e6d8', { a: 2.3, b: 2.0, c: 2.5 }[V], [-0.55, 0.72, -0.62]], dome: { a: 0.62, b: 0.42, c: 0.56 }[V], up: V === 'b' ? '#7fb4c4' : '#a8bcbe', side: V === 'b' ? '#2f5a6a' : '#4c626a', dn: '#0a1c24', rims: [['#8fe6ff', 2.0, [-0.2, 0.12, -1]], ['#6fc4e8', 1.1, [0.1, 0.10, 1]], ['#7fe0ff', 0.8, [-1, 0.2, 0.1]]], tgt: [8.6, 0, 0] }, ...(info.light || {}) }[GRIP ? 'top' : VIEW] || info.light;
  const tgt = LT.tgt, key = dir(LT.key[0], 1, 2048), dome = dir('#ffffff', 1, HERO ? 1536 : 1536), rims = LT.rims.map(([c]) => dir(c, 1));
  const set = (l, d) => { const n = hypot(...d); l.target.position.set(...tgt); l.position.set(...d.map((v, i) => v / n * 70 + tgt[i])); l.target.updateMatrixWorld(); l.updateMatrixWorld(); };
  let done = false; const F4 = (type, s) => new THREE.WebGLRenderTarget(W_, H_, { type, samples: s, depthBuffer: s > 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  re.render = (sc, cm) => { if (done) return; done = true; re.toneMapping = THREE.NoToneMapping;
    const rt = F4(THREE.HalfFloatType, 4), acc = F4(THREE.FloatType, 0), glo = F4(THREE.FloatType, 0), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bl = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: new THREE.Vector4(1, 1, 1, 1) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec4 k;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(min(max(c.rgb,vec3(0.)),vec3(30.))*k.rgb,c.a*k.a);}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bl); quad.frustumCulled = false; qs.add(quad);
    const add = (to, k) => { bl.uniforms.k.value.set(...k); re.setRenderTarget(to); re.autoClear = false; draw(qs, qc); re.autoClear = true; };
    const mats = new Set(); sc.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); }); const save = [...mats].map((m) => [m, m.envMapIntensity, m.emissiveIntensity]);
    const em = (k) => { for (const [m, , e] of save) if (e !== undefined) m.emissiveIntensity = e * k; for (const m of live) m.userData.live.uEm.value = k; }, env = (k) => { for (const [m, e] of save) if (e !== undefined) m.envMapIntensity = e * k; };
    re.setClearColor(0, 0); for (const t of [acc, glo]) { re.setRenderTarget(t); re.clear(); }
    re.shadowMap.autoUpdate = false; em(1); env(num('env', 1)); re.setRenderTarget(rt); draw(sc, cm); add(acc, [1, 1, 1, 1]);
    for (const p of pl) p.visible = false; key.visible = dome.visible = true; for (const r of rims) r.visible = true; for (const l of lamps) l.l.visible = true; em(0); env(0);
    const K = num('amb', 1); LT.rims.forEach(([, i, d], j) => { set(rims[j], d); rims[j].intensity = i * K; }); re.shadowMap.autoUpdate = true;
    const u_ = new THREE.Color(LT.up), s_ = new THREE.Color(LT.side), d_ = new THREE.Color(LT.dn), N_ = FAST ? min(NS, 5) : NS;
    for (let i = 0; i < N_; i++) { const y = 1 - (i + 0.5) / N_ * 1.5, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + 0.4; set(dome, [cos(a) * r, y, sin(a) * r]); dome.color.copy(y > 0 ? s_.clone().lerp(u_, y) : s_.clone().lerp(d_, min(1, -y * 2))); dome.intensity = 4 * PI * 0.75 * LT.dome * K;
      const j = i * 2.39996, q = 0.14 * sqrt((i + 0.5) / N_), kd = LT.key[2]; key.intensity = LT.key[1] * K; set(key, [kd[0] + cos(j) * q, kd[1], kd[2] + sin(j) * q]);
      for (const l of lamps) { const rr = (l.size ?? 0.35) * sqrt((i + 0.5) / N_); l.l.position.set(l.p[0] + cos(j) * rr, l.p[1] + sin(j) * rr, l.p[2] + sin(j * 1.7) * rr); l.l.updateMatrixWorld(); }
      re.setRenderTarget(rt); draw(sc, cm); add(acc, [1 / N_, 1 / N_, 1 / N_, 0]); }
    // what glows by itself, alone
    re.shadowMap.autoUpdate = false; em(1); const its = [key, dome, ...rims, ...lamps.map((l) => l.l)].map((l) => [l, l.intensity]); for (const [l] of its) l.intensity = 0; re.setRenderTarget(rt); draw(sc, cm); add(glo, [1, 1, 1, 0]);
    // out: 16-bit linear light in two pictures, the glow in one
    const n = W_ * H_, buf = new Float32Array(n * 4), canvas = () => { const c = document.createElement('canvas'); c.width = W_; c.height = H_; return c; }, A8 = new Uint8ClampedArray(n);
    const out = (name, f) => { const c = canvas(), g = c.getContext('2d'), im = g.createImageData(W_, H_), O = im.data; for (let y = 0; y < H_; y++) for (let x = 0; x < W_; x++) { const s = ((H_ - 1 - y) * W_ + x) * 4, d = (y * W_ + x) * 4; f(s, O, d); O[d + 3] = 255; } g.putImageData(im, 0, 0); L.extra[name] = c.toDataURL('image/png'); };
    re.readRenderTargetPixels(acc, 0, 0, W_, H_, buf); const enc = (v) => sqrt(clamp(v / 16)) * 255; out('hi', (s, O, d) => { for (let k = 0; k < 3; k++) O[d + k] = floor(enc(buf[s + k])); }); out('lo', (s, O, d) => { for (let k = 0; k < 3; k++) { const v = enc(buf[s + k]); O[d + k] = floor((v - floor(v)) * 255.99); } }); out('alp', (s, O, d) => { O[d] = O[d + 1] = O[d + 2] = clamp(buf[s + 3]) * 255; });
    re.readRenderTargetPixels(glo, 0, 0, W_, H_, buf); out('glo', (s, O, d) => { for (let k = 0; k < 3; k++) O[d + k] = sqrt(clamp(buf[s + k] / 4)) * 255; });
    // depth and who is who: R = the mesh's number, G B = distance along the view (0..160)
    const rd = new THREE.WebGLRenderTarget(W_, H_), mk = (id) => new THREE.ShaderMaterial({ vertexShader: 'varying float z;void main(){vec4 q=modelViewMatrix*vec4(position,1.);z=-q.z;gl_Position=projectionMatrix*q;}', fragmentShader: `varying float z;void main(){float d=clamp(z/160.,0.,.9999)*255.;gl_FragColor=vec4(${(id / 255).toFixed(4)},floor(d)/255.,fract(d),1.);}`, side: THREE.DoubleSide }), byId = {}, sv = [];
    sc.traverse((o) => { if (o.isMesh) { sv.push([o, o.material]); const id = o.userData.id ?? 100; o.material = byId[id] || (byId[id] = mk(id)); } }); re.setClearColor(0, 0); re.setRenderTarget(rd); draw(sc, cm); const b8 = new Uint8Array(n * 4); re.readRenderTargetPixels(rd, 0, 0, W_, H_, b8); out('aux', (s, O, d) => { O[d] = b8[s]; O[d + 1] = b8[s + 1]; O[d + 2] = b8[s + 2]; });
    if (RIG.lampCam) { const m = 1024, rl = new THREE.WebGLRenderTarget(m, m); re.setRenderTarget(rl); for (const [o] of sv) o.visible = o.userData.id !== 150; draw(sc, RIG.lampCam); for (const [o] of sv) o.visible = true; const bb = new Uint8Array(m * m * 4); re.readRenderTargetPixels(rl, 0, 0, m, m, bb); const c = document.createElement('canvas'); c.width = c.height = m; const g = c.getContext('2d'), im = g.createImageData(m, m); for (let y = 0; y < m; y++) im.data.set(bb.subarray((m - 1 - y) * m * 4, (m - y) * m * 4), y * m * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); L.extra.lampd = c.toDataURL('image/png'); }
    re.setRenderTarget(null); re.setClearColor(0, 0); re.clear();
  };
  { const l = info.lampCam_; delete info.lampCam_; RIG = { root, lampCam: l }; }
  info.cam = { pos: cam.position.toArray(), view: cam.matrixWorldInverse.elements, proj: FULL }; L.extra.info = 'data:,' + btoa(JSON.stringify(info));
}
export function after() { RIG.root.traverse((o) => { if (o.isMesh) o.userData.decal = true; }); }    // (skips the kit's per-vertex margins)

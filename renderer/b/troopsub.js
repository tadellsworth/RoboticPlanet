// The TROOP SUBMARINE (the ocean floor map. Look c, the Sledge, is the one in the game: tools/render_subs.sh; a and b were concepts to choose from).
// It takes the Assault Lander's place under water: it carries six robots over a trench, sets down on open floor, lowers its
// ramp and lets them out. Unarmed, armoured, slow. The attack submarine's working sister (b/attacksub.js, the Pike).
//   ?v=a  "Whaleback"   one deep, thick, rounded hull with six round lit hatches down its back; a clamshell bow of two great
//                       jaws under a fixed brow that carries the lamp; flippers, tail flukes, two shrouded screws
//   ?v=b  "Ribcage"     an armoured keel with a helmeted bow and pale steel ribs; between them six open wet bays, three a side,
//                       a robot clamped in each facing out; each bay's cradle swings down into its own ramp; twin contra-turning screws
//   ?v=c  "Sledge"      a wide, low landing craft of sloped armour plates on two heavy skids, six open berths in its deck, the
//                       stern wall is the ramp, four ducted thrusters at the corners that tip up to hold it down when it lands
//   ?view=top (default) straight down, orthographic, bow to the right, 15 world units across, transparent, no shadow
//   ?view=hero          a 3/4 perspective shot over a dark sea floor (2560 x 2248; also writes depth and camera passes that
//                       post/ocean/sub_post.py turns into water, beam, wash and bubbles)
//   ?ramp=0..1          the ramp, closed to lowered     ?full=1|0  six robots aboard or none     ?berths=110100  which of the six are taken
//   ?drift=1            engines and lamps off: only a faint strip of team light
//   ?blades=0           the propellers' hubs without their blades;  ?bare=1  (look c) neither ramp nor thrusters: the game draws them over it
//   ?spin=              the propellers' turn in degrees;  ?s= render scale;  ?n= light samples
// Team colour = the accent. It is always dark down there: the scene brings its own light, so tod= is not used.
// Marks: prop0.., lamp, ramp0.. (where a robot leaves the ramp).
// The robots are the owner's Dry Suit Warbots themselves (b/rob_deep.js v=b, built off stage and merged).
// The hulls are distance fields, polygonised, as in b/attacksub.js (its helpers, materials and finishing passes are copied
// from there); the plating is laid on from the top and from the sides in the hull's own space.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals, mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', HERO = Q.get('view') === 'hero', DRIFT = num('drift', 0) > 0, SC = num('s', 1);
const NS = num('n', HERO ? 22 : 18), SPIN = num('spin', 0) * Math.PI / 180;
const BLADES = num('blades', 1) > 0, BARE = num('bare', 0) > 0;
const RAMP = Math.min(1, Math.max(0, num('ramp', 0))), ABOARD = num('full', 1) > 0 ? 6 : 0, BERTHS = (Q.get('berths') || (ABOARD ? '111111' : '000000')).split('').map(Number);
export const config = { pad: false, lights: false, ...(HERO ? { w: Math.round(2560 * SC), h: Math.round(2248 * SC) } : { size: Math.round(1024 * SC) }) };

const { abs, min, max, sqrt, hypot, sin, cos, PI, pow, atan2 } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let _s = 77; const rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);

// ------------------------------------------------------------------------------------------------ distance fields
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// a round body along x: elliptical nose from x1 (length rf), parallel, elliptical tail from x2 (length rb)
function hullTube(x, y, z, o) {
  const px = x > o.x1 ? x - o.x1 : x < o.x2 ? x - o.x2 : 0, rx = x > o.x1 ? o.rf : o.rb, ry = y > 0 ? o.h : (o.b ?? o.h), rz = o.w;
  const a = px / rx, b = y / ry, c = z / rz, k0 = hypot(a, b, c); if (k0 < 1e-4) return -min(ry, rz);
  return k0 * (k0 - 1) / hypot(a / rx, b / ry, c / rz);
}
const cylX = (x, y, z, x0, x1, r, e = 0.05) => { const dx = abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + e, dr = hypot(y, z) - r + e; return min(max(dx, dr), 0) + hypot(max(dx, 0), max(dr, 0)) - e; };
const rbox = (x, y, z, a, b, c, e) => { const dx = abs(x) - a + e, dy = abs(y) - b + e, dz = abs(z) - c + e; return min(max(dx, dy, dz), 0) + hypot(max(dx, 0), max(dy, 0), max(dz, 0)) - e; };
const caps = (x, y, z, A, B, r) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], t = clamp(((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(x - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t) - r; };
const foil = (c) => 2 * (1.4845 * sqrt(c) - 0.63 * c - 1.758 * c * c + 1.4215 * c * c * c - 0.518 * c * c * c * c);
// a fin whose section runs along x: le/te at span s (0..1), s measured along dir from a root point; half thickness t
function fin(x, u, w, le0, le1, te0, te1, span, t0, t1, e = 0.05) { // u across the span (0..span), w across the thickness
  const s = clamp(u, 0, span), q = s / span, rq = clamp((q - 0.62) / 0.38, 0, 1), tk = sqrt(1 - rq * rq * 0.75); let le = lerp(le0, le1, q), te = lerp(te0, te1, q);
  const m = le * 0.4 + te * 0.6, sh = pow(max(0.02, 1 - rq * rq * 0.93), 0.55); le = m + (le - m) * sh; te = m + (te - m) * sh;
  const c = (le - x) / (le - te), du = max(u - span, -u, 0), T = lerp(t0, t1, q) * tk; let d;
  if (c >= 0 && c <= 1) { d = (abs(w) - T * foil(c)) * 0.85; d = d > 0 ? hypot(d, du) : du > 0 ? hypot(max(d, 0), du) : d; } else d = hypot((c < 0 ? x - le : te - x) * 0.9, w, du);
  return d - e;
}

// a squarer round body: the same, with sections and ends of the power p
function supTube(x, y, z, o) {
  const px = x > o.x1 ? x - o.x1 : x < o.x2 ? x - o.x2 : 0, rx = x > o.x1 ? o.rf : o.rb, ry = y > 0 ? o.h : (o.b ?? o.h), rz = o.w, p = o.p ?? 2.4, q = x < o.x2 ? o.pb ?? p : p;
  const a = abs(px) / rx, b = abs(y) / ry, c = abs(z) / rz, s = pow(a, q) + pow(b, p) + pow(c, p), k = pow(s, 1 / p); if (k < 0.02) return -min(ry, rz);
  const w = k / s; return (k - 1) / hypot(w * q / p * pow(a, q - 1) / rx, w * pow(b, p - 1) / ry, w * pow(c, p - 1) / rz);   // (q: a tail that tapers sooner)
}
// a round bar from A to B, thinning from r0 to r1
const cone = (x, y, z, A, B, r0, r1) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], t = clamp(((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(x - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t) - lerp(r0, r1, t); };

// surface nets: the field's zero surface as a mesh, each vertex pulled onto it, with exact normals, convexity and occlusion
function polygonize(sdf, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, B = 8;
  const val = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const d = sdf(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h), skip = abs(d) > B * h * 0.87 * 1.7;
    for (let k = k0; k < min(nz, k0 + B); k++) for (let j = j0; j < min(ny, j0 + B); j++) for (let i = i0; i < min(nx, i0 + B); i++) val[id(i, j, k)] = skip ? d : sdf(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], c8 = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { const v = val[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; c8[c] = v; if (v < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) { const va = c8[a], vb = c8[b]; if ((va < 0) === (vb < 0)) continue; const t = va / (va - vb); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    vid[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = val[id(i, j, k)] < 0;
    if (v !== val[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], v);
    if (v !== val[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], v);
    if (v !== val[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], v);
  }
  const n = P.length / 3, N = new Float32Array(n * 3), C = new Float32Array(n * 2), e = 0.012, r = 0.09;
  for (let q = 0; q < n; q++) {
    let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], gx = 0, gy = 1, gz = 0; const x0 = x, y0 = y, z0 = z;
    for (let it = 0; it < 3; it++) {
      gx = sdf(x + e, y, z) - sdf(x - e, y, z); gy = sdf(x, y + e, z) - sdf(x, y - e, z); gz = sdf(x, y, z + e) - sdf(x, y, z - e);
      const l = hypot(gx, gy, gz) || 1e-6; if (it < 2) { const d = clamp(sdf(x, y, z) / (l / (2 * e)), -h * 0.5, h * 0.5); x -= d * gx / l; y -= d * gy / l; z -= d * gz / l; } gx /= l; gy /= l; gz /= l;
    }
    if (hypot(x - x0, y - y0, z - z0) > h) { x = x0; y = y0; z = z0; }
    P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; N[q * 3] = gx; N[q * 3 + 1] = gy; N[q * 3 + 2] = gz;
    let ax = -gz, ay = 0, az = gx; let l = hypot(ax, az); if (l < 0.1) { ax = 1; ay = 0; az = 0; const dd = ax * gx; ax -= dd * gx; ay -= dd * gy; az -= dd * gz; l = hypot(ax, ay, az); } ax /= l; ay /= l; az /= l;
    const bx = gy * az - gz * ay, by = gz * ax - gx * az, bz = gx * ay - gy * ax;
    C[q * 2] = (sdf(x + ax * r, y + ay * r, z + az * r) + sdf(x - ax * r, y - ay * r, z - az * r) + sdf(x + bx * r, y + by * r, z + bz * r) + sdf(x - bx * r, y - by * r, z - bz * r)) / (4 * r);
    C[q * 2 + 1] = clamp(1 - (sdf(x + gx * 0.2, y + gy * 0.2, z + gz * 0.2) / 0.2 + sdf(x + gx * 0.5, y + gy * 0.5, z + gz * 0.5) / 0.5) / 2, 0, 1);
  }
  // the edge wear is evened out between neighbours, or it beads along a curved edge
  for (let it = 0; it < 4; it++) {
    const S = new Float32Array(n), W = new Float32Array(n);
    for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) { const a = I[t + c], b = I[t + (c + 1) % 3]; S[a] += C[b * 2]; S[b] += C[a * 2]; W[a]++; W[b]++; }
    for (let q = 0; q < n; q++) if (W[q]) C[q * 2] = C[q * 2] * 0.4 + 0.6 * S[q] / W[q];
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCv', new THREE.BufferAttribute(C, 2)); g.setIndex(I);
  return g;
}

// ------------------------------------------------------------------------------------------------ paint
const lin = (hex) => new THREE.Color(hex);
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return (vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125+vn(p*8.3+1.3)*.0625)/.9375;}`;
// the plating, laid on from above (x, z), from the side (x, y) and, with the side's sheet, from ahead (z, y)
const TRI = `
uniform sampler2D tTop,hTop,tSide,hSide; uniform vec4 uSz; uniform float uBs;
vec3 triW(vec3 n){vec3 w=pow(abs(n),vec3(7.));w.y*=1.6;return w/(w.x+w.y+w.z);}
vec3 triMap(vec3 p,vec3 w){vec3 c=vec3(0.);if(w.y>.01)c+=w.y*texture2D(tTop,vec2(p.x/uSz.x+.5,.5-p.z/uSz.y)).rgb;if(w.z>.01)c+=w.z*texture2D(tSide,vec2(p.x/uSz.z+.5,p.y/uSz.w+.5)).rgb;if(w.x>.01)c+=w.x*texture2D(tSide,vec2(p.z/uSz.z+.5,p.y/uSz.w+.5)).rgb;return c;}
float triH(vec3 p,vec3 w){return w.y*texture2D(hTop,vec2(p.x/uSz.x+.5,.5-p.z/uSz.y)).r+w.z*texture2D(hSide,vec2(p.x/uSz.z+.5,p.y/uSz.w+.5)).r+w.x*texture2D(hSide,vec2(p.z/uSz.z+.5,p.y/uSz.w+.5)).r;}`;
const BUMP = `
{ vec3 w3=triW(normalize(vSN)),X=dFdx(vSP),Y=dFdy(vSP);float h0=triH(vSP,w3),hx=(triH(vSP+X,w3)-h0)*uBs,hy=(triH(vSP+Y,w3)-h0)*uBs;
  vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),R1=cross(q1,normal),R2=cross(normal,q0);float dt=dot(q0,R1)*faceDirection;vec3 gr=sign(dt)*(hx*R1+hy*R2);normal=normalize(abs(dt)*normal-gr); }`;
// a weathered paint in the sub's own space: two coats with a boot-top line, chalking, algae, chips, rust, worn edges, grime
function smart(o) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0.15,  side: o.side ?? THREE.FrontSide });
  m.envMapIntensity = o.env ?? 0.16;
  const U = { uTop: { value: lin(o.top) }, uLow: { value: lin(o.low ?? o.top) }, uLine: { value: lin(o.line ?? '#b9b7a6') }, uBoot: { value: new THREE.Vector3(o.boot ?? -99, o.droop ?? 0, o.line ? 1 : 0) }, uK: { value: new THREE.Vector4(o.wear ?? 0.8, o.chalk ?? 0.35, o.foul ?? 0.3, o.rust ?? 0.35) }, uK2: { value: new THREE.Vector4(o.silt ?? 0.35, o.seed ?? 0, o.chip ?? 0.6, o.streak ?? 0.4) }, uZone: { value: lin(o.zone ? o.zone[1] : o.top) }, uZt: { value: new THREE.Vector4(o.zone ? o.zone[0] : 99, HERO ? 0 : o.deep ?? 0.17, o.zone ? o.zone[2] ?? 99 : 99, o.zone ? o.zone[3] ?? -99 : -99) } };
  if (o.top2) Object.assign(U, { tTop: { value: o.top2.map }, hTop: { value: o.top2.h }, tSide: { value: o.side2.map }, hSide: { value: o.side2.h }, uSz: { value: new THREE.Vector4(o.top2.uw, o.top2.vh, o.side2.uw, o.side2.vh) }, uBs: { value: o.bs ?? 0.045 } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCv; varying vec3 vSP; varying vec3 vSN; varying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position; vSN=normal; vC=aCv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying vec2 vC; uniform vec3 uTop,uLow,uLine,uBoot; uniform vec4 uK,uK2; uniform vec3 uZone; uniform vec4 uZt; float sW=0.; float sR=0.;' + NOISE + (o.top2 ? TRI : ''))
      .replace('#include <map_fragment>', `
        vec3 P=vSP; float ne=fb(P*.8+uK2.y), nm=fb(P*vec3(2.2,3.6,3.6)+uK2.y), nf=vn(P*21.)*.55+vn(P*47.)*.45; vec3 pc=mix(uTop,uZone,smoothstep(-.012,.012,abs(P.z)-uZt.x+(nm-.5)*.04)*step(P.x,uZt.z)*step(uZt.w,P.x));
        if(uBoot.x>-90.){ float zz=P.z/6.1; float b=P.y-(uBoot.x-uBoot.y*zz*zz); float lk=1.-smoothstep(-.012,.012,b+(nm-.5)*.05); pc=mix(pc,uLow,lk); pc=mix(pc,uLine,uBoot.z*smoothstep(.075,.06,abs(b-.07))*smoothstep(.25,.4,nf+nm*.3)*.8); }
        pc*=.70+.62*ne;
        pc=mix(pc,vec3(dot(pc,vec3(.33)))*1.7+.035,smoothstep(.5,.74,nm)*uK.y);
        float stk=vn(vec3(P.x*7.,P.y*.7,P.z*.9)+uK2.y)*vn(vec3(P.x*17.,P.y*.5,P.z*.6)); pc=mix(pc,pc*.45,smoothstep(.34,.62,stk)*uK2.w); pc=mix(pc,pc*1.35+.03,smoothstep(.36,.6,vn(vec3(P.x*11.+5.,P.y*.6,P.z*.8))*vn(vec3(P.x*23.,P.y*.8,P.z*.8)))*uK2.w*.7);
        float al=smoothstep(.45,.75,fb(P*1.7+11.+uK2.y)+vC.y*.3); pc=mix(pc,vec3(.060,.078,.042)*(.7+.7*nf),al*uK.z);
        float rs=smoothstep(.58,.78,fb(P*2.7+29.+uK2.y)+vC.y*.22); pc=mix(pc,vec3(.23,.095,.04)*(.6+.8*nf),rs*uK.w);
        float ch=smoothstep(.70,.75,vn(P*7.3+uK2.y)*.55+nf*.45+(ne-.5)*.35)*uK2.z; pc=mix(pc,mix(vec3(.20,.10,.06),vec3(.36,.38,.38),step(.5,vn(P*3.+4.))),ch);
        sW=smoothstep(.10,.30,vC.x+(nf-.5)*.20+(nm-.5)*.24)*uK.x; pc=mix(pc,vec3(.40,.44,.46),sW);
        pc=mix(pc,vec3(.30,.29,.235),smoothstep(.70,1.,vSN.y)*smoothstep(.44,.72,ne+(nf-.5)*.25)*uK2.x);
        pc*=1.-min(.93,.62*vC.y); pc*=1.-uZt.y*clamp(1.25-P.y,0.,2.8); sR=(nm-.5)*.35;
        diffuseColor.rgb*=pc;${o.top2 ? '\n        diffuseColor.rgb*=triMap(vSP,triW(normalize(vSN)));' : ''}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (o.top2 ? BUMP : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(mix(roughnessFactor+sR,.36,sW),.12,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.7,sW);');
  };
  m.customProgramCacheKey = () => 'smart' + (o.top2 ? 1 : 0);
  return m;
}
const emit = (hex, k, glow = hex) => { const m = new THREE.MeshStandardMaterial({ color: '#0a0c0d', emissive: hex, emissiveIntensity: k, roughness: 0.4 }); m.envMapIntensity = 0; m.userData.glow = glow; return m; };
// plating drawn in world units on a canvas pair: a tone map that multiplies the paint, and a height map
function sheet(uw, vh, ppu, draw, side = false) { // drawn in world units about the middle: (x, z) from above, or (x, y) with y up from the side
  const W = Math.round(uw * ppu), H = Math.round(vh * ppu), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const c = mk(), hc = mk(), g = c.getContext('2d'), hg = hc.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, W, H); hg.fillStyle = '#808080'; hg.fillRect(0, 0, W, H);
  for (const q of [g, hg]) { q.scale(ppu, ppu); q.translate(uw / 2, vh / 2); if (side) q.scale(1, -1); q.lineCap = 'round'; q.lineJoin = 'round'; }
  const path = (q, pts, close) => { q.beginPath(); pts.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); if (close) q.closePath(); };
  const D = { g, hg, uw, vh,
    tint(pts, a) { path(g, pts, true); g.fillStyle = a < 0 ? `rgba(0,0,0,${-a})` : `rgba(255,255,255,${a})`; g.fill(); },
    seam(pts, w = 0.02, close = false, a = 0.66) { path(g, pts, close); g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = w * 3; g.stroke(); g.strokeStyle = `rgba(10,12,14,${a})`; g.lineWidth = w; g.stroke(); path(hg, pts, close); hg.strokeStyle = 'rgba(170,170,170,0.7)'; hg.lineWidth = w * 2.6; hg.stroke(); hg.strokeStyle = '#2a2a2a'; hg.lineWidth = w; hg.stroke(); },
    weld(pts, w = 0.04) { path(hg, pts); hg.strokeStyle = '#a8a8a8'; hg.lineWidth = w; hg.setLineDash([w * 0.4, w * 0.5]); hg.stroke(); hg.setLineDash([]); path(g, pts); g.strokeStyle = 'rgba(20,18,16,0.28)'; g.lineWidth = w; g.stroke(); },
    slot(x, y, w, h, a = 0) { for (const q of [g, hg]) { q.save(); q.translate(x, y); q.rotate(a); q.beginPath(); q.roundRect(-w / 2, -h / 2, w, h, min(w, h) / 2); q.restore(); } g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.035; g.stroke(); g.fillStyle = '#07090a'; g.fill(); hg.strokeStyle = '#b8b8b8'; hg.lineWidth = 0.035; hg.stroke(); hg.fillStyle = '#101010'; hg.fill(); },
    panel(x, y, w, h, r = 0.05, t = -0.1, raise = 0) { for (const q of [g, hg]) { q.beginPath(); q.roundRect(x - w / 2, y - h / 2, w, h, r); } g.fillStyle = t < 0 ? `rgba(0,0,0,${-t})` : `rgba(255,255,255,${t})`; g.fill(); g.strokeStyle = 'rgba(8,10,12,0.75)'; g.lineWidth = 0.024; g.stroke(); if (raise) { hg.fillStyle = raise > 0 ? '#9c9c9c' : '#5c5c5c'; hg.fill(); } hg.strokeStyle = '#303030'; hg.lineWidth = 0.024; hg.stroke();
      const n = max(2, Math.round(w / 0.24)), m = max(2, Math.round(h / 0.24)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) D.bolt(x - w / 2 + 0.05 + (w - 0.1) * i / n, y + s * (h / 2 - 0.05)); for (let i = 1; i < m; i++) for (const s of [-1, 1]) D.bolt(x + s * (w / 2 - 0.05), y - h / 2 + 0.05 + (h - 0.1) * i / m); },
    bolt(x, y, r = 0.014) { hg.fillStyle = '#d8d8d8'; hg.beginPath(); hg.arc(x, y, r, 0, 7); hg.fill(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x + 0.006, y + 0.006, r, 0, 7); g.fill(); },
    streak(x, y, dx, dy, w, col = '70,34,14', a = 0.5) { const gr = g.createLinearGradient(x, y, x + dx, y + dy); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.strokeStyle = gr; g.lineWidth = w; path(g, [[x, y], [x + dx, y + dy]]); g.stroke(); },
    blot(x, y, r, col, a) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); },
  };
  draw(D);
  for (let i = 0; i < 260; i++) D.blot(R(-uw, uw) / 2, R(-vh, vh) / 2, R(0.08, 0.7), rnd() < 0.6 ? '0,0,0' : '255,255,255', R(0.03, 0.1));   // uneven coats
  for (let i = 0; i < 520; i++) { g.strokeStyle = `rgba(${rnd() < 0.55 ? '255,255,255' : '0,0,0'},${R(0.06, 0.26)})`; g.lineWidth = R(0.004, 0.012); const x = R(-uw, uw) / 2, y = R(-vh, vh) / 2, l = R(0.1, 0.9), a = R(-0.25, 0.25); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * cos(a), y + l * sin(a)); g.stroke(); } // scrapes along the way she swims
  if (D.after) D.after();
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(c, true), h: T(hc, false), uw, vh };
}

// ------------------------------------------------------------------------------------------------ the scene
let RIG = null;
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), TEAM = Q.get('accent') || '#38d4ff', team = lin(TEAM);
  const G = new THREE.Group(); root.add(G); let PAR = G; if (!HERO) { G.position.x = { a: 0, b: 0, c: -0.2 }[V]; if (V === 'c') G.scale.setScalar(0.94); }   // centred in the sprite's frame
  const H = HERO ? num('h', 0.05) : num('h', 0.055);
  const dim = '#' + team.clone().multiplyScalar(0.07).getHexString();
  const points = [];                                                        // the sub's own lights: [x,y,z,colour,strength,reach]
  const toG = (x, y, z) => { const v = new THREE.Vector3(x, y, z); for (let o = PAR; o !== G; o = o.parent) { o.updateMatrix(); v.applyMatrix4(o.matrix); } return v.toArray(); };
  const light = (x, y, z, c, k, r = 4) => { if (!DRIFT && k > 0) points.push([...toG(x, y, z), c, k, r]); };
  // a part that moves: everything built inside fn hangs from its hinge
  const part = (pos, rot, fn) => { const g = new THREE.Group(), was = PAR; g.position.set(...pos); g.rotation.set(...rot); PAR.add(g); PAR = g; fn(g); PAR = was; return g; };

  // ---- materials every look shares
  const mt = {
    steel: smart({ top: '#5f686d', metal: 0.6, rough: 0.46, env: 0.22, wear: 0, chalk: 0.1, foul: 0.25, rust: 0.3, silt: 0.1, seed: 3 }),
    gun: smart({ top: '#3c4449', metal: 0.5, rough: 0.5, env: 0.25, chalk: 0.2, foul: 0.2, rust: 0.4, silt: 0.2, seed: 8 }),
    rubber: smart({ top: '#1b2023', metal: 0, rough: 0.72, chalk: 0.12, foul: 0.2, rust: 0, silt: 0.25, chip: 0, seed: 5 }),
    black: new THREE.MeshStandardMaterial({ color: '#030405', roughness: 0.95 }),
    bronze: smart({ top: '#a9803f', metal: 0.85, rough: 0.34, env: 0.55, wear: 0, chalk: 0, foul: 0.22, rust: 0, silt: 0, chip: 0, streak: 0.1, seed: 2, side: THREE.DoubleSide }),
    ochre: smart({ top: '#c08a2c', metal: 0.1, rough: 0.5, wear: 0.4, chalk: 0.2, foul: 0.12, rust: 0.2, silt: 0, seed: 6 }),
    torp: smart({ top: '#53604f', metal: 0.25, rough: 0.45, chalk: 0.2, foul: 0.1, rust: 0.2, silt: 0.1, seed: 9 }),
    cream: smart({ top: '#cfc9b4', metal: 0, rough: 0.7, chalk: 0.1, foul: 0.35, rust: 0.4, silt: 0.1, seed: 4, chip: 1 }),
    zinc: smart({ top: '#b4bab8', metal: 0.3, rough: 0.8, chalk: 0.2, foul: 0.1, rust: 0.1, silt: 0, seed: 7 }),
    glassy: Object.assign(new THREE.MeshPhysicalMaterial({ color: '#060d11', roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }), { envMapIntensity: 0.7 }),
    strip: DRIFT ? emit(TEAM, 0.05, dim) : emit(TEAM, HERO ? 1.7 : 1.1), ring: DRIFT ? emit(TEAM, 0.0, '#000000') : emit(TEAM, 1.4),
    lens: DRIFT ? Object.assign(new THREE.MeshPhysicalMaterial({ color: '#1a2428', roughness: 0.1, clearcoat: 1 }), { envMapIntensity: 0.8 }) : emit('#f4fbff', 6, '#e9f7ff'),
    small: DRIFT ? new THREE.MeshStandardMaterial({ color: '#20282c', roughness: 0.2 }) : emit('#dff4ff', 3.2, '#9fc4d0'),
  };
  if (DRIFT) { mt.ring.color.set('#141a1d'); delete mt.ring.userData.glow; }

  // ---- building helpers (all in the sub's own space, transforms baked so the paint runs through)
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; PAR.add(o); return o; };
  const M4 = (p = [0, 0, 0], up = null, fwd = null, s = [1, 1, 1]) => { const m = new THREE.Matrix4(); if (up) { const Y = new THREE.Vector3(...up).normalize(), X0 = new THREE.Vector3(...(fwd || [1, 0, 0])), Z = X0.clone().cross(Y).normalize(), X = Y.clone().cross(Z); m.makeBasis(X, Y, Z); } m.scale(new THREE.Vector3(...s)); m.setPosition(...p); return m; };
  const box = (w, h, d, m, p, up, fwd, e = 0.03) => { const g = new RoundedBoxGeometry(w, h, d, 2, min(e, w / 2.1, h / 2.1, d / 2.1)); g.applyMatrix4(M4(p, up, fwd)); return add(g, m); };
  const lathe = (prof, m, p = [0, 0, 0], axis = 'x', seg = 48, crease = 0.6) => { let g = new THREE.LatheGeometry(prof.map(([a, r]) => new THREE.Vector2(max(r, 1e-4), a)), seg); if (axis === 'x') g.rotateZ(-PI / 2); else if (Array.isArray(axis)) g.applyMatrix4(M4([0, 0, 0], axis, abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])); g.translate(...p); g = toCreasedNormals(g, crease); return add(g, m); };
  const cyl = (r, h, m, p, axis = 'y', seg = 28, r2 = r) => { const e = min(0.03, h / 4, r / 4); return lathe([[0, 0], [0, r - e], [e, r], [h - e, r2], [h, r2 - e], [h, 0]], m, p, axis, seg, 0.7); };
  const tube = (pts, r, m, cast = true, seg = 8) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.5), max(8, pts.length * 6), r, seg, false), m, cast);
  const ringT = (r, t, m, p, axis = [0, 1, 0], cast = true) => { const g = new THREE.TorusGeometry(r, t, 10, 56); g.rotateX(PI / 2); g.applyMatrix4(M4(p, axis, abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])); return add(g, m, cast); };
  let F = null;                                                             // the hull's field, for setting things on it
  const ray = (o, d, far = 8) => { let t = 0; for (let i = 0; i < 90 && t < far; i++) { const s = F(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (s < 0.002) break; t += max(0.004, s * 0.6); } return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; };
  const nrm = (p) => { const e = 0.02, g = [F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)], l = hypot(...g); return g.map((v) => v / l); };
  const up = (p, n, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
  const top = (x, z) => ray([x, 3.6, z], [0, -1, 0]), bot = (x, z) => ray([x, -4, z], [0, 1, 0]);
  const on = (x, z, h = 0, below = false) => { const p = below ? bot(x, z) : top(x, z), n = nrm(p); return [up(p, n, h), n]; };
  // team light laid along the hull: a glowing tube in a dark channel
  const strip = (pts, r = 0.05, wash = 0.5) => { tube(pts, r * 1.75, mt.rubber); const l = pts.map((q) => { const n = nrm(q); return up(q, n, r * 1.15); }); tube(l, r, mt.strip, false); for (let i = 0; i < l.length; i += 2) { const n = nrm(pts[i]), q = up(pts[i], n, 0.42); light(...q, TEAM, wash, 2.6); } };
  const anode = (x, z, a = 0, below = false) => { const [p, n] = on(x, z, 0.03, below); box(0.34, 0.09, 0.12, mt.zinc, p, n, [cos(a), 0, sin(a)], 0.035); };
  const hatch = (x, z, r, painted = true) => { const [p, n] = on(x, z), b = up(p, n, -0.1);
    lathe([[0, r * 1.12], [0.17, r * 1.12], [0.2, r * 1.06], [0.2, r * 0.9], [0.16, r * 0.88]], mt.gun, b, n); lathe([[0.1, r * 0.86], [0.2, r * 0.84], [0.245, r * 0.6], [0.27, r * 0.25], [0.275, 0]], mt.steel, b, n);
    const q = up(b, n, 0.32); ringT(r * 0.42, 0.028, mt.gun, q, n); for (let i = 0; i < 3; i++) { const a = i * PI / 3 + 0.3; box(r * 0.84, 0.03, 0.035, mt.gun, q, n, [cos(a), 0, sin(a)], 0.01); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; box(0.12, 0.08, 0.09, mt.steel, up([b[0] + cos(a) * r * 0.97, b[1], b[2] + sin(a) * r * 0.97], n, 0.2), n, [cos(a), 0, sin(a)], 0.015); }
    if (painted) for (let i = 0; i < 4; i++) { const g = [], a0 = i * PI / 2 + 0.16, a1 = (i + 1) * PI / 2 - 0.16; for (let k = 0; k <= 8; k++) { const a = lerp(a0, a1, k / 8), w = top(x + cos(a) * r * 1.4, z + sin(a) * r * 1.4); g.push(up(w, nrm(w), -0.02)); } tube(g, 0.042, mt.cream, false, 6); } };
  // the one bright lamp: a drum housing, a bright lens in a steel bezel, guard bars
  const lampDir = HERO ? [0.9, -0.40, 0] : [0.97, -0.12, 0];
  const lamp = (p, r, d = [1, 0, 0], cage = true) => { lathe([[-r * 1.5, r * 0.55], [-r * 1.25, r * 0.85], [-r * 0.1, r * 1.08], [r * 0.18, r * 1.08], [r * 0.2, r * 0.98], [r * 0.02, r * 0.93]], mt.gun, p, d); lathe([[r * 0.02, r * 0.94], [r * 0.35, r * 0.94], [r * 0.72, r * 0.85], [r * 1.02, r * 0.66], [r * 1.24, r * 0.36], [r * 1.32, 0]], mt.lens, p, d, 40).castShadow = false;
    if (cage) { ringT(r * 0.7, r * 0.05, mt.gun, up(p, d, r * 1.12), d); for (const a of [0.5, 2.07, 3.64, 5.21]) { const o = [0, cos(a) * r, sin(a) * r]; tube([[p[0] + o[0], p[1] + o[1], p[2] + o[2]], up([p[0] + o[0] * 0.96, p[1] + o[1] * 0.96, p[2] + o[2] * 0.96], d, r * 0.6), up([p[0] + o[0] * 0.7, p[1] + o[1] * 0.7, p[2] + o[2] * 0.7], d, r * 1.12)], r * 0.045, mt.gun); } }
    L.mark('lamp', ...up(p, d, r * 0.3), G); light(...up(p, d, r * 1.6), '#e8f6ff', 5, 5); RIGinfo.lamp = { p: up(p, d, r * 0.3), d }; };
  const RIGinfo = { props: [], tubes: [] };
  // a skewed bronze propeller at x turning about the x axis, with its boss
  let np = 0;
  function propeller(x, y, z, RR, o = {}) {
    const n = o.n ?? 7, hub = RR * 0.23, dir = o.dir ?? 1, pit = RR * 2.3, nr = 16, ns = 8, P = [], I = [];
    for (let b = 0; b < n; b++) for (const f of [1, -1]) { const base = P.length / 3;
      for (let i = 0; i <= nr; i++) { const q = i / nr, r = lerp(hub * 0.85, RR, q), ch = RR * 0.62 * pow(sin(PI * lerp(0.2, 0.985, pow(q, 1.15))), 0.62), a0 = b / n * PI * 2 + SPIN * dir + dir * (o.skew ?? 0.95) * (q * q * 1.15 - q * 0.4), bt = atan2(pit, 2 * PI * r);
        for (let j = 0; j <= ns; j++) { const s = j / ns - 0.5, th = a0 + dir * s * ch * cos(bt) / r, t = 0.045 * RR * (1 - 0.75 * q) * (1 - 4 * s * s) * f; P.push(x + s * ch * sin(bt) + t * cos(bt) - 0.12 * RR * q * q, y + cos(th) * r, z + sin(th) * r); } }
      for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = base + i * (ns + 1) + j, c = a + ns + 1; if ((f * dir) > 0) I.push(a, c, a + 1, a + 1, c, c + 1); else I.push(a, a + 1, c, a + 1, c + 1, c); } }
    if (BLADES) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, mt.bronze); }
    lathe([[-RR * 0.62, 0], [-RR * 0.56, hub * 0.3], [-RR * 0.3, hub * 0.82], [-RR * 0.12, hub], [RR * 0.3, hub * 1.05]], mt.bronze, [x, y, z]); L.mark('prop' + np++, x, y, z, PAR); RIGinfo.props.push([...toG(x, y, z), RR, o.wash ?? 1]);
  }
  // a duct ring round the x axis: a foil-section ring, steel lips, a team light inside the after lip
  const duct = (x0, x1, y, z, r0, r1, m) => { const l = x1 - x0, t = r1 - r0; lathe([[x0, r0 + t * 0.35], [x0 + 0.02, r1 - t * 0.25], [x0 + l * 0.18, r1 - t * 0.06], [x0 + l * 0.55, r1], [x1 - l * 0.12, r1 - t * 0.05], [x1, r0 + t * 0.6], [x1 - 0.04, r0 + t * 0.2], [x1 - l * 0.3, r0], [x0 + l * 0.3, r0 + t * 0.1], [x0, r0 + t * 0.35]], m, [0, y, z], 'x', 64, 0.9); };
  const mastSet = (x, y, z, s = 1) => { // periscope, a snorkel head, a comms ball, a whip
    cyl(0.075 * s, 1.0 * s, mt.steel, [x, y, z]); cyl(0.12 * s, 0.24 * s, mt.gun, [x, y + 0.95 * s, z], 'y', 20, 0.1 * s); box(0.05, 0.1 * s, 0.13 * s, mt.glassy, [x + 0.1 * s, y + 1.07 * s, z]);
    box(0.26 * s, 0.7 * s, 0.17 * s, mt.gun, [x - 0.5 * s, y + 0.35 * s, z], null, null, 0.06); lathe([[0, 0.1 * s], [0.1 * s, 0.17 * s], [0.22 * s, 0.13 * s], [0.28 * s, 0]], mt.rubber, [x - 0.5 * s, y + 0.68 * s, z], 'y', 20);
    cyl(0.05 * s, 0.6 * s, mt.steel, [x - 0.92 * s, y, z + 0.04]); lathe([[0, 0], [0.03, 0.1 * s], [0.12 * s, 0.14 * s], [0.22 * s, 0.09 * s], [0.25 * s, 0]], mt.cream, [x - 0.92 * s, y + 0.58 * s, z + 0.04], 'y', 20); tube([[x + 0.42 * s, y - 0.1, z - 0.06], [x + 0.4 * s, y + 0.6 * s, z - 0.06], [x + 0.34 * s, y + 1.15 * s, z - 0.06]], 0.018, mt.gun); };
  const rail = (pts, h = 0.16) => { const T = pts.map((q) => up(q, nrm(q), h)); tube(T, 0.02, mt.steel, true, 6); T.forEach((t, i) => tube([up(pts[i], nrm(pts[i]), -0.02), t], 0.016, mt.steel, true, 6)); };
  const flood = (p, d) => { lathe([[-0.12, 0.05], [-0.1, 0.09], [0.04, 0.1], [0.05, 0.08]], mt.gun, p, d, 16); lathe([[0.03, 0.08], [0.045, 0]], mt.small, p, d, 16).castShadow = false; };

  const floodOn = (o, d, aim) => { const p = ray(o, d, 9); box(0.12, 0.07, 0.07, mt.steel, up(p, d, -0.04)); flood(up(p, d, -0.13), aim); };
  const lampDir2 = () => { const l = hypot(...lampDir); return lampDir.map((v) => v / l); };
  const PPU = HERO ? 230 : 150;
  const hullOf = (field, m, lo, hi, h = H) => { const g = polygonize(field, lo, hi, h); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return add(g, m); };
  // rubber tiles in courses, some lifted, some gone (the primer shows); as on the Pike's hull, bigger
  const tiles = (D, x0, x1, y0, y1, cw, rh, gone = 0.03) => { const n = Math.round((y1 - y0) / rh); rh = (y1 - y0) / n;
    for (let r = 0; r < n; r++) for (let x = x0 - (r % 2) * cw / 2; x < x1; x += cw) { const a = max(x, x0), b = min(x + cw, x1), y = y0 + r * rh; if (b - a < 0.03) continue; const q = [[a, y], [b, y], [b, y + rh], [a, y + rh]]; D.tint(q, R(-0.2, 0.08)); if (rnd() < gone) { D.g.fillStyle = 'rgba(236,150,110,0.75)'; D.g.fillRect(a + 0.01, y + 0.01, b - a - 0.02, rh - 0.02); D.hg.fillStyle = '#3c3c3c'; D.hg.fillRect(a + 0.01, y + 0.01, b - a - 0.02, rh - 0.02); } D.seam(q, 0.016, true, 0.5); } };
  const louvre = (D, x, y, n, len, step = 0.13, ang = 0) => { for (let i = 0; i < n; i++) { D.slot(x - i * step, y, 0.06, len, ang); } };
  const grate = (g, u, v, w, h, s = 0.12) => { g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 0.03; for (let x = u; x <= u + w; x += s) { g.beginPath(); g.moveTo(x, v); g.lineTo(x, v + h); g.stroke(); } };
  const hazardBar = (D, x, y, w, h, s = 0.16) => { const g = D.g; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#2a2a26'; g.fillRect(x, y, w, h); g.fillStyle = '#ffc12e'; for (let k = -h; k < w + h; k += 2 * s) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + s, y + h); g.lineTo(x + k + s + h, y); g.lineTo(x + k + h, y); g.closePath(); g.fill(); } g.restore(); };
  // a plate of ramp in its own space: x along the way down, z across; ridged tread, hazard edges, worn bare down the two wheel lines
  const rampPlate = (len, wid, t, o = {}) => { const S = sheet(len, wid, HERO ? 260 : 180, (D) => { D.tint([[-len / 2, -wid / 2], [len / 2, -wid / 2], [len / 2, wid / 2], [-len / 2, wid / 2]], -0.34);
      for (let x = -len / 2 + 0.09; x < len / 2; x += 0.13) { D.hg.fillStyle = '#d2d2d2'; D.hg.fillRect(x, -wid / 2, 0.05, wid); D.g.fillStyle = 'rgba(255,255,255,0.22)'; D.g.fillRect(x, -wid / 2, 0.05, wid); D.g.fillStyle = 'rgba(0,0,0,0.5)'; D.g.fillRect(x + 0.05, -wid / 2, 0.03, wid); }
      for (const s of [-1, 1]) { D.g.fillStyle = 'rgba(255,255,255,0.13)'; D.g.fillRect(-len / 2, s * wid * 0.24 - wid * 0.1, len, wid * 0.2); hazardBar(D, -len / 2, s > 0 ? wid / 2 - 0.2 : -wid / 2, len, 0.2, 0.17); }
      if (o.lip) hazardBar(D, len / 2 - 0.2, -wid / 2, 0.2, wid, 0.17); if (o.band) { hazardBar(D, len / 2 - 0.34, -wid / 2, 0.34, wid, 0.2); hazardBar(D, -len / 2, -wid / 2, 0.16, wid, 0.2); } });
    const m = smart({ top: '#b6bcbb', deep: 0.03, metal: 0.35, rough: 0.55, wear: 0.4, chalk: 0.1, foul: 0.2, rust: 0.55, silt: 0.35, chip: 0.5, seed: 33 + len, top2: S, side2: S, bs: 0.05 });
    const g = new RoundedBoxGeometry(len, t, wid, 2, 0.04); add(g, m); for (const s of [-1, 1]) box(len * 0.98, t * 1.9, 0.08, mt.gun, [0, t * 0.1, s * (wid / 2 + 0.02)]); };
  const guide = (len, wid, y, n) => { y += 0.06; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * len / n; box(len / n * 0.5, 0.07, 0.07, mt.strip, [x, y, s * (wid / 2 + 0.02)], null, null, 0.015).castShadow = false; } };

  // ---- the robots: the Dry Suit Warbot built off stage, its thousand parts merged by material
  const crew = BERTHS.some((q) => q) ? await (async () => {
    const keep = location.search; history.replaceState(null, '', '?b=rob_deep&v=b&r=warbot'); const mod = await import('./rob_deep.js?crew=1');
    const sc = new THREE.Scene(), rt = new THREE.Group(), none = () => ({ position: { set() {} } }), before = new Set(root.children);
    mod.default({ ...L, THREE, TEAM, getScene: () => sc, getRoot: () => rt, useCamera: none, mark: none, pointLight: none, group: (x = 0, y = 0, z = 0, ry = 0, p) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; (p || rt).add(g); return g; } });
    history.replaceState(null, '', keep); for (const o of [...root.children]) if (!before.has(o)) rt.add(o);
    rt.updateMatrixWorld(true); const by = new Map(); rt.traverse((o) => { if (!o.isMesh || !o.visible || o.userData.decal && !o.material.map) return; let g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, q = new THREE.BufferGeometry(); for (const [k, s, d] of [['position', 3], ['normal', 3], ['uv', 2, 0], ['color', 3, 1]]) q.setAttribute(k, g.attributes[k] || new THREE.BufferAttribute(new Float32Array(n * s).fill(d), s)); for (const k of ['uv', 'color', 'normal', 'position']) if (q.attributes[k].itemSize !== (k === 'uv' ? 2 : 3)) return; const m = o.material; if (!by.has(m)) by.set(m, []); by.get(m).push(q); });
    const out = new THREE.Group(); for (const [m, gs] of by) { const o = new THREE.Mesh(mergeGeometries(gs), m); o.castShadow = !m.transparent; o.receiveShadow = true; if (m.transparent) o.userData.decal = true; out.add(o);
      if (m.userData.glow) { const c = new THREE.Color(m.userData.glow).multiplyScalar(0.45); m.userData.glow = '#' + c.getHexString(); m.emissiveIntensity *= 0.62; } if (DRIFT) { delete m.userData.glow; if (m.emissiveIntensity) m.emissiveIntensity = 0; } if (m.envMapIntensity !== undefined) m.envMapIntensity = min(m.envMapIntensity, 0.4); }
    return out; })() : null;
  // a robot at p, nose along +x turned by ry, sized so that it is `len` long over the gun (its middle at p, its tracks on p's height)
  const robot = (i, p, ry, len) => { if (!BERTHS[i]) return; const g = crew.clone(); g.position.set(...p); g.rotation.y = ry; g.scale.setScalar(len / 9.7); PAR.add(g); };

  // =============================================================================================== a: the Whaleback
  function whaleback() {
    const xs = 3.05, B = { x1: 2.5, rf: 3.6, x2: 1.2, rb: 5.9, w: 2.68, h: 1.85, b: 1.7, p: 2.55, pb: 1.7 };
    const HP = 1.13, H0 = 1.62, body = (x, y, z) => smin(supTube(x, y, z, B), cone(x, y, z, [-2.2, 0.1, 0], [-5.7, 0.25, 0], 1.25, 0.42), 1.0);
    const tongue = (x) => lerp(0.98, 0.6, sst(xs, 6.2, x)), DZ = 1.42, DY = 0.12;
    const flukeY = (a) => 0.2 + 0.05 * a * a;
    const whole = (x, y, z) => { const a = abs(z), b0 = body(x, y, z); let d = b0;
      if (y > 0.4 && b0 < 1.2) { // the raised back, and a boss under every hatch
        d = smin(d, max(b0 - 0.13, a - lerp(0.92, 0.66, sst(1, -5, x)), x - xs + 0.12, -x - 4.95), 0.14);
        const hx = H0 - clamp(Math.round((H0 - x) / HP), 0, 5) * HP, r = hypot(x - hx, z); d = smin(d, max(b0 - 0.27, r - 0.57), 0.09); d = smax(d, -max(r - 0.43, -(b0 + 0.62)), 0.03);
        d = smin(d, max(b0 - 0.2, a - tongue(x), xs - 0.35 - x, 0.55 - y), 0.1); }                                                        // the fixed brow over the jaws
      d = smin(d, fin(x, a - 0.2, y - flukeY(a), -3.95, -5.75, -5.3, -6.45, 3.25, 0.15, 0.07, 0.05), 0.3);                                   // tail flukes
      d = smin(d, hullTube(x, y - DY, a - DZ, { x1: -4.95, rf: 1.15, x2: -5.7, rb: 0.08, w: 0.86, h: 0.86 }), 0.28); d = smax(d, -cylX(x, y - DY, a - DZ, -8, -4.95, 0.72, 0.02), 0.05);      // the screws' shrouds
      d = smin(d, fin(x, a - 2.2, y + 0.55 + 0.36 * (a - 2.2), 2.4, 0.15, 0.85, -0.55, 2.15, 0.2, 0.09, 0.05), 0.35);                           // flippers
      d = smin(d, fin(x, y - 0.5, z, -4.55, -5.35, -5.45, -5.85, 1.6, 0.12, 0.07, 0.05), 0.2);                                                  // a small dorsal fin
      return d; };
    const jawAt = (x, y, a) => max(xs - x, -max(a - tongue(x) - 0.03, 0.5 - y));                                                             // what belongs to the jaws
    F = whole;
    const hold = (x, y, z) => rbox(x - 1.2, y + 0.1, z, 3.4, 1.2, 1.72, 0.3);
    const main = (x, y, z) => { let d = whole(x, y, z); if (x > xs - 0.4) d = smax(d, -(jawAt(x, y, abs(z)) - 0.035), 0.03); if (x > -2.6) d = smax(d, -hold(x, y, z), 0.05); return d; };
    const jaw = (x, y, z) => smax(smax(smax(whole(x, y, z), jawAt(x, y, abs(z)), 0.04), 0.02 - z, 0.03), -(body(x, y, z) + 0.3), 0.04);
    const topS = sheet(15, 15, PPU, (D) => { const fr = [-4.7, -3.45, -2.1, -0.75, 0.6, 1.95, xs];
      for (const s of [-1, 1]) { const y0 = s > 0 ? 0.95 : -1.75; tiles(D, -4.7, xs, y0, y0 + 0.8, 0.46, 0.27, 0.05);
        for (let i = 0; i < fr.length - 1; i++) { D.tint([[fr[i], s * 1.75], [fr[i + 1], s * 1.75], [fr[i + 1], s * 3.4], [fr[i], s * 3.4]], R(-0.14, 0.14)); }
        D.seam([[-5, s * 1.75], [xs, s * 1.75]], 0.026); D.seam([[-5, s * 0.95], [xs, s * 0.95]], 0.026); D.weld([[-5, s * 2.24], [xs, s * 2.24]]);
        for (const [x, n] of [[2.55, 6], [-0.05, 6], [-1.5, 5]]) { louvre(D, x, s * 2.02, n, 0.34); for (let i = 0; i < n; i++) if (rnd() < 0.8) D.streak(x - i * 0.13, s * 2.2, R(-0.05, 0.05), s * R(0.2, 0.8), 0.06, rnd() < 0.5 ? '70,34,14' : '215,226,220'); }
        D.panel(1.25, s * 2.02, 0.7, 0.4, 0.05, 0.1, 1); D.panel(-2.85, s * 1.98, 0.8, 0.4, 0.05, -0.16, 1);
        for (let x = 2.6; x > -4.6; x -= 0.42) D.slot(x, s * 0.84, 0.24, 0.06);                                                              // limber holes along the raised back
        // the jaws: long plates that follow the bow round, the throat's grooves beginning at their edge
        for (const k of [0.42, 0.68, 0.9]) { const p = []; for (let x = xs; x <= 6.2; x += 0.2) p.push([x, s * k * 2.7 * pow(max(0, 1 - pow((x - 2.2) / 3.95, 2.3)), 1 / 2.3)]); D.seam(p, k === 0.68 ? 0.03 : 0.022); }
        D.seam([[4.25, s * 0.9], [4.25, s * 2.7]], 0.022); D.weld([[4.31, s * 0.9], [4.31, s * 2.7]]); D.panel(3.62, s * 1.5, 0.62, 0.5, 0.05, -0.14, 1);
        for (const c of [0.3, 0.62]) { D.seam([[lerp(-4.05, -5.5, 0.4 + c * 0.3), s * 0.9], [lerp(-5.1, -6, 0.4 + c * 0.3), s * 2.9]], 0.02); } for (const z of [2.2, 2.62]) D.seam([[-4.4, s * z], [-6.2, s * z]], 0.02);
        for (let i = 0; i < 30; i++) D.streak(R(-4.5, 5.5), s * R(1.1, 2.4), R(-0.1, 0.1), s * R(0.2, 0.9), R(0.02, 0.09), rnd() < 0.45 ? '80,38,16' : '215,226,220', R(0.15, 0.45)); }
      for (const x of fr) { const e = x > -0.5 && x < 2.5 ? 2.62 : 3.4; D.seam([[x, -e], [x, e]], 0.028); D.weld([[x + 0.06, -e], [x + 0.06, e]], 0.035); }
      for (let i = 0; i < 6; i++) { const x = H0 - i * HP; for (let k = 0; k < 12; k++) { const a = k * PI / 6 + 0.26; D.bolt(x + cos(a) * 0.5, sin(a) * 0.5, 0.02); } if (i < 5) D.panel(x - HP / 2, 0, 0.16, 1.1, 0.03, -0.3, 0); }
      D.tint([[xs, -0.75], [5.2, -0.62], [5.2, 0.62], [xs, 0.75]], -0.25); D.tint([[-4.7, -0.78], [xs, -0.78], [xs, 0.78], [-4.7, 0.78]], -0.34); for (const x of [3.5, 4.0, 4.5]) D.slot(x, 0, 0.09, 0.62); });
    const sideS = sheet(15, 6, PPU, (D) => { tiles(D, -4.7, xs, 0.1, 1.9, 0.46, 0.27, 0.04); for (const x of [-4.7, -3.45, -2.1, -0.75, 0.6, 1.95, xs]) { D.seam([[x, -3], [x, 3]], 0.028); D.weld([[x + 0.06, -3], [x + 0.06, 3]], 0.035); }
      D.seam([[-5, 0.1], [xs, 0.1]], 0.026); D.weld([[-5, -0.6], [xs, -0.6]]); for (const [x, n] of [[2.6, 6], [-0.05, 7]]) louvre(D, x, 0.62, n, 0.4); D.panel(1.28, -0.2, 0.9, 0.5, 0.05, -0.12, 1); D.panel(-1.4, -0.25, 1.05, 0.5, 0.05, 0.1, 1);
      // the throat: grooves along the jaws
      for (let y = 0.35; y > -1.8; y -= 0.235) { D.seam([[xs + 0.25, y], [6.1, y * 0.9]], 0.055, false, 0.8); } D.seam([[4.3, 0.5], [4.3, 1.8]], 0.022); for (let x = 3.3; x < 6; x += 0.42) D.bolt(x, 0.52, 0.024);
      for (let i = 0; i < 46; i++) D.streak(R(-5, 6), R(-0.5, 1.4), R(-0.06, 0.06), -R(0.3, 1.2), R(0.02, 0.09), rnd() < 0.45 ? '80,38,16' : '215,226,220', R(0.15, 0.5)); }, true);
    const paint = (o = {}) => smart({ top: '#58646c', low: '#87432f', line: '#c9c6b0', boot: -0.62, top2: topS, side2: sideS, wear: 0.7, chalk: 0.36, foul: 0.3, rust: 0.3, silt: 0.42, chip: 0.4, seed: 14, rough: 0.62, metal: 0.08, ...o });
    hullOf(main, paint(), [-6.8, -2.2, -4.6], [6.6, 2.7, 4.6]);
    // the jaws, each on two goosenecks: they swing out and forward clear of the ramp
    const HZ = 2.62; for (const s of [-1, 1]) part([xs, 0, s * (HZ + 0.6 * RAMP)], [0, -s * RAMP * 1.12, 0], () => part([-xs, 0, -s * HZ], [0, 0, 0], () => {
      hullOf((x, y, z) => jaw(x, y, s > 0 ? z : -z), paint({ side: THREE.DoubleSide, top: '#7d8785', chip: 0.55 }), [xs - 0.2, -2.2, s > 0 ? -0.2 : -3.1], [6.6, 2.3, s > 0 ? 3.1 : 0.2]);
      // the jaw's edge, painted to be seen: along the hinge line and up beside the brow; hinge barrels with their straps
      { const q = []; for (let i = 0; i <= 22; i++) { const a = lerp(0.42, 2.75, i / 22), p = ray([xs + 0.17, cos(a) * 5, s * sin(a) * 5], [0, -cos(a), -s * sin(a)], 6); q.push(up(p, nrm(p), 0.0)); } tube(q, 0.055, mt.ochre); }
      { const q = []; for (let i = 0; i <= 14; i++) { const x = lerp(xs + 0.2, 5.75, i / 14), p = top(x, s * (tongue(x) + 0.17)); q.push(up(p, nrm(p), 0.0)); } tube(q, 0.045, mt.ochre); }
      for (const y of [0.78, -0.1, -0.95]) { const q = ray([xs + 0.5, y, s * 5], [0, 0, -s], 6); cyl(0.15, 0.36, mt.steel, [xs, y - 0.18, s * 2.72]); box(0.86, 0.22, 0.13, mt.gun, [xs + 0.42, y, q[2] + s * 0.02], null, null, 0.05); for (const e of [0.35, 0.7]) cyl(0.045, 0.05, mt.steel, [xs + e, y, q[2] + s * 0.07 - (s > 0 ? 0 : 0.05)], [0, 0, 1], 10); } }));
    for (const s of [-1, 1]) for (const y of [0.78, -0.1, -0.95]) { box(0.7, 0.24, 0.16, mt.gun, [xs - 0.38, y, s * 2.66], null, null, 0.05); if (RAMP > 0.05) tube([[xs - 0.45, y, s * 2.6], [xs - 0.12, y, s * (2.74 + 0.36 * RAMP)], [xs + 0.02, y, s * (2.74 + 0.6 * RAMP)]], 0.14, mt.steel); }
    // six hatches: a steel coaming with dogs, a well of warm light, a robot's head and shoulders in it, a barred glass
    const warm = '#ffc98a';
    for (let i = 0; i < 6; i++) { const x = H0 - i * HP, p = ray([x, 4, 0.5], [0, -1, 0]), n0 = nrm([x, p[1], 0.5]), n = [n0[0], n0[1], 0], l = hypot(...n), N = n.map((v) => v / l), c = [x, 0, 0]; c[1] = p[1] - 0.02; const lit = BERTHS[i] && !DRIFT, X = [N[1], -N[0], 0];
      const at = (a, r, h) => [c[0] + X[0] * cos(a) * r + N[0] * h, c[1] + X[1] * cos(a) * r + N[1] * h, sin(a) * r];
      lathe([[-0.12, 0.4], [0.03, 0.41], [0.07, 0.45], [0.07, 0.53], [0.03, 0.57], [-0.04, 0.58]], mt.steel, c, N, 48);
      { const t = L.canvasTex(256, (g, q) => { const k = q / 2, gr = g.createRadialGradient(k, k, 0, k, k, k); gr.addColorStop(0, '#7a5832'); gr.addColorStop(0.55, '#a87a48'); gr.addColorStop(0.85, '#e6b87a'); gr.addColorStop(1, '#ffe2b4'); g.fillStyle = gr; g.fillRect(0, 0, q, q); if (!BERTHS[i]) { g.fillStyle = '#2a1c10'; for (const o of [0.3, 0.6]) g.fillRect(q * 0.2, q * (o + 0.02), q * 0.6, q * 0.06); g.fillRect(q * 0.72, q * 0.3, q * 0.05, q * 0.4); } }); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        const m = new THREE.MeshStandardMaterial({ color: '#0a0806', emissive: '#ffffff', emissiveMap: t, emissiveIntensity: DRIFT ? 0 : lit ? 0.9 : 0.16, roughness: 0.8 }); if (DRIFT) m.color.set('#3a4144'); m.envMapIntensity = 0; if (lit) m.userData.glow = '#4a3826'; const d = new THREE.CircleGeometry(0.44, 48); d.rotateX(-PI / 2); d.applyMatrix4(M4(up(c, N, -0.46), N, X)); add(d, m, false);
        part(up(c, N, HERO ? -0.2 : -0.33), [0, 0, atan2(X[1], X[0])], () => robot(i, [-0.02, 0, 0], 0, 0.8)); if (!DRIFT) { const g = new THREE.TorusGeometry(0.405, 0.028, 10, 56); g.rotateX(PI / 2); g.applyMatrix4(M4(up(c, N, -0.03), N, X)); add(g, lit ? emit(warm, HERO ? 2.6 : 2.2, '#a87c4e') : emit(warm, 0.42, '#1c140c'), false); if (lit) { light(...up(c, N, -0.02), warm, HERO ? 0.9 : 0.8, 1.1); light(...up(c, N, 0.5), warm, 0.4, 1.8); } } }
      const gl = new THREE.MeshPhysicalMaterial({ color: '#0b1d22', roughness: 0.05, transparent: true, opacity: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false }); gl.envMapIntensity = 1.1; lathe([[0.02, 0.42], [0.09, 0.34], [0.14, 0.2], [0.155, 0]], gl, c, N, 40).castShadow = false;
      for (let k = 0; k < 6; k++) { const a = k * PI / 3 + PI / 6; box(0.13, 0.07, 0.09, mt.gun, at(a, 0.52, 0.09), N, [X[0] * cos(a), X[1] * cos(a), sin(a)], 0.02); } box(0.1, 0.1, 0.24, mt.gun, at(PI, 0.6, 0.02), N, X, 0.03); }
    // the ramp: two plates folded up inside the jaws, laid out flat before them
    const G0 = -1.86; part([xs + 0.15, -1.18, 0], [0, 0, lerp(1.45, -0.165, sst(0.25, 1, RAMP))], () => { part([1.0, 0, 0], [0, 0, 0], () => { rampPlate(2.0, 3.0, 0.12); guide(2.0, 3.0, 0.1, 5); }); part([2.0, 0, 0], [0, 0, lerp(3.0, 0, sst(0.4, 1, RAMP))], () => part([0.98, 0, 0], [0, 0, 0], () => { rampPlate(1.96, 3.0, 0.1, { lip: true }); guide(1.96, 3.0, 0.09, 5); })); });
    if (RAMP > 0.3) { for (const [x, k] of [[2.2, 2.2], [4.0, 3.2], [5.6, 1.6]]) light(x, -0.2, 0, '#ffd9a4', k * RAMP, 3.6); for (const s of [-1, 1]) box(1.6, 0.06, 0.14, DRIFT ? mt.black : emit('#ffe2b4', 2.6, '#c9a878'), [2.2, 1.02, s * 0.8]).castShadow = false; }
    L.mark('ramp0', 7.2, -1.8, 0, G);
    // the lamp under the brow's lip, a cage round it
    lathe([[-0.75, 0.5], [-0.4, 0.62], [-0.02, 0.6], [0.1, 0.52]], mt.gun, [5.95, 0.86, 0], lampDir2(), 40); lamp([6.02, 0.85, 0], 0.46, lampDir2());
    for (const s of [-1, 1]) {
      const P = []; for (let x = 2.75; x > -4.0; x -= 0.45) P.push(top(x, s * lerp(1.36, 0.84, sst(1.5, -4, x)))); strip(P, 0.05, 0.45);
      strip([0.35, 0.8, 1.25, 1.7, 2.15].map((q) => top(lerp(-5.3, -5.85, q / 2.6) + 0.02, s * (q + 0.62))).filter((q) => q[1] > -0.5).slice(2), 0.04, 0.35);
      { const q = ray([2.55, 0.35, s * 5], [0, 0, -s], 6), n = nrm(q); lathe([[-0.1, 0.3], [0.05, 0.31], [0.1, 0.26], [0.1, 0.2]], mt.steel, q, n, 32); lathe([[0.02, 0.22], [0.1, 0.18], [0.16, 0.1], [0.18, 0]], mt.glassy, q, n, 32); ringT(0.255, 0.022, mt.ring, up(q, n, 0.1), n, false); }   // the eye: a sonar window at the corner of the mouth
      strip([0.7, 1.05, 1.4, 1.7].map((u) => top(lerp(1.62, -0.2, u / 2.15) + 0.12, s * (2.2 + u))), 0.035, 0.25);
      ringT(0.88, 0.03, mt.ring, [-5.5, DY, s * DZ], [1, 0, 0], false); lathe([[-5.8, 0.73], [-5.8, 0.8], [-5.74, 0.86], [-5.6, 0.88], [-5.58, 0.8]], mt.steel, [0, DY, s * DZ], 'x', 56); ringT(0.74, 0.024, mt.ring, [-5.81, DY, s * DZ], [1, 0, 0], false);
      for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5 + 0.3; box(0.4, 0.05, 0.6, mt.gun, [-5.3, DY + cos(a) * 0.44, s * DZ + sin(a) * 0.44], [0, -sin(a), cos(a)], [1, 0, 0]); } lathe([[-5.6, 0.17], [-5.0, 0.2], [-4.9, 0]], mt.gun, [0, DY, s * DZ]);
      propeller(-6.02, DY, s * DZ, 0.72, { dir: s, n: 6 }); light(-6.3, 0.5, s * DZ, TEAM, 0.7, 2.4);
      for (const x of [-0.9, -1.7, -2.5]) { const q = ray([x, -0.75, s * 5], [0, 0, -s], 6), n = nrm(q); box(0.34, 0.12, 0.09, mt.zinc, up(q, n, 0.03), [0, 1, 0], [1, 0, 0], 0.035); } anode(-4.9, s * 2.3, 0.2); anode(-1.0, s * 1.55); anode(2.2, s * 1.62);
      const pr = []; for (let x = 0.9; x > -4.2; x -= 0.85) pr.push(top(x, s * 0.74)); rail(pr, 0.14); for (const x of [2.72, -4.45]) { const q = top(x, s * 0.5); cyl(0.05, 0.14, mt.steel, up(q, nrm(q), -0.02)); cyl(0.05, 0.14, mt.steel, up([q[0] - 0.16, q[1], q[2]], nrm(q), -0.02)); }
    }
    hatch(2.62, 0, 0.24);
    floodOn([5, 1.95, 0], [-1, 0, 0], [0.7, -0.7, 0]); light(3.6, 2.7, 0, '#bfe6f5', 1.5, 3.2); light(-4.4, 1.9, 0, TEAM, 0.4, 2.4);
  }

  // =============================================================================================== b: the Ribcage
  function ribcage() {
    const K = { x1: 2.6, rf: 2.2, x2: -2.6, rb: 3.5, w: 0.98, h: 1.05, b: 1.12, p: 2.5 }, HD = { x1: 4.6, rf: 1.7, x2: 3.7, rb: 1.7, w: 1.82, h: 1.25, b: 1.2, p: 3.4 };
    const BP = 2.1, BX = [1.45, 1.45 - BP, 1.45 - 2 * BP], RX = [2.55, 0.42, -1.68, -3.78];
    const RP = []; for (let i = 0; i <= 9; i++) { const t = i / 9; RP.push([-0.95 * pow(t, 1.8), 0.72 + 0.98 * sin(PI * min(1, 0.12 + t * 0.80)) - 0.95 * pow(t, 3) , 0.55 + 3.45 * pow(t, 0.92)]); }
    const rw = (t) => lerp(0.30, 0.11, pow(t, 1.3)), rh = (t) => lerp(0.17, 0.08, t);                                                       // a rib is a flat blade: its half width and half depth
    const rib = (x, y, z, rx) => { let d = 9; for (let i = 0; i < 9; i++) { const A = RP[i], B = RP[i + 1], bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], px = x - rx - A[0], py = y - A[1], pz = z - A[2], t = clamp((py * by + pz * bz) / (by * by + bz * bz), i ? 0 : -0.6, 1), q = (i + t) / 9;
      const e = 0.05, u = abs(px - bx * t) * 0.97 - rw(q) + e, v = hypot(py - by * t, pz - bz * t) - rh(q) + e; d = min(d, min(max(u, v), 0) + hypot(max(u, 0), max(v, 0)) - e); } return d; };
    F = (x, y, z) => { const a = abs(z); let d = smin(supTube(x, y, z, K), supTube(x, y, z, HD), 0.5);
      d = smax(d, (x - 5.75) * 0.56 + (y - 0.35) * 0.83, 0.07); d = smax(d, (x - 5.7) * 0.62 + (a - 1.0) * 0.785, 0.07); d = smax(d, (x - 5.9) * 0.55 - (y + 0.45) * 0.835, 0.07);                                                                             // the brow's slope
      d = smin(d, rbox(x + 0.45, y - 1.0, z, 3.55, 0.3, 0.6, 0.12), 0.14);                                                                 // the back
      { let q = 9; for (const rx of RX) if (x < rx + 0.6 && x > rx - 1.7) q = min(q, rib(x, y, a, rx)); if (q < 8) d = smin(d, q, 0.24); }
      d = smin(d, max(rbox(x - 0.45, y + 0.72, a, 3.3, 0.16, 1.12, 0.08)), 0.1);                                                            // the sill the cradles hang from
      d = smin(d, fin(x, a - 0.2, y - 0.1, -4.35, -5.15, -5.35, -5.75, 1.9, 0.12, 0.07, 0.05), 0.2); d = smin(d, fin(x, abs(y) - 0.3, z, -4.2, -5.05, -5.35, -5.75, 1.55, 0.12, 0.07, 0.05), 0.2);
      d = smax(d, -(hypot(y + 0.1, z) - 0.5 + max(0, 5.75 - x) * 3), 0.06);                                                                 // the lamp's socket
      return d; };
    const topS = sheet(15, 15, PPU, (D) => { tiles(D, -5.6, 2.7, -1.2, 1.2, 0.4, 0.24, 0.05); for (const x of [...RX.map((v) => v - 0.05), -4.9]) { D.seam([[x, -1.2], [x, 1.2]], 0.026); }
      D.tint([[-3.85, -0.42], [3.2, -0.42], [3.2, 0.42], [-3.85, 0.42]], -0.4); D.seam([[-3.85, -0.42], [3.2, -0.42], [3.2, 0.42], [-3.85, 0.42]], 0.03, true); for (let x = 3.0; x > -3.7; x -= 0.44) if (abs(x - 0.8) > 0.5) D.panel(x, 0, 0.36, 0.66, 0.04, -0.12, 0);
      for (const s of [-1, 1]) { for (let x = 2.2; x > -3.9; x -= 0.42) D.slot(x, s * 0.52, 0.22, 0.05); for (const x of [2.1, 0.0, -2.1]) louvre(D, x, s * 0.78, 5, 0.24);
        D.panel(4.3, s * 1.15, 0.95, 0.6, 0.06, 0.12, 1); D.seam([[3.55, s * 0.5], [3.55, s * 1.9]], 0.026); D.seam([[5.1, s * 0.4], [5.1, s * 1.9]], 0.026); D.seam([[2.9, s * 0.62], [5.6, s * 0.62]], 0.024); louvre(D, 3.35, s * 1.0, 4, 0.42);
        for (let i = 0; i < 20; i++) D.streak(R(-5, 5.5), s * R(0.4, 1.4), R(-0.1, 0.1), s * R(0.2, 0.6), R(0.02, 0.07), rnd() < 0.5 ? '80,38,16' : '215,226,220', R(0.15, 0.45)); } });
    const sideS = sheet(15, 6, PPU, (D) => { tiles(D, -5.6, 2.7, -1.4, 1.4, 0.4, 0.24, 0.05); for (const x of [3.55, 5.1]) D.seam([[x, -2], [x, 2]], 0.026); D.panel(4.3, 0.1, 1.2, 0.9, 0.06, 0.08, 1); D.seam([[2.7, -0.5], [6, -0.5]], 0.026); louvre(D, 3.35, 0.2, 4, 0.5);
      for (let i = 0; i < 40; i++) D.streak(R(-5, 6), R(-0.5, 1.2), R(-0.05, 0.05), -R(0.2, 0.8), R(0.02, 0.08), rnd() < 0.5 ? '80,38,16' : '215,226,220', R(0.15, 0.45)); }, true);
    // one skin, two paints: dark rubber-tiled keel, pale steel ribs with their lightening holes
    const boneT = sheet(15, 15, PPU, (D) => { for (const s of [-1, 1]) for (const rx of RX) { const at = (q) => { const f = q * 9, i = min(8, Math.floor(f)), t = f - i; return [rx + lerp(RP[i][0], RP[i + 1][0], t), s * lerp(RP[i][2], RP[i + 1][2], t)]; };
        for (const o of [-1, 1]) { const p = []; for (let q = 0.14; q <= 0.97; q += 0.05) { const w = at(q); p.push([w[0] + o * rw(q) * 0.72, w[1]]); } D.seam(p, 0.018); }
        for (let i = 0; i < 9; i++) { const q = 0.24 + i * 0.075, w = at(q), v = at(q + 0.02); D.slot(w[0], w[1], 0.19 * (1 - q * 0.45), rw(q) * 0.72, atan2(v[1] - w[1], v[0] - w[0])); if (rnd() < 0.7) D.streak(w[0], w[1], R(-0.3, 0.3), s * R(0.1, 0.4), 0.07, '92,44,18', 0.55); }
        for (const q of [0.17, 0.92]) { const w = at(q); D.bolt(w[0] - rw(q) * 0.4, w[1], 0.03); D.bolt(w[0] + rw(q) * 0.4, w[1], 0.03); } } });
    const boneS = sheet(15, 6, PPU, (D) => { for (let i = 0; i < 70; i++) D.streak(R(-6, 4), R(-1, 2), R(-0.1, 0.1), -R(0.2, 0.8), R(0.02, 0.08), rnd() < 0.7 ? '92,44,18' : '40,50,54', R(0.2, 0.5)); }, true);
    { const o = hullOf(F, smart({ top: '#525d66', low: '#87432f', line: '#c9c6b0', boot: -0.42, top2: topS, side2: sideS, wear: 0.65, chalk: 0.3, foul: 0.32, rust: 0.3, silt: 0.36, chip: 0.45, seed: 21, rough: 0.62, metal: 0.08 }), [-6.3, -2.2, -4.5], [6.6, 2.2, 4.5]);
      const g = o.geometry, I = g.index.array, P = g.attributes.position, A = [], B = []; for (let t = 0; t < I.length; t += 3) { const z = (abs(P.getZ(I[t])) + abs(P.getZ(I[t + 1])) + abs(P.getZ(I[t + 2]))) / 3, x = P.getX(I[t]), y = P.getY(I[t]); (((z - 1.333) * 0.913 + (y - 1.46) * 0.407 > 0 && y > -0.42 && min(...RX.map((r) => rib(x, y, z, r))) < 0.06) ? B : A).push(I[t], I[t + 1], I[t + 2]); }
      const g2 = g.clone(); g.setIndex(A); g2.setIndex(B); add(g2, smart({ top: '#a4aaa2', top2: boneT, side2: boneS, wear: 0.5, chalk: 0.15, foul: 0.34, rust: 0.6, silt: 0.2, chip: 0.75, seed: 23, rough: 0.6, metal: 0.12 })); }
    const onRib = (rx, s, q, h = 0) => { const f = q * 9, i = min(8, Math.floor(f)), t = f - i, A = RP[i], B = RP[i + 1], l = hypot(B[1] - A[1], B[2] - A[2]), n = [0, (B[2] - A[2]) / l, -s * (B[1] - A[1]) / l], p = [rx + lerp(A[0], B[0], t), lerp(A[1], B[1], t), s * lerp(A[2], B[2], t)]; return [up(p, n, rh(q) + h), n]; };
    // the cradles: a grated tray hinged at the keel, hooks over its robot's tracks, a hazard-striped flap that folds out at its foot
    const orange = smart({ top: '#d96a1c', metal: 0.05, rough: 0.55, wear: 0.5, chalk: 0.2, foul: 0.2, rust: 0.2, silt: 0, seed: 6 }), CL = 2.72, CW = 1.62, RL = 2.62;
    const swing = sst(0, 1, RAMP);
    for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const xb = BX[i] - 0.36; // (the ribs lean aft as they go out: so do the bays)
      part([xb, -0.62, s * 1.02], [0, -s * PI / 2, 0], () => part([0, 0, 0], [0, 0, -swing * 0.30], () => { // local x now points out from the keel
        part([CL / 2 + 0.05, 0, 0], [0, 0, 0], () => { rampPlate(CL, CW, 0.11); });
        for (const q of [0.35, 1.5, 2.55]) box(0.12, 0.2, CW + 0.1, mt.gun, [q, -0.12, 0], null, null, 0.03); cyl(0.09, CW + 0.2, mt.steel, [0, 0, -CW / 2 - 0.1], [0, 0, 1]);
        part([CL + 0.05, 0, 0], [0, 0, lerp(-3.02, -0.06, swing)], () => part([0.54, 0, 0], [0, 0, 0], () => { rampPlate(1.08, CW, 0.09, { band: true }); }));
        const k = i * 2 + (s > 0 ? 0 : 1); robot(k, [CL / 2 + 0.02 + swing * 0.62, 0.05, 0], 0, RL);
        for (const w of [-1, 1]) for (const q of [0.5, 2.1]) part([q, 0.02, w * (CW / 2 + 0.02)], [w * swing * 1.1, 0, 0], () => { box(0.16, 0.62, 0.09, orange, [0, 0.28, 0], null, null, 0.03); box(0.16, 0.09, 0.26, orange, [0, 0.58, -w * 0.1], null, null, 0.03); box(0.12, 0.06, 0.16, mt.rubber, [0, 0.51, -w * 0.12], null, null, 0.02); });
        if (RAMP > 0.02) for (const w of [-1, 1]) for (let k = 0; k < 4; k++) box(0.26, 0.05, 0.05, mt.strip, [0.5 + k * 0.6, 0.0, w * (CW / 2 + 0.08)], null, null, 0.015).castShadow = false;
        if (BERTHS[k]) light(CL + 0.55, 0.45, 0, '#fff0d0', 0.8 + swing, 2.4); light(1.3, 1.15, 0, TEAM, 0.3, 1.9);
      })); L.mark('ramp' + (i * 2 + (s > 0 ? 0 : 1)), xb, -1.5, s * 4.6, G); }
    // the helmet: a slit of dark glass with the machines' own light behind it, the lamp in its cage below
    for (const [y0, y1, w, m, h] of [[0.36, 0.72, 1.28, mt.gun, 0.03], [0.42, 0.66, 1.2, mt.glassy, 0.055]]) { const g = new THREE.PlaneGeometry(1, 1, 40, 6), P = g.attributes.position; let k = 0; for (let j = 0; j <= 6; j++) for (let i = 0; i <= 40; i++) { const z = lerp(w, -w, i / 40), q = ray([8, lerp(y1, y0, j / 6), z], [-1, 0, 0], 8), e = i === 0 || i === 40 || j === 0 || j === 6; P.setXYZ(k++, ...up(q, nrm(q), e ? -0.05 : h)); } g.computeVertexNormals(); m.side = THREE.DoubleSide; add(g, m); }
    { const l = []; for (let i = 0; i <= 14; i++) { const q = ray([8, 0.54, lerp(-1.0, 1.0, i / 14)], [-1, 0, 0], 8); l.push(up(q, nrm(q), 0.075)); } tube(l, 0.032, mt.strip, false); }
    lathe([[-0.5, 0.56], [-0.1, 0.6], [0.04, 0.54]], mt.gun, [6.0, -0.1, 0], lampDir2(), 40); lamp([6.02, -0.1, 0], 0.44, lampDir2());
    // the tail: two screws on one shaft, turning against each other
    lathe([[-5.5, 0.5], [-5.62, 0.42], [-6.0, 0.32]].reverse(), mt.gun, [0, 0, 0], 'x', 40); propeller(-5.78, 0, 0, 1.12, { n: 6 }); propeller(-6.2, 0, 0, 1.0, { n: 7, dir: -1, wash: 0.5 }); ringT(0.47, 0.03, mt.ring, [-5.5, 0, 0], [1, 0, 0], false);
    light(-6.6, 0.7, 0.8, TEAM, 0.7, 2.6); light(-6.6, 0.7, -0.8, TEAM, 0.7, 2.6);
    for (const s of [-1, 1]) {
      const P = []; for (let x = 2.9; x > -3.9; x -= 0.45) P.push([x, 1.3, s * 0.47]); strip(P, 0.05, 0.42);
      for (const rx of RX) { const c = [0, 0.12, 0.22, 0.3].map((k) => onRib(rx, s, 0.62 + k)[0]); tube(c, 0.055, mt.rubber); tube([0, 0.12, 0.22, 0.3].map((k) => onRib(rx, s, 0.62 + k, 0.045)[0]), 0.032, mt.strip, false);
        for (const q of [0.2]) { const [p, n] = onRib(rx, s, q, -0.12); box(0.72, 0.42, 0.2, mt.gun, p, n, [1, 0, 0], 0.05); for (const e of [-0.27, 0.27]) cyl(0.05, 0.06, mt.steel, up([p[0] + e, p[1], p[2]], n, 0.2), n, 10); }
        // the ram that works the cradle
        { const [p, n] = onRib(rx, s, 0.44, -0.3); tube([[rx - 0.12, 0.35, s * 1.0], up(p, n, -0.02)], 0.085, mt.gun); tube([up(p, n, -0.02), onRib(rx, s, 0.6, -0.26)[0]], 0.045, mt.steel); } }
      strip([-5.0, -5.2, -5.4, -5.58].map((x) => top(x, s * 1.78)).filter((q) => q[1] > -0.4), 0.035, 0.3);
      for (const x of [4.9, 4.2]) { const q = ray([x, -0.75, s * 4], [0, 0, -s], 6), n = nrm(q); box(0.34, 0.12, 0.09, mt.zinc, up(q, n, 0.03), [0, 1, 0], [1, 0, 0], 0.035); }
      tube([1.9, 1.0, 0.0, -1.0, -2.0, -3.0].map((x) => { const q = top(x, s * 0.9); return up(q, nrm(q), 0.05); }), 0.055, mt.rubber);
    }
    hatch(4.05, 0, 0.36); hatch(0.8, 0, 0.24, false); mastSet(2.55, 1.25, 0, 0.5);
    floodOn([5, 1.35, 0], [-1, 0, 0], [0.7, -0.7, 0]); light(4.9, 2.1, 0, '#bfe6f5', 1.5, 3.2); light(0, 2.1, 0, '#bfe6f5', 0.8, 3.0);
  }

  // =============================================================================================== c: the Sledge
  function sledge() {
    const BXS = [2.02, -0.3, -2.62], BZ = 1.0, SK = 3.0, TX = [3.35, -3.85], TZ = 3.86, TY = -0.05;
    const slab = (x, y, z, k = 0.1) => { const a = abs(z); let d = smax(y - 0.86, -0.9 - y, k); d = smax(d, (a - 2.68) * 0.9 + (y + 0.12) * 0.436, k); d = smax(d, (a - 2.68) * 0.9 - (y + 0.12) * 0.436, k);
      d = smax(d, (x - 5.55) * 0.484 + (y + 0.2) * 0.875, k); d = smax(d, (x - 5.55) * 0.60 - (y + 0.2) * 0.80, k); d = smax(d, (x - 5.55) * 0.60 + (a - 1.15) * 0.80, k); d = smax(d, -(x + 5.1) * 0.863 + (y + 0.9) * 0.507, k); return d; };
    const skP = [[-5.5, -1.72], [4.0, -1.72], [4.9, -1.58], [5.6, -1.2], [6.1, -0.66], [6.32, -0.02]];
    const wells = (x, y, a) => { let d = 9; const xb = BXS[clamp(Math.round((2.02 - x) / 2.32), 0, 2)]; d = rbox(x - xb, y - 1.2, a - BZ, 0.99, 0.98, 0.76, 0.14); return min(d, rbox(x + 2.0, y - 0.48, a - BZ, 5.0, 0.26, 0.72, 0.1)); };
    F = (x, y, z) => { const a = abs(z), s0 = slab(x, y, z); let d = s0;
      if (s0 < 0.9) { // raised armour: plates along the sloped sides, on the glacis and the cheeks, a coaming round every berth
        const u = (x + 3.6) / 1.24, f = abs(u - Math.round(u)) * 1.24, sd = max(s0 - 0.075, f - 0.565, -(a - 2.28), abs(x + 0.5) - 3.75, y - 0.62, -0.72 - y); d = smin(d, sd, 0.02);
        d = smin(d, max(y - 1.02, rbox(x + 0.3, 0, a, 3.46, 9, 1.88, 0.2), 0.6 - y), 0.05); }
      d = smax(d, -wells(x, y, a), 0.05);
      let q = 9; for (let i = 0; i < 5; i++) { const A = skP[i], B = skP[i + 1], bx = B[0] - A[0], by = B[1] - A[1], t = clamp(((x - A[0]) * bx + (y - A[1]) * by) / (bx * bx + by * by), 0, 1); q = min(q, hypot(x - A[0] - bx * t, y - A[1] - by * t)); } { const e = 0.08, u = q - 0.2 + e, w = abs(a - SK) - 0.29 + e; d = smin(d, min(max(u, w), 0) + hypot(max(u, 0), max(w, 0)) - e, 0.05); }   // the skids
      for (const sx of [4.25, 1.5, -1.4, -4.4]) if (abs(x - sx) < 1) d = smin(d, cone((x - sx) * 0.8, y, a, [0, -0.45, 2.2], [0, -1.7, SK], 0.2, 0.17), 0.2);
      for (const tx of TX) if (abs(x - tx) < 1.4) d = smin(d, cone((x - tx) * 0.62, y * 1.3, a, [0, TY * 1.3, 2.3], [0, TY * 1.3, 3.0], 0.26, 0.2), 0.2);
      return d; };
    const topS = sheet(15, 15, PPU, (D) => { tiles(D, 3.35, 5.6, -2.7, 2.7, 0.42, 0.3, 0.05);
      for (const s of [-1, 1]) { D.tint([[-4.3, s * 1.86], [3.3, s * 1.86], [3.3, s * 2.4], [-4.3, s * 2.4]], -0.12); D.seam([[-4.4, s * 1.9], [3.3, s * 1.9]], 0.026); for (let k = 0; k <= 6; k++) { const x = -3.6 + 1.24 * (k - 0.5); D.seam([[x, s * 1.9], [x, s * 2.7]], 0.024); for (const e of [-0.1, 0.1]) { D.bolt(x + e, s * 2.08, 0.024); D.bolt(x + e, s * 2.3, 0.024); } }
        for (const x of [0.86, -1.46]) { D.panel(x, s * 1.0, 0.2, 1.5, 0.03, 0.12, 0); } louvre(D, 3.2, s * 1.6, 0, 0.3); D.panel(3.55, s * 1.75, 0.34, 0.62, 0.05, -0.14, 1); louvre(D, -4.0, s * 0.36, 3, 0.32); louvre(D, 3.35, s * 0.62, 3, 0.4, 0.12);
        for (let x = 5.2; x > -5.4; x -= 0.5) D.slot(x, s * SK, 0.2, 0.09); for (let i = 0; i < 40; i++) D.streak(R(-4.5, 5.2), s * R(0.3, 2.4), R(-0.3, 0.1), s * R(0.1, 0.7), R(0.02, 0.09), rnd() < 0.55 ? '80,38,16' : '215,226,220', R(0.15, 0.5)); }
      D.tint([[-3.7, -0.2], [3.1, -0.2], [3.1, 0.2], [-3.7, 0.2]], -0.4); for (let x = 2.95; x > -3.6; x -= 0.34) D.slot(x, 0, 0.18, 0.2); });
    const sideS = sheet(15, 6, PPU, (D) => { for (let k = 0; k <= 7; k++) { const x = -3.6 + 1.24 * (k - 0.5); D.seam([[x, -0.8], [x, 0.7]], 0.026); D.tint([[x, -0.8], [x + 1.24, -0.8], [x + 1.24, 0.7], [x, 0.7]], R(-0.16, 0.12)); for (const y of [-0.55, -0.1, 0.4]) for (const e of [0.12, 1.12]) D.bolt(x + e, y, 0.028); } D.seam([[-5, 0.68], [5, 0.68]], 0.024); D.seam([[-5, -0.12], [5, -0.12]], 0.02);
      for (let i = 0; i < 60; i++) D.streak(R(-5, 6), R(-1.0, 0.8), R(-0.05, 0.05), -R(0.2, 0.8), R(0.02, 0.09), rnd() < 0.55 ? '80,38,16' : '215,226,220', R(0.15, 0.5)); }, true);
    hullOf(F, smart({ top: '#5f6b72', low: '#87432f', line: '#c9c6b0', boot: -0.78, top2: topS, side2: sideS, wear: 0.85, chalk: 0.36, foul: 0.34, rust: 0.45, silt: 0.45, chip: 0.6, seed: 52, rough: 0.6, metal: 0.14 }), [-6.1, -2.1, -3.6], [6.8, 1.3, 3.6]);
    // the runners' bare steel shoes, following the curve
    for (const s of [-1, 1]) { const sh = new THREE.Shape(), o = skP.map(([x, y], i) => { const A = skP[max(0, i - 1)], B = skP[min(5, i + 1)], l = hypot(B[0] - A[0], B[1] - A[1]); return [x, y, (B[1] - A[1]) / l, -(B[0] - A[0]) / l]; }); o.forEach(([x, y, nx, ny], i) => (i ? sh.lineTo : sh.moveTo).call(sh, x + nx * 0.17, y + ny * 0.17)); [...o].reverse().forEach(([x, y, nx, ny]) => sh.lineTo(x + nx * 0.28, y + ny * 0.28)); sh.closePath();
      let g = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }); g.translate(0, 0, s * SK - 0.21); add(toCreasedNormals(g, 0.5), mt.steel); }
    // the robots, parked tail to the bow so that they drive straight out; two bars over each berth, a lamp in its wall
    let n = 0; for (const xb of [BXS[2], BXS[1], BXS[0]]) for (const s of [1, -1]) { robot(n, [xb - 0.05, 0.23, s * BZ], PI, 2.14);
      for (const q of [-0.36, 0.36]) tube([[xb - 1.06, 1.0, s * (BZ + q)], [xb - 0.7, 1.12, s * (BZ + q)], [xb + 0.7, 1.12, s * (BZ + q)], [xb + 1.06, 1.0, s * (BZ + q)]], 0.034, mt.steel);
      box(0.5, 0.07, 0.05, DRIFT ? mt.black : emit('#ffdca6', 1.8, '#7d6340'), [xb, 0.78, s * (BZ + 0.75)], null, null, 0.02).castShadow = false; light(xb, 0.95, s * (BZ + 0.4), '#ffd6a0', (BERTHS[n] ? 1.0 : 0.6) * (HERO ? 2.4 : 1), 1.8); n++; }
    // the stern wall that is the ramp
    const L1 = 2.02, th = lerp(PI - 1.05, 2 * PI - 3.02 - PI + PI - 0.0, 0); const ang = lerp(1.04, PI + 0.27, sst(0, 1, RAMP));
    if (!BARE) part([-5.22, -0.96, 0], [0, 0, ang], () => { part([L1 / 2, 0, 0], [PI, 0, 0], () => { rampPlate(L1, 4.3, 0.13, { band: true }); guide(L1, 4.3, 0.1, 4); for (const z of [-1.45, -0.72, 0, 0.72, 1.45]) box(L1 * 0.94, 0.2, 0.13, mt.gun, [0, -0.13, z], null, null, 0.04); });
      part([L1, 0, 0], [0, 0, 0], () => part([0.18, 0, 0], [PI, 0, 0], () => rampPlate(0.3, 4.3, 0.1))); });
    if (!BARE) for (const s of [-1, 1]) { cyl(0.13, 0.5, mt.steel, [-5.2, -0.95, s * 2.0 - 0.25], [0, 0, 1]); const w = [-5.22 + cos(ang) * 1.5, -0.96 + sin(ang) * 1.5, s * 2.22]; tube([[-4.3, 0.55, s * 2.22], w], 0.06, mt.steel); tube([[-4.3, 0.55, s * 2.22], [(-4.3 + w[0]) / 2, (0.55 + w[1]) / 2, s * 2.22]], 0.1, mt.gun); }
    if (RAMP > 0.3) { for (const s of [-1, 1]) { light(-5.6, 0.1, s * 1.0, '#ffd9a4', 2.4 * RAMP, 3.2); } } L.mark('ramp0', -7.3, -1.6, 0, G);
    // four thrusters: they push her along, and tip up to hold her down when she lands
    if (!BARE) for (const tx of TX) for (const s of [-1, 1]) part([tx, TY, s * TZ], [0, 0, -RAMP * PI / 2], () => { const m = smart({ top: '#4a5459', wear: 1, seed: 21 + tx, metal: 0.2, rust: 0.35 }); duct(-0.62, 0.6, 0, 0, 0.6, 0.76, m); lathe([[-0.66, 0.62], [-0.66, 0.7], [-0.6, 0.75], [-0.46, 0.77], [-0.44, 0.7]], mt.steel, [0, 0, 0], 'x', 56); lathe([[0.4, 0.73], [0.42, 0.8], [0.6, 0.78], [0.66, 0.7], [0.62, 0.62]], mt.ochre, [0, 0, 0], 'x', 56);
      ringT(0.775, 0.028, mt.ring, [-0.3, 0, 0], [1, 0, 0], false); ringT(0.63, 0.022, mt.ring, [-0.67, 0, 0], [1, 0, 0], false); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; box(0.3, 0.05, 0.46, mt.gun, [0.1, cos(a) * 0.38, sin(a) * 0.38], [0, -sin(a), cos(a)], [1, 0, 0]); } lathe([[-0.4, 0.15], [0.3, 0.17], [0.45, 0.1], [0.5, 0]], mt.gun, [0, 0, 0]); propeller(-0.6, 0, 0, 0.6, { dir: s, n: 5, wash: tx > 0 ? 0.3 : 1 });
      cyl(0.2, 0.42, mt.steel, [0, 0, -s * 0.72 - (s > 0 ? 0.42 : 0)], [0, 0, 1]); light(-1.0, 0.3, 0, TEAM, 0.5, 2.0); });
    // the bow: the lamp sunk in the glacis behind a bull bar, a sensor turret on the deck
    lathe([[-0.7, 0.5], [-0.3, 0.62], [0.0, 0.6], [0.1, 0.52]], mt.gun, [5.0, 0.22, 0], lampDir2(), 40); lamp([5.12, 0.2, 0], 0.46, lampDir2());
    for (const s of [-1, 1]) { const A = top(4.35, s * 0.74), B = ray([8, -0.62, s * 0.7], [-1, 0, 0], 8), hx = B[0]; tube([[A[0], A[1] - 0.1, A[2]], [A[0] + 0.16, A[1] + 0.2, A[2]], [5.35, 0.68, s * 0.72], [max(hx + 0.34, 5.84), 0.22, s * 0.7], [hx + 0.3, -0.42, s * 0.7], [hx - 0.1, -0.64, s * 0.7]], 0.06, mt.ochre);
      for (const [q, n] of [[A, nrm(A)], [B, nrm(B)]]) cyl(0.13, 0.07, mt.steel, up(q, n, -0.02), n, 16); }
    tube([[5.8, 0.24, -0.7], [5.92, 0.24, 0], [5.8, 0.24, 0.7]], 0.05, mt.ochre);
    for (const s of [-1, 1]) {
      const P = []; for (let x = 3.1; x > -4.1; x -= 0.45) P.push(top(x, s * 2.02)); strip(P, 0.05, 0.42);
      strip([4.0, 4.3, 4.6, 4.9].map((x) => top(x, s * lerp(1.78, 1.3, (x - 4) / 0.9))), 0.045, 0.3);
      for (const x of [2.6, 0.2, -2.4]) { const q = ray([x, -0.5, s * 5], [0, 0, -s], 6), n = nrm(q); box(0.34, 0.12, 0.09, mt.zinc, up(q, n, 0.03), [0, 1, 0], [1, 0, 0], 0.035); }
      for (const x of [3.3, -4.05]) { const q = top(x, s * 1.3); cyl(0.06, 0.16, mt.steel, up(q, nrm(q), -0.02)); cyl(0.06, 0.16, mt.steel, up([q[0] - 0.18, q[1], q[2]], nrm(q), -0.02)); }
    }
    hatch(3.58, 0, 0.28); floodOn([6, 1.1, 0.0], [-1, 0, 0], [0.7, -0.7, 0]); light(3.9, 1.9, 0, '#bfe6f5', 1.6, 3.2); light(-0.3, 1.9, 0, '#bfe6f5', 0.9, 3.2);
  }

  ({ a: whaleback, b: ribcage, c: sledge })[V]();

  // ------------------------------------------------------------------------------------------------ camera, floor
  const FY = -num('alt', 3.6);
  if (!HERO) {
    const W = 15, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 60); cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  } else {
    const C = { a: { az: 56, el: 35, d: 28.2, at: [-0.09, -0.69, 0.14], fov: 26 }, b: { az: 52, el: 29, d: 27.6, at: [0.11, -1.0, 0.2], fov: 26 }, c: { az: 54, el: 31, d: 30.1, at: [0.71, -1.47, 0.13], fov: 26 } }[V];
    const az = num('az', C.az) * PI / 180, el = num('el', C.el) * PI / 180, d = num('d', C.d), at = C.at.map((q, i) => num('at' + i, q));
    const cam = new THREE.PerspectiveCamera(num('fov', C.fov), config.w / config.h, 1, 220); cam.position.set(at[0] + cos(az) * cos(el) * d, at[1] + sin(el) * d, at[2] + sin(az) * cos(el) * d); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    RIGinfo.cam = { pos: cam.position.toArray(), view: cam.matrixWorldInverse.elements, proj: cam.projectionMatrix.elements, floor: FY };
    // the sea floor: rippled silt with the game's own ground texture in it, low dunes, stones and nodules half sunk
    const tx = await new THREE.TextureLoader().loadAsync('/art/tiles/ground.webp'); const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.filter = 'saturate(0.4) brightness(1.15)'; g.drawImage(tx.image, 0, 0, 1024, 1024); const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const hs = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, vn2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h), q = (a, b) => hs(a + b * 57.3); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); };
    const ground = (x, z) => { const big = vn2(x * 0.11 + 9, z * 0.11 + 4) * 1.5 + vn2(x * 0.31, z * 0.31) * 0.45, rp = sin((x * 0.42 + z) * 4.6 + vn2(x * 0.35 + 3, z * 0.35) * 9) * 0.055 * sst(0.25, 0.65, vn2(x * 0.2 + 40, z * 0.2)), sm = vn2(x * 2.2, z * 2.2) * 0.07 + vn2(x * 6, z * 6) * 0.03; return big - 0.95 + rp + sm; };
    const mk = (cx, cz, w, n) => { const p = new THREE.PlaneGeometry(w, w, n, n); p.rotateX(-PI / 2); const P = p.attributes.position, U = p.attributes.uv; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + cx, z = P.getZ(i) + cz; P.setXYZ(i, x, FY + ground(x, z), z); U.setXY(i, x / 40 * 2.6, z / 40 * 2.6); } p.computeVertexNormals(); return p; };
    const sand = new THREE.MeshStandardMaterial({ map, roughness: 0.95, color: '#cfd0c4' }); sand.envMapIntensity = 0; const fl = new THREE.Mesh(mk(0, 0, 90, 620), sand); fl.receiveShadow = true; fl.userData.decal = false; fl.userData.floor = true; root.add(fl);
    const stone = smart({ top: '#4b4a46', rough: 0.9, metal: 0, wear: 0, rust: 0.15, foul: 0.4, silt: 0.9, chip: 0, seed: 70 }); _s = { a: 991, b: 4127, c: 311 }[V];
    for (let i = 0; i < 150; i++) { const big = i < 12, r = big ? R(0.35, 0.95) : R(0.06, 0.2), a = R(0, 6.28), q = R(3, 24), x = cos(a) * q, z = sin(a) * q; if (big && (hypot(x - 6, z) < 4.5 || hypot(x - 2, z - 7) < 4)) continue; let ge = new THREE.IcosahedronGeometry(1, big ? 14 : 4), P = ge.attributes.position, sd = R(0, 99); for (let k = 0; k < P.count; k++) { const X = P.getX(k), Y = P.getY(k), Z = P.getZ(k), n = 0.72 + 0.5 * vn2(X * 1.6 + sd, Z * 1.6 + Y * 1.3) + 0.14 * vn2(X * 5 + sd, Y * 5 + Z * 4) + (big ? 0.05 * vn2(X * 14 + sd, Y * 13 + Z * 12) : 0); P.setXYZ(k, X * n * r * 1.25, Y * n * r * 0.72, Z * n * r); } ge.deleteAttribute('normal'); ge.deleteAttribute('uv'); ge = mergeVertices(ge, 1e-4); ge.computeVertexNormals(); ge.rotateY(R(0, 6)); ge.translate(x, FY + ground(x, z) + r * 0.12, z); const o = new THREE.Mesh(ge, stone); o.castShadow = o.receiveShadow = true; o.userData.floor = true; root.add(o); }
    if (!DRIFT) { const l = RIGinfo.lamp, sp = new THREE.SpotLight('#fff2dc', num('spot', 300), 40, 0.47, 1, 2); sp.position.set(...up(l.p, l.d, 0.25)); sp.target.position.set(...up(l.p, l.d, 10)); scene.add(sp, sp.target); RIGinfo.spot = { p: l.p, d: l.d, ang: 0.36 }; RIG_extra.push(sp); light(...up([l.p[0], l.p[1] - 0.3, l.p[2]], l.d, 0.9), '#fff2dc', 6, 6); for (const p of RIGinfo.props) light(p[0] - 1.1, p[1] - 0.2, p[2], TEAM, 2.2, 5); }
  }
  L.extra.cam = 'data:,' + btoa(JSON.stringify(RIGinfo));

  // ------------------------------------------------------------------------------------------------ light
  // pass 1: the sub's own lamps and a trace of reflection; then NS passes of the dark water's own light (a dome whose soft
  // shadows settle into every hollow), a soft key from the upper left and a cool rim from both sides, averaged.
  for (const [x, y, z, c, k, r] of points) { const p = new THREE.PointLight(c, k * num('pk', HERO ? 1.6 : 1.1), r, 1.6); p.position.set(x, y, z); G.add(p); RIG_extra.push(p); }
  const dir = (c, i, cast, n) => { const l = new THREE.DirectionalLight(c, i); l.visible = false; scene.add(l, l.target); if (cast) { l.castShadow = true; l.shadow.mapSize.set(n, n); const q = l.shadow.camera, e = HERO ? 13 : 8.6; q.left = q.bottom = -e; q.right = q.top = e; q.near = 1; q.far = 70; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 2; } return l; };
  const key = dir('#b9d3dc', 1, true, 2048), dome = dir('#ffffff', 1, true, 1536), rims = [dir('#7fe0ff', 1), dir('#6ab6ff', 1), dir('#8fe6ff', 1)];
  const re = L.getRenderer(), draw = re.render.bind(re); let done = false;
  re.render = (sc, cam) => { if (done) return draw(sc, cam); done = true;
    const w = re.domElement.width, h = re.domElement.height, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
    const qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const bl = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: new THREE.Vector4(1, 1, 1, 1) } }, vertexShader: vs, fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec4 k;void main(){vec4 c=texture2D(t,u);gl_FragColor=vec4(min(c.rgb,vec3(12.))*k.rgb,c.a*k.a);}', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bl); quad.frustumCulled = false; qs.add(quad);
    const mats = new Set(); sc.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); }); const save = [...mats].map((m) => [m, m.envMapIntensity, m.emissiveIntensity]);
    const addPass = (k) => { bl.uniforms.k.value.set(...k); re.setRenderTarget(acc); re.autoClear = false; draw(qs, qc); re.autoClear = true; };
    re.setRenderTarget(acc); re.setClearColor(0, 0); re.clear();
    re.shadowMap.autoUpdate = false; re.setRenderTarget(rt); draw(sc, cam); addPass([1, 1, 1, 1]);
    for (const l of RIG_extra) l.visible = false; for (const [m] of save) { m.envMapIntensity = 0; if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0; }
    const K = num('amb', HERO ? 0.92 : DRIFT ? 0.42 : 1.0), KD = HERO ? [-0.35, 0.8, 0.12] : [-0.62, 0.68, -0.6]; key.visible = dome.visible = true; for (const r of rims) r.visible = true;
    const set = (l, d) => { const n = hypot(...d); l.position.set(...d.map((v) => v / n * 34)); };
    // the rims: in the top view low from both beams and astern; in the hero shot from behind the sub, as the camera sees it
    if (HERO) { const f = new THREE.Vector3(); cam.getWorldDirection(f); const sd = new THREE.Vector3(0, 1, 0).cross(f).normalize(); set(rims[0], [f.x * 0.9 + sd.x * 0.7, 0.42, f.z * 0.9 + sd.z * 0.7]); set(rims[1], [f.x * 0.8 - sd.x * 0.9, 0.3, f.z * 0.8 - sd.z * 0.9]); set(rims[2], [-0.8, -0.35, 0.3]); }
    else { set(rims[0], [-0.25, 0.16, -1]); set(rims[1], [0.1, 0.12, 1]); set(rims[2], [-1, 0.2, -0.1]); }
    rims[0].intensity = (HERO ? 1.8 : 2.4) * K; rims[1].intensity = (HERO ? 1.2 : 1.3) * K; rims[2].intensity = (HERO ? 0.3 : 0.9) * K; key.intensity = (HERO ? 1.5 : 3.4) * K;
    re.shadowMap.autoUpdate = true; const up_ = new THREE.Color(HERO ? '#3f8096' : '#6fa3b4'), si = new THREE.Color(HERO ? '#1a4354' : '#2f5566'), dn = new THREE.Color('#0a1c24');
    for (let i = 0; i < NS; i++) {
      const y = 1 - (i + 0.5) / NS * 1.45, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + 0.4; set(dome, [cos(a) * r, y, sin(a) * r]); const c = y > 0 ? si.clone().lerp(up_, y) : si.clone().lerp(dn, min(1, -y * 2)); dome.color.copy(c); dome.intensity = 4 * PI * 0.725 * (HERO ? 0.5 : 0.33) * K;
      const j = i * 2.39996, q = 0.13 * sqrt((i + 0.5) / NS); set(key, [KD[0] + cos(j) * q, KD[1], KD[2] + sin(j) * q]);
      re.setRenderTarget(rt); draw(sc, cam); addPass([1 / NS, 1 / NS, 1 / NS, 0]);
    }
    for (const [m, e, k] of save) { m.envMapIntensity = e; if (k !== undefined) m.emissiveIntensity = k; } for (const l of [key, dome, ...rims]) l.visible = false;
    // tone map (ACES, as the kit) and hand it to the canvas
    const tm = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture }, e: { value: num('exp', HERO ? 1.0 : 1.0) } }, vertexShader: vs, depthTest: false, transparent: true, blending: THREE.NoBlending, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float e;
      vec3 rrt(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
      vec3 aces(vec3 c){const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c*=e/.6;return clamp(O*rrt(I*c),0.,1.);}
      void main(){vec4 c=texture2D(t,u);float a=clamp(c.a,0.,1.);vec3 q=a>.001?c.rgb/a:vec3(0.);q=aces(q);q=mix(q*12.92,1.055*pow(q,vec3(1./2.4))-.055,step(.0031308,q));gl_FragColor=vec4(q*a,a);}` });
    quad.material = tm; re.setRenderTarget(null); re.setClearColor(0, 0); const t0 = re.toneMapping; re.toneMapping = THREE.NoToneMapping; draw(qs, qc); re.toneMapping = t0; };
  RIG = { L, scene, root, draw };
}
const RIG_extra = [];

// depth for the water (hero): distance from the camera in R + G/255 (of 120 units), B = 1 on the sub, 0.5 on the floor, 0 nowhere
export function after() {
  if (!HERO) return; const { L, scene, root, draw } = RIG, re = L.getRenderer(), w = re.domElement.width, h = re.domElement.height, rt = new THREE.WebGLRenderTarget(w, h);
  const mk = (id) => new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: `varying vec3 p;void main(){float d=clamp(length(p)/120.,0.,.9999)*255.;gl_FragColor=vec4(floor(d)/255.,fract(d),${id},1.);}`, side: THREE.DoubleSide }), a = mk('1.'), b = mk('.5');
  root.traverse((o) => { if (o.isMesh) o.material = o.userData.floor ? b : a; }); re.setClearColor(0xffff00, 0); re.setRenderTarget(rt); draw(scene, L.getCamera());
  const buf = new Uint8Array(w * h * 4); re.readRenderTargetPixels(rt, 0, 0, w, h, buf); re.setRenderTarget(null); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); L.extra.depth = c.toDataURL('image/png');
}

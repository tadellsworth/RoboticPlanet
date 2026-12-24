// The TORPEDO TURRET of the ocean floor map (the owner's pick: a, in the game: tools/render_torpturret.sh, tools/install_pen.py).
// A one-tile gun emplacement on the sea floor: it listens for enemy submarines and fires torpedoes at them, and at nothing
// else. Fat open tubes with the torpedoes' ochre noses standing out of them, hydrophone ears, a lamp, team light strips.
//   ?v=a  "Twin Tube"   a six-sided concrete and steel base sunk in the silt; on it a turning cradle with two long fat
//                       launch tubes side by side, a sonar ball in a ring between their mouths, a lamp on the crosspiece
//   ?v=b  "Rotary"      a drum of six short tubes set like a revolver's cylinder in a thick swivelling yoke, a flat loading
//                       hatch behind it, a crown of hydrophone rods round a riveted steel caisson
//   ?v=c  "Sentinel"    a squat armoured dome with a wide sonar bar across its brow and four small tubes, two each side,
//                       on three braced legs dug into the sea bed
//   ?part=base (default)   the emplacement with its turntable EMPTY, the silt heaped round it fading out to nothing
//   ?part=head&rot=k&n=N   the head alone, turned to heading k of N (0 = right, then clockwise seen from above). Camera,
//                          light and turntable centre never move, so every head lies on the base as it comes
//   ?part=all              both at once (for trying things)
//   ?part=torpedo          one of its torpedoes alone, straight down, nose to the right, 7 units across
//   ?set=1&part=head&rots=0,1,..  (look a) all the pieces the game draws a head from, those headings at once: for heading k
//                          h<k>-0 and h<k>-1 by its lamps in each team's colour (…g: what glows), h<k>-off0 and -off1 with them out, both
//                          tubes empty; n<k>-<tube><step> a torpedo's nose in its tube, step 0 deep in it, 2 loaded
//   ?set=1&part=base       the same of the emplacement (b-0, b-1, b-off0, b-off1) and of the silt heaped round it (s-…), which lies under it
//   ?fire=1                one tube has just fired: it stands empty (tube 0 of a, 1 of b, 1 of c)
//   ?el=                   the tubes' elevation in degrees (default 9 in the game's view, about 20 in the hero shot)
//   ?view=hero             a 3/4 perspective shot on a modelled sea floor (2560 x 2248; also writes the depth and camera
//                          passes that post/ocean's hero finisher turns into water, beam, silt and bubbles); yaw= the heading
//   ?s= render scale;  ?ns= light samples
// The buildings' camera: orthographic, 57 degrees down, framed as the shared pad (a tile's front edge 0.75 of the picture's
// width, its foot at 0.96): 13.493 units across, the tile's centre at 0.5, 0.6213. 1024 px (512 after the finish).
// It is always dark down there: the scene brings its own light (as the attack submarine's), so tod= is not used.
// Team colour = the accent. Marks: pivot; tube0.. (the mouths), lamp (and lampf, a point ahead of it), ear.
// The submarine's own toolbox (distance fields, weathered paint, plating) is copied from attacksub.js so both weather alike.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals, mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', HERO = Q.get('view') === 'hero', PART = HERO ? 'all' : Q.get('part') || 'base', SC = num('s', 1), FIRE = num('fire', 0) > 0, SET = num('set', 0) > 0;
const NS = num('ns', HERO ? 22 : 20), FW = 13.4933, CY = 0.62128;           // the frame: units across, the tile centre's height in it
export const config = { pad: false, lights: false, ...(HERO ? { w: Math.round(2560 * SC), h: Math.round(2248 * SC) } : { size: Math.round(1024 * SC) }) };

const { abs, min, max, sqrt, hypot, sin, cos, PI, pow, atan2 } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let _s = 77; const rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + rnd() * (b - a);

// ------------------------------------------------------------------------------------------------ distance fields
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const cylX = (x, y, z, x0, x1, r, e = 0.05) => { const dx = abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + e, dr = hypot(y, z) - r + e; return min(max(dx, dr), 0) + hypot(max(dx, 0), max(dr, 0)) - e; };
const rbox = (x, y, z, a, b, c, e) => { const dx = abs(x) - a + e, dy = abs(y) - b + e, dz = abs(z) - c + e; return min(max(dx, dy, dz), 0) + hypot(max(dx, 0), max(dy, 0), max(dz, 0)) - e; };
const caps = (x, y, z, A, B, r) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], t = clamp(((x - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(x - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t) - r; };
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
const rot2 = (a, b, t) => [a * cos(t) + b * sin(t), -a * sin(t) + b * cos(t)];
const cylY = (x, y, z, y0, y1, r, e = 0.05) => cylX(y, x, z, y0, y1, r, e);
// a tapering square-cut beam from A to B in the plane (u, y), h and w its half height and half width at either end
const bbeam = (u, y, w, A, B, h0, h1, w0, w1, e = 0.05) => { const bx = B[0] - A[0], by = B[1] - A[1], L = hypot(bx, by), px = u - A[0], py = y - A[1], s = (px * bx + py * by) / L, q = clamp(s / L, 0, 1), n = (-px * by + py * bx) / L, dh = abs(n) - lerp(h0, h1, q) + e, dw = abs(w) - lerp(w0, w1, q) + e, dl = abs(s - L / 2) - L / 2 + e; return min(max(dh, dw, dl), 0) + hypot(max(dh, 0), max(dw, 0), max(dl, 0)) - e; };

// ------------------------------------------------------------------------------------------------ paint
const lin = (hex) => new THREE.Color(hex);
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return (vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125+vn(p*8.3+1.3)*.0625)/.9375;}`;
// weathered paint in the part's own space: a coat (and a lower coat under a boot line), chalking, algae, chips, rust, worn
// edges, grime, silt lying on whatever looks up. Plating is laid on it from three sides (tri) or rolled round a tube (cyl).
function smart(o) {
  const T = o.tri || o.cyl, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0.15, side: o.side ?? THREE.FrontSide });
  m.envMapIntensity = o.env ?? 0.16;
  const U = { uTop: { value: lin(o.top) }, uLow: { value: lin(o.low ?? o.top) }, uLine: { value: lin(o.line ?? '#b9b7a6') }, uBoot: { value: new THREE.Vector2(o.boot ?? -99, o.line ? 1 : 0) }, uK: { value: new THREE.Vector4(o.wear ?? 0.8, o.chalk ?? 0.35, o.foul ?? 0.3, o.rust ?? 0.35) }, uK2: { value: new THREE.Vector4(o.silt ?? 0.35, o.seed ?? 0, o.chip ?? 0.6, o.streak ?? 0.4) }, uWr: { value: lin(o.worn ?? '#abb3b6') } };
  if (T) Object.assign(U, { tM: { value: T.map }, tN: { value: T.normalMap }, tS: { value: new THREE.Vector4(T.s[0], T.s[1], T.ns ?? 1, T.k ?? 1) }, tC: { value: new THREE.Vector4(...(T.c || [0, 0]), T.R || 1, T.off || 0) } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCv; varying vec3 vSP; varying vec3 vSN; varying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position; vSN=normal; vC=aCv;');
    const samp = o.tri ? `vec3 tw=pow(abs(normalize(vSN)),vec3(7.)); tw/=tw.x+tw.y+tw.z; vec3 tcol=texture2D(tM,vSP.zy/tS.xy).rgb*tw.x+texture2D(tM,vSP.xz/tS.xy+.37).rgb*tw.y+texture2D(tM,vSP.xy/tS.xy+.11).rgb*tw.z;`
      : `float ta=atan(vSP.z-tC.y,vSP.y-tC.x)+tC.w; vec2 tuv=vec2(vSP.x/tS.x,ta*tC.z/tS.y); float tw=1.-smoothstep(.55,.8,abs(normalize(vSN).x)); vec3 tcol=mix(vec3(.75),texture2D(tM,tuv).rgb,tw);`;
    const bump = o.tri ? `vec3 qa=texture2D(tN,vSP.zy/tS.xy).xyz*2.-1.,qb=texture2D(tN,vSP.xz/tS.xy+.37).xyz*2.-1.,qc=texture2D(tN,vSP.xy/tS.xy+.11).xyz*2.-1.; nO+=(vec3(0.,qa.y,qa.x)*tw.x+vec3(qb.x,0.,qb.y)*tw.y+vec3(qc.x,qc.y,0.)*tw.z)*tS.z;`
      : `vec3 qa=texture2D(tN,tuv).xyz*2.-1.; nO+=(vec3(1.,0.,0.)*qa.x+vec3(0.,-sin(ta-tC.w),cos(ta-tC.w))*qa.y)*tS.z*tw;`;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying vec2 vC; uniform vec3 uTop,uLow,uLine,uWr; uniform vec2 uBoot; uniform vec4 uK,uK2; float sW=0.; float sR=0.;' + (T ? '\nuniform sampler2D tM,tN; uniform vec4 tS,tC; uniform mat3 normalMatrix;' : '') + NOISE)
      .replace('#include <map_fragment>', `
        vec3 P=vSP; float ne=fb(P*.8+uK2.y), nm=fb(P*vec3(2.2,3.6,3.6)+uK2.y), nf=vn(P*21.)*.55+vn(P*47.)*.45; vec3 pc=uTop;
        if(uBoot.x>-90.){ float b=P.y-uBoot.x; float lk=1.-smoothstep(-.012,.012,b+(nm-.5)*.05); pc=mix(pc,uLow,lk); pc=mix(pc,uLine,uBoot.y*smoothstep(.075,.06,abs(b-.07))*smoothstep(.25,.4,nf+nm*.3)*.8); }
        pc*=.70+.62*ne;
        pc=mix(pc,vec3(dot(pc,vec3(.33)))*1.7+.035,smoothstep(.5,.74,nm)*uK.y);
        float stk=vn(vec3(P.x*7.,P.y*.7,P.z*7.)+uK2.y)*vn(vec3(P.x*17.,P.y*.5,P.z*17.)); pc=mix(pc,pc*.45,smoothstep(.34,.62,stk)*uK2.w); pc=mix(pc,pc*1.35+.03,smoothstep(.36,.6,vn(vec3(P.x*11.+5.,P.y*.6,P.z*11.))*vn(vec3(P.x*23.,P.y*.8,P.z*23.)))*uK2.w*.7);
        float al=smoothstep(.45,.75,fb(P*1.7+11.+uK2.y)+vC.y*.3); pc=mix(pc,vec3(.060,.078,.042)*(.7+.7*nf),al*uK.z);
        float rs=smoothstep(.58,.78,fb(P*2.7+29.+uK2.y)+vC.y*.22); pc=mix(pc,vec3(.23,.095,.04)*(.6+.8*nf),rs*uK.w);
        float ch=smoothstep(.70,.75,vn(P*7.3+uK2.y)*.55+nf*.45+(ne-.5)*.35)*uK2.z; pc=mix(pc,mix(vec3(.20,.10,.06),vec3(.36,.38,.38),step(.5,vn(P*3.+4.))),ch);
        ${T ? samp + ' pc*=mix(vec3(1.),tcol*1.25,tS.w);' : ''}
        sW=smoothstep(.10,.30,vC.x+(nf-.5)*.20+(nm-.5)*.24)*uK.x; pc=mix(pc,uWr,sW);
        pc=mix(pc,vec3(.30,.29,.235),smoothstep(.70,1.,vSN.y)*smoothstep(.44,.72,ne+(nf-.5)*.25)*uK2.x);
        pc*=1.-min(.93,.62*vC.y); sR=(nm-.5)*.35;
        diffuseColor.rgb*=pc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(mix(roughnessFactor+sR,.36,sW),.12,1.);')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,${o.stone ? '0.' : '.7'},sW);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (T ? `{ vec3 nO=normalize(vSN); ${bump} normal=normalize(normalMatrix*nO)${o.side === THREE.DoubleSide ? '*faceDirection' : ''}; }` : ''));
  };
  m.userData.top = U.uTop.value;
  m.customProgramCacheKey = () => 'tt' + (o.tri ? 1 : o.cyl ? 2 : 0) + (o.stone ? 's' : '') + (o.side ?? 0);
  return m;
}
// a side's colour as a worn coat of paint, not as light (deeper, or the lamps bleach it): as the Sub Pen's (b/subpen.js)
const coat = (hex) => { const c = lin(hex), h = {}; c.getHSL(h, THREE.SRGBColorSpace); return c.setHSL(h.h > 0.5 && h.h < 0.56 ? 0.518 : h.h, min(h.s, 0.9), h.h > 0.4 && h.h < 0.6 ? 0.41 : 0.46, THREE.SRGBColorSpace); };
const hexd = (x, z) => max(abs(z), abs(x * 0.8660254 + z * 0.5), abs(x * 0.8660254 - z * 0.5)), exp_ = Math.exp;
const emit = (hex, k, glow = hex) => { const m = new THREE.MeshStandardMaterial({ color: '#0a0c0d', emissive: hex, emissiveIntensity: k, roughness: 0.4 }); m.envMapIntensity = 0; m.userData.glow = glow; return m; };

// plating drawn in world units on a canvas pair: a tone map that multiplies the paint, and a height map
function sheet(uw, vh, ppu, draw) {
  const W = Math.round(uw * ppu), H = Math.round(vh * ppu), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const c = mk(), hc = mk(), g = c.getContext('2d'), hg = hc.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, W, H); hg.fillStyle = '#808080'; hg.fillRect(0, 0, W, H);
  for (const q of [g, hg]) { q.scale(ppu, ppu); q.lineCap = 'round'; q.lineJoin = 'round'; }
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
  for (let i = 0; i < 260; i++) D.blot(R(0, uw), R(0, vh), R(0.08, 0.7), rnd() < 0.6 ? '0,0,0' : '255,255,255', R(0.03, 0.1));   // uneven coats
  for (let i = 0; i < 520; i++) { g.strokeStyle = `rgba(${rnd() < 0.55 ? '255,255,255' : '0,0,0'},${R(0.06, 0.26)})`; g.lineWidth = R(0.004, 0.012); const x = R(0, uw), y = R(0, vh), l = R(0.1, 0.9), a = R(-0.25, 0.25); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * cos(a), y + l * sin(a)); g.stroke(); } // scrapes along the way she swims
  if (D.after) D.after();
  // height -> normal
  const src = hg.getImageData(0, 0, W, H).data, nc = mk(), ng = nc.getContext('2d'), nd = ng.createImageData(W, H), O = nd.data, S = 2.2;
  for (let y = 0; y < H; y++) { const yu = ((y + H - 1) % H) * W, yd = ((y + 1) % H) * W, y0 = y * W; for (let x = 0; x < W; x++) { const xl = (x + W - 1) % W, xr = (x + 1) % W; const nx = -(src[(y0 + xr) * 4] - src[(y0 + xl) * 4]) / 255 * S, ny = (src[(yd + x) * 4] - src[(yu + x) * 4]) / 255 * S, l = 1 / sqrt(nx * nx + ny * ny + 1), i = (y0 + x) * 4; O[i] = (nx * l * 0.5 + 0.5) * 255; O[i + 1] = (ny * l * 0.5 + 0.5) * 255; O[i + 2] = (l * 0.5 + 0.5) * 255; O[i + 3] = 255; } }
  ng.putImageData(nd, 0, 0);
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(c, true), normalMap: T(nc, false) };
}

// ------------------------------------------------------------------------------------------------ the scene
let RIG = null; const RIG_extra = [], NOSES = [], SILT = [];
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), TEAM = Q.get('accent') || '#38d4ff';
  const base = new THREE.Group(), head = new THREE.Group(); root.add(base, head); let G = base;
  const H = num('h', HERO ? 0.045 : 0.06), points = [], EL = num('el', { a: HERO ? 17 : 9, b: HERO ? 20 : 9, c: HERO ? 11 : 6 }[V]) * PI / 180;
  const light = (x, y, z, c, k, r = 4) => points.push([G, x, y, z, c, k, r]);
  const PPU = HERO ? 200 : 110;

  // ---- plating: armour (seams, welds, bolts), poured concrete, rubber sound tiles; each repeats
  const armour = sheet(4, 4, PPU, (D) => {
    const ys = [0, 1.05, 2.1, 3.1, 4], xs = [[0.5, 2.3], [1.4, 3.3], [0.2, 1.9, 3.0], [0.9, 2.7]];
    for (let r = 0; r < 4; r++) { const X = [...xs[r], xs[r][0] + 4]; for (let i = 0; i < X.length - 1; i++) for (const o of [0, -4]) D.tint([[X[i] + o, ys[r]], [X[i + 1] + o, ys[r]], [X[i + 1] + o, ys[r + 1]], [X[i] + o, ys[r + 1]]], [-0.16, 0.08, -0.05, 0.12, -0.1, 0.02][(r * 3 + i * 2) % 6]); for (const x of xs[r]) { D.seam([[x, ys[r]], [x, ys[r + 1]]], 0.026); for (let y = ys[r] + 0.1; y < ys[r + 1]; y += 0.17) for (const s of [-1, 1]) D.bolt(x + s * 0.07, y, 0.018); } }
    for (const y of ys) { D.seam([[0, y], [4, y]], 0.026); if (y > 0 && y < 4) D.weld([[0, y + 0.06], [4, y + 0.06]], 0.04); }
    D.panel(0.95, 1.55, 0.62, 0.5, 0.05, -0.18, 1); D.panel(2.5, 0.5, 0.75, 0.42, 0.06, 0.1, 1); D.panel(3.45, 2.6, 0.5, 0.56, 0.05, -0.12, -1); for (let i = 0; i < 5; i++) D.slot(1.05 + i * 0.12, 2.6, 0.05, 0.42);
    for (let i = 0; i < 40; i++) D.streak(R(0, 4), R(0, 3.4), R(-0.05, 0.05), R(0.2, 0.9), R(0.02, 0.07), rnd() < 0.55 ? '74,36,14' : '215,226,220', R(0.12, 0.4));
  });
  const pour = sheet(5, 5, PPU, (D) => {
    for (const x of [0, 1.25, 2.5, 3.75, 5]) D.seam([[x, 0], [x, 5]], 0.022, false, 0.5); for (const y of [0, 2.5, 5]) D.seam([[0, y], [5, y]], 0.022, false, 0.5);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { D.tint([[i * 1.25, j * 2.5], [i * 1.25 + 1.25, j * 2.5], [i * 1.25 + 1.25, j * 2.5 + 2.5], [i * 1.25, j * 2.5 + 2.5]], [-0.12, 0.04, -0.05, 0.1, 0.02, -0.14, 0.07, -0.06][i * 2 + j]); for (const [a, b] of [[0.3, 0.5], [0.95, 0.5], [0.3, 1.9], [0.95, 1.9]]) { D.slot(i * 1.25 + a, j * 2.5 + b, 0.055, 0.055); D.streak(i * 1.25 + a, j * 2.5 + b + 0.03, 0, R(0.15, 0.6), 0.05, '80,44,20', 0.4); } }
    for (let i = 0; i < 9; i++) { let x = R(0, 5), y = R(0, 5), a = R(0, 6); const p = [[x, y]]; for (let k = 0; k < 9; k++) { a += R(-0.7, 0.7); x += cos(a) * 0.13; y += sin(a) * 0.13; p.push([x, y]); } D.seam(p, 0.011, false, 0.6); }
    for (let i = 0; i < 240; i++) { const x = R(0, 5), y = R(0, 5), r = R(0.008, 0.028); D.hg.fillStyle = '#5a5a5a'; D.hg.beginPath(); D.hg.arc(x, y, r, 0, 7); D.hg.fill(); D.g.fillStyle = 'rgba(0,0,0,0.35)'; D.g.beginPath(); D.g.arc(x, y, r, 0, 7); D.g.fill(); }
    for (let i = 0; i < 50; i++) D.streak(R(0, 5), R(0, 4.4), R(-0.04, 0.04), R(0.2, 1.2), R(0.03, 0.12), rnd() < 0.6 ? '30,34,24' : '225,226,215', R(0.1, 0.34));
  });
  const tiles = sheet(3.36, 2.8, PPU, (D) => { const cw = 0.42, rh = 0.28;
    for (let r = 0; r < 10; r++) for (let x = (r % 2) * cw / 2; x < 3.36; x += cw) D.tint([[x, r * rh], [x + cw, r * rh], [x + cw, r * rh + rh], [x, r * rh + rh]], R(-0.22, 0.12));
    for (let r = 0; r <= 10; r++) { D.seam([[0, r * rh], [3.36, r * rh]], 0.018, false, 0.55); for (let x = (r % 2) * cw / 2; x < 3.4; x += cw) D.seam([[x, r * rh], [x, r * rh + rh]], 0.018, false, 0.55); }
    for (const [x, r] of [[0.84, 2], [2.52, 6], [1.89, 7], [0.42, 8]]) { D.g.fillStyle = '#fff'; D.g.fillRect(x + 0.01, r * rh + 0.01, cw - 0.02, rh - 0.02); D.g.fillStyle = 'rgba(196,120,84,0.5)'; D.g.fillRect(x + 0.01, r * rh + 0.01, cw - 0.02, rh - 0.02); D.hg.fillStyle = '#3c3c3c'; D.hg.fillRect(x + 0.01, r * rh + 0.01, cw - 0.02, rh - 0.02); }
    for (let i = 0; i < 26; i++) D.streak(R(0, 3.3), R(0, 2.4), R(-0.05, 0.05), R(0.2, 0.7), R(0.02, 0.06), rnd() < 0.5 ? '80,38,16' : '215,226,220', R(0.12, 0.35)); });
  const arm3 = (k = 1, ns = 1) => ({ tri: { ...armour, s: [4 * k, 4 * k], ns } });
  const roll = (sh, s, R0, c, off = PI) => ({ cyl: { ...sh, s, R: R0, c, off } });

  // ---- materials every look shares
  const emitK = HERO ? 1.7 : 1.25, mt = {
    steel: smart({ top: '#667076', metal: 0.6, rough: 0.46, env: 0.22, wear: 0.7, chalk: 0.1, foul: 0.22, rust: 0.3, silt: 0.12, seed: 3 }),
    side: smart({ top: coat(TEAM), metal: 0.12, rough: 0.52, wear: 0.75, chalk: 0.16, foul: 0.12, rust: 0.24, silt: 0.24, streak: 0.4, chip: 0.5, seed: 71 }),
    gun: smart({ top: '#3e474c', metal: 0.5, rough: 0.5, env: 0.25, chalk: 0.2, foul: 0.18, rust: 0.4, silt: 0.2, seed: 8 }),
    rubber: smart({ top: '#1b2023', metal: 0, rough: 0.62, chalk: 0.12, foul: 0.2, rust: 0, silt: 0.25, chip: 0, seed: 5, wear: 0.15 }),
    black: new THREE.MeshStandardMaterial({ color: '#030405', roughness: 0.95 }),
    bronze: smart({ top: '#a9803f', metal: 0.85, rough: 0.34, env: 0.55, wear: 0.2, chalk: 0, foul: 0.22, rust: 0, silt: 0, chip: 0, streak: 0.1, seed: 2 }),
    ochre: smart({ top: '#d69a2c', metal: 0.1, rough: 0.45, wear: 0.4, chalk: 0.16, foul: 0.08, rust: 0.16, silt: 0, seed: 6, env: 0.3 }),
    orange: smart({ top: '#b8682a', metal: 0.05, rough: 0.6, wear: 0.4, chalk: 0.25, foul: 0.15, rust: 0.2, silt: 0.1, seed: 16 }),
    torp: smart({ top: '#53604f', metal: 0.25, rough: 0.45, chalk: 0.2, foul: 0.1, rust: 0.2, silt: 0.1, seed: 9 }),
    band: smart({ top: '#a9a591', metal: 0, rough: 0.75, chalk: 0.3, foul: 0.4, rust: 0.5, silt: 0.3, seed: 44, chip: 1, wear: 0.8 }),
    cream: smart({ top: '#c6c0ab', metal: 0, rough: 0.7, chalk: 0.1, foul: 0.3, rust: 0.35, silt: 0.1, seed: 4, chip: 0.9 }),
    zinc: smart({ top: '#b4bab8', metal: 0.3, rough: 0.8, chalk: 0.2, foul: 0.1, rust: 0.1, silt: 0, seed: 7 }),
    conc: smart({ top: '#c6c1b2', metal: 0, rough: 0.94, env: 0.08, wear: 0.6, worn: '#d8d4c6', stone: true, chalk: 0.22, foul: 0.32, rust: 0.22, silt: 0.75, chip: 0.25, streak: 0.55, seed: 12, tri: { ...pour, s: [5, 5], ns: 0.9 } }),
    glassy: Object.assign(new THREE.MeshPhysicalMaterial({ color: '#060d11', roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }), { envMapIntensity: 0.7 }),
    strip: emit(TEAM, emitK), dim: emit(TEAM, emitK * 0.6), ring: emit(TEAM, emitK * 1.1), lens: emit('#f4fbff', 6, '#e9f7ff'), small: emit('#dff4ff', 3.2, '#9fc4d0'),
  };
  const haz = (() => { const t = L.canvasTex(256, (g, n) => { L.hazardStripes(g, 0, 0, n, n, 32); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(60,58,52,${R(0.3, 0.75)})`; g.fillRect(R(0, n), R(0, n), R(2, 9), R(2, 6)); } }); const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, metalness: 0.1 }); m.envMapIntensity = 0.1; return m; })();

  // ---- building helpers (each group's own space, transforms baked so the paint runs through)
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
  const M4 = (p = [0, 0, 0], up = null, fwd = null, s = [1, 1, 1]) => { const m = new THREE.Matrix4(); if (up) { const Y = new THREE.Vector3(...up).normalize(); let X0 = new THREE.Vector3(...(fwd || [1, 0, 0])); if (abs(X0.clone().normalize().dot(Y)) > 0.98) X0 = new THREE.Vector3(0, 0, 1); const Z = X0.clone().cross(Y).normalize(), X = Y.clone().cross(Z); m.makeBasis(X, Y, Z); } m.scale(new THREE.Vector3(...s)); m.setPosition(...p); return m; };
  const rawBox = (w, h, d, p, up, fwd, e = 0.03) => { const g = new RoundedBoxGeometry(w, h, d, 2, min(e, w / 2.1, h / 2.1, d / 2.1)), N = g.attributes.normal, C = new Float32Array(N.count * 2); for (let i = 0; i < N.count; i++) C[2 * i] = max(abs(N.getX(i)), abs(N.getY(i)), abs(N.getZ(i))) < 0.97 ? 0.24 : 0; g.setAttribute('aCv', new THREE.BufferAttribute(C, 2)); g.applyMatrix4(M4(p, up, fwd)); return g; };
  const box = (w, h, d, m, p, up, fwd, e = 0.03) => add(rawBox(w, h, d, p, up, fwd, e), m);
  // a turned part: [along, radius] pairs; its outer corners are chamfered and carry the wear
  const lathe = (prof, m, p = [0, 0, 0], axis = 'x', seg = 48, o = {}) => { const e = o.e ?? 0.022, P = [];
    for (let i = 0; i < prof.length; i++) { const A = prof[i - 1], B = prof[i], C = prof[i + 1]; if (!A || !C) { P.push([...B, 0]); continue; } const a = [B[0] - A[0], B[1] - A[1]], c = [C[0] - B[0], C[1] - B[1]], la = hypot(...a), lc = hypot(...c), t = atan2(a[0] * c[1] - a[1] * c[0], a[0] * c[0] + a[1] * c[1]);
      if (t < -0.35 && min(la, lc) > 0.01) { const f = (d, l, s, w) => { const q = min(w, l * 0.42); return [B[0] + s * d[0] / l * q, B[1] + s * d[1] / l * q]; }; if (la > 0.12) P.push([...f(a, la, -1, 0.085), 0]); P.push([...f(a, la, -1, e), 0.24], [...f(c, lc, 1, e), 0.24]); if (lc > 0.12) P.push([...f(c, lc, 1, 0.085), 0]); } else P.push([...B, 0]); }
    let g = new THREE.LatheGeometry(P.map(([a, r]) => new THREE.Vector2(max(r, 1e-4), a)), seg, o.p0 ?? 0, o.pl ?? PI * 2); const n = P.length, C = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) C[2 * (i * n + j)] = P[j][2]; g.setAttribute('aCv', new THREE.BufferAttribute(C, 2));
    if (o.uv) { const U = g.attributes.uv, X = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * o.uv[0], hypot(X.getX(i), X.getZ(i)) * o.uv[1] + X.getY(i) * o.uv[1]); }
    if (axis === 'x') g.rotateZ(-PI / 2); else if (Array.isArray(axis)) g.applyMatrix4(M4([0, 0, 0], axis)); g.translate(...p); g = toCreasedNormals(g, o.crease ?? 0.6); return add(g, m, o.cast ?? true); };
  const cyl = (r, h, m, p, axis = 'y', seg = 28, r2 = r) => lathe([[0, 0], [0, r], [h, r2], [h, 0]], m, p, axis, seg);
  const tube = (pts, r, m, cast = true, seg = 8, bend = 0.5) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', bend), max(8, pts.length * 7), r, seg, false), m, cast);
  const ringT = (r, t, m, p, axis = [0, 1, 0], cast = true) => { const g = new THREE.TorusGeometry(r, t, 10, 56); g.rotateX(PI / 2); g.applyMatrix4(M4(p, axis)); return add(g, m, cast); };
  // a ribbed rubber boot along a curve
  const bellows = (pts, r, n, m = mt.rubber) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), k = n * 6, g = new THREE.TubeGeometry(c, k, r, 20, false), P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i <= k; i++) for (let j = 0; j <= 20; j++) { const q = i * 21 + j, d = r * 0.2 * (abs(sin(i / k * n * PI)) - 0.5); P.setXYZ(q, P.getX(q) + N.getX(q) * d, P.getY(q) + N.getY(q) * d, P.getZ(q) + N.getZ(q) * d); } g.computeVertexNormals(); return add(g, m); };
  const up = (p, n, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], unit = (v) => { const l = hypot(...v); return v.map((q) => q / l); };
  // many small round things at once (bolts, studs): [[p, n], ..]
  const studs = (list, r, h, m, seg = 8) => { const gs = list.map(([p, n]) => { const g = new THREE.CylinderGeometry(r * 0.86, r, h, seg); g.applyMatrix4(M4(up(p, unit(n), h / 2), n)); return g; }); return gs.length && add(mergeGeometries(gs), m); };
  const circle = (n, r, f, a0 = 0) => Array.from({ length: n }, (_, i) => f(cos(a0 + i / n * 2 * PI) * r, sin(a0 + i / n * 2 * PI) * r, a0 + i / n * 2 * PI));
  let F = null;                                                             // the field of the shape being dressed
  const ray = (o, d, far = 9) => { let t = 0; for (let i = 0; i < 120 && t < far; i++) { const s = F(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (s < 0.002) break; t += max(0.004, s * 0.6); } return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; };
  const nrm = (p) => { const e = 0.02; return unit([F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)]); };
  const top = (x, z, y0 = 5) => ray([x, y0, z], [0, -1, 0]);
  const solid = (f, m, lo, hi, h = H) => { F = f; return add(polygonize(f, lo, hi, h), m); };
  const strip = (pts, r = 0.05, wash = 0.5, far = 2.6) => { tube(pts.map((q) => up(q, nrm(q), 0.0)), r * 1.75, mt.rubber); const l = pts.map((q) => up(q, nrm(q), r * 1.15)); tube(l, r, mt.strip, false); if (wash) for (let i = 0; i < l.length; i += 2) light(...up(pts[i], nrm(pts[i]), 0.42), TEAM, wash, far); };
  const wheel = (p, n, r, m = mt.gun) => { ringT(r, r * 0.09, m, p, n); const X = unit(n), a = abs(X[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; for (let i = 0; i < 3; i++) { const g = rawBox(r * 1.95, r * 0.09, r * 0.12, [0, 0, 0], null, null, 0.01); g.rotateY(i * PI / 3 + 0.3); g.applyMatrix4(M4(p, X, a)); add(g, m); } cyl(r * 0.2, r * 0.2, m, up(p, X, -r * 0.1), X, 12); };
  const hatch = (p, n, r) => { const b = up(p, n, -0.1); lathe([[0, r * 1.16], [0.17, r * 1.16], [0.2, r * 1.06], [0.2, r * 0.9], [0.16, r * 0.88]], mt.gun, b, n); lathe([[0.1, r * 0.86], [0.2, r * 0.84], [0.245, r * 0.6], [0.27, r * 0.25], [0.275, 0]], mt.steel, b, n); wheel(up(b, n, 0.34), n, r * 0.45); studs(circle(8, r * 1.0, (x, z) => [up([b[0], b[1], b[2]], n, 0.19).map((v, i) => v + [x, 0, z][i]), n]), 0.03, 0.04, mt.steel); };
  const flood = (p, d, s = 1) => { lathe([[-0.16 * s, 0.05 * s], [-0.13 * s, 0.1 * s], [0.05 * s, 0.12 * s], [0.06 * s, 0.09 * s]], mt.gun, p, d, 16); lathe([[0.03 * s, 0.09 * s], [0.055 * s, 0]], mt.small, p, d, 16, { cast: false }); };
  const RIGinfo = { props: [], tubes: [], rise: [] }; const later = [];
  // the one bright lamp: a drum housing, a bright lens in a steel bezel, guard bars
  const lamp = (p, r, d, cage = true) => { d = unit(d); lathe([[-r * 1.5, 0], [-r * 1.5, r * 0.55], [-r * 1.25, r * 0.85], [-r * 0.1, r * 1.08], [r * 0.18, r * 1.08], [r * 0.2, r * 0.98], [r * 0.02, r * 0.93]], mt.gun, p, d); ringT(r * 1.09, r * 0.09, mt.orange, up(p, d, -r * 0.35), d); lathe([[r * 0.02, r * 0.95], [r * 0.45, r * 0.93], [r * 0.8, r * 0.76], [r * 1.02, r * 0.46], [r * 1.12, 0]], mt.lens, p, d, 40, { cast: false });
    if (cage) { ringT(r * 0.9, r * 0.06, mt.gun, up(p, d, r * 0.82), d); const A = new THREE.Vector3(...d), B = new THREE.Vector3(0, 0, 1).cross(A).normalize(), C = A.clone().cross(B); for (let i = 0; i < 4; i++) { const a = 0.785 + i * PI / 2, q = (k, s) => new THREE.Vector3(...p).addScaledVector(A, s).addScaledVector(B, cos(a) * r * k).addScaledVector(C, sin(a) * r * k).toArray(); tube([q(1.03, 0), q(1.05, r * 0.5), q(0.9, r * 0.82)], r * 0.055, mt.gun); } }
    L.mark('lamp', ...up(p, d, r * 0.4), G); L.mark('lampf', ...up(p, d, 5), G); light(...up(p, d, r * 1.7), '#e8f6ff', HERO ? 3.5 : 4, 4.5); const g = G; later.push(() => { g.updateWorldMatrix(true, false); const w = new THREE.Vector3(...up(p, d, r * 0.3)).applyMatrix4(g.matrixWorld), v = new THREE.Vector3(...d).transformDirection(g.matrixWorld); RIGinfo.lamp = { p: w.toArray(), d: v.toArray(), r }; }); };
  // a torpedo lying along x, the tip of its nose at x: an ochre warhead with a dark cap, a cream band, an olive body, tail fins
  const torpedo = (x, y, z, r, len, tail = false) => { const n = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; n.push([-r * 1.35 * (1 - cos(a)), r * sin(a)]); } const c = [x, y, z];
    lathe([[-r * 2.5, r], ...n.reverse()], mt.ochre, c, 'x', 36, { crease: 0.9 }); lathe([[-r * 2.75, r * 1.005], [-r * 2.5, r * 1.005]], mt.cream, c, 'x', 36); lathe([[-r * 0.09, r * 0.4], [r * 0.02, r * 0.36], [r * 0.09, r * 0.22], [r * 0.09, 0]], mt.gun, c, 'x', 20);
    lathe([[-len, 0], [-len, r * 0.4], [-len + r * 2.4, r * 0.97], [-r * 2.75, r]], mt.torp, c, 'x', 36, { crease: 0.5 }); if (tail) { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, q = [cos(a), sin(a)]; box(r * 1.5, 0.05, r * 1.25, mt.gun, [x - len + r * 1.05, y + q[0] * r * 0.78, z + q[1] * r * 0.78], [0, -q[1], q[0]], [1, 0, 0], 0.015); } for (const q of [0.42, 0.72]) lathe([[-len * q - 0.05, r], [-len * q - 0.04, r * 1.04], [-len * q + 0.04, r * 1.04], [-len * q + 0.05, r]], mt.gun, c, 'x', 36); lathe([[-len * 0.6 - 0.09, r * 1.0], [-len * 0.6 - 0.09, r * 1.03], [-len * 0.6 + 0.09, r * 1.03], [-len * 0.6 + 0.09, r * 1.0]], mt.ring, c, 'x', 36); lathe([[-len + 0.0, r * 0.62], [-len + r * 0.5, r * 0.72], [-len + r * 0.5, r * 0.62]], mt.ring, c, 'x', 28); light(x - len - 0.3, y + 0.3, z, TEAM, 1.2, 2.4); } };
  let nt = 0; const mouth = (x, y, z) => { L.mark('tube' + nt++, x, y, z, G); };

  // a turning cradle: a group on the trunnions, tipped up by the elevation
  const tip = (y, e = EL) => { const g = new THREE.Group(); g.position.set(0, y, 0); g.rotation.z = e; head.add(g); return g; };
  // the turntable's race on a base, empty: a bolted ring, gear teeth, a roller path, a dark well with the slip ring in its middle
  const race = (y, r, o = {}) => {
    lathe([[y - 0.12, r + 0.52], [y, r + 0.52], [y + 0.05, r + 0.46], [y + 0.05, 0]], o.m || mt.gun, [0, 0, 0], 'y', 72); studs(circle(32, r + 0.36, (x, z) => [[x, y + 0.05, z], [0, 1, 0]]), 0.055, 0.05, mt.steel);
    if (o.haz !== false) { const g = new THREE.RingGeometry(r + 0.05, r + 0.24, 96, 1), U = g.attributes.uv, P = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, atan2(P.getY(i), P.getX(i)) * 3.8197, hypot(P.getX(i), P.getY(i)) * 1.6); g.rotateX(-PI / 2); g.translate(0, y + 0.056, 0); add(g, haz, false); }
    lathe([[y, r], [y + 0.2, r], [y + 0.24, r - 0.05], [y + 0.24, r - 0.34], [y + 0.12, r - 0.38], [y + 0.12, 0]], mt.steel, [0, 0, 0], 'y', 72);
    { const n = Math.round(r * 24), gs = circle(n, r + 0.02, (x, z, a) => rawBox(0.12, 0.15, 0.12, [x, y + 0.12, z], [0, 1, 0], [cos(a), 0, sin(a)], 0.02)); add(mergeGeometries(gs), mt.steel); }
    add(mergeGeometries(circle(18, r - 0.62, (x, z, a) => { const g = new THREE.CylinderGeometry(0.1, 0.1, 0.3, 12); g.applyMatrix4(M4([x, y + 0.17, z], [cos(a), 0, sin(a)])); return g; })), mt.zinc);
    lathe([[y + 0.1, r - 0.9], [y + 0.16, r - 0.9], [y + 0.16, r - 0.98], [y + 0.1, r - 0.98]], mt.gun, [0, 0, 0], 'y', 64);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.26, q = (r - 0.95 + 0.75) / 2; box(r - 1.6, 0.12, 0.14, mt.gun, [cos(a) * q, y + 0.16, sin(a) * q], [0, 1, 0], [cos(a), 0, sin(a)], 0.03); }
    lathe([[y + 0.1, 0.78], [y + 0.3, 0.72], [y + 0.36, 0.64], [y + 0.36, 0.4], [y + 0.28, 0.38], [y + 0.28, 0]], mt.steel, [0, 0, 0], 'y', 40); ringT(0.54, 0.035, mt.ring, [0, y + 0.37, 0], [0, 1, 0], false); if (PART === 'base') light(0, y + 0.8, 0, TEAM, 0.7, 2.6); studs(circle(8, 0.2, (x, z) => [[x, y + 0.28, z], [0, 1, 0]]), 0.045, 0.06, mt.bronze);
    return y + 0.24; };
  // a bottle of compressed air with rubber-lined straps
  const flask = (a, b, r, straps = 2) => { const d = unit(b.map((v, i) => v - a[i])), l = hypot(...b.map((v, i) => v - a[i])); lathe([[0, 0], [0.02, r * 0.5], [r * 0.35, r * 0.86], [r * 0.8, r], [l - r * 0.9, r], [l - r * 0.4, r * 0.8], [l - r * 0.1, r * 0.42], [l, r * 0.34], [l, 0]], mt.cream, a, d, 28, { crease: 0.5 }); lathe([[l, 0], [l, r * 0.3], [l + r * 0.5, r * 0.3], [l + r * 0.55, 0]], mt.bronze, a, d, 14); for (let i = 0; i < straps; i++) { const q = l * (0.28 + 0.42 * i / max(1, straps - 1)); lathe([[q, r], [q, r * 1.1], [q + r * 0.42, r * 1.1], [q + r * 0.42, r]], mt.orange, a, d, 28); } };
  // the sonar ball: a pale ball studded with its hydrophones
  const ball = (c, r) => { add(new THREE.SphereGeometry(r, 40, 24).translate(...c), mt.cream); const S = []; for (let i = 0; i < 260; i++) { const y = 1 - (i + 0.5) / 260 * 2, q = sqrt(1 - y * y), a = i * 2.39996; if (y > -0.45) S.push([[c[0] + cos(a) * q * r * 0.985, c[1] + y * r * 0.985, c[2] + sin(a) * q * r * 0.985], [cos(a) * q, y, sin(a) * q]]); } studs(S, r * 0.047, r * 0.05, mt.steel, 8); for (const [y, t] of [[0, 0.05], [0.62, 0.03]]) ringT(sqrt(1 - y * y) * r * 1.005, r * t, mt.gun, [c[0], c[1] + y * r, c[2]]); };
  const ram = (a, b, r = 0.13) => { const m = a.map((v, i) => lerp(v, b[i], 0.58)), d = unit(b.map((v, i) => v - a[i])); tube([a, m], r, mt.gun, true, 14); tube([m, b], r * 0.6, mt.zinc, true, 12); ringT(r * 1.02, r * 0.22, mt.orange, m, d); for (const q of [a, b]) lathe([[-r * 1.4, 0], [-r * 1.4, r * 1.25], [r * 1.4, r * 1.25], [r * 1.4, 0]], mt.steel, q, [0, 0, 1], 18); };
  const MOUND = {
    a: (x, z) => { const r = hypot(x, z), a = atan2(z, x), e = hexd(x, z) - 3.95; return 0.33 * exp_(-max(0, e) * 1.55) * (0.62 + 0.5 * sin(a * 2 + 2.4) + 0.2 * sin(a * 5 + 1)); },
    b: (x, z) => { const r = hypot(x, z), a = atan2(z, x), e = r - 4.15; return 0.46 * exp_(-max(0, e) * 1.7) * (0.92 + 0.28 * sin(a * 2 + 0.6) + 0.16 * sin(a * 5 + 3)); },
    c: (x, z) => { let h = 0.30 * exp_(-max(0, hypot(x, z) - 0.85) * 1.7); for (const a of LEGS) { const r = hypot(x - cos(a) * FT, z - sin(a) * FT); h = max(h, 0.40 * exp_(-max(0, r - 0.85) * 1.7) * (0.35 + 0.65 * sst(0.5, 0.95, r)) * (0.75 + 0.35 * sin(atan2(z - sin(a) * FT, x - cos(a) * FT) * 2 + a * 3))); } return h; },
  }[V];
  let pivotY = 0;

  // =============================================================================================== a: the Twin Tube
  function twinBase() {
    const ap = 4.12, sl = 0.38, ty = 1.0, W6 = (k) => k * PI / 3, T3 = (a) => [-sin(a), 0, cos(a)];
    solid((x, y, z) => { const a = atan2(z, x), an = PI / 6 + Math.round((a - PI / 6) / (PI / 3)) * PI / 3, u = x * cos(an) + z * sin(an), t = -x * sin(an) + z * cos(an), b = Math.round(a / (PI / 3)) * PI / 3, v = x * cos(b) + z * sin(b), s = -x * sin(b) + z * cos(b), rv = (ap - sl * y) / 0.866;
      let d = smax((hexd(x, z) - (ap - sl * y)) * 0.935, y - ty, 0.12);
      d = smax(d, -rbox(t, y - 0.5, u - (ap - sl * 0.5), 1.36, 0.2, 0.2, 0.05), 0.05);
      d = smin(d, smax(rbox(s, y - 0.25, v - (rv - 0.44), 0.5, 0.96, 0.6, 0.07), (v - (rv - 0.44)) * 0.45 + y - 1.33, 0.06), 0.05);
      return d; }, mt.conc, [-5.4, -0.5, -4.9], [5.4, 1.45, 4.9]);
    const sn = 1 / hypot(1, sl);
    for (let k = 0; k < 6; k++) { const a = W6(k) + PI / 6, n = [cos(a) * sn, sl * sn, sin(a) * sn], u = [-cos(a) * sl * sn, sn, -sin(a) * sl * sn], at = (y, out, t = 0) => [cos(a) * (ap - sl * y + out) - sin(a) * t, y, sin(a) * (ap - sl * y + out) + cos(a) * t];
      box(2.6, 0.32, 0.06, mt.rubber, at(0.5, -0.17), u, T3(a)); box(2.34, 0.15, 0.08, mt.strip, at(0.5, -0.12), u, T3(a), 0.03).castShadow = false; for (const t of [-0.8, 0, 0.8]) box(0.07, 0.34, 0.1, mt.gun, at(0.5, -0.06, t), u, T3(a), 0.015); for (const t of [-0.6, 0.6]) light(...at(0.5, 0.42, t), TEAM, 0.55, 2.4);
      const b = W6(k), Y = (y) => (ap - sl * y) / 0.866 + 0.17, bn = unit([cos(b), sl / 0.866, sin(b)]), bu = unit([-cos(b) * sl / 0.866, 1, -sin(b) * sl / 0.866]), bp = (y, t = 0, o = 0) => [cos(b) * (Y(y) + o) - sin(b) * t, y, sin(b) * (Y(y) + o) + cos(b) * t];
      box(0.66, 1.0, 0.1, V === 'a' ? mt.side : mt.gun, bp(0.5), bu, T3(b)); box(2.75, 0.07, 0.34, mt.side, at(1.0, -0.33), [0, 1, 0], T3(a), 0.03); studs([[-0.24, 0.16], [0.24, 0.16], [-0.24, 0.84], [0.24, 0.84]].map(([t, y]) => [bp(y, t, 0.04), bn]), 0.055, 0.05, mt.steel);
      { const r = Y(1.2) - 0.52; ringT(0.15, 0.04, mt.steel, [cos(b) * r, 1.28, sin(b) * r], T3(b)); } }
    pivotY = race(1.06, 2.5, { m: smart({ top: '#59666d', ...arm3(0.9), seed: 23, silt: 0.6 }) });
    // on the deck behind the ring: bottles of air, a valve chest, a junction box with a light, a hatch at the front
    for (const k of [3, 4]) { const a = W6(k) + PI / 6, t = T3(a), c = [cos(a) * 3.42, 1.22, sin(a) * 3.42]; if (k === 4) flask(up(c, t, -0.95), up(c, t, 0.85), 0.21); else { box(1.0, 0.42, 0.42, mt.gun, up(c, t, 0.1), [0, 1, 0], t); wheel(up([c[0], c[1] + 0.32, c[2]], t, -0.1), [0, 1, 0], 0.16, mt.bronze); box(0.3, 0.05, 0.24, mt.small, up([c[0], c[1] + 0.22, c[2]], t, 0.38), [0, 1, 0], t); } }
    { const a = PI / 2, c = [cos(a) * 3.42, 1.02, sin(a) * 3.42]; for (const s of [-1, 1]) box(0.7, 0.05, 0.44, mt.gun, [s * 0.95, 1.02, 3.42]); for (let i = -4; i <= 4; i++) box(0.05, 0.03, 0.42, mt.steel, [i * 0.14 * 2 * 0.98 + (i < 0 ? -0.25 : i > 0 ? 0.25 : 0) * 0, 1.05, 3.42], null, null, 0.01); }
    // the feed: an armoured cable out of a gland in one face, away across the silt; anodes
    { const a = PI * 5 / 6, n = [cos(a), 0, sin(a)], t = T3(a), g = up([n[0] * 3.98, 0.42, n[2] * 3.98], t, 1.62 * 0); lathe([[0, 0.3], [0.18, 0.3], [0.24, 0.22], [0.5, 0.2], [0.5, 0]], mt.steel, up(up(g, n, -0.16), t, -0.0), n, 24); tube([up(g, n, 0.1), up([g[0], 0.36, g[2]], n, 0.7), up([g[0], 0.12, g[2]], up(n, t, 0.5), 1.2), HERO ? [-5.6, 0.1, 4.6] : [-4.75, 0.02, 3.75], HERO ? [-6.6, 0.02, 6.4] : [-4.9, -0.25, 4.4], ...(HERO ? [[-8.8, 0.0, 8.6]] : [])], 0.13, mt.rubber, true, 12); }
    for (const [k, t] of [[1, -1.75], [1, 1.75], [0, 1.7], [5, -1.7]]) { const a = W6(k) + PI / 6, y = 0.42; box(0.13, 0.42, 0.1, mt.zinc, [cos(a) * (ap - sl * y + 0.03) - sin(a) * t, y, sin(a) * (ap - sl * y + 0.03) + cos(a) * t], [-cos(a) * sl, 1, -sin(a) * sl], T3(a), 0.035); }
  }
  function twinHead() {
    const TY = 2.3, ZT = 1.6, r = 0.9, rb = 0.72, X0 = -3.35, X1 = 4.25, k = 0.5, cs = 1 / hypot(1, k), ZC = 2.86;
    const paint = smart({ top: '#6f8089', ...arm3(1.1, 0.8), wear: 0.85, silt: 0.45, seed: 31, chalk: 0.4 });
    lathe([[0, 2.3], [0.06, 2.42], [0.26, 2.42], [0.34, 2.32], [0.34, 0]], mt.gun, [0, 0, 0], 'y', 64); studs(circle(28, 2.2, (x, z) => [[x, 0.34, z], [0, 1, 0]]), 0.05, 0.05, mt.steel);
    // the floor plate and the two side frames, one casting: a flanged triangle, a hand hole through it, a boss for the trunnion
    const nx = 0.871, ny = 0.491, prof = (x, y) => { let d = smax(0.3 - y, abs(x) * nx + y * ny - 1.80, 0.12); d = smax(d, y - TY - 0.25, 0.2); d = smin(d, hypot(x, y - TY) - 0.86, 0.12); return smax(d, -(hypot(x, (y - 1.2) * 1.05) - 0.36), 0.05); };
    solid((x, y, z) => { const a = abs(z) - ZC, p = prof(x, y); let d = smax(p, abs(a) - 0.13, 0.05); d = min(d, smax(smax(p, -(p + 0.17), 0.04), abs(a) - 0.23, 0.05)); d = smin(d, smax(rbox(x, y - 0.47, z, 2.15, 0.15, ZC + 0.24, 0.06), abs(x) + abs(z) - 4.25, 0.06), 0.1); d = min(d, cylX(z > 0 ? z : -z, x, y - TY, ZC - 0.3, ZC + 0.3, 0.66, 0.05)); return d; }, paint, [-2.4, 0.1, -3.4], [2.4, TY + 1.05, 3.4]);
    box(3.6, 0.03, 0.9, mt.gun, [0, 0.63, 0], null, null, 0.01); for (let i = -8; i <= 8; i++) box(0.05, 0.03, 0.86, mt.steel, [i * 0.2, 0.655, 0], null, null, 0.01); for (const s of [-1, 1]) { studs([-1.7, -1.1, -0.5, 0.5, 1.1, 1.7].map((x) => [[x, 0.62, s * 2.45], [0, 1, 0]]), 0.06, 0.06, mt.steel);
      lathe([[0, 0.6], [0.1, 0.6], [0.16, 0.52], [0.16, 0.34], [0.1, 0.32], [0.1, 0]], mt.steel, [0, TY, s * (ZC + 0.28)], [0, 0, s], 40); ringT(0.43, 0.045, mt.ring, [0, TY, s * (ZC + 0.45)], [0, 0, 1], false); light(0, TY, s * (ZC + 0.8), TEAM, 0.5, 2.2); lathe([[0, 0.22], [0.12, 0.2], [0.14, 0.12], [0.14, 0]], mt.gun, [0, TY, s * (ZC + 0.36)], [0, 0, s], 6); }
    for (const s of [-1, 1]) 0;
    G = tip(TY); G.name = 'cradle';
    // the cradle: a spine between the tubes and a heavy crosspiece they are bedded in
    solid((x, y, z) => { let d = smin(rbox(x - 0.3, y + 0.42, z, 2.9, 0.26, 0.46, 0.08), rbox(x, y + 0.02, z, 0.62, 0.62, 2.5, 0.1), 0.2); d = smin(d, rbox(x - 1.5, y + 0.1, z, 0.75, 0.3, 0.6, 0.1), 0.2); for (const q of [-1.95, 2.35]) d = smin(d, rbox(x - q, y + 0.2, z, 0.2, 0.55, 1.0, 0.06), 0.08); return smax(d, -(min(hypot(y, z - ZT), hypot(y, z + ZT)) - 0.93), 0.05); }, mt.gun, [-3.0, -0.95, -2.75], [3.5, 0.85, 2.75]);
    // the tubes: one long casing with its bands, a loading door on its back, flood slots, the mouth cut on a slant so the nose shows
    for (const [i, s] of [[0, 1], [1, -1]]) { const z0 = s * ZT, empty = SET || (FIRE && i === 0);
      const pm = smart({ top: '#8497a0', low: '#8a4632', line: '#c9c6b0', boot: -0.36, ...roll(armour, [4, 4], r, [0, z0]), wear: 0.75, chalk: 0.34, foul: 0.26, rust: 0.24, silt: 0.42, chip: 0.4, seed: 40 + i * 9 });
      solid((x, y, zz) => { const z = zz - z0, rr = hypot(y, z), xs = x + y * k, a = abs(atan2(z, y)); let d = cylX(x, y, z, X0, X1 + 1, r, 0.06);
        for (const [q, w, dr] of [[X0, 0.34, 0.12], [-2.12, 0.34, 0.08], [-0.62, 1.24, 0.05]]) d = min(d, cylX(x, y, z, q, q + w, r + dr, 0.04));
        d = min(d, max(cylX(x, y, z, X0 + 1, X1 + 1, r + 0.15, 0.05), (X1 - 0.62 - xs) * cs));
        d = smin(d, max(rr - r - 0.07, a * rr - 0.52, abs(x + 1.36) - 0.5), 0.03);
        for (let q = 0; q < 5; q++) d = smax(d, -max(abs(x - 0.95 - q * 0.21) - 0.05, abs(a - 1.0) * r - 0.26, r - 0.1 - rr), 0.02);
        d = smax(d, (xs - X1) * cs, 0.045); return smax(d, -max(rr - rb, 1.2 - x), 0.035); }, pm, [X0 - 0.15, -1.15, z0 - 1.15], [X1 + 0.75, 1.15, z0 + 1.15], H * 0.72); lathe([[2.2, r - 0.02], [2.2, r + 0.08], [2.48, r + 0.08], [2.48, r - 0.02]], mt.band, [0, 0, z0], 'x', 64);
      for (const [q0, q1, h] of [[-0.56, 0.56, 0.085], [X0 + 0.05, X0 + 0.29, 0.15]]) lathe([[q0, r - 0.02], [q0, r + h], [q1, r + h], [q1, r - 0.02]], mt.side, [0, 0, z0], 'x', 64); // (its side's paint)
      lathe([[1.22, 0], [1.22, rb]].reverse(), mt.black, [0, 0, z0], 'x', 28); if (empty) { lathe([[1.25, rb - 0.012], [X1 - 0.55, rb - 0.012]].reverse(), mt.black, [0, 0, z0], 'x', 36); for (const q of [1.7, 2.3, 2.9, 3.4]) lathe([[q, rb + 0.01], [q, rb - 0.05], [q + 0.1, rb - 0.05], [q + 0.1, rb + 0.01]], mt.gun, [0, 0, z0], 'x', 36); } else torpedo(X1 + 0.62, 0, z0, 0.64, 3.4);
      if (SET) { const g = new THREE.Group(), was = G; G.add(g); G = g; torpedo(X1 + 0.62, 0, z0, 0.64, 3.4); G = was; NOSES[i] = g; }
      mouth(X1 + 0.5, 0, z0);
      const at = (x, a, h = 0) => { const q = ray([x, cos(a) * 1.6, z0 + sin(a) * 1.6], [0, -cos(a), -sin(a)]); return up(q, nrm(q), h); };
      for (const [x0, x1] of [[-1.62, -0.72], [0.74, 2.1], [2.62, 2.98]]) { const P = []; for (let q = 0; q <= 4; q++) P.push(at(lerp(x0, x1, q / 4), s * 0.68)); strip(P, 0.06, 0.4); }
      for (const [x, a] of [[-1.72, 0.42], [-1.0, 0.42], [-1.72, -0.42], [-1.0, -0.42]]) { const q = at(x, a * 1.15), n = nrm(q); box(0.16, 0.08, 0.12, mt.steel, up(q, n, 0.02), n, [1, 0, 0], 0.02); } { const q = at(-1.36, 0); tube([[-1.56, q[1] - 0.02, z0], [-1.54, q[1] + 0.13, z0], [-1.18, q[1] + 0.13, z0], [-1.16, q[1] - 0.02, z0]], 0.035, mt.steel, true, 8, 0.1); }
      studs(circle(18, r + 0.075, (y, z) => [[X1 - (y) * k - 0.02, y, z0 + z], [1, k, 0]]), 0.04, 0.04, mt.steel);
      // the breech: a dished door with its wheel, dogs round it, an air pipe
      lathe([[-0.66, 0], [-0.64, 0.34], [-0.52, 0.62], [-0.3, 0.82], [-0.1, 0.9], [0.02, 0.9]], paint, [X0, 0, z0], 'x', 48, { crease: 0.4 }); wheel([X0 - 0.86, 0, z0], [1, 0, 0], 0.42, mt.orange); cyl(0.1, 0.34, mt.steel, [X0 - 0.9, 0, z0], 'x', 14); for (let q = 0; q < 8; q++) { const a = q * PI / 4 + 0.39; box(0.3, 0.16, 0.2, mt.steel, [X0 - 0.08, cos(a) * 0.96, z0 + sin(a) * 0.96], [0, cos(a), sin(a)], [1, 0, 0], 0.03); }
      tube([[-2.85, 0.42, s * 0.3], [-3.15, 0.75, s * 0.42], [-3.2, 0.85, s * 0.9], [-3.18, 0.88, s * 1.2]], 0.075, mt.rubber); }
    // between them: two bottles of air, the sonar ball in its ring, the lamp out in front
    for (const s of [-1, 1]) flask([-2.75, 0.24, s * 0.33], [-0.55, 0.24, s * 0.33], 0.29); box(0.2, 0.5, 1.0, mt.gun, [-0.42, 0.05, 0]);
    ball([1.5, 0.74, 0], 0.82); lathe([[-0.18, 0.72], [-0.18, 0.9], [-0.1, 0.96], [0.08, 0.96], [0.14, 0.9], [0.14, 0.78]], mt.gun, [1.5, 0.42, 0], 'y', 48); ringT(0.93, 0.045, mt.ring, [1.5, 0.6, 0], [0, 1, 0], false); light(1.5, 1.7, 0, '#bfe6f5', 0.9, 2.8); light(1.5, 0.7, 0, TEAM, 0.35, 1.8);
    lamp([3.35, -0.12, 0], 0.46, [0.98, HERO ? -0.42 : -0.1, 0]); lathe([[-0.95, 0.3], [-0.6, 0.42]], mt.gun, [3.35, -0.2, 0], 'x', 24);
    G = head; const c = cos(EL), sn = sin(EL), w = (x, y) => [x * c - y * sn, TY + x * sn + y * c]; for (const s of [-1, 1]) ram([1.3, 0.72, s * 0.5], [...w(2.35, -0.6), s * 0.5], 0.15); bellows([[-1.5, 0.6, 0], [-1.9, 1.0, 0], [...w(-1.9, -0.95), 0], [...w(-1.6, -0.6), 0]], 0.3, 7);
  }

  // =============================================================================================== b: the Rotary
  const RODS = 12, rodA = (i) => (i + 0.5) / RODS * PI * 2;
  function rotaryBase() {
    const skin = smart({ top: '#5c6b73', low: '#84412f', line: '#c9c6b0', boot: 0.34, ...arm3(0.8), wear: 0.8, chalk: 0.34, foul: 0.36, rust: 0.4, silt: 0.7, seed: 52 });
    // the caisson: a drum with a flange at head and foot, a socket for every rod grown out of its wall
    solid((x, y, z) => { const r = hypot(x, z), a = atan2(z, x), b = (Math.floor(a / (PI * 2) * RODS) + 0.5) / RODS * PI * 2, v = x * cos(b) + z * sin(b), s = -x * sin(b) + z * cos(b);
      let d = cylX(y, r, 0, -1, 0.86, 3.42, 0.1); d = smin(d, cylX(y, r, 0, 0.62, 0.86, 3.62, 0.06), 0.05); d = smin(d, cylX(y, r, 0, -1, 0.16, 3.72, 0.06), 0.1);
      const L0 = 3.55, tl = 0.52, u = (v - L0) * cos(tl) - (y - 0.1) * sin(tl), h = (v - L0) * sin(tl) + (y - 0.1) * cos(tl); d = smin(d, max(hypot(u, s) - 0.36, h - 0.72, -h - 0.7), 0.22); return d; }, skin, [-4.5, -0.45, -4.5], [4.5, 1.1, 4.5]);
    const ax = 0.52, D = (a) => [cos(a) * sin(ax), cos(ax), sin(a) * sin(ax)], P0 = (a, h) => [cos(a) * (3.55 + (h + 0.1 * 0) * sin(ax)), 0.1 + h * cos(ax), sin(a) * (3.55 + h * sin(ax))];
    // the crown: a hydrophone in every socket: a sealed foot, a steel stem, a ribbed rubber head with a pale cap and a team band
    for (let i = 0; i < RODS; i++) { const a = rodA(i), n = D(a), p = P0(a, 0); lathe([[0.7, 0.3], [0.74, 0.34], [0.84, 0.34], [0.9, 0.26], [0.9, 0]], mt.gun, p, n, 20); lathe([[0.86, 0.13], [1.4, 0.12], [1.4, 0]], mt.steel, p, n, 16);
      const pr = [[1.2, 0.1], [1.22, 0.19]]; for (let k = 0; k < 9; k++) pr.push([1.28 + k * 0.14, 0.205], [1.335 + k * 0.14, 0.155]); pr.push([2.52, 0.2]); lathe(pr, mt.rubber, p, n, 20, { crease: 0.3, e: 0.005 }); lathe([[2.46, 0.2], [2.48, 0.225], [2.55, 0.225], [2.57, 0.2]], mt.dim, p, n, 20, { cast: false }); lathe([[2.55, 0.2], [2.72, 0.19], [2.86, 0.13], [2.92, 0.05], [2.93, 0]], mt.rubber, p, n, 20, { crease: 0.9 }); lathe([[1.16, 0.12], [1.18, 0.2], [1.28, 0.2]], mt.cream, p, n, 20); light(...up(p, n, 2.2), TEAM, 0.13, 1.6);
      const b = rodA(i + 1), q = P0(b, 0), nb = D(b), A = up(p, n, 1.02), B = up(q, nb, 1.02), m = A.map((v, j) => (v + B[j]) / 2); m[1] -= 0.36; tube([A, m, B], 0.05, mt.rubber, true, 6); }
    studs(circle(48, 3.52, (x, z) => [[x, 0.86, z], [0, 1, 0]]), 0.05, 0.05, mt.steel);
    // the deck between the wall and the ring: grating, a hatch, a junction box
    pivotY = race(0.92, 2.42, { m: mt.gun });
    { const a = -2.1, c = [cos(a) * 3.2, 0.95, sin(a) * 3.2]; box(0.7, 0.34, 0.42, mt.gun, c, [0, 1, 0], [-sin(a), 0, cos(a)]); box(0.4, 0.05, 0.18, mt.small, [c[0], 1.13, c[2]], [0, 1, 0], [-sin(a), 0, cos(a)]); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, n = [cos(a), 0, sin(a)], t = [-sin(a), 0, cos(a)]; box(0.9, 0.2, 0.06, mt.rubber, up([0, 0.46, 0], n, 3.44), [0, 1, 0], t); box(0.76, 0.1, 0.08, mt.strip, up([0, 0.46, 0], n, 3.46), [0, 1, 0], t).castShadow = false; light(...up([0, 0.5, 0], n, 3.9), TEAM, 0.3, 1.8); }
    { const a = 2.62, n = [cos(a), 0, sin(a)]; tube([[n[0] * 3.4, 0.3, n[2] * 3.4], [n[0] * 4.1, 0.24, n[2] * 4.1], [n[0] * 4.7, 0.06, n[2] * 4.7 + 0.3], [n[0] * 5.3, HERO ? 0.08 : -0.25, n[2] * 5.3 + 0.8], ...(HERO ? [[n[0] * 7, 0.02, n[2] * 7 + 2.4], [n[0] * 9, 0.0, n[2] * 9 + 3]] : [])], 0.13, mt.rubber, true, 12); }
  }
  function rotaryHead() {
    const TY = 2.62, RC = 1.44, r = 0.68, rb = 0.56, ZA = 2.62, XF = 2.15, XM = 2.95, XB = -1.95, EF = 1;
    const paint = smart({ top: '#73868f', ...arm3(1.1, 0.8), wear: 0.95, silt: 0.5, seed: 61, chalk: 0.4 }), drumM = smart({ top: '#8b9688', low: '#8b9688', ...roll(armour, [4, 4], 1.9, [0, 0]), wear: 0.85, chalk: 0.32, foul: 0.26, rust: 0.34, silt: 0.36, chip: 0.6, seed: 66 });
    // the yoke: a thick swivel disc running up into two arms, a boss at the head of each
    const arm = (x, y) => { let d = smax(abs(x) * 0.93 + y * 0.37 - 1.98, 0.2 - y, 0.15); d = smax(d, y - TY - 0.1, 0.3); return smin(d, hypot(x, y - TY) - 0.92, 0.2); };
    solid((x, y, z) => { const a = abs(z), p = arm(x, y); let d = smax(p, abs(a - ZA) - 0.29, 0.1); d = smax(d, -max(-(p + 0.24) * -1, ZA + 0.17 - a, hypot(x, y - TY) * -1 + 0.98), 0.04); d = smin(d, cylX(y, x, z, 0.0, 0.52, 2.62, 0.12), 0.5); d = min(d, cylX(a, x, y - TY, ZA - 0.42, ZA + 0.4, 0.7, 0.05)); return d; }, paint, [-2.85, -0.05, -3.2], [2.85, TY + 1.1, 3.2]);
    for (const s of [-1, 1]) { lathe([[0, 0.62], [0.1, 0.62], [0.16, 0.54], [0.16, 0.36], [0.1, 0.34], [0.1, 0]], mt.steel, [0, TY, s * (ZA + 0.38)], [0, 0, s], 40); ringT(0.45, 0.05, mt.ring, [0, TY, s * (ZA + 0.55)], [0, 0, 1], false); light(0, TY, s * (ZA + 0.9), TEAM, 0.55, 2.4); lathe([[0, 0.22], [0.12, 0.2], [0.14, 0.12], [0.14, 0]], mt.gun, [0, TY, s * (ZA + 0.46)], [0, 0, s], 6);
      for (const q of [-1, 1]) { const P = []; for (let i = 0; i <= 5; i++) { const y = lerp(0.95, TY - 0.55, i / 5); P.push([q * (1.98 - y * 0.37) / 0.93 + q * 0.0, y, s * (ZA + 0.0)]); } strip(P, 0.055, 0.3); } studs([-1.2, -0.6, 0, 0.6, 1.2].map((x) => [[x, 0.52, s * 1.95], [0, 1, 0]]), 0.06, 0.06, mt.steel); }
    studs(circle(26, 2.4, (x, z) => [[x, 0.5, z], [0, 1, 0]]).filter(([p]) => abs(p[2]) < 1.9), 0.055, 0.06, mt.steel);
    for (const q of [-1, 1]) { box(1.15, 0.05, 1.5, mt.gun, [q * 1.62, 0.535, 0], null, null, 0.02); for (let i = -3; i <= 3; i++) box(0.05, 0.035, 1.42, mt.steel, [q * 1.62 + i * 0.16, 0.57, 0], null, null, 0.01); } hatch([0.55, 0.52, 0], [0, 1, 0], 0.3);
    G = tip(TY); G.name = 'cradle';
    const tc = Array.from({ length: 6 }, (_, i) => [cos(i * PI / 3) * RC, sin(i * PI / 3) * RC]);
    const drum = (x, y, z) => { let q = 9, w = 9; const a = atan2(z, y), i = Math.round(a / (PI / 3)), c = i * PI / 3, dy = y - cos(c) * RC, dz = z - sin(c) * RC; q = hypot(dy, dz); w = hypot(y, z);
      let d = smin(cylX(x, dy, dz, XB, XM, r, 0.05), cylX(x, y, z, XB, XF - 0.1, 1.42, 0.05), 0.1);
      const lobe = smin(q - r - 0.085, w - 1.86, 0.3); for (const [x0, x1] of [[XB, XB + 0.3], [-0.2, 0.2], [XF - 0.3, XF]]) d = min(d, smax(lobe, abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, 0.05));
      d = min(d, cylX(x, dy, dz, XM - 0.26, XM, r + 0.045, 0.04)); for (let k = 0; k < 3; k++) for (const s of [0.62, -1.42]) d = smax(d, -max(abs(x - s - k * 0.24) - 0.05, abs(a - c) * w - 0.24, 2.02 - w), 0.02);
      return smax(d, -max(q - rb, 0.6 - x), 0.035); };
    solid(drum, drumM, [XB - 0.1, -2.35, -2.35], [XM + 0.1, 2.35, 2.35]);
    tc.forEach(([y, z], i) => { const e = FIRE && i === EF; lathe([[0.62, 0], [0.62, rb]].reverse(), mt.black, [0, y, z], 'x', 24); if (e) { lathe([[0.65, rb - 0.012], [XM - 0.12, rb - 0.012]].reverse(), mt.black, [0, y, z], 'x', 32); for (const q of [1.1, 1.7, 2.3]) lathe([[q, rb + 0.01], [q, rb - 0.045], [q + 0.09, rb - 0.045], [q + 0.09, rb + 0.01]], mt.gun, [0, y, z], 'x', 32); } else torpedo(XM + 0.66, y, z, 0.5, 2.8); mouth(XM + 0.35, y, z); studs(circle(10, r - 0.055, (a, b) => [[XM - 0.01, y + a, z + b], [1, 0, 0]]), 0.03, 0.035, mt.steel); });
    // team light down the flutes between the tubes, on the side that looks up
    for (const a of [PI / 6, -PI / 6, PI / 2, -PI / 2]) for (const [x0, x1] of [[XB + 0.42, -0.32], [0.32, XF - 0.42]]) { const P = []; for (let i = 0; i <= 4; i++) P.push(ray([lerp(x0, x1, i / 4), cos(a) * 3, sin(a) * 3], [0, -cos(a), -sin(a)])); strip(P, 0.065, abs(a) < 1 ? 0.4 : 0.2, 2.2); }
    // the hub: the lamp looks out of the middle of the ring of mouths; behind, the ratchet and the flat loading hatch
    lathe([[XF - 0.05, 0.72], [XF + 0.1, 0.72], [XF + 0.16, 0.64], [XF + 0.16, 0]], mt.steel, [0, 0, 0], 'x', 40); lamp([XF + 0.82, 0, 0], 0.5, [1, HERO ? -0.3 : -0.06, 0]);
    lathe([[XB - 0.34, 0], [XB - 0.34, 1.5], [XB, 1.5]], mt.steel, [0, 0, 0], 'x', 48); add(mergeGeometries(Array.from({ length: 18 }, (_, i) => { const a = i * PI / 9; return rawBox(0.26, 0.24, 0.26, [XB - 0.19, cos(a) * 1.56, sin(a) * 1.56], [0, cos(a + 0.5), sin(a + 0.5)], [1, 0, 0], 0.03); })), mt.steel);
    const X2 = XB - 0.62, oc = (y, z) => max(abs(y), abs(z), (abs(y) + abs(z)) * 0.7071 * 1.0);
    solid((x, y, z) => { const o = oc(y, z); let d = smax(o - 2.02, abs(x - X2) - 0.2, 0.05); d = min(d, smax(max(o - 1.62, 0), abs(x - X2 + 0.1) - 0.2, 0.05)); d = smax(d, -max(abs(o - 1.5) - 0.045, x - X2 + 0.22), 0.02); return d; }, paint, [X2 - 0.5, -2.3, -2.3], [X2 + 0.4, 2.3, 2.3]);
    { const e = [[0, 1], [0.7071, 0.7071], [1, 0], [0.7071, -0.7071], [0, -1], [-0.7071, -0.7071], [-1, 0], [-0.7071, 0.7071]]; e.forEach(([cy, cz], i) => { const u = [0, -cz, cy]; const g = new THREE.BoxGeometry(1.34, 0.42, 0.02), U = g.attributes.uv; for (let q = 0; q < U.count; q++) U.setXY(q, U.getX(q) * 1.7, U.getY(q) * 0.45); g.applyMatrix4(M4([X2, cy * 2.025, cz * 2.025], [1, 0, 0], u)); g.applyMatrix4(new THREE.Matrix4()); add(g, i % 2 ? mt.gun : haz, false); if (i % 2) box(0.5, 0.2, 0.34, mt.steel, [X2 - 0.08, cy * 1.95, cz * 1.95], [0, cy, cz], [1, 0, 0]); }); }
    wheel([X2 - 0.62, 0, 0], [1, 0, 0], 0.66, mt.orange); cyl(0.16, 0.42, mt.steel, [X2 - 0.66, 0, 0], 'x', 18); studs(circle(14, 1.22, (y, z) => [[X2 - 0.29, y, z], [-1, 0, 0]]), 0.055, 0.05, mt.steel); for (const y of [-0.8, 0.8]) lathe([[-0.3, 0], [-0.3, 0.16], [0.3, 0.16], [0.3, 0]], mt.steel, [X2 - 0.12, y, -1.98], 'y', 18);
    for (const s of [-1, 1]) { box(2.3, 0.24, 0.2, mt.gun, [X2 + 1.25, -0.05, s * 2.2], null, null, 0.04); lathe([[0, 0], [0, 0.4], [0.24, 0.4], [0.24, 0]], mt.gun, [0, 0, s * 2.2 - 0.12], [0, 0, 1], 28); }
    // the loading tray under the hatch, its rollers, its lips striped
    box(1.5, 0.12, 1.5, mt.gun, [X2 - 0.95, -1.5, 0]); for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(1.5, 0.32, 0.1), U = g.attributes.uv; for (let q = 0; q < U.count; q++) U.setXY(q, U.getX(q) * 1.6, U.getY(q) * 0.35); g.translate(X2 - 0.95, -1.36, s * 0.76); add(g, haz); } for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.09, 0.09, 1.36, 12); g.rotateX(PI / 2); g.translate(X2 - 0.42 - i * 0.28, -1.38, 0); add(g, mt.zinc); }
    light(X2 - 1.2, 1.6, 0, '#bfe6f5', 0.9, 3.0); G = head;
    bellows([[-1.6, 0.5, 0.9], [-1.9, 0.9, 1.0], [-1.7, 1.4, 1.2]], 0.24, 6); 
  }

  // =============================================================================================== c: the Sentinel
  const LEGS = [PI / 6 + 0.02, PI * 5 / 6 - 0.02, -PI / 2], FT = 4.72; 
  function sentryBase() {
    const paint = smart({ top: '#8d9893', low: '#84412f', line: '#c9c6b0', boot: 0.62, ...arm3(1.1, 0.7), wear: 0.95, chalk: 0.34, foul: 0.34, rust: 0.38, silt: 0.55, seed: 72 });
    // three legs cast in one with the hub: a thigh out to the knee, a shin down to the foot, a strut under each
    solid((x, y, z) => { const a = atan2(z, x); let L_ = 0, m = 9; for (let i = 0; i < 3; i++) { const e = abs(atan2(sin(a - LEGS[i]), cos(a - LEGS[i]))); if (e < m) { m = e; L_ = i; } } const c = cos(LEGS[L_]), s = sin(LEGS[L_]), u = x * c + z * s, w = -x * s + z * c, r = hypot(x, z);
      let d = cylX(y, r, 0, 0.86, 1.86, 1.72, 0.12); d = smin(d, bbeam(u, y, w, [1.0, 1.42], [3.75, 1.56], 0.44, 0.34, 0.62, 0.44, 0.08), 0.22); d = smin(d, bbeam(u, y, w, [3.58, 1.76], [FT, 0.12], 0.36, 0.26, 0.42, 0.36, 0.07), 0.12);
      d = smin(d, bbeam(u, y, w, [1.05, 0.5], [3.35, 1.25], 0.14, 0.12, 0.2, 0.18, 0.04), 0.1); d = smin(d, cylX(y, u - FT, w, -0.2, 0.22, 0.86, 0.07), 0.14); d = smax(d, -bbeam(u, y, abs(w) - 0.62, [1.95, 1.5], [3.1, 1.52], 0.2, 0.16, 0.1, 0.24, 0.04), 0.04);
      d = smin(d, cylX(y, r, 0, -0.6, 0.95, 0.95, 0.05), 0.12); return d; }, paint, [-5.4, -0.4, -5.9], [5.4, 2.1, 3.7]);
    LEGS.forEach((a, i) => { const n = [cos(a), 0, sin(a)], t = [-sin(a), 0, cos(a)], q = (u, y, w = 0) => [n[0] * u + t[0] * w, y, n[2] * u + t[2] * w];
      for (const s of [-1, 1]) { lathe([[0, 0], [0, 0.36], [0.1, 0.36], [0.14, 0.3], [0.14, 0]], mt.steel, q(3.66, 1.55, s * 0.42), t.map((v) => v * s), 28); ringT(0.2, 0.04, mt.ring, q(3.66, 1.55, s * 0.57), t, false); ram(q(1.55, 0.62, s * 0.34), q(3.3, 0.86, s * 0.34), 0.11); }
      strip([2.0, 2.3, 2.6, 2.9, 3.25].map((u) => ray(q(u, 4), [0, -1, 0])), 0.065, 0.45);
      studs(circle(8, 0.68, (x, z) => [[n[0] * FT + x, 0.22, n[2] * FT + z], [0, 1, 0]]), 0.07, 0.08, mt.steel); 
      box(0.5, 0.5, 0.08, mt.zinc, q(4.38, 0.82), unit([-n[0] * 0.55, 1, -n[2] * 0.55]), t, 0.03);
      const b = LEGS[(i + 1) % 3], A = [n[0] * 2.7, 0.92, n[2] * 2.7], B = [cos(b) * 2.7, 0.92, sin(b) * 2.7]; tube([A, B], 0.09, mt.steel, true, 12); for (const e of [0.12, 0.88]) ringT(0.1, 0.05, mt.orange, A.map((v, j) => lerp(v, B[j], e)), unit(B.map((v, j) => v - A[j]))); });
    // the pile it is screwed down with
    lathe([[-0.5, 1.12], [0.36, 1.12], [0.44, 1.04], [0.44, 0.9]], mt.gun, [0, 0, 0], 'y', 40); studs(circle(12, 1.02, (x, z) => [[x, 0.44, z], [0, 1, 0]]), 0.05, 0.05, mt.steel);
    for (let i = 0; i < 3; i++) { const a = LEGS[i] + PI / 3, n = [cos(a), 0, sin(a)], t = [-sin(a), 0, cos(a)]; box(1.0, 0.24, 0.07, mt.rubber, up([0, 1.36, 0], n, 1.71), [0, 1, 0], t); box(0.84, 0.11, 0.1, mt.strip, up([0, 1.36, 0], n, 1.73), [0, 1, 0], t).castShadow = false; light(...up([0, 1.3, 0], n, 2.3), TEAM, 0.6, 2.8); }
    pivotY = race(1.86, 1.5, { m: mt.gun, haz: false });
    tube([[0.6, 0.6, 0.75], [1.0, 0.3, 1.6], [1.0, 0.12, 2.5], HERO ? [0.4, 0.1, 4.0] : [0.6, 0.02, 3.3], HERO ? [1.4, 0.04, 6.0] : [0.3, -0.25, 3.9], ...(HERO ? [[4.0, 0.02, 9.0]] : [])], 0.12, mt.rubber, true, 12);
  }
  function sentryHead() {
    const paint = smart({ top: '#a3aca6', ...arm3(1.45, 0.6), wear: 0.95, silt: 0.4, seed: 81, chalk: 0.35, chip: 0.7, foul: 0.2 }), ZB = 3.62, XBAR = 1.32, YB = 1.44, xb = (a) => XBAR - 0.62 * (a / ZB) * (a / ZB), GZ = [2.2, 3.17], GY = 0.36, GX = 0.15;
    const S0 = tip(0, HERO ? 6 * PI / 180 : 0); G = S0;
    // the dome: a squat turned shell in eight plates, a skirt, the brow bar grown out of it, a stub wing each side for the tubes
    solid((x, y, z) => { const r = hypot(x + 0.12, z), a = atan2(z, x + 0.12), k0 = hypot((x + 0.12) / 2.3, (y - 0.3) / 1.74, z / 2.2), dm = k0 < 1e-3 ? -1.7 : k0 * (k0 - 1) / hypot((x + 0.12) / 5.29, (y - 0.3) / 3.03, z / 4.84); let d = smax(dm, 0.05 - y, 0.1); d = smin(d, cylX(y, r, 0, 0.02, 0.5, 2.36, 0.08), 0.1);
      const f = abs(((a / (PI / 4)) % 1 + 1) % 1 - 0.5) * (PI / 4) * r; d = min(d, max(dm - 0.075, f - 0.13, 0.86 - r, 0.3 - y)); d = min(d, max(dm - 0.085, abs(r - 0.98) - 0.14, 1 - y));
      const q = abs(z), c = min(q, ZB), px = x - xb(c), dz = max(q - ZB, 0), hw = lerp(0.62, 0.5, c / ZB), hh = lerp(0.46, 0.36, c / ZB); const bd = (pow(pow(abs(px) / hw, 3.2) + pow(abs(y - YB) / hh, 3.2) + pow(dz / 0.22, 3.2), 1 / 3.2) - 1) * min(hw, hh) * 0.8; d = smin(d, bd, 0.34);
      d = smin(d, rbox(x - GX + 0.2, y - GY, q, 0.62, 0.3, 3.12, 0.1), 0.3); for (const g of GZ) d = smax(d, -(hypot(y - GY, q - g) - 0.55), 0.05);
      d = smax(d, -caps(x, y, z, [1.95, 0.66, 0], [4, 0.6, 0], 0.62), 0.08); return d; }, paint, [-2.7, -0.05, -4.3], [2.75, 2.2, 4.3]);
    lathe([[-0.02, 2.2], [0.04, 2.44], [0.2, 2.46], [0.26, 2.38]], mt.gun, [-0.12, 0, 0], 'y', 72); { const P = []; for (let i = 0; i <= 26; i++) { const a = lerp(0.75, 2 * PI - 0.75, i / 26); P.push(ray([-0.12 + cos(a) * 4, 0.42, sin(a) * 4 * 0.97], [-cos(a), 0, -sin(a)])); } }
    // the sonar bar: black staves set round its brow from end to end, a steel band over every fifth, an ear at each tip
    { const nz = 300, ne = 14, P = [], I = [], A = []; const at = (z, e, h) => { const a = abs(z), hw = lerp(0.62, 0.5, a / ZB) + h, hh = lerp(0.46, 0.36, a / ZB) + h, q = pow(pow(abs(cos(e)) / hw, 3.2) + pow(abs(sin(e)) / hh, 3.2), -1 / 3.2); return [xb(a) + cos(e) * q, YB + sin(e) * q, z]; };
      for (let i = 0; i <= nz; i++) for (let j = 0; j <= ne; j++) { const z = lerp(-3.4, 3.4, i / nz), e = lerp(-0.75, 1.02, j / ne), ed = i === 0 || i === nz || j === 0 || j === ne; P.push(...at(z, e, ed ? -0.05 : 0.055 + 0.055 * pow(abs(sin(z * PI / 0.2)), 0.7))); A.push(0, 0.5 * pow(1 - abs(sin(z * PI / 0.2)), 3)); if (i < nz && j < ne) { const o = i * (ne + 1) + j; I.push(o, o + ne + 1, o + 1, o + 1, o + ne + 1, o + ne + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCv', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); g.computeVertexNormals(); add(g, smart({ top: '#20272b', metal: 0.1, rough: 0.5, chalk: 0.1, foul: 0.1, rust: 0, silt: 0.1, chip: 0, wear: 0, seed: 77, side: THREE.DoubleSide, env: 0.3 }));
      for (const z of [-3.42, -2.3, -1.15, 0, 1.15, 2.3, 3.42]) { const T = []; for (let j = 0; j <= 10; j++) T.push(at(z, lerp(-0.85, 1.12, j / 10), 0.09)); tube(T, 0.065, mt.steel); } }
    for (const s of [-1, 1]) { const p = [xb(ZB), YB, s * (ZB + 0.16)], n = [0, 0, s]; lathe([[-0.1, 0.36], [0.06, 0.36], [0.12, 0.3], [0.1, 0.24]], mt.gun, p, n, 32); lathe([[0.04, 0.26], [0.14, 0.2], [0.2, 0.1], [0.21, 0]], mt.glassy, p, n, 28); ringT(0.285, 0.035, mt.ring, up(p, n, 0.13), n, false); light(...up(p, n, 0.5), TEAM, 0.3, 1.8);
      { const P = []; for (let z = 0.35; z <= 3.4; z += 0.38) P.push(top(xb(z) - 0.2, s * z)); strip(P, 0.055, 0.35); } }
    // the crown: a hatch, the listening mast, small floods; the back: louvres, two bottles, a lifting eye
    hatch(top(-0.35, 0), nrm(top(-0.35, 0)), 0.4); { const q = top(-1.35, 0.72), n = nrm(q); cyl(0.16, 0.16, mt.gun, up(q, n, -0.06)); lathe([[0.1, 0.09], [0.6, 0.08], [0.62, 0.16], [0.68, 0.17], [1.24, 0.17], [1.32, 0.12], [1.36, 0]], mt.rubber, q, 'y', 18); lathe([[0.76, 0.18], [0.84, 0.18]], mt.ring, q, 'y', 18, { cast: false }); }
    { const q = top(-1.35, -0.72), n = nrm(q); flood(up(q, n, 0.14), [-0.7, -0.1, -0.3]); } for (const [a, m] of [[2.55, mt.zinc], [-2.55, mt.zinc]]) { const q = ray([cos(a) * 4, 0.8, sin(a) * 4], [-cos(a), 0, -sin(a)]), n = nrm(q); box(0.5, 0.12, 0.16, m, up(q, n, 0.04), n, [-sin(a), 0, cos(a)], 0.04); }
    for (let i = -2; i <= 2; i++) { const y = 0.98, z = i * 0.2, q = ray([-5, y, z], [1, 0, 0]), n = nrm(q); box(0.5, 0.07, 0.11, mt.black, up(q, n, -0.01), n, [0, 1, 0], 0.02); }
    { const q = ray([-5, 0.42, 0], [1, 0, 0]); box(0.12, 0.2, 1.7, mt.rubber, q); box(0.12, 0.09, 1.5, mt.strip, [q[0] - 0.03, q[1], 0]).castShadow = false; light(q[0] - 0.5, 0.5, 0, TEAM, 0.7, 2.6); }
    // its eye: the lamp deep under the brow
    lathe([[-0.4, 0.62], [0.1, 0.62], [0.16, 0.56], [0.12, 0.5]], mt.gun, [2.1, 0.66, 0], 'x', 40); lamp([2.16, 0.66, 0], 0.46, [1, HERO ? -0.3 : -0.08, 0]);
    // the four tubes on their stub wings, tipped together
    const g = new THREE.Group(); g.position.set(GX, GY, 0); g.rotation.z = EL; S0.add(g); G = g; const r = 0.47, rb = 0.385, X0 = -1.95, X1 = 2.7, k = 0.32, cs = 1 / hypot(1, k); let i = 0;
    for (const s of [1, -1]) for (const z of GZ) { const z0 = s * z, e = FIRE && i === 1; const pm = smart({ top: '#5a6c75', low: '#8a4632', line: '#c9c6b0', boot: -0.2, ...roll(armour, [3.2, 3.2], r, [0, z0]), wear: 0.8, chalk: 0.3, foul: 0.24, rust: 0.3, silt: 0.4, seed: 90 + i * 7 });
      solid((x, y, zz) => { const w = zz - z0, rr = hypot(y, w), xs = x + y * k; let d = cylX(x, y, w, X0, X1 + 1, r, 0.05); for (const [q, wd, dr] of [[X0, 0.24, 0.07], [-0.95, 0.2, 0.05], [0.72, 0.2, 0.05]]) d = min(d, cylX(x, y, w, q, q + wd, r + dr, 0.03)); d = min(d, max(cylX(x, y, w, X0 + 1, X1 + 1, r + 0.085, 0.04), (X1 - 0.36 - xs) * cs)); d = smax(d, (xs - X1) * cs, 0.035); return smax(d, -max(rr - rb, 0.6 - x), 0.03); }, pm, [X0 - 0.12, -0.66, z0 - 0.66], [X1 + 0.35, 0.66, z0 + 0.66], H * 0.8);
      lathe([[0.62, 0], [0.62, rb]].reverse(), mt.black, [0, 0, z0], 'x', 22); if (!e) torpedo(X1 + 0.56, 0, z0, 0.345, 2.4); else { lathe([[0.65, rb - 0.01], [X1 - 0.3, rb - 0.01]].reverse(), mt.black, [0, 0, z0], 'x', 28); for (const q of [1.1, 1.7, 2.2]) lathe([[q, rb + 0.01], [q, rb - 0.035], [q + 0.07, rb - 0.035], [q + 0.07, rb + 0.01]], mt.gun, [0, 0, z0], 'x', 28); } mouth(X1 + 0.35, 0, z0); studs(circle(10, r + 0.03, (y, w) => [[X1 - y * k - 0.01, y, z0 + w], [1, k, 0]]), 0.028, 0.03, mt.steel);
      lathe([[-0.42, 0], [-0.4, 0.2], [-0.28, 0.38], [-0.08, 0.46], [0.02, 0.46]], mt.gun, [X0, 0, z0], 'x', 32, { crease: 0.4 }); wheel([X0 - 0.5, 0, z0], [1, 0, 0], 0.22, mt.orange); { const P = [1.0, 1.25, 1.5, 1.75, 2.0].map((x) => ray([x, 1.4, z0], [0, -1, 0])); strip(P, 0.045, 0.22, 1.8); }
      i++; }
    G = S0; for (const s of [-1, 1]) for (const z of GZ) tube([[-1.75, 0.38, s * z], [-1.95 + 0.1, 0.75, s * (z - 0.25)], [-1.5, 0.95, s * (z * 0.72)], [-1.15, 0.9, s * 1.55]], 0.065, mt.rubber);
    G = head;
  }

  // ------------------------------------------------------------------------------------------------ put together
  const look = { a: [twinBase, twinHead], b: [rotaryBase, rotaryHead], c: [sentryBase, sentryHead] }[V];
  if (PART === 'torpedo') { torpedo(2.4, 0, 0, 0.55, 5.0, true); G = base; lathe([[-2.62, 0.2], [-2.62, 0.42], [-2.4, 0.42]], mt.gun, [0, 0, 0], 'x', 24); light(-1, 1.6, 0.6, '#bfe6f5', 1.0, 4); }
  else { const py = { a: 1.30, b: 1.16, c: 2.10 }[V]; pivotY = py; if (PART !== 'head') { G = base; look[0](); if (abs(pivotY - py) > 1e-3) console.error('pivot', pivotY, py); } if (PART !== 'base') { G = head; look[1](); } }
  head.position.y = pivotY; head.rotation.y = HERO ? num('yaw', { a: -11, b: -10, c: -6 }[V]) * PI / 180 : -num('rot', 0) * PI * 2 / num('n', 16); if (HERO) base.rotation.y = num('byaw', { a: 0.12, b: 0, c: 0.77 }[V]);
  L.mark('pivot', 0, PART === 'torpedo' ? 0 : pivotY, 0, root); root.updateMatrixWorld(true); for (const f of later) f();

  // ------------------------------------------------------------------------------------------------ camera, sea floor
  const hs = (n) => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, vn2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h), q = (a, b) => hs(a + b * 57.3); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), w); };
  const heap = (x, z) => MOUND(x, z) * (0.72 + 0.56 * vn2(x * 0.9 + 7, z * 0.9 + 3)) + (vn2(x * 3.1, z * 3.1) - 0.5) * 0.05 + (vn2(x * 8, z * 8) - 0.5) * 0.02;
  const groundMap = async () => { const tx = await new THREE.TextureLoader().loadAsync('/art/tiles/ground.webp'), c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.filter = 'saturate(0.4) brightness(1.15)'; g.drawImage(tx.image, 0, 0, 1024, 1024); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return m; };
  if (!HERO) {
    const cam = PART === 'torpedo' ? new THREE.OrthographicCamera(-3.5, 3.5, 3.5, -3.5, 0.1, 60) : new THREE.OrthographicCamera(-FW / 2, FW / 2, FW * CY, -FW * (1 - CY), 0.1, 90);
    if (PART === 'torpedo') { cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); } else { const e = 57 * PI / 180; cam.position.set(0, sin(e) * 40, cos(e) * 40); } cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    if (PART === 'base' || PART === 'all') { // the silt heaped against it, fading out into whatever ground it stands on
      const nr = 64, na = 200, P = [], C = [], U = [], I = []; for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = 5.7 * i / nr, a = j / na * PI * 2, x = cos(a) * r, z = sin(a) * r, m = MOUND(x, z), h = heap(x, z); P.push(x, h - 0.05, z); U.push(x / 15, z / 15); const k = sst(0.05, 0.2, m + (vn2(x * 2.3 + 5, z * 2.3) - 0.5) * 0.12) * sst(5.65, 4.7, r) * 0.92; C.push(1, 1, 1, k); if (i < nr && j < na) { const o = i * (na + 1) + j; I.push(o, o + 1, o + na + 1, o + 1, o + na + 2, o + na + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(5000) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }
      const m = new THREE.MeshStandardMaterial({ map: await groundMap(), color: '#a7b0a8', roughness: 0.95, vertexColors: true, transparent: true }); m.envMapIntensity = 0; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = -1; o.userData.decal = true; root.add(o); SILT.push(o);
      const c = L.canvasTex(256, (q, n) => { const gr = q.createRadialGradient(n / 2, n / 2, n * 0.2, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(0,6,10,0.6)'); gr.addColorStop(0.55, 'rgba(0,6,10,0.42)'); gr.addColorStop(1, 'rgba(0,6,10,0)'); q.fillStyle = gr; q.fillRect(0, 0, n, n); }), pl = new THREE.PlaneGeometry(V === 'c' ? 10.4 : 12.6, V === 'c' ? 9.6 : 11.6); pl.rotateX(-PI / 2); pl.translate(0.35, -0.12, 0.3); const s = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: c, transparent: true, depthWrite: false })); s.renderOrder = -2; s.userData.decal = true; root.add(s); SILT.push(s); }
  } else {
    const K = { a: { az: 60, el: 29, d: 24.6, at: [0.6, 1.8, 0.1] }, b: { az: 50, el: 24, d: 24.8, at: [0.5, 2.1, 0] }, c: { az: 47, el: 26, d: 23.4, at: [0.5, 1.7, 0.1] } }[V], az = num('az', K.az) * PI / 180, el = num('elv', K.el) * PI / 180, d = num('d', K.d), at = K.at.map((q, i) => num('at' + i, q));
    const cam = new THREE.PerspectiveCamera(num('fov', 26), config.w / config.h, 1, 220); cam.position.set(at[0] + cos(az) * cos(el) * d, at[1] + sin(el) * d, at[2] + sin(az) * cos(el) * d); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
    RIGinfo.cam = { pos: cam.position.toArray(), view: cam.matrixWorldInverse.elements, proj: cam.projectionMatrix.elements, floor: 0 };
    const cb = cos(-base.rotation.y), sb = sin(-base.rotation.y), ground = (x, z) => { const r = hypot(x, z), f = sst(4.6, 10, r), lx = x * cb + z * sb * 1 , lz = -x * sb + z * cb, big = (vn2(x * 0.11 + 9, z * 0.11 + 4) - 0.55) * 1.7 + (vn2(x * 0.31, z * 0.31) - 0.5) * 0.45, rp = sin((x * 0.42 + z) * 4.6 + vn2(x * 0.35 + 3, z * 0.35) * 9) * 0.085 * sst(0.1, 0.5, vn2(x * 0.2 + 40, z * 0.2)) * sst(4.6, 6.5, r), sm = vn2(x * 2.2, z * 2.2) * 0.06 + vn2(x * 6, z * 6) * 0.03 - 0.05; return big * f + rp + sm + heap(lx, lz); };
    const mk = (w, n) => { const p = new THREE.PlaneGeometry(w, w, n, n); p.rotateX(-PI / 2); const P = p.attributes.position, U = p.attributes.uv; for (let i = 0; i < P.count; i++) { let x = P.getX(i), z = P.getZ(i); const q = (v) => Math.sign(v) * (abs(v) * 0.35 + v * v / (w / 2) * 0.65); x = q(x); z = q(z); P.setXYZ(i, x, ground(x, z), z); U.setXY(i, x / 15, z / 15); } p.computeVertexNormals(); return p; };
    const sand = new THREE.MeshStandardMaterial({ map: await groundMap(), roughness: 0.95, color: '#cfd0c4' }); sand.envMapIntensity = 0; const fl = new THREE.Mesh(mk(96, 640), sand); fl.receiveShadow = true; fl.userData.floor = true; root.add(fl);
    const stone = smart({ top: '#4b4a46', rough: 0.9, metal: 0, wear: 0, rust: 0.15, foul: 0.4, silt: 0.9, chip: 0, seed: 70 }); _s = { a: 991, b: 4127, c: 311 }[V];
    const SET = [[-0.92, -7.2, 1.7], [-0.72, -8.4, 1.05], [0.62, -9.5, 1.5], [0.85, -8.2, 0.7], [-0.75, 4.6, 0.42], [-0.2, -15, 1.9], [0.95, 3.2, 0.34]], ca = K.az * PI / 180;   // boulders set by hand: [across the picture, toward the eye, size]
    for (let i = 0; i < 190; i++) { const set = SET[i], big = i < 14; if (big && !set) continue; let r = set ? set[2] : R(0.05, 0.2), a = R(0, 6.28), q = R(5.4, 22), x = cos(a) * q, z = sin(a) * q; if (set) { const h = set[0] * (6.4 - set[1] * 0.22), f = set[1]; x = sin(ca) * h + cos(ca) * f; z = -cos(ca) * h + sin(ca) * f; } let ge = new THREE.IcosahedronGeometry(1, big ? 14 : 4), P = ge.attributes.position, sd = R(0, 99); for (let k = 0; k < P.count; k++) { const X = P.getX(k), Y = P.getY(k), Z = P.getZ(k), n = 0.72 + 0.5 * vn2(X * 1.6 + sd, Z * 1.6 + Y * 1.3) + 0.14 * vn2(X * 5 + sd, Y * 5 + Z * 4) + (big ? 0.05 * vn2(X * 14 + sd, Y * 13 + Z * 12) : 0); P.setXYZ(k, X * n * r * 1.25, Y * n * r * 0.72, Z * n * r); } ge.deleteAttribute('normal'); ge.deleteAttribute('uv'); ge = mergeVertices(ge, 1e-4); ge.computeVertexNormals(); ge.rotateY(R(0, 6)); ge.translate(x, ground(x, z) + r * 0.12, z); const o = new THREE.Mesh(ge, stone); o.castShadow = o.receiveShadow = true; o.userData.floor = true; root.add(o); }
    const l = RIGinfo.lamp, sp = new THREE.SpotLight('#fff2dc', num('spot', 300), 40, 0.5, 1, 2); sp.position.set(...up(l.p, l.d, 0.3)); sp.target.position.set(...up(l.p, l.d, 10)); scene.add(sp, sp.target); RIGinfo.spot = { p: l.p, d: l.d, ang: 0.36, r: l.r }; RIG_extra.push(sp); G = root; light(...up([l.p[0], l.p[1] - 0.2, l.p[2]], l.d, 1.1), '#fff2dc', 4, 6);
  }
  L.extra.cam = 'data:,' + btoa(JSON.stringify(RIGinfo));

  // everything of one paint in one group becomes one mesh: far fewer things to draw, sample after sample
  { const by = new Map(); root.traverse((o) => { if (!o.isMesh || o.userData.floor || o.userData.decal) return; const k = o.parent.uuid + '|' + o.material.uuid + '|' + o.castShadow; (by.get(k) || by.set(k, []).get(k)).push(o); });
    for (const L_ of by.values()) { if (L_.length < 2) continue; let n = 0; const G2 = L_.map((o) => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; n += g.attributes.position.count; return g; }), A = { position: 3, normal: 3, uv: 2, aCv: 2 }, g = new THREE.BufferGeometry(); for (const [k, s] of Object.entries(A)) { const B = new Float32Array(n * s); let q = 0; for (const e of G2) { const a = e.attributes[k]; if (a) B.set(a.array.subarray(0, e.attributes.position.count * s), q); q += e.attributes.position.count * s; } g.setAttribute(k, new THREE.BufferAttribute(B, s)); }
      const m = new THREE.Mesh(g, L_[0].material); m.castShadow = L_[0].castShadow; m.receiveShadow = true; L_[0].parent.add(m); for (const o of L_) o.parent.remove(o); } }

  // ------------------------------------------------------------------------------------------------ light
  // pass 1: its own lamps and a trace of reflection; then NS passes of the dark water's own light (a dome whose soft shadows
  // settle into every hollow), a soft key from the upper left and a cool rim from behind, averaged.
  for (const [g, x, y, z, c, k, r] of points) { const p = new THREE.PointLight(c, k * num('pk', HERO ? 1.5 : 1.15), r, 1.6); p.position.set(x, y, z); g.add(p); RIG_extra.push(p); p.userData.team = c === TEAM; }
  const dir = (c, i, cast, n) => { const l = new THREE.DirectionalLight(c, i); l.visible = false; scene.add(l, l.target); if (cast) { l.castShadow = true; l.shadow.mapSize.set(n, n); const q = l.shadow.camera, e = HERO ? 12 : 7.6; q.left = q.bottom = -e; q.right = q.top = e; q.near = 1; q.far = 70; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 2; } return l; };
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
    if (SET) return pieces(sc, cam);
    re.shadowMap.autoUpdate = false; re.setRenderTarget(rt); draw(sc, cam); addPass([1, 1, 1, 1]);
    for (const l of RIG_extra) l.visible = false; for (const [m] of save) { m.envMapIntensity = 0; if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0; }
    const { sample } = water(cam);
    for (let i = 0; i < NS; i++) { sample(i); re.setRenderTarget(rt); draw(sc, cam); addPass([1 / NS, 1 / NS, 1 / NS, 0]); }
    for (const [m, e, k] of save) { m.envMapIntensity = e; if (k !== undefined) m.emissiveIntensity = k; } for (const l of [key, dome, ...rims]) l.visible = false;
    toCanvas(acc);
    // the dark water's own light: sample i of NS of it
    function water(cam) {
    const K = num('amb', HERO ? 0.92 : 0.8), KD = HERO ? [-0.35, 0.8, 0.12] : [-0.62, 0.74, -0.42]; key.visible = dome.visible = true; for (const r of rims) r.visible = true;
    const set = (l, d) => { const n = hypot(...d); l.position.set(...d.map((v) => v / n * 34)); };
    if (HERO) { const f = new THREE.Vector3(); cam.getWorldDirection(f); const sd = new THREE.Vector3(0, 1, 0).cross(f).normalize(); set(rims[0], [f.x * 0.9 + sd.x * 0.7, 0.42, f.z * 0.9 + sd.z * 0.7]); set(rims[1], [f.x * 0.8 - sd.x * 0.9, 0.3, f.z * 0.8 - sd.z * 0.9]); set(rims[2], [-0.8, -0.35, 0.3]); }
    else { set(rims[0], [0.55, 0.22, -1]); set(rims[1], [1, 0.16, 0.25]); set(rims[2], [-1, 0.25, 0.35]); }
    rims[0].intensity = (HERO ? 1.8 : 1.7) * K; rims[1].intensity = (HERO ? 1.2 : 1.1) * K; rims[2].intensity = (HERO ? 0.3 : 0.8) * K; key.intensity = (HERO ? 1.5 : 3.5) * K;
    re.shadowMap.autoUpdate = true; const up_ = new THREE.Color(HERO ? '#3f8096' : '#6fa3b4'), si = new THREE.Color(HERO ? '#1a4354' : '#2f5566'), dn = new THREE.Color('#0a1c24');
    return { sample(i) {
      const y = 1 - (i + 0.5) / NS * 1.3, r = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + 0.4; set(dome, [cos(a) * r, y, sin(a) * r]); const c = y > 0 ? si.clone().lerp(up_, y) : si.clone().lerp(dn, min(1, -y * 2)); dome.color.copy(c); dome.intensity = 4 * PI * 0.65 * (HERO ? 0.5 : 0.4) * K;
      const j = i * 2.39996, q = 0.13 * sqrt((i + 0.5) / NS); set(key, [KD[0] + cos(j) * q, KD[1], KD[2] + sin(j) * q]);
    } }; }
    function toCanvas(from) {
    // tone map (ACES, as the kit) and hand it to the canvas
    const tm = new THREE.ShaderMaterial({ uniforms: { t: { value: from.texture }, e: { value: num('exp', 1) } }, vertexShader: vs, depthTest: false, transparent: true, blending: THREE.NoBlending, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform float e;
      vec3 rrt(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
      vec3 aces(vec3 c){const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c*=e/.6;return clamp(O*rrt(I*c),0.,1.);}
      void main(){vec4 c=texture2D(t,u);float a=clamp(c.a,0.,1.);vec3 q=a>.001?c.rgb/a:vec3(0.);q=aces(q);q=mix(q*12.92,1.055*pow(q,vec3(1./2.4))-.055,step(.0031308,q));gl_FragColor=vec4(q*a,a);}` });
    quad.material = tm; re.setRenderTarget(null); re.setClearColor(0, 0); const t0 = re.toneMapping; re.toneMapping = THREE.NoToneMapping; draw(qs, qc); re.toneMapping = t0; quad.material = bl; tm.dispose(); }
    // the game's pieces (?set=1): each by the water's light and its lamps in either team's colour, and by the water's light alone
    function pieces(sc, cam) {
      const team = RIG_extra.filter((p) => p.userData.team), TM = [mt.strip, mt.dim, mt.ring], hold = new THREE.MeshBasicMaterial({ colorWrite: false }), none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), siltHold = new THREE.MeshBasicMaterial({ colorWrite: false, vertexColors: true, alphaTest: 0.5 }), black = new THREE.MeshBasicMaterial({ color: 0 });
      const all = []; root.traverse((o) => { if (o.isMesh) { all.push(o); o.userData.m0 = o.material; o.userData.ro = o.renderOrder; o.userData.is = SILT.includes(o) ? 'silt' : NOSES.indexOf(o.parent) >= 0 ? 'nose' + NOSES.indexOf(o.parent) : 'body'; } });
      const f4 = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), sum = f4(), HEAD = PART === 'head', wipe = (t) => { re.setRenderTarget(t); re.setClearColor(0, 0); re.clear(); };
      const put = (from, to, k) => { bl.uniforms.t.value = from.texture; bl.uniforms.k.value.set(...k); re.setRenderTarget(to); re.autoClear = false; draw(qs, qc); re.autoClear = true; };
      const colour = (c) => { mt.side.userData.top.copy(coat(c)); for (const p of team) p.color.set(c); for (const m of TM) { m.emissive.set(c); m.userData.glow = c; } };
      const lamps = (on, own) => { for (const l of RIG_extra) l.visible = on && (own || !l.userData.team); for (const [m, e, k] of save) { m.envMapIntensity = e; if (k !== undefined) m.emissiveIntensity = on ? k : 0; } for (const l of [key, dome, ...rims]) l.visible = false; };
      const W = water(cam), dark = () => { for (const l of RIG_extra) l.visible = false; for (const [m] of save) { m.envMapIntensity = 0; if (m.emissiveIntensity !== undefined) m.emissiveIntensity = 0; } key.visible = dome.visible = true; for (const r of rims) r.visible = true; };
      const LAY = HEAD ? [['h'], ...[0, 1].flatMap((i) => [0, 1, 2].map((q) => ['n', i, q]))] : [['b'], ['s']], AC = LAY.map(() => [f4(), f4(), f4(), f4(), f4(), f4()]); // (in each team's paint: 0, 1 by its lamps; 2, 3 with them out; 4, 5 by the water's light)
      const show = ([n, i, q]) => { for (const o of all) { const is = o.userData.is, m0 = o.userData.m0; o.visible = !(HEAD && is !== 'body' && !(n === 'n' && is === 'nose' + i)); o.material = n === 'h' ? m0 : n === 'n' ? (is === 'body' ? hold : m0) : n === 'b' ? (is === 'silt' ? (o === SILT[0] ? siltHold : none) : m0) : is === 'silt' ? m0 : none; o.renderOrder = o.material === hold || o.material === siltHold ? -9 : o.userData.ro; } if (n === 'n') { NOSES[i].position.x = [-0.72, -0.36, 0][q]; NOSES[i].updateMatrixWorld(true); } };
      const snap = (from, k, name) => { wipe(sum); for (const f of from) put(f, sum, [1, 1, 1, 1]); toCanvas(sum); L.extra[name] = re.domElement.toDataURL('image/png'); };
      const glow = (name) => { const T0 = re.toneMapping; re.toneMapping = THREE.NoToneMapping; for (const o of all) { const m = o.material; if (o.visible && m === o.userData.m0) o.material = m.transparent ? none : m.userData.glow ? new THREE.MeshBasicMaterial({ color: m.userData.glow }) : black; } re.setRenderTarget(null); re.setClearColor(0, 1); re.clear(); draw(sc, cam); L.extra[name] = re.domElement.toDataURL('image/png'); re.setClearColor(0, 0); re.toneMapping = T0; };
      for (const rot of (HEAD ? (Q.get('rots') || Q.get('rot') || '0').split(',').map(Number) : [-1])) {
        if (HEAD) { head.rotation.y = -rot * PI * 2 / num('n', 16); head.updateMatrixWorld(true); } const nm = HEAD ? String(rot).padStart(2, '0') : ''; for (const q of AC.flat()) wipe(q);
        re.shadowMap.autoUpdate = false; re.toneMapping = THREE.NoToneMapping;
        LAY.forEach((l, a) => { show(l); for (const t of l[0] === 'n' ? [0] : [0, 1, 2, 3]) { colour(['#38d4ff', '#ff5a6e'][t & 1]); lamps(t < 2, l[0] !== 'n'); re.setRenderTarget(rt); draw(sc, cam); put(rt, AC[a][t], [1, 1, 1, 1]); } });
        dark(); for (let i = 0; i < NS; i++) { W.sample(i); LAY.forEach((l, a) => { show(l); for (const t of l[0] === 'n' ? [0] : [0, 1]) { mt.side.userData.top.copy(coat(['#38d4ff', '#ff5a6e'][t])); re.shadowMap.autoUpdate = false; re.shadowMap.needsUpdate = a === 0 && t === 0; re.setRenderTarget(rt); draw(sc, cam); put(rt, AC[a][4 + t], [1 / NS, 1 / NS, 1 / NS, 0]); } }); }
        LAY.forEach((l, a) => { const n = l[0] + nm + (l[0] === 'n' ? '-' + l[1] + l[2] : ''); if (l[0] === 'n') return snap([AC[a][4], AC[a][0]], 1, n); ['0', '1', 'off0', 'off1'].forEach((tag, t) => snap([AC[a][4 + (t & 1)], AC[a][t]], 1, n + '-' + tag));
          if (l[0] !== 's') for (const t of [0, 1]) { colour(['#38d4ff', '#ff5a6e'][t]); show(l); glow(n + '-' + t + 'g'); } });
      }
      show(LAY[0]); lamps(true, true); colour(TEAM);
    } };
  RIG = { L, scene, root, draw };
}

// depth for the water (hero): distance from the camera in R + G/255 (of 120 units), B = 1 on the turret, 0.5 on the floor, 0 nowhere
export function after() {
  if (!HERO) return; const { L, scene, root, draw } = RIG, re = L.getRenderer(), w = re.domElement.width, h = re.domElement.height, rt = new THREE.WebGLRenderTarget(w, h);
  const mk = (id) => new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: `varying vec3 p;void main(){float d=clamp(length(p)/120.,0.,.9999)*255.;gl_FragColor=vec4(floor(d)/255.,fract(d),${id},1.);}`, side: THREE.DoubleSide }), a = mk('1.'), b = mk('.5');
  root.traverse((o) => { if (o.isMesh) o.material = o.userData.floor ? b : a; }); re.setClearColor(0xffff00, 0); re.setRenderTarget(rt); draw(scene, L.getCamera());
  const buf = new Uint8Array(w * h * 4); re.readRenderTargetPixels(rt, 0, 0, w, h, buf); re.setRenderTarget(null); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) im.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); L.extra.depth = c.toDataURL('image/png');
}

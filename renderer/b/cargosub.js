// The CARGO SUBMARINE (the ocean floor map. Look b, the Barge, is the one in the game: tools/render_subs.sh; a and c were concepts to choose from).
// It takes the Cargo Shuttle's place under water: up to 10 goods, or a folded Drop Outpost, over trenches and rock. Unarmed.
//   ?v=a  "Pannier"     a short round pressure hull, an open steel spine behind it, four containers clamped to it two a side
//   ?v=b  "Barge"       broad and flat: a long open hold between two slim side hulls, goods under a net, a bridge at the bow,
//                       a stern ramp between two screws
//   ?v=c  "Tug"         a stubby tug with a fendered bow; two curved arms run back from its shoulders round one egg-shaped pod
//                       and carry the big screw in its ring behind it, so the thrust is at the tail loaded or empty
//   ?load=1|0           loaded (default) or empty: the clamps open, the hold bare, the arms round nothing;
//                       look b also has 2, the forward half of its hold full, and 3, a folded Drop Outpost strapped down in it
//   ?view=top (default) straight down, orthographic, bow to the right, 15 world units across, transparent, no shadow
//   ?view=hero          a 3/4 perspective shot over a dark sea floor (2560 x 2248; also writes the depth and camera passes
//                       that post/ocean/sub_post.py turns into water, beam, wash and bubbles)
//   ?drift=1            engines and lamps off: only a faint strip of team light
//   ?blades=0           the propellers' hubs without their blades (the game draws the turning blades over it)
//   ?spin=              the propellers' turn in degrees;  ?s= render scale;  ?n= light samples
// Team colour = the accent. It is always dark down there: the scene brings its own light, so tod= is not used.
// Marks: prop0.., lamp.
// The same yard as b/attacksub.js: its fields, paint, plating, fittings and light passes are copied from there.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', HERO = Q.get('view') === 'hero', DRIFT = num('drift', 0) > 0, LN = num('load', 1), LOAD = LN > 0, BLADES = num('blades', 1) > 0, SC = num('s', 1);
const NS = num('n', HERO ? 22 : 18), SPIN = num('spin', 0) * Math.PI / 180;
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
// a weathered paint in the sub's own space: two coats with a boot-top line, chalking, algae, chips, rust, worn edges, grime
function smart(o) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0.15, ...(o.map ? { map: o.map, normalMap: o.normalMap, normalScale: new THREE.Vector2(o.ns ?? 1, o.ns ?? 1) } : {}), side: o.side ?? THREE.FrontSide });
  m.envMapIntensity = o.env ?? 0.16;
  const U = { uTop: { value: lin(o.top) }, uLow: { value: lin(o.low ?? o.top) }, uLine: { value: lin(o.line ?? '#b9b7a6') }, uBoot: { value: new THREE.Vector3(o.boot ?? -99, o.droop ?? 0, o.line ? 1 : 0) }, uK: { value: new THREE.Vector4(o.wear ?? 0.8, o.chalk ?? 0.35, o.foul ?? 0.3, o.rust ?? 0.35) }, uK2: { value: new THREE.Vector4(o.silt ?? 0.35, o.seed ?? 0, o.chip ?? 0.6, o.streak ?? 0.4) }, uZone: { value: lin(o.zone ? o.zone[1] : o.top) }, uZt: { value: new THREE.Vector2(o.zone ? o.zone[0] : 99, HERO ? 0 : 0.2) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCv; varying vec3 vSP; varying vec3 vSN; varying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP=position; vSN=normal; vC=aCv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP; varying vec3 vSN; varying vec2 vC; uniform vec3 uTop,uLow,uLine,uBoot; uniform vec4 uK,uK2; uniform vec3 uZone; uniform vec2 uZt; float sW=0.; float sR=0.;' + NOISE)
      .replace('#include <map_fragment>', `
        vec3 P=vSP; float ne=fb(P*.8+uK2.y), nm=fb(P*vec3(2.2,3.6,3.6)+uK2.y), nf=vn(P*21.)*.55+vn(P*47.)*.45; vec3 pc=mix(uTop,uZone,smoothstep(-.012,.012,abs(P.z)-uZt.x+(nm-.5)*.04));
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
        diffuseColor.rgb*=pc;
        #include <map_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(mix(roughnessFactor+sR,.36,sW),.12,1.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.7,sW);');
  };
  m.customProgramCacheKey = () => 'smart' + (o.map ? 1 : 0);
  return m;
}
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
let RIG = null;
export default async function (L) {
  const scene = L.getScene(), root = L.getRoot(), TEAM = Q.get('accent') || '#38d4ff', team = lin(TEAM);
  const G = new THREE.Group(); root.add(G); if (!HERO) G.position.x = { a: 0.02, b: 0.1, c: 0.28 }[V];   // centred in the sprite's frame
  const H = num('h', 0.055);
  const dim = '#' + team.clone().multiplyScalar(0.07).getHexString();
  const points = [];                                                        // the sub's own lights: [x,y,z,colour,strength,reach]
  const light = (x, y, z, c, k, r = 4) => { if (!DRIFT) points.push([x, y, z, c, k, r]); };
  const WARM = '#ffc27a';

  // ---- materials every look shares
  const mt = {
    steel: smart({ top: '#6d767b', metal: 0.6, rough: 0.46, env: 0.22, wear: 0, chalk: 0.1, foul: 0.25, rust: 0.35, silt: 0.1, seed: 3 }),
    gun: smart({ top: '#3e474c', metal: 0.5, rough: 0.5, env: 0.25, chalk: 0.2, foul: 0.2, rust: 0.45, silt: 0.2, seed: 8 }),
    rubber: smart({ top: '#1b2023', metal: 0, rough: 0.72, chalk: 0.12, foul: 0.2, rust: 0, silt: 0.25, chip: 0, seed: 5 }),
    black: new THREE.MeshStandardMaterial({ color: '#030405', roughness: 0.95 }),
    bronze: smart({ top: '#b0853f', metal: 0.85, rough: 0.34, env: 0.55, wear: 0, chalk: 0, foul: 0.22, rust: 0, silt: 0, chip: 0, streak: 0.1, seed: 2, side: THREE.DoubleSide }),
    orange: smart({ top: '#c2621c', metal: 0.1, rough: 0.5, wear: 0.7, chalk: 0.25, foul: 0.12, rust: 0.3, silt: 0.1, seed: 6, chip: 0.9 }),
    ochre: smart({ top: '#b98a33', metal: 0.1, rough: 0.5, wear: 0.7, chalk: 0.3, foul: 0.2, rust: 0.35, silt: 0.1, seed: 16, chip: 0.9 }),
    cream: smart({ top: '#cfc9b4', metal: 0, rough: 0.7, chalk: 0.1, foul: 0.35, rust: 0.4, silt: 0.1, seed: 4, chip: 1 }),
    bone: smart({ top: '#aeb0a4', metal: 0.05, rough: 0.55, chalk: 0.2, foul: 0.35, rust: 0.4, silt: 0.2, seed: 24, chip: 0.9 }),
    sage: smart({ top: '#62755c', metal: 0.1, rough: 0.6, chalk: 0.4, foul: 0.25, rust: 0.4, silt: 0.2, seed: 34, chip: 0.9 }),
    blue: smart({ top: '#4d6472', metal: 0.15, rough: 0.55, chalk: 0.4, foul: 0.2, rust: 0.5, silt: 0.2, seed: 35, chip: 1 }),
    oxide: smart({ top: '#96503a', metal: 0.1, rough: 0.55, wear: 0.7, chalk: 0.35, foul: 0.2, rust: 0.5, silt: 0.2, seed: 46, chip: 0.9 }),
    rope: smart({ top: '#968c6c', metal: 0, rough: 0.9, wear: 0, chalk: 0, foul: 0.35, rust: 0, silt: 0, chip: 0, streak: 0, seed: 11 }),
    zinc: smart({ top: '#b4bab8', metal: 0.3, rough: 0.8, chalk: 0.2, foul: 0.1, rust: 0.1, silt: 0, seed: 7 }),
    glassy: Object.assign(new THREE.MeshPhysicalMaterial({ color: '#060d11', roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }), { envMapIntensity: 0.7 }),
    strip: DRIFT ? emit(TEAM, 0.05, dim) : emit(TEAM, HERO ? 1.7 : 1.1), ring: DRIFT ? emit(TEAM, 0.0, '#000000') : emit(TEAM, 1.4),
    lens: DRIFT ? Object.assign(new THREE.MeshPhysicalMaterial({ color: '#1a2428', roughness: 0.1, clearcoat: 1 }), { envMapIntensity: 0.8 }) : emit('#f4fbff', 6, '#e9f7ff'),
    small: DRIFT ? new THREE.MeshStandardMaterial({ color: '#20282c', roughness: 0.2 }) : emit('#ffe9c8', 2.2, '#8f8166'),
    warm: DRIFT ? Object.assign(new THREE.MeshPhysicalMaterial({ color: '#081014', roughness: 0.08, clearcoat: 1 }), { envMapIntensity: 0.7 }) : emit(WARM, 0.85, '#5c4220'),
  };
  // what is seen through a lit window: a dim room, a lamp under its ceiling, consoles and pipes against the light
  const room = (k) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const g = cv.getContext('2d'); let gr = g.createLinearGradient(0, 0, 0, 160); gr.addColorStop(0, '#140b05'); gr.addColorStop(0.3, '#5a3312'); gr.addColorStop(0.75, '#a86a2c'); gr.addColorStop(1, '#3a200c'); g.fillStyle = gr; g.fillRect(0, 0, 256, 160); const lx = [80, 170, 128][k]; gr = g.createRadialGradient(lx, 42, 4, lx, 60, 120); gr.addColorStop(0, 'rgba(255,226,170,1)'); gr.addColorStop(0.12, 'rgba(255,190,110,0.85)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 160); g.filter = 'blur(2px)'; g.fillStyle = '#2b190b'; for (const [x, w] of [[[20, 9], [214, 14]], [[52, 12], [108, 7]], [[24, 14], [196, 9]]][k]) g.fillRect(x, 0, w, 160); g.fillRect(0, 124, 256, 36); for (const [x, w, h] of [[[92, 44, 34], [150, 30, 20], [180, 26, 48]], [[20, 38, 46], [70, 30, 22], [150, 52, 30]], [[52, 60, 26], [126, 24, 52], [212, 34, 24]]][k]) g.fillRect(x, 128 - h, w, h); { const p = [[[196, 0], [170, 34], [198, 66], [180, 84]], [[96, 0], [128, 40], [104, 74], [122, 92]], [[40, 0], [70, 30], [50, 62], [72, 82]]][k]; g.strokeStyle = '#2b190b'; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); for (const [x, y] of p.slice(1, 3)) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } }   // racks, and a jointed arm from the ceiling: nobody lives here
    g.filter = 'none'; g.fillStyle = 'rgba(255,210,140,0.9)'; for (let i = 0; i < 7; i++) g.fillRect(18 + i * 34, 134 + (i % 2) * 7, 6, 4); g.fillStyle = 'rgba(8,5,3,0.65)'; g.fillRect(0, 0, 256, 10); g.fillRect(0, 0, 8, 160); g.fillRect(248, 0, 8, 160); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const windowM = [0, 1, 2].map((k) => { const m = new THREE.MeshPhysicalMaterial({ color: '#05090b', roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04 }); m.envMapIntensity = 0.6; if (!DRIFT) { m.emissive.set('#ffffff'); m.emissiveMap = room(k); m.emissiveIntensity = HERO ? 1.25 : 1.0; m.userData.glow = '#5a5148'; } return m; });
  { const cv = document.createElement('canvas'); cv.width = 8; cv.height = 128; const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, '#241204'); gr.addColorStop(0.35, '#7a481c'); gr.addColorStop(0.75, '#e0a05a'); gr.addColorStop(1, '#ffd9a0'); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; mt.port = windowM[0].clone(); if (!DRIFT) { mt.port.emissiveMap = t; mt.port.userData.glow = '#6a5a44'; } }
  if (DRIFT) { mt.ring.color.set('#141a1d'); delete mt.ring.userData.glow; }

  // ---- building helpers (all in the sub's own space, transforms baked so the paint runs through)
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
  const M4 = (p = [0, 0, 0], up = null, fwd = null, s = [1, 1, 1]) => { const m = new THREE.Matrix4(); if (up) { const Y = new THREE.Vector3(...up).normalize(), X0 = new THREE.Vector3(...(fwd || [1, 0, 0])), Z = X0.clone().cross(Y).normalize(), X = Y.clone().cross(Z); m.makeBasis(X, Y, Z); } m.scale(new THREE.Vector3(...s)); m.setPosition(...p); return m; };
  const box = (w, h, d, m, p, up, fwd, e = 0.03) => { const g = new RoundedBoxGeometry(w, h, d, 2, min(e, w / 2.1, h / 2.1, d / 2.1)); g.applyMatrix4(M4(p, up, fwd)); return add(g, m); };
  const lathe = (prof, m, p = [0, 0, 0], axis = 'x', seg = 48, crease = 0.6) => { let g = new THREE.LatheGeometry(prof.map(([a, r]) => new THREE.Vector2(max(r, 1e-4), a)), seg); if (axis === 'x') g.rotateZ(-PI / 2); else if (Array.isArray(axis)) g.applyMatrix4(M4([0, 0, 0], axis, abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])); g.translate(...p); g = toCreasedNormals(g, crease); return add(g, m); };
  const cyl = (r, h, m, p, axis = 'y', seg = 28, r2 = r) => { const e = min(0.03, h / 4, r / 4); return lathe([[0, 0], [0, r - e], [e, r], [h - e, r2], [h, r2 - e], [h, 0]], m, p, axis, seg, 0.7); };
  const tube = (pts, r, m, cast = true, seg = 8) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.5), max(8, pts.length * 6), r, seg, false), m, cast);
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mid = (a, b, t = 0.5) => a.map((v, i) => lerp(v, b[i], t)), unit = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); };
  const bar = (A, B, r, m, seg = 10) => { const d = sub3(B, A), l = hypot(...d); const g = new THREE.CylinderGeometry(r, r, l, seg, 1); g.translate(0, l / 2, 0); g.applyMatrix4(M4(A, d, abs(d[0]) / l > 0.9 ? [0, 1, 0] : [1, 0, 0])); return add(g, m); };
  const beam = (A, B, w, h, m, up = [0, 1, 0], e = 0.025) => { const d = sub3(B, A), l = hypot(...d), g = new RoundedBoxGeometry(l, h, w, 2, min(e, h / 2.1, w / 2.1)); g.applyMatrix4(M4(mid(A, B), up, d)); return add(g, m); };
  const ringT = (r, t, m, p, axis = [0, 1, 0], cast = true) => { const g = new THREE.TorusGeometry(r, t, 10, 56); g.rotateX(PI / 2); g.applyMatrix4(M4(p, axis, abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])); return add(g, m, cast); };
  // a tube whose radius changes along it (hoses, bellows, fenders); flat = its height over its width
  const ribbed = (pts, rf, m, n = 200, seg = 14) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.5), g = new THREE.TubeGeometry(c, n, 1, seg, false), P = g.attributes.position; for (let i = 0; i <= n; i++) { const q = c.getPointAt(i / n), r = rf(i / n); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * r, q.y + (P.getY(k) - q.y) * r, q.z + (P.getZ(k) - q.z) * r); } } g.computeVertexNormals(); return add(g, m); };
  // a flat band bent round an arc in the y-z plane: centre c, radius R, angles from +z upward, w along x, t thick
  const arcBand = (c, RR, a0, a1, w, t, m, s = 1, taper = 0.6, turn = 0, hinge = null) => { const n = 22, P = [], I = []; for (let i = 0; i <= n; i++) { const q = i / n, a = lerp(a0, a1, q), hw = w / 2 * lerp(1, taper, q), tt = t * lerp(1, 0.75, q); for (const [u, v] of [[-hw, 0], [hw, 0], [hw, tt], [-hw, tt]]) { let y = c[1] + sin(a) * (RR + v), z = cos(a) * (RR + v); if (turn) { const hy = y - hinge[0], hz = z - hinge[1], cs = cos(turn), sn = sin(turn); y = hinge[0] + hy * cs - hz * sn; z = hinge[1] + hz * cs + hy * sn; } P.push(c[0] + u, y, c[2] + s * z); } if (i < n) for (let k = 0; k < 4; k++) { const A = i * 4 + k, B = i * 4 + (k + 1) % 4; if (s > 0) I.push(A, B, A + 4, B, B + 4, A + 4); else I.push(A, A + 4, B, B, A + 4, B + 4); } }
    const e = n * 4; if (s > 0) I.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3); else I.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2); let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g = toCreasedNormals(g, 0.6); return add(g, m); };
  let F = null;                                                             // the hull's field, for setting things on it
  const ray = (o, d, far = 8) => { let t = 0; for (let i = 0; i < 90 && t < far; i++) { const s = F(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (s < 0.002) break; t += max(0.004, s * 0.6); } return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; };
  const nrm = (p) => { const e = 0.02, g = [F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)], l = hypot(...g) || 1; return g.map((v) => v / l); };
  const up = (p, n, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
  const top = (x, z) => ray([x, 3.6, z], [0, -1, 0]), bot = (x, z) => ray([x, -4, z], [0, 1, 0]), side = (x, y, s) => ray([x, y, s * 5], [0, 0, -s]);
  const on = (x, z, h = 0, below = false) => { const p = below ? bot(x, z) : top(x, z), n = nrm(p); return [up(p, n, h), n]; };
  // team light laid along the hull: a glowing tube in a dark channel (on the hull, or with a normal given)
  const strip = (pts, r = 0.05, wash = 0.5, nn = null) => { const N = (q) => nn || nrm(q); tube(pts, r * 1.75, mt.rubber); const l = pts.map((q) => up(q, N(q), r * 1.15)); tube(l, r, mt.strip, false); for (let i = 0; i < l.length; i += 2) light(...up(pts[i], N(pts[i]), 0.42), TEAM, wash, 2.6); };
  const plateOn = (p, n, w, d, m, h = 0.09, a = [1, 0, 0]) => box(w, h, d, m, up(p, n, h * 0.33), n, a, 0.035);
  const anode = (x, z, a = 0, below = false) => { const [p, n] = on(x, z, 0.03, below); box(0.34, 0.09, 0.12, mt.zinc, p, n, [cos(a), 0, sin(a)], 0.035); };
  const hatch = (x, z, r, painted = true) => { const [p, n] = on(x, z), b = up(p, n, -0.1);
    lathe([[0, r * 1.12], [0.17, r * 1.12], [0.2, r * 1.06], [0.2, r * 0.9], [0.16, r * 0.88]], mt.gun, b, n); lathe([[0.1, r * 0.86], [0.2, r * 0.84], [0.245, r * 0.6], [0.27, r * 0.25], [0.275, 0]], mt.steel, b, n);
    const q = up(b, n, 0.32); ringT(r * 0.42, 0.028, mt.gun, q, n); for (let i = 0; i < 3; i++) { const a = i * PI / 3 + 0.3; box(r * 0.84, 0.03, 0.035, mt.gun, q, n, [cos(a), 0, sin(a)], 0.01); }
    for (let i = 0; i < 6; i++) { const a = i * PI / 3; box(0.12, 0.08, 0.09, mt.steel, up([b[0] + cos(a) * r * 0.97, b[1], b[2] + sin(a) * r * 0.97], n, 0.2), n, [cos(a), 0, sin(a)], 0.015); }
    if (painted) for (let i = 0; i < 4; i++) { const g = [], a0 = i * PI / 2 + 0.16, a1 = (i + 1) * PI / 2 - 0.16; for (let k = 0; k <= 8; k++) { const a = lerp(a0, a1, k / 8), w = top(x + cos(a) * r * 1.4, z + sin(a) * r * 1.4); g.push(up(w, nrm(w), -0.02)); } tube(g, 0.042, painted === 2 ? mt.orange : mt.cream, false, 6); } };
  // the one bright lamp: a drum housing, a bright lens in a steel bezel, guard bars
  const lampDir = unit(HERO ? [0.83, -0.56, 0] : [0.97, -0.12, 0]);
  const lamp = (p, r, d = [1, 0, 0], cage = mt.gun) => { lathe([[-r * 1.5, r * 0.55], [-r * 1.25, r * 0.85], [-r * 0.1, r * 1.08], [r * 0.18, r * 1.08], [r * 0.2, r * 0.98], [r * 0.02, r * 0.93]], mt.gun, p, d); lathe([[r * 0.02, r * 0.95], [r * 0.45, r * 0.93], [r * 0.8, r * 0.76], [r * 1.02, r * 0.46], [r * 1.12, 0]], mt.lens, p, d, 40).castShadow = false;
    if (cage) { ringT(r * 0.6, r * 0.055, cage, up(p, d, r * 1.24), d); for (const a of [0.5, 2.07, 3.64, 5.21]) { const u = unit([-d[1], d[0], 0]), o = [u[0] * cos(a), u[1] * cos(a), sin(a)], at = (k, h) => up(up(p, o, r * k), d, r * h); tube([at(1.08, 0), at(1.12, 0.5), at(0.98, 0.95), at(0.6, 1.24)], r * 0.05, cage); } }
    L.mark('lamp', ...up(p, d, r * 0.3), G); light(...up(p, d, r * 1.6), '#e8f6ff', 5, 5); RIGinfo.lamp = { p: up(p, d, r * 0.3), d }; };
  const RIGinfo = { props: [], tubes: [] };
  // a skewed bronze propeller at x turning about the x axis, with its boss
  let np = 0;
  function propeller(x, y, z, RR, o = {}) {
    const n = o.n ?? 7, hub = RR * 0.23, dir = o.dir ?? 1, pit = RR * (o.pit ?? 2.3), nr = 16, ns = 8, P = [], I = [];
    for (let b = 0; b < n; b++) for (const f of [1, -1]) { const base = P.length / 3;
      for (let i = 0; i <= nr; i++) { const q = i / nr, r = lerp(hub * 0.85, RR, q), ch = RR * (o.chord ?? 0.62) * pow(sin(PI * lerp(0.2, 0.985, pow(q, 1.15))), 0.62), a0 = b / n * PI * 2 + SPIN * dir + dir * (o.skew ?? 0.95) * (q * q * 1.15 - q * 0.4), bt = atan2(pit, 2 * PI * r);
        for (let j = 0; j <= ns; j++) { const s = j / ns - 0.5, th = a0 + dir * s * ch * cos(bt) / r, t = 0.045 * RR * (1 - 0.75 * q) * (1 - 4 * s * s) * f; P.push(x + s * ch * sin(bt) + t * cos(bt) - 0.12 * RR * q * q, y + cos(th) * r, z + sin(th) * r); } }
      for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = base + i * (ns + 1) + j, c = a + ns + 1; if ((f * dir) > 0) I.push(a, c, a + 1, a + 1, c, c + 1); else I.push(a, a + 1, c, a + 1, c + 1, c); } }
    if (BLADES) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, mt.bronze); }
    lathe([[-RR * (o.boss ?? 0.62), 0], [-RR * (o.boss ?? 0.62) * 0.9, hub * 0.3], [-RR * (o.boss ?? 0.62) * 0.48, hub * 0.82], [-RR * 0.12, hub], [RR * 0.3, hub * 1.05]], mt.bronze, [x, y, z]); L.mark('prop' + np++, x, y, z, G); RIGinfo.props.push([x, y, z, RR]);
  }
  // a duct ring round the x axis: a foil-section ring
  const duct = (x0, x1, y, z, r0, r1, m) => { const l = x1 - x0, t = r1 - r0; lathe([[x0, r0 + t * 0.35], [x0 + 0.02, r1 - t * 0.25], [x0 + l * 0.18, r1 - t * 0.06], [x0 + l * 0.55, r1], [x1 - l * 0.12, r1 - t * 0.05], [x1, r0 + t * 0.6], [x1 - 0.04, r0 + t * 0.2], [x1 - l * 0.3, r0], [x0 + l * 0.3, r0 + t * 0.1], [x0, r0 + t * 0.35]], m, [0, y, z], 'x', 64, 0.9); };
  const mastSet = (x, y, z, s = 1, ball = true) => { // a sensor mast, a snorkel head, a comms ball, a whip
    cyl(0.075 * s, 1.0 * s, mt.steel, [x, y, z]); cyl(0.12 * s, 0.24 * s, mt.gun, [x, y + 0.95 * s, z], 'y', 20, 0.1 * s); box(0.05, 0.1 * s, 0.13 * s, mt.glassy, [x + 0.1 * s, y + 1.07 * s, z]);
    if (ball) { cyl(0.05 * s, 0.6 * s, mt.steel, [x - 0.42 * s, y, z + 0.04]); lathe([[0, 0], [0.03, 0.1 * s], [0.12 * s, 0.14 * s], [0.22 * s, 0.09 * s], [0.25 * s, 0]], mt.cream, [x - 0.42 * s, y + 0.58 * s, z + 0.04], 'y', 20); } tube([[x + 0.32 * s, y - 0.1, z - 0.06], [x + 0.3 * s, y + 0.6 * s, z - 0.06], [x + 0.24 * s, y + 1.15 * s, z - 0.06]], 0.018, mt.gun); };
  const rail = (pts, h = 0.16, r = 0.02) => { const T = pts.map((q) => up(q, nrm(q), h)); tube(T, r, mt.steel, true, 6); T.forEach((t, i) => tube([up(pts[i], nrm(pts[i]), -0.02), t], r * 0.8, mt.steel, true, 6)); };
  const flood = (p, d, k = 1) => { lathe([[-0.12 * k, 0.05 * k], [-0.1 * k, 0.09 * k], [0.04 * k, 0.1 * k], [0.05 * k, 0.08 * k]], mt.gun, p, d, 16); lathe([[0.03 * k, 0.08 * k], [0.045 * k, 0]], mt.small, p, d, 16).castShadow = false; };
  // a field made solid: uv(x,y,z,nx,ny,nz) -> plating, dark(x,y,|z|) = 0 where a bore's edge should be sooty
  const solid = (f, m, lo, hi, o = {}) => { const g = polygonize(f, lo, hi, o.h ?? H), P = g.attributes.position, CC = g.attributes.aCv; if (o.dark) for (let i = 0; i < P.count; i++) { const k = sst(0.10, 0.015, abs(o.dark(P.getX(i), P.getY(i), abs(P.getZ(i))))); CC.setY(i, max(CC.getY(i), k * 1.35)); }
    if (o.uv) { const N = g.attributes.normal, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const [u, v] = o.uv(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)); uv[2 * i] = u; uv[2 * i + 1] = v; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (o.wrap) { const I = g.index.array, U = g.attributes.uv, add_ = [], idx = []; const n0 = U.count; let n = n0;     // the seam at the keel: its own corners
        for (let t = 0; t < I.length; t += 3) { const v = [U.getY(I[t]), U.getY(I[t + 1]), U.getY(I[t + 2])], hi_ = max(...v), lo_ = min(...v); for (let k = 0; k < 3; k++) if (hi_ - lo_ > 0.5 && v[k] < 0.5) { add_.push(I[t + k]); idx.push(n++); } else idx.push(I[t + k]); }
        for (const nm of ['position', 'normal', 'aCv', 'uv']) { const A = g.attributes[nm], s = A.itemSize, B = new Float32Array(n * s); B.set(A.array); add_.forEach((q, i) => { for (let c = 0; c < s; c++) B[(n0 + i) * s + c] = A.array[q * s + c] + (nm === 'uv' && c === 1 ? 1 : 0); }); g.setAttribute(nm, new THREE.BufferAttribute(B, s)); } g.setIndex(idx); } }
    if (o.at) return g; return add(g, m); };
  // the same solid set down again somewhere else
  const again = (g, m, p, ry = 0, s = [1, 1, 1]) => { const q = g.clone(); if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1) q.scale(...s); if (ry) q.rotateY(ry); q.translate(...p); return add(q, m); };
  // a patch of plate or glass laid on the hull where rays from outside strike it
  const patch = (nu, nv, fn, h, m) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv), P = g.attributes.position; let k = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [o, d] = fn(i / nu, 1 - j / nv), q = ray(o, unit(d)), e = i === 0 || i === nu || j === 0 || j === nv; P.setXYZ(k++, ...up(q, nrm(q), e ? -0.03 : h)); } g.computeVertexNormals(); const mm = m; mm.side = THREE.DoubleSide; return add(g, mm); };
  const PPU = HERO ? 250 : 150;
  const wz = (pts) => pts.map(([x, z]) => [x + 7.5, z + 7.5]);
  const paint = (D, pts, css) => { const g = D.g; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = css; g.fill(); };
  const stripes = (D, x, y, w, h, st = 0.22, dark = 'rgba(18,18,16,0.9)', base = '#d9a63a') => { const g = D.g; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); if (base) { g.fillStyle = base; g.fillRect(x, y, w, h); } g.fillStyle = dark; for (let q = x - h; q < x + w + h; q += st * 2) { g.beginPath(); g.moveTo(q, y + h); g.lineTo(q + st, y + h); g.lineTo(q + st + h, y); g.lineTo(q + h, y); g.closePath(); g.fill(); } g.restore(); };
  const hazard = smart({ top: '#e2ddca', wear: 0, chalk: 0.1, foul: 0.2, rust: 0.4, chip: 1, seed: 51, ...sheet(3, 0.6, PPU * 0.8, (D) => stripes(D, 0, 0, 3, 0.6, 0.15)) });
  const floodOn = (o, d, aim, k = 1) => { const p = ray(o, d, 9); box(0.12, 0.07, 0.07, mt.steel, up(p, d, -0.04)); flood(up(p, d, -0.13 * k), unit(aim), k); };
  // plating laid flat on each face by the way it looks: from above, from the side, from ahead (each triangle wholly in one of them)
  const remap = (m, clsOf, P2, uw = 15, vh = 15) => { const g = m.geometry, I = g.index.array, A = g.attributes, P = A.position, N = A.normal, map = new Map(), src = [], cls = [], idx = []; for (let t = 0; t < I.length; t += 3) { const v = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { const q = I[t + k]; v[0] += P.getX(q) / 3; v[1] += P.getY(q) / 3; v[2] += P.getZ(q) / 3; v[3] += N.getX(q) / 3; v[4] += N.getY(q) / 3; v[5] += N.getZ(q) / 3; } const c = clsOf(...v); for (let k = 0; k < 3; k++) { const q = I[t + k] * 4 + c; let j = map.get(q); if (j === undefined) { j = src.length; map.set(q, j); src.push(I[t + k]); cls.push(c); } idx.push(j); } }
    const h = new THREE.BufferGeometry(); for (const nm of ['position', 'normal', 'aCv']) { const S = A[nm], s = S.itemSize, B = new Float32Array(src.length * s); src.forEach((o, i) => { for (let c = 0; c < s; c++) B[i * s + c] = S.array[o * s + c]; }); h.setAttribute(nm, new THREE.BufferAttribute(B, s)); } const U = new Float32Array(src.length * 2); src.forEach((o, i) => { const [cx, cy] = P2(cls[i], P.getX(o), P.getY(o), P.getZ(o)); U[2 * i] = cx / uw; U[2 * i + 1] = 1 - cy / vh; }); h.setAttribute('uv', new THREE.BufferAttribute(U, 2)); h.setIndex(idx); m.geometry = h; return m; };
  const facing = (m, P2) => remap(m, (x, y, z, nx, ny, nz) => (abs(ny) > max(abs(nx), abs(nz)) * 0.9 ? 0 : abs(nz) > abs(nx) ? 1 : 2), P2);
  // round hulls: the angle about the axis; the keel's seam is a class of its own, so is what stands up off the back (flat(x,y,z) -> place)
  const rounding = (m, C, isFlat = null, flat = null) => remap(m, (x, y, z, nx, ny, nz) => (isFlat && isFlat(x, y, z) ? (abs(ny) > 0.62 ? 2 : 3) : y < 0 && abs(z) < 0.35 ? 1 : 0), (c, x, y, z) => { if (c > 1) return flat(c, x, y, z); let q = atan2(z, y); if (c === 1 && q < 0) q += 2 * PI; return [x + 7.5, C / 2 + q * C / (2 * PI)]; }, 15, C);
  const flat3 = (c, x, y, z) => (c === 0 ? [x + 7.5, z + 7.5] : c === 1 ? [x + 7.5, 13.4 - y] : [z + 7.5, 2.4 - y]);           // the canvas: the plan in the middle, the side below it, the front above

  // ------------------------------------------------------------------------------------------------ goods
  // a deep-water container: corrugated walls between a heavy frame, castings at the corners, lock bars, a valve that lets the sea's weight in
  const contField = (hx, hy, hz, per = 0.27, am = 0.055) => { const tri = (t) => sst(0.28, 0.72, abs((((t / per) % 1) + 1) % 1 - 0.5) * 2), e = 0.045; return (x, y, z) => { const ax = abs(x), ay = abs(y), az = abs(z), mx = sst(hx - 0.13, hx - 0.19, ax), my = sst(hy - 0.11, hy - 0.17, ay), mz = sst(hz - 0.11, hz - 0.17, az), k = (0.02 + am * tri(x)) * mx;
    const dx = ax - hx + e + 0.045 * my * mz, dy = ay - hy + e + k * mz, dz = az - hz + e + k * my; return (min(max(dx, dy, dz), 0) + hypot(max(dx, 0), max(dy, 0), max(dz, 0)) - e) * 0.85; }; };
  const contCache = {};
  const container = (x, y, z, hx, hy, hz, m, o = {}) => { const k = [hx, hy, hz].join(); contCache[k] ??= solid(contField(hx, hy, hz, o.per), m, [-hx - 0.12, -hy - 0.12, -hz - 0.12], [hx + 0.12, hy + 0.12, hz + 0.12], { h: HERO ? 0.034 : 0.045, at: 1 }); again(contCache[k], m, [x, y, z]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) box(0.17, 0.15, 0.15, mt.gun, [x + a * (hx - 0.07), y + b * (hy - 0.06), z + c * (hz - 0.06)], null, null, 0.03);
    for (const a of [-1, 1]) { const xe = x + a * (hx - 0.01); for (const q of [-0.62, -0.22, 0.22, 0.62]) { bar([xe, y - hy + 0.1, z + q * hz], [xe, y + hy - 0.1, z + q * hz], 0.026, mt.steel, 8); for (const b of [-0.72, 0.72]) box(0.05, 0.09, 0.1, mt.steel, [xe, y + b * hy, z + q * hz], null, null, 0.015); } for (const q of [-0.42, 0.42]) box(0.04, 0.05, 0.3, mt.steel, [xe + a * 0.03, y - 0.1, z + q * hz], null, null, 0.015); }
    if (o.valve !== false) { const vx = x + (o.vx ?? hx * 0.45), vz = z + (o.vz ?? 0), ty = y + hy - 0.05; cyl(0.17, 0.09, mt.gun, [vx, ty, vz]); ringT(0.13, 0.03, mt.orange, [vx, ty + 0.1, vz]); cyl(0.07, 0.13, mt.steel, [vx, ty, vz]); } };
  // a ribbed hard case with latches
  const caseField = (hx, hy, hz) => (x, y, z) => { const e = 0.09, ax = abs(x), ay = abs(y), az = abs(z), px = sst(hx * 0.42, hx * 0.36, abs(ax - hx * 0.46)), pz = sst(hz * 0.42, hz * 0.36, abs(az - hz * 0.46)), py = sst(hy * 0.8, hy * 0.72, ay), lid = 0.03 * sst(0.035, 0.02, abs(y - hy * 0.42)); const dx = ax - hx + e + 0.05 * pz * py + lid, dy = ay - hy + e + 0.04 * px * pz, dz = az - hz + e + 0.05 * px * py + lid; return (min(max(dx, dy, dz), 0) + hypot(max(dx, 0), max(dy, 0), max(dz, 0)) - e) * 0.85; };
  const hardcase = (x, y, z, hx, hy, hz, m, ry = 0) => { const g = solid(caseField(hx, hy, hz), m, [-hx - 0.12, -hy - 0.12, -hz - 0.12], [hx + 0.12, hy + 0.12, hz + 0.12], { h: HERO ? 0.036 : 0.045, at: 1 }); again(g, m, [x, y, z], ry); const c = cos(ry), s = sin(ry), P = (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c]; for (const q of [-0.5, 0.5]) for (const w of [-1, 1]) box(0.16, 0.2, 0.06, mt.steel, P(q * hx, hy * 0.42, w * (hz - 0.0)), [0, 1, 0], [c, 0, -s], 0.02); for (const a of [-1, 1]) for (const d of [-1, 1]) cyl(0.055, 0.05, mt.gun, P(a * (hx - 0.13), hy - 0.02, d * (hz - 0.13)), 'y', 12); };
  // a drum with rolling hoops, a lid and its bung
  const drum = (x, y, z, r, h, m) => { lathe([[0, 0], [0, r * 0.96], [0.03, r], [h * 0.3, r * 0.985], [h * 0.33, r * 1.05], [h * 0.37, r * 0.985], [h * 0.63, r * 0.985], [h * 0.67, r * 1.05], [h * 0.7, r * 0.985], [h - 0.03, r], [h, r * 0.98], [h, r * 0.9], [h - 0.05, r * 0.87], [h - 0.05, 0]], m, [x, y, z], 'y', 36, 0.5); cyl(r * 0.16, 0.05, mt.steel, [x + r * 0.5, y + h - 0.06, z], 'y', 14); cyl(r * 0.09, 0.045, mt.steel, [x - r * 0.5, y + h - 0.06, z + r * 0.1], 'y', 12); };
  // a strapped bale
  const bale = (x, y, z, hx, hy, hz, m, sx = [-0.45, 0.45]) => { const g = solid((X, Y, Z) => { let p = 0; for (const q of sx) p = max(p, 0.09 * Math.exp(-(((X - q * hx) / 0.1) ** 2))); const b = 0.035 * (sin(X * 9 + Z * 4) * sin(Z * 8 + Y * 3) + sin(Y * 11 + X * 5) * 0.6); return (rbox(X, Y, Z, hx, hy, hz, 0.24) + p + b) * 0.75; }, m, [-hx - 0.15, -hy - 0.15, -hz - 0.15], [hx + 0.15, hy + 0.15, hz + 0.15], { h: HERO ? 0.04 : 0.055, at: 1 }); again(g, m, [x, y, z]); for (const q of sx) for (const [A, B] of [[[0, hy - 0.05, -hz + 0.16], [0, hy - 0.05, hz - 0.16]], [[0, hy - 0.16, hz - 0.05], [0, -hy, hz - 0.05]], [[0, hy - 0.16, -hz + 0.05], [0, -hy, -hz + 0.05]]]) beam([x + q * hx, y + A[1], z + A[2]], [x + q * hx, y + B[1], z + B[2]], abs(A[1] - B[1]) > 0.2 ? 0.035 : 0.12, abs(A[1] - B[1]) > 0.2 ? 0.12 : 0.035, mt.orange); };
  // a tank in a lifting frame
  const tankFrame = (x, y, z, hx, hy, hz, m) => { for (const b of [-1, 1]) for (const c of [-1, 1]) { beam([x - hx, y + b * hy, z + c * hz], [x + hx, y + b * hy, z + c * hz], 0.1, 0.1, mt.gun); for (const a of [-1, 1]) if (c > 0) beam([x + a * hx, y + b * hy, z - hz], [x + a * hx, y + b * hy, z + hz], 0.1, 0.1, mt.gun); } for (const a of [-1, 1]) for (const c of [-1, 1]) { bar([x + a * hx, y - hy, z + c * hz], [x + a * hx, y + hy, z + c * hz], 0.055, mt.gun); }
    const r = min(hy, hz) - 0.07, l = hx - 0.06; lathe([[-l, 0], [-l + 0.03, r * 0.5], [-l + 0.13, r * 0.86], [-l + 0.28, r], [l - 0.28, r], [l - 0.13, r * 0.86], [l - 0.03, r * 0.5], [l, 0]], m, [x, y, z], 'x', 44, 0.9); for (const q of [-0.45, 0.45]) lathe([[-0.05, r], [-0.05, r + 0.03], [0.05, r + 0.03], [0.05, r]], mt.steel, [x + q * hx, y, z], 'x', 44); cyl(0.16, 0.14, mt.gun, [x, y + r - 0.03, z]); cyl(0.09, 0.2, mt.steel, [x, y + r - 0.03, z]); for (const a of [-1, 1]) bar([x + a * hx, y + hy, z - hz], [x + a * 0.1, y + hy, z + hz], 0.03, mt.gun); };
  // a round window: a bolted ring, thick glass with a faint light behind it
  const port = (x, y, s, r) => { const p = side(x, y, s), n = nrm(p); lathe([[-0.05, r * 1.5], [0.05, r * 1.48], [0.09, r * 1.35], [0.09, r * 1.04], [0.0, r]], mt.steel, p, n, 30); lathe([[0.02, r * 1.02], [0.045, r * 0.8], [0.06, r * 0.4], [0.065, 0]], mt.port, p, n, 28).castShadow = false; bar(up(p, [1, 0, 0], -r * 1.02).map((v, i) => v + n[i] * 0.07), up(p, [1, 0, 0], r * 1.02).map((v, i) => v + n[i] * 0.07), 0.018, mt.gun, 6); const u = unit([n[1], -n[0], 0]), w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2, q = up(up(up(p, u, cos(a) * r * 1.22), w, sin(a) * r * 1.22), n, 0.08); cyl(0.026, 0.04, mt.gun, q, n, 8); } };
  // plating shared by the round hulls: v(a) = the canvas row at angle a from the top
  const roundUV = (C, cy = 0, cz = 0) => (x, y, z) => { const a = atan2(z - cz, y - cy); return [(x + 7.5) / 15, 1 - (0.5 + a / (2 * PI))]; };
  const plating = (D, C, x0, x1, dx, rows, k = 0.14) => { const rh = C / rows; for (let r = 0; r < rows; r++) for (let x = x0 - (r % 2) * dx / 2; x < x1; x += dx) { D.tint([[x, r * rh], [x + dx, r * rh], [x + dx, r * rh + rh], [x, r * rh + rh]], R(-k, k * 0.6)); D.seam([[x, r * rh], [x, r * rh + rh]], 0.02, false, 0.55); } for (let r = 0; r < rows; r++) D.seam([[x0, r * rh], [x1, r * rh]], 0.02, false, 0.55); };
  const rivets = (D, A, B, st = 0.12) => { const n = Math.round(hypot(B[0] - A[0], B[1] - A[1]) / st); for (let i = 0; i <= n; i++) D.bolt(lerp(A[0], B[0], i / n), lerp(A[1], B[1], i / n), 0.016); };
  const OR = 'rgba(214,104,32,0.94)', OC = HERO ? 'rgba(255,172,66,0.95)' : 'rgba(255,146,52,0.95)', GN = 'rgba(70,78,82,0.93)', rusty = '86,40,16', salt = '225,232,224';

  // =============================================================================================== a: the Pannier
  function pannier() {
    const RR = 1.78, body = { x1: 4.45, rf: 2.1, x2: 3.05, rb: 1.65, w: RR, h: RR }, W0 = [6.02, 0.98, 0], WN = unit([0.80, 0.60, 0]), WR = 0.66;
    const cutW = (x, y, z) => { const p = [x - W0[0], y - W0[1], z], s = p[0] * WN[0] + p[1] * WN[1], r = sqrt(max(0, p[0] * p[0] + p[1] * p[1] + z * z - s * s)); return max(r - WR, -s); };
    const TX = 2.62, TY = -0.12;
    const F1 = (x, y, z) => { const a = abs(z); let d = hullTube(x, y, z, body);
      d = smin(d, rbox(x - 3.55, y - 1.62, z, 0.98, 0.46, 0.66, 0.2), 0.28);                                          // the access trunk
      d = smin(d, caps(x, y + 1.0, a - 1.42, [2.75, 0, 0], [4.7, 0, 0], 0.5), 0.3);                                    // a ballast tank low on each flank
      for (const q of [2.05, 4.62]) { const px = q > body.x1 ? (q - body.x1) / body.rf : q < body.x2 ? (q - body.x2) / body.rb : 0, rr = RR * sqrt(1 - px * px); d = smin(d, max(abs(x - q) - 0.1, hypot(y, z) - rr - 0.07) , 0.05); }   // frames shrunk on
      d = smax(d, -cutW(x, y, z), 0.05); d = smax(d, -(hypot(x - TX, y - TY) - 0.36), 0.05);                             // the window's well; the cross thruster's tunnel
      return d; };
    const F2 = (x, y, z) => { const a = abs(z); let d = cylX(x, y, z, -6.1, -5.0, 1.16, 0.22);
      d = smin(d, fin(x, a - 0.8, y, -5.15, -5.55, -6.35, -6.45, 2.0, 0.17, 0.11, 0.05), 0.22);                         // the planes
      d = smin(d, fin(x, abs(y) - 0.8, z, -5.2, -5.6, -6.3, -6.4, 1.15, 0.15, 0.09, 0.05), 0.2);                        // the rudders
      const ex = x + 6.0 + abs(y) * 0.35, k = hypot(ex / 0.76, y / 0.54); return smin(d, max((k - 1) * 0.45, abs(a - 2.86) - 0.085) - 0.02, 0.1); };
    F = (x, y, z) => min(F1(x, y, z), F2(x, y, z));
    const C = 2 * PI * RR, plates = sheet(15, C, PPU, (D) => { const v = (a) => C / 2 + a * C / (2 * PI);
      plating(D, C, 0, 15, 1.12, 12);
      paint(D, [[9.55, 0], [10.0, 0], [10.0, C], [9.55, C]], OR); paint(D, [[12.62, 0], [12.86, 0], [12.86, C], [12.62, C]], OR); for (const x of [9.55, 10.0, 12.62, 12.86]) D.seam([[x, 0], [x, C]], 0.016);
      for (const x of [9.42, 11.75, 13.1]) { D.weld([[x, 0], [x, C]], 0.05); D.seam([[x - 0.06, 0], [x - 0.06, C]], 0.02); } for (const x of [9.2, 11.6]) rivets(D, [x, 0], [x, C], 0.13);
      for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) { D.slot(11.0 + i * 0.13, v(s * 1.02), 0.06, 0.42); D.streak(11.0 + i * 0.13, v(s * 1.16), R(-0.05, 0.05), s * R(0.3, 1.0), 0.06, rnd() < 0.5 ? rusty : salt, 0.5); }
        D.panel(10.55, v(s * 0.86), 0.62, 0.7, 0.06, -0.12, 1); D.panel(12.2, v(s * 0.72), 0.5, 0.5, 0.06, 0.1, 1); D.panel(11.5, v(s * 2.62), 1.7, 0.9, 0.08, -0.2, -1);
        for (let i = 0; i < 6; i++) D.slot(10.35 + i * 0.28, v(s * 2.2), 0.17, 0.07);
        for (let i = 0; i < 40; i++) D.streak(R(8.8, 13.9), v(s * R(0.5, 1.9)), R(-0.06, 0.06), s * R(0.25, 1.3), R(0.02, 0.09), rnd() < 0.55 ? rusty : salt, R(0.15, 0.5)); }
      stripes(D, 9.58, v(0) - 1.0, 0.4, 2.0, 0.14, 'rgba(24,22,18,0.85)', null);
      paint(D, [[2, 2], [6, 2], [6, 9], [2, 9]], '#f2f2f2'); for (const x of [3.35, 4.65]) D.seam([[x, 2.4], [x, 8.6]], 0.02); for (const y of [4.3, 6.4]) D.seam([[2, y], [6, y]], 0.02); for (const x of [3.1, 4.9]) rivets(D, [x, 2.5], [x, 8.5]); for (let i = 0; i < 16; i++) D.streak(R(2.5, 5.5), R(3, 8), R(-0.1, 0.1), R(0.1, 0.5), R(0.02, 0.07), rnd() < 0.5 ? rusty : salt, R(0.15, 0.4)); });
    const trunk = [(x, y, z) => x > 2.3 && x < 4.8 && y > 1.62 && hypot(y, z) > RR * 1.035, (c, x, y, z) => (c === 2 ? [x + 0.45, 5.35 + z] : [x + 0.45, 9.0 - y])];
    rounding(solid(F1, smart({ top: '#a9aca1', low: '#84402c', line: '#d8d4be', boot: -0.62, ...plates, wear: 0.7, chalk: 0.2, foul: 0.4, rust: 0.38, silt: 0.32, chip: 0.7, seed: 14, rough: 0.55, metal: 0.06 }), [1.2, -2.0, -2.15], [6.8, 2.4, 2.15], { dark: (x, y, a) => min(abs(hypot(x - TX, y - TY) - 0.36) + max(0, 1.2 - a), 9) }), C, ...trunk);
    rounding(solid(F2, smart({ top: '#a9aca1', low: '#84402c', line: '#d8d4be', boot: -0.62, ...plates, wear: 0.9, chalk: 0.2, foul: 0.4, rust: 0.45, silt: 0.32, chip: 0.7, seed: 19 }), [-6.8, -2.15, -3.15], [-4.8, 2.15, 3.2]), C, (x, y, z) => hypot(y, z) > 1.3, (c, x, y, z) => (c === 2 ? [x + 9.6, 5.35 + z * 0.8] : [x + 9.6, 5.35 + y]));
    // the machines' window: a heavy bolted ring, a dome of dark glass, their own light in it
    lathe([[-0.12, WR - 0.02], [-0.12, WR + 0.12], [0.06, WR + 0.16], [0.16, WR + 0.1], [0.17, WR - 0.06], [0.05, WR - 0.1]], mt.steel, W0, WN, 56); { const u = unit([-WN[1], WN[0], 0]); for (let i = 0; i < 16; i++) { const a = i * PI / 8, q = [W0[0] + u[0] * cos(a) * (WR + 0.02) + WN[0] * 0.15, W0[1] + u[1] * cos(a) * (WR + 0.02) + WN[1] * 0.15, sin(a) * (WR + 0.02)]; cyl(0.034, 0.06, mt.gun, q, WN, 8); } }
    { const p = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI / 2; p.push([0.02 + 0.42 * sin(a), (WR - 0.05) * cos(a)]); } lathe(p, mt.glassy, W0, WN, 48); ringT(WR - 0.12, 0.026, mt.ring, up(W0, WN, 0.2), WN, false); for (const z of [-0.2, 0.2]) { const q = up([W0[0], W0[1], z], WN, 0.38); cyl(0.09, 0.07, mt.gun, q, WN, 18); cyl(0.05, 0.085, mt.small, q, WN, 14).castShadow = false; } light(...up(W0, WN, 0.9), TEAM, 0.5, 2.2); }
    // cross thruster: a small screw behind bars in a tunnel through the hull
    for (const s of [-1, 1]) { const zz = abs(side(TX, TY + 0.5, s)[2]); ringT(0.4, 0.05, mt.orange, [TX, TY, s * (zz - 0.06)], [0, 0, 1]); for (let i = 0; i < 4; i++) { const a = i * PI / 4; bar([TX + cos(a) * 0.38, TY + sin(a) * 0.38, s * (zz - 0.05)], [TX - cos(a) * 0.38, TY - sin(a) * 0.38, s * (zz - 0.05)], 0.022, mt.steel, 6); } cyl(0.1, 0.1, mt.bronze, [TX, TY, s * (zz - 0.4)], [0, 0, 1], 14); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; box(0.26, 0.03, 0.12, mt.bronze, [TX + cos(a) * 0.2, TY + sin(a) * 0.2, s * (zz - 0.35)], [-sin(a) * 0.8, cos(a) * 0.8, 0.6], [cos(a), sin(a), 0], 0.01); } }
    for (const s of [-1, 1]) { port(4.05, 0.42, s, 0.19); port(4.9, 0.42, s, 0.19); }
    lamp([6.52, -0.46, 0], 0.46, lampDir, mt.orange); lathe([[-0.85, 0.7], [-0.5, 0.66], [-0.2, 0.58], [-0.02, 0.53], [0.02, 0.5]], mt.bone, [6.5, -0.46, 0], lampDir, 40); lathe([[-0.2, 0.585], [-0.18, 0.62], [-0.06, 0.6], [-0.04, 0.55]], mt.orange, [6.5, -0.46, 0], lampDir, 40); for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { const a = 0.62 + i * 0.17, q = ray([3.3, cos(a) * 3, s * sin(a) * 3], [0, -cos(a), -s * sin(a)]), n = nrm(q), e = up(q, n, 0.09); tube([[3.12, q[1], q[2]], [3.12, e[1], e[2]], [3.48, e[1], e[2]], [3.48, q[1], q[2]]], 0.022, mt.cream, true, 6); } const [e, k] = on(5.0, s * 0.62); box(0.26, 0.1, 0.2, mt.gun, e, k); ringT(0.12, 0.032, mt.steel, up(e, k, 0.13), [0, 0, 1]); }
    for (const s of [-1, 1]) tube([[5.9, -0.62, s * 0.98], [6.4, -0.76, s * 0.82], [6.8, -0.86, s * 0.42], [6.88, -0.9, 0]], 0.06, mt.orange);
    hatch(3.82, 0, 0.36); mastSet(2.98, 2.02, 0, 0.62); for (const s of [-1, 1]) { rail([4.35, 3.75, 3.1, 2.7].map((x) => top(x, s * 0.56)), 0.17); strip([5.55, 5.15, 4.75, 4.35, 3.95, 3.55, 3.15, 2.75, 2.4].map((x) => top(x, s * 1.02)), 0.045, 0.42); for (const x of [5.2, 4.3, 3.3]) { const a = 2.25, q = ray([x, cos(a) * 3, s * sin(a) * 3], [0, -cos(a), -s * sin(a)]); plateOn(q, nrm(q), 0.34, 0.12, mt.zinc); } }
    floodOn([1.5, 2.25, 0.3], [1, -0.02, 0], [-0.8, -0.55, 0.2]); floodOn([1.5, 2.25, -0.3], [1, -0.02, 0], [-0.8, -0.55, -0.2]);

    // the spine: four chords, posts and diagonals; gas bottles and hoses inside it
    const TZ = 0.45, TT = 1.2, TB = -0.98, XA = 2.0, XB = -5.05, N = 9; for (const s of [-1, 1]) for (const y of [TT, TB]) bar([XA, y, s * TZ], [XB, y, s * TZ], 0.09, mt.steel, 14);
    for (let i = 0; i <= N; i++) { const x = lerp(1.62, -4.9, i / N), x2 = lerp(1.62, -4.9, (i + 1) / N); for (const s of [-1, 1]) { bar([x, TT, s * TZ], [x, TB, s * TZ], 0.055, mt.steel); if (i < N) bar([i % 2 ? x : x2, TT, s * TZ], [i % 2 ? x2 : x, TB, s * TZ], 0.045, mt.steel); box(0.2, 0.2, 0.05, mt.steel, [x, TT - 0.1, s * (TZ + 0.06)], null, null, 0.015); } for (const y of [TT, TB]) bar([x, y, -TZ], [x, y, TZ], 0.055, mt.steel); if (i < N) for (const [y, r] of [[TT, 0.04], [TB, 0.04]]) bar([x, y, i % 2 ? -TZ : TZ], [x2, y, i % 2 ? TZ : -TZ], r, mt.steel); }
    for (const [y, m, x0, n] of [[0.42, mt.bone, 1.25, 4], [-0.42, mt.bone, 1.0, 4]]) for (let i = 0; i < n; i++) { const x = x0 - i * 1.52; lathe([[-1.36, 0], [-1.34, 0.12], [-1.24, 0.26], [-1.1, 0.31], [-0.2, 0.31], [-0.08, 0.24], [0.0, 0.1], [0.07, 0.09], [0.08, 0]], i === 1 ? mt.ochre : m, [x, y, 0], 'x', 28); for (const q of [-0.35, -1.0]) lathe([[-0.05, 0.31], [-0.05, 0.345], [0.05, 0.345], [0.05, 0.31]], mt.gun, [x + q, y, 0], 'x', 28); }
    for (const [z, y] of [[0.3, 0.86], [-0.3, 0.86], [0.12, 0.92]]) tube([[2.1, y, z], [0.4, y - 0.03, z], [-1.6, y + 0.02, z * 1.05], [-3.4, y - 0.02, z], [-5.1, y - 0.1, z]], 0.045, z > 0.2 ? mt.rubber : mt.orange);
    lathe([[-0.1, 1.02], [-0.1, 1.42], [0, 1.47], [0.1, 1.42], [0.1, 1.02]], mt.gun, [1.82, 0, 0], 'x', 56); for (let i = 0; i < 20; i++) { const a = i * PI / 10; cyl(0.035, 0.07, mt.steel, [1.68, cos(a) * 1.3, sin(a) * 1.3], 'x', 8); } lathe([[0, 0], [0, 1.2]].reverse(), mt.gun, [1.75, 0, 0], 'x', 40); lathe([[-5.14, 0], [-5.14, 1.05], [-5.06, 1.2], [-4.94, 1.2], [-4.92, 1.02], [-4.92, 0]], mt.gun, [0, 0, 0], 'x', 56);
    for (const s of [-1, 1]) strip([1.45, 0.6, -0.3, -1.2, -2.1, -3.0, -3.9, -4.75].map((x) => [x, TT + 0.06, s * TZ]), 0.05, 0.42, [0, 1, 0]);

    // the panniers: shelves out from the spine's foot, a pair of claws from its head over each container
    const HX = 1.52, HY = 0.93, HZ = 0.95, CZ = 1.64, CX = [-0.2, -3.36], PC = [[mt.ochre, 'a'], [mt.sage, 'b'], [mt.cream, 'c'], [mt.oxide, 'd']]; let ci = 0;
    for (const cx of CX) for (const s of [-1, 1]) {
      for (const q of [-0.92, 0.92]) { const x = cx + q; beam([x, TB - 0.1, s * 0.2], [x, TB - 0.1, s * 2.66], 0.2, 0.15, mt.gun); box(0.22, 0.34, 0.1, mt.orange, [x, TB + 0.04, s * 2.68], null, null, 0.03); bar([x, TB - 0.1, s * 1.7], [x, TB + 0.75, s * TZ], 0.045, mt.steel); }
      bar([cx + 1.4, TB - 0.1, s * 2.62], [cx - 1.4, TB - 0.1, s * 2.62], 0.06, mt.steel); bar([cx + 0.92, TB - 0.1, s * 0.5], [cx - 0.92, TB - 0.1, s * 2.55], 0.04, mt.steel); bar([cx - 0.92, TB - 0.1, s * 0.5], [cx + 0.92, TB - 0.1, s * 2.55], 0.04, mt.steel); bar([cx + 1.4, TB - 0.1, s * 1.5], [cx - 1.4, TB - 0.1, s * 1.5], 0.04, mt.steel);
      if (LOAD) { const [m] = PC[ci]; container(cx, -0.03, s * CZ, HX, HY, HZ, m, { vx: ci % 2 ? 0.42 : -0.42, vz: s * 0.25 }); }
      ci++;
      for (const q of [-0.92, 0.92]) { const x = cx + q, h = [x, TT - 0.06, s * (TZ + 0.2)]; cyl(0.13, 0.34, mt.gun, [x - 0.17, h[1], h[2]], 'x', 18); box(0.3, 0.2, 0.2, mt.steel, [x, TT - 0.06, s * (TZ + 0.06)], null, null, 0.02);
        const th = LOAD ? -0.02 : 1.02, D = (a, l) => [0, sin(a) * l, s * cos(a) * l], A = h, B = up(A, D(th, 1), 2.08), Cc = up(B, D(th - 0.6, 1), 0.26), E = up(Cc, D(th - PI / 2 + 0.03, 1), 0.52);
        beam(A, B, 0.2, 0.14, mt.orange, D(th + PI / 2, 1)); beam(B, Cc, 0.2, 0.13, mt.orange, D(th - 0.6 + PI / 2, 1)); beam(Cc, E, 0.2, 0.11, mt.orange, D(th, 1)); box(0.24, 0.16, 0.22, mt.rubber, up(E, D(th + PI, 1), 0.03), D(th, 1), [1, 0, 0], 0.03); bar(up(up(A, D(th, 1), 0.2), D(th + PI / 2, 1), 0.14), up(up(A, D(th, 1), 1.15), D(th + PI / 2, 1), 0.12), 0.055, mt.steel); bar(up(up(A, D(th, 1), 1.0), D(th + PI / 2, 1), 0.12), up(up(A, D(th, 1), 1.75), D(th + PI / 2, 1), 0.1), 0.032, mt.zinc); cyl(0.05, 0.24, mt.steel, up(up(A, D(th, 1), 1.75), [1, 0, 0], -0.12), 'x', 10); }
    }
    // skids
    for (const s of [-1, 1]) { tube([[4.6, -1.62, s * 1.0], [4.1, -1.86, s * 1.12], [3.0, -1.95, s * 1.2], [0, -1.95, s * 1.2], [-3, -1.95, s * 1.2], [-4.8, -1.95, s * 1.2], [-5.3, -1.82, s * 1.2]], 0.11, mt.gun); for (const x of [-1.12, 0.72, -2.44, -4.28]) bar([x, TB - 0.15, s * 0.9], [x, -1.92, s * 1.2], 0.06, mt.steel); bar([3.2, -1.4, s * 1.0], [3.2, -1.92, s * 1.2], 0.07, mt.steel); }
    // the tail: a five-bladed screw behind a guard hoop
    lathe([[-6.75, 0.27], [-6.45, 0.4], [-6.2, 0.62], [-6.02, 0.95]], mt.gun, [0, 0, 0], 'x', 40); propeller(-6.66, 0, 0, 1.32, { n: 5, chord: 0.86, skew: 0.6, pit: 2.6, boss: 0.46 }); ringT(1.5, 0.055, mt.orange, [-6.6, 0, 0], [1, 0, 0]); for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; bar([-5.95, cos(a) * 1.08, sin(a) * 1.08], [-6.6, cos(a) * 1.5, sin(a) * 1.5], 0.04, mt.orange); } ringT(1.18, 0.035, mt.ring, [-5.5, 0, 0], [1, 0, 0], false);
    for (const s of [-1, 1]) { strip([-5.62, -5.85, -6.1, -6.35, -6.6].map((x) => top(x, s * 2.86)), 0.045, 0.5, [0, 1, 0]); for (const x of [-5.75, -6.05]) plateOn(top(x, s * 1.75), [0, 1, 0], 0.26, 0.1, mt.zinc, 0.07); }
    light(-7.0, 0.8, 0.8, TEAM, 0.7, 2.6); light(-7.0, 0.8, -0.8, TEAM, 0.7, 2.6); light(4.9, 2.6, 0, '#bfe6f5', 1.6, 3.4); light(0.9, 2.4, 0, '#ffe2b8', 1.5, 3.6); light(-2.2, 2.3, 0, '#d8ecf2', 0.9, 3.6);
  }

  // =============================================================================================== b: the Barge
  // load=3: a Drop Outpost folded for the trip (b/dropost.js, the same pod): its legs drawn up, its mast laid along the roof, its two crates, its fuel bladder rolled, all strapped down
  function kitLoad(y, CT, IN) {
    const px = -0.75, R1 = 1.34, pod = smart({ top: '#525a50', metal: 0.25, rough: 0.55, chalk: 0.22, foul: 0.2, rust: 0.25, silt: 0.12, seed: 61, chip: 0.8 }), podD = smart({ top: '#41473f', metal: 0.25, rough: 0.6, chalk: 0.2, foul: 0.2, rust: 0.25, seed: 62 }), khaki = smart({ top: '#7a6a48', metal: 0, rough: 0.7, chalk: 0.12, foul: 0.25, rust: 0.1, seed: 63, chip: 0.7 }), web = smart({ top: '#c9641c', wear: 0, rust: 0, chip: 0, foul: 0.25, seed: 77, side: THREE.DoubleSide }), black = smart({ top: '#1c1d1f', metal: 0, rough: 0.5, chalk: 0.12, foul: 0.1, rust: 0, silt: 0.1, chip: 0, seed: 64 });
    const oct = (r0, r1, h, m, y0) => { let g = new THREE.CylinderGeometry(r1, r0, h, 8, 1); g.rotateY(PI / 8); g.translate(px, y0 + h / 2, 0); g = g.toNonIndexed(); g.computeVertexNormals(); return add(g, m); };
    oct(R1, R1 * 0.95, 0.95, pod, y); oct(R1 * 0.95, R1 * 0.78, 0.32, pod, y + 0.95); oct(R1 * 0.74, R1 * 0.7, 0.1, podD, y + 1.25);
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * PI / 4, c = cos(a), d = sin(a), r = R1 * 0.955 * cos(PI / 8), at = (q, h, w = 0) => [px + c * q - d * w, y + h, d * q + c * w]; // its team band along the shoulder, and a seam down every corner
      tube([at(r + 0.01, 0.93, -0.42), at(r + 0.01, 0.93, 0.42)], 0.05, mt.strip, false, 6); if (k % 2) light(...at(r + 0.2, 1.15), TEAM, 0.5, 1.8);
      const e = k * PI / 4; bar([px + cos(e) * R1 * 0.93, y + 0.97, sin(e) * R1 * 0.93], [px + cos(e) * R1 * 0.78, y + 1.28, sin(e) * R1 * 0.78], 0.035, mt.steel); }
    { const q = [px, y + 1.34, 0], n = [0, 1, 0]; lathe([[0, 0.42], [0.1, 0.42], [0.13, 0.38], [0.13, 0.3], [0.1, 0.28]], mt.gun, q, n); lathe([[0.05, 0.28], [0.14, 0.26], [0.17, 0.12], [0.18, 0]], mt.steel, q, n); ringT(0.17, 0.022, mt.gun, [px, y + 1.55, 0], n); }
    // the four legs, folded up beside the pod with their crush pads on top; the mast laid across, its beacon dark
    for (const a of [PI / 4, 3 * PI / 4, 5 * PI / 4, 7 * PI / 4]) { const c = cos(a), d = sin(a), P0 = [px + c * R1 * 0.98, y + 0.15, d * R1 * 0.98], P1 = [px + c * R1 * 0.8, y + 1.42, d * R1 * 0.8]; beam(P0, P1, 0.16, 0.14, mt.steel, [c, 0, d]); cyl(0.24, 0.09, podD, up(P1, [0, 1, 0], 0.02), [0.25 * c, 1, 0.25 * d], 20); ringT(0.15, 0.02, mt.steel, up(P1, [0, 1, 0], 0.13), [0.25 * c, 1, 0.25 * d]); }
    bar([px - 1.0, y + 1.6, 0.42], [px + 1.05, y + 1.6, 0.5], 0.045, mt.steel); for (const x of [-0.5, 0.35]) bar([px + x, y + 1.6, 0.26], [px + x, y + 1.6, 0.68], 0.028, mt.steel); lathe([[-0.1, 0], [-0.07, 0.09], [0, 0.12], [0.07, 0.09], [0.1, 0]], mt.cream, [px + 1.12, y + 1.6, 0.5], 'x', 18);
    // forward its two crates; aft the fuel bladder rolled up, and the charging post
    for (const [x, z, a] of [[1.75, -0.74, 0.03], [1.7, 0.76, -0.04]]) { hardcase(x, y + 0.42, z, 0.72, 0.42, 0.62, khaki, a); box(1.5, 0.05, 0.16, mt.steel, [x, y + 0.86, z], null, null, 0.02); box(0.2, 0.06, 0.2, mt.cream, [x - 0.36, y + 0.87, z + 0.3], null, null, 0.02); }
    for (const [x, r, h] of [[-2.7, 0.3, 0.32], [-3.25, 0.34, 0.36], [-2.98, 0.27, 0.86]]) ribbed([[x, y + h, -1.25], [x + 0.03, y + h + 0.01, -0.4], [x - 0.02, y + h, 0.45], [x, y + h, 1.25]], (t) => r * (0.86 + 0.14 * sst(0, 0.08, min(t, 1 - t))) + 0.012 * sin(t * 60), black, 120, 16); for (const z of [-0.8, 0.8]) tube([[-3.64, y + 0.2, z], [-3.5, y + 0.72, z], [-2.98, y + 1.16, z], [-2.5, y + 0.72, z], [-2.36, y + 0.2, z]], 0.045, mt.ochre);
    box(0.3, 0.3, 1.5, mt.cream, [-4.2, y + 0.17, -0.5], null, null, 0.04); box(0.32, 0.32, 0.16, mt.steel, [-4.2, y + 0.17, 0.2], null, null, 0.03); hardcase(-4.25, y + 0.3, 0.95, 0.42, 0.3, 0.4, khaki, 0.05);
    // the straps, from rail to rail over it all
    for (const [x, h] of [[1.72, 0.92], [px + 0.52, 1.47], [px - 0.52, 1.47], [-2.98, 1.16]]) { const w = 0.075, P = [], I = []; let i = 0; for (let z = -1.7; z <= 1.701; z += 0.085) { const u = abs(z), t = y + (abs(x - px) < 1 ? lerp(h, 1.0, sst(0.85, 1.25, u)) : h * (1 - 0.1 * sst(1.0, 1.4, u))), v = lerp(t, CT + 0.05, sst(1.25, 1.62, u)) + 0.035; P.push(x - w, v, z, x + w, v, z); if (i) I.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1); i++; } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); add(q, web); for (const s of [-1, 1]) box(0.22, 0.09, 0.16, mt.steel, [x, CT + 0.08, s * 1.66], null, null, 0.02); }
  }
  function barge() {
    const HZ = 2.48, HY = -0.14, FL = -0.6, X0 = -5.35, X1 = 3.3, IN = 1.56, CT = 0.72;
    const bridge = { x1: 0.2, rf: 1.15, x2: -0.45, rb: 0.75, w: 1.22, h: 1.02 };
    F = (x, y, z) => { const a = abs(z);
      let d = hullTube(x, y - HY, a - HZ, { x1: 3.9, rf: 1.7, x2: -3.7, rb: 2.75, w: 0.8, h: 0.84 });                       // the side hulls
      d = smin(d, hullTube(x, y - HY, z, { x1: 4.7, rf: 1.75, x2: 4.4, rb: 1.3, w: 2.95, h: 0.8 }), 0.45);                // the bow that joins them
      d = smin(d, rbox(x - (X0 + 3.75) / 2, y + 0.12, z, (3.75 - X0) / 2, 0.84, 1.95, 0.07), 0.12);                         // the box of the hold
      d = smin(d, rbox(x + 0.35, y - 0.62, a - 2.5, 4.0, 0.14, 0.36, 0.05), 0.08);                                          // walkways on the side hulls
      d = smax(d, -rbox(x - (X0 - 1 + X1) / 2, y - FL - 1.6, z, (X1 - X0 + 1) / 2, 1.6, IN, 0.05), 0.04);                    // the hold, open at the stern
      d = smin(d, hullTube(x - 4.72, y - 0.6, z, bridge), 0.3);                                                             // the bridge
      d = smin(d, fin(x, y - 0.5, a - HZ, -4.5, -5.0, -6.05, -6.15, 1.0, 0.11, 0.07, 0.05), 0.16);                          // a fin on each stern
      return d; };
    const plates = sheet(15, 15, PPU, (D) => {
      for (const s of [-1, 1]) { const zc = 7.5 + s * HZ;
        // side hulls: ochre work paint, courses of plate, vents, the walkway's mats
        paint(D, [[0.5, zc - s * 0.55], [11.35, zc - s * 0.55], [11.35, zc + s * 1.0], [0.5, zc + s * 1.0]], OC);
        for (let x = 1.2; x < 11.3; x += 0.92) { D.tint([[x, zc - 0.9], [x + 0.92, zc - 0.9], [x + 0.92, zc + 0.9], [x, zc + 0.9]], R(-0.2, 0.08)); D.seam([[x, zc - 0.9], [x, zc + 0.9]], 0.02); }
        for (const q of [0.38, -0.38]) D.seam([[2.8, zc + q], [11.7, zc + q]], 0.03); { paint(D, [[3.3, zc - 0.27], [11.0, zc - 0.27], [11.0, zc + 0.27], [3.3, zc + 0.27]], 'rgba(122,132,134,0.96)'); D.seam([[3.3, zc - 0.27], [11.0, zc - 0.27], [11.0, zc + 0.27], [3.3, zc + 0.27]], 0.02, true); for (let x = 3.42; x < 10.95; x += 0.14) D.seam([[x, zc - 0.24], [x + 0.07, zc], [x, zc + 0.24]], 0.018, false, 0.5); }
        for (const x0 of [9.6, 6.6, 3.9]) for (let i = 0; i < 6; i++) { D.slot(x0 - i * 0.13, zc + s * 0.6, 0.06, 0.3); D.streak(x0 - i * 0.13, zc + s * 0.7, R(-0.05, 0.05), s * R(0.1, 0.3), 0.06); }
        paint(D, [[10.3, zc - 0.95], [10.75, zc - 0.95], [10.75, zc + 0.95], [10.3, zc + 0.95]], OR); paint(D, [[2.7, zc - 0.95], [2.95, zc - 0.95], [2.95, zc + 0.95], [2.7, zc + 0.95]], GN);
        // coaming tops
        paint(D, [[2.1, 7.5 + s * 1.62], [11.1, 7.5 + s * 1.62], [11.1, 7.5 + s * 1.88], [2.1, 7.5 + s * 1.88]], GN); D.seam([[2.1, 7.5 + s * 1.62], [11.1, 7.5 + s * 1.62], [11.1, 7.5 + s * 1.88], [2.1, 7.5 + s * 1.88]], 0.02, true);
        for (let i = 0; i < 40; i++) D.streak(R(2, 12.5), zc + s * R(-0.5, 0.6), R(-0.4, 0.4), s * R(0.05, 0.4), R(0.02, 0.07), rnd() < 0.55 ? rusty : salt, R(0.15, 0.45)); }
      // the hold's floor: planks, roller tracks, lashing eyes
      paint(D, [[1.5, 5.94], [10.8, 5.94], [10.8, 9.06], [1.5, 9.06]], 'rgba(96,104,106,0.9)'); for (let x = 1.9; x < 10.8; x += 0.42) { D.tint([[x, 5.94], [x + 0.42, 5.94], [x + 0.42, 9.06], [x, 9.06]], R(-0.18, 0.1)); D.seam([[x, 5.94], [x, 9.06]], 0.022); } for (const z of [6.35, 7.5, 8.65]) { paint(D, [[2, z - 0.09], [10.7, z - 0.09], [10.7, z + 0.09], [2, z + 0.09]], 'rgba(20,24,26,0.8)'); D.seam([[2, z - 0.1], [10.7, z - 0.1]], 0.02); D.seam([[2, z + 0.1], [10.7, z + 0.1]], 0.02); }
      stripes(D, 10.5, 5.94, 0.26, 3.12, 0.13); stripes(D, 2.0, 5.94, 0.26, 3.12, 0.13);
      // the bow
      for (const x of [11.75, 12.6, 13.3]) D.seam([[x, 4.4], [x, 10.6]], 0.022); for (const z of [5.0, 5.9, 9.1, 10.0]) D.seam([[11.0, z], [14.4, z]], 0.022); rivets(D, [11.62, 4.6], [11.62, 10.4]); for (const s of [-1, 1]) { D.panel(12.55, 7.5 + s * 1.95, 0.66, 0.66, 0.06, -0.12, 1); for (let i = 0; i < 5; i++) D.slot(12.05 + i * 0.13, 7.5 + s * 2.6, 0.06, 0.4); }
      // the sides: ochre, plate courses, a rubbing strake's weld, vents, streaks
      paint(D, [[0, 11.4], [3.3, 11.4], [3.3, 12.3], [11.35, 12.3], [11.35, 14.6], [0, 14.6]], OC); for (let x = 0.7; x < 14; x += 0.92) { D.tint([[x, 12], [x + 0.92, 12], [x + 0.92, 14.8], [x, 14.8]], R(-0.16, 0.08)); D.seam([[x, 12], [x, 14.8]], 0.022); } for (const y of [13.0, 13.85]) D.seam([[0, y], [14.4, y]], 0.022); paint(D, [[10.3, 12], [10.75, 12], [10.75, 14.8], [10.3, 14.8]], OR); for (const x0 of [9.4, 6.4, 3.8]) { for (let i = 0; i < 7; i++) { D.slot(x0 - i * 0.14, 13.5, 0.06, 0.36); D.streak(x0 - i * 0.14, 13.7, 0, R(0.3, 0.8), 0.06); } } for (let i = 0; i < 70; i++) D.streak(R(1, 14), R(12.6, 13.6), R(-0.05, 0.05), R(0.2, 0.9), R(0.02, 0.09), rnd() < 0.55 ? rusty : salt, R(0.15, 0.5)); for (let i = 0; i < 12; i++) D.slot(2.8 + i * 0.7, 12.86, 0.3, 0.07);
      for (const z of [5, 6.2, 7.5, 8.8, 10]) D.seam([[z, 0.5], [z, 3.6]], 0.022); for (let i = 0; i < 30; i++) D.streak(R(4.5, 10.5), R(1.6, 2.4), 0, R(0.2, 0.8), R(0.02, 0.08), rnd() < 0.5 ? rusty : salt, R(0.15, 0.4));
    });
    facing(solid(F, smart({ top: '#a9aca1', low: '#84402c', line: '#d8d4be', boot: -0.52, ...plates, wear: 0.7, chalk: 0.25, foul: 0.4, rust: 0.4, silt: 0.36, chip: 0.7, seed: 41, rough: 0.58, metal: 0.06 }), [-6.7, -1.2, -3.5], [6.7, 1.9, 3.5]), flat3);
    // the hold's walls: frames, a lashing rail, eyes along the floor
    for (const s of [-1, 1]) { for (let x = X0 + 0.5; x < X1; x += 0.86) { box(0.13, 1.2, 0.1, mt.gun, [x, FL + 0.62, s * (IN - 0.04)], null, null, 0.02); box(0.2, 0.09, 0.5, mt.steel, [x, CT + 0.0, s * 1.76], null, null, 0.02); } tube([[X0 + 0.2, CT - 0.18, s * (IN - 0.13)], [-1, CT - 0.18, s * (IN - 0.13)], [X1 - 0.1, CT - 0.18, s * (IN - 0.13)]], 0.04, mt.steel);
      for (let x = X0 + 0.93; x < X1; x += 0.86) { ringT(0.075, 0.02, mt.steel, [x, FL + 0.08, s * (IN - 0.3)], [1, 0, 0]); }
      strip([3.0, 2.0, 1.0, 0, -1, -2, -3, -4, -4.6].map((x) => [x, CT + 0.0, s * 1.76]), 0.055, 0.4, [0, 1, 0]); }
    for (const z of [-1.15, 0, 1.15]) for (let x = X0 + 0.35; x < X1 - 0.1; x += 0.29) cyl(0.055, 0.15, mt.steel, [x, FL + 0.035, z - 0.075], [0, 0, 1], 10);
    box(0.16, 1.1, IN * 2, mt.gun, [X1 - 0.04, FL + 0.56, 0], null, null, 0.03); for (const z of [-1.1, -0.4, 0.4, 1.1]) box(0.1, 1.05, 0.12, mt.steel, [X1 - 0.13, FL + 0.55, z], null, null, 0.02);
    // the stern ramp, drawn up, with its rams and a striped lip
    { const A = [X0 - 0.12, FL + 0.02], B = [X0 - 0.62, 0.98], u = unit([B[0] - A[0], B[1] - A[1], 0]), n = [-u[1], u[0], 0]; const g = new RoundedBoxGeometry(hypot(B[0] - A[0], B[1] - A[1]), 0.12, IN * 2 - 0.1, 2, 0.03); g.applyMatrix4(M4([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0], n, u)); add(g, mt.gun); for (let i = -4; i <= 4; i++) beam([A[0] - 0.09, A[1] + 0.04, i * 0.34], [B[0] - 0.09, B[1] - 0.06, i * 0.34], 0.07, 0.1, mt.steel, n); { const o = box(0.42, 0.13, IN * 2 + 0.1, hazard, [B[0] - 0.02, B[1] + 0.03, 0], [0.25, 1, 0], [1, 0, 0], 0.04), P = o.geometry.attributes.position, U = o.geometry.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getZ(i) / 3, (P.getX(i) - P.getY(i)) / 0.6); } for (const s of [-1, 1]) { bar([X0 + 0.95, CT + 0.12, s * (IN + 0.02)], [X0 + 0.2, CT + 0.17, s * (IN + 0.02)], 0.07, mt.gun); bar([X0 + 0.25, CT + 0.17, s * (IN + 0.02)], [B[0] + 0.05, B[1] - 0.12, s * (IN - 0.04)], 0.04, mt.zinc); cyl(0.12, 0.2, mt.steel, [A[0] + 0.02, A[1], s * (IN - 0.2) - 0.1], [0, 0, 1], 16); } }
    // a goalpost over the stern with the work lights, a rail along each walkway
    { const x = -4.35, y = 1.92; for (const s of [-1, 1]) { beam([x - 0.25, 0.7, s * 1.98], [x, y, s * 1.86], 0.2, 0.16, mt.orange, [1, 0, 0]); bar([x - 0.95, 0.72, s * 1.98], [x - 0.06, y - 0.35, s * 1.9], 0.05, mt.orange); } beam([x, y, -1.95], [x, y, 1.95], 0.24, 0.2, mt.orange); for (const z of [-1.1, 0, 1.1]) flood([x + 0.2, y - 0.02, z], unit([1, -0.55, 0]), 1.5); light(x + 1.1, 1.75, 0, '#ffe2b8', 1.5, 3.4); cyl(0.05, 0.55, mt.steel, [x, y + 0.05, 1.3]); lathe([[0, 0], [0.03, 0.08], [0.1, 0.11], [0.17, 0.07], [0.2, 0]], mt.cream, [x, y + 0.56, 1.3], 'y', 18); }
    for (const s of [-1, 1]) { rail([3.1, 2.1, 1.1, 0.1].map((x) => top(x, s * 2.8)), 0.22, 0.022); rail([-0.9, -1.9, -2.9, -3.9].map((x) => top(x, s * 2.8)), 0.22, 0.022); for (const x of [2.6, -0.4, -3.6]) { const q = top(x, s * 2.28); cyl(0.055, 0.17, mt.steel, up(q, [0, 1, 0], -0.02)); cyl(0.055, 0.17, mt.steel, up([q[0] - 0.18, q[1], q[2]], [0, 1, 0], -0.02)); }
      for (const x of [3.4, 1.4, -0.6, -2.6]) { const q = side(x, -0.62, s); plateOn(q, nrm(q), 0.36, 0.12, mt.zinc); }
      // a rubber strake along the outer side, where she lies alongside
      ribbed([5.75, 5.2, 4.6, 4.0, 3.0, 1, -1, -3, -4.2, -5.0].map((x) => { const q = side(x, 0.12, s); return up(q, nrm(q), 0.03); }), (t) => 0.125 * sst(-0.004, 0.02, min(t, 1 - t)), mt.rubber, 120); for (let x = 4.4; x > -4.8; x -= 1.0) { const q = side(x, 0.12, s); box(0.12, 0.28, 0.12, mt.steel, up(q, nrm(q), 0.06), nrm(q), [1, 0, 0], 0.03); }
      // a screw in a short ring at the tail of each side hull
      const y = HY, z = s * HZ; duct(-6.62, -5.72, y, z, 0.92, 1.09, mt.orange); lathe([[-6.67, 0.95], [-6.67, 1.03], [-6.6, 1.09], [-6.48, 1.11], [-6.46, 1.03]], mt.steel, [0, y, z], 'x', 56); ringT(1.1, 0.032, mt.ring, [-6.3, y, z], [1, 0, 0], false); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; box(0.42, 0.06, 0.72, mt.gun, [-6.0, y + cos(a) * 0.62, z + sin(a) * 0.62], [0.12, -sin(a), cos(a)], [1, 0, 0]); } lathe([[-6.75, 0.2], [-6.3, 0.27], [-5.9, 0.36]], mt.gun, [0, y, z], 'x', 28); propeller(-6.78, y, z, 0.88, { n: 4, chord: 0.95, skew: 0.5, dir: s, pit: 2.6 }); light(-7.0, 0.6, z, TEAM, 0.7, 2.4);
      strip([-5.05, -5.35, -5.65, -5.95].map((x) => top(x, z)), 0.035, 0.35); }
    // the bridge: a band of panes round its brow, a hatch, masts; the lamp in the middle of the bow in a guard
    { const pane = (a0, a1, e0, e1, h, m) => patch(12, 5, (u, v) => { const a = lerp(a0, a1, u), e = lerp(e0, e1, v), c = cos(e); const d = [c * cos(a), sin(e), c * sin(a)]; return [[4.72 + d[0] * 3, 0.62 + d[1] * 3, d[2] * 3], [-d[0], -d[1], -d[2]]]; }, h, m); pane(-1.62, 1.62, 0.36, 0.83, 0.03, mt.gun); for (let i = -2; i <= 2; i++) pane(i * 0.62 - 0.275, i * 0.62 + 0.275, 0.42, 0.76, 0.045, windowM[(i + 6) % 3]); for (let i = -3; i <= 2; i++) { const a = i * 0.62 + 0.31, q = (e) => { const c = cos(e), d = [c * cos(a), sin(e), c * sin(a)], w = ray([4.72 + d[0] * 3, 0.62 + d[1] * 3, d[2] * 3], d.map((v) => -v)); return up(w, nrm(w), 0.06); }; tube([q(0.38), q(0.5), q(0.68), q(0.81)], 0.035, mt.steel, true, 6); } light(6.3, 1.5, 0, WARM, 0.5, 2.0); }
    hatch(4.35, 0, 0.36); mastSet(3.62, 1.25, 0.62, 0.7, false); cyl(0.05, 0.6, mt.steel, [3.72, 1.2, -0.6]); lathe([[0, 0], [0.03, 0.09], [0.12, 0.13], [0.2, 0.08], [0.23, 0]], mt.cream, [3.72, 1.78, -0.6], 'y', 20);
    lamp([6.46, -0.12, 0], 0.44, lampDir, mt.orange); lathe([[-0.9, 0.66], [-0.55, 0.64], [-0.2, 0.56], [-0.02, 0.51], [0.02, 0.48]], mt.bone, [6.44, -0.12, 0], lampDir, 40); lathe([[-0.2, 0.565], [-0.18, 0.6], [-0.06, 0.58], [-0.04, 0.53]], mt.orange, [6.44, -0.12, 0], lampDir, 40); for (const y of [0.3, -0.5]) tube([[5.75, y, -1.75], [6.45, y, -0.95], [6.72, y, -0.55], [6.72, y, 0.55], [6.45, y, 0.95], [5.75, y, 1.75]], 0.055, mt.orange); for (const s of [-1, 1]) for (const z of [0.6, 1.3]) bar([6.7 - (z - 0.6) * 0.62, 0.3, s * z], [6.7 - (z - 0.6) * 0.62, -0.5, s * z], 0.05, mt.orange);
    for (const s of [-1, 1]) { const q = ray([8, 0.15, s * 2.35], [-1, 0, 0]); flood(up(q, nrm(q), 0.1), unit([0.95, -0.2, s * 0.25]), 1.4); for (const x of [5.5, 5.1]) anode(x, s * 1.9, 0.9 * s, true); }
    for (const s of [-1, 1]) { const q = top(4.35, s * 2.35), n = [0, 1, 0]; lathe([[0, 0.2], [0.05, 0.2], [0.09, 0.12], [0.2, 0.11], [0.27, 0.17], [0.32, 0.17], [0.34, 0.1], [0.34, 0]], mt.steel, up(q, n, -0.02), n, 24); const w = top(5.35, s * 1.75), k = nrm(w); lathe([[0, 0.09], [0.12, 0.09], [0.13, 0.17], [0.2, 0.17], [0.27, 0.09], [0.28, 0]], mt.orange, up(w, k, -0.03), k, 24); for (let i = 0; i < 4; i++) { const y = 0.36 - i * 0.24, e = side(2.2, y, s), m = nrm(e), f = up(e, m, 0.1); tube([[2.02, e[1], e[2]], [2.02, f[1], f[2]], [2.38, f[1], f[2]], [2.38, e[1], e[2]]], 0.022, mt.cream, true, 6); } }
    // ---- what is in the hold
    const it = []; const put = (x, z, hx, hz, t, f) => { if (LN === 2 && x < -1.2) return; it.push([x, z, hx, hz, FL + 0.1 + t]); f(FL + 0.1); };   // (load=2: only the forward half is full)
    if (LN === 3) kitLoad(FL + 0.1, CT, IN); else if (LOAD) {
      put(2.05, -0.78, 1.05, 0.72, 1.5, (y) => hardcase(2.05, y + 0.75, -0.78, 1.05, 0.75, 0.72, mt.bone));
      for (const [x, z] of [[1.5, 0.42], [2.3, 0.42], [1.5, 1.17], [2.3, 1.17]]) put(x + 0.1, z - 0.02, 0.36, 0.36, 1.25, (y) => drum(x + 0.1, y, z - 0.02, 0.36, 1.25, x < 2 ? (z < 1 ? mt.blue : mt.cream) : mt.blue));
      put(-0.15, 0.78, 1.2, 0.72, 1.62, (y) => container(-0.15, y + 0.81, 0.78, 1.2, 0.81, 0.72, mt.oxide, { per: 0.24, vx: -0.6 }));
      put(-0.05, -0.8, 0.8, 0.7, 1.2, (y) => hardcase(-0.05, y + 0.6, -0.8, 0.8, 0.6, 0.7, mt.blue)); put(-0.2, -0.72, 0.45, 0.42, 1.95, (y) => hardcase(-0.2, y + 1.56, -0.72, 0.46, 0.37, 0.43, mt.orange, 0.16));
      put(-2.1, -0.78, 1.0, 0.7, 1.5, (y) => tankFrame(-2.1, y + 0.75, -0.78, 1.0, 0.7, 0.68, mt.cream));
      put(-2.2, 0.8, 0.7, 0.7, 1.4, (y) => hardcase(-2.2, y + 0.7, 0.8, 0.7, 0.7, 0.7, mt.ochre));
      put(-3.72, 0.78, 0.74, 0.72, 1.3, (y) => bale(-3.72, y + 0.65, 0.78, 0.76, 0.65, 0.74, mt.rope)); put(-3.98, -0.8, 0.72, 0.7, 1.55, (y) => hardcase(-3.98, y + 0.77, -0.8, 0.72, 0.77, 0.7, mt.sage));
      // the net: it hangs from top to top like a tent and is lashed down to the coaming's rail
      const ht = (x, z) => { let h = FL + 0.35; for (const [cx, cz, hx, hz, t] of it) h = max(h, t - 1.5 * hypot(max(0, abs(x - cx) - hx), max(0, abs(z - cz) - hz))); const e = sst(1.22, 1.62, abs(z)); h = lerp(h, max(CT + 0.02, h * 0.3 + CT * 0.7), e); return h + 0.035; };
      const hh = (x, z) => { let s = 0; for (const [a, b] of [[0, 0], [0.11, 0], [-0.11, 0], [0, 0.11], [0, -0.11]]) s += ht(x + a, z + b); return max(s / 5, ht(x, z) - 0.02); };
      const NX0 = LN === 2 ? -1.5 : -4.95, NX1 = 3.05, ZE = 1.6, st = 0.36; for (const dg of [-1, 1]) for (let c = -12; c < 12; c += st) { const p = []; for (let z = -ZE; z <= ZE + 0.001; z += 0.1) { const x = c + dg * z; if (x < NX0 || x > NX1) { if (p.length > 2) tube(p.splice(0), 0.0125, mt.rope, true, 5); else p.length = 0; continue; } p.push([x, hh(x, z), z]); } if (p.length > 2) tube(p, 0.0125, mt.rope, true, 5); }
      for (const s of [-1, 1]) { const p = []; for (let x = NX0; x <= NX1; x += 0.2) p.push([x, hh(x, s * ZE) + 0.01, s * ZE]); tube(p, 0.034, mt.rope); } for (const x of [NX0, NX1]) { const p = []; for (let z = -ZE; z <= ZE + 0.01; z += 0.16) p.push([x, hh(x, z) + 0.01, z]); tube(p, 0.034, mt.rope); }
      for (const x of LN === 2 ? [2.05, -0.1] : [2.05, -0.1, -2.1, -3.85]) { const g = [], P = [], I = []; let i = 0; for (let z = -1.7; z <= 1.701; z += 0.085) { const y = (abs(z) > 1.6 ? CT + 0.06 : hh(x, z)) + 0.035; P.push(x - 0.075, y, z, x + 0.075, y, z); if (i) I.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1); i++; } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); mt.web ??= smart({ top: '#c9641c', wear: 0, rust: 0, chip: 0, foul: 0.25, seed: 77, side: THREE.DoubleSide }); add(q, mt.web); for (const s of [-1, 1]) box(0.22, 0.09, 0.16, mt.steel, [x, CT + 0.08, s * 1.66], null, null, 0.02); }
    } else {
      // the net rolled and strapped against the forward bulkhead, two loose straps
      ribbed([[2.86, FL + 0.32, -1.3], [2.9, FL + 0.33, -0.5], [2.86, FL + 0.32, 0.4], [2.88, FL + 0.32, 1.3]], (t) => 0.22 + 0.03 * sin(t * 90) * sin(t * 37), mt.rope, 160, 12); for (const z of [-0.95, 0, 0.95]) lathe([[-0.05, 0.25], [-0.05, 0.28], [0.05, 0.28], [0.05, 0.25]], mt.orange, [2.88, FL + 0.33, z], [0, 0, 1], 24);
      for (const [x, z] of [[2.25, -1.2], [2.2, 1.18], [-3.6, 1.2]]) { for (let i = 0; i < 4; i++) ringT(0.1 + i * 0.045, 0.03, mt.orange, [x, FL + 0.1 + (i % 2) * 0.02, z], [0, 1, 0]); box(0.14, 0.07, 0.1, mt.steel, [x + 0.24, FL + 0.11, z]); }
    }
    light(5.2, 2.6, 0, '#bfe6f5', 1.4, 3.4); light(1.4, 2.6, 0, '#ffe8c8', LOAD ? 1.5 : 1.0, 3.8); light(-1.8, 2.6, 0, '#ffe8c8', LOAD ? 1.3 : 0.9, 3.8); for (const s of [-1, 1]) light(-0.8, 1.6, s * 3.0, '#bfe6f5', 0.5, 3.2);
  }

  // =============================================================================================== c: the Tug
  function tug() {
    const body = { x1: 4.1, rf: 2.3, x2: 3.5, rb: 2.2, w: 2.12, h: 1.75 }, DK = 1.08, HX = 3.95;
    const zc = (x) => (x > -0.9 ? 2.58 - 0.052 * (x + 0.9) ** 2 : 2.58 - 0.052 * (x + 0.9) ** 2), hh_ = (x) => lerp(0.36, 0.5, sst(-4.5, 2.0, x));
    const cylY = (x, y, z, h, r, e) => { const dr = hypot(x, z) - r + e, dy = abs(y) - h + e; return min(max(dr, dy), 0) + hypot(max(dr, 0), max(dy, 0)) - e; };
    const F1 = (x, y, z) => { const a = abs(z); let d = hullTube(x, y + 0.05, z, body);
      d = smax(d, x - 5.78, 0.5); d = smax(d, y - DK, 0.16);                                                                 // a blunt face, a flat deck
      let h = rbox(x - HX, y - 1.46, z, 1.06, 0.94, 1.16, 0.4); h = smax(h, (x - HX - 0.62) * 0.9 + (y - 1.95) * 0.44 - 0.24, 0.12); d = smin(d, h, 0.2);   // the deckhouse, its brow raked
      d = smin(d, rbox(x - 2.3, y - 1.0, z, 0.72, 0.3, 0.82, 0.12), 0.1);                                                    // the winch's bed
      d = smin(d, cylY(x - 2.3, y - 0.02, a - 2.05, 0.62, 0.6, 0.1), 0.22); return d; };                                        // shoulders
    const AX0 = 2.3, AX1 = -5.55;
    const F2 = (x, y, z) => { const a = abs(z), cx = clamp(x, AX1, AX0), sl = 0.104 * (cx + 0.9), k = 1 / hypot(1, sl), w = (a - zc(cx)) * k, h = hh_(cx);
      let d = rbox(x - (AX0 + AX1) / 2, y, w, (AX0 - AX1) / 2, h, 0.2, 0.07); d = smax(d, -rbox(x - (AX0 + AX1) / 2, y, w - 0.2, (AX0 - AX1) / 2 - 0.5, h - 0.13, 0.07, 0.03), 0.03);   // a channel beam, bent round the pod
      for (const q of [1.25, 0.35, -2.35, -3.25, -4.15]) d = smax(d, -(hypot(x - q, y) - 0.19), 0.04);                           // lightened
      d = smin(d, cylY(x + 0.95, y, a - zc(-0.95), h + 0.1, 0.42, 0.06), 0.1); return d; };                                      // the elbow
    const pod = { x1: -0.95, rf: 1.95, x2: -1.25, rb: 3.4, w: 1.95, h: 1.95 }, HOOP = [0.15, -1.05, -2.85];
    const F3 = (x, y, z) => { let d = hullTube(x, y, z, pod); return d; };
    F = (x, y, z) => min(F1(x, y, z), F2(x, y, z), LOAD ? F3(x, y, z) : 9);
    const plates = sheet(15, 15, PPU, (D) => {
      // the hull: bottle green, deck gunmetal with mats, the house cream with an orange band
      paint(D, [[8, 4.6], [14.5, 4.6], [14.5, 10.4], [8, 10.4]], 'rgba(128,154,130,0.95)'); paint(D, [[8, 11.2], [14.5, 11.2], [14.5, 15], [8, 15]], 'rgba(128,154,130,0.95)'); paint(D, [[4.4, 0], [10.6, 0], [10.6, 4.6], [4.4, 4.6]], 'rgba(128,154,130,0.95)');
      for (let x = 8.6; x < 14; x += 0.6) for (const s of [-1, 1]) { D.panel(x, 7.5 + s * 1.46, 0.52, 0.5, 0.03, -0.35, 0); } for (const x of [9.2, 10.1, 11.2, 12.3, 13.0]) { D.seam([[x, 4.8], [x, 10.2]], 0.022); D.seam([[x, 12], [x, 15]], 0.022); } for (const y of [13.0, 13.9]) D.seam([[8, y], [14.5, y]], 0.022);
      paint(D, [[10.3, 6.28], [12.36, 6.28], [12.36, 8.72], [10.3, 8.72]], '#ffffff'); D.seam([[10.62, 6.5], [10.62, 8.5]], 0.02); D.seam([[12.0, 6.5], [12.0, 8.5]], 0.02); paint(D, [[10.4, 10.8], [12.8, 10.8], [12.8, 12.22], [10.4, 12.22]], '#ffffff'); paint(D, [[10.3, 11.95], [12.9, 11.95], [12.9, 12.22], [10.3, 12.22]], OR); paint(D, [[6.4, -0.3], [8.6, -0.3], [8.6, 1.22], [6.4, 1.22]], '#ffffff'); paint(D, [[6.4, 0.95], [8.6, 0.95], [8.6, 1.22], [6.4, 1.22]], OR);
      for (const x0 of [10.6, 12.2]) for (let i = 0; i < 6; i++) { D.slot(x0 + i * 0.14, 13.55, 0.06, 0.4); D.streak(x0 + i * 0.14, 13.75, 0, R(0.3, 0.8), 0.06); }
      for (let i = 0; i < 60; i++) { D.streak(R(8.8, 13.6), R(12.2, 13.8), R(-0.05, 0.05), R(0.2, 1.0), R(0.02, 0.09), rnd() < 0.55 ? rusty : salt, R(0.15, 0.5)); D.streak(R(5.4, 9.6), R(1.2, 3), 0, R(0.2, 0.9), R(0.02, 0.09), rnd() < 0.55 ? rusty : salt, R(0.15, 0.5)); }
      for (let i = 0; i < 30; i++) D.streak(R(8.6, 13), 7.5 + R(-2, 2), R(-0.4, 0.4), R(-0.2, 0.2), R(0.03, 0.09), rnd() < 0.6 ? rusty : salt, R(0.15, 0.4)); for (const s of [-1, 1]) rivets(D, [8.8, 7.5 + s * 1.95], [12.6, 7.5 + s * 1.95], 0.14);
    });
    const paintHull = { low: '#84402c', line: '#d8d4be', boot: -0.6 };
    facing(solid(F1, smart({ top: '#a9aca1', ...paintHull, ...plates, wear: 0.75, chalk: 0.25, foul: 0.4, rust: 0.4, silt: 0.36, chip: 0.7, seed: 51, rough: 0.58, metal: 0.06 }), [1.0, -2.0, -2.9], [6.1, 2.75, 2.9]), flat3);
    solid(F2, smart({ top: '#c2621c', wear: 0.9, chalk: 0.3, foul: 0.3, rust: 0.4, silt: 0.3, chip: 0.9, seed: 63, rough: 0.5 }), [-5.8, -0.85, -3.2], [2.6, 0.85, 3.2]);
    // the pod
    const C = 2 * PI * pod.w; if (LOAD) {
      const pp = sheet(15, C, PPU, (D) => { const v = (a) => C / 2 + a * C / (2 * PI); for (let i = 0; i < 12; i++) { for (const [x0, x1] of [[2.5, 4.6], [4.6, 6.4], [6.4, 7.6], [7.6, 9]]) D.tint([[x0, i * C / 12], [x1, i * C / 12], [x1, (i + 1) * C / 12], [x0, (i + 1) * C / 12]], R(-0.1, 0.05)); D.seam([[2.5, i * C / 12], [9, i * C / 12]], 0.018, false, 0.5); } paint(D, [[4.72, 0], [5.02, 0], [5.02, C], [4.72, C]], OR); paint(D, [[7.18, 0], [7.42, 0], [7.42, C], [7.18, C]], OR); for (const x of [6.0, 6.9]) { rivets(D, [x, 0], [x, C], 0.13); rivets(D, [x + 0.14, 0], [x + 0.14, C], 0.13); } for (const x of [4.72, 5.02, 7.18, 7.42]) D.seam([[x, 0], [x, C]], 0.018);
        for (const s of [-1, 1]) { D.panel(6.4, v(s * 1.0), 0.6, 0.6, 0.06, -0.1, 1); for (let i = 0; i < 5; i++) D.slot(4.3 + i * 0.14, v(s * 0.95), 0.06, 0.4); for (let i = 0; i < 46; i++) D.streak(R(2.8, 8.3), v(s * R(0.5, 1.9)), R(-0.05, 0.05), s * R(0.3, 1.4), R(0.02, 0.1), rnd() < 0.6 ? rusty : salt, R(0.15, 0.5)); } });
      rounding(solid(F3, smart({ top: '#b6b5a4', low: '#8d8a78', boot: -1.0, ...pp, wear: 0.6, chalk: 0.2, foul: 0.45, rust: 0.42, silt: 0.36, chip: 0.8, seed: 81, rough: 0.55, metal: 0.05 }), [-4.9, -2.1, -2.1], [1.2, 2.1, 2.1]), C); const pr = (x) => { const px = x > pod.x1 ? (x - pod.x1) / pod.rf : x < pod.x2 ? (x - pod.x2) / pod.rb : 0; return pod.w * sqrt(1 - px * px); };
      for (const q of [0.5, -3.5]) { const r0 = pr(q - 0.09), r1 = pr(q + 0.09); lathe([[-0.1, r0 - 0.05], [-0.09, r0 + 0.05], [-0.05, r0 + 0.085], [0.05, r1 + 0.085], [0.09, r1 + 0.05], [0.1, r1 - 0.05]], mt.steel, [q, 0, 0], 'x', 72); for (let i = 0; i < 18; i++) { const a = i * PI / 9 + 0.17; cyl(0.03, 0.03, mt.gun, [q, cos(a) * ((r0 + r1) / 2 + 0.075), sin(a) * ((r0 + r1) / 2 + 0.075)], [0, cos(a), sin(a)], 8); } }
      // its loading hatch on top, bolted down; lifting eyes; stiffeners between the hoops
      const [p, n] = on(-0.45, 0), RH = 0.0; const hx = -1.36, [q, m] = on(hx, 0), b = up(q, m, -0.12); lathe([[0, 0.72], [0.2, 0.72], [0.25, 0.67], [0.25, 0.52], [0.2, 0.5]], mt.gun, b, m, 48); lathe([[0.2, 0.52], [0.29, 0.48], [0.34, 0.3], [0.36, 0]], mt.orange, b, m, 48); for (let i = 0; i < 12; i++) { const a = i * PI / 6; cyl(0.045, 0.08, mt.steel, up([b[0] + cos(a) * 0.61, b[1], b[2] + sin(a) * 0.61], m, 0.22), m, 8); } ringT(0.26, 0.035, mt.gun, up(b, m, 0.42), m); for (let i = 0; i < 2; i++) box(0.5, 0.035, 0.045, mt.gun, up(b, m, 0.42), m, [cos(i * 1.57 + 0.4), 0, sin(i * 1.57 + 0.4)], 0.01);
      for (const [x, z] of [[-0.15, 0], [-3.2, 0]]) { const [e, k] = on(x, z); box(0.3, 0.12, 0.22, mt.gun, e, k); ringT(0.13, 0.035, mt.steel, up(e, k, 0.14), [0, 0, 1]); }
      for (let i = 0; i < 12; i++) { const a = i * PI / 6 + PI / 12; if (abs(cos(a)) > 0.95) continue; for (const [xa, xb] of [[-3.18, -3.4], [0.4, 0.2]]) { const pt = []; for (let k = 0; k <= 5; k++) { const x = lerp(xa, xb, k / 5), w = ray([x, cos(a) * 3.2, sin(a) * 3.2], [0, -cos(a), -sin(a)]); pt.push(up(w, nrm(w), 0.0)); } tube(pt, 0.045, mt.bone, true, 6); } }
      for (const s of [-1, 1]) { const w = ray([-1.3, 0.95, s * 4], [0, 0, -s]); lathe([[0, 0.2], [0.09, 0.19], [0.1, 0.14], [0.06, 0.13], [0.06, 0]], mt.steel, up(w, nrm(w), -0.03), nrm(w), 20); }
    }
    // arms: rams from shoulder to elbow, team light along their backs, claws
    for (const s of [-1, 1]) {
      const sh = [2.3, 0.62, s * 2.05], el = [-0.95, 0.56, s * zc(-0.95)]; cyl(0.44, 0.1, mt.steel, sh); cyl(0.2, 0.2, mt.gun, sh); for (let i = 0; i < 8; i++) { const a = i * PI / 4; cyl(0.045, 0.06, mt.gun, [sh[0] + cos(a) * 0.33, sh[1] + 0.09, sh[2] + sin(a) * 0.33], 'y', 8); }
      cyl(0.3, 0.09, mt.steel, el); cyl(0.13, 0.17, mt.gun, el); for (let i = 0; i < 6; i++) { const a = i * PI / 3; cyl(0.035, 0.05, mt.gun, [el[0] + cos(a) * 0.22, el[1] + 0.08, el[2] + sin(a) * 0.22], 'y', 8); }
      const zo = (x) => s * (zc(x) + 0.3); bar([1.75, 0.2, zo(1.75) + s * 0.02], [0.2, 0.2, zo(0.2) + s * 0.05], 0.12, mt.gun, 14); bar([0.25, 0.2, zo(0.25) + s * 0.05], [-0.85, 0.2, zo(-0.85) + s * 0.08], 0.065, mt.zinc, 12); box(0.24, 0.3, 0.2, mt.steel, [1.8, 0.2, zo(1.8) - s * 0.05]); box(0.24, 0.3, 0.24, mt.steel, [-0.9, 0.2, zo(-0.9)]); tube([[2.0, 0.5, s * 2.5], [1.2, 0.34, zo(1.2) + s * 0.1], [0.4, 0.4, zo(0.4) + s * 0.05], [-0.4, 0.55, zo(-0.4) - s * 0.05]], 0.04, mt.rubber);
      const P = (a, b, n) => Array.from({ length: n }, (_, i) => { const x = lerp(a, b, i / (n - 1)); return [x, hh_(x) + 0.0, s * zc(x)]; }); strip(P(1.6, -0.35, 6), 0.05, 0.42, [0, 1, 0]); strip(P(-1.55, -5.1, 9), 0.05, 0.42, [0, 1, 0]);
      for (const x of [-0.1, -2.86]) { const r = (() => { const px = x > pod.x1 ? (x - pod.x1) / pod.rf : x < pod.x2 ? (x - pod.x2) / pod.rb : 0; return pod.w * sqrt(1 - px * px); })() + 0.1, hz = zc(x) - 0.12, hy = 0.42; for (const k of [1, -1]) {
          const t0 = Math.asin(clamp(hy / (r + 0.02), 0, 0.9)); const o = LOAD ? 0 : k * 1.05; arcBand([x, 0, 0], r, k * t0, k * (k > 0 ? 1.36 : 1.1), 0.46, k * 0.2, mt.orange, s * k, 0.6, o, [k * hy, hz]);
          const tip = k * (k > 0 ? 1.36 : 1.1), ty = sin(tip) * (r + 0.02), tz = cos(tip) * (r + 0.02), dy = ty - k * hy, dz = tz - hz, cs = cos(o), sn = sin(o); box(0.34, 0.24, 0.26, mt.rubber, [x, k * hy + dy * cs - dz * sn, s * (hz + dz * cs + dy * sn)], [0, sin(tip + (LOAD ? 0 : o)), s * cos(tip + (LOAD ? 0 : o))], [1, 0, 0], 0.04);
          beam([x, k * 0.3, s * zc(x)], [x, k * hy, s * (r * cos(t0) + 0.06)], 0.42, 0.24, mt.orange, [1, 0, 0]); cyl(0.15, 0.6, mt.gun, [x - 0.3, k * hy, s * (hz - 0.02)], 'x', 18); if (k > 0) { const am = t0 + 0.42, ay = sin(am) * (r + 0.2), az = cos(am) * (r + 0.2), y2 = k * hy + (ay - k * hy) * cs - (az - hz) * sn, z2 = hz + (az - hz) * cs + (ay - k * hy) * sn; for (const w of [-0.16, 0.16]) { const A = [x + w, 0.1, s * (zc(x) + 0.24)], B = [x + w, y2, s * z2]; bar(A, mid(A, B, 0.6), 0.055, mt.gun); bar(mid(A, B, 0.55), B, 0.032, mt.zinc); } box(0.5, 0.13, 0.13, mt.gun, [x, y2, s * z2], [0, sin(am), s * cos(am)], [1, 0, 0], 0.03); } } }
    }
    // the ring at the arms' end: a deep nozzle, vanes, the motor in a pod on its axis, six broad blades
    const R0 = 1.44, R1 = 1.72; duct(-6.4, -5.0, 0, 0, R0, R1, smart({ top: '#c2621c', wear: 1, chalk: 0.3, foul: 0.3, rust: 0.45, silt: 0.3, seed: 91, chip: 1 })); lathe([[-6.46, R0 + 0.03], [-6.46, R1 - 0.1], [-6.38, R1 - 0.01], [-6.2, R1 + 0.02], [-6.18, R1 - 0.1]], mt.steel, [0, 0, 0], 'x', 72); lathe([[-5.12, R1 - 0.1], [-5.14, R1 + 0.03], [-4.98, R1 - 0.04], [-4.94, R0 + 0.12], [-5.0, R0 + 0.05]], mt.steel, [0, 0, 0], 'x', 72); ringT(R1 + 0.03, 0.038, mt.ring, [-5.98, 0, 0], [1, 0, 0], false); ringT(R0 + 0.03, 0.028, mt.ring, [-6.46, 0, 0], [1, 0, 0], false);
    for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 10; box(0.7, 0.05, 0.16, mt.steel, [-5.55, cos(a) * (R1 + 0.0), sin(a) * (R1 + 0.0)], [0, cos(a), sin(a)], [1, 0, 0]); }
    for (const s of [-1, 1]) { box(0.95, 0.62, 0.26, mt.gun, [-5.45, 0, s * (R1 + 0.0)], null, null, 0.06); for (const y of [-0.2, 0.2]) for (const x of [-5.15, -5.75]) cyl(0.05, 0.05, mt.steel, [x, y, s * (R1 + 0.12)], [0, 0, s], 8); }
    lathe([[-6.35, 0.33], [-6.0, 0.42], [-5.3, 0.46], [-4.95, 0.36], [-4.8, 0.15], [-4.78, 0]], mt.gun, [0, 0, 0], 'x', 40); for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5 + PI; box(0.62, 0.09, 1.02, mt.gun, [-5.45, cos(a) * 0.95, sin(a) * 0.95], [0.14, -sin(a), cos(a)], [1, 0, 0]); } propeller(-6.5, 0, 0, 1.38, { n: 6, chord: 0.78, skew: 0.7, pit: 2.5, boss: 0.5 });
    solid((x, y, z) => fin(x, abs(y) - 1.6, z, -5.0, -5.5, -6.1, -6.25, 0.85, 0.1, 0.06, 0.05), mt.bone, [-6.5, -2.7, -0.3], [-4.8, 2.7, 0.3]); strip([-5.65, -5.85, -6.05].map((x) => [x, 2.5, 0]), 0.03, 0.3, [0, 1, 0]);
    light(-6.9, 0.9, 0.9, TEAM, 0.8, 2.8); light(-6.9, 0.9, -0.9, TEAM, 0.8, 2.8);
    // the fenders: a fat ribbed rubber roll right round the bow, a second under it, chained on
    { const at = (th, y, h) => { const q = ray([3.7 + cos(th) * 6, y, sin(th) * 6], [-cos(th), 0, -sin(th)]); return up(q, nrm(q), h); }; const roll = (y, h, r, A, nr) => ribbed(Array.from({ length: 41 }, (_, i) => at(lerp(-A, A, i / 40), y, h)), (t) => (r + 0.045 * pow(abs(sin(t * PI * nr)), 0.6) - 0.03) * sst(-0.02, 0.03, min(t, 1 - t)), mt.rubber, 520, 16); roll(0.52, 0.16, 0.31, 1.95, 52); roll(-0.02, 0.1, 0.19, 1.8, 40); for (const th of [-1.7, -1.1, -0.55, 0, 0.55, 1.1, 1.7]) { const a = at(th, 0.98, 0.02), b = at(th, 0.52, 0.5), c = at(th, -0.02, 0.33); tube([a, [(a[0] + b[0]) / 2, 0.92, (a[2] + b[2]) / 2], b, c, at(th, -0.35, 0.04)], 0.042, mt.steel); for (const q of [a, at(th, -0.35, 0.04)]) box(0.14, 0.1, 0.14, mt.gun, q, null, null, 0.03); } }
    // the lamp in her face, a jaw guard under it
    lamp([5.98, -0.62, 0], 0.5, lampDir, mt.orange); lathe([[-0.6, 0.8], [-0.35, 0.74], [-0.05, 0.62], [0.0, 0.54]], mt.gun, [5.96, -0.6, 0], lampDir, 36); tube([[5.2, -1.05, -1.25], [6.05, -1.22, -0.85], [6.4, -1.26, 0], [6.05, -1.22, 0.85], [5.2, -1.05, 1.25]], 0.07, mt.orange);
    for (const s of [-1, 1]) { const q = ray([8, -0.55, s * 1.05], [-1, 0, 0]); flood(up(q, nrm(q), 0.1), unit([0.95, -0.2, s * 0.25]), 1.5); }
    // the deckhouse: panes all round its brow, hatch, two stub snorkels, the winch behind it
    { const pane = (a0, a1, y0, y1, h, m) => patch(10, 5, (u, v) => { const a = lerp(a0, a1, u), y = lerp(y0, y1, v); return [[HX + cos(a) * 3, y, sin(a) * 3], [-cos(a), 0, -sin(a)]]; }, h, m); pane(-1.95, 1.95, 1.58, 2.18, 0.015, mt.gun); let wi = 0; for (const [a0, a1] of [[-0.25, 0.25], [0.33, 0.78], [-0.78, -0.33], [1.02, 1.42], [-1.42, -1.02], [1.52, 1.88], [-1.88, -1.52]]) { pane(a0, a1, 1.65, 2.11, 0.035, windowM[wi++ % 3]); const at = (u, v) => { const a = lerp(a0, a1, u), y = lerp(1.63, 2.13, v), w = ray([HX + cos(a) * 3, y, sin(a) * 3], [-cos(a), 0, -sin(a)]); return up(w, nrm(w), 0.045); }, lp = []; for (const [u, v] of [[0.08, 0], [0.5, 0], [0.92, 0], [1, 0.12], [1, 0.5], [1, 0.88], [0.92, 1], [0.5, 1], [0.08, 1], [0, 0.88], [0, 0.5], [0, 0.12]]) lp.push(at(u, v)); const cv = new THREE.CatmullRomCurve3(lp.map((q) => new THREE.Vector3(...q)), true, 'catmullrom', 0.3); add(new THREE.TubeGeometry(cv, 72, 0.034, 8, true), mt.steel); }
      { const q = []; for (let i = 0; i <= 16; i++) { const a = lerp(-1.0, 1.0, i / 16), w = ray([HX + cos(a) * 3, 2.235, sin(a) * 3], [-cos(a), 0, -sin(a)]); q.push(up(w, nrm(w), 0.05)); } ribbed(q, (t) => 0.085 * sst(-0.01, 0.05, min(t, 1 - t)), mt.orange, 80, 10); } light(5.6, 2.2, 0, WARM, 0.6, 2.0); }
    hatch(3.62, 0, 0.36); mastSet(3.35, 2.3, 0.74, 0.62, false); for (const s of [-1, 1]) rail([4.3, 3.8, 3.3].map((x) => top(x, s * 0.86)), 0.15, 0.022); { const q = top(3.3, -0.72); cyl(0.045, 0.34, mt.steel, up(q, [0, 1, 0], -0.02)); lathe([[0, 0], [0.03, 0.08], [0.11, 0.12], [0.18, 0.08], [0.21, 0]], mt.cream, up(q, [0, 1, 0], 0.31), 'y', 18); } for (const s of [-1, 1]) { cyl(0.17, 1.0, mt.gun, [2.75, 0.95, s * 1.28]); lathe([[0, 0.17], [0.06, 0.28], [0.2, 0.28], [0.3, 0.18], [0.33, 0]], mt.orange, [2.75, 1.92, s * 1.28], 'y', 24); rail([5.2, 4.7, 4.1, 3.5].map((x) => top(x, s * 1.62)), 0.24, 0.024); strip([5.15, 4.75, 4.3, 3.8, 3.3, 2.85].map((x) => top(x, s * (1.86 - 0.05 * (x - 4) ** 2))), 0.045, 0.4); for (const z of [0.55]) { const q = top(5.35, s * z); cyl(0.09, 0.26, mt.steel, up(q, [0, 1, 0], -0.03)); cyl(0.13, 0.05, mt.steel, up(q, [0, 1, 0], 0.2)); } for (const x of [4.9, 4.0, 3.0]) { const q = side(x, -0.85, s); plateOn(q, nrm(q), 0.36, 0.13, mt.zinc); } }
    { const x = 2.28, y = 1.66; for (const s of [-1, 1]) { cyl(0.42, 0.08, mt.orange, [x, y, s * 0.6 - 0.04], [0, 0, 1], 32); box(0.5, 0.5, 0.09, mt.gun, [x, y - 0.22, s * 0.72], null, null, 0.03); } for (let i = 0; i < 11; i++) ringT(0.29, 0.05, mt.steel, [x, y, -0.5 + i * 0.1], [0, 0, 1]); if (LOAD) tube([[x - 0.1, y + 0.33, 0.1], [1.4, 1.85, 0.05], [0.4, 1.9, 0], top(-0.4, 0).map((v, i) => v + [0, 0.16, 0][i])], 0.04, mt.steel); else { tube([[x - 0.3, y - 0.05, 0.1], [1.4, 1.15, 0.1], [1.15, 0.75, 0.12], [1.12, 0.3, 0.12]], 0.04, mt.steel); box(0.12, 0.3, 0.2, mt.orange, [1.12, 0.18, 0.12], null, null, 0.04); tube([[1.12, 0.05, 0.12], [1.12, -0.12, 0.12], [1.1, -0.22, 0.02], [1.1, -0.15, -0.1]], 0.05, mt.steel); } }
    { const p = [1.22, 0.1, 0]; lathe([[0, 0.55], [0.1, 0.62], [0.24, 0.5], [0.26, 0]].reverse(), mt.gun, [1.32, 0.0, 0], [-1, 0, 0], 32); }
    light(4.6, 3.3, 0, '#bfe6f5', 1.7, 3.6); light(1.0, 2.9, 0, '#ffe2b8', 1.4, 3.6); light(-2.4, 2.9, 0, '#d8ecf2', 1.0, 3.8); for (const s of [-1, 1]) light(0.5, 1.4, s * 3.5, '#bfe6f5', 0.5, 3.0);
  }

  ({ a: pannier, b: barge, c: tug })[V]();

  // ------------------------------------------------------------------------------------------------ camera, floor
  const FY = -num('alt', 3.6);
  if (!HERO) {
    const W = 15, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 60); cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  } else {
    const C = { a: { az: 52, el: 23, d: 30, at: [0.0, -0.75, 0.1], fov: 26 }, b: { az: 52, el: 29, d: 30.4, at: [-0.15, -0.85, 0], fov: 26 }, c: { az: 52, el: 23, d: 27.4, at: [-0.1, -0.7, 0], fov: 26 } }[V];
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

// The ATTACK SUBMARINE (the ocean floor map. Look b, the Pike, is the one in the game: tools/render_pike.sh; a and c were concepts to choose from).
// It takes the Gunship's place under water: it hovers near a target and fires torpedoes. Crewed by machines.
//   ?v=a  "Manta"       a broad flat pressure hull blended into two thick down-swept wings, a rack of three torpedo tubes
//                       under each, two ducted propellers set in the trailing edge with intake scoops ahead of them
//   ?v=b  "Pike"        long, slim and round: rubber-tiled hull, a sail with masts, four torpedo doors round a blunt bow
//                       with a glass nose (the lamp behind it), an X tail and one big shrouded propeller
//   ?v=c  "Hammerhead"  a wide crossbar bow with the sonar array and three torpedo tubes on each side, a narrow ribbed
//                       body behind it, thruster pods on outriggers at the stern
//   ?view=top (default) straight down, orthographic, bow to the right, 15 world units across, transparent, no shadow
//   ?view=hero          a 3/4 perspective shot over a dark sea floor (2560 x 2248; also writes depth and camera passes
//                       that out/sub/work/post.py turns into water, beam, wash and bubbles)
//   ?drift=1            engines and lamps off: only a faint strip of team light
//   ?part=torpedo       one torpedo alone, top view, 5 units across
//   ?spin=              the propellers' turn in degrees;  ?s= render scale;  ?n= light samples
// Team colour = the accent. It is always dark down there: the scene brings its own light (the kit's night blue, a cool
// rim from both sides, the hull's own lamps), so tod= is not used.
// Marks: tube0.. (where torpedoes leave), prop0.., lamp.
// The hulls are modelled as distance fields and polygonised, so wings, sails and ducts flow into each other the way cast
// and welded hulls do, and the field gives each vertex its edge wear (convex) and grime (hollows).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const V = Q.get('v') || 'a', HERO = Q.get('view') === 'hero', DRIFT = num('drift', 0) > 0, SC = num('s', 1);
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
  const G = new THREE.Group(); root.add(G); if (!HERO) G.position.x = { a: 0, b: 0.24, c: 0.1 }[V];   // centred in the sprite's frame
  const H = HERO ? num('h', 0.05) : num('h', 0.055);
  const dim = '#' + team.clone().multiplyScalar(0.07).getHexString();
  const points = [];                                                        // the sub's own lights: [x,y,z,colour,strength,reach]
  const light = (x, y, z, c, k, r = 4) => { if (!DRIFT) points.push([x, y, z, c, k, r]); };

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
  const add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; G.add(o); return o; };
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
  const lampDir = HERO ? [0.83, -0.56, 0] : [0.97, -0.12, 0];
  const lamp = (p, r, d = [1, 0, 0], cage = true) => { lathe([[-r * 1.5, r * 0.55], [-r * 1.25, r * 0.85], [-r * 0.1, r * 1.08], [r * 0.18, r * 1.08], [r * 0.2, r * 0.98], [r * 0.02, r * 0.93]], mt.gun, p, d); lathe([[r * 0.02, r * 0.95], [r * 0.45, r * 0.93], [r * 0.8, r * 0.76], [r * 1.02, r * 0.46], [r * 1.12, 0]], mt.lens, p, d, 40).castShadow = false;
    if (cage) { ringT(r * 0.86, r * 0.055, mt.gun, up(p, d, r * 0.8), d); for (const a of [0.5, 2.07, 3.64, 5.21]) { const o = [0, cos(a) * r, sin(a) * r]; tube([[p[0] + o[0], p[1] + o[1], p[2] + o[2]], up([p[0] + o[0] * 0.8, p[1] + o[1] * 0.88, p[2] + o[2] * 0.88], d, r * 0.8)], r * 0.05, mt.gun); } }
    L.mark('lamp', ...up(p, d, r * 0.3), G); light(...up(p, d, r * 1.6), '#e8f6ff', 5, 5); RIGinfo.lamp = { p: up(p, d, r * 0.3), d }; };
  const RIGinfo = { props: [], tubes: [] };
  // a torpedo lying along x, its nose at x
  const torpedo = (x, y, z, r = 0.27, len = 3.4) => { const n = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; n.push([-r * 1.25 * (1 - cos(a)) - 0.0, r * sin(a)]); }
    lathe(n.map(([a, b]) => [a, b]).reverse(), mt.ochre, [x, y, z], 'x', 32); lathe([[-len + r * 1.5, r * 0.45], [-len + r * 3.2, r], [-r * 2.6, r], [-r * 2.55, r * 1.02], [-r * 1.3, r * 1.02], [-r * 1.25, r]], mt.torp, [x, y, z], 'x', 32); cyl(r * 0.3, 0.04, mt.rubber, [x - 0.02, y, z], 'x', 16);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, c = cos(a), s = sin(a); box(r * 1.3, 0.03, r * 1.1, mt.gun, [x - len + r * 1.9, y + c * r * 0.75, z + s * r * 0.75], [0, -s, c], [1, 0, 0], 0.01); } };
  // a launch tube along x: barrel, straps, a heavy muzzle ring, a dark bore, the torpedo's painted nose inside it
  let nt = 0;
  const launchTube = (x, y, z, r, len, o = {}) => { lathe([[-len, 0], [-len, r * 0.7], [-len + 0.12, r * 0.98], [-len + 0.3, r], [-0.5, r], [-0.46, r * 1.16], [-0.04, r * 1.18], [0, r * 1.12], [0, r * 0.86], [-0.7, r * 0.84], [-0.7, 0]], o.mat || mt.gun, [x, y, z], 'x', 36); lathe([[-0.68, 0], [-0.68, r * 0.83]].reverse(), mt.black, [x, y, z], 'x', 24);
    for (const q of o.straps || [0.3, 0.62]) lathe([[0, r], [0, r * 1.1], [0.13, r * 1.1], [0.13, r]], mt.steel, [x - len * q, y, z], 'x', 36);
    if (o.load !== false) torpedo(x + (o.out ?? 0.1), y, z, r * 0.74, len * 0.94); for (let i = 0; i < 8; i++) { const a = i * PI / 4; cyl(0.028, 0.05, mt.steel, [x - 0.02, y + cos(a) * r * 1.0, z + sin(a) * r * 1.0], 'x', 8); }
    L.mark('tube' + nt++, x + 0.15, y, z, G); RIGinfo.tubes.push([x, y, z]); };
  // a skewed bronze propeller at x turning about the x axis, with its boss
  let np = 0;
  function propeller(x, y, z, RR, o = {}) {
    const n = o.n ?? 7, hub = RR * 0.23, dir = o.dir ?? 1, pit = RR * 2.3, nr = 16, ns = 8, P = [], I = [];
    for (let b = 0; b < n; b++) for (const f of [1, -1]) { const base = P.length / 3;
      for (let i = 0; i <= nr; i++) { const q = i / nr, r = lerp(hub * 0.85, RR, q), ch = RR * 0.62 * pow(sin(PI * lerp(0.2, 0.985, pow(q, 1.15))), 0.62), a0 = b / n * PI * 2 + SPIN * dir + dir * (o.skew ?? 0.95) * (q * q * 1.15 - q * 0.4), bt = atan2(pit, 2 * PI * r);
        for (let j = 0; j <= ns; j++) { const s = j / ns - 0.5, th = a0 + dir * s * ch * cos(bt) / r, t = 0.045 * RR * (1 - 0.75 * q) * (1 - 4 * s * s) * f; P.push(x + s * ch * sin(bt) + t * cos(bt) - 0.12 * RR * q * q, y + cos(th) * r, z + sin(th) * r); } }
      for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) { const a = base + i * (ns + 1) + j, c = a + ns + 1; if ((f * dir) > 0) I.push(a, c, a + 1, a + 1, c, c + 1); else I.push(a, a + 1, c, a + 1, c + 1, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, mt.bronze);
    lathe([[-RR * 0.62, 0], [-RR * 0.56, hub * 0.3], [-RR * 0.3, hub * 0.82], [-RR * 0.12, hub], [RR * 0.3, hub * 1.05]], mt.bronze, [x, y, z]); L.mark('prop' + np++, x, y, z, G); RIGinfo.props.push([x, y, z, RR]);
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
  const hullMesh = (uvOf, m, lo, hi, dark) => { const g = polygonize(F, lo, hi, H), P = g.attributes.position, CC = g.attributes.aCv; if (dark) for (let i = 0; i < P.count; i++) { const k = sst(0.10, 0.015, abs(dark(P.getX(i), P.getY(i), abs(P.getZ(i))))); CC.setY(i, max(CC.getY(i), k * 1.35)); } const N = g.attributes.normal, uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { const [u, v] = uvOf(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)); uv[2 * i] = u; uv[2 * i + 1] = v; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return add(g, m); };
  const planar = (x, y, z, nx, ny) => (abs(ny) < 0.55 && abs(z) < 0.62 && y > 1.12 ? [(x + 7.5) / 15, 1 - (13.8 + (3.0 - y) * 0.6) / 15] : [(x + 7.5) / 15, (7.5 - z) / 15]);             // (canvas y = z + 7.5, flipped by the texture)
  const wz = (pts) => pts.map(([x, z]) => [x + 7.5, z + 7.5]);
  const PPU = HERO ? 250 : 150;
  const sideSheet = (D) => { for (let x = 1.5; x < 11; x += 0.62) for (const y of [13.75, 14.12, 14.5]) D.tint([[x, y], [x + 0.62, y], [x + 0.62, y + 0.38], [x, y + 0.38]], R(-0.16, 0.1)); for (const y of [14.12, 14.5]) D.seam([[0.5, y], [11, y]], 0.018); for (let x = 1.5; x < 11; x += 0.62) D.seam([[x, 13.7], [x, 15]], 0.018); for (let x = 5.0; x < 9.8; x += 0.3) D.slot(x, 14.83, 0.17, 0.05); for (let i = 0; i < 5; i++) D.slot(7.0 + i * 0.13, 14.3, 0.055, 0.24); };

  // =============================================================================================== a: the Manta
  function manta() {
    const DR = 1.75, S = 5.98, yc = (z) => -DR * (z / S) * (z / S), le = (a) => -1.55 + 5.62 * pow(max(0, 1 - pow(a / S, 2.3)), 0.62), te = (a) => a < 4.4 ? -3.25 - 0.5 * sst(2.6, 4.4, a) : -1.55 - 2.2 * sqrt(max(0, 1 - ((a - 4.4) / (S - 4.4)) ** 2));
    const dz = 2.85, dy = yc(dz) + 0.1;
    const edges = (a) => { const l = le(a), t = te(a); return l - t > 0.06 ? [l, t] : [(l + t) / 2 + 0.03, (l + t) / 2 - 0.03]; };
    const wing = (x, y, z) => { // a round-nosed section: w^2 = h(q)^2, scaled by its own slope so the nose stays smooth
      const a = min(abs(z), S - 0.002), [l0, t] = edges(a), l = l0 + 0.2, L = l - t, q = (l - x) / L, w = abs(y - yc(a)), d3 = max(0, abs(z) - a), sh = 1 - 0.8 * sst(0.84, 0.99, a / S);
      const T = (0.66 - 0.40 * pow(a / S, 1.1)) * min(1, 0.25 + (l0 - t) / 3) + 0.12 * sh, hq = (q) => T * foil(q) + 0.15 * sh * q * q, r = pow(T * 2.969, 2) / (2 * L); let d;
      if (q >= 1) d = hypot(t - x, w) - 0.15 * sh;
      else if (q <= 0) d = (w * w + 2 * r * (x - l)) / (2 * hypot(w, r));
      else { const h = hq(q), p = clamp(q, 1e-5, 0.99999), e = 0.02 * min(p, 1 - p), dh = (hq(p + e) - hq(p - e)) / (2 * e * L); d = max((w * w - h * h) / (2 * hypot(w, h * dh) + 1e-6), -h); if (w > h) d = max(d, (w - h) / hypot(1, dh) * 0.95); }
      return d3 > 0 ? hypot(max(d, 0), d3) : d; };
    const body = { x1: 3.9, rf: 2.65, x2: -0.8, rb: 6.1, w: 1.62, h: 1.5, b: 1.25 };
    F = (x, y, z) => { const a = abs(z);
      let d = smin(hullTube(x, y - 0.05, z, body), wing(x, y, z), 0.75);
      d = smin(d, rbox(x + 0.9, y - 1.2, z, 4.3, 0.5, 0.52 - 0.08 * clamp((-x - 2) / 3, 0, 1), 0.16), 0.12);      // the casing along her back
      d = smin(d, cylX(x, y - dy, a - dz, -5.15, -2.0, 1.3, 0.7), 0.45);                                              // duct nacelles
      d = smin(d, fin(x, y - 1.3, z, 2.1, 1.75, -1.75, -1.35, 1.5, 0.5, 0.44, 0.05), 0.3);                          // the sail
      d = smin(d, fin(x, y + 1.35, z, -4.9, -5.6, -6.35, -6.55, 2.75, 0.13, 0.08, 0.05), 0.15);                      // the rudder
      d = smax(d, -cylX(x, y - dy, a - dz, -8, -3.0, 1.06, 0.02), 0.06);                                              // bores
      d = smax(d, -caps(x, y, (a - dz) * 0.86, [-3.4, dy - 0.05, 0], [-0.75, dy + 0.62, 0], 0.66), 0.12);              // intake scoops
      return d; };
    const plates = sheet(15, 15, PPU, (D) => {
      for (const s of [-1, 1]) {
        const zs = [1.75, 3.9, 4.75, 5.35], at = (z, c) => { const [l, t] = edges(z); return [lerp(l, t, c), s * z]; };
        const cs = [0.09, 0.3, 0.52, 0.76];
        for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < cs.length - 1; j++) D.tint(wz([at(zs[i], cs[j]), at(zs[i + 1], cs[j]), at(zs[i + 1], cs[j + 1]), at(zs[i], cs[j + 1])]), R(-0.2, 0.14));
        for (const z of zs) { const p = []; for (let c = 0; c <= 1.001; c += 0.1) p.push(at(z, c)); D.seam(wz(p)); }
        for (const c of cs) { const p = []; for (let z = 1.75; z <= 5.75; z += 0.2) p.push(at(z, c)); c === 0.76 ? D.seam(wz(p), 0.045) : c === 0.3 ? D.weld(wz(p)) : D.seam(wz(p)); }
        for (let i = 0; i < 3; i++) { const p = []; for (let c = 0.09; c <= 0.76; c += 0.1) p.push(at(4.3 - 0.0 + i * 0.28, c)); if (i !== 1) D.weld(wz(p), 0.03); }
        // ballast vents: louvred rows across the wing root and near the tip
        for (let i = 0; i < 9; i++) D.slot(7.5 + 1.55 - i * 0.2, 7.5 + s * 2.35, 0.09, 0.5); for (let i = 0; i < 9; i++) { D.streak(7.5 + 1.55 - i * 0.2, 7.5 + s * 2.6, -R(0.02, 0.2), s * R(0.4, 1.1), 0.07); }
        for (let i = 0; i < 6; i++) { const [x, z] = at(5.05, 0.42 + i * 0.045); D.slot(x + 7.5, z + 7.5, 0.07, 0.42); }
        D.panel(7.5 - 0.4, 7.5 + s * 4.32, 0.95, 0.6, 0.06, -0.16, -1); D.panel(7.5 + 2.55, 7.5 + s * 2.35, 0.6, 0.62, 0.08, 0.12, 1); D.panel(7.5 - 3.3, 7.5 + s * 4.35, 0.7, 0.55, 0.05, 0.1, 1);
        for (let i = 0; i < 14; i++) D.slot(7.5 + 3.4 - i * 0.42, 7.5 + s * 0.98, 0.24, 0.055);                                              // limber holes along the casing's foot
        for (let i = 0; i < 26; i++) D.streak(7.5 + R(-4, 3.5), 7.5 + s * R(1.0, 3.6), -R(0.1, 0.9), s * R(0.1, 0.7), R(0.03, 0.1), rnd() < 0.5 ? '70,34,14' : '225,232,225', R(0.15, 0.45));
      }
      { D.tint([[2.6, 6.98], [11.0, 6.96], [11.1, 7.2], [11.1, 7.8], [11.0, 8.04], [2.6, 8.02]], -0.58); } D.seam([[2.6, 6.98], [11.0, 6.96], [11.1, 7.2], [11.1, 7.8], [11.0, 8.04], [2.6, 8.02]], 0.03, true);
      for (let x = 11.4; x > 3; x -= 0.95) D.seam([[x, 5.9], [x, 9.1]], 0.02);
      for (let x = 11.3; x > 2.6; x -= 0.5) if (x < 5.6 || x > 9.8) { D.panel(x, 7.5, 0.42, 0.74, 0.04, -0.2, 0); }                                                // the walkway's non-slip mats
      { const g = D.g, p = []; for (let i = 0; i <= 40; i++) { const c = (i <= 20 ? i : 40 - i) / 20; p.push([9.65 - 3.95 * c, 7.5 + (i <= 20 ? 1 : -1) * 0.56 * foil(c)]); } g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = '#e4e4e4'; g.fill(); D.seam(p, 0.03, true, 0.9); for (const x of [8.9, 8.35, 7.9]) D.slot(x, 7.5, 0.3, 0.26); D.seam([[7.2, 7.1], [7.2, 7.9]]); for (let i = 0; i < 5; i++) D.slot(7.0 - i * 0.14, 7.5, 0.06, 0.34); }
      D.seam([[2.5, 6.2], [10.9, 6.2]], 0.02); D.seam([[2.5, 8.8], [10.9, 8.8]], 0.02); sideSheet(D);
    });
    hullMesh(planar, smart({ top: '#66737a', low: '#7a4433', line: '#c2c1ae', boot: -0.22, droop: DR, ...plates, wear: 0.42, chalk: 0.42, foul: 0.38, rust: 0.34, silt: 0.42, seed: 1 }), [-7.1, -2.6, -6.4], [7.0, 3.1, 6.4], (x, y, a) => min(abs(cylX(x, y - dy, a - dz, -8, -3.0, 1.06, 0.02)), abs(caps(x, y, (a - dz) * 0.86, [-3.4, dy - 0.05, 0], [-0.75, dy + 0.62, 0], 0.66))));
    // three launch tubes under each wing, staggered along the sweep
    for (const s of [-1, 1]) [2.05, 3.0, 3.95].forEach((z, i) => { const x = le(z) + 0.85 + i * 0.1, y = yc(z) - 0.62 + i * 0.05; launchTube(x, y, s * z, 0.37, 3.7 - i * 0.25, { out: 0.2 });
      for (const q of [1.0, 2.5]) box(0.24, 0.55, 0.34, mt.gun, [x - q, y + 0.42, s * z]); if (i) { const z0 = z - 0.95, y0 = yc(z0) - 0.62 + (i - 1) * 0.05; for (const q of [1.35, 2.7]) tube([[x - q, y - 0.1, s * z], [x - q, (y + y0) / 2 - 0.16, s * (z + z0) / 2], [x - q, y0 - 0.1, s * z0]], 0.06, mt.steel); } });
    for (const s of [-1, 1]) {
      // the propellers: a steel lip, stator vanes, seven bronze blades standing just out of the duct, a team ring
      lathe([[-5.42, 1.07], [-5.42, 1.2], [-5.36, 1.27], [-5.1, 1.32], [-4.96, 1.32], [-4.96, 1.2]], mt.steel, [0, dy, s * dz], 'x', 64); ringT(1.33, 0.035, mt.ring, [-4.86, dy, s * dz], [1, 0, 0], false); ringT(1.09, 0.03, mt.ring, [-5.43, dy, s * dz], [1, 0, 0], false);
      propeller(-5.62, dy, s * dz, 1.0, { dir: s }); lathe([[-5.2, 0.24], [-3.6, 0.26], [-3.2, 0.2], [-2.95, 0]], mt.gun, [0, dy, s * dz]); for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5 + 0.3; box(0.5, 0.07, 0.86, mt.gun, [-4.6, dy + cos(a) * 0.62, s * dz + sin(a) * 0.62], [0, -sin(a), cos(a)], [1, 0, 0]); }
      for (let i = -3; i <= 3; i++) { const z = s * dz + i * 0.23, a = top(-0.4, z), b = [-2.75, dy + sqrt(max(0.1, 1.3 * 1.3 - (i * 0.23) ** 2)) - 0.12, z]; tube([[a[0] + 0.3, a[1] - 0.02, z], [a[0], a[1] + 0.02, z], [-1.6, lerp(a[1], b[1], 0.4) + 0.05, z], [b[0], b[1], z]], 0.03, mt.steel, true, 6); }   // the scoop's guard bars
      light(-5.9, dy + 0.3, s * dz, TEAM, 0.9, 2.6); light(-2.0, dy + 0.35, s * dz, TEAM, 0.5, 2.2);
      const P = []; for (let z = 1.72; z <= 5.75; z += 0.31) { const [l, t] = edges(z); if (z < 5.3) P.push(top(l - 0.55 - 0.1 * z / S, s * z)); } strip(P, 0.045, 0.5);
      for (const [x, z] of [[-3.1, 4.3], [-2.9, 4.85], [-0.7, 1.75], [0.7, 1.75], [2.1, 1.75]]) anode(x, s * z);
      for (const [z, c] of [[4.3, 0.6], [2.2, 0.55], [3.4, 0.55]]) { const [l, t] = edges(z); anode(lerp(l, t, c), s * z, 0, true); }
      const pr = []; for (let x = 3.2; x > -4.2; x -= 0.9) pr.push(top(x, s * 0.44)); rail(pr.slice(0, 2)); rail(pr.slice(4));
      
    }
    hatch(2.82, 0, 0.35); hatch(-2.75, 0, 0.29, false);
    // the nose: a slit of dark glass high on the brow, lit from inside in the team colour (the machines' own eye), the lamp at its tip
    { const at = (az, el) => { const c = cos(el), v = [-5 * c * cos(az), -3.4 * sin(el), -4.2 * c * sin(az)], l = hypot(...v); return ray([3.9 - v[0], 0.05 - v[1], -v[2]], v.map((w) => w / l)); };
      const slab = (A, e0, e1, h, m) => { const g = new THREE.PlaneGeometry(1, 1, 40, 6), P = g.attributes.position; let k = 0; for (let j = 0; j <= 6; j++) for (let i = 0; i <= 40; i++) { const q = at(lerp(A, -A, i / 40), lerp(e1, e0, j / 6)), edge = i === 0 || i === 40 || j === 0 || j === 6; P.setXYZ(k++, ...up(q, nrm(q), edge ? -0.04 : h)); } g.computeVertexNormals(); m.side = THREE.DoubleSide; return add(g, m); };
      slab(0.92, 0.50, 0.80, 0.05, mt.gun); slab(0.84, 0.55, 0.75, 0.075, mt.glassy);
      const l = []; for (let i = 0; i <= 14; i++) { const q = at(lerp(-0.66, 0.66, i / 14), 0.65); l.push(up(q, nrm(q), 0.085)); } tube(l, 0.032, mt.strip, false); light(6.1, 1.5, 0, TEAM, 0.35, 1.8);
      for (const az of [-0.5, 0, 0.5]) { const a = at(az, 0.52), b = at(az, 0.78); tube([up(a, nrm(a), 0.06), up(at(az, 0.65), nrm(at(az, 0.65)), 0.11), up(b, nrm(b), 0.06)], 0.03, mt.gun); } }
    lamp([6.34, -0.1, 0], 0.46, lampDir2()); lathe([[-0.5, 0.75], [-0.3, 0.7], [-0.02, 0.56], [0.02, 0.5]], mt.gun, [6.3, -0.06, 0], lampDir2(), 40);
    for (const s of [-1, 1]) { flood(up([5.55, 0.0, s * 0.98], [0.8, 0, s * 0.6], 0.1), [0.8, -0.2, s * 0.55]); }
    mastSet(0.85, 2.6, 0, 0.72);
    // the towed array: its long tube down the starboard side of the casing, the bell mouth at the stern, a short bight of cable
    tube([top(1.6, 0.78), top(0, 0.8), top(-2, 0.8), top(-3.8, 0.72), top(-5.2, 0.42), [-6.3, 0.55, 0.3]].map((q, i) => (i < 5 ? up(q, nrm(q), 0.05) : q)), 0.11, mt.rubber); for (const x of [1.2, 0.1, -1.0, -2.1, -3.2]) { const q = top(x, 0.79); box(0.1, 0.12, 0.34, mt.steel, up(q, nrm(q), 0.07), nrm(q)); } lathe([[-0.3, 0.13], [-0.22, 0.15], [0.1, 0.11]], mt.steel, [-6.35, 0.55, 0.3]); tube(HERO ? [[-6.5, 0.55, 0.3], [-8, 0.5, 0.35], [-10, 0.4, 0.6], [-13, 0.45, 0.4], [-17, 0.2, 0.9]] : [[-6.5, 0.55, 0.3], [-7.0, 0.55, 0.3], [-7.35, 0.55, 0.34]], 0.032, mt.rubber);
    floodOn([5, 2.25, 0], [-1, 0, 0], [0.7, -0.7, 0]); floodOn([-5, 2.25, 0], [1, 0, 0], [-0.7, -0.7, 0]); light(2.9, 2.2, 0, '#bfe6f5', 1.7, 3.4); light(-3.6, 2.0, 0, TEAM, 0.5, 3);
    return { boot: 0 };
  }
  const lampDir2 = () => { const l = hypot(...lampDir); return lampDir.map((v) => v / l); };

  // =============================================================================================== b: the Pike
  function pike() {
    const RR = 1.2, body = { x1: 3.2, rf: 3.6, x2: -0.9, rb: 6.2, w: RR, h: RR };
    const TB = [[0.72, 0.5], [-0.3, 1.0]];                                // the doors' places round the bow: [y, z]
    F = (x, y, z) => { const a = abs(z), rr = hypot(y, z);
      let d = hullTube(x, y, z, body);
      d = smax(d, x - 5.7, 0.1);                                                                                     // the bow cut for the glass
      d = smin(d, rbox(x - 0.05, y - 0.92, z, 4.0, 0.42, 0.55 - 0.14 * clamp((-x - 1) / 3, 0, 1), 0.14), 0.14);    // the casing
      d = smin(d, fin(x, y - 1.05, z, 3.1, 2.8, -0.1, 0.15, 1.55, 0.46, 0.38, 0.05), 0.42);                            // the sail, faired in at its foot
      d = smin(d, fin(x, a - 0.2, y - 1.95, 2.3, 2.0, 1.05, 1.2, 1.5, 0.1, 0.06, 0.05), 0.1);                      // planes on the sail
      const u = (a + abs(y)) * 0.70711, w = (a - abs(y)) * 0.70711; d = smin(d, fin(x, u - 0.3, w, -3.0, -4.15, -5.0, -5.2, 2.55, 0.15, 0.08, 0.05), 0.22);   // the X tail
      for (const [ty, tz] of TB) { const xf = ty > 0 ? 5.55 : 5.2; d = smin(d, hullTube(x, y - ty, a - tz, { x1: xf - 0.12, rf: 0.12, x2: xf - 1.5, rb: 3.2, w: 0.41, h: 0.41 }), 0.2); }
      for (const [ty, tz] of TB) d = smax(d, -cylX(x, y - ty, a - tz, 4.2, 8, 0.31, 0.02), 0.04);
      d = smax(d, -(rr - 0.62 + max(0, 5.4 - x) * 4), 0.05);                                                          // the well the glass sits in
      return d; };
    const C = 2 * PI * RR, plates = sheet(15, C, PPU * (HERO ? 1 : 1), (D) => {
      // rubber sound tiles in courses, some lifted, some gone (the primer shows)
      const cw = 0.42, rh = C / 26;
      for (let r = 0; r < 26; r++) for (let x = (r % 2) * cw / 2; x < 15; x += cw) { D.tint([[x, r * rh], [x + cw, r * rh], [x + cw, r * rh + rh], [x, r * rh + rh]], R(-0.2, 0.1)); }
      for (let r = 0; r < 26; r++) { D.seam([[0, r * rh], [15, r * rh]], 0.016, false, 0.55); for (let x = (r % 2) * cw / 2; x < 15; x += cw) D.seam([[x, r * rh], [x, r * rh + rh]], 0.016, false, 0.55); }
      for (let i = 0; i < 26; i++) { const r = Math.floor(R(4, 22)), x = (r % 2) * cw / 2 + Math.floor(R(4, 30)) * cw, n = rnd() < 0.35 ? 2 : 1; D.g.fillStyle = '#ffffff'; D.g.fillRect(x + 0.01, r * rh + 0.01, cw * n - 0.02, rh - 0.02); D.g.fillStyle = 'rgba(196,120,84,0.55)'; D.g.fillRect(x + 0.01, r * rh + 0.01, cw * n - 0.02, rh - 0.02); D.hg.fillStyle = '#3c3c3c'; D.hg.fillRect(x + 0.01, r * rh + 0.01, cw * n - 0.02, rh - 0.02); }
      for (const x of [11.0, 8.6, 5.9, 4.1]) { D.seam([[x, 0], [x, C]], 0.03); D.weld([[x + 0.06, 0], [x + 0.06, C]], 0.035); }
      for (const s of [-1, 1]) { const v = (a) => C / 2 + s * a * C / (2 * PI);                                         // a = angle from the top, radians
        for (let i = 0; i < 17; i++) D.slot(7.5 + 3.9 - i * 0.47, v(0.66), 0.27, 0.075);                               // limber holes under the casing
        for (const x of [2.55, -0.6, -2.5]) for (let i = 0; i < 6; i++) { D.slot(7.5 + x - i * 0.13, v(1.02), 0.06, 0.34); if (rnd() < 0.7) D.streak(7.5 + x - i * 0.13, v(1.15), 0, s * R(0.3, 1.0), 0.06); }   // main ballast vents
        for (const x of [2.1, -0.15, -2.4]) { D.panel(7.5 + x, v(1.5), 1.9, 0.62, 0.05, -0.3, 1); for (let i = 1; i < 6; i++) D.seam([[7.5 + x - 0.95 + i * 0.317, v(1.5) - 0.3], [7.5 + x - 0.95 + i * 0.317, v(1.5) + 0.3]], 0.014); }   // flank arrays
        for (let i = 0; i < 34; i++) { const x = R(2, 13); D.streak(x, v(R(0.6, 1.3)), R(-0.05, 0.05), s * R(0.3, 1.3), R(0.02, 0.08), rnd() < 0.45 ? '80,38,16' : '215,226,220', R(0.15, 0.45)); } }
      for (let x = 11.5; x > 3.4; x -= 0.44) if (x < 7.6 || x > 10.9) D.panel(x, C / 2, 0.36, 0.72, 0.04, -0.16, 0);
    });
    const uv = (x, y, z, nx, ny) => { const r = hypot(y, z); if (x < -2.6 && r > (x > -4 ? 1.12 : 0.95)) return [(x + 7.5) / 15, (r - 2) / C]; if (r > RR * 1.17 && x > -1.5 && x < 4.4 && y > 0.5) return [(x + 7.5) / 15, abs(ny) > 0.62 ? (abs(z) - 1.2) / C : y / C + 0.13]; const a = atan2(z, y); return [(x + 7.5) / 15, 1 - (0.5 + a / (2 * PI))]; };
    const m = hullMesh(uv, smart({ top: '#5a656b', low: '#83432f', line: '#c9c6b0', boot: -0.38, ...plates, wear: 0.6, chalk: 0.3, foul: 0.3, rust: 0.2, silt: 0.42, chip: 0.25, seed: 14, rough: 0.68, metal: 0.05 }), [-6.9, -2.3, -2.4], [6.1, 3.0, 2.4], (x, y, a) => min(...TB.map(([ty, tz]) => abs(cylX(x, y - ty, a - tz, 4.2, 8, 0.31, 0.02)))));
    { // the texture's seam at the keel: give the triangles that cross it their own corner
      const g = m.geometry, I = g.index.array, U = g.attributes.uv, add_ = [], idx = []; const n0 = U.count; let n = n0;
      for (let t = 0; t < I.length; t += 3) { const v = [U.getY(I[t]), U.getY(I[t + 1]), U.getY(I[t + 2])], hi = max(...v), lo = min(...v); for (let k = 0; k < 3; k++) if (hi - lo > 0.5 && v[k] < 0.5) { add_.push(I[t + k]); idx.push(n++); } else idx.push(I[t + k]); }
      for (const nm of ['position', 'normal', 'aCv', 'uv']) { const A = g.attributes[nm], s = A.itemSize, B = new Float32Array(n * s); B.set(A.array); add_.forEach((o, i) => { for (let c = 0; c < s; c++) B[(n0 + i) * s + c] = A.array[o * s + c] + (nm === 'uv' && c === 1 ? 1 : 0); }); g.setAttribute(nm, new THREE.BufferAttribute(B, s)); } g.setIndex(idx); }
    // the glass nose: a heavy bolted ring, the dome with its ribs, the lamp and two sensor heads inside
    const NR = 0.68, NX = 5.72;
    lathe([[NX - 0.3, NR + 0.02], [NX - 0.3, NR + 0.14], [NX - 0.18, NR + 0.19], [NX, NR + 0.17], [NX + 0.06, NR + 0.08], [NX + 0.06, NR - 0.02], [NX - 0.2, NR - 0.04]], mt.steel, [0, 0, 0], 'x', 64); for (let i = 0; i < 16; i++) { const a = i * PI / 8; cyl(0.032, 0.05, mt.gun, [NX + 0.02, cos(a) * (NR + 0.09), sin(a) * (NR + 0.09)], 'x', 8); }
    lathe([[NX - 0.35, 0], [NX - 0.35, NR]].reverse(), mt.gun, [0, 0, 0], 'x', 40); { const prof = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI / 2; prof.push([NX + 0.03 + 0.86 * sin(a), NR * cos(a)]); } const gl = new THREE.MeshPhysicalMaterial({ color: '#08161b', roughness: 0.05, metalness: 0, transparent: true, opacity: DRIFT ? 0.55 : 0.16, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false }); gl.envMapIntensity = 1.2; lathe(prof.reverse(), gl, [0, 0, 0], 'x', 48).castShadow = false; }
    for (let i = 0; i < 3; i++) { const a = i * PI / 3 + PI / 6, p = []; for (let k = -8; k <= 8; k++) { const t = k / 8 * PI / 2; p.push([NX + 0.03 + 0.87 * cos(t), (NR + 0.01) * sin(t) * cos(a), (NR + 0.01) * sin(t) * sin(a)]); } tube(p, 0.022, mt.gun, true, 6); }
    lamp([5.86, 0, 0], 0.42, lampDir2(), false);
    const doorM = smart({ top: '#6f7a7f', wear: 0.8, seed: 61, side: THREE.DoubleSide, rust: 0.4 });
    // the four doors: a steel muzzle, the painted nose inside it, the door swung open beside it
    for (const [ty, tz] of TB) for (const s of [-1, 1]) { const z = s * tz, x = ty > 0 ? 5.62 : 5.27; lathe([[-0.3, 0.31], [0.02, 0.31], [0.06, 0.35], [0.04, 0.45], [-0.2, 0.47], [-0.3, 0.43]], mt.steel, [x, ty, z], 'x', 40); torpedo(x + 0.3, ty, z, 0.27, 2.4); L.mark('tube' + nt++, x + 0.25, ty, z, G); RIGinfo.tubes.push([x, ty, z]);
      const n = ty > 0 ? [0, 0.28, s * 0.96] : [0, -0.12, s * 0.993], w = [0, -n[2], n[1]], g = new THREE.BufferGeometry(), P = [], I = []; for (const [k, rr] of [[0, 0.5], [1, 0.45]]) for (let i = 0; i <= 10; i++) for (let j = 0; j <= 12; j++) { const t = i / 10, wd = 1.15 * sqrt(1 - pow(abs(t * 2 - 1), 4) * 0.45), a = (j / 12 * 2 - 1) * wd, h = rr * cos(a) + 0.03 + t * 0.05, e = rr * sin(a); P.push(x - 1.02 + t * 0.7, ty + n[1] * h + w[1] * e, z + n[2] * h + w[2] * e); if (i < 10 && j < 12) { const o = k * 143 + i * 13 + j, q = o + 13; k ? I.push(o, o + 1, q, o + 1, q + 1, q) : I.push(o, q, o + 1, o + 1, q, q + 1); } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, doorM); for (const e of [-0.95, -0.4]) box(0.12, 0.09, 0.3, mt.steel, up([x + e, ty, z], n, 0.53), n, [1, 0, 0], 0.02); for (let k = 0; k < 10; k++) { const a = k * PI / 5; cyl(0.024, 0.04, mt.gun, [x + 0.03, ty + cos(a) * 0.4, z + sin(a) * 0.4], 'x', 8); } }
    // the shrouded propeller: vanes, a deep ring, seven bronze blades standing out behind it, a team ring round its lip
    lathe([[-6.35, 0.27], [-5.9, 0.33], [-5.3, 0.5], [-4.9, 0.62]], mt.gun, [0, 0, 0], 'x', 40);
    duct(-6.2, -5.15, 0, 0, 1.13, 1.32, smart({ top: '#4a5459', low: '#83432f', boot: -0.38, line: '#c9c6b0', wear: 1, seed: 21, metal: 0.2 })); lathe([[-6.26, 1.16], [-6.26, 1.24], [-6.2, 1.3], [-6.08, 1.33], [-6.06, 1.25]], mt.steel, [0, 0, 0], 'x', 64); ringT(1.33, 0.032, mt.ring, [-5.92, 0, 0], [1, 0, 0], false); ringT(1.17, 0.026, mt.ring, [-6.26, 0, 0], [1, 0, 0], false);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2; box(0.5, 0.06, 0.8, mt.gun, [-5.6, cos(a) * 0.78, sin(a) * 0.78], [0.12, -sin(a), cos(a)], [1, 0, 0]); } propeller(-6.48, 0, 0, 1.07, { skew: 1.05 });
    light(-6.8, 0.8, 0.8, TEAM, 0.8, 2.6); light(-6.8, 0.8, -0.8, TEAM, 0.8, 2.6);
    for (const s of [-1, 1]) {
      for (const [x0, x1] of [[4.3, 2.75], [0.6, -3.9]]) { const P = []; for (let x = x0; x >= x1; x -= 0.45) P.push(top(x, s * (0.7 - 0.16 * clamp((-x - 1) / 3, 0, 1)))); strip(P, 0.045, 0.42); }
      strip([-5.0, -4.75, -4.5, -4.25].map((x) => top(x, s * 1.86)), 0.04, 0.4);                                        // the upper tail fins' tips
      for (const x of [2.0, 0.6, -0.8, -2.0]) { const a = 1.95, q = ray([x, cos(a) * 3, s * sin(a) * 3], [0, -cos(a), -s * sin(a)]), n = nrm(q); box(0.34, 0.09, 0.12, mt.zinc, up(q, n, 0.03), n, [1, 0, 0], 0.035); }
      for (const x of [-4.3, -4.9]) { const q = top(x, s * 1.05), n = nrm(q); box(0.26, 0.07, 0.1, mt.zinc, up(q, n, 0.02), n, [1, 0, 0], 0.03); }
      const pr = []; for (let x = -0.4; x > -4.1; x -= 0.8) pr.push(top(x, s * 0.42)); rail(pr);
      for (const x of [4.05, -0.05]) { const q = top(x, s * 0.4); cyl(0.05, 0.14, mt.steel, up(q, nrm(q), -0.02)); cyl(0.05, 0.14, mt.steel, up([q[0] - 0.16, q[1], q[2]], nrm(q), -0.02)); }
    }
    hatch(-1.3, 0, 0.38); hatch(-2.9, 0, 0.26, false); hatch(3.6, 0, 0.26, false);
    mastSet(2.0, 2.6, 0, 0.72); cyl(0.18, 0.05, mt.gun, [0.75, 2.56, 0]);
    // the towed array's fairing: a long tube down the port side of the casing to the tip of a tail fin, a bight of cable behind
    { const q = [0.75, 0.2, -0.8, -1.8].map((x) => top(x, -0.88)).map((p) => up(p, nrm(p), 0.06)); q.push([-3.0, 1.02, -0.92], [-4.1, 1.3, -1.25], [-4.9, 1.52, -1.45], [-5.5, 1.6, -1.5]); tube(q, 0.115, mt.rubber); for (const x of [0.5, -0.5, -1.5]) { const p = top(x, -0.88); box(0.1, 0.12, 0.34, mt.steel, up(p, nrm(p), 0.08), nrm(p)); } lathe([[-0.3, 0.13], [-0.22, 0.15], [0.1, 0.11]], mt.steel, [-5.55, 1.6, -1.5]); tube(HERO ? [[-5.7, 1.6, -1.5], [-7, 1.55, -1.55], [-9, 1.4, -1.8], [-12, 1.35, -1.7], [-16, 1.1, -2.2]] : [[-5.7, 1.6, -1.5], [-6.5, 1.6, -1.53], [-7.3, 1.6, -1.62]], 0.032, mt.rubber); }
    floodOn([5, 2.0, 0], [-1, 0, 0], [0.7, -0.7, 0]); light(4.4, 2.3, 0, '#bfe6f5', 1.5, 3.2); floodOn([-3, 2.0, 0], [1, 0, 0], [-0.7, -0.7, 0]); light(-0.9, 2.3, 0, '#bfe6f5', 1.5, 3.4);
  }

  // =============================================================================================== c: the Hammerhead
  function hammer() {
    const S = 4.75, xc = (z) => 4.75 - 1.0 * (z / S) * (z / S), PZ = 2.75, PY = -0.05;
    const TZ = [1.55, 2.55, 3.55];
    F = (x, y, z) => { const a = abs(z);
      // the crossbar: a fat rounded beam, swept a little, thinner toward its ends, round caps
      const q = clamp(a / S, 0, 1), hw = lerp(1.08, 0.86, q * q), hh = lerp(0.98, 0.7, q * q), px = x - xc(min(a, S)), pz = max(0, a - S);
      const k = pow(pow(abs(px) / hw, 2.6) + pow(abs(y) / hh, 2.6), 1 / 2.6), rr = hypot(px, y); let d = rr < 1e-3 ? -hh : (k - 1) * rr / k * 0.9; if (pz > 0) { const kk = hypot(px / hw, y / hh, pz / 0.75); d = (kk - 1) * 0.72; }
      d = smin(d, cylX(x, y, z, -5.6, 4.2, 0.8, 0.3), 0.6);                                                          // the pressure hull
      d = smin(d, rbox(x - 0.75, y - 0.72, z, 2.0, 0.42, 0.46, 0.12), 0.14);                                            // the hump that stands for a sail
      d = smin(d, fin(x, y - 0.9, z, 2.25, 1.95, 0.05, 0.35, 1.3, 0.38, 0.32, 0.05), 0.1);
      d = smin(d, fin(x, a - 0.5, y - PY, -2.7, -3.1, -4.6, -4.7, 2.2, 0.22, 0.2, 0.05), 0.35);                       // outriggers
      d = smin(d, hullTube(x + 0, y - PY, a - PZ, { x1: -2.7, rf: 1.0, x2: -3.9, rb: 2.6, w: 0.66, h: 0.66 }), 0.2);  // pods
      d = smin(d, fin(x, abs(y) - 0.4, z, -4.6, -5.2, -5.9, -6.0, 1.35, 0.12, 0.08, 0.05), 0.15);                     // rudders
      for (const tz of TZ) d = smin(d, cylX(x, y + 0.02, a - tz, 2.4 - (tz - 1.5) * 0.25, xc(tz) + 1.3, 0.45, 0.1), 0.12);   // the tubes run right through the bar
      for (const tz of TZ) d = smax(d, -cylX(x, y + 0.02, a - tz, 4.0, 9, 0.345, 0.02), 0.04);
      return d; };
    const plates = sheet(15, 15, PPU, (D) => {
      for (const s of [-1, 1]) {
        for (const z of [0.95, 1.98, 2.92, 3.9]) D.seam(wz([[xc(z) - 1.4, s * z], [xc(z) + 1.4, s * z]]));
        for (let z = 0; z < 4.5; z += 0.5) D.tint(wz([[xc(z) - 1.4, s * z], [xc(z) + 0.2, s * z], [xc(z + 0.5) + 0.2, s * (z + 0.5)], [xc(z + 0.5) - 1.4, s * (z + 0.5)]]), R(-0.2, 0.12));
        // the sonar array along the bar's shoulder: a dark band of staves
        const A = [], B = []; for (let z = 0.62; z <= 4.4; z += 0.12) { A.push([xc(z) + 0.98 * lerp(1, 0.8, z / S), s * z]); B.unshift([xc(z) + 0.42 * lerp(1, 0.8, z / S), s * z]); } D.tint(wz([...A, ...B]), -0.6); D.seam(wz([...A, ...B]), 0.03, true); for (let z = 0.62; z <= 4.4; z += 0.16) D.seam(wz([[xc(z) + 0.95 * lerp(1, 0.8, z / S), s * z], [xc(z) + 0.45 * lerp(1, 0.8, z / S), s * z]]), 0.022);
        for (let i = 0; i < 7; i++) D.slot(7.5 + xc(4.0) - 0.75 + i * 0.13, 7.5 + s * 4.25, 0.06, 0.5); for (let i = 0; i < 6; i++) { D.slot(7.5 + 3.35 + i * 0.13, 7.5 + s * 0.62, 0.06, 0.4); D.streak(7.5 + 3.35 + i * 0.13, 7.5 + s * 0.8, 0, s * R(0.2, 0.6), 0.05); }
        for (const x of [-3.0, -3.5, -4.0]) D.seam(wz([[x, s * 2.0], [x, s * 3.5]])); D.seam(wz([[-3.05, s * 0.9], [-3.05, s * 2.2]])); D.seam(wz([[-4.1, s * 0.9], [-4.1, s * 2.2]]), 0.04); for (let i = 0; i < 5; i++) D.slot(7.5 - 3.3 - i * 0.13, 7.5 + s * 2.75, 0.06, 0.5);
        for (let i = 0; i < 30; i++) D.streak(7.5 + R(3, 5), 7.5 + s * R(0.3, 4.4), R(-0.7, -0.1), R(-0.1, 0.1), R(0.03, 0.09), rnd() < 0.55 ? '80,38,16' : '225,230,222', R(0.2, 0.5));
      }
      D.panel(7.5 + 3.72, 7.5, 0.6, 0.8, 0.06, -0.15, 1); sideSheet(D); for (const x of [5.9, 6.6, 7.6, 10.0]) D.seam([[x, 7.0], [x, 8.0]], 0.018);
    });
    const hull = smart({ top: '#7b7f79', low: '#6d3a2b', line: '#d0cbb4', boot: -0.42, ...plates, zone: [4.5, '#a5813a'], wear: 0.9, chalk: 0.4, foul: 0.42, rust: 0.5, silt: 0.36, seed: 40 });
    hullMesh(planar, hull, [-6.2, -2.0, -5.8], [6.4, 2.4, 5.8], (x, y, a) => min(...TZ.map((tz) => abs(cylX(x, y + 0.02, a - tz, 4.0, 9, 0.345, 0.02)))));
    // the ribbed body: heavy ring frames over a darker skin, gas flasks slung between them
    const skin = smart({ top: '#565f63', low: '#6d3a2b', boot: -0.42, line: '#d0cbb4', wear: 1, rust: 0.55, foul: 0.4, silt: 0.3, seed: 31, metal: 0.25 });
    for (let x = 2.1; x > -5.4; x -= 0.52) { if (x < -2.6 && x > -4.7) { lathe([[x, 0.78], [x + 0.02, 0.88], [x + 0.14, 0.88], [x + 0.16, 0.78]], skin, [0, 0, 0], 'x', 56); continue; } lathe([[x - 0.02, 0.76], [x, 0.98], [x + 0.03, 1.02], [x + 0.15, 1.02], [x + 0.18, 0.98], [x + 0.2, 0.76]], skin, [0, 0, 0], 'x', 56); for (const s of [-1, 1]) for (const a of [0.42]) cyl(0.03, 0.03, mt.steel, [x + 0.08, 1.01 * cos(a), s * 1.01 * sin(a)], [0, cos(a), s * sin(a)], 8); }
    for (const s of [-1, 1]) for (const [a, n] of [[1.05, 6], [1.62, 6]]) for (let i = 0; i < n; i++) { const x = 1.86 - i * 0.78 + (a > 1.2 ? 0.0 : 0); const y = cos(a) * 1.1, z = s * sin(a) * 1.1; if (x < -2.2) continue; lathe([[-0.33, 0], [-0.3, 0.09], [-0.24, 0.145], [0.24, 0.145], [0.3, 0.09], [0.34, 0.05], [0.38, 0]], i % 3 === 1 ? mt.cream : mt.steel, [x - 0.2, y, z], 'x', 20); }
    for (const s of [-1, 1]) {
      TZ.forEach((z, i) => { const x = xc(z) + 1.34, y = -0.02; lathe([[-0.28, 0.345], [0.02, 0.345], [0.06, 0.4], [0.04, 0.49], [-0.2, 0.51], [-0.28, 0.49]], mt.steel, [x, y, s * z], 'x', 40); for (let k = 0; k < 10; k++) { const a = k * PI / 5; cyl(0.026, 0.04, mt.gun, [x + 0.03, y + cos(a) * 0.45, s * z + sin(a) * 0.45], 'x', 8); } torpedo(x + 0.24, y, s * z, 0.27, 2.6); L.mark('tube' + nt++, x + 0.3, y, s * z, G); RIGinfo.tubes.push([x, y, s * z]);
        const xb = 2.4 - i * 0.24; lathe([[-0.16, 0], [-0.16, 0.25], [-0.1, 0.36], [0.02, 0.42], [0.12, 0.42]], mt.gun, [xb, y, s * z], 'x', 32); ringT(0.19, 0.03, mt.steel, [xb - 0.2, y, s * z], [1, 0, 0]); lathe([[0, 0.46], [0, 0.52], [0.14, 0.52], [0.14, 0.46]], mt.steel, [xb + 0.42, y, s * z], 'x', 40); });
      // struts from the bar back to the body, and the hoses beside them
      tube([[2.9, 0.1, s * 1.15], [2.2, 0.15, s * 1.25], [1.4, 0.3, s * 1.05]], 0.05, mt.rubber); tube([[2.35, 0.35, s * 1.5], [1.7, 0.6, s * 1.3], [1.2, 0.8, s * 0.85]], 0.05, mt.rubber); tube([[2.15, 0.38, s * 2.45], [1.5, 0.5, s * 1.9], [0.7, 0.62, s * 1.05]], 0.05, mt.rubber);
      // thruster pods: a short duct, vanes, a bronze propeller standing out behind, a team ring
      duct(-5.85, -4.75, PY, s * PZ, 1.02, 1.2, smart({ top: '#a5813a', low: '#6d3a2b', boot: -0.42, line: '#d0cbb4', wear: 1, seed: 44 + s, rust: 0.4 })); lathe([[-5.9, 1.06], [-5.9, 1.13], [-5.82, 1.19], [-5.66, 1.21], [-5.64, 1.14]], mt.steel, [0, PY, s * PZ], 'x', 56); ringT(1.22, 0.032, mt.ring, [-5.52, PY, s * PZ], [1, 0, 0], false); ringT(1.07, 0.026, mt.ring, [-5.9, PY, s * PZ], [1, 0, 0], false);
      for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; box(0.42, 0.06, 0.8, mt.gun, [-5.1, PY + cos(a) * 0.72, s * PZ + sin(a) * 0.72], [0.1, -sin(a), cos(a)], [1, 0, 0]); } propeller(-6.12, PY, s * PZ, 0.96, { dir: s });
      light(-6.4, 0.5, s * PZ, TEAM, 0.8, 2.6);
      const P = []; for (let z = 0.75; z <= 4.45; z += 0.31) P.push(top(xc(min(z, S)) - 0.42 * lerp(1, 0.8, z / S), s * z)); strip(P, 0.05, 0.5);
      strip([-2.35, -2.9, -3.4, -3.9, -4.4].map((x) => top(x, s * PZ)), 0.045, 0.45);
      for (const [x, z] of [[-3.65, 1.5], [-3.65, 1.95]]) anode(x, s * z); for (const z of [1.0, 2.9, 4.2]) anode(xc(z) - 0.2, s * z, PI / 2, true);
      { const p = [xc(S) + 0.12, 0.05, s * (S + 0.72)], n = [0.25, 0.2, s]; lathe([[-0.2, 0.34], [0, 0.33], [0.06, 0.27], [0.05, 0.22]], mt.gun, p, n, 32); lathe([[0.02, 0.24], [0.1, 0.19], [0.15, 0.1], [0.16, 0]], mt.glassy, p, n, 32); ringT(0.27, 0.026, mt.ring, up(p, n.map((v) => v / hypot(...n)), 0.065), n, false); }   // a sonar eye at each end
      for (const x of [1.35, -0.2, -1.75]) { const q = [x - 0.17, cos(0.75) * 0.9, s * sin(0.75) * 0.9], n = [0, cos(0.75), s * sin(0.75)]; box(0.28, 0.1, 0.14, mt.zinc, up(q, n, 0.0), n, [1, 0, 0], 0.03); }
      rail([4.6, 4.2, 3.75].map((x) => top(x, s * 0.62)));
    }
    hatch(-0.55, 0, 0.32); hatch(3.7, 0, 0.27, false);
    // the lamp in the middle of the bar behind a bull bar, a flood each side of the mast fin
    lamp([5.98, 0.0, 0], 0.46, lampDir2()); for (const s of [-1, 1]) { tube([[5.5, 0.5, s * 0.74], [6.35, 0.42, s * 0.66], [6.42, 0, s * 0.66], [6.35, -0.42, s * 0.66], [5.5, -0.5, s * 0.74]], 0.055, mt.ochre); } for (const y of [0.42, -0.42]) tube([[6.36, y, -0.68], [6.44, y, 0], [6.36, y, 0.68]], 0.05, mt.ochre);
    mastSet(1.5, 2.1, 0, 0.62);
    // the towed array: a reel at the stern in a cradle, its cable led over a bell mouth
    { const x = -3.55, y = 1.02; for (const s of [-1, 1]) { cyl(0.44, 0.07, mt.gun, [x, y + 0.1, s * 0.4 - 0.035], [0, 0, 1], 32); box(0.5, 0.42, 0.06, mt.steel, [x, y - 0.12, s * 0.5]); } for (let i = 0; i < 7; i++) ringT(0.31, 0.055, mt.rubber, [x, y + 0.1, -0.33 + i * 0.11], [0, 0, 1]); tube([[x - 0.1, y + 0.42, 0.1], [x - 0.7, y + 0.2, 0.06], [-5.2, 0.98, 0.12], [-6.2, 0.86, 0.24]], 0.05, mt.rubber); lathe([[-0.25, 0.15], [-0.2, 0.17], [0.1, 0.08]], mt.steel, [-5.75, 0.92, 0.2]); }
    floodOn([5, 1.75, 0], [-1, 0, 0], [0.7, -0.7, 0]); light(3.0, 2.1, 0, '#bfe6f5', 1.7, 3.6); light(-1.6, 2.0, 0, TEAM, 0.55, 3.2); light(-0.4, 1.9, 0, '#bfe6f5', 0.8, 2.6);
  }

  // ?part=torpedo: one torpedo alone, for the pictures (5 units across)
  if (Q.get('part') === 'torpedo') { F = (x, y, z) => hypot(y, z) - 0.3; torpedo(1.8, 0, 0, 0.32, 3.5); lathe([[-0.02, 0.33], [0, 0.35], [0.1, 0.35], [0.12, 0.33]], mt.ring, [-0.35, 0, 0]); propeller(-1.62, 0, 0, 0.3, { n: 5 }); lathe([[-1.6, 0.08], [-1.4, 0.12], [-1.15, 0.16]], mt.gun); light(-2.2, 0.3, 0, TEAM, 1.2, 2); }
  else ({ a: manta, b: pike, c: hammer })[V]();

  // ------------------------------------------------------------------------------------------------ camera, floor
  const FY = -num('alt', 3.6);
  if (!HERO) {
    const W = Q.get('part') === 'torpedo' ? 5 : 15, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 60); cam.position.set(0, 30, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  } else {
    const C = { a: { az: 50, el: 19, d: 29.5, at: [0.3, -0.75, 0.2], fov: 26 }, b: { az: 54, el: 16, d: 26, at: [0.05, -0.6, 0], fov: 26 }, c: { az: 46, el: 21, d: 30, at: [0.5, -0.7, 0], fov: 26 } }[V];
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

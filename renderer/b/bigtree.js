// THE GIANT TREES of the Giant Forest map (IDEAS.md; concepts for the owner to choose from, nothing here is installed yet).
// One unit is one tile. Straight down for the crown (the treetop as the game sees it from above); the fallen
// one is seen as the terrain is (heights shifted up the screen by cot 57 degrees).
//   ?v=a  Elder Oak      a broad, heavy crown of leafy boughs, moss-green and gold; grey bark with moss
//   ?v=b  Great Redwood  one star of layered branches round a single top, deep green with pale new needles; rust-red bark
//   ?v=c  Lampwood       Ithaca's own: broad leaves as big as a truck, overlapping like tiles, their veins lit from within
//   ?c=crown&n=1..3      10.4 x 10.4 tiles of picture, the crown itself about 9 across
//   ?c=leaves            14 x 7 tiles: what is left of the crown of a fallen one, over bigtrunk.js c=log
// Passes: col, mask, light (what glows).
const Q = new URLSearchParams(location.search), V = Q.get('v') || 'a', C = Q.get('c') || 'crown', NO = +(Q.get('n') || 1), PPT = +(Q.get('ppt') || 128);
const [TW, TH] = { crown: [10.4, 10.4], leaves: [14, 7] }[C];
import { BOUGHS } from './bigtrunk.js';
export const config = { pad: false, lights: false, w: Math.round(TW * PPT), h: Math.round(TH * PPT) };
export default async function (L) {
  const THREE = L.THREE, root = L.getRoot(), scene = L.getScene(); L.seed(4400 + V.charCodeAt(0) * 97 + C.length * 31 + NO * 13);
  const rnd = L.rnd, R = (a, b) => a + (b - a) * rnd(), V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0), col = (r, g, b) => new THREE.Color(r, g, b);
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 5, y * 2.1) * 0.28 + vn(x * 4.3, y * 4.3 + 9) * 0.17, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Every leaf, tuft and frond goes in one of a few instanced meshes: { p, q, s, c } each, shaded by the sun, its shadows and
  // how deep in the crown it sits.
  const mats = [];
  const leafMat = (o = {}) => { const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: o.rough ?? 0.62, metalness: 0, vertexColors: !!o.vc }); m.envMapIntensity = 0; mats.push(m); return m; };
  const inst = (geo, mat, list) => { const M = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(); list.forEach((l, i) => { m.compose(l.p, l.q, typeof l.s === 'number' ? V3(l.s, l.s, l.s) : l.s); M.setMatrixAt(i, m); M.setColorAt(i, l.c); }); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; root.add(M); return M; };
  // A leaf blade: a pointed oval, folded along its midrib and drooping, its foot at 0 and its tip at +x.
  const blade = (pts, w, n, tw, geo) => { const { pos, nor, idx } = geo, b = pos.length / 3; const rot = (x, y, z) => { const c = Math.cos(tw.a), s = Math.sin(tw.a); const X = x * Math.cos(tw.e) - y * Math.sin(tw.e), Y = x * Math.sin(tw.e) + y * Math.cos(tw.e); return [X * c - z * s, Y, X * s + z * c]; };
    for (let i = 0; i <= n; i++) { const t = i / n, x = t * pts, y = -0.28 * pts * t * t, W = w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06)), 0.8); for (const s of [-1, 0, 1]) { pos.push(...rot(x, y + Math.abs(s) * W * 0.22, s * W)); const k = rot(0.35 * t, 1, -s * 0.42); nor.push(...k); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = b + i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } };
  const tuft = (n, len, w, spread) => { const g = { pos: [], nor: [], idx: [] }; for (let k = 0; k < n; k++) blade(len * R(0.8, 1.15), w, 3, { a: k / n * 6.283 + R(-0.3, 0.3), e: R(spread * 0.4, spread) }, g); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3)); G.setIndex(g.idx); return G; };
  const qTo = (n, spin) => new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
  // How deep each one sits below the leaves round it: a height map of the crown, blurred, gives the shade between the boughs.
  const deepen = (lists, k) => { const N = 130, W = 13, H = new Float32Array(N * N).fill(-9), at = (p) => [Math.floor((p.x / W + 0.5) * N), Math.floor((p.z / W + 0.5) * N)]; for (const l of lists) for (const e of l) { const [i, j] = at(e.p); if (i >= 0 && j >= 0 && i < N && j < N) H[j * N + i] = Math.max(H[j * N + i], e.p.y); }
    for (const l of lists) for (const e of l) { const [i, j] = at(e.p); let s = 0, n = 0; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { if (a * a + b * b > 26) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= N || y >= N) continue; const d = H[y * N + x] - e.p.y; n++; if (d > 0) s += Math.min(1, d / 0.9); } const sh = Math.exp(-k * s / Math.max(1, n)); e.c.multiplyScalar(sh); } };

  // -------------------------------------------------------------- foliage of each look, over a dome or along a bough
  // lobe: a leafy bough end at (x, y, z), r across, leaning out from the middle
  const oakTuft = [tuft(5, 0.085, 0.024, 0.75), tuft(5, 0.105, 0.026, 0.6)], oak = [[], []], bloom = [];
  const oakLobe = (x, y, z, r, hue, dens = 1) => { const n = Math.round(620 * r * r * dens); for (let k = 0; k < n; k++) { const u = R(0, 1), a = k * 2.39996, ph = Math.acos(1 - 1.25 * (k + 0.5) / n); const w = 1 + 0.16 * Math.sin(a * 3 + hue * 40) + 0.12 * (fbm(x * 3 + Math.cos(a) * 2, z * 3 + Math.sin(a) * 2) - 0.5); const nx = Math.sin(ph) * Math.cos(a), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(a), rr = r * w * (1 - 0.22 * u * u); const p = V3(x + nx * rr, y + ny * rr * 0.8, z + nz * rr); const N = V3(nx + R(-0.45, 0.45), ny + 0.35 + R(-0.2, 0.2), nz + R(-0.45, 0.45)).normalize();
      const young = sm(0.55, 1, ny) * (0.5 + 0.5 * rnd()), g = hue + R(-0.12, 0.12); const c = col(0.034 + 0.048 * g + 0.070 * young, 0.092 + 0.030 * g + 0.082 * young, 0.030 + 0.002 * g + 0.012 * young).multiplyScalar(R(0.75, 1.25)); oak[k & 1].push({ p, q: qTo(N, R(0, 6.28)), s: R(0.8, 1.35), c }); } };
  const needle = tuft(7, 0.095, 0.0085, 0.55), nd = [], pine = (x, y, z, a, len, tone, droop) => { // one flat frond of a redwood: a spine with side twigs, all of it needles
    const n = Math.round(len * 15); for (let i = 1; i <= n; i++) { const t = i / n, sx = x + Math.cos(a) * len * t, sz = z + Math.sin(a) * len * t, sy = y - droop * len * t * t + 0.03 * Math.sin(t * 9 + a); const side = 0.30 * len * Math.pow(1 - t, 0.75) * sm(0, 0.18, t) * (0.72 + 0.28 * Math.cos(t * len * 9)) + 0.05; for (const s of [-1, 1]) { const m = Math.max(1, Math.round(side * 17)); for (let k = 0; k <= m; k++) { const q = k / m, b = a + s * (1.02 - 0.35 * t), px = sx + Math.cos(b) * side * q, pz = sz + Math.sin(b) * side * q, py = sy - 0.16 * side * q * q + R(-0.015, 0.015); const tip = sm(0.6, 1, Math.max(q, t)); const c = col(0.018 + 0.052 * tip * tone, 0.070 + 0.092 * tip * tone, 0.046 + 0.020 * tip * tone).multiplyScalar(R(0.75, 1.25)); nd.push({ p: V3(px, py, pz), q: qTo(V3(Math.cos(b) * 0.5 + R(-0.25, 0.25), 1, Math.sin(b) * 0.5 + R(-0.25, 0.25)).normalize(), R(0, 6.28)), s: R(0.75, 1.2), c }); } } } };
  // a Lampwood leaf: a broad curved fan, its veins and rim lit; made as one mesh with the vein pattern in the shader
  const lampMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.42, metalness: 0 }); lampMat.envMapIntensity = 0;
  const U = { uGlow: { value: 0 } }; lampMat.onBeforeCompile = (s) => { s.uniforms.uGlow = U.uGlow; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lf; attribute float sd; varying vec3 vLf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf = vec3(lf, sd);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLf; uniform float uGlow;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
vec2 veins(vec3 l){ float r = l.x, a = l.y, w = .012 / max(r, .12); float m = smoothstep(w * 1.6, w * .4, abs(a)); float k = a * 5.5 + sign(a) * -.0, f = abs(fract(k + .5) - .5) / 5.5; float rib = smoothstep(w * 1.3, w * .3, f) * smoothstep(1., .82, r); float tw = abs(fract(r * 9. - abs(fract(k) - .5) * 1.6 + l.z) - .5); float net = smoothstep(.05, .0, abs(tw - .02)) * smoothstep(.15, .5, r) * smoothstep(1., .9, r) * .45; float rim = smoothstep(.93, 1., r); return vec2(max(max(m, rib * .8), net * .6), rim); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float n = nn(vec2(vLf.x * 7., vLf.y * 9.) + vLf.z * 17.); vec2 v = veins(vLf); diffuseColor.rgb *= .72 + .5 * n; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.6, 1.5, 1.25) + vec3(.01, .05, .05), v.x * .7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .09, .22), smoothstep(.72, 1., vLf.x + .12 * n) * .75); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec2 v = veins(vLf); float n = nn(vec2(vLf.x * 3., vLf.y * 4.) + vLf.z * 31.); vec3 g = vec3(.05, .62, .58) * v.x * (.25 + 1.1 * n) * smoothstep(1.05, .2, vLf.x) + vec3(.55, .16, .62) * v.y * .5; totalEmissiveRadiance += g * .42; if (uGlow > .5) { gl_FragColor = vec4(g, 1.); return; } }`); };
  const lampLeaf = (x, y, z, a, size, tilt, tone) => { const nR = 14, nA = 44, pos = [], lf = [], sd = [], idx = [], open = 1.25, sdv = rnd() * 10, cl = [], wav = R(0, 6); for (let i = 0; i <= nR; i++) for (let j = 0; j <= nA; j++) { const r = i / nR, th = (j / nA * 2 - 1) * open, sc = 1 + (0.035 * Math.sin(th * 7 + wav * 2) + 0.05 * (vn(th * 6 + wav * 9, 3.3) - 0.5)) * r * r - 0.20 * Math.abs(th / open) ** 3, X = Math.cos(th * (1 - 0.15 * r)) * r * size * sc, Z = Math.sin(th) * r * size * sc * 0.92; const Y = size * (0.24 * Math.sin(r * 1.9) - 0.42 * r * r + 0.035 * Math.sin(th * 9 + wav) * r * r); pos.push(X, Y, Z); lf.push(r, th / open * 0.98); sd.push(sdv); const c = tone; cl.push(c.r, c.g, c.b); }
    for (let i = 0; i < nR; i++) for (let j = 0; j < nA; j++) { const p = i * (nA + 1) + j; idx.push(p, p + 1, p + nA + 1, p + 1, p + nA + 2, p + nA + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('lf', new THREE.Float32BufferAttribute(lf, 2)); G.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 1)); G.setIndex(idx); G.computeVertexNormals(); const mt = lampMat.clone(); mt.onBeforeCompile = lampMat.onBeforeCompile; mt.color = tone; const m = new THREE.Mesh(G, mt); m.rotation.set(0, -a, tilt, 'YXZ'); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); return m; };

  // -------------------------------------------------------------- what is in the picture
  const lamps = [];
  if (C === 'crown') {
    if (V === 'a') { // boughs in three rings, each a head of leaves made of smaller heads
      const heads = [[0, 2.6, 0, 1.35]]; for (const [n, d, y, r] of [[6, 1.72, 2.05, 1.12], [11, 3.0, 1.2, 0.98], [15, 3.92, 0.35, 0.70]]) for (let k = 0; k < n; k++) { const a = (k + R(-0.28, 0.28)) / n * 6.283 + d, q = d * R(0.90, 1.06); heads.push([Math.cos(a) * q, y + R(-0.45, 0.5), Math.sin(a) * q, r * R(0.8, 1.15)]); }
      for (const [x, y, z, r] of heads) { const hue = R(0, 1); const m = Math.round(7 + r * 4); oakLobe(x, y - 0.1, z, r * 0.72, hue, 0.9); for (let k = 0; k < m; k++) { const a = k * 2.4 + R(-0.3, 0.3), d = r * 0.78 * Math.sqrt((k + 0.6) / m); oakLobe(x + Math.cos(a) * d, y + 0.42 * r * (1 - (d / r) ** 2) + R(-0.12, 0.12), z + Math.sin(a) * d, r * R(0.30, 0.46), hue + R(-0.25, 0.25)); } }
    }
    if (V === 'b') { const whorls = 15; for (let w = 0; w < whorls; w++) { const t = w / (whorls - 1), len = 0.5 + 3.95 * Math.pow(t, 0.82), y = 6.2 * (1 - t), n = Math.round(6 + 5 * t); for (let k = 0; k < n; k++) { const a = (k + R(-0.2, 0.2)) / n * 6.283 + w * 1.37, l = len * R(0.86, 1.1); pine(Math.cos(a) * 0.08, y + R(-0.08, 0.08), Math.sin(a) * 0.08, a, l, R(0.65, 1.2), 0.24); } } }
    if (V === 'c') { const n = 92; for (let k = n - 1; k >= 0; k--) { const t = (k + 0.4) / n, a = k * 2.39996 + R(-0.22, 0.22), d = 4.55 * Math.pow(t, 0.56) * R(0.93, 1.07), s = 0.62 + 0.62 * Math.sin(Math.min(1, t * 1.2) * 1.9) * R(0.78, 1.18), y = 3.6 * (1 - Math.pow(t, 1.25)) + R(-0.12, 0.12); const g = R(0, 1), tone = col(0.020 + 0.018 * g, 0.115 + 0.05 * g, 0.098 + 0.03 * (1 - g)).multiplyScalar(R(0.8, 1.25)); lamps.push(lampLeaf(Math.cos(a) * d * 0.72, y, Math.sin(a) * d * 0.72, a, s, 0.42 - 0.72 * t + R(-0.12, 0.12), tone)); }
      for (const [m, z, y, tl] of [[7, 1.15, 3.15, 0.02], [5, 0.82, 3.55, 0.16], [3, 0.5, 3.85, 0.34]]) for (let k = 0; k < m; k++) { const a = (k + R(-0.12, 0.12)) / m * 6.283 + z * 7; lamps.push(lampLeaf(Math.cos(a) * 0.05, y, Math.sin(a) * 0.05, a, z * R(0.92, 1.1), tl, col(0.026, 0.14, 0.112).multiplyScalar(R(0.9, 1.25)))); } } // (the young leaves in the middle)
  }
  if (C === 'leaves') for (const [bx, s, l] of BOUGHS) { const one = Math.abs(s) === 1, ex = bx + l * (one ? 0.72 : 1), ez = s * l * (one ? 0.95 : 1.6), a = Math.atan2(ez, ex - bx), m = 11; for (let k = 0; k < m; k++) { const t = 0.42 + 0.75 * (k + rnd()) / m, side = R(-0.62, 0.62) * (1.15 - 0.4 * t), x = bx + (ex - bx) * t - Math.sin(a) * side, z = ez * t + Math.cos(a) * side; if (x > 6.3 || Math.abs(z) > 2.95) continue; // (the broken crown: what is left on each bough of bigtrunk.js, and round it)
    if (V === 'a') oakLobe(x, R(0.25, 0.75), z, R(0.26, 0.5), R(0, 0.8), 0.95); if (V === 'b') pine(x - Math.cos(a) * 0.3, R(0.3, 0.8), z - Math.sin(a) * 0.3, a + R(-0.8, 0.8), R(0.7, 1.15), R(0.6, 1), 0.2); if (V === 'c') lamps.push(lampLeaf(x - 0.2, R(0.25, 0.8), z, a + R(-1.2, 1.2), R(0.55, 0.95), R(-0.25, 0.15), col(0.022, 0.125, 0.105).multiplyScalar(R(0.7, 1.15)))); } }
  const lists = [oak[0], oak[1], nd].filter((l) => l.length); if (lists.length) deepen(lists, { a: 2.1, b: 1.9, c: 1 }[V]);
  if (oak[0].length) { const m = leafMat({ rough: 0.6 }); inst(oakTuft[0], m, oak[0]); inst(oakTuft[1], m, oak[1]); } if (nd.length) inst(needle, leafMat({ rough: 0.7 }), nd);

  // -------------------------------------------------------------- light and camera
  const sun = new THREE.DirectionalLight(0xfff1d8, 5.2); sun.position.set(-7, 10.5, -8); sun.castShadow = true; const sc = sun.shadow.camera; sc.left = sc.bottom = -8; sc.right = sc.top = 8; sc.near = 1; sc.far = 32; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 2.2; scene.add(sun); scene.add(sun.target);
  scene.add(new THREE.HemisphereLight(0x9ec4d8, 0x1a2a16, 1.5)); const fill = new THREE.DirectionalLight(0x86b6d6, 0.55); fill.position.set(6, 7, 7); scene.add(fill);
  const cam = new THREE.OrthographicCamera(-TW / 2, TW / 2, TH / 2, -TH / 2, 0.1, 60); if (C === 'crown') { cam.up.set(0, 0, -1); cam.position.set(0, 30, 0); cam.lookAt(0, 0, 0); } else { cam.up.set(0, 0, -1); cam.position.set(0, 30, 0); cam.lookAt(0, 0, 0); const K = 1 / Math.tan(57 * Math.PI / 180); const sh = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -K, 1, 0, 0, 0, 0, 1); root.applyMatrix4(sh); root.matrixAutoUpdate = false; root.matrix.copy(sh); }
  L.useCamera(cam); const r = L.getRenderer(), snap = (n) => { r.render(scene, cam); L.extra[n] = r.domElement.toDataURL('image/png'); }; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0x000000, 0); scene.background = null;
  snap('col'); const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; scene.overrideMaterial = white; snap('mask'); scene.overrideMaterial = null;
  if (lamps.length) { U.uGlow.value = 1; root.traverse((o) => { if (o.isMesh && !lamps.includes(o)) o.material = new THREE.MeshBasicMaterial({ color: 0 }); }); snap('light'); }
  r.toneMapping = tm; root.visible = false;
}

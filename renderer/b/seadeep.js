// The deep places of the Grey Sound (js/ocean-deep-ui.js; tools/render_deep.sh, tools/install_deep.py): the rock of its
// trenches and sea caves, the natural bridges, and what stands in them. All but the chimney is in plain light, as the
// ground's art is: the game's own sea light, or a cave's lamps, make it dark or warm.
//   ?c=wall             the trench's wall: a sheer face of dark rock seen from the south, 16 tiles along (it joins up with
//                       itself left to right) and 4 tiles down the screen (six tiles of rock), its rim along the top edge
//   ?c=face             a sea cave's rock face, the same way: 16 tiles by 1.5, dry stone
//   ?c=top              the rock of a sea cave's roof and a trench's bare rim, from straight above: 8 x 9 tiles, joins up left to
//                       right (and, once post/ocean/deep_post.py has blended its last tile into its first, top to bottom)
//   ?c=bridge&w=5|3     a natural bridge from straight above: `w` tiles wide and 8 long (joins up with itself top to bottom)
//   ?c=smoker           a hot vent: the black chimney, its cracks alight (its own light at night)
//   ?c=lamp             the work lamp on a cave's rim, ?c=drip&v=1..3 the stone that grows in one
// The faces are in the terrain's own projection, as the cave mouths of Hollowgate are (b/cavemouth.js): straight down for
// the ground, heights shifted up the screen by cot 57 degrees. One tile is 2 units.
const Q = new URLSearchParams(location.search), C = Q.get('c') || 'wall', V = +(Q.get('v') || 1), BW = +(Q.get('w') || 5);
const PPT = 192;                                            // render pixels a tile (96 after compose)
const K = 1 / Math.tan(57 * Math.PI / 180);                 // heights: tiles up the screen for each tile up
const FACE = { wall: { n: 16, h: 4 }, face: { n: 16, h: 1.5 } }[C];
export const config = FACE ? { pad: false, lights: false, w: FACE.n * PPT, h: FACE.h * PPT }
  : C === 'top' ? { pad: false, lights: false, w: 8 * PPT, h: 9 * PPT }
  : C === 'bridge' ? { pad: false, lights: false, w: (BW + 1) * PPT, h: 8 * PPT }
    : { pad: false, lights: C !== 'smoker' && C !== 'lamp', size: 1024 };

let L, THREE;
// ---------- noise that comes round again: every fbm here repeats after `P` units along its first axis ----------
const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const s3 = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sm = (a, b, x) => s3(clamp((x - a) / (b - a), 0, 1));
function vn(x, y, z, px) { // px: how many cells along x before it repeats
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = s3(x - xi), v = s3(y - yi), w = s3(z - zi), m = (a) => ((a % px) + px) % px;
  const c = (a, b, d) => hash(m(xi + a), yi + b, zi + d);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
/** x, y in units; f: cells a unit (made whole over the period P); o octaves. -1..1 or so. */
function fb(P, x, y, sd, f, o = 4, sy = 1) { let a = 0, amp = 0.5, n = Math.max(1, Math.round(P * f)); for (let k = 0; k < o; k++) { const g = n / P; a += amp * (vn(x * g, y * g * sy + 31 * k, sd, n) * 2 - 1); n *= 2; amp *= 0.5; } return a; }
/** Cells: [distance to the crack between the nearest two, the nearest one's own number 0..1], `nx` of them over P. */
function cells(P, x, y, sd, nx, ratio = 1, jit = 0.85) {
  const g = nx / P, X = x * g, Y = y * g * ratio, i = Math.floor(X), j = Math.floor(Y); let d1 = 9, d2 = 9, id = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ci = (((i + a) % nx) + nx) % nx, cx = i + a + 0.5 + (hash(ci, j + b, sd) - 0.5) * jit, cy = j + b + 0.5 + (hash(ci, j + b, sd + 9) - 0.5) * jit, d = Math.hypot(X - cx, Y - cy);
    if (d < d1) { d2 = d1; d1 = d; id = hash(ci, j + b, sd + 17); } else if (d < d2) d2 = d;
  }
  return [d2 - d1, id];
}

export default async function (lib) {
  L = lib; THREE = L.THREE; L.seed(5200 + C.length * 17 + V);
  await ({ wall, face, top, bridge, smoker, lamp, drip })[C]();
}

// ---------- shared: the terrain's projection, a sun of its own, the sea floor's rock ----------
function terrainCam(x0, x1, z0, z1) {
  const cam = new THREE.OrthographicCamera(x0, x1, -z0, -z1, 0.1, 400);
  cam.position.set(0, 100, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  cam.projectionMatrix.multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, K, 100 * K, 0, 0, 1, 0, 0, 0, 0, 1));
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateProjectionMatrix = () => {};
  L.useCamera(cam);
}
function light(sun, at, look, span, o = {}) {
  const s = new THREE.DirectionalLight(sun, o.k ?? 3.2); s.position.set(at[0] + look[0], at[1] + look[1], at[2] + look[2]); s.target.position.set(...look); s.castShadow = true;
  s.shadow.mapSize.set(8192, 4096); const c = s.shadow.camera; c.left = -span[0]; c.right = span[0]; c.top = span[1]; c.bottom = -span[1]; c.near = 1; c.far = 120; s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.radius = 3;
  L.getScene().add(s, s.target, new THREE.HemisphereLight(o.sky ?? 0xcfdce0, o.gnd ?? 0x2a3032, o.amb ?? 0.55));
}
async function rockTex(file, gamma = 0.85, k = 1.15, flat = 0) { // (flat: how much of the picture's own light and dark is taken out)
  const img = await new THREE.ImageLoader().loadAsync('/art/biomes/' + file), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) for (let q = 0; q < 3; q++) d.data[i + q] = Math.min(255, Math.pow(d.data[i + q] / 255 * (1 - flat) + 0.27 * flat, gamma) * 255 * k);
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** A grid of points nu x nv -> pos(u, v), its colour from tone(x, y, z, the normal's y and z, u, v); uv from uvAt. */
function sheet(nu, nv, pos, tone, uvAt, mat) {
  const p = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx = new Uint32Array(nu * nv * 6); let q = 0, e = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = pos(i / nu, j / nv); p.set(v, q * 3); const t = uvAt(v); uv[q * 2] = t[0]; uv[q * 2 + 1] = t[1]; q++; }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.set([a, c, b, b, c, d], e); e += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const nm = g.attributes.normal, col = new Float32Array(q * 3), c = new THREE.Color();
  for (let i = 0; i < q; i++) { tone(c, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], nm.getY(i), nm.getZ(i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; L.getRoot().add(m); return m;
}

// The rock itself: its own fine grain (the silt's picture, evened out), its shape all from the model.
const grain = async (tone) => new THREE.MeshStandardMaterial({ map: await rockTex('seafloor/ground.webp', 0.9, tone, 0.35), roughness: 0.92, metalness: 0, vertexColors: true });
/** Broken rock: blocks standing out by different amounts, each a little domed, dark cracks between them, in three sizes. (Shapes: how far out, 0 the middle.) */
function blocks(P, a, b, sd, n, ratio, o = {}) {
  const wa = a + 0.5 * fb(P, a, b, sd + 1, 0.45, 3), wb = b + 0.5 * fb(P, a, b, sd + 2, 0.45, 3);
  const [c1, i1] = cells(P, wa, wb, sd + 3, n, ratio), [c2, i2] = cells(P, a + 0.2 * fb(P, a, b, sd + 4, 1, 2), b, sd + 5, Math.round(n * 2.7), ratio), [c3, i3] = cells(P, a, b, sd + 6, n * 7, ratio);
  const k1 = sm(0, 0.16, c1), k2 = sm(0, 0.2, c2);
  return { z: ((i1 - 0.42) * 0.95 * k1 - 0.36 * (1 - k1)) * (o.big ?? 1) + ((i2 - 0.42) * 0.34 * k2 - 0.12 * (1 - k2)) * (o.mid ?? 1) + ((i3 - 0.5) * 0.09 * sm(0, 0.25, c3)) * (o.fine ?? 1) + 0.16 * fb(P, a, b, sd + 7, 1.6, 4),
    crack: Math.min(sm(0, 0.07, c1), 0.35 + 0.65 * sm(0, 0.08, c2)), id: i1 * 0.6 + i2 * 0.4 };
}
const CRUST = ['#c08f98', '#c9b98c', '#8fbfa6', '#b98a5e'];
/** Crusts of what grows on sea rock, in patches with paler rims. */
function crusts(c, P, x, y, sd, k) {
  for (let q = 0; q < 4; q++) { const f = fb(P, x, y, sd + q * 5, 0.42, 5), lo = 0.2 + 0.03 * q; if (f > lo) c.lerp(new THREE.Color(CRUST[q]), sm(lo, lo + 0.05, f) * (0.45 + 0.4 * (1 - sm(lo + 0.05, lo + 0.13, f))) * k); }
}

// ===================================================================== the trench's wall
async function wall() {
  const P = 32, D = 13.5; // units along, and down
  terrainCam(0, P, 0, 8); light(0xf3f6ee, [-13, 17, 16], [16, -5, 0], [24, 13], { amb: 0.5 });
  const mat = await grain(1.05);
  // The ledges: how far down each lies (it wanders along the wall), how far it stands out.
  const LEDGE = [[1.7, 0.6, 0.55], [4.2, 1.1, 1.0], [7.2, 1.2, 0.8], [10.2, 1.3, 1.2]];
  const out = (x, y) => { // how far south of the rim's line the face stands, y down from the rim
    let z = 0.05 * y; const g = 1 - Math.abs(fb(P, x + 0.8 * fb(P, x, y, 3, 0.16, 2), y * 0.16, 11, 0.15, 2)) * 2.4;
    z += (1.0 + 0.10 * y) * (g - 0.62);                                        // buttresses and gullies, deeper at the foot
    for (const [at, wob, w] of LEDGE) { const e = at + wob * fb(P, x, at, 21, 0.14, 4) * 2; z += w * (0.45 + vn(x * 0.5, at, 5, P / 2)) * sm(e - 0.05, e + 0.35, y); }
    return z + blocks(P, x, y, 40, 18, 0.62).z * 0.95;
  };
  const silt = new THREE.Color('#d9ddd2');
  sheet(17 * 90, 480, (u, v) => { const x = -1 + u * 34, y = v * D; return [x, -y, out(x, y)]; }, (c, x, y, z, ny) => {
    const b = blocks(P, x, -y < 0 ? 0 : -y, 40, 18, 0.62);
    c.setScalar((0.62 + 0.34 * b.id + 0.3 * fb(P, x, -y, 61, 0.3, 3)) * (0.3 + 0.7 * b.crack)); crusts(c, P, x, y, 71, 0.6);
    if (ny > 0.4) { c.lerp(silt, sm(0.4, 0.8, ny) * 0.75); c.multiplyScalar(1 + 0.3 * sm(0.4, 0.8, ny)); }             // silt lies on what looks up
  }, (v) => [v[0] / 8, (v[1] + v[2] * 0.8) / 8], mat);
}

// ===================================================================== a sea cave's rock face, dry: the same way
async function face() {
  const P = 32, D = 5;
  terrainCam(0, P, 0, 3); light(0xfff4e6, [-12, 18, 15], [16, -2, 0], [24, 8], { amb: 0.55 });
  const mat = await grain(1.5);
  const out = (x, y) => {
    let z = 0.10 * y + 0.6 * (1 - Math.abs(fb(P, x, y * 0.2, 211, 0.3, 3)) * 2.2 - 0.6);
    for (const [at, w] of [[0.9, 0.2], [2.3, 0.3], [3.6, 0.25]]) { const e = at + 0.5 * fb(P, x, at, 221, 0.2, 3) * 2; z += w * sm(e - 0.04, e + 0.25, y); }
    return z + blocks(P, x, y, 240, 26, 0.7).z * 0.62;
  };
  sheet(17 * 90, 190, (u, v) => { const x = -1 + u * 34, y = v * D; return [x, -y, out(x, y)]; }, (c, x, y, z, ny) => {
    const b = blocks(P, x, -y, 240, 26, 0.7);
    c.setRGB(1, 0.97, 0.91).multiplyScalar((0.72 + 0.4 * b.id + 0.3 * fb(P, x, y, 261, 0.3, 3)) * (0.35 + 0.65 * b.crack)); if (ny > 0.5) c.multiplyScalar(1.2);
    const f = fb(P, x, y * 0.2, 271, 0.9, 3); if (f > 0.08) c.lerp(new THREE.Color('#7c7460'), sm(0.08, 0.35, f) * 0.5);   // where water once ran down
  }, (v) => [v[0] / 8, (v[1] + v[2] * 0.8) / 8], mat);
}

// ===================================================================== the roof of a sea cave and a trench's bare rim, from straight above
async function top() {
  const P = 16, Z = 18;
  terrainCam(0, P, 0, Z); light(0xf3f6ee, [-13, 11, -10], [8, 0, 9], [14, 14], { amb: 0.4 });
  const mat = await grain(1.15), warp = (x, z) => [x + 0.9 * fb(P, x, z, 401, 0.25, 3), z + 0.9 * fb(P, x, z, 402, 0.25, 3)];
  const H = (x, z) => { const [a, b] = warp(x, z), k = blocks(P, a, b, 410, 7, 1); return k.z * 1.15 + 0.9 * fb(P, x, z, 405, 0.16, 3); };
  sheet(18 * 44, 20 * 44, (u, v) => { const x = -1 + u * 18, z = -1 + v * 20; return [x, H(x, z), z]; }, (c, x, y, z, ny) => {
    const [a, q] = warp(x, z), b = blocks(P, a, q, 410, 7, 1);
    c.setScalar((0.55 + 0.45 * b.id + 0.32 * fb(P, x, z, 421, 0.3, 3)) * (0.22 + 0.78 * b.crack)); crusts(c, P, x, z, 431, 0.6);
    c.lerp(new THREE.Color('#c3c9be'), clamp(sm(0.82, 0.97, ny) * (0.05 + 1.5 * fb(P, x, z, 441, 0.4, 5)), 0, 0.6));      // silt lying in the hollows
  }, (v) => [v[0] / 8, v[2] / 8 + v[1] * 0.12], mat);
}

// ===================================================================== a natural bridge, from straight above
async function bridge() {
  const P = 16, HW = BW, XW = BW + 1;             // units: along (it repeats), half the deck, half the picture
  terrainCam(-XW, XW, 0, P); light(0xf5f6ee, [-12, 12, -9], [0, 0, 8], [12, 12], { amb: 0.5 });
  const mat = await grain(1.35);
  // (a: along the bridge, b: across; the pattern comes round along it)
  const edge = (z, s) => HW - 0.12 + 1.5 * fb(P, z, s * 40, 311, 0.3, 5) + 0.7 * (blocks(P, z, s * 7, 313, 9, 1).id - 0.5);
  const path = (z) => (BW > 3 ? 0.9 : 0.45) * Math.sin(z * Math.PI / 8 + 1) + 0.6 * fb(P, z, 3, 331, 0.2, 2), wearAt = (x, z) => Math.exp(-(((x - path(z) + 0.5 * fb(P, z, x, 335, 0.6, 3)) / (BW > 3 ? 1.7 : 1.05)) ** 2));
  const H = (x, z) => {
    const s = x < 0 ? -1 : 1, d = edge(z, s) - Math.abs(x), wear = wearAt(x, z);   // d: how far in from the broken edge; wear: a way worn smooth along the middle
    let y = blocks(P, z, x, 320, 9, 1).z * 0.62 * (1 - 0.72 * wear) - 0.16 * wear;
    y += 0.42 * sm(1.5, 0.2, d) * vn(z * 1.5, s * 9, 7, P * 1.5) ** 2 * (d > 0 ? 1 : 0);  // stones standing along the edge
    if (d < 0) y -= 0.35 + 4.2 * (-d) ** 0.85 + 0.9 * sm(0.2, 0.34, -d) + 0.9 * sm(0.62, 0.8, -d);
    return y;
  };
  const silt = new THREE.Color('#b9bfb4');
  sheet(Math.round(XW * 2 * 42), 18 * 42, (u, v) => { const x = (u * 2 - 1) * (XW + 0.2), z = -1 + v * 18; return [x, H(x, z), z]; }, (c, x, y, z, ny) => {
    const s = x < 0 ? -1 : 1, d = edge(z, s) - Math.abs(x), wear = wearAt(x, z), b = blocks(P, z, x, 320, 9, 1);
    c.setScalar((0.66 + 0.42 * b.id + 0.3 * fb(P, z, x, 361, 0.35, 3)) * (0.3 + 0.7 * mix(b.crack, 1, 0.5 * wear))); crusts(c, P, z, x, 381, 0.55 * (1 - wear));
    if (d > 0) c.lerp(silt, clamp(sm(0.8, 0.97, ny) * (0.12 + 1.3 * fb(P, z, x, 371, 0.45, 5) + 0.55 * wear), 0, 0.8)); // silt in the hollows and thick along the worn way
    else c.multiplyScalar(Math.exp(d * 2.2));                               // its flanks go down into the dark
  }, (v) => [v[2] / 8, v[0] / 8 + v[1] * 0.12], mat);
}

// ---------- lumps ----------
async function lumps() {
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  return (r, x, y, z, mat, o = {}) => {
    let g = new THREE.IcosahedronGeometry(r, o.d ?? 12); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
    const cuts = Array.from({ length: o.cuts ?? 9 }, () => [new THREE.Vector3(L.rnd() - 0.5, L.rnd() - 0.5, L.rnd() - 0.5).normalize(), 0.62 + 0.3 * L.rnd()]);   // (flat broken sides)
    const p = g.attributes.position, v = new THREE.Vector3(), s = o.s ?? Math.floor(L.rnd() * 999), col = new Float32Array(p.count * 3), c = new THREE.Color(), uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let cut = 1; for (const [f, h] of cuts) { const t = n.dot(f); if (t > 0.05) cut = Math.min(cut, h / t); } v.multiplyScalar(cut); const q = (f, a) => (vn(n.x * f + 9, n.y * f + 9, n.z * f + s, 1e6) * 2 - 1) * a;
      v.multiplyScalar(1 + (o.k ?? 1) * (q(1.6, 0.3) + q(4, 0.16) + q(9, 0.07) + q(20, 0.03)));
      v.set(v.x * (o.sx ?? 1), v.y * (o.sy ?? 1), v.z * (o.sz ?? 1)); p.setXYZ(i, v.x, v.y, v.z); uv[i * 2] = v.x * 0.3 + v.z * 0.2 + s; uv[i * 2 + 1] = v.y * 0.3 + v.z * 0.2;
      c.set(1, 1, 1); if (o.tone) o.tone(c, n, v); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; m.castShadow = m.receiveShadow = true; L.getRoot().add(m); return m;
  };
}
/** The game's own slant (57 degrees down) onto a square of ground `W` units wide, its middle `up` units above the base's centre. */
function slant(W, up) {
  const el = 57 * Math.PI / 180, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, up + Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, up, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
}
function shadowPlane(op = 0.5) { const g = new THREE.PlaneGeometry(60, 60); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: op })); m.receiveShadow = true; L.getRoot().add(m); }
const glowMat = (hex, k, glow) => { const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: k, roughness: 0.6 }); m.userData.glow = glow || hex; return m; };

// ===================================================================== a hot vent: black chimneys, their cracks alight. W: 14 units, two and a half tiles... 1 tile = 5.6
async function smoker() {
  const lump = await lumps(), { rnd } = L, R = (a, b) => a + (b - a) * rnd();
  slant(15, 3.7);
  const s = new THREE.DirectionalLight(0xa9dfe6, 3.1); s.position.set(-9, 16, 3); s.castShadow = true; s.shadow.mapSize.set(4096, 4096); { const c = s.shadow.camera; c.left = c.bottom = -11; c.right = c.top = 11; c.far = 60; } s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(0x4fc9cf, 1.9); rim.position.set(9, 7, -8);
  L.getScene().add(s, rim, new THREE.HemisphereLight(0x3f7f8c, 0x1a1512, 0.9));
  const crust = new THREE.MeshStandardMaterial({ color: '#4a4744', roughness: 0.85, metalness: 0.1, vertexColors: true });
  // The rock's own cracks: where a warped cell noise is thin the rock glows (in its light and in the glow picture alike).
  const lit = new THREE.MeshStandardMaterial({ color: '#4a4744', roughness: 0.85, metalness: 0.1, vertexColors: true });
  const hot = [];   // the glowing cracks, laid over as their own thin skin
  const tone = (lo) => (c, n, v) => { const f = fb(1e6, v.x * 1.2 + 50, v.y * 1.2 + 50, 5, 1, 3) + fb(1e6, v.z * 1.2 + 50, v.y * 0.8, 6, 1, 3) * 0.5; c.setScalar(0.62 + 0.6 * f); if (f > 0.16) c.lerp(new THREE.Color('#8a5a34'), sm(0.16, 0.4, f) * 0.55); if (n.y > 0.5) c.lerp(new THREE.Color('#a8a088'), 0.25 * sm(0.5, 0.9, n.y)); };
  /** One chimney: rings of crusted rock up a leaning line, narrowing, with a flange or two, its mouth open and glowing. */
  function chimney(x, z, h, r, lx, lz, sd) {
    const nu = 150, nv = 200, pos = [], at = (u, v) => {
      const a = u * Math.PI * 2, y = v * h, k = v, cx = x + lx * k * k * h, cz = z + lz * k * k * h;
      let q = r * (1.5 * Math.exp(-k * 5) + 0.95 - 0.35 * k) + 0.10 * Math.exp(-(((k - 0.95) / 0.05) ** 2));
      for (const [f, w] of [[0.34 + 0.1 * Math.sin(sd), 0.3], [0.63 + 0.08 * Math.cos(sd * 2), 0.22]]) q += w * r * Math.exp(-(((k - f) / 0.045) ** 2)) * (0.6 + 0.5 * Math.sin(a + sd * 3 + f * 9));
      const nn = (f, am) => (vn(Math.cos(a) * f + 20, y * f * 0.7 + 20, Math.sin(a) * f + 20 + sd, 1e6) * 2 - 1) * am;
      q *= 1 + nn(1.3, 0.34) + nn(3.1, 0.24) + nn(7, 0.13) + nn(15, 0.06);
      return [cx + Math.cos(a) * q, y + nn(3, 0.12), cz + Math.sin(a) * q];
    };
    const crackAt = (u, v) => { const a = u * Math.PI * 2, y = v * h; const w = (vn(Math.cos(a) * 1.5 + 7, y * 0.9, Math.sin(a) * 1.5 + sd, 1e6) * 2 - 1) * 0.7 + (vn(Math.cos(a) * 4 + 7, y * 2.4, Math.sin(a) * 4 + sd, 1e6) * 2 - 1) * 0.28; return Math.abs(w + 0.02); };
    const g = new THREE.BufferGeometry(), P3 = [], C3 = [], E3 = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, q = at(u, v); const c0 = crackAt(u, v), wide = 0.05 * (0.4 + 0.8 * v) * (vn(u * 9 + 3, v * 7, sd, 9) > 0.35 ? 1 : 0.15), e = sm(wide, wide * 0.2, c0);
      const m = at(u, v); if (e > 0) { m[0] = mix(m[0], x + lx * v * v * h, 0.10 * e); m[2] = mix(m[2], z + lz * v * v * h, 0.10 * e); }
      P3.push(...m); const c = new THREE.Color(); tone(0)(c, { y: 0 }, { x: q[0], y: q[1], z: q[2] }); c.multiplyScalar(1 - 0.75 * e); C3.push(c.r, c.g, c.b); E3.push(e);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C3, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, crust); m.castShadow = m.receiveShadow = true; L.getRoot().add(m);
    // the light in the cracks: only the faces that lie in one, a hair above the rock
    const hi = [], nm = g.attributes.normal, HP = [];
    for (let t = 0; t < idx.length; t += 3) if (E3[idx[t]] + E3[idx[t + 1]] + E3[idx[t + 2]] > 1.1) for (let k = 0; k < 3; k++) { const q = idx[t + k]; HP.push(P3[q * 3] + nm.getX(q) * 0.02, P3[q * 3 + 1] + nm.getY(q) * 0.02, P3[q * 3 + 2] + nm.getZ(q) * 0.02); }
    if (HP.length) { const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(HP, 3)); hg.computeVertexNormals(); const hm = new THREE.Mesh(hg, glowMat('#e2561c', 1.6, '#ff7a2c')); hm.material.side = THREE.DoubleSide; L.getRoot().add(hm); }
    // its mouth
    const top = [x + lx * h, h, z + lz * h], mg = new THREE.CircleGeometry(r * 0.4, 24); mg.rotateX(-Math.PI / 2); const mm = new THREE.Mesh(mg, glowMat('#a83c10', 0.75, '#ff6a22')); mm.position.set(top[0], top[1] - 0.6, top[2]); L.getRoot().add(mm);
    const pl = new THREE.PointLight('#ff7a30', 2.2, 3, 2); pl.position.set(top[0], top[1] + 0.5, top[2]); L.getScene().add(pl); L.mark('mouth' + sd, ...top);
    const p2 = new THREE.PointLight('#ff6a24', 0.7, 3, 2); p2.position.set(x + 0.6, 0.9, z + r + 1.3); L.getScene().add(p2);
  }
  chimney(-0.35, -0.6, 8.2, 0.86, 0.05, -0.02, 1);
  chimney(1.7, 0.4, 5.0, 0.62, 0.12, 0.04, 2);
  chimney(-2.0, 0.8, 3.4, 0.55, -0.16, 0.05, 3);
  chimney(0.6, 1.7, 2.1, 0.5, 0.1, 0.2, 4);
  // the mound it stands on, and what has fallen from it
  for (let k = 0; k < 54; k++) { const a = R(0, 6.28), d = R(0.5, 3.6) ** 1.0, r = R(0.25, 0.95) * (1.25 - d / 4.4); lump(r, Math.cos(a) * d * 1.12, r * 0.1, Math.sin(a) * d * 0.92 + 0.3, crust, { d: 9, sy: 0.62, k: 1.3, tone: tone(0) }); }
  for (let k = 0; k < 30; k++) { const a = R(0, 6.28), d = R(3.2, 5.2), r = R(0.08, 0.26); lump(r, Math.cos(a) * d * 1.1, r * 0.3, Math.sin(a) * d * 0.9 + 0.3, crust, { d: 4, sy: 0.7, tone: tone(0) }); }
  // embers between the stones, and a few pale tube worms, the only things that like it here
  for (let k = 0; k < 16; k++) { const a = R(0, 6.28), d = R(1.4, 3.1); const g = new THREE.SphereGeometry(R(0.1, 0.22), 10, 8); g.scale(1.5, 0.35, 0.8); const m = new THREE.Mesh(g, glowMat('#c8441a', 1.1, '#ff6420')); m.position.set(Math.cos(a) * d * 1.1, 0.42 - d * 0.06, Math.sin(a) * d * 0.9 + 0.3); m.rotation.y = R(0, 3); L.getRoot().add(m); }
  const tube = new THREE.MeshStandardMaterial({ color: '#cfc7b4', roughness: 0.7 }), plume = new THREE.MeshStandardMaterial({ color: '#a8382c', roughness: 0.7 });
  for (const [cx, cz] of [[3.5, 2.0], [-3.6, 2.2], [3.3, -1.4]]) for (let k = 0; k < 9; k++) {
    const x = cx + R(-0.6, 0.6), z = cz + R(-0.4, 0.4), h = R(0.5, 1.2), lx = R(-0.25, 0.25), c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0, z), new THREE.Vector3(x + lx * 0.4, h * 0.6, z), new THREE.Vector3(x + lx, h, z + 0.1)]);
    const t = new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.06, 7), tube), p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), plume); p.scale.y = 1.7; p.position.set(x + lx, h + 0.08, z + 0.1); t.castShadow = true; L.getRoot().add(t, p);
  }
  shadowPlane(0.55);
}

// ===================================================================== a work lamp: one caged light on a post, on a square weight (1 tile = 8 units)
async function lamp() {
  slant(10, 1.7);
  // (in the deep's own light, as the robots are, and warm where its light falls on itself: in plain daylight colours it came out a black cut-out)
  const sun = (hex, k, p, sh) => { const l = new THREE.DirectionalLight(hex, k); l.position.set(...p); if (sh) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; const c = l.shadow.camera; c.left = c.bottom = -7; c.right = c.top = 7; } L.getScene().add(l); };
  sun('#e2f1ef', 2.6, [-6, 15, 3], true); sun('#35b9c8', 1.8, [10, 4, 6]); sun('#8fe0e8', 1.2, [2, 6, -12]); L.getScene().add(new THREE.HemisphereLight('#8fc0c8', '#2a3a3c', 1.1));
  const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js'), { M } = L, v2 = (P) => P.map(([r, h]) => new THREE.Vector2(r, h));
  // (old paint: stained, rust at the edges and in the scrapes, silt settled on what faces up)
  const worn = (hex, metal, rust, silt) => { const t = L.canvasTex(256, (g, n) => {
    g.fillStyle = hex; g.fillRect(0, 0, n, n); L.blotches(g, n, 34, 14, 60, 0.22); L.blotches(g, n, 12, 10, 44, silt, '196,200,178');
    for (let k = 0; k < 90; k++) { const e = L.R(0, n), q = Math.abs(L.R(-6, 6)), [x, y] = [[e, q], [e, n - q], [q, e], [n - q, e]][k % 4], w = L.R(2, 12), u = L.R(1, 2.6); g.fillStyle = k % 3 ? `rgba(112,54,22,${L.R(0.3, 0.75) * rust})` : `rgba(190,202,202,${L.R(0.2, 0.5)})`; g.beginPath(); g.ellipse(x, y, k % 4 < 2 ? w : u, k % 4 < 2 ? u : w, 0, 0, 7); g.fill(); }
    L.blotches(g, n, 7, 8, 24, 0.55 * rust, '120,58,24'); L.speckle(g, n, 1600, 0.2); }); return new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.6, metalness: metal }); };
  const steel = worn('#7b878d', 0.35, 0.8, 0.5), dark = worn('#4d585e', 0.35, 1, 0.4), org = worn('#ea7f18', 0.1, 1, 0.12), pale = M.plain('#c9d0cf', 0.4, 0.6), iron = M.plain('#2b3236', 0.5, 0.5);
  const slab = (w, h, d, mat, x, y, z, r = 0.08, o = {}) => L.mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat, x, y + h / 2, z, { dirt: 0.5, ...o });
  const turned = (P, mat, y, o = {}) => L.mesh(new THREE.LatheGeometry(v2(P), 56), mat, 0, y, 0, { dirt: 0, ...o });
  // the weight: a thick steel slab, a lighter plate bolted down on it with an orange edge
  slab(2.7, 0.62, 2.7, dark, 0, 0, 0, 0.15); slab(2.14, 0.14, 2.14, org, 0, 0.56, 0, 0.05); slab(1.92, 0.16, 1.92, steel, 0, 0.6, 0, 0.05);
  for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) L.cyl(0.13, 0.12, pale, x, 0.75, z, { seg: 6, dirt: 0 });
  // the post in its foot, a switch box strapped to it, and the cable from that up to the head
  const Y = 4.25, G = Y + 0.72;                               // where the head begins, and its glass
  turned([[0.58, 0], [0.58, 0.14], [0.4, 0.4], [0.3, 0.4]], dark, 0.75); L.cyl(0.27, Y - 0.7, org, 0, 0.8, 0, { dirt: 0.4 });
  slab(0.62, 0.95, 0.5, dark, 0.3, 1.75, 0.3, 0.08); slab(0.34, 0.3, 0.06, pale, 0.3, 2.2, 0.55, 0.02);
  L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.42, 2.65, 0.25], [0.5, 3.1, 0.2], [0.36, 3.6, 0.12], [0.42, Y + 0.2, 0.05]].map((p) => new THREE.Vector3(...p))), 24, 0.06, 8), iron, 0, 0, 0, { dirt: 0 });
  // the head's socket: a steel bowl with a turned lip that the jar sits down in
  turned([[0.27, 0], [0.5, 0], [0.54, 0.08], [1.1, 0.4], [1.2, 0.5], [1.2, 0.74], [1.14, 0.8], [1.0, 0.8], [0.9, 0.7], [0, 0.7]], dark, Y, { cast: false }); L.hoop(1.2, 0.05, org, 0, Y + 0.62, 0, { cast: false });
  // the light: a stout glass jar with a round top, pale where it faces us and amber toward its edge
  const jar = new THREE.MeshStandardMaterial({ color: '#201408', emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.25 }); jar.userData.glow = '#ffae58';
  jar.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float f = clamp(normal.z, 0.0, 1.0); totalEmissiveRadiance = mix(vec3(0.75, 0.2, 0.025), mix(vec3(1.5, 0.66, 0.15), vec3(2.3, 1.55, 0.66), smoothstep(0.6, 0.99, f)), smoothstep(0.05, 0.72, f));'); };
  const r = 0.94, h = 1.05, d = 0.86, P = [[r, 0], [r, h]]; for (let k = 1; k <= 16; k++) { const a = (k / 16) * Math.PI / 2; P.push([r * Math.cos(a) + 1e-4, h + d * Math.sin(a)]); } turned(P, jar, G, { cast: false });
  // its cage, close about it: three hoops of bar over the top, one ring round the middle, and the boss they meet in
  // (where a bar goes over the far side it lies on the glass, or its hump stands up behind the jar like an ear)
  const q = r + 0.06, near = (x, y, z) => mix(0.93, 1, sm(-0.1, 0.5, (y * 0.84 + z * 0.54) / Math.hypot(x, y, z))); for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3 + Math.PI / 6 + 0.26, c = Math.cos(a), t0 = Math.sin(a), B = []; for (let i = 0; i < 5; i++) B.push([c * q, h * i / 5, t0 * q]);
    for (let i = 0; i <= 20; i++) { const t = i / 20 * Math.PI, X = c * Math.cos(t), U = Math.sin(t), Z = t0 * Math.cos(t), n = near(X, U, Z); B.push([X * q * n, h + (d + 0.06) * U * n, Z * q * n]); } for (let i = 4; i >= 0; i--) B.push([-c * q * 0.93, h * i / 5, -t0 * q * 0.93]);
    L.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(B.map((p) => new THREE.Vector3(...p))), 110, 0.065, 8), iron, 0, G, 0, { dirt: 0, cast: false });
  }
  L.hoop(q, 0.07, iron, 0, G + 0.62, 0, { cast: false }); turned([[0.3, 0], [0.3, 0.1], [0.18, 0.2], [0, 0.2]], dark, G + h + d + 0.03, { cast: false });
  for (const [x, y, z, k, e] of [[0, Y - 0.6, 1.5, 6, 6], [1.5, 2.3, 1.8, 4, 5], [-1.5, 2.3, 1.8, 4, 5]]) { const p = new THREE.PointLight('#ffb860', k, e, 2); p.position.set(x, y, z); L.getScene().add(p); }
  // the dark where it meets the ground, all round it (post/ocean/deep_post.py lays the light's own haze about its head)
  const am = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: L.canvasTex(128, (g, n) => { g.filter = 'blur(9px)'; g.fillStyle = 'rgba(0,0,0,0.85)'; g.fillRect(n * 0.2, n * 0.2, n * 0.6, n * 0.6); }), transparent: true, depthWrite: false })); am.rotation.x = -Math.PI / 2; am.position.set(0.08, 0.01, 0.04); L.getRoot().add(am); shadowPlane(0.4);
}

// ===================================================================== what stands in a dry cave: stalagmites and fallen stone (1 tile = 10 units)
async function drip() {
  slant(14, 1.8);
  const lump = await lumps(), { rnd } = L, R = (a, b) => a + (b - a) * rnd(), mat = new THREE.MeshStandardMaterial({ map: await rockTex('seafloor/ground.webp', 0.9, 1.2, 0.3), roughness: 0.8, metalness: 0, vertexColors: true });
  const spike = (x, z, h, r, sd) => {
    const nu = 90, nv = 150, P3 = [], C3 = [], U3 = [], idx = [], lx = R(-0.07, 0.07), lz = R(-0.05, 0.05);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * Math.PI * 2, v = j / nv, y = v * h, ca = Math.cos(a), sa = Math.sin(a), n3 = (f, g, am) => (vn(ca * f + 20, y * g + 20, sa * f + 20 + sd, 1e6) * 2 - 1) * am;
      const run = 1 - Math.abs(n3(2.6, 0.35, 1)), ring = vn(3, y * 2.1 + 0.5 * n3(1.5, 0.5, 1), sd, 1e6);         // (the runs down its sides, and the bands where it grew in fits)
      let q = r * (0.86 * (1 - v) ** 0.62 + 0.14 * (1 - v)) * (0.8 + 0.34 * run + 0.24 * ring) + r * 0.9 * Math.exp(-v * 14) * (0.6 + 0.5 * vn(ca * 2 + 9, sa * 2 + 9, sd, 1e6)) + n3(6, 3, 0.05);
      P3.push(x + ca * q + lx * y, y - 0.05, z + sa * q + lz * y); U3.push(a * 0.25, y * 0.12 + sd);
      const k = (0.5 + 0.5 * run) * (0.55 + 0.5 * sm(0, 0.35, v)) * (0.8 + 0.35 * ring), st = vn(ca * 1.6 + 9, y * 0.4, sa * 1.6 + sd, 1e6); C3.push(k, k * (0.95 - 0.10 * st), k * (0.86 - 0.24 * st));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U3, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C3, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; L.getRoot().add(m);
  };
  const n = [7, 4, 9][V - 1] || 5, tone = (c, q, v) => { const f = fb(1e6, v.x * 2 + 40, v.z * 2 + v.y + 40, 5, 1, 3); c.setRGB(1, 0.94, 0.84).multiplyScalar(0.62 + 0.5 * f + 0.2 * Math.max(0, q.y)); };
  for (let k = 0; k < n; k++) { const a = R(0, 6.28), d = k ? R(1.1, 3.9) : 0; spike(Math.cos(a) * d * 1.15, Math.sin(a) * d * 0.75, k ? R(1.6, 4.4) : R(5.6, 7.2), k ? R(0.32, 0.62) : R(0.75, 0.95), k + V * 10); }
  for (let k = 0; k < 16; k++) { const a = R(0, 6.28), d = R(0.9, 4.6), r = R(0.18, 0.85); lump(r, Math.cos(a) * d * 1.15, r * 0.2, Math.sin(a) * d * 0.75, mat, { d: 9, sy: 0.7, k: 0.7, tone }); }
  shadowPlane(0.42);
}

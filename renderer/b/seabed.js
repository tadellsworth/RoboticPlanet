// What grows and lies on the sea floor of the Grey Sound (art/biomes/seafloor; tools/render_seabed.sh, install_seabed.py).
// Framed like the deposits (b/deposits.js): from straight above but for 20 degrees, light from the top-left, on a
// transparent shadow catcher, in plain daylight: the game's own sea light darkens them (js/ocean-bed-ui.js).
//   ?c=plant&v=1..6   1 tube worms, 2 sponges, 3 sea fans, 4 anemones, 5 sea pens, 6 a clump of dead coral; a frame of 9
//                     units is one plant's picture (256 px after post/resource_post.py)
//   ?c=bits           the scattered bits: stones, shells, stars, urchins, worm casts, eelgrass…, 8 x 4 of them in cells of
//                     half a tile (512 x 256 px after post/ocean/seabed_bits.py)
// The glow pass (the anemones' tips, the sea pens, a breath of it in the tube worms' plumes) becomes a -glow picture. It is
// kept cool, blue-green: gold is the kelp's glow, orange the Ore's and violet the Crystal's.
const Q = new URLSearchParams(location.search);
const BITS = Q.get('c') === 'bits', DEEP = Q.get('light') === 'deep'; // (&light=deep: a plant as it must look in the dark down there; the bits have a harder light of their own, or they'd be flat in the ground's)
export const config = { pad: false, lights: !(BITS || DEEP), size: BITS ? 1024 : 512 };

export default async function (L) {
  const { THREE, mesh, rnd } = L;
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const C = Q.get('c') || 'plant', V = +(Q.get('v') || 1), PI = Math.PI;
  const R = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z), col = (h) => new THREE.Color(h);
  const hsh = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - xi), v = s(y - yi), w = s(z - zi), m = (a, b, t) => a + (b - a) * t;
    const c = (a, b, d) => hsh(xi + a, yi + b, zi + d);
    return m(m(m(c(0, 0, 0), c(1, 0, 0), u), m(c(0, 1, 0), c(1, 1, 0), u), v), m(m(c(0, 0, 1), c(1, 0, 1), u), m(c(0, 1, 1), c(1, 1, 1), u), v), w);
  };

  const sun = (hex, k, p, sh) => { const s = new THREE.DirectionalLight(hex, k); s.position.set(...p); if (sh) { s.castShadow = true; s.shadow.mapSize.set(4096, 4096); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 4; } L.getScene().add(s); };
  if (DEEP) { sun('#d6f0ec', 1.45, [-9, 14, 3], true); sun('#2fb4c4', 1.3, [11, 3.4, 5]); sun('#59cbd8', 0.7, [2, 5, -12]); L.getScene().add(new THREE.HemisphereLight('#76aeb8', '#12262a', 0.4)); }
  if (BITS) { sun('#fff6ea', 4.6, [-11, 9, -1], true); L.getScene().add(new THREE.HemisphereLight('#cfdadc', '#3a3c3a', 0.7)); }

  // ---- materials ----
  const grit = L.canvasTex(256, (g, n) => { g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, n, n); L.blotches(g, n, 70, 5, 34, 0.2); L.blotches(g, n, 40, 4, 26, 0.18, '255,255,255'); L.speckle(g, n, 9000, 0.34); });
  const M = {};
  const mat = (hex, o = {}) => {
    const k = hex + JSON.stringify(o); if (M[k]) return M[k];
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: o.rough ?? 0.75, metalness: 0, side: o.two ? THREE.DoubleSide : THREE.FrontSide, flatShading: !!o.flat, vertexColors: true });
    if (o.grit) { m.map = grit; m.bumpMap = grit; m.bumpScale = o.grit; }
    if (o.glow) { m.emissive = col(o.lit || hex); m.emissiveIntensity = o.k ?? 0.2; if (DEEP) { m.emissive = col(o.glow); m.emissiveIntensity = o.deep ?? 0.5; } m.userData.glow = o.glow; }
    m.envMapIntensity = (o.env ?? 0.5) * (DEEP ? 0.35 : 1); return (M[k] = m);
  };
  // colour a geometry by a function of its point (white otherwise)
  function tint(g, f) {
    const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.set(1, 1, 1); if (f) f(c, p.getX(i), p.getY(i), p.getZ(i), i); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }
  const put = (g, m, x = 0, y = 0, z = 0, o = {}) => { if (!g.attributes.color) tint(g); return mesh(g, m, x, y, z, { dirt: 0, ...o }); };
  // a round stem along points, its width given by a function of how far along it is; shade: its colour likewise
  function stem(pts, rad, m, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts), seg = o.seg ?? Math.max(6, pts.length * 4), rn = o.radial ?? 8, g = new THREE.TubeGeometry(c, seg, 1, rn, false);
    const p = g.attributes.position, cl = new Float32Array(p.count * 3), q = v3(0, 0, 0), t3 = new THREE.Color();
    for (let i = 0; i <= seg; i++) { const t = i / seg; c.getPointAt(t, q); const r = rad(t); for (let j = 0; j <= rn; j++) { const k = i * (rn + 1) + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * r, q.y + (p.getY(k) - q.y) * r, q.z + (p.getZ(k) - q.z) * r); t3.set(1, 1, 1); if (o.shade) o.shade(t3, t, j / rn); cl[k * 3] = t3.r; cl[k * 3 + 1] = t3.g; cl[k * 3 + 2] = t3.b; } }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const ms = put(g, m, 0, 0, 0, { cast: o.cast ?? true });
    if (o.cap) { const e = c.getPointAt(1), s = new THREE.SphereGeometry(rad(1) * o.cap, 10, 8); put(tint(s, o.shade && ((k) => o.shade(k, 1, 0))), o.capM || m, e.x, e.y, e.z); }
    return ms;
  }
  // a lumpy stone: an icosphere pushed about, squashed, set a little into the silt
  function stone(r, x, z, hex, o = {}) {
    let g = new THREE.IcosahedronGeometry(r, o.d ?? 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
    const p = g.attributes.position, d = v3(0, 0, 0), s = R(0, 99), sx = R(0.8, 1.25);
    const cuts = Array.from({ length: 4 }, () => [v3(R(-1, 1), R(0, 1), R(-1, 1)).normalize(), R(0.7, 0.9)]);
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let k = 0.86 + 0.3 * vn(d.x * 1.5 + s, d.y * 1.5, d.z * 1.5); for (const [f, h] of cuts) { const t = d.dot(f) * k; if (t > h) k *= 1 - 0.6 * (t - h); } p.setXYZ(i, d.x * r * k * sx, d.y * r * k * (o.flat ?? 0.62), d.z * r * k / sx); }
    const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 0.4 / r + s; uv[i * 2 + 1] = p.getZ(i) * 0.4 / r + p.getY(i) * 0.2; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
    const silt = col('#8b918a'), nr = g.attributes.normal;
    tint(g, (c, a, b, e, i) => { c.setScalar(0.62 + 0.38 * Math.min(1, Math.max(0, (b / r + 0.3) * 1.6))); const t = Math.max(0, nr.getY(i) - 0.55) * 1.6 * vn(a * 2.4 / r + s, 3, e * 2.4 / r) * (o.silt ?? 0.8); c.lerp(silt.clone().multiplyScalar(1.7), Math.min(0.55, t)); });
    return put(g, mat(hex, { grit: 2.2, rough: 0.8 }), x, -r * 0.16 + (o.y || 0), z, { ry: R(0, 6) });
  }
  // a low mound of silt, in the ground's own colour, fading out at its foot
  function mound(x, z, rx, rz, h, hex = '#757a73', o = {}) {
    const g = new THREE.CircleGeometry(1, 40, 0); const G = new THREE.RingGeometry(0.0001, 1, 40, 12); G.rotateX(-PI / 2); g.dispose();
    const p = G.attributes.position, s = R(0, 50);
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), d = Math.hypot(a, b), w = 1 + 0.25 * (vn(a * 2 + s, b * 2, 1) - 0.5); p.setXYZ(i, a * rx * w, h * (Math.cos(Math.min(1, d) * PI) * 0.5 + 0.5) * (0.8 + 0.5 * vn(a * 3 + s, 4, b * 3)) - (o.hole && d < o.hole ? h * 1.4 * (1 - d / o.hole) : 0) + 0.012, b * rz * w); }
    G.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 1, transparent: true, map: grit, bumpMap: grit, bumpScale: 1.5, alphaMap: fade(), depthWrite: false }); m.envMapIntensity = 0.35;
    const uv = G.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / rx * 0.48 + 0.5, p.getZ(i) / rz * 0.48 + 0.5);
    const ms = new THREE.Mesh(G, m); ms.position.set(x, 0, z); ms.receiveShadow = true; ms.renderOrder = 1; ms.visible = !DEEP; L.getRoot().add(ms); return ms; // (in the deep no more light on it than on the silt round it)
  }
  let _f; const fade = () => _f || (_f = L.canvasTex(128, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, '#fff'); r.addColorStop(0.55, '#ddd'); r.addColorStop(0.96, '#000'); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = r; g.fillRect(0, 0, n, n); }, false));

  // ---- the living things (s: size) ----
  // Tube worms: a clump of pale tubes, leaning back and apart, each with its red plume out.
  function tubeWorms(x, z, n, spread, hMax, s = 1) {
    const shell = mat('#d9d2bd', { rough: 0.7, grit: 0.8 }), plume = mat('#b8323c', { rough: 0.55, glow: '#ff7a86', lit: '#5c1016', k: 0.35, deep: 0.16 }), plume2 = mat('#8e2230', { rough: 0.55 });
    const spots = Array.from({ length: n }, (_, k) => { const a = k * 2.4, q = Math.sqrt((k + 0.4) / n); return [x + Math.cos(a) * q * spread + R(-0.1, 0.1) * s, z + Math.sin(a) * q * spread * 0.8 + R(-0.1, 0.1) * s, q, a]; }).sort((a, b) => a[1] - b[1]);
    for (const [px, pz, q, a] of spots) {
      const h = hMax * R(0.62, 1) * (1.05 - 0.35 * q), r = R(0.13, 0.19) * s, lx = Math.cos(a) * q * 0.42 + R(-0.12, 0.12), lz = -0.62 + Math.sin(a) * q * 0.35 + R(-0.1, 0.1), bend = R(-0.18, 0.18) * s;
      const pts = [v3(px, -0.1, pz), v3(px + lx * h * 0.28 + bend, h * 0.35, pz + lz * h * 0.22), v3(px + lx * h * 0.68 - bend, h * 0.7, pz + lz * h * 0.6), v3(px + lx * h, h, pz + lz * h)];
      const rings = R(9, 13), f = R(0, 6);
      stem(pts, (t) => r * (0.8 + 0.3 * t + 0.07 * Math.sin(t * rings * 6.28 + f)), shell, { seg: 34, radial: 9, shade: (c, t) => c.multiplyScalar((0.5 + 0.5 * Math.min(1, t * 2.4)) * (0.86 + 0.14 * Math.sin(t * rings * 6.28 + f))) });
      // the plume: a soft red brush, a fan of filaments round its middle
      const e = pts[3], dir = pts[3].clone().sub(pts[2]).normalize();
      const G = L.group(e.x, e.y, e.z); G.quaternion.setFromUnitVectors(v3(0, 1, 0), dir);
      const core = new THREE.SphereGeometry(r * 1.05, 12, 10); core.scale(1, 1.9, 1); core.translate(0, r * 1.2, 0); put(tint(core, (c, X, Y) => c.multiplyScalar(0.65 + 0.35 * Math.min(1, Y / (r * 2.4)))), plume2, 0, 0, 0, { parent: G });
      for (let k = 0; k < 13; k++) { const b = k / 13 * 2 * PI, g = new THREE.ConeGeometry(r * 0.42, r * R(2.9, 3.7), 5); g.translate(0, r * 1.6, 0); g.rotateX(0.55); g.rotateY(b); g.translate(Math.sin(b) * r * 0.5, 0, Math.cos(b) * r * 0.5); put(tint(g, (c, X, Y) => c.multiplyScalar(0.55 + 0.55 * Math.min(1.1, Y / (r * 2.6)))), plume, 0, 0, 0, { parent: G }); }
    }
  }
  // Sponges: open vases and barrels, ribbed, dark inside.
  function sponge(x, z, r, h, hex, o = {}) {
    const lean = o.lean ?? 0.25, side = o.side ?? 0, prof = [], n = 18;
    for (let k = 0; k <= n; k++) { const t = k / n; prof.push(new THREE.Vector2(r * (0.62 + 0.42 * Math.sin(Math.min(1, t * 1.15) * PI * 0.55) - 0.08 * t), h * t)); }
    const lip = prof[n]; for (let k = 1; k <= 6; k++) prof.push(new THREE.Vector2(lip.x - r * 0.055 * k - (k > 3 ? r * 0.02 * (k - 3) : 0), h * (1 + 0.035 * Math.sin(k / 6 * PI)) - (k > 3 ? h * 0.16 * (k - 3) : 0)));
    prof.push(new THREE.Vector2(0.02, h * 0.35));
    let g = new THREE.LatheGeometry(prof, 56); const p = g.attributes.position, s = R(0, 40), ribs = o.ribs ?? 13;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.055 * Math.sin(a * ribs + 1.2 * Math.sin(y * 2 + s)) + 0.16 * (vn(Math.cos(a) * 1.6 + s, y * 0.9, Math.sin(a) * 1.6) - 0.5); p.setXYZ(i, p.getX(i) * k, y * (1 + 0.10 * (vn(Math.cos(a) + s, 7, Math.sin(a)) - 0.5)), p.getZ(i) * k); }
    g.computeVertexNormals();
    const inner = (n + 5) / (prof.length - 1), P = prof.length;
    tint(g, (c, X, Y, Z, i) => { const row = i % P, a = Math.atan2(Z, X); if (row > n + 4) c.multiplyScalar(row > n + 5 ? 0.10 : 0.28); else c.multiplyScalar((0.42 + 0.58 * Math.min(1, Y / h * 1.5)) * (0.86 + 0.18 * Math.sin(a * ribs + 1.2 * Math.sin(Y * 2 + s))) * (row > n ? 1.16 : 1)); }); void inner;
    put(g, mat(hex, { grit: 2.4, rough: 0.92, two: true }), x, -0.12, z, { rx: -lean, rz: side });
  }
  // A sea fan: a flat branching tree, leaning back so its face is to the camera.
  function seaFan(x, z, size, hex, o = {}) {
    const lean = o.lean ?? 0.95, turn = o.turn ?? 0, m = mat(hex, { rough: 0.8 }), up = v3(Math.sin(turn) * 0.35, Math.cos(lean), -Math.sin(lean)).normalize(), rt = v3(Math.cos(turn), 0, Math.sin(turn) * 0.4).normalize();
    const at = (a, b) => v3(x, 0, z).addScaledVector(rt, a).addScaledVector(up, b).add(v3(0, 0.06 * Math.sin(a * 2.4) + 0.04, 0));
    const tips = [];
    const grow = (a, b, ang, len, r, d) => {
      const a1 = a + Math.sin(ang) * len, b1 = b + Math.cos(ang) * len, mid = ang + R(-0.16, 0.16);
      stem([at(a, b), at((a + a1) / 2 + Math.sin(mid) * 0.02, (b + b1) / 2 + R(-0.02, 0.02)), at(a1, b1)], (t) => r * (1 - 0.3 * t), m, { seg: 5, radial: 5, shade: (c) => c.multiplyScalar(0.62 + 0.10 * d) });
      if (d >= 5 || b1 < 0.05) { tips.push(at(a1, b1)); return; }
      const w = 0.40 - d * 0.018;
      grow(a1, b1, ang * 0.93 + w * R(0.7, 1.15), len * R(0.76, 0.9), r * 0.74, d + 1);
      grow(a1, b1, ang * 0.93 - w * R(0.7, 1.15), len * R(0.76, 0.9), r * 0.74, d + 1);
      if (d > 1 && rnd() < 0.5) grow(a1, b1, ang + R(-0.12, 0.12), len * R(0.6, 0.8), r * 0.62, d + 2);
    };
    grow(0, 0, 0, size * 0.20, size * 0.036, 0); grow(0.03, 0.04, 0.85, size * 0.17, size * 0.026, 1); grow(-0.03, 0.04, -0.85, size * 0.17, size * 0.026, 1);
    const pol = mat(o.tip || '#e9d8d2', { rough: 0.6 }); for (const t of tips) { const g = new THREE.SphereGeometry(size * 0.013, 6, 5); put(g, pol, t.x, t.y, t.z); }
  }
  // An anemone: a short column, a mouth, and rings of curling arms with pale, faintly lit tips.
  function anemone(x, z, r, hex, tip, o = {}) {
    const body = mat(hex, { rough: 0.5 }), arm = mat(o.arm || hex, { rough: 0.42, env: 0.8 }), lit = mat(tip, { rough: 0.35, glow: o.glow || '#59e6d2', lit: '#0f6a60', k: 0.55, deep: 1.1 }), h = r * 0.75;
    const g = new THREE.CylinderGeometry(r * 0.62, r * 0.72, h, 28, 4); g.translate(0, h / 2, 0); put(tint(g, (c, X, Y, Z) => c.multiplyScalar((0.4 + 0.5 * Y / h) * (0.9 + 0.14 * Math.sin(Math.atan2(Z, X) * 14)))), body, x, 0, z);
    const d = new THREE.SphereGeometry(r * 0.66, 28, 10, 0, 2 * PI, 0, PI / 2); d.scale(1, 0.3, 1); put(tint(d, (c, X, Y, Z) => { const q = Math.hypot(X, Z) / (r * 0.66); c.multiplyScalar(q < 0.2 ? 0.25 : 0.7 + 0.2 * Math.sin(Math.atan2(Z, X) * 18)); }), body, x, h, z);
    for (const [n, q, len, up] of [[20, 0.56, 1.12, 0.35], [16, 0.42, 1.0, 0.85], [10, 0.27, 0.78, 1.35]]) for (let k = 0; k < n; k++) {
      const a = (k + R(-0.25, 0.25) + (q < 0.5 ? 0.5 : 0)) / n * 2 * PI, l = r * len * R(0.8, 1.15), cx = Math.cos(a), cz = Math.sin(a), sw = R(-0.5, 0.5) + (o.sway || 0), y0 = h + r * 0.06, o0 = v3(x + cx * r * q, y0, z + cz * r * q);
      const pt = (t) => v3(o0.x + cx * l * t * (1.0 - 0.18 * t) - cz * sw * l * t * t * 0.6, o0.y + l * (up * t * (1.35 - t) - 0.16 * t * t), o0.z + cz * l * t * (1.0 - 0.18 * t) + cx * sw * l * t * t * 0.6);
      stem([pt(0), pt(0.33), pt(0.67), pt(1)], (t) => r * 0.075 * (1 - 0.45 * t), arm, { seg: 8, radial: 6, shade: (c, t) => c.multiplyScalar(0.55 + 0.55 * t), cap: 1.7, capM: lit });
    }
  }
  // A sea pen: a quill with two rows of soft leaves, lit from within.
  function seaPen(x, z, h, dx, o = {}) {
    const back = o.back ?? 0.85, pts = [v3(x, -0.1, z), v3(x + dx * 0.12, h * 0.34, z - h * back * 0.16), v3(x + dx * 0.5, h * 0.66, z - h * back * 0.52), v3(x + dx, h * 0.86, z - h * back * 0.98)];
    const c = new THREE.CatmullRomCurve3(pts), hot = mat(o.hex || '#86a9a4', { rough: 0.5, two: true, glow: '#1c7f8c', lit: '#0f5f66', k: 0.3, deep: 0.22 });
    stem(pts, (t) => h * (0.052 - 0.032 * t), mat('#d7cdb4', { rough: 0.6 }), { seg: 20, shade: (k, t) => k.multiplyScalar(0.45 + 0.6 * t) });
    const n = 15, wide = v3(1, 0, 0);
    for (let k = 0; k < n; k++) { const t = 0.27 + 0.72 * k / (n - 1), p = c.getPointAt(t), d = c.getTangentAt(t), w = h * 0.215 * Math.sin(PI * Math.min(1, (0.14 + 0.86 * (1 - (t - 0.27) / 0.73)))) ** 0.75;
      for (const sd of [-1, 1]) { const o1 = wide.clone().addScaledVector(d, -wide.dot(d)).normalize().multiplyScalar(sd), tipP = p.clone().addScaledVector(o1, w).addScaledVector(d, w * 0.62).add(v3(0, w * 0.16, 0));
        const midP = p.clone().lerp(tipP, 0.5).add(v3(0, w * 0.10, 0)).addScaledVector(d, -w * 0.05);
        stem([p, midP, tipP], (u) => h * 0.026 * Math.sin(PI * (0.22 + 0.7 * u)), hot, { seg: 7, radial: 6, shade: (k2, u) => k2.multiplyScalar(0.62 + 0.45 * u) }); } }
  }
  // Dead coral: bare white branches, broken off short, grey silt in their forks.
  function coral(x, z, s, o = {}) {
    const m = mat('#d8d4c6', { grit: 1.6, rough: 0.85 });
    const grow = (p, d, len, r, n) => {
      const e = p.clone().addScaledVector(d, len), mid = p.clone().lerp(e, 0.5).add(v3(R(-0.07, 0.07) * s, R(-0.03, 0.06) * s, R(-0.07, 0.07) * s)), low = Math.min(1, 0.42 + 0.3 * n);
      stem([p, mid, e], (t) => r * (1 - 0.22 * t) * (1 + 0.06 * Math.sin(t * 20)), m, { seg: 9, radial: 9, cap: 1.0, shade: (c, t) => { c.multiplyScalar(low + 0.12 * t); if (n < 2) c.lerp(col('#7d8f7c'), 0.22); } });
      if (n >= 3 || (n === 2 && rnd() < 0.25)) return;
      const kids = n === 0 ? 3 : 2; const f = R(0, 6);
      for (let k = 0; k < kids; k++) { const a = f + k / kids * 2 * PI + R(-0.3, 0.3), q = v3(Math.cos(a), R(0.55, 1.0), Math.sin(a) * 0.9 - 0.25).normalize(); grow(e, d.clone().multiplyScalar(0.55).add(q.multiplyScalar(0.8)).normalize(), len * R(0.72, 0.95), r * 0.76, n + 1); }
    };
    for (let k = 0; k < (o.n ?? 5); k++) { const a = k / (o.n ?? 5) * 2 * PI + 0.4; grow(v3(x + Math.cos(a) * 0.35 * s, -0.05, z + Math.sin(a) * 0.3 * s), v3(Math.cos(a) * 0.75, R(0.6, 0.95), Math.sin(a) * 0.7 - 0.3).normalize(), R(0.62, 0.85) * s, 0.17 * s, 0); }
  }
  function stick(x, z, len, a, r) { stem([v3(x, r * 0.6, z), v3(x + Math.cos(a) * len * 0.5, r * 0.8, z + Math.sin(a) * len * 0.5 + 0.05), v3(x + Math.cos(a) * len, r * 0.6, z + Math.sin(a) * len)], (t) => r * (1 - 0.25 * t), mat('#cfcbbd', { grit: 1.6, rough: 0.85 }), { radial: 8, cap: 1 }); }

  // ---- the shells and the small animals ----
  function scallop(x, z, r, hex, a = 0, lean = 0.25) {
    const n = 22, m = 8, P = [], I = [], CL = [], c0 = col(hex), G = new THREE.BufferGeometry();
    for (let i = 0; i <= m; i++) for (let k = 0; k <= n; k++) { const t = i / m, q = (k / n - 0.5) * PI * 0.86, rib = Math.cos(k / n * 9 * 2 * PI), rr = r * t * (1 + 0.035 * rib * t); P.push(Math.sin(q) * rr, r * 0.30 * Math.sin(Math.min(1, t * 1.1) * PI * 0.75) * Math.cos(q * 0.95) + r * 0.028 * rib * t + r * 0.05, -Math.cos(q) * rr + r * 0.5); const c = c0.clone().multiplyScalar((0.62 + 0.4 * t) * (0.92 + 0.10 * rib) * (0.93 + 0.10 * Math.sin(t * 15))); CL.push(c.r, c.g, c.b); }
    for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const q = i * (n + 1) + k; I.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(CL, 3)); G.setIndex(I); G.computeVertexNormals();
    put(G, mat('#ffffff', { rough: 0.5, two: true }), x, 0, z, { ry: a, rx: lean });
  }
  function whelk(x, z, s, hex, a = 0) { // a spiral shell on its side
    // (each turn 1.5 times the last and lying against it, the point at the back, the mouth at the front)
    const G = L.group(x, s * 0.13, z, a), turns = 4.6, seg = 170, P = [], big = s * 0.30, at = (t) => big * 1.52 ** ((t - 1) * turns);
    for (let k = 0; k <= 110; k++) { const t = k / 110, r = at(t), q = t * turns * 2 * PI + 0.6; P.push(v3(s * 0.55 - r * 2.0, Math.sin(q) * r * 0.42, Math.cos(q) * r * 0.42)); }
    const c = new THREE.CatmullRomCurve3(P, false, 'catmullrom', 0.5), g = new THREE.TubeGeometry(c, seg, 1, 10, false), p = g.attributes.position, q = v3(0, 0, 0);
    for (let i = 0; i <= seg; i++) { const u = c.getUtoTmapping(i / seg), r = at(u) * 0.50; c.getPointAt(i / seg, q); for (let j = 0; j <= 10; j++) { const k = i * 11 + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * r * 1.25, q.y + (p.getY(k) - q.y) * r, q.z + (p.getZ(k) - q.z) * r); } }
    g.computeVertexNormals(); const c0 = col(hex), dk = col('#5a4336');
    tint(g, (k, X, Y, Z, i) => { const t = Math.floor(i / 11) / seg, j = i % 11; k.copy(c0).multiplyScalar(0.86 + 0.14 * Math.sin(t * 120)); if (j === 4 || j === 5) k.lerp(dk, 0.45); if (t > 0.985) k.multiplyScalar(0.35); });
    put(g, mat('#ffffff', { rough: 0.45 }), 0, 0, 0, { parent: G });
  }
  function star(x, z, r, hex, thick, o = {}) { // a starfish, or with thin arms a brittle star
    const m = mat(hex, { rough: 0.8, grit: thick > 0.12 ? 1.6 : 0 }), n = 5, a0 = R(0, 6);
    for (let k = 0; k < n; k++) { const a = a0 + k / n * 2 * PI, w = o.wav ?? 0.1, f = R(-1, 1), pt = (t) => v3(x + Math.cos(a + Math.sin(t * 5 + f) * w * t) * r * t, r * thick * 0.55 * (1 - t * 0.6), z + Math.sin(a + Math.sin(t * 5 + f) * w * t) * r * t); stem([pt(0), pt(0.25), pt(0.5), pt(0.75), pt(1)], (t) => r * thick * (o.taper ? 1 - 0.62 * t : 1 - 0.8 * t), m, { seg: 18, radial: 7, shade: (c, t, j) => c.multiplyScalar(0.8 + 0.2 * Math.sin(t * 60) * (o.taper ? 1 : 0.5)) }); }
    const d = new THREE.SphereGeometry(r * (o.disc ?? thick * 1.5), 16, 8); d.scale(1, 0.5, 1); put(d, m, x, r * thick * 0.5, z);
  }
  function urchin(x, z, r, hex, spine) {
    const b = new THREE.SphereGeometry(r * 0.5, 18, 12); b.scale(1, 0.75, 1); put(b, mat(hex, { rough: 0.6 }), x, r * 0.28, z);
    for (let k = 0; k < 90; k++) { const u = R(0, 1), a = R(0, 2 * PI), y = 0.05 + 0.95 * u, q = Math.sqrt(1 - y * y), d = v3(Math.cos(a) * q, y, Math.sin(a) * q), g = new THREE.ConeGeometry(r * 0.032, r * R(0.55, 0.85), 4); g.translate(0, r * 0.6, 0); const ms = put(g, mat(spine, { rough: 0.5 }), x, r * 0.2, z); ms.quaternion.setFromUnitVectors(v3(0, 1, 0), d); }
  }
  function wormCast(x, z, s) { const P = [], m = mat('#6d726b', { grit: 1.4, rough: 1 }); for (let k = 0; k <= 60; k++) { const t = k / 60, a = t * 19, r = s * (0.44 - 0.34 * t) * (0.9 + 0.2 * Math.sin(k * 1.7)); P.push(v3(x + Math.cos(a) * r, s * (0.07 + 0.30 * t), z + Math.sin(a) * r)); } stem(P, () => s * 0.075, m, { seg: 150, radial: 6 }); }
  function cucumber(x, z, s, hex) { const a = R(0, 6), pt = (t) => v3(x + Math.cos(a) * s * (t - 0.5) + Math.sin(a) * 0.13 * s * Math.sin(t * 5), s * 0.13, z + Math.sin(a) * s * (t - 0.5)); stem([pt(0), pt(0.25), pt(0.5), pt(0.75), pt(1)], (t) => s * 0.17 * Math.sin(PI * (0.12 + 0.76 * t)) ** 0.5 * (1 + 0.05 * Math.sin(t * 60)), mat(hex, { rough: 0.6, grit: 1 }), { seg: 60, radial: 12, shade: (c, t, j) => c.multiplyScalar(0.8 + 0.25 * Math.sin(j * 30 + t * 40)) }); }
  function eelgrass(x, z, n, h) { for (let k = 0; k < n; k++) { const a = R(-0.9, 0.9), l = h * R(0.65, 1), x0 = x + R(-0.16, 0.16), z0 = z + R(-0.10, 0.10); stem([v3(x0, 0, z0), v3(x0 + a * l * 0.2, l * 0.42, z0 - l * 0.24), v3(x0 + a * l * 0.62, l * 0.62, z0 - l * 0.62), v3(x0 + a * l * 1.0 + 0.1, l * 0.6, z0 - l * 0.98)], (t) => h * 0.032 * (1 - 0.75 * t), mat(pick(['#4f8e70', '#3f7a62', '#76ab84']), { rough: 0.55, two: true }), { seg: 12, radial: 5, shade: (c, t) => c.multiplyScalar(0.5 + 0.6 * t) }); } }

  let cam, W = 9;
  if (C === 'plant') {
    L.seed(9100 + V * 17);
    if (V === 1) { mound(0, 0.75, 3.0, 2.1, 0.32); tubeWorms(0, 0.95, 21, 1.55, 3.7); stone(0.42, 1.9, 1.75, '#98a19d'); stone(0.24, -1.9, 1.9, '#98a19d'); stone(0.16, 1.35, 2.35, '#abb2ab'); }
    if (V === 2) { mound(0, 0.9, 3.1, 2.1, 0.25); sponge(-0.55, -0.75, 1.15, 2.7, '#b98f45', { lean: 0.34, side: 0.10 }); sponge(1.45, -0.05, 0.82, 1.9, '#a8693f', { lean: 0.3, side: -0.28 }); sponge(-1.85, 0.85, 0.66, 1.35, '#a8693f', { lean: 0.2, side: 0.34 }); sponge(0.55, 1.45, 0.72, 1.1, '#c0a05a', { lean: 0.12, side: -0.08 }); sponge(-0.6, 1.75, 0.42, 0.7, '#9a7f92', { lean: 0.1, side: 0.15, ribs: 9 }); stone(0.35, 1.9, 1.65, '#98a19d'); stone(0.2, -1.55, 2.2, '#abb2ab'); }
    if (V === 3) { mound(0.1, 1.35, 2.5, 1.5, 0.25); stone(0.72, 0.15, 1.45, '#8a9390', { flat: 0.6 }); stone(0.45, -1.15, 1.75, '#98a19d'); seaFan(0.1, 1.15, 4.6, '#a85b7c', { lean: 0.92 }); seaFan(-1.2, 1.65, 2.7, '#c79a72', { lean: 1.0, turn: -0.3, tip: '#f0e2c8' }); stone(0.24, 1.3, 2.05, '#abb2ab'); }
    if (V === 4) { mound(0, 0.4, 3.2, 2.5, 0.22); anemone(-0.75, -0.55, 1.22, '#7f9c92', '#d9fff4', { arm: '#a9c8bb', sway: 0.25 }); anemone(1.45, 0.75, 0.88, '#a58a72', '#e6fff0', { arm: '#cdb79c', sway: 0.25 }); anemone(-1.35, 1.75, 0.62, '#7f9c92', '#d9fff4', { arm: '#a9c8bb', sway: 0.25 }); stone(0.4, 0.35, 1.7, '#98a19d'); stone(0.22, 1.75, -0.75, '#abb2ab'); }
    if (V === 5) { mound(0, 1.4, 2.8, 1.5, 0.22); seaPen(-0.9, 1.05, 3.4, -0.75); seaPen(0.75, 0.85, 3.9, 0.55); seaPen(-0.1, 1.75, 2.8, -0.05); seaPen(1.75, 1.75, 2.3, 0.75); seaPen(-1.85, 1.85, 2.0, -0.55); stone(0.3, 0.75, 2.25, '#98a19d'); stone(0.18, -1.05, 2.4, '#abb2ab'); }
    if (V === 6) { mound(0, 0.6, 3.1, 2.3, 0.25); coral(-0.25, 0.1, 1.55); coral(1.75, 1.35, 0.72, { n: 4 }); stick(-2.1, 1.75, 1.0, 0.35, 0.13); stick(0.35, 2.35, 0.75, -0.25, 0.10); stick(-0.85, 2.15, 0.5, 1.0, 0.09); stick(2.1, 0.2, 0.6, 0.8, 0.09); stone(0.3, -1.75, 2.45, '#98a19d'); }
  } else {
    // the bits, eight across and four down; the frame is 8 units wide, so a cell (half a tile) is one unit
    W = 8;
    const S = Math.sin(70 * PI / 180), cell = (k, f) => { L.seed(9500 + k * 13); const x = (k % 8) - 3.5, z = (Math.floor(k / 8) - 1.5) / S; f(x, z + 0.03); };
    const G1 = '#98a19d', G2 = '#abb2ab', G3 = '#7d8785', G4 = '#aca294';
    const list = [
      (x, z) => stone(0.27, x, z, G1), (x, z) => stone(0.20, x, z, G2), (x, z) => { stone(0.21, x - 0.09, z - 0.04, G3); stone(0.11, x + 0.18, z + 0.11, G2); }, (x, z) => { stone(0.14, x - 0.14, z + 0.04, G2); stone(0.17, x + 0.11, z - 0.07, G1); stone(0.07, x + 0.08, z + 0.17, G4); },
      (x, z) => { for (let k = 0; k < 9; k++) stone(R(0.03, 0.075), x + R(-0.28, 0.28), z + R(-0.2, 0.2), pick([G1, G2, G3, G4]), { d: 3 }); }, (x, z) => { for (let k = 0; k < 6; k++) stone(R(0.035, 0.1), x + R(-0.24, 0.24), z + R(-0.18, 0.18), pick([G1, G2, G4]), { d: 3 }); }, (x, z) => stone(0.24, x, z, G4, { flat: 0.4 }),
      (x, z) => { stone(0.23, x, z, G3); for (let k = 0; k < 9; k++) { const g = new THREE.ConeGeometry(R(0.018, 0.03), 0.04, 7, 1, true); put(g, mat('#cfcbbd', { rough: 0.7, two: true }), x + R(-0.12, 0.10), 0.115, z + R(-0.11, 0.05)); } },
      (x, z) => scallop(x, z, 0.27, '#d9c3b0', 0.5), (x, z) => scallop(x, z, 0.23, '#c98f7c', -0.9, 0.15), (x, z) => { scallop(x - 0.12, z, 0.17, '#cfd0c6', 2.2); scallop(x + 0.15, z + 0.06, 0.14, '#d9c3b0', 0.3); }, (x, z) => whelk(x, z, 0.46, '#c9b494', 0.6),
      (x, z) => whelk(x, z, 0.34, '#b98f78', 2.6), (x, z) => { for (let k = 0; k < 14; k++) { const g = new THREE.CircleGeometry(R(0.018, 0.045), 5); g.rotateX(-PI / 2 + R(-0.5, 0.5)); put(g, mat(pick(['#d8d4c6', '#cbb8a4', '#b9b3a6']), { two: true, rough: 0.6 }), x + R(-0.27, 0.27), 0.03, z + R(-0.19, 0.19), { ry: R(0, 6) }); } scallop(x, z, 0.09, '#d8d4c6', 1.1); }, (x, z) => { stone(0.22, x - 0.03, z, G1, { flat: 0.8 }); stone(0.09, x - 0.24, z + 0.14, G4); eelgrass(x + 0.2, z + 0.06, 5, 0.3); }, (x, z) => { stone(0.16, x - 0.12, z - 0.06, G4, { flat: 0.75 }); stone(0.15, x + 0.12, z + 0.06, G3, { flat: 0.8 }); stick(x - 0.24, z + 0.19, 0.3, 0.2, 0.025); },
      (x, z) => star(x, z, 0.34, '#8f7a63', 0.045, { wav: 0.55, taper: true, disc: 0.14 }), (x, z) => star(x, z, 0.30, '#6d5a66', 0.05, { wav: 0.7, taper: true, disc: 0.15 }), (x, z) => star(x, z, 0.26, '#b0683f', 0.24), (x, z) => star(x, z, 0.21, '#8e5f77', 0.26), (x, z) => urchin(x, z, 0.24, '#2c2430', '#4a3d52'), (x, z) => urchin(x, z, 0.19, '#7a6a58', '#b9a78c'), (x, z) => cucumber(x, z, 0.46, '#7d5a50'), (x, z) => wormCast(x, z, 0.34),
      (x, z) => { mound(x, z, 0.34, 0.27, 0.13, '#757a73', { hole: 0.3 }); const g = new THREE.CircleGeometry(0.045, 16); g.rotateX(-PI / 2); put(tint(g, (c) => c.setScalar(0.02)), mat('#222222', { rough: 1 }), x, 0.08, z, { cast: false }); }, (x, z) => { wormCast(x - 0.1, z - 0.03, 0.2); wormCast(x + 0.16, z + 0.09, 0.15); }, (x, z) => eelgrass(x, z + 0.18, 7, 0.55), (x, z) => eelgrass(x, z + 0.14, 5, 0.42), (x, z) => tubeWorms(x, z + 0.12, 6, 0.12, 0.42, 0.18), (x, z) => { sponge(x - 0.04, z + 0.02, 0.13, 0.26, '#b98f45', { lean: 0.25 }); sponge(x + 0.16, z + 0.1, 0.08, 0.15, '#a8693f', { lean: 0.2 }); }, (x, z) => anemone(x, z, 0.16, '#7f9c92', '#d9fff4', { arm: '#a9c8bb', sway: 0.3 }), (x, z) => { stick(x - 0.2, z + 0.05, 0.3, 0.4, 0.028); stick(x - 0.02, z - 0.12, 0.24, 1.2, 0.024); stick(x + 0.05, z + 0.12, 0.16, -0.5, 0.02); },
    ];
    list.forEach((f, k) => cell(k, f));
  }

  // ---- the shadow catcher and the camera ----
  const sg = new THREE.PlaneGeometry(60, 60); sg.rotateX(-PI / 2);
  const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: 0.46 })); sh.receiveShadow = true; L.getRoot().add(sh);
  const el = 70 * PI / 180; cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 400);
  cam.position.set(0, Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, C === 'plant' ? 0.5 : 0, C === 'plant' ? 0.15 : 0); cam.updateProjectionMatrix();
  L.getScene().traverse((o) => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera, k = C === 'plant' ? 8 : 5.5; c.left = c.bottom = -k; c.right = c.top = k; c.far = 90; c.updateProjectionMatrix(); } });
  L.useCamera(cam);
}

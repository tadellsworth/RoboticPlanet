// The deposits of the Grey Sound (js/ocean-bed-ui.js, seaDeposit; tools/render_seabed.sh deposits): Stone, Ore and
// Crystals, three of each, so a field of them never shows the same one side by side. The land's own scene (b/deposits.js)
// is lit by the sun, and what the sea's teal light leaves of it was a flat dark cut-out: these are made for the deep.
//   ?c=boulder|ore|crystal  &v=1..3   &light=day (plain light: what a lamp shows, and what the ground's own light darkens)
//                                     &light=deep (as it must look down there: post/ocean/sea_deposits.py lays the difference over it)
// One tile is 8.6 units, the frame is one tile across. All stays inside it: the light is added, and must not lie over a neighbour.
const Q = new URLSearchParams(location.search), C = Q.get('c') || 'boulder', V = +(Q.get('v') || 1), DEEP = Q.get('light') !== 'day';
export const config = { pad: false, lights: false, size: 768 };

export default async function (L) {
  const { THREE, rnd } = L, { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const R = (a, b) => a + (b - a) * rnd(), PI = Math.PI, col = (h) => new THREE.Color(h), v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  L.seed({ boulder: 9100, ore: 9200, crystal: 9300 }[C] + V * 17);
  // ---- the camera and the light ----
  const el = 57 * PI / 180, cam = new THREE.OrthographicCamera(-4.3, 4.3, 4.3, -4.3, 0.1, 400), up = C === 'crystal' ? 1.0 : 0.35;
  cam.position.set(0, up + Math.sin(el) * 120, Math.cos(el) * 120); cam.lookAt(0, up, 0); cam.updateProjectionMatrix(); L.useCamera(cam);
  const sc = L.getScene();
  const sun = (hex, k, p, sh) => { const s = new THREE.DirectionalLight(hex, k); s.position.set(...p); if (sh) { s.castShadow = true; s.shadow.mapSize.set(4096, 4096); const c = s.shadow.camera; c.left = c.bottom = -8; c.right = c.top = 8; c.near = 1; c.far = 80; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 5; } sc.add(s); };
  if (DEEP) { sun('#dcf3ee', 2.5, [-9, 15, 1], true); sun('#2fb4c4', 1.8, [11, 3.4, 5]); sun('#59cbd8', 1.0, [2, 5, -12]); sc.add(new THREE.HemisphereLight('#76aeb8', '#12262a', 0.62)); }
  else { sun('#fff4e4', 2.8, [-9, 15, 5], true); sc.add(new THREE.HemisphereLight('#cfdadc', '#4a4a48', 1.1)); }

  // ---- noise ----
  const hsh = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const s3 = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => s3(cl((x - a) / (b - a)));
  const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = s3(x - i), v = s3(y - j), w = s3(z - k), c = (a, b, d) => hsh(i + a, j + b, k + d); return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w); };
  const fb = (x, y, z, o = 4) => { let a = 0, m = 0.5; for (let k = 0; k < o; k++) { a += m * (vn(x, y, z) * 2 - 1); x *= 2.03; y *= 2.03; z *= 2.03; m *= 0.5; } return a; };

  // ---- a broken rock: an icosphere with flat sides cut off it, then roughened; its colour from `tone` ----
  const surf = [];
  const rockM = (rough = 0.85, metal = 0) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal }); m.envMapIntensity = DEEP ? 0.18 : 0.5; return m; };
  function rock(r, x, z, tone, o = {}) {
    let g = new THREE.IcosahedronGeometry(1, o.d ?? 42); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
    const cuts = Array.from({ length: o.cuts ?? 13 }, (_, k) => [v3(R(-1, 1), k < 2 ? R(0.5, 1) : R(-0.5, 0.9), R(-1, 1)).normalize(), R(0.6, 0.86)]);
    const p = g.attributes.position, n = v3(0, 0, 0), s = R(5, 90), k0 = o.k ?? 1, turn = R(0, 6), ct = Math.cos(turn), st = Math.sin(turn), sx = o.sx ?? R(0.9, 1.25), sy = o.sy ?? 0.8;
    const dents = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i).normalize(); let q = 1, q2 = 1;
      for (const [f, h] of cuts) { const t = n.dot(f); if (t > 0.05) { const e = h / t; if (e < q) { q2 = q; q = e; } else if (e < q2) q2 = e; } }
      const lay = fb(n.x * 0.8 + s, n.y * (o.lay ?? 5) + s, n.z * 0.8, 3), a = fb(n.x * 2.6 + s, n.y * 2.6, n.z * 2.6 + s), b = fb(n.x * 9 + s, n.y * 9, n.z * 9, 4);
      const crack = sm(0.03, 0.0, Math.abs(fb(n.x * 1.3 + s + 31, n.y * 1.3, n.z * 1.3 + 7, 4))) * (o.crack ?? 1);
      const step = Math.abs(((n.y * (o.beds ?? 3.2) + 0.25 * lay + s) % 1 + 1) % 1 - 0.5) * 2, bed = sm(0.16, 0, step) * (o.bedK ?? 1);   // (the joints between its beds)
      q *= 1 + k0 * (0.05 * lay + 0.035 * a + 0.03 * b) - 0.075 * crack - 0.035 * bed; dents[i] = cl(0.62 + (a * 0.35 + b * 1.2) - crack * 0.9 - bed * 0.45 + 0.5 * sm(0.035, 0, q2 - q), 0, 1.35);
      const X = n.x * q * r * sx, Z = n.z * q * r / sx; p.setXYZ(i, X * ct - Z * st, n.y * q * r * sy, X * st + Z * ct);
    }
    g.computeVertexNormals(); const nr = g.attributes.normal, cc = new Float32Array(p.count * 3), c = new THREE.Color(), y0 = o.y ?? -r * sy * 0.22;
    for (let i = 0; i < p.count; i++) { const Y = p.getY(i) + y0; tone(c, { x: p.getX(i) + x, y: Y, z: p.getZ(i) + z, ny: nr.getY(i), d: dents[i], s, r }); const ao = o.ao === 0 ? 1 : mix(0.32, 1, sm(-0.15, r * 0.55, Y)); cc[i * 3] = c.r * ao; cc[i * 3 + 1] = c.g * ao; cc[i * 3 + 2] = c.b * ao; }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const m = new THREE.Mesh(g, o.mat || rockM(o.rough)); m.position.set(x, y0, z); m.castShadow = m.receiveShadow = true; L.getRoot().add(m); surf.push(m); return m;
  }
  const rc = new THREE.Raycaster();
  function hit(x, z, list = surf) { L.getRoot().updateMatrixWorld(true); rc.set(v3(x, 60, z), v3(0, -1, 0)); const h = rc.intersectObjects(list, false)[0]; return h ? { p: h.point, n: h.face.normal.clone().transformDirection(h.object.matrixWorld) } : null; }
  // a bank of silt against the foot of it all, fading into the bed
  const silt = col('#7d857e');
  const settle = (c, q, k = 1) => { const t = sm(0.62, 0.95, q.ny) * sm(-0.1, 0.35, fb(q.x * 0.8 + 3, 1, q.z * 0.8 + 9)) * 0.75 * k; c.lerp(silt, t); };
  function pebbles(n, d0, d1, tone, r0 = 0.1, r1 = 0.32) { for (let k = 0; k < n; k++) { const a = R(0, 2 * PI), d = R(d0, d1), r = R(r0, r1) * (1.2 - 0.5 * (d - d0) / (d1 - d0)); rock(r, Math.cos(a) * d * 1.05, Math.sin(a) * d * 0.72 + 0.35, tone, { d: 8, cuts: 7, k: 0.8, crack: 0 }); } }

  // =================================================== Stone: pale broken limestone, a big block and two or three it lost
  if (C === 'boulder') {
    const pale = col('#c9c6b8'), warm = col('#b59f86'), cool = col('#8f9c9c'), pink = col('#a8788a');
    const tone = (c, q) => {
      const f = fb(q.x * 0.55 + q.s, q.y * 1.7, q.z * 0.55, 4), g = fb(q.x * 2.4, q.y * 2.4 + q.s, q.z * 2.4, 4);
      c.copy(pale).lerp(warm, cl(0.35 + f * 1.1) * 0.7).lerp(cool, cl(-0.05 + g * 1.0) * 0.8).multiplyScalar((0.62 + 0.46 * q.d) * (0.92 + 0.3 * g));
      const e = sm(0.12, 0.3, fb(q.x * 0.9 + 40, q.y * 0.9, q.z * 0.9 + q.s, 3)); c.lerp(pink, e * 0.42);           // (a crust of pink weed, as on any sea rock)
      settle(c, q, 0.55);
    };
    const lay = [
      [[2.35, -0.75, -0.55, 0.92], [1.5, 1.95, 0.85, 0.82], [1.05, -2.5, 1.75, 0.8], [0.62, 0.35, 2.35, 0.8]],
      [[2.0, 1.15, -0.75, 1.0], [1.75, -1.45, 0.35, 0.82], [0.95, 2.75, 1.65, 0.8], [0.72, 0.65, 2.15, 0.75], [0.55, -3.1, 2.0, 0.8]],
      [[1.8, -1.55, -1.0, 0.95], [1.75, 1.35, -0.25, 0.95], [1.3, -0.55, 1.6, 0.75], [0.7, 2.7, 1.85, 0.8], [0.6, -3.1, 1.2, 0.8]],
    ][V - 1];
    for (const [r, x, z, sy] of lay) rock(r, x, z, tone, { sy, lay: 7 });
    pebbles(13, 2.7, 3.9, tone);
    // barnacles on the tops, a few white specks that give it its size
    const bm = new THREE.MeshStandardMaterial({ color: '#e6e3d4', roughness: 0.7 }); bm.envMapIntensity = 0.3;
    for (let k = 0; k < 34; k++) { const f = lay[Math.floor(rnd() * 3)], a = R(0, 2 * PI), d = f[0] * R(0.2, 0.9), h = hit(f[1] + Math.cos(a) * d, f[2] + Math.sin(a) * d); if (!h || h.p.y < 0.3) continue; const r = R(0.05, 0.1), g = new THREE.CylinderGeometry(r * 0.5, r, r * 0.9, 7); const m = new THREE.Mesh(g, bm); m.position.copy(h.p); m.quaternion.setFromUnitVectors(v3(0, 1, 0), h.n); m.castShadow = true; L.getRoot().add(m); }
  }

  // =================================================== Ore: a dark crusted outcrop, broken open on copper-bright metal
  if (C === 'ore') {
    const dark = col('#4b3f3a'), black = col('#2a2728'), rust = col('#a5552a');
    const tone = (c, q) => { const f = fb(q.x * 0.7 + q.s, q.y, q.z * 0.7, 4), g = fb(q.x * 2.2 + 9, q.y * 2.2 + q.s, q.z * 2.2, 4); c.copy(dark).lerp(black, cl(0.4 + g)).lerp(rust, sm(0.02, 0.34, f + 0.35 * g) * 0.75).multiplyScalar(0.55 + 0.6 * q.d); settle(c, q, 0.3); };
    const lay = [
      [[2.3, -0.55, -0.55, 0.62], [1.45, 1.95, 0.7, 0.62], [1.05, -2.45, 1.65, 0.6]],
      [[1.95, 1.05, -0.8, 0.66], [1.7, -1.35, 0.35, 0.62], [0.95, 2.5, 1.6, 0.6]],
      [[1.75, -1.6, -0.85, 0.66], [1.8, 1.2, 0.1, 0.62], [1.0, -0.95, 2.0, 0.58]],
    ][V - 1];
    for (const [r, x, z, sy] of lay) rock(r, x, z, tone, { sy, rough: 0.72, crack: 1.4 });
    pebbles(12, 2.6, 3.8, tone, 0.1, 0.3);
    // the metal: angular lumps of copper-gold, half sunk in the breaks, the largest in the middle of each clump
    const metM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.5, emissive: '#e0560e', emissiveIntensity: DEEP ? 0.36 : 0.04 }); metM.envMapIntensity = DEEP ? 0.7 : 0.8;
    metM.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.r * vColor.r * 1.1;'); }; // (it shines where it is bare, not in its cracks)
    const gold = col('#f0a04c'), cop = col('#d5662a'), deepC = col('#6e2c14');
    const metal = (c, q) => { const g = fb(q.x * 2.2 + 9, q.y * 2.2 + q.s, q.z * 2.2, 4), e = fb(q.x * 0.9, q.y * 0.9 + q.s, q.z * 0.9 + 4, 3); c.copy(cop).lerp(gold, cl(0.3 + e * 1.8)).lerp(deepC, cl(0.1 - g * 1.6)).multiplyScalar(0.3 + 0.75 * q.d); };
    const rocks = surf.slice();
    const clump = (x, z, n, s) => { for (let k = 0; k < n; k++) { const a = k * 2.4 + R(-0.4, 0.4), d = k ? s * (0.5 + 0.34 * Math.sqrt(k)) * R(0.8, 1.15) : 0, h = hit(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.85, rocks); if (!h) continue; const r = s * (k ? R(0.22, 0.5) : 0.7); rock(r, h.p.x, h.p.z, metal, { d: r > 0.4 ? 30 : 16, cuts: 10, k: 0.5, crack: 0.7, bedK: 0, sy: R(0.8, 1.05), y: h.p.y - r * 0.08, mat: metM, ao: 0 }); } };
    for (const [r, x, z] of lay) { clump(x - r * 0.12, z + r * 0.32, 8, r * 0.5); clump(x + r * 0.5, z - r * 0.12, 5, r * 0.32); clump(x - r * 0.6, z - r * 0.1, 4, r * 0.28); }
    if (DEEP) for (const [r, x, z] of lay) { const pl = new THREE.PointLight('#ff7a30', r * 2.6, r * 2.6, 2); pl.position.set(x, r * 0.62 + 0.75, z + r * 0.55); sc.add(pl); }
  }

  // =================================================== Crystals: a sheaf of violet prisms, lit from inside, out of a dark foot
  if (C === 'crystal') {
    const dark = col('#3d4148'), tone = (c, q) => { const g = fb(q.x * 1.8 + 9, q.y * 1.8 + q.s, q.z * 1.8, 4); c.copy(dark).multiplyScalar(0.6 + 0.55 * q.d + 0.4 * g); settle(c, q, 0.5); };
    const lay = [[[1.75, 0, 0.6], [1.0, -1.75, 1.35], [0.95, 1.8, 1.3]], [[1.6, -0.45, 0.45], [1.15, 1.55, 0.95], [0.75, -2.15, 1.7]], [[1.5, 0.55, 0.5], [1.2, -1.35, 0.9], [0.8, 2.25, 1.55]]][V - 1];
    for (const [r, x, z] of lay) rock(r, x, z, tone, { sy: 0.5 });
    pebbles(9, 2.4, 3.6, tone, 0.1, 0.26);
    // one prism: six broad faces and six narrow edges between them (an edge catches the light, as a cut stone's does), a skew point
    const mats = ['#8560ea', '#a487ff', '#6a44d4'].map((h) => { const m = new THREE.MeshPhysicalMaterial({ color: h, roughness: 0.16, metalness: 0, flatShading: true, vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.12, emissive: '#7a3cff', emissiveIntensity: DEEP ? 0.2 : 0.05 }); m.envMapIntensity = DEEP ? 0.5 : 0.8;
      m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.r * vColor.r;'); }; return m; }); // (its own light goes with its colour: deep in the heart, faint at the foot)
    const prism = (x, z, r, len, lean, az, mi) => {
      const h = hit(x, z) || { p: v3(x, 0.1, z) }, n = 6, T = [], K = [], sk = [R(-0.3, 0.3) * r, R(-0.3, 0.3) * r], w = Array.from({ length: n }, () => R(0.84, 1.1)), tipH = r * R(1.5, 2.1);
      const ring = (y, f, c) => { const o = []; for (let k = 0; k < n; k++) for (const e of [-0.075, 0.075]) { const a = (k + 0.5 + e) / n * 2 * PI, q = r * w[k] * f; o.push([[Math.cos(a) * q, y, Math.sin(a) * q], c]); } return o; };
      const rs = [ring(-0.5, 0.9, 0.18), ring(len * 0.22, 0.96, 0.42), ring(len * 0.6, 1, 0.8), ring(len, 0.95, 1.0)], tip = [[sk[0], len + tipH, sk[1]], 1.25], N = n * 2;
      const tri = (a, b, c) => { for (const q of [a, b, c]) { T.push(...q[0]); const k = q[1], b2 = Math.min(1, 0.55 + k * 0.5); K.push(k, k * b2, Math.min(1.2, k * 1.05)); } };
      for (let j = 0; j < 3; j++) for (let k = 0; k < N; k++) { const a = rs[j][k], b = rs[j][(k + 1) % N], c = rs[j + 1][k], d = rs[j + 1][(k + 1) % N]; tri(a, c, b); tri(b, c, d); }
      for (let k = 0; k < N; k++) tri(rs[3][k], tip, rs[3][(k + 1) % N]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mats[mi]); m.position.copy(h.p).add(v3(0, -0.12, 0)); const dir = v3(Math.sin(az) * Math.sin(lean), Math.cos(lean), Math.cos(az) * Math.sin(lean)); m.quaternion.setFromUnitVectors(v3(0, 1, 0), dir.normalize()); m.rotateY(R(0, 1)); m.castShadow = m.receiveShadow = true; L.getRoot().add(m);
    };
    // each clump: the tallest in the middle, the rest fanning out and away from it, leaning back from the camera
    const sheaf = (x, z, n, r, len, sd) => { for (let k = 0; k < n; k++) { const f = k === 0 ? 0 : R(0.75, 1), a = k * 2.39996 + sd, d = k ? r * (0.95 + 0.55 * Math.sqrt(k)) : 0, front = k ? cl(Math.sin(a)) : 0; prism(x + Math.cos(a) * d, z + Math.sin(a) * d * 0.7, r * (k ? R(0.4, 0.8) : 1), len * (k ? R(0.45, 0.85) : 1) * (1 - 0.03 * k) * (1 - 0.35 * front), k ? (0.2 + 0.12 * f + 0.035 * k) * (1 - 0.65 * front) : 0.1, k ? PI / 2 - a : PI, k % 3); } };
    lay.forEach(([r, x, z], k) => sheaf(x, z - 0.1, [15, 10, 7][k], r * 0.27, r * (k ? 1.7 : 2.0), R(0, 6)));
    if (DEEP) for (const [r, x, z] of lay) { const pl = new THREE.PointLight('#8a5aff', r * 5, r * 3.6, 2); pl.position.set(x, r * 0.9, z + r * 0.9); sc.add(pl); }
  }
  const sg = new THREE.PlaneGeometry(40, 40); sg.rotateX(-PI / 2); const sh = new THREE.Mesh(sg, new THREE.ShadowMaterial({ opacity: DEEP ? 0 : 0.5 })); sh.receiveShadow = true; L.getRoot().add(sh);
}

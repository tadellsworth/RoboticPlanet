// The Deep, the heart of a Murmur nest: three looks (the Lore page's picture). Called by murmur_dark.js (c=deep),
// which lends its shapes and skin. Never seen whole: only what reaches out of the mound's throat.
// The owner picked the ring (Dec 30 2026): the Lore page's picture, and with game= the three largest nests, straight into the
// game's building view (tools/render_deep.sh).
//   ?v=mask&c=deep&game=nest | hollow | maw&tod=...   nest-3, the Hollow's deep-mound, the Horde's maw-mound
//   ?v=mask&c=deep&hero=1&tod=night&look=ring | hand | watcher
// ring: fingers curled out over the rim, all the way around. hand: one hand, risen and open. watcher: fingers parted, and a face behind.
import * as THREE from 'three';

export async function deep(L, K, T, look) {
  const { groups, group, cone, ell, frameOf, bones, polygonize, skinMat, add, sub, mix, unit, cross, clamp, lerp, sst, vn, h3, cells, lin, smin, det, GAME } = T, { sin, cos, PI, hypot, max, min, abs, atan2 } = Math;
  groups.length = 0; const sc = L.getScene(), G = L.group(0, 0, 0), nails = [], sockets = [];
  // ---- the mound: a heap of churned earth with a throat, pressed all over by hands
  const MAW = GAME === 'maw', EDGE = GAME ? 4.1 : 99;
  const TH = look === 'watcher' ? 1.5 : look === 'hand' ? 0.95 : 1.15, prints = [];
  for (let i = 0; i < 120; i++) { const a = i * 2.399, r = TH + 0.45 + 2.9 * h3(i, 1, 1) ** 0.8, s = 0.13 + 0.13 * h3(i, 2, 5) ** 2, y = a + PI + (h3(i, 4, 4) - 0.5) * 1.7; prints.push({ x: cos(a) * r, z: sin(a) * r, s, c: cos(y), q: sin(y), m: i % 2 ? 1 : -1 }); }
  const seg = (x, z, ax, az, bx, bz, r) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return hypot(x - ax - dx * t, z - az - dz * t) - r; };
  const pressed = (x, z) => { let k = 0; for (const p of prints) { const X0 = x - p.x, Z0 = z - p.z; if (X0 * X0 + Z0 * Z0 > 9 * p.s * p.s) continue; const X = (X0 * p.c + Z0 * p.q) / p.s, Z = p.m * (Z0 * p.c - X0 * p.q) / p.s; let d = hypot(X / 0.62, Z / 0.55) - 1; d *= 0.5; for (let f = 0; f < 4; f++) { const an = (f - 1.5) * 0.2; d = min(d, seg(X, Z, 0.45, (f - 1.5) * 0.28, 0.45 + 1.45 * cos(an), (f - 1.5) * 0.28 + 1.45 * sin(an), 0.11)); } d = min(d, seg(X, Z, -0.1, 0.4, 0.75, 1.15, 0.12)); k = max(k, 1 - sst(-0.06, 0.12, d)); } return k; };
  const H = (x, z) => { const r = hypot(x, z), a = atan2(z, x), w = TH * (1 + 0.1 * (vn(cos(a) * 2 + 5, 1, sin(a) * 2) - 0.5) * 2);
    const sink = GAME ? 2.2 * sst(EDGE - 1.1, EDGE + 0.7, r * (1 + 0.09 * vn(cos(a) * 3 + 9, 4, sin(a) * 3) + 0.03 * sin(a * 9))) : 0, heap = 1.35 * Math.exp(-(((r - w) / 1.55) ** 2) * (r > w ? 1 : 0)), lump = 0.34 * (vn(x * 1.3, 2, z * 1.3) - 0.5) + 0.16 * (vn(x * 3.4, 5, z * 3.4) - 0.5) + 0.1 * (vn(x * 8, 7, z * 8) - 0.5) + 0.045 * (vn(x * 19, 8, z * 19) - 0.5);
    const out = heap * (1 + 0.1 * sin(a * 3 + 1)) + lump * sst(5.6, 1.2, r) + 0.03 * (vn(x * 7, 3, z * 7) - 0.5); const cut = look === 'watcher' ? 0.62 * Math.exp(-((a / 0.5) ** 2)) * sst(4.2, 1.6, r) : 0; return r < w ? out - cut - 4.4 * (1 - r / w) ** 0.62 : out - cut - sink; };
  const nr = 620, na = 1100, V = new Float32Array((nr + 1) * na * 3), C = new Float32Array(V.length), I = [];
  for (let i = 0; i <= nr; i++) for (let j = 0; j < na; j++) { const u = i / nr, r = 0.05 + 11 * u ** 1.75, a = j / na * 2 * PI, x = cos(a) * r, z = sin(a) * r, o = (i * na + j) * 3, k = r > TH && r < 5 ? pressed(x, z) : 0, y = H(x, z);
    V[o] = x; V[o + 1] = y - 0.05 * k; V[o + 2] = z; const [e] = r < 5 ? cells(x * 4.2, y * 4.2, z * 4.2) : [0.3], c = 0.085 * lerp(0.55, 1.35, vn(x * 2.2, 9, z * 2.2)) * lerp(0.75, 1, sst(0, 0.12, e)) * lerp(1, 0.42, k) * sst(-1.2, 0.5, y + 0.45) * (GAME ? 1.7 : lerp(0.02, 1, sst(6.6, 3.0, r))), W3 = GAME ? [1.2, 0.93, 0.72] : [1.16, 0.96, 0.94]; C[o] = c * W3[0]; C[o + 1] = c * W3[1]; C[o + 2] = c * W3[2]; }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * na + j, b = i * na + (j + 1) % na; if (GAME && hypot(V[a * 3], V[a * 3 + 2]) > 2 && V[a * 3 + 1] < -0.12) continue; I.push(a, b, a + na, b, b + na, a + na); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(V, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const em = skinMat({ rough: 0.96, bump: 0.009, crease: 1, pore: 0.7, env: 0 }); em.clearcoat = 0; em.specularIntensity = 0.12; em.side = THREE.DoubleSide; const e = new THREE.Mesh(g, em); e.castShadow = e.receiveShadow = true; G.add(e);
  for (let i = 0; i < 420; i++) { // clods
    const a = i * 2.399, r = TH + 0.1 + 3.4 * h3(i, 3, 3) ** 1.2, s = 0.03 + 0.17 * h3(i, 5, 1) ** 4, x = cos(a) * r, z = sin(a) * r, q = new THREE.IcosahedronGeometry(s, s > 0.08 ? 8 : 3), p = q.attributes.position, c = new Float32Array(p.count * 3), t = (0.05 + 0.06 * h3(i, 7, 7)) * (GAME ? 1.6 : 1); if (r > EDGE - 0.5) continue;
    for (let v = 0; v < p.count; v++) { const X = p.getX(v) / s, Y = p.getY(v) / s, Z = p.getZ(v) / s, k = 0.66 + 0.4 * vn(X * 1.4 + i, Y * 1.4, Z * 1.4) + 0.22 * vn(X * 4 + i, Y * 4, Z * 4); p.setXYZ(v, X * s * k, Y * s * k * 0.8, Z * s * k); c[v * 3] = t * k * 1.15; c[v * 3 + 1] = t * k * 0.96; c[v * 3 + 2] = t * k * 0.93; }
    q.computeVertexNormals(); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(q, em); m.position.set(x, H(x, z) + s * 0.25, z); m.rotation.set(i, i * 1.7, 0); m.castShadow = m.receiveShadow = true; G.add(m);
  }
  // ---- a finger: bones between big joints, a nail at the end
  const finger = (P, r, o = {}) => { const n = P.length - 1, pr = [], R = (i) => r * lerp(1.1, o.tip ?? 0.6, i / n);
    for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1], m = mix(a, b, 0.5); pr.push(cone(a, m, R(i) * 0.86, R(i + 0.5) * 0.7), cone(m, b, R(i + 0.5) * 0.7, i === n - 1 ? R(n) * 0.5 : R(i + 1) * 0.95)); if (i) { const [f, u, s] = frameOf(sub(P[i + 1], P[i - 1])); pr.push(ell(a, f, u, s, [R(i) * 1.25, R(i) * 0.98, R(i) * 1.08])); } }
    group(1, pr, r * 0.5, P, r * 1.7); nails.push([P[n - 1], P[n], R(n), o.up]); };
  const rim = (a, r, y) => { const x = cos(a) * r, z = sin(a) * r; return [x, y ?? H(x, z), z]; };
  const over = (a, len, r, o = {}) => { // out of the throat, over the rim, and down the outside
    const t = o.twist ?? 0, w = TH, k = len, h = o.arch ?? 1, on = (b, d, up) => { const p = rim(a + t * b, w + d * k, 0); p[1] = H(p[0], p[2]) + up; return p; };
    finger([rim(a - t * 0.2, w * 0.5, -1.7), rim(a, w * 0.72, -0.1), rim(a + t * 0.1, w * 0.92, H(...((q) => [q[0], q[2]])(rim(a, w + 0.12, 0))) + 0.3 * h), on(0.35, 0.62, 0.42 * h), on(0.62, 1.2, 0.3 * h), on(0.8, 1.55, r * 0.35)], r, { up: unit([cos(a), 1.2, sin(a)]) }); };
  if (look === 'ring') for (const [a0, side, k] of MAW ? [[0.3, 1, 1.3], [1.55, -1, 1.22], [2.8, 1, 1.35], [4.05, -1, 1.25], [5.3, 1, 1.3]] : [[0.55, 1, 1.12], [2.35, -1, 1.05], [3.75, 1, 1.1], [5.35, -1, 1.18]]) for (let i = 0; i < 4; i++) over(a0 + (i - 1.5) * 0.27, k * [0.86, 1.08, 1.14, 0.92][i], GAME ? 0.15 : 0.125, { twist: (i - 1.5) * 0.12 + side * 0.1, arch: 0.95 + 0.45 * h3(i, side + 3, a0 * 7 | 0) });
  if (look === 'watcher') { // two hands holding it open, and something looking up between them
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) over(s * (0.92 + i * 0.27 + (i ? 0 : -0.22)), [0.72, 1.02, 1.16, 1.1, 0.88][i], 0.13, { twist: s * 0.1 * (i - 2), arch: 0.8 + 0.3 * h3(i, s + 5, 1) });
    const c = [-0.1, 0.62, 0.02], [f, u, s] = frameOf([0.86, 0.5, 0.14]), q = 2.7, p = (a, b, z = 0) => add(add(add(c, f, a * q), u, b * q), s, z * q);
    const pr = [ell(p(-0.05, 0.05), f, u, s, [0.3 * q, 0.31 * q, 0.235 * q]), ell(p(0.12, -0.14), f, u, s, [0.17 * q, 0.24 * q, 0.15 * q]), cone(p(0.12, -0.2, -0.05), p(0.14, -0.36), 0.08 * q, 0.06 * q), cone(p(0.12, -0.2, 0.05), p(0.14, -0.36), 0.08 * q, 0.06 * q), cone(p(0.235, 0.05), p(0.29, -0.09), 0.02 * q, 0.032 * q)];
    for (const z of [-1, 1]) pr.push(ell(p(0.14, -0.04, z * 0.13), f, u, s, [0.07 * q, 0.04 * q, 0.05 * q]));
    const so = [-1, 1].map((z) => ell(p(0.265, 0.045, z * 0.098), f, u, s, [0.13 * q, 0.062 * q, 0.07 * q])), sl = ell(p(0.3, -0.205), f, u, s, [0.05 * q, 0.008 * q, 0.07 * q]);
    for (const z of [-1, 1]) sockets.push(p(0.2, 0.045, z * 0.098));
    groups.push({ part: 2, k: 0.075 * q, c, R: 0.62 * q, prims: pr, after: (d, x, y, z) => { for (const h of so) d = -smin(-d, h(x, y, z), 0.05 * q); return -smin(-d, sl(x, y, z), 0.02 * q); } });
  }
  if (look === 'hand') { // a wrist out of the ground, a long palm, five fingers opened at the dark
    const w = [0.05, 0.75, 0], n = [0.1, 1, 0.05], [f] = [unit(n)], sd = unit([-0.35, 0, 1]), bk = unit(cross(sd, f)), kn = (i) => add(add(add(w, f, 1.42 - 0.07 * abs(i - 1.4)), sd, (i - 1.5) * 0.37), bk, -0.05 * abs(i - 1.5));
    group(3, [cone([-0.1, -2.2, 0], w, 0.42, 0.29), cone(w, add(w, f, 0.3), 0.3, 0.3)], 0.2, [[-0.1, -2.2, 0], w], 0.5);
    const palm = []; for (let i = 0; i < 4; i++) palm.push(cone(add(add(w, f, 0.12), sd, (i - 1.5) * 0.13), kn(i), 0.17, 0.15)); palm.push(cone(add(w, f, 0.3), add(add(w, f, 0.72), sd, -0.5), 0.2, 0.2)); group(1, palm, 0.13, [w, kn(0), kn(3)], 0.45);
    for (let i = 0; i < 4; i++) { const fan = (i - 1.5) * 0.23, l = [1.75, 2.15, 2.05, 1.55][i], d = unit(add(f, sd, Math.tan(fan))), a = kn(i), b = add(add(a, d, l * 0.44), bk, -0.12), c = add(add(b, d, l * 0.3), bk, 0.12 + 0.05 * i), e2 = add(add(c, d, l * 0.24), bk, 0.16); finger([add(a, d, -0.12), a, b, c, e2], 0.135, { up: bk.map((v) => -v), tip: 0.6 }); }
    const t0 = add(add(w, f, 0.72), sd, -0.5), td = unit(add(add(f, sd, -1.25), bk, 0.15)), t1 = add(t0, td, 0.72), t2 = add(add(t1, unit(add(td, f, 0.5)), 0.6), bk, 0.18); finger([add(t0, td, -0.2), t0, t1, t2], 0.14, { up: bk.map((v) => -v) });
  }
  const T2 = (x, y, z) => { let k = 1; for (const a of sockets) k = min(k, sst(0.12, 0.3, hypot(x - a[0], y - a[1], z - a[2]))); return k; };
  const pale = lin('#d2cbc6'), dark = lin('#0b0a0e'), deepC = lin('#020203'), crev = lin('#3a2c34'), c3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const paint = (x, y, z, pt, occ) => { const n = 0.7 * (vn(x * 3, y * 3, z * 3) - 0.5) + 0.35 * (vn(x * 9, y * 9, z * 9) - 0.5), r = hypot(x, z); let q = pt === 2 ? sst(-0.7, 0.35, y + n * 0.5) : look === 'hand' ? sst(0.35, 1.35, y + n * 0.8) : max(sst(0.75, 1.7, y + n * 0.6), sst(TH * 0.9, TH * 1.25, r + n * 0.3)); const dirt = pt === 2 ? 0 : 0.55 * (1 - sst(0.02, 0.35, y - H(x, z) + 0.2 * n)) * (r > TH ? 1 : 0); q *= 1 - dirt; if (pt === 2) occ *= T2(x, y, z); return c3(c3(deepC, crev, q), c3(dark, pale, q), sst(0.12, 0.85, occ)); };
  const lo = [-4, -1.6, -4], hi = [4, look === 'hand' ? 4.6 : 3.1, 4], m = new THREE.Mesh(polygonize(bones, lo, hi, 0.022 * det, paint), skinMat({ rough: 0.55, wet: 0.18, sheen: 0.45, sheenColor: '#3e3a5c', bump: 0.006, env: 0.12, own: GAME ? 0.07 : 0.22 })); m.castShadow = m.receiveShadow = true; G.add(m);
  const nm = K.keratin('#a99c8a', 0.35); for (const [a, b, r, up] of nails) { const d = unit(sub(b, a)); K.claw(G, add(b, d, -r * 1.1), d, up || [0, 1, 0], r * 4.2, r * 0.72, r * 0.4, nm, 0.25); }
  // ---- roots of the Bloom running in, lit
  const lit = K.glowMat('#8a50f0', 0.55, '#6a34d8'); for (let i = 0; i < 9; i++) { const a = 0.55 + i / 9 * 2 * PI, pts = []; for (let k = 0; k <= 26; k++) { const t = k / 26, r = lerp(GAME ? 3.5 : 5.4, TH + 0.05, t), b = a + 0.5 * (vn(i * 7, t * 4, 2) - 0.5) + 0.16 * sin(t * 9 + i), x = cos(b) * r, z = sin(b) * r; pts.push([x, H(x, z) + 0.012 - (vn(i * 3, t * 13, 5) > 0.56 ? 0.05 : 0), z]); } K.tube(G, pts, (t) => 0.006 + 0.011 * t, lit, { n: 200, radial: 6 }); if (GAME) G.children.at(-1).userData.pad = true; }
  if (GAME) { // in the game's building view: its own sun and camera, a stain of dug earth under it
    G.scale.setScalar({ nest: 1.12, hollow: 1.0, maw: 2.35 }[GAME]); G.position.z = -0.3;
    const R0 = MAW ? 12 : 5.6, tex = L.canvasTex(1024, (g2) => { const n = 1024, img = g2.createImageData(n, n), D = img.data; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = (x - 512) / 512, Y = (y - 512) / 512, rr = hypot(X, Y), a = atan2(Y, X), e = 0.92 - 0.14 * vn(cos(a) * 3, 1, sin(a) * 3), k = (y * n + x) * 4; D[k] = 40; D[k + 1] = 28; D[k + 2] = 34; D[k + 3] = 255 * clamp((e - rr) / 0.42) * (0.5 + 0.35 * vn(X * 9, 3, Y * 9)); } g2.putImageData(img, 0, 0); });
    const pg = new THREE.PlaneGeometry(R0 * 2, R0 * 2); pg.rotateX(-PI / 2); const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.95, depthWrite: false })); pm.position.set(0, 0.004, -0.3); pm.receiveShadow = true; pm.userData.decal = true; L.getRoot().add(pm);
    if (MAW) L.frameCompoundOpts({ half: 12, width: 0.88, cy: 0.56 });
    if (L.TOD === 'night') { const q = new THREE.PointLight('#7a48f0', 22 * G.scale.x ** 1.6, 9 * G.scale.x, 1.6); q.position.set(0, 0.5 * G.scale.x, -0.3); sc.add(q); const q2 = new THREE.PointLight('#a98cff', 34 * G.scale.x ** 1.6, 10 * G.scale.x, 1.6); q2.position.set(0, 3.4 * G.scale.x, 0.6 * G.scale.x); sc.add(q2); }
    return;
  }
  // ---- a Hauler that stopped reporting, for its size
  const hp = { ring: [3.15, 2.35, 2.5], hand: [2.75, 2.0, 2.45], watcher: [3.1, 2.35, 2.45] }[look], hg = new THREE.Group(); { const [x, z, y] = hp; hg.position.set(x, H(x, z) + 0.02, z); hg.rotation.set(0, y, 0.09); hg.scale.setScalar(0.8); G.add(hg); }
  { const mod = await import('./rob_hauler.js'), bot = L.group(0, 0, 0, 0, hg); bot.scale.setScalar(0.135); bot.position.y = 0.02; mod.default({ ...L, useCamera() {}, getScene: () => new THREE.Scene(), getRoot: () => bot, group: (x = 0, y = 0, z = 0, ry = 0, p) => L.group(x, y, z, ry, p || bot) }); }
  hg.updateMatrixWorld(true); const v0 = new THREE.Vector3(0.75, 0.3, 0).applyMatrix4(hg.matrixWorld), v1 = new THREE.Vector3(3.2, 0.5, 0).applyMatrix4(hg.matrixWorld), sp = new THREE.SpotLight('#ffbf78', 9, 7, 0.36, 0.8, 1.7); sp.position.copy(v0); sp.target.position.copy(v1); sc.add(sp, sp.target);
  // ---- light: cold from behind, violet out of the throat, black everywhere else
  const cam = new THREE.PerspectiveCamera({ ring: 40, hand: 41, watcher: 38 }[look], 1, 0.5, 60); cam.position.set(...{ ring: [9.0, 5.0, 2.4], hand: [9.4, 2.0, 2.8], watcher: [8.6, 5.6, 1.2] }[look]); cam.lookAt(...{ ring: [0.2, 0.35, 0.25], hand: [0.1, 1.9, 0.15], watcher: [0.3, 0.3, 0.15] }[look]); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); L.useCamera(cam);
  const light = (hex, k, p, sh) => { const l = new THREE.DirectionalLight(hex, k); l.position.set(...p); sc.add(l, l.target); if (sh) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); const c = l.shadow.camera; c.left = c.bottom = -7; c.right = c.top = 7; c.near = 0.5; c.far = 40; l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; l.shadow.radius = 4; } };
  light('#b4c4ee', 3.4, [-6, 9, -7], true); light('#7f93d8', 0.45, [-6, 3, 8]); light('#d8cfe8', look === 'hand' ? 0.34 : 0.42, [9, 5, 3]); sc.add(new THREE.HemisphereLight('#26304a', '#1a1024', 0.22));
  const pl = new THREE.PointLight('#7a48f0', { ring: 10, hand: 6.5, watcher: 7 }[look], 7, 1.7); pl.castShadow = true; pl.shadow.mapSize.set(2048, 2048); pl.shadow.bias = -0.002; pl.shadow.normalBias = 0.03; pl.shadow.camera.near = 0.05; pl.position.set(look === 'watcher' ? 0.9 : look === 'hand' ? 0.55 : 0, look === 'watcher' ? -0.35 : look === 'hand' ? 0.6 : 0.2, look === 'watcher' ? 0.45 : look === 'hand' ? -0.35 : 0); sc.add(pl);
}

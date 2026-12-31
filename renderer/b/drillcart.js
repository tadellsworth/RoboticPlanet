// The drill cart: what a Mine or a Quarry that runs on Machine Parts sends out to dig with nobody in it (js/parts.js,
// partsCart). Straight down, facing +x, framed 10 units across (compose_any.py --b1 3.5 --b2 10 --glow 1.2).
//   v=a "Auger":  a tracked cart behind one big drill, an ore tray on its back.
//   v=b "Cutter": a six-wheeled loader with a toothed drum across its front and a belt over its back into a bin.
//   v=c "Walker": a round pod on four legs, a drill on its boom, a drum of rock behind.
//   tool=drill|drum|reaper|laser (v=a): an Ore Mine's, a Quarry's, a Harvester's, a Crystal Tap's.
//   f=0..3 the bit, the drum, the tracks, the wheels and the legs; load=ore|stone|uranium|titanium|fiber|crystal|none.
export const config = { pad: false, size: 1024 };
export default function (L) {
  const { THREE, M, TEAM, box, cyl, hcyl, hoop, sphere, group, mesh } = L, Q = new URLSearchParams(location.search), W = 10, V = Q.get('v') || 'a', f = +(Q.get('f') || 0);
  L.seed(6100 + V.charCodeAt(0));
  if (Q.get('view') === 'hero') { const c = new THREE.PerspectiveCamera(26, 1, 0.5, 200); c.position.set(12, 13, 14); c.lookAt(0.3, 0.4, 0); c.updateMatrixWorld(); c.updateProjectionMatrix(); L.useCamera(c); } else {
    const c = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100); c.position.set(0, 40, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0); c.updateMatrixWorld(); c.updateProjectionMatrix(); L.useCamera(c);
    L.getScene().traverse((o) => { if (o.isDirectionalLight) o.intensity *= o.castShadow ? 0.7 : 0.6; if (o.isHemisphereLight) o.intensity *= 0.8; });
  }
  const yel = M.paint('#d99a22', { rivets: false }), yelD = M.paint('#a87418', { rivets: false }), gun = M.paint('#4a5159', { rivets: false }), gunD = M.paint('#2f3439', { rivets: false }), pale = M.paint('#c9c6ba', { rivets: false });
  const steel = M.plain('#aab2b9', 0.28, 0.9), edge = M.plain('#e3e8ec', 0.2, 0.9), mid = M.plain('#6b737b', 0.35, 0.8), rub = M.plain('#1b1c1e', 0.9), cleat = M.plain('#3f4347', 0.8, 0.2), hole = M.plain('#0c0d0f', 0.9);
  const glow = M.emit(TEAM, 0.75), lamp = M.emit('#fff1d0', 1.5), amber = M.emit('#ffa632', 1.0), nc = { dirt: 0, cast: false }, at = (p, e = {}) => ({ parent: p, dirt: 0.25, ...e });
  const LOAD = { ore: ['#6b4a38', '#e8742c'], stone: ['#a8a294', '#cfcabd'], uranium: ['#4c5a44', '#7dff5a'], titanium: ['#aeb9c4', '#eef4fb'], fiber: ['#4f9c86', '#8fd6bd'], crystal: ['#8a4fe0', '#c79bff'] }[Q.get('load') || 'ore'];
  // The game lays them over each other (part=): the body with its tracks (f), in its owner's color; a tool (f), and a load.
  const PART = Q.get('part'), LAY = { body: group(0, 0, 0, 0), tool: group(0, 0, 0, 0), load: group(0, 0, 0, 0) }; let veh = LAY.body;
  if (PART) for (const k in LAY) LAY[k].visible = k === PART;

  const teamP = M.plain(TEAM, 0.55, 0.1), LK = Q.get('load') || 'ore', TOOL = Q.get('tool') || 'drill';
  /** What fills the tray: rock, cut stalks tied in bundles, or crystals. */
  function fill(x, y, z, w, d) {
    veh = LAY.load;
    if (LK === 'fiber') {
      const a = [M.plain('#3f8a76', 0.8), M.plain('#6fbfa6', 0.8), M.plain('#a3dcc4', 0.8)], tie = M.plain('#d9c08a', 0.8);
      for (let b = 0; b < 4; b++) { const X = x + (b - 1.5) * w / 4, Y = y + 0.12; for (let i = 0; i < 15; i++) { const u = (L.rnd() - 0.5) * 0.46, e = L.rnd() * 0.3; hcyl(0.065, d - 0.1 + e, a[i % 3], X + u, Y + Math.sqrt(Math.max(0, 0.07 - u * u)) * 0.9, z + (L.rnd() - 0.5) * 0.2, { parent: veh, axis: 'z', seg: 8, dirt: 0 }); } for (const s of [-1, 1]) box(0.58, 0.42, 0.12, tie, X, Y - 0.05, z + s * d * 0.24, { parent: veh, dirt: 0 }); }
    } else if (LK === 'crystal') {
      const m = [M.plain('#6a2fd0', 0.22, 0.15), M.plain('#9a62ee', 0.2, 0.15), M.emit('#8a45e8', 0.3)];
      for (let i = 0; i < 26; i++) { const r = 0.15 + L.rnd() * 0.12, l = 0.45 + L.rnd() * 0.45, g = group(x + (L.rnd() - 0.5) * (w - 0.7), y + 0.05 + L.rnd() * 0.25, z + (L.rnd() - 0.5) * (d - 0.7), L.rnd() * 6.3, veh); g.rotation.z = 0.9 + L.rnd() * 0.5; const c = new THREE.CylinderGeometry(r, r, l, 6); mesh(c, m[i % 7 === 3 ? 2 : i % 2], 0, 0, 0, { parent: g, dirt: 0 }); const t = new THREE.ConeGeometry(r, r * 1.8, 6); mesh(t, m[i % 7 === 3 ? 2 : i % 2], 0, l / 2 + r * 0.9, 0, { parent: g, dirt: 0 }); }
    } else heap(x, y, z, w, d, 62);
    veh = LAY.body;
  }

  /** Rock heaped in a box w by d (or round, of radius w/2). */
  function heap(x, y, z, w, d, n, p = veh, round) {
    if (!LOAD) return;
    const a = M.plain(LOAD[0], 0.85), b = Q.get('load') === 'stone' || Q.get('load') === 'titanium' ? M.plain(LOAD[1], 0.5, 0.2) : M.emit(LOAD[1], 0.42);
    for (let i = 0; i < n; i++) {
      let u, v; do { u = L.rnd() * 2 - 1; v = L.rnd() * 2 - 1; } while (round && u * u + v * v > 1);
      const s = 0.2 + L.rnd() * 0.2, g = new THREE.DodecahedronGeometry(s, 0); g.scale(1, 0.75, 1); g.rotateY(L.rnd() * 6); g.rotateX(L.rnd() * 3);
      mesh(g, i % 4 === 1 ? b : a, x + u * (w / 2 - s), y + (1 - Math.max(Math.abs(u), Math.abs(v))) * 0.4 + L.rnd() * 0.1, z + v * (d / 2 - s), { parent: p, dirt: 0 });
    }
  }
  /** A drill along +x from x0: a core with a two-start flight round it, r0 wide at its foot, len long. */
  function drill(p, x0, y, z, r0, len, turns) {
    const g = group(x0, y, z, 0, p); g.rotation.x = f / 4 * Math.PI;
    const c = new THREE.CylinderGeometry(0.05, r0 * 0.62, len, 40); c.rotateZ(-Math.PI / 2); mesh(c, mid, len / 2, 0, 0, { parent: g, dirt: 0 });
    for (const s of [0, Math.PI]) {
      const N = 150, pos = [], ix = [], th = len * 0.03; // (a blade: two faces and a bright rim)
      for (let i = 0; i <= N; i++) { const t = i / N, a = s + t * turns * Math.PI * 2, R = r0 * (1 - t) ** 0.85 + 0.05, r = r0 * 0.6 * (1 - t) + 0.02, x = t * len * 0.98; for (const [q, dx] of [[r, 0], [R, th], [R, -th]]) pos.push(x + dx, Math.cos(a) * q, Math.sin(a) * q); if (i) { const k = i * 3, j = k - 3; ix.push(j, k, j + 1, k, k + 1, j + 1, j, j + 2, k, k, j + 2, k + 2, j + 1, k + 1, j + 2, k + 1, k + 2, j + 2); } }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(ix); const G2 = G.toNonIndexed(); G2.computeVertexNormals();
      const m = mesh(G2, steel.clone(), 0, 0, 0, { parent: g, dirt: 0 }); m.material.side = THREE.DoubleSide;
    }
    return g;
  }
  function track(z, x0, x1, w, p = veh) {
    const l = x1 - x0, xm = (x0 + x1) / 2; box(l - 0.5, 0.75, w * 0.96, rub, xm, 0.08, z, { parent: p, dirt: 0 });
    for (const x of [x0 + 0.38, x1 - 0.38]) hcyl(0.38, w * 0.96, rub, x, 0.46, z, { parent: p, axis: 'z', seg: 24, dirt: 0 });
    const n = Math.round(l / 0.36), q = l / n; for (let k = 0; k < n; k++) { const x = x0 + (k + f / 4) * q + 0.05; box(0.15, 0.09, w, cleat, Math.min(x, x1 - 0.1), 0.82, z, { parent: p, ...nc }); }
  }
  const lampAt = (x, y, z, p = veh) => { hcyl(0.17, 0.2, gunD, x, y, z, { parent: p, axis: 'x', seg: 20, dirt: 0 }); sphere(0.14, lamp, x + 0.1, y + 0.03, z, { parent: p, cast: false }); };

  if (V === 'a') {
    for (const s of [-1, 1]) { track(s * 1.62, -3.7, 1.7, 0.95); box(4.3, 0.12, 0.72, yelD, -1.05, 0.98, s * 1.62, at(veh)); box(3.3, 0.06, 0.42, teamP, -1.05, 1.1, s * 1.62, { parent: veh, ...nc }); box(3.3, 0.02, 0.1, glow, -1.05, 1.17, s * 1.62, { parent: veh, ...nc }); }
    box(5.0, 0.7, 2.4, gun, -1.0, 0.4, 0, at(veh));
    // the tray, its rim yellow, heaped
    box(3.1, 0.75, 2.5, yel, -2.0, 1.05, 0, at(veh)); box(2.7, 0.05, 2.1, hole, -2.0, 1.78, 0, { parent: veh, ...nc }); fill(-2.0, 1.85, 0, 2.7, 2.1);
    for (const s of [-1, 1]) box(3.1, 0.2, 0.2, yel, -2.0, 1.78, s * 1.15, at(veh)); for (const x of [-3.45, -0.55]) box(0.2, 0.2, 2.5, yel, x, 1.78, 0, at(veh));
    // the engine and the drive collar behind the drill
    box(1.35, 0.95, 2.1, gun, 0.35, 1.05, 0, at(veh)); for (let k = 0; k < 4; k++) box(0.1, 0.05, 1.1, hole, 0.05 + k * 0.2, 2.0, 0, { parent: veh, ...nc });
    for (const s of [-1, 1]) { lampAt(1.35, 1.5, s * 1.5); sphere(0.12, amber, 0.75, 2.05, s * 0.8, { parent: veh, cast: false }); }
    box(0.5, 0.06, 1.1, teamP, 0.72, 2.0, 0, { parent: veh, ...nc }); // (its color on the roof too)
    veh = LAY.tool;
    if (TOOL === 'drill') {
      hcyl(1.15, 0.7, yel, 1.45, 1.15, 0, { parent: veh, axis: 'x', seg: 40, dirt: 0.25 });
      hcyl(1.24, 0.14, gunD, 1.3, 1.15, 0, { parent: veh, axis: 'x', seg: 40, dirt: 0 }); hcyl(0.95, 0.25, steel, 1.9, 1.15, 0, { parent: veh, axis: 'x', seg: 40, dirt: 0 });
      drill(veh, 2.0, 1.15, 0, 1.12, 2.7, 2.1);
    } else if (TOOL === 'drum') { // two arms, a spiked drum turning between them, a hood behind it to throw the rock back
      box(0.7, 0.7, 2.9, gunD, 1.3, 0.7, 0, at(veh)); box(0.35, 0.16, 3.0, yel, 1.75, 1.35, 0, at(veh));
      for (const s of [-1, 1]) { L.beam([1.2, 1.3, s * 1.62], [3.05, 1.05, s * 1.62], 0.34, 0.42, yel, { parent: veh }); hcyl(0.4, 0.2, gun, 3.0, 1.0, s * 1.62, { parent: veh, axis: 'z', seg: 24, dirt: 0 }); }
      hcyl(0.66, 2.9, gun, 3.0, 1.0, 0, { parent: veh, axis: 'z', seg: 36, dirt: 0.2 });
      for (let i = 0; i < 66; i++) { const u = (i % 11) / 10, z = (u - 0.5) * 2.6, a = Math.floor(i / 11) * Math.PI / 3 + Math.abs(u - 0.5) * 2.2 + f / 4 * Math.PI / 3, h = group(3.0, 1.0, z, 0, veh); h.rotation.z = -a; mesh(new THREE.ConeGeometry(0.16, 0.5, 8), edge, 0, 0.86, 0, { parent: h, dirt: 0 }); }
    } else if (TOOL === 'reaper') { // a wide bar with four toothed disks turning flat over the ground, two and two against each other
      box(0.8, 0.6, 1.5, gunD, 1.35, 0.7, 0, at(veh)); for (const s of [-1, 1]) L.beam([1.3, 1.1, s * 0.6], [2.25, 0.9, s * 1.3], 0.3, 0.3, yel, { parent: veh });
      box(0.55, 0.42, 5.0, yel, 2.3, 0.62, 0, at(veh)); box(0.3, 0.05, 3.6, M.hazard, 2.3, 1.05, 0, { parent: veh, ...nc });
      for (let k = 0; k < 4; k++) {
        const z = (k - 1.5) * 1.24, g = group(2.98, 0.62 + (k % 2) * 0.07, z, (k % 2 ? 1 : -1) * f / 4 * Math.PI / 6, veh);
        cyl(0.6, 0.06, steel, 0, 0, 0, { parent: g, seg: 40, dirt: 0 }); cyl(0.3, 0.16, gunD, 0, 0.05, 0, { parent: g, seg: 24, dirt: 0 }); cyl(0.13, 0.08, yel, 0, 0.2, 0, { parent: g, seg: 16, dirt: 0 });
        for (let i = 0; i < 12; i++) { const q = group(0, 0, 0, i * Math.PI / 6, g), t = new THREE.ConeGeometry(0.13, 0.36, 3); t.rotateZ(-Math.PI / 2 - 0.45); t.scale(1, 0.25, 1); mesh(t, edge, 0.68, 0.03, 0, { parent: q, dirt: 0 }); }
        for (let i = 0; i < 3; i++) { const q = group(0, 0, 0, i * Math.PI * 2 / 3, g); box(0.2, 0.02, 0.1, hole, 0.45, 0.06, 0, { parent: q, ...nc }); }
      }
      for (const s of [-1, 1]) { const t = new THREE.ConeGeometry(0.2, 1.25, 4); t.rotateZ(-Math.PI / 2); mesh(t, yel, 3.0, 0.72, s * 2.56, { parent: veh, dirt: 0 }); }
    } else { // a cutting laser on a short jointed arm, cooling fins round it, its lens lit
      const vio = M.emit('#9a4dff', 0.55);
      cyl(0.85, 0.35, gunD, 1.35, 1.0, 0, at(veh, { seg: 32 })); cyl(0.66, 0.3, yel, 1.35, 1.35, 0, at(veh, { seg: 32 })); hcyl(0.34, 1.0, gun, 1.4, 1.55, 0, { parent: veh, axis: 'z', seg: 24, dirt: 0 });
      box(1.1, 0.34, 0.62, yel, 2.0, 1.4, 0, at(veh)); hcyl(0.46, 1.5, pale, 2.75, 1.5, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0.15 });
      for (let k = 0; k < 5; k++) hcyl(0.58, 0.08, gunD, 2.3 + k * 0.2, 1.5, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0 });
      hcyl(0.52, 0.22, gunD, 3.45, 1.5, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0 }); hcyl(0.3, 0.3, vio, 3.55, 1.5, 0, { parent: veh, axis: 'x', seg: 24, ...nc });
      for (const s of [-1, 1]) { L.beam([3.3, 1.5, s * 0.5], [4.15, 1.5, s * 0.36], 0.16, 0.2, steel, { parent: veh }); hcyl(0.09, 1.4, vio, 2.6, 1.72, s * 0.52, { parent: veh, axis: 'x', seg: 12, ...nc }); }
      sphere(0.2, vio, 3.85, 1.5, 0, { parent: veh, cast: false });
    }
  } else if (V === 'b') {
    for (const s of [-1, 1]) for (const x of [-2.9, -0.95, 1.0]) {
      hcyl(0.72, 0.72, rub, x, 0.72, s * 1.72, { parent: veh, axis: 'z', seg: 36, dirt: 0 }); hcyl(0.36, 0.78, mid, x, 0.72, s * 1.72, { parent: veh, axis: 'z', seg: 24, dirt: 0 });
      for (let k = 0; k < 14; k++) { const a = (k + f / 4) * Math.PI / 7, g = group(x + Math.sin(a) * 0.72, 0.72 + Math.cos(a) * 0.72, s * 1.72, 0, veh); g.rotation.z = -a; box(0.13, 0.08, 0.7, cleat, 0, -0.03, 0, { parent: g, ...nc }); }
    }
    box(5.3, 0.6, 2.3, gunD, -0.85, 0.7, 0, at(veh)); for (const s of [-1, 1]) { box(4.6, 0.55, 0.42, yel, -0.8, 1.1, s * 1.05, at(veh)); box(3.4, 0.05, 0.13, glow, -0.5, 1.66, s * 1.05, { parent: veh, ...nc }); }
    // the bin
    box(1.9, 1.0, 2.7, yel, -2.95, 1.0, 0, at(veh)); box(1.55, 0.05, 2.3, hole, -2.95, 1.98, 0, { parent: veh, ...nc }); heap(-2.95, 2.0, 0, 1.6, 2.35, 40);
    for (const s of [-1, 1]) box(1.9, 0.18, 0.18, yel, -2.95, 1.98, s * 1.26, at(veh)); for (const x of [-3.81, -2.09]) box(0.18, 0.18, 2.7, yel, x, 1.98, 0, at(veh));
    // the belt from the drum up over the back
    const len = 4.3, g = group(1.95, 1.0, 0, 0, veh); g.rotation.z = -0.25; box(len, 0.1, 1.15, rub, -len / 2, 0.2, 0, { parent: g, dirt: 0 }); for (const s of [-1, 1]) box(len, 0.26, 0.1, gun, -len / 2, 0.16, s * 0.62, at(g));
    for (let k = 0; k < 11; k++) box(0.06, 0.04, 1.1, cleat, -((k + f / 4) * len / 11) - 0.05, 0.3, 0, { parent: g, ...nc }); heap(-len / 2, 0.32, 0, len, 0.95, LOAD ? 9 : 0, g);
    // the drum on its two arms
    for (const s of [-1, 1]) { L.beam([0.9, 1.25, s * 1.05], [3.0, 1.05, s * 1.35], 0.34, 0.4, yel, { parent: veh }); hcyl(0.42, 0.22, gun, 3.1, 0.95, s * 1.42, { parent: veh, axis: 'z', seg: 24, dirt: 0 }); lampAt(1.9, 1.55, s * 1.2); }
    hcyl(0.62, 2.62, gun, 3.1, 0.95, 0, { parent: veh, axis: 'z', seg: 36, dirt: 0.2 }); for (const s of [-1, 1]) hcyl(0.66, 0.4, gun, 3.1, 0.95, s * 1.78, { parent: veh, axis: 'z', seg: 36, dirt: 0.2 });
    for (let i = 0; i < 90; i++) { const u = (i % 15) / 14, z = (u - 0.5) * 3.7, a = Math.floor(i / 15) * Math.PI / 3 + Math.abs(u - 0.5) * 2.6 + f / 4 * Math.PI / 3, t = new THREE.ConeGeometry(0.12, 0.42, 8), h = group(3.1, 0.95, z, 0, veh); h.rotation.z = -a; mesh(t, edge, 0, 0.8, 0, { parent: h, dirt: 0 }); }
    sphere(0.13, amber, 0.4, 1.8, 1.05, { parent: veh, cast: false });
  } else {
    // four legs, moving in pairs; f: a step's quarter
    const st = [0, 0.28, 0, -0.28][f];
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const d = sx * sz * st, hip = [sx * 0.85 - 0.45, 1.15, sz * 0.95], knee = [sx * 1.75 - 0.45 + d * 0.6, 1.85, sz * 2.0], foot = [sx * 2.35 - 0.45 + d, 0.12, sz * 2.75];
      sphere(0.42, gunD, ...hip, { parent: veh }); L.beam(hip, knee, 0.42, 0.4, yel, { parent: veh }); hcyl(0.28, 0.5, gunD, knee[0], knee[1] - 0.12, knee[2], { parent: veh, axis: 'z', seg: 20, dirt: 0 }); L.beam(knee, foot, 0.28, 0.28, steel, { parent: veh });
      cyl(0.46, 0.14, gunD, foot[0], 0, foot[2], { parent: veh, seg: 6, dirt: 0 }); cyl(0.26, 0.14, yelD, foot[0], 0.14, foot[2], { parent: veh, seg: 6, dirt: 0 });
    }
    cyl(1.55, 0.5, gunD, -0.45, 0.85, 0, at(veh, { seg: 8, rTop: 1.7, ry: Math.PI / 8 })); cyl(1.7, 0.45, pale, -0.45, 1.35, 0, at(veh, { seg: 8, rTop: 1.35, ry: Math.PI / 8 })); hoop(1.42, 0.06, glow, -0.45, 1.75, 0, { parent: veh, cast: false });
    cyl(1.2, 0.3, yel, -0.45, 1.8, 0, at(veh, { seg: 32 })); cyl(1.0, 0.05, hole, -0.45, 2.08, 0, { parent: veh, seg: 32, ...nc }); hoop(1.08, 0.1, yel, -0.45, 2.1, 0, { parent: veh }); heap(-0.45, 2.1, 0, 2.0, 2.0, 36, veh, true);
    // the boom and its drill
    box(1.3, 0.6, 1.0, gun, 1.25, 1.15, 0, at(veh)); hcyl(0.62, 0.85, yel, 2.0, 1.2, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0.2 }); hcyl(0.68, 0.12, gunD, 2.0, 1.2, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0 }); hcyl(0.5, 0.2, steel, 2.5, 1.2, 0, { parent: veh, axis: 'x', seg: 32, dirt: 0 });
    for (const s of [-1, 1]) { hcyl(0.1, 1.5, steel, 1.5, 1.55, s * 0.62, { parent: veh, axis: 'x', seg: 12, dirt: 0 }); lampAt(1.05, 1.6, s * 1.05); }
    drill(veh, 2.55, 1.2, 0, 0.66, 2.0, 2.2); box(0.7, 0.3, 0.9, gunD, -2.35, 1.2, 0, at(veh)); sphere(0.13, amber, -2.5, 1.55, 0, { parent: veh, cast: false });
  }
}

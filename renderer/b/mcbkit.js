// The Command Base on the move (the Moveable Command Base setting): the vehicle that carries it, shared by the top-down
// driving frames (b/mcb.js) and the packing frames (b/mcbpack.js). It drives toward +x. The load is the Command Base's
// own: the armoured eight-sided block with its team window band, the comms mast laid down along the roof with the dish
// folded, and the four gun turrets, each on its ringed mount.
//   v=a  "Hauler":  one long rigid truck on eight axles, big tyres outboard, a wide cab.
//   v=b  "Crawler": a square armoured deck on four track pods, a small bridge at the front.
//   v=c  "Road Fort": a heavy tractor and a long trailer.
export function mcb(L, { v = 'a', f = 0, parent, load = true } = {}) {
  const { box, cyl, hcyl, mesh, sphere, group, hoop, M, THREE, TEAM } = L;
  const gun = M.paint('#4f565e'), gunD = M.paint('#363b41'), armor = M.paint('#4c5258'), plate = M.paint('#5a6066', { panelW: 128, panelH: 256 });
  const roofM = M.paint('#666e77', { rivets: false }), conc = M.rough('#8f887c'), dishM = M.paint('#d3cfc5', { rivets: false });
  const glow = M.emit(TEAM, 1.5), dim = M.emit(TEAM, 1.0), lamp = M.emit('#fff1d0', 2.2), red = M.emit('#ff2a1e', 1.2), amber = M.emit('#ffa632', 1.2);
  const tyre = M.plain('#1d1e20', 0.9), tread = M.plain('#33353a', 0.9), hub = M.plain('#6d747b', 0.5, 0.4), glass = M.plain('#0e1114', 0.15, 0.6), seam = M.plain('#101214', 0.8);
  const veh = group(0, 0, 0, 0, parent), nc = { dirt: 0, cast: false };
  const o = (p = veh, e = {}) => ({ parent: p, dirt: 0.25, ...e });

  // (a beam in its parent's own space: L.beam aims at a point of the world)
  function beam(a, b, w, h, mat, e = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const m = box(w, h, len, mat, 0, 0, 0, { dirt: 0, ...e }); m.geometry.translate(0, -h / 2, 0);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    const z = d.normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); return m;
  }

  // --- wheels: tread bars roll with f (0..3, a quarter of a bar's pitch each)
  function wheel(x, z, r, w, p = veh) {
    hcyl(r, w, tyre, x, r, z, { parent: p, axis: 'z', seg: 40, dirt: 0 });
    hcyl(r * 0.55, w + 0.08, hub, x, r, z, { parent: p, axis: 'z', seg: 24, dirt: 0 });
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = (k + f / 4) * 2 * Math.PI / n, g = group(x + Math.sin(a) * r, r + Math.cos(a) * r, z, 0, p); g.rotation.z = -a;
      box(0.17, 0.09, w * 0.94, tread, 0, -0.03, 0, { parent: g, ...nc });
    }
  }
  // --- the load
  function turret(x, y, z, aim, p = veh, s = 1) {
    const g = group(x, y, z, 0, p); g.scale.set(s, s, s);
    cyl(1.22, 0.5, conc, 0, 0, 0, o(g, { rTop: 1.14, seg: 32 }));
    cyl(1.12, 0.16, plate, 0, 0.5, 0, o(g, { seg: 32, dirt: 0 }));
    hoop(1.04, 0.05, glow, 0, 0.68, 0, { parent: g, cast: false });
    cyl(0.62, 0.2, gun, 0, 0.66, 0, o(g, { seg: 28, dirt: 0 }));
    const t = group(0, 0.84, 0, aim, g);
    box(1.05, 0.46, 0.86, armor, -0.08, 0, 0, o(t, { dirt: 0 })); box(0.5, 0.05, 0.5, M.hazard, -0.2, 0.46, 0, { parent: t, ...nc });
    for (const dz of [-0.2, 0.2]) { hcyl(0.09, 1.25, M.steel, 0.95, 0.25, dz, { axis: 'x', parent: t }); hcyl(0.13, 0.24, M.dark, 1.5, 0.25, dz, { axis: 'x', parent: t }); }
    return g;
  }
  function block(x, y, z, s = 1, p = veh) {
    veh.userData.block = [x, y, z, s]; if (!load) return null; // (packing: the base's own block comes down onto it)
    const g = group(x, y, z, 0, p), q = { seg: 8, ry: Math.PI / 8 }; g.scale.set(s, s, s);
    cyl(3.0, 0.7, conc, 0, 0, 0, o(g, { ...q, rTop: 2.8 })); cyl(2.82, 0.14, gun, 0, 0.7, 0, o(g, { ...q, dirt: 0 }));
    cyl(2.5, 0.5, plate, 0, 0.84, 0, o(g, { ...q, rTop: 2.36 }));
    cyl(2.42, 0.36, M.emit(TEAM, 1.3), 0, 1.34, 0, { parent: g, ...q, rTop: 2.12, open: true, ...nc });
    for (let k = 0; k < 16; k++) { const a = (k + 0.5) * Math.PI / 8; box(0.09, 0.42, 0.3, gun, Math.cos(a) * 2.24, 1.3, Math.sin(a) * 2.24, { parent: g, ry: -a + Math.PI / 2, dirt: 0 }); }
    cyl(2.16, 0.14, gun, 0, 1.7, 0, o(g, { ...q, dirt: 0 })); cyl(2.0, 0.25, armor, 0, 1.84, 0, o(g, { ...q, rTop: 1.7 }));
    cyl(1.25, 0.5, armor, 0, 2.09, 0, o(g, { ...q, rTop: 1.0 })); cyl(1.02, 0.1, roofM, 0, 2.59, 0, o(g, { ...q, dirt: 0 }));
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4; box(0.5, 0.06, 0.1, glow, Math.cos(a) * 1.5, 2.0, Math.sin(a) * 1.5, { parent: g, ry: -a + Math.PI / 2, ...nc }); }
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), S = Math.sin(a);         // the landing legs, folded up
      beam([c * 1.75, 2.0, S * 1.75], [c * 2.85, 1.0, S * 2.85], 0.62, 0.3, armor, { parent: g }); beam([c * 1.95, 2.02, S * 1.95], [c * 2.6, 1.42, S * 2.6], 0.66, 0.1, M.hazard, { parent: g }); }
    return g;
  }
  // the mast laid down from (x, y, z) toward -x, len long; its dish folded flat over the foot
  function mast(x, y, z, len, p = veh) {
    if (!load) return null;
    const g = group(x, y, z, 0, p);
    for (const [dy, dz] of [[0, -0.26], [0, 0.26], [0.36, 0]]) beam([0, dy + 0.1, dz], [-len, 0.16 + dy * 0.3, dz * 0.3], 0.09, 0.09, M.steel, { parent: g });
    for (let k = 0; k < len / 0.7; k++) { const a = k * 0.7, t = 1 - 0.7 * a / len, u = 1 - 0.7 * Math.min(1, (a + 0.35) / len); beam([-a, 0.2, -0.26 * t], [-Math.min(len, a + 0.35), 0.2, 0.26 * u], 0.05, 0.05, M.steel, { parent: g }); }
    sphere(0.3, M.emit(TEAM, 2.2), -len - 0.1, 0.2, 0, { parent: g, cast: false });
    return g;
  }
  function dish(x, y, z, r, p = veh) {
    if (!load) return;
    const g = group(x, y, z, 0, p); g.rotation.z = 0.28; const pts = [];
    for (let i = 0; i <= 14; i++) { const q = r * i / 14; pts.push(new THREE.Vector2(q, 0.42 * (q / r) ** 2)); }
    const m = mesh(new THREE.LatheGeometry(pts, 40), dishM.clone(), 0, 0, 0, { parent: g, dirt: 0 }); m.material.side = THREE.DoubleSide;
    hoop(r, 0.05, gun, 0, 0.42, 0, { parent: g }); cyl(0.06, 0.8, M.steel, 0, 0, 0, { parent: g, seg: 8, dirt: 0 }); sphere(0.12, glow, 0, 0.85, 0, { parent: g, cast: false });
  }
  // cab: chamfered, a team visor across the front slope, lamps, beacon
  function cab(x0, x1, hz, y0, h, p = veh) {
    const IN = 0.5, y1 = y0 + h * 0.55, y2 = y0 + h, xm = (x0 + x1) / 2;
    box(x1 - x0, y1 - y0, hz * 2, gun, xm, y0, 0, o(p));
    const B = [[x0, y1, -hz], [x1, y1, -hz], [x1, y1, hz], [x0, y1, hz]], T = [[x0 + 0.2, y2, -hz + IN], [x1 - IN * 1.7, y2, -hz + IN], [x1 - IN * 1.7, y2, hz - IN], [x0 + 0.2, y2, hz - IN]], pos = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; pos.push(...B[i], ...B[j], ...T[j], ...B[i], ...T[j], ...T[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = mesh(g, glass.clone(), 0, 0, 0, { parent: p, dirt: 0 }); m.material.side = THREE.DoubleSide;
    box(x1 - x0 - 0.2 - IN * 1.7, 0.16, hz * 2 - IN * 2, roofM, (x0 + 0.2 + x1 - IN * 1.7) / 2, y2, 0, o(p, { dirt: 0 }));
    const sl = (t) => [x1 - IN * 1.7 * t + 0.03, y1 + (y2 - y1) * t + 0.03];                              // a point t up the front slope
    beam([...sl(0.3), 0], [...sl(0.56), 0], hz * 1.3, 0.05, M.emit(TEAM, 0.9), { parent: p, cast: false });     // the sensor slit
    for (const z of [-hz * 0.36, hz * 0.36]) beam([...sl(0.02), z], [...sl(0.98), z], 0.12, 0.09, gun, { parent: p });
    for (const s of [-1, 1]) for (let x = x0 + 0.9; x < x1 - 1.1; x += 1.1) beam([x, y1, s * (hz + 0.02)], [x, y2, s * (hz - IN + 0.02)], 0.1, 0.09, gun, { parent: p });
    for (let x = x0 + 1.2; x < x1 - 1.4; x += 1.25) box(0.05, 0.02, hz * 2 - IN * 2 - 0.1, seam, x, y2 + 0.16, 0, { parent: p, ...nc });
    for (const s of [-1, 1]) { box(0.7, 0.14, 0.55, armor, x0 + 1.55, y2 + 0.16, s * (hz - 1.15), o(p, { dirt: 0 })); hcyl(0.13, 0.5, gunD, x1 - 1.35, y2 + 0.3, s * (hz - 1.0), { parent: p, axis: 'x', dirt: 0 }); box(0.06, 0.2, 0.2, lamp, x1 - 1.08, y2 + 0.2, s * (hz - 1.0), { parent: p, ...nc }); }
    if (x1 - x0 > 3) for (const e of [-1, 1]) for (const cx of [0, 0.55]) beam([xm - 1.5 + cx, y2 + 0.18, e * 0.62], [xm - 1.1 + cx, y2 + 0.18, 0], 0.16, 0.03, M.paint(TEAM, { rivets: false }), { parent: p, cast: false });
    for (const s of [-1, 1]) {
      box(0.12, 0.2, hz * 0.4, lamp, x1 + 0.05, y0 + 0.3, s * hz * 0.66, { parent: p, ...nc });
      box(x1 - x0 - 1.3, 0.04, 0.1, dim, xm - 0.3, y2 + 0.17, s * (hz - IN - 0.16), { parent: p, ...nc });
      box(0.5, 0.05, 0.5, M.hazard, x1 - 0.32, y1 - 0.02, s * (hz - 0.3), { parent: p, ...nc });
    }
    box(0.4, 0.5, hz * 2 + 0.3, gunD, x1 + 0.1, y0 - 0.45, 0, o(p, { dirt: 0 }));
    for (const s of [-1, 1]) sphere(0.17, amber, x0 + 0.65, y2 + 0.2, s * (hz - 1.0), { parent: p, dirt: 0 });
    box(0.8, 0.22, 0.9, gunD, xm + 0.35, y2 + 0.16, 0, o(p, { dirt: 0 })); box(0.66, 0.04, 0.76, M.grille('#3d4247'), xm + 0.35, y2 + 0.38, 0, { parent: p, ...nc });
  }
  function deck(x0, x1, hz, y, h, p = veh, edge = true) {
    box(x1 - x0, h, hz * 2, gunD, (x0 + x1) / 2, y, 0, o(p, { dirt: 0.5 })); box(x1 - x0 - 0.3, 0.05, hz * 2 - 0.3, plate, (x0 + x1) / 2, y + h, 0, o(p, { dirt: 0 }));
    if (edge) for (const s of [-1, 1]) { box(x1 - x0 - 0.5, 0.06, 0.13, dim, (x0 + x1) / 2, y + h + 0.05, s * (hz - 0.12), { parent: p, ...nc }); box(x1 - x0 - 0.5, 0.03, 0.26, M.hazard, (x0 + x1) / 2, y + h + 0.05, s * (hz - 0.4), { parent: p, ...nc }); }
  }
  // the base's wall plates, stacked flat on the deck
  function walls(x, y, z, n, len, p = veh) { for (let k = 0; k < n; k++) { box(len, 0.16, 0.95, k % 2 ? armor : plate, x + (k % 2) * 0.12, y + k * 0.18, z, o(p, { dirt: 0 })); } box(len - 0.4, 0.04, 0.1, dim, x, y + n * 0.18, z, { parent: p, ...nc }); for (const s of [-1, 1]) box(0.14, n * 0.18 + 0.05, 1.05, M.dark, x + s * len * 0.32, y, z, { parent: p, dirt: 0 }); }
  const rear = (x, y, hz, p = veh) => { for (const s of [-1, 1]) { box(0.12, 0.16, 0.7, red, x, y, s * (hz - 0.6), { parent: p, ...nc }); box(0.5, 0.05, 0.6, M.hazard, x + 0.35, y + 0.35, s * (hz - 0.4), { parent: p, ...nc }); } };

  if (v === 'a') {
    for (const x of [-7.9, -5.95, -4.0, -2.05, -0.1, 1.85, 4.6, 7.0]) for (const s of [-1, 1]) wheel(x, s * 4.15, 0.95, 1.25);
    box(16.6, 0.9, 5.6, gunD, -0.4, 0.9, 0, o());
    deck(-8.9, 3.6, 3.45, 1.8, 0.5);
    cab(4.1, 8.8, 3.35, 1.7, 2.2);
    turret(-7.45, 2.35, -2.1, Math.PI * 0.86); turret(-7.45, 2.35, 2.1, -Math.PI * 0.86);
    turret(2.2, 2.35, -2.1, 0.75); turret(2.2, 2.35, 2.1, -0.75);
    block(-2.65, 2.35, 0, 1.12); mast(-5.4, 2.9, 0, 3.2); dish(-2.65, 5.45, 0, 1.0); rear(-8.95, 1.9, 3.45);
  } else if (v === 'b') {
    const R = 1.0, half = 1.7, TW = 2.3, Lp = 4 * half + 2 * Math.PI * R, n = 22, pitch = Lp / n;
    for (const px of [-5.2, 5.2]) for (const s of [-1, 1]) {
      const zc = s * 5.0;
      box(half * 2, 1.3, TW - 0.4, gunD, px, 0.35, zc, o());
      for (let k = 0; k < n; k++) {
        let q = (((k + f / 4) * pitch) % Lp + Lp) % Lp, x, y, a;
        if (q < 2 * half) { x = -half + q; y = 2 * R; a = 0; } else if ((q -= 2 * half) < Math.PI * R) { a = -q / R; x = half + R * Math.sin(-a); y = R + R * Math.cos(a); }
        else if ((q -= Math.PI * R) < 2 * half) { x = half - q; y = 0; a = Math.PI; } else { q -= 2 * half; a = Math.PI - q / R; x = -half - R * Math.sin(q / R); y = R - R * Math.cos(q / R); }
        const g = group(px + x, y, zc, 0, veh); g.rotation.z = a;
        box(pitch * 0.9, 0.18, TW, M.plain('#2c2e31', 0.75, 0.45), 0, -0.08, 0, { parent: g, dirt: 0.3 }); box(0.16, 0.16, TW - 0.12, M.steel, 0.1, 0.06, 0, { parent: g, dirt: 0 });
      }
    }
    box(12.6, 0.9, 7.2, gunD, 0, 1.2, 0, o()); box(5.0, 0.7, 9.4, gunD, 0, 1.5, 0, o());
    deck(-6.7, 6.4, 4.3, 2.1, 0.55); cab(6.2, 8.5, 2.1, 1.9, 1.9);
    for (const sx of [-1, 1]) for (const s of [-1, 1]) turret(sx * 4.95 - 0.15, 2.7, s * 2.95, s < 0 ? (sx > 0 ? 0.6 : Math.PI - 0.6) : (sx > 0 ? -0.6 : Math.PI + 0.6), veh, 1.12);
    block(-0.1, 2.7, 0, 1.22); dish(-0.1, 6.0, 0, 1.1); mast(-3.3, 3.4, 0, 3.4);
    for (const s of [-1, 1]) walls(-0.1, 2.72, s * 3.85, 3, 4.6); rear(-6.8, 2.3, 4.3);
  } else {
    const tr = group(0, 0, 0, 0, veh);
    for (const x of [4.0, 5.7, 8.0]) for (const s of [-1, 1]) wheel(x, s * 2.75, 0.95, 1.15, tr);
    box(6.2, 0.7, 4.2, gunD, 5.7, 1.0, 0, o(tr)); cab(5.6, 9.0, 2.6, 1.5, 2.3, tr); cyl(0.95, 0.35, M.steel, 4.3, 1.7, 0, o(tr, { dirt: 0 }));
    for (const s of [-1, 1]) { cyl(0.24, 1.9, gunD, 5.3, 1.6, s * 2.1, o(tr, { seg: 16, dirt: 0 })); cyl(0.16, 0.02, M.dark, 5.3, 3.51, s * 2.1, { parent: tr, dirt: 0 }); }
    const tl = group(0, 0, 0, 0, veh);
    for (const x of [-8.4, -6.8, -5.2, -3.6, -2.0]) for (const s of [-1, 1]) wheel(x, s * 3.55, 0.8, 1.15, tl);
    box(1.9, 0.5, 2.0, gunD, 3.9, 2.05, 0, o(tl)); deck(-9.3, 3.7, 3.0, 1.6, 0.5, tl);
    turret(-7.9, 2.15, -1.75, Math.PI * 0.86, tl); turret(-7.9, 2.15, 1.75, -Math.PI * 0.86, tl); turret(2.35, 2.15, -1.7, 0.75, tl); turret(2.35, 2.15, 1.7, -0.75, tl);
    block(-2.75, 2.15, 0, 1.0, tl); mast(-5.3, 2.6, 0, 3.1, tl); dish(-2.75, 4.9, 0, 0.95, tl); rear(-9.35, 1.7, 3.0, tl);
  }
  return veh;
}

// Refit Works (ART_GUIDE Batch 52): an Accord settler-pattern refit hall. A low dark hall across the back, its roof
// painted with the gold Mk chevrons (the read at game zoom) and a wide hazard-framed door; in front of it an open refit
// bay under a tall hazard-striped portal gantry crane on rails, a stripped warbot hull jacked up on a cradle while the
// crane lowers its railgun turret back on, two fitting arms at it (one welding), amber work lamps under the gantry,
// crates of parts, a rack of spare rails and the usual power kit (b/powerkit.js). Team colour on the light strips and
// beacons only: one image per team, like the Repair Station (b/repairbay.js), same pad and camera.
import { power } from './powerkit.js';
export default function (L) {
  const { box, cyl, hcyl, beam, pipe, hoop, lamp, pointLight, ao, mesh, sphere, group, canvasTex, hazardStripes, M, THREE, ACCENT } = L;
  const gun = M.paint('#4a5056'), hall = M.paint('#3a3f45'), roofM = M.paint('#2e3236', { rivets: false });
  const prime = M.paint('#c9c5ba'), deck = M.paint('#8a8f94', { rivets: false }), olive = M.paint('#5d6247');
  const yel = M.paint('#d0a536', { rivets: false }), arm = M.paint('#d8a032', { rivets: false, panelW: 512, panelH: 512 });
  const AMB = '#ffb347', amberLamp = M.emit(AMB, 3.2), core = M.emit(ACCENT, 1.6);
  const P = power(L), nc = { dirt: 0, cast: false };
  L.seed(523);

  // ================================================================ the hall across the back
  const HX0 = -4.55, HX1 = 4.55, HZ0 = -4.65, HZ1 = -1.95, HH = 2.5, HW = HX1 - HX0, HD = HZ1 - HZ0;
  box(HW, HH, HD, hall, 0, 0, (HZ0 + HZ1) / 2);
  // flat roof: a dark plate with a parapet, the gold chevrons painted on it
  box(HW + 0.14, 0.12, HD + 0.14, roofM, 0, HH, (HZ0 + HZ1) / 2, { dirt: 0.2 });
  for (const [w, d, x, z] of [[HW + 0.14, 0.12, 0, HZ0 - 0.01], [HW + 0.14, 0.12, 0, HZ1 + 0.01], [0.12, HD + 0.14, HX0 - 0.01, (HZ0 + HZ1) / 2], [0.12, HD + 0.14, HX1 + 0.01, (HZ0 + HZ1) / 2]])
    box(w, 0.2, d, gun, x, HH + 0.12, z, { dirt: 0 });
  // the emblem: two stacked chevrons pointing up the screen (toward the back), gold with a dark keyline, and a stencil
  const emblem = canvasTex(1024, (g, n) => {
    g.clearRect(0, 0, n, n);
    const chev = (cy, col, w) => {
      g.beginPath(); g.moveTo(n * 0.14, cy + n * 0.17); g.lineTo(n * 0.5, cy - n * 0.08); g.lineTo(n * 0.86, cy + n * 0.17);
      g.lineTo(n * 0.86, cy + n * 0.17 + w); g.lineTo(n * 0.5, cy - n * 0.08 + w); g.lineTo(n * 0.14, cy + n * 0.17 + w); g.closePath();
      g.fillStyle = col; g.fill();
    };
    for (const cy of [n * 0.2, n * 0.5]) { g.save(); g.translate(0, -10); chev(cy - 12, '#141516', n * 0.16 + 24); g.restore(); chev(cy, '#e8b130', n * 0.14); }
    // scuffs and stencil gaps so it reads as paint, not a sticker
    g.globalCompositeOperation = 'destination-out';
    L.seed(7);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + L.rnd() * 0.6})`; g.fillRect(L.rnd() * n, L.rnd() * n, 2 + L.rnd() * 9, 2 + L.rnd() * 5); }
    for (const x of [0.32, 0.68]) g.fillRect(n * x - 6, 0, 12, n);
    g.globalCompositeOperation = 'source-over';
  });
  const emM = new THREE.MeshStandardMaterial({ map: emblem, alphaTest: 0.45, roughness: 0.6, metalness: 0.2 });
  { const geo = new THREE.PlaneGeometry(HD * 1.55, HD * 0.98); geo.rotateX(-Math.PI / 2); mesh(geo, emM, 0, HH + 0.125, (HZ0 + HZ1) / 2 + 0.02, { cast: false, dirt: 0 }); }
  // roof plant: a vent box and an extractor at the right, a hatch at the left
  box(0.9, 0.35, 0.7, M.paint('#8a8f94', { rivets: false }), 3.55, HH + 0.12, HZ0 + 0.75);
  cyl(0.26, 0.1, M.dark, 3.55, HH + 0.47, HZ0 + 0.75, { seg: 20, dirt: 0 });
  box(0.7, 0.2, 0.6, gun, -3.6, HH + 0.12, HZ0 + 0.7, { dirt: 0 });
  // front face: a wide open door in a hazard frame (shutter rolled up), lit inside; windows either side
  const DW = 3.6, DH = 2.0, FZ = HZ1 + 0.005;
  box(DW, DH, 0.9, M.plain('#121416', 0.9), 0, 0, HZ1 - 0.42, { cast: false, dirt: 0 });                              // the opening
  const inner = new THREE.MeshStandardMaterial({ color: '#2a1a10', emissive: AMB, emissiveIntensity: 0.35, roughness: 0.5 }); inner.userData.glow = '#6a3a10';
  box(DW - 0.2, DH - 0.15, 0.05, inner, 0, 0, HZ1 - 0.86, { cast: false, dirt: 0 });                                   // the lit back of the hall
  for (const s of [-1, 1]) box(0.22, DH + 0.18, 0.16, M.hazard, s * (DW / 2 + 0.11), 0, FZ + 0.06, { dirt: 0 });
  box(DW + 0.44, 0.22, 0.16, M.hazard, 0, DH, FZ + 0.06, { dirt: 0 });
  hcyl(0.16, DW + 0.2, M.ribbed('#7b8086', { period: 12 }), 0, DH + 0.36, FZ + 0.1, { axis: 'x' });                // rolled shutter
  box(DW + 0.3, 0.06, 0.05, P.glow, 0, DH + 0.6, FZ + 0.1, nc);                                                     // team strip over the door
  for (const s of [-1, 1]) {
    P.windows(1.6, 0.5, s * 3.25, 1.35, FZ + 0.02, 0, 4);
    box(0.8, 0.12, 0.06, M.emit('#e8b130', 1.4), s * 3.25, 0.7, FZ + 0.03, nc);                                     // painted Mk bars
  }
  pointLight(AMB, 4, 0, 1.2, HZ1 + 0.2, 4);
  box(HW - 0.2, 0.06, 0.06, P.glow, 0, HH + 0.33, HZ1 + 0.03, nc);                                                  // team strip along the roof edge
  ao(0, HZ1 + 0.3, HW, 0.6, 0.4);

  // ================================================================ the refit bay floor and cradle
  const CX = 0, CZ = 0.75;
  box(8.6, 0.06, 4.6, M.plain('#2b2e31', 0.85), 0, 0, 0.55, { cast: false, dirt: 0 });                              // bay floor plate
  for (const s of [-1, 1]) box(8.6, 0.02, 0.16, M.hazard, 0, 0.06, 0.55 + s * 2.22, nc);
  // crane rails along z, either side
  for (const s of [-1, 1]) { box(0.3, 0.08, 4.9, gun, s * 4.18, 0.06, 0.5, { dirt: 0 }); box(0.1, 0.06, 4.9, M.chrome, s * 4.18, 0.14, 0.5, nc); }
  // the cradle: a low steel bed with four yellow screw-jacks holding the hull up
  box(4.2, 0.28, 2.3, gun, CX, 0.06, CZ, { dirt: 0.25 });
  box(3.9, 0.05, 0.08, P.glow, CX, 0.3, CZ + 1.17, nc);                                                             // team status strip
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = CX + sx * 1.25, z = CZ + sz * 0.62;
    box(0.36, 0.08, 0.36, yel, x, 0.34, z, { dirt: 0.1 });
    cyl(0.09, 0.36, M.chrome, x, 0.42, z, { seg: 12, dirt: 0 });
    box(0.3, 0.06, 0.3, yel, x, 0.76, z, { dirt: 0 });
  }
  ao(CX, CZ, 4.4, 2.6, 0.45);

  // ---- the warbot hull on the cradle (facing +x), tracks off, its skirt panels lifted off and a side hatch open
  const hy = 0.82;
  const wedge = (pts, y0, h, mat, o = {}) => {
    const s = new THREE.Shape(); pts.forEach(([x, z], i) => i ? s.lineTo(x, -z) : s.moveTo(x, -z));
    const bev = Math.min(0.06, h / 3);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, h - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2); g.translate(0, y0 + bev, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
    return mesh(g, mat, CX, 0, CZ, { dirt: 0.2, dirtH: 1.2, ...o });
  };
  wedge([[1.95, 0], [1.3, -0.82], [-1.6, -0.86], [-1.85, -0.64], [-1.85, 0.64], [-1.6, 0.86], [1.3, 0.82]], hy, 0.5, prime);
  wedge([[1.8, 0], [1.24, -0.62], [0.4, -0.62], [0.4, 0.62], [1.24, 0.62]], hy + 0.5, 0.06, deck);
  wedge([[-0.25, -0.7], [-1.65, -0.7], [-1.65, 0.7], [-0.25, 0.7]], hy + 0.5, 0.05, M.plain('#1d1f22', 0.8));      // the empty turret ring
  hoop(0.48, 0.05, M.chrome, CX - 0.85, hy + 0.57, CZ, { cast: false });
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; box(0.08, 0.1, 0.08, gun, CX - 0.85 + Math.cos(a) * 0.4, hy + 0.55, CZ + Math.sin(a) * 0.4, nc); }
  // inside the open ring: the core and its bundles, glowing (the refit's power coupling)
  cyl(0.2, 0.12, core, CX - 0.85, hy + 0.5, CZ, { seg: 20, cast: false, dirt: 0 });
  for (const z of [-0.3, 0.3]) pipe([[CX - 0.85, hy + 0.55, CZ], [CX - 1.3, hy + 0.56, CZ + z]], 0.04, M.dark);
  // nose sensor slit, dark (unpowered) and an open side hatch on the near face
  box(0.08, 0.1, 0.7, M.plain('#0b0c0d', 0.4, 0.5), CX + 1.88, hy + 0.25, CZ, nc);
  box(1.0, 0.32, 0.05, M.plain('#121416', 0.9), CX - 0.2, hy + 0.1, CZ + 0.85, nc);
  mesh(new THREE.BoxGeometry(1.0, 0.04, 0.32), olive, CX - 0.2, hy + 0.02, CZ + 1.03, { rx: 0.2, dirt: 0.2 });         // hatch, swung down
  for (const x of [-0.55, -0.25, 0.05]) pipe([[CX + x, hy + 0.12, CZ + 0.84], [CX + x + 0.1, hy + 0.3, CZ + 0.84], [CX + x + 0.1, hy + 0.3, CZ + 0.6]], 0.03, M.chrome);
  // a lifted skirt panel leaning on the cradle
  mesh(new THREE.BoxGeometry(2.6, 0.05, 0.42), M.paint('#3a4046'), CX - 0.1, 0.55, CZ - 1.32, { rx: -1.0, dirt: 0.3 });

  // ================================================================ the portal gantry crane
  const GY = 3.9, GZ = 0.95, LZ = [0.15, 1.75];
  for (const s of [-1, 1]) {
    const x = s * 4.18;
    box(0.5, 0.36, 2.2, gun, x, 0.14, GZ, { dirt: 0.3 });                                                            // the bogie on its rail
    for (const z of [GZ - 0.8, GZ + 0.8]) hcyl(0.16, 0.52, M.dark, x, 0.3, z, { axis: 'x' });
    for (const z of LZ) beam([x, 0.5, z], [x, GY, (LZ[0] + LZ[1]) / 2], 0.24, 0.24, yel);                            // A-frame legs
    box(0.28, 0.24, 1.2, yel, x, 1.6, GZ, { dirt: 0 });                                                               // tie between the legs
    box(0.18, 0.18, 0.18, amberLamp, x, 0.6, GZ + 1.1, nc);                                // travel warning lamp
  }
  // the girder: a deep box beam in hazard stripes, with a dark top and a walkway rail along the back
  box(8.9, 0.7, 0.62, M.hazard, 0, GY - 0.15, GZ, { dirt: 0.1 });
  box(8.9, 0.06, 0.66, gun, 0, GY + 0.55, GZ, { dirt: 0 });
  box(8.9, 0.07, 0.06, gun, 0, GY + 0.95, GZ - 0.3, { dirt: 0 });
  for (let x = -4.2; x <= 4.21; x += 1.05) box(0.05, 0.4, 0.05, gun, x, GY + 0.6, GZ - 0.3, { dirt: 0 });
  // the cab at the left end, its windows lit, a team strip and beacon
  box(0.9, 0.7, 0.75, M.paint('#c9c5ba', { rivets: false }), -3.5, GY - 0.75, GZ + 0.05, { dirt: 0.2 });
  box(0.7, 0.3, 0.04, P.warm, -3.5, GY - 0.48, GZ + 0.44, nc);
  box(0.9, 0.05, 0.05, P.glow, -3.5, GY - 0.05, GZ + 0.43, nc);
  P.beacon(4.3, GY + 0.72, GZ);
  P.beacon(-4.3, GY + 0.72, GZ, AMB);
  // amber work lamps under the girder, hanging over the bay
  for (const x of [-2.2, 2.2]) {
    box(0.08, 0.25, 0.08, gun, x, GY - 0.25, GZ + 0.2, { dirt: 0 });
    box(0.5, 0.14, 0.32, P.steelD, x, GY - 0.4, GZ + 0.2, { dirt: 0 });
    box(0.42, 0.04, 0.26, amberLamp, x, GY - 0.43, GZ + 0.2, nc);
    pointLight(AMB, 6, x, GY - 1.0, GZ + 0.3, 5.5);
  }
  // the trolley and hoist over the hull's turret ring, lowering the railgun turret back on
  const TX = CX - 0.85, TY = 2.55;
  box(0.9, 0.42, 0.82, M.paint('#5a6066', { rivets: false }), TX, GY - 0.42, GZ, { dirt: 0 });
  box(0.5, 0.05, 0.05, P.glow, TX, GY - 0.3, GZ + 0.42, nc);
  for (const dx of [-0.12, 0.12]) cyl(0.03, GY - 0.42 - (TY + 0.7), M.steel, TX + dx, TY + 0.7, GZ - 0.1 + 0 * dx, { seg: 8, dirt: 0 });
  box(0.42, 0.22, 0.32, yel, TX, TY + 0.55, GZ - 0.1, { dirt: 0 });                                                  // hook block
  for (const [dx, dz] of [[-0.45, -0.35], [0.45, -0.35], [-0.45, 0.35], [0.45, 0.35]]) beam([TX, TY + 0.55, GZ - 0.1], [TX + dx, TY + 0.32, CZ + dz], 0.025, 0.025, M.steel);
  // the turret: a low armoured head with the twin rails and their coil rings (unlit: it is being fitted)
  const tg = group(TX, TY, CZ);
  const ts = new THREE.Shape(); [[0.62, -0.5], [0.62, 0.5], [-0.35, 0.62], [-0.7, 0.35], [-0.7, -0.35], [-0.35, -0.62]].forEach(([x, z], i) => i ? ts.lineTo(x, z) : ts.moveTo(x, z));
  const tgeo = new THREE.ExtrudeGeometry(ts, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }); tgeo.rotateX(Math.PI / 2); tgeo.translate(0, 0.3, 0);
  mesh(tgeo, M.paint('#3a4046'), 0, 0, 0, { parent: tg, dirt: 0.15 });
  box(0.06, 0.05, 0.7, P.glow, 0.66, 0.2, 0, { parent: tg, ...nc });                                                 // its sensor strip
  for (const z of [-0.13, 0.13]) {
    hcyl(0.075, 1.9, M.plain('#7a8188', 0.35, 0.8), 1.45, 0.2, z, { axis: 'x', parent: tg });
    for (const x of [0.85, 1.25, 1.65]) hcyl(0.12, 0.08, M.chrome, x, 0.2, z, { axis: 'x', parent: tg });
  }
  // ================================================================ fitting arms
  const armAt = (S, E, W, T, hot) => {
    cyl(0.36, 0.22, gun, S[0], 0, S[2], { seg: 24 }); cyl(0.28, 0.4, arm, S[0], 0.22, S[2], { seg: 24, dirt: 0.2 });
    hoop(0.29, 0.035, P.glow, S[0], 0.55, S[2], { cast: false });
    sphere(0.22, arm, ...S, { dirt: 0 }); sphere(0.17, arm, ...E, { dirt: 0 }); sphere(0.12, gun, ...W, { dirt: 0 });
    beam(S, E, 0.26, 0.28, arm); beam(E, W, 0.2, 0.2, arm); beam(W, T, 0.08, 0.08, M.dark);
    cyl(0.06, 0.16, M.chrome, T[0], T[1], T[2], { seg: 10, dirt: 0 });
    if (!hot) { for (const s of [-1, 1]) beam(T, [T[0] + 0.12 * s, T[1] - 0.18, T[2] + 0.1], 0.05, 0.05, M.chrome); return; }
    const spark = M.emit('#fff1d6', 7); spark.userData.glow = '#ffd9a0';
    sphere(0.12, spark, T[0], T[1], T[2], { cast: false });
    const streak = M.emit('#ffc46b', 5);
    L.seed(91);
    for (let k = 0; k < 12; k++) {
      const a = L.rnd() * Math.PI * 2, up = -0.2 + L.rnd() * 0.6, len = 0.3 + L.rnd() * 0.45;
      const d = [Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)];
      beam([T[0] + d[0] * 0.07, T[1] + d[1] * 0.07, T[2] + d[2] * 0.07], [T[0] + d[0] * len, T[1] + d[1] * len, T[2] + d[2] * len], 0.03, 0.03, streak, { cast: false });
    }
    pointLight('#ffb466', 8, T[0], T[1] + 0.35, T[2] + 0.3, 4);
  };
  armAt([2.75, 0.75, 2.45], [2.95, 2.05, 1.75], [2.35, 1.9, 1.35], [1.95, 1.45, 1.3], true);      // welding at the hull's flank
  armAt([-2.95, 0.75, 2.45], [-3.15, 2.0, 1.6], [-2.45, 1.85, 1.15], [-2.0, 1.5, 0.95], false);   // fitting a plate at the stern
  box(0.5, 0.04, 0.6, M.paint('#7d8a74'), -2.05, 1.28, 0.95, { dirt: 0.2 });

  // ================================================================ the apron: parts, spares, power
  // crates of parts (front left), stencilled lids
  const crate = M.paint('#6b6a4a'), lid = M.paint('#4f5a3a', { rivets: false });
  for (const [x, z, h, r] of [[-3.95, 3.55, 0.6, 0], [-3.25, 3.6, 0.6, 0.06], [-3.6, 4.25, 0.55, -0.05], [-3.6, 3.6, 0.5, 0.1]]) {
    if (h === 0.5) { box(0.62, 0.45, 0.55, crate, x, 0.6, z, { ry: r }); box(0.64, 0.05, 0.57, lid, x, 1.05, z, { ry: r, dirt: 0 }); continue; }
    box(0.66, h, 0.6, crate, x, 0, z, { ry: r }); box(0.68, 0.05, 0.62, lid, x, h, z, { ry: r, dirt: 0 });
    box(0.3, 0.02, 0.08, M.emit('#e8b130', 0.6), x, h + 0.05, z, { ry: r, ...nc });
  }
  ao(-3.6, 3.85, 1.6, 1.3, 0.45);
  // a rack of spare rails and coil rings (front right)
  const rx = 3.25, rz = 3.75;
  for (const x of [rx - 1.0, rx + 1.0]) { box(0.12, 0.85, 0.7, yel, x, 0, rz); }
  for (let k = 0; k < 3; k++) hcyl(0.07, 2.2, M.plain('#23272b', 0.4, 0.7), rx, 0.35 + k * 0.2, rz - 0.18 + k * 0.05, { axis: 'x' });
  for (let k = 0; k < 2; k++) hcyl(0.07, 2.2, M.plain('#23272b', 0.4, 0.7), rx, 0.45 + k * 0.2, rz + 0.2, { axis: 'x' });
  for (const [x, z] of [[2.35, 4.45], [2.75, 4.5], [3.15, 4.45]]) hcyl(0.17, 0.1, M.chrome, x, 0.17, z, { axis: 'x' });
  ao(rx, rz, 2.3, 1.0, 0.45);
  // transformer and junction box (centre front), cabled to the cradle
  const qx = -1.25, qz = 3.85;
  box(1.35, 0.06, 1.0, P.dark, qx, 0, qz, { dirt: 0, cast: false });
  for (const [w, d, x, z] of [[1.35, 0.07, qx, qz - 0.5], [1.35, 0.07, qx, qz + 0.5], [0.07, 1.0, qx - 0.67, qz], [0.07, 1.0, qx + 0.67, qz]]) box(w, 0.07, d, M.hazard, x, 0, z, nc);
  P.transformer(qx, qz, 0);
  P.junction(0.35, 3.95, 0);
  P.cable([qx + 0.28, 1.17, qz], [0.45, 0.92, 3.9], 0.3, 8);
  P.conduit([[0.35, 0.25, 3.72], [0.35, 0.25, 2.05]], 0.05);
  // a control desk beside the bay, its screen in the team colour
  box(0.75, 0.9, 0.45, gun, 1.3, 0, 3.4);
  mesh(new THREE.PlaneGeometry(0.6, 0.3), P.glowSoft, 1.3, 0.78, 3.63, { rx: -0.5, cast: false, dirt: 0 });
  ao(1.3, 3.4, 0.8, 0.5, 0.4);
  // floodlights on the front corners
  P.flood(-4.55, 2.85, 2.2, 0.5);
  P.flood(4.55, 2.85, 2.2, -0.5);
  L.mark('arm', 1.95, 1.45, 1.3);           // the welding tip (the game's working sparks)
  L.mark('hook', TX, TY + 0.55, GZ - 0.1);  // the hoist's hook block
}

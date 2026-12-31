// Crystal tap: violet crystal cluster gripped by a clamp pylon, energy conduits to a storage tank and capacitor bank.
// Powered realism: a lights-and-electricity layer from b/powerkit.js (team-colour strips round the clamp frame, up the
// front columns and on the tank, bank and kiosk, a transformer yard with a junction box and a high-voltage line up to
// the frame, floodlights, status lights, amber obstruction beacons). Its lights are team-coloured: render one image per
// team. Base render only.
import { power } from './powerkit.js';
import { loop, litMat } from './worklib.js';
export default function (L) {
  const W = loop(L); // (the working loop's moving parts: ?part=work&f=k&n=N, and ?part=base without them; ART_GUIDE Batch 84)
  const { box, cyl, hcyl, beam, pipe, hoop, lamp, pointLight, ao, mesh, crystal, rnd, M, THREE, ACCENT, ladder } = L;
  const gun = M.paint('#50565c'), warm = M.paint('#8c8579'), off = M.paint('#c2bcaf');
  const cry = M.crystal('#5440e6', '#2f22a0', 0.3), conduit = M.emit(ACCENT, 2.0);
  L.seed(41);
  const cx = -0.4, cz = -0.9;

  // octagonal collar and the crystal cluster
  cyl(2.0, 0.5, M.concrete, cx, 0, cz, { seg: 8, ry: Math.PI / 8 }); ao(cx, cz, 4.0, 4.0, 0.5);
  hoop(1.62, 0.07, M.hazard, cx, 0.52, cz);
  crystal(0.72, 4.1, 1.2, cry, cx, 0.4, cz, 0, 0);
  crystal(0.48, 2.7, 0.8, cry, cx - 0.6, 0.4, cz + 0.3, 0.15, 0.45);
  crystal(0.44, 2.4, 0.7, cry, cx + 0.65, 0.4, cz + 0.2, 0.2, -0.5);
  crystal(0.34, 1.6, 0.55, cry, cx + 0.1, 0.4, cz + 0.7, 0.6, -0.1);
  crystal(0.32, 1.4, 0.5, cry, cx - 0.2, 0.4, cz - 0.65, -0.55, 0.2);
  pointLight(ACCENT, 6, cx, 2.4, cz + 1.6, 6);

  // clamp pylon: four columns, top frame, hydraulic clamp arms at two heights
  const P = 1.75, H = 6.0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    box(0.36, H, 0.36, gun, cx + sx * P, 0.5, cz + sz * P);
    box(0.5, 0.2, 0.5, M.hazard, cx + sx * P, 0.5, cz + sz * P, { dirt: 0 });
    for (const y of [2.2, 3.9]) {
      const a = [cx + sx * (P - 0.15), y, cz + sz * (P - 0.15)], b = [cx + sx * 0.72, y, cz + sz * 0.72];
      beam(a, [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], 0.3, 0.3, warm);
      beam([(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], b, 0.15, 0.15, M.chrome);
      box(0.32, 0.4, 0.32, M.steel, b[0], y - 0.2, b[2], { dirt: 0 });
    }
  }
  for (const s of [-1, 1]) { box(2 * P + 0.4, 0.32, 0.36, gun, cx, H + 0.5, cz + s * P, { dirt: 0 }); box(0.36, 0.32, 2 * P + 0.4, gun, cx + s * P, H + 0.5, cz, { dirt: 0 }); }
  box(2 * P + 0.4, 0.12, 0.08, M.hazard, cx, H + 0.6, cz + P + 0.2, { dirt: 0 });
  hoop(1.0, 0.11, M.emit(ACCENT, 1.4), cx, H + 0.25, cz, { cast: false });
  if (W.on) {
    for (let i = 0; i < 3; i++) { // rings of light drawn up the crystal into the frame's own ring
      const t = W.fr(W.u + i / 3), e = Math.sin(Math.PI * t); W.mv(hoop(1.25 - 0.3 * t, 0.035 + 0.03 * e, litMat(L, '#c9bcff', 3, 0.15 + 1.25 * e), cx, 1.0 + (H - 0.75) * t, cz, { cast: false }));
    }
    W.mv(hoop(1.0, 0.13, litMat(L, ACCENT, 2.6, 0.7 + 0.6 * Math.max(0, W.sin(3, 0.1))), cx, H + 0.25, cz, { cast: false }));
  }
  beam([cx - P, H + 0.66, cz], [cx + P, H + 0.66, cz], 0.18, 0.18, M.steel);
  ladder(cx + P + 0.3, 0.5, H + 0.5, cz + 0.6, { ry: Math.PI / 2 });

  // storage tank (front right) and capacitor bank (front left), linked by glowing conduits
  const tx = 2.9, tz = 2.4;
  for (const dx of [-0.8, 0.8]) box(0.3, 0.6, 1.3, M.steel, tx + dx, 0, tz);
  hcyl(0.85, 2.6, off, tx, 1.25, tz, { axis: 'x' }); ao(tx, tz, 2.8, 1.8, 0.5);
  for (const dx of [-0.9, 0, 0.9]) L.hoop(0.87, 0.05, M.steel, tx + dx, 1.25, tz).rotation.set(0, 0, Math.PI / 2);
  box(0.8, 0.1, 0.06, M.hazard, tx, 1.2, tz + 0.86, { dirt: 0 });
  pipe([[cx + 0.8, 0.3, cz + 1.7], [cx + 0.8, 0.3, tz], [tx - 1.3, 0.3, tz], [tx - 1.3, 1.25, tz]], 0.13, conduit);
  const bx = -3.3, bz = 2.1;
  for (const dz of [-0.7, 0.7]) { box(1.6, 1.5, 1.0, gun, bx, 0, bz + dz); box(1.0, 0.18, 0.04, M.emit(ACCENT, 2.2), bx, 1.0, bz + dz + 0.51, { cast: false }); box(1.0, 0.18, 0.04, M.emit(ACCENT, 2.2), bx, 0.6, bz + dz + 0.51, { cast: false }); }
  box(1.8, 0.14, 2.6, warm, bx, 1.5, bz, { dirt: 0 }); ao(bx, bz, 1.6, 2.4, 0.5);
  pipe([[cx - 0.8, 0.3, cz + 1.7], [cx - 0.8, 0.3, bz - 0.7], [bx + 0.8, 0.3, bz - 0.7]], 0.12, conduit);
  pipe([[cx - 1.9, 0.25, cz - 1.9], [-3.9, 0.25, cz - 1.9], [-3.9, 0.25, bz - 1.2]], 0.15, M.steel);
  if (W.on) { // charges running down the conduits, to the tank and to the capacitors, whose lights fill up
    const run = (P, k, s) => { const len = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1], p[2] - P[i][2])), all = len.reduce((a, b) => a + b);
      for (let i = 0; i < k; i++) { let d = W.fr(W.u + i / k) * all, j = 0; while (j < len.length - 1 && d > len[j]) d -= len[j++]; const v = d / len[j], p = P[j].map((c, m) => c + (P[j + 1][m] - c) * v); W.mv(L.sphere(s, litMat(L, '#ffffff', 3.4, 1.4), ...p, { cast: false, dirt: 0 })); } };
    run([[cx + 0.8, 0.3, cz + 1.7], [cx + 0.8, 0.3, tz], [tx - 1.3, 0.3, tz], [tx - 1.3, 1.25, tz]], 3, 0.2);
    run([[cx - 0.8, 0.3, cz + 1.7], [cx - 0.8, 0.3, bz - 0.7], [bx + 0.8, 0.3, bz - 0.7]], 2, 0.19);
    [[0.6, -0.7], [0.6, 0.7], [1.0, -0.7], [1.0, 0.7]].forEach(([y, dz], i) => { const on = W.u * 5 > i + 0.5 ? 1.5 : 0.2; W.mv(box(1.0, 0.18, 0.05, litMat(L, '#ddd4ff', 2.6, on), bx, y, bz + dz + 0.52, { cast: false, dirt: 0 })); });
  }
  // control kiosk (back right)
  box(1.3, 1.6, 1.1, off, 2.9, 0, -3.1); box(1.4, 0.12, 1.2, gun, 2.9, 1.6, -3.1, { dirt: 0 }); ao(2.9, -3.1, 1.3, 1.1, 0.5);
  box(0.7, 0.35, 0.05, M.emit(ACCENT, 1.2), 2.9, 0.95, -2.53, { cast: false });
  // ================================================================ power layer (lights and electricity), base render only
  const PART = new URLSearchParams(location.search).get('part');
  if (!PART || PART === 'base') {
    const K = power(L), nc = { dirt: 0, cast: false };
    // team light strips: round the top of the clamp frame, up the front columns' outer edges, the tank's end rims,
    // the capacitor bank's eaves and the kiosk's eave
    K.strip(2 * P + 0.4, cx, H + 0.8, cz + P + 0.19); K.strip(2 * P + 0.4, cx, H + 0.8, cz - P - 0.19);
    for (const s of [-1, 1]) K.strip(2 * P + 0.4, cx + s * (P + 0.19), H + 0.8, cz, Math.PI / 2);
    for (const s of [-1, 1]) box(0.05, H - 0.9, 0.05, K.glow, cx + s * (P + 0.16), 0.75, cz + P + 0.19, nc);
    for (const s of [-1, 1]) L.hoop(0.87, 0.03, K.glow, tx + s * 1.28, 1.25, tz, { cast: false }).rotation.set(0, 0, Math.PI / 2);
    K.strip(1.8, bx, 1.6, bz + 1.32); K.strip(2.6, bx + 0.92, 1.6, bz, Math.PI / 2);
    K.strip(1.4, 2.9, 1.69, -2.48);
    // the kiosk: a lit door with a lamp over it
    box(0.36, 0.86, 0.04, K.steelD, 2.35, 0, -2.53, { dirt: 0.3 }); box(0.28, 0.4, 0.03, K.warm, 2.35, 0.4, -2.51, nc);
    box(0.14, 0.05, 0.05, K.white, 2.35, 1.0, -2.51, nc);
    // transformer yard on the right between the kiosk and the tank: junction box, conduit to the pylon's foot, and
    // a high-voltage line from the transformer up to a bushing on the clamp frame
    const qx = 3.45, qz = -0.95;
    box(1.25, 0.03, 1.05, K.dark, qx, 0, qz, { dirt: 0, cast: false });
    for (const [w, d, x, z] of [[1.25, 0.08, qx, qz - 0.52], [1.25, 0.08, qx, qz + 0.52], [0.08, 1.05, qx - 0.62, qz], [0.08, 1.05, qx + 0.62, qz]]) box(w, 0.04, d, M.hazard, x, 0, z, { dirt: 0, cast: false });
    K.transformer(qx, qz, 0);
    K.junction(2.45, -1.95, 0);
    K.conduit([[qx - 0.45, 0.14, qz - 0.2], [2.45, 0.14, qz - 0.2], [2.45, 0.14, -1.73]], 0.05);
    K.conduit([[2.17, 0.14, -1.95], [cx + P + 0.2, 0.14, -1.95], [cx + P + 0.2, 0.14, cz - P + 0.2]], 0.05);
    box(0.14, 0.26, 0.5, K.steelD, cx + P + 0.25, H + 0.2, cz, { dirt: 0 });
    for (const dz of [-0.16, 0.16]) cyl(0.035, 0.18, M.plain('#c9c2b0', 0.4, 0.1), cx + P + 0.36, H + 0.46, cz + dz, { seg: 8, dirt: 0 });
    K.cable([qx - 0.28, 1.17, qz], [cx + P + 0.36, H + 0.62, cz - 0.16], 0.4);
    K.cable([qx, 1.17, qz], [cx + P + 0.36, H + 0.62, cz + 0.16], 0.45);
    // floodlights at the front left and back left, lit status panel on the capacitor bank
    K.flood(-1.95, 3.75, 2.4, 0.45);
    K.flood(-4.35, -1.4, 2.6, 0.5);
    for (const dz of [-0.7, 0.7]) for (const [k, m] of [[-0.3, K.green], [0, K.amber], [0.3, K.glow]]) box(0.07, 0.07, 0.03, m, bx + k, 1.3, bz + dz + 0.52, nc);
    // amber obstruction beacons on the frame's corners, team beacons on the kiosk and the capacitor bank
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.beacon(cx + sx * P, H + 0.9, cz + sz * P, '#ffb347');
    K.beacon(3.3, 1.8, -3.4); K.beacon(bx - 0.6, 1.72, bz - 1.0);
  }
  // ---------------------------------------------------------------- end of power layer
  W.done();
}

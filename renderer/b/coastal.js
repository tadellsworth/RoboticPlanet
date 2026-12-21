// The Coastal Battery: design options for a heavy shore gun that outranges the Destroyer, guarding Ports and landing
// beaches. One tile on the shared pad, in the buildings' 57-degree view, rendered in layers like the Flak Gun:
//   ?part=base             the emplacement with its turntable EMPTY; its front (+z, the bottom of the picture) is the
//                          sea face: a revetment that runs down off the pad's front edge onto the water tile below
//   ?part=head&rot=k&n=N   the gun alone, turned to heading k of N (0 = right, then clockwise seen from above); no team
//                          colour on the head (as the Flak Gun's, Mortar Pit's and Keep's), the turntable centre fixed
//   ?part=flash&rot=k&n=N  the muzzle blast alone at that heading's muzzle (as mortar-flash-0..15)
//   &dmg=1                 (base) battle damage: scorched, chipped, rubble, a light out
//   ?v=a  "Shard": a low faceted casemate with a stepped sea wall of angled concrete; a faceted gun house, one very
//         long barrel
//   ?v=b  "Workhorse": an open gun pit: a concrete ring wall topped with sandbags, ready lockers, a shell hoist and a
//         lattice rangefinder tower; boulder riprap down to the water; a box-shielded gun on a pedestal, a muzzle brake
//   ?v=c  "Rampart": a stepped armoured fortress block with a buttressed sea wall and wave breakers; a heavy armoured
//         drum with two barrels
// Marks: base: pivot; head: muzzle, pivot; flash: muzzle.
import { bagArc } from './milkit.js';
import { power } from './powerkit.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export default function (L) {
  const { box, cyl, hcyl, beam, mesh, sphere, group, mark, ao, pointLight, M, THREE, TEAM } = L;
  const p = new URLSearchParams(location.search), part = p.get('part') || 'base', rot = +(p.get('rot') || 0), n = +(p.get('n') || 16);
  const v = p.get('v') || 'a', dmg = +(p.get('dmg') || 0);
  L.seed(v === 'a' ? 611 : v === 'b' ? 622 : 633);
  const P = power(L), nc = { dirt: 0, cast: false };
  const NB = L.TOD === 'night' ? 2.2 : L.TOD === 'evening' ? 1.6 : 1;
  const team = M.paint(TEAM, { rivets: false });
  const dark = M.paint('#24292e', { rivets: false }), steel = M.plain('#6a7178', 0.35, 0.8);
  const gunM = { a: M.plain('#555e66', 0.6, 0.25), b: M.paint('#6e756b', { rivets: true }), c: M.paint('#4f555b', { panelW: 128, panelH: 128 }) }[v];
  const concA = M.plain('#8d8a84', 0.85, 0), concDk = M.plain('#5c5d5f', 0.8, 0.1);
  function convex(pts, mat, o = {}) {
    const g = new ConvexGeometry(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const q = g.attributes.position, uv = new Float32Array(q.count * 2);
    for (let i = 0; i < q.count; i++) { uv[i * 2] = (q.getX(i) + q.getZ(i) * 0.7) / 2; uv[i * 2 + 1] = (q.getY(i) + q.getZ(i) * 0.7) / 2; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return mesh(g, mat, 0, 0, 0, o);
  }
  // an octagon-ish chamfered block: plan half sizes hx, hz at y0 shrinking to tx, tz at y1
  const slab = (cx, cz, hx, hz, c, y0, y1, tx, tz, tc, mat, o = {}) => {
    const ring = (x, z, k, y) => [[-x + k, y, -z], [x - k, y, -z], [x, y, -z + k], [x, y, z - k], [x - k, y, z], [-x + k, y, z], [-x, y, z - k], [-x, y, -z + k]].map(([a, b, d]) => [a + cx, b, d + cz]);
    return convex([...ring(hx, hz, c, y0), ...ring(tx, tz, tc, y1)], mat, o);
  };

  // ---------------------------------------------------------------- layout per look
  const cz = { a: -0.6, b: -0.4, c: -0.9 }[v];               // the turntable's centre (z)
  const RY = { a: 1.55, b: 0.42, c: 2.35 }[v];               // its height
  const base = group(0, 0, 0, 0), B = { parent: base };

  // ---- the sea face: whatever the look, it runs off the pad's front edge and down to the water line
  // The pad stops 1.15 short of the tile's front edge (z 3.85); the sea face fills the strip, sloping down to the water
  // line at z 5 (the frame ends just under the pad's front edge, so nothing may hang further out).
  { L.hidePad(); const k0 = L.getRoot().children.length; L.longPad(10, 8.85); for (const o of L.getRoot().children.slice(k0)) o.position.z -= 0.575; }
  if (v === 'a') {
    // angled concrete wave panels sloping down to the water line, a dark joint between each
    for (let k = 0; k < 7; k++) {
      const x = -4.3 + k * 1.43;
      convex([[x - 0.68, -0.62, 5.08], [x + 0.68, -0.62, 5.08], [x - 0.68, 0.16, 3.85], [x + 0.68, 0.16, 3.85], [x - 0.68, -0.62, 3.85], [x + 0.68, -0.62, 3.85], [x - 0.6, -0.45, 5.0], [x + 0.6, -0.45, 5.0]], concA, { ...B, dirt: 0.3 });
    }
    box(10.0, 0.04, 0.08, P.glow, 0, 0.16, 3.83, { ...B, ...nc });
  } else if (v === 'b') {
    // boulder riprap tumbling down over the front edge to the water
    box(10.0, 0.22, 0.3, M.concrete, 0, -0.1, 3.75, { ...B, dirtH: 0.2 });
    { const g = new THREE.PlaneGeometry(10, 1.6); g.rotateX(-Math.PI / 2 + 0.6); mesh(g, M.rough('#5f5a50'), 0, -0.35, 4.45, { ...B, cast: false }); }
    for (let k = 0; k < 90; k++) {
      const x = -4.9 + L.rnd() * 9.8, z = 3.95 + L.rnd() * 1.05, r = 0.24 + L.rnd() * 0.26, y = -0.05 - (z - 3.95) * 0.55 - r * 0.1;
      const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, 0.7, 1);
      mesh(g, M.rough(['#7d776c', '#8c8579', '#6c665d'][k % 3]), x, y, z, { ...B, rx: L.rnd() * 3, ry: L.rnd() * 3 });
    }
  } else {
    // a vertical sea wall with buttresses along the front, a hazard cope, wave-breaker blocks (tetrapods) at its foot
    box(10.0, 0.75, 0.6, concA, 0, -0.6, 4.15, { ...B, dirtH: 0.8 });
    box(10.0, 0.1, 0.62, concDk, 0, 0.15, 4.15, { ...B, dirt: 0.3 }); box(10.0, 0.02, 0.1, M.hazard, 0, 0.25, 3.92, { ...B, dirt: 0 });
    for (let k = 0; k < 6; k++) box(0.45, 0.6, 0.4, concA, -4.2 + k * 1.68, -0.6, 4.62, { ...B, dirtH: 0.6 });
    { const g = new THREE.PlaneGeometry(10, 0.8); g.rotateX(-Math.PI / 2); mesh(g, M.rough('#3e4a4e'), 0, -0.6, 4.6, { ...B, cast: false }); }
    for (let k = 0; k < 11; k++) {
      const x = -4.5 + k * 0.9 + L.rnd() * 0.2, z = 4.85 + L.rnd() * 0.1;
      const t = group(x, -0.35, z, L.rnd() * 3, base);
      for (const d of [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.82], [-0.47, -0.33, -0.82]]) beam([0, 0, 0], [d[0] * 0.32, d[1] * 0.32, d[2] * 0.32], 0.15, 0.15, concA, { parent: t });
    }
  }

  // ---- the emplacement
  let pivotY = RY;
  if (v === 'a') {
    // a low faceted casemate: a broad chamfered slab with steep sloped faces, a smaller faceted crown the gun sits on,
    // a dark observation slit across the sea face, a faceted sensor mast at the back left, team creases on the edges
    slab(0, cz, 4.1, 3.4, 1.4, 0, 0.95, 3.4, 2.8, 1.2, concA, { ...B, dirt: 0.4 });
    slab(0, cz, 2.6, 2.4, 0.9, 0.95, RY, 1.9, 1.8, 0.7, concDk, { ...B, dirt: 0.25 });
    for (const s of [-1, 1]) beam([-2.3, 0.97, cz + 2.82], [2.3, 0.97, cz + 2.82], 0.06, 0.04, P.glow, { ...B, ...nc });
    beam([-2.4, 0.6, cz + 3.2], [2.4, 0.6, cz + 3.2], 0.18, 0.12, M.plain('#0d1418', 0.2, 0.6), { ...B, ...nc });
    for (let k = 0; k < 6; k++) box(0.5, 0.06, 0.05, P.warm, -2.0 + k * 0.8, 0.6, cz + 3.27, { ...B, ...nc });
    // the sensor mast: a slim faceted pyramid with a dark panel, its beacon
    convex([[-3.7, 0.9, -3.6], [-2.7, 0.9, -3.6], [-3.7, 0.9, -2.6], [-2.7, 0.9, -2.6], [-3.2, 3.6, -3.1]], concDk, { ...B });
    box(0.5, 0.5, 0.04, M.plain('#262d33', 0.3, 0.5), -3.05, 1.8, -2.82, { ...B, dirt: 0 });
    P.beacon(-3.2, 3.62, -3.1, TEAM);
    // vents and a blast door on the flanks
    box(1.0, 0.03, 0.6, M.grille('#2a2e33'), 2.4, 0.95, cz - 1.9, { ...B, dirt: 0 });
    box(0.06, 0.7, 1.0, M.ribbed('#5c6064', { period: 10 }), 4.0, 0.05, cz + 0.5, { ...B, dirt: 0.3 });
    box(0.07, 0.08, 1.1, M.hazard, 4.02, 0.78, cz + 0.5, { ...B, dirt: 0 });
  } else if (v === 'b') {
    // the open pit: a concrete ring wall with a sandbag parapet (gap at the back for the crew), a concrete floor
    cyl(3.3, 0.14, M.concrete, 0, 0, cz, { seg: 10, ry: Math.PI / 10, ...B }); ao(0, cz, 6.6, 6.6, 0.5);
    const wallM = M.concrete.clone(); wallM.side = THREE.DoubleSide;
    cyl(2.75, 0.62, wallM, 0, 0.14, cz, { seg: 10, ry: Math.PI / 10, open: true, ...B });
    cyl(2.77, 0.12, team, 0, 0.7, cz, { seg: 10, ry: Math.PI / 10, open: true, dirt: 0, ...B });
    bagArc(L, 0, cz, 3.05, 0, Math.PI * 2, 2, { lean: 0.05, mat: M.rough('#9a8763'), parent: base, skip: (a) => { const t = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return t > Math.PI * 1.38 && t < Math.PI * 1.62; } });
    // ready lockers and a shell hoist at the back right, a lattice rangefinder tower at the back left with a searchlight
    for (const [x, z] of [[2.9, cz - 2.3], [3.6, cz - 1.5]]) { box(0.8, 0.7, 0.55, M.paint('#5d6247'), x, 0, z, { ...B, ry: -0.6, dirt: 0.4 }); box(0.82, 0.04, 0.57, M.hazard, x, 0.7, z, { ...B, ry: -0.6, dirt: 0 }); }
    cyl(0.18, 1.6, M.paint('#d0a536', { rivets: false }), 2.0, 0, cz - 3.1, { seg: 14, ...B });
    beam([2.0, 1.6, cz - 3.1], [1.0, 1.9, cz - 2.2], 0.12, 0.12, M.paint('#d0a536', { rivets: false }), B);
    beam([1.0, 1.9, cz - 2.2], [1.0, 0.9, cz - 2.2], 0.02, 0.02, M.dark, B);
    const tx = -3.4, tz = cz - 2.6, th = 3.2;
    for (const [a, b] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) beam([tx + a, 0, tz + b], [tx + a * 0.45, th, tz + b * 0.45], 0.07, 0.07, steel, B);
    for (const y of [0.9, 1.8, 2.6]) { const k = 1 - y / th * 0.55; box(0.82 * k, 0.05, 0.82 * k, steel, tx, y, tz, { ...B, dirt: 0 }); }
    box(0.8, 0.45, 0.8, M.paint('#5a6066'), tx, th, tz, { ...B, dirt: 0.3 });
    hcyl(0.07, 1.4, dark, tx, th + 0.6, tz, { ...B });
    for (const s of [-1, 1]) sphere(0.1, dark, tx + s * 0.7, th + 0.6, tz, B);
    P.windows(0.6, 0.14, tx, th + 0.15, tz + 0.41, 0, 2);
    P.beacon(tx, th + 0.95, tz, TEAM);
    // a searchlight on the parapet, aimed out to sea
    cyl(0.2, 0.25, steel, -2.2, 0.75, cz + 2.0, { seg: 14, ...B }); sphere(0.14, M.emit('#fff1d6', 1.6), -2.15, 1.0, cz + 2.15, { ...B, cast: false });
    pointLight('#fff1d6', 2.5 * NB, -2.0, 1.2, cz + 2.8, 3.5);
    // the turntable on the pit floor
    pivotY = RY;
  } else {
    // two stepped chamfered tiers of concrete faced with armour plate, an armoured barbette ring on top, embrasure
    // slits in the sea face, a heavy hatch, a fire-control cupola at the back right
    slab(0, cz + 0.2, 4.3, 3.9, 1.0, 0, 1.15, 4.0, 3.6, 0.9, concA, { ...B, dirt: 0.4 });
    slab(0, cz, 3.0, 2.8, 0.8, 1.15, 2.05, 2.7, 2.5, 0.7, M.paint('#6b6e70', { panelW: 128, panelH: 128 }), { ...B, dirt: 0.3 });
    cyl(1.95, RY - 2.05, gunM, 0, 2.05, cz, { seg: 36, ...B, dirt: 0.3 });
    for (let k = 0; k < 4; k++) { beam([-2.6 + k * 1.75, 0.7, cz + 4.12], [-1.9 + k * 1.75, 0.7, cz + 4.12], 0.12, 0.14, M.plain('#0d1418', 0.2, 0.6), { ...B, ...nc }); box(0.45, 0.05, 0.04, P.warm, -2.25 + k * 1.75, 0.66, cz + 4.18, { ...B, ...nc }); }
    for (const s of [-1, 1]) beam([-3.6, 1.17, cz + 0.2 + s * 3.62], [3.6, 1.17, cz + 0.2 + s * 3.62], 0.06, 0.04, P.glow, { ...B, ...nc });
    cyl(0.5, 0.45, gunM, 2.9, 2.05, cz - 1.7, { seg: 20, ...B }); box(0.4, 0.06, 0.05, M.plain('#0d1418', 0.2, 0.6), 2.95, 2.35, cz - 1.22, { ...B, ...nc });
    cyl(0.04, 0.9, steel, 3.15, 2.5, cz - 1.9, { seg: 8, ...B }); P.beacon(3.15, 3.45, cz - 1.9, TEAM);
    box(0.9, 0.06, 0.7, M.ribbed('#5c6064', { period: 10 }), -2.7, 2.05, cz - 1.5, { ...B, dirt: 0.3 });
    box(0.95, 0.04, 0.08, M.hazard, -2.7, 2.11, cz - 1.12, { ...B, dirt: 0 });
  }
  // the empty turntable: a steel disc with a hazard ring and bolts (pivot mark at its centre)
  {
    const rr = v === 'c' ? 1.6 : v === 'b' ? 1.35 : 1.25;
    const rg = new THREE.RingGeometry(rr, rr + 0.25, 48); rg.rotateX(-Math.PI / 2); mesh(rg, M.hazard, 0, pivotY + 0.006, cz, { dirt: 0, cast: false, ...B });
    cyl(rr - 0.03, 0.12, M.steel, 0, pivotY, cz, { seg: 48, dirt: 0, ...B });
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; cyl(0.045, 0.04, M.chrome, Math.cos(a) * (rr - 0.15), pivotY + 0.12, cz + Math.sin(a) * (rr - 0.15), { seg: 8, dirt: 0, ...B }); }
    pivotY += 0.12;
  }
  mark('pivot', 0, pivotY, cz);

  // ---- the head: built at the origin facing +x, then put on the turntable
  const head = group(0, 0, 0, 0), H = { parent: head };
  const ELEV = { a: 6, b: 9, c: 7 }[v] * Math.PI / 180;
  const cradle = new THREE.Group(), C = { parent: cradle };
  let muzzle;
  if (v === 'a') {
    convex([[-1.35, 0, -1.05], [-1.35, 0, 1.05], [0.6, 0, -1.15], [0.6, 0, 1.15], [1.45, 0, -0.5], [1.45, 0, 0.5],
      [-1.15, 0.78, -0.7], [-1.15, 0.78, 0.7], [0.35, 0.88, -0.62], [0.35, 0.88, 0.62], [0.95, 0.6, -0.28], [0.95, 0.6, 0.28]], gunM, { ...H, dirt: 0.15 });
    box(0.3, 0.03, 0.55, M.plain('#0d1418', 0.2, 0.6), -0.3, 0.86, 0, { ...H, ...nc });
    cradle.position.set(0.95, 0.42, 0); head.add(cradle);
    convex([[0, -0.2, -0.22], [0, -0.2, 0.22], [0, 0.18, -0.18], [0, 0.18, 0.18], [1.0, -0.1, -0.14], [1.0, -0.1, 0.14], [1.0, 0.1, -0.12], [1.0, 0.1, 0.12]], gunM, { ...C, dirt: 0 });
    hcyl(0.085, 3.6, gunM, 1.0 + 1.8, 0, 0, { ...C, dirt: 0 }); hcyl(0.11, 0.2, dark, 4.7, 0, 0, { ...C, dirt: 0 });
    muzzle = [4.82, 0, 0];
  } else if (v === 'b') {
    cyl(0.6, 0.3, gunM, 0, 0, 0, { seg: 20, ...H, dirt: 0.4 });                                   // pedestal
    box(1.2, 0.08, 1.7, M.grating, -0.75, 0.3, 0, { ...H, dirt: 0 });                              // the gunners' platform
    for (const s of [-1, 1]) box(1.2, 0.5, 0.05, M.paint('#c49a2c', { rivets: false }), -0.75, 0.38, s * 0.83, { ...H, dirt: 0 });
    // the box shield, open at the back
    for (const s of [-1, 1]) box(1.5, 0.95, 0.1, gunM, -0.05, 0.35, s * 0.72, { ...H, dirt: 0.4 });
    box(1.5, 0.08, 1.54, gunM, -0.05, 1.3, 0, { ...H, dirt: 0.3 });
    { const gg = new THREE.BoxGeometry(0.1, 1.05, 1.54); gg.translate(0, 0.52, 0); const mm = mesh(gg, gunM, 0.72, 0.3, 0, { ...H, dirt: 0.3 }); mm.rotation.z = 0.32; }
    box(0.08, 0.06, 1.54, M.hazard, 0.6, 1.36, 0, { ...H, dirt: 0 });
    cradle.position.set(0.2, 0.8, 0); head.add(cradle);
    box(0.9, 0.42, 0.5, steel, -0.2, -0.21, 0, { ...C });
    hcyl(0.2, 1.1, steel, 0.6, 0, 0, { ...C });
    hcyl(0.12, 3.0, gunM, 2.6, 0, 0, { ...C, dirt: 0.2 });
    hcyl(0.19, 0.5, dark, 4.25, 0, 0, { ...C, dirt: 0 });
    for (const dx of [-0.1, 0.1]) box(0.06, 0.06, 0.42, M.plain('#0b0c0d', 0.9), 4.25 + dx, -0.03, 0, { ...C, ...nc });
    for (let k = 0; k < 4; k++) hcyl(0.07, 0.55, M.plain('#c49a4a', 0.32, 0.9), -1.1, 0.45, -0.55 + k * 0.17, { ...H, axis: 'x' });
    muzzle = [4.5, 0, 0];
  } else {
    cyl(1.55, 0.95, gunM, -0.3, 0, 0, { seg: 40, rTop: 1.4, ...H, dirt: 0.3 });
    convex([[0.1, 0, -1.5], [0.1, 0, 1.5], [1.45, 0, -1.15], [1.45, 0, 1.15], [0.1, 1.1, -1.25], [0.1, 1.1, 1.25], [0.95, 0.95, -1.05], [0.95, 0.95, 1.05]], gunM, { ...H, dirt: 0.25 });
    cyl(1.4, 0.18, gunM, -0.3, 0.95, 0, { seg: 40, rTop: 1.28, ...H, dirt: 0.2 });
    cradle.position.set(1.25, 0.55, 0); head.add(cradle);
    for (const s of [-1, 1]) {
      hcyl(0.26, 0.8, steel, 0.25, 0, s * 0.55, { ...C });
      hcyl(0.15, 3.3, gunM, 2.3, 0, s * 0.55, { ...C, dirt: 0.15 });
      hcyl(0.19, 0.3, dark, 3.95, 0, s * 0.55, { ...C, dirt: 0 });
    }
    hcyl(0.12, 3.2, dark, -0.75, 1.0, 0, { axis: 'z', ...H, dirt: 0 });                            // rangefinder
    for (const s of [-1, 1]) cyl(0.15, 0.16, dark, -0.75, 0.88, s * 1.6, { seg: 14, ...H });
    cyl(0.36, 0.28, gunM, -1.0, 1.13, -0.6, { seg: 18, ...H }); box(0.22, 0.05, 0.06, M.plain('#0d1418', 0.2, 0.6), -0.82, 1.32, -0.6, { ...H, ...nc });
    for (let k = 0; k < 10; k++) { const a = Math.PI * 0.6 + k * Math.PI * 0.08; sphere(0.04, dark, -0.3 + Math.cos(a) * 1.5, 0.5, Math.sin(a) * 1.5, H); }
    muzzle = [4.1, 0, 0];
  }
  cradle.rotation.z = ELEV;
  const scale = 1.0;
  head.position.set(0, pivotY, cz); head.scale.setScalar(scale); head.rotation.y = -rot * (Math.PI * 2 / n);
  mark('muzzle', ...muzzle, cradle); mark('hpivot', 0, 0, 0, head);

  // ---- the flash, on the muzzle (part=flash shows only it)
  const flash = new THREE.Group(); flash.position.set(...muzzle); cradle.add(flash);
  if (part === 'flash') {
    const cone = (len, r, mat, x, ry = 0) => { const gg = new THREE.ConeGeometry(r, len, 18, 1, true); gg.rotateZ(-Math.PI / 2); gg.translate(len / 2, 0, 0); const m = mesh(gg, mat, x, 0, 0, { parent: flash, cast: false, dirt: 0 }); m.rotation.y = ry; return m; };
    const hot = M.emit('#fff4d6', 4.5), orange = M.emit('#ffae4a', 3.2), deep = M.emit('#ff7030', 2.2);
    sphere(0.42, hot, 0.05, 0, 0, { parent: flash, cast: false });
    cone(2.6, 0.6, orange, 0); cone(1.5, 0.36, hot, 0.05);
    if (v !== 'a') for (const s of [-1, 1]) cone(1.0, 0.28, deep, -0.25, s * Math.PI / 2 * 0.95);
    else for (const s of [-1, 1]) cone(1.5, 0.24, deep, 0, s * 0.35);
    const smoke = new THREE.MeshStandardMaterial({ color: '#a2a3a6', roughness: 1, transparent: true, opacity: 0.55 });
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, r = 0.7 + L.rnd() * 0.35; sphere(0.36 + L.rnd() * 0.2, smoke, 0.6 + Math.cos(a) * r * 1.4, 0, Math.sin(a) * r, { parent: flash, cast: false }); }
  }

  // ---- battle damage (base): scorch marks, chips and rubble, one light out
  if (dmg && part === 'base') {
    const scorchT = L.canvasTex(128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.5, 'rgba(12,8,5,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
    const scorch = (x, y, z, r) => { const g = new THREE.PlaneGeometry(r * 2, r * 2); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: scorchT, transparent: true, depthWrite: false, color: 0x000000 })); m.position.set(x, y + 0.01, z); m.userData.decal = true; m.renderOrder = 2; L.getRoot().add(m); };
    const tops = { a: [[-2.6, 0.96, cz + 1.6, 1.1], [2.2, 0.96, cz + 2.2, 0.8], [1.2, RY, cz - 1.3, 0.7], [-3.4, 0.01, 3.6, 0.9]],
      b: [[1.8, 0.15, cz + 1.2, 0.8], [-1.6, 0.15, cz - 0.9, 0.7], [-3.6, 0.01, 2.5, 1.0], [3.4, 0.01, 3.2, 0.8]],
      c: [[-3.0, 1.16, cz + 2.8, 0.9], [2.4, 2.06, cz + 1.6, 0.8], [3.4, 1.16, cz + 3.0, 0.7], [-1.0, 0.01, 4.5, 0.9]] }[v];
    for (const [x, y, z, r] of tops) scorch(x, y, z, r);
    // rubble chunks and a few bent plates scattered round
    for (let k = 0; k < 22; k++) {
      const a = L.rnd() * Math.PI * 2, r = 2.8 + L.rnd() * 1.8, x = Math.cos(a) * r, z = cz + Math.sin(a) * r * 0.9;
      if (Math.abs(x) > 4.7 || z > 4.6 || z < -4.7) continue;
      const g = new THREE.IcosahedronGeometry(0.12 + L.rnd() * 0.2, 0); mesh(g, k % 3 ? M.rough('#8f887c') : M.rough('#5f5a52'), x, 0.08, z, { rx: L.rnd() * 3, ry: L.rnd() * 3 });
    }
    for (let k = 0; k < 3; k++) box(0.6, 0.04, 0.35, k % 2 ? gunM : dark, -1.5 + k * 1.6, 0.05, cz + 3.6 - k * 0.3, { ry: L.rnd() * 3, dirt: 0.5 }).rotation.z = 0.3;
    if (v === 'b') for (let k = 0; k < 6; k++) { const gg = new THREE.CapsuleGeometry(0.12, 0.35, 3, 8); gg.rotateZ(Math.PI / 2); mesh(gg, M.rough('#9a8763'), -1.2 + L.rnd() * 3, 0.12, cz + 3.2 + L.rnd() * 0.8, { ry: L.rnd() * 3 }); }
  }

  // ---- show the layer asked for
  if (part === 'base') { head.visible = false; }
  else {
    base.visible = false; L.hidePad();
    // (only the head, or only its flash: everything else off, the beacons and lamps placed outside the base group too)
    const keep = part === 'flash' ? flash : head;
    L.getRoot().traverse((o) => { if (o.isMesh) { let f = false; for (let q = o; q; q = q.parent) if (q === keep) f = true; if (!f) o.visible = false; } });
  }
  // ---- power layer on the base: a transformer and conduit at the back, a junction box, a floodlight on a pole
  if (part === 'base') {
    const ux = 3.75, uz = -4.0;
    if (v !== 'c') { P.transformer(ux, uz, 0); ao(ux, uz, 1.0, 0.8, 0.35); P.conduit([[ux - 0.45, 0.3, uz + 0.1], [2.2, 0.3, uz + 0.1], [2.0, 0.06, uz + 0.4]], 0.05); }
    if (!dmg) { const x = -4.2, z = 3.0; cyl(0.04, 2.2, P.steelD, x, 0, z, { seg: 10, dirt: 0.2 }); box(0.36, 0.22, 0.16, P.steel, x + 0.1, 2.1, z + 0.08, { dirt: 0 }); box(0.3, 0.16, 0.03, P.white, x + 0.12, 2.13, z + 0.17, nc); pointLight('#fff1d6', 3 * NB, x + 1.0, 1.4, z + 0.8, 4.5); }
    else { const x = -4.2, z = 3.0; const g = group(x, 0, z, 0); const pole = cyl(0.04, 2.2, P.steelD, 0, 0, 0, { seg: 10, parent: g }); g.rotation.z = -1.1; void pole; }
    P.junction(4.3, 3.9, 0);
  }
}

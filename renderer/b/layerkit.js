// The Track Layer car's load and gantry (TRAIN_CARS.layer; ART_GUIDE Batch 51), shared by b/freight.js (part=layer*)
// and b/streamliner.js (part=layer*). Same frame as the other cars: top-down, facing +x, 10 units across.
//   layerLoad:  the concrete sleepers stacked in bundles of three layers on dunnage, strapped; fill 2 every bundle,
//               1 the rear bundle and part of the middle one (the front bundle, by the gantry, goes first), 0 none
//               (the bare dunnage: the game shows the level by its hopper's Cement).
//   layerRails: two lengths of rail on chocks down the sides of the bed (an overlay the game shows while it has Alloy).
//   layerArm:   the slewing gantry over its front end: a hazard-yellow box beam across the car on a turntable, two hoist
//               trolleys, a little operator cab and the team lamp on top (an overlay the game swings while it lays,
//               about the turntable's centre, x = px).
// K: the scene's helpers and materials { L, box, cyl, mesh, beam, M, THREE, team (team light), haz, dark, steel, top }.

/** The sleeper bundles. o: { y (the bed's top), sx (a sleeper's half length, across the car), xs (bundle centres, rear first), fill, n (sleepers a layer), pitch } */
export function layerLoad(K, o) {
  const { box, M } = K, n = o.n || 5, pitch = o.pitch || 0.34, sw = 0.26, sh = 0.17, bat = 0.06, half = ((n - 1) * pitch + sw) / 2;
  const wood = M.plain('#4b3a29', 0.9), conc = [M.plain('#8f8a7f', 0.86), M.plain('#858075', 0.88), M.plain('#969185', 0.84)];
  const clip = M.plain('#2a2d31', 0.5, 0.6), strap = M.plain('#7d8892', 0.4, 0.8);
  const R = (i) => conc[(i * 7 + 3) % 3];
  o.xs.forEach((cx, b) => {
    for (const dz of [-o.sx * 0.62, o.sx * 0.62]) box(half * 2 + 0.16, 0.08, 0.16, wood, cx, o.y, dz, { dirt: 0 });   // dunnage under each bundle
    // how much of bundle b is left: the front one goes first, then the middle one a sleeper at a time
    const layers = o.fill === 2 ? 3 : o.fill === 1 ? (b === 0 ? 3 : b === 1 ? 2 : 0) : 0, extra = o.fill === 1 && b === 1 ? 2 : 0;
    let y = o.y + 0.08;
    for (let l = 0; l < layers + (extra ? 1 : 0); l++) {
      const top = l === layers + (extra ? 1 : 0) - 1, cnt = l < layers ? n : extra;
      for (let i = 0; i < cnt; i++) {
        const x = cx - half + sw / 2 + i * pitch;
        box(sw, sh, o.sx * 2, R(b * 31 + l * 5 + i), x, y, 0, { dirt: 0.25, dirtH: 0.2 });
        if (top) for (const s of [-1, 1]) for (const dx of [-0.07, 0.07]) box(0.05, 0.03, 0.08, clip, x + dx, y + sh, s * o.sx * 0.66, { dirt: 0, cast: false });   // the rail seats' clips
      }
      y += sh;
      if (l < layers - 1 || (extra && l === layers - 1)) { for (const dz of [-o.sx * 0.55, o.sx * 0.55]) box(half * 2, bat, 0.1, wood, cx, y, dz, { dirt: 0 }); y += bat; }   // battens between layers
    }
    if (layers === 3 && !extra) {   // a full bundle is strapped: two steel bands over its top and down its ends
      for (const dz of [-o.sx * 0.3, o.sx * 0.3]) {
        box(half * 2 + 0.03, 0.015, 0.07, strap, cx, y, dz, { dirt: 0, cast: false });
        for (const s of [-1, 1]) box(0.015, y - o.y - 0.08, 0.07, strap, cx + s * (half + 0.015), o.y + 0.08, dz, { dirt: 0, cast: false });
      }
    }
  });
}

/** Two lengths of rail down the sides of the bed, on chocks. o: { y, x0, x1, z }. Returns its meshes. */
export function layerRails(K, o) {
  const { box, M } = K, out = [], wood = M.plain('#4b3a29', 0.9), foot = M.plain('#4e555c', 0.55, 0.7), head = M.plain('#c3cad1', 0.28, 0.95);
  const len = o.x1 - o.x0, cx = (o.x0 + o.x1) / 2;
  for (const s of [-1, 1]) {
    for (const t of [0.08, 0.5, 0.92]) out.push(box(0.16, 0.1, 0.3, wood, o.x0 + len * t, o.y, s * o.z, { dirt: 0 }));
    out.push(box(len, 0.04, 0.2, foot, cx, o.y + 0.1, s * o.z, { dirt: 0 }));
    out.push(box(len, 0.13, 0.05, foot, cx, o.y + 0.14, s * o.z, { dirt: 0 }));
    out.push(box(len, 0.06, 0.1, head, cx, o.y + 0.27, s * o.z, { dirt: 0 }));
    for (const e of [o.x0, o.x1]) out.push(box(0.03, 0.065, 0.1, M.plain('#8d959c', 0.35, 0.9), e, o.y + 0.27, s * o.z, { dirt: 0, cast: false }));   // the sawn ends
  }
  return out;
}

/** The turntable the gantry slews on (in the car's art). o: { px, y, r } */
export function layerTurntable(K, o) {
  const { cyl, L, M } = K;
  cyl(o.r, 0.12, K.dark, o.px, o.y, 0, { seg: 48, dirt: 0 });
  L.hoop(o.r - 0.04, 0.03, K.steel, o.px, o.y + 0.12, 0, { parent: K.parent });
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(0.07, 0.03, 0.07, M.plain('#2a2d31', 0.5, 0.6), o.px + Math.cos(a) * (o.r - 0.14), o.y + 0.12, Math.sin(a) * (o.r - 0.14), { dirt: 0, cast: false }); }
}

/** The slewing gantry, in a group about its turntable's centre. o: { px, y (the turntable's top), span (the beam's half length), hy (the beam's underside), r (plate radius) }. Returns the group. */
export function layerArm(K, o) {
  const { L, M, THREE } = K, g = L.group(o.px, o.y, 0, 0, K.parent), P = { parent: g };
  const box = (w, h, d, m, x, y, z, oo = {}) => K.box(w, h, d, m, x, y, z, Object.assign({}, oo, P));
  const yel = M.paint('#d8a62a', { rivets: false, panelW: 128, panelH: 128 }), yelDk = M.plain('#a67c1c', 0.6, 0.2);
  const r = o.r || 0.62, hy = o.hy, bw = 0.56, bh = 0.32;   // (a broad beam: it must read at the game's scale, a car 0.6 tiles long)
  K.cyl(r, 0.1, K.top, 0, 0, 0, { seg: 40, dirt: 0, parent: g });                                             // the slewing plate
  // two A-frame legs each side, from the plate up to the beam
  // (beam() aims in world space: made at the root, then moved into the group as it stands)
  for (const s of [-1, 1]) for (const dx of [-0.16, 0.16]) g.attach(K.beam([o.px + dx, o.y + 0.1, s * (r - 0.12)], [o.px + dx * 0.5, o.y + hy, s * Math.min(o.span - 0.3, r + 0.45)], 0.1, 0.1, yelDk));
  // the box beam: a darker underside, its top plate with seams, hazard stripes on its ends
  box(bw, bh, o.span * 2, yelDk, 0, hy, 0, { dirt: 0.3, dirtH: 0.3 });
  box(bw - 0.06, 0.04, o.span * 2 - 0.62, yel, 0, hy + bh, 0, { dirt: 0 });
  for (const s of [-1, 1]) box(bw, 0.045, 0.3, K.haz, 0, hy + bh, s * (o.span - 0.15), { dirt: 0 });
  for (const z of [-o.span * 0.5, o.span * 0.5]) box(bw - 0.04, 0.012, 0.03, M.plain('#5c4410', 0.7), 0, hy + bh + 0.04, z, { dirt: 0, cast: false });
  // the hoist trolleys near the ends: a dark carriage with its cable drum, the grab hanging below
  for (const s of [-1, 1]) {
    const z = s * (o.span - 0.55);
    box(0.62, 0.16, 0.4, K.dark, 0, hy + bh + 0.04, z, { dirt: 0 });
    const d = new THREE.CylinderGeometry(0.09, 0.09, 0.42, 20); d.rotateZ(Math.PI / 2); K.mesh(d, K.steel, 0, hy + bh + 0.28, z, { parent: g, dirt: 0 });
    box(0.03, hy - 0.45, 0.03, M.plain('#22252a', 0.6, 0.6), 0, 0.45, z, { dirt: 0, cast: false });               // the cable
    box(0.36, 0.1, 0.22, K.dark, 0, 0.35, z, { dirt: 0 });                                                         // the grab
    for (const dx of [-0.15, 0.15]) box(0.05, 0.2, 0.2, K.steel, dx, 0.17, z, { dirt: 0 });
  }
  // the operator's cab behind the beam, on the plate: a gunmetal box, a lighter roof, a window to the rear
  const cx = -(bw / 2 + 0.32);
  box(0.58, hy - 0.15, 0.96, K.armor, cx, 0.1, 0, { dirt: 0.3, dirtH: 0.5 });
  box(0.62, 0.05, 1.0, K.roof || K.top, cx, hy - 0.05, 0, { dirt: 0 });
  box(0.05, 0.26, 0.7, M.plain('#121a22', 0.12, 0.7), cx - 0.3, hy - 0.5, 0, { dirt: 0, cast: false });          // its rear window
  box(0.05, 0.03, 0.8, K.team, cx - 0.22, hy, 0, { dirt: 0, cast: false });                                     // a team strip on its roof
  for (const z of [-0.28, 0, 0.28]) box(0.3, 0.012, 0.03, M.plain('#101214', 0.8), cx + 0.06, hy, z, { dirt: 0, cast: false });   // roof vents
  // the team lamp at the beam's middle, amber markers at its tips
  K.cyl(0.2, 0.06, K.dark, 0, hy + bh + 0.04, 0, { seg: 28, dirt: 0, parent: g });
  const dome = new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); K.mesh(dome, K.team, 0, hy + bh + 0.1, 0, { parent: g, dirt: 0, cast: false });
  for (const s of [-1, 1]) box(0.2, 0.06, 0.08, K.amber, 0, hy + bh + 0.045, s * (o.span - 0.02), { dirt: 0, cast: false });
  return g;
}

/** Show only the meshes under `keep` (a group or a list of meshes): for the overlays. */
export function only(root, keep) {
  const set = new Set();
  if (Array.isArray(keep)) keep.forEach(m => set.add(m)); else keep.traverse(o => set.add(o));
  root.traverse(o => { if (o.isMesh && !set.has(o)) o.visible = false; });
}

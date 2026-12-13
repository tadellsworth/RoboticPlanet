// Container yards (ART_GUIDE Batch 48): a yard is an upgrade on a Depot's, a Rail Station's or the Command Base's own
// tile, so its art is a set of overlays drawn over the building, all in the buildings' camera and frame (the 57-degree
// view, 512 px, B3D scale 1.4, the tile's centre on the world origin), at the front left of the pad. Each part is its
// own render, so the game can move the parts that move (js/render.js drawYard):
//   part=pad       the yard's slab: dark concrete with oil stains, painted bays and twistlock plates for the stack of
//                  four (two rows of two, two high), the crane's two rails with their end stops; and the crane's shadow
//                  on the ground, everywhere it falls (a shadow catcher fading out past the building's pad).
//   part=crane     the gantry crane without its trolley: a safety-yellow rail-mounted portal, two legs a side on a sill
//                  with wheel trucks on the rails, two box girders across with ties and a lattice under them, running
//                  on as a cantilever boom over the building (held by tie rods from an A-frame over the right legs),
//                  the grey machinery house and the glazed operator cab at the left end, lamp heads at both ends.
//   part=trolley   the trolley alone, parked over the middle of the stack: a dark carriage on the girders with its
//                  hoist drum and a work light under it (the game slides it along the boom).
//   part=spreader  the spreader frame alone, hanging under the trolley (the game raises and lowers it, and draws the
//                  two cables).
//   part=box       one 20-foot box standing on the stack's back-left bay, painted white, so the game can colour it
//                  by the goods inside (multiplied by the good's toned-down colour) and stack it: ribbed sides, a
//                  ribbed roof, corner posts and castings, doors at its left end; a soft contact shadow.
//   part=boxtop    the same box from straight above for the vehicles' decks (the robots' camera: 10 units across,
//                  facing right, doors at the back), white for the same colouring.
// Team-neutral: the building under it carries the team. Lamps' light, the night pool and the hanging box are the
// game's. Marks give the game the layout (tools/install_yard.py prints them as YARD_ART).
const Q = new URLSearchParams(location.search);
const PART = Q.get('part') || 'crane';
export const config = { pad: false, ...(PART === 'boxtop' ? { size: 512 } : {}) };

// ---- the layout, in world units (the tile's pad is 10 x 10, its middle the origin; x right, z toward the camera)
export const Y = {
  slab: [-4.95, -0.35, 1.72, 4.95],          // x0, x1, z0, z1
  cols: [-3.655, -1.445], rows: [2.65, 3.85],  // the stack's bays (box centres)
  box: { L: 2.05, H: 0.95, W: 1.0 },
  legsX: [-4.85, -0.25], legsZ: [1.95, 4.62], // the portal's legs
  gy: 3.3, gh: 0.3, gw: 0.16,                // the girders' underside, height and width
  boom: [-5.2, 3.65],                          // the girders run from x0 to x1 (the boom over the building)
  home: -2.55, out: 3.0,                       // the trolley over the stack, and at the boom's end
  zc: 3.285,                                   // the trolley's and the spreader's middle (between the girders)
  spr: 3.18,                                   // the spreader's top in its render (it hangs from the trolley)
};
const PI = Math.PI;

export default function (L) {
  L.seed(4800 + ['pad', 'crane', 'trolley', 'spreader', 'box', 'boxtop'].indexOf(PART));
  const T = mats(L);
  if (PART === 'pad') { pad(L, T); const g = crane(L, T); ghost(L, g); catcher(L); }
  else if (PART === 'crane') { crane(L, T); }
  else if (PART === 'trolley') trolley(L, T);
  else if (PART === 'spreader') spreader(L, T, Y.home, Y.spr);
  else if (PART === 'box') { const g = box20(L, T, Y.cols[0], 0, Y.rows[0]); L.ao(Y.cols[0], Y.rows[0], Y.box.L * 0.7, Y.box.W * 0.7, 0.32); boxCatcher(L); }
  else if (PART === 'boxtop') boxTop(L, T);
  if (PART === 'pad' || PART === 'box') lamps(L);
  marks(L);
}

// After dark the crane's lamps light the slab and the stack (in the crane's own render its lit lenses do, lib.js
// applyTOD): a floodlight under the front girder over the stack, and the two lamp heads' spill.
function lamps(L) {
  const k = { evening: 0.6, night: 1 }[L.TOD] || 0, lzf = Y.legsZ[1];
  if (!k) return;
  L.pointLight('#ffd08a', 9 * k, (Y.cols[0] + Y.cols[1]) / 2, Y.gy - 0.3, lzf + 0.4, 6.5);
  L.pointLight('#ffc46b', 5 * k, Y.boom[0] + 0.2, Y.gy - 0.3, lzf + 0.3, 4.5);
}

function mats(L) {
  const { M } = L, lit = L.TOD === 'night' || L.TOD === 'evening';
  return {
    yel: M.paint('#e0ae2a', { rivets: false, panelW: 512, panelH: 128 }), yelD: M.paint('#a8801c', { rivets: false }),
    grey: M.paint('#5d636a'), greyD: M.paint('#3d4248', { rivets: false }), dark: M.plain('#1c1e22', 0.7, 0.3),
    steel: M.plain('#6b7178', 0.35, 0.85), rod: M.plain('#3a3d42', 0.6, 0.3), rail: M.plain('#8d9298', 0.3, 0.9), rubber: M.plain('#151617', 0.9, 0),
    glass: M.glass('#7fa6c4', 0.55), conc: M.rough('#7a7670'), concD: M.rough('#5f5c58'),
    lens: lit ? M.emit('#ffc46b', L.TOD === 'night' ? 2.4 : 1.4) : M.plain('#d9c9a0', 0.3, 0.2),
    work: lit ? M.emit('#fff1cf', L.TOD === 'night' ? 2.2 : 1.2) : M.plain('#d8d4c8', 0.3, 0.2),
    // the box: white paint the game colours by the goods inside
    side: M.ribbed('#d6d6d4', { period: 24 }), roof: M.paint('#dcdcda', { rivets: false, panelW: 64, panelH: 512 }),
    frame: M.plain('#a9a9a6', 0.6, 0.3), door: M.paint('#c8c8c6', { rivets: false, panelW: 128, panelH: 512 }),
    nc: { dirt: 0, cast: false },
  };
}

// ================================================================================================= the slab
function pad(L, T) {
  const { THREE, box, ao } = L, [x0, x1, z0, z1] = Y.slab, w = x1 - x0, d = z1 - z0;
  // the slab: a canvas texture of dark concrete, oil stains under the bays, painted bay lines and the yellow edge
  const n = 1024, k = n / Math.max(w, d), tex = L.canvasTex(n, (g) => {
    g.fillStyle = '#77736d'; g.fillRect(0, 0, n, n);
    L.blotches(g, n, 160, 10, 90, 0.08); L.blotches(g, n, 60, 10, 60, 0.06, '255,250,240'); L.speckle(g, n, 30000, 0.18);
    g.strokeStyle = 'rgba(40,36,30,0.55)'; g.lineWidth = 3; // pour joints
    for (let x = 1.15; x < w; x += 1.15) { g.beginPath(); g.moveTo(x * k, 0); g.lineTo(x * k, d * k); g.stroke(); }
    for (let z = 1.6; z < d; z += 1.6) { g.beginPath(); g.moveTo(0, z * k); g.lineTo(w * k, z * k); g.stroke(); }
    const P = (x, z) => [(x - x0) * k, (z - z0) * k];
    for (const cx of Y.cols) for (const cz of Y.rows) {
      // oil and rust under each bay
      for (let i = 0; i < 4; i++) {
        const [px, pz] = P(cx + L.R(-0.7, 0.7), cz + L.R(-0.3, 0.3)), r = L.R(18, 46);
        const gr = g.createRadialGradient(px, pz, 0, px, pz, r); gr.addColorStop(0, `rgba(${i % 2 ? '28,24,20' : '90,52,26'},${L.R(0.25, 0.45)})`); gr.addColorStop(1, 'rgba(28,24,20,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(px, pz, r, r * L.R(0.5, 0.9), L.R(0, 3), 0, 7); g.fill();
      }
      // the bay's painted outline, worn
      const [ax, az] = P(cx - Y.box.L / 2 - 0.08, cz - Y.box.W / 2 - 0.08), bw = (Y.box.L + 0.16) * k, bd = (Y.box.W + 0.16) * k;
      g.strokeStyle = 'rgba(236,230,210,0.62)'; g.lineWidth = 5; g.setLineDash([26, 8]); g.strokeRect(ax, az, bw, bd); g.setLineDash([]);
    }
    // tyre marks of the straddle traffic, and the painted walkway along the front
    g.strokeStyle = 'rgba(25,22,20,0.22)'; g.lineWidth = 14;
    for (const z of [0.25, d - 0.35]) { g.beginPath(); g.moveTo(0, z * k); g.bezierCurveTo(w * k * 0.3, z * k + 12, w * k * 0.6, z * k - 10, w * k, z * k + 4); g.stroke(); }
    // the yellow edge along the front and the sides
    g.fillStyle = 'rgba(232,206,70,0.9)'; g.fillRect(0, d * k - 20, w * k, 14); g.fillRect(0, 0, 10, d * k); g.fillRect(w * k - 10, 0, 10, d * k);
    L.speckle(g, n, 6000, 0.25);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const geo = new THREE.BoxGeometry(w, 0.05, d); geo.translate(x0 + w / 2, 0.025, z0 + d / 2);
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x0) / Math.max(w, d), 1 - (pos.getZ(i) - z0) / Math.max(w, d));
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }); top.envMapIntensity = 0.3;
  const side = L.M.rough('#5f5c58');
  const m = new THREE.Mesh(geo, [side, side, top, side, side, side]); m.receiveShadow = true; m.castShadow = false; L.getRoot().add(m);
  // the bays' twistlock plates: a steel plate with a cone at each box corner
  for (const cx of Y.cols) for (const cz of Y.rows) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = cx + sx * (Y.box.L / 2 - 0.08), z = cz + sz * (Y.box.W / 2 - 0.06);
    box(0.18, 0.025, 0.14, T.greyD, x, 0.05, z, T.nc); box(0.06, 0.04, 0.05, T.steel, x, 0.075, z, T.nc);
  }
  // the crane's rails along z, sunk in the slab, with yellow-and-black end stops
  for (const x of Y.legsX) {
    box(0.12, 0.05, d - 0.1, T.greyD, x, 0.05, (z0 + z1) / 2, T.nc);
    box(0.06, 0.04, d - 0.1, T.rail, x, 0.08, (z0 + z1) / 2, T.nc);
    for (const z of [z0 + 0.12, z1 - 0.18]) box(0.3, 0.18, 0.14, L.M.hazard, x, 0.05, z, { dirt: 0 });
  }
  // the cable reel trench along the left, and a bollard at the front corner
  box(0.2, 0.03, d - 0.4, T.dark, x0 + 0.12, 0.05, (z0 + z1) / 2, T.nc);
  ao((x0 + x1) / 2, (z0 + z1) / 2, w * 0.62, d * 0.62, 0.18, 0.06);
}

// ================================================================================================= the crane
function crane(L, T) {
  const { box, beam, cyl, hcyl, group } = L, G = group();
  const O = (e = {}) => ({ parent: G, ...e });
  const [lx0, lx1] = Y.legsX, [lzb, lzf] = Y.legsZ, gy = Y.gy, gt = gy + Y.gh, [bx0, bx1] = Y.boom;
  // each side: a sill on two wheel trucks running on the rail, two legs up to a portal beam under the girders
  for (const x of [lx0, lx1]) {
    for (const z of [lzb, lzf]) {
      box(0.34, 0.22, 0.62, T.greyD, x, 0.08, z, O({ dirt: 0.3 }));                           // the wheel truck
      for (const dz of [-0.18, 0.18]) hcyl(0.1, 0.3, T.dark, x, 0.17, z + dz, O({ axis: 'x', dirt: 0 }));
      box(0.36, 0.08, 0.24, L.M.hazard, x, 0.3, z, O({ dirt: 0 }));
      box(0.2, gy - 0.38, 0.2, T.yel, x, 0.38, z, O({ dirt: 0.25, dirtH: 0.8 }));         // the leg
      box(0.24, 0.07, 0.24, T.yelD, x, 0.38, z, O({ dirt: 0 }));                                 // its foot flange
    }
    box(0.3, 0.24, lzf - lzb + 0.5, T.yel, x, 0.32, (lzb + lzf) / 2, O({ dirt: 0.3 }));         // the sill
    box(0.22, 0.26, lzf - lzb + 0.24, T.yel, x, gy - 0.26, (lzb + lzf) / 2, O({ dirt: 0.1 }));    // the portal beam
    // knee braces
    for (const s of [-1, 1]) { const z = s < 0 ? lzb : lzf; beam([x, gy - 0.9, z - s * 0.1], [x, gy - 0.24, z - s * 0.65], 0.09, 0.09, T.yel, O()); }
  }
  // the girders: two box sections along x, with a walkway rail on the front one, ties and a lattice between
  for (const z of [lzb, lzf]) {
    box(bx1 - bx0, Y.gh, Y.gw, T.yel, (bx0 + bx1) / 2, gy, z, O({ dirt: 0.12, dirtH: 0.5 }));
    box(bx1 - bx0, 0.05, Y.gw + 0.06, T.yelD, (bx0 + bx1) / 2, gy - 0.02, z, O({ dirt: 0 }));    // its bottom flange
    box(bx1 - bx0 - 0.1, 0.04, 0.06, T.rail, (bx0 + bx1) / 2, gt, z, O({ dirt: 0 }));           // the trolley's rail on top
    box(0.14, Y.gh + 0.02, Y.gw + 0.04, L.M.hazard, bx1 - 0.07, gy, z, O({ dirt: 0 }));         // the boom's striped end
  }
  // ties across under the girders, and a light lattice of diagonals between them on the boom
  for (let x = bx0 + 0.35; x < bx1 - 0.1; x += 1.05) {
    box(0.06, 0.06, lzf - lzb, T.yelD, x, gy + 0.02, (lzb + lzf) / 2, O({ dirt: 0 }));
  }
  // the A-frame over the right legs and its tie rods to the boom's tip and back over the left legs
  const ay = gt + 0.95;
  for (const z of [lzb, lzf]) {
    beam([lx1 - 0.35, gt, z], [lx1, ay, z], 0.09, 0.09, T.yel, O()); beam([lx1 + 0.35, gt, z], [lx1, ay, z], 0.09, 0.09, T.yel, O());
    beam([lx1, ay, z], [bx1 - 0.3, gt + 0.05, z], 0.04, 0.04, T.rod, O());
    beam([lx1, ay, z], [lx0 + 0.6, gt + 0.05, z], 0.04, 0.04, T.rod, O());
  }
  box(0.12, 0.1, lzf - lzb + 0.16, T.yel, lx1, ay - 0.05, (lzb + lzf) / 2, O({ dirt: 0 }));     // the apex beam
  // the walkway with its handrail along the front girder's outside
  box(bx1 - bx0 - 0.2, 0.04, 0.3, L.M.grating, (bx0 + bx1) / 2, gt - 0.12, lzf + 0.25, O({ dirt: 0, cast: true }));
  for (let x = bx0 + 0.1; x < bx1 - 0.1; x += 0.55) box(0.035, 0.42, 0.035, T.yel, x, gt - 0.12, lzf + 0.39, O({ dirt: 0 }));
  box(bx1 - bx0 - 0.2, 0.035, 0.04, T.yel, (bx0 + bx1) / 2, gt + 0.28, lzf + 0.39, O({ dirt: 0 }));
  // the machinery house on the girders at the left end, and the glazed operator cab in front of it
  const hx0 = bx0, hx1 = lx0 + 0.42, hz0 = lzb - 0.12, hz1 = lzb + 1.25;
  box(hx1 - hx0, 0.55, hz1 - hz0, T.grey, (hx0 + hx1) / 2, gt, (hz0 + hz1) / 2, O({ dirt: 0.25, dirtH: 0.6 }));
  box(hx1 - hx0 + 0.06, 0.05, hz1 - hz0 + 0.06, T.greyD, (hx0 + hx1) / 2, gt + 0.55, (hz0 + hz1) / 2, O({ dirt: 0 }));
  for (let z = hz0 + 0.22; z < hz1 - 0.15; z += 0.36) box(0.02, 0.24, 0.22, L.M.grille(), hx0 - 0.01, gt + 0.16, z, O({ dirt: 0 }));
  box(0.36, 0.14, 0.3, T.greyD, hx0 + 0.3, gt + 0.6, (hz0 + hz1) / 2, O({ dirt: 0 }));                   // a roof fan box
  cyl(0.09, 0.08, T.dark, hx0 + 0.3, gt + 0.74, (hz0 + hz1) / 2, O({ dirt: 0, seg: 16 }));
  {
    const cx = bx0 + 0.05, cz = lzf - 0.35, cw = 0.55, ch = 0.56, cd = 0.55;
    box(cw, 0.12, cd, T.greyD, cx + cw / 2, gt - 0.1, cz, O({ dirt: 0 }));
    box(cw, ch - 0.2, cd, T.grey, cx + cw / 2, gt + 0.02, cz, O({ dirt: 0.2 }));
    box(cw - 0.08, 0.3, 0.02, T.glass, cx + cw / 2, gt + 0.12, cz + cd / 2 + 0.01, O({ dirt: 0, cast: false }));
    box(0.02, 0.3, cd - 0.12, T.glass, cx + cw + 0.01, gt + 0.12, cz, O({ dirt: 0, cast: false }));
    box(cw + 0.1, 0.06, cd + 0.1, T.yelD, cx + cw / 2, gt + ch - 0.18, cz, O({ dirt: 0 }));
  }
  for (const dx of [0.17, 0.43]) box(0.04, gt - 0.3, 0.04, T.yelD, lx0 + dx, 0.4, lzf + 0.2, O({ dirt: 0 }));   // a ladder up the front left leg
  for (let y = 0.6; y < gt; y += 0.28) box(0.26, 0.03, 0.03, T.yelD, lx0 + 0.3, y, lzf + 0.2, O({ dirt: 0 }));
  // the lamp heads at both ends of the front girder, angled down at the stack and at the boom's load
  for (const x of [bx0 + 0.12, bx1 - 0.2]) {
    box(0.22, 0.16, 0.18, T.greyD, x, gy - 0.18, lzf + 0.2, O({ dirt: 0 }));
    box(0.18, 0.04, 0.14, T.lens, x, gy - 0.21, lzf + 0.21, O({ ...T.nc }));
  }
  return G;
}
// the crane in the pad render: casts its shadow, unseen
function ghost(L, g) {
  const { THREE } = L, m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  g.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = true; o.receiveShadow = false; } });
}
// the ground keeps only the shadows on it, fading out past the building's pad
function catcher(L) {
  const { THREE } = L, mat = new THREE.ShadowMaterial({ opacity: L.TOD === 'night' ? 0.32 : 0.42 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.a *= 1.0 - smoothstep(4.7, 5.6, max(abs(vGround.x), abs(vGround.y)));');
  };
  const c = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), mat);
  c.rotation.x = -PI / 2; c.position.y = 0.056; c.receiveShadow = true; c.userData.decal = true; L.getRoot().add(c);
}
// a box's own shadow on what it stands on, only close round it
function boxCatcher(L) {
  const { THREE } = L, mat = new THREE.ShadowMaterial({ opacity: 0.3 }), cx = Y.cols[0], cz = Y.rows[0];
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <fog_fragment>', `#include <fog_fragment>\nvec2 q = abs(vGround - vec2(${cx.toFixed(3)}, ${cz.toFixed(3)})) - vec2(${(Y.box.L / 2).toFixed(3)}, ${(Y.box.W / 2).toFixed(3)});\ngl_FragColor.a *= 1.0 - smoothstep(0.05, 0.42, length(max(q, 0.0)));`);
  };
  const c = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), mat);
  c.rotation.x = -PI / 2; c.position.set(cx, 0.004, cz); c.receiveShadow = true; c.userData.decal = true; L.getRoot().add(c);
}

// ================================================================================================= the trolley and spreader
function trolley(L, T) {
  const { box, hcyl, cyl } = L, x = Y.home, [lzb, lzf] = Y.legsZ, gt = Y.gy + Y.gh, zc = Y.zc;
  for (const z of [lzb, lzf]) { // the end carriages on the girders' rails, with their wheels
    box(0.92, 0.2, 0.26, T.greyD, x, gt + 0.04, z, { dirt: 0 });
    for (const dx of [-0.3, 0.3]) hcyl(0.09, 0.08, T.dark, x + dx, gt + 0.1, z + (z < zc ? -0.15 : 0.15), { axis: 'z', dirt: 0 });
  }
  box(0.92, 0.32, lzf - lzb - 0.1, T.grey, x, gt + 0.12, zc, { dirt: 0.15 });                    // the frame
  hcyl(0.15, lzf - lzb - 1.0, T.greyD, x - 0.14, gt + 0.48, zc, { axis: 'z', dirt: 0 });            // the hoist drum
  box(0.3, 0.26, 0.42, T.yelD, x + 0.22, gt + 0.44, zc - 0.75, { dirt: 0 });                       // its motor
  box(0.94, 0.04, 0.2, L.M.hazard, x, gt + 0.44, lzf - 0.35, { dirt: 0 });
  // under it: the sheave blocks the cables run down from, and the work light
  for (const dx of [-0.38, 0.38]) box(0.12, 0.1, 0.5, T.dark, x + dx, gt + 0.02, zc, { dirt: 0 });
  box(0.2, 0.05, 0.16, T.work, x, gt + 0.03, zc + 0.36, T.nc);
}
function spreader(L, T, x, y) {
  const { box, beam } = L, zc = Y.zc, l = Y.box.L, w = Y.box.W;
  box(l * 0.62, 0.14, 0.24, T.yel, x, y - 0.14, zc, { dirt: 0.1 });                               // the telescopic beam
  for (const s of [-1, 1]) {
    box(0.16, 0.12, w, T.yel, x + s * (l / 2 - 0.08), y - 0.13, zc, { dirt: 0.1 });               // the end beams
    box(0.4, 0.1, 0.18, T.greyD, x + s * (l * 0.31 - 0.05), y - 0.1, zc, { dirt: 0 });             // the slide housings
    for (const sz of [-1, 1]) box(0.08, 0.08, 0.08, T.dark, x + s * (l / 2 - 0.08), y - 0.2, zc + sz * (w / 2 - 0.06), { dirt: 0 }); // twistlocks
  }
  box(0.36, 0.1, 0.3, T.greyD, x, y - 0.06, zc, { dirt: 0 });                                     // the headblock
  for (const dx of [-0.38, 0.38]) box(0.1, 0.06, 0.1, T.dark, x + dx, y - 0.02, zc, { dirt: 0 });
}

// ================================================================================================= the box
function box20(L, T, cx, y, cz) {
  const { box, group } = L, { L: bl, H: bh, W: bw } = Y.box, G = group(cx, y, cz), O = (e = {}) => ({ parent: G, ...e });
  box(bl - 0.08, bh - 0.12, bw - 0.06, T.side, 0, 0.06, 0, O({ dirt: 0.35, dirtH: 0.7 }));       // the ribbed body
  box(bl - 0.08, 0.04, bw - 0.08, T.roof, 0, bh - 0.06, 0, O({ dirt: 0.1 }));                     // the roof
  for (const s of [-1, 1]) {
    box(bl, 0.07, 0.06, T.frame, 0, 0, s * (bw / 2 - 0.03), O({ dirt: 0.3 }));                    // bottom and top side rails
    box(bl, 0.07, 0.06, T.frame, 0, bh - 0.07, s * (bw / 2 - 0.03), O({ dirt: 0.1 }));
    for (const sz of [-1, 1]) {
      box(0.07, bh, 0.07, T.frame, s * (bl / 2 - 0.035), 0, sz * (bw / 2 - 0.035), O({ dirt: 0.2 })); // corner posts
      for (const yy of [0, bh - 0.08]) box(0.09, 0.08, 0.09, L.M.plain('#5a5a58', 0.6, 0.4), s * (bl / 2 - 0.045), yy, sz * (bw / 2 - 0.045), O({ dirt: 0 })); // corner castings
    }
    box(0.05, 0.07, bw - 0.08, T.frame, s * (bl / 2 - 0.03), 0, 0, O({ dirt: 0.3 }));
    box(0.05, 0.07, bw - 0.08, T.frame, s * (bl / 2 - 0.03), bh - 0.07, 0, O({ dirt: 0.1 }));
  }
  // the doors at the left end: two leaves, their locking bars and hinges
  box(0.03, bh - 0.16, bw - 0.12, T.door, -bl / 2 + 0.01, 0.08, 0, O({ dirt: 0.2 }));
  for (const dz of [-0.3, -0.12, 0.12, 0.3]) box(0.03, bh - 0.2, 0.025, L.M.plain('#707070', 0.4, 0.7), -bl / 2 - 0.01, 0.1, dz * (bw / 0.9), O({ dirt: 0 }));
  // a data plate on the side, low at the right (the game draws the goods' stencil higher up)
  box(0.16, 0.1, 0.01, L.M.plain('#3a3a38', 0.6, 0.2), bl / 2 - 0.3, 0.2, bw / 2 + 0.002, O({ dirt: 0, cast: false }));
  L.mark('sten', cx - 0.2, y + bh * 0.58, cz + bw / 2);
  L.mark('foot', cx, y, cz);
  L.mark('top', cx, y + bh, cz);
  L.mark('topR', cx + bl / 2, y + bh, cz);
  return G;
}
// the box from straight above, for the vehicles: 8 x 3.2 units in the robots' 10-unit frame, facing right
function boxTop(L, T) {
  const { THREE, box } = L, W = 10, cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 0.1, 100);
  cam.position.set(0, 40, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  L.useCamera(cam);
  L.getScene().traverse((o) => { if (o.isDirectionalLight) o.intensity *= o.castShadow ? 0.58 : 0.6; if (o.isHemisphereLight) o.intensity *= 0.7; });
  const bl = 8, bw = 3.2, bh = 3.2;
  const roof = L.M.ribbed('#d8d8d6', { period: 40 }), G = L.group(0, 0, 0, PI / 2), O = (e = {}) => ({ parent: G, ...e }); // (ribs across the box)
  box(bw - 0.2, bh - 0.2, bl - 0.2, T.side, 0, 0, 0, O({ dirt: 0.2, dirtH: 3 }));
  box(bw - 0.3, 0.08, bl - 0.36, roof, 0, bh - 0.2, 0, O({ dirt: 0.1 }));
  for (const s of [-1, 1]) {
    box(0.2, 0.22, bl, T.frame, s * (bw / 2 - 0.1), bh - 0.22, 0, O({ dirt: 0 }));
    box(bw, 0.22, 0.2, T.frame, 0, bh - 0.22, s * (bl / 2 - 0.1), O({ dirt: 0 }));
    for (const sz of [-1, 1]) box(0.32, 0.26, 0.38, L.M.plain('#5a5a58', 0.6, 0.4), s * (bw / 2 - 0.16), bh - 0.24, sz * (bl / 2 - 0.19), O({ dirt: 0 }));
  }
  // the doors' end (the back, x < 0 on screen): a darker header with the locking bar heads
  box(bw - 0.4, 0.06, 0.14, L.M.plain('#6a6a68', 0.5, 0.5), 0, bh - 0.06, bl / 2 - 0.12, O({ dirt: 0 }));
  for (const dz of [-1, -0.4, 0.4, 1]) box(0.1, 0.08, 0.12, L.M.plain('#555', 0.5, 0.6), dz, bh - 0.04, bl / 2 - 0.12, O({ dirt: 0 }));
  L.ao(0, 0, bl, bw, 0.5);
}

function marks(L) {
  const gt = Y.gy + Y.gh, [bx0, bx1] = Y.boom, lzf = Y.legsZ[1];
  L.mark('trolleyHome', Y.home, gt, Y.zc); L.mark('trolleyOut', Y.out, gt, Y.zc);
  L.mark('cableA', Y.home - 0.38, gt, Y.zc); L.mark('cableB', Y.home + 0.38, gt, Y.zc);
  L.mark('spr', Y.home, Y.spr, Y.zc); L.mark('sprLow', Y.home, Y.spr - 1, Y.zc);
  L.mark('lampL', bx0 + 0.12, Y.gy - 0.2, lzf + 0.21); L.mark('lampR', bx1 - 0.2, Y.gy - 0.2, lzf + 0.21);
  L.mark('work', Y.home, gt, Y.zc + 0.36);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) L.mark(`bay${r}${c}`, Y.cols[c], 0, Y.rows[r]);
  L.mark('pool', (Y.cols[0] + Y.cols[1]) / 2, 0, (Y.rows[0] + Y.rows[1]) / 2);
}

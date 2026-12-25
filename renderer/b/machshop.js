// Machine Shop (the owner's look B, "the one with the robot arm"): cuts Titanium and Chips into Machine Parts. A roofless
// bay in machine green (the paint of old lathes) with one big pale arm on a turntable, setting a brass gear on a round table;
// a belt along the front carries the parts out. Same pad, camera and power kit as the Refit Works (b/works.js); team color on
// the light strips and beacons only.
//   (no part)       the whole building, the arm at rest over the gear: what stands in the game while it is still
//   ?part=base      the same without the arm
//   ?part=work&f=k  only the arm, frame k of POSES as it turns from the table (0: as in the whole picture) to the belt
//                   (the last), with its shadow on the building. One set for every team: the arm's own light strip is left
//                   out, and the game draws it in the side's color between the marks strip0 and strip1. Marks: claw.
import { workLayer, hideParts } from './worklib.js';
import { power } from './powerkit.js';
export const POSES = 12;
const TURN = 0.848;                                                              // (how far the arm turns, radians: claw over the belt's fourth gear)
export default function (L) {
  const { box, cyl, hcyl, beam, hoop, pointLight, ao, group, gear, mark, M, THREE } = L;
  const q = new URLSearchParams(location.search), part = q.get('part') || 'full', F = part === 'work' ? +(q.get('f') || 0) : 0;
  const P = power(L), nc = { dirt: 0, cast: false }, PI = Math.PI, night = L.TOD === 'night';
  L.seed(1023);
  // ---- materials
  const gun = M.paint('#4a5056'), gunD = M.paint('#363b40', { rivets: false }), wall = M.paint('#b3ada0'), greenW = M.paint('#4a6456');
  const green = M.paint('#587868', { rivets: false, panelW: 512, panelH: 512, rough: 0.5 }), greenR = M.ribbed('#52705f'), greenD = M.paint('#374c42', { rivets: false });
  const yel = M.paint('#d0a536', { rivets: false }), floor = M.plain('#2b2f2e', 0.85), ivory = M.paint('#d9d4c6', { rivets: false, panelW: 512, panelH: 512, rough: 0.5 });
  const brass = M.paint('#a97631', { rivets: false, panelW: 512, panelH: 512, rough: 0.42, metal: 0.65 }), brassL = M.paint('#c08d3e', { rivets: false, panelW: 512, panelH: 512, rough: 0.36, metal: 0.65 });
  const steelL = M.plain('#aeb6bd', 0.28, 0.85), rim = M.plain('#dfe5ea', 0.3, 0.7);
  const NB = night ? 1.6 : 1;

  // a gear lying flat, its center at (x, y, z)
  function flatGear(rO, rI, n, d, mat, x, y, z, o = {}) { return gear(rO, rI, n, d, mat, x, y, z, { rx: -PI / 2, rz: o.turn || 0, order: 'XYZ', ...o }); }
  function powerCorner(qx, qz, jx, jz) {
    box(1.35, 0.06, 1.0, P.dark, qx, 0, qz, nc);
    for (const [w, d, x, z] of [[1.35, 0.07, qx, qz - 0.5], [1.35, 0.07, qx, qz + 0.5], [0.07, 1.0, qx - 0.67, qz], [0.07, 1.0, qx + 0.67, qz]]) box(w, 0.07, d, M.hazard, x, 0, z, nc);
    P.transformer(qx, qz, 0); P.junction(jx, jz, 0); P.cable([qx + 0.28, 1.17, qz], [jx, 0.92, jz], 0.25, 8);
  }
  // an open crate of small brass gears
  function gearCrate(x, z, ry = 0) {
    const g = group(x, 0, z, ry);
    box(1.15, 0.5, 0.85, greenD, 0, 0, 0, { parent: g }); box(1.0, 0.04, 0.7, M.dark, 0, 0.5, 0, { parent: g, ...nc });
    for (const [a, b, r] of [[-0.27, -0.12, 0.26], [0.26, -0.1, 0.24], [0.0, 0.16, 0.25]]) flatGear(r, r * 0.76, 9, 0.1, brassL, a, 0.6 + L.rnd() * 0.06, b, { parent: g, turn: L.rnd() });
    ao(x, z, 1.2, 0.9, 0.45);
  }

  // ============================================================ the roofless bay: low walls round three sides
  box(9.2, 0.06, 8.0, floor, 0, 0, -0.65, nc);
  for (const [w, d, x, z] of [[9.3, 0.4, 0, -4.55], [0.4, 6.4, -4.45, -1.55], [0.4, 6.4, 4.45, -1.55]]) { box(w, 1.5, d, wall, x, 0, z); box(w + 0.1, 0.16, d + 0.1, greenW, x, 1.5, z, { dirt: 0 }); }
  box(9.3, 0.07, 0.07, P.glow, 0, 1.45, -4.32, nc); for (const s of [-1, 1]) box(0.07, 0.07, 6.3, P.glow, s * 4.23, 1.45, -1.55, nc);
  // along the back wall: a green tool store with a sloped roof, cabinets
  box(3.6, 2.1, 1.5, greenW, -2.5, 0, -3.7); box(3.8, 0.14, 1.75, greenR, -2.5, 2.1, -3.65, { dirt: 0 }); P.windows(2.6, 0.5, -2.5, 1.2, -2.93, 0, 5); box(3.8, 0.06, 0.06, P.glow, -2.5, 2.1, -2.76, nc); box(0.8, 0.25, 0.7, gun, -3.4, 2.24, -3.7, { dirt: 0 });
  for (let k = 0; k < 4; k++) { box(0.95, 1.55, 0.7, k % 2 ? green : ivory, 0.25 + k * 1.1, 0, -3.9, { dirt: 0.2 }); box(0.6, 0.3, 0.04, k === 1 ? P.green : M.dark, 0.25 + k * 1.1, 0.95, -3.53, nc); }

  // ============================================================ the arm: big, pale, on a green turntable
  const S = [-1.75, 1.35, -0.5];
  cyl(1.45, 0.24, gun, S[0], 0, S[2], { seg: 48 }); hoop(1.42, 0.06, P.glow, S[0], 0.26, S[2], { cast: false }); cyl(1.05, 0.65, green, S[0], 0.24, S[2], { seg: 40, rTop: 0.85, dirt: 0.2 });
  for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; cyl(0.06, 0.06, rim, S[0] + Math.cos(a) * 1.22, 0.24, S[2] + Math.sin(a) * 1.22, { seg: 8, ...nc }); }
  // (the pose: it lifts its claw off the gear, turns, and lowers it to the belt)
  const u = F / (POSES - 1), dip = 0.62 * u - 0.45 * Math.sin(PI * u);
  const E = [-2.35, 4.5, -1.3], K = [1.35, 4.15 - dip * 0.8, -0.05], T = [1.75, 2.05 - dip, 0.45];
  const arm = new Set(), mv = (o) => { arm.add(o); return o; };
  const joint = (p, r, w) => { mv(hcyl(r, w, green, ...p, { axis: 'z', dirt: 0 })); mv(hcyl(r * 0.62, w + 0.12, brass, ...p, { axis: 'z', dirt: 0 })); };
  for (const s of [-1, 1]) mv(box(0.95, 1.15, 0.24, ivory, S[0], 0.8, S[2] + s * 0.52, { dirt: 0 }));
  joint(S, 0.52, 1.35); mv(beam(S, E, 0.72, 0.82, ivory)); mv(beam([S[0] + 0.62, 1.3, S[2]], [E[0] + 0.72, 3.4, E[2]], 0.2, 0.2, M.chrome)); joint(E, 0.6, 1.15);
  mv(beam(E, K, 0.56, 0.62, ivory)); mv(beam([E[0] + 0.6, E[1] - 0.05, E[2] + 0.45], [K[0] - 0.8, K[1] + 0.05, K[2] + 0.4], 0.1, 0.1, M.dark)); joint(K, 0.4, 0.85); mv(beam(K, T, 0.36, 0.36, ivory));
  const sx = (E[0] + K[0]) / 2, sy = 4.66 + (K[1] - 4.15) / 2, sz = (E[2] + K[2]) / 2 + 0.3, strip = mv(box(0.7, 0.08, 0.06, P.glow, sx, sy, sz, { ...nc, ry: -0.33 }));
  mv(cyl(0.42, 0.24, gunD, T[0], T[1] - 0.2, T[2], { seg: 24, dirt: 0 }));
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; mv(beam([T[0] + Math.cos(a) * 0.3, T[1] - 0.15, T[2] + Math.sin(a) * 0.3], [T[0] + Math.cos(a) * 0.5, T[1] - 0.62, T[2] + Math.sin(a) * 0.5], 0.13, 0.13, gun)); }
  for (const [n, s] of [['strip0', -1], ['strip1', 1]]) mv(mark(n, sx + s * 0.35 * Math.cos(0.33), sy + 0.04, sz + s * 0.35 * Math.sin(0.33)));
  mv(mark('claw', ...T)); mv(mark('tip', T[0], T[1] - 0.66, T[2]));
  // the whole arm turns on the turntable's middle
  { const piv = group(S[0], 0, S[2]); piv.updateMatrixWorld(true); for (const o of arm) piv.attach(o); piv.rotation.y = -TURN * u; }

  // the table under it: a round green table, a great brass gear on it
  cyl(1.55, 0.5, green, 1.85, 0, 0.55, { seg: 48, dirt: 0.3 }); cyl(1.45, 0.06, steelL, 1.85, 0.5, 0.55, { seg: 48, dirt: 0 }); hoop(1.52, 0.05, yel, 1.85, 0.5, 0.55);
  flatGear(1.45, 1.13, 16, 0.34, brass, 1.8, 1.16, 0.52, { turn: 0.1 }); cyl(0.3, 0.5, rim, 1.8, 0.7, 0.52, { seg: 20, dirt: 0 });
  pointLight('#ffe9c4', 5 * NB, 1.9, 2.6, 2.2, 5); pointLight('#ffe9c4', 5 * NB, -2.6, 2.4, 1.6, 5); if (night) { pointLight('#ffe9c4', 16, -1.0, 3.9, 2.9, 7); pointLight('#ffe9c4', 9, 2.4, 3.6, 3.2, 6); } ao(S[0], S[2], 3, 3, 0.45); ao(1.85, 0.55, 3.2, 3.2, 0.45);

  // ============================================================ the way out: a belt along the front with parts on it
  box(8.6, 0.42, 1.15, gun, 0, 0, 2.85, { dirt: 0.3 }); box(8.6, 0.05, 0.9, M.plain('#16181a', 0.8), 0, 0.42, 2.85, nc); for (const s of [-1, 1]) box(8.6, 0.12, 0.1, yel, 0, 0.42, 2.85 + s * 0.52, nc);
  [[-3.5, 0.42], [-2.35, 0.36], [-1.2, 0.42], [-0.1, 0.36]].forEach(([x, r], i) => flatGear(r, r * 0.77, i % 2 ? 9 : 11, 0.16, i % 2 ? steelL : brassL, x, 0.56, 2.85, { turn: i * 0.4 }));
  for (const x of [1.1, 2.2, 3.4]) { box(0.8, 0.45, 0.7, ivory, x, 0.47, 2.85, { dirt: 0 }); box(0.82, 0.05, 0.72, green, x, 0.92, 2.85, nc); }
  for (const s of [-1, 1]) box(9.0, 0.02, 0.14, M.hazard, 0, 0.06, 1.95, nc);
  powerCorner(-3.9, 4.1, -2.7, 4.2); gearCrate(3.95, 4.15); P.flood(-4.5, 2.05, 2.7, 0.7); P.flood(4.5, 2.05, 2.7, -0.7); P.beacon(-4.45, 1.9, -4.5); P.beacon(4.45, 1.9, -4.5);

  if (part === 'base') hideParts(arm);
  if (part === 'work') {
    // The building's lamps and strips still light the arm (lib.js makes a light of every glowing part it finds): kept to be
    // found, but drawing nothing themselves.
    const lit = [];
    L.getRoot().traverse((o) => { if (o.isMesh && !arm.has(o) && !o.userData.pad && o.material.userData && o.material.userData.glow) lit.push([o, o.material]); });
    workLayer(L, arm, { shadows: true, shadowOpacity: +(q.get('so') || { day: 0.25, morning: 0.12, evening: 0.1, night: 0.05 }[L.TOD || 'day']) });
    // (only the surface you see takes the shadow: the depth of everything standing is laid down first, or the pad's shadow
    // under the floor and the floor's under the table would add up)
    const depth = new THREE.MeshBasicMaterial({ colorWrite: false }), still = [];
    L.getRoot().traverse((o) => { if (o.isMesh && o.visible && o.material.isShadowMaterial) still.push(o); });
    for (const o of still) { const d = o.clone(false); d.material = depth; d.castShadow = d.receiveShadow = false; o.parent.add(d); }
    for (const [o, was] of lit) { const m = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }); m.userData = { glow: was.userData.glow }; m.emissiveIntensity = was.emissiveIntensity; o.material = m; o.renderOrder = -10; }
    strip.visible = false;
  }
}
